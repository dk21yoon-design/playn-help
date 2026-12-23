// v16 2026-12-24: 유튜브 썸네일을 영상 처리 완료 뒤에 넣기(대기줄 mb_yt_thumbs)
// v15 2026-12-22: 유튜브 업로드 후 썸네일 지정·youtube.tags 우선
// playn-publish: Play N 인스타(@playn_no.1) 미디어 업로드 · 캐러셀/릴스 예약 발행 · 토큰 설정/갱신 · 릴스 클립 사용 기록(clips)
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const G = "https://graph.instagram.com/v21.0";
const FB = "https://graph.facebook.com/v22.0";
const APP_ID = "1730706071252388";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, x-playand-key", "access-control-allow-methods": "GET,POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });
const H = (h: string) => new Response(h, { headers: { "content-type": "text/html; charset=utf-8" } });
const cfg = async (k: string) => (await sb.from("playand_config").select("value").eq("key", k).maybeSingle()).data?.value as string | undefined;
const setCfg = (k: string, v: string) => sb.from("playand_config").upsert({ key: k, value: v });
const log = (source: string, payload: unknown) => sb.from("playand_log").insert({ source, payload });
let BASE = G;
async function gpost(path: string, p: Record<string, string>, t: string) {
  const r = await fetch(`${BASE}/${path}`, { method: "POST", body: new URLSearchParams({ ...p, access_token: t }) });
  return await r.json();
}
async function gget(path: string, p: Record<string, string>, t: string) {
  const u = new URL(`${BASE}/${path}`); for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v); u.searchParams.set("access_token", t);
  return await (await fetch(u)).json();
}
async function waitReady(id: string, t: string) {
  for (let i = 0; i < 24; i++) {
    const s = await gget(id, { fields: "status_code" }, t);
    if (s.status_code === "FINISHED") return true;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`container ${id} ${s.status_code}`);
    await new Promise((r) => setTimeout(r, 4000));
  }
  return false;
}
const page = (msg = "") => `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Play N 인스타 연결</title>
<body style="font-family:sans-serif;max-width:520px;margin:40px auto;padding:0 16px;background:#0B0B10;color:#fff">
<h2>PLAY <span style="color:#FF2E6E">N</span> 인스타 자동 발행 연결</h2>
<p style="color:#aaa">Meta 개발자 앱에서 발급받은 <b>@playn_no.1</b> 액세스 토큰을 붙여넣으세요. 토큰은 서버에만 저장되고 화면·채팅에 남지 않아요.</p>
<form method=post><textarea name=token rows=5 style="width:100%;font-size:14px" required></textarea><br><br>
<button style="background:#FF2E6E;color:#fff;border:0;padding:14px 24px;border-radius:999px;font-size:16px">저장하고 연결 확인</button></form>
<p style="margin-top:24px">${msg}</p></body>`;

const fbPage = (msg = "") => `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Play N 페이스북 연결</title>
<body style="font-family:sans-serif;max-width:560px;margin:40px auto;padding:0 16px;background:#0B0B10;color:#fff">
<h2>PLAY <span style="color:#FF2E6E">N</span> 페이스북 로그인 연결 (인스타 음악용)</h2>
<p style="color:#aaa">값은 서버에만 저장되고 화면·채팅에 남지 않아요.</p>
<form method=post>
<p><b>1. 사용자 액세스 토큰</b> (Graph API 탐색기에서 생성)</p><textarea name=token rows=4 style="width:100%;font-size:14px" required></textarea>
<p><b>2. 앱 시크릿 코드</b> (앱 설정 → 기본 설정, 60일 자동 연장용)</p><input name=secret type=password style="width:100%;font-size:14px;padding:8px">
<br><br><button style="background:#FF2E6E;color:#fff;border:0;padding:14px 24px;border-radius:999px;font-size:16px">저장하고 연결 확인</button></form>
<p style="margin-top:24px;line-height:1.6">${msg}</p></body>`;

async function fbget(path: string, p: Record<string, string>) {
  const u = new URL(`${FB}/${path}`); for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
  return await (await fetch(u)).json();
}
async function fbLong(tok: string, secret: string) {
  const r = await fbget("oauth/access_token", { grant_type: "fb_exchange_token", client_id: APP_ID, client_secret: secret, fb_exchange_token: tok });
  return r.access_token as string | undefined;
}

