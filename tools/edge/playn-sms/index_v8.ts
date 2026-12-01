// playn-sms: MacroDroid 문자 중계소
// - 발송: 모든 서버 문자가 여기를 거쳐 MacroDroid로 감 (sid 붙여 기록)
// - 확인(ack): MacroDroid가 문자 보낸 뒤 ?a=ack&sid= 호출 → 발송 완료 처리
// - 수신(in): MacroDroid가 받은 문자·앱 알림을 ?a=in&from=&msg=&src= 로 올려줌
// - 감시(watch): 10분 넘게 확인 없는 문자 → ntfy 푸시 경보 (첫 ack 이후부터 작동)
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
    const old = new Date(Date.now() - 10 * 60_000).toISOString();
    const { data: late } = await sb.from("playn_sms_out").select("id,phone,msg,created_at").eq("status", "queued").eq("alerted", false).lt("created_at", old).order("id").limit(50);
    if (!late?.length) return J({ ok: true, late: 0 });
    await sb.from("playn_sms_out").update({ alerted: true, status: "unacked" }).in("id", late.map((r) => r.id));
    const lines = late.slice(0, 5).map((r) => `· ${String(r.phone).slice(-4)} ${String(r.msg).replace(/\s+/g, " ").slice(0, 40)}`).join("\n");
    const ok = await push(cfg, "플레이앤 문자 발송 확인 안 됨", `${late.length}건이 10분 넘게 발송 확인이 없어요. 폰·MacroDroid 확인 필요.\n${lines}`);
    await sb.from("playand_log").insert({ source: "sms_watch", payload: { late: late.length, pushed: ok } });
    return J({ ok: true, late: late.length, pushed: ok });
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
    const { data: row } = await sb.from("playn_sms_out").insert({ phone, msg }).select("id").single();
    const u = new URL(cfg.macrodroid_webhook_real);
    u.searchParams.set("phone", phone); u.searchParams.set("msg", msg); u.searchParams.set("sid", String(row?.id ?? ""));
    let status = 0;
    try { status = (await fetch(u.toString())).status; } catch { status = 0; }
    await sb.from("playn_sms_out").update({ http: status, status: status === 200 ? "queued" : "failed" }).eq("id", row?.id);
    if (status !== 200) await push(cfg, "플레이앤 문자 서버 오류", `MacroDroid 서버 응답 ${status}. 문자 1건 실패: ${phone.slice(-4)}`);
    return new Response(status === 200 ? "OK" : "FAIL", { status: status === 200 ? 200 : 502 });
  }
  return J({ error: "unknown action" }, 400);
});
