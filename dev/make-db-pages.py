#!/usr/bin/env python3
"""Write the static database pages that search engines can index: one page per monster, with the numbers
the interactive page (monster.html?m=<slug>) draws with JavaScript, in plain HTML; and one per item players can get,
quest a counter offers and skill tree (dev/db-pages-kinds.py: which records, and what each page shows).

    python3 dev/make-db-pages.py           rewrites db/ (run after the monster, item, source, use, quest, skill or
                                           Hunsterverse Z data, the site shell or the head of monster.html,
                                           item.html, quest.html or skill.html change; then dev/make-sitemap.py)
    python3 dev/make-db-pages.py --check   exit 1 if db/ is out of date, changes nothing

Why: monster.html builds everything with JavaScript under one title ("Monster · Hunsterverse"), and the share
pages (s/, dev/make-share-pages.py) only forward to it, so a search engine saw one page for 166 monsters.
db/monster/<slug>.html has its own title ("<Monster> hitzones, HP and drops · MHF-ZZ · Hunsterverse"), a
self-canonical link, the site's header, breadcrumbs and footer (dev/shell/, through dev/site-shell.py's own
functions), and the tables:
  - with the game's own data (data/monsters/game/<id>.json, as js/monster-game.js shows it): key stats, the
    hitzones of every rank and state with the stagger and break values, the status of the highest rank and
    the drops of every rank (items link /item.html?id=);
  - without it: the community tables (data/monsters/<slug>.json): hitzones, status, HP by level, stagger and
    drops.
The indexed text keeps the monster's current name and names its official one too (data/monster-names.json,
README "Monster names"): "Volganos (officially Lavasioth)" in the description, a line under the title.
A button opens the interactive page (every rank's status, attacks, stats, the map, the forms). sitemap.xml
lists these pages (dev/make-sitemap.py), and monster.html names its monster's page as canonical. The head's
asset lines (stylesheet, scripts and their ?v=) are copied from monster.html, so a bump there reaches them on
the next run. dev/check-embeds.py checks the preview tags, dev/check-links.py the links.
"""
import html
import json
import pathlib
import re
import sys
from importlib import import_module

sys.dont_write_bytecode = True  # no __pycache__ from importing make-og.py and site-shell.py
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
make_og = import_module("make-og")
site_shell = import_module("site-shell")
NAMES = json.loads((pathlib.Path(__file__).resolve().parent.parent / "data" / "monster-names.json").read_text(encoding="utf-8"))

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "db"
BASE = "https://frontier.hunsterverse.net"
KINDS = ("monster", "item", "quest", "skill")
kinds_mod = import_module("db-pages-kinds")
# The scripts a static page loads: the site's own (nav, background, consent, the loading bar). Not the interactive
# page's own script, which would draw the page again.
BASE_SCRIPTS = ("/js/loading.js", "/js/nav.js", "/js/background.js", "/js/consent.js")
# Styles of a part only the interactive page draws (the quest records board): not on the static pages.
SKIP_STYLES = ("/css/quest-records.css",)

COLS = ["cut", "impact", "shot", "fire", "water", "thunder", "dragon", "ice", "stun"]
HEAD = ["Cut", "Impact", "Shot", "Fire", "Water", "Thndr", "Dragon", "Ice", "Stun"]
ELEMENTS = ["Fire", "Water", "Thunder", "Dragon", "Ice"]
STATUS = [("poison", "Poison"), ("paralysis", "Paralysis"), ("sleep", "Sleep"), ("stun", "Stun (KO)"),
          ("tranq", "Tranquilizer"), ("blast", "Blast")]
FERIAS = ('<a href="https://xl3lackout.github.io/MHFZ-Ferias-English-Project/">MHF-Z Ferias English Project</a>, '
          "maintained by Deerby, Supream and the MHFZ community")

e = lambda s: html.escape(str(s), quote=True)


def num(v):
    return "-" if v is None else f"{v:,}" if isinstance(v, int) else f"{v:g}"


def table(headers, rows, cls="", first_is_head=False):
    """A data table as the interactive page draws it; cells are HTML already escaped."""
    out = [f'<div class="table-wrap"><table class="data-table{" " + cls if cls else ""}"><thead><tr>']
    out += [f"<th>{h}</th>" for h in headers]
    out.append("</tr></thead><tbody>")
    for row in rows:
        cells = [f'<th scope="row" class="mg-part">{row[0]}</th>' if first_is_head else f"<td>{row[0]}</td>"]
        cells += [c if c.startswith("<td") else f"<td>{c}</td>" for c in row[1:]]
        out.append("<tr>" + "".join(cells) + "</tr>")
    out.append("</tbody></table></div>")
    return "\n".join(out)


