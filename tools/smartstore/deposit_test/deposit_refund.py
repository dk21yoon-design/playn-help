#!/usr/bin/env python3
"""보증금 상품 부분취소 (시험판 · 실제 연결 안 됨)

보증금 20만원 = 1,000원 상품 200개. 퇴실 정산이 끝나면 환급액만큼 수량을 부분취소한다.
ss_sync.py에서 부르지 않는다. 네이버 답변 + 1만원 시험(10개 결제 → 9개 취소) 통과 후에만 연결한다.
기본은 dry_run=True: 취소 요청을 보내지 않고 계획만 돌려준다.
"""
UNIT = 1000
QTY = 200
# 구매 의사 취소. 손님이 환급 요청 버튼을 눌러 기록이 있을 때만 쓴다. 코드값은 1만원 시험 때 실제 응답으로 확인할 것
REASON = "INTENT_CHANGED"
CANCELABLE = {"PAYED"}  # 발송처리 전만. 배송중·구매확정이면 사람이 본다


def plan(settle, order, unit=UNIT, qty=QTY):
    """(수량, 보류 사유들). 사유가 하나라도 있으면 취소하지 않고 사장님께 넘긴다"""
    hold = []
    refund = settle.get("refund")
    if not settle.get("checkout_at"): hold.append("퇴실 정산 전")
    if not settle.get("refund_requested_at"): hold.append("손님 환급 요청 기록 없음")
    if settle.get("paid_at") or settle.get("status") == "paid": hold.append("이미 환급 완료")
    if settle.get("status") != "submitted": hold.append(f"정산 상태 {settle.get('status')}")
    if settle.get("flags"): hold.append("확인 필요: " + " / ".join(settle["flags"]))
    if not settle.get("deposit_order") or settle.get("deposit_order") != order.get("id"): hold.append("보증금 주문이 이 예약과 안 맞음")
    if type(refund) is not int or refund < 0 or refund > unit * qty: hold.append(f"환급액 이상 {refund}")
    elif refund % unit: hold.append(f"{unit:,}원 단위가 아님 {refund:,}")
    if order.get("quantity") != qty or order.get("unit_price") != unit: hold.append("결제 수량·단가가 보증금 상품과 다름")
    if order.get("status") not in CANCELABLE: hold.append(f"주문 상태 {order.get('status')}")
    if order.get("claim"): hold.append("이미 진행 중이거나 끝난 취소가 있음")
    return (0 if hold else refund // unit), hold


def run(settle, api, dry_run=True, unit=UNIT, qty=QTY):
    order = api.get(settle.get("deposit_order"))
    n, hold = plan(settle, order, unit, qty)
    if hold: return {"result": "hold", "why": hold}
    if n == 0: return {"result": "nothing", "qty": 0}
    if dry_run: return {"result": "dry_run", "qty": n, "amount": n * unit}
    try:
        api.cancel(order["id"], n, REASON)
    except Exception as e:  # 응답이 끊겨도 취소는 됐을 수 있다. 다시 보내지 않고 조회로만 판단
        err = str(e)
    else:
        err = None
    after = api.get(order["id"])
    if after.get("cancelled") == n and after.get("claim") == "CANCEL_DONE":
        return {"result": "done", "qty": n, "amount": n * unit}
    return {"result": "hold", "why": ["취소 결과 확인 필요" + (f" ({err})" if err else "")]}


class CommerceApi:
    """ss_sync.Commerce를 감싼다. 응답 필드는 1만원 시험 때 실제 값과 맞춰 볼 것"""
    BASE = "/v1/pay-order/seller/product-orders"

    def __init__(self, commerce): self.c = commerce

    def get(self, pid):
        r = self.c.req("POST", self.BASE + "/query", json={"productOrderIds": [pid]})
        if r.status_code != 200: raise RuntimeError(f"조회 {r.status_code}")
        rows = r.json().get("data") or []
        if not rows: raise RuntimeError("주문 없음")
        row = rows[0]; po = row["productOrder"]
        cur = (row.get("currentClaim") or {}).get("cancel") or row.get("cancel") or {}
        first = po.get("initialQuantity") or po.get("quantity")
        return {"id": str(po["productOrderId"]), "status": po.get("productOrderStatus"), "claim": po.get("claimStatus"),
                "quantity": first, "unit_price": po.get("unitPrice"), "cancelled": cur.get("requestQuantity") or 0}

    def cancel(self, pid, n, reason):
        r = self.c.req("POST", f"{self.BASE}/{pid}/claim/cancel/request", json={"cancelReason": reason, "cancelQuantity": n})
        if r.status_code != 200: raise RuntimeError(f"취소 {r.status_code}")
        d = r.json().get("data") or {}
        if d.get("failProductOrderInfos"): raise RuntimeError("취소 거절")
