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
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

URL = "https://info.monsterhunter.com/wilds/event-quest/ja/schedule"
GAME8_URL = "https://game8.jp/mhwilds/674407"
GAME8_ARMOR_LIST_URL = "https://game8.jp/mhwilds/668266"
GAME8_PALICO_LIST_URL = "https://game8.jp/mhwilds/674309"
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
MAX_TICKET_SEARCHES_PER_RUN = 30  # αβ装備クエストは約25件なので全件処理
# materials_found=false でも X日以内に検索済みならスキップ
RETRY_DAYS = 7
TICKET_RETRY_DAYS = 14
# チケット検索アルゴリズムのバージョン（旧バージョンの結果は再検索対象）
# 1: 防具ページ→チケットキーワード方式（チケット以外の素材名を取りこぼす）
# 2: クエストページ→製作テーブル方式（夢灯のカタログ等にも対応）
# 3: γ装備（歴戦王）対応（装備フィルタに[γ]追加、狩猟証γキーワード追加）
TICKET_SEARCH_VERSION = 3

# ページキャッシュ（同一ランでのフェッチ重複防止）
_page_cache: dict[str, str] = {}

# チケット・特殊素材として認識するキーワード
_EVENT_MATERIAL_KEYWORDS = (
    'チケット', 'カタログ', 'スケッチ', '証書', '招待状', 'コイン', 'メダル',
    'バッジ', 'パス', '紋章', '印章', '記念品',
    '狩猟証γ',  # 歴戦王防具γシリーズの証（例: 鎖刃竜の狩猟証γ）
)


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


def fetch_page_safe(url: str, referer: str = "https://www.google.co.jp/", cache: bool = False) -> str | None:
    """安全にHTMLを取得（エラー時はNone）。cache=Trueで同一ランでのフェッチを省略。"""
    if cache and url in _page_cache:
        return _page_cache[url]
    headers = {
        "User-Agent": UA,
        "Accept-Language": "ja,en;q=0.9",
        "Accept": "text/html,application/xhtml+xml",
        "Referer": referer,
    }
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            html = r.read().decode("utf-8", errors="replace")
    except Exception:
        return None
    if cache:
        _page_cache[url] = html
    return html


def fetch_ddg_urls(query: str, max_results: int = 8) -> list[str]:
    """DuckDuckGo HTML版で検索し上位URLを返す。"""
    q = urllib.parse.quote(query)
    html = fetch_page_safe(f"https://html.duckduckgo.com/html/?q={q}", "https://duckduckgo.com/")
    if not html:
        return []
    results = []
    for raw in re.findall(r'uddg=([^&"]+)', html):
        try:
            decoded = urllib.parse.unquote(raw)
            if decoded.startswith("http") and "duckduckgo.com" not in decoded:
                results.append(decoded)
        except Exception:
            pass
    return results[:max_results]


def extract_equipment_names_from_desc(description: str) -> list[str]:
    """説明文から【装備名】を抽出する。"""
    return re.findall(r'【([^】]+)】', description or "")


def _is_event_material(name: str) -> bool:
    return any(kw in name for kw in _EVENT_MATERIAL_KEYWORDS)


def _fetch_quest_page_map() -> dict[str, str]:
    """game8のイベクエ一覧からクエスト名→クエストページURL辞書を返す（キャッシュ）。"""
    html = fetch_page_safe(GAME8_URL, "https://game8.jp/", cache=True)
    if not html:
        return {}
    quest_map: dict[str, str] = {}
    for m in re.finditer(r'href="(https://game8\.jp/mhwilds/\d+)"[^>]*><img[^>]+alt="([^"]+)"', html):
        quest_map[m.group(2)] = m.group(1)
    return quest_map


def _count_from_material_page(
    material_id: str,
    equip_families: list[str] | None = None,
    material_name: str = "",
) -> int | None:
    """
    素材ページから合計必要枚数を取得。

    equip_families を指定すると使い道リストをそのファミリに絞って合算する。
    「全部でN枚必要」はチケット型では正確な合計だが、狩猟証γ型では護石・オトモ等
    全用途の合計になるためスキップして uses リストのみ使う。
    """
    html = fetch_page_safe("https://game8.jp/mhwilds/" + material_id, "https://game8.jp/")
    if not html:
        return None
    # 狩猟証γ は「合計N枚必要」が全用途合計なのでスキップ
    if '狩猟証γ' not in material_name:
        m = re.search(r'(?:全部で|合計)(\d+)枚必要', html)
        if m:
            return int(m.group(1))
    total = 0
    for um in re.finditer(r'<a[^>]*>([^<]+[αβγ][^<]*)</a>\s*\((\d+)(?:個|枚)\)', html):
        name = um.group(1).strip()
        count = int(um.group(2))
        if equip_families is None or any(f in name for f in equip_families):
            total += count
    return total if total > 0 else None


