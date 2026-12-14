#!/usr/bin/env node
/* Checks the Sky Corridor page (sky-corridor.html) and the hunter profile's Sky Corridor tab in headless
   Chromium against a fake /api/public/sky/* (shapes as the API's README, section "Sky Corridor"):

   - sample data (with kills tracked): four district cards with bars at the API's percent, party runs and tower
     clears, and a link to the district's board (also #district-N in the address), the boards' exact hunter and guild
     links, the board/district/period chips ask the API for that board, the week caveat, the 11 mission
     pages, the guilds' three missions, the present box rows;
   - kills: Duremudira kills bars, stat cards, goals note, the kills chip and board, the floors board's
     kills column; without kills (older API, or killsTracked false) the old clears display and no kills chip;
   - empty data (tracking on, zeros and []): every section says it is empty, nothing breaks;
   - an API without the endpoints (404) and one without the tables (tracking: false): "coming soon", the
     data panels hidden, no error;
   - the present box with each district's Early Reward (kind district) after floors and clears;
   - hunters.html?id=: the Sky Corridor tab with data (each district with its ranks on that district's
     boards and a link to its board, the Early Reward), and no tab on a 404 or a hunter with nothing;
   - hunters.html?id= Profile: the Sky Corridor block under Record (Tower Rank and TRP unless the Record shows
     them, the next rank's TRP as the game's Status page, districts open by Tower Rank and the next gate, the
     month's floor record per district only when the API sends districts[].record, Duremudira kills, the API's
     own towerRankGates), none on a 404 or tracking: false, no sideways scroll at 375 px;
   - the pure helpers of js/sky.js under node.

   Screenshots at 1280 and 375 px wide go to dev-shots/ (sky-*.png).

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-sky.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const Sky = require("../js/sky.js");

const root = path.join(__dirname, "..");
const shots = path.join(root, "dev-shots");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (file.endsWith(path.sep)) file += "index.html";
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };

/* ---- the fake API ---- */

const T = "2026-11-03T12:00:00Z";
const MISSIONS = Array.from({ length: 33 }, (_, i) => ({ page: Math.floor(i / 3) + 1, slot: (i % 3) + 1,
  block: (i % 2) + 1, type: (i % 6) + 1, typeName: ["floors", "antiques", "chests", "cats", "trp", "slays"][i % 6], goal: 10 + i }));
const REWARDS = [
  { id: 1, kind: "floors", threshold: 1, presentType: 7201, itemId: 11167, itemName: "Sky Corridor Medal", quantity: 10, reached: 5, claimed: 1 },
  { id: 11, kind: "clears", threshold: 1, presentType: 7201, itemId: 11167, itemName: "Sky Corridor Medal", quantity: 10, reached: 3, claimed: 2 },
  { id: 3, kind: "floors", threshold: 10, presentType: 7201, itemId: 11163, itemName: "Ancient Gold Debris", quantity: 1, reached: 2, claimed: 0 },
  // the Early Reward tab: kind district, threshold = the district, reached by a Duremudira kill there
  { id: 25, kind: "district", threshold: 3, presentType: 7201, itemId: 11167, itemName: "Sky Corridor Medal", quantity: 20, reached: 0, claimed: 0 },
  { id: 21, kind: "district", threshold: 1, presentType: 7201, itemId: 11167, itemName: "Sky Corridor Medal", quantity: 10, reached: 3, claimed: 1 }
];
// Kills are a share of the clears: 1 in 3 (rounded down) with goal 25, as the API's killsPercent.
const district = (n, c, f, p) => {
  const k = Math.floor(c / 3);
  return { district: n, shownInGame: n <= 2, clears: c, floors: f, players: p, kills: k, runs: c,
    clearsPercent: Math.min(100, Math.floor(c * 100 / 25)), floorsPercent: Math.min(100, Math.floor(f * 100 / 100)),
    killsPercent: Math.min(100, Math.floor(k * 100 / 25)),
    clearsGoalReached: c >= 25, floorsGoalReached: f >= 100, killsGoalReached: k >= 25, lastActivity: c ? T : null };
};
// The same data as an API without the kill fields (what the live API answers today).
const OLD_FIELDS = ["kills", "runs", "killsPercent", "killsGoalReached"];
const stripKills = (o) => {
  const c = JSON.parse(JSON.stringify(o));
  delete c.killsTracked;
  if (c.goals) delete c.goals.kills;
  if (c.totals) { delete c.totals.kills; delete c.totals.runs; }
  (c.districts || []).forEach((d) => OLD_FIELDS.concat(["floorsRank", "clearsRank", "killsRank"]).forEach((f) => delete d[f]));
  (c.entries || []).forEach((e) => delete e.kills);
  delete c.kills; delete c.killsRank;
  return c;
};
const old = (fn) => (p, q) => { const b = fn(p, q); return b === undefined ? b : stripKills(b); };
// killsTracked false: the API's answer on a server without the new tables.
const noKills = (p, q) => {
  const b = sample(p, q);
  if (p === "/api/public/sky/overview") {
    b.killsTracked = false; b.goals.kills = b.goals.clears; b.totals.kills = 0; b.totals.runs = 0;
    b.districts.forEach((d) => Object.assign(d, { kills: 0, runs: 0, killsPercent: 0, killsGoalReached: false }));
  }
  return b;
};

