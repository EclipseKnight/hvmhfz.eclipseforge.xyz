#!/usr/bin/env python3
"""Hunsterverse Z values next to the original game's (owner's rule, 2026-11-24: "the site databases must show
Hunsterverse Z values FIRST (red-outlined section), with original game values kept and marked for archival").

Two steps; the inventory of what differs, what is live and where each value comes from is dev/hunsterverse-values.md.

  original  reads the private, one-off sources of the ORIGINAL values on the dev VM and writes dev/hv-original.json
            (committed: original values never change, so later builds need none of these files):
              --dump      shop_items of the server database copy taken before any Hunsterverse change
                          (pg_restore -a -t shop_items of /root/backups/2026-10-23-pre-upgrade/erupe-20261023-0318.dump)
              --orig-dat  the decoded mhfdat.bin of the community client players started from (no Hunsterverse
                          patch), for the Road shop's built-in rows
              --orig-uses item_uses.json built from that client (hvmhfz_re tools/items/item_uses.py build), for the
                          armour recipes; --live-uses the same for the live patch (sources-auto's work/out);
                          --mid-uses v1.29's (hvmhfz_re data/item_uses.json) tells which patch changed a piece
              --manifest  the quest-file bundles' manifest.tsv files (old and new sha256 per file); a bundle counts
                          only for the files whose live copy on hunsterverse (read over ssh, read only) is the
                          bundle's result, so a bundle that was built but never deployed is left out
              --rewards   quest_rewards.json of the quest files (/root/work/monster-data/out), for the upgrade gem
                          entries that client patch v1.32 takes out of two event quests
  build     (default) compares dev/hv-original.json with what players get now and writes data/hv/: only real
            differences, an entry per item, source, quest and piece of equipment. Live sides:
              --db        the live snapshot's shop_items (sources-auto's db.json, read-only copy of the live database),
                          with dev/weapon-progression-v132.json's hidden rows and new prices on top (Erupe serves those)
              data/sources/road-shop-*.json  the client's built-in Road rows (builtin: true) of the live patch
              data/quests.json               each quest's rank needed, read from the live quest files
              data/equipment/                the live patch's recipes (sources-auto refreshes both)
              dev/weapon-progression-v132.json  the Raviente carve quests' every-clear stacks, the gemless quests

  python3 dev/make-hv-values.py original --dump F --orig-dat F --orig-uses F --live-uses F --rewards F --manifest F...
  python3 dev/make-hv-values.py [build] [--db /var/lib/sources-auto/work/snap/db.json] [--check]

Run build after any Road shop or GCP shop change, a quest-file bundle, a client patch or a sources-auto refresh
(dev/check-hv-values.js fails while data/hv disagrees with the site's data). --check writes nothing and exits 1 when
data/hv would change.
"""
import argparse
import csv
import hashlib
import io
import json
import math
import pathlib
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = DATA / "hv"
ORIGINAL = ROOT / "dev" / "hv-original.json"
V132 = ROOT / "dev" / "weapon-progression-v132.json"
DB = pathlib.Path("/var/lib/sources-auto/work/snap/db.json")
QUEST_DIR = "~/frontier/frontier_live/Erupe/bin/quests"   # on hunsterverse (docs/servers/hunsterverse.md)
CHUNK = 1024              # items and equipment: one file per id // CHUNK, as data/equipment and data/uses
ARMOUR = ("head", "chest", "arms", "waist", "legs")

# shop_items columns kept for the originals, in this order
SHOP_COLS = ("shop_type", "shop_id", "id", "item_id", "cost", "quantity", "min_hr", "min_sr", "min_gr",
             "max_quantity", "road_floors", "road_fatalis", "store_level")
ROAD_TABS = ("Basic", "Gatherables", "HR1-4 materials", "HR5-7 materials", "Decorations", "Other", "G materials",
             "Limited", "Special")
# the shops the site's Sources pages list (hvmhfz_re tools/items/item_source_records.py SHOP_NAMES); type 10 = Road
SHOPS = {(5, 5): ("gcp-item-shop", "GCP"), (8, 5): ("diva-shop", "GCP"), (8, 7): ("diva-limited-shop", "GCP"),
         (9, 0): ("diva-coin-shop", "coins")}
