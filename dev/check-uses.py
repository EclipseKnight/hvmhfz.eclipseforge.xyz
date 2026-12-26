#!/usr/bin/env python3
"""Checks what items are used for (dev/make-use-data.py) and tests that script.

  python3 dev/check-uses.py     "uses OK"

1. Tests make-use-data.py on a small made-up hvmhfz_re file: an item in a weapon upgrade, an armour transmog, a
   decoration and the gem mixer gets one row per use under the right group, with the other inputs ("with");
   a quest's deliver objective is a Quests row; the equipment entries keep every way to make a piece, the
   names file its first parent; the files are written and a second run removes what is gone.
2. Checks the data: data/uses/index.json lists every data/uses/<id>.json with its row count; every item a row
   names (made, with, gem mixer results) is in data/items/index.json; every piece a row names is in its slot's
   names.json, and has its entry in the chunk file; every material of the chunk files is in the item index and
   in the chunk's "items"; every "from" and every parent is a named piece; every quest row's quest has a page;
   with item info (data/uses/info, data/uses/status.json): every info entry is an item in its own chunk, every
   every page a use links to is there; the Events page, the Currencies page and the exchanges never contradict an item's
   page (check_one_truth); "use"/"trade" row has a known kind, the status lists name items, "no_use" is exactly the items with no uses
   file and no entry quest, "unreleased" items have no use, no source and an unused-slot status.
3. Tests the item info part of make-use-data.py: the item's own uses become "use"/"trade" rows, the facts go
   to their 512-id chunk without "uses", the status lists.
"""
import importlib.util
import json
import pathlib
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
fails = []


def check(ok, msg):
    if not ok:
        fails.append(msg)


