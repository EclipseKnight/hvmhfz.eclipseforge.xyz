#!/usr/bin/env python3
"""Write sitemap.xml: every page search engines should index, each with its lastmod from git.

    python3 dev/make-sitemap.py           rewrites sitemap.xml (run after adding, removing or committing pages)
    python3 dev/make-sitemap.py --check   exit 1 if sitemap.xml lists other pages or a lastmod older than the
                                          page's last content change; changes nothing
    python3 dev/make-sitemap.py --self-test   the lastmod rule on a made-up repo

The pages, in this order:
  - the home page as /, then every other page in the site root in dev/shell/pages.json order, except
    noindex pages, forwarding notices (meta refresh), detail pages (pages.json "item": they show one thing per
    ?id=, which a crawler without JavaScript can't see) and 404.html and admin.html (dev/check-nav.py
    UNLISTED);
  - the static database pages, db/monster/<slug>.html (dev/make-db-pages.py), in place of the old
    monster.html?m=<slug> entries.
lastmod is the day (UTC) the page's own content last changed: the author date of the last commit that changed
it, not counting changes to the site shell alone (the header, breadcrumbs and footer that dev/site-shell.py writes
into every page, and the ?v= cache-busters of the stylesheet and scripts). A page whose content has uncommitted
changes, or that is not committed yet, gets today's date.
Why: a nav, footer or script-version change rewrites every page, and none of them is news to a search engine;
counting those (and using the commit date, which a rebase moves to the day of the rebase) made --check fail for
all 222 pages the day after they were committed. The author date stays when a branch is rebased.
So --check fails only when a page's content changed in a commit newer than its lastmod: run this script after
committing content on a later day (the generators that rewrite pages run it themselves: dev/make-db-pages.py's
README section). No priority or changefreq: Google ignores both. One sitemap holds at most 50,000 URLs; the
script refuses to write more (split it into a sitemap index then).
"""
import datetime
import html
import json
import os
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://frontier.hunsterverse.net"
UNLISTED = {"404.html", "admin.html"}  # as dev/check-nav.py


def indexable(path, entry):
    text = path.read_text(encoding="utf-8")
    return not (entry.get("item") or path.name in UNLISTED
                or re.search(r'<meta name="robots" content="[^"]*noindex', text)
                or re.search(r'<meta http-equiv="refresh"', text, re.I))


def pages(root=ROOT):
    """The files to list, as paths from the site root, in sitemap order."""
    entries = json.loads((root / "dev" / "shell" / "pages.json").read_text(encoding="utf-8"))
    names = ["index.html"] + [e["page"] for e in entries if e["page"] != "index.html"]
    by_name = {e["page"]: e for e in entries}
    out = [n for n in names if (root / n).is_file() and indexable(root / n, by_name.get(n, {}))]
    out += [str(p.relative_to(root)) for p in sorted((root / "db").glob("*/*.html"))]
    return out


def url(rel):
    return SITE + "/" + ("" if rel == "index.html" else rel)


MAX_URLS = 50000  # the sitemap protocol's limit for one file

# The parts of a page that are the same on every page (dev/site-shell.py; the static db/ pages carry the same
# header and footer without the markers) and the cache-busters: a change in them alone is not a content change.
SHELL = [re.compile(r"<!-- site-shell:(header|crumbs|footer).*?<!-- /site-shell:\1 -->", re.S),
         re.compile(r'<header class="site-nav".*?</header>', re.S),
         re.compile(r'<nav class="breadcrumbs".*?</nav>', re.S),
         re.compile(r'<footer class="site-foot".*?</footer>', re.S),
         re.compile(r'<script src="/js/search\.js[^"]*" defer></script>'),
         re.compile(r"\?v=\d+")]


def content(text):
    """A page without its shell and cache-busters, whitespace ignored: what lastmod follows."""
    for pattern in SHELL:
        text = pattern.sub("", text)
    return " ".join(text.split())


def git(root, *args, data=None):
    env = dict(os.environ, TZ="UTC")
    return subprocess.run(["git", *args], cwd=root, input=data, capture_output=True, check=True, env=env).stdout


def git_dates(files, root=ROOT):
    """file -> the day its content last changed (module doc); dirty or new content -> today."""
    today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    # every commit that touched each file, newest first: (commit, author day)
    history = {f: [] for f in files}
    log = git(root, "log", "--format=@%H %ad", "--date=format-local:%Y-%m-%d", "--name-only", "--no-renames",
              "--", *files).decode()
    commit = None
    for line in log.splitlines():
        if line.startswith("@"):
            commit = line[1:].split()
        elif line in history:
            history[line].append(commit)
    blobs = BlobReader(root)
    dates = {}
    try:
        for f in files:
            versions = history[f]
            if not versions:
                dates[f] = today
                continue
            newest = blobs.content(versions[0][0], f)
            if content((root / f).read_text(encoding="utf-8")) != newest:
                dates[f] = today
                continue
            # walk back while a commit changed only the shell: its content equals the version before it
            day, current = versions[0][1], newest
            for (_, day_), (older, _) in zip(versions, versions[1:]):
                day = day_
                previous = blobs.content(older, f)
                if previous != current:
                    break
                current = previous
            else:
                day = versions[-1][1]
            dates[f] = day
    finally:
        blobs.close()
    return dates


