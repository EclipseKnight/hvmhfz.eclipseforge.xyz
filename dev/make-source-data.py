#!/usr/bin/env python3
"""Builds the Database's item sources: where every item comes from, and one page per source.

Input: hvmhfz_re `data/item_sources_detail.json` (`tools/items/item_sources.py build`, docs/item-sources.md section
14): every source of every item (shops, gacha, events and gifts, the Sky Corridor, crafting, exchanges) as
structured rows, and per item the quests players can start that reward it, let you gather or fish it, or put it in
the supply box. Item names come from this site's data/items/index.json (dev/make-item-data.py), so run that first.

Writes:
  - data/sources/index.json   {"_about", "taken", "groups": [[id, name, about]], "sources": [[id, name, group,
                              currency, items, about]], "custom": {quest id: [title, rank, where it is listed]}}:
                              every source page, for sources.html, the item page and the search; "custom" only when
                              an approved custom quest is on the event list;
  - data/sources/<id>.json    one source: {"id", "name", "group", "cur", "about", "rows": [{"item", "qty", "qty_max", "price",
                              "chance", "limit", "gate", "when", "note", "builtin", "cur", "mats": [[item, qty]],
                              "pieces": [[slot, id, name]], "quests", "badges": [[code, name, tier]]}]} (fields
                              only where set; "badges": a bounty milestone's badges, source bounty-milestones,
                              linked to /achievements.html#<code>; "qty_max": combining makes qty to qty_max); the Diva shop's rows are Song Skills, no items:
                              "name" instead of "item";
  - data/items/<id>.json      adds "where": [[source id, row without item]] (monster drops in quests players can
                              start as ["monster", {"monster": game id, "name", "when": rank, "methods", "note"}]),
                              "gather" (quest ids players can start
                              that let you gather it), "fish" (that let you fish it; part 208), "supply" (whose
                              supply box holds it, usable in that quest only; part 208), "offered" (the quests of
                              "rewards" that players can start; [] when the item has rewards but none is, so the
                              page marks them "not offered in game" and the index count leaves them out),
                              "custom" (the custom quests of "offered": [quest id, when, qty, pct] per reward row)
                              and "unlisted": [reward, gather] (quest files no list offers); makes the file for an
                              item that has only these, and counts them in data/items/index.json (the 5th field).
                              dev/make-item-data.py keeps these keys when it rewrites the item files.

Client patch v1.32 (every player since 28 Nov 2026): apply_v132() first applies dev/weapon-progression-v132.json
(dev/make-v132-data.py, from Erupe's weapon progression): the shop rows Erupe hides from v1.32 players are left out,
the Road's tower material rows get their new prices, the Sky Corridor's tables 4005-4202 of Districts 1-4 are the
ones Erupe serves, and the Raviente carve quests and the two Tower event quests reward what Erupe pays.

Approved custom quests (made by players on this site, ids from 65000) have no quest page and are not in this site's
quest data: their titles, ranks and places go into data/sources/index.json "custom", their reward rows into the item
files. One the detail file has no title and rewards for is left out (without_unknown_custom_quests()).

After that it runs dev/make-quest-counters.py: data/sources/quests/<counter>.json (the quests each counter gives) and
"counters" in data/sources/index.json, from data/quest-where.json. So whoever runs this script gets both.

Usage: python3 dev/make-source-data.py [--re /root/mhfz/hvmhfz_re/data/item_sources_detail.json]
Check: python3 dev/check-sources.py (every source page and item link resolves; tests this script too).
"""
import json
import pathlib
import sys
from importlib import import_module

from item_sources import SOURCE_KEYS, count_sources  # dev/item_sources.py

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
RE_DETAIL = pathlib.Path("/root/mhfz/hvmhfz_re/data/item_sources_detail.json")
WHERE_INPUTS = ROOT / "dev" / "quest-where-inputs.json"   # dev/make-quest-where.py (quest_places)
GIFTS = ROOT / "dev" / "gifts-missions.json"   # dev/make-gift-data.py (with_gifts)
V132 = ROOT / "dev" / "weapon-progression-v132.json"   # dev/make-v132-data.py (apply_v132)

