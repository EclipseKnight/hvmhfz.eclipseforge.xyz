#!/usr/bin/env python3
"""The login gifts, seasonal gifts and guild missions as the server gives them, and their tables on the two guides.

    python3 dev/make-gift-data.py --erupe /root/mhfz/Erupe [--ref release-1228b]
                                      reads the game server's code and writes dev/gifts-missions.json, then the tables
    python3 dev/make-gift-data.py     writes the tables of login-gifts.html and guild-missions.html from that file
    python3 dev/make-gift-data.py --check   changes nothing; exit 1 when a table is out of date
                                      (with --erupe: also when the file differs from the server's code)

Read from the server: schemas/hvmhfz/2026-12-login-gifts.sql (the cards, the seasons) and the mission list with the small
guild goals (GuildMissions.SmallGuildList is on) in server/channelserver/handlers_guild.go and handlers_guild_mission.go.
Kept here by hand: WHERE, the quest a page suggests for each mission; how many monsters it holds comes from
data/quest-objectives.json, and a quest that no counter offers all year stops the script.

A table stands in its page between <!-- gifts:NAME --> and <!-- /gifts -->; the text around it is edited in the page.
dev/make-source-data.py reads the same file (gift_sources() here), so each gift is a source on its item's page. After a
change: this script, make-source-data.py, make-places.py, make-db-pages.py, make-share-pages.py. dev/check-gifts.js runs --check."""
import html
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FACTS = ROOT / "dev" / "gifts-missions.json"
PAGES = ("login-gifts.html", "guild-missions.html")
MARK = re.compile(r"<!-- gifts:([a-z0-9-]+) -->\n.*?<!-- /gifts -->", re.S)
BANDS = {"new": "HR 1-30", "hr": "HR 31 and up", "grank": "GR 1-998", "gr999": "GR 999"}
SEASONS = {"newyear": "New Year", "valentine": "Valentine", "hinamatsuri": "Doll Festival", "whiteday": "White Day",
           "sakura": "Cherry blossom", "childrensday": "Children's Day", "junebride": "June wedding", "tanabata": "Star Festival",
           "anniversary": "Anniversary", "summerfestival": "Summer festival", "moonviewing": "Moon viewing",
           "halloween": "Halloween", "winter": "Winter", "christmas": "Christmas"}
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
# mission reward type -> name in the game's help, what one level gives, unit, the most (the game stops at level 10)
BONUS = {1: ("Attack Up", 2, ""), 2: ("Defense Up", 10, ""), 3: ("Affinity Up", 2, "%"), 4: ("Bounty Up", 2, "%"),
         6: ("Combination Up", 5, "%")}
# mission -> quests to take (always listed, no season): the easiest to get into first
WHERE = {431201: [22067, 23193], 431202: [22044], 431203: [22044], 431204: [21797], 431205: [22053, 23193],
         431206: [22013, 21079], 431207: [22053, 23193], 431208: [26633, 22060], 431209: [22007, 28015],
         431210: [21714, 23293], 431211: [26105], 431212: [22013, 21079], 431213: [21007], 431214: [22051, 22060], 431215: [22035]}


