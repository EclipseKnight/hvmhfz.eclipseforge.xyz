# Set builder: open bug reports and feature requests (triage, 22 Dec 2026)

The owner, 22 Dec 13:59 UTC: "look at all the bug and features requests for the set builder and see what needs fixing
still. I really want this builder to be finished up". This is the triage: every thread about the set builder, what
each one says, and what the page does now, checked against the code.

**Sources read:** all 106 threads of #bug-reports and #feature-requests on the new Discord server (active and archived,
every message; website reports reach these forums as threads too). 11 threads are about the set builder, Find sets,
decorations or cuffs. The rest are other pages or the game: the Road builder, the quest builder, the Items tab
(fixed 22 Dec in `08a2445`), Item search filters (done), and the PZ cuff lottery, which is a game feature. Also read:
the earlier notes in `bug-reports/sb-1218..1220`, `docs/armor-set-builder.md`, the design
`docs/designs/2026-11-15-armor-set-builder.md` (project home), the backlog (nothing on the set builder), and the site's
set-builder commits since 15 Dec (`1724fe5` 19 Dec, `b4e4f9e` 19 Dec, `eddb0f0` 20 Dec, `7b06a5a` 20 Dec).

**Code checked:** `origin/main` `eaea9f9`. The live site serves the same files: `set-builder.html`,
`js/set-builder-find.js`, `js/armor-search.js`, the worker and `data/armor/deco-sources.json` are byte-equal to live
(sha256).

**Checks run (22 Dec):**

- `node dev/check-set-builder.js`: set builder OK, in 3.5 min. This covers the page in headless Chromium against the
  stand-in and the real worker, at 1600 px and 390 px.
- `node dev/check-armor-search.js`: armor search OK.
- `node dev/check-armor-search-proof.js lists`: search proof OK (15 checks).
- The live page in headless Chromium with Fred's 18-skill list.
- The engine in node with the players' lists: `dev/bench-armor-search.js` plus Fred's 18 skills and a timeline of
  the sets found while it runs.

**Counts:** A (bugs still happening) 2, B (feature requests not built) 3, C (fixed and verified) 15,
D (unclear or needs the owner) 4.

## A. Bugs still happening

