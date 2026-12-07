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
  const normalize = (name) => name.normalize("NFKC").toLowerCase().trim();
  const materials = restCatalog.items.map(([id, name]) => ({
    id, name, key: normalize(name),
  }));

  restQuery.addEventListener("input", () => {
    const query = normalize(restQuery.value);
    restResults.replaceChildren();
    if (!query) {
      restStatus.textContent = "素材名の一部でも検索できます。";
      return;
    }

    const matches = materials.filter(({ key }) => key.includes(query));
    matches.sort((a, b) =>
      Number(b.key === query) - Number(a.key === query)
    );
    restStatus.textContent = matches.length
      ? `${matches.length} 件${matches.length > 20 ? "（先頭20件を表示）" : ""}`
      : "該当する素材が見つかりません。";

    for (const { id, name } of matches.slice(0, 20)) {
      const condition = window.wildsRestConditions[id];
      const row = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = name;
      const details = document.createElement("div");
      if (condition) {
        details.textContent =
          `環境：${condition.environment} ／ 時間帯：${condition.time}。${condition.note}`;
      } else if (monsterRewardIds.has(id)) {
        details.textContent =
          "モンスター報酬で入手可能。対象のクエストを受注できる場合は、休憩よりクエスト選びを優先。";
      } else {
        details.textContent = "休憩条件は未登録です。";
      }
      row.append(title, details);
      restResults.append(row);
    }
  });
}
