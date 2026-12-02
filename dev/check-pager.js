#!/usr/bin/env node
/* Checks the shared pager (js/pager.js) and the paged tables that use it:

   - the pure part in Node: page count, the page kept in range, the page buttons (first, last, a few around the
     current one, a gap of one page shown as that page), the "Showing 1-25 of N" note;
   - the Worlds page's "Players over time" table (worlds.html, js/worlds-history.js) in headless Chromium on a fake
     API: 25 rows a page, Previous / numbers / Next with aria-current and the nav's aria-label, the last page, Per page
     keeping the first row in view, a header sort that sorts every row (not just the page) and goes back to page 1,
     a search that filters first, then pages, from page 1, a new time range back to page 1, Enter on Next keeps the
     focus in the pager, no sideways scroll at 375 px, no page errors;
   - the account page's hunts by monster (account.html, js/account.js): 25 of 60 a page, the last page, a sort
     across pages, another character back on page 1;
   - the Events page's quest pool (events.html, js/events.js): 25 of the API's 200 a page, the last page, the filter
     pages its matches from page 1;
   - screenshots of the table at 1280 and 375 px in $SHOTS (default /srv/devbot/.bot-logs/site-paging/).

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-pager.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const assert = require("assert");
const http = require("http");
const fs = require("fs");
const path = require("path");
const Pager = require("../js/pager.js");

const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };

/* ---- the pure part ---- */

const pure = {
  "pageCount: at least one page, rounds up": () => {
    assert.strictEqual(Pager.pageCount(0, 25), 1);
    assert.strictEqual(Pager.pageCount(25, 25), 1);
    assert.strictEqual(Pager.pageCount(26, 25), 2);
    assert.strictEqual(Pager.pageCount(130, 25), 6);
    assert.strictEqual(Pager.pageCount(500, 100), 5);
  },
  "clamp: the page stays inside the list": () => {
    assert.strictEqual(Pager.clamp(9, 130, 25), 5);
    assert.strictEqual(Pager.clamp(-1, 130, 25), 0);
    assert.strictEqual(Pager.clamp(3, 0, 25), 0);
    assert.strictEqual(Pager.clamp("x", 130, 25), 0);
  },
  "pageWindow: first, last, a few around, gaps": () => {
    assert.deepStrictEqual(Pager.pageWindow(0, 1, 2), [0]);
    assert.deepStrictEqual(Pager.pageWindow(0, 6, 2), [0, 1, 2, null, 5]);
    assert.deepStrictEqual(Pager.pageWindow(3, 6, 2), [0, 1, 2, 3, 4, 5]);
    assert.deepStrictEqual(Pager.pageWindow(9, 20, 1), [0, null, 8, 9, 10, null, 19]);
    assert.deepStrictEqual(Pager.pageWindow(19, 20, 1), [0, null, 18, 19]);
    // a gap of one page shows that page rather than "..."
    assert.deepStrictEqual(Pager.pageWindow(3, 20, 1), [0, 1, 2, 3, 4, null, 19]);
  },
  "note: Showing first-last of total": () => {
    assert.strictEqual(Pager.note(0, 25, 130, "players"), "Showing 1–25 of 130 players");
    assert.strictEqual(Pager.note(5, 25, 130, "players"), "Showing 126–130 of 130 players");
    assert.strictEqual(Pager.note(1, 25, 1300), "Showing 26–50 of 1,300");
    assert.strictEqual(Pager.note(0, 25, 0), "");
  }
};
Object.keys(pure).forEach((name) => {
  try { pure[name](); } catch (e) { failures.push(name + ": " + e.message); }
});

/* ---- the browser part ---- */

let chromium;
try { ({ chromium } = require("playwright")); } catch (e) {
  failures.push("playwright not found: run with NODE_PATH=/root/work/pw-tools/node_modules");
}

const root = path.join(__dirname, "..");
const SHOTS = process.env.SHOTS || "/srv/devbot/.bot-logs/site-paging";
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (file.endsWith(path.sep)) file += "index.html";
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});
const CORS = { "Access-Control-Allow-Origin": "*" };

