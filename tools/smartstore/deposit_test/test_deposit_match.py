from deposit_match import match
G = {"name": "홍길동", "phone": "010-0000-1111"}
def O(i="1", **k): return {"id": i, "order_id": "9" + i, "status": "PAYED", "claim": None, "quantity": 200, "unit_price": 1000, "name": "홍길동", "tel": "01000001111", **k}
C = [("이름·번호 일치", (G, [O()]), "pass"), ("국가번호 붙은 번호", (G, [O(tel="+82 10-0000-1111")]), "pass"), ("결제 없음", (G, []), "unpaid"),
 ("이름만 같음 → 캡처", (G, [O(tel="01099999999")]), "capture"), ("이름만 같음 + 맞는 주문번호", (G, [O(tel="01099999999")], (), {"order_no": "91"}), "pass"),
 ("친구가 결제 → 사장님", (G, [O(name="김친구", tel="01099999999")], (), {"order_no": "91"}), "owner"), ("없는 주문번호 캡처(위조)", (G, [O(tel="01099999999")], (), {"order_no": "777"}), "owner"),
 ("다른 예약에 쓴 주문 재사용", (G, [O()], ("1",)), "unpaid"), ("취소된 주문", (G, [O(claim="CANCEL_DONE")]), "unpaid"), ("수량 부족", (G, [O(quantity=100)]), "unpaid"),
 ("같은 손님 2건", (G, [O(), O("2")]), "owner"), ("동명이인 섞임", (G, [O(), O("2", tel="01099999999")]), "pass"), ("번호 없는 예약", ({"name": "홍길동", "phone": None}, [O(tel="")]), "capture"), ("주문번호 빈 캡처", (G, [O(tel="01099999999")], (), {"order_no": ""}), "owner")]
bad = 0
for t, a, w in C:
    r = match(*a); bad += r[0] != w; print("통과" if r[0] == w else "실패", "|", t, "|", r)
print("실패", bad, "/", len(C)); raise SystemExit(bad > 0)