# what each quest-file bundle changed, by the manifest's folder name (/root/work/<name>/bundle/manifest.tsv)
BUNDLES = {"zenith-gr-exotic": "Zenith quests need 100 more GR (17 Nov 2026)",
           "grp-gr900": "GRP quests need GR 900 (24 Nov 2026)",
           "golden-exp-gr900": "Golden Experience quests need GR 900",
           "exotic-rewards": "Exotic materials as G Exotic quest rewards (17 Nov 2026)",
           "orb-gr100": "Orb weapon quests need GR 100 (5 Dec 2026)"}
V132_NOTE = "client patch v1.32 weapon changes (28 Nov 2026)"
EQ_WHY = {"spheres": "client patch v1.19: Armour Sphere upgrades (9 Nov 2026)",
          "hiden": "client patch v1.32: cheaper Hiden armour (28 Nov 2026)"}


# ---------------------------------------------------------------------------------------------- formatting

def num(n):
    return "{:,}".format(n)


def shop_key(r):
    """(source id, currency) of a shop_items row, or None for a shop the site does not list."""
    if r["shop_type"] == 10:
        return ("road-shop-%d" % r["shop_id"], "RdP") if r["shop_id"] < len(ROAD_TABS) else None
    return SHOPS.get((r["shop_type"], r["shop_id"]))


def shop_text(r, cur):
    """'x10 for 300 RdP · GR 500+ · 1 White Fatalis kill' for a shop_items row (or a built-in row)."""
    qty = r.get("quantity") or 1
    out = ("x%s for " % num(qty) if qty > 1 else "") + "%s %s" % (num(r["cost"]), cur)
    gates = ["%s %s+" % (k[4:].upper(), num(r[k])) for k in ("min_hr", "min_sr", "min_gr") if (r.get(k) or 0) > 1]
    if r.get("road_floors"):
        gates.append("Road floor %s reached" % num(r["road_floors"]))
    if r.get("road_fatalis"):
        gates.append("%s White Fatalis kill%s" % (num(r["road_fatalis"]), "" if r["road_fatalis"] == 1 else "s"))
    if r.get("gate", 0) >= 6:
        gates.append("gate %d" % r["gate"])
    if r.get("max_quantity"):
        gates.append("limit %s" % num(r["max_quantity"]))
    return " · ".join([out] + gates)


def mats_value(mats, zenny, names):
    """A value of materials: [[item id, name, "x5"], ", ", ...] plus the zenny."""
    out = []
    for i, (item, qty) in enumerate(mats):
        if i:
            out.append(", ")
        out.append([item, names.get(item, "Item %d" % item), "x%s" % num(qty)])
    if zenny:
        out.append("%s%s z" % (" + " if mats else "", num(zenny)))
    return out or ["nothing"]


def item_ref(item, names, qty=""):
    return [item, names.get(item, "Item %d" % item), qty]


# ---------------------------------------------------------------------------------------------- the original step

def read_dump(path):
    """shop_items rows of a pg_restore -a -t shop_items text file (COPY ... FROM stdin)."""
    rows, cols = [], None
    for line in pathlib.Path(path).read_text(encoding="utf-8").splitlines():
        if line.startswith("COPY public.shop_items"):
            cols = line[line.index("(") + 1:line.index(")")].split(", ")
            continue
        if cols is not None:
            if line.startswith("\\."):
                break
            rows.append({k: int(v) for k, v in zip(cols, line.split("\t"))})
    if not rows:
        raise SystemExit("%s: no shop_items rows" % path)
    return rows


def road_builtin(buf):
    """The Road shop's built-in rows of a decoded mhfdat.bin (slot 0xb2c, 16-byte rows; hvmhfz_re
    tools/items/recipes.py road_shop): [shop id, item, quantity, price, gate, limit]."""
    u32 = lambda o: int.from_bytes(buf[o:o + 4], "little")
    out, p = [], u32(u32(0xB2C))
    while p + 16 <= len(buf) and u32(p):
        out.append([buf[p + 8], u32(p), int.from_bytes(buf[p + 10:p + 12], "little"), u32(p + 4), buf[p + 9],
                    u32(p + 12)])
        p += 16
    return out


