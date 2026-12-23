#!/usr/bin/env python3
"""Checks the item names: every item has one name on the whole site, and it is the client's.

  python3 dev/check-item-names.py [--dat mhfdat.bin]     "item names OK"

1. Tests the rules (dev/item_names.py) and how a renamed item keeps its former name for the search
   (keep_former in dev/make-item-data.py) and gets its new one (rename_items in dev/make-monster-data.py).
2. Checks the data: every file that carries an item's name beside its id has the name of data/item-ids.json (the item
   index and files, equipment materials, drop tables, quest rewards, Hunsterverse Z values, Tower weapons; the
   decoration lists may differ in punctuation); an item that lost its Japanese name still lists it as "also known as".
3. Checks data/item-ids.json against the current stable client patch: --dat, by default the decoded mhfdat.bin
   sources-auto keeps (skipped with a note where there is none). It fails after a client patch that renames an item:
   run the steps of README.md "Item names".
"""
import argparse
import importlib.util
import json
import pathlib
import re
import sys
import tempfile

import item_names as rules

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
DEFAULT_DAT = pathlib.Path("/var/lib/sources-auto/work/client/mhfdat.bin")
fails = []


def check(ok, what):
    if not ok:
        fails.append(what)


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def script(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / "dev" / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_rules():
    keep = {9: ("Graham's Book", "Graham's Secret Book", "test")}
    for client, current, want in (
            ("Play Prayer Stone", "祈奏石", "Play Prayer Stone"),              # Japanese here, English in the client
            ("Card Ore・Growth", "カルド鉱石・成", "Card Ore・Growth"),         # "・" is no Japanese name
            ("Odd Tale【River】", "怪異譚【川】", "Odd Tale【River】"),
            ("Sky Corridor Medal", "Tower Medal", "Sky Corridor Medal"),       # renamed by a patch
            ("SAF Hiden? Red", "Swaxe Hiden· Red", "SAF Hiden· Red"),
            ("SnS Hiden? Red", "SnS Hiden· Red", "SnS Hiden· Red"),           # punctuation only
            ("BP9 Tkt・1", "BP９ Tkt・１", "BP９ Tkt・１"),
            ("?cole D Tkt", "École D Tkt", "École D Tkt"),
            ("紅竜蒼竜の大魂魄", "Elzelion Great Soul", "Elzelion Great Soul"),
            ("(dummy)", "Dummy", "Dummy")):
        got = rules.choose(1, client, current, keep)[0]
        check(got == want, "rules: client %r over %r gives %r, not %r" % (client, current, got, want))
    check(rules.choose(9, "Graham's Secret Book", "Graham's Book", keep)[0] == "Graham's Book", "rules: a kept name")
    names = {1: "SAF・Basic", 2: "SnS True· Red", 9: "Graham's Book"}
    check([rules.site_name(names, i, n, keep) for i, n in
           ((1, "Swaxe・Basic"), (2, "SnS True? Red"), (9, "Graham's Secret Book"), (3, "New"))]
          == ["SAF・Basic", "SnS True? Red", "Graham's Secret Book", "New"], "rules: site_name")


def test_former_names():
    keep_former = script("make-item-data").keep_former
    rows = [[1, "祈奏石", "", "", 1], [2, "Potion", "", "Drink", 1], [3, "Tower Steak", "", "SC Steak", 1]]
    names, aka = {1: "Play Prayer Stone", 2: "Potion", 3: "SC Steak"}, {2: "Drink", 3: "SC Steak"}
    check(keep_former(rows, names, aka) == {1, 3} and aka == {1: "祈奏石", 2: "Drink", 3: "Tower Steak"},
          "former names: a renamed item keeps its old name, a server name stays: %r" % aka)
    again = [[1, "Play Prayer Stone", "", "祈奏石", 1, 1], [2, "Potion", "", "Drink", 1]]
    aka = {}  # a run with the server's names, which has none for item 1
    check(keep_former(again, names, aka) == {1} and aka == {1: "祈奏石"}, "former names: kept on the next run")
    aka = {1: "Prayer Stone A"}
    check(keep_former(again, names, aka) == set() and aka[1] == "Prayer Stone A", "former names: a server name wins")


def test_rename():
    with tempfile.TemporaryDirectory() as tmp:
        game, quest = pathlib.Path(tmp) / "game", pathlib.Path(tmp) / "quest"
        game.mkdir()
        quest.mkdir()
        (game / "index.json").write_text('{"1":["Rathian","rathian",true]}')
        (game / "1.json").write_text('{"drops":[{"sections":[{"items":[[0,"Nothing",5,1],[7,"Old",95,1]]}]}],"attacks":[1]}')
        (quest / "0.json").write_text('{"names":{"7":"Old","8":"Same"},"quests":{}}')
        changed = script("make-monster-data").rename_items({0: "None", 7: "New"}, game, quest)
        check(len(changed) == 2 and load(quest / "0.json")["names"] == {"7": "New", "8": "Same"}
              and load(game / "1.json") == {"drops": [{"sections": [{"items": [[0, "Nothing", 5, 1], [7, "New", 95, 1]]}]}],
                                            "attacks": [1]}, "names-only: the drop rows and reward names")


def check_data():
    names = {int(i): n.strip() for i, n in load(DATA / "item-ids.json").items()}
    index = load(DATA / "items" / "index.json")["items"]
    keep = rules.load_keep()
    japanese = {int(i): n[0] for i, n in load(ROOT / "dev" / "item-names-ja.json")["names"].items()}
    copies = 0

    def same(where, item, name, punctuation=False):
        nonlocal copies
        copies += 1
        ours = names.get(item)
        ok = ours == name or punctuation and ours and (item in keep or rules.same_words(ours, name))
        check(ok, "%s: item %s is %r, data/item-ids.json says %r" % (where, item, name, ours))

    for row in index:
        same("data/items/index.json", row[0], row[1])
        if len(row) > 5:
            check(row[3] and row[3] != row[1], "data/items/index.json: item %d has no former name" % row[0])
            if rules.is_japanese(row[3]):
                check(japanese.get(row[0], row[3]) == row[3], "item %d: former name %r, the client's Japanese one is %r"
                      % (row[0], row[3], japanese.get(row[0])))
    for path in (DATA / "items").glob("*.json"):
        if path.name != "index.json":
            item = load(path)
            same("data/items/" + path.name, item["id"], item["name"])
    for path in (DATA / "equipment").glob("*/*.json"):
        if path.name != "names.json":
            for item, row in load(path)["items"].items():
                same(str(path.relative_to(ROOT)), int(item), row[0])
    for path in (DATA / "monsters" / "game").glob("*.json"):
        if path.name != "index.json":
            for table in load(path).get("drops") or []:
                for section in table["sections"]:
                    for row in section["items"]:
                        if row[0]:
                            same("data/monsters/game/" + path.name, row[0], row[1])
    for path in (DATA / "quests" / "rewards").glob("*.json"):
        for item, name in load(path)["names"].items():
            same("data/quests/rewards/" + path.name, int(item), name)
    for item, name in load(DATA / "tower-weapons.json")["items"].items():
        same("data/tower-weapons.json", int(item), name)
    for sid, rows in load(DATA / "hv" / "sources.json").items():
        for row in rows if isinstance(rows, list) else []:
            link = re.fullmatch(r"/item\.html\?id=(\d+)", row.get("href", ""))
            if link:
                same("data/hv/sources.json " + sid, int(link.group(1)), row["what"])
    armour = load(DATA / "armor" / "index.json")
    for key in ("decorations", "sigils", "armourSigils"):
        for row in armour[key]:
            same("data/armor/index.json", row[0], row[1], True)
    for path in (DATA / "skills").glob("*.json"):
        for row in load(path)["sigils" if path.name == "index.json" else "decorations"]:
            same("data/skills/" + path.name, row[0], row[1], True)
    return copies


def check_client(dat):
    names = load(DATA / "item-ids.json")
    client, keep = rules.client_names(dat.read_bytes()), rules.load_keep()
    for item, (ours, theirs, _why) in keep.items():
        check((names[str(item)], client.get(item)) == (ours, theirs),
              "dev/item-names-keep.tsv: item %d is %r here and %r in the client, the line says %r and %r"
              % (item, names[str(item)], client.get(item), ours, theirs))
    for item, name in client.items():
        ours = names.get(str(item))
        if ours is not None:
            want, _why = rules.choose(item, name, ours, keep)
            check(want == ours, "item %d: %r here, %r in the client (README.md \"Item names\")" % (item, ours, want))


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--dat", type=pathlib.Path, default=DEFAULT_DAT)
    dat = parser.parse_args().dat
    test_rules()
    test_former_names()
    test_rename()
    copies = check_data()
    if dat.exists():
        check_client(dat)
    else:
        print("note: no %s, names not compared with the client" % dat)
    for line in fails[:40]:
        print("FAIL " + line)
    if fails:
        print("%d problems" % len(fails))
        return 1
    print("item names OK: %d names in %d places" % (len(load(DATA / "item-ids.json")), copies))
    return 0


if __name__ == "__main__":
    sys.exit(main())
