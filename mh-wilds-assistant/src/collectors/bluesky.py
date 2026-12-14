"""Bluesky APIからバウンティ投稿を収集する。"""
import json
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode

import requests

BSKY_API = "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed"
ACTOR = "maguarta.bsky.social"
RAW_DIR = Path(__file__).parent.parent.parent / "data" / "raw" / "bluesky"
JST = timezone(timedelta(hours=9))

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; mh-wilds-assistant/1.0)",
    "Accept": "application/json",
}

BOUNTY_KEYWORDS = ["バウンティ", "bounty", "配信バウンティ"]


def is_bounty_post(post: dict) -> bool:
    text = post.get("record", {}).get("text", "")
    return any(kw in text for kw in BOUNTY_KEYWORDS)


def _fetch_via_curl(url: str) -> dict | None:
    try:
        result = subprocess.run(
            ["curl", "-s",
             "-H", f"User-Agent: {HEADERS['User-Agent']}",
             "-H", "Accept: application/json",
             url],
            capture_output=True, text=True, timeout=30,
        )
        return json.loads(result.stdout)
    except Exception:
        return None


def fetch_feed(cursor: str | None = None, limit: int = 100) -> dict:
    params: dict = {"actor": ACTOR, "limit": limit, "filter": "posts_no_replies"}
    if cursor:
        params["cursor"] = cursor
    try:
        resp = requests.get(BSKY_API, params=params, headers=HEADERS, timeout=20)
        resp.raise_for_status()
        return resp.json()
    except Exception:
        # Menlo Security等のSSL問題に対するcurlフォールバック
        url = f"{BSKY_API}?{urlencode(params)}"
        data = _fetch_via_curl(url)
        if data is None:
            raise RuntimeError(f"fetch failed: {url}")
        return data


def load_seen_uris(date_str: str) -> set[str]:
    path = RAW_DIR / f"{date_str}.json"
    if not path.exists():
        return set()
    with path.open(encoding="utf-8") as f:
        data = json.load(f)
    return {p["uri"] for p in data.get("posts", [])}


def save_raw(date_str: str, posts: list[dict], fetched_at: str) -> Path:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    path = RAW_DIR / f"{date_str}.json"
    existing = []
    if path.exists():
        with path.open(encoding="utf-8") as f:
            existing = json.load(f).get("posts", [])
    seen = {p["uri"] for p in existing}
    new_posts = [p for p in posts if p["uri"] not in seen]
    all_posts = existing + new_posts
    with path.open("w", encoding="utf-8") as f:
        json.dump({"fetched_at": fetched_at, "posts": all_posts}, f, ensure_ascii=False, indent=2)
    return path


def collect(days_back: int = 30) -> list[dict]:
    """過去days_back日分のバウンティ関連投稿を取得して保存する。"""
    cutoff = datetime.now(tz=timezone.utc) - timedelta(days=days_back)
    fetched_at = datetime.now(tz=JST).isoformat()
    today_jst = datetime.now(tz=JST).strftime("%Y-%m-%d")

    bounty_posts: list[dict] = []
    cursor = None
    page = 0

    while True:
        page += 1
        try:
            data = fetch_feed(cursor=cursor)
        except requests.RequestException as e:
            print(f"[bluesky] fetch error (page {page}): {e}")
            break

        feed = data.get("feed", [])
        if not feed:
            break

        reached_cutoff = False
        for item in feed:
            post = item.get("post", {})
            indexed_at = post.get("indexedAt", "")
            try:
                post_dt = datetime.fromisoformat(indexed_at.replace("Z", "+00:00"))
            except ValueError:
                continue
            if post_dt < cutoff:
                reached_cutoff = True
                break
            if is_bounty_post(post):
                bounty_posts.append(post)

        if reached_cutoff or not data.get("cursor"):
            break
        cursor = data["cursor"]

    save_raw(today_jst, bounty_posts, fetched_at)
    print(f"[bluesky] 取得: {len(bounty_posts)} 件のバウンティ投稿（{days_back}日分）")
    return bounty_posts


if __name__ == "__main__":
    posts = collect(days_back=30)
    for p in posts[:3]:
        print(p.get("record", {}).get("text", "")[:120])
        print("---")
