# Guide pictures with foreign text: what to edit, what to retake

Task `guide-images`, 11 Dec 2026. Owner (11 Dec 04:20): "all the guide images need to be translated to english, like edit them and translate to english or we need to know which we need to get new pics for".
Scope: the 289 pictures in `assets/guide/**` (used by `guide-frontier*.html`; Fist's 2022 guide). Every picture was read on a contact sheet by two helper agents (cheaper model); I re-checked the OK pictures with text, all the RETAKE and EDIT calls that looked inconsistent between them, and the three samples were built from the originals. English drafts in the tables are readings, not verified translations. Nothing on a page was changed; three sample edits sit beside their originals as `*-en.webp`.

## Summary

| Verdict | Pictures | Meaning |
|---|---|---|
| OK | 151 | no foreign text, or nothing worth changing |
| EDIT | 74 | a few labels that can be covered with English text (51 easy, 23 medium) |
| RETAKE | 57 | many foreign strings on a textured panel: retake in our English client (about 46 screenshots cover them; one of them is a chart to rebuild, not a screen; the Guild Card and quest-card mockup pages are retaken together even where an edit would do) |
| DROP | 7 | adds nothing (or is unused / a third-party tool): remove or replace |
| **Total** | **289** | |

Key findings:

- **The foreign text is mostly Traditional Chinese, not Japanese.** The 2022 guide's screenshots come from the Taiwan client (`獵人珠情報`, `傳送給所在地`, `任務搜尋`). Japanese shows up only on the blue Tower weapon names, the Magnet Spike stat panel, a Zenith sigil label, the Road target card caption, the Loxxol list header and the third-party tools. Language counts over all 289: mixed 86, EN 85, none 63, ZH 48, JP 7.
- **141 pictures carry foreign text** (the rest are English, no text, or art). Many of them already have English added by the guide author next to the Chinese; for those, an edit is only removing the Chinese.
- **Our v1.44 client shows most of this in English** (the community client's `mhfpac`/`mhfinf`/`mhfdat` are English, armour/item/skill names and descriptions translated, served quests English; what is left Japanese is listed in `hvmhfz_re/docs/japanese-left.md`: ~113 weapon names, ~130 item names, a few small cells). So every RETAKE screen is expected to read in English; the per-group note below says where that is unknown.
- EDIT rows marked **†** (36 of 74) contain item, skill, monster, armour or place names the reader could not map to our client's English with certainty (a Chinese name does not map to our Japanese-keyed translation tables). Give those the name from the client (or retake) instead of trusting the draft in the table.
- 4 files are not used by any page: `quests-food/server-tabs`, `menus/subscription-npc-menu`, `basics/step-up-lottery`, `basics/premium-kit-list`.
- Some files are the same screen twice or crops of another picture (the site cards); fix the source and re-crop: see the notes in the tables (`card.webp` files).

### How the verdicts were decided

- **OK**: no foreign text; or only the logo; or tiny/unreadable background labels; or already English (many pictures already carry the guide author's English). Third-party Japanese pages that the text calls Japanese on purpose (`tools/ferias-armour-page`, 'before translation') are OK; `items/ferias-*-search` show Japanese/Chinese names as the data demonstrated and are OK.
- **EDIT**: at most about 8 foreign strings (or a list the English already sits beside), on a flat or simple panel, English known for each. Gem-board style: erase, re-render in the same font and colour.
- **RETAKE**: 9+ strings or paragraphs/lists on parchment or a scene, or names that need the client's own English. Retaking is faster and exact.
- **DROP**: duplicates, a screenshot of the guide's own text, unused files, and the third-party MHSX2G tool (our set builder replaces it).

## Totals per guide page

| Page (`guide-frontier-<x>.html`) | Pictures | OK | EDIT | RETAKE | DROP |
|---|---|---|---|---|---|
| basics | 31 | 13 | 12 | 4 | 2 |
| guild | 17 | 4 | 10 | 3 | 0 |
| house | 22 | 12 | 9 | 0 | 1 |
| menus | 40 | 29 | 4 | 7 | 0 |
| items | 6 | 2 | 2 | 2 | 0 |
| item-box | 9 | 6 | 2 | 1 | 0 |
| weapons | 8 | 6 | 2 | 0 | 0 |
| armour | 15 | 1 | 8 | 6 | 0 |
| monsters | 2 | 2 | 0 | 0 | 0 |
| tools | 22 | 18 | 2 | 0 | 2 |
| hunter-rank | 15 | 3 | 8 | 3 | 1 |
| g-rank-start | 21 | 7 | 1 | 13 | 0 |
| g-rank | 16 | 6 | 6 | 4 | 0 |
| zenith | 2 | 2 | 0 | 0 | 0 |
| quests-food | 16 | 7 | 1 | 7 | 1 |
| events | 37 | 27 | 3 | 7 | 0 |
| hunters-road | 10 | 6 | 4 | 0 | 0 |
| **all** | 289 | 151 | 74 | 57 | 7 |

The 13 `card.webp` files (landing page, home page and Database cards) are counted under their folder; five of them are crops of a picture listed in the same table.

## RETAKE shot list

For whoever takes the screenshots: our English client (v1.44), a hunter with G Rank access, 1:1 window crop like the old pictures (the pages use them at about 300-690 px wide, 2x is fine). Row codes are the S-codes in the tables.

### S1

- **How to reach**: Item Box (Equipment Box) > equipment list, highlight the piece so its info panel shows (Start menu > Equipment also works). One session covers every row of S1.
- **English in v1.44?** Likely yes: armour names, skills and item descriptions are English in v1.44 (translation.md parts 119, 201, 368). 113 weapon names are still Japanese (japanese-left.md).
- **Pictures**: `armour/exotic-armour-piece`, `armour/g-rank-armour-piece`, `armour/heavenly-storm-helmet`, `armour/origin-armour-piece`, `armour/sp-armour-piece`, `armour/sp-gem-example`, `g-rank-start/sr-skill-menu`, `g-rank/g-helmet-gr-rating`, `item-box/gear-preset-view`

### S2

- **How to reach**: Blacksmith / Smithy: Create Armour (a G Rank chest list, then highlight a material to get the green "where to get it" box), and the Smithy cat's Create Sigil list (our client sends sigil recipe tickets to the Master Felyne).
- **English in v1.44?** Likely yes: Smithy lists and item names are English; check the 130 item names left Japanese (japanese-left.md) are not the ones shown.
- **Pictures**: `g-rank-start/create-g-chest`, `g-rank-start/sigil-recipe-list`, `g-rank/sigil-filler-materials`, `items/card`, `items/crafting-material-source`

### S3

- **How to reach**: Hunter Navi window (Shift+C, or R1+R2 on a pad), three views: the three-panel top menu, the G Rank welcome page, and the HR page the first time you log in a new hunter.
- **English in v1.44?** Unknown: the Hunter Navi text sits in mhfpac (mostly English) but japanese-left.md lists it under "not checked".
- **Pictures**: `basics/hunter-guide-window`, `g-rank-start/card`, `g-rank-start/gr-welcome-window`, `g-rank-start/hunter-guide-menu`

### S4

- **How to reach**: Guild counter quest list > open the quest's details card (pages 1, 2, 3, 5 and 8 of one quest card for the mockups, one quest serves all; the G Star 1 / 7 / 8, Voljang and Supremacy quests named in the table). The two star-rating rows are the confirm window you get when you take a quest below your star rating.
- **English in v1.44?** Likely yes: quest titles, objectives and descriptions are English in the served quest files (11 side objectives in 10 event quests are not).
- **Pictures**: `events/festival-daily-quest-card`, `g-rank-start/burst-zerureusu-quest`, `g-rank-start/g-zinogre-quest`, `g-rank-start/guren-quest-card`, `g-rank-start/issen-deco-quest`, `g-rank-start/lower-star-rating`, `g-rank-start/voljang-quest`, `g-rank/star-rating-defence`, `hunter-rank/supremacy-quest-card`, `quests-food/card`, `quests-food/quest-card-1`, `quests-food/quest-card-2`, `quests-food/quest-card-3`, `quests-food/quest-card-5`, `quests-food/quest-card-8`

### S5

- **How to reach**: Guild counter > post a quest (recruit window): one shot with Mode Switch on HC (Hardcore) and the bento selector visible serves all four rows.
- **English in v1.44?** Likely yes (mhfpac window text is English; quest data from the server).
- **Pictures**: `basics/bento-quest-posting`, `basics/hardcore-toggle`, `hunter-rank/hardcore-toggle`, `quests-food/quest-post-bento-icon`

### S6

- **How to reach**: Guild: Guild Manager NPC (join / find a guild menus), Guild Hall store (Pugi Crackers highlighted; one shot serves both rows), Treasure Hunters NPC > Quests > Treasure Retrieval, and the Guild priority quest monster list.
- **English in v1.44?** Likely yes; the Guild priority list and the Treasure Hunters texts were not individually checked: unknown for those two.
- **Pictures**: `g-rank-start/pugi-crackers-shop`, `guild/guild-join-menus`, `guild/guild-store-menu`, `guild/treasure-retrieval-quest`, `hunter-rank/priority-monsters-list`

### S7

- **How to reach**: Diva Defense menus (Song Hall: Choose Prayer Gem, Utilise Prayer Gems...), the sigil list that shows the Hunter Soul sigil, the Song Sphere quest end page, and the Partnyaa Board.
- **English in v1.44?** Yes for Diva Defense (mhfsqd text has 0 Japanese, translation.md part 61); the Partnyaa Board is likely.
- **Pictures**: `events/activate-prayers`, `events/card`, `events/hunter-soul-sigil`, `events/partnyaa-board-souls`, `events/post-quest-spheres`, `events/prayer-gem-menu`

### S8

- **How to reach**: Start menu > Hunter Status > Guild Card, pages 1-7 (one session; 4/8 skills and 7/8 statistics need it, the other five were EDIT candidates but are cheaper to take in the same visit; use a hunter with skills, a few conquests and a Caravan Gem); Start menu > Options > Chat (basics/chat-options is the same screen as menus/chat-options, already done as a sample: reuse it).
- **English in v1.44?** Likely yes; the Hunter Rank titles in the Guild Card were never checked in game (translation.md "Check in game").
- **Pictures**: `basics/chat-options`, `menus/guild-card-page-1`, `menus/guild-card-page-2`, `menus/guild-card-page-3`, `menus/guild-card-page-4`, `menus/guild-card-page-5`, `menus/guild-card-page-6`, `menus/guild-card-page-7`

### S9

- **How to reach**: Not a game screen: a chart of 24 Diva weapons. Rebuild from our weapon data (the site has the names) or drop; nothing to retake.
- **English in v1.44?** n/a
- **Pictures**: `g-rank/diva-weapons`

Quest-card rows: pick quests that exist on our server (the Quest catalog has them) and, for the two guide mockups (`quest-card-1` ... `quest-card-8`), any quest whose card shows the same fields. Where two rows are the same screen (hardcore-toggle ×2 with bento-quest-posting, the two Guild Store pictures, the two star-rating dialogs, `g-rank-armour-piece` and `g-helmet-gr-rating`, the `card.webp` crops), one screenshot serves all.

## EDIT notes

- 74 pictures: 51 easy (flat panel or English already beside every label: about 10 minutes each with the sample method) and 23 medium (parchment, several rows, names to confirm: about 20-30 minutes each). Roughly **18 hours of work in all (51 x 10 min + 23 x 25 min), two to three days**, plus checking the 36 † name lists against the client.
- Method used for the samples: Pillow plus OpenCV inpainting for the Chinese glyphs, then DejaVu Sans (the font the guide author's English already uses, size 17) or Nimbus Sans Narrow Bold (the game's condensed bold) in the original colour; a paper-coloured band is cut where a heading line disappears. Side-by-sides: `/srv/devbot/.bot-logs/guide-images/*-before-after.png`.
- Pictures with the author's white-with-black-outline English overlay (quest search style) smudge a little after inpainting; at 1x it is hardly visible, at 2x it is. Parchment textures show as blurred patches under 2x zoom. If that is not acceptable, move those to RETAKE.
- `mhsx2g-window` (and its crop `tools/card`) is a third-party Japanese program, so DROP/replace rather than edit (about 60 labels).

## Other pictures on the site

- Play, setup and FAQ pages (`play.html`, `faq.html`, the redirect guides): no screenshots, only the Hunsterverse logo and item/monster icons. Nothing to do.
- `assets/og/**` (244 social cards): generated by us, English only.
- Icons, badges, monster icons and brand art: out of scope. (The icon/badge art may carry Japanese; not checked.)

## Per page

Verdict cell: `EDIT (easy|medium)`, `EDIT†` = names to confirm, `RETAKE S#` = shot group above. "Language" is the foreign text: ZH Traditional Chinese, JP Japanese, mixed (foreign plus the author's English), EN, none. English drafts in the last column come from reading the picture; marked `?` where unsure.

### guide-frontier-basics.html (31: OK 13, EDIT 12, RETAKE 4, DROP 2)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `basics/aoe-sigil-dome.webp` | guide-frontier-basics: Zenith Sigils | Snowy field with a translucent energy dome around hunters (AoE sigil) | none, none | OK |  |
| `basics/bento-menu.webp` | guide-frontier-basics: Lunchboxes and bentos | Bento NPC menu: Pack Bento, Buy Ingredients, Sell Items, Buy to Box, Use Bento … | EN, none | OK |  |
| `basics/bento-quest-posting.webp` | guide-frontier-basics: Lunchboxes and bentos | Quest posting (recruit) screen with the bento line highlighted | mixed, lots | RETAKE S5 | Quest posting (recruit) screen with the bento line highlighted |
| `basics/blue-tower-weapons.webp` | guide-frontier-basics: New Tower weapons | Six dark blue Tower weapons with Japanese names (Magnet Spike, SnS, DS, LS, GS,… | JP, few | EDIT† (medium) | マグネットスパイク ファントムディバイン => Magnet Spike - Phanto…; 片手剣 セイクリッドワールズ => Sword & Shield - Sacred Wor…; 双剣 レイヴンハート => Dual Swords - Raven Heart?; 太刀 ウィダーシンズ => Long Sword - Wither Sins?; 大剣 ウォーシップケイオス => Great Sword - Warship Chaos?; +2 more |
| `basics/card.webp` | database (card); guide-frontier (landing card); index (card) | Town map of the Mezeporta-like hub with small English labels | EN, none | OK |  |
| `basics/character-creation.webp` | guide-frontier-basics: Character creation | Character Creation screen, female hunter, menus on the left (tiny image) | none, few | OK |  |
| `basics/chat-filters-modes.webp` | guide-frontier-basics: Chat and gestures | Chat panel: filters list and send modes, English added next to ZH | mixed, few | EDIT (easy) | 傳送給Name => Send to Name (Private Chat, Englis…; 傳送給所在地 => City Chat (English present); 傳送給世界全體 => Global Chat (English present); 傳送給獵團全員 => Guild Chat (English present) |
| `basics/chat-options.webp` | guide-frontier-basics: Options worth changing now | Chat Options screen, list of chat settings with on/off values | ZH, lots | RETAKE S8 | Chat Options screen, list of chat settings with on/off values / same screen as menus/chat-options: reuse menus/chat-options-en.webp |
| `basics/daily-bonus-calendar.webp` | guide-frontier-basics: Daily Bonus | Daily Bonus calendar window with a Felyne and a grid of item rewards (tiny imag… | EN, none | OK |  |
| `basics/hardcore-toggle.webp` | guide-frontier-basics: Zerureusu weapon upgrades | Quest posting screen with Mode Switch set to HC, red English note | mixed, lots | RETAKE S5 | Quest posting screen with Mode Switch set to HC, red English note |
| `basics/hiden-cuff-materials.webp` | guide-frontier-basics: ZZ Update 1 | Table of Hiden materials for Basic/G/True cuffs (Souls, Ribbons, Merits) | EN, none | OK |  |
| `basics/hunter-guide-window.webp` | guide-frontier-basics: First login and settings | Hunter Navi window with task icons, instruction box and reward list | ZH, lots | RETAKE S3 | Hunter Navi window with task icons, instruction box and reward list |
| `basics/key-bindings.webp` | guide-frontier-basics: Options worth changing now | Key bindings screen with tabs and action/binding list | mixed, few | EDIT† (medium) | 移動‧前 => Move: Forward; 移動‧後 => Move: Back; 移動‧左 => Move: Left; 移動‧右 => Move: Right; 衝刺模式 => Dash Mode; +3 more |
| `basics/legendary-rasta-menu.webp` | guide-frontier-basics: Courses on the official servers | Legendary Rasta menu, English lines added under ZH | mixed, few | EDIT (easy) | 攀談 => Talk (English present); 檢視狀態 => Check Gear (English present); 訂立契約 => Contract (Premium Only) (English pres…; 伙伴 => Take Partner / Unlock Weapon (English p… |
| `basics/log-in-boost.webp` | guide-frontier-basics: Log In Boost | Log In Boost screen with weekly boxes, rewards and durations | mixed, few | EDIT (medium) | 還有1週 => 1 week left; 還有2週 => 2 weeks left; 還有3週 => 3 weeks left; 還有4週 => 4 weeks left |
| `basics/magnet-marker-icons.webp` | guide-frontier-basics: Magnet Spike | Three Magnet Spike marker icons (red, white, blue) | none, none | OK |  |
| `basics/magnet-spike-flow-chart.webp` | guide-frontier-basics: Magnet Spike | Flow chart of Magnet Spike moves (Extreme Style), Cutting and Impact modes | EN, none | OK |  |
| `basics/magnet-spike-stats.webp` | guide-frontier-basics: Magnet Spike | Magnet Spike weapon info: model and stat panel (attack 3456, fire 660) | JP, few | EDIT† (easy) | 絶爆狼斬鎚シンティラ => weapon name (Magnet Spike Cynth…; 攻撃力 => Attack; 斬れ味ゲージ => Sharpness; 火属性 => Fire; リーチ：中 => Reach: Medium; +1 more |
| `basics/magnetic-pin-qte.webp` | guide-frontier-basics: Magnet Spike | Magnetic Pin quick-time bar over a monster scene | ZH, few | EDIT (easy) | 拘束 => Restrain / Bind |
| `basics/options-menu.webp` | guide-frontier-basics: Options worth changing now | Options menus (High Grade On/Off): Display, Common, Rendering, Control, NPC, Ch… | EN, none | OK |  |
| `basics/partner-weapon-choices.webp` | guide-frontier-basics: Your Partner | Two partner characters with Dual Swords and Sword and Shield labels | EN, none | OK |  |
| `basics/premium-kit-list.webp` | (not used) | Premium kit store list with kit names, set counts and prices | mixed, few | DROP | Not used on any page (no <img> points at it): delete the file, nothing to translate. |
| `basics/pugi-farm-managers.webp` | guide-frontier-basics: My Tore | Three Pugi farm manager NPCs (Eldest, Middle, Youngest) | EN, none | OK |  |
| `basics/quest-end-menu.webp` | guide-frontier-basics: The tutorial quest | Quest end menu: Take Item, Send Item To Box, Send All To Box, Exit and Sell Ite… | EN, none | OK |  |
| `basics/standard-zenith-sigil-values.webp` | guide-frontier-basics: Zenith Sigils | Zenith sigil item info panel showing +3 / +2 values (RARE-11) | ZH, few | EDIT† (easy) | 再使用待機時間+12 => Cooldown +12; [辿]攻擊力 +3 => [Zenith?] Attack +3 (skill name …; 效果時間 +2 => Effect Duration +2; 詳細切替 => Switch Details |
| `basics/start-menu.webp` | guide-frontier-basics: The main menu | Start menu with ZH labels and English beside them (Quick Start, Choose Server, … | mixed, few | EDIT (easy) | 快速開始 => Quick Start (English present); 遊戲開始 => Choose Server (English present); 選項 => Options (English present); 結束 => Quit (English present) |
| `basics/step-up-lottery.webp` | (not used) | Step Up lottery screen: current step, gambles, extra items, banner for main pri… | mixed, few | DROP | Not used on any page (no <img> points at it): delete the file, nothing to translate. |
| `basics/talon-claw-crafting.webp` | guide-frontier-basics: Charms, talons and claws | Crafting tree of Charm / Talon to Taloncharm to Hunter Taloncharm | mixed, few | EDIT (medium) | 力量之護符 => Power Charm (English present); 力量之爪 => Power Talon (English present); 力量之護爪 => Power Taloncharm (English present); 守護之護符 => Armour Charm (English present); 守護之爪 => Armour Talon (English present); +2 more |
| `basics/town-map.webp` | guide-frontier-basics: The town and Hunter Rank 1 | Annotated town map with English labels (Departure Point, Blacksmith, Guild Mana… | EN, none | OK |  |
| `basics/weapon-up-sigil-roll.webp` | guide-frontier-basics: GR999 and Unlimited Mode | Zenith sigil item info panel (RARE-10) with +14/+5/+6 values | ZH, few | EDIT† (easy) | 磁斬鎚強化 => Magnet Spike Enhancement? (weapon-up); 攻擊力補正 => Attack Correction; 詳細切替 => Switch Details |
| `basics/zenith-sigil-item-icon.webp` | guide-frontier-basics: Zenith Sigils | Zenith sigil item icon with a name ribbon on a snowy background | JP, few | EDIT† (easy) | 汎用辿異シジル => Universal Zenith Sigil? |

### guide-frontier-guild.html (17: OK 4, EDIT 10, RETAKE 3, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `guild/adventure-boat-effects.webp` | guide-frontier-guild: Felyne Adventure Boat | Adventure boat window: current adventure land and active support effects | mixed, few | EDIT† (easy) | 《現在的冒險地》 => [Current Adventure Land]; 暗木茂盛之地 => Dark-Wood Thicket? (place); 【產生中的冒險支援效果】 => [Active Adventure Support Eff…; 報酬格+1 => Reward Slot +1 (English present); 冒險一定會成功 => Adventure always succeeds (English…; +1 more |
| `guild/adventure-boat.webp` | guide-frontier-guild: Felyne Adventure Boat | Felyne on a dock boat at night (scene) | none, none | OK |  |
| `guild/card.webp` | guide-frontier (landing card); index (card) | Guild hall entrance gate (crop used as a site card) | ZH, few | EDIT (easy) | 獵團小屋入口 (small in-world label) => Guild Hall E… / crop of guild-hall-entrance.webp: regenerate after it |
| `guild/cooking-facility.webp` | guide-frontier-guild: Guild Special Cooking | Guild cooking facility interior with stoves and a cook Felyne | ZH, few | EDIT (easy) | 獵團料理 => Guild Cuisine; 料理貓 => Cook Felyne |
| `guild/cooking-minigame.webp` | guide-frontier-guild: How cooking works | Cooking minigame timing bar and a Z SEC prompt | EN, none | OK |  |
| `guild/guild-apply-menu.webp` | guide-frontier-guild: Joining a guild | Guild apply menu bar: Mail the Guild Master / Apply / Back | ZH, few | EDIT (easy) | 寄信給獵團長 => Mail the Guild Master; 加入申請 => Apply to Join; 返回 => Back |
| `guild/guild-hall-entrance.webp` | guide-frontier-guild: The Guild Hall | Guild hall entrance gate and path | ZH, few | EDIT (easy) | 獵團小屋入口 (in-world label) => Guild Hall Entrance |
| `guild/guild-join-menus.webp` | guide-frontier-guild: Joining a guild | Guild join menus: Join/Create guild, Find a guild, search types; English note a… | ZH, lots | RETAKE S6 | Guild join menus: Join/Create guild, Find a guild, search types; English note added |
| `guild/guild-legendary-rasta.webp` | guide-frontier-guild: Guild Legendary Rasta | Legendary Rasta character render with a shield | none, none | OK |  |
| `guild/guild-manager-npc.webp` | guide-frontier-guild: Joining a guild | Guild manager NPC behind a desk, with a tiny sign above | ZH, few | EDIT (easy) | 獵團櫃檯 (tiny sign over the door) => Guild Count… |
| `guild/guild-pugi-buffs.webp` | guide-frontier-guild: Clan Poogies | Four Guild Pugi buff outfits with English descriptions | EN, none | OK |  |
| `guild/guild-quest-board.webp` | guide-frontier-guild: Quest givers | Guild quest board under a horn arch with an in-world label | ZH, few | EDIT (easy) | 任務看板 => Quest Board |
| `guild/guild-store-menu.webp` | guide-frontier-guild: Guild Store | Guild Store item list with a pig seller, Pugi Crackers highlighted, English note | mixed, lots | RETAKE S6 | Guild Store item list with a pig seller, Pugi Crackers highlighted, English note |
| `guild/reward-basket.webp` | guide-frontier-guild: Claiming treasures | Reward basket: comment and reward list on the left, party roles on the right | mixed, few | EDIT† (medium) | 屬性強化藥【全】 x3 => Elemental Boost Potion [All]? …; 擊破手套 x2 => Breaker Gloves? x2; 乾苔 x1 / 假面草 x1 / 深夜小羽 x2 => (materials, names…; 領取報酬 => Claim Reward; 領隊 / 負責狩獵 / 負責採集 / 負責搬運 / 負責陷阱 => Leader / Hu… |
| `guild/treasure-hunt-departure.webp` | guide-frontier-guild: Starting a hunt | Treasure hunt departure screen: destination list, team roles, Felyne asking to … | mixed, few | EDIT† (medium) | 目的地 => Destination; 尋寶隊 => Treasure Team; 領隊 / 負責狩獵 / 負責採集 / 負責搬運 / 負責陷阱 => Leader / Hu…; 請這樣出發喵？ => Depart like this, nya? |
| `guild/treasure-hunters-npc.webp` | guide-frontier-guild: Felyne Treasure Hunters | Treasure Hunters NPC stall with Quests and Rewards signs (English added) | mixed, few | EDIT (easy) | 獵團寶藏貓 => Guild Treasure Cat; 報酬領取籃 => Reward Basket |
| `guild/treasure-retrieval-quest.webp` | guide-frontier-guild: Getting treasures | Treasure Retrieval Quest list: letter with location and hint, quest owner list | mixed, lots | RETAKE S6 | Treasure Retrieval Quest list: letter with location and hint, quest owner list |

### guide-frontier-house.html (22: OK 12, EDIT 9, RETAKE 0, DROP 1)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `house/card.webp` | guide-frontier (landing card); index (card) | The three Pugi farm managers (Eldest, Middle, Youngest) | EN, none | OK |  |
| `house/chat-options-companions.webp` | guide-frontier-house: AI Companions | Chat Options list including companion chats (English labels, a few ZH values) | mixed, few | EDIT (easy) | 低 => Low; 可變 => Variable; 隨時 => Always |
| `house/farm-tools-cat.webp` | guide-frontier-house: Farm tools | Felyne by a tree stump in the farm area | none, none | OK |  |
| `house/guku-egg.webp` | guide-frontier-house: Getting your first Gu-ku | Guku egg in a nest with a Felyne | none, none | OK |  |
| `house/gukus.webp` | guide-frontier-house: Getting your first Gu-ku | Three Guku birds | none, none | OK |  |
| `house/halk-status.webp` | guide-frontier-house: Halks | Halk status menu: menu list, training instructions, level, elements and status … | mixed, lots | EDIT (medium) | 確認狀態 => Status (English present); 訓練指示 => Training (English present); 變更名字 => Name; 設定學習之書 => Abilities; 僱用伙伴喵 => Partnyaa; +3 more |
| `house/halk-training.webp` | guide-frontier-house: Halks | Halk menu: training instructions plus status panels (smaller copy of halk-statu… | mixed, lots | DROP | Smaller copy of halk-status; the text says the same. |
| `house/halk.webp` | guide-frontier-house: Halks | Illustration of a Halk (small grey dragon) on a rock | none, none | OK |  |
| `house/infinite-insect-spot-map.webp` | guide-frontier-house: Gu-ku Cooking | Map with the Infinite Insect Spot marked (English label added) | EN, none | OK |  |
| `house/legendary-rasta-items.webp` | guide-frontier-house: Legendary Rastas | Legendary Rasta item settings list with ON/OFF toggles, English names beside ZH | mixed, few | EDIT (medium) | 道具設定 => Item Settings; 【擁有道具】 天廊任務用 => [Owned Items] For Tower Quests; 生命粉塵 / 解毒的粉塵 / 睡眠的粉塵 / 麻痺的粉塵 / 自然的粉塵 / 鬼人笛 / … |
| `house/npc-options-priority.webp` | guide-frontier-house: AI Companions | NPC Menu priority list with ON toggles and a note | EN, none | OK |  |
| `house/partner-confirm.webp` | guide-frontier-house: Getting a Partner | Small confirm dialog before creating a partner (Gender, Personality, Weapon, Ye… | mixed, few | EDIT† (easy) | 決定之後就無法進行變更。確定進行以下設定嗎？ => Once confirmed, thi…; 《性別》《性格》《初期武器種》 => Gender / Personality / Wea…; ※能夠使用的武器種，會根據伙伴的成長進行解放。 => Usable weapon type… |
| `house/partner-personalities.webp` | guide-frontier-house: Getting a Partner | Partner personality choices for Male and Female | EN, none | OK |  |
| `house/partnyaa-board.webp` | guide-frontier-house: Partnya board | Partnyaa notice board with cat ears, in-world label | ZH, few | EDIT (easy) | 伙伴喵看板 => Partnyaa Board |
| `house/partnyaa-creation.webp` | guide-frontier-house: Felyne Partnyas | Partnyaa creation menu: coat pattern type list | ZH, few | EDIT† (easy) | 花紋類型 => Pattern Type; 艾路 => Airou?; 梅拉路 => Melarou?; 美短 => American Shorthair?; 白 => White; +2 more |
| `house/pugi-carried-items.webp` | guide-frontier-house: Poogie menu | Pugi carried items list with ZH names and English names beside them | mixed, few | EDIT (easy) | 回復藥 => Potions (English present); 回復藥‧大 => Mega Potions; 解毒藥 => Antidotes; 元氣飲料 => Energy Drinks; 強走藥 => Power Juices; +1 more |
| `house/pugi-dirt-pile.webp` | guide-frontier-house: Taking a Poogie on quests | Dirt pile in the Pugi farm | none, none | OK |  |
| `house/pugi-facility-board.webp` | guide-frontier-house: Taking a Poogie on quests | Pugi facility board: change facility assignment | mixed, few | EDIT (easy) | 配置變更 => Change Assignment; 出發用設施 => Facility In Use (English small label…; 讓他休息 (x2) => Let him rest; 煙蕈 / 巴帝 / 米斯堤 => Pugi names (fine as is) |
| `house/pugi-manager-menu.webp` | guide-frontier-house: Manager menu | Pugi manager menu: Tutorial, Talk, Gift Clothing... | EN, none | OK |  |
| `house/pugi-managers.webp` | guide-frontier-house: Starting out | The three Pugi managers (small) | EN, none | OK |  |
| `house/pugi-menu.webp` | guide-frontier-house: Poogie menu | Pugi menu: Check Status, Expand Pugi facilities, Increase Pugi Count... | EN, none | OK |  |
| `house/rasta-bar-menu.webp` | guide-frontier-house: Getting a Partner | Legendary Rasta menu at the bar, English lines under ZH | mixed, few | EDIT (easy) | 攀談 => Talk (English present); 檢視狀態 => Check Gear (English present); 訂立契約 => Contract (Premium Only) (English pres…; 伙伴 => Take Partner / Unlock Weapon (English p… |

### guide-frontier-menus.html (40: OK 29, EDIT 4, RETAKE 7, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `menus/card.webp` | database (card); guide-frontier (landing card); index (card) | Start-menu list entries: Personal Status, Guild Card, Equipment Details, Tower … | EN, none | OK | already English; typo "Equipment Datails" |
| `menus/chat-filters-modes.webp` | guide-frontier-menus: Chat | Chat pane Chat Filters list (English) and Chat Modes list (ZH labels with Engli… | mixed, few | EDIT (easy) | 傳送給Name => Private Chat (Whisper to Name); 傳送給所在地 => City Chat; 傳送給世界全體 => Global Chat; 傳送給獵團全員 => Guild Chat |
| `menus/chat-options.webp` | guide-frontier-menus: Options menus | Chat Options menu (English) with a few ZH values | mixed, few | EDIT (easy) | 低 => Low; 可變 => Variable; 隨時 => Always / **sample done: menus/chat-options-en.webp** |
| `menus/common-options.webp` | guide-frontier-menus: Options menus | Common Options menu (English) with one ZH value | mixed, few | EDIT (easy) | 可變 => Variable (HP / Stamina Bar Length) |
| `menus/community-menu.webp` | guide-frontier-menus: Community menus | Community menu list: Friends List, Mail, Official Site, Player Info, Joinable t… | EN, none | OK |  |
| `menus/control-bindings.webp` | guide-frontier-menus: Control bindings | Control Bindings window, Controller > Inputs tab; headings English, action name… | mixed, few | EDIT† (medium) | 移動・前 => Move: Forward; 移動・後 => Move: Back; 移動・左 => Move: Left; 移動・右 => Move: Right; 衝刺模式 => Dash Mode; +3 more |
| `menus/control-options.webp` | guide-frontier-menus: Options menus | Control Options list with English notes by the guide author | EN, none | OK |  |
| `menus/display-options.webp` | guide-frontier-menus: Options menus | Display Options list with English notes | EN, none | OK |  |
| `menus/guild-card-page-1.webp` | guide-frontier-menus: Guild Card | Guild Card page 1/8 basic information (mockup with English placeholders by the … | mixed, few | RETAKE S8 | Guild Card page 1/8 basic information (mockup with English placeholders by the guide autho |
| `menus/guild-card-page-2.webp` | guide-frontier-menus: Guild Card | Guild Card page 2/8 subscription (course) info, mostly English placeholders | mixed, few | RETAKE S8 | Guild Card page 2/8 subscription (course) info, mostly English placeholders |
| `menus/guild-card-page-3.webp` | guide-frontier-menus: Guild Card | Guild Card page 3 equipment: Quest Set (English) and Town Set (ZH item names) | mixed, few | RETAKE S8 | Guild Card page 3 equipment: Quest Set (English) and Town Set (ZH item names) |
| `menus/guild-card-page-4.webp` | guide-frontier-menus: Guild Card | Guild Card page 4/8 skills: skill point table by slot plus list of active skills | mixed, lots | RETAKE S8 | Guild Card page 4/8 skills: skill point table by slot plus list of active skills |
| `menus/guild-card-page-5.webp` | guide-frontier-menus: Guild Card | Guild Card page 5 Caravan Gem info: gem colours, Caravan points, rank, gem skil… | mixed, few | RETAKE S8 | Guild Card page 5 Caravan Gem info: gem colours, Caravan points, rank, gem skills |
| `menus/guild-card-page-6.webp` | guide-frontier-menus: Guild Card | Guild Card page 6 Conquests: kill counts per monster, GR armour suitability | mixed, few | RETAKE S8 | Guild Card page 6 Conquests: kill counts per monster, GR armour suitability |
| `menus/guild-card-page-7.webp` | guide-frontier-menus: Guild Card | Guild Card page 7 statistics (battle record, VS quests, hunter rank) with an En… | mixed, few | RETAKE S8 | Guild Card page 7 statistics (battle record, VS quests, hunter rank) with an English point |
| `menus/hunter-status-menu.webp` | guide-frontier-menus: Hunter Status menus | Hunter Status menu list: Personal Status, Guild Card, Equipment Details ... Tow… | EN, none | OK |  |
| `menus/item-selected-menu.webp` | guide-frontier-menus: Start menu | Item Selected menu (Discard, Give to Player ...) and Combination menu | EN, none | OK |  |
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
| `menus/npc-options.webp` | guide-frontier-menus: Options menus; guide-frontier (landing card) | NPC Menu: Legendary Rasta, Partner, Partnya, Rasta, Fosta, Temporary Rasta ON/O… | EN, none | OK |  |
| `menus/npc-partnyaa-manager.webp` | guide-frontier-menus: House facility NPCs | My Tore's Partnya manager, a dark cat in a flower field | none, none | OK |  |
| `menus/npc-pugi-farm-cat-manager.webp` | guide-frontier-menus: House facility NPCs | My Tore's cat store manager, a white cat at a counter | none, none | OK |  |
| `menus/npc-store-sweetheart.webp` | guide-frontier-menus: Town Square NPCs | The General Store NPC in a pink dress | none, none | OK |  |
| `menus/npc-tower-weapons-cat.webp` | guide-frontier-menus: Blacksmith NPCs | The Tower Gear Felyne NPC | none, none | OK |  |
| `menus/options-menu.webp` | guide-frontier-menus: Options menus | Two Options menus side by side (High Grade on and off) | EN, none | OK |  |
| `menus/receive-items-menu.webp` | guide-frontier-menus: Lunchboxes | Receive Items menu: Event, Purchased, Compensation, Promotional Items | EN, none | OK |  |
| `menus/rendering-options.webp` | guide-frontier-menus: Options menus | Rendering Options (High Grade only) switches and Confirm button | EN, none | OK |  |
| `menus/sound-options.webp` | guide-frontier-menus: Options menus | Sound options: Music (BGM) and Sound Effects (SE) | EN, none | OK |  |
| `menus/start-menu.webp` | guide-frontier-menus: Start menu | Start menu list: Items ... Quit / Restart | EN, none | OK |  |
| `menus/subscription-npc-menu.webp` | (not used) | Subscription NPC menu: Manual, Title Quests, Ticket Exchange, Receive Items, Up… | EN, none | OK | Not on any page. |
| `menus/warehouse-menu.webp` | guide-frontier-menus: Warehouse | Warehouse menu: Item Warehouse, Equipment Warehouse, Instructions, Rename Wareh… | EN, none | OK |  |

### guide-frontier-items.html (6: OK 2, EDIT 2, RETAKE 2, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `items/card.webp` | database (card); guide-frontier (landing card); index (card) | Crop of the crafting screen: armour list and required materials (site card thum… | mixed, lots | RETAKE S2 | Crop of the crafting screen: armour list and required materials (site card thumbnail) / crop of crafting-material-source.webp: regenerate after it |
| `items/crafting-material-source.webp` | guide-frontier-items: Finding where a material comes from | Crafting screen: armour list, required materials and a green box telling where … | mixed, lots | RETAKE S2 | Crafting screen: armour list, required materials and a green box telling where a material  |
| `items/ferias-item-search.webp` | guide-frontier-items: Ferias | Ferias website item search: pasted OCR'd item name, result table with JP / CN /… | mixed, few | OK | The foreign names are the demonstrated data (JP/CN/EN columns); top strip is a screenshot of an image editor set to Chin |
| `items/ferias-monster-search.webp` | guide-frontier-items: Ferias | Ferias item search by monster name 'kut ku', list of JP/CN/EN material names wi… | mixed, lots | OK | The JP/CN name columns are the point of the picture (EN column is next to them). The overlaid in-game popups already hav |
| `items/source-line-gathering.webp` | guide-frontier-items: Finding where a material comes from | In-game material source popup: required materials list and 'obtainable from' li… | ZH, few | EDIT† (medium) | 【必要素材】 => [Required Materials]; 怪鳥的優鱗 => Kut-Ku Excellent Scale; 雙子螢火蟲 => Twin Firefly; 又細又尖的牙 => Thin Pointed Fang?; 0(999)/ 3個 => 0(999)/ 3 (個 = pcs); +1 more |
| `items/source-line-monster.webp` | guide-frontier-items: Finding where a material comes from | In-game material source popup (monster material): required materials and 'obtai… | ZH, few | EDIT† (medium) | 【必要素材】 => [Required Materials]; 怪鳥的優鱗 => Kut-Ku Excellent Scale; 雙子螢火蟲 => Twin Firefly; 又細又尖的牙 => Thin Pointed Fang?; 可透過《G級》《怪鳥》獲得。 => Obtainable via G Rank, Yian… |

### guide-frontier-item-box.html (9: OK 6, EDIT 2, RETAKE 1, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `item-box/box-main-menu.webp` | guide-frontier-item-box: Using the box | Item box main menu: Deposit, Take, Equip, Pugi Cuff, Manual Sort, Sell... | EN, none | OK |  |
| `item-box/card.webp` | database (card); guide-frontier (landing card); index (card) | Grid of armour piece icons in the equipment box (no text) | none, none | OK |  |
| `item-box/choose-set.webp` | guide-frontier-item-box: Equipping gear | Choose Set menu: Quest Set, Town Set, Rasta Set | EN, none | OK |  |
| `item-box/combine-menu.webp` | guide-frontier-item-box: Using the box | Combine menu: 2 Items, 3 Items, List | EN, none | OK |  |
| `item-box/equip-menu.webp` | guide-frontier-item-box: Using the box | Equip menu: Equip, Edit Preset, Equip Preset, Register Preset, Use Town Set... | EN, none | OK |  |
| `item-box/gear-preset-view.webp` | guide-frontier-item-box: Gear presets | Saved gear preset: weapon, five armour pieces with decorations, and activated s… | ZH, lots | RETAKE S1 | Saved gear preset: weapon, five armour pieces with decorations, and activated skills |
| `item-box/sell-menu.webp` | guide-frontier-item-box: Using the box | Sell menu: Equips, Gems, Sigils | EN, none | OK |  |
| `item-box/sorted-armour.webp` | guide-frontier-item-box: Sorting your equipment box | Equipment box armour page sorted in rows of matching sets | ZH, few | EDIT† (easy) | 輝煌F頭盔 (selected item name in the footer) => B…; 175000z (price, fine) |
| `item-box/sorted-weapons.webp` | guide-frontier-item-box: Sorting your equipment box | Equipment box weapon page sorted by type | ZH, few | EDIT† (easy) | 長羽子板 (selected item name in footer) => Long H… |

### guide-frontier-weapons.html (8: OK 6, EDIT 2, RETAKE 0, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `weapons/bow-info-screen.webp` | guide-frontier-weapons: Bows | Bow weapon information window pages 1-4 (template with English placeholders) | EN, none | OK |  |
| `weapons/bowgun-info-screen.webp` | guide-frontier-weapons: Bowguns | Bowgun information window pages 1-4 (template) | EN, none | OK |  |
| `weapons/bowgun-layout.webp` | guide-frontier-weapons: Bowguns | Bowgun window label reference: ammo types, rapid fire, reload speed, recoil, up… | mixed, lots | EDIT (medium) | 通常彈 => Normal S.; 貫通彈 => Pierce S.; 散彈 => Pellet S.; 徹甲榴彈 => Crag S.; 擴散彈 => Cluster S.; +9 more |
| `weapons/card.webp` | database (card); guide-frontier (landing card); index (card) | Melee weapon information window template (Weapon Name, Attack, Sharpness, Eleme… | EN, none | OK |  |
| `weapons/melee-weapon-info.webp` | guide-frontier-weapons: The melee weapon screen | Two melee weapon information windows (template with English placeholders) | EN, none | OK |  |
| `weapons/sharpness-gou-armour.webp` | guide-frontier-weapons: Gou weapon boosts | Two sharpness bars, without and with Gou armour pieces | EN, none | OK |  |
| `weapons/sharpness-levels.webp` | guide-frontier-weapons: Sharpness | Eight sharpness colours with raw/element multipliers | EN, none | OK |  |
| `weapons/sigil-slot-examples.webp` | guide-frontier-weapons: Sigils | Two G Rank weapon description windows showing sigil, decoration and empty slots… | mixed, few | EDIT† (medium) | 擁有天搖地動之力的大劍。外觀看來厚重，其實很輕巧。 => A greatsword wit…; 粉碎萬物的衝擊可劈地衝天。 => Its object-shattering impact…; 《遲悠武器》(?) => (weapon category tag); 獵人類型：劍士 => Hunter Type: Blademaster; 會心率 => Affinity; +2 more |

### guide-frontier-armour.html (15: OK 1, EDIT 8, RETAKE 6, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `armour/armour-skill-points.webp` | guide-frontier-armour: Armour stats and skills | Guild Card style skill page: skill tree list with points +4 +3 +5 +3 | ZH, few | EDIT† (easy) | 【技能系統：技能點數】 => [Skill Tree: Skill Points]; 防禦性能 => Defense?; 鋭利度 => Sharpness; 砲術師 => Artillery; 壓力 => Pressure |
| `armour/armour-stat-labels.webp` | guide-frontier-armour: Armour stats and skills | Armour stat labels (Rarity, Defense, resistances) with English already beside e… | mixed, few | EDIT (easy) | 等級 => Rarity; 防禦力 => Defense; 火耐性 => Fire Res; 水耐性 => Water Res; 雷耐性 => Lightning Res; +2 more |
| `armour/boost-skill-blue.webp` | guide-frontier-armour: Muscle Boost | Skill list during a quest with Muscle Boost active (blue names) | ZH, few | EDIT† (easy) | 穿龍棍技【穿凰】 => Tonfa Skill [Piercing Phoenix]?; 劍術+2 => Fencing +2; 格鬥王 => Martial Arts? |
| `armour/boost-skill-grey.webp` | guide-frontier-armour: Muscle Boost | Skill list with greyed boostable skills and light blue arrows | ZH, few | EDIT† (easy) | 穿龍棍技【穿凰】 => Tonfa Skill [Piercing Phoenix]?; 劍術+1 => Fencing +1; 體術 => Martial Arts? |
| `armour/card.webp` | database (card); guide-frontier (landing card); index (card) | Zoomed crop of the armour skill page (site card thumbnail) | ZH, few | EDIT (easy) | 能系統：技能點數 => Skill Tree: Skill Points (cropped); 性能/度/師 => cropped skill names / crop of armour-skill-points.webp: regenerate after it |
| `armour/exotic-armour-piece.webp` | guide-frontier-armour: Exotic armour | Exotic armour helmet info screen (built-in skill, rarity 7) | ZH, lots | RETAKE S1 | Exotic armour helmet info screen (built-in skill, rarity 7) |
| `armour/g-rank-armour-piece.webp` | guide-frontier-armour: G Rank armour | G Rank helmet info screen (G mark, rarity 7, GR 7) | ZH, lots | RETAKE S1 | G Rank helmet info screen (G mark, rarity 7, GR 7) |
| `armour/gou-armour-materials.webp` | guide-frontier-armour: Gou armour and its upgrades | Gou armour piece: required materials list (English item names) plus info box | mixed, few | EDIT (medium) | 【必要素材】 => [Required Materials]; 個 (after counts 1/5/5/8) => remove (show x1, …; Gou armour description (3 lines) => English t…; 《剛種防具》Gou Armour => already English; 可裝備類型 / 稀有度 / 鑲嵌槽 => Equip Type / Rarity / Sl… |
| `armour/heavenly-storm-helmet.webp` | guide-frontier-armour: Gou armour and its upgrades | Heavenly Storm armour helmet info screen | ZH, lots | RETAKE S1 | Heavenly Storm armour helmet info screen |
| `armour/hunter-t-shirt.webp` | guide-frontier-armour: Armour and icon colours | Hunter T-Shirt info screen (white shirt, defense 8) | ZH, few | EDIT (medium) | 狩獵人T恤 => Hunter T-Shirt; 等級 => Rarity; 防禦力 => Defense; 火耐性/水耐性/雷耐性/龍耐性/冰耐性 => Fire/Water/Lightning/D… |
| `armour/inagami-gx1-gem.webp` | guide-frontier-armour: G Rank Decorations | Inagami Blademaster GX1 gem info (skills Stylish +3 etc.) | mixed, few | EDIT† (easy) | 【精鍊的裝飾品】 => [Refined Decoration]?; 雅深劍珠GX1 => Inagami Blademaster GX1 Gem; 巧流 => Stylish; 一閃 => Issen; 達人 => Expert; +1 more / same file twice (byte-identical): edit once |
| `armour/origin-armour-piece.webp` | guide-frontier-armour: Gou armour and its upgrades | Origin (GX) Gou-line armour piece: info screen plus upgraded piece stats | ZH, lots | RETAKE S1 | Origin (GX) Gou-line armour piece: info screen plus upgraded piece stats |
| `armour/pet-capture-chance.webp` | guide-frontier-armour: Short unlocking guides | Table of pet capture chances by monster | EN, none | OK |  |
| `armour/sp-armour-piece.webp` | guide-frontier-armour: SP armour and SP gems | SP armour helmet info screen (SP white, rarity 7, 1 slot) with stat panel | ZH, lots | RETAKE S1 | SP armour helmet info screen (SP white, rarity 7, 1 slot) with stat panel |
| `armour/sp-gem-example.webp` | guide-frontier-armour: SP armour and SP gems | SP gem info window (Artisan +10 example) with English caption at bottom | mixed, few | RETAKE S1 | SP gem info window (Artisan +10 example) with English caption at bottom |

### guide-frontier-monsters.html (2: OK 2, EDIT 0, RETAKE 0, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `monsters/card.webp` | guide-frontier (landing card) | Large red UNKNOWN banner (card image for the monsters section) | EN, none | OK |  |
| `monsters/unknown-banner.webp` | guide-frontier-monsters: Unknown invasion | Red UNKNOWN banner that fills the screen when Unknown invades a quest | EN, none | OK |  |

### guide-frontier-tools.html (22: OK 18, EDIT 2, RETAKE 0, DROP 2)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `tools/card.webp` | database (card); guide-frontier (landing card) | Crop of the MHSX2G Japanese armour-set builder window, used as a section card | JP, lots | DROP | Thumbnail crop of mhsx2g-window; follows it (use a crop of the set-builder screenshot). |
| `tools/desert-map.webp` | guide-frontier-tools: Desert | Hand-drawn map of the Desert with numbered areas and gathering icons | EN, none | OK |  |
| `tools/ferias-armour-page.webp` | guide-frontier-tools: English Ferias and Loxxol script | Japanese Ferias armour page, shown 'before translation' | JP, lots | OK | Intentionally Japanese: the figcaption says 'before translation' (counterpart to the English Ferias script). Keep. |
| `tools/flower-field-map.webp` | guide-frontier-tools: Flower Field | Hand-drawn map of the Flower Field with numbered areas and gathering icons | EN, none | OK |  |
| `tools/forest-and-hills-map.webp` | guide-frontier-tools: Forest and Hills | Hand-drawn map of the Forest and Hills with numbered areas and gathering icons | none, none | OK |  |
| `tools/gorge-map.webp` | guide-frontier-tools: Gorge | Hand-drawn map of the Gorge with numbered areas and gathering icons | EN, none | OK |  |
| `tools/great-forest-map.webp` | guide-frontier-tools: Great Forest | Hand-drawn map of the Great Forest with numbered areas and gathering icons | none, none | OK |  |
| `tools/highlands-map.webp` | guide-frontier-tools: Highlands | Hand-drawn map of the Highlands with numbered areas and gathering icons | EN, none | OK |  |
| `tools/jungle-map.webp` | guide-frontier-tools: Jungle | Hand-drawn map of the Jungle with numbered areas and gathering icons | none, none | OK |  |
| `tools/loxxol-monster-list.webp` | guide-frontier-tools: English Ferias and Loxxol script | Top of the Loxxol hitbox (肉質図鑑) monster list page; monster names in English | JP, few | EDIT (easy) | 肉質図鑑モンスターリスト => Hitbox Monster List (Hit-zone…; 肉質図鑑 完成 => Hitbox Encyclopedia - Complete; paragraph (2 lines, small): 色の濃さで弱点部位を表現してみまし… |
| `tools/mhsx2g-window.webp` | guide-frontier-tools: MHSX2G armour set builder | MHSX2G armour set builder window: search conditions, skill list, results table,… | mixed, lots | DROP | Third-party Japanese tool (not our client): about 60 labels, cannot be retaken in game. Replace with a screenshot of our own English /set-builder.html (the page already says so) or drop. |
| `tools/painted-falls-map.webp` | guide-frontier-tools: Painted Falls | Hand-drawn map of the Painted Falls with numbered areas and gathering icons | none, none | OK |  |
| `tools/polar-sea-map.webp` | guide-frontier-tools: Polar Sea (G Rank) | Hand-drawn map of the Polar Sea (G Rank) with numbered areas and gathering icons | none, none | OK |  |
| `tools/sigil-result-tooltip.webp` | guide-frontier-tools: Sigil Hunter | Sigil crafting result window with an English hover tooltip added by the guide a… | ZH, few | EDIT† (medium) | 生產結果 => Production Result; 【特殊效果】 => [Special Effects]; [劍斧]防禦 => [Switch Axe] Defense?; 誘餌 => Bait; 屬性值 : +2 => Element Value : +2; +3 more |
| `tools/snowy-mountains-map.webp` | guide-frontier-tools: Snowy Mountains | Hand-drawn map of the Snowy Mountains with numbered areas and gathering icons | none, none | OK |  |
| `tools/swamp-map.webp` | guide-frontier-tools: Swamp | Hand-drawn map of the Swamp with numbered areas and gathering icons | none, none | OK |  |
| `tools/tidal-island-map.webp` | guide-frontier-tools: Tidal Island | Hand-drawn map of the Tidal Island with numbered areas and gathering icons | EN, none | OK |  |
| `tools/tower-a-map.webp` | guide-frontier-tools: Tower A | Hand-drawn map of the Tower A with numbered areas and gathering icons | none, none | OK |  |
| `tools/tower-b-map.webp` | guide-frontier-tools: Tower B | Hand-drawn map of the Tower B with numbered areas and gathering icons | none, none | OK |  |
| `tools/tower-base-camp-map.webp` | guide-frontier-tools: Tower Base Camp | Hand-drawn map of the Tower Base Camp with numbered areas and gathering icons | none, none | OK |  |
| `tools/volcano-map.webp` | guide-frontier-tools: Volcano | Hand-drawn map of the Volcano with numbered areas and gathering icons | none, none | OK |  |
| `tools/white-lake-map.webp` | guide-frontier-tools: White Lake | Hand-drawn map of the White Lake with numbered areas and gathering icons | EN, none | OK |  |

### guide-frontier-hunter-rank.html (15: OK 3, EDIT 8, RETAKE 3, DROP 1)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `hunter-rank/book-of-secrets-status.webp` | guide-frontier-hunter-rank: The Book of Secrets stats and Attack Ceiling | Book of Secrets status panel (weapon, SR, SRP, buffs) | mixed, few | EDIT† (easy) | 秘傳書狀態 => Book of Secrets Status; 重弩 => Heavy Bowgun; 裝備 => Equipped; 嵐之型 => Storm Style?; 無 => None; +1 more |
| `hunter-rank/card.webp` | guide-frontier (landing card); index (card) | Enlarged crop of the Book of Secrets status panel (site card thumbnail) | mixed, few | EDIT (easy) | 秘傳書狀態 => Book of Secrets Status; 重弩 => Heavy Bowgun / crop of book-of-secrets-status.webp: regenerate after it |
| `hunter-rank/challenge-npc-menu.webp` | guide-frontier-hunter-rank: The My Mission room | Challenge NPC menu: Select Challenge, Change Challenge Set, SR Stat Mission, Ma… | EN, none | OK |  |
| `hunter-rank/gou-armour-materials.webp` | guide-frontier-hunter-rank: Gou armour | Gou armour piece: required materials (English names) plus info box | mixed, few | EDIT (medium) | 【必要素材】 => [Required Materials]; 個 (after counts) => remove; Gou armour description (3 lines) => English t…; 可裝備類型 / 稀有度 / 鑲嵌槽 => Equip Type / Rarity / Sl… |
| `hunter-rank/gou-weapon-materials.webp` | guide-frontier-hunter-rank: Gou weapons | Gou weapon (blade) required materials list overlaid with English, plus info box | mixed, few | EDIT† (medium) | 【必要素材】 => [Required Materials]; 霧龍討伐 => Chameleos Proofs (English overlaid, o…; 古龍種的剛 => Generic Gou Mat? (overlaid); 古龍種的殼 => Elder Dragon Shell? (overlaid); 古龍種的鱗 => Elder Dragon Scale? (overlaid); +3 more |
| `hunter-rank/guild-master.webp` | guide-frontier-hunter-rank: Basics | Guild Master portrait (tiny) | none, none | OK |  |
| `hunter-rank/hardcore-toggle.webp` | guide-frontier-hunter-rank: Hardcore monsters | Quest posting screen with Mode Switch set to HC and red English note | mixed, lots | RETAKE S5 | Quest posting screen with Mode Switch set to HC and red English note |
| `hunter-rank/hiden-upgrade-flow.webp` | guide-frontier-hunter-rank: The grind in short | Flow chart: Style Rank and G Rank 500 Hiden upgrades (White Tiger, Military Bla… | mixed, few | EDIT (medium) | 白虎 => White Tiger (English present); 玄武 => Military Black (English present); 朱雀 => Crimson Bird (English present); 青龍 => Azure Dragon (English present); (序) / (中) / (極) / (天) => (Low) / (Mid) / (Hig… |
| `hunter-rank/mission-quest-window.webp` | guide-frontier-hunter-rank: The My Mission room; guide-frontier (landing card) | My Mission quest window: reward, condition, limitations (all English), one butt… | mixed, few | EDIT (easy) | 決定 => Confirm / OK |
| `hunter-rank/my-mission-status.webp` | guide-frontier-hunter-rank: My Missions | My Mission status banner: Book of Secrets training mission, hunt target and cou… | ZH, few | EDIT (easy) | 秘伝書育成任務 => Book of Secrets Training Mission; 第132回 => No. 132; 狩獵「棘龍」 => Hunt [Espinas]; 限定SR100以上的任務 => Quests of SR100 or higher only; 【HC限定】 => [HC Only]; +2 more |
| `hunter-rank/priority-monsters-list.webp` | guide-frontier-hunter-rank: The grind in short | Guild priority quest monster list (SR Low/Mid/High/Top and GR Low/Mid/High), En… | mixed, lots | RETAKE S6 | Guild priority quest monster list (SR Low/Mid/High/Top and GR Low/Mid/High), English added |
| `hunter-rank/pugi-farm-intro.webp` | guide-frontier-hunter-rank: HR4: My Tore | Cropped fragment of the guide page text (headings HR5, SP, Gou Quests and Gear;… | EN, none | DROP | A cut-off screenshot of the original guide page (its own text and headings); adds nothing, shows no game. |
| `hunter-rank/skip-mission-prompt.webp` | guide-frontier-hunter-rank: The My Mission room | Prompt: skip mission for 4 Mission Tickets? Yes/No | mixed, few | EDIT† (easy) | 秘傳教官 S => Book of Secrets Instructor S; 如何？ => How about it? |
| `hunter-rank/supremacy-quest-card.webp` | guide-frontier-hunter-rank: Supremacy quests | Supremacy (霸種) quest card: objectives, difficulty 9 stars, SR limit | ZH, lots | RETAKE S4 | Supremacy (霸種) quest card: objectives, difficulty 9 stars, SR limit |
| `hunter-rank/yellow-guildie.webp` | guide-frontier-hunter-rank: After the tutorial | Yellow-outfit Guildie NPC portrait (small) | none, none | OK |  |

### guide-frontier-g-rank-start.html (21: OK 7, EDIT 1, RETAKE 13, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `g-rank-start/burst-zerureusu-quest.webp` | guide-frontier-g-rank-start: G Rank Series 3 | Quest info card (Burst Zerureusu / Zerureusu hunt) next to monster art | ZH, lots | RETAKE S4 | Quest info card (Burst Zerureusu / Zerureusu hunt) next to monster art |
| `g-rank-start/card.webp` | guide-frontier (landing card); index (card) | Crop of the G Rank welcome (Hunter Navi) window, used as a site card thumbnail | ZH, lots | RETAKE S3 | Crop of the G Rank welcome (Hunter Navi) window, used as a site card thumbnail / crop of gr-welcome-window.webp: regenerate after it |
| `g-rank-start/create-g-chest.webp` | guide-frontier-g-rank-start: G Rank Series 1 | Blacksmith armour creation list (G chest pieces) with prices and required mater… | ZH, lots | RETAKE S2 | Blacksmith armour creation list (G chest pieces) with prices and required materials |
| `g-rank-start/furogada-set.webp` | guide-frontier-g-rank-start: G Rank Series 2 | Furogada armour set renders (male and female) | none, none | OK |  |
| `g-rank-start/g-pugi-cuff.webp` | guide-frontier-g-rank-start: Poogie Costumes and Skill Cuffs | G Pugi cuff info: Obscurity +4, Guard +2, RARE-6, with English skill names | mixed, few | EDIT† (easy) | G雌伏鈕扣SA1 => G Pugi Cuff SA1? (item name); 雌伏 / 防禦性能 => Obscurity / Guard (English prese…; 詳細 => Details |
| `g-rank-start/g-zinogre-quest.webp` | guide-frontier-g-rank-start: G Rank Series 3 | G Zinogre (G star 8) quest card next to monster art | ZH, lots | RETAKE S4 | G Zinogre (G star 8) quest card next to monster art |
| `g-rank-start/g8-dual-swords.webp` | guide-frontier-g-rank-start: G8 event weapons | Render of a pair of dual swords | none, none | OK |  |
| `g-rank-start/gr-welcome-window.webp` | guide-frontier-g-rank-start: Hunter Navi tasks | Hunter Navi window for G Rank: welcome, craft G Rank armour, reward list | ZH, lots | RETAKE S3 | Hunter Navi window for G Rank: welcome, craft G Rank armour, reward list |
| `g-rank-start/guild-master-gsr.webp` | guide-frontier-g-rank-start: First steps in G Rank | Guild Master NPC in the Guild hall (game scene) | none, none | OK |  |
| `g-rank-start/guren-quest-card.webp` | guide-frontier-g-rank-start: G Rank Series 1 | G Star 7 quest card (highland hunt) beside a monster render, card is small | ZH, lots | RETAKE S4 | G Star 7 quest card (highland hunt) beside a monster render, card is small |
| `g-rank-start/hunter-guide-menu.webp` | guide-frontier-g-rank-start: Hunter Navi tasks | Hunter Navi menu with three panels: HR level, GR level, other | ZH, lots | RETAKE S3 | Hunter Navi menu with three panels: HR level, GR level, other |
| `g-rank-start/issen-deco-quest.webp` | guide-frontier-g-rank-start: G Rank Series 2 | G Star 1 quest card (get G Rank Issen decoration) next to monster art | ZH, lots | RETAKE S4 | G Star 1 quest card (get G Rank Issen decoration) next to monster art |
| `g-rank-start/lower-star-rating.webp` | guide-frontier-g-rank-start: G Rank Series 1 | Quest confirm prompt ("costs 600Gz, are you sure?") plus the quest card with st… | ZH, lots | RETAKE S4 | Quest confirm prompt ("costs 600Gz, are you sure?") plus the quest card with star rating h |
| `g-rank-start/newbie-set.webp` | guide-frontier-g-rank-start: G Rank Series 1 | Newbie armour set renders (male and female) | none, none | OK |  |
| `g-rank-start/prep-weapons.webp` | guide-frontier-g-rank-start: G Rank Series 2 | Three weapon icons: hammer, shield, sword | none, none | OK |  |
| `g-rank-start/pugi-crackers-shop.webp` | guide-frontier-g-rank-start: Guild Poogies | Guild shop menu with Pugi Crackers highlighted, English note at the bottom | mixed, lots | RETAKE S6 | Guild shop menu with Pugi Crackers highlighted, English note at the bottom |
| `g-rank-start/samurai-set.webp` | guide-frontier-g-rank-start: G Rank Series 2 | Samurai armour set renders (male and female) | none, none | OK |  |
| `g-rank-start/sharpness-with-gou-armour.webp` | guide-frontier-g-rank-start: Storm, Supremacy, G Supremacy and Burst armour | Sharpness bars with and without Gou tree armour | EN, none | OK |  |
| `g-rank-start/sigil-recipe-list.webp` | guide-frontier-g-rank-start: G Rank Series 1 | Sigil recipe list at the smith with selected recipe and predicted result | ZH, lots | RETAKE S2 | Sigil recipe list at the smith with selected recipe and predicted result |
| `g-rank-start/sr-skill-menu.webp` | guide-frontier-g-rank-start: SR skills | Book of Secrets (SR skill) menu in the Equipment Box, with English notes undern… | mixed, lots | RETAKE S1 | Book of Secrets (SR skill) menu in the Equipment Box, with English notes underneath |
| `g-rank-start/voljang-quest.webp` | guide-frontier-g-rank-start: G Rank Series 3 | Voljang quest card (G Star 7 fixed) over Voljang fire art, card text tiny | ZH, lots | RETAKE S4 | Voljang quest card (G Star 7 fixed) over Voljang fire art, card text tiny |

### guide-frontier-g-rank.html (16: OK 6, EDIT 6, RETAKE 4, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `g-rank/card.webp` | database (card); guide-frontier (landing card); index (card) | Rebidiora Lance Lv50 and G Finesse Lv50 stat bars (crop of g-finesse-lance) | EN, none | OK |  |
| `g-rank/diva-door.webp` | guide-frontier-g-rank: Diva quests | Wooden door of the Diva hall with a tiny sign | none, none | OK |  |
| `g-rank/diva-portrait.webp` | guide-frontier-g-rank: Diva Song buff | Close-up portrait of the Diva | none, none | OK |  |
| `g-rank/diva-weapons.webp` | guide-frontier-g-rank: Diva weapons | Chart of Diva weapons by type in red and blue sets (about 24 art pieces with la… | ZH, lots | RETAKE S9 | Chart of Diva weapons by type in red and blue sets (about 24 art pieces with labels) |
| `g-rank/g-finesse-lance.webp` | guide-frontier-g-rank: G Finesse weapons | Rebidiora Lance Lv50 and G Finesse Lv50 sharpness/stat bars | EN, none | OK |  |
| `g-rank/g-helmet-gr-rating.webp` | guide-frontier-g-rank: G Rank armour buffs | G Rank helmet info panel (flavour text, equip type, GR 7, slots) | ZH, lots | RETAKE S1 | G Rank helmet info panel (flavour text, equip type, GR 7, slots) |
| `g-rank/g-helmet.webp` | guide-frontier-g-rank: Making and upgrading | G helmet stats panel (rarity, defense, resistances) with title | ZH, few | EDIT† (medium) | 針纏龍G頭盔 => Needle-Wrap Dragon G Helm? (armour …; 等級 => Rarity; 防禦力 => Defense; 火耐性/水耐性/雷耐性/龍耐性/冰耐性 => Fire/Water/Lightning/D… |
| `g-rank/g-weapon-lv1-lv50.webp` | guide-frontier-g-rank: G Rank weapons | G weapon at Lv1 and Lv50: attack, length, sharpness gauge, Sky Wing element | ZH, few | EDIT† (medium) | 天翔大劍 => Sky Wing Great Sword?; 攻擊力 => Attack; 長度 => Length (Reach); 中 => Medium; 銳利度計量表 => Sharpness Gauge; +1 more |
| `g-rank/inagami-gx1-gem.webp` | guide-frontier-g-rank: Converting armour into gems | Inagami Blademaster GX1 gem info (Stylish +3, Issen +2, Expert +3, Adaptation +… | mixed, few | EDIT† (easy) | 【精鍊的裝飾品】 => [Refined Decoration]?; 雅深劍珠GX1 => Inagami Blademaster GX1 Gem; 巧流 => Stylish; 一閃 => Issen; 達人 => Expert; +1 more / same file twice (byte-identical): edit once |
| `g-rank/shiusu-set.webp` | guide-frontier-g-rank: Shiusu gathering grind | Shiusu armour set renders (male and female, two views) | none, none | OK |  |
| `g-rank/sigil-filler-materials.webp` | guide-frontier-g-rank: Making sigils | Sigil crafting: filler materials list (items used / held) with English headings | mixed, lots | RETAKE S2 | Sigil crafting: filler materials list (items used / held) with English headings |
| `g-rank/sigil-recipes.webp` | guide-frontier-g-rank: Making sigils | Sigil recipe list on parchment with predicted effects (partly English) | mixed, few | EDIT† (medium) | 雅翁龍配方★ => Inagami? Recipe star; 棘白龍配方A / B / ★ => Spiny White? Dragon Recipe …; 炎妃龍配方B / ★ => Lunastra Recipe B / Star; 砲擊強化 => Gunlance Shell Lv Up (English present); 攻擊力補正 => Attack Inc. (English present) |
| `g-rank/sigil-result.webp` | guide-frontier-g-rank: Making sigils | Sigil production result: special effects and the made sigil, English added | mixed, few | EDIT† (easy) | 生產結果 => Production Result; 【特殊效果】 => [Special Effects]; 非速 冰結彈 => Disable Rapid Ice S. (English prese…; 攻擊力補正 => Attack Correction (English present); 約定的紋章 => Promised Sigil? (English present: Di… |
| `g-rank/star-rating-defence.webp` | guide-frontier-g-rank: Star ratings | Confirm dialog with star-rating penalty list and quest card, English notes added | mixed, lots | RETAKE S4 | Confirm dialog with star-rating penalty list and quest card, English notes added |
| `g-rank/true-hiden-recipe.webp` | guide-frontier-g-rank: Choosing decorations | Recipe diagram: four GX Hiden pieces give any-colour True Hiden decoration | EN, none | OK |  |
| `g-rank/upgrade-recipes.webp` | guide-frontier-g-rank: G Rank weapons | Weapon upgrade menu: enhance recipes with success rate and cost, English notes | mixed, few | EDIT† (easy) | 【強化武器】 => [Upgrade Weapon]; 強化配方 0 / 1 => Upgrade Recipe 0 / 1; 針纏龍斬刃 => weapon name (Needle-Wrap Dragon Slas…; 所持數 => Owned |

### guide-frontier-zenith.html (2: OK 2, EDIT 0, RETAKE 0, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `zenith/card.webp` | guide-frontier (landing card); index (card) | Zenith armour set (Espinas ZY) with skill table on two hunters, used as a secti… | EN, none | OK |  |
| `zenith/zenith-armour-set.webp` | guide-frontier-zenith: Zenith skills | Zenith armour set (Espinas ZY) shown on two hunters with table of pieces, skill… | EN, none | OK |  |

### guide-frontier-quests-food.html (16: OK 7, EDIT 1, RETAKE 7, DROP 1)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `quests-food/card.webp` | database (card); guide-frontier (landing card); index (card) | Crop of a quest card (Conquest Buff, quest type and name, main goal, difficulty… | mixed, few | RETAKE S4 | Crop of a quest card (Conquest Buff, quest type and name, main goal, difficulty) used as a / crop of quest-card-1.webp: regenerate after it |
| `quests-food/diva-entrance.webp` | guide-frontier-quests-food: Diva Quests | Wooden gate with cloth banner, the entrance to the Diva area in town | none, none | OK |  |
| `quests-food/food-npc-menu.webp` | guide-frontier-quests-food: The basics | Food NPC menu: Pack Bento, Buy Ingredients, Sell Items, Buy to Box, Use Bento T… | EN, none | OK |  |
| `quests-food/guild-master.webp` | guide-frontier-quests-food: Guild Master | The Guild Master NPC on the town steps | none, none | OK |  |
| `quests-food/main-quests-guildie.webp` | guide-frontier-quests-food: General Quest Counter and G Rank Quest Counter | Guild receptionist NPC behind a blue counter | none, none | OK |  |
| `quests-food/quest-card-1.webp` | guide-frontier-quests-food: The quest card | Quest card page 1/8: quest type, quest name, main goal, rating, objectives, ext… | mixed, few | RETAKE S4 | Quest card page 1/8: quest type, quest name, main goal, rating, objectives, extra requirem |
| `quests-food/quest-card-2.webp` | guide-frontier-quests-food: The quest card | Quest card page 2/8: time limit, quest fee, money rewards, win and fail conditi… | mixed, few | RETAKE S4 | Quest card page 2/8: time limit, quest fee, money rewards, win and fail conditions |
| `quests-food/quest-card-3.webp` | guide-frontier-quests-food: The quest card | Quest card page 3/8: rank points and main rewards | mixed, few | RETAKE S4 | Quest card page 3/8: rank points and main rewards |
| `quests-food/quest-card-5.webp` | guide-frontier-quests-food: The quest card | Quest card page 5/8: preset armour/weapon, season and time of day | mixed, few | RETAKE S4 | Quest card page 5/8: preset armour/weapon, season and time of day |
| `quests-food/quest-card-8.webp` | guide-frontier-quests-food: The quest card | Quest card page 8/8: client, destination and quest description paragraph | mixed, lots | RETAKE S4 | Quest card page 8/8: client, destination and quest description paragraph |
| `quests-food/quest-post-bento-icon.webp` | guide-frontier-quests-food: The basics | Post-quest window (recruit members): participants, password, helper, my bento s… | mixed, few | RETAKE S5 | Post-quest window (recruit members): participants, password, helper, my bento selector wit |
| `quests-food/quest-search.webp` | guide-frontier-quests-food: Searching for quests | Quest Search window with English filter labels overlaid on ZH ones | mixed, few | EDIT (medium) | 任務搜尋 => Quest Search; 搜尋文字串 => Text Search; 全部 => All (x7); 開始搜尋 => Start Search; 魔物 / 獵場 / 種族 / HR / 訴求 / 等級點數 / 報酬金額 => Monst… / **sample done: quests-food/quest-search-en.webp** |
| `quests-food/reward-grid.webp` | guide-frontier-quests-food: Quest rewards | Reward screen grid: Main Rewards, Objective A / B, Additional and Other | EN, none | OK |  |
| `quests-food/reward-prompt.webp` | guide-frontier-quests-food: Quest rewards | Reward prompt: Send to item pouch / box / Sell remaining, Time Left | EN, none | OK |  |
| `quests-food/server-tabs.webp` | (not used) | Server (world) selection list with tabs HR1-4 / HR5-G Rank / Private Towns / Ba… | mixed, lots | DROP | Not used on any page (no <img> points at it): delete the file, nothing to translate. |
| `quests-food/story-guildie.webp` | guide-frontier-quests-food: Series Quest Counter | Story quest receptionist NPC (yellow outfit) at a blue counter | none, none | OK |  |

### guide-frontier-events.html (37: OK 27, EDIT 3, RETAKE 7, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `events/activate-prayers.webp` | guide-frontier-events: Song of War Chapter | Prayer status window: remaining prayer uses, status, prayer weapon, effects lis… | mixed, lots | RETAKE S7 | Prayer status window: remaining prayer uses, status, prayer weapon, effects list, with Eng |
| `events/berserk-hitbox-climbable.webp` | guide-frontier-events: Hunting phases | Berserk Raviente hitbox table (Climbable, Sedated and Enraged) | EN, none | OK |  |
| `events/berserk-hitbox-map.webp` | guide-frontier-events: Hunting phases | Colour map of Raviente body parts (Head, Neck, Fangs, Tail, Back/Shell, Belly, … | EN, none | OK |  |
| `events/berserk-hitbox-normal.webp` | guide-frontier-events: Hunting phases | Berserk Raviente hitbox table (Normal, Sedated and Enraged) | EN, none | OK |  |
| `events/berserk-hitbox-toppled.webp` | guide-frontier-events: Hunting phases | Berserk Raviente hitbox table (Toppled, Sedated and Enraged) | EN, none | OK |  |
| `events/boat-cat.webp` | guide-frontier-events: Greeting Song Chapter | Felyne on a small boat in water | none, none | OK |  |
| `events/caravan-area-entrance.webp` | guide-frontier-events: Caravan Area | Path to the Caravan Area with a gatekeeper NPC and an English label | mixed, few | OK | One NPC name tag in a game scene; English label was already added. Optional: cover the name tag. Counts as OK per rules  |
| `events/card.webp` | guide-frontier (landing card); index (card) | Crop of the Prayer Gem selection screen (site card thumbnail) | mixed, lots | RETAKE S7 | Crop of the Prayer Gem selection screen (site card thumbnail) / crop of prayer-gem-menu.webp: regenerate after it |
| `events/diva-bonus-task-card.webp` | guide-frontier-events: Song Spheres | Prayer Gem quest card: time window, task type, task goal, English note | mixed, few | EDIT (easy) | 時間 => Time |
| `events/diva-entrance.webp` | guide-frontier-events: Soul Gathering week | Wooden door entrance to the Diva hall | none, none | OK |  |
| `events/extreme-raviente-armour.webp` | guide-frontier-events: Equipment | Extreme Raviente armour render (male and female) | none, none | OK |  |
| `events/festival-daily-quest-card.webp` | guide-frontier-events: Soul Gathering week | Daily Mosswine festival quest card with English instructions overlaid | mixed, lots | RETAKE S4 | Daily Mosswine festival quest card with English instructions overlaid |
| `events/festival-manager.webp` | guide-frontier-events: Soul Gathering week | Festival Manager NPC portrait (tiny) | none, none | OK |  |
| `events/head-broken.webp` | guide-frontier-events: Hunting phases | Raviente head broken (close-up) with English label | EN, none | OK |  |
| `events/head-intact.webp` | guide-frontier-events: Hunting phases | Raviente head intact (close-up) with English label | EN, none | OK |  |
| `events/hunter-gem-colour-board.webp` | guide-frontier-events: Gem colours (PP) | Hunter Gem Information board: available colours per monster class, English adde… | mixed, few | EDIT (easy) | <<獵人珠情報>> => <<Hunter Gem Information>> (Engl…; 可獲得的獵人色 => Available Colours (English present); 鳥龍種 => Bird Wyverns (English present); 牙獸種 => Fanged Beasts (English present); 飛龍種 => Flying Wyverns; +6 more / **sample done: events/hunter-gem-colour-board-en.webp** |
| `events/hunter-soul-sigil.webp` | guide-frontier-events: Gem colours (PP) | Sigil selection screen showing the Hunter Soul sigil and its description | ZH, lots | RETAKE S7 | Sigil selection screen showing the Hunter Soul sigil and its description |
| `events/interception-board.webp` | guide-frontier-events: Guild Interception | Interception board hex map with guild name, time until next update | EN, none | OK |  |
| `events/interception-quest-card.webp` | guide-frontier-events: Guild Interception | Interception quest card (Fixed 7 star, objectives, rank requirements) | EN, none | OK |  |
| `events/keoaruboru-armour.webp` | guide-frontier-events: Guild Interception | Keoaruboru Armour promo banner with four armour renders | mixed, few | EDIT (easy) | G級防具 (small badge top left) => G Rank Armour |
| `events/keoaruboru.webp` | guide-frontier-events: Guild Interception | Keoaruboru monster render | none, none | OK |  |
| `events/kieru.webp` | guide-frontier-events: Posting or joining a Raviente | NPC portrait on a desert background (tiny) | none, none | OK |  |
| `events/partnyaa-board-souls.webp` | guide-frontier-events: Soul Gathering week | Partnyaa Board menus: pick a spare cat, then choose an item to collect Souls, E… | mixed, lots | RETAKE S7 | Partnyaa Board menus: pick a spare cat, then choose an item to collect Souls, English note |
| `events/post-quest-spheres.webp` | guide-frontier-events: Song Spheres | Post-quest screen, second section final page: spheres, kill spheres, break sphe… | mixed, lots | RETAKE S7 | Post-quest screen, second section final page: spheres, kill spheres, break spheres, totals |
| `events/prayer-gem-menu.webp` | guide-frontier-events: Prayer Gems | Prayer Gem selection screen: four gems on a wheel, description of the selected … | mixed, lots | RETAKE S7 | Prayer Gem selection screen: four gems on a wheel, description of the selected gem |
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

### guide-frontier-hunters-road.html (10: OK 6, EDIT 4, RETAKE 0, DROP 0)

| Picture | Used on | Shows | Language, amount | Verdict | English / what to do |
|---|---|---|---|---|---|
| `hunters-road/berserk-raviente-deco-points.webp` | guide-frontier-hunters-road: Raviente materials | Berserk Raviente decoration material and Road Points cost table | mixed, few | EDIT† (easy) | 大巖龍的深黑皮 / 鱗 / 血 / 輝結晶 / 角 / 翼 / 尾 / 牙 / 秘髓 / … |
| `hunters-road/card.webp` | guide-frontier (landing card); index (card) | Tower weapon Felyne menu: Craft Weapon, Upgrade Weapon, Change Type, Tower Deco… | EN, none | OK |  |
| `hunters-road/duremudira-cutting.webp` | guide-frontier-hunters-road: Hitzones and weaknesses | Duremudira hitzone diagram for cutting weapons (numbers only) | none, none | OK |  |
| `hunters-road/duremudira-impact.webp` | guide-frontier-hunters-road: Hitzones and weaknesses | Duremudira hitzone diagram for impact weapons (numbers only) | none, none | OK |  |
| `hunters-road/duremudira-shot.webp` | guide-frontier-hunters-road: Hitzones and weaknesses | Duremudira hitzone diagram for shot weapons (numbers only) | none, none | OK |  |
| `hunters-road/raviente-deco-points.webp` | guide-frontier-hunters-road: Raviente materials | Raviente decoration material and Road Points cost table | mixed, few | EDIT† (easy) | 大巖龍的深黑皮 / 鱗 / 血 / 輝結晶 / 角 / 翼 / 尾 / 牙 / 秘髓 / … |
| `hunters-road/road-points-display.webp` | guide-frontier-hunters-road: How the Road works | Road points display template: Monster Points / Gm, Total Points, Road Progress | EN, none | OK |  |
| `hunters-road/road-target-card.webp` | guide-frontier-hunters-road: How the Road works | Road Target card with a monster icon and a small JP caption | JP, few | EDIT† (easy) | ドラギュロス 特異個体 => (monster name) Special / Rare … |
| `hunters-road/tower-weapon-cat-menu.webp` | guide-frontier-hunters-road: The basics | Tower weapon Felyne menu with English options | EN, none | OK |  |
| `hunters-road/violent-raviente-deco-points.webp` | guide-frontier-hunters-road: Raviente materials | Violent Raviente decoration material and Road Points cost table | mixed, few | EDIT† (easy) | 大巖龍的深黑皮 / 鱗 / 血 / 輝結晶 / 角 / 翼 / 尾 / 牙 / 秘髓 / … |

