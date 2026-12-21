#!/usr/bin/env python3
"""Writes data/holidays.json: the yearly holiday seasons for the Holiday events page (holidays.html, js/holidays.js)
and the holiday badge on the quest page (js/quest.js).

Two steps, as dev/make-quest-where.py:

  python3 dev/make-holidays.py --collect   reads (read-only) and writes dev/holidays-inputs.json:
      - hvmhfz_re, the one source of which quest belongs to which season: data/holiday_quests.tsv (season, quest,
        form) and data/holiday_quest_windows.tsv (each season's yearly window), parts 405 and 433, and
        data/season_calendar.tsv (Mezeporta Square's season windows in the client patch, part 405);
      - live (ssh hvmhfz-db, SELECT only): the event_quests rows of every holiday quest (start, active_days,
        inactive_days: Erupe lists a row from its start for active_days, hides it for inactive_days, and starts
        again), and the event_campaigns rows named in dev/holiday-seasons.tsv with their items (the season's present).
  python3 dev/make-holidays.py             data/holidays.json from the inputs, dev/holiday-seasons.tsv (names, town
                                           windows, present, a line for players) and the site's quest data
                                           (data/quests.json, quest-ranks.json, quest-where.json, the rewards
                                           pieces' monsters)
  python3 dev/make-holidays.py --check     change nothing; exit 1 when data/holidays.json is not what it would write

Each quest's monster form is hvmhfz_re's form column (the file's quest class and monster variant, part 433) in the
site's words: "Zenith", "Hardcore", "G form" ("(G form)": variant 10), else "Normal" (Low/High Rank, HR100+,
Practice, G Rank; variants 1, 2, 3 and 6 are not traced). It is checked against the site's own reading of the same
files (dev/make-quest-ranks.py): data/quests.json "form", "G form" for a G Rank file, class 7, with a variant 10, and
the rank band (Low Rank HR1-3, High Rank HR3-4, HR100+ and Hardcore HR5, G Rank G★, Zenith Zenith★, Practice); a
difference stops the build. Rank and the HR or GR it needs: data/quests.json. Monsters: the quest's targets
(data/quests.json) and the large monsters of its file (the rewards piece); with none, its objective (the piece's
English one). Where: data/quest-where.json's first sure place.

The page works the status out in the browser from these rows (js/holidays.js): no dates are written by hand.
Why a file and not the API: /api/public/events sends the event_quests rows without active_days and inactive_days
and only the newest 200 by start (the New Year rows, started 31 Dec 2025, are cut). js/holidays.js already uses
the API's rows when they carry activeDays and the list is complete (README, Holiday events).
"""
import argparse
import csv
import datetime
import json
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
RE_DIR = pathlib.Path("/root/mhfz/hvmhfz_re")
SEASONS = ROOT / "dev" / "holiday-seasons.tsv"
INPUTS = ROOT / "dev" / "holidays-inputs.json"
OUT = ROOT / "data" / "holidays.json"
TOWN_PATCH = "1.50"     # the first client patch with the new season calendar (part 405; data/patch-versions.json)
FORMS = {"Zenith", "Hardcore", "Supremacy", "Musou"}


def tsv(path):
    lines = [x for x in path.read_text(encoding="utf-8").splitlines() if x.strip() and not x.startswith("#")]
    return list(csv.DictReader(lines, delimiter="\t", quoting=csv.QUOTE_NONE))


def seasons():
    return tsv(SEASONS)


def re_quests():
    return tsv(RE_DIR / "data" / "holiday_quests.tsv")


def psql(sql):
    cmd = ["ssh", "hvmhfz-db", "sudo -H psql -X -w -h localhost -U postgres -d erupe -At -F'|' -c " + json.dumps(sql)]
    return [line.split("|") for line in subprocess.run(cmd, check=True, capture_output=True, text=True)
            .stdout.splitlines() if line]


