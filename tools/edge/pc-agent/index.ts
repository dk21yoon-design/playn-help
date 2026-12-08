// pc-agent v0.1 (2026-12-09): Play N Control — 매장 PC 원격관리 서버
// 에이전트(PC)  : {action:"beat"|"result"|"event", device, token, ...}  → 토큰 해시 확인
// 관제실(hq/pc) : {action:"list"|"send"|"register"|"remove"|"auto", key, ...} → playand_config.admin_key 확인
// 예약 연동     : playand_reservations 로 지점 사용 중/빈 시간을 계산해 정비(업데이트·동기화)를 빈 시간에만 돌린다.
import { createClient } from "npm:@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });

const BRANCHES = ["홍대루프탑점", "연남루프탑점", "연트럴파크점"];
// 관제실에서 보낼 수 있는 명령만 허용
const CMDS = new Set(["reboot", "shutdown", "wake", "msg", "kill", "display_restore", "display_save", "maint_on", "maint_off",
  "games_update", "games_sync", "diag", "agent_update", "reset_now"]);
// 손님이 있을 때 막는 명령 (재부팅·정비처럼 손님 화면을 끊는 것)
const NEEDS_EMPTY = new Set(["reboot", "shutdown", "maint_on", "maint_off", "games_update", "games_sync", "reset_now"]);
const ONLINE_MS = 90_000;

async function sha256(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function newToken() { const b = new Uint8Array(24); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); }

// 패키지별 이용 시간 (KST): 주간 11:00~17:30, 야간 19:00~익일 09:30, 통대관 12:00~익일 10:00
const PKG_END: Record<string, [number, number]> = { day: [0, 17.5], night: [1, 9.5], full: [1, 10] };
const kstMs = (date: string, h: number, addDays = 0) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d + addDays, 0, 0, 0) + (h - 9) * 3600_000;
};
type Room = { busy: boolean; maint_ok: boolean; free_until: string | null; busy_until: string | null; next_guest: string | null };
async function roomStates(): Promise<Record<string, Room>> {
  const { data } = await sb.from("playand_reservations").select("branch,pkg,use_date,start_h,status")
    .gte("use_date", new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10))
    .lte("use_date", new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10))
    .neq("status", "cancelled");
  const now = Date.now(); const out: Record<string, Room> = {};
  for (const b of BRANCHES) {
    // 입실 1시간 전 ~ 퇴실 30분 뒤까지 "사용 중"으로 본다 (조기입실·연장 여유)
    const wins = (data ?? []).filter((r) => r.branch === b && PKG_END[r.pkg]).map((r) => {
      const [dd, eh] = PKG_END[r.pkg];
      return { s: kstMs(r.use_date, r.start_h ?? 12) - 3600_000, e: kstMs(r.use_date, eh, dd) + 1800_000 };
    }).sort((a, c) => a.s - c.s);
    const cur = wins.find((w) => w.s <= now && now < w.e);
    const next = wins.find((w) => w.s > now);
    const freeUntil = next ? next.s : null;
    out[b] = {
      busy: !!cur,
      // 정비는 다음 손님까지 2시간 이상 남았을 때만
      maint_ok: !cur && (!freeUntil || freeUntil - now > 2 * 3600_000),
      free_until: freeUntil ? new Date(freeUntil).toISOString() : null,
      busy_until: cur ? new Date(cur.e).toISOString() : null,
      next_guest: next ? new Date(next.s + 3600_000).toISOString() : null,
    };
  }
  return out;
}

async function log(device_id: string | null, kind: string, msg: string, data?: unknown) {
  await sb.from("pc_events").insert({ device_id, kind, msg: msg.slice(0, 500), data: data ?? null });
}

