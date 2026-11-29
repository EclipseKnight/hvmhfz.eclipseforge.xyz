"""The rank an upgraded armour piece needs on Hunsterverse, for dev/make-armor-data.py (owner's rule, 29 Nov 2026;
docs/armor-set-builder.md "Upgraded pieces").

The smithy reads no rank for an upgrade (hvmhfz_re docs/armor-builder.md, part 200), so hvmhfz_re gives an upgraded
piece (how "upgrade", no create row) the rank of the piece its line starts from. That put Risaaza HS or Gravios LX
at HR1 / HR2-30. The rule here: an upgraded piece needs the lowest rank at which every material of every upgrade step
from its base piece can be obtained on our server, and never less than the base piece's rank.

A material's rank = the lowest rank of any source this site knows a rank for (data/items/<id>.json, kept in step with
live by sources-auto):
  - a reward of a quest players can start ("offered") or a gather / fishing spot in one: the quest's own requirement
    (data/quests.json rankNeed, already our server's values, e.g. Zenith quests at GR 300); a G-rank, Zenith or
    Hunting Road / Sky Corridor quest (class 7, 9, 8) or one listed only at the G Rank or H.Road/Sky Corridor
    counter needs GR 1 (data/quest-where.json; hvmhfz_re docs/progression.md: those open with G Rank);
  - a monster drop: the lowest such quest of that quest class that spawns the monster (data/quest-ranks.json),
    else the lowest quest of that class;
  - a shop row: its rank gate (HR299, GR500 ...); the Hunting Road shop also needs GR 1 (Road points come only from
    the Road); the other shops sell from HR 1;
  - the Sky Corridor treasure and present box: GR 1.
Event, gacha, crafting and exchange sources carry no rank in the data and are not counted. A material with no
counted source does not raise the piece (the base piece's rank stays) and is listed in UNKNOWN_FILE.

A rank is a tuple (band 1-7, GR, HR): HR n = (its band, 0, n); GR n = (7, n, 999). Tuples compare in rank order.
"""
import glob
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
UNKNOWN_FILE = ROOT / "dev" / "armor-upgrade-unknown.tsv"
HOW_UPGRADE = "U"   # the craft's how for a piece this rule raised (js/armor-rank.js HOW)

GR1 = (7, 1, 999)
G_CLASSES = (7, 8, 9)            # quest class (+0x5c): 7 G, 8 Hunting Road / Sky Corridor, 9 Zenith
G_COUNTERS = ("G Rank Quest Counter", "H.Road/Sky Corridor")
# monster drop "when" (hvmhfz_re item_sources.py RANK_NAMES) -> quest classes
DROP_CLASSES = {"LR": (0,), "HR": (1,), "practice": (2,), "HR100+": (3,), "greeting": (4, 5, 6), "G": (7,),
                "Road/Sky": (8,), "Zenith": (9,)}
ROAD_CURRENCY = "RdP"


def band_of_hr(hr, caps):
    for i, cap in enumerate(caps):
        if hr <= cap:
            return i + 1
    return len(caps)


def parse_rank(text, caps):
    """'HR 31', 'GR 300', 'GR1', 'HR299', 'SR600 GR1' -> rank tuple; None when it names no HR or GR."""
    best = None
    for kind, num in re.findall(r"\b(HR|GR) ?(\d+)", text or ""):
        n = int(num)
        r = (7, n, 999) if kind == "GR" else (band_of_hr(n, caps), 0, n)
        best = r if best is None else max(best, r)
    return best


def craft_key(craft):
    """The rank tuple of a site craft value ([rank, value, band, how, ...])."""
    return (7, craft[1], 999) if craft[0] == "gr" else (craft[2], 0, craft[1])


