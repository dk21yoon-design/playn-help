// pc-agent v0.8 (2026-12-30): Play N Control — 매장 PC 원격관리 서버
// 에이전트(PC)  : {action:"beat"|"result"|"event", device, token, ...}  → 토큰 해시 확인
// 관제실(hq/pc) : {action:"list"|"send"|"register"|"remove"|"auto"|"cancel", key, ...} → playand_config.admin_key 확인
// 예약 연동     : playand_reservations(3개 지점)·stay_bookings(스테이)로 사용 중/빈 시간을 계산한다.
// 자동 운영     : PC가 보내는 상태 보고(beat)가 시계 역할을 한다. 별도 크론 없음.
//   auto_maint  빈 시간에 마스터 PC 게임 업데이트 → 꺼진 PC를 깨워 동기화
//   auto_power  퇴실 뒤 초기화 재부팅 → 절전(다음 손님 1시간 전에 스스로 깨어남), 입실 1시간 전 켜기, 입실 30분 전 점검(문제면 관제실 이슈)
import { createClient } from "npm:@supabase/supabase-js@2";
import qrcode from "npm:qrcode-generator@1.4.4";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });

const STAY = "플레이앤 스테이";
const BRANCHES = ["홍대루프탑점", "연남루프탑점", "연트럴파크점", STAY];
const CMDS = new Set(["reboot", "shutdown", "sleep", "drv_check", "drv_apply", "wake", "msg", "kill", "display_restore", "display_save", "maint_on", "maint_off",
  "games_update", "games_sync", "diag", "agent_update", "reset_now", "opt_audit", "opt_apply", "frames", "clean_scan", "remote_install", "remote_info", "login_nopass", "logs", "clean_apply", "apps_close", "volume", "file_push"]);