def armour_make(uses):
    """{slot: {id: make rows}} of the armour pieces in an item_uses.json, as dev/make-use-data.py writes them."""
    out = {s: {} for s in ARMOUR}
    for r in uses["recipes"]:
        slot, tid = r["t"]
        if slot in out and r["sys"] == "smithy":
            frm = r.get("from", 0)
            out[slot].setdefault(str(tid), []).append(["u" if frm else "c", frm, r["mats"], r.get("zenny"),
                                                       r.get("note", "")])
    return out


def live_quest_sha(files):
    """{file name: sha256} of the live quest files on hunsterverse (ssh, read only)."""
    out = {}
    names = sorted(files)
    for i in range(0, len(names), 400):
        part = names[i:i + 400]
        cmd = "cd %s && sha256sum %s" % (QUEST_DIR, " ".join(part))
        res = subprocess.run(["ssh", "-o", "BatchMode=yes", "hunsterverse", cmd], capture_output=True, text=True)
        for line in res.stdout.splitlines():
            sha, name = line.split()
            out[name] = sha
    return out


def read_manifests(paths):
    """[(bundle name, rows)] of the manifest files, oldest first as given."""
    out = []
    for p in paths:
        p = pathlib.Path(p)
        name = p.parent.parent.name
        if name not in BUNDLES:
            raise SystemExit("%s: unknown bundle %r (add it to BUNDLES)" % (p, name))
        out.append((name, list(csv.DictReader(io.StringIO(p.read_text(encoding="utf-8")), delimiter="\t"))))
    return out


def live_bundles(manifests, live):
    """{bundle: set of quest ids} whose every file chain ends at the live file: each manifest row maps an old sha256
    to a new one; following the rows from a file's first old copy must end at the live copy, and every bundle on
    that path is live for that quest. A quest counts only when all its files agree."""
    steps = {}  # file -> [(bundle, old, new, row)]
    for name, rows in manifests:
        for r in rows:
            old = r.get("old_sha256") or r.get("old sha256")
            new = r.get("new_sha256") or r.get("new sha256")
            steps.setdefault(r["path"], []).append((name, old, new, r))
    by_quest = {}
    for path, chain in steps.items():
        quest = chain[0][3]["quest"]
        sha, used = chain[0][1], []
        for name, old, new, _r in chain:
            if old == sha:
                sha = new
                used.append(name)
        ok = live.get(path) == sha
        by_quest.setdefault(quest, []).append(set(used) if ok else None)
    out = {name: set() for name in BUNDLES}
    for quest, results in by_quest.items():
        if all(r is not None for r in results):
            for name in set.intersection(*results):
                out[name].add(int(quest))
    return out


