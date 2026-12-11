'use strict';

(() => {
  const labels = {red: '赤', orange: '橙', yellow: '黄', green: '緑', blue: '青', white: '白', purple: '紫'};
  const colors = Object.keys(labels);

  function gauge(weapon, level = 0) {
    if (!weapon?.sharpness) return null;
    const result = {...weapon.sharpness};
    let remaining = Math.max(0, Math.min(5, level)) * 10;
    const top = colors.findLastIndex(color => result[color] > 0);
    if (top < 0 || !remaining) return result;
    const extra = weapon.handicraft || [50];
    for (const [offset, length] of extra.entries()) {
      const color = colors[top + offset];
      if (!remaining || !color) break;
      const amount = Math.min(remaining, length);
      result[color] += amount;
      remaining -= amount;
    }
    return result;
  }

  function render(parent, weapon, level = 0, {compact = false} = {}) {
    const original = gauge(weapon);
    if (!original) return;
    const chart = document.createElement('div');
    chart.className = compact ? 'sharpness-chart sharpness-compact' : 'sharpness-chart';
    const full = gauge(weapon, 5);
    const scale = Math.max(450, Object.values(full).reduce((sum, width) => sum + width, 0));
    function row(name, values) {
      const container = document.createElement('div');
      container.className = 'sharpness-row';
      const label = document.createElement('span');
      label.textContent = name;
      const bar = document.createElement('div');
      bar.className = 'sharpness-bar';
      bar.setAttribute('role', 'img');
      const numbers = colors.filter(color => values[color] > 0).map(color => `${labels[color]} ${values[color]}`);
      bar.setAttribute('aria-label', `${name}、${numbers.join('、')}`);
      bar.title = numbers.join(' ／ ');
      for (const color of colors) {
        if (!values[color]) continue;
        const segment = document.createElement('span');
        segment.className = `sharpness-segment sharpness-${color}`;
        segment.style.flexBasis = `${values[color] / scale * 100}%`;
        segment.setAttribute('aria-hidden', 'true');
        bar.append(segment);
      }
      container.append(label, bar);
      chart.append(container);
      if (!compact) {
        const detail = document.createElement('small');
        detail.textContent = numbers.join(' ／ ');
        chart.append(detail);
      }
    }
    row('素の斬れ味', original);
    if (level > 0) {
      const boosted = gauge(weapon, level);
      const unchanged = colors.every(color => boosted[color] === original[color]);
      row(`匠 Lv${level}${unchanged ? '（変化なし）' : ''}${weapon.handicraft ? '' : '（推定）'}`, boosted);
    }
    parent.append(chart);
  }

  function innate(weapon) {
    return Math.min(5, weapon.skills.filter(([name]) => name === '匠')
      .reduce((sum, [, level]) => sum + level, 0));
  }

  window.wildsSharpness = {gauge, render, innate};
})();
