#!/usr/bin/env python3
"""Write js/event-rewards.js: the reward lists behind the Events page's cards (js/events.js) and the check that every
reward has a page.

    python3 dev/make-event-rewards.py            rewrites js/event-rewards.js
    python3 dev/make-event-rewards.py --check    exit 1 if it is out of date, or a reward has no item page
    python3 dev/make-event-rewards.py --pallone /root/mhfz/Erupe     reads Pallone Fest's prizes from the server's SQL
                                                 again (branch wp-server) into dev/event-rewards-pallone.json, then writes

What is rewarded, and how many, comes from the server's own reward data as the site has it (data/sources/<id>.json, from
dev/make-source-data.py). The LISTS below only say the order (most wanted first) and what a reward is good for. No item
id is typed here: a name is looked up in the rows of its own list, so a name that several items have ("None" and the 16
other doubles) gets the item the server really gives. An item of a list that is not named below is added at the end; a
name that is not in the list, or an item without a page in data/items/index.json, is an error.

A "use" line must come from our data: the item's own page (data/uses), the source pages or the docs named in the comment
next to it. No proof, no line. ITEM(name) rows take their amounts from the rows; PLAIN rows are rewards that are no item
(points, songs, groups), each with its reason and the page that explains it.
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "js", "event-rewards.js")
PALLONE = os.path.join(ROOT, "dev", "event-rewards-pallone.json")


def load(*path):
    with open(os.path.join(ROOT, *path), encoding="utf-8") as f:
        return json.load(f)


ITEMS = {row[0]: row[1] for row in load("data", "items", "index.json")["items"]}


def ITEM(name, use="", how=None):
    return {"name": name, "use": use, "how": how}


def PLAIN(name, href, reason, how, use=""):
    return {"name": name, "href": href, "reason": reason, "how": how, "use": use}


def LIST(title, source, rows, amounts, note=""):
    return {"title": title, "source": source, "rows": rows, "amounts": amounts, "note": note}


# ---- how many and when, in words ----

def num(text):
    return int(re.sub(r"[^0-9]", "", text))


def words(parts):
    return parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " and " + parts[-1]


def steps(pairs, unit, before=""):
    """pairs (threshold, quantity) -> "5 each at 10, 30 and 150 points"; "7 in all, from 500 to 9,000 points"."""
    pairs = sorted(set(pairs))
    at = [before + format(t, ",") if not before else format(t, ",") for t, _ in pairs]
    unit = " " + unit if unit else ""
    if len(pairs) == 1:
        return f"{pairs[0][1]} at {before}{at[0]}{unit}"
    if len({q for _, q in pairs}) == 1 and len(pairs) <= 5:
        return f"{pairs[0][1]} each at {before}{words(at)}{unit}"
    if len(pairs) <= 3:
        return words([f"{q} at {before}{format(t, ',')}" for t, q in pairs]) + unit
    return f"{sum(q for _, q in pairs)} in all, from {before}{at[0]} to {at[-1]}{unit}"


def points(rows):
    return steps([(num(r["when"]), r["qty"]) for r in rows], "points" if num(rows[-1]["when"]) != 1 else "point")


def progress(rows):
    return steps([(num(r["when"]), r["qty"]) for r in rows], "", "step ")


def ranking(rows):
    best = max(rows, key=lambda r: r["qty"])
    low = min(rows, key=lambda r: r["qty"])
    return f"{low['qty']} to {best['qty']}, by your guild's place"


def coins(rows):
    r = rows[0]
    return f"{r['qty']} for {r['price']} Diva coin" + ("s" if r["price"] != 1 else "")


def gcp(rows):
    r = rows[0]
    return f"{r['qty']} for {r['price']:,} GCP"


def souls(rows):
    """The prize table's tiers: 1 and 2 have the same prizes, tier 3 swaps some."""
    tiers = sorted({r["when"] for r in rows})
    text = steps([(r["price"], r["qty"]) for r in rows], "souls" if any(r["price"] > 1 for r in rows) else "soul")
    return text + {3: "", 2: " (tiers 1 and 2)", 1: " (tier 3)"}[len(tiers)]


