'use strict';

const {items, monsters, date} = window.wildsData;
const $ = (id) => document.getElementById(id);
const itemById = new Map(items.map(item => [item[0], item]));
const sources = new Map();
const usedIn = new Map();
const recipes = items.flatMap(item => item[4].map(([amount, inputs]) => ({item, amount, inputs})));

function append(map, id, value) {
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(value);
}

for (const monster of monsters) {
    for (const [id, ...condition] of monster[4]) append(sources, id, [monster, ...condition]);
}
for (const recipe of recipes) {
    for (const id of new Set(recipe.inputs)) append(usedIn, id, recipe);
}

const kinds = {
    'target-reward': 'ターゲット報酬', carve: '剥ぎ取り', 'broken-part': '部位破壊',
    'carve-rotten': '腐敗した死体の剥ぎ取り', 'wound-destroyed': '傷口破壊',
    'tempered-wound-destroyed': '歴戦傷の破壊', 'carve-severed': '切断部位の剥ぎ取り',
    'carve-rotten-severed': '腐敗した切断部位の剥ぎ取り', 'carve-crystallized': '結晶化した死体の剥ぎ取り',
    'broken-fragment': '破片'
};
const ranks = {low: '下位', high: '上位', master: 'マスター'};
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[\s・·]/g, '');

function categories([id, name, description, kind]) {
    const labels = [];
    if (sources.has(id)) labels.push('モンスター素材');
    if (kind === 'ore') labels.push('鉱石素材');
    if (kind === 'bone') labels.push('骨素材');
    if (kind === 'fish' || /ウロコ|釣り上げ/.test(name + description) && /魚|ウオ|アロワナ|デメキン/.test(description)) labels.push('魚素材');
    if (kind === 'bug' || kind === 'extract' && /虫|蟲/.test(name)) labels.push('虫素材');
    if (['plant', 'mushroom', 'nut', 'seed', 'sprout'].includes(kind)) labels.push('植物・きのこ');
    if (kind?.startsWith('cooking-') || /食材/.test(description)) labels.push('料理素材');
    if (/特産品|もちもの交換/.test(description)) labels.push('特産品');
    if (kind === 'armor-sphere') labels.push('鎧玉');
    if (kind === 'voucher' || /チケット|引換券|食事券/.test(name)) labels.push('チケット');
    if (kind === 'certificate') labels.push('狩猟証');
    return labels.length ? labels : ['その他'];
}

const labelsById = new Map(items.map(item => [item[0], categories(item)]));
const categoryLabels = ['すべての分類', 'モンスター素材', '鉱石素材', '骨素材', '魚素材', '虫素材',
    '植物・きのこ', '料理素材', '特産品', '鎧玉', 'チケット', '狩猟証', 'その他'];
for (const [index, label] of categoryLabels.entries()) $('category').add(new Option(label, index ? label : ''));

function node(tag, value, parent) {
    const element = document.createElement(tag);
    if (value) element.textContent = value;
    parent?.append(element);
    return element;
}

let view = 'items';
let selected = null;
let limit = 30;

function show(nextView, entry = null) {
    view = nextView;
    selected = entry?.[0] ?? null;
    $('query').value = entry?.[1] ?? '';
    $('category').value = '';
    refresh();
}

function link(parent, entry, nextView) {
    const button = node('button', entry[1], parent);
    button.className = 'link';
    button.onclick = () => {
        show(nextView, entry);
        $('query').scrollIntoView({block: 'center'});
    };
}

function recipeLine(parent, recipe, includeOutput) {
    const row = node('li', '', parent);
    recipe.inputs.forEach((id, index) => {
        if (index) row.append(' ＋ ');
        link(row, itemById.get(id), 'items');
    });
    if (includeOutput) {
        row.append(' → ');
        link(row, recipe.item, 'items');
    }
    row.append(` ×${recipe.amount}（完成数）`);
}

function conditionText([rank, kind, part, chance, quantity]) {
    return [ranks[rank] ?? rank, kinds[kind] ?? kind, part, quantity == null ? '' : `×${quantity}`,
        chance == null ? '' : `${chance}%`].filter(Boolean).join(' · ');
}

function detail(parent, title) {
    const details = node('details', '', parent);
    node('summary', title, details);
    return node('ul', '', details);
}

function renderItem(item, parent) {
    const [id, name, description] = item;
    node('h3', name, parent);
    node('small', labelsById.get(id).join(' · '), parent);
    node('p', description, parent);
    const rewards = sources.get(id) ?? [];
    if (rewards.length) {
        const list = detail(parent, `モンスターからの入手（${rewards.length}条件）`);
        for (const [monster, ...condition] of rewards) {
            const row = node('li', '', list);
            link(row, monster, 'monsters');
            row.append(' · ' + conditionText(condition));
        }
    } else {
        const fish = description?.match(/^([^。\s]+)の(?:大きな)?ウロコ/);
        const source = description?.includes('鉱脈で') ? '鉱脈で採掘' :
            description?.includes('骨塚で') ? '骨塚で採取' :
            fish ? `${fish[1]}の釣り素材` : '';
        node('p', source || (item[4].length ? '入手方法の一つは調合' : 'このデータには詳細な入手条件がありません。'), parent);
    }
    if (item[4].length) {
        const list = detail(parent, '作り方（調合）');
        for (const [amount, inputs] of item[4]) recipeLine(list, {amount, inputs}, false);
    }
    if (usedIn.has(id)) {
        const list = detail(parent, 'この素材を使う調合');
        for (const recipe of usedIn.get(id)) recipeLine(list, recipe, true);
    }
    if (selected !== null) for (const details of parent.querySelectorAll('details')) details.open = true;
}

