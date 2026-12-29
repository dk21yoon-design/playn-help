// playn-settle-guard: 보증금 정산이 사장님께 꼭 도착하게 하는 보조 작업 (2026-10-12)
//  ① 오늘 이후 확정 예약은 전부 정산 링크 발급  ② 퇴실 4시간 지나도 미제출이면 기본 계산으로 사장님께  ③ 매일 10시 환급 대기 목록
//  계산식(calcOf·flagsOf)은 playn-settle 과 같은 코드. 정산 규칙이 바뀌면 두 곳을 같이 고칠 것
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization, apikey", "access-control-allow-methods": "POST, OPTIONS" };
const J = (o: unknown, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json; charset=utf-8", ...CORS } });
// v7 (2026-12-29): 보증금 전용 계좌. 바꿀 땐 playand_config deposit_account 만 고치면 됨. 되돌리기: index_v6.ts
let ACCOUNT = "국민은행 830501-04-258490 (예금주 윤도권)";
const END_H: Record<string, number> = { day: 17.5, night: 33.5, full: 34 };
const START_H: Record<string, number> = { day: 11, night: 19, full: 12 };
const startMs = (s: any) => new Date(s.use_date + "T00:00:00Z").getTime() + (START_H[s.pkg] ?? 12) * 3600e3;
const depOk = (s: any) => !!(s.deposit_ok || s.deposit_exempt || s.deposit_proof);
function doorOf(cfg: Record<string, string>, branch: string): string[] { try { return JSON.parse(cfg.door_codes ?? "{}")[branch] ?? []; } catch { return []; } }
const PKN: Record<string, string> = { day: "주간", night: "나이트", full: "통대관" };
const kstNow = () => new Date(Date.now() + 9 * 3600e3);
const rand = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n))).map((x) => "abcdefghjkmnpqrstuvwxyz23456789"[x % 31]).join("");
const won = (n: number) => n.toLocaleString("ko-KR") + "원";

async function cfgAll() {
  const { data } = await sb.from("playand_config").select("key,value");
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value])) as Record<string, string>;
}
let DRY = false; const LOG: string[] = [];
async function sms(cfg: Record<string, string>, to: string | null | undefined, msg: string) {
  if (DRY) { LOG.push(msg); return true; }
  if (!cfg.macrodroid_webhook || !to) return false;
  const u = new URL(cfg.macrodroid_webhook);
  u.searchParams.set("phone", String(to).replace(/\D/g, "")); u.searchParams.set("msg", msg);
  try { return (await fetch(u.toString())).ok; } catch { return false; }
}
async function extHours(resId: string | null) {
  if (!resId) return 0;
  const { data } = await sb.from("playn_extensions").select("hours").eq("res_id", resId).eq("status", "confirmed");
  return (data ?? []).reduce((a, x) => a + Number(x.hours), 0);
}
function endMs(s: any, ext = 0) { return new Date(s.use_date + "T00:00:00Z").getTime() + ((END_H[s.pkg] ?? 24) + ext) * 3600e3; }


