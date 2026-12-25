// playn-sms: MacroDroid 문자 중계소
// - 발송: 모든 서버 문자가 여기를 거쳐 MacroDroid로 감 (sid 붙여 기록)
// - 확인(ack): MacroDroid가 문자 보낸 뒤 ?a=ack&sid= 호출 → 발송 완료 처리
// - 수신(in): MacroDroid가 받은 문자·앱 알림을 ?a=in&from=&msg=&src= 로 올려줌
// - 감시(watch): 10분 넘게 확인 없는 문자 → ntfy 푸시 경보 (첫 ack 이후부터 작동)
// v9 (2026-12-25): 사장님 "이거 왜 뜨는거야 개선해줘"
//   1) 문자를 한 통씩 10초 간격으로 폰에 넘김(동시에 보낸 문자의 뒤엣것이 자주 빠졌음). 줄 서기 상태 = waiting
//   2) MacroDroid 서버가 429·5xx로 거절하면 1·2·3·4분 뒤 다시 시도(거절된 건 안 나간 것이라 중복 없음), 5번 실패해야 failed
//   3) 30분 넘게 확인 없으면 1번만 자동 재발송(지난 30일 늦은 확인은 최대 24분). 광고·시각이 지난 안내·밤 22~09시는 제외
//   4) 푸시 경보는 사람이 봐야 할 때만: 폰이 멈춘 듯할 때(확인 없는 문자 2건 이상 + 그 뒤 확인 0건) / 재발송까지 안 됐을 때
// v9.1 (2026-12-25): 사장님이 운영폰에서 확인 → 미확인이던 문자가 실제로는 나가 있었음(확인 신호만 빠짐). 그래서 자동 재발송은 꺼 둠(sms_auto_resend='0'),
//   한 건짜리 미확인은 바로 알리지 않고 저녁에 모아서 1번. 비밀번호 문자와 폰 멈춤만 바로 알림
//   끄기: playand_config sms_auto_resend='0'. 되돌리기: index_v8.ts 배포
// v8 (2026-12-01): 토스 앱 입금 알림(src=toss) 인식 — 받은 돈만 입금으로(출금·결제·보낸 돈 제외), 같은 알림 2분 안 중복 무시. 되돌리기: 배포 v7(이 파일에서 kindOf·중복 검사 이전)
// v8.1 (2026-12-01): 토스 알림 전용 키(toss_relay_key)로도 a=in 받음 — 이 키로 온 건 src=toss로 고정, 다른 동작은 못 함
// v7 (2026-11-21): ntfy 제목 한글 깨짐(%ED%94..) 수정 → JSON 발행
import { createClient } from "jsr:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });

