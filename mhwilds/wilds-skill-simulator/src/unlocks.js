'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const storageKey = 'wilds-simulator-unlocks-v1';
  const master = window.wildsUnlockData.rules;
  const normalize = name => name.normalize('NFKC').replace(/[・･\s]/g, '');
  const keyFor = (kind, id) => `${kind}:${id}`;
  const chapterQuests = [
    [40, '森へ'], [40, '土砂降りの向こう側'], [40, '熱き心の行き先に'], [40, '守り続けた者達'],
    [41, '新たなる生態系'], [42, '竜谷に潜む影'], [43, '眠れる竜と薔薇の棘'],
    [51, '凍峰颶風'], [52, '狂界'], [61, '繋がり'],
  ];
  let saved = {rules: {}, confirmed: {}, quests: [], materials: [], chapter: '', chataKeyMaterial: ''};
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (value) saved = {...saved, ...value};
  } catch {
    byId('unlock-status').textContent = '解放記録を読み込めませんでした。';
  }

  function evaluate({rule, confirmedHr, questNames, hr, chapter, chataKeyMaterial, materials = []}) {
    if (Number.isInteger(confirmedHr) && confirmedHr <= hr) {
      return {state: 'confirmed', label: `HR${confirmedHr}で作成を確認`};
    }
    if (!rule?.anyOf?.length) return {state: 'unknown', label: '解放未確認'};
    const completed = new Set(questNames.map(normalize));
    const paths = rule.anyOf.map(path => {
      const chata = path.keyMaterial === '波衣竜の狩猟証Ｓ';
      const obtained = path.keyMaterial && (chata && chataKeyMaterial === 'obtained' ||
        materials.some(name => normalize(name) === normalize(path.keyMaterial)));
      const locked = [
        ...(path.hr && hr < path.hr ? [`HR${path.hr}以上`] : []),
        ...(!obtained && path.materialHr && hr < path.materialHr ? [`通常の入手はHR${path.materialHr}以降`] : []),
      ];
      const pending = [];
      for (const quest of path.quests || []) {
        if (completed.has(normalize(quest))) continue;
        if (chapterQuests.some(([stage, name]) => name === quest && (!chapter || stage === 40))) {
          pending.push(`${quest}の進行状況`);
        }
        else locked.push(quest);
      }
      if (path.hunt && !completed.has(normalize(path.hunt))) pending.push(`${path.hunt}の狩猟記録`);
      if (path.keyMaterial && !obtained) {
        if (chata && chataKeyMaterial === 'missing') locked.push(`★ ${path.keyMaterial}を入手`);
        else pending.push(`★ ${path.keyMaterial}の入手状況`);
      }
      return {locked, pending};
    });
    if (paths.some(({locked, pending}) => !locked.length && !pending.length)) {
      return {state: 'confirmed', label: rule.label || '登録済みの解放条件を充足'};
    }
    const unknown = paths.find(({locked}) => !locked.length);
    if (unknown) {
      return {state: 'unknown', label: `解放未確認（${unknown.pending.join('＋')}）`};
    }
    return {state: 'locked', label: `条件未達（${paths.map(({locked}) => locked.join('＋')).join('／')}）`};
  }

  const stages = [[2, 1], [4, 2], [6, 3], [8, 4], [15, 5], [20, 6], [39, 7], [999, 8]];
  const rarityAtHr = hr => stages.find(([limit]) => hr <= limit)?.[1];

  function get(kind, gear, hr) {
    const key = keyFor(kind, gear.id);
    const confirmed = [saved.confirmed[key], kind === 'weapon' ? confirmedWeaponHr(gear.id) : undefined]
      .filter(Number.isInteger);
    const questNames = [...saved.quests, ...chapterQuests
      .filter(([chapter]) => chapter <= Number(saved.chapter)).map(([, quest]) => quest)];
    if (Number(saved.chapter) >= 52) {
      questNames.push('ゴア・マガラ', '上位ウズ・トゥナ', '上位レ・ダウ', '上位ヌ・エグドラ');
    }
    if (Number(saved.chapter) >= 61) questNames.push('アルシュベルド');
    if (saved.quests.some(quest => normalize(quest) === '淡紅の泡狐がたゆたうか')) questNames.push('タマミツネ');
    return evaluate({rule: saved.rules[key] || master[key], confirmedHr: Math.min(...confirmed),
      questNames, hr, chapter: saved.chapter, chataKeyMaterial: saved.chataKeyMaterial, materials: saved.materials});
  }

  function available(kind, gear, hr, strict = false) {
    const unlock = get(kind, gear, hr);
    if (unlock.state === 'confirmed') return true;
    const rarity = rarityAtHr(hr);
    return unlock.state === 'unknown' && !strict && gear.rarity <= rarity &&
      (kind === 'weapon' || rarity >= 5 || gear.rank === 'low');
  }

  const gearSelect = byId('unlock-gear');
  const kind = byId('unlock-type');
  const status = byId('unlock-status');
  const selectedKey = () => gearSelect.value ? keyFor(kind.value, gearSelect.value) : '';

  function persist(next, message) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      saved = next;
      status.textContent = message;
      document.dispatchEvent(new Event('wilds-unlocks-change'));
      return true;
    } catch {
      status.textContent = '解放記録を保存できませんでした。';
      return false;
    }
  }

  function fillRule() {
    const key = selectedKey();
    const rule = saved.rules[key] || master[key];
    byId('unlock-hr').value = rule?.anyOf?.[0]?.hr || '';
    byId('unlock-quest').value = rule?.anyOf?.[0]?.quests?.[0] || '';
    byId('unlock-source').value = rule?.source || '';
  }

  for (const [id, field] of [['cleared-chapter', 'chapter'], ['chata-key-material', 'chataKeyMaterial']]) {
    const select = byId(id);
    select.value = saved[field];
    select.addEventListener('change', () => {
      if (!persist({...saved, [field]: select.value}, '進行状況を保存しました。')) select.value = saved[field];
    });
  }

  function refreshGear() {
    const weapons = kind.value === 'weapon';
    const query = normalize(byId('unlock-query').value);
    const items = weapons ? window.wildsWeapons.filter(item => item.kind === byId('kind').value) :
      window.wildsEquipment.armor;
    const previous = gearSelect.value;
    gearSelect.replaceChildren(new Option('選択してください', ''));
    for (const item of items.filter(item => normalize(item.name).includes(query))) {
      gearSelect.add(new Option(`${item.name}（レア${item.rarity}）`, item.id));
    }
    if ([...gearSelect.options].some(option => option.value === previous)) gearSelect.value = previous;
    fillRule();
  }

  function refreshQuests() {
    const list = byId('unlock-quest-list');
    list.replaceChildren();
    for (const name of saved.quests) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${name}をクリア済みから外す`;
      button.addEventListener('click', () => {
        if (persist({...saved, quests: saved.quests.filter(quest => quest !== name)}, 'クリア記録を更新しました。')) {
          refreshQuests();
        }
      });
      list.append(button);
    }
  }

  kind.addEventListener('change', () => { gearSelect.value = ''; refreshGear(); });
  byId('kind').addEventListener('change', refreshGear);
  byId('unlock-query').addEventListener('input', refreshGear);
  gearSelect.addEventListener('change', fillRule);
  byId('unlock-quest-add').addEventListener('click', () => {
    const input = byId('unlock-cleared-quest');
    const name = normalize(input.value);
    if (!name || saved.quests.some(quest => normalize(quest) === name)) {
      status.textContent = name ? 'このクエストは登録済みです。' : 'クリア済みのクエスト名を入力してください。';
      return;
    }
    if (persist({...saved, quests: [...saved.quests, input.value.trim()]}, '達成済みの記録を追加しました。')) {
      input.value = '';
      refreshQuests();
    }
  });
  const knownKeyMaterials = [...new Set(Object.values(master)
    .flatMap(rule => rule.anyOf.map(path => path.keyMaterial)).filter(Boolean))];
  byId('unlock-key-materials').append(...knownKeyMaterials.map(name => new Option(name)));
  byId('unlock-key-add').addEventListener('click', () => {
    const input = byId('unlock-key-material');
    const name = knownKeyMaterials.find(material => normalize(material) === normalize(input.value));
    if (!name) {
      status.textContent = '一覧から入手済みのキー素材を指定してください。';
      return;
    }
    recordMaterial(name);
    input.value = '';
  });
  byId('unlock-save').addEventListener('click', () => {
    const key = selectedKey();
    const input = byId('unlock-hr');
    const hr = input.value === '' ? null : input.valueAsNumber;
    const quest = normalize(byId('unlock-quest').value);
    if (!key || (hr === null && !quest) || (hr !== null && (!Number.isInteger(hr) || hr < 1 || hr > 999))) {
      status.textContent = '装備を選び、必要HR（1〜999）か必要クエストを入力してください。';
      return;
    }
    const rule = {anyOf: [{hr, quests: quest ? [quest] : []}], source: byId('unlock-source').value.trim()};
    persist({...saved, rules: {...saved.rules, [key]: rule}}, '解放条件を保存しました。');
  });
  byId('unlock-confirm').addEventListener('click', () => {
    const key = selectedKey();
    const hr = byId('hr').valueAsNumber;
    if (!key || !Number.isInteger(hr) || hr < 1 || hr > 999) {
      status.textContent = '装備を選び、現在のHRを入力してください。';
      return;
    }
    const prior = saved.confirmed[key];
    const confirmedHr = Math.min(prior || hr, hr);
    persist({...saved, confirmed: {...saved.confirmed, [key]: confirmedHr}}, `HR${confirmedHr}で作成を確認済みにしました。`);
  });
  byId('unlock-remove').addEventListener('click', () => {
    const key = selectedKey();
    if (!key || (!saved.rules[key] && !saved.confirmed[key])) return;
    const rules = {...saved.rules};
    const confirmed = {...saved.confirmed};
    delete rules[key];
    delete confirmed[key];
    if (persist({...saved, rules, confirmed}, 'この装備のローカル記録を削除しました。')) fillRule();
  });

  refreshGear();
  refreshQuests();
  function recordMaterial(name) {
    const chata = normalize(name) === normalize('波衣竜の狩猟証Ｓ');
    if (chata && saved.chataKeyMaterial === 'obtained' ||
        !chata && saved.materials.some(material => normalize(material) === normalize(name))) return;
    const next = chata ? {...saved, chataKeyMaterial: 'obtained'} :
      {...saved, materials: [...saved.materials, name]};
    if (persist(next, '素材の入手を記録しました。') && chata) byId('chata-key-material').value = 'obtained';
  }

  window.wildsUnlocks = {get, evaluate, available, rarityAtHr, recordMaterial,
    keyMaterialFor: id => master[keyFor('weapon', id)]?.anyOf[0].keyMaterial};
  document.dispatchEvent(new Event('wilds-unlocks-change'));
})();