def heat(value, col):
    """The heat class of a hitzone value: js/monster-game.js heat() in 11 steps, hz-0 to hz-10 (css/styles.css,
    "Static monster pages"); physical columns run to 100, elements and stun to 50; hz-n below 0. Classes
    instead of the JS's inline colours keep the pages about a third smaller."""
    if value < 0:
        return "hz-n"
    return f"hz-{round(max(0.0, min(1.0, value / (100 if col < 3 else 50))) * 10)}"


def best_of(rows):
    """The best value of each column (0 when the column has one value everywhere), as bestOf() in the JS."""
    out = []
    for c in range(len(COLS)):
        vals = [r[c + 2] for r in rows]
        out.append(max(vals) if max(vals) > min(vals) else 0)
    return out


def weak_points(rows):
    """The best part for cut, impact and shot, and the best element (weakPoints() in the JS)."""
    out = []
    for c in range(3):
        top = max(rows, key=lambda r: r[c + 2])  # max() keeps the first of equals, as the JS sort does
        if top[c + 2] > 0:
            out.append((HEAD[c], top[0], top[c + 2]))
    best = None
    for c in range(3, 8):
        for r in rows:
            if best is None or r[c + 2] > best[2]:
                best = (ELEMENTS[c - 3], r[0], r[c + 2])
    if best and best[2] > 0:
        out.append(best)
    return out


def weak_elements(rows):
    """Elements by their average over the parts, best first, ties within 0.5 kept (weakElements() in the JS)."""
    if not rows:
        return []
    avg = sorted(((n, sum(r[i + 5] for r in rows) / len(rows)) for i, n in enumerate(ELEMENTS)),
                 key=lambda a: -a[1])
    if avg[0][1] <= 0:
        return []
    return [n for n, v in avg if v >= avg[0][1] - 0.5 and v > 0]


def hitzone_table(rows):
    best = best_of(rows)
    body = []
    for r in rows:
        name = e(r[0]) + ("*" if r[1] == 2 else "")
        cells = [name]
        for c in range(len(COLS)):
            v = r[c + 2]
            best_cls = " mg-best" if v > 0 and v == best[c] else ""
            cells.append(f'<td class="mg-hz {heat(v, c)}{best_cls}">{v}</td>')
        body.append(cells)
    return table(["Part"] + HEAD, body, "hitzone-table mg-heat sticky-first", first_is_head=True)


