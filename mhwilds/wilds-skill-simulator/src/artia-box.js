'use strict';

(() => {
  if (!document.getElementById('abox-photo')) return;

  // ── 属性マスター ─────────────────────────────────────────────
  const ATTRIBUTES = [
    { attr: 'fire',      label: '火' },
    { attr: 'water',     label: '水' },
    { attr: 'thunder',   label: '雷' },
    { attr: 'ice',       label: '氷' },
    { attr: 'dragon',    label: '龍' },
    { attr: 'paralysis', label: '麻痺' },
    { attr: 'poison',    label: '毒' },
    { attr: 'blast',     label: '爆破' },
    { attr: 'none',      label: '無属性' },
  ];
  const ATTR_LABEL = Object.fromEntries(ATTRIBUTES.map(a => [a.attr, a.label]));

  const ATTR_DETECT = [
    { re: /火属性タイプ/, attr: 'fire' },
    { re: /水属性タイプ/, attr: 'water' },
    { re: /雷属性タイプ/, attr: 'thunder' },
    { re: /氷属性タイプ/, attr: 'ice' },
    { re: /龍属性タイプ/, attr: 'dragon' },
    { re: /麻痺属性タイプ/, attr: 'paralysis' },
    { re: /毒属性タイプ/, attr: 'poison' },
    { re: /爆破属性タイプ/, attr: 'blast' },
    { re: /無属性タイプ/, attr: 'none' },
  ];

  // ── ユーティリティ ───────────────────────────────────────────
  const $ = id => document.getElementById(id);
  const norm = s => s
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/\s+/g, ' ').trim();
  const toHalf = s => s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));

  // ── 在庫（localStorage） ─────────────────────────────────────
  // { [attr]: { r8atk: N, r8aff: M, r7atk: P, r7aff: Q } }
  let inventory = (() => {
    try { return JSON.parse(localStorage.getItem('asim-box-inventory3') || '{}'); } catch { return {}; }
  })();
  const saveInv = () => {
    try { localStorage.setItem('asim-box-inventory3', JSON.stringify(inventory)); } catch {}
    document.dispatchEvent(new CustomEvent('artia-inventory-change', {detail: {...inventory}}));
  };
  const getAttr = attr => inventory[attr] ?? { r8atk: 0, r8aff: 0, r7atk: 0, r7aff: 0 };
  const setAttrKey = (attr, key, val) => {
    inventory[attr] ??= { r8atk: 0, r8aff: 0, r7atk: 0, r7aff: 0 };
    inventory[attr][key] = Math.max(0, val);
    if (!Object.values(inventory[attr]).some(v => v > 0)) delete inventory[attr];
  };

  // ── 在庫テーブル描画 ─────────────────────────────────────────
  function renderInvTable() {
    const wrap = $('abox-inv-table');
    const attrs = ATTRIBUTES.filter(a => inventory[a.attr]);
    if (!attrs.length) {
      wrap.innerHTML = '<p class="hint">在庫がありません。スクショを読み取るか手動で追加してください。</p>';
      return;
    }
    const KEY_INFO = [
      { key: 'r8atk', label: 'R8 攻撃' },
      { key: 'r8aff', label: 'R8 会心' },
      { key: 'r7atk', label: 'R7 攻撃' },
      { key: 'r7aff', label: 'R7 会心' },
    ];
    let html = `<div class="scroll"><table class="charm-list-table"><thead><tr>
      <th>属性</th>${KEY_INFO.map(k => `<th>${k.label}</th>`).join('')}<th></th></tr></thead><tbody>`;
    for (const { attr, label } of attrs) {
      const d = getAttr(attr);
      html += `<tr><td>${label}</td>`;
      for (const { key } of KEY_INFO) {
        html += `<td><input type="number" min="0" value="${d[key]}"
          data-attr="${attr}" data-key="${key}" class="abox-qty-input"
          style="width:3.8rem;font:inherit;padding:.15rem .3rem;border:1px solid #cbd8ce;border-radius:.3rem"></td>`;
      }
      html += `<td><button class="abox-del-btn" data-attr="${attr}"
        style="background:none;border:none;cursor:pointer;color:#999;font-size:.8rem">✕</button></td></tr>`;
    }
    html += '</tbody></table></div>';
    wrap.innerHTML = html;

    wrap.querySelectorAll('.abox-qty-input').forEach(inp => {
      inp.addEventListener('change', () => {
        setAttrKey(inp.dataset.attr, inp.dataset.key, parseInt(inp.value) || 0);
        saveInv();
        renderInvTable();
        renderSim();
      });
    });
    wrap.querySelectorAll('.abox-del-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        delete inventory[btn.dataset.attr];
        saveInv();
        renderInvTable();
        renderSim();
      });
    });
  }

  // ── 手動追加 ─────────────────────────────────────────────────
  $('abox-add-btn').addEventListener('click', () => {
    const attr  = $('abox-add-kind').value;
    const rare  = $('abox-add-rare').value;   // "8" or "7"
    const bonus = $('abox-add-bonus').value;  // "atk" or "aff"
    const count = parseInt($('abox-add-count').value) || 0;
    if (!attr || count <= 0) return;
    const key = `r${rare}${bonus}`;
    const d = getAttr(attr);
    setAttrKey(attr, key, d[key] + count);
    saveInv();
    renderInvTable();
    renderSim();
    $('abox-add-count').value = '1';
  });

  $('abox-clear-btn').addEventListener('click', () => {
    if (!Object.keys(inventory).length || confirm('在庫を全てクリアしますか？')) {
      inventory = {};
      saveInv();
      renderInvTable();
      renderSim();
      $('abox-ocr-candidates').innerHTML = '';
      imageQueue.length = 0;
      renderQueue();
      $('abox-scan').disabled = true;
      $('abox-progress').textContent = '';
    }
  });

  renderInvTable();

  // ── 画像キュー ───────────────────────────────────────────────
  const imageQueue = []; // Array of { file: File|Blob, url: string, thumb: HTMLImageElement }

  function renderQueue() {
    const wrap = $('abox-queue');
    if (!imageQueue.length) { wrap.innerHTML = ''; return; }
    wrap.innerHTML = imageQueue.map((item, i) => `
      <div style="position:relative;display:inline-block">
        <img src="${item.url}" style="height:4rem;width:auto;border:1px solid #cbd8ce;border-radius:.3rem;object-fit:cover">
        <button data-idx="${i}" style="position:absolute;top:-5px;right:-5px;background:#c03030;color:#fff;border:none;border-radius:50%;width:1.3rem;height:1.3rem;font-size:.7rem;cursor:pointer;line-height:1;padding:0">✕</button>
      </div>`).join('');
    wrap.querySelectorAll('button[data-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.idx);
        URL.revokeObjectURL(imageQueue[idx].url);
        imageQueue.splice(idx, 1);
        renderQueue();
        $('abox-scan').disabled = !imageQueue.length || !$('abox-scan-kind').value;
      });
    });
  }

  function enqueueFile(file) {
    if (!file?.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    imageQueue.push({ file, url });
    renderQueue();
    updateScanButton();
  }

  function updateScanButton() {
    $('abox-scan').disabled = !imageQueue.length;
  }

  $('abox-scan-kind').addEventListener('change', updateScanButton);

  $('abox-photo').addEventListener('change', e => {
    Array.from(e.target.files).forEach(enqueueFile);
    e.target.value = '';
  });

  // contenteditable placeholder
  const pasteField = $('abox-paste-field');
  const PLACEHOLDER = 'ここを長押しして画像をペースト（iPhone）';
  function updatePlaceholder() {
    pasteField.dataset.empty = pasteField.textContent.trim() === '' ? '1' : '';
  }
  pasteField.dataset.placeholder = PLACEHOLDER;
  pasteField.dataset.empty = '1';
  pasteField.style.cssText += ';position:relative';
  const style = document.createElement('style');
  style.textContent = '#abox-paste-field[data-empty="1"]::before{content:attr(data-placeholder);color:#aaa;pointer-events:none}';
  document.head.appendChild(style);
  pasteField.addEventListener('input', updatePlaceholder);

  function extractImageItems(items) {
    return Array.from(items ?? []).filter(i => i.kind === 'file' && i.type.startsWith('image/'));
  }

  $('abox-paste-btn').addEventListener('click', async () => {
    $('abox-progress').textContent = 'クリップボードを確認中…';
    try {
      const items = await navigator.clipboard.read();
      let found = 0;
      for (const item of items) {
        const type = item.types.find(t => t.startsWith('image/'));
        if (type) { enqueueFile(await item.getType(type)); found++; }
      }
      if (!found) $('abox-progress').textContent = '画像が見つかりませんでした。スクリーンショットをコピーしてからお試しください。';
      else $('abox-progress').textContent = `${imageQueue.length}枚追加済み`;
    } catch {
      const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent);
      $('abox-progress').textContent = isIOS
        ? '下の欄を長押し→「ペースト」でお試しください（iPhone）。'
        : 'クリップボードへのアクセスが許可されていません。ブラウザのアドレスバー横のアイコンから許可するか、Ctrl+Vでペーストしてください。';
    }
  });

  pasteField.addEventListener('paste', e => {
    e.preventDefault();
    const imgs = extractImageItems(e.clipboardData?.items);
    if (imgs.length) {
      imgs.forEach(i => enqueueFile(i.getAsFile()));
      pasteField.textContent = '';
      updatePlaceholder();
      $('abox-progress').textContent = `${imageQueue.length}枚追加済み`;
    } else {
      $('abox-progress').textContent = '画像データが見つかりませんでした。スクリーンショットをコピーしてからペーストしてください。';
    }
  });

  document.addEventListener('paste', e => {
    if (e.target === pasteField) return;
    if (!document.getElementById('artia-box')?.closest('[hidden]') === false) return;
    const imgs = extractImageItems(e.clipboardData?.items);
    if (imgs.length) {
      imgs.forEach(i => enqueueFile(i.getAsFile()));
      $('abox-progress').textContent = `${imageQueue.length}枚追加済み`;
    }
  });

  // ── OCR本体 ─────────────────────────────────────────────────
  let ocrWorker = null;

  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
      s.onload = resolve;
      s.onerror = () => { s.remove(); reject(new Error('OCRライブラリの読み込みに失敗しました')); };
      document.head.appendChild(s);
    });
  }

  function preprocessForOCR(canvas) {
    const ctx = canvas.getContext('2d');
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;

    // グレースケール化
    for (let i = 0; i < d.length; i += 4) {
      const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      d[i] = d[i + 1] = d[i + 2] = g;
    }

    // コントラスト伸張（最小〜最大を0〜255にマッピング）
    let min = 255, max = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < min) min = d[i];
      if (d[i] > max) max = d[i];
    }
    const range = max - min || 1;
    let totalBrightness = 0;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.round((d[i] - min) * 255 / range);
      d[i] = d[i + 1] = d[i + 2] = v;
      totalBrightness += v;
    }

    // 画像全体が暗い（明るいテキスト on 暗い背景）なら反転してTesseractに渡す
    const avgBrightness = totalBrightness / (d.length / 4);
    if (avgBrightness < 128) {
      for (let i = 0; i < d.length; i += 4) {
        const v = 255 - d[i];
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  async function ocrImage(file) {
    const img = new Image();
    const url = URL.createObjectURL(file);
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const canvas = document.createElement('canvas');
    const scale  = Math.min(2, 3200 / Math.max(img.naturalWidth, img.naturalHeight, 1));
    canvas.width  = Math.max(1, Math.round(img.naturalWidth  * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    preprocessForOCR(canvas);
    const { data: { text } } = await ocrWorker.recognize(canvas);
    return text;
  }

  $('abox-scan').addEventListener('click', async () => {
    if (!imageQueue.length) return;
    const fallbackAttr = $('abox-scan-kind').value || null;

    $('abox-scan').disabled = true;
    $('abox-progress').textContent = 'OCRを準備中…';

    try {
      await loadTesseract();
      ocrWorker ??= await Tesseract.createWorker('jpn', 1, {});
      await ocrWorker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT });

      const allResults = [];
      const errorImages = [];
      const zeroImages = [];
      for (let i = 0; i < imageQueue.length; i++) {
        $('abox-progress').textContent = `画像 ${i + 1}/${imageQueue.length} を読み取り中…`;
        try {
          const text = await ocrImage(imageQueue[i].file);
          const rows = parseOcrText(text);
          if (!rows.length) zeroImages.push(i + 1);
          allResults.push(...rows);
        } catch {
          errorImages.push(i + 1);
        }
      }

      const parts = [`完了（${imageQueue.length}枚 / ${allResults.length}行認識）`];
      if (errorImages.length) parts.push(`エラー: ${errorImages.join('・')}枚目`);
      if (zeroImages.length) parts.push(`0行: ${zeroImages.join('・')}枚目`);
      $('abox-progress').textContent = parts.join(' ／ ');
      showCandidates(allResults, fallbackAttr);
    } catch (e) {
      $('abox-progress').textContent = '読み取りに失敗しました。ネット接続とJPEG/PNG形式を確認してください。';
    } finally {
      $('abox-scan').disabled = false;
    }
  });

  // ── テキストからパーツ情報を解析 ─────────────────────────────
  // BOX画面の各行: [パーツ名] [RARE] [性能タイプ] [アーティアボーナス] [所持数] [使用数]
  function parseOcrText(rawText) {
    const lines = rawText.split(/[\n\r]+/).map(norm).filter(Boolean);
    const results = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Tesseractが文字間にスペースを挿入する場合があるため、スペース除去版で判定
      const lineCompact = line.replace(/\s+/g, '');
      const isAtk = /基礎攻撃力増強|攻撃力増強/.test(lineCompact);
      const isAff = /会心率増強/.test(lineCompact);
      if (!isAtk && !isAff) continue;

      const bonusType = isAtk ? 'atk' : 'aff';

      // コンテキスト: 同行 ± 3行
      const ctx = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 4)).join(' ');
      const ctxCompact = ctx.replace(/\s+/g, '');
      const ctxHalf = toHalf(ctx);

      // RARE: 7 か 8 の最初の出現
      const rare = [...ctxHalf.matchAll(/\b([78])\b/g)].map(m => parseInt(m[1])).find(n => n === 7 || n === 8) ?? 8;

      // 所持数: ボーナスキーワード以降の最初の合理的な数字 (1-99)
      const afterCtx = toHalf(lines.slice(i, Math.min(lines.length, i + 4)).join(' '));
      const afterNums = [...afterCtx.matchAll(/\b([1-9][0-9]*)\b/g)].map(m => parseInt(m[1]));
      // RARE値(7,8)を除いた最初の数字を所持数とする
      const qty = afterNums.find(n => n !== 7 && n !== 8 && n <= 99) ?? 1;

      // 性能タイプから属性を自動検出
      const detectedAttr = ATTR_DETECT.find(({ re }) => re.test(ctxCompact))?.attr ?? null;

      results.push({ rare, bonusType, qty, raw: line.slice(0, 40), detectedAttr });
    }

    return results;
  }

  // ── OCR候補表示 ─────────────────────────────────────────────
  function showCandidates(rows, fallbackAttr) {
    const wrap = $('abox-ocr-candidates');
    if (!rows.length) {
      wrap.innerHTML = '<p class="hint">パーツ情報を認識できませんでした。スクショにアーティアボーナスの列（基礎攻撃力増強／会心率増強）が写っているか確認してください。</p>';
      return;
    }

    const KEY_INFO = [
      { key: 'r8atk', label: 'RARE8 攻撃増強' },
      { key: 'r8aff', label: 'RARE8 会心増強' },
      { key: 'r7atk', label: 'RARE7 攻撃増強' },
      { key: 'r7aff', label: 'RARE7 会心増強' },
    ];

    // 属性ごとに集計
    const attrGroups = {}; // attr -> {r8atk, r8aff, r7atk, r7aff, rows[]}
    const unknownRows = [];
    for (const r of rows) {
      const attr = r.detectedAttr ?? fallbackAttr;
      if (!attr) { unknownRows.push(r); continue; }
      if (!attrGroups[attr]) attrGroups[attr] = { r8atk: 0, r8aff: 0, r7atk: 0, r7aff: 0, rows: [] };
      attrGroups[attr][`r${r.rare}${r.bonusType}`] += r.qty;
      attrGroups[attr].rows.push(r);
    }

    const attrEntries = Object.entries(attrGroups);
    let html = `<p class="hint">以下を認識しました。数量を確認して「在庫に追加」してください（既存の在庫に加算）。</p>`;

    for (const [attr, data] of attrEntries) {
      const attrLabel = ATTR_LABEL[attr] || attr;
      const detectedCount = data.rows.filter(r => r.detectedAttr).length;
      const fallbackCount = data.rows.length - detectedCount;
      const note = detectedCount && fallbackCount
        ? `${detectedCount}行自動検出＋${fallbackCount}行フォールバック`
        : detectedCount ? `${detectedCount}行自動検出` : `${fallbackCount}行フォールバック`;
      html += `<div style="border:1px solid #cbd8ce;border-radius:.5rem;padding:.7rem;margin-bottom:.7rem">
        <strong>${attrLabel}属性</strong><span class="hint" style="margin-left:.6rem">${note}</span>
        <div class="filters" style="margin:.4rem 0">`;
      for (const { key, label } of KEY_INFO) {
        html += `<label>${label}<input type="number" min="0" value="${data[key]}"
          id="abox-cand-${attr}-${key}" style="width:4.5rem;font:inherit;padding:.2rem .4rem;border:1px solid #cbd8ce;border-radius:.3rem;display:block;margin-top:.2rem"></label>`;
      }
      html += `<button class="abox-cand-apply" data-attr="${attr}" style="align-self:end">在庫に追加</button></div>
        <details style="margin-top:.2rem"><summary class="hint">認識行（${data.rows.length}行）</summary>
        <div class="scroll" style="margin-top:.3rem"><table class="charm-list-table"><thead>
        <tr><th>認識テキスト</th><th>RARE</th><th>ボーナス</th><th>数量</th><th>属性検出</th></tr></thead><tbody>`;
      for (const r of data.rows) {
        const bLabel = r.bonusType === 'atk' ? '攻撃増強' : '会心増強';
        const detLabel = r.detectedAttr ? '自動' : 'FB';
        html += `<tr><td style="font-size:.78rem;max-width:16rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${r.raw}">${r.raw}</td>
          <td>${r.rare}</td><td>${bLabel}</td><td>${r.qty}</td><td>${detLabel}</td></tr>`;
      }
      html += `</tbody></table></div></details></div>`;
    }

    if (unknownRows.length) {
      const unkTotals = { r8atk: 0, r8aff: 0, r7atk: 0, r7aff: 0 };
      for (const r of unknownRows) unkTotals[`r${r.rare}${r.bonusType}`] += r.qty;
      const attrOpts = ATTRIBUTES.map(a => `<option value="${a.attr}">${a.label}</option>`).join('');
      html += `<div id="abox-unknown-section" style="border:1px solid #e0a0a0;border-radius:.5rem;padding:.7rem;margin-bottom:.7rem">
        <strong style="color:#c03030">属性を認識できなかった行（${unknownRows.length}行）</strong>
        <p class="hint" style="margin:.3rem 0">ここで属性を選んで追加できます。再スキャン不要です。</p>
        <div class="filters" style="margin:.4rem 0">
          <label>属性を指定<select id="abox-unknown-attr" style="display:block;margin-top:.2rem;font:inherit;padding:.35rem"><option value="">（選択）</option>${attrOpts}</select></label>`;
      for (const { key, label } of KEY_INFO) {
        html += `<label>${label}<input type="number" min="0" value="${unkTotals[key]}"
          id="abox-unk-${key}" style="width:4.5rem;font:inherit;padding:.2rem .4rem;border:1px solid #cbd8ce;border-radius:.3rem;display:block;margin-top:.2rem"></label>`;
      }
      html += `<button id="abox-unknown-apply" style="align-self:end">在庫に追加</button></div>
        <details style="margin-top:.2rem"><summary class="hint">認識行（${unknownRows.length}行）</summary>
        <div class="scroll" style="margin-top:.3rem"><table class="charm-list-table"><thead>
        <tr><th>認識テキスト</th><th>RARE</th><th>ボーナス</th><th>数量</th></tr></thead><tbody>`;
      for (const r of unknownRows) {
        html += `<tr><td style="font-size:.78rem;max-width:16rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${r.raw}">${r.raw}</td>
          <td>${r.rare}</td><td>${r.bonusType === 'atk' ? '攻撃増強' : '会心増強'}</td><td>${r.qty}</td></tr>`;
      }
      html += `</tbody></table></div></details></div>`;
    }

    if (!attrEntries.length && !unknownRows.length) {
      wrap.innerHTML = `<p class="hint" style="color:#c03030">${rows.length}行を認識しましたが、性能タイプを判別できませんでした。</p>`;
      return;
    }

    wrap.innerHTML = html;

    const unknownApplyBtn = wrap.querySelector('#abox-unknown-apply');
    if (unknownApplyBtn) {
      unknownApplyBtn.addEventListener('click', () => {
        const attr = wrap.querySelector('#abox-unknown-attr')?.value;
        if (!attr) { alert('属性を選択してください。'); return; }
        const attrLabel = ATTR_LABEL[attr] || attr;
        const d = getAttr(attr);
        let added = 0;
        for (const { key } of KEY_INFO) {
          const v = parseInt(wrap.querySelector(`#abox-unk-${key}`)?.value) || 0;
          if (v > 0) { setAttrKey(attr, key, d[key] + v); added++; }
        }
        if (added) {
          saveInv(); renderInvTable(); renderSim();
          $('abox-sim-kind').value = attr; renderSim();
          wrap.querySelector('#abox-unknown-section').innerHTML =
            `<p class="hint" style="color:#2a7a50">${attrLabel}属性として在庫に追加しました。</p>`;
        }
      });
    }

    wrap.querySelectorAll('.abox-cand-apply').forEach(btn => {
      btn.addEventListener('click', () => {
        const attr = btn.dataset.attr;
        const attrLabel = ATTR_LABEL[attr] || attr;
        const d = getAttr(attr);
        let added = 0;
        for (const { key } of KEY_INFO) {
          const v = parseInt(document.getElementById(`abox-cand-${attr}-${key}`)?.value) || 0;
          if (v > 0) { setAttrKey(attr, key, d[key] + v); added++; }
        }
        if (added) {
          saveInv();
          renderInvTable();
          renderSim();
          $('abox-sim-kind').value = attr;
          renderSim();
          btn.closest('div[style]').innerHTML = `<p class="hint" style="color:#2a7a50">${attrLabel}属性の在庫を更新しました。</p>`;
        }
      });
    });
  }

  // ── シミュレーション ─────────────────────────────────────────
  // 在庫から最善の組み合わせを表示（確率ではなく確定組み合わせ）
  // 各スロットに1パーツ → RARE8: +5 atk or +5% aff per slot

  const BASE_RAW = 190, BASE_AFF = 5;
  const PER_SLOT_ATK = 5, PER_SLOT_AFF = 5;

  function renderSim() {
    const attr = $('abox-sim-kind').value;
    const wrap = $('abox-sim-result');
    if (!attr) { wrap.innerHTML = ''; return; }

    const d = getAttr(attr);
    const slots = Math.max(1, parseInt($('abox-slots').value) || 3);
    const attrLabel = ATTR_LABEL[attr] || attr;

    const r8total = d.r8atk + d.r8aff;
    const r7total = d.r7atk + d.r7aff;

    let html = `<div style="display:flex;flex-wrap:wrap;gap:.5rem 1.5rem;margin-bottom:.7rem">
      <span class="hint">RARE8 攻撃増強 <strong>${d.r8atk}</strong>個　会心増強 <strong>${d.r8aff}</strong>個（計 ${r8total}個）</span>
      <span class="hint">RARE7 攻撃増強 <strong>${d.r7atk}</strong>個　会心増強 <strong>${d.r7aff}</strong>個（計 ${r7total}個）</span>
    </div>`;

    if (!r8total) {
      wrap.innerHTML = html + '<p class="hint">RARE8パーツがありません。在庫を追加してください。</p>';
      return;
    }

    // RARE8 スロットで作れる組み合わせ定義
    const combos = [];
    for (let atk = slots; atk >= 0; atk--) {
      const aff = slots - atk;
      combos.push({
        atk, aff,
        label: atk === slots ? `攻撃×${slots}` : aff === slots ? `会心×${slots}` : `攻撃×${atk}＋会心×${aff}`,
        raw: BASE_RAW + atk * PER_SLOT_ATK,
        affPct: BASE_AFF + aff * PER_SLOT_AFF,
      });
    }

    html += `<div class="scroll"><table class="charm-list-table"><thead><tr>
      <th>目標組み合わせ</th><th>最終攻撃力</th><th>最終会心率</th>
      <th>実現可否</th><th>不足パーツ</th></tr></thead><tbody>`;

    for (const c of combos) {
      const canMake = d.r8atk >= c.atk && d.r8aff >= c.aff;
      const needAtk = Math.max(0, c.atk - d.r8atk);
      const needAff = Math.max(0, c.aff - d.r8aff);
      const needParts = [];
      if (needAtk > 0) needParts.push(`攻撃増強 +${needAtk}`);
      if (needAff > 0) needParts.push(`会心増強 +${needAff}`);
      const rowStyle = canMake ? ' style="background:#e8f5e8"' : '';
      html += `<tr${rowStyle}>
        <td><strong${canMake ? ' style="color:#1a5c30"' : ''}>${c.label}${canMake ? ' ✓' : ''}</strong></td>
        <td>${c.raw}</td>
        <td>+${c.affPct}%</td>
        <td>${canMake ? '<span style="color:#1a5c30">◎ 可能</span>' : '<span style="color:#c03030">× 不足</span>'}</td>
        <td style="font-size:.85rem;color:#666">${needParts.join('、') || '—'}</td>
      </tr>`;
    }
    html += '</tbody></table></div>';

    // オススメ
    const best = combos.filter(c => d.r8atk >= c.atk && d.r8aff >= c.aff);
    if (best.length === combos.length) {
      html += `<p class="hint" style="color:#1a5c30;margin-top:.4rem">✓ ${attrLabel}属性のすべての組み合わせが現在の在庫で実現可能です。</p>`;
    } else if (best.length) {
      html += `<p class="hint" style="margin-top:.4rem">✓ 現在実現可能：${best.map(c => c.label).join('、')}</p>`;
      const neededForAtkMax = Math.max(0, slots - d.r8atk);
      const neededForAffMax = Math.max(0, slots - d.r8aff);
      if (neededForAtkMax <= neededForAffMax) {
        html += `<p class="hint" style="color:#7a5a00">攻撃×${slots}にはあと攻撃増強パーツが${neededForAtkMax}個必要です。</p>`;
      } else {
        html += `<p class="hint" style="color:#7a5a00">会心×${slots}にはあと会心増強パーツが${neededForAffMax}個必要です。</p>`;
      }
    } else {
      html += `<p class="hint" style="color:#c03030;margin-top:.4rem">RARE8パーツが${slots}個未満のため、いずれの組み合わせも実現できません（計${r8total}個）。</p>`;
    }

    // 追加クラフト確率の補足
    if (best.length < combos.length) {
      html += `<p class="hint" style="margin-top:.3rem;font-size:.82rem">※ 新しくパーツをクラフトする場合、各スロットの攻撃/会心は50%ずつ。
        上の「生産ボーナス確率」セクションで詳細確率を確認できます。</p>`;
    }

    wrap.innerHTML = html;
  }

  $('abox-sim-kind').addEventListener('change', renderSim);
  $('abox-slots').addEventListener('change', renderSim);
  renderSim();

  window.wildsArtiaBox = {
    getInventory: () => ({...inventory}),
    applyInventory(data) {
      if (!data || typeof data !== 'object') return;
      inventory = {...data};
      try { localStorage.setItem('asim-box-inventory3', JSON.stringify(inventory)); } catch {}
      renderInvTable();
      renderSim();
    },
  };
})();