function calcOf(rules: any, s: any, items: Record<string, number>, opt: any, manual: any[] = []) {
  const lines: { name: string; amount: number; manual?: boolean }[] = [];
  lines.push({ name: "기본 쓰레기봉투", amount: rules.bag_base });
  for (const it of rules.items) {
    const q = Math.max(0, Math.min(99, Math.round(Number(items?.[it.id] ?? 0))));
    if (q) lines.push({ name: `${it.name.replace(/\s*\(.*\)/, "")} ${q}${it.unit}`, amount: q * it.price });
  }
  const head = Number(s.checkin?.headcount ?? 0);
  const extra = Math.max(0, head - rules.base_people);
  if (extra && opt.extra_paid !== "platform") lines.push({ name: `인원 추가 ${extra}명`, amount: extra * rules.extra_person });
  const bbqN = Math.max(0, Math.round(Number(opt.bbq_people ?? 0)));
  let bbqPaid = 0;
  if (s.checkin?.bbq && bbqN) {
    const claimed = opt.bbq_paid === "platform" ? Math.max(0, Math.min(bbqN, Math.round(Number(opt.bbq_paid_people ?? bbqN)))) : 0;
    bbqPaid = s.bbq_verified != null ? Math.min(bbqN, Number(s.bbq_verified)) : claimed;
    const unpaid = bbqN - bbqPaid;
    if (unpaid) lines.push({ name: bbqPaid ? `바베큐 미결제 ${unpaid}인 (${bbqN}인 중 ${bbqPaid}인 결제)` : `바베큐 ${bbqN}인`, amount: unpaid * rules.bbq_per_person });
  }
  // 레귤러 이상 혜택: 방문마다 음료 2병 + 물 2병 무료
  // 음료는 방문 1번에 최대 2병만 무료 (2026-10-12): 후기 이벤트로 음료 2병을 받았으면 레귤러 음료 혜택은 빠지고 물만
  if ((s.crew_lv ?? 0) >= 2) {
    const it = (id: string) => rules.items.find((x: any) => x.id === id);
    const drinkFree = s.checkin?.review === "drink" ? 0 : 2;
    const fd = Math.min(drinkFree, Math.round(Number(items?.drink ?? 0))) * (it("drink")?.price ?? 0), fw = Math.min(2, Math.round(Number(items?.water ?? 0))) * (it("water")?.price ?? 0);
    if (fd + fw) lines.push({ name: drinkFree ? "N CREW 혜택 (음료·물 2개씩 무료)" : "N CREW 혜택 (물 2개 무료 · 음료는 후기 이벤트로 받음)", amount: -(fd + fw) });
  }
  // N CREW 전원 가입 대체 혜택: 기본 봉투비 면제 + 일회용품 무료 (+ 다음 방문 1시간 연장권은 쿠폰으로 따로 발급)
  if (s.fx_perk === "alt") {
    const it = (id: string) => rules.items.find((x: any) => x.id === id);
    const dp = Math.round(Number(items?.disposable ?? 0)) * (it("disposable")?.price ?? 0);
    lines.push({ name: "N CREW 전원 가입 혜택 (기본 봉투비·일회용품 무료)", amount: -(rules.bag_base + dp) });
  }
  for (const m of manual) lines.push(m);
  const total = Math.max(0, lines.reduce((a, l) => a + l.amount, 0));
  if (s.deposit_exempt) // 레전드: 보증금 없이 이용 → 차감액만 받음
    return { deposit: 0, exempt: true, lines, total, bbq: { people: bbqN, paid: bbqPaid, verified: s.bbq_verified ?? null }, deposit_ok: true, refund: 0, expect: 0, owed: total };
  const received = !!s.deposit_ok;
  return { deposit: rules.deposit, lines, total, bbq: { people: bbqN, paid: bbqPaid, verified: s.bbq_verified ?? null }, deposit_ok: received,
    refund: received ? Math.max(0, rules.deposit - total) : 0, expect: Math.max(0, rules.deposit - total), owed: received ? Math.max(0, total - rules.deposit) : total };
}
function flagsOf(s: any, calc: any, proof: string | null, cl: any) {
  const f: string[] = [];
  if (!s.deposit_ok && !s.deposit_exempt) f.push("보증금 입금 미확인 (입금 확인 전에는 환급 0원)");
  if (cl?.verdict === "charge") f.push("청소 점검: " + (cl.ai?.notes ?? "추가 청소 필요"));
  if (s.checkin?.review !== "none" && !proof) f.push("후기 이벤트 참여 — 후기 캡처 없음");
  const b = calc.bbq;
  if (b?.people && b.paid > 0 && b.verified == null) f.push(`바베큐 ${b.people}인 중 ${b.paid}인 플랫폼 결제 신고 → 스클 예약옵션 수량 확인 필요`);
  return f;
}
async function issue(r: any) {
  const { data: ex } = await sb.from("playn_settle").select("token").eq("res_id", r.id).maybeSingle();
  if (ex) return ex.token;
  const token = rand(10);
  await sb.from("playn_settle").insert({ token, res_id: r.id, branch: r.branch, phone: r.phone ? String(r.phone).replace(/\D/g, "") : null, guest: r.guest_name ?? null, use_date: r.use_date, pkg: r.pkg });
  return token;
}


Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let b: any = {};
  try { b = await req.json(); } catch { /* */ }
  const cfg = await cfgAll();
  if (cfg.deposit_account) ACCOUNT = cfg.deposit_account;
  // ── 손님용: 체크인한 개인 링크(k)로만 입실 비밀번호를 받음 (2026-10-12 체크인 필수화) ──
  if (b.action === "door") {
    if (!b.k || typeof b.k !== "string") return J({ ok: false, error: "링크가 올바르지 않아요" }, 400);
    const { data: s } = await sb.from("playn_settle").select("branch,use_date,pkg,checkin,res_id,status,deposit_ok,deposit_exempt,deposit_proof").eq("token", b.k).maybeSingle();
    if (!s) return J({ ok: false, error: "링크를 찾을 수 없어요" }, 404);
    if (!s.checkin) return J({ ok: true, locked: true, reason: "checkin" });
    if (!depOk(s)) return J({ ok: true, locked: true, reason: "deposit", amount: JSON.parse(cfg.settle_rules ?? "{}").deposit ?? 200000, account: ACCOUNT });
    // 2026-10-18 사장님: 입실 시간 기다리지 않고 체크인(+보증금 인증)하면 바로 공개
    const now = kstNow().getTime(), close = endMs(s, await extHours(s.res_id)) + 2 * 3600e3;
    if (now > close || s.status === "void") return J({ ok: true, locked: true, reason: "ended" });
    return J({ ok: true, locked: false, codes: doorOf(cfg, s.branch) });
  }
  // ── 손님용: 보증금 입금 캡처 올리기 (입금 인증 → 비밀번호 열림) ──
  if (b.action === "dep_proof") {
    if (!b.k || typeof b.k !== "string") return J({ ok: false, error: "링크가 올바르지 않아요" }, 400);
    const { data: s } = await sb.from("playn_settle").select("id,branch,use_date,pkg,checkin,status,guest,phone").eq("token", b.k).maybeSingle();
    if (!s) return J({ ok: false, error: "링크를 찾을 수 없어요" }, 404);
    if (!s.checkin) return J({ ok: false, error: "체크인을 먼저 해주세요" });
    if (s.status === "paid" || s.status === "void") return J({ ok: false, error: "이미 끝난 예약이에요" });
    const m = String(b.image ?? "").match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if (!m || m[2].length > 6_000_000) return J({ ok: false, error: "입금 화면 캡처 사진을 다시 골라주세요" });
    const path = `deposit/${s.id}-${Date.now()}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
    const up = await sb.storage.from("playn-private").upload(path, Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)), { contentType: "image/" + m[1] });
    if (up.error) return J({ ok: false, error: "사진 올리기에 실패했어요. 다시 시도해 주세요" });
    await sb.from("playn_settle").update({ deposit_proof: path, deposit_proof_at: new Date().toISOString(), deposit_reminded_at: new Date().toISOString() }).eq("id", s.id);
    const url = (await sb.storage.from("playn-private").createSignedUrl(path, 7 * 86400)).data?.signedUrl ?? "";
    await sms(cfg, cfg.owner_phone, `[보증금 입금 인증] ${s.branch} ${PKN[s.pkg] ?? ""} ${String(s.use_date).slice(5)} 입금자 ${s.checkin.depositor ?? s.guest ?? ""}\n손님이 입금 캡처를 올려서 비밀번호가 열렸어요. 국민은행 보증금 계좌 입금만 확인해 주세요.\n캡처: ${url}\n관리: https://playn.kr/admin.html#settle`);
    return J({ ok: true });
  }
  if (b.key !== cfg.admin_key) return J({ ok: false }, 401);
  if (b.action === "admin_proofs") { // 관리자 정산 카드에 보증금 입금 캡처 붙이기
    const ids = (Array.isArray(b.ids) ? b.ids : []).slice(0, 60);
    const { data } = await sb.from("playn_settle").select("id,deposit_proof").in("id", ids.length ? ids : ["-"]).not("deposit_proof", "is", null);
    const out: Record<string, string> = {};
    for (const r of data ?? []) { const u = (await sb.storage.from("playn-private").createSignedUrl(r.deposit_proof, 900)).data?.signedUrl; if (u) out[r.id] = u; }
    return J({ ok: true, proofs: out });
  }
  const rules = JSON.parse(cfg.settle_rules ?? "{}");
  DRY = !!b.dry; LOG.length = 0;
  const h = b.hour ?? kstNow().getUTCHours();
    // ── 정산이 사장님께 꼭 도착하게 (2026-10-12) ──
    // ① 오늘 이후 확정 예약은 전부 정산 링크를 가짐 (정산 기능 전에 안내문자가 나간 예약·자동발급 누락 보완). 링크는 입실 당일 체크인 안내문자로 감
    let backfill = 0;
    { const today = kstNow().toISOString().slice(0, 10);
      const { data: rs } = await sb.from("playand_reservations").select("id,branch,phone,guest_name,use_date,pkg,sms_status").eq("status", "confirmed").gte("use_date", today).not("phone", "is", null).limit(300);
      for (const r of rs ?? []) {
        if (r.sms_status === "skipped") continue; // 연박 두 번째 밤 등 같은 손님 중복 기록
        const { data: ex } = await sb.from("playn_settle").select("id").eq("res_id", r.id).maybeSingle();
        if (!ex) { if (!DRY) await issue(r); backfill++; }
      } }
    // ② 퇴실 4시간이 지나도 손님이 물품 체크를 안 했으면 기본 계산으로 정산 건을 만들어 사장님께 보냄
    //    체크인도 안 한 예약은 '보증금 확인 필요'로 올림 (둘 다 관리자 정산 목록에 뜸)
    let autoN = 0;
    { // 사장님 문자는 24시간 OK (2026-10-12)
      const from = new Date(kstNow().getTime() - 4 * 86400e3).toISOString().slice(0, 10);
      const { data: rows } = await sb.from("playn_settle").select("*").in("status", ["checked_in", "issued"]).gte("use_date", from).is("owner_alerted_at", null);
      for (const s of rows ?? []) {
        const end = endMs(s, await extHours(s.res_id));
        if (kstNow().getTime() < end + 4 * 3600e3) continue;
        const head = Number(s.checkin?.headcount ?? 0);
        const opt = { extra_paid: "platform", bbq_paid: "none", bbq_people: 0, auto: true };
        const calc = { ...calcOf(rules, s, {}, opt), opt };
        const { data: cl } = await sb.from("playn_clean").select("verdict,ai").eq("res_id", s.res_id ?? "-").maybeSingle();
        const flags = s.checkin ? ["⛔ 환급 보류: 손님이 퇴실 사용내역 체크를 안 했어요. 손님이 체크하면 자동으로 다시 계산돼요 (급하면 '금액 조정' 후 송금)", ...flagsOf(s, calc, s.review_proof, cl)] : ["체크인을 안 한 예약이에요 → 보증금 계좌에서 입금을 확인하고, 환급 계좌는 손님께 문자로 받아주세요"];
        if (head > rules.base_people) flags.push(`인원 ${head}명: 추가 ${head - rules.base_people}명 요금을 예약 때 받았는지 확인`);
        if (s.checkin?.bbq) flags.push("바베큐 한다고 체크함 → 인원·결제 확인 후 '금액 조정'");
        if (!DRY) await sb.from("playn_settle").update({ calc, flags, status: "hold", refund: s.checkin ? 0 : calc.refund, auto_settled: true, owner_alerted_at: new Date().toISOString(), items: s.items ?? {} }).eq("id", s.id);
        const who = s.checkin?.depositor ?? s.guest ?? (s.phone ? "손님 " + String(s.phone).slice(-4) : "손님");
        const dep = s.deposit_exempt ? "👑 보증금 면제(레전드)" : s.deposit_ok ? "보증금 입금 확인됨" : "보증금 입금 자동 확인 안 됨 → 보증금 계좌에서 확인";
        if (s.checkin && s.phone) await sms(cfg, s.phone, `[플레이앤] 퇴실 사용내역 체크가 아직 안 됐어요.\n체크해 주셔야 보증금 환급이 진행돼요 (1분)\nhttps://playn.kr/in/?k=${s.token}`);
        await sms(cfg, cfg.owner_phone, [`[${s.checkin ? "환급 보류" : "정산 확인 필요"}] ${s.branch} ${PKN[s.pkg] ?? ""} ${String(s.use_date).slice(5)} ${who}`,
          s.checkin ? `손님이 퇴실 사용내역 체크를 안 해서 환급을 보류했어요 (손님께 다시 안내함)` : `체크인을 안 한 예약이에요`,
          dep, s.deposit_exempt ? `받을 돈 ${won(calc.owed)}` : `예상 환급 ${won(calc.expect)} (차감 ${won(calc.total)})`,
          ...flags.slice(s.checkin ? 0 : 1).filter((f) => !f.startsWith("⛔") && !f.startsWith("보증금 입금 미확인")).map((f) => "⚠️ " + f),
          `확인·송금: https://playn.kr/admin.html#settle`].join("\n"));
        autoN++;
      }
    }
    // ④ 체크인 필수: 비밀번호는 체크인한 손님에게만 (2026-10-12)
    //   · 체크인 + 보증금 인증 완료 즉시(2026-10-18부터 입실 시간 기다리지 않음) ~ 퇴실 → 비밀번호 문자 1번
    //   · 입실 1시간 전까지 미체크인 → 손님에게 "체크인해야 비밀번호가 나가요" 2차 안내
    //   · 입실 시간이 됐는데 미체크인 → 사장님께 바로 알림 (기존 1시간 뒤 알림 대신)
    let doorN = 0, nudge2 = 0, ownerN = 0, outN = 0;
    { const now = kstNow().getTime();
      const y = new Date(now - 86400e3).toISOString().slice(0, 10), t = new Date(now).toISOString().slice(0, 10);
      const { data: rows } = await sb.from("playn_settle").select("id,token,branch,use_date,pkg,phone,guest,checkin,status,res_id,door_sent_at,checkin_nudge2_at,noshow_alerted_at,deposit_ok,deposit_exempt,deposit_proof,checkout_at,checkout_nudge_at").in("use_date", [y, t]).neq("status", "void");
      // 2026-10-18: 체크인(+보증금 인증)을 마치면 입실 날짜와 상관없이 바로 비밀번호 문자 (이용일 30일 안)
      const { data: early } = await sb.from("playn_settle").select("id,token,branch,use_date,pkg,phone,guest,checkin,status,res_id,door_sent_at,deposit_ok,deposit_exempt,deposit_proof").gt("use_date", t).lte("use_date", new Date(now + 30 * 86400e3).toISOString().slice(0, 10)).not("checkin", "is", null).is("door_sent_at", null).neq("status", "void");
      for (const s of [...(rows ?? []), ...(early ?? [])]) {
        const st = startMs(s), end = endMs(s, await extHours(s.res_id));
        if (s.checkin && depOk(s) && !s.door_sent_at && s.phone && now <= end) {
          const codes = doorOf(cfg, s.branch);
          if (codes.length) {
            await sms(cfg, s.phone, [`[플레이앤] 체크인 확인됐어요. ${s.branch} 입실 비밀번호예요 🔐`, ...codes.map((c) => "· " + c), `일행 외에는 공유하지 말아 주세요.`, `퇴실 후 정산: https://playn.kr/in/?k=${s.token}`].join("\n"));
            if (!DRY) await sb.from("playn_settle").update({ door_sent_at: new Date().toISOString() }).eq("id", s.id);
            doorN++;
          }
        }
        if ((!s.checkin || !depOk(s)) && s.use_date === t) {
          if (!s.checkin_nudge2_at && s.phone && now >= st - 3600e3 && now < st) {
            await sms(cfg, s.phone, s.checkin
              ? `[플레이앤] 입실 1시간 전이에요. 보증금 입금 인증이 아직 안 돼 있어요.\n입금 후 링크에서 입금 화면 캡처를 올리면 비밀번호가 바로 나와요\n${ACCOUNT}\nhttps://playn.kr/in/?k=${s.token}`
              : `[플레이앤] 입실 1시간 전이에요. 아직 체크인이 안 돼 있어요.\n입실 비밀번호는 체크인과 보증금 입금 인증을 마치면 바로 화면과 문자로 나가요\nhttps://playn.kr/in/?k=${s.token}`);
            if (!DRY) await sb.from("playn_settle").update({ checkin_nudge2_at: new Date().toISOString() }).eq("id", s.id);
            nudge2++;
          }
          if (!s.noshow_alerted_at && now >= st) {
            await sms(cfg, cfg.owner_phone, `[미체크인] ${s.branch} ${PKN[s.pkg] ?? ""} ${s.guest ?? ""} ${s.phone ? String(s.phone).slice(-4) : ""}\n입실 시간인데 ${s.checkin ? "보증금 입금 인증을" : "체크인을"} 안 했어요. 비밀번호가 안 나간 상태라 손님 연락이 올 수 있어요.\n체크인 링크: https://playn.kr/in/?k=${s.token}`);
            if (!DRY) await sb.from("playn_settle").update({ noshow_alerted_at: new Date().toISOString() }).eq("id", s.id);
            ownerN++;
          }
        }
        // 퇴실 30분 전: 사용내역 체크 안내 (체크해야 환급)
        if (s.checkin && !s.checkout_at && !s.checkout_nudge_at && s.phone && ["checked_in"].includes(s.status) && now >= end - 30 * 60e3 && now < end + 4 * 3600e3) {
          await sms(cfg, s.phone, `[플레이앤] 퇴실 30분 전이에요 🙏\n나가기 전에 쓰신 물·음료·일회용품 등을 링크에서 체크해 주세요. 체크해야 보증금 환급이 진행돼요 (1분)\nhttps://playn.kr/in/?k=${s.token}`);
          if (!DRY) await sb.from("playn_settle").update({ checkout_nudge_at: new Date().toISOString() }).eq("id", s.id);
          outN++;
        }
      } }
    // ⑤ 인원수대로 정산 확인 (2026-10-12): 손님이 퇴실 정산을 낸 뒤
    //   · 인원 추가 요금을 "예약 때 결제"로 고른 건 → 사장님 확인 전까지 보류
    //   · 일회용품 수량이 체크인 인원과 다르면 → 보류 (화면은 인원수대로만 보내지만 혹시 모를 조작 대비)
    let headN = 0;
    { const from = new Date(kstNow().getTime() - 5 * 86400e3).toISOString().slice(0, 10);
      const { data: rows } = await sb.from("playn_settle").select("id,branch,use_date,pkg,checkin,guest,items,calc,flags,status,checkout_at,guard_checked_at").in("status", ["submitted", "hold"]).gte("use_date", from).not("checkout_at", "is", null);
      for (const s of rows ?? []) {
        if (s.guard_checked_at && new Date(s.guard_checked_at) >= new Date(s.checkout_at)) continue;
        const head = Number(s.checkin?.headcount ?? 0), extra = Math.max(0, head - Number(rules.base_people ?? 5));
        const add: string[] = [];
        if (extra && s.calc?.opt?.extra_paid === "platform") add.push(`인원 ${head}명: 추가 ${extra}명 요금(${won(extra * Number(rules.extra_person ?? 20000))})을 예약 때 결제했다고 함 → 네이버·스클 예약 옵션에서 인원 확인. 안 냈으면 '금액 조정'으로 차감`);
        const disp = Number(s.items?.disposable ?? 0);
        if (disp && head && disp !== head) add.push(`일회용품 ${disp}인으로 들어옴 (체크인 ${head}명) → '금액 조정'으로 ${head}명분 맞추기`);
        const flags = [...(s.flags ?? []), ...add.filter((f) => !(s.flags ?? []).includes(f))];
        if (!DRY) await sb.from("playn_settle").update({ guard_checked_at: new Date().toISOString(), ...(add.length ? { flags, status: "hold" } : {}) }).eq("id", s.id);
        if (add.length) {
          await sms(cfg, cfg.owner_phone, [`[인원 확인 필요] ${s.branch} ${PKN[s.pkg] ?? ""} ${String(s.use_date).slice(5)} ${s.checkin?.depositor ?? s.guest ?? ""}`, ...add.map((f) => "⚠️ " + f), `확인: https://playn.kr/admin.html#settle`].join("\n"));
          headN++;
        }
      } }
    // ③ 매일 오전 10시: 아직 환급 안 한 정산 모아서 한 번에 알림
    let digest = 0;
    if (h === 10 && cfg.settle_digest_date !== kstNow().toISOString().slice(0, 10)) {
      if (!DRY) await sb.from("playand_config").upsert({ key: "settle_digest_date", value: kstNow().toISOString().slice(0, 10) });
      const { data: due } = await sb.from("playn_settle").select("id,branch,use_date,pkg,checkin,guest,calc,status,deposit_ok,deposit_exempt,flags").in("status", ["submitted", "hold"]).order("use_date");
      const wait = (s: any) => (s.flags ?? []).some((f: string) => f.startsWith("⛔"));
      if (due && due.length) {
        const sum = due.filter((s: any) => !wait(s)).reduce((a, s: any) => a + Number(s.calc?.expect ?? 0), 0);
        const lines = due.slice(0, 8).map((s: any) => `· ${String(s.use_date).slice(5)} ${s.branch.replace("점", "")} ${s.checkin?.depositor ?? s.guest ?? ""} ${s.deposit_exempt ? "면제" : won(Number(s.calc?.expect ?? 0))}${wait(s) ? " ⛔퇴실체크 대기" : s.status === "hold" ? " ⚠️" : ""}${!s.deposit_ok && !s.deposit_exempt ? " (입금 미확인)" : ""}`);
        await sms(cfg, cfg.owner_phone, [`[오늘 보증금 환급 ${due.length}건] 합계 ${won(sum)}`, ...lines, due.length > 8 ? `…외 ${due.length - 8}건` : "", `⚠️는 확인할 게 있는 건, ⛔는 손님 퇴실 체크 전이라 송금 보류(합계 제외)`, `송금: https://playn.kr/admin.html#settle`].filter(Boolean).join("\n"));
        digest = due.length;
      }
    }
    return J({ ok: true, dry: DRY, backfill, auto_settled: autoN, digest, door_sent: doorN, nudge2, owner_noshow: ownerN, checkout_nudge: outN, head_check: headN, ...(DRY ? { sms: LOG } : {}) });
});