def game_sections(game, name):
    ranks = game["ranks"]
    top = ranks[-1]
    parts = []
    state = top["hz"][0] if top.get("hz") else None
    keys = [("Base HP", num(game["baseHp"]))]
    hps = [lv[0] for lv in game.get("levels") or [] if lv[0] > 0]
    if hps:
        keys.append(("HP range", f"{min(hps):,} to {max(hps):,}"))
    if state and state["rows"]:
        weak = weak_elements(state["rows"])
        if weak:
            keys.append(("Weak to", ", ".join(weak) + f" ({top['label']})"))
        keys += [(f"Best {w[0].lower()}", f"{w[1]} ({w[2]})") for w in weak_points(state["rows"])]
    parts.append('<section class="panel" id="key-stats">\n<h2 class="panel-head">Key stats</h2>\n<dl class="mg-keystats">'
                 + "".join(f"<dt>{e(k)}</dt><dd>{e(v)}</dd>" for k, v in keys) + "</dl>\n"
                 + f'<p class="panel-note">From the game\'s data ({e(top["label"])}, normal state). '
                   "A quest's level picks the HP: the base times its multiplier.</p>\n</section>")

    hz = ['<section class="panel" id="hitzones">\n<div class="panel-head"><h2>Hitzones</h2>'
          '<span class="panel-note mg-source">from the game\'s data</span></div>']
    for rank in ranks:
        hz.append(f'<h3 class="subhead">{e(rank["label"])}</h3>')
        if not rank.get("hz"):
            hz.append('<p class="empty-state">No hitzones in the game\'s data for this rank.</p>')
        for st in rank.get("hz") or []:
            if len(rank["hz"]) > 1 or st["label"] != "Normal":
                hz.append(f'<h4>{e(st["label"])}</h4>')
            if not st["rows"]:
                hz.append('<p class="empty-state">No hitzones in this state.</p>')
                continue
            wp = weak_points(st["rows"])
            if wp:
                hz.append('<p class="mg-weak"><strong>Weak points:</strong> '
                          + " · ".join(f"{w[0]} {e(w[1])} ({w[2]})" for w in wp) + "</p>")
            hz.append(hitzone_table(st["rows"]))
        if rank.get("breaks"):
            hz.append(f'<details class="monster-details"><summary>Stagger and break values ({e(rank["label"])})</summary>')
            hz.append(table(["Part", "Value"], [[e(b[0]), num(b[1])] for b in rank["breaks"]], "mg-breaks"))
            hz.append("</details>")
    hz.append('<p class="mg-note">Higher is weaker: the share of damage that gets through. The best part of each '
              'column is outlined. A name with * is matched from the community table by its values.</p>\n</section>')
    parts.append("\n".join(hz))

    status = top.get("status") or {}
    rows = []
    for key, label in STATUS:
        if key not in status:
            continue
        v = status[key]
        if not v:
            rows.append([label, "Immune", "", "", "", "", ""])
            continue
        extra = (f"{v['damage']} every {v['damageEvery']:g}s" if key == "poison" else
                 f"{v['damage']} damage" if key == "blast" else "-")
        rows.append([label, num(v["threshold"]),
                     f"+{num(v['increase'])} (×{v['cap']})" if v.get("increase") else "none",
                     num(v["threshold"] + v.get("cap", 0) * v.get("increase", 0)),
                     f"{v['duration']:g}s" if "duration" in v else "-",
                     f"{v['recovery']} every {v['recoveryEvery']:g}s" if "recovery" in v else "-", extra])
    if rows:
        parts.append(f'<section class="panel" id="status">\n<h2 class="panel-head">Status ({e(top["label"])})</h2>\n'
                     + table(["Status", "Threshold", "Increase", "Most", "Duration", "Recovery", "Damage"],
                             [[e(c) for c in r] for r in rows], "mg-status")
                     + '\n<p class="mg-note">Build-up needed the first time; each time it wears off the threshold grows '
                       "by the increase, up to the number of times shown. The other ranks are on the interactive page.</p>\n</section>")

    parts.append(drops_section([(d["rank"], [(s["method"] + (f" ({s['count']})" if s.get("count") else ""),
                                              [(it[0], it[1], it[3] or 1, it[2]) for it in s["items"]])
                                             for s in d["sections"]])
                                for d in game.get("drops") or []]))
    parts.append(f'<p class="panel-note monster-credit">Numbers from the game\'s own data. Community tables from the '
                 f"{FERIAS}.</p>")
    return parts


def drops_section(ranks):
    """ranks: [(rank label, [(method, [(item id or None, name, qty, pct)])])]."""
    out = ['<section class="panel" id="drops">\n<h2 class="panel-head">Drops</h2>']
    if not any(sections for _, sections in ranks):
        out.append('<p class="empty-state">No drop tables for this monster.</p>')
    for rank, sections in ranks:
        if not sections:
            continue
        out.append(f'<h3 class="subhead">{e(rank)}</h3>')
        for method, items in sections:
            out.append(f"<h4>{e(method)}</h4>")
            out.append(table(["Item", "Qty", "Chance"], [[
                (f'<a href="/item.html?id={iid}">{e(nm)}</a>' if iid else e(nm)), f"x{qty}", f"{pct:g}%"]
                for iid, nm, qty, pct in items], "drop-table"))
    out.append('<p class="mg-note">Chance per carve, drop or reward roll. The count after a carve list is how many '
               "carves the body gives.</p>\n</section>")
    return "\n".join(out)


