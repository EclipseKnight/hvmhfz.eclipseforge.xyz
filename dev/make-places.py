#!/usr/bin/env python3
"""Writes everything the table of today's places (dev/places/table.py) feeds:

  - the five Mezeporta pages: guide-mezeporta.html, -rooms, -house, -guild-hall, -caravan
  - data/places.json: which place and person an item source has (js/source.js shows picture, map and way there)
  - the place pictures in the other guides, between <!-- place:ID [ID...] --> and <!-- /place -->:
    ID a place, room:ID a room's big picture, map:ID its numbered map, face:ID... a row of portraits, side:ID a place or room beside
    the text (a low row on a phone), monster:NAME... the site's own small pictures of monsters (a name of data/monsters/index.json)
  - the chips in the other guides: a small picture at the first mention of a place or person in each section that shows no big one
    (dev/places/mentions.py finds the names, dev/places/names.py says how the guides write them), and data/place-cards.json,
    what js/places.js shows when a chip is opened

    python3 dev/make-places.py           write them (the shell of a page that is there is kept), then run dev/site-shell.py
    python3 dev/make-places.py --check   exit 1 if something is out of date, a picture, a link or a place is wrong, or a guide's
                                         section names a place or person with neither a picture nor a chip; writes nothing

After dev/make-hv-summary.py or dev/make-progression-guide.py: run this again, they write their parts without chips.

Pictures: dev/places/pictures.py. New place or person: a line in the table, its picture, then this."""
import html
import json
import pathlib
import re
import sys

sys.dont_write_bytecode = True
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "dev"))
from places import mentions, names, table  # noqa: E402

PICTURES = ROOT / "assets/guide/places"
SITE = "https://frontier.hunsterverse.net"
CSS_VERSION = 3
PICTURE_VERSION = 2                                           # one more when pictures are drawn again: browsers keep the old ones
CSS = '<link rel="stylesheet" href="/css/places.css?v=%d" />' % CSS_VERSION
# what a page with chips needs for the card: the shared window (js/modal.js) and the card itself
CARD = ('<link rel="stylesheet" href="/css/modal.css?v=1" />', '<script src="/js/modal.js?v=2" defer></script>', '<script src="/js/places.js?v=3" defer></script>')
CHIPPED = ["guide-roads.html", "diva-defense-guide.html", "sky-corridor.html", "road.html", "food.html", "play.html", "faq.html", "login-gifts.html",
           "guild-missions.html"]   # and guide-frontier*.html
MARK = re.compile(r"<!-- place:([a-z0-9: -]+?) -->.*?<!-- /place -->", re.S)
e = lambda s: html.escape(html.unescape(s), quote=True)
plain = lambda s: html.unescape(re.sub(r"<[^>]+>", "", s))
used, WHERE, CHIPS = set(), {}, set()
INDEX = json.loads((ROOT / "data/sources/index.json").read_text())
SOURCE_NAMES = {s[0]: s[1] for s in INDEX["sources"]}
COUNTER_NAMES = {c[0]: c[1] for c in INDEX["counters"]}        # who gives quests (dev/make-quest-counters.py)
for _room in table.ROOMS:                                     # places without a picture come last, so the cards leave no holes
    _room["places"].sort(key=lambda p: p.pic is None)
    for _n, _p in enumerate(_room["places"], 1):
        assert _p.id not in WHERE, _p.id
        WHERE[_p.id] = (_room, _p, _n)
ROOM = {r["id"]: r for r in table.ROOMS}
MONSTERS = {m["slug"]: m for m in json.loads((ROOT / "data/monsters/index.json").read_text())}
MONSTER_SIZE = (112, 96)                                      # their files differ in shape: shown whole inside this
for _who, _name, _weapon in table.RASTAS:                     # the Legendary Rastas the guides call by name
    if "rasta-" + _name.lower() in names.NAMES:
        WHERE["rasta-" + _name.lower()] = (ROOM["rasta-bar-room"], table.P("rasta-" + _name.lower(), _name, None, "", pic=None, who=_who,
                                                                          how="The Legendary Rasta with the %s." % _weapon), 0)