// ── 다른 채널 동시 발행 (인스타 발행 성공한 릴스 → 페이스북 페이지 릴스 · 스레드 · 유튜브 쇼츠)
const TH = "https://graph.threads.net/v1.0";
const YTCB = "https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-publish/ytcb";
const CH = ["facebook", "threads", "youtube"] as const;
async function channelReady(ch: string) {
  if (ch === "facebook") return !!(await cfg("fb_user_token_playn")) && (await cfg("xpost_facebook")) === "on";
  if (ch === "threads") return !!(await cfg("threads_token_playn"));
  if (ch === "youtube") return !!(await cfg("yt_refresh_playn"));
  return false;
}
async function queueXpost(qid: number) {
  for (const ch of CH) if (await channelReady(ch)) await sb.from("playn_xpost").upsert({ queue_id: qid, channel: ch }, { onConflict: "queue_id,channel", ignoreDuplicates: true });
}
const cleanTitle = (t: string) => String(t ?? "").replace(/^[A-Z]+\d+\s*/, "").trim();
// ── 채널별 최적화 (2026-10-09 리서치: 옵시디언 20 채널별 숏폼 최적화)
// 큐의 channel_meta = { youtube: {title, description, video_url}, threads: {text, topic, video_url, poll:[2~4개], poll_text}, facebook: {caption, video_url} } 가 있으면 그대로 쓰고, 없으면 자동 생성
// video_url: 채널 전용 버전(빌더 --variant=yt|fb|th). 없으면 기본 영상(it.video_url)
const videoFor = (it: any, ch: string) => metaOf(it, ch).video_url || it.video_url;
const metaOf = (it: any, ch: string) => (it?.channel_meta && typeof it.channel_meta === "object" ? it.channel_meta[ch] ?? {} : {});
const stripTags = (t: string) => t.replace(TAGS_RE, "").replace(/[ \t]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t);
// 스레드: 인스타 캡션을 자르지 않고 짧은 대화형 글(첫 줄 훅 + 핵심 1문단 + 질문). 주제 태그는 topic_tag 파라미터로 따로
function threadsText(it: any) {
  const m = metaOf(it, "threads"); if (m.text) return cut(String(m.text), 450);
  const paras = stripTags(String(it.caption ?? "").replace(/^@@\s*/, "")).split(/\n\s*\n/).map((x) => x.trim()).filter((x) => x && !/^(영상|정보|출처|음악)\s*[:：(]/.test(x));
  const q = String(it.first_comment ?? "").split("\n")[0].trim();
  let t = paras[0] ?? "";
  if (paras[1] && (t + "\n\n" + paras[1]).length <= 280) t += "\n\n" + paras[1];
  if (q && !t.includes(q)) t += "\n\n" + q;
  return cut(t, 450);
}
function threadsTopic(it: any) {
  const m = metaOf(it, "threads");
  const raw = m.topic ?? ((String(it.caption ?? "").match(TAGS_RE) ?? [])[0] ?? "").slice(1);
  return String(raw).replace(/[.&]/g, "").replace(/_/g, " ").slice(0, 50).trim();
}
// 유튜브 제목: 내부 관리 번호·[시리즈] 표기를 빼고 검색어형 60자 이내 (#shorts는 필수 아님 → 붙이지 않음)
function ytTitle(it: any) {
  const m = metaOf(it, "youtube"); if (m.title) return String(m.title).slice(0, 100);
  return cut(cleanTitle(it.title).replace(/^\[[^\]]+\]\s*/, "").trim(), 60);
}
const capFor = (ch: string, it: any) => {
  const c = String(it.caption ?? "").replace(/^@@\s*/, "");
  if (ch === "threads") return threadsText(it);
  if (ch === "youtube") return (metaOf(it, "youtube").description ?? c) + YT_FOOTER;
  // 페이스북: Meta 권장 "링크 없는 캡션 + 해시태그 5개 이하" → 예약 링크는 페이지 프로필 버튼으로
  if (ch === "facebook") return metaOf(it, "facebook").caption ?? c;
  return c;
};
// ── 노출(SEO) 규칙: 인스타 해시태그는 캡션+첫 댓글 합쳐 5개까지(2025.12~ 인스타 제한), 스레드는 주제 태그 1개, 유튜브는 tags 필드로
const TAGS_RE = /#[^\s#]+/g;
function capTags(caption: string, fc = "", max = 5) {
  const seen = new Set<string>(); let n = 0; const dropped: string[] = [];
  const pass = (t: string) => t.replace(TAGS_RE, (m) => { const k = m.toLowerCase(); if (seen.has(k) || n >= max) { dropped.push(m); return ""; } seen.add(k); n++; return m; });
  const c = pass(caption).replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const f = pass(fc).replace(/[ \t]{2,}/g, " ").trim();
  return { caption: c, first_comment: f, dropped };
}
const tagsOf = (t: string) => [...new Set((String(t ?? "").match(TAGS_RE) ?? []).map((x) => x.slice(1).replace(/_/g, " ")))];
const BRAND_TAGS = ["플레이앤", "게임파티룸", "홍대파티룸", "연남동파티룸", "Play N"];
const YT_FOOTER = "\n\n📍 플레이앤 게임파티룸 (홍대루프탑 · 연남루프탑 · 연트럴파크)\n게이밍 PC 5대 · 노래방 · 루프탑 바베큐 · 홍대입구역 1~5분\n예약·특가 👉 https://playn.kr/?from=yt\n인스타 👉 https://www.instagram.com/playn_no.1/";

async function videoBytes(u: string) { const r = await fetch(u); if (!r.ok) throw new Error("video fetch " + r.status); return new Uint8Array(await r.arrayBuffer()); }

async function postFacebook(it: any) {
  const ut = await cfg("fb_user_token_playn");
  const acc = await fbget("me/accounts", { fields: "id,name,access_token,instagram_business_account{username}", limit: "100", access_token: ut! });
  const pg = (acc.data ?? []).find((p: any) => p.instagram_business_account?.username === "playn_no.1") ?? acc.data?.[0];
  if (!pg?.access_token) throw new Error("page token: " + JSON.stringify(acc.error?.message ?? acc).slice(0, 200));
  const st = await (await fetch(`${FB}/${pg.id}/video_reels`, { method: "POST", body: new URLSearchParams({ upload_phase: "start", access_token: pg.access_token }) })).json();
  if (!st.video_id) throw new Error("fb start: " + JSON.stringify(st).slice(0, 300));
  const bin = await videoBytes(videoFor(it, "facebook"));
  const up = await (await fetch(`https://rupload.facebook.com/video-upload/v22.0/${st.video_id}`, { method: "POST", headers: { Authorization: "OAuth " + pg.access_token, offset: "0", file_size: String(bin.length) }, body: bin })).json();
  if (!up.success) throw new Error("fb upload: " + JSON.stringify(up).slice(0, 300));
  const fin = await (await fetch(`${FB}/${pg.id}/video_reels`, { method: "POST", body: new URLSearchParams({ upload_phase: "finish", video_id: st.video_id, video_state: "PUBLISHED", description: capFor("facebook", it), access_token: pg.access_token }) })).json();
  if (!fin.success) throw new Error("fb finish: " + JSON.stringify(fin).slice(0, 300));
  return { id: st.video_id, url: `https://www.facebook.com/reel/${st.video_id}` };
}

