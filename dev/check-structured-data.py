#!/usr/bin/env python3
"""Check the structured data (JSON-LD) search engines read, and write the FAQ's from its visible text.

    python3 dev/check-structured-data.py           the checks below (dev/check-site.py runs them too)
    python3 dev/check-structured-data.py --write   rewrites faq.html's FAQPage block from its questions
    python3 dev/check-structured-data.py --self-test

Checks:
  - every <script type="application/ld+json"> on every page (site root and db/) is valid JSON;
  - index.html describes a WebSite, an Organization and a VideoGame whose gamePlatform is exactly Windows and
    Linux (the platforms we test; the Steam Deck and Android stay out until a player has finished a real run);
  - faq.html has a FAQPage whose questions and answers are word for word the visible ones (each
    <section class="faq-item">: its <h2> and the text after it). Google asks that FAQ markup match the page,
    so the block is written from the page (--write), never by hand.
Exit code 0 = all good, 1 = problems, listed.
"""
import html
import json
import pathlib
import re
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
LD = re.compile(r'(<script type="application/ld\+json">\n)(.*?)(\n</script>)', re.S)
PLATFORMS = ["Windows", "Linux"]


def text_of(fragment):
    """Plain text of an HTML fragment, spaces collapsed."""
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", fragment)).split())


def faq_items(page):
    """[(question, answer)] from the visible FAQ."""
    items = []
    for body in re.findall(r'<section class="faq-item"[^>]*>(.*?)</section>', page, re.S):
        q = re.search(r"<h2[^>]*>(.*?)</h2>", body, re.S)
        if q:
            items.append((text_of(q.group(1)), text_of(body[q.end():])))
    return items


def faq_ld(page):
    return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}}
                       for q, a in faq_items(page)],
    }


def write_faq(path):
    page = path.read_text(encoding="utf-8")
    blocks = LD.findall(page)
    if len(blocks) != 1:
        sys.exit(f"{path.name}: {len(blocks)} JSON-LD blocks, expected 1")
    body = json.dumps(faq_ld(page), ensure_ascii=False, indent=2)
    path.write_text(LD.sub(lambda m: m.group(1) + body + m.group(3), page, count=1), encoding="utf-8")


def types_of(data):
    nodes = data.get("@graph", [data]) if isinstance(data, dict) else data
    return {n.get("@type"): n for n in nodes if isinstance(n, dict)}


def check(root=ROOT):
    found = []
    blocks = {}
    for path in sorted(root.glob("*.html")) + sorted(root.glob("db/*/*.html")):
        rel = str(path.relative_to(root))
        for raw in re.findall(r'<script type="application/ld\+json">(.*?)</script>', path.read_text(encoding="utf-8"), re.S):
            try:
                blocks.setdefault(rel, []).append(json.loads(raw))
            except json.JSONDecodeError as error:
                found.append(f"{rel}: JSON-LD is not valid JSON ({error})")
    home = {t: n for b in blocks.get("index.html", []) for t, n in types_of(b).items()}
    for kind in ("WebSite", "Organization", "VideoGame"):
        if kind not in home:
            found.append(f"index.html: no {kind} in its JSON-LD")
    if "VideoGame" in home and home["VideoGame"].get("gamePlatform") != PLATFORMS:
        found.append(f"index.html: VideoGame gamePlatform is {home['VideoGame'].get('gamePlatform')}, not {PLATFORMS}")
    faq = root / "faq.html"
    if faq.is_file():
        page = faq.read_text(encoding="utf-8")
        have = [b for b in blocks.get("faq.html", []) if isinstance(b, dict) and b.get("@type") == "FAQPage"]
        if not faq_items(page):
            found.append('faq.html: no <section class="faq-item"> with an <h2> question')
        elif len(have) != 1:
            found.append(f"faq.html: {len(have)} FAQPage blocks, not 1")
        elif have[0] != faq_ld(page):
            found.append("faq.html: the FAQPage JSON-LD differs from the visible questions: "
                         "run python3 dev/check-structured-data.py --write")
    return found


def self_test():
    page = ('<head><script type="application/ld+json">\n{}\n</script></head><main>'
            '<section class="faq-item" id="a"><h2>Is it <em>free</em>?</h2><p>Yes, <a href="/x">no</a> payments.</p></section>'
            '</main>')
    home = ('<script type="application/ld+json">{"@graph":[{"@type":"WebSite"},{"@type":"Organization"},'
            '{"@type":"VideoGame","gamePlatform":%s}]}</script>')
    failures = []
    with tempfile.TemporaryDirectory() as tmp:
        root = pathlib.Path(tmp)
        (root / "index.html").write_text(home % '["Windows", "Linux"]')
        (root / "faq.html").write_text(page)
        if not any(p.startswith("faq.html:") for p in check(root)):
            failures.append("an empty FAQ block is reported")
        write_faq(root / "faq.html")
        if check(root):
            failures.append(f"after --write all is good, got {check(root)}")
        if faq_items((root / "faq.html").read_text()) != [("Is it free?", "Yes, no payments.")]:
            failures.append("question and answer read as plain text")
        (root / "index.html").write_text(home % '["Windows", "Linux", "Steam Deck"]')
        if not any("gamePlatform" in p for p in check(root)):
            failures.append("an untested platform is reported")
        (root / "index.html").write_text(home.replace('"WebSite"', '"Thing"') % '["Windows", "Linux"]')
        if not any("no WebSite" in p for p in check(root)):
            failures.append("a missing WebSite is reported")
    for f in failures:
        print("FAIL " + f)
    print("structured data checker OK" if not failures else f"{len(failures)} failure(s)")
    return 1 if failures else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv[1:]:
        sys.exit(self_test())
    if "--write" in sys.argv[1:]:
        write_faq(ROOT / "faq.html")
    problems = check()
    for line in problems:
        print(line)
    print(f"{len(problems)} problem(s)" if problems else "structured data OK")
    sys.exit(1 if problems else 0)
