// 공용 SNS 발행기 (2026-12-04) — 인스타(Instagram 로그인 API)·스레드
// v3 (2026-12-05): 스레드도 첫 댓글(first_comment → 내 글에 답글) + 주제 태그(topic_tag 열, 1개)
// v4 (2026-12-05): 인스타 체험판 릴스 — trial 열(SS_PERFORMANCE=잘 되면 인스타가 알아서 프로필로 / MANUAL=앱에서 직접)
//       → trial_params.graduation_strategy (메타 Content Publishing API, 2025-12-03 지원). 처음 보는 사람에게만 먼저 노출
//       ?mode=trialcheck&acct=<계정>&video=<주소>  발행 없이 체험판 컨테이너만 만들어 API가 받는지 확인
// v5 (2026-12-23): 인스타 캐러셀에 영상이 있으면 영상 처리(FINISHED)를 기다린 뒤 묶는다. container_id 에 kids:<id,…> 로 잠시 저장
// 큐: sns_publish_queue (draft → 사장님 '발행해' 후 ready → processing → published)
// 토큰: hq_tokens 'ig:<계정>' / 'th:<계정>' (없으면 기존 채널 설정표에서 찾음)
// 모드: 기본=발행 처리, ?mode=refresh 토큰 갱신(20일 넘은 것), ?mode=check 토큰 점검
//       ?mode=store&ticket=..&kind=ig|th  본문=토큰 (Meta 대시보드 화면에서 바로 저장, 15분짜리 1회용 티켓 hq_tokens sns:store_ticket)
import { createClient } from "jsr:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const IG = "https://graph.instagram.com/v23.0/";
const TH = "https://graph.threads.net/v1.0/";
const CORS = { "Access-Control-Allow-Origin": "*" };
const LEGACY: Record<string, [string, string]> = {
  "ig:playn_no.1": ["playand_config", "ig_token_playn"],
  "th:playn_no.1": ["playand_config", "threads_token_playn"],
  "ig:gatnaon": ["yeokjeon_config", "ig_token"],
  "ig:ai.munbanggu": ["munbanggu_config", "ig_token"],
};
const unq = (v: unknown) => String(v ?? "").replace(/^"|"$/g, "");
async function token(name: string): Promise<string | null> {
  const { data } = await sb.from("hq_tokens").select("token").eq("name", name).maybeSingle();
  if (data?.token) return unq(data.token);
  const l = LEGACY[name]; if (!l) return null;
  const r = await sb.from(l[0]).select("value").eq("key", l[1]).maybeSingle();
  return r.data?.value ? unq(r.data.value) : null;
}
async function api(base: string, method: string, path: string, params: Record<string, string>) {
  const q = new URLSearchParams(params);
  const r = method === "GET" ? await fetch(base + path + "?" + q) : await fetch(base + path, { method, body: q });
  const j = await r.json(); if (!r.ok || j.error) throw new Error(JSON.stringify(j.error ?? j).slice(0, 400)); return j;
}
async function igStep(r: any, tk: string) {
  if (r.status === "ready") {
    let p: Record<string, string> = { caption: r.caption ?? "", access_token: tk };
    if (r.media_type === "REELS") { p = { ...p, media_type: "REELS", video_url: r.video_url, share_to_feed: String(r.share_to_feed ?? true) }; if (r.cover_url) p.cover_url = r.cover_url; else if (r.thumb_offset_ms) p.thumb_offset = String(r.thumb_offset_ms);
      if (r.trial) { p.trial_params = JSON.stringify({ graduation_strategy: r.trial === "MANUAL" ? "MANUAL" : "SS_PERFORMANCE" }); delete p.share_to_feed; } }
    else if (r.media_type === "IMAGE") p.image_url = r.image_url;
    else if (r.media_type === "CAROUSEL") {
      const ids: string[] = [];
      for (const c of (r.children ?? [])) { const cp: Record<string, string> = { is_carousel_item: "true", access_token: tk }; if (c.video_url) { cp.media_type = "VIDEO"; cp.video_url = c.video_url; } else cp.image_url = c.image_url; ids.push((await api(IG, "POST", "me/media", cp)).id); }
      if ((r.children ?? []).some((c: any) => c.video_url)) return { status: "processing", container_id: "kids:" + ids.join(",") };
      p = { ...p, media_type: "CAROUSEL", children: ids.join(",") };
    } else throw new Error("인스타는 TEXT 불가");
    const c = await api(IG, "POST", "me/media", p); return { status: "processing", container_id: c.id };
  }
  if (String(r.container_id ?? "").startsWith("kids:")) {
    const ids = r.container_id.slice(5).split(",");
    for (const id of ids) {
      const s = await api(IG, "GET", id, { fields: "status_code", access_token: tk });
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED") return { status: (r.attempts ?? 0) >= 4 ? "error" : "ready", container_id: null, error: "child " + id + " " + s.status_code };
      if (s.status_code !== "FINISHED") return null;
    }
    const c = await api(IG, "POST", "me/media", { caption: r.caption ?? "", media_type: "CAROUSEL", children: ids.join(","), access_token: tk });
    return { status: "processing", container_id: c.id, error: null };
  }
  const st = await api(IG, "GET", r.container_id, { fields: "status_code", access_token: tk });
  if (st.status_code === "ERROR" || st.status_code === "EXPIRED") return { status: "ready", container_id: null, error: "container " + st.status_code };
  if (st.status_code !== "FINISHED") return null;
  const m = await api(IG, "POST", "me/media_publish", { creation_id: r.container_id, access_token: tk });
  const pl = await api(IG, "GET", m.id, { fields: "permalink", access_token: tk });
  let err: string | null = null;
  if (r.first_comment) { try { await api(IG, "POST", `${m.id}/comments`, { message: r.first_comment, access_token: tk }); } catch (e) { err = "comment: " + String(e); } }
  return { status: "published", media_id: m.id, permalink: pl.permalink, error: err };
}
async function thStep(r: any, tk: string) {
  if (r.status === "ready") {
    let p: Record<string, string> = { text: r.caption ?? "", access_token: tk };
    if (r.topic_tag) p.topic_tag = String(r.topic_tag).replace(/^#/, "").slice(0, 50);
    if (r.media_type === "TEXT") p.media_type = "TEXT";
    else if (r.media_type === "IMAGE") { p.media_type = "IMAGE"; p.image_url = r.image_url; }
    else if (r.media_type === "REELS") { p.media_type = "VIDEO"; p.video_url = r.video_url; }
    else if (r.media_type === "CAROUSEL") {
      const ids: string[] = [];
      for (const c of (r.children ?? [])) { const cp: Record<string, string> = { is_carousel_item: "true", access_token: tk }; if (c.video_url) { cp.media_type = "VIDEO"; cp.video_url = c.video_url; } else { cp.media_type = "IMAGE"; cp.image_url = c.image_url; } ids.push((await api(TH, "POST", "me/threads", cp)).id); }
      p.media_type = "CAROUSEL"; p.children = ids.join(",");
    }
    const c = await api(TH, "POST", "me/threads", p); return { status: "processing", container_id: c.id };
  }
  const st = await api(TH, "GET", r.container_id, { fields: "status,error_message", access_token: tk });
  if (st.status === "ERROR" || st.status === "EXPIRED") return { status: "ready", container_id: null, error: "container " + st.status + " " + (st.error_message ?? "") };
  if (st.status && st.status !== "FINISHED") return null;
  const m = await api(TH, "POST", "me/threads_publish", { creation_id: r.container_id, access_token: tk });
  const pl = await api(TH, "GET", m.id, { fields: "permalink", access_token: tk });
  let err: string | null = null;
  if (r.first_comment) { // 스레드 첫 댓글 = 내 글에 바로 다는 답글
    try {
      const rc = await api(TH, "POST", "me/threads", { media_type: "TEXT", text: r.first_comment, reply_to_id: m.id, access_token: tk });
      await new Promise((ok) => setTimeout(ok, 3000));
      await api(TH, "POST", "me/threads_publish", { creation_id: rc.id, access_token: tk });
    } catch (e) { err = "reply: " + String(e).slice(0, 300); }
  }
  return { status: "published", media_id: m.id, permalink: pl.permalink, error: err };
}
async function refresh(force = false) {
  const { data } = await sb.from("hq_tokens").select("name,token,refreshed_at").or("name.like.ig:%,name.like.th:%");
  const out: unknown[] = [];
  for (const t of data ?? []) {
    const age = (Date.now() - new Date(t.refreshed_at ?? 0).getTime()) / 86400000;
    if (!force && age < 20) { out.push({ name: t.name, skip: Math.round(age) }); continue; }
    const url = t.name.startsWith("ig:") ? "https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=" : "https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=";
    try { const j = await (await fetch(url + unq(t.token))).json();
      if (j.access_token) { await sb.from("hq_tokens").update({ token: j.access_token, refreshed_at: new Date().toISOString() }).eq("name", t.name); out.push({ name: t.name, ok: true, days: Math.round((j.expires_in ?? 0) / 86400) }); }
      else out.push({ name: t.name, error: JSON.stringify(j.error ?? j).slice(0, 200) });
    } catch (e) { out.push({ name: t.name, error: String(e) }); }
  }
  return out;
}
async function check() {
  const { data } = await sb.from("hq_tokens").select("name").or("name.like.ig:%,name.like.th:%");
  const names = [...new Set([...(data ?? []).map((d) => d.name), ...Object.keys(LEGACY)])];
  const out: unknown[] = [];
  for (const n of names) { const tk = await token(n); if (!tk) { out.push({ name: n, missing: true }); continue; }
    try { const j = await api(n.startsWith("ig:") ? IG : TH, "GET", "me", { fields: "username", access_token: tk }); out.push({ name: n, ok: j.username }); } catch (e) { out.push({ name: n, error: String(e).slice(0, 160) }); } }
  return out;
}
async function store(req: Request, u: URL) {
  const t = (await sb.from("hq_tokens").select("token,refreshed_at").eq("name", "sns:store_ticket").maybeSingle()).data;
  if (!t || !t.token || t.token !== u.searchParams.get("ticket") || Date.now() - new Date(t.refreshed_at).getTime() > 15 * 60000) return new Response("bad ticket", { status: 403, headers: CORS });
  const kind = u.searchParams.get("kind") === "th" ? "th" : "ig";
  const tk = (await req.text()).trim();
  let j: any; let tok = tk; let days = 0;
  try {
    // 대시보드 토큰이 단기면 장기(60일)로 바꿈 시도
    j = await api(kind === "ig" ? IG : TH, "GET", "me", { fields: "username", access_token: tk });
    const rf = await (await fetch((kind === "ig" ? "https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=" : "https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=") + tk)).json();
    if (rf.access_token) { tok = rf.access_token; days = Math.round((rf.expires_in ?? 0) / 86400); }
  } catch (e) { return new Response("token invalid: " + String(e).slice(0, 200), { status: 400, headers: CORS }); }
  const name = `${kind}:${j.username}`;
  await sb.from("hq_tokens").upsert({ name, token: tok, label: (kind === "ig" ? "인스타 @" : "스레드 @") + j.username, refreshed_at: new Date().toISOString() });
  await sb.from("hq_tokens").update({ token: "" }).eq("name", "sns:store_ticket");
  return new Response(JSON.stringify({ ok: true, saved: name, days }), { headers: { ...CORS, "content-type": "application/json" } });
}
Deno.serve(async (req) => {
  const u = new URL(req.url);
  const mode = u.searchParams.get("mode");
  if (req.method === "OPTIONS") return new Response(null, { headers: { ...CORS, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "content-type" } });
  if (mode === "store") return await store(req, u);
  const sec = (await sb.from("hq_tokens").select("token").eq("name", "sns:job_secret").single()).data?.token;
  if (!sec || req.headers.get("x-sns-secret") !== sec) return new Response("forbidden", { status: 403 });
  if (mode === "refresh") return Response.json({ ok: true, out: await refresh(u.searchParams.get("force") === "1") });
  if (mode === "check") return Response.json({ ok: true, out: await check() });
  if (mode === "trialcheck") {
    const tk = await token("ig:" + (u.searchParams.get("acct") ?? ""));
    if (!tk) return Response.json({ ok: false, error: "토큰 없음" });
    try { const c = await api(IG, "POST", "me/media", { media_type: "REELS", video_url: u.searchParams.get("video") ?? "", caption: "trial check", trial_params: JSON.stringify({ graduation_strategy: "SS_PERFORMANCE" }), access_token: tk });
      return Response.json({ ok: true, container: c.id, note: "발행 안 함, 24시간 뒤 자동 만료" }); }
    catch (e) { return Response.json({ ok: false, error: String(e).slice(0, 400) }); }
  }
  const { data: rows } = await sb.from("sns_publish_queue").select("*").in("status", ["ready", "processing"]).lte("publish_at", new Date().toISOString()).order("publish_at").limit(5);
  if (!rows?.length) return Response.json({ ok: true, idle: true });
  const out: unknown[] = [];
  for (const r of rows) {
    const upd = (o: Record<string, unknown>) => sb.from("sns_publish_queue").update({ ...o, updated_at: new Date().toISOString() }).eq("id", r.id);
    try {
      const tk = await token((r.platform === "threads" ? "th:" : "ig:") + r.account);
      if (!tk) throw new Error("토큰 없음: " + r.platform + ":" + r.account);
      const res = r.platform === "threads" ? await thStep(r, tk) : await igStep(r, tk);
      if (!res) { out.push({ id: r.id, wait: true }); continue; }
      await upd({ ...res, attempts: (r.attempts ?? 0) + (r.status === "ready" ? 1 : 0) }); out.push({ id: r.id, ...res });
    } catch (e) {
      const n = (r.attempts ?? 0) + 1;
      await upd({ error: String(e).slice(0, 500), attempts: n, status: n >= 5 ? "error" : r.status }); out.push({ id: r.id, error: String(e) });
    }
  }
  return Response.json({ ok: true, out });
});
