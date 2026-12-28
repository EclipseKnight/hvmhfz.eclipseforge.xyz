#!/usr/bin/env python3
"""Writes data/armor/level-ranks.json: the rank each armour level needs on Hunsterverse, for Find sets' "At your rank"
levels (js/armor-rank.js levelAt; docs/armor-set-builder.md "Armour levels at your rank").

Why: Find sets counted every piece at its highest level, so a Low search showed levels whose Armour Spheres only come
from HR5 quests (player report 26 Dec 2026). A level's rank = the highest rank among its materials (data/levels/, the
live patch's own lists); a material's rank = the lowest rank of any of its sources, by the rule the upgraded pieces
already use (dev/armor_upgrade_rank.py), with two differences that make it stricter:
  - gathering: an item's "gather" list (hvmhfz_re tools/items/quest_snapshot.py) names every quest whose FILE holds the
    item in a drop list. A Low Rank file also holds the High and G Rank lists of its map, which none of its gathering
    points use: by that list True Armor Sphere could be mined at HR1. dev/quest-gathering.tsv (extract, below) holds
    only what a point can really give (header +0x28 points -> the +0x38 list they name);
  - a High Rank quest counts from HR31 and an HR100+ quest from HR100, as G Rank ones count from GR 1. This moves only
    the promotion quests, which a hunter one band lower may take once (21974, 15013 at HR 30; 21976 at HR 99).

data/armor/level-ranks.json:
  patterns  [text]: per level-up (Lv1->2, 2->3, ...) one character: "1"-"7" the HR band it needs (index.json rank.bands),
            "8" G Rank; "a"-"h" the same for a level-up that also needs a material whose rank is not known ("c": at
            least band 3)
  pieces    {slot: [pattern number by piece id]} (-1: no such piece)
  unknown   {"levels": {slot: {piece: [items]}} the materials without a known rank of the piece's first such level-up,
            "make": the same for making the piece (the upgrades of dev/armor-upgrade-unknown.tsv)}
  items     {item: name} of those

Usage:
  python3 dev/make-level-ranks.py [--check]      build (--check: change nothing, exit 1 when the file would change)
  python3 dev/make-level-ranks.py --why "Rathalos Helm"     one piece's levels, each material's rank and source
  python3 dev/make-level-ranks.py --extract      reads the live quest files (over ssh, read only) again and writes
                                                 dev/quest-gathering.tsv; needed when the quest files change
Run it after dev/make-levels-data.py, dev/make-armor-data.py or a change of shops, quests or item sources.
Check: node dev/check-armor-levels.js
"""
import json
import os
import pathlib
import struct
import subprocess
import sys

REMOTE = "~/frontier/frontier_live/Erupe/bin/quests"
VARIANTS = ("d0", "d1", "d2", "n0", "n1", "n2")


# ---- on the server (stdin script, standard library only): what the gathering points of a quest file give ----

def point_items(b):
    """The items the gathering points of one decompressed quest file can give (hvmhfz_re docs/quest-files.md)."""
    def u16(o):
        return struct.unpack_from("<H", b, o)[0]

    def u32(o):
        return struct.unpack_from("<I", b, o)[0]

    points, areas, lists, count = u32(0x28), b[0x7E], u32(0x38), u16(0x78)
    used, out = set(), set()
    for area in range(areas if points else 0):
        p = u32(points + 4 * area)
        while p and p + 24 <= len(b) and u16(p + 0x12):      # 24-byte records, uses left 0 = the end
            used.add(u16(p + 0x10) & 0x7FFF)
            p += 24
    for i in used:
        q = u32(lists + 4 * i) if lists and i < count else 0
        while q and q + 4 <= len(b) and u16(q) != 0xFFFF:    # (weight, item) pairs
            if u16(q):
                out.add(u16(q + 2))
            q += 4
    return out


def remote(folder, quests):
    """One line per quest id: the items any of its files' points give."""
    for q in quests.split(","):
        items, files = set(), 0
        for v in VARIANTS:
            path = os.path.join(os.path.expanduser(folder), "%05d%s.bin" % (int(q), v))
            if os.path.exists(path):
                with open(path, "rb") as f:
                    items |= point_items(f.read())
                files += 1
        if files:
            print("%s\t%s" % (q, ",".join(str(i) for i in sorted(items))))


