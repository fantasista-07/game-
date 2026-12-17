const restQuery = document.querySelector("#rest-query");
const restStatus = document.querySelector("#rest-status");
const restResults = document.querySelector("#rest-results");
const restCatalog = window.wildsData;

if (!restCatalog) {
  restStatus.textContent = "素材データを読み込めませんでした。";
  restQuery.disabled = true;
} else {
  const monsterRewardIds = new Set(
    restCatalog.monsters.flatMap((monster) => monster[4].map(([id]) => id)),
  );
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
        details.textContent =
          "モンスター報酬で入手可能。対象のクエストを受注できる場合は、休憩よりクエスト選びを優先。";
      } else {
        details.textContent = "休憩条件は未登録です。";
      }
      const location = entry.category ? entry : acquisition;
      if (location?.locationDetail) {
        const route = document.createElement("div");
        route.textContent = `エリア・目印：${location.locationDetail} `;
        const source = document.createElement("a");
        source.href = location.locationSource;
        source.textContent = "場所の出典";
        route.append(source);
        details.append(route);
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
