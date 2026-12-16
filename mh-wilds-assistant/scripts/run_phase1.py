"""Phase 1 動作確認スクリプト: 収集→パース→マスター取得を一連で実行する。"""
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from src.collectors.bluesky import collect as collect_bluesky
from src.collectors.ocr_rewards import extract_rewards
from src.collectors.wilds_api import collect_all as collect_master
from src.parsers.bounty import parse_posts, save_normalized

JST = timezone(timedelta(hours=9))


def main():
    today = datetime.now(tz=JST).strftime("%Y-%m-%d")
    print(f"\n{'='*50}")
    print(f"Phase 1 実行: {today}")
    print("="*50)

    # 1. Bluesky バウンティ取得
    print("\n[1/3] Bluesky バウンティ取得")
    posts = collect_bluesky(days_back=30)

    # 2. バウンティパース
    print("\n[2/3] バウンティパース")
    parsed = parse_posts(posts)
    print(f"      パース結果: {len(parsed)} 件")

    # 条件抽出の統計
    total_conditions = sum(len(p["conditions"]) for p in parsed)
    with_conditions = sum(1 for p in parsed if p["conditions"])
    daily = sum(1 for p in parsed if p["bounty_type"] == "daily")
    weekly = sum(1 for p in parsed if p["bounty_type"] == "weekly")
    print(f"      今日のバウンティ: {daily} 件 / 今週のバウンティ: {weekly} 件")
    print(f"      条件抽出: {with_conditions}/{len(parsed)} 件で成功, 合計 {total_conditions} 条件")

    # 最新投稿のサマリー表示
    if parsed:
        latest = sorted(parsed, key=lambda p: p["published_at"], reverse=True)[0]
        print(f"\n      --- 最新バウンティ ({latest['valid_from']}) ---")
        print(f"      有効期限: {latest['valid_until']}")
        print(f"      達成条件:")
        for c in latest["conditions"]:
            print(f"        - [{c['condition_type']}] {c['condition_text']}")
        if latest["reward_image_urls"]:
            print(f"      報酬画像: {len(latest['reward_image_urls'])} 枚")
        print(f"      元投稿: {latest['source_url']}")

    save_normalized(today, parsed)
    print(f"\n      保存: data/normalized/bounties/{today}.json")

    # 2b. 報酬 OCR（ANTHROPIC_API_KEY が設定されている場合のみ）
    import json, os
    from pathlib import Path
    if os.environ.get("ANTHROPIC_API_KEY"):
        print("\n[2b] 報酬 OCR")
        json_path = Path(f"mh-wilds-assistant/data/normalized/bounties/{today}.json")
        if not json_path.exists():
            json_path = Path(__file__).parent.parent / f"data/normalized/bounties/{today}.json"
        with json_path.open(encoding="utf-8") as f:
            day_data = json.load(f)
        bounties = day_data.get("bounties", [])

        # valid_until ごとに最も画像が多いエントリを1件だけ処理
        processed: dict[str, list[dict]] = {}
        for b in bounties:
            key = b.get("valid_until", "")
            if b.get("reward_image_urls") and b.get("rewards") is None:
                if key not in processed or len(b["reward_image_urls"]) > len(processed[key][0]["reward_image_urls"]):
                    processed[key] = [b]

        ocr_count = 0
        reward_cache: dict[str, list[dict]] = {}
        for key, (target,) in processed.items():
            print(f"      OCR: valid_until={key[:10]} ({len(target['reward_image_urls'])} 枚)")
            rewards = extract_rewards(target["reward_image_urls"])
            if rewards is not None:
                reward_cache[key] = rewards
                ocr_count += 1
                print(f"        → {len(rewards)} アイテム取得")

        # 同じ valid_until を持つすべてのエントリに反映
        if reward_cache:
            for b in bounties:
                key = b.get("valid_until", "")
                if key in reward_cache and b.get("rewards") is None:
                    b["rewards"] = reward_cache[key]
            with json_path.open("w", encoding="utf-8") as f:
                json.dump(day_data, f, ensure_ascii=False, indent=2)
            print(f"      OCR 完了: {ocr_count} 件処理, JSON 更新")
        else:
            print("      OCR 対象なし（処理済みまたは画像なし）")
    else:
        print("\n[2b] 報酬 OCR: ANTHROPIC_API_KEY 未設定、スキップ")

    # 3. Wilds API マスターデータ
    print("\n[3/3] Wilds API マスターデータ取得")
    counts = collect_master()

    print(f"\n{'='*50}")
    print("Phase 1 完了")
    print(f"  バウンティ取得: {len(posts)} 件")
    print(f"  バウンティパース: {len(parsed)} 件 ({total_conditions} 条件)")
    for name, count in counts.items():
        print(f"  Wilds {name}: {count} 件")
    print("="*50)


if __name__ == "__main__":
    main()