// Made-up players: Hunter001 has the most play time, Hunter130 the least (so a sort turns the list around).
function players(n) {
  const now = Date.parse("2026-12-02T09:00:00Z");
  return Array.from({ length: n }, (_, i) => ({
    characterId: 1000 + i, name: "Hunter" + String(i + 1).padStart(3, "0"), hr: 999, gr: i * 7,
    playtimeSeconds: (n - i) * 3600, sessions: (i % 9) + 1, secondsInRange: 600 + i,
    lastSeen: new Date(now - i * 60000).toISOString(), online: i < 2
  }));
}
function history(range) {
  const list = players(range === "7d" ? 60 : 130);
  return { range, from: "2026-12-01T09:00:00Z", to: "2026-12-02T09:00:00Z", bucketSeconds: 3600,
    trackingSince: "2026-11-01T00:00:00Z", onlineNow: 2, peak: 9, average: 4.5,
    points: [{ at: "2026-12-01T09:00:00Z", average: 4, peak: 6 }], activeBucketSeconds: 3600, active: [],
    playerTotal: range === "7d" ? 60 : 700, players: list };
}

async function worlds(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/public/worlds/history") {
      return route.fulfill({ status: 200, contentType: "application/json", headers: CORS,
        body: JSON.stringify(history(url.searchParams.get("range"))) });
    }
    return route.fulfill({ status: 503, headers: CORS, body: "" });
  });
  await page.goto("http://127.0.0.1:" + server.address().port + "/worlds.html");

  const names = () => page.$$eval("#history-players tr .cell-name a", (as) => as.map((a) => a.textContent));
  const note = () => page.$eval("#history-pager .pager-note", (n) => n.textContent).catch(() => "");
  const current = () => page.$eval('#history-pager [aria-current="page"]', (b) => b.textContent).catch(() => "");
  const buttons = () => page.$$eval("#history-pager .pager-pages > *", (bs) => bs.map((b) => b.textContent));
  const waitNote = (want) => page.waitForFunction((w) => {
    const n = document.querySelector("#history-pager .pager-note");
    return n && n.textContent === w;
  }, want, { timeout: 5000 }).catch(() => {});

  await waitNote("Showing 1–25 of 130 players");
  let got = await names();
  check("worlds: 25 rows on page 1", got.length === 25 && got[0] === "Hunter001" && got[24] === "Hunter025", got.join(","));
  check("worlds: note", (await note()) === "Showing 1–25 of 130 players", await note());
  check("worlds: page buttons", JSON.stringify(await buttons()) === JSON.stringify(["Previous", "1", "2", "3", "…", "6", "Next"]),
    JSON.stringify(await buttons()));
  check("worlds: nav label", (await page.getAttribute("#history-pager", "aria-label")) === "Player list pages");
  check("worlds: page 1 current", (await current()) === "1");
  check("worlds: Previous off on page 1", await page.$eval('#history-pager [data-key="prev"]', (b) => b.disabled));
  check("worlds: API cap said", /hold the 130 most recently seen of 700 players/.test(await page.textContent("#players-note")),
    await page.textContent("#players-note"));

  await page.click('#history-pager [data-key="next"]');
  got = await names();
  check("worlds: Next shows 26-50", got[0] === "Hunter026" && got.length === 25 && (await current()) === "2", got[0]);
  check("worlds: focus stays on Next", (await page.evaluate(() => document.activeElement.getAttribute("data-key"))) === "next");
  await page.keyboard.press("Enter");
  check("worlds: Enter on Next", (await current()) === "3" && (await names())[0] === "Hunter051");

  await page.click('#history-pager [aria-label="Page 6"]');
  got = await names();
  check("worlds: last page has 5 rows", got.length === 5 && got[4] === "Hunter130", got.join(","));
  check("worlds: Next off on the last page", await page.$eval('#history-pager [data-key="next"]', (b) => b.disabled));

  await page.selectOption("#history-pager select", "50");
  check("worlds: Per page 50 keeps row 126 in view", (await note()) === "Showing 101–130 of 130 players" &&
    (await current()) === "3", await note());
  await page.selectOption("#history-pager select", "25");
  check("worlds: back to 25 a page", (await note()) === "Showing 101–125 of 130 players", await note());

  // Sort by play time: the whole list turns around, from page 1.
  const playHead = 'table:has(#history-players) thead th:nth-child(2)';
  await page.click(playHead);
  got = await names();
  check("worlds: sort ascending sorts every row", got[0] === "Hunter130" && got[24] === "Hunter106" && (await current()) === "1",
    got[0] + ".." + got[24] + " page " + (await current()));
  await page.click('#history-pager [data-key="next"]');
  got = await names();
  check("worlds: page 2 continues the sort", got[0] === "Hunter105", got[0]);
  await page.click(playHead);
  got = await names();
  check("worlds: sort descending", got[0] === "Hunter001" && (await current()) === "1", got[0]);
  await page.click('#history-pager [aria-label="Page 3"]');

  // Search: filters first, then pages, from page 1, and keeps the sort.
  await page.fill("#history-search", "hunter1");
  await waitNote("Showing 1–25 of 31 players");
  got = await names();
  check("worlds: search pages its matches from page 1", got.length === 25 && got[0] === "Hunter100" && (await current()) === "1",
    (await note()) + " " + got[0]);
  await page.click('#history-pager [data-key="next"]');
  got = await names();
  check("worlds: search page 2", got.length === 6 && got[5] === "Hunter130", got.join(","));
  await page.fill("#history-search", "nobody here");
  await page.waitForFunction(() => document.querySelector("#history-pager").hidden, null, { timeout: 5000 }).catch(() => {});
  check("worlds: no match hides the pager", await page.$eval("#history-pager", (n) => n.hidden) &&
    /No player matches/.test(await page.textContent("#history-players")));
  await page.fill("#history-search", "");
  await waitNote("Showing 1–25 of 130 players");

  // A new range starts on page 1.
  await page.click('#history-pager [aria-label="Page 3"]');
  await page.click('#history-ranges [data-range="7d"]');
  await waitNote("Showing 1–25 of 60 players");
  check("worlds: new range on page 1", (await current()) === "1" && (await note()) === "Showing 1–25 of 60 players", await note());

  fs.mkdirSync(SHOTS, { recursive: true });
  await page.click('#history-ranges [data-range="24h"]');
  await waitNote("Showing 1–25 of 130 players");
  await page.click('#history-pager [aria-label="Page 2"]');
  const panel = await page.$("#history-panel");
  await panel.screenshot({ path: path.join(SHOTS, "worlds-players-1280.png") });

  await page.setViewportSize({ width: 375, height: 800 });
  await page.waitForTimeout(250);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  check("worlds: no sideways scroll at 375 px", wide <= 375, String(wide));
  const pagerBox = await page.$eval("#history-pager", (n) => {
    const r = n.getBoundingClientRect();
    const kids = Array.from(n.querySelectorAll("button, select")).map((b) => b.getBoundingClientRect());
    return { right: r.right, worst: Math.max.apply(null, kids.map((k) => k.right)), small: Math.min.apply(null, kids.map((k) => k.height)) };
  });
  check("worlds: pager fits at 375 px", pagerBox.worst <= 375, JSON.stringify(pagerBox));
  check("worlds: buttons big enough to tap", pagerBox.small >= 32, JSON.stringify(pagerBox));
  await panel.screenshot({ path: path.join(SHOTS, "worlds-players-375.png") });

  check("worlds: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

// The Events page's quest pool (events.html, js/events.js): the API sends the newest 200 of 548; 25 a page.
async function events(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const quests = Array.from({ length: 200 }, (_, i) => ({ questId: 60000 + i, questType: i % 3 ? 9 : 28, maxPlayers: 4,
    startTime: 1764000000 - i * 3600 }));
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/public/events") {
      return route.fulfill({ status: 200, contentType: "application/json", headers: CORS,
        body: JSON.stringify({ now: 1764000000, events: [], quests, prizes: [], questCount: 548 }) });
    }
    return route.fulfill({ status: 404, headers: CORS, body: "" });
  });
  await page.goto("http://127.0.0.1:" + server.address().port + "/events.html");
  const ids = () => page.$$eval("#event-quests tbody tr a", (as) => as.map((a) => a.textContent));
  const note = () => page.$eval("#event-quests .pager-note", (n) => n.textContent).catch(() => "");
  await page.waitForSelector("#event-quests .pager-note", { timeout: 5000 }).catch(() => {});
  let got = await ids();
  check("events: 25 of the 200 quests on page 1", got.length === 25 && got[0] === "60000" && (await note()) === "Showing 1\u201325 of 200 quests",
    got.length + " " + (await note()));
  check("events: the note says the API sends the newest 200", /548 event quests .*most recent 200/.test(
    await page.textContent("#event-quests .panel-note")));
  check("events: nav label", (await page.getAttribute("#event-quests nav", "aria-label")) === "Event quest pages");
  await page.click('#event-quests [aria-label="Page 8"]');
  got = await ids();
  check("events: the last page", got.length === 25 && got[24] === "60199", got.join(","));
  await page.fill("#event-quests input[type=search]", "28");
  const want = quests.filter((q) => String(q.questId).indexOf("28") !== -1 || String(q.questType).indexOf("28") !== -1).length;
  await page.waitForFunction((w) => ((document.querySelector("#event-quests .pager-note") || {}).textContent || "").indexOf("of " + w + " quests") !== -1,
    want, { timeout: 5000 }).catch(() => {});
  got = await ids();
  check("events: the filter pages its matches from page 1", got[0] === "60000" && (await note()) === "Showing 1\u201325 of " + want + " quests",
    got[0] + " " + (await note()));
  check("events: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

// The account page's hunts by monster (account.html, js/account.js): 60 species, 25 a page, a sort across pages,
// another character back on page 1.
async function account(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const token = "e30." + Buffer.from(JSON.stringify({ exp: 4102444800 })).toString("base64url") + ".x";
  await page.addInitScript((t) => {
    localStorage.setItem("hvmhfz.token", t);
    localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
  }, token);
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
  // Monster 1 has the most hunts, monster 60 the fewest; the second character hunted 30 species.
  const hunts = (n) => ({ totalKills: 1, recent: [],
    monsters: Array.from({ length: n }, (_, i) => ({ id: i + 1, name: "Monster" + String(i + 1).padStart(2, "0"), kills: (n - i) * 10 })) });
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => {
    const req = route.request();
    const hdrs = Object.assign({ "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" }, CORS);
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: hdrs });
    const p = new URL(req.url()).pathname;
    const reply = (status, body) => route.fulfill({ status, contentType: "application/json", headers: hdrs,
      body: body === undefined ? "" : JSON.stringify(body) });
    if (p === "/api/account") return reply(200, { username: "tester", roles: ["ROLE_USER"], characters: 2, lastLogin: null, discordLinked: true });
    if (p === "/api/account/characters") return reply(200, [
      { id: 10, name: "Aldra", hr: 999, gr: 120, weaponType: "Long Sword", female: true, lastLogin: null },
      { id: 11, name: "Bexo", hr: 7, gr: 0, weaponType: "Great Sword", female: false, lastLogin: null }]);
    if (p === "/api/account/guilds") return reply(200, []);
    if (p === "/api/account/discord") return reply(200, { linked: true });
    if (p === "/api/account/characters/10/hunts") return reply(200, hunts(60));
    if (p === "/api/account/characters/11/hunts") return reply(200, hunts(30));
    return reply(404, { status: 404, error: "Not Found", path: p });
  });
  await page.goto("http://127.0.0.1:" + server.address().port + "/account.html#hunts");
  const names = () => page.$$eval("#hunts-monsters tr td:first-child", (ts) => ts.map((t) => t.textContent.trim()));
  const note = () => page.$eval("#hunts-pager .pager-note", (n) => n.textContent).catch(() => "");
  await page.waitForFunction(() => ((document.querySelector("#hunts-pager .pager-note") || {}).textContent || "") === "Showing 1\u201325 of 60 monsters",
    null, { timeout: 8000 }).catch(() => {});
  let got = await names();
  check("account: 25 of 60 monsters on page 1", got.length === 25 && got[0] === "Monster01" && (await note()) === "Showing 1\u201325 of 60 monsters",
    got.length + " " + (await note()));
  check("account: nav label", (await page.getAttribute("#hunts-pager", "aria-label")) === "Monster hunt pages");
  await page.click('#hunts-pager [aria-label="Page 3"]');
  got = await names();
  check("account: the last page", got.length === 10 && got[9] === "Monster60", got.join(","));
  await page.click("table:has(#hunts-monsters) thead th:nth-child(2)"); // Hunts, fewest first
  got = await names();
  check("account: a sort by hunts sorts every row, from page 1", got[0] === "Monster60" && got[24] === "Monster36", got[0] + ".." + got[24]);
  // another character: Switch shows the cards, then its card (the Hunts part stays open)
  await page.click("#char-switch");
  await page.click('#characters-body [data-details-id="11"]');
  await page.waitForFunction(() => ((document.querySelector("#hunts-pager .pager-note") || {}).textContent || "").indexOf("of 30") !== -1,
    null, { timeout: 5000 }).catch(() => {});
  check("account: another character on page 1", (await note()) === "Showing 1\u201325 of 30 monsters", await note());
  check("account: no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

(async () => {
  if (chromium) {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const browser = await chromium.launch();
    try {
      await worlds(browser);
      await events(browser);
      await account(browser);
    } catch (e) {
      failures.push("browser run: " + e.message);
    } finally {
      await browser.close();
      server.close();
    }
  }
  if (failures.length) {
    console.log("pager: " + failures.length + " problem(s)");
    failures.forEach((f) => console.log("  - " + f));
    process.exit(1);
  }
  console.log("pager OK (screenshots in " + SHOTS + ")");
})();