GROUPS = [
    ("shop", "Shops", "Bought for Road points (RdP), GCP, Frontier points or zenny."),
    ("gacha", "Gacha", "Gacha prizes; the chance is per draw of the gacha's prize list."),
    ("event", "Events and gifts", "Event campaigns, the Hunter Festival, Diva Defense, the weekly conquest, cups, bounty "
              "milestones and gifts."),
    ("sky", "Sky Corridor", "The tower's treasure by district and its present box."),
    ("craft", "Crafting", "Made at the smithy, the Tower Felyne, the Combiner, the cuff workshop or by combining."),
    ("exchange", "Exchanges and other rewards", "Lotteries, guild treasure hunts, stamp cards, the Raviente claim and quest supplies."),
    ("quest", "Quests", "Quest rewards, gathering, fishing and supply boxes in quests players can start."),
]
QUEST_SOURCES = {
    "quest-rewards": ("Quest rewards", "Items in the reward groups of quests players can start (the quest lists, events, "
                      "cups, approved custom quests and the Sky Corridor). Each item's page lists the quests and chances."),
    "gathering": ("Gathering in quests", "Items you can gather (gathering points, fishing, mining, bug catching) in quests "
                  "players can start. Each item's page lists the quests."),
    "fishing": ("Fishing in quests", "Fish caught from the fish in a quest's water (the game's fish table, drawn by "
                "the quest's rank) in quests players can start. Each item's page lists the quests."),
    "quest-supply-box": ("Quest supply boxes", "Items in the supply box of quests players can start. They can be used in "
                     "that quest only: supply items are taken back when the quest ends. Each item's page lists the "
                     "quests."),
}
QUEST_KEYS = (("gather", "gathering"), ("fish", "fishing"), ("supply", "quest-supply-box"))


