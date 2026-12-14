"""バウンティ投稿テキストから達成条件を抽出するパーサー。"""
import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

JST = timezone(timedelta(hours=9))
NORMALIZED_DIR = Path(__file__).parent.parent.parent / "data" / "normalized" / "bounties"

# --- 正規表現パターン ---

# 投稿タイプ判定
RE_DAILY = re.compile(r"【今日のバウンティ】")
RE_WEEKLY = re.compile(r"【今週のバウンティ】")

# 配信日: "12/13の内容" or "12月13日の内容"
RE_DATE = re.compile(r"(\d{1,2})[/月](\d{1,2})(?:日)?の内容")

# 有効期限: "(12/14の09:00まで)" or "12月14日09:00まで"
RE_UNTIL = re.compile(r"(\d{1,2})[/月](\d{1,2})(?:日)?の?(\d{1,2})[：:](\d{2})まで")

# 達成条件パターン群（複数行にまたがる場合に対応）
# "〇〇のクエストを X回クリアする"
RE_FIELD_QUEST = re.compile(
    r"(.{2,10})のクエストを[\s\n]+(\d+)回クリアする",
    re.MULTILINE,
)
# "イベントクエストを X回クリアする"
RE_EVENT_QUEST = re.compile(
    r"イベントクエストを[\s\n]+(\d+)回クリアする",
    re.MULTILINE,
)
# "★Nランク以上のクエストを X回クリアする"
RE_RANK_QUEST = re.compile(
    r"★(\d+)ランク以上のクエストを[\s\n]+(\d+)回クリアする",
    re.MULTILINE,
)
# "(上位|下位|歴戦)の〇〇を X頭(狩猟|討伐|捕獲)する"
RE_HUNT = re.compile(
    r"(上位|下位|歴戦)?の?(.{2,10})を[\s\n]+(\d+)頭(狩猟|討伐|捕獲)する",
    re.MULTILINE,
)
# "上位/下位のクエストを X回クリアする"
RE_RANK_TIER = re.compile(
    r"(上位|下位)のクエストを[\s\n]+(\d+)回クリアする",
    re.MULTILINE,
)


def _guess_year(month: int, day: int, ref_dt: datetime) -> int:
    """投稿日時を参照して月日から年を推定する。"""
    year = ref_dt.year
    candidate = ref_dt.replace(month=month, day=day, tzinfo=JST)
    # 参照日より2ヶ月以上先ならば前年
    if (candidate - ref_dt).days > 60:
        year -= 1
    return year


def _parse_date_str(month: int, day: int, ref_dt: datetime) -> str:
    year = _guess_year(month, day, ref_dt)
    return f"{year:04d}-{month:02d}-{day:02d}"


def _extract_conditions(text: str) -> list[dict]:
    conditions = []

    for m in RE_FIELD_QUEST.finditer(text):
        field, count = m.group(1).strip(), int(m.group(2))
        # "上位" "下位" "イベント" や "★" で始まる語はフィールド名ではないので除外
        if field in ("上位", "下位", "歴戦", "イベント") or field.startswith("★"):
            continue
        conditions.append({
            "condition_type": "field_quest",
            "target_field": field,
            "target_monster": None,
            "required_count": count,
            "quest_rank": None,
            "condition_text": m.group(0).replace("\n", " "),
        })

    for m in RE_EVENT_QUEST.finditer(text):
        conditions.append({
            "condition_type": "event_quest",
            "target_field": None,
            "target_monster": None,
            "required_count": int(m.group(1)),
            "quest_rank": None,
            "condition_text": m.group(0).replace("\n", " "),
        })

    for m in RE_RANK_QUEST.finditer(text):
        conditions.append({
            "condition_type": "quest_rank",
            "target_field": None,
            "target_monster": None,
            "required_count": int(m.group(2)),
            "quest_rank": f"★{m.group(1)}以上",
            "condition_text": m.group(0).replace("\n", " "),
        })

    for m in RE_RANK_TIER.finditer(text):
        conditions.append({
            "condition_type": "tier_quest",
            "target_field": None,
            "target_monster": None,
            "required_count": int(m.group(2)),
            "quest_rank": m.group(1),
            "condition_text": m.group(0).replace("\n", " "),
        })

    for m in RE_HUNT.finditer(text):
        tier, monster, count, hunt_type = (
            m.group(1), m.group(2).strip(), int(m.group(3)), m.group(4)
        )
        # クエスト条件と混同しやすい語を除外
        if monster in ("クエスト", ""):
            continue
        conditions.append({
            "condition_type": hunt_type,  # 狩猟/討伐/捕獲
            "target_field": None,
            "target_monster": monster,
            "required_count": count,
            "quest_rank": tier,
            "condition_text": m.group(0).replace("\n", " "),
        })

    return conditions


