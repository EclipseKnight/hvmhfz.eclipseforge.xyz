#!/usr/bin/env python3
"""Build a 1200x630 preview image per page, so a Discord or X link shows that page, not one shared card.

    dev/make-og.py              every page card, every monster card and every weapon type card
    dev/make-og.py index play   only the page cards named (so the others are not rewritten)

A page card (assets/og/<slug>.png): the title and one line on the left, on the right the picture of PICTURES below, the
site's address and logo at the foot. Monster cards (assets/og/monster/<slug>.png) and weapon type cards
(assets/og/weapon/<type>.png) are the pictures of the share pages from dev/make-share-pages.py; thing() draws them in
the look of the cards the API draws for items, quests and the rest (its share/ShareCard.java: change both together).
Discord shows a card about 400 px wide, a third of its size: few words, nothing under 28 px. dev/set-og.py puts the
page cards in the pages. After new place pictures (assets/guide/places) run this again: PICTURES names the files.

Monster and weapon pictures come from the models site (dev/share-models.json): read from its checkout when HV_MODELS
names one, else over the network. Fonts: the DejaVu faces (Debian/Ubuntu package fonts-dejavu-extra, or /usr/share/fonts/TTF).
"""
import io
import json
import os
import pathlib
import sys
import urllib.request

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "og"
LOGO = ROOT / "assets" / "brand" / "hunsterverse-static.png"

W, H = 1200, 630
BG = (21, 14, 9)
FRAME = (201, 162, 39)
INK = (245, 235, 214)
SOFT = (188, 168, 132)
GOLD = (232, 200, 119)
INNER = (70, 55, 28)
MODELS = "https://eclipseknight.github.io/hv-models/"



def font_file(name):
    """The font from Arch's folder or Debian's, whichever this machine has."""
    for folder in ("/usr/share/fonts/TTF", "/usr/share/fonts/truetype/dejavu"):
        path = pathlib.Path(folder) / name
        if path.exists():
            return str(path)
    sys.exit(f"font {name} not found: install fonts-dejavu-extra")


SERIF_BOLD = font_file("DejaVuSerif-Bold.ttf")
SANS = font_file("DejaVuSans.ttf")
SANS_BOLD = font_file("DejaVuSans-Bold.ttf")

