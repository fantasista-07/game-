'use strict';

const {items, monsters, date} = window.wildsData;
const $ = (id) => document.getElementById(id);
const itemById = new Map(items.map(item => [item[0], item]));
const monsterById = new Map(monsters.map(monster => [monster[0], monster]));
const sources = new Map();
const usedIn = new Map();
// In-game crafting numbers, matched by output and ingredients.
// https://monsterhunterwilds.wiki.fextralife.com/Crafting
const recipeNumbers = new Map([
    ['1,24', '001'],
    ['2,1,26', '002'],
    ['170,26,105', '003'],
    ['3,25', '004'],
    ['150,3,62', '005'],
    ['184,27,69', '006'],
    ['155,29,101', '007'],
    ['4,61,581', '008'],
    ['581,26,27', '009'],
    ['141,27,61', '010'],
    ['5,141,403', '011'],
    ['11,29,62', '012'],
    ['154,29,110', '013'],
    ['151,29,150', '014'],
    ['139,26,113', '015'],
    ['142,438', '016'],
    ['143,439', '017'],
    ['140,493,581', '018'],
    ['144,111,581', '019'],
    ['146,144,403', '020'],
    ['152,29,111', '021'],
    ['145,111,141', '022'],
    ['147,112,581', '023'],
    ['149,147,403', '024'],
    ['153,29,112', '025'],
    ['148,112,141', '026'],
    ['71,68,69', '027'],
    ['582,101,113', '028'],
    ['13,101,583', '029'],
    ['14,582,584', '030'],
    ['169,14,114', '031'],
    ['169,14,587', '032'],
    ['127,69,70', '033'],
    ['156,69,98', '034'],
    ['15,28', '035'],
    ['66,91', '036'],
    ['66,92', '037'],
    ['420,66,113', '038'],
    ['168,27,68', '039'],
    ['183,12,98', '040'],
    ['180,12,99', '041'],
    ['161,12,100', '042'],
    ['586,70,585', '043'],
    ['18,67,586', '044'],
    ['19,30,67', '045'],
    ['157,99,100', '046'],
    ['380,36,157', '047'],
    ['123,157,158', '048'],
    ['39,115', '049'],
    ['39,36,589', '050'],
    ['40,258', '051'],
    ['49,116', '052'],
    ['49,36,588', '053'],
    ['41,36,101', '054'],
    ['42,36,102', '055'],
    ['43,30,36', '056'],
    ['44,36,103', '057'],
    ['45,36,104', '058'],
    ['46,36,98', '059'],
    ['47,36,99', '060'],
    ['48,36,100', '061'],
    ['381,36,68', '062'],
    ['379,36,62', '063'],
    ['377,36,111', '064'],
    ['378,36,112', '065'],
    ['130,257', '066'],
]);
const recipes = items.flatMap(item => item[4].map(([amount, inputs]) => {
    const number = recipeNumbers.get([item[0], ...[...inputs].sort((a, b) => a - b)].join(","));
    return {item, amount, inputs, number};
})).sort((a, b) => (Number(a.number) || Infinity) - (Number(b.number) || Infinity));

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

const FIELD_INFO = {
    sand:   { name: '隔ての砂原', bg: '#8b6118', mapUrl: 'https://www.mhwildsbuild.com/map?area=windward-plains-1' },
    forest: { name: '緋の森',     bg: '#5c3023', mapUrl: 'https://www.mhwildsbuild.com/map?area=scarlet-forest-1' },
    valley: { name: '油涌き谷',   bg: '#7a5218', mapUrl: 'https://www.mhwildsbuild.com/map?area=oilwell-basin-1' },
    cliff:  { name: '氷霧の断崖', bg: '#2a5f80', mapUrl: 'https://www.mhwildsbuild.com/map?area=iceshard-cliffs-1' },
    ruins:  { name: '竜都の跡形', bg: '#4a3568', mapUrl: 'https://www.mhwildsbuild.com/map?area=ruins-of-wyveria-1' },
};

