#!/usr/bin/env python3
"""Builds the per-level data of the Armour page and the equipment page: what each armour level-up costs, and the
levels of the evolution ("Raviente") weapons, from the live client patch's own mhfdat.bin.

Inputs (read only):
  - the decoded dat/mhfdat.bin of the live client patch: by default sources-auto's copy,
    /var/lib/sources-auto/work/client/mhfdat.bin, with the patch zip's SHA-256 in the "sha256" file beside it (the
    same files dev/make-hv-values.py and the item refresh read). The version is looked up in data/patch-versions.json.
  - hvmhfz_re tools/translate/dat_materials.py (the armour material lists, header slot 0x4c: hvmhfz_re
    docs/armor-sphere-patch.md) and tools/items/evo_weapons.py (the evolution weapon level tables: its
    docs/raviente-weapons.md section 1), imported, never copied; data/evo_level_costs.tsv there for the original
    game's level costs (client_cost: before our patch divided them by 50, part 262).
  - this site's data/armor/<slot>.json (the pieces and their maximum level: dev/make-armor-data.py; the script stops
    when a piece's maximum level differs from the live file's, so the set builder's stats and these costs agree),
    data/armor/index.json (the rank bands), data/items/index.json (item names and icons), data/equipment/ (the
    smithy's upgrade rows: which pieces have more than one parent).

Writes data/levels/:
  - index.json  {"_about", "source", "bands": [[HR cap, label]], "armour": {slot: pieces with level-up costs}}
  - armour-<slot>.json  {"list": [material list index or -1, by piece id]}: -1 for a piece with one level or no list;
                 "price" and "rate" [by piece id, 0 for a piece with one level]: the armour record's +0x0c (the price
                 the smithy's upgrade rows halve, hvmhfz_re tools/items/recipes.py) and +0x1a (its row in the rate
                 table), for the level-up zenny below.
  - armour-lists.json  {"items": {item: [name, icon]}, "lists": {list: [step x 6]}}: step k (from 0) is the
                 materials [[item, qty]] to go from level k + 1 to k + 2 (the list's column k + 1, read by the client's
                 0x10580b80); a piece takes its first maxLevel - 1 steps. Each list is stored once (pieces share them).
                 "zennyRates": header slot 0xb8, 16 rows x 7 u16 percentages. Zenny to level a piece up to level n
                 (1-based n + 1; the list's column n) = rates[min(rate, 15)][n] * price / 100, in 32-bit signed C
                 arithmetic, 0 from column 7 or the piece's maximum level up: mhfo-hd.dll 0x10bab3c0 (ECX = the
                 smithy row's piece entry, its level word already raised by one: 0x1052861c in 0x105284b0, also
                 0x10528f10 and 0x105294a0), the price 0x1052a610 checks against the hunter's zenny. Checked under
                 unicorn on every armour piece and level of the live file (159,872 calls, 0 differences; 14 Dec 2026).
  - upgrades.json  {"_about", "extra": {slot: {piece: [parents after the first]}}}: from this site's
                 data/equipment/ (its names.json keeps only the first parent); run this again after dev/make-use-data.py.
  - evo.json    {"_about", "source", "series": {series: {"name", "cost": [100] (points to reach level L at index
                 L - 1, ours), "orig": [100] (the original game's), "rank": [100] (the rank word the level needs)}},
                 "melee": {id: [series, wallet "g" | "Gg"]}, "ranged": {...}} (the wallet is the weapon's own: a series
                 can hold both)
  - evo/<series>.json  {"stats": {class: [[true attack, element (stored, shown x10), affinity %, sharpness (0-400
                 bar length) or null] x 100]}} for the weapon classes of that series' weapons.

Usage: python3 dev/make-levels-data.py [--dat mhfdat.bin] [--re /root/mhfz/hvmhfz_re] [--check]
       --check: change nothing, exit 1 when the files on disk differ from what would be written.
Check: NODE_PATH=/root/work/pw-tools/node_modules node dev/check-armor-db.js
"""
import argparse
import csv
import hashlib
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = DATA / "levels"
DEFAULT_DAT = "/var/lib/sources-auto/work/client/mhfdat.bin"
DEFAULT_RE = "/root/mhfz/hvmhfz_re"
SLOTS = ("head", "chest", "arms", "waist", "legs")
EVO_LEVELS = 100