function sample(p, q) {
  if (p === "/api/public/sky/overview") return { tracking: true, killsTracked: true, goals: { clears: 25, kills: 25, floors: 100 },
    totals: { clears: 69, kills: 22, runs: 40, floors: 650, players: 5 }, lastActivity: T,
    districts: [district(1, 54, 542, 3), district(2, 10, 60, 2), district(3, 5, 48, 1), district(4, 0, 0, 0)] };
  if (p === "/api/public/sky/leaderboard") {
    const board = q.get("board");
    return { tracking: true, board, district: q.get("district"), period: q.get("period"),
      from: q.get("period") === "week" ? "2026-11-02T00:00:00Z" : null, hunters: 2,
      entries: [{ rank: 1, charId: 11, name: "Floor Fan", guildId: 100, guildName: "Sky Guild", value: board === "clears" ? 4 : board === "kills" ? 2 : 30, clears: 4, kills: 2, floors: 30, lastAt: T },
        { rank: 2, charId: 12, name: "Lone Wolf", guildId: null, guildName: null, value: board === "clears" ? 1 : board === "kills" ? 0 : 5, clears: 1, kills: 0, floors: 5, lastAt: T }] };
  }
  if (p === "/api/public/sky/guilds") return { tracking: true, pages: 11, missions: MISSIONS, total: 1,
    guilds: [{ rank: 1, guildId: 100, name: "Sky Guild", page: 2, allDone: false, members: 2, contributors: 1,
      missions: [{ slot: 1, block: 1, type: 4, typeName: "cats", goal: 6, current: 10, percent: 100 },
        { slot: 2, block: 2, type: 5, typeName: "trp", goal: 20000, current: 5000, percent: 25 },
        { slot: 3, block: 1, type: 5, typeName: "trp", goal: 25000, current: 0, percent: 0 }] }] };
  if (p === "/api/public/sky/rewards") return { tracking: true, rewards: REWARDS };
  if (p === "/api/public/sky/hunter/10") return { tracking: true, charId: 10, name: "Sky Ace", guildId: 100, guildName: "Sky Guild",
    clears: 5, kills: 3, floors: 20, lastAt: T, floorsRank: 2, clearsRank: 1, killsRank: 4, tr: null, trp: null,
    districts: [1, 2, 3, 4].map((d) => ({ district: d, kills: d === 1 ? 2 : d === 2 ? 1 : 0, clears: d === 1 ? 3 : d === 2 ? 2 : 0, floors: d === 1 ? 12 : d === 2 ? 8 : 0, lastAt: d <= 2 ? T : null,
      floorsRank: d === 1 ? 2 : d === 2 ? 1 : null, clearsRank: d === 1 ? 1 : d === 2 ? 3 : null, killsRank: d === 1 ? 1 : d === 2 ? 2 : null })),
    rewards: [{ id: 1, kind: "floors", threshold: 1, itemId: 11167, itemName: "Sky Corridor Medal", quantity: 10, reached: true, claimedAt: T },
      { id: 21, kind: "district", threshold: 1, itemId: 11167, itemName: "Sky Corridor Medal", quantity: 10, reached: true, claimedAt: null },
      { id: 2, kind: "floors", threshold: 50, itemId: 11167, itemName: "Sky Corridor Medal", quantity: 40, reached: false, claimedAt: null }],
    guildMissions: { guildId: 100, guildName: "Sky Guild", page: 2,
      missions: [{ slot: 1, block: 1, type: 4, typeName: "cats", goal: 6, guildCurrent: 10, mine: 4 }] } };
  return undefined;
}

function empty(p) {
  if (p === "/api/public/sky/overview") return { tracking: true, killsTracked: true, goals: { clears: 25, kills: 25, floors: 100 },
    totals: { clears: 0, kills: 0, runs: 0, floors: 0, players: 0 }, lastActivity: null, districts: [1, 2, 3, 4].map((n) => district(n, 0, 0, 0)) };
  if (p === "/api/public/sky/leaderboard") return { tracking: true, board: "floors", district: "all", period: "all", from: null, hunters: 0, entries: [] };
  if (p === "/api/public/sky/guilds") return { tracking: true, pages: 11, missions: MISSIONS, total: 0, guilds: [] };
  if (p === "/api/public/sky/rewards") return { tracking: true, rewards: REWARDS.map((r) => Object.assign({}, r, { reached: 0, claimed: 0 })) };
  if (p === "/api/public/sky/hunter/10") return { tracking: true, charId: 10, name: "Sky Ace", guildId: null, guildName: null,
    clears: 0, kills: 0, floors: 0, lastAt: null, floorsRank: null, clearsRank: null, killsRank: null, tr: null, trp: null,
    districts: [1, 2, 3, 4].map((d) => ({ district: d, kills: 0, clears: 0, floors: 0, lastAt: null })),
    rewards: REWARDS.map((r) => ({ id: r.id, kind: r.kind, threshold: r.threshold, itemId: r.itemId, itemName: r.itemName, quantity: r.quantity, reached: false, claimedAt: null })),
    guildMissions: null };
  return undefined;
}

