'use strict';

(() => {
  const names = {fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍'};
  const monsters = window.wildsMonsters.toSorted((a, b) => a.name.localeCompare(b.name, 'ja'));
  const chosen = new Set();
  const selectedParts = new Map();
  const wounded = new Set();
  const typeNames = {slash: '斬撃', blunt: '打撃', pierce: '弾'};
  const sharpnessFactors = {
    red: [0.5, 0.25], orange: [0.75, 0.5], yellow: [1, 0.75],
    green: [1.05, 1], blue: [1.2, 1.0625], white: [1.32, 1.15], purple: [1.39, 1.25],
  };
  const defaultTypes = {
    hammer: 'blunt', 'hunting-horn': 'blunt', bow: 'pierce',
    'light-bowgun': 'pierce', 'heavy-bowgun': 'pierce',
  };
  const byId = id => document.getElementById(id);
  const select = byId('opponent');
  const priority = byId('resistance-priority');

  select.add(new Option('選択してください', ''));
  for (const monster of monsters) select.add(new Option(monster.name, monster.id));
  priority.add(new Option('指定なし', ''));
  for (const [key, name] of Object.entries(names)) priority.add(new Option(`${name}耐性`, key));

  function renderChosen() {
    const list = byId('opponents');
    list.replaceChildren();
    for (const id of chosen) {
      const monster = monsters.find(item => item.id === id);
      const label = document.createElement('label');
      const partSelect = document.createElement('select');
      const preferred = monster.parts.find(part => part.kind === 'head') || monster.parts[0];
      for (const part of monster.parts) partSelect.add(new Option(part.name, part.id));
      const savedPart = monster.parts.find(part => part.id === selectedParts.get(id));
      if (savedPart || preferred) {
        partSelect.value = String((savedPart || preferred).id);
        selectedParts.set(id, Number(partSelect.value));
      }
      partSelect.addEventListener('change', () => {
        selectedParts.set(id, Number(partSelect.value));
        showWeaponMatchups(currentWeapon());
      });
      label.append(`${monster.name}の狙う部位`, partSelect);
      const woundLabel = document.createElement('label');
      const wound = document.createElement('input');
      wound.type = 'checkbox';
      wound.checked = wounded.has(id);
      wound.addEventListener('change', () => {
        if (wound.checked) wounded.add(id);
        else wounded.delete(id);
        showWeaponMatchups(currentWeapon());
      });
      woundLabel.append(wound, `${monster.name}の傷口を攻撃`);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = `${monster.name}を外す`;
      remove.addEventListener('click', () => {
        chosen.delete(id);
        selectedParts.delete(id);
        wounded.delete(id);
        renderChosen();
        showWeaponMatchups(currentWeapon());
      });
      list.append(label, woundLabel, remove);
    }
  }

  byId('opponent-add').addEventListener('click', () => {
    if (!select.value) return;
    chosen.add(Number(select.value));
    renderChosen();
    showWeaponMatchups(currentWeapon());
  });

  function currentWeapon() {
    return window.wildsWeapons.find(weapon => String(weapon.id) === byId('build-weapon').value);
  }

  for (const id of ['hit-type', 'motion-value', 'element-factor', 'sharpness', 'sharpness-hits', 'sharpness-rate', 'hit-critical']) {
    byId(id).addEventListener('input', () => showWeaponMatchups(currentWeapon()));
  }
  byId('build-weapon').addEventListener('change', () => showWeaponMatchups(currentWeapon()));

  function setOpponents(ids, parts = {}, wounds = []) {
    chosen.clear();
    selectedParts.clear();
    wounded.clear();
    for (const id of wounds) wounded.add(id);
    for (const [id, part] of Object.entries(parts)) selectedParts.set(Number(id), part);
    for (const id of ids) if (monsters.some(monster => monster.id === id)) chosen.add(id);
    renderChosen();
  }

  function hitSettings(weapon) {
    const motion = byId('motion-value').valueAsNumber / 100;
    const elementFactor = byId('element-factor').valueAsNumber;
    if (!Number.isFinite(motion) || motion < 0 || motion > 10 ||
        !Number.isFinite(elementFactor) || elementFactor < 0 || elementFactor > 10) return null;
    const ranged = defaultTypes[weapon.kind] === 'pierce';
    const sharpness = byId('sharpness').value;
    const hits = byId('sharpness-hits').valueAsNumber;
    const rate = byId('sharpness-rate').valueAsNumber;
    if (!ranged && sharpness === 'cycle' &&
        (!Number.isInteger(hits) || hits < 1 || hits > 1000 || !Number.isFinite(rate) || rate < 0.1 || rate > 20)) return null;
    return {motion, elementFactor, ranged, sharpness, hits, rate, critical: byId('hit-critical').value,
      type: byId('hit-type').value || defaultTypes[weapon.kind] || 'slash'};
  }

  function effectiveAffinity(weapon, skills, weaknessAffinity) {
    return Math.max(-100, Math.min(100, weapon.affinity + 4 * (skills['見切り'] || 0) + weaknessAffinity));
  }

  function sharpnessFor(weapon, settings, skills = {}, weaknessAffinity = 0) {
    if (settings.ranged) return [1, 1];
    if (settings.sharpness !== 'cycle') return sharpnessFactors[settings.sharpness] || [1, 1];
    if (!weapon.sharpness) return [1, 1];
    const criticalChance = settings.critical === 'positive' ? 1 : settings.critical === 'average' ?
      Math.max(0, effectiveAffinity(weapon, skills, weaknessAffinity)) / 100 : 0;
    const razor = [0, 0.1, 0.25, 0.5][skills['業物'] || 0];
    const master = skills['達人芸'] ? 0.8 * criticalChance : 0;
    const consumption = (1 - razor) * (1 - master);
    const gauge = window.wildsSharpness.gauge(weapon, skills['匠'] || 0);
    const topColor = Object.keys(sharpnessFactors).findLast(color => gauge[color] > 0);
    if (!topColor) return [1, 1];
    const polishHits = Math.min(settings.hits, 30 * (skills['剛刃研磨'] || 0) * settings.rate);
    let remaining = settings.hits - polishHits;
    let physical = polishHits * sharpnessFactors[topColor][0];
    let element = polishHits * sharpnessFactors[topColor][1];
    for (const [color, [rawFactor, elementFactor]] of Object.entries(sharpnessFactors).reverse()) {
      if (!remaining || !gauge[color]) continue;
      const hits = Math.min(remaining, gauge[color] / consumption);
      remaining -= hits;
      physical += hits * rawFactor;
      element += hits * elementFactor;
    }
    return [(physical + remaining * sharpnessFactors.red[0]) / settings.hits,
      (element + remaining * sharpnessFactors.red[1]) / settings.hits];
  }

  function physicalCore(weapon, critical, skills = {}, weaknessAffinity = 0) {
    const attack = skills['攻撃'] || 0;
    const affinity = effectiveAffinity(weapon, skills, weaknessAffinity);
    const positive = [1.25, 1.28, 1.31, 1.34, 1.37, 1.4][skills['超会心'] || 0];
    const raw = weapon.raw * ([1, 1, 1, 1, 1.02, 1.04][attack]) + [0, 3, 5, 7, 8, 9][attack];
    const average = affinity >= 0 ? 1 + affinity / 100 * (positive - 1) : 1 + affinity / 400;
    return raw * ({average, normal: 1, positive, negative: 0.75}[critical] || 1);
  }

  const referenceTarget = {id: null, name: '共通の仮想部位', parts: [{
    id: null, name: '物理45・属性20',
    zones: {slash: 0.45, blunt: 0.45, pierce: 0.45, fire: 0.2, water: 0.2,
      thunder: 0.2, ice: 0.2, dragon: 0.2},
  }]};

  function candidateHits(weapon, skills, opponents = chosen, useReference = false) {
    const settings = hitSettings(weapon);
    if (!settings) return [];
    const {motion, critical, type, elementFactor} = settings;
    const [baseSharpRaw, baseSharpElement] = sharpnessFor(weapon, settings);
    const base = physicalCore(weapon, critical);
    const weaknessLevel = skills['弱点特効'] || 0;
    const selected = useReference ? [referenceTarget] : monsters.filter(monster => opponents.has(monster.id));
    return selected.flatMap(monster => {
      const part = monster.parts.find(entry => entry.id === (useReference ? null : selectedParts.get(monster.id)));
      const zone = part?.zones[type];
      if (!Number.isFinite(zone)) return [];
      const weakBonus = zone >= 0.45 ? [0, 5, 10, 15, 20, 30][weaknessLevel] : 0;
      const woundBonus = wounded.has(monster.id) ? [0, 3, 5, 10, 15, 20][weaknessLevel] : 0;
      const weaknessAffinity = weakBonus + woundBonus;
      const adjusted = physicalCore(weapon, critical, skills, weaknessAffinity);
      const [sharpRaw, sharpElement] = sharpnessFor(weapon, settings, skills, weaknessAffinity);
      const multiplier = motion * zone;
      const elements = (weapon.elements || []).flatMap(({element, raw}) => {
        const elementZone = part.zones[element];
        if (!Number.isFinite(elementZone) || !Number.isFinite(raw)) return [];
        const skill = `${names[element]}属性攻撃強化`;
        const level = skills[skill] || 0;
        const factor = elementFactor * elementZone;
        // Listed flat bonuses are display values; raw element uses one tenth.
        const enhanced = raw * [1, 1, 1.1, 1.2][level] + [0, 4, 5, 6][level];
        return [{name: names[element], skill, level, base: raw * factor * baseSharpElement, adjusted: enhanced * factor * sharpElement}];
      });
      const before = base * multiplier * baseSharpRaw;
      const after = adjusted * multiplier * sharpRaw;
      const mean = key => elements.length ? elements.reduce((total, item) => total + item[key], 0) / elements.length : 0;
      return [{id: monster.id, label: `${monster.name}・${part.name}`, base: before, adjusted: after,
        totalBase: before + mean('base'), totalAdjusted: after + mean('adjusted'),
        weaknessAffinity, elements, sharpRaw, baseSharpRaw}];
    });
  }

  function showWeaponMatchups(weapon) {
    const root = byId('matchup-summary');
    root.replaceChildren();
    document.dispatchEvent(new Event('wilds-matchup-change'));
    if (!weapon || !chosen.size) return;
    const title = document.createElement('h3');
    title.textContent = '部位別の1ヒット試算';
    root.append(title);
    const settings = hitSettings(weapon);
    if (!settings) {
      const invalid = document.createElement('p');
      invalid.textContent = 'モーション値は0〜1000%、属性補正は0〜10、研ぎ直すまでのヒット数は1〜1000、1秒あたりのヒット数は0.1〜20を入力してください。';
      root.append(invalid);
      return;
    }
    const {motion, elementFactor, ranged, type} = settings;
    const [sharpRaw, sharpElement] = sharpnessFor(weapon, settings);
    const core = physicalCore(weapon, settings.critical);
    const weaponLabel = document.createElement('p');
    weaponLabel.textContent = `${weapon.name} ／ 属性・状態異常 ${formatWeaponElements(weapon)}`;
    root.append(weaponLabel);
    const conditions = document.createElement('p');
    const criticalLabel = byId('hit-critical').selectedOptions[0].textContent;
    conditions.textContent = `モーション値 ${motion * 100}% ／ 属性補正 ×${elementFactor} ／ 斬れ味補正 物理×${sharpRaw}・属性×${sharpElement} ／ ${criticalLabel}${ranged ? '（遠隔武器は斬れ味補正なし）' : settings.sharpness === 'cycle' ? ` ／ ${settings.hits}ヒット平均・毎秒${settings.rate}ヒット` : ''}`;
    root.append(conditions);
    const list = document.createElement('ul');
    for (const monster of monsters.filter(item => chosen.has(item.id))) {
      const item = document.createElement('li');
      const weaknesses = monster.weaknesses.filter(weakness => !weakness.condition)
        .toSorted((a, b) => b.level - a.level);
      const strongest = weaknesses.filter(weakness => weakness.level === weaknesses[0]?.level);
      const effective = new Set(weaknesses.map(weakness => weakness.element));
      const matched = (weapon.elements || []).filter(({element}) => effective.has(element));
      const labels = rows => [...new Set(rows.map(({element}) => names[element]).filter(Boolean))].join('・');
      item.textContent = `${monster.name} ／ 主な弱点属性 ${labels(strongest) || 'データ未収録'} ／ 固定武器との一致 ${labels(matched) || 'なし'}`;
      const part = monster.parts.find(entry => entry.id === selectedParts.get(monster.id));
      if (part) {
        const details = document.createElement('div');
        const zone = part.zones[type];
        const physical = Number.isFinite(zone)
          ? `${Math.round(zone * 100)}／物理目安 ${(core * motion * sharpRaw * zone).toFixed(1)}`
          : 'データ未収録';
        const elemental = (weapon.elements || []).map(({element, raw}) => {
          const multiplier = part.zones[element];
          return Number.isFinite(multiplier) && Number.isFinite(raw)
            ? `${names[element]}${Math.round(multiplier * 100)}／属性目安 ${(raw * elementFactor * sharpElement * multiplier).toFixed(1)}`
            : `${names[element]} データ未収録`;
        });
        details.textContent = `${part.name} · ${typeNames[type]}肉質 ${physical}${elemental.length ? ` ／ 属性肉質 ${elemental.join('・')}` : ''}`;
        item.append(details);
      }
      list.append(item);
    }
    root.append(list);
    const note = document.createElement('p');
    note.textContent = '物理目安は会心補正後の基礎攻撃力×モーション値×物理肉質×斬れ味補正。属性目安は基礎属性値×属性補正×属性肉質×斬れ味補正。この欄は武器の基礎性能で試算します。装備スキルの反映結果は各候補に表示します。部位の状態変化、弾・ビン、ゲーム内の丸めは計算外です。';
    root.append(note);
  }

  function formatResistances(pieces) {
    return Object.entries(names).map(([key, name]) => {
      const sum = pieces.reduce((total, piece) => total + (piece.resists?.[key] || 0), 0);
      return `${name}${sum > 0 ? '+' : ''}${sum}`;
    }).join(' ／ ');
  }

  window.wildsMatchups = {chosen, selectedParts, setOpponents, showWeaponMatchups, formatResistances, candidateHits, wounded};
})();
