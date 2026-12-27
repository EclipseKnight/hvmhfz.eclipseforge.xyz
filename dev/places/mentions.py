"""Finds the names of today's places and people in the guides, and gives each a small picture ("chip") in its place.

A section is what stands under one <h2> or <h3>. In each, the first mention of a place gets a chip, unless a picture of it
(<!-- place:... -->, dev/make-places.py) is in the same section:

    <a class="pl-chip" href="/guide-mezeporta.html#grocer" data-place="grocer"><img ... />Mama Grocer</a>

A name inside a link keeps that link; the chip follows it, picture only, with its name as the label. js/places.js opens the card;
without scripts the chip is a plain link to the Mezeporta map. fill() writes them, bare() takes them out again: other tools that
write or copy guide text compare with bare(). The names: dev/places/names.py."""
import html
import re

from . import names

# a chip is an <a class="pl-chip"> with one <img> first, and nothing else in it than the words that were there before
CHIP_TAG = re.compile(r'<a class="pl-chip"[^>]*><img [^>]*>(.*?)</a>|<a class="pl-chip pl-only"[^>]*><img [^>]*></a>', re.S)
TOKEN = re.compile(r"<!--.*?-->|<[^>]+>|[^<]+", re.S)
INLINE = {"a", "abbr", "b", "code", "em", "i", "kbd", "small", "span", "strong", "sub", "sup", "time", "wbr"}
QUIET = {"button", "figure", "h1", "h4", "h5", "nav", "pre", "script", "style", "summary", "svg", "select", "template", "th"}
VOID = {"br", "hr", "img", "input", "link", "meta", "source", "wbr"}
# a name inside a link to one of these is the title of a quest, an item, a list or a section, not the place
TITLES = re.compile(r'href="(?:https?:|/(?:quest|item|monster|skill|equipment|weapons|armor|currencies|catalog|quests|items|changelog|achievements)\.html|/guide-[a-z-]+\.html#hv-)')
PASS = "-"


def bare(text):
    """The page without its chips: exactly what it was before fill()."""
    return CHIP_TAG.sub(lambda m: m[1] or "", text)


def patterns():
    rows = [(id, p) for id, ways in names.NAMES.items() for p in ways] + [(PASS, p) for p, _why in names.PASSING]
    return [(id, re.compile(r"(?<![\w/-])(?:%s)(?!\w)" % p)) for id, p in rows]


PATTERNS = patterns()


def find(text):
    """[(start, end, place id)] of the names in plain text: the longest at each spot, passing words left out."""
    seen = sorted(((m.start(), -m.end(), n, id) for n, (id, p) in enumerate(PATTERNS) for m in p.finditer(text)))
    out, at = [], 0
    for start, end, _n, id in seen:
        if start >= at:
            at = -end
            if id != PASS:
                out.append((start, -end, id))
    return out


class Section:
    def __init__(self, id, level=0):
        self.id, self.level, self.text, self.chars, self.marks, self.chips, self.heading = id, level, [], [], [], [], ""

    def add(self, letter, at, link, token):
        self.text.append(letter)
        self.chars.append((at, link, token))


def sections(text):
    """The sections of a page's <main>, each with its readable letters and where each stands in the file."""
    start = text.index("<main")
    end = text.index("</main>", start)
    out, quiet, link, own, skip, head = [Section("")], [], None, "", False, None
    for token, m in enumerate(TOKEN.finditer(text, start, end)):
        t, now = m[0], out[-1]
        if t.startswith("<!--"):
            mark = re.match(r"<!-- place:(.+?) -->", t)
            if mark:
                skip = True
                now.marks += mark[1].split()
            elif t == "<!-- /place -->":
                skip = False
            continue
        if skip:
            continue
        if t[0] == "<":
            tag = re.match(r"</?([a-z0-9]+)", t)[1]
            closing = t[1] == "/"
            if tag == "section" and not closing:
                own = (re.search(r'\bid="([^"]+)"', t) or [None, ""])[1]
            if tag in ("h2", "h3"):
                if closing:
                    head = None
                else:
                    out.append(Section((re.search(r'\bid="([^"]+)"', t) or [None, own])[1], int(tag[1])))
                    head = out[-1]
                continue
            if tag in QUIET or not closing and re.search(r'class="[^"]*\b(?:toc|hb-pager|hb-toc|hb-tile|hb-tiles|kicker)\b', t):
                if closing and quiet and quiet[-1][0] == tag:
                    quiet.pop()
                elif not closing and tag not in VOID:
                    quiet.append([tag, 0])
            elif quiet and tag == quiet[-1][0]:
                quiet[-1][1] += -1 if closing else 1
                if quiet[-1][1] < 0:
                    quiet.pop()
            if tag == "a":
                now.chips += re.findall(r'class="pl-chip[^>]*data-place="([a-z0-9-]+)"', t)
                link = None if closing else [t, None]
                if closing and now.chars and now.chars[-1][1]:
                    now.chars[-1][1][1] = m.end()          # where the link ends: a picture goes behind it
            if tag not in INLINE:
                now.add("\n", m.start(), None, token)
            continue
        for piece in re.finditer(r"&(?:#\d+|#x[0-9a-fA-F]+|\w+);|.", t, re.S):
            letter = html.unescape(piece[0])
            letter = " " if letter.isspace() or letter == "\xa0" else letter
            if head is not None:
                head.heading += letter
            elif not quiet and len(out) > 1:
                now.add(letter[0], m.start() + piece.start(), link, token)
    return out