def build(detail, names, places=None):
    """(index, pages, per_item) from the hvmhfz_re detail and this site's item names {id: name}. Rows of items the
    site does not know are left out (counted in index["skipped"]). PLACES: quest_places()."""
    sources = detail["sources"]
    pages, per_item, skipped = {}, {}, 0
    for sid, s in sources.items():
        if s["group"] == "monster":
            continue  # the monster pages and the item page's "Dropped by" cover drops
        pages[sid] = {"id": sid, "name": s["name"], "group": s["group"], "cur": s.get("cur", ""),
                      "about": s.get("about", ""), "rows": []}
        if s.get("guide"):
            pages[sid]["guide"] = s["guide"]   # [address, words]: the guide that explains the source (js/source.js)
    for r in detail["rows"]:
        if r["item"] not in names:
            skipped += 1
            continue
        if sources[r["src"]]["group"] == "monster":
            # no page of its own: the item page links the monster's page (by its game id, "monster")
            row = {k: v for k, v in r.items() if k not in ("src", "item")}
            row["name"] = sources[r["src"]]["name"]
            per_item.setdefault(r["item"], {}).setdefault("where", []).append(["monster", row])
            continue
        page = pages.get(r["src"])
        if page is None:
            continue
        row = {k: v for k, v in r.items() if k != "src"}
        page["rows"].append(row)
        per_item.setdefault(r["item"], {}).setdefault("where", []).append(
            [r["src"], {k: v for k, v in row.items() if k != "item"}])
    for sid, s in detail.get("songs", {}).items():   # Diva Defense's Song Skills: sold like items, but no items
        pages[sid] = dict(s, id=sid)
    for sid, (name, about) in QUEST_SOURCES.items():
        if sid in pages:
            raise ValueError("quest source %s is also a source of the detail file" % sid)
        pages[sid] = {"id": sid, "name": name, "group": "quest", "cur": "", "about": about, "rows": []}
    custom = custom_quest_rewards(detail)
    for key, q in sorted(detail.get("quests", {}).items(), key=lambda kv: int(kv[0])):
        item = int(key)
        if item not in names:
            skipped += 1
            continue
        mine = per_item.setdefault(item, {})
        if q.get("reward"):
            mine["offered"] = q["reward"]
            rows = [r for r in custom.get(item, []) if r[0] in q["reward"]]
            if rows:
                mine["custom"] = rows
            pages["quest-rewards"]["rows"].append({"item": item, "quests": len(q["reward"])})
        for k, sid in QUEST_KEYS:
            if q.get(k):
                mine[k] = q[k]
                pages[sid]["rows"].append({"item": item, "quests": len(q[k])})
        if q.get("unlisted_reward") or q.get("unlisted_gather"):
            mine["unlisted"] = [q.get("unlisted_reward", 0), q.get("unlisted_gather", 0)]
    pages = {k: v for k, v in pages.items() if v["rows"]}
    order = {g[0]: i for i, g in enumerate(GROUPS)}
    listed = sorted(pages.values(), key=lambda p: (order[p["group"]], p["name"].lower()))
    index = {
        "_about": "Every item source on the Database's Sources pages, written by dev/make-source-data.py from hvmhfz_re "
                  "data/item_sources_detail.json. sources: [id, name, group, currency, items, about].",
        "taken": (detail.get("taken_at") or "")[:10],
        "groups": [list(g) for g in GROUPS if any(p["group"] == g[0] for p in listed)],
        "sources": [[p["id"], p["name"], p["group"], p["cur"], len({r.get("item", r.get("name")) for r in p["rows"]}), p["about"]]
                    for p in listed],
        "skipped": skipped,
    }
    if detail.get("custom_quest_info"):
        index["custom"] = custom_quest_index(detail, places or {})
    return index, pages, per_item


SKY_TABLES = {"4005": "main table 4005", "4006": "main table 4006", "4007": "extra table 4007",
              "4202": "extra table 4202"}
ORDINALS = {"1": "1st", "2": "2nd", "3": "3rd", "4": "4th"}


def apply_v132(detail, v132):
    """The detail as a client patch v1.32 player gets it (dev/weapon-progression-v132.json, from Erupe's weapon
    progression; every player is on v1.32 since 28 Nov 2026): the shop rows Erupe hides are left out and the Road
    rows it prices up get their new price (matched by shop, item and quantity, as Erupe matches the row id); the Sky
    Corridor's server tables 4005, 4006, 4007 and 4202 of each District are the ones Erupe serves (the gift tables
    6001+ stay as the detail has them); the Raviente carve quests that pay a stack on every clear reward those items,
    and the event quests that lose the upgrade gems no longer reward them. Returns a new detail."""
    detail = dict(detail, sources=dict(detail["sources"]), quests=dict(detail.get("quests", {})))
    hidden = {(r["src"], r["item"], r["qty"]) for r in v132["shopHidden"]}
    prices = {(r["src"], r["item"], r["qty"]): r["newPrice"] for r in v132["shopPrices"]}
    districts = {"sky-treasure-" + b: b for b in v132["sky"]}
    draws = v132["draws"]
    rows = []
    for r in detail["rows"]:
        key = (r["src"], r["item"], r.get("qty", 1))
        if key in hidden:
            continue
        if r["src"] in districts and r.get("when") in SKY_TABLES.values():
            continue
        if key in prices:
            r = dict(r, price=prices[key])
        rows.append(r)
    for sid, b in districts.items():
        if sid not in detail["sources"]:
            detail["sources"][sid] = {"group": "sky", "cur": "", "name": "Sky Corridor treasure: %s District" % ORDINALS[b]}
        detail["sources"][sid] = dict(
            detail["sources"][sid],
            about="Rolled at the end of a tower quest in this district; the chance is per draw. Since client patch "
                  "v1.32 a clear draws about %d times from the main table with a Duremudira kill (%d-%d without, by "
                  "the floor reached) and about %d times from table 4007 with a kill."
                  % (round(draws["kill"]), round(min(draws["rows"][2:])), round(max(draws["rows"][2:])),
                     round(draws["extraKill"])))
        for t, label in SKY_TABLES.items():
            table = v132["sky"][b].get(t) or []
            total = sum(w for _i, _q, w in table)
            for item, qty, weight in table:
                rows.append({"chance": round(100.0 * weight / total, 2), "item": item, "qty": qty, "src": sid,
                             "when": label})
    detail["rows"] = sorted(rows, key=lambda r: (r["item"], r["src"], json.dumps(r, sort_keys=True)))
    quests = detail["quests"]
    listed = {q for v in quests.values() for q in v.get("reward") or []}
    for q, stacks in v132["carveRewards"].items():
        if int(q) not in listed:
            continue  # no quest list offers it
        for item in {i for i, _n in stacks}:
            mine = dict(quests.get(str(item)) or {})
            mine["reward"] = sorted(set(mine.get("reward") or []) | {int(q)})
            quests[str(item)] = mine
    gone = set(v132["gemlessQuests"])
    for item in v132["gems"]:
        mine = dict(quests.get(str(item)) or {})
        if mine.get("reward"):
            mine["reward"] = [q for q in mine["reward"] if q not in gone]
            if not mine["reward"]:
                del mine["reward"]
            quests[str(item)] = mine
    return detail


