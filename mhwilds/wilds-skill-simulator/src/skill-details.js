'use strict';

{
  const dialog = document.getElementById('skill-detail');
  const title = document.getElementById('skill-detail-title');
  const effect = document.getElementById('skill-detail-effect');
  const data = new Map(Object.entries(window.wildsSkillData));

  function show(name, activeLevel) {
    title.textContent = name;
    effect.replaceChildren();
    const [description, ranks] = data.get(name) || [];
    const intro = document.createElement('p');
    intro.textContent = description || (ranks?.length ? '' : '詳細データがありません。');
    if (intro.textContent) effect.append(intro);
    if (ranks?.length) {
      const list = document.createElement('dl');
      for (const [level, rankName, rankEffect, pieces] of ranks) {
        const heading = document.createElement('dt');
        heading.textContent = [
          pieces ? `${pieces}部位` : `Lv${level}`,
          rankName,
          level === activeLevel ? '選択した構成のLv' : null,
        ].filter(Boolean).join(' · ');
        const detail = document.createElement('dd');
        detail.textContent = rankEffect || '効果の詳細データがありません。';
        list.append(heading, detail);
      }
      effect.append(list);
    }
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function link(name, level) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'skill-link';
    button.textContent = `${name} Lv${level}`;
    button.addEventListener('click', () => show(name, level));
    return button;
  }

  function appendActive(parent, skills, headingTag) {
    const heading = document.createElement(headingTag);
    heading.textContent = '発動スキル';
    parent.append(heading);
    const list = document.createElement('ul');
    list.className = 'build-skill-list';
    for (const [name, level] of Object.entries(skills)) {
      if (level <= 0) continue;
      const item = document.createElement('li');
      item.append(link(name, level));
      list.append(item);
    }
    if (list.children.length) parent.append(list);
    else {
      const empty = document.createElement('p');
      empty.textContent = 'なし';
      parent.append(empty);
    }
  }

  window.wildsSkillDetails = {link, appendActive, show};
}
