const restQuery = document.querySelector("#rest-query");
const restStatus = document.querySelector("#rest-status");
const restResults = document.querySelector("#rest-results");
const restCatalog = window.wildsData;

if (!restCatalog) {
  restStatus.textContent = "素材データを読み込めませんでした。";
  restQuery.disabled = true;
} else {
  const DROP_TYPE_LABELS = {
    'target-reward': '討伐報酬',
    'carve': '剥ぎ取り',
    'carve-rotten': '腐敗死体剥ぎ取り',
    'wound-destroyed': '傷痕報酬',
    'broken-part': '部位破壊',
    'carve-severed': '切断剥ぎ取り',
    'carve-rotten-severed': '腐敗死体切断剥ぎ取り',
  };
  const RANK_LABELS = { 'low': '下位', 'high': '上位' };

  const FIELD_INFO = {
    sand:   { name: '隔ての砂原', bg: '#8b6118', text: '#fff', mapUrl: 'https://www.mhwildsbuild.com/map?area=windward-plains-1' },
    forest: { name: '緋の森',     bg: '#5c3023', text: '#fff', mapUrl: 'https://www.mhwildsbuild.com/map?area=scarlet-forest-1' },
    valley: { name: '油涌き谷',   bg: '#7a5218', text: '#fff', mapUrl: 'https://www.mhwildsbuild.com/map?area=oilwell-basin-1' },
    cliff:  { name: '氷霧の断崖', bg: '#2a5f80', text: '#fff', mapUrl: 'https://www.mhwildsbuild.com/map?area=iceshard-cliffs-1' },
    ruins:  { name: '竜都の跡形', bg: '#4a3568', text: '#fff', mapUrl: 'https://www.mhwildsbuild.com/map?area=ruins-of-wyveria-1' },
  };

  function renderAreaBadges(name) {
    const areaData = window.wildsCreatureAreas?.[name];
    if (!areaData?.length) return null;
    const wrap = document.createElement('div');
    wrap.className = 'area-badges';
    for (const { field, areas } of areaData) {
      const info = FIELD_INFO[field];
      if (!info) continue;
      const urlBase = info.mapUrl.replace(/-\d+$/, '-');
      const badge = document.createElement('span');
      badge.className = 'area-field-badge';
      badge.style.cssText = `background:${info.bg};color:${info.text}`;
      const fieldLabel = document.createElement('span');
      fieldLabel.className = 'field-label';
      fieldLabel.textContent = info.name;
      badge.append(fieldLabel);
      for (const a of areas) {
        const link = document.createElement('a');
        link.href = urlBase + a;
        link.target = '_blank';
        link.rel = 'noopener';
        link.className = 'area-num';
        link.title = `${info.name} エリア${a} — mhwildsbuild.comで地図を開く`;
        link.textContent = a;
        badge.append(link);
      }
      wrap.append(badge);
    }
    return wrap.children.length ? wrap : null;
  }

  const monsterDropMap = new Map();
  for (const monster of restCatalog.monsters) {
    const [, monsterName, , , rewards] = monster;
    for (const [itemId, rank, dropType, partName, probability] of rewards) {
      if (!monsterDropMap.has(itemId)) monsterDropMap.set(itemId, []);
      monsterDropMap.get(itemId).push({ monsterName, rank, dropType, partName, probability });
    }
  }
  const monsterRewardIds = new Set(monsterDropMap.keys());
  const normalize = (name) => name.normalize("NFKC").toLowerCase().replace(/[\s・]/g, "");
  const itemNames = new Map(restCatalog.items.map(([id, name]) => [id, name]));
  const materials = [
    ...restCatalog.items.map(([id, name]) => ({id, name})),
    ...window.wildsFieldEntries,
  ].map(entry => ({
    ...entry,
    key: normalize(entry.name),
    aliasKeys: [...(entry.aliases || []), ...(entry.itemIds || []).map(id => itemNames.get(id)).filter(Boolean)].map(normalize),
  }));

  restQuery.addEventListener("input", () => {
    const query = normalize(restQuery.value);
    restResults.replaceChildren();
    if (!query) {
      restStatus.textContent = "素材名・生き物の名前の一部でも検索できます。";
      return;
    }

    const matches = materials.filter(({ key, aliasKeys }) => key.includes(query) || aliasKeys.some(alias => alias.includes(query)));
    matches.sort((a, b) =>
      Number(b.key === query) - Number(a.key === query)
    );
    restStatus.textContent = matches.length
      ? `${matches.length} 件${matches.length > 20 ? "（先頭20件を表示）" : ""}`
      : "該当する素材が見つかりません。";

    for (const entry of matches.slice(0, 20)) {
      const { id, name } = entry;
      const condition = window.wildsRestConditions[id];
      const acquisition = window.wildsItemAcquisition?.[id];
      const row = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = name;
      const details = document.createElement("div");
      if (entry.category) {
        const fields = [
          entry.category,
          entry.location && `場所：${entry.location}`,
          entry.method,
          entry.itemIds?.length && `入手品：${entry.itemIds.map(id => itemNames.get(id)).filter(Boolean).join("、")}`,
        ];
        details.textContent = fields.filter(Boolean).join(" · ");
        const source = document.createElement("a");
        source.href = entry.source;
        source.textContent = "出典";
        details.append(" ", source);
        if (entry.additionalSource) {
          const additional = document.createElement("a");
          additional.href = entry.additionalSource;
          additional.textContent = "補足資料";
          details.append(" · ", additional);
        }
      } else if (condition) {
        details.textContent =
          `環境：${condition.environment} ／ 時間帯：${condition.time}。${condition.note}`;
      } else if (acquisition) {
        details.textContent = [acquisition.location, acquisition.method].filter(Boolean).join(" · ");
        const source = document.createElement("a");
        source.href = acquisition.source;
        source.textContent = "出典";
        details.append(" ", source);
      } else if (monsterRewardIds.has(id)) {
        const drops = monsterDropMap.get(id);
        const grouped = new Map();
        for (const { monsterName, rank, dropType, partName, probability } of drops) {
          const key = `${monsterName}\0${rank}`;
          if (!grouped.has(key)) grouped.set(key, { monsterName, rank, byType: new Map() });
          const typeKey = dropType === 'broken-part' ? `broken-part\0${partName}` : dropType;
          if (!grouped.get(key).byType.has(typeKey)) grouped.get(key).byType.set(typeKey, { dropType, partName, probs: [] });
          grouped.get(key).byType.get(typeKey).probs.push(probability);
        }
        const lines = [];
        for (const { monsterName, rank, byType } of grouped.values()) {
          const typeParts = [];
          for (const { dropType, partName, probs } of byType.values()) {
            const label = dropType === 'broken-part'
              ? `部位破壊（${partName}）`
              : (DROP_TYPE_LABELS[dropType] ?? dropType);
            typeParts.push(`${label} ${probs.map(p => `${p}%`).join('・')}`);
          }
          lines.push(`${monsterName}（${RANK_LABELS[rank] ?? rank}）: ${typeParts.join('、')}`);
        }
        details.textContent = lines.join(' / ');
      } else {
        details.textContent = "休憩条件は未登録です。";
      }

      // エリアバッジ（wildsCreatureAreasデータがある場合）
      const badges = renderAreaBadges(name);
      if (badges) details.append(badges);

      const location = entry.category ? entry : acquisition;
      if (location?.locationDetail) {
        const route = document.createElement("div");
        route.className = 'location-detail';
        route.textContent = `目印：${location.locationDetail} `;
        const source = document.createElement("a");
        source.href = location.locationSource;
        source.textContent = "場所の出典";
        route.append(source);
        details.append(route);
      }
      if (location?.locationMapImage) {
        const a = document.createElement('a');
        a.href = location.locationMapImage;
        a.target = '_blank';
        a.rel = 'noopener';
        a.title = 'クリックで拡大';
        a.style.cssText = 'display:block;margin-top:.35rem';
        const img = document.createElement('img');
        img.src = location.locationMapImage;
        img.alt = `${name}の出現場所マップ`;
        img.className = 'location-map-img';
        img.style.cssText = 'cursor:zoom-in';
        a.append(img);
        details.append(a);
      }
      if (entry.shelteredFishingSpot) {
        const {description, source} = entry.shelteredFishingSpot;
        const route = document.createElement("div");
        route.textContent = `キャンプ近くの釣り場：${description} `;
        const reference = document.createElement("a");
        reference.href = source;
        reference.textContent = "釣り場の出典";
        route.append(reference);
        details.append(route);
      }
      row.append(title, details);
      const trades = Object.entries(window.wildsTrades || {}).flatMap(([partner, entries]) =>
        entries.filter(([given, , received]) => given === id || received === id)
          .map(entry => [partner, entry]));
      if (trades.length) {
        if (!condition && !acquisition && !monsterRewardIds.has(id)) details.remove();
        const tradeDetails = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = `もちもの交換（${trades.length}件）`;
        const list = document.createElement("ul");
        for (const [partner, [given, count, received, amount, limit]] of trades) {
          const item = document.createElement("li");
          item.textContent = `${partner} · 渡す ${itemNames.get(given)} ×${count} → 受け取る ${itemNames.get(received)} ×${amount}（交換回数 ${limit}）`;
          list.append(item);
        }
        const source = document.createElement("a");
        source.href = window.wildsTradeSource;
        source.textContent = "交換条件の出典";
        tradeDetails.append(summary, list, source);
        row.append(tradeDetails);
      }
      restResults.append(row);
    }
  });
  const initialQuery = new URLSearchParams(location.search).get("q");
  if (initialQuery) {
    restQuery.value = initialQuery;
    restQuery.dispatchEvent(new Event("input"));
  }
}