def iso(text):
    """psql's timestamptz text (UTC session or not) as 2026-12-09T03:00:00Z."""
    if not text:
        return None
    t = text.strip().replace(" ", "T")
    if t[-3] in "+-" and t[-6] != ":":          # +00 -> +00:00
        t += ":00"
    d = datetime.datetime.fromisoformat(t).astimezone(datetime.timezone.utc)
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def collect():
    rq = re_quests()
    ids = {int(r["quest_id"]) for r in rq}
    camps = set()
    for s in seasons():
        if s["campaigns"] != "-":
            camps.update(int(x) for x in s["campaigns"].split(","))
    id_list = ",".join(str(i) for i in sorted(ids))
    rows = [[int(q), int(t), iso(st), int(a or 0), int(i or 0)] for q, t, st, a, i in psql(
        "SET TIME ZONE 'UTC'; SELECT quest_id, quest_type, start_time, active_days, inactive_days FROM event_quests "
        "WHERE quest_id IN (%s) ORDER BY quest_id, id" % id_list)]
    campaigns = []
    if camps:
        c_list = ",".join(str(i) for i in sorted(camps))
        for cid, title, text, repeat, st, en, enabled in psql(
                "SET TIME ZONE 'UTC'; SELECT id, title, reward_text, repeat, start_time, end_time, enabled "
                "FROM event_campaigns WHERE id IN (%s) ORDER BY id" % c_list):
            items = [[n, int(q)] for n, q in psql(
                "SELECT name, quantity FROM event_campaign_items WHERE campaign_id = %d ORDER BY id" % int(cid))]
            campaigns.append({"id": int(cid), "title": title, "text": text, "repeat": repeat, "start": iso(st),
                              "end": iso(en), "enabled": enabled == "t", "items": items})
    data = {
        "_about": "Inputs of dev/make-holidays.py (its --collect): hvmhfz_re's season and holiday quest files and the "
                  "live event_quests and event_campaigns rows of the holiday quests. Regenerate, do not edit.",
        "collected": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "re": {
            "season_calendar": [[r["name"], r["start"], r["end"]] for r in tsv(RE_DIR / "data" / "season_calendar.tsv")],
            "holiday_quests": [[r["season"], int(r["quest_id"]), r["form"]] for r in rq],
            "holiday_quest_windows": [[r["season"], r["start"], int(r["days"])]
                                      for r in tsv(RE_DIR / "data" / "holiday_quest_windows.tsv")],
        },
        "live": {"event_quests": rows, "campaigns": campaigns},
    }
    INPUTS.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("%s: %d event_quests rows for %d holiday quests, %d campaigns" % (INPUTS.relative_to(ROOT), len(rows),
                                                                             len(ids), len(campaigns)))


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def form_of(quest, facts):
    if quest.get("form") in FORMS:
        return quest["form"]
    if facts and facts.get("cls") == 7 and 10 in facts.get("var", []):
        return "G form"
    return "Normal"


def re_form(text):
    """hvmhfz_re's form column ("Low Rank (variant 3)", "G Rank (G form)", "Zenith") -> (its rank, the site's form)."""
    base = text.split(" (")[0]
    if base in ("Zenith", "Hardcore"):
        return base, base
    return base, "G form" if text.endswith("(G form)") else "Normal"


def rank_fits(base, rank):
    """hvmhfz_re's rank against the site's rank band (data/quests.json "rank")."""
    rank = rank or ""
    return {"Low Rank": rank in ("HR1", "HR2", "HR3"), "High Rank": rank in ("HR3", "HR4"),
            "HR100+": rank == "HR5", "Hardcore": rank == "HR5", "G Rank": rank.startswith("G★"),
            "Zenith": rank.startswith("Zenith★"), "Practice": rank == "Practice"}.get(base, False)