const untracked = (p) => (p.startsWith("/api/public/sky/") ? { tracking: false, districts: [], entries: [], guilds: [], missions: [], rewards: [] } : undefined);
const missing = () => undefined; // every /api/public/sky/* answers 404

let hunterExtra = {}; // fields added to the profile answer (towerRank, towerPoints)
const HUNTER = { id: 10, name: "Sky Ace", hr: 999, gr: 100, weapon: "Lance", female: false, lastLogin: T,
  guildName: "Sky Guild", guildId: 100, guildRank: "Member", guildJoined: T, weaponTime: [], topMonsters: [] };

async function open(browser, url, sky, width) {
  const page = await browser.newPage({ viewport: { width: width || 1280, height: 900 } });
  const errors = [];
  const asked = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => {
    const u = new URL(route.request().url());
    asked.push(u.pathname + u.search);
    let body = u.pathname.startsWith("/api/public/sky/") ? sky(u.pathname, u.searchParams)
      : u.pathname === "/api/public/hunters/10" ? Object.assign({}, HUNTER, hunterExtra) : undefined;
    if (body === undefined && !u.pathname.startsWith("/api/public/sky/")) body = u.pathname.includes("/quests/") ? { total: 0, rows: [] } : [];
    route.fulfill({ status: body === undefined ? 404 : 200, contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(body === undefined ? { message: "Not Found" } : body) });
  });
  await page.goto(url);
  return { page, errors, asked };
}

async function shot(page, name) {
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, name), fullPage: true });
}

const text = (page, sel) => page.$eval(sel, (n) => n.textContent);
const hidden = (page, sel) => page.$eval(sel, (n) => n.hidden || n.offsetParent === null);

