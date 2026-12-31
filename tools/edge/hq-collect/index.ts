// hq-collect: 채널 숫자를 서버에서 모아 관제실(hq_metrics)에 넣는다. 크론 매일 06:17·21:17 KST(2026-12-04부터 하루 2번) + 수동 호출(관리 키 불필요, 결과는 숫자 요약만 반환)
// v11 (2026-12-31): MAP C·STAY PICK·AI 커닝페이퍼 인스타 추가, 생활공략집 인스타는 STAY PICK으로 바뀌어 뺌. 되돌리기: @2c41745
// v6 (2026-12-04): 토큰 없는 인스타(30min.interior·loadout.gg)는 플레이앤 페이스북 토큰의 business_discovery로 팔로워·게시물 수집
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const G = "https://graph.facebook.com/v21.0";
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8" } });

// 관제실에 숫자를 띄울 인스타 계정 목록 (토큰은 아래 1번에서 계정별로 찾음)
const IG_ACCOUNTS: [string, string, string][] = [ // [brand, channel(HQ 플랫폼 id), username]
  ["playn", "instagram", "playn_no.1"],
  ["hanta", "instagram", "secondfit.kr"], // 2026-12-04: 옛 @hantabgm 계정 이름이 secondfit.kr로 바뀜(같은 토큰)
  ["yeokjeon", "instagram", "yeokjeon.sillok"],
  ["jeojangmap", "instagram", "jirongejirong"], // 2026-12-06: 지롱이 인스타가 저장맵(@jeojang.map)으로 바뀜. 토큰 이름은 그대로 ig:jirongejirong
  ["munbanggu", "instagram", "ai.munbanggu"], // 2026-12-02 추가: AI 문방구 (발행 토큰 munbanggu_config.ig_token 사용)
  ["loadout", "instagram", "loadout.gg"], // 2026-12-04: hq_tokens ig:loadout.gg 등록됨
  ["interior", "instagram", "30min.interior"], // 2026-12-04: hq_tokens ig:30min.interior 등록됨
  ["staypick", "instagram", "stay.pick.official"], ["mapc", "instagram", "mapc.kr"], ["cheatsheet", "instagram", "ai.cheatsheet.kr"], // 2026-12-31
];
// 토큰이 없는 계정: 공개 프로페셔널 계정이면 business_discovery로 숫자만 읽는다
const IG_DISCOVER: [string, string, string][] = [];

type M = { brand: string; channel: string; metric: string; value: number | null; text_value?: string | null };
async function getJ(url: string) { const r = await fetch(url, { signal: AbortSignal.timeout(15000) }); const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message ?? `HTTP ${r.status}`); return j; }
function igRows(brand: string, ch: string, followers: number | null, mediaCount: number | null, media: any[]): M[] {
  const likes = media.map((m: any) => m.like_count ?? 0); const avg = likes.length ? Math.round(likes.reduce((a: number, b: number) => a + b, 0) / likes.length) : null;
  const top = media.slice().sort((a: any, b: any) => (b.like_count ?? 0) - (a.like_count ?? 0))[0];
  const last = media[0]?.timestamp ? new Date(media[0].timestamp) : null;
  return [{ brand, channel: ch, metric: "followers", value: followers ?? null },
    { brand, channel: ch, metric: "media", value: mediaCount ?? null },
    { brand, channel: ch, metric: "avg_likes_12", value: avg },
    { brand, channel: ch, metric: "last_post_days", value: last ? Math.floor((Date.now() - last.getTime()) / 864e5) : null },
    { brand, channel: ch, metric: "top_post", value: top?.like_count ?? null, text_value: top ? `${String(top.caption ?? "").split("\n")[0].slice(0, 60)} | ${top.permalink}` : null }];
}

