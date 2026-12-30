// channel-connect (2026-12-24): 사장님이 붙여넣은 채널 토큰을 저장만 한다. 토큰은 응답에 싣지 않는다
// 2026-12-30: /igcb 추가. 인스타 승인 화면에서 허용만 누르면 서버가 키를 바로 받아 저장한다(복사·붙여넣기 없음). 앱 시크릿은 playand_config ig_app_secret
// 인증: hq_issue_ticket 티켓(최대 6시간). fb → playn-publish connect, ig·th → sns-publish store
import { createClient } from "jsr:@supabase/supabase-js@2";
const base = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "Access-Control-Allow-Origin": "https://playn.kr", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json" } });
const FBCB = `${base}/functions/v1/channel-connect/fbcb`;
const cfg = async (k: string) => String((await sb.from("playand_config").select("value").eq("key", k).single()).data?.value ?? "");
const IGCB = `${base}/functions/v1/channel-connect/igcb`, IGAPP = "1326715896063986";
const LEGACY: Record<string, [string, string]> = { "gatnaon": ["yeokjeon_config", "ig_token"], "playn_no.1": ["playand_config", "ig_token_playn"], "ai.munbanggu": ["munbanggu_config", "ig_token"] };
async function saveIg(code: string) {
  const sec = await cfg("ig_app_secret");
  const a = await fetch("https://api.instagram.com/oauth/access_token", { method: "POST", body: new URLSearchParams({ client_id: IGAPP, client_secret: sec, grant_type: "authorization_code", redirect_uri: IGCB, code: code.replace(/#_$/, "") }) }).then((x) => x.json());
  const short = a.access_token ?? a.data?.[0]?.access_token;
  if (!short) return "실패: " + String(a.error_message ?? a.error?.message ?? "코드 교환 안 됨").slice(0, 200);
  const l = await fetch("https://graph.instagram.com/access_token?" + new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: sec, access_token: short })).then((x) => x.json());
  if (!l.access_token) return "실패: " + String(l.error?.message ?? "60일 키로 바꾸지 못함").slice(0, 200);
  const me = await fetch("https://graph.instagram.com/v25.0/me?" + new URLSearchParams({ fields: "username", access_token: l.access_token })).then((x) => x.json());
  if (!me.username) return "실패: 계정 확인 안 됨";
  const now = new Date().toISOString();
  const { error } = await sb.from("hq_tokens").upsert({ name: `ig:${me.username}`, token: l.access_token, label: "인스타 @" + me.username, refreshed_at: now });
  if (error) return "실패: 저장 안 됨";
  const g = LEGACY[me.username];
  if (g) { const r = await sb.from(g[0]).update({ value: l.access_token, updated_at: now }).eq("key", g[1]); if (r.error) return "실패: 옛 설정표 저장 안 됨"; }
  return `연결 완료: @${me.username} (${Math.round((l.expires_in ?? 0) / 86400)}일)`;
}
async function saveFb(token: string) {
  return await fetch(`${base}/functions/v1/playn-publish?mode=connect`, { method: "POST", headers: { "content-type": "application/json", "x-playand-key": await cfg("intake_key") }, body: JSON.stringify({ ch: "fb", token }) }).then((x) => x.json());
}
Deno.serve(async (req) => {
  const u = new URL(req.url);
  // 페이스북 승인 콜백: 서버가 토큰을 바로 받아 저장한다. state = 티켓
  if (u.pathname.endsWith("/fbcb")) {
    const st = u.searchParams.get("state") ?? "", T = (m: string) => new Response(m, { headers: { "content-type": "text/plain; charset=utf-8" } });
    if (!/^[0-9a-f-]{36}$/.test(st) || !(await sb.rpc("hq_use_ticket", { p_token: st })).data) return T("링크 시간이 지났어요");
    const code = u.searchParams.get("code"); if (!code) return T("승인이 취소됐어요");
    const r = await fetch("https://graph.facebook.com/v25.0/oauth/access_token", { method: "POST", body: new URLSearchParams({ client_id: "1730706071252388", client_secret: await cfg("fb_app_secret_playn"), redirect_uri: FBCB, code }) }).then((x) => x.json());
    if (!r.access_token) return T("실패: " + String(r.error?.message ?? "토큰 없음").slice(0, 200));
    const o = await saveFb(r.access_token);
    return T(String(o.msg ?? ""));
  }
  // 인스타 승인 콜백. state = 티켓
  if (u.pathname.endsWith("/igcb")) {
    const st = u.searchParams.get("state") ?? "", T = (m: string) => new Response(m, { headers: { "content-type": "text/plain; charset=utf-8" } });
    if (!/^[0-9a-f-]{36}$/.test(st) || !(await sb.rpc("hq_use_ticket", { p_token: st })).data) return T("링크 시간이 지났어요");
    const code = u.searchParams.get("code"); if (!code) return T("승인이 취소됐어요");
    return T(await saveIg(code));
  }
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return J({ ok: false }, 405);
  const b = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(String(b.t ?? ""))) return J({ ok: false, msg: "링크가 올바르지 않아요" }, 403);
  const { data: ok } = await sb.rpc("hq_use_ticket", { p_token: b.t });
  if (!ok) return J({ ok: false, msg: "링크 시간이 지났어요. 클로드에게 새 링크를 달라고 해 주세요" }, 403);
  const token = String(b.token ?? "").trim();
  if (b.ch === "igs") {
    if (!/^[0-9a-f]{32}$/.test(token)) return J({ ok: false, msg: "시크릿 코드는 영문·숫자 32자예요. 다시 복사해 주세요" });
    const { error } = await sb.from("playand_config").upsert({ key: "ig_app_secret", value: token, updated_at: new Date().toISOString() });
    return J({ ok: !error, msg: error ? "저장 실패" : "시크릿 코드 저장 완료" });
  }
  if (token.length < 40 || /\s/.test(token)) return J({ ok: false, msg: "토큰 전체를 복사해서 붙여넣어 주세요" });
  if (b.ch === "fb") {
    const r = await saveFb(token);
    return J({ ok: !!r.ok, msg: r.msg ?? "" });
  }
  if (b.ch === "ig" || b.ch === "th") {
    const one = crypto.randomUUID();
    await sb.from("hq_tokens").upsert({ name: "sns:store_ticket", token: one, refreshed_at: new Date().toISOString() });
    const r = await fetch(`${base}/functions/v1/sns-publish?mode=store&kind=${b.ch}&ticket=${one}`, { method: "POST", body: token });
    if (!r.ok) return J({ ok: false, msg: "토큰 확인 실패. 다시 생성해서 붙여넣어 주세요" });
    const o = await r.json();
    return J({ ok: true, msg: `${b.ch === "ig" ? "인스타" : "스레드"} @${String(o.saved).slice(3)} 연결 완료` });
  }
  return J({ ok: false, msg: "채널 종류가 없어요" });
});