if len(sys.argv) == 4 and sys.argv[1] == "remote":
    remote(sys.argv[2], sys.argv[3])
    sys.exit(0)

# ---- on this machine ----

import armor_upgrade_rank as upgrade_rank   # noqa: E402 (not on the server)

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "armor" / "level-ranks.json"
GATHERING = ROOT / "dev" / "quest-gathering.tsv"
SLOTS = ("head", "chest", "arms", "waist", "legs")
G_RANK = 8
CLASS_FLOOR = {1: (3, 0, 31), 3: (5, 0, 100)}   # quest class High Rank, HR100+ -> the rank it counts from


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


class Sources(upgrade_rank.Sources):
    """Material ranks as for the upgraded pieces, with the two stricter rules of this file's head."""

    def __init__(self, caps, gathering, wanted):
        super().__init__(caps)
        self.unread = set()   # quests whose files --extract did not find: their gathering is not counted
        for iid in wanted:
            d = self.items.get(iid) or {}
            if d.get("gather"):
                self.unread.update(q for q in d["gather"] if q not in gathering)
                d["gather"] = [q for q in d["gather"] if iid in gathering.get(q, ())]

    def quest(self, qid):
        r = super().quest(qid)
        floor = CLASS_FLOOR.get(self.qinfo.get(qid, {}).get("cls"))
        return max(r, floor) if r and floor else r

    def band(self, iid):
        """1-7, 8 for G Rank, None when no source has a rank."""
        r = self.item(iid)
        return None if r is None else G_RANK if r[1] else r[0]


def level_items():
    return [int(i) for i in load("data/levels/armour-lists.json")["items"]]


def extract():
    wanted, quests = set(level_items()), set()
    for iid in wanted:
        path = ROOT / "data/items" / ("%d.json" % iid)
        if path.exists():
            quests.update(json.loads(path.read_text(encoding="utf-8")).get("gather") or [])
    got = subprocess.run(["ssh", "-o", "BatchMode=yes", "hunsterverse", "nice -n 19 python3 - remote %s %s"
                          % (REMOTE, ",".join(str(q) for q in sorted(quests)))],
                         stdin=open(__file__, "rb"), stdout=subprocess.PIPE, check=True).stdout.decode()
    groups = {}   # many quests of a map give the same items: one line per set of items
    for line in got.splitlines():
        q, items = line.split("\t")
        key = ",".join(i for i in items.split(",") if i and int(i) in wanted)
        groups.setdefault(key, []).append(int(q))
    lines = ["# What the gathering points of the live quest files can really give, armour level materials only",
             "# (dev/make-level-ranks.py --extract). One line per set of items: the quests, the items.", "quests\titems"]
    lines += ["%s\t%s" % (",".join(str(q) for q in qs), key) for key, qs in sorted(groups.items(), key=lambda g: g[1])]
    GATHERING.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("wrote %s: %d of %d quests, %d lines" % (GATHERING.name, sum(map(len, groups.values())), len(quests), len(groups)))


def read_gathering():
    out = {}
    for line in GATHERING.read_text(encoding="utf-8").splitlines():
        if line[:1].isdigit():
            quests, items = line.split("\t")
            found = {int(i) for i in items.split(",") if i}
            out.update((int(q), found) for q in quests.split(","))
    return out


def code(mats, sources):
    """One level-up's character (see patterns above) and its materials without a known rank."""
    bands = [sources.band(i) for i, _qty in mats]
    top = max([b for b in bands if b] or [1])
    unknown = [m[0] for m, b in zip(mats, bands) if b is None]
    return "abcdefgh"[top - 1] if unknown else str(top), unknown


def make_unknown(pieces, sources):
    """{(slot, piece): items without a known rank along its upgrade chain}, as dev/armor-upgrade-unknown.tsv counts them."""
    rows = {}
    for slot in SLOTS:
        rows[slot] = [list(r) for r in pieces[slot]]
        for r in rows[slot]:
            if r[upgrade_rank.CRAFT]:   # U = an upgrade this rule already raised: read its chain again
                c = list(r[upgrade_rank.CRAFT])
                r[upgrade_rank.CRAFT] = c[:3] + ["u" if c[3] == upgrade_rank.HOW_UPGRADE else c[3]] + c[4:]
    out = {}
    for iid, keys in upgrade_rank.apply(rows, upgrade_rank.load_upgrades(), sources).unknown.items():
        for key in keys:
            out.setdefault(key, []).append(iid)
    return out


