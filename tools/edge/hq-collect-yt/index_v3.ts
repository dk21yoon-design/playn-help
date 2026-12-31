// hq-collect-yt v3 (2026-12-31): LOADOUT·STAY PICK·MAP C·AI 커닝페이퍼 추가(핸들로 채널 찾기). 되돌리기: index_v2.ts
// hq-collect-yt v2 (2026-12-09): 저장맵 유튜브(@jeojangmap) 구독·조회 추가. 되돌리기: index_v1.ts
// hq-collect-yt: 관제실에 빠져 있던 유튜브 채널(AI 문방구, Frame 24, 저장맵) 숫자를 hq_metrics 에 넣는다.
// 공개 통계만 읽는다(플레이앤 유튜브 OAuth 토큰으로 channels.list). 결과는 개수 요약만 돌려준다.
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8" } });
const Y = "https://www.googleapis.com/youtube/v3";
type M = { brand: string; channel: string; metric: string; value: number | null; text_value?: string | null };

Deno.serve(async () => {
  const errs: string[] = []; const out: M[] = [];
  try {
    const { data: a } = await sb.from("playand_config").select("key,value").in("key", ["yt_client_id", "yt_client_secret", "yt_refresh_playn"]);
    const { data: b } = await sb.from("munbanggu_config").select("key,value").in("key", ["yt_channel_id", "f24_yt_channel_id"]);
    const c = Object.fromEntries((a ?? []).map((r) => [r.key, r.value])) as Record<string, string>;
    const m = Object.fromEntries((b ?? []).map((r) => [r.key, r.value])) as Record<string, string>;
    const tok = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: c.yt_client_id, client_secret: c.yt_client_secret, refresh_token: c.yt_refresh_playn, grant_type: "refresh_token" }) })).json();
    if (!tok.access_token) throw new Error(tok.error_description ?? tok.error ?? "토큰 실패");
    const H = { headers: { Authorization: "Bearer " + tok.access_token }, signal: AbortSignal.timeout(15000) };
    const list: [string, string][] = [["munbanggu", m.yt_channel_id], ["frame24", m.f24_yt_channel_id], ["jeojangmap", "UCiC_7NCgmO9A5IDV_pzmHXw"]].filter((x) => x[1]) as [string, string][];
    list.push(["mapc", "UCa1LyHIIbaDNEm3M5NT98CA"]);
    for (const [brand, h] of [["loadout", "loadout_gear"], ["staypick", "stay-pick-hotel"], ["cheatsheet", "aicheatsheetkr"]] as [string, string][]) {
      try { const r = await (await fetch(`${Y}/channels?part=id&forHandle=${encodeURIComponent("@" + h)}`, H)).json(); const id = r.items?.[0]?.id; if (id) list.push([brand, id]); else errs.push(`${brand}: 채널 못 찾음`); }
      catch (e) { errs.push(`${brand}: ${String((e as Error).message).slice(0, 80)}`); }
    }
    const ch = await (await fetch(`${Y}/channels?part=statistics,contentDetails&id=${list.map((x) => x[1]).join(",")}`, H)).json();
    if (ch.error) throw new Error(ch.error.message);
    for (const [brand, id] of list) {
      try {
        const it = (ch.items ?? []).find((x: any) => x.id === id);
        if (!it) throw new Error("채널 없음");
        const s = it.statistics;
        out.push({ brand, channel: "youtube", metric: "subscribers", value: Number(s.subscriberCount) },
          { brand, channel: "youtube", metric: "views_total", value: Number(s.viewCount) },
          { brand, channel: "youtube", metric: "videos", value: Number(s.videoCount) });
        const up = it.contentDetails?.relatedPlaylists?.uploads;
        if (up) {
          const pl = await (await fetch(`${Y}/playlistItems?part=contentDetails&maxResults=10&playlistId=${up}`, H)).json();
          const ids = (pl.items ?? []).map((x: any) => x.contentDetails.videoId);
          if (ids.length) {
            const vs = await (await fetch(`${Y}/videos?part=statistics,snippet&id=${ids.join(",")}`, H)).json();
            const arr = (vs.items ?? []).map((v: any) => ({ id: v.id, t: v.snippet?.title ?? "", n: Number(v.statistics?.viewCount ?? 0) }));
            const top = arr.slice().sort((x: any, y: any) => y.n - x.n)[0];
            out.push({ brand, channel: "youtube", metric: "views_recent10", value: arr.reduce((p: number, x: any) => p + x.n, 0) });
            if (top) out.push({ brand, channel: "youtube", metric: "top_post", value: top.n, text_value: `${String(top.t).slice(0, 60)} | https://youtu.be/${top.id}` });
          }
        }
      } catch (e) { errs.push(`${brand}: ${String((e as Error).message).slice(0, 80)}`); }
    }
    if (out.length) await sb.from("hq_metrics").insert(out.map((x) => ({ ...x, at: new Date().toISOString(), source: "server" })));
  } catch (e) { errs.push(String((e as Error).message).slice(0, 120)); }
  return J({ ok: !errs.length, metrics: out.length, errors: errs });
});
