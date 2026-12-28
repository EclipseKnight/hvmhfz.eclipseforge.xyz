#!/usr/bin/env python3
"""Point every page's preview tags at its own card, and report pages whose description is a copy.

    dev/set-og.py
"""
import pathlib
import re
import sys
from importlib import import_module

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
make_og = import_module("make-og")

ROOT = pathlib.Path(__file__).resolve().parent.parent

PAGE_CARD = {
    "index.html": "index", "hunters.html": "hunters", "leaderboards.html": "leaderboards", "achievements.html": "achievements",
    "worlds.html": "worlds", "quests.html": "quests", "quest.html": "quest", "item.html": "item",
    "quest-editor.html": "quest-editor",
    "monsters.html": "monsters", "monster.html": "monster", "guilds.html": "guilds",
    "events.html": "events", "road-vote.html": "road-vote", "road.html": "road-vote",
    "road-history.html": "road-vote", "items.html": "items", "currencies.html": "currencies", "food.html": "food", "catalog.html": "items", "database.html": "database", "set-builder.html": "set-builder", "community-sets.html": "community-sets", "skills.html": "skills", "skill.html": "skill", "equipment.html": "equipment", "holidays.html": "holidays",
    "changelog.html": "changelog", "api.html": "api",
    "play.html": "play", "ps3.html": "ps3", "weapons.html": "weapons", "damage.html": "damage", "armor.html": "armor", "balance.html": "balance", "tournaments.html": "tournaments",
    "sky-corridor.html": "sky-corridor", "tower-weapons.html": "tower-weapons", "road-data.html": "road-data", "road-history.html": "road-history",
    "road.html": "road", "report.html": "report", "diagnostics-data.html": "diagnostics-data", "guide-roads.html": "guide-roads",
    "guide-game-options.html": "guide-game-options",
    "guide-mezeporta.html": "guide-mezeporta", "guide-mezeporta-rooms.html": "guide-mezeporta-rooms", "guide-mezeporta-house.html": "guide-mezeporta-house",
    "guide-mezeporta-guild-hall.html": "guide-mezeporta-guild-hall", "guide-mezeporta-caravan.html": "guide-mezeporta-caravan",
    "guide-frontier.html": "guide-frontier", "faq.html": "faq",
}
# Every Frontier guide chapter with a card of its own (dev/make-og.py); the moved chapters keep the guide's.
for _card in sorted((ROOT / "assets" / "og").glob("guide-frontier-*.png")):
    if (ROOT / (_card.stem + ".html")).exists() and _card.stem not in (
            "guide-frontier-activities", "guide-frontier-equipment", "guide-frontier-reference"):
        PAGE_CARD[_card.stem + ".html"] = _card.stem

BASE = "https://frontier.hunsterverse.net"
seen_desc = {}

for name, slug in PAGE_CARD.items():
    path = ROOT / name
    if not path.exists():
        continue
    text = path.read_text()
    image = BASE + make_og.card_address(slug)
    text = re.sub(r'(<meta property="og:image" content=")[^"]*(")', r"\g<1>" + image + r"\g<2>", text, count=1)
    text = re.sub(r'(<meta name="twitter:image" content=")[^"]*(")', r"\g<1>" + image + r"\g<2>", text, count=1)
    path.write_text(text)

    m = re.search(r'<meta property="og:description" content="([^"]*)"', text)
    if m:
        seen_desc.setdefault(m.group(1), []).append(name)

for desc, pages in seen_desc.items():
    if len(pages) > 1:
        print("same description on", ", ".join(pages), ":", desc[:70])

print("cards set for", len(PAGE_CARD), "pages")
