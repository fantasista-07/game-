'use strict';

(() => {
  const labels = {none: '無属性', fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍', status: '状態異常'};
  const byId = id => document.getElementById(id);
  const {findBuilds, weaponKindOffense} = window.wildsBuildSearch;
  const matchups = window.wildsMatchups;
  const unlocks = window.wildsUnlocks;

  function gearGroups(weapon) {
    const elements = [...new Set((weapon.elements || []).map(item => item.element))];
    if (weapon.statuses?.length) elements.push('status');
    return elements.length ? elements : ['none'];
  }

  function mount({armor, jewels, caps, sets, partNames, inventory, readLevels, validLevels, describeBuild, line, renderEquipmentSlots, compareCurrent}) {
    const hrInput = byId('hr');
    const chapterCleared = byId('melding-chapter-cleared');
    const syncMeldingOption = () => {
      byId('melding-chapter-option').hidden = hrInput.valueAsNumber !== 40;
    };
    hrInput.addEventListener('input', syncMeldingOption);
    hrInput.addEventListener('change', syncMeldingOption);
    syncMeldingOption();
    for (const link of document.querySelectorAll('[data-open-details]')) {
      link.addEventListener('click', () => {
        document.querySelector(link.hash).open = true;
      });
    }
    function applyFillDecos(weapon, build, allJewels, ownedMap) {
      const remaining = [...build.slotPool];
      for (const {kind, size} of build.decorations) {
        const idx = remaining.findIndex(([k, s]) => k === kind && s === size);
        if (idx >= 0) remaining.splice(idx, 1);
      }
      if (!remaining.length) return build;
      const skillLvs = new Map();
      const baseItems = [weapon, ...build.pieces, ...(build.charm ? [build.charm] : []), ...build.decorations.map(d => d.jewel)];
      for (const item of baseItems) {
        for (const [name, level] of (item.skills || [])) {
          const cap = caps[name] || 7;
          skillLvs.set(name, Math.min((skillLvs.get(name) || 0) + level, cap));
        }
      }
      const hasRoom = j => j.skills.some(([name]) => (skillLvs.get(name) || 0) < (caps[name] || 7));
      const skCats = window.wildsSkillCategories || {};
      const GENERIC_OFFENSE = new Set([
        '攻撃', '見切り', '超会心', '業物', '達人芸', '匠', '剛刃研磨',
        '弱点特効', '渾身', '連撃', '逆恨み', '逆襲', '挑戦者', '急襲', '攻勢',
      ]);
      const ELEM_MAP = {fire:'火', water:'水', thunder:'雷', ice:'氷', dragon:'龍'};
      const offenseSet = new Set([
        ...GENERIC_OFFENSE,
        ...(weaponKindOffense[weapon.kind] || []),
        ...(weapon.elements || []).map(({element}) => ELEM_MAP[element]).filter(Boolean).map(e => `${e}属性攻撃強化`),
      ]);
      const isWeaponOffense = j => j.skills.every(([n]) => offenseSet.has(n)) && j.skills.some(([n]) => offenseSet.has(n));
      // Cat-5 guard/reload skills rank up to 2 for matching weapon kinds
      const GUARD_WEAPONS = new Set(['lance', 'gunlance', 'sword-shield', 'charge-blade']);
      const RANGED_WEAPONS = new Set(['bow', 'light-bowgun', 'heavy-bowgun']);
      const GUARD_SKILLS = new Set(['ガード性能', 'ガード強化']);
      const RANGED_SKILLS = new Set(['回避装填']);
      function effectiveCat(skill) {
        const base = skCats[skill] ?? 999;
        if (base === 5 && GUARD_SKILLS.has(skill) && GUARD_WEAPONS.has(weapon.kind)) return 2;
        if (base === 5 && RANGED_SKILLS.has(skill) && RANGED_WEAPONS.has(weapon.kind)) return 2;
        return base;
      }
      // Fill all 5 categories: 2=汎用防御, 3=耐性系, 4=採取, 5=状況依存防御
      const fillPool = allJewels
        .filter(j => (ownedMap[j.id] || 0) > 0 && (
          isWeaponOffense(j) || j.skills.some(([n]) => effectiveCat(n) >= 2 && effectiveCat(n) <= 5)
        ))
        .sort((a, b) => {
          const pa = isWeaponOffense(a) ? 0 : Math.min(...a.skills.map(([n]) => effectiveCat(n)));
          const pb = isWeaponOffense(b) ? 0 : Math.min(...b.skills.map(([n]) => effectiveCat(n)));
          if (pa !== pb) return pa - pb;
          return b.slot - a.slot || b.skills.reduce((s, [, l]) => s + l, 0) - a.skills.reduce((s, [, l]) => s + l, 0);
        });
      const fillUsed = new Map();
      const fillDecos = [];
      for (const [kind, size] of [...remaining].sort(([, a], [, b]) => b - a)) {
        const best = fillPool.find(j => {
          if (j.kind !== kind || j.slot > size) return false;
          if ((fillUsed.get(j.id) || 0) >= (ownedMap[j.id] || 0)) return false;
          return hasRoom(j);
        });
        if (best) {
          fillUsed.set(best.id, (fillUsed.get(best.id) || 0) + 1);
          fillDecos.push({jewel: best, kind, size});
          for (const [name, level] of best.skills) {
            const cap = caps[name] || 7;
            skillLvs.set(name, Math.min((skillLvs.get(name) || 0) + level, cap));
          }
        }
      }
      return fillDecos.length ? {...build, decorations: [...build.decorations, ...fillDecos]} : build;
    }

    // 採取モード専用フィル：火力系（カテゴリ1）は一切入れない、カテゴリ2〜5のみ
    function applyFillDecosGathering(weapon, build, allJewels, ownedMap) {
      const remaining = [...build.slotPool];
      for (const {kind, size} of build.decorations) {
        const idx = remaining.findIndex(([k, s]) => k === kind && s === size);
        if (idx >= 0) remaining.splice(idx, 1);
      }
      if (!remaining.length) return build;
      const skillLvs = new Map();
      const baseItems = [weapon, ...build.pieces, ...(build.charm ? [build.charm] : []), ...build.decorations.map(d => d.jewel)];
      for (const item of baseItems) {
        for (const [name, level] of (item.skills || [])) {
          const cap = caps[name] || 7;
          skillLvs.set(name, Math.min((skillLvs.get(name) || 0) + level, cap));
        }
      }
      const hasRoom = j => j.skills.some(([name]) => (skillLvs.get(name) || 0) < (caps[name] || 7));
      const skCats = window.wildsSkillCategories || {};
      const GUARD_WEAPONS = new Set(['lance', 'gunlance', 'sword-shield', 'charge-blade']);
      const RANGED_WEAPONS = new Set(['bow', 'light-bowgun', 'heavy-bowgun']);
      const GUARD_SKILLS = new Set(['ガード性能', 'ガード強化']);
      const RANGED_SKILLS = new Set(['回避装填']);
      function effectiveCat(skill) {
        const base = skCats[skill] ?? 999;
        if (base === 5 && GUARD_SKILLS.has(skill) && GUARD_WEAPONS.has(weapon.kind)) return 2;
        if (base === 5 && RANGED_SKILLS.has(skill) && RANGED_WEAPONS.has(weapon.kind)) return 2;
        return base;
      }
      // 採取モード専用優先度：採取系(4) > 耐性系(3) > 汎用防御(2) > 状況依存(5)
      function gatherPriority(skill) {
        const c = effectiveCat(skill);
        if (c === 4) return 1;
        if (c === 3) return 2;
        if (c === 2) return 3;
        if (c === 5) return 4;
        return 999;
      }
      const fillPool = allJewels
        .filter(j => (ownedMap[j.id] || 0) > 0 && j.skills.some(([n]) => effectiveCat(n) >= 2 && effectiveCat(n) <= 5))
        .sort((a, b) => {
          const pa = Math.min(...a.skills.map(([n]) => gatherPriority(n)));
          const pb = Math.min(...b.skills.map(([n]) => gatherPriority(n)));
          if (pa !== pb) return pa - pb;
          return b.slot - a.slot || b.skills.reduce((s, [, l]) => s + l, 0) - a.skills.reduce((s, [, l]) => s + l, 0);
        });
      const fillUsed = new Map();
      const fillDecos = [];
      for (const [kind, size] of [...remaining].sort(([, a], [, b]) => b - a)) {
        const best = fillPool.find(j => {
          if (j.kind !== kind || j.slot > size) return false;
          if ((fillUsed.get(j.id) || 0) >= (ownedMap[j.id] || 0)) return false;
          return hasRoom(j);
        });
        if (best) {
          fillUsed.set(best.id, (fillUsed.get(best.id) || 0) + 1);
          fillDecos.push({jewel: best, kind, size});
          for (const [name, level] of best.skills) {
            const cap = caps[name] || 7;
            skillLvs.set(name, Math.min((skillLvs.get(name) || 0) + level, cap));
          }
        }
      }
      return fillDecos.length ? {...build, decorations: [...build.decorations, ...fillDecos]} : build;
    }

    function recommend(fixedWeapon) {
      const output = byId(fixedWeapon ? 'build-results' : 'hr-recommend-results');
      const status = byId(fixedWeapon ? 'build-status' : 'hr-recommend-status');
      output.replaceChildren();
      const hr = byId('hr').valueAsNumber;
      if (!Number.isInteger(hr) || hr < 1 || hr > 999) {
        status.textContent = 'HRを1〜999で入力してください。';
        return;
      }
      const rarity = unlocks.rarityAtHr(hr);
      const kind = byId('kind').value;
      const kindName = byId('kind').selectedOptions[0].textContent;
      const strict = byId('verified-gear-only').checked;
      const unlockFor = (type, gear) => unlocks.get(type, gear, hr);
      const available = (type, gear) => unlocks.available(type, gear, hr, strict);
      const selected = fixedWeapon
        ? (eligibleWeapon(fixedWeapon) ? [fixedWeapon] : [])
        : window.wildsWeapons.filter(weapon => weapon.kind === kind && eligibleWeapon(weapon) && available('weapon', weapon));
      if (fixedWeapon && !selected.length) {
        status.textContent = `${fixedWeapon.name}：HR${hr}・${kindName}の候補外です。HRや武器種の設定を確認してください。`;
        return;
      }
      const useReference = matchups.chosen.size === 0;
      const hitsFor = (weapon, skills) => matchups.candidateHits(weapon, skills, matchups.chosen, useReference);
      const average = hits => hits.reduce((sum, hit) => sum + hit.totalAdjusted, 0) / hits.length;
      const scored = selected.map(weapon => ({weapon, base: hitsFor(weapon, {})}));
      const count = useReference ? 1 : matchups.chosen.size;
      if (scored.some(({base}) => base.length !== count)) {
        status.textContent = '部位の肉質データ、または試算条件の入力値を確認してください。';
        return;
      }

      const requested = readLevels('');
      const targets = requested.map(([name, level]) => ({
        name, level, pieces: sets[name]?.find(rank => rank.level === level)?.pieces,
      }));
      if (!validLevels(requested) ||
          targets.some(({name, level, pieces}) => level > (caps[name] || 7) || (sets[name] && !pieces))) {
        status.textContent = '必須スキルの重複とLvを確認してください。';
        return;
      }
      const owned = inventory();
      const charmId = byId('charm').value;
      const charms = charmId === 'all'
        ? (owned.charms.length ? owned.charms : [null])
        : [owned.charms.find(charm => charm.id === charmId) || null];
      const allowMissing = byId('allow-missing').checked;
      syncMeldingOption();
      const meldingHr = hr === 40 && chapterCleared.checked ? 41 : hr;
      const canMeld = id => meldingHr >= (window.wildsJewelMelding[id] ?? Infinity);
      const stock = jewels.map(jewel => ({
        ...jewel, count: allowMissing || canMeld(jewel.id) ? 99 : owned.jewels[jewel.id] || 0,
      })).filter(jewel => jewel.count);
      const armorCandidates = armor.filter(piece => available('armor', piece));
      const results = new Map();
      let populated = 0;
      const statusBase = `HR${hr}・${fixedWeapon?.name || kindName} ／ ${strict ? '解放を確認できる装備だけ' :
        `解放未確認の装備はレア${rarity}以下を候補`}${byId('confirmed').checked ? ' ／ 解放確認済みの武器のみ' : ''}`;
      if (!selected.length || new Set(armorCandidates.map(piece => piece.kind)).size < partNames.length) {
        status.textContent = statusBase + ' ／ 武器または防具5部位の候補がそろっていません。';
        return;
      }
      status.textContent = statusBase + ' ／ シミュレーション中...';
      setTimeout(() => {
        line(output, 'p', useReference ?
          '相手未指定のため、物理肉質45・属性肉質20の仮想部位で比較。' :
          '指定した各相手・部位の1ヒット試算を平均。');
        line(output, 'p', fixedWeapon ?
          '選択した武器を固定した概算です。状態異常の蓄積や発動ダメージは加算していません。' :
          '各属性で武器単体の試算値が高い上位3本から防具を探索する概算です。状態異常の蓄積や発動ダメージは加算していません。');

        const resistNonNeg = byId('resist-nonneg')?.checked;
        let armorForSearch = armorCandidates;
        if (resistNonNeg) {
          // 厳格フィルター: 全属性 >= 0 → 5部位揃えば合計も必ず全プラス
          const strict = armorCandidates.filter(p =>
            Object.values(p.resists || {}).every(v => v >= 0)
          );
          // 緩和フィルター: 全属性 >= -3
          const lenient = armorCandidates.filter(p =>
            Object.values(p.resists || {}).every(v => v >= -3)
          );
          if (new Set(strict.map(p => p.kind)).size >= 5) armorForSearch = strict;
          else if (new Set(lenient.map(p => p.kind)).size >= 5) armorForSearch = lenient;
          // どちらも揃わなければ制約なし（後でノートを表示）
        }
        const groups = fixedWeapon ? [[gearGroups(fixedWeapon)[0], 'おすすめ防具']] : Object.entries(labels);
        for (const [group, label] of groups) {
          const shortlist = scored.filter(({weapon}) => gearGroups(weapon).includes(group))
            .toSorted((a, b) => average(b.base) - average(a.base)).slice(0, 3);
          const groupBlock = document.createElement('article');
          line(groupBlock, 'h3', label);
          const entries = shortlist.flatMap(({weapon, base}) => {
            if (!results.has(weapon.id)) {
              const offense = skills => average(hitsFor(weapon, skills));
              let best = null;
              for (const charm of charms) {
                const build = findBuilds({weapon, armor: armorForSearch, jewels: stock, targets, charm,
                  offense, fillOffense: true, extraJewels: jewels.flatMap(jewel => owned.jewels[jewel.id] ?
                    [{...jewel, count: owned.jewels[jewel.id]}] : [])}).results[0];
                if (build && (!best || build.offenseScore > best.offenseScore)) best = {...build, charm};
              }
              results.set(weapon.id, best);
            }
            const build = results.get(weapon.id);
            return build ? [{weapon, base, build}] : [];
          }).sort((a, b) => b.build.offenseScore - a.build.offenseScore);
          output.append(groupBlock);
          const first = entries[0];
          if (!first) {
            line(groupBlock, 'p', shortlist.length ? '指定したスキル・所持品で組める構成が見つかりませんでした。' :
              'この範囲の武器に候補がありません。');
          } else {
            populated++;
            const {weapon, base, build} = first;
            line(groupBlock, 'h4', `${weapon.name}（レア${weapon.rarity}） · ${unlockFor('weapon', weapon).label}`);
            line(groupBlock, 'p', `属性・状態異常 ${formatWeaponElements(weapon)}`);
            const displayBuild = applyFillDecos(weapon, build, jewels, owned.jewels);
            const DEF_BONUS = [0, 5, 10, 15, 20, 25, 35, 50];
            const ELEM_RESIST_SKILLS = {fire:'火耐性', water:'水耐性', thunder:'雷耐性', ice:'氷耐性', dragon:'龍耐性'};
            const resistBonus = lv => [0, 6, 12, 20][Math.min(lv, 3)];
            function getEffStats(bld) {
              const totals = {};
              for (const item of [weapon, ...bld.pieces, ...(bld.charm ? [bld.charm] : []), ...bld.decorations.map(d => d.jewel)]) {
                for (const [name, level] of (item.skills || [])) totals[name] = Math.min((totals[name] || 0) + level, caps[name] || 7);
              }
              const effDef = bld.defense + (DEF_BONUS[Math.min(totals['防御'] || 0, 7)] || 0);
              const effRes = Object.fromEntries(Object.entries(ELEM_RESIST_SKILLS).map(([e, sk]) =>
                [e, bld.pieces.reduce((s, p) => s + (p.resists?.[e] || 0), 0) + resistBonus(totals[sk] || 0)]));
              return {effDef, effRes};
            }
            const sBefore = getEffStats(build);
            const sAfter = getEffStats(displayBuild);
            const fmtRes = r => [['火','fire'],['水','water'],['雷','thunder'],['氷','ice'],['龍','dragon']]
              .map(([l, e]) => `${l}${r[e] >= 0 ? '+' : ''}${r[e]}`).join(' ');
            const resLabels = [['火', 'fire'], ['水', 'water'], ['雷', 'thunder'], ['氷', 'ice'], ['龍', 'dragon']];
            const resTotals = resLabels.map(([, key]) => sBefore.effRes[key]);
            const metrics = document.createElement('div');
            metrics.className = 'build-result-metrics';
            line(metrics, 'p', `1ヒットの物理＋属性目安（スキル反映前 → 後）　${average(base).toFixed(1)} → ${build.offenseScore.toFixed(1)}`);
            const defChanged = sAfter.effDef !== sBefore.effDef;
            line(metrics, 'p', defChanged ? `防御力　${sBefore.effDef} → ${sAfter.effDef}` : `基礎防御力　${build.defense}`);
            const resistChanged = Object.keys(ELEM_RESIST_SKILLS).some(e => sBefore.effRes[e] !== sAfter.effRes[e]);
            line(metrics, 'p', resistChanged
              ? `属性耐性　${fmtRes(sBefore.effRes)} → ${fmtRes(sAfter.effRes)}`
              : `属性耐性　${fmtRes(sBefore.effRes)}`);
            if (resistNonNeg && resTotals.some(v => v < 0)) {
              const neg = resLabels.filter((_, i) => resTotals[i] < 0).map(([lbl]) => lbl).join('・');
              line(metrics, 'p', `※ ${neg}耐性がマイナスです。この条件ではプラスにできる構成が見つかりませんでした。`);
            }
            groupBlock.append(metrics);
            renderEquipmentSlots(groupBlock, weapon, displayBuild, unlockFor);
            const counts = new Map();
            for (const {jewel} of displayBuild.decorations) counts.set(jewel.id, (counts.get(jewel.id) || 0) + 1);
            const details = describeBuild(weapon, displayBuild, counts);
            window.wildsSharpness.render(groupBlock, weapon, details.skills['匠']);
            window.wildsSkillDetails.appendActive(groupBlock, details.skills, 'h5');
            line(groupBlock, 'p', `装飾品 ${[...counts].map(([id, qty]) => {
              const missing = Math.max(0, qty - (owned.jewels[id] || 0));
              const acquisition = canMeld(id) ? 'マカ錬金' : '不足';
              return `${jewels.find(jewel => jewel.id === id).name} ×${qty}${missing ? `（${acquisition} ${missing}）` : ''}`;
            }).join('、') || 'なし'}`)
            compareCurrent(groupBlock, details, candidate => {
              const candidateWeapon = window.wildsWeapons.find(item => item.id === candidate.weapon.id);
              if (!candidateWeapon) return NaN;
              const opponents = matchups.chosen;
              const hits = matchups.candidateHits(candidateWeapon, candidate.skills, opponents, !opponents.size);
              return hits.length === (opponents.size || 1) ? average(hits) : NaN;
            });
            if (entries.length > 1) line(groupBlock, 'p', `比較候補 ${entries.slice(1)
              .map(({weapon, build}) => `${weapon.name} ${build.offenseScore.toFixed(1)}`).join(' ／ ')}`);
            const weaponRec = window.wildsWeaponRecipes?.[String(weapon.id)];
            if (weaponRec) {
              const recDetails = document.createElement('details');
              recDetails.style.cssText = 'margin-top:.6rem;font-size:.88rem';
              const recSummary = document.createElement('summary');
              recSummary.textContent = '武器の作成素材';
              recDetails.append(recSummary);
              for (const [label, recipe] of [['生産', weaponRec.craft], ['強化', weaponRec.upgrade]]) {
                if (!recipe) continue;
                const mats = recipe.materials.map(([, name, qty]) => `${name}×${qty}`).join('　');
                const p = document.createElement('p');
                p.style.margin = '.3rem 0';
                p.textContent = `${label} ${recipe.zenny.toLocaleString('ja-JP')}z　${mats || '素材なし'}`;
                recDetails.append(p);
              }
              groupBlock.append(recDetails);
            }
            if (window.wildsArmorRecipes && build.pieces?.length) {
              const armorRecDetails = document.createElement('details');
              armorRecDetails.style.cssText = 'margin-top:.6rem;font-size:.88rem';
              const armorRecSummary = document.createElement('summary');
              armorRecSummary.textContent = '防具の作成素材';
              armorRecDetails.append(armorRecSummary);
              for (const piece of build.pieces) {
                const rec = window.wildsArmorRecipes[String(piece.id)];
                if (!rec?.craft) continue;
                const mats = rec.craft.materials.map(([, name, qty]) => `${name}×${qty}`).join('　');
                const p = document.createElement('p');
                p.style.margin = '.3rem 0';
                p.textContent = `${piece.name}　${rec.craft.zenny.toLocaleString('ja-JP')}z　${mats || '素材なし'}`;
                armorRecDetails.append(p);
              }
              if (armorRecDetails.children.length > 1) groupBlock.append(armorRecDetails);
            }
          }
        }
        status.textContent = statusBase + (!fixedWeapon ? ` ／ ${populated}分類で構成を表示` : '');
      }, 0);
    }

    // ── シチュエーション別採取専用シミュレーション ────────────────────
    const GATHERING_SITUATIONS = {
      // 先達の導き(3部位)=探索者の幸運、革細工の柔性(3部位)=採集の達人
      // 両立には巨戟アーティア武器のグループスキルが必要（武器groups対応は今後）
      gather: ['全般', [['先達の導き', 1, 5], ['革細工の柔性', 1, 5],
        ['地質学', 3, 4], ['植生学', 4, 4],
        ['昆虫標本の達人', 1, 4], ['環境適応', 2, 2], ['ハンター生活', 1, 2]]],
      fish: ['釣り', [['ハンター生活', 1, 5], ['環境適応', 2, 2], ['早食い', 1, 2],
        ['威嚇', 3, 2], ['腹減り耐性', 3, 1], ['スタミナ急速回復', 2, 1]]],
      honey: ['ハチミツ', [['甲虫の知らせ', 1, 5], ['ハンター生活', 1, 3],
        ['早食い', 1, 2], ['環境適応', 2, 1]]],
      egg: ['運搬', [['ハンター生活', 1, 5], ['ランナー', 3, 3], ['整備', 5, 3],
        ['威嚇', 3, 2], ['スタミナ急速回復', 2, 2], ['体術', 3, 1]]],
    };

    function recommendGathering(situationKey) {
      const [name, skills] = GATHERING_SITUATIONS[situationKey];
      const goals = skills.map(([name, level, weight]) => ({
        name, level, weight, pieces: sets[name]?.find(rank => rank.level === level)?.pieces,
      }));
      // 採取モードは必須条件なし、スコアリングのみで最適構成を探す
      const requiredTargets = [];
      const output = byId('hr-gather-results');
      const status = byId('hr-gather-status');
      output.replaceChildren();
      const hr = byId('hr').valueAsNumber;
      if (!Number.isInteger(hr) || hr < 1 || hr > 999) {
        status.textContent = 'HRを1〜999で入力してください。';
        return;
      }
      const transport = situationKey === 'egg';
      if (transport) {
        const guide = document.createElement('section');
        line(guide, 'h3', 'ロイヤルアイルーの探しもの');
        line(guide, 'p', 'HR9から。オトモンのタマゴ4個を納品。緋の森のエリア6（花咲く岩場）とエリア12（北東部）に簡易キャンプを設置しておくと、運搬距離を短くできます。');
        line(guide, 'p', '卵を拾う前にルートを確認し、隠れ身の装衣や不動の装衣、スリンガー閃光弾を準備。整備は装衣の再使用を早めます。');
        const source = document.createElement('a');
        source.href = 'https://gamewith.jp/mhwilds/545382';
        source.textContent = 'クエスト攻略とキャンプの位置';
        guide.append(source);
        output.append(guide);
        if (hr < 9) {
          status.textContent = '「ロイヤルアイルーの探しもの」の受注目安はHR9です。';
          return;
        }
      }
      // 採取モードは素材確認不要なので非strictで判定（HRベースのレアリティ制限のみ）
      const avail = (type, gear) => unlocks.available(type, gear, hr, false);
      const unlockFor = (type, gear) => unlocks.get(type, gear, hr);
      const skCats = window.wildsSkillCategories || {};

      const armorCandidates = armor.filter(p => avail('armor', p));

      if (new Set(armorCandidates.map(p => p.kind)).size < partNames.length) {
        status.textContent = `採取モード：${name} ／ HR${hr}で防具の5部位がそろいません。`;
        return;
      }

      // 武器は操作感に影響しないので現在の武器種から任意の1本を使用
      const kind = byId('kind').value;
      const selectedId = byId('build-weapon')?.value;
      const weaponForSearch = window.wildsWeapons.find(w => String(w.id) === selectedId && w.kind === kind && avail('weapon', w))
        || window.wildsWeapons.find(w => w.kind === kind && avail('weapon', w))
        || window.wildsWeapons.find(w => avail('weapon', w));
      if (!weaponForSearch) {
        status.textContent = '利用可能な武器が見つかりません。HRや武器種を確認してください。';
        return;
      }

      const owned = inventory();
      const meldingHr = hr === 40 && byId('melding-chapter-cleared')?.checked ? 41 : hr;
      const canMeld = id => meldingHr >= (window.wildsJewelMelding[id] ?? Infinity);
      const allowMissing = byId('allow-missing').checked;
      // 採取モード：採取・ユーティリティ系装飾品は常に利用可能扱い（高スロット防具を優先させるため）
      const stock = jewels
        .map(j => {
          const isGatherJewel = !transport && skCats[j.skills[0]?.[0]] === 4;
          const count = allowMissing || canMeld(j.id) || isGatherJewel ? 99 : owned.jewels[j.id] || 0;
          return {...j, count};
        })
        .filter(j => j.count);
      const charmId = byId('charm').value;
      const charmsForSearch = charmId === 'all'
        ? (owned.charms.length ? owned.charms : [null])
        : [owned.charms.find(c => c.id === charmId) || null];

      const gatherScore = levels => goals.reduce((sum, goal) => {
        const level = levels[goal.name] || 0;
        const completion = goal.pieces ? Number(level >= goal.pieces) : Math.min(level, goal.level) / goal.level;
        return sum + goal.weight * completion;
      }, 0);

      status.textContent = `採取モード：${name} ／ シミュレーション中...`;

      setTimeout(() => {
        // アーティア武器は採取グループスキルを選択可能（先達の導き or 革細工の柔性）
        const isArtia = /^アーティア/.test(weaponForSearch.name);
        const setGoalNames = goals.filter(g => g.pieces).map(g => g.name);
        const artiaGroupOptions = isArtia && setGoalNames.length
          ? [null, ...setGoalNames]
          : [null];

        function search(targets) {
          let best = null;
          let bestWeapon = weaponForSearch;
          for (const group of artiaGroupOptions) {
            const w = group ? {...weaponForSearch, groups: [group]} : weaponForSearch;
            for (const charm of charmsForSearch) {
              const result = findBuilds({
                weapon: w, armor: armorCandidates, jewels: stock,
                targets, charm, offense: gatherScore, scoringSkills: goals, fillOffense: true,
              }).results[0];
              if (result && (!best || result.offenseScore > best.offenseScore)) {
                best = {...result, charm};
                bestWeapon = w;
              }
            }
          }
          return best ? {build: best, weapon: bestWeapon} : null;
        }
        const found = search(requiredTargets);
        const best = found?.build;
        const effectiveWeapon = found?.weapon ?? weaponForSearch;

        if (!best) {
          line(output, 'p', '構成が見つかりませんでした。「未所持の装飾品も含める」を有効にするか、HRを変更してください。');
          status.textContent = `採取モード：${name} ／ 構成が見つかりませんでした`;
          return;
        }

        const article = document.createElement('article');
        line(article, 'h3', `${name}　おすすめ装備`);
        const displayBest = applyFillDecosGathering(effectiveWeapon, best, jewels, owned.jewels);
        const DEF_BONUS_G = [0, 5, 10, 15, 20, 25, 35, 50];
        const ELEM_SK_G = {fire:'火耐性', water:'水耐性', thunder:'雷耐性', ice:'氷耐性', dragon:'龍耐性'};
        const resistBonusG = lv => [0, 6, 12, 20][Math.min(lv, 3)];
        function getEffStatsG(bld) {
          const totals = {};
          for (const item of [effectiveWeapon, ...bld.pieces, ...(bld.charm ? [bld.charm] : []), ...bld.decorations.map(d => d.jewel)]) {
            for (const [name, level] of (item.skills || [])) totals[name] = Math.min((totals[name] || 0) + level, caps[name] || 7);
          }
          const effDef = bld.defense + (DEF_BONUS_G[Math.min(totals['防御'] || 0, 7)] || 0);
          const effRes = Object.fromEntries(Object.entries(ELEM_SK_G).map(([e, sk]) =>
            [e, bld.pieces.reduce((s, p) => s + (p.resists?.[e] || 0), 0) + resistBonusG(totals[sk] || 0)]));
          return {effDef, effRes};
        }
        const gBefore = getEffStatsG(best);
        const gAfter = getEffStatsG(displayBest);
        const fmtResG = r => [['火','fire'],['水','water'],['雷','thunder'],['氷','ice'],['龍','dragon']]
          .map(([l, e]) => `${l}${r[e] >= 0 ? '+' : ''}${r[e]}`).join(' ');
        const metrics = document.createElement('div');
        metrics.className = 'build-result-metrics';
        const gDefChanged = gAfter.effDef !== gBefore.effDef;
        line(metrics, 'p', gDefChanged ? `防御力　${gBefore.effDef} → ${gAfter.effDef}` : `基礎防御力　${best.defense}`);
        const gResistChanged = Object.keys(ELEM_SK_G).some(e => gBefore.effRes[e] !== gAfter.effRes[e]);
        if (gResistChanged) line(metrics, 'p', `属性耐性　${fmtResG(gBefore.effRes)} → ${fmtResG(gAfter.effRes)}`);
        article.append(metrics);
        renderEquipmentSlots(article, effectiveWeapon, displayBest, unlockFor);

        const counts = new Map();
        for (const {jewel} of displayBest.decorations) counts.set(jewel.id, (counts.get(jewel.id) || 0) + 1);
        const details = describeBuild(effectiveWeapon, displayBest, counts);
        const achievedSkills = details.skills;

        // 目標スキル達成状況
        const skillDiv = document.createElement('div');
        skillDiv.style.cssText = 'margin:.6rem 0;padding:.5rem .8rem;background:var(--surface,#f5f8f5);border-radius:.4rem;border:1px solid var(--border,#ddd)';
        const skillTitle = document.createElement('p');
        skillTitle.textContent = '目標スキルの達成状況：';
        skillTitle.style.cssText = 'font-weight:bold;font-size:.88rem;margin:0 0 .3rem';
        skillDiv.append(skillTitle);
        for (const {name, level, pieces, weight} of goals) {
          const achieved = achievedSkills[name] || 0;
          const p = document.createElement('p');
          p.style.margin = '.15rem 0';
          p.style.fontSize = '.88rem';
          const target = pieces ? `${pieces}部位` : `Lv${level}`;
          const threshold = pieces || level;
          p.textContent = `${name} ${target}（優先度${weight}） · ${achieved >= threshold ? '達成' :
            achieved > 0 ? (pieces ? `${achieved}部位` : `Lv${achieved}`) + 'まで達成' : '未達成'}`;
          skillDiv.append(p);
        }
        article.append(skillDiv);

        window.wildsSharpness.render(article, effectiveWeapon, details.skills['匠']);
        window.wildsSkillDetails.appendActive(article, achievedSkills, 'h5');

        line(article, 'p', `装飾品 ${[...counts].map(([id, qty]) => {
          const missing = Math.max(0, qty - (owned.jewels[id] || 0));
          const acq = canMeld(id) ? 'マカ錬金' : '不足';
          return `${jewels.find(j => j.id === id).name} ×${qty}${missing ? `（${acq} ${missing}）` : ''}`;
        }).join('、') || 'なし'}`);

        compareCurrent(article, details, () => NaN);
        output.append(article);
        status.textContent = `採取モード：${name} ／ HR${hr}`;
      }, 0);
    }

    for (const [key, [name]] of Object.entries(GATHERING_SITUATIONS)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.addEventListener('click', () => recommendGathering(key));
      byId('situation-buttons').append(button);
    }

    byId('recommend-hr').addEventListener('click', () => recommend(null));
    byId('recommend-fixed-weapon').addEventListener('click', () => {
      const id = byId('build-weapon').value;
      const weapon = window.wildsWeapons.find(item => String(item.id) === id);
      if (!weapon) {
        byId('build-status').textContent = '武器一覧から武器を選択してください。';
        return;
      }
      recommend(weapon);
      byId('build-status').scrollIntoView({block: 'nearest'});
    });

    // ── おすすめ防具 プリセット保存・呼び出し ──────────────────────────
    const hrPresetKey = 'wilds-hr-recommend-presets-v1';
    let hrPresets = [];
    try { hrPresets = JSON.parse(localStorage.getItem(hrPresetKey) || '[]') || []; } catch {}

    function saveHrPresets() {
      try { localStorage.setItem(hrPresetKey, JSON.stringify(hrPresets)); } catch {}
    }

    function readHrFields() {
      const weaponId = byId('build-weapon')?.value;
      const weaponName = byId('build-weapon-input')?.value?.trim();
      return {
        hr: byId('hr')?.valueAsNumber ?? '',
        kind: byId('kind')?.value ?? '',
        skill1: byId('skill-1')?.value ?? '',
        level1: byId('level-1')?.valueAsNumber ?? 1,
        skill2: byId('skill-2')?.value ?? '',
        level2: byId('level-2')?.valueAsNumber ?? 1,
        skill3: byId('skill-3')?.value ?? '',
        level3: byId('level-3')?.valueAsNumber ?? 1,
        charm: byId('charm')?.value ?? '',
        resistNonNeg: byId('resist-nonneg')?.checked ?? false,
        weapon: weaponId ? {id: weaponId, name: weaponName || ''} : null,
      };
    }

    function applyHrPreset(preset) {
      const hrEl = byId('hr');
      if (hrEl) { hrEl.value = preset.hr ?? ''; hrEl.dispatchEvent(new Event('input')); }
      const kindEl = byId('kind');
      if (kindEl) { kindEl.value = preset.kind || ''; kindEl.dispatchEvent(new Event('change')); }
      for (const [n, sk, lv] of [
        [1, preset.skill1, preset.level1], [2, preset.skill2, preset.level2], [3, preset.skill3, preset.level3],
      ]) {
        const s = byId(`skill-${n}`);
        if (s) { s.value = sk || ''; window.wildsSkillCombos?.[`skill-${n}`]?.refresh(); }
        if (byId(`level-${n}`)) byId(`level-${n}`).value = lv || 1;
      }
      if (byId('charm')) byId('charm').value = preset.charm || '';
      const resistEl = byId('resist-nonneg');
      if (resistEl) { resistEl.checked = !!preset.resistNonNeg; resistEl.dispatchEvent(new Event('change')); }
      if (preset.weapon) {
        const sel = byId('build-weapon');
        if (sel) { sel.value = String(preset.weapon.id); sel.dispatchEvent(new Event('change')); }
        const inp = byId('build-weapon-input');
        if (inp) inp.value = preset.weapon.name || '';
      }
    }

    function showHrPresetList() {
      const sel = byId('hr-preset-list');
      if (!sel) return;
      sel.replaceChildren(new Option('選択してください', ''));
      for (const p of hrPresets) sel.add(new Option(p.name, p.name));
    }

    function hrPresetStatus(msg) {
      const el = byId('hr-preset-status');
      if (el) el.textContent = msg;
    }

    byId('hr-preset-add')?.addEventListener('click', () => {
      const name = byId('hr-preset-name')?.value.trim();
      if (!name) { hrPresetStatus('保存名を入力してください。'); return; }
      if (hrPresets.some(p => p.name === name)) { hrPresetStatus('同じ名前のプリセットがあります。上書き保存を使ってください。'); return; }
      hrPresets.push({name, ...readHrFields()});
      saveHrPresets();
      showHrPresetList();
      const sel = byId('hr-preset-list');
      if (sel) sel.value = name;
      hrPresetStatus(`「${name}」を保存しました。`);
    });

    byId('hr-preset-load')?.addEventListener('click', () => {
      const name = byId('hr-preset-list')?.value;
      const preset = hrPresets.find(p => p.name === name);
      if (!preset) { hrPresetStatus('呼び出すプリセットを選択してください。'); return; }
      applyHrPreset(preset);
      hrPresetStatus(`「${name}」を呼び出しました。`);
    });

    byId('hr-preset-update')?.addEventListener('click', () => {
      const name = byId('hr-preset-list')?.value;
      if (!hrPresets.some(p => p.name === name)) { hrPresetStatus('プリセットを選択してください。'); return; }
      hrPresets = hrPresets.map(p => p.name === name ? {name, ...readHrFields()} : p);
      saveHrPresets();
      hrPresetStatus(`「${name}」を上書き保存しました。`);
    });

    byId('hr-preset-delete')?.addEventListener('click', () => {
      const name = byId('hr-preset-list')?.value;
      if (!hrPresets.some(p => p.name === name)) { hrPresetStatus('プリセットを選択してください。'); return; }
      hrPresets = hrPresets.filter(p => p.name !== name);
      saveHrPresets();
      showHrPresetList();
      hrPresetStatus(`「${name}」を削除しました。`);
    });

    showHrPresetList();

    window.wildsHrRecommendations.recommend = recommend;
  }

  window.wildsHrRecommendations = {mount};
})();
