'use strict';

(() => {
  const storageKey = 'wilds-artia-weapons-v1';

  const kindNames = {
    'bow': '弓', 'charge-blade': 'チャージアックス', 'dual-blades': '双剣',
    'great-sword': '大剣', 'gunlance': 'ガンランス', 'hammer': 'ハンマー',
    'heavy-bowgun': 'ヘビィボウガン', 'hunting-horn': '狩猟笛',
    'insect-glaive': '操虫棍', 'lance': 'ランス', 'light-bowgun': 'ライトボウガン',
    'long-sword': '太刀', 'switch-axe': 'スラッシュアックス', 'sword-shield': '片手剣',
  };
  const artiaNames = {
    'bow': 'アーティアルーク', 'charge-blade': 'アーティアガード',
    'dual-blades': 'アーティアエッジ', 'great-sword': 'アーティアブレイド',
    'gunlance': 'アーティアキャノン', 'hammer': 'アーティアハンマー',
    'heavy-bowgun': 'アーティアバスター', 'hunting-horn': 'アーティアサウンド',
    'insect-glaive': 'アーティアロッド', 'lance': 'アーティアランス',
    'light-bowgun': 'アーティアブラスト', 'long-sword': 'アーティアセイバー',
    'switch-axe': 'アーティアゼーガ', 'sword-shield': 'アーティアソード',
  };
  const attributeOptions = [
    ['', '無属性'], ['fire', '火'], ['water', '水'],
    ['thunder', '雷'], ['ice', '氷'], ['dragon', '龍'],
  ];
  const isBowgun = kind => kind === 'light-bowgun' || kind === 'heavy-bowgun';
  const isMelee = kind => !!kind && !isBowgun(kind) && kind !== 'bow';

  // Rarity 8 base stats are placeholder until confirmed from game data
  const BASE_STATS = {
    6: { raw: 170, affinity: 5 },
    7: { raw: 180, affinity: 5 },
    8: { raw: 230, affinity: 5 },
  };

  let weapons = [];
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(stored)) weapons = stored;
  } catch {}

  function computeStats(w) {
    const base = BASE_STATS[w.rarity] || BASE_STATS[7];
    return {
      raw: base.raw + (w.prodAttack || 0) * 5 + (w.restAttack || 0) * 5,
      affinity: base.affinity + (w.prodAffinity || 0) * 5 + (w.restAffinity || 0) * 5,
    };
  }

  function toWeaponObj(w) {
    const { raw, affinity } = computeStats(w);
    const skills = [];
    if (w.isGogmazios) {
      if (w.gogSet) skills.push([w.gogSet, 1]);
      if (w.gogGroup) skills.push([w.gogGroup, 1]);
    }
    const elements = w.attribute && w.attrValue
      ? [{ element: w.attribute, value: w.attrValue, raw: Math.round(w.attrValue / 10) }]
      : [];
    return {
      id: w.id,
      name: w.label || `${artiaNames[w.kind] || 'アーティア'}${w.isGogmazios ? '（巨戟）' : ''}`,
      kind: w.kind,
      rarity: w.rarity,
      raw,
      affinity,
      slots: [3, 3, 3],
      skills,
      elements,
      _isUserArtia: true,
    };
  }

  function injectWeapons() {
    if (!window.wildsWeapons) return;
    window.wildsWeapons = window.wildsWeapons.filter(w => !w._isUserArtia);
    window.wildsWeapons.push(...weapons.map(toWeaponObj));
    document.dispatchEvent(new Event('wilds-weapon-choices-change'));
  }

  function saveAll() {
    try { localStorage.setItem(storageKey, JSON.stringify(weapons)); } catch {}
  }

  // ── UI ────────────────────────────────────────────────────────
  const byId = id => document.getElementById(id);
  if (!byId('artia-kind')) return; // page not in DOM

  const kindSel = byId('artia-kind');
  for (const [val, label] of Object.entries(kindNames)) kindSel.add(new Option(label, val));

  const attrSel = byId('artia-attribute');
  for (const [val, label] of attributeOptions) attrSel.add(new Option(label, val));

  function updateVisibility() {
    const kind = kindSel.value;
    const hasAttr = attrSel.value !== '';
    byId('artia-attr-row').hidden = !hasAttr;
    byId('artia-rest-sharp-row').hidden = !isMelee(kind);
    byId('artia-rest-elem-row').hidden = !hasAttr;
    byId('artia-rest-mag-row').hidden = !isBowgun(kind);
  }
  kindSel.addEventListener('change', updateVisibility);
  attrSel.addEventListener('change', updateVisibility);

  byId('artia-is-gogmazios').addEventListener('change', e => {
    byId('artia-gog-row').hidden = !e.target.checked;
  });

  let editingId = null;

  function readForm() {
    const num = id => parseInt(byId(id).value) || 0;
    return {
      kind: kindSel.value,
      rarity: parseInt(byId('artia-rarity').value) || 8,
      attribute: attrSel.value,
      attrValue: num('artia-attr-value'),
      prodAttack: num('artia-prod-atk'),
      prodAffinity: num('artia-prod-aff'),
      restAttack: num('artia-rest-atk'),
      restAffinity: num('artia-rest-aff'),
      restSharpness: num('artia-rest-sharp'),
      restElement: num('artia-rest-elem'),
      restMagazine: num('artia-rest-mag'),
      isGogmazios: byId('artia-is-gogmazios').checked,
      gogSet: byId('artia-gog-set').value.trim(),
      gogGroup: byId('artia-gog-group').value.trim(),
      label: byId('artia-label').value.trim(),
    };
  }

  function fillForm(w) {
    const set = (id, val) => { byId(id).value = val ?? ''; };
    editingId = w?.id || null;
    set('artia-kind', w?.kind || '');
    kindSel.dispatchEvent(new Event('change'));
    set('artia-rarity', w?.rarity ?? 8);
    set('artia-attribute', w?.attribute || '');
    attrSel.dispatchEvent(new Event('change'));
    set('artia-attr-value', w?.attrValue || '');
    set('artia-prod-atk', w?.prodAttack || 0);
    set('artia-prod-aff', w?.prodAffinity || 0);
    set('artia-rest-atk', w?.restAttack || 0);
    set('artia-rest-aff', w?.restAffinity || 0);
    set('artia-rest-sharp', w?.restSharpness || 0);
    set('artia-rest-elem', w?.restElement || 0);
    set('artia-rest-mag', w?.restMagazine || 0);
    byId('artia-is-gogmazios').checked = w?.isGogmazios || false;
    byId('artia-gog-row').hidden = !w?.isGogmazios;
    set('artia-gog-set', w?.gogSet || '');
    set('artia-gog-group', w?.gogGroup || '');
    set('artia-label', w?.label || '');
    byId('artia-add').textContent = editingId ? '変更を保存' : '武器を登録';
    byId('artia-cancel').hidden = !editingId;
    byId('artia-status').textContent = '';
  }

  byId('artia-add').addEventListener('click', () => {
    const data = readForm();
    if (!data.kind) { byId('artia-status').textContent = '武器種を選択してください。'; return; }
    const restTotal = data.restAttack + data.restAffinity + data.restSharpness + data.restElement + data.restMagazine;
    if (restTotal > 5) { byId('artia-status').textContent = '復元ボーナスの合計スロット数は5以下にしてください。'; return; }
    if (data.prodAttack + data.prodAffinity > 3) { byId('artia-status').textContent = '生産ボーナスの合計は3以下にしてください。'; return; }
    if (data.restAttack > 5) { byId('artia-status').textContent = '復元ボーナス：攻撃は最大5回です。'; return; }
    if (data.restAffinity > 3) { byId('artia-status').textContent = '復元ボーナス：会心は最大3回です。'; return; }
    if (data.restSharpness > 2) { byId('artia-status').textContent = '復元ボーナス：切れ味は最大2回です。'; return; }
    if (data.restMagazine > 2) { byId('artia-status').textContent = '復元ボーナス：装填数は最大2回です。'; return; }

    const id = editingId || (crypto.randomUUID?.() || `artia_${Date.now()}_${Math.random()}`);
    const entry = { id, ...data };
    if (editingId) weapons = weapons.map(w => w.id === id ? entry : w);
    else weapons.push(entry);
    saveAll();
    injectWeapons();
    renderList();
    byId('artia-status').textContent = editingId ? '変更を保存しました。' : '武器を登録しました。';
    fillForm(null);
  });

  byId('artia-cancel').addEventListener('click', () => fillForm(null));

  function renderList() {
    const el = byId('artia-list');
    el.replaceChildren();
    const h3 = document.createElement('h3');
    h3.textContent = `登録済みの武器（${weapons.length}件）`;
    el.append(h3);
    if (!weapons.length) {
      const p = document.createElement('p');
      p.textContent = '登録済みのアーティア武器はありません。下のフォームから追加してください。';
      p.className = 'hint';
      el.append(p);
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'scroll';
    const table = document.createElement('table');
    table.className = 'charm-list-table';
    const thead = table.createTHead();
    const hrow = thead.insertRow();
    for (const col of ['メモ', '武器種', '属性・属性値', '攻撃力', '会心率', 'レア', '生産ボーナス', '復元ボーナス', '巨戟スキル', '']) {
      const th = document.createElement('th');
      th.textContent = col;
      hrow.append(th);
    }
    const tbody = table.createTBody();
    for (const w of weapons) {
      const { raw, affinity } = computeStats(w);
      const row = tbody.insertRow();

      row.insertCell().textContent = w.label || '—';
      row.insertCell().textContent = kindNames[w.kind] || w.kind;

      const attrLabel = attributeOptions.find(([v]) => v === w.attribute)?.[1] || '無属性';
      row.insertCell().textContent = w.attribute
        ? `${attrLabel}${w.attrValue ? ` ${w.attrValue}` : ''}` : '無属性';
      row.insertCell().textContent = raw;
      row.insertCell().textContent = `${affinity >= 0 ? '+' : ''}${affinity}%`;
      row.insertCell().textContent = w.rarity;

      const prodParts = [];
      if (w.prodAttack) prodParts.push(`攻撃×${w.prodAttack}`);
      if (w.prodAffinity) prodParts.push(`会心×${w.prodAffinity}`);
      row.insertCell().textContent = prodParts.join(' ') || '—';

      const restParts = [];
      if (w.restAttack) restParts.push(`攻撃×${w.restAttack}`);
      if (w.restAffinity) restParts.push(`会心×${w.restAffinity}`);
      if (w.restSharpness) restParts.push(`切れ味×${w.restSharpness}`);
      if (w.restElement) restParts.push(`属性×${w.restElement}`);
      if (w.restMagazine) restParts.push(`装填×${w.restMagazine}`);
      const restTotal = w.restAttack + w.restAffinity + (w.restSharpness || 0) + (w.restElement || 0) + (w.restMagazine || 0);
      const restCell = row.insertCell();
      restCell.textContent = restParts.length ? `${restParts.join(' ')}（${restTotal}/5）` : `0/5`;

      const gogCell = row.insertCell();
      if (w.isGogmazios) {
        const gogs = [w.gogSet, w.gogGroup].filter(Boolean);
        gogCell.textContent = gogs.length ? gogs.join(' / ') : '巨戟化済み';
      } else {
        gogCell.textContent = '—';
      }

      const actCell = row.insertCell();
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.textContent = '編集';
      editBtn.style.cssText = 'font-size:.75rem;padding:.12rem .45rem;margin-right:.35rem';
      editBtn.addEventListener('click', () => {
        const found = weapons.find(x => x.id === w.id);
        if (found) { fillForm(found); byId('artia-kind').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = '削除';
      delBtn.style.cssText = 'font-size:.75rem;padding:.12rem .45rem;color:#c0392b;border:1px solid #c0392b;background:white;border-radius:.3rem;cursor:pointer';
      delBtn.addEventListener('click', () => {
        weapons = weapons.filter(x => x.id !== w.id);
        saveAll();
        injectWeapons();
        renderList();
        byId('artia-status').textContent = '武器を削除しました。';
      });
      actCell.append(editBtn, delBtn);
    }
    wrap.append(table);
    el.append(wrap);
  }

  // Initial render and inject into build search
  renderList();
  injectWeapons();
})();