def without_unknown_custom_quests(detail):
    """The detail without the custom quests ("custom_quests", quest ids from 65000) it has no "custom_quest_info" for:
    an item page would count a quest it cannot show. That is every custom quest of a detail file written before
    hvmhfz_re part 452 (dev/make-item-data.py's quest data never has them). Returns a new detail; an item left with
    nothing keeps no quest entry."""
    unknown = set(detail.get("custom_quests") or []) - {int(q) for q in detail.get("custom_quest_info") or {}}
    if not unknown:
        return detail
    quests = {}
    for item, q in detail.get("quests", {}).items():
        mine = {}
        for k, v in q.items():
            if isinstance(v, list):
                v = [i for i in v if i not in unknown]
            if v:
                mine[k] = v
        if mine:
            quests[item] = mine
    return dict(detail, quests=quests)


def with_gifts(detail):
    """The detail with the login gifts and seasonal gifts (dev/gifts-missions.json), which hvmhfz_re's file has not."""
    sources, rows = import_module("make-gift-data").gift_sources(json.loads(GIFTS.read_text(encoding="utf-8")))
    return dict(detail, sources=dict(detail["sources"], **sources), rows=detail["rows"] + rows)


def quest_places(inputs):
    """{event list type: "Counter > menu"} of the stable patch's counters (dev/quest-where-inputs.json, as
    dev/make-quest-where.py reads it): where the game lists a quest of that type. Two counters are joined by " or "."""
    places = {}
    for row in inputs["patches"]["stable"]["rows"]:
        for t in row["types"]:
            path = " > ".join([row["counter"]] + row["path"])
            if path not in places.setdefault(t, []):
                places[t].append(path)
    return {t: " or ".join(paths) for t, paths in places.items()}


def custom_quest_index(detail, places):
    """{quest id: [title, rank, where it is listed]} for data/sources/index.json; "" for a title or a place the data
    does not give (then the page leaves the place out)."""
    return {q: [info["title"], info["rank"], " or ".join(dict.fromkeys(places[t] for t in info["types"] if t in places))]
            for q, info in sorted((detail.get("custom_quest_info") or {}).items())}