Deno.serve(async () => {
  const { data: cfgRows } = await sb.from("playand_config").select("key,value").in("key", ["ig_token_playn", "ig_user_playn", "fb_user_token_playn", "threads_token_playn", "threads_user_playn", "yt_client_id", "yt_client_secret", "yt_refresh_playn"]);
  const c = Object.fromEntries((cfgRows ?? []).map((r) => [r.key, r.value])) as Record<string, string>;
  const out: M[] = []; const errs: string[] = []; const issues: { k: string; b: string; ch: string; t: string; d: string }[] = []; const okKeys: string[] = [];

  // 1) 인스타: 계정별 인스타 로그인 토큰 (플레이앤·역전실록·AI 문방구는 기존 발행 토큰, 나머지는 관제실 '토큰 등록'으로 hq_tokens에 저장)
  const { data: yj } = await sb.from("yeokjeon_config").select("key,value").eq("key", "ig_token");
  const { data: mb } = await sb.from("munbanggu_config").select("key,value").eq("key", "ig_token");
  const { data: extra } = await sb.from("hq_tokens").select("name,token,refreshed_at").like("name", "ig:%");
  for (const r of extra ?? []) { // 인스타 장기 토큰(60일) 자동 연장: 7일마다
    if (Date.now() - new Date(r.refreshed_at).getTime() < 7 * 864e5) continue;
    try { const n = await getJ(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${r.token}`);
      if (n.access_token) { r.token = n.access_token; await sb.from("hq_tokens").update({ token: n.access_token, refreshed_at: new Date().toISOString() }).eq("name", r.name); } }
    catch (e) { errs.push(`refresh ${r.name}: ${String((e as Error).message).slice(0, 60)}`); }
  }
  const igTok: Record<string, string | undefined> = { "playn_no.1": c.ig_token_playn, "yeokjeon.sillok": yj?.[0]?.value, "ai.munbanggu": mb?.[0]?.value };
  for (const r of extra ?? []) igTok[r.name.slice(3)] = r.token;
  for (const [brand, ch, u] of IG_ACCOUNTS) {
    const key = `collect:ig:${u}`;
    try {
      const t = igTok[u];
      if (!t) throw new Error("NO_TOKEN");
      const me = await getJ(`https://graph.instagram.com/v21.0/me?fields=username,followers_count,media_count&access_token=${t}`);
      const md = await getJ(`https://graph.instagram.com/v21.0/me/media?fields=like_count,comments_count,timestamp,permalink,caption&limit=12&access_token=${t}`);
      out.push(...igRows(brand, ch, me.followers_count, me.media_count, md.data ?? []));
      okKeys.push(key);
    } catch (e) {
      const m = String((e as Error).message);
      errs.push(`ig ${u}: ${m.slice(0, 90)}`);
      issues.push({ k: key, b: brand, ch: "인스타", t: `인스타 @${u} 숫자 연결 필요`, d: m === "NO_TOKEN" ? "이 계정 인스타 토큰이 없어요. 관제실 '연결 센터'에서 토큰 등록 (방법은 거기 안내)" : /expired|Session|validat/i.test(m) ? "토큰 만료 — 관제실 '연결 센터'에서 새 토큰 등록" : m.slice(0, 200) });
    }
  }

  // 1-2) 토큰 없는 인스타: 페이스북 페이지에 연결된 플레이앤 인스타 비즈니스 계정으로 business_discovery
  try {
    let igBiz = "";
    const acc = await getJ(`${G}/me/accounts?fields=instagram_business_account{id,username}&limit=50&access_token=${c.fb_user_token_playn}`);
    for (const p of acc.data ?? []) if (p.instagram_business_account?.id) { igBiz = p.instagram_business_account.id; if (/playn/i.test(p.instagram_business_account.username ?? "")) break; }
    if (!igBiz) throw new Error("페이스북 페이지에 연결된 인스타 비즈니스 계정 없음");
    for (const [brand, ch, u] of IG_DISCOVER) {
      const key = `collect:ig:${u}`;
      try {
        const j = await getJ(`${G}/${igBiz}?fields=business_discovery.username(${u}){followers_count,media_count,media.limit(12){like_count,timestamp,permalink,caption}}&access_token=${c.fb_user_token_playn}`);
        const bd = j.business_discovery ?? {};
        out.push(...igRows(brand, ch, bd.followers_count, bd.media_count, bd.media?.data ?? []));
        okKeys.push(key);
      } catch (e) { errs.push(`igbd ${u}: ${String((e as Error).message).slice(0, 90)}`); }
    }
  } catch (e) { errs.push("igbd: " + String((e as Error).message).slice(0, 90)); }

  // 2) 페이스북 페이지 (플레이앤 사용자 토큰이 관리하는 페이지 전부)
  try {
    const j = await getJ(`${G}/me/accounts?fields=name,fan_count,followers_count&limit=50&access_token=${c.fb_user_token_playn}`);
    for (const p of j.data ?? []) {
      const brand = /플레이앤|play ?n/i.test(p.name) ? "playn" : /생활공략/.test(p.name) ? "saenghwal" : /한타/i.test(p.name) ? "hanta" : /역전/.test(p.name) ? "yeokjeon" : null;
      if (!brand) continue;
      out.push({ brand, channel: "facebook", metric: "followers", value: p.followers_count ?? p.fan_count ?? null, text_value: p.name });
    }
    okKeys.push("collect:fb");
  } catch (e) { errs.push("fb: " + String((e as Error).message).slice(0, 90)); }

  // 3) 플레이앤 스레드 팔로워
  try {
    const j = await getJ(`https://graph.threads.net/v1.0/${c.threads_user_playn}/threads_insights?metric=followers_count&access_token=${c.threads_token_playn}`);
    const v = j.data?.find((d: any) => d.name === "followers_count")?.total_value?.value ?? null;
    out.push({ brand: "playn", channel: "threads", metric: "followers", value: v }); okKeys.push("collect:threads");
  } catch (e) { errs.push("threads: " + String((e as Error).message).slice(0, 90)); }

  // 4) 플레이앤 유튜브 (서버에 있는 OAuth)
  try {
    const tok = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: c.yt_client_id, client_secret: c.yt_client_secret, refresh_token: c.yt_refresh_playn, grant_type: "refresh_token" }) })).json();
    if (!tok.access_token) throw new Error(tok.error_description ?? tok.error ?? "토큰 실패");
    const ch = await (await fetch("https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&mine=true", { headers: { Authorization: "Bearer " + tok.access_token } })).json();
    const s = ch.items?.[0]?.statistics;
    if (!s) throw new Error(ch.error?.message ?? "채널 없음");
    out.push({ brand: "playn", channel: "youtube", metric: "subscribers", value: Number(s.subscriberCount) },
      { brand: "playn", channel: "youtube", metric: "views_total", value: Number(s.viewCount) },
      { brand: "playn", channel: "youtube", metric: "videos", value: Number(s.videoCount) });
    okKeys.push("collect:yt-playn");
  } catch (e) { errs.push("yt playn: " + String((e as Error).message).slice(0, 90)); }

  const now = new Date().toISOString();
  if (out.length) await sb.from("hq_metrics").insert(out.map((m) => ({ ...m, at: now, source: "server" })));
  for (const i of issues) await sb.rpc("hq_open", { k: i.k, b: i.b, ch: i.ch, sev: "info", t: i.t, d: i.d, src: "detect" });
  for (const k of okKeys) await sb.rpc("hq_close", { k, note: "숫자 수집 정상" });
  return J({ ok: true, metrics: out.length, errors: errs });
});
