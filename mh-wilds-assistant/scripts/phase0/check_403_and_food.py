"""
Phase 0 追加調査: 403原因調査 + 食事データ取得先調査
実行: python3 scripts/phase0/check_403_and_food.py
"""
import json
import re
import sys
import urllib.request
import urllib.error
import urllib.parse

BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "ja,en-US;q=0.9,en;q=0.8",
    "Accept-Encoding": "gzip, deflate, br",
}

def fetch(url, headers=None, method="GET", data=None, label=""):
    req = urllib.request.Request(url, headers=headers or {}, method=method, data=data)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            body = r.read()
            try:
                body = body.decode("utf-8")
            except Exception:
                body = body.decode("latin-1", errors="replace")
            print(f"  [{label}] {r.status} OK — {len(body)} bytes")
            return r.status, dict(r.headers), body
    except urllib.error.HTTPError as e:
        print(f"  [{label}] {e.code} {e.reason}")
        body = e.read().decode("utf-8", errors="replace")
        return e.code, dict(e.headers), body
    except Exception as e:
        print(f"  [{label}] ERROR: {e}")
        return None, {}, ""


# ============================================================
# 1. Capcom公式 イベントクエストスケジュール
# ============================================================
print("\n" + "="*60)
print("1. Capcom公式 イベントクエストスケジュール")
print("="*60)

CAPCOM_URL = "https://info.monsterhunter.com/wilds/event-quest/ja/schedule"

# 1a. デフォルト(UA なし)
print("\n[1a] UA なし:")
code, hdrs, body = fetch(CAPCOM_URL, label="no-UA")
print(f"       Server: {hdrs.get('Server', '-')}  CF-Ray: {hdrs.get('Cf-Ray', '-')}")

# 1b. ブラウザ UA
print("\n[1b] ブラウザ UA:")
code, hdrs, body = fetch(CAPCOM_URL, headers=BROWSER_HEADERS, label="browser-UA")
if code == 200:
    # SPAかどうか: <div id="app"> や <script> のみか確認
    is_spa = bool(re.search(r'<div[^>]+id=["\']app["\']', body))
    has_quest_data = "questName" in body or "クエスト" in body or "event" in body.lower()
    print(f"       SPA構造: {is_spa} / クエストデータあり: {has_quest_data}")
    print(f"       先頭200文字: {body[:200]!r}")
elif code:
    cf_ray = hdrs.get("Cf-Ray", "-")
    print(f"       Cloudflare: {'Cf-Ray' in hdrs} / CF-Ray: {cf_ray}")

# 1c. APIエンドポイント候補
print("\n[1c] JSONエンドポイント候補を試行:")
api_candidates = [
    "https://info.monsterhunter.com/wilds/event-quest/ja/schedule.json",
    "https://info.monsterhunter.com/api/wilds/event-quest/ja",
    "https://info.monsterhunter.com/wilds/api/event-quest/ja/schedule",
]
for url in api_candidates:
    fetch(url, headers=BROWSER_HEADERS, label=url.split("/")[-1])

# ============================================================
# 2. Misskey API
# ============================================================
print("\n" + "="*60)
print("2. Misskey API")
print("="*60)

MISSKEY_BASE = "https://misskey.io"

# 2a. ユーザー情報取得
print("\n[2a] users/show (POST JSON):")
payload = json.dumps({"username": "masa80banchi"}).encode()
code, _, body = fetch(
    f"{MISSKEY_BASE}/api/users/show",
    headers={"Content-Type": "application/json", "User-Agent": BROWSER_HEADERS["User-Agent"]},
    method="POST",
    data=payload,
    label="users/show",
)
user_id = None
if code == 200:
    try:
        d = json.loads(body)
        user_id = d.get("id")
        print(f"       userId: {user_id} / name: {d.get('name')}")
    except Exception:
        print(f"       JSONパース失敗: {body[:100]}")