def original(args):
    shops = [[r.get(k, 0) for k in SHOP_COLS] for r in read_dump(args.dump)]
    builtin = road_builtin(pathlib.Path(args.orig_dat).read_bytes())
    orig_make = armour_make(json.loads(pathlib.Path(args.orig_uses).read_text(encoding="utf-8")))
    live_make = armour_make(json.loads(pathlib.Path(args.live_uses).read_text(encoding="utf-8")))
    equipment = {s: {i: rows for i, rows in sorted(orig_make[s].items(), key=lambda kv: int(kv[0]))
                     if live_make[s].get(i) is not None and live_make[s][i] != rows} for s in ARMOUR}
    # which patch changed each piece: v1.29's recipes (before the v1.32 Hiden step, after the v1.19 spheres)
    mid_make = armour_make(json.loads(pathlib.Path(args.mid_uses).read_text(encoding="utf-8")))
    equipment_why = {}
    for s in ARMOUR:
        for i, rows in equipment[s].items():
            mid = mid_make[s].get(i)
            why = [w for w, changed in ((EQ_WHY["spheres"], mid != rows), (EQ_WHY["hiden"], mid != live_make[s][i]))
                   if changed]
            equipment_why.setdefault(" and ".join(why), {}).setdefault(s, []).append(int(i))

    manifests = read_manifests(args.manifest)
    files = {r["path"] for _n, rows in manifests for r in rows}
    live = live_quest_sha(files)
    if len(live) < len(files):
        raise SystemExit("hunsterverse answered for %d of %d quest files" % (len(live), len(files)))
    deployed = live_bundles(manifests, live)
    gates, added = {}, {}
    for name, rows in manifests:
        for r in rows:
            q = int(r["quest"])
            if q not in deployed[name]:
                continue
            if "old_rank" in r or "accept" in r:
                old = int(r["old_rank"] if "old_rank" in r else r["list"])
                gates.setdefault(str(q), {"gr": old, "why": []})
                if BUNDLES[name] not in gates[str(q)]["why"]:
                    gates[str(q)]["why"].append(BUNDLES[name])
            elif r.get("edit") in ("add", "before-dead"):  # a new reward group (exotic_rewards.py; both layouts)
                added.setdefault(str(q), {"items": [], "why": BUNDLES[name]})
                c = [int(x) for x in r["counts"].split(",")]
                entry = [int(r["item"]), "%d-%d" % (min(c), max(c)) if len(c) > 1 else str(c[0])]
                if entry not in added[str(q)]["items"]:
                    added[str(q)]["items"].append(entry)

    v132 = json.loads(V132.read_text(encoding="utf-8"))
    rewards = json.loads(pathlib.Path(args.rewards).read_text(encoding="utf-8"))["quests"]
    gems = set(v132["gems"])
    gem_rows = {}
    for q in v132["gemlessQuests"]:
        for g in (rewards.get(str(q)) or {}).get("rewards") or []:
            for e in g["entries"]:
                if e.get("item") in gems:
                    gem_rows.setdefault(str(q), []).append([e["item"], e.get("count", 1), e.get("chance")])

    out = {
        "_about": "Original values for dev/make-hv-values.py build (its 'original' step wrote this; see dev/"
                  "hunsterverse-values.md). shops: shop_items rows %s of the server database copy of 23 Oct 2026, "
                  "before any Hunsterverse change. builtin: the Road shop's built-in rows of the community client "
                  "[shop id, item, quantity, price, gate, limit]. equipment: the community client's make rows of "
                  "the armour pieces whose make rows differ in the live patch, as data/equipment. questGates: the "
                  "original rank word (GR) of the quests a deployed bundle changed. questAdded: reward entries a "
                  "deployed bundle added [item, count]. questGems: the upgrade gem entries of the quests v1.32 "
                  "takes them out of [item, count, chance %%]." % (list(SHOP_COLS),),
        "source": {"dump": pathlib.Path(args.dump).name,
                   "origDat": hashlib.sha256(pathlib.Path(args.orig_dat).read_bytes()).hexdigest()[:16],
                   "origUses": hashlib.sha256(pathlib.Path(args.orig_uses).read_bytes()).hexdigest()[:16],
                   "liveUses": json.loads(pathlib.Path(args.live_uses).read_text(encoding="utf-8")).get(
                       "mhfdat_sha256", "")[:16],
                   "bundles": {n: len(deployed[n]) for n, _r in manifests}},
        "shops": shops, "builtin": builtin, "equipment": equipment, "equipmentWhy": equipment_why,
        "questGates": dict(sorted(gates.items(), key=lambda kv: int(kv[0]))),
        "questAdded": dict(sorted(added.items(), key=lambda kv: int(kv[0]))),
        "questGems": gem_rows,
    }
    ORIGINAL.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print("wrote %s: %d shop rows, %d built-in rows, %d pieces, %d quest gates, %d quests with added rewards; "
          "bundles live: %s" % (ORIGINAL.relative_to(ROOT), len(shops), len(builtin),
                                sum(len(v) for v in equipment.values()), len(gates), len(added),
                                ", ".join("%s %d" % (n, len(deployed[n])) for n, _r in manifests)))


# ---------------------------------------------------------------------------------------------- the build step

def load(path):
    return json.loads(pathlib.Path(path).read_text(encoding="utf-8"))


def change(what, hv, orig, href=None, note=None):
    c = {"what": what, "hv": hv if isinstance(hv, list) else [hv], "orig": orig if isinstance(orig, list) else [orig]}
    if href:
        c["href"] = href
    if note:
        c["note"] = note
    return c