def load(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def from_server(folder, ref):
    """dev/gifts-missions.json from the game server's code at REF."""
    def show(path):
        return subprocess.run(["git", "-C", folder, "show", "%s:%s" % (ref, path)], check=True, capture_output=True, text=True).stdout

    sql = show("schemas/hvmhfz/2026-12-login-gifts.sql")
    word = r"'((?:[^']|'')*)'"

    def rows(table, pattern):
        block = re.search(r"INSERT INTO public\.%s \(.*?ON CONFLICT DO NOTHING;" % table, sql, re.S)[0]
        found = [[v.replace("''", "'") for v in m] for m in re.findall(pattern, block)]
        assert len(found) == len(re.findall(r"^    \('", block, re.M)), table
        return found

    cards = {}
    for band, card, step, _slot, kind, item, qty, _name in rows(
            "login_gift_items", r"\('(\w+)', (\d+), (\d+), (\d+), (\d+), (\d+), (\d+), %s\)" % word):
        steps = cards.setdefault(band, {}).setdefault(int(card), {})
        assert (int(kind) == 7) == (int(item) > 0)
        steps.setdefault(int(step), []).append([int(item), int(qty)])      # item 0: zenny
    seasons = [{"key": key, "start": start, "end": end, "items": []} for key, _name, _hello, start, end in rows(
        "login_gift_seasons", r"\('(\w+)', %s, %s, '([^']+)', '([^']+)'\)" % (word, word))]
    for key, _slot, item, qty, _name in rows("login_gift_season_items", r"\('(\w+)', (\d+), (\d+), (\d+), %s\)" % word):
        next(s for s in seasons if s["key"] == key)["items"].append([int(item), int(qty)])

    number = r"\s*\{(\d+), \d+, (\d), (\d+), (\d+), (\d+), (\w+), (\d+), (\d+)\}"
    full = re.search(r"var guildMissionList = \[\]GuildMission\{(.*?)\n\}", show("server/channelserver/handlers_guild.go"), re.S)[1]
    small = re.search(r"var guildMissionSmallGuildRows = .*?\{(.*?)\n\}", show("server/channelserver/handlers_guild_mission.go"), re.S)[1]
    lower = {m[0]: m for m in re.findall(r"\d+:" + number, small)}
    missions = []
    for m in re.findall(number, full):
        id, deliver, goal, amount, tickets, g_rank, bonus, level = lower.get(m[0], m)
        assert g_rank == "false"
        missions.append({"id": int(id), "deliver": deliver == "1", "goal": int(goal), "amount": int(amount), "tickets": int(tickets),
                         "bonus": int(bonus), "level": int(level), "lower": id in lower})
    assert len(missions) == 15 and len(seasons) == 14
    return {"_about": "The gifts and guild missions of the live game server, written by dev/make-gift-data.py from its code (%s). "
                      "cards: band -> cards -> gifts -> [item, amount], item 0 is zenny; seasons: yearly, UTC." % ref,
            "cards": {b: [[c[s] for s in sorted(c)] for _n, c in sorted(v.items())] for b, v in cards.items()},
            "seasons": seasons, "missions": missions}


def day(md):
    """"12-31 03:00" -> "31 Dec"."""
    return "%d %s" % (int(md[3:5]), MONTHS[int(md[:2]) - 1])


def gift_sources(facts):
    """(sources, rows) in the form of hvmhfz_re item_sources_detail.json: the gifts as sources of their items."""
    def source(name, about, anchor, label):
        return {"name": name, "group": "event", "cur": "", "about": about, "guide": ["/login-gifts.html" + anchor, label]}

    sources = {
        "welcome-card": source("Welcome card (login gifts)", "Seven gifts for a new account, one on each day you play. The card also holds zenny.",
                               "#welcome", "How the welcome card works"),
        "weekly-card": source("Weekly card (login gifts)", "Four gifts to a card, one on each day you play. What you get follows your rank, "
                              "and each rank has four cards that take turns. The cards also hold zenny.", "#weekly", "How the weekly card works"),
        "seasonal-gifts": source("Seasonal gifts", "One gift for your account in each season of the year, for logging in once.",
                                 "#seasons", "All seasons and their dates")}
    rows = [{"src": "welcome-card", "item": item, "qty": qty, "when": "gift %d of 7" % step}
            for step, gift in enumerate(facts["cards"]["welcome"][0], 1) for item, qty in gift if item]
    for band, name in BANDS.items():
        cards = facts["cards"][band]
        at = {}
        for n, card in enumerate(cards, 1):
            for step, gift in enumerate(card, 1):
                for item, qty in gift:
                    if item:
                        at.setdefault((item, qty), {}).setdefault(step, []).append(n)
        for (item, qty), steps in at.items():
            when = "; ".join("gift %d" % step + ("" if len(on) == len(cards) else " of card%s %s" % (
                "s" if len(on) > 1 else "", " and ".join([", ".join(map(str, on[:-1]))] * (len(on) > 1) + [str(on[-1])])))
                for step, on in sorted(steps.items()))
            rows.append({"src": "weekly-card", "item": item, "qty": qty, "when": when, "gate": name})
    rows += [{"src": "seasonal-gifts", "item": item, "qty": qty, "when": "%s, %s to %s every year" % (SEASONS[s["key"]], day(s["start"]), day(s["end"]))}
             for s in facts["seasons"] for item, qty in s["items"]]
    return sources, rows


class Tables:
    """The tables of the two pages. Every method without a leading _ is a <!-- gifts:NAME --> block."""

    def __init__(self, facts):
        self.facts = facts
        self.items = {r[0]: r for r in load("data/items/index.json")["items"]}
        self.monsters = {i: m for m in load("data/monsters/index.json") for i in m.get("ids", [])}
        self.quests = {q["id"]: q for q in load("data/quests.json")["quests"]}
        self.offered = load("data/quest-where.json")["quests"]
        self.goals = load("data/quest-objectives.json")["quests"]

    def _item(self, id, qty=None):
        if not id:
            return '<span class="src-mat">%s zenny</span>' % format(qty, ",")
        row = self.items[id]
        amount = "" if qty is None else "%d " % qty
        return ('<a class="src-mat" href="/item.html?id=%d"><img src="/assets/icons/1x/%s.png" srcset="/assets/icons/2x/%s.png 2x" alt="" '
                'width="24" height="24" loading="lazy" decoding="async" /><span>%s%s</span></a>' % (id, row[2], row[2], amount, html.escape(row[1])))

    def _monster(self, id, amount):
        m = self.monsters[id]
        return ('<a class="src-mat" href="/monster.html?m=%s"><img src="/assets/monsters/icons/%s" alt="" width="24" height="24" loading="lazy" '
                'decoding="async" /><span>%d %s</span></a>' % (m["slug"], m["icon"], amount, html.escape(m["name"])))

    def _table(self, head, rows, extra="", kind="gift-table"):
        """Under 640 px each row of a gift-table is a card, its cells named by data-label; gift-nums stays a table (css/gifts.css)."""
        return '<table class="%s"%s>\n<thead><tr>%s</tr></thead>\n<tbody>\n%s\n</tbody></table>' % (
            kind, extra, "".join("<th>%s</th>" % h for h in head), "\n".join(
                "<tr%s>%s</tr>" % (attrs, "".join('<td data-label="%s"><div>%s</div></td>' % (html.escape(h), c) for h, c in zip(head, cells)))
                for attrs, cells in rows))

    def welcome(self):
        return self._table(["Gift", "Holds"], [
            ("", ["Gift %d" % n, "<br />".join(self._item(*i) for i in gift)]) for n, gift in enumerate(self.facts["cards"]["welcome"][0], 1)])

    def _weekly(self, band):
        return self._table(["Card", "Gift 1", "Gift 2", "Gift 3", "Gift 4"], [
            ("", ["Card %d" % n] + ["<br />".join(self._item(*i) for i in gift) for gift in card])
            for n, card in enumerate(self.facts["cards"][band], 1)])

    def _made(self, item, have):
        """The gear the season's items (HAVE: item -> amount) are enough for, by the item's recipes in data/uses, linked."""
        out = []
        ids = load("data/weapons/ids.json")
        for row in load("data/uses/%d.json" % item)["rows"]:
            if isinstance(row, dict):
                if row.get("s") == "cuff" and row["qty"] <= have[item] and all(have.get(i, 0) >= n for i, n in row.get("with", [])):
                    out.append('<a href="/item.html?id=%d">%s</a>' % (row["item"], html.escape(self.items[row["item"]][1])))
                continue
            slot, id, needs = row[:3]
            assert needs <= have[item], (item, row)
            name = html.escape(load("data/equipment/%s/names.json" % slot)["names"][id][0])
            letter = ids[slot][id] if slot in ids else "."         # "." = not in the weapon tables: the piece's own page
            page = "equipment.html?slot=%s&amp;id=" % slot if letter == "." else "weapons.html?type=%s&amp;w=" % ids["types"][ord(letter) - 97]
            out.append('<a href="/%s%d">%s</a>' % (page, id, name))
        return out

    def seasons(self):
        rows = []
        for s in self.facts["seasons"]:
            made = list(dict.fromkeys(m for item, _q in s["items"] for m in self._made(item, dict(s["items"]))))
            rows.append((' data-season-start="%s" data-season-end="%s"' % (s["start"], s["end"]), [
                "<strong>%s</strong>" % html.escape(SEASONS[s["key"]]),
                '<span class="gift-when">%s 03:00 UTC to %s 03:00 UTC</span>' % (day(s["start"]), day(s["end"])),
                "<br />".join(self._item(*i) for i in s["items"]), ", ".join(made)]))
        return self._table(["Season", "Dates", "Gift", "Makes"], rows, ' id="season-table"')

    def _bonus(self, m):
        name, step, unit = BONUS[m["bonus"]]
        return "%s +%d%s" % (name, step * m["level"], unit)

    def _goal(self, m):
        return "Deliver " + self._item(m["goal"], m["amount"]) if m["deliver"] else "Hunt " + self._monster(m["goal"], m["amount"])

    def _quests(self, m):
        out = []
        for id in WHERE[m["id"]]:
            place = [p for p in self.offered[str(id)]["places"] if p.get("sure", True) and "rotates" not in p.get("note", "")]
            assert self.offered[str(id)]["status"] == "offered" and place, "quest %d is not always offered" % id
            q = self.quests[id]
            if m["deliver"]:
                assert id in load("data/items/%d.json" % m["goal"])["gather"], (id, m)
            n = 0 if m["deliver"] else self._holds(id, m)
            facts = [q["rankNeed"].replace(" ", "\u00a0")] + (["%d in the quest" % n] if n > 1 else []) + (
                ["costs a Guild Ticket"] if place[0].get("note") == "Guild Ticket" else [])
            out.append('<a href="/quest.html?id=%d">%s</a> <span class="gift-facts">(%s)</span>' % (id, html.escape(q["name"]), ", ".join(facts)))
        return "<br />".join(out)

    def _holds(self, quest, m):
        return next(g[2] for g in self.goals[str(quest)]["o"] if g[0] not in (0, 2) and g[1] == m["goal"])

    def missions(self):
        return self._table(["Goal", "Bonus", "Quests"], [
            ("", [self._goal(m), self._bonus(m), self._quests(m)]) for m in self.facts["missions"]])

    def hunts(self):
        """How many quests a party needs: every guild member in it hands in each kill."""
        rows = []
        for m in self.facts["missions"]:
            if m["deliver"]:
                continue
            quest = max(WHERE[m["id"]], key=lambda q: self._holds(q, m))
            holds = self._holds(quest, m)
            q = self.quests[quest]
            rows.append((m, quest, [self._monster(m["goal"], m["amount"]) + '<br /><a href="/quest.html?id=%d">%s</a>%s' % (
                quest, html.escape(q["name"]), ' <span class="gift-facts">(%d in one)</span>' % holds if holds > 1 else "")]
                + [str(-(-m["amount"] // (holds * party))) for party in (1, 2, 4)]))
        rows.sort(key=lambda r: (int(r[2][3]), int(r[2][1])))
        return self._table(["Goal and quest", "Alone", "With 2", "With 4"], [("", r[2]) for r in rows], kind="gift-nums")

    def tickets(self):
        rows = sorted(self.facts["missions"], key=lambda m: (m["amount"] * m["tickets"], m["id"]))
        return self._table(["Goal", "For each 1, or to cancel", "For all of it"], [
            ("", [self._goal(m), str(m["tickets"]), str(m["amount"] * m["tickets"])]) for m in rows], kind="gift-nums")

    def block(self, name):
        if name.startswith("weekly-"):
            return self._weekly(name[7:])
        return getattr(self, name)()


def main(argv):
    check, folder, ref = "--check" in argv, None, "release-1228b"
    if "--erupe" in argv:
        folder = argv[argv.index("--erupe") + 1]
    if "--ref" in argv:
        ref = argv[argv.index("--ref") + 1]
    bad = []
    if folder:
        text = json.dumps(from_server(folder, ref), ensure_ascii=False, indent=1) + "\n"
        text = re.sub(r"\[\s+(-?\d+),\s+(\d+)\s+\]", r"[\1, \2]", text)
        if check:
            bad += ["dev/gifts-missions.json differs from the server's code"] if json.loads(FACTS.read_text()) != json.loads(text) else []
        else:
            FACTS.write_text(text, encoding="utf-8")
    tables = Tables(json.loads(FACTS.read_text(encoding="utf-8")))
    seen = []
    for page in PAGES:
        path = ROOT / page
        old = path.read_text(encoding="utf-8")
        seen += [m[1] for m in MARK.finditer(old)]
        new = MARK.sub(lambda m: "<!-- gifts:%s -->\n%s\n<!-- /gifts -->" % (m[1], tables.block(m[1])), old)
        if new != old and check:
            bad.append(page + ": its tables are out of date, run dev/make-gift-data.py")
        elif new != old:
            path.write_text(new, encoding="utf-8")
    want = {"welcome", "seasons", "missions", "hunts", "tickets"} | {"weekly-" + b for b in BANDS}
    if set(seen) != want or len(seen) != len(want):
        bad.append("tables on the pages: %s, expected %s" % (sorted(seen), sorted(want)))
    print("\n".join(bad) or "gift tables OK")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