// 손님 화면을 끊는 명령: 손님이 있으면 자리가 빌 때까지 보류 (args.force 면 바로)
const NEEDS_EMPTY = new Set(["reboot", "shutdown", "sleep", "drv_apply", "maint_on", "maint_off", "games_update", "games_sync", "reset_now"]);
const ONLINE_MS = 150_000; // 최소 기준. PC가 알려 준 보고 간격(beat_sec)의 2.5배까지는 켜진 것으로 본다
const H = 3600_000;

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function newToken() { const b = new Uint8Array(24); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); }
// 켜기 신호(매직패킷)는 같은 공유기 안에서만 닿는다. 주소 앞 세 자리가 같고 둘 다 공유기 뒤에 있을 때만 같은 망으로 본다
const sameNet = (a: any, b: any) => {
  const x = String(a?.lan_ip ?? "").split("."), y = String(b?.lan_ip ?? "").split(".");
  if (x.length !== 4 || y.length !== 4 || a?.status?.public_lan || b?.status?.public_lan) return false;
  return x[0] === y[0] && x[1] === y[1] && x[2] === y[2];
};
// 절전에서 깨어날 시각: 다음 손님 1시간 전. 예약이 없거나 멀면 6시간 뒤에 한 번 깨어나 예약을 다시 확인한다
const wakeAt = (room: any, now: number): string | null => {
  const g = room?.next_guest ? +new Date(room.next_guest) - 60 * 60_000 : Infinity;
  const at = Math.min(g, now + 6 * 60 * 60_000);
  return at - now < 10 * 60_000 ? null : new Date(at).toISOString();
};
// 손님 도우미 창에 보여 줄 지점 안내(와이파이·이용 방법). playand_config 의 pc_guide = { "<지점>": { v, wifi, links, sections, tips } }
let guideCache: { at: number; v: Record<string, any> } | null = null;
async function guides(): Promise<Record<string, any>> {
  if (guideCache && Date.now() - guideCache.at < 60_000) return guideCache.v;
  let v: any = {};
  try {
    const { data } = await sb.from("playand_config").select("value").eq("key", "pc_guide").maybeSingle();
    v = typeof data?.value === "string" ? JSON.parse(data.value) : (data?.value ?? {});
  } catch (_) { v = {}; }
  // 와이파이는 PC가 그릴 수 있게 QR 칸(0·1 줄)으로 바꿔 함께 보낸다. 값이 바뀌면 판 번호도 바뀐다
  for (const g of Object.values(v) as any[]) {
    try {
      if (!g?.wifi?.ssid) continue;
      const esc = (t: string) => String(t).replace(/([\\;,:"])/g, "\\$1");
      const q = qrcode(0, "M"); q.addData(`WIFI:T:${g.wifi.pw ? "WPA" : "nopass"};S:${esc(g.wifi.ssid)};P:${esc(g.wifi.pw ?? "")};;`); q.make();
      const n = q.getModuleCount(); const rows: string[] = [];
      for (let r = 0; r < n; r++) { let line = ""; for (let c = 0; c < n; c++) line += q.isDark(r, c) ? "1" : "0"; rows.push(line); }
      g.wifi.qr = rows; g.v = `${g.v ?? 1}-${n}-${rows.join("").length}-${String(g.wifi.ssid).length}${String(g.wifi.pw ?? "").length}`;
    } catch (_) { /* QR을 못 만들면 글자만 보낸다 */ }
  }
  guideCache = { at: Date.now(), v }; return v;
}
const isOn = (d: any, now = Date.now()) => !!d.last_seen && now - +new Date(d.last_seen) < Math.max(ONLINE_MS, Number(d.status?.beat_sec ?? 60) * 2500);
// 관제실 PC 관리 화면이 열려 있는 동안만 PC가 자주(15초) 보고한다. 평소엔 5분
let hqSeen = { at: 0, v: 0 };
async function hqOpen() {
  if (Date.now() - hqSeen.at > 30_000) {
    const { data } = await sb.from("playand_config").select("value").eq("key", "pc_hq_seen").maybeSingle();
    hqSeen = { at: Date.now(), v: data?.value ? +new Date(data.value) : 0 };
  }
  return Date.now() - hqSeen.v < 180_000;
}

// 패키지별 이용 시간 (KST): 주간 11:00~17:30, 야간 19:00~익일 09:30, 통대관 12:00~익일 10:00
const PKG_END: Record<string, [number, number]> = { day: [0, 17.5], night: [1, 9.5], full: [1, 10] };
const kstMs = (date: string, h: number, addDays = 0) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d + addDays, 0, 0, 0) + (h - 9) * H;
};
type Room = { busy: boolean; maint_ok: boolean; free_until: string | null; busy_until: string | null; next_guest: string | null; cur_guest: string | null; last_end: string | null };
const EMPTY_ROOM: Room = { busy: false, maint_ok: false, free_until: null, busy_until: null, next_guest: null, cur_guest: null, last_end: null };
let roomCache: { at: number; v: Record<string, Room> } | null = null;
async function roomStates(): Promise<Record<string, Room>> {
  if (roomCache && Date.now() - roomCache.at < 60_000) return roomCache.v;
  const d0 = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10), d1 = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const [{ data }, { data: stay }] = await Promise.all([
    sb.from("playand_reservations").select("branch,pkg,use_date,start_h,status").gte("use_date", d0).lte("use_date", d1).neq("status", "cancelled"),
    sb.from("stay_bookings").select("in_date,out_date,status").gte("out_date", d0).lte("in_date", d1).neq("status", "cancelled"),
  ]);
  const now = Date.now(); const out: Record<string, Room> = {};
  for (const b of BRANCHES) {
    // 입실 1시간 전 ~ 퇴실 30분 뒤까지 "사용 중"으로 본다 (조기입실·연장 여유). g = 실제 입실 시각
    const wins = b === STAY
      // 스테이: 입실일 15시 ~ 퇴실일 11시로 가정
      ? (stay ?? []).map((r) => ({ g: kstMs(r.in_date, 15), s: kstMs(r.in_date, 15) - H, e: kstMs(r.out_date, 11) + H / 2 }))
      : (data ?? []).filter((r) => r.branch === b && PKG_END[r.pkg]).map((r) => {
        const [dd, eh] = PKG_END[r.pkg]; const g = kstMs(r.use_date, r.start_h ?? 12);
        return { g, s: g - H, e: kstMs(r.use_date, eh, dd) + H / 2 };
      });
    wins.sort((a, c) => a.s - c.s);
    const cur = wins.find((w) => w.s <= now && now < w.e);
    const next = wins.find((w) => w.s > now);
    const past = wins.filter((w) => w.e <= now).map((w) => w.e);
    out[b] = {
      busy: !!cur,
      maint_ok: !cur && (!next || next.s - now > 2 * H), // 정비는 다음 손님 준비 시작까지 2시간 넘게 남았을 때만
      free_until: next ? new Date(next.s).toISOString() : null,
      busy_until: cur ? new Date(cur.e).toISOString() : null,
      next_guest: next ? new Date(next.g).toISOString() : null,
      cur_guest: cur ? new Date(cur.g).toISOString() : null,
      last_end: past.length ? new Date(Math.max(...past)).toISOString() : null,
    };
  }
  roomCache = { at: now, v: out };
  return out;
}

