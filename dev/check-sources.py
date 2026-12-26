#!/usr/bin/env python3
"""Checks the Database's item sources (dev/make-source-data.py) and tests that script.

  python3 dev/check-sources.py     "sources OK"

1. Tests make-source-data.py's build() on a small made-up hvmhfz_re detail file, and merge_items() on a few
   made-up item files (an item whose last source is gone loses its file); apply_v132() on a made-up detail and
   v1.32 file (a hidden shop row left out, a Road price raised, a District's server tables replaced by Erupe's and a
   new District page added, the gift tables kept, a carve quest added to its items, an event quest taken from the
   gems); and that the real dev/weapon-progression-v132.json was applied: no row it hides is in data/items.
2. Checks the data: every source in data/sources/index.json has its page file with the same id, group and item
   count, and every file is listed; every item a source page or an item's "where" names (and every material) is
   in data/items/index.json, so each /item.html?id= link resolves; every "where" names a listed source (each
   /source.html?id= link resolves) or a monster the monster index knows by id or by name; the index count of
   every item file with source keys is dev/item_sources.py's (the item page loads no file with a count of 0), and every item a source page lists has the
   source in its "where" (linked both ways); every bounty milestone row says what earns it and its badges are
   [code, name, tier] with a code the achievement board's #<code> takes; every custom quest an item counts has its
   title in data/sources/index.json "custom", and its reward rows when the item is a reward. Quests an item links that have no page
   are named (shown as text).
"""
import importlib.util
import json
import pathlib
import re
import sys
import tempfile

from item_sources import count_sources  # dev/item_sources.py

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
CUSTOM_QUEST_BASE = 65000   # approved custom quests (their Erupe quest ids): no page, data/sources/index.json "custom"


