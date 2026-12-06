# Hunsterverse Z values on the database pages

Owner's rule (2026-11-24 14:15 UTC; go to build 2026-11-29 03:02 UTC): "When weapon design changes release, the
site databases must show Hunsterverse Z values FIRST (red-outlined section), with original game values kept and
marked for archival. Applies to everything we changed vs original."

How it works: `dev/make-hv-values.py` compares the original values (`dev/hv-original.json`) with what players get
now and writes `data/hv/`, only where they differ. `js/hv-values.js` (with `css/hv-values.css`) puts a red-outlined
"Hunsterverse Z" section right under the heading of an item, source (shop), quest or armour page that differs: our
value first, the original game value beside it (below it on a phone), labelled "Original game value". A page that
does not differ looks as before. `dev/check-hv-values.js` checks the data against the site's own data and the pages.

## What counts

Only what is **live** for players on stable: client patch v1.33 (`12349fb8`, every player since the gate's current
became 1.33), Erupe `f1dad4a` (weapon progression on for v1.32 and later) and the live database. Checked on
29 Nov 2026: the live `shop_items` snapshot (sources-auto, 02:37 UTC), the decoded v1.33 client (sources-auto's
copy, sha256 `12349fb8...`), the sha256 of every file of each quest bundle on `hunsterverse` (read only), and
`/api/public/balance`.

## Inventory (6 Dec 2026)