const clean = (x: string) => x.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ");
const cleanJson = (d: unknown) => { if (d == null) return null; try { return JSON.parse(clean(JSON.stringify(d)).replace(/\\u0000/g, " ")); } catch { return null; } };
async function log(device_id: string | null, kind: string, msg: string, data?: unknown) {
  await sb.from("pc_events").insert({ device_id, kind, msg: clean(msg).slice(0, 500), data: cleanJson(data) });
}
async function queue(device_id: string, cmd: string, args: Record<string, unknown>, why: string) {
  await sb.from("pc_commands").insert({ device_id, cmd, args: { ...args, auto: true }, created_by: "auto" });
  await log(device_id, "auto", why);
}
async function recent(device_id: string, cmd: string, sinceMs: number, tag?: string) {
  let q = sb.from("pc_commands").select("id,status,done_at").eq("device_id", device_id).eq("cmd", cmd).gte("created_at", new Date(Date.now() - sinceMs).toISOString());
  if (tag) q = q.eq("args->>tag", tag);
  const { data } = await q.limit(5);
  return data ?? [];
}

// ── 자동 운영 (이 PC가 방금 상태를 보냈을 때 한 번 돈다)
async function autopilot(dev: any, st: any, room: Room, sibs: any[], pending: any[]) {
  const now = Date.now(); const role = st.role ?? "client";
  const master = sibs.find((x) => x.status?.role === "master");
  const idle = !st.user_active && !st.task && !pending.length;

  // 1) 빈 시간 게임 정비
  if (dev.auto_maint && room.maint_ok && idle) {
    if (role === "master") {
      if (!(await recent(dev.id, "games_update", 20 * H)).length) await queue(dev.id, "games_update", {}, "빈 시간 자동 게임 업데이트");
    } else if (master) {
      const upd = (await recent(master.id, "games_update", 20 * H)).filter((c) => c.status === "done" && c.done_at);
      if (upd.length) {
        const last = Math.max(...upd.map((c) => +new Date(c.done_at)));
        const mine = await recent(dev.id, "games_sync", now - last + 1000);
        if (!mine.length) await queue(dev.id, "games_sync", {}, "마스터 업데이트 뒤 자동 게임 동기화");
      }
    }
  }
  // 마스터가 업데이트를 끝냈으면 꺼져 있는 PC를 깨워 동기화시킨다
  if (role === "master" && room.maint_ok) {
    const upd = (await recent(dev.id, "games_update", 6 * H)).filter((c) => c.status === "done" && c.done_at);
    if (upd.length) {
      const last = Math.max(...upd.map((c) => +new Date(c.done_at)));
      for (const t of sibs.filter((x) => x.id !== dev.id && x.auto_maint && x.mac && !isOn(x, now))) {
        if ((await recent(t.id, "games_sync", now - last + 1000)).length) continue;
        if ((await recent(dev.id, "wol", 20 * 60_000, `sync:${t.id}`)).length) continue;
        await queue(dev.id, "wol", { mac: t.mac, target: t.id, tag: `sync:${t.id}` }, `${t.id} 동기화하려고 켜기`);
      }
    }
  }

  // 1-2) 퇴실 안내: 이용 종료 30분 전·10분 전에 손님 화면에 한 번씩 (스테이 제외)
  if (dev.auto_notice && room.busy && room.busy_until && dev.branch !== STAY) {
    const end = +new Date(room.busy_until) - H / 2; // busy_until 은 퇴실 30분 뒤(정리 여유)까지라 실제 종료는 30분 앞
    const left = (end - now) / 60_000;
    const step = left <= 30 && left > 20 ? 30 : left <= 10 && left > 3 ? 10 : 0;
    if (step) {
      const tag = `end${step}:${room.busy_until}`;
      if (!(await recent(dev.id, "msg", 2 * H, tag)).length) {
        await sb.from("pc_commands").insert({ device_id: dev.id, cmd: "msg", created_by: "auto",
          args: { auto: true, tag, sec: 40, text: step === 30 ? "이용 시간이 30분 남았습니다." : "이용 시간이 10분 남았습니다. 퇴실 준비 부탁드립니다." } });
      }
    }
  }

  // 2) 전원 자동 운영
  if (dev.auto_power && !room.busy && idle) {
    const boot = st.boot_at ? +new Date(st.boot_at) : 0; const lastEnd = room.last_end ? +new Date(room.last_end) : 0;
    if (lastEnd && boot && boot < lastEnd && now - lastEnd < 12 * H) {
      // 퇴실 뒤 아직 재부팅 안 한 PC → 초기화 재부팅 (손님 로그인·설정 지우기)
      const tag = `co:${room.last_end}`;
      if (!(await recent(dev.id, "reset_now", 13 * H, tag)).length) await queue(dev.id, "reset_now", { tag }, "퇴실 뒤 자동 초기화 재부팅");
    } else if (role !== "master" && (st.uptime_min ?? 0) >= 15 && (!room.free_until || +new Date(room.free_until) - now > H)) {
      // 정리 끝난 PC는 끈다 (마스터는 켜 둔다: 업데이트·다른 PC 켜기 담당). 사장님이 방금 명령을 보냈으면 건드리지 않는다
      const { data: manual } = await sb.from("pc_commands").select("id").eq("device_id", dev.id).eq("created_by", "hq").gte("created_at", new Date(now - H).toISOString()).limit(1);
      // 끄지 않고 재운다: 꺼진 PC는 밖에서 못 켜지만 절전은 정해 둔 시각에 스스로 깨어난다
      const at = wakeAt(room, now);
      if (at && !manual?.length && !(await recent(dev.id, "sleep", 30 * 60_000)).length) await queue(dev.id, "sleep", { wake_at: at }, "빈 시간 자동 절전");
    }
  }
  // 3) 입실 준비: 입실 1시간 전부터 꺼진 PC 켜기, 30분 전 점검
  if (room.busy && room.cur_guest) {
    const g = +new Date(room.cur_guest); const mine = sibs.filter((x) => x.auto_power);
    if (now < g + 30 * 60_000) {
      for (const t of mine.filter((x) => x.id !== dev.id && x.mac && !isOn(x, now) && sameNet(dev, x))) {
        if ((await recent(dev.id, "wol", 5 * 60_000, `in:${t.id}`)).length) continue;
        await sb.from("pc_commands").insert({ device_id: dev.id, cmd: "wol", args: { mac: t.mac, target: t.id, tag: `in:${t.id}`, auto: true }, created_by: "auto" });
      }
    }
    if (mine.length && now >= g - 30 * 60_000 && now < g + 10 * 60_000) {
      const key = `pc:pre:${dev.branch}:${room.cur_guest}`;
      const bad: string[] = [];
      for (const t of mine) {
        const s = t.id === dev.id ? st : t.status ?? {}; const on = t.id === dev.id || isOn(t, now);
        if (!on) bad.push(`${t.name} 꺼져 있음`);
        else if (s.mode === "base") bad.push(`${t.name} 정비 모드 그대로`);
        else if (s.monitors_expected && s.monitors != null && s.monitors < s.monitors_expected) bad.push(`${t.name} 모니터 ${s.monitors}/${s.monitors_expected}대`);
        else if (s.disk_low) bad.push(`${t.name} 디스크 부족`);
      }
      const { data: ex } = await sb.from("hq_issues").select("id,status").eq("dedupe_key", key).maybeSingle();
      if (bad.length && !ex) {
        await sb.from("hq_issues").insert({ dedupe_key: key, brand: "playn", channel: "pc", severity: "crit", status: "open", source: "pc-agent",
          title: `${dev.branch} 입실 전 PC 점검 실패`, detail: `${new Date(g).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false })} 입실 · ${bad.join(" / ")}` });
        await log(dev.id, "precheck", `입실 전 점검 실패: ${bad.join(" / ")}`);
      } else if (!bad.length && ex?.status === "open") {
        await sb.from("hq_issues").update({ status: "resolved", resolved_at: new Date().toISOString(), fix_note: "PC 전부 정상으로 돌아옴" }).eq("id", ex.id);
      } else if (!bad.length && !ex && now >= g - 5 * 60_000) {
        const { data: done } = await sb.from("pc_events").select("id").eq("kind", "precheck").eq("data->>key", key).limit(1);
        if (!done?.length) await log(dev.id, "precheck", `${dev.branch} 입실 전 점검 통과 (${mine.length}대)`, { key });
      }
    }
  }
}