TITLES = {r["hero"]: r["title"] for r in table.ROOMS if r["hero"]}
TITLES.update({"square-shops": "The three shops: Combo Shop Master, General Store and Mama Grocer",
               "square-east": "The Hunting Road counter on the left, the festival counters on the right", "square-tents": "The green with its tents",
               "square-counters": "The ring of quest counters, with the gate behind it", "square": "Mezeporta Square, from where you arrive",
               "my-house-1": "My House, the first size", "my-house-2": "My House, the second size", "exchange-bar": "The Exchange Bar",
               "public-bar": "The Public Bar", "mezfes-wide": "The big stand and the Goocoo balloon", "asier": "Asier, upstairs in the Guest House"})
OUTSIDE = {row[0]: row for row in table.OUTSIDE}
TITLES.update({"ground-" + id: title for id, title, _area, _at in table.OUTSIDE})
TITLES.update({p.pic: p.title for r in table.ROOMS for p in r["places"] if p.pic and p.pic not in TITLES})


def fresh(text):
    """Every place picture with the version of its address. js/places.js, source.js and sources.js have the same number (check())."""
    return re.sub(r"(/assets/guide/places/[\w/-]+\.webp)(?:\?v=\d+)?", r"\1?v=%d" % PICTURE_VERSION, text)


def words(name):
    """The picture's alt text: what it shows and where."""
    room = next((r for r in table.ROOMS if name in [r["hero"], *r.get("more", [])] + [p.pic for p in r["places"]]), None)
    title = plain(TITLES[name])
    return title if room is None or room["title"] in title else "%s (%s)" % (title, room["title"])


def img(name, sizes, lazy=True, alt=None):
    used.add(name)
    return ('<img src="/assets/guide/places/%s-800.webp" srcset="/assets/guide/places/%s-800.webp 800w, /assets/guide/places/%s.webp 1600w" '
            'sizes="%s" alt="%s" width="800" height="450"%s decoding="async" />' % (
                name, name, name, sizes, e(words(name) if alt is None else alt), ' loading="lazy"' if lazy else ""))


def figure(name, sizes="(max-width:900px) 94vw, 860px", caption=None, cls=""):
    """A picture with its caption; it opens the large one."""
    return '<figure class="hb-fig%s"><a href="/assets/guide/places/%s.webp">%s</a><figcaption>%s</figcaption></figure>' % (
        cls, name, img(name, sizes), caption or e(plain(TITLES[name])))


def face(who, name, cls=' class="pl-face"'):
    assert (PICTURES / "people" / (who + ".webp")).exists(), who
    return '<img%s src="/assets/guide/places/people/%s.webp" alt="%s" width="320" height="400" loading="lazy" decoding="async" />' % (cls, who, e(name))


def spread(points, least=5.2):
    """Numbers that would cover each other move apart, in per cent of the map's width."""
    points = [list(p) for p in points]
    for _ in range(200):
        moved = False
        for i, a in enumerate(points):
            for b in points[:i]:
                dx, dy = a[0] - b[0], a[1] - b[1]
                d = (dx * dx + dy * dy) ** 0.5
                if d < least:
                    push = (least - d) / 2 + 0.01
                    ux, uy = (dx / d, dy / d) if d > 0.01 else (1, 0)
                    a[0], a[1], b[0], b[1], moved = a[0] + ux * push, a[1] + uy * push, b[0] - ux * push, b[1] - uy * push, True
        if not moved:
            break
    return points


def pins(room):
    """[(left, top)] in per cent of the room's map, one for each place, and the map's height for a width of 1200."""
    x0, z0, x1, z1 = room["box"]
    tall = round(1200 * (z1 - z0) / (x1 - x0))
    k = tall / 1200
    at = spread([((p.at[0] - x0) / (x1 - x0) * 100, (p.at[1] - z0) / (z1 - z0) * 100 * k) for p in room["places"]])
    return [(round(min(97.5, max(2.5, x)), 1), round(min(97.5, max(2.5, y / k)), 1)) for x, y in at], tall


