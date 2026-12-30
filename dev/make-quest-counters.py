#!/usr/bin/env python3
"""Writes the quest lists of the people and counters that give quests: the "Quests" pages of /source.html?id=<counter>
(js/source-quests.js), one page per counter, in the order and under the headings of the game's own menu.

  python3 dev/make-quest-counters.py            # data/sources/quests/<counter>.json and "counters" in data/sources/index.json
  python3 dev/make-quest-counters.py --check    # change nothing; exit 1 when one is out of date
  python3 dev/make-quest-counters.py --collect [--re DIR] [--scenarios DIR] [--counter FILE]
      # dev/quest-counters-series.json again, when hvmhfz_re's data/series_quests.tsv or the live list of series changed

dev/make-source-data.py runs it too (it rewrites data/sources/index.json), so the item refresh keeps these lists current.

From: data/quest-where.json (which quest is on which counter: the only say in that), dev/quest-where-inputs.json (the order of
the menu and of the quests in a row), data/quests.json and data/quests/pieces/ (name, rank, main target), and
dev/quest-counters-series.json (the series of the Series Quest Counter in the counter's order, and which chapter asks for
which quest: hvmhfz_re data/series_quests.tsv, checked against the scenario files' chapter headers).
Who stands where, and which other people open the same list: QUESTS in dev/places/table.py, through data/places.json.
Who else was looked at and gives no quests: dev/quest-where.md, "Who gives quests".

data/sources/quests/<id>.json: {"id", "name", "about", "menus": [first words of its paths in quest-where.json], "n": quests,
  "parts": [part], "quests": {id: [name, rank, main target, form, rank needed]}}
  part: {"t": heading, "n": quests in it, "say": what holds for all of it, "parts": [part]} or {"t", "n", "say", "rows": [row]}
  row: quest id, or [id, {"say": need and note in plain words, "ch": chapters, "unsure": 1}]
"""
import argparse
import json
import pathlib
import re
import struct
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = DATA / "sources" / "quests"
INDEX = DATA / "sources" / "index.json"
SERIES = ROOT / "dev" / "quest-counters-series.json"
RE_DIR = pathlib.Path("/root/mhfz/hvmhfz_re")
SCENARIOS = pathlib.Path("/root/work/series-quests/bundle/scenarios")          # the served English scenario files
COUNTER = pathlib.Path("/var/lib/sources-auto/work/snap/counter.txt")          # live scenario_counter: category, series

MY_MISSIONS = "G Rank Quest Counter (My Missions menu)"
SERIES_COUNTER = "Series Quest Counter"
# id (a place of dev/places/table.py where somebody stands there), name, {first words of the paths: heading or None}, what it is
COUNTERS = [
    ("general-counter", "General Quest Counter", {"General Quest Counter": None},
     "Every quest below G Rank that this counter lists: Hunter, Event, Daily, Special and Clan Quests and more."),
    ("g-rank-counter", "G Rank Quest Counter", {"G Rank Quest Counter": None, MY_MISSIONS: "My Missions menu"},
     "The quests for hunters in G Rank, with the Zenith, Conquest and Shiten Quests. You need G Rank."),
    ("series-counter", SERIES_COUNTER, {SERIES_COUNTER: None},
     "Story quests in series. You follow one series at a time, chapter by chapter."),
    ("rookie-counter", "Rookie counter", {"Rookie counter (Accepting the first quest)": None},
     "The counter of the game's rookie areas. We have not checked in game whether our players can get to those areas. Some of these "
     "quests are at the General Quest Counter too."),
    ("diva-counter", "Diva Defense", {"Diva Defense": None},
     "The Interception and Split Route Quests of Diva Defense, on the list only while Diva Defense runs."),
    ("caravan-counter", "Caravan Quest Counter", {"Caravan Quest Counter": None},
     "The Great Slaying Quests against Raviente. We know of no quests under its other rows (★ Rank, G Rank and Pioneer Quests)."),
    ("winner-counter", "Winner Quest Counter", {"Winner Quest Counter": None},
     "The Winners Quests, for the team that won the Hunter Festival."),
    ("guild-master", "Guild Master", {"Guild Master (Mezeporta)": None},
     "The Goocoo Quests for your garden. Which ones are on the list depends on how far your garden is."),
    ("road-counter", "H.Road/Sky Corridor counter", {"H.Road/Sky Corridor": None},
     "The quests that take you to the Hunting Road and the Sky Corridor."),
    ("opening", "New character's opening", {"New character's opening (Mezeporta)": None},
     "The quest a new character is offered on arrival in Mezeporta. We have not seen this one in game yet."),
]
TABS = {0: "Beginners", 1: "Veteran", 3: "Item exchange", 6: "Pallone exchange", 7: "Diva exchange"}
STEP_WORDS = {1: ("a hunt", "hunts"), 2: ("a delivery", "deliveries"), 4: ("a payment in Zenny", "payments in Zenny")}   # series-quests.md
SAID_ONCE = {"g-rank-counter": "G Rank"}       # a need the counter's own text already names: not said again at every quest
NOTES = {"Guild Ticket": "Needs a Guild Ticket",
         "Raviente (Great Slaying)": "A Raviente quest (Great Slaying)",
         "festival winning team only": "Only for the team that won the Hunter Festival",
         "one of three lists in turn": "The counter shows one of three lists, in turn",
         "after the band's Key Quests": "After the Key Quests of your rank",
         "follows the season and time": "Which of these are listed follows the season and the time",
         "2nd-4th District need Sky Corridor Rank 51, 100, 200 (the 2nd also GR 500)":
             "The 2nd, 3rd and 4th District need Sky Corridor Rank 51, 100 and 200 (the 2nd also GR 500)",
         "the opening offers one of the two (which one depends on an event setting)": "You are offered one of the two"}
