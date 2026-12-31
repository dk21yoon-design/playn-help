// stay-clean v3 (2026-12-31): 사장님 관리페이지(/stay/admin/)용 owner_board·booking_update·guest_send·secrets_update 추가, 예약 등록에 손님 이름·번호·금액. 되돌리기: @477c831
// stay-clean v2 (2026-12-21): 플레이앤 스테이(삼삼엠투) 청소 체크리스트 + 삼삼엠투 메일 자동 등록
// - ingest: 지메일 앱스 스크립트(stay_ingest_key)가 삼삼엠투 계약 메일을 보내면 예약 등록 → 청소 일정 문자 + 손님 안내 문자(국내 번호) + 사장님 알림
// v1 (2026-11-27):
// - board: 예약 일정·지난 보고·입실 정보(도어락·컴퓨터 비밀번호). 청소 링크 열쇠(stay_clean_key) 또는 사장님 열쇠(admin_key)
// - photo: 사진 1장 업로드(비공개 저장소 playn-private/stay-clean/) → 경로 반환
// - report: 체크리스트 보고 저장 → 사장님께 문자, 부족한 소모품은 관제실 할 일로
// - booking_add / booking_cancel: 사장님만. 등록하면 청소 연락처로 일정 문자
// - remind: 사장님 열쇠(cron). 내일 퇴실이 있으면 청소 연락처로 알림 문자
// 키·번호는 전부 playand_config / stay_guest_secrets 에서 읽는다(코드에 없음)
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const WD = "일월화수목금토";
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const addDays = (ymd: string, n: number) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const md = (d: string) => { const x = new Date(d + "T00:00:00Z"); return `${x.getUTCMonth() + 1}월 ${x.getUTCDate()}일(${WD[x.getUTCDay()]})`; };
const isYmd = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const SUPPLIES = ["샴푸", "린스", "바디워시", "세탁세제", "주방세제"];
const PHOTO_KINDS = ["before", "after"];
const LINK = (k: string) => `https://playn.kr/stay/clean/#k=${k}`;

async function cfg() {
  const { data } = await sb.from("playand_config").select("key,value").in("key", ["stay_clean_key", "admin_key", "owner_phone", "stay_cleaner_phone", "macrodroid_webhook", "stay_ingest_key"]);
  const o: Record<string, string> = {};
  for (const r of data ?? []) o[r.key] = String(r.value ?? "");
  return o;
}
async function sms(c: Record<string, string>, to: string, msg: string) {
  if (!c.macrodroid_webhook || !to) return false;
  const u = new URL(c.macrodroid_webhook);
  u.searchParams.set("phone", String(to).replace(/\D/g, "")); u.searchParams.set("msg", msg);
  try { return (await fetch(u.toString())).ok; } catch { return false; }
}
const isKrMobile = (p: string) => /^01[016789]\d{7,8}$/.test(p);
const guestLink = async (en = false) => {
  const { data } = await sb.from("stay_guest_secrets").select("access_key").eq("id", "stay1").maybeSingle();
  return data?.access_key ? `https://playn.kr/stay/${en ? "en/" : ""}#k=${data.access_key}` : `https://playn.kr/stay/${en ? "en/" : ""}`;
};
const guestMsg = (name: string, b: { in_date: string; out_date: string }, link: string) =>
  `[플레이앤 스테이] ${name ? name + "님, " : ""}예약해 주셔서 고맙습니다.\n${md(b.in_date)} 오후 2시 입실, ${md(b.out_date)} 오전 10시 퇴실이에요.\n도어락 번호·컴퓨터 비밀번호·와이파이와 이용 방법은 아래 링크에 모아 두었어요.\n${link}\n궁금한 점은 삼삼엠투 채팅으로 편하게 물어보세요.`;
