/* 플레이앤 예약 공용 (2026-12-02): 입금 카드(기한 카운트다운·계좌 복사·토스 열기·입금되면 자동 확정 표시), 1/n 공유
   /book 과 /me 에서 같이 씀. 전역 PNB */
(function () {
  var API = "https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-community";
  var PKN = { day: "주간", night: "야간", full: "통대관" };
  var PKT = { day: "11:00 ~ 17:30", night: "19:00 ~ 익일 09:30", full: "12:00 ~ 익일 10:00" };
  var BC = { "홍대루프탑점": "hongdae", "연남루프탑점": "yeonnam", "연트럴파크점": "yeontral" };
  function esc(s) { return String(s == null ? "" : s).replace(/[<>&"]/g, function (c) { return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]; }); }
  function won(n) { return Number(n || 0).toLocaleString("ko-KR") + "원"; }
  function label(ds) { var d = new Date(ds + "T00:00:00Z"); return (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + "(" + "일월화수목금토"[d.getUTCDay()] + ")"; }
  function when(t) { return new Date(t).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit" }); }
  function post(b) { return fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(function (r) { return r.json(); }); }
  function token() { try { return localStorage.getItem("pn_token"); } catch (e) { return null; } }
  function copy(text, el) {
    var done = function (ok) { if (el) { var o = el.textContent; el.textContent = ok ? "복사했어요" : "길게 눌러 복사하세요"; setTimeout(function () { el.textContent = o; }, 1800); } };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); }); else done(false);
  }
  function left(due) {
    var ms = new Date(due).getTime() - Date.now(); if (ms <= 0) return "기한이 지났어요";
    var h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3);
    return (h ? h + "시간 " : "") + m + "분 남음";
  }
  var CSS = ".pnb{border-radius:18px;padding:18px;background:#1C1850;border:1px solid rgba(166,162,214,.28);margin-top:14px;color:#F3F1FF}" +
    ".pnb h3{margin:0 0 6px;font-size:18px}.pnb .meta{color:#B3AFDF;font-size:14.5px}.pnb .st{display:inline-block;font-size:13px;font-weight:800;padding:4px 10px;border-radius:999px;margin-bottom:8px}" +
    ".pnb .st.w{background:rgba(255,181,71,.16);color:#FFB547}.pnb .st.ok{background:rgba(61,220,151,.16);color:#3DDC97}.pnb .st.x{background:rgba(255,90,95,.16);color:#FF8A8E}.pnb .st.i{background:rgba(143,163,255,.16);color:#AFC0FF}" +
    ".pnb .pay{margin-top:12px;background:#0E0C2C;border-radius:14px;padding:14px}.pnb .pay .amt{font:400 28px 'Black Han Sans',sans-serif;color:#FFB547}" +
    ".pnb .pay dl{display:grid;grid-template-columns:76px 1fr;gap:6px 10px;margin:10px 0 0;font-size:14.5px}.pnb .pay dt{color:#9E9AD6}.pnb .pay dd{margin:0;font-weight:700;word-break:keep-all}" +
    ".pnb .cd{color:#FFB547;font-weight:800}.pnb .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}" +
    ".pnb .acts button,.pnb .acts a{min-height:44px;padding:10px 14px;border-radius:12px;border:1px solid rgba(166,162,214,.28);background:#241F63;color:#F3F1FF;font:700 14.5px Pretendard,sans-serif;text-decoration:none;cursor:pointer;display:inline-flex;align-items:center}" +
    ".pnb .acts .pri{background:#FFB547;color:#1a1300;border-color:#FFB547}";
  var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);

  // b: my_bookings 항목, acc: 계좌 문자열
  function card(b, acc, opt) {
    opt = opt || {};
    var pk = b.upgrade_full ? "full" : b.pkg, past = b.use_date < new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    var s = b.status, p = b.pay_status, badge, body = "";
    if (s === "pending") badge = '<span class="st i">확인 중</span>';
    else if (s === "confirmed" && (p === "waiting" || p === "owner_check")) badge = '<span class="st w">입금 대기</span>';
    else if (s === "confirmed") badge = '<span class="st ok">예약 확정</span>';
    else if (s === "unpaid") badge = '<span class="st x">미입금 자동 취소</span>';
    else if (s === "rejected" || s === "expired") badge = '<span class="st x">마감</span>';
    else badge = '<span class="st x">취소</span>';
    if (s === "confirmed" && (p === "waiting" || p === "owner_check")) {
      body = '<div class="pay"><div class="amt">' + won(b.deal_price) + '</div><dl>' +
        '<dt>계좌</dt><dd>' + esc(acc) + '</dd><dt>입금자명</dt><dd>' + esc(b.pay_name || "") + ' (예약자 이름 그대로)</dd>' +
        (b.pay_due ? '<dt>기한</dt><dd>' + when(b.pay_due) + ' · <span class="cd" data-due="' + esc(b.pay_due) + '">' + left(b.pay_due) + '</span></dd>' : '') +
        '</dl><div class="acts"><button type="button" class="pri" data-copy="' + esc(String(acc).replace(/\s*\(.*\)$/, "")) + '">계좌번호 복사</button><button type="button" data-copy="' + esc(String(b.deal_price)) + '">금액 복사</button>' +
        (/Android|iPhone|iPad/i.test(navigator.userAgent) ? '<a href="supertoss://">토스 열기</a>' : '') + '</div>' +
        '<p class="meta" style="margin-top:10px">입금이 확인되면 이 화면이 자동으로 확정으로 바뀌고, 이용 안내 문자가 바로 가요.</p></div>';
    } else if (s === "confirmed" && p === "paid") body = '<p class="meta" style="margin-top:6px">입금 확인 완료 · 이용 안내와 체크인 링크는 문자로 보냈어요.</p>';
    var acts = [];
    if ((s === "pending" || s === "confirmed") && !past && Number(b.deal_price) > 0 && !b.pay_pass) acts.push('<button type="button" data-split="' + b.id + '">친구들과 1/n 나누기' + (b.split ? " · " + b.split.paid + "명 보냄" : "") + '</button>');
    if (opt.again !== false) acts.push('<a href="/book/?b=' + (BC[b.branch] || "") + '&pkg=' + pk + '&people=' + (b.people || 5) + (b.bbq_people != null ? '&bbq=' + b.bbq_people : '') + '">같은 조건으로 다시 예약</a>');
    return '<div class="pnb" data-id="' + b.id + '">' + badge + '<h3>' + esc(b.branch) + ' ' + label(b.use_date) + ' ' + PKN[pk] + '</h3>' +
      '<div class="meta">' + PKT[pk] + ' · ' + (b.people || 5) + '명' + (b.bbq_people ? ' · 바베큐 ' + b.bbq_people + '명' : '') + (Number(b.deal_price) > 0 ? ' · ' + won(b.deal_price) : ' · 무료') + (b.discount_note ? ' (' + esc(b.discount_note) + ')' : '') + '</div>' +
      body + (acts.length ? '<div class="acts">' + acts.join("") + '</div>' : '') + '</div>';
  }
  function wire(root, list) {
    root.querySelectorAll("[data-copy]").forEach(function (x) { x.onclick = function () { copy(x.dataset.copy, x); }; });
    root.querySelectorAll("[data-split]").forEach(function (x) {
      x.onclick = function () {
        var b = (list || []).find(function (y) { return String(y.id) === x.dataset.split; });
        x.disabled = true;
        post({ action: "split_create", token: token(), id: Number(x.dataset.split) }).then(function (r) {
          x.disabled = false; if (!r.ok) { x.textContent = r.error || "다시 눌러 주세요"; return; }
          var n = (b && b.people) || 5, per = b ? Math.ceil(Number(b.deal_price) / n / 100) * 100 : 0;
          var text = "[플레이앤] " + (b ? b.branch + " " + label(b.use_date) + " " + PKN[b.upgrade_full ? "full" : b.pkg] + "\n" + n + "명이면 1인 " + won(per) + "\n" : "") + "나한테 보내고 여기서 체크해줘 👉 " + r.link;
          if (navigator.share) navigator.share({ text: text }).catch(function () {}); else copy(text, x);
        });
      };
    });
  }
  setInterval(function () { document.querySelectorAll(".pnb .cd[data-due]").forEach(function (e) { e.textContent = left(e.dataset.due); }); }, 30000);
  window.PNB = { post: post, card: card, wire: wire, token: token, label: label, won: won, esc: esc, PKN: PKN, PKT: PKT, BC: BC };
})();
