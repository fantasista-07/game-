#!/usr/bin/env python3
"""
Fetches event quest schedule from info.monsterhunter.com and saves as JSON.
Also enriches quests with materials/equipment info via Gemini search.
No external dependencies — uses only stdlib.
"""
import json
import os
import re
import time
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

URL = "https://info.monsterhunter.com/wilds/event-quest/ja/schedule"
GAME8_URL = "https://game8.jp/mhwilds/674407"
OUTPUT = Path(__file__).parent.parent.parent / "mhwilds/wilds-high-rank-checklist/data/event-quests.json"
JST = timezone(timedelta(hours=9))

UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_MODELS = ["gemini-2.0-flash", "gemini-1.5-flash"]
GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

# 1回のワークフロー実行で検索するクエスト数の上限
MAX_SEARCHES_PER_RUN = 5
# materials_found=false でも X日以内に検索済みならスキップ
RETRY_DAYS = 7


def fetch_html() -> str:
    req = urllib.request.Request(URL, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8")


def strip_tags(s: str) -> str:
    return re.sub(r"<[^>]+>", "", s).strip()


def _normalize_name(name: str) -> str:
    """'イベント：' / '特殊任務：' プレフィックスを除いて正規化。"""
    return re.sub(r"^(イベント[：:]|特殊任務[：:])", "", name).strip()


def fetch_game8_targets() -> dict[str, list[str]]:
    """game8.jp からクエスト名→ターゲットモンスターのマップを取得する。"""
    headers = {
        "User-Agent": UA,
        "Accept-Language": "ja,en;q=0.9",
        "Accept": "text/html,application/xhtml+xml",
        "Referer": "https://game8.jp/",
    }
    req = urllib.request.Request(GAME8_URL, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            html = r.read().decode("utf-8", errors="replace")
    except Exception as e:
        print(f"  game8 fetch failed: {e}")
        return {}

    results: dict[str, list[str]] = {}
    for tr_m in re.finditer(r"<tr[^>]*>(.*?)</tr>", html, re.DOTALL):
        block = tr_m.group(1)
        name_m = re.search(r'<b[^>]*class="a-bold"[^>]*>([^<]+)</b>', block)
        if not name_m:
            continue
        name = name_m.group(1).strip()
        if not name or name.startswith("【") or name in ("クエスト名", "ターゲット/条件", ""):
            continue
        tgt_m = re.search(
            r"【ターゲット】</b><br>(.*?)(?:<hr|</td>)",
            block, re.DOTALL
        )
        if not tgt_m:
            continue
        targets = [
            strip_tags(a).strip()
            for a in re.findall(r"<a[^>]*>([^<]+)</a>", tgt_m.group(1))
            if strip_tags(a).strip()
        ]
        if targets:
            results[_normalize_name(name)] = targets

    print(f"  game8: {len(results)}件のターゲット情報を取得")
    return results


def parse_quests(html: str) -> list[dict]:
    seen: set[str] = set()
    quests = []

    # <h3> テキストから常設/期間限定セクション境界を動的検出
    # クラス名・IDに依存しないのでページ構成変更に強い
    section_markers: list[tuple[int, str]] = []
    for m in re.finditer(r'<h3[^>]*>(.*?)</h3>', html, re.DOTALL):
        text = re.sub(r'<[^>]+>', '', m.group(1)).strip()
        if '常設' in text:
            section_markers.append((m.start(), 'permanent'))
        elif '期間限定' in text:
            section_markers.append((m.start(), 'limited'))

    # tableTitle テキストからクエスト種別を動的検出（チャレンジ/イベントクエスト）
    table_type_markers: list[tuple[int, str]] = []
    for m in re.finditer(r'class="tableTitle[^"]*"[^>]*>(.*?)</div>', html, re.DOTALL):
        text = re.sub(r'<[^>]+>', '', m.group(1)).strip()
        qtype = 'challenge' if 'チャレンジ' in text else 'event'
        table_type_markers.append((m.start(), qtype))

    if not section_markers:
        print("  WARNING: セクション見出し（<h3>常設配信/期間限定配信）が検出できませんでした。構造変更の可能性があります。")
    if not table_type_markers:
        print("  WARNING: tableTitle が検出できませんでした。構造変更の可能性があります。")

    def get_last(markers: list[tuple[int, str]], pos: int, default: str) -> str:
        result = default
        for m_pos, m_val in markers:
            if m_pos < pos:
                result = m_val
        return result

    for row_m in re.finditer(r"<tr\b[^>]*>(.*?)</tr>", html, re.DOTALL):
        row = row_m.group(1)

        if not re.search(r'<td[^>]*class="level"', row):
            continue

        level_m = re.search(r'<td[^>]*class="level"[^>]*><span>(.*?)</span>', row)
        level = level_m.group(1).strip() if level_m else ""

        name_m = re.search(
            r'<div[^>]*class="title"[^>]*>.*?</div>\s*<span[^>]*>(.*?)</span>',
            row, re.DOTALL
        )
        if not name_m:
            continue
        name = strip_tags(name_m.group(1)).strip()
        if not name or name in seen:
            continue
        seen.add(name)

        is_challenge = get_last(table_type_markers, row_m.start(), 'event') == 'challenge'
        is_permanent = get_last(section_markers, row_m.start(), 'limited') == 'permanent'
        is_collab = bool(re.search(r'class="[^"]*label_collab[^"]*"', row))

        txt_m = re.search(r'<p[^>]*class="txt"[^>]*>(.*?)</p>', row, re.DOTALL)
        description = strip_tags(txt_m.group(1)).strip() if txt_m else ""

        overview: dict[str, str] = {}
        for item_m in re.finditer(
            r'<span[^>]*class="overview_dt"[^>]*>(.*?)</span>.*?'
            r'<span[^>]*class="overview_dd_coron"[^>]*>.*?</span>(.*?)</span>',
            row, re.DOTALL
        ):
            key = strip_tags(item_m.group(1)).strip()
            val = strip_tags(item_m.group(2)).strip()
            overview[key] = val

        def to_iso(raw: str) -> str:
            m = re.match(r"(\d{4})\.(\d{2})\.(\d{2})\s+(\d{2}):(\d{2})", raw.strip())
            if not m:
                return raw.strip()
            return f"{m.group(1)}-{m.group(2)}-{m.group(3)}T{m.group(4)}:{m.group(5)}:00+09:00"

        start_at = to_iso(overview.get("配信開始日時", ""))
        end_at = to_iso(overview.get("配信終了日時", ""))

        # 期間限定クエストのみtermsブロックから終了日を推定（常設は設定しない）
        if not end_at and not is_permanent:
            terms_m = re.search(r'<p[^>]*class="terms"[^>]*>(.*?)</p>', row, re.DOTALL)
            if terms_m:
                terms_text = re.sub(r'<[^>]+>', ' ', terms_m.group(1))
                # "MM-DD HH:MM 〜 MM-DD HH:MM" 形式
                rng = re.search(
                    r'(\d{2})-(\d{2})\s+(\d{2}):(\d{2})\s*〜\s*(\d{2})-(\d{2})\s+(\d{2}):(\d{2})',
                    terms_text
                )
                if rng and start_at:
                    s_month = int(rng.group(1))
                    e_month, e_day = int(rng.group(5)), int(rng.group(6))
                    e_hour, e_min = int(rng.group(7)), int(rng.group(8))
                    start_year_m = re.match(r'(\d{4})-(\d{2})', start_at)
                    if start_year_m:
                        y = int(start_year_m.group(1))
                        if e_month < s_month:
                            y += 1
                        end_at = f"{y}-{e_month:02d}-{e_day:02d}T{e_hour:02d}:{e_min:02d}:00+09:00"

        quests.append({
            "level": level,
            "name": name,
            "is_permanent": is_permanent,
            "is_challenge": is_challenge,
            "is_collab": is_collab,
            "description": description,
            "field": overview.get("フィールド", ""),
            "requirement": overview.get("受注・参加条件", ""),
            "clear_condition": overview.get("クリア条件", ""),
            "start_at": start_at,
            "end_at": end_at,
        })

    return quests


def call_gemini(prompt: str) -> str | None:
    """Call Gemini API with Google Search grounding. Returns response text or None."""
    if not GEMINI_API_KEY:
        return None

    for model in GEMINI_MODELS:
        # gemini-2.0-flash uses google_search, 1.5-flash uses google_search_retrieval
        if "2.0" in model:
            tools = [{"google_search": {}}]
        else:
            tools = [{"google_search_retrieval": {"dynamic_retrieval_config": {"mode": "MODE_DYNAMIC"}}}]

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
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode("utf-8"))
            candidates = data.get("candidates", [])
            if candidates:
                return candidates[0]["content"]["parts"][0]["text"]
        except urllib.error.HTTPError as e:
            code = e.code
            print(f"    Gemini {model} HTTP {code}")
            if code in (404, 400):
                continue  # try next model
            break
        except Exception as e:
            print(f"    Gemini {model} error: {e}")
            break

    return None


def search_quest_rewards(name: str, description: str) -> dict:
    """Search Gemini for special materials/equipment for an event quest."""
    prompt = (
        f'モンスターハンターワイルズのイベントクエスト「{name}」について調べてください。\n'
        f'クエスト説明: {description or "なし"}\n\n'
        '以下の情報を検索してください:\n'
        '1. このイベントクエストでしか入手できない限定素材・コラボ素材（通常の狩猟でも入手可能な素材は除く）\n'
        '2. その素材で生産できる武器・防具・装備の名前\n\n'
        '情報が見つからない場合や、特別な限定素材がない場合は空のリストにしてください。\n'
        '必ず以下のJSON形式のみで回答してください（他のテキスト不要）:\n'
        '{"materials": ["素材名1", "素材名2"], "equipment": ["装備名1"], "note": "補足情報"}'
    )

    text = call_gemini(prompt)
    if not text:
        return {"materials": [], "equipment": [], "note": ""}

    # JSONブロックを探す
    for pattern in [r'```json\s*(.*?)\s*```', r'(\{[^{}]*"materials"[^{}]*\})']:
        m = re.search(pattern, text, re.DOTALL)
        if m:
            try:
                result = json.loads(m.group(1))
                return {
                    "materials": result.get("materials", []),
                    "equipment": result.get("equipment", []),
                    "note": result.get("note", ""),
                }
            except json.JSONDecodeError:
                pass

    # フォールバック: テキスト全体をJSONとしてパース
    try:
        result = json.loads(text.strip())
        return {
            "materials": result.get("materials", []),
            "equipment": result.get("equipment", []),
            "note": result.get("note", ""),
        }
    except json.JSONDecodeError:
        pass

    return {"materials": [], "equipment": [], "note": ""}


def needs_search(quest_data: dict) -> bool:
    """Return True if this quest should be searched for materials."""
    if quest_data.get("materials_found"):
        return False  # 情報取得済み、再検索不要
    searched_at = quest_data.get("materials_searched_at")
    if not searched_at:
        return True  # 未検索
    # 最後の検索から RETRY_DAYS 日以上経過していれば再検索
    try:
        last = datetime.fromisoformat(searched_at)
        return (datetime.now(JST) - last).days >= RETRY_DAYS
    except Exception:
        return True


def enrich_quests(quests: list[dict], existing_map: dict[str, dict]) -> list[dict]:
    """Merge cached materials info and search for new quests."""
    if not GEMINI_API_KEY:
        print("GEMINI_API_KEY not set — skipping materials search")
        for q in quests:
            if q["name"] in existing_map:
                _copy_enrichment(q, existing_map[q["name"]])
        return quests

    searches_done = 0
    for q in quests:
        name = q["name"]
        cached = existing_map.get(name, {})
        _copy_enrichment(q, cached)

        if searches_done < MAX_SEARCHES_PER_RUN and needs_search(q):
            print(f"  [{searches_done+1}/{MAX_SEARCHES_PER_RUN}] 素材検索: {name}")
            result = search_quest_rewards(name, q.get("description", ""))
            q["materials"] = result["materials"]
            q["equipment"] = result["equipment"]
            q["note"] = result["note"]
            q["materials_searched_at"] = datetime.now(JST).isoformat()
            q["materials_found"] = bool(result["materials"] or result["equipment"])
            searches_done += 1
            time.sleep(1)

    return quests


def _copy_enrichment(dest: dict, src: dict) -> None:
    """Copy cached enrichment fields from src to dest if not already set."""
    for key in ("materials", "equipment", "note", "materials_searched_at", "materials_found", "targets"):
        if key in src and key not in dest:
            dest[key] = src[key]


def main() -> None:
    print("Fetching event quest schedule...")
    html = fetch_html()
    quests = parse_quests(html)
    print(f"Found {len(quests)} quests")

    # 既存データを読み込んでキャッシュとして使う
    existing_map: dict[str, dict] = {}
    if OUTPUT.exists():
        try:
            existing = json.loads(OUTPUT.read_text(encoding="utf-8"))
            existing_map = {q["name"]: q for q in existing.get("quests", [])}
            print(f"Loaded {len(existing_map)} existing quests for cache")
        except Exception as e:
            print(f"Could not load existing data: {e}")

    quests = enrich_quests(quests, existing_map)

    # game8 からターゲットモンスター情報を取得してマージ
    print("Fetching target monster data from game8...")
    game8_targets = fetch_game8_targets()
    for q in quests:
        norm = _normalize_name(q["name"])
        fresh = game8_targets.get(norm)
        if fresh:
            q["targets"] = fresh
        elif "targets" not in q:
            q["targets"] = []

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    data = {
        "fetched_at": datetime.now(JST).isoformat(),
        "source": URL,
        "quests": quests,
    }
    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved to {OUTPUT}")


if __name__ == "__main__":
    main()