def shop_changes(orig_rows, live_rows, v132, builtin_orig, site_sources, names, src_names):
    """[(item id, source id, change for the item page, change for the source page)] of every shop row that differs."""
    hidden = {r["id"] for r in v132["shopHidden"]}
    prices = {r["id"]: r["newPrice"] for r in v132["shopPrices"]}
    orig = {r["id"]: r for r in orig_rows if shop_key(r)}
    live = {}
    for r in live_rows:
        if not shop_key(r) or r["id"] in hidden:
            continue
        live[r["id"]] = dict(r, cost=prices.get(r["id"], r["cost"]))
    fields = [k for k in SHOP_COLS if k not in ("id", "store_level")]
    out = []

    def add(item, src, hv, og, note=None):
        out.append((item, src,
                    change(src_names.get(src, src), hv, og, "/source.html?id=" + src, note),
                    change(names.get(item, "Item %d" % item), hv, og, "/item.html?id=%d" % item, note)))

    for rid in sorted(set(orig) | set(live)):
        o, n = orig.get(rid), live.get(rid)
        if o and n and all(o.get(k, 0) == n.get(k, 0) for k in fields):
            continue
        if o and n and o["item_id"] == n["item_id"]:
            (src, cur), (osrc, ocur) = shop_key(n), shop_key(o)
            hv, og = shop_text(n, cur), shop_text(o, ocur)
            if hv == og and osrc == src:
                # shop_text leaves out GR 1 (the default of almost every row); 0 against 1 is still a change:
                # GR 1 keeps the row from hunters who are not in G Rank yet
                if (o.get("min_gr") or 0) == (n.get("min_gr") or 0):
                    continue
                hv += " · GR 1+" if n.get("min_gr") else " · no G Rank needed"
                og += " · GR 1+" if o.get("min_gr") else " · no G Rank needed"
            og += "" if osrc == src else " (%s)" % src_names.get(osrc, osrc)
            add(n["item_id"], src, hv, og)
            continue
        if o:
            src, cur = shop_key(o)
            why = "Not sold here (Sky Corridor only since client patch v1.32)" if rid in hidden \
                else "Not sold here any more"
            add(o["item_id"], src, why, shop_text(o, cur), V132_NOTE if rid in hidden else None)
        if n:
            src, cur = shop_key(n)
            add(n["item_id"], src, shop_text(n, cur), "Not in this shop")
    # the client's built-in Road rows: the community client's against the live patch's (data/sources builtin rows)
    live_builtin = {}
    for sid, rows in site_sources.items():
        for r in rows:
            if r.get("builtin"):
                live_builtin[(sid, r["item"], r.get("qty", 1))] = r
    for shop_id, item, qty, price, gate, limit in builtin_orig:
        sid = "road-shop-%d" % shop_id
        key = (sid, item, qty or 1)
        o = {"quantity": qty or 1, "cost": price, "gate": gate}
        n = live_builtin.get(key)
        if n is None:
            add(item, sid, "Not sold here (Sky Corridor only since client patch v1.32)", shop_text(o, "RdP"),
                V132_NOTE)
        elif n.get("price") != price:
            add(item, sid, shop_text({"quantity": qty or 1, "cost": n["price"]}, "RdP"), shop_text(o, "RdP"))
    return out


def rank_text(rank_need):
    return rank_need or "none"