JAPANESE = re.compile("[\u3040-\u30ff\u3400-\u9fff]+")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def capital(text):
    return text[:1].upper() + text[1:]


def words(place, said=None):
    """A place's need and note as short sentences for players; a need of SAID is left out."""
    out = []
    if place.get("need") and place["need"] != said:
        need = place["need"]
        out.append(capital(need) if re.match("(after|once) ", need) else "Needs " + need)
    if place.get("note"):
        days = re.fullmatch(r"rotates: (\d+) days on, (\d+) off", place["note"])
        if days and int(days[1]) + int(days[2]) == 365:
            out.append("On the list for %s days a year" % days[1])
        elif days:
            out.append("On the list for %s days, then off for %s" % days.groups())
        else:
            out.append(NOTES.get(place["note"], capital(place["note"])))
    if place["patch"] != "both":                      # the same words as js/quest.js
        out.append({"stable": "Stable patch only", "pre": "Pre-release patch (Test land) only"}[place["patch"]])
    return ". ".join(out)


def menu_order(inputs):
    """({path: position of its menu row}, {path: {quest: position in the row}}); quests of the server's own lists come after the
    client's list, by number."""
    rows, quests = {}, {}
    by_type = {}
    for quest, kind, _on, _off in inputs["live"]["event_quests"]:
        by_type.setdefault(kind, set()).add(quest)
    for key in inputs["patches"]:
        for row in inputs["patches"][key]["rows"] + inputs["patches"][key].get("talk", []):
            path = " > ".join([row["counter"]] + row["path"])
            rows.setdefault(path, len(rows))
            mine = quests.setdefault(path, {})
            for quest in row["ids"] + row["maybe"] + sorted(q for t in row["types"] for q in by_type.get(t, ())):
                mine.setdefault(quest, len(mine))
    return rows, quests


def row_of(quest, say, unsure, chapters=None):
    more = {k: v for k, v in (("say", say), ("ch", chapters), ("unsure", 1 if unsure else 0)) if v}
    return [quest, more] if more else quest


def leaf(title, entries, chapters=None):
    """A menu row and its quests. entries: [(quest, words, unsure)]; words that hold for every quest go to the heading."""
    says = {say for _q, say, _u in entries}
    shared = says.pop() if len(says) == 1 and len(entries) > 1 else ""
    part = {"t": title, "n": len(entries)}
    if shared:
        part["say"] = shared
    part["rows"] = [row_of(q, "" if shared else say, unsure, (chapters or {}).get(q)) for q, say, unsure in entries]
    return part


def ids_of(part):
    if "parts" in part:
        return {q for p in part["parts"] for q in ids_of(p)}
    return {r[0] if isinstance(r, list) else r for r in part.get("rows", [])}


def branch(title, parts, say=""):
    part = {"t": title, "n": 0, "parts": parts}
    part["n"] = len(ids_of(part))
    if say:
        part["say"] = say
    return part


def menu_parts(paths, order):
    """The parts of a counter from {path under the counter (tuple): entries}, in the order of the game's menu."""
    parts = []
    for path in sorted(paths, key=order):
        here = leaf(path[-1], paths[path])
        if len(path) == 1:
            parts.append(here)
            continue
        above = next((p for p in parts if p["t"] == path[0] and "parts" in p), None)
        if above is None:
            above = {"t": path[0], "n": 0, "parts": []}
            parts.append(above)
        here["t"] = " > ".join(path[1:])
        above["parts"].append(here)
        above["n"] = len(ids_of(above))
    return parts


