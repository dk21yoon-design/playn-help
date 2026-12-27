#!/usr/bin/env python3
"""플레이앤 스마트스토어 동기화 (사장님 PC · WSL)

1분마다
 1) 스마트스토어 새 주문·취소를 커머스API로 읽어 예약 원장(playand-intake)에 올림
    → 원장에 들어가면 안내문자 발송, 스페이스클라우드 다른 세부공간 막음까지 기존 자동화가 이어서 처리
 2) 모든 채널 확정 예약(스클·네이버·홈페이지·스마트스토어)을 받아
    스마트스토어 새 상품 18개에서 겹치는 날짜를 품절로 바꿈 (예약이 풀리면 우리가 닫은 날만 다시 엶)

설정: 같은 폴더 .env (COMMERCE_CLIENT_ID, COMMERCE_CLIENT_SECRET, SS_KEY)
실행: python3 ss_sync.py --loop     (한 번만: python3 ss_sync.py)
"""
import base64, copy, json, os, re, sys, time, datetime as dt, traceback
import bcrypt, requests

HERE = os.path.dirname(os.path.abspath(__file__))
API = "https://api.commerce.naver.com/external"
INTAKE = "https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playand-intake"
KST = dt.timezone(dt.timedelta(hours=9))
STATE = os.path.join(HERE, "state.json")
LOG = os.path.join(HERE, "ss_sync.log")
CONF = {"day": {"day", "full"}, "night": {"night", "full"}, "full": {"day", "night", "full"}}
OK_STATUS = {"PAYED", "DELIVERING", "DELIVERED", "PURCHASE_DECIDED"}
CANCEL_STATUS = {"CANCELED", "RETURNED", "CANCELED_BY_NOPAYMENT", "EXCHANGED"}


