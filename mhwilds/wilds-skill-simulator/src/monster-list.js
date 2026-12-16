'use strict';

{
  let initialized = false;
  const elemLabel  = {fire:'火', water:'水', thunder:'雷', ice:'氷', dragon:'龍'};
  const elemColor  = {fire:'#d64', water:'#49c', thunder:'#c90', ice:'#5be', dragon:'#90d'};
  const statusLabel = {poison:'毒', paralysis:'麻痺', sleep:'睡眠', blastblight:'爆破'};
  const effectLabel = {flash:'閃光', noise:'音爆', stun:'気絶', exhaust:'減気', 'shock-trap':'シビレ罠', 'pitfall-trap':'落とし穴'};
  const physKeys   = ['slash','blunt','pierce'];
  const elemKeys   = ['fire','water','thunder','ice','dragon'];
  const physNames  = {slash:'斬', blunt:'打', pierce:'弾'};

  function chip(text, ok) {
    const s = document.createElement('span');
    const bg = ok === true ? '#3a8a4a' : ok === false ? '#c0392b' : '#aaa';
    s.style.cssText = `display:inline-block;padding:.1rem .3rem;margin:.1rem .15rem;border-radius:.3rem;font-size:.78rem;background:${bg};color:white;font-weight:650;white-space:nowrap`;
    s.textContent = text;
    return s;
  }

  function elemBadge(text, color) {
    const s = document.createElement('span');
    s.style.cssText = `display:inline-block;padding:.1rem .3rem;margin:.1rem .15rem;border-radius:.3rem;font-size:.8rem;background:${color};color:white;font-weight:650;white-space:nowrap`;
    s.textContent = text;
    return s;
  }

  function hitzoneColor(val, isElem) {
    const threshold = isElem ? [25, 15] : [45, 25];
    if (val >= threshold[0]) return '#c8f0c8';
    if (val >= threshold[1]) return '#fff9c4';
    return '';
  }

  function buildHitzoneTable(parts) {
    const wrap = document.createElement('div');
    wrap.className = 'scroll';
    wrap.style.cssText = 'margin-top:.5rem';
    const table = document.createElement('table');
    table.style.cssText = 'font-size:.82rem';
    const thead = table.createTHead();
    const hrow = thead.insertRow();
    for (const h of ['部位', ...physKeys.map(k => physNames[k]), ...elemKeys.map(k => elemLabel[k])]) {
      const th = document.createElement('th');
      th.textContent = h;
      th.style.cssText = 'white-space:nowrap';
      hrow.append(th);
    }
    const tbody = table.createTBody();
    for (const part of parts) {
      const row = tbody.insertRow();
      const nameCell = row.insertCell();
      nameCell.textContent = part.name;
      nameCell.style.cssText = 'white-space:nowrap;font-size:.8rem';
      for (const k of physKeys) {
        const v = Math.round((part.zones[k] || 0) * 100);
        const cell = row.insertCell();
        cell.textContent = v;
        cell.style.cssText = `text-align:center;background:${hitzoneColor(v, false)}`;
      }
      for (const k of elemKeys) {
        const v = Math.round((part.zones[k] || 0) * 100);
        const cell = row.insertCell();
        cell.textContent = v;
        cell.style.cssText = `text-align:center;background:${hitzoneColor(v, true)}`;
      }
    }
    wrap.append(table);
    return wrap;
  }

  function init() {
    if (initialized) return;
    initialized = true;

    const container = document.getElementById('monster-list-content');
    if (!container) return;

    const monsters = (window.wildsMonsters || []).toSorted((a, b) => a.name.localeCompare(b.name, 'ja'));
    const details  = window.wildsMonsterDetails || {};

    const searchWrap = document.createElement('div');
    searchWrap.style.cssText = 'margin-bottom:.8rem';
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.placeholder = 'モンスター名で絞り込み...';
    searchInput.style.cssText = 'font:inherit;padding:.4rem .6rem;border:1px solid #aab;border-radius:.3rem;width:min(20rem,100%)';
    searchWrap.append(searchInput);
    container.append(searchWrap);

    const tableWrap = document.createElement('div');
    tableWrap.className = 'scroll';
    const table = document.createElement('table');
    const thead = table.createTHead();
    const hrow = thead.insertRow();
    for (const h of ['モンスター名', '種族', '弱点属性', '使用属性', '状態異常・アイテム', '肉質']) {
      const th = document.createElement('th');
      th.textContent = h;
      hrow.append(th);
    }
    const tbody = table.createTBody();

    for (const monster of monsters) {
      const det = details[monster.name] || {};
      const weakElems  = monster.weaknesses.filter(w => w.element);
      const weakStatus = det.w || [];
      const attackElems = det.e || [];
      const ef = det.ef || {};

      const row = tbody.insertRow();
      row.dataset.name = monster.name;

      // モンスター名
      const nameCell = row.insertCell();
      const nameBtn = document.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'skill-link';
      nameBtn.style.cssText = 'font-weight:650;font-size:.95rem';
      nameBtn.textContent = monster.name;
      nameCell.append(nameBtn);
      if (det.v?.length) {
        const vNote = document.createElement('small');
        vNote.style.cssText = 'display:block;color:#777;font-size:.78rem';
        vNote.textContent = det.v.map(v => v.replace(monster.name, '').trim()).join(' ');
        nameCell.append(vNote);
      }

      // 種族
      row.insertCell().textContent = det.s || '—';

      // 弱点属性
      const weakCell = row.insertCell();
      for (const w of weakElems.sort((a, b) => b.level - a.level)) {
        weakCell.append(elemBadge(`${elemLabel[w.element]}${'★'.repeat(w.level)}`, elemColor[w.element] || '#888'));
      }

      // 使用属性（=耐性属性）
      const atkCell = row.insertCell();
      for (const e of attackElems) {
        atkCell.append(elemBadge(elemLabel[e] || e, elemColor[e] || '#888'));
      }
      if (!attackElems.length) { atkCell.textContent = '—'; atkCell.style.color = '#999'; }

      // 状態異常・アイテム有効性
      const effCell = row.insertCell();
      effCell.style.cssText = 'min-width:9rem';

      // 状態異常（通るもののみ表示 — 通るなら緑）
      for (const {s, l} of weakStatus) {
        effCell.append(chip(`${statusLabel[s] || s}${'★'.repeat(l)}`, true));
      }
      if (weakStatus.length) {
        const sep = document.createElement('br');
        effCell.append(sep);
      }
      // アイテム有効性（有効/無効とも表示）
      for (const [key, label] of Object.entries(effectLabel)) {
        if (key in ef) effCell.append(chip(ef[key] ? `${label}✓` : `${label}✗`, ef[key]));
      }

      // 肉質展開ボタン
      const hitzoneCell = row.insertCell();
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.textContent = '▶ 表示';
      toggleBtn.style.cssText = 'font:inherit;font-size:.82rem;padding:.25rem .5rem;cursor:pointer;background:#edf2ee;border:1px solid #aac;border-radius:.3rem';
      hitzoneCell.append(toggleBtn);

      // 展開行
      const detailRow = tbody.insertRow();
      detailRow.hidden = true;
      const detailCell = detailRow.insertCell();
      detailCell.colSpan = 6;
      detailCell.style.cssText = 'background:#f7faf7;padding:.75rem 1rem';

      let hitzoneBuilt = false;
      function toggleDetail() {
        detailRow.hidden = !detailRow.hidden;
        toggleBtn.textContent = detailRow.hidden ? '▶ 表示' : '▼ 閉じる';
        if (!detailRow.hidden && !hitzoneBuilt) {
          hitzoneBuilt = true;
          if (det.d) {
            const p = document.createElement('p');
            p.style.cssText = 'margin:0 0 .5rem;font-size:.88rem;color:#444';
            p.textContent = det.d;
            detailCell.append(p);
          }
          if (det.t) {
            const tip = document.createElement('p');
            tip.style.cssText = 'margin:0 0 .5rem;font-size:.85rem;color:#2a5a40;border-left:3px solid #5a9;padding-left:.6rem';
            tip.textContent = '攻略：' + det.t;
            detailCell.append(tip);
          }
          detailCell.append(buildHitzoneTable(monster.parts));
          const note = document.createElement('p');
          note.style.cssText = 'margin:.4rem 0 0;font-size:.78rem;color:#999';
          note.textContent = '肉質: 緑=高（物理45↑・属性25↑）　黄=中　白=低';
          detailCell.append(note);
        }
      }

      nameBtn.addEventListener('click', toggleDetail);
      toggleBtn.addEventListener('click', toggleDetail);
    }

    tableWrap.append(table);
    container.append(tableWrap);

    searchInput.addEventListener('input', () => {
      const q = searchInput.value.trim().normalize('NFKC').toLowerCase();
      for (const row of tbody.rows) {
        if (!row.dataset.name) continue;
        const match = !q || row.dataset.name.normalize('NFKC').toLowerCase().includes(q);
        row.hidden = !match;
        const next = row.nextElementSibling;
        if (next && !next.dataset.name) {
          if (!match) next.hidden = true;
        }
      }
    });
  }

  window.addEventListener('hashchange', () => {
    if (location.hash === '#monster-list') init();
  });
  window.addEventListener('load', () => {
    if (location.hash === '#monster-list') init();
  });
}
