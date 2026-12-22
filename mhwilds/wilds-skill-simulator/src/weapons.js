'use strict';

const types = {
  'great-sword': '大剣', 'long-sword': '太刀', 'sword-shield': '片手剣',
  'dual-blades': '双剣', hammer: 'ハンマー', 'hunting-horn': '狩猟笛',
  lance: 'ランス', gunlance: 'ガンランス', 'switch-axe': 'スラッシュアックス',
  'charge-blade': 'チャージアックス', 'insect-glaive': '操虫棍',
  'light-bowgun': 'ライトボウガン', 'heavy-bowgun': 'ヘビィボウガン', bow: '弓',
};

const storageKey = 'wilds-skill-simulator-weapons-v1';
const controls = Object.fromEntries(
  ['hr', 'kind', 'query', 'confirmed', 'results', 'count', 'storage-status']
    .map(id => [id, document.getElementById(id)])
);
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(storageKey) || '{}') || {};
} catch {
  controls['storage-status'].textContent = '保存データを読み込めませんでした。';
}
const known = new Map(Object.entries(saved.known || {}).filter(([, hr]) => validHr(hr)));

for (const [id, name] of Object.entries(types)) {
  controls.kind.add(new Option(name, id));
}
controls.kind.value = Object.hasOwn(types, saved.kind) ? saved.kind : 'insect-glaive';
controls.hr.value = validHr(saved.hr) ? saved.hr : 1;
controls.confirmed.checked = saved.confirmed === true;
document.getElementById('show-all-weapons').checked = saved.showAll === true;

function validHr(hr) {
  return Number.isInteger(hr) && hr >= 1 && hr <= 999;
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      hr: controls.hr.valueAsNumber,
      kind: controls.kind.value,
      confirmed: controls.confirmed.checked,
      showAll: document.getElementById('show-all-weapons').checked,
      known: Object.fromEntries(known),
    }));
    controls['storage-status'].textContent = '';
  } catch {
    controls['storage-status'].textContent = 'このブラウザでは記録を保存できません。';
  }
}

function formatWeaponElements(weapon) {
  const elements = {fire: '火', water: '水', thunder: '雷', ice: '氷', dragon: '龍'};
  const statuses = {poison: '毒', paralysis: '麻痺', sleep: '睡眠', blastblight: '爆破'};
  const entries = [
    ...(weapon.elements || []).map(({element, value}) => `${elements[element] || element} ${value}`),
    ...(weapon.statusValues || []).map(({status, value}) => `${statuses[status] || status} ${value}`),
  ];
  if (entries.length) return entries.join(' ／ ');
  if (weapon.kind.endsWith('bowgun') || weapon.kind === 'bow') return '武器固有の属性なし';
  return '無属性';
}

function expectedRaw(weapon) {
  return weapon.raw * (1 + weapon.affinity / 400);
}

const elementGroups = [
  ['none', '無属性'], ['fire', '火'], ['water', '水'],
  ['thunder', '雷'], ['ice', '氷'], ['dragon', '龍'], ['status', '状態異常'],
];
function weaponGroupKey(weapon) {
  const first = weapon.elements?.[0]?.element;
  if (first) return first;
  if (weapon.statuses?.length) return 'status';
  return 'none';
}

let currentChoices = [];
let weaponListboxActiveIdx = -1;

function buildWeaponListbox(query) {
  const listbox = document.getElementById('build-weapon-listbox');
  if (!listbox) return;
  const q = query.trim().normalize('NFKC').toLowerCase();
  const filtered = q ? currentChoices.filter(w => w.name.normalize('NFKC').toLowerCase().includes(q)) : currentChoices;
  listbox.replaceChildren();
  weaponListboxActiveIdx = -1;
  for (const [key, label] of elementGroups) {
    const group = filtered.filter(w => weaponGroupKey(w) === key);
    if (!group.length) continue;
    const hdr = document.createElement('div');
    hdr.className = 'skill-combo-group';
    hdr.textContent = label;
    listbox.append(hdr);
    for (const w of group) {
      const item = document.createElement('div');
      item.className = 'skill-combo-item';
      item.textContent = w.name;
      item.dataset.id = String(w.id);
      item.addEventListener('mousedown', e => {
        e.preventDefault();
        selectBuildWeapon(w);
        closeBuildWeaponListbox();
      });
      listbox.append(item);
    }
  }
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'skill-combo-empty';
    empty.textContent = '候補がありません';
    listbox.append(empty);
  }
}