PAGES = {
    "index": ("Hunsterverse", "Monster Hunter Frontier ZZ private server in English"),
    # the plain card of pages without their own (dev/check-embeds.py GENERIC): account, rules, privacy, 404...
    "hunsterverse": ("Hunsterverse", "Monster Hunter Frontier ZZ private server in English"),
    "faq": ("Questions and answers", "Cost, systems, the client patch, backups, Japanese mode"),
    "monster-hunter-frontier-english": ("Frontier ZZ in English", "What is translated, and what is still Japanese"),
    "diva-defense-guide": ("Diva Defense", "How the event works on Hunsterverse"),
    "login-gifts": ("Login gifts", "A gift on every day you play, and one in every season"),
    "guild-missions": ("Guild missions", "15 goals for your guild, and what each bonus does"),
    "about": ("About Hunsterverse", "Who runs it, backups, privacy and rules"),
    "features": ("What you get", "Events, Sky Corridor, Road, transmog, gachas, patch and tools"),
    "hunters": ("Hunters", "Profiles, playtime, weapons and Road placings"),
    "leaderboards": ("Leaderboards", "Monster slays, Road clears and weapon usage"),
    "achievements": ("Achievement board", "Every badge, how to earn it and who holds it"),
    "worlds": ("Worlds", "Who is online, what they hunt, how many play"),
    "quests": ("Quest catalog", "Every quest on the server, searchable"),
    "quest": ("Quest", "Objective, area, monsters and rewards"),
    "item": ("Item", "Which monsters drop it and which quests need it"),
    "quest-editor": ("Quest editor", "Edit a copy of a quest and test it in game"),
    "monsters": ("Monster field guide", "Frontier monsters, hitzones and drops"),
    "guilds": ("Guilds", "Guild rosters, halls and applications"),
    "events": ("Events", "What is running on the server right now"),
    "road-vote": ("Hunting Road", "Vote for the next rotation"),
    "skills": ("Skills", "Every skill, what each level does and what gives it"),
    "skill": ("Skill", "Its levels, what they do and what gives it"),
    "monster": ("Monster", "Hitzones, HP, status and drops"),
    "equipment": ("Equipment", "One piece: stats, skills, materials and upgrades"),
    "community-sets": ("Community sets", "Armour sets other hunters shared"),
    "holidays": ("Holiday events", "Christmas, New Year and the rest: dates and quests"),
    "items": ("Items", "Every item and piece of equipment, and where it comes from"),
    "sources": ("Sources", "Shops, gacha, events, the Sky Corridor and crafting: every item each gives"),
    "source": ("Source", "Every item one shop, gacha, event or recipe table gives"),
    "currencies": ("Currencies", "Zenny, GCP, Frontier Points, coins and points: how to earn each here"),
    "food": ("Food and Bentos", "Every bento, its buff in each season and where to buy the ingredients"),
    "database": ("Database", "Monsters, quests, items and weapons in one search"),
    "set-builder": ("Set builder", "Plan an armour set and its skills"),
    "changelog": ("Changelog", "Every server and site update, dated"),
    "api": ("API", "Public endpoints and the private docs"),
    "guide-frontier": ("Frontier handbook", "Frontier ZZ from first hunt to Zenith, for this server"),
    "guide-frontier-basics": ("Getting started", "Ranks, styles, G Rank and Zenith"),
    "guide-frontier-equipment": ("Gear and skills", "Fourteen weapons, sigils, armour and Transcend"),
    "guide-frontier-activities": ("What there is to do", "Quests, festivals, Road, Caravan, Raviente"),
    "guide-frontier-reference": ("Reference", "House, items, monsters, gathering and tools"),
    "guide-game-options": ("Free camera and game options", "Flying camera, hidden HUD, remote talk and bounty window size"),
    "guide-mezeporta": ("Mezeporta map", "Where every counter, shop and person in town is"),
    "guide-mezeporta-rooms": ("Rooms in Mezeporta", "The Blacksmith, the Rasta Bar and the other rooms, with maps"),
    "guide-mezeporta-house": ("Your house", "My House, My Garden, My Tore and the doors beside them"),
    "guide-mezeporta-guild-hall": ("Guild Hall", "The three halls and the special one: who stands where"),
    "guide-mezeporta-caravan": ("The Caravan and MezFes", "The deck, the Guest House and the festival grounds"),
    "guide-roads": ("Roads in game", "Choosing a Road, and what the rest of the party sees"),
    "play": ("Start playing", "Install, make an account and log in: Windows, Linux, Steam Deck, Android"),
    "ps3": ("Play on PS3", "In testing, for consoles with CFW or HEN: the steps are on the Play page"),
    "diagnostics-data": ("Live diagnostics", "Every field the game sends, who sees it, and how to turn it off"),
    "weapons": ("Weapon database", "Every weapon: sharpness, motion values and upgrade trees"),
    "damage": ("Damage calculator", "Each move's damage on a monster part, with your set's skills"),
    "armor": ("Armour", "Every armour piece: defence by level, skills and upgrade trees"),
    "balance": ("Balance changes", "What the server changed in weapons and moves, and why"),
    "tournaments": ("Tournaments", "Speedrun Cup standings and the VS Bracket"),
    "sky-corridor": ("Sky Corridor", "Duremudira progress, Sky Corridor boards and guild missions"),
    "tower-weapons": ("Sky Corridor weapons", "Plan a Sky Corridor weapon's upgrades: stats, points and materials"),
    "road-data": ("Hunting Road data", "Every Road the server has run, floor by floor"),
    "road-history": ("Past Road winners", "The Roads players voted in, with their authors"),
    "road": ("Road builder", "Build a Hunting Road for the next rotation"),
    "report": ("Report a problem", "Bugs and feature requests for the server"),
    "guide-frontier-armour": ("Armour and skills", "Crafting, armour families, decorations and skills"),
    "guide-frontier-events": ("Regular events", "Festival, Diva Defense, the Caravan and Raviente"),
    "guide-frontier-g-rank-start": ("Starting G Rank", "Style Ranks and your first G Rank steps"),
    "guide-frontier-g-rank": ("G Rank", "Quests, weapons, sigils, armour and Pugi cuffs"),
    "guide-frontier-guild": ("Guild and Guild Hall", "Joining a guild and what its hall offers"),
    "guide-frontier-house": ("House and companions", "Farms, the Airou Plaza and AI companions"),
    "guide-frontier-hunsterverse": ("Hunsterverse vs official", "Courses, gacha and events compared"),
    "guide-frontier-hunter-rank": ("Hunter Rank and Style Rank", "From HR1 to HR7, and what changes at HR5"),
    "guide-frontier-hunters-road": ("Hunter's Road", "The branching huntathon: runs, rewards, skills"),
    "guide-frontier-item-box": ("Equipment and item boxes", "Gear, storage, loadouts and sorting"),
    "guide-frontier-items": ("Items and materials", "Where materials come from, and every combination"),
    "guide-frontier-menus": ("Menus and town NPCs", "In-game menus, chat, Guild Card and every NPC"),
    "guide-frontier-systems": ("Game systems", "Navi, Partner, Halk, Poogie, guild, Diva, Road, Sky Corridor"),
    "guide-frontier-monsters": ("Monsters", "The monster list, status effects and special rules"),
    "guide-frontier-progression": ("Progression", "From HR1 to the end game, step by step"),
    "guide-frontier-quests-food": ("Quests and food", "Finding quests, quest cards, food buffs and bentos"),
    "guide-frontier-tools": ("Tools and references", "Set builders, sigils, area maps and tables"),
    "guide-frontier-transcend": ("Transcend", "The timed buff you charge during quests"),
    "guide-frontier-weapons": ("Weapons and sigils", "The 14 weapon types, families and sigils"),
    "guide-frontier-zenith": ("Zenith", "GR300 and up here: Zenith monsters, armour and weapons"),
}