// 삼삼엠투 메일 본문에서 계약 정보 뽑기
function parse33(text: string) {
  const t = String(text ?? "").replace(/\s+/g, " ");
  const g = (re: RegExp) => (t.match(re)?.[1] ?? "").trim();
  const ymd = (label: string) => { const m = t.match(new RegExp(label + "\\s*:\\s*(\\d{4})년\\s*(\\d{1,2})월\\s*(\\d{1,2})일")); return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : ""; };
  return {
    name: g(/계약자\s*:\s*(.+?)\s*ㆍ/).slice(0, 60),
    phone: g(/연락처\s*:\s*([\d\-\s+]{8,20})/).replace(/\D/g, ""),
    in_date: ymd("입주일"), out_date: ymd("퇴실일"),
    amount: Number(g(/이용금액\s*:\s*([\d,]+)\s*원/).replace(/,/g, "")) || null,
  };
}
// 관리페이지에서 넣는 손님 정보 (보낸 칸만 바꾼다)
function guestFields(b: any) {
  const o: Record<string, unknown> = {};
  if (b.guest_name !== undefined) o.guest_name = String(b.guest_name ?? "").trim().slice(0, 60) || null;
  if (b.guest_phone !== undefined) o.guest_phone = String(b.guest_phone ?? "").replace(/\D/g, "").slice(0, 20) || null;
  if (b.amount !== undefined) { const n = Number(String(b.amount ?? "").replace(/[^\d]/g, "")); o.amount = n > 0 && n < 1e9 ? n : null; }
  return o;
}
// 퇴실일과 다음 입실일이 같은 날인 건 겹침이 아니다
async function overlap(a: string, z: string, except = 0) {
  const { data } = await sb.from("stay_bookings").select("id,in_date,out_date").neq("status", "cancelled").neq("id", except).lt("in_date", z).gt("out_date", a).limit(1);
  return data?.[0] ?? null;
}
const guestMsgEn = (name: string, b: { in_date: string; out_date: string }, link: string) =>
  `Hi${name ? " " + name : ""}, thank you for booking Play N Stay.\nCheck-in: ${b.in_date} from 2 PM / Check-out: ${b.out_date} by 10 AM.\nDoor code, PC password, Wi-Fi and house guide are here:\n${link}\nIf you have any questions, please message us in the 33m2 chat.`;
