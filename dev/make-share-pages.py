#!/usr/bin/env python3
"""Write the share pages: one small static page per monster, quest, item, weapon, armour piece, skill, source and
changelog day, whose preview tags (og:/twitter:) describe that one thing, and which send a person on to the real page.

    python3 dev/make-share-pages.py           rewrites s/ (run after the data or the changelog changes); only the
                                              files that differ are written
    python3 dev/make-share-pages.py --check   exit 1 if s/ is out of date, changes nothing

Why: Discord, X and other link previews read a page's HTML without running its JavaScript, so a deep
link such as /item.html?id=3510 shows item.html's general card. /s/item/3510.html names that item, says where it
comes from and has a card of its own, then opens /item.html?id=3510 (js/share-open.js for browsers, a meta refresh
without JavaScript, a visible link last). The pages put these addresses in the address bar themselves and their
"Copy link" button copies them (js/share.js).

    s/monster/<slug>.html     every monster of data/monsters/index.json
    s/quest/<id>.html         every quest of data/quests.json
    s/item/<id>.html          every item of data/items/index.json but the unused entries of the game's list; one without a
                              source (no data/items/<id>.json) says so and what it is for
    s/weapon/<type>.html      every weapon type (old links with ?w=<id> still open that weapon)
    s/weapon/<type>-<id>.html every weapon
    s/armor/<slot>-<id>.html  every armour piece players can get (38,300; the other 29,600 of data/armor/ have none: they
                              would add half as much again for pieces nobody can make)
    s/skill/<tree id>.html    every skill tree of data/skills/index.json (dev/make-skill-data.py)
    s/source/<id>.html        every source of data/sources/index.json (a shop, a gacha, an event) and every quest counter
                              (its "counters": how many quests, the biggest parts of its menu)
    s/changelog/<date>.html   every day on changelog.html; a #d-<date>-<topic> anchor is passed on

The card: monsters and weapon types have a picture in assets/og/ (dev/make-og.py). The others are 80,000 things, too
many for a picture each, so their og:image is the API's /share/card/<kind>/<name>.png?v=<hash>: the API reads this very
page, draws the facts in its <script id="card"> (JSON: k kind, t title, s line under it, b badge, p pictures, pv the
monster pictures' version, which the API ignores, r up to three [label, text] rows) and keeps the result. The hash is of those facts, so a new card has a new address and an
unchanged one is never drawn or fetched again. The API's README, "Cards of the website's own things". With the API down
the title and description still show, without a picture.

X reads the og: tags when the twitter: ones are missing, so only twitter:card is repeated.
About 80,000 files of about 1.6 KB. They are noindex: search engines keep the real pages and the static pages of
dev/make-db-pages.py (sitemap.xml, dev/make-sitemap.py). dev/check-embeds.py checks them.
"""
import hashlib
import html
import json
import math
import pathlib
import re
import struct
import sys

sys.dont_write_bytecode = True  # no __pycache__ from importing make-og.py
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from importlib import import_module

make_og = import_module("make-og")
kinds_mod = import_module("db-pages-kinds")

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "s"
BASE = "https://frontier.hunsterverse.net"
API = "https://api.hvmhfz.eclipseforge.xyz"
KINDS = ("monster", "quest", "item", "weapon", "armor", "skill", "source", "changelog")


def clip(text, limit=200):
    """Previews cut descriptions around 200-300 characters; cut at a word and say so."""
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    return text[:limit - 1].rsplit(" ", 1)[0].rstrip(",;:·") + "…"


