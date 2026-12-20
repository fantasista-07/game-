'use strict';

// Replaces a <select> with a searchable categorized combobox.
// The original <select> is kept hidden and stays in sync for form reading.
// Returns { refresh } — call refresh() after programmatic select.value changes.
window.mountSkillCombo = function mountSkillCombo(select) {
  const cats = window.wildsSkillCategories || {};
  const catLabel = window.wildsSkillCategoryLabel || {};
  const CAT_ORDER = [1, 2, 3, 4, 5, null];

  // ── wrapper ──────────────────────────────────────────────────
  const wrap = document.createElement('span');
  wrap.className = 'skill-combo';
  select.parentNode.insertBefore(wrap, select);
  wrap.append(select);
  select.style.display = 'none';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'skill-combo-input';
  input.autocomplete = 'off';
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-haspopup', 'listbox');
  wrap.prepend(input);

  const listbox = document.createElement('div');
  listbox.className = 'skill-combo-listbox';
  listbox.setAttribute('role', 'listbox');
  listbox.hidden = true;
  document.body.append(listbox); // appended to body to escape overflow:hidden ancestors

  // ── helpers ──────────────────────────────────────────────────
  function syncFromSelect() {
    const opt = select.options[select.selectedIndex];
    input.value = (!opt?.value) ? '' : opt.value; // show skill name (= opt.value here)
  }

  function positionListbox() {
    const rect = input.getBoundingClientRect();
    const lh = Math.min(300, window.innerHeight - rect.bottom - 8);
    listbox.style.cssText = `left:${rect.left + scrollX}px;top:${rect.bottom + scrollY + 2}px;width:${Math.max(rect.width, 220)}px;max-height:${lh}px`;
  }

  function buildList(filter) {
    listbox.replaceChildren();
    const f = filter.normalize('NFKC').toLowerCase();

    // "なし" item
    const noneEl = makeItem('', '（なし）');
    if (!select.value) noneEl.classList.add('selected');
    listbox.append(noneEl);

    const groups = Object.fromEntries(CAT_ORDER.map(c => [c, []]));
    for (const opt of select.options) {
      if (!opt.value) continue;
      if (f && !opt.value.normalize('NFKC').toLowerCase().includes(f) &&
              !opt.text.normalize('NFKC').toLowerCase().includes(f)) continue;
      const c = cats[opt.value] ?? null;
      groups[c].push(opt);
    }

    for (const c of CAT_ORDER) {
      if (!groups[c].length) continue;
      if (!f && (c !== null)) {
        const hdr = document.createElement('div');
        hdr.className = 'skill-combo-group';
        hdr.textContent = catLabel[c] || 'その他';
        listbox.append(hdr);
      } else if (!f && c === null && groups[null].length) {
        const hdr = document.createElement('div');
        hdr.className = 'skill-combo-group';
        hdr.textContent = 'その他';
        listbox.append(hdr);
      }
      for (const opt of groups[c]) {
        const el = makeItem(opt.value, opt.value); // show skill name only
        if (opt.value === select.value) el.classList.add('selected');
        listbox.append(el);
      }
    }

    if (!listbox.querySelector('.skill-combo-item')) {
      const emp = document.createElement('div');
      emp.className = 'skill-combo-empty';
      emp.textContent = '該当なし';
      listbox.append(emp);
    }
  }

  function makeItem(value, text) {
    const el = document.createElement('div');
    el.className = 'skill-combo-item';
    el.dataset.value = value;
    el.textContent = text;
    return el;
  }

  function open() {
    positionListbox();
    buildList('');
    listbox.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      listbox.querySelector('.selected')?.scrollIntoView({block: 'nearest'});
    });
  }

  function close() {
    listbox.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    syncFromSelect();
  }

  function pick(value) {
    if (value !== select.value) {
      select.value = value;
      select.dispatchEvent(new Event('change', {bubbles: true}));
    }
    syncFromSelect();
    close();
  }

  // ── events ───────────────────────────────────────────────────
  input.addEventListener('focus', () => { input.select(); open(); });
  input.addEventListener('input', () => { buildList(input.value); positionListbox(); listbox.hidden = false; });
  input.addEventListener('blur', () => { setTimeout(() => { if (document.activeElement !== listbox) close(); }, 150); });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { close(); input.blur(); }
    else if (e.key === 'Enter') {
      const first = listbox.querySelector('.skill-combo-item');
      if (first) pick(first.dataset.value);
    }
  });

  listbox.addEventListener('mousedown', e => {
    const item = e.target.closest('.skill-combo-item');
    if (!item) return;
    e.preventDefault();
    pick(item.dataset.value);
  });
  listbox.addEventListener('touchend', e => {
    const item = e.target.closest('.skill-combo-item');
    if (!item) return;
    e.preventDefault();
    pick(item.dataset.value);
  });

  // Reposition on scroll/resize
  window.addEventListener('scroll', () => { if (!listbox.hidden) positionListbox(); }, {passive: true});
  window.addEventListener('resize', () => { if (!listbox.hidden) positionListbox(); });

  // Close when clicking outside
  document.addEventListener('mousedown', e => {
    if (!wrap.contains(e.target) && !listbox.contains(e.target)) {
      if (!listbox.hidden) close();
    }
  });

  syncFromSelect();
  return {
    refresh: syncFromSelect,
    destroy() { listbox.remove(); wrap.replaceWith(select); },
  };
};