# The picture of each page card: "place <name>" (assets/guide/places/<name>.webp), "monster <slug>" (its model; "z" after
# it: the Zenith form's), "weapon <type> <id>", "icons <key> ..." (assets/icons/2x), "file <path>" or "logo". A page with
# none here stops the script. Look at a place picture large before naming it: no floating or missing parts, and none of
# the Caravan ones (27 Dec 2026: they are being drawn again).
PICTURES = {
    "index": "place square", "hunsterverse": "logo", "faq": "place guide-lady", "monster-hunter-frontier-english": "monster rathalos",
    "diva-defense-guide": "place diva-counter", "login-gifts": "place guide-lady", "guild-missions": "place hall-quest",
    "about": "place square-counters", "features": "monster duremudira-musou",
    "hunters": "place series-counter", "leaderboards": "place match-counter", "achievements": "place bounty-board",
    "worlds": "place depart-gate", "quests": "place general-counter", "quest": "place general-counter",
    "item": "place item-box", "quest-editor": "monster yian-kut-ku", "monsters": "monster rathian",
    "guilds": "place guild-counter", "events": "place festival-counter", "road-vote": "place road-counter",
    "items": "place item-box", "sources": "place general-store", "source": "place general-store",
    "skills": "icons item-43-10 item-43-4-g item-43-1 item-43-3", "skill": "icons item-43-10 item-43-4-g item-43-1 item-43-3",
    "monster": "monster rathalos", "equipment": "icons head-9 chest-8 arms-6 legs-7", "community-sets": "icons head-4 chest-5 waist-7 legs-6",
    "holidays": "place mezfes", "currencies": "place grocer", "food": "icons item-3-7-f item-3-1 item-32-7", "database": "monster akantor",
    "set-builder": "icons head-9 chest-8 arms-6 legs-7", "changelog": "place square-shops", "api": "logo",
    "guide-frontier": "monster tigrex", "guide-frontier-basics": "place guild-master",
    "guide-frontier-equipment": "place smithy-assistant", "guide-frontier-activities": "place mezfes",
    "guide-frontier-reference": "place general-store", "guide-game-options": "file assets/guide/patch/free-camera-clean.webp",
    "guide-mezeporta": "place square-counters", "guide-mezeporta-rooms": "place smithy-assistant",
    "guide-mezeporta-house": "place my-house-1", "guide-mezeporta-guild-hall": "place hall-3",
    "guide-mezeporta-caravan": "place mezfes", "guide-roads": "place road-counter", "play": "place depart-gate",
    "ps3": "file assets/guide/patch/free-camera-clean.webp", "diagnostics-data": "logo", "weapons": "weapon long-sword 3846",
    "damage": "weapon great-sword 4425", "armor": "icons head-9 chest-8 arms-6 waist-5", "balance": "weapon hammer 4615",
    "tournaments": "place match-counter", "sky-corridor": "monster duremudira-musou", "tower-weapons": "weapon tonfa 14367",
    "road-data": "place road-counter", "road-history": "place road-counter", "road": "place road-counter",
    "report": "place guide-lady", "guide-frontier-armour": "icons head-9 chest-8 arms-6 legs-7",
    "guide-frontier-events": "place festival-counter", "guide-frontier-g-rank-start": "place g-rank-counter",
    "guide-frontier-g-rank": "place g-rank-counter", "guide-frontier-guild": "place guild-counter",
    "guide-frontier-house": "place garden", "guide-frontier-hunsterverse": "place square",
    "guide-frontier-hunter-rank": "place guild-master", "guide-frontier-hunters-road": "place road-counter",
    "guide-frontier-item-box": "place item-box", "guide-frontier-items": "place general-store",
    "guide-frontier-menus": "place general-counter", "guide-frontier-systems": "place garden",
    "guide-frontier-monsters": "monster rathalos", "guide-frontier-progression": "place guild-master",
    "guide-frontier-quests-food": "place general-counter", "guide-frontier-tools": "file assets/guide/tools/jungle-map.webp",
    "guide-frontier-transcend": "monster zinogre", "guide-frontier-weapons": "weapon dual-swords 4913",
    "guide-frontier-zenith": "monster midogaron z",
}

