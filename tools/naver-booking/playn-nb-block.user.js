// ==UserScript==
// @name         플레이앤 네이버 예약 자동막음
// @namespace    https://playn.kr
// @version      1.0.0
// @description  스페이스클라우드 캘린더·예약에 막힌 날을 네이버 예약에서도 막고, 비면 다시 열어요. 네이버 예약 관리 탭이 열려 있을 때 3분마다 돌아요.
// @match        https://partner.booking.naver.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      bjrgtoyjrggxmdexnwib.supabase.co
// @run-at       document-idle
// ==/UserScript==
(function () {
  'use strict';
  const INTAKE = 'https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playand-intake';
  const API = 'https://api-partner.booking.naver.com/v3.1';
  const TAG = '플레이앤 자동막음';
  const EVERY = 3 * 60 * 1000;
  const DAYS_AHEAD = 120;
  // 지점별 네이버 예약 상품: kind = 패키지(day/night/full) 또는 any(하루 한 팀 대관: 하루 중 무엇이든 막히면 그날 전체)
  const ITEMS = {
    '홍대루프탑점': [[865471, 4935319, 'night'], [865471, 5203807, 'full'], [1792939, 8282640, 'any']],
    '연남루프탑점': [[1011728, 5420276, 'night'], [1011728, 7131309, 'full'], [1792942, 8282642, 'any']],
    '연트럴파크점': [[1516843, 8282634, 'any']],
  };
  const log = (...a) => console.log('[플레이앤 자동막음]', ...a);

  function post(body, key, extra) {
    return new Promise((res, rej) => GM_xmlhttpRequest({
      method: 'POST', url: INTAKE + (extra || ''), headers: Object.assign({ 'content-type': 'application/json' }, key ? { 'x-playand-key': key } : {}),
      data: JSON.stringify(body), onload: (r) => r.status === 200 ? res(JSON.parse(r.responseText || '{}')) : rej(new Error('intake ' + r.status)), onerror: () => rej(new Error('intake 연결 실패')),
    }));
  }
  async function pair() {
    let key = GM_getValue('nb_key');
    if (key) return key;
    const a = new Uint8Array(24); crypto.getRandomValues(a);
    key = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
    await post({ key }, null, '?pair=nb');
    GM_setValue('nb_key', key);
    log('플레이앤 서버와 연결했어요');
    return key;
  }
  let csrf = null;
  async function nb(path, opt = {}) {
    if (!csrf) {
      const r = await fetch(API + '/csrf-token', { method: 'POST', credentials: 'include', headers: { 'X-Booking-Naver-Role': 'NONE', 'content-type': 'application/json' } });
      csrf = (await r.json()).csrfToken;
    }
    const r = await fetch(API + path, Object.assign({ credentials: 'include' }, opt, { headers: Object.assign({ 'X-Booking-Naver-Role': 'OWNER', 'X-Csrf-Token': csrf, 'content-type': 'application/json' }, opt.headers || {}) }));
    if (r.status === 401 || r.status === 403) { csrf = null; throw new Error('네이버 로그인 필요 (' + r.status + ')'); }
    return r;
  }
  const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const ymd = (d) => d.toISOString().slice(0, 10);

  async function runOnce() {
    const key = await pair();
    const busy = (await post({ source: 'ss_reservations' }, key)).items || [];
    const today = ymd(new Date(Date.now() + 9 * 3600e3));
    const until = ymd(new Date(Date.now() + 9 * 3600e3 + DAYS_AHEAD * 86400e3));
    const byBranch = {};
    for (const r of busy) {
      const d = String(r.use_date).slice(0, 10);
      if (d < today || d > until) continue;
      ((byBranch[r.branch] = byBranch[r.branch] || {})[d] = byBranch[r.branch][d] || new Set()).add(r.pkg);
    }
    let added = 0, removed = 0;
    for (const [branch, items] of Object.entries(ITEMS)) {
      const days = byBranch[branch] || {};
      for (const [biz, item, kind] of items) {
        const want = new Set(Object.keys(days).filter((d) => kind === 'any' ? days[d].size > 0 : days[d].has(kind)));
        const U = `/businesses/${biz}/biz-items/${item}/schedules`;
        const sc = await (await nb(U)).json();
        if (!Array.isArray(sc)) { log('일정 조회 실패', biz, item); continue; }
        const mine = sc.filter((x) => String(x.desc || '').startsWith(TAG));
        const have = new Map(mine.map((x) => [x.startDate, x]));
        // 다시 비면 우리가 막은 것만 지움
        for (const x of mine) {
          if (!want.has(x.startDate) && x.startDate >= today) {
            const r = await nb(`${U}/${x.scheduleId}`, { method: 'DELETE' });
            if (r.status === 204 || r.status === 200) { removed++; log('다시 엶', branch, item, x.startDate); }
          }
        }
        // 막아야 하는데 아직 안 막은 날
        for (const d of want) {
          if (have.has(d)) continue;
          const wd = WD[new Date(d + 'T00:00:00Z').getUTCDay()];
          const cover = sc.filter((x) => x.startDate <= d && x.endDate >= d && (x.weekdays || []).includes(wd) && !String(x.desc || '').startsWith(TAG))
            .sort((a, b) => (a.startDate === a.endDate ? 0 : 1) - (b.startDate === b.endDate ? 0 : 1))[0];
          if (!cover) { log('기준 일정 없음', branch, item, d); continue; }
          if (cover.stock === 0 || cover.isBusinessDay === false) continue; // 이미 닫힌 날
          const o = JSON.parse(JSON.stringify(cover));
          for (const k of ['scheduleId', 'regDateTime', 'editorAccount', 'weekRepetitionCode', 'isBasicSchedule']) delete o[k];
          Object.assign(o, { startDate: d, endDate: d, stock: 0, desc: TAG, weekdays: [wd.toUpperCase()], weekBit: WD.map((w) => (w === wd ? '1' : '0')).join(''), isHoliday: false });
          if (Array.isArray(o.prices)) o.prices = o.prices.map((p) => ({ priceId: p.priceId }));
          // 공휴일처럼 그날만 따로 있는 일정이면 겹치지 않게 그 일정의 재고만 0으로 바꿀 수 없어서, 우리 일정을 하루 단위로 따로 둠
          const r = await nb(U, { method: 'POST', body: JSON.stringify([o]) });
          if (r.status === 201 || r.status === 200) { added++; log('막음', branch, item, d); }
          else log('막기 실패', branch, item, d, r.status, (await r.text()).slice(0, 200));
        }
      }
    }
    await post({ source: 'nb_status', ok: true, added, removed }, key).catch(() => null);
    log('확인 끝', { added, removed });
  }

  // 같은 브라우저에 탭이 여러 개면 하나만 돌게
  const LOCK = 'playn_nb_lock';
  async function tick() {
    const now = Date.now();
    const l = Number(localStorage.getItem(LOCK) || 0);
    if (now - l < EVERY - 10000) return;
    localStorage.setItem(LOCK, String(now));
    try { await runOnce(); }
    catch (e) {
      log('오류', e.message);
      const key = GM_getValue('nb_key');
      if (key) post({ source: 'nb_status', ok: false, err: e.message }, key).catch(() => null);
    }
  }
  setTimeout(tick, 5000);
  setInterval(tick, 30000);
})();
