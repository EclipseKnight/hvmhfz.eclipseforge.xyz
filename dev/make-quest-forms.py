#!/usr/bin/env python3
"""Writes data/quest-forms.json: which monsters Capcom's quest files give the G form (monster variant 10) and the
Musou form (11), read from the quest files themselves. The quest builder offers "G form" for exactly the monsters
listed under gForm (js/quest-editor.js G_FORM_MONSTERS), and the API takes variant 10 for those only
(QuestCodec.G_FORM_MONSTERS); `check` keeps both in step with this file.

Why: Gore Magala and Shagaru Magala built in the quest builder never change form (bug report 6, 18 Nov). Every
stock G rank quest with them sets variant 10 in their slot; the builder only wrote 0 or 16 (Zenith).

Fields read (hvmhfz_re docs/quest-files.md; the API's QuestCodec.MONSTER_VARIANT_OFFSETS):
  header+0x5c                      quest class (7 = G rank)
  header+0x48                      monster level (Musou quests: 54/55, Musou Zerureusu 61/62)
  header+0x18                      large-monster areas, 16-byte records; the first record's +0x08 is the slot list
  body+0x91, +0x92, +0xb6..+0xb8   monster variant of slots 1 to 5 (the first area's distinct monsters, first
                                   appearance first)

Rule: a monster is in gForm when a stock quest file of class 7 has it in a slot whose variant is 10. Stock = the
live bin/quests d0 files with a quest id below 65000 (65000 and up is the Custom quests tab, the API's
ContentTables.CUSTOM_QUESTS_FROM). The six files of a quest (d0-d2, n0-n2) agree on these bytes in every quest
(checked 2026-11-29), so d0 is enough. Musou (11) is recorded, not offered: every stock use pairs it with a Musou
monster level (54/55, or 61/62), which the builder has no rule for.

Run (read only on the server; the folder is only read; the files there are already decompressed):
  ssh hunsterverse 'python3 - extract ~/frontier/frontier_live/Erupe/bin/quests' < dev/make-quest-forms.py > forms.jsonl
  python3 dev/make-quest-forms.py build forms.jsonl   (writes data/quest-forms.json, prints the two constants)
  python3 dev/make-quest-forms.py check [QuestCodec.java]   (js/quest-editor.js and the API list match the file)
"""
import json
import os
import pathlib
import re
import struct
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FORMS = ROOT / "data" / "quest-forms.json"
EDITOR = ROOT / "js" / "quest-editor.js"
CODEC = pathlib.Path("/root/mhfz/hvmhfz_rest_api/src/main/java/xyz/eclipseforge/hvmhfz/hvmhfz_rest_api/quest/"
                     "QuestCodec.java")
CUSTOM_QUESTS_FROM = 65000
G_RANK_CLASS = 7
VARIANT_G = 10
VARIANT_MUSOU = 11


def read_file(b):
    """Class, level, the five variant bytes and the slot monsters of one decompressed quest file."""
    u32 = lambda o: struct.unpack_from("<I", b, o)[0]
    body = u32(0)
    first = []
    p = u32(0x18)
    if p and u32(p) != 0:
        q = u32(p + 8)
        while q and u32(q) != 0xFFFFFFFF and len(first) < 64:
            first.append(u32(q))
            q += 4
    slots = []
    for m in first:
        if m not in slots:
            slots.append(m)
    return {"cls": b[0x5c], "mlvl": b[0x48],
            "var": [b[body + 0x91], b[body + 0x92], b[body + 0xb6], b[body + 0xb7], b[body + 0xb8]],
            "slots": slots}


def extract(path):
    """One JSON line per d0 file of a folder: [name, facts] or [name, "ERR", why]."""
    for name in sorted(n for n in os.listdir(path) if n.endswith("d0.bin")):
        try:
            with open(os.path.join(path, name), "rb") as f:
                print(json.dumps([name, read_file(f.read())], separators=(",", ":")))
        except Exception as ex:  # one bad file must not stop the list
            print(json.dumps([name, "ERR", str(ex)]))


def build(snapshot):
    g, musou = {}, {}
    files = 0
    for line in open(snapshot, encoding="utf-8"):
        row = json.loads(line)
        m = re.match(r"(\d+)d0\.bin$", row[0])
        if not m or row[1] == "ERR":
            continue
        qid, f = int(m.group(1)), row[1]
        if qid >= CUSTOM_QUESTS_FROM:
            continue
        files += 1
        for i, v in enumerate(f["var"]):
            monster = f["slots"][i] if i < len(f["slots"]) else 0
            if not monster or f["cls"] != G_RANK_CLASS:
                continue
            if v == VARIANT_G:
                g.setdefault(monster, set()).add(qid)
            elif v == VARIANT_MUSOU:
                e = musou.setdefault(monster, {"quests": set(), "levels": set()})
                e["quests"].add(qid)
                e["levels"].add(f["mlvl"])
    out = {
        "about": "Monster forms in Capcom's quest files (dev/make-quest-forms.py). gForm: the monsters a G rank"
                 " (class 7) quest gives variant 10, with the quests that do; the quest builder offers \"G form\""
                 " for these only. musou: variant 11, with the monster levels it comes with; not offered.",
        "files": files,
        "gForm": {"variant": VARIANT_G, "questClass": G_RANK_CLASS,
                  "monsters": {str(k): sorted(v) for k, v in sorted(g.items())}},
        "musou": {"variant": VARIANT_MUSOU, "questClass": G_RANK_CLASS, "offered": False,
                  "monsters": {str(k): {"quests": sorted(v["quests"]), "levels": sorted(v["levels"])}
                               for k, v in sorted(musou.items())}},
    }
    FORMS.write_text(json.dumps(out, separators=(",", ":")) + "\n", encoding="utf-8")
    ids = [int(k) for k in out["gForm"]["monsters"]]
    print("wrote %s: %d stock d0 files, %d G form monsters, %d Musou" % (FORMS.relative_to(ROOT), files, len(ids),
                                                                          len(musou)))
    print("js:   var G_FORM_MONSTERS = [%s];" % ", ".join(map(str, ids)))
    print("java: G_FORM_MONSTERS = Set.of(%s);" % ", ".join(map(str, ids)))


def listed(text, pattern):
    m = re.search(pattern, text, re.S)
    return None if not m else sorted(int(x) for x in re.findall(r"\d+", m.group(1)))


def check(codec):
    want = sorted(int(k) for k in json.loads(FORMS.read_text(encoding="utf-8"))["gForm"]["monsters"])
    bad = 0
    js = listed(EDITOR.read_text(encoding="utf-8"), r"var G_FORM_MONSTERS = \[([^\]]*)\]")
    if js != want:
        print("js/quest-editor.js G_FORM_MONSTERS differs from data/quest-forms.json")
        bad += 1
    if codec.exists():
        java = listed(codec.read_text(encoding="utf-8"), r"G_FORM_MONSTERS = Set\.of\(([^)]*)\)")
        if java != want:
            print("%s G_FORM_MONSTERS differs from data/quest-forms.json" % codec)
            bad += 1
    else:
        print("(no %s: API list not checked)" % codec)
    if not bad:
        print("quest forms OK: %d G form monsters" % len(want))
    return 1 if bad else 0


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "extract":
        extract(os.path.expanduser(sys.argv[2]))
    elif len(sys.argv) >= 3 and sys.argv[1] == "build":
        build(sys.argv[2])
    elif len(sys.argv) >= 2 and sys.argv[1] == "check":
        sys.exit(check(pathlib.Path(sys.argv[2]) if len(sys.argv) >= 3 else CODEC))
    else:
        print(__doc__)
        sys.exit(2)