ELEMENTS = ("fire", "water", "thunder", "ice", "dragon")
# One more when the models site's monster pictures are drawn again: then run this script, dev/set-og.py,
# dev/make-share-pages.py and dev/make-db-pages.py. Browsers, Discord and the API keep the old ones by address
# (js/models.js and js/hunter-card.js have the same number; dev/check-models.js compares them).
MONSTER_PICTURES = 2
SHARE_MODELS = json.loads((ROOT / "dev" / "share-models.json").read_text())


def card_address(slug):
    """The page or monster card's address on the site, with the version of the monster picture on it."""
    shows = slug.startswith("monster/") or PICTURES.get(slug, "").startswith("monster ")
    return f"/assets/og/{slug}.png" + (f"?v={MONSTER_PICTURES}" if shows else "")


def model_picture(path):
    """thumb/<path>.webp of the models site."""
    if os.environ.get("HV_MODELS"):
        return Image.open(pathlib.Path(os.environ["HV_MODELS"]) / "thumb" / f"{path}.webp").convert("RGBA")
    with urllib.request.urlopen(f"{MODELS}thumb/{path}.webp", timeout=60) as r:
        return Image.open(io.BytesIO(r.read())).convert("RGBA")


def weapon_picture(kind, wid):
    slot = "ranged" if kind in ("bow", "light-bowgun", "heavy-bowgun") else "melee"
    return model_picture(f"weapon/{SHARE_MODELS[slot][wid]}")