function renderMonster(monster, parent) {
    node('h3', monster[1], parent);
    node('p', monster[2], parent);
    node('p', monster[3].join(' · '), parent);
    const list = detail(parent, '入手素材・報酬条件');
    for (const [id, ...condition] of monster[4]) {
        const row = node('li', '', list);
        link(row, itemById.get(id), 'items');
        row.append(' · ' + conditionText(condition));
    }
    if (selected !== null) list.parentNode.open = true;
}

function render() {
    const query = normalize($('query').value);
    const matches = name => normalize(name).includes(query);
    const category = $('category').value;
    const rows = view === 'recipes' ?
        recipes.filter(({item, inputs}) => matches(item[1]) || inputs.some(id => matches(itemById.get(id)[1]))) :
        (view === 'items' ? items : monsters).filter(entry =>
            (selected === null ? matches(entry[1]) : entry[0] === selected) &&
            (view !== 'items' || !category || labelsById.get(entry[0]).includes(category)));
    $('count').textContent = `${rows.length}件`;
    $('results').replaceChildren();
    for (const entry of rows.slice(0, limit)) {
        const card = node('article', '', $('results'));
        if (view === 'items') renderItem(entry, card);
        if (view === 'monsters') renderMonster(entry, card);
        if (view === 'recipes') {
            node('h3', entry.item[1], card);
            recipeLine(node('ul', '', card), entry, true);
        }
    }
    $('more').hidden = rows.length <= limit;
}

function refresh() {
    limit = 30;
    $('category').hidden = view !== 'items';
    $('query').placeholder = view === 'recipes' ? '完成品名・材料名で検索' :
        view === 'monsters' ? 'モンスター名で検索' : '素材・アイテム名で検索';
    for (const button of document.querySelectorAll('[data-view]')) {
        button.setAttribute('aria-pressed', button.dataset.view === view);
    }
    render();
}
for (const button of document.querySelectorAll('[data-view]')) button.onclick = () => show(button.dataset.view);
$('query').oninput = $('category').onchange = () => {
    selected = null;
    refresh();
};
$('more').onclick = () => { limit += 30; render(); };
$('source').textContent = `データ取得日 ${date}`;
refresh();

let photo, previewUrl, worker, busy;

function selectPhoto(file) {
    if (!file || busy) return;
    photo = file;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    $('preview').src = previewUrl;
    $('preview').hidden = false;
    $('scan').disabled = false;
    $('matches').replaceChildren();
    $('progress').textContent = '';
}

$('photo').onchange = event => selectPhoto(event.target.files[0]);
function useClipboardImage(image) {
    $('photo').value = '';
    $('paste-help').hidden = true;
    selectPhoto(image);
}

document.addEventListener('paste', event => {
    const files = Array.from(event.clipboardData?.files ?? []);
    const image = files.find(file => file.type.startsWith('image/')) ??
        Array.from(event.clipboardData?.items ?? [])
            .find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile();
    if (image && !busy) {
        event.preventDefault();
        useClipboardImage(image);
    } else if (event.target === $('paste-field')) {
        event.preventDefault();
        if (!busy) $('progress').textContent = 'スクリーンショットをコピーしてから貼り付けてください。';
    }
});

$('paste-image').onclick = async () => {
    if (busy) return;
    $('paste-image').disabled = true;
    try {
        const entries = await navigator.clipboard.read();
        for (const entry of entries) {
            const type = entry.types.find(value => value.startsWith('image/'));
            if (!type) continue;
            const image = await entry.getType(type);
            if (!busy) useClipboardImage(image);
            return;
        }
        if (!busy) $('progress').textContent = 'スクリーンショットをコピーしてから貼り付けてください。';
    } catch {
        if (!busy) {
            $('paste-help').hidden = false;
            $('progress').textContent = '貼り付け欄を長押しして「ペースト」を選んでください。';
        }
    } finally {
        $('paste-image').disabled = false;
    }
};

function loadOcr() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const script = node('script', '', document.head);
        script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error('OCR library unavailable')); };
    });
}

$('scan').onclick = async () => {
    busy = $('scan').disabled = $('photo').disabled = true;
    $('matches').replaceChildren();
    try {
        $('progress').textContent = '日本語の読み取りを準備中…';
        await $('preview').decode();
        await loadOcr();
        worker ??= await Tesseract.createWorker('jpn', 1, {
            logger: message => {
                if (message.status === 'recognizing text') {
                    $('progress').textContent = `読み取り中 ${Math.round(message.progress * 100)}%`;
                }
            }
        });
        await worker.setParameters({tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT});
        const canvas = document.createElement('canvas');
        const img = $('preview');
        const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const {data: {text}} = await worker.recognize(canvas);
        const recognized = normalize(text);
        const candidates = [
            ...items.map(entry => [entry, 'items']),
            ...monsters.map(entry => [entry, 'monsters'])
        ].filter(([entry]) => normalize(entry[1]).length >= 2 && recognized.includes(normalize(entry[1])));
        candidates.sort((a, b) => b[0][1].length - a[0][1].length);
        for (const [entry, nextView] of candidates) link($('matches'), entry, nextView);
        $('progress').textContent = candidates.length ? `画像から${candidates.length}件の候補を検出` :
            '候補が見つかりませんでした。素材名を大きく写した画像でお試しください。';
    } catch {
        $('progress').textContent = '画像を読み取れませんでした。JPEG・PNG画像とネット接続を確認してください。';
    } finally {
        busy = $('scan').disabled = $('photo').disabled = false;
    }
};