def plan(room, page=""):
    """The map from above with a number on each place; page: the numbers lead there, from another guide."""
    if not room["box"]:
        return ""
    at, tall = pins(room)
    links = "".join('<a class="pl-pin" href="%s#%s" style="left:%s%%;top:%s%%" aria-label="%d: %s">%d</a>' % (page, p.id, x, y, n, e(p.title), n)
                    for n, (p, (x, y)) in enumerate(zip(room["places"], at), 1))
    name = "map-" + room["id"]
    return ('<figure class="hb-fig pl-map%s"><div class="pl-plan"><img src="/assets/guide/places/%s-700.webp" srcset="/assets/guide/places/%s-700.webp '
            '700w, /assets/guide/places/%s.webp 1200w" sizes="(max-width:900px) 94vw, 880px" alt="%s seen from straight above, with numbers" '
            'width="1200" height="%d" loading="lazy" decoding="async" />%s</div><figcaption>%s from above%s. %s'
            '</figcaption></figure>' % (" pl-tall" if tall > 1200 else "", name, name, name, e(room["title"]), tall, links, e(room["title"]),
                                        "" if room.get("open_air") else ", with the roof off",
                                        "Select a number to see who is there." if page else "The numbers are the places below."))


def card(p):
    """The picture on a place's card: the card's heading and text right under it are its caption."""
    return '<figure class="hb-fig"><a href="/assets/guide/places/%s.webp">%s</a></figure>' % (p.pic, img(p.pic, "(max-width:640px) 92vw, 400px"))


def lists(p):
    """The way to the quests a place gives, and the item lists its text does not name yet, so every list has a way back to it."""
    quests = "".join('<p class="pl-lists">Quests: <a href="/source.html?id=%s">%s, all quests</a>.</p>' % (c, e(COUNTER_NAMES[c]))
                     for c in table.QUESTS.get(p.id, []))
    own = [s for s in SOURCE_NAMES if table.SOURCES.get(s) == p.id and "source.html?id=%s\"" % s not in p.text]
    if not own:
        return quests
    return quests + '<p class="pl-lists">%s: %s.</p>' % ("Lists" if len(own) > 1 else "List", ", ".join(
        '<a href="/source.html?id=%s">%s</a>' % (s, e(re.sub(r"^(Hunting Road shop|Tower smithy): ", "", SOURCE_NAMES[s]))) for s in own))


def places(room):
    out = []
    for n, p in enumerate(room["places"], 1):
        number = '<span class="pl-n">%d</span>' % n if room["box"] else ""
        out.append('<li class="pl-place" id="%s">%s<div class="pl-body">%s<div><h3>%s%s</h3><p>%s</p>%s</div></div></li>' % (
            p.id, card(p) if p.pic else "",
            face(p.who, "%s, up close" % plain(p.title)) if p.who else "", number, p.title, p.text, lists(p)))
    return '<ol class="pl-places">\n%s\n</ol>' % "\n".join(out) if out else ""


def rastas():
    return ('<h3 id="legendary-rastas">Which Rasta has which weapon</h3>\n<p>Each Legendary Rasta has one weapon type. For a Partner, talk to the one '
            'with the weapon you want. Graham is not there for every hunter.</p>\n<ul class="pl-people">\n%s\n</ul>' % "\n".join(
                "<li>%s<strong>%s</strong><span>%s</span></li>" % (face(w, "%s, the Legendary Rasta with the %s" % (n, t), ""), n, t)
                for w, n, t in table.RASTAS))


def room_html(room):
    own = [p.pic for p in room["places"]]
    parts = ['<h2 id="%s">%s</h2>' % (room["id"], e(room["title"])), "<p>%s</p>" % room["intro"]]
    if room.get("show_way", True):
        parts.append('<p class="note-text"><b>How to get there:</b> %s</p>' % e(room["way"]))
    if room["hero"] and room["hero"] not in own:
        parts.append(figure(room["hero"], cls=" pl-wide"))
    parts.append(plan(room))
    more = [m for m in room.get("more", []) if m not in own]
    if more:
        parts.append('<div class="pl-steps">\n%s\n</div>' % "\n".join(figure(m, "(max-width:900px) 94vw, 430px") for m in more))
    parts += [places(room), rastas() if room.get("after") == "rastas" else ""]
    return "\n".join(p for p in parts if p)


