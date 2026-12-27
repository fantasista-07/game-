'use strict';

(() => {
  const normalize = text => text.normalize('NFKC').replace(/\s+/g, '');

  function parse(text, allSkills, fallback) {
    const lines = text.split(/\r?\n/).map(line => line.normalize('NFKC').trim()).filter(Boolean);
    const names = allSkills.map(name => [name, normalize(name)])
      .sort((a, b) => b[1].length - a[1].length);
    const name = lines.find(line => /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}・ー]{2,}の護石$/u.test(line));
    const skills = new Map();
    for (const [i, line] of lines.entries()) {
      if (line === name) continue;
      let remaining = normalize(line);
      for (const [name, match] of names) {
        if (!remaining.includes(match)) continue;
        const after = remaining.slice(remaining.indexOf(match) + match.length);
        const level = after.match(/^(?:[.:：-])?(?:Lv[.:：]?)?([1-7])$/i) ||
          (after === '' && normalize(lines[i + 1] || '').match(/^Lv[.:：]?([1-7])$/i));
        if (!skills.has(name) || level) skills.set(name, level ? Number(level[1]) : '');
        remaining = remaining.replace(match, '');
      }
    }
    return {name: name || fallback, skills: [...skills]};
  }

  function loadOcr() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('OCR library unavailable'));
      };
      document.head.append(script);
    });
  }

  function preprocessCanvasForOcr(canvas) {
    const ctx = canvas.getContext('2d');
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      d[i] = d[i + 1] = d[i + 2] = g;
    }
    let min = 255, max = 0, total = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < min) min = d[i];
      if (d[i] > max) max = d[i];
    }
    const range = max - min || 1;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.round((d[i] - min) * 255 / range);
      d[i] = d[i + 1] = d[i + 2] = v;
      total += v;
    }
    if (total / (d.length / 4) < 128) {
      for (let i = 0; i < d.length; i += 4) {
        const v = 255 - d[i];
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  function mount({allSkills, validLevels, commit}) {
    const byId = id => document.getElementById(id);
    const photos = byId('charm-photos');
    const scan = byId('charm-scan');
    const save = byId('charm-import');
    const status = byId('charm-scan-status');
    const list = byId('charm-drafts');
    let drafts = [];

    function field(parent, name, element) {
      const label = document.createElement('label');
      label.append(name, element);
      parent.append(label);
      return element;
    }

    function addDraft(file, url, result, raw) {
      const article = document.createElement('article');
      const fields = document.createElement('div');
      fields.className = 'filters';
      const image = document.createElement('img');
      image.className = 'charm-photo';
      image.src = url;
      image.alt = file.name;
      article.append(image, fields);

      const include = field(fields, '登録する', document.createElement('input'));
      include.type = 'checkbox';
      include.checked = true;
      const name = field(fields, '護石名', document.createElement('input'));
      name.value = result.name;
      name.maxLength = 60;
      const skills = Array.from({length: Math.max(3, result.skills.length)}, (_, i) => {
        const select = field(fields, `スキル${i + 1}`, document.createElement('select'));
        select.add(new Option('なし', ''));
        for (const skill of allSkills) select.add(new Option(skill, skill));
        select.value = result.skills[i]?.[0] || '';
        const level = field(fields, `Lv${i + 1}`, document.createElement('input'));
        level.type = 'number';
        level.min = '1';
        level.max = '7';
        level.value = result.skills[i]?.[1] ?? '';
        return [select, level];
      });
      const slots = [1, 2, 3].map(i => {
        const select = field(fields, `スロット${i}`, document.createElement('select'));
        select.add(new Option('なし', ''));
        for (const [kind, label] of [['weapon', '武器'], ['armor', '防具']]) {
          for (const size of [1, 2, 3]) select.add(new Option(`${label} Lv${size}`, `${kind}:${size}`));
        }
        return select;
      });
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = '読み取りテキスト';
      const text = document.createElement('pre');
      text.style.whiteSpace = 'pre-wrap';
      text.textContent = raw || '文字を読み取れませんでした。写真を見て補ってください。';
      details.append(summary, text);
      article.append(details);
      list.append(article);
      drafts.push({url, article, include, name, skills, slots});
    }

    function clearDrafts() {
      for (const draft of drafts) URL.revokeObjectURL(draft.url);
      drafts = [];
      list.replaceChildren();
      save.hidden = true;
    }

    scan.addEventListener('click', async () => {
      const files = [...photos.files];
      if (!files.length) {
        status.textContent = '写真を選択してください。';
        return;
      }
      if (drafts.length && !window.confirm('編集中の読み取り候補を置き換えますか？')) return;
      clearDrafts();
      scan.disabled = photos.disabled = true;
      status.textContent = '日本語OCRを準備中…';
      let worker;
      try {
        await loadOcr();
        worker = await Tesseract.createWorker('jpn', 1);
        await worker.setParameters({tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT});
      } catch {
        status.textContent = 'OCRを準備できませんでした。写真を見ながら入力できます。';
      }
      const failedNums = [];
      try {
        for (const [i, file] of files.entries()) {
          const url = URL.createObjectURL(file);
          let raw = '';
          status.textContent = `${i + 1}/${files.length}枚目を処理中…`;
          try {
            if (worker) {
              const image = new Image();
              image.src = url;
              await image.decode();
              const canvas = document.createElement('canvas');
              const scale = Math.min(2, 3200 / Math.max(image.naturalWidth, image.naturalHeight));
              canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
              canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
              canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
              preprocessCanvasForOcr(canvas);
              raw = (await worker.recognize(canvas)).data.text;
            }
          } catch {
            // Keep an editable draft for unsupported or unreadable images.
          }
          if (!raw.trim()) failedNums.push(i + 1);
          addDraft(file, url, parse(raw, allSkills, file.name.replace(/\.[^.]+$/, '').slice(0, 60)), raw);
        }
      } finally {
        scan.disabled = photos.disabled = false;
        save.hidden = !drafts.length;
        if (worker) await worker.terminate().catch(() => {});
      }
      const failNote = failedNums.length ? ` 文字取得失敗: ${failedNums.join('・')}枚目。` : '';
      status.textContent = `${drafts.length}件の候補を作成。${failNote} 内容を確認して登録してください。`;
    });

    save.addEventListener('click', () => {
      const selected = drafts.filter(draft => draft.include.checked);
      const rows = selected.map(draft => ({
        name: draft.name.value.trim(),
        skills: draft.skills.filter(([skill]) => skill.value)
          .map(([skill, level]) => [skill.value, level.valueAsNumber]),
        slots: draft.slots.filter(slot => slot.value)
          .map(slot => [slot.value.split(':')[0], Number(slot.value.split(':')[1])]),
      }));
      if (!rows.length) {
        status.textContent = '登録する候補にチェックしてください。';
        return;
      }
      const invalid = rows.findIndex(row => !row.name || row.skills.length === 0 ||
        row.skills.length > 3 || !validLevels(row.skills));
      if (invalid >= 0) {
        status.textContent = `${rows[invalid].name || '名前が空の候補'}の名前・スキル（1〜3種類）・Lvを確認してください。`;
        selected[invalid].article.scrollIntoView({block: 'nearest'});
        return;
      }
      if (!commit(rows)) return;
      for (const draft of selected) {
        URL.revokeObjectURL(draft.url);
        draft.article.remove();
      }
      drafts = drafts.filter(draft => !selected.includes(draft));
      save.hidden = !drafts.length;
      if (!drafts.length) photos.value = '';
      status.textContent = `${rows.length}件の護石を登録しました。`;
    });
  }

  window.wildsCharmOcr = {mount, parse, loadOcr};
})();
