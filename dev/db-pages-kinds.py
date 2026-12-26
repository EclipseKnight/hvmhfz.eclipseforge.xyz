"""The item, quest and skill pages of dev/make-db-pages.py: static HTML that search engines can index, from the same
data the interactive pages (item.html, quest.html, skill.html) draw with JavaScript.

Which records get a page (the rest stay on the interactive pages only, which are not in the sitemap):
  - items: a named item that players can get on Hunsterverse (data/items/<id>.json has a "where", "offered",
    "gather", "fish" or "supply" entry: dev/make-source-data.py, from the live shops and quest lists), except
    decorations (data/uses/info kind "decoration", about 4,000 one-recipe pages: each skill page lists its
    decorations instead) and unused slots of the game's list (info "status");
  - quests: the quests a counter offers on Hunsterverse (data/quest-where.json status "offered");
  - skills: the skill trees of data/skills/index.json that armour, a decoration or a Road gem players can get gives.
Long lists are cut (the first rows, then "N more on the interactive page"), so a page stays small; the interactive
page keeps every row. The Hunsterverse Z box (data/hv/, dev/hunsterverse-values.md) comes first, as js/hv-values.js
shows it, so a page says what players get on our server before the original game's value.

Same input, same bytes: no dates, no randomness, every list in a fixed order.
"""
import datetime
import json
import re
from urllib.parse import quote
from functools import lru_cache

from places.table import COUNTERS

ITEM_TOP = 12        # source lines per group
DROP_TOP = 12        # monster drop rows
REWARD_TOP = 15      # quests that reward the item
USE_TOP = 8          # use lines per group
SKILL_ARMOUR_TOP = 30
# the same words as js/item.js CUSTOM_NOTE
CUSTOM_NOTE = ("Custom quests are made by players and approved by staff. A clear has room for 24 rewards, so some items "
               "of a custom quest with a long reward list may not come.")
TITLE_TAIL = " · MHF-ZZ"

GROUP_NAMES = {"shop": "Shops", "gacha": "Gacha", "event": "Events and gifts", "sky": "Sky Corridor",
               "craft": "Crafting", "exchange": "Exchanges and other rewards", "monster": "Monsters",
               "quest": "Quests"}
GROUP_ORDER = ["shop", "gacha", "event", "sky", "craft", "exchange", "monster", "quest"]
KINDS = {"material": "Material", "consumable": "Consumable", "tool": "Tool", "ammo": "Ammo", "book": "Book",
         "ticket-proof": "Ticket or proof", "coin": "Coin", "decoration": "Decoration",
         "road-gem": "Road gem (Sky Corridor Deco)", "felyne-jewel": "Partnya jewel", "skill-scroll": "Sigil",
         "sigil": "Sigil", "armor-sphere": "Armour sphere", "special-material": "Special material",
         "poogie": "Poogie item", "house": "House item", "pot": "Pot", "song": "Song"}
USE_GROUPS = [("use", "What it is for"), ("craft", "Crafting"), ("weapon", "Weapons"), ("armour", "Armour"),
              ("deco", "Decorations"), ("tower", "Sky Corridor"), ("exchange", "Exchanges"),
              ("trade", "Trade-ins and gacha"), ("quest", "Quests"), ("sell", "Sell it")]
OWN_USES = {"pouch": ("Item pouch", "use it from the item pouch during a quest"),
            "carry": ("Item pouch", "works while it is in your item pouch"),
            "ammo": ("Bowgun ammo", "load it into a bowgun"),
            "coating": ("Bow coating", "load it onto a bow's arrows"),
            "crystal": ("S.Crystal", "load it into a weapon that takes S.Crystals"),
            "cooking": ("Cooking ingredient", "the game marks it as a cooking item"),
            "deco": ("Decoration", "set it into a decoration slot"),
            "gem": ("Road gem (Sky Corridor Deco)", "set it into a Sky Corridor weapon"),
            "jewel": ("Partnya decoration", "set it into your Partnya's gear"),
            "sigil": ("Sigil", "gives a weapon a special effect")}
USE_SYS = {"combining": ("Item combining", "combining"), "combiner": ("Combiner", "combiner"),
           "deco": ("Smithy decoration", "smithy-decorations"), "cuff": ("Skill cuff workshop", "cuff-workshop"),
           "tower": ("Sky Corridor smithy", "tower-smithy"), "tower-gem": ("Sky Corridor Decos", "tower-gems"),
           "gem-mixer": ("Gem mixer", "gem-mixer"), "tower-up": ("Sky Corridor weapon upgrade", None),
           "series": ("Series Quests exchange", "series-exchange"),
           "medal": ("Guild Medal Exchange", "guild-medal-exchange"),
           "guild-ticket": ("Guild hall store", "guild-ticket-exchange")}
SLOT_NAMES = {"head": "Head", "chest": "Chest", "arms": "Arms", "waist": "Waist", "legs": "Legs",
              "melee": "Melee", "ranged": "Ranged"}
WHERE_PATCH = {"stable": "stable patch only", "pre": "pre-release patch (Test land) only"}
HV_LEAD = {"item": "What you get on our server, first. The original game's value is kept beside it for the record.",
           "quest": "What this quest is on our server, first. The original game's value is kept beside it for the record."}


