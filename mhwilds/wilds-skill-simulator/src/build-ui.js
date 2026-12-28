'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const {armor, jewels, sets, caps} = window.wildsEquipment;
  const {findBuilds, parts, weaponKindOffense} = window.wildsBuildSearch;
  const matchups = window.wildsMatchups;
  const weapons = window.wildsWeapons;
  const allSkills = [...new Set([...armor, ...jewels, ...weapons]
    .flatMap(item => item.skills.map(([name]) => name)))].sort((a, b) => a.localeCompare(b, 'ja'));
  const storageKey = 'wilds-simulator-inventory-v1';
  let inventory = {charms: [], jewels: {}};
  let _sync = null; // set after sync.mount; avoids TDZ in functions defined above mount

  try {
    inventory = JSON.parse(localStorage.getItem(storageKey) || 'null') || inventory;
  } catch {
    byId('build-status').textContent = '所持品を読み込めませんでした。';
  }

  // ── 保存した構成 ──────────────────────────────────────────────
  const savedBuildsKey = 'wilds-saved-builds-v1';
  let savedBuildsData = [];
  try { savedBuildsData = JSON.parse(localStorage.getItem(savedBuildsKey) || '[]') || []; } catch {}

  function persistSavedBuilds() {
    try { localStorage.setItem(savedBuildsKey, JSON.stringify(savedBuildsData)); } catch {}
    _sync?.saveUserData('saved-builds', savedBuildsData).catch(() => {});
  }

  function showSavedBuilds() {
    const container = byId('saved-builds-list');
    if (!container) return;
    container.replaceChildren();
    if (!savedBuildsData.length) {
      const p = document.createElement('p');
      p.textContent = '保存した構成はありません。検索結果の「この構成を保存」ボタンで追加できます。';
      p.style.color = '#666';
      container.append(p);
      return;
    }
    const pNames = ['頭', '胴', '腕', '腰', '脚'];
    for (const saved of savedBuildsData) {
      const article = document.createElement('article');
      article.style.cssText = 'border:1px solid #c8dccf;border-radius:.4rem;padding:.6rem .8rem;margin:.6rem 0';
      const header = document.createElement('div');
      header.style.cssText = 'display:flex;align-items:baseline;gap:.5rem;flex-wrap:wrap;margin-bottom:.3rem';
      const nameEl = document.createElement('strong');
      nameEl.textContent = saved.name;
      const dateEl = document.createElement('small');
      dateEl.style.color = '#888';
      dateEl.textContent = new Date(saved.savedAt).toLocaleString('ja-JP', {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
      const reSearchBtn = document.createElement('button');
      reSearchBtn.type = 'button';
      reSearchBtn.textContent = '再検索';
      reSearchBtn.style.cssText = 'font-size:.75rem;padding:.12rem .45rem;border:1px solid #19362e;color:#19362e;background:white;border-radius:.3rem;cursor:pointer';
      reSearchBtn.addEventListener('click', () => reSearchFromBuild(saved));
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = '削除';
      delBtn.style.cssText = 'font-size:.75rem;padding:.12rem .45rem;color:#c0392b;border:1px solid #c0392b;background:white;border-radius:.3rem;cursor:pointer;margin-left:auto';
      delBtn.addEventListener('click', () => {
        savedBuildsData = savedBuildsData.filter(b => b.id !== saved.id);
        persistSavedBuilds();
        showSavedBuilds();
      });
      header.append(nameEl, dateEl, reSearchBtn, delBtn);
      article.append(header);

      // 概要（常時表示）
      const summary = document.createElement('p');
      summary.style.cssText = 'font-size:.82rem;color:#666;margin:.1rem 0 .3rem';
      const defText = saved.defense != null ? `防御 ${saved.defense}${saved.maxDefense ? `→${saved.maxDefense}` : ''}` : '';
      const topSkills = Object.entries(saved.skills || {}).slice(0, 4).map(([n, l]) => `${n}Lv${l}`).join(' ');
      summary.textContent = [defText, topSkills].filter(Boolean).join('　');
      article.append(summary);

      // 詳細トグルボタン
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.textContent = '▼ 装備詳細を見る';
      toggleBtn.style.cssText = 'font-size:.75rem;padding:.12rem .5rem;border:1px solid #aac;color:#446;background:#f8f8ff;border-radius:.3rem;cursor:pointer';

      // 詳細パネル（初期非表示）
      const detail = document.createElement('div');
      detail.hidden = true;
      detail.style.cssText = 'margin-top:.5rem;font-size:.83rem;border-top:1px solid #ddeadf;padding-top:.5rem;display:grid;gap:.2rem';

      // 部位別スロット表（slotDecos があれば使用、旧データはフォールバック）
      const slotRows = [
        {part: '武器',  name: saved.weapon?.name || '—', slots: (saved.weapon?.slots || []).map(s => ({kind: 'weapon', size: s}))},
        ...(saved.parts || []).map((p, i) => ({
          part: pNames[i], name: p?.name || '—', slots: (p?.slots || []).map(s => ({kind: 'armor', size: s})),
        })),
        {part: '護石', name: saved.charm?.name || 'なし', slots: (saved.charm?.slots || []).map(([kind, size]) => ({kind, size}))},
      ];
      const allSlots = slotRows.flatMap(r => r.slots);
      if (saved.slotDecos) {
        for (const {name: jName, kind, size} of saved.slotDecos) {
          const slot = allSlots.find(s => !s.jewel && s.kind === kind && s.size === size);
          if (slot) slot.jewel = jName;
        }
      }
      const tbl = document.createElement('table');
      tbl.style.cssText = 'width:100%;border-collapse:collapse;font-size:.82rem';
      for (const {part, name, slots} of slotRows) {
        const tr = tbl.insertRow();
        tr.style.borderBottom = '1px solid #eef2ee';
        const th = document.createElement('td');
        th.style.cssText = 'padding:.25rem .4rem;color:#888;white-space:nowrap;width:2.8rem;vertical-align:top';
        th.textContent = part;
        const nameTd = document.createElement('td');
        nameTd.style.cssText = 'padding:.25rem .4rem;color:#222;vertical-align:top;min-width:8rem';
        nameTd.textContent = name;
        const slotTd = document.createElement('td');
        slotTd.style.cssText = 'padding:.25rem .4rem;vertical-align:top';
        tr.append(th, nameTd, slotTd);
        if (!slots.length) {
          slotTd.textContent = part === '護石' && !saved.charm ? '—' : 'スロットなし';
          slotTd.style.color = '#bbb';
        } else {
          for (const slot of slots) {
            const badge = document.createElement('span');
            const filled = !!slot.jewel;
            badge.style.cssText = `display:inline-block;margin:.1rem .15rem .1rem 0;padding:.1rem .4rem;border-radius:.3rem;font-size:.8rem;white-space:nowrap;${filled ? 'background:#d6ead8;border:1px solid #a4c9a8;color:#1a4a1e' : 'background:#f5f5f5;border:1px solid #ddd;color:#aaa'}`;
            badge.textContent = filled ? `Lv${slot.size} ${slot.jewel}` : (saved.slotDecos ? `Lv${slot.size} 空き` : `Lv${slot.size}`);
            slotTd.append(badge);
          }
        }
      }
      detail.append(tbl);
      if (saved.slotDecos) {
        const lbNote = document.createElement('p');
        lbNote.style.cssText = 'font-size:.75rem;color:#888;margin:.2rem 0 0';
        lbNote.textContent = '※ スロットは限界突破を適用した状態の値です（レア5+3・レア6+2スロット拡張）';
        detail.append(lbNote);
      }
      if (!saved.slotDecos) {
        // 旧データ: 装飾品フラットリスト表示
        const decorItems = (saved.decorations || []).filter(d => d.count > 0)
          .map(({name, count}) => count > 1 ? `${name}×${count}` : name);
        const p = document.createElement('p');
        p.style.cssText = 'font-size:.82rem;color:#666;margin:.3rem 0 0';
        p.textContent = `装飾品: ${decorItems.length ? decorItems.join('、') : 'なし'}`;
        detail.append(p);
      }
      const allSkillsText = Object.entries(saved.skills || {}).map(([n, l]) => `${n} Lv${l}`).join('　');
      if (allSkillsText) {
        const p = document.createElement('p');
        p.style.cssText = 'font-size:.82rem;color:#444;margin:.3rem 0 0';
        p.textContent = `スキル: ${allSkillsText}`;
        detail.append(p);
      }

      toggleBtn.addEventListener('click', () => {
        detail.hidden = !detail.hidden;
        toggleBtn.textContent = detail.hidden ? '▼ 装備詳細を見る' : '▲ 装備詳細を閉じる';
      });

      article.append(toggleBtn, detail);
      container.append(article);
    }
  }

  function allCharms() {
    const presets = window.wildsCharmPresets || [];
    const userIds = new Set(inventory.charms.map(c => c.id));
    return [...inventory.charms, ...presets.filter(c => !userIds.has(c.id))];
  }

  function saveInventory(statusId) {
    try {
      const local = sync?.active() ? {...inventory, jewels: localJewels, jewelPages: localPages} : inventory;
      localStorage.setItem(storageKey, JSON.stringify(local));
      byId(statusId).textContent = '保存しました。';
      _sync?.saveUserData('charms', inventory.charms).catch(() => {});
      return true;
    } catch {
      byId(statusId).textContent = 'このブラウザでは所持品を保存できません。';
      return false;
    }
  }

  for (const id of ['skill-1', 'skill-2', 'skill-3', 'charm-skill-1', 'charm-skill-2', 'charm-skill-3']) {
    const select = byId(id);
    select.add(new Option('選択してください', ''));
    for (const name of allSkills) select.add(new Option(name, name));
    if (!id.startsWith('charm-')) {
      const group = document.createElement('optgroup');
      group.label = 'シリーズ・グループスキル';
      for (const [name, ranks] of Object.entries(sets).sort(([a], [b]) => a.localeCompare(b, 'ja'))) {
        if (ranks.length) group.append(new Option(
          `${name}（${ranks.map(rank => `${rank.level}: ${rank.pieces}部位`).join(' / ')}）`, name));
      }
      select.append(group);
      const level = byId(id.replace('skill', 'level'));
      const maxHint = byId(id.replace('skill', 'level') + '-max');
      select.addEventListener('change', () => {
        level.max = caps[select.value] || 7;
        if (level.valueAsNumber > Number(level.max)) level.value = level.max;
        if (maxHint) maxHint.textContent = select.value ? ` 〜${level.max}` : '';
      });
    } else {
      const level = byId(id.replace('charm-skill', 'charm-level'));
      select.addEventListener('change', () => {
        level.max = caps[select.value] || 7;
        if (level.valueAsNumber > Number(level.max)) level.value = level.max;
      });
    }
  }

  const skillCombos = {};
  if (window.mountSkillCombo) {
    for (const id of ['skill-1', 'skill-2', 'skill-3', 'charm-skill-1', 'charm-skill-2', 'charm-skill-3']) {
      skillCombos[id] = window.mountSkillCombo(byId(id));
    }
  }
  window.wildsSkillCombos = skillCombos;

  let skillCount = 3;

  function addSkillRow(index) {
    const skillId = `skill-${index}`;
    const levelId = `level-${index}`;
    const skillLabel = document.createElement('label');
    skillLabel.className = 'skill-combo';
    skillLabel.style.position = 'relative';
    const skillSelect = document.createElement('select');
    skillSelect.id = skillId;
    skillSelect.add(new Option('選択してください', ''));
    for (const name of allSkills) skillSelect.add(new Option(name, name));
    const group = document.createElement('optgroup');
    group.label = 'シリーズ・グループスキル';
    for (const [name, ranks] of Object.entries(sets).sort(([a], [b]) => a.localeCompare(b, 'ja'))) {
      if (ranks.length) group.append(new Option(
        `${name}（${ranks.map(r => `${r.level}: ${r.pieces}部位`).join(' / ')}）`, name));
    }
    skillSelect.append(group);
    skillLabel.append(`追加スキル${index - 1} `, skillSelect);
    const levelLabel = document.createElement('label');
    const levelInput = document.createElement('input');
    levelInput.id = levelId;
    levelInput.type = 'number';
    levelInput.min = '1';
    levelInput.max = '7';
    levelInput.value = '1';
    levelInput.required = true;
    const maxHintDyn = document.createElement('span');
    maxHintDyn.className = 'level-max-hint';
    levelLabel.append('最低Lv ', levelInput, maxHintDyn);
    skillSelect.addEventListener('change', () => {
      levelInput.max = caps[skillSelect.value] || 7;
      if (levelInput.valueAsNumber > Number(levelInput.max)) levelInput.value = levelInput.max;
      maxHintDyn.textContent = skillSelect.value ? ` 〜${levelInput.max}` : '';
    });
    if (window.mountSkillCombo) skillCombos[skillId] = window.mountSkillCombo(skillSelect);
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.textContent = '×';
    deleteBtn.title = 'このスキル条件を削除';
    deleteBtn.style.cssText = 'font-size:.85rem;padding:.18rem .45rem;border:1px solid #aab;border-radius:.3rem;background:white;cursor:pointer;color:#555;align-self:center';
    deleteBtn.addEventListener('click', () => {
      const deletedIdx = parseInt(skillSelect.id.replace('skill-', ''));
      skillLabel.remove(); levelLabel.remove(); deleteBtn.remove();
      // Shift remaining dynamic rows down by one
      for (let old = deletedIdx + 1; old <= skillCount; old++) {
        const neo = old - 1;
        const sel = byId(`skill-${old}`);
        const inp = byId(`level-${old}`);
        if (!sel) continue;
        for (const node of sel.parentElement.childNodes) {
          if (node.nodeType === 3) {
            node.textContent = node.textContent.replace(`追加スキル${old - 1} `, `追加スキル${neo - 1} `);
            break;
          }
        }
        sel.id = `skill-${neo}`;
        if (inp) inp.id = `level-${neo}`;
        if (skillCombos[`skill-${old}`]) {
          skillCombos[`skill-${neo}`] = skillCombos[`skill-${old}`];
          delete skillCombos[`skill-${old}`];
        }
      }
      skillCount--;
    });
    byId('add-skill-btn').before(skillLabel, levelLabel, deleteBtn);
  }

  function clearDynamicSkillRows() {
    for (let i = skillCount; i >= 4; i--) {
      const lbl1 = byId(`skill-${i}`)?.parentElement;
      const lbl2 = byId(`level-${i}`)?.parentElement;
      const btn = lbl2?.nextElementSibling;
      lbl1?.remove(); lbl2?.remove();
      if (btn?.tagName === 'BUTTON') btn.remove();
      delete skillCombos[`skill-${i}`];
    }
    skillCount = 3;
  }

  function applyCompactSkillsToFields(fields) {
    const skills = [];
    for (let i = 1; i <= skillCount; i++) {
      const v = byId(`skill-${i}`)?.value || '';
      if (v) skills.push({skill: v, level: byId(`level-${i}`)?.value || '1'});
    }
    for (let i = 1; i <= 3; i++) { fields[`skill-${i}`] = ''; fields[`level-${i}`] = '1'; }
    skills.forEach(({skill, level}, idx) => {
      fields[`skill-${idx + 1}`] = skill;
      fields[`level-${idx + 1}`] = level;
    });
    fields['skill-count'] = skills.length;
  }

  function reSearchFromBuild(saved) {
    const sc = saved.searchConditions;
    if (sc) {
      const setField = (id, value) => {
        const input = byId(id);
        if (!input) return;
        if (input.type === 'checkbox') input.checked = value === true;
        else if (input.tagName === 'SELECT' && ![...input.options].some(o => o.value === value)) input.selectedIndex = 0;
        else input.value = value ?? input.defaultValue;
      };
      for (const id of ['hr', 'kind', 'query', 'confirmed', 'show-all-weapons']) setField(id, sc[id]);
      byId('kind').dispatchEvent(new Event('change'));
      for (const id of ['build-weapon', 'armor-rank', 'charm', 'allow-missing', 'resistance-priority', 'hit-type',
        'motion-value', 'element-factor', 'sharpness', 'sharpness-hits', 'sharpness-rate', 'hit-critical', 'build-order',
        'fill-offense-slots', 'suggest-defense', 'suggest-utility', 'exact-offense', 'suggest-resist']) setField(id, sc[id]);
      byId('build-weapon').dispatchEvent(new Event('change'));
      const totalCount = Number(sc['skill-count']) || 3;
      const filledSkills = [];
      for (let i = 1; i <= totalCount; i++) {
        const v = sc[`skill-${i}`] || '';
        if (v) filledSkills.push({skill: v, level: sc[`level-${i}`] || '1'});
      }
      for (let i = 1; i <= 3; i++) {
        const e = filledSkills[i - 1];
        setField(`skill-${i}`, e?.skill || '');
        byId(`skill-${i}`)?.dispatchEvent(new Event('change'));
        skillCombos[`skill-${i}`]?.refresh();
        setField(`level-${i}`, e?.level || '1');
      }
      clearDynamicSkillRows();
      for (const {skill, level} of filledSkills.slice(3)) {
        skillCount++;
        addSkillRow(skillCount);
        const sel = byId(`skill-${skillCount}`);
        sel.value = skill;
        sel.dispatchEvent(new Event('change'));
        skillCombos[`skill-${skillCount}`]?.refresh();
        byId(`level-${skillCount}`).value = level;
      }
    } else {
      // Fallback for builds saved before searchConditions was added
      const topSkills = Object.entries(saved.skills || {})
        .filter(([, lv]) => lv > 0).sort(([, a], [, b]) => b - a).slice(0, 5);
      for (let i = 1; i <= skillCount; i++) {
        const sel = byId(`skill-${i}`);
        if (sel) { sel.value = ''; skillCombos[`skill-${i}`]?.refresh(); }
        const lv = byId(`level-${i}`);
        if (lv) lv.value = '1';
      }
      topSkills.forEach(([name, level], i) => {
        const index = i + 1;
        if (index > skillCount) { skillCount++; addSkillRow(skillCount); }
        const sel = byId(`skill-${index}`);
        if (sel) { sel.value = name; skillCombos[`skill-${index}`]?.refresh(); sel.dispatchEvent(new Event('change')); }
        const lv = byId(`level-${index}`);
        if (lv) lv.value = String(level);
      });
    }
    byId('build-results').replaceChildren();
    byId('build-status').textContent = `「${saved.name}」の検索条件を読み込みました。`;
    byId('build')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  byId('add-skill-btn')?.addEventListener('click', () => { skillCount++; addSkillRow(skillCount); });

  function makeCharmTable(charms, editable) {
    const wrap = document.createElement('div');
    wrap.className = 'scroll';
    const table = document.createElement('table');
    table.className = 'charm-list-table';
    const thead = table.createTHead();
    const hrow = thead.insertRow();
    const cols = editable
      ? ['名前', 'スキル1', 'Lv', 'スキル2', 'Lv', 'スキル3', 'Lv', 'スロット', '']
      : ['名前', 'スキル1', 'Lv', 'スキル2', 'Lv'];
    for (const col of cols) {
      const th = document.createElement('th');
      th.textContent = col;
      hrow.append(th);
    }
    const tbody = table.createTBody();
    for (const charm of charms) {
      const row = tbody.insertRow();
      row.insertCell().textContent = charm.name;
      if (editable) {
        for (let i = 0; i < 3; i++) {
          row.insertCell().textContent = charm.skills[i]?.[0] || '—';
          row.insertCell().textContent = charm.skills[i] ? `Lv${charm.skills[i][1]}` : '';
        }
        row.insertCell().textContent = (charm.slots || []).map(([k, s]) =>
          `${k === 'weapon' ? '武器' : '防具'}Lv${s}`).join(' ') || '—';
        const cell = row.insertCell();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '編集';
        btn.style.cssText = 'font-size:.75rem;padding:.12rem .45rem';
        btn.addEventListener('click', () => {
          const found = inventory.charms.find(c => c.id === charm.id);
          if (found) fillCharm(found);
          byId('charm-name').scrollIntoView({behavior: 'smooth', block: 'nearest'});
        });
        cell.append(btn);
      } else {
        for (let i = 0; i < 2; i++) {
          row.insertCell().textContent = charm.skills[i]?.[0] || '—';
          row.insertCell().textContent = charm.skills[i] ? `Lv${charm.skills[i][1]}` : '';
        }
      }
    }
    wrap.append(table);
    return wrap;
  }

  function showCharmList() {
    const container = byId('charm-list');
    if (!container) return;
    container.replaceChildren();
    const h3user = document.createElement('h3');
    h3user.textContent = `登録済みの護石（${inventory.charms.length}件）`;
    container.append(h3user);
    if (!inventory.charms.length) {
      const p = document.createElement('p');
      p.textContent = '護石が登録されていません。下のフォームから追加してください。';
      p.style.color = '#666';
      container.append(p);
    } else {
      container.append(makeCharmTable(inventory.charms, true));
    }
    const presets = window.wildsCharmPresets;
    if (presets?.length) {
      const userIds = new Set(inventory.charms.map(c => c.id));
      const available = presets.filter(c => !userIds.has(c.id));
      const h3pre = document.createElement('h3');
      h3pre.textContent = `生産できる護石（${available.length}件）`;
      h3pre.style.marginTop = '1.2rem';
      container.append(h3pre);
      const note = document.createElement('p');
      note.textContent = 'これらの護石はシミュレーターに自動登録済みです。検索時に護石として選択できます。';
      note.style.cssText = 'font-size:.85rem;color:#555;margin:.2rem 0 .5rem';
      container.append(note);
      container.append(makeCharmTable(available, false));
    }
  }

  function showCharms(selected = '') {
    const select = byId('charm');
    select.replaceChildren(new Option('護石なし', ''), new Option('全護石を比較', 'all'));
    const presets = window.wildsCharmPresets || [];
    if (inventory.charms.length) {
      const grp = document.createElement('optgroup');
      grp.label = '登録済みの護石';
      for (const charm of inventory.charms) grp.append(new Option(charm.name, charm.id));
      select.append(grp);
    }
    if (presets.length) {
      const userIds = new Set(inventory.charms.map(c => c.id));
      const avail = presets.filter(c => !userIds.has(c.id));
      if (avail.length) {
        const grp = document.createElement('optgroup');
        grp.label = '生産できる護石';
        for (const charm of avail) grp.append(new Option(charm.name, charm.id));
        select.append(grp);
      }
    }
    select.value = selected;
    const manager = byId('charm-manage');
    manager.replaceChildren(new Option('選択してください', ''));
    for (const charm of inventory.charms) {
      const skillSummary = charm.skills.map(([n, lv]) => `${n}Lv${lv}`).join(' / ');
      const label = skillSummary ? `${charm.name}  [${skillSummary}]` : charm.name;
      manager.add(new Option(label, charm.id));
    }
    manager.value = selected === 'all' ? '' : selected;
    showCharmList();
  }

  const readLevels = prefix => {
    const count = prefix ? 3 : skillCount;
    return Array.from({length: count}, (_, i) => i + 1).flatMap(index => {
      const el = byId(`${prefix}skill-${index}`);
      if (!el) return [];
      const name = el.value;
      const level = byId(`${prefix}level-${index}`).valueAsNumber;
      return name ? [[name, level]] : [];
    });
  };
  const validLevels = levels => new Set(levels.map(([name]) => name)).size === levels.length &&
    levels.every(([name, level]) => Number.isInteger(level) && level >= 1 && level <= (caps[name] || 7));

  let editingCharm = null;
  const slotInputs = [1, 2, 3].map(index => {
    const label = document.createElement('label');
    const select = document.createElement('select');
    select.add(new Option('なし', ''));
    for (const [kind, name] of [['weapon', '武器'], ['armor', '防具']]) {
      for (const size of [1, 2, 3]) select.add(new Option(`${name} Lv${size}`, `${kind}:${size}`));
    }
    label.append(`護石スロット${index}`, select);
    byId('charm-slots').append(label);
    return select;
  });

  function fillCharm(charm) {
    byId('charm-name').value = charm?.name || '';
    [1, 2, 3].forEach((index, i) => {
      const skillSel = byId(`charm-skill-${index}`);
      skillSel.value = charm?.skills[i]?.[0] || '';
      skillCombos[`charm-skill-${index}`]?.refresh();
      const levelInput = byId(`charm-level-${index}`);
      levelInput.max = caps[skillSel.value] || 7;
      levelInput.value = charm?.skills[i]?.[1] || 1;
    });
    slotInputs.forEach((select, i) => {
      select.value = charm?.slots?.[i]?.join(':') || '';
    });
    editingCharm = charm?.id || null;
    byId('charm-add').textContent = editingCharm ? '変更を保存' : '護石を登録';
    byId('charm-cancel').hidden = !editingCharm;
  }

  byId('charm-edit').addEventListener('click', () => {
    const charm = inventory.charms.find(item => item.id === byId('charm-manage').value);
    if (charm) fillCharm(charm);
    else byId('charm-status').textContent = '編集する護石を1個選択してください。';
  });
  byId('charm-cancel').addEventListener('click', () => fillCharm(null));
  byId('charm-add').addEventListener('click', () => {
    const name = byId('charm-name').value.trim();
    const skills = readLevels('charm-');
    const slots = slotInputs.filter(select => select.value).map(select => {
      const [kind, size] = select.value.split(':');
      return [kind, Number(size)];
    });
    if (!name || !skills.length || !validLevels(skills)) {
      byId('charm-status').textContent = '名前と重複しないスキル、Lv1〜7を入力してください。';
      return;
    }
    const id = editingCharm || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
    const charm = {id, name, skills, slots};
    if (editingCharm) inventory.charms = inventory.charms.map(item => item.id === id ? charm : item);
    else inventory.charms.push(charm);
    fillCharm(null);
    showCharms(id);
    saveInventory('charm-status');
  });
  byId('charm-remove').addEventListener('click', () => {
    const id = byId('charm-manage').value;
    if (!inventory.charms.some(item => item.id === id)) return;
    inventory.charms = inventory.charms.filter(charm => charm.id !== id);
    if (editingCharm === id) fillCharm(null);
    showCharms(byId('charm').value === id ? '' : byId('charm').value);
    saveInventory('charm-status');
  });
  showCharms('all');
  showSavedBuilds();

  window.wildsCharmOcr.mount({
    allSkills, validLevels,
    commit(drafts) {
      const previous = inventory.charms;
      const added = drafts.map(draft => ({...draft, id: crypto.randomUUID?.() ||
        `photo-${Date.now()}-${Math.random()}`}));
      inventory.charms = [...previous, ...added];
      if (!saveInventory('charm-scan-status')) {
        inventory.charms = previous;
        return false;
      }
      showCharms(added.at(-1).id);
      return true;
    },
  });

  const jewelSelect = byId('jewel');
  for (const jewel of jewels.toSorted((a, b) => a.name.localeCompare(b.name, 'ja'))) {
    jewelSelect.add(new Option(`${jewel.name}（${jewel.kind === 'weapon' ? '武器' : '防具'}）`, jewel.id));
  }
  function showJewelCount() {
    byId('jewel-count').value = inventory.jewels[jewelSelect.value] || 0;
  }

  function showJewelRoster() {
    const owned = jewels.filter(jewel => inventory.jewels[jewel.id] > 0)
      .sort((a, b) => a.name.localeCompare(b.name, 'ja'));
    byId('jewel-roster-summary').textContent = `所持数の一覧（${owned.length}種類）`;
    const list = byId('jewel-roster');
    const rosterStatus = byId('jewel-roster-status');
    list.replaceChildren();
    if (rosterStatus) rosterStatus.textContent = '';
    if (!owned.length) {
      const entry = document.createElement('li');
      entry.textContent = '所持数を登録した装飾品はありません。';
      list.append(entry);
    }
    for (const jewel of owned) {
      const entry = document.createElement('li');
      const count = inventory.jewels[jewel.id];
      entry.append(`${jewel.name} × ${count} `);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '削除';
      btn.style.cssText = 'font-size:.72rem;padding:.05rem .35rem;cursor:pointer;vertical-align:middle';
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const id = jewel.id;
        if (sync.active()) {
          if (rosterStatus) rosterStatus.textContent = '削除中…';
          localJewels[id] = 0;
          try {
            await waitSyncIdle();
            await sync.save({[id]: 0}, []);
            delete localJewels[id];
            if (rosterStatus) rosterStatus.textContent = `${jewel.name} を削除しました。`;
          } catch {
            delete localJewels[id];
            if (rosterStatus) rosterStatus.textContent = '削除できませんでした。再試行してください。';
            btn.disabled = false;
            return;
          }
        } else {
          delete inventory.jewels[id];
          delete localJewels[id];
          inventory = {...inventory, jewels: {...inventory.jewels}};
          try { localStorage.setItem(storageKey, JSON.stringify({...inventory})); } catch {}
          if (rosterStatus) rosterStatus.textContent = `${jewel.name} を削除しました。`;
        }
        showJewelCount();
        showJewelRoster();
      });
      entry.append(btn);
      list.append(entry);
    }
  }
  jewelSelect.addEventListener('change', showJewelCount);
  const showJewelPages = () => {
    showJewelRoster();
  };
  let localJewels = {...inventory.jewels};
  let localPages = [...(inventory.jewelPages || [])];
  const sync = window.wildsInventorySync.mount({
    getLocal: () => ({jewels: localJewels, pages: localPages}),
    apply(jewels, pages) {
      const merged = [...new Set([...(localPages || []), ...pages])];
      localPages = merged;
      localJewels = {...jewels, ...localJewels};
      inventory = {...inventory, jewels, jewelPages: merged};
      showJewelCount();
      showJewelPages();
    },
    getUserData: () => ({
      charms: inventory.charms,
      'saved-builds': savedBuildsData,
      presets,
      'artia-box': window.wildsArtiaBox?.getInventory() ?? null,
    }),
    applyUserData(data) {
      if (Array.isArray(data.charms)) {
        inventory.charms = data.charms;
        try { localStorage.setItem(storageKey, JSON.stringify({...inventory})); } catch {}
        showCharms(byId('charm')?.value || '');
        showCharmList();
      }
      if (Array.isArray(data['saved-builds'])) {
        savedBuildsData = data['saved-builds'];
        try { localStorage.setItem(savedBuildsKey, JSON.stringify(savedBuildsData)); } catch {}
        showSavedBuilds();
      }
      if (Array.isArray(data.presets)) {
        presets = data.presets;
        try { localStorage.setItem(presetKey, JSON.stringify(presets)); } catch {}
        showPresets();
      }
      if (data['artia-box'] && typeof data['artia-box'] === 'object') {
        window.wildsArtiaBox?.applyInventory(data['artia-box']);
      }
    },
  });
  _sync = sync;
  document.addEventListener('artia-inventory-change', e => {
    _sync?.saveUserData('artia-box', e.detail).catch(() => {});
  });
  const waitSyncIdle = (timeoutMs = 10000) => new Promise((resolve, reject) => {
    if (!sync.isBusy?.()) { resolve(); return; }
    const start = Date.now();
    const check = () => {
      if (!sync.isBusy?.()) { resolve(); return; }
      if (Date.now() - start > timeoutMs) { reject(new Error('sync timeout')); return; }
      setTimeout(check, 300);
    };
    setTimeout(check, 300);
  });
  showJewelPages();
  const jewelNameById = new Map(jewels.map(j => [String(j.id), j.name]));
  window.wildsJewelOcr.mount(jewels, () =>
    Object.keys(inventory.jewels ?? {}).map(id => jewelNameById.get(id)).filter(Boolean)
  );
  byId('jewel-bulk-save').addEventListener('click', async () => {
    const status = byId('jewel-bulk-status');
    const normalize = value => value.normalize('NFKC').replace(/【/g, '[').replace(/】/g, ']').replace(/\s/g, '');
    const byName = new Map(jewels.map(jewel => [normalize(jewel.name), jewel.id]));
    const rows = byId('jewel-bulk').value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!rows.length) {
      status.textContent = '装飾品名と所持数を入力してください。';
      return;
    }
    const counts = new Map();
    for (const row of rows) {
      const entry = row.normalize('NFKC').match(/^(.+?)\s+(\d+)$/);
      const id = entry && byName.get(normalize(entry[1]));
      const count = Number(entry?.[2]);
      if (id == null || count > 99 || counts.has(id)) {
        status.textContent = `装飾品名・所持数・重複を確認してください。 「${row}」`;
        return;
      }
      counts.set(id, count);
    }
    const previous = inventory;
    const updated = Object.fromEntries(counts);
    const pages = [];
    try {
      if (await sync.save(updated, pages)) {
        const jewelPages = new Set(localPages || inventory.jewelPages || []);
        for (const pageNumber of pages) jewelPages.add(pageNumber);
        localPages = [...jewelPages];
        inventory = {...inventory, jewelPages: localPages};
        showJewelPages();
        try { localStorage.setItem(storageKey, JSON.stringify({...inventory, jewels: localJewels, jewelPages: localPages})); } catch {}
        status.textContent = `${counts.size}種類の所持数を同期しました。`;
        return;
      }
    } catch {
      status.textContent = '同期できませんでした。入力内容を保持しています。もう一度お試しください。';
      return;
    }
    const jewelPages = new Set(inventory.jewelPages || []);
    for (const pageNumber of pages) jewelPages.add(pageNumber);
    inventory = {...inventory, jewels: {...inventory.jewels, ...updated}, jewelPages: [...jewelPages]};
    if (!saveInventory('jewel-bulk-status')) {
      inventory = previous;
      return;
    }
    showJewelCount();
    showJewelPages();
    localJewels = {...inventory.jewels};
    localPages = [...inventory.jewelPages];
    status.textContent = `${counts.size}種類の所持数を保存しました。`;
  });
  byId('jewel-save').addEventListener('click', async () => {
    const count = byId('jewel-count').valueAsNumber;
    if (!Number.isInteger(count) || count < 0 || count > 99) {
      byId('jewel-status').textContent = '所持数は0〜99の整数を入力してください。';
      return;
    }
    const id = jewelSelect.value;
    try {
      if (await sync.save({[id]: count}, [])) {
        byId('jewel-status').textContent = '所持数を同期しました。';
        return;
      }
    } catch {
      byId('jewel-status').textContent = '同期できませんでした。もう一度お試しください。';
      return;
    }
    const previous = inventory.jewels[id];
    inventory.jewels[id] = count;
    if (saveInventory('jewel-status')) {
      localJewels = {...inventory.jewels};
      showJewelRoster();
    }
    else if (previous === undefined) delete inventory.jewels[id];
    else inventory.jewels[id] = previous;
  });
  byId('jewel-data-reset')?.addEventListener('click', () => {
    const confirmDiv = byId('jewel-reset-confirm');
    if (confirmDiv) confirmDiv.hidden = false;
  });
  byId('jewel-reset-cancel')?.addEventListener('click', () => {
    const confirmDiv = byId('jewel-reset-confirm');
    if (confirmDiv) confirmDiv.hidden = true;
  });
  byId('jewel-reset-do')?.addEventListener('click', async () => {
    const confirmDiv = byId('jewel-reset-confirm');
    const statusEl = byId('jewel-reset-status');
    if (statusEl) statusEl.textContent = '削除中…';
    if (sync.active()) {
      try {
        await waitSyncIdle();
        await sync.resetJewels(localJewels);
        localJewels = {};
        try { localStorage.setItem(storageKey, JSON.stringify({...inventory})); } catch {}
        if (confirmDiv) confirmDiv.hidden = true;
        byId('jewel-bulk-status').textContent = 'クラウドとローカルの装飾品データを全削除しました。全ページを再スキャンして保存してください。';
      } catch {
        if (statusEl) statusEl.textContent = '削除に失敗しました。同期が完了してから再度お試しください。';
      }
    } else {
      localJewels = {};
      localPages = [];
      inventory = {...inventory, jewels: {}, jewelPages: []};
      try { localStorage.setItem(storageKey, JSON.stringify({...inventory})); } catch {}
      showJewelCount();
      showJewelPages();
      if (confirmDiv) confirmDiv.hidden = true;
      byId('jewel-bulk-status').textContent = 'ローカルの装飾品データを全削除しました。全ページを再スキャンして保存してください。';
    }
  });
  showJewelCount();

  const partNames = ['頭', '胴', '腕', '腰', '脚'];
  const locks = parts.map((part, index) => {
    const label = document.createElement('label');
    const select = document.createElement('select');
    label.append(partNames[index], select);
    byId('armor-locks').append(label);
    return [part, select];
  });
  function armorPool() {
    const range = byId('armor-rank').value;
    if (range === 'hr') {
      const hr = byId('hr').valueAsNumber;
      return Number.isInteger(hr) && hr >= 1 && hr <= 999 ?
        armor.filter(piece => window.wildsUnlocks.available('armor', piece, hr, byId('verified-gear-only').checked)) : [];
    }
    return armor.filter(piece => range === 'all' || piece.rank === 'low');
  }
  function weaponAvailableForBuild(weapon) {
    return byId('armor-rank').value !== 'hr' || window.wildsUnlocks.available(
      'weapon', weapon, byId('hr').valueAsNumber, byId('verified-gear-only').checked,
    );
  }
  function showLocks() {
    const pool = armorPool();
    for (const [part, select] of locks) {
      const old = select.value;
      select.replaceChildren(new Option('指定なし', ''));
      const pieces = pool.filter(piece => piece.kind === part).sort((a, b) => a.name.localeCompare(b.name, 'ja'));
      for (const piece of pieces) select.add(new Option(piece.name, piece.id));
      if (pieces.some(piece => String(piece.id) === old)) select.value = old;
    }
  }
  byId('armor-rank').addEventListener('change', showLocks);
  byId('verified-gear-only').addEventListener('change', showLocks);
  for (const event of ['wilds-weapon-choices-change', 'wilds-unlocks-change']) {
    document.addEventListener(event, () => {
      if (byId('armor-rank').value === 'hr') showLocks();
    });
  }
  showLocks();

  const presetKey = 'wilds-simulator-presets-v1';
  const presetFields = ['hr', 'kind', 'query', 'confirmed', 'show-all-weapons', 'verified-gear-only', 'build-weapon', 'armor-rank',
    'skill-1', 'level-1', 'skill-2', 'level-2', 'skill-3', 'level-3', 'charm', 'allow-missing', 'resistance-priority', 'hit-type',
    'motion-value', 'element-factor', 'sharpness', 'sharpness-hits', 'sharpness-rate', 'hit-critical', 'build-order',
    'fill-offense-slots', 'suggest-defense', 'suggest-utility', 'exact-offense', 'limit-break', 'suggest-resist'];
  function captureSearchConditions() {
    const fields = Object.fromEntries(presetFields.map(id => {
      const input = byId(id);
      return [id, input?.type === 'checkbox' ? input.checked : (input?.value ?? '')];
    }));
    applyCompactSkillsToFields(fields);
    return fields;
  }

  const presetStatus = byId('preset-status');
  const presetList = byId('preset-list');
  let presets = [];
  try {
    const stored = JSON.parse(localStorage.getItem(presetKey) || '[]');
    if (Array.isArray(stored)) presets = stored;
  } catch {
    presetStatus.textContent = '保存済みの条件を読み込めませんでした。';
  }

  function showPresets(selected = '') {
    presetList.replaceChildren(new Option('選択してください', ''));
    for (const preset of presets) presetList.add(new Option(preset.name, preset.id));
    presetList.value = selected;
  }
  showPresets();

  function storePresets(next, selected, message) {
    try {
      localStorage.setItem(presetKey, JSON.stringify(next));
      presets = next;
      showPresets(selected);
      presetStatus.textContent = message;
      _sync?.saveUserData('presets', next).catch(() => {});
    } catch {
      presetStatus.textContent = '検索条件を保存できませんでした。';
    }
  }

  function savePreset(overwrite) {
    const current = presets.find(preset => preset.id === presetList.value);
    const name = byId('preset-name').value.trim() || (overwrite ? current?.name : '');
    if (!name || (overwrite && !current)) {
      presetStatus.textContent = '保存名を入力し、上書きする場合は保存済みの条件を選択してください。';
      return;
    }
    const fields = Object.fromEntries(presetFields.map(id => {
      const input = byId(id);
      return [id, input.type === 'checkbox' ? input.checked : input.value];
    }));
    applyCompactSkillsToFields(fields);
    const id = overwrite ? current.id : (crypto.randomUUID?.() || String(Date.now()));
    const preset = {id, name, fields, opponents: [...matchups.chosen], opponentParts: Object.fromEntries(matchups.selectedParts), wounded: [...matchups.wounded], locks: Object.fromEntries(locks.map(([part, input]) => [part, input.value]))};
    const next = overwrite ? presets.map(item => item.id === id ? preset : item) : [...presets, preset];
    storePresets(next, id, `「${name}」を保存しました。`);
  }

  byId('preset-add').addEventListener('click', () => savePreset(false));
  byId('preset-update').addEventListener('click', () => savePreset(true));
  byId('preset-delete').addEventListener('click', () => {
    const current = presets.find(preset => preset.id === presetList.value);
    if (!current || !window.confirm(`「${current.name}」を削除しますか？`)) return;
    storePresets(presets.filter(preset => preset.id !== current.id), '', '検索条件を削除しました。');
  });
  byId('preset-load').addEventListener('click', () => {
    const preset = presets.find(item => item.id === presetList.value);
    if (!preset) {
      presetStatus.textContent = '呼び出す条件を選んでください。';
      return;
    }
    const missing = [];
    const set = id => {
      const value = preset.fields[id];
      const input = byId(id);
      if (input.type === 'checkbox') input.checked = value === true || (value === undefined && input.defaultChecked);
      else if (input.tagName === 'SELECT' && ![...input.options].some(option => option.value === value)) {
        input.selectedIndex = 0;
        if (value) missing.push(input.labels?.[0]?.textContent.trim() || id);
      } else input.value = value ?? input.defaultValue;
    };
    for (const id of ['hr', 'kind', 'query', 'confirmed', 'show-all-weapons']) set(id);
    byId('kind').dispatchEvent(new Event('change'));
    for (const id of ['build-weapon', 'armor-rank', 'charm', 'allow-missing', 'resistance-priority', 'hit-type',
    'motion-value', 'element-factor', 'sharpness', 'sharpness-hits', 'sharpness-rate', 'hit-critical', 'build-order',
    'fill-offense-slots', 'suggest-defense', 'suggest-utility', 'exact-offense', 'limit-break', 'suggest-resist']) set(id);
    matchups.setOpponents(preset.opponents || [], preset.opponentParts, preset.wounded);
    byId('build-weapon').dispatchEvent(new Event('change'));
    showLocks();
    for (const [part, select] of locks) {
      const value = preset.locks[part];
      select.value = [...select.options].some(option => option.value === value) ? value : '';
      if (value && !select.value) missing.push(select.labels[0].textContent.trim());
    }
    const totalCount = Number(preset.fields['skill-count']) || 3;
    const presetSkills = [];
    for (let i = 1; i <= totalCount; i++) {
      const v = preset.fields[`skill-${i}`] || '';
      if (v) presetSkills.push({skill: v, level: preset.fields[`level-${i}`] || '1'});
    }
    for (let i = 1; i <= 3; i++) {
      const e = presetSkills[i - 1];
      const sel = byId(`skill-${i}`);
      const inp = byId(`level-${i}`);
      if (sel) {
        const v = e?.skill || '';
        const found = v && [...sel.options].some(o => o.value === v);
        sel.value = found ? v : '';
        if (v && !found) missing.push(v);
        sel.dispatchEvent(new Event('change'));
        skillCombos[`skill-${i}`]?.refresh();
      }
      if (inp) inp.value = e?.level || '1';
    }
    clearDynamicSkillRows();
    for (const {skill, level} of presetSkills.slice(3)) {
      skillCount++;
      addSkillRow(skillCount);
      const sel = byId(`skill-${skillCount}`);
      const found = [...sel.options].some(o => o.value === skill);
      sel.value = found ? skill : '';
      if (!found) missing.push(skill);
      sel.dispatchEvent(new Event('change'));
      skillCombos[`skill-${skillCount}`]?.refresh();
      byId(`level-${skillCount}`).value = level;
    }
    byId('preset-name').value = preset.name;
    byId('build-results').replaceChildren();
    visibleComparisons = visibleComparisons.filter(([panel]) => panel.isConnected);
    visibleHitPreviews = [];
    byId('build-status').textContent = '';
    presetStatus.textContent = `「${preset.name}」を呼び出しました。${missing.length ?
      ` 現在の候補にない項目を解除しました（${missing.join('、')}）。` : ''}`;
  });

  function line(parent, tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
  }

  const baselineKey = 'wilds-simulator-baseline-v1';
  let baseline = null;
  let visibleComparisons = [];
  let visibleHitPreviews = [];
  try {
    baseline = JSON.parse(localStorage.getItem(baselineKey) || 'null');
  } catch {
    byId('baseline-status').textContent = '比較基準を読み込めませんでした。';
  }

  function describeBuild(weapon, build, counts) {
    const {charm, pieces} = build;
    const totals = new Map();
    const equipment = [weapon, ...pieces, ...(charm ? [charm] : []), ...build.decorations.map(item => item.jewel)];
    for (const item of equipment) {
      for (const [name, level] of item.skills) {
        const total = (totals.get(name) || 0) + level;
        totals.set(name, Math.min(total, caps[name] || total));
      }
    }
    for (const [name, ranks] of Object.entries(sets)) {
      const count = pieces.filter(piece => piece.groups.includes(name)).length;
      const rank = ranks.findLast(item => item.pieces <= count);
      if (rank) totals.set(name, rank.level);
    }
    const upgradeBonus = {5:38, 6:30, 7:20, 8:18};
    return {
      weapon: {id: weapon.id, name: weapon.name},
      charm: charm ? {id: charm.id, name: charm.name, skills: charm.skills, slots: charm.slots || []} : null,
      parts: pieces.map(({id, name}) => ({id, name})),
      defense: build.defense,
      maxDefense: pieces.reduce((sum, p) => sum + p.defense + (upgradeBonus[p.rarity] || 0), 0),
      skills: Object.fromEntries(totals),
      jewels: Object.fromEntries(counts),
    };
  }

  function changes(before, after) {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(key => {
      const from = before[key] || 0;
      const to = after[key] || 0;
      return from === to ? [] : [{key, from, to}];
    });
  }

  function showDifference(panel, candidate, estimate = null) {
    panel.replaceChildren();
    if (!baseline) return;
    line(panel, 'h4', '比較基準からの変更');
    const gear = [];
    if (baseline.weapon.id !== candidate.weapon.id) {
      gear.push(`武器 ${baseline.weapon.name} → ${candidate.weapon.name}`);
    }
    for (const [index, piece] of candidate.parts.entries()) {
      const current = baseline.parts[index];
      if (current.id !== piece.id) gear.push(`${partNames[index]} ${current.name} → ${piece.name}`);
    }
    if (JSON.stringify(baseline.charm) !== JSON.stringify(candidate.charm)) {
      gear.push(`護石 ${baseline.charm?.name || 'なし'} → ${candidate.charm?.name || 'なし'}`);
    }
    const defense = candidate.defense - baseline.defense;
    const maxDefenseDiff = (candidate.maxDefense ?? 0) - (baseline.maxDefense ?? 0);
    const skillChanges = changes(baseline.skills, candidate.skills)
      .map(({key, from, to}) => `${key} Lv${from} → Lv${to}`);
    const jewelChanges = changes(baseline.jewels, candidate.jewels).map(({key, from, to}) =>
      `${jewels.find(jewel => String(jewel.id) === key)?.name || key} ×${from} → ×${to}`);
    if (estimate) {
      const before = estimate(baseline);
      const after = estimate(candidate);
      if (Number.isFinite(before) && Number.isFinite(after)) {
        const delta = after - before;
        line(panel, 'p', `1ヒットの物理＋属性目安 ${before.toFixed(1)} → ${after.toFixed(1)}（${delta > 0 ? '+' : ''}${delta.toFixed(1)}）`);
      }
    }
    line(panel, 'p', `装備 ${gear.join(' ／ ') || '同じ'}`);
    const defLine = `基礎防御力 ${baseline.defense} → ${candidate.defense}（${defense > 0 ? '+' : ''}${defense}）`;
    const maxLine = (baseline.maxDefense && candidate.maxDefense)
      ? `　強化後最大 ${baseline.maxDefense} → ${candidate.maxDefense}（${maxDefenseDiff > 0 ? '+' : ''}${maxDefenseDiff}、推定）`
      : '';
    line(panel, 'p', defLine + maxLine);
    line(panel, 'p', `スキル ${skillChanges.join(' ／ ') || '増減なし'}`);
    line(panel, 'p', `装飾品 ${jewelChanges.join(' ／ ') || '増減なし'}`);
  }

  function refreshBaseline() {
    byId('baseline-panel').hidden = !baseline;
    byId('baseline-name').textContent = baseline ?
      `比較基準 · ${baseline.weapon.name} ／ ${baseline.charm?.name || '護石なし'} ／ 基礎防御力 ${baseline.defense}${baseline.maxDefense ? `（強化後最大 ${baseline.maxDefense}）` : ''}` : '';
    visibleComparisons = visibleComparisons.filter(([panel]) => panel.isConnected);
    for (const comparison of visibleComparisons) showDifference(...comparison);
  }

  function setBaseline(candidate) {
    try {
      if (candidate) localStorage.setItem(baselineKey, JSON.stringify(candidate));
      else localStorage.removeItem(baselineKey);
      baseline = candidate;
      byId('baseline-status').textContent = candidate ? '比較基準を保存しました。' : '比較基準を解除しました。';
      refreshBaseline();
    } catch {
      byId('baseline-status').textContent = '比較基準を更新できませんでした。';
    }
  }

  function showSharpnessPreview() {
    const weapon = weapons.find(item => String(item.id) === byId('build-weapon').value);
    const element = byId('selected-weapon-element');
    element.hidden = !weapon;
    element.textContent = weapon ? `属性・状態異常 ${formatWeaponElements(weapon)}` : '';
    const container = byId('weapon-sharpness-preview');
    const chart = byId('weapon-sharpness-chart');
    container.hidden = !weapon?.sharpness;
    chart.replaceChildren();
    if (container.hidden) return;
    const level = Number(byId('preview-handicraft').value) || window.wildsSharpness.innate(weapon);
    window.wildsSharpness.render(chart, weapon, level);
  }

  byId('build-weapon').addEventListener('change', showSharpnessPreview);
  byId('preview-handicraft').addEventListener('change', showSharpnessPreview);

  function showBuildHits(panel, weapon, skills) {
    panel.replaceChildren();
    if (byId('build-weapon').value !== String(weapon.id)) return;
    const hits = matchups.candidateHits(weapon, skills);
    if (!hits.length) return;
    line(panel, 'h4', 'スキル反映後の1ヒット目安');
    const active = ['攻撃', '見切り', '超会心', '弱点特効', '業物', '達人芸', '匠', '剛刃研磨'].filter(name => skills[name])
      .map(name => `${name} Lv${skills[name]}`);
    if (active.length) line(panel, 'p', `試算対象 ${active.join('・')}`);
    const format = ({base, adjusted}) => {
      const delta = Math.round((adjusted - base) * 10) / 10;
      return `${base.toFixed(1)} → ${adjusted.toFixed(1)}（${delta > 0 ? '+' : ''}${delta.toFixed(1)}）`;
    };
    for (const hit of hits) {
      line(panel, 'p', `${hit.label} ／ 物理 ${format(hit)}${skills['弱点特効'] ?
        ` ／ 弱点特効 会心率+${hit.weaknessAffinity}%` : ''}`);
      if (hit.sharpRaw !== hit.baseSharpRaw) {
        line(panel, 'p', `平均斬れ味・物理倍率 ×${hit.baseSharpRaw.toFixed(3)} → ×${hit.sharpRaw.toFixed(3)}`);
      }
      for (const element of hit.elements) {
        line(panel, 'p', `${element.name}属性 ${format(element)}${element.level ?
          ` ／ ${element.skill} Lv${element.level}` : ''}`);
      }
    }
  }

  // compare セクションの対戦相手セレクタを初期化
  const compareOpponentSelect = byId('compare-opponent-select');
  if (compareOpponentSelect) {
    compareOpponentSelect.add(new Option('モンスターを選択', ''));
    for (const m of (window.wildsMonsters || []).toSorted((a, b) => a.name.localeCompare(b.name, 'ja'))) {
      compareOpponentSelect.add(new Option(m.name, String(m.id)));
    }
    byId('compare-opponent-add')?.addEventListener('click', () => {
      const id = Number(compareOpponentSelect.value);
      if (!id || matchups.chosen.has(id) || matchups.chosen.size >= 3) return;
      matchups.setOpponents(
        [...matchups.chosen, id],
        Object.fromEntries(matchups.selectedParts),
        [...matchups.wounded],
      );
      matchups.showWeaponMatchups(weapons.find(w => String(w.id) === byId('build-weapon').value));
      compareOpponentSelect.value = '';
    });
  }

  function updateCompareOpponentInfo() {
    const list = byId('compare-opponent-list');
    if (!list) return;
    list.replaceChildren();
    for (const id of matchups.chosen) {
      const name = window.wildsMonsters?.find(m => m.id === id)?.name || String(id);
      const chip = document.createElement('span');
      chip.style.cssText = 'display:inline-flex;align-items:center;gap:.25rem;padding:.2rem .5rem;background:var(--surface,#e8ede8);border:1px solid var(--border,#ccc);border-radius:1rem;font-size:.85rem';
      const label = document.createElement('span');
      label.textContent = name;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '×';
      btn.style.cssText = 'border:none;background:none;cursor:pointer;padding:0 .1rem;font-size:.9rem;line-height:1;color:#666';
      btn.setAttribute('aria-label', `${name}を外す`);
      btn.addEventListener('click', () => {
        const remaining = [...matchups.chosen].filter(x => x !== id);
        matchups.setOpponents(
          remaining,
          Object.fromEntries(matchups.selectedParts),
          [...matchups.wounded].filter(x => x !== id),
        );
        matchups.showWeaponMatchups(weapons.find(w => String(w.id) === byId('build-weapon').value));
      });
      chip.append(label, btn);
      list.append(chip);
    }
    if (!matchups.chosen.size) {
      const empty = document.createElement('span');
      empty.style.cssText = 'font-size:.85rem;color:#888';
      empty.textContent = '未設定';
      list.append(empty);
    }
  }

  function updateBuildOrderOptions() {
    const select = byId('build-order');
    if (!select) return;
    const prev = select.value;
    const n = matchups.chosen.size;
    const opts = [
      new Option(n ? '火力優先（自動）' : '汎用（スロット・スキル重視）', ''),
      new Option('防御力を優先する', 'defense'),
    ];
    if (n === 1) opts.push(new Option('火力優先', 'offense-average'));
    if (n >= 2) opts.push(
      new Option('火力優先（相手全体の平均）', 'offense-average'),
      new Option('火力優先（最も伸びにくい相手）', 'offense-min'),
    );
    select.replaceChildren(...opts);
    select.value = opts.some(o => o.value === prev) ? prev : '';
  }

  document.addEventListener('wilds-matchup-change', () => {
    for (const [panel, weapon, skills] of visibleHitPreviews) showBuildHits(panel, weapon, skills);
    updateCompareOpponentInfo();
    updateBuildOrderOptions();
  });
  updateCompareOpponentInfo();
  updateBuildOrderOptions();

  byId('baseline-clear').addEventListener('click', () => setBaseline(null));
  refreshBaseline();

  const GENERIC_OFFENSE_SKILLS = new Set([
    '攻撃', '見切り', '超会心', '業物', '達人芸', '匠', '剛刃研磨',
    '弱点特効', '渾身', '連撃', '逆恨み', '逆襲', '挑戦者', '急襲',
  ]);
  const STATUS_OFFENSE = {poison: '攻勢', paralysis: '攻勢'};
  const ELEM_MAP = {fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍'};
  function weaponOffenseSet(w) {
    return new Set([
      ...GENERIC_OFFENSE_SKILLS,
      ...(weaponKindOffense[w.kind] || []),
      ...(w.elements || []).map(({element}) => ELEM_MAP[element]).filter(Boolean).map(e => `${e}属性攻撃強化`),
      ...(w.statuses || []).map(s => STATUS_OFFENSE[s]).filter(Boolean),
    ]);
  }

  // Weapon kinds where guard/reload skills rank up to 汎用防御 (cat 2)
  const GUARD_WEAPONS = new Set(['lance', 'gunlance', 'sword-shield', 'charge-blade']);
  const RANGED_WEAPONS = new Set(['bow', 'light-bowgun', 'heavy-bowgun']);
  const GUARD_SKILLS = new Set(['ガード性能', 'ガード強化']);
  const RANGED_SKILLS = new Set(['回避装填']);

  function suggestByCategory(weapon, build, categories, ownedCount = () => 99) {
    if (!categories.length) return [];
    const cats = window.wildsSkillCategories || {};
    const catSet = new Set(categories);
    const offenseSet = weaponOffenseSet(weapon);
    // Cat-5 guard/reload skills rank up to 2 for matching weapon kinds
    function effectiveCat(skill) {
      const base = cats[skill] ?? 999;
      if (base === 5 && GUARD_SKILLS.has(skill) && GUARD_WEAPONS.has(weapon.kind)) return 2;
      if (base === 5 && RANGED_SKILLS.has(skill) && RANGED_WEAPONS.has(weapon.kind)) return 2;
      return base;
    }
    const remaining = [...build.slotPool];
    for (const {kind, size} of build.decorations) {
      const idx = remaining.findIndex(([k, s]) => k === kind && s === size);
      if (idx >= 0) remaining.splice(idx, 1);
    }
    if (!remaining.length) return [];
    const skillLvs = new Map();
    const baseItems = [weapon, ...build.pieces, ...(build.charm ? [build.charm] : []), ...build.decorations.map(d => d.jewel)];
    for (const item of baseItems) {
      for (const [name, level] of (item.skills || [])) {
        const cap = caps[name] || 7;
        skillLvs.set(name, Math.min((skillLvs.get(name) || 0) + level, cap));
      }
    }
    const hasRoom = j => j.skills.some(([name]) => (skillLvs.get(name) || 0) < (caps[name] || 7));
    // Offense jewels included when defense fill (cat 2) is enabled — always highest priority
    const isWeaponOffense = j => catSet.has(2) && j.skills.every(([n]) => offenseSet.has(n)) && j.skills.some(([n]) => offenseSet.has(n));
    const pool = jewels
      .filter(j => ownedCount(j) > 0 && (
        isWeaponOffense(j) || j.skills.some(([name]) => catSet.has(effectiveCat(name)))
      ))
      .sort((a, b) => {
        // Priority 0=weapon-offense, then effectiveCat (2→3→4→5), then level desc
        const pa = isWeaponOffense(a) ? 0 : Math.min(...a.skills.map(([n]) => effectiveCat(n)));
        const pb = isWeaponOffense(b) ? 0 : Math.min(...b.skills.map(([n]) => effectiveCat(n)));
        if (pa !== pb) return pa - pb;
        return Math.max(...b.skills.map(([, l]) => l)) - Math.max(...a.skills.map(([, l]) => l));
      });
    const suggestions = [];
    const used = new Map();
    for (const [kind, size] of [...remaining].sort(([, a], [, b]) => b - a)) {
      const fits = pool.filter(j => j.kind === kind && j.slot <= size &&
        (used.get(j.id) || 0) < ownedCount(j) && hasRoom(j));
      if (!fits.length) continue;
      const best = fits[0];
      used.set(best.id, (used.get(best.id) || 0) + 1);
      suggestions.push({jewel: best, kind, size});
      for (const [name, level] of best.skills) {
        const cap = caps[name] || 7;
        skillLvs.set(name, Math.min((skillLvs.get(name) || 0) + level, cap));
      }
    }
    return suggestions;
  }

  {
    const main = byId('resist-nonneg');
    const build = byId('resist-nonneg-build');
    if (main && build) {
      main.addEventListener('change', () => { build.checked = main.checked; });
      build.addEventListener('change', () => { main.checked = build.checked; });
    }
  }

  byId('build-form').addEventListener('submit', event => {
    event.preventDefault();
    const weapon = weapons.find(item => String(item.id) === byId('build-weapon').value);
    const requested = readLevels('');
    const output = byId('build-results');
    const status = byId('build-status');
    output.replaceChildren();
    visibleComparisons = visibleComparisons.filter(([panel]) => panel.isConnected);
    visibleHitPreviews = [];
    matchups.showWeaponMatchups(weapon);
    if (!weapon) {
      status.textContent = '「使用する武器」を選んでください（必須）。武器名を入力してリストから選択してください。';
      return;
    }
    if (!validLevels(requested)) {
      status.textContent = 'スキルの指定に問題があります。重複しているスキルやLvの上限を確認してください。';
      return;
    }
    if (!weaponAvailableForBuild(weapon)) {
      const unlock = window.wildsUnlocks.get('weapon', weapon, byId('hr').valueAsNumber);
      status.textContent = `${weapon.name} · ${unlock.label}`;
      return;
    }

    const targets = requested.map(([name, level]) => ({
      name, level, pieces: sets[name]?.find(rank => rank.level === level)?.pieces,
    }));
    if (targets.some(({name, level, pieces}) => level > (caps[name] || 7) || (sets[name] && !pieces))) {
      status.textContent = '指定したスキルのレベルを確認してください。';
      return;
    }

    const order = byId('build-order').value;
    const wantsOffense = order.startsWith('offense-');
    const exact = byId('exact-offense').checked;
    if (exact && !wantsOffense) {
      status.textContent = '最適解の検証を使うには、構成の優先順位で火力優先を選んでください。';
      return;
    }
    const referenceHits = wantsOffense ? matchups.candidateHits(weapon, {}) : [];
    if (wantsOffense && (!matchups.chosen.size || referenceHits.length !== matchups.chosen.size ||
        referenceHits.some(hit => hit.totalBase <= 0))) {
      status.textContent = '火力優先には、各相手で有効な肉質データと、0より大きな合計試算値が必要です。';
      return;
    }

    status.textContent = '検索中…';
    requestAnimationFrame(() => setTimeout(() => {
    const selectedCharm = byId('charm').value;
    const compare = selectedCharm === 'all';
    const charms = compare ? [null, ...allCharms()] :
      [allCharms().find(item => item.id === selectedCharm) || null];
    const allowMissing = byId('allow-missing').checked;
    const owned = jewel => inventory.jewels[jewel.id] || 0;
    const stock = jewels.map(jewel => ({...jewel, count: owned(jewel)}));
    const fillOffense = byId('fill-offense-slots').checked;
    const offense = wantsOffense ? skills => {
      const gains = matchups.candidateHits(weapon, skills).map(hit => hit.totalAdjusted / hit.totalBase - 1);
      return order === 'offense-min' ? Math.min(...gains) :
        gains.reduce((sum, gain) => sum + gain, 0) / gains.length;
    } : fillOffense ? skills => {
      const hits = matchups.candidateHits(weapon, skills, matchups.chosen, !matchups.chosen.size);
      return hits.reduce((total, hit) => total + hit.totalAdjusted, 0) / (hits.length || 1);
    } : null;
    let buildArmor = armorPool();
    if (byId('limit-break')?.checked) {
      buildArmor = buildArmor.map(piece => {
        const tokens = piece.rarity === 5 ? 3 : piece.rarity === 6 ? 2 : 0;
        if (!tokens) return piece;
        const slots = [...(piece.slots || [])].sort((a, b) => b - a);
        for (let i = 0, rem = tokens; rem > 0; ) {
          if (i < slots.length) { if (slots[i] < 3) { slots[i]++; rem--; } i++; }
          else { slots.push(1); i++; rem--; }
        }
        return {...piece, slots: slots.sort((a, b) => b - a)};
      });
    }
    const resistNonNeg = byId('resist-nonneg')?.checked;
    let resistFilterMode = '';
    if (resistNonNeg) {
      const strict = buildArmor.filter(p => Object.values(p.resists || {}).every(v => v >= 0));
      const lenient = buildArmor.filter(p => Object.values(p.resists || {}).every(v => v >= -3));
      if (new Set(strict.map(p => p.kind)).size >= 5) { buildArmor = strict; resistFilterMode = 'strict'; }
      else if (new Set(lenient.map(p => p.kind)).size >= 5) { buildArmor = lenient; resistFilterMode = 'lenient'; }
      else resistFilterMode = 'none';
    }
    const input = {
      weapon, armor: buildArmor, targets, priority: order ? '' : byId('resistance-priority').value,
      offense, defenseFirst: order === 'defense',
      fillOffense, rankOffense: wantsOffense, extraJewels: stock.filter(jewel => jewel.count),
      fixed: Object.fromEntries(locks.map(([part, select]) => [part, Number(select.value)])),
    };
    const ownedStock = stock.filter(jewel => jewel.count);
    const unlimitedStock = stock.toSorted((a, b) => b.count - a.count)
      .map(jewel => ({...jewel, count: 99}));
    let limited = false;
    const exactBudget = exact ? {left: 500000} : null;
    const builds = charms.flatMap(charm => {
      let result;
      if (exact) {
        const stock = allowMissing ? unlimitedStock : ownedStock;
        result = exactBudget.left > 0 ?
          findBuilds({...input, charm, jewels: stock, exactBudget}) : {results: [], limited: true};
        if (result.limited) {
          const fallback = findBuilds({...input, charm, jewels: stock, fillOffense: true});
          result.results = [...result.results, ...fallback.results]
            .sort((a, b) => b.offenseScore - a.offenseScore)
            .filter((build, i, all) => all.findIndex(other => other.pieces.every(
              (piece, part) => piece.id === build.pieces[part].id) &&
              other.decorations.map(({jewel}) => jewel.id).sort().join(',') ===
                build.decorations.map(({jewel}) => jewel.id).sort().join(',')) === i);
        }
      } else {
        const available = findBuilds({...input, charm, jewels: ownedStock});
        result = available.results.length || !allowMissing ? available :
          findBuilds({...input, charm, jewels: unlimitedStock});
        limited ||= available.limited;
      }
      limited ||= result.limited;
      return result.results.slice(0, compare ? 1 : 8).map(build => ({...build, charm}));
    });
    if (wantsOffense) builds.sort((a, b) => b.offenseScore - a.offenseScore);
    if (order === 'defense') builds.sort((a, b) => b.defense - a.defense);
    status.textContent = builds.length ? `${builds.length}件 · ${weapon.name}` :
      '検索範囲内で条件を満たす構成が見つかりませんでした。';
    if (compare) status.textContent += `（護石なしを含む ${charms.length} 通りを検索）`;
    if (exact) {
      status.textContent += limited ? ' 探索上限に達したため暫定結果です。最適性は未確認です。' :
        builds.length ? ' 探索完了。現在の試算条件で最適解を確認しました。' :
          ' 探索完了。この条件を満たす構成はありません。';
      status.textContent += `（探索 ${Math.min(500000, 500000 - exactBudget.left).toLocaleString('ja-JP')} ステップ）`;
    } else if (limited) status.textContent += ' 候補数上限を適用した結果です。';
    if (resistNonNeg) {
      if (resistFilterMode === 'strict') status.textContent += ' マイナス耐性なしの防具で絞り込み。';
      else if (resistFilterMode === 'lenient') status.textContent += ' マイナス耐性を-3以内の防具で絞り込み（候補不足のため緩和）。';
      else status.textContent += ' マイナス耐性を避ける条件に合う5部位がそろわないため制約なし。';
    }

    // Group builds by armor piece IDs - fold decoration variants under the same armor set
    const buildGroups = [];
    {
      const seen = new Map();
      for (const build of builds) {
        const key = build.pieces.map(p => p.id).join(',');
        if (seen.has(key)) {
          seen.get(key).alts.push(build);
        } else {
          const group = {main: build, alts: []};
          seen.set(key, group);
          buildGroups.push(group);
        }
      }
    }
    if (builds.length !== buildGroups.length) {
      status.textContent += ` （防具パターン ${buildGroups.length}種・装飾品パターン込み ${builds.length}件）`;
    }

    for (const [groupIdx, {main: build, alts}] of buildGroups.entries()) {
      const {charm} = build;
      const article = document.createElement('article');
      line(article, 'h3', `候補 ${groupIdx + 1}`);

      // Fill logic first so metrics can reflect before→after deltas
      // suggest-defense → cat2(汎用防御)+cat3(耐性系), suggest-utility → cat4(採取), suggest-resist → cat5(状況依存防御)
      const extraCategories = [
        ...(byId('suggest-defense').checked ? [2, 3] : []),
        ...(byId('suggest-utility').checked ? [4] : []),
        ...(byId('suggest-resist').checked ? [5] : []),
      ];
      const fillDecos = suggestByCategory(weapon, build, extraCategories, owned);
      const displayBuild = fillDecos.length
        ? {...build, decorations: [...build.decorations, ...fillDecos]}
        : build;

      // Compute effective stats (base values + skill bonuses) for before/after fill comparison
      // Max defense gain per piece: base + (normalMax - 1) * 2 — formula: defense = base + (Lv-1)*2
      const UPGRADE_BONUS_BY_RARITY = {5:38, 6:30, 7:20, 8:18};
      const DEF_BONUS = [0, 5, 10, 15, 20, 25, 35, 50];
      const ELEM_RESIST_SKILLS = {fire:'火耐性', water:'水耐性', thunder:'雷耐性', ice:'氷耐性', dragon:'龍耐性'};
      const ELEM_LABEL = {fire:'火', water:'水', thunder:'雷', ice:'氷', dragon:'龍'};
      const resistBonus = lv => [0, 6, 12, 20][Math.min(lv, 3)];
      function getEffectiveStats(bld) {
        const totals = {};
        for (const item of [weapon, ...bld.pieces, ...(bld.charm ? [bld.charm] : []), ...bld.decorations.map(d => d.jewel)]) {
          for (const [name, level] of (item.skills || [])) {
            totals[name] = Math.min((totals[name] || 0) + level, caps[name] || 7);
          }
        }
        const effectiveDefense = bld.defense + (DEF_BONUS[Math.min(totals['防御'] || 0, 7)] || 0);
        const effectiveResists = Object.fromEntries(
          Object.entries(ELEM_RESIST_SKILLS).map(([elem, skill]) => [elem,
            bld.pieces.reduce((s, p) => s + (p.resists?.[elem] || 0), 0) + resistBonus(totals[skill] || 0)])
        );
        return {effectiveDefense, effectiveResists};
      }
      const statsBefore = getEffectiveStats(build);
      const statsAfter = fillDecos.length ? getEffectiveStats(displayBuild) : statsBefore;
      const fmtResists = r => Object.entries(ELEM_LABEL).map(([e, l]) => `${l}${r[e] >= 0 ? '+' : ''}${r[e]}`).join(' ／ ');

      const metrics = document.createElement('div');
      metrics.className = 'build-result-metrics';
      // Defense: show before→after if fill changed defense skill
      const defChanged = statsAfter.effectiveDefense !== statsBefore.effectiveDefense;
      const maxDefenseAfterUpgrade = build.pieces.reduce((sum, p) =>
        sum + p.defense + (UPGRADE_BONUS_BY_RARITY[p.rarity] || 0), 0);
      // LB additional defense per piece: (lbMax - normalMax) * 2
      const LB_BONUS = {5:16, 6:12, 7:10, 8:8};
      const maxDefenseAfterLB = build.pieces.reduce((sum, p) => sum + p.defense + (UPGRADE_BONUS_BY_RARITY[p.rarity] || 0) + (LB_BONUS[p.rarity] || 0), 0);
      const defLabel = defChanged
        ? `防御力　${statsBefore.effectiveDefense} → ${statsAfter.effectiveDefense}（基礎 ${build.defense}）`
        : `基礎防御力　${build.defense}`;
      const defUpgradeStr = `基礎 ${build.defense} → 強化後最大 ${maxDefenseAfterUpgrade} → 限界突破後最大 ${maxDefenseAfterLB}`;
      line(metrics, 'p', defChanged ? `${defLabel}　／　${defUpgradeStr}` : defUpgradeStr);
      if (wantsOffense) {
        const gain = (build.offenseScore * 100).toFixed(1);
        line(metrics, 'p', `物理＋属性伸び率（${order === 'offense-min' ? '最小' : '平均'}） ${gain}%`);
      }
      // Resistances: show before→after if fill changed any resistance skill
      const resistChanged = fillDecos.length && Object.keys(ELEM_RESIST_SKILLS).some(e => statsBefore.effectiveResists[e] !== statsAfter.effectiveResists[e]);
      line(metrics, 'p', resistChanged
        ? `属性耐性　${fmtResists(statsBefore.effectiveResists)} → ${fmtResists(statsAfter.effectiveResists)}`
        : `属性耐性　${fmtResists(statsBefore.effectiveResists)}`);
      article.append(metrics);
      line(article, 'p', `武器の属性・状態異常 ${formatWeaponElements(weapon)}`);
      line(article, 'p', build.pieces.map((piece, i) => `${partNames[i]} ${piece.name}`).join(' ／ '));
      const slots = (charm?.slots || []).map(([kind, size]) =>
        `${kind === 'weapon' ? '武器' : '防具'} Lv${size}`);
      line(article, 'p', `護石 ${charm?.name || 'なし'}${slots.length ? `（${slots.join('、')}）` : ''}`);

      const counts = new Map();
      for (const {jewel} of displayBuild.decorations) counts.set(jewel.id, (counts.get(jewel.id) || 0) + 1);
      const decorations = [...counts].map(([id, count]) => {
        const jewel = jewels.find(item => item.id === id);
        const missing = Math.max(0, count - owned(jewel));
        return `${jewel.name} ×${count}${missing ? `（不足 ${missing}）` : ''}`;
      });
      line(article, 'p', `装飾品 ${decorations.join('、') || 'なし'}`);
      renderEquipmentSlots(article, weapon, displayBuild);
      const sources = [weapon, ...build.pieces, ...(charm ? [charm] : []), ...displayBuild.decorations.map(item => item.jewel)];
      if (targets.length) line(article, 'p', targets.map(({name, pieces}) => {
        if (pieces) {
          const count = build.pieces.filter(piece => piece.groups.includes(name)).length;
          const rank = sets[name].findLast(item => item.pieces <= count);
          return `${name} · ${rank.effect || `Lv${rank.level}`}（${count}部位）`;
        }
        const level = sources.flatMap(item => item.skills).filter(([skill]) => skill === name)
          .reduce((sum, [, value]) => sum + value, 0);
        return `${name} Lv${Math.min(level, caps[name] || level)}`;
      }).join(' ／ '));
      const candidate = describeBuild(weapon, displayBuild, counts);
      window.wildsSkillDetails.appendActive(article, candidate.skills, 'h4');
      window.wildsSharpness.render(article, weapon, candidate.skills['匠']);
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.textContent = '次の検索結果とこの構成を比較する';
      pin.addEventListener('click', () => setBaseline(candidate));

      // ── 構成保存ボタン ──────────────────────────────────────────
      const saveRow = document.createElement('div');
      saveRow.style.cssText = 'display:flex;align-items:center;gap:.4rem;flex-wrap:wrap;margin:.4rem 0';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.textContent = 'この構成を保存';
      const saveNameInput = document.createElement('input');
      saveNameInput.type = 'text';
      saveNameInput.maxLength = 60;
      saveNameInput.placeholder = '保存名を入力...';
      saveNameInput.style.cssText = 'display:none;width:12rem';
      const saveConfirmBtn = document.createElement('button');
      saveConfirmBtn.type = 'button';
      saveConfirmBtn.textContent = '保存';
      saveConfirmBtn.style.display = 'none';
      const saveCancelBtn = document.createElement('button');
      saveCancelBtn.type = 'button';
      saveCancelBtn.textContent = 'キャンセル';
      saveCancelBtn.style.cssText = 'display:none;font-size:.85rem';
      saveBtn.addEventListener('click', () => {
        saveBtn.style.display = 'none';
        saveNameInput.style.display = '';
        saveConfirmBtn.style.display = '';
        saveCancelBtn.style.display = '';
        saveNameInput.focus();
      });
      saveCancelBtn.addEventListener('click', () => {
        saveBtn.style.display = '';
        saveNameInput.style.display = 'none';
        saveConfirmBtn.style.display = 'none';
        saveCancelBtn.style.display = 'none';
        saveNameInput.value = '';
      });
      function doSaveBuild() {
        const name = saveNameInput.value.trim();
        if (!name) { saveNameInput.focus(); return; }
        const decorations = [...counts].map(([id, count]) => ({
          id, name: jewels.find(j => j.id === id)?.name || '', count,
        }));
        const slotDecos = displayBuild.decorations.map(d => ({
          id: d.jewel.id, name: d.jewel.name, kind: d.kind, size: d.size,
        }));
        savedBuildsData.push({
          id: `sb_${Date.now()}_${Math.random().toString(36).slice(2)}`,
          name, savedAt: new Date().toISOString(),
          weapon: {id: weapon.id, name: weapon.name, slots: weapon.slots || []},
          parts: displayBuild.pieces.map(({id, name, slots, skills}) => ({id, name, slots: slots || [], skills: skills || []})),
          charm: candidate.charm,
          skills: candidate.skills, defense: candidate.defense, maxDefense: candidate.maxDefense,
          decorations, slotDecos,
          searchConditions: captureSearchConditions(),
        });
        persistSavedBuilds();
        showSavedBuilds();
        saveCancelBtn.click();
        saveBtn.textContent = '保存済み ✓';
        setTimeout(() => { saveBtn.textContent = 'この構成を保存'; }, 3000);
      }
      saveConfirmBtn.addEventListener('click', doSaveBuild);
      saveNameInput.addEventListener('keydown', e => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') doSaveBuild();
        if (e.key === 'Escape') saveCancelBtn.click();
      });
      saveRow.append(saveBtn, saveNameInput, saveConfirmBtn, saveCancelBtn);

      const comparison = document.createElement('div');
      visibleComparisons.push([comparison, candidate]);
      showDifference(comparison, candidate);
      const hitPreview = document.createElement('div');
      visibleHitPreviews.push([hitPreview, weapon, candidate.skills]);
      showBuildHits(hitPreview, weapon, candidate.skills);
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
        article.append(recDetails);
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
        if (armorRecDetails.children.length > 1) article.append(armorRecDetails);
      }
      if (alts.length) {
        const details = document.createElement('details');
        details.style.cssText = 'margin:.6rem 0;font-size:.88rem';
        const summary = document.createElement('summary');
        summary.textContent = `装飾品パターン 他${alts.length}通り`;
        details.append(summary);
        for (const alt of alts) {
          const altCounts = new Map();
          for (const {jewel} of alt.decorations) altCounts.set(jewel.id, (altCounts.get(jewel.id) || 0) + 1);
          const altDecoText = [...altCounts].map(([id, count]) => {
            const j = jewels.find(j => j.id === id);
            const missing = Math.max(0, count - owned(j));
            return `${j.name}×${count}${missing ? `（不足${missing}）` : ''}`;
          }).join('、');
          const p = document.createElement('p');
          p.style.margin = '.3rem 0';
          p.textContent = `装飾品: ${altDecoText || 'なし'}`;
          details.append(p);
        }
        article.append(details);
      }
      article.append(hitPreview, pin, saveRow, comparison);
      output.append(article);
    }
    }, 0));
  });

  const compareIds = new Set();
  const comparePicker = byId('compare-weapon-picker');
  const comparePickerInput = byId('compare-weapon-picker-input');
  const compareStatus = byId('compare-weapon-status');
  const compareResults = byId('compare-weapon-results');

  const cpElementGroups = [
    ['none', '無属性'], ['fire', '火'], ['water', '水'],
    ['thunder', '雷'], ['ice', '氷'], ['dragon', '龍'], ['status', '状態異常'],
  ];
  function cpGroupKey(w) {
    const e = w.elements?.[0]?.element;
    if (e) return e;
    if (w.statuses?.length) return 'status';
    return 'none';
  }
  let pickerWeapons = [];
  let cpActiveIdx = -1;

  function buildCpListbox(query) {
    const lb = byId('compare-weapon-picker-listbox');
    if (!lb) return;
    const q = query.trim().normalize('NFKC').toLowerCase();
    const filtered = q ? pickerWeapons.filter(w => w.name.normalize('NFKC').toLowerCase().includes(q)) : pickerWeapons;
    lb.replaceChildren();
    cpActiveIdx = -1;
    for (const [key, label] of cpElementGroups) {
      const group = filtered.filter(w => cpGroupKey(w) === key);
      if (!group.length) continue;
      const hdr = document.createElement('div');
      hdr.className = 'skill-combo-group';
      hdr.textContent = label;
      lb.append(hdr);
      for (const w of group) {
        const item = document.createElement('div');
        item.className = 'skill-combo-item';
        item.textContent = w.name;
        item.dataset.id = String(w.id);
        item.addEventListener('mousedown', e => {
          e.preventDefault();
          selectCpWeapon(w);
          closeCpListbox();
        });
        lb.append(item);
      }
    }
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'skill-combo-empty';
      empty.textContent = '候補がありません';
      lb.append(empty);
    }
  }
  function selectCpWeapon(weapon) {
    if (comparePickerInput) comparePickerInput.value = weapon.name;
    comparePicker.value = String(weapon.id);
  }
  function openCpListbox() { const lb = byId('compare-weapon-picker-listbox'); if (lb) lb.hidden = false; }
  function closeCpListbox() { const lb = byId('compare-weapon-picker-listbox'); if (lb) lb.hidden = true; cpActiveIdx = -1; }

  if (comparePickerInput) {
    comparePickerInput.addEventListener('focus', () => { buildCpListbox(comparePickerInput.value); openCpListbox(); });
    comparePickerInput.addEventListener('input', () => { buildCpListbox(comparePickerInput.value); openCpListbox(); });
    comparePickerInput.addEventListener('blur', () => { setTimeout(closeCpListbox, 150); });
    comparePickerInput.addEventListener('keydown', e => {
      const lb = byId('compare-weapon-picker-listbox');
      if (!lb || lb.hidden) { if (e.key === 'ArrowDown') { buildCpListbox(comparePickerInput.value); openCpListbox(); } return; }
      const items = [...lb.querySelectorAll('.skill-combo-item')];
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[cpActiveIdx]?.classList.remove('selected');
        cpActiveIdx = Math.min(cpActiveIdx + 1, items.length - 1);
        items[cpActiveIdx]?.classList.add('selected');
        items[cpActiveIdx]?.scrollIntoView({block: 'nearest'});
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[cpActiveIdx]?.classList.remove('selected');
        cpActiveIdx = Math.max(cpActiveIdx - 1, 0);
        items[cpActiveIdx]?.classList.add('selected');
        items[cpActiveIdx]?.scrollIntoView({block: 'nearest'});
      } else if (e.key === 'Enter' && cpActiveIdx >= 0) {
        e.preventDefault();
        const sel = items[cpActiveIdx];
        const w = pickerWeapons.find(x => String(x.id) === sel?.dataset.id);
        if (w) { selectCpWeapon(w); closeCpListbox(); }
      } else if (e.key === 'Escape') { closeCpListbox(); }
    });
  }

  function refreshComparisonWeapons() {
    const selected = comparePicker.value;
    const available = [...byId('build-weapon').options].filter(option => option.value);
    const ids = new Set(available.map(option => option.value));
    for (const id of compareIds) {
      const weapon = weapons.find(item => String(item.id) === id);
      if (!eligibleWeapon(weapon)) compareIds.delete(id);
    }
    pickerWeapons = available.map(opt => weapons.find(w => String(w.id) === opt.value)).filter(Boolean);
    comparePicker.replaceChildren(new Option('選択してください', ''));
    for (const option of available) comparePicker.add(new Option(option.textContent, option.value));
    if (ids.has(selected)) {
      comparePicker.value = selected;
      const w = pickerWeapons.find(x => String(x.id) === selected);
      if (comparePickerInput && w) comparePickerInput.value = w.name;
    } else if (comparePickerInput) {
      comparePickerInput.value = '';
    }
    const list = byId('compare-weapon-list');
    list.replaceChildren();
    for (const id of compareIds) {
      const weapon = weapons.find(item => String(item.id) === id);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = `${weapon.name}を外す`;
      remove.addEventListener('click', () => {
        compareIds.delete(id);
        refreshComparisonWeapons();
      });
      list.append(remove);
    }
    compareResults.replaceChildren();
    compareStatus.textContent = `${compareIds.size}本を選択中`;
  }

  byId('compare-weapon-add').addEventListener('click', () => {
    const id = comparePicker.value;
    if (!id || compareIds.has(id)) return;
    if (compareIds.size >= 5) {
      compareStatus.textContent = '比較できる武器は5本までです。';
      return;
    }
    compareIds.add(id);
    refreshComparisonWeapons();
  });

  document.addEventListener('wilds-weapon-choices-change', refreshComparisonWeapons);
  refreshComparisonWeapons();

  byId('compare-weapons-run').addEventListener('click', () => {
    compareResults.replaceChildren();
    const selected = [...compareIds].map(id => weapons.find(weapon => String(weapon.id) === id));
    const opponents = [...matchups.chosen];
    const requested = readLevels('');
    if (selected.length < 2 || !opponents.length || opponents.length > 3 || !validLevels(requested)) {
      compareStatus.textContent = '武器を2〜5本、対戦相手を1〜3体選び、必須スキルの重複やLvを確認してください。';
      return;
    }
    const unavailable = selected.find(weapon => !weaponAvailableForBuild(weapon));
    if (unavailable) {
      const unlock = window.wildsUnlocks.get('weapon', unavailable, byId('hr').valueAsNumber);
      compareStatus.textContent = `${unavailable.name} · ${unlock.label}`;
      return;
    }
    const targets = requested.map(([name, level]) => ({
      name, level, pieces: sets[name]?.find(rank => rank.level === level)?.pieces,
    }));
    if (targets.some(({name, level, pieces}) => level > (caps[name] || 7) || (sets[name] && !pieces))) {
      compareStatus.textContent = '指定したスキルのレベルを確認してください。';
      return;
    }
    if (selected.some(weapon => matchups.candidateHits(weapon, {}).length !== opponents.length)) {
      compareStatus.textContent = '指定した相手の部位・攻撃タイプに必要な肉質データ、または試算の入力値を確認してください。';
      return;
    }

    const charmId = byId('charm').value;
    const charms = charmId === 'all' ? [null, ...allCharms()] :
      [allCharms().find(charm => charm.id === charmId) || null];
    const allowMissing = byId('allow-missing').checked;
    const stock = jewels.map(jewel => ({...jewel, count: allowMissing ? 99 : inventory.jewels[jewel.id] || 0}))
      .filter(jewel => jewel.count);
    const exact = byId('exact-offense').checked;
    const options = {armor: armorPool(), targets, jewels: stock,
      fixed: Object.fromEntries(locks.map(([part, select]) => [part, Number(select.value)]))};

    const scenarios = opponents.map(id => ({
      name: `${window.wildsMonsters.find(monster => monster.id === id).name}向け`,
      ids: new Set([id]), minimum: false,
    }));
    if (opponents.length > 1) {
      scenarios.push({name: '連戦用 · 平均ダメージ優先', ids: new Set(opponents), minimum: false},
        {name: '連戦用 · 最も低いダメージを底上げ', ids: new Set(opponents), minimum: true});
    }

    let incomplete = false;
    for (const scene of scenarios) {
      const section = document.createElement('article');
      line(section, 'h3', scene.name);
      let sceneIncomplete = false;
      const results = selected.flatMap(weapon => {
        const offense = skills => {
          const values = matchups.candidateHits(weapon, skills, scene.ids).map(hit => hit.totalAdjusted);
          return scene.minimum ? Math.min(...values) : values.reduce((sum, value) => sum + value, 0) / values.length;
        };
        const exactBudget = exact ? {left: 80000} : null;
        let best = null;
        for (const charm of charms) {
          const input = {...options, weapon, charm, offense, exactBudget, fillOffense: byId('fill-offense-slots').checked,
            extraJewels: jewels.flatMap(jewel => inventory.jewels[jewel.id] ?
              [{...jewel, count: inventory.jewels[jewel.id]}] : [])};
          const result = exactBudget && exactBudget.left <= 0 ?
            {results: [], limited: true} : findBuilds(input);
          let candidate = result.results[0];
          if (exact && result.limited) {
            sceneIncomplete = true;
            const quick = findBuilds({...input, exactBudget: null, fillOffense: true}).results[0];
            if (quick && (!candidate || quick.offenseScore > candidate.offenseScore)) candidate = quick;
          }
          if (candidate && (!best || candidate.offenseScore > best.offenseScore)) best = {...candidate, charm};
        }
        if (!best) return [];
        const counts = new Map();
        for (const {jewel} of best.decorations) counts.set(jewel.id, (counts.get(jewel.id) || 0) + 1);
        return [{weapon, best, counts, details: describeBuild(weapon, best, counts)}];
      }).sort((a, b) => b.best.offenseScore - a.best.offenseScore);
      incomplete ||= sceneIncomplete;
      line(section, 'p', !exact ? '絞り込み探索の候補' : sceneIncomplete ?
        '探索上限に達したため暫定順位' : '探索完了');
      if (!results.length) line(section, 'p', '条件を満たす構成が見つかりませんでした。');
      for (const [index, {weapon, best, counts, details}] of results.entries()) {
        line(section, 'h4', `${index + 1}位 ${weapon.name} · ${best.offenseScore.toFixed(1)}`);
        line(section, 'p', `属性・状態異常 ${formatWeaponElements(weapon)}`);
        const hits = matchups.candidateHits(weapon, details.skills, scene.ids);
        line(section, 'p', hits.map(hit => `${hit.label} ${hit.totalAdjusted.toFixed(1)}`).join(' ／ '));
        line(section, 'p', best.pieces.map(piece => piece.name).join(' ／ '));
        line(section, 'p', `護石 ${best.charm?.name || 'なし'}`);
        window.wildsSharpness.render(section, weapon, details.skills['匠']);
        window.wildsSkillDetails.appendActive(section, details.skills, 'h5');
        const decorations = [...counts].map(([id, count]) => {
          const jewel = jewels.find(item => item.id === id);
          const shortage = Math.max(0, count - (inventory.jewels[id] || 0));
          return `${jewel.name} ×${count}${shortage ? `（不足 ${shortage}）` : ''}`;
        });
        line(section, 'p', `装飾品 ${decorations.join('、') || 'なし'}`);
      }
      compareResults.append(section);
    }
    compareStatus.textContent = `${selected.length}本・${opponents.length}体を比較。順位は物理＋属性の1ヒット試算値です。${incomplete ? ' 探索上限に達した比較があります。' : ''}`;
  });
  function renderEquipmentSlots(parent, weapon, build, unlockFor = null) {
    const rows = [
      {part: '武器', item: weapon, unlock: unlockFor?.('weapon', weapon),
        slots: weapon.slots.map(size => ({kind: 'weapon', size}))},
      ...build.pieces.map((piece, index) => ({
        part: partNames[index], item: piece, unlock: unlockFor?.('armor', piece),
        slots: piece.slots.map(size => ({kind: 'armor', size})),
      })),
      {part: '護石', item: build.charm, slots: (build.charm?.slots || []).map(([kind, size]) => ({kind, size}))},
    ];
    const slots = rows.flatMap(row => row.slots);
    for (const {jewel, kind, size} of build.decorations) {
      const slot = slots.find(item => !item.jewel && item.kind === kind && item.size === size);
      if (slot) slot.jewel = jewel;
    }
    const empty = slots.filter(slot => !slot.jewel);
    const summary = document.createElement('p');
    summary.className = 'build-slot-summary';
    const groups = ['weapon', 'armor'].flatMap(kind => {
      const counts = new Map();
      for (const slot of empty.filter(item => item.kind === kind)) {
        counts.set(slot.size, (counts.get(slot.size) || 0) + 1);
      }
      const sizes = [...counts].sort(([a], [b]) => b - a)
        .map(([size, count]) => `Lv${size}×${count}`);
      return sizes.length ? [`${kind === 'weapon' ? '武器用' : '防具用'} ${sizes.join('・')}`] : [];
    });
    summary.textContent = !slots.length ? '装備全体にスロットなし' : empty.length ?
      `空き ${empty.length}枠 / 全${slots.length}枠　${groups.join(' ／ ')}` :
      `空きなし（全${slots.length}枠使用）`;
    parent.append(summary);

    const scroll = document.createElement('div');
    scroll.className = 'scroll';
    const table = document.createElement('table');
    table.className = 'build-equipment-table';
    table.setAttribute('aria-label', '部位別の装備とスロット');
    const heading = table.createTHead().insertRow();
    for (const title of ['部位', '装備', 'スロット']) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = title;
      heading.append(cell);
    }
    const body = table.createTBody();
    for (const {part, item, unlock, slots} of rows) {
      const row = body.insertRow();
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = part;
      row.append(label);
      const equipment = row.insertCell();
      if (item) {
        equipment.append(document.createTextNode(item.name));
        if (item.skills?.length) {
          const skillNote = document.createElement('small');
          skillNote.style.cssText = 'display:block;color:#777;font-size:.8em;margin-top:.1rem';
          skillNote.textContent = item.skills.map(([n, l]) => `${n} Lv${l}`).join('・');
          equipment.append(skillNote);
        }
        if (unlock) {
          const note = document.createElement('small');
          note.className = 'build-unlock-note';
          note.textContent = unlock.label;
          equipment.append(note);
        }
      } else {
        equipment.textContent = 'なし';
      }
      const slotCell = row.insertCell();
      if (!slots.length) slotCell.textContent = item ? 'スロットなし' : '—';
      for (const slot of slots) {
        const badge = document.createElement('span');
        badge.className = slot.jewel ? 'slot-badge slot-used' : 'slot-badge';
        const type = part === '護石' ? (slot.kind === 'weapon' ? '武器用 ' : '防具用 ') : '';
        badge.textContent = `${type}Lv${slot.size} ${slot.jewel?.name || '空き'}`;
        slotCell.append(badge);
      }
    }
    scroll.append(table);
    parent.append(scroll);
  }

  window.wildsHrRecommendations.mount({
    armor, jewels, caps, sets, partNames,
    inventory: () => ({...inventory, charms: allCharms()}), readLevels, validLevels,
    describeBuild, line, renderEquipmentSlots,
    compareCurrent(parent, candidate, estimate) {
      visibleComparisons = visibleComparisons.filter(([panel]) => panel.isConnected);
      const panel = document.createElement('div');
      parent.append(panel);
      const comparison = [panel, candidate, estimate];
      visibleComparisons.push(comparison);
      showDifference(...comparison);
    },
  });

  window.wildsCurrentEquipment.mount({
    weapons, armor, jewels, parts, partNames, getCharms: allCharms,
    describeBuild, setBaseline,
  });
})();