def load_module():
    spec = importlib.util.spec_from_file_location("make_source_data", ROOT / "dev" / "make-source-data.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_build(mod):
    detail = {
        "taken_at": "2026-11-13T02:09:57Z",
        "sources": {"road-shop-4": {"name": "Hunting Road shop: Decorations", "group": "shop", "cur": "RdP", "about": "a"},
                    "combining": {"name": "Item combining", "group": "craft", "cur": "", "about": "b"},
                    "monster-104": {"name": "Abiorugu", "group": "monster", "cur": "", "about": ""},
                    "bounty-milestones": {"name": "Bounty milestones", "group": "event", "cur": "", "about": "c"}},
        "rows": [{"item": 1, "src": "road-shop-4", "qty": 1, "price": 35000, "gate": "GR1"},
                 {"item": 2, "src": "combining", "qty": 1, "mats": [[1, 1], [3, 2]], "cur": ""},
                 {"item": 2, "src": "monster-104", "monster": 104, "when": "G", "methods": ["carve"]},
                 {"item": 99, "src": "road-shop-4", "price": 1},
                 {"item": 4, "src": "bounty-milestones", "qty": 1, "when": "300 Sky Corridor floors",
                  "badges": [["ms-sky-floors-300", "Sky Corridor 300 Floors", "Gold"]]}],
        "quests": {"1": {"reward": [10, 11], "gather": [12], "unlisted_reward": 4}, "3": {"unlisted_gather": 2},
                   "2": {"fish": [13, 14], "supply": [15]}},
    }
    index, pages, per_item = mod.build(detail, {1: "Gem", 2: "Potion", 3: "Herb", 4: "Secret Text"})
    problems = []

    def want(ok, what):
        if not ok:
            problems.append("make-source-data build: " + what)
    want(sorted(pages) == ["bounty-milestones", "combining", "fishing", "gathering", "quest-rewards", "quest-supply-box", "road-shop-4"],
         "pages %s" % sorted(pages))
    want(index["skipped"] == 1, "the unknown item 99 is skipped")
    want([s[0] for s in index["sources"]] == ["road-shop-4", "bounty-milestones", "combining", "fishing", "gathering", "quest-rewards",
                                              "quest-supply-box"],
         "sources in group order %s" % [s[0] for s in index["sources"]])
    want(index["taken"] == "2026-11-13", "taken date")
    want(per_item[1]["where"] == [["road-shop-4", {"qty": 1, "price": 35000, "gate": "GR1"}]], "item 1 where")
    want(per_item[1]["offered"] == [10, 11] and per_item[1]["gather"] == [12] and per_item[1]["unlisted"] == [4, 0],
         "item 1 quests")
    want(["monster", {"monster": 104, "when": "G", "methods": ["carve"], "name": "Abiorugu"}] in per_item[2]["where"],
         "monster rows go to the item with the monster's name")
    want(per_item[3] == {"unlisted": [0, 2]}, "item 3 only unlisted")
    want(per_item[4] == {"where": [["bounty-milestones", {"qty": 1, "when": "300 Sky Corridor floors", "badges": [
        ["ms-sky-floors-300", "Sky Corridor 300 Floors", "Gold"]]}]]}, "a bounty milestone row keeps its badges")
    want(pages["gathering"]["rows"] == [{"item": 1, "quests": 1}], "gathering page")
    # part 208: fishing and the quest supply box, quest lists like gathering
    want(per_item[2]["fish"] == [13, 14] and per_item[2]["supply"] == [15], "item 2 fish and supply")
    want(pages["fishing"]["rows"] == [{"item": 2, "quests": 2}], "fishing page")
    want(pages["quest-supply-box"]["rows"] == [{"item": 2, "quests": 1}], "supply page")

    # merge_items: an item whose last source is gone loses its file; one with drops keeps it without "where"
    with tempfile.TemporaryDirectory() as tmp:
        d = pathlib.Path(tmp)
        empty = {"drops": [], "quests": [], "rewards": []}
        files = {5: dict(empty, id=5, name="Jewel", where=[["road-shop-4", {"price": 1}]]),
                 6: dict(empty, id=6, name="Bone", drops=[{"monster": 1}], where=[["road-shop-4", {"price": 1}]]),
                 1: dict(empty, id=1, name="Gem", rewards=[[10, "Q10", "G", "main target", 1, 50.0],
                                                           [30, "Q30", "G", "main target", 1, 50.0]]),
                 3: dict(empty, id=3, name="Herb", rewards=[[40, "Q40", "LR", "main target", 1, 1.0]])}
        for iid, f in files.items():
            (d / f"{iid}.json").write_text(json.dumps(f), encoding="utf-8")
        (d / "index.json").write_text(json.dumps({"items": [[i, "", "", "", 1] for i in (1, 2, 3, 5, 6)]}),
                                      encoding="utf-8")
        mod.merge_items(d, per_item, {1: "Gem", 2: "Potion", 3: "Herb", 4: "Secret Text", 5: "Jewel", 6: "Bone"})
        counts = {r[0]: r[4] for r in json.loads((d / "index.json").read_text(encoding="utf-8"))["items"]}
        want(not (d / "5.json").exists() and counts[5] == 0, "an item with no source left loses its file")
        six = json.loads((d / "6.json").read_text(encoding="utf-8"))
        want("where" not in six and counts[6] == 1, "an item with drops keeps its file, without the old where")
        want((d / "2.json").exists() and counts[1] == 3,
             "items with sources get or keep their file; only reward rows of offered quests count (10, not 30)")
        three = json.loads((d / "3.json").read_text(encoding="utf-8"))
        want(three.get("offered") == [] and three.get("unlisted") == [0, 2] and counts[3] == 0,
             "an item whose reward quests are all not offered gets offered [] and counts 0")
        two = json.loads((d / "2.json").read_text(encoding="utf-8"))
        want(two.get("fish") == [13, 14] and two.get("supply") == [15] and counts[2] == 5,
             "fishing and supply quests are written and counted (part 208)")
    return problems


def check_data():
    problems, notes = [], []
    items = {r[0]: r for r in json.loads((DATA / "items" / "index.json").read_text(encoding="utf-8"))["items"]}
    index = json.loads((DATA / "sources" / "index.json").read_text(encoding="utf-8"))
    groups = {g[0] for g in index["groups"]}
    listed = {s[0]: s for s in index["sources"]}
    files = {p.stem for p in (DATA / "sources").glob("*.json") if p.name != "index.json"}
    for extra in sorted(files - set(listed)):
        problems.append(f"data/sources/{extra}.json is not in index.json")
    by_source = {}
    for sid, s in listed.items():
        path = DATA / "sources" / f"{sid}.json"
        if not path.exists():
            problems.append(f"source {sid}: no data/sources/{sid}.json (/source.html?id={sid} would fail)")
            continue
        page = json.loads(path.read_text(encoding="utf-8"))
        if page["id"] != sid or page["group"] != s[2] or s[2] not in groups:
            problems.append(f"source {sid}: id or group differs from the index")
        mine = {r.get("item", r.get("name")) for r in page["rows"]}
        by_source[sid] = {i for i in mine if isinstance(i, int)}   # Song Skills are no items
        if len(mine) != s[4]:
            problems.append(f"source {sid}: index says {s[4]} items, the page has {len(mine)}")
        if sid == "diva-shop" and any("item" in r for r in page["rows"]):
            problems.append("source diva-shop: it sells Song Skills, no items (hvmhfz_re docs/item-sources.md 26.4)")
        for r in page["rows"]:
            for i in ([r["item"]] if "item" in r else []) + [m[0] for m in r.get("mats", [])]:
                if i not in items:
                    problems.append(f"source {sid}: item {i} is not in data/items/index.json")
    monsters = json.loads((DATA / "monsters" / "index.json").read_text(encoding="utf-8"))
    monsters = monsters["monsters"] if isinstance(monsters, dict) else monsters
    monster_ids = {i for m in monsters for i in m.get("ids") or []}
    quests = {q[0] for q in json.loads((DATA / "search" / "quests.json").read_text(encoding="utf-8"))["quests"]}
    custom = {int(q) for q in index.get("custom") or {}}
    where_of, no_page, no_monster_page = {}, set(), set()
    for path in (DATA / "items").glob("*.json"):
        if path.name == "index.json":
            continue
        d = json.loads(path.read_text(encoding="utf-8"))
        has = any(k in d for k in ("where", "gather", "fish", "supply", "offered", "custom", "unlisted"))
        if has and d["id"] not in items:
            problems.append(f"item {d['id']}: has a file but no index row")
            continue
        if has and items[d["id"]][4] != count_sources(d):
            problems.append(f"item {d['id']}: its index count is {items[d['id']][4]}, its file gives {count_sources(d)} "
                            "(dev/item_sources.py)")
        for sid, r in d.get("where") or []:
            if sid == "monster":
                if r.get("monster") not in monster_ids:
                    no_monster_page.add(r.get("name"))
                continue
            if sid not in listed:
                problems.append(f"item {d['id']}: source {sid} is not in data/sources/index.json")
            where_of.setdefault(sid, set()).add(d["id"])
            for m in r.get("mats", []):
                if m[0] not in items:
                    problems.append(f"item {d['id']}: material {m[0]} is not in data/items/index.json")
            for b in r.get("badges", []):
                # [code, name, tier]: the code is the achievement board's #<code>
                if not (len(b) == 3 and re.fullmatch(r"[a-z0-9-]+", str(b[0])) and b[1]):
                    problems.append(f"item {d['id']}: source {sid}: badge {b} is not [code, name, tier]")
            if sid == "bounty-milestones" and not r.get("when"):
                problems.append(f"item {d['id']}: a bounty milestone row says nothing of what earns it")
        if d.get("offered"):
            where_of.setdefault("quest-rewards", set()).add(d["id"])
        for key, sid in (("gather", "gathering"), ("fish", "fishing"), ("supply", "quest-supply-box")):
            if d.get(key):
                where_of.setdefault(sid, set()).add(d["id"])
        shown = {r[0] for r in d.get("custom") or []}
        mine = {q for k in ("gather", "fish", "supply", "offered") for q in (d.get(k) or []) if q >= CUSTOM_QUEST_BASE}
        if (mine | shown) - custom or shown != {q for q in d.get("offered") or [] if q >= CUSTOM_QUEST_BASE}:
            problems.append(f"item {d['id']}: counts a custom quest without a title or reward rows: "
                            f"{sorted(((mine | shown) - custom) or (mine ^ shown))}")
        no_page |= {q for k in ("gather", "fish", "supply", "offered") for q in (d.get(k) or []) if q not in quests | custom}
    for sid, mine in by_source.items():
        if mine != where_of.get(sid, set()):
            problems.append(f"source {sid}: {len(mine ^ where_of.get(sid, set()))} items not linked both ways")
    if no_page:
        notes.append(f"{len(no_page)} quests without a quest page, shown as text: {sorted(no_page)[:10]}")
    if no_monster_page:
        notes.append(f"{len(no_monster_page)} monsters without a page, shown as text: {sorted(no_monster_page)[:8]}")
    n_items = sum(1 for p in (DATA / 'items').glob('*.json') if p.name != 'index.json')
    notes.append(f"{len(listed)} sources, {sum(len(v) for v in by_source.values())} source-item pairs, {n_items} item files")
    return problems, notes


def test_v132(mod):
    detail = {
        "sources": {"road-shop-2": {"name": "Road", "group": "shop", "cur": "RdP", "about": ""},
                    "road-shop-8": {"name": "Road 8", "group": "shop", "cur": "RdP", "about": ""},
                    "sky-treasure-2": {"name": "Sky Corridor treasure: 2nd District", "group": "sky", "cur": "",
                                       "about": "old"}},
        "rows": [{"item": 5, "src": "road-shop-2", "qty": 10, "price": 300},
                 {"item": 5, "src": "road-shop-2", "qty": 1, "price": 30},
                 {"item": 5, "src": "sky-treasure-2", "qty": 1, "chance": 18.0, "when": "main table 4005"},
                 {"item": 5, "src": "sky-treasure-2", "qty": 2, "chance": 35.0, "when": "main table gift 6012"},
                 {"item": 6, "src": "road-shop-8", "qty": 1, "price": 1000}],
        "quests": {"5": {"reward": [50947, 70]}, "8": {"reward": [55607]}},
    }
    v132 = {"shopHidden": [{"id": 909001, "src": "road-shop-2", "item": 5, "qty": 10, "price": 300}],
            "shopPrices": [{"id": 711, "src": "road-shop-8", "item": 6, "qty": 1, "price": 1000, "newPrice": 25000}],
            "draws": {"rows": [19.97, 18.54, 12.59, 14.59, 16.59], "kill": 19.25, "noKill": 14.59, "extraKill": 7.69},
            "sky": {"2": {"4005": [[5, 56, 1800], [7, 1, 8200]]}, "3": {"4005": [[5, 96, 10000]]}},
            "carveRewards": {"55607": [[8, 99], [9, 10]], "55807": [[8, 40]]},
            "gemlessQuests": [50947], "gems": [5]}
    out = mod.apply_v132(detail, v132)
    problems = []

    def want(ok, what):
        if not ok:
            problems.append("make-source-data apply_v132: " + what)
    rows = [(r["item"], r["src"], r.get("qty"), r.get("price"), r.get("chance"), r.get("when")) for r in out["rows"]]
    want((5, "road-shop-2", 10, 300, None, None) not in rows, "the hidden Road row is still there")
    want((5, "road-shop-2", 1, 30, None, None) in rows, "a row of another quantity went too")
    want((6, "road-shop-8", 1, 25000, None, None) in rows, "the Road price is not 25,000: %s" % rows)
    want((5, "sky-treasure-2", 56, None, 18.0, "main table 4005") in rows and
         (5, "sky-treasure-2", 1, None, 18.0, "main table 4005") not in rows, "District 2's 4005 rows not Erupe's")
    want((5, "sky-treasure-2", 2, None, 35.0, "main table gift 6012") in rows, "the gift table row went")
    want((7, "sky-treasure-2", 1, None, 82.0, "main table 4005") in rows, "a new row of District 2 missing")
    want((5, "sky-treasure-3", 96, None, 100.0, "main table 4005") in rows, "District 3's row missing")
    want(out["sources"].get("sky-treasure-3", {}).get("name") == "Sky Corridor treasure: 3rd District", "District 3's source")
    want("about 19 times" in out["sources"]["sky-treasure-2"]["about"] and
         "13-17 without" in out["sources"]["sky-treasure-2"]["about"], out["sources"]["sky-treasure-2"]["about"])
    want(out["quests"].get("5", {}).get("reward") == [70], "the event quest still rewards the gem: %s" % out["quests"]["5"])
    want(out["quests"].get("9", {}).get("reward") == [55607], "the carve quest's new item: %s" % out["quests"].get("9"))
    want("55807" not in str(out["quests"]["8"]), "a quest no list offers was added")
    want(detail["quests"]["5"]["reward"] == [50947, 70] and len(detail["rows"]) == 5, "the input was changed")
    # the real file is applied to the data
    real = json.loads((ROOT / "dev" / "weapon-progression-v132.json").read_text(encoding="utf-8"))
    for r in real["shopHidden"]:
        path = DATA / "items" / ("%d.json" % r["item"])
        where = json.loads(path.read_text(encoding="utf-8")).get("where") or [] if path.exists() else []
        if any(s == r["src"] and x.get("qty", 1) == r["qty"] for s, x in where):
            problems.append("data/items/%d.json still has shop row %d (%s): run dev/make-source-data.py"
                            % (r["item"], r["id"], r["src"]))
    for r in real["shopPrices"]:
        where = json.loads((DATA / "items" / ("%d.json" % r["item"])).read_text(encoding="utf-8")).get("where") or []
        if not any(s == r["src"] and x.get("price") == r["newPrice"] for s, x in where):
            problems.append("data/items/%d.json: %s does not sell it for %d" % (r["item"], r["src"], r["newPrice"]))
    return problems


def test_custom_quests(mod):
    """Custom quests with their details get rows, a title and a place; those without (hvmhfz_re before part 452) are
    left out, so nothing counts a quest no page can show."""
    problems = []

    def want(got, expected, what):
        if got != expected:
            problems.append("make-source-data custom quests: %s: %s" % (what, got))

    old = {"sources": {}, "rows": [], "custom_quests": [65016, 65012],
           "quests": {"1": {"reward": [70, 65016], "gather": [65012], "unlisted_reward": 2},
                      "2": {"reward": [65016]}, "3": {"supply": [71]}}}
    names = {1: "One", 2: "Two", 3: "Three"}
    out = mod.without_unknown_custom_quests(old)
    want(out["quests"], {"1": {"reward": [70], "unlisted_reward": 2}, "3": {"supply": [71]}}, "no details: left out")
    want(old["quests"]["2"], {"reward": [65016]}, "the input is not changed")
    index, _pages, per_item = mod.build(out, names, {})
    want(("custom" in index, 2 in per_item, "custom" in per_item[1]), (False, False, False), "no details: no trace")
    plain = {"sources": {}, "rows": [], "quests": {"2": {"reward": [70]}}}
    want(mod.without_unknown_custom_quests(plain), plain, "a detail without the list")

    title = "<img src=x onerror=alert(1)>"
    group = {"g": 0x8001, "when": "main target"}
    new = dict(old, custom_quest_info={"65016": {"title": title, "rank": "G", "types": [28, 999], "rewards": [
        dict(group, items=[[1, 20, 100.0]]), dict(group, items=[[1, 20, 100.0]]), dict(group, items=[[2, 5, 100.0]]),
        {"g": 0x8002, "when": "sub-target A", "items": [[1, 1, 30.0], [1, 3, 20.0], [9, 1, 50.0]]}]}})
    out = mod.without_unknown_custom_quests(new)
    want(out["quests"]["1"], {"reward": [70, 65016], "unlisted_reward": 2}, "only the quest without details is left out")
    places = {28: "G Rank Quest Counter > Event Quests"}
    index, pages, per_item = mod.build(out, names, places)
    want(index["custom"], {"65016": [title, "G", places[28]]}, "title, rank and place")
    want(mod.custom_quest_index(new, {}), {"65016": [title, "G", ""]}, "an unknown place is left out")
    want(per_item[1]["custom"], [[65016, "main target", 20, 100.0], [65016, "sub-target A", "1-3", 50.0]], "item 1's rows")
    want(per_item[2], {"offered": [65016], "custom": [[65016, "main target", 5, 100.0]]}, "item 2 has only this quest")
    want([r["quests"] for r in pages["quest-rewards"]["rows"]], [2, 1], "the Quest rewards page counts it")
    want(mod.count_sources(dict(per_item[2], rewards=[])), 1, "the index count")
    got = mod.quest_places(json.loads(mod.WHERE_INPUTS.read_text(encoding="utf-8")))
    want([got.get(t) for t in (18, 28, 43, 24)],
         ["General Quest Counter > Event Quests", "G Rank Quest Counter > Event Quests",
          "G Rank Quest Counter > Zenith Quests > Zenith Monster Quests", None], "places of the counter lists")
    return problems


def check_combining():
    """The combining page has the recipes of three items with all three (hvmhfz_re part 525: it once named two wrong
    ones for 45 of them), and no recipe makes more than 5 at once at the least."""
    rows = json.loads((DATA / "sources" / "combining.json").read_text(encoding="utf-8"))["rows"]
    have = {(r["item"], tuple(sorted(m[0] for m in r["mats"]))) for r in rows}
    problems = ["combining: no recipe %s = item %d" % (mats, item) for item, mats in (
        (27, (7, 8, 330)), (20, (29, 201, 207)), (13, (47, 180, 260))) if (item, mats) not in have]
    if sum(len(mats) == 3 for _item, mats in have) < 40:
        problems.append("combining: fewer than 40 recipes of three items")
    return problems + ["combining: item %d x%d" % (r["item"], r["qty"]) for r in rows if r["qty"] > 5]


def main():
    mod = load_module()
    problems = test_build(mod) + test_v132(mod) + test_custom_quests(mod)
    more, notes = check_data()
    problems += more + check_combining()
    for n in notes:
        print(n)
    for p in problems[:50]:
        print("FAIL", p)
    if problems:
        print(f"{len(problems)} problem(s)")
        return 1
    print("sources OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
