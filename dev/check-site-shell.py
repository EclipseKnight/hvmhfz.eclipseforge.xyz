#!/usr/bin/env python3
"""Checks dev/site-shell.py on a small made-up site in a temporary folder.

A page without markers gets them, its menu link and menu marked, the search script and its breadcrumbs
(group, trail, item stand-in; none on a page with crumbs false) in place of its "Hunsterverse · X" kicker or
its old breadcrumbs; a second run changes nothing; a hand-edited nav, a page missing from pages.json and a
wrong group are reported; an indexable page gets a self-canonical link, a detail page none, and a noindex page
keeps its own; menu link icons from nav-icons.json (site icon, game picture with its 2x twin, none, a stale entry
is an error) leave nav.html and the current-link marking as they were.

Usage: python3 dev/check-site-shell.py   (exit code 0 = all good)
"""
import importlib.util
import json
import pathlib
import sys
import tempfile

sys.dont_write_bytecode = True  # no __pycache__ in the site
spec = importlib.util.spec_from_file_location("site_shell", pathlib.Path(__file__).resolve().parent / "site-shell.py")
shell = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shell)

NAV = """<a class="skip-link" href="#content">Skip to content</a>
<header class="site-nav">
  <nav id="site-menu" aria-label="Main">
    <div class="nav-group">
      <button type="button" class="navlink nav-group-toggle" aria-expanded="false" aria-controls="nav-a">A</button>
      <div class="nav-menu" id="nav-a">
        <a class="navlink" href="/a.html">All of A</a>
        <a class="navlink" href="/one.html">One</a>
      </div>
    </div>
    <a class="navlink" href="/two.html">Two</a>
  </nav>
</header>
"""
FOOTER = '<footer class="site-foot"><a href="/privacy.html">Privacy</a></footer>\n'
PAGE = """<!DOCTYPE html>
<html>
  <head><title>{title}</title>
    <meta name="description" content="About {title}." />{head}
  </head>
  <body>
    <a class="skip-link" href="#content">Skip</a>
    <header class="site-nav">old nav</header>

    <main id="content">
      <p class="kicker">Hunsterverse · Old</p>
      <h1>{title}</h1>
    </main>

    <footer class="site-foot">old footer</footer>
    <script src="/js/{title}.js"></script>
  </body>
</html>
"""
PAGES = [
    {"page": "one.html", "group": "A", "label": "One", "title": "one", "current": "/one.html"},
    {"page": "two.html", "group": None, "label": "Two", "title": "two", "current": "/two.html"},
    {"page": "sub.html", "group": "A", "label": "Sub", "title": "sub", "current": "/one.html",
     "trail": [["One", "/one.html"]], "item": True},
    {"page": "home.html", "group": None, "label": "Home", "title": "home", "current": None, "crumbs": False},
    {"page": "old.html", "group": "A", "label": "It's old", "title": "old", "current": "/one.html"},
    {"page": "a.html", "group": "A", "label": "A", "title": "a", "current": "/a.html"},
    {"page": "moved.html", "group": "A", "label": "Moved", "title": "moved", "current": "/one.html"},
]
# Extra head lines per page: a noindex page keeps its canonical to the page that replaced it.
HEADS = {"moved.html": '\n    <meta name="robots" content="noindex" />\n    <link rel="canonical" href="https://frontier.hunsterverse.net/one.html" />'}
OLD_CRUMBS = '<nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li>hand-made</li></ol></nav>\n'
INLINE = '<main id="content">inline</main>'


failures = []


def expect(what, ok):
    if not ok:
        failures.append(what)