def load_module():
    spec = importlib.util.spec_from_file_location("make_use_data", ROOT / "dev" / "make-use-data.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_script(m):
    uses = {"equipment": {"melee": {"1": ["Bone Blade", 1], "2": ["Bone Blade+", 2]}, "head": {"7": ["Rath Helm", 3]}},
            "recipes": [
                {"sys": "smithy", "t": ["melee", 1], "mats": [[10, 2]], "note": "list 0x38"},
                {"sys": "smithy", "t": ["melee", 2], "from": 1, "mats": [[10, 3], [11, 1]], "zenny": 900},
                {"sys": "transmog", "t": ["head", 7], "mats": [[10, 8]], "note": "list 0xab8"},
                {"sys": "deco", "t": ["item", 20], "mats": [[10, 1], [12, 3]], "note": "list 0x44"},
                {"sys": "gem-mixer", "t": ["item", 30], "any": [10, 31], "mats": [], "min": 10, "chance": 2.5},
                {"sys": "gem-mixer", "t": ["item", 31], "any": [10, 31], "mats": [], "min": 10, "chance": 1.5},
                {"sys": "tower-up", "t": ["melee", 2], "stat": "Attack", "levels": 100, "mats": [[10, 500]]}]}
    objectives = {"quests": {"5": {"o": [[2, 10, 4], [0, 0, 0], [4098, 12, 1]]}, "6": {"o": [[2, 10, 1]]}}}
    per = m.item_uses(uses, m.deliveries(objectives, {5: "Deliver it"}))
    rows = per[10]["rows"]
    check(["melee", 1, 2, "c"] in rows and ["melee", 2, 3, "u"] in rows and ["head", 7, 8, "t"] in rows,
          "test: weapon and transmog rows of item 10: %r" % rows)
    deco = [r for r in rows if isinstance(r, dict) and r.get("s") == "deco"]
    check(deco == [{"g": "deco", "s": "deco", "item": 20, "qty": 1, "with": [[12, 3]], "note": "list 0x44"}],
          "test: decoration row: %r" % deco)
    mix = [r for r in rows if isinstance(r, dict) and r.get("s") == "gem-mixer"]
    check(len(mix) == 1 and mix[0]["made"] == [[30, 2.5], [31, 1.5]], "test: one gem mixer row: %r" % mix)
    tower = [r for r in rows if isinstance(r, dict) and r.get("s") == "tower-up"]
    check(tower == [{"g": "tower", "s": "tower-up", "eq": ["melee", 2], "stat": "Attack", "levels": 100, "qty": 500}],
          "test: tower upgrade row: %r" % tower)
    quest = [r for r in rows if isinstance(r, dict) and r.get("g") == "quest"]
    check(quest == [{"g": "quest", "quest": 5, "name": "Deliver it", "qty": 4, "obj": "main"}],
          "test: deliver row, quests without a page left out: %r" % quest)
    check(per[12]["rows"][-1]["obj"] == "sub B", "test: Deliver Flag on sub B")
    names, pieces = m.equipment(uses)
    check(names["melee"] == [0, ["Bone Blade", 1, 0], ["Bone Blade+", 2, 1]], "test: names: %r" % names["melee"])
    check(pieces["melee"][2]["make"] == [["u", 1, [[10, 3], [11, 1]], 900, ""]] and
          pieces["melee"][2]["tower"] == [["Attack", 100, [[10, 500]]]], "test: entry: %r" % pieces["melee"][2])
    index = {10: [10, "Ten", "item-1-0"], 11: [11, "Eleven", ""]}
    with tempfile.TemporaryDirectory() as d:
        out = pathlib.Path(d)
        m.write(per, names, pieces, index, out)
        check((out / "uses" / "10.json").exists() and (out / "equipment" / "melee" / "0.json").exists(),
              "test: files written")
        chunk = json.loads((out / "equipment" / "melee" / "0.json").read_text())
        check(chunk["items"]["10"] == ["Ten", "item-1-0"] and chunk["items"]["11"] == ["Eleven", ""],
              "test: chunk item names: %r" % chunk["items"])
        m.write({12: per[12]}, names, pieces, index, out)
        check(not (out / "uses" / "10.json").exists(), "test: a second run removes the old files")


def test_info(m):
    uses = {"equipment": {}, "recipes": [{"sys": "deco", "t": ["item", 20], "mats": [[10, 1]], "note": "list 0x44"}]}
    info = {"10": {"desc": "Ten.", "from": "game", "kind": "material", "r": 1, "sell": 5, "flags": 1,
                   "uses": [{"s": "pouch"}, {"s": "fp-trade", "qty": 1, "fp": 3}]},
            "11": {"kind": "material", "r": 1, "sell": 7},
            "12": {"kind": "placeholder", "r": 1, "status": "placeholder"},
            "35": {"desc": "A charm.", "kind": "consumable", "r": 5, "uses": [{"s": "carry"}],
                   "fx": ["True attack +6 while it is in your item pouch."]},
            "600": {"desc": "Six hundred.", "kind": "coin", "r": 2}}
    per = m.item_uses(uses, {}, info)
    check(per[10]["rows"][1:] == [{"g": "use", "s": "pouch"}, {"g": "trade", "s": "fp-trade", "qty": 1, "fp": 3}],
          "test info: own uses as rows: %r" % per[10]["rows"])
    check(per[35]["rows"] == [{"g": "use", "s": "carry"}], "test info: a charm's carry row: %r" % per.get(35))
    index = {i: [i, "Item %d" % i, ""] for i in (0, 10, 11, 12, 20, 35, 600)}
    details = {11: {"where": [["shop", 1]]}, 20: {"quests": [{"id": 5}]}}
    st = m.item_status(index, per, details, info)
    check(st["no_use"] == [11, 12, 600] and st["no_source"] == [10, 12, 20, 35, 600] and st["unreleased"] == [12],
          "test info: status %r" % st)
    chunks = m.info_chunks(info, index)
    check(sorted(chunks) == [0, 1] and chunks[0]["items"]["10"] == {"desc": "Ten.", "from": "game", "kind": "material",
                                                                     "r": 1, "sell": 5}
          and "600" in chunks[1]["items"], "test info: chunks %r" % chunks)
    check(chunks[0]["items"]["35"].get("fx") == ["True attack +6 while it is in your item pouch."],
          "test info: the effect lines go to the chunk: %r" % chunks[0]["items"]["35"])


def test_sentences(m):
    info = {"10": {"kind": "ticket", "r": 1, "uses": [{"s": "guku-pot", "qty": 5}, {"s": "sigil-make", "n": 1},
                                                      {"s": "known", "name": "Smithy", "text": "Do it", "page": "/x.html"}]},
            "11": {"kind": "material", "r": 1, "sell": 1500}, "12": {"kind": "material", "r": 1, "why": ["keep", "A keepsake."]},
            "13": {"kind": "material", "r": 1, "sell": 5, "why": ["unused", "Nothing takes it."]},
            "14": {"kind": "material", "r": 1, "sell": 5}}
    page = {"name": "Medal Exchange", "rows": [{"item": 20, "mats": [[15, 8]]}, {"item": 21, "mats": [[15, 9]]},
                                               {"item": 20, "mats": [[16, 1]]}]}
    money = m.money_rows({"guild-medal-exchange": page})
    check(sorted(money) == [15] and money[15][0]["text"] == "Money there: it buys 2 different items", "test: money rows: %r" % money)
    levels = m.level_uses([([-1, 0, 0], {1: 2, 2: 3})], {"0": [[[10, 1]], [[17, 2]]]})
    check(levels == {10: {"s": "armour-level", "n": 2}, 17: {"s": "armour-level", "n": 1}}, "test: armour levels: %r" % levels)
    per = m.add_sentences({10: {"rows": [["melee", 1, 1, "c"]]}}, info, {}, money, levels, needed={14})
    check([r["s"] if isinstance(r, dict) else "gear" for r in per[10]["rows"]] ==
          ["known", "armour-level", "sigil-make", "guku-pot", "gear"], "test: best use first: %r" % per[10]["rows"])
    check(per[10]["rows"][2]["text"] == "Goes into 1 sigil recipe", "test: one, not one items")
    check(per[11]["rows"] == [{"g": "sell", "s": "sell", "name": "Sell it", "text": "1,500z each. No recipe, shop or quest takes it."}],
          "test: only good to sell: %r" % per[11])
    check(per[13]["rows"][0]["text"] == "5z each. Nothing takes it.", "test: sold, with its reason: %r" % per[13])
    check(12 not in per and 14 not in per, "test: a keepsake has no use, and a quest's own item is not called junk")


def check_one_truth(index):
    """The pages must not contradict each other: a use on the Events page or the Currencies page, or an exchange that takes
    the item, needs a use on the item's own page."""
    load = lambda p: json.loads((DATA / p).read_text(encoding="utf-8"))
    status = load("uses/status.json")
    none = set(status["no_use"])
    js = (ROOT / "js" / "event-rewards.js").read_text(encoding="utf-8")
    events = [json.loads(line.strip().rstrip(",")) for line in js.splitlines() if line.startswith('   {"id": ')]
    check(len(events) > 100, "one truth: read only %d rows of js/event-rewards.js" % len(events))
    for r in events:
        check(not r["use"] or r["id"] not in none, "one truth: the Events page gives %s (%d) a use, its page none" % (r["name"], r["id"]))
    for c in load("currencies.json")["currencies"]:
        for i in c.get("items") or []:
            check(i not in none, "one truth: the Currencies page spends item %d (%s), its page has no use" % (i, c["name"]))
    exchanges = load_module().MONEY_SOURCES
    taken = 0
    for p in sorted((DATA / "sources").glob("*.json")):
        if p.stem == "index":
            continue
        page = json.loads(p.read_text(encoding="utf-8"))
        want = {}
        for r in page["rows"]:
            for i, _q in r.get("mats", []):
                want.setdefault(i, set()).add(r.get("item"))
        for i, got in want.items():
            check(str(i) in index, "one truth: %s takes item %d, its page has no use" % (p.stem, i))
            if p.stem in exchanges and str(i) in index:
                taken += 1
                rows = [r for r in load("uses/%d.json" % i)["rows"] if isinstance(r, dict)]
                check(any(r.get("src") == p.stem or r.get("s") == exchanges[p.stem] for r in rows),
                      "one truth: %s takes item %d, its page does not name it" % (p.stem, i))
    check(taken > 5, "one truth: only %d items are money at an exchange" % taken)
    for i in status["why"]:
        check(i in none, "one truth: item %d has a use and a reason for none" % i)
    return len(events), taken


OWN_KINDS = ("known", "money", "armour-level", "sigil-make", "dish", "info-book", "partnya-gear", "guku-design", "cuff-on",
             "g-level", "guku-pot")
USE_KINDS = {"use": {"pouch", "carry", "ammo", "coating", "crystal", "cooking", "deco", "gem", "jewel", "sigil"} | set(OWN_KINDS),
             "sell": {"sell"},
             "trade": {"fp-trade", "gcp-sell", "gacha"}}


def check_info(items, index):
    info_dir, st_path = DATA / "uses" / "info", DATA / "uses" / "status.json"
    if not info_dir.exists() and not st_path.exists():
        return 0
    known = 0
    for p in info_dir.glob("*.json"):
        for sid, e in json.loads(p.read_text())["items"].items():
            check(int(sid) in items and int(sid) // 512 == int(p.stem), "uses/info/%s.json: %s misplaced" % (p.stem, sid))
            fx = e.get("fx", [])
            check(isinstance(fx, list) and all(isinstance(l, str) and l.endswith(".") for l in fx),
                  "uses/info/%s.json: %s has bad effect lines %r" % (p.stem, sid, fx))
            known += 1
    st = json.loads(st_path.read_text())
    for k in ("no_use", "no_source", "unreleased"):
        check(all(i in items for i in st[k]), "status %s names an unknown item" % k)
    needs = set()
    for p in (DATA / "items").glob("*.json"):
        if p.stem.isdigit() and json.loads(p.read_text()).get("quests"):
            needs.add(int(p.stem))
    want = sorted(i for i in items if i and str(i) not in index and i not in needs)
    check(st["no_use"] == want, "status no_use: %d listed, %d items have no use" % (len(st["no_use"]), len(want)))
    check(set(st["unreleased"]) <= set(st["no_use"]) & set(st["no_source"]), "status: unreleased items with a use or source")
    return known


def check_data():
    items = {r[0] for r in json.loads((DATA / "items" / "index.json").read_text())["items"]}
    quests = {q[0] for q in json.loads((DATA / "search" / "quests.json").read_text())["quests"]}
    index = json.loads((DATA / "uses" / "index.json").read_text())["items"]
    files = {p.stem for p in (DATA / "uses").glob("*.json")} - {"index", "status"}
    check(files == set(index), "uses index and files differ: %d listed, %d files" % (len(index), len(files)))
    names, chunks = {}, {}
    for slot_dir in (DATA / "equipment").iterdir():
        names[slot_dir.name] = json.loads((slot_dir / "names.json").read_text())["names"]
        for p in slot_dir.glob("*.json"):
            if p.stem != "names":
                chunks[(slot_dir.name, int(p.stem))] = json.loads(p.read_text())

    def named(slot, i):
        return slot in names and 0 < i < len(names[slot]) and bool(names[slot][i])

    rows, pages = 0, set()
    for stem in sorted(files, key=int):
        d = json.loads((DATA / "uses" / (stem + ".json")).read_text())
        check(d["id"] == int(stem) and int(stem) in items, "uses/%s.json: id not an item" % stem)
        check(index[stem][0] == len(d["rows"]), "uses/%s.json: index count %d, rows %d" % (stem, index[stem][0], len(d["rows"])))
        rows += len(d["rows"])
        for r in d["rows"]:
            if isinstance(r, list):
                check(named(r[0], r[1]), "uses/%s.json: piece %s %s has no name" % (stem, r[0], r[1]))
                check(str(r[1]) in chunks.get((r[0], r[1] // 1024), {}).get("eq", {}),
                      "uses/%s.json: piece %s %s has no materials entry" % (stem, r[0], r[1]))
                continue
            if r.get("eq"):
                check(named(*r["eq"]), "uses/%s.json: tower weapon %r has no name" % (stem, r["eq"]))
            if r.get("g") == "quest":
                check(r["quest"] in quests, "uses/%s.json: quest %s has no page" % (stem, r["quest"]))
            if r.get("g") in USE_KINDS:
                check(r.get("s") in USE_KINDS[r["g"]], "uses/%s.json: unknown %s kind %r" % (stem, r["g"], r.get("s")))
            if r.get("s") in OWN_KINDS or r.get("g") == "sell":
                check(r.get("name") and r.get("text"), "uses/%s.json: a use without its sentence: %r" % (stem, r))
                if r.get("page"):
                    pages.add(r["page"])
            for i in [r.get("item")] + [w[0] for w in r.get("with", [])] + [x[0] for x in r.get("made", [])]:
                check(i is None or i in items, "uses/%s.json: item %s is not in the item index" % (stem, i))
    for (slot, c), body in chunks.items():
        for sid, e in body["eq"].items():
            check(named(slot, int(sid)) and int(sid) // 1024 == c, "%s/%d.json: piece %s misplaced or unnamed" % (slot, c, sid))
            for mk in e["make"]:
                check(not mk[1] or named(slot, mk[1]), "%s/%d.json: %s from %s unnamed" % (slot, c, sid, mk[1]))
            for i, _q in [x for mk in e["make"] for x in mk[2]] + [x for t in e.get("tower", []) for x in t[2]]:
                check(i in items and str(i) in body["items"], "%s/%d.json: material %s unknown" % (slot, c, i))
    for slot, ns in names.items():
        for i, n in enumerate(ns):
            check(not n or not n[2] or named(slot, n[2]), "%s names: %d's parent %s unnamed" % (slot, i, n and n[2]))
    for page in sorted(pages):   # the guide or shop a use links to, with its #part
        path, _, part = page.partition("#")
        path, _, query = path.partition("?id=")
        file = ROOT / path.lstrip("/")
        check(file.exists() and (not part or 'id="%s"' % part in file.read_text(encoding="utf-8"))
              and (not query or (DATA / "sources" / (query + ".json")).exists()), "a use links to %s, which is not there" % page)
    return len(index), rows, check_info(items, index), check_one_truth(index)


def main():
    m = load_module()
    test_script(m)
    test_info(m)
    test_sentences(m)
    n, rows, described, (events, taken) = check_data()
    for f in fails[:40]:
        print("FAIL " + f)
    if fails:
        print("%d problems" % len(fails))
        return 1
    print("uses OK (%d items, %d rows, %d items with facts; one truth: %d event rewards, %d items an exchange takes)"
          % (n, rows, described, events, taken))
    return 0


if __name__ == "__main__":
    sys.exit(main())
