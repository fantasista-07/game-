'use strict';

window.wildsJewelOcr = (() => {
  const normalize = value => value.normalize('NFKC').replace(/【/g, '[').replace(/】/g, ']').replace(/\s/g, '');

  function parse(text, jewels) {
    const names = new Map(jewels.map(jewel => [normalize(jewel.name), jewel.name]));
    const lines = text.normalize('NFKC').replace(/【/g, '[').replace(/】/g, ']')
      .split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const rows = new Map();
    let uncertain = 0;
    for (const [index, line] of lines.entries()) {
      const entry = line.match(/^(.*?\[\s*[123]\s*\])\s*(\d{1,2})?$/);
      if (!entry) continue;
      const name = names.get(normalize(entry[1]));
      const count = entry[2] ?? lines[index + 1]?.match(/^\d{1,2}$/)?.[0];
      if (!name || count === undefined || rows.has(name)) {
        uncertain++;
        continue;
      }
      rows.set(name, Number(count));
    }
    const pages = [...new Set(lines.flatMap(line => {
      const match = line.match(/(?:^|[^\d])(\d{1,3})\s*[/／]\s*(\d{1,3})(?!\d)/);
      return match && Number(match[1]) > 0 && Number(match[1]) <= Number(match[2]) ?
        [`${Number(match[1])}/${Number(match[2])}`] : [];
    }))];
    return {rows: [...rows].map(([name, count]) => `${name} ${count}`).join('\n'),
      page: pages.length === 1 ? pages[0] : '', uncertain, count: rows.size};
  }

  function mount(jewels) {
    const get = id => document.getElementById(id);
    const paste = get('jewel-image-paste');
    const preview = get('jewel-image-preview');
    const status = get('jewel-ocr-status');
    const save = get('jewel-bulk-save');
    let busy = false;
    let url;
    paste.addEventListener('beforeinput', event => event.preventDefault());
    paste.addEventListener('paste', async event => {
      event.preventDefault();
      if (busy) return;
      const clipboard = event.clipboardData;
      const imageFile = [...(clipboard?.items || [])].find(item => item.type.startsWith('image/'))?.getAsFile() ||
        [...(clipboard?.files || [])].find(file => file.type.startsWith('image/'));
      if (!imageFile) {
        status.textContent = 'クリップボードから画像を受け取れませんでした。';
        return;
      }
      busy = save.disabled = true;
      const rowsInput = get('jewel-bulk');
      const pageInput = get('jewel-page');
      rowsInput.value = pageInput.value = '';
      status.textContent = '装飾品とページ番号を読み取り中…';
      let worker;
      try {
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(imageFile);
        preview.src = url;
        preview.hidden = false;
        await preview.decode();
        const canvas = document.createElement('canvas');
        const width = Math.round(preview.naturalWidth * 0.63);
        const height = preview.naturalHeight;
        const scale = Math.min(1, 2400 / height);
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        canvas.getContext('2d').drawImage(preview, 0, 0, width, height, 0, 0, canvas.width, canvas.height);
        await window.wildsCharmOcr.loadOcr();
        worker = await window.Tesseract.createWorker('jpn', 1);
        await worker.setParameters({tessedit_pageseg_mode: window.Tesseract.PSM.SPARSE_TEXT});
        const result = parse((await worker.recognize(canvas)).data.text, jewels);
        rowsInput.value = result.rows;
        pageInput.value = result.page;
        status.textContent = `${result.count}種類を読み取りました。${result.page ? `ページ ${result.page}。` : 'ページ番号は未検出です。'}写真と照らし合わせ、抜け・誤読を修正してから保存してください。`;
      } catch {
        status.textContent = '画像を解析できませんでした。表示された画像を見ながら入力できます。';
      } finally {
        busy = save.disabled = false;
        if (worker) await worker.terminate().catch(() => {});
      }
    });
  }
  return {mount, parse};
})();
