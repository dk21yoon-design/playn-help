// v18 (2026-12-23): 네이버 예약에 연락처가 나중에 들어오면 저장하고 안내문자 대기로 돌림. 되돌리기: index_v17.ts
// v17 (2026-12-02): 스마트스토어 주문 겹침 검사에서 같은 전화번호 예약은 같은 손님(사장님이 스클에 먼저 넣은 것)으로 보고 겹침 아님. 되돌리기: index_v16.ts
// v16 (2026-12-02): 스클 실제 결제 금액 수집(sc_amounts → playand_reservations.amount). 되돌리기: index_v15.ts
// v15 (2026-12-02): 스클 호스트센터 웨일 스크립트 연결(pair=sc → sc_key). sc_key는 host·ext_sync·block_todo·block_done·block_deleted·sc_status만. 되돌리기: index_v14.ts
// v19 (2026-12-29): 네이버 예약 패키지는 수집기 1.2가 보낸 가격 항목 기준(pv=2)만 믿음. 옛 수집기 값은 저장된 패키지를 덮지 않고, 새 예약이면 통대관으로 넓게 막은 뒤 사장님 확인. 나이트로 막혀 있던 날이 통대관으로 바뀌면 낮 시간도 막음. 되돌리기: index_v18.ts
// v14 (2026-12-02): 네이버 예약 자동 수집(nb_bookings, 자동막음 키 허용) → playand_reservations nb:예약번호 + 실제 금액(amount). 새 예약이 다른 예약과 겹치면 사장님 문자. 되돌리기: index_v13.ts
// playand-intake v13 (2026-12-01): 스마트스토어 주문(ss:) 수신 · ss:/nb: 예약도 스클 전 세부공간 막음 · 스마트스토어 품절 동기화용 예약 목록
// v12: 카톡 알림톡 / 호스트센터 목록 / iCal 링크 / 중복예약 막음 작업 수신
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-playand-key", "Access-Control-Allow-Methods": "POST, OPTIONS" };

function branchOf(t: string) {
  const s = t.replace(/\s/g, "");
  if (s.includes("연트럴")) return "연트럴파크점";
  if (s.includes("연남")) return "연남루프탑점";
  if (s.includes("홍대")) return "홍대루프탑점";
  return null;
}
function pkgOf(title: string, h: number) {
  if (title.includes("대관") || h === 12) return "full";
  if (h >= 17) return "night";
  return "day";
}
type R = { id: string; status: string; branch: string | null; pkg: string; use_date: string; start_h: number; title: string; guest_name: string | null; phone: string | null; source: string };

function parseAlimtalk(text: string): R | null {
  const status = text.includes("예약 취소") ? "cancelled" : text.includes("예약 완료") ? "confirmed" : null;
  const id = (text.match(/reservation\/(\d+)/) || [])[1];
  const d = text.match(/예약날짜\s*:\s*(\d{4})\.(\d{2})\.(\d{2})/);
  const t = text.match(/예약시간\s*:\s*(\d{1,2})시/);
  if (!status || !id || !d || !t) return null;
  const head = text.split("예약날짜")[0];
  const title = (head.match(/게임파티룸[^\n]*/) || [head.trim()])[0].slice(0, 120);
  return { id, status, branch: branchOf(head), pkg: pkgOf(head, +t[1]), use_date: `${d[1]}-${d[2]}-${d[3]}`, start_h: +t[1], title, guest_name: null, phone: null, source: "kakao" };
}
function parseHostCard(text: string): R | null {
  const st = (text.match(/(예약확정|이용완료|취소환불|예약취소|결제대기|승인대기)/) || [])[1] || "";
  const id = (text.match(/예약번호\s*(\d+)/) || [])[1];
  const d = text.match(/(\d{4})\.(\d{2})\.(\d{2})\s*\([^)]*\)\s*(\d{1,2})/);
  if (!id || !d) return null;
  const title = (text.match(/게임파티룸[^\n]+/) || [""])[0];
  const phoneM = text.match(/01\d-\d{3,4}-\d{4}/);
  const lines = text.split("\n").map((s) => s.trim()).filter(Boolean);
  const phoneIdx = lines.findIndex((l) => /01\d-\d{3,4}-\d{4}/.test(l));
  let name: string | null = null;
  if (phoneIdx > 0) { const l = lines[phoneIdx]; const pre = l.replace(/01\d-\d{3,4}-\d{4}.*/, "").trim(); name = pre || lines[phoneIdx - 1]; }
  const status = /취소/.test(st) ? "cancelled" : st === "이용완료" ? "done" : /대기/.test(st) ? "pending" : "confirmed";
  return { id, status, branch: branchOf(title), pkg: pkgOf(title, +d[4]), use_date: `${d[1]}-${d[2]}-${d[3]}`, start_h: +d[4], title, guest_name: name && name.length <= 20 ? name : null, phone: phoneM ? phoneM[0] : null, source: "host" };
}


