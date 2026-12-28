/* A small stand-in for the API's quest records (hvmhfz_rest_api docs/quest-records-page.md), for dev/check-quest-records.js
   and for looking at the pages by hand. It holds the document's two examples and made-up cases: every value of `gear`, a
   party with a hunter who is not named, a custom quest, quests without a board, names with markup in them.

     node dev/quest-records-fake.js [port]     serves the site at http://127.0.0.1:8123 with the stand-in behind it: open
                                               /quest.html?id=22034 (the pages' API address is rewritten to this server)

   answer(method, path, query, body) gives {status, body}; hidden runs live as long as the process. */
"use strict";

const NASTY = '<img src=x onerror="window.hacked=1"> & "Bob"';

const deco = (id, name) => ({ id, name, icon: "Jewel1" });
const D = [deco(14942, "G Abnorm・Boost"), deco(14940, "G Abnorm・Clad"), deco(13368, "G Issen・Vigor")];
const piece = (slot, id, name, over) => Object.assign({ slot, kind: slot === "weapon" ? "melee" : "armour", id, name,
  level: slot === "weapon" ? null : 7, decorations: slot === "weapon" ? [] : D, look: null, sigils: [], towerSigils: [] }, over);

// All six pieces, all in the site's data; the weapon has no name in the API's answer (as in the document's example 2).
const FULL = { style: "Extreme", pieces: [
  piece("weapon", 16940, null, { sigils: [] }),
  piece("head", 12248, "Korinyi ZF Band", { level: 1, look: { id: 14586, name: "Rajang D Festa" } }),
  piece("chest", 10506, "Gore Mail"), piece("arms", 10497, "Gore Arms"), piece("waist", 10719, "Gore Faulds"),
  piece("legs", 10521, "Gore Greaves", { decorations: [] })
], cuffs: [deco(13885, "Vampirism Up SZ")] };
// Example 2's weapon with its rolled sigils, a head piece no data has, no waist and no legs.
const ODD = { style: null, pieces: [
  piece("weapon", 16940, null, { sigils: [[{ id: 113, value: 17 }, { id: 114, value: 13 }, { id: 124, value: 5 }]] }),
  piece("head", 65000, null, { decorations: [] }), piece("chest", 10506, "Gore Mail", { towerSigils: [deco(11443, "Sharp UP Sigil")] }),
  piece("arms", 10497, "Gore Arms")
], cuffs: [] };

const TYPES = ["Great Sword", "Heavy Bowgun", "Hammer", "Lance", "Sword and Shield", "Light Bowgun", "Dual Blades", "Long Sword",
  "Hunting Horn", "Gunlance", "Bow", "Tonfa", "Switch Axe", "Magnet Spike"];
const member = (charId, name, guild, type, gear, loadout) => ({ charId, name, guild, weaponType: type,
  weapon: type === null ? null : TYPES[type], gear, loadout: loadout || null });
const time = (s) => { const c = Math.floor(s * 100 + 0.0001); return Math.floor(c / 6000) + ":" + String((c % 6000 / 100).toFixed(2)).padStart(5, "0"); };
const entry = (rank, run, seconds, date, viewers, members, hunters) => ({ rank, run, seconds, time: time(seconds), date,
  hunters: hunters || members.length, viewers, members });

const SOLO = [
  entry(1, 654, 95.57, "2026-11-01T13:00:45.769520Z", null, [member(1001, "Hunter 1", null, null, "not recorded")]),
  entry(2, 8001, 101.2, "2026-12-27T22:10:00Z", true, [member(1010, "Rosalind", "Azure Star", 13, "recorded", FULL)]),
  entry(3, 8002, 120.03, "2026-12-27T21:10:00Z", false, [member(1011, NASTY, "<b>Guild</b> & Co", 7, "no save")]),
  entry(4, 6968, 389.57, "2026-12-22T22:56:17.574038Z", false, [member(1002, "Hunter 2", null, 7, "private")]),
  entry(5, 8003, 391, "2026-12-27T20:10:00Z", false, [member(1012, "Lender", "A Guild", 0, "lent")]),
  entry(6, 8004, 392, "2026-12-27T19:10:00Z", false, [member(1013, null, null, 6, "changed")]),
  entry(7, 8005, 393, "2026-12-27T18:10:00Z", false, [member(1014, "Odd Set", "A Guild With A Rather Long Name", 13, "recorded", ODD)])
];
for (let i = 8; i <= 19; i++) SOLO.push(entry(i, 9000 + i, 400 + i, "2026-11-0" + (i % 9 + 1) + "T10:00:00Z", null,
  [member(1100 + i, "Solo Hunter " + i, i % 2 ? "A Guild" : null, i % 14, "not recorded")]));

