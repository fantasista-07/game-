'use strict';

(() => {
  // ── 依存する要素が存在しなければ何もしない ──────────────────
  if (!document.getElementById('asim-prod-table')) return;

  // ── スタイル注入 ────────────────────────────────────────────
  const style = document.createElement('style');
  style.textContent = `
.asim-stats { display:flex;flex-wrap:wrap;gap:.5rem;margin:.6rem 0; }
.asim-stat { background:#eaf2eb;border:1px solid #cbd8ce;border-radius:.5rem;padding:.45rem .7rem;min-width:7rem; }
.asim-stat .s-label { font-size:.76rem;color:#46574d; }
.asim-stat .s-val { font-size:1.2rem;font-weight:700;color:#1a4228; }
.asim-stat .s-unit { font-size:.74rem;color:#46574d; }
.asim-prob-bar-wrap { background:#dbe4dd;border-radius:.25rem;height:.6rem;overflow:hidden;width:9rem; }
.asim-prob-bar { background:#2a7a50;height:100%;transition:width .25s; }
.asim-prob-bar.target { background:#c89c20; }
.asim-target-row td { background:#e8f5e8!important;font-weight:650; }
.asim-target-row td:first-child::before { content:"★ ";color:#c89c20; }
.asim-log-entry { display:flex;align-items:center;gap:.5rem;padding:.3rem .5rem;background:#f4f7f5;border-radius:.35rem;margin-bottom:.25rem;font-size:.85rem; }
.asim-log-entry.hit { background:#e8f5e8;border-left:3px solid #2a7a50; }
.asim-del { background:none;border:none;cursor:pointer;color:#999;padding:.1rem .3rem;font-size:.8rem; }
.asim-del:hover { color:#c03030; }
.asim-rng-preview { font-size:.85rem;color:#46574d; }
  `;
  document.head.appendChild(style);

  // ── ユーティリティ ───────────────────────────────────────────
  const $ = id => document.getElementById(id);
  const fmtPct = p => (p * 100).toFixed(2) + '%';
  const fmtN = n => n.toLocaleString('ja-JP', { maximumFractionDigits: 1 });
  const comb = (n, k) => {
    if (k < 0 || k > n) return 0;
    if (k === 0 || k === n) return 1;
    let r = 1;
    for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1);
    return r;
  };
  const expVal = p => p > 0 ? 1 / p : Infinity;
  const pNtrials = (p, pct) => p > 0 && p < 1 ? Math.ceil(Math.log(1 - pct) / Math.log(1 - p)) : (p >= 1 ? 1 : Infinity);

  function statCards(entries) {
    return `<div class="asim-stats">${entries.map(([label, val, unit]) =>
      `<div class="asim-stat"><div class="s-label">${label}</div><div class="s-val">${val}</div>${unit ? `<div class="s-unit">${unit}</div>` : ''}</div>`
    ).join('')}</div>`;
  }

  // ════════════════════════════════════════════════
  // 生産ボーナス
  // ════════════════════════════════════════════════
  function getProdDist(slots, pAtk = 0.5) {
    return Array.from({ length: slots + 1 }, (_, a) => ({
      atk: a, aff: slots - a,
      p: comb(slots, a) * Math.pow(pAtk, a) * Math.pow(1 - pAtk, slots - a),
    }));
  }

  function renderProdTable() {
    const slots = parseInt($('asim-prod-rarity').value);
    const targetAtk = parseInt($('asim-prod-target-atk').value);
    const targetAff = parseInt($('asim-prod-target-aff').value);
    const dist = getProdDist(slots);

    // 合計チェック
    const rarity8raw = 190, rarity7raw = 180, rarity6raw = 170;
    const baseRaw = slots === 3 ? rarity8raw : slots === 2 ? rarity7raw : rarity6raw;

    let html = `<div class="scroll"><table class="charm-list-table"><thead><tr>
      <th>生産ボーナス</th><th>攻撃力</th><th>会心率</th><th>確率</th><th></th>
    </tr></thead><tbody>`;
    for (const { atk, aff, p } of dist) {
      const isTarget = atk === targetAtk && aff === targetAff;
      const parts = [];
      if (atk) parts.push(`攻撃×${atk}（+${atk * 5}）`);
      if (aff) parts.push(`会心×${aff}（+${aff * 5}%）`);
      html += `<tr${isTarget ? ' class="asim-target-row"' : ''}><td>${parts.join('　') || 'ボーナスなし'}</td>
        <td>${baseRaw + atk * 5}</td><td>+${5 + aff * 5}%</td><td><strong>${fmtPct(p)}</strong></td>
        <td><div class="asim-prob-bar-wrap"><div class="asim-prob-bar${isTarget ? ' target' : ''}" style="width:${(p * 100).toFixed(1)}%"></div></div></td></tr>`;
    }
    html += '</tbody></table></div>';
    $('asim-prod-table').innerHTML = html;

    const targetEntry = dist.find(d => d.atk === targetAtk && d.aff === targetAff);
    if (targetEntry) {
      const { p } = targetEntry;
      $('asim-prod-stats').innerHTML = statCards([
        ['目標確率', fmtPct(p)],
        ['期待生産回数', fmtN(expVal(p)), '回'],
        ['80%到達', fmtN(pNtrials(p, 0.8)), '回'],
        ['90%到達', fmtN(pNtrials(p, 0.9)), '回'],
      ]);
    } else {
      $('asim-prod-stats').innerHTML = '';
    }
    renderProdLog();
  }

  $('asim-prod-rarity').addEventListener('change', renderProdTable);
  $('asim-prod-target-atk').addEventListener('change', renderProdTable);
  $('asim-prod-target-aff').addEventListener('change', renderProdTable);

  // ── 生産ログ ─────────────────────────────────────────────────
  let prodLog = JSON.parse(localStorage.getItem('asim-prod-log') || '[]');
  const saveProdLog = () => { try { localStorage.setItem('asim-prod-log', JSON.stringify(prodLog)); } catch {} };

  function renderProdLog() {
    const tAtk = parseInt($('asim-prod-target-atk').value);
    const tAff = parseInt($('asim-prod-target-aff').value);
    const total = prodLog.length;
    const hits = prodLog.filter(e => e.atk === tAtk && e.aff === tAff).length;
    const statsEl = $('asim-prod-log-stats');
    if (!total) {
      statsEl.innerHTML = '';
      $('asim-prod-log-list').innerHTML = '<p class="hint">まだ記録がありません。</p>';
      return;
    }
    statsEl.innerHTML = statCards([
      ['総生産回数', total],
      ['目標達成回数', hits],
      ['実績達成率', fmtPct(hits / total)],
    ]);
    const list = $('asim-prod-log-list');
    list.innerHTML = '';
    [...prodLog].reverse().slice(0, 60).forEach((e, i) => {
      const idx = prodLog.length - 1 - i;
      const isHit = e.atk === tAtk && e.aff === tAff;
      const div = document.createElement('div');
      div.className = 'asim-log-entry' + (isHit ? ' hit' : '');
      div.innerHTML = `<span style="flex:1">攻撃×${e.atk}　会心×${e.aff}</span>
        <button class="asim-del" data-idx="${idx}">✕</button>`;
      list.append(div);
    });
    list.querySelectorAll('.asim-del').forEach(btn => {
      btn.addEventListener('click', () => { prodLog.splice(+btn.dataset.idx, 1); saveProdLog(); renderProdLog(); });
    });
  }

  $('asim-log-prod-add').addEventListener('click', () => {
    const slots = parseInt($('asim-prod-rarity').value);
    const atk = parseInt($('asim-log-prod-atk').value) || 0;
    const aff = parseInt($('asim-log-prod-aff').value) || 0;
    if (atk + aff > slots) { alert(`合計${slots}スロット以内で入力してください。`); return; }
    prodLog.push({ atk, aff });
    saveProdLog();
    renderProdLog();
  });
  $('asim-log-prod-clear').addEventListener('click', () => {
    if (!prodLog.length || confirm('生産ボーナスのログをリセットしますか？')) { prodLog = []; saveProdLog(); renderProdLog(); }
  });

  renderProdTable();

  // ════════════════════════════════════════════════
  // 復元ボーナス
  // ════════════════════════════════════════════════
  function getRestOpts(kind, hasAttr) {
    const opts = [{ key: 'atk', label: '攻撃', max: 5 }, { key: 'aff', label: '会心', max: 3 }];
    if (kind === 'melee') opts.push({ key: 'sharp', label: '切れ味', max: 2 });
    if (hasAttr) opts.push({ key: 'elem', label: '属性', max: 4 });
    if (kind === 'bowgun') opts.push({ key: 'mag', label: '装填数', max: 2 });
    return opts;
  }

  function syncRestUI() {
    const kind = $('asim-rest-kind').value;
    const hasAttr = $('asim-rest-attr').value === 'element';
    $('asim-rest-sharp-wrap').hidden = kind !== 'melee';
    $('asim-rest-elem-wrap').hidden = !hasAttr;
    $('asim-rest-mag-wrap').hidden = kind !== 'bowgun';
    $('asim-log-rest-sharp-wrap').hidden = kind !== 'melee';
    $('asim-log-rest-elem-wrap').hidden = !hasAttr;
    $('asim-log-rest-mag-wrap').hidden = kind !== 'bowgun';
  }
  $('asim-rest-kind').addEventListener('change', syncRestUI);
  $('asim-rest-attr').addEventListener('change', syncRestUI);

  function simulateRest(opts, target, N = 100000) {
    let hit = 0;
    const keys = opts.map(o => o.key);
    const maxes = Object.fromEntries(opts.map(o => [o.key, o.max]));
    for (let i = 0; i < N; i++) {
      const cnt = Object.fromEntries(keys.map(k => [k, 0]));
      for (let s = 0; s < 5; s++) {
        const avail = opts.filter(o => cnt[o.key] < o.max);
        if (!avail.length) break;
        cnt[avail[Math.floor(Math.random() * avail.length)].key]++;
      }
      if (keys.every(k => (cnt[k] || 0) >= (target[k] || 0))) hit++;
    }
    return hit / N;
  }

  function simulateRestDist(opts, N = 50000) {
    const dist = {};
    for (let i = 0; i < N; i++) {
      const cnt = Object.fromEntries(opts.map(o => [o.key, 0]));
      for (let s = 0; s < 5; s++) {
        const avail = opts.filter(o => cnt[o.key] < o.max);
        if (!avail.length) break;
        cnt[avail[Math.floor(Math.random() * avail.length)].key]++;
      }
      const key = opts.map(o => `${o.label}×${cnt[o.key]}`).join(' ');
      dist[key] = (dist[key] || 0) + 1;
    }
    return Object.entries(dist).sort((a, b) => b[1] - a[1]).slice(0, 12)
      .map(([k, v]) => ({ label: k, p: v / N }));
  }

  $('asim-rest-run').addEventListener('click', () => {
    const kind = $('asim-rest-kind').value;
    const hasAttr = $('asim-rest-attr').value === 'element';
    const opts = getRestOpts(kind, hasAttr);
    const target = Object.fromEntries(opts.map(o => [o.key, parseInt(document.getElementById(`asim-rest-t-${o.key}`)?.value) || 0]));
    const total = opts.reduce((s, o) => s + (target[o.key] || 0), 0);
    if (total > 5) { alert('目標スロットの合計が5を超えています。'); return; }

    $('asim-rest-stats').innerHTML = '<p class="hint">計算中…</p>';
    setTimeout(() => {
      const p = simulateRest(opts, target, 100000);
      $('asim-rest-stats').innerHTML = statCards([
        ['推定確率', fmtPct(p)],
        ['期待精練回数', p > 0 ? fmtN(expVal(p)) : '∞', '回'],
        ['80%到達', p > 0 ? fmtN(pNtrials(p, 0.8)) : '∞', '回'],
        ['90%到達', p > 0 ? fmtN(pNtrials(p, 0.9)) : '∞', '回'],
      ]);
      const dist = simulateRestDist(opts, 50000);
      let html = `<div class="scroll"><table class="charm-list-table"><thead><tr><th>復元パターン（上位12）</th><th>出現率</th><th></th></tr></thead><tbody>`;
      for (const { label, p: pp } of dist) {
        html += `<tr><td style="font-size:.82rem">${label}</td><td>${fmtPct(pp)}</td>
          <td><div class="asim-prob-bar-wrap"><div class="asim-prob-bar" style="width:${(pp * 100).toFixed(1)}%"></div></div></td></tr>`;
      }
      html += '</tbody></table></div>';
      $('asim-rest-dist').innerHTML = html;
      renderRestLog();
    }, 10);
  });

  // ── 復元ログ ─────────────────────────────────────────────────
  let restLog = JSON.parse(localStorage.getItem('asim-rest-log') || '[]');
  const saveRestLog = () => { try { localStorage.setItem('asim-rest-log', JSON.stringify(restLog)); } catch {} };

  function renderRestLog() {
    const kind = $('asim-rest-kind').value;
    const hasAttr = $('asim-rest-attr').value === 'element';
    const opts = getRestOpts(kind, hasAttr);
    const target = Object.fromEntries(opts.map(o => [o.key, parseInt(document.getElementById(`asim-rest-t-${o.key}`)?.value) || 0]));
    const total = restLog.length;
    const hits = restLog.filter(e => opts.every(o => (e[o.key] || 0) >= (target[o.key] || 0))).length;
    const statsEl = $('asim-rest-log-stats');
    if (!total) { statsEl.innerHTML = ''; $('asim-rest-log-list').innerHTML = '<p class="hint">まだ記録がありません。</p>'; return; }
    statsEl.innerHTML = statCards([['総精練回数', total], ['目標達成回数', hits], ['実績達成率', fmtPct(hits / total)]]);
    const list = $('asim-rest-log-list');
    list.innerHTML = '';
    [...restLog].reverse().slice(0, 60).forEach((e, i) => {
      const idx = restLog.length - 1 - i;
      const isHit = opts.every(o => (e[o.key] || 0) >= (target[o.key] || 0));
      const label = opts.map(o => `${o.label}×${e[o.key] || 0}`).join(' ');
      const div = document.createElement('div');
      div.className = 'asim-log-entry' + (isHit ? ' hit' : '');
      div.innerHTML = `<span style="flex:1">${label}</span><button class="asim-del" data-idx="${idx}">✕</button>`;
      list.append(div);
    });
    list.querySelectorAll('.asim-del').forEach(btn => {
      btn.addEventListener('click', () => { restLog.splice(+btn.dataset.idx, 1); saveRestLog(); renderRestLog(); });
    });
  }

  $('asim-log-rest-add').addEventListener('click', () => {
    const kind = $('asim-rest-kind').value;
    const hasAttr = $('asim-rest-attr').value === 'element';
    const opts = getRestOpts(kind, hasAttr);
    const entry = {};
    let total = 0;
    for (const o of opts) {
      const v = parseInt(document.getElementById(`asim-log-rest-${o.key}`)?.value) || 0;
      if (v > o.max) { alert(`${o.label}の最大は${o.max}です。`); return; }
      entry[o.key] = v;
      total += v;
    }
    if (total > 5) { alert('合計5スロット以内で入力してください。'); return; }
    restLog.push(entry);
    saveRestLog();
    renderRestLog();
  });
  $('asim-log-rest-clear').addEventListener('click', () => {
    if (!restLog.length || confirm('復元ボーナスのログをリセットしますか？')) { restLog = []; saveRestLog(); renderRestLog(); }
  });

  // ════════════════════════════════════════════════
  // テーブルあわせ
  // ════════════════════════════════════════════════
  let tableData = JSON.parse(localStorage.getItem('asim-table-data') || '[]');
  let tablePos = parseInt(localStorage.getItem('asim-table-pos') || '1');
  let rngCount = 0;

  const saveTableData = () => { try { localStorage.setItem('asim-table-data', JSON.stringify(tableData)); } catch {} };
  const saveTablePos = () => { try { localStorage.setItem('asim-table-pos', String(tablePos)); } catch {} };

  function updateRngPreview() {
    const counter = $('asim-rng-counter');
    counter.textContent = rngCount;
    if (!tableData.length) { $('asim-rng-preview').textContent = '（テーブルデータなし）'; return; }
    const eff = ((tablePos - 1 + rngCount) % tableData.length + tableData.length) % tableData.length;
    const e = tableData[eff];
    const next = tableData[(eff + 1) % tableData.length];
    if (!e) { $('asim-rng-preview').textContent = ''; return; }
    $('asim-rng-preview').innerHTML = `位置 ${e.pos}：<strong>攻撃×${e.atk} 会心×${e.aff}</strong>　次→ 攻撃×${next?.atk ?? '?'} 会心×${next?.aff ?? '?'}`;
  }

  $('asim-table-pos').value = tablePos;

  $('asim-table-load').addEventListener('click', () => {
    const raw = $('asim-table-data').value.trim();
    if (!raw) { $('asim-table-status').textContent = 'データを入力してください。'; return; }
    const parsed = raw.split('\n').map(l => l.trim()).filter(Boolean).reduce((acc, row) => {
      const p = row.split(/[,\t ]+/);
      const pos = parseInt(p[0]), atk = parseInt(p[1]), aff = parseInt(p[2] ?? '0');
      if (!isNaN(pos) && !isNaN(atk)) acc.push({ pos, atk, aff: isNaN(aff) ? 0 : aff });
      return acc;
    }, []);
    if (!parsed.length) { $('asim-table-status').textContent = '有効なデータが見つかりませんでした。'; return; }
    tableData = parsed;
    saveTableData();
    $('asim-table-status').textContent = `${parsed.length}件を読み込みました。`;
    updateRngPreview();
  });

  $('asim-table-clear').addEventListener('click', () => {
    tableData = [];
    saveTableData();
    $('asim-table-status').textContent = 'クリアしました。';
    $('asim-table-search-result').innerHTML = '';
    $('asim-rev-result').innerHTML = '';
    updateRngPreview();
  });

  $('asim-table-pos').addEventListener('change', () => {
    tablePos = parseInt($('asim-table-pos').value) || 1;
    rngCount = 0;
    saveTablePos();
    updateRngPreview();
  });

  $('asim-rng-advance').addEventListener('click', () => { rngCount++; updateRngPreview(); });
  $('asim-rng-reset').addEventListener('click', () => { rngCount = 0; updateRngPreview(); });

  $('asim-table-search').addEventListener('click', () => {
    if (!tableData.length) { $('asim-table-search-result').innerHTML = '<p class="hint">テーブルデータを読み込んでから使用してください。</p>'; return; }
    const tAtk = parseInt($('asim-table-t-atk').value);
    const tAff = parseInt($('asim-table-t-aff').value);
    const start = ((tablePos - 1 + rngCount) % tableData.length + tableData.length) % tableData.length;
    const results = [];
    for (let i = 0; i < tableData.length; i++) {
      const eff = (start + i) % tableData.length;
      const e = tableData[eff];
      if ((tAtk === -1 || e.atk === tAtk) && (tAff === -1 || e.aff === tAff)) {
        results.push({ advance: i, entry: e });
        if (results.length >= 5) break;
      }
    }
    if (!results.length) { $('asim-table-search-result').innerHTML = '<p class="hint">該当する位置が見つかりませんでした。</p>'; return; }
    let html = `<div class="scroll"><table class="charm-list-table"><thead><tr><th>必要RNG消費数</th><th>テーブル位置</th><th>生産ボーナス</th></tr></thead><tbody>`;
    for (const r of results) {
      html += `<tr><td><strong>${r.advance}回</strong></td><td>${r.entry.pos}</td><td>攻撃×${r.entry.atk}　会心×${r.entry.aff}</td></tr>`;
    }
    html += '</tbody></table></div>';
    $('asim-table-search-result').innerHTML = html;
  });

  $('asim-rev-search').addEventListener('click', () => {
    if (!tableData.length) { $('asim-rev-result').innerHTML = '<p class="hint">テーブルデータを読み込んでから使用してください。</p>'; return; }
    const atk = parseInt($('asim-rev-atk').value) || 0;
    const aff = parseInt($('asim-rev-aff').value) || 0;
    const matches = tableData.filter(e => e.atk === atk && e.aff === aff);
    if (!matches.length) { $('asim-rev-result').innerHTML = '<p class="hint">一致する位置が見つかりませんでした。</p>'; return; }
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = `攻撃×${atk} 会心×${aff} が出る位置：`;
    const row = document.createElement('div');
    row.className = 'filters';
    row.style.marginTop = '.35rem';
    for (const m of matches.slice(0, 10)) {
      const btn = document.createElement('button');
      btn.textContent = `${m.pos}番`;
      btn.style.background = '#dbeafe';
      btn.addEventListener('click', () => {
        tablePos = m.pos;
        $('asim-table-pos').value = tablePos;
        rngCount = 0;
        saveTablePos();
        updateRngPreview();
        btn.style.background = '#dcfce7';
        btn.textContent = `${m.pos}番 ✓`;
      });
      row.append(btn);
    }
    const wrap = $('asim-rev-result');
    wrap.innerHTML = '';
    wrap.append(p, row);
  });

  updateRngPreview();

  // ════════════════════════════════════════════════
  // 素材・期待値
  // ════════════════════════════════════════════════
  $('asim-mat-calc').addEventListener('click', () => {
    const prob = parseFloat($('asim-mat-prob').value) / 100;
    if (!prob || prob <= 0 || prob > 1) { $('asim-mat-result').innerHTML = '<p class="hint">確率（0〜100）を入力してください。</p>'; return; }
    const zenny = parseInt($('asim-mat-zenny').value) || 0;
    const exp = expVal(prob);
    $('asim-mat-result').innerHTML = statCards([
      ['期待試行回数', fmtN(exp), '回'],
      ['期待ゼニー', fmtN(exp * zenny), 'z'],
      ['80%到達', fmtN(pNtrials(prob, 0.8)), '回'],
      ['90%到達', fmtN(pNtrials(prob, 0.9)), '回'],
      ['99%到達', fmtN(pNtrials(prob, 0.99)), '回'],
    ]);
  });

  // ── 確率別 期待値表 ───────────────────────────────────────────
  {
    const rows = [0.5, 1/4, 1/8, 1/16, 1/32, 1/64, 1/128, 1/256];
    $('asim-exp-table').innerHTML = rows.map(p =>
      `<tr><td>${fmtPct(p)}</td><td>${fmtN(expVal(p))}</td><td>${pNtrials(p, 0.8)}</td><td>${pNtrials(p, 0.9)}</td><td>${pNtrials(p, 0.99)}</td></tr>`
    ).join('');
  }

  // ════════════════════════════════════════════════
  // 保持素材管理 + スクショカード生成
  // ════════════════════════════════════════════════
  let inventory = JSON.parse(localStorage.getItem('asim-inventory') || '[]');
  const saveInventory = () => { try { localStorage.setItem('asim-inventory', JSON.stringify(inventory)); } catch {} };

  function renderInventory() {
    const wrap = $('asim-inv-list');
    if (!inventory.length) {
      wrap.innerHTML = '<p class="hint">素材が登録されていません。下のフォームから追加してください。</p>';
      return;
    }
    const bottleneck = Math.min(...inventory.map(item => item.cost > 0 ? Math.floor(item.count / item.cost) : Infinity));
    let html = `<div class="scroll"><table class="charm-list-table"><thead><tr>
      <th>素材名</th><th>手持ち</th><th>1回消費</th><th>残り生産可能数</th><th></th>
    </tr></thead><tbody>`;
    for (let i = 0; i < inventory.length; i++) {
      const item = inventory[i];
      const remaining = item.cost > 0 ? Math.floor(item.count / item.cost) : '—';
      const isBottleneck = typeof remaining === 'number' && remaining === bottleneck;
      html += `<tr>
        <td>${item.name}</td>
        <td><input type="number" min="0" value="${item.count}" data-idx="${i}" class="asim-inv-qty" style="width:5rem;font:inherit;padding:.2rem .4rem;border:1px solid #cbd8ce;border-radius:.3rem"></td>
        <td><input type="number" min="0" value="${item.cost}" data-idx="${i}" class="asim-inv-cst" style="width:4rem;font:inherit;padding:.2rem .4rem;border:1px solid #cbd8ce;border-radius:.3rem"></td>
        <td${isBottleneck ? ' style="font-weight:700;color:#c06020"' : ''}>${typeof remaining === 'number' ? remaining + '回' : remaining}</td>
        <td><button class="asim-del asim-inv-del" data-idx="${i}">✕</button></td>
      </tr>`;
    }
    html += `</tbody></table></div>`;
    if (isFinite(bottleneck)) {
      html += `<p class="hint">ボトルネック：<strong>${bottleneck}回</strong>分の素材があります。</p>`;
    }
    wrap.innerHTML = html;

    wrap.querySelectorAll('.asim-inv-qty').forEach(inp => {
      inp.addEventListener('change', () => {
        inventory[+inp.dataset.idx].count = parseInt(inp.value) || 0;
        saveInventory();
        renderInventory();
      });
    });
    wrap.querySelectorAll('.asim-inv-cst').forEach(inp => {
      inp.addEventListener('change', () => {
        inventory[+inp.dataset.idx].cost = parseInt(inp.value) || 0;
        saveInventory();
        renderInventory();
      });
    });
    wrap.querySelectorAll('.asim-inv-del').forEach(btn => {
      btn.addEventListener('click', () => {
        inventory.splice(+btn.dataset.idx, 1);
        saveInventory();
        renderInventory();
      });
    });
  }

  $('asim-inv-add').addEventListener('click', () => {
    const name = $('asim-inv-name').value.trim();
    if (!name) { $('asim-inv-name').focus(); return; }
    const count = parseInt($('asim-inv-count').value) || 0;
    const cost = parseInt($('asim-inv-cost').value) || 1;
    inventory.push({ name, count, cost });
    saveInventory();
    renderInventory();
    $('asim-inv-name').value = '';
    $('asim-inv-count').value = '0';
    $('asim-inv-cost').value = '1';
    $('asim-inv-name').focus();
  });
  $('asim-inv-name').addEventListener('keydown', e => { if (e.key === 'Enter') $('asim-inv-add').click(); });

  renderInventory();

  // ── Canvas カード生成 ─────────────────────────────────────────
  const CARD_W = 580;
  const FONTS = '"Hiragino Sans","BIZ UDPGothic","Noto Sans JP","Meiryo",system-ui,sans-serif';

  function drawCard() {
    const prob = parseFloat($('asim-mat-prob').value) / 100 || 0.125;
    const targetAtk = parseInt($('asim-prod-target-atk').value) || 0;
    const targetAff = parseInt($('asim-prod-target-aff').value) || 0;
    const date = new Date().toLocaleDateString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit' });

    // ── 高さを計算 ────────────────────────────────
    const HEADER_H = 56;
    const ROW_H = 36;
    const TH_H = 32;
    const PAD = 20;
    const SECTION_GAP = 10;
    const footerH = 44;

    const hasItems = inventory.length > 0;
    const tableH = hasItems ? TH_H + ROW_H * inventory.length : 0;
    const infoH = 60;
    const totalH = HEADER_H + PAD + (hasItems ? tableH + SECTION_GAP : 0) + infoH + PAD + footerH;

    const canvas = document.createElement('canvas');
    const dpr = window.devicePixelRatio || 1;
    canvas.width = CARD_W * dpr;
    canvas.height = totalH * dpr;
    canvas.style.width = CARD_W + 'px';
    canvas.style.height = totalH + 'px';
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // 背景
    ctx.fillStyle = '#f0f5f1';
    ctx.fillRect(0, 0, CARD_W, totalH);

    // ヘッダー
    ctx.fillStyle = '#1a3828';
    ctx.fillRect(0, 0, CARD_W, HEADER_H);
    ctx.fillStyle = '#fff';
    ctx.font = `bold 18px ${FONTS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('アーティア武器 保持素材', 18, HEADER_H / 2 - 6);
    ctx.font = `12px ${FONTS}`;
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    ctx.fillText(date, 18, HEADER_H / 2 + 11);

    let y = HEADER_H + PAD;

    // ── 素材テーブル ──────────────────────────────
    if (hasItems) {
      const cols = [
        { label: '素材名', w: 200, align: 'left' },
        { label: '手持ち', w: 90, align: 'center' },
        { label: '1回消費', w: 90, align: 'center' },
        { label: '残り生産', w: 100, align: 'center' },
        { label: 'ゲージ', w: 80, align: 'center' },
      ];
      const colX = cols.reduce((acc, c, i) => { acc.push(i === 0 ? 20 : acc[i-1] + cols[i-1].w); return acc; }, []);

      // ヘッダー行
      ctx.fillStyle = '#d0ddd5';
      ctx.fillRect(10, y, CARD_W - 20, TH_H);
      ctx.fillStyle = '#2a4a3a';
      ctx.font = `bold 12px ${FONTS}`;
      ctx.textBaseline = 'middle';
      cols.forEach((c, i) => {
        ctx.textAlign = c.align;
        ctx.fillText(c.label, colX[i] + (c.align === 'center' ? c.w / 2 : 0), y + TH_H / 2);
      });

      y += TH_H;

      const bottleneck = Math.min(...inventory.map(item => item.cost > 0 ? Math.floor(item.count / item.cost) : Infinity));
      const maxRemaining = Math.max(...inventory.map(item => item.cost > 0 ? Math.floor(item.count / item.cost) : 0), 1);

      inventory.forEach((item, idx) => {
        const isEven = idx % 2 === 0;
        ctx.fillStyle = isEven ? '#fff' : '#eaf2eb';
        ctx.fillRect(10, y, CARD_W - 20, ROW_H);

        const remaining = item.cost > 0 ? Math.floor(item.count / item.cost) : null;
        const isBottle = remaining !== null && remaining === bottleneck;

        ctx.fillStyle = isBottle ? '#c05000' : '#1a2820';
        ctx.font = `${isBottle ? 'bold ' : ''}13px ${FONTS}`;
        ctx.textBaseline = 'middle';

        // 素材名
        ctx.textAlign = 'left';
        ctx.fillText(item.name, colX[0], y + ROW_H / 2);

        // 数値列
        ctx.textAlign = 'center';
        ctx.fillText(item.count.toLocaleString(), colX[1] + cols[1].w / 2, y + ROW_H / 2);
        ctx.fillText(item.cost > 0 ? item.cost : '—', colX[2] + cols[2].w / 2, y + ROW_H / 2);
        ctx.fillText(remaining !== null ? remaining + '回' : '—', colX[3] + cols[3].w / 2, y + ROW_H / 2);

        // ゲージ
        if (remaining !== null && maxRemaining > 0) {
          const gaugeX = colX[4] + 8;
          const gaugeW = cols[4].w - 16;
          const gaugeH = 8;
          const gaugeY = y + ROW_H / 2 - gaugeH / 2;
          ctx.fillStyle = '#d0ddd5';
          ctx.beginPath();
          ctx.roundRect(gaugeX, gaugeY, gaugeW, gaugeH, 3);
          ctx.fill();
          const ratio = Math.min(remaining / maxRemaining, 1);
          ctx.fillStyle = isBottle ? '#c05000' : '#2a7a50';
          ctx.beginPath();
          ctx.roundRect(gaugeX, gaugeY, gaugeW * ratio, gaugeH, 3);
          ctx.fill();
        }

        // 下線
        ctx.strokeStyle = '#d0ddd5';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(10, y + ROW_H);
        ctx.lineTo(CARD_W - 10, y + ROW_H);
        ctx.stroke();

        y += ROW_H;
      });

      // ボトルネック表示
      if (isFinite(bottleneck)) {
        ctx.fillStyle = '#fff8e8';
        ctx.strokeStyle = '#c89c20';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(10, y + 6, CARD_W - 20, 22, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7a5a00';
        ctx.font = `bold 12px ${FONTS}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`ボトルネック：${bottleneck}回分の素材があります`, 20, y + 17);
        y += 32;
      }

      y += SECTION_GAP;
    }

    // ── 目標・期待値 ──────────────────────────────
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#c8d8cc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(10, y, CARD_W - 20, infoH, 6);
    ctx.fill();
    ctx.stroke();

    const expN = expVal(prob);
    const p80 = pNtrials(prob, 0.8);

    ctx.fillStyle = '#1a3828';
    ctx.font = `bold 13px ${FONTS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`目標：攻撃×${targetAtk} 会心×${targetAff}`, 22, y + 16);
    ctx.font = `12px ${FONTS}`;
    ctx.fillStyle = '#3a5a4a';
    ctx.fillText(`確率：${fmtPct(prob)}　期待試行数：${fmtN(expN)}回　80%到達：${p80}回`, 22, y + 38);

    y += infoH + PAD;

    // フッター
    ctx.fillStyle = '#1a3828';
    ctx.fillRect(0, y, CARD_W, footerH);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.font = `11px ${FONTS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('アーティア武器 厳選シミュレーター — ワイルズ装備シミュレーター', CARD_W / 2, y + footerH / 2);

    return canvas;
  }

  let generatedBlob = null;
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent);

  // カード生成 → <img> として表示（iOS 長押しコピー対応）
  $('asim-card-gen').addEventListener('click', () => {
    const canvas = drawCard();
    canvas.toBlob(blob => {
      generatedBlob = blob;
      const url = URL.createObjectURL(blob);

      const preview = $('asim-card-preview');
      preview.innerHTML = '';
      const img = document.createElement('img');
      img.src = url;
      img.style.cssText = 'max-width:100%;border:1px solid #cbd8ce;border-radius:.4rem;display:block';
      img.alt = 'アーティア武器 保持素材カード';
      preview.append(img);

      // ボタン表示
      const canWebShare = !!navigator.canShare?.({ files: [new File([blob], 'a.png', { type: 'image/png' })] });
      const canClipboard = !!navigator.clipboard?.write && !isIOS;

      $('asim-card-share').hidden = !canWebShare;
      $('asim-card-copy').hidden = !canClipboard;
      $('asim-card-dl').hidden = false;

      // iOS: 長押しで保存・コピーできる旨を案内
      const tip = $('asim-card-tip');
      if (isIOS) {
        tip.textContent = '画像を長押し →「写真に追加」または「コピー」で共有できます。';
        tip.hidden = false;
      } else {
        tip.hidden = true;
      }
    }, 'image/png');
  });

  // 共有ボタン（iOS Web Share API → ネイティブシート）
  $('asim-card-share').addEventListener('click', async () => {
    if (!generatedBlob) return;
    const file = new File([generatedBlob], `artia-materials-${new Date().toISOString().slice(0,10)}.png`, { type: 'image/png' });
    try {
      await navigator.share({ files: [file], title: 'アーティア武器 保持素材' });
    } catch (e) {
      if (e.name !== 'AbortError') alert('共有に失敗しました。「保存」ボタンをお使いください。');
    }
  });

  // コピーボタン（Clipboard API、デスクトップ向け）
  $('asim-card-copy').addEventListener('click', async () => {
    if (!generatedBlob || !navigator.clipboard?.write) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': generatedBlob })]);
      const btn = $('asim-card-copy');
      btn.textContent = 'コピーしました！';
      setTimeout(() => { btn.textContent = 'コピー'; }, 2200);
    } catch {
      alert('コピーに失敗しました。「保存」ボタンをお使いください。');
    }
  });

  // 保存ボタン（DL、常に動く）
  $('asim-card-dl').addEventListener('click', () => {
    if (!generatedBlob) return;
    const a = document.createElement('a');
    a.download = `artia-materials-${new Date().toISOString().slice(0,10)}.png`;
    a.href = URL.createObjectURL(generatedBlob);
    a.click();
  });
})();