def tiles(skip):
    return '<div class="hb-tiles">\n%s\n</div>' % "\n".join(
        '<a class="hb-tile" href="/%s"><span class="hb-tile-pic">%s</span><span class="hb-tile-body"><strong>%s</strong><span>%s</span></span></a>' % (
            file, img(pic, "(max-width:560px) 108px, 300px", alt=""), e(short), e(line))
        for file, _t, short, _d, pic, line, _l in table.PAGES if file != skip)


HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>{title} · Hunsterverse</title>
<meta name="description" content="{words}" />
<link rel="canonical" href="{site}/{file}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Hunsterverse" />
    <meta property="og:title" content="{title} · Hunsterverse" />
    <meta property="og:description" content="{words}" />
    <meta property="og:url" content="{site}/{file}" />
    <meta property="og:image" content="{site}/assets/og/{card}.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{title} · Hunsterverse" />
    <meta name="twitter:description" content="{words}" />
    <meta name="twitter:image" content="{site}/assets/og/{card}.png" />
<meta name="theme-color" content="#150e09" />
<link rel="icon" href="/assets/favicon.png?v=3" />
    <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png?v=3" />
{styles}
{css}
<script src="/js/loading.js?v=1"></script>
<script src="/js/nav.js?v=7" defer></script>
<script src="/js/background.js" defer></script>
<script src="/js/consent.js" defer></script>
</head>
<body class="guide">
"""
SHELL = re.compile(r"[ \t]*<!-- site-shell:(header|footer|crumbs).*?<!-- /site-shell:\1 -->\n?", re.S)


def write_page(file, title, _short, words_, _pic, _line, lead):
    """(old text, new text) of a page. The shell between its markers comes from dev/site-shell.py; a new page gets another guide's."""
    model = (ROOT / "guide-game-options.html").read_text()
    old = (ROOT / file).read_text() if (ROOT / file).exists() else ""
    shell = {m[1]: m[0] for m in SHELL.finditer(old or model)}
    rooms = [r for r in table.ROOMS if r["page"] == file]
    at = [p[0] for p in table.PAGES].index(file)
    pager = "".join('<a class="%s" href="/%s"><span>%s</span><strong>%s</strong></a>' % (cls, table.PAGES[n][0], word, e(table.PAGES[n][2]))
                    for cls, word, n in (("hb-prev", "Previous", at - 1), ("hb-next", "Next", at + 1)) if 0 <= n < len(table.PAGES))
    toc = '<div class="toc" data-page-nav>\n<strong>Contents</strong>\n<ol>\n%s\n</ol>\n</div>' % "\n".join(
        '<li><a href="#%s">%s</a></li>' % (i, e(t)) for i, t in [(r["id"], r["title"]) for r in rooms] + [("more-places", "More places")])
    main = "\n".join([
        '<main id="content" class="sheet">', shell["crumbs"].strip("\n"), "<h1>%s</h1>" % e(title), '<p class="lead">%s</p>' % e(lead),
        '<p class="meta">The pictures are drawn from the game\'s files. They are not screenshots. Select one to see it large.</p>',
        toc, *[room_html(r) for r in rooms], '<h2 id="more-places">More places</h2>', tiles(file),
        '<p>What the menus look like is in ' + '<a href="/guide-frontier-menus.html">Menus and Town NPCs</a>.</p>',
        '<nav class="hb-pager" aria-label="Mezeporta pages">%s</nav>' % pager, "</main>", ""])
    sheet = "\n".join(re.findall(r'<link rel="stylesheet" href="/css/(?:styles|guide-frontier)\.css[^>]*>', model))
    foot = "\n".join(re.findall(r'<script src="/js/(?:search|page-nav|sticky-tables)\.js[^>]*></script>', model))
    head = HEAD.format(title=e(title), words=e(words_), site=SITE, file=file, card=file[:-5], styles=sheet, css=CSS)
    return old, head + shell["header"] + "\n" + main + "\n" + shell["footer"] + foot + "\n</body>\n</html>\n"


def room_of(id):
    """The room a place is in; the three normal halls count as one."""
    room = id if id in ROOM else WHERE[id][0]["id"]
    return "hall-large" if room in ("hall-small", "hall-middle") else room


