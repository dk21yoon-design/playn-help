// playn-dm-notice v2 (2027-01-02, 사장님 지시): 플레이앤 DM을 받은 분께 '한곳에 모아 놨어요' 추가 안내 1회
// 메타 규칙: 상대가 버튼을 누르거나 답장한 지 24시간 안에만 보낼 수 있다. 지난 사람은 status='watch'로 두고 다시 말을 걸면 그때 보낸다
// 문의로 보이는 말에는 보내지 않는다. 한 사람당 한 번(playn_dm_notice). 인증 x-job-secret = hq_tokens 'sns:job_secret'. 토큰은 남기지 않는다.
import { createClient } from "npm:@supabase/supabase-js@2";
const GRAPH = "https://graph.instagram.com/v25.0";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const CAMPAIGN = "pick-0102", WIN = (23 * 60 + 50) * 60000;
const ASK = /예약|문의|가격|대관|환불|취소|얼마|언제|어디|왜|안\s?(와|돼|되|떠|열)|\?/;
const TEXT = "안녕하세요, 플레이앤이에요 🎱\n친구들이랑 모일 때 쓰는 것들을 한곳에 모아 놨어요!\n\nhttps://playn.kr/moim/?from=pndm\n\n만날 역, 피시방, 스팀 게임 고르기, 내전 팀 짜기, 챔피언 뽑기, 벌칙 돌림판까지 가입 없이 바로 써요.\n다음에 모일 때 여기서 골라 보세요 🙂";
Deno.serve(async (req) => {
  const secret = (await sb.from("hq_tokens").select("token").eq("name", "sns:job_secret").maybeSingle()).data?.token ?? "";
  if (!secret || req.headers.get("x-job-secret") !== secret) return J({ ok: false }, 403);
  const raw = (await sb.from("playand_config").select("value").eq("key", "ig_token_playn").maybeSingle()).data?.value;
  const H = { Authorization: `Bearer ${String(raw ?? "").replace(/^"+|"+$/g, "")}`, "Content-Type": "application/json" };
  const me = await fetch(`${GRAPH}/me?fields=user_id,username`, { headers: H }).then((r) => r.json()).catch(() => ({}));
  if (me.username !== "playn_no.1") return J({ ok: false, error: "account" }, 500);
  const cap = Math.min(60, Number(new URL(req.url).searchParams.get("cap")) || 30), T0 = Date.now();
  const { data: list, error } = await sb.rpc("playn_notice_targets", { p_campaign: CAMPAIGN, p_cap: cap });
  if (error) return J({ ok: false, error: error.message }, 500);
  let sent = 0, failed = 0, checked = 0, closed = 0, ask = 0, stop = ""; const errs: string[] = [];
  for (const p of (list ?? []) as { igsid: string; fresh: boolean }[]) {
    if (stop || Date.now() - T0 > 45000) break;
    checked++;
    if (!p.fresh) {
      const c = await fetch(`${GRAPH}/me/conversations?platform=instagram&user_id=${p.igsid}&fields=messages.limit(10){from,message,created_time}`, { headers: H }).then((r) => r.json()).catch(() => ({}));
      if (c.error) { errs.push(String(c.error.message).slice(0, 80)); if ([4, 613, 368].includes(c.error.code)) stop = String(c.error.code); continue; }
      const last = (c.data?.[0]?.messages?.data ?? []).filter((m: any) => String(m.from?.id ?? "") !== String(me.user_id) && m.from?.username !== me.username)
        .sort((x: any, y: any) => Date.parse(y.created_time) - Date.parse(x.created_time))[0];
      if (!last || Date.now() - Date.parse(last.created_time) > WIN) { closed++; continue; }
      if (ASK.test(String(last.message ?? ""))) { ask++; continue; }
    }
    const q = (v: Record<string, unknown>) => sb.from("playn_dm_notice").update(v).eq("campaign", CAMPAIGN).eq("igsid", p.igsid);
    const { data: claim } = await q({ status: "sending" }).eq("status", "watch").select("igsid");
    if (!claim?.length) continue;
    const r = await fetch(`${GRAPH}/${me.user_id}/messages`, { method: "POST", headers: H, body: JSON.stringify({ recipient: { id: p.igsid }, message: { text: TEXT } }) });
    const o = await r.json().catch(() => ({})), c = o?.error?.code;
    if (r.ok) { sent++; await q({ status: "sent", message_id: o.message_id ?? null, sent_at: new Date().toISOString() }); continue; }
    if (c === 613 || c === 368 || c === 4) { stop = String(c); await q({ status: "watch" }); continue; }
    failed++; await q({ status: "failed", error: JSON.stringify(o?.error ?? o).slice(0, 300) });
  }
  return J({ ok: true, sent, failed, checked, closed, ask, stop, errs: [...new Set(errs)].slice(0, 3) });
});