const sign = async (p: string) => (await sb.storage.from("playn-private").createSignedUrl(p, 7 * 86400)).data?.signedUrl ?? null;
const scheduleMsg = (b: { in_date: string; out_date: string }, k: string) =>
  `[플레이앤 스테이]\n${md(b.in_date)}부터 ${md(b.out_date)}까지 예약 들어왔습니다.\n${md(b.out_date)} 오전 10시 체크아웃입니다.\n확인 부탁드립니다.\n청소 체크리스트: ${LINK(k)}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return J({ ok: false }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { return J({ ok: false }, 400); }
  const c = await cfg();
  const k = String(b.k ?? "");
  if (String(b.action ?? "") === "ingest") {
    if (!c.stay_ingest_key || k !== c.stay_ingest_key) { await new Promise((r) => setTimeout(r, 400)); return J({ ok: false }, 403); }
    const ref = "gmail:" + String(b.id ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
    if (ref === "gmail:") return J({ ok: false, error: "no id" }, 400);
    const subject = String(b.subject ?? ""), info = parse33(String(b.body ?? ""));
    const owner = (m: string) => sms(c, c.owner_phone, m);
    // 이미 처리한 메일
    const { data: seen } = await sb.from("stay_bookings").select("id").eq("ext_ref", ref).maybeSingle();
    if (seen) return J({ ok: true, skipped: "seen", id: seen.id });
    if (/취소/.test(subject)) {
      let q = sb.from("stay_bookings").select("id,in_date,out_date,notified_at").neq("status", "cancelled");
      q = isYmd(info.in_date) && isYmd(info.out_date) ? q.eq("in_date", info.in_date).eq("out_date", info.out_date) : info.name ? q.eq("guest_name", info.name) : q.eq("id", -1);
      const { data: rows } = await q;
      if (!rows?.length) { await owner(`[스테이 메일 확인 필요] ${subject.slice(0, 60)}\n예약을 못 찾았어요. 삼삼엠투 앱에서 확인해 주세요.`); return J({ ok: true, unmatched: true }); }
      for (const row of rows) {
        await sb.from("stay_bookings").update({ status: "cancelled" }).eq("id", row.id);
        if (row.notified_at && c.stay_cleaner_phone) await sms(c, c.stay_cleaner_phone, `[플레이앤 스테이]\n${md(row.in_date)}부터 ${md(row.out_date)}까지 예약이 취소됐습니다.\n${md(row.out_date)} 청소는 없습니다.`);
        await owner(`[스테이 예약 취소] ${md(row.in_date)}~${md(row.out_date)}\n청소 일정 취소 문자를 보냈어요.`);
      }
      return J({ ok: true, cancelled: rows.length });
    }
    if (!/계약이 완료/.test(subject) || !isYmd(info.in_date) || !isYmd(info.out_date) || info.out_date <= info.in_date) {
      if (/삼삼엠투/.test(subject)) await owner(`[스테이 메일 확인 필요] ${subject.slice(0, 60)}\n자동으로 못 읽었어요. 삼삼엠투 앱에서 확인해 주세요.`);
      return J({ ok: true, skipped: "not a contract" });
    }
    // 사장님이 손으로 먼저 넣은 같은 날짜 예약이 있으면 그 줄에 붙인다
    const { data: same } = await sb.from("stay_bookings").select("id,notified_at,guest_notified_at").eq("in_date", info.in_date).eq("out_date", info.out_date).neq("status", "cancelled").is("ext_ref", null).maybeSingle();
    const fields = { in_date: info.in_date, out_date: info.out_date, status: "confirmed", ext_ref: ref, guest_name: info.name || null, guest_phone: info.phone || null, amount: info.amount, memo: `삼삼엠투 자동 등록${info.name ? " (" + info.name + " 님)" : ""}` };
    const { data: row, error } = same
      ? await sb.from("stay_bookings").update(fields).eq("id", same.id).select("id,in_date,out_date,notified_at,guest_notified_at").single()
      : await sb.from("stay_bookings").insert(fields).select("id,in_date,out_date,notified_at,guest_notified_at").single();
    if (error || !row) return J({ ok: false, error: "save failed" }, 500);
    const done: string[] = [];
    if (!row.notified_at && c.stay_cleaner_phone && c.stay_clean_key && await sms(c, c.stay_cleaner_phone, scheduleMsg(row, c.stay_clean_key))) {
      await sb.from("stay_bookings").update({ notified_at: new Date().toISOString() }).eq("id", row.id); done.push("청소 일정 문자 ✔");
    }
    const kr = isKrMobile(info.phone);
    if (!row.guest_notified_at && kr && await sms(c, info.phone, guestMsg(info.name, row, await guestLink()))) {
      await sb.from("stay_bookings").update({ guest_notified_at: new Date().toISOString() }).eq("id", row.id); done.push("손님 안내 문자 ✔");
    }
    const lines = [`[스테이 새 예약] ${info.name || "손님"} · ${md(row.in_date)}~${md(row.out_date)}${info.amount ? " · " + info.amount.toLocaleString("ko-KR") + "원" : ""}`, done.join(" · ") || "문자 못 보냄, 확인 필요"];
    if (!kr) lines.push(`해외 번호라 손님 문자는 안 보냈어요. 삼삼엠투 채팅에 영어 안내를 보내 주세요:\n${await guestLink(true)}`);
    await owner(lines.join("\n"));
    return J({ ok: true, id: row.id, sent: done });
  }
  const isOwner = !!c.admin_key && k === c.admin_key;
  const isCleaner = isOwner || (!!c.stay_clean_key && k === c.stay_clean_key);
  if (!isCleaner) { await new Promise((r) => setTimeout(r, 400)); return J({ ok: false, error: "링크를 다시 확인해 주세요" }, 403); }
  const today = kstToday();
  const action = String(b.action ?? "board");

  if (action === "board") {
    const [{ data: bk }, { data: reps }, { data: sec }, { data: lastTowel }] = await Promise.all([
      sb.from("stay_bookings").select("id,in_date,out_date,status,memo").neq("status", "cancelled").gte("out_date", addDays(today, -7)).order("out_date"),
      sb.from("stay_clean_reports").select("id,booking_id,out_date,created_at,towel_count,pc_state,supplies,damage_memo,shortage_memo,memo,checks,photos").gte("out_date", addDays(today, -30)).order("id", { ascending: false }),
      sb.from("stay_guest_secrets").select("door,pc_password").eq("id", "stay1").maybeSingle(),
      sb.from("stay_clean_reports").select("towel_count,out_date").not("towel_count", "is", null).order("id", { ascending: false }).limit(1),
    ]);
    const reports = [];
    for (const r of reps ?? []) {
      const it: any = { id: r.id, booking_id: r.booking_id, out_date: r.out_date, at: r.created_at, towel_count: r.towel_count, pc_state: r.pc_state, supplies: r.supplies, damage_memo: r.damage_memo, shortage_memo: r.shortage_memo, memo: r.memo };
      if (isOwner) {
        it.checks = r.checks;
        const ph: Record<string, string[]> = {};
        for (const [kind, arr] of Object.entries(r.photos ?? {})) ph[kind] = (await Promise.all((arr as string[]).slice(0, 20).map(sign))).filter(Boolean) as string[];
        it.photos = ph;
      } else it.photo_count = Object.values(r.photos ?? {}).reduce((n: number, a: any) => n + (a?.length ?? 0), 0);
      reports.push(it);
    }
    return J({ ok: true, owner: isOwner, today, bookings: bk ?? [], reports, door: sec?.door ?? null, pc: sec?.pc_password ?? null, last_towel: lastTowel?.[0] ?? null, supplies: SUPPLIES });
  }

  if (action === "photo") {
    const kind = PHOTO_KINDS.includes(b.kind) ? b.kind : "before";
    const date = isYmd(b.out_date) ? b.out_date : today;
    const mm = String(b.data ?? "").match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
    if (!mm || mm[2].length > 6_000_000) return J({ ok: false, error: "사진을 다시 골라 주세요" }, 400);
    const path = `stay-clean/${date}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${mm[1] === "jpeg" ? "jpg" : mm[1]}`;
    const up = await sb.storage.from("playn-private").upload(path, Uint8Array.from(atob(mm[2]), (ch) => ch.charCodeAt(0)), { contentType: "image/" + mm[1] });
    if (up.error) return J({ ok: false, error: "사진을 올리지 못했어요. 다시 눌러 주세요" }, 500);
    return J({ ok: true, path });
  }

  if (action === "report") {
    const date = isYmd(b.out_date) ? b.out_date : today;
    const photos: Record<string, string[]> = {};
    for (const kind of PHOTO_KINDS) {
      const arr = Array.isArray(b.photos?.[kind]) ? b.photos[kind] : [];
      photos[kind] = arr.filter((p: unknown) => typeof p === "string" && p.startsWith(`stay-clean/`) && !p.includes("..")).slice(0, 40);
    }
    if (!photos.before.length) return J({ ok: false, error: "청소 전 사진을 먼저 올려 주세요" }, 400);
    const supplies: Record<string, string> = {};
    for (const s of SUPPLIES) if (b.supplies?.[s] === "ok" || b.supplies?.[s] === "low") supplies[s] = b.supplies[s];
    const checks: Record<string, boolean> = {};
    for (const [key, v] of Object.entries(b.checks ?? {})) if (/^[a-z0-9_]{1,30}$/.test(key)) checks[key] = !!v;
    const towel = Number.isFinite(Number(b.towel_count)) && String(b.towel_count) !== "" ? Math.max(0, Math.min(200, Math.round(Number(b.towel_count)))) : null;
    const pc_state = ["on", "off"].includes(b.pc_state) ? b.pc_state : null;
    const t = (x: unknown) => (x ? String(x).slice(0, 800) : null);
    const booking_id = Number.isInteger(b.booking_id) ? b.booking_id : null;
    const row = { booking_id, out_date: date, photos, checks, pc_state, towel_count: towel, supplies, damage_memo: t(b.damage_memo), shortage_memo: t(b.shortage_memo), memo: t(b.memo) };
    const { data: saved, error } = await sb.from("stay_clean_reports").insert(row).select("id,created_at").single();
    if (error) return J({ ok: false, error: "저장하지 못했어요. 다시 눌러 주세요" }, 500);
    const low = SUPPLIES.filter((s) => supplies[s] === "low");
    const lines = [`[스테이 청소 완료] ${md(date)}`, `사진: 청소 전 ${photos.before.length}장 · 청소 후 ${photos.after.length}장`];
    if (towel !== null) lines.push(`수건 총 ${towel}개`);
    if (pc_state) lines.push(`도착 때 컴퓨터: ${pc_state === "on" ? "켜져 있음" : "꺼져 있음"}`);
    if (low.length) lines.push(`부족: ${low.join(", ")}`);
    if (row.damage_memo) lines.push(`파손: ${row.damage_memo.slice(0, 100)}`);
    if (row.shortage_memo) lines.push(`비품: ${row.shortage_memo.slice(0, 100)}`);
    if (row.memo) lines.push(`메모: ${row.memo.slice(0, 100)}`);
    if (c.admin_key) lines.push(`보기: https://playn.kr/stay/admin/#k=${c.admin_key}`);
    await sms(c, c.owner_phone, lines.join("\n"));
    for (const it of low) await sb.from("hq_todos").upsert({ brand: "playn", text: `🛒 스테이 ${it} 채우기 (청소 체크 ${md(today)})`, dedupe_key: `stay-stock:${it}:${today}` }, { onConflict: "dedupe_key", ignoreDuplicates: true });
    if (row.damage_memo || row.shortage_memo) await sb.from("hq_todos").upsert({ brand: "playn", text: `🧹 스테이 청소 메모 확인: ${(row.damage_memo || row.shortage_memo || "").slice(0, 60)}`, dedupe_key: `stay-memo:${saved!.id}` }, { onConflict: "dedupe_key", ignoreDuplicates: true });
    return J({ ok: true, id: saved!.id, at: saved!.created_at });
  }

  if (action === "booking_add") {
    if (!isOwner) return J({ ok: false, error: "사장님 링크에서만 할 수 있어요" }, 401);
    if (!isYmd(b.in_date) || !isYmd(b.out_date) || b.out_date <= b.in_date) return J({ ok: false, error: "입실일과 퇴실일을 확인해 주세요" }, 400);
    if (!b.force) { const hit = await overlap(b.in_date, b.out_date); if (hit) return J({ ok: false, overlap: true, error: `${md(hit.in_date)}~${md(hit.out_date)} 예약과 날짜가 겹쳐요` }, 409); }
    const { data: row, error } = await sb.from("stay_bookings").insert({ in_date: b.in_date, out_date: b.out_date, memo: b.memo ? String(b.memo).slice(0, 200) : null, ...guestFields(b) }).select("id,in_date,out_date").single();
    if (error) return J({ ok: false, error: "저장하지 못했어요" }, 500);
    let sent = false;
    if (b.notify !== false && c.stay_cleaner_phone && c.stay_clean_key) {
      sent = await sms(c, c.stay_cleaner_phone, scheduleMsg(row!, c.stay_clean_key));
      if (sent) await sb.from("stay_bookings").update({ notified_at: new Date().toISOString() }).eq("id", row!.id);
    }
    return J({ ok: true, id: row!.id, sent });
  }

  if (action === "booking_cancel") {
    if (!isOwner) return J({ ok: false, error: "사장님 링크에서만 할 수 있어요" }, 401);
    const { data: row } = await sb.from("stay_bookings").update({ status: "cancelled" }).eq("id", Number(b.id)).select("id,in_date,out_date,notified_at").maybeSingle();
    if (!row) return J({ ok: false, error: "없는 예약" }, 404);
    let sent = false;
    if (row.notified_at && b.notify !== false && c.stay_cleaner_phone) sent = await sms(c, c.stay_cleaner_phone, `[플레이앤 스테이]\n${md(row.in_date)}부터 ${md(row.out_date)}까지 예약이 취소됐습니다.\n${md(row.out_date)} 청소는 없습니다.`);
    return J({ ok: true, sent });
  }

  // ── 사장님 관리페이지
  if (action === "owner_board") {
    if (!isOwner) return J({ ok: false, error: "사장님만 볼 수 있어요" }, 401);
    const [{ data: bk, error }, { data: reps }, { data: sec }, linkKo, linkEn] = await Promise.all([
      sb.from("stay_bookings").select("id,in_date,out_date,status,memo,amount,guest_name,guest_phone,ext_ref,notified_at,reminded_at,guest_notified_at,guest_reminded_at,created_at").order("in_date"),
      sb.from("stay_clean_reports").select("id,booking_id,out_date,created_at,towel_count,pc_state,supplies,damage_memo,shortage_memo,memo,checks,photos").order("id", { ascending: false }).limit(12),
      sb.from("stay_guest_secrets").select("door,pc_password,wifi,updated_at").eq("id", "stay1").maybeSingle(),
      guestLink(), guestLink(true),
    ]);
    if (error) return J({ ok: false, error: "예약을 못 불러왔어요" }, 500);
    const reports = await Promise.all((reps ?? []).map(async (r: any) => {
      const photos: Record<string, string[]> = {};
      for (const [kind, arr] of Object.entries(r.photos ?? {})) photos[kind] = (await Promise.all((arr as string[]).slice(0, 40).map(sign))).filter(Boolean) as string[];
      return { ...r, photos };
    }));
    const bookings = (bk ?? []).map((r: any) => ({ ...r, ext_ref: r.ext_ref ? "mail" : null, kr: isKrMobile(r.guest_phone ?? ""), msg_ko: guestMsg(r.guest_name ?? "", r, linkKo), msg_en: guestMsgEn(r.guest_name ?? "", r, linkEn) }));
    return J({ ok: true, today, bookings, reports, secret: sec ?? null, links: { guest: linkKo, guest_en: linkEn, clean: c.stay_clean_key ? LINK(c.stay_clean_key) : null }, cleaner_set: !!c.stay_cleaner_phone });
  }
  if (action === "booking_update") {
    if (!isOwner) return J({ ok: false, error: "사장님만 바꿀 수 있어요" }, 401);
    const { data: old } = await sb.from("stay_bookings").select("id,in_date,out_date,status,notified_at").eq("id", Number(b.id)).maybeSingle();
    if (!old || old.status === "cancelled") return J({ ok: false, error: "없는 예약이에요" }, 404);
    const in_date = b.in_date ?? old.in_date, out_date = b.out_date ?? old.out_date;
    if (!isYmd(in_date) || !isYmd(out_date) || out_date <= in_date) return J({ ok: false, error: "입실일과 퇴실일을 확인해 주세요" }, 400);
    const moved = in_date !== old.in_date || out_date !== old.out_date;
    if (moved && !b.force) { const hit = await overlap(in_date, out_date, old.id); if (hit) return J({ ok: false, overlap: true, error: `${md(hit.in_date)}~${md(hit.out_date)} 예약과 날짜가 겹쳐요` }, 409); }
    const up: Record<string, unknown> = { in_date, out_date, ...guestFields(b) };
    if (b.memo !== undefined) up.memo = String(b.memo ?? "").trim().slice(0, 200) || null;
    if (out_date !== old.out_date) up.reminded_at = null;          // 새 퇴실일 전날 알림이 다시 가도록
    if (in_date !== old.in_date) up.guest_reminded_at = null;
    const { error } = await sb.from("stay_bookings").update(up).eq("id", old.id);
    if (error) return J({ ok: false, error: "저장하지 못했어요" }, 500);
    let sent = false;
    if (moved && b.notify === true && c.stay_cleaner_phone && c.stay_clean_key) {
      sent = await sms(c, c.stay_cleaner_phone, `[플레이앤 스테이]\n예약 날짜가 바뀌었습니다.\n${md(in_date)}부터 ${md(out_date)}까지입니다.\n${md(out_date)} 오전 10시 체크아웃입니다.\n청소 체크리스트: ${LINK(c.stay_clean_key)}`);
      if (sent) await sb.from("stay_bookings").update({ notified_at: new Date().toISOString() }).eq("id", old.id);
    }
    return J({ ok: true, sent });
  }
  if (action === "guest_send") { // 손님 안내 문자 다시 보내기 (국내 번호만, 관리페이지에서 확인 뒤)
    if (!isOwner) return J({ ok: false, error: "사장님만 보낼 수 있어요" }, 401);
    const { data: r } = await sb.from("stay_bookings").select("id,in_date,out_date,status,guest_name,guest_phone").eq("id", Number(b.id)).maybeSingle();
    if (!r || r.status === "cancelled") return J({ ok: false, error: "없는 예약이에요" }, 404);
    if (r.out_date < today) return J({ ok: false, error: "이미 끝난 예약이에요" }, 400);
    if (!isKrMobile(r.guest_phone ?? "")) return J({ ok: false, error: "국내 휴대폰 번호가 아니에요. 문구를 복사해 삼삼엠투 채팅으로 보내 주세요" }, 400);
    if (!await sms(c, r.guest_phone, guestMsg(r.guest_name ?? "", r, await guestLink()))) return J({ ok: false, error: "문자를 보내지 못했어요. 운영폰을 확인해 주세요" }, 502);
    await sb.from("stay_bookings").update({ guest_notified_at: new Date().toISOString() }).eq("id", r.id);
    return J({ ok: true });
  }
  if (action === "secrets_update") { // 도어락·컴퓨터 비밀번호·와이파이. 손님 링크 주소는 그대로, 내용만 바뀐다
    if (!isOwner) return J({ ok: false, error: "사장님만 바꿀 수 있어요" }, 401);
    const up: Record<string, string> = {};
    for (const [from, to] of [["door", "door"], ["pc", "pc_password"], ["wifi", "wifi"]]) if (typeof b[from] === "string" && b[from].trim()) up[to] = b[from].trim().slice(0, 120);
    if (!Object.keys(up).length) return J({ ok: false, error: "바꿀 내용을 적어 주세요" }, 400);
    const { error } = await sb.from("stay_guest_secrets").update({ ...up, updated_at: new Date().toISOString() }).eq("id", "stay1");
    return J({ ok: !error, error: error ? "저장하지 못했어요" : undefined });
  }

  if (action === "remind") {
    if (!isOwner) return J({ ok: false }, 401);
    const tomorrow = addDays(today, 1);
    const { data: rows } = await sb.from("stay_bookings").select("id,in_date,out_date").eq("status", "confirmed").eq("out_date", tomorrow).is("reminded_at", null);
    let sent = 0;
    for (const r of rows ?? []) {
      if (await sms(c, c.stay_cleaner_phone, `[플레이앤 스테이]\n내일 ${md(r.out_date)} 오전 10시 체크아웃입니다.\n확인 부탁드립니다.\n청소 체크리스트: ${LINK(c.stay_clean_key)}`)) {
        await sb.from("stay_bookings").update({ reminded_at: new Date().toISOString() }).eq("id", r.id); sent++;
      }
    }
    // 내일 입실하는 손님(국내 번호)에게 하루 전 안내
    const { data: ins } = await sb.from("stay_bookings").select("id,in_date,out_date,guest_name,guest_phone").eq("status", "confirmed").eq("in_date", tomorrow).is("guest_reminded_at", null);
    let guests = 0;
    for (const r of ins ?? []) {
      if (!r.guest_phone || !isKrMobile(r.guest_phone)) continue;
      if (await sms(c, r.guest_phone, `[플레이앤 스테이] ${r.guest_name ? r.guest_name + "님, " : ""}내일 ${md(r.in_date)} 오후 2시부터 입실하실 수 있어요.\n도어락 번호와 이용 안내: ${await guestLink()}\n퇴실은 ${md(r.out_date)} 오전 10시예요.`)) {
        await sb.from("stay_bookings").update({ guest_reminded_at: new Date().toISOString() }).eq("id", r.id); guests++;
      }
    }
    return J({ ok: true, sent, guests });
  }
  return J({ ok: false, error: "unknown action" }, 400);
});
