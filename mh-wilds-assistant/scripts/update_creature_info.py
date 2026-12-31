#!/usr/bin/env python3
"""
Fetches MH Wilds environmental creature location data from GameWith fan wiki.
Saves to mhwilds/wilds-high-rank-checklist/data/creature-info.json.
"""
import json
import re
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

OUTPUT = Path(__file__).parent.parent.parent / "mhwilds/wilds-high-rank-checklist/data/creature-info.json"
JST = timezone(timedelta(hours=9))
SOURCE_URL = "https://gamewith.jp/mhwilds/470233"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; MHWildsCreatureBot/1.0)",
    "Accept": "text/html,application/xhtml+xml",
    "Accept-Language": "ja,en;q=0.9",
}


def fetch_page(url: str) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", errors="replace")


def parse_locations(inner: str) -> list[str]:
    """Extract location names from the 生息地 div content."""
    before_hr = inner.split("<hr>")[0] if "<hr>" in inner else inner
    text = re.sub(r"<br\s*/?>", "\n", before_hr)
    text = re.sub(r"<[^>]+>", "", text)
    return [p.strip() for p in text.split("\n") if p.strip()]


def parse_creatures(html: str) -> dict[str, dict]:
    li_pattern = re.compile(
        r'<li data-id="[^"]*" data-name="([^"]*)"[^>]*data-filter="([^"]*)"[^>]*>(.*?)</li>',
        re.DOTALL,
    )
    creatures: dict[str, dict] = {}
    for name, _filt, body in li_pattern.findall(html):
        loc_m = re.search(
            r'<div class="_label-3">生息地</div><div>(.*?)</div>', body, re.DOTALL
        )
        locations = parse_locations(loc_m.group(1)) if loc_m else []

        env_m = re.search(
            r'<span class="_label-1">環境</span><span>([^<]+)</span>', body
        )
        env = env_m.group(1).strip() if env_m else ""
        notes = env if env and env != "いつでも出現" else ""

        creatures[name] = {"locations": locations, "notes": notes}
    return creatures


def main() -> None:
    print(f"Fetching creature data from {SOURCE_URL}...")
    try:
        html = fetch_page(SOURCE_URL)
    except Exception as e:
        print(f"Failed to fetch page: {e}")
        return

    creatures = parse_creatures(html)
    if not creatures:
        print("No creatures found — page structure may have changed")
        return

    print(f"Parsed {len(creatures)} creatures")

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    output = {
        "updated_at": datetime.now(JST).isoformat(),
        "creatures": creatures,
    }
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved to {OUTPUT}")


if __name__ == "__main__":
    main()