def series_words(series):
    """How many chapters a series has, and what the ones without a quest of their own are."""
    count, other = len(series["steps"]), [s for s in series["steps"] if s != 0]
    own = count - len(other)
    chapters = "%d chapter%s" % (count, "" if count == 1 else "s")
    if not other:
        if count > 1 and len({q for _c, q in series["quests"]}) == 1:
            return chapters + ", all with the same quest"
        return chapters + (" with a quest of its own" if count == 1 else ", each with a quest of its own")
    kinds = [STEP_WORDS[k][len(other) > 1] for k in sorted(STEP_WORDS) if k in other]
    if any(s not in STEP_WORDS for s in other):
        kinds.append("another task" if len(other) == 1 else "other tasks")
    what = kinds[0] if len(kinds) == 1 else ", ".join(kinds[:-1]) + " and " + kinds[-1]
    if not own:
        return "%s without a quest of %s own: %s" % (chapters, "its" if count == 1 else "their", what)
    return "%s, %d with a quest of %s own. The other%s: %s" % (
        chapters, own, "its" if own == 1 else "their", "" if len(other) == 1 else "s", what)


def series_parts(paths, series):
    """The Series Quest Counter: a tab, its series in the counter's order, the quests with their chapters."""
    parts, left = [], dict(paths)
    for tab in dict.fromkeys(s["tab"] for s in series["series"]):
        mine = []
        for s in (s for s in series["series"] if s["tab"] == tab):
            entries = left.pop((tab, s["title"]), [])
            chapters = {}
            for chapter, quest in s["quests"]:
                chapters.setdefault(quest, []).append(chapter)
            entries.sort(key=lambda e: chapters.get(e[0], [99]))
            part = leaf(s["title"], entries, chapters)
            part["say"] = ". ".join(v for v in (series_words(s), part.get("say")) if v)
            mine.append(part)
        parts.append(branch(tab, mine))
    for tab in dict.fromkeys(e["tab"] for e in series["exchanges"]):
        titles = [e["title"] for e in series["exchanges"] if e["tab"] == tab]
        parts.append({"t": tab, "n": 0, "say": "You trade items here, there are no quests", "items": "series-exchange",
                      "names": titles})
    if left:
        sys.exit("series in data/quest-where.json that dev/quest-counters-series.json has not: %s; run --collect" % sorted(left))
    return parts


def build(where, inputs, quests, details, series):
    """({counter id: page}, [index rows])."""
    rows, order_in = menu_order(inputs)
    by_menu = {}
    for quest, entry in where["quests"].items():
        for place in entry["places"]:
            menu, *path = place["path"].split(" > ")
            by_menu.setdefault(menu, {}).setdefault(tuple(path), {}).setdefault(int(quest), []).append(place)
    pages, unknown = {}, set(by_menu) - {m for c in COUNTERS for m in c[2]}
    if unknown:
        sys.exit("counters of data/quest-where.json without a page: %s (COUNTERS)" % sorted(unknown))
    facts = {q["id"]: q for q in quests}
    for cid, name, menus, about in COUNTERS:
        parts = []
        for menu, heading in menus.items():
            paths = {}
            for path, mine in by_menu.get(menu, {}).items():
                full = " > ".join((menu,) + path)
                at = order_in.get(full, {})
                paths[path] = [(q, words(places[0], SAID_ONCE.get(cid)), all(p.get("sure") is False for p in places)) for q, places in
                               sorted(mine.items(), key=lambda kv: (at.get(kv[0], len(at)), kv[0]))]
            here = (series_parts(paths, series) if menu == SERIES_COUNTER else
                    menu_parts(paths, lambda p, m=menu: (rows.get(" > ".join((m,) + p), len(rows)), p)))
            if heading and here:
                flat = here if all("rows" in p for p in here) else sys.exit(menu + ": three levels of headings")
                here = [branch(heading, flat)]
            parts += here
        listed = sorted({q for p in parts for q in ids_of(p)})
        if not listed:
            continue
        page = {"id": cid, "name": name, "about": about, "menus": list(menus), "n": len(listed), "parts": parts, "quests": {}}
        for q in listed:
            target = " ".join(((details.get(q) or {}).get("objectiveEn") or facts[q].get("objective") or "").split())
            target = JAPANESE.sub("the quest's item", "" if target.lower() == "none" else target)    # as dev/make-share-pages.py
            if target.lower() in ("slay the main target", "hunt the main target") and facts[q].get("monsters"):
                target = target.split()[0] + " " + " and ".join(facts[q]["monsters"])
            row = [facts[q]["name"], facts[q].get("rank") or "", target,
                   facts[q].get("form") or "", facts[q].get("rankNeed") or ""]
            while not row[-1]:
                row.pop()
            page["quests"][str(q)] = row
        pages[cid] = page
    return pages, [[p["id"], p["name"], p["n"], p["about"]] for p in pages.values()]


