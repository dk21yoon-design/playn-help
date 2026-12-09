#!/usr/bin/env python3
"""스마트스토어 새 상품 18개 대표 이미지 교체 (2026-12-09, 썸네일 v2: 지점별 PC 사진 · 패키지 색 · 평일/주말 배지)
실행 (사장님 PC WSL, ~/playn-ss 에서): python3 set_thumbs.py [--only 홍대루프탑점:night:D] [--dry]
이미지: playn-media/reels/ss_thumb_v2/<branch>_<pkg>_<kind>.jpg  → 커머스API 이미지 업로드 → 대표 이미지 교체.
바꾸기 전 대표 이미지 주소는 thumbs_backup.json 에 남긴다 (되돌리기용)."""
import json, os, sys, requests
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ss_sync import Commerce, env, API  # noqa
BASE = "https://bjrgtoyjrggxmdexnwib.supabase.co/storage/v1/object/public/playn-media/reels/ss_thumb_v2/"
SLUG = {"홍대루프탑점": "hongdae", "연남루프탑점": "yeonnam", "연트럴파크점": "yeontral"}
HERE = os.path.dirname(os.path.abspath(__file__))

def main():
    e = env(); c = Commerce(e["COMMERCE_CLIENT_ID"], e["COMMERCE_CLIENT_SECRET"])
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    dry = "--dry" in sys.argv
    prods = json.load(open(os.path.join(HERE, "products.json")))["products"]
    bk_path = os.path.join(HERE, "thumbs_backup.json")
    bk = json.load(open(bk_path)) if os.path.exists(bk_path) else {}
    for p in prods:
        key = f'{p["branch"]}:{p["pkg"]}:{p["kind"]}'
        if only and key != only: continue
        name = f'{SLUG[p["branch"]]}_{p["pkg"]}_{p["kind"]}.jpg'
        img = requests.get(BASE + name, timeout=30); img.raise_for_status()
        g = c.req("GET", f'/v2/products/origin-products/{p["origin"]}')
        if g.status_code != 200: print("GET 실패", key, g.status_code, g.text[:200]); continue
        body = g.json(); op = body["originProduct"]
        old = (((op.get("images") or {}).get("representativeImage")) or {}).get("url")
        if dry: print("dry", key, old); continue
        tok = c.token()
        u = requests.post(API + "/v1/product-images/upload", headers={"Authorization": "Bearer " + tok},
                          files={"imageFiles": (name, img.content, "image/jpeg")}, timeout=60)
        if u.status_code != 200: print("업로드 실패", key, u.status_code, u.text[:200]); continue
        url = u.json()["images"][0]["url"]
        bk.setdefault(str(p["origin"]), old); json.dump(bk, open(bk_path, "w"), ensure_ascii=False, indent=1)
        op.setdefault("images", {})["representativeImage"] = {"url": url}
        w = c.req("PUT", f'/v2/products/origin-products/{p["origin"]}', json={"originProduct": op, "smartstoreChannelProduct": body.get("smartstoreChannelProduct")})
        print("OK" if w.status_code in (200, 204) else f"PUT 실패 {w.status_code} {w.text[:300]}", key, url)

if __name__ == "__main__":
    main()
