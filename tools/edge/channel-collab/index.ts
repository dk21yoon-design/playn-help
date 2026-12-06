// channel-collab v1 (2026-12-06): 채널 광고·협업 문의 접수 (LOADOUT 등). 저장 → 사장님 문자 알림. 보낸 사람에게는 화면 안내만.
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });
const CH: Record<string, string> = { loadout: "LOADOUT", "30min": "30분 인테리어", saenghwal: "생활공략집", jeojangmap: "저장맵" };
const KIND: Record<string, string> = { review: "제품 리뷰·협찬 영상", launch: "신제품 소개", ad: "브랜드 광고", affiliate: "제휴·기타" };
const monthKst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);
async function ipHash(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "0";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("collab:" + monthKst() + ":" + ip));
  return [...new Uint8Array(d)].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");
}
const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return J({ ok: false }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { return J({ ok: false, error: "내용을 읽지 못했어요" }); }
  if (s(b.hp, 50)) return J({ ok: true }); // 봇 함정 칸
  const channel = s(b.channel, 20) in CH ? s(b.channel, 20) : "loadout";
  const kind = s(b.kind, 20) in KIND ? s(b.kind, 20) : "affiliate";
  const brand = s(b.brand, 60), name = s(b.name, 30), email = s(b.email, 120).toLowerCase();
  if (brand.length < 1) return J({ ok: false, error: "브랜드·회사 이름을 적어 주세요" });
  if (name.length < 2) return J({ ok: false, error: "담당자 이름을 적어 주세요" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return J({ ok: false, error: "이메일을 확인해 주세요" });
  if (b.agree !== true) return J({ ok: false, error: "개인정보 수집·이용에 동의해 주세요" });
  const ih = await ipHash(req);
  const since = new Date(Date.now() - 86400e3).toISOString();
  const { count } = await sb.from("channel_collab_inquiries").select("id", { count: "exact", head: true }).eq("ip_hash", ih).gte("created_at", since);
  if ((count ?? 0) >= 5) return J({ ok: false, error: "오늘은 문의를 더 남길 수 없어요. 이메일로 보내 주세요" });
  const phone = s(b.phone, 20).replace(/[^\d-]/g, "") || null;
  const row = { channel, kind, brand, name, email, phone, product_url: s(b.product_url, 300) || null, timing: s(b.timing, 40) || null, budget: s(b.budget, 40) || null, message: s(b.message, 2000) || null, ip_hash: ih };
  const { data, error } = await sb.from("channel_collab_inquiries").insert(row).select("id").single();
  if (error) return J({ ok: false, error: "문의를 저장하지 못했어요. 이메일로 보내 주세요" });
  const { data: cf } = await sb.from("playand_config").select("key,value").in("key", ["macrodroid_webhook", "owner_phone"]);
  const cfg = Object.fromEntries((cf ?? []).map((r) => [r.key, r.value])) as Record<string, string>;
  if (cfg.macrodroid_webhook && cfg.owner_phone) {
    const msg = [`[${CH[channel]} 협업 문의 #${data.id}] ${KIND[kind]}`, `${brand} · ${name}`, email + (phone ? ` · ${phone}` : ""), ...(row.timing ? [`일정: ${row.timing}`] : []), ...(row.budget ? [`예산: ${row.budget}`] : []), ...(row.product_url ? [row.product_url] : []), ...(row.message ? [`📝 ${row.message.slice(0, 200)}`] : [])].join("\n");
    const u = new URL(cfg.macrodroid_webhook); u.searchParams.set("phone", cfg.owner_phone); u.searchParams.set("msg", msg);
    try { await fetch(u.toString()); } catch { /* 알림 실패해도 접수는 됨 */ }
  }
  return J({ ok: true, id: data.id });
});