function selectBuildWeapon(weapon) {
  const input = document.getElementById('build-weapon-input');
  const hiddenSelect = document.getElementById('build-weapon');
  if (input) input.value = weapon.name;
  if (hiddenSelect) {
    hiddenSelect.value = String(weapon.id);
    hiddenSelect.dispatchEvent(new Event('change'));
  }
}

function openBuildWeaponListbox() {
  const lb = document.getElementById('build-weapon-listbox');
  if (lb) lb.hidden = false;
}

function closeBuildWeaponListbox() {
  const lb = document.getElementById('build-weapon-listbox');
  if (lb) lb.hidden = true;
  weaponListboxActiveIdx = -1;
}

function showWeaponChoices(weapons) {
  currentChoices = weapons;
  const hiddenSelect = document.getElementById('build-weapon');
  const prev = hiddenSelect.value;
  hiddenSelect.replaceChildren(new Option('武器を選択', ''));
  for (const w of weapons) hiddenSelect.add(new Option(w.name, w.id));
  if (weapons.some(w => String(w.id) === prev)) {
    hiddenSelect.value = prev;
  } else if (prev) {
    hiddenSelect.value = '';
    hiddenSelect.dispatchEvent(new Event('change'));
  }
  const selectedWeapon = weapons.find(w => String(w.id) === hiddenSelect.value);
  const input = document.getElementById('build-weapon-input');
  if (input) input.value = selectedWeapon ? selectedWeapon.name : '';
  document.dispatchEvent(new Event('wilds-weapon-choices-change'));
}

function confirmedWeaponHr(id) {
  return known.get(String(id));
}

function eligibleWeapon(weapon) {
  const hr = controls.hr.valueAsNumber;
  if (!validHr(hr) || weapon.kind !== controls.kind.value) return false;
  const unlocks = window.wildsUnlocks;
  if (!unlocks) return false;
  if (!controls.confirmed.checked && document.getElementById('show-all-weapons').checked) return true;
  return unlocks.available('weapon', weapon, hr, controls.confirmed.checked);
}

function render() {
  const hr = controls.hr.valueAsNumber;
  const query = controls.query.value.trim().normalize('NFKC').toLowerCase();
  controls.results.replaceChildren();

  if (!validHr(hr)) {
    showWeaponChoices([]);
    controls.count.textContent = 'HRは1〜999の整数を入力してください。';
    return;
  }

  const choices = window.wildsWeapons.filter(eligibleWeapon)
    .sort((a, b) => expectedRaw(b) - expectedRaw(a) || a.id - b.id);
  showWeaponChoices(choices);
  const elemFilter = document.getElementById('weapon-element-filter')?.value || '';
  const weapons = choices.filter(weapon => {
    if (!weapon.name.normalize('NFKC').toLowerCase().includes(query)) return false;
    if (!elemFilter) return true;
    if (elemFilter === 'none') return !weapon.elements?.length && !weapon.statuses?.length;
    if (elemFilter === 'status') return weapon.statuses?.length > 0;
    return weapon.elements?.some(e => e.element === elemFilter);
  });
  const scope = controls.confirmed.checked ? '解放確認済み' :
    document.getElementById('show-all-weapons').checked ? '全レア度' :
      `未確認の装備はレア${window.wildsUnlocks?.rarityAtHr(hr) ?? '—'}以下`;
  controls.count.textContent = `HR${hr} · ${weapons.length}件（${scope}）`;
  if (weapons.length === 0 && controls.confirmed.checked) {
    controls.count.textContent += '。解放確認済みのみを解除すると他の候補を確認できます。';
  }

  for (const weapon of weapons) {
    const row = controls.results.insertRow();
    const label = document.createElement('th');
    label.scope = 'row';
    const link = document.createElement('a');
    link.href = '#build';
    link.textContent = '防具検索';
    link.setAttribute('aria-label', `${weapon.name}の防具検索`);
    link.addEventListener('click', () => {
      selectBuildWeapon(weapon);
    });
    const recipeLink = document.createElement('a');
    recipeLink.href = `#weapon-recipe-${weapon.id}`;
    recipeLink.textContent = weapon.name;
    const recommendLink = document.createElement('a');
    recommendLink.href = '#build';
    recommendLink.textContent = 'おすすめ防具';
    recommendLink.setAttribute('aria-label', `${weapon.name}のおすすめ防具を検索`);
    recommendLink.style.cssText = 'font-size:.82rem;margin-left:.4rem';
    recommendLink.addEventListener('click', () => {
      selectBuildWeapon(weapon);
      setTimeout(() => {
        window.wildsHrRecommendations?.recommend?.(weapon);
        document.getElementById('build-status')?.scrollIntoView({block: 'nearest'});
      }, 50);
    });
    label.append(recipeLink, document.createElement('br'), link, ' · ', recommendLink);
    row.append(label);
    for (const value of [
      weapon.rarity, weapon.raw, formatWeaponElements(weapon), `${weapon.affinity}%`, expectedRaw(weapon).toFixed(1),
      weapon.slots.join('・') || '—',
    ]) {
      row.insertCell().textContent = value;
    }

    const skillsCell = row.insertCell();
    if (!weapon.skills.length) skillsCell.textContent = '—';
    for (const [name, level] of weapon.skills) {
      if (skillsCell.hasChildNodes()) skillsCell.append('、');
      skillsCell.append(window.wildsSkillDetails.link(name, level));
    }

    const sharpness = row.insertCell();
    if (weapon.sharpness) window.wildsSharpness.render(sharpness, weapon, window.wildsSharpness.innate(weapon), {compact: true});
    else sharpness.textContent = '—';
    const unlock = window.wildsUnlocks.get('weapon', weapon, hr);
    row.insertCell().textContent = unlock.label === '解放未確認' ?
      (weapon.rarity <= window.wildsUnlocks.rarityAtHr(hr) ? 'レア度の目安' : '目安外・解放未確認') : unlock.label;
    const key = String(weapon.id);
    const recordedHr = known.get(key);
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = recordedHr !== undefined;
    check.setAttribute('aria-label', `${weapon.name}の作成確認`);
    check.addEventListener('change', () => {
      if (check.checked) known.set(key, hr);
      else known.delete(key);
      save();
      render();
    });
    const cell = row.insertCell();
    cell.append(check);
    if (recordedHr !== undefined) cell.append(` HR${recordedHr}`);
  }
}

