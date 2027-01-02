// playn-dm-notice v1 (2027-01-02, 사장님 지시): 잘 터진 릴스에서 DM을 받은 분께 '한곳에 모아 놨어요' 추가 안내 1회
// 버튼을 누른 지 24시간 안인 사람에게만 보낼 수 있다(메타 표준 메시지 시간). 한 사람당 한 번(playn_dm_notice)
// 인증 x-job-secret = hq_tokens 'sns:job_secret'. 토큰은 남기지 않는다.
import { createClient } from "npm:@supabase/supabase-js@2";
const GRAPH = "https://graph.instagram.com/v25.0";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const CAMPAIGN = "pick-0102", BEFORE = "2027-01-02T06:30:00Z";
const TEXT = "안녕하세요, 플레이앤이에요 🎱\n친구들이랑 모일 때 쓰는 것들을 한곳에 모아 놨어요!\n\nhttps://playn.kr/moim/?from=pndm\n\n만날 역, 피시방, 스팀 게임 고르기, 내전 팀 짜기, 챔피언 뽑기, 벌칙 돌림판까지 가입 없이 바로 써요.\n다음에 모일 때 여기서 골라 보세요 🙂";
Deno.serve(async (req) => {
  const secret = (await sb.from("hq_tokens").select("token").eq("name", "sns:job_secret").maybeSingle()).data?.token ?? "";
  if (!secret || req.headers.get("x-job-secret") !== secret) return J({ ok: false }, 403);
  const raw = (await sb.from("playand_config").select("value").eq("key", "ig_token_playn").maybeSingle()).data?.value;
  const H = { Authorization: `Bearer ${String(raw ?? "").replace(/^"+|"+$/g, "")}`, "Content-Type": "application/json" };
  const me = await fetch(`${GRAPH}/me?fields=user_id,username`, { headers: H }).then((r) => r.json()).catch(() => ({}));
  if (me.username !== "playn_no.1") return J({ ok: false, error: "account" }, 500);
  const cap = Math.min(40, Number(new URL(req.url).searchParams.get("cap")) || 30), T0 = Date.now();
  const { data: list, error } = await sb.rpc("playn_notice_next", { p_campaign: CAMPAIGN, p_before: BEFORE, p_cap: cap });
  if (error) return J({ ok: false, error: error.message }, 500);
  let sent = 0, failed = 0, stop = ""; const left: string[] = [];
  for (const p of (list ?? []) as { igsid: string }[]) {
    if (stop || Date.now() - T0 > 45000) { left.push(p.igsid); continue; }
    const r = await fetch(`${GRAPH}/${me.user_id}/messages`, { method: "POST", headers: H, body: JSON.stringify({ recipient: { id: p.igsid }, message: { text: TEXT } }) });
    const o = await r.json().catch(() => ({})), c = o?.error?.code;
    const q = (v: Record<string, unknown>) => sb.from("playn_dm_notice").update(v).eq("campaign", CAMPAIGN).eq("igsid", p.igsid);
    if (r.ok) { sent++; await q({ status: "sent", message_id: o.message_id ?? null, sent_at: new Date().toISOString() }); continue; }
    if (c === 613 || c === 368 || c === 4) { stop = String(c); left.push(p.igsid); continue; }
    failed++; await q({ status: "failed", error: JSON.stringify(o?.error ?? o).slice(0, 300) });
  }
  if (left.length) await sb.from("playn_dm_notice").delete().eq("campaign", CAMPAIGN).eq("status", "sending").in("igsid", left);
  return J({ ok: true, sent, failed, stop, left: left.length });
});
