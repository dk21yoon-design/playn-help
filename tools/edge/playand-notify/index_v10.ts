// playand-notify v10 (2026-12-29): 문자에 넣는 체크인 링크를 저장된 값으로 다시 확인(동시에 만들어져 없는 링크가 나가던 문제). 되돌리기: index_v9.ts
// playand-notify v9 (2026-12-25): 취소된 예약·다른 지점 예약은 '이미 안내함'으로 세지 않음, 번호 줄표 차이 무시. 되돌리기: index_v8.ts
// playand-notify v8 (2026-11-30): 사장님이 직접 넣은 외부예약 시간이 패키지 기본 시간과 다르면 문자에 실제 시간으로 안내 (예: 10~21시 → "대관 (오전 10시 ~ 오후 9시)"). 되돌리기: 함수 v7 (패키지 시간 고정)
// playand-notify: 번호 확보된 확정 예약 → MacroDroid 웹훅 → 운영 폰으로 안내문자 발송 (+ 보증금 자동정산 링크)
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const J = { "Content-Type": "application/json" };

// 2026-10-18 노션 안내(notion.site) → playn.kr 자체 안내 페이지 (체크인 토큰을 붙여 안내 페이지에서 체크인 화면으로 바로 이동)
const SLUG: Record<string, string> = { "홍대루프탑점": "hongdae", "연남루프탑점": "yeonnam", "연트럴파크점": "yeontral" };
const guideUrl = (branch: string, token: string) => `https://playn.kr/guide/?b=${SLUG[branch] ?? "hongdae"}&k=${token}`;
const PKG: Record<string, { name: string; time: string; s: number; e: number }> = {
  day: { name: "주간 패키지", time: "오전 11시 ~ 오후 5시 30분", s: 11, e: 17 },
  night: { name: "나이트 패키지", time: "저녁 7시 ~ 다음날 오전 9시 30분", s: 19, e: 24 },
  full: { name: "통대관 패키지", time: "낮 12시 ~ 다음날 오전 10시", s: 12, e: 24 },
};
const hourLabel = (h: number) => h === 0 || h === 24 ? "자정" : h === 12 ? "낮 12시" : h < 12 ? `오전 ${h}시` : `오후 ${h - 12}시`;
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const rand = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n))).map((x) => "abcdefghjkmnpqrstuvwxyz23456789"[x % 31]).join("");
function dateLabel(ymd: string) {
  const d = new Date(ymd + "T00:00:00Z");
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${"일월화수목금토"[d.getUTCDay()]})`;
}
// v8: 외부예약(ext:ID)의 실제 시간 — 같은 날 끝나고 패키지 기본(시작·종료)과 다르면 그 시간을 씀
async function customTime(r: any): Promise<string | null> {
  if (!String(r.id).startsWith("ext:")) return null;
  const { data: x } = await sb.from("playand_ext").select("sdate,edate,shour,ehour").eq("id", String(r.id).slice(4)).maybeSingle();
  if (!x) return null;
  const s = Number(x.shour), e = Number(x.ehour) + 1;
  const sameDay = String(x.edate || x.sdate) === String(x.sdate);
  if (!sameDay || e >= 24) return null; // 밤샘·연박은 패키지 기본 안내
  const p = PKG[r.pkg] || PKG.night;
  if (s === p.s && e === p.e) return null;
  return `${hourLabel(s)} ~ ${hourLabel(e)}`;
}
// 보증금 정산 링크 (예약당 1개)
async function settleToken(r: any, create: boolean) {
  const { data: ex } = await sb.from("playn_settle").select("token").eq("res_id", r.id).maybeSingle();
  if (ex) return ex.token as string;
  const token = rand(10);
  if (create) await sb.from("playn_settle").insert({ token, res_id: r.id, branch: r.branch, phone: r.phone ? String(r.phone).replace(/\D/g, "") : null, guest: r.guest_name ?? null, use_date: r.use_date, pkg: r.pkg });
  if (!create) return token;
  // v10: 정산 링크를 만드는 다른 자동 작업(playn-settle-guard)이 먼저 만들었으면 그 링크를 문자에 넣음. 등록 안 된 링크는 절대 보내지 않음
  const { data: now } = await sb.from("playn_settle").select("token").eq("res_id", r.id).maybeSingle();
  if (!now?.token) throw new Error("settle token 확인 실패 " + r.id);
  return now.token as string;
}
function buildMsg(r: { guest_name: string | null; branch: string; pkg: string; use_date: string; title?: string }, token: string, custom: string | null) {
  const p = PKG[r.pkg] || PKG.night;
  let pkgName = r.title && r.title.includes("커플") ? "커플 통대관" : r.title && r.title.includes("2인전용") ? "2인전용 대관" : p.name;
  const nights = r.title && r.title.match(/(\d)\s*박/); if (nights) pkgName += ` ${nights[1]}박`;
  if (custom) pkgName = "대관";
  return [
    `안녕하세요${r.guest_name ? " " + r.guest_name + "님" : ""}, 플레이앤 ${r.branch} 예약 확정 안내드립니다 😊`,
    `📅 ${dateLabel(r.use_date)} ${pkgName} (${custom ?? p.time})`,
    ``,
    `아래 링크에 이용 안내사항이 있어요. 모든 이용자분들께 꼭 공유해주시고, 숙지 후 이용 부탁드립니다. 패널티가 발생하지 않도록 주의해주세요!`,
    guideUrl(r.branch, token),
    ``,
    `✅ 입실 전 1분 체크인 필수 (확정 인원·입금자명·후기 이벤트·환급 계좌·바베큐)`,
    `🔐 입실 비밀번호는 체크인 + 보증금 입금 캡처 인증을 마치면 화면과 문자로 바로 드려요`,
    `https://playn.kr/in/?k=${token}`,
    `🧾 퇴실 전 같은 링크에서 쓰신 물품을 체크해야 보증금이 환급돼요.`,
  ].join("\n");
}