const PARTY = [
  entry(1, 7984, 60.57, "2026-12-26T23:47:54.083651Z", false, [member(1003, "Hunter 3", "A Guild", 13, "recorded", FULL),
    member(1004, "Hunter 4", "A Guild", 0, "recorded", { style: "Storm", cuffs: [], pieces: [piece("weapon", 14887, "Brimstren Drakepride"),
      piece("head", 11400, "Gore Helm", { level: 1, decorations: [], look: { id: 11865, name: "Emil D Fake" } })] }),
    member(1015, "Lefty", null, 10, "no save")], 4),
  entry(2, 7985, 70.5, "2026-12-20T23:47:54Z", null, [member(1001, "Hunter 1", null, 2, "not recorded"), member(1002, "Hunter 2", null, 3, "not recorded")])
];

// The document's own times: the game counts frames, so they are a hundredth off the seconds.
SOLO[0].time = "1:35.56"; SOLO[3].time = "6:29.56"; PARTY[0].time = "1:00.56";

// quest id: {quest, solo, party, sideGoal} or {ranked: false, reason}
const QUESTS = {
  22034: { quest: "Gurenzeburu of", solo: SOLO, party: PARTY },
  23250: { quest: "Only parties", solo: [], party: PARTY.slice(0, 1), sideGoal: true },
  22033: { quest: "Nobody yet", solo: [], party: [] },
  65050: { quest: 'Custom <i>hunt</i> & "more"', solo: SOLO.slice(1, 3), party: [] },
  65051: { quest: null, reason: "custom" },
  1: { quest: "A delivery", reason: "no hunt" }
};

const hidden = {};

function board(id, query) {
  const q = QUESTS[id] || { reason: "no hunt" };
  const kind = query.get("board") || "solo", weapon = query.get("weapon"), page = Number(query.get("page") || 0), size = Number(query.get("size") || 20);
  const base = { questId: Number(id), quest: q.quest || null, ranked: !q.reason, reason: q.reason || null, sideGoal: !!q.sideGoal, board: kind,
    weapon: weapon === null ? null : Number(weapon), page, size };
  if (q.reason) return Object.assign(base, { totals: { solo: 0, party: 0 }, weapons: [], total: 0, entries: [] });
  const live = (rows) => rows.filter((e) => !hidden[e.run]);
  const rows = live(q[kind]);
  const picked = rows.filter((e) => weapon === null || e.members.some((m) => m.weaponType === Number(weapon)));
  return Object.assign(base, { totals: { solo: live(q.solo).length, party: live(q.party).length },
    weapons: [...new Set(rows.flatMap((e) => e.members.map((m) => m.weaponType)))].filter((t) => t !== null).sort((a, b) => a - b),
    total: picked.length, entries: picked.slice(page * size, (page + 1) * size).map((e, i) => Object.assign({}, e, { rank: page * size + i + 1 })) });
}

const zero = (e) => Object.assign({}, e, { rank: 0 });
const LATEST = [
  { questId: 22034, quest: "Gurenzeburu of", board: "party", previous: "1:12.90", previousSeconds: 72.9, entry: zero(PARTY[0]) },
  { questId: 65050, quest: 'Custom <i>hunt</i> & "more"', board: "solo", previous: "2:41.00", previousSeconds: 161, entry: zero(SOLO[2]) },
  { questId: 23250, quest: "Only parties", board: "party", previous: null, previousSeconds: null, entry: zero(PARTY[1]) }
];
for (let i = 0; i < 20; i++) LATEST.push({ questId: 22035 + i, quest: "Quest name from the API " + i, board: "solo", previous: null, previousSeconds: null, entry: zero(SOLO[7 + i % 12]) });

function hunter(id, query) {
  if (String(id) !== "1003") return null;
  const page = Number(query.get("page") || 0), size = Number(query.get("size") || 20);
  const all = [{ questId: 22034, quest: "Gurenzeburu of", board: "party", of: 7, entry: PARTY[0] },
    { questId: 65050, quest: 'Custom <i>hunt</i> & "more"', board: "solo", of: 2, entry: Object.assign({}, SOLO[1], { rank: 1, members: [member(1003, "Hunter 3", "A Guild", 13, "recorded", FULL)] }) }];
  for (let i = 2; i < 23; i++) all.push({ questId: 22035 + i, quest: "Quest " + i, board: "solo", of: 30, entry: entry(i, 9500 + i, 300 + i, "2026-11-20T10:00:00Z", null, [member(1003, "Hunter 3", "A Guild", i % 14, "not recorded")]) });
  return { charId: 1003, hunter: "Hunter 3", generatedAt: "2026-12-28T00:00:00Z", first: 2, page, size, total: all.length, records: all.slice(page * size, (page + 1) * size) };
}