def load(path):
    return json.loads(pathlib.Path(path).read_text(encoding="utf-8"))


def dumps(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n"


ZENNY_RATES = 0xB8   # header slot: 16 rows x 7 u16, the level-up zenny percentages (0x10bab3c0)


def u32(b, o):
    return int.from_bytes(b[o:o + 4], "little")


def zenny_rates(dat):
    at = u32(dat, ZENNY_RATES)
    return [[int.from_bytes(dat[at + 2 * (7 * r + c):at + 2 * (7 * r + c) + 2], "little") for c in range(7)]
            for r in range(16)]


def levelup_zenny(rates, price, rate, column):
    """The client's 0x10bab3c0 for one level-up (column 1-6; 0 past 6)."""
    if column > 6:
        return 0
    v = (rates[min(rate, 15)][column] * price) & 0xFFFFFFFF
    v = v - (1 << 32) if v >= 1 << 31 else v
    return int(v / 100)


def armour_steps(entries):
    """[[item, qty]] per level-up (columns 1-6) of one material list."""
    return [[[item, q[col]] for item, q, _f in entries or [] if q[col]] for col in range(1, 7)]


def armour_levels(dm, dat, item_index):
    """({"items", "lists"}, {slot: [list index or -1 by piece id]}, counts, problems), after checking that every
    piece's maximum level in data/armor is the live file's."""
    by = {(k, r): (li, ml) for k, r, _n, li, ml in dm.pieces(dat)}
    lists = dm.lists(dat)
    used, maps, counts, problems = {}, {}, {}, []
    for slot in SLOTS:
        doc = load(DATA / "armor" / ("%s.json" % slot))
        F = doc["fields"]
        id_i, lvl_i = F.index("id"), F.index("maxLevel")
        top = max(p[id_i] for p in doc["pieces"])
        m = [-1] * (top + 1)
        price, rate = [0] * (top + 1), [0] * (top + 1)
        maps[slot] = {"list": m, "price": price, "rate": rate}
        base = u32(dat, dm.ARMOUR_SLOTS[SLOTS.index(slot)])
        counts[slot] = 0
        for p in doc["pieces"]:
            pid, max_level = p[id_i], p[lvl_i]
            li, ml = by.get((slot, pid), (None, None))
            if li is None:
                problems.append("%s %d: not in the live file" % (slot, pid))
                continue
            if max(ml, 1) != max_level:
                problems.append("%s %d: max level %d in data/armor, %d in the live file" % (slot, pid, max_level, ml))
                continue
            if max_level < 2:
                continue
            rec = base + pid * dm.RECORD
            price[pid], rate[pid] = u32(dat, rec + 0x0C), dat[rec + 0x1A]
            if not lists.get(li):
                continue
            m[pid] = li
            used[li] = armour_steps(lists[li])
            counts[slot] += 1
    items = {}
    for steps in used.values():
        for step in steps:
            for item, _q in step:
                row = item_index.get(item)
                items[str(item)] = [row[1], row[2]] if row else ["Item %d" % item, ""]
    return ({"items": items, "lists": {str(k): v for k, v in used.items()}, "zennyRates": zenny_rates(dat)}, maps,
            counts, problems)


def extra_parents():
    """{"melee"|"ranged"|armour slot: {piece: [parents after the first]}} from this site's data/equipment (the
    smithy's upgrade rows, dev/make-use-data.py): names.json keeps only a piece's first parent, so a piece upgraded
    from two pieces would be missing under the second one in an upgrade tree."""
    out = {}
    for d in sorted((DATA / "equipment").iterdir()):
        names = load(d / "names.json")["names"]
        extra = {}
        for f in sorted(d.glob("[0-9]*.json")):
            for pid, e in load(f)["eq"].items():
                first = names[int(pid)][2] if int(pid) < len(names) and names[int(pid)] else 0
                more = sorted({m[1] for m in e.get("make", []) if m[0] == "u" and m[1] and m[1] != first})
                if more:
                    extra[pid] = more
        if extra:
            out[d.name] = extra
    return out


def evo_data(ev, dat, re_root):
    """(evo.json body, {series: evo/<series>.json body}, problems)."""
    orig = {}
    tsv = re_root / "data" / "evo_level_costs.tsv"
    with tsv.open(encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            orig.setdefault(int(r["series"]), {})[int(r["level"])] = (int(r["client_cost"]), int(r["new_cost"]))
    smap = ev.series_map(dat)
    weapons = {"melee": {}, "ranged": {}}
    classes = {}
    for (kind, wid), ser in sorted(smap.items()):
        if not 0 <= ser <= 15:
            continue
        cls, gfl, fl, _att = ev.record(dat, kind, wid)
        if cls > 13:
            continue
        weapons[kind][str(wid)] = [ser, "Gg" if ev.wallet(gfl, fl) >= 2 else "g"]
        classes.setdefault(ser, set()).add(cls)
    series, stats, problems = {}, {}, []
    for ser in sorted(classes):
        cost = [0] + [ev.level_cost(dat, ser, lv) for lv in range(2, EVO_LEVELS + 1)]
        rank = [ev.rank_gate(dat, ser, lv) for lv in range(1, EVO_LEVELS + 1)]
        o = orig.get(ser, {})
        original = [o.get(lv, (None, None))[0] for lv in range(1, EVO_LEVELS + 1)]
        ours_tsv = [o.get(lv, (None, None))[1] for lv in range(1, EVO_LEVELS + 1)]
        if ours_tsv != cost:
            problems.append("evo series %d: level costs differ from hvmhfz_re evo_level_costs.tsv new_cost" % ser)
        series[str(ser)] = {"name": ev.SERIES_NAMES.get(ser, "series %d" % ser), "cost": cost, "orig": original,
                            "rank": rank}
        st = {}
        for cls in sorted(classes[ser]):
            rows = []
            for lv in range(1, EVO_LEVELS + 1):
                s = ev.stats(dat, ser, cls, lv)
                rows.append([s["attack"], s["element"], s["affinity"], s["sharpness"]])
            st[str(cls)] = rows
        stats[ser] = {"stats": st}
    return series, weapons, stats, problems


def build(dat_path, re_root):
    sys.path.insert(0, str(re_root / "tools" / "translate"))
    sys.path.insert(0, str(re_root / "tools" / "items"))
    import dat_materials as dm   # noqa: E402
    import evo_weapons as ev     # noqa: E402

    dat = pathlib.Path(dat_path).read_bytes()
    zip_sha = ""
    sha_file = pathlib.Path(dat_path).parent / "sha256"
    if sha_file.exists():
        zip_sha = sha_file.read_text().split()[0]
    version = ""
    for p in load(DATA / "patch-versions.json")["patches"]:
        if zip_sha and p.get("sha256") == zip_sha:
            version = "v" + p["version"]
    # the last commit that changed what is read there, not HEAD: other commits don't put the stamp out of date
    re_sha = subprocess.run(["git", "-C", str(re_root), "log", "-1", "--abbrev=7", "--format=%h", "--",
                             "tools/translate/dat_materials.py", "tools/items/evo_weapons.py",
                             "data/evo_level_costs.tsv"], capture_output=True, text=True).stdout.strip()
    source = {"patch": version or "unknown", "zipSha256": zip_sha, "mhfdatSha256": hashlib.sha256(dat).hexdigest(),
              "tools": "hvmhfz_re %s tools/translate/dat_materials.py, tools/items/evo_weapons.py" % re_sha,
              "script": "dev/make-levels-data.py"}
    item_index = {r[0]: r for r in load(DATA / "items" / "index.json")["items"]}
    files = {}
    lists, maps, counts, problems = armour_levels(dm, dat, item_index)
    files["armour-lists.json"] = lists
    for slot, m in maps.items():
        files["armour-%s.json" % slot] = m
    bands = load(DATA / "armor" / "index.json")["rank"]["bands"]
    files["index.json"] = {
        "_about": "Per-level data (dev/make-levels-data.py): armour-<slot>.json \"list\"[piece id] = its material "
                  "list (-1: one level or none), armour-lists.json \"lists\"[list] = the six level-ups Lv1->2 .. "
                  "Lv6->7 as [[item, qty]] (a piece uses its first maxLevel - 1); level-up zenny to level n + 1 = "
                  "armour-lists.json zennyRates[min(rate, 15)][n] * price / 100 (C int arithmetic), price and rate "
                  "from armour-<slot>.json by piece id (armour record +0x0c and +0x1a; rates: mhfdat header slot "
                  "0xb8, 16 x 7 u16): mhfo-hd.dll 0x10bab3c0, called by the smithy's row builders 0x105284b0, "
                  "0x10528f10, 0x105294a0 and the afford check 0x1052a610; checked under unicorn on every armour "
                  "piece and level (159,872 calls, 0 differences). The evolution weapons' levels in evo.json and "
                  "evo/<series>.json. bands: the HR bands of data/armor/index.json.",
        "source": source, "bands": bands, "armour": counts}
    files["upgrades.json"] = {
        "_about": "Pieces upgraded from more than one piece (dev/make-levels-data.py, from data/equipment): slot -> "
                  "{piece: [its parents after the first, which names.json keeps]}. Run the script again after "
                  "dev/make-use-data.py.",
        "extra": extra_parents()}
    series, weapons, stats, evo_problems = evo_data(ev, dat, re_root)
    problems += evo_problems
    files["evo.json"] = dict({
        "_about": "Evolution (Raviente) weapons, dev/make-levels-data.py from the live mhfdat.bin (hvmhfz_re "
                  "docs/raviente-weapons.md): per series cost[L-1] = the points to reach level L on our server, orig = "
                  "the original game's (our patch divides them by 50, v1.32), rank = the rank word a level needs; "
                  "melee/ranged: weapon id -> [series, wallet: g or Gg points]. Stats per level: evo/<series>.json.",
        "source": source, "series": series}, **weapons)
    for ser, body in stats.items():
        files["evo/%d.json" % ser] = body
    return files, problems, counts, source


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--dat", default=DEFAULT_DAT)
    ap.add_argument("--re", default=DEFAULT_RE)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args(argv[1:])
    files, problems, counts, source = build(args.dat, pathlib.Path(args.re))
    for p in problems[:20]:
        print("problem: " + p, file=sys.stderr)
    if problems:
        print("%d problems: nothing written" % len(problems), file=sys.stderr)
        return 1
    texts = {k: dumps(v) for k, v in files.items()}
    if args.check:
        on_disk = {str(p.relative_to(OUT)): p.read_text(encoding="utf-8") for p in OUT.rglob("*.json")} if OUT.exists() else {}
        if on_disk != texts:
            def numbers(docs):
                return {k: {f: v for f, v in json.loads(t).items() if f != "source"} for k, t in docs.items()}
            what = " (only the source stamp, which the Armour page shows; every number is the same)" \
                if numbers(on_disk) == numbers(texts) else ""
            print("data/levels is out of date%s: run python3 dev/make-levels-data.py" % what, file=sys.stderr)
            return 1
        print("levels data up to date")
        return 0
    with tempfile.TemporaryDirectory(dir=DATA) as tmp:
        t = pathlib.Path(tmp) / "levels"
        for rel, text in texts.items():
            (t / rel).parent.mkdir(parents=True, exist_ok=True)
            (t / rel).write_text(text, encoding="utf-8")
        if OUT.exists():
            shutil.rmtree(OUT)
        t.rename(OUT)
    size = sum(len(t.encode("utf-8")) for t in texts.values())
    print("levels: %s armour pieces with level-up costs (%s), %d evolution series; %d files, %d KB; patch %s" % (
        sum(counts.values()), ", ".join("%s %d" % kv for kv in counts.items()), len(files["evo.json"]["series"]),
        len(texts), size // 1024, source["patch"]))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
