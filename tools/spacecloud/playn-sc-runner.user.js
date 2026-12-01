// ==UserScript==
// @name         플레이앤 스페이스클라우드 자동 막음
// @namespace    https://playn.kr
// @version      1.1.0
// @description  호스트센터 탭이 열려 있으면 10분마다 예약 번호 수집·외부예약 동기화·중복예약 막음 추가·삭제를 해요. (Claude 예약 작업이 매시간 하던 일을 웨일이 스스로)
// @match        https://partner.spacecloud.kr/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      bjrgtoyjrggxmdexnwib.supabase.co
// @run-at       document-idle
// ==/UserScript==
(function () {
  'use strict';
  const INTAKE = 'https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playand-intake';
  const EVERY = 10 * 60 * 1000;
  const PRODUCTS = ['72610', '82393', '87959', '92754', '92752', '92868', '118837', '118839', '118838'];
  const log = (...a) => console.log('[플레이앤 스클 자동]', ...a);
  function post(body, key, extra) {
    return new Promise((res, rej) => GM_xmlhttpRequest({
      method: 'POST', url: INTAKE + (extra || ''), headers: Object.assign({ 'content-type': 'application/json' }, key ? { 'x-playand-key': key } : {}),
      data: JSON.stringify(body), onload: (r) => { let j = {}; try { j = JSON.parse(r.responseText || '{}'); } catch (e) {} r.status === 200 ? res(j) : rej(new Error('intake ' + r.status)); }, onerror: () => rej(new Error('intake 연결 실패')),
    }));
  }
  async function pair() {
    let key = GM_getValue('sc_key');
    if (key) return key;
    const a = new Uint8Array(24); crypto.getRandomValues(a);
    key = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
    await post({ key }, null, '?pair=sc');
    GM_setValue('sc_key', key);
    log('플레이앤 서버와 연결했어요');
    return key;
  }
  const ymd = (d) => String(d).replace(/-/g, '');
  async function runOnce() {
    const key = await pair();
    const out = { cards: 0, extNew: 0, added: 0, deleted: 0, failed: 0 };
    let token = ''; try { token = JSON.parse(localStorage.getItem('spacecloud__userInfo') || '{}').accessToken || ''; } catch (e) {}
    if (!token) throw new Error('호스트센터 로그인 필요');
    // 1) 예약 목록 카드 (예약 목록 화면일 때만)
    if (/^\/reservation\/?$/.test(location.pathname)) {
      const RE = /(?=(?:예약확정|이용완료|취소환불|승인대기|결제대기)\s*예약번호)/;
      const cards = document.body.innerText.split(RE).filter((b) => /^(예약확정|취소환불)\s*예약번호\s*\d+/.test(b)).map((b) => b.slice(0, 600));
      out.cards = cards.length;
      if (cards.length) await post({ source: 'host', cards }, key);
    }
    // 2) 외부예약 동기화 (3개월)
    const now = new Date(Date.now() + 9 * 3600e3);
    const months = [0, 1, 2].map((k) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + k, 1)); return [d.getUTCFullYear(), d.getUTCMonth() + 1]; });
    for (const p of PRODUCTS) for (const [y, m] of months) {
      const r = await fetch('https://api.spacecloud.kr/partner/reservations/calendar?year=' + y + '&month=' + m + '&product_id=' + p, { headers: { Authorization: token } });
      if (r.status === 401 || r.status === 403) throw new Error('호스트센터 로그인 필요 (' + r.status + ')');
      if (r.status !== 200) continue;
      let days = []; try { days = await r.json(); } catch (e) { continue; }
      if (!Array.isArray(days)) continue;
      const seen = new Map();
      days.forEach((d) => (d.external_schedules || []).forEach((e) => seen.set(e.id, { id: e.id, name: e.name, tel: e.tel, memo: e.memo, symd: e.symd, eymd: e.eymd, shour: e.shour, ehour: e.ehour })));
      const s = await post({ source: 'ext_sync', product: p, ym: y + '-' + String(m).padStart(2, '0'), items: [...seen.values()] }, key);
      out.extNew += s.newReservations || 0;
    }
    // 3) 중복예약 막음 추가·삭제
    const r = await post({ source: 'block_todo' }, key);
    for (const d of r.deletes || []) {
      const res = await fetch('https://api.spacecloud.kr/partner/products/' + d.product + '/external_schedules/' + d.ext_id, { method: 'DELETE', headers: { Authorization: token } });
      const ok = res.status >= 200 && res.status < 300; if (ok) out.deleted++;
      await post({ source: 'block_deleted', key: d.key, ok }, key);
    }
    const today = ymd(new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10));
    for (const t of r.todo || []) {
      const res = await fetch('https://api.spacecloud.kr/partner/products/' + t.product + '/external_schedules', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: token },
        body: JSON.stringify({ SDATE: ymd(t.block_date), EDATE: ymd(t.block_date), SHOUR: String(t.shour), EHOUR: String(t.ehour), NAME: t.name, TEL: '', MEMO: '플레이앤 자동', REPEAT_TYPE: '-1', REPEAT_END_DATE: today }) });
      const good = res.status >= 200 && res.status < 300; let txt = ''; if (!good) { try { txt = (await res.text()).slice(0, 120); } catch (e) {} }
      if (good) out.added++; else out.failed++;
      await post({ source: 'block_done', key: t.key, ok: good, error: good ? '' : 'http ' + res.status + ' ' + txt }, key);
    }
    // 4) 실제 결제 금액 (1시간에 한 번, 최근 30건) → 매출 장부
    if (Date.now() - Number(GM_getValue('sc_amt_at') || 0) > 60 * 60 * 1000) {
      const items = [];
      for (let p = 1; p <= 3; p++) {
        const rr = await fetch('https://api.spacecloud.kr/partner/reservations?page=' + p, { headers: { Authorization: token } });
        if (rr.status !== 200) break;
        const j = await rr.json().catch(() => ({}));
        for (const x of j.reservations || []) items.push({ id: x.id, amt: x.total_price });
      }
      if (items.length) { await post({ source: 'sc_amounts', items }, key); GM_setValue('sc_amt_at', Date.now()); }
    }
    await post(Object.assign({ source: 'sc_status', ok: true }, out), key).catch(() => null);
    log('확인 끝', out);
  }
  // 탭이 여러 개여도 하나만. 예약 목록 화면이면 새 예약 카드를 보려고 10분마다 새로고침 후 실행
  const LOCK = 'playn_sc_lock';
  async function tick() {
    const now = Date.now(), l = Number(localStorage.getItem(LOCK) || 0);
    if (now - l < EVERY - 10000) return;
    if (/^\/reservation\/?$/.test(location.pathname) && performance.now() > 120000 && document.hidden) { location.reload(); return; }
    localStorage.setItem(LOCK, String(now));
    try { await runOnce(); }
    catch (e) { log('오류', e.message); const key = GM_getValue('sc_key'); if (key) post({ source: 'sc_status', ok: false, err: e.message }, key).catch(() => null); }
  }
  setTimeout(tick, 6000);
  setInterval(tick, 30000);
})();