def fit(draw, text, font_path, size, max_width, smallest=28):
    """The largest size at or below `size` at which `text` fits `max_width`."""
    while size > smallest:
        font = ImageFont.truetype(font_path, size)
        if draw.textlength(text, font=font) <= max_width:
            return font
        size -= 2
    return ImageFont.truetype(font_path, smallest)


def wrap(draw, text, font, width, most):
    """The text in lines of `width`, or None when it needs more than `most`."""
    lines = [""]
    for word in text.split():
        longer = f"{lines[-1]} {word}".strip()
        if draw.textlength(longer, font=font) <= width:
            lines[-1] = longer
        elif draw.textlength(word, font=font) > width:
            return None
        else:
            lines.append(word)
    return lines if len(lines) <= most else None


def canvas():
    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)
    for y in range(H):  # a soft wash so the card is not a flat rectangle
        k = y / H
        draw.line([(0, y), (W, y)], fill=tuple(int(a + (b - a) * k) for a, b in zip((38, 27, 16), BG)))
    return img, draw


def foot(img, draw):
    draw.rectangle([12, 12, W - 13, H - 13], outline=FRAME, width=4)
    draw.text((56, H - 40), "frontier.hunsterverse.net", font=ImageFont.truetype(SANS, 28), fill=SOFT, anchor="ls")


