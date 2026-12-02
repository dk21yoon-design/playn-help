// playn-vcarousel: 영상이 섞인 인스타 캐러셀(움직이는 카드뉴스) 발행. playn-publish 는 사진 캐러셀만 올릴 수 있어 따로 둔다.
// 큐: playn_ig_queue 에 kind='carousel', image_urls=[mp4 또는 jpg/png URL…], status='ready_v', publish_at 지정.
// 한 번에 끝내지 않고 단계마다 저장한다(영상 처리 대기): 장 만들기 → 묶음 만들기 → 발행. 5분마다 크론이 부른다.
// 입력을 받지 않는다(때가 된 큐만 처리). 결과는 요약만 돌려준다.
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const G = "https://graph.instagram.com/v21.0";
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8" } });
const cfg = async (k: string) => (await sb.from("playand_config").select("value").eq("key", k).maybeSingle()).data?.value as string | undefined;
const log = (source: string, payload: unknown) => sb.from("playand_log").insert({ source, payload });
const gpost = async (path: string, p: Record<string, string>, t: string) => await (await fetch(`${G}/${path}`, { method: "POST", body: new URLSearchParams({ ...p, access_token: t }) })).json();
const gget = async (path: string, fields: string, t: string) => await (await fetch(`${G}/${path}?fields=${fields}&access_token=${t}`)).json();
const isVideo = (u: string) => /\.(mp4|mov)(\?|$)/i.test(u);
const TAGS_RE = /#[^\s#]+/g;
function capTags(caption: string, fc = "", max = 5) { // 인스타 해시태그는 캡션+첫 댓글 합쳐 5개까지
  const seen = new Set<string>(); let n = 0;
  const pass = (t: string) => t.replace(TAGS_RE, (m) => { const k = m.toLowerCase(); if (seen.has(k) || n >= max) return ""; seen.add(k); n++; return m; });
  return { caption: pass(caption).replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim(), first_comment: pass(fc).replace(/[ \t]{2,}/g, " ").trim() };
}

Deno.serve(async () => {
  const { data: rows } = await sb.from("playn_ig_queue").select("*").in("status", ["ready_v", "publishing_v"]).lte("publish_at", new Date().toISOString()).order("publish_at").limit(1);
  const it = rows?.[0]; if (!it) return J({ skip: "nothing due" });
  const t = await cfg("ig_token_playn"); if (!t) return J({ skip: "no token" });
  const meta = (it.channel_meta && typeof it.channel_meta === "object") ? it.channel_meta : {};
  const vc = meta.vc ?? {};
  const save = (patch: Record<string, unknown>) => sb.from("playn_ig_queue").update(patch).eq("id", it.id);
  try {
    const urls = (it.image_urls ?? []) as string[];
    if (urls.length < 2 || urls.length > 20) throw new Error("캐러셀은 2~20장이어야 해요: " + urls.length);
    // 1) 장 만들기
    if (!vc.kids) {
      const kids: string[] = [];
      for (const u of urls) {
        const c = await gpost("me/media", isVideo(u) ? { media_type: "VIDEO", video_url: u, is_carousel_item: "true" } : { image_url: u, is_carousel_item: "true" }, t);
        if (!c.id) throw new Error("child: " + JSON.stringify(c).slice(0, 300));
        kids.push(c.id);
      }
      await save({ status: "publishing_v", channel_meta: { ...meta, vc: { kids, at: new Date().toISOString() } }, error_note: null });
      return J({ id: it.id, step: "children", n: kids.length });
    }
    // 2) 묶음 만들기 (모든 장이 준비된 뒤)
    if (!vc.cid) {
      for (const k of vc.kids as string[]) {
        const s = await gget(k, "status_code", t);
        if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`child ${k} ${s.status_code}`);
        if (s.status_code !== "FINISHED") {
          if (Date.now() - new Date(vc.at).getTime() > 40 * 60000) throw new Error("장 처리가 40분 넘게 안 끝남");
          return J({ id: it.id, step: "waiting children" });
        }
      }
      const fx = capTags(it.caption ?? "", it.first_comment ?? "");
      const c = await gpost("me/media", { media_type: "CAROUSEL", children: (vc.kids as string[]).join(","), caption: fx.caption }, t);
      if (!c.id) throw new Error("carousel: " + JSON.stringify(c).slice(0, 300));
      await save({ caption: fx.caption, first_comment: fx.first_comment || null, channel_meta: { ...meta, vc: { ...vc, cid: c.id } } });
      return J({ id: it.id, step: "container" });
    }
    // 3) 발행
    const s = await gget(vc.cid, "status_code", t);
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`container ${s.status_code}`);
    if (s.status_code !== "FINISHED") return J({ id: it.id, step: "waiting container" });
    const pub = await gpost("me/media_publish", { creation_id: vc.cid }, t);
    if (!pub.id) throw new Error("publish: " + JSON.stringify(pub).slice(0, 300));
    const info = await gget(pub.id, "permalink", t);
    await save({ status: "published", ig_media_id: pub.id, permalink: info.permalink ?? null, published_at: new Date().toISOString() });
    if (it.first_comment) {
      const cr = await gpost(`${pub.id}/comments`, { message: it.first_comment }, t);
      if (!cr.id) await log("ig_comment_fail", { id: it.id, res: cr });
    }
    await log("ig_published", { id: it.id, permalink: info.permalink, via: "vcarousel", slides: urls.length });
    return J({ published: it.id, permalink: info.permalink });
  } catch (e) {
    const n = String(e).slice(0, 500);
    await save({ status: "failed", error_note: n });
    await log("ig_failed", { id: it.id, error: n, via: "vcarousel" });
    return J({ failed: it.id, error: n });
  }
});