def once(rows):
    return "x" + str(rows[0]["qty"])


def cup(rows):
    say = {"every entrant": "for everyone with a clear", "rank 10 or better": "more for the top 10", "rank 1 or better": "for first place",
           "place 8 or better": "for the quarter-finals or better", "place 4 or better": "more for the semi-finals or better",
           "place 2 or better": "for each finalist", "place 1 or better": "more for the champion"}
    order = list(say)
    return ", ".join(f"{r['qty']} {say[r['when']]}" for r in sorted(rows, key=lambda r: order.index(r["when"])
                                                                   if r["when"] != "place 1 or better" else 99))


def claim(rows):
    return re.sub(r"^x(\d+)-(\d+) by points$", r"\1 to \2, by your points", rows[0]["when"])


def present(rows):
    kinds = {"floors": "floors climbed", "clears": "clears", "district": "town districts"}
    have = [kinds[k] for k in kinds if any(r["when"].endswith(k) for r in rows)]
    return f"{sum(r['qty'] for r in rows)} in all, for {words(have)}"


def place(rows):
    return ", ".join(f"{r['qty']} for {r['when']}" for r in rows)


# ---- the lists ----
# Uses that several events share. Basis in the comments.
RASTA = "Use one in a quest to bring your contracted Legend Rasta along. Solo play only."          # item 14063 text
NEKO = "For Partnya decorations, made at the Smithy."                                               # item text, uses "jewel"
ORE = "cuff"                                                                                        # uses deco/cuff: cuff_use()
CUFF = "Cuff base for Poogie outfit skill cuffs."                                                   # item text, uses deco/cuff
DISH = "Ingredient for your guild's clan dishes."                                                   # item text
PAW = "1 is one draw from the {0} Pawstamp Box: materials for Felyne accessories."                  # uses gacha 108-110
PALLONE_TRSR = "Trade 3 for 3 Kind Hearts, Reisei Petals or other items: Series Quests, Pallone tab."  # uses exchange/series
MONEY = "Money: 5 of them sell for {0}z."                                                          # items' sell price
TRAIN = "Give it to your Partnya: trains its {0}."                                                  # item texts
MAT = "For {0} armour, 1 for each piece."                                                          # uses head..legs, 1 "c"
GOUSHU = "Opens the tough Goushu quests, or 10 GCP each."                                           # item text, uses gcp-sell
GPT = "Trade it for guild contribution at the General Shop, or 10 GCP each."                        # item text, uses gcp-sell
SIGIL = "Counts as sigil material when you trade in a sigil."                                       # item text
MEDAL = "Money for the Guild Medal Exchange in the Sky Corridor menu."                              # currencies.json tower-medal
BOOK = "book"                                                                                       # uses exchange/series: book_use()
SOUL_GEM = "Carry it in a quest for extra souls."                                                   # item text, guide #festival-basics
RECIPE = "auto"

GIFT = PLAIN("5 GW Lottery Tickets and 5 Trial Coin G", "/currencies.html#event-tickets",
             "a gift with an item and a gacha coin; the page explains both", "{0}",
             "Tickets are draws at the Gacha Cat's Event Ticket Box. Claim the gift within 28 days.")   # currencies.json


def gift(who):
    return dict(GIFT, how=who)


GCP = "/currencies.html#gcp"
DIVA_GUIDE = "/diva-defense-guide.html"