function renderAreaBadges(name, parent) {
    const areaData = window.wildsCreatureAreas?.[name];
    if (!areaData?.length) return;
    const wrap = node('div', '', parent);
    wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:.35rem;margin:.4rem 0 .15rem';
    for (const { field, areas } of areaData) {
        const info = FIELD_INFO[field];
        if (!info) continue;
        const urlBase = info.mapUrl.replace(/-\d+$/, '-');
        const badge = document.createElement('span');
        badge.style.cssText = `display:inline-flex;align-items:center;gap:.15rem;padding:.18rem .45rem .18rem .4rem;border-radius:.35rem;background:${info.bg};color:#fff;font-size:.78em;line-height:1.5;white-space:nowrap`;
        const lbl = node('span', info.name, badge);
        lbl.style.cssText = 'font-weight:700;padding-right:.3rem;border-right:1px solid rgba(255,255,255,.4);margin-right:.1rem';
        for (const n of areas) {
            const a = document.createElement('a');
            a.href = urlBase + n;
            a.target = '_blank';
            a.rel = 'noopener';
            a.title = `${info.name} エリア${n} — mhwildsbuild.comで地図を開く`;
            a.textContent = String(n);
            a.style.cssText = 'background:rgba(255,255,255,.22);border-radius:.2rem;padding:.05rem .28rem;color:#fff;text-decoration:none';
            badge.append(a);
        }
        wrap.append(badge);
    }
}

const kinds = {
    'target-reward': 'ターゲット報酬', carve: '剥ぎ取り', 'broken-part': '部位破壊',
    'carve-rotten': '腐敗した死体の剥ぎ取り', 'wound-destroyed': '傷口破壊',
    'tempered-wound-destroyed': '歴戦傷の破壊', 'carve-severed': '切断部位の剥ぎ取り',
    'carve-rotten-severed': '腐敗した切断部位の剥ぎ取り', 'carve-crystallized': '結晶化した死体の剥ぎ取り',
    'broken-fragment': '破片'
};
const ranks = {low: '下位', high: '上位', master: 'マスター'};
const armorKinds = {head: '頭', chest: '胴', arms: '腕', waist: '腰', legs: '脚'};
const weaponKinds = {
    'great-sword': '大剣', 'sword-and-shield': '片手剣', 'dual-blades': '双剣',
    'long-sword': '太刀', 'hammer': 'ハンマー', 'hunting-horn': '狩猟笛',
    'lance': 'ランス', 'gunlance': 'ガンランス', 'switch-axe': 'スラッシュアックス',
    'charge-blade': 'チャージアックス', 'insect-glaive': '操虫棍',
    'light-bowgun': 'ライトボウガン', 'heavy-bowgun': 'ヘビィボウガン', 'bow': '弓',
};
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[\s・·]/g, '');

function categories([id, name, description, kind]) {
    const labels = [];
    if (sources.has(id)) labels.push('モンスター素材');
    if (kind === 'ore') labels.push('鉱石素材');
    if (kind === 'bone') labels.push('骨素材');
    if (kind === 'fish' || (window.wildsFieldEntries || []).some(entry => entry.category === '魚' && entry.itemIds?.includes(id)) || /ウロコ|釣り上げ/.test(name + description) && /魚|ウオ|アロワナ|デメキン/.test(description)) labels.push('魚素材');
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
    '植物・きのこ', '料理素材', '特産品', '環境生物', '鎧玉', 'チケット', '狩猟証', 'その他'];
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

function viewUrl(nextView, id) {
    const url = new URL(location.href);
    url.searchParams.delete('item');
    url.searchParams.delete('monster');
    url.searchParams.delete('equip');
    if (id !== null) {
        if (nextView === 'monsters') url.searchParams.set('monster', id);
        else if (nextView === 'equipment') url.searchParams.set('equip', id);
        else url.searchParams.set('item', id);
    }
    return url;
}

function saveView(addEntry = false) {
    const state = {view, selected, limit, query: $('query').value, category: $('category').value};
    const previous = history.state?.wildsNotebook;
    const method = addEntry && Object.keys(state).some(key => state[key] !== previous?.[key])
        ? 'pushState' : 'replaceState';
    history[method]({wildsNotebook: state}, '', viewUrl(view, selected));
}

function show(nextView, entry = null) {
    view = nextView;
    if (nextView === 'equipment' && entry?.entryKey) {
        selected = entry.entryKey;
        $('query').value = entry.name;
    } else {
        selected = entry?.[0] ?? null;
        $('query').value = entry?.[1] ?? '';
    }
    $('category').value = '';
    refresh();
    saveView(true);
}