const cupBoard = (eventId, name, entries) => ({ eventId, name, total: entries.length, entries });
const STANDINGS = { now: "2026-12-28T00:00:00Z", last: null, current: { cycle: 9, phase: "open", quest: "Speedrun Cup: Espinas",
  startsAt: "2026-12-24T15:00:00Z", openEndsAt: "2099-12-30T15:00:00Z", endsAt: "2099-12-31T15:00:00Z",
  classes: [cupBoard(113, "Magnet Spike", [{ rank: 1, name: "Rosalind", guild: "Azure Star", time: "1:41.20", run: 8001 },
    { rank: 2, name: "Old Run", guild: null, time: "1:50.00", run: null }, { rank: 3, name: "Gone", guild: null, time: "1:55.00", run: 4 }])],
  guild: cupBoard(200, "Guild", [{ rank: 1, name: "Hunter 3, Hunter 4", guild: "A Guild", time: "1:00.56", run: 7984 }]) } };

const HUNTER = { id: 1003, name: "Hunter 3", hr: 999, gr: 700, weapon: "Magnet Spike", weaponType: 13, female: true, guildName: "A Guild", guildId: 5, guildRank: "Member",
  playtimeSeconds: 360000, titles: 10, totalKills: 1234, lastLogin: "2026-12-27T00:00:00Z", weaponTime: [{ weaponType: 13, weapon: "Magnet Spike", seconds: 7200 }], topMonsters: [] };

/** staff: what the signed-in account is ("staff" may change custom quests, "player" may not, null = signed out). */
function answer(method, path, query, body, staff) {
  const ok = (b) => (b ? { status: 200, body: b } : { status: 404, body: { message: "Not Found" } });
  let m;
  if (path === "/api/admin/permissions/mine") return staff === "staff" ? ok({ staff: true, admin: false, tools: { quests: ["view", "act"] } }) : { status: 403, body: { message: "Forbidden" } };
  if ((m = /^\/api\/admin\/quest-records\/(\d+)\/hidden$/.exec(path))) {
    if (staff !== "staff") return { status: 403, body: { message: "Forbidden" } };
    if (m[1] === "8003") return { status: 409, body: { message: "The table quest_record_hidden is missing." } };
    if (method === "PUT") { hidden[m[1]] = body.reason; return ok({ message: "The run is off the boards." }); }
    delete hidden[m[1]];
    return ok({ message: "The run is back." });
  }
  if (path === "/api/public/quests/records/latest") return ok({ generatedAt: "2026-12-28T00:00:00Z", records: LATEST.slice(0, Number(query.get("limit") || 20)) });
  if ((m = /^\/api\/public\/quests\/records\/hunter\/(\d+)$/.exec(path))) return ok(hunter(m[1], query));
  if ((m = /^\/api\/public\/quests\/records\/run\/(\d+)$/.exec(path))) {
    const hit = SOLO.concat(PARTY).filter((e) => String(e.run) === m[1])[0];
    return ok(hit && { questId: 22034, quest: "Gurenzeburu of", entry: zero(hit) });
  }
  if ((m = /^\/api\/public\/quests\/(\d+)\/records$/.exec(path))) return ok(board(m[1], query));
  if (path === "/api/public/tournament/standings") return ok(STANDINGS);
  if (path === "/api/public/hunters/1003") return ok(HUNTER);
  if (path === "/api/public/leaderboards/hunts") return ok({ from: null, hunters: [{ id: 1003, name: "Hunter 3", kills: 5, species: 2, guildName: "A Guild" }], guilds: [], monsters: [] });
  if (path === "/api/public/weapons/leaderboard") return ok({ seconds: 0, weapons: [] });
  return ok(null);
}

module.exports = { answer, NASTY };

if (require.main === module) {
  const http = require("http"), fs = require("fs"), pathlib = require("path");
  const root = pathlib.join(__dirname, "..");
  const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
  http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname.startsWith("/api/")) {
      let text = "";
      req.on("data", (d) => { text += d; });
      req.on("end", () => {
        const a = answer(req.method, url.pathname, url.searchParams, text ? JSON.parse(text) : null, null);
        res.writeHead(a.status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(a.body));
      });
      return;
    }
    const file = pathlib.join(root, pathlib.normalize(decodeURIComponent(url.pathname)));
    fs.readFile(file.endsWith("/") ? file + "index.html" : file, (err, data) => {
      if (err || !file.startsWith(root)) { res.writeHead(404); res.end(); return; }
      const ext = pathlib.extname(file) || ".html";
      res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
      res.end(ext === ".js" ? data.toString().split("https://api.hvmhfz.eclipseforge.xyz").join("") : data);
    });
  }).listen(Number(process.argv[2]) || 8123, "127.0.0.1", function () { console.log("http://127.0.0.1:" + this.address().port + "/quest.html?id=22034"); });
}
