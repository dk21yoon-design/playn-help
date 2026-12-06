// playn-reviews: 스페이스클라우드·네이버·사이트 후기를 한 곳에 모으고, 손님 사진을 홍보용 라이브러리로 관리 (2026-10-12)
//  public: list (사이트 후기 벽) · write (v8 홈페이지 예약 손님 후기) · consent (퇴실 정산에서 손님이 직접 올린 사진 + 홍보 동의)
//  admin(key): sync (스클 전체 수집, cron 매일) · photos · photo_set · photo_store · naver_import · review_set
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization, apikey", "access-control-allow-methods": "POST, GET, OPTIONS" };
const J = (o: unknown, st = 200, cache = "") => new Response(JSON.stringify(o), { status: st, headers: { "content-type": "application/json; charset=utf-8", ...CORS, ...(cache ? { "cache-control": cache } : {}) } });
const SPACES: Record<string, string> = { "43667": "홍대루프탑점", "55750": "연남루프탑점", "72605": "연트럴파크점" };
const URLS: Record<string, string> = { "홍대루프탑점": "https://www.spacecloud.kr/space/43667", "연남루프탑점": "https://www.spacecloud.kr/space/55750", "연트럴파크점": "https://www.spacecloud.kr/space/72605" };
const mask = (n: string | null | undefined) => { const s = String(n ?? "").trim(); if (!s) return "손님"; return s.length <= 1 ? s + "*" : s[0] + "*".repeat(Math.min(2, s.length - 1)); };
const kst = (s: string) => new Date(s.replace(" ", "T") + "+09:00").toISOString();

async function cfg(k: string) { return (await sb.from("playand_config").select("value").eq("key", k).maybeSingle()).data?.value as string | undefined; }

async function syncSpacecloud() {
  let reviews = 0, photos = 0;
  const auto = (await cfg("ugc_auto_promo")) === "true"; // 사장님 확인 (2026-10-12): 후기 사진은 얼굴 없음·사용 확인됨 → 새 사진도 홍보 OK
  for (const [sid, branch] of Object.entries(SPACES)) {
    for (let p = 1; p < 200; p++) {
      const r = await fetch(`https://api.spacecloud.kr/reviews?page=${p}&space_id=${sid}&only_image_review=false`, { headers: { "user-agent": "Mozilla/5.0 (PlayN review sync)" } });
      if (!r.ok) break;
      const d = await r.json();
      const rows = (d.reviews ?? []).filter((x: any) => x.deleted !== "Y" && x.deleted_by_user !== "Y");
      if (rows.length) {
        await sb.from("playn_ugc_reviews").upsert(rows.map((x: any) => ({ id: "sc:" + x.id, source: "spacecloud", branch, author: mask(x.writer?.name), rating: x.rate, body: x.content, product: x.product_name, posted_at: kst(x.created_at), photo_n: (x.images ?? []).length, raw_ref: URLS[branch], synced_at: new Date().toISOString() })), { onConflict: "id", ignoreDuplicates: false });
        const ph = rows.flatMap((x: any) => (x.images ?? []).map((im: any, i: number) => ({ id: "sc:" + im.id, review_id: "sc:" + x.id, source: "spacecloud", branch, url: im.image_url, thumb: im.image_url, w: im.width, h: im.height, ord: im.sord ?? i, posted_at: kst(x.created_at), promo_ok: auto, ...(auto ? { note: "사장님 확인: 후기 사진 사용 OK (얼굴 없음)" } : {}) })));
        // 사진 행은 새로 들어온 것만 추가 (사장님이 고른 표시·태그는 유지)
        if (ph.length) await sb.from("playn_ugc_photos").upsert(ph, { onConflict: "id", ignoreDuplicates: true });
        reviews += rows.length; photos += ph.length;
      }
      if (p >= (d.page?.pages ?? 1)) break;
      await new Promise((s) => setTimeout(s, 250));
    }
  }
  return { reviews, photos };
}

// 별점 3점 이하 후기는 사이트에 안 보이게 (사장님 요청 2026-10-12)
async function hideLow() {
  const { data } = await sb.from("playn_ugc_reviews").update({ hidden: true }).lte("rating", 3).eq("hidden", false).select("id");
  const ids = (data ?? []).map((r) => r.id);
  if (ids.length) await sb.from("playn_ugc_photos").update({ hidden: true }).in("review_id", ids);
  return ids.length;
}

