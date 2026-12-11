'use strict';

// Quest IDs are normalized Japanese names. Each equipment key includes its kind.
const chataUnlockSource = 'https://mhwilds.com/ida/286096.html';
const lagiacrusArmorUnlock = {
  anyOf: [{hr: 31, quests: ['狂界', '森の闢獣', '海と陸と森の共震']}],
  source: 'https://gamewith.jp/mhwilds/490781',
};
window.wildsUnlockData = {rules: {
  'weapon:624': {anyOf: [{quests: ['新たなる生態系']}], source: chataUnlockSource},
  'weapon:625': {
    anyOf: [{keyMaterial: '波衣竜の狩猟証Ｓ'}],
    source: chataUnlockSource,
  },
}};

// The capture quest provides the upper-rank materials used to unlock both armor sets.
for (const id of [609, 610, 611, 612, 613, 620, 621, 622, 623, 624]) {
  window.wildsUnlockData.rules[`armor:${id}`] = lagiacrusArmorUnlock;
}

{
  const source = 'https://gamewith.jp/mhwilds/470561';
  const groups = [
    [/^(ホープ|レザー|チェーン|ボーン|アロイ|チャタ|トリス|ラバラ|コンガ|プポル|ゲリョス|クック|レイア|ドシャグマ|バーラ|スキュラ|ヒラバミ|アジャラ|ブランゴ|グラビド|レウス|ブラチカ|タリオス|ピラギル|ランゴ|クラノ|ネラチカ).*[αβ]$/, {hr: 10, quests: ['新たなる生態系']}],
    [/^(インゴット|護竜セクレト|護闢獣|護火竜|護兇爪竜|護雷顎竜|シーウー|ガライー).*[αβ]$/, {hr: 20, quests: ['眠れる竜と薔薇の棘']}],
    [/^(ドーベル|ダマスク|ダハディラ).*[αβ]$/, {hr: 32, quests: ['凍峰颶風']}],
    [/^トゥナムル.*[αβ]$/, {hr: 34, quests: ['凍峰颶風'], hunt: '上位ウズ・トゥナ'}],
    [/^レダゼルト.*[αβ]$/, {hr: 34, quests: ['凍峰颶風'], hunt: '上位レ・ダウ'}],
    [/^エグゾルス.*[αβ]$/, {hr: 34, quests: ['凍峰颶風'], hunt: '上位ヌ・エグドラ'}],
    [/^ゴア.*[αβ]$/, {hr: 34, quests: ['凍峰颶風'], hunt: 'ゴア・マガラ'}],
    [/^(シュバルカ|護鎖刃竜|ギルドエース|竜王の隻眼).*[αβ]$/, {hr: 40, quests: ['繋がり']}],
    [/^アーティア.*α$/, {hr: 40, quests: ['凍峰颶風', '守るべきもの']}],
    [/^ミツネ.*[αβ]$/, {hr: 21, quests: ['眠れる竜と薔薇の棘', '淡紅の泡狐がたゆたうか']}],
    [/^レギオス.*[αβ]$/, {hr: 31, quests: ['狂界', '空裂く翼']}],
    [/^無垢ナル.*[αβ]$/, {hr: 50, quests: ['萌芽の産声']}],
    [/^ベイル.*α$/, {hr: 41, quests: ['繋がり'], hunt: 'オメガ・プラネテス'}, 'https://gamex.jp/monster-hunter-wilds/title-update-hunts'],
    [/^オメガ.*α$/, {hr: 100, quests: ['零式オメガ・プラネテス検証戦']}],
    [/^ゴグ.*[αβ]$/, {hr: 100, hunt: 'ゴグマジオス'}],
    [/^レダゼルト.*γ$/, {hr: 50, keyMaterial: '煌雷竜の狩猟証γ'}],
    [/^トゥナムル.*γ$/, {hr: 50, keyMaterial: '波衣竜の狩猟証γ'}],
    [/^エグゾルス.*γ$/, {hr: 100, keyMaterial: '獄焔蛸の狩猟証γ'}],
    [/^ダハディラ.*γ$/, {hr: 100, keyMaterial: '凍峰竜の狩猟証γ'}],
    [/^シュバルカ.*γ$/, {hr: 100, keyMaterial: '鎖刃竜の狩猟証γ'}],
    [/^封印の眼帯α$|^シャドウアイα$|^ラウンドアイα$/, {hr: 31, keyMaterial: '花舞のカタログ'}],
    [/^一枚羽根の首飾りα$/, {hr: 31, keyMaterial: '首飾りチケット'}],
    [/^にくきゅうミトンα$/, {hr: 31, keyMaterial: 'にくきゅうチケット'}],
    [/^スカルフェイスα$/, {hr: 41, keyMaterial: 'スカルチケット'}],
    [/^(ゼレドロ|ティアドロップグラス|キトゥンアイ).*α$/, {hr: 41, keyMaterial: '夢灯のカタログ'}],
    [/^(アンダーリムグラス|ハートグラス)α$/, {hr: 21, keyMaterial: '踊火のカタログ'}, 'https://gamewith.jp/mhwilds/506849'],
    [/^アイルーフェイクα$/, {hr: 16, keyMaterial: 'アイルーチケット'}],
    [/^ドシャグマフェイクα$/, {hr: 9, keyMaterial: 'ドシャグマのスケッチ'}],
    [/^封印の龍骸布α$/, {hr: 21, keyMaterial: '封印の龍骸布'}],
    [/^ハナショウジョウα$/, {hr: 9, keyMaterial: 'ハナショウチケット'}],
    [/^調査隊の耳飾りα$/, {hr: 9, keyMaterial: '調査隊耳飾りチケット'}],
    [/^ブロッサム.*α$/, {keyMaterial: 'ブロッサムチケット'}],
    [/^ダイバー.*α$/, {keyMaterial: 'ダイバーチケット'}],
    [/^ハーベスト.*α$/, {keyMaterial: 'ハーベストチケット'}],
    [/^オリオン.*α$/, {keyMaterial: 'オリオンチケット'}],
    [/^調査団.*α$/, {keyMaterial: '調査団チケット'}],
    [/^クナファ.*α$/, {keyMaterial: 'ダルトドンの毛織物'}],
    [/^シルド.*α$/, {keyMaterial: 'シルドコットン'}],
    [/^(パピメル|オウビート).*α$/, {keyMaterial: 'オオツノアゲハ'}],
    [/^メルホア.*α$/, {keyMaterial: 'ドスビスカス'}],
    [/^スージャ.*α$/, {keyMaterial: 'スージャ反物'}],
    [/^デスギア.*α$/, {keyMaterial: '禍々しい布'}],
    [/^ハイメタ.*α$/, {keyMaterial: 'ニビイロの金屑'}],
    [/^バトル.*α$/, {keyMaterial: '戦傷のある鱗'}],
    [/^アズズ.*α$/, {keyMaterial: 'アズズのなめし革'}],
    [/^クリーク.*α$/, {keyMaterial: 'レイアコイン'}],
    [/^(スクエアグラス|知略の眼鏡)α$/, {quests: ['その眼鏡は彼女の情熱']}],
    [/^アワウタイズクα$/, {keyMaterial: 'アワウタチケット'}],
    [/^桜波.*α$/, {keyMaterial: '祭事チケット【花舞】'}],
    [/^アーフィ.*α$/, {keyMaterial: '祭事チケット【踊火】'}],
    [/^ゴストゥラ.*α$/, {keyMaterial: '祭事チケット【夢灯】'}],
    [/^セレモニアル.*α$/, {keyMaterial: '祭事チケット【祝謡】'}],
    [/^鬼の.*α$/, {quests: ['強さの頂き、その先へ']}],
    [/^旅立ちのホークハートα$/, {quests: ['狂界', '思いは扉を開けて']}],
    [/^はりきりモリバーα$/, {keyMaterial: 'モリバーのオキニイリ'}],
    [/^(祝福の腰飾り|アナライズアイ|ミラーバイザー)α$/, {keyMaterial: '祝謡のカタログ'}],
    [/^クイーン.*α$/, {quests: ['英傑に愛を込めて']}],
    [/^蒼世ノ侍.*α$/, {hr: 41, keyMaterial: '蒼星の宝玉'}, 'https://gamewith.jp/gamedb/10569/articles/53937'],
    [/^ププロフェイクα$/, {keyMaterial: 'ププロポルのスケッチ'}, 'https://gamewith.jp/mhwilds/546733'],
    [/^フルドレス.*α$/, {keyMaterial: 'フルドレスチケット'}, 'https://game8.jp/mhwilds/765696'],
  ];

  for (const piece of window.wildsEquipment.armor) {
    const match = groups.find(([pattern]) => pattern.test(piece.name));
    if (!match) continue;
    const [, condition, reference = source] = match;
    window.wildsUnlockData.rules[`armor:${piece.id}`] = {anyOf: [condition], source: reference};
  }
}

