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
Event, gacha, crafting and exchange sources carry no rank in the data and are not counted: luck- or time-limited, they
never lower a material below a quest, drop or shop source, and a material with only such sources counts as
available at any rank (owner's brief 30 Nov: decided here). A material with no counted source does not raise the
piece (the base piece's rank stays) and is listed in UNKNOWN_FILE.

No rarity fallback (lead, 30 Nov): an upgrade whose rows along the whole chain take no material with a counted source
(zenny-only rows, e.g. Golden Moon Helm = ["u", 25, [], 50000] from Rathian Helm) keeps its base piece's rank, because
the game's upgrade row asks only for zenny. REVIEW_FILE lists the ones rarer than their base piece "to check in game".

REVIEW_FILE lists the material that decides each raised piece; `python3 dev/armor_upgrade_rank.py --why "<name>"`
explains one piece.

A rank is a tuple (band 1-7, GR, HR): HR n = (its band, 0, n); GR n = (7, n, 999). Tuples compare in rank order.
"""
import glob
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
UNKNOWN_FILE = ROOT / "dev" / "armor-upgrade-unknown.tsv"
REVIEW_FILE = ROOT / "dev" / "armor-upgrade-rank.tsv"
CRAFT = 16   # the craft column of a piece row (dev/make-armor-data.py PIECE_FIELDS; sp comes after it)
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
        self.names = {s[0]: s[1] for s in index["sources"]}
        # the quests players can start, as the item sources count them: every offered reward, gather or fishing quest
        self.listed = set()
        for d in self.items.values():
            for k in ("offered", "gather", "fish"):
                self.listed.update(d.get(k) or [])
        self._quest, self._drop, self._item, self._from = {}, {}, {}, {}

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
        ranks = []   # (rank, the source, in words)
        offered = set(d.get("offered") or [])
        ranks += [(self.quest(r[0]), "reward of quest %d %s" % (r[0], r[1])) for r in d.get("rewards") or []
                  if r[0] in offered]
        ranks += [(self.quest(q), "%s in quest %d" % ("gathered" if k == "gather" else "fished", q))
                  for k in ("gather", "fish") for q in d.get(k) or []]
        ranks += [(self.where(src, row), self.where_text(src, row)) for src, row in d.get("where") or []]
        ranks = [r for r in ranks if r[0]]
        best = min(ranks, key=lambda r: r[0]) if ranks else (None, "")
        self._item[iid], self._from[iid] = best
        return self._item[iid]

    def where_text(self, src, row):
        if src == "monster":
            return "%s drop (%s quests)" % (row.get("name") or "monster %s" % row.get("monster"), row.get("when"))
        name = (self.names.get(src) or src)
        return name + (" (%s)" % row["gate"] if row.get("gate") else "")

    def source_of(self, iid):
        """In words, the source that gives an item its rank ("" when none)."""
        self.item(iid)
        return self._from.get(iid, "")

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


class Result:
    """What apply() found: moves {(old label, new label): count}; unknown {item: set of (slot, id)}; why {(slot, id):
    (old rank, new rank, deciding item or None)} for every raised piece; silent [(slot, id)]: upgrades whose materials,
    along the whole chain, have no counted source (they keep their base piece's rank); rarer {(slot, id): base
    (slot, id)}: the silent ones rarer than their chain's base piece, "to check in game"."""

    def __init__(self):
        self.moves, self.unknown, self.why, self.silent, self.rarer = {}, {}, {}, [], {}


def apply(pieces, upgrades, sources):
    """Raises the craft of every upgraded piece (how "u") in pieces ({slot: rows}, id first, craft at CRAFT) by its
    upgrade materials. Returns a Result."""
    craft = {(slot, r[0]): r[CRAFT] for slot, rows in pieces.items() for r in rows}
    rarity = {(slot, r[0]): r[2] for slot, rows in pieces.items() for r in rows}
    memo, res = {}, Result()

    def rank(slot, pid, path=()):
        """(rank tuple, items without a counted source, deciding item or None, any counted material, the chain's base
        piece) of a piece by its cheapest upgrade path. The deciding item is the chain's material with the highest
        rank, when that is above the base piece's rank."""
        if (slot, pid) in memo:
            return memo[(slot, pid)]
        c = craft.get((slot, pid))
        base = craft_key(c) if c else None
        steps = upgrades.get((slot, pid)) if c and c[3] == "u" else None
        if not steps or (slot, pid) in path:
            memo[(slot, pid)] = (base, set(), None, False, (slot, pid))
            return memo[(slot, pid)]
        best = None
        for frm, mats in steps:
            got = rank(slot, frm, path + ((slot, pid),))
            if got[0] is None:
                continue
            r, unk, decider, known, root = got[0], set(got[1]), got[2], got[3], got[4]
            for iid, _qty in mats:
                m = sources.item(iid)
                if m is None:
                    unk.add(iid)
                    continue
                known = True
                if m > r:
                    r, decider = m, iid
            if best is None or r < best[0]:
                best = (r, unk, decider, known, root)
        if best is None:
            best = (base, set(), None, False, (slot, pid))
        if base > best[0]:   # never below the rank the re data gives (the base piece's)
            best = (base, best[1], None, best[3], best[4])
        memo[(slot, pid)] = best
        return best

    for slot, rows in pieces.items():
        for r in rows:
            c = r[CRAFT]
            if not c or c[3] != "u":
                continue
            new, unk, decider, known, root = rank(slot, r[0])
            for iid in unk:
                res.unknown.setdefault(iid, set()).add((slot, r[0]))
            if not known and upgrades.get((slot, r[0])):
                res.silent.append((slot, r[0]))   # the game's rows take only zenny: the base piece's rank stays
                if r[2] > rarity.get(root, 99):
                    res.rarer[(slot, r[0])] = root
            old = craft_key(c)
            if new[:2] <= old[:2]:
                continue   # same band (or GR): the filter would not change, keep the re data's value
            out = (["gr", new[1], 7, HOW_UPGRADE] if new[1] else ["hr", new[2], new[0], HOW_UPGRADE]) + c[4:]
            r[CRAFT] = out
            res.why[(slot, r[0])] = (old, new, decider)
            key = (label(old), label(new))
            res.moves[key] = res.moves.get(key, 0) + 1
    return res


def label(key):
    return "GR %d" % key[1] if key[1] else "HR band %d" % key[0]


def rank_text(key, caps):
    """'HR 100 (HR100-299)', 'GR 1'."""
    if key[1]:
        return "GR %d" % key[1]
    lo = caps[key[0] - 2] + 1 if key[0] > 1 else 1
    return "HR %d (HR%s)" % (key[2], "%d-%d" % (lo, caps[key[0] - 1]) if lo < caps[key[0] - 1] else lo)


def write_review(res, pieces, sources, path=REVIEW_FILE):
    """One row per material that decides a raised piece's rank: its rank, the source that gives it, how many
    pieces it raised and from which ranks, one example. For the owner to judge the rule at a glance."""
    names = {(slot, r[0]): r[1] for slot, rows in pieces.items() for r in rows}
    by = {}
    for key, (old, new, decider) in res.why.items():
        e = by.setdefault(decider, {"n": 0, "from": {}, "example": key})
        e["n"] += 1
        e["from"][label(old)] = e["from"].get(label(old), 0) + 1
    caps = sources.caps
    lines = ["# The material that decides each raised upgrade's rank (dev/armor_upgrade_rank.py, written by",
             "# dev/make-armor-data.py; docs/armor-set-builder.md \"Upgraded pieces\"). One row per material, most",
             "# pieces first. Explain one piece: python3 dev/armor_upgrade_rank.py --why \"Gravios LX Helm\"",
             "item\tname\trank\tsource that gives the rank\tpieces raised\tfrom\texample"]
    for decider in sorted(by, key=lambda i: (-by[i]["n"], i or 0)):
        e = by[decider]
        frm = ", ".join("%s %d" % kv for kv in sorted(e["from"].items()))
        slot, pid = e["example"]
        if decider is None:   # a piece of the chain the re data ranks higher than the upgrade (none on 30 Nov)
            what = (0, "(a piece of its chain)", "", "")
        else:
            what = (decider, sources.name(decider), rank_text(sources.item(decider), caps), sources.source_of(decider))
        lines.append("%d\t%s\t%s\t%s\t%d\t%s\t%s %d %s" % (what + (e["n"], frm, slot, pid, names.get((slot, pid), ""))))
    lines += [""] + to_check(res, pieces, caps)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def still_hr(row):
    """Whether js/armor-rank.js pieceCraft leaves a piece row at its HR rank (not G rank: rarity 8+ or the G-rank
    flag; not Zenith: rarity 12+ or the Zenith flag)."""
    return row[CRAFT][0] == "hr" and row[2] < 8 and not row[14] & 3


def usual_bands(pieces):
    """{rarity: HR band}: the median HR band of the obtainable pieces of that rarity the smithy makes from scratch
    behind a rank (how "r"). Only a review aid: where a zenny-only upgrade sits below it, a tester should look first."""
    by = {}
    for rows in pieces.values():
        for r in rows:
            c = r[CRAFT]
            if c and c[0] == "hr" and c[3] == "r" and r[11]:
                by.setdefault(r[2], []).append(c[2])
    return {rar: sorted(b)[len(b) // 2] for rar, b in by.items()}


def to_check(res, pieces, caps, root=ROOT):
    """The review file's "to check in game" section: obtainable HR upgrades whose rows along the whole chain take only
    zenny and that are rarer than their chain's base piece. They keep the base piece's rank. Those below their
    rarity's usual band come first, then quickest first (one step from a base piece of the lowest rank, least
    zenny), so a tester can try the first two at the smithy."""
    rows = {(slot, r[0]): r for slot, rs in pieces.items() for r in rs}
    usual = usual_bands(pieces)
    zenny = {}
    for f in glob.glob(str(root / "data/equipment/*/[0-9]*.json")):
        slot = pathlib.Path(f).parent.name
        for pid, e in json.loads(pathlib.Path(f).read_text(encoding="utf-8"))["eq"].items():
            for m in e.get("make") or []:
                if m[0] == "u":
                    zenny.setdefault((slot, int(pid)), []).append((m[1], m[3]))
    out = []
    for key, base in res.rarer.items():
        r, b = rows[key], rows[base]
        if not r[11] or not still_hr(r):
            continue
        steps = zenny.get(key) or []
        frm, z = min(steps, key=lambda s: (s[0] != base[1], s[1]))
        below = usual.get(r[2], 0) > r[CRAFT][2]
        out.append(((not below, frm != base[1], craft_key(r[CRAFT]), z, key), key, r, b, frm, z, below))
    out.sort(key=lambda t: t[0])
    n_below = sum(1 for t in out if t[6])
    # the two quickest to verify: the first row, and the first rarity 7 one (the biggest jump over its rarity's band);
    # both one step from a base piece the smithy lists by rank or always (how r / o, not behind a material)
    easy = [t for t in out if t[4] == t[3][0] and t[3][CRAFT][3] in "ro"]
    pick = easy[:1] + [t for t in easy if t[2][2] == 7][:1]
    pick_text = " and ".join("%s (%s from %s, %s z)" % (t[2][1], rank_text(craft_key(t[2][CRAFT]), caps),
                                                        rows[(t[1][0], t[4])][1], format(t[5], ",")) for t in pick)
    lines = ["# To check in game: %d obtainable upgrades whose upgrade rows, along the whole chain, take only zenny"
             % len(out),
             "# and that are rarer than their chain's base piece. They keep the base piece's rank: the game's upgrade",
             "# row asks only for zenny (e.g. Golden Moon Helm = [\"u\", 25, [], 50000] from Rathian Helm), so the set",
             "# builder lists them from that rank. %d sit below the usual HR band of their rarity (the median band of"
             % n_below,
             "# the smithy's from-scratch pieces of that rarity: %s); they come first." % ", ".join(
                 "%d: %d" % kv for kv in sorted(usual.items()) if kv[0] < 8),
             "# Quickest to verify: %s." % pick_text,
             "# Make (or own) the base piece, then open the smithy's upgrade: it should be offered for that zenny",
             "# alone, with no material, at the base piece's rank.",
             "slot\tid\tname\trarity\trank (the base piece's)\tbelow its rarity's usual band\tupgrade from\tzenny"
             "\tchain's base piece\tbase rarity"]
    for _k, key, r, b, frm, z, below in out:
        lines.append("%s\t%d\t%s\t%d\t%s\t%s\t%d %s\t%d\t%d %s\t%d" % (
            key[0], key[1], r[1], r[2], rank_text(craft_key(r[CRAFT]), caps), "yes" if below else "no", frm,
            rows[(key[0], frm)][1], z, b[0], b[1], b[2]))
    return lines


def write_unknown(unknown, sources, path=UNKNOWN_FILE):
    lines = ["# Upgrade materials with no source that has a rank (dev/armor_upgrade_rank.py): they do not raise the",
             "# pieces that need them (the base piece's rank stays). Written by dev/make-armor-data.py.",
             "item\tname\tpieces\tsources without a rank"]
    for iid in sorted(unknown, key=lambda i: (-len(unknown[i]), i)):
        d = sources.items.get(iid) or {}
        srcs = sorted({s for s, _row in d.get("where") or []}) or ["none"]
        lines.append("%d\t%s\t%d\t%s" % (iid, sources.name(iid), len(unknown[iid]), ", ".join(srcs)))
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def explain(name, re_root="/root/mhfz/hvmhfz_re"):
    """Prints how a piece's rank comes out: hvmhfz_re's rank, each upgrade step's materials with their rank and
    source, and the rank the site gives it. name: a piece name (any case) or slot:id."""
    craft_doc = json.loads((pathlib.Path(re_root) / "data/armor_craft_rank.json").read_text(encoding="utf-8"))
    caps = [b[0] for b in craft_doc["hr_bands"]]
    col = {n: i for i, n in enumerate(craft_doc["piece_columns"])}
    names, pieces = {}, {}
    for slot in craft_doc["armour"]:
        site = json.loads((ROOT / "data/armor" / (slot + ".json")).read_text(encoding="utf-8"))["pieces"]
        names.update({(slot, r[0]): r[1] for r in site})
        re_craft = {r[col["id"]]: 0 if r[col["rank"]] is None else
                    [r[col["rank"]], r[col["value"]], r[col["band"]] if r[col["rank"]] == "hr" else 7,
                     r[col["how"]][0]] for r in craft_doc["armour"][slot]}
        pieces[slot] = [r[:CRAFT] + [re_craft[r[0]]] + r[CRAFT + 1:] for r in site]   # the site's rows with hvmhfz_re's rank
    want = [k for k, n in names.items() if n.lower() == name.lower() or "%s:%d" % k == name]
    if not want:
        print("no piece named %r" % name)
        return 1
    sources, upgrades = Sources(caps), load_upgrades()
    before = {(slot, r[0]): r[CRAFT] for slot, rows in pieces.items() for r in rows}
    res = apply(pieces, upgrades, sources)
    after = {(slot, r[0]): r[CRAFT] for slot, rows in pieces.items() for r in rows}
    rarity = {(slot, r[0]): r[2] for slot, rows in pieces.items() for r in rows}

    def show(key, depth=0):
        pad = "  " * depth
        c = before.get(key)
        print("%s%s %d %s (rarity %d): hvmhfz_re %s" % (pad, key[0], key[1], names.get(key, "?"), rarity.get(key, 0),
                                          rank_text(craft_key(c), caps) + " how " + c[3] if c else "not offered"))
        for frm, mats in upgrades.get(key) or []:
            if not c or c[3] != "u":
                break
            print("%s  upgrade from %s %d %s:" % (pad, key[0], frm, names.get((key[0], frm), "?")))
            for iid, qty in mats:
                m = sources.item(iid)
                print("%s    %s x%d: %s" % (pad, sources.name(iid), qty, rank_text(m, caps) + ", " +
                                          sources.source_of(iid) if m else "no source with a rank"))
            show((key[0], frm), depth + 2)

    for key in want:
        show(key)
        a = after[key]
        why = res.why.get(key)
        if key in res.silent:
            note = " (the base piece's: its upgrade rows take only zenny)"
        elif why and why[2]:
            note = " (raised; decided by %s: %s)" % (sources.name(why[2]), sources.source_of(why[2]))
        else:
            note = " (hvmhfz_re's, not raised)"
        print("=> site data rank: %s%s; the lists also apply js/armor-rank.js pieceCraft (G rank / Zenith)"
              % (rank_text(craft_key(a), caps) if a else "not offered", note))
    return 0


if __name__ == "__main__":
    import sys
    if len(sys.argv) != 3 or sys.argv[1] != "--why":
        sys.exit("usage: python3 dev/armor_upgrade_rank.py --why \"Gravios LX Helm\" (or slot:id)")
    sys.exit(explain(sys.argv[2]))