def files():
    """{path: text} of everything this script writes."""
    details = {}
    for piece in (DATA / "quests" / "pieces").glob("*.json"):
        for quest, q in read(piece)["quests"].items():
            details[int(quest)] = q.get("details")
    pages, counters = build(read(DATA / "quest-where.json"), read(ROOT / "dev" / "quest-where-inputs.json"),
                            read(DATA / "quests.json")["quests"], details, read(SERIES))
    index = read(INDEX)
    twice = {s[0] for s in index["sources"]} & set(pages)
    if twice:
        sys.exit("an item source and a counter share an id: %s" % sorted(twice))
    index["counters"] = counters
    out = {OUT / (cid + ".json"): dump(page) for cid, page in pages.items()}
    out[INDEX] = dump(index)
    return out


def write(check=False):
    """Writes what changed (or says it, with check). Returns the names of those files."""
    want = files()
    stale = [p for p, text in want.items() if not p.exists() or p.read_text(encoding="utf-8") != text]
    gone = [p for p in OUT.glob("*.json") if p not in want]
    if not check:
        OUT.mkdir(parents=True, exist_ok=True)
        for p in stale:
            p.write_text(want[p], encoding="utf-8")
        for p in gone:
            p.unlink()
    return [str(p.relative_to(ROOT)) for p in stale + gone]


def collect(re_dir, scenarios, counter):
    """dev/quest-counters-series.json: every series of the live scenario_counter, in its order."""
    sys.path.insert(0, str(re_dir / "tools" / "scenario"))
    sys.dont_write_bytecode = True                          # hvmhfz_re is only read
    import series as tool
    lines = [x.split("\t") for x in (re_dir / "data" / "series_quests.tsv").read_text(encoding="utf-8").splitlines()
             if x and not x.startswith("#")]
    known = {(int(r[0]), int(r[2])): dict(zip(lines[0], r)) for r in lines[1:]}
    have, out, exchanges = tool.scan(str(scenarios)), [], []
    for cat, sid in tool.read_pairs(str(counter)):
        row = known.get((cat, sid), {})
        if cat in tool.EXCHANGE:
            if row.get("title_en"):
                exchanges.append({"tab": TABS[cat], "title": row["title_en"]})
            continue
        if cat not in (0, 1):                                # 4 and 5: switches of the Diva's story, no series
            continue
        _names, problems, quests, chapters = tool.series_files(str(scenarios), cat, sid, have.get((cat, sid), {}))
        if problems or str(chapters) != row["chapters"] or ",".join(str(q) for _c, q in quests) != row["quests"]:
            sys.exit("series %d/%d: the scenario files and series_quests.tsv differ: %s" % (cat, sid, problems))
        steps = [struct.unpack_from("<h", tool.chapter_header(str(scenarios / tool.fname(cat, sid, 2, c))), 4)[0]
                 for c in range(chapters)]
        out.append({"tab": TABS[cat], "title": row["title_en"], "steps": steps, "quests": [[c + 1, q] for c, q in quests]})
    data = {"_about": "The Series Quest Counter's series in its own order, by dev/make-quest-counters.py --collect. steps: what each "
                      "chapter asks for (0: clear a named quest, 1: hunt, 2: deliver, 4: pay; hvmhfz_re docs/series-quests.md); "
                      "quests: [chapter, quest].", "series": out, "exchanges": exchanges}
    text = json.dumps(data, ensure_ascii=False, indent=1)
    text = re.sub(r"\[[\d\s,\[\]]*\]", lambda m: re.sub(r"\s+", "", m[0]).replace(",", ", "), text)      # number lists on one line
    SERIES.write_text(text + "\n", encoding="utf-8")
    print("%s: %d series, %d exchanges" % (SERIES.relative_to(ROOT), len(out), len(exchanges)))


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--collect", action="store_true")
    ap.add_argument("--re", type=pathlib.Path, default=RE_DIR)
    ap.add_argument("--scenarios", type=pathlib.Path, default=SCENARIOS)
    ap.add_argument("--counter", type=pathlib.Path, default=COUNTER)
    args = ap.parse_args(argv)
    if args.collect:
        collect(args.re, args.scenarios, args.counter)
    changed = write(args.check)
    if args.check:
        if changed:
            print("out of date: %s; run python3 dev/make-quest-counters.py" % ", ".join(changed))
        return 1 if changed else 0
    for row in read(INDEX)["counters"]:
        print("%-16s %5d quests" % (row[0], row[2]))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