class Kinds:
    """Loads the data once; item(), quest() and skill() return (title, description, hero, sections) for a page."""

    def __init__(self, root, e, table, clip):
        self.root, self.e, self.table, self.clip = root, e, table, clip
        self.items_index = {r[0]: r for r in self.json("data/items/index.json")["items"]}
        info = {}
        for p in sorted((root / "data" / "uses" / "info").glob("*.json")):
            info.update({int(k): v for k, v in json.loads(p.read_text(encoding="utf-8"))["items"].items()})
        self.info = info
        src = self.json("data/sources/index.json")
        self.sources = {r[0]: r for r in src["sources"]}
        self.custom = src.get("custom") or {}   # approved custom quests: id -> [title, rank, place]; no quest page
        gindex = self.json("data/monsters/game/index.json")
        self.monster_slug = {int(k): v[1] for k, v in gindex.items() if v[1]}
        self.monster_slug_by_name = {m["name"]: m["slug"] for m in self.json("data/monsters/index.json")}
        self.where = self.json("data/quest-where.json")["quests"]
        self.quest_list = self.json("data/quests.json")["quests"]
        self.skills_index = self.json("data/skills/index.json")
        self.weapon_ids = self.json("data/weapons/ids.json")
        self.hv_quests = self.json("data/hv/quests.json")
        # holiday quests (data/holidays.json, dev/make-holidays.py): quest id -> (season, its quest entry)
        self.holidays = {q["id"]: (season, q) for season in self.json("data/holidays.json")["seasons"]
                         for q in season["quests"]}
        # which records get a page, decided once so every page links the others the same way
        self.item_pages = sorted(int(p.stem) for p in (root / "data" / "items").glob("*.json")
                                 if p.stem.isdigit() and self.item_wanted(self.item_detail(int(p.stem))))
        self.item_set = set(self.item_pages)
        self.quest_pages = sorted(q["id"] for q in self.quest_list
                                  if (self.where.get(str(q["id"])) or {}).get("status") == "offered")
        self.quest_set = set(self.quest_pages)
        self.skill_pages = sorted(t[0] for t in self.skills_index["trees"] if self.skill_wanted(t[0]))
        self.skill_set = set(self.skill_pages)

    # ---------- data ----------

    def json(self, rel):
        return json.loads((self.root / rel).read_text(encoding="utf-8"))

    def item_detail(self, iid):
        # read each time, not cached: the item files are 46 MB, and sources-auto runs this in about 550 MB
        path = self.root / "data" / "items" / f"{iid}.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None

    def item_wanted(self, d):
        if not d or not d.get("name"):
            return False
        info = self.info.get(d["id"]) or {}
        if info.get("status") or info.get("kind") == "decoration":
            return False
        if not re.search(r"[A-Za-z]", d["name"]) or d["name"].lower() in ("none", "item"):
            return False
        return any(d.get(k) for k in ("where", "offered", "gather", "fish", "supply"))

    def item_name(self, iid):
        row = self.items_index.get(iid)
        return row[1] if row else f"Item {iid}"

    def item_href(self, iid):
        return f"/db/item/{iid}.html" if iid in self.item_set else f"/item.html?id={iid}"

    def quest_href(self, qid):
        return f"/db/quest/{qid}.html" if qid in self.quest_set else f"/quest.html?id={qid}"

    def monster_href(self, slug):
        return f"/db/monster/{slug}.html"

    @lru_cache(maxsize=None)
    def quest_piece(self, shard):
        path = self.root / "data" / "quests" / "pieces" / f"{shard}.json"
        return json.loads(path.read_text(encoding="utf-8"))["quests"] if path.exists() else {}

    @lru_cache(maxsize=None)
    def reward_shard(self, shard):
        path = self.root / "data" / "quests" / "rewards" / f"{shard}.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"names": {}, "quests": {}}

    @lru_cache(maxsize=None)
    def hv_items(self, shard):
        path = self.root / "data" / "hv" / "items" / f"{shard}.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}

    @lru_cache(maxsize=None)
    def equipment_names(self, slot):
        path = self.root / "data" / "equipment" / slot / "names.json"
        return json.loads(path.read_text(encoding="utf-8"))["names"] if path.exists() else []

    def uses(self, iid):
        path = self.root / "data" / "uses" / f"{iid}.json"
        return json.loads(path.read_text(encoding="utf-8"))["rows"] if path.exists() else []

    @lru_cache(maxsize=None)
    def skill_tree(self, tid):
        return self.json(f"data/skills/{tid}.json")

    def skill_wanted(self, tid):
        path = self.root / "data" / "skills" / f"{tid}.json"
        if not path.exists():
            return False
        t = self.skill_tree(tid)
        return any(r[5] for r in t["armour"]) or any(r[5] for r in t["decorations"]) or any(r[4] for r in t["automatic"])

    # ---------- small pieces ----------

    @staticmethod
    def num(n):
        return f"{n:,}" if isinstance(n, int) else f"{n:g}" if isinstance(n, float) else str(n)

    @staticmethod
    def pct(v):
        if v is None:
            return "-"
        steps = 100 if v < 0.1 else 10   # as js/item.js pct: 0.04% must not read 0%
        r = round(v * steps) / steps
        return f"{r:g}%"

    def plural(self, n, word, many=None):
        return f"{self.num(n)} {word if n == 1 else (many or word + 's')}"

    def link(self, href, text, cls=None):
        return f'<a{f" class={chr(34)}{cls}{chr(34)}" if cls else ""} href="{self.e(href)}">{self.e(text)}</a>'

    def item_link(self, iid, qty=0):
        return self.link(self.item_href(iid), self.item_name(iid) + (f" x{qty}" if qty else ""))

    def section(self, sid, title, body, note=""):
        head = (f'<div class="panel-head"><h2>{self.e(title)}</h2><span class="panel-note">{self.e(note)}</span></div>'
                if note else f'<h2 class="panel-head">{self.e(title)}</h2>')
        return f'<section class="panel" id="{sid}">\n{head}\n{body}\n</section>'

    def hv_box(self, changes, kind):
        """The red-outlined Hunsterverse Z section, every change shown (js/hv-values.js box())."""
        def value(parts):
            out = []
            for p in parts or []:
                if isinstance(p, str):
                    out.append(self.e(p))
                    continue
                name = p[1] or f"Item {p[0]}"
                out.append(self.item_link(p[0]) if p[0] is not None and p[1] == self.item_name(p[0]) else
                           (self.link(self.item_href(p[0]), name) if p[0] is not None else self.e(name)))
                if p[2]:
                    out.append(" " + self.e(p[2]))
            return "".join(out)
        rows = []
        for c in changes:
            what = self.link(c["href"], c["what"]) if c.get("href") else self.e(c["what"])
            rows.append('<li class="hv-values-row">'
                        f'<p class="hv-values-what">{what}</p>'
                        f'<div class="hv-values-hv"><span class="hv-values-label">Hunsterverse Z</span>'
                        f'<span class="hv-values-val">{value(c.get("hv"))}</span></div>'
                        f'<div class="hv-values-orig"><span class="hv-values-label">Original game value</span>'
                        f'<span class="hv-values-val">{value(c.get("orig"))}</span></div>'
                        + (f'<p class="hv-values-note">{self.e(c["note"])}</p>' if c.get("note") else "") + "</li>")
        tag = "1 change on our server" if len(changes) == 1 else f"{len(changes)} changes on our server"
        return ('<section class="hv-values" id="hunsterverse-z" aria-labelledby="hunsterverse-z-title">'
                f'<div class="hv-values-head"><h2 id="hunsterverse-z-title">Hunsterverse Z</h2>'
                f'<span class="hv-values-tag">{tag}</span></div>'
                f'<p class="hv-values-lead">{self.e(HV_LEAD[kind])}</p>'
                f'<ol class="hv-values-list">{"".join(rows)}</ol></section>')

    def more_line(self, shown, total, href, what):
        if total <= shown:
            return ""
        return (f'<p class="note-text">{self.e(self.num(total - shown))} more {self.e(what)} on '
                f'<a href="{self.e(href)}">the interactive page</a>.</p>')

    # ---------- items ----------

    def row_facts(self, r, cur):
        parts = []
        c = r.get("cur") or cur or ""
        if r.get("price") is not None:
            parts.append((f"x{self.num(r['qty'])} for " if (r.get("qty") or 0) > 1 else "") + self.num(r["price"])
                         + (f" {c}" if c else ""))
        elif (r.get("qty") or 0) > 1 or r.get("qty_max"):
            parts.append(f"x{self.num(r['qty'])}" + (f"-{r['qty_max']}" if r.get("qty_max") else ""))
        if r.get("chance") is not None:
            parts.append(self.pct(r["chance"]) + (" chance" if r.get("mats") or (r.get("note") and "gems" in r["note"])
                                                  else " a draw"))
        for key in ("when", "gate"):
            if r.get(key):
                parts.append(str(r[key]))
        if r.get("limit"):
            parts.append(f"limit {r['limit']}")
        if r.get("builtin"):
            parts.append("the game's own row")
        if r.get("note"):
            parts.append(str(r["note"]))
        return parts

    def where_line(self, sid, r):
        e = self.e
        if sid == "monster":
            slug = self.monster_slug.get(r.get("monster"))
            head = self.link(self.monster_href(slug), r["name"]) if slug else e(r["name"])
            facts = " · ".join(x for x in [r.get("when"), ", ".join(r.get("methods") or []), r.get("note")] if x)
            return f'<li class="where-line"><span class="where-src">{head}</span><span class="where-facts">{e(facts)}</span></li>'
        s = self.sources.get(sid)
        head = self.link(f"/source.html?id={quote(sid)}", s[1]) if s else e(sid)
        facts = self.row_facts(r, s[3] if s else "")
        if r.get("badges"):
            facts.append("badge " + ", ".join(b[1] + (f" ({b[2]})" if len(b) > 2 and b[2] else "") for b in r["badges"]))
        out = f'<li class="where-line"><span class="where-src">{head}</span>'
        if facts:
            out += f'<span class="where-facts">{e(" · ".join(facts))}</span>'
        mats = [self.item_link(m[0], m[1]) for m in r.get("mats") or []]
        mats += [e(f"{p[2] or 'piece ' + str(p[1])} ({p[0]})") for p in r.get("pieces") or []]
        if mats:
            out += f'<span class="where-mats">from {", ".join(mats)}</span>'
        return out + "</li>"

    def where_section(self, d):
        e = self.e
        where = d.get("where") or []
        offered = d.get("offered") or []
        kinds = [(d.get("gather") or [], "gathering", "Gathering in quests", ""),
                 (d.get("fish") or [], "fishing", "Fishing in quests", ""),
                 (d.get("supply") or [], "quest-supply-box", "Quest supply box", "in that quest only: taken back when it ends")]
        kinds = [k for k in kinds if k[0]]
        groups = {}
        for sid, r in where:
            g = "monster" if sid == "monster" else (self.sources.get(sid) or [None, None, "exchange"])[2] or "exchange"
            groups.setdefault(g, []).append((sid, r))
        ways = len(where) + (1 if offered else 0) + len(kinds)
        blocks = []
        for g in GROUP_ORDER:
            lines = []
            if g == "quest":
                if offered:
                    lines.append('<li class="where-line"><span class="where-src">' + self.link("/source.html?id=quest-rewards", "Quest rewards")
                                 + f'</span><span class="where-facts">{e(self.plural(len(offered), "quest"))} players can start · '
                                 '<a href="#rewards">see Rewarded by</a></span></li>')
                    lines += [f'<li class="where-line"><span class="where-src">{self.custom_quest(q)}</span>'
                              + (f'<span class="where-facts">{e(self.custom_info(q)[2])}</span>' if self.custom_info(q)[2] else "")
                              + "</li>" for q in dict.fromkeys(r[0] for r in d.get("custom") or [])]
                for ids, sid, label, note in kinds:
                    lines.append('<li class="where-line"><span class="where-src">' + self.link(f"/source.html?id={quote(sid)}", label)
                                 + f'</span><span class="where-facts">{e(self.plural(len(ids), "quest"))} players can start'
                                 + (f" · {e(note)}" if note else "") + "</span></li>")
                rows = []
            else:
                rows = groups.get(g) or []
                lines = [self.where_line(sid, r) for sid, r in rows[:ITEM_TOP]]
            if not lines:
                continue
            blocks.append(f'<div class="where-group"><h3>{e(GROUP_NAMES[g])}</h3><ul class="where-list">{"".join(lines)}</ul>'
                          + self.more_line(ITEM_TOP, len(rows), f"/item.html?id={d['id']}#where", "sources in this group")
                          + "</div>")
        unlisted = d.get("unlisted") or [0, 0]
        if unlisted[0] or unlisted[1]:
            blocks.append(f'<p class="note-text">Also in {e(self.num(unlisted[0] + unlisted[1]))} quest files that no quest '
                          "list offers (not counted).</p>")
        return self.section("where", "Where to get it", "\n".join(blocks), self.plural(ways, "way"))

    def eq_name(self, slot, eid):
        names = self.equipment_names(slot)
        entry = names[eid] if 0 <= eid < len(names) else 0
        return entry[0] if entry else f"{SLOT_NAMES.get(slot, slot)} {eid}"

    def eq_entry(self, slot, eid):
        names = self.equipment_names(slot)
        entry = names[eid] if 0 <= eid < len(names) else 0
        return entry or None

    def weapon_type(self, slot, eid):
        ids = self.weapon_ids.get(slot) or ""
        ch = ids[eid] if 0 <= eid < len(ids) else "."
        if ch == ".":
            return SLOT_NAMES[slot]
        name = self.weapon_ids["types"][ord(ch) - 97].replace("-", " ")
        return name[:1].upper() + name[1:]

    def use_line(self, r, info):
        e = self.e
        facts, fx = [], None
        if isinstance(r, list):  # [slot, id, qty, kind]
            slot, eid = r[0], r[1]
            entry = self.eq_entry(slot, eid)
            head = self.link(f"/equipment.html?slot={slot}&id={eid}", self.eq_name(slot, eid))
            facts.append(f"x{self.num(r[2])}")
            kind = r[3] if len(r) > 3 else ""
            if kind == "t":
                facts.append("transmog unlock")
            elif kind == "u":
                facts.append(f"upgrade from {self.eq_name(slot, entry[2])}" if entry and entry[2] else "upgrade")
            else:
                facts.append("to make it")
            facts.append(self.weapon_type(slot, eid) if slot in ("melee", "ranged") else SLOT_NAMES.get(slot, slot))
            if entry and entry[1]:
                facts.append(f"rarity {entry[1]}")
        elif r.get("g") == "quest":
            head = self.link(self.quest_href(r["quest"]), r["name"])
            facts += [f"deliver x{self.num(r['qty'])}", f"{r['obj']} objective"]
        elif r.get("s") == "tower-up":
            head = self.link(f"/equipment.html?slot={r['eq'][0]}&id={r['eq'][1]}", self.eq_name(r["eq"][0], r["eq"][1]))
            facts += [f"{r['stat']} to its maximum ({self.plural(r['levels'], 'level')})", f"x{self.num(r['qty'])} in all"]
        elif r.get("text"):  # told in a sentence (dev/make-use-data.py)
            head = self.link(r["page"], r["name"]) if r.get("page") else e(r["name"])
            facts.append(r["text"])
        elif r.get("g") == "use":
            own = OWN_USES.get(r["s"], (r["s"], ""))
            head = e(own[0])
            fx = info.get("fx") if r["s"] in ("pouch", "carry") else None
            if own[1]:
                facts.append(own[1])
            if r["s"] in ("deco", "gem") and info.get("slots"):
                facts.append(self.plural(info["slots"], "slot"))
        elif r.get("s") in ("fp-trade", "gcp-sell"):
            fp = r.get("s") == "fp-trade"
            head = e("Frontier Point exchange" if fp else "GCP sell list")
            facts.append(f"trade in x{self.num(r['qty'])} for {self.num(r['fp'] if fp else r['gcp'])}"
                         + (" Frontier Points" if fp else " GCP"))
        elif r.get("s") == "gacha":
            sid = f"gacha-{r['gacha']}"
            name = r.get("name") or f"Gacha {r['gacha']}"
            head = self.link(f"/source.html?id={quote(sid)}", name) if sid in self.sources else e(name)
            facts.append(f"gacha cost: x{self.num(r['qty'])} for {self.plural(r['rolls'], 'draw')}")
        elif r.get("s") == "gem-mixer":
            head = e(f"Any {r['any']}+ Sky Corridor gems")
            facts.append(f"a random gem, {self.plural(len(r['made']), 'possible result')}")
        else:
            head = self.item_link(r["item"], r["n"] if (r.get("n") or 0) > 1 else 0)
            facts.append(f"x{self.num(r['qty'])}")
            if r.get("price") is not None:
                facts.append(self.num(r["price"]) + (f" {r['cur']}" if r.get("cur") else ""))
            if r.get("note"):
                facts.append(str(r["note"]))
        sys_ = USE_SYS.get(r.get("s")) if isinstance(r, dict) else None
        sys_html = ""
        if sys_:
            sys_html = (self.link(f"/source.html?id={quote(sys_[1])}", sys_[0]) if sys_[1] and sys_[1] in self.sources
                        else e(sys_[0])) + " · "
        out = (f'<li class="where-line"><span class="where-src">{head}</span>'
               f'<span class="where-facts">{sys_html}{e(" · ".join(facts))}</span>')
        if fx:
            out += '<ul class="item-fx">' + "".join(f"<li>{e(x)}</li>" for x in fx) + "</ul>"
        if isinstance(r, dict) and r.get("with"):
            out += '<span class="where-mats">with ' + ", ".join(self.item_link(m[0], m[1]) for m in r["with"]) + "</span>"
        return out + "</li>"

    def uses_section(self, d, info):
        e = self.e
        rows = self.uses(d["id"])
        needs = d.get("quests") or []
        groups = {}
        for r in rows:
            g = ("weapon" if r[0] in ("melee", "ranged") else "armour") if isinstance(r, list) else r.get("g")
            groups.setdefault(g, []).append(r)
        total = len(rows) + len(needs)
        if not total and info and info.get("why"):
            return self.section("uses", "Used for", '<p class="empty-state">' + e(
                "Nothing uses it. " + info["why"][1] + ("" if info.get("sell") else " It can't be sold either.")) + "</p>")
        if not total:
            sell = f"sells for {self.num(info['sell'])} z" if info.get("sell") else "it can't be sold for zenny" if info else ""
            return self.section("uses", "Used for", '<p class="empty-state">' + e(
                "No known use" + (f": {sell}." if sell else ".") + " No recipe, piece of equipment, Sky Corridor upgrade, exchange, "
                "trade-in or quest takes it, and its game data marks no other use.") + "</p>")
        blocks = []
        for key, title in USE_GROUPS:
            lines = [self.use_line(r, info) for r in (groups.get(key) or [])[:USE_TOP]]
            count = len(groups.get(key) or [])
            if key == "quest" and needs:
                lines.insert(0, '<li class="where-line"><span class="where-src"><a href="#needs">Needed to enter</a></span>'
                             f'<span class="where-facts">{e(self.plural(len(needs), "quest takes", "quests take"))} it from '
                             "your box when you accept them</span></li>")
            if not lines:
                continue
            blocks.append(f'<div class="where-group"><h3>{e(title)} · {e(self.num(count + (1 if key == "quest" and needs else 0)))}</h3>'
                          f'<ul class="where-list">{"".join(lines)}</ul>'
                          + self.more_line(USE_TOP, count, f"/item.html?id={d['id']}#uses", e(title.lower())) + "</div>")
        return self.section("uses", "Used for", "\n".join(blocks), self.plural(total, "use"))

    def drops_section(self, d):
        drops = sorted(d.get("drops") or [], key=lambda x: -(x.get("pct") or 0))
        if not drops:
            return ""
        monsters = {x.get("slug") or x.get("monster") for x in drops}
        rows = []
        for x in drops[:DROP_TOP]:
            who = self.link(self.monster_href(x["slug"]), x["monster"]) if x.get("slug") else self.e(x["monster"])
            rows.append([who, self.e(x.get("rank") or "-"), self.e((x.get("method") or "-") + (" *" if x.get("game") else "")),
                         f'<td class="num">x{x.get("qty") or 1}</td>', f'<td class="num">{self.pct(x.get("pct"))}</td>'])
        note = ('<p class="note-text">* From the game\'s own drop tables, for a monster the community tables don\'t list with '
                "this item.</p>" if any(x.get("game") for x in drops) else "")
        return self.section("drops", "Dropped by",
                            self.table(["Monster", "Rank", "How", "Qty", "Chance"], rows, "item-drops")
                            + self.more_line(DROP_TOP, len(drops), f"/item.html?id={d['id']}#drops", "drop rows") + note,
                            f"{self.plural(len(monsters), 'monster')}, {self.plural(len(drops), 'table row')}")

    @staticmethod
    def reward_when(when):
        base, nth, n = (when or "").rpartition(" #")   # one of several groups with this id (js/item.js rewardWhen)
        if nth:
            return f"Large monster {n}" if base == "condition 0x8008" else f"{Kinds.reward_when(base)}, list {n}"
        if when == "every clear":
            return "Every clear"
        if when == "main target":
            return "Main target"
        if (when or "").startswith("sub-target"):
            return "Sub-target " + when[-1]
        if (when or "").startswith("extra condition"):
            return "Extra condition " + when[-1]
        return (when[:1].upper() + when[1:]) if when else "-"

    def custom_info(self, qid):
        """[title, rank, place] of a custom quest (player text: always escaped)."""
        info = self.custom.get(str(qid)) or ["", "", ""]
        return [info[0] or f"Custom quest {qid}"] + info[1:]

    def custom_quest(self, qid):
        return f'<span>{self.e(self.custom_info(qid)[0])}</span> <span class="badge">custom quest</span>'

    def rewards_section(self, d):
        """The best chance is of the game's own quests: a custom quest's chance is per draw of one of many groups,
        and a clear has room for 24 rewards only (js/item.js rewardsPanel)."""
        offered = set(d.get("offered") or [])
        own = [r for r in d.get("rewards") or [] if r[0] in offered]
        custom = [[r[0], self.custom_info(r[0])[0], self.custom_info(r[0])[1], *r[1:]] for r in d.get("custom") or []]
        rewards = sorted(custom + own, key=lambda r: -r[5])
        if not rewards:
            return ""
        count = len({r[0] for r in rewards})
        best = own[0] if own else None
        mine = {r[0] for r in custom}
        rows = [[(self.custom_quest(r[0]) if r[0] in mine else self.link(self.quest_href(r[0]), r[1]))
                 + f' <span class="item-quest-id">#{r[0]}</span>',
                 self.e(r[2] or "-"), self.e(self.reward_when(r[3])), f'<td class="num">x{self.e(r[4])}</td>',
                 f'<td class="num">{self.pct(r[5])}</td>'] for r in rewards[:REWARD_TOP]]
        body = ((f'<p class="note-text">Best chance: {self.pct(best[5])} from {self.e(best[1])} '
                 f"({self.e((best[2] + ', ') if best[2] else '')}{self.e(self.reward_when(best[3]))}).</p>" if best else "")
                + self.table(["Quest", "Rank", "When", "Qty", "Chance"], rows, "item-rewards")
                + self.more_line(REWARD_TOP, len(rewards), f"/item.html?id={d['id']}#rewards", "reward rows")
                + '<p class="note-text">Only quests a counter offers on Hunsterverse. Chance of the item on one draw of '
                  "that reward group." + (" " + self.e(CUSTOM_NOTE) if custom else "") + "</p>")
        return self.section("rewards", "Rewarded by", body, self.plural(count, "quest") + " players can start")

    def needs_section(self, d):
        quests = d.get("quests") or []
        if not quests:
            return ""
        lines = "".join(f'<li>{self.link(self.quest_href(q["id"]), q["name"])}<span class="item-quest-count">x{q.get("count") or 1}</span></li>'
                        for q in quests)
        return self.section("needs", "Needed to enter",
                            '<p class="note-text">These quests take the item from your box when you accept them.</p>'
                            f'<ul class="item-quests">{lines}</ul>', self.plural(len(quests), "quest"))

    def item(self, iid):
        e = self.e
        d = self.item_detail(iid)
        row = self.items_index.get(iid) or [iid, d["name"], "", "", 0]
        info = self.info.get(iid) or {}
        name = d["name"]
        title = f"{name} – where to get it, uses{TITLE_TAIL}"
        # the description: what the item is, then its main ways in, from the same data as the page
        bits = []
        kind = KINDS.get(info.get("kind"))
        sids = []
        for sid, _r in d.get("where") or []:
            if sid != "monster" and sid not in sids:
                sids.append(sid)
        mons = []
        for sid, r in d.get("where") or []:
            if sid == "monster" and r["name"] not in mons:
                mons.append(r["name"])
        if sids:
            first = (self.sources.get(sids[0]) or [None, sids[0]])[1]
            bits.append(f"from {first}" + (f" and {self.plural(len(sids) - 1, 'more source')}" if len(sids) > 1 else ""))
        if mons:
            bits.append(f"from {mons[0]}" + (f" and {self.plural(len(mons) - 1, 'more monster')}" if len(mons) > 1 else ""))
        if d.get("offered"):
            bits.append(f"a reward of {self.plural(len(d['offered']), 'quest')} players can start")
        if d.get("gather"):
            bits.append(f"gathered in {self.plural(len(d['gather']), 'quest')}")
        uses = self.uses(iid)
        desc = self.clip(f"{name}" + (f" ({kind.lower()})" if kind else "") + " in Monster Hunter Frontier ZZ on Hunsterverse: "
                         + ("; ".join(bits) if bits else "where to get it") + "."
                         + (f" Used in {self.plural(len(uses), 'recipe or exchange', 'recipes and exchanges')}." if uses else ""))
        icon = (f'<div class="item-hero-art"><img src="/assets/icons/1x/{e(row[2])}.png" srcset="/assets/icons/1x/{e(row[2])}.png 32w, '
                f'/assets/icons/2x/{e(row[2])}.png 64w" sizes="64px" alt="" width="64" height="64" /></div>' if row[2] else "")
        facts = []
        if kind:
            facts.append(("Type", kind))
        if info.get("r"):
            facts.append(("Rarity", str(info["r"])))
        if info.get("stack"):
            facts.append(("Carry limit", self.num(info["stack"])))
        if info.get("buy"):
            facts.append(("Buy", f"{self.num(info['buy'])} z"))
        if info:
            facts.append(("Sell", f"{self.num(info['sell'])} z" if info.get("sell") else "can't be sold"))
        about = ""
        if info.get("desc"):
            about = f'<p class="item-desc">{e(info["desc"])}</p>'
            if info.get("from") == "site":
                about += '<p class="note-text item-desc-note">Translated for this site: the game still shows this description in Japanese.</p>'
        called = "also known as" if len(row) > 5 else "the server's item list calls it"  # as js/item.js
        aka = f" · {called} {e(row[3])}" if row[3] else ""
        hero = (f'<header class="item-hero">{icon}<div class="item-hero-info"><p class="kicker">Item</p>'
                f'<h1 class="names-item">{e(name)}</h1>'
                f'<p class="page-sub">Item id {iid} (hex {iid:04X}){aka}</p>{about}'
                + ('<ul class="item-facts">' + "".join(f'<li><span class="item-fact-label">{e(k)}</span> {e(v)}</li>' for k, v in facts) + "</ul>"
                   if facts else "")
                + '<div class="monster-hero-actions">' + self.link(f"/item.html?id={iid}", "Open the interactive page", "btn btn-primary")
                + self.link(f"/items.html?q={quote(name)}", "Search Items", "ghost-btn small") + "</div></div></header>")
        sections = []
        hv = self.hv_items(iid // 1024).get(str(iid))
        if hv:
            sections.append(self.hv_box(hv, "item"))
        sections.append(self.where_section(d))
        sections.append(self.uses_section(d, info))
        sections += [s for s in (self.drops_section(d), self.rewards_section(d), self.needs_section(d)) if s]
        return title, desc, hero, sections

    # ---------- quests ----------

    def holiday_line(self, season, q):
        """The quest's season in words that stay true from year to year (the live row's yearly window)."""
        e = self.e
        rows = q.get("listed") or []
        name = season["name"]
        if any(not r["active"] for r in rows):
            text = f"{name} quest, on the event quest list all year"
        elif rows:
            r = rows[0]
            d = datetime.datetime.strptime(r["start"], "%Y-%m-%dT%H:%M:%SZ")
            text = (f"{name} quest: on the event quest list every year from {d.day} {d.strftime('%b')} "
                    f"{d.strftime('%H:%M')} UTC for {r['active']} days")
        else:
            text = f"{name} quest, not turned on on our server yet"
        return e(text) + " · " + self.link(f"/holidays.html#{season['key']}", "Holiday events")

    def quest(self, qid):
        e = self.e
        q = self.quest_piece(qid // 1000)[str(qid)]
        details = q.get("details") or {}
        where = q.get("where") or self.where.get(str(qid)) or {}
        name = q.get("name") or f"Quest {qid}"
        rank = q.get("rank")
        title = f"{name}" + (f" ({rank})" if rank else "") + f" – quest rewards, monsters{TITLE_TAIL}"
        objective = details.get("objectiveEn") or q.get("objective") or q.get("objectiveJp")
        shard = self.reward_shard(qid // 1000)
        rq = shard["quests"].get(str(qid))
        places = [p for p in where.get("places") or [] if p.get("sure") is not False]
        desc_bits = [f"{q.get('category') or 'Quest'}" + (f", {rank}" if rank else "")]
        if q.get("monsters"):
            desc_bits.append(", ".join(q["monsters"]))
        if objective:
            desc_bits.append(objective)
        if details.get("minutes"):
            desc_bits.append(f"{details['minutes']} min")
        if details.get("rewardMoney"):
            desc_bits.append(f"{details['rewardMoney']:,}z reward")
        desc = self.clip(f"{name}, a Monster Hunter Frontier ZZ quest on Hunsterverse: " + " · ".join(desc_bits)
                         + ". Where to take it, the rewards and the monsters' HP.")
        sub = [self.link(f"/quests.html?q={quote(q.get('category') or '')}", q.get("category") or "Quest")]
        if q.get("area"):
            sub.append(e(q["area"]))
        sub.append(f"quest {qid}")
        hero = (f'<header class="page-head"><p class="kicker">Quest</p><h1>{e(name)}</h1><p class="page-sub">{" · ".join(sub)}</p>'
                '<div class="monster-hero-actions">' + self.link(f"/quest.html?id={qid}", "Open the interactive page", "btn btn-primary")
                + self.link("/quests.html", "All quests", "ghost-btn small") + "</div></header>")
        sections = []
        hv = self.hv_quests.get(str(qid))
        if hv:
            sections.append(self.hv_box(hv, "quest"))
        rows = [("Category", e(q.get("category") or "-"))]
        if rank:
            more = (f" · needs {q['rankNeed']}" if q.get("rankNeed") else "") + \
                   (f" · {q['form']}" if q.get("form") and not rank.startswith(q["form"]) else "")
            rows.append(("Rank", self.link(f"/quests.html?rank={quote(rank)}", rank) + e(more)))
        place_lines = []
        for p in where.get("places") or []:
            more = [x for x in [f"needs {p['need']}" if p.get("need") else "", WHERE_PATCH.get(p.get("patch"), ""), p.get("note") or ""] if x]
            line = p["path"] + (f" ({'; '.join(more)})" if more else "")
            counter = p["path"].split(" > ")[0]
            text = self.link("/" + COUNTERS[counter], counter) + e(line[len(counter):]) if counter in COUNTERS else e(line)
            place_lines.append(f'<div class="quest-where-place">{text}' + ("" if p.get("sure") is not False else " (not sure)") + "</div>")
        rows.append(("Where to take it on Hunsterverse", "".join(place_lines) or "A counter offers it"))
        if qid in self.holidays:
            rows.append(("Holiday event", self.holiday_line(*self.holidays[qid])))
        rows.append(("Area", e(q.get("area") or "-")))
        if objective:
            jp = f'<div class="cell-sub muted">{e(details["objectiveJp"])}</div>' if details.get("objectiveEn") and details.get("objectiveJp") else ""
            rows.append(("Objective", e(objective) + jp))
        for key, label in (("subA", "Sub-objective A"), ("subB", "Sub-objective B")):
            en, jp = details.get(key + "En"), details.get(key + "Jp")
            if en or jp:
                rows.append((label, e(en or jp) + (f'<div class="cell-sub muted">{e(jp)}</div>' if en and jp else "")))
        if details.get("clientEn") or details.get("client"):
            rows.append(("Client", e(details.get("clientEn") or details.get("client"))))
        if details.get("minutes"):
            rows.append(("Time limit", f"{details['minutes']} minutes"))
        if details.get("rewardMoney") is not None:
            rows.append(("Reward money", f"{details['rewardMoney']:,}z"))
        if details.get("zenny") is not None:
            rows.append(("Contract fee", f"{details['zenny']:,}z"))
        if details.get("requirementItemId"):
            rows.append(("Requirement", self.item_link(details["requirementItemId"]) + f" x{e(details.get('requirementCount') or 1)}"))
        if q.get("nameJp") and q["nameJp"] != name:
            rows.append(("Original title", e(q["nameJp"])))
        facts = ('<div class="table-wrap"><table class="data-table quest-facts"><tbody>'
                 + "".join(f'<tr><th>{e(k)}</th><td style="white-space:normal">{v}</td></tr>' for k, v in rows)
                 + "</tbody></table></div>")
        about = details.get("descriptionEn")
        if about:
            facts = f'<p class="quest-about">{e(" ".join(about.split()))}</p>' + facts
        sections.append(self.section("quest", "Quest", facts))
        if q.get("monsters"):
            mons = []
            for m in q["monsters"]:
                slug = self.monster_slug_by_name.get(m)
                mons.append(f"<li>{self.link(self.monster_href(slug), m) if slug else e(m)}</li>")
            hp = ""
            if rq and rq.get("monsters"):
                hp_rows = []
                for m in rq["monsters"]:
                    slug = self.monster_slug.get(m[0])
                    hp_rows.append([self.link(self.monster_href(slug), m[1]) if slug else e(m[1] or f"Monster {m[0]}"),
                                    e(f"{m[2]:,}" if m[2] else "-")])
                hp = (self.table(["Monster", "HP"], hp_rows, "quest-hp")
                      + f'<p class="note-text">{e((rq["rank"] + ", ") if rq.get("rank") else "")}monster level {e(rq.get("level"))}: '
                        "base HP times that level's multiplier. Some monsters spawn up to 2 levels higher, which this does not add.</p>")
            sections.append(self.section("monsters", "Monsters", f'<ul class="item-quests">{"".join(mons)}</ul>{hp}'))
        if rq and rq.get("rewards"):
            groups = []
            for g in rq["rewards"]:
                items = [[self.item_link(it[0]) if it[0] else "Nothing", f'<td class="num">x{it[1]}</td>',
                          f'<td class="num">{self.pct(it[2] or 0)}</td>'] for it in g["items"]]
                groups.append(f'<h3 class="subhead">{e(self.quest_reward_when(g))}</h3>' + self.table(["Item", "Qty", "Chance"], items, "drop-table"))
            sections.append(self.section("rewards", "Rewards", "\n".join(groups)
                                         + '<p class="note-text">Chance of each item on one draw of its group. How many draws a '
                                           "group gives (the reward slots) is not read from the game yet.</p>", "from the game's data"))
        return title, desc, hero, sections

    @staticmethod
    def quest_reward_when(g):
        when = g.get("when") or ""
        base, nth, n = when.rpartition(" #")   # one of several groups with this id (js/quest.js rewardWhen)
        if nth:
            return (f"Large monster {n} hunted" if base == "condition 0x8008"
                    else f"{Kinds.quest_reward_when({'g': g.get('g'), 'when': base})}, list {n}")
        if when == "every clear":
            return "Every clear"
        if when == "main target":
            return "Main target done"
        if when.startswith("sub-target"):
            return f"Sub-target {when[-1]} done (likely)"
        if when.startswith("extra condition"):
            return f"Extra condition {when[-1]} (not named yet)"
        return f"Condition 0x{int(g.get('g') or 0):x} (not named yet)"

    # ---------- skills ----------

    def skill(self, tid):
        e = self.e
        t = self.skill_tree(tid)
        name, category = t["name"], t["category"]
        decos = [r for r in t["decorations"] if r[2] == "d"]
        gems = [r for r in t["decorations"] if r[2] == "g"]
        armour = [r for r in t["armour"] if r[5]]
        levels = [lv for lv in t["levels"] if abs(lv[0]) < 1000]
        title = f"{name} skill – levels, decorations, armour{TITLE_TAIL}"
        gives = [self.plural(len(armour), "armour piece") + " players can get"]
        got_decos = [r for r in decos if r[5]]
        got_gems = [r for r in gems if r[5]]
        if got_decos:
            gives.append(self.plural(len(got_decos), "decoration"))
        if got_gems:
            gives.append(self.plural(len(got_gems), "Road gem"))
        desc = self.clip(f"{name}, a {category.lower()} skill in Monster Hunter Frontier ZZ: "
                         + ", ".join(("%+d" % lv[0]) + " " + lv[2] for lv in levels)
                         + ". Given by " + ", ".join(gives) + " on Hunsterverse; what each level does.")
        hero = (f'<header class="page-head"><p class="kicker">{e(category)}</p><h1>{e(name)}</h1>'
                f'<p class="page-sub">Skill tree {tid} · from the game\'s data · {e(", ".join(gives))}</p>'
                '<div class="monster-hero-actions">' + self.link(f"/skill.html?id={tid}", "Open the interactive page", "btn btn-primary")
                + self.link(f"/skills.html?cat={quote(category)}", "All skills", "ghost-btn small") + "</div></header>")
        sections = []
        rows = []
        for lv in t["levels"]:
            pts = self.num(lv[0]) if abs(lv[0]) >= 1000 else ("%+d" % lv[0])
            if abs(lv[0]) >= 1000:
                what = e(f"Never turns on: no set reaches {self.num(lv[0])} points (the game's way to leave a level unused).")
            elif lv[4]:
                game = lv[3] if lv[3] and lv[3] != "no description in the client" else ""
                what = (f'<strong>{e(lv[4])}</strong> <span class="badge good">Verified</span>'
                        + (f'<div class="muted">The game says: {e(game)}</div>' if game else ""))
            else:
                game = lv[3] if lv[3] and lv[3] != "no description in the client" else "No description in the game's text."
                what = f'{e(game)} <span class="badge">Not verified yet</span>'
            rows.append([f'<td class="num">{e(pts)}</td>', e(lv[2]), f'<td class="skill-what">{what}</td>'])
        sections.append(self.section("levels", "Levels",
                                     '<p class="note-text">A level turns on when the tree\'s points from armour, decorations and '
                                     "Road gems reach it (at or below it for a minus level); the highest level reached wins. "
                                     "Verified: the effect and its numbers are read from the game's own code on our server's "
                                     "client.</p>" + self.table(["Points", "Skill", "What it does"], rows, "skill-levels"),
                                     self.plural(len(t["levels"]), "level")))
        for sid, label, rows_, what in (("decorations", "Decorations", decos, "decoration"), ("gems", "Road gems (Sky Corridor Decos)", gems, "gem")):
            if not rows_:
                continue
            got = [r for r in rows_ if r[5]]
            body = [[self.item_link(r[0]), f'<td class="num">{"%+d" % r[4]}</td>', f'<td class="num">{r[3]}</td>']
                    for r in got]
            note = (f'<p class="note-text">{e(self.plural(len(rows_) - len(got), what))} of the game\'s data that players '
                    "can't get on Hunsterverse are left out (the interactive page lists them).</p>" if len(got) < len(rows_) else "")
            sections.append(self.section(sid, label, (self.table(["Name", "Points", "Slots"], body) if body else
                                                      f'<p class="empty-state">No {e(what)} of this skill that players can get.</p>') + note,
                                         f"{self.plural(len(got), what)} players can get"))
        auto = [r for r in t["automatic"] if r[4]]
        if auto:
            names = {lv[1]: lv[2] for lv in t["levels"]}
            body = [[self.link(f"/equipment.html?slot={r[0]}&id={r[1]}", r[2]), e(SLOT_NAMES.get(r[0], r[0])),
                     e(names.get(r[3], f"Skill {r[3]}"))] for r in auto]
            sections.append(self.section("automatic", "Automatic skill",
                                         '<p class="note-text">Equipment that has the skill on by itself, without points.</p>'
                                         + self.table(["Equipment", "Slot", "Skill"], body), self.plural(len(auto), "piece") + " players can get"))
        if armour:
            best = sorted(armour, key=lambda r: (-r[4], -r[3], r[2], r[1]))[:SKILL_ARMOUR_TOP]
            body = [[self.link(f"/equipment.html?slot={r[0]}&id={r[1]}", r[2]), e(SLOT_NAMES.get(r[0], r[0])),
                     f'<td class="num">{r[3]}</td>', f'<td class="num">{"%+d" % r[4]}</td>'] for r in best]
            sections.append(self.section("armour", "Armour", (f'<p class="note-text">The {len(best)} pieces players can get with the most points.</p>'
                                                              if len(armour) > len(best) else "")
                                         + self.table(["Piece", "Slot", "Rarity", "Points"], body)
                                         + self.more_line(len(best), len(armour), f"/skill.html?id={tid}#armour", "pieces"),
                                         f"{self.plural(len(armour), 'piece')} players can get"))
        return title, desc, hero, sections