def community_sections(detail):
    parts = []
    levels = [lv for lv in detail.get("levels") or [] if lv.get("hp")]
    keys = []
    if levels:
        hps = [lv["hp"] for lv in levels]
        keys.append(("HP", f"{min(hps):,} to {max(hps):,}" if min(hps) != max(hps) else f"{hps[0]:,}"))
    weak = make_og.weak_elements(detail)
    if weak:
        keys.append(("Weak to", ", ".join(weak)))
    if detail.get("notes"):
        keys += [(n.split(":", 1)[0].strip().capitalize(), n.split(":", 1)[1].strip())
                 for n in detail["notes"] if ":" in n]
    if keys:
        parts.append('<section class="panel" id="key-stats">\n<h2 class="panel-head">Key stats</h2>\n<dl class="mg-keystats">'
                     + "".join(f"<dt>{e(k)}</dt><dd>{e(v)}</dd>" for k, v in keys) + "</dl>\n</section>")
    for key, title in (("hitzones", "Hitzones"), ("hitzonesEnraged", "Hitzones, enraged")):
        zones = detail.get(key) or []
        if zones:
            rows = [[z.get("part", "")] + [0 if z.get(c) is None else z.get(c) for c in COLS] for z in zones]
            parts.append(f'<section class="panel" id="{key.lower()}">\n<h2 class="panel-head">{title}</h2>\n'
                         + hitzone_table([[r[0], 1] + r[1:] for r in rows])
                         + '\n<p class="mg-note">Higher is weaker: the share of damage that gets through.</p>\n</section>')
    status = detail.get("status") or {}
    if status:
        parts.append('<section class="panel" id="status">\n<h2 class="panel-head">Status</h2>\n'
                     + table(["Status", "Value", "Tolerance", "Recovery", "Duration"],
                             [[e(k), e(v.get("value") or "-"), e(v.get("tolerance") or "-"), e(v.get("recovery") or "-"),
                               e(v.get("duration") or "-")] for k, v in status.items()], "mg-status")
                     + "\n</section>")
    if levels:
        parts.append('<section class="panel" id="levels">\n<details class="monster-details"><summary>HP by level ('
                     f"{len(levels)})</summary>\n"
                     + table(["Level", "HP", "Attack", "Defence", "Stagger"],
                             [[e(lv.get("label") or lv.get("no")), num(lv["hp"]), num(lv.get("attack")),
                               num(lv.get("defense")), num(lv.get("stagger"))] for lv in levels], "levels-table")
                     + "\n</details>\n</section>")
    stagger = detail.get("stagger") or []
    if stagger:
        parts.append('<section class="panel" id="stagger">\n<h2 class="panel-head">Stagger limits</h2>\n'
                     + table(["Part", "Tolerance", "Notes"],
                             [[e(s.get("part")), num(s.get("tolerance")), e(s.get("info") or "")] for s in stagger])
                     + "\n</section>")
    drops = detail.get("drops") or {}
    ranks = []
    for rank in drops.get("ranks") or []:
        sections = []
        for sec in drops.get("sections") or []:
            items = [it for d in sec.get("drops") or [] if d.get("rank") == rank for it in d.get("items") or []]
            if items:
                sections.append((sec["method"], [(int(it["hex"], 16) if it.get("hex") else None, it["item"],
                                                  it.get("qty") or 1, it.get("pct") or 0) for it in items]))
        ranks.append((rank, sections))
    if ranks:
        parts.append(drops_section(ranks))
    forms = [v.get("label") or v.get("name") for v in detail.get("variantStats") or []]
    if forms:
        parts.append(f'<p class="panel-note">Forms on the interactive page: {e(", ".join(f for f in forms if f))}.</p>')
    if detail.get("ferias") is not False:
        parts.append(f'<p class="panel-note monster-credit">Monster data from the {FERIAS}.</p>')
    return parts


def head_assets(page="monster.html", scripts=None):
    """The icon, stylesheet and script lines of an interactive page's head, with their ?v= (scripts: only these)."""
    text = (ROOT / page).read_text(encoding="utf-8")
    head = text[:text.index("</head>")]
    lines = [line.strip() for line in head.splitlines()
             if re.match(r'\s*<(link rel="(icon|apple-touch-icon|stylesheet)"|script src=)', line)]
    lines = [ln for ln in lines if not any(f'href="{css}?' in ln for css in SKIP_STYLES)]
    if scripts is not None:
        lines = [ln for ln in lines if not ln.startswith("<script") or
                 re.match(r'<script src="([^"?]+)', ln).group(1) in scripts]
    return lines


