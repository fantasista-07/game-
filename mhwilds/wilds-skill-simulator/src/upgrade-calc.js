'use strict';

(() => {
  const upg = () => window.wildsArmorUpgrade;
  const armor = () => window.wildsEquipment?.armor || [];
  const parts = ['head', 'chest', 'arms', 'waist', 'legs'];
  const partNames = ['頭', '胴', '腕', '腰', '脚'];
  const byId = id => document.getElementById(id);

  // defense = base + (currentLv - 1) * 2  (Lv1 is base, each level adds +2)
  function defAtLevel(piece, lv) {
    return piece.defense + Math.max(0, lv - 1) * 2;
  }

  function normalMax(piece) {
    return upg().byRarity[piece.rarity]?.normalMax ?? 0;
  }

  function lbMax(piece) {
    return upg().byRarity[piece.rarity]?.lbMax ?? 0;
  }

  // ptsCost[i] = cost to advance from Lv(i+1) to Lv(i+2), so Lv1→Lv2 = ptsCost[0]
  function ptsBetween(piece, fromLv, toLv) {
    const table = upg().byRarity[piece.rarity];
    if (!table || fromLv >= toLv) return 0;
    return table.ptsCost.slice(fromLv - 1, toLv - 1).reduce((s, c) => s + c, 0);
  }

  function spheresToPts(counts) {
    return counts.reduce((total, count, i) => total + count * upg().spheres[i].pts, 0);
  }

  function levelsAchievable(piece, fromLv, targetLv, availPts) {
    const table = upg().byRarity[piece.rarity];
    if (!table) return fromLv;
    let lv = fromLv, rem = availPts;
    while (lv < targetLv) {
      const cost = table.ptsCost[lv - 1];
      if (cost === undefined || cost > rem) break;
      rem -= cost;
      lv++;
    }
    return lv;
  }

  function spheresNeededForPts(pts) {
    const spheres = upg().spheres;
    const counts = spheres.map(() => 0);
    let rem = pts;
    for (let i = spheres.length - 1; i >= 0; i--) {
      const n = Math.floor(rem / spheres[i].pts);
      counts[i] = n;
      rem -= n * spheres[i].pts;
    }
    if (rem > 0) counts[0] += Math.ceil(rem / spheres[0].pts);
    return counts;
  }

  function render() {
    const container = byId('upgrade-calc-container');
    if (!container || !upg() || !armor().length) return;

    let selectedPieces = parts.map(() => null);
    let currentLevels = parts.map(() => 1);  // Lv1 = crafted, unupgraded
    let investedPts = parts.map(() => 0);    // pts already invested toward next level
    let sphereStock = upg().spheres.map(() => 0);
    let useLB = false;

    // ── 更新 ──────────────────────────────────────────────────────────
    function update() {
      const resultsDiv = byId('upgrade-calc-results');
      if (!resultsDiv) return;
      resultsDiv.replaceChildren();

      const validPieces = selectedPieces.filter(Boolean);
      if (!validPieces.length) {
        const p = document.createElement('p');
        p.textContent = '防具を選択してください。';
        resultsDiv.append(p);
        return;
      }

      const totalPts = spheresToPts(sphereStock);

      // Per-piece table
      const tbl = document.createElement('table');
      tbl.style.cssText = 'width:100%;border-collapse:collapse;font-size:.9rem;margin-bottom:.8rem';
      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      const maxLabel = useLB ? '限界突破最大Lv' : '通常最大Lv';
      for (const th of ['部位', '防具', '現在Lv', '現在防御', maxLabel, '最大防御', '必要pt']) {
        const cell = document.createElement('th');
        cell.style.cssText = 'padding:.3rem .5rem;border-bottom:2px solid #cbd8ce;text-align:left';
        cell.textContent = th;
        hr.append(cell);
      }
      thead.append(hr);
      tbl.append(thead);

      const tbody = document.createElement('tbody');
      let totalCurDef = 0, totalMaxDef = 0, totalNeededPts = 0;

      selectedPieces.forEach((piece, i) => {
        if (!piece) return;
        const lv = currentLevels[i];
        const ml = useLB ? lbMax(piece) : normalMax(piece);
        const curDef = defAtLevel(piece, lv);
        const maxDef = defAtLevel(piece, ml);
        const needed = Math.max(0, ptsBetween(piece, lv, ml) - (investedPts[i] || 0));
        totalCurDef += curDef;
        totalMaxDef += maxDef;
        totalNeededPts += needed;
        const inv = investedPts[i] || 0;
        const neededDisplay = inv > 0
          ? `${needed.toLocaleString('ja-JP')}（▲${inv.toLocaleString('ja-JP')}投入済）`
          : needed.toLocaleString('ja-JP');
        const tr = document.createElement('tr');
        for (const val of [partNames[i], piece.name, `Lv${lv}`, curDef, `Lv${ml}`, maxDef, neededDisplay]) {
          const td = document.createElement('td');
          td.style.cssText = 'padding:.3rem .5rem;border-bottom:1px solid #eee';
          td.textContent = val;
          tr.append(td);
        }
        tbody.append(tr);
      });
      tbl.append(tbody);
      resultsDiv.append(tbl);

      // Summary box
      const box = document.createElement('div');
      box.style.cssText = 'padding:.7rem .9rem;background:#f0f5f1;border:1px solid #cbd8ce;border-radius:.5rem;font-size:.93rem';
      const addLine = (text, strong = false) => {
        const p = document.createElement('p');
        p.style.margin = '.25rem 0';
        if (strong) p.style.fontWeight = 'bold';
        p.textContent = text;
        box.append(p);
      };

      addLine(`現在の合計防御力: ${totalCurDef}`, true);
      addLine(`全部位を最大強化した場合: ${totalMaxDef}（+${totalMaxDef - totalCurDef}）`, true);
      addLine(`必要な合計強化pt: ${totalNeededPts.toLocaleString('ja-JP')}`);
      addLine(`現在の所持ptの合計: ${totalPts.toLocaleString('ja-JP')}`);

      if (totalPts >= totalNeededPts) {
        addLine('✓ 現在の所持鎧玉で全部位を最大強化できます！', true);
      } else {
        const shortfall = totalNeededPts - totalPts;
        addLine(`不足pt: ${shortfall.toLocaleString('ja-JP')}`);

        // Show what's achievable with equal pt distribution
        const perPiece = Math.floor(totalPts / validPieces.length);
        let achievedDef = 0;
        const achievedLvText = [];
        selectedPieces.forEach((piece, i) => {
          if (!piece) return;
          const ml = useLB ? lbMax(piece) : normalMax(piece);
          const lv = levelsAchievable(piece, currentLevels[i], ml, perPiece + (investedPts[i] || 0));
          achievedLvText.push(`${partNames[i]}→Lv${lv}`);
          achievedDef += defAtLevel(piece, lv);
        });
        addLine(`所持鎧玉を均等配分した場合: 防御力 ${achievedDef}（${achievedLvText.join('、')}）`);

        // Spheres needed to cover the shortfall (beyond current stock)
        const spheresNeeded = spheresNeededForPts(shortfall);
        const sphereText = upg().spheres.map((s, i) => spheresNeeded[i] ? `${s.name}×${spheresNeeded[i]}` : '').filter(Boolean).join('、');
        if (sphereText) addLine(`追加で必要な鎧玉（概算）: ${sphereText}`);
      }

      addLine(`強化Lv別防御: 基礎防御 + (Lv - 1) × 2　各Lvコストは実ゲームデータに基づく`);
      resultsDiv.append(box);
    }

    // ── Build UI ──────────────────────────────────────────────────────
    function rebuildLevelOptions(select, piece, currentLv) {
      select.replaceChildren();
      const ml = lbMax(piece) || normalMax(piece);
      for (let lv = 1; lv <= ml; lv++) {
        const opt = document.createElement('option');
        opt.value = String(lv);
        const isNormalMax = lv === normalMax(piece);
        const isLBMax = lv === lbMax(piece);
        const tag = isLBMax ? '（限界突破最大）' : isNormalMax ? '（通常最大）' : '';
        opt.textContent = `Lv${lv}（防御力 ${defAtLevel(piece, lv)}）${tag}`;
        select.append(opt);
      }
      select.value = String(Math.max(1, Math.min(currentLv, ml)));
    }

    // 保存した構成から読み込む
    const loadSection = document.createElement('div');
    loadSection.style.marginBottom = '1rem';
    const loadLabel = document.createElement('label');
    loadLabel.textContent = '保存した構成から読み込む: ';
    const loadSelect = document.createElement('select');
    loadSelect.id = 'upgrade-load-build';
    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = '--- 選択 ---';
    loadSelect.append(defaultOpt);

    function populateSavedBuilds() {
      const saved = JSON.parse(localStorage.getItem('wilds-saved-builds-v1') || '[]');
      while (loadSelect.children.length > 1) loadSelect.remove(1);
      for (const build of saved) {
        const opt = document.createElement('option');
        opt.value = JSON.stringify(build.parts?.map(p => p?.id ?? null) || []);
        opt.textContent = build.name;
        loadSelect.append(opt);
      }
    }
    populateSavedBuilds();

    loadSelect.addEventListener('change', () => {
      if (!loadSelect.value) return;
      const ids = JSON.parse(loadSelect.value);
      ids.forEach((id, i) => {
        if (id == null) return;
        const piece = armor().find(p => p.id === id);
        if (!piece) return;
        selectedPieces[i] = piece;
        currentLevels[i] = 1;
        investedPts[i] = 0;
        const ps = byId(`upgrade-piece-${i}`);
        if (ps) ps.value = String(id);
        const ls = byId(`upgrade-level-${i}`);
        if (ls) { rebuildLevelOptions(ls, piece, 1); ls.disabled = false; }
        const inv = byId(`upgrade-invested-${i}`);
        if (inv) {
          inv.value = '0';
          inv.disabled = false;
          inv.max = String(upg().byRarity[piece.rarity]?.ptsCost[0] || 0);
        }
      });
      update();
    });

    loadSection.append(loadLabel, loadSelect);
    container.append(loadSection);

    // 部位ごと防具・強化Lvセレクタ
    const pieceSection = document.createElement('div');
    pieceSection.style.cssText = 'display:grid;gap:.5rem;margin-bottom:1rem';

    parts.forEach((part, i) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:.5rem;flex-wrap:wrap';

      const lbl = document.createElement('label');
      lbl.textContent = partNames[i] + ':';
      lbl.style.minWidth = '2.5rem';

      const pieceSelect = document.createElement('select');
      pieceSelect.id = `upgrade-piece-${i}`;
      pieceSelect.style.maxWidth = '18rem';
      const noneOpt = document.createElement('option');
      noneOpt.value = '';
      noneOpt.textContent = '---';
      pieceSelect.append(noneOpt);
      for (const p of armor()
          .filter(a => a.kind === part && a.rank === 'high')
          .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name, 'ja'))) {
        const opt = document.createElement('option');
        opt.value = String(p.id);
        opt.textContent = `${p.name}（R${p.rarity}・防御${p.defense}）`;
        pieceSelect.append(opt);
      }

      const lvSelect = document.createElement('select');
      lvSelect.id = `upgrade-level-${i}`;
      lvSelect.disabled = true;
      const noneLv = document.createElement('option');
      noneLv.value = '1';
      noneLv.textContent = 'Lv1';
      lvSelect.append(noneLv);

      const investedLabel = document.createElement('label');
      investedLabel.style.cssText = 'display:flex;align-items:center;gap:.25rem;font-size:.85rem;color:#555';
      const investedSpan = document.createElement('span');
      investedSpan.textContent = '投入済みpt:';
      const investedInput = document.createElement('input');
      investedInput.id = `upgrade-invested-${i}`;
      investedInput.type = 'number';
      investedInput.min = '0';
      investedInput.value = '0';
      investedInput.style.cssText = 'width:5rem';
      investedInput.disabled = true;
      investedLabel.append(investedSpan, investedInput);

      pieceSelect.addEventListener('change', () => {
        const piece = armor().find(p => String(p.id) === pieceSelect.value) || null;
        selectedPieces[i] = piece;
        currentLevels[i] = 1;
        investedPts[i] = 0;
        investedInput.value = '0';
        if (piece) {
          rebuildLevelOptions(lvSelect, piece, 1);
          lvSelect.disabled = false;
          investedInput.disabled = false;
          const nextCost = upg().byRarity[piece.rarity]?.ptsCost[0] || 0;
          investedInput.max = String(nextCost);
        } else {
          lvSelect.replaceChildren(noneLv);
          lvSelect.disabled = true;
          investedInput.disabled = true;
          investedInput.max = '';
        }
        update();
      });

      lvSelect.addEventListener('change', () => {
        currentLevels[i] = Number(lvSelect.value);
        investedPts[i] = 0;
        investedInput.value = '0';
        const piece = selectedPieces[i];
        if (piece) {
          const lv = currentLevels[i];
          const nextCost = upg().byRarity[piece.rarity]?.ptsCost[lv - 1] || 0;
          investedInput.max = String(nextCost);
        }
        update();
      });

      investedInput.addEventListener('input', () => {
        investedPts[i] = Math.max(0, Number(investedInput.value) || 0);
        update();
      });

      row.append(lbl, pieceSelect, lvSelect, investedLabel);
      pieceSection.append(row);
    });
    container.append(pieceSection);

    // 鎧玉所持数
    const sphereSection = document.createElement('div');
    sphereSection.style.marginBottom = '1rem';
    const sphereTitle = document.createElement('h4');
    sphereTitle.textContent = '鎧玉の所持数';
    sphereTitle.style.margin = '0 0 .5rem';
    sphereSection.append(sphereTitle);
    const sphereGrid = document.createElement('div');
    sphereGrid.style.cssText = 'display:flex;flex-wrap:wrap;gap:.6rem';
    upg().spheres.forEach((sphere, i) => {
      const lbl = document.createElement('label');
      lbl.style.cssText = 'display:flex;align-items:center;gap:.3rem;font-size:.93rem';
      const span = document.createElement('span');
      span.textContent = sphere.name + ':';
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.value = '0';
      input.style.cssText = 'width:4.5rem';
      input.addEventListener('input', () => {
        sphereStock[i] = Math.max(0, Number(input.value) || 0);
        update();
      });
      lbl.append(span, input);
      sphereGrid.append(lbl);
    });
    sphereSection.append(sphereGrid);
    container.append(sphereSection);

    // 目標強化レベル切り替え
    const goalRow = document.createElement('div');
    goalRow.style.cssText = 'display:flex;align-items:center;gap:.8rem;margin-bottom:1rem';
    const goalLabel = document.createElement('span');
    goalLabel.textContent = '目標：';
    const goalNormal = document.createElement('label');
    goalNormal.style.cssText = 'display:flex;align-items:center;gap:.3rem;cursor:pointer';
    const radioNormal = document.createElement('input');
    radioNormal.type = 'radio';
    radioNormal.name = 'upgrade-calc-goal';
    radioNormal.value = 'normal';
    radioNormal.checked = true;
    goalNormal.append(radioNormal, '通常最大強化');
    const goalLB = document.createElement('label');
    goalLB.style.cssText = 'display:flex;align-items:center;gap:.3rem;cursor:pointer';
    const radioLB = document.createElement('input');
    radioLB.type = 'radio';
    radioLB.name = 'upgrade-calc-goal';
    radioLB.value = 'lb';
    goalLB.append(radioLB, '限界突破後最大（HR100以上）');
    for (const r of [radioNormal, radioLB]) {
      r.addEventListener('change', () => { useLB = radioLB.checked; update(); });
    }
    goalRow.append(goalLabel, goalNormal, goalLB);
    container.append(goalRow);

    // 計算結果エリア
    const resultsTitle = document.createElement('h4');
    resultsTitle.textContent = '計算結果';
    resultsTitle.style.margin = '0 0 .5rem';
    container.append(resultsTitle);
    const resultsDiv = document.createElement('div');
    resultsDiv.id = 'upgrade-calc-results';
    container.append(resultsDiv);

    update();
  }

  function init() {
    if (window.wildsArmorUpgrade && window.wildsEquipment) {
      render();
    } else {
      document.addEventListener('DOMContentLoaded', render);
    }
  }

  // Re-render when navigating to this tab
  document.addEventListener('wilds-upgrade-calc-open', () => {
    const c = byId('upgrade-calc-container');
    if (c) { c.replaceChildren(); render(); }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
