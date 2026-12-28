# Set builder (armour set builder, phase 1 lane B)

Design: project home `docs/designs/2026-11-15-armor-set-builder.md`. This file holds the formats the other lanes
use (A: decoded rules in `hvmhfz_re`; C: the API's `/builder` and "missing" endpoints; D: community sets).

## Files

| File | What |
|---|---|
| `set-builder.html`, `js/set-builder.js`, `css/set-builder.css` | The page (see "Page layout"): the set as cards (weapon, five pieces with their level and decoration sockets, cuffs) and the summary (defence, skills); lists, a row's details, a filled card's piece, the list filters and Missing in one modal; the set in the address |
| `js/modal.js`, `css/modal.css` | The site's shared modal window (`HvModal`, native `<dialog>`; README "js/modal.js") |
| `js/set-builder-find.js` | The "Find sets" tab: skill grid, filters, kept and excluded pieces, the search engine's worker, result cards, compare (see "Find sets") |
| `dev/fake-armor-search-worker.js` | A stand-in for `js/armor-search-worker.js` with the same messages, for the fast page checks; `dev/check-set-builder.js` also runs the real worker |
| `js/armor-calc.js` | The calculator and the set format (encode, decode, normalize; `calc` = the game's recompute, `compute` = the page's set checked and calculated). No page code; node runs it too |
| `js/armor-rank.js` | The rank the smithy needs (a piece's or weapon's `craft`) and whether the hunter's rank reaches it; the list texts. Page, worker and node (see "Rank needed to craft") |
| `dev/make-level-ranks.py`, `data/armor/level-ranks.json`, `dev/quest-gathering.tsv` | The rank each armour level-up needs ("Armour levels at your rank"); `--check` says whether the file is current, `--why "<piece>"` shows where each material comes from, `--extract` reads the live quest files again (read only) |
| `dev/check-armor-search-levels.js` | The levels at a rank: six Low pieces worked out by hand from the game's data, searches at each rank, and G Rank and fully upgraded searches equal to the engine before |
| `js/armor-rules.js` | The game's rules for one row at a time (activation, weapon gate, Zenith, limit parts, defence and slot growth, gender), read from `data/armor/rules.json` |
| `dev/make-armor-data.py` | Writes `data/armor/` from `hvmhfz_re` `data/armor_rules.json`, `data/armor_builder.json` and `data/armor_craft_rank.json`; stops when their data version is not the patch zip's `mhfdat.bin` |
| `dev/armor_upgrade_rank.py` | Used by `dev/make-armor-data.py`: the rank of upgraded pieces from where their upgrade materials can be obtained (see "Upgraded pieces"); writes `dev/armor-upgrade-rank.tsv` (the material that decides each raised piece, and the zenny-only upgrades to check in game) and `dev/armor-upgrade-unknown.tsv` (the upgrade materials with no source that has a rank). `python3 dev/armor_upgrade_rank.py --why "Gravios LX Helm"` explains one piece |
| `dev/check-set-builder.js` | All 3,000 client answers of `hvmhfz_re` `data/armor_calc_cases.json`, the data rows against `hvmhfz_re`'s, rules, page checks including Find sets (node + headless Chromium) |
| `js/armor-owned.js` | Character import helpers (no page code; node runs it): import pieces to a set, what is owned, the "missing" request body |
| `js/set-builder-mine.js` | The "Your character" panel, the "Only what I own" filter hooks and the "Missing for this set" panel |
| `dev/check-set-builder-mine.js` | Set format cross-check with the API, the helpers, and the page against a fake API (headless Chromium) |
| `js/armor-search.js`, `js/armor-search-worker.js` | The skill search (no page code; node runs it) and its Web Worker; see "Skill search" |
| `dev/check-armor-search.js` | The skill search: known sets, every result checked by the calculator, the query's limits, time budget, the worker in headless Chromium |
| `dev/check-armor-search-brute.js`, `dev/bench-armor-search.js` | The search against brute force on small worlds; timings on the reported lists ("Exhaustive search and SP decorations") |
| `dev/check-armor-search-proof.js` | The players' reported lists proved: brute force on small worlds cut around them, monotonicity, known-good sets ("Athena round, 20 Dec 2026") |
| `dev/make-deco-sources.py`, `data/armor/deco-sources.json` | The decorations and cuffs of a source (Raviente, Festival, Road shop only) for Find sets' decoration and cuff ticks, the Musou, Weapon Tech, PZ cuff and White Fatalis lists, and the HR band each decoration and cuff can first be had in (see "Decorations and cuffs the sets may use"); `--check` says whether the file is current |

Data: `data/armor/<slot>.json` (one per armour slot, about 1.2 MB, 180 KB gzipped, loaded when the slot is first
opened or a link needs it), `data/armor/index.json` (decorations, Road gems, cuffs with their size, kind and G flag,
weapon Tower sigils, armour Tower Sigils, weapon Zenith skills, Tower flags and automatic skills, skill names, the HR bands), `data/armor/rules.json` (the rules and
the skill trees), `data/armor/weapon-craft.json` (the smithy's rank per weapon, loaded with the first weapon list). Weapons come from `data/weapons/`. Field lists are in the docstring of `dev/make-armor-data.py`.

After a client patch: rebuild `hvmhfz_re`'s armour data from the new patch (its `docs/armor-builder.md`,
"Regenerate and check"), then `python3 dev/make-armor-data.py --zip <patch zip> --version 1.N`, then
`HVMHFZ_RE=<hvmhfz_re checkout> node dev/check-set-builder.js`. The script refuses `hvmhfz_re` files made from
another `mhfdat.bin`. Then rebuild the API's community-sets catalog (`tools/make-armor-set-catalog.py`) and
crafting data (`tools/make-builder-data.py`, from `hvmhfz_re` `data/item_uses.json` of the same patch), so the
page, the API and `hvmhfz_re` name one data version (`dc6615908fef` for v1.29).

The upgraded pieces' ranks also read this site's item sources, quests and recipes (`data/items/`, `data/quests.json`,
`data/quest-ranks.json`, `data/quest-where.json`, `data/sources/index.json`, `data/equipment/`). sources-auto
refreshes the item sources from live but does not rebuild `data/armor/`: run `python3 dev/make-armor-data.py` again
after a shop or quest change that moves where an upgrade material comes from (see "Upgraded pieces").

## Set format (version 1)

One JSON shape for the address, the API and test fixtures:

```json
{"v": 1, "data": "v1.29",
 "weapon": [7, 31, [], [5100]],
 "armour": [["head", 29, 7, [5100]], ["chest", 0, 1, []], ["arms", 0, 1, []], ["waist", 0, 1, []], ["legs", 0, 1, []]],
 "cuffs": [16161]}
```

- `weapon`: `[class, id, extra levels, decorations]`. Class is the game's weapon class index (0 Great Sword,
  1 Heavy Bowgun, 2 Hammer, 3 Lance, 4 Sword and Shield, 5 Light Bowgun, 6 Dual Swords, 7 Long Sword, 8 Hunting
  Horn, 9 Gunlance, 10 Bow, 11 Tonfa, 12 Switch Axe F, 13 Magnet Spike), -1 none. Id 0 = any weapon of the class.
  Extra levels: reserved for Tower weapon stat levels (empty in phase 1). Decorations: item ids (decorations,
  Road gems, sigils), at most 3.
- `armour`: always five `[slot, id, level, decorations]` in the order head, chest, arms, waist, legs; id 0 = empty;
  level from 1; at most 3 decoration item ids. On Tower armour the list may also hold armour Tower Sigils (items
  11443-11452): the page passes them to the calculator as the piece's plate items (below).
- `cuffs`: skill cuff item ids, in cuff place order (at most 2).
- `data`: the game data version the set was made with; the page says so when it differs from its own.

The API reads this same shape (`hvmhfz_rest_api` `builder/BuilderSet.java`): the weapon class gives the weapon's
kind (1, 5 and 10 ranged, the rest melee), weapon id 0 and armour id 0 are left out. Both repos hold the same
four sets as test strings (`dev/check-set-builder-mine.js`, API `BuilderSetFormatTests`): change them together.

In the address: `set-builder.html#s=<base64url of the JSON, no padding>` (`ArmorCalc.encode` / `decode`; a code
that does not decode starts an empty set and says so). Gender and the "only what players can get" tick are list
filters, not part of the set.

## Rules (`data/armor/rules.json`, `js/armor-rules.js`, `js/armor-calc.js`)

The game's own rules, decoded from the client by `hvmhfz_re` (part 199; format and the rules step by step in its
`docs/armor-builder.md`): `rules.json` is its `data/armor_rules.json` as it is. `ArmorCalc.calc` follows
`hvmhfz_re` `tools/items/armor_calc.py` step by step and must match all 3,000 sets the client's own code answered
(`data/armor_calc_cases.json`; `dev/check-set-builder.js`). In short:

- Points: pieces, their decorations (first four pairs), the weapon's decorations (not a Tower weapon's), both cuffs.
- Activation rows in table order; the skill limit (10; +1 / +2 for 3-4 / 5+ of: G-rank pieces of the counted
  series, Zenith pieces, GR Armor Sigils on Tower armour; + Zenith Skill Slots Up (its seven sources: weapon, five
  pieces, the first cuff with a Zenith skill, so 12 + 7 = 19 at most); + a Hiden cuff, its slot only while its Tech
  skill is on; at most 28). Over the limit the skills of later table rows drop first, whatever their points; the
  kept ones are sorted as the game lists them. Not counted, in game neither (`hvmhfz_re` part 361): Hiden pieces, GX
  pieces, the G/GF/GX pieces of the series the client excludes (Varusa, Odiva, Blitz, ...), Tower armour without a
  GR Armor Sigil.
- **Skill cuffs** (`hvmhfz_re` part 360, "Skill cuffs"): a cuff is an item category, not "slots 0": S (SA/SB/SC, SZ),
  P (PA/PB/PC, PZ) and Hiden cuffs (index.json kind `c`, cuff kind `S` / `P` / `H`). They go only in the two cuff
  places, never in armour. The places share 2 size points: SA, SB, PA, PB, SZ, PZ take 2, SC, PC 1, a Hiden cuff 0;
  one Hiden cuff at most. The page refuses (a problem, the cuff stays out of the sums) a cuff past the 2 points or a
  second Hiden cuff, in place order as the game's equip screen fills them. Every cuff adds its points and the first
  one with a Zenith skill gives it; only a Hiden cuff adds a skill slot. G cuffs (the client's flag: 190 S, 726 P and
  every SZ, PZ and Hiden cuff) need GR 50: a note when the hunter's GR is set and lower, and the lists and Find sets
  leave them out below GR 50; a P cuff gets a note (it needs a Poogie outfit that takes P cuffs).
- **Armour Tower Sigils** (`hvmhfz_re` part 361, "Tower armour plates"): the plate items of Tower armour. A Tower
  armour piece's decoration list takes them (and only Tower armour: elsewhere a problem); their sizes (Sharp UP and
  Skill UP 3, Crit Dist UP and GR Armor 2, the others 1) count against the piece's slots at its level together with
  its decorations (the stricter reading of the live saves, medium). Each GR Armor Sigil counts like a G-rank piece
  for the limit (the first 15 plate items).
- **SP decorations** (`hvmhfz_re` part 404, its `docs/armor-builder.md` "SP decorations"; data from its `30fecf9`):
  a decoration with the client's SP bit (index.json `spDecorations`, 130, e.g. Health SP β) fits only an SP piece
  (piece column `sp`, 903 pieces, all with one slot); the client's fit test is `mhfo-hd.dll` 0x10babb10, and no
  weapon with slots takes one. Elsewhere it is a problem and adds nothing; the builder offers them only for an SP
  piece's slots and drops them when a piece is swapped for a non-SP one.
- Automatic skills (one per piece and weapon) and a Tower weapon's Road gem skills (the best single gem per tree,
  up to 4) are outside the limit.
- Tech skills give no effect with another weapon class (they still take their place). Zenith skills from the
  weapon, pieces and cuff, per group, with their lit rule (and Guard Up / Reflect Up / Stylish Up / Soul Up cases).
- Defence and slots by level from the growth tables (defence rounded up after each level); resistances as stored.
- Gender is a hard rule (a problem); blademaster / gunner is only a list filter (no client code refuses a piece by
  it). A Tower weapon's first `slots` places take weapon Tower sigils, the rest Road gems; the set lists them
  without gaps, so the page puts sigils first. Sigils go on nothing else.
- Left out: the armour Tower Sigils' own effects (sharpness, element, defence ...; they only count for the limit
  here), sigils of non-Tower weapons (rolled per copy, never skill points), defence and resistance from skills,
  food, songs, buffs, special quest rules, the Poogie outfit (which P cuffs it takes).

