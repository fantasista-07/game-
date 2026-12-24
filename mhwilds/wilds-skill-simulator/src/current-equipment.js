'use strict';

window.wildsCurrentEquipment = {
  mount({weapons, armor, jewels, parts, partNames, getCharms, describeBuild, setBaseline}) {
    const editor = document.getElementById('current-equipment');
    const form = document.getElementById('current-equipment-form');
    const fields = document.getElementById('current-equipment-fields');
    const sorted = items => [...items].sort((a, b) => a.name.localeCompare(b.name, 'ja'));

    function setup(label, items, kind, optional = false) {
      const row = document.createElement('p');
      row.className = 'filters';
      const name = document.createElement('label');
      const select = document.createElement('select');
      select.required = !optional;
      name.append(label, select);
      const slotFields = document.createElement('span');
      slotFields.className = 'filters';
      fields.append(row);
      row.append(name, slotFields);
      const options = () => sorted(typeof items === 'function' ? items() : items);
      function refreshOptions() {
        const value = select.value;
        const candidates = options();
        const placeholder = optional ? 'なし' : candidates.length ? '選択してください' : '該当する装備なし';
        select.replaceChildren(new Option(placeholder, ''),
          ...candidates.map(item => new Option(item.name, item.id)));
        if ([...select.options].some(option => option.value === value)) select.value = value;
      }
      refreshOptions();
      const item = () => options().find(gear => String(gear.id) === select.value);
      let slots = [];
      let slotItem;
      function refreshSlots() {
        slotFields.replaceChildren();
        slotItem = item();
        slots = (slotItem?.slots || []).map(slot => {
          const [type, size] = kind ? [kind, slot] : slot;
          const slotLabel = document.createElement('label');
          const picker = document.createElement('select');
          picker.add(new Option('空き', ''));
          for (const jewel of sorted(jewels.filter(jewel => jewel.kind === type && jewel.slot <= size))) {
            picker.add(new Option(jewel.name, jewel.id));
          }
          slotLabel.append(`${type === 'weapon' ? '武器用' : '防具用'} Lv${size}`, picker);
          slotFields.append(slotLabel);
          return {kind: type, size, picker};
        });
      }
      select.addEventListener('change', refreshSlots);
      return {
        item,
        decorations: () => slots.filter(slot => slot.picker.value).map(({kind, size, picker}) =>
          ({kind, size, jewel: jewels.find(jewel => String(jewel.id) === picker.value)})),
        refresh() {
          refreshOptions();
          if (slotItem !== item()) refreshSlots();
        },
      };
    }

    document.getElementById('current-equipment-link').addEventListener('click', () => {
      editor.open = true;
    });

    let rows;
    editor.addEventListener('toggle', () => {
      if (!editor.open) return;
      if (rows) {
        rows.at(-1).refresh();
        return;
      }
      const mainKind = document.getElementById('kind');
      const weaponKind = document.createElement('select');
      weaponKind.id = 'current-weapon-kind';
      weaponKind.add(new Option('すべての武器種', ''));
      for (const option of mainKind.options) {
        weaponKind.add(new Option(option.textContent, option.value));
      }
      weaponKind.value = mainKind.value;
      const query = document.createElement('input');
      query.id = 'current-weapon-query';
      query.type = 'search';
      query.placeholder = '武器名の一部で検索';
      const kindLabel = document.createElement('label');
      const queryLabel = document.createElement('label');
      kindLabel.append('武器種', weaponKind);
      queryLabel.append('武器名で絞る', query);
      const filters = document.createElement('div');
      filters.className = 'filters';
      filters.append(kindLabel, queryLabel);
      fields.append(filters);

      const normalize = text => text.normalize('NFKC').trim().toLowerCase();
      const weaponRow = setup('武器', () => {
        const name = normalize(query.value);
        return weapons.filter(weapon =>
          (!weaponKind.value || weapon.kind === weaponKind.value) && normalize(weapon.name).includes(name));
      }, 'weapon');
      weaponKind.addEventListener('change', weaponRow.refresh);
      query.addEventListener('input', weaponRow.refresh);
      rows = [
        weaponRow,
        ...parts.map((part, index) => setup(partNames[index], armor.filter(piece => piece.kind === part), 'armor')),
        setup('護石', getCharms, null, true),
      ];
    });

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!rows) return;
      const [weapon, ...equipment] = rows.map(row => row.item());
      const charm = equipment.pop();
      if (!weapon || equipment.some(piece => !piece)) return;
      const decorations = rows.flatMap(row => row.decorations());
      const counts = new Map();
      for (const {jewel} of decorations) counts.set(jewel.id, (counts.get(jewel.id) || 0) + 1);
      const defense = equipment.reduce((sum, piece) => sum + piece.defense, 0);
      const candidate = describeBuild(weapon, {pieces: equipment, charm, decorations, defense}, counts);
      setBaseline(candidate);

      // 結果パネルにスキル・防御力を表示
      const resultPanel = document.getElementById('current-equipment-result');
      if (!resultPanel) return;
      resultPanel.hidden = false;
      resultPanel.replaceChildren();

      // 防御力行
      const defP = document.createElement('p');
      defP.style.cssText = 'margin:.2rem 0 .5rem;font-size:.9rem';
      defP.textContent = `防御力 ${candidate.defense}（強化後最大 ${candidate.maxDefense}）`;
      resultPanel.append(defP);

      // 装備一覧
      const partNames = ['頭', '胴', '腕', '腰', '脚'];
      const equipLines = [
        `武器：${candidate.weapon.name}`,
        ...candidate.parts.map((p, i) => `${partNames[i]}：${p.name}`),
        `護石：${candidate.charm?.name || 'なし'}`,
      ];
      const equipP = document.createElement('p');
      equipP.style.cssText = 'font-size:.8rem;color:#666;margin:.2rem 0 .6rem;line-height:1.6';
      equipP.textContent = equipLines.join('　');
      resultPanel.append(equipP);

      // 合計スキル
      const skillEntries = Object.entries(candidate.skills).sort((a, b) => b[1] - a[1]);
      if (skillEntries.length) {
        const skillTitle = document.createElement('p');
        skillTitle.style.cssText = 'font-size:.85rem;font-weight:650;margin:.3rem 0 .2rem';
        skillTitle.textContent = '合計スキル';
        resultPanel.append(skillTitle);
        const ul = document.createElement('ul');
        ul.className = 'build-skill-list';
        for (const [name, level] of skillEntries) {
          const li = document.createElement('li');
          li.textContent = `${name} Lv${level}`;
          ul.append(li);
        }
        resultPanel.append(ul);
      } else {
        const noSkill = document.createElement('p');
        noSkill.textContent = 'スキルなし';
        noSkill.style.cssText = 'font-size:.85rem;color:#888;margin:.2rem 0';
        resultPanel.append(noSkill);
      }
    });
  },
};