async function cfgAll() {
  const { data } = await sb.from("playand_config").select("key,value");
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value])) as Record<string, string>;
}
async function push(cfg: Record<string, string>, title: string, body: string) {
  if (!cfg.ntfy_topic) return false;
  try {
    const r = await fetch("https://ntfy.sh/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic: cfg.ntfy_topic, title, message: body, priority: 4, tags: ["warning"] }) });
    return r.ok;
  } catch { return false; }
}
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
// deno-lint-ignore no-explicit-any
const later = (p: Promise<unknown>) => { const er = (globalThis as any).EdgeRuntime; if (er?.waitUntil) er.waitUntil(p); else p.catch(() => null); };
// v9: 줄 선 문자를 한 통씩 넘김. 10초 간격과 한 통씩은 DB 함수 playn_sms_claim이 지켜서 여러 곳에서 동시에 불러도 안전
async function drain(cfg: Record<string, string>) {
  const end = Date.now() + 100_000;
  while (Date.now() < end) {
    const { data, error } = await sb.rpc("playn_sms_claim");
    if (error) { console.error("claim", error.message); return; }
    const c = data as { id?: number; phone?: string; msg?: string; tries?: number; wait_ms?: number } | null;
    if (!c) return;
    if (!c.id) { await nap(Math.min(Math.max(c.wait_ms ?? 1000, 200), 10_000)); continue; }
    const u = new URL(cfg.macrodroid_webhook_real);
    u.searchParams.set("phone", c.phone!); u.searchParams.set("msg", c.msg!); u.searchParams.set("sid", String(c.id));
    let status = 0;
    try { status = (await fetch(u.toString())).status; } catch { status = 0; }
    if (status === 200) { await sb.from("playn_sms_out").update({ http: 200 }).eq("id", c.id); continue; }
    const refused = status === 429 || status >= 500, tries = c.tries ?? 1;
    if (refused && tries < 5) {
      await sb.from("playn_sms_out").update({ http: status, status: "waiting", next_at: new Date(Date.now() + tries * 60_000).toISOString() }).eq("id", c.id).eq("status", "queued");
    } else {
      await sb.from("playn_sms_out").update({ http: status, status: "failed" }).eq("id", c.id).eq("status", "queued");
      await push(cfg, "플레이앤 문자 발송 실패", `MacroDroid 서버 응답 ${status}, ${tries}번 시도했어요. 직접 보내 주세요: ${c.phone!.slice(-4)} ${c.msg!.replace(/\s+/g, " ").slice(0, 40)}`);
    }
  }
}
function kindOf(from: string, msg: string, src = "") {
  const all = msg + " " + from + " " + src;
  const hasWon = /\d[\d,]*\s*원/.test(msg);
  // v8: 토스 앱 알림 — 들어온 돈만. 내가 보낸 돈·출금·카드 결제·자동이체는 입금 아님
  if (/toss|토스/i.test(src + " " + from)) {
    if (hasWon && /입금|님이.{0,20}(보냈|송금)|받았|들어왔/.test(msg) && !/출금|님에게|에게 보냈|결제|승인|자동이체|이체 완료|송금 완료|송금했/.test(msg)) return "deposit";
    return "toss_other";
  }
  if (/입금|원\s*입금|\[입금\]/.test(msg) && (/(은행|뱅크|KB|신한|우리|하나|농협|토스|카카오)/.test(all) || hasWon)) return "deposit";
  if (/네이버|naver/i.test(msg + src) && /예약/.test(msg)) return "naver";
  if (/스페이스클라우드|spacecloud/i.test(msg)) return "spacecloud";
  return "guest";
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const p = url.searchParams;
  let body: Record<string, string> = {};
  if (req.method === "POST") { try { body = await req.json(); } catch { /* form 등 무시 */ } }
  const get = (k: string) => p.get(k) ?? body[k] ?? "";
  const cfg = await cfgAll();
  const a = get("a") || (get("phone") ? "send" : "");

  if (a === "watch") {
    if (get("key") !== cfg.admin_key) return J({ error: "auth" }, 401);
    if (cfg.sms_ack_enabled !== "1") return J({ ok: true, skipped: "ack not set up yet" });
    const now = Date.now(), iso = (m: number) => new Date(now - m * 60_000).toISOString();
    const line = (r: { phone: string; msg: string }) => `· ${String(r.phone).slice(-4)} ${String(r.msg).replace(/\s+/g, " ").slice(0, 40)}`;
    // ① 10분 넘게 확인 없음 → 상태만 바꿈(발송 캠페인 자동 일시정지가 이 상태를 봄)
    await sb.from("playn_sms_out").update({ status: "unacked" }).eq("status", "queued").lt("sent_at", iso(10));
    // ② 폰이 멈춘 듯: 최근 2시간 확인 없는 문자 2건 이상인데 그 뒤로 확인된 문자가 하나도 없음
    const { data: un } = await sb.from("playn_sms_out").select("id,phone,msg,sent_at,tries,resent,alerted").eq("status", "unacked").gte("sent_at", iso(120)).order("sent_at");
    let dead = false, resent = 0, pushed = false;
    if ((un ?? []).length >= 2) {
      const { count } = await sb.from("playn_sms_out").select("id", { count: "exact", head: true }).gte("acked_at", un![0].sent_at);
      dead = !count;
      const fresh = un!.filter((r) => !r.alerted);
      if (dead && fresh.length) {
        pushed = await push(cfg, "운영폰이 문자를 못 보내고 있어요", `${un!.length}건이 연달아 발송 확인이 없어요. 운영폰이 켜져 있는지, MacroDroid가 켜져 있는지 봐 주세요.\n${un!.slice(0, 5).map(line).join("\n")}`);
        if (pushed) await sb.from("playn_sms_out").update({ alerted: true }).in("id", fresh.map((r) => r.id));
      }
    }
    // ③ 30분 지나도 확인 없음 → 1번 재발송. 재발송도 안 되면 그때 알림
    const kh = new Date(now + 9 * 3600e3).getUTCHours(), day = kh >= 9 && kh < 22;
    const bad: { id: number; phone: string; msg: string }[] = [];
    for (const r of un ?? []) {
      if (Date.parse(r.sent_at) > now - 30 * 60_000 || /^\(광고\)/.test(r.msg)) continue;
      const stale = /1시간 전|더 놀고 싶으면/.test(r.msg);
      if (!r.resent && day && !stale && cfg.sms_auto_resend !== "0") {
        await sb.from("playn_sms_out").update({ status: "waiting", resent: true, tries: 0, next_at: null }).eq("id", r.id).eq("status", "unacked");
        resent++;
      } else if (!r.alerted && (r.resent || /입실 비밀번호예요|도어락 번호/.test(r.msg))) bad.push(r); // v9.1: 폰이 살아 있으면 비밀번호 문자(또는 재발송까지 한 문자)만 바로 알림
    }
    if (bad.length && !dead) {
      pushed = await push(cfg, "손님·운영 문자가 안 나갔을 수 있어요", `${bad.length}건이 발송 확인이 없어요. 운영폰 문자 앱에서 확인해 주세요.\n${bad.slice(0, 5).map(line).join("\n")}`);
      if (pushed) await sb.from("playn_sms_out").update({ alerted: true }).in("id", bad.map((r) => r.id));
    }
    // ④ v9.1: 나머지 확인 없는 손님 문자는 저녁 8시 50분대에 하루 한 번 모아서 알림
    if (kh === 20 && new Date(now).getUTCMinutes() >= 50) {
      const own = String(cfg.owner_phone ?? "").replace(/\D/g, "");
      const { data: dayUn } = await sb.from("playn_sms_out").select("id,phone,msg").eq("status", "unacked").eq("alerted", false).gte("sent_at", iso(24 * 60)).lt("sent_at", iso(30)).neq("phone", own).not("msg", "like", "(광고)%").order("id");
      if (dayUn?.length && await push(cfg, "오늘 발송 확인이 빠진 손님 문자", `${dayUn.length}건. 대부분 나갔는데 확인 신호만 빠진 경우예요. 걱정되면 운영폰 문자 앱에서 봐 주세요.\n${dayUn.slice(0, 8).map(line).join("\n")}`)) {
        await sb.from("playn_sms_out").update({ alerted: true }).in("id", dayUn.map((r) => r.id)); pushed = true;
      }
    }
    if (resent) later(drain(cfg));
    if (resent || pushed) await sb.from("playand_log").insert({ source: "sms_watch", payload: { unacked: un?.length ?? 0, resent, dead, bad: bad.length, pushed } });
    return J({ ok: true, unacked: un?.length ?? 0, resent, dead, bad: bad.length, pushed });
  }

  // v9: 1분마다 cron이 부름. 줄 선 문자 내보내기(혹시 남은 것)
  if (a === "drain") {
    if (get("key") !== cfg.admin_key) return J({ error: "auth" }, 401);
    later(drain(cfg));
    return J({ ok: true });
  }

  // ack는 키 없이 허용: 발송 기록을 "보냄"으로 바꾸는 것뿐이라 위험 없음
  if (a === "ack") {
    let sid = Number(get("sid"));
    if (!sid) {
      const ph = get("phone").replace(/\D/g, "");
      const since = new Date(Date.now() - 30 * 60_000).toISOString();
      let q = sb.from("playn_sms_out").select("id").in("status", ["queued", "unacked"]).gte("created_at", since);
      if (ph.length >= 9) q = q.eq("phone", ph);
      const { data: r } = await q.order("id").limit(1);
      sid = r?.[0]?.id ?? 0;
    }
    if (!sid) return J({ ok: false, error: "no match" });
    await sb.from("playn_sms_out").update({ status: "sent", acked_at: new Date().toISOString() }).eq("id", sid);
    if (cfg.sms_ack_enabled !== "1") await sb.from("playand_config").upsert({ key: "sms_ack_enabled", value: "1" });
    return J({ ok: true });
  }

  const tossKey = !!cfg.toss_relay_key && get("k") === cfg.toss_relay_key && a === "in";
  if (get("k") !== cfg.sms_relay_key && !tossKey) return J({ error: "auth" }, 401);

  if (a === "in") {
    const src = tossKey ? "toss" : get("src").slice(0, 20);
    const from = get("from").replace(/[^\d+]/g, ""), msg = get("msg");
    if (!msg) return J({ error: "msg" }, 400);
    const kind = kindOf(from, msg, src);
    // v8: 알림은 같은 내용이 두 번 올 수 있음(제목+본문 갱신) → 2분 안 같은 글은 무시
    const since = new Date(Date.now() - 2 * 60_000).toISOString();
    const { data: dup } = await sb.from("playn_sms_in").select("id").eq("msg", msg).gte("received_at", since).limit(1);
    if (dup?.length) return J({ ok: true, kind, dup: true });
    await sb.from("playn_sms_in").insert({ sender: from || src, msg, kind });
    const base = Deno.env.get("SUPABASE_URL") + "/functions/v1/";
    let fwd: unknown = null;
    try {
      if (kind === "deposit" && cfg.deposit_hook_key) fwd = await (await fetch(base + "playn-settle", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "deposit_hook", key: cfg.deposit_hook_key, text: msg }) })).json();
      if (kind === "naver" && cfg.intake_key) fwd = await (await fetch(base + "playand-intake", { method: "POST", headers: { "content-type": "application/json", "x-playand-key": cfg.intake_key }, body: JSON.stringify({ source: "naver", text: msg }) })).json();
    } catch (e) { fwd = { error: String(e).slice(0, 80) }; }
    return J({ ok: true, kind, fwd });
  }

  if (a === "test") {
    const ok = await push(cfg, "플레이앤 알림 테스트", "이 알림이 보이면 백업 알림 연결 완료예요.");
    return J({ ok });
  }

  if (a === "send") {
    const phone = get("phone").replace(/\D/g, ""), msg = get("msg");
    if (!phone || !msg) return J({ error: "phone/msg" }, 400);
    const { error } = await sb.from("playn_sms_out").insert({ phone, msg, status: "waiting" });
    if (error) return new Response("FAIL", { status: 502 });
    later(drain(cfg));
    return new Response("OK", { status: 200 });
  }
  return J({ error: "unknown action" }, 400);
});