def log(*a):
    line = dt.datetime.now(KST).strftime("%m-%d %H:%M:%S ") + " ".join(str(x) for x in a)
    print(line, flush=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(line + "\n")
    try:
        if os.path.getsize(LOG) > 2_000_000:
            os.replace(LOG, LOG + ".1")
    except OSError:
        pass


def env():
    e = {}
    with open(os.path.join(HERE, ".env"), encoding="utf-8") as f:
        for l in f:
            if "=" in l and not l.strip().startswith("#"):
                k, v = l.strip().split("=", 1)
                e[k.strip()] = v.strip()
    return e


def load_state():
    try:
        return json.load(open(STATE, encoding="utf-8"))
    except Exception:
        return {"closed": {}, "last_from": None, "seen": {}}


def save_state(s):
    tmp = STATE + ".tmp"
    json.dump(s, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
    os.replace(tmp, STATE)


class Commerce:
    def __init__(self, cid, secret):
        self.cid, self.secret, self.tok, self.exp = cid, secret, None, 0

    def token(self):
        if self.tok and time.time() < self.exp - 120:
            return self.tok
        ts = str(int(time.time() * 1000))
        sign = base64.b64encode(bcrypt.hashpw(f"{self.cid}_{ts}".encode(), self.secret.encode())).decode()
        r = requests.post(API + "/v1/oauth2/token", headers={"Content-Type": "application/x-www-form-urlencoded"},
                          data={"client_id": self.cid, "timestamp": ts, "client_secret_sign": sign, "grant_type": "client_credentials", "type": "SELF"}, timeout=20)
        if r.status_code != 200:
            raise RuntimeError(f"token {r.status_code} {r.text[:200]}")
        j = r.json()
        self.tok, self.exp = j["access_token"], time.time() + int(j.get("expires_in", 3600))
        return self.tok

    def req(self, method, path, **kw):
        for i in range(3):
            r = requests.request(method, API + path, headers={"Authorization": "Bearer " + self.token(), "Content-Type": "application/json"}, timeout=30, **kw)
            if r.status_code == 429:
                time.sleep(1.5 * (i + 1)); continue
            return r
        return r


def parse_date(text, today):
    m = re.search(r"(\d{1,2})월\s*(\d{1,2})일", text or "")
    if not m:
        return None
    mo, d = int(m.group(1)), int(m.group(2))
    y = today.year if mo >= today.month - 1 else today.year + 1
    try:
        return dt.date(y, mo, d).isoformat()
    except ValueError:
        return None


def parse_pkg(text):
    t = text or ""
    if "통대관" in t or "대관 할인" in t:
        return "full"
    if "나이트" in t or "야간" in t:
        return "night"
    if "주간" in t:
        return "day"
    return None


def post_intake(key, body):
    r = requests.post(INTAKE, headers={"content-type": "application/json", "x-playand-key": key}, data=json.dumps(body), timeout=30)
    if r.status_code != 200:
        raise RuntimeError(f"intake {body.get('source')} {r.status_code} {r.text[:200]}")
    return r.json()


# ── 1) 주문 ──
def sync_orders(c, key, cat, st):
    now = dt.datetime.now(KST)
    frm = st.get("last_from")
    frm_dt = dt.datetime.fromisoformat(frm) if frm else now - dt.timedelta(hours=23)
    frm_dt = max(frm_dt, now - dt.timedelta(hours=23))
    ids, more = [], None
    while True:
        params = {"lastChangedFrom": frm_dt.isoformat(timespec="milliseconds")}
        if more:
            params.update({"lastChangedFrom": more["moreFrom"], "moreSequence": more["moreSequence"]})
        r = c.req("GET", "/v1/pay-order/seller/product-orders/last-changed-statuses", params=params)
        if r.status_code != 200:
            raise RuntimeError(f"changed {r.status_code} {r.text[:200]}")
        d = (r.json().get("data") or {})
        ids += [x["productOrderId"] for x in d.get("lastChangeStatuses") or []]
        more = d.get("more")
        if not more:
            break
    st["last_from"] = (now - dt.timedelta(minutes=3)).isoformat()
    ids = list(dict.fromkeys(ids))
    if not ids:
        return 0
    items, to_ship = [], []
    addons, main_ok, order_of = [], set(), {}  # 추가상품(인원추가·바베큐)은 본 예약이 처리되면 같이 발송처리
    held = set(st.get("held") or [])
    for i in range(0, len(ids), 300):
        r = c.req("POST", "/v1/pay-order/seller/product-orders/query", json={"productOrderIds": ids[i:i + 300]})
        if r.status_code != 200:
            raise RuntimeError(f"query {r.status_code} {r.text[:200]}")
        for row in r.json().get("data") or []:
            po, od = row.get("productOrder") or {}, row.get("order") or {}
            stt = po.get("productOrderStatus")
            if stt in OK_STATUS:
                status = "confirmed"
            elif stt in CANCEL_STATUS or po.get("claimStatus") in ("CANCEL_DONE", "RETURN_DONE"):
                status = "cancelled"
            else:
                continue
            ch = str(po.get("productId") or "")
            info = cat["by_channel"].get(ch)
            if not info:
                continue  # 플레이앤 대관 상품이 아님 (추가옵션 등)
            opt = po.get("productOption") or ""
            oid = str(od.get("orderId") or "")
            if po.get("productClass") == "추가구성상품":
                if stt == "PAYED" and po.get("claimStatus") is None:
                    addons.append((oid, str(po.get("productOrderId")), opt[:40]))
                continue
            pkg = info.get("pkg") or parse_pkg(opt) or parse_pkg(po.get("productName"))
            date = parse_date(opt, now.date())
            if not pkg or not date:
                log("주문 해석 실패", po.get("productOrderId"), ch, opt[:60]); continue
            sig = f"{status}|{date}|{pkg}"
            pid = str(po.get("productOrderId"))
            order_of[pid] = oid
            if status == "confirmed":
                main_ok.add(oid)
            if st["seen"].get(pid) == sig:
                continue
            if status == "confirmed" and stt == "PAYED":
                to_ship.append(pid)
            items.append({"id": "ss:" + pid, "status": status, "branch": info["branch"], "pkg": pkg, "use_date": date,
                          "title": f"스마트스토어 {'주간' if pkg == 'day' else '나이트' if pkg == 'night' else '통대관'} ({opt[:40]})",
                          "guest_name": od.get("ordererName"), "phone": od.get("ordererTel")})
            st["seen"][pid] = sig
    if items:
        res = post_intake(key, {"source": "ss_orders", "items": items})
        log("주문 반영", len(items), [(i["id"], i["status"], i["branch"], i["use_date"], i["pkg"]) for i in items], json.dumps(res.get("results"), ensure_ascii=False)[:300])
        bad = {str(x.get("id", ""))[3:] for x in (res.get("results") or []) if x.get("conflict") or x.get("error") or x.get("skipped")}
        ship = [p for p in to_ship if p not in bad]
        held |= {order_of[p] for p in bad if p in order_of}
        st["held"] = sorted(held)[-200:]
        if bad & set(to_ship):
            log("발송처리 보류(겹침·오류)", sorted(bad & set(to_ship)))
        if ship:
            dispatch(c, ship)
    extra = [a for a in addons if a[0] in main_ok and a[0] not in held]
    if extra:
        log("추가상품 같이 처리", [(a[1], a[2]) for a in extra])
        dispatch(c, [a[1] for a in extra])
    return len(items)


def dispatch(c, ids):
    """결제된 예약 주문: 발주확인 → 발송처리(배송없음). 스클 막음은 서버 쪽 막음 작업이 처리"""
    r = c.req("POST", "/v1/pay-order/seller/product-orders/confirm", json={"productOrderIds": ids})
    log("발주확인", r.status_code, r.text[:200])
    now = dt.datetime.now(KST).isoformat(timespec="milliseconds")
    for method in ("NOTHING", "DIRECT_DELIVERY"):
        body = {"dispatchProductOrders": [{"productOrderId": i, "deliveryMethod": method, "dispatchDate": now} for i in ids]}
        r = c.req("POST", "/v1/pay-order/seller/product-orders/dispatch", json=body)
        ok = r.status_code == 200 and not ((r.json().get("data") or {}).get("failProductOrderInfos") if r.headers.get("content-type", "").startswith("application/json") else False)
        log("발송처리", method, r.status_code, r.text[:300])
        if ok:
            return True
    return False


# ── 2) 품절 ──
def sync_stock(c, key, cat, st):
    today = dt.datetime.now(KST).date()
    res = post_intake(key, {"source": "ss_reservations"}).get("items") or []
    booked = {}
    for r in res:
        booked.setdefault((r["branch"], str(r["use_date"])), set()).add(r["pkg"])
    changed = 0
    for p in cat["products"]:
        o = str(p["origin"])
        r = c.req("GET", f"/v2/products/origin-products/{o}")
        if r.status_code != 200:
            log("상품 조회 실패", o, r.status_code, r.text[:150]); continue
        body = r.json()
        da = body["originProduct"]["detailAttribute"]
        combos = da["optionInfo"]["optionCombinations"]
        closed = set(st["closed"].get(o, []))
        upd = []
        # 날짜 옵션: 캘린더(스클 iCal + 예약)에 막힌 날 0, 비어 있는 미래 날짜 1 — 바베큐·인원 같은 2·3단 옵션도 날짜 기준으로 같이 맞춤
        for cb in combos:
            d = parse_date(cb.get("optionName1"), today)
            if not d:
                continue
            pk = p["pkg"] or parse_pkg(cb.get("optionName2"))
            busy = pk in booked.get((p["branch"], d), set())  # 서버가 겹치는 패키지까지 펼쳐서 줌
            want = 0 if (busy or d < today.isoformat()) else 1
            oid = str(cb["id"])
            if want == 0 and busy: closed.add(oid)
            else: closed.discard(oid)
            if int(cb.get("stockQuantity", 0)) != want and (cb.get("usable", True) is not False):
                cb["stockQuantity"] = want; upd.append(cb)
        # 추가상품(바베큐 이용·인원 추가 등)은 재고 때문에 품절로 보이지 않게 넉넉히
        sup = ((da.get("supplementProductInfo") or {}).get("supplementProducts")) or []
        fixed_sup = 0
        for sp in sup:
            if sp.get("usable", True) and int(sp.get("stockQuantity", 0)) < 500:
                sp["stockQuantity"] = 9999; fixed_sup += 1
        if fixed_sup:
            upd.append({"optionName1": f"추가상품 {fixed_sup}개 재고 9999", "stockQuantity": 9999})
        if not upd:
            st["closed"][o] = sorted(closed); continue
        body["originProduct"]["stockQuantity"] = max(1, sum(int(x.get("stockQuantity", 0)) for x in combos))
        w = c.req("PUT", f"/v2/products/origin-products/{o}", json={"originProduct": body["originProduct"], "smartstoreChannelProduct": body.get("smartstoreChannelProduct")})
        if w.status_code in (200, 204):
            st["closed"][o] = sorted(closed); changed += len(upd)
            log("품절 반영", p["branch"], p["pkg"], p["kind"], [(x.get("optionName1"), x["stockQuantity"]) for x in upd])
        else:
            log("품절 저장 실패", o, w.status_code, w.text[:300])
    return changed


def once(c, key, cat):
    st = load_state()
    before = copy.deepcopy(st)
    try:
        sync_orders(c, key, cat, st)
    except Exception as e:
        log("주문 오류", e)
        st = before  # 중간에 끊기면 읽은 위치를 되돌려 다음 분에 같은 주문을 다시 봄 (주문 누락 방지)
    save_state(st)
    if time.time() - st.get("stock_at", 0) > 55:
        try:
            sync_stock(c, key, cat, st)
            st["stock_at"] = time.time()
        except Exception as e:
            log("품절 오류", e)
        save_state(st)


def main():
    e = env()
    cat = json.load(open(os.path.join(HERE, "products.json"), encoding="utf-8"))
    cat["by_channel"] = {str(p["channel"]): p for p in cat["products"]}
    for p in cat["old"]:
        cat["by_channel"][str(p["channel"])] = {"branch": p["branch"]}
    c = Commerce(e["COMMERCE_CLIENT_ID"], e["COMMERCE_CLIENT_SECRET"])
    if "--test" in sys.argv:
        c.token(); log("커머스API 연결 OK")
        print(json.dumps(post_intake(e["SS_KEY"], {"source": "ss_reservations"}))[:120]); return
    if "--loop" not in sys.argv:
        once(c, e["SS_KEY"], cat); return
    log("시작")
    while True:
        t = time.time()
        try:
            once(c, e["SS_KEY"], cat)
        except Exception:
            log("오류", traceback.format_exc()[-400:])
        time.sleep(max(5, 60 - (time.time() - t)))


if __name__ == "__main__":
    main()