with tempfile.TemporaryDirectory() as tmp:
    root = pathlib.Path(tmp)
    (root / "dev/shell").mkdir(parents=True)
    (root / "dev/shell/nav.html").write_text(NAV)
    (root / "dev/shell/footer.html").write_text(FOOTER)
    (root / "dev/shell/pages.json").write_text(json.dumps(PAGES))
    for entry in PAGES:
        (root / entry["page"]).write_text(PAGE.format(title=entry["title"], head=HEADS.get(entry["page"], "")))
    old = (root / "old.html").read_text()
    (root / "old.html").write_text(old.replace("    <main", OLD_CRUMBS + "    <main", 1))
    two = (root / "two.html").read_text()
    (root / "two.html").write_text(two[:two.index("<main")] + INLINE + two[two.index("</main>") + 7:])

    expect("check mode lists the unmarked pages", len(shell.problems(root)) == len(PAGES))
    expect("first run has no errors", shell.problems(root, write=True) == [])
    sub = (root / "sub.html").read_text()
    expect("first run leaves nothing out of sync", shell.problems(root) == [])
    expect("old nav and footer are gone", "old nav" not in sub and "old footer" not in sub)
    expect("page's own head, main and script are kept",
           "<title>sub</title>" in sub and "<h1>sub</h1>" in sub and "/js/sub.js" in sub)
    expect("sub page marks the One link", 'href="/one.html" aria-current="page">One' in sub)
    expect("sub page marks menu A", "nav-group-toggle is-current" in sub)
    expect("a menu button with an icon is named by its text",
           shell.nav_groups(NAV.replace('aria-controls="nav-a">A<',
                                        'aria-controls="nav-a"><span class="ic ic-a" aria-hidden="true"></span>A<'))
           == {"/a.html": "A", "/one.html": "A", "/two.html": None})
    expect("search script added once", sub.count("/js/search.js") == 1)
    expect("sticky tables script added once", sub.count("/js/sticky-tables.js") == 1)
    expect("sub page has Home > A (linking its hub, a.html) > One > its item stand-in",
           '<ol><li><a href="/">Home</a></li><li><a href="/a.html">A</a></li><li><a href="/one.html">One</a></li>'
           '<li aria-current="page" data-crumb-item>Sub</li></ol>' in sub)
    hub = (root / "a.html").read_text()
    expect("the hub page has Home > A, no group crumb of its own",
           '<ol><li><a href="/">Home</a></li><li aria-current="page">A</li></ol>' in hub)
    expect("breadcrumbs open the main, the kicker is gone",
           sub.index('<main id="content">') < sub.index("site-shell:crumbs") < sub.index("breadcrumbs")
           < sub.index("/site-shell:crumbs") < sub.index("<h1>") and "kicker" not in sub)
    home = (root / "home.html").read_text()
    expect("crumbs false: no breadcrumbs, kicker still removed", "breadcrumbs" not in home and "kicker" not in home)
    old = (root / "old.html").read_text()
    expect("old breadcrumbs replaced in place, label escaped",
           "hand-made" not in old and old.count('class="breadcrumbs"') == 1
           and old.index("breadcrumbs") < old.index("<main") and "It&#x27;s old</li>" in old)
    two = (root / "two.html").read_text()
    expect("top-level page marks its link and no menu",
           'href="/two.html" aria-current="page"' in two and "is-current" not in two)
    expect("top-level page: Home > page, inline main content kept",
           '<li><a href="/">Home</a></li><li aria-current="page">Two</li>' in two and "inline</main>" in two)
    one = (root / "one.html").read_text()
    expect("an indexable page names itself as canonical, after its description",
           one.count('rel="canonical"') == 1 and one.index('name="description"')
           < one.index('<link rel="canonical" href="https://frontier.hunsterverse.net/one.html" />'))
    expect("a detail page (item) gets no static canonical", 'rel="canonical"' not in sub)
    moved = (root / "moved.html").read_text()
    expect("a noindex page keeps its own canonical",
           moved.count('rel="canonical"') == 1 and 'href="https://frontier.hunsterverse.net/one.html"' in moved)
    expect("header markers wrap the shell", sub.index("site-shell:header") < sub.index("skip-link") < sub.index("/site-shell:header"))

    before = {p.name: p.read_text() for p in root.glob("*.html")}
    shell.problems(root, write=True)
    expect("second run changes nothing", before == {p.name: p.read_text() for p in root.glob("*.html")})

    (root / "one.html").write_text(before["one.html"].replace(">One</a>", ">Uno</a>"))
    expect("hand-edited nav is reported", any("one.html: out of sync" in p for p in shell.problems(root)))
    (root / "one.html").write_text(before["one.html"])

    (root / "new.html").write_text(PAGE.format(title="new", head=""))
    expect("page missing from pages.json is reported", any("new.html: not in" in p for p in shell.problems(root)))
    (root / "new.html").unlink()

    (root / "dev/shell/pages.json").write_text(json.dumps([dict(PAGES[0], group=None)] + PAGES[1:]))
    expect("wrong group is reported", any("one.html: group" in p for p in shell.problems(root)))
    (root / "dev/shell/pages.json").write_text(json.dumps(PAGES))

    # Menu link icons come from nav-icons.json; nav.html stays plain text (other checks read it).
    (root / "dev/shell/nav-icons.json").write_text(json.dumps(
        {"_about": "note", "/one.html": "ic-one", "/a.html": "/assets/icons/1x/item-1-2.png"}))
    expect("icons: the pages are out of date until written", len(shell.problems(root)) == len(PAGES))
    expect("icons: written without errors", shell.problems(root, write=True) == [])
    sub = (root / "sub.html").read_text()
    expect("icons: a site icon after the current link's marking, menu still marked",
           'href="/one.html" aria-current="page"><span class="ic ic-one" aria-hidden="true"></span>One</a>' in sub
           and "nav-group-toggle is-current" in sub)
    expect("icons: a game picture with its 2x twin, lazy and decorative",
           '<a class="navlink" href="/a.html"><img class="nav-gi" src="/assets/icons/1x/item-1-2.png" '
           'srcset="/assets/icons/2x/item-1-2.png 2x" alt="" width="20" height="20" loading="lazy" '
           'decoding="async" />All of A</a>' in sub)
    expect("icons: a link without an entry stays plain", '<a class="navlink" href="/two.html">Two</a>' in sub)
    expect("icons: nav.html itself is untouched", (root / "dev/shell/nav.html").read_text() == NAV)
    (root / "dev/shell/nav-icons.json").write_text(json.dumps({"/gone.html": "ic-x"}))
    try:
        shell.problems(root)
        expect("icons: an entry for a link that is not in the menu is an error", False)
    except shell.ShellError as error:
        expect("icons: the error names the link", "/gone.html" in str(error))

for line in failures:
    print("FAIL", line)
print(f"{len(failures)} failure(s)" if failures else "site shell generator OK")
sys.exit(1 if failures else 0)