// ── 이용 시간 기록 + 알림 (부품이 바뀜, 디스크 부족, 그래픽카드 과열). 알림은 관제실 이슈로 하루 한 번
async function issue(key: string, severity: string, title: string, detail: string) {
  const { data: ex } = await sb.from("hq_issues").select("id").eq("dedupe_key", key).maybeSingle();
  if (ex) return;
  await sb.from("hq_issues").insert({ dedupe_key: key, brand: "playn", channel: "pc", severity, status: "open", source: "pc-agent", title, detail });
}
async function watch(dev: any, st: any) {
  const now = Date.now(); const day = new Date(now + 9 * H).toISOString().slice(0, 10);
  // 이용 시간: 손님이 쓰는 동안 지난 보고 이후 흐른 시간을 더한다 (보고가 끊겼던 구간은 6분까지만 인정)
  if (st.user_active && dev.last_seen) {
    const min = Math.min(6, Math.max(0, (now - +new Date(dev.last_seen)) / 60_000));
    const games: string[] = Array.isArray(st.games) && st.games.length ? st.games.slice(0, 3).map(String) : ["(게임 외)"];
    if (min > 0.05) for (const g of games) await sb.rpc("pc_usage_add", { p_dev: dev.id, p_day: day, p_game: g, p_min: +(min / games.length).toFixed(2) });
  }
  const a = dev.status?.spec, c = st.spec;
  if (a && c) {
    const diff: string[] = [];
    if (a.ram_gb && c.ram_gb && a.ram_gb !== c.ram_gb) diff.push(`램 ${a.ram_gb}GB → ${c.ram_gb}GB`);
    if (a.ram_sticks && c.ram_sticks && a.ram_sticks !== c.ram_sticks) diff.push(`램 ${a.ram_sticks}개 → ${c.ram_sticks}개`);
    if (a.gpu && c.gpu && a.gpu !== c.gpu) diff.push(`그래픽카드 ${a.gpu} → ${c.gpu}`);
    if (a.cpu && c.cpu && a.cpu !== c.cpu) diff.push(`CPU ${a.cpu} → ${c.cpu}`);
    if (diff.length) { await issue(`pc:hw:${dev.id}:${day}`, "crit", `${dev.name ?? dev.id} 부품이 바뀜`, diff.join(" / ")); await log(dev.id, "hw", `부품 변경 감지: ${diff.join(" / ")}`); }
  }
  if (st.disk_low) await issue(`pc:disk:${dev.id}:${day}`, "warn", `${dev.name ?? dev.id} 디스크 부족`, String(st.disks ?? ""));
  if (Number(st.gpu_temp) >= 88) await issue(`pc:temp:${dev.id}:${day}`, "warn", `${dev.name ?? dev.id} 그래픽카드 ${st.gpu_temp}℃`, "먼지·팬 확인이 필요해 보여요");
}

