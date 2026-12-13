"""
Phase 0: Bluesky API investigation
Fetches posts from maguarta.bsky.social and analyzes bounty content.

Usage: python3 scripts/phase0/check_bluesky.py
"""
import json
import urllib.request
import urllib.parse
from datetime import datetime, timezone, timedelta

BASE_URL = "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed"
ACTOR = "maguarta.bsky.social"
JST = timezone(timedelta(hours=9))


def resolve_did(handle: str) -> str:
    url = f"https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle={handle}"
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode())["did"]


def image_url(did: str, cid: str, size: str = "feed_thumbnail") -> str:
    return f"https://cdn.bsky.app/img/{size}/plain/{did}/{cid}@jpeg"


def fetch_all_posts(actor: str, cutoff_days: int = 30) -> list[dict]:
    cutoff = datetime.now(timezone.utc) - timedelta(days=cutoff_days)
    posts = []
    cursor = None
    while True:
        params = {"actor": actor, "limit": 100}
        if cursor:
            params["cursor"] = cursor
        url = BASE_URL + "?" + urllib.parse.urlencode(params)
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode())
        feed = data.get("feed", [])
        if not feed:
            break
        done = False
        for item in feed:
            post = item.get("post", {})
            record = post.get("record", {})
            created_at = record.get("createdAt", "")
            try:
                ts = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
            except Exception:
                ts = None
            if ts and ts < cutoff:
                done = True
                break
            posts.append({
                "uri": post.get("uri"),
                "created_at": created_at,
                "ts_jst": ts.astimezone(JST).strftime("%Y-%m-%d %H:%M JST") if ts else None,
                "text": record.get("text", ""),
                "embed": record.get("embed"),
            })
        if done:
            break
        cursor = data.get("cursor")
        if not cursor:
            break
    return posts


def extract_bounty_images(post: dict, did: str) -> list[str]:
    embed = post.get("embed") or {}
    images = embed.get("images", [])
    return [image_url(did, img["image"]["ref"]["$link"]) for img in images if img.get("image", {}).get("ref", {}).get("$link")]


if __name__ == "__main__":
    print("Resolving DID...")
    did = resolve_did(ACTOR)
    print(f"DID: {did}")

    print("Fetching posts (30 days)...")
    posts = fetch_all_posts(ACTOR)
    print(f"Total posts: {len(posts)}")

    daily = [p for p in posts if "今日のバウンティ" in p["text"]]
    print(f"Daily bounty posts: {len(daily)}")

    for p in daily:
        imgs = extract_bounty_images(p, did)
        print(f"\n--- {p['ts_jst']} ---")
        print(p["text"][:400])
        print(f"Images ({len(imgs)}):", imgs[:2])
