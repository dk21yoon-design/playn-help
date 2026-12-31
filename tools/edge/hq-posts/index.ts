// hq-posts v3 (2026-12-31): STAY PICK·MAP C·AI 커닝페이퍼 인스타·유튜브와 LOADOUT 유튜브 추가, 생활공략집 인스타 제외. 목록 상한 600→1000. 되돌리기: @2c41745
// hq-posts v2 (2026-12-06): 지롱이 인스타 → 저장맵(@jeojang.map) 그룹, 저장맵 유튜브 추가
// hq-posts (2026-12-05): 채널별 게시물 단위 성과를 모아 hq_posts 에 넣고, 관제실 '결과물·성과' 화면에 돌려준다.
// - {} 또는 {action:"collect"}: 수집(크론 12시간마다: 06:33·18:33 KST, 사장님 요청). 응답은 개수 요약만.
// - {action:"list",key}: 관리 키 확인 후 최근 게시물 목록. {action:"refresh",key}: 수집 후 목록.
// 인스타: 계정별 토큰(hq-collect 와 같은 곳)으로 최근 30개 + 게시물 인사이트(조회·도달·저장·공유).
// 유튜브: 플레이앤 OAuth 토큰으로 6개 채널 업로드 목록 최근 30편 통계(공개 통계라 다른 채널도 읽힘).
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });
const Y = "https://www.googleapis.com/youtube/v3";

// [brand, 그룹 이름, 인스타 아이디]
const IG: [string, string, string][] = [
  ["playn", "플레이앤", "playn_no.1"], ["yeokjeon", "갓나온", "yeokjeon.sillok"], ["jeojangmap", "저장맵", "jirongejirong"],
  ["munbanggu", "AI 문방구", "ai.munbanggu"], ["loadout", "LOADOUT", "loadout.gg"],
  ["interior", "30분 인테리어", "30min.interior"], ["hanta", "세컨핏", "secondfit.kr"],
  ["staypick", "STAY PICK", "stay.pick.official"], ["mapc", "MAP C 맵시", "mapc.kr"], ["cheatsheet", "AI 커닝페이퍼", "ai.cheatsheet.kr"],
];
const YT_BY_HANDLE: [string, string, string][] = [["loadout", "LOADOUT", "loadout_gear"], ["staypick", "STAY PICK", "stay-pick-hotel"], ["cheatsheet", "AI 커닝페이퍼", "aicheatsheetkr"]];
// 유튜브: [brand, 그룹, 채널 id 또는 채널을 찾을 영상 id]
const YT_BY_VIDEO: [string, string, string][] = [["yeokjeon", "갓나온", "mTUeeW3yEa0"], ["lab", "진짜였지롱", "LjBGdq0JCxs"], ["saenghwal", "생활공략집", "vhY6GLweSlI"], ["jeojangmap", "저장맵", "9EodYi_s718"]];
// 토큰 이름(옛 아이디) → 화면에 보일 지금 아이디
const IG_NOW: Record<string, string> = { jirongejirong: "jeojang.map" };

async function getJ(url: string, init?: RequestInit) { const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) }); const j = await r.json(); if (!r.ok || j.error) throw new Error(j?.error?.message ?? `HTTP ${r.status}`); return j; }
const first = (s: string) => String(s ?? "").split("\n").map((x) => x.trim()).find((x) => x) ?? "";