for (const id of ['kind', 'confirmed']) {
  controls[id].addEventListener('change', () => {
    if (validHr(controls.hr.valueAsNumber)) save();
    render();
  });
}
controls.query.addEventListener('input', render);
document.getElementById('weapon-element-filter')?.addEventListener('change', render);
controls.hr.addEventListener('input', render);
controls.hr.addEventListener('change', () => {
  if (validHr(controls.hr.valueAsNumber)) save();
});
document.getElementById('show-all-weapons').addEventListener('change', () => {
  save();
  render();
});
document.addEventListener('wilds-unlocks-change', render);

{
  const weaponInput = document.getElementById('build-weapon-input');
  if (weaponInput) {
    weaponInput.addEventListener('focus', () => {
      buildWeaponListbox(weaponInput.value);
      openBuildWeaponListbox();
    });
    weaponInput.addEventListener('input', () => {
      buildWeaponListbox(weaponInput.value);
      openBuildWeaponListbox();
      if (!currentChoices.find(w => w.name === weaponInput.value.trim())) {
        const hiddenSelect = document.getElementById('build-weapon');
        if (hiddenSelect?.value) {
          hiddenSelect.value = '';
          hiddenSelect.dispatchEvent(new Event('change'));
        }
      }
    });
    weaponInput.addEventListener('blur', () => { setTimeout(closeBuildWeaponListbox, 150); });
    weaponInput.addEventListener('keydown', e => {
      const listbox = document.getElementById('build-weapon-listbox');
      if (!listbox || listbox.hidden) {
        if (e.key === 'ArrowDown') { buildWeaponListbox(weaponInput.value); openBuildWeaponListbox(); }
        return;
      }
      const items = [...listbox.querySelectorAll('.skill-combo-item')];
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[weaponListboxActiveIdx]?.classList.remove('selected');
        weaponListboxActiveIdx = Math.min(weaponListboxActiveIdx + 1, items.length - 1);
        items[weaponListboxActiveIdx]?.classList.add('selected');
        items[weaponListboxActiveIdx]?.scrollIntoView({block: 'nearest'});
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[weaponListboxActiveIdx]?.classList.remove('selected');
        weaponListboxActiveIdx = Math.max(weaponListboxActiveIdx - 1, 0);
        items[weaponListboxActiveIdx]?.classList.add('selected');
        items[weaponListboxActiveIdx]?.scrollIntoView({block: 'nearest'});
      } else if (e.key === 'Enter') {
        if (weaponListboxActiveIdx >= 0) {
          e.preventDefault();
          const sel = items[weaponListboxActiveIdx];
          const weapon = currentChoices.find(w => String(w.id) === sel?.dataset.id);
          if (weapon) { selectBuildWeapon(weapon); closeBuildWeaponListbox(); }
        }
      } else if (e.key === 'Escape') {
        closeBuildWeaponListbox();
      }
    });
  }
}