async function storeOne(p: any) {
  if (!p || p.stored_path) return false;
  const r = await fetch(p.url);
  if (!r.ok) return false;
  const ct = r.headers.get("content-type") ?? "image/jpeg";
  const path = `ugc/${String(p.id).replace(/[^a-z0-9]/gi, "_")}.${ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg"}`;
  const up = await sb.storage.from("playn-media").upload(path, new Uint8Array(await r.arrayBuffer()), { contentType: ct, upsert: true });
  if (up.error) return false;
  await sb.from("playn_ugc_photos").update({ stored_path: path }).eq("id", p.id);
  return true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let b: any = {};
  if (req.method === "GET") b = Object.fromEntries(new URL(req.url).searchParams);
  else { try { b = await req.json(); } catch { /* */ } }

  // ── 사이트 후기 벽 ──
  if (b.action === "list") {
    const { data: rv } = await sb.from("playn_ugc_reviews").select("id,source,branch,author,rating,body,posted_at,photo_n,featured,raw_ref").eq("hidden", false).order("featured", { ascending: false }).order("posted_at", { ascending: false }).limit(600);
    const { data: ph } = await sb.from("playn_ugc_photos").select("review_id,thumb,url,w,h,ord,picked,stored_path").eq("hidden", false).order("ord").limit(2000);
    const pub = (p: any) => p.stored_path ? `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/playn-media/${p.stored_path}` : p.thumb;
    const byR: Record<string, any[]> = {};
    for (const p of ph ?? []) (byR[p.review_id] ??= []).push({ t: pub(p), w: p.w, h: p.h, pick: p.picked });
    const branches: Record<string, any> = {};
    for (const r of rv ?? []) {
      const c = (branches[r.branch] ??= { count: 0, sum: 0, url: URLS[r.branch] ?? r.raw_ref, sources: {} as Record<string, number> });
      c.count++; c.sum += Number(r.rating ?? 5); c.sources[r.source] = (c.sources[r.source] ?? 0) + 1;
    }
    for (const c of Object.values(branches) as any[]) { c.avg = c.count ? Math.round((c.sum / c.count) * 100) / 100 : 0; delete c.sum; }
    const items = (rv ?? []).map((r) => ({ b: r.branch, s: r.source, n: r.author, r: r.rating, d: String(r.posted_at ?? "").slice(0, 10), t: r.body, f: r.featured, p: (byR[r.id] ?? []).slice(0, 6) }));
    return J({ ok: true, updated: new Date().toISOString().slice(0, 10), branches, items }, 200, "public, max-age=600");
  }

  // ── 손님이 퇴실 정산에서 직접 올린 사진 + 홍보 동의 ──
  if (b.action === "consent") {
    const { data: s } = await sb.from("playn_settle").select("id,branch,use_date,checkin,guest,phone").eq("token", String(b.k ?? "")).maybeSingle();
    if (!s || !s.checkin) return J({ ok: false, error: "링크를 확인해 주세요" }, 400);
    const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 6);
    if (!imgs.length) return J({ ok: false, error: "사진을 골라주세요" });
    if (!b.agree) return J({ ok: false, error: "홍보 사용 동의에 체크해야 올릴 수 있어요" });
    const rid = "site:" + s.id;
    await sb.from("playn_ugc_reviews").upsert({ id: rid, source: "site", branch: s.branch, author: mask(s.checkin?.depositor ?? s.guest), rating: 5, body: String(b.text ?? "").slice(0, 500) || null, posted_at: new Date().toISOString(), photo_n: imgs.length, hidden: true, promo_consent: !!b.agree });
    let n = 0;
    for (const [i, im] of imgs.entries()) {
      const m = String(im).match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
      if (!m || m[2].length > 8_000_000) continue;
      const path = `ugc/site/${s.id}-${Date.now()}-${i}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
      const up = await sb.storage.from("playn-media").upload(path, Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)), { contentType: "image/" + m[1] });
      if (up.error) continue;
      const url = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/playn-media/${path}`;
      await sb.from("playn_ugc_photos").insert({ id: `site:${s.id}:${Date.now()}:${i}`, review_id: rid, source: "site", branch: s.branch, url, thumb: url, ord: i, posted_at: new Date().toISOString(), promo_ok: !!b.agree, hidden: false, stored_path: path, note: b.agree ? "손님이 퇴실 정산에서 홍보 사용 동의" : "동의 안 함" });
      n++;
    }
    // 후기 사진 고마움 쿠폰 (2026-10-15): 예약 1건당 1번, 홈페이지 예약에서 1만원 할인
    let coupon = false;
    const phone = String(s.phone ?? "").replace(/\D/g, "");
    if (n && /^01\d{8,9}$/.test(phone)) {
      const src = "review_photo:" + s.id;
      const { data: ex } = await sb.from("playn_coupons").select("id").eq("source", src).maybeSingle();
      if (!ex) {
        const exp = new Date(Date.now() + 90 * 86400e3 + 9 * 3600e3).toISOString().slice(0, 10);
        const { error } = await sb.from("playn_coupons").insert({ phone, source: src, kind: "won", title: "후기 사진 고마워요 1만원 할인권", detail: "playn.kr 홈페이지 예약(내 N CREW → 멤버 예약하기)에서 1만원 할인", amount: 10000, status: "active", expires_at: exp });
        if (!error) {
          coupon = true;
          const hook = await cfg("macrodroid_webhook");
          if (hook) { const u = new URL(hook); u.searchParams.set("phone", phone); u.searchParams.set("msg", `[플레이앤] 사진 후기 고마워요 📸\n다음 예약 때 쓸 1만원 할인권을 넣어드렸어요 (${exp}까지).\n홈페이지에서 예약하면 자동으로 빠져요 → https://playn.kr/me/`); try { await fetch(u.toString()); } catch { /* 문자 실패해도 쿠폰은 유지 */ } }
        }
      }
    }
    return J({ ok: true, saved: n, coupon });
  }

  // ── v8 (2026-12-06): 홈페이지 예약 손님 후기 쓰기 — 네이버는 영수증·카드 결제 인증이 있어야 리뷰가 보여서 계좌이체 손님은 쓸 곳이 없었음 ──
  //  s = 퇴실 정산 토큰(playn_settle.token) 또는 t = 후기 안내 토큰(playn_followups.token). 예약 1건당 1개, 다시 쓰면 고쳐짐
  if (b.action === "write") {
    const rating = Math.round(Number(b.rating));
    const body = String(b.text ?? "").replace(/\s+\n/g, "\n").trim().slice(0, 1000);
    if (!(rating >= 1 && rating <= 5)) return J({ ok: false, error: "별점을 골라 주세요" });
    if (body.length < 10) return J({ ok: false, error: "후기를 10자 이상 적어 주세요" });
    let id = "", branch = "", name = "";
    if (b.s) {
      const { data: s } = await sb.from("playn_settle").select("id,branch,guest,checkin").eq("token", String(b.s)).maybeSingle();
      if (!s) return J({ ok: false, error: "링크를 확인해 주세요" }, 400);
      id = "site:" + s.id; branch = s.branch; name = s.checkin?.depositor ?? s.guest ?? "";
    } else if (b.t) {
      const { data: f } = await sb.from("playn_followups").select("res_id,branch").eq("token", String(b.t)).maybeSingle();
      if (!f) return J({ ok: false, error: "링크를 확인해 주세요" }, 400);
      id = "sitef:" + f.res_id; branch = f.branch;
      const m = String(f.res_id ?? "").match(/^site:(\d+)$/);
      if (m) name = (await sb.from("playn_deal_requests").select("name").eq("id", Number(m[1])).maybeSingle()).data?.name ?? "";
    } else return J({ ok: false, error: "링크를 확인해 주세요" }, 400);
    const { data: old } = await sb.from("playn_ugc_reviews").select("photo_n").eq("id", id).maybeSingle();
    const { error } = await sb.from("playn_ugc_reviews").upsert({ id, source: "site", branch, author: mask(name), rating, body, product: "홈페이지 예약", posted_at: new Date().toISOString(), photo_n: old?.photo_n ?? 0, hidden: rating <= 3, synced_at: new Date().toISOString() }, { onConflict: "id" });
    if (error) return J({ ok: false, error: "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요" });
    if (rating >= 4) await sb.from("playn_ugc_photos").update({ hidden: false }).eq("review_id", id);
    await sb.from("hq_activity").insert({ who: "손님", brand: "playn", text: `홈페이지 후기 ${branch} ★${rating} ${body.slice(0, 40)}`, link: "https://playn.kr/reviews/" });
    return J({ ok: true, shown: rating >= 4 });
  }

  // ── 관리자 ──
  const adminKey = await cfg("admin_key");
  if (!b.key || b.key !== adminKey) return J({ ok: false }, 401);

  if (b.action === "sync") {
    const sc = await syncSpacecloud();
    (sc as any).hidden_low = await hideLow();
    // 홍보 OK인데 원본이 아직 없는 사진은 우리 저장소로 복사 (한 번에 40장씩)
    const { data: miss } = await sb.from("playn_ugc_photos").select("id,url,stored_path").eq("promo_ok", true).is("stored_path", null).limit(40);
    let stored = 0; for (const p of miss ?? []) if (await storeOne(p)) stored++;
    (sc as any).stored = stored;
    await sb.from("playand_config").upsert({ key: "reviews_synced_at", value: new Date().toISOString() });
    return J({ ok: true, spacecloud: sc });
  }
  if (b.action === "photos") { // 사진 라이브러리
    let q = sb.from("playn_ugc_photos").select("id,review_id,source,branch,url,thumb,w,h,posted_at,picked,promo_ok,hidden,tags,stored_path,note").order("posted_at", { ascending: false }).limit(Math.min(1000, Number(b.limit ?? 600)));
    if (b.branch) q = q.eq("branch", b.branch);
    if (b.only === "picked") q = q.eq("picked", true);
    if (b.only === "promo") q = q.eq("promo_ok", true);
    const { data } = await q;
    const ids = [...new Set((data ?? []).map((p) => p.review_id))];
    const { data: rv } = await sb.from("playn_ugc_reviews").select("id,author,rating,body,source,promo_consent").in("id", ids.length ? ids : ["-"]);
    const R = Object.fromEntries((rv ?? []).map((r) => [r.id, r]));
    return J({ ok: true, photos: (data ?? []).map((p) => ({ ...p, review: R[p.review_id] ?? null, public_url: p.stored_path ? `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/playn-media/${p.stored_path}` : null })) });
  }
  if (b.action === "photo_set") { // picked / promo_ok / hidden / tags / note
    const patch: any = {};
    for (const k of ["picked", "promo_ok", "hidden"]) if (k in b) patch[k] = !!b[k];
    if (Array.isArray(b.tags)) patch.tags = b.tags.map(String).slice(0, 10);
    if (typeof b.note === "string") patch.note = b.note.slice(0, 200);
    await sb.from("playn_ugc_photos").update(patch).eq("id", b.id);
    // 고른 사진은 원본을 우리 저장소에 복사해 둠 (플랫폼에서 지워져도 남게)
    if (patch.picked || patch.promo_ok) {
      const { data: p } = await sb.from("playn_ugc_photos").select("id,url,stored_path,branch").eq("id", b.id).maybeSingle();
      await storeOne(p);
    }
    return J({ ok: true });
  }
  if (b.action === "store_all") { // 홍보 OK 사진 원본 저장 (n장씩 나눠서)
    const { data: miss } = await sb.from("playn_ugc_photos").select("id,url,stored_path").eq("promo_ok", true).is("stored_path", null).limit(Math.min(80, Number(b.n ?? 60)));
    let stored = 0; for (const p of miss ?? []) if (await storeOne(p)) stored++;
    const { count } = await sb.from("playn_ugc_photos").select("id", { count: "exact", head: true }).eq("promo_ok", true).is("stored_path", null);
    return J({ ok: true, stored, left: count ?? 0 });
  }
  if (b.action === "review_set") { // 후기 숨김 / 상단 고정 / 작성자 홍보 동의 받음
    const patch: any = {};
    for (const k of ["hidden", "featured", "promo_consent"]) if (k in b) patch[k] = !!b[k];
    await sb.from("playn_ugc_reviews").update(patch).eq("id", b.id);
    if ("promo_consent" in b) await sb.from("playn_ugc_photos").update({ promo_ok: !!b.promo_consent }).eq("review_id", b.id);
    return J({ ok: true });
  }
  if (b.action === "naver_import") { // 스마트스토어센터 리뷰 엑셀 → 화면에서 행으로 변환해서 보냄
    const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 2000);
    let n = 0;
    for (const x of rows) {
      const branch = ["홍대루프탑점", "연남루프탑점", "연트럴파크점"].includes(x.branch) ? x.branch : null;
      if (!branch || !x.id) continue;
      const id = "nv:" + String(x.id).slice(0, 60);
      await sb.from("playn_ugc_reviews").upsert({ id, source: "naver", branch, author: mask(x.author), rating: Math.max(1, Math.min(5, Math.round(Number(x.rating ?? 5)))), body: String(x.body ?? "").slice(0, 2000), product: x.product ?? null, posted_at: x.date ? new Date(x.date).toISOString() : null, photo_n: (x.photos ?? []).length, raw_ref: x.link ?? null, synced_at: new Date().toISOString() }, { onConflict: "id" });
      const ph = (x.photos ?? []).slice(0, 10).map((u: string, i: number) => ({ id: `${id}:${i}`, review_id: id, source: "naver", branch, url: String(u), thumb: String(u), ord: i, posted_at: x.date ? new Date(x.date).toISOString() : null }));
      if (ph.length) await sb.from("playn_ugc_photos").upsert(ph, { onConflict: "id", ignoreDuplicates: true });
      n++;
    }
    await hideLow();
    return J({ ok: true, imported: n });
  }
  return J({ ok: false, error: "unknown action" }, 400);
});