def page(path, title, description, target, image=None, card=None, label=None):
    """One share page. target: the real page (root-relative); image: its picture (root-relative, 1200x630), or
    card: the facts the API draws one from."""
    e = lambda s: html.escape(s, quote=True)
    full_title = f"{title} · Hunsterverse"
    desc = clip(description)
    facts = ""
    if card:
        if any(p.startswith("models/thumb/monster/") for p in card.get("p") or []):
            card = {**card, "pv": make_og.MONSTER_PICTURES}   # drawn again: new facts, so a new card and address
        text = json.dumps({k: v for k, v in card.items() if v}, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
        image = f"{API}/share/card/{path[:-len('.html')]}.png?v={hashlib.sha256(text.encode()).hexdigest()[:12]}"
        facts = f'<script type="application/json" id="card">{text}</script>\n'
    else:
        image = BASE + image
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>{e(full_title)}</title>
<meta name="description" content="{e(desc)}" />
<meta name="robots" content="noindex, follow" />
<link rel="canonical" href="{e(BASE + target)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Hunsterverse" />
<meta property="og:title" content="{e(title)}" />
<meta property="og:description" content="{e(desc)}" />
<meta property="og:url" content="{e(f"{BASE}/s/{path}")}" />
<meta property="og:image" content="{e(image)}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="theme-color" content="#150e09" />
<script src="/js/share-open.js" data-to="{e(target)}"></script>
<meta http-equiv="refresh" content="0; url={e(target)}" />
</head>
<body style="background:#150e09;color:#f5ebd6;font:16px/1.5 sans-serif;padding:24px">
<noscript><p>Opening <a style="color:#e3c26b" href="{e(target)}">{e(label or title)} on Hunsterverse</a>…</p></noscript>
{facts}</body>
</html>
"""


K = None   # dev/db-pages-kinds.py's data, loaded once by build()
MODELS = json.loads((ROOT / "dev" / "share-models.json").read_text())
MONSTER_ICONS = {}


def sentence(*parts):
    """The parts as sentences, "Material, rarity 5. Shop: 500 RdP.", as many whole ones as a preview shows (clip() cuts
    the first when it is too long by itself, or a second when the first says little)."""
    out = ""
    for part in parts:
        if part:
            part = part[0].upper() + part[1:]
            longer = f"{out} {part if part[-1] in '.!?…' else part + '.'}".strip()
            if len(out) > 60 and len(longer) > 200:
                continue
            out = longer
    return out


def plural(n, one, many=None):
    return f"{n:,} {one if n == 1 else many or one + 's'}"


def listed(words):
    return words[0] if len(words) == 1 else ", ".join(words[:-1]) + " and " + words[-1]


def monster_picture(slug, zenith=False):
    """The monster's model picture (the Zenith form's for a Zenith quest), else its icon, else None."""
    plain, zen = MODELS["monsters"].get(slug) or ("", "")
    key = (zen if zenith else "") or plain or zen
    if key:
        return f"models/thumb/monster/{key}.webp"
    return MONSTER_ICONS.get(slug)


def named_monsters(text):
    """The monsters a text names, the longest names first ("Pink Rathian", not also "Rathian")."""
    found = []
    for name in sorted(K.monster_slug_by_name, key=lambda n: (-len(n), n)):
        if len(name) > 4 and re.search(rf"\b{re.escape(name)}\b", text):
            found.append(name)
            text = text.replace(name, " ")
    return found


def monsters():
    for entry in json.loads((ROOT / "data" / "monsters" / "index.json").read_text()):
        subtitle, extra, _ = make_og.monster_summary(entry)
        yield f"monster/{entry['slug']}.html", page(
            f"monster/{entry['slug']}.html", entry["name"], sentence(subtitle.replace(" · ", ", "), *extra),
            f"/monster.html?m={entry['slug']}", image=make_og.card_address(f"monster/{entry['slug']}"))


def quests():
    details = json.loads((ROOT / "data" / "quest-details.json").read_text())
    for quest in K.quest_list:
        qid = quest["id"]
        d = details.get(str(qid)) or {}
        # Zenith, Hardcore, Musou or Supremacy only as the quest file says (dev/make-quest-ranks.py), never from a list's name
        form, rank, category = quest.get("form"), quest.get("rank") or "", quest.get("category") or ""
        if (("zenith" in category.lower() and form != "Zenith") or ("hardcore" in category.lower() and form != "Hardcore")
                or (rank and category.replace(" ", "") == rank)):
            category = ""
        objective = " ".join((d.get("objectiveEn") or quest.get("objective") or "").split())
        if objective.lower() == "none":   # what the quest file says when there is no goal
            objective = ""
        objective = re.sub(r"[\u3040-\u30ff\u3400-\u9fff]+", "the quest's item", objective)   # an item the data has no English name of
        mons = quest.get("monsters") or []
        if objective.lower() in ("slay the main target", "hunt the main target") and mons:
            objective = objective.split()[0] + " " + listed(mons)
        minutes, area = d.get("minutes"), quest.get("area")
        where = K.where.get(str(qid)) or {}
        places = [p for p in where.get("places") or [] if p.get("sure") is not False] or where.get("places") or []
        counter = re.sub(r" \(.*", "", places[0]["path"].split(" > ")[0]) if places else ""
        need = quest.get("rankNeed")
        if where.get("status") == "not-offered":
            take = "Not on a counter now"
        else:
            take = " · ".join(x for x in (counter, need and need + "+") if x)
        pictures = []
        # a quest whose file names no monster list: the monsters its own title or goal names
        for name in mons or named_monsters(f"{quest.get('name') or ''} {objective}"):
            pic = monster_picture(K.monster_slug_by_name.get(name), form == "Zenith")
            if pic and pic not in pictures:
                pictures.append(pic)
        name = quest.get("name") or f"Quest {qid}"
        desc = sentence((f"{rank} quest" if rank else "Quest") + (f" ({form})" if form and not rank.startswith(form) else ""),
                        (objective or listed(mons) if mons or objective else ""),
                        ", ".join(x for x in (area, minutes and f"{minutes} minutes") if x),
                        "Not on a quest counter right now" if where.get("status") == "not-offered" else
                        (f"Take it at the {counter}" + (f" from {need}" if need else "") if counter else need and f"Needs {need}"),
                        d.get("rewardMoney") and f"Pays {d['rewardMoney']:,}z")
        rows = [["Goal", objective], ["Where" if area else "Time", " · ".join(x for x in (area, minutes and f"{minutes} min") if x)], ["Take it", take]]
        yield f"quest/{qid}.html", page(
            f"quest/{qid}.html", name, desc, f"/quest.html?id={qid}",
            card={"k": "Quest", "t": name, "s": " · ".join(x for x in (rank, category) if x),
                  "b": form if form and not rank.startswith(form) else "", "p": pictures[:3], "r": [r for r in rows if r[1]]})


WAY_LABELS = {"shop": "Shop", "gacha": "Gacha", "event": "Event", "sky": "Sky", "craft": "Make it", "exchange": "Trade"}
WAY_ORDER = ["shop", "craft", "exchange", "sky", "event", "gacha"]


def item_ways(item):
    """[(label, text)]: the best ways to get the item, one per kind of source, the surest kinds first."""
    ways = []
    drops = sorted((d for d in item.get("drops") or [] if d.get("monster")), key=lambda d: -(d.get("pct") or 0))
    if drops:
        top = drops[0]
        how = ", ".join(x for x in (top.get("rank") if "·" not in (top.get("rank") or "") else "",
                                    re.sub(r"\s*\(.*", "", top.get("method") or "")) if x)
        ways.append(("Drop", f"{top['monster']}" + (f" {K.pct(top['pct'])}" if top.get("pct") else "") + (f", {how}" if how else "")))
    groups = {}
    for sid, row in item.get("where") or []:
        if sid == "monster":
            if not drops and not ways:
                ways.append(("Drop", row["name"]))
            continue
        source = K.sources.get(sid)
        if source:
            groups.setdefault(source[2], []).append((source, row))
    for group in WAY_ORDER:
        if group not in groups:
            continue
        # the cheapest priced row, else the likeliest, else the first
        source, row = min(groups[group], key=lambda s: (s[1].get("price") is None, s[1].get("price") or 0, -(s[1].get("chance") or 0)))
        name = source[1]
        mats = [K.item_name(m[0]) + (f" x{m[1]}" if m[1] > 1 else "") for m in row.get("mats") or []]
        if group == "craft" and mats:
            text = " + ".join(mats[:3]) + (f" + {len(mats) - 3} more" if len(mats) > 3 else "")
        elif row.get("price") is not None:
            cur = row.get("cur") or source[3] or ""
            text = f"{name}, " + (f"x{row['qty']} for " if (row.get("qty") or 0) > 1 else "") + f"{row['price']:,} {cur}".strip()
        else:
            text = name + (f", {K.pct(row['chance'])}" if row.get("chance") else "")
        ways.append((WAY_LABELS[group], text))
    # sold for zenny: the plain way first
    ways.sort(key=lambda w: not (w[0] == "Shop" and w[1].endswith(" zenny")))
    offered = set(item.get("offered") or [])
    best = max((r for r in item.get("rewards") or [] if r[0] in offered), key=lambda r: r[5] or 0, default=None)
    if best:
        ways.append(("Quest", f"{best[1]}, {K.pct(best[5])}"))
    if item.get("gather"):
        ways.append(("Gather", f"In {plural(len(item['gather']), 'quest')}"))
    if item.get("fish"):
        ways.append(("Fish", f"In {plural(len(item['fish']), 'quest')}"))
    if item.get("supply"):
        ways.append(("Supply", f"The supply box of {plural(len(item['supply']), 'quest')}"))
    return ways


def item_use(item, info):
    """What the item is for, in one line, or ""."""
    count, first = {}, ""
    if info.get("fx"):
        return info["fx"][0].rstrip(".")
    for row in K.uses(item["id"]):
        if isinstance(row, list):
            kind = "weapon" if row[0] in ("melee", "ranged") else "armour"
            count[kind] = count.get(kind, 0) + 1
        elif row.get("text"):
            first = first or row["text"].rstrip(".")
        elif row.get("g") in ("deco", "craft", "tower", "exchange", "quest"):
            count[row["g"]] = count.get(row["g"], 0) + 1
    words = [plural(count[k], *names) for k, names in (
        ("weapon", ("weapon",)), ("armour", ("armour piece",)), ("deco", ("decoration",)), ("tower", ("Sky Corridor weapon", "Sky Corridor upgrades")),
        ("craft", ("recipe",)), ("exchange", ("exchange",)), ("quest", ("delivery quest",))) if count.get(k)]
    if words:
        return "For " + listed(words[:3])
    if item.get("quests"):
        return "Entry item of " + plural(len(item["quests"]), "quest")
    if first:
        return first
    return f"Sells for {info['sell']:,}z" if info.get("sell") else ""


NO_SOURCE = "No source on this server yet"


def real_item(iid):
    """Not an unused entry of the game's list: those are "Dummy 6591", "None" and the like."""
    name = K.items_index[iid][1]
    return not (K.info.get(iid) or {"status": 1}).get("status") and not re.fullmatch(r"(?i)none|item|\W*dummy\W*", name)