async function samplePage(browser, base) {
  const r = await open(browser, base + "/sky-corridor.html", sample);
  const page = r.page;
  await page.waitForSelector("#sky-districts .sky-district", { timeout: 5000 });
  await page.waitForSelector("#sky-board tbody a", { timeout: 5000 });
  await page.waitForSelector("#sky-guilds tbody a", { timeout: 5000 });
  check("sample: four districts", (await page.$$("#sky-districts .sky-district")).length === 4);
  const widths = await page.$$eval("#sky-districts .wb-fill", (f) => f.map((n) => n.style.width));
  // kills per district: 54/3=18 (72%), 10/3=3 (12%), 5/3=1 (4%), 0
  check("sample: bar widths", widths.join() === "72%,100%,12%,60%,4%,48%,0%,0%", widths.join());
  const bars = await text(page, "#sky-districts .sky-district:nth-child(1) .sky-bars");
  check("sample: kills bar", bars.includes("Duremudira kills") && bars.includes("18 / 25") && !bars.includes("clears"), bars);
  check("sample: kill stat cards", (await text(page, "#sky-totals")).includes("Duremudira kills22") && (await text(page, "#sky-totals")).includes("Sky Corridor clears69"), await text(page, "#sky-totals"));
  check("sample: goals note", (await text(page, "#sky-goals-note")) === "goals per district: 25 Duremudira kills, 100 floors", await text(page, "#sky-goals-note"));
  check("sample: kills chip shown", !(await hidden(page, '#sky-board-chips [data-board="kills"]')));
  check("sample: floors board second column is kills", (await text(page, "#sky-board thead th:nth-child(4)")) === "Duremudira kills"
    && (await text(page, "#sky-board tbody tr:nth-child(1) td:nth-child(4)")) === "2");
  check("sample: district 3 on District Progress", (await text(page, "#sky-districts .sky-district:nth-child(3)")).includes("On District Progress"));
  const card3 = await text(page, "#sky-districts .sky-district:nth-child(3)");
  check("sample: district 3 runs and clears", card3.includes("1 hunter · 5 party runs · 5 Sky Corridor clears · last clear"), card3);
  check("sample: district 3 board link", (await page.getAttribute("#sky-districts .sky-district:nth-child(3) a", "href")) === "#district-3");
  check("sample: totals", (await text(page, "#sky-totals")).includes("650"));
  check("sample: soon hidden", await hidden(page, "#sky-soon"));
  const board = await page.$$eval("#sky-board tbody a", (as) => as.map((a) => a.getAttribute("href")));
  check("sample: board links", board.join() === "/hunters.html?id=11,/guilds.html?id=100,/hunters.html?id=12", board.join());
  check("sample: no guild shows -", (await text(page, "#sky-board tbody tr:nth-child(2) td:nth-child(5)")) === "-");
  await shot(page, "sky-sample-1280.png");

  await page.click("#sky-districts .sky-district:nth-child(3) a");
  await page.waitForFunction(() => document.getElementById("sky-board-title").textContent === "Floors climbed, District 3, all time", null, { timeout: 5000 });
  check("sample: district link asks for that board", r.asked.includes("/api/public/sky/leaderboard?board=floors&district=3&period=all&limit=50"), r.asked.join());
  check("sample: district link presses the chip", (await page.getAttribute('#sky-district-chips [data-district="3"]', "aria-pressed")) === "true");
  check("sample: district link sets the address", new URL(page.url()).hash === "#district-3", page.url());
  await page.click('#sky-district-chips [data-district="all"]');
  await page.click('#sky-board-chips [data-board="kills"]');
  await page.waitForFunction(() => document.getElementById("sky-board-title").textContent.startsWith("Duremudira kills"), null, { timeout: 5000 });
  await page.waitForFunction(() => (document.querySelector("#sky-board thead th:nth-child(3)") || {}).textContent === "Duremudira kills", null, { timeout: 5000 });
  check("sample: kills board request", r.asked.includes("/api/public/sky/leaderboard?board=kills&district=all&period=all&limit=50"), r.asked.join());
  check("sample: kills board floors column", (await text(page, "#sky-board thead th:nth-child(4)")) === "Floors climbed"
    && (await text(page, "#sky-board tbody tr:nth-child(1) td:nth-child(4)")) === "30");
  await page.click('#sky-board-chips [data-board="clears"]');
  await page.click('#sky-district-chips [data-district="2"]');
  await page.click('#sky-period-chips [data-period="week"]');
  await page.waitForFunction(() => document.getElementById("sky-board-note").textContent.includes("since"), null, { timeout: 5000 });
  const last = r.asked.filter((a) => a.startsWith("/api/public/sky/leaderboard")).pop();
  check("sample: board request", last === "/api/public/sky/leaderboard?board=clears&district=2&period=week&limit=50", last);
  check("sample: week caveat shown", !(await hidden(page, "#sky-week-rule")));
  check("sample: board title", (await text(page, "#sky-board-title")) === "Sky Corridor clears, District 2, this week", await text(page, "#sky-board-title"));
  check("sample: clears column first", (await text(page, "#sky-board thead th:nth-child(3)")) === "Sky Corridor clears"
    && (await text(page, "#sky-board thead th:nth-child(4)")) === "Floors climbed");

  check("sample: 11 mission pages", (await page.$$("#sky-page-chips .chip")).length === 11);
  await page.click('#sky-page-chips [data-page="2"]');
  const pageRows = await page.$$eval("#sky-page tbody tr", (rows) => rows.map((x) => x.textContent));
  check("sample: page 2 missions", pageRows.length === 3 && pageRows[0].includes("Cats saved") && pageRows[0].includes("13"), pageRows.join(" | "));
  const guild = await text(page, "#sky-guilds tbody tr");
  check("sample: guild missions", guild.includes("Cats saved (District 1) 10 / 6 · 100%") && guild.includes("5,000 / 20,000 · 25%"), guild);
  const rewards = await page.$$eval("#sky-rewards tbody tr", (rows) => rows.map((x) => x.textContent));
  check("sample: rewards order", rewards.length === 5 && rewards[0].startsWith("1 floor") && rewards[1].startsWith("10 floors")
    && rewards[2].startsWith("1 Sky Corridor clear") && rewards[3].startsWith("First Duremudira kill in District 1")
    && rewards[4].startsWith("First Duremudira kill in District 3"), rewards.join(" | "));
  check("sample: early reward counts", rewards[3].endsWith("31") && rewards[4].endsWith("00"), rewards.slice(3).join(" | "));
  check("sample: errors", r.errors.length === 0, r.errors.join("; "));
  await page.close();

  const m = await open(browser, base + "/sky-corridor.html", sample, 375);
  await m.page.waitForSelector("#sky-guilds tbody a", { timeout: 5000 });
  const overflow = await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("sample 375: no sideways scroll of the page", overflow <= 0, String(overflow));
  await shot(m.page, "sky-sample-375.png");
  await m.page.close();
}

// sky-corridor.html#district-4 (the hunter profile's district links) opens that district's board.
async function districtAddress(browser, base) {
  const r = await open(browser, base + "/sky-corridor.html#district-4", sample);
  await r.page.waitForSelector("#sky-board tbody a", { timeout: 5000 });
  check("#district-4: first board request", r.asked.filter((a) => a.startsWith("/api/public/sky/leaderboard"))[0]
    === "/api/public/sky/leaderboard?board=floors&district=4&period=all&limit=50", r.asked.join());
  check("#district-4: title", (await text(r.page, "#sky-board-title")) === "Floors climbed, District 4, all time", await text(r.page, "#sky-board-title"));
  check("#district-4: errors", r.errors.length === 0, r.errors.join("; "));
  await r.page.close();
}