function link(parent, entry, nextView) {
    const anchor = node('a', entry[1], parent);
    anchor.href = viewUrl(nextView, entry[0]);
    anchor.onclick = event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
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

function renderThumbnail(parent, url, alt, size) {
    if (!url) return;
    const image = node('img', '', parent);
    image.alt = alt;
    image.width = size;
    image.height = size;
    image.style.objectFit = 'contain';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', () => image.remove(), {once: true});
    image.src = url;
}

function renderItemIcon(parent, itemId) {
    const filename = window.wildsItemIcons?.[itemId];
    if (filename) {
        renderThumbnail(parent, `https://mhwilds.kiranico.net/ITEM/icon_v0/${filename}`, '', 32);
    }
}

function fieldItems(entry) {
    return (entry.itemIds || []).map(id => itemById.get(id)).filter(Boolean);
}

function renderTrades(id, parent) {
    const groups = Object.entries(window.wildsTrades || {}).flatMap(([partner, rows]) =>
        rows.filter(([given, , received]) => given === id || received === id)
            .map(row => [partner, row]));
    if (!groups.length) return false;

    const list = detail(parent, `もちもの交換（${groups.length}件）`);
    list.parentNode.open = true;
    for (const [partner, [given, givenCount, received, receivedCount, limit]] of groups) {
        const row = node('li', `${partner} · 渡す `, list);
        link(row, itemById.get(given), 'items');
        row.append(` ×${givenCount} → 受け取る `);
        link(row, itemById.get(received), 'items');
        row.append(` ×${receivedCount}（交換回数 ${limit}）`);
    }
    node('a', '交換一覧でこの素材を調べる', list.parentNode).href =
        `../wilds-item-trade/?item=${id}`;
    list.parentNode.append(' · ');
    node('a', '交換条件の出典', list.parentNode).href = window.wildsTradeSource;
    return true;
}

function getEquipmentEntries() {
    return [
        ...(window.wildsEquipment?.armor || []).map(a => ({...a, equipType: 'armor', entryKey: `a:${a.id}`})),
        ...(window.wildsWeapons || []).map(w => ({...w, equipType: 'weapon', entryKey: `w:${w.id}`})),
    ];
}

function renderMaterialList(parent, title, {zenny, materials}) {
    if (!materials?.length) return;
    const list = detail(parent, `${title}（${zenny?.toLocaleString() ?? 0}z）`);
    for (const [matId, matName, qty] of materials) {
        const row = node('li', '', list);
        const item = itemById.get(matId);
        if (item) link(row, item, 'items');
        else row.append(matName);
        row.append(` ×${qty}`);
        const drops = sources.get(matId);
        if (drops?.length) {
            const uniqueMonsters = [...new Map(drops.map(([m]) => [m[0], m[1]])).values()];
            const note = node('span', '　', row);
            note.style.cssText = 'color:#666;font-size:.9em';
            uniqueMonsters.slice(0, 3).forEach((name, i) => {
                if (i) note.append('・');
                note.append(name);
            });
            if (uniqueMonsters.length > 3) note.append(`他${uniqueMonsters.length - 3}体`);
        }
    }
}

function renderEquipment(entry, parent) {
    const heading = node('h3', '', parent);
    if (selected === null) {
        const anchor = node('a', entry.name, heading);
        anchor.href = viewUrl('equipment', entry.entryKey);
        anchor.onclick = event => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            show('equipment', entry);
            $('query').scrollIntoView({block: 'center'});
        };
    } else {
        heading.textContent = entry.name;
    }
    const meta = entry.equipType === 'armor'
        ? [armorKinds[entry.kind] ?? entry.kind, ranks[entry.rank] ?? entry.rank, `レア${entry.rarity}`, `防御 ${entry.defense}`]
        : [weaponKinds[entry.kind] ?? entry.kind, `レア${entry.rarity}`];
    node('small', meta.filter(Boolean).join(' · '), parent);
    const recipeMap = entry.equipType === 'armor' ? window.wildsArmorRecipes : window.wildsWeaponRecipes;
    const recipe = recipeMap?.[entry.id];
    if (recipe?.craft?.materials?.length) renderMaterialList(parent, '製作素材', recipe.craft);
    if (recipe?.upgrade?.materials?.length) renderMaterialList(parent, '強化素材', recipe.upgrade);
    if (!recipe?.craft?.materials?.length && !recipe?.upgrade?.materials?.length)
        node('p', '素材データがありません。', parent);
    if (selected !== null) for (const d of parent.querySelectorAll('details')) d.open = true;
}