def items():
    known = {int(p.stem) for p in (ROOT / "data" / "items").glob("*.json") if p.stem.isdigit()}
    for iid in sorted(known | {i for i in K.items_index if real_item(i)}, key=str):
        info = K.info.get(iid) or {}
        item = K.item_detail(iid) if iid in known else {"id": iid, "name": K.items_index[iid][1]}
        name, kind = item["name"], kinds_mod.KINDS.get(info.get("kind"))
        icon = (K.items_index.get(iid) or [0, 0, ""])[2]
        ways, use = item_ways(item), item_use(item, info)
        what = [kind, info.get("r") and f"Rarity {info['r']}"]
        rows = [list(w) for w in ways[:2 if use else 3]] + ([["Use", use]] if use else [])
        about = [f"{a}: {b}" for a, b in ways[:3]] + [use]
        if iid not in known:   # the same words as js/item.js
            desc = " ".join((info.get("desc") or "").split())
            rows = [["About", desc]] if desc else []
            if use and len(desc) < 45:     # a longer one takes two of the card's three lines
                rows.append(["Use", use])
            rows.append(["Source", "None on this server yet"])
            about = [desc, use, NO_SOURCE]
        yield f"item/{iid}.html", page(
            f"item/{iid}.html", name, sentence(", ".join(x for x in what if x).capitalize(), *about),
            f"/item.html?id={iid}",
            card={"k": "Item", "t": name, "s": " · ".join(x for x in what if x),
                  "p": [f"/assets/icons/2x/{icon}.png"] if icon else [], "r": rows})