async function oldPage(browser, base) {
  for (const [label, api] of [["older API", old(sample)], ["killsTracked false", noKills]]) {
    const r = await open(browser, base + "/sky-corridor.html", api);
    await r.page.waitForSelector("#sky-districts .sky-district", { timeout: 5000 });
    await r.page.waitForSelector("#sky-board tbody a", { timeout: 5000 });
    const L = label + ": ";
    const bars = await text(r.page, "#sky-districts .sky-district:nth-child(1) .sky-bars");
    check(L + "old clears bar", bars.includes("Duremudira clears") && bars.includes("54 / 25") && !bars.includes("kills"), bars);
    check(L + "old stat card", (await text(r.page, "#sky-totals")).includes("Duremudira clears69") && !(await text(r.page, "#sky-totals")).includes("kills"), await text(r.page, "#sky-totals"));
    check(L + "old goals note", (await text(r.page, "#sky-goals-note")) === "goals per district: 25 clears, 100 floors", await text(r.page, "#sky-goals-note"));
    check(L + "kills chip hidden", await hidden(r.page, '#sky-board-chips [data-board="kills"]'));
    check(L + "floors board second column is clears", (await text(r.page, "#sky-board thead th:nth-child(4)")) === "Sky Corridor clears"
      && (await text(r.page, "#sky-board tbody tr:nth-child(1) td:nth-child(4)")) === "4");
    check(L + "errors", r.errors.length === 0, r.errors.join("; "));
    if (label === "older API") await shot(r.page, "sky-old-1280.png");
    await r.page.close();
  }
  const h = await open(browser, base + "/hunters.html?id=10#sky", old(sample));
  await h.page.waitForSelector("#tab-sky:not([hidden])", { timeout: 5000 });
  const sky = await text(h.page, "#panel-sky");
  check("older API hunter: no kills card or column", !sky.includes("kills") && !sky.includes("Kills") && sky.includes("Sky Corridor clears"), sky.slice(0, 200));
  check("older API hunter: no district rank column", !sky.includes("Rank in the district"), sky.slice(0, 400));
  check("older API hunter: errors", h.errors.length === 0, h.errors.join("; "));
  await h.page.close();
}

async function emptyPage(browser, base) {
  for (const width of [1280, 375]) {
    const r = await open(browser, base + "/sky-corridor.html", empty, width);
    await r.page.waitForSelector("#sky-board .empty-cell", { timeout: 5000 });
    await r.page.waitForSelector("#sky-guilds .empty-cell", { timeout: 5000 });
    check("empty: board message", (await text(r.page, "#sky-board .empty-cell")).includes("Nobody has cleared a Sky Corridor quest yet"));
    check("empty: guilds message", (await text(r.page, "#sky-guilds .empty-cell")).includes("No guild has started"));
    check("empty: last clear none", (await text(r.page, "#sky-totals")).includes("None yet"));
    check("empty: bars at 0", (await r.page.$$eval("#sky-districts .wb-fill", (f) => f.every((n) => n.style.width === "0%"))));
    check("empty: rewards listed", (await r.page.$$("#sky-rewards tbody tr")).length === 5);
    check("empty: errors", r.errors.length === 0, r.errors.join("; "));
    await shot(r.page, "sky-empty-" + width + ".png");
    await r.page.close();
  }
}

async function soonPage(browser, base) {
  for (const [label, api] of [["404", missing], ["tracking false", untracked]]) {
    for (const width of [1280, 375]) {
      const r = await open(browser, base + "/sky-corridor.html", api, width);
      await r.page.waitForFunction(() => !document.getElementById("sky-soon").hidden, null, { timeout: 5000 }).catch(() => {});
      check(`${label}: coming soon`, !(await hidden(r.page, "#sky-soon")) && (await text(r.page, "#sky-soon")).includes("Sky Corridor stats are coming soon"));
      for (const id of ["sky-overview", "leaderboard", "missions", "rewards"]) check(`${label}: #${id} hidden`, await hidden(r.page, "#" + id));
      check(`${label}: about still shown`, !(await hidden(r.page, "#about")));
      check(`${label}: no error text`, !/Could not load/.test(await text(r.page, "main")));
      check(`${label}: errors`, r.errors.length === 0, r.errors.join("; "));
      if (label === "404") await shot(r.page, "sky-404-" + width + ".png");
      await r.page.close();
    }
  }
}

