// aff-comment-dm v10 — 여러 인스타 계정의 댓글 키워드 → 제휴 링크 DM(비공개 답장 1회) + 공개 대댓글
// DM 내용 우선순위: aff_dm_posts(게시물별) → 캡션의 N°번호(playn.kr/pick/picks.json) → aff_dm_accounts.dm_message
// 토큰: hq_tokens 'ig:<account>'. 인증: x-job-secret = hq_tokens 'sns:job_secret'.
// 기준: Instagram private replies — 댓글당 1회, 7일 안. 키워드 아닌 댓글엔 손대지 않음.
// v3 (2026-12-08): 고지 문구를 링크 종류별로 붙임(쿠팡 / 알리익스프레스).
// v6 (2026-12-10): ANY_COMMENT 계정(생활공략집·30분 인테리어)은 상품 릴스(aff_dm_posts 등록) 댓글이면 키워드가 아니어도 보낸다
//   (12/10 카플레이 릴스에 '카플레이' 댓글이 키워드 불일치로 빠짐).
// v5 (2026-12-09): 프로필 조회가 consent 오류로 막히면 버튼 누름을 팔로우로 보고 그 게시물 링크를 보낸다(전엔 아무것도 안 보내고 멈췄음).
// v4 (2026-12-09): 팔로우 확인(aff_dm_accounts.follow_gate). 켜진 계정은 댓글에 링크 대신 [팔로우했어요] 버튼 DM을 먼저 보내고,
//   mode=inbox 가 대화함에서 답한 사람의 is_user_follow_business 를 확인해 팔로우 중이면 링크 DM, 아니면 다시 안내(최대 5번).
//   참고: munbanggu-comment-dm v4 와 같은 방식. 사용자가 먼저 메시지를 보내야 프로필 조회가 된다(user-profile 문서).
// v9 (2026-12-11): 갓나온(account 'gatnaon') 추가 — 토큰은 yeokjeon_config.ig_token 을 쓴다(발행 함수와 같은 토큰).
//   안내 문구의 @계정은 실제 인스타 아이디(me.username)로 표시. 제휴 링크가 없는 DM(공식 페이지 링크)엔 수수료 고지를 붙이지 않음.
//   DM 접근이 꺼진 계정은 댓글을 건드리지 않고 넘어감(켜지면 자동 시작).
// v10 (2026-12-15): 플레이앤(account 'playn_no.1') 추가 — 사장님 "게임 이름은 영상에 안 쓰고, 팔로우하고 '플레이앤' 댓글 달면 보내준다".
//   토큰은 playand_config.ig_token_playn(발행 함수와 같은 토큰). 안내 문구는 '링크' 대신 '게임 이름'(WHAT 표).
import { createClient } from "jsr:@supabase/supabase-js@2";
const GRAPH = "https://graph.instagram.com/v25.0";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const norm = (t: string) => t.replace(/[\s.,!~?'"`·\-_]+/g, "").toLowerCase();
const tok = async (n: string) => (await sb.from("hq_tokens").select("token").eq("name", n).maybeSingle()).data?.token ?? "";
const unq = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v)).replace(/^"+|"+$/g, "");
// 계정별 토큰 위치가 다른 경우(갓나온·플레이앤은 발행 함수 설정표에 있음)
async function acctToken(account: string) {
  if (account === "gatnaon") return (await sb.from("yeokjeon_config").select("value").eq("key", "ig_token").maybeSingle()).data?.value ?? "";
  if (account === "playn_no.1") return unq((await sb.from("playand_config").select("value").eq("key", "ig_token_playn").maybeSingle()).data?.value);
  return await tok(`ig:${account}`);
}
const DISCLOSE_CP = "\n\n이 메시지의 링크는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.";
const DISCLOSE_ALI = "\n\n이 메시지의 링크는 알리익스프레스 제휴 링크로, 구매 시 일정액의 수수료를 제공받을 수 있습니다.";
// 캡션에 알리 고지를 이미 넣는 계정은 DM에 알리 고지를 붙이지 않는다(사장님 2026-12-09)
const ALI_CAPTION_ONLY = new Set(["saenghwal.gongryak"]);
const ANY_COMMENT = new Set(["saenghwal.gongryak", "30min.interior", "gatnaon"]);
// 제휴 링크가 아닌 정보 링크만 보내는 계정
const NO_AFF = new Set(["gatnaon", "playn_no.1"]);
// 안내 문구에서 무엇을 보내준다고 할지 (기본: 링크)
const WHAT: Record<string, string> = { "playn_no.1": "게임 이름" };
let CUR_ACCT = "";
const what = () => WHAT[CUR_ACCT] ?? "링크";
function disclose(t: string) {
  if (/수수료/.test(t)) return "";
  const cp = /coupang\.com/i.test(t), ali = /aliexpress\.com/i.test(t);
  if (!cp && !ali) return NO_AFF.has(CUR_ACCT) ? "" : DISCLOSE_CP;
  return (cp ? DISCLOSE_CP : "") + (ali && !ALI_CAPTION_ONLY.has(CUR_ACCT) ? DISCLOSE_ALI : "");
}
const REPLY = () => [
  `DM으로 ${what()} 보내드렸어요 📩 안 보이면 메시지 요청함도 확인해 주세요!`,
  "방금 DM 보냈어요! 요청함에 있을 수도 있어요 📎",
  `${what()} 보내드렸어요 🙂 DM 확인해 주세요`,
];
const REPLY_GATE = () => [
  `DM 보냈어요 📩 팔로우하고 [팔로우했어요] 누르면 ${what()} 바로 가요!`,
  "DM 확인해 주세요! 팔로우 후 버튼 한 번만 눌러주시면 보내드려요 📎",
  "보내드렸어요 🙂 팔로우하고 DM 버튼 눌러주세요",
];
const BTN = "팔로우했어요 ✅";
const QR = [{ content_type: "text", title: BTN, payload: "AFF_FOLLOWED" }];
const gateDm = (brand: string, acct: string) => `안녕하세요, ${brand}이에요 🙌\n${what()} 바로 보내드릴게요!\n\n@${acct} 팔로우하고 아래 [팔로우했어요] 버튼을 눌러주세요.\n확인되면 바로 보내드려요.`;
const gateDmPlain = (brand: string, acct: string) => `안녕하세요, ${brand}이에요 🙌\n${what()} 바로 보내드릴게요!\n\n@${acct} 팔로우하고 이 메시지에 '완료'라고 답장 주세요.\n확인되면 바로 보내드려요.`;
const notYet = (acct: string) => `아직 팔로우가 확인되지 않았어요 🥲\n@${acct} 팔로우하고 버튼을 한 번 더 눌러주세요!`;
const GIVE_UP = () => `팔로우 확인이 계속 안 돼서 여기서 멈출게요 🙏\n팔로우 후 이 대화에 '${CUR_ACCT === "playn_no.1" ? "플레이앤" : "링크"}'라고 보내주시면 다시 확인해드려요.`;
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
let PICKS: any[] | null = null;
async function picks() {
  if (PICKS) return PICKS;
  try { PICKS = await fetch("https://playn.kr/pick/picks.json", { headers: { "Cache-Control": "no-cache" } }).then((r) => r.json()); } catch { PICKS = []; }
  return PICKS!;
}
async function pickDm(caption: string, brand: string) {
  const nos = [...String(caption ?? "").matchAll(/N°\s?(\d+)/g)].map((x) => Number(x[1]));
  if (!nos.length) return null;
  const P = await picks();
  const items = nos.map((n) => P.find((p: any) => p.no === n)).filter((x: any) => x?.link);
  if (!items.length) return null;
  return `안녕하세요, ${brand}이에요 📎\n영상 속 제품 링크 보내드려요.\n\n` + items.map((p: any) => `N°${p.no} ${p.name}\n${p.link}`).join("\n\n") + `\n\n다른 추천템은 playn.kr/pick 에 모아 뒀어요.`;
}
async function send(H: Record<string, string>, igId: string, recipient: Record<string, string>, text: string, qr = false) {
  const message: any = { text };
  if (qr) message.quick_replies = QR;
  const r = await fetch(`${GRAPH}/${igId}/messages`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ recipient, message }) });
  const out = await r.json().catch(() => ({}));
  return { ok: r.ok, out };
}