def weapons():
    index = json.loads((ROOT / "data" / "weapons" / "index.json").read_text())
    for kind in index.get("types") or []:
        slug, slot = kind["slug"], "melee" if kind["kind"] == "melee" else "ranged"
        yield f"weapon/{slug}.html", page(
            f"weapon/{slug}.html", f"{kind['name']} list",
            sentence(f"{kind['weapons']:,} {kind['name']} weapons with attack, affinity, element and slots",
                     f"Motion values of {kind['moves']} moves" if kind.get("moves") else ""),
            f"/weapons.html?type={slug}", image=f"/assets/og/weapon/{slug}.png")
        data = json.loads((ROOT / "data" / "weapons" / f"{slug}.json").read_text())
        for row in data["weapons"]:
            w = dict(zip(data["fields"], row))
            name = w["name"] or f"{kind['name']} {w['id']}"
            element = " · ".join(f"{w[k].capitalize()} {w[k + 'Value']:,}" for k in ("element", "status") if w.get(k))
            extra = [x for x in (w.get("affinity") and f"{w['affinity']:+d}%", w.get("slots") and plural(w["slots"], "slot")) if x]
            facts = [["Attack", f"{w['shown']:,} (true {w['attack']:,})"], ["Element", element],
                     ["Affinity" if w.get("affinity") else "Slots", " · ".join(extra)],
                     ["Defence", w.get("defense") and f"{w['defense']:+d}"]]
            model = MODELS[slot][w["id"]] if w["id"] < len(MODELS[slot]) else 0
            yield f"weapon/{slug}-{w['id']}.html", page(
                f"weapon/{slug}-{w['id']}.html", name,
                sentence(f"{kind['name']}, rarity {w['rarity']}", f"Attack {w['shown']:,} (true {w['attack']:,})",
                         element.replace(" · ", ", "), w.get("affinity") and f"Affinity {w['affinity']:+d}%",
                         w.get("slots") and plural(w["slots"], "slot"), w.get("defense") and f"Defence {w['defense']:+d}"),
                f"/weapons.html?type={slug}&w={w['id']}",
                card={"k": kind["name"], "t": name, "s": f"Rarity {w['rarity']}",
                      "p": [f"models/thumb/weapon/{model}.webp" if model else f"/assets/icons/2x/{'dual-blades' if slug == 'dual-swords' else slug}-0.png"],
                      "r": [f for f in facts if f[1]][:3]})