EVENTS = {
    # Amounts of GCP, coins and songs: Erupe schemas/hvmhfz/2026-11-diva.sql; hvmhfz_re docs/diva-defense.md.
    "diva": {
        "worth": "Worth joining even for a few quests: 100 points already pay 15,300 GCP and 500 points 26,500. "
                 "A big effort pays too: 102,000 GCP in all by 14,000 points.",
        "lists": [
            LIST("Your own rewards", "diva-list-1", [
                PLAIN("GCP", GCP, "points, not an item", "15,300 by 100 points, 50,200 by 5,000, 102,000 by 14,000",
                      "Money for the Diva shops: Prayer Pebbles, Prayer Stones and Song Skills."),
                PLAIN("Diva coins", "/currencies.html#diva-coins", "points, not an item", "10 in all, from 700 to 6,700 points",
                      "Money for the coin shop in week 3. They stay with you for later events."),
                PLAIN("Reward songs", DIVA_GUIDE + "#week-2", "a song, not an item", "8 songs, from 300 to 14,000 points",
                      "Listen to one in week 2: your gems work for 60 minutes."),
                ITEM("Legendary Rasta Tkt", RASTA, "11 in all below G Rank, 6 in G Rank, from 500 to 9,000 points"),
                ITEM("Ranze L Tkt", "Recipe for the lance Lanze Azul Ⅰ."),
                ITEM("30k Cheque", MONEY.format("250,000"), "Below G Rank: 5 each at 10, 30, 150 and 250 points"),
                ITEM("50k Gz Cheque", MONEY.format("250,000"), "G Rank: 5 each at 10, 30, 150 and 250 points"),
                ITEM("Katante Mat", MAT.format("Katante Z"), "G Rank: 1 at 500 points"),
                ITEM("Ricante Mat", MAT.format("Rikante Z"), "G Rank: 1 at 750 points"),
                ITEM("Melente Mat", RECIPE, "G Rank: 1 at 1,000 points"),
                ITEM("Utante Mat", RECIPE, "G Rank: 1 at 1,250 points"),
                ITEM("Furante Mat", RECIPE, "G Rank: 1 at 1,500 points"),
                ITEM("Pallone Trsr", PALLONE_TRSR),
                ITEM("Golden Pawstamp", PAW.format("Golden")),
                ITEM("Silver Pawstamp", PAW.format("Silver")),
                ITEM("Bronze Pawstamp", PAW.format("Bronze")),
                gift("If you earned any points, an hour after week 3 starts"),
            ], points),
            LIST("For your Partnya", "diva-list-1", [
                ITEM("Green Neko Jewel", NEKO), ITEM("Yellow Neko Jewel", NEKO), ITEM("Purple Neko Jewel", NEKO),
                ITEM("White Neko Jewel", NEKO), ITEM("Black Neko Jewel", NEKO), ITEM("Tea Neko Jewel", NEKO),
                ITEM("Ash Neko Jewel", NEKO), ITEM("Orange Neko Jewel", NEKO), ITEM("Sakura Neko Jwl", NEKO),
                ITEM("Water Neko Jwl", NEKO), ITEM("Blood Neko Jwl", NEKO),
                ITEM("Guigui Dumbell", TRAIN.format("attack")), ITEM("Pospos Gloves", TRAIN.format("guts")),
                ITEM("Bunbun Stick", TRAIN.format("reflexes")), ITEM("Kunkun Aroma", TRAIN.format("luck")),
                ITEM("Suyasuya Pillow", TRAIN.format("health")), ITEM("Beyond Belt", TRAIN.format("defense")),
                ITEM("Mellow Felvine", "Give it to your Partnya: it will be in high spirits."),
            ], points),
            LIST("What your GCP buys", "gcp-item-shop", [
                # hvmhfz_re docs/prayer-gems.md; series-exchange Diva tab; items' own uses
                ITEM("Prayer Pebbles", "Trade 10 for one Prayer Gem (Series Quests, Diva tab): it starts an Enrapture weapon."),
                PLAIN("Prayer Stones", "/source.html?id=gcp-item-shop", "a group of 50 items; the link opens the shop's list",
                      "1 for 200,000 GCP, one of each kind", "Each makes Prayer Weapons, the ones that get strong in week 2."),
                ITEM("Prayer Leaves", RECIPE), ITEM("Prayer Branch", RECIPE), ITEM("Prayer Seed", RECIPE), ITEM("Prayer Tree Ore", RECIPE),
            ], gcp, "Only the best known ones. The shop has 133 items: the link below opens the whole list."),
            LIST("Diva coin shop", "diva-coin-shop", [
                ITEM("Legendary Rasta Tkt", RASTA), ITEM("Pallone Trsr", PALLONE_TRSR),
                ITEM("Golden Pawstamp", PAW.format("Golden")), ITEM("Silver Pawstamp", PAW.format("Silver")),
                ITEM("Bronze Pawstamp", PAW.format("Bronze")),
                ITEM("Cat Eye Ore [Red]", ORE), ITEM("Cat Eye Ore [Blue]", ORE),
                ITEM("Elder Dragon Jewel", RECIPE), ITEM("Elder Dragon Fang", RECIPE), ITEM("Ancient Drgn Bone", RECIPE),
                ITEM("30k Cheque", MONEY.format("250,000")), ITEM("Guild Ticket", RECIPE),
            ], coins),
            LIST("Guild rewards", "diva-list-2", [
                PLAIN("GCP", GCP, "points, not an item", "1,000 at step 13, 2,000 at 17, 3,000 at 26 and 50,000 at 100",
                      "Money for the Diva shops."),
                ITEM("Cats Eye Gem \"Green\"", ORE), ITEM("Cat Eye Ore [Red]", ORE), ITEM("Cat Eye Ore [Blue]", ORE),
                ITEM("Guild Ticket", RECIPE),
                ITEM("C.Base G・Narcissus", CUFF), ITEM("C.Base G・Daffodil", CUFF), ITEM("C.Base G・Decumaria", CUFF),
                ITEM("C.Base G・Bamboo", CUFF), ITEM("C.Base G・Physalis", CUFF), ITEM("C.Base G・Aubergine", CUFF),
                ITEM("Taiko Olive", DISH), ITEM("Gutsy Meat", DISH), ITEM("Monochrome Shroom", DISH), ITEM("Miracle Herb", DISH),
                ITEM("Rainbow Mint", DISH), ITEM("Bright Grain", DISH), ITEM("Iron Cannon Fish", DISH),
            ], progress, "1 step is 100 points your guild's members earned together. 100 steps is everything."),
            LIST("Guild ranking rewards", "diva-list-3", [
                ITEM("Might Pill", "fx"), ITEM("Mega Demondrug", "fx"), ITEM("Demondrug", "fx"), ITEM("Armorskin", "fx"), ITEM("Mega Dash Juice", "fx"),
            ], ranking),
        ],
    },
    "campaigns": {
        "worth": "No effort at all: free packs, only a visit to the tent.",
        "lists": [
            LIST("Christmas Present 2026", "campaign-1225", [
                ITEM("Santa D Tkt", RECIPE), ITEM("Anteka D Tkt", RECIPE),
            ], once),
            LIST("Ticket Gifts", "campaign-1003", [
                ITEM("Special Secret Tkt", RECIPE), ITEM("BOF Tkt", RECIPE), ITEM("EVA Tkt", RECIPE), ITEM("EVA Tkt Ⅱ", RECIPE),
            ], once, "One of each, once per character."),
            LIST("New & Returning Hunter Pack", "campaign-1001", [
                ITEM("Goushu Ticket", GOUSHU), ITEM("Guild Point Tkt", GPT), ITEM("Sigil Mat Ticket", SIGIL),
                ITEM("Sky Corridor Medal", MEDAL), ITEM("Ancient Potion", "fx"), ITEM("Max Potion", "fx"), ITEM("Lifepowder", "fx"),
                ITEM("Mega Demondrug", "fx"), ITEM("Mega Armorskin", "fx"), ITEM("Energy Drink", "fx"), ITEM("Mega Nutrients", "fx"),
                ITEM("Mega Potion", "fx"),
            ], once, "Once per character."),
            LIST("Weekly Supply Drop", "campaign-1002", [
                ITEM("Goushu Ticket", GOUSHU), ITEM("Guild Point Tkt", GPT), ITEM("Sky Corridor Medal", MEDAL),
                ITEM("Max Potion", "fx"), ITEM("Lifepowder", "fx"), ITEM("Mega Demondrug", "fx"), ITEM("Mega Armorskin", "fx"),
                ITEM("Energy Drink", "fx"), ITEM("Mega Potion", "fx"),
            ], once, "Every week."),
        ],
    },
    "speedrun_cup": {
        "worth": "Fine to do casually: one clear is enough for the prize everyone gets. Only the top 10 get more.",
        "lists": [LIST("Prizes", "speedrun-cup", [
            ITEM("Champion Tkt", "Makes the hammer Victor Hammer."),
            ITEM("Competition Ticket", "Collect 5 and bring them to the Veggie Elder."),                       # item text
            ITEM("Cuff Base・White", "For Poogie outfit skill cuffs, 10 to 30 for a cuff."),                    # uses deco/cuff
            ITEM("Wht Half-Tkt", "Pays for the ticket quest White Half Ticket Exchange HR1."),                 # uses quest 26680 (offered)
            gift("If you have a clear, an hour after the cup closes"),
        ], cup)],
    },
    "vs_bracket": {
        "worth": "Fine to do casually: one clear is enough for the prize everyone gets. Each round you win can add more.",
        "lists": [LIST("Prizes", "vs-bracket", [
            ITEM("Champion Tkt", "Makes the hammer Victor Hammer."),
            ITEM("Competition Ticket", "Collect 5 and bring them to the Veggie Elder."),
            ITEM("Cuff Base・White", "For Poogie outfit skill cuffs, 10 to 30 for a cuff."),
            ITEM("Wht Half-Tkt", "Pays for the ticket quest White Half Ticket Exchange HR1."),
            gift("If you signed up, an hour after the bracket ends"),
        ], cup)],
    },
    "festival": {
        "worth": "Fine to do casually: 1,000 souls unlock every prize of your own, and your guild's prizes need 5,000 together.",
        "lists": [
            LIST("Your own prizes", "festa-personal", [
                ITEM("Festi Ticket", RECIPE), ITEM("Festival Gem", RECIPE), ITEM("Ceremony Lyrics", RECIPE),
                ITEM("Power Ritual・Dark", BOOK), ITEM("Power Ritual・Blue", BOOK), ITEM("Power Ritual・Red", BOOK),
                ITEM("Purity Ritual・Blue", BOOK), ITEM("Purity Ritual・Red", BOOK),
                ITEM("80 Soul Gem", SOUL_GEM), ITEM("40 Soul Gem", SOUL_GEM), ITEM("20 Soul Gem", SOUL_GEM),
                ITEM("80 Soul Gem G", SOUL_GEM), ITEM("40 Soul Gem G", SOUL_GEM), ITEM("20 Soul Gem G", SOUL_GEM),
                gift("If you handed in souls, an hour after the prizes open"),
            ], souls, "Souls are not spent: your total unlocks each prize."),                                   # currencies.json souls
            LIST("Guild prizes", "festa-guild", [
                ITEM("Festi Ticket", RECIPE), ITEM("Festival Gem", RECIPE), ITEM("Ceremony Lyrics", RECIPE),
                ITEM("Purity Ritual・Blue", BOOK), ITEM("Power Ritual・Blue", BOOK),
                ITEM("Navy Blue N.Jewel", NEKO), ITEM("Redrust Neko Jewel", NEKO),
            ], souls, "Your guild's souls together."),
        ],
    },
    "pallone": {
        "worth": "Fine to do casually for the items everyone can earn. The pawstamps and sigil tickets need a place in the top 100, or a guild in the top 10.",
        "lists": [
            LIST("For everyone who plays", "pallone:everyone", [
                ITEM("Goushu Ticket", GOUSHU), ITEM("Mega Demondrug", "fx"), ITEM("Max Potion", "fx"),
            ], place),
            LIST("Personal ranking", "pallone:personal_rank", [
                ITEM("Premium Sigil Tkt", "Recipe for a special sigil. Take it to the Master Felyne."),            # item text
                ITEM("Sigil Catalyst", "Used to separate sigils."),                                             # item text
                ITEM("Sigil Mat Ticket", SIGIL), ITEM("Golden Pawstamp", PAW.format("Golden")),
                ITEM("Silver Pawstamp", PAW.format("Silver")), ITEM("Bronze Pawstamp", PAW.format("Bronze")),
            ], place),
            LIST("Guild ranking", "pallone:guild_rank", [
                ITEM("Golden Pawstamp", PAW.format("Golden")), ITEM("Silver Pawstamp", PAW.format("Silver")),
                ITEM("Bronze Pawstamp", PAW.format("Bronze")), ITEM("Sigil Mat Ticket", SIGIL),
            ], place),
        ],
    },
    "raviente": {
        # hvmhfz_re docs/raviente-weapons.md section 0 (the bill for one weapon, the claim, the Road shop)
        "worth": "Come for the hunt, not for the gems: a claim pays up to 90 or 450 of them, and one top Raviente weapon takes about "
                 "17,500 Secret and 497,200 Divine Power Gems from start to end.",
        "lists": [LIST("Reward claim", "raviente", [
            ITEM("Divine Power Gem", "Levels up Raviente weapons in the G lines. The Road shop sells them too.", "2 to 450 by your points, from the G Rank hunts"),
            ITEM("Secret Power Gem", "Levels up Raviente weapons.", "2 to 90 by your points, from the HR hunts"),
        ], claim)],
    },
    "sky_corridor": {
        "worth": "Fine to do casually: your first floor and your first clear already pay 10 medals each.",
        "lists": [LIST("Present box", "sky-present-box", [
            ITEM("Ancient Gold Shard", "Used to make Sky Corridor Sigils at the Tower Felyne."),                 # item text, uses tower
            ITEM("Sky Corridor Medal", MEDAL),
        ], present, "Once per hunter.")],
    },
}