// ── 중복예약 막음(외부예약) 계산 ──
const addMonth = (ym: string) => { const [y, mo] = ym.split("-").map(Number); return mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, "0")}-01`; };
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const addD = (ymd: string, n: number) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function productKind(title: string, h: number) {
  if (title.includes("커플") || title.includes("2인전용")) return "couple";
  if (title.includes("통대관")) return "full";
  if (title.includes("주간") || title.includes("나이트")) return "daynight";
  return h === 12 ? "full" : "daynight";
}
function extPkg(name: string, h: number) {
  if (h === 0) return "full";
  if (/대관/.test(name)) return "full";
  if (/나이트|야간/.test(name)) return "night";
  if (/주간/.test(name)) return "day";
  return h === 12 ? "full" : h >= 17 ? "night" : "day";
}
async function cfgMap(prefix: string) {
  const { data } = await sb.from("playand_config").select("key,value").like("key", prefix + "%");
  return Object.fromEntries((data || []).map((r) => [r.key.slice(prefix.length), r.value]));
}
// (v13) 스클 밖에서 받은 예약: 홈페이지(site:), 스마트스토어(ss:), 네이버 예약(nb:) → 스클 전 세부공간 막음
const OUTSIDE: [string, string][] = [["site:", "홈페이지 예약 확정"], ["ss:", "스마트스토어 예약 확정"], ["nb:", "네이버 예약 확정"]];
async function computeBlocks() {
  const today = kstToday();
  const prodCfg = await cfgMap("products:");
  const prods: Record<string, Record<string, string>> = Object.fromEntries(Object.entries(prodCfg).map(([b, v]) => [b, JSON.parse(v)]));
  const { data: m } = await sb.from("playand_config").select("value").eq("key", "ext_mode").single();
  const extLive = m?.value === "live";
  const { data: res } = await sb.from("playand_reservations").select("id,branch,pkg,use_date,start_h,title,status,phone").gte("use_date", addD(today, -1)).eq("status", "confirmed");
  const { data: evs } = await sb.from("playand_ical_events").select("product,start_at,end_at").gte("start_at", today + "T00:00:00");
  const { data: exts } = await sb.from("playand_ext").select("id,product,name,sdate,shour,ehour,memo").gte("sdate", today);
  const extById = new Map((exts || []).map((e) => [e.id, e]));
  const { data: existing } = await sb.from("playand_blocks").select("key,status");
  const done = new Set((existing || []).filter((b) => b.status !== "pending" && b.status !== "error").map((b) => b.key));
  const covered = (product: string, date: string, s: number, e: number) => (evs || []).some((ev) => {
    if (ev.product !== product || String(ev.start_at).slice(0, 10) !== date) return false;
    const es = +String(ev.start_at).slice(11, 13);
    const ee = String(ev.end_at).slice(0, 10) === date && String(ev.end_at).slice(11, 13) !== "00" ? +String(ev.end_at).slice(11, 13) : 24;
    return es < e + 1 && ee > s;
  }) || (exts || []).some((x) => x.product === product && String(x.sdate) === date && x.shour < e + 1 && x.ehour + 1 > s);
  const todo: Record<string, unknown>[] = [];
  for (const r of (res || []).filter((x) => x.use_date >= today)) {
    const p = prods[r.branch]; if (!p) continue;
    let targets: string[], s: number, e: number, name: string;
    const outside = OUTSIDE.find(([pre]) => r.id.startsWith(pre));
    if (outside) {
      // 스클 어느 상품에도 안 잡혀 있으니 전 상품 막음
      targets = Object.values(p);
      if (r.pkg === "full") { s = 12; e = 23; } else if (r.pkg === "night") { s = 19; e = 23; } else { s = 11; e = 17; }
      name = outside[1];
    } else if (r.id.startsWith("ext:")) {
      if (!extLive) continue;
      const x = extById.get(r.id.slice(4)); if (!x) continue;
      s = x.shour; e = x.ehour; name = x.name;
      // (2026-11-26) 외부예약을 어느 상품 달력에 넣었든 나머지 상품을 같은 시간으로 전부 막음
      targets = Object.values(p).filter((t) => t !== x.product);
    } else {
      const kind = productKind(r.title || "", r.start_h);
      if (kind === "full" || kind === "couple") { targets = Object.entries(p).filter(([k]) => k !== kind).map(([, v]) => v); s = 12; e = 23; name = "스클 통대관 확정"; }
      else if (r.start_h >= 17) { targets = [p.full, p.couple]; s = 19; e = 23; name = "스클 나이트 확정"; }
      else { targets = [p.full, p.couple]; s = 11; e = 17; name = "스클 주간 확정"; }
    }
    for (const t of targets) {
      const key = `${t}|${r.use_date}|${s}`;
      // v19: 저녁만 막힌 채 통대관으로 바뀐 날은 남은 낮 시간(11~17시)을 따로 막음
      if (outside && r.pkg === "full" && !done.has(key) && covered(t, r.use_date, 12, 23) && !covered(t, r.use_date, 11, 17) && !done.has(`${t}|${r.use_date}|11`)) {
        todo.push({ key: `${t}|${r.use_date}|11`, branch: r.branch, product: t, block_date: r.use_date, shour: 11, ehour: 17, name, reservation_id: r.id });
        continue;
      }
      if (done.has(key) || covered(t, r.use_date, s, e)) continue;
      todo.push({ key, branch: r.branch, product: t, block_date: r.use_date, shour: s, ehour: e, name, reservation_id: r.id });
    }
  }
  // (2026-10-17 A3) 홈페이지 멤버 예약 '신청 대기'도 바로 스클 전 세부공간을 막음 → 사장님 확정 전 스클 중복예약 방지
  const { data: rqs } = await sb.from("playn_deal_requests").select("id,branch,use_date,pkg,upgrade_full,status").eq("status", "pending").gte("use_date", today);
  for (const q of rqs || []) {
    const p = prods[q.branch]; if (!p) continue;
    const pk = q.upgrade_full ? "full" : q.pkg;
    const [s, e] = pk === "full" ? [12, 23] : pk === "night" ? [19, 23] : [11, 17];
    for (const t of Object.values(p)) {
      const key = `${t}|${q.use_date}|${s}`;
      if (done.has(key) || covered(t, String(q.use_date), s, e)) continue;
      todo.push({ key, branch: q.branch, product: t, block_date: q.use_date, shour: s, ehour: e, name: "홈페이지 예약 신청", reservation_id: "req:" + q.id });
    }
  }
  // 연박(같은 지점·같은 번호, 퇴실하는 날 다음 예약 시작): 사이 빈 시간을 모든 세부공간에서 막음
  const dg = (x?: string | null) => String(x ?? "").replace(/\D/g, "");
  const OUT: Record<string, [number, number]> = { day: [0, 18], night: [1, 10], full: [1, 10] };
  for (const a of res || []) {
    const ph = dg(a.phone); if (ph.length < 10) continue;
    const pk = a.pkg in OUT ? a.pkg : (a.start_h === 12 ? "full" : a.start_h >= 17 ? "night" : "day");
    const [od, oh] = OUT[pk]; const D = addD(a.use_date, od); if (D < today) continue;
    const b = (res || []).find((x) => x.id !== a.id && x.branch === a.branch && x.use_date === D && dg(x.phone) === ph && x.start_h > oh);
    const p = prods[a.branch]; if (!b || !p) continue;
    const s = oh, e = b.start_h - 1; if (e < s) continue;
    for (const t of Object.values(p)) {
      const key = `${t}|${D}|${s}`;
      if (done.has(key) || covered(t, D, s, e)) continue;
      todo.push({ key, branch: a.branch, product: t, block_date: D, shour: s, ehour: e, name: "연박 확정", reservation_id: `stay:${a.id}~${b.id}` });
    }
  }
  // 확정된 연장(AI 상담사 → 사장님 승인): 퇴실 뒤 연장 시간을 모든 세부공간에서 막음
  const { data: xs } = await sb.from("playn_extensions").select("id,branch,orig_end,new_end").eq("status", "confirmed").gte("new_end", today);
  for (const x of xs || []) {
    const p = prods[x.branch]; if (!p) continue;
    const date = String(x.orig_end).slice(0, 10); if (date < today) continue;
    const s = +String(x.orig_end).slice(11, 13);
    const endH = String(x.new_end).slice(0, 10) === date ? +String(x.new_end).slice(11, 13) + (+String(x.new_end).slice(14, 16) > 0 ? 1 : 0) : 24;
    const e = Math.min(23, endH - 1); if (e < s) continue;
    for (const t of Object.values(p)) {
      const key = `${t}|${date}|${s}`;
      if (done.has(key) || covered(t, date, s, e)) continue;
      todo.push({ key, branch: x.branch, product: t, block_date: date, shour: s, ehour: e, name: "연장 확정", reservation_id: "extn:" + x.id });
    }
  }
  // 확정된 조기입실(연장권 셀프 사용): 원래 입실 앞 시간을 모든 세부공간에서 막음
  const { data: es } = await sb.from("playn_early_in").select("id,branch,orig_start,new_start").eq("status", "confirmed").gte("orig_start", today);
  for (const x of es || []) {
    const p = prods[x.branch]; if (!p) continue;
    const date = String(x.new_start).slice(0, 10); if (date < today) continue;
    const s = +String(x.new_start).slice(11, 13);
    const e = (String(x.orig_start).slice(0, 10) === date ? +String(x.orig_start).slice(11, 13) : 24) - 1; if (e < s) continue;
    for (const t of Object.values(p)) {
      const key = `${t}|${date}|${s}`;
      if (done.has(key) || covered(t, date, s, e)) continue;
      todo.push({ key, branch: x.branch, product: t, block_date: date, shour: s, ehour: e, name: "조기입실 확정", reservation_id: "early:" + x.id });
    }
  }
  return todo;
}

// 예약 취소 → 자동 막음 정리 (ID 알면 자동 삭제, 모르면 운영폰 알림)
async function onCancelled(resId: string, branch: string, date: string) {
  const rid = resId.replace(/[*"%,()]/g, ""); const { data: eis } = await sb.from("playn_early_in").update({ status: "cancelled" }).eq("res_id", rid).eq("status", "confirmed").select("id");
  const OR = `reservation_id.eq."${rid}",reservation_id.like."stay:${rid}~*",reservation_id.like."stay:*~${rid}"` + (eis ?? []).map((e) => `,reservation_id.eq."early:${e.id}"`).join("");
  await sb.from("playand_blocks").delete().or(OR).eq("status", "pending");
  await sb.from("playand_blocks").update({ status: "delete_pending", updated_at: new Date().toISOString() }).or(OR).eq("status", "done").not("ext_id", "is", null);
  const { data: made } = await sb.from("playand_blocks").update({ status: "cancel_needed", updated_at: new Date().toISOString() }).or(OR).eq("status", "done").is("ext_id", null).select("key");
  if (made && made.length) {
    const cfg = await cfgMap("");
    if (cfg.macrodroid_webhook && cfg.owner_phone) {
      const u = new URL(cfg.macrodroid_webhook);
      u.searchParams.set("phone", cfg.owner_phone.replace(/-/g, ""));
      u.searchParams.set("msg", `[플레이앤 자동화] 예약 ${resId} 취소됨\n${branch} ${date}\n자동으로 막아둔 외부예약 ${made.length}건을 호스트센터 캘린더에서 삭제해주세요.`);
      await fetch(u.toString()).catch(() => null);
    }
  }
}

async function upsert(r: R, extra: Record<string, unknown> = {}) {
  const { data: ex } = await sb.from("playand_reservations").select("*").eq("id", r.id).maybeSingle();
  const row: Record<string, unknown> = {
    id: r.id, branch: r.branch ?? ex?.branch, pkg: r.pkg, use_date: r.use_date, start_h: r.start_h,
    status: r.status, title: r.title || ex?.title,
    guest_name: r.guest_name ?? ex?.guest_name ?? null, phone: r.phone ?? ex?.phone ?? null,
    sources: Array.from(new Set([...(ex?.sources || []), r.source])), updated_at: new Date().toISOString(),
  };
  if (!ex) Object.assign(row, extra);
  if (!row.branch) return { id: r.id, skipped: "branch unknown" };
  const { error } = await sb.from("playand_reservations").upsert(row);
  if (r.status === "cancelled" && ex && ex.status !== "cancelled") await onCancelled(r.id, String(row.branch), r.use_date);
  return { id: r.id, isNew: !ex, gotPhone: !ex?.phone && !!row.phone, status: r.status, error: error?.message };
}

const JH = { ...CORS, "Content-Type": "application/json" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  // (v13) PC 스마트스토어 동기화 첫 연결: 1회용 연결 코드로 PC가 만든 키를 등록 (키가 채팅·노트에 남지 않게)
  if (new URL(req.url).searchParams.get("pair") === "nb") {
    // (v13.2) 네이버 예약 자동막음(웨일 사용자 스크립트) 연결: 사장님이 연 시간 안 1회
    const b = await req.json().catch(() => ({}));
    const { data: pu } = await sb.from("playand_config").select("value").eq("key", "nb_pair_until").maybeSingle();
    if (!pu?.value || Date.now() > new Date(pu.value).getTime() || !/^[0-9a-f]{32,64}$/.test(String(b.key || ""))) return new Response("forbidden", { status: 403, headers: CORS });
    await sb.from("playand_config").delete().eq("key", "nb_pair_until");
    await sb.from("playand_config").upsert({ key: "nb_key", value: String(b.key), updated_at: new Date().toISOString() });
    const all = await cfgMap("");
    if (all.macrodroid_webhook && all.owner_phone) { const u = new URL(all.macrodroid_webhook); u.searchParams.set("phone", all.owner_phone.replace(/-/g, "")); u.searchParams.set("msg", "[플레이앤 자동화] 네이버 예약 자동막음(웨일)이 연결됐어요. 사장님이 설치한 게 아니면 Claude에게 알려주세요."); await fetch(u.toString()).catch(() => null); }
    return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
  }
  if (new URL(req.url).searchParams.get("pair") === "sc") {
    const b = await req.json().catch(() => ({}));
    const { data: pu } = await sb.from("playand_config").select("value").eq("key", "sc_pair_until").maybeSingle();
    if (!pu?.value || Date.now() > new Date(pu.value).getTime() || !/^[0-9a-f]{32,64}$/.test(String(b.key || ""))) return new Response("forbidden", { status: 403, headers: CORS });
    await sb.from("playand_config").delete().eq("key", "sc_pair_until");
    await sb.from("playand_config").upsert({ key: "sc_key", value: String(b.key), updated_at: new Date().toISOString() });
    const all = await cfgMap("");
    if (all.macrodroid_webhook && all.owner_phone) { const u = new URL(all.macrodroid_webhook); u.searchParams.set("phone", all.owner_phone.replace(/-/g, "")); u.searchParams.set("msg", "[플레이앤 자동화] 스페이스클라우드 자동 막음(웨일)이 연결됐어요. 사장님이 설치한 게 아니면 Claude에게 알려주세요."); await fetch(u.toString()).catch(() => null); }
    return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
  }
  if (new URL(req.url).searchParams.get("pair") === "ss") {
    const b = await req.json().catch(() => ({}));
    // 사장님이 연결을 연 시간(ss_pair_until) 안에서 딱 1번만 받고 닫음. 연결되면 사장님 폰으로 알림
    const { data: pu } = await sb.from("playand_config").select("value").eq("key", "ss_pair_until").maybeSingle();
    if (!pu?.value || Date.now() > new Date(pu.value).getTime() || !/^[0-9a-f]{32,64}$/.test(String(b.key || ""))) return new Response("forbidden", { status: 403, headers: CORS });
    await sb.from("playand_config").delete().eq("key", "ss_pair_until");
    await sb.from("playand_config").upsert({ key: "ss_key", value: String(b.key), updated_at: new Date().toISOString() });
    const all = await cfgMap("");
    if (all.macrodroid_webhook && all.owner_phone) { const u = new URL(all.macrodroid_webhook); u.searchParams.set("phone", all.owner_phone.replace(/-/g, "")); u.searchParams.set("msg", "[플레이앤 자동화] 스마트스토어 동기화 PC가 연결됐어요. 사장님이 설치한 게 아니면 Claude에게 알려주세요."); await fetch(u.toString()).catch(() => null); }
    return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
  }
  const { data: cfg } = await sb.from("playand_config").select("value").eq("key", "intake_key").single();
  const { data: ssk } = await sb.from("playand_config").select("value").eq("key", "ss_key").maybeSingle();
  const key = req.headers.get("x-playand-key");
  const isSS = !!ssk?.value && key === ssk.value;
  const { data: nbk } = await sb.from("playand_config").select("value").eq("key", "nb_key").maybeSingle();
  const isNB = !!nbk?.value && key === nbk.value;
  const { data: sck } = await sb.from("playand_config").select("value").eq("key", "sc_key").maybeSingle();
  const isSC = !!sck?.value && key === sck.value;
  if (key !== cfg?.value && !isSS && !isNB && !isSC) return new Response("forbidden", { status: 403, headers: CORS });
  const raw = await req.text();
  let body: any = {};
  try { body = JSON.parse(raw); } catch { body = { source: "kakao", text: raw }; } // MacroDroid: 알림 텍스트를 그대로 보냄
  // (v13) 스마트스토어 동기화(PC) 키는 ss_orders · ss_reservations 만 허용
  if (isSS && !["ss_orders", "ss_reservations"].includes(body.source)) return new Response("forbidden", { status: 403, headers: CORS });
  // (v13.2) 네이버 예약 자동막음 키는 막을 날짜 조회(ss_reservations)와 상태 보고(nb_status)만
  if (isNB && !["ss_reservations", "nb_status", "nb_bookings"].includes(body.source)) return new Response("forbidden", { status: 403, headers: CORS });
  if (isSC && !["host", "ext_sync", "block_todo", "block_done", "block_deleted", "sc_status", "sc_amounts"].includes(body.source)) return new Response("forbidden", { status: 403, headers: CORS });
  if (body.source === "sc_amounts") {
    let n = 0;
    for (const it of (Array.isArray(body.items) ? body.items : []).slice(0, 200)) {
      const id = String(it.id ?? ""), amt = Math.round(Number(it.amt) || 0);
      if (!/^\d+$/.test(id) || amt <= 0) continue;
      const { data } = await sb.from("playand_reservations").update({ amount: amt }).eq("id", id).or(`amount.is.null,amount.neq.${amt}`).select("id");
      n += (data || []).length;
    }
    return new Response(JSON.stringify({ ok: true, updated: n }), { headers: JH });
  }
  if (body.source === "sc_status") {
    await sb.from("playand_config").upsert({ key: "sc_last_run", value: JSON.stringify({ at: new Date().toISOString(), ok: !!body.ok, cards: body.cards || 0, extNew: body.extNew || 0, added: body.added || 0, deleted: body.deleted || 0, failed: body.failed || 0, err: String(body.err || "").slice(0, 200) }), updated_at: new Date().toISOString() });
    return new Response(JSON.stringify({ ok: true }), { headers: JH });
  }
  if (body.source === "nb_status") {
    await sb.from("playand_config").upsert({ key: "nb_last_run", value: JSON.stringify({ at: new Date().toISOString(), ok: !!body.ok, added: body.added || 0, removed: body.removed || 0, err: String(body.err || "").slice(0, 200) }), updated_at: new Date().toISOString() });
    return new Response(JSON.stringify({ ok: true }), { headers: JH });
  }
  await sb.from("playand_log").insert({ source: body.source, payload: body.source === "host" ? { n: body.cards?.length } : body.source === "ical_url" ? { product: body.product } : String(body.source||"").startsWith("block") ? { key: body.key, ok: body.ok } : body.source === "ext_sync" ? { product: body.product, ym: body.ym, n: (body.items || []).length } : body.source === "ss_orders" ? { n: (body.items || []).length, ids: (body.items || []).map((i: any) => i.id).slice(0, 20) } : body.source === "ss_reservations" ? { q: 1 } : { text: String(body.text || "").slice(0, 500) } });
  if (body.source === "ss_reservations") {
    // 스마트스토어 품절 동기화용: 오늘부터 확정 예약 (지점·날짜·패키지)
    const { data } = await sb.from("playand_reservations").select("branch,use_date,pkg").eq("status", "confirmed").gte("use_date", kstToday());
    const { data: rqs } = await sb.from("playn_deal_requests").select("branch,use_date,pkg,upgrade_full").eq("status", "pending").gte("use_date", kstToday());
    // (v13.1) 예약 패키지는 시간이 겹치는 패키지까지 펼쳐서 보냄 (주간→주간·통대관, 나이트→나이트·통대관, 통대관→전부). 받는 쪽은 자기 패키지만 보면 됨
    const OVL: Record<string, string[]> = { day: ["day", "full"], night: ["night", "full"], full: ["day", "night", "full"] };
    const base = [...(data || []), ...(rqs || []).map((q: any) => ({ branch: q.branch, use_date: q.use_date, pkg: q.upgrade_full ? "full" : q.pkg }))];
    const items: any[] = base.flatMap((r: any) => (OVL[r.pkg] || [r.pkg]).map((pkg) => ({ branch: r.branch, use_date: r.use_date, pkg })));
    // (v13.1) 스페이스클라우드 캘린더(iCal) 일정·막음도 반영: 패키지 시간과 겹치면 그 날 그 패키지 품절
    const { data: ev } = await sb.from("playand_ical_events").select("product,branch,start_at,end_at,last_seen").gte("end_at", kstToday());
    const fresh: Record<string, number> = {};
    for (const e of ev || []) fresh[e.product] = Math.max(fresh[e.product] || 0, Date.parse(e.last_seen));
    const WIN: Record<string, [number, number]> = { day: [11 * 60, 17 * 60 + 30], night: [19 * 60, 33 * 60 + 30], full: [12 * 60, 34 * 60] };
    const seen = new Set<string>();
    for (const e of ev || []) {
      if (!e.branch || Date.parse(e.last_seen) < fresh[e.product] - 15 * 60000) continue; // 피드에서 사라진 옛 일정 제외
      const s = Date.parse(String(e.start_at).replace(" ", "T") + "Z"), en = Date.parse(String(e.end_at).replace(" ", "T") + "Z");
      if (!(en > s)) continue;
      for (let d0 = Date.UTC(new Date(s).getUTCFullYear(), new Date(s).getUTCMonth(), new Date(s).getUTCDate()) - 86400000; d0 < en; d0 += 86400000) {
        const day = new Date(d0).toISOString().slice(0, 10);
        if (day < kstToday()) continue;
        for (const [pkg, [a, b]] of Object.entries(WIN)) {
          if (s < d0 + b * 60000 && en > d0 + a * 60000) {
            const k = `${e.branch}|${day}|${pkg}`;
            if (!seen.has(k)) { seen.add(k); items.push({ branch: e.branch, use_date: day, pkg, src: "ical" }); }
          }
        }
      }
    }
    return new Response(JSON.stringify({ ok: true, items }), { headers: JH });
  }
  if (body.source === "nb_bookings") {
    const { data: m } = await sb.from("playand_config").select("value").eq("key", "ext_mode").single();
    const live = m?.value === "live";
    const OV: Record<string, string[]> = { day: ["day", "full"], night: ["night", "full"], full: ["day", "night", "full"] };
    const ACTIVE = ["RC02", "RC03", "RC08"]; // 입금 대기·확정·이용 완료. RC04 등은 취소
    let added = 0, changed = 0; const clash: string[] = [], unsure: string[] = [];
    const list = (Array.isArray(body.items) ? body.items : []).slice(0, 500);
    for (const it of list) {
      if (!/^nb:\d+$/.test(String(it.id)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(it.use_date)) || !["day", "night", "full"].includes(it.pkg)) continue;
      const branch = ["홍대루프탑점", "연남루프탑점", "연트럴파크점"].includes(it.branch) ? it.branch : null;
      if (!branch) continue;
      const status = ACTIVE.includes(String(it.code)) ? "confirmed" : "cancelled";
      const sure = Number(it.pv) === 2 && it.pkg_ok === true;
      const { data: ex } = await sb.from("playand_reservations").select("id,status,use_date,pkg,amount,phone,sms_status").eq("id", it.id).maybeSingle();
      if (!sure) it.pkg = ex ? ex.pkg : "full"; // v19: 종류를 모르면 저장된 값 유지, 새 예약은 하루 전체를 막음
      const amount = Math.max(0, Math.round(Number(it.amount) || 0));
      const telNew = String(it.phone || "").replace(/[^0-9]/g, "");
      const kh = new Date(Date.now() + 9 * 3600e3).getUTCHours(); // 늦게 들어온 연락처는 09~22시에만 반영(새벽 문자 방지)
      const needPhone = !!ex && !ex.phone && /^01\d{8,9}$/.test(telNew) && kh >= 9 && kh < 22; // v18
      if (ex && !needPhone && ex.status === status && ex.use_date === it.use_date && ex.pkg === it.pkg && Number(ex.amount) === amount) continue;
      if (!ex && status === "cancelled") { // 처음 보는 취소 건은 금액 없이 기록만
        await sb.from("playand_reservations").upsert({ id: it.id, branch, pkg: it.pkg, use_date: it.use_date, start_h: it.pkg === "full" ? 12 : it.pkg === "night" ? 19 : 11, status, title: String(it.title || "네이버 예약").slice(0, 120), sources: ["nb"], sms_status: "skipped", amount, updated_at: new Date().toISOString() });
        continue;
      }
      if (!ex && status === "confirmed") {
        const { data: same } = await sb.from("playand_reservations").select("id,pkg").eq("branch", branch).eq("use_date", it.use_date).eq("status", "confirmed").neq("id", it.id);
        const hit = (same || []).find((x: any) => (OV[x.pkg] || []).includes(it.pkg));
        if (hit) clash.push(`${branch} ${it.use_date} ${it.pkg} ↔ ${hit.id}`);
        if (!sure) unsure.push(`${branch} ${it.use_date} (${it.id.slice(3)})`);
      }
      const phone = String(it.phone || "").replace(/[^0-9]/g, "");
      const r: R = { id: it.id, status, branch, pkg: it.pkg, use_date: it.use_date, start_h: it.pkg === "full" ? 12 : it.pkg === "night" ? 19 : 11, title: String(it.title || "네이버 예약").slice(0, 120), guest_name: it.guest_name ? String(it.guest_name).slice(0, 30) : null, phone: /^01\d{8,9}$/.test(phone) ? phone : null, source: "nb" };
      const res: any = await upsert(r, { sms_status: live && sure && r.phone && status === "confirmed" ? "pending" : "skipped" });
      await sb.from("playand_reservations").update({ amount }).eq("id", it.id);
      // v18: 연락처가 뒤늦게 들어온 확정 예약(이용일이 오늘 이후)은 안내문자 대기로
      if (needPhone && live && status === "confirmed" && ex?.sms_status === "skipped" && it.use_date >= new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)) await sb.from("playand_reservations").update({ sms_status: "pending" }).eq("id", it.id);
      if (res.isNew) added++; else changed++;
    }
    if (clash.length) {
      const all = await cfgMap("");
      if (all.macrodroid_webhook && all.owner_phone) { const u = new URL(all.macrodroid_webhook); u.searchParams.set("phone", all.owner_phone.replace(/-/g, "")); u.searchParams.set("msg", `[플레이앤] 네이버 예약이 다른 예약과 겹쳐요. 확인해 주세요\n${clash.slice(0, 5).join("\n")}`); await fetch(u.toString()).catch(() => null); }
    }
    if (unsure.length) {
      const all = await cfgMap("");
      if (all.macrodroid_webhook && all.owner_phone) { const u = new URL(all.macrodroid_webhook); u.searchParams.set("phone", all.owner_phone.replace(/-/g, "")); u.searchParams.set("msg", `[플레이앤] 네이버 새 예약의 주간·나이트·통대관을 못 읽어서 하루 전체를 막아뒀어요. 네이버에서 확인해 주세요\n${unsure.slice(0, 5).join("\n")}`); await fetch(u.toString()).catch(() => null); }
    }
    await sb.from("playand_config").upsert({ key: "nb_collect_last", value: JSON.stringify({ at: new Date().toISOString(), n: list.length, added, changed, clash: clash.length, pv: Number(list[0]?.pv) || 1, pkg_ok: list.filter((i: any) => i.pkg_ok === true).length }), updated_at: new Date().toISOString() });
    return new Response(JSON.stringify({ ok: true, new: added, changed, clash: clash.length }), { headers: JH });
  }
  if (body.source === "ss_orders") {
    const { data: m } = await sb.from("playand_config").select("value").eq("key", "ext_mode").single();
    const live = m?.value === "live";
    const results = [];
    for (const it of body.items || []) {
      if (!/^ss:\d+$/.test(String(it.id)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(it.use_date)) || !["day", "night", "full"].includes(it.pkg)) { results.push({ id: it.id, skipped: "bad item" }); continue; }
      const branch = ["홍대루프탑점", "연남루프탑점", "연트럴파크점"].includes(it.branch) ? it.branch : null;
      const start_h = it.pkg === "full" ? 12 : it.pkg === "night" ? 19 : 11;
      const phone = String(it.phone || "").replace(/[^0-9]/g, "");
      const r: R = { id: it.id, status: it.status === "cancelled" ? "cancelled" : "confirmed", branch, pkg: it.pkg, use_date: it.use_date, start_h, title: String(it.title || "스마트스토어 예약").slice(0, 120), guest_name: it.guest_name ? String(it.guest_name).slice(0, 20) : null, phone: /^01\d{8,9}$/.test(phone) ? phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3") : null, source: "smartstore" };
      // (v13.2) 새 확정 주문이면 같은 날 겹치는 예약·스클 일정이 있는지 먼저 봄 (겹치면 PC가 발송처리하지 않고 사장님께 문자)
      let conflict: string | null = null;
      if (r.status === "confirmed" && branch) {
        const { data: ex0 } = await sb.from("playand_reservations").select("id").eq("id", r.id).maybeSingle();
        if (!ex0) {
          const OV: Record<string, string[]> = { day: ["day", "full"], night: ["night", "full"], full: ["day", "night", "full"] };
          const { data: same } = await sb.from("playand_reservations").select("id,pkg,title,phone").eq("branch", branch).eq("use_date", r.use_date).eq("status", "confirmed").neq("id", r.id);
          const pd = (v: any) => String(v || "").replace(/\D/g, "");
          const mine = r.phone && (same || []).some((x: any) => pd(x.phone) === pd(r.phone) && (OV[x.pkg] || []).includes(r.pkg));
          const hit = mine ? null : (same || []).find((x: any) => (OV[x.pkg] || []).includes(r.pkg));
          if (hit) conflict = `예약 ${hit.id}`;
          else if (!mine) {
            const WIN: Record<string, [number, number]> = { day: [11 * 60, 17 * 60 + 30], night: [19 * 60, 33 * 60 + 30], full: [12 * 60, 34 * 60] };
            const d0 = Date.parse(r.use_date + "T00:00:00Z"); const [a, b] = WIN[r.pkg];
            const { data: ev } = await sb.from("playand_ical_events").select("product,start_at,end_at,summary,last_seen").eq("branch", branch).lt("start_at", new Date(d0 + b * 60000).toISOString().slice(0, 19)).gt("end_at", new Date(d0 + a * 60000).toISOString().slice(0, 19));
            const fresh: Record<string, number> = {};
            const { data: lf } = await sb.from("playand_ical_events").select("product,last_seen").eq("branch", branch).order("last_seen", { ascending: false }).limit(50);
            for (const e of lf || []) fresh[e.product] = Math.max(fresh[e.product] || 0, Date.parse(e.last_seen));
            const evHit = (ev || []).find((e: any) => Date.parse(e.last_seen) >= (fresh[e.product] || 0) - 15 * 60000);
            if (evHit) conflict = `스클 일정 ${String(evHit.summary || "").slice(0, 20)}`;
          }
        }
      }
      const res: any = await upsert(r, { sms_status: live && r.phone && r.status === "confirmed" ? "pending" : "skipped" });
      if (conflict) {
        res.conflict = conflict;
        const all = await cfgMap("");
        if (all.macrodroid_webhook && all.owner_phone) { const u = new URL(all.macrodroid_webhook); u.searchParams.set("phone", all.owner_phone.replace(/-/g, "")); u.searchParams.set("msg", `[플레이앤] 스마트스토어 주문 겹침 확인 필요: ${branch} ${r.use_date} ${r.pkg === "day" ? "주간" : r.pkg === "night" ? "나이트" : "통대관"} (${conflict}). 발송처리는 멈춰 뒀어요.`); await fetch(u.toString()).catch(() => null); }
      }
      results.push(res);
    }
    return new Response(JSON.stringify({ ok: true, results }), { headers: JH });
  }
  if (body.source === "block_todo") {
    const { data: m } = await sb.from("playand_config").select("value").eq("key", "block_mode").single();
    // (A3) 신청이 마감·만료·취소된 홈페이지 신청 막음은 스클에서 지우도록 delete_pending
    const { data: reqBlocks } = await sb.from("playand_blocks").select("key,reservation_id").like("reservation_id", "req:%").eq("status", "done").not("ext_id", "is", null);
    if (reqBlocks && reqBlocks.length) {
      const ids = [...new Set(reqBlocks.map((b) => Number(String(b.reservation_id).slice(4))))];
      const { data: live } = await sb.from("playn_deal_requests").select("id").in("id", ids).in("status", ["pending", "confirmed"]);
      const keep = new Set((live || []).map((x) => x.id));
      const dead = reqBlocks.filter((b) => !keep.has(Number(String(b.reservation_id).slice(4)))).map((b) => b.key);
      if (dead.length) await sb.from("playand_blocks").update({ status: "delete_pending", updated_at: new Date().toISOString() }).in("key", dead);
    }
    const todo = await computeBlocks();
    const keys = todo.map((t) => t.key as string);
    const { data: oldPend } = await sb.from("playand_blocks").select("key").eq("status", "pending");
    const stale = (oldPend || []).map((p) => p.key).filter((k) => !keys.includes(k));
    if (stale.length) await sb.from("playand_blocks").delete().in("key", stale);
    if (todo.length) await sb.from("playand_blocks").upsert(todo.map((t) => ({ ...t, status: "pending", updated_at: new Date().toISOString() })), { onConflict: "key", ignoreDuplicates: true });
    const { data: pend } = await sb.from("playand_blocks").select("*").eq("status", "pending").gte("block_date", kstToday()).lt("attempts", 3);
    const { data: dels } = await sb.from("playand_blocks").select("key,product,ext_id,block_date,name").eq("status", "delete_pending");
    return new Response(JSON.stringify({ ok: true, mode: m?.value || "dry", todo: m?.value === "live" ? pend : [], deletes: m?.value === "live" ? dels : [], preview: pend }), { headers: JH });
  }
  if (body.source === "block_done") {
    const { data: b } = await sb.from("playand_blocks").select("attempts").eq("key", body.key).single();
    await sb.from("playand_blocks").update({ status: body.ok ? "done" : (b && b.attempts + 1 >= 3 ? "error" : "pending"), attempts: (b?.attempts || 0) + 1, last_error: body.ok ? null : String(body.error || "").slice(0, 200), updated_at: new Date().toISOString() }).eq("key", body.key);
    return new Response(JSON.stringify({ ok: true }), { headers: JH });
  }
  if (body.source === "block_deleted") {
    if (body.ok) await sb.from("playand_blocks").delete().eq("key", body.key);
    return new Response(JSON.stringify({ ok: true }), { headers: JH });
  }
  if (body.source === "ext_sync") {
    const product = String(body.product || ""); const ym = String(body.ym || "");
    if (!/^\d+$/.test(product) || !/^\d{4}-\d{2}$/.test(ym)) return new Response(JSON.stringify({ ok: false }), { status: 400, headers: CORS });
    const prodCfg = await cfgMap("products:");
    const branch = Object.entries(prodCfg).find(([, v]) => Object.values(JSON.parse(v)).includes(product))?.[0] || null;
    const { data: m } = await sb.from("playand_config").select("value").eq("key", "ext_mode").single();
    const live = m?.value === "live";
    const now = new Date().toISOString(); const today = kstToday();
    const d8 = (v: string) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
    const items = (body.items || []).map((x: any) => ({ id: String(x.id), product, branch, name: String(x.name || "").slice(0, 60), tel: String(x.tel || "").replace(/[^0-9]/g, "") || null, memo: String(x.memo || "").slice(0, 60), sdate: d8(String(x.symd)), edate: d8(String(x.eymd || x.symd)), shour: +x.shour, ehour: +x.ehour, last_seen: now }));
    // (2026-11-26) 이번 동기화 전에 이미 있던 외부예약 번호: 지워졌다가 다시 나타난 것과 계속 있던 것을 구분
    const { data: hadRows } = items.length ? await sb.from("playand_ext").select("id").in("id", items.map((i: any) => i.id)) : { data: [] as { id: string }[] };
    const had = new Set((hadRows || []).map((r: any) => String(r.id)));
    if (items.length) await sb.from("playand_ext").upsert(items);
    // 이번 달에서 사라진(삭제된) 외부예약 → 취소 처리
    const mStart = ym + "-01"; const mEnd = addMonth(ym);
    const { data: gone } = await sb.from("playand_ext").select("id,branch,sdate").eq("product", product).gte("sdate", mStart).lt("sdate", mEnd).gte("sdate", today).lt("last_seen", now);
    for (const g of gone || []) {
      const rid = "ext:" + g.id;
      const { data: rr } = await sb.from("playand_reservations").select("status").eq("id", rid).maybeSingle();
      if (rr && rr.status !== "cancelled") { await sb.from("playand_reservations").update({ status: "cancelled", updated_at: now }).eq("id", rid); await onCancelled(rid, String(g.branch), String(g.sdate)); }
      await sb.from("playand_blocks").delete().eq("ext_id", g.id).eq("status", "delete_pending");
      await sb.from("playand_ext").delete().eq("id", g.id);
    }
    let created = 0;
    for (const x of items) {
      if (x.memo === "플레이앤 자동") { await sb.from("playand_blocks").update({ ext_id: x.id }).eq("key", `${product}|${x.sdate}|${x.shour}`).is("ext_id", null); continue; }
      if (/^스클/.test(x.name.replace(/\s/g, ""))) continue; // 스클 예약 미러 블록
      if (x.sdate < today) continue;
      const rid = "ext:" + x.id;
      const { data: ex } = await sb.from("playand_reservations").select("id,status").eq("id", rid).maybeSingle();
      const pkg = extPkg(x.name, x.shour);
      // (2026-11-26) 전화 없는 수동 막음이 같은 지점·같은 날·겹치는 시간의 실제 예약(전화 있음)을 덮는 경우 → 예약으로 올리지 않음
      if (!x.tel && branch) {
        const { data: same } = await sb.from("playand_reservations").select("id,pkg").eq("branch", branch).eq("use_date", x.sdate).eq("status", "confirmed").neq("id", rid).not("phone", "is", null);
        if ((same || []).some((o: any) => o.pkg === "full" || pkg === "full" || o.pkg === pkg)) {
          if (ex && ex.status === "confirmed") await sb.from("playand_reservations").update({ status: "cancelled", updated_at: now }).eq("id", rid);
          continue;
        }
      }
      const row: Record<string, unknown> = { id: rid, branch, pkg, use_date: x.sdate, start_h: x.shour, title: x.name, phone: x.tel ? x.tel.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3") : null, sources: ["ext"], updated_at: now };
      // (2026-11-26) 상태는 새 예약일 때만 confirmed로 넣음. 관제실에서 손으로 바꾼 상태를 10분마다 덮어쓰지 않음
      if (!ex) { row.status = "confirmed"; row.sms_status = live && x.tel ? "pending" : "skipped"; created++; }
      else if (ex.status === "cancelled" && !had.has(x.id)) row.status = "confirmed";
      await sb.from("playand_reservations").upsert(row);
    }
    return new Response(JSON.stringify({ ok: true, product, ym, n: items.length, newReservations: created, removed: (gone || []).length }), { headers: JH });
  }
  if (body.source === "ical_url") {
    const u = String(body.url || "");
    if (!/^https:\/\/api\.spacecloud\.kr\//.test(u) || !/^\d+$/.test(String(body.space)) || !/^\d+$/.test(String(body.product)))
      return new Response(JSON.stringify({ ok: false, error: "bad ical" }), { status: 400, headers: CORS });
    const { error } = await sb.from("playand_config").upsert({ key: `ical:${body.space}:${body.product}`, value: u, updated_at: new Date().toISOString() });
    return new Response(JSON.stringify({ ok: !error, error: error?.message }), { headers: JH });
  }
  const parsed: (R | null)[] = body.source === "kakao" ? [parseAlimtalk(String(body.text || ""))]
    : body.source === "host" ? (body.cards || []).map((c: string) => parseHostCard(String(c))) : [];
  const results = [];
  for (const r of parsed) if (r) results.push(await upsert(r));
  return new Response(JSON.stringify({ ok: true, parsed: parsed.filter(Boolean).length, results }), { headers: JH });
});
