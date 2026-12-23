#!/usr/bin/env python3
"""Writes data/monster-names.json and its copy in js/names.js: the "Monster names: Current / Official" table.

Source: hvmhfz_re's data/monster_names_official.tsv and data/monster_names_keep.tsv (the same table the game's
official-names text set is built from: hvmhfz_re docs/monster-names-toggle.md, sections 1.2, 4.4 and 10), read
from a commit of that repo with `git show`; the output names the last commit that changed the two tables, so it goes
out of date when they change and not with every other commit there. Rows taken: status
"agreed", except the translation fixes that are not part of the toggle (Secret Scroll Missions, the game's
NOT_TOGGLED), as the game does.

Each entry: key, kind (monster, variant, term), ids (the game's monster ids), current (the names the game shows
today), site (other names this site or the server uses for the same monster, from data/monsters/index.json: its
guide name and serverNames, where the whole-word swap of the game's names does not already turn them into the
official name: "Orange Espinas", "Breeding Season Hypnocatrice", "White Hypnoc"), official, currentShort and
officialShort (the short forms item names use: Baru Blood -> Barla Blood; "(proposal)" dropped).
The game's table also lists the old spelling of Gu-ku that some town talk still had; the site never uses that word
(dev/check-guku-name.py), so it is left out here.
keep: the keep list's regexes (Lao-Shan, the Brown gear series, gear tickets and kits, "(Was: Pelagus"); js/names.js
never swaps inside a span one of them matches.

js/names.js carries the same table between /* names-data:begin */ and /* names-data:end */, so that every page can
swap names as it renders, with no extra request; dev/check-names.js fails while the two differ.

Usage:
    python3 dev/make-monster-names.py                       # from /root/mhfz/hvmhfz_re at HEAD
    python3 dev/make-monster-names.py --re PATH --rev REV   # another checkout or commit
    python3 dev/make-monster-names.py --check               # exit 1 when either file is out of date
"""
import argparse
import csv
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "monster-names.json"
JS = ROOT / "js" / "names.js"
NAMES_TSV = "data/monster_names_official.tsv"
KEEP_TSV = "data/monster_names_keep.tsv"
NOT_TOGGLED = {"secret-scroll-missions"}      # hvmhfz_re tools/translate/names_apply.py, doc section 4.5
OLD_GUKU = re.compile("go" "ok", re.I)         # in two parts: dev/check-guku-name.py reads this file too
BEGIN, END = "/* names-data:begin */", "/* names-data:end */"


def git_show(repo, rev, path):
    return subprocess.run(["git", "-C", str(repo), "show", f"{rev}:{path}"], check=True,
                          capture_output=True, text=True).stdout


def rows(text):
    lines = [line for line in text.splitlines() if line.strip() and not line.startswith("#")]
    return list(csv.DictReader(lines, delimiter="\t", quoting=csv.QUOTE_NONE))


def cell_names(cell):
    return [n.strip() for n in (cell or "").split(",") if n.strip()]


def short(cell):
    return (cell or "").replace("(proposal)", "").strip()


def whole_word_swap(text, table):
    """The game's whole-word rule, without plurals or articles (enough to tell whether a site name already
    turns into its official name)."""
    if not table:
        return text
    alt = "|".join(re.escape(w) for w in sorted(table, key=len, reverse=True))
    return re.sub(r"(?<![A-Za-z])(" + alt + r")(?![A-Za-z])", lambda m: table[m.group(1)], text)


def build(repo, rev):
    sha = subprocess.run(["git", "-C", str(repo), "log", "-1", "--abbrev=7", "--format=%h", rev, "--", NAMES_TSV, KEEP_TSV],
                         check=True, capture_output=True, text=True).stdout.strip()
    entries = []
    for r in rows(git_show(repo, rev, NAMES_TSV)):
        if r["status"] != "agreed" or r["key"] in NOT_TOGGLED:
            continue
        official = cell_names(r["official"])
        if len(official) != 1:
            raise SystemExit(f"{r['key']}: one official name expected, got {official}")
        current = [c for c in cell_names(r["current"]) if c != official[0] and not OLD_GUKU.search(c)]
        if not current:
            continue                                   # Elzelion: the same in both sets
        off_short = short(r["official_short"])
        entries.append({
            "key": r["key"], "kind": r["kind"],
            "ids": [int(x) for x in cell_names(r["client_ids"])],
            "current": current, "site": [], "official": official[0],
            "currentShort": [c for c in cell_names(r["current_short"]) if off_short and c != off_short],
            "officialShort": off_short,
        })
    table = {c: e["official"] for e in entries for c in e["current"]}
    officials = {e["official"] for e in entries}
    for c in table:
        if c in officials:
            raise SystemExit(f"{c!r} is a current name and an official one")
    # the site's own names for the same monsters (guide names from the wiki, the server's names)
    monsters = json.loads((ROOT / "data" / "monsters" / "index.json").read_text(encoding="utf-8"))
    for e in entries:
        for m in monsters:
            # the entry's own monster: its first id only (Musou Bogabadorumu, id 172, is not "Boggerbadorme")
            if not e["ids"] or (m.get("ids") or []) != e["ids"][:1]:
                continue
            for name in [m["name"]] + (m.get("serverNames") or []):
                if (name not in officials and name not in table and name not in e["site"]
                        and whole_word_swap(name, table) != e["official"]):
                    e["site"].append(name)
    site = [n for e in entries for n in e["site"]]
    if len(site) != len(set(site)):
        raise SystemExit(f"a site name under two entries: {site}")
    keep = [{"file": r["file"], "pattern": r["pattern"], "reason": r["reason"]}
            for r in rows(git_show(repo, rev, KEEP_TSV))]
    return {
        "_about": "Monster names: Current / Official (js/names.js). Written by dev/make-monster-names.py from "
                  "hvmhfz_re " + NAMES_TSV + " and " + KEEP_TSV + "; do not edit.",
        "source": f"hvmhfz_re {sha}",
        "names": entries,
        "keep": keep,
    }


def js_with(data, js):
    block = BEGIN + "\n  var DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n  " + END
    if js.count(BEGIN) != 1 or js.count(END) != 1:
        raise SystemExit(f"{JS.relative_to(ROOT)}: needs one {BEGIN} ... {END} block")
    a, b = js.index(BEGIN), js.index(END) + len(END)
    return js[:a] + block + js[b:]


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--re", default="/root/mhfz/hvmhfz_re", help="hvmhfz_re checkout")
    ap.add_argument("--rev", default="HEAD", help="its commit to read the TSVs from")
    ap.add_argument("--check", action="store_true", help="change nothing, exit 1 when out of date")
    args = ap.parse_args()
    data = build(args.re, args.rev)
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    js = js_with(data, JS.read_text(encoding="utf-8"))
    stale = [p for p, new in ((OUT, text), (JS, js)) if not p.exists() or p.read_text(encoding="utf-8") != new]
    if args.check:
        for p in stale:
            print(f"{p.relative_to(ROOT)}: out of date (run python3 dev/make-monster-names.py)")
        sys.exit(1 if stale else 0)
    OUT.write_text(text, encoding="utf-8")
    JS.write_text(js, encoding="utf-8")
    print(f"{len(data['names'])} names from {data['source']}: wrote {OUT.relative_to(ROOT)} and {JS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