# Events without a list, and why: nothing the server gives has a name to link.
NO_LIST = {
    "mezfes": "the exchange's prizes are built into the game client; the server has no list",
    "caravan_rankings": "a place on the boards, no gifts",
    "road_vote": "a new Road for everyone, no items",
    "event_quests": "each quest's own rewards are on its page",
}


# ---- what an item is used for, from its own page's data ----

SLOTS = {"head": "armour", "chest": "armour", "arms": "armour", "waist": "armour", "legs": "armour",
         "melee": "weapon", "ranged": "weapon"}
_names = {}


def gear(slot, i):
    if slot not in _names:
        _names[slot] = load("data", "equipment", slot, "names.json")["names"]
    return _names[slot][i][0]


def uses(i):
    path = os.path.join(ROOT, "data", "uses", f"{i}.json")
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return json.load(f)["rows"]


def info(i):
    return load("data", "uses", "info", f"{i // 512}.json")["items"][str(i)]


def recipe(i):
    """ "For 114 weapons, such as Nifrit Blade." from the item's gear rows; an error when it has none."""
    rows = [r for r in uses(i) if isinstance(r, list)]
    if not rows:
        raise SystemExit(f"no gear uses {ITEMS[i]} ({i}): write its use line by hand or leave it out")
    many = lambda n, kind: f"{n} {kind}" + ("" if n == 1 else "s")
    arms = [r for r in rows if SLOTS[r[0]] == "weapon"]
    armour = [r for r in rows if SLOTS[r[0]] == "armour"]
    parts = ([many(len(armour), "armour piece")] if armour else []) + ([many(len(arms), "weapon")] if arms else [])
    if len(armour) < len(arms):
        parts.reverse()
    first = (armour if len(armour) >= len(arms) else arms)[0]
    qty = {r[2] for r in rows}
    verb = "Unlocks the look of" if {r[3] for r in rows} == {"t"} else "For"
    if len(rows) == 1:
        return f"{verb} the {'weapon' if arms else 'armour piece'} {gear(first[0], first[1])}."
    each = f", {qty.pop()} each" if len(qty) == 1 else ""
    return f"{verb} {words(parts)}{each}, such as {gear(first[0], first[1])}."


