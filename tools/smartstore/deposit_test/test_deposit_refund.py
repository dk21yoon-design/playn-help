import deposit_refund as d


class Fake:
    def __init__(s, mode="ok", **o):
        s.o = {"id": "A", "status": "PAYED", "claim": None, "quantity": 200, "unit_price": 1000, "cancelled": 0, **o}; s.mode, s.calls = mode, []
    def get(s, i): return dict(s.o)
    def cancel(s, i, n, r):
        s.calls.append((i, n, r))
        if s.mode == "reject": raise RuntimeError("취소 거절")
        if s.mode != "pending": s.o.update(cancelled=n, claim="CANCEL_DONE")
        else: s.o.update(cancelled=n, claim="CANCEL_REQUEST")
        if s.mode == "timeout": raise RuntimeError("응답 끊김")


def S(**k):
    return {"deposit_order": "A", "refund": 190000, "status": "submitted", "flags": [], "checkout_at": "t", "refund_requested_at": "t", "paid_at": None, **k}


CASES = [  # 이름, 정산, 주문, 기대 결과, 기대 취소 수량(없으면 요청 0번)
    ("차감 1만원 → 190개 취소", S(), Fake(), "done", 190),
    ("차감 없음 → 200개 전부", S(refund=200000), Fake(), "done", 200),
    ("환급 0원 → 취소 안 함", S(refund=0), Fake(), "nothing", None),
    ("손님 요청 기록 없음", S(refund_requested_at=None), Fake(), "hold", None),
    ("확인 필요 표시 있음", S(status="hold", flags=["파손"]), Fake(), "hold", None),
    ("퇴실 정산 전", S(checkout_at=None), Fake(), "hold", None),
    ("이미 계좌로 환급함", S(status="paid", paid_at="t"), Fake(), "hold", None),
    ("20만원 넘는 환급", S(refund=210000), Fake(), "hold", None),
    ("마이너스 환급", S(refund=-1000), Fake(), "hold", None),
    ("1,000원 단위 아님", S(refund=53540), Fake(), "hold", None),
    ("다른 예약의 주문", S(deposit_order="B"), Fake(), "hold", None),
    ("결제 수량이 다름", S(), Fake(quantity=100), "hold", None),
    ("이미 취소한 주문(두 번 환급 방지)", S(), Fake(claim="CANCEL_DONE", cancelled=190), "hold", None),
    ("구매확정된 주문", S(), Fake(status="PURCHASE_DECIDED"), "hold", None),
    ("응답 끊겼지만 취소됨", S(), Fake("timeout"), "done", 190),
    ("네이버가 거절", S(), Fake("reject"), "hold", 190),
    ("승인 대기로 멈춤", S(), Fake("pending"), "hold", 190),
]
bad = 0
for name, s, api, want, n in CASES:
    got = d.run(s, api, dry_run=False)
    ok = got["result"] == want and [c[1] for c in api.calls] == ([] if n is None else [n])
    bad += not ok
    print("통과" if ok else "실패", "|", name, "|", got)
a = Fake(); r = d.run(S(), a); ok = r["result"] == "dry_run" and not a.calls; bad += not ok
print("통과" if ok else "실패", "| 기본값은 실제 요청 0번 |", r)
a = Fake(quantity=10); r = d.run(S(refund=9000), a, dry_run=False, qty=10); ok = r["result"] == "done" and a.calls[0][1] == 9; bad += not ok
print("통과" if ok else "실패", "| 1만원 시험(10개 중 9개) |", r)
print("실패", bad, "건 / 전체", len(CASES) + 2); raise SystemExit(bad > 0)