ARMOUR = {"head": "Head", "chest": "Chest", "arms": "Arm", "waist": "Waist", "legs": "Leg"}
RES = ("Fire", "Water", "Thunder", "Ice", "Dragon")


def f32(x):
    return struct.unpack("f", struct.pack("f", x))[0]


def armour_levels(growth, p):
    """(defence, slots) at level 1 and at the top one, as js/armor-rules.js defenceAt and slotsAt (the game's own sums)."""
    def at(level):
        d, row = f32(p["defence"]), growth["defence"][min(p["defGrowth"], 31)]
        for k in range(1, level):
            d = f32(math.ceil(f32(f32(row[k]) * d)))
        extra = growth["slots"][min(p["slotGrowth"], 15)][min(level - 1, 6)]
        return int(d), min(p["maxSlots"], extra + p["slots"])
    return at(1), at(max(1, p["maxLevel"]))


def smithy_rank(p, bands):
    """The rank the smithy needs, short, as on the Armour page: js/armor-rank.js pieceCraft, js/armor-db.js rankShort."""
    craft = p["craft"]
    kind, value, band, how = craft[:4]
    zenith = p["limitKind"] & 2 or (kind == "hr" and p["rarity"] >= 12)
    if kind == "gr":
        raised = zenith and value < 200 and how != "U"
    else:
        raised = zenith or p["limitKind"] & 1 or p["rarity"] >= 8
    if raised:
        kind, value = "gr", 200 if zenith else 1
    gsr = f"GSR{craft[5]}" if len(craft) > 5 else ""
    if gsr and kind == "hr" and band == 1:
        return gsr
    lowest = f"GR{value}" if kind == "gr" else f"HR{bands[band - 2][0] + 1 if band > 1 else 1}"
    return f"{lowest} {gsr}".strip()