def effect(i):
    lines = [re.sub(r"\s*\((?!up to)[^)]*\)", "", t) for t in info(i).get("fx", []) if not re.match(r"With |If you |Recovery Items|Item Duration", t)]
    if not lines:
        raise SystemExit(f"no effect text for {ITEMS[i]} ({i})")
    lines = [re.sub(r"(?<=[.]) (Recovery Items|Item Duration|If you have).*", "", t) for t in lines]
    return " ".join(lines[:2])


def cuff_use(i):
    rows = [r for r in uses(i) if isinstance(r, dict) and r.get("s") == "cuff"]
    r = rows[0]
    return f"For skill cuffs: {r['qty']} of it and {r['with'][0][1]} {ITEMS[r['with'][0][0]]} make the cuff {ITEMS[r['item']]}."


def book_use(i):
    r = [r for r in uses(i) if isinstance(r, dict) and r.get("s") == "series"][0]
    return f"Trade {r['qty']} for {r.get('n', 1)} {ITEMS[r['item']]}: Series Quests, Item exchange tab, GR 1 and up."


def use_line(row, i):
    use = row["use"]
    if use == RECIPE:
        return recipe(i)
    if use == "fx":
        return effect(i)
    if use == ORE:
        return cuff_use(i)
    if use == BOOK:
        return book_use(i)
    return use


