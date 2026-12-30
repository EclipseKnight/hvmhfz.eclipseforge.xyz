#!/usr/bin/env python3
"""Writes the two small name indexes the site search (js/search.js: the header search and the Database page's
search box) reads for quests and weapons, so a search never loads data/quests.json (3.2 MB) or every weapon type
file (1.4 MB):

- data/search/quests.json:  {"categories": [...], "monsters": [...], "quests": [[id, name, category, [monster, ...]]]}
  from data/quests.json; category and monsters are positions in the two lists (most used first). A Key Quest or
  Urgent Quest has a fifth entry, its role and band ("Urgent Quest HR2", data/quest-gates.json), so a search for
  "urgent" or "key quest" finds them. Opens /quest.html?id=<id>.
- data/search/weapons.json: {"types": [[slug, name], ...], "weapons": [[type, id, name, rarity]]} from the type files
  data/weapons/<slug>.json (the order of data/weapons/index.json); type is a position in "types". Opens
  /weapons.html?type=<slug>&w=<id>.

- data/search/armour.json: {"slots": [slot, ...], "armour": [[slot, id, name, rarity]]} from data/armor/<slot>.json
  (dev/make-armor-data.py), only the pieces players can get (obtainable), slot as a position in "slots". Opens
  /equipment.html?slot=<slot>&id=<id>. About 230 kB gzipped, so js/search.js loads it only on the Database page and
  only once the query has 3 characters (kind "armour", lazy).

- data/search/pages.json:   {"pages": [[file, title, description]], "sections": [[page, id, heading]]} from the public
  top-level pages (the pages dev/make-sitemap.py lists, so no noindex, admin, 404, forwarding or detail pages, and not
  the db/ static pages, which the monster kind covers): the <title> without " · Hunsterverse", the meta description,
  and every h2/h3 with an id (or in a section with one) (page is a position in "pages"). Pages open /<file>, a section /<file>#<id>.
  Sections are searched as "<heading> - <page title>" (js/search.js, kind "pages"). After them the quest counters
  (dev/make-quest-counters.py), each with its page /source.html?id=<counter>.

Run it after data/quests.json, data/quest-gates.json, the weapon or the armour data change (make-quest-monsters.py,
make-weapons-data.py, make-armor-data.py):
  python3 dev/make-search-index.py
  python3 dev/make-search-index.py --check   # change nothing; exit 1 when data/search/ is out of date
                                             # (run by dev/check-db-search.js)
"""
import collections
import html.parser
import importlib.util
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "search"


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"


def by_use(counter):
    return [name for name, _ in sorted(counter.items(), key=lambda kv: (-kv[1], kv[0]))]


def quests():
    rows = json.loads((ROOT / "data" / "quests.json").read_text(encoding="utf-8"))["quests"]
    rows = sorted(rows, key=lambda q: q["id"])
    cats = by_use(collections.Counter(q.get("category") or "" for q in rows))
    mons = by_use(collections.Counter(m for q in rows for m in q.get("monsters") or []))
    ci, mi = {c: i for i, c in enumerate(cats)}, {m: i for i, m in enumerate(mons)}
    gates = json.loads((ROOT / "data" / "quest-gates.json").read_text(encoding="utf-8"))["quests"]

    def row(q):
        out = [q["id"], q.get("name") or "", ci[q.get("category") or ""], [mi[m] for m in q.get("monsters") or []]]
        gate = gates.get(str(q["id"]))
        if gate:
            out.append("%s Quest HR%d" % ("Urgent" if gate["role"] == "urgent" else "Key", gate["band"]))
        return out
    return dump({
        "_about": "Quest names for the site search, written by dev/make-search-index.py from data/quests.json: "
                  "[id, name, category, [monster, ...]], category and monsters as positions in the lists; "
                  "Key and Urgent Quests add their role and band (data/quest-gates.json).",
        "categories": cats, "monsters": mons,
        "quests": [row(q) for q in rows]})


def weapons():
    index = json.loads((ROOT / "data" / "weapons" / "index.json").read_text(encoding="utf-8"))
    types, rows = [], []
    for t in index["types"]:
        path = ROOT / "data" / "weapons" / (t["slug"] + ".json")
        if not path.exists():
            continue
        doc = json.loads(path.read_text(encoding="utf-8"))
        at = {name: doc["fields"].index(name) for name in ("id", "name", "rarity")}
        for w in doc["weapons"]:
            rows.append([len(types), w[at["id"]], w[at["name"]], w[at["rarity"]]])
        types.append([t["slug"], t["name"]])
    return dump({
        "_about": "Weapon names for the site search, written by dev/make-search-index.py from data/weapons/<type>.json: "
                  "[type, id, name, rarity], type as a position in types.",
        "types": types, "weapons": rows})