def armour():
    rules = json.loads((ROOT / "data" / "armor" / "rules.json").read_text())
    bands = json.loads((ROOT / "data" / "armor" / "index.json").read_text())["rank"]["bands"]
    trees, zenith = {t["id"]: t["name"] for t in rules["trees"]}, rules["zenith"]["skills"]
    for slot, word in ARMOUR.items():
        data = json.loads((ROOT / "data" / "armor" / f"{slot}.json").read_text())
        for row in data["pieces"]:
            p = dict(zip(data["fields"], row))
            if not p["obtainable"] or not p["craft"]:
                continue
            (low, slots), (high, most) = armour_levels(rules["growth"], p)
            points = {}
            for tree, n in p["skills"]:
                points[tree] = points.get(tree, 0) + n
            gives = [f"{trees.get(t, 'Skill')} {n:+d}" for t, n in points.items() if n]
            if p["zenith"] and p["zenith"] < len(zenith):
                gives.insert(0, zenith[p["zenith"]]["name"])
            defence = f"{low:,}" + (f" → {high:,} at Lv{p['maxLevel']}" if p["maxLevel"] > 1 else "")
            holes = str(slots) if slots == most else f"{slots} → {most}"
            res = ", ".join(f"{n} {v:+d}" for n, v in zip(RES, p["res"]) if v)
            wears = {4: "Blademaster", 8: "Gunner"}.get(p["flags"] & 12, "")
            rank = "Smithy from " + smithy_rank(p, bands)
            model = MODELS[slot][p["id"]] if p["id"] < len(MODELS[slot]) else 0
            what = [f"{word} armour", f"rarity {p['rarity']}", wears]
            yield f"armor/{slot}-{p['id']}.html", page(
                f"armor/{slot}-{p['id']}.html", p["name"],
                sentence(", ".join(x for x in what if x), f"Defence {defence}", f"Slots {holes}" if most else "",
                         rank, ", ".join(gives[:5]), res),
                f"/equipment.html?slot={slot}&id={p['id']}",
                card={"k": f"{word} armour", "t": p["name"], "s": " · ".join(x for x in (f"Rarity {p['rarity']}", wears, rank) if x),
                      "p": [f"models/thumb/armour/{model[0]}/{slot}/{model[1:]}.webp" if model else f"/assets/icons/2x/{slot}-0.png"],
                      "r": [r for r in (["Defence", defence + (f" · Slots {holes}" if most else "")], ["Skills", ", ".join(g.replace(" ", "\u00a0") for g in gives)] if gives else ["Resist", res]) if r[1]]})


def skills():
    for t in K.skills_index["trees"]:
        tree = K.skill_tree(t[0])
        levels = [l for l in tree["levels"] if abs(l[0]) < 1000]
        good = sorted((l for l in levels if l[0] > 0), key=lambda l: l[0]) or levels
        text = lambda l: next((s.rstrip(".") for s in ((l[4], l[3]) if '"+' in l[3] else (l[3], l[4]))
                               if s and not s.startswith("no description")), "")
        effect = next((text(l) for l in reversed(good) if text(l)), "")
        gem = next((r[6] for r in tree["decorations"] if r[5] and r[6]), None) or next((r[6] for r in tree["decorations"] if r[6]), None)
        steps = [f"{l[2]} at {l[0]:+d}" for l in good]
        rows = [["Levels" if len(good) > 1 else "Level",
                 " · ".join(f"{l[0]:+d} {l[2]}" for l in (good[:1] + good[-1:] if len(good) > 2 else good))]]
        yield f"skill/{t[0]}.html", page(
            f"skill/{t[0]}.html", t[1], sentence(f"{t[2]} skill", ", ".join(steps[:4]), effect), f"/skill.html?id={t[0]}",
            card={"k": "Skill", "t": t[1], "s": f"{t[2]} skill · " + plural(len(good), "level"),
                  "p": [f"/assets/icons/2x/{gem}.png"] if gem else [], "r": rows + ([["Effect", effect]] if effect else [])})


SOURCE_KINDS = {"shop": "Shop", "gacha": "Gacha", "event": "Event", "sky": "Sky Corridor", "craft": "Crafting",
                "exchange": "Exchange", "quest": "Quests"}