class Sources:
    """Material ranks from the site's item, quest and source data."""

    def __init__(self, caps, root=ROOT):
        self.caps = caps
        self.items = {}
        for f in glob.glob(str(root / "data/items/[0-9]*.json")):
            d = json.loads(pathlib.Path(f).read_text(encoding="utf-8"))
            self.items[d["id"]] = d
        quests = json.loads((root / "data/quests.json").read_text(encoding="utf-8"))["quests"]
        self.need = {q["id"]: q.get("rankNeed") for q in quests}
        self.qinfo = {int(k): v for k, v in
                      json.loads((root / "data/quest-ranks.json").read_text(encoding="utf-8")).items()}
        where = json.loads((root / "data/quest-where.json").read_text(encoding="utf-8"))["quests"]
        self.places = {int(k): [p["path"] for p in v.get("places") or []] for k, v in where.items()}
        index = json.loads((root / "data/sources/index.json").read_text(encoding="utf-8"))
        self.source = {s[0]: {"group": s[2], "cur": s[3]} for s in index["sources"]}
        # the quests players can start, as the item sources count them: every offered reward, gather or fishing quest
        self.listed = set()
        for d in self.items.values():
            for k in ("offered", "gather", "fish"):
                self.listed.update(d.get(k) or [])
        self._quest, self._drop, self._item = {}, {}, {}

    def quest(self, qid):
        """A listed quest's rank (None for a quest the site does not know)."""
        if qid in self._quest:
            return self._quest[qid]
        r = None
        if qid in self.need:
            r = parse_rank(self.need[qid], self.caps) or (1, 0, 1)
            places = self.places.get(qid) or []
            g_only = places and all(p.startswith(G_COUNTERS) for p in places)
            if r < GR1 and (g_only or self.qinfo.get(qid, {}).get("cls") in G_CLASSES):
                r = GR1
        self._quest[qid] = r
        return r

    def drop(self, monster, when):
        """The lowest listed quest of that class that spawns the monster, else the lowest of the class."""
        key = (monster, when)
        if key not in self._drop:
            classes = DROP_CLASSES.get(when, ())
            mine, any_ = [], []
            for qid in self.listed:
                info = self.qinfo.get(qid)
                r = self.quest(qid)
                if not info or r is None or info["cls"] not in classes:
                    continue
                any_.append(r)
                if monster in info.get("large", []):
                    mine.append(r)
            self._drop[key] = min(mine or any_ or [None], key=lambda x: x or (99,))
        return self._drop[key]

    def where(self, src, row):
        """A 'where' row's rank, or None when the data gives it none (events, gacha, crafting, exchanges)."""
        if src == "monster":
            return self.drop(row.get("monster"), row.get("when"))
        s = self.source.get(src)
        if not s:
            return None
        if s["group"] == "sky":
            return GR1
        if s["group"] == "shop":
            gate = parse_rank(row.get("gate"), self.caps) or (1, 0, 1)
            return max(gate, GR1) if s["cur"] == ROAD_CURRENCY else gate
        return None

    def item(self, iid):
        """The lowest rank of any counted source of an item; None when it has none."""
        if iid in self._item:
            return self._item[iid]
        d = self.items.get(iid) or {}
        ranks = []
        offered = set(d.get("offered") or [])
        ranks += [self.quest(r[0]) for r in d.get("rewards") or [] if r[0] in offered]
        ranks += [self.quest(q) for k in ("gather", "fish") for q in d.get(k) or []]
        ranks += [self.where(src, row) for src, row in d.get("where") or []]
        ranks = [r for r in ranks if r]
        self._item[iid] = min(ranks) if ranks else None
        return self._item[iid]

    def name(self, iid):
        return (self.items.get(iid) or {}).get("name", "Item %d" % iid)


def load_upgrades(root=ROOT):
    """{(slot, piece id): [(from id, [[item, qty]])]}: every upgrade step of data/equipment (dev/make-use-data.py)."""
    out = {}
    for f in glob.glob(str(root / "data/equipment/*/[0-9]*.json")):
        slot = pathlib.Path(f).parent.name
        for pid, e in json.loads(pathlib.Path(f).read_text(encoding="utf-8"))["eq"].items():
            steps = [(m[1], m[2]) for m in e.get("make") or [] if m[0] == "u"]
            if steps:
                out[(slot, int(pid))] = steps
    return out


def apply(pieces, upgrades, sources):
    """Raises the craft of every upgraded piece (how "u") in pieces ({slot: rows}, craft last) by its upgrade
    materials. Returns (moves {(old band label, new band label): count}, unknown {item: set of (slot, id)})."""
    craft = {(slot, r[0]): r[-1] for slot, rows in pieces.items() for r in rows}
    memo, unknown = {}, {}

    def rank(slot, pid, path=()):
        """(rank tuple, items without a counted source) of a piece by its cheapest upgrade path."""
        if (slot, pid) in memo:
            return memo[(slot, pid)]
        c = craft.get((slot, pid))
        base = craft_key(c) if c else None
        steps = upgrades.get((slot, pid)) if c and c[3] == "u" else None
        if not steps or (slot, pid) in path:
            memo[(slot, pid)] = (base, set())
            return memo[(slot, pid)]
        best = None
        for frm, mats in steps:
            r, unk = rank(slot, frm, path + ((slot, pid),))
            if r is None:
                continue
            unk = set(unk)
            for iid, _qty in mats:
                m = sources.item(iid)
                if m is None:
                    unk.add(iid)
                else:
                    r = max(r, m)
            if best is None or r < best[0]:
                best = (r, unk)
        if best is None:
            best = (base, set())
        best = (max(best[0], base), best[1])   # never below the rank the re data gives (the base piece's)
        memo[(slot, pid)] = best
        return best

    moves = {}
    for slot, rows in pieces.items():
        for r in rows:
            c = r[-1]
            if not c or c[3] != "u":
                continue
            new, unk = rank(slot, r[0])
            for iid in unk:
                unknown.setdefault(iid, set()).add((slot, r[0]))
            old = craft_key(c)
            if new[:2] <= old[:2]:
                continue   # same band (or GR): the filter would not change, keep the re data's value
            out = (["gr", new[1], 7, HOW_UPGRADE] if new[1] else ["hr", new[2], new[0], HOW_UPGRADE]) + c[4:]
            r[-1] = out
            moves[(label(old), label(new))] = moves.get((label(old), label(new)), 0) + 1
    return moves, unknown


def label(key):
    return "GR %d" % key[1] if key[1] else "HR band %d" % key[0]


def write_unknown(unknown, sources, path=UNKNOWN_FILE):
    lines = ["# Upgrade materials with no source that has a rank (dev/armor_upgrade_rank.py): they do not raise the",
             "# pieces that need them (the base piece's rank stays). Written by dev/make-armor-data.py.",
             "item\tname\tpieces\tsources without a rank"]
    for iid in sorted(unknown, key=lambda i: (-len(unknown[i]), i)):
        d = sources.items.get(iid) or {}
        srcs = sorted({s for s, _row in d.get("where") or []}) or ["none"]
        lines.append("%d\t%s\t%d\t%s" % (iid, sources.name(iid), len(unknown[iid]), ", ".join(srcs)))
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
