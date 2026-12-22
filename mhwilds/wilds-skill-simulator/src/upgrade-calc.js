'use strict';

(() => {
  const upg = () => window.wildsArmorUpgrade;
  const armor = () => window.wildsEquipment?.armor || [];
  const parts = ['head', 'chest', 'arms', 'waist', 'legs'];
  const partNames = ['頭', '胴', '腕', '腰', '脚'];
  const byId = id => document.getElementById(id);

  function defAtLevel(piece, lv) {
    return piece.defense + Math.max(0, lv - 1) * 2;
  }
  function normalMax(piece) { return upg().byRarity[piece.rarity]?.normalMax ?? 0; }
  function lbMax(piece) { return upg().byRarity[piece.rarity]?.lbMax ?? 0; }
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

    // State: pieceId (string) → {piece, slot, currentLv, investedPts, buildNames: Set<string>}
    let loadedBuilds = []; // {name: string}
    let pieceMap = new Map();
    let sphereStock = upg().spheres.map(() => 0);
    let useLB = false;

    // ── Build management ──────────────────────────────────────────────────
    function normalizeId(id) { return String(id ?? ''); }

    function addBuild(build) {
      const name = build.name;
      if (loadedBuilds.find(b => b.name === name)) return;
      loadedBuilds.push({name});

      (build.parts || []).forEach((part, slot) => {
        const rawId = part?.id ?? null;
        if (rawId == null) return;
        const pid = normalizeId(rawId);
        const piece = armor().find(p => normalizeId(p.id) === pid);
        if (!piece) return;
        if (pieceMap.has(pid)) {
          pieceMap.get(pid).buildNames.add(name);
        } else {
          pieceMap.set(pid, {piece, slot, currentLv: 1, investedPts: 0, buildNames: new Set([name])});
        }
      });

      refreshLoadedBuilds();
      refreshPieceRows();
      update();
    }

    function removeBuild(buildName) {
      loadedBuilds = loadedBuilds.filter(b => b.name !== buildName);
      for (const [pid, entry] of pieceMap) {
        entry.buildNames.delete(buildName);
        if (entry.buildNames.size === 0) pieceMap.delete(pid);
      }
      refreshLoadedBuilds();
      refreshPieceRows();
      update();
    }

    // ── update() ──────────────────────────────────────────────────────────
    function update() {
      const resultsDiv = byId('upgrade-calc-results');
      if (!resultsDiv) return;
      resultsDiv.replaceChildren();

      if (pieceMap.size === 0) {
        const p = document.createElement('p');
        p.textContent = '防具を選択してください。';
        resultsDiv.append(p);
        return;
      }

      const totalPts = spheresToPts(sphereStock);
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
      const entries = [...pieceMap.values()];

      for (const entry of entries) {
        const {piece, slot, currentLv, investedPts} = entry;
        const ml = useLB ? lbMax(piece) : normalMax(piece);
        const curDef = defAtLevel(piece, currentLv);
        const maxDef = defAtLevel(piece, ml);
        const needed = Math.max(0, ptsBetween(piece, currentLv, ml) - (investedPts || 0));
        totalCurDef += curDef;
        totalMaxDef += maxDef;
        totalNeededPts += needed;
        const inv = investedPts || 0;
        const neededDisplay = inv > 0
          ? `${needed.toLocaleString('ja-JP')}（▲${inv.toLocaleString('ja-JP')}投入済）`
          : needed.toLocaleString('ja-JP');
        const tr = document.createElement('tr');
        for (const val of [partNames[slot], piece.name, `Lv${currentLv}`, curDef, `Lv${ml}`, maxDef, neededDisplay]) {
          const td = document.createElement('td');
          td.style.cssText = 'padding:.3rem .5rem;border-bottom:1px solid #eee';
          td.textContent = val;
          tr.append(td);
        }
        tbody.append(tr);
      }
      tbl.append(tbody);
      resultsDiv.append(tbl);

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

        const perPiece = Math.floor(totalPts / entries.length);
        let achievedDef = 0;
        const achievedLvText = [];
        for (const entry of entries) {
          const {piece, slot, currentLv, investedPts} = entry;
          const ml = useLB ? lbMax(piece) : normalMax(piece);
          const lv = levelsAchievable(piece, currentLv, ml, perPiece + (investedPts || 0));
          achievedLvText.push(`${partNames[slot]}→Lv${lv}`);
          achievedDef += defAtLevel(piece, lv);
        }
        addLine(`所持鎧玉を均等配分した場合: 防御力 ${achievedDef}（${achievedLvText.join('、')}）`);

        const spheresNeeded = spheresNeededForPts(shortfall);
        const sphereText = upg().spheres.map((s, i) => spheresNeeded[i] ? `${s.name}×${spheresNeeded[i]}` : '').filter(Boolean).join('、');
        if (sphereText) addLine(`追加で必要な鎧玉（概算）: ${sphereText}`);
      }

      addLine(`強化Lv別防御: 基礎防御 + (Lv - 1) × 2　各Lvコストは実ゲームデータに基づく`);
      resultsDiv.append(box);
    }

    // ── Loaded builds chips ───────────────────────────────────────────────
    const loadedBuildsDiv = document.createElement('div');
    loadedBuildsDiv.style.cssText = 'display:flex;flex-wrap:wrap;gap:.4rem;margin:.4rem 0 .8rem';

    function refreshLoadedBuilds() {
      loadedBuildsDiv.replaceChildren();
      for (const build of loadedBuilds) {
        const chip = document.createElement('span');
        chip.style.cssText = 'display:inline-flex;align-items:center;gap:.3rem;padding:.2rem .6rem;background:#e8f0eb;border:1px solid #b4c9bb;border-radius:1rem;font-size:.88rem';
        chip.append(Object.assign(document.createElement('span'), {textContent: build.name}));
        const xBtn = document.createElement('button');
        xBtn.textContent = '×';
        xBtn.title = `「${build.name}」を除外`;
        xBtn.style.cssText = 'background:none;border:none;cursor:pointer;padding:0 .1rem;color:#666;font-size:.9rem;line-height:1';
        xBtn.addEventListener('click', () => removeBuild(build.name));
        chip.append(xBtn);
        loadedBuildsDiv.append(chip);
      }
    }

    // ── Piece rows ────────────────────────────────────────────────────────
    const pieceRowsSection = document.createElement('div');
    pieceRowsSection.style.marginBottom = '1rem';

    function refreshPieceRows() {
      pieceRowsSection.replaceChildren();
      if (pieceMap.size === 0) return;

      const title = document.createElement('h4');
      title.textContent = '計算対象の防具';
      title.style.margin = '0 0 .4rem';
      pieceRowsSection.append(title);

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;gap:.5rem';
      pieceRowsSection.append(grid);

      for (const [pieceId, entry] of pieceMap) {
        const {piece, slot, buildNames} = entry;
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:.5rem;flex-wrap:wrap';

        const nameDiv = document.createElement('div');
        nameDiv.style.minWidth = '14rem';
        const nameLine = document.createElement('span');
        nameLine.innerHTML = `<strong>${partNames[slot]}</strong>：${piece.name}`;
        nameDiv.append(nameLine);
        if (buildNames.size > 1) {
          const sharedNote = document.createElement('div');
          sharedNote.style.cssText = 'font-size:.8rem;color:#888;margin-top:.1rem';
          sharedNote.textContent = `共通：${[...buildNames].join('・')}`;
          nameDiv.append(sharedNote);
        }

        const lvSelect = document.createElement('select');
        lvSelect.style.maxWidth = '16rem';
        const ml = lbMax(piece) || normalMax(piece);
        for (let lv = 1; lv <= ml; lv++) {
          const opt = document.createElement('option');
          opt.value = String(lv);
          const isNormalMax = lv === normalMax(piece);
          const isLBMax = lv === lbMax(piece);
          const tag = isLBMax ? '（限界突破最大）' : isNormalMax ? '（通常最大）' : '';
          opt.textContent = `Lv${lv}（防御${defAtLevel(piece, lv)}）${tag}`;
          lvSelect.append(opt);
        }
        lvSelect.value = String(entry.currentLv);

        const investedLabel = document.createElement('label');
        investedLabel.style.cssText = 'display:flex;align-items:center;gap:.25rem;font-size:.85rem;color:#555';
        investedLabel.append(Object.assign(document.createElement('span'), {textContent: '投入済みpt:'}));
        const investedInput = document.createElement('input');
        investedInput.type = 'number';
        investedInput.min = '0';
        investedInput.value = String(entry.investedPts);
        investedInput.style.cssText = 'width:5rem';
        investedInput.max = String(upg().byRarity[piece.rarity]?.ptsCost[entry.currentLv - 1] || 0);
        investedLabel.append(investedInput);

        lvSelect.addEventListener('change', () => {
          entry.currentLv = Number(lvSelect.value);
          entry.investedPts = 0;
          investedInput.value = '0';
          investedInput.max = String(upg().byRarity[piece.rarity]?.ptsCost[entry.currentLv - 1] || 0);
          update();
        });
        investedInput.addEventListener('input', () => {
          entry.investedPts = Math.max(0, Number(investedInput.value) || 0);
          update();
        });

        const removeBtn = document.createElement('button');
        removeBtn.textContent = '×';
        removeBtn.title = 'この防具を計算から除外';
        removeBtn.style.cssText = 'padding:.2rem .4rem;background:none;border:1px solid #ccc;border-radius:.3rem;cursor:pointer;color:#888;font-size:.85rem';
        removeBtn.addEventListener('click', () => {
          pieceMap.delete(pieceId);
          refreshPieceRows();
          update();
        });

        row.append(nameDiv, lvSelect, investedLabel, removeBtn);
        grid.append(row);
      }
    }

    // ── Build load section ────────────────────────────────────────────────
    const loadSection = document.createElement('div');
    loadSection.style.marginBottom = '.6rem';
    const loadTitle = document.createElement('h4');
    loadTitle.textContent = '保存した構成から読み込む';
    loadTitle.style.margin = '0 0 .4rem';
    loadSection.append(loadTitle);

    const loadRow = document.createElement('div');
    loadRow.style.cssText = 'display:flex;align-items:center;gap:.5rem;flex-wrap:wrap';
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
        opt.value = build.name;
        opt.textContent = build.name;
        loadSelect.append(opt);
      }
    }
    populateSavedBuilds();

    const addBtn = document.createElement('button');
    addBtn.textContent = '追加';
    addBtn.style.cssText = 'padding:.3rem .8rem;background:#4a7c5e;color:#fff;border:none;border-radius:.35rem;cursor:pointer;font-size:.93rem';
    addBtn.addEventListener('click', () => {
      const name = loadSelect.value;
      if (!name) return;
      const saved = JSON.parse(localStorage.getItem('wilds-saved-builds-v1') || '[]');
      const build = saved.find(b => b.name === name);
      if (!build) return;
      addBuild(build);
    });

    loadRow.append(loadSelect, addBtn);
    loadSection.append(loadRow, loadedBuildsDiv);
    container.append(loadSection, pieceRowsSection);

    // ── 手動で防具を追加 ──────────────────────────────────────────────────
    const manualSection = document.createElement('details');
    manualSection.style.cssText = 'margin-bottom:1rem;font-size:.93rem';
    const manualSummary = document.createElement('summary');
    manualSummary.textContent = '手動で防具を追加';
    manualSummary.style.cssText = 'cursor:pointer;color:#4a7c5e;padding:.2rem 0;margin-bottom:.4rem';
    manualSection.append(manualSummary);

    const manualGrid = document.createElement('div');
    manualGrid.style.cssText = 'display:grid;gap:.4rem;margin-top:.4rem';
    parts.forEach((part, i) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:.5rem;flex-wrap:wrap';
      const lbl = document.createElement('label');
      lbl.textContent = partNames[i] + ':';
      lbl.style.minWidth = '2.5rem';
      const pieceSelect = document.createElement('select');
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
      const addPieceBtn = document.createElement('button');
      addPieceBtn.textContent = '追加';
      addPieceBtn.style.cssText = 'padding:.2rem .6rem;background:#4a7c5e;color:#fff;border:none;border-radius:.3rem;cursor:pointer;font-size:.88rem';
      addPieceBtn.addEventListener('click', () => {
        const rawVal = pieceSelect.value;
        if (!rawVal) return;
        const pid = normalizeId(rawVal);
        if (pieceMap.has(pid)) return;
        const piece = armor().find(p => normalizeId(p.id) === pid);
        if (!piece) return;
        pieceMap.set(pid, {piece, slot: i, currentLv: 1, investedPts: 0, buildNames: new Set(['手動追加'])});
        refreshPieceRows();
        update();
      });
      row.append(lbl, pieceSelect, addPieceBtn);
      manualGrid.append(row);
    });
    manualSection.append(manualGrid);
    container.append(manualSection);

    // ── 鎧玉所持数 ────────────────────────────────────────────────────────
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

    // ── 目標 ──────────────────────────────────────────────────────────────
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

    // ── 計算結果 ──────────────────────────────────────────────────────────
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