async function postThreads(it: any) {
  const t = await cfg("threads_token_playn"); const uid = await cfg("threads_user_playn");
  const c = await (await fetch(`${TH}/${uid}/threads`, { method: "POST", body: new URLSearchParams({ media_type: "VIDEO", video_url: videoFor(it, "threads"), text: capFor("threads", it), ...(threadsTopic(it) ? { topic_tag: threadsTopic(it) } : {}), access_token: t! }) })).json();
  if (!c.id) throw new Error("threads container: " + JSON.stringify(c).slice(0, 300));
  for (let i = 0; i < 30; i++) {
    const s = await (await fetch(`${TH}/${c.id}?fields=status,error_message&access_token=${t}`)).json();
    if (s.status === "FINISHED") break;
    if (s.status === "ERROR" || s.status === "EXPIRED") throw new Error("threads status: " + JSON.stringify(s).slice(0, 300));
    await new Promise((r) => setTimeout(r, 4000));
  }
  const p = await (await fetch(`${TH}/${uid}/threads_publish`, { method: "POST", body: new URLSearchParams({ creation_id: c.id, access_token: t! }) })).json();
  if (!p.id) throw new Error("threads publish: " + JSON.stringify(p).slice(0, 300));
  const info = await (await fetch(`${TH}/${p.id}?fields=permalink&access_token=${t}`)).json();
  // 투표는 텍스트 글에만 붙음 → 영상 글에 답글로 투표 달기 (답글 = 스레드가 가장 크게 보는 신호)
  const poll = metaOf(it, "threads").poll;
  if (Array.isArray(poll) && poll.length >= 2) {
    try {
      const keys = ["option_a", "option_b", "option_c", "option_d"];
      const pa = Object.fromEntries(poll.slice(0, 4).map((o: string, i: number) => [keys[i], String(o).slice(0, 25)]));
      const rc = await (await fetch(`${TH}/${uid}/threads`, { method: "POST", body: new URLSearchParams({ media_type: "TEXT", text: String(metaOf(it, "threads").poll_text ?? "골라줘 👇").slice(0, 400), poll_attachment: JSON.stringify(pa), reply_to_id: p.id, access_token: t! }) })).json();
      if (rc.id) { await new Promise((r) => setTimeout(r, 3000)); await fetch(`${TH}/${uid}/threads_publish`, { method: "POST", body: new URLSearchParams({ creation_id: rc.id, access_token: t! }) }); }
      else await log("threads_poll_fail", { queue: it.id, res: rc });
    } catch (e) { await log("threads_poll_fail", { queue: it.id, error: String(e).slice(0, 200) }); }
  }
  return { id: p.id, url: info.permalink ?? null };
}

async function ytAccess() {
  const r = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: (await cfg("yt_client_id"))!, client_secret: (await cfg("yt_client_secret"))!, refresh_token: (await cfg("yt_refresh_playn"))!, grant_type: "refresh_token" }) })).json();
  if (!r.access_token) throw new Error("yt token: " + JSON.stringify(r).slice(0, 200));
  return r.access_token as string;
}
async function postYoutube(it: any) {
  const at = await ytAccess();
  const bin = await videoBytes(videoFor(it, "youtube"));
  const title = ytTitle(it);
  const ytTags: string[] = []; let tl = 0;
  for (const t of [...(Array.isArray(metaOf(it, "youtube").tags) ? metaOf(it, "youtube").tags : []), ...tagsOf(it.caption), ...BRAND_TAGS, "쇼츠", "게임추천"]) { if (tl + t.length + 3 > 480) break; if (!ytTags.includes(t)) { ytTags.push(t); tl += t.length + 3; } }
  const meta = { snippet: { title: title.slice(0, 100), description: capFor("youtube", it).slice(0, 4900), tags: ytTags, categoryId: "20", defaultLanguage: "ko", defaultAudioLanguage: "ko" }, status: { privacyStatus: (await cfg("yt_privacy")) ?? "public", selfDeclaredMadeForKids: false } };
  const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", { method: "POST", headers: { Authorization: "Bearer " + at, "content-type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(bin.length) }, body: JSON.stringify(meta) });
  const loc = init.headers.get("location"); if (!loc) throw new Error("yt init: " + (await init.text()).slice(0, 300));
  let up: any = {};
  for (let i = 0; i < 2 && !up.id; i++) {
    const r = await fetch(loc, { method: "PUT", headers: { "content-type": "video/mp4" }, body: bin });
    const txt = await r.text(); try { up = JSON.parse(txt); } catch { up = { error: txt.slice(0, 120), status: r.status }; }
    if (!up.id) await new Promise((res) => setTimeout(res, 3000));
  }
  if (!up.id) throw new Error("yt upload: " + JSON.stringify(up).slice(0, 300));
  // v16 2026-12-24: 쇼츠 세로 썸네일은 영상 처리가 끝난 뒤에 넣어야 적용된다(유튜브 공식 문서). 업로드 직후에 넣으면 200이 와도 쇼츠 탭에는 영상 장면이 걸린다.
  // 대기줄 mb_yt_thumbs에만 넣고 mb-yt-upload의 thumb_worker(5분마다)가 처리 완료 확인 → 넣기 → shortsAspectRatio 확인 → 재시도한다. (youtube.thumbnail_url → 없으면 cover_url)
  let thumb: string | null = null;
  const tu = metaOf(it, "youtube").thumbnail_url ?? it.cover_url;
  if (tu && /\.(jpe?g|png)(\?|$)/i.test(String(tu))) {
    const q = await sb.from("mb_yt_thumbs").upsert({ video_id: up.id, channel: "playn", episode: String(it.id), thumb_url: String(tu), status: "pending", attempts: 0, next_at: new Date(Date.now() + 3 * 60000).toISOString() });
    thumb = q.error ? "queue fail " + q.error.message : "queued";
    await log(q.error ? "yt_thumb_fail" : "yt_thumb_queued", { queue: it.id, video: up.id, thumb });
  } else await log("yt_thumb_fail", { queue: it.id, video: up.id, thumb: "커버 주소 없음" });
  return { id: up.id, url: `https://youtube.com/shorts/${up.id}`, privacy: up.status?.privacyStatus, thumb };
}