{
  const weapons = new Map(window.wildsWeapons.map(weapon => [weapon.id, weapon]));
  const story = {
    '新たなる生態系': 9, '眠れる竜と薔薇の棘': 20, '凍峰颶風': 32,
  };
  // Ordinary story routes to these key materials. A recorded acquisition takes precedence.
  const materialHr = {
    '堅竜骨': 30, // ★6 free quests list HR30 as the minimum; unlocking the quest has separate conditions.
    '凍峰竜の狩猟証Ｓ': 32, '煌雷竜の狩猟証Ｓ': 34, '波衣竜の狩猟証Ｓ': 34,
    '獄焔蛸の狩猟証Ｓ': 34, '白熾龍の狩猟証Ｓ': 50,
  };
  for (const [id, page, mission, hunt, keyMaterial] of window.wildsWeaponUnlockRows) {
    const weapon = weapons.get(id);
    if (!weapon) continue;
    const path = {
      ...(mission ? {hr: story[mission], quests: [mission]} : {}),
      ...(hunt ? {hunt} : {}),
      ...(keyMaterial ? {keyMaterial, materialHr: materialHr[keyMaterial]} : {}),
    };
    if (hunt === 'アルシュベルド') Object.assign(path, {hr: 40, quests: ['繋がり']});
    if (hunt === 'ゴア・マガラ') Object.assign(path, {hr: 34, quests: ['凍峰颶風']});
    if (hunt === 'タマミツネ') Object.assign(path, {hr: 21, quests: ['眠れる竜と薔薇の棘']});
    window.wildsUnlockData.rules[`weapon:${id}`] = {
      anyOf: [path], source: `https://mhwilds.com/ida/${page}.html`,
    };
  }
}

