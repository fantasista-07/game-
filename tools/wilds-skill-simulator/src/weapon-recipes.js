'use strict';

{
  const section = document.getElementById('weapon-recipes');
  const rows = document.getElementById('weapon-recipe-rows');
  const recipesByWeapon = window.wildsWeaponRecipes;
  const weaponsById = new Map(window.wildsWeapons.map(weapon => [weapon.id, weapon]));
  const inventoryKey = 'wilds-simulator-material-counts-v1';
  const storageStatus = document.getElementById('material-storage-status');
  const unlockStatus = document.getElementById('recipe-unlock-status');
  const counts = new Map();

  try {
    for (const [id, count] of Object.entries(JSON.parse(localStorage.getItem(inventoryKey) || '{}') || {})) {
      if (Number.isSafeInteger(count) && count >= 0) counts.set(Number(id), count);
    }
  } catch {
    storageStatus.textContent = '素材の所持数を読み込めませんでした。';
  }
  window.wildsOwnedMaterialCount = id => counts.get(id) ?? null;

  function weaponLink(id) {
    const link = document.createElement('a');
    link.href = `#weapon-recipe-${id}`;
    link.textContent = weaponsById.get(id).name;
    return link;
  }

  function appendRecipe(parent, label, recipe, keyMaterial) {
    const title = document.createElement('p');
    title.textContent = `${label}（${recipe.zenny.toLocaleString('ja-JP')} z）`;
    parent.append(title);
    if (!recipe.materials.length) {
      title.append(' · 素材なし');
      return;
    }
    const list = document.createElement('ul');
    for (const [id, name, quantity] of recipe.materials) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = `../wilds-material-notebook/index.html?item=${id}`;
      link.textContent = name;
      item.append(link, ` ×${quantity}`);
      if (name.normalize('NFKC') === keyMaterial?.normalize('NFKC')) item.append(' · ★ 解放キー素材');
      const owned = document.createElement('label');
      owned.append(' 所持 ');
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.step = '1';
      input.dataset.material = id;
      input.setAttribute('aria-label', `${name}の所持数（${label}）`);
      const balance = document.createElement('span');
      balance.setAttribute('aria-live', 'polite');
      function updateBalance() {
        const count = counts.get(id);
        input.value = count ?? '';
        balance.textContent = count === undefined ? '所持数未入力' :
          count >= quantity ? '必要数あり' : `あと ${quantity - count} 個`;
      }
      input.addEventListener('input', () => {
        const count = input.valueAsNumber;
        if (input.validity.badInput || (input.value !== '' && (!Number.isSafeInteger(count) || count < 0))) return;
        if (input.value === '') counts.delete(id);
        else counts.set(id, count);
        try {
          localStorage.setItem(inventoryKey, JSON.stringify(Object.fromEntries(counts)));
          storageStatus.textContent = '';
        } catch {
          storageStatus.textContent = '素材の所持数を保存できませんでした。';
        }
        for (const peer of rows.querySelectorAll(`input[data-material="${id}"]`)) {
          peer.dispatchEvent(new Event('wilds-material-count-change'));
        }
        if (count > 0) window.wildsUnlocks.recordMaterial(name);
      });
      input.addEventListener('wilds-material-count-change', updateBalance);
      updateBalance();
      owned.append(input);
      item.append(owned, ' ', balance);
      list.append(item);
    }
    parent.append(list);
  }

  function selectedWeapon() {
    const selectedId = location.hash.match(/^#weapon-recipe-(\d+)$/)?.[1];
    return weaponsById.get(Number(selectedId));
  }

  function updateUnlockStatus() {
    const weapon = selectedWeapon();
    if (weapon) {
      const hr = document.getElementById('hr').valueAsNumber;
      unlockStatus.textContent = window.wildsUnlocks.get('weapon', weapon, hr).label;
    }
  }

  function renderRecipes() {
    rows.replaceChildren();
    const weapon = selectedWeapon();
    section.hidden = !weapon;
    if (weapon) {
      const recipe = recipesByWeapon[weapon.id];
      const row = rows.insertRow();
      row.id = `weapon-recipe-${weapon.id}`;
      const name = document.createElement('th');
      name.scope = 'row';
      name.textContent = weapon.name;
      row.append(name);
      row.insertCell().append(recipe.previous === null ? '—' : weaponLink(recipe.previous));
      const branches = row.insertCell();
      if (!recipe.branches.length) branches.textContent = '—';
      for (const id of recipe.branches) {
        if (branches.hasChildNodes()) branches.append(document.createElement('br'));
        branches.append(weaponLink(id));
      }
      const materials = row.insertCell();
      const keyMaterial = window.wildsUnlocks.keyMaterialFor(weapon.id);
      if (recipe.craft) appendRecipe(materials, '生産', recipe.craft, keyMaterial);
      if (recipe.upgrade) appendRecipe(materials, '強化', recipe.upgrade, keyMaterial);
    }
    if (weapon) {
      updateUnlockStatus();
      section.scrollIntoView();
    }
  }

  window.addEventListener('hashchange', renderRecipes);
  document.addEventListener('wilds-unlocks-change', updateUnlockStatus);
  document.getElementById('hr').addEventListener('input', updateUnlockStatus);
  renderRecipes();
}