class BlobReader:
    """Reads committed files through one git cat-file --batch process (thousands of pages, one process)."""

    def __init__(self, root):
        self.proc = subprocess.Popen(["git", "cat-file", "--batch"], cwd=root, stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE)
        self.cache = {}

    def content(self, commit, path):
        key = (commit, path)
        if key not in self.cache:
            self.proc.stdin.write(f"{commit}:{path}\n".encode())
            self.proc.stdin.flush()
            header = self.proc.stdout.readline().split()
            if len(header) < 3 or header[1] == b"missing":
                self.cache[key] = None
            else:
                body = self.proc.stdout.read(int(header[2]))
                self.proc.stdout.read(1)  # the newline after each object
                self.cache[key] = content(body.decode("utf-8", "replace"))
        return self.cache[key]

    def close(self):
        self.proc.stdin.close()
        self.proc.wait()


def render(files, dates):
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    lines += [f"  <url><loc>{html.escape(url(f))}</loc><lastmod>{dates[f]}</lastmod></url>" for f in files]
    return "\n".join(lines + ["</urlset>", ""])


def check(root=ROOT):
    """Problems of sitemap.xml: missing or extra pages, a lastmod missing or older than the last commit."""
    files = pages(root)
    committed = git_dates(files, root)
    listed = dict(re.findall(r"<loc>([^<]*)</loc><lastmod>([^<]*)</lastmod>",
                             (root / "sitemap.xml").read_text(encoding="utf-8")))
    listed = {html.unescape(k): v for k, v in listed.items()}
    found = []
    want = {url(f): f for f in files}
    for u in sorted(set(want) - set(listed)):
        found.append(f"sitemap.xml: {u} is missing (or has no lastmod)")
    for u in sorted(set(listed) - set(want)):
        found.append(f"sitemap.xml: {u} should not be listed")
    for u, f in want.items():
        if u in listed and listed[u] < committed[f]:
            found.append(f"sitemap.xml: {u} lastmod {listed[u]} is older than its content's last change ({committed[f]})")
    return found


def self_test():
    """lastmod on a made-up repo: a shell-only commit keeps the date, a content commit moves it, a rebase (new
    commit date, same author date) keeps it, uncommitted content is today."""
    import tempfile
    page = lambda body, nav="a", v="1": (f'<html><head><link rel="stylesheet" href="/css/styles.css?v={v}" /></head><body>'
                                         f'<!-- site-shell:header -->{nav}<!-- /site-shell:header -->'
                                         f'<main>{body}</main><footer class="site-foot">{nav}</footer></body></html>')
    results = []
    with tempfile.TemporaryDirectory() as tmp:
        root = pathlib.Path(tmp)

        def commit(day, body, nav="a", v="1", committed=None):
            (root / "a.html").write_text(page(body, nav, v), encoding="utf-8")
            env = {"GIT_AUTHOR_DATE": f"{day}T12:00:00Z", "GIT_COMMITTER_DATE": f"{committed or day}T12:00:00Z"}
            subprocess.run(["git", "add", "-A"], cwd=root, check=True)
            subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", day], cwd=root,
                           check=True, env=dict(os.environ, **env))

        subprocess.run(["git", "init", "-q"], cwd=root, check=True)
        commit("2026-01-01", "first")
        commit("2026-01-02", "first", nav="b", v="2")                 # shell and ?v= only
        commit("2026-01-03", "first", nav="c", committed="2026-02-01")  # shell only, rebased later
        results.append(("shell-only commits keep the content's day", git_dates(["a.html"], root)["a.html"], "2026-01-01"))
        commit("2026-01-04", "second", nav="c")
        commit("2026-01-05", "second", nav="d", committed="2026-03-01")
        results.append(("a content commit moves it, a rebased shell commit doesn't", git_dates(["a.html"], root)["a.html"], "2026-01-04"))
        (root / "a.html").write_text(page("second", nav="e", v="9"), encoding="utf-8")
        results.append(("an uncommitted shell change keeps it", git_dates(["a.html"], root)["a.html"], "2026-01-04"))
        (root / "a.html").write_text(page("third"), encoding="utf-8")
        today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
        results.append(("uncommitted content is today", git_dates(["a.html"], root)["a.html"], today))
    failed = [r for r in results if r[1] != r[2]]
    for name, got, want in results:
        print(("ok   " if got == want else "FAIL ") + f"{name}: {got}" + ("" if got == want else f" (want {want})"))
    print(f"{len(results) - len(failed)}/{len(results)} self-test cases passed")
    sys.exit(1 if failed else 0)


def main():
    if "--self-test" in sys.argv[1:]:
        self_test()
    if "--check" in sys.argv[1:]:
        found = check()
        for line in found:
            print(line)
        print(f"{len(found)} problem(s), run python3 dev/make-sitemap.py" if found else "sitemap OK")
        sys.exit(1 if found else 0)
    files = pages()
    if len(files) > MAX_URLS:
        sys.exit(f"{len(files)} pages: more than one sitemap may hold ({MAX_URLS}); split it into a sitemap index")
    dates = git_dates(files)
    (ROOT / "sitemap.xml").write_text(render(files, dates), encoding="utf-8")
    print(f"sitemap.xml: {len(files)} pages")


if __name__ == "__main__":
    main()