def build(inputs):
    quests = {q["id"]: q for q in load("data/quests.json")["quests"]}
    ranks = load("data/quest-ranks.json")
    where = load("data/quest-where.json")["quests"]
    rewards = {}
    versions = {p["version"]: p for p in load("data/patch-versions.json")["patches"]}
    if TOWN_PATCH not in versions or "Mezeporta" not in versions[TOWN_PATCH]["changes"]:
        sys.exit("data/patch-versions.json: v%s is not the season calendar patch" % TOWN_PATCH)

    def large(qid):
        shard = qid // 1000
        if shard not in rewards:
            p = ROOT / "data" / "quests" / "rewards" / ("%d.json" % shard)
            rewards[shard] = json.loads(p.read_text(encoding="utf-8"))["quests"] if p.exists() else {}
        return [m[1] for m in (rewards[shard].get(str(qid)) or {}).get("monsters", [])]

    pieces = {}

    def piece(qid):
        shard = qid // 1000
        if shard not in pieces:
            pieces[shard] = json.loads((ROOT / "data" / "quests" / "pieces" / ("%d.json" % shard))
                                       .read_text(encoding="utf-8"))["quests"]
        return pieces[shard].get(str(qid)) or {}

    re = inputs["re"]
    town = {}
    for name, start, end in re["season_calendar"]:
        town.setdefault(name, []).append({"start": start, "end": end})
    live_rows = {}
    for q, t, start, active, inactive in inputs["live"]["event_quests"]:
        live_rows.setdefault(q, []).append({"start": start, "active": active, "inactive": inactive})
    campaigns = {c["id"]: c for c in inputs["live"]["campaigns"]}
    windows = {s: (start, days) for s, start, days in re["holiday_quest_windows"]}
    site_keys = [s["key"] for s in seasons()]
    for key in sorted({season for season, _, _ in re["holiday_quests"]} | set(windows)):
        if key not in site_keys:
            sys.exit("hvmhfz_re season %r has no row in dev/holiday-seasons.tsv" % key)
        if key not in windows:
            sys.exit("hvmhfz_re season %r has quests but no window in holiday_quest_windows.tsv" % key)

    out = []
    seen = set()
    for s in seasons():
        if s["key"] not in windows:
            sys.exit("%s: not a season of hvmhfz_re holiday_quest_windows.tsv" % s["key"])
        picks = [(q, form) for season, q, form in re["holiday_quests"] if season == s["key"]]
        # sort: MM-DD of its quest window, only to order a season that has nothing on or dated; never shown
        entry = {"key": s["key"], "name": s["name"], "about": s["about"], "sort": windows[s["key"]][0][:5],
                 "town": [], "quests": [], "campaigns": []}
        if s["town"] != "-":
            for name in s["town"].split(","):
                if name not in town:
                    sys.exit("%s: no %r window in season_calendar.tsv" % (s["key"], name))
                entry["town"] += [dict(w, name=name) for w in town[name]]
            entry["town"].sort(key=lambda w: w["start"])
        if s["campaigns"] != "-":
            for cid in s["campaigns"].split(","):
                c = campaigns.get(int(cid))
                if c and c["enabled"]:
                    entry["campaigns"].append({k: c[k] for k in ("id", "title", "text", "repeat", "start", "end",
                                                                  "items")})
        for qid, re_text in picks:
            if qid in seen:
                sys.exit("quest %d is in two seasons" % qid)
            seen.add(qid)
            q = quests.get(qid)
            if not q:
                sys.exit("%s: quest %d is not in data/quests.json" % (s["key"], qid))
            base, form = re_form(re_text)
            site_form = form_of(q, ranks.get(str(qid)))
            if form != site_form or not rank_fits(base, q.get("rank")):
                sys.exit("%s quest %d: hvmhfz_re says %r, the site's reading of the file %s, %s"
                         % (s["key"], qid, re_text, q.get("rank"), site_form))
            monsters = list(q.get("monsters") or [])
            for m in large(qid):
                if m not in monsters:
                    monsters.append(m)
            w = where.get(str(qid)) or {}
            place = next((p for p in w.get("places", []) if p.get("sure", True)), None)
            e = {"id": qid, "name": q["name"], "rank": q.get("rank"), "need": q.get("rankNeed"),
                 "form": form, "monsters": monsters}
            if not monsters:   # a delivery or a task: what to do instead (the piece's English objective)
                obj = (piece(qid).get("details") or {}).get("objectiveEn") or q.get("objective")
                if obj:
                    e["objective"] = obj
            if place:
                e["where"] = place["path"]
                if place.get("need"):
                    e["whereNeed"] = place["need"]
            if qid in live_rows:
                e["listed"] = live_rows[qid]
            else:
                print("note: %s quest %d has no live event_quests row" % (s["key"], qid), file=sys.stderr)
            entry["quests"].append(e)
        # The planned window (hvmhfz_re) against the live rows: a difference is worth a look, the rows win.
        if s["key"] in windows:
            start, days = windows[s["key"]]
            for e in entry["quests"]:
                for r in e.get("listed", []):
                    if r["active"] and (r["start"][5:16].replace("T", " ") != start or r["active"] != days):
                        print("note: %s quest %d is listed from %s for %d days, not %s for %d (hvmhfz_re)"
                              % (s["key"], e["id"], r["start"], r["active"], start, days), file=sys.stderr)
        out.append(entry)
    return {
        "_about": "Holiday seasons for holidays.html and the quest page, written by dev/make-holidays.py from "
                  "hvmhfz_re's holiday quests, windows and season calendar, dev/holiday-seasons.tsv and the live event_quests and "
                  "event_campaigns rows (read at 'checked'). town: Mezeporta Square's yearly windows, MM-DD HH:MM "
                  "UTC (an end before its start is in the next year), in client patch v%s and later. quests[].listed: "
                  "the live rows (start, active days, inactive days; 0 active = always listed). Do not edit." % TOWN_PATCH,
        "checked": inputs["collected"],
        "townPatch": TOWN_PATCH,
        "seasons": out,
    }


def render(inputs):
    return json.dumps(build(inputs), ensure_ascii=False, separators=(",", ":")) + "\n"


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--collect", action="store_true")
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args(argv)
    if args.collect:
        collect()
    inputs = json.loads(INPUTS.read_text(encoding="utf-8"))
    text = render(inputs)
    if args.check:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            print("data/holidays.json is out of date; run python3 dev/make-holidays.py")
            return 1
        return 0
    OUT.write_text(text, encoding="utf-8")
    d = json.loads(text)
    print("data/holidays.json: %d seasons, %d quests (%d with live rows)" % (
        len(d["seasons"]), sum(len(s["quests"]) for s in d["seasons"]),
        sum(1 for s in d["seasons"] for q in s["quests"] if q.get("listed"))))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