def picture_of(id):
    """The name of a place's small picture (assets/guide/places/chip/): the person, else the place. None: nothing to show."""
    if id in names.CHIP:
        return names.CHIP[id]
    if id in ROOM:
        return ROOM[id]["hero"] or next(p.pic for p in ROOM[id]["places"] if p.pic)
    return WHERE[id][1].who or WHERE[id][1].pic


def chip(id, words_):
    """The small picture at a name in a guide. Its link works without scripts; js/places.js opens the card instead."""
    room = ROOM.get(id) or WHERE[id][0]
    title = plain(room["title"] if id in ROOM else WHERE[id][1].title)
    CHIPS.add(id)
    pic = ('<img src="/assets/guide/places/chip/%s.webp" alt="" width="72" height="72" loading="lazy" decoding="async" />' % picture_of(id))
    start = '<a class="pl-chip%s" href="/%s#%s" data-place="%s"' % ("" if words_ else " pl-only", room["page"], "legendary-rastas" if id.startswith("rasta-") else id, id)
    return "%s>%s%s</a>" % (start, pic, words_) if words_ else '%s aria-label="Picture: %s">%s</a>' % (start, e(title), pic)


def cards():
    """data/place-cards.json for js/places.js: what the card of each place that has a chip shows."""
    out = {}
    for id in sorted(CHIPS):
        room, p, _n = (ROOM[id], None, 0) if id in ROOM else WHERE[id]
        row = {"title": plain(p.title if p else room["title"]), "how": " ".join(v for v in (room["way"], p.how if p else "") if v),
               "pic": p and p.pic or room["hero"] or picture_of(id)}
        used.add(row["pic"])
        row["alt"] = words(row["pic"])
        who = p.who if p else None
        if who:
            row["who"] = who
        if id in table.QUESTS:
            row["quests"] = [[c, COUNTER_NAMES[c]] for c in table.QUESTS[id]]
        out[id] = row
    return json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n"


def monster(slugs):
    """The site's own pictures of the monsters a part is about, beside its text."""
    return '<figure class="hb-fig pl-monster">%s<figcaption>%s</figcaption></figure>' % ("".join(
        '<a href="/monster.html?m=%s"><img src="/assets/monsters/icons/%s" alt="%s" width="%d" height="%d" loading="lazy" decoding="async" /></a>' % (
            s, MONSTERS[s]["render"] or MONSTERS[s]["icon"], e(MONSTERS[s]["name"]), *MONSTER_SIZE) for s in slugs),
        " and ".join(e(MONSTERS[s]["name"]) for s in slugs))


def grounds():
    """A tile for each hunting ground with its own part on the page; a tap goes there."""
    out = []
    for id, title, _area, at in table.OUTSIDE:
        if at:
            used.add("ground-" + id)
            out.append('<li><a href="#%s"><img src="/assets/guide/places/ground-%s-400.webp" alt="" width="400" height="225" loading="lazy" decoding="async" />'
                       '<strong>%s</strong></a></li>' % (at, id, e(title)))
    return '<ul class="pl-people pl-grounds">\n%s\n</ul>' % "\n".join(out)