function renderItem(item, parent) {
    const [id, name, description] = item;
    node('h3', name, parent);
    renderItemIcon(parent, id);
    node('small', labelsById.get(id).join(' · '), parent);
    node('p', description, parent);
    const catches = (window.wildsFieldEntries || []).filter(entry => entry.itemIds?.includes(id));
    for (const entry of catches) {
        const row = node('p', '入手元：', parent);
        node('a', entry.name, row).href =
            `guides/materials.html?q=${encodeURIComponent(entry.name)}#rest`;
    }
    const acquisition = window.wildsItemAcquisition?.[id];
    if (acquisition) {
        if (acquisition.location) node('p', `場所：${acquisition.location}`, parent);
        node('p', acquisition.method, parent);
        if (acquisition.temperedMonsterIds) {
            const row = node('p', '対象の歴戦モンスター：', parent);
            const targets = acquisition.temperedMonsterIds.map(id => monsterById.get(id)).filter(Boolean);
            targets.forEach((monster, index) => {
                if (index) row.append('、');
                link(row, monster, 'monsters');
            });
        }
        if (acquisition.locationDetail) {
            const route = node('p', `採集の目安：${acquisition.locationDetail} `, parent);
            node('a', '場所の出典', route).href = acquisition.locationSource;
        }
        const references = node('p', '', parent);
        node('a', '入手情報の出典', references).href = acquisition.source;
        if (acquisition.additionalSource) {
            references.append(' · ');
            node('a', '補足資料', references).href = acquisition.additionalSource;
        }
    }
    const hasTrades = renderTrades(id, parent);
    const rewards = sources.get(id) ?? [];
    if (rewards.length) {
        const list = detail(parent, `モンスターからの入手（${rewards.length}条件）`);
        for (const [monster, ...condition] of rewards) {
            const row = node('li', '', list);
            link(row, monster, 'monsters');
            row.append(' · ' + conditionText(condition));
        }
    } else if (!acquisition && !catches.length && !hasTrades) {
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
    const icon = window.wildsMonsterIcons?.[monster[0]];
    if (icon) renderThumbnail(parent, `assets/monster-icons/${icon}`, '', 96);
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

function renderFieldEntry(entry, card) {
    node('h3', entry.name, card);
    renderThumbnail(card, entry.image, entry.name, 80);
    node('small', entry.category, card);
    if (entry.location) node('p', `場所：${entry.location}`, card);
    renderAreaBadges(entry.name, card);
    if (entry.locationDetail) {
        const route = node('p', `エリア・目印：${entry.locationDetail} `, card);
        node('a', '場所の出典', route).href = entry.locationSource;
    }
    if (entry.locationMapImage) {
        const a = document.createElement('a');
        a.href = entry.locationMapImage;
        a.target = '_blank';
        a.rel = 'noopener';
        a.title = 'クリックで拡大';
        a.style.cssText = 'display:block;margin:.35rem 0 0';
        const img = document.createElement('img');
        img.src = entry.locationMapImage;
        img.alt = `${entry.name}の出現場所マップ`;
        img.style.cssText = 'max-width:100%;max-height:220px;object-fit:contain;border-radius:.4rem;display:block;border:1px solid rgba(0,0,0,.12);cursor:zoom-in';
        a.append(img);
        card.append(a);
    }
    if (entry.shelteredFishingSpot) {
        const {description, source} = entry.shelteredFishingSpot;
        const route = node('p', `キャンプ近くの釣り場：${description} `, card);
        node('a', '釣り場の出典', route).href = source;
    }
    const rewards = fieldItems(entry);
    if (rewards.length) {
        const list = detail(card, '入手できるアイテム');
        list.parentNode.open = true;
        for (const item of rewards) link(node('li', '', list), item, 'items');
    }
    if (entry.method) node('p', entry.method, card);
    const links = node('p', '', card);
    node('a', '出典', links).href = entry.source;
    if (entry.additionalSource) {
        links.append(' · ');
        node('a', '補足資料', links).href = entry.additionalSource;
    }
}

function render() {
    const query = normalize($('query').value);
    const matches = name => normalize(name).includes(query);
    const category = $('category').value;
    if (view === 'equipment') {
        if (!window.wildsEquipment && !window.wildsWeapons) {
            $('count').textContent = '装備データを読み込んでいます…';
            $('results').replaceChildren();
            $('more').hidden = true;
            return;
        }
        if (!query && selected === null) {
            $('count').textContent = '防具・武器の名前で検索できます。';
            $('results').replaceChildren();
            $('more').hidden = true;
            return;
        }
        const equipEntries = getEquipmentEntries();
        const equipRows = equipEntries.filter(e => selected !== null ? e.entryKey === selected : matches(e.name));
        $('count').textContent = `${equipRows.length}件`;
        $('results').replaceChildren();
        for (const entry of equipRows.slice(0, limit)) {
            const card = node('article', '', $('results'));
            renderEquipment(entry, card);
        }
        $('more').hidden = equipRows.length <= limit;
        return;
    }
    if (view === 'items' && selected === null && !query && !category) {
        $('count').textContent = '名前を入力するか、分類を選んでください。';
        $('results').replaceChildren();
        $('more').hidden = true;
        return;
    }
    const fieldRows = view !== 'recipes' && selected === null
        ? (window.wildsFieldEntries || []).filter(entry => {
            const smallMonster = entry.category === '小型モンスター';
            if (view === 'monsters') return (smallMonster || entry.category === '環境生物') && [entry.name, ...(entry.aliases || [])].some(matches);
            const fieldCategory = {'魚': '魚素材', '小型モンスター': '虫素材'}[entry.category] ?? entry.category;
            return (!category || category === fieldCategory) &&
                [entry.name, ...(entry.aliases || []), ...fieldItems(entry).map(item => item[1])].some(matches);
        })
        : [];
    const rows = view === 'recipes' ?
        recipes.filter(({item, inputs, number}) => {
            const numberQuery = query.replace(/^no\.?\s*/, '');
            const numberMatches = /^\d{1,3}$/.test(numberQuery) && number === numberQuery.padStart(3, '0');
            return numberMatches || matches(item[1]) || inputs.some(id => matches(itemById.get(id)[1]));
        }) :
        (view === 'items' ? items : monsters).filter(entry =>
            (selected === null ? matches(entry[1]) : entry[0] === selected) &&
            (view !== 'items' || !category || labelsById.get(entry[0]).includes(category)));
    $('count').textContent = `${rows.length + fieldRows.length}件`;
    $('results').replaceChildren();
    for (const entry of [...fieldRows, ...rows].slice(0, limit)) {
        const card = node('article', '', $('results'));
        if (fieldRows.includes(entry)) renderFieldEntry(entry, card);
        else if (view === 'items') renderItem(entry, card);
        else if (view === 'monsters') renderMonster(entry, card);
        if (view === 'recipes') {
            node('h3', entry.number ? `No.${entry.number} ${entry.item[1]}` : entry.item[1], card);
            renderItemIcon(card, entry.item[0]);
            recipeLine(node('ul', '', card), entry, true);
        }
    }
    $('more').hidden = rows.length + fieldRows.length <= limit;
}

function refresh(nextLimit = 30) {
    limit = nextLimit;
    $('category').hidden = view !== 'items';
    $('query').placeholder = view === 'recipes' ? '番号・完成品名・材料名で検索' :
        view === 'monsters' ? '大型・小型モンスター、環境生物の名前で検索' :
        view === 'equipment' ? '防具・武器の名前で検索' :
        '素材・アイテム・生き物の名前で検索';
    for (const button of document.querySelectorAll('[data-view]')) {
        button.setAttribute('aria-pressed', button.dataset.view === view);
    }
    render();
}
for (const button of document.querySelectorAll('[data-view]')) button.onclick = () => show(button.dataset.view);
$('query').oninput = $('category').onchange = () => {
    selected = null;
    refresh();
    saveView();
};
$('more').onclick = () => {
    limit += 30;
    render();
    saveView();
};

function restoreView(state) {
    const params = new URLSearchParams(location.search);
    const linkedMonster = monsterById.get(Number(params.get('monster')));
    const linkedEquip = params.get('equip');
    const entry = linkedMonster ?? itemById.get(Number(params.get('item')));
    if (state) {
        view = state.view;
        selected = state.selected;
        $('query').value = state.query;
    } else if (linkedEquip) {
        view = 'equipment';
        selected = linkedEquip;
        const found = getEquipmentEntries().find(e => e.entryKey === linkedEquip);
        $('query').value = found?.name ?? '';
    } else {
        view = linkedMonster ? 'monsters' : 'items';
        selected = entry?.[0] ?? null;
        $('query').value = entry?.[1] ?? '';
    }
    $('category').value = state?.category ?? '';
    refresh(state?.limit);
}

$('source').textContent = `データ取得日 ${date}`;
const versionScript = document.querySelector('script[src*="lookup.js"]');
const versionMatch = versionScript?.src.match(/[?&]v=(\d+)/);
if (versionMatch) $('app-version').textContent = `v${versionMatch[1]}`;
restoreView(history.state?.wildsNotebook);
saveView();
window.addEventListener('popstate', event => restoreView(event.state?.wildsNotebook));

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
    $('progress').textContent = 'クリップボードを確認中…';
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
