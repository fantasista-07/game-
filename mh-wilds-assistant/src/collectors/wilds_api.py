"""Wilds API（非公式）からマスターデータを取得する。"""
import json
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

BASE_URL = "https://wilds.mhdb.io/ja"
MASTER_DIR = Path(__file__).parent.parent.parent / "data" / "master"
JST = timezone(timedelta(hours=9))

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; mh-wilds-assistant/1.0)",
    "Accept": "application/json",
}

ENDPOINTS = {
    "monsters": "/monsters",
    "locations": "/locations",
    "items": "/items",
    "skills": "/skills",
}


def _fetch_via_requests(path: str) -> list | dict | None:
    try:
        resp = requests.get(f"{BASE_URL}{path}", headers=HEADERS, timeout=30)
        resp.raise_for_status()
        return resp.json()
    except Exception:
        return None


def _fetch_via_curl(path: str) -> list | dict | None:
    url = f"{BASE_URL}{path}"
    try:
        result = subprocess.run(
            ["curl", "-s", "-H", f"User-Agent: {HEADERS['User-Agent']}",
             "-H", "Accept: application/json", url],
            capture_output=True, text=True, timeout=30,
        )
        return json.loads(result.stdout)
    except Exception:
        return None


def fetch_endpoint(path: str) -> list | dict | None:
    data = _fetch_via_requests(path)
    if data is None:
        data = _fetch_via_curl(path)
    return data


def save_master(name: str, data: list | dict) -> Path:
    MASTER_DIR.mkdir(parents=True, exist_ok=True)
    path = MASTER_DIR / f"{name}.json"
    with path.open("w", encoding="utf-8") as f:
        json.dump(
            {"fetched_at": datetime.now(tz=JST).isoformat(), "schema_version": "1", "data": data},
            f, ensure_ascii=False, indent=2,
        )
    return path


def collect_all() -> dict[str, int]:
    """全マスターデータを取得して保存する。取得件数を返す。"""
    counts = {}
    for name, path in ENDPOINTS.items():
        print(f"[wilds_api] {name} 取得中...")
        data = fetch_endpoint(path)
        if data is None:
            print(f"[wilds_api] {name}: 取得失敗")
            counts[name] = 0
            continue
        items = data if isinstance(data, list) else [data]
        save_master(name, data)
        counts[name] = len(items)
        print(f"[wilds_api] {name}: {len(items)} 件")
    return counts


def load_master(name: str) -> list | dict | None:
    path = MASTER_DIR / f"{name}.json"
    if not path.exists():
        return None
    with path.open(encoding="utf-8") as f:
        return json.load(f).get("data")


def get_location_names() -> set[str]:
    locations = load_master("locations") or []
    return {loc.get("name", "") for loc in locations if loc.get("name")}


def get_monster_names() -> set[str]:
    monsters = load_master("monsters") or []
    return {m.get("name", "") for m in monsters if m.get("name")}


if __name__ == "__main__":
    counts = collect_all()
    print(f"\n取得完了: {counts}")