def quest_changes(orig, quests, v132, names):
    """{quest id: [changes]} and [(item, change)] for the item pages."""
    by_quest, by_item = {}, []
    qname = {q["id"]: q["name"] for q in quests}
    rank_need = {q["id"]: q.get("rankNeed") for q in quests}
    for q, g in orig["questGates"].items():
        q = int(q)
        if q not in rank_need:
            continue
        old = "GR %d" % g["gr"]
        now = rank_text(rank_need[q])
        if now != "GR %d" % g["gr"]:
            by_quest.setdefault(q, []).append(change("Rank needed", now, old, note="; ".join(g["why"])))
    for q, a in orig["questAdded"].items():
        q = int(q)
        if q not in qname:
            continue
        hv = ["Every clear also pays "]
        for i, (item, count) in enumerate(a["items"]):
            if i:
                hv.append(", ")
            hv.append(item_ref(item, names, count))
        og = ["No "] + [item_ref(item, names) for item, _c in a["items"][:1]] + [" in the rewards"]
        by_quest.setdefault(q, []).append(change("Rewards", hv, og, note=a["why"]))
        for item, count in a["items"]:
            by_item.append((item, change(qname[q], "Quest reward: %s every clear" % count,
                                         "Not a reward of this quest", "/quest.html?id=%d" % q, a["why"])))
    for q, stacks in v132["carveRewards"].items():
        q = int(q)
        if q not in qname:
            continue
        total = {}
        for item, count in stacks:
            total[item] = total.get(item, 0) + count
        hv = ["Every clear also pays "]
        for i, (item, count) in enumerate(sorted(total.items())):
            if i:
                hv.append(", ")
            hv.append(item_ref(item, names, "x%d" % count))
        by_quest.setdefault(q, []).append(change("Rewards", hv, "No every-clear stack (only the reward draws)",
                                                 note=V132_NOTE))
        for item, count in total.items():
            by_item.append((item, change(qname[q], "Quest reward: x%d every clear" % count,
                                         "Only from the reward draws, if at all", "/quest.html?id=%d" % q,
                                         V132_NOTE)))
    for q, rows in orig["questGems"].items():
        q = int(q)
        if q not in qname:
            continue
        og = []
        for i, (item, count, chance) in enumerate(rows):
            if i:
                og.append(", ")
            og.append(item_ref(item, names, "x%d (%s%%)" % (count, ("%.2f" % chance).rstrip("0").rstrip("."))))
        by_quest.setdefault(q, []).append(change(
            "Rewards", "No Courage, Glittering or Divine Gem: those come only from the Sky Corridor; their chance "
                       "goes to the group's most likely reward", og, note=V132_NOTE))
        for item, count, chance in rows:
            by_item.append((item, change(qname[q], "Not a reward of this quest (Sky Corridor only)",
                                         "Quest reward: x%d (%s%% a draw)"
                                         % (count, ("%.2f" % chance).rstrip("0").rstrip(".")),
                                         "/quest.html?id=%d" % q, V132_NOTE)))
    return by_quest, by_item


def equipment_changes(orig, names):
    """{slot: {id: [changes]}} of the armour pieces whose make rows differ, and {item: [live count, original count]}
    of the materials they use."""
    out, uses = {}, {}
    why_of = {(slot, str(i)): why for why, slots in orig.get("equipmentWhy", {}).items()
              for slot, ids in slots.items() for i in ids}
    for slot in ARMOUR:
        chunks = {}
        for path in sorted((DATA / "equipment" / slot).glob("[0-9]*.json")):
            chunks.update(load(path)["eq"])
        for pid, orows in orig["equipment"][slot].items():
            live = (chunks.get(pid) or {}).get("make")
            if live is None:
                continue
            key = lambda rows: sorted(json.dumps(r[:4]) for r in rows)
            if key(live) == key(orows):
                continue
            hv, og = [], []
            for rows, val in ((live, hv), (orows, og)):
                for j, r in enumerate(sorted(rows, key=lambda r: r[1])):
                    if j:
                        val.append(" · or ")
                    val.extend(mats_value(r[2], r[3], names))
            out.setdefault(slot, {})[pid] = [change("Materials to make it", hv, og,
                                                    note=why_of.get((slot, pid)) or " and ".join(EQ_WHY.values()))]
            for rows, at in ((live, 0), (orows, 1)):
                for r in rows:
                    for item, _q in r[2]:
                        uses.setdefault(item, [0, 0])[at] += 1
    return out, uses


