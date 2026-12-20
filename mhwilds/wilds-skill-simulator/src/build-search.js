'use strict';

(() => {
  const parts = ['head', 'chest', 'arms', 'waist', 'legs'];
  const levels = (skills, targets) => targets.map(({name, pieces}) =>
    pieces ? 0 : skills.filter(([skill]) => skill === name).reduce((sum, [, level]) => sum + level, 0));
  const add = (a, b, goals) => a.map((level, i) => Math.min(goals[i], level + b[i]));

  function decorate(start, slots, available, goals, targets) {
    const options = available.map(jewel => ({
      ...jewel, levels: levels(jewel.skills, targets),
    })).filter(jewel => jewel.levels.some(Boolean));
    const remaining = options.map(jewel => jewel.count);
    const failures = new Set();

    function visit(index, current) {
      if (current.every((level, i) => level === goals[i])) return [];
      if (index === slots.length) return null;
      const key = [index, current.join(','), remaining.join(',')].join('|');
      if (failures.has(key)) return null;
      const [kind, size] = slots[index];

      for (const [j, jewel] of options.entries()) {
        if (jewel.kind !== kind || jewel.slot > size || remaining[j] === 0) continue;
        const next = add(current, jewel.levels, goals);
        if (next.every((level, i) => level === current[i])) continue;
        remaining[j]--;
        const tail = visit(index + 1, next);
        remaining[j]++;
        if (tail) return [{jewel, kind, size}, ...tail];
      }
      const empty = visit(index + 1, current);
      if (empty) return empty;
      failures.add(key);
      return null;
    }

    return visit(0, start);
  }

  const WEAPON_KIND_OFFENSE = {
    'great-sword':   ['集中', '溜打強化', '抜刀術【力】'],
    'sword-shield':  ['体術', 'ランナー'],
    'dual-blades':   ['体術', 'ランナー'],
    'long-sword':    ['抜刀術【技】', '心眼'],
    'hammer':        ['集中', 'ＫＯ術', '溜打強化', '鈍器使い'],
    'hunting-horn':  ['笛吹き名人', 'ＫＯ術'],
    'lance':         [],
    'gunlance':      ['砲術', '砲弾装填'],
    'switch-axe':    ['集中', '高速変形'],
    'charge-blade':  ['集中'],
    'insect-glaive': ['飛燕', '集中'],
    'bow':           ['チャージマスター', '体術', 'ランナー', 'フォースショット', 'ファーストショット'],
    'light-bowgun':  ['速射強化', '弾導強化', '通常弾・通常矢強化', '散弾・剛射強化', '貫通弾・竜の矢強化', '特殊射撃強化'],
    'heavy-bowgun':  ['特殊射撃強化', '砲術', '通常弾・通常矢強化', '散弾・剛射強化', '貫通弾・竜の矢強化'],
  };

  function findBuilds({weapon, armor, jewels, charm, targets, fixed = {}, priority = '', defenseFirst = false, offense = null, scoringSkills = null, rankOffense = true, fillOffense = false, extraJewels = jewels, exactBudget = null}) {
    const offenseNames = scoringSkills?.map(({name}) => name) ?? (offense ? [...new Set([
      // 武器スロット系（armor built-in でも有効）
      '攻撃', '見切り', '超会心', '業物', '達人芸', '匠', '剛刃研磨',
      // 防具スロット系
      '弱点特効', '渾身', '連撃', '逆恨み', '逆襲', '挑戦者', '急襲', '攻勢',
      // 武器種固有
      ...(WEAPON_KIND_OFFENSE[weapon.kind] || []),
      // 属性
      ...(weapon.elements || []).map(({element}) =>
        `${{fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍'}[element]}属性攻撃強化`),
    ])] : []);
    const offenseTargets = scoringSkills ?? offenseNames.map(name => ({name}));
    const offenseCaps = scoringSkills?.map(({pieces, level}) => pieces || level) ?? offenseNames.map(name =>
      name === '達人芸' ? 1 :
      ['溜打強化', '飛燕', '速射強化', '通常弾・通常矢強化', '散弾・剛射強化', '貫通弾・竜の矢強化'].includes(name) ? 1 :
      ['笛吹き名人', '特殊射撃強化', '砲弾装填'].includes(name) ? 2 :
      ['業物', '剛刃研磨', '渾身', '逆襲', '急襲',
       '集中', '抜刀術【力】', '抜刀術【技】', 'ランナー', 'ＫＯ術', '鈍器使い',
       'チャージマスター', '弾導強化', '砲術', '高速変形', 'フォースショット', 'ファーストショット', '心眼',
      ].includes(name) || name.endsWith('属性攻撃強化') ? 3 : 5);
    const offenseVector = skills => levels(skills, offenseTargets);
    const offenseWeight = boosts => scoringSkills ? offense(Object.fromEntries(
      offenseNames.map((name, index) => [name, boosts[index]]))) : boosts.reduce((total, level) => total + level, 0);
    const goals = targets.map(target => target.pieces || target.level);
    const score = state => state.levels.reduce((sum, level) => sum + level, 0);
    const capacity = state => state.slots.reduce((sum, size) => sum + size, 0);
    const preferred = (a, b) => b.resistance - a.resistance || b.defense - a.defense;
    const order = (a, b) => score(b) - score(a) || (rankOffense ? offenseWeight(b.offense) - offenseWeight(a.offense) : 0) ||
      (defenseFirst ? preferred(a, b) : 0) || capacity(b) - capacity(a) || preferred(a, b);
    // 武器のグループスキルによるセットスキル部位数への貢献
    const wg = weapon.groups || [];
    const weaponGroupLevels = targets.map(({name, pieces}) => pieces && wg.includes(name) ? 1 : 0);
    const weaponGroupOffense = scoringSkills
      ? scoringSkills.map(({name, pieces}) => pieces && wg.includes(name) ? 1 : 0)
      : offenseNames.map(() => 0);
    let states = [{
      pieces: [], levels: add(add(levels(weapon.skills, targets), weaponGroupLevels, goals), levels(charm?.skills || [], targets), goals),
      offense: add(add(offenseVector(weapon.skills), weaponGroupOffense, offenseCaps), offenseVector(charm?.skills || []), offenseCaps),
      slots: [], defense: 0, resistance: 0,
    }];
    let limited = false;

    for (const part of parts) {
      const candidates = armor.filter(piece => piece.kind === part &&
        (!fixed[part] || piece.id === fixed[part]));
      const distinct = new Map();
      for (const piece of candidates) {
        const ordinary = levels(piece.skills, targets);
        const boost = targets.map(({name, pieces}, i) =>
          pieces ? Number(piece.groups?.includes(name)) || 0 : ordinary[i]);
        const offenseBoost = offenseVector(piece.skills);
        if (scoringSkills) scoringSkills.forEach(({pieces, name}, index) => {
          if (pieces && piece.groups?.includes(name)) offenseBoost[index] = 1;
        });
        const key = [boost.join(','), piece.slots.toSorted().join(','), offenseBoost.join(',')].join('|');
        const resistance = piece.resists?.[priority] || 0;
        const option = {piece, boost, offenseBoost, resistance, defense: piece.defense};
        if (!distinct.has(key) || preferred(option, distinct.get(key)) < 0) {
          distinct.set(key, option);
        }
      }

      const next = new Map();
      armorStates: for (const state of states) {
        for (const {piece, boost, offenseBoost, resistance} of distinct.values()) {
          if (exactBudget && exactBudget.left-- <= 0) {
            limited = true;
            break armorStates;
          }
          const candidate = {
            pieces: [...state.pieces, piece],
            levels: add(state.levels, boost, goals),
            offense: add(state.offense, offenseBoost, offenseCaps),
            slots: [...state.slots, ...piece.slots].sort((a, b) => a - b),
            defense: state.defense + piece.defense,
            resistance: state.resistance + resistance,
          };
          const key = [candidate.levels.join(','), candidate.slots.join(','), candidate.offense.join(',')].join('|');
          if (!next.has(key) || preferred(candidate, next.get(key)) < 0) next.set(key, candidate);
        }
      }
      if (exactBudget && limited) return {results: [], limited: true};
      if (!exactBudget && next.size > 300) limited = true;
      states = exactBudget ? [...next.values()] : [...next.values()].sort(order).slice(0, 300);
    }

    const evaluations = new Map();
    function evaluate(vector) {
      if (!offense) return 0;
      const key = vector.join(',');
      if (!evaluations.has(key)) evaluations.set(key, offense(Object.fromEntries(
        offenseNames.map((name, i) => [name, vector[i]]))));
      return evaluations.get(key);
    }

    const options = fillOffense ? extraJewels.map(jewel => ({jewel, boost: offenseVector(jewel.skills)}))
      .filter(({boost}) => boost.some(Boolean)) : [];

    function fillEmptySlots(build) {
      const empty = [...build.slotPool];
      const used = new Map();
      for (const {jewel, kind, size} of build.decorations) {
        const index = empty.findIndex(([slotKind, slotSize]) => slotKind === kind && slotSize === size);
        empty.splice(index, 1);
        used.set(jewel.id, (used.get(jewel.id) || 0) + 1);
      }
      let vector = build.applied;
      const extra = [];
      let score = build.offenseScore;
      while (empty.length) {
        let best = null;
        for (const {jewel, boost} of options) {
          if ((used.get(jewel.id) || 0) >= jewel.count) continue;
          const index = empty.findIndex(([kind, size]) => kind === jewel.kind && size >= jewel.slot);
          if (index < 0) continue;
          const next = add(vector, boost, offenseCaps);
          const value = evaluate(next);
          if (value <= score + 1e-9) continue;
          if (!best || value > best.value || (value === best.value && empty[index][1] < empty[best.index][1])) {
            best = {jewel, index, next, value};
          }
        }
        if (!best) break;
        const [[kind, size]] = empty.splice(best.index, 1);
        extra.push({jewel: best.jewel, kind, size});
        used.set(best.jewel.id, (used.get(best.jewel.id) || 0) + 1);
        vector = best.next;
        score = best.value;
      }
      return {...build, decorations: [...build.decorations, ...extra], extra, offenseScore: score};
    }

    const exactOptions = exactBudget ? jewels.flatMap(jewel => {
      const required = levels(jewel.skills, targets);
      const boost = offenseVector(jewel.skills);
      return jewel.count && (required.some(Boolean) || boost.some(Boolean)) ?
        [{jewel, required, boost}] : [];
    }) : [];

    function exactDecorations(state, slots) {
      const options = exactOptions.filter(({jewel}) =>
        slots.some(([kind, size]) => kind === jewel.kind && size >= jewel.slot));
      const remaining = options.map(({jewel}) => jewel.count);
      const used = [];
      const visited = new Map();
      const attainable = [goals.map(() => 0)];
      const fitCounts = [options.map(() => 0)];
      for (const [kind, size] of slots.toReversed()) {
        const fits = options.map(({jewel}) => jewel.kind === kind && jewel.slot <= size);
        const maximum = goals.map((_, i) => options.reduce((max, option, j) =>
          fits[j] ? Math.max(max, option.required[i]) : max, 0));
        attainable.push(attainable.at(-1).map((value, i) => value + maximum[i]));
        fitCounts.push(fitCounts.at(-1).map((count, j) => count + Number(fits[j])));
      }
      let best = null;

      function visit(index, minimum, required, boosts) {
        const slotsLeft = slots.length - index;
        if (required.some((level, i) => level + attainable[slotsLeft][i] < goals[i])) return;
        const stock = remaining.map((count, j) => Math.min(count, fitCounts[slotsLeft][j]));
        const key = [index, minimum, required.join(','), boosts.join(','), stock.join(',')].join('|');
        if ((visited.get(key) ?? Infinity) <= used.length) return;
        if (exactBudget.left-- <= 0) {
          limited = true;
          return;
        }
        visited.set(key, used.length);
        if (required.every((level, i) => level === goals[i])) {
          const value = evaluate(boosts);
          if (!best || value > best.offenseScore ||
              (value === best.offenseScore && used.length < best.decorations.length)) {
            best = {...state, decorations: [...used], offenseScore: value};
          }
        }
        if (index === slots.length) return;
        const [kind, size] = slots[index];
        const sameNext = slots[index + 1]?.[0] === kind && slots[index + 1]?.[1] === size;
        for (let j = minimum; j < options.length && !limited; j++) {
          const {jewel, required: contribution, boost} = options[j];
          if (!remaining[j] || jewel.kind !== kind || jewel.slot > size) continue;
          const nextRequired = add(required, contribution, goals);
          const nextBoosts = add(boosts, boost, offenseCaps);
          if (nextRequired.every((v, k) => v === required[k]) &&
              nextBoosts.every((v, k) => v === boosts[k])) continue;
          remaining[j]--;
          used.push({jewel, kind, size});
          visit(index + 1, sameNext ? j : 0, nextRequired, nextBoosts);
          used.pop();
          remaining[j]++;
        }
        let following = index + 1;
        while (slots[following]?.[0] === kind && slots[following]?.[1] === size) following++;
        if (!limited) visit(following, 0, required, boosts);
      }

      visit(0, 0, state.levels, state.offense);
      return best;
    }

    const results = [];
    for (const state of states) {
      const slots = [
        ...weapon.slots.map(size => ['weapon', size]),
        ...(charm?.slots || []),
        ...state.slots.map(size => ['armor', size]),
      ].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
      if (exactBudget) {
        const best = exactDecorations(state, slots);
        if (best) results.push(best);
        if (limited) break;
        continue;
      }
      const decorations = decorate(state.levels, slots, jewels, goals, targets);
      if (!decorations) continue;
      const applied = decorations.reduce((sum, {jewel}) =>
        add(sum, offenseVector(jewel.skills), offenseCaps), state.offense);
      results.push({...state, decorations, applied, slotPool: slots, offenseScore: evaluate(applied)});
    }
    const rank = (a, b) => (rankOffense ? b.offenseScore - a.offenseScore : 0) ||
      (defenseFirst ? b.defense - a.defense : b.resistance - a.resistance) ||
      a.decorations.length - b.decorations.length || b.defense - a.defense;
    results.sort(rank);
    const ranked = !exactBudget && options.length ?
      results.slice(0, rankOffense ? 32 : 8).map(fillEmptySlots) : results;
    if (rankOffense && ranked !== results) ranked.sort(rank);
    return {results: ranked.slice(0, 8), limited: limited || (rankOffense && !exactBudget && options.length > 0 && results.length > 32)};
  }

  window.wildsBuildSearch = {findBuilds, parts, weaponKindOffense: WEAPON_KIND_OFFENSE};
})();
