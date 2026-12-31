// Structured area data for creatures. Used to render field+area badges with map links.
// Fields: sand=隔ての砂原, forest=緋の森, valley=油涌き谷, cliff=氷霧の断崖, ruins=竜都の跡形
window.wildsCreatureAreas = {
  // === 環境生物 ===
  '光蟲': [
    { field: 'sand',   areas: [6, 7, 8, 11, 17] },
    { field: 'forest', areas: [2, 11, 12, 14, 15, 17, 18] },
    { field: 'valley', areas: [9, 13] },
    { field: 'cliff',  areas: [2] },
    { field: 'ruins',  areas: [3, 6] },
  ],
  '不死虫': [
    { field: 'sand',   areas: [2, 4, 5, 7, 9, 14, 16, 17] },
    { field: 'forest', areas: [1, 3, 8, 12, 15, 17] },
    { field: 'valley', areas: [2, 9, 14] },
    { field: 'cliff',  areas: [3, 7, 12] },
    { field: 'ruins',  areas: [2, 6, 8] },
  ],
  'にが虫': [
    { field: 'sand',   areas: [1, 3, 4, 6, 7, 8, 12, 13, 14] },
    { field: 'forest', areas: [1, 3, 8, 9, 10, 12, 13, 14, 18] },
    { field: 'valley', areas: [4, 5, 7, 8] },
    { field: 'ruins',  areas: [1, 2, 4, 6] },
  ],
  '雷光虫': [
    { field: 'sand',   areas: [1, 2, 3, 4, 6, 7, 8, 10, 11, 14] },
    { field: 'ruins',  areas: [6] },
  ],
  '大雷光虫': [
    { field: 'sand',   areas: [1, 3, 8, 11, 13] },
    { field: 'ruins',  areas: [4, 6, 8, 14] },
  ],
  '閃光羽虫': [
    { field: 'sand',   areas: [1, 2, 15] },
    { field: 'forest', areas: [6, 7, 16] },
    { field: 'valley', areas: [9, 13, 15] },
    { field: 'cliff',  areas: [4, 6, 12] },
    { field: 'ruins',  areas: [3, 10] },
  ],
  'スタミナライチュウ': [
    { field: 'sand',   areas: [1, 3, 6, 7, 8, 9, 11, 16, 17] },
    { field: 'forest', areas: [9, 10, 12, 15, 16] },
    { field: 'valley', areas: [1, 4, 12, 13] },
    { field: 'cliff',  areas: [2, 3, 6, 7, 9, 12, 18] },
    { field: 'ruins',  areas: [1, 2] },
  ],
  '回復ミツムシ': [
    { field: 'sand',   areas: [8, 10, 13] },
    { field: 'forest', areas: [1, 5, 8, 12, 15] },
    { field: 'ruins',  areas: [3, 6, 8] },
  ],
  '大回復ミツムシ': [
    { field: 'sand',   areas: [10, 13] },
    { field: 'forest', areas: [5, 8] },
    { field: 'ruins',  areas: [3, 8] },
  ],
  '浄化ミツムシ': [
    { field: 'valley', areas: [8, 11, 14] },
    { field: 'cliff',  areas: [2, 3, 5, 12, 13] },
    { field: 'ruins',  areas: [2, 5, 13] },
  ],
  'カイフクコロモムシ': [
    { field: 'sand',   areas: [1, 2, 4, 7, 8, 9, 14, 15, 16] },
    { field: 'forest', areas: [2, 6, 10, 15] },
    { field: 'valley', areas: [2, 9, 14] },
    { field: 'ruins',  areas: [2, 4, 8] },
  ],
  'ヒンヤリコロモムシ': [
    { field: 'valley', areas: [2, 9, 14] },
  ],
  'ホカホカコロモムシ': [
    { field: 'cliff',  areas: [3, 8, 12] },
  ],
  'シビレガスガエル': [
    { field: 'sand',   areas: [8, 10, 13] },
    { field: 'forest', areas: [5, 8, 12] },
    { field: 'ruins',  areas: [3, 8] },
  ],
  'ニトロガスガエル': [
    { field: 'valley', areas: [2, 9, 15, 16] },
    { field: 'ruins',  areas: [4, 5] },
  ],
  'ネムリガスガエル': [
    { field: 'valley', areas: [8, 14] },
    { field: 'cliff',  areas: [5] },
    { field: 'ruins',  areas: [5] },
  ],
  'ヤミテラシバチ': [
    { field: 'sand',   areas: [4, 6, 7] },
  ],
  '楔虫': [
    { field: 'sand',   areas: [1, 4, 8, 11] },
    { field: 'forest', areas: [2, 8, 15] },
    { field: 'valley', areas: [2, 9] },
    { field: 'cliff',  areas: [3, 8] },
    { field: 'ruins',  areas: [2, 6] },
  ],
  'フンコロガシ': [
    { field: 'sand',   areas: [12] },
  ],
  'バクダンイワコロガシ': [
    { field: 'valley', areas: [2, 9, 14] },
  ],
  'ユキダマコガネ': [
    { field: 'cliff',  areas: [3, 8, 12, 15] },
  ],
  'コノハコビアリ': [
    { field: 'forest', areas: [1, 6, 7, 9] },
  ],
  'ヌマサカズキガニ': [
    { field: 'valley', areas: [2, 8, 9, 14] },
  ],
  'モリサカズキガニ': [
    { field: 'forest', areas: [2, 10] },
  ],
  'コットウサカズキガニ': [
    { field: 'sand',   areas: [6, 17] },
  ],
  'センバチョウ': [
    { field: 'forest', areas: [1, 6] },
  ],
  'ハナショウジョウ': [
    { field: 'forest', areas: [6] },
  ],
  'ジュエルコガネ': [
    { field: 'forest', areas: [1, 2, 6, 10] },
  ],
  'プレミアジュエルコガネ': [
    { field: 'forest', areas: [1, 2] },
  ],
  'ドスヘラクレス': [
    { field: 'forest', areas: [1, 2, 3] },
  ],
  'ゴールデンヘラクレス': [
    { field: 'forest', areas: [1, 2] },
  ],
  '虹色ドスヘラクレス': [
    { field: 'ruins',  areas: [5] },
  ],
  'ケンランプテルス': [
    { field: 'forest', areas: [3, 6, 11, 12, 14, 15, 18] },
  ],
  'オメカシプテルス': [
    { field: 'forest', areas: [12, 15, 17] },
  ],
  'ホムラエリトカゲ': [
    { field: 'valley', areas: [2] },
  ],
  'リンエンエリトカゲ': [
    { field: 'valley', areas: [8, 9, 15] },
  ],
  'クラヤミゲッコー': [
    { field: 'valley', areas: [14] },
  ],
  'クラマシゲッコー': [
    { field: 'forest', areas: [2, 5, 8] },
  ],
  'ウロコウモリ': [
    { field: 'valley', areas: [7, 12] },
    { field: 'forest', areas: [8, 15] },
  ],
  'マタタキウオ': [
    { field: 'valley', areas: [9, 12, 14] },
  ],
  'ハナミアゲ': [
    { field: 'valley', areas: [9, 13] },
  ],
  'タイリンハナミアゲ': [
    { field: 'valley', areas: [13, 14] },
  ],
  'ウスベニホタルエビ': [
    { field: 'valley', areas: [9, 12] },
  ],
  'ヒミズキノボリウオ': [
    { field: 'forest', areas: [8, 12, 17] },
  ],
  'ホシクズイクチス': [
    { field: 'forest', areas: [8, 12] },
  ],
  '皇帝バッタ': [
    { field: 'sand',   areas: [8, 10] },
  ],
  '暴君バッタ': [
    { field: 'ruins',  areas: [6] },
  ],
  'ジロジロ': [
    { field: 'cliff',  areas: [15] },
    { field: 'ruins',  areas: [4, 8] },
  ],
  'ソラナリア': [
    { field: 'cliff',  areas: [12] },
    { field: 'ruins',  areas: [3, 6] },
  ],
  'フワフワクイナ': [
    { field: 'cliff',  areas: [8, 10, 12, 13, 17] },
  ],
  'シウシウ': [
    { field: 'ruins',  areas: [12] },
  ],
  'キョムトン': [
    { field: 'ruins',  areas: [1, 7, 8, 9, 14] },
    { field: 'cliff',  areas: [3, 8, 12] },
    { field: 'valley', areas: [9, 14] },
  ],
  'ギョムドン': [
    { field: 'ruins',  areas: [1, 7, 8, 9, 14] },
  ],
  'ハナヒラムシ': [
    { field: 'ruins',  areas: [2, 6, 8] },
  ],
  'ヌ・ヤヤ': [
    { field: 'valley', areas: [17] },
  ],
  'スナノリュウセイ': [
    { field: 'sand',   areas: [11, 16] },
  ],
  'アシアトノコシ': [
    { field: 'sand',   areas: [11, 12, 13, 16] },
  ],
  'クロカゼカケリ': [
    { field: 'sand',   areas: [8, 10] },
  ],
  'カザキリカケリ': [
    { field: 'sand',   areas: [8, 10] },
  ],
  'アワウタイズク': [
    { field: 'sand',   areas: [8, 10] },
  ],
  'ビセイウタイズク': [
    { field: 'sand',   areas: [8] },
  ],
  'オカホタルエビ': [
    { field: 'sand',   areas: [1] },
  ],
  'ツメコミエリトカゲ': [
    { field: 'sand',   areas: [4, 8, 11] },
  ],
  'スナチリュウツツキ': [
    { field: 'sand',   areas: [8, 11, 16] },
  ],
  'カスミジョロウ': [
    { field: 'sand',   areas: [4, 7, 11] },
    { field: 'ruins',  areas: [2, 6] },
  ],
  'キザシヤンマ': [
    { field: 'forest', areas: [5, 8, 12] },
    { field: 'ruins',  areas: [2, 6] },
  ],

  // === 魚 ===
  'ガライーバ': [
    { field: 'forest', areas: [12, 13, 17] },
  ],
  'ダイオウカジキ': [
    { field: 'forest', areas: [12, 13, 17] },
  ],
  '大食いマグロ': [
    { field: 'forest', areas: [12, 17] },
  ],
  'ニュウドウイカ': [
    { field: 'forest', areas: [17] },
  ],
  'ドストレバリーパーチ': [
    { field: 'forest', areas: [10, 13, 17] },
  ],
  'カセキカンス': [
    { field: 'forest', areas: [16] },
    { field: 'valley', areas: [14] },
  ],
  'コモチアミア': [
    { field: 'sand',   areas: [13] },
    { field: 'forest', areas: [1, 2, 10, 12, 13, 15, 17] },
    { field: 'valley', areas: [12] },
    { field: 'cliff',  areas: [1, 20] },
    { field: 'ruins',  areas: [8, 13] },
  ],

  // === 小型モンスター ===
  'ランゴスタ': [
    { field: 'forest', areas: [6, 8, 13] },
    { field: 'valley', areas: [4, 11, 12] },
    { field: 'cliff',  areas: [3, 6] },
    { field: 'ruins',  areas: [2, 6, 8, 10] },
  ],
  'ブブラチカ': [
    { field: 'sand',   areas: [1, 3] },
  ],
  'ネマラチカ': [
    { field: 'cliff',  areas: [8, 15, 18] },
  ],
  'クラノダス': [
    { field: 'valley', areas: [2, 4, 8, 9, 13, 14] },
  ],
  'バオノス': [
    { field: 'sand',   areas: [4, 11, 12, 13] },
  ],
  'ガジオス': [
    { field: 'sand',   areas: [8, 10] },
    { field: 'forest', areas: [2, 8, 10, 12] },
  ],
  'タリオス': [
    { field: 'sand',   areas: [8, 10, 11, 13, 16] },
  ],
  'ケラトノス': [
    { field: 'sand',   areas: [1, 3, 8, 10, 11, 13] },
  ],
  'ダルトドン': [
    { field: 'sand',   areas: [8, 10] },
    { field: 'forest', areas: [6, 7, 8, 12] },
  ],
  'ピラギル': [
    { field: 'forest', areas: [2, 3, 5, 6, 9, 10, 12, 13] },
  ],
  'コンガ': [
    { field: 'forest', areas: [6, 7, 10, 12] },
  ],
  'ハルプス': [
    { field: 'forest', areas: [2, 6, 9, 10, 12, 15, 17] },
    { field: 'valley', areas: [2] },
  ],
  'ゼレドロン': [
    { field: 'valley', areas: [2, 3, 7, 8, 9, 14] },
  ],
  'ネルスキュラベビー': [
    { field: 'cliff',  areas: [2, 4, 5] },
  ],
  'ブランゴ': [
    { field: 'cliff',  areas: [10, 12, 14] },
  ],
  'ポルケピナ': [
    { field: 'cliff',  areas: [13, 15] },
    { field: 'ruins',  areas: [6, 8] },
  ],
  'ラフマー': [
    { field: 'cliff',  areas: [6, 7, 8, 9, 10, 12, 13, 17] },
    { field: 'ruins',  areas: [2, 3, 4, 6] },
  ],
  '護竜セクレト': [
    { field: 'ruins',  areas: [2, 4, 6, 8, 9] },
  ],
};