// 유튜브 공개 지킴이: 최근 업로드가 비공개로 잠기면 공개로 되돌림 (youtube 범위 토큰 필요)
async function ytGuard() {
  if (!(await cfg("yt_refresh_playn"))) return { skip: "no yt" };
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const { data: rows } = await sb.from("playn_xpost").select("id,ext_id").eq("channel", "youtube").eq("status", "published").gte("updated_at", since).not("ext_id", "is", null);
  if (!rows?.length) return { checked: 0 };
  const at = await ytAccess();
  const lr = await (await fetch("https://www.googleapis.com/youtube/v3/videos?part=status&id=" + rows.map((r: any) => r.ext_id).join(","), { headers: { Authorization: "Bearer " + at } })).json();
  const out: any[] = [];
  for (const v of lr.items ?? []) {
    const st = v.status ?? {};
    if (st.privacyStatus === "public") { out.push({ id: v.id, privacy: "public" }); continue; }
    const ur = await fetch("https://www.googleapis.com/youtube/v3/videos?part=status", { method: "PUT", headers: { Authorization: "Bearer " + at, "content-type": "application/json" }, body: JSON.stringify({ id: v.id, status: { ...st, privacyStatus: "public" } }) });
    const uj = await ur.json().catch(() => ({}));
    const ok = ur.ok && uj.status?.privacyStatus === "public";
    out.push({ id: v.id, privacy: st.privacyStatus, fixed: ok, error: ok ? undefined : (uj.error?.message ?? ur.status) });
    await log(ok ? "yt_made_public" : "yt_public_failed", { id: v.id, error: ok ? null : (uj.error?.message ?? ur.status) });
  }
  if (lr.error) out.push({ error: lr.error.message });
  return { checked: rows.length, out };
}

async function xpostDue(max = 2) {
  const { data: rows } = await sb.from("playn_xpost").select("*").eq("status", "pending").lt("attempts", 3).order("id").limit(max);
  const out: any[] = [];
  for (const x of rows ?? []) {
    const { data: it } = await sb.from("playn_ig_queue").select("*").eq("id", x.queue_id).maybeSingle();
    if (!it?.video_url) { await sb.from("playn_xpost").update({ status: "skipped", error: "no video", updated_at: new Date().toISOString() }).eq("id", x.id); continue; }
    try {
      const r = x.channel === "facebook" ? await postFacebook(it) : x.channel === "threads" ? await postThreads(it) : await postYoutube(it);
      await sb.from("playn_xpost").update({ status: "published", ext_id: r.id, url: r.url, error: null, attempts: x.attempts + 1, updated_at: new Date().toISOString() }).eq("id", x.id);
      await log("xpost_published", { queue: x.queue_id, channel: x.channel, url: r.url });
      out.push({ ...x, ok: true, url: r.url });
    } catch (e) {
      const n = String(e).slice(0, 500), a = x.attempts + 1;
      await sb.from("playn_xpost").update({ status: a >= 3 ? "failed" : "pending", error: n, attempts: a, updated_at: new Date().toISOString() }).eq("id", x.id);
      await log("xpost_failed", { queue: x.queue_id, channel: x.channel, error: n });
      out.push({ ...x, ok: false, error: n });
    }
  }
  return out;
}

const setupPage = (title: string, body: string, msg = "") => `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>${title}</title>
<body style="font-family:sans-serif;max-width:560px;margin:40px auto;padding:0 16px;background:#0B0B10;color:#fff;line-height:1.6">
<h2>PLAY <span style="color:#FF2E6E">N</span> ${title}</h2><p style="color:#aaa">값은 서버에만 저장되고 화면·채팅에 남지 않아요.</p>${body}<p style="margin-top:24px">${msg}</p></body>`;
const btn = `<button style="background:#FF2E6E;color:#fff;border:0;padding:14px 24px;border-radius:999px;font-size:16px">저장하고 연결 확인</button>`;

// playn.kr/connect 페이지용 (Supabase 기본 도메인은 HTML을 text/plain으로 내보내서 설정 화면은 홈페이지에서 띄움)
async function connectApi(b: any) {
  if (b.ch === "fb") {
    let tok = String(b.token ?? "").trim(); const secret = String(b.secret ?? "").trim() || (await cfg("fb_app_secret_playn")) || "";
    if (!tok) return { ok: false, msg: "토큰을 넣어 주세요" };
    if (secret) { const l = await fbLong(tok, secret); if (l) { tok = l; await setCfg("fb_app_secret_playn", secret); } }
    const acc = await fbget("me/accounts", { fields: "name,instagram_business_account{id,username}", limit: "100", access_token: tok });
    if (!acc.data) return { ok: false, msg: "토큰 확인 실패: " + JSON.stringify(acc.error?.message ?? acc).slice(0, 200) };
    const pg = acc.data.find((p: any) => p.instagram_business_account?.username === "playn_no.1");
    if (!pg) return { ok: false, msg: "@playn_no.1이 연결된 페이지를 못 찾았어요. 토큰 만들 때 「게임파티룸 플레이앤」 페이지와 인스타 계정을 선택해 주세요." };
    const perms = await fbget("me/permissions", { access_token: tok });
    const has = (n: string) => (perms.data ?? []).some((x: any) => x.permission === n && x.status === "granted");
    const missing = ["instagram_basic", "instagram_content_publish", "pages_show_list", "pages_read_engagement"].filter((n) => !has(n));
    if (missing.length) return { ok: false, msg: "인스타 발행에 필요한 권한이 빠졌어요: " + missing.join(", ") + " (기존 연결은 그대로 유지했어요)" };
    await setCfg("fb_user_token_playn", tok); await setCfg("fb_ig_id_playn", pg.instagram_business_account.id); await setCfg("fb_page_name_playn", pg.name);
    const canPage = has("pages_manage_posts"); await setCfg("xpost_facebook", canPage ? "on" : "off");
    await log("fb_setup", { page: pg.name, via: "connect", page_post: canPage });
    return { ok: true, msg: `페이지 「${pg.name}」 연결 완료 · 인스타 음악 유지 · 페이스북 릴스 동시 발행 ${canPage ? "켜짐 ✅" : "꺼짐 (pages_manage_posts 권한 없음)"}` };
  }
  if (b.ch === "th") {
    const tok = String(b.token ?? "").trim();
    const me = await (await fetch(`${TH}/me?fields=id,username&access_token=${encodeURIComponent(tok)}`)).json();
    if (!me.id) return { ok: false, msg: "토큰 확인 실패: " + JSON.stringify(me.error?.message ?? me).slice(0, 200) };
    await setCfg("threads_token_playn", tok); await setCfg("threads_user_playn", String(me.id));
    await log("threads_setup", { username: me.username });
    return { ok: true, msg: `스레드 @${me.username} 연결 완료 ✅` };
  }
  if (b.ch === "yt") {
    const cid = String(b.cid ?? "").trim(), cs = String(b.cs ?? "").trim();
    if (!cid || !cs) return { ok: false, msg: "클라이언트 ID와 보안 비밀번호를 넣어 주세요" };
    await setCfg("yt_client_id", cid); await setCfg("yt_client_secret", cs);
    const state = crypto.randomUUID(); await setCfg("yt_oauth_state", state);
    const go = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: cid, redirect_uri: YTCB, response_type: "code", scope: "https://www.googleapis.com/auth/youtube", access_type: "offline", prompt: "consent", state });
    return { ok: true, go, msg: "구글 로그인으로 이동해요" };
  }
  if (b.ch === "status") return { ok: true, ready: Object.fromEntries(await Promise.all(CH.map(async (c) => [c, await channelReady(c)]))) };
  return { ok: false, msg: "unknown" };
}

