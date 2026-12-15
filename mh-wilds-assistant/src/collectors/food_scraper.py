"""
食材マスターデータ収集。game8からスクレイピング、失敗時はフォールバックデータを使用。
GitHub Actions上での実行を想定（社内MenloネットワークはHTTPS接続をブロックする場合あり）。
"""
import json
import re
from datetime import datetime, timezone
from pathlib import Path

try:
    import requests
    from bs4 import BeautifulSoup
    HAS_REQUESTS = True
except ImportError:
    HAS_REQUESTS = False

BASE_DIR = Path(__file__).parent.parent.parent
OUTPUT_PATH = BASE_DIR / "data" / "master" / "ingredients.json"

BROWSER_UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

# game8 食材一覧ページ（上位食材・食事スキル情報）
GAME8_FOOD_URLS = [
    "https://game8.jp/mhwilds/675136",
    "https://game8.jp/mhwilds/672494",
]

FALLBACK_INGREDIENTS = [
    # --- 肉類 ---
    {"id": "meat_01", "name": "上質な肉", "category": "肉類", "skills": [{"name": "体力【大】", "level": 1}], "source": "fallback"},
    {"id": "meat_02", "name": "特上肉", "category": "肉類", "skills": [{"name": "攻撃力アップ【小】", "level": 1}], "source": "fallback"},
    {"id": "meat_03", "name": "ジューシーな肉", "category": "肉類", "skills": [{"name": "体力【大】", "level": 2}], "source": "fallback"},
    # --- 魚類 ---
    {"id": "fish_01", "name": "上質な魚", "category": "魚類", "skills": [{"name": "スタミナ急速回復", "level": 1}], "source": "fallback"},
    {"id": "fish_02", "name": "オオナマズ", "category": "魚類", "skills": [{"name": "スタミナ急速回復", "level": 2}], "source": "fallback"},
    # --- 野菜類 ---
    {"id": "veg_01", "name": "コンガ芋", "category": "野菜類", "skills": [{"name": "防御力アップ【小】", "level": 1}], "source": "fallback"},
    {"id": "veg_02", "name": "ハチミツ", "category": "野菜類", "skills": [{"name": "体力最大値アップ", "level": 1}], "source": "fallback"},
    {"id": "veg_03", "name": "ハーブ", "category": "野菜類", "skills": [{"name": "回復量アップ", "level": 1}], "source": "fallback"},
    # --- 穀物類 ---
    {"id": "grain_01", "name": "ストーンライス", "category": "穀物類", "skills": [{"name": "耐暑耐寒", "level": 1}], "source": "fallback"},
    {"id": "grain_02", "name": "古代小麦", "category": "穀物類", "skills": [{"name": "体力最大値アップ", "level": 1}], "source": "fallback"},
    # --- 乳製品 ---
    {"id": "dairy_01", "name": "コンガチーズ", "category": "乳製品", "skills": [{"name": "防御力アップ【大】", "level": 1}], "source": "fallback"},
    # --- 調味料 ---
    {"id": "seasoning_01", "name": "ゴッコオイル", "category": "調味料", "skills": [{"name": "攻撃力アップ【大】", "level": 1}], "source": "fallback"},
    {"id": "seasoning_02", "name": "砂漠の岩塩", "category": "調味料", "skills": [{"name": "耐性強化", "level": 1}], "source": "fallback"},
    # --- きのこ類 ---
    {"id": "mushroom_01", "name": "マンドラゴラ", "category": "きのこ類", "skills": [{"name": "毒無効", "level": 1}], "source": "fallback"},
    {"id": "mushroom_02", "name": "ネムリ茸", "category": "きのこ類", "skills": [{"name": "睡眠無効", "level": 1}], "source": "fallback"},
]

FALLBACK_MEAL_PURPOSES = [
    {"purpose": "攻撃力重視", "description": "攻撃力アップ系食材を中心に組み合わせる", "key_skills": ["攻撃力アップ【大】", "攻撃力アップ【小】"]},
    {"purpose": "防御力重視", "description": "防御力アップ系食材を中心に組み合わせる", "key_skills": ["防御力アップ【大】", "防御力アップ【小】"]},
    {"purpose": "生存性重視", "description": "体力最大値・回復量アップを優先", "key_skills": ["体力最大値アップ", "回復量アップ", "体力【大】"]},
    {"purpose": "スタミナ管理", "description": "スタミナ系スキルを中心に", "key_skills": ["スタミナ急速回復"]},
    {"purpose": "耐性強化", "description": "状態異常・属性耐性を上げる", "key_skills": ["耐性強化", "毒無効", "睡眠無効"]},
    {"purpose": "素材収集・採取向け", "description": "採取量増加・レア度アップ系スキルを優先", "key_skills": ["採取量アップ", "幸運"]},
]


def scrape_game8(url: str) -> list[dict] | None:
    if not HAS_REQUESTS:
        return None
    try:
        resp = requests.get(url, headers={"User-Agent": BROWSER_UA}, timeout=15)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")

        ingredients = []
        # game8のテーブル形式を想定
        for table in soup.select("table"):
            rows = table.select("tr")
            headers = [th.get_text(strip=True) for th in rows[0].select("th")] if rows else []
            if not any(k in headers for k in ["食材名", "素材名", "名前"]):
                continue
            for row in rows[1:]:
                cells = [td.get_text(strip=True) for td in row.select("td")]
                if len(cells) >= 2:
                    ingredients.append({
                        "name": cells[0],
                        "effect": cells[1] if len(cells) > 1 else "",
                        "category": cells[2] if len(cells) > 2 else "不明",
                        "source": "game8",
                        "source_url": url,
                    })

        return ingredients if ingredients else None
    except Exception as e:
        print(f"  [food_scraper] game8スクレイピング失敗 ({url}): {e}")
        return None


def collect() -> dict:
    print("[food_scraper] 食材データ収集開始")
    ingredients = None

    for url in GAME8_FOOD_URLS:
        print(f"  → {url} を試行")
        ingredients = scrape_game8(url)
        if ingredients:
            print(f"  game8から {len(ingredients)} 件取得")
            break

    if not ingredients:
        print("  game8取得失敗 → フォールバックデータを使用")
        ingredients = FALLBACK_INGREDIENTS
        data_source = "fallback"
    else:
        data_source = "game8"

    output = {
        "schema_version": "1",
        "fetched_at": datetime.now(tz=timezone.utc).isoformat(),
        "data_source": data_source,
        "ingredient_count": len(ingredients),
        "ingredients": ingredients,
        "meal_purposes": FALLBACK_MEAL_PURPOSES,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print(f"  保存: {OUTPUT_PATH} ({len(ingredients)} 件)")
    return output


if __name__ == "__main__":
    result = collect()
    print(f"\n完了: {result['ingredient_count']} 件 (source: {result['data_source']})")
