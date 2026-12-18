# ワイルズ 攻略手帳

素材・モンスター・調合の逆引きと、ゲーム画面の写真からの検索、用途別の焚き火料理をまとめた静的Webツールです。公開する場合は、攻略サイトと同じディレクトリ構成で配置するとガイドへのリンクも機能します。

| ファイル | 役割 |
| --- | --- |
| `index.html` | 検索画面 |
| `cooking.html` | 用途別の焚き火料理と食材の逆引き |
| `guides/materials.html` | 素材集め・環境ガイド |
| `src/lookup.js` | カテゴリー分類、素材と報酬・調合の相互参照、画像OCR |
| `data/catalog.js` | アイテム・調合・モンスター報酬の日本語データ |
| `scripts/update.py` | データの再取得と参照IDの検証 |

環境・時間帯・進行度で変わる入手条件を追加するときは、確認した根拠とともに `data/` 内で管理します。`catalog.js` は更新スクリプトが再生成するため、手作業で調べた条件は別ファイルに置き、カタログのアイテムIDで関連付けます。

## データ更新

Python 3 と curl を使用します。リポジトリのルートで実行します。

```sh
python3 mhwilds/wilds-material-notebook/scripts/update.py
```

[Wilds MHDB](https://docs.wilds.mhdb.io/) の日本語アイテム・モンスターデータと、[部位名の対応表](https://github.com/LartTyler/mhdb-wilds-data/blob/main/output/merged/PartNames.json)を取得します。取得日とともに `data/catalog.js` を更新します。調合はアイテムに紐づくレシピから一覧化し、報酬と調合の逆引きはブラウザで組み立てます。

採集・交換条件はデータに含まれる情報に限ります。調合の件数はデータ源の収録範囲に従います。画像の読み取り時は、OCRライブラリと日本語モデルの取得にネット接続が必要です。
