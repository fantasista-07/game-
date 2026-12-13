# AGENTS.md — Codex 開発ガイド

## プロジェクト概要

Monster Hunter Wilds 攻略支援ツール。配信バウンティ・イベントクエスト情報の自動取得・分析・Slack通知。

## ディレクトリ構成

```
mh-wilds-assistant/
├── .github/workflows/     # GitHub Actions
├── config/                # 設定ファイル（更新スケジュール等）
├── src/
│   ├── collectors/        # データ取得（Bluesky, Wilds API等）
│   ├── parsers/           # テキスト・HTMLパース
│   ├── normalizers/       # データ正規化
│   ├── validators/        # 整合性検証
│   ├── recommenders/      # おすすめ判定エンジン
│   ├── simulators/        # バウンティ同時達成シミュレーター
│   └── notifiers/         # Slack等への通知
├── data/
│   ├── raw/               # 取得原データ（.gitignore対象）
│   ├── normalized/        # 加工済みデータ
│   └── master/            # Wilds APIマスターデータ
├── web/                   # Webフロントエンド
├── scripts/phase0/        # Phase 0 調査スクリプト
├── tests/fixtures/        # テスト用サンプルデータ
└── docs/                  # 仕様・調査報告書
```

## 開発フェーズ

- Phase 0（完了）: 調査・検証 → `docs/phase0-report.md` 参照
- Phase 1（次）: データ収集基盤（Bluesky取得・パース・Slack通知）
- Phase 2: 分析・おすすめ判定
- Phase 3: 食事レシピツール
- Phase 4: Webアプリ化

## 技術方針

- Python 3.14+
- HTTPリクエスト: `requests` ライブラリ（urllib は一部APIで403）
- Wilds API: curlサブプロセスまたは requests + User-Agent 設定
- 秘密情報: `.env` / GitHub Secrets（リポジトリに含めない）
- テスト: pytest

## 重要な制約・注意事項

- Blueskyバウンティ投稿の**報酬はテキストにない**（画像のみ）
- バウンティ投稿時刻は09:07〜18:17 JSTと幅広い（09:15 + 18:15 JSTの2回取得推奨）
- Capcom公式イベントクエストサイトはサーバーサイドから403
- Wilds APIに食材・食事データなし（Phase 3で別途調査）
- masa80 #集会所80番地 の投稿を使用：一般公開前に利用許諾確認が必要
- 情報取得元・取得日時・検証状態のメタデータを必ず保持する

## データスキーマ方針

すべての取得データに以下のメタデータを付与：
```json
{
  "source": "bluesky",
  "source_url": "...",
  "fetched_at": "2026-12-13T00:07:07Z",
  "published_at": "2026-12-13T00:07:07Z",
  "valid_from": "2026-12-13T00:00:00+09:00",
  "valid_until": "2026-12-14T09:00:00+09:00",
  "verification_status": "unverified",
  "schema_version": "1"
}
```