async function collect() {
  const rows: any[] = []; const errs: string[] = [];
  // ── 인스타
  const { data: cfg } = await sb.from("playand_config").select("key,value").in("key", ["ig_token_playn", "yt_client_id", "yt_client_secret", "yt_refresh_playn"]);
  const c = Object.fromEntries((cfg ?? []).map((r) => [r.key, r.value])) as Record<string, string>;
  const { data: yj } = await sb.from("yeokjeon_config").select("value").eq("key", "ig_token");
  const { data: mb } = await sb.from("munbanggu_config").select("key,value").in("key", ["ig_token", "yt_channel_id", "f24_yt_channel_id"]);
  const m = Object.fromEntries((mb ?? []).map((r) => [r.key, r.value])) as Record<string, string>;
  const { data: extra } = await sb.from("hq_tokens").select("name,token").like("name", "ig:%");
  const tok: Record<string, string | undefined> = { "playn_no.1": c.ig_token_playn, "yeokjeon.sillok": yj?.[0]?.value, "ai.munbanggu": m.ig_token };
  for (const r of extra ?? []) tok[r.name.slice(3)] = r.token;
  await Promise.all(IG.map(async ([brand, grp, u]) => {
    const t = tok[u]; if (!t) { errs.push(`ig ${u}: 토큰 없음`); return; }
    try {
      const md = await getJ(`https://graph.instagram.com/v21.0/me/media?fields=id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp,like_count,comments_count&limit=30&access_token=${t}`);
      let insOk = true;
      for (const p of md.data ?? []) {
        const row: any = { id: `ig:${p.id}`, brand, grp, plat: "instagram", account: "@" + (IG_NOW[u] ?? u), ext_id: p.id,
          kind: p.media_product_type === "REELS" ? "릴스" : p.media_type === "CAROUSEL_ALBUM" ? "카드" : p.media_type === "VIDEO" ? "영상" : "사진",
          title: first(p.caption).slice(0, 120), thumb: p.thumbnail_url ?? p.media_url ?? null, url: p.permalink, published_at: p.timestamp,
          likes: p.like_count ?? null, comments: p.comments_count ?? null, fetched_at: new Date().toISOString() };
        if (insOk) {
          try {
            const ins = await getJ(`https://graph.instagram.com/v21.0/${p.id}/insights?metric=views,reach,saved,shares&access_token=${t}`);
            for (const d of ins.data ?? []) { const v = d.values?.[0]?.value ?? d.total_value?.value ?? null;
              if (d.name === "views") row.views = v; if (d.name === "reach") row.reach = v; if (d.name === "saved") row.saves = v; if (d.name === "shares") row.shares = v; }
          } catch (e) { const msg = String((e as Error).message); if (/permission|scope|authoriz/i.test(msg)) { insOk = false; errs.push(`ig ${u}: 인사이트 권한 없음`); } }
        }
        rows.push(row);
      }
    } catch (e) { errs.push(`ig ${u}: ${String((e as Error).message).slice(0, 80)}`); }
  }));
  // ── 유튜브
  try {
    const at = await getJ("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: c.yt_client_id, client_secret: c.yt_client_secret, refresh_token: c.yt_refresh_playn, grant_type: "refresh_token" }) });
    const H = { headers: { Authorization: "Bearer " + at.access_token } };
    const chans: [string, string, string][] = [];
    const mine = await getJ(`${Y}/channels?part=id&mine=true`, H); if (mine.items?.[0]?.id) chans.push(["playn", "플레이앤", mine.items[0].id]);
    if (m.yt_channel_id) chans.push(["munbanggu", "AI 문방구", m.yt_channel_id]);
    if (m.f24_yt_channel_id) chans.push(["frame24", "Frame 24", m.f24_yt_channel_id]);
    chans.push(["mapc", "MAP C 맵시", "UCa1LyHIIbaDNEm3M5NT98CA"]);
    await Promise.all(YT_BY_HANDLE.map(async ([b, g, h]) => { try { const r = await getJ(`${Y}/channels?part=id&forHandle=${encodeURIComponent("@" + h)}`, H); const id = r.items?.[0]?.id; if (id) chans.push([b, g, id]); else errs.push(`yt ${g}: 채널 못 찾음`); } catch (e) { errs.push(`yt ${g}: ${String((e as Error).message).slice(0, 80)}`); } }));
    const vv = await getJ(`${Y}/videos?part=snippet&id=${YT_BY_VIDEO.map((x) => x[2]).join(",")}`, H);
    for (const [b, g, vid] of YT_BY_VIDEO) { const it = (vv.items ?? []).find((x: any) => x.id === vid); if (it) chans.push([b, g, it.snippet.channelId]); else errs.push(`yt ${g}: 채널 못 찾음`); }
    const ch = await getJ(`${Y}/channels?part=contentDetails,snippet&id=${chans.map((x) => x[2]).join(",")}`, H);
    await Promise.all(chans.map(async ([brand, grp, id]) => {
      try {
        const it = (ch.items ?? []).find((x: any) => x.id === id); const up = it?.contentDetails?.relatedPlaylists?.uploads; if (!up) throw new Error("업로드 목록 없음");
        const handle = it.snippet?.customUrl ?? it.snippet?.title ?? "";
        const pl = await getJ(`${Y}/playlistItems?part=contentDetails&maxResults=30&playlistId=${up}`, H);
        const ids = (pl.items ?? []).map((x: any) => x.contentDetails.videoId); if (!ids.length) return;
        const vs = await getJ(`${Y}/videos?part=snippet,statistics,contentDetails,status&id=${ids.join(",")}`, H);
        for (const v of vs.items ?? []) {
          if (v.status?.privacyStatus && v.status.privacyStatus !== "public") continue;
          const d = String(v.contentDetails?.duration ?? ""); const sec = (+(d.match(/(\d+)M/)?.[1] ?? 0)) * 60 + (+(d.match(/(\d+)S/)?.[1] ?? 0)) + (+(d.match(/(\d+)H/)?.[1] ?? 0)) * 3600;
          const th = v.snippet?.thumbnails; const s = v.statistics ?? {};
          rows.push({ id: `yt:${v.id}`, brand, grp, plat: "youtube", account: handle, ext_id: v.id, kind: sec && sec <= 180 ? "쇼츠" : "영상",
            title: String(v.snippet?.title ?? "").slice(0, 120), thumb: (th?.high ?? th?.medium ?? th?.default)?.url ?? null,
            url: sec && sec <= 180 ? `https://www.youtube.com/shorts/${v.id}` : `https://youtu.be/${v.id}`, published_at: v.snippet?.publishedAt,
            views: s.viewCount != null ? +s.viewCount : null, likes: s.likeCount != null ? +s.likeCount : null, comments: s.commentCount != null ? +s.commentCount : null,
            fetched_at: new Date().toISOString() });
        }
      } catch (e) { errs.push(`yt ${grp}: ${String((e as Error).message).slice(0, 80)}`); }
    }));
  } catch (e) { errs.push("yt: " + String((e as Error).message).slice(0, 80)); }
  // ── 저장
  for (let i = 0; i < rows.length; i += 200) { const { error } = await sb.from("hq_posts").upsert(rows.slice(i, i + 200), { onConflict: "id" }); if (error) errs.push("db: " + error.message); }
  // 같은 시간대(50분 안) 기록이 없을 때만 이력 추가
  const { data: last } = await sb.from("hq_post_hist").select("at").order("at", { ascending: false }).limit(1);
  if (!last?.[0] || Date.now() - new Date(last[0].at).getTime() > 50 * 60e3) {
    const h = rows.map((r) => ({ id: r.id, views: r.views ?? null, likes: r.likes ?? null, comments: r.comments ?? null }));
    for (let i = 0; i < h.length; i += 300) await sb.from("hq_post_hist").insert(h.slice(i, i + 300));
  }
  await sb.rpc("hq_posts_refresh_d1");
  await sb.from("playand_config").upsert({ key: "hq_posts_status", value: JSON.stringify({ at: new Date().toISOString(), n: rows.length, errs }), updated_at: new Date().toISOString() });
  return { n: rows.length, errs };
}

async function list(days: number) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const { data, error } = await sb.from("hq_posts").select("id,brand,grp,plat,account,kind,title,thumb,url,published_at,views,likes,comments,shares,saves,reach,views_d1,likes_d1,fetched_at")
    .gte("published_at", since).order("published_at", { ascending: false }).limit(1000);
  const { data: st } = await sb.from("playand_config").select("value").eq("key", "hq_posts_status").maybeSingle();
  let s: any = {}; try { s = JSON.parse(st?.value ?? "{}"); } catch { /* */ }
  return { ok: !error, error: error?.message, posts: data ?? [], collected_at: s.at ?? null, errors: s.errs ?? [] };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  let b: any = {}; try { b = await req.json(); } catch { /* 빈 몸통 = 수집 */ }
  if (!b.action || b.action === "collect") { const r = await collect(); return J({ ok: !r.errs.length, n: r.n, errors: r.errs }); }
  const { data: k } = await sb.from("playand_config").select("value").eq("key", "admin_key").maybeSingle();
  if (!k?.value || b.key !== k.value) return J({ ok: false, error: "관리 키가 맞지 않아요" }, 401);
  const days = Math.min(120, Math.max(1, Number(b.days ?? 45)));
  if (b.action === "refresh") { await collect(); return J(await list(days)); }
  if (b.action === "list") return J(await list(days));
  return J({ ok: false, error: "모르는 action" }, 400);
});