def covered(marks, room_of):
    """What the pictures of a section show already: the place itself and the room it is in."""
    out = set()
    for mark in marks:
        kind, _, id = mark.rpartition(":")
        if kind not in ("monster", "ground") and id != "grounds":
            out |= {id, room_of(id)}
    return out


def mentions(page, section):
    """[(first letter, after the last, place id, link)] of a section; the titles of quests, items and the like left out."""
    out = []
    for a, b, id in find("".join(section.text)):
        link = section.chars[a][1]
        if link and "pl-chip" in link[0]:
            link = None
        if link and (TITLES.search(link[0]) or "class=" in link[0] or not link[1]):
            continue
        id = names.MEANS.get((page, section.id, id), (id, ""))[0]
        if id:
            out.append((a, b, id, link))
    return out


def wanted(page, text, room_of, picture_of):
    """[(section, place id, first letter, after the last, link)]: the mention that gets a chip, one for each picture not there yet."""
    out = []
    for s in sections(text):
        have, best = covered(s.marks, room_of), {}
        pictures = {picture_of(id) for id in have}
        for a, b, id, link in mentions(page, s):                # a name outside a link comes before one inside
            if id not in best or best[id][2] and not link:
                best[id] = (a, b, link)
        for id, (a, b, link) in sorted(best.items(), key=lambda v: v[1][0]):
            pic = picture_of(id)
            if id not in have and pic and pic not in pictures:
                pictures.add(pic)
                out.append((s, id, a, b, link))
    return out


def fill(page, text, room_of, picture_of, chip):
    """The page with a chip at each name that wants one. chip(id, words) gives the HTML; words None: the picture alone."""
    text, edits = bare(text), []
    for s, id, first, after, link in wanted(page, text, room_of, picture_of):
        a, b = s.chars[first][0], s.chars[after - 1][0]
        b = text.index(";", b) + 1 if text[b] == "&" else b + 1
        if link:
            edits.append((link[1], link[1], chip(id, None)))
        elif s.chars[first][2] == s.chars[after - 1][2]:
            edits.append((a, b, chip(id, text[a:b])))
        else:                                                   # a tag inside the name: the picture behind it
            edits.append((b, b, chip(id, None)))
    for a, b, new in sorted(edits, reverse=True):
        text = text[:a] + new + text[b:]
    return text


def problems(page, text, room_of, picture_of):
    """Sections that name a place, in their words or their heading, and show neither its picture nor a chip."""
    bad, parts = [], sections(text)
    for n, s in enumerate(parts):
        inside = [s]                                            # an <h2> with parts under it: they may show it
        if s.level == 2:
            for later in parts[n + 1:]:
                if later.level == 2:
                    break
                inside.append(later)
        shown = lambda some: set().union(*(covered(x.marks, room_of) | set(x.chips) for x in some))
        for where, ids, some in (("text", [m[2] for m in mentions(page, s)], [s]), ("heading", [names.MEANS.get((page, s.id, i), (i, ""))[0] for _a, _b, i in find(s.heading)], inside)):
            have = shown(some)
            pictures = {picture_of(i) for i in have}
            bad += ["%s#%s: the %s names %s, with neither a picture nor a chip of it" % (page, s.id, where, i) for i in dict.fromkeys(ids)
                    if i and picture_of(i) and i not in have and picture_of(i) not in pictures]
    return bad


def unnamed(ids):
    """Places of the table that names.py says nothing about, and names of places that are not there."""
    known = set(names.NAMES) | set(names.UNNAMED)
    return ["names.py says nothing about the place " + i for i in ids if i not in known] + \
           ["names.py names a place that is not in the table: " + i for i in sorted(known) if i not in ids]