| Change | Live since (how checked) | Site pages, field | Our value from | Original value from | Shown |
|---|---|---|---|---|---|
| Hunting Road shop prices and gates: Hiden and True Hiden decorations, Hiden cuffs, Raviente GX decorations, G Raviente materials, Zenith materials at GR 300, Tower decorations repriced, White Fatalis GX decorations need a White Fatalis kill, Tower crafting materials 25,000-65,000 RdP (Erupe, v1.32) | rounds of 17, 25 and 29 Nov (changelog); live snapshot | item page; source pages `road-shop-4`, `-5`, `-6`, `-8`: price, quantity, GR / Road floor / White Fatalis gates | live `shop_items` (`--db`), with Erupe's new prices (`dev/weapon-progression-v132.json` `shopPrices`) | `shop_items` of the database copy of 23 Oct 2026 03:18 UTC (`/root/backups/2026-10-23-pre-upgrade/`), before any Hunsterverse change | yes: 425 rows |
| Rows we added to the Road shop (Hiden cuffs, Felyne jewels, tickets and more) and the Diva GCP shop / Diva Defense coin exchange | Nov 2026 (snapshot) | item page; source pages `road-shop-6`, `-7`, `-8`, `gcp-item-shop`, `diva-coin-shop` | live `shop_items` | not in the 23 Oct copy: "Not in this shop" | yes: 311 rows |
| Rows gone from the Road shop (2) | snapshot | item page; `road-shop-8` | live `shop_items` | 23 Oct copy | yes |
| Upgrade gems only from the Sky Corridor: Erupe hides the Raviente Ruby, Raviente Sapphire, Secret Power Gem and Divine Power Gem rows from a v1.32 session; v1.32 drops the client's built-in Road rows for Courage (30 RdP), Glittering (50) and Divine Gems (40) | 28 Nov 23:15 (v1.32; Erupe gate `WeaponProgression.MinimumPatch`) | item page; `road-shop-2`, `road-shop-6` | `shopHidden`; the built-in rows of `data/sources` (live patch) | 23 Oct copy; the community client's built-in rows (mhfdat 0xb2c) | yes: 8 rows. Our own gem rows (909001-909003, 909101-909103) are hidden now and were not in the original: no change, not shown |
| Zenith quests GR +100 (300/500/700/900) | 17 Nov 13:31; all 629 quests' files on live are the bundle's (`/root/work/zenith-gr-exotic/bundle/manifest.tsv`) | quest page: Rank needed | `data/quests.json` `rankNeed` (live files) | the bundle manifest's `old_rank` | yes: 629 quests |
| GRP quests need GR 900 (30; 40236 is also Zenith) | 24 Nov 18:43 files; built-in four with v1.32; the GSR fix bundle (`grp-gr900-fix`) is not live | quest page: Rank needed | `data/quests.json` | the manifest's old word (GR 1) | yes: 30 |
| Golden Experience quests need GR 900 (54477, 55669; `golden-exp-gr900`) | 29 Nov (client patch v1.34 with the files); both quests' files on live are the bundle's (checked 6 Dec) | quest page: Rank needed | `data/quests.json` | the manifest's old word (GR 1) | yes: 2 quests |
| The six orb quests (G-counter Gear Acquisition: 23462-23465, 23501, 23502) need GR 100 (`orb-gr100`) | 5 Dec 19:40 UTC; all 36 files of the six quests on live are the bundle's (checked 6 Dec) | quest page: Rank needed | `data/quests.json` (live files) | the manifest's `list` column (the old files' rank, GR 1; the bundle's own `rank.tsv` has old 1 for all 36 files, and the site's quest data before 5 Dec, 5eb4409d6, said GR 1) | yes: 6 quests |
| Exotic Gem / Bone / Shl as G Exotic quest rewards | 17 Nov 15:24; all 17 quests' files live | quest page: Rewards; item page | the bundle (verified live) | without the added group | yes: 17 quests, 3 items |
| Raviente carve quests pay an every-clear stack (54761, 55807: 40 Divine Power Gems; 55607: 380 plus 10 Ruby, 10 Sapphire); event quests 50947 and 53157 lose their Courage / Glittering / Divine Gem entries | 28 Nov (Erupe for v1.32 sessions) | quest page: Rewards; item page | `dev/weapon-progression-v132.json` `carveRewards`, `gemlessQuests` | the quest files' rewards (`/root/work/monster-data/out/quest_rewards.json`) | yes: 5 quests |
| Armour make costs: Armour Sphere upgrades for Low and High Rank armour | 9 Nov (v1.19) | armour page: Materials to make it; item page: "Used to make armour" (counts) | `data/equipment` (sources-auto, live patch) | `item_uses.json` built from the community client players started from (mhfdat `346621f9...` region equal to the vanilla client's, hvmhfz_re `armor-sphere-patch.md`) | yes: 3,045 pieces |
| Cheaper Hiden armour (a quarter of the Souls, Ribbons, Merits) | 28 Nov 23:15 (v1.32) | armour page; item page | as above | as above; v1.29's recipes (`hvmhfz_re data/item_uses.json`) tell the two changes apart | yes: 1,960 pieces |

The site shows only the cost of **making** a piece (the next piece of a line); the upgrade levels' costs (columns
1-6 of the armour lists, which both changes also lower) are on no site page, so they get no box.

### Not shown, and why

| Change | Why not |
|---|---|
| Prayer Stones reward fix (part 229) | live, but it only reorders entries the quest pages already list with the same chances, so no value on a page differs |
| Raviente weapon level costs / 50, Gg x10, solo start, Extreme siege at GR 900, Small Berserk at GR 1 (v1.32, part 262) | live, but no database page shows Raviente weapon level costs, Gg rates or siege start rules (the guides do) |
| Sky Corridor treasure tables and draws (v1.32) | live and already shown as ours only (the "Sky Corridor treasure" sources, the Tower weapons page); the original game's tables for the stand-in 3rd and 4th Districts do not exist |
| Weapon stats (attack, sharpness, element) | nothing changed: the published balance table (version 1, 10 Nov) has no rows |
| Weapon recipes | the community and live clients differ only in 4 placeholder or unnamed pieces and 2 Rubino Raven recipes no change of ours explains; not shown until someone checks why (`dev/make-hv-values.py` compares armour only) |
| The 13 tower skills back in the Road skill menu, skill budget 150 (v1.8-v1.10) | the Road skill menu is not on a database page |
| Quests added to the event list (22 Nov, 23 Nov, 29 Nov) | an availability fact our quest pages already state ("where to take it"); not a changed value |
| Quest titles and text (English, "Berserk Raviente") | names and text, not values |
| Events, gacha, Hunter Festival prizes, bounties | not database pages |
| Monsters | no monster value is changed on our server (the halved kill counts are hunt logs) |

## Keeping it right

- `python3 dev/make-hv-values.py` after a Road or GCP shop change, a quest-file bundle going live, a client patch
  release or a sources-auto refresh (it reads sources-auto's `db.json`; `--db` for another copy). `--check` exits 1
  when `data/hv/` would change. sources-auto does not run it yet: until it does, `dev/check-hv-values.js` fails when
  `data/sources` (refreshed every 30 minutes) and `data/hv` disagree.
- A new quest bundle: add its folder name to `BUNDLES` in the script and run the `original` step with every
  manifest (oldest first) so its original values are recorded; a bundle counts only once all its files on live are
  its result.
- A new kind of change (another page, another table): add it to this inventory first, then to the script.
- The "original" Road shop is our server's shop as of 23 Oct 2026, the oldest copy we have, taken before any
  Hunsterverse Z change (the community server data); the original game's own shop is not recorded anywhere else.

The `original` step (run on 29 Nov 2026 and again on 6 Dec for `golden-exp-gr900` and `orb-gr100`, with every manifest; private inputs, nothing of them is published but the values):

```
pg_restore -a -t shop_items -f shop_items-20261023.sql /root/backups/2026-10-23-pre-upgrade/erupe-20261023-0318.dump
python3 dev/make-hv-values.py original --dump shop_items-20261023.sql \
  --orig-dat <community client mhfdat.bin, decoded> --orig-uses <item_uses.json of that client> \
  --manifest /root/work/{zenith-gr-exotic,grp-gr900,exotic-rewards,golden-exp-gr900,orb-gr100}/bundle/manifest.tsv
```

On 6 Dec 2026 the original recipes file was rebuilt (`item_uses.py build` of the community client's decoded `mhfdat.bin`,
`mhfinf.bin`, `mhfpac.bin`): the shop rows, built-in rows and armour recipes came out identical to the 29 Nov run; only
`questGates` grew (the six orb quests and the two Golden Experience quests) and the `source` hashes changed.
