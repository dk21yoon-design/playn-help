// playn-lab v2 (2026-12-31): 플레이앤랩 피드백 작업실 — 초안 올리기, 의뢰자 메모, 진행 상태, 알림
// 의뢰자는 프로젝트 링크 열쇠(token), 우리는 관리 키(admin_key)로 들어온다. 표와 파일은 전부 비공개.
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const bad = (m: string, s = 400) => J({ ok: false, error: m }, s);
const B = "lab-drafts", SITE = "https://playn.kr/lab/";
const str = (x: unknown, n: number) => { const s = String(x ?? "").trim().slice(0, n); return s || null; };
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "video/mp4": "mp4" };
const frac = (x: unknown) => { const n = Number(x); return x == null || !isFinite(n) ? null : Math.min(1, Math.max(0, n)); };

let cache: { at: number; v: Record<string, string> } | null = null;
async function cfg() {
  if (cache && Date.now() - cache.at < 60e3) return cache.v;
  const { data } = await sb.from("playand_config").select("key,value").in("key", ["admin_key", "macrodroid_webhook", "ntfy_topic"]);
  cache = { at: Date.now(), v: Object.fromEntries((data ?? []).map((r) => [r.key, r.value])) };
  return cache.v;
}
const same = (a: string, b: string) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, "a").replace(/\//g, "b").replace(/=/g, "");

// 의뢰자가 뭔가 남기면 사장님 휴대폰(ntfy)과 관제실에 알림. 프로젝트마다 10분에 한 번. 메모 내용은 알림에 넣지 않는다
async function tellUs(p: any, what: string, force = false) {
  await sb.from("hq_activity").insert({ who: "의뢰자", brand: "플레이앤랩", text: `${p.name}: ${what}`, link: "https://playn.kr/lab/" });
  if (p.last_push_at && +new Date(p.last_push_at) > Date.now()) return; // 연습용 작업은 알림을 꺼 둔다(미래 시각)
  if (!force && p.last_push_at && Date.now() - +new Date(p.last_push_at) < 600e3) return;
  const c = await cfg(); if (!c.ntfy_topic) return;
  await sb.from("lab_projects").update({ last_push_at: new Date().toISOString() }).eq("id", p.id);
  try { await fetch("https://ntfy.sh/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic: c.ntfy_topic, title: "플레이앤랩 작업실", message: `${p.name}: ${what}`, click: SITE, tags: ["memo"] }), signal: AbortSignal.timeout(5000) }); } catch { /* 알림 실패는 저장을 막지 않는다 */ }
}
async function room(p: any, admin: boolean) {
  const [{ data: vs }, { data: ms }] = await Promise.all([
    sb.from("lab_versions").select("id,no,note,link,screens,notified_at,created_at").eq("project_id", p.id).order("no"),
    sb.from("lab_memos").select("id,version_id,screen,x,y,at_sec,kind,body,photo,status,done_no,created_at,updated_at,lab_replies(id,who,body,created_at)").eq("project_id", p.id).order("id")]);
  const paths = [...(vs ?? []).flatMap((v: any) => v.screens.map((s: any) => s.path)), ...(ms ?? []).map((m: any) => m.photo)].filter(Boolean);
  const url: Record<string, string> = {};
  if (paths.length) { const { data } = await sb.storage.from(B).createSignedUrls(paths, 6 * 3600); (data ?? []).forEach((d: any) => { if (d.signedUrl) url[d.path] = d.signedUrl; }); }
  return {
    ok: true, project: { id: p.id, name: p.name, client: p.client, kind: p.kind, status: p.status, approved_no: p.approved_no, approved_at: p.approved_at, created_at: p.created_at, ...(admin ? { token: p.token, phone: p.phone, client_seen_at: p.client_seen_at } : {}) },
    versions: (vs ?? []).map((v: any) => ({ id: v.id, no: v.no, note: v.note, link: v.link, created_at: v.created_at, ...(admin ? { notified_at: v.notified_at } : {}), screens: v.screens.map((s: any) => ({ name: s.name, w: s.w, h: s.h, type: s.type, url: url[s.path] ?? null })) })),
    memos: (ms ?? []).map((m: any) => ({ ...m, photo: m.photo ? url[m.photo] ?? null : null, replies: (m.lab_replies ?? []).sort((a: any, b: any) => a.id - b.id), lab_replies: undefined })),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return bad("POST만 받아요", 405);
  let b: any; try { b = await req.json(); } catch { return bad("요청 형식 오류"); }
  const a = String(b.action ?? ""), now = () => new Date().toISOString();
  let admin = false, p: any = null;
  if (b.key || b.ticket) { // ticket: 서버에서 발급한 3시간짜리 작업용 열쇠(hq_issue_ticket). Claude가 초안을 올리고 메모를 읽을 때 쓴다
    const ok = b.key ? same(String(b.key), (await cfg()).admin_key) : /^[0-9a-f-]{36}$/i.test(String(b.ticket)) && !!(await sb.from("hq_job_tickets").select("token").eq("token", String(b.ticket)).like("purpose", "lab%").maybeSingle()).data && !!(await sb.rpc("hq_use_ticket", { p_token: String(b.ticket) })).data;
    if (!ok) return bad("관리 키가 맞지 않아요", 401);
    admin = true;
    if (b.project) p = (await sb.from("lab_projects").select("*").eq("id", Number(b.project)).maybeSingle()).data;
  } else {
    const t = String(b.token ?? ""); if (!/^[A-Za-z0-9]{24,64}$/.test(t)) return bad("링크가 올바르지 않아요", 401);
    p = (await sb.from("lab_projects").select("*").eq("token", t).maybeSingle()).data;
    if (!p) return bad("없는 링크예요. 받으신 주소를 다시 확인해 주세요", 404);
  }

  // ── 우리만 ──
  if (admin && a === "list") {
    const { data } = await sb.from("lab_projects").select("id,name,client,kind,status,approved_no,client_seen_at,created_at,lab_versions(no),lab_memos(status)").order("id", { ascending: false }).limit(200);
    return J({ ok: true, projects: (data ?? []).map((x: any) => ({ ...x, last: Math.max(0, ...x.lab_versions.map((v: any) => v.no)), fresh: x.lab_memos.filter((m: any) => m.status === "new").length, doing: x.lab_memos.filter((m: any) => ["doing", "ask", "extra"].includes(m.status)).length, total: x.lab_memos.length, lab_versions: undefined, lab_memos: undefined })) });
  }
  if (admin && a === "create") {
    const name = str(b.name, 60); if (!name) return bad("작업 이름을 적어 주세요");
    const { data, error } = await sb.from("lab_projects").insert({ token: newToken(), name, client: str(b.client, 40), phone: str(b.phone, 20)?.replace(/\D/g, "") || null, kind: str(b.kind, 30) }).select("*").single();
    return error ? bad("만들지 못했어요", 500) : J({ ok: true, id: data.id, token: data.token });
  }
  if (!p) return bad("작업을 찾지 못했어요", 404);

  if (a === "room") {
    await sb.from("lab_projects").update({ [admin ? "owner_seen_at" : "client_seen_at"]: now() }).eq("id", p.id);
    return J(await room(p, admin));
  }
  if (a === "upload") { // 비공개 저장소에 올릴 1회용 주소. 의뢰자는 사진만
    const ext = EXT[String(b.type)]; if (!ext || (!admin && ext === "mp4")) return bad("사진(PNG·JPG·WEBP)이나 MP4 영상만 올릴 수 있어요");
    if (!admin) { const { count } = await sb.from("lab_memos").select("id", { count: "exact", head: true }).eq("project_id", p.id).not("photo", "is", null); if ((count ?? 0) >= 100) return bad("사진은 100장까지예요"); }
    const path = `${p.id}/${admin ? "d" : "c"}/${crypto.randomUUID()}.${ext}`;
    const { data, error } = await sb.storage.from(B).createSignedUploadUrl(path);
    return error ? bad("올릴 준비를 못 했어요", 500) : J({ ok: true, path, url: data.signedUrl });
  }

  if (admin) {
    if (a === "version") {
      const sc = (Array.isArray(b.screens) ? b.screens : []).slice(0, 30).map((s: any) => ({ path: String(s.path ?? ""), name: str(s.name, 40) ?? "화면", w: Math.round(Number(s.w)) || null, h: Math.round(Number(s.h)) || null, type: s.type === "video" ? "video" : "image" })).filter((s: any) => s.path.startsWith(`${p.id}/d/`) && !s.path.includes(".."));
      if (!sc.length) return bad("화면을 한 장 이상 올려 주세요");
      const link = str(b.link, 500); if (link && !/^https:\/\//.test(link)) return bad("미리보기 주소는 https로 시작해야 해요");
      const { data: l } = await sb.from("lab_versions").select("no").eq("project_id", p.id).order("no", { ascending: false }).limit(1);
      const no = (l?.[0]?.no ?? 0) + 1;
      const { error } = await sb.from("lab_versions").insert({ project_id: p.id, no, note: str(b.note, 1000), link, screens: sc });
      if (error) return bad("올리지 못했어요. 다시 눌러 주세요", 500);
      if (Array.isArray(b.done) && b.done.length) await sb.from("lab_memos").update({ status: "done", done_no: no, updated_at: now() }).eq("project_id", p.id).in("id", b.done.map(Number).slice(0, 300));
      if (p.status === "approved") await sb.from("lab_projects").update({ status: "open", approved_no: null, approved_at: null }).eq("id", p.id);
      return J({ ok: true, no });
    }
    if (a === "notify") { // 사장님이 버튼을 눌렀을 때만 의뢰자에게 문자
      const { data: v } = await sb.from("lab_versions").select("*").eq("project_id", p.id).order("no", { ascending: false }).limit(1).maybeSingle();
      if (!v) return bad("먼저 초안을 올려 주세요"); if (!p.phone) return bad("의뢰자 전화번호가 없어요. 문구를 복사해서 보내 주세요");
      if (v.notified_at && Date.now() - +new Date(v.notified_at) < 600e3) return bad("조금 전에 보냈어요. 10분 뒤에 다시 보낼 수 있어요");
      const c = await cfg(); if (!c.macrodroid_webhook) return bad("문자 연결이 꺼져 있어요");
      const u = new URL(c.macrodroid_webhook); u.searchParams.set("phone", p.phone); u.searchParams.set("msg", `[플레이앤랩] ${p.name} ${v.no}차 초안이 올라왔습니다.\n보시고 화면 위에 바로 메모를 남겨 주세요.\n${SITE}#${p.token}`);
      let ok = false; try { ok = (await fetch(u.toString(), { signal: AbortSignal.timeout(10000) })).ok; } catch { /* 아래에서 알림 */ }
      if (!ok) return bad("문자를 보내지 못했어요. 문구를 복사해서 보내 주세요", 502);
      await sb.from("lab_versions").update({ notified_at: now() }).eq("id", v.id); return J({ ok: true });
    }
    if (a === "status") {
      if (!["new", "doing", "done", "ask", "extra"].includes(b.status)) return bad("상태 오류");
      const { data: l } = await sb.from("lab_versions").select("no").eq("project_id", p.id).order("no", { ascending: false }).limit(1);
      const { error } = await sb.from("lab_memos").update({ status: b.status, done_no: b.status === "done" ? l?.[0]?.no ?? null : null, updated_at: now() }).eq("id", Number(b.memo)).eq("project_id", p.id);
      return error ? bad("바꾸지 못했어요", 500) : J({ ok: true });
    }
    if (a === "edit") {
      const up: any = { name: str(b.name, 60) ?? p.name, client: str(b.client, 40), phone: str(b.phone, 20)?.replace(/\D/g, "") || null };
      if (b.status === "closed" || b.status === "open") up.status = b.status;
      await sb.from("lab_projects").update(up).eq("id", p.id); return J({ ok: true });
    }
    if (a === "relink") { const token = newToken(); await sb.from("lab_projects").update({ token }).eq("id", p.id); return J({ ok: true, token }); }
  } else if (p.status === "closed" && a !== "room") return bad("끝난 작업이에요. 더 필요한 게 있으면 연락해 주세요", 403);

  // ── 의뢰자(와 우리) ──
  const memo = async () => (await sb.from("lab_memos").select("*").eq("id", Number(b.memo)).eq("project_id", p.id).maybeSingle()).data;
  if (a === "reply") {
    const m = await memo(), body = str(b.body, 2000); if (!m || !body) return bad("내용을 적어 주세요");
    const { count } = await sb.from("lab_replies").select("id", { count: "exact", head: true }).eq("memo_id", m.id); if ((count ?? 0) >= 100) return bad("답이 너무 많아요. 새 메모로 남겨 주세요");
    await sb.from("lab_replies").insert({ memo_id: m.id, who: admin ? "us" : "client", body });
    await sb.from("lab_memos").update({ updated_at: now(), ...(!admin && ["ask", "done"].includes(m.status) ? { status: "new" } : {}) }).eq("id", m.id);
    if (!admin) await tellUs(p, "답을 남겼어요"); return J({ ok: true });
  }
  if (admin) return bad("모르는 요청");
  if (a === "memo") {
    const body = str(b.body, 2000); if (!body) return bad("내용을 적어 주세요");
    const { count } = await sb.from("lab_memos").select("id", { count: "exact", head: true }).eq("project_id", p.id); if ((count ?? 0) >= 500) return bad("메모는 500개까지예요");
    let vid: number | null = null; if (b.version) { const { data: v } = await sb.from("lab_versions").select("id").eq("id", Number(b.version)).eq("project_id", p.id).maybeSingle(); vid = v?.id ?? null; }
    const photo = String(b.photo ?? ""), row = { project_id: p.id, version_id: vid, screen: vid != null && b.screen != null ? Math.max(0, Math.min(29, Number(b.screen) || 0)) : null, x: vid ? frac(b.x) : null, y: vid ? frac(b.y) : null, at_sec: b.at_sec == null ? null : Math.max(0, Number(b.at_sec) || 0), kind: ["fix", "add", "wrong", "ask", "good"].includes(b.kind) ? b.kind : "fix", body, photo: photo.startsWith(`${p.id}/c/`) && !photo.includes("..") ? photo : null };
    const { data, error } = await sb.from("lab_memos").insert(row).select("id").single(); if (error) return bad("저장하지 못했어요. 다시 눌러 주세요", 500);
    await tellUs(p, "새 메모가 왔어요"); return J({ ok: true, id: data.id });
  }
  if (a === "memo_edit" || a === "memo_del") { // 우리가 손대기 전까지는 의뢰자가 고치거나 지울 수 있다
    const m = await memo(); if (!m) return bad("메모를 찾지 못했어요", 404); if (m.status !== "new") return bad("이미 작업에 들어간 메모예요. 답으로 남겨 주세요");
    if (a === "memo_del") { await sb.from("lab_memos").delete().eq("id", m.id).eq("status", "new"); if (m.photo) await sb.storage.from(B).remove([m.photo]); return J({ ok: true }); }
    const body = str(b.body, 2000); if (!body) return bad("내용을 적어 주세요");
    await sb.from("lab_memos").update({ body, updated_at: now() }).eq("id", m.id).eq("status", "new"); return J({ ok: true });
  }
  if (a === "check") { // 고친 것 확인: 좋아요 / 다시
    const m = await memo(); if (!m || !["done", "ok"].includes(m.status)) return bad("아직 고치는 중이에요");
    await sb.from("lab_memos").update({ status: b.ok ? "ok" : "new", updated_at: now() }).eq("id", m.id); if (!b.ok) await tellUs(p, "다시 봐 달라는 메모가 있어요"); return J({ ok: true });
  }
  if (a === "approve") {
    const { data: l } = await sb.from("lab_versions").select("no").eq("project_id", p.id).order("no", { ascending: false }).limit(1); const no = l?.[0]?.no;
    if (!no || Number(b.no) !== no) return bad("새 초안이 올라왔어요. 다시 보고 확정해 주세요");
    await sb.from("lab_projects").update({ status: "approved", approved_no: no, approved_at: now() }).eq("id", p.id); await tellUs(p, `${no}차로 확정했어요`, true); return J({ ok: true });
  }
  return bad("모르는 요청");
});
