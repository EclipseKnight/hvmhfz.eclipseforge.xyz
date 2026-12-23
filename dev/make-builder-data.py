#!/usr/bin/env python3
"""Writes the lookup tables the Quest builder needs and the site cannot derive by itself.

  python3 dev/make-builder-data.py --dll <mhfo-hd.dll> --dat <mhfdat.bin, decompressed>

--dll       the client's mhfo-hd.dll (the unpacked one from the owner's client; it is never copied here).
            Writes data/map-areas.json: per map id, the ids of its areas, in the client's own order (the
            first is the area a quest starts in). The client keeps a u16 count per map at 0x11864828 and a
            pointer to a u16 list per map at 0x11a3fa28 (hvmhfz_re docs/quest-files.md, header +0x24). Areas
            the old file listed (start areas seen in quests) that the client list lacks are kept at the end.
(data/item-icons.json, item id -> the game's icon, is no longer written here: it comes from the client with
the icons themselves, hvmhfz_re tools/icons/game_icons.py; see README "Game icons".)

--dat       the English client's dat/mhfdat.bin, decompressed (e.g. `mono ReFrontier.exe mhfdat.bin`; the patch's file,
            never copied here). Rewrites the names in data/item-ids.json with the game's own: the client keeps a
            pointer at 0x100 to a table of one pointer per item id to its cp932 name. dev/item_names.py says which
            names stay ours (the client's still Japanese, a placeholder, only other punctuation, or a name kept on
            purpose in dev/item-names-keep.tsv). Run it after every client patch that changes item names, on the
            decoded file of the current stable patch (sources-auto keeps one: /var/lib/sources-auto/work/client/
            mhfdat.bin), then the scripts README.md "Item names" lists; dev/check-item-names.py fails until then.
--check     with --dat: change nothing, exit 1 when a name would change.

Any of the options may be given alone. Only the standard library is used.
"""
import argparse
import json
import os
import struct
import sys

import item_names as item_names_rules  # dev/item_names.py: which name an item shows

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COUNTS = 0x11864828
LISTS = 0x11a3fa28


def pe_reader(data):
    pe = struct.unpack_from("<I", data, 0x3C)[0]
    sections = struct.unpack_from("<H", data, pe + 6)[0]
    optional = struct.unpack_from("<H", data, pe + 20)[0]
    base = struct.unpack_from("<I", data, pe + 24 + 28)[0]
    table = []
    for i in range(sections):
        _, vsize, vaddr, rsize, raddr = struct.unpack_from("<8sIIII", data, pe + 24 + optional + i * 40)
        table.append((vaddr, vsize, raddr, rsize))

    def offset(address):
        rva = address - base
        for vaddr, vsize, raddr, rsize in table:
            if vaddr <= rva < vaddr + rsize:
                return raddr + rva - vaddr
        return None

    return offset


def map_areas(dll):
    data = open(dll, "rb").read()
    offset = pe_reader(data)
    counts, lists = offset(COUNTS), offset(LISTS)
    if counts is None or lists is None:
        sys.exit("the area tables are not where this script expects them: is this the unpacked mhfo-hd.dll?")
    result = {}
    for map_id in range(1, 256):
        count = struct.unpack_from("<H", data, counts + 2 * map_id)[0]
        at = offset(struct.unpack_from("<I", data, lists + 4 * map_id)[0])
        if at is None or count == 0 or count > 64:
            break
        result[str(map_id)] = [struct.unpack_from("<H", data, at + 2 * i)[0] for i in range(count)]
    path = os.path.join(ROOT, "data", "map-areas.json")
    try:
        old = json.load(open(path))
    except (OSError, ValueError):
        old = {}
    for key, areas in old.items():
        merged = result.setdefault(key, [])
        merged.extend(a for a in areas if a not in merged)
    ordered = {key: result[key] for key in sorted(result, key=int)}
    with open(path, "w") as out:
        json.dump(ordered, out, separators=(",", ":"))
        out.write("\n")
    print("data/map-areas.json: %d maps, %d areas" % (len(ordered), sum(len(v) for v in ordered.values())))


def item_names(dat, check=False):
    """Writes the client's item names into data/item-ids.json; returns how many change."""
    game = item_names_rules.client_names(open(dat, "rb").read())
    path = os.path.join(ROOT, "data", "item-ids.json")
    names = json.load(open(path, encoding="utf-8"))
    keep = item_names_rules.load_keep()
    taken, kept = 0, {}
    for key, current in names.items():
        item = int(key)
        if item == 0:
            continue  # "None", the empty slot
        if item not in game:
            sys.exit("item %d: no name in the file: is this the decompressed mhfdat.bin?" % item)
        name, why = item_names_rules.choose(item, game[item], current, keep)
        if why:
            kept[why] = kept.get(why, 0) + 1
        elif name != current:
            print("%d\t%s\t%s" % (item, current, name))
            names[key] = name
            taken += 1
    if taken and not check:
        with open(path, "w", encoding="utf-8") as out:
            json.dump(names, out, ensure_ascii=False, separators=(",", ":"))
    print("data/item-ids.json: %d names, %d %s to the game's; kept: %s" % (
        len(names), taken, "would change" if check else "changed",
        ", ".join("%d %s" % (n, why) for why, n in sorted(kept.items())) or "none"))
    return taken


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--dll")
    parser.add_argument("--dat")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if not args.dll and not args.dat:
        parser.error("give --dll, --dat or both")
    if args.dll:
        map_areas(args.dll)
    if args.dat:
        if item_names(args.dat, args.check) and args.check:
            sys.exit(1)


if __name__ == "__main__":
    main()