def _extract_image_urls(post: dict) -> list[str]:
    embed = post.get("record", {}).get("embed", {})
    images = embed.get("images", [])
    did = post.get("author", {}).get("did", "")
    urls = []
    for img in images:
        cid = img.get("image", {}).get("ref", {}).get("$link", "")
        if did and cid:
            urls.append(f"https://cdn.bsky.app/img/feed_fullsize/plain/{did}/{cid}@jpeg")
    return urls


def parse_post(post: dict) -> dict | None:
    """1件のBluesky投稿からバウンティデータを抽出する。"""
    text = post.get("record", {}).get("text", "")
    if not (RE_DAILY.search(text) or RE_WEEKLY.search(text)):
        return None

    bounty_type = "daily" if RE_DAILY.search(text) else "weekly"

    published_at_str = post.get("indexedAt", "")
    try:
        ref_dt = datetime.fromisoformat(published_at_str.replace("Z", "+00:00")).astimezone(JST)
    except ValueError:
        ref_dt = datetime.now(tz=JST)

    # 配信日
    dm = RE_DATE.search(text)
    valid_from = _parse_date_str(int(dm.group(1)), int(dm.group(2)), ref_dt) if dm else None

    # 有効期限
    um = RE_UNTIL.search(text)
    if um:
        y = _guess_year(int(um.group(1)), int(um.group(2)), ref_dt)
        valid_until = f"{y:04d}-{int(um.group(1)):02d}-{int(um.group(2)):02d}T{int(um.group(3)):02d}:{um.group(4)}:00+09:00"
    else:
        valid_until = None

    uri = post.get("uri", "")
    rkey = uri.split("/")[-1] if uri else ""
    actor = post.get("author", {}).get("handle", NORMALIZED_DIR)
    source_url = f"https://bsky.app/profile/{actor}/post/{rkey}" if rkey else None

    conditions = _extract_conditions(text)
    image_urls = _extract_image_urls(post)

    return {
        "source": "bluesky",
        "source_url": source_url,
        "post_uri": uri,
        "fetched_at": datetime.now(tz=JST).isoformat(),
        "published_at": published_at_str,
        "bounty_type": bounty_type,
        "valid_from": valid_from,
        "valid_until": valid_until,
        "verification_status": "unverified",
        "schema_version": "1",
        "raw_text": text,
        "conditions": conditions,
        "rewards": None,
        "reward_image_urls": image_urls,
    }


def parse_posts(posts: list[dict]) -> list[dict]:
    results = []
    for post in posts:
        parsed = parse_post(post)
        if parsed:
            results.append(parsed)
    return results


def save_normalized(date_str: str, entries: list[dict]) -> Path:
    NORMALIZED_DIR.mkdir(parents=True, exist_ok=True)
    path = NORMALIZED_DIR / f"{date_str}.json"
    existing = []
    if path.exists():
        with path.open(encoding="utf-8") as f:
            existing = json.load(f).get("bounties", [])
    seen = {e["post_uri"] for e in existing}
    new_entries = [e for e in entries if e["post_uri"] not in seen]
    all_entries = existing + new_entries
    with path.open("w", encoding="utf-8") as f:
        json.dump({"date": date_str, "bounties": all_entries}, f, ensure_ascii=False, indent=2)
    return path