async function agent(b: any) {
  const { data: dev } = await sb.from("pc_devices").select("*").eq("id", String(b.device ?? "")).maybeSingle();
  if (!dev || !dev.token_hash || dev.token_hash !== await sha256(String(b.token ?? ""))) return J({ ok: false, error: "auth" }, 401);

  if (b.action === "beat") {
    const st = typeof b.status === "object" && b.status ? b.status : {};
    // 절전 명령 뒤 잠들기 전(20초)에 온 보고가 "절전 중" 표시를 지우지 않게 한다
    if (dev.status?.sleep?.at && Date.now() - +new Date(dev.status.sleep.at) < 90_000) st.sleep = dev.status.sleep;
    const room = (await roomStates())[dev.branch] ?? EMPTY_ROOM;
    const [, { data: sibs }, { data: open }] = await Promise.all([
      sb.from("pc_devices").update({ last_seen: new Date().toISOString(), status: st, mode: String(b.mode ?? st.mode ?? ""),
        agent_ver: String(b.ver ?? ""), mac: b.mac ?? dev.mac, lan_ip: b.lan_ip ?? dev.lan_ip }).eq("id", dev.id),
      sb.from("pc_devices").select("id,name,mac,lan_ip,last_seen,status,auto_maint,auto_power,auto_notice").eq("branch", dev.branch),
      sb.from("pc_commands").select("id,cmd,args,status").eq("device_id", dev.id).in("status", ["queued", "sent"]).order("id").limit(20),
    ]);
    try { await watch(dev, st); } catch (e) { await log(dev.id, "error", `점검 기록 오류: ${String((e as Error).message ?? e).slice(0, 200)}`); }
    try { await autopilot(dev, st, room, sibs ?? [], open ?? []); } catch (e) { await log(dev.id, "error", `자동 운영 오류: ${String((e as Error).message ?? e).slice(0, 200)}`); }
    // 대기 명령 꺼내기 (자동 운영이 방금 넣은 것 포함)
    const { data: q } = await sb.from("pc_commands").select("id,cmd,args").eq("device_id", dev.id).eq("status", "queued").order("id").limit(5);
    const give: any[] = [];
    for (const c of q ?? []) {
      if (NEEDS_EMPTY.has(c.cmd) && c.args?.force !== true && (room.busy || st.user_active)) continue;
      // 프로그램 업데이트는 혼자 보낸다 (업데이트 뒤 에이전트가 다시 뜨면서 같이 받은 명령이 사라지지 않게)
      if (c.cmd === "agent_update") { if (!give.length) give.push(c); break; }
      give.push(c);
    }
    if (give.length) await sb.from("pc_commands").update({ status: "sent", sent_at: new Date().toISOString() }).in("id", give.map((c) => c.id));
    const m = (sibs ?? []).find((x) => x.status?.role === "master");
    const master = m ? { id: m.id, lan_ip: m.lan_ip, online: isOn(m) } : null;
    // 안내가 바뀌었을 때만 내려보낸다 (PC가 가진 판 번호와 다를 때)
    const g = (await guides())[dev.branch];
    const guide = g && String(g.v ?? "") !== String(b.guide_v ?? "") ? g : undefined;
    return J({ ok: true, commands: give, room, master, branch: dev.branch, guide, fast: await hqOpen(), now: new Date().toISOString() });
  }
  if (b.action === "result") {
    await sb.from("pc_commands").update({ status: b.ok ? "done" : "failed", result: clean(String(b.out ?? "")).slice(0, 4000), done_at: new Date().toISOString() })
      .eq("id", Number(b.id)).eq("device_id", dev.id);
    if (b.ok) {
      // 절전 명령이 끝났으면 관제실에 "절전 중"으로 보이게 표시한다 (깨어나 다시 보고하면 지워진다)
      const { data: c } = await sb.from("pc_commands").select("cmd,args").eq("id", Number(b.id)).eq("device_id", dev.id).maybeSingle();
      if (c?.cmd === "sleep") {
        const { data: d } = await sb.from("pc_devices").select("status").eq("id", dev.id).maybeSingle();
        await sb.from("pc_devices").update({ status: { ...(d?.status ?? {}), user_active: false, sleep: { at: new Date().toISOString(), wake_at: c.args?.wake_at ?? null } } }).eq("id", dev.id);
      }
    }
    return J({ ok: true });
  }
  if (b.action === "event") {
    await log(dev.id, String(b.kind ?? "info").slice(0, 30), String(b.msg ?? ""), b.data);
    return J({ ok: true });
  }
  return J({ ok: false, error: "unknown action" }, 400);
}

