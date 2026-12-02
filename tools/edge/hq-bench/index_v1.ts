// hq-bench: 대장 따라 하기 자료를 모은다.
//  ?mode=discover[&brand=] 검색어(hq_bench_keywords)로 최근 90일 조회 상위 영상을 찾아 채널 후보(hq_bench_channels, candidate)를 쌓는다.
//  ?mode=collect[&brand=]  active 채널의 최근 50편에서 채널 중앙값의 3배 이상 나온 영상을 hq_bench_videos 에 넣는다.
// 공개 통계만 읽는다(플레이앤 유튜브 OAuth 토큰). 결과는 개수 요약만 돌려준다.
// 남용 방지: 검색어는 20시간에 1번, 채널은 6시간에 1번만 다시 본다.
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8" } });
const Y = "https://www.googleapis.com/youtube/v3";
const dur = (s: string) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s ?? ""); return m ? (+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0)) : 0; };
const median = (a: number[]) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); const h = b.length >> 1; return b.length % 2 ? b[h] : Math.round((b[h - 1] + b[h]) / 2); };

Deno.serve(async (req) => {
  const u = new URL(req.url); const mode = u.searchParams.get("mode") ?? "collect"; const only = u.searchParams.get("brand");
  const errs: string[] = []; const sum: Record<string, number> = { keywords: 0, candidates: 0, channels: 0, videos: 0 };
  try {
    const { data: a } = await sb.from("playand_config").select("key,value").in("key", ["yt_client_id", "yt_client_secret", "yt_refresh_playn"]);
    const c = Object.fromEntries((a ?? []).map((r) => [r.key, r.value])) as Record<string, string>;
    const tok = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: c.yt_client_id, client_secret: c.yt_client_secret, refresh_token: c.yt_refresh_playn, grant_type: "refresh_token" }) })).json();
    if (!tok.access_token) throw new Error(tok.error_description ?? tok.error ?? "토큰 실패");
    const g = async (path: string) => {
      const j = await (await fetch(Y + path, { headers: { Authorization: "Bearer " + tok.access_token }, signal: AbortSignal.timeout(15000) })).json();
      if (j.error) throw new Error(j.error.message); return j;
    };
    const stats = async (ids: string[]) => {
      const out: any[] = [];
      for (let i = 0; i < ids.length; i += 50) out.push(...((await g(`/videos?part=statistics,snippet,contentDetails&id=${ids.slice(i, i + 50).join(",")}`)).items ?? []));
      return out;
    };

    if (mode === "discover") {
      let q = sb.from("hq_bench_keywords").select("*").eq("active", true); if (only) q = q.eq("brand", only);
      const { data: kws } = await q;
      const cut = Date.now() - 20 * 3600e3; const after = new Date(Date.now() - 90 * 864e5).toISOString();
      const agg: Record<string, Record<string, { hits: number; views: number; title: string }>> = {};
      for (const k of (kws ?? []).filter((k) => !k.last_run || +new Date(k.last_run) < cut).slice(0, 16)) {
        try {
          const d = k.duration === "any" ? "" : `&videoDuration=${k.duration}`;
          const s = await g(`/search?part=snippet&type=video&order=viewCount&maxResults=25&regionCode=KR&relevanceLanguage=${k.lang}&publishedAfter=${after}${d}&q=${encodeURIComponent(k.q)}`);
          const vs = await stats((s.items ?? []).map((x: any) => x.id?.videoId).filter(Boolean));
          const b = (agg[k.brand] ??= {});
          for (const v of vs) { const id = v.snippet?.channelId; if (!id) continue; const e = (b[id] ??= { hits: 0, views: 0, title: v.snippet?.channelTitle ?? "" }); e.hits++; e.views += Number(v.statistics?.viewCount ?? 0); }
          await sb.from("hq_bench_keywords").update({ last_run: new Date().toISOString() }).eq("id", k.id); sum.keywords++;
        } catch (e) { errs.push(`${k.brand}/${k.q}: ${String((e as Error).message).slice(0, 80)}`); }
      }
      for (const [brand, b] of Object.entries(agg)) {
        const top = Object.entries(b).sort((x, y) => y[1].views - x[1].views).slice(0, 15);
        if (!top.length) continue;
        const ch = await g(`/channels?part=statistics,snippet&id=${top.map((x) => x[0]).join(",")}`);
        const { data: have } = await sb.from("hq_bench_channels").select("channel_id").eq("brand", brand);
        const known = new Set((have ?? []).map((r) => r.channel_id));
        for (const [id, e] of top) {
          const it = (ch.items ?? []).find((x: any) => x.id === id);
          const row = { title: it?.snippet?.title ?? e.title, handle: it?.snippet?.customUrl ?? null, subs: it?.statistics?.hiddenSubscriberCount ? null : Number(it?.statistics?.subscriberCount ?? 0), hits: e.hits, hit_views: e.views };
          if (known.has(id)) await sb.from("hq_bench_channels").update(row).eq("brand", brand).eq("channel_id", id);
          else { await sb.from("hq_bench_channels").insert({ brand, channel_id: id, status: "candidate", ...row }); sum.candidates++; }
        }
      }
    } else {
      let q = sb.from("hq_bench_channels").select("*").eq("status", "active"); if (only) q = q.eq("brand", only);
      const { data: chans } = await q; const cut = Date.now() - 6 * 3600e3;
      for (const r of (chans ?? []).filter((r) => !r.checked_at || +new Date(r.checked_at) < cut).slice(0, 30)) {
        try {
          const ch = (await g(`/channels?part=statistics,contentDetails&id=${r.channel_id}`)).items?.[0];
          const up = ch?.contentDetails?.relatedPlaylists?.uploads; if (!up) throw new Error("업로드 목록 없음");
          const pl = await g(`/playlistItems?part=contentDetails&maxResults=50&playlistId=${up}`);
          const vs = (await stats((pl.items ?? []).map((x: any) => x.contentDetails.videoId))).map((v: any) => ({
            id: v.id, title: v.snippet?.title ?? "", at: v.snippet?.publishedAt, n: Number(v.statistics?.viewCount ?? 0), d: dur(v.contentDetails?.duration) }));
          const old = vs.filter((v) => Date.now() - +new Date(v.at) > 3 * 864e5);
          const med = median(old.map((v) => v.n));
          const hot = med > 0 ? old.filter((v) => v.n >= med * 3 && Date.now() - +new Date(v.at) < 180 * 864e5) : [];
          if (hot.length) {
            const { error } = await sb.from("hq_bench_videos").upsert(hot.map((v) => ({ brand: r.brand, channel_id: r.channel_id, video_id: v.id, title: v.title.slice(0, 200), url: `https://youtu.be/${v.id}`, views: v.n, ratio: Math.min(99999, Math.round((v.n / med) * 10) / 10), duration_s: v.d, published_at: v.at })), { onConflict: "brand,video_id" });
            if (error) throw new Error(error.message); sum.videos += hot.length;
          }
          await sb.from("hq_bench_channels").update({ median_views: med, subs: ch?.statistics?.hiddenSubscriberCount ? null : Number(ch?.statistics?.subscriberCount ?? 0), checked_at: new Date().toISOString() }).eq("brand", r.brand).eq("channel_id", r.channel_id);
          sum.channels++;
        } catch (e) { errs.push(`${r.title ?? r.channel_id}: ${String((e as Error).message).slice(0, 80)}`); }
      }
    }
  } catch (e) { errs.push(String((e as Error).message).slice(0, 120)); }
  return J({ ok: !errs.length, mode, ...sum, errors: errs.slice(0, 8) });
});