## Page layout

Owner, 2026-11-15: a wide, game-like page with a skill list, not a column of dropdowns. Owner, 2026-12-09: "Everything
is cluttered. Set builder on mobile is awful ... use modals to look at certain armor pieces or weapons, to add or
search for each piece." So the main view is the set at a glance, and choosing happens in a modal (`js/modal.js`).
Every step is a button (cards, sockets, level pips, list rows, chips), so the page works from the keyboard; only the
character panel keeps its pickers.

- **Main view (tab "Your set").** The cards: weapon (class, weapon, sockets or a Tower weapon's sigil and Road gem
  places), head to legs (icon, name, level, defence, skills, owned badge, one socket per decoration and one empty
  socket per free slot), skill cuffs (two sockets with each cuff's size, "N/2" cuff slots used, and the rule: "A cuff
  takes 1 or 2 of the 2 slots. Only a Hiden cuff adds a skill slot while its Tech skill is on; one Hiden cuff at
  most."); under them one line with the list filters and a Filters button.
  Beside the cards (900 px and up; under them below) the summary: defence and resistances, the skill limit as
  boxes, active skills (automatic, Road gem and over-the-limit skills in their own groups), Zenith skills, problems,
  In game notes (a G cuff below GR 50, a P cuff's Poogie outfit),
  Copy link / Start over / What am I missing?, and "Skill points" (one bar per tree with points: ticks at its
  thresholds, filled to its points, "N more for ..."; "All skill trees" lists every tree), folded on screens below
  1000 px. An empty set starts with "Start a set": choose a weapon class, or Find sets for skills (six one-skill
  searches). Two cards a row on a wide screen, one on a phone. No Skills tab any more: the tabs are Your set / Find
  sets.
- **The skill limit in the summary** (`hvmhfz_re` part 361, a player's request of 9 Dec): "Active skills N of M"
  and the boxes leave out a Hiden cuff's Tech skill and the slot the cuff adds for it: the skill is listed apart as
  "Tech skill from the Hiden cuff (no slot)", so a Z set with Skill Slots Up+7 and a Hiden cuff reads "19 of 19"
  (the game's 20 is in `#sb-active` `data-game-limit`). The line under it says what counts: "Skill limit 19: 10 to
  start, +2 for 5 G-rank pieces, Zenith pieces or GR Armor Sigils, +7 Skill Slots Up"; with 3 or more G-rank
  (rarity 8+) or Tower pieces that add nothing, a note names them ("... do not raise the skill limit (in game
  neither)"). The Zenith box: "Zenith skills (outside the limit)", "3, from 5 of 7 sources".
- **The cuff list**: every S, P and Hiden cuff with its size (a Hiden cuff 0); a cuff that does not fit beside the
  other place's cuff (over the 2 cuff slots, a second Hiden cuff) is greyed with the reason after the ones that fit,
  its Use button off.
- **The decoration list of Tower armour** also offers the armour Tower Sigils that fit the free slots.
- **The modal** (one at a time, `#sb-modal`; a centred window on a wide screen, a full-screen sheet at 640 px and
  less). Its views stack, with a back button:
  - **List**: an empty card, a socket, Change piece / Change weapon, or a weapon class open the list of that card
    or socket with its search box focused: name or skill (a skill tree's whole name, a skill's whole name such as
    "Attack Up Large" or "Evasion+2", or the start of one tree's names such as "attack up" lists only rows with that
    tree's points and sorts by them; spaces and case do not count; weapons have no skill points, so their list
    searches names only), sortable by its headers, paged by 80, the list filters folded above it ("Filters" with a
    one-line summary: gender, "What I can get", "Only what players can get", the rank, "Only what I own" with a
    character: see "Rank needed to craft"); a "Yours" column with a character loaded. Each row: its name opens its
    details, "Use" takes it; Enter in the search uses the first row. With a mouse, pointing at or tabbing to a row
    shows what it changes against what you have (defence, skills gained and lost, points per tree) in a box of fixed
    height above the rows (rows must not move under a still pointer); without one (touch, 640 px and less) the box
    is hidden and the details say it. On a phone the headers are a row of sort buttons and each row one card with
    Use beside its name. The tables are not `.table-wrap`, whose swipe hint (`js/tablesort.js`) came and went as
    the phone layout reflowed.
  - **Details** of a row: icon, name, rarity, badges (not obtainable, yours), "Use this ..." (focused) and Back,
    what it changes, its facts (a piece: defence and slots at level 1 and its top level, levels, resistances, rank to
    craft, who wears it, Zenith and automatic skill; a weapon: class, slots or Tower places, defence bonus, rank; a
    decoration, sigil or cuff: kind, size, effect), skill points (each tree linked), and materials: the recipes of
    `data/equipment/<slot>/<id // 1024>.json` drawn by `js/equipment-materials.js` (loaded when shown), with a link
    to the equipment page for the upgrade line.
  - **Piece** of a filled card: its facts at its level, the level pips, under them what the next level gives (defence,
    slots) with its materials and zenny (`js/equipment-levels.js`, `data/levels/`), its decorations (sockets), Change piece (or
    Change weapon / Change class) and Remove.
  - **Filters** (the main view's Filters button) and **Missing for this set** (the summary's button; it checks the
    first time it opens, after that it shows the last answer and says when the set changed since).
- A new piece keeps the decorations that still fit; a lower level drops the ones that no longer fit. Filling a socket
  moves the list on to the next free one ("X is in slot 1"), Done closes it. Using a row goes back to the piece it
  was opened from, or closes the modal.
- Closing: ×, Escape, a click on the backdrop, the phone's Back (the modal adds one history entry with the same
  address; the set is written to the address again when it closes). The focus goes back to the card that opened it.
- **Your character** (`js/set-builder-mine.js`) is a strip above the tabs that folds to one line (name, rank, "only
  what I own"); it starts open while no character is picked. "Only what I own" filters every list and Find sets can
  send the import to the search. Signed out it is one line with the sign-in link.
- **Find sets** keeps its layout (below); Compare opens the table in a modal, and the results keep "Open compare".
- Phone (390 px): no sideways scrolling, every control on the main view and in the modal at least 40 px tall
  (`dev/check-set-builder.js` checks the main view's).
- Set links did not change: `#s=` is read and written as before (`dev/check-set-builder.js` opens a fixed link of
  the 15 Nov format and checks the set).

## Find sets

The "Find sets" tab (`js/set-builder-find.js`). Owner, 2026-11-15 (twice): more intuitive, no dropdowns, use the width,
a skill list, find sets by the skills you want. Layout from other builders (wiki-db's skill grid, Game8's "room for
more", fix and exclude pieces, honest caps, which skill blocks a search):

- **Top, full width**: the wanted skills as chips (× removes one), the room counter, Find
  sets / Cancel / Clear skills, progress; then the filters, folded on screens below 1200 px with a one-line summary:
  weapon class (defaults to the builder's), gender, hunter type (set by the class when there is one), weapon slots,
  the gear tiers (the main tier choice, see "Rank needed to craft"), "What I can get" with the rank (the list filters',
  shared) folded under it (owner, 22 Dec 2026: "Rank" and a line, "any" or e.g. "up to GR 500, GSR 300", so a rank
  set by a loaded character or the list filters shows while folded; it opens to the band chips, GR and GSR), only what I own
  (with a character), then one list of decoration and cuff sources, all ticked (see "Decorations and cuffs the sets
  may use"); then the pieces: "+ Keep <piece>" for the builder's weapon and
  pieces, and a chip for each piece kept or left out (× undoes it). Turning one of these on or off counts it at once
  and, when sets are shown, searches again with it (player report 10 Dec 2026: Keep on a builder piece "didn't do
  anything", the cards still showed other pieces until Find sets was pressed again). **Cuffs** (player report 10 Dec
  2026, round 4: the builder's cuffs were missing from the row): "+ Keep <cuff>" for each of the builder's cuffs, one
  chip per cuff since each takes its own cuff place, so a Zenith cuff can be kept while the search picks the other
  one. A cuff that does not fit beside the kept ones (over the 2 cuff slots, a second Hiden cuff: `hvmhfz_re` part
  360) is not offered. A kept cuff is in every result, first (the engine's `fixedCuffs`); the search fills only the
  cuff places and size points left, its skills count, the first kept cuff with a Zenith skill is the 7th Zenith
  source ("Skill Slots Up+4", "1 from the weapon, 1 from the kept chest, 1 from the kept waist, 1 from the kept
  cuff": with the weapon, five pieces and a Zenith cuff kept the head reads "Zenith 7 of 7"), and a kept cuff with no
  Zenith skill that leaves no room for one (an SZ / PZ cuff takes 2) takes that source away (said under the meter).
  A kept Hiden cuff: a wanted Tech skill of its tree takes the slot it adds ("1 of 20 skills"), a Tech skill of
  another tree gets none (one Hiden cuff at most), as in Your set.
- **How many skills** (`hvmhfz_re` part 361; player report 9 Dec: "still a limit of 10 and no limit on Zenith Skills",
  ten Zenith skills of 23 levels taken as "10 of 10"): normal and Zenith skills are counted apart, from
  `ArmorRules` `room` (rules.json). The head says "4 of 19 skills · Zenith 3 of 6 (+1 from a Zenith weapon)" (7 with a weapon kept). Normal skills: 19 at most (10, +2
  for 5 G-rank or Zenith pieces, +7 Skill Slots Up), 20 when one is a Weapon Tech skill (all 14 Tech trees have
  Hiden cuffs; the cuff's slot is its own, as the Your set tab lists it apart). The meter shows the four parts (10,
  2, 7, the Tech skill's box) and a line says what the skills need: "15 skills need 5 G-rank or Zenith pieces and
  Skill Slots Up+2". Picks of 11-19 are not refused: the search finds out whether a set reaches them, and each card
  shows its own limit ("Skills 15/15 · Zenith 3 from 5/7 sources", the Your set tab's numbers). Zenith skills: outside
  the limit, one level per source (weapon, five pieces, the first cuff with one; the 20 two-level ZP pieces are not
  obtainable), so 7 levels at most, counting the Skill Slots Up the normal skills need (in teal on the meter).
  Levels of the same Zenith skill add up over the sources (`0x1033f1f0`: points per group, a group stops at 7), so
  the weapon's Skill Slots Up+1 and five pieces' make Skill Slots Up+6. Each level counts once (player report 10
  Dec 2026, round 3: the weapon's Skill Slots Up+1 next to a wanted Skill Slots Up+6 read as 8 levels):
  - A wanted Zenith level is the skill's **total**, the kept gear's levels included, as the engine reads it
    (`armourFor`: the armour's part is the wanted level minus the weapon's). When the kept weapon or a kept piece
    gives the same skill, the wanted list shows **one chip** with the total and where the kept part comes from
    ("Skill Slots Up+6", "1 from the weapon"; "1 from the weapon, 1 from the kept head"). A kept Zenith skill nobody
    wants gets its own chip (dashed, no ×: "Skill Slots Up+1", "from the weapon"); the grid's tile says "... kept".
  - The sources: the search picks no weapon, so with no weapon kept there are 6 (five pieces and the cuff) and the
    head says "Zenith 6 of 6 (+1 from a Zenith weapon)", with 6 boxes (no 7th box that could never fill) and, once
    full, a note that a kept Zenith weapon gives one more. A kept weapon, piece or Zenith cuff gives its own level
    (a kept piece none without a Zenith skill), every other piece one each and the cuff one while a Zenith cuff
    still fits beside the kept cuffs. The meter's boxes: the kept gear's levels first
    (dashed), then the wanted ones, then the Skill Slots Up the normal skills need. A note names the kept gear's
    Zenith skills.
  - A chip past either cap is greyed (`aria-disabled`, "Not possible: ..." title) and a tap says why under the
    counter ("Skill Slots Up+7 not added: the 7th Zenith level is the weapon's: ..."; "... Zenith skills come 7
    levels at most, one per source ... (the kept weapon's Skill Slots Up+1 is among them)"), on phones too.
- **Left (1200 px and up; below it under the top)**: every skill tree as a tile in a category grid (Attack, Defence,
  Resistance, Gunner, Weapon Tech, Other; chosen by tree name since the game has no categories (ours: checked against
  what each skill does and the community Armor Skill List's sections, 10 Dec 2026: Adrenaline, Adaptation, Survivor,
  Vigorous, Fasting, Charge Atk Up, Drug Knowledge, Abnormality, Poison and Sleep Sword in Attack, Three Worlds in
  Resistance); and Zenith: one tile
  per Zenith group of `rules.json` `zenith`, a chip per Zenith skill at the fewest Zenith points that give it), one chip per
  level labelled by what its name adds ("Large 25" for Attack Up Large; the whole name and points in its label), a
  name search over trees and level names (it looks in every category), its own scroll. One level per tree; Tech trees
  of another weapon class are left out; thresholds of 1000 and more (the game's Zenith markers for Reflect+3 and
  Encourage+2) are not offered.
- **Right**: the sets found, 12 cards at a time ("Show more"), sortable by best match (the engine's order), defence,
  free slots and extra skills. Each card: rank, defence, free slots, "All N skills" or "Misses X" (the engine's
  `missing`), resistances; the pieces on a dark panel in their rarity colours (the client's equipment colours) with
  level and decorations; a bar per wanted skill (points / needed, the calculator's; an automatic or Road gem skill
  of the tree is a real active skill and stands for its level's points, so automatic Focus+2 meets a wanted Focus+1
  with 20 / 10, as the engine's `meets`); the other skills; Load into
  builder and Compare (up to three beside the builder's set). On each armour piece "Keep" fixes it and × leaves it
  out, a decoration's chip leaves it out; each searches again at once.
- **Messages**: a skill the engine cannot search (`stats.impossible`, e.g. a Tech skill of another class) or, when
  nothing met every skill (`stats.relaxed`), the skill(s) the results miss: "Nothing matches all N skills. X blocks
  it" with "Search without X". No result at all: "Nothing gives X with these filters" (one skill) or "No set reaches
  these N skills ..." (", not even with one of them left out" only when the engine searched again without each,
  `stats.relaxed`), with what to try; said only when the search tried every set (`stats.complete`, not
  `truncated`). The page sets no time limit (owner, 18 Dec 2026): while it runs it shows how many sets it found,
  how many it checked and the time (no "% tried": the share of the walk said nothing about the time left, see "Long
  lists"), in the last phase "Checking decorations for N sets the skill limit refused at first: M done" with the
  bar at M of N, with a Stop button, and from 0.6 s on the best sets so far as cards ("Best N sets so
  far", "Still searching", no verdict; the worker's `partial`). A stopped search says its list is partial ("You stopped the search
  ...") and makes no "no set" claim; so does one with sets it could not rule in or out (`stats.unsettled`, see
  "Exhaustive search"). Caps said plainly: 50 results shown when the engine found more, the engine's notes.

Every result is recalculated with `ArmorCalc.compute` for what the cards show; each card carries its set in
`data-set` (the `#s=` code). Without the worker file the tab says the search is not on the site and searches nothing.

The Your set tab's empty set opens on "Start a set": build piece by piece (Choose a weapon class opens the class tiles) or Find sets
for skills, with one-skill searches for six common skills (Attack Up Large, Critical Eye +3, Razor Sharp +1,
Evasion+2, Guard+1, Health+30) that open Find sets and search.

Messages (the interface agreed with the armor-search lane):

| Direction | Message |
|---|---|
| page to worker | `{type: "search", query}`; `{type: "cancel"}` to stop (the page ends the worker at once) |
| worker to page | `{type: "progress", done, total}` ... and `{type: "partial", result}` (the best sets so far, same shape, `partial: true`) ..., then `{type: "done", result: {results: [{set, skills, extraSkills, defence, res, freeSlots, score, met, missing}], stats, truncated}}`; `{type: "error", message}` is shown as it is |

`query`: `wanted: [{skill, level, tree}]` (skill = the skill id of the level picked, level = its points threshold,
always 10 or more so the engine reads it as points, tree = its tree; a Zenith skill is `{zenith, level}`: its id and
Zenith points; on the page its keys are `"z" + id` and `"z" + group`), `weaponClass` (null = any), `weaponId` (0 unless
the builder's weapon is kept), `gender` (`""`, `male`, `female`), `hunterType` (`blade`, `gunner`, `any`), `rankMax`
(`{band, gr, gsr}` or null), `ownedOnly`, `owned` (the character's `/builder` import when one is loaded, else null),
`allowZenith`, `allowTowerDecos`, `fixed` (`{slot: id}` of the pieces kept), `fixedCuffs` (item ids of the cuffs kept,
in every result before the ones the search adds; one that does not fit beside the earlier ones is left out with a
note), `exclude` (`"slot:id"` of pieces and
`"item:id"` of decorations left out), `maxResults` 50 (no `timeLimitMs`). The cards take each result's `set` and
`missing` and show what the calculator gives for the set (defence, free slots, skills), so they agree with the
builder and the compare table.

Checks: `dev/check-set-builder.js` runs Find sets against the stand-in (the query, cards, compare in its modal, load,
cancel, no engine) and then against the real worker at 1600 and 390 px: Attack Up Large + Razor Sharp +1 + Evasion+2 for a Long
Sword and Attack Up Large for a Bow, each card confirmed by the calculator; sort, Show more, Keep and × on a card;
Power Sword+3 added blocks the search, every card misses it, "Search without" it finds full sets; HR100-299 (no G-rank,
GX, Zenith or rarity 8+ piece, no G-rank decoration, no cuff); the Zenith category and Skill Slots Up+2, lit in every
card; the counts apart ("3 of 19 skills · Zenith 0 of 7"), the reported Zenith list refused pick by pick with the
reason, and 15 skills with a Tech skill (Skill Slots Up+2) giving confirmed cards with their own limit; the player's kept set
(Divine Caduceus, five ZX pieces) with Keep on Skill Slots Up PZ1 ("Skill Slots Up+4 ... 1 from the kept cuff",
"Zenith 7 of 7") and Tonfa・S. Attack (Tonfa Tech "1 of 20 skills", a Long Sword Tech skill "of 19"), every card
wearing both, and un-keep giving the cuffs back to the search. `dev/check-armor-search.js` "kept cuffs" checks the
engine: kept cuffs first in every result, their Zenith source and the room they leave, a Hiden cuff's slot, cuffs that
cannot be kept together left out with a note. The list part checks skill names as the search, G-rank rows per rank and "What I can get";
`dev/check-set-builder-mine.js` checks that a character ticks it and fills the rank.

## Rank needed to craft

hvmhfz_re part 200 (its `docs/armor-builder.md` "Rank needed to craft", `data/armor_craft_rank.json`) decoded the
rank at which the smithy offers every armour piece and weapon. `dev/make-armor-data.py` adds it as each piece's
`craft` (the last field of `data/armor/<slot>.json`) and per weapon in `data/armor/weapon-craft.json`: 0 = never
offered (event, transmog-only, unused), else `[rank "hr"|"gr", value, band 1-7, how, (GSR class, GSR level)]`; `how`
r rank, m materials, o open, g GSR gate, u upgraded from a piece of that rank, U an upgrade raised to where its
upgrade materials can be obtained (see "Upgraded pieces"). `index.json` `rank` holds the HR bands (HR1, HR2-30, HR31-50, HR51-99, HR100-299, HR300-998, HR999) and the GSR classes' names.

The rule (hvmhfz_re "Site filter"), in `js/armor-rank.js` for the lists, Find sets and the search engine: a hunter
with HR band b (G Rank = band 7) and GR g reaches a piece when it is `hr` with band <= b or `gr` with value <= g; a
GSR gate also needs the GSR (one number for every class: the page does not know a hunter's GSR per class).

- **"What I can get"** (the list filters and Find sets, one state; player request 16 Nov): only what players can get, at
  the hunter's rank. A loaded character ticks it the first time and fills the band and GR from its HR and GR
  (ticking it again refills them); without one it uses the rank picked. Unticking it clears the rank to Any;
  unticking "Only what players can get" or picking Any unticks it. It is not "Only what I own" (the character's boxes).
- **List filters** "Rank (up to)" (the builder's Filters, in the modal): band chips (Any, HR1 ... HR300-998, HR999 / G Rank), GR, GSR. Any = no filter.
  A GR above 0 picks the G Rank band. Find sets shows the same controls (one state), folded under "What I can get"
  below the gear tiers (`#sb-find-rank`, its line says the rank; opened or not it stays as the player left it while
  the page is open). A loaded character fills the
  band and GR when no rank is set (its shown HR's band: an HR30 hunter past the HR31 Urgent gets band 2, one band
  low).
- **Lists**: armour and weapon rows outside the rank are left out, except what the loaded character owns; a Rank
  column says "HR band 5", "GR 100", "GSR 300 Long Sword" (its tooltip: the band's HRs and how the smithy lists it),
  sortable. A GSR row is marked while no GSR is given.
- **Find sets**: the query's `rankMax`; a result card with a GSR piece says what it needs while no GSR is given.
- Upgrades read no rank in the client (only material conditions), so hvmhfz_re gives an upgraded piece the band of
  the piece its line starts from; the site raises it by its upgrade materials ("Upgraded pieces" below). A G-rank
  or Zenith upgrade the data still puts below its menu's need (6,016 obtainable G-rank pieces carried an HR band
  before that rule, e.g. Barioth GX Helm; Zenith lines upgraded with armour spheres come out at GR 1) gets it from
  `ArmorRank.pieceCraft` (page and engine): **GR 1** (how `G`) for pieces with the client's G-rank flag (`limitKind`
  bit 0) or rarity 8 and up (no HR armour is rarer than 7) at an HR band, and **GR 200** for Zenith pieces
  (`limitKind` bit 1, or rarity 12 at an HR band; how `Z`; the Zenith menu's own need). Before this an HR299 search
  returned GX pieces (player report, 16 Nov). A GSR gate also needs G Rank.
- Decorations and cuffs: `ArmorRank.itemFits`, in the lists and the engine. An HR hunter (a band, no GR) gets only what
  can be had here up to that band ("Decorations before G Rank" below; until 26 Dec 2026 it went by the name); a hunter
  below GR 50 no G cuffs (the client's flag, `gCuff`; 930 S and 1,061 P cuffs need no G Rank: `hvmhfz_re` part 360);
  what the character owns still counts with a typed rank.

## Upgraded pieces

Owner's rule (29 Nov 2026), after a player report (17 Nov: an HR31-50 search returned Risaaza HS, Eguiene HS,
Rodokuru HS and Gravios LX, HR100 upgrades of HR1 / HR2-30 lines): an upgraded piece (hvmhfz_re how `upgrade`, no
create row) needs the lowest rank at which **all** its upgrade materials can be obtained on our server, along the
whole chain from its base piece (the one made from scratch) to it, and never less than the base piece's rank.
`dev/armor_upgrade_rank.py`, run by `dev/make-armor-data.py`, writes that rank as the piece's `craft` with how `U`
(the value is the HR or GR the hardest material needs) when it is a higher band or GR than hvmhfz_re's; otherwise
the piece keeps hvmhfz_re's rank.

**To review it:** `dev/armor-upgrade-rank.tsv` has one row per deciding material (the chain's material with the
highest rank): its rank, the source that gives it that rank, how many pieces it raised and from which bands, one
example; then "To check in game" (below). `python3 dev/armor_upgrade_rank.py --why "<piece name>"` (or `head:2574`)
prints one piece's chain, every material's rank and source, and the result.

- **Steps**: the upgrade rows of `data/equipment/<slot>/` (`["u", from piece, [[item, qty]], zenny]`). A piece with
  several upgrade rows takes the cheapest path.
- **A material's rank** = the lowest rank of any of its sources that has one, from `data/items/<id>.json`
  (sources-auto's live snapshot), with our server's values:
  - a reward of a quest players can start (`offered`), or gathering or fishing in one: the quest's requirement
    (`data/quests.json` `rankNeed`, which holds Hunsterverse's values, e.g. Zenith quests at GR 300 and GRP quests
    at GR 900; none = HR 1). G-rank, Zenith and Hunting Road / Sky Corridor quests (class 7, 9, 8) and quests listed
    only at the G Rank or H.Road/Sky Corridor counter (`data/quest-where.json`) need at least GR 1;
  - a monster drop (`where` "monster": the monster and the quest class whose drop table gives it): the lowest such
    quest players can start of that class with the monster among its large monsters (`data/quest-ranks.json`),
    else the lowest quest of that class;
  - a shop row: its rank gate (`HR299`, `GR500`, ...; the store level "gate 6/7/8" is not a rank and is not read).
    The Hunting Road shop also needs GR 1, since Road points come only from the Road, which opens with G Rank
    (hvmhfz_re `docs/progression.md`); the zenny, Frontier point, GCP and Diva coin shops sell from HR 1;
  - the Sky Corridor's treasure and present box: GR 1 (the Tower opens with G Rank too). Road and Sky floors and
    Tower Rank are not ranks and are not read.
  - Events, gacha, crafting (combining, the Combiner, the Tower smithy), exchanges and NPC gifts carry no rank in
    the data and do not count. A material with no counted source does not raise the piece (its base piece's rank
    stays) and is listed in `dev/armor-upgrade-unknown.tsv` (27 items on 29 Nov: mostly the event pack tickets of
    campaign 1003 and unreleased items).
  - **Decision (30 Nov):** the Road shop counts at its gate (at least GR 1), like every shop. Events, gacha and
    exchanges are luck- or time-limited, so they never lower a material below a quest, drop or shop source (a
    hunter cannot plan a set on them); a material whose only sources are these counts as available at any rank:
    it does not raise the piece.
- **Zenny-only upgrades keep their base piece's rank** (lead, 30 Nov; no rarity guess): 11,573 of the client's armour
  upgrade rows take no material (zenny only, or nothing: colour swaps and the "U", "S", "Soul", "F" lines), so 7,686
  obtainable upgraded pieces (of 29,461) have no material with a ranked source along the whole chain; 1,805 of them
  are G-rank or Zenith pieces (`pieceCraft`). The decoded recipe is the best evidence we have: Golden Moon Helm's
  only make row is `["u", 25, [], 50000]`, an upgrade from Rathian Helm (HR 8) for 50,000 z and nothing else, so on
  our server it can be made at the Rathian Helm's rank, and a rank from its rarity would hide pieces players can
  really make. These keep their base piece's rank because the game's upgrade row takes only zenny.
- **To check in game:** `dev/armor-upgrade-rank.tsv` lists the 1,050 obtainable HR ones that are rarer than their
  chain's base piece (e.g. Golden Moon Helm, rarity 7 from the rarity 4 Rathian Helm), the 663 that sit below the
  usual HR band of their rarity first (the median band of the smithy's from-scratch pieces: rarity 4-5 HR2-30, 6
  HR31-50, 7 HR100-299), and names the two quickest to verify at the smithy (on 30 Nov: Hunter's U Arms from
  Hunter's Arms, HR1, 850 z; Gold Lune Arms from Rathian Arms, HR 8, 50,000 z, the arms of Golden Moon Helm's line).
- Ranks compare as HR bands 1-7, then GR: HR n is the band whose cap reaches n (HR 31 = HR31-50, HR 100 =
  HR100-299), GR n comes after HR999.
- **Result on 30 Nov** (obtainable pieces, rank the lists and Find sets use, after `pieceCraft`, against hvmhfz_re's
  ranks): 6,062 pieces moved up, none down (the same data as on 29 Nov). Risaaza HS (Netcafe Token, Road shop only) now needs GR 1; Eguiene HS (Peach Festi Memory,
  F.Wyvern Broth), Rodokuru HS (Fermium Note, F.Wyvern Bone) and Gravios LX (F.Wyvern Hardtail) need HR100-299
  (HR 100 quests and HR100+ drops). Zenith upgrades moved from GR 200 to GR 300 (our Zenith quests). `dev/check-set-builder.js` checks the four reported pieces with their band and deciding
  material (through `--why`), two zenny-only upgrades that keep their base piece's rank (Golden Moon Helm, rarer than
  its base, and the colour swap Rath Soul Helm), a few pieces that must not move, and that
  every piece keeps hvmhfz_re's rank except upgrades, which only go up.

## Athena round (20 Dec 2026, players' bug and feature threads)

Bug thread "Possible set in set searcher got no results" (Fred, Powerghost, 18-20 Dec) and feature thread "Make set
searcher work like Athena's armour set search". What changed and why:

- **Zenith skills lit another way.** A Zenith skill that needs a tree (Earplugs Up: Hearing) is lit by any listed
  skill of that tree *or one that includes a skill of it* (`ArmorRules.zenithLit`, `rules.json` `skill_includes`:
  Unaffected (Three Worlds) lights Earplugs Up, Quake Res Up and Wind Res Up; Fortification+2 lights Guard Up). The
  search always added the needed tree's lowest skill as an implicit want, so it asked one skill (and its points) too
  many: Powerghost's lists showed fewer free slots than they have, community set 2 (Lance, 15 skills) was refused as
  "16 skills, Skill Slots Up+3", and Fred's list with Unaffected left out found nothing. Now: no implicit want when a
  wanted skill lights it at its level and every higher one; otherwise every way to light it (`lightWays`: per tree
  the lowest level from which every level lights it) is a pass of its own into one result list (`wantedWays`,
  combinations that end up alike once). The relaxed passes (nothing meets every skill) aim for the needed tree only
  (a partial list; the calculator still decides).
- **Weapon slots** (query `weaponSlots`, page Filters, 3 by default): before, a weapon not kept added no slots.
- **Unreachable skills** (`stats.unreachable`, `[{skill, tree, need, most, implicit}]`): a wanted skill whose upper
  bound (best piece per slot with every slot full of the best decoration per slot, rounded up, the weapon slots, kept
  cuffs and the best free cuffs) is below its need. No main pass runs; the relaxed passes run only without that skill
  (none when two or more are unreachable). The page says "X blocks it: these filters give it at most N of the M
  points it needs".
- **Ranks**: ZP pieces (armour-sphere lines, how `U`: their materials first at GR 1) keep the data's rank instead of
  GR 200 (Powerghost: "ZP ... doesn't have GR requirements"; upgrades read no rank in the client); other Zenith pieces
  still need GR 200. G-rank decorations named "G ..." (50, e.g. G Attack・Realms: Road shop, G-rank quests) need G Rank
  like "... G" / "GX" ones (`ArmorRank.gItem`).
- **Gear tiers** (`ArmorRank.tier`, `TIERS`), from the data, not by hand: Sky Corridor by its flag; G-rank and Zenith
  pieces by the series mark in the game's piece name (G, GF, GX, GP, Z, ZF, ZY, ZX, ZP); other G-rank pieces (flag,
  rarity 8+, GS) "G"; the rest by the smithy's rank band (`pieceCraft`): 1-2 Low, 3-4 High, 5 HR5 (Exotic is HR100+
  too), 6-7 HR6 (and HR-type pieces made only in G Rank). Counts on 20 Dec (obtainable pieces, five slots): Low
  13,600, High 1,600, HR5 3,183, HR6 2,958, G 5,365, GF 2,629, GX 2,589, GP 2,458, Z/ZF/ZY/ZX 442 each, ZP 1,730,
  Sky Corridor 420. A zenny-only upgrade keeps its base piece's band, so some rarity 7 HS lines are Low. ZF and ZY stay
  apart (each its own series in the data). The page's chips: from All, a tap means "only this tier"; then taps add or
  remove tiers; none on refuses to search. In Find sets they are the main tier choice, shown before "What I can get"
  and its folded rank row (owner, 22 Dec 2026, question 1 of `docs/set-builder-open-items-2026-12-22.md`).
- **Decoration sources** (`dev/make-deco-sources.py`): Raviente (40: refined from Raviente armour, or named so),
  Festival (96: every recipe needs a Hunter Festival prize material), Road shop only (363). The data has no mark for
  "Musou" decorations; since 22 Dec a rule finds them (see "Decorations and cuffs the sets may use" below).
- **More skills that fit** (`ArmorSearch.moreSkills(query, set)`, worker message `more`): for one result, per other
  tree the cheapest addition (fewest slots, then cuffs; at most 4 items) of decorations in its free slots (pieces, the
  kept or "any" weapon) and cuffs in its free cuff room that turns the tree's first skill on with every wanted skill
  still met, checked by the calculator; Tech skills only with a weapon class. The page shows them in a modal (a
  helper worker, not the search's); Load with it loads after the modal closed (the modal's history entry, then the
  address). Athena's MH3U "extra skills" sort and "related skills" are the nearest; this one is per set.
- **Page**: the category tabs narrow a typed word's matches (a new word goes back to All; each tab shows its count);
  a wanted skill added or removed while a search runs, or after sets show, ends the search and starts a new one 0.7 s
  later (several taps make one search); no skill left clears the results. Sorts: resistances (the five added up),
  lowest rarity (the pieces' rarities added up). A card's weapon line: "Any Long Sword with 3 slots" and its
  decorations; Load into builder names them in the note (the builder needs a weapon to hold them).

**Proof** (`node dev/check-armor-search-proof.js worlds` in two halves with `CASE=0,1,2,3,4,5` and
`CASE=6,7,8,9,10,11,12`, about 9 and 12 minutes; `lists`, about 1 minute; `long`, about 2 minutes: "Long lists"): 12 small worlds cut around the reported lists
(Powerghost's 13 and 14 skills, Fred's 14 with five kept Zenith pieces, with weapon slots, GP only, Z only, sources
left out, HR5, a Lance with a kept Zenith weapon): the engine's top 6 equals the brute force's (every piece
combination, every decoration multiset and cuff pair, judged by `ArmorCalc.compute` only), and per world one wanted
skill fewer, 3 weapon slots and every tier never lose a set (223 checks). On the full data the reported lists in
pairs are monotone (13, +Vampirism, +Thunder Clad, +both: every list complete) and both community sets' own skills
with their weapon kept give a set at least as good (Lance 2205/2 free against its 2205/0; Road Comfort 2205/4
against 2120/3; these 20-21 skill lists took 35 s and 200 s and left 45 and 173 sets unsettled; since 22 Dec 7.5 s and
21-29 s, complete: "Long lists").

Timings (node, dev VM; before = 19 Dec engine; after = this one, 0 weapon slots like before, then 3):

| Case | Before | After, 0 slots | After, 3 slots |
|---|---|---|---|
| 9072 (13 skills) | 14.5 s, best 2214 free 4 | 6.5 s, free 7 | 7.1 s, free 10 |
| 9073 +Vampirism (14) | 16.1 s, free 3 | 9.2 s, free 6 | 9.8 s, free 9 |
| 9075 +Thunder Clad (14) | 19.9 s, free 3 | 9.0 s, free 6 | 9.4 s, free 9 |
| 9074 +both (15) | 29.5 s, free 2 | 14.7 s, free 5 | 15.5 s, free 8 |
| 0586 kept five (14) | 1.1 s, free 0 | 0.3 s, free 5 | 0.35 s, free 8 |
| 3 skills (LS) | 0.53 s | 0.63 s | 0.77 s |
| 5 skills (LS) | 2.1 s | 2.0 s | 23-28 s (best 1934, free 0) |
| HR band 5 | 0.22 s | 0.23 s | 0.29 s |
| Bow, gunner, Tech | 0.37 s | 0.44 s | 0.53 s |
| page: LS AuL+Razor+Evasion | 0.62 s | 0.57 s | 0.72 s |
| page: Bow AuL | 0.72 s | 0.82 s | 0.92 s |

Slow with weapon slots: short lists that decorations must fill almost alone (Health+50, Attack Up Very Large, Razor
Sharp +1, Evasion+1, with or without Guard+2): 1-2 s with 0 weapon slots, 15-28 s with 3. The extra 3-slot bin makes
the LP bound loose by one slot (e.g. 40 and 44 points missing, six 3-slot bins: the LP says 17-18 slots, a real fill
needs 19), so about a million class combinations pass it and have no fill. A leaf now first asks the fill cache
(`filler.known`, `stats.knownCut`: the same totals and bins were filled before, exact): that skips the LP for 99% of
them (40 s to 25 s); the walk to them is what is left. A tighter integer bound would be the next step. (The real
cause was another: see "Short lists with weapon slots" below; they take 0.4 s now.)

Slow: a Z-only search (every Z piece of a slot has the same defence, so the top 50 has many ties to settle): Skill
Slots Up+2 and 3 skills 13.8 s (1.0 s with every tier).

### Short lists with weapon slots (20 Dec 2026, task `set-search-speed`)

The lead's brief: with 3 weapon slots (the page's default) "5 skills (LS)" took 23-28 s and the 4 skill list without
Guard+2 15 s; make them fast again without losing exactness, and show sets while a search runs.

- **The cause was an exactness bug**, older than weapon slots (the 19 Dec engine has it too): the decoration fill
  read every met wanted skill as exactly met (`miss` clamped at 0). Health 2 Deco gives 4 Health and takes 2
  Evasion, so a fill with nine of them had to buy back 18 Evasion even when the pieces gave more than the need, and
  even when an automatic skill (a GX piece's Evasion+2 or Guard+2) met the want whatever the points. Those sets
  looked one or more slots short; the best real ones (defence 2122 and 2100, against 1946 and 1934 found) never
  came up, so the worst kept result stayed low and the walk had to rule out about a million class combinations.
  Now `leaf()` passes the surplus as a negative `miss` (down to `fillTake`: the most any fill's decorations and
  cuffs can take from the column, so more surplus than that is one cache key). A want an automatic skill meets is
  a column of `BIG` points, so its surplus is always the most. The proof check's brute force (`ArmorCalc.compute`
  and the meets rule) agreed already; check `dev/check-armor-search.js` "surplus of a wanted skill" (five kept
  pieces with 3 Evasion over the need: 3 free slots, 2 before).
- **A second bound bug in the fill** (`makeFiller`, `quick`): a node reused its ancestors' LP dual points, valid
  only while the columns miss no more below; an item that takes points from a wanted column breaks that (the
  column misses more), so the bound could cut a fill that exists. Below such an item (`takes`) the older duals are
  no longer used (`NO_QUICK`).
- **Speed**: the leaf's LP bound is kept in the fill cache (`noteBound`: a repeated leaf needs no LP and adds no
  bank vector twice); the bank tries first the vector that cut last at that depth (and at a whole node); setup per
  search is about half (no memo Map for `reached`, `unreachable` in one pass per piece, the defence and slots of a
  piece at a level computed once per data, the k-dominance bitsets per value instead of per piece, the AND chain
  stopped when no beater is left).
- **Tried and left out**: a memo of the walk's subtrees by state (exact: the clamped points, the bins; "no
  completion above Y defence passes"). Before the fix it took "5 skills" from 24 s to 1.8 s; after it, it saved
  nothing on any list tried, so it is not in the engine (less code to keep exact).
- **Sets while it runs**: `job.partial()` (the kept list as results, `partial: true`, null when unchanged); the
  worker posts it as `{type: "partial", result}` from 0.6 s into a search, at most once a second; the page shows the
  cards as "Best N sets so far" with a "Still searching" note and no "no set" claim, redraws only the results panel,
  and the sets picked to compare follow their sets. Before, the page showed only the count until the end or Stop.

Timings (node, dev VM, each case the lower of two runs of the whole bench in one process; 19 Dec = engine
`b4e4f9e63`, which has no weapon slots; today = `eddb0f0ca` with 3 weapon slots; after = this engine with 3; best =
defence / free slots of the first set, every run complete):

| Case | 19 Dec | Today (3 slots) | After (3 slots) |
|---|---|---|---|
| 9072 (13 skills) | 13.27 s (2214/4) | 6.53 s (2214/10) | 6.08 s (2214/10) |
| 9073 +Vampirism (14) | 15.73 s (2214/3) | 9.13 s (2214/9) | 8.65 s (2214/9) |
| 9075 +Thunder Clad (14) | 19.74 s (2214/3) | 8.83 s (2214/9) | 8.46 s (2214/9) |
| 9074 +both (15) | 28.51 s (2214/2) | 14.62 s (2214/8) | 13.79 s (2214/8) |
| 3 skills (LS) | 0.41 s (2222/2) | 0.61 s (2222/5) | 0.27 s (2222/5) |
| 4 skills (LS) | 0.79 s (1926/1) | 14.53 s (1946/0) | 0.40 s (2122/0) |
| 5 skills (LS) | 2.00 s (1922/2) | 24.51 s (1934/0) | 0.41 s (2100/0) |
| HR band 5 | 0.24 s (953/2) | 0.28 s (953/5) | 0.12 s (953/5) |
| Bow, gunner, Tech | 0.39 s (2065/8) | 0.51 s (2065/11) | 0.23 s (2065/11) |
| page: LS AuL+Razor+Evasion | 0.50 s (2222/4) | 0.66 s (2222/7) | 0.31 s (2222/7) |
| page: Bow AuL | 0.62 s (2222/7) | 0.71 s (2222/10) | 0.57 s (2222/10) |
| 0586 kept five (14) | 1.14 s (2205/0) | 0.27 s (2205/8) | 0.05 s (2205/8) |

Still slow with 3 weapon slots (not in the bench; the same before this change): Lance, Guard+2, Health+50, Attack Up
Large, Razor Sharp +1 about 40 s and not complete (0.6 s with 0 slots): 154 sets the calculator refuses with their
cheapest fill (the skill limit), whose calculator-checked fill takes 6 million steps and leaves 71 unsettled
(`CHECKED_FILL_STEPS`); and Long Sword, Attack Up Very Large, Razor Sharp +1, Evasion+2, Guard+2, Critical Eye +3
5.5 s (0.65 s with 0). The 15 skill lists spend most of their time in the fill's LP (`dictSimplex`). (Since 22 Dec
the Lance list takes 3-4 s and is complete: "Long lists".)

### Long lists (22 Dec 2026, task `sb-search-long-lists`)

The lead's brief (`docs/set-builder-open-items-2026-12-22.md` A1, A2; owner, 22 Dec: "I really want this builder to
be finished up"): Fred's 18 skills (IMG_0594, 3 weapon slots) ran 229 s and ended with 227 sets "it could not rule in
or out", community set 1's 21 skills 204 s with 173; make them finish complete and exact, under about 30 s; the
progress line said "about 8% tried" at 5 s and "about 9%" at 96 s and moved every 5-15 s.

- **Where the time went** (node profile): 75% in the calculator-checked fill of the sets the calculator refuses
  with their cheapest fill (the skill limit), most of them hitting `CHECKED_FILL_STEPS`; 20% in the fill on points.
  An off-line MIP solver (HiGHS, used only to study the dumped sets, not shipped) showed the unsettled sets have no
  valid fill at all, and some "found" ones kept a fill with one or two slots more than the cheapest.
- **The skill limit's room, exactly per node** (`makeFiller` `allowAt`, `crowdFor` `ssuOpt` / `techOpt`): the most
  crowding skills (skills of other trees before the last wanted one, hvmhfz_re part 361) a set may have counted a
  free Skill Slots Up cuff. That cuff raises the limit only as the set's Zenith cuff (the first cuff with a Zenith
  skill), so not once another Zenith cuff is taken, nor while a Zenith column of another group still misses points
  (only that cuff can give them): Fred's list needs Wind / Quake / Earplugs from the cuff, so his sets may have no
  crowding skill at all, where the old bound allowed one. The same for a wanted Tech skill's place (a Hiden cuff of
  its tree).
- **The limit fill** (`makePass` `limitCheck`, `limitModes`, `limitFillFor`): a crowding tree has no skill when its
  total is from its negative skill's points + 1 to its first skill's - 1 (checked per tree to be one range). "No
  skill in tree j" is a row of the points fill: `makeFiller` / `makeLp` "packing" columns (points of both signs,
  any `miss`, kept in the LP while they can bind, with rounded copies: 9 points of room take four +2 decorations,
  not 4.5; a column can be switched off). Per limit mode (whether the fill's Zenith cuff is a Skill Slots Up one,
  whether a Hiden cuff gives the wanted Tech skill its place: a covering column each) at most `allow` crowding trees
  may have a skill. The fill with rows for the trees that must have none is a lower bound; when its answer leaves
  more trees with a skill than allowed, one of them, j, splits the fills: j has no skill (its row on), or j has
  one (counted, one fewer allowed; with none left every other tree gets its row). Each fill is in one branch, so
  the cheapest answer is the cheapest fill the counts allow; the calculator takes no other fill, so when it takes
  the answer it is the cheapest, and "none" is a proof. (If it refused the answer, or past 4,000 branches, the
  checked fill would decide: `stats.limitFallback`, 0 on every list tried.) The item list is reduced once
  (`reduceByPoints` over every column). Not with a kept Tower weapon or one with an automatic skill.
- **An LP with no fractional fill** (`makeLp` `rayProves`): the simplex stopping on an unbounded dual used to mean
  "no bound"; it is the proof that no fill exists, kept when the ray, checked against the rows rebuilt from the
  items, proves it (Farkas, with a margin over the float error for any fill within the room).
- **Refused sets last** (`refused`, `settleRefused`): a set the calculator refuses with its cheapest fill waits
  until its band is walked, then the waiting ones are settled best first (defence, then the free slots of the
  cheapest fill on points: the most any fill leaves) and passed over when they can no longer rank. The worst kept
  result is then near its final rank, so most are passed over or ruled out by the LP at the fill's root (Fred: 617
  refused at first, 472 passed over, 145 limit fills of which 130 prove none, 15 find a set).
- **The checked fill** (now only where the limit fill does not apply or gives up): after a refused fill only items that move a crowding
  tree with a skill toward none, or a cuff that raises the limit, are tried (any other item leaves those trees with
  their skills); reduced-cost fixing (below; only when every item meets the dual point); and the crowding the
  decorations still needed certainly add (`anticipated`: when every item that can still give a short wanted column
  also gives tree j points, j gets at least that).
- **The fill on points**: reduced-cost fixing (an item whose reduced cost at the node's LP dual is above the slots
  left over the bound is in no fill of the node: slots >= bound + sum(rc x)), and branching on the short column with
  the fewest items left (fail first; then the LP's price). On the 993 fills recorded from Fred's list: 53 s before,
  7 s after, the same answers.
- **Progress** (A2): the share of the walk's branches is no estimate of the time (the first branches take nearly
  all of it), so the page shows only exact counts: "Searching every set: N matching sets found so far, M sets checked,
  T s", then "Checking decorations for N sets the skill limit refused at first: M done; ..." with the bar at M of N
  (the walk's bar runs without a value). The engine reports from inside a long fill too (`tick`, every 256 nodes,
  at most every 100 ms): the longest gap on Fred's list is 0.5-0.9 s (Chromium: 0.46 s), was 5-15 s.

Timings (node, dev VM, before = engine `011a26da83`, after = this one; 3 weapon slots unless said; best =
defence / free slots of the first set):

| Case | Before | After |
|---|---|---|
| Fred 18 (IMG_0594) | 229 s, not complete (227 unsettled), 2214/4 | 26-31 s, complete, 2214/4 (Chromium worker 28 s) |
| Community set 1, 21 skills, its weapon kept (10 sets) | 204 s, not complete (173 unsettled), 2205/4 | 21-26 s, complete, 2205/4 |
| Community set 2, 20 skills, its weapon kept (10 sets) | 35 s, not complete (45 unsettled) | 7.5 s, complete, 2205/2 |
| Lance: Guard+2, Health+50, AuL, Razor Sharp +1 | 41 s, not complete (71 unsettled), 2218/0 | 3-4 s, complete, 2218/0 |
| Fred 18 with 0 weapon slots | 165 s, not complete (123 unsettled) | 22 s, complete, 2214/1 |
| Fred's first 13 + Skill Slots Up+1, Wind Res Up+1 | 421 s, not complete (383 unsettled) | 25 s, complete, 2222/3 |
| Fred's first 12 + his 4 Zenith skills (16) | 286 s, not complete (384 unsettled) | 93 s, complete, 2214/5 (the walk: 73,600 leaves) |
| 9072 (13 skills) | 7.2 s (2214/10) | 5.0 s (2214/10) |
| 9073 +Vampirism (14) | 9.3 s (2214/9) | 6.4 s (2214/9) |
| 9075 +Thunder Clad (14) | 8.8 s (2214/9) | 5.5 s (2214/9) |
| 9074 +both (15) | 15.5 s (2214/8) | 7.8 s (2214/8) |
| 3 skills (LS) | 0.64 s | 0.34 s |
| 4 skills (LS) | 0.59 s | 0.43 s |
| 5 skills (LS) | 0.55 s | 0.47 s |
| HR band 5 | 0.16 s | 0.23 s |
| Bow, gunner, Tech | 0.32 s | 0.31 s |
| page: LS AuL+Razor+Evasion | 0.67 s | 0.35 s |
| page: Bow AuL | 0.70 s | 0.54 s |
| 0586 kept five (14) | 0.08 s | 0.06 s |

(Short lists vary by +-30% between runs on the shared VM; the same lists with 0 weapon slots are the same or
faster too.) Bench: `node dev/bench-armor-search.js "0594" "community" "Lance"` (new cases). The 16-skill variant is
slow in the walk itself (bounds per class combination), not in the refused sets (7 s of it): the next step if such
lists matter.

Checks: `node dev/check-armor-search-proof.js long` (about 4 minutes): Fred's 18, community set 1 and the Lance list
end complete (no set unsettled), every result confirmed by the calculator; with the query's `crossCheck` (dev only)
every refused set the limit fill settles is settled again by the checked fill, the calculator in the loop: they
agree on all 297 where that one ends within its step cap (6 of Fred's go past it); on five lists the engine before
(`REF_ENGINE`, from git, no time limit) finishes, the top lists are the same. The worlds part has a Fred 18 world
(case 11, about 3 minutes): the engine's top 6 equals the brute force's (small worlds keep the results' own
decorations, so no set there is refused at first: the cross-check covers that path). `dev/check-set-builder.js`: the
progress shows no share, and the last phase's text and bar (the stand-in worker sends one such message).

## Decorations and cuffs the sets may use: one list (22 Dec 2026)

Owner, 22 Dec 2026: the filters had grown to three groups ("Allow", "Decorations", "Leave out") in which a tick meant
opposite things. They are one list now (`SOURCES` in `js/set-builder-find.js`): Raviente, Festival, Musou, Road shop,
Sky Corridor (Road gems), Weapon Tech, PZ cuffs (and White Fatalis since 26 Dec). **A tick always means "may be used" and all are ticked by default**,
so the default search is unchanged. An unticked one is in the page's `exSources` and goes out in `excludeSources`,
but `tower` is the engine's `allowTowerDecos: false`. The summary says "no Raviente, Musou decorations", "no Weapon
Tech", "no PZ cuffs"; a search that finds nothing suggests "tick more decorations and cuffs". "Only what I own" stands
apart ("Owned gear"). The "Zenith pieces" tick is gone (the page always sends `allowZenith: true`): the gear tiers
choose Zenith pieces. Every PZ cuff is also in the Road shop list, so unticking Road shop leaves them out too.

### Musou decorations, Weapon Tech, PZ cuffs (task `sb-deco-cuff-filters`)

Fred's requests, 22 Dec (feature thread "Make set searcher work like Athena's", 3 upvotes): "Only filter missing is
musou decos" ("Any decos that come from musous, like Elysium, Fonce, Rafan, Demonclad etc", "A lot of the ones from
the Event tab", so a set uses only decorations people at Z1 could also have), and "exclude weapon tech and PZ cuffs"
(sets kept suggesting an SnS S. Attack cuff). They are three more lists of `data/armor/deco-sources.json` (`musou`,
`tech`, `pz`, written by `dev/make-deco-sources.py`), left out by the engine exactly as the Raviente / Festival / Road
shop sources (its `itemCount`: no change to `js/armor-search.js`). Kept cuffs still count (as kept pieces do).

**Festival list fixed, 22 Dec 17:2x (player report, .itsfred 17:04 UTC: Festival decorations still came up with the
filter off).** The rule read only a decoration's own recipe, so a decoration that can also be refined from Festival
armour (all GX and GF lines: Roses, Strega, Higakure, Saint, Zindol, Lynx ...) had a "way without a Festival
material". It now follows the armour's recipes too (`piece_needs`, shared with the Musou rule): 96 -> 539.

**Update 22 Dec 16:4x: the player's series list counts too.** Fred's full list (15:59 UTC: "All decos from musous:
Elysium Demonclad Dojiclad Rafan Bonne Fonce Heruto Iroasu") is `MUSOU_SERIES` in `dev/make-deco-sources.py`: a
decoration whose name starts with one of these series is Musou by name, on top of the rule below. The rule alone
missed Bonne (its Freezing Iron comes from Musou quests 23648/23649, which are not offered here, and the Road shop)
and Heruto/Iroasu (their crest is also a reward of quest 55938, not a Musou quest). The list is 52 decorations now
(was 40: + Bonne BM/GN GX1-5, Heruto GX, Iroasu GX).

**Musou decorations: the rule** (from the data, not a hand list). A *Musou quest* is a quest of the client's category
"Musou" (`data/quests.json` `category`: 30 quests, all on the G Rank counter's Event Quests: Musou Nargacuga,
Elzelion, Bogabadorumu, Zerureusu, Zinogre, Guanzorumu, Deviljho, Pariapuria). A *Musou material* is an item no
monster drops, that at least one Musou quest rewards, that no other quest players can take on Hunsterverse rewards
(`data/quest-where.json` offered or unconfirmed: the old G★8 Exotic and Super Hard copies are not offered), and that
nothing else gives except the Road shop (it sells most late materials and has its own filter, so it is not counted
as a way out). A decoration is a *Musou decoration* when every way to get it needs a Musou material: a smithy recipe
with one, or refining a piece whose every recipe along its upgrade chain (`data/equipment`) needs one.

What the four named ones share: each is refined from a GX armour series (Demonclad Horn GX, Fonse GX Helm, Rapin GX
Helm, Elysi GX Helm ...) or made at the smithy from 3 of one material: Rending Iron (Musou Nargacuga), Ruination Iron
(Musou Elzelion), Blasting Fog Grass (Musou Bogabadorumu), Scarlet Light (Musou Zerureusu). Those four materials come
only from Musou quests (and the Road shop at 17,000 Road points), and the G armour of those series needs them.
The other Musou monsters' only-Musou materials (Oni True Iron, Demon Iron, Guild Symbol, the Zinogre "Guild Star",
coins) make armour (Onirin, Demon Tale, Ganeto, Chiru G ...) but no decoration. **Result: 40 decorations**, the 4
named series plus Dojiclad (the gunner side of Demonclad, same Rending Iron), BM and GN, GX1-5 each:
Demonclad BM GX1-5, Dojiclad GN GX1-5, Fonce BM GX1-5, Fonce GN GX1-5, Rafan BM GX1-5, Rafan GN GX1-5, Elysium BM
GX1-5, Elysium GN GX1-5. No cuff. Checked by eye: all 40 are refined Musou-monster GX decorations, no false
positive. Left out of the rule on purpose: the 10 White Fatalis GX decorations (refined from White Fatalis GX armour,
whose materials come from Hunsterverse's own "Road's Ancestral Challenger", category "Musou Quest", no Musou monster;
the decorations are also sold in the Road shop). Athena's Armor Set Search has no public decoration list to compare
with (the public MHF-Z set search on GitHub, `matthe815/mhfz-ass`, holds armour only).

**Weapon Tech** (the game's tree names "SnS Tech" ... "MS Tech", `rules.json` `rules.tech_trees`, 14 trees; the
page's "Weapon Tech" category): every obtainable decoration or cuff with positive points in one, **252**: the 140
Hiden cuffs ("SnS・S. Atk", "SnS・Issen" ..., cuff kind H, size 0) and 112 decorations ("SnS Hiden? White",
"SnS True? Red" ...). Armour pieces with Tech points (515 per slot, e.g. the Garnet / Amethyst lines) still count:
Fred asked about the items the search adds, and leaving those pieces out would cut far more than he asked.

**PZ cuffs**: P cuffs (cuff kind P) with a Zenith skill, **250** (all named "... PZn": Skill Slots Up PZ1, Assistance
Up PZ2 ...). The 26 SZ cuffs (S cuffs with a Zenith skill) stay.

Checks: `dev/make-deco-sources.py --check`; `dev/check-set-builder.js` (real worker, both widths): the seven
ticks are there and on, a Long Sword search for Skill Slots Up+1, Strong Attack+4, Issen+2 and LS Tech (Kaiden) has a
Musou decoration, a Tech item and a PZ cuff in its sets with all ticked, each one unticked alone sends its list in
`excludeSources`, is named in the summary and gives sets with none of its items (all wanted skills still met), and
all ticked again gives the same sets as before. In node the same list gives 50 sets, all 50 using each kind with all
ticked and none with each one unticked, every search complete (0.6-1.7 s).

### Decorations before G Rank (26 Dec 2026, task `sb-rank-decos`)

Player report (.itsfred, set searcher thread, 26 Dec 15:06 UTC): "when searching for low, high and HR5-6 sets [...] it
will suggest gx decos". Cause: the gear tiers only filtered the armour pieces; the engine's `itemCount` looked at the
typed rank and never at the tiers. So with no rank typed every tier search could use every decoration and cuff.

- **The rule**: when every chosen tier is before G Rank, the search adds only decorations and cuffs a hunter of the
  highest chosen tier can get here (`ArmorRank.tierHunter`: Low = up to HR30, High = HR99, HR5 = HR299, HR6 = HR999
  without G Rank). With a G Rank, Zenith or Sky Corridor tier among them, or no tier filter, nothing changes.
- **What a hunter can get** is worked out from our data, not from the name: `dev/make-deco-sources.py` `hr_bands()`
  writes `data/armor/deco-sources.json` `hr` = {HR band: [items]}; an item that is not listed needs G Rank. The rank is
  the lowest of all ways to get it: quests, drops and shop gates as `dev/armor_upgrade_rank.py` ranks materials (Road
  shop and Sky Corridor: GR 1), a recipe by its highest material (materials that are made themselves included, e.g. the
  SP β decorations through their SP α), refining armour GR 1 (the smithy's Refine G menu). A G cuff (the game's flag,
  GR 50) or an item with a Zenith skill is never listed. All smithy recipes of the client's second decoration list
  (0xb48) are GX ones and come out at GR 1.
- **A typed HR band uses the same rule** in the engine and in the Your set lists. It was by name before, so an HR hunter
  now loses what needs G Rank without saying so (the Hiden? / True? decorations at GR 500, 96 S cuffs, whatever
  is above the band) and gets the 20 "... G" ones the smithy makes from HR100-299 materials (Hermit G, Flute G ...).
- **May use** (26 Dec): Low 260 (116 decorations, 144 cuffs), High 533 (178 and 355), HR5 and HR6 717 (297 and 420;
  nothing is first had between HR300 and HR999), of 3,936 decorations and cuffs in all. Road gems: none before G Rank.
- **Rank unknown: 28**, left out before G Rank. The 10 Jess GX decorations: only the Diva GCP shop sells them (300 GCP)
  and its rows carry no rank, so an HR hunter may be able to buy them. They are GX ones, which the player asked not to
  see, like the 30 others that shop sells, which are G Rank by their other ways. The 18 Strong Attack / Issen /
  E.Weakness SA3-SA8 and Exploit SA8 cuffs: a material has no ranked source, and they are G cuffs anyway.
- **"Only what I own"** follows the tiers too, as the pieces do. Pieces and cuffs kept by hand and sets opened from a
  link are never changed.
- **No tick for G Rank decorations**: the tiers already do it, and the list of ticks is long enough. A line under the
  ticks says it while it applies.
- An old cached `deco-sources.json` without `hr` falls back to the names; the worker asks for the file with its own `?v=`.

**White Fatalis decorations** (same player: "filtering out White Fatty decos could also be nice"): an eighth tick, on by
default, source id `fatalis`: the 10 Wht Fatalis BM / GN GX1-5, refined from White Fatalis armour. Here the Road shop
sells each for **30,000 Road points from GR 1**, no floor needed (`data/items/14454.json` to `14463.json`), the same price
the player named.

Checks: `dev/check-armor-search.js` "decorations of the gear tiers" (the engine before, from git, against this one),
`dev/check-armor-search-proof.js` worlds 10, 13 and 14 (brute force with the rule), `dev/check-set-builder.js` (Low only).

## Armour levels at your rank (28 Dec 2026, task `set-search-rank`)

Player request 26 Dec 2026 (.itsfred): Low and High sets came out fully upgraded, with materials from HR100 and up.
With only gear before G Rank asked for, Find sets now has **Armour levels**: **At your rank** (default) or **Fully
upgraded** (as before). It shows with only Low, High, HR5 or HR6 ticked, or with an HR hunter's rank set; with any
G Rank tier and no such rank it is not there and nothing changes.

- **Band** (`ArmorRank.levelBand`): the last band of the highest tier ticked (Low HR2-30, High HR51-99, HR5 HR100-299,
  HR6 HR999), or the hunter's own band when lower.
- **Level** (`ArmorRank.levelAt`): the level-ups in order until one needs a material from a later band. A level changes
  defence and slots only; **skill points and resistances are the same at every level** (hvmhfz_re
  `docs/armor-builder.md` items 11 and 12).
- **Data** (`data/armor/level-ranks.json`): one character per level-up, `1`-`7` the HR band of its hardest material,
  `8` G Rank, `a`-`h` the same with a material whose rank is not known. A material's rank is the lowest of all its
  sources (`dev/armor_upgrade_rank.py`), with two stricter rules:
  1. Gathering counts only where a gathering point of the quest uses the drop list (`dev/quest-gathering.tsv`). The
     quest files also hold lists no point uses, and `hvmhfz_re` `tools/items/quest_snapshot.py` reads those too, so
     the item pages say True Armor Sphere can be mined at HR1. **Still to fix there:** the item pages' "gathered in",
     the upgraded pieces' ranks and `deco-sources.json` `hr` use that data. Fixing it moves ranks in every list.
  2. High Rank quests count from HR31 and HR100 quests from HR100, whatever their file says.
- **Unknown materials** are named on the card, never guessed. Today they are only in what a piece is made with (about
  507 obtainable HR pieces, e.g. BOF tickets); no obtainable HR piece has an unknown one in a level-up.
- **Kept pieces** follow the choice; **owned pieces** ("Only what I own") stay at the level owned.
- A card says why a piece is below its top level. The level is part of the set (`#s=`), so the builder, a link and a
  saved set keep it.
- If `level-ranks.json` does not load, the search uses top levels and says so in a note.

After a client patch or a shop, quest or recipe change: `python3 dev/make-level-ranks.py` (after `dev/make-levels-data.py`
and `dev/make-armor-data.py`); after changed quest files first `--extract`. Then `node dev/check-armor-search-levels.js`.

## Not built yet

Upgrade lines on this page (each piece links to its equipment page, which shows the line and materials).
d0t-execute's Frontier Set Searcher stays linked under the builder as another search.

## Skill search (phase 2b)

Pick the skills you want; the search finds armour sets that give them within the limits you set. `js/armor-search.js`
is the engine (no page code; node runs it), `js/armor-search-worker.js` runs it in a Web Worker so the page never
freezes. Every set it returns is checked by `ArmorCalc.compute` with the game's rules: no problem (gender, slots,
kinds), every wanted skill active (not dropped by the skill limit) and working with the weapon class.

**In a page**: `new Worker("/js/armor-search-worker.js")`, then post `{type: "search", query}`; it answers
`{type: "progress", done, total, found, kept, pass, passes, relaxed, without, ms, band, checked, phase, refusedDone,
refusedTotal}` at least once a second (`found` = matching sets so far, `checked` = sets checked, exact; `phase`
"walk", then "refused" while the sets the skill limit refused at first are settled, `refusedDone` of
`refusedTotal`; `done / total` = the share of the walk's branches, which the page no longer shows: "Long lists"), `{type: "partial", result}` (the best sets so
far as results, `partial: true`, `truncated`; from 0.6 s into a search, at most once a second and only when they
changed: `job.partial()` of `ArmorSearch.start`) and `{type: "done", result}` at the end.
`{type: "stop"}` ends the search and answers `done` with the sets found so far (`stats.stopped`, `truncated`: the
page says the list is partial and makes no "no set" claim); `{type: "cancel"}` drops it with no answer; a new
`search` also drops the old one. The worker loads
`data/armor/*.json`, `data/weapons/index.json` and the query's weapon class once (about 7 MB, 1 MB gzipped). When a
search cannot run (data did not load, unknown weapon, "only what I own" without an import) the answer is still
`done`, with no results and `stats.error`. **In node**: `ArmorSearch.setData({rules, index, pieces: {head, ...},
weaponTypes, weapons: {class: json}})` (or `loadData(getJson, query)`), then `ArmorSearch.search(query, onProgress)`.

Query (every field but `wanted` optional):

| Field | Meaning |
|---|---|
| `wanted: [{zenith, level}]` | A Zenith skill (`rules.json` `zenith.skills` id): met when the calculator lists it lit at that or a higher skill of its group. `level` 1-7 = Zenith points (default: the fewest that give it). Zenith points come from the weapon, the five pieces and the first cuff with one: the search picks Zenith pieces and SZ / PZ cuffs (all size 2, so one per set; part 360), and a kept weapon's points count. Wanted levels past what the allowed sources give (one Zenith skill per source, 1 level each for every obtainable one) are refused up front with the numbers: "takes the Zenith skills to 23 levels, and these filters allow 6 at most: one Zenith skill of 1 level per source (five pieces, one cuff)"; one group alone: "needs 7 Zenith levels, and the pieces and cuffs these filters allow give 6; keep a weapon with that Zenith skill for one more". A skill that needs a tree to be lit also aims for that tree's lowest positive skill (`stats.wanted` `implicit`, not counted as met or missing on its own). Impossible (`stats.impossible` `{zenith, problem}`): Guard Up / Reflect Up without a weapon that guards, Stylish Up without a blademaster weapon, Zenith pieces left out, a rank below GR 200 (then only a G cuff, from GR 50, gives one level), or the levels above. A result names a missed one as `"z" + id` in `missing` |
| `wanted: [{skill, level}]` | `skill` = a positive skill id (`rules.json` `skills`); met by it or a higher level of its tree. `level` (optional): 1-7 = the tree's n-th positive skill (1 = lowest), 10 or more = a points total (no positive skill needs fewer than 10 points). The higher of the two needs counts; two wanted skills of one tree become one. The skill limit (part 361): more than 12 normal skills (a wanted Tech skill that a Hiden cuff gives takes no slot; a Road gem's skill is outside the limit) need Skill Slots Up, an implicit Zenith want (13 skills +1 ... 19 skills +7; `stats.slotsUp` `{need, skills}`); more than 19 (20 with such a Tech skill) are refused ("makes 20 skills, and a set holds 19 at most ..."). 40 wanted at most are read. Unknown skills, negative skills and Tech skills of another weapon class come back in `stats.impossible` and the search returns nothing |
| `weaponClass`, `weaponId` | The set format's class (-1 or absent = none). `weaponId` 0 = any weapon of the class (no weapon slots used); a weapon with slots gets decorations; a Tower weapon gets Road gems (below) |
| `gender` | `"male"`, `"female"` or `""` (any): a hard rule |
| `hunterType` | `"blade"`, `"gunner"` or `"any"`: the pieces' blademaster / gunner marks, a list filter as on the page |
| `rankMax: {band, gr, gsr}` | The hunter's rank (`js/armor-rank.js`, "Rank needed to craft"): pieces the smithy does not offer at it are left out (with "only what I own" the owned pieces count whatever their rank); G-rank and Zenith upgrades of HR pieces need GR 1 / GR 200. `band` 1-7 (an older `{hr}` is turned into its band), 0 = no band; a `gr` means band 7. A band with no GR (an HR hunter): only decorations and cuffs of that rank ("Decorations before G Rank"), no GSR pieces. `gsr` null = GSR gates not checked |
| `ownedOnly`, `owned` | Only pieces in the character's equipment box (at the level owned) and decorations and cuffs it has (box, pouch, warehouse and set in gear; never more of one than it has). `owned` is the `/builder` import ("Character import" below) |
| `allowZenith` | false = no Zenith pieces, decorations or cuffs (default true) |
| `allowTowerDecos` | false = no Road gems on a Tower weapon (default true) |
| `fixed: {slot: id}` | That piece in that slot whatever the filters (id 0 = leave the slot empty) |
| `fixedCuffs: [id]` | Skill cuffs in every result whatever the filters, first and in this order; the search adds cuffs only in the places and size points they leave (part 360: 2 places, 2 size points, one Hiden cuff). Their points count from the start, the first one with a Zenith skill is the cuff Zenith source (a free SZ / PZ cuff then gives none), and a kept Hiden cuff is the only one whose Tech skill takes no slot. A cuff that does not fit beside the earlier ones, or is not a cuff, is left out with a note in `stats.notes` ("Kept cuff Skill Slots Up SZ needs 2 cuff slots, 0 left and was left out") |
| `exclude: [...]` | A number = that piece id in every slot; `"head:123"` = one slot's piece; `"item:5803"` = a decoration or cuff |
| `weaponSlots` | 0-3 (default 0): with no weapon kept, the decoration slots of the weapon the hunter will use (Athena's "weapon slots"). The set keeps weapon id 0 with those decorations; `ArmorCalc.compute` reads them as "any weapon with N slots" when its ctx has `anyWeaponSlots` (`ArmorCalc.anyWeapon`: no defence, no Zenith or automatic skill; inside a calculation its id is `ArmorCalc.ANY_WEAPON`). A kept weapon uses its own slots. The page sends 3 by default. A result opened in the builder keeps them (`anyWeaponSlots` in `js/set-builder.js`, 26 Dec 2026): they count, the weapon card shows them, and the weapon picked takes the ones that fit; such a set cannot be posted to Community Sets before a weapon is picked (the API refuses it) |
| `tiers` | Gear tier ids (`ArmorRank.TIERS`, below), null = all: pieces of other tiers are left out (kept pieces always count). Only tiers before G Rank: also the decorations, Road gems and cuffs such a hunter cannot get ("Decorations before G Rank") |
| `levels` | `"rank"` = with only tiers before G Rank, or an HR hunter's band, each piece counts at the level that rank can reach ("Armour levels at your rank"); anything else = the top level. The page sends `"rank"` by default |
| `excludeSources` | Decoration source ids of `data/armor/deco-sources.json` (`raviente`, `festival`, `road`, `musou`, `tech`, `pz`, `fatalis`): their decorations and cuffs are left out (owned ones too; kept cuffs still count) |
| `maxResults` | Default 50, at most 200 |
| `timeLimitMs` | None by default (owner, 18 Dec 2026: the search runs until every set is ruled in or out). Tests may set one: a search that hits it returns what it has with `truncated: true`, `stats.timedOut` |

Result: `{results: [...], stats, truncated}`. Each result: `set` (the set format above, `data` = the page's data
version), `skills` (the active skills as `ArmorCalc.compute` lists them, dropped ones left out), `extraSkills` (the
positive working ones of other trees), `defence` (pieces + weapon), `res` (`{fire, water, thunder, dragon, ice}`),
`freeSlots` (decoration slots left on the pieces and the weapon), `score` (one number in the ranking order, for
display), `met` (every wanted skill met), `missing` (wanted skill ids not met), `levels` (at a rank only: `{slot: {max,
why, band, items, make}}` for the pieces held below their top level and those with a material of unknown rank). `stats`: `ms`, `wanted` (each skill's
tree and points needed), `impossible`, `notes`, `relaxed`, `timedOut`, `gems` (Road gems chosen), `invalid` (sets
the calculator refused; always 0 unless the search has a bug), `levelBand` (the HR band the levels went by, 0 = top
levels) and per pass the pieces kept per slot, decorations
tried, nodes, sets "crowded" (below), checked and rejected (a pass cut by the time limit is listed too). `truncated` = the time limit was hit (or a decoration search gave up early),
so better sets may exist.

Ranking: all wanted skills met, then defence, free slots, fewer negative skills, more other skills (automatic ones
too). Pieces are used at their highest level, or the highest one the searched rank can reach ("Armour levels at your
rank"; the owned level with "only what I own"); only pieces players can get
(`obtainable`) unless owned.

How it works (the comment at the top of `js/armor-search.js` has the same in short):

1. **Pieces per slot**: the ones the query allows (gender, kind, Zenith, rank, owned, left out), at their highest
   (or owned) level. No piece is dropped just because another beats it: a beaten piece can still be in the top list
   (only k-dominance, below, drops pieces).
2. **Branch and bound** over piece classes per slot, then **decorations and cuffs** per set: see "Exhaustive
   search" below (since 19 Dec 2026; the old walk with its time limit is gone). Decorations are packed by slot size;
   cuffs: at most 2, their sizes within the 2 cuff points, one Hiden cuff (`hvmhfz_re` part 360; an HR hunter gets
   the cuffs that need no G Rank). Then `ArmorCalc.calc` decides: a set whose wanted skill is dropped by the skill
   limit, or does nothing with the weapon, is rejected, and the cheapest fill the calculator accepts is searched.
3. **SP decorations** (see "Rules") go only in the set's SP slots; the bounds count them only there.
4. **Tower weapon**: a wanted skill one Road gem reaches on its own takes a gem place (hardest skills first, as many
   as the weapon has gem places); Tower sigils are not chosen (they give no skill points).
5. **Nothing meets every skill**: it searches again without one wanted skill at a time
   and returns the best of those with `met: false` and `missing`.

Limits it accepts: the search picks no weapon, so a weapon's Zenith skill counts only when it is kept; automatic
skills are not aimed for (they show when a set has them, and count when they meet a want); a cuff is used at most
once per set.

Speed: see the table in "Exhaustive search" below.

Check: `NODE_PATH=/root/work/pw-tools/node_modules node dev/check-armor-search.js` (`BUDGET_MS`, default 3000, is the
node budget per search; `BROWSER_BUDGET_MS`, default 8000, the worker's with the data load).

### Exhaustive search (18-19 Dec 2026, task `sb-search-fix`)

A player report ("no results" for 14 skills, which was false: the old search stopped at 10 s) and the owner's
"the set search should take as long as needed to find every best possible combination" (18 Dec 2026) led to it.
The SP decoration rule itself shipped first on the old engine (task `sb-sp-ship`, see "Rules"); this engine keeps
it as it is.

- **Result**: the complete true top `maxResults` (default 50) under the page's ranking: all wanted met, defence,
  free slots, fewer negatives, more other skills, then piece and cuff ids, lowest first (a fixed order). "No set"
  is said only after every set was ruled in or out (`stats.complete`).
- **No time limit**: the page sends none; progress (`found`, `checked`, the phase, `ms`) shows live; Stop ends with
  the sets found so far, marked partial.
- **The walk** (`js/armor-search.js` `makePass`): pieces of a slot are grouped into classes that need the very same
  decorations (same wanted points, a column counted as met when the piece reaches the need whatever the rest
  gives, slots, SP, G / Zenith marks, Skill Slots Up). The walk goes over class combinations in defence bands (the
  10 defence below the best first, then wider bands while fewer than `maxResults` sets are found), so the best sets
  come first and the worst kept one bounds the rest. A branch is cut by:
  - per-column point ranges of the pieces left, the best decoration per slot and the cuffs;
  - a bank of dual vectors (from the leaves' LP, single columns, Zenith sources): for any prices y >= 0 a valid set
    has sum of g(piece) + weapon slots + cuffs >= y . need, which also bounds the free slots it can keep;
  - the skill limit (the most Skill Slots Up, G / Zenith pieces the rest can bring; pieces whose own skills before
    the last wanted tree certainly crowd it, whatever the fill's points);
  - k-dominance: a piece that `maxResults` others beat in every set is in no top set.
- **The fill** (`makeFiller`): an exact branch and bound for the fewest slots (then cuffs) with an LP lower bound
  (the LP relaxation with Chvatal-Gomory rows, solved as its dual by a small simplex; any dual point is a valid
  bound). Answers are cached (at most 20,000, then cleared: phone memory). When the calculator refuses a set's
  cheapest fill (the skill limit), the cheapest fill it accepts is searched. A column's surplus over its need counts
  (a negative `miss`, since 20 Dec: "Short lists with weapon slots").
- **One step cap remains**: that calculator-checked fill stops after 50,000 steps (`CHECKED_FILL_STEPS`), so the
  worker keeps hearing Stop. Such a set is counted in `stats.unsettled`; the result is then `complete: false` and
  the page says how many sets could not be ruled in or out and makes no "no set" claim. Since 22 Dec most such sets
  are settled by the limit fill instead ("Long lists"); no list in the checks or the bench hits the cap.
- **Checks**: `node dev/check-armor-search-brute.js`: 12 small worlds cut from the real data (SP pieces, an SP
  decoration, cuffs), searched by the engine and by brute force (every piece combination, every decoration and cuff
  fill, judged by `ArmorCalc.compute`); the top lists (defence / free slots) must be equal (about 2.5 minutes).
  `dev/check-armor-search.js` runs the players' 13 skills to the end (50 sets, best defence 2214). Timing tool:
  `node dev/bench-armor-search.js [case]`.

Measured (node on the dev VM, 4 shared CPUs; before = the old engine, 10 s limit, before the SP rule; after = this
engine, no limit, every case `complete`):

| Case | Before | After |
|---|---|---|
| 9072 (13 skills, Any) | 10 s limit, 50 (best 2205, free 1), not complete | 13.8 s, 50, best 2214 free 4 |
| 9073 (+Vampirism, 14) | 10 s limit, 0 | 16.6 s, 50, best 2214 free 3 |
| 9075 (+Thunder Clad, 14) | 10 s limit, 24 | 20.7 s, 50, best 2214 free 3 |
| 9074 (+both, 15) | 10 s limit, 35 | 29-35 s, 50, best 2214 free 2 |
| 0586 (five kept Zenith pieces, 14) | 0.25 s, 0 (relaxed) | 1.4 s, 1 set with all 14 skills (def 2205) |
| 3 skills (LS) | 0.12 s, 50 | 0.8 s, 50 |
| 5 skills (LS) | 0.14 s, 50 | 2.1 s, 50 |
| HR band 5 | 0.08 s | 0.4 s |
| Bow, gunner, Tech | 0.10 s | 0.6 s |
| page: LS AuL + Razor + Evasion | 0.13 s | 0.8 s |
| page: Bow AuL | 0.10 s | 0.9 s |

"Before" numbers count sets the game refuses (SP decorations in non-SP pieces), so they are not comparable.
Memory: node holds the data in about 180 MB; the 15 skill search peaks about 150 MB above that.

## Character import (phase 2, lane C)

Signed in, the builder's "Your character" panel loads one of the player's characters from the API (read-only; the
API never writes a save; only the account's own characters):

- **Character**: from `GET /api/account/characters`; the choice is kept in `localStorage` `hvmhfz.sb.char`.
  Picking one loads `GET /api/account/characters/{id}/builder` (the import: `hunting`, `town`, `mySets`, `owned`,
  `items`, `inEquipment`, `zenny`, `online`, `hasSave`; pieces are `[slot, id, level, [decorations], boxIndex]`,
  slot `melee`/`ranged`/armour slot, level null for weapons, id null for a My Set piece that left the box). The
  hunter's gender filter follows the character. "From the last save", Refresh asks again; when `online` the panel
  says changes since the last save are not shown yet.
- **Load**: the worn set (`hunting`), the town set, or a My Set (with its cuffs) replaces the set shown. A weapon's
  class comes from `data/weapons/ids.json`. Pieces that left the box leave their slot empty, and the page says so.
- **Only what I own**: every picker lists only what the character has: armour pieces from the equipment box (hint
  "yours: Lv N"; picking one takes that level), weapons of the class, decorations, Road gems, sigils and cuffs
  counted from the items (box + pouch + warehouse) and those set in equipment (hint "yours: 3 in boxes · 1 set in
  gear": set in other gear counts as in use). With a character loaded each piece shows "yours: Lv N" or "not
  yours", and each class its count of owned weapons.
- **Missing for this set**: "What am I missing?" posts the set to `POST .../builder/missing` and shows each piece's
  status and cheapest path (owned, level up, upgrade from an owned piece, craft, not craftable with its sources)
  with every step's materials and zenny; decorations, sigils and cuffs (need, in place, from boxes, in other gear,
  missing, the recipe or sources); materials (need, have, missing, sources; each links to `item.html?id=`); zenny
  with "Not complete" when the API's `zenny.complete` is false; the API's notes. When the set changes after a check
  the panel says to check again. Refusals are `{"error"}` and shown as they are.
- The body is the set format with two changes (`ArmorOwned.missingBody`): `data` = the first 12 hex digits of the
  page's `mhfdat.bin` SHA-256 (`data/armor/index.json` `source.mhfdatSha256`, the API's `dataVersion`), so the
  API's "made with game data ..." note is real; armour levels are capped at the piece's highest. A set with no
  weapon, piece or cuff is not sent.

Checks: `NODE_PATH=/root/work/pw-tools/node_modules node dev/check-set-builder-mine.js` (`SHOTS=<folder>` saves
pictures). It also checks that Find sets fills the rank from the character and sends the import with "Only what I
own". Its fake API answers with the DTO shapes of `builder/BuilderDtos.java` and refuses what
`BuilderSet.parse` refuses (a port in the check).

## Community sets (phase 3, lane D)

Players post a set from the Set builder; everyone can browse, filter and upvote; staff hide reported sets. Sets
show as soon as they are posted. The author's hunter name shows only if the player ticked it; a character's
inventory is never public. API side: the lead's work in `hvmhfz_rest_api` (`/api/public/armor-sets`,
`/api/account/armor-sets`, `/api/admin/armor-sets`, `/share/set/<id>`).

| File | What |
|---|---|
| `community-sets.html`, `js/community-sets.js` | Browse (filters in the address), one set (`?id=N`), "My sets" (edit details, delete, link back to the builder) |
| `js/community-api.js` | The sign-in token, one `request()` function, the options answer (bands, stages, limits; a fallback if the API is down), the account's characters, the sign-in link |
| `js/set-post-form.js` | The details form (title, notes, band, stage, character, "Show my hunter name"), used by the builder's post panel and by "My sets" edit |
| `js/set-builder.js`, `set-builder.html` (`#sb-post`) | "Post to Community Sets" panel under the editor; `&edit=<id>` in the address edits one of the player's sets |
| `js/admin-sets.js`, `admin.html` (`tab-sets`, `panel-sets`, `#sets`) | Admin tab: queue (Reported / Hidden / All), one set with reports and log, Hide, Unhide, Dismiss; badge = open reports |
| `css/community-sets.css` | Styles of all of the above (the builder and admin pages load it too) |
| `js/share.js` | The "Copy link" button on `community-sets.html?id=N` copies `https://api.hvmhfz.eclipseforge.xyz/share/set/N` |
| `dev/check-community-sets.js`, `dev/check-admin-sets.js` | Headless checks with a fake API (page, post form, admin tab) |

Address of the list: `community-sets.html?band=hr4&upTo=gr50&stage=zenith&weapon=7&skill=12&skill=40&match=all&sort=new&page=1`
(only non-default values are written; `page` counts from 0; bad values are dropped). A band and `upTo` do not combine
(choosing one clears the other). `?id=N` opens one set. `set-builder.html#s=<code>&edit=<id>` is the builder
editing set `<id>`.

What the page sends with a post: the current set normalized (`ArmorCalc.normalize`, `data` = the page's data
version) and `skills` = the active skill ids the calculator shows that work with the weapon (not idle, negative or
dropped skills). The character select is always sent (staff see which character posted); the name shows publicly only
with `showAuthor`. The band defaults from the character's rank (`SetPostForm.bandFor`), stage to Any.

Endpoints used (errors are `{"message"}`, shown as they are):

| Call | Used for |
|---|---|
| `GET /api/public/armor-sets/options` | bands, stages, `maxTitle` 60, `maxNotes` 1000, `maxReason` 300 (page falls back to built-in values) |
| `GET /api/public/armor-sets?band&upTo&stage&weapon&skill&match&sort&page&size=20` | the list; sent with the sign-in header when there is one so `voted` is right |
| `GET /api/public/armor-sets/{id}` | one set |
| `GET /api/account/armor-sets`, `POST`, `PUT /{id}`, `DELETE /{id}` | my sets, post, edit, delete |
| `GET /api/account/characters` | the character select |
| `PUT` / `DELETE /api/account/armor-sets/{id}/vote` | upvote, remove vote |
| `POST /api/account/armor-sets/{id}/report` | report with a reason |
| `GET /api/admin/armor-sets?status=reported\|hidden\|all&page&size=50`, `GET /{id}`, `POST /{id}/hide` (`{reason}`), `/unhide`, `/dismiss` | admin tab; tool key `sets`, actions `view` and `act` |

Names on a set's page come from `data/armor/` (pieces by slot, decorations and skills from `index.json`) and
`data/weapons/<type>.json`; weapon class names and slugs are fixed lists in `js/community-sets.js` (the classes of
the set format above). Titles, notes, author names and report reasons are only put in with `textContent`.
Signed out, vote, report and post show "Sign in to ..." links that come back to the page (`js/signin-next.js`).

Checks: `NODE_PATH=/root/work/pw-tools/node_modules node dev/check-community-sets.js` and `dev/check-admin-sets.js`;
`SHOTS=<folder>` on the first saves pictures.

## Sets of the progression guide (`dev/rank-sets.json`)

guide-frontier-progression.html has a "Sets for this rank" box at HR1, HR2, HR3 and HR5: 12 sets for hunters before
G Rank. One list holds them, `dev/rank-sets.json`; nothing about a set is typed into the page.

| Field | Meaning |
| --- | --- |
| `key`, `rank` | its name in the scripts and the section it stands in (`#hr3-sets` opens the box, `#set-hr3-bow` the set) |
| `name`, `for`, `show` | the card: its name, what it is for, its main skills (names as the calculator writes them) |
| `suits` | the weapon classes it works for |
| `title`, `notes`, `band`, `stage`, `set` | what is posted as a community set (limits: "Community sets" above) |
| `id` | its number on community-sets.html, `null` until it is posted |

`node dev/make-rank-sets.js` writes the boxes and stops when a set has a problem or does not give a skill of `show`;
`--check` compares only. After posting: `node dev/make-rank-sets.js --ids hr1-blade=12,hr2-guard=13,...` puts the numbers
in the list and "See the set" on the cards. `node dev/check-rank-sets.js` checks list and page.

Rules for a set in the list:

- Every piece, its level, every decoration and the weapon can be had here at the rank the set stands in, whole upgrade
  chain included: `craft` in data/armor, `js/armor-rank.js` for the level, dev/make-level-ranks.py's sources for the
  materials. Kushala F has two rows per piece: the one made by upgrading (HR 22, zenny only) is used, not the crafted
  one (HR 81).
- Low and High Rank pieces cost one Armor Sphere per level. Gogomoa F stops at level 4 before HR 100 (Heaven Armor
  Spheres).
- G decorations (Fencing G, Survivability G, Artisan 1 G, ...) are sold by the Hunting Road shop only, so by G Rank.
  Before that: Attack 4, Sharpness 2, Artisan, Guard 2, Precision and Loading Decos from the smithy.
- The sets are based on "PRE G PROGRESSION SETS" by dedsonic, and each set's notes say so. That document shows skills
  with Muscle Boost (Gou pieces raise some skills one level while health is high); the calculator does not add it, so
  the same set shows "Attack Up Large" here and "Attack Up (XL)" there.