// ── 자동 정비: 빈 시간 + 하루 한 번. 마스터 PC는 게임 업데이트, 나머지는 마스터에서 동기화
async function autoMaint(dev: any, room: Room) {
  if (!dev.auto_maint || !room.maint_ok) return;
  const hour = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", hour: "2-digit", hour12: false }));
  if (hour < 3 || hour >= 15) return; // 새벽 3시 ~ 오후 3시 사이 빈 시간에만
  const role = dev.status?.role ?? "client";
  const cmd = role === "master" ? "games_update" : "games_sync";
  const since = new Date(Date.now() - 20 * 3600_000).toISOString();
  const { data: recent } = await sb.from("pc_commands").select("id").eq("device_id", dev.id).eq("cmd", cmd).gte("created_at", since).limit(1);
  if (recent?.length) return;
  if (role !== "master") {
    // 마스터가 오늘 업데이트를 끝낸 뒤에만 동기화
    const { data: m } = await sb.from("pc_devices").select("id,status").eq("branch", dev.branch);
    const master = (m ?? []).find((x) => x.status?.role === "master");
    if (!master) return;
    const { data: done } = await sb.from("pc_commands").select("id").eq("device_id", master.id).eq("cmd", "games_update")
      .eq("status", "done").gte("done_at", since).limit(1);
    if (!done?.length) return;
  }
  await sb.from("pc_commands").insert({ device_id: dev.id, cmd, args: { auto: true }, created_by: "auto" });
  await log(dev.id, "auto", `빈 시간 자동 ${cmd === "games_update" ? "게임 업데이트" : "게임 동기화"} 예약`);
}

async function agent(b: any) {
  const { data: dev } = await sb.from("pc_devices").select("*").eq("id", String(b.device ?? "")).maybeSingle();
  if (!dev || !dev.token_hash || dev.token_hash !== await sha256(String(b.token ?? ""))) return J({ ok: false, error: "auth" }, 401);
  const rooms = await roomStates(); const room = rooms[dev.branch] ?? { busy: false, maint_ok: false, free_until: null, busy_until: null, next_guest: null };

  if (b.action === "beat") {
    const st = typeof b.status === "object" && b.status ? b.status : {};
    await sb.from("pc_devices").update({ last_seen: new Date().toISOString(), status: st, mode: String(b.mode ?? st.mode ?? ""),
      agent_ver: String(b.ver ?? ""), mac: b.mac ?? dev.mac, lan_ip: b.lan_ip ?? dev.lan_ip }).eq("id", dev.id);
    await autoMaint({ ...dev, status: st }, room);
    // 대기 명령 꺼내기 (손님이 있으면 화면 끊는 명령은 보류)
    const { data: q } = await sb.from("pc_commands").select("id,cmd,args").eq("device_id", dev.id).eq("status", "queued").order("id").limit(5);
    const give: any[] = [];
    for (const c of q ?? []) {
      const force = c.args?.force === true;
      if (NEEDS_EMPTY.has(c.cmd) && !force && (room.busy || st.user_active)) continue;
      give.push(c);
    }
    if (give.length) await sb.from("pc_commands").update({ status: "sent", sent_at: new Date().toISOString() }).in("id", give.map((c) => c.id));
    // 같은 지점 마스터 PC (게임 동기화 원본)
    const { data: sib } = await sb.from("pc_devices").select("id,lan_ip,last_seen,status").eq("branch", dev.branch);
    const m = (sib ?? []).find((x) => x.status?.role === "master");
    const master = m ? { id: m.id, lan_ip: m.lan_ip, online: !!m.last_seen && Date.now() - +new Date(m.last_seen) < ONLINE_MS } : null;
    return J({ ok: true, commands: give, room, master, now: new Date().toISOString() });
  }
  if (b.action === "result") {
    await sb.from("pc_commands").update({ status: b.ok ? "done" : "failed", result: String(b.out ?? "").slice(0, 4000), done_at: new Date().toISOString() })
      .eq("id", Number(b.id)).eq("device_id", dev.id);
    return J({ ok: true });
  }
  if (b.action === "event") {
    await log(dev.id, String(b.kind ?? "info").slice(0, 30), String(b.msg ?? ""), b.data);
    return J({ ok: true });
  }
  return J({ ok: false, error: "unknown action" }, 400);
}