ARMOUR_SLOTS = ("head", "chest", "arms", "waist", "legs")


def armour():
    rows = []
    for at, slot in enumerate(ARMOUR_SLOTS):
        doc = json.loads((ROOT / "data" / "armor" / (slot + ".json")).read_text(encoding="utf-8"))
        f = {name: doc["fields"].index(name) for name in ("id", "name", "rarity", "obtainable")}
        for p in doc["pieces"]:
            if p[f["obtainable"]]:
                rows.append([at, p[f["id"]], p[f["name"]], p[f["rarity"]]])
    return dump({
        "_about": "Armour names for the site search, written by dev/make-search-index.py from data/armor/<slot>.json: "
                  "[slot, id, name, rarity] of the pieces players can get, slot as a position in slots.",
        "slots": list(ARMOUR_SLOTS), "armour": rows})


class Outline(html.parser.HTMLParser):
    """The <title>, the meta description and the h2/h3 headings (outside the header, nav and footer) that can be linked:
    the heading's own id, else the id of the <section> it sits in (the FAQ: <section id="japanese"><h2>)."""
    SKIP = {"header", "nav", "footer", "script", "style", "template"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title, self.description, self.headings = "", "", []
        self.skip, self.in_title, self.open, self.sections = 0, False, None, []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in self.SKIP:
            self.skip += 1
        if tag == "title":
            self.in_title = True
        elif tag == "meta" and a.get("name") == "description":
            self.description = a.get("content") or ""
        elif tag == "section":
            self.sections.append(a.get("id"))
        elif tag in ("h2", "h3") and not self.skip and (a.get("id") or (self.sections and self.sections[-1])):
            self.open = [a.get("id") or self.sections[-1], ""]

    def handle_endtag(self, tag):
        if tag in self.SKIP:
            self.skip = max(0, self.skip - 1)
        if tag == "title":
            self.in_title = False
        elif tag == "section" and self.sections:
            self.sections.pop()
        elif tag in ("h2", "h3") and self.open:
            self.headings.append((self.open[0], clean(self.open[1])))
            self.open = None

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.open:
            self.open[1] += data


def clean(text):
    return re.sub(r"\s+", " ", text).strip()


def pages():
    spec = importlib.util.spec_from_file_location("make_sitemap", ROOT / "dev" / "make-sitemap.py")
    sitemap = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(sitemap)
    files, rows, sections = [f for f in sitemap.pages() if "/" not in f], [], []
    for file in files:
        o = Outline()
        o.feed((ROOT / file).read_text(encoding="utf-8"))
        title = re.sub(r"\s*·\s*Hunsterverse$", "", clean(o.title))
        seen = set()
        for hid, text in o.headings:
            if text and hid not in seen:
                seen.add(hid)
                sections.append([len(rows), hid, text])
        rows.append([file, title, clean(o.description)])
    for cid, name, _n, about in json.loads((ROOT / "data" / "sources" / "index.json").read_text(encoding="utf-8"))["counters"]:
        rows.append(["source.html?id=" + cid, name + ": all its quests", about])
    return dump({
        "_about": "Pages for the site search, written by dev/make-search-index.py from the public top-level pages: "
                  "[file, title, description], and sections [page, id, heading] (h2/h3 with an id), page as a position in pages.",
        "pages": rows, "sections": sections})


def main(args):
    want = {"quests.json": quests(), "weapons.json": weapons(), "armour.json": armour(), "pages.json": pages()}
    stale = [name for name, text in want.items()
             if not (OUT / name).exists() or (OUT / name).read_text(encoding="utf-8") != text]
    if "--check" in args:
        if stale:
            print("data/search/: %s out of date; run python3 dev/make-search-index.py" % ", ".join(stale))
            return 1
        return 0
    OUT.mkdir(parents=True, exist_ok=True)
    for name in stale:
        (OUT / name).write_text(want[name], encoding="utf-8")
    for name, text in want.items():
        print("data/search/%s: %d bytes%s" % (name, len(text.encode("utf-8")), " (written)" if name in stale else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
