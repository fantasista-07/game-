"""
Phase 0: Wilds MHDB API investigation
Tests available endpoints and Japanese locale support.

Usage: python3 scripts/phase0/check_wilds_api.py

Note: Python urllib gets 403; use curl subprocess or requests with User-Agent.
"""
import json
import subprocess


BASE = "https://wilds.mhdb.io"


def get(path: str, locale: str = "ja") -> dict | list:
    url = f"{BASE}/{locale}/{path}" if not path.startswith("/") else f"{BASE}{path}"
    result = subprocess.run(
        ["curl", "-s", "-w", "\nHTTP_STATUS:%{http_code}", url],
        capture_output=True, text=True, timeout=15
    )
    lines = result.stdout.rsplit("\n", 1)
    body = lines[0]
    status = lines[1].replace("HTTP_STATUS:", "") if len(lines) > 1 else "?"
    try:
        data = json.loads(body) if body else None
    except json.JSONDecodeError:
        data = None
    return {"status": status, "data": data}


ENDPOINTS_TO_TEST = [
    "monsters?limit=1",
    "items?limit=1",
    "skills?limit=1",
    "armor?limit=1",
    "decorations?limit=1",
    "weapons?limit=1",
    "locations",
    "charms?limit=1",
    "motion-values?limit=1",
    "ailments?limit=1",
    "food",
    "meals",
    "ingredients",
]


if __name__ == "__main__":
    print("=== Wilds API version ===")
    r = subprocess.run(["curl", "-s", f"{BASE}/version"], capture_output=True, text=True)
    print(r.stdout)

    print("\n=== Endpoint availability (ja locale) ===")
    for ep in ENDPOINTS_TO_TEST:
        result = get(ep)
        status = result["status"]
        data = result["data"]
        count = len(data) if isinstance(data, list) else ("ok" if data else "null")
        print(f"  /ja/{ep}: HTTP {status} → {count}")

    print("\n=== Locale support check ===")
    for locale in ["ja", "en"]:
        result = get("monsters?limit=1", locale)
        if isinstance(result["data"], list) and result["data"]:
            print(f"  {locale}: {result['data'][0].get('name')}")