Deno.serve(async (req) => {
  const { data: cfgRows } = await sb.from("playand_config").select("key,value");
  const cfg: Record<string, string> = Object.fromEntries((cfgRows || []).map((r) => [r.key, r.value]));
  if (req.headers.get("x-playand-key") !== cfg.intake_key) return new Response("forbidden", { status: 403 });
  const opt = await req.json().catch(() => ({}));
  const mode = opt.mode || cfg.sms_mode || "off"; // off / test / live
  // v8: 미리보기용 단건 (opt.preview_id) — 발송 상태와 상관없이 문구만 확인
  let q = sb.from("playand_reservations").select("*");
  q = opt.preview_id ? q.eq("id", opt.preview_id) : q.eq("status", "confirmed").eq("sms_status", "pending").not("phone", "is", null).gte("use_date", kstToday()).order("use_date");
  const { data: rows } = await q;
  const out: unknown[] = [];
  for (const r of rows || []) {
    if (opt.preview_id) { const token = await settleToken(r, false); out.push({ id: r.id, preview: buildMsg(r, token, await customTime(r)) }); continue; }
    // v9: 같은 예약이 두 번 기록된 것(2박·세부공간)만 건너뜀. DB 함수가 한 건씩 잡아 줘서 발송기가 겹쳐 돌아도 한 번만 나감
    if (mode === "live" && !opt.preview) {
      const { data: c, error: ce } = await sb.rpc("playn_guide_claim", { p_id: r.id });
      if (ce || c !== "send") { out.push({ id: r.id, skipped: ce ? "claim " + ce.message : c ?? "taken" }); continue; }
    }
    let token = "";
    try { token = await settleToken(r, mode === "live" && !opt.preview); }
    catch (e) { // 링크를 확인 못 하면 보내지 않고 다음 회차에 다시, 다른 손님 발송은 계속
      if (mode === "live" && !opt.preview) await sb.from("playand_reservations").update({ sms_status: "pending" }).eq("id", r.id).eq("sms_status", "sending");
      out.push({ id: r.id, error: String(e).slice(0, 80) }); continue;
    }
    const msg = buildMsg(r, token, await customTime(r));
    const to = mode === "live" ? r.phone : cfg.owner_phone;
    if (mode === "live" && !opt.preview && !cfg.macrodroid_webhook) await sb.from("playand_reservations").update({ sms_status: "pending" }).eq("id", r.id).eq("sms_status", "sending");
    if (mode === "off" || opt.preview || !cfg.macrodroid_webhook || !to) { out.push({ id: r.id, mode, to: mode === "live" ? "고객" : "운영폰", preview: msg }); continue; }
    const u = new URL(cfg.macrodroid_webhook);
    u.searchParams.set("phone", to.replace(/-/g, ""));
    u.searchParams.set("msg", mode === "test" ? `[테스트 - 실제 고객 ${r.phone.slice(-4)}]\n` + msg : msg);
    const res = await fetch(u.toString()).catch(() => null);
    const ok = !!res?.ok;
    if (mode === "live" && !ok) await sb.from("playand_reservations").update({ sms_status: "pending" }).eq("id", r.id).eq("sms_status", "sending"); // 다음 회차에 다시
    if (mode === "live" && ok) await sb.from("playand_reservations").update({ sms_status: "sent", sms_sent_at: new Date().toISOString() }).eq("id", r.id);
    await sb.from("playand_log").insert({ source: "sms_" + mode, payload: { id: r.id, ok, status: res?.status ?? 0 } });
    out.push({ id: r.id, mode, ok });
    if (mode === "test") break; // 테스트는 1건만
  }
  return new Response(JSON.stringify({ mode, count: out.length, out }, null, 1), { headers: J });
});
