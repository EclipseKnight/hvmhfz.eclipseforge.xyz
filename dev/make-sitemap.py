#!/usr/bin/env python3
"""Write sitemap.xml: every page search engines should index, each with its lastmod from git.

    python3 dev/make-sitemap.py           rewrites sitemap.xml (run after adding, removing or committing pages)
    python3 dev/make-sitemap.py --check   exit 1 if sitemap.xml lists other pages or a lastmod older than the
                                          page's last commit; changes nothing

The pages, in this order:
  - the home page as /, then every other page in the site root in dev/shell/pages.json order, except
    noindex pages, forwarding notices (meta refresh), detail pages (pages.json "item": they show one thing per
    ?id=, which a crawler without JavaScript can't see) and 404.html and admin.html (dev/check-nav.py
    UNLISTED);
  - the static database pages, db/monster/<slug>.html (dev/make-db-pages.py), in place of the old
    monster.html?m=<slug> entries.
lastmod is the date (UTC) of the last commit that changed the file; a file with uncommitted changes, or not
committed yet, gets today's date. So after a commit on a later day, --check asks for a fresh run. No priority
or changefreq: Google ignores both.
"""
import datetime
import html
import json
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


def git_dates(files, root=ROOT):
    """file -> the date of its last commit, for committed files; dirty and new files -> today."""
    today = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    dates = {}
    log = subprocess.run(["git", "log", "--format=@%cs", "--name-only", "--", *files],
                         cwd=root, capture_output=True, text=True, check=True).stdout
    day = None
    for line in log.splitlines():
        if line.startswith("@"):
            day = line[1:]
        elif line and line not in dates:
            dates[line] = day
    dirty = subprocess.run(["git", "status", "--porcelain", "--untracked-files=all", "--", *files],
                           cwd=root, capture_output=True, text=True, check=True).stdout
    changed = {line[3:].split(" -> ")[-1] for line in dirty.splitlines()}
    return {f: today if f in changed or f not in dates else dates[f] for f in files}, dates


def render(files, dates):
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    lines += [f"  <url><loc>{html.escape(url(f))}</loc><lastmod>{dates[f]}</lastmod></url>" for f in files]
    return "\n".join(lines + ["</urlset>", ""])


def check(root=ROOT):
    """Problems of sitemap.xml: missing or extra pages, a lastmod missing or older than the last commit."""
    files = pages(root)
    _, committed = git_dates(files, root)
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
        if u in listed and f in committed and listed[u] < committed[f]:
            found.append(f"sitemap.xml: {u} lastmod {listed[u]} is older than its last commit ({committed[f]})")
    return found


def main():
    if "--check" in sys.argv[1:]:
        found = check()
        for line in found:
            print(line)
        print(f"{len(found)} problem(s), run python3 dev/make-sitemap.py" if found else "sitemap OK")
        sys.exit(1 if found else 0)
    files = pages()
    dates, _ = git_dates(files)
    (ROOT / "sitemap.xml").write_text(render(files, dates), encoding="utf-8")
    print(f"sitemap.xml: {len(files)} pages")


if __name__ == "__main__":
    main()
