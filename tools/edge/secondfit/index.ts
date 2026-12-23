// secondfit: 세컨핏 매물 도구(playn.kr/secondfit). 관리 키(admin_key) 또는 작업 티켓(hq_issue_ticket)으로만.
// 사진은 비공개 버킷 secondfit + 서명 주소. AI 컷(kind ai)은 작업 티켓으로만 넣는다.
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });
let keyCache: { at: number; v: string } | null = null;
async function adminKey() {
  if (keyCache && Date.now() - keyCache.at < 60e3) return keyCache.v;
  const { data } = await sb.from("playand_config").select("value").eq("key", "admin_key").maybeSingle();
  keyCache = { at: Date.now(), v: data?.value ?? "" }; return keyCache.v;
}
const S = (v: unknown, n: number) => String(v ?? "").slice(0, n);
const SITES = ["bunjang", "joongna", "daangn"];
async function sign(items: any[]) {
  const paths = [...new Set(items.flatMap((i) => (i.photos ?? []).map((p: any) => p.path)).filter(Boolean))];
  if (!paths.length) return items;
  const { data } = await sb.storage.from("secondfit").createSignedUrls(paths, 3600);
  const m = new Map((data ?? []).map((d: any) => [d.path, d.signedUrl]));
  for (const i of items) i.photos = (i.photos ?? []).map((p: any) => ({ ...p, url: m.get(p.path) ?? null }));
  return items;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const b: any = await req.json().catch(() => ({}));
  let worker = false;
  if (b.ticket && /^[0-9a-f-]{36}$/i.test(String(b.ticket))) {
    const { data } = await sb.rpc("hq_use_ticket", { p_token: b.ticket });
    worker = data === true;
  }
  if (!worker) {
    const k = await adminKey();
    if (!k || b.key !== k) return J({ ok: false, error: "관리 키가 맞지 않아요" }, 401);
  }
  const action = b.action ?? "list";
  const id = Number(b.id);
  if (action === "list") {
    const { data, error } = await sb.from("sf_items").select("*").order("updated_at", { ascending: false }).limit(200);
    return J({ ok: !error, items: await sign(data ?? []), error: error?.message });
  }
  if (action === "create") {
    const { data, error } = await sb.from("sf_items").insert({ title: S(b.title, 120) || null, product_code: S(b.product_code, 80) || null, seller_note: S(b.seller_note, 1000) || null, status: "new" }).select("id").single();
    if (error) return J({ ok: false, error: error.message });
    const code = "SF-" + String(data.id).padStart(3, "0");
    await sb.from("sf_items").update({ code }).eq("id", data.id);
    return J({ ok: true, id: data.id, code });
  }
  if (!Number.isFinite(id)) return J({ ok: false, error: "매물 번호가 없어요" }, 400);
  const { data: cur } = await sb.from("sf_items").select("*").eq("id", id).maybeSingle();
  if (!cur) return J({ ok: false, error: "없는 매물이에요" }, 404);
  const now = new Date().toISOString();
  const kindOf = (v: unknown) => (v === "ai" && worker ? "ai" : v === "defect" ? "defect" : "real");
  if (action === "upload_url") {
    const ext = (S(b.name, 120).match(/\.(jpe?g|png|webp)$/i)?.[1] ?? "jpg").toLowerCase();
    const pre = kindOf(b.kind) === "ai" ? "ai" : "real";
    const path = `${id}/${pre}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { data, error } = await sb.storage.from("secondfit").createSignedUploadUrl(path);
    return J({ ok: !error, path, signedUrl: data?.signedUrl, token: data?.token, error: error?.message });
  }
  if (action === "add_photo") {
    const path = S(b.path, 200);
    if (!path.startsWith(id + "/")) return J({ ok: false, error: "경로가 맞지 않아요" }, 400);
    const kind = path.startsWith(id + "/ai_") ? (worker ? "ai" : null) : kindOf(b.kind) === "ai" ? null : kindOf(b.kind);
    if (!kind) return J({ ok: false, error: "넣을 수 없는 사진이에요" }, 400);
    const photos = [...(cur.photos ?? []), { path, kind, label: S(b.label, 60) || null }];
    const { error } = await sb.from("sf_items").update({ photos, updated_at: now }).eq("id", id);
    return J({ ok: !error, error: error?.message });
  }
  if (action === "remove_photo") {
    const path = S(b.path, 200);
    const hit = (cur.photos ?? []).find((p: any) => p.path === path && (worker || p.kind !== "ai"));
    if (!hit) return J({ ok: false, error: "지울 수 없는 사진이에요" });
    await sb.storage.from("secondfit").remove([path]);
    const { error } = await sb.from("sf_items").update({ photos: cur.photos.filter((p: any) => p.path !== path), updated_at: now }).eq("id", id);
    return J({ ok: !error, error: error?.message });
  }
  if (action === "update") {
    const u: any = { updated_at: now };
    if ("title" in b) u.title = S(b.title, 120) || null;
    if ("product_code" in b) u.product_code = S(b.product_code, 80) || null;
    if ("seller_note" in b) u.seller_note = S(b.seller_note, 1000) || null;
    if ("grade" in b) u.grade = ["S", "A", "B", "C", "D"].includes(b.grade) ? b.grade : null;
    if ("grade_checks" in b && b.grade_checks && typeof b.grade_checks === "object") u.grade_checks = b.grade_checks;
    if ("price" in b) { const p = Math.round(Number(b.price)); u.price = Number.isFinite(p) && p > 0 && p < 1e9 ? p : null; }
    if ("cost" in b) { const c = Math.round(Number(b.cost)); u.cost = Number.isFinite(c) && c > 0 && c < 1e9 ? c : null; } // 매입 원가: 판매자 도구에서만
    if ("listing" in b && b.listing && typeof b.listing === "object") {
      const l: any = { ...(cur.listing ?? {}) };
      for (const s of SITES) if (b.listing[s]) l[s] = { title: S(b.listing[s].title, 100), body: S(b.listing[s].body, 4000) };
      u.listing = l;
    }
    const { error } = await sb.from("sf_items").update(u).eq("id", id);
    return J({ ok: !error, error: error?.message });
  }
  if (action === "request_identify") { // Claude가 사진을 보고 제품 확인·시세·판매글을 채움
    if (!(cur.photos ?? []).some((p: any) => p.kind !== "ai")) return J({ ok: false, error: "사진을 먼저 올려 주세요" });
    const { error } = await sb.from("sf_items").update({ status: "identify_wait", updated_at: now }).eq("id", id);
    if (!error) await sb.from("hq_activity").insert({ who: "사장님", brand: "system", text: `세컨핏 ${cur.code} 제품 확인 요청`, dedupe_key: `sf:idreq:${id}:${now.slice(0, 13)}` });
    return J({ ok: !error, error: error?.message });
  }
  if (action === "request_post") { // 번개장터·중고나라 등록 요청. 가격·등급이 정해져 있어야 함
    const site = S(b.site, 20);
    if (!["bunjang", "joongna"].includes(site)) return J({ ok: false, error: "번개장터·중고나라만 요청할 수 있어요" }, 400);
    if (!cur.price || !cur.grade) return J({ ok: false, error: "등급과 판매가를 먼저 정해 주세요" });
    if (!cur.listing?.[site]?.body) return J({ ok: false, error: "판매글이 아직 없어요" });
    const pr = { ...(cur.post_requests ?? {}) };
    if (pr[site]?.done_at) return J({ ok: false, error: "이미 올라간 매물이에요" });
    pr[site] = { requested_at: now, price: cur.price };
    const { error } = await sb.from("sf_items").update({ post_requests: pr, updated_at: now }).eq("id", id);
    if (!error) await sb.from("hq_activity").insert({ who: "사장님", brand: "system", text: `세컨핏 ${cur.code} ${site} 등록 요청 (${cur.price.toLocaleString("ko-KR")}원)`, dedupe_key: `sf:post:${id}:${site}` });
    return J({ ok: !error, error: error?.message });
  }
  if (action === "cancel_post") {
    const site = S(b.site, 20); const pr = { ...(cur.post_requests ?? {}) };
    if (pr[site]?.done_at) return J({ ok: false, error: "이미 올라갔어요. 사이트에서 직접 내려야 해요" });
    delete pr[site];
    const { error } = await sb.from("sf_items").update({ post_requests: pr, updated_at: now }).eq("id", id);
    return J({ ok: !error, error: error?.message });
  }
  return J({ ok: false, error: "모르는 요청" }, 400);
});

