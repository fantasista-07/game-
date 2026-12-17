"""
配信バウンティスクショのアイテムアイコン識別テスト（kind+colorアプローチ）
使い方: python3 test/ocr_bounty_items_test.py
（APIキーは実行時に対話入力、または GEMINI_API_KEY 環境変数で渡す）
"""
import base64
import getpass
import json
import os
import ssl
from collections import defaultdict
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen, Request
from urllib.error import HTTPError

# macOS の Python は証明書ストアが別なのでテスト用に検証スキップ
_SSL_CTX = ssl.create_default_context()
_SSL_CTX.check_hostname = False
_SSL_CTX.verify_mode = ssl.CERT_NONE

GEMINI_MODEL = "gemini-3.5-flash-lite"
GEMINI_ENDPOINT = (
    "https://generativelanguage.googleapis.com/v1beta/models"
    "/{model}:generateContent?key={key}"
)

SCREENSHOTS = [
    "/private/tmp/claude-502/-Users-iwata-Dropbox------/55529a72-563f-437e-91b3-cb9a1cae1319/images/32.png",
    "/private/tmp/claude-502/-Users-iwata-Dropbox------/55529a72-563f-437e-91b3-cb9a1cae1319/images/33.png",
    "/private/tmp/claude-502/-Users-iwata-Dropbox------/55529a72-563f-437e-91b3-cb9a1cae1319/images/34.png",
    "/private/tmp/claude-502/-Users-iwata-Dropbox------/55529a72-563f-437e-91b3-cb9a1cae1319/images/35.png",
]

RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "category": {"type": "STRING"},
        "remaining_time": {"type": "STRING"},
        "conditions": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "text": {"type": "STRING"},
                    "pts": {"type": "INTEGER"},
                    "rewards": {
                        "type": "ARRAY",
                        "items": {
                            "type": "OBJECT",
                            "properties": {
                                "icon_kind": {"type": "STRING"},
                                "icon_color": {"type": "STRING"},
                                "count": {"type": "INTEGER"},
                                "text_name": {"type": "STRING"},
                            },
                            "required": ["icon_kind", "icon_color", "count"],
                        },
                    },
                },
                "required": ["text", "pts", "rewards"],
            },
        },
    },
    "required": ["category", "conditions"],
}

PROMPT = """これはモンスターハンターワイルズの配信バウンティ画面のスクリーンショットです。

以下の情報を日本語で抽出してください：
1. カテゴリ名（調査協力：〇〇）
2. 残り期間
3. 各条件のテキスト・pts・報酬アイテムリスト

報酬アイテムの識別ルール：
- 右パネルの各スロットについて、アイコンの種類（icon_kind）と色（icon_color）を識別してください
- icon_kind の例: "armor-sphere"（鎧玉系）, "certificate"（証・券系）, "ore"（鉱石系）, "monster-part"（モンスター素材）など
- icon_color の例: "orange", "blue", "purple", "red", "green", "yellow", "white", "gray"
- アイテム名がテキストで読める場合は text_name に記入してください（アイコンのみなら空文字）
- count はアイテム個数（右下の数字）
"""


def fetch_icon_map() -> dict[str, list[str]]:
    """mhdb.io からアイテム一覧を取得し icon_kind:icon_color → [name] のマップを作る"""
    req = Request("https://wilds.mhdb.io/ja/items", headers={"User-Agent": "mh-wilds-assistant/1.0"})
    with urlopen(req, timeout=15) as r:
        items = json.loads(r.read())

    icon_map: dict[str, list[str]] = defaultdict(list)
    for item in items:
        icon = item.get("icon") or {}
        kind = icon.get("kind", "")
        color = icon.get("color", "")
        if kind and color:
            icon_map[f"{kind}:{color}"].append(item["name"])

    return dict(icon_map)


def resolve_icon(kind: str, color: str, icon_map: dict[str, list[str]]) -> str:
    """kind+color から候補を絞ってアイテム名表記を返す"""
    key = f"{kind}:{color}"
    candidates = icon_map.get(key, [])
    if not candidates:
        # kindだけで絞り込む
        kind_candidates = [v for k, v in icon_map.items() if k.startswith(f"{kind}:")]
        all_names = [n for names in kind_candidates for n in names]
        if all_names:
            return f"[{kind}系（色不明）]"
        return f"[不明: {kind}:{color}]"
    if len(candidates) == 1:
        return candidates[0]
    if len(candidates) <= 3:
        return " or ".join(candidates)
    return f"[{kind}系（{color}）]"


def call_gemini(image_path: str, api_key: str) -> dict | None:
    with open(image_path, "rb") as f:
        b64 = base64.standard_b64encode(f.read()).decode()

    body = {
        "contents": [{
            "parts": [
                {"inlineData": {"mimeType": "image/png", "data": b64}},
                {"text": PROMPT},
            ]
        }],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": RESPONSE_SCHEMA,
        },
    }

    url = GEMINI_ENDPOINT.format(model=GEMINI_MODEL, key=quote(api_key, safe=""))
    print(f"  → {url.split('?')[0]}")
    req = Request(
        url,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urlopen(req, timeout=60, context=_SSL_CTX) as r:
            data = json.loads(r.read())
    except HTTPError as e:
        body_text = e.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"HTTP {e.code}: {body_text[:300]}")

    text = data["candidates"][0]["content"]["parts"][0]["text"]
    return json.loads(text)


def main():
    api_key = os.environ.get("GEMINI_API_KEY") or getpass.getpass("Gemini API キーを入力してください: ")

    print("アイコンマップを取得中...")
    icon_map = fetch_icon_map()
    print(f"  {len(icon_map)}種のkind:colorを取得")

    for path in SCREENSHOTS:
        if not Path(path).exists():
            print(f"\nスキップ（ファイルなし）: {path}")
            continue

        print(f"\n{'='*60}")
        print(f"解析: {Path(path).name}")
        print("="*60)

        try:
            result = call_gemini(path, api_key)
            print(f"カテゴリ: {result.get('category')}")
            print(f"残り期間: {result.get('remaining_time')}")
            for cond in result.get("conditions", []):
                print(f"\n  [{cond['pts']}pts] {cond['text']}")
                for r in cond.get("rewards", []):
                    text_name = r.get("text_name", "")
                    if text_name:
                        name = text_name
                        src = "テキスト"
                    else:
                        name = resolve_icon(r.get("icon_kind", ""), r.get("icon_color", ""), icon_map)
                        src = f"アイコン {r.get('icon_kind')}:{r.get('icon_color')}"
                    print(f"    - {name} ×{r['count']}  ({src})")
        except Exception as e:
            print(f"エラー: {e}")


if __name__ == "__main__":
    main()
