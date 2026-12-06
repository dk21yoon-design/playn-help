// hq-collab (2026-12-06): 관제실 '광고 문의' 화면용. 채널 광고·협업 문의(playn_inquiries kind=collab)를 보여 주고 처리 표시.
// 문의 접수·사장님 문자 알림은 playn-community(action inquiry, kind collab)가 한다. 여기는 읽기·상태 바꾸기만.
// - {action:"list",key}: 최근 문의 150건(새 문의 먼저) + 새 문의 수.
// - {action:"set",key,id,status:"new"|"done"}: 연락 끝냄 / 되돌리기.
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  let b: any = {}; try { b = await req.json(); } catch { /* */ }
  const { data: k } = await sb.from("playand_config").select("value").eq("key", "admin_key").maybeSingle();
  if (!k?.value || b.key !== k.value) return J({ ok: false, error: "관리 키가 맞지 않아요" }, 401);
  if (b.action === "list") {
    const { data, error } = await sb.from("playn_inquiries").select("id,name,phone,org,detail,message,status,created_at")
      .eq("kind", "collab").order("created_at", { ascending: false }).limit(150);
    if (error) return J({ ok: false, error: error.message });
    const rows = data ?? [];
    return J({ ok: true, items: rows, fresh: rows.filter((r) => r.status === "new").length });
  }
  if (b.action === "set") {
    const st = b.status === "new" ? "new" : "done";
    const { data } = await sb.from("playn_inquiries").update({ status: st }).eq("id", Number(b.id) || 0).eq("kind", "collab").select("id").maybeSingle();
    return J(data ? { ok: true } : { ok: false, error: "없는 문의예요" });
  }
  return J({ ok: false, error: "모르는 action" }, 400);
});