def in_guide(m):
    """The pictures of one or more places for another guide, each with its caption and a link to the place."""
    if m[1].startswith("monster:"):
        return "<!-- place:%s -->\n%s\n<!-- /place -->" % (m[1], monster([i.partition(":")[2] for i in m[1].split()]))
    if m[1] == "grounds":
        return "<!-- place:grounds -->\n%s\n<!-- /place -->" % grounds()
    out, faces = [], []
    link = "%s. <a href=\"/%s#%s\">See it on the map</a>. Drawn from the game's files."
    for id in m[1].split():
        kind, _, name = id.rpartition(":")
        if kind == "map":
            room = ROOM[name]
            out.append(plan(room, "/" + room["page"]))
        elif kind == "room":
            room = ROOM[name]
            out.append(figure(room["hero"], "(max-width:640px) 92vw, 560px", link % (e(plain(TITLES[room["hero"]])), room["page"], name), " pl-one"))
        elif kind == "ground":
            out.append(figure("ground-" + name, "(max-width:720px) 44vw, 300px", e(OUTSIDE[name][1]) + ". Drawn from the game's files.", " pl-side"))
        elif kind == "side":
            room = ROOM.get(name) or WHERE[name][0]
            pic, title = (room["hero"], room["title"]) if name in ROOM else (WHERE[name][1].pic, WHERE[name][1].title)
            out.append(figure(pic, "(max-width:720px) 44vw, 300px", link % (title, room["page"], name), " pl-side"))
        elif kind == "face":
            room, p, _n = WHERE[name]
            faces.append('<li><a href="/%s#%s">%s<strong>%s</strong></a></li>' % (room["page"], name, face(p.who, "%s, up close" % plain(p.title), ""), p.title))
        else:
            room, p, _n = WHERE[name]
            out.append(figure(p.pic, "(max-width:640px) 92vw, 560px", link % (p.title, room["page"], name), " pl-one"))
    if faces:
        out.append('<ul class="pl-people">\n%s\n</ul>' % "\n".join(faces))
    inner = out[0] if len(out) == 1 else '<div class="pl-steps">\n%s\n</div>' % "\n".join(out)
    return "<!-- place:%s -->\n%s\n<!-- /place -->" % (m[1], inner)


def guides():
    """{page: (old, new)} of the other guides: their place pictures, and a chip at each name without one."""
    out = {}
    own = {p[0] for p in table.PAGES}
    for path in sorted(ROOT.glob("*.html")):
        old = path.read_text()
        chipped = path.name in CHIPPED or path.name.startswith("guide-frontier")
        if path.name in own or "<!-- place:" not in old and not chipped:
            continue
        new = MARK.sub(in_guide, old)
        if chipped:
            new = mentions.fill(path.name, new, room_of, picture_of, chip)
        new = re.sub(r'<link rel="stylesheet" href="/css/places\.css[^>]*>', CSS, new)
        for tag in ([CSS] if "/guide/places/" in new else []) + (list(CARD) if 'class="pl-chip' in new else []):
            name = re.search(r'(?:href|src)="([^?"]+)', tag)[1]
            new = re.sub(r'<(?:link rel="stylesheet" href|script src)="%s\?[^>]*>(?:</script>)?' % re.escape(name), tag, new)
            if tag not in new:
                new = new.replace('<script src="/js/loading.js', tag + '\n<script src="/js/loading.js', 1)
        out[path.name] = (old, new)
    return out


def data():
    """data/places.json for js/source.js: only the places an item source or a quest counter has."""
    out = {"_about": "Written by dev/make-places.py from dev/places/table.py. places: the person or counter behind an item source or a list of quests; "
                     "pin: per cent of the map's width and height.", "places": {}, "sources": table.SOURCES, "quests": table.QUESTS}
    for id in sorted(set(table.SOURCES.values()) | set(table.QUESTS)):
        room, p, _n = WHERE[id]
        row = {"title": plain(p.title), "room": plain(room["title"]), "page": "/%s#%s" % (room["page"], id), "how": " ".join(v for v in (room["way"], p.how) if v)}
        if p.pic:
            used.add(p.pic)
            row["pic"] = p.pic
        if p.who:
            row["who"] = p.who
        if room["box"]:
            at, tall = pins(room)
            row["map"], row["tall"], row["pin"] = "map-" + room["id"], tall, at[room["places"].index(p)]
        out["places"][id] = row
    return json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n"