async function hunterTab(browser, base) {
  let r = await open(browser, base + "/hunters.html?id=10#sky", sample);
  await r.page.waitForSelector("#tab-sky:not([hidden])", { timeout: 5000 });
  check("hunter: sky tab selected from #sky", (await r.page.getAttribute("#tab-sky", "aria-selected")) === "true");
  check("hunter: profile hidden", await hidden(r.page, "#panel-profile"));
  const sky = await text(r.page, "#panel-sky");
  check("hunter: ranks", sky.includes("#1") && sky.includes("#2"), sky.slice(0, 200));
  check("hunter: kills card and board", sky.includes("Duremudira kills3") && sky.includes("Kills board#4") && sky.includes("Sky Corridor clears5"), sky.slice(0, 300));
  const heads = await r.page.$$eval("#panel-sky .sky-hunter > section:first-child table thead th", (ths) => ths.map((t) => t.textContent));
  check("hunter: district table kills and rank columns", heads.join() === "District,Duremudira kills,Sky Corridor clears,Floors,Rank in the district,Last clear", heads.join());
  const row1 = await r.page.$$eval("#panel-sky .sky-hunter > section:first-child table tbody tr:first-child td", (tds) => tds.map((t) => t.textContent));
  check("hunter: district 1 row", row1.slice(0, 5).join() === "District 1,2,3,12,#1 kills · #1 clears · #2 floors", row1.join());
  const row3 = await r.page.$$eval("#panel-sky .sky-hunter > section:first-child table tbody tr:nth-child(3) td", (tds) => tds.map((t) => t.textContent));
  check("hunter: district 3 row without progress", row3.slice(0, 5).join() === "District 3,0,0,0,-", row3.join());
  check("hunter: early reward", sky.includes("First Duremudira kill in District 1") && sky.includes("Waiting in the box"), sky);
  check("hunter: reward received", sky.includes("Sky Corridor Medal x10") && sky.includes("Not yet"));
  check("hunter: mission share", sky.includes("Cats saved") && sky.includes("40%"), sky);
  const g = await r.page.$$eval("#panel-sky a", (as) => as.map((a) => a.getAttribute("href")));
  check("hunter: links", g.includes("/guilds.html?id=100") && g.includes("/sky-corridor.html#leaderboard")
    && g.includes("/sky-corridor.html#district-1") && g.includes("/sky-corridor.html#district-4"), g.join());
  check("hunter: errors", r.errors.length === 0, r.errors.join("; "));
  await shot(r.page, "sky-hunter-1280.png");
  await r.page.setViewportSize({ width: 375, height: 900 });
  await shot(r.page, "sky-hunter-375.png");
  await r.page.close();

  for (const [label, api] of [["404", missing], ["nothing", empty], ["tracking false", untracked]]) {
    r = await open(browser, base + "/hunters.html?id=10#sky", api);
    await r.page.waitForSelector("#tab-profile", { timeout: 5000 });
    await r.page.waitForTimeout(400);
    check(`hunter ${label}: no sky tab`, await hidden(r.page, "#tab-sky"));
    check(`hunter ${label}: profile shown`, !(await hidden(r.page, "#panel-profile")));
    check(`hunter ${label}: errors`, r.errors.length === 0, r.errors.join("; "));
    await r.page.close();
  }
}

// A hunter at Tower Rank 57 with this month's records (the API change asked for: districts[].record, recordPeriod).
function climber(p, q) {
  const h = sample(p, q);
  if (p !== "/api/public/sky/hunter/10") return h;
  return Object.assign({}, h, { tr: 57, trp: 107250, recordPeriod: "2026-11",
    districts: h.districts.map((d) => Object.assign({}, d, { record: d.district === 1 ? 34 : d.district === 2 ? 8 : 0 })) });
}

