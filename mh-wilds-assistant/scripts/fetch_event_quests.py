#!/usr/bin/env python3
"""
Fetches event quest schedule from info.monsterhunter.com and saves as JSON.
No external dependencies — uses only stdlib.
"""
import json
import re
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

URL = "https://info.monsterhunter.com/wilds/event-quest/ja/schedule"
OUTPUT = Path(__file__).parent.parent.parent / "mhwilds/wilds-high-rank-checklist/data/event-quests.json"
JST = timezone(timedelta(hours=9))

UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
)


def fetch_html() -> str:
    req = urllib.request.Request(URL, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8")


def strip_tags(s: str) -> str:
    return re.sub(r"<[^>]+>", "", s).strip()


def parse_quests(html: str) -> list[dict]:
    seen: set[str] = set()
    quests = []

    for row_m in re.finditer(r"<tr\b[^>]*>(.*?)</tr>", html, re.DOTALL):
        row = row_m.group(1)

        # Must have a difficulty cell
        if not re.search(r'<td[^>]*class="level"', row):
            continue

        level_m = re.search(r'<td[^>]*class="level"[^>]*><span>(.*?)</span>', row)
        level = level_m.group(1).strip() if level_m else ""

        # Quest name — skip inner div, then first <span> after it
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

        # Collab badge
        is_collab = bool(re.search(r'class="[^"]*label_collab[^"]*"', row))

        # Short description
        txt_m = re.search(r'<p[^>]*class="txt"[^>]*>(.*?)</p>', row, re.DOTALL)
        description = strip_tags(txt_m.group(1)).strip() if txt_m else ""

        # Overview items — coron pattern: dt → coron span → actual value
        overview: dict[str, str] = {}
        for item_m in re.finditer(
            r'<span[^>]*class="overview_dt"[^>]*>(.*?)</span>.*?'
            r'<span[^>]*class="overview_dd_coron"[^>]*>.*?</span>(.*?)</span>',
            row, re.DOTALL
        ):
            key = strip_tags(item_m.group(1)).strip()
            val = strip_tags(item_m.group(2)).strip()
            overview[key] = val

        # Dates from 配信開始日時 / 配信終了日時 (format: "2026.12.02 09:00")
        def to_iso(raw: str) -> str:
            m = re.match(r"(\d{4})\.(\d{2})\.(\d{2})\s+(\d{2}):(\d{2})", raw.strip())
            if not m:
                return raw.strip()
            return f"{m.group(1)}-{m.group(2)}-{m.group(3)}T{m.group(4)}:{m.group(5)}:00+09:00"

        quests.append({
            "level": level,
            "name": name,
            "is_collab": is_collab,
            "description": description,
            "field": overview.get("フィールド", ""),
            "requirement": overview.get("受注・参加条件", ""),
            "clear_condition": overview.get("クリア条件", ""),
            "start_at": to_iso(overview.get("配信開始日時", "")),
            "end_at": to_iso(overview.get("配信終了日時", "")),
        })

    return quests


def main() -> None:
    print("Fetching event quest schedule...")
    html = fetch_html()
    quests = parse_quests(html)
    print(f"Found {len(quests)} quests")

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
