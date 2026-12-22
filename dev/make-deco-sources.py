#!/usr/bin/env python3
"""Writes data/armor/deco-sources.json: the decorations and skill cuffs of a source players want to leave out of
Find sets (player request 20 Dec 2026: "filters to remove musou, ravi or festi decos"), from this site's item
sources (data/items/<id>.json "where", sources-auto's live snapshot) and data/armor/index.json:

  raviente  - the GX decorations refined from Raviente armour (armour-refinement of a "Raviente" / "Ravi" piece,
              or the decoration's own name: "Raviente BM GX1", "Violent Ravi GN GX5", ...)
  festival  - every recipe of it needs a Hunter Festival prize material (an item the Festival prizes give,
              data/sources festa-*, or named "Festival ..." / "Festi ...": Festival Emblem, Festi Memories,
              Festival Gem, Cuff Base・Festi), in its own recipe or, for a decoration refined from armour, in every
              recipe of that armour along its upgrade chain (as for musou)
  road      - the only way to get it is the Hunting Road shop (Road points; no recipe)
  musou     - every way to get it needs a Musou material (player request 22 Dec 2026: "any decos that come from
              musous, like Elysium, Fonce, Rafan, Demonclad"): a smithy recipe with one, or refining a piece whose
              every recipe, along its upgrade chain (data/equipment), needs one. A Musou material: no monster drops
              it, and every quest players can take on Hunsterverse (data/quest-where.json offered or unconfirmed)
              that rewards it is a Musou quest (data/quests.json category "Musou", the client's quest category),
              with at least one such quest; besides those it may only be sold in the Road shop (the Road shop sells
              most late materials and has its own filter, so it does not count as a way out of Musou)

A tag holds only when every way to get the item needs it (one recipe without a Festival material keeps a
decoration off the festival list).

Two more lists are by what the item gives, not where it comes from (player request 22 Dec 2026: "exclude weapon
tech and PZ cuffs"):

  tech      - gives points in a Weapon Tech tree (rules.json rules.tech_trees: SnS Tech ... MS Tech): every Hiden
              cuff ("SnS・S. Atk") and the "Hiden?" / "True?" decorations
  pz        - a P cuff with a Zenith skill (index.json cuff kind "P" and a Zenith id: the PZ cuffs)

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
    "musou": "Musou decorations (Elysium, Demonclad, Dojiclad, Rafan, Bonne, Fonce, Heruto, Iroasu and any other needing a Musou-only material)",
    "tech": "Weapon Tech skills (Hiden cuffs and decorations)",
    "pz": "PZ cuffs (P cuffs with a Zenith skill)",
}
MUSOU_CATEGORY = "Musou"
# The player's own list of Musou decoration series (.itsfred, #feature-requests 22 Dec 2026 15:59 UTC: "All decos from
# musous: Elysium Demonclad Dojiclad Rafan Bonne Fonce Heruto Iroasu"). The material rule misses Bonne (Freezing Iron:
# its Musou quests 23648/23649 are not offered here, only the Road shop sells it) and Heruto/Iroasu (a crest a
# non-Musou quest also rewards), so these series count as Musou by name too.
MUSOU_SERIES = ("Elysium", "Demonclad", "Dojiclad", "Rafan", "Bonne", "Fonce", "Heruto", "Iroasu")

_items = {}
_cache = {}


def load(rel):
    if rel not in _cache:
        _cache[rel] = json.load(open(os.path.join(ROOT, rel), encoding="utf-8"))
    return _cache[rel]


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


def musou_quest(qid):
    if "musou" not in _cache:
        _cache["musou"] = {q["id"] for q in load("data/quests.json")["quests"] if q.get("category") == MUSOU_CATEGORY}
    return qid in _cache["musou"]


def offered(qid):
    return load("data/quest-where.json")["quests"].get(str(qid), {}).get("status") in ("offered", "unconfirmed")


def musou_material(i):
    j = item(i)
    if j.get("drops"):
        return False
    quests = [r[0] for r in j.get("rewards") or [] if offered(r[0])]
    if not quests or not all(musou_quest(q) for q in quests):
        return False
    return all(w[0].startswith("road-shop") for w in j.get("where", []))


def makes():
    """{(slot, piece id): [make rows]} of data/equipment: ["c" | "u", from piece, [[item, qty]], zenny, note]."""
    if "makes" not in _cache:
        out = {}
        for slot in ("head", "chest", "arms", "waist", "legs"):
            folder = os.path.join(ROOT, "data", "equipment", slot)
            for name in os.listdir(folder):
                if name[0].isdigit() and name.endswith(".json"):
                    for pid, e in load(os.path.join("data", "equipment", slot, name))["eq"].items():
                        out[(slot, int(pid))] = e.get("make") or []
        _cache["makes"] = out
    return _cache["makes"]


def piece_needs(material, slot, pid, seen=()):
    """Every recipe of the piece needs such a material: in its own materials or (an upgrade) its base piece's."""
    rows = makes().get((slot, pid)) or []
    if not rows or (slot, pid) in seen:
        return False
    for r in rows:
        if any(material(m[0]) for m in r[2] or []):
            continue
        if r[0] == "u" and piece_needs(material, slot, r[1], seen + ((slot, pid),)):
            continue
        return False
    return True


def tags(row):
    j = item(row[0])
    ways = j.get("where", [])
    out = set()
    if "Ravi" in row[1]:
        out.add("raviente")
    if row[1].split(" ")[0] in MUSOU_SERIES:
        out.add("musou")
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
        if any(musou_material(m[0]) for m in info.get("mats") or []):
            t.add("musou")
        if w[0] == "armour-refinement" and info.get("pieces"):
            for tag, material in (("musou", musou_material), ("festival", festival_material)):
                if all(piece_needs(material, p[0], p[1]) for p in info["pieces"]):
                    t.add(tag)
        recipes.append(t)
    # quest rewards and drops are ways too (none of the tags)
    if j.get("rewards") or j.get("drops") or j.get("quests"):
        recipes.append(set())
    if recipes:
        out |= set.intersection(*recipes)
    return out


def build():
    index = json.load(open(os.path.join(ROOT, "data", "armor", "index.json"), encoding="utf-8"))
    tech_trees = {int(k) for k in load("data/armor/rules.json")["rules"]["tech_trees"]}
    lists = {k: [] for k in NAMES}
    for row in index["decorations"]:
        if row[2] not in ("d", "c") or not row[5]:
            continue
        for t in tags(row):
            lists[t].append(row[0])
        if any(p[0] in tech_trees and p[1] > 0 for p in row[4]):
            lists["tech"].append(row[0])
        if row[2] == "c" and len(row) > 9 and row[9] == "P" and row[6]:
            lists["pz"].append(row[0])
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
