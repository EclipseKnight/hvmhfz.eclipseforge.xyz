#!/usr/bin/env python3
"""Checks the Rules page (rules.html, launch plan section 2 item 5: published rules and a reporting path).

- the page has its "Last updated" date as a <time datetime> that matches the visible date;
- every Contents entry points at an <h2 id> and every <h2> is in the Contents;
- the sections players are sent to exist: #fair (cheating), #chat (game chat on Discord), #report, #appeals;
- the reporting paths are named: a private ticket, the private exploit report, Report a problem, a Moderator;
- the game chat relay is said plainly (!d and !w included), and the mod menu is named as allowed;
- the page is linked from the footer's About column and from the Play page, and is in the sitemap.

    python3 dev/check-rules.py
"""
import datetime
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def main():
    page = (ROOT / "rules.html").read_text(encoding="utf-8")
    bad = []

    m = re.search(r'Last updated <time datetime="(\d{4}-\d{2}-\d{2})">([^<]+)</time>', page)
    if not m:
        bad.append('rules.html: no "Last updated <time datetime=...>" line')
    elif datetime.date.fromisoformat(m.group(1)).strftime("%-d %b %Y") != m.group(2):
        bad.append("rules.html: datetime %s does not match the shown date %r" % (m.group(1), m.group(2)))

    toc = re.search(r'<div class="toc" data-page-nav>(.*?)</div>', page, re.S)
    toc_ids = re.findall(r'href="#([\w-]+)"', toc.group(1)) if toc else []
    h2_ids = re.findall(r'<h2 id="([\w-]+)"', page)
    if toc_ids != h2_ids:
        bad.append("rules.html: Contents %s differ from the <h2> ids %s" % (toc_ids, h2_ids))
    for need in ("decent", "fair", "chat", "account", "breaks", "report", "appeals"):
        if need not in h2_ids:
            bad.append("rules.html: section #%s is missing" % need)

    text = re.sub(r"<!--.*?-->", "", page, flags=re.S)  # what players see, not the notes for staff
    for what, pattern in [
        ("the private ticket", r"Open a private ticket"),
        ("the private exploit report", r"Report an exploit privately"),
        ("Report a problem", r'<a href="/report.html">Report a problem</a>'),
        ("a Moderator", r"Moderator"),
        ("#help-desk", r"#help-desk"),
        ("game chat shown on Discord", r"Game chat is shown on Discord"),
        ("!d", r"<code>!d</code>"),
        ("!w", r"<code>!w</code>"),
        ("the mod menu as allowed", r"mod menu \(Ctrl\+F10\)"),
        ("staff never ask for passwords", r"Staff will never ask for it"),
    ]:
        if not re.search(pattern, text):
            bad.append("rules.html: does not mention %s" % what)

    footer = (ROOT / "dev" / "shell" / "footer.html").read_text(encoding="utf-8")
    about = re.search(r'ic-about.*?</div>', footer, re.S)
    if not about or 'href="/rules.html"' not in about.group(0):
        bad.append("dev/shell/footer.html: the About column has no link to /rules.html")
    if 'href="/rules.html"' not in (ROOT / "play.html").read_text(encoding="utf-8"):
        bad.append("play.html: no link to /rules.html")
    if "https://frontier.hunsterverse.net/rules.html" not in (ROOT / "sitemap.xml").read_text(encoding="utf-8"):
        bad.append("sitemap.xml: rules.html is missing (run python3 dev/make-sitemap.py)")

    for line in bad:
        print(line)
    print("rules page OK" if not bad else "%d problem(s)" % len(bad))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
