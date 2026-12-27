#!/usr/bin/env python3
"""Checks dev/places/mentions.py on small made-up pages: which names get a picture, which don't, and that taking them out again
gives the page back byte for byte.

    python3 dev/places/check_mentions.py        "mentions OK", exit code 1 when one is wrong"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from places import mentions  # noqa: E402

ROOMS = {"grocer": "square", "general-store": "square", "guild-master": "square", "blacksmith": "blacksmith", "square": "square"}


def room_of(id):
    return ROOMS.get(id, id)


def chip(id, words):
    if words:
        return '<a class="pl-chip" href="/m.html#%s" data-place="%s"><img src="x" alt="" />%s</a>' % (id, id, words)
    return '<a class="pl-chip pl-only" href="/m.html#%s" data-place="%s"><img src="x" alt="" /></a>' % (id, id)


def ids(html):
    """The places that got a picture, in the page's order; and the page must come back whole."""
    page = '<main>\n<section id="s">\n<h2>Title</h2>\n%s\n</section>\n</main>' % html
    full = mentions.fill("test.html", page, room_of, lambda id: id, chip)
    assert mentions.bare(full) == page, "bare() does not give the page back: " + html
    assert mentions.fill("test.html", full, room_of, lambda id: id, chip) == full, "a second run changes the page: " + html
    assert not mentions.problems("test.html", full, room_of, lambda id: id), "its own page has a problem: " + html
    missing = mentions.problems("test.html", page, room_of, lambda id: id)
    found = [part.split('"')[0] for part in full.split('data-place="')[1:]]
    assert bool(missing) == bool(found), "problems() and fill() disagree: " + html
    return found


CASES = [
    ("a name", "<p>Go to Mama Grocer now.</p>", ["grocer"]),
    ("the first mention only", "<p>Mama Grocer sells. Mama Grocer cooks.</p>", ["grocer"]),
    ("once more under the next heading", "<p>Mama Grocer.</p>\n<h3>Next</h3>\n<p>Mama Grocer.</p>", ["grocer", "grocer"]),
    ("two people", "<p>Mama Grocer and the Guild Master.</p>", ["grocer", "guild-master"]),
    ("a picture is in the section", '<!-- place:grocer -->\n<figure></figure>\n<!-- /place -->\n<p>Mama Grocer.</p>', []),
    ("a name inside a link keeps the link", '<p><a href="/food.html">Mama Grocer</a></p>', ["grocer"]),
    ("the title of a quest", '<p><a href="/quest.html?id=1">The Guild Master\'s test</a></p>', []),
    ("not in a caption", "<figure><figcaption>Mama Grocer</figcaption></figure>", []),
    ("no name", "<p>Eat before the quest.</p>", []),
    ("part of a longer word", "<p>Blacksmiths everywhere.</p>", []),
]


def main():
    bad = 0
    for name, html, want in CASES:
        try:
            got = ids(html)
        except AssertionError as error:
            got = str(error)
        if got != want:
            bad += 1
            print("FAIL %s: %s, want %s" % (name, got, want))
    page = '<main>\n<section id="s">\n<h2>Title</h2>\n<h3>Mama Grocer</h3>\n%s</section>\n</main>'
    for name, html, want in (("a heading that names a person wants a picture", "<p>Bento.</p>\n", True),
                             ("a heading with its picture", "<!-- place:grocer -->\n<!-- /place -->\n", False)):
        if bool(mentions.problems("test.html", page % html, room_of, lambda id: id)) != want:
            bad += 1
            print("FAIL " + name)
    print("%d of %d cases failed" % (bad, len(CASES) + 2) if bad else "mentions OK: %d cases" % (len(CASES) + 2))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