# ---- the server's rows ----

def read_pallone(erupe):
    sql = subprocess.run(["git", "-C", erupe, "show", "wp-server:schemas/hvmhfz/2026-12-pallone.sql"],
                         capture_output=True, text=True, check=True).stdout
    found = re.findall(r"^\s+\(\d+,\s*'(\w+)',\s*(NULL|\d+),\s*(NULL|\d+),\s*(NULL|'\w+'),\s*(NULL|\d+),\s*(\d+),\s*(\d+),", sql, re.M)
    rows = {"everyone": [], "personal_rank": [], "guild_rank": []}
    for kind, lo, hi, _rule, need, item, qty in found:
        if kind == "participation":
            when, to = "clearing one stage", "everyone"
        elif kind == "challenge":
            when, to = f"clearing {need} routes", "everyone"
        else:
            when, to = ("1st place" if hi == "1" else f"places {lo} to {hi}"), kind
        rows[to].append({"item": int(item), "qty": int(qty), "when": when})
    if sum(map(len, rows.values())) != 18:
        raise SystemExit("Pallone Fest: expected 18 rewards in the SQL, found " + str(sum(map(len, rows.values()))))
    with open(PALLONE, "w", encoding="utf-8") as f:
        json.dump({"_about": "Pallone Fest's prizes, read from Erupe schemas/hvmhfz/2026-12-pallone.sql by dev/make-event-rewards.py --pallone",
                   "rows": rows}, f, ensure_ascii=False, indent=1)
        f.write("\n")


