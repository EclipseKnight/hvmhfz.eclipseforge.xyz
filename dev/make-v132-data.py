#!/usr/bin/env python3
"""Writes dev/weapon-progression-v132.json: what client patch v1.32's weapon progression changes in the item sources.

Since 28 Nov 2026 every player is on client patch v1.32, and Erupe's weapon progression (branch wp-server,
docs/hvmhfz-weapon-progression.md there; the project's docs/weapon-progression.md) serves a v1.32 session other
shop rows, Sky Corridor tables and quest rewards than the database and the quest files on disk hold. The item
sources (dev/make-source-data.py), the quest rewards (dev/make-monster-data.py) and the Tower weapons page
(dev/make-tower-weapons.py) read this file to show what a v1.32 player gets. Read, never guessed:

  - Erupe at --ref (exported with git archive into a temporary folder, the checkout is not touched): a Go test
    dropped into that copy prints what a gated session is served: the Sky Corridor treasure tables 4005, 4006,
    4007 and 4202 of blocks (Districts) 1-4 (skyTowerTables, skyDistrictRows with ExtraDistricts, then
    weaponProgressionSkyRows), the hidden shop rows and new Road prices (shop_weapon_progression.go), the carve
    quests' new stacks and the event quests that lose the upgrade gems (quest_weapon_progression.go);
  - the shop_items rows of those ids from a read-only live snapshot (sources-auto's db.json), to know each row's
    shop, item and quantity as the item sources name them;
  - the main table's draws a clear from hvmhfz_re tools/translate/dll_tower_main_draws.py (the patch's extra
    picks, docs/weapon-progression-client.md section 2); table 4007's 7.69 draws a kill clear from
    tools/translate/dll_tower_draws.py (part 134).

  python3 dev/make-v132-data.py [--erupe /root/mhfz/Erupe] [--ref wp-server] [--re /root/mhfz/hvmhfz_re]
                                [--db /var/lib/sources-auto/work/snap/db.json]

Then: dev/make-monster-data.py (or keep its other output), dev/make-item-data.py --offline,
dev/make-source-data.py and dev/make-tower-weapons.py.
"""
import argparse
import json
import pathlib
import subprocess
import sys
import tarfile
import io
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "dev" / "weapon-progression-v132.json"
GO = "/usr/local/go/bin/go"
EXTRA_KILL_DRAWS = 7.69   # table 4007, kill clears only (hvmhfz_re tools/translate/dll_tower_draws.py, part 134)
TABLES = (4005, 4006, 4007, 4202)

GO_TEST = r'''package channelserver

import (
	"encoding/json"
	"fmt"
	"sort"
	"testing"
	"time"

	_config "erupe-ce/config"
)

// Written by the website's dev/make-v132-data.py into a throwaway copy of Erupe.
func TestSiteV132Dump(t *testing.T) {
	var rows []PaperData
	for _, typ := range []uint32{4, 6} {
		var r []PaperData
		if typ == 4 {
			r = skyTowerTables()
		}
		r = skyDistrictRows(typ, r, time.Unix(0, 0), _config.SkyCorridorOptions{}, true)
		rows = append(rows, weaponProgressionSkyRows(r)...)
	}
	sky := [][]int{}
	for _, r := range rows {
		if r.Unk0 >= 4005 && r.Unk0 <= 4202 {
			sky = append(sky, []int{int(r.Unk0), int(r.Unk1), int(r.Unk3), int(r.Unk4), int(r.Unk5)})
		}
	}
	hidden := []int{}
	for id := range wpShopHidden {
		hidden = append(hidden, int(id))
	}
	sort.Ints(hidden)
	prices := map[string]int{}
	for id, p := range wpShopPrices {
		prices[fmt.Sprint(id)] = int(p)
	}
	carve := map[string][][]int{}
	for q, items := range wpCarveRewards {
		for _, it := range items {
			carve[fmt.Sprint(q)] = append(carve[fmt.Sprint(q)], []int{int(it.Item), int(it.Count)})
		}
	}
	gemless := []int{}
	for q := range wpGemlessQuests {
		gemless = append(gemless, q)
	}
	sort.Ints(gemless)
	gems := []int{}
	for g := range wpTowerUpgradeGems {
		gems = append(gems, int(g))
	}
	sort.Ints(gems)
	out, _ := json.Marshal(map[string]interface{}{"sky": sky, "hidden": hidden, "prices": prices,
		"carve": carve, "gemless": gemless, "gems": gems})
	fmt.Printf("SITEV132 %s\n", out)
}
'''


def erupe_dump(erupe, ref):
    head = subprocess.run(["git", "-C", erupe, "rev-parse", "--short", ref], capture_output=True, text=True,
                          check=True).stdout.strip()
    with tempfile.TemporaryDirectory() as tmp:
        tar = subprocess.run(["git", "-C", erupe, "archive", ref], capture_output=True, check=True).stdout
        with tarfile.open(fileobj=io.BytesIO(tar)) as t:
            t.extractall(tmp, filter="data")
        pkg = pathlib.Path(tmp) / "server" / "channelserver"
        (pkg / "zz_site_v132_test.go").write_text(GO_TEST)
        res = subprocess.run([GO, "test", "-count=1", "-v", "-run", "^TestSiteV132Dump$", "."], cwd=pkg,
                             capture_output=True, text=True)
        line = next((l for l in res.stdout.splitlines() if l.startswith("SITEV132 ")), None)
        if res.returncode or line is None:
            sys.exit("the Erupe dump failed:\n" + res.stdout[-3000:] + res.stderr[-3000:])
    return head, json.loads(line[len("SITEV132 "):])