def setup():
    caps = [b[0] for b in load("data/armor/index.json")["rank"]["bands"]]
    pieces = {slot: load("data/armor/%s.json" % slot)["pieces"] for slot in SLOTS}
    return caps, pieces, Sources(caps, read_gathering(), level_items()), load("data/levels/armour-lists.json")


def steps_of(slot_lists, lists, piece):
    """The materials of each level-up of a piece row (None: the game's lists have none for it)."""
    at = slot_lists[piece[0]] if piece[0] < len(slot_lists) else -1
    return lists["lists"][str(at)][:piece[8] - 1] if at >= 0 else None


def build():
    caps, pieces, sources, lists = setup()
    index, out = {}, {"levels": {}, "make": {}}
    slots, used, codes = {}, set(), {}
    for slot in SLOTS:
        slot_lists = load("data/levels/armour-%s.json" % slot)["list"]
        row = [-1] * (max(r[0] for r in pieces[slot]) + 1)
        for r in pieces[slot]:
            steps, text = steps_of(slot_lists, lists, r), ""
            if steps is None:
                text = "a" * (r[8] - 1)
            for mats in steps or []:
                key = json.dumps(mats)
                if key not in codes:
                    codes[key] = code(mats, sources)
                c, unknown = codes[key]
                if unknown and (not text or text.isdigit()):   # the first one
                    out["levels"].setdefault(slot, {})[str(r[0])] = unknown
                    used.update(unknown)
                text += c
            row[r[0]] = index.setdefault(text, len(index))
        slots[slot] = row
    for (slot, pid), items in sorted(make_unknown(pieces, upgrade_rank.Sources(caps)).items()):
        out["make"].setdefault(slot, {})[str(pid)] = sorted(items)
        used.update(items)
    if sources.unread:
        print("not counted, no quest file read (new quests: run --extract): %s" % ", ".join(map(str, sorted(sources.unread))))
    return {"_about": "dev/make-level-ranks.py: the HR band (8 = G Rank) each armour level-up needs here; the format is in its docstring",
            "patterns": list(index), "pieces": slots, "unknown": out,
            "items": {str(i): sources.name(i) for i in sorted(used)}}


def why(name):
    caps, pieces, sources, lists = setup()
    found = False
    for slot in SLOTS:
        slot_lists = load("data/levels/armour-%s.json" % slot)["list"]
        for r in pieces[slot]:
            if r[1].lower() != name.lower() and "%s:%d" % (slot, r[0]) != name:
                continue
            found = True
            print("%s %d %s (rarity %d)" % (slot, r[0], r[1], r[2]))
            for k, mats in enumerate(steps_of(slot_lists, lists, r) or []):
                print("  Lv%d -> Lv%d: %s" % (k + 1, k + 2, "; ".join("%s x%d (%s)" % (
                    sources.name(i), n, upgrade_rank.rank_text(sources.item(i), caps) + ", " + sources.source_of(i)
                    if sources.item(i) else "rank not known") for i, n in mats) or "no materials"))
    if not found:
        sys.exit("no piece named %r" % name)


def main(argv):
    if argv == ["--extract"]:
        return extract()
    if len(argv) == 2 and argv[0] == "--why":
        return why(argv[1])
    if argv not in ([], ["--check"]):
        sys.exit(__doc__.split("Usage:")[1])
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            sys.exit("%s is not current: run python3 dev/make-level-ranks.py" % OUT.relative_to(ROOT))
        print("%s is current" % OUT.relative_to(ROOT))
    else:
        OUT.write_text(text, encoding="utf-8")
        print("wrote %s: %d bytes, %d patterns" % (OUT.relative_to(ROOT), len(text.encode()), len(json.loads(text)["patterns"])))


if __name__ == "__main__":
    main(sys.argv[1:])