// 확인 DM에 답한 사람 → 팔로우 확인 → 링크
async function inbox(a: any, H: Record<string, string>, igId: string, me: any, dry: boolean) {
  const handle = me.username || a.account;
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data: gated } = await sb.from("aff_dm_log").select("comment_id,commenter_id,username,igsid,dm_text,sent_at,created_at,gate_checks,gate_last_msg")
    .eq("account", a.account).eq("status", "gated").gte("created_at", since);
  if (!gated?.length) return { gated: 0 };
  const conv = await fetch(`${GRAPH}/me/conversations?platform=instagram&fields=participants,updated_time,messages.limit(6){id,from,message,created_time}&limit=40`, { headers: H }).then((r) => r.json());
  if (conv.error) return { gated: gated.length, error: conv.error.message };
  const seen: any[] = [];
  let delivered = 0, nudged = 0, errors = 0;
  for (const c of conv.data ?? []) {
    const other = (c.participants?.data ?? []).find((p: any) => String(p.id) !== igId && p.username !== me.username);
    if (!other) continue;
    const rows = gated.filter((g: any) => g.igsid === String(other.id) || g.commenter_id === String(other.id) || (g.username && g.username === other.username))
      .sort((x: any, y: any) => Date.parse(x.sent_at ?? x.created_at) - Date.parse(y.sent_at ?? y.created_at));
    if (!rows.length) continue;
    const row: any = rows[0];
    const msgs = (c.messages?.data ?? []).filter((m: any) => String(m.from?.id ?? "") !== igId && m.from?.username !== me.username);
    const last = msgs.sort((x: any, y: any) => Date.parse(y.created_time) - Date.parse(x.created_time))[0];
    if (!last || last.id === row.gate_last_msg || Date.parse(last.created_time) < Date.parse(row.sent_at ?? row.created_at) - 5000) continue;
    const igsid = String(other.id);
    const prof = await fetch(`${GRAPH}/${igsid}?fields=username,is_user_follow_business`, { headers: H }).then((r) => r.json());
    if (dry) { seen.push({ u: other.username, text: String(last.message ?? "").slice(0, 40), follows: prof.is_user_follow_business ?? null, err: prof.error?.message ?? null }); continue; }
    const patch: any = { igsid, gate_last_msg: last.id, gate_checks: (row.gate_checks ?? 0) + 1, updated_at: new Date().toISOString() };
    // v5: 버튼을 눌러도 프로필 조회가 "User consent is required"로 막히는 경우가 있다(12/9 실측 2건).
    //   이때 아무것도 안 보내면 손님은 확인 DM만 받고 끝나므로, 버튼(또는 답장)을 누른 것을 팔로우 신호로 보고 링크를 보낸다.
    const consentBlocked = !!prof.error && /consent/i.test(String(prof.error.message ?? ""));
    if (prof.error && !consentBlocked) { errors++; patch.error = `profile: ${prof.error.message}`.slice(0, 300); }
    else if (consentBlocked || prof.is_user_follow_business === true) {
      const text = row.dm_text || a.dm_message || "";
      const r = await send(H, igId, { id: igsid }, text + disclose(text));
      if (r.ok) { patch.status = "sent"; patch.delivered_at = new Date().toISOString(); patch.message_id = r.out.message_id ?? null; patch.error = consentBlocked ? "profile consent 막힘 → 버튼 누름으로 보고 링크 보냄" : null; delivered++; }
      else { errors++; patch.error = JSON.stringify(r.out.error ?? r.out).slice(0, 300); }
    } else if (patch.gate_checks >= 5) {
      await send(H, igId, { id: igsid }, GIVE_UP());
      patch.status = "gate_stopped";
    } else {
      let r = await send(H, igId, { id: igsid }, notYet(handle), true);
      if (!r.ok) r = await send(H, igId, { id: igsid }, notYet(handle).replace("버튼을 한 번 더 눌러주세요", "'완료'라고 다시 답장 주세요"));
      nudged++;
    }
    await sb.from("aff_dm_log").update(patch).eq("comment_id", row.comment_id);
  }
  return dry ? { gated: gated.length, seen } : { gated: gated.length, delivered, nudged, errors };
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const auth = req.headers.get("x-job-secret") ?? "";
  const secret = await tok("sns:job_secret");
  if (!secret || auth !== secret) return J({ ok: false, error: "forbidden" }, 403);
  const mode = url.searchParams.get("mode") ?? "run";
  const dry = mode === "list" || mode === "inbox_list";
  const inboxOnly = mode === "inbox" || mode === "inbox_list";
  const only = url.searchParams.get("account");
  const { data: accts } = await sb.from("aff_dm_accounts").select("*").eq("enabled", true);
  const { data: posts } = await sb.from("aff_dm_posts").select("*");
  const P = new Map((posts ?? []).map((p: any) => [p.media_id, p]));
  const out: any[] = [];
  for (const a of accts ?? []) {
    if (only && a.account !== only) continue;
    if (inboxOnly && !a.follow_gate) continue;
    CUR_ACCT = a.account;
    const token = await acctToken(a.account);
    if (!token) { out.push({ account: a.account, error: "no token" }); continue; }
    const H = { Authorization: `Bearer ${token}` };
    const me = await fetch(`${GRAPH}/me?fields=user_id,username`, { headers: H }).then((r) => r.json());
    if (me.error) { out.push({ account: a.account, error: me.error.message }); continue; }
    const igId = String(me.user_id);
    const handle = me.username || a.account;
    if (mode === "probe") {
      const cv = await fetch(`${GRAPH}/me/conversations?platform=instagram&limit=1`, { headers: H }).then((r) => r.json());
      out.push({ account: a.account, username: me.username, conversations: cv.error ? cv.error.message : "ok" }); continue;
    }
    // 메시지 접근이 꺼진 계정은 댓글을 건드리지 않고 넘어간다(켜지면 자동으로 시작, 그동안 달린 댓글은 7일 안이면 나중에 보냄)
    if (NO_AFF.has(a.account)) {
      const cv = await fetch(`${GRAPH}/me/conversations?platform=instagram&limit=1`, { headers: H }).then((r) => r.json());
      if (cv.error && /disabled access/i.test(String(cv.error.message ?? ""))) { out.push({ account: a.account, skipped: "DM 접근 꺼짐" }); continue; }
    }
    if (inboxOnly) { out.push({ account: a.account, username: me.username, inbox: await inbox(a, H, igId, me, dry) }); continue; }
    const gate = !!a.follow_gate;
    const brand = a.brand ?? a.account;
    const media = await fetch(`${GRAPH}/me/media?fields=id,timestamp,comments_count,caption&limit=25`, { headers: H }).then((r) => r.json());
    if (media.error) { out.push({ account: a.account, error: media.error.message }); continue; }
    const res: any = { account: a.account, username: me.username, gate, checked: 0, sent: 0, gated: 0, failed: 0, armed: 0, list: [] as any[] };
    for (const m of media.data ?? []) {
      if (Date.now() - Date.parse(m.timestamp) > 8 * 864e5) continue;
      const p: any = P.get(m.id);
      const dmText = p?.dm_message || (await pickDm(m.caption, brand)) || a.dm_message;
      if (!dmText) continue;
      res.armed++;
      if (!m.comments_count) continue;
      const kws = [...(a.keywords ?? []), ...(p?.keywords ?? [])].map(norm).filter(Boolean);
      const r = await fetch(`${GRAPH}/${m.id}/comments?fields=id,text,username,timestamp,from&limit=50`, { headers: H }).then((x) => x.json());
      if (r.error) { res.error = r.error.message; continue; }
      for (const c of r.data ?? []) {
        res.checked++;
        if (String(c.from?.id ?? "") === igId || c.username === me.username) continue;
        const t = norm(String(c.text ?? ""));
        // 상품 릴스(aff_dm_posts 등록)는 키워드가 아니어도 댓글이면 보낸다 (제품명·이모지 댓글도 손님)
        const anyComment = !!p && ANY_COMMENT.has(a.account) && t.length > 0;
        if (!anyComment && !kws.some((k) => t.includes(k))) continue;
        if (Date.now() - Date.parse(c.timestamp) > 7 * 864e5 - 36e5) continue;
        const { data: prev } = await sb.from("aff_dm_log").select("*").eq("comment_id", c.id).maybeSingle();
        if (dry) { res.list.push({ media: m.id, u: c.username, t: String(c.text).slice(0, 40), log: prev?.status ?? null }); continue; }
        if (prev && (["sent", "gated", "gate_stopped"].includes(prev.status) || prev.attempts >= 3)) continue;
        const attempts = (prev?.attempts ?? 0) + 1;
        if (!prev) await sb.from("aff_dm_log").insert({ comment_id: c.id, account: a.account, media_id: m.id, username: c.username ?? null, commenter_id: c.from?.id ? String(c.from.id) : null, comment_text: String(c.text ?? "").slice(0, 300), status: "sending", dm_text: dmText });
        let sr;
        if (gate) {
          sr = await send(H, igId, { comment_id: c.id }, gateDm(brand, handle), true);
          if (!sr.ok) sr = await send(H, igId, { comment_id: c.id }, gateDmPlain(brand, handle));
        } else sr = await send(H, igId, { comment_id: c.id }, dmText + disclose(dmText));
        const status = sr.ok ? (gate ? "gated" : "sent") : "failed";
        const err = sr.ok ? null : JSON.stringify(sr.out.error ?? sr.out).slice(0, 400);
        let replyId: string | null = prev?.reply_id ?? null;
        if (sr.ok) {
          gate ? res.gated++ : res.sent++;
          if (!replyId) {
            const rr = await fetch(`${GRAPH}/${c.id}/replies?message=${encodeURIComponent(pick(gate ? REPLY_GATE() : REPLY()))}`, { method: "POST", headers: H });
            const ro = await rr.json().catch(() => ({}));
            if (rr.ok && ro.id) replyId = ro.id;
          }
        } else res.failed++;
        await sb.from("aff_dm_log").update({ status, attempts, message_id: sr.out?.message_id ?? null, reply_id: replyId, error: err, dm_text: dmText, sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("comment_id", c.id);
      }
    }
    if (!dry) delete res.list;
    if (gate && !dry) res.inbox = await inbox(a, H, igId, me, false);
    out.push(res);
  }
  return J({ ok: true, out });
});