def monster_page(entry, shell, assets):
    slug, name = entry["slug"], entry["name"]
    detail = json.loads((ROOT / "data" / "monsters" / f"{slug}.json").read_text())
    game = make_og.game_data(entry)
    subtitle, facts, _ = make_og.monster_summary(entry)
    extra = " · ".join(facts)
    rel = f"db/monster/{slug}.html"
    url = f"{BASE}/{rel}"
    title = f"{name} hitzones, HP and drops · MHF-ZZ"
    # the indexed text keeps the current name; the official one (js/names.js, data/monster-names.json) is named too,
    # so a search for either finds the page
    official = official_name(name)
    also = f" (officially {official})" if official else ""
    desc = clip(f"{name}{also} in Monster Hunter Frontier ZZ: {subtitle[0].lower() + subtitle[1:]}"
                           + (f". {extra}" if extra else "") + ". "
                           + ("Hitzones of every rank, status, drops and HP from the game's data."
                              if game else "Hitzones, status, HP by level, stagger limits and drops."))
    image = make_og.card_address(f"monster/{slug}")
    interactive = f"/monster.html?m={slug}"
    quests_href = detail.get("questsHref") or f"/quests.html?monster={name}"
    quests_label = detail.get("questsLabel") or f"Quests with {name}"
    pages_entry = {"page": rel, "group": "Database", "label": name, "current": "/monsters.html",
                   "trail": [["Monsters", "/monsters.html"]]}
    header = site_shell.indent(site_shell.header_for(shell["nav"], pages_entry))
    crumbs = site_shell.crumbs_for(pages_entry, shell["hubs"])
    footer = site_shell.indent(shell["footer"])
    icon = (f'<div class="monster-hero-art"><img src="/assets/monsters/icons/{e(detail["icon"])}" alt="{e(name)}" '
            'width="140" height="140" /></div>' if detail.get("icon") else
            f'<div class="monster-hero-art"><span class="monster-initial large">{e(name[:1].upper())}</span></div>')
    about = f'<p class="panel-note monster-about">{e(detail["about"])}</p>' if detail.get("about") else ""
    lead = (f"{e(subtitle)}." + (f" {e(extra)}." if extra else ""))
    body = game_sections(game, name) if game else community_sections(detail)
    sections = "\n".join(body)
    asset_lines = "\n".join("    " + a for a in assets)
    return f"""<!DOCTYPE html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <!-- dev/make-db-pages.py writes this page: edit the generator, then run python3 dev/make-db-pages.py -->
    <title>{e(title)} · Hunsterverse</title>
    <meta name="description" content="{e(desc)}" />
    <link rel="canonical" href="{e(url)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Hunsterverse" />
    <meta property="og:title" content="{e(title)}" />
    <meta property="og:description" content="{e(desc)}" />
    <meta property="og:url" content="{e(url)}" />
    <meta property="og:image" content="{e(BASE + image)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#150e09" />
{asset_lines}
  </head>

  <body class="public-page monster-page monster-static">
{header}
    <main id="content" class="wrap page wide monster-page">
      {crumbs}
      <a class="back-link" href="/monsters.html">All monsters</a>
      <header class="monster-hero">
        {icon}
        <div class="monster-hero-info">
          <p class="kicker">{e(entry.get("category") or detail.get("category") or "Monster")}</p>
          <h1 class="monster-title">{e(name)} <span class="monster-title-sub">hitzones, HP and drops</span></h1>
          {f'<p class="monster-othername">{e(name)}, officially {e(official)}</p>' if official else ""}
          <p class="page-sub">{lead}</p>
          {about}
          <div class="monster-hero-actions">
            <a class="btn btn-primary" href="{e(interactive)}">Open the interactive page</a>
            <a class="ghost-btn small" href="{e(quests_href)}">{e(quests_label)}</a>
          </div>
        </div>
      </header>
{sections}
      <p class="panel-note">The <a href="{e(interactive)}">interactive page</a> also has every rank's status, the attacks, the stats by quest level and the map.</p>
    </main>

{footer}
    {site_shell.SEARCH}
    {site_shell.STICKY}
  </body>
</html>
"""


def official_name(name):
    """The monster's official name (data/monster-names.json, dev/make-monster-names.py) when it differs, else None:
    its own entry, or the whole-word swap of the names in it (Musou Bogabadorumu -> Musou Boggerbadorme)."""
    table = {}
    for entry in NAMES["names"]:
        for current in entry["current"] + entry["site"]:
            table[current] = entry["official"]
    if name in table:
        return table[name]
    words = "|".join(re.escape(w) for w in sorted(table, key=len, reverse=True))
    swapped = re.sub(r"(?<![A-Za-z])(" + words + r")(?![A-Za-z])", lambda m: table[m.group(1)], name)
    return swapped if swapped != name else None