// 인스타 스토리 자동 공유: 발행 성공한 릴스(영상)·캐러셀(첫 장)을 스토리로 한 번 더 (설정 story_auto=off면 끔)
async function postStory(it: any) {
  if ((await cfg("story_auto")) === "off") return { skip: "off" };
  const t = await cfg("ig_token_playn"); if (!t) return { skip: "no ig token" };
  const prev = BASE; BASE = G;
  try {
    const p: Record<string, string> = { media_type: "STORIES" };
    if (it.video_url) p.video_url = it.video_url; else if (it.story_image_url || it.image_urls?.[0]) p.image_url = it.story_image_url ?? it.image_urls[0]; else return { skip: "no media" };
    const c = await gpost("me/media", p, t);
    if (!c.id) throw new Error("story container: " + JSON.stringify(c).slice(0, 200));
    if (!(await waitReady(c.id, t))) throw new Error("story not ready");
    const pub = await gpost("me/media_publish", { creation_id: c.id }, t);
    if (!pub.id) throw new Error("story publish: " + JSON.stringify(pub).slice(0, 200));
    await log("ig_story_published", { queue: it.id, story: pub.id });
    return { ok: true, id: pub.id };
  } catch (e) { await log("ig_story_failed", { queue: it.id, error: String(e).slice(0, 300) }); return { ok: false, error: String(e).slice(0, 200) }; }
  finally { BASE = prev; }
}

// 인스타 성과 수집: 최근 30일 발행물의 조회·도달·공유·저장·평균 시청시간 → playn_ig_insights (주간 비교용)
const seriesOf = (t: string) => { const m = String(t ?? "").match(/^([A-Z]+)\d*\s*(\[[^\]]+\])?/); return m ? (m[2] ?? m[1]) : "기타"; };
async function collectInsights(days = 30) {
  const t = await cfg("ig_token_playn"); if (!t) return { skip: "no token" };
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const { data: rows } = await sb.from("playn_ig_queue").select("id,title,ig_media_id,video_url,published_at").eq("status", "published").gte("published_at", since).not("ig_media_id", "is", null);
  const out: any[] = [];
  for (const r of rows ?? []) {
    const reel = !!r.video_url;
    const metrics = reel ? "views,reach,likes,comments,saved,shares,total_interactions,ig_reels_avg_watch_time" : "views,reach,likes,comments,saved,shares,total_interactions";
    const j = await (await fetch(`${G}/${r.ig_media_id}/insights?metric=${metrics}&access_token=${t}`)).json();
    if (!j.data) { out.push({ id: r.id, error: j.error?.message?.slice(0, 120) }); continue; }
    const v: Record<string, number> = {}; for (const d of j.data) v[d.name] = d.values?.[0]?.value ?? d.total_value?.value ?? null;
    await sb.from("playn_ig_insights").upsert({ queue_id: r.id, media_id: r.ig_media_id, title: r.title, series: seriesOf(r.title), kind: reel ? "reel" : "carousel", published_at: r.published_at, views: v.views, reach: v.reach, likes: v.likes, comments: v.comments, saved: v.saved, shares: v.shares, total_interactions: v.total_interactions, avg_watch_ms: v.ig_reels_avg_watch_time ?? null, raw: v, fetched_at: new Date().toISOString() });
    out.push({ id: r.id, views: v.views, reach: v.reach });
  }
  await log("ig_insights", { n: out.length, errors: out.filter((x) => x.error).length });
  return { n: out.length, out };
}

