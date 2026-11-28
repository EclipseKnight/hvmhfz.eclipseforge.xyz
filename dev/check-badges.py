#!/usr/bin/env python3
"""Checks the badge art (dev/make-badges.py, design hvmhfz_re docs/bounties.md 7.1):

  - every badge in dev/badges/badges.tsv has its files in assets/badges, each tier it can reach, both sizes
    (<name>.png 64 x 64 and <name>@2x.png 128 x 128), and every file in assets/badges is one of them;
  - each icon the list names exists; each name in dev/badges/hand-made.txt is a badge file;
  - js/badges.js's ART table is the one the script writes from the list;
  - the art is the script's output: a fresh run into a temporary folder gives the same bytes (hand-made files skipped);
  - the lists it covers: every badge of the API's v1 seed (hvmhfz_rest_api src/main/resources/bounties/badges.tsv)
    with the same tier, and every badge of the milestones v2 doc (docs/bounty-milestones.md) with the tiers of its
    steps; each is skipped, and says so, when the file is not on this machine (--api-tsv, --milestones).

Prints the total size of assets/badges. Usage: python3 dev/check-badges.py   (exit code 0 = all good, 1 = problems)
"""
import argparse
import importlib.util
import pathlib
import re
import sys
import tempfile

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("make_badges", ROOT / "dev" / "make-badges.py")
mb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mb)

API_TSV = pathlib.Path("/root/mhfz/hvmhfz_rest_api/src/main/resources/bounties/badges.tsv")
MILESTONES = pathlib.Path("/root/mhfz/docs/bounty-milestones.md")
LETTERS = {"B": 1, "S": 2, "G": 3, "F": 4}


def v1_seed(path):
    """code -> tier from the API's seed."""
    out = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("#") or line.startswith("code\t") or not line.strip():
            continue
        cols = line.split("\t")
        out[cols[0]] = int(cols[2])
    return out


def v2_doc(path):
    """badge name -> set of tiers, from the doc's three tables (laddered, single, hidden). The name is the
    first column up to a colon ("Speedrunner: any quest ..." -> "Speedrunner")."""
    out, current, table = {}, None, None
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("## "):
            table = line[3:].split(" (")[0].strip()
            current = None
            continue
        if table not in ("Laddered badges", "Single badges", "Hidden badges") or not line.startswith("|"):
            continue
        cols = [c.strip() for c in line.strip().strip("|").split("|")]
        if cols[0] == "Badge" or re.fullmatch(r"-+", cols[0]):
            continue
        letter = cols[2] if table == "Laddered badges" else cols[1]
        if cols[0]:
            current = cols[0].split(":")[0].strip()
            out.setdefault(current, set())
        if current and letter in LETTERS:
            out[current].add(LETTERS[letter])
    return out


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--api-tsv", type=pathlib.Path, default=API_TSV)
    ap.add_argument("--milestones", type=pathlib.Path, default=MILESTONES)
    args = ap.parse_args(argv)
    problems, notes = [], []
    badges = mb.read_list()
    names = mb.expected(badges)
    keep = mb.hand_made()

    # files: each expected one in both sizes, nothing else
    folder = mb.OUT
    have = {p.name for p in folder.glob("*")} if folder.is_dir() else set()
    want = set()
    for n in names:
        for suffix, size in mb.SIZES.items():
            f = f"{n}{suffix}.png"
            want.add(f)
            if f not in have:
                problems.append(f"assets/badges/{f} is missing")
                continue
            with Image.open(folder / f) as im:
                if im.size != (size, size):
                    problems.append(f"assets/badges/{f} is {im.size[0]} x {im.size[1]}, not {size} x {size}")
    for f in sorted(have - want):
        problems.append(f"assets/badges/{f} is not a file of any badge in dev/badges/badges.tsv")
    for b in badges:
        if not (ROOT / b["icon"]).is_file():
            problems.append(f"{b['code']}: icon {b['icon']} does not exist")
    for n in sorted(keep - set(names)):
        problems.append(f"dev/badges/hand-made.txt: {n} is not a badge file")

    # js/badges.js's table
    js = mb.JS.read_text(encoding="utf-8")
    if mb.js_with_table(js, badges) != js:
        problems.append("js/badges.js: the ART table is not the list's (run python3 dev/make-badges.py)")

    # the same bytes as a fresh run
    with tempfile.TemporaryDirectory() as tmp:
        out = pathlib.Path(tmp)
        mb.build(out, badges, keep, {t: mb.frame(t) for t in mb.TIERS})
        for f in sorted(want):
            if f.rsplit(".", 1)[0].removesuffix("@2x") in keep or f not in have:
                continue
            if (out / f).read_bytes() != (folder / f).read_bytes():
                problems.append(f"assets/badges/{f} is not what dev/make-badges.py makes (run it, or list the file as hand-made)")

    # the lists
    tsv = {b["code"]: b for b in badges}
    if args.api_tsv.is_file():
        seed = v1_seed(args.api_tsv)
        for code, t in seed.items():
            if code not in tsv:
                problems.append(f"v1 badge {code} (API seed) has no row in dev/badges/badges.tsv")
            elif tsv[code]["tiers"] != [t]:
                problems.append(f"v1 badge {code}: tier {t} in the API seed, {tsv[code]['tiers']} in dev/badges/badges.tsv")
        for b in badges:
            if b["list"] == "v1" and b["code"] not in seed:
                problems.append(f"{b['code']}: list v1 but not in the API seed")
        notes.append(f"v1: {len(seed)} badges of {args.api_tsv} covered")
    else:
        notes.append(f"v1: skipped ({args.api_tsv} not found)")
    if args.milestones.is_file():
        doc = v2_doc(args.milestones)
        v2 = [b for b in badges if b["list"] == "v2"]
        by_name = {b["name"].split(":")[0].strip(): b for b in v2}
        count = 0
        for name, tiers in doc.items():
            if name.startswith("Weapon mastery"):  # one row in the doc, one badge per weapon type (14)
                rows = [b for b in v2 if b["name"].startswith("Weapon mastery")]
                if len(rows) != 14:
                    problems.append(f"v2 {name}: {len(rows)} weapon mastery badges in dev/badges/badges.tsv, not 14")
                for b in rows:
                    if set(b["tiers"]) != tiers:
                        problems.append(f"v2 {b['code']}: tiers {b['tiers']}, the doc's steps reach {sorted(tiers)}")
                count += len(rows)
                continue
            b = by_name.get(name)
            if not b:
                problems.append(f"v2 badge {name!r} (milestones doc) has no row in dev/badges/badges.tsv")
            elif set(b["tiers"]) != tiers:
                problems.append(f"v2 {b['code']}: tiers {b['tiers']}, the doc's steps reach {sorted(tiers)}")
            count += 1
        if count != len(v2):
            problems.append(f"v2: {len(v2)} rows in dev/badges/badges.tsv, {count} badges in the milestones doc")
        notes.append(f"v2: {count} badges of {args.milestones} covered")
    else:
        notes.append(f"v2: skipped ({args.milestones} not found)")

    size = sum(p.stat().st_size for p in folder.glob("*.png")) if folder.is_dir() else 0
    for n in notes:
        print(n)
    print(f"assets/badges: {len(have)} files, {size / 1024:.0f} KB")
    if problems:
        print(f"badge art: {len(problems)} problem(s)")
        for p in problems:
            print("  - " + p)
        return 1
    print("badge art OK")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