def put_logo(img, height, right, bottom):
    logo = Image.open(LOGO).convert("RGBA")
    logo = logo.crop(logo.getbbox())
    logo = logo.resize((logo.width * height // logo.height, height), Image.LANCZOS)
    img.paste(logo, (right - logo.width, bottom - logo.height), logo)


def put(img, pic, box):
    """The picture as large as fits the box (left, top, right, bottom), centred; a 64 px icon at most 3.5 times its size."""
    w, h = box[2] - box[0], box[3] - box[1]
    scale = min(w / pic.width, h / pic.height, 3.5)
    pic = pic.resize((int(pic.width * scale), int(pic.height * scale)), Image.LANCZOS)
    img.paste(pic, (box[0] + (w - pic.width) // 2, box[1] + (h - pic.height) // 2), pic)


def save(img, path, colors, dither=Image.Dither.NONE):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=dither).save(path, optimize=True)
    return path


def build(slug, title, subtitle):
    """A page's card: the words on the left, its picture on the right half."""
    img, draw = canvas()
    what = PICTURES[slug].split()
    kind, args = what[0], what[1:]
    left, area = 590, (610, 40, W - 40, H - 110)
    if kind in ("place", "file"):
        path = ROOT / args[0] if kind == "file" else ROOT / "assets" / "guide" / "places" / f"{args[0]}.webp"
        photo = ImageOps.fit(Image.open(path).convert("RGB"), (W - left, H), Image.LANCZOS)
        fade = Image.linear_gradient("L").rotate(90).resize((160, H))   # dark at the words, clear at the picture
        mask = Image.new("L", photo.size, 255)
        mask.paste(fade, (0, 0))
        img.paste(photo, (left, 0), mask)
    elif kind == "monster":
        plain, zenith = SHARE_MODELS["monsters"][args[0]]
        put(img, model_picture(f"monster/{zenith if args[1:] else plain}"), area)
    elif kind == "weapon":
        put(img, weapon_picture(args[0], int(args[1])), area)
    elif kind == "icons":
        cells = [(620, 60), (890, 60), (620, 310), (890, 310)] if len(args) == 4 else [(755, 60), (620, 310), (890, 310)]
        for key, (x, y) in zip(args, cells):
            put(img, Image.open(ROOT / "assets" / "icons" / "2x" / f"{key}.png").convert("RGBA"), (x, y, x + 230, y + 230))
    else:
        put_logo(img, 330, W - 70, 480)
    foot(img, draw)
    if kind != "logo":
        put_logo(img, 62, 560, H - 24)

    width = 520
    for size in range(76, 40, -4):
        font = ImageFont.truetype(SERIF_BOLD, size)
        lines = wrap(draw, title, font, width, 1 if size > 64 else 3)
        if lines:
            break
    small = ImageFont.truetype(SANS, 36)
    under = wrap(draw, subtitle, small, width, 4) or wrap(draw, subtitle, ImageFont.truetype(SANS, 32), width, 5)
    y = 64 + max(0, 460 - len(lines) * size * 1.15 - 30 - len(under) * 48) / 2
    for line in lines:
        draw.text((56, y), line, font=font, fill=INK)
        y += size * 1.15
    y += 30
    for line in under:
        draw.text((56, y), line, font=small, fill=SOFT)
        y += 48
    return save(img, OUT / f"{slug}.png", 160, Image.Dither.FLOYDSTEINBERG)


def thing(path, kind, title, subtitle, picture, rows):
    """A monster's or weapon type's card, as the API's ShareCard.java draws the others."""
    img, draw = canvas()
    if picture:
        draw.rounded_rectangle([56, 56, 344, 344], 20, fill=(12, 8, 5), outline=INNER, width=3)
        put(img, picture, (64, 64, 336, 336))
    x = 384 if picture else 56
    width = W - 56 - x
    draw.text((x, 84), kind.upper(), font=ImageFont.truetype(SANS_BOLD, 32), fill=GOLD, anchor="ls")
    for size in range(76, 40, -4):
        font = ImageFont.truetype(SERIF_BOLD, size)
        lines = wrap(draw, title, font, width, 1 if size > 60 else 2)
        if lines:
            break
    y = 96
    for line in lines or [title]:
        y += int(size * 1.1)
        draw.text((x, y), line, font=font, fill=INK, anchor="ls")
    y += 60
    draw.text((x, y), subtitle, font=fit(draw, subtitle, SANS, 38, width), fill=SOFT, anchor="ls")
    y = max(y + 34, 366)
    draw.line([(56, y), (W - 56, y)], fill=INNER, width=2)
    label = ImageFont.truetype(SANS_BOLD, 30)
    left = 56 + max((draw.textlength(r[0].upper(), font=label) for r in rows), default=0) + 28
    for name, value in rows[:(H - 88 - y) // 56]:
        y += 56
        draw.text((56, y), name.upper(), font=label, fill=GOLD, anchor="ls")
        draw.text((left, y), value, font=fit(draw, value, SANS, 40, W - 56 - left), fill=INK, anchor="ls")
    foot(img, draw)
    put_logo(img, 62, W - 56, H - 24)
    return save(img, path, 128)


def weak_elements(detail):
    """The one or two elements that hit the monster hardest on average over its parts (normal hitzones),
    or [] when it has no hitzones or nothing stands out (all elements under 10)."""
    zones = detail.get("hitzones") or []
    if not zones:
        return []
    avg = {e: sum((z.get(e) or 0) for z in zones) / len(zones) for e in ELEMENTS}
    best = sorted(ELEMENTS, key=lambda e: -avg[e])
    if avg[best[0]] < 10:
        return []
    return [e.capitalize() for e in best[:2] if avg[e] >= max(10, avg[best[0]] * 0.75)]


GAME_COLS = ["cut", "impact", "shot", "fire", "water", "thunder", "dragon", "ice", "stun"]


def game_data(entry):
    """The game's own data for the entry's first monster id (data/monsters/game/<id>.json, dev/make-monster-data.py)."""
    for mid in entry.get("ids") or []:
        path = ROOT / "data" / "monsters" / "game" / f"{mid}.json"
        if path.exists():
            game = json.loads(path.read_text())
            if game.get("ranks"):
                return game
    return None


def game_zones(game):
    """The highest rank's normal hitzones as the community rows' dicts."""
    top = game["ranks"][-1]
    rows = top["hz"][0]["rows"] if top.get("hz") else []
    return top["label"], [dict(zip(["part"] + GAME_COLS, [r[0]] + r[2:])) for r in rows]


def monster_summary(entry):
    """(subtitle, more facts, its data) for a monster's card and share page: the game's own data when the monster has it
    (weak elements and best cut spot at its highest rank, base HP), else data/monsters/<slug>.json."""
    detail = json.loads((ROOT / "data" / "monsters" / f"{entry['slug']}.json").read_text())
    kind = entry.get("category") or detail.get("category") or "Monster"
    game = game_data(entry)
    extra = []
    if game:
        rank, zones = game_zones(game)
        weak = weak_elements({"hitzones": zones})
        extra.append(f"Base HP {game['baseHp']:,}")
        if zones:
            for col in ("cut", "impact", "shot"):
                top = max(zones, key=lambda z: z[col])
                if top[col] > 0:
                    extra.append(f"best {col} {top['part']} {top[col]}")
                    break
    else:
        weak = weak_elements(detail)
        hps = [lv.get("hp") for lv in detail.get("levels") or [] if lv.get("hp")]
        if hps:
            extra.append(f"HP {min(hps):,} to {max(hps):,}" if min(hps) != max(hps) else f"HP {hps[0]:,}")
    subtitle = kind + (" · weak to " + " and ".join(weak) if weak else "")
    forms = [v for v in entry.get("variants") or []]
    if forms:
        extra.append("forms: " + ", ".join(forms))
    return subtitle, extra, detail


def monster_picture(entry):
    """The monster's model picture (large), else its icon; None when neither exists."""
    keys = SHARE_MODELS["monsters"].get(entry["slug"]) or ["", ""]
    if keys[0] or keys[1]:
        return model_picture(f"monster/{keys[0] or keys[1]}")
    for name in (entry.get("render"), entry.get("icon")):
        path = ROOT / "assets" / "monsters" / "icons" / name if name else None
        if path and path.exists():
            return Image.open(path).convert("RGBA")
    return None


def monster_rows(extra):
    """monster_summary's facts as rows: "Base HP 12,000" -> HP, "best cut Head 40" -> Hit it at, "forms: GR" -> Forms."""
    rows = []
    for fact in extra:
        for start, label in (("Base HP ", "Base HP"), ("HP ", "HP"), ("best ", "Best spot"), ("forms: ", "Forms")):
            if fact.startswith(start):
                rows.append((label, fact[len(start):]))
                break
    return rows


def build_monsters():
    for entry in json.loads((ROOT / "data" / "monsters" / "index.json").read_text()):
        subtitle, extra, _ = monster_summary(entry)
        kind, _, weak = subtitle.partition(" · weak to ")
        rows = ([("Weak to", weak)] if weak else []) + monster_rows(extra)
        yield thing(OUT / "monster" / f"{entry['slug']}.png", "Monster", entry["name"], kind, monster_picture(entry), rows)


def build_weapon_types():
    for kind in json.loads((ROOT / "data" / "weapons" / "index.json").read_text()).get("types") or []:
        rows = [("Shows", "Attack, element, affinity and slots")] + ([("Moves", f"Motion values of {kind['moves']}")] if kind.get("moves") else [])
        slot = "ranged" if kind["kind"] != "melee" else "melee"
        data = json.loads((ROOT / "data" / "weapons" / f"{kind['slug']}.json").read_text())
        wid = next(w[0] for w in data["weapons"][40:] if SHARE_MODELS[slot][w[0]])
        yield thing(OUT / "weapon" / f"{kind['slug']}.png", "Weapons", kind["name"], f"{kind['weapons']:,} weapons",
                    weapon_picture(kind["slug"], wid), rows)


if __name__ == "__main__":
    wanted = sys.argv[1:]
    total = 0
    for slug, (title, subtitle) in PAGES.items():
        if not wanted or slug in wanted:
            total += build(slug, title, subtitle).stat().st_size
    if not wanted:
        for path in list(build_monsters()) + list(build_weapon_types()):
            total += path.stat().st_size
    print("wrote", f"{len(wanted)} page cards," if wanted else "every page, monster and weapon type card,", total // 1024, "KB")