def source_rows(source):
    if source.startswith("pallone:"):
        with open(PALLONE, encoding="utf-8") as f:
            return json.load(f)["rows"][source.split(":")[1]]
    return load("data", "sources", source + ".json")["rows"]


def build():
    out, problems = {}, []
    for key, event in EVENTS.items():
        lists = []
        elsewhere = {}
        for spec in event["lists"]:
            elsewhere.setdefault(spec["source"], []).append({r["name"] for r in spec["rows"]})
        for spec in event["lists"]:
            by_item = {}
            for row in source_rows(spec["source"]):
                by_item.setdefault(row["item"], []).append(row)
            for i in by_item:
                if not ITEMS.get(i) or ITEMS[i] == "None" or not i:
                    problems.append(f"{key}: item {i} of {spec['source']} has no item page")
            ids = {}
            for i in by_item:
                ids.setdefault(ITEMS.get(i), []).append(i)
            rows, named = [], set()
            for row in spec["rows"]:
                if "href" in row:
                    rows.append({"name": row["name"], "href": row["href"], "how": row["how"], "use": row["use"]})
                    continue
                hit = ids.get(row["name"], [])
                if len(hit) != 1:
                    problems.append(f"{key}: \"{row['name']}\" is {len(hit)} items in {spec['source']}, expected 1")
                    continue
                i = hit[0]
                named.add(i)
                rows.append({"id": i, "name": ITEMS[i], "how": row["how"] or spec["amounts"](by_item[i]), "use": use_line(row, i)})
            if spec["source"] != "gcp-item-shop":        # a short pick; its note says so
                for i in by_item:
                    if i not in named and ITEMS.get(i) and not any(ITEMS[i] in have for have in elsewhere[spec["source"]]):
                        rows.append({"id": i, "name": ITEMS[i], "how": spec["amounts"](by_item[i]),
                                     "use": recipe(i) if any(isinstance(r, list) for r in uses(i)) else ""})
            entry = {"title": spec["title"], "rows": rows}
            if spec["note"]:
                entry["note"] = spec["note"]
            if not spec["source"].startswith("pallone:"):
                entry["source"] = "/source.html?id=" + spec["source"]
            if spec["source"].startswith("campaign-"):
                entry["campaign"] = int(spec["source"].split("-")[1])
            lists.append(entry)
        out[key] = {"worth": event["worth"], "lists": lists}
    if problems:
        raise SystemExit("\n".join(problems))
    head = ("/* The rewards of each event, most wanted first, with what they are good for. Written by dev/make-event-rewards.py from the\n"
            "   server's reward data (data/sources): do not edit it here. id = the item's page; href = a reward that is no item. */\n")
    lines = []
    for key, event in out.items():
        lines.append(f" {json.dumps(key)}: {{\"worth\": {json.dumps(event['worth'], ensure_ascii=False)}, \"lists\": [")
        for n, entry in enumerate(event["lists"]):
            top = {k: v for k, v in entry.items() if k != "rows"}
            lines.append("  " + json.dumps(top, ensure_ascii=False)[:-1] + ", \"rows\": [")
            lines += ["   " + json.dumps(r, ensure_ascii=False) + ("," if r is not entry["rows"][-1] else "") for r in entry["rows"]]
            lines.append("  ]}" + ("," if n < len(event["lists"]) - 1 else ""))
        lines.append(" ]}" + ("," if key != list(out)[-1] else ""))
    return (head + "(function () {\n\"use strict\";\nvar REWARDS = {\n" + "\n".join(lines) + "\n};\n"
            "if (typeof module !== \"undefined\" && module.exports) module.exports = REWARDS;\nelse window.HvEventRewards = REWARDS;\n})();\n")


def main():
    args = sys.argv[1:]
    if args[:1] == ["--pallone"]:
        read_pallone(args[1])
    text = build()
    if args == ["--check"]:
        old = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
        if old != text:
            raise SystemExit("js/event-rewards.js is out of date: run python3 dev/make-event-rewards.py")
        plain = sorted({(r["name"], r["reason"]) for e in EVENTS.values() for s in e["lists"] for r in s["rows"] if "href" in r})
        print(f"event rewards OK: every item has a page. Rewards that are no item: " + "; ".join(f"{n} ({w})" for n, w in plain)
              + ". Events without a list: " + "; ".join(f"{k} ({w})" for k, w in NO_LIST.items()))
        return
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    print("wrote js/event-rewards.js")


if __name__ == "__main__":
    main()