| # | Source | Reported | Status now | Cause | Fix | Size | Risk |
|---|---|---|---|---|---|---|---|
| A1 | Feature 1583466265757094060, Fred, 20 Dec 15:21 (IMG_0594, 18 skills). Bug 1583467721243230332 (same lists) | "still dont get results searching sets perfectly possible sets" | **Fixed on branch `sb-search-long-lists` (22 Dec, not live yet):** Fred's list ends complete in 26-31 s (Chromium 28 s), community set 1 in 21-26 s, the Lance list in 3-4 s, none unsettled (`docs/armor-set-builder.md` "Long lists"). Before: **Partly fixed.** The "no set" is gone: the page now finds 50 sets that meet all 18 skills. But long lists are slow and never finish "complete". **Repro (live, Chromium):** in Find sets, pick Abnormality, Ceaseless, Crit Conversion, Drawing Arts+2, Furious, Rush, Stylish Assault, Skilled, Sword God+2, Strong Attack+4, Point Breakthrough, Vampirism+1, Unaffected+3, Issen+1, Skill Slots Up+2, Wind Res Up+1, Quake Res Up+1 and Earplugs Up+1, with Any weapon and 3 weapon slots. The first cards show at 9 s. The search runs about 230 s (node: 227 s) and ends with 227 sets "could not be ruled in or out". Other lists that end the same way: community set 1 (21 skills) 194 s with 173 unsettled; Lance with Guard+2, Health+50, Attack Up Large and Razor Sharp +1 at 3 weapon slots, 41 s with 71 unsettled | `js/armor-search.js`. The fill's LP (`dictSimplex`) costs most of the time on 15+ skill lists. Sets the calculator refuses with their cheapest fill (the skill limit) run into the `CHECKED_FILL_STEPS` cap, so they stay unsettled | A tighter integer bound in `makeFiller` (the 3-slot weapon bin makes the LP loose by one slot: see the doc's "Athena round"). Settle the skill-limit sets with a check of their own instead of the step-capped fill | 4-8 h (2 tasks) | Medium-high: exactness. The proof and brute-force checks must still pass |
| A2 | Found while checking A1 (no player report yet) | (the progress line) | **Fixed on branch `sb-search-long-lists` (22 Dec, not live yet):** no "% tried"; exact counts, the last phase as "M of N" with its bar, a message at least every second (0.5 s on Fred's list). Before: **Still happens (live):** on Fred's list the line says "about 8% tried" at 5 s and "about 9% tried" at 96 s. The search ends at about 230 s. The line also updates only every 5-15 s ("..., 7 s" is still shown at 16 s), so it looks hung | `js/armor-search.js` `start` / `progress`: the share weighs each piece's branch the same, and nothing is reported during a long fill. `js/set-builder-find.js` progress text (about line 1786) shows that share as a percentage | Drop the "% tried", or weight the share by the time each branch has taken so far. Show the sets found and the elapsed time. Report progress from inside long fills as well (part of package 1) | 1 h | Low |

## B. Feature requests not built yet

| # | Source | Asked | Who agrees | Status now | Fix | Size | Risk |
|---|---|---|---|---|---|---|---|
| B1 | Feature 1583466265757094060, Fred, 20 Dec 10:54 and 22 Dec 13:28 | "still no filters to remove musou, ravi or festi deco's". 22 Dec: "Only filter missing is musou decos" | Fred. The thread has 3 upvotes and 0 downvotes | **Not built.** Raviente (40), Festival (96) and Road shop only (363) are built (`eddb0f0`, `data/armor/deco-sources.json`). There is no Musou filter. The data marks no decoration as Musou: checked 22 Dec, no item has only Musou monsters as its sources, and no decoration recipe needs such an item | Needs a definition first (owner question 2). Then add a `musou` list to `dev/make-deco-sources.py` (by rule or by an item list) and a chip in Find sets' Decorations filter | 1-2 h once defined | Low |
| B2 | Same thread, Powerghost, 20 Dec 11:11 | "remove the many HR and GR filters and instead have a couple of toggles, Low Rank, High Rank, Elite Rank, G, Z, ZF, ZY, ZX, ZP" (+ HR5/HR6 split, Exotics in HR5, G split by gear tier). Fred, 11:16: "I forgot GP" | Fred ("That sounds like a good idea"), 1 reaction | **Toggles built** (`eddb0f0`): All, Low, High, HR5, HR6, G, GF, GX, GP, Z, ZF, ZY, ZX, ZP, Sky Corridor. Fred thanked for them on 22 Dec (IMG_0602). **Folded** (owner, 22 Dec 14:48 UTC: fold): the "Rank (up to)" row (8 bands) and the GR and GSR boxes are now folded under "What I can get", below the toggles; the folded line says the rank when one is set ("up to GR 500"). Branch `sb-rank-row-fold` | Owner question 1: keep, fold or drop the rank row. If folded: put it under "What I can get" (it is filled from a loaded character), in `js/set-builder-find.js` (the filter panel) | 1 h | Low |
| B3 | Same, Powerghost, 20 Dec 11:11 | "maybe ZF and ZY could be combined into one" | (a suggestion, "maybe") | Not done. ZF and ZY are separate series in the data | Owner question 1. The recommendation is to keep them apart | 0.5 h if wanted | Low |

## C. Fixed and verified

| # | Source | Reported | Fixed in | Verified 22 Dec |
|---|---|---|---|---|
| C1 | Bug 1583467721243230332, Fred, 18 Dec 12:55 (IMG_0586) | "Possible set in set searcher got no results" (14 skills, five kept Zenith pieces) | `b4e4f9e` (exhaustive search), `eddb0f0` (Zenith lighting) | Bench "0586 kept five": 50 sets, all met, complete, 0.05 s. The proof check covers it |
| C2 | Same thread, Powerghost, 18 Dec 13:08 (IMG_9072-9075) | Thunder Clad alone gave fewer results than Thunder Clad + Vampirism | `b4e4f9e` | `check-armor-search-proof.js lists`: monotone. 13 / +Vampirism / +Thunder Clad / +both: all complete, 50 sets each (13+both: 14.3 s) |
| C3 | Same thread title, Fred, 18 Dec | "SP deco suggested for non SP piece" | `1724fe5` | `check-armor-search.js` checks every result for an SP decoration outside an SP piece. `check-set-builder.js` checks that a non-SP piece and a weapon are offered no SP decoration |
| C4 | Same thread, Powerghost, 19 Dec 18:08 (video) | "still stops after 10 seconds and no results" | `b4e4f9e` (no time limit, Stop) | The query has no `timeLimitMs` (checked). The live run went 96 s until Stop |
| C5 | Same thread, Powerghost, 20 Dec 09:11 (video) | "the skill selection is bugged after you stop a search. you can't switch between the different skill categories" | `eddb0f0`. Owner, 21 Dec 19:13: "this is also fixed" | **Live, real worker:** after Stop on Fred's list, Zenith shows only Zenith, Attack only Attack, and "stylish" with Other shows Other with 1 match. Also covered by the page check |
| C6 | Same thread, Powerghost, 20 Dec 09:14 | Adding a skill while it searches or after the results | `eddb0f0` | Page check: a skill change ends the search and starts a new one 0.7 s later with the new list |
| C7 | Feature 1583466265757094060, Fred, 20 Dec 15:21-15:22 (IMG_0595) | "Earplugs Up+1 blocks it ... Skill Slots Up+5 for 17 skills". "It counts Zenith skills just like regular skills" | `eddb0f0` (a Zenith skill is lit by a skill that includes its tree; no implicit want) | **Live:** the same 18 skills read "14 of 19 skills · Zenith 5 of 6", there is no "blocks it" message, and 50 sets meet all 18 skills (speed: A1) |
| C8 | Same thread, Powerghost, 20 Dec 11:01 | "ZP gear, since afaik that doesn't have GR requirements is missing" | `eddb0f0` (ZP keeps the data's rank) | Covered by the page check and the proof worlds (Z-only, GP-only) |
| C9 | Same thread, Fred, 20 Dec 10:54 / 11:16 | Only GX, only Z..ZX, ZP, GP sets; Raviente and Festival decorations left out | `eddb0f0` | Fred, 22 Dec 13:27: "Based! Thank you!" (IMG_0602 shows the tiers and the Raviente, Festival and Road shop filters). Page check: GP only with no Raviente decorations and 0 weapon slots gives only GP pieces |
| C10 | Feature 1580156215000829993 "Set Builder Skill Limit", Powerghost, 9-10 Dec (Done) | "still a limit of 10 and no limit on Zenith Skills". The weapon's Zenith skill took 6 / 8 levels. One skill listed twice. Keep on a piece did nothing. Cuffs missing from the pieces row | Owner, 9-10 Dec; then `b4e4f9e`/`eddb0f0` | Page check: the counts are apart ("3 of 19 skills · Zenith 0 of 7"). The reported Zenith list is refused pick by pick with the reason. A kept weapon or piece shows one chip with the total. The kept-cuffs case passes ("Zenith 7 of 7"). Keep and × search again at once |
| C11 | Same thread, Powerghost, 9 Dec 18:06 | Adrenaline and Adaptation in Defence. A skill called "Power" | Owner, 10 Dec | `js/set-builder-find.js` categories: Adrenaline and Adaptation are in Attack. The skill is named "Power Sword" |
| C12 | Bug 1580224357693792317, Great-Shiro, 9 Dec (Fixed) | "Cuff deco cant be equipped in cuff place" | Owner, 9 Dec (the reporter confirmed) | Calculator check: the hvmhfz_re part 360 cuff cases, including a PZ4 in armour reported as a cuff |
| C13 | Bug 1573712502695526421, Great-Shiro, 21 Nov (Fixed) | "s assault exist. but not when i search in cuff. only in deco" | Owner, 29 Nov | Page check: the cuff list shows S. Assault Up PZ4 (size 2) and greys what no longer fits. (The second half of this thread is in D1) |
| C14 | Bug 1571688471016374344, V, 16 Nov (Fixed) | Not every decoration with the skill was shown. Search armour by skill name. A box to limit to what the character can get. "limit to hr299 yet results are G rank". No Zenith skills | Owner, 16 Nov, and later rebuilds | Page check: a skill's name lists only pieces and decorations with its points. HR100-299 gives no G-rank, GX, Zenith or rarity 8+ piece and no G decoration or cuff. "What I can get" and "Only what I own" are there. The Zenith category is there |
| C15 | Bug 1572047619507753092, V, 17 Nov-1 Dec (Fixed) | Premium HS pieces (Hero King HS Gold, Salta HS) in HR100-299 results: "only available in road shop" | Owner, 1 Dec: "going based on rank you can obtain them now" (as designed) | Still so: these lines are "HR 1, upgrade" in `data/armor/*.json`, and their materials come from the Road shop. This works as the owner decided (see D2 for the tier label) |

## D. Unclear or needs the owner

| # | Source | What | Status now | Suggestion | Size |
|---|---|---|---|---|---|
| D1 | Bug 1573712502695526421, Great-Shiro, 21 Nov 15:02-15:22 | The G Trained decorations (Attack, Clad, Flash, Ceaseless, Sword) show "NOT OBTAINABLE" although players have them ("i have it yet its not show up"; "originally obtained from hunt fest event quest") | **Still so.** The five rows have obtainable 0 in `data/armor/index.json`, and the live item sources list no source (`data/items/index.json`: 0). Players who own them can use them with "Only what I own". Without that option, the search leaves them out | Game data, not a page bug. If the owner wants them obtainable, the source has to be added on the server first (owner question 3). The page then follows on the next data rebuild | 0 h on the site |
| D2 | V, 1 Dec (with C15) | Premium HS lines count as tier "Low" (a zenny-only upgrade keeps its base piece's band). A "Low" toggle therefore also gives rarity 7 HS pieces | As designed (`js/armor-rank.js` `tier`) | Optionally a separate "HS / premium" tier chip. Folded into owner question 1 | 1 h |
| D3 | Our own plan (design doc 3.1, `docs/armor-set-builder.md` "Not built yet") | Upgrade lines on the builder page ("what this set becomes at max level"). A Find sets search can't be shared as a link (only a set can: `#s=`) | Not built. No player asked for it | Optional, after A and B | 3 h + 1 h |
| D4 | Discord statuses | Bug 1583467721243230332 has no status tag (still "New"). Feature 1583466265757094060 is "In progress" | (staff action, not code) | Set the bug to Fixed after A1. Set the feature to Done once the Musou filter (B1) ships or is declined | |

## Recommended order: 3 work packages that can run in parallel

The three packages don't touch the same functions. Packages 1 and 2 share no file, except `docs/armor-set-builder.md`
(separate sections) and the changelog.

1. **Engine: long lists finish, and progress while filling (A1, the engine half of A2).** Files: `js/armor-search.js`
   (`makeFiller` and its LP bound, `leaf`, the skill-limit settle step and `CHECKED_FILL_STEPS`, progress calls
   during a fill), `dev/bench-armor-search.js` (add Fred's 18-skill case), `dev/check-armor-search*.js`, and the doc's
   "Skill search". Goal: Fred's 18-skill list and the 21-skill community set end complete. Keep the proof and
   brute-force checks green. Size: 4-8 h, split into 2 tasks (bound first, then settle). Risk: medium-high.
2. **Find sets page: filters and progress text (B1, B2, B3, the page half of A2, D2 if wanted).** Files:
   `js/set-builder-find.js` (the filter panel, the progress text), `dev/make-deco-sources.py`,
   `data/armor/deco-sources.json`, `js/armor-rank.js` (only if ZF+ZY or an HS tier is chosen), `css/set-builder.css`,
   `dev/check-set-builder.js`, `changelog.html`. Waits for owner questions 1 and 2. Size: 2-4 h. Risk: low.
3. **Optional: builder page leftovers (D3).** Upgrade line and max-level view in the Your set tab. Files:
   `js/set-builder.js`, `css/set-builder.css`. Size: about 3 h. Risk: low. Leave it until 1 and 2 have shipped.

Start package 2 as soon as the owner answers, since it is short and players asked for it. Run package 1 alongside it.

## Questions for the owner (with recommendations)

1. **Rank filters vs. the new gear-tier toggles** (Powerghost and Fred, 20 Dec). The toggles (Low, High, HR5, HR6, G,
   GF, GX, GP, Z, ZF, ZY, ZX, ZP, Sky Corridor) are live. The old "Rank (up to)" row and the GR / GSR boxes are still
   above them. Options: [keep both as now / fold the rank row under "What I can get" / remove the rank row].
   Recommended: **fold it under "What I can get"**. A loaded character fills it, and it is still the right filter for
   "what can I make at my rank". The toggles become the main way to pick a set's tier. Keep ZF and ZY apart (separate
   series in the data). Add an "HS / premium" chip only if players ask again.
2. **Which decorations are "Musou" for the Musou filter** (Fred, 20 and 22 Dec)? The data marks none: no decoration
   needs a material that only Musou monsters give. Options: [ask Fred and Powerghost for the list or the rule they
   mean, then build it / treat the GX decorations refined from a list of named armour series as Musou / don't build
   it]. Recommended: **ask Fred for the list or rule first** (3 example decorations is enough to tell which rule).
   Building on a guess would filter the wrong decorations.
3. **G Trained decorations** (5, Great-Shiro, 21 Nov) have no source on our server, so the builder marks them
   "not obtainable". Options: [leave as is: owned ones already count with "Only what I own" / add them to a source in
   game, e.g. the Road shop or the Hunter Festival event quest]. Recommended: **leave as is** for the builder. A source
   in game is a balance choice for the game, not a builder fix.
