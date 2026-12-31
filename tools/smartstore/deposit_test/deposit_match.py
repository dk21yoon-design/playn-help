#!/usr/bin/env python3
"""체크인 때 낸 보증금 주문이 예약자 것인지 확인 (시험판 · 연결 안 됨)

기준은 캡처가 아니라 우리 스마트스토어 주문내역이다. 캡처는 이름이나 번호가 다를 때 주문번호를 찾는 용도로만 쓴다.
pass 체크인 통과 / capture 주문 화면 캡처 요청 / owner 사장님 확인 / unpaid 결제 없음
"""
import re
QTY, UNIT = 200, 1000


def phone(x):
    d = re.sub(r"\D", "", str(x or ""))
    return "0" + d[2:] if d.startswith("82") else d


def name(x): return re.sub(r"[^가-힣a-z]", "", str(x or "").lower())


def usable(o, used):
    return o.get("status") == "PAYED" and not o.get("claim") and o.get("quantity") == QTY and o.get("unit_price") == UNIT and o["id"] not in used


def match(guest, orders, used=(), capture=None):
    p, n = phone(guest.get("phone")), name(guest.get("name"))
    ok = [o for o in orders if usable(o, used)]
    both, one = [], []
    for o in ok:
        sp = bool(p) and phone(o.get("tel")) == p
        sn = bool(n) and name(o.get("name")) == n
        if sp and sn: both.append(o)
        elif sp or sn: one.append(o)
    if len(both) == 1: return "pass", both[0]["id"], "이름·번호 일치"
    if len(both) > 1: return "owner", None, "같은 손님 보증금 결제가 2건 이상"
    if capture is None:
        return ("capture", None, "이름이나 번호가 달라서 주문 화면 캡처 필요") if ok else ("unpaid", None, "보증금 결제가 아직 없음")
    no = re.sub(r"\D", "", str(capture.get("order_no") or ""))
    hit = [o for o in ok if no and no in (o["id"], o.get("order_id"))]
    if len(hit) != 1: return "owner", None, "캡처의 주문번호가 우리 주문내역에 없음"
    if hit[0] in one: return "pass", hit[0]["id"], "주문번호 일치, 이름·번호 중 하나 일치"
    return "owner", hit[0]["id"], "주문은 있지만 이름·번호가 모두 다름 (일행이 대신 결제했는지 확인)"