// 한 줄 설치: PC가 스스로 만든 토큰의 해시만 올리고 승인을 기다린다 (토큰은 PC 밖으로 나오지 않는다)
// 승인 = 관리자가 그 해시로 pc_devices 행을 만드는 것. 승인되면 PC가 자기 아이디를 받아 설치를 이어 간다
async function enroll(b: any) {
  const hash = String(b.hash ?? "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hash)) return J({ ok: false, error: "bad hash" }, 400);
  const { data: d } = await sb.from("pc_devices").select("id").eq("token_hash", hash).maybeSingle();
  if (d) return J({ ok: true, device: d.id });
  const { data: ex } = await sb.from("pc_events").select("id").eq("kind", "enroll").eq("data->>hash", hash).limit(1);
  if (!ex?.length) {
    const { count } = await sb.from("pc_events").select("id", { count: "exact", head: true }).eq("kind", "enroll").gte("at", new Date(Date.now() - 864e5).toISOString());
    if ((count ?? 0) >= 60) return J({ ok: false, error: "busy" }, 429);
    const host = String(b.host ?? "").slice(0, 40);
    await log(null, "enroll", `설치 승인 대기: ${host}`, { hash, host, mac: String(b.mac ?? "").slice(0, 20), os: String(b.os ?? "").slice(0, 80), want: String(b.want ?? "").slice(0, 30) });
  }
  return J({ ok: true, device: null });
}

async function admin(b: any) {
  const { data: k } = await sb.from("playand_config").select("value").eq("key", "admin_key").maybeSingle();
  if (!k?.value || b.key !== k.value) return J({ ok: false, error: "관리 키가 맞지 않아요" }, 401);

  if (b.action === "list") {
    await sb.from("playand_config").upsert({ key: "pc_hq_seen", value: new Date().toISOString(), updated_at: new Date().toISOString() });
    // 3시간 넘게 결과가 안 온 명령은 실패 처리, 가끔 오래된 기록 정리
    await sb.from("pc_commands").update({ status: "failed", result: "3시간 동안 결과가 오지 않음", done_at: new Date().toISOString() }).eq("status", "sent").lt("sent_at", new Date(Date.now() - 3 * H).toISOString());
    if (Math.random() < 0.05) {
      await sb.from("pc_events").delete().lt("at", new Date(Date.now() - 30 * 864e5).toISOString());
      await sb.from("pc_commands").delete().lt("created_at", new Date(Date.now() - 60 * 864e5).toISOString());
    }
    const [{ data: devs }, { data: cmds }, { data: evs }, rooms] = await Promise.all([
      sb.from("pc_devices").select("id,branch,name,mac,lan_ip,mode,status,agent_ver,last_seen,auto_maint,auto_power,auto_notice").order("branch").order("id"),
      sb.from("pc_commands").select("id,device_id,cmd,args,status,result,created_by,created_at,done_at").neq("cmd", "wol").order("id", { ascending: false }).limit(60),
      sb.from("pc_events").select("id,device_id,kind,msg,at").order("id", { ascending: false }).limit(60),
      roomStates(),
    ]);
    const { data: en } = await sb.from("pc_events").select("id,at,data").eq("kind", "enroll").gte("at", new Date(Date.now() - 864e5).toISOString()).order("id", { ascending: false }).limit(30);
    const { data: hs } = await sb.from("pc_devices").select("token_hash");
    const used = new Set((hs ?? []).map((x) => x.token_hash));
    const enrolls = (en ?? []).filter((e) => e.data?.hash && !used.has(e.data.hash)).map((e) => ({ id: e.id, at: e.at, host: e.data.host, mac: e.data.mac, os: e.data.os }));
    const now = Date.now();
    return J({ ok: true, enrolls, branches: BRANCHES, rooms, devices: (devs ?? []).map((d) => ({ ...d, online: isOn(d, now) })), commands: cmds ?? [], events: evs ?? [] });
  }

  if (b.action === "register") {
    const id = String(b.id ?? "").trim().toLowerCase();
    if (!/^[a-z0-9-]{3,30}$/.test(id)) return J({ ok: false, error: "PC 아이디는 영문 소문자·숫자·- 3~30자 (예: hongdae-1)" }, 400);
    if (!BRANCHES.includes(b.branch)) return J({ ok: false, error: "지점을 골라 주세요" }, 400);
    const token = newToken();
    const { error } = await sb.from("pc_devices").upsert({ id, branch: b.branch, name: String(b.name || id).slice(0, 40), token_hash: await sha256(token) });
    if (error) return J({ ok: false, error: error.message }, 500);
    await log(id, "admin", "PC 등록(토큰 새로 발급)");
    return J({ ok: true, id, token }); // 토큰은 이때 한 번만 보여준다
  }

  // 한 줄 설치 승인: 대기 중인 PC 에 아이디·지점을 붙여 등록한다 (토큰은 그 PC 만 안다)
  if (b.action === "approve") {
    const id = String(b.id ?? "").trim().toLowerCase();
    if (!/^[a-z0-9-]{3,30}$/.test(id)) return J({ ok: false, error: "PC 아이디는 영문 소문자·숫자·- 3~30자 (예: yeonnam-3)" }, 400);
    if (!BRANCHES.includes(b.branch)) return J({ ok: false, error: "지점을 골라 주세요" }, 400);
    const { data: e } = await sb.from("pc_events").select("data").eq("id", Number(b.enroll)).eq("kind", "enroll").maybeSingle();
    if (!e?.data?.hash) return J({ ok: false, error: "대기 중인 설치를 못 찾았어요" }, 400);
    const { data: dup } = await sb.from("pc_devices").select("id").eq("id", id).maybeSingle();
    if (dup) return J({ ok: false, error: "이미 쓰는 아이디예요" }, 400);
    const { error } = await sb.from("pc_devices").insert({ id, branch: b.branch, name: String(b.name || id).slice(0, 40), token_hash: e.data.hash, mac: e.data.mac || null });
    if (error) return J({ ok: false, error: error.message }, 500);
    await log(id, "admin", `설치 승인 (${e.data.host ?? ""})`);
    return J({ ok: true, id });
  }

  if (b.action === "usage") {
    const d0 = new Date(Date.now() + 9 * H - 13 * 864e5).toISOString().slice(0, 10);
    const { data } = await sb.from("pc_usage").select("device_id,day,game,minutes").gte("day", d0).order("day", { ascending: false }).limit(3000);
    return J({ ok: true, rows: data ?? [] });
  }
  if (b.action === "clean_get") {
    const { data } = await sb.from("pc_events").select("at,data").eq("device_id", String(b.device ?? "")).eq("kind", "clean").order("id", { ascending: false }).limit(1);
    return J({ ok: true, at: data?.[0]?.at ?? null, scan: data?.[0]?.data ?? null });
  }

  if (b.action === "remove") {
    await sb.from("pc_devices").delete().eq("id", String(b.id ?? ""));
    return J({ ok: true });
  }

  if (b.action === "auto") {
    const col = b.kind === "power" ? "auto_power" : b.kind === "notice" ? "auto_notice" : "auto_maint";
    await sb.from("pc_devices").update({ [col]: !!b.on }).eq("id", String(b.id ?? ""));
    await log(String(b.id), "admin", `${col === "auto_power" ? "전원 자동 운영" : col === "auto_notice" ? "퇴실 안내" : "자동 정비"} ${b.on ? "켬" : "끔"}`);
    return J({ ok: true });
  }

  if (b.action === "send") {
    const cmd = String(b.cmd ?? "");
    if (!CMDS.has(cmd)) return J({ ok: false, error: "모르는 명령" }, 400);
    const { data: all } = await sb.from("pc_devices").select("id,branch,mac,last_seen,status");
    const targets = (all ?? []).filter((d) => b.device ? d.id === b.device : d.branch === b.branch);
    if (!targets.length) return J({ ok: false, error: "대상 PC가 없어요" }, 400);
    const args = typeof b.args === "object" && b.args ? b.args : {};
    if (cmd === "file_push") {
      let u: URL; try { u = new URL(String(args.url ?? "")); } catch { return J({ ok: false, error: "주소가 올바르지 않아요" }, 400); }
      if (u.protocol !== "https:" || !["playn.kr", "bjrgtoyjrggxmdexnwib.supabase.co"].includes(u.hostname)) return J({ ok: false, error: "playn.kr 또는 우리 서버 저장소 주소만 보낼 수 있어요" }, 400);
      if (!/\.(png|jpe?g|webp|pdf|txt)$/i.test(u.pathname)) return J({ ok: false, error: "그림(png·jpg·webp)·pdf·txt 만 보낼 수 있어요" }, 400);
    }

    if (b.force === true) args.force = true;
    const now = Date.now(); const rows: any[] = []; const notes: string[] = [];
    const rs: Record<string, any> = cmd === "sleep" ? await roomStates() : {};
    for (const t of targets) {
      if (cmd === "wake") {
        if (isOn(t, now)) continue;
        // 꺼진 PC는 스스로 명령을 못 받으니, 같은 지점의 켜진 PC가 매직패킷을 보낸다
        if (!t.mac) { notes.push(`${t.id}: MAC 주소 없음(한 번 켜서 연결돼야 해요)`); continue; }
        const helper = (all ?? []).find((d) => d.branch === t.branch && d.id !== t.id && isOn(d, now) && sameNet(d, t));
        if (!helper) { notes.push(`${t.id}: 같은 공유기에 켜진 PC가 없어 켜기 신호를 보낼 수 없어요`); continue; }
        rows.push({ device_id: helper.id, cmd: "wol", args: { mac: t.mac, target: t.id }, created_by: "hq" });
      } else if (cmd === "sleep") {
        if (!isOn(t, now)) continue;
        const at = wakeAt(rs[t.branch], now);
        rows.push({ device_id: t.id, cmd, args: { ...args, ...(at ? { wake_at: at } : {}) }, created_by: "hq" });
      } else if (!b.device && !isOn(t, now)) { continue; // 지점 전체 명령은 켜진 PC에만
      } else rows.push({ device_id: t.id, cmd, args, created_by: "hq" });
    }
    if (rows.length) { const { error } = await sb.from("pc_commands").insert(rows); if (error) return J({ ok: false, error: error.message }, 500); }
    await log(null, "admin", `${cmd}${args.force ? "(강제)" : ""} → ${targets.map((t) => t.id).join(", ")}`);
    return J({ ok: true, queued: rows.length, notes });
  }

  if (b.action === "cancel") {
    await sb.from("pc_commands").update({ status: "cancelled", done_at: new Date().toISOString() }).eq("id", Number(b.id)).eq("status", "queued");
    return J({ ok: true });
  }
  return J({ ok: false, error: "unknown action" }, 400);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  let b: any = {}; try { b = await req.json(); } catch { return J({ ok: false, error: "bad json" }, 400); }
  try {
    if (b.action === "enroll") return await enroll(b);
    if (["beat", "result", "event"].includes(b.action)) return await agent(b);
    return await admin(b);
  } catch (e) { return J({ ok: false, error: String((e as Error).message ?? e) }, 500); }
});
