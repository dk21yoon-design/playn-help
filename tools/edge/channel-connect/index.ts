// channel-connect (2026-12-24): 사장님이 붙여넣은 채널 토큰을 저장만 한다. 토큰은 응답에 싣지 않는다
// 인증: hq_issue_ticket 티켓(최대 6시간). fb → playn-publish connect, ig·th → sns-publish store
import { createClient } from "jsr:@supabase/supabase-js@2";
const base = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "Access-Control-Allow-Origin": "https://playn.kr", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return J({ ok: false }, 405);
  const b = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(String(b.t ?? ""))) return J({ ok: false, msg: "링크가 올바르지 않아요" }, 403);
  const { data: ok } = await sb.rpc("hq_use_ticket", { p_token: b.t });
  if (!ok) return J({ ok: false, msg: "링크 시간이 지났어요. 클로드에게 새 링크를 달라고 해 주세요" }, 403);
  const token = String(b.token ?? "").trim();
  if (token.length < 40 || /\s/.test(token)) return J({ ok: false, msg: "토큰 전체를 복사해서 붙여넣어 주세요" });
  if (b.ch === "fb") {
    const key = (await sb.from("playand_config").select("value").eq("key", "intake_key").single()).data?.value;
    const r = await fetch(`${base}/functions/v1/playn-publish?mode=connect`, { method: "POST", headers: { "content-type": "application/json", "x-playand-key": String(key) }, body: JSON.stringify({ ch: "fb", token }) }).then((x) => x.json());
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
