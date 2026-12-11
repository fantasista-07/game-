"""Refresh the bundled Japanese data from the Wilds MHDB API."""
import json
from datetime import date
from pathlib import Path
from subprocess import check_output

BASE = "https://wilds.mhdb.io/ja/"

def fetch(endpoint):
    rows = json.loads(check_output(["curl", "-fsSL", "--max-time", "30", BASE + endpoint]))
    if not isinstance(rows, list) or not rows:
        raise ValueError(f"Invalid {endpoint} response")
    return rows

def main():
    items = fetch("items")
    monsters = fetch("monsters")
    parts_url = "https://raw.githubusercontent.com/LartTyler/mhdb-wilds-data/main/output/merged/PartNames.json"
    parts = {p["part"]: p["names"]["ja"] for p in json.loads(
        check_output(["curl", "-fsSL", "--max-time", "30", parts_url])
    ) if p["names"].get("ja")}
    ids = {item["id"] for item in items}
    data = {
        "date": date.today().isoformat(),
        "items": [
            [i["id"], i["name"], i["description"], (i["icon"] or {}).get("kind"),
             [[r["amount"], [x["id"] for x in r["inputs"]]] for r in i["recipes"]]]
            for i in items
        ],
        "monsters": [
            [m["id"], m["name"], m["description"], [l["name"] for l in m["locations"]],
             [[r["item"]["id"], c["rank"], c["kind"], parts.get(c["part"], c["part"]), c["chance"], c["quantity"]]
              for r in m["rewards"] for c in r["conditions"]]]
            for m in monsters
        ],
    }
    references = {x for i in data["items"] for _, inputs in i[4] for x in inputs}
    references.update(r[0] for m in data["monsters"] for r in m[4])
    if references - ids:
        raise ValueError(f"Missing item IDs: {references - ids}")
    target = Path(__file__).resolve().parents[1] / "data" / "catalog.js"
    temporary = target.with_suffix(".tmp")
    temporary.write_text("window.wildsData = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    temporary.replace(target)

if __name__ == "__main__":
    main()