# 2b. ノート取得
if user_id:
    print(f"\n[2b] users/notes (userId={user_id}):")
    payload = json.dumps({"userId": user_id, "limit": 5}).encode()
    code, _, body = fetch(
        f"{MISSKEY_BASE}/api/users/notes",
        headers={"Content-Type": "application/json", "User-Agent": BROWSER_HEADERS["User-Agent"]},
        method="POST",
        data=payload,
        label="users/notes",
    )
    if code == 200:
        try:
            notes = json.loads(body)
            print(f"       取得件数: {len(notes)}")
            if notes:
                print(f"       最新投稿: {notes[0].get('text', '')[:100]!r}")
        except Exception:
            print(f"       JSONパース失敗: {body[:100]}")
else:
    print("\n[2b] userId未取得のためスキップ")

# ============================================================
# 3. 食事データ調査
# ============================================================
print("\n" + "="*60)
print("3. 食事・食材データ調査")
print("="*60)

# 3a. Wilds API 食材関連エンドポイント再調査
print("\n[3a] Wilds API 食材関連エンドポイント:")
wilds_food_endpoints = [
    "https://wilds.mhdb.io/ja/ingredients",
    "https://wilds.mhdb.io/ja/meals",
    "https://wilds.mhdb.io/ja/cooking",
    "https://wilds.mhdb.io/ja/foodskills",
    "https://wilds.mhdb.io/ja/palico-actions",
    "https://api.mhdb.io/wilds/v1/ingredients",
    "https://api.mhdb.io/wilds/v1/meals",
]
for url in wilds_food_endpoints:
    fetch(url, headers={"User-Agent": BROWSER_HEADERS["User-Agent"]}, label=url.split("/")[-1])

# 3b. game8 robots.txt
print("\n[3b] game8.jp robots.txt:")
code, _, body = fetch("https://game8.jp/robots.txt", label="robots.txt")
if code == 200:
    # Disallow行だけ抽出
    disallow = [l for l in body.splitlines() if "Disallow" in l or "Allow" in l]
    print(f"       Disallow件数: {len([l for l in disallow if 'Disallow' in l])}")
    mhwilds_rules = [l for l in disallow if "mhwilds" in l or "wilds" in l.lower()]
    print(f"       MHWilds関連ルール: {mhwilds_rules or 'なし'}")
    print(f"       Crawl-delay: {next((l for l in body.splitlines() if 'crawl-delay' in l.lower()), 'なし')}")

# 3c. game8 食材ページ
print("\n[3c] game8 食材ページ:")
food_pages = [
    "https://game8.jp/mhwilds/675136",  # 食材一覧(推定)
    "https://game8.jp/mhwilds/672494",  # 食事・料理関連(推定)
]
for url in food_pages:
    code, _, body = fetch(url, headers=BROWSER_HEADERS, label=url.split("/")[-1])
    if code == 200:
        # 食材らしきデータがあるか確認
        has_food = any(kw in body for kw in ["食材", "スキル", "効果", "ハンターランク"])
        print(f"       食材キーワードあり: {has_food} / 文字数: {len(body)}")
        # h1タグを取得
        h1 = re.findall(r"<h1[^>]*>(.*?)</h1>", body, re.DOTALL)
        if h1:
            print(f"       h1: {re.sub('<[^>]+>', '', h1[0]).strip()[:80]}")

# 3d. モンスターハンターワイルズ 非公式wiki
print("\n[3d] 非公式wiki 食材ページ候補:")
wiki_candidates = [
    "https://wikiwiki.jp/mhwilds/",
    "https://mhwilds.wiki.fc2.com/",
]
for url in wiki_candidates:
    code, hdrs, body = fetch(url, headers=BROWSER_HEADERS, label=url.split("/")[2])
    if code == 200:
        h1 = re.findall(r"<h1[^>]*>(.*?)</h1>", body, re.DOTALL)
        title = re.search(r"<title>(.*?)</title>", body)
        print(f"       title: {re.sub('<[^>]+>', '', title.group(1) if title else '').strip()[:60]}")

print("\n" + "="*60)
print("調査完了")
print("="*60)