def sources():
    for sid, src in K.sources.items():
        detail = json.loads((ROOT / "data" / "sources" / f"{sid}.json").read_text())
        found, seen = [], set()
        for row in detail["rows"]:
            if row.get("item") and row["item"] not in seen and row["item"] in K.items_index:
                seen.add(row["item"])
                price = f"{row['price']:,} {row.get('cur') or detail.get('cur') or ''}".strip() if row.get("price") is not None else ""
                found.append((K.items_index[row["item"]], price or (K.pct(row["chance"]) if row.get("chance") else "")))
        about = (detail.get("about") or "").strip()
        names = [r[0][1] for r in found[:3]]
        yield f"source/{sid}.html", page(
            f"source/{sid}.html", src[1],
            sentence(about, (f"{plural(src[4], 'item')}, such as {listed(names)}" if src[4] > len(names) else listed(names)) if names else ""),
            f"/source.html?id={sid}",
            card={"k": SOURCE_KINDS.get(src[2], "Source"), "t": src[1], "s": plural(src[4], "item") + (f" · paid in {src[3]}" if src[3] else ""),
                  "p": list(dict.fromkeys(f"/assets/icons/2x/{r[0][2]}.png" for r in found if r[0][2]))[:3],
                  "r": [[r[1] or "Item", r[0][1]] for r in found[:3]]})


def counters():
    for cid, name, n, about in json.loads((ROOT / "data" / "sources" / "index.json").read_text())["counters"]:
        parts = [p for p in json.loads((ROOT / "data" / "sources" / "quests" / f"{cid}.json").read_text())["parts"] if p["n"]]
        big = sorted(parts, key=lambda p: -p["n"])[:3]
        yield f"source/{cid}.html", page(
            f"source/{cid}.html", name, sentence(plural(n, "quest"), about), f"/source.html?id={cid}",
            card={"k": "Quest counter", "t": name, "s": plural(n, "quest"), "p": ["/assets/icons/2x/item-37-0.png"],
                  "r": [[plural(p["n"], "quest"), p["t"]] for p in big]})


def changelog_days():
    text = (ROOT / "changelog.html").read_text()
    starts = [(m.start(), m.group(1)) for m in re.finditer(r'<section class="cl-day" id="d-(\d{4}-\d\d-\d\d)"', text)]
    for n, (start, day) in enumerate(starts):
        chunk = text[start: starts[n + 1][0] if n + 1 < len(starts) else len(text)]
        strip = lambda s: html.unescape(re.sub(r"<[^>]+>", "", s)).strip()
        heading = re.search(r'class="cl-day-title[^"]*"[^>]*>(.*?)</h4>', chunk, re.S)
        when = strip(heading.group(1)) if heading else day
        topics = re.search(r'<p class="cl-topics">(.*?)</p>', chunk, re.S)
        heads = [strip(b).rstrip(":.") for b in re.findall(r"</time>\s*<b>(.*?)</b>", chunk, re.S)]
        subject = strip(topics.group(1)) if topics else ""
        yield f"changelog/{day}.html", page(
            f"changelog/{day}.html", f"Changelog: {when}", sentence("; ".join(heads[:6])) or "Server and site updates.",
            f"/changelog.html#d-{day}", label=f"the changelog for {when}",
            card={"k": "Changelog", "t": when, "s": subject, "r": [["•", h] for h in heads[:4]]})


def build():
    global K
    K = K or kinds_mod.Kinds(ROOT, html.escape, None, clip)
    for entry in json.loads((ROOT / "data" / "monsters" / "index.json").read_text()):
        if entry.get("icon"):
            MONSTER_ICONS[entry["slug"]] = "/assets/monsters/icons/" + entry["icon"]
    files = {}
    for made in (monsters, quests, items, weapons, armour, skills, sources, counters, changelog_days):
        files.update(made())
    return files


def main():
    check = "--check" in sys.argv[1:]
    files = build()
    stale = [p for kind in KINDS for p in sorted((OUT / kind).glob("*.html"))
             if str(p.relative_to(OUT)) not in files]
    changed = [rel for rel, body in files.items()
               if not (OUT / rel).exists() or (OUT / rel).read_text() != body]
    if check:
        for rel in changed:
            print("out of date: s/" + rel)
        for p in stale:
            print("no longer made: " + str(p.relative_to(ROOT)))
        sys.exit(1 if changed or stale else 0)
    for rel in changed:
        (OUT / rel).parent.mkdir(parents=True, exist_ok=True)
        (OUT / rel).write_text(files[rel])
    for p in stale:
        p.unlink()
    counts = {k: sum(1 for rel in files if rel.startswith(k + "/")) for k in KINDS}
    print(f"share pages: {len(files)} ({', '.join(f'{v} {k}' for k, v in counts.items())}); "
          f"{len(changed)} written, {len(stale)} removed")


if __name__ == "__main__":
    main()
