#!/usr/bin/env python3
"""Writes data/armor/deco-sources.json: the decorations and skill cuffs of a source players want to leave out of
Find sets (player request 20 Dec 2026: "filters to remove musou, ravi or festi decos"), from this site's item
sources (data/items/<id>.json "where", sources-auto's live snapshot) and data/armor/index.json:

  raviente  - the GX decorations refined from Raviente armour (armour-refinement of a "Raviente" / "Ravi" piece,
              or the decoration's own name: "Raviente BM GX1", "Violent Ravi GN GX5", ...)
  festival  - every recipe of it needs a Hunter Festival prize material (an item the Festival prizes give,
              data/sources festa-*, or named "Festival ..." / "Festi ...": Festival Emblem, Festi Memories,
              Festival Gem, Cuff Base・Festi)
  road      - the only way to get it is the Hunting Road shop (Road points; no recipe)

A tag holds only when every way to get the item needs it (one recipe without a Festival material keeps a
decoration off the festival list). The data has no mark for "Musou" decorations: Musou quests reward common
materials that other quests and monsters give too, so no decoration needs them.

    python3 dev/make-deco-sources.py           (writes the file)
    python3 dev/make-deco-sources.py --check   (exit 1 when the file differs from what the data gives)

Run it after dev/make-armor-data.py or an item-sources refresh that changes recipes."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "armor", "deco-sources.json")
NAMES = {
    "raviente": "Raviente decorations (refined from Raviente armour)",
    "festival": "Festival decorations and cuffs (made with Hunter Festival prizes)",
    "road": "Hunting Road shop only (Road points)",
}

_items = {}


def item(i):
    if i not in _items:
        path = os.path.join(ROOT, "data", "items", "%d.json" % i)
        _items[i] = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {"name": str(i), "where": []}
    return _items[i]


def festival_material(i):
    j = item(i)
    name = j.get("name", "")
    if name.startswith("Festival ") or name.startswith("Festi ") or "・Festi" in name:
        return True
    return any(w[0].startswith("festa") for w in j.get("where", []))


def tags(row):
    j = item(row[0])
    ways = j.get("where", [])
    out = set()
    if "Ravi" in row[1]:
        out.add("raviente")
    recipes = []
    for w in ways:
        info = w[1] if len(w) > 1 and isinstance(w[1], dict) else {}
        t = set()
        if any("Ravi" in p[2] for p in info.get("pieces") or []):
            t.add("raviente")
        if any(festival_material(m[0]) for m in info.get("mats") or []) or w[0].startswith("festa"):
            t.add("festival")
        if w[0].startswith("road-shop"):
            t.add("road")
        recipes.append(t)
    # quest rewards and drops are ways too (none of the tags)
    if j.get("rewards") or j.get("drops") or j.get("quests"):
        recipes.append(set())
    if recipes:
        out |= set.intersection(*recipes)
    return out


def build():
    index = json.load(open(os.path.join(ROOT, "data", "armor", "index.json"), encoding="utf-8"))
    lists = {k: [] for k in NAMES}
    for row in index["decorations"]:
        if row[2] not in ("d", "c") or not row[5]:
            continue
        for t in tags(row):
            lists[t].append(row[0])
    return {
        "_about": "Decorations and skill cuffs per source, for Find sets' source filter (dev/make-deco-sources.py)",
        "version": index.get("version", ""),
        "sources": [[k, NAMES[k], sorted(lists[k])] for k in NAMES],
    }


def main():
    data = build()
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        old = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
        if old != text:
            print("data/armor/deco-sources.json is not what the data gives: run python3 dev/make-deco-sources.py")
            return 1
        print("deco sources OK")
        return 0
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    for k, name, ids in data["sources"]:
        print("%-9s %4d  %s" % (k, len(ids), name))
    return 0


if __name__ == "__main__":
    sys.exit(main())
