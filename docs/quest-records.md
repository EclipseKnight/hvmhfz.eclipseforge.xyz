# Quest records on the website

Who cleared each quest fastest, and with what gear (owner, 27 Dec 2026). The API's answers: hvmhfz_rest_api
`docs/quest-records-page.md`; which runs count and why: its README, "Quest records". Written 28 Dec 2026.

## What is where

| Page | What | Code |
|---|---|---|
| `/quest.html?id=N` | "Fastest hunts": Solo and Party, weapon filter, ten rows and "Show more"; a row opens to the gear. `#fastest-hunts` and `#fastest-hunts-party` open it. A published custom quest, which the site's data does not have, shows its name and board | `quest()`, `customQuest()` |
| `/hunters.html?id=N` | "Quest records": first places and the hunter's best boards, 10 a page | `hunter()` |
| `/leaderboards.html#records` | the newest records, a search that leads to a quest's board, "Which runs count" | `latest()`, `js/leaderboards.js` |
| `/tournaments.html` | a Speedrun Cup row with a `run` opens that run's gear | `opener()`, `js/tournaments.js` |

All of it is `js/quest-records.js` and `css/quest-records.css`. Without the API (401 as today, 404, an error, no connection) nothing
shows, so the site can be published before the API. The sections load when they come near the screen.

- **Names:** quests by the site's own names (`data/search/quests.json`; the API cuts some short), then the monster-name
  switch. Players' names, guilds and custom quest names go in as text and are never swapped.
- **Set builder:** the button first loads the files the builder reads and checks every piece. When our data lacks one, or
  the builder's format has no room for something (a weapon's rolled sigils, more than three stones on a piece), it says
  which and offers the rest as a link. The builder has no hunting style and no looks.
- **Staff** with "Custom quests: Change" (`/api/admin/permissions/mine`, asked only with a sign-in) get "Take off the
  board" with a reason in each opened row, and "Put back". The API has no list of hidden runs, so after a reload a
  run goes back by its number, which is in the audit log.
- **Check:** `NODE_PATH=/root/work/pw-tools/node_modules node dev/check-quest-records.js`. By hand:
  `node dev/quest-records-fake.js`, then the address it prints.

## At publishing

1. The API with the records is live, with `quest.records.public-loadouts=true` for the gear.
2. Put these lines in, with the real time (README "Changelog"), then run `dev/make-share-pages.py`,
   `dev/make-sitemap.py` and `dev/check-changelog.py`.

`changelog.html`, that day's Website topic:

```html
<li><time class="cl-when" datetime="YYYY-MM-DDTHH:MMZ">D Mon YYYY, HH:MM UTC</time> <strong>Quest records:</strong> every hunt has its own board on its <a href="/quests.html">quest page</a>, solo and party, with the fastest hunters and the gear they wore. Your best places are on your <a href="/hunters.html">hunter page</a>, and the newest records are on the <a href="/leaderboards.html#records">leaderboards</a>. Gear is recorded from now on, so older runs have none.</li>
```

`features.html`, section "Website and tools":

```html
<li><strong>A record board for every hunt:</strong> the fastest solo and party clears on each <a href="/quests.html">quest's page</a>, with the gear they were done in, and the <a href="/leaderboards.html#records">newest records</a> in one list.</li>
```

3. Add the four public endpoints to `dev/openapi-source.json` and run `dev/make-openapi.py --refresh-examples --only ...`
   for them (it copies real answers, so it needs the live API).

## Monster page: not built

"Quests with this monster, each with its best time" would take one call per quest today (Rathalos alone is in 137).
What the API would need:

- `GET /api/public/quests/records/monster/{monsterId}?board=solo&page=0&size=20`, with the game's monster ids
  (`data/monsters/index.json` `ids`; a page can stand for several, so a list `?ids=1,11` is better);
- the same shape as the hunter page's list: `{total, records: [{questId, quest, board, of, entry}]}`, each quest's
  first entry, fastest first;
- a monster column in the API's `quest-goals.tsv`, written from `data/quests.json` `monsters` (names, so mapped to ids).

The page would then use the table of `hunter()` in `js/quest-records.js`.