def get_ticket_via_quest_page(quest_name: str, equip_names: list[str]) -> dict | None:
    """
    game8のクエスト個別ページから特殊素材(チケット等)の種類と必要数を取得。

    取得戦略（優先順）:
    1. 素材ページの「全部でN枚必要」またはαβ使い道リスト合算
       → パピネコα等オトモ装備も含む正確な合計（ブロッサムチケット8枚等）
    2. クエストページの製作テーブルから装備ファミリでフィルタして合算
       → 素材ページに枚数情報がない場合（夢灯のカタログ2枚等）
    """
    quest_url = _fetch_quest_page_map().get(quest_name)
    if not quest_url:
        return None

    quest_html = fetch_page_safe(quest_url, "https://game8.jp/", cache=True)
    if not quest_html:
        return None

    # クエストページから特殊素材のリンクを探す（×N なしでも可）
    _url_id_pat = r'href="(?:https://game8\.jp)?/mhwilds/(\d+)"'
    event_material_id = None
    event_material_name = None
    for m in re.finditer(r'<a[^>]*' + _url_id_pat + r'[^>]*>(.*?)</a>', quest_html, re.DOTALL):
        name = strip_tags(m.group(2))
        if _is_event_material(name):
            event_material_id = m.group(1)
            event_material_name = name
            break

    if not event_material_id:
        return None

    # 装備ファミリ名（α/β/γ/シリーズを除去）を事前に計算
    equip_families = [
        re.sub(r'シリーズ$|α$|β$|γ$|\s', '', n).strip()
        for n in equip_names
    ]
    equip_families = [f for f in equip_families if f]
    if not equip_families:
        return None

    # 戦略1: 素材ページから合計枚数を取得（ファミリフィルタ付き）
    # 「全部でN枚必要」はそのクエスト向け合計なのでフィルタ不要、
    # 使い道リストは武器・他装備を除くためファミリでフィルタ
    ticket_type = "hunt_proof" if "狩猟証γ" in event_material_name else "ticket"

    count = _count_from_material_page(event_material_id, equip_families, event_material_name)
    if count:
        return {"ticket_name": event_material_name, "count": count, "ticket_type": ticket_type}

    # 戦略2: クエストページの製作テーブルから装備ファミリでフィルタして合算
    # （素材ページに枚数情報がない場合: 夢灯のカタログ等）

    armor_positions: list[tuple[int, str]] = []
    for m in re.finditer(
        r'<a[^>]*href="[^"]*/mhwilds/\d+"[^>]*>([^<]*[αβγ][^<]*)</a>',
        quest_html
    ):
        armor_positions.append((m.start(), m.group(1).strip()))

    if not armor_positions:
        return None

    total_count = 0
    material_pat = re.compile(
        r'<a[^>]*href="(?:https://game8\.jp)?/mhwilds/' + re.escape(event_material_id) + r'"[^>]*>'
        r'(.*?)</a>\s*×(\d+)',
        re.DOTALL
    )
    for m in material_pat.finditer(quest_html):
        pos = m.start()
        count_n = int(m.group(2))
        preceding_armor = None
        for piece_pos, piece_name in reversed(armor_positions):
            if piece_pos < pos:
                preceding_armor = piece_name
                break
        if preceding_armor is None:
            continue
        if any(family in preceding_armor for family in equip_families):
            total_count += count_n

    if total_count == 0:
        return None

    return {"ticket_name": event_material_name, "count": total_count, "ticket_type": ticket_type}


def get_game8_ticket_info(equipment_name: str) -> dict | None:
    """game8の防具一覧→個別装備ページ→チケットページ の3ステップでチケット情報を取得。"""
    norm = re.sub(r'シリーズ$|α$|β$|\s', '', equipment_name).strip()
    # game8 は絶対URL(https://game8.jp/mhwilds/...) と相対URL(/mhwilds/...) が混在
    _url_pat = r'href="(?:https://game8\.jp)?(/mhwilds/\d+)"'

    for list_url in (GAME8_ARMOR_LIST_URL, GAME8_PALICO_LIST_URL):
        html = fetch_page_safe(list_url, "https://game8.jp/", cache=True)
        if not html:
            continue

        # 装備一覧から個別装備ページURL (α/β)を探す
        armor_url = None
        for m in re.finditer(_url_pat + r'[^>]*>([^<]+)</a>', html):
            link_norm = re.sub(r'シリーズ$|α$|β$|\s', '', m.group(2)).strip()
            if norm in link_norm or link_norm in norm:
                armor_url = "https://game8.jp" + m.group(1)
                break
        if not armor_url:
            continue

        # 個別装備ページからチケットリンクを取得（アンカー内に<img>が含まれることがある）
        armor_html = fetch_page_safe(armor_url, "https://game8.jp/")
        if not armor_html:
            continue
        ticket_path = None
        ticket_name = None
        for am in re.finditer(r'<a[^>]*' + _url_pat + r'[^>]*>(.*?)</a>', armor_html, re.DOTALL):
            inner_text = re.sub(r'<[^>]+>', '', am.group(2)).strip()
            # 「集め」「まとめ」を含むのは攻略ガイドページなのでスキップ
            if 'チケット' in inner_text and '集め' not in inner_text and 'まとめ' not in inner_text:
                ticket_path = am.group(1)
                ticket_name = inner_text
                break
        if not ticket_path:
            continue

        ticket_html = fetch_page_safe("https://game8.jp" + ticket_path, "https://game8.jp/")
        if not ticket_html:
            continue

        count_m = re.search(r'(?:全部で|合計)(\d+)枚必要', ticket_html)
        if count_m:
            return {"ticket_name": ticket_name, "count": int(count_m.group(1))}

        # fallback: 使い道リストの合算
        uses = re.findall(r'<a[^>]*>[^<]+[αβγ][^<]*</a>\s*\((\d+)(?:個|枚)\)', ticket_html)
        if uses:
            return {"ticket_name": ticket_name, "count": sum(int(n) for n in uses)}

    return None