async function publishDue() {
  const { data: rows } = await sb.from("playn_ig_queue").select("*").in("status", ["ready", "publishing"]).lte("publish_at", new Date().toISOString()).order("publish_at").limit(1);
  const it = rows?.[0]; if (!it) return { skip: "nothing due" };
  // 인스타 음악(audio_id)이 붙은 릴스만 페이스북 로그인 경로, 나머지는 검증된 인스타 로그인 경로
  const fbTok = await cfg("fb_user_token_playn"); const fbIg = await cfg("fb_ig_id_playn");
  let token = await cfg("ig_token_playn"); let me = "me"; BASE = G;
  if (it.audio_id && fbTok && fbIg) { token = fbTok; me = fbIg; BASE = FB; }
  if (!token) { await log("ig_skip", { reason: "no token" }); return { skip: "no token" }; }
  { const fx = capTags(it.caption ?? "", it.first_comment ?? "");
    if (fx.dropped.length) { await sb.from("playn_ig_queue").update({ caption: fx.caption, first_comment: fx.first_comment || null }).eq("id", it.id); it.caption = fx.caption; it.first_comment = fx.first_comment || null; await log("ig_tags_trimmed", { id: it.id, dropped: fx.dropped }); } }
  try {
    let cid = it.ig_media_id as string | null;
    if (!cid && it.video_url) {
      const useAudio = !!(it.audio_id && BASE === FB);
      const p: Record<string, string> = { media_type: "REELS", video_url: (useAudio && it.video_url_silent) ? it.video_url_silent : it.video_url, caption: it.caption ?? "", share_to_feed: "true" };
      if (it.cover_url) p.cover_url = it.cover_url;
      if (useAudio) p.audio_configuration = JSON.stringify({ audio_id: it.audio_id, audio_volume: 100, video_volume: 1 });
      const c = await gpost(`${me}/media`, p, token);
      if (!c.id) throw new Error("reel: " + JSON.stringify(c).slice(0, 300));
      cid = c.id;
      await sb.from("playn_ig_queue").update({ status: "publishing", ig_media_id: cid, error_note: null }).eq("id", it.id);
    }
    if (!cid) {
      const kids: string[] = [];
      for (const u of it.image_urls as string[]) {
        const c = await gpost(`${me}/media`, { image_url: u, is_carousel_item: "true" }, token);
        if (!c.id) throw new Error("child: " + JSON.stringify(c).slice(0, 300));
        kids.push(c.id);
      }
      for (const k of kids) await waitReady(k, token);
      const c = await gpost(`${me}/media`, { media_type: "CAROUSEL", children: kids.join(","), caption: it.caption ?? "" }, token);
      if (!c.id) throw new Error("carousel: " + JSON.stringify(c).slice(0, 300));
      cid = c.id;
      await sb.from("playn_ig_queue").update({ status: "publishing", ig_media_id: cid, error_note: null }).eq("id", it.id);
    }
    if (!(await waitReady(cid!, token))) return { pending: it.id };
    const pub = await gpost(`${me}/media_publish`, { creation_id: cid! }, token);
    if (!pub.id) throw new Error("publish: " + JSON.stringify(pub).slice(0, 300));
    const info = await gget(pub.id, { fields: "permalink" }, token);
    // 댓글은 항상 인스타 로그인 토큰으로 (페이스북 토큰엔 댓글 권한 없음)
    if (it.first_comment) {
      const igTok = await cfg("ig_token_playn");
      const cr = await (await fetch(`${G}/${pub.id}/comments`, { method: "POST", body: new URLSearchParams({ message: it.first_comment, access_token: igTok ?? token }) })).json();
      if (!cr.id) await log("ig_comment_fail", { id: it.id, res: cr });
    }
    await sb.from("playn_ig_queue").update({ status: "published", ig_media_id: pub.id, permalink: info.permalink ?? null, published_at: new Date().toISOString() }).eq("id", it.id);
    await log("ig_published", { id: it.id, permalink: info.permalink, via: BASE === FB ? "facebook_login" : "instagram_login", audio_id: it.audio_id ?? null });
    if (it.video_url) await queueXpost(it.id).catch(() => null);
    const story = await postStory(it).catch((e) => ({ ok: false, error: String(e) }));
    return { published: it.id, permalink: info.permalink, story };
  } catch (e) {
    const n = String(e).slice(0, 500);
    await sb.from("playn_ig_queue").update({ status: "failed", error_note: n }).eq("id", it.id);
    await log("ig_failed", { id: it.id, error: n });
    return { failed: it.id, error: n };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  // 유튜브 OAuth 콜백 (구글이 키 없이 호출 → state 값으로 검증)
  if (url.pathname.endsWith("/ytcb")) {
    const back = (q: Record<string, string>) => Response.redirect("https://playn.kr/connect/?" + new URLSearchParams(q), 302);
    const st = await cfg("yt_oauth_state");
    if (!st || url.searchParams.get("state") !== st) return back({ yt: "fail", m: "연결 링크가 만료됐어요. 다시 시작해 주세요." });
    const r = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ code: url.searchParams.get("code") ?? "", client_id: (await cfg("yt_client_id"))!, client_secret: (await cfg("yt_client_secret"))!, redirect_uri: YTCB, grant_type: "authorization_code" }) })).json();
    if (!r.refresh_token) return back({ yt: "fail", m: "실패: " + JSON.stringify(r.error_description ?? r.error ?? r).slice(0, 150) });
    await setCfg("yt_refresh_playn", r.refresh_token); await setCfg("yt_oauth_state", "");
    const ch = await (await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: "Bearer " + r.access_token } })).json();
    const name = ch.items?.[0]?.snippet?.title ?? "(채널 확인 안 됨)";
    await log("yt_setup", { channel: name });
    return back({ yt: "ok", m: `유튜브 채널 「${name}」 연결 완료 ✅` });
  }
  const key = await cfg("intake_key");
  const parts = url.pathname.split("/");
  const auth = req.headers.get("x-playand-key") ?? (parts.includes(key ?? "__") ? key : "");
  if (!key || auth !== key) return new Response("not found", { status: 404, headers: CORS });
  const mode = parts.includes("fbsetup") ? "fbsetup" : parts.includes("thsetup") ? "thsetup" : parts.includes("ytsetup") ? "ytsetup" : parts.includes("setup") ? "setup" : (url.searchParams.get("mode") ?? "");

  if (mode === "connect" && req.method === "POST") return J(await connectApi(await req.json().catch(() => ({}))));
  if (mode === "thsetup") {
    const form = `<form method=post><p><b>스레드 액세스 토큰</b> (Meta 앱 → 사용 사례 → Threads API → 설정 → 사용자 토큰 생성기)</p><textarea name=token rows=4 style="width:100%;font-size:14px" required></textarea><br><br>${btn}</form>`;
    if (req.method !== "POST") return H(setupPage("스레드 연결", form));
    const tok = String((await req.formData()).get("token") ?? "").trim();
    const me = await (await fetch(`${TH}/me?fields=id,username&access_token=${encodeURIComponent(tok)}`)).json();
    if (!me.id) return H(setupPage("스레드 연결", form, "❌ 토큰 확인 실패: " + JSON.stringify(me.error?.message ?? me).slice(0, 200)));
    await setCfg("threads_token_playn", tok); await setCfg("threads_user_playn", String(me.id));
    await log("threads_setup", { username: me.username });
    return H(setupPage("스레드 연결", "", `✅ 스레드 @${me.username} 연결 완료. 다음 릴스부터 같이 올라가요.`));
  }
  if (mode === "ytsetup") {
    const cb = YTCB;
    const form = `<form method=post><p>구글 클라우드 → OAuth 클라이언트(웹 애플리케이션)의 <b>승인된 리디렉션 URI</b>에 아래 주소를 넣어 주세요.</p><p style="background:#222;padding:8px;word-break:break-all">${cb}</p><p><b>클라이언트 ID</b></p><input name=cid style="width:100%;padding:8px" required><p><b>클라이언트 보안 비밀번호</b></p><input name=cs type=password style="width:100%;padding:8px" required><br><br>${btn}</form>`;
    if (req.method !== "POST") return H(setupPage("유튜브 연결", form));
    const fd = await req.formData();
    await setCfg("yt_client_id", String(fd.get("cid") ?? "").trim()); await setCfg("yt_client_secret", String(fd.get("cs") ?? "").trim());
    const state = crypto.randomUUID(); await setCfg("yt_oauth_state", state);
    const go = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({ client_id: String(fd.get("cid")).trim(), redirect_uri: cb, response_type: "code", scope: "https://www.googleapis.com/auth/youtube", access_type: "offline", prompt: "consent", state });
    return H(setupPage("유튜브 연결", `<p><a href="${go}" style="display:inline-block;background:#FF2E6E;color:#fff;padding:14px 24px;border-radius:999px;text-decoration:none">구글 로그인하고 유튜브 채널 선택 →</a></p>`));
  }
  if (mode === "preview") { // 채널별 글 미리보기 (발행 없음)
    const { data: it } = await sb.from("playn_ig_queue").select("*").eq("id", Number(url.searchParams.get("id"))).maybeSingle();
    return J(it ? { youtube: { title: ytTitle(it), description: capFor("youtube", it) }, threads: { text: threadsText(it), topic_tag: threadsTopic(it), chars: threadsText(it).length, poll: metaOf(it, "threads").poll ?? null }, facebook: capFor("facebook", it), instagram: it.caption, videos: { instagram: it.video_url_silent || it.video_url, youtube: videoFor(it, "youtube"), facebook: videoFor(it, "facebook"), threads: videoFor(it, "threads") } } : { error: "no item" });
  }
  if (mode === "story" && req.method === "POST") { const b = await req.json(); const { data: it } = await sb.from("playn_ig_queue").select("*").eq("id", Number(b.id)).maybeSingle(); return J(it ? await postStory(it) : { error: "no item" }); }
  if (mode === "insights") return J(await collectInsights(Number(url.searchParams.get("days")) || 30).catch((e) => ({ error: String(e) })));
  if (mode === "ytcheck") return J(await ytGuard().catch((e) => ({ error: String(e) })));
  if (mode === "xpost") {
    if (req.method === "POST") { const b = await req.json(); if (b.backfill) await queueXpost(Number(b.backfill)); return J({ ok: true, ran: await xpostDue(Number(b.max) || 2) }); }
    const { data } = await sb.from("playn_xpost").select("queue_id,channel,status,url,error,attempts").order("id", { ascending: false }).limit(20);
    return J({ ready: Object.fromEntries(await Promise.all(CH.map(async (c) => [c, await channelReady(c)]))), items: data });
  }

  if (mode === "fbsetup") {
    if (req.method !== "POST") return H(fbPage());
    const fd = await req.formData();
    let tok = String(fd.get("token") ?? "").trim(); const secret = String(fd.get("secret") ?? "").trim();
    if (secret) { const l = await fbLong(tok, secret); if (l) { tok = l; await setCfg("fb_app_secret_playn", secret); } }
    const acc = await fbget("me/accounts", { fields: "name,instagram_business_account{id,username}", limit: "100", access_token: tok });
    if (!acc.data) return H(fbPage(`❌ 토큰 확인 실패: ${JSON.stringify(acc.error?.message ?? acc).slice(0, 220)}`));
    const pg = acc.data.find((p: any) => p.instagram_business_account?.username === "playn_no.1");
    if (!pg) return H(fbPage(`❌ @playn_no.1이 연결된 페이지를 못 찾았어요. 「게임파티룸 플레이앤」 페이지에 @playn_no.1을 연결한 뒤, 토큰 만들 때 그 페이지와 계정을 선택해 주세요. (페이지: ${acc.data.map((p: any) => p.name).join(", ") || "없음"})`));
    const igId = pg.instagram_business_account.id;
    const au = await fbget("ig_audio", { audio_type: "music", user_id: igId, access_token: tok });
    await setCfg("fb_user_token_playn", tok); await setCfg("fb_ig_id_playn", igId); await setCfg("fb_page_name_playn", pg.name);
    const perms = await fbget("me/permissions", { access_token: tok });
    const canPage = (perms.data ?? []).some((x: any) => x.permission === "pages_manage_posts" && x.status === "granted");
    await setCfg("xpost_facebook", canPage ? "on" : "off");
    await log("fb_setup", { page: pg.name, ig: pg.instagram_business_account.username, long_lived: !!secret, audio_ok: !!au.audio, audio_err: au.error?.message ?? null });
    return H(fbPage(`✅ 연결 완료: 페이지 「${pg.name}」 ↔ @${pg.instagram_business_account.username}<br>${secret ? "60일 토큰으로 저장(매주 자동 연장)" : "⚠️ 앱 시크릿이 없어 1~2시간짜리 토큰이에요. 시크릿도 넣어주세요."}<br>인스타 음악 검색: ${au.audio ? "✅ 사용 가능 (" + au.audio.length + "곡 확인)" : "❌ " + (au.error?.message ?? "응답 없음")}<br>페이스북 페이지 릴스 동시 발행: ${canPage ? "✅ 켜짐" : "❌ 꺼짐 (토큰 만들 때 pages_manage_posts 권한 추가 필요)"}`));
  }
  if (mode === "audio") {
    const tok = await cfg("fb_user_token_playn"); const igId = await cfg("fb_ig_id_playn");
    if (!tok || !igId) return J({ error: "facebook login not connected" }, 400);
    const p: Record<string, string> = { audio_type: url.searchParams.get("type") ?? "music", user_id: igId, access_token: tok };
    const q = url.searchParams.get("q"); if (q) p.search_query = q;
    const r = await fbget("ig_audio", p);
    return J(r.audio ? { audio: r.audio.map((a: any) => ({ audio_id: a.audio_id, title: a.title, artist: a.display_artist ?? a.ig_username, duration_s: Math.round((a.duration_in_ms ?? 0) / 1000), preview: a.download_url ?? a.on_platform_audio_preview_link ?? null })) } : r);
  }
  // 릴스 클립 사용 기록 (모든 시리즈 공용 · 같은 영상 구간 재사용 방지). GET=전체 목록, POST {reel, rows:[{key,name,start,end}]}=그 릴스 기록 교체
  if (mode === "clips") {
    if (req.method === "POST") {
      const b = await req.json();
      if (!b?.reel || !Array.isArray(b.rows)) return J({ ok: false, error: "reel, rows required" }, 400);
      await sb.from("playn_clip_registry").delete().eq("reel", b.reel);
      if (b.rows.length) {
        const { error } = await sb.from("playn_clip_registry").insert(b.rows.map((r: any) => ({ reel: b.reel, key: String(r.key), name: r.name ?? null, start_s: Number(r.start ?? 0), end_s: Number(r.end ?? 0) })));
        if (error) return J({ ok: false, error: error.message }, 500);
      }
      return J({ ok: true, n: b.rows.length });
    }
    const out: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await sb.from("playn_clip_registry").select("reel,key,name,start_s,end_s").order("id").range(from, from + 999);
      if (!data?.length) break; out.push(...data.map((r) => ({ reel: r.reel, key: r.key, name: r.name, start: r.start_s, end: r.end_s })));
      if (data.length < 1000) break;
    }
    return J({ ok: true, rows: out });
  }

  if (mode === "setup") {
    if (req.method !== "POST") return H(page());
    const token = String((await req.formData()).get("token") ?? "").trim();
    const me = await gget("me", { fields: "user_id,username,account_type" }, token);
    if (!me.username) return H(page(`❌ 토큰 확인 실패: ${JSON.stringify(me.error?.message ?? me).slice(0, 200)}`));
    await setCfg("ig_token_playn", token); await setCfg("ig_user_playn", String(me.user_id ?? me.id));
    await log("ig_setup", { username: me.username, account_type: me.account_type });
    return H(page(`✅ @${me.username} 연결 완료 (${me.account_type}). 이제 창을 닫으셔도 돼요.`));
  }
  if (mode === "upload" && req.method === "POST") {
    let path: string, type: string | undefined, bin: Uint8Array;
    if ((req.headers.get("content-type") ?? "").includes("json")) {
      const j = await req.json(); path = j.path; type = j.type;
      bin = Uint8Array.from(atob(j.b64), (c) => c.charCodeAt(0));
    } else {
      path = url.searchParams.get("path") ?? ""; type = req.headers.get("content-type") ?? undefined;
      bin = new Uint8Array(await req.arrayBuffer());
    }
    const up = await sb.storage.from("playn-media").upload(path, bin, { contentType: type ?? "image/jpeg", upsert: true });
    if (up.error) return J({ ok: false, error: up.error.message }, 500);
    return J({ ok: true, url: sb.storage.from("playn-media").getPublicUrl(path).data.publicUrl });
  }
  if (mode === "refresh") {
    const ft = await cfg("fb_user_token_playn"); const fs = await cfg("fb_app_secret_playn");
    if (ft && fs) { const l = await fbLong(ft, fs); if (l) await setCfg("fb_user_token_playn", l); await log("fb_refresh", { ok: !!l }); }
    const t = await cfg("ig_token_playn"); if (!t) return J({ skip: "no token" });
    const r = await (await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${t}`)).json();
    const tt = await cfg("threads_token_playn");
    if (tt) { const tr = await (await fetch(`https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${tt}`)).json(); if (tr.access_token) await setCfg("threads_token_playn", tr.access_token); await log("threads_refresh", { ok: !!tr.access_token }); }
    if (r.access_token) { await setCfg("ig_token_playn", r.access_token); await log("ig_refresh", { ok: true, expires_in: r.expires_in }); }
    else await log("ig_refresh", { ok: false, r });
    return J({ ok: !!r.access_token });
  }
  if (mode === "status") {
    const t = await cfg("ig_token_playn");
    const { data } = await sb.from("playn_ig_queue").select("id,title,publish_at,status,permalink,error_note,audio_id").order("id", { ascending: false }).limit(10);
    return J({ token: !!t, facebook_login: !!(await cfg("fb_user_token_playn")), queue: data });
  }
  const res = await publishDue();
  const xp = await xpostDue().catch((e) => [{ error: String(e) }]);
  const yg = new Date().getUTCMinutes() < 10 ? await ytGuard().catch((e) => ({ error: String(e) })) : undefined;
  return J({ ...res, xpost: xp, ytguard: yg });
});

