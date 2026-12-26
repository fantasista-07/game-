'use strict';

(() => {
  const views = [...document.querySelectorAll('[data-view]')];
  const links = [...document.querySelectorAll('[data-page]')];

  function route() {
    const hash = location.hash.slice(1);
    const target = document.getElementById(hash);
    const view = target?.closest('[data-view]') ||
      document.getElementById(hash.startsWith('weapon-recipe-') ? 'compare-view' : 'search-view');
    views.forEach(item => { item.hidden = item !== view; });
    document.getElementById('progress').hidden = ['owned-jewels', 'owned-charms', 'artia-view', 'saved-builds-view', 'skill-list-view', 'monster-list-view', 'upgrade-calc-view', 'account-view', 'gather-view'].includes(view.id);
    links.forEach(link => {
      if (link.dataset.page === view.id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    if (hash && !hash.startsWith('weapon-recipe-')) {
      const navLink = links.find(link => link.hash === location.hash);
      if (navLink) window.scrollTo(0, 0);
      else target?.scrollIntoView();
    }
  }

  window.addEventListener('hashchange', route);
  route();
})();