def custom_quest_rewards(detail):
    """{item: [[quest id, when, qty, percent], ...]}, best chance first: the reward rows of the custom quests. The same
    item in two groups with the same condition, amount and chance is one row."""
    out = {}
    for q, info in (detail.get("custom_quest_info") or {}).items():
        for group in info["rewards"]:
            lines = {}
            for item, qty, pct in group["items"]:
                lines.setdefault(item, []).append((qty, pct))
            for item, got in lines.items():
                low, high = min(g[0] for g in got), max(g[0] for g in got)
                row = [int(q), group["when"], low if low == high else f"{low}-{high}", round(sum(g[1] for g in got), 2)]
                if row not in out.setdefault(item, []):
                    out[item].append(row)
    return {item: sorted(rows, key=lambda r: (-r[3], r[0], r[1], str(r[2]))) for item, rows in out.items()}


def merge_items(items_dir, per_item, names):
    """Puts the source keys into data/items/<id>.json and the counts into index.json. An item file left with no
    drops, quests, rewards or source keys is deleted (dev/make-item-data.py writes none for such an item). An item
    with reward quests none of which players can start gets "offered": [], so its page marks each of them."""
    index_path = items_dir / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    counts = {}
    for path in items_dir.glob("*.json"):
        if path.name == "index.json":
            continue
        d = json.loads(path.read_text(encoding="utf-8"))
        old = {k: d.pop(k) for k in SOURCE_KEYS if k in d}
        new = per_item.get(d["id"], {})
        if not (d["drops"] or d["quests"] or d["rewards"] or new):
            path.unlink()  # its last source is gone: no file, as dev/make-item-data.py would write it
            continue
        mine = {k: new[k] for k in SOURCE_KEYS if k in new}
        if d["rewards"] and "offered" not in mine:
            mine["offered"] = []  # no reward quest is offered: the page marks each "not offered in game"
        d.update(mine)
        counts[d["id"]] = count_sources(d)
        if old != mine:
            path.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for item, new in per_item.items():
        path = items_dir / f"{item}.json"
        if item in counts:
            continue
        d = {"id": item, "name": names[item], "drops": [], "quests": [], "rewards": []}
        d.update({k: new[k] for k in SOURCE_KEYS if k in new})
        counts[item] = count_sources(d)
        path.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for row in index["items"]:
        row[4] = counts.get(row[0], 0)
    index_path.write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def write(index, pages, out_dir):
    out_dir.mkdir(exist_ok=True)
    for old in out_dir.glob("*.json"):
        old.unlink()
    for sid, page in pages.items():
        (out_dir / f"{sid}.json").write_text(json.dumps(page, ensure_ascii=False, separators=(",", ":")),
                                             encoding="utf-8")
    (out_dir / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")),
                                        encoding="utf-8")


def main(argv):
    src = RE_DETAIL
    if "--re" in argv:
        src = pathlib.Path(argv[argv.index("--re") + 1])
    detail = without_unknown_custom_quests(json.loads(src.read_text(encoding="utf-8")))
    detail = apply_v132(detail, json.loads(V132.read_text(encoding="utf-8")))
    detail = with_gifts(detail)
    items = json.loads((DATA / "items" / "index.json").read_text(encoding="utf-8"))["items"]
    names = {r[0]: r[1] for r in items}
    index, pages, per_item = build(detail, names, quest_places(json.loads(WHERE_INPUTS.read_text(encoding="utf-8"))))
    write(index, pages, DATA / "sources")
    import_module("make-quest-counters").write()   # the quest lists of the counters, and their rows in that index
    merge_items(DATA / "items", per_item, names)
    with_src = sum(1 for v in per_item.values() if any(v.get(k) for k in ("where", "offered", "gather", "fish", "supply")))
    print(f"{len(pages)} sources, {sum(len(p['rows']) for p in pages.values())} rows, {len(per_item)} items with "
          f"source data ({with_src} with a source players can use), {index['skipped']} rows of items the site lacks")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
