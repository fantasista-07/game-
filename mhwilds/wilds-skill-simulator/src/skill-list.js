'use strict';

{
  let initialized = false;

  function init() {
    if (initialized) return;
    initialized = true;

    const container = document.getElementById('skill-list-content');
    if (!container) return;

    const skillData = window.wildsSkillData || {};
    const cats = window.wildsSkillCategories || {};
    const catLabels = window.wildsSkillCategoryLabel || {1: '火力系', 2: '防御系', 3: '採取・ユーティリティ'};
    const caps = window.wildsEquipment?.caps || {};

    const groups = new Map([[1, []], [2, []], [3, []], [4, []], [0, []]]);
    for (const name of Object.keys(skillData)) {
      const ranks = skillData[name]?.[1] || [];
      const cat = ranks.some(rank => rank[3]) ? 4 : cats[name] || 0;
      const arr = groups.get(cat) || groups.get(0);
      arr.push(name);
    }

    const catDescriptions = {
      1: '攻撃力・会心率・属性値など火力に関わるスキル',
      2: '防御力・耐性・体力など生存に関わるスキル',
      3: '採取量・移動・補助・ユーティリティ系のスキル',
      4: '装備部位数で発動する効果と、その発動名',
    };

    for (const [cat, skills] of groups) {
      if (!skills.length) continue;
      skills.sort((a, b) => a.localeCompare(b, 'ja'));

      const section = document.createElement('section');
      const h2 = document.createElement('h2');
      h2.textContent = cat === 4 ? 'シリーズスキル・グループスキル' : catLabels[cat] || 'その他';
      const desc = document.createElement('p');
      desc.className = 'hint';
      desc.textContent = catDescriptions[cat] || '';
      section.append(h2, desc);

      const tableWrap = document.createElement('div');
      tableWrap.className = 'scroll';
      const table = document.createElement('table');
      const thead = table.createTHead();
      const hrow = thead.insertRow();
      for (const h of ['スキル名', cat === 4 ? '最大必要部位数' : '最大Lv', '効果']) {
        const th = document.createElement('th');
        th.textContent = h;
        hrow.append(th);
      }
      const tbody = table.createTBody();

      for (const name of skills) {
        const [description, ranks] = skillData[name] || [];
        const regularRanks = ranks?.filter(r => !r[3]) || [];
        const setRanks = ranks?.filter(r => r[3]) || [];
        const maxLevel = setRanks.length && !regularRanks.length
          ? `${Math.max(...setRanks.map(r => r[3]))}部位`
          : caps[name] ? `Lv${caps[name]}` : regularRanks.length ? `Lv${regularRanks.length}` : '—';

        const row = tbody.insertRow();

        const nameCell = row.insertCell();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'skill-link';
        btn.textContent = name;
        btn.addEventListener('click', () => window.wildsSkillDetails?.show?.(name, null));
        nameCell.append(btn);

        const lvCell = row.insertCell();
        lvCell.textContent = maxLevel;
        lvCell.style.cssText = 'white-space:nowrap;text-align:center';

        const effectCell = row.insertCell();
        effectCell.style.fontSize = '.88rem';
        if (description) {
          const p = document.createElement('p');
          p.style.cssText = 'margin:0 0 .35rem;color:#333';
          p.textContent = description;
          effectCell.append(p);
        }
        if (ranks?.length) {
          const dl = document.createElement('dl');
          dl.style.cssText = 'margin:0;display:grid;grid-template-columns:max-content 1fr;gap:.1rem .55rem';
          for (const [level, rankName, rankEffect, pieces] of ranks) {
            const dt = document.createElement('dt');
            dt.style.cssText = 'font-weight:650;white-space:nowrap;color:#19362e';
            dt.textContent = pieces ? [rankName, `${pieces}部位`].filter(Boolean).join('（') + (rankName ? '）' : '') : (rankName || `Lv${level}`);
            const dd = document.createElement('dd');
            dd.style.cssText = 'margin:0;color:#444';
            dd.textContent = rankEffect || '—';
            dl.append(dt, dd);
          }
          effectCell.append(dl);
        }
        if (!description && !ranks?.length) {
          effectCell.textContent = '詳細データがありません。';
          effectCell.style.color = '#999';
        }
      }

      tableWrap.append(table);
      section.append(tableWrap);
      container.append(section);
    }
  }

  window.addEventListener('hashchange', () => {
    if (location.hash === '#skill-list') init();
  });
  window.addEventListener('load', () => {
    if (location.hash === '#skill-list') init();
  });
}