{
  const rules = window.wildsUnlockData.rules;
  const groups = [
    [/^海竜の/, lagiacrusArmorUnlock.anyOf[0], 'https://gamewith.jp/mhwilds/490781'],
    [/^千刃竜の/, {hr: 31, quests: ['狂界', '空裂く翼']}, 'https://gamewith.jp/mhwilds/505025'],
    [/^(泡狐竜の|泡立つ上滑液$)/, {hr: 21, quests: ['眠れる竜と薔薇の棘', '淡紅の泡狐がたゆたうか']}, 'https://gamewith.jp/mhwilds/484821'],
    [/^使い古されたピッケル$/, {hr: 41, keyMaterial: '使い古されたピッケル'}, 'https://gamewith.jp/mhwilds/515061'],
    [/^蒼星の宝玉$/, {hr: 41, keyMaterial: '蒼星の宝玉'}, 'https://gamewith.jp/gamedb/10569/articles/53937'],
    [/^煌雷竜の狩猟証Ｓ$/, {keyMaterial: '煌雷竜の狩猟証Ｓ', materialHr: 34}, 'https://mhwilds.com/ida/283874.html'],
    [/^こんがり肉のレシピ本$/, {hr: 41, keyMaterial: 'こんがり肉のレシピ本'}, 'https://gamewith.jp/mhwilds/529165'],
    [/^イタズラネコの人相書$/, {hr: 41, keyMaterial: 'イタズラネコの人相書'}, 'https://gamewith.jp/mhwilds/541788'],
    [/^踊火のカタログ$/, {hr: 21, keyMaterial: '踊火のカタログ'}, 'https://gamewith.jp/mhwilds/506849'],
    [/^オメガデータ２\.０$/, {hr: 100, keyMaterial: 'オメガデータ２.０'}, 'https://gamewith.jp/mhwilds/521144'],
    [/^オメガの/, {hr: 41, quests: ['繋がり'], hunt: 'オメガ・プラネテス'}, 'https://gamex.jp/monster-hunter-wilds/title-update-hunts'],
  ];
  for (const weapon of window.wildsWeapons) {
    const key = `weapon:${weapon.id}`;
    const recipe = window.wildsWeaponRecipes[weapon.id];
    const paths = [recipe?.craft, recipe?.upgrade].filter(Boolean);
    const match = groups.find(([pattern]) => paths.length && paths.every(path =>
      path.materials.some(([, name]) => pattern.test(name))));
    if (match && (!rules[key] || weapon.id >= 1067)) {
      const [, condition, source] = match;
      rules[key] = {anyOf: [condition], source};
    }
    if (!rules[key] && paths.length === 1 && recipe.craft && !recipe.craft.materials.length && weapon.rarity >= 6) {
      const gog = weapon.id >= 1139;
      const condition = gog ? {hr: 100, quests: ['繋がり'], hunt: 'ゴグマジオス'} :
        weapon.rarity === 8 ? {hr: 40, quests: ['繋がり']} :
          {hr: weapon.rarity === 7 ? 30 : 20, quests: ['眠れる竜と薔薇の棘']};
      rules[key] = {anyOf: [condition], source: 'https://gamex.jp/monster-hunter-wilds/artian-weapons'};
    }
  }
}

