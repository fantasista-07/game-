'use strict';

const versionScript = document.querySelector('script[src*="trade.js"]');
const versionMatch = versionScript?.src.match(/[?&]v=(\d+)/);
if (versionMatch) document.getElementById('page-version').textContent = `v${versionMatch[1]}`;

for (const tracker of document.querySelectorAll('[data-material][data-required]')) {
    const input = tracker.querySelector('input');
    const status = tracker.querySelector('output');
    const required = Number(tracker.dataset.required);
    const key = `wilds.gathering-materials.owned.${tracker.dataset.material}`;
    try {
        input.value = localStorage.getItem(key) ?? '0';
    } catch {
        // The tracker still works for this page visit if storage is unavailable.
    }
    const update = () => {
        const owned = Number(input.value);
        const valid = Number.isSafeInteger(owned) && owned >= 0;
        const remaining = Math.max(0, required - (valid ? owned : 0));
        status.textContent = remaining ? `あと${remaining}個` : '入手済み';
        status.toggleAttribute('data-complete', remaining === 0);
        return valid ? owned : 0;
    };
    update();
    input.addEventListener('input', update);
    input.addEventListener('change', () => {
        const owned = update();
        input.value = owned;
        try {
            localStorage.setItem(key, String(owned));
        } catch {
            // The entered quantity remains visible for this page visit.
        }
    });
}

const locations = {
    キラマ: '隔ての砂原・クナファ',
    キラメカン: '緋の森・モリバーのアジト',
    メキキマシュ: '緋の森・モリバーのアジト',
    アイダ: '油涌き谷・アズズ',
    ドガード: '油涌き谷・アズズ',
    ヤブラン: '油涌き谷・アズズ',
    ルロウ: '氷霧の断崖・中層',
    セッカ: '交わりの峰スージャ',
    レン: '竜都の跡形・シルド',
};
const itemNames = new Map(window.wildsData.items.map(([id, name]) => [id, name]));
const groups = Object.entries(window.wildsTrades);
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s・]/g, '');
const query = document.getElementById('query');
const direction = document.getElementById('direction');
const partnerFilter = document.getElementById('partner');
const rows = document.getElementById('rows');
const count = document.getElementById('count');
const table = document.getElementById('table');

for (const [partner] of groups) {
    partnerFilter.add(new Option(partner, partner));
}
document.getElementById('source').href = window.wildsTradeSource;

function addItem(row, id, quantity) {
    const cell = row.insertCell();
    const link = document.createElement('a');
    link.href = `../wilds-material-notebook/?item=${id}`;
    link.textContent = itemNames.get(id);
    const amount = document.createElement('span');
    amount.textContent = ` ×${quantity}`;
    cell.append(link, amount);
}

function render(linkedItem) {
    const search = normalize(query.value);
    const matches = id => linkedItem === undefined
        ? normalize(itemNames.get(id) ?? '').includes(search)
        : id === linkedItem;
    rows.replaceChildren();
    for (const [partner, trades] of groups) {
        if (partnerFilter.value && partner !== partnerFilter.value) continue;
        for (const [given, givenCount, received, receivedCount, limit] of trades) {
            const matchesGiven = direction.value !== 'receive' && matches(given);
            const matchesReceived = direction.value !== 'give' && matches(received);
            if (!matchesGiven && !matchesReceived) continue;

            const row = rows.insertRow();
            const cell = row.insertCell();
            cell.textContent = partner;
            const location = document.createElement('small');
            location.textContent = locations[partner] ?? '';
            cell.append(location);
            addItem(row, given, givenCount);
            addItem(row, received, receivedCount);
            row.insertCell().textContent = limit;
        }
    }
    table.hidden = rows.rows.length === 0;
    count.textContent = table.hidden ? '条件に合う交換がありません。' : `${rows.rows.length}件`;
}

const params = new URLSearchParams(location.search);
let linkedItem = Number(params.get('item'));
const linkedDirection = params.get('direction');
if (linkedDirection === 'give' || linkedDirection === 'receive') direction.value = linkedDirection;
if (!itemNames.has(linkedItem)) linkedItem = undefined;
query.value = itemNames.get(linkedItem) ?? '';
query.addEventListener('input', () => {
    linkedItem = undefined;
    render();
});
direction.addEventListener('change', () => render(linkedItem));
partnerFilter.addEventListener('change', () => render(linkedItem));
render(linkedItem);

const spawnQuery = document.getElementById('spawn-query');
const spawnRows = Array.from(document.getElementById('spawn-rows').rows);
const spawnCount = document.getElementById('spawn-count');

function filterSpawnRows() {
    const search = normalize(spawnQuery.value);
    let matches = 0;
    for (const row of spawnRows) {
        row.hidden = !normalize(row.textContent).includes(search);
        if (!row.hidden) matches++;
    }
    spawnCount.textContent = matches ? `${matches}件` : '条件に合う特産品がありません。';
}

spawnQuery.addEventListener('input', filterSpawnRows);
filterSpawnRows();

for (const cb of document.querySelectorAll('[data-food]')) {
    const key = `wilds.food.checked.${cb.dataset.food}`;
    try { cb.checked = localStorage.getItem(key) === '1'; } catch {}
    cb.addEventListener('change', () => {
        try {
            if (cb.checked) localStorage.setItem(key, '1');
            else localStorage.removeItem(key);
        } catch {}
    });
}
