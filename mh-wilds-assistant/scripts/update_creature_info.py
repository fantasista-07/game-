#!/usr/bin/env python3
"""
Fetches MH Wilds environmental creature location data via Gemini with Google Search.
Saves to mhwilds/wilds-high-rank-checklist/data/creature-info.json.
"""
import json
import os
import re
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

OUTPUT = Path(__file__).parent.parent.parent / "mhwilds/wilds-high-rank-checklist/data/creature-info.json"
JST = timezone(timedelta(hours=9))
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_MODELS = ["gemini-2.0-flash", "gemini-1.5-flash"]
GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


def call_gemini_search(prompt: str) -> str | None:
    """Call Gemini with Google Search grounding."""
    if not GEMINI_API_KEY:
        print("GEMINI_API_KEY not set")
        return None

    for model in GEMINI_MODELS:
        tools = [{"google_search": {}}] if "2.0" in model else \
                [{"google_search_retrieval": {"dynamic_retrieval_config": {"mode": "MODE_DYNAMIC"}}}]
        payload = json.dumps({
            "contents": [{"parts": [{"text": prompt}]}],
            "tools": tools,
        }).encode("utf-8")
        req = urllib.request.Request(
            f"{GEMINI_BASE}/{model}:generateContent?key={GEMINI_API_KEY}",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = json.loads(r.read().decode("utf-8"))
            candidates = data.get("candidates", [])
            if candidates:
                return candidates[0]["content"]["parts"][0]["text"]
        except urllib.error.HTTPError as e:
            print(f"  Gemini {model} HTTP {e.code}")
            if e.code in (404, 400):
                continue
            break
        except Exception as e:
            print(f"  Gemini {model} error: {e}")
            break
    return None


def parse_creature_json(text: str) -> dict:
    """Extract creatures dict from Gemini response text."""
    for pattern in [r'```json\s*([\s\S]*?)\s*```', r'(\{[\s\S]*"creatures"[\s\S]*\})']:
        m = re.search(pattern, text)
        if m:
            try:
                return json.loads(m.group(1))
            except json.JSONDecodeError:
                pass
    try:
        return json.loads(text.strip())
    except json.JSONDecodeError:
        return {}


def main() -> None:
    print("Searching for MH Wilds environmental creature locations...")

    prompt = (
        "モンスターハンターワイルズに登場する全ての環境生物（捕獲できる小動物・昆虫・魚以外の生物）について調べてください。\n"
        "各環境生物の以下の情報をまとめてください:\n"
        "- 名前（日本語）\n"
        "- 生息するフィールド名と具体的なエリア番号（例: 大社跡 エリア7）\n"
        "- 出現条件（時間帯・天候など、わかる場合）\n\n"
        "捕獲対象の環境生物（バウンティで捕獲を求められる種類）を優先してください。\n\n"
        "必ず以下のJSON形式のみで回答してください（他のテキスト不要）:\n"
        '{"creatures": [{"name": "プレミアジュエルコガネ", "locations": ["大社跡 エリア7", "砂原 エリア3"], "notes": "砂地に生息。朝・昼に出現しやすい"}]}'
    )

    text = call_gemini_search(prompt)
    if not text:
        print("Failed to get response from Gemini")
        return

    parsed = parse_creature_json(text)
    creatures_list = parsed.get("creatures", [])
    if not creatures_list:
        print(f"No creatures found in response:\n{text[:500]}")
        return

    print(f"Found {len(creatures_list)} creatures")

    # 既存データとマージ（手動で追加した情報を保護）
    existing_map: dict[str, dict] = {}
    if OUTPUT.exists():
        try:
            existing = json.loads(OUTPUT.read_text(encoding="utf-8"))
            existing_map = existing.get("creatures", {})
        except Exception as e:
            print(f"Could not load existing data: {e}")

    creatures_map = dict(existing_map)
    for c in creatures_list:
        name = c.get("name", "").strip()
        if not name:
            continue
        # 既存データを上書き（新しい検索結果を優先）
        creatures_map[name] = {
            "locations": c.get("locations", []),
            "notes": c.get("notes", ""),
        }

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    output = {
        "updated_at": datetime.now(JST).isoformat(),
        "creatures": creatures_map,
    }
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved {len(creatures_map)} creatures to {OUTPUT}")


if __name__ == "__main__":
    main()
