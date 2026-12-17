'use strict';

window.wildsJewelOcr = (() => {
  const VERSION = 46;
  const normalize = value => value.normalize('NFKC').replace(/【/g, '[').replace(/】/g, ']').replace(/\s/g, '');

  function parse(text, jewels, {allowNoBracket = true} = {}) {
    const names = new Map(jewels.map(jewel => [normalize(jewel.name), jewel.name]));
    const lines = text.normalize('NFKC').replace(/【/g, '[').replace(/】/g, ']').replace(/}/g, ']')
      .split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const rows = new Map();
    let uncertain = 0;
    for (const [index, line] of lines.entries()) {
      // \]? — OCR often reads 】 as 1, so 耐爆珠[1] becomes 耐爆珠[11;
      // making the bracket optional turns that extra 1 into the count digit.
      // Also try joining with the next line when PSM splits name and bracket apart.
      let combined = line;
      if (!/\[/.test(line) && lines[index + 1]?.startsWith('[')) {
        combined = line + lines[index + 1];
      }
      const entry = combined.match(/^(.*?\[\s*[123]\s*\]?)\s*(\d{1,2})?$/);
      // No '[' found — 【 may have been OCR'd as '1'. Try matchName directly.
      // Also try stripping trailing digits so '閃光珠1 3' → '閃光珠1' → matchName finds tier.
      if (!entry && !/\[/.test(combined) && allowNoBracket) {
        const stripped = combined.replace(/\s*\d{1,2}\s*$/, '');
        const direct = matchName(combined, jewels) ?? (stripped !== combined ? matchName(stripped, jewels) : undefined);
        if (direct && !rows.has(direct)) {
          // Prefer last single non-zero digit as count; fall back to 2 digits (e.g. count 10).
          const s1 = combined.match(/(\d)\s*$/)?.[1];
          const s2 = combined.match(/(\d{2})\s*$/)?.[1];
          const c = (s1 && Number(s1) > 0) ? s1 : (s2 ?? '1');
          rows.set(direct, Number(c));
        }
        uncertain++;
        continue;
      }
      if (!entry) continue;
      const name = names.get(normalize(entry[1])) ?? matchName(entry[1], jewels);
      const count = entry[2] ?? lines[index + 1]?.match(/^\d{1,2}$/)?.[0] ?? '1';
      if (!name || rows.has(name)) {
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
      rowsMap: rows, page: pages.length === 1 ? pages[0] : '', uncertain, count: rows.size};
  }

  function crop(image, x, y, width, height, scale = 3) {
    const canvas = document.createElement('canvas');
    const padding = 12;
    // Coordinates are relative to a 487 × 650 reference view of the photographed BOX.
    canvas.width = width * scale + 2 * padding;
    canvas.height = height * scale + 2 * padding;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, x * image.naturalWidth / 487, y * image.naturalHeight / 650,
      width * image.naturalWidth / 487, height * image.naturalHeight / 650,
      padding, padding, width * scale, height * scale);
    return canvas;
  }

  function isolateText(canvas, threshold) {
    const output = document.createElement('canvas');
    output.width = canvas.width;
    output.height = canvas.height;
    const ctx = output.getContext('2d');
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    for (let y = 12; y < canvas.height - 12; y++) {
      for (let x = 12; x < canvas.width - 12; x++) {
        const i = (y * canvas.width + x) * 4;
        const [r, g, b] = [pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]];
        const text = threshold === 'cool' ? b > 140 && b >= r - 8 && b >= g - 20 :
          threshold === 'neutral' ? Math.min(r, g, b) > 135 && Math.max(r, g, b) - Math.min(r, g, b) < 85 :
          0.299 * r + 0.587 * g + 0.114 * b > threshold;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = text ? 0 : 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return output;
  }

  function levenshtein(a, b) {
    const dp = Array.from({length: a.length + 1}, (_, i) =>
      Array.from({length: b.length + 1}, (_, j) => i + j));
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] :
          1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    return dp[a.length][b.length];
  }

  function matchName(text, jewels, {registeredSet, detectedSet} = {}) {
    // 「 is iOS misread of 【; 上 is iOS misread of 1 in size position
    const value = normalize(text).replace(/[({「]/g, '[').replace(/[•·]/g, '・').replace(/球/g, '珠');
    const stemClass = '[\\p{Script=Han}\\p{Script=Katakana}\\p{Script=Hiragana}ー・]+珠';
    const candidate = value.match(new RegExp(`(${stemClass})[^\\[]*\\[+([123上])`, 'u')) ??
      value.match(new RegExp(`^(${stemClass})[^0-9]{0,2}([123上])[^0-9]{0,2}$`, 'u'));
    if (!candidate) return;
    const [, stem, rawSize] = candidate;
    const size = rawSize === '上' ? '1' : rawSize;
    const entries = jewels.flatMap(jewel => {
      const entry = normalize(jewel.name).match(/^(.*?珠)(?:I{1,3})?\[([123])\]$/);
      return entry && entry[2] === size ? [{stem: entry[1], name: jewel.name}] : [];
    });
    const exact = entries.filter(e => e.stem === stem);
    if (exact.length === 1) return exact[0].name;
    const ctx = (registeredSet || detectedSet) ?
      (e => !registeredSet?.has(e.name) && !detectedSet?.has(e.name)) : null;
    if (stem.length >= 3) {
      const fuzzy = entries.filter(e => levenshtein(e.stem, stem) <= 1);
      if (fuzzy.length === 1) return fuzzy[0].name;
      // Disambiguation: if ambiguous, exclude already-registered or already-detected items
      if (fuzzy.length > 1 && ctx) {
        const unaccounted = fuzzy.filter(ctx);
        if (unaccounted.length === 1) return unaccounted[0].name;
      }
    }
    // Longer OCR stems (4+ chars) allow one extra edit — iOS garbles kanji into 2 chars
    if (stem.length >= 4) {
      const fuzzy2 = entries.filter(e => levenshtein(e.stem, stem) <= 2);
      if (fuzzy2.length === 1) return fuzzy2[0].name;
      if (fuzzy2.length > 1 && ctx) {
        const unaccounted = fuzzy2.filter(ctx);
        if (unaccounted.length === 1) return unaccounted[0].name;
      }
    }
  }

  // Returns fuzzy candidate names for partially-recognized OCR text (for display only).
  function getCandidates(text, jewels) {
    const value = normalize(text).replace(/[({「]/g, '[').replace(/[•·]/g, '・').replace(/球/g, '珠');
    const stemClass = '[\\p{Script=Han}\\p{Script=Katakana}\\p{Script=Hiragana}ー・]+珠';
    const cand = value.match(new RegExp(`(${stemClass})[^\\[]*\\[+([123上])`, 'u')) ??
      value.match(new RegExp(`^(${stemClass})[^0-9]{0,2}([123上])[^0-9]{0,2}$`, 'u'));
    if (!cand) return [];
    const [, stem, rawSize] = cand;
    const size = rawSize === '上' ? '1' : rawSize;
    const entries = jewels.flatMap(j => {
      const e = normalize(j.name).match(/^(.*?珠)(?:I{1,3})?\[([123])\]$/);
      return e && e[2] === size ? [{stem: e[1], name: j.name}] : [];
    });
    if (stem.length >= 3) {
      const fuzzy = entries.filter(e => levenshtein(e.stem, stem) <= 1);
      if (fuzzy.length > 0) return fuzzy.map(e => e.name);
    }
    if (stem.length >= 4) {
      const fuzzy2 = entries.filter(e => levenshtein(e.stem, stem) <= 2);
      if (fuzzy2.length > 0) return fuzzy2.map(e => e.name);
    }
    return [];
  }


  async function recognizeWithGemini(image, jewels, apiKey, modelName = 'gemini-3.5-flash-lite') {
    const sc = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(image.naturalWidth * sc);
    c.height = Math.round(image.naturalHeight * sc);
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
    const base64 = c.toDataURL('image/jpeg', 0.92).split(',')[1];
    const prompt = 'この画像はモンスターハンターワイルズ（Switch 2）の装飾品BOX画面です。左側のリストに表示されている装飾品を全て読み取ってください。装飾品名は「研磨珠【１】」「匠珠Ⅱ【２】」「研鑽珠【１】」「閃光珠【１】」などの形式で、【】内の数字はスロットサイズ、Ⅱ/Ⅲは強化段階を示します。各行右端の数字が所持数です。リストの全項目を返してください。';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
      {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          contents: [{parts: [
            {inlineData: {mimeType: 'image/jpeg', data: base64}},
            {text: prompt}
          ]}],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {type: 'ARRAY', items: {
              type: 'OBJECT',
              properties: {name: {type: 'STRING'}, count: {type: 'INTEGER'}},
              required: ['name', 'count']
            }}
          }
        })
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`Gemini ${res.status}: ${err?.error?.message ?? res.statusText}`);
    }
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Gemini: レスポンスが空です');
    const items = JSON.parse(text);
    const rows = new Map();
    for (const item of items) {
      if (!item?.name) continue;
      const jewel = jewels.find(j => j.name === item.name) ??
        jewels.find(j => normalize(j.name) === normalize(item.name));
      const name = jewel?.name ?? matchName(item.name, jewels);
      if (name) rows.set(name, (rows.get(name) || 0) + Math.max(1, item.count | 0));
    }
    return {
      rows: [...rows].map(([n, cnt]) => `${n} ${cnt}`).join('\n'),
      rowsMap: rows, count: rows.size, page: '',
      rowData: null, unpositioned: null, source: 'gemini'
    };
  }

  const portraitLayouts = [
    {page: [187, 556, 42, 28], name: [127, 106, 92, 18], count: [270, 121, 24, 20], step: 37.55},
    {page: [110, 508, 32, 18], name: [65, 134, 100, 16], count: [180, 149, 19, 15], step: 30.8},
    {page: [95, 578, 40, 27], name: [52, 121, 83, 19], count: [187, 139, 23, 23], step: 37.6, nameDrift: -1.1},
    {page: [118, 546, 35, 22], name: [61, 118, 89, 19], count: [196, 135, 20, 18], step: 35.5, nameDrift: 0.6, countThreshold: 175},
  ];

  function cropLandscape(image, x, y, width, height, scale = 3) {
    const canvas = document.createElement('canvas');
    const padding = 12;
    // Coordinates are relative to a 1920×1080 reference (Switch 2 screenshot).
    canvas.width = width * scale + 2 * padding;
    canvas.height = height * scale + 2 * padding;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, x * image.naturalWidth / 1920, y * image.naturalHeight / 1080,
      width * image.naturalWidth / 1920, height * image.naturalHeight / 1080,
      padding, padding, width * scale, height * scale);
    return canvas;
  }

  function normalizePanel(canvas) {
    // Scale up panel brightness when in-game scene is unusually dark (e.g. dim backgrounds).
    // Finds 98th-percentile brightness; if < 150, scales all pixels so that value maps to 200.
    // Returns original p98 for diagnostic.
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = img.data;
    const hist = new Uint32Array(256);
    for (let i = 0; i < data.length; i += 4)
      hist[Math.round((data[i] + data[i+1] + data[i+2]) / 3)]++;
    const total = data.length / 4;
    let cum = 0, p98 = 255;
    for (let v = 255; v >= 0; v--) { cum += hist[v]; if (cum >= total * 0.02) { p98 = v; break; } }
    if (p98 >= 20 && p98 < 150) {
      const scale = 200 / p98;
      for (let i = 0; i < data.length; i += 4) {
        data[i]   = Math.min(255, data[i]   * scale | 0);
        data[i+1] = Math.min(255, data[i+1] * scale | 0);
        data[i+2] = Math.min(255, data[i+2] * scale | 0);
      }
      ctx.putImageData(img, 0, 0);
    }
    return p98;
  }

  async function recognizeLandscape(image, jewels, namesWorker, getRegistered = () => []) {
    const {PSM} = window.Tesseract;
    const sc = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));

    // Full-image plain canvas (no willReadFrequently), same as charm-ocr.
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = Math.round(image.naturalWidth * sc);
    fullCanvas.height = Math.round(image.naturalHeight * sc);
    fullCanvas.getContext('2d').drawImage(image, 0, 0, fullCanvas.width, fullCanvas.height);

    // Pre-crop to the left panel (x=15–270, y=120–940 in 1920×1080 coords).
    // Height 820 covers all 12 item rows (items 11–12 sit near y=820–880).
    // Avoids the {rectangle} parameter, which appears unreliable on iOS Safari.
    const panelX = Math.round(15 * sc), panelY = Math.round(120 * sc);
    const panelW = Math.round(255 * sc), panelH = Math.round(820 * sc);
    const panelCanvas = document.createElement('canvas');
    panelCanvas.width = panelW * 2;
    panelCanvas.height = panelH * 2;
    panelCanvas.getContext('2d').drawImage(fullCanvas, panelX, panelY, panelW, panelH, 0, 0, panelW * 2, panelH * 2);
    // Normalize brightness if panel is dark (e.g. dim in-game scene background).
    const panelP98 = normalizePanel(panelCanvas);

    // Accumulate items from multiple thresholds — different rows show up at different
    // threshold values (e.g. 環境珠 only appears at 140, 耐爆珠 best at 150).
    const allRows = new Map();
    let page = '';
    const thrLog = [];
    for (const psm of [PSM.SINGLE_COLUMN, PSM.SPARSE_TEXT]) {
      await namesWorker.setParameters({tessedit_pageseg_mode: psm});
      // SPARSE_TEXT at lower thresholds produces too much noise — restrict to 150 only.
      // Also disable no-bracket fallback for SPARSE_TEXT to prevent false positives
      // from noise matching valid jewel names.
      const isSparse = psm === PSM.SPARSE_TEXT;
      for (const thr of isSparse ? [150] : [150, 145, 130, 120]) {
        const src = isolateText(panelCanvas, thr);
        const text = (await namesWorker.recognize(src)).data.text.trim();
        if (!text) { thrLog.push(`${isSparse ? 'S' : 'C'}${thr}:空`); continue; }
        const before = allRows.size;
        const r = parse(text, jewels, {allowNoBracket: !isSparse});
        for (const [name, count] of r.rowsMap) {
          if (!allRows.has(name)) allRows.set(name, count);
        }
        if (!page && r.page) page = r.page;
        thrLog.push(`${isSparse ? 'S' : 'C'}${thr}:+${allRows.size - before}`);
        if (allRows.size >= 12 && page) break;
      }
      if (allRows.size >= 12 && page) break;
    }
    // Per-row fallback: if main scan still missed items, isolate each of the 12 rows and
    // re-scan with SINGLE_LINE mode. This eliminates inter-row noise and lets Tesseract
    // focus on one line — critical for high-stroke kanji like 鑽 (23 strokes) in 研鑽珠.
    const rowData = [];
    if (allRows.size < 12) {
      await namesWorker.setParameters({tessedit_pageseg_mode: PSM.SINGLE_LINE});
      const ROW_H = 47;  // row height in 1920×1080 coords
      const ROW_Y0 = 25; // first row top in panel 1× coords (y=145-120)
      const iconW = Math.round(65 * sc * 2); // skip item icon area (x=15–80 in full image)
      for (let row = 0; row < 12; row++) {
        if (allRows.size >= 12) break;
        const rowY = Math.round((ROW_Y0 + row * ROW_H) * sc * 2);
        const rowH = Math.round(ROW_H * sc * 2);
        if (rowY + rowH > panelCanvas.height) break;
        const rowCanvas = document.createElement('canvas');
        rowCanvas.width = panelCanvas.width - iconW;
        rowCanvas.height = rowH;
        rowCanvas.getContext('2d').drawImage(panelCanvas, iconW, rowY, rowCanvas.width, rowH, 0, 0, rowCanvas.width, rowCanvas.height);
        let rowRaw = '';
        let rowMatched = false;
        let rowName = null, rowCount = 1;
        const rowTexts = [];
        for (const thr of [150, 130, 110]) {
          const src = isolateText(rowCanvas, thr);
          const text = (await namesWorker.recognize(src)).data.text.trim();
          rowTexts.push(text);
          if (!rowRaw && text) rowRaw = text.replace(/\s+/g, '').slice(0, 12);
          // Strict parse: no no-bracket fallback to avoid false positives from noise
          const r = parse(text, jewels, {allowNoBracket: false});
          const name = [...r.rowsMap.keys()][0];
          if (name) {
            rowName = name;
            rowCount = [...r.rowsMap.values()][0] ?? 1;
            if (!allRows.has(name)) {
              allRows.set(name, rowCount);
              thrLog.push(`行${row}@${thr}:${name.replace(/【.*】/, '')}`);
            }
            rowMatched = true;
            break;
          }
        }
        if (!rowMatched) {
          // Disambiguation pass: when fuzzy matching is ambiguous, use registration context
          // to exclude items already registered (on other pages) and narrow to 1 candidate.
          const registered = getRegistered();
          if (registered.length > 0) {
            const registeredSet = new Set(registered);
            const detectedSet = new Set(allRows.keys());
            for (const text of rowTexts) {
              const name = matchName(text, jewels, {registeredSet, detectedSet});
              if (name && !allRows.has(name)) {
                allRows.set(name, 1);
                rowName = name;
                rowCount = 1;
                thrLog.push(`行${row}@曖昧:${name.replace(/【.*】/, '')}`);
                rowMatched = true;
                break;
              }
            }
          }
          if (!rowMatched) {
            const candidates = getCandidates(rowTexts.find(t => t) || '', jewels);
            rowData.push({candidates, raw: rowRaw});
            thrLog.push(`行${row}未:「${rowRaw || '空'}」`);
          } else {
            rowData.push({name: rowName, count: rowCount});
          }
        } else {
          rowData.push({name: rowName, count: rowCount});
        }
      }
    }

    // Dedicated page-number pass: scan «○○ N/M » strip at the bottom of the left panel
    // (y≈700-800 in 1920×1080). Try multiple thresholds; also match N/M directly
    // rather than relying on parse() alone (parse() returns '' when >1 match found).
    if (!page) {
      const pgX = 0, pgY = Math.round(690 * sc);
      const pgW = Math.round(280 * sc), pgH = Math.round(100 * sc);
      const pgCanvas = document.createElement('canvas');
      pgCanvas.width = pgW * 2; pgCanvas.height = pgH * 2;
      pgCanvas.getContext('2d').drawImage(fullCanvas, pgX, pgY, pgW, pgH, 0, 0, pgW * 2, pgH * 2);
      await namesWorker.setParameters({tessedit_pageseg_mode: PSM.SPARSE_TEXT});
      for (const pgSrc of [pgCanvas, isolateText(pgCanvas, 150), isolateText(pgCanvas, 130)]) {
        const pgText = (await namesWorker.recognize(pgSrc)).data.text;
        const direct = pgText.normalize('NFKC').match(/(\d{1,2})\s*[/／]\s*(\d{1,2})/);
        if (direct) {
          const n = Number(direct[1]), tot = Number(direct[2]);
          if (n > 0 && n <= tot && tot <= 20) { page = `${n}/${tot}`; break; }
        }
        const pgPage = parse(pgText, jewels).page;
        if (pgPage) { page = pgPage; break; }
      }
    }
    // Fallback: read selected item name from the center+right panel area.
    // The list row for the cursor-highlighted item is unreadable (near-zero contrast),
    // but its name appears in the center panel (x≈270-990, y≈90-150 in 1920×1080).
    // The name position varies by page, so we scan the full width.
    // Count is unknown from this region so we default to 1.
    if (allRows.size < 12) {
      const detX = Math.round(270 * sc), detY = Math.round(90 * sc);
      const detW = Math.round(720 * sc), detH = Math.round(60 * sc);
      const detCanvas = document.createElement('canvas');
      detCanvas.width = detW * 2;
      detCanvas.height = detH * 2;
      detCanvas.getContext('2d').drawImage(fullCanvas, detX, detY, detW, detH, 0, 0, detW * 2, detH * 2);
      let detAdded = 0, detRaw = '', detMatch = '';
      for (const [detPsm, detThr] of [[PSM.SINGLE_LINE, 130], [PSM.SPARSE_TEXT, 130], [PSM.SINGLE_LINE, 150], [PSM.SINGLE_LINE, 110]]) {
        await namesWorker.setParameters({tessedit_pageseg_mode: detPsm});
        const detText = (await namesWorker.recognize(isolateText(detCanvas, detThr))).data.text.trim();
        if (!detRaw && detText) detRaw = detText.replace(/\s+/g, '').slice(0, 15);
        if (detText) {
          const before = allRows.size;
          for (const [name] of parse(detText, jewels).rowsMap) {
            if (!allRows.has(name)) allRows.set(name, 1);
          }
          if (allRows.size === before) {
            const direct = matchName(detText, jewels);
            if (!detMatch) detMatch = direct ? `✓${direct}` : `✗${detText.replace(/\s+/g, '').slice(0, 10)}`;
            if (direct && !allRows.has(direct)) allRows.set(direct, 1);
          }
          detAdded = allRows.size - before;
          if (detAdded > 0) break;
        }
      }
      thrLog.push(`det:+${detAdded}(${detMatch || detRaw || '空'})`);
    }
    // Collect items that were detected but could not be positioned to a specific row.
    const positioned = new Set(rowData.flatMap(r => r?.name ? [r.name] : []));
    const unpositioned = [...allRows.entries()].filter(([name]) => !positioned.has(name));
    const count = allRows.size;
    const rows = [...allRows].map(([name, c]) => `${name} ${c}`).join('\n');
    const diagParts = [];
    if (!page) diagParts.push('ページ番号未検出');
    diagParts.push(`画像 ${image.naturalWidth}×${image.naturalHeight} 輝度:${panelP98}${panelP98 < 150 ? '(補正済)' : ''}`);
    diagParts.push(thrLog.join(' / '));
    if (count < 12) diagParts.push(`検出済:[${[...allRows.keys()].map(n => n.replace(/(?:Ⅱ|Ⅲ|II|III)?【.*/, '')).join(',')}]`);
    return {rows, page, count, diag: diagParts.join(' | '), rowData, unpositioned};
  }

  async function recognizePortrait(image, jewels, namesWorker) {
    const {PSM, createWorker} = window.Tesseract;
    const numbersWorker = await createWorker('eng', 1);
    try {
      await numbersWorker.setParameters({tessedit_pageseg_mode: PSM.SINGLE_LINE, tessedit_char_whitelist: '0123456789/'});
      const recognize = async (worker, canvas) => (await worker.recognize(canvas)).data.text.trim();
      let page;
      let layout;
      for (const candidate of portraitLayouts) {
        page = parse(await recognize(numbersWorker,
          isolateText(crop(image, ...candidate.page, 4), 190)), []).page;
        if (page) {
          layout = candidate;
          break;
        }
      }
      if (!layout) return null;
      await namesWorker.setParameters({tessedit_pageseg_mode: PSM.SINGLE_LINE});
      await numbersWorker.setParameters({tessedit_pageseg_mode: PSM.SINGLE_CHAR, tessedit_char_whitelist: '0123456789'});
      const rows = new Map();
      for (let row = 0; row < 12; row++) {
        const offset = row * layout.step;
        const [nameX, y, width, height] = layout.name;
        const x = nameX + row * (layout.nameDrift || 0);
        const [countX, countY, countWidth, countHeight] = layout.count;
        const nameCrop = crop(image, x, y + offset, width, height);
        const countCrop = crop(image, countX, countY + offset, countWidth, countHeight);
        let [firstName, count] = await Promise.all([
          recognize(namesWorker, isolateText(nameCrop, 190)),
          recognize(numbersWorker, isolateText(countCrop, layout.countThreshold ?? 190)),
        ]);
        for (const threshold of [155, 175, 210]) {
          if (/^\d{1,2}$/.test(count)) break;
          count = await recognize(numbersWorker, isolateText(countCrop, threshold));
        }
        if (!/^\d{1,2}$/.test(count)) continue;
        let name = matchName(firstName, jewels);
        for (const threshold of [180, 200, 210, 'neutral', 'cool']) {
          if (name) break;
          name = matchName(await recognize(namesWorker, isolateText(nameCrop, threshold)), jewels);
        }
        if (!name) name = matchName(await recognize(namesWorker, nameCrop), jewels);
        if (!name) {
          const alternate = crop(image, x, y - 1 + offset, width, height - 1, 2);
          name = matchName(await recognize(namesWorker, isolateText(alternate, 200)), jewels);
        }
        if (!name) {
          const alternate = crop(image, x, y - 2 + offset, width, height + 4);
          name = matchName(await recognize(namesWorker, isolateText(alternate, 200)), jewels);
        }
        if (name && !rows.has(name)) rows.set(name, Number(count));
      }
      return {rows: [...rows].map(([name, count]) => `${name} ${count}`).join('\n'),
        page, count: rows.size};
    } finally {
      await numbersWorker.terminate().catch(() => {});
    }
  }

  function mount(jewels, getRegistered) {
    const get = id => document.getElementById(id);
    const paste = get('jewel-image-paste');
    const preview = get('jewel-image-preview');
    const status = get('jewel-ocr-status');
    const rowConfirm = get('jewel-ocr-rows');
    const save = get('jewel-bulk-save');
    const rowsInput = get('jewel-bulk');
    const saveStatus = get('jewel-bulk-status');
    let busy = false;

    function updateDraft() {
      const count = rowsInput.value.split(/\r?\n/).filter(line => line.trim()).length;
      save.disabled = busy || count === 0;
      save.textContent = count ? `${count}件を保存` : '装飾品を保存';
    }

    rowsInput.addEventListener('input', () => {
      saveStatus.textContent = '';
      updateDraft();
    });
    updateDraft();

    // Merge new OCR rows into existing textarea content (accumulate across pages)
    function mergeRows(existing, newText) {
      const totals = new Map();
      for (const src of [existing, newText]) {
        for (const line of src.split('\n').map(l => l.trim()).filter(Boolean)) {
          const m = line.normalize('NFKC').match(/^(.+?)\s+(\d+)$/);
          if (m) totals.set(m[1], (totals.get(m[1]) || 0) + Number(m[2]));
        }
      }
      return [...totals.entries()].map(([n, c]) => `${n} ${c}`).join('\n');
    }

    // Gemini API key management
    const geminiInput = get('gemini-key-input');
    const geminiSave = get('gemini-key-save');
    const geminiClear = get('gemini-key-clear');
    const geminiKeyStatus = get('gemini-key-status');
    if (geminiInput) {
      const saved = localStorage.getItem('geminiApiKey');
      if (saved) { geminiInput.value = saved; if (geminiKeyStatus) geminiKeyStatus.textContent = 'APIキー設定済 ✓'; }
    }
    geminiSave?.addEventListener('click', () => {
      const key = geminiInput?.value.trim();
      if (key) { localStorage.setItem('geminiApiKey', key); if (geminiKeyStatus) geminiKeyStatus.textContent = 'APIキー保存済 ✓'; }
    });
    geminiClear?.addEventListener('click', () => {
      localStorage.removeItem('geminiApiKey');
      if (geminiInput) geminiInput.value = '';
      if (geminiKeyStatus) geminiKeyStatus.textContent = 'APIキー削除済';
    });

    // Model name management
    const geminiModelInput = get('gemini-model-input');
    const geminiModelList = get('gemini-model-list');
    if (geminiModelInput) {
      geminiModelInput.value = localStorage.getItem('geminiModel') || 'gemini-3.5-flash-lite';
      geminiModelInput.addEventListener('change', () => {
        const m = geminiModelInput.value.trim();
        if (m) localStorage.setItem('geminiModel', m);
      });
    }
    // Bulk textarea clear button (reset before new scan session)
    get('jewel-bulk-clear')?.addEventListener('click', () => {
      rowsInput.value = '';
      if (rowConfirm) { rowConfirm.textContent = ''; rowConfirm.hidden = true; }
      status.textContent = '';
      updateDraft();
    });

    geminiModelList?.addEventListener('click', async () => {
      const key = localStorage.getItem('geminiApiKey');
      if (!key) { if (geminiKeyStatus) geminiKeyStatus.textContent = 'APIキーを先に保存してください'; return; }
      if (geminiKeyStatus) geminiKeyStatus.textContent = '取得中…';
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
        const data = await res.json();
        const names = (data.models || [])
          .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
          .map(m => m.name.replace('models/', ''))
          .filter(n => n.includes('flash') || n.includes('gemini'));
        if (geminiKeyStatus) geminiKeyStatus.textContent = '利用可能: ' + names.join(', ');
      } catch(e) {
        if (geminiKeyStatus) geminiKeyStatus.textContent = '取得失敗: ' + e.message;
      }
    });

    // Core OCR pipeline — takes a loaded HTMLImageElement, returns {result, diagSteps, geminiDone}
    async function runOcrOnImage(img) {
      const height = img.naturalHeight;
      const aspect = img.naturalWidth / height;
      const diagSteps = [];
      let result = {rows: '', rowsMap: new Map(), count: 0, page: ''};
      let geminiDone = false;
      let worker;
      try {
        const geminiApiKey = localStorage.getItem('geminiApiKey');
        if (geminiApiKey) {
          status.textContent = 'Gemini AIで解析中…';
          try {
            const geminiModel = localStorage.getItem('geminiModel') || 'gemini-3.5-flash-lite';
            const gr = await recognizeWithGemini(img, jewels, geminiApiKey, geminiModel);
            if (gr.count >= 1) {
              result = gr;
              diagSteps.push(`Gemini: ${gr.count}件`);
              geminiDone = true;
            } else {
              diagSteps.push('Gemini: 0件（フォールバック）');
            }
          } catch (e) {
            diagSteps.push(`Gemini失敗: ${e.message.slice(0, 50)}`);
          }
          if (!geminiDone) status.textContent = 'Tesseractで再試行中…';
        }
        if (!geminiDone) {
          status.textContent = '装飾品とページ番号を読み取り中…';
          const scale = Math.min(1, 2400 / height);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.naturalWidth * scale);
          canvas.height = Math.round(height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, img.naturalWidth, height, 0, 0, canvas.width, canvas.height);
          await window.wildsCharmOcr.loadOcr();
          worker = await window.Tesseract.createWorker('jpn', 1);
          await worker.setParameters({tessedit_pageseg_mode: window.Tesseract.PSM.SPARSE_TEXT});
          result = parse((await worker.recognize(canvas)).data.text, jewels);
          diagSteps.push(`SPARSE_TEXT: ${result.count}件`);
          if ((result.count < 12 || !result.page) && aspect >= 0.45 && aspect <= 0.90) {
            const portrait = await recognizePortrait(img, jewels, worker).catch(() => null);
            if (portrait) {
              diagSteps.push(`縦モード: ${portrait.count}件`);
              result = portrait.count > result.count ? portrait : {...result, page: result.page || portrait.page};
            }
          }
          if ((result.count < 12 || !result.page) && aspect > 1.4) {
            const landscape = await recognizeLandscape(img, jewels, worker, getRegistered ?? (() => [])).catch(() => null);
            if (landscape) {
              diagSteps.push(`Switch2モード: ${landscape.count}件${landscape.diag ? `（${landscape.diag}）` : ''}`);
              const preferLandscape = landscape.count >= 10 || landscape.count > result.count;
              result = preferLandscape ? {...landscape, page: landscape.page || result.page} : {...result, page: result.page || landscape.page};
            }
          }
          if ((result.count < 6 || !result.page) && aspect > 1.1) {
            const rScale = Math.min(1, 2400 / img.naturalWidth);
            const rCanvas = document.createElement('canvas');
            rCanvas.width = Math.round(height * rScale);
            rCanvas.height = Math.round(img.naturalWidth * rScale);
            const rCtx = rCanvas.getContext('2d');
            rCtx.translate(rCanvas.width, 0);
            rCtx.rotate(Math.PI / 2);
            rCtx.scale(rScale, rScale);
            rCtx.drawImage(img, 0, 0);
            await worker.setParameters({tessedit_pageseg_mode: window.Tesseract.PSM.SPARSE_TEXT});
            const rotated = parse((await worker.recognize(rCanvas)).data.text, jewels);
            if (rotated.count > result.count || (!result.page && rotated.page)) {
              diagSteps.push(`回転: ${rotated.count}件`);
              result = rotated.count >= result.count ? rotated : {...result, page: result.page || rotated.page};
            }
          }
        }
      } finally {
        if (worker) await worker.terminate().catch(() => {});
      }
      return {result, diagSteps, geminiDone};
    }

    function showOcrResult(result, diagSteps, geminiDone) {
      rowsInput.value = mergeRows(rowsInput.value, result.rows);
      if (rowConfirm) {
        if (result.source === 'gemini' && result.rowsMap?.size > 0) {
          rowConfirm.textContent = '【Gemini AI検出】\n' +
            [...result.rowsMap.entries()].map(([n, cnt]) => `✓ ${n}${cnt > 1 ? ' ×' + cnt : ''}`).join('\n');
          rowConfirm.hidden = false;
        } else if (result.rowData?.length > 0) {
          rowConfirm.textContent = result.rowData.map((r, i) => {
            const pre = `行${String(i + 1).padStart(2, ' ')}`;
            if (r?.name) return `${pre} ✓ ${r.name}${r.count > 1 ? ' ×' + r.count : ''}`;
            const c = r?.candidates;
            if (c?.length) return `${pre} ？ ${c.map(n => n.replace(/【.*】/, '')).slice(0, 4).join(' or ')}`;
            return `${pre} ✗ ???`;
          }).join('\n');
          if (result.unpositioned?.length > 0) {
            const names = result.unpositioned.map(([n, c]) => `${n.replace(/【.*】/, '')}${c > 1 ? '×' + c : ''}`).join(' / ');
            rowConfirm.textContent += `\n＜位置不明: ${names}＞`;
          }
          rowConfirm.hidden = false;
        } else {
          rowConfirm.textContent = '';
          rowConfirm.hidden = true;
        }
      }
      const diagInfo = diagSteps.length ? ` ［診断: ${diagSteps.join(' / ')}］` : '';
      const pageInfo = !geminiDone && result.page ? `ページ ${result.page}。` : '';
      const totalCount = rowsInput.value.split(/\r?\n/).filter(l => l.trim()).length;
      const totalInfo = totalCount > result.count ? `（累計 ${totalCount}種類）` : '';
      status.textContent = result.count ?
        `${result.count}種類を検出${totalInfo}。${pageInfo}確認・修正してから保存してください。${result.count < 12 ? diagInfo : ''} [v${VERSION}]` :
        `装飾品名と所持数の組を読み取れませんでした。${diagInfo}画像を見ながら入力できます。 [v${VERSION}]`;
    }

    let url;
    const progress = get('jewel-ocr-progress');
    const progressBar = get('jewel-ocr-progress-bar');
    const notify = get('jewel-ocr-notify');
    const notifyStatus = get('jewel-ocr-notify-status');
    const hasNotifications = typeof window.Notification === 'function';
    const complete = get('jewel-ocr-complete');
    function updateNotificationStatus() {
      const permission = hasNotifications ? window.Notification.permission : 'unsupported';
      notify.hidden = permission !== 'default';
      notifyStatus.hidden = permission === 'default';
      notifyStatus.textContent = permission === 'granted' ? '端末通知の許可済み' :
        permission === 'denied' ? '端末通知がブロックされています。完了は画面内に表示します。' :
          '完了は画面内に表示します。iPhoneで端末通知を使う場合は、ホーム画面に追加して開いてください。';
    }

    async function sendNotification(title, body) {
      try {
        if (navigator.serviceWorker) {
          const registration = await navigator.serviceWorker.register('./ocr-notifications-sw.js');
          if (registration.active) {
            await registration.showNotification(title, {body});
            return true;
          }
          const ready = await Promise.race([
            navigator.serviceWorker.ready,
            new Promise(resolve => setTimeout(() => resolve(null), 3000)),
          ]);
          if (ready?.active) {
            await ready.showNotification(title, {body});
            return true;
          }
        }
        new window.Notification(title, {body});
        return true;
      } catch {
        return false;
      }
    }

    updateNotificationStatus();
    notify.addEventListener('click', async () => {
      try {
        await window.Notification.requestPermission();
        updateNotificationStatus();
        if (window.Notification.permission === 'granted') {
          const sent = await sendNotification('装飾品OCRの通知テスト', 'OCRの完了時にも通知します。');
          if (!sent) notifyStatus.textContent = '端末通知を送れませんでした。完了は画面内に表示します。';
        }
      } catch {
        notifyStatus.hidden = false;
        notifyStatus.textContent = '端末通知を設定できませんでした。完了は画面内に表示します。';
      }
    });

    paste.addEventListener('beforeinput', event => event.preventDefault());
    paste.addEventListener('paste', event => {
      event.preventDefault();
      const clipboard = event.clipboardData;
      const images = [...(clipboard?.files || [])].filter(file => file.type.startsWith('image/'));
      const files = images.length ? images : [...(clipboard?.items || [])]
        .filter(item => item.type.startsWith('image/')).map(item => item.getAsFile()).filter(Boolean);
      if (busy) return;
      if (files.length) processFiles(files);
      else status.textContent = 'クリップボードから画像を受け取れませんでした。';
    });

    const fileInput = get('jewel-file-input');

    async function loadPdfJs() {
      if (window.pdfjsLib) return;
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
        script.onload = resolve; script.onerror = reject;
        document.head.append(script);
      });
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    async function fileToImages(file) {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

      if (isPdf) {
        await loadPdfJs();
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({data: arrayBuffer}).promise;
        const imgs = [];
        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          const viewport = page.getViewport({scale: 2.0});
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({canvasContext: canvas.getContext('2d'), viewport}).promise;
          const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
          const imgUrl = URL.createObjectURL(blob);
          const img = new Image();
          await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = imgUrl; });
          imgs.push({img, url: imgUrl});
        }
        return imgs;
      } else {
        const imgUrl = URL.createObjectURL(file);
        const img = new Image();
        await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = imgUrl; });
        return [{img, url: imgUrl}];
      }
    }

    async function processFiles(files) {
      if (busy) return;
      busy = true;
      if (fileInput) fileInput.disabled = true;
      const fileButton = get('jewel-file-btn');
      if (fileButton) fileButton.disabled = true;
      saveStatus.textContent = '';
      if (rowConfirm) { rowConfirm.textContent = ''; rowConfirm.hidden = true; }
      updateDraft();
      progress.hidden = progressBar.hidden = false;
      progressBar.removeAttribute('value');
      status.textContent = '';
      const allImages = [];
      let failedFiles = 0;
      let failedImages = 0;
      try {
        for (const [index, file] of files.entries()) {
          progress.textContent = `ファイル ${index + 1}/${files.length} を準備中 · 展開済み ${allImages.length}枚`;
          try {
            allImages.push(...await fileToImages(file));
          } catch {
            failedFiles++;
          }
        }

        progressBar.max = allImages.length || 1;
        progressBar.value = 0;
        for (const [index, {img, url: imgUrl}] of allImages.entries()) {
          progress.textContent = `画像 ${index + 1}/${allImages.length}枚目をOCR中 · ${index}枚処理済み`;
          try {
            if (url) URL.revokeObjectURL(url);
            url = imgUrl;
            preview.src = url;
            preview.hidden = false;
            const {result, diagSteps, geminiDone} = await runOcrOnImage(img);
            if (allImages.length === 1) showOcrResult(result, diagSteps, geminiDone);
            else rowsInput.value = mergeRows(rowsInput.value, result.rows);
            if (!result.count) failedImages++;
          } catch {
            failedImages++;
          }
          progressBar.value = index + 1;
        }
      } finally {
        const totalCount = rowsInput.value.split(/\r?\n/).filter(line => line.trim()).length;
        const succeeded = allImages.length - failedImages;
        const summary = `OCR完了 · ${allImages.length}枚処理（読み取りあり ${succeeded}枚、なし ${failedImages}枚）` +
          (failedFiles ? ` · 展開できなかったファイル ${failedFiles}件` : '') +
          ` · 確認欄に累計 ${totalCount}種類`;
        progress.textContent = summary;
        if (allImages.length !== 1 || failedImages || failedFiles) {
          status.textContent = succeeded ? '画像と照らし合わせ、確認・修正してから保存してください。' :
            '読み取れた装飾品がありませんでした。';
        }
        busy = false;
        if (fileInput) {
          fileInput.disabled = false;
          fileInput.value = '';
        }
        if (fileButton) fileButton.disabled = false;
        updateDraft();
        get('jewel-ocr-complete-summary').textContent = summary;
        if (!complete.open) complete.showModal();
        if (hasNotifications && window.Notification.permission === 'granted') {
          const sent = await sendNotification('装飾品OCRが完了しました', summary);
          if (!sent) notifyStatus.textContent = '端末通知を送れませんでした。';
        }
      }
    }

    fileInput?.addEventListener('change', () => {
      if (busy) return;
      const files = [...(fileInput.files || [])].filter(file =>
        file.type.startsWith('image/') || file.type === 'application/pdf' ||
        /\.(png|jpe?g|gif|webp|hei[cf]|bmp|pdf)$/i.test(file.name));
      if (files.length) processFiles(files);
      else status.textContent = '対応形式のファイルが選択されませんでした（PNG/JPG/PDF）。';
    });
  }
  return {mount, parse};
})();