def clip(text, limit=200):
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    return text[:limit - 1].rsplit(" ", 1)[0].rstrip(",;:·.") + "…"


def static_page(kind, key, made, shell, assets):
    """One item, quest or skill page: made = (title, description, hero html, [section html]) from db-pages-kinds.py."""
    title, desc, hero, sections = made
    list_page, list_label, image = LISTS[kind]
    rel = f"db/{kind}/{key}.html"
    url = f"{BASE}/{rel}"
    name = re.sub(r" – .*", "", title)
    pages_entry = {"page": rel, "group": "Database", "label": name, "current": list_page, "trail": [[list_label, list_page]]}
    # the shell without its indentation: about 2 KB less on each of some 7,400 pages, rendered the same
    flat = lambda html_: re.sub(r"\n[ \t]+", "\n", html_)
    header = flat(site_shell.header_for(shell["nav"], pages_entry))
    crumbs = site_shell.crumbs_for(pages_entry, shell["hubs"])
    footer = flat(shell["footer"])
    asset_lines = "\n".join("    " + a for a in assets)
    body = "\n".join(sections)
    return f"""<!DOCTYPE html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <!-- dev/make-db-pages.py writes this page: edit the generator (dev/db-pages-kinds.py), then run python3 dev/make-db-pages.py -->
    <title>{e(title)} · Hunsterverse</title>
    <meta name="description" content="{e(desc)}" />
    <link rel="canonical" href="{e(url)}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Hunsterverse" />
    <meta property="og:title" content="{e(title)}" />
    <meta property="og:description" content="{e(desc)}" />
    <meta property="og:url" content="{e(url)}" />
    <meta property="og:image" content="{e(BASE + image)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#150e09" />
{asset_lines}
  </head>

  <body class="public-page db-static db-{kind}">
{header}
    <main id="content" class="wrap page wide">
      {crumbs}
      {hero}
{body}
    </main>

{footer}
    {site_shell.SEARCH}
    {site_shell.STICKY}
  </body>
</html>
"""


# kind -> (its list page, the crumb's label, the preview card)
LISTS = {"item": ("/items.html", "Items", "/assets/og/item.png"),
         "quest": ("/quests.html", "Quests", "/assets/og/quest.png"),
         "skill": ("/skills.html", "Skills", "/assets/og/item.png")}


def build():
    shell = site_shell.load(ROOT)
    assets = head_assets()
    index = json.loads((ROOT / "data" / "monsters" / "index.json").read_text())
    files = {f"monster/{m['slug']}.html": monster_page(m, shell, assets) for m in index}
    kinds = kinds_mod.Kinds(ROOT, e, table, clip)
    for kind, keys, page in (("item", kinds.item_pages, "item.html"), ("quest", kinds.quest_pages, "quest.html"),
                             ("skill", kinds.skill_pages, "skill.html")):
        kind_assets = head_assets(page, BASE_SCRIPTS)
        for key in keys:
            files[f"{kind}/{key}.html"] = static_page(kind, key, getattr(kinds, kind)(key), shell, kind_assets)
    return files


def main():
    check = "--check" in sys.argv[1:]
    files = build()
    stale = [p for kind in KINDS for p in sorted((OUT / kind).glob("*.html"))
             if str(p.relative_to(OUT)) not in files]
    changed = [rel for rel, body in files.items()
               if not (OUT / rel).exists() or (OUT / rel).read_text(encoding="utf-8") != body]
    if check:
        for rel in changed:
            print("out of date: db/" + rel)
        for p in stale:
            print("no longer made: " + str(p.relative_to(ROOT)))
        sys.exit(1 if changed or stale else 0)
    for rel in changed:
        (OUT / rel).parent.mkdir(parents=True, exist_ok=True)
        (OUT / rel).write_text(files[rel], encoding="utf-8")
    for p in stale:
        p.unlink()
    counts = ", ".join(f"{sum(1 for rel in files if rel.startswith(kind + '/'))} {kind}s" for kind in KINDS)
    print(f"database pages: {counts}; {len(changed)} written, {len(stale)} removed")


if __name__ == "__main__":
    main()
