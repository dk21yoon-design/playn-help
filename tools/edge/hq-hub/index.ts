// hq-hub v1 (2026-12-31): 관제실 '발행 예약표'와 '만든 것 모음'. 관리 키(admin_key)로만 읽는다.
// - plan: 모든 발행 큐(공용 sns_publish_queue · 플레이앤 · 갓나온 · AI 문방구)를 한 목록으로. 최근 2일 + 앞으로 전부, 실패 포함
// - outputs: 만든 페이지·도구·서비스 목록(hq_outputs). output_save(추가·수정) / output_hide
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const str = (x: unknown, n: number) => { const t = String(x ?? "").trim().slice(0, n); return t || null; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return J({ ok: false }, 405);
  let b: any = {}; try { b = await req.json(); } catch { return J({ ok: false, error: "요청 형식 오류" }, 400); }
  const { data: k } = await sb.from("playand_config").select("value").eq("key", "admin_key").maybeSingle();
  if (!k?.value || b.key !== k.value) { await new Promise((r) => setTimeout(r, 400)); return J({ ok: false, error: "관리 키가 맞지 않아요" }, 401); }

  if (b.action === "plan") {
    const { data, error } = await sb.rpc("hq_publish_plan");
    return error ? J({ ok: false, error: "예약표를 못 불러왔어요" }, 500) : J({ ok: true, rows: data ?? [] });
  }
  if (b.action === "outputs") {
    const { data, error } = await sb.from("hq_outputs").select("id,slug,grp,title,url,descr,state,next_step,made_on,updated_at").eq("hidden", false).order("made_on", { ascending: false }).order("id", { ascending: false }).limit(300);
    return error ? J({ ok: false, error: "목록을 못 불러왔어요" }, 500) : J({ ok: true, rows: data ?? [] });
  }
  if (b.action === "output_save") {
    const url = str(b.url, 400);
    if (url && !/^(https:\/\/|#)/.test(url)) return J({ ok: false, error: "주소는 https:// 로 시작해야 해요" }, 400);
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.title !== undefined) row.title = str(b.title, 80);
    if (b.url !== undefined) row.url = url;
    if (b.descr !== undefined) row.descr = str(b.descr, 200);
    if (b.next_step !== undefined) row.next_step = str(b.next_step, 200);
    if (b.grp !== undefined) row.grp = str(b.grp, 30) ?? "기타";
    if (["open", "link", "wait", "test"].includes(b.state)) row.state = b.state;
    if (b.id) { const { error } = await sb.from("hq_outputs").update(row).eq("id", Number(b.id)); return J({ ok: !error, error: error ? "저장하지 못했어요" : undefined }); }
    if (!row.title) return J({ ok: false, error: "이름을 적어 주세요" }, 400);
    const { error } = await sb.from("hq_outputs").insert(row);
    return J({ ok: !error, error: error ? "저장하지 못했어요" : undefined });
  }
  if (b.action === "output_hide") {
    const { error } = await sb.from("hq_outputs").update({ hidden: b.hidden !== false, updated_at: new Date().toISOString() }).eq("id", Number(b.id));
    return J({ ok: !error });
  }
  return J({ ok: false, error: "모르는 요청" }, 400);
});