def check(text):
    """What is wrong: a missing picture, a link to nowhere, Japanese, a picture nobody uses."""
    bad = []
    ids = {file: re.findall(r'\bid="([^"]+)"', t) for file, t in text.items()}
    for file, t in text.items():
        own = t.split('<main id="content"')[1].split("</main>")[0]
        if file not in {p[0] for p in table.PAGES}:            # another guide: only what this tool wrote (the rest: dev/check-links.py)
            own = "".join(m[0] for m in MARK.finditer(own)) + "".join(m[0] for m in mentions.CHIP_TAG.finditer(own))
            if file in CHIPPED or file.startswith("guide-frontier"):
                bad += mentions.problems(file, t, room_of, picture_of)
        bad += ["%s: two places are called %s" % (file, i) for i in set(ids[file]) if ids[file].count(i) > 1]
        bad += ["%s: no such file: %s" % (file, p) for p in set(re.findall(r'/(assets/(?:guide|monsters)/[^" ]+\.(?:webp|png))', own)) if not (ROOT / p).exists()]
        for page, anchor in re.findall(r'href="(?:/([^"#]*))?(?:#([^"]*))?"', own):
            page = (page or file).split("?")[0]
            if page not in text and not (ROOT / page).exists():
                bad.append("%s: no such page: %s" % (file, page))
            elif anchor and page.endswith(".html"):
                if page not in ids:
                    ids[page] = re.findall(r'\bid="([^"]+)"', (ROOT / page).read_text())
                if anchor not in ids[page]:
                    bad.append("%s: %s has no place %s" % (file, page, anchor))
        for id in re.findall(r"/source\.html\?id=([a-z0-9-]+)", own):
            if not any((ROOT / "data/sources" / (folder + id + ".json")).exists() for folder in ("", "quests/")):
                bad.append("%s: no item source or quest counter %s" % (file, id))
        if re.search("[\u3040-\u30fa\u4e00-\u9fff]", own):
            bad.append("%s: Japanese text" % file)
        for tag in re.findall(r"<img [^>]*places/[^>]*>", own):
            small = "108px" in tag or "/places/chip/" in tag or "-400.webp" in tag      # a tile or a chip: its words stand right beside it
            if not all(a in tag for a in (' alt="', ' width="', ' height="')) or 'alt=""' in tag and not small:
                bad.append("%s: a picture without words or size: %s" % (file, tag[:90]))
        if file in {p[0] for p in table.PAGES} and ("—" in own or "–" in own):
            bad.append("%s: a long dash" % file)
    bad += mentions.unnamed(list(ROOM) + list(WHERE))
    chips = {picture_of(i) for i in CHIPS}
    bad += ["small picture that no guide uses: " + p.stem for p in sorted((PICTURES / "chip").glob("*.webp")) if p.stem not in chips]
    bad += ["QUESTS: no such quest counter: " + c for c in {c for mine in table.QUESTS.values() for c in mine} - set(COUNTER_NAMES)]
    bad += ["the table names an item source that is not there: " + s for s in table.SOURCES if s not in SOURCE_NAMES]
    bad += ["picture not on any page: " + p.stem for p in sorted(PICTURES.glob("*.webp"))
            if not re.search(r"-(400|700|800)$", p.stem) and not p.stem.startswith("map-") and p.stem not in used]
    bad += ["js/%s: its place pictures need ?v=%d" % (f, PICTURE_VERSION) for f in ("places.js", "source.js", "sources.js")
            if set(re.findall(r"\.webp(?:\?v=(\d+))?", (ROOT / "js" / f).read_text())) != {str(PICTURE_VERSION)}]
    bad += ["COUNTERS: no such place: " + at for at in table.COUNTERS.values() if 'id="%s"' % at.split("#")[1] not in text[at.split("#")[0]]]
    size = sum(p.stat().st_size for p in PICTURES.rglob("*.webp"))
    if size > 40e6:
        bad.append("the pictures are over 40 MB: %d" % size)
    return bad


def main(argv):
    if argv not in ([], ["--check"]):
        sys.exit(__doc__)
    pages = {p[0]: write_page(*p) for p in table.PAGES}
    pages.update(guides())
    pages = {file: (old, fresh(new)) for file, (old, new) in pages.items()}
    card_text = cards()                                       # first: it says which pictures the cards use
    bad = check({f: new for f, (_old, new) in pages.items()})
    path = ROOT / "data/places.json"
    pages["data/places.json"] = (path.read_text() if path.exists() else "", data())
    path = ROOT / "data/place-cards.json"
    pages["data/place-cards.json"] = (path.read_text() if path.exists() else "", card_text)
    stale = [f for f, (old, new) in pages.items() if old != new]
    for f in stale:
        if argv:
            bad.append(f + " is out of date: run python3 dev/make-places.py")
        else:
            (ROOT / f).write_text(pages[f][1])
            print("wrote", f)
    print("\n".join(bad) or "Places OK: %d pages, %d pictures, %d places with chips" % (len(pages) - 2, len(used), len(CHIPS)))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