{
  const rules = window.wildsUnlockData.rules;
  const source = 'https://gamewith.jp/mhwilds/470561';
  const lower = [
    [/^(ホープ|レザー|チェーン|ボーン)/, {}],
    [/^チャタ/, {hunt: 'チャタカブラ'}],
    [/^トリス/, {hunt: 'ケマトリス'}],
    [/^ドシャグマ/, {hunt: 'ドシャグマ'}],
    [/^コンガ/, {hunt: 'ババコンガ'}],
    [/^ラバラ/, {hunt: 'ラバラ・バリナ'}],
    [/^バーラ/, {hunt: 'バーラハーラ'}],
    [/^プポル/, {hunt: 'ププロポル'}],
    [/^スキュラ/, {hunt: 'ネルスキュラ'}],
    [/^ヒラバミ/, {hunt: 'ヒラバミ'}],
    [/^アジャラ/, {hunt: 'アジャラカン'}],
    [/^護闢獣/, {hunt: '護竜ドシャグマ'}],
    [/^護火竜/, {hunt: '護竜リオレウス'}],
    [/^護鎖刃竜/, {hunt: '護竜アルシュベルド'}],
    [/^護兇爪竜/, {hunt: '護竜オドガロン亜種'}],
    [/^シーウー/, {hunt: 'シーウー'}],
    [/^アロイ/, {quests: ['森へ']}],
    [/^インゴット/, {quests: ['熱き心の行き先に']}],
    [/^護竜セクレト/, {hunt: '護竜アルシュベルド'}],
    [/^トゥナムル(ヘルム|メイル|アーム)/, {hunt: '護竜アルシュベルド'}],
    [/^トゥナムル/, {hunt: 'ウズ・トゥナ'}],
    [/^レダゼルト(ヘルム|メイル)/, {hunt: 'レ・ダウ'}],
    [/^レダゼルト/, {hunt: '護竜アルシュベルド'}],
    [/^エグゾルス(ヘルム|アーム)/, {hunt: 'ヌ・エグドラ'}],
    [/^エグゾルス/, {hunt: '護竜アルシュベルド'}],
    [/^ブラチカ/, {hunt: 'ブブラチカ'}],
    [/^タリオス/, {hunt: 'タリオス'}],
    [/^ピラギル/, {hunt: 'ピラギル'}],
    [/^ランゴ/, {hunt: 'ランゴスタ'}],
    [/^クラノダス/, {hunt: 'クラノダス'}],
    [/^ネラチカ/, {hunt: 'ネマラチカ'}],
    [/^ガライー/, {keyMaterial: '咬魚の皮'}],
  ];
  const arena = [
    [/^ギルドクロス/, {keyMaterial: 'チャタコイン'}],
    [/^健啖家の耳飾りα$/, {quests: ['闘技大会：チャタカブラ（Aランク以上）']}],
    [/^献身のピアスα$/, {quests: ['闘技大会：リオレイア（Aランク以上）']}],
  ];
  for (const piece of window.wildsEquipment.armor) {
    const key = `armor:${piece.id}`;
    if (rules[key]) continue;
    const conditions = piece.rank === 'low' ? lower : arena;
    const match = conditions.find(([pattern]) => pattern.test(piece.name));
    if (match) rules[key] = {anyOf: [match[1]], source};
  }

  for (const weapon of window.wildsWeapons) {
    const key = `weapon:${weapon.id}`;
    const recipe = window.wildsWeaponRecipes[weapon.id];
    if (rules[key] || weapon.rarity !== 1) continue;
    const startingTree = recipe?.previous === null || /^ホープ.*Ⅱ$/.test(weapon.name);
    if (startingTree) {
      rules[key] = {anyOf: [{}], label: '基本レシピ（加工屋で生産・強化）',
        source: 'https://mhwilds.com/'};
    }
  }
}