def shop_src(r):
    """The item sources' id of a shop_items row's shop (hvmhfz_re tools/items/item_source_records.py shop_row)."""
    if r["shop_type"] == 10:
        return "road-shop-%d" % r["shop_id"]
    return {(5, 5): "gcp-item-shop"}.get((r["shop_type"], r["shop_id"]), "shop-%d-%d" % (r["shop_type"], r["shop_id"]))


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--erupe", default="/root/mhfz/Erupe")
    ap.add_argument("--ref", default="wp-server")
    ap.add_argument("--re", default="/root/mhfz/hvmhfz_re")
    ap.add_argument("--db", default="/var/lib/sources-auto/work/snap/db.json")
    args = ap.parse_args(argv)

    head, dump = erupe_dump(args.erupe, args.ref)
    db = json.loads(pathlib.Path(args.db).read_text(encoding="utf-8"))
    shop = {r["id"]: r for r in db["shop_items"]}
    missing = [i for i in dump["hidden"] + [int(k) for k in dump["prices"]] if i not in shop]
    if missing:
        sys.exit("shop_items ids not in the snapshot: %s" % missing)

    def row(i):
        r = shop[i]
        return {"id": i, "src": shop_src(r), "item": r["item_id"], "qty": r["quantity"] or 1, "price": r["cost"]}

    sys.path.insert(0, str(pathlib.Path(args.re) / "tools" / "translate"))
    sys.dont_write_bytecode = True
    import dll_tower_main_draws as D
    avg = D.averages(*D.extras())
    re_head = subprocess.run(["git", "-C", args.re, "rev-parse", "--short", "HEAD"], capture_output=True,
                             text=True).stdout.strip()

    sky = {}
    for table, block, item, qty, weight in dump["sky"]:
        if table in TABLES:
            sky.setdefault(str(block), {}).setdefault(str(table), []).append([item, qty, weight])
    for b, tables in sky.items():
        for t, rows in tables.items():
            if sum(r[2] for r in rows) != 10000:
                sys.exit("District %s table %s: weights sum to %d, not 10,000" % (b, t, sum(r[2] for r in rows)))
    if sorted(sky) != ["1", "2", "3", "4"]:
        sys.exit("expected the tables of Districts 1-4, got %s" % sorted(sky))

    doc = {
        "_about": "What client patch v1.32's weapon progression serves (Erupe wp-server, "
                  "docs/hvmhfz-weapon-progression.md), written by dev/make-v132-data.py; read by "
                  "dev/make-source-data.py, dev/make-monster-data.py and dev/make-tower-weapons.py. sky: per District "
                  "(block) the treasure tables the server sends, [item, qty, weight] (weights sum to 10,000 a "
                  "table; 4005 full map, 4006 short map, 4007 and 4202 extra tables). draws: the main table's "
                  "average draws a clear by pass row (0-1 with a Duremudira kill: short map, full map; 2-4 without, "
                  "by the floor reached), the kill and no-kill means, and table 4007's draws a kill clear. "
                  "shopHidden: shop rows a v1.32 player does not see (a purchase is refused); shopPrices: Road rows "
                  "with a new price. carveRewards: stacks the Raviente carve quests pay on every clear; "
                  "gemlessQuests: event quests whose Courage / Glittering / Divine Gem entries go (their chance to "
                  "the group's heaviest entry left).",
        "source": {"erupe": "%s %s" % (args.ref, head), "hvmhfz_re": re_head,
                   "shopItems": "live snapshot %s" % (db.get("taken_at") or "")[:16],
                   "script": "dev/make-v132-data.py"},
        "since": "v1.32",
        "draws": {"rows": [round(avg[r], 2) for r in sorted(avg)],
                  "kill": round(sum(avg[r] for r in D.KILL_ROWS) / len(D.KILL_ROWS), 2),
                  "noKill": round(sum(avg[r] for r in D.NO_KILL_ROWS) / len(D.NO_KILL_ROWS), 2),
                  "extraKill": EXTRA_KILL_DRAWS},
        "sky": {b: sky[b] for b in sorted(sky)},
        "shopHidden": [row(i) for i in dump["hidden"]],
        "shopPrices": [dict(row(int(i)), newPrice=p) for i, p in sorted(dump["prices"].items(), key=lambda kv: int(kv[0]))],
        "carveRewards": {q: dump["carve"][q] for q in sorted(dump["carve"])},
        "gemlessQuests": dump["gemless"],
        "gems": dump["gems"],
    }
    OUT.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print("wrote %s: Erupe %s, %d hidden shop rows, %d new prices, %d sky tables, draws %s / %s"
          % (OUT.relative_to(ROOT), head, len(doc["shopHidden"]), len(doc["shopPrices"]),
             sum(len(t) for t in sky.values()), doc["draws"]["kill"], doc["draws"]["noKill"]))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
