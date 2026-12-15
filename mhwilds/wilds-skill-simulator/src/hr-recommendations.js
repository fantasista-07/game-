'use strict';

(() => {
  const labels = {none: '無属性', fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍', status: '状態異常'};
  const byId = id => document.getElementById(id);
  const {findBuilds} = window.wildsBuildSearch;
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
      const charms = charmId === 'all' ? [null, ...owned.charms] :
        [owned.charms.find(charm => charm.id === charmId) || null];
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
        if (currentSituation) {
          // 採取モード：火力系・防御系スキルを持つ防具を除外
          const skCats = window.wildsSkillCategories || {};
          const noCombat = armorCandidates.filter(p =>
            !p.skills?.some(([name]) => { const c = skCats[name]; return c === 1 || c === 2; })
          );
          if (new Set(noCombat.map(p => p.kind)).size >= partNames.length) {
            armorForSearch = noCombat;
          }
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
            const metrics = document.createElement('div');
            metrics.className = 'build-result-metrics';
            line(metrics, 'p', `1ヒットの物理＋属性目安（スキル反映前 → 後）　${average(base).toFixed(1)} → ${build.offenseScore.toFixed(1)}`);
            line(metrics, 'p', `基礎防御力　${build.defense}`);
            const resLabels = [['火', 'fire'], ['水', 'water'], ['雷', 'thunder'], ['氷', 'ice'], ['龍', 'dragon']];
            const resTotals = resLabels.map(([, key]) => (build.pieces || []).reduce((s, p) => s + (p.resists?.[key] || 0), 0));
            const resValues = resLabels.map(([lbl], i) => `${lbl}${resTotals[i] >= 0 ? '+' : ''}${resTotals[i]}`);
            line(metrics, 'p', `属性耐性　${resValues.join(' ')}`);
            if (resistNonNeg && resTotals.some(v => v < 0)) {
              const neg = resLabels.filter((_, i) => resTotals[i] < 0).map(([lbl]) => lbl).join('・');
              line(metrics, 'p', `※ ${neg}耐性がマイナスです。この条件ではプラスにできる構成が見つかりませんでした。`);
            }
            groupBlock.append(metrics);
            renderEquipmentSlots(groupBlock, weapon, build, unlockFor);
            const counts = new Map();
            for (const {jewel} of build.decorations) counts.set(jewel.id, (counts.get(jewel.id) || 0) + 1);
            const details = describeBuild(weapon, build, counts);
            window.wildsSharpness.render(groupBlock, weapon, details.skills['匠']);
            window.wildsSkillDetails.appendActive(groupBlock, details.skills, 'h5');
            line(groupBlock, 'p', `装飾品 ${[...counts].map(([id, qty]) => {
              const missing = Math.max(0, qty - (owned.jewels[id] || 0));
              const acquisition = canMeld(id) ? 'マカ錬金' : '不足';
              return `${jewels.find(jewel => jewel.id === id).name} ×${qty}${missing ? `（${acquisition} ${missing}）` : ''}`;
            }).join('、') || 'なし'}`);
            {
              const remaining = [...build.slotPool];
              for (const {kind, size} of build.decorations) {
                const idx = remaining.findIndex(([k, s]) => k === kind && s === size);
                if (idx >= 0) remaining.splice(idx, 1);
              }
              if (remaining.length) {
                const skCats = window.wildsSkillCategories || {};
                const jewelCat = j => skCats[j.skills[0]?.[0]] ?? 999;
                const fillPool = jewels
                  .filter(j => {
                    if ((owned.jewels[j.id] || 0) <= 0) return false;
                    if (currentSituation) return jewelCat(j) === 3;
                    return true;
                  })
                  .sort((a, b) => {
                    const ca = jewelCat(a), cb = jewelCat(b);
                    if (ca !== cb) return ca - cb;
                    return b.slot - a.slot || b.skills.reduce((s, [, l]) => s + l, 0) - a.skills.reduce((s, [, l]) => s + l, 0);
                  });
                const fillUsed = new Map();
                const fills = [];
                for (const [kind, size] of [...remaining].sort(([, a], [, b]) => b - a)) {
                  const best = fillPool.find(j => {
                    if (j.kind !== kind || j.slot > size) return false;
                    return (fillUsed.get(j.id) || 0) < (owned.jewels[j.id] || 0);
                  });
                  if (best) {
                    fillUsed.set(best.id, (fillUsed.get(best.id) || 0) + 1);
                    fills.push(best.id);
                  }
                }
                if (fills.length) {
                  const fillCounts = new Map();
                  for (const id of fills) fillCounts.set(id, (fillCounts.get(id) || 0) + 1);
                  const fillText = [...fillCounts].map(([id, qty]) => {
                    const j = jewels.find(x => x.id === id);
                    return `${j.name} ×${qty}`;
                  }).join('、');
                  const fillLabel = currentSituation ? '空きスロットへの追加提案（採取・ユーティリティ系のみ）' : '空きスロットへの追加提案（火力→防御→採取系の順）';
                  line(groupBlock, 'p', `${fillLabel}　${fillText}`);
                }
              }
            }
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

    // ── シチュエーション別クイック設定 ──────────────────────────────
    let currentSituation = null;
    let settingSituation = false;

    const SITUATIONS = {
      'situation-gather': {
        skill1: '地質学', level1: 3, skill2: 'アイテム使用強化', level2: 3,
        note: '採取全般（鉱石・骨・虫・特産品・鎧玉）：採取ポイントの取得数を増やします。',
      },
      'situation-plant': {
        skill1: '植生学', level1: 4, skill2: 'キノコ大好き', level2: 3,
        note: '植物・きのこ採取：薬草などの消費アイテム取得数を増やし、特殊キノコを食べられます。',
      },
      'situation-fish': {
        skill1: 'ハンター生活', level1: 1, skill2: 'アイテム使用強化', level2: 3,
        note: '魚素材採取：釣り・運搬の技術が向上し、アイテム取得数も増加します。',
      },
      'situation-egg': {
        skill1: '耳栓', level1: 3, skill2: '体術', level2: 5, skill3: 'ハンター生活', level3: 1,
        note: '卵運搬：咆哮耐性・スタミナ削減・運搬技術を優先。耐震・回避性能も装飾品で補完されます。',
      },
    };
    for (const [id, {skill1, level1, skill2, level2, skill3, level3, note}] of Object.entries(SITUATIONS)) {
      byId(id)?.addEventListener('click', () => {
        settingSituation = true;
        currentSituation = id.replace('situation-', '');
        const s1 = byId('skill-1');
        if (s1) { s1.value = skill1; window.wildsSkillCombos?.['skill-1']?.refresh(); }
        if (byId('level-1')) byId('level-1').value = level1;
        const s2 = byId('skill-2');
        if (s2) { s2.value = skill2; window.wildsSkillCombos?.['skill-2']?.refresh(); }
        if (byId('level-2')) byId('level-2').value = level2;
        const s3 = byId('skill-3');
        if (s3) { s3.value = skill3 || ''; window.wildsSkillCombos?.['skill-3']?.refresh(); }
        if (byId('level-3')) byId('level-3').value = skill3 ? level3 : 1;
        const noteEl = byId('situation-note');
        if (noteEl) noteEl.textContent = note;
        settingSituation = false;
        recommend(null);
      });
    }
    for (const id of ['skill-1', 'skill-2', 'skill-3']) {
      byId(id)?.addEventListener('change', () => {
        if (!settingSituation) currentSituation = null;
      });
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