def cross_validate_ticket(ticket_name: str, game8_count: int) -> str:
    """DuckDuckGo検索で複数サイトの枚数を確認し confidence を返す。"""
    urls = fetch_ddg_urls(f"{ticket_name} 必要枚数 モンハンワイルズ", max_results=8)
    for url in urls:
        if "game8.jp" in url:
            continue
        html = fetch_page_safe(url)
        if not html:
            continue
        for pattern in [
            r'全部で(\d+)枚必要',
            r'合計(\d+)枚',
            re.escape(ticket_name) + r'[^\d]*(\d+)枚',
        ]:
            m = re.search(pattern, html)
            if m:
                n = int(m.group(1))
                return "high" if n == game8_count else "low"
    return "unverified"


def needs_ticket_search(quest_data: dict) -> bool:
    """チケット情報を検索すべきか判定。"""
    if quest_data.get("ticket_found"):
        return False
    # 旧バージョンの検索結果（チケット名未含む素材を取りこぼす）は再検索
    if quest_data.get("ticket_search_version", 0) < TICKET_SEARCH_VERSION:
        return True
    searched_at = quest_data.get("ticket_searched_at")
    if not searched_at:
        return True
    try:
        last = datetime.fromisoformat(searched_at)
        return (datetime.now(JST) - last).days >= TICKET_RETRY_DAYS
    except Exception:
        return True


def enrich_ticket_counts(quests: list[dict], existing_map: dict[str, dict]) -> list[dict]:
    """game8 クエストページ方式（主）+ 防具ページ方式（副）でチケット必要枚数を取得・マージ。"""
    searches_done = 0
    for q in quests:
        cached = existing_map.get(q["name"], {})
        for key in ("ticket_name", "ticket_count", "ticket_confidence", "ticket_searched_at",
                    "ticket_found", "ticket_search_version", "ticket_type"):
            if key in cached and key not in q:
                q[key] = cached[key]

        if searches_done >= MAX_TICKET_SEARCHES_PER_RUN or not needs_ticket_search(q):
            continue

        # 装備名を収集（equipment フィールド優先、なければ説明文パース）
        equip_names = list(q.get("equipment") or []) + extract_equipment_names_from_desc(q.get("description", ""))
        # αβγ末尾の装備を対象（武器名はチケット不要）
        equip_names = [n for n in equip_names if re.search(r'[αβγ]$', n)]
        if not equip_names:
            q["ticket_found"] = False
            q["ticket_searched_at"] = datetime.now(JST).isoformat()
            q["ticket_search_version"] = TICKET_SEARCH_VERSION
            continue

        print(f"  [{searches_done + 1}/{MAX_TICKET_SEARCHES_PER_RUN}] チケット検索: {q['name']}")
        q["ticket_searched_at"] = datetime.now(JST).isoformat()

        # 主: クエストページ方式（夢灯のカタログ等チケット以外の素材名にも対応）
        ticket_info = get_ticket_via_quest_page(q["name"], equip_names)

        # 副: 防具ページ→チケットキーワード方式（フォールバック）
        if not ticket_info:
            for equip in equip_names:
                ticket_info = get_game8_ticket_info(equip)
                if ticket_info:
                    break

        q["ticket_search_version"] = TICKET_SEARCH_VERSION
        if ticket_info:
            confidence = cross_validate_ticket(ticket_info["ticket_name"], ticket_info["count"])
            q["ticket_name"] = ticket_info["ticket_name"]
            q["ticket_count"] = ticket_info["count"]
            q["ticket_type"] = ticket_info.get("ticket_type", "ticket")
            q["ticket_confidence"] = confidence
            q["ticket_found"] = True
            print(f"    → {ticket_info['ticket_name']} {ticket_info['count']}枚 (confidence: {confidence})")
        else:
            q["ticket_found"] = False

        searches_done += 1
        time.sleep(1)

    return quests


def _copy_enrichment(dest: dict, src: dict) -> None:
    """Copy cached enrichment fields from src to dest if not already set."""
    for key in ("materials", "equipment", "note", "materials_searched_at", "materials_found", "targets",
                "ticket_name", "ticket_count", "ticket_confidence", "ticket_searched_at", "ticket_found",
                "ticket_search_version", "ticket_type"):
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

    # チケット必要枚数を取得（game8 主ソース + DuckDuckGo クロスバリデーション）
    print("Enriching ticket counts...")
    quests = enrich_ticket_counts(quests, existing_map)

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
