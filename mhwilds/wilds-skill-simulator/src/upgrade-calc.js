'use strict';

(() => {
  const upg = () => window.wildsArmorUpgrade;
  const armor = () => window.wildsEquipment?.armor || [];
  const parts = ['head', 'chest', 'arms', 'waist', 'legs'];
  const partNames = ['頭', '胴', '腕', '腰', '脚'];
  const byId = id => document.getElementById(id);

  function defAtLevel(piece, lv) {
    const table = upg().byRarity[piece.rarity];
    if (!table) return piece.defense;
    return piece.defense + table.defDelta.slice(0, lv).reduce((s, d) => s + d, 0);
  }

  function ptsToMax(piece, fromLv) {
    const table = upg().byRarity[piece.rarity];
    if (!table) return 0;
    return table.ptsCost.slice(fromLv).reduce((s, c) => s + c, 0);
  }

  function maxLv(piece) {
    return upg().byRarity[piece.rarity]?.maxLv ?? 0;
  }

  function spheresToPts(counts) {
    return counts.reduce((total, count, i) => total + count * upg().spheres[i].pts, 0);
  }

  function levelsAchievable(piece, fromLv, availPts) {
    const table = upg().byRarity[piece.rarity];
    if (!table) return fromLv;
    let lv = fromLv, rem = availPts;
    while (lv < table.maxLv && table.ptsCost[lv] <= rem) { rem -= table.ptsCost[lv]; lv++; }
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
    let currentLevels = parts.map(() => 0);
    let sphereStock = upg().spheres.map(() => 0);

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
      for (const th of ['部位', '防具', '現在Lv', '現在防御', '最大Lv', '最大防御', '必要pt']) {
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
        const ml = maxLv(piece);
        const curDef = defAtLevel(piece, lv);
        const maxDef = defAtLevel(piece, ml);
        const needed = ptsToMax(piece, lv);
        totalCurDef += curDef;
        totalMaxDef += maxDef;
        totalNeededPts += needed;
        const tr = document.createElement('tr');
        for (const val of [partNames[i], piece.name, `${lv}/${ml}`, curDef, ml, maxDef, needed.toLocaleString('ja-JP')]) {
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

        // Show what's achievable with equal distribution
        const perPiece = Math.floor(totalPts / validPieces.length);
        let achievedDef = 0;
        const achievedLevels = [];
        selectedPieces.forEach((piece, i) => {
          if (!piece) { achievedLevels.push(null); return; }
          const lv = levelsAchievable(piece, currentLevels[i], perPiece);
          achievedLevels.push(lv);
          achievedDef += defAtLevel(piece, lv);
        });
        addLine(`所持鎧玉を均等配分した場合の防御力（概算）: ${achievedDef}`);

        // Show spheres needed to max
        const spheresNeeded = spheresNeededForPts(totalNeededPts);
        const sphereText = upg().spheres.map((s, i) => spheresNeeded[i] ? `${s.name}×${spheresNeeded[i]}` : '').filter(Boolean).join('、');
        if (sphereText) addLine(`最大強化に必要な鎧玉（概算）: ${sphereText}`);

        // Show shortfall in spheres (using most valuable)
        const haveText = upg().spheres.map((s, i) => sphereStock[i] ? `${s.name}×${sphereStock[i]}` : '').filter(Boolean).join('、');
        if (haveText) addLine(`現在の所持: ${haveText}`);
      }

      addLine('※防御力・必要ptは推定値です。実際のゲームと異なる場合があります。');
      resultsDiv.append(box);
    }

    // ── Build UI ──────────────────────────────────────────────────────
    function rebuildLevelOptions(select, piece, currentLv) {
      select.replaceChildren();
      const ml = maxLv(piece);
      for (let lv = 0; lv <= ml; lv++) {
        const opt = document.createElement('option');
        opt.value = String(lv);
        opt.textContent = `Lv${lv}（防御力 ${defAtLevel(piece, lv)}）`;
        select.append(opt);
      }
      select.value = String(Math.min(currentLv, ml));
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
      const saved = JSON.parse(localStorage.getItem('wilds-saved-builds') || '[]');
      while (loadSelect.children.length > 1) loadSelect.remove(1);
      for (const build of saved) {
        const opt = document.createElement('option');
        opt.value = JSON.stringify(build.parts?.map(p => p.id) || []);
        opt.textContent = build.name;
        loadSelect.append(opt);
      }
    }
    populateSavedBuilds();

    loadSelect.addEventListener('change', () => {
      if (!loadSelect.value) return;
      const ids = JSON.parse(loadSelect.value);
      ids.forEach((id, i) => {
        const piece = armor().find(p => p.id === id);
        if (!piece) return;
        selectedPieces[i] = piece;
        currentLevels[i] = 0;
        const ps = byId(`upgrade-piece-${i}`);
        if (ps) ps.value = String(id);
        const ls = byId(`upgrade-level-${i}`);
        if (ls) { rebuildLevelOptions(ls, piece, 0); ls.disabled = false; }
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
      noneLv.value = '0';
      noneLv.textContent = 'Lv0';
      lvSelect.append(noneLv);

      pieceSelect.addEventListener('change', () => {
        const piece = armor().find(p => String(p.id) === pieceSelect.value) || null;
        selectedPieces[i] = piece;
        currentLevels[i] = 0;
        if (piece) {
          rebuildLevelOptions(lvSelect, piece, 0);
          lvSelect.disabled = false;
        } else {
          lvSelect.replaceChildren(noneLv);
          lvSelect.disabled = true;
        }
        update();
      });

      lvSelect.addEventListener('change', () => {
        currentLevels[i] = Number(lvSelect.value);
        update();
      });

      row.append(lbl, pieceSelect, lvSelect);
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
