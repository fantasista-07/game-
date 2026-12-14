"""バウンティパーサーのユニットテスト。"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from src.parsers.bounty import parse_post

FIXTURE = Path(__file__).parent / "fixtures" / "sample_bounty_post.json"


def load_fixture() -> dict:
    with FIXTURE.open(encoding="utf-8") as f:
        return json.load(f)


def test_parse_basic():
    post = load_fixture()
    result = parse_post(post)
    assert result is not None, "パース結果がNoneになっている"


def test_bounty_type():
    result = parse_post(load_fixture())
    assert result["bounty_type"] == "daily"


def test_valid_from():
    result = parse_post(load_fixture())
    assert result["valid_from"] == "2026-12-13", f"valid_from: {result['valid_from']}"


def test_valid_until():
    result = parse_post(load_fixture())
    assert result["valid_until"] is not None
    assert "2026-12-14" in result["valid_until"]
    assert "09:00" in result["valid_until"]


def test_conditions_count():
    result = parse_post(load_fixture())
    assert len(result["conditions"]) >= 4, f"条件数: {len(result['conditions'])}"


def test_field_quest():
    result = parse_post(load_fixture())
    field_quests = [c for c in result["conditions"] if c["condition_type"] == "field_quest"]
    assert len(field_quests) >= 1
    assert field_quests[0]["target_field"] == "緋の森"
    assert field_quests[0]["required_count"] == 3


def test_event_quest():
    result = parse_post(load_fixture())
    event_quests = [c for c in result["conditions"] if c["condition_type"] == "event_quest"]
    assert len(event_quests) >= 1
    assert event_quests[0]["required_count"] == 1


def test_hunt_conditions():
    result = parse_post(load_fixture())
    hunts = [c for c in result["conditions"] if c["condition_type"] == "狩猟"]
    monsters = {c["target_monster"] for c in hunts}
    assert "ドシャグマ" in monsters
    assert "タマミツネ" in monsters
    for h in hunts:
        assert h["quest_rank"] == "上位"
        assert h["required_count"] == 1


def test_rank_quest():
    result = parse_post(load_fixture())
    rank_quests = [c for c in result["conditions"] if c["condition_type"] == "quest_rank"]
    assert len(rank_quests) >= 1
    assert "★9" in rank_quests[0]["quest_rank"]


def test_image_urls():
    result = parse_post(load_fixture())
    assert len(result["reward_image_urls"]) == 4
    assert all("cdn.bsky.app" in url for url in result["reward_image_urls"])


def test_source_url():
    result = parse_post(load_fixture())
    assert result["source_url"] is not None
    assert "bsky.app" in result["source_url"]


def test_rewards_null():
    result = parse_post(load_fixture())
    assert result["rewards"] is None


if __name__ == "__main__":
    tests = [
        test_parse_basic, test_bounty_type, test_valid_from, test_valid_until,
        test_conditions_count, test_field_quest, test_event_quest,
        test_hunt_conditions, test_rank_quest, test_image_urls,
        test_source_url, test_rewards_null,
    ]
    passed = failed = 0
    for t in tests:
        try:
            t()
            print(f"  ✅ {t.__name__}")
            passed += 1
        except AssertionError as e:
            print(f"  ❌ {t.__name__}: {e}")
            failed += 1
        except Exception as e:
            print(f"  ❌ {t.__name__}: {type(e).__name__}: {e}")
            failed += 1
    print(f"\n{passed}/{passed+failed} passed")
    sys.exit(0 if failed == 0 else 1)