def build(args):
    orig = load(ORIGINAL)
    v132 = load(V132)
    names = {r[0]: r[1] for r in load(DATA / "items" / "index.json")["items"]}
    src_index = load(DATA / "sources" / "index.json")
    src_names = {s[0]: s[1] for s in src_index["sources"]}
    site_sources = {}
    for path in sorted((DATA / "sources").glob("road-shop-*.json")):
        site_sources[path.stem] = load(path)["rows"]
    if not pathlib.Path(args.db).exists():
        raise SystemExit("%s: no live snapshot (sources-auto writes it; --db)" % args.db)
    db = load(args.db)
    orig_rows = [dict(zip(SHOP_COLS, r)) for r in orig["shops"]]

    items, sources, quests_out = {}, {}, {}
    for item, src, for_item, for_src in shop_changes(orig_rows, db["shop_items"], v132, orig["builtin"],
                                                     site_sources, names, src_names):
        items.setdefault(item, []).append(for_item)
        sources.setdefault(src, []).append(for_src)
    by_quest, by_item = quest_changes(orig, load(DATA / "quests.json")["quests"], v132, names)
    for item, c in by_item:
        items.setdefault(item, []).append(c)
    equipment, uses = equipment_changes(orig, names)
    for item, (now, before) in sorted(uses.items()):
        items.setdefault(item, []).append(change(
            "Used to make armour",
            "Used in %s armour recipe%s, with our server's amounts (the list below)" % (num(now), "" if now == 1 else "s"),
            "Used in %s armour recipe%s; each armour piece's page keeps its original amounts"
            % (num(before), "" if before == 1 else "s"),
            note="client patch v1.19 (Armour Sphere upgrades) and v1.32 (cheaper Hiden armour)"))

    files = {}
    for item, cs in items.items():
        files.setdefault("items/%d.json" % (item // CHUNK), {})[str(item)] = cs
    files["sources.json"] = {k: sources[k] for k in sorted(sources)}
    files["quests.json"] = {str(k): by_quest[k] for k in sorted(by_quest)}
    for slot, pieces in equipment.items():
        for pid, cs in pieces.items():
            files.setdefault("equipment/%s/%d.json" % (slot, int(pid) // CHUNK), {})[pid] = cs
    files["index.json"] = {
        "_about": "Hunsterverse Z values next to the original game's, written by dev/make-hv-values.py from dev/"
                  "hv-original.json and the live data (dev/hunsterverse-values.md). Each entry is a list of changes "
                  "{what, hv, orig, href?, note?}; hv and orig are lists of text and [item id or null, name, "
                  "quantity] links. items/<id // 1024>.json, sources.json, quests.json, equipment/<slot>/"
                  "<id // 1024>.json.",
        "shopSnapshot": db.get("taken_at", "")[:16],
        "counts": {"items": len(items), "sources": len(sources), "quests": len(by_quest),
                   "equipment": sum(len(v) for v in equipment.values()),
                   "shopRows": sum(len(v) for v in sources.values())}}
    text = {k: json.dumps(v, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n"
            for k, v in files.items()}
    old = {str(p.relative_to(OUT)): p.read_text(encoding="utf-8") for p in OUT.rglob("*.json")} if OUT.exists() else {}
    # the snapshot time alone does not make a change
    same = {k for k in text if k != "index.json" and old.get(k) == text[k]}
    idx_same = old.get("index.json") is not None and \
        json.loads(old["index.json"])["counts"] == files["index.json"]["counts"]
    changed = sorted(set(text) - same - ({"index.json"} if idx_same else set())) + sorted(set(old) - set(text))
    if args.check:
        print("data/hv: %s" % ("up to date" if not changed else "%d file(s) would change: %s"
                               % (len(changed), ", ".join(changed[:8]))))
        return 1 if changed else 0
    if changed:
        if OUT.exists():
            shutil.rmtree(OUT)
        for k, t in text.items():
            p = OUT / k
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(t, encoding="utf-8")
    c = files["index.json"]["counts"]
    print("data/hv: %d items, %d sources (%d shop rows), %d quests, %d armour pieces; %d file(s) changed"
          % (c["items"], c["sources"], c["shopRows"], c["quests"], c["equipment"], len(changed)))
    return 0


def self_test():
    """The rules on made-up rows (run by dev/check-hv-values.js)."""
    problems = []

    def eq(got, want, what):
        if got != want:
            problems.append("%s: %r, want %r" % (what, got, want))

    row = {"shop_type": 10, "shop_id": 4, "id": 1, "item_id": 9254, "cost": 25000, "quantity": 1, "min_gr": 500}
    eq(shop_text(row, "RdP"), "25,000 RdP · GR 500+", "price and GR gate")
    eq(shop_text(dict(row, quantity=10, cost=300, min_gr=1), "RdP"), "x10 for 300 RdP", "quantity, GR 1 is no gate")
    eq(shop_text(dict(row, min_gr=0, road_fatalis=1, road_floors=80), "RdP"),
       "25,000 RdP · Road floor 80 reached · 1 White Fatalis kill", "Road gates")
    eq(shop_key(row), ("road-shop-4", "RdP"), "Road tab source")
    eq(shop_key(dict(row, shop_type=5, shop_id=5)), ("gcp-item-shop", "GCP"), "GCP shop source")
    eq(shop_key(dict(row, shop_type=7, shop_id=0)), None, "a shop the site does not list")
    # the bundle chain: A then B on one file, live = B's result -> both live; a bundle never deployed -> not live
    m = [("zenith-gr-exotic", [{"path": "1d0.bin", "quest": "1", "old_sha256": "a", "new_sha256": "b"},
                               {"path": "2d0.bin", "quest": "2", "old_sha256": "x", "new_sha256": "y"}]),
         ("grp-gr900", [{"path": "1d0.bin", "quest": "1", "old_sha256": "b", "new_sha256": "c"}]),
         ("golden-exp-gr900", [{"path": "3d0.bin", "quest": "3", "old_sha256": "p", "new_sha256": "q"},
                               {"path": "3d1.bin", "quest": "3", "old_sha256": "p", "new_sha256": "q"}])]
    live = live_bundles(m, {"1d0.bin": "c", "2d0.bin": "x", "3d0.bin": "q", "3d1.bin": "p"})
    eq(sorted(live["zenith-gr-exotic"]), [1], "chained bundle live, undeployed file not")
    eq(sorted(live["grp-gr900"]), [1], "second bundle of the chain")
    eq(sorted(live["golden-exp-gr900"]), [], "a quest counts only when all its files are live")
    v132 = {"shopHidden": [{"id": 2}], "shopPrices": [{"id": 3, "newPrice": 65000}]}
    orig = [dict(row, id=1), dict(row, id=2, item_id=11159), dict(row, id=3, item_id=11162, cost=1000)]
    live_rows = [dict(row, id=1), dict(row, id=2, item_id=11159), dict(row, id=3, item_id=11162, cost=1000),
                 dict(row, id=4, item_id=5, cost=10)]
    got = shop_changes(orig, live_rows, v132, [], {}, {}, {})
    eq([(c[0], c[3]["hv"][0], c[3]["orig"][0]) for c in got],
       [(11159, "Not sold here (Sky Corridor only since client patch v1.32)", "25,000 RdP · GR 500+"),
        (11162, "65,000 RdP · GR 500+", "1,000 RdP · GR 500+"), (5, "10 RdP · GR 500+", "Not in this shop")],
       "hidden, repriced, added rows; the unchanged row left out")
    print("self-test: %s" % ("OK" if not problems else "%d problem(s)" % len(problems)))
    for p in problems:
        print("  " + p)
    return 1 if problems else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("step", nargs="?", default="build", choices=("build", "original"))
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--db", default=str(DB))
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--dump")
    ap.add_argument("--orig-dat")
    ap.add_argument("--orig-uses")
    ap.add_argument("--live-uses", default="/var/lib/sources-auto/work/out/item_uses.json")
    ap.add_argument("--mid-uses", default="/root/mhfz/hvmhfz_re/data/item_uses.json",
                    help="item_uses.json of client patch v1.29 (between the two armour steps), for each piece's reason")
    ap.add_argument("--rewards", default="/root/work/monster-data/out/quest_rewards.json")
    ap.add_argument("--manifest", nargs="*", default=[])
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    if args.step == "original":
        missing = [k for k in ("dump", "orig_dat", "orig_uses") if not getattr(args, k)] + \
            ([] if args.manifest else ["manifest"])
        if missing:
            ap.error("original needs --%s" % ", --".join(m.replace("_", "-") for m in missing))
        original(args)
        return 0
    return build(args)


if __name__ == "__main__":
    sys.exit(main())