async function admin(b: any) {
  const { data: k } = await sb.from("playand_config").select("value").eq("key", "admin_key").maybeSingle();
  if (!k?.value || b.key !== k.value) return J({ ok: false, error: "관리 키가 맞지 않아요" }, 401);

  if (b.action === "list") {
    const [{ data: devs }, { data: cmds }, { data: evs }, rooms] = await Promise.all([
      sb.from("pc_devices").select("id,branch,name,mac,lan_ip,mode,status,agent_ver,last_seen,auto_maint").order("branch").order("id"),
      sb.from("pc_commands").select("id,device_id,cmd,args,status,result,created_by,created_at,done_at").order("id", { ascending: false }).limit(60),
      sb.from("pc_events").select("id,device_id,kind,msg,at").order("id", { ascending: false }).limit(60),
      roomStates(),
    ]);
    const now = Date.now();
    return J({ ok: true, branches: BRANCHES, rooms, devices: (devs ?? []).map((d) => ({ ...d, online: !!d.last_seen && now - +new Date(d.last_seen) < ONLINE_MS })), commands: cmds ?? [], events: evs ?? [] });
  }

  if (b.action === "register") {
    const id = String(b.id ?? "").trim().toLowerCase();
    if (!/^[a-z0-9-]{3,30}$/.test(id)) return J({ ok: false, error: "PC 아이디는 영문 소문자·숫자·- 3~30자 (예: hongdae-1)" }, 400);
    if (!BRANCHES.includes(b.branch)) return J({ ok: false, error: "지점을 골라 주세요" }, 400);
    const token = newToken();
    const { error } = await sb.from("pc_devices").upsert({ id, branch: b.branch, name: String(b.name ?? id).slice(0, 40), token_hash: await sha256(token) });
    if (error) return J({ ok: false, error: error.message }, 500);
    await log(id, "admin", "PC 등록(토큰 새로 발급)");
    return J({ ok: true, id, token }); // 토큰은 이때 한 번만 보여준다
  }

  if (b.action === "remove") {
    await sb.from("pc_devices").delete().eq("id", String(b.id ?? ""));
    return J({ ok: true });
  }

  if (b.action === "auto") {
    await sb.from("pc_devices").update({ auto_maint: !!b.on }).eq("id", String(b.id ?? ""));
    await log(String(b.id), "admin", `자동 정비 ${b.on ? "켬" : "끔"}`);
    return J({ ok: true });
  }

  if (b.action === "send") {
    const cmd = String(b.cmd ?? "");
    if (!CMDS.has(cmd)) return J({ ok: false, error: "모르는 명령" }, 400);
    const { data: all } = await sb.from("pc_devices").select("id,branch,mac,last_seen,status");
    const targets = (all ?? []).filter((d) => b.device ? d.id === b.device : d.branch === b.branch);
    if (!targets.length) return J({ ok: false, error: "대상 PC가 없어요" }, 400);
    const args = typeof b.args === "object" && b.args ? b.args : {};
    const now = Date.now(); const rows: any[] = []; const notes: string[] = [];
    for (const t of targets) {
      if (cmd === "wake") {
        // 꺼진 PC는 스스로 명령을 못 받으니, 같은 지점의 켜진 PC가 매직패킷을 보낸다
        if (!t.mac) { notes.push(`${t.id}: MAC 주소 없음`); continue; }
        const helper = (all ?? []).find((d) => d.branch === t.branch && d.id !== t.id && d.last_seen && now - +new Date(d.last_seen) < ONLINE_MS);
        if (!helper) { notes.push(`${t.id}: 같은 지점에 켜진 PC가 없어요 → ipTIME WOL 앱으로 켜 주세요`); continue; }
        rows.push({ device_id: helper.id, cmd: "wol", args: { mac: t.mac, target: t.id }, created_by: "hq" });
      } else rows.push({ device_id: t.id, cmd, args, created_by: "hq" });
    }
    if (rows.length) { const { error } = await sb.from("pc_commands").insert(rows); if (error) return J({ ok: false, error: error.message }, 500); }
    await log(null, "admin", `${cmd} → ${targets.map((t) => t.id).join(", ")}`);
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
    if (["beat", "result", "event"].includes(b.action)) return await agent(b);
    return await admin(b);
  } catch (e) { return J({ ok: false, error: String((e as Error).message ?? e) }, 500); }
});
