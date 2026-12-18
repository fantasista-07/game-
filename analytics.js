(() => {
  const preferenceKey = "game-wilds-analytics-disabled";
  const preference = new URLSearchParams(window.location.search).get("analytics");
  let disabled = preference === "off";

  try {
    if (preference === "off") {
      window.localStorage.setItem(preferenceKey, "true");
    } else if (preference === "on") {
      window.localStorage.removeItem(preferenceKey);
    }
    disabled = disabled || window.localStorage.getItem(preferenceKey) === "true";
  } catch {
    // The URL can still disable analytics for this page if storage is unavailable.
  }

  if (disabled) return;

  const beacon = document.createElement("script");
  beacon.type = "module";
  beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
  beacon.setAttribute("data-cf-beacon", '{"token": "b080e3b9386741dc819160a80a5f2244"}');
  document.body.append(beacon);
})();
