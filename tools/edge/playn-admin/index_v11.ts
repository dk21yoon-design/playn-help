// v11 (2026-12-05): cf_token_set — HQ 조회수용 Cloudflare 읽기 토큰을 확인 후 playand_config.cf_analytics_token에 저장(서버 키 전용). 되돌리기: index_v10.ts
// v10 (2026-12-05): data_sites 조회수 실시간 — CF_ANALYTICS_TOKEN(읽기 전용)으로 Cloudflare 일별 조회수 14일을 바로 가져옴(실패하면 저장값). 되돌리기: index_v9.ts
// v9 (2026-12-05): 데이터 사이트 성과(data_sites 읽기) — playand_config.data_sites. 되돌리기: index_v8.ts
// v8 (2026-12-04): 채널 현황(channels) — rpc hq_channel_overview (구독·조회·홈페이지 유입, 하루 1번 수집). 되돌리기: index_v7.ts
// v7 (2026-12-02): AI 구독 현황(ai_subs 읽기 · ai_subs_save 저장) — playand_config.ai_subs. 되돌리기: index_v6.ts
// v6 (2026-12-02): 네이버 예약 자동 수집 금액(playand_reservations.amount)이 있으면 추정 대신 실제 금액. 되돌리기: index_v5.ts
// playn-admin: 관리자 대시보드 데이터 (2026-10-15)
// v3 (2026-11-08): HQ 캘린더용으로 지난 예약도 62일까지 (back 최대 7 → 62). 되돌리기: index_v2.ts
// v5 (2026-12-02): revenue에 채널 구분(ss: 스마트스토어 · nb: 네이버 · ext: 직접 막은 외부예약)과 정산 현황(홈페이지 입금·대기·환불, 패스 잔액, 보증금 정산) 추가. 되돌리기: index_v4.ts
// v4 (2026-11-08): revenue — 월 매출 (playn_rev_book 장부 + 장부 이후 새 예약은 요금표로 추정). 되돌리기: index_v3.ts
// - board: 다가오는 예약 한눈에 (인원·보증금·계좌·특이사항·군인 배지·연장/조기입실·쿠폰)
// - analytics: 사이트 방문자 분석 (페이지·이탈·유입·클릭·흐름)
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  let b: any; try { b = await req.json(); } catch { return J({ error: "bad json" }, 400); }
  const { data: k } = await sb.from("playand_config").select("value").eq("key", "admin_key").maybeSingle();
  if (!k?.value || b.key !== k.value) return J({ ok: false, error: "관리 키가 맞지 않아요" }, 401);
  if (b.action === "channels") {
    const { data, error } = await sb.rpc("hq_channel_overview");
    if (error) return J({ ok: false, error: error.message });
    return J(data ?? { ok: false, error: "데이터 없음" });
  }
  if (b.action === "cf_token_set") {
    const t = String(b.token ?? "").trim();
    if (!/^[A-Za-z0-9_-]{30,80}$/.test(t)) return J({ ok: false, error: "토큰 모양이 아니에요" });
    const v = await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", { headers: { authorization: `Bearer ${t}` } }).then((r) => r.json()).catch(() => null);
    if (!v?.success) return J({ ok: false, error: "Cloudflare에서 확인 안 됨" });
    await sb.from("playand_config").upsert({ key: "cf_analytics_token", value: t, updated_at: new Date().toISOString() });
    return J({ ok: true, msg: "조회수 토큰 저장됨" });
  }
  if (b.action === "data_sites") {
    const { data } = await sb.from("playand_config").select("value,updated_at").eq("key", "data_sites").maybeSingle();
    let v: any = { sites: [] }; try { v = JSON.parse(data?.value ?? "{}"); } catch { /* 빈 값 */ }
    let tok = Deno.env.get("CF_ANALYTICS_TOKEN");
    if (!tok) { const { data: t } = await sb.from("playand_config").select("value").eq("key", "cf_analytics_token").maybeSingle(); tok = t?.value || undefined; }
    if (tok) await Promise.all((v.sites ?? []).filter((x: any) => x.cf_zone).map(async (x: any) => {
      try {
        const h = { authorization: `Bearer ${tok}`, "content-type": "application/json" };
        const z = await fetch(`https://api.cloudflare.com/client/v4/zones?name=${encodeURIComponent(x.cf_zone)}`, { headers: h }).then((r) => r.json());
        const zid = z?.result?.[0]?.id; if (!zid) return;
        const until = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), since = new Date(Date.now() + 9 * 3600e3 - 13 * 864e5).toISOString().slice(0, 10);
        const q = { query: "query($z:String!,$s:Date!,$u:Date!){viewer{zones(filter:{zoneTag:$z}){httpRequests1dGroups(limit:14,filter:{date_geq:$s,date_leq:$u},orderBy:[date_ASC]){dimensions{date} sum{pageViews} uniq{uniques}}}}}", variables: { z: zid, s: since, u: until } };
        const g = await fetch("https://api.cloudflare.com/client/v4/graphql", { method: "POST", headers: h, body: JSON.stringify(q) }).then((r) => r.json());
        const rows = g?.data?.viewer?.zones?.[0]?.httpRequests1dGroups;
        if (Array.isArray(rows) && rows.length) x.traffic = { ...(x.traffic ?? {}), live: true, at: new Date().toISOString(), days: rows.map((r: any) => ({ d: r.dimensions.date, pv: r.sum.pageViews, uv: r.uniq.uniques })) };
      } catch { /* 저장값 그대로 */ }
    }));
    return J({ ok: true, ...v, updated_at: data?.updated_at ?? null });
  }
  if (b.action === "ai_subs") {
    const { data } = await sb.from("playand_config").select("value,updated_at").eq("key", "ai_subs").maybeSingle();
    let v: any = { items: [] }; try { v = JSON.parse(data?.value ?? "{}"); } catch { /* 빈 값 */ }
    return J({ ok: true, ...v, updated_at: data?.updated_at ?? null });
  }
  if (b.action === "ai_subs_save") {
    const items = Array.isArray(b.items) ? b.items.slice(0, 40) : null;
    if (!items) return J({ ok: false, error: "items 필요" });
    const clean = items.map((x: any) => Object.fromEntries(Object.entries(x ?? {}).filter(([k]) => ["id", "name", "plan", "price", "cycle", "renew", "reset", "usage", "status", "note", "url", "checked"].includes(k)).map(([k, v]) => [k, String(v ?? "").slice(0, 400)])));
    const { data: old } = await sb.from("playand_config").select("value").eq("key", "ai_subs").maybeSingle();
    let v: any = {}; try { v = JSON.parse(old?.value ?? "{}"); } catch { /* */ }
    await sb.from("playand_config").upsert({ key: "ai_subs", value: JSON.stringify({ ...v, items: clean }), updated_at: new Date().toISOString() });
    return J({ ok: true, n: clean.length });
  }
  if (b.action === "board") {
    const back = Math.min(62, Math.max(0, Number(b.back ?? 1))), fwd = Math.min(60, Math.max(1, Number(b.fwd ?? 14)));
    const { data: rows, error } = await sb.rpc("playn_admin_board", { back_days: back, fwd_days: fwd });
    if (error) return J({ ok: false, error: error.message });
    // 캘린더(스페이스클라우드 iCal)에만 있고 예약 원장에 아직 안 들어온 예약도 같이 보여줌
    const today = new Date(Date.now() + 9 * 3600e3 - back * 86400e3).toISOString().slice(0, 10);
    const until = new Date(Date.now() + 9 * 3600e3 + (fwd + 1) * 86400e3).toISOString().slice(0, 10);
    const { data: ev } = await sb.from("playand_ical_events").select("branch,start_at,end_at,summary").gte("start_at", today).lt("start_at", until).order("start_at");
    const have = new Set((rows ?? []).map((r: any) => `${r.branch}|${r.date}|${r.start_h}`));
    const seen = new Set<string>(); const extra: any[] = [];
    for (const e of ev ?? []) {
      const s = String(e.summary ?? "");
      if (/^스클|플레이앤|확정$|연장|연박|조기입실/.test(s)) continue; // 우리가 막아둔 블록
      const d = String(e.start_at).slice(0, 10), h = +String(e.start_at).slice(11, 13), key = `${e.branch}|${d}|${h}`;
      if (have.has(key) || seen.has(key)) continue; seen.add(key);
      extra.push({ id: "ical:" + key, branch: e.branch, date: d, start_h: h, end_at: e.end_at, guest: s, source: "스페이스클라우드 캘린더", status: "confirmed", calendar_only: true });
    }
    return J({ ok: true, items: [...(rows ?? []), ...extra].sort((a: any, z: any) => (a.date + String(a.start_h).padStart(2, "0")).localeCompare(z.date + String(z.start_h).padStart(2, "0"))) });
  }
  if (b.action === "revenue") {
    const y = Math.min(2100, Math.max(2020, Number(b.year ?? new Date().getFullYear())));
    const from = `${y - 1}-01-01`, to = `${y}-12-31`;
    const rows: any[] = [];
    for (let off = 0; ; off += 1000) {
      const { data, error } = await sb.from("playn_rev_book").select("id,src,branch,use_date,pkg,amount,est,name,status").gte("use_date", from).lte("use_date", to).order("use_date").range(off, off + 999);
      if (error) return J({ ok: false, error: error.message });
      rows.push(...(data ?? [])); if (!data || data.length < 1000) break;
    }
    const have = new Set(rows.map((r) => r.id));
    const { data: cfgRows } = await sb.from("playand_config").select("key,value").in("key", ["prices", "holidays", "force_c"]);
    const C = Object.fromEntries((cfgRows ?? []).map((r: any) => [r.key, r.value]));
    const prices = JSON.parse(C.prices ?? "{}"), hol = new Set<string>(JSON.parse(C.holidays ?? "[]")), forceC: string[] = JSON.parse(C.force_c ?? "[]");
    const add = (d: string, n: number) => { const x = new Date(d + "T00:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
    const off = (d: string) => hol.has(d) || [0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay());
    const grade = (d: string) => forceC.includes(d.slice(5)) ? "C" : (!off(d) && !off(add(d, 1)) ? "A" : !off(d) ? "B" : off(add(d, 1)) ? "C" : "D");
    // 장부(스클 동기화) 이후 들어온 예약: 예약 원장에서 가져와 요금표로 추정, 홈페이지 예약은 실제 신청 금액
    const { data: led } = await sb.from("playand_reservations").select("id,branch,pkg,use_date,status,title,amount").gte("use_date", from).lte("use_date", to);
    const { data: deals } = await sb.from("playn_deal_requests").select("id,deal_price,status").in("status", ["confirmed"]);
    const dealP = Object.fromEntries((deals ?? []).map((x: any) => [String(x.id), Number(x.deal_price)]));
    for (const r of led ?? []) {
      if (["cancelled", "canceled"].includes(String(r.status))) continue;
      const id = String(r.id); const key = /^\d+$/.test(id) ? "sc:" + id : id;
      if (have.has(key) || id.startsWith("site:cash")) continue;
      if (rows.some((x) => x.branch === r.branch && x.use_date === r.use_date && x.pkg === r.pkg)) continue; // 같은 칸이 장부에 이미 있음
      const pk = ["day", "night", "full"].includes(r.pkg) ? r.pkg : "full";
      const site = id.startsWith("site:") ? dealP[id.slice(5)] : null;
      const real = site ?? (Number(r.amount) > 0 ? Number(r.amount) : null);
      const amt = real ?? prices?.[r.branch]?.[pk]?.[grade(String(r.use_date))] ?? 0;
      rows.push({ id: key, src: /^\d+$/.test(id) ? "sc" : id.startsWith("site:") ? "home" : id.startsWith("ss:") ? "ss" : id.startsWith("ext:") ? "ext" : "naver", branch: r.branch, use_date: r.use_date, pkg: pk, amount: amt, est: real == null, name: r.title ?? "", status: "new" });
    }
    const { data: last } = await sb.from("playn_rev_book").select("updated_at").order("updated_at", { ascending: false }).limit(1);
    // v5 정산 현황 (이번 달 이용일 기준 + 지금 남은 일)
    const kt = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), m0 = kt.slice(0, 7) + "-01";
    const mEnd = new Date(Date.UTC(+kt.slice(0, 4), +kt.slice(5, 7), 0)).toISOString().slice(0, 10);
    const [hm, rf, pled, st, po] = await Promise.all([
      sb.from("playn_deal_requests").select("deal_price,pay_status,pay_pass,status").eq("status", "confirmed").gte("use_date", m0).lte("use_date", mEnd),
      sb.from("playn_deal_requests").select("id,name,refund_amount,refund_info,use_date").eq("cancelled_by", "guest").gt("refund_amount", 0).is("refund_done_at", null),
      sb.from("playn_pass_ledger").select("delta,note,created_at"),
      sb.from("playn_settle").select("status").gte("use_date", m0).lte("use_date", mEnd),
      sb.from("playn_pass_orders").select("pay,status,paid_at"),
    ]);
    const sumBy = (a: any[], f: (x: any) => boolean, v: (x: any) => number) => a.filter(f).reduce((x, r) => x + v(r), 0);
    const H = hm.data ?? [], L = pled.data ?? [], O = po.data ?? [];
    const stc: Record<string, number> = {}; for (const x of st.data ?? []) stc[x.status ?? "?"] = (stc[x.status ?? "?"] ?? 0) + 1;
    const settle = {
      month: kt.slice(0, 7),
      home: { paid: sumBy(H, (r) => r.pay_status === "paid" && !r.pay_pass, (r) => Number(r.deal_price)), pass: sumBy(H, (r) => r.pay_pass, (r) => Number(r.deal_price)), waiting: sumBy(H, (r) => ["waiting", "owner_check"].includes(r.pay_status), (r) => Number(r.deal_price)), free: H.filter((r) => Number(r.deal_price) === 0).length },
      refunds: (rf.data ?? []).map((r) => ({ id: r.id, name: r.name, amount: r.refund_amount, use_date: r.use_date, account: r.refund_info?.account ?? null })),
      pass: { balance: L.reduce((a, x) => a + Number(x.delta), 0), charged_month: sumBy(O, (o) => o.status === "paid" && String(o.paid_at ?? "").slice(0, 7) === kt.slice(0, 7), (o) => Number(o.pay)), waiting: O.filter((o) => o.status === "waiting").length },
      deposit: stc,
    };
    return J({ ok: true, year: y, rows, settle, synced_at: last?.[0]?.updated_at ?? null });
  }
  if (b.action === "analytics") {
    const days = Math.min(90, Math.max(1, Number(b.days ?? 7)));
    const { data, error } = await sb.rpc("playn_analytics", { days });
    return J(error ? { ok: false, error: error.message } : { ok: true, ...(data as any) });
  }
  return J({ error: "unknown action" }, 400);
});