async function towerBlock(browser, base) {
  const block = "#panel-profile .sky-tower";
  const rows = (page) => page.$$eval(block + " tbody tr", (trs) => trs.map((tr) => Array.from(tr.cells).map((c) => c.textContent).join("|")));
  const heads = (page) => page.$$eval(block + " thead th", (ths) => ths.map((t) => t.textContent).join("|"));

  // TR 57, records sent, the profile without tower fields: the block has the score cards
  let r = await open(browser, base + "/hunters.html?id=10", climber);
  await r.page.waitForSelector(block, { timeout: 5000 });
  let t = await text(r.page, block);
  check("tower block: rank, points, next", t.includes("Sky Corridor Rank57") && t.includes("Sky Corridor Points107,250") && t.includes("Next rank at109,000 SC Points"), t.slice(0, 300));
  check("tower block: districts open", t.includes("Districts open2 of 4"), t.slice(0, 300));
  check("tower block: next gate", t.includes("District 3 opens at Sky Corridor Rank 100 (295,000 SC Points, 187,750 to go)."), t);
  check("tower block: heads with records and kills", (await heads(r.page)) === "District|Opens at|Status|Floor record, November 2026|Duremudira kills", await heads(r.page));
  const climberRows = await rows(r.page);
  check("tower block: rows", climberRows.join(" / ") === "District 1|Open to all|Open|34|2 / District 2|Sky Corridor Rank 51 or GR 500|Open|8|1 / "
    + "District 3|Sky Corridor Rank 100|Locked|0|0 / District 4|Sky Corridor Rank 200|Locked|0|0", climberRows.join(" / "));
  check("tower block: note names both ways", t.includes("Districts 2, 3 and 4 open at Sky Corridor Rank 51, 100 and 200, and District 2 also at G Rank 500"), t);
  check("tower block: monthly reset note", t.includes("start again at floor 0 each month (UTC)") && t.includes("Sky Corridor Rank 51, 100 and 200"), t);
  check("tower block: under Record", await r.page.$eval(block, (b) => b.parentElement.previousElementSibling.querySelector(".guild-stats") !== null));
  check("tower block: links the Sky Corridor tab", (await r.page.getAttribute(block + " .panel-head a", "href")) === "#sky");
  check("tower block: errors", r.errors.length === 0, r.errors.join("; "));
  await r.page.setViewportSize({ width: 375, height: 900 });
  const overflow = await r.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("tower block 375: no sideways scroll of the page", overflow <= 0, String(overflow));
  await shot(r.page, "sky-tower-block-375.png");
  await r.page.close();

  // the profile's Record already shows Tower Rank and Tower Points: the block leaves those two cards out
  hunterExtra = { towerRank: 57, towerPoints: 107250 };
  r = await open(browser, base + "/hunters.html?id=10", climber);
  await r.page.waitForSelector(block, { timeout: 5000 });
  t = await text(r.page, block);
  const record = await r.page.$$eval("#panel-profile .guild-stats .guild-stat", (n) => n.map((x) => x.textContent));
  check("tower block: score once", !t.includes("Sky Corridor Rank57") && t.includes("Next rank at109,000 SC Points")
    && record.includes("Sky Corridor Rank57") && record.includes("Sky Corridor Points107,250"), t.slice(0, 200) + " / " + record.join());
  await r.page.close();
  hunterExtra = {};

  // today's API (no records): rank 1 as the game shows for TR and TRP 0, no record column, the first gate
  r = await open(browser, base + "/hunters.html?id=10", sample);
  await r.page.waitForSelector(block, { timeout: 5000 });
  t = await text(r.page, block);
  check("tower block, no SC Points: rank 1", t.includes("Sky Corridor Rank1") && t.includes("Sky Corridor Points0") && t.includes("Next rank at500 SC Points") && t.includes("Districts open1 of 4"), t.slice(0, 300));
  check("tower block, no SC Points: first gate", t.includes("District 2 opens at Sky Corridor Rank 51 (88,000 SC Points, 88,000 to go) or at G Rank 500."), t);
  check("tower block, no records: no record column", (await heads(r.page)) === "District|Opens at|Status|Duremudira kills", await heads(r.page));
  check("tower block, no records: no reset note", !t.includes("start again"), t);
  await r.page.close();

  // G Rank 500 opens District 2 without the Tower Rank; GR 499 does not; the 3rd and 4th keep the Tower Rank gates
  for (const [gr, d2] of [[499, "Locked"], [500, "Open"], [999, "Open"]]) {
    hunterExtra = { gr };
    r = await open(browser, base + "/hunters.html?id=10", sample);
    await r.page.waitForSelector(block, { timeout: 5000 });
    t = await text(r.page, block);
    const rs = await rows(r.page);
    check(`tower block, GR ${gr} TR 1: District 2 ${d2}`, rs.map((x) => x.split("|").slice(0, 3).join("|")).join(" / ")
      === `District 1|Open to all|Open / District 2|Sky Corridor Rank 51 or GR 500|${d2} / District 3|Sky Corridor Rank 100|Locked / District 4|Sky Corridor Rank 200|Locked`, rs.join(" / "));
    check(`tower block, GR ${gr}: count and note`, t.includes(`Districts open${d2 === "Open" ? 2 : 1} of 4`)
      && (d2 === "Open" ? t.includes("District 3 opens at Sky Corridor Rank 100 (295,000 SC Points, 295,000 to go).") && !t.includes("District 2 opens at")
        : t.includes("District 2 opens at Sky Corridor Rank 51 (88,000 SC Points, 88,000 to go) or at G Rank 500.")), t.slice(0, 300));
    if (gr === 500) {
      await shot(r.page, "sky-tower-gr500-1280.png");
      await r.page.setViewportSize({ width: 375, height: 900 });
      check("tower block GR 500, 375: no sideways scroll", (await r.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
      await shot(r.page, "sky-tower-gr500-375.png");
    }
    await r.page.close();
  }
  hunterExtra = {};

  // the API sends the GR way (0 = off, another number wins) and a TR 57 hunter at GR 0 still has the Tower Rank way
  const grApi = (v) => (p, q) => (p === "/api/public/sky/hunter/10" ? Object.assign(climber(p, q), { secondDistrictGR: v, tr: 1, trp: 0 }) : sample(p, q));
  for (const [v, gr, d2, opensText] of [[0, 600, "Locked", false], [100, 100, "Open", "Sky Corridor Rank 51 or GR 100"], [800, 600, "Locked", "Sky Corridor Rank 51 or GR 800"]]) {
    hunterExtra = { gr };
    r = await open(browser, base + "/hunters.html?id=10", grApi(v));
    await r.page.waitForSelector(block, { timeout: 5000 });
    const rs = await rows(r.page);
    check(`tower block, API GR ${v}, hunter GR ${gr}: District 2 ${d2}`, rs[1].split("|").slice(0, 3).join("|")
      === `District 2|${opensText || "Sky Corridor Rank 51"}|${d2}`, rs[1]);
    await r.page.close();
  }
  hunterExtra = {};

  // the API's own gates
  const gated = (p, q) => (p === "/api/public/sky/hunter/10" ? Object.assign(climber(p, q), { towerRankGates: [10, 20, 30] }) : sample(p, q));
  r = await open(browser, base + "/hunters.html?id=10", gated);
  await r.page.waitForSelector(block, { timeout: 5000 });
  t = await text(r.page, block);
  check("tower block, API gates: all open, no next gate", t.includes("Districts open4 of 4") && !t.includes("opens at Sky Corridor Rank") && t.includes("Sky Corridor Rank 10, 20 and 30"), t);
  await r.page.close();

  for (const [label, api] of [["404", missing], ["tracking false", untracked]]) {
    r = await open(browser, base + "/hunters.html?id=10", api);
    await r.page.waitForSelector("#panel-profile .guild-stats", { timeout: 5000 });
    await r.page.waitForTimeout(400);
    check(`tower block ${label}: none`, (await r.page.$$(block)).length === 0);
    check(`tower block ${label}: errors`, r.errors.length === 0, r.errors.join("; "));
    await r.page.close();
  }
}

function helpers() {
  // Tower Rank: Erupe's towerRankSteps (the client's table); TR 57 / 107,250 TRP shows (Next:109000) in game
  // (hvmhfz_re docs/tower.md 12.5.1)
  check("Sky Corridor points for rank", Sky.towerPointsForRank(1) === 0 && Sky.towerPointsForRank(2) === 500 && Sky.towerPointsForRank(9) === 4000
    && Sky.towerPointsForRank(10) === 5000 && Sky.towerPointsForRank(58) === 109000, String(Sky.towerPointsForRank(58)));
  check("gate points", Sky.towerPointsForRank(51) === 88000 && Sky.towerPointsForRank(100) === 295000 && Sky.towerPointsForRank(200) === 1195000);
  check("rank of points", Sky.towerRankOfPoints(0) === 1 && Sky.towerRankOfPoints(499) === 1 && Sky.towerRankOfPoints(500) === 2
    && Sky.towerRankOfPoints(107250) === 57 && Sky.towerRankOfPoints(87999) === 50 && Sky.towerRankOfPoints(88000) === 51
    && Sky.towerRankOfPoints(99999999) === 999);
  check("rank shown", Sky.towerRankShown(null, null) === 1 && Sky.towerRankShown(57, 107250) === 57 && Sky.towerRankShown(null, 100) === 0);
  check("next at", Sky.towerNextAt(57) === 109000 && Sky.towerNextAt(1) === 500 && Sky.towerNextAt(0) === 500 && Sky.towerNextAt(999) === null);
  const open = (rank, gates) => Sky.towerDistricts(rank, gates).map((d) => d.open ? 1 : 0).join("");
  check("districts by rank", open(1) === "1000" && open(50) === "1000" && open(51) === "1100" && open(99) === "1100"
    && open(100) === "1110" && open(200) === "1111" && open(5, [0, 0, 0]) === "1111" && open(15, [10, 20, 30]) === "1100");
  const openGR = (rank, gr, v) => Sky.towerDistricts(rank, undefined, gr, v).map((d) => d.open ? 1 : 0).join("");
  check("districts by G Rank", Sky.SECOND_DISTRICT_GR === 500 && openGR(0, 499) === "1000" && openGR(0, 500) === "1100"
    && openGR(0, 999) === "1100" && openGR(51, 0) === "1100" && openGR(99, 0) === "1100" && openGR(100, 499) === "1110"
    && openGR(0, 500) !== "1110" && openGR(200, 0) === "1111" && openGR(1, null) === "1000" && openGR(1, undefined) === "1000"
    && openGR(1, 500, 0) === "1000" && openGR(1, 300, 300) === "1100" && openGR(1, 500, null) === "1100");
  check("record period", Sky.recordPeriodText("2026-11") === "November 2026" && Sky.recordPeriodText("2026-W49") === "week 2026-W49"
    && Sky.recordPeriodText("all") === "all time" && Sky.recordPeriodText(undefined) === "this month");

  check("percent caps", Sky.percent(54, 25) === 100 && Sky.percent(10, 25) === 40 && Sky.percent(1, 0) === 0);
  check("milestone", Sky.milestone("floors", 1) === "1 floor" && Sky.milestone("clears", 25) === "25 Sky Corridor clears"
    && Sky.milestone("clears", 1) === "1 Sky Corridor clear" && Sky.milestone("district", 4) === "First Duremudira kill in District 4");
  check("district rank", Sky.districtRank({ killsRank: 1, clearsRank: 2, floorsRank: 3 }, true) === "#1 kills · #2 clears · #3 floors"
    && Sky.districtRank({ killsRank: 1, clearsRank: 2, floorsRank: 3 }, false) === "#2 clears · #3 floors"
    && Sky.districtRank({ killsRank: null, clearsRank: null, floorsRank: null }, true) === "-");
  check("mission labels", Object.keys(Sky.MISSION_TYPES).length === 6 && Sky.missionLabel("x") === "Unknown mission");
  check("hasData", !Sky.hunterHasData(null) && !Sky.hunterHasData({ tracking: false, clears: 3 })
    && !Sky.hunterHasData(empty("/api/public/sky/hunter/10")) && Sky.hunterHasData(sample("/api/public/sky/hunter/10")) && Sky.hunterHasData({ kills: 1, clears: 0, floors: 0 })
    && Sky.hunterHasData({ clears: 0, floors: 0, rewards: [], guildMissions: { missions: [{ mine: 1 }] } }));
}

(async () => {
  helpers();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  try {
    await samplePage(browser, base);
    await districtAddress(browser, base);
    await oldPage(browser, base);
    await emptyPage(browser, base);
    await soonPage(browser, base);
    await hunterTab(browser, base);
    await towerBlock(browser, base);
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) {
    failures.forEach((f) => console.log("FAIL " + f));
    process.exit(1);
  }
  console.log("sky corridor OK");
})().catch((e) => { console.error(e); process.exit(1); });
