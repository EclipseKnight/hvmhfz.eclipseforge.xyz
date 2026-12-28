# Guide pictures with foreign text: what to edit, what to retake

Task `guide-images`, 11 Dec 2026. Owner (11 Dec 04:20): "all the guide images need to be translated to english, like edit them and translate to english or we need to know which we need to get new pics for".
Scope: the 289 pictures in `assets/guide/**` (used by `guide-frontier*.html`; Fist's 2022 guide). Every picture was read on a contact sheet by two helper agents (cheaper model); the OK pictures with text, all the RETAKE and the inconsistent EDIT calls were re-checked.
**Update 11 Dec 2026 (`guide-images-edit`):** the 74 EDIT rows were done: 61 edited in place (English over the foreign text, originals only in git history), 13 moved to RETAKE (S10) because a name could not be confirmed, the 7 DROP rows removed or replaced, and the Diva weapon chart (S9) left as it is. Final shot list for the owner: 70 RETAKE pictures, about 59 screenshots (S1 to S10). The tables below show the new status per row; the English drafts in the "English / what to do" column were readings of the pictures. Before/after pictures of every edit are in `/srv/devbot/.bot-logs/guide-images-edit/`.

**Update 27 Dec 2026 (`guide-pics-menus`):** 56 pictures are now **DRAWN**: our own client's window code (v1.52) run in an emulator and
painted with the game's pieces and font (hvmhfz_re `docs/guide-windows.md`), not mock-ups. The old menus with the guide author's own
labels do not match our client: those whose code could be run were redrawn, the others are RETAKE again and their captions say that the labels are the original
guide's. The numbers in the next table are those of 11 Dec; the totals per page and the shot list below it are of today.

## Summary (11 Dec 2026)

| Verdict | Pictures | Meaning |
|---|---|---|
| OK | 151 | no foreign text, or nothing worth changing |
| DONE (was EDIT) | 61 | English now over the foreign text, edited in place (same file name, size and format; includes the 3 samples and the 3 `card.webp` crops regenerated from their edited sources) |
| RETAKE | 70 | 57 as first listed (many foreign strings on a textured panel) plus 13 EDIT rows moved here on 11 Dec because a name could not be confirmed in our data or client (shot group S10); S9 (the Diva chart) is one of the 57 and was left as it is |
| DROPPED / replaced | 7 | 6 removed from the page and the disk (`premium-kit-list`, `step-up-lottery`, `server-tabs` were unused; `halk-training` and `pugi-farm-intro` figures taken off their pages; `mhsx2g-window`); `tools/card` replaced by a crop of our own set builder |
| **Total** | **289** | |

Key findings:

- **The foreign text is mostly Traditional Chinese, not Japanese.** The 2022 guide's screenshots come from the Taiwan client (`獵人珠情報`, `傳送給所在地`, `任務搜尋`). Japanese shows up only on the blue Tower weapon names, the Magnet Spike stat panel, a Zenith sigil label, the Road target card caption, the Loxxol list header and the third-party tools. Language counts over all 289: mixed 86, EN 85, none 63, ZH 48, JP 7.
- **141 pictures carry foreign text** (the rest are English, no text, or art). Many of them already have English added by the guide author next to the Chinese; for those, an edit is only removing the Chinese.
- **Our v1.44 client shows most of this in English** (the community client's `mhfpac`/`mhfinf`/`mhfdat` are English, armour/item/skill names and descriptions translated, served quests English; what is left Japanese is listed in `hvmhfz_re/docs/japanese-left.md`: ~113 weapon names, ~130 item names, a few small cells). So every RETAKE screen is expected to read in English; the per-group note below says where that is unknown.
- EDIT rows marked **†** contain item, skill, monster, armour or place names that do not map to our client's English directly (a Chinese name does not map to our Japanese-keyed translation tables). On 11 Dec each † name was looked up in the site data (`data/items`, `skills`, `weapons`, `armor`, monsters), in the guide pages and in hvmhfz_re's translation tables; the pictures where a name could not be confirmed were not edited and are in S10.
- 4 files are not used by any page: `quests-food/server-tabs`, `menus/subscription-npc-menu`, `basics/step-up-lottery`, `basics/premium-kit-list`.
- Some files are the same screen twice or crops of another picture (the site cards); fix the source and re-crop: see the notes in the tables (`card.webp` files).

### How the verdicts were decided

- **OK**: no foreign text; or only the logo; or tiny/unreadable background labels; or already English (many pictures already carry the guide author's English). Third-party Japanese pages that the text calls Japanese on purpose (`tools/ferias-armour-page`, 'before translation') are OK; `items/ferias-*-search` show Japanese/Chinese names as the data demonstrated and are OK.
- **EDIT**: at most about 8 foreign strings (or a list the English already sits beside), on a flat or simple panel, English known for each. Gem-board style: erase, re-render in the same font and colour.
- **RETAKE**: 9+ strings or paragraphs/lists on parchment or a scene, or names that need the client's own English. Retaking is faster and exact.
- **DROP**: duplicates, a screenshot of the guide's own text, unused files, and the third-party MHSX2G tool (our set builder replaces it).

## Totals per guide page (27 Dec 2026)

| Page (`guide-frontier-<x>.html`) | Pictures | OK | DONE (edited) | DRAWN | RETAKE | DROPPED / replaced |
|---|---|---|---|---|---|---|
| basics | 31 | 11 | 11 | 5 | 2 | 2 |
| guild | 17 | 4 | 9 | 0 | 4 | 0 |
| house | 22 | 9 | 7 | 2 | 3 | 1 |
| menus | 40 | 16 | 2 | 10 | 12 | 0 |
| items | 6 | 2 | 0 | 0 | 4 | 0 |
| item-box | 9 | 2 | 0 | 2 | 5 | 0 |
| weapons | 8 | 2 | 1 | 5 | 0 | 0 |
| armour | 15 | 1 | 4 | 9 | 1 | 0 |
| monsters | 2 | 2 | 0 | 0 | 0 | 0 |
| tools | 22 | 18 | 1 | 0 | 1 | 2 |
| hunter-rank | 15 | 2 | 6 | 4 | 2 | 1 |
| g-rank-start | 21 | 7 | 1 | 7 | 6 | 0 |
| g-rank | 16 | 6 | 1 | 4 | 5 | 0 |
| zenith | 2 | 2 | 0 | 0 | 0 | 0 |
| quests-food | 19 | 6 | 1 | 7 | 1 | 4 |
| events | 37 | 27 | 3 | 1 | 6 | 0 |
| hunters-road | 10 | 4 | 4 | 0 | 2 | 0 |
| **all** | 292 | 121 | 51 | 56 | 54 | 10 |

## Shot list for a player (27 Dec 2026)

Our English client, whole screen, any size; one screenshot per line, nothing open in front. Names of other players must not be visible.
The windows that our client's code draws for us (DRAWN) are not needed any more. One picture is no game screen and stays as it is:
`g-rank/diva-weapons` (a chart; our data has no list that matches it).

### A. Start menu (any town)

1. Status > Personal Status (your card), every page: name, courses, gear, skills, gem, hunts, records. Use a hunter with skills and a Caravan gem.
2. Options > Sound, and Options > Display (High Grade).
3. Item > confirm on an item: its small menu (Swap, Discard ...).
4. Hunter Navi: its first window, its menu, and the G Rank welcome page.

For: `basics/hunter-guide-window`, `menus/guild-card-page-1`, `menus/guild-card-page-2`, `menus/guild-card-page-3`, `menus/guild-card-page-4`, `menus/guild-card-page-5`, `menus/guild-card-page-6`, `menus/guild-card-page-7`, `menus/item-selected-menu`, `menus/rendering-options`, `menus/sound-options`, `g-rank-start/card`, `g-rank-start/gr-welcome-window`, `g-rank-start/hunter-guide-menu`

### B. Item box at home

1. Change Equipment > the armour box and the weapon box, each right after sorting.
2. Change Equipment > Edit Sets: one saved set with its decorations and skills.
3. Sell Items and Combine Box Items: their small menus.
4. Change Equipment > SR Settings (needs SR): the weapon list with a skill list open.

For: `item-box/combine-menu`, `item-box/gear-preset-view`, `item-box/sell-menu`, `item-box/sorted-armour`, `item-box/sorted-weapons`, `g-rank-start/sr-skill-menu`

### C. Smithy and the Master Felyne

1. Create Armor > a G Rank chest: the list with the materials, then press 1 (or the left stick) on a material so the box "where to get it" shows. Once on a gathered item, once on a monster item.
2. Create Deco > an SP gem: its window with the skill page.
3. Sigil Production: the recipe list, the filler materials, the result, and a sigil's own window.
4. Upgrade Weapon > a G Rank weapon: the upgrade with its chance.

For: `items/card`, `items/crafting-material-source`, `items/source-line-gathering`, `items/source-line-monster`, `armour/sp-gem-example`, `tools/sigil-result-tooltip`, `g-rank-start/sigil-recipe-list`, `g-rank/sigil-filler-materials`, `g-rank/sigil-recipes`, `g-rank/sigil-result`, `g-rank/upgrade-recipes`

### D. Clan

1. Clan reception: join or find a clan.
2. Clan Hall store, with the Poogie Crackers picked.
3. Treasure hunters: the quest list, and the reward basket after a hunt.
4. The list of priority monsters.

For: `guild/guild-join-menus`, `guild/guild-store-menu`, `guild/reward-basket`, `guild/treasure-retrieval-quest`, `hunter-rank/priority-monsters-list`, `g-rank-start/pugi-crackers-shop`

### E. Diva Hall

1. Choose a Prayer Gem, use the gems, a finished quest with song spheres, the sigil list with a Hunter Soul sigil, the Partnya board.

For: `events/activate-prayers`, `events/card`, `events/hunter-soul-sigil`, `events/partnyaa-board-souls`, `events/post-quest-spheres`, `events/prayer-gem-menu`

### F. Menus with dark arrows (people you talk to)

1. The bento cook, the Storage people, Receive Items, the Challenge guide, the Sky Corridor weapon Felyne, the Poogie manager and a Poogie, Partnya creation on the Pattern tab, the points at the end of a Road floor.

For: `basics/bento-menu`, `house/partnyaa-creation`, `house/pugi-manager-menu`, `house/pugi-menu`, `menus/receive-items-menu`, `menus/warehouse-menu`, `hunter-rank/challenge-npc-menu`, `quests-food/food-npc-menu`, `hunters-road/road-points-display`, `hunters-road/tower-weapon-cat-menu`

## EDIT notes (done 11 Dec 2026)

- 61 pictures edited in place with `/root/gie-tools/gie.py` (Pillow + OpenCV; a spec per picture in `/root/gie-tools/specs/`, originals in `/root/gie-tools/orig/`, none of it in the repo): foreign glyphs removed (flat fill on flat panels, inpainting or a clean patch on textured ones) and English drawn in DejaVu Sans / Nimbus Sans, original colour, numbers and values kept. Where the guide author's English already stood beside the Chinese, only the Chinese was removed. Same-screen twins got the same wording (`chat-filters-modes`, `key-bindings` / `control-bindings`, the two Rasta menus, the two Gou armour and two Inagami GX1 gem pictures). The three `card.webp` crops (`guild`, `armour`, `hunter-rank`) were regenerated from their edited sources.
- `quests-food/quest-search`: the sample lost the counts next to the labels; they are back as "(0/ 8)", "(0/ 2)", "(0/ 4)", "(0/ 3)" (the original showed "8)", "2)", "4)" and "0/ 3)"; the "0/" for the first three is read from the Flags line).
- Names used: item, weapon, armour, skill and monster names come from the site data and hvmhfz_re's tables (the per-picture sources are in `/root/gie-tools/report-*.tsv`). Plain UI words with no exact client string (Dash Mode, Kick, Investigate/Talk, Details, Time, Let Him Rest, Required Materials, the Leader / Hunting / Gathering / Carrying / Traps roles, [Refined Decoration], [Skill Tree: Skill Points]) are translations, not client strings; replace them if a retake shows the client's wording.
- Left as they were: the three Poogie names on `house/pugi-facility-board` (player-chosen names, still Chinese), the guide author's English next to the Gou tag and colour names (White Tiger etc., the client says Byakko, Genbu, Suzaku, Seiryu), "Lightning Res" (the client says Thunder Res).
- Wording the guide pages should follow: the client names skill 91 "Taijutsu" / "Kickboxing King" where `guide-frontier-armour` says "Martial Arts" (`armour/boost-skill-*`); the Inagami gem now reads "Elegance BM GX1" while the author's caption under `inagami-gx1-gem` still says "Inagami Blademaster GX1 Gem".
- `tools/mhsx2g-window` was removed (third-party Japanese program; the page text already points to our set builder). `tools/card.webp` is now a crop of our English /set-builder.html.
- Faint artefacts remain at 2x on the parchment and scene pictures (inpainting), the worst being `events/keoaruboru-armour` (a 35 px badge) and `guild/adventure-boat-effects`.

## Other pictures on the site

- Play, setup and FAQ pages (`play.html`, `faq.html`, the redirect guides): no screenshots, only the Hunsterverse logo and item/monster icons. Nothing to do.
- `assets/og/**` (244 social cards): generated by us, English only.
- Icons, badges, monster icons and brand art: out of scope. (The icon/badge art may carry Japanese; not checked.)

## Per page

Verdict cell: `EDIT (easy|medium)`, `EDIT†` = names to confirm, `RETAKE S#` = shot group above. "Language" is the foreign text: ZH Traditional Chinese, JP Japanese, mixed (foreign plus the author's English), EN, none. English drafts in the last column come from reading the picture; marked `?` where unsure.

### guide-frontier-basics.html (31: OK 11, DONE 11, DRAWN 5, RETAKE 2, DROPPED 2)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `basics/aoe-sigil-dome.webp` | guide-frontier-basics: Zenith Sigils | Snowy field with a translucent energy dome around hunters (AoE sigil) | none, none | OK |  |
| `basics/bento-menu.webp` | guide-frontier-basics: Lunchboxes and bentos | Bento NPC menu: Pack Bento, Buy Ingredients, Sell Items, Buy to Box, Use Bento … | EN, none | RETAKE F | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `basics/bento-quest-posting.webp` | guide-frontier-basics: Lunchboxes and bentos | Quest posting (recruit) screen with the bento line highlighted | mixed, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `basics/blue-tower-weapons.webp` | guide-frontier-basics: New Tower weapons | Six dark blue Tower weapons with Japanese names (Magnet Spike, SnS, DS, LS, GS,… | JP, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/card.webp` | database (card); guide-frontier (landing card); index (card) | Town map of the Mezeporta-like hub with small English labels | EN, none | OK |  |
| `basics/character-creation.webp` | guide-frontier-basics: Character creation | Character Creation screen, female hunter, menus on the left (tiny image) | none, few | OK |  |
| `basics/chat-filters-modes.webp` | guide-frontier-basics: Chat and gestures | Chat panel: filters list and send modes, English added next to ZH | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/chat-options.webp` | guide-frontier-basics: Options worth changing now | Chat Options screen, list of chat settings with on/off values | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `basics/daily-bonus-calendar.webp` | guide-frontier-basics: Daily Bonus | Daily Bonus calendar window with a Felyne and a grid of item rewards (tiny imag… | EN, none | OK |  |
| `basics/hardcore-toggle.webp` | guide-frontier-basics: Zerureusu weapon upgrades | Quest posting screen with Mode Switch set to HC, red English note | mixed, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `basics/hiden-cuff-materials.webp` | guide-frontier-basics: ZZ Update 1 | Table of Hiden materials for Basic/G/True cuffs (Souls, Ribbons, Merits) | EN, none | OK |  |
| `basics/hunter-guide-window.webp` | guide-frontier-basics: First login and settings | Hunter Navi window with task icons, instruction box and reward list | ZH, lots | RETAKE A | Hunter Navi window with task icons, instruction box and reward list |
| `basics/key-bindings.webp` | guide-frontier-basics: Options worth changing now | Key bindings screen with tabs and action/binding list | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/legendary-rasta-menu.webp` | guide-frontier-basics: Courses on the official servers | Legendary Rasta menu, English lines added under ZH | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/log-in-boost.webp` | guide-frontier-basics: Log In Boost | Log In Boost screen with weekly boxes, rewards and durations | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/magnet-marker-icons.webp` | guide-frontier-basics: Magnet Spike | Three Magnet Spike marker icons (red, white, blue) | none, none | OK |  |
| `basics/magnet-spike-flow-chart.webp` | guide-frontier-basics: Magnet Spike | Flow chart of Magnet Spike moves (Extreme Style), Cutting and Impact modes | EN, none | OK |  |
| `basics/magnet-spike-stats.webp` | guide-frontier-basics: Magnet Spike | Magnet Spike weapon info: model and stat panel (attack 3456, fire 660) | JP, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `basics/magnetic-pin-qte.webp` | guide-frontier-basics: Magnet Spike | Magnetic Pin quick-time bar over a monster scene | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/options-menu.webp` | guide-frontier-basics: Options worth changing now | Options menus (High Grade On/Off): Display, Common, Rendering, Control, NPC, Ch… | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `basics/partner-weapon-choices.webp` | guide-frontier-basics: Your Partner | Two partner characters with Dual Swords and Sword and Shield labels | EN, none | OK |  |
| `basics/premium-kit-list.webp` | (not used) | Premium kit store list with kit names, set counts and prices | mixed, few | DROPPED | Picture and file removed. |
| `basics/pugi-farm-managers.webp` | guide-frontier-basics: My Tore | Three Pugi farm manager NPCs (Eldest, Middle, Youngest) | EN, none | OK |  |
| `basics/quest-end-menu.webp` | guide-frontier-basics: The tutorial quest | Quest end menu: Take Item, Send Item To Box, Send All To Box, Exit and Sell Ite… | EN, none | OK |  |
| `basics/standard-zenith-sigil-values.webp` | guide-frontier-basics: Zenith Sigils | Zenith sigil item info panel showing +3 / +2 values (RARE-11) | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/start-menu.webp` | guide-frontier-basics: The main menu | Start menu with ZH labels and English beside them (Quick Start, Choose Server, … | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/step-up-lottery.webp` | (not used) | Step Up lottery screen: current step, gambles, extra items, banner for main pri… | mixed, few | DROPPED | Picture and file removed. |
| `basics/talon-claw-crafting.webp` | guide-frontier-basics: Charms, talons and claws | Crafting tree of Charm / Talon to Taloncharm to Hunter Taloncharm | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/town-map.webp` | guide-frontier-basics: The town and Hunter Rank 1 | Annotated town map with English labels (Departure Point, Blacksmith, Guild Mana… | EN, none | OK |  |
| `basics/weapon-up-sigil-roll.webp` | guide-frontier-basics: GR999 and Unlimited Mode | Zenith sigil item info panel (RARE-10) with +14/+5/+6 values | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `basics/zenith-sigil-item-icon.webp` | guide-frontier-basics: Zenith Sigils | Zenith sigil item icon with a name ribbon on a snowy background | JP, few | DONE | English now over the foreign text (edited in place 11 Dec). |

### guide-frontier-guild.html (17: OK 4, DONE 9, DRAWN 0, RETAKE 4, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `guild/adventure-boat-effects.webp` | guide-frontier-guild: Felyne Adventure Boat | Adventure boat window: current adventure land and active support effects | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `guild/adventure-boat.webp` | guide-frontier-guild: Felyne Adventure Boat | Felyne on a dock boat at night (scene) | none, none | OK |  |
| `guild/card.webp` | guide-frontier (landing card); index (card) | Guild hall entrance gate (crop used as a site card) | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `guild/cooking-facility.webp` | guide-frontier-guild: Guild Special Cooking | Guild cooking facility interior with stoves and a cook Felyne | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `guild/cooking-minigame.webp` | guide-frontier-guild: How cooking works | Cooking minigame timing bar and a Z SEC prompt | EN, none | OK |  |
| `guild/guild-apply-menu.webp` | guide-frontier-guild: Joining a guild | Guild apply menu bar: Mail the Guild Master / Apply / Back | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `guild/guild-hall-entrance.webp` | guide-frontier-guild: The Guild Hall | Guild hall entrance gate and path | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `guild/guild-join-menus.webp` | guide-frontier-guild: Joining a guild | Guild join menus: Join/Create guild, Find a guild, search types; English note a… | ZH, lots | RETAKE D | Guild join menus: Join/Create guild, Find a guild, search types; English note added |
| `guild/guild-legendary-rasta.webp` | guide-frontier-guild: Guild Legendary Rasta | Legendary Rasta character render with a shield | none, none | OK |  |
| `guild/guild-manager-npc.webp` | guide-frontier-guild: Joining a guild | Guild manager NPC behind a desk, with a tiny sign above | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `guild/guild-pugi-buffs.webp` | guide-frontier-guild: Clan Poogies | Four Guild Pugi buff outfits with English descriptions | EN, none | OK |  |
| `guild/guild-quest-board.webp` | guide-frontier-guild: Quest givers | Guild quest board under a horn arch with an in-world label | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `guild/guild-store-menu.webp` | guide-frontier-guild: Guild Store | Guild Store item list with a pig seller, Pugi Crackers highlighted, English note | mixed, lots | RETAKE D | Guild Store item list with a pig seller, Pugi Crackers highlighted, English note |
| `guild/reward-basket.webp` | guide-frontier-guild: Claiming treasures | Reward basket: comment and reward list on the left, party roles on the right | mixed, few | RETAKE D | Edit tried and reverted (original kept): Two item names (擊破手套, 深夜小羽) were matched only by elimination (Pospos Gloves / Night Blade), the role labels are translations. Treasure hunt reward basket after a treasure quest, English client. |
| `guild/treasure-hunt-departure.webp` | guide-frontier-guild: Starting a hunt | Treasure hunt departure screen: destination list, team roles, Felyne asking to … | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `guild/treasure-hunters-npc.webp` | guide-frontier-guild: Felyne Treasure Hunters | Treasure Hunters NPC stall with Quests and Rewards signs (English added) | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `guild/treasure-retrieval-quest.webp` | guide-frontier-guild: Getting treasures | Treasure Retrieval Quest list: letter with location and hint, quest owner list | mixed, lots | RETAKE D | Treasure Retrieval Quest list: letter with location and hint, quest owner list |

### guide-frontier-house.html (22: OK 9, DONE 7, DRAWN 2, RETAKE 3, DROPPED 1)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `house/card.webp` | guide-frontier (landing card); index (card) | The three Pugi farm managers (Eldest, Middle, Youngest) | EN, none | OK |  |
| `house/chat-options-companions.webp` | guide-frontier-house: AI Companions | Chat Options list including companion chats (English labels, a few ZH values) | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `house/farm-tools-cat.webp` | guide-frontier-house: Farm tools | Felyne by a tree stump in the farm area | none, none | OK |  |
| `house/guku-egg.webp` | guide-frontier-house: Getting your first Gu-ku | Guku egg in a nest with a Felyne | none, none | OK |  |
| `house/gukus.webp` | guide-frontier-house: Getting your first Gu-ku | Three Guku birds | none, none | OK |  |
| `house/halk-status.webp` | guide-frontier-house: Halks | Halk status menu: menu list, training instructions, level, elements and status … | mixed, lots | DONE | English now over the foreign text (edited in place 11 Dec). |
| `house/halk-training.webp` | guide-frontier-house: Halks | Halk menu: training instructions plus status panels (smaller copy of halk-statu… | mixed, lots | DROPPED | Picture and file removed. |
| `house/halk.webp` | guide-frontier-house: Halks | Illustration of a Halk (small grey dragon) on a rock | none, none | OK |  |
| `house/infinite-insect-spot-map.webp` | guide-frontier-house: Gu-ku Cooking | Map with the Infinite Insect Spot marked (English label added) | EN, none | OK |  |
| `house/legendary-rasta-items.webp` | guide-frontier-house: Legendary Rastas | Legendary Rasta item settings list with ON/OFF toggles, English names beside ZH | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `house/npc-options-priority.webp` | guide-frontier-house: AI Companions | NPC Menu priority list with ON toggles and a note | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `house/partner-confirm.webp` | guide-frontier-house: Getting a Partner | Small confirm dialog before creating a partner (Gender, Personality, Weapon, Ye… | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `house/partner-personalities.webp` | guide-frontier-house: Getting a Partner | Partner personality choices for Male and Female | EN, none | OK |  |
| `house/partnyaa-board.webp` | guide-frontier-house: Partnya board | Partnyaa notice board with cat ears, in-world label | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `house/partnyaa-creation.webp` | guide-frontier-house: Felyne Partnyas | Partnyaa creation menu: coat pattern type list | ZH, few | RETAKE F | Edit tried and reverted (original kept): The coat names 美短, 黑白, 三色 have no English string in our data. Partnyaa creation (pattern type list) in the English client. |
| `house/pugi-carried-items.webp` | guide-frontier-house: Poogie menu | Pugi carried items list with ZH names and English names beside them | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `house/pugi-dirt-pile.webp` | guide-frontier-house: Taking a Poogie on quests | Dirt pile in the Pugi farm | none, none | OK |  |
| `house/pugi-facility-board.webp` | guide-frontier-house: Taking a Poogie on quests | Pugi facility board: change facility assignment | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `house/pugi-manager-menu.webp` | guide-frontier-house: Manager menu | Pugi manager menu: Tutorial, Talk, Gift Clothing... | EN, none | RETAKE F | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `house/pugi-managers.webp` | guide-frontier-house: Starting out | The three Pugi managers (small) | EN, none | OK |  |
| `house/pugi-menu.webp` | guide-frontier-house: Poogie menu | Pugi menu: Check Status, Expand Pugi facilities, Increase Pugi Count... | EN, none | RETAKE F | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `house/rasta-bar-menu.webp` | guide-frontier-house: Getting a Partner | Legendary Rasta menu at the bar, English lines under ZH | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |

### guide-frontier-menus.html (40: OK 16, DONE 2, DRAWN 10, RETAKE 12, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `menus/card.webp` | database (card); guide-frontier (landing card); index (card) | Start-menu list entries: Personal Status, Guild Card, Equipment Details, Tower … | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/chat-filters-modes.webp` | guide-frontier-menus: Chat | Chat pane Chat Filters list (English) and Chat Modes list (ZH labels with Engli… | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `menus/chat-options.webp` | guide-frontier-menus: Options menus | Chat Options menu (English) with a few ZH values | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/common-options.webp` | guide-frontier-menus: Options menus | Common Options menu (English) with one ZH value | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/community-menu.webp` | guide-frontier-menus: Community menus | Community menu list: Friends List, Mail, Official Site, Player Info, Joinable t… | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/control-bindings.webp` | guide-frontier-menus: Control bindings | Control Bindings window, Controller > Inputs tab; headings English, action name… | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `menus/control-options.webp` | guide-frontier-menus: Options menus | Control Options list with English notes by the guide author | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/display-options.webp` | guide-frontier-menus: Options menus | Display Options list with English notes | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/guild-card-page-1.webp` | guide-frontier-menus: Guild Card | Guild Card page 1/8 basic information (mockup with English placeholders by the … | mixed, few | RETAKE A | Guild Card page 1/8 basic information (mockup with English placeholders by the guide autho |
| `menus/guild-card-page-2.webp` | guide-frontier-menus: Guild Card | Guild Card page 2/8 subscription (course) info, mostly English placeholders | mixed, few | RETAKE A | Guild Card page 2/8 subscription (course) info, mostly English placeholders |
| `menus/guild-card-page-3.webp` | guide-frontier-menus: Guild Card | Guild Card page 3 equipment: Quest Set (English) and Town Set (ZH item names) | mixed, few | RETAKE A | Guild Card page 3 equipment: Quest Set (English) and Town Set (ZH item names) |
| `menus/guild-card-page-4.webp` | guide-frontier-menus: Guild Card | Guild Card page 4/8 skills: skill point table by slot plus list of active skills | mixed, lots | RETAKE A | Guild Card page 4/8 skills: skill point table by slot plus list of active skills |
| `menus/guild-card-page-5.webp` | guide-frontier-menus: Guild Card | Guild Card page 5 Caravan Gem info: gem colours, Caravan points, rank, gem skil… | mixed, few | RETAKE A | Guild Card page 5 Caravan Gem info: gem colours, Caravan points, rank, gem skills |
| `menus/guild-card-page-6.webp` | guide-frontier-menus: Guild Card | Guild Card page 6 Conquests: kill counts per monster, GR armour suitability | mixed, few | RETAKE A | Guild Card page 6 Conquests: kill counts per monster, GR armour suitability |
| `menus/guild-card-page-7.webp` | guide-frontier-menus: Guild Card | Guild Card page 7 statistics (battle record, VS quests, hunter rank) with an En… | mixed, few | RETAKE A | Guild Card page 7 statistics (battle record, VS quests, hunter rank) with an English point |
| `menus/hunter-status-menu.webp` | guide-frontier-menus: Hunter Status menus | Hunter Status menu list: Personal Status, Guild Card, Equipment Details ... Tow… | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/item-selected-menu.webp` | guide-frontier-menus: Start menu | Item Selected menu (Discard, Give to Player ...) and Combination menu | EN, none | RETAKE A | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `menus/npc-blacksmith.webp` | guide-frontier-menus: Blacksmith NPCs | The Master Blacksmith NPC | none, none | OK |  |
| `menus/npc-caravan-combiner.webp` | guide-frontier-menus: Caravan Area NPCs | The Caravan area Combo Shop Master at a table of items | none, none | OK |  |
| `menus/npc-caravan-leader.webp` | guide-frontier-menus: Caravan Area NPCs | The Caravan leader NPC | none, none | OK |  |
| `menus/npc-caravan-sweetheart.webp` | guide-frontier-menus: Caravan Area NPCs | The Caravan Quest Counter NPC | none, none | OK |  |
| `menus/npc-combiner.webp` | guide-frontier-menus: Town Square NPCs | The Combo Shop Master NPC | none, none | OK |  |
| `menus/npc-cp-store.webp` | guide-frontier-menus: Caravan Area NPCs | The Caravan Points store NPC | none, none | OK |  |
| `menus/npc-guild-mistress.webp` | guide-frontier-menus: Town Square NPCs | Guild officer NPC in a red and white coat | none, none | OK |  |
| `menus/npc-house-cook.webp` | guide-frontier-menus: House facility NPCs | The House Cook cat NPC | none, none | OK |  |
| `menus/npc-kashira.webp` | guide-frontier-menus: Caravan Area NPCs | The Caravan NPC who gives the first Caravan Gem | none, none | OK |  |
| `menus/npc-legendary-blacksmith.webp` | guide-frontier-menus: Blacksmith NPCs | The legendary craftsman NPC | none, none | OK |  |
| `menus/npc-lottery-cat.webp` | guide-frontier-menus: Blacksmith NPCs | The Gacha Felyne NPC holding a fan | none, none | OK |  |
| `menus/npc-options.webp` | guide-frontier-menus: Options menus; guide-frontier (landing card) | NPC Menu: Legendary Rasta, Partner, Partnya, Rasta, Fosta, Temporary Rasta ON/O… | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/npc-partnyaa-manager.webp` | guide-frontier-menus: House facility NPCs | My Tore's Partnya manager, a dark cat in a flower field | none, none | OK |  |
| `menus/npc-pugi-farm-cat-manager.webp` | guide-frontier-menus: House facility NPCs | My Tore's cat store manager, a white cat at a counter | none, none | OK |  |
| `menus/npc-store-sweetheart.webp` | guide-frontier-menus: Town Square NPCs | The General Store NPC in a pink dress | none, none | OK |  |
| `menus/npc-tower-weapons-cat.webp` | guide-frontier-menus: Blacksmith NPCs | The Tower Gear Felyne NPC | none, none | OK |  |
| `menus/options-menu.webp` | guide-frontier-menus: Options menus | Two Options menus side by side (High Grade on and off) | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/receive-items-menu.webp` | guide-frontier-menus: Lunchboxes | Receive Items menu: Event, Purchased, Compensation, Promotional Items | EN, none | RETAKE F | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `menus/rendering-options.webp` | guide-frontier-menus: Options menus | Rendering Options (High Grade only) switches and Confirm button | EN, none | RETAKE A | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `menus/sound-options.webp` | guide-frontier-menus: Options menus | Sound options: Music (BGM) and Sound Effects (SE) | EN, none | RETAKE A | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `menus/start-menu.webp` | guide-frontier-menus: Start menu | Start menu list: Items ... Quit / Restart | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `menus/subscription-npc-menu.webp` | (not used) | Subscription NPC menu: Manual, Title Quests, Ticket Exchange, Receive Items, Up… | EN, none | OK | Not on any page. |
| `menus/warehouse-menu.webp` | guide-frontier-menus: Warehouse | Warehouse menu: Item Warehouse, Equipment Warehouse, Instructions, Rename Wareh… | EN, none | RETAKE F | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |

### guide-frontier-items.html (6: OK 2, DONE 0, DRAWN 0, RETAKE 4, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `items/card.webp` | database (card); guide-frontier (landing card); index (card) | Crop of the crafting screen: armour list and required materials (site card thum… | mixed, lots | RETAKE C | Crop of the crafting screen: armour list and required materials (site card thumbnail) / crop of crafting-material-source.webp: regenerate after it |
| `items/crafting-material-source.webp` | guide-frontier-items: Finding where a material comes from | Crafting screen: armour list, required materials and a green box telling where … | mixed, lots | RETAKE C | Crafting screen: armour list, required materials and a green box telling where a material  |
| `items/ferias-item-search.webp` | guide-frontier-items: Ferias | Ferias website item search: pasted OCR'd item name, result table with JP / CN /… | mixed, few | OK | The foreign names are the demonstrated data (JP/CN/EN columns); top strip is a screenshot of an image editor set to Chin |
| `items/ferias-monster-search.webp` | guide-frontier-items: Ferias | Ferias item search by monster name 'kut ku', list of JP/CN/EN material names wi… | mixed, lots | OK | The JP/CN name columns are the point of the picture (EN column is next to them). The overlaid in-game popups already hav |
| `items/source-line-gathering.webp` | guide-frontier-items: Finding where a material comes from | In-game material source popup: required materials list and 'obtainable from' li… | ZH, few | RETAKE C | Edit tried and reverted (original kept): The third material 又細又尖的牙 has no matching English item. Item info "where to get it" box for a gathering item, English client. |
| `items/source-line-monster.webp` | guide-frontier-items: Finding where a material comes from | In-game material source popup (monster material): required materials and 'obtai… | ZH, few | RETAKE C | Edit tried and reverted (original kept): Same unconfirmed material 又細又尖的牙. The same box for a monster-drop item. |

### guide-frontier-item-box.html (9: OK 2, DONE 0, DRAWN 2, RETAKE 5, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `item-box/box-main-menu.webp` | guide-frontier-item-box: Using the box | Item box main menu: Deposit, Take, Equip, Pugi Cuff, Manual Sort, Sell... | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `item-box/card.webp` | database (card); guide-frontier (landing card); index (card) | Grid of armour piece icons in the equipment box (no text) | none, none | OK |  |
| `item-box/choose-set.webp` | guide-frontier-item-box: Equipping gear | Choose Set menu: Quest Set, Town Set, Rasta Set | EN, none | OK |  |
| `item-box/combine-menu.webp` | guide-frontier-item-box: Using the box | Combine menu: 2 Items, 3 Items, List | EN, none | RETAKE B | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `item-box/equip-menu.webp` | guide-frontier-item-box: Using the box | Equip menu: Equip, Edit Preset, Equip Preset, Register Preset, Use Town Set... | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `item-box/gear-preset-view.webp` | guide-frontier-item-box: Gear presets | Saved gear preset: weapon, five armour pieces with decorations, and activated s… | ZH, lots | RETAKE B | Saved gear preset: weapon, five armour pieces with decorations, and activated skills |
| `item-box/sell-menu.webp` | guide-frontier-item-box: Using the box | Sell menu: Equips, Gems, Sigils | EN, none | RETAKE B | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `item-box/sorted-armour.webp` | guide-frontier-item-box: Sorting your equipment box | Equipment box armour page sorted in rows of matching sets | ZH, few | RETAKE B | Edit tried and reverted (original kept): Armour name 輝煌F頭盔 does not match any armour in our data. Item Box, equipment list sorted, English client. |
| `item-box/sorted-weapons.webp` | guide-frontier-item-box: Sorting your equipment box | Equipment box weapon page sorted by type | ZH, few | RETAKE B | Edit tried and reverted (original kept): Weapon name 長羽子板: our data has no long-sword Hagoita. Item Box, weapon list sorted, English client. |

### guide-frontier-weapons.html (8: OK 2, DONE 1, DRAWN 5, RETAKE 0, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `weapons/bow-info-screen.webp` | guide-frontier-weapons: Bows | Bow weapon information window pages 1-4 (template with English placeholders) | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `weapons/bowgun-info-screen.webp` | guide-frontier-weapons: Bowguns | Bowgun information window pages 1-4 (template) | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `weapons/bowgun-layout.webp` | guide-frontier-weapons: Bowguns | Bowgun window label reference: ammo types, rapid fire, reload speed, recoil, up… | mixed, lots | DONE | English now over the foreign text (edited in place 11 Dec). |
| `weapons/card.webp` | database (card); guide-frontier (landing card); index (card) | Melee weapon information window template (Weapon Name, Attack, Sharpness, Eleme… | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `weapons/melee-weapon-info.webp` | guide-frontier-weapons: The melee weapon screen | Two melee weapon information windows (template with English placeholders) | EN, none | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `weapons/sharpness-gou-armour.webp` | guide-frontier-weapons: Gou weapon boosts | Two sharpness bars, without and with Gou armour pieces | EN, none | OK |  |
| `weapons/sharpness-levels.webp` | guide-frontier-weapons: Sharpness | Eight sharpness colours with raw/element multipliers | EN, none | OK |  |
| `weapons/sigil-slot-examples.webp` | guide-frontier-weapons: Sigils | Two G Rank weapon description windows showing sigil, decoration and empty slots… | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |

### guide-frontier-armour.html (15: OK 1, DONE 4, DRAWN 9, RETAKE 1, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `armour/armour-skill-points.webp` | guide-frontier-armour: Armour stats and skills | Guild Card style skill page: skill tree list with points +4 +3 +5 +3 | ZH, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `armour/armour-stat-labels.webp` | guide-frontier-armour: Armour stats and skills | Armour stat labels (Rarity, Defense, resistances) with English already beside e… | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `armour/boost-skill-blue.webp` | guide-frontier-armour: Muscle Boost | Skill list during a quest with Muscle Boost active (blue names) | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `armour/boost-skill-grey.webp` | guide-frontier-armour: Muscle Boost | Skill list with greyed boostable skills and light blue arrows | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `armour/card.webp` | database (card); guide-frontier (landing card); index (card) | Zoomed crop of the armour skill page (site card thumbnail) | ZH, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `armour/exotic-armour-piece.webp` | guide-frontier-armour: Exotic armour | Exotic armour helmet info screen (built-in skill, rarity 7) | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `armour/g-rank-armour-piece.webp` | guide-frontier-armour: G Rank armour | G Rank helmet info screen (G mark, rarity 7, GR 7) | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `armour/gou-armour-materials.webp` | guide-frontier-armour: Gou armour and its upgrades | Gou armour piece: required materials list (English item names) plus info box | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `armour/heavenly-storm-helmet.webp` | guide-frontier-armour: Gou armour and its upgrades | Heavenly Storm armour helmet info screen | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `armour/hunter-t-shirt.webp` | guide-frontier-armour: Armour and icon colours | Hunter T-Shirt info screen (white shirt, defense 8) | ZH, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `armour/inagami-gx1-gem.webp` | guide-frontier-armour: G Rank Decorations | Inagami Blademaster GX1 gem info (skills Stylish +3 etc.) | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `armour/origin-armour-piece.webp` | guide-frontier-armour: Gou armour and its upgrades | Origin (GX) Gou-line armour piece: info screen plus upgraded piece stats | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `armour/pet-capture-chance.webp` | guide-frontier-armour: Short unlocking guides | Table of pet capture chances by monster | EN, none | OK |  |
| `armour/sp-armour-piece.webp` | guide-frontier-armour: SP armour and SP gems | SP armour helmet info screen (SP white, rarity 7, 1 slot) with stat panel | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `armour/sp-gem-example.webp` | guide-frontier-armour: SP armour and SP gems | SP gem info window (Artisan +10 example) with English caption at bottom | mixed, few | RETAKE C | SP gem info window (Artisan +10 example) with English caption at bottom |

### guide-frontier-monsters.html (2: OK 2, DONE 0, DRAWN 0, RETAKE 0, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `monsters/card.webp` | guide-frontier (landing card) | Large red UNKNOWN banner (card image for the monsters section) | EN, none | OK |  |
| `monsters/unknown-banner.webp` | guide-frontier-monsters: Unknown invasion | Red UNKNOWN banner that fills the screen when Unknown invades a quest | EN, none | OK |  |

### guide-frontier-tools.html (22: OK 18, DONE 1, DRAWN 0, RETAKE 1, DROPPED 2)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `tools/card.webp` | database (card); guide-frontier (landing card) | Crop of the MHSX2G Japanese armour-set builder window, used as a section card | JP, lots | REPLACED | Now a crop of our own English /set-builder.html (the MHSX2G picture is gone). |
| `tools/desert-map.webp` | guide-frontier-tools: Desert | Hand-drawn map of the Desert with numbered areas and gathering icons | EN, none | OK |  |
| `tools/ferias-armour-page.webp` | guide-frontier-tools: English Ferias and Loxxol script | Japanese Ferias armour page, shown 'before translation' | JP, lots | OK | Intentionally Japanese: the figcaption says 'before translation' (counterpart to the English Ferias script). Keep. |
| `tools/flower-field-map.webp` | guide-frontier-tools: Flower Field | Hand-drawn map of the Flower Field with numbered areas and gathering icons | EN, none | OK |  |
| `tools/forest-and-hills-map.webp` | guide-frontier-tools: Forest and Hills | Hand-drawn map of the Forest and Hills with numbered areas and gathering icons | none, none | OK |  |
| `tools/gorge-map.webp` | guide-frontier-tools: Gorge | Hand-drawn map of the Gorge with numbered areas and gathering icons | EN, none | OK |  |
| `tools/great-forest-map.webp` | guide-frontier-tools: Great Forest | Hand-drawn map of the Great Forest with numbered areas and gathering icons | none, none | OK |  |
| `tools/highlands-map.webp` | guide-frontier-tools: Highlands | Hand-drawn map of the Highlands with numbered areas and gathering icons | EN, none | OK |  |
| `tools/jungle-map.webp` | guide-frontier-tools: Jungle | Hand-drawn map of the Jungle with numbered areas and gathering icons | none, none | OK |  |
| `tools/loxxol-monster-list.webp` | guide-frontier-tools: English Ferias and Loxxol script | Top of the Loxxol hitbox (肉質図鑑) monster list page; monster names in English | JP, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `tools/mhsx2g-window.webp` | guide-frontier-tools: MHSX2G armour set builder | MHSX2G armour set builder window: search conditions, skill list, results table,… | mixed, lots | DROPPED | Picture and file removed. |
| `tools/painted-falls-map.webp` | guide-frontier-tools: Painted Falls | Hand-drawn map of the Painted Falls with numbered areas and gathering icons | none, none | OK |  |
| `tools/polar-sea-map.webp` | guide-frontier-tools: Polar Sea (G Rank) | Hand-drawn map of the Polar Sea (G Rank) with numbered areas and gathering icons | none, none | OK |  |
| `tools/sigil-result-tooltip.webp` | guide-frontier-tools: Sigil Hunter | Sigil crafting result window with an English hover tooltip added by the guide a… | ZH, few | RETAKE C | Edit tried and reverted (original kept): The sigil name 逆行的紋章 and its three effect lines are not in our data or client tables. Smithy Create Sigil result, English client. |
| `tools/snowy-mountains-map.webp` | guide-frontier-tools: Snowy Mountains | Hand-drawn map of the Snowy Mountains with numbered areas and gathering icons | none, none | OK |  |
| `tools/swamp-map.webp` | guide-frontier-tools: Swamp | Hand-drawn map of the Swamp with numbered areas and gathering icons | none, none | OK |  |
| `tools/tidal-island-map.webp` | guide-frontier-tools: Tidal Island | Hand-drawn map of the Tidal Island with numbered areas and gathering icons | EN, none | OK |  |
| `tools/tower-a-map.webp` | guide-frontier-tools: Tower A | Hand-drawn map of the Tower A with numbered areas and gathering icons | none, none | OK |  |
| `tools/tower-b-map.webp` | guide-frontier-tools: Tower B | Hand-drawn map of the Tower B with numbered areas and gathering icons | none, none | OK |  |
| `tools/tower-base-camp-map.webp` | guide-frontier-tools: Tower Base Camp | Hand-drawn map of the Tower Base Camp with numbered areas and gathering icons | none, none | OK |  |
| `tools/volcano-map.webp` | guide-frontier-tools: Volcano | Hand-drawn map of the Volcano with numbered areas and gathering icons | none, none | OK |  |
| `tools/white-lake-map.webp` | guide-frontier-tools: White Lake | Hand-drawn map of the White Lake with numbered areas and gathering icons | EN, none | OK |  |

### guide-frontier-hunter-rank.html (15: OK 2, DONE 6, DRAWN 4, RETAKE 2, DROPPED 1)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `hunter-rank/book-of-secrets-status.webp` | guide-frontier-hunter-rank: The Book of Secrets stats and Attack Ceiling | Book of Secrets status panel (weapon, SR, SRP, buffs) | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `hunter-rank/card.webp` | guide-frontier (landing card); index (card) | Enlarged crop of the Book of Secrets status panel (site card thumbnail) | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `hunter-rank/challenge-npc-menu.webp` | guide-frontier-hunter-rank: The My Mission room | Challenge NPC menu: Select Challenge, Change Challenge Set, SR Stat Mission, Ma… | EN, none | RETAKE F | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `hunter-rank/gou-armour-materials.webp` | guide-frontier-hunter-rank: Gou armour | Gou armour piece: required materials (English names) plus info box | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `hunter-rank/gou-weapon-materials.webp` | guide-frontier-hunter-rank: Gou weapons | Gou weapon (blade) required materials list overlaid with English, plus info box | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `hunter-rank/guild-master.webp` | guide-frontier-hunter-rank: Basics | Guild Master portrait (tiny) | none, none | OK |  |
| `hunter-rank/hardcore-toggle.webp` | guide-frontier-hunter-rank: Hardcore monsters | Quest posting screen with Mode Switch set to HC and red English note | mixed, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `hunter-rank/hiden-upgrade-flow.webp` | guide-frontier-hunter-rank: The grind in short | Flow chart: Style Rank and G Rank 500 Hiden upgrades (White Tiger, Military Bla… | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `hunter-rank/mission-quest-window.webp` | guide-frontier-hunter-rank: The My Mission room; guide-frontier (landing card) | My Mission quest window: reward, condition, limitations (all English), one butt… | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `hunter-rank/my-mission-status.webp` | guide-frontier-hunter-rank: My Missions | My Mission status banner: Book of Secrets training mission, hunt target and cou… | ZH, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `hunter-rank/priority-monsters-list.webp` | guide-frontier-hunter-rank: The grind in short | Guild priority quest monster list (SR Low/Mid/High/Top and GR Low/Mid/High), En… | mixed, lots | RETAKE D | Guild priority quest monster list (SR Low/Mid/High/Top and GR Low/Mid/High), English added |
| `hunter-rank/pugi-farm-intro.webp` | guide-frontier-hunter-rank: HR4: My Tore | Cropped fragment of the guide page text (headings HR5, SP, Gou Quests and Gear;… | EN, none | DROPPED | Picture and file removed. |
| `hunter-rank/skip-mission-prompt.webp` | guide-frontier-hunter-rank: The My Mission room | Prompt: skip mission for 4 Mission Tickets? Yes/No | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `hunter-rank/supremacy-quest-card.webp` | guide-frontier-hunter-rank: Supremacy quests | Supremacy (霸種) quest card: objectives, difficulty 9 stars, SR limit | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `hunter-rank/yellow-guildie.webp` | guide-frontier-hunter-rank: After the tutorial | Yellow-outfit Guildie NPC portrait (small) | none, none | OK |  |

### guide-frontier-g-rank-start.html (21: OK 7, DONE 1, DRAWN 7, RETAKE 6, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `g-rank-start/burst-zerureusu-quest.webp` | guide-frontier-g-rank-start: G Rank Series 3 | Quest info card (Burst Zerureusu / Zerureusu hunt) next to monster art | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank-start/card.webp` | guide-frontier (landing card); index (card) | Crop of the G Rank welcome (Hunter Navi) window, used as a site card thumbnail | ZH, lots | RETAKE A | Crop of the G Rank welcome (Hunter Navi) window, used as a site card thumbnail / crop of gr-welcome-window.webp: regenerate after it |
| `g-rank-start/create-g-chest.webp` | guide-frontier-g-rank-start: G Rank Series 1 | Blacksmith armour creation list (G chest pieces) with prices and required mater… | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank-start/furogada-set.webp` | guide-frontier-g-rank-start: G Rank Series 2 | Furogada armour set renders (male and female) | none, none | OK |  |
| `g-rank-start/g-pugi-cuff.webp` | guide-frontier-g-rank-start: Poogie Costumes and Skill Cuffs | G Pugi cuff info: Obscurity +4, Guard +2, RARE-6, with English skill names | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `g-rank-start/g-zinogre-quest.webp` | guide-frontier-g-rank-start: G Rank Series 3 | G Zinogre (G star 8) quest card next to monster art | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank-start/g8-dual-swords.webp` | guide-frontier-g-rank-start: G8 event weapons | Render of a pair of dual swords | none, none | OK |  |
| `g-rank-start/gr-welcome-window.webp` | guide-frontier-g-rank-start: Hunter Navi tasks | Hunter Navi window for G Rank: welcome, craft G Rank armour, reward list | ZH, lots | RETAKE A | Hunter Navi window for G Rank: welcome, craft G Rank armour, reward list |
| `g-rank-start/guild-master-gsr.webp` | guide-frontier-g-rank-start: First steps in G Rank | Guild Master NPC in the Guild hall (game scene) | none, none | OK |  |
| `g-rank-start/guren-quest-card.webp` | guide-frontier-g-rank-start: G Rank Series 1 | G Star 7 quest card (highland hunt) beside a monster render, card is small | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank-start/hunter-guide-menu.webp` | guide-frontier-g-rank-start: Hunter Navi tasks | Hunter Navi menu with three panels: HR level, GR level, other | ZH, lots | RETAKE A | Hunter Navi menu with three panels: HR level, GR level, other |
| `g-rank-start/issen-deco-quest.webp` | guide-frontier-g-rank-start: G Rank Series 2 | G Star 1 quest card (get G Rank Issen decoration) next to monster art | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank-start/lower-star-rating.webp` | guide-frontier-g-rank-start: G Rank Series 1 | Quest confirm prompt ("costs 600Gz, are you sure?") plus the quest card with st… | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank-start/newbie-set.webp` | guide-frontier-g-rank-start: G Rank Series 1 | Newbie armour set renders (male and female) | none, none | OK |  |
| `g-rank-start/prep-weapons.webp` | guide-frontier-g-rank-start: G Rank Series 2 | Three weapon icons: hammer, shield, sword | none, none | OK |  |
| `g-rank-start/pugi-crackers-shop.webp` | guide-frontier-g-rank-start: Guild Poogies | Guild shop menu with Pugi Crackers highlighted, English note at the bottom | mixed, lots | RETAKE D | Guild shop menu with Pugi Crackers highlighted, English note at the bottom |
| `g-rank-start/samurai-set.webp` | guide-frontier-g-rank-start: G Rank Series 2 | Samurai armour set renders (male and female) | none, none | OK |  |
| `g-rank-start/sharpness-with-gou-armour.webp` | guide-frontier-g-rank-start: Storm, Supremacy, G Supremacy and Burst armour | Sharpness bars with and without Gou tree armour | EN, none | OK |  |
| `g-rank-start/sigil-recipe-list.webp` | guide-frontier-g-rank-start: G Rank Series 1 | Sigil recipe list at the smith with selected recipe and predicted result | ZH, lots | RETAKE C | Sigil recipe list at the smith with selected recipe and predicted result |
| `g-rank-start/sr-skill-menu.webp` | guide-frontier-g-rank-start: SR skills | Book of Secrets (SR skill) menu in the Equipment Box, with English notes undern… | mixed, lots | RETAKE B | Book of Secrets (SR skill) menu in the Equipment Box, with English notes underneath |
| `g-rank-start/voljang-quest.webp` | guide-frontier-g-rank-start: G Rank Series 3 | Voljang quest card (G Star 7 fixed) over Voljang fire art, card text tiny | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |

### guide-frontier-g-rank.html (16: OK 6, DONE 1, DRAWN 4, RETAKE 5, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `g-rank/card.webp` | database (card); guide-frontier (landing card); index (card) | Rebidiora Lance Lv50 and G Finesse Lv50 stat bars (crop of g-finesse-lance) | EN, none | OK |  |
| `g-rank/diva-door.webp` | guide-frontier-g-rank: Diva quests | Wooden door of the Diva hall with a tiny sign | none, none | OK |  |
| `g-rank/diva-portrait.webp` | guide-frontier-g-rank: Diva Song buff | Close-up portrait of the Diva | none, none | OK |  |
| `g-rank/diva-weapons.webp` | guide-frontier-g-rank: Diva weapons | Chart of Diva weapons by type in red and blue sets (about 24 art pieces with la… | ZH, lots | RETAKE S9 | Chart of Diva weapons by type in red and blue sets (about 24 art pieces with labels) |
| `g-rank/g-finesse-lance.webp` | guide-frontier-g-rank: G Finesse weapons | Rebidiora Lance Lv50 and G Finesse Lv50 sharpness/stat bars | EN, none | OK |  |
| `g-rank/g-helmet-gr-rating.webp` | guide-frontier-g-rank: G Rank armour buffs | G Rank helmet info panel (flavour text, equip type, GR 7, slots) | ZH, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank/g-helmet.webp` | guide-frontier-g-rank: Making and upgrading | G helmet stats panel (rarity, defense, resistances) with title | ZH, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank/g-weapon-lv1-lv50.webp` | guide-frontier-g-rank: G Rank weapons | G weapon at Lv1 and Lv50: attack, length, sharpness gauge, Sky Wing element | ZH, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank/inagami-gx1-gem.webp` | guide-frontier-g-rank: Converting armour into gems | Inagami Blademaster GX1 gem info (Stylish +3, Issen +2, Expert +3, Adaptation +… | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `g-rank/shiusu-set.webp` | guide-frontier-g-rank: Shiusu gathering grind | Shiusu armour set renders (male and female, two views) | none, none | OK |  |
| `g-rank/sigil-filler-materials.webp` | guide-frontier-g-rank: Making sigils | Sigil crafting: filler materials list (items used / held) with English headings | mixed, lots | RETAKE C | Sigil crafting: filler materials list (items used / held) with English headings |
| `g-rank/sigil-recipes.webp` | guide-frontier-g-rank: Making sigils | Sigil recipe list on parchment with predicted effects (partly English) | mixed, few | RETAKE C | Edit tried and reverted (original kept): Recipe names and the monster 棘白龍 (three candidate English names) are not confirmed. Smithy sigil recipe list, English client. |
| `g-rank/sigil-result.webp` | guide-frontier-g-rank: Making sigils | Sigil production result: special effects and the made sigil, English added | mixed, few | RETAKE C | Edit tried and reverted (original kept): Headers and the sigil name 約定的紋章 have no English string in our data. Smithy sigil creation result, English client. |
| `g-rank/star-rating-defence.webp` | guide-frontier-g-rank: Star ratings | Confirm dialog with star-rating penalty list and quest card, English notes added | mixed, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `g-rank/true-hiden-recipe.webp` | guide-frontier-g-rank: Choosing decorations | Recipe diagram: four GX Hiden pieces give any-colour True Hiden decoration | EN, none | OK |  |
| `g-rank/upgrade-recipes.webp` | guide-frontier-g-rank: G Rank weapons | Weapon upgrade menu: enhance recipes with success rate and cost, English notes | mixed, few | RETAKE C | Edit tried and reverted (original kept): Weapon 針纏龍斬刃 has no English name in our weapon data and the header strings are unconfirmed. Smithy upgrade (強化) recipe list for that weapon, English client. |

### guide-frontier-zenith.html (2: OK 2, DONE 0, DRAWN 0, RETAKE 0, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `zenith/card.webp` | guide-frontier (landing card); index (card) | Zenith armour set (Espinas ZY) with skill table on two hunters, used as a secti… | EN, none | OK |  |
| `zenith/zenith-armour-set.webp` | guide-frontier-zenith: Zenith skills | Zenith armour set (Espinas ZY) shown on two hunters with table of pieces, skill… | EN, none | OK |  |

### guide-frontier-quests-food.html (19: OK 6, DONE 1, DRAWN 7, RETAKE 1, DROPPED 4)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `quests-food/card.webp` | database (card); guide-frontier (landing card); index (card) | Crop of a quest card (Conquest Buff, quest type and name, main goal, difficulty… | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `quests-food/diva-entrance.webp` | guide-frontier-quests-food: Diva Quests | Wooden gate with cloth banner, the entrance to the Diva area in town | none, none | OK |  |
| `quests-food/food-npc-menu.webp` | guide-frontier-quests-food: The basics | Food NPC menu: Pack Bento, Buy Ingredients, Sell Items, Buy to Box, Use Bento T… | EN, none | RETAKE F | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `quests-food/guild-master.webp` | guide-frontier-quests-food: Guild Master | The Guild Master NPC on the town steps | none, none | OK |  |
| `quests-food/main-quests-guildie.webp` | guide-frontier-quests-food: General Quest Counter and G Rank Quest Counter | Guild receptionist NPC behind a blue counter | none, none | OK |  |
| `quests-food/quest-card-1.webp` | guide-frontier-quests-food: The quest card | Quest card page 1/8: quest type, quest name, main goal, rating, objectives, ext… | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `quests-food/quest-card-2.webp` | guide-frontier-quests-food: The quest card | Quest card page 2/8: time limit, quest fee, money rewards, win and fail conditi… | mixed, few | DROPPED | 27 Dec 2026: our card has other pages; replaced by `quest-card-3` and `quest-card-4` |
| `quests-food/quest-card-3.webp` | guide-frontier-quests-food: The quest card | Quest card page 3/8: rank points and main rewards | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `quests-food/quest-card-5.webp` | guide-frontier-quests-food: The quest card | Quest card page 5/8: preset armour/weapon, season and time of day | mixed, few | DROPPED | 27 Dec 2026: replaced by `quest-card-7` (season and time) |
| `quests-food/quest-card-8.webp` | guide-frontier-quests-food: The quest card | Quest card page 8/8: client, destination and quest description paragraph | mixed, lots | DROPPED | 27 Dec 2026: replaced by `quest-card-10` (area and details) |
| `quests-food/quest-card-4.webp` | guide-frontier-quests-food: the quest card | Page 4 of 10: points and reward materials | EN, none | DRAWN | 27 Dec 2026: new file, drawn by our client's own window code. |
| `quests-food/quest-card-7.webp` | guide-frontier-quests-food: the quest card | Page 7 of 10: legs, weapon, season and time | EN, none | DRAWN | 27 Dec 2026: new file. |
| `quests-food/quest-card-10.webp` | guide-frontier-quests-food: the quest card | Page 10 of 10: area and details | EN, none | DRAWN | 27 Dec 2026: new file. |
| `quests-food/quest-post-bento-icon.webp` | guide-frontier-quests-food: The basics | Post-quest window (recruit members): participants, password, helper, my bento s… | mixed, few | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `quests-food/quest-search.webp` | guide-frontier-quests-food: Searching for quests | Quest Search window with English filter labels overlaid on ZH ones | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `quests-food/reward-grid.webp` | guide-frontier-quests-food: Quest rewards | Reward screen grid: Main Rewards, Objective A / B, Additional and Other | EN, none | OK |  |
| `quests-food/reward-prompt.webp` | guide-frontier-quests-food: Quest rewards | Reward prompt: Send to item pouch / box / Sell remaining, Time Left | EN, none | OK |  |
| `quests-food/server-tabs.webp` | (not used) | Server (world) selection list with tabs HR1-4 / HR5-G Rank / Private Towns / Ba… | mixed, lots | DROPPED | Picture and file removed. |
| `quests-food/story-guildie.webp` | guide-frontier-quests-food: Series Quest Counter | Story quest receptionist NPC (yellow outfit) at a blue counter | none, none | OK |  |

### guide-frontier-events.html (37: OK 27, DONE 3, DRAWN 1, RETAKE 6, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `events/activate-prayers.webp` | guide-frontier-events: Song of War Chapter | Prayer status window: remaining prayer uses, status, prayer weapon, effects lis… | mixed, lots | RETAKE E | Prayer status window: remaining prayer uses, status, prayer weapon, effects list, with Eng |
| `events/berserk-hitbox-climbable.webp` | guide-frontier-events: Hunting phases | Berserk Raviente hitbox table (Climbable, Sedated and Enraged) | EN, none | OK |  |
| `events/berserk-hitbox-map.webp` | guide-frontier-events: Hunting phases | Colour map of Raviente body parts (Head, Neck, Fangs, Tail, Back/Shell, Belly, … | EN, none | OK |  |
| `events/berserk-hitbox-normal.webp` | guide-frontier-events: Hunting phases | Berserk Raviente hitbox table (Normal, Sedated and Enraged) | EN, none | OK |  |
| `events/berserk-hitbox-toppled.webp` | guide-frontier-events: Hunting phases | Berserk Raviente hitbox table (Toppled, Sedated and Enraged) | EN, none | OK |  |
| `events/boat-cat.webp` | guide-frontier-events: Greeting Song Chapter | Felyne on a small boat in water | none, none | OK |  |
| `events/caravan-area-entrance.webp` | guide-frontier-events: Caravan Area | Path to the Caravan Area with a gatekeeper NPC and an English label | mixed, few | OK | One NPC name tag in a game scene; English label was already added. Optional: cover the name tag. Counts as OK per rules  |
| `events/card.webp` | guide-frontier (landing card); index (card) | Crop of the Prayer Gem selection screen (site card thumbnail) | mixed, lots | RETAKE E | Crop of the Prayer Gem selection screen (site card thumbnail) / crop of prayer-gem-menu.webp: regenerate after it |
| `events/diva-bonus-task-card.webp` | guide-frontier-events: Song Spheres | Prayer Gem quest card: time window, task type, task goal, English note | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `events/diva-entrance.webp` | guide-frontier-events: Soul Gathering week | Wooden door entrance to the Diva hall | none, none | OK |  |
| `events/extreme-raviente-armour.webp` | guide-frontier-events: Equipment | Extreme Raviente armour render (male and female) | none, none | OK |  |
| `events/festival-daily-quest-card.webp` | guide-frontier-events: Soul Gathering week | Daily Mosswine festival quest card with English instructions overlaid | mixed, lots | DRAWN | 27 Dec 2026: drawn by our client's own window code (hvmhfz_re `docs/guide-windows.md`). |
| `events/festival-manager.webp` | guide-frontier-events: Soul Gathering week | Festival Manager NPC portrait (tiny) | none, none | OK |  |
| `events/head-broken.webp` | guide-frontier-events: Hunting phases | Raviente head broken (close-up) with English label | EN, none | OK |  |
| `events/head-intact.webp` | guide-frontier-events: Hunting phases | Raviente head intact (close-up) with English label | EN, none | OK |  |
| `events/hunter-gem-colour-board.webp` | guide-frontier-events: Gem colours (PP) | Hunter Gem Information board: available colours per monster class, English adde… | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `events/hunter-soul-sigil.webp` | guide-frontier-events: Gem colours (PP) | Sigil selection screen showing the Hunter Soul sigil and its description | ZH, lots | RETAKE E | Sigil selection screen showing the Hunter Soul sigil and its description |
| `events/interception-board.webp` | guide-frontier-events: Guild Interception | Interception board hex map with guild name, time until next update | EN, none | OK |  |
| `events/interception-quest-card.webp` | guide-frontier-events: Guild Interception | Interception quest card (Fixed 7 star, objectives, rank requirements) | EN, none | OK |  |
| `events/keoaruboru-armour.webp` | guide-frontier-events: Guild Interception | Keoaruboru Armour promo banner with four armour renders | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `events/keoaruboru.webp` | guide-frontier-events: Guild Interception | Keoaruboru monster render | none, none | OK |  |
| `events/kieru.webp` | guide-frontier-events: Posting or joining a Raviente | NPC portrait on a desert background (tiny) | none, none | OK |  |
| `events/partnyaa-board-souls.webp` | guide-frontier-events: Soul Gathering week | Partnyaa Board menus: pick a spare cat, then choose an item to collect Souls, E… | mixed, lots | RETAKE E | Partnyaa Board menus: pick a spare cat, then choose an item to collect Souls, English note |
| `events/post-quest-spheres.webp` | guide-frontier-events: Song Spheres | Post-quest screen, second section final page: spheres, kill spheres, break sphe… | mixed, lots | RETAKE E | Post-quest screen, second section final page: spheres, kill spheres, break spheres, totals |
| `events/prayer-gem-menu.webp` | guide-frontier-events: Prayer Gems | Prayer Gem selection screen: four gems on a wheel, description of the selected … | mixed, lots | RETAKE E | Prayer Gem selection screen: four gems on a wheel, description of the selected gem |
| `events/prayer-weapon-stat-card.webp` | guide-frontier-events: Prayer Weapons | Prayer weapon stat card: normal stats vs Prayer Gem active | EN, none | OK |  |
| `events/raviente-armour-banner.webp` | guide-frontier-events: Raviente armour | Banner with Raviente, Violent Raviente, Berserk Raviente armour renders | EN, none | OK |  |
| `events/raviente-back-crystal.webp` | guide-frontier-events: Hunting phases | Raviente back crystal highlighted in red in a game scene | none, none | OK |  |
| `events/raviente-board.webp` | guide-frontier-events: Posting or joining a Raviente | Raviente quest board with notice cards in the sun | none, none | OK |  |
| `events/raviente-hitbox-map.webp` | guide-frontier-events: HR2 and HR5 | Colour map of Raviente body parts | EN, none | OK |  |
| `events/raviente-hitbox-table.webp` | guide-frontier-events: HR2 and HR5 | Raviente hitbox table (Sedated and Enraged) | EN, none | OK |  |
| `events/raviente-shell-belly.webp` | guide-frontier-events: HR2 and HR5 | Raviente shell and belly diagram over a game scene | EN, none | OK |  |
| `events/raviente-weapon-tree.webp` | guide-frontier-events: Raviente weapons | Weapon upgrade tree HR17 > HR100 > G RANK, LV100 | EN, none | OK |  |
| `events/shell-broken.webp` | guide-frontier-events: Hunting phases | Raviente broken shell close-up | EN, none | OK |  |
| `events/shell-intact.webp` | guide-frontier-events: Hunting phases | Raviente intact shell close-up | EN, none | OK |  |
| `events/tail-broken.webp` | guide-frontier-events: Hunting phases | Raviente broken tail close-up | EN, none | OK |  |
| `events/tail-intact.webp` | guide-frontier-events: Hunting phases | Raviente intact tail close-up | EN, none | OK |  |

### guide-frontier-hunters-road.html (10: OK 4, DONE 4, DRAWN 0, RETAKE 2, DROPPED 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `hunters-road/berserk-raviente-deco-points.webp` | guide-frontier-hunters-road: Raviente materials | Berserk Raviente decoration material and Road Points cost table | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `hunters-road/card.webp` | guide-frontier (landing card); index (card) | Tower weapon Felyne menu: Craft Weapon, Upgrade Weapon, Change Type, Tower Deco… | EN, none | OK |  |
| `hunters-road/duremudira-cutting.webp` | guide-frontier-hunters-road: Hitzones and weaknesses | Duremudira hitzone diagram for cutting weapons (numbers only) | none, none | OK |  |
| `hunters-road/duremudira-impact.webp` | guide-frontier-hunters-road: Hitzones and weaknesses | Duremudira hitzone diagram for impact weapons (numbers only) | none, none | OK |  |
| `hunters-road/duremudira-shot.webp` | guide-frontier-hunters-road: Hitzones and weaknesses | Duremudira hitzone diagram for shot weapons (numbers only) | none, none | OK |  |
| `hunters-road/raviente-deco-points.webp` | guide-frontier-hunters-road: Raviente materials | Raviente decoration material and Road Points cost table | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `hunters-road/road-points-display.webp` | guide-frontier-hunters-road: How the Road works | Road points display template: Monster Points / Gm, Total Points, Road Progress | EN, none | RETAKE F | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `hunters-road/road-target-card.webp` | guide-frontier-hunters-road: How the Road works | Road Target card with a monster icon and a small JP caption | JP, few | DONE | English now over the foreign text (edited in place 11 Dec). |
| `hunters-road/tower-weapon-cat-menu.webp` | guide-frontier-hunters-road: The basics | Tower weapon Felyne menu with English options | EN, none | RETAKE F | 27 Dec 2026: the original guide's labels, not our client's; the caption says so. Works until retaken. |
| `hunters-road/violent-raviente-deco-points.webp` | guide-frontier-hunters-road: Raviente materials | Violent Raviente decoration material and Road Points cost table | mixed, few | DONE | English now over the foreign text (edited in place 11 Dec). |

