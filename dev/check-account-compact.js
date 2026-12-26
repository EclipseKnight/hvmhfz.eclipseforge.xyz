#!/usr/bin/env node
/* Checks the compact account page (6 Dec 2026): folding sections with a summary line, the Gifts list, inner tabs and
   the deep links into them, on a fake API with an owner-shaped account (an admin with many gifts in both menus).

   In Node, js/account-gifts.js: the menu of a gift (list types 7, 8, 9 = Item gifts), the counts per menu, the next
   deadline (a waiting gift's, in the future), the words of the summary, the search (every word, items and
   characters too), the sort, "who took it".

   In headless Chromium:
   - Home: Gifts closed at first, one bar with "N waiting" and the summary line (counts per menu, next deadline);
     Recent activity closed with its newest event; Hunting Road rewards open by itself while a reward waits;
     the summary line says "Loading" until the answer is in (js/loading.js puts its spinner there);
   - open, Gifts shows the waiting gifts 10 to a page ("Showing 1-10 of 28 gifts"), the ended ones under a closed
     "Show ended (N)" fold with pages of their own; a row opens to its items; the search filters every page of both
     lists and goes back to page 1; the sort by name sorts across pages;
   - the visitor's open/closed choice is remembered (localStorage "hv.fold.gifts"), and a link (#gifts) to a section
     the visitor closed opens it and brings it into view without changing that choice;
   - inner tabs: Game setup (Game options, Roads you play, Client patch), Diagnostics (Send a report, Live reports),
     Account (Account, Backups, Transfer): one shown at a time; the last one is remembered; #patch-channel,
     #game-options-keys (and its group), #qol, #roads, #diag, #live-reports, #backups, #transfer open the right tab and
     inner tab; the launcher's account.html#client-patch too;
   - 375 px: the six tabs in two rows of three, two stat cards a row, every fold head, inner tab and gift row at least
     44 px tall, the summary lines and gift rows at 14 px or more, no sideways scroll; Home much shorter than the
     gifts laid out in full (under 3,000 px with 74 gifts);
   - no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules [SHOTS=<folder>] node dev/check-account-compact.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const qol = require("./account-qol-fake.js").create();
const Gifts = require(path.join(root, "js", "account-gifts.js"));

const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail !== undefined ? ": " + detail : "")); };
const J = JSON.stringify;

/* ---------- Node: the pure parts ---------- */
const NOW = Date.parse("2026-12-06T16:00:00Z");
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();
const LIST = { 0: "Bought", 1: "Event", 2: "Compensation", 4: "Promo", 7: "Event item", 8: "Promo item", 9: "Subscription item" };
const LTYPES = [1, 1, 2, 0, 4, 7, 8, 9, 1, 7];
const ITEMS = [[7, "Potion", "Drink6"], [8, "Mega Potion", "Drink2"], [13, "Dash Juice", "Drink1"], [13057, "Armor Sphere", null]];
const gift = (n, ended) => {
  const lt = LTYPES[n % LTYPES.length];
  return { id: 1000 + n, listType: lt, listName: LIST[lt], eventName: "Gift " + String(n).padStart(3, "0") + (n === 7 ? " Festival prize" : ""),
    description: n % 3 ? "" : "Thanks~C05 for playing.", ended,
    deadline: iso(ended ? NOW - (n + 1) * DAY : NOW + (n + 1) * 3600000), targeted: n % 4 === 3, targetedTo: n % 4 === 3 ? "Dovan" : null,
    timesAcceptable: 2, items: Array.from({ length: 1 + (n % 5) }, (_, k) => ({ itemType: 7, itemTypeLabel: "Item", itemId: ITEMS[(n + k) % 4][0],
      name: ITEMS[(n + k) % 4][1], icon: ITEMS[(n + k) % 4][2], quantity: 1 + k })),
    acceptedBy: n % 2 ? [{ characterId: 10, characterName: "Aldra", timesAccepted: 1, remaining: 1 }] : [] };
};
const GIFTS = Array.from({ length: 28 }, (_, n) => gift(n, false)).concat(Array.from({ length: 46 }, (_, n) => gift(100 + n, true)));

check("menu: type 7 is Item gifts", Gifts.menuOf({ listType: 7 }) === "items");
check("menu: type 2 is Gifts", Gifts.menuOf({ listType: 2 }) === "gifts");
check("menu: an older answer without listType, by name", Gifts.menuOf({ listName: "Promo item" }) === "items" && Gifts.menuOf({ listName: "Event" }) === "gifts");
const sum = Gifts.summary(GIFTS, NOW);
const want = { gifts: { waiting: 0, ended: 0 }, items: { waiting: 0, ended: 0 } };
GIFTS.forEach((g) => { want[[7, 8, 9].includes(g.listType) ? "items" : "gifts"][g.ended ? "ended" : "waiting"]++; });
check("summary: counts per menu", J(sum.gifts) === J(want.gifts) && J(sum.items) === J(want.items), J(sum));
check("summary: next deadline is the soonest waiting one", sum.next && sum.next.id === 1000, sum.next && sum.next.id);
check("summary: a passed deadline of a gift not yet marked ended is not next",
  Gifts.summary([Object.assign(gift(0, false), { deadline: iso(NOW - 1000) }), gift(5, false)], NOW).next.id === 1005);
check("summary: no deadline, no next", Gifts.summary([Object.assign(gift(0, false), { deadline: null })], NOW).next === null);
check("summary words", Gifts.countsText({ gifts: { waiting: 3, ended: 2 }, items: { waiting: 0, ended: 0 } }) === "Gifts: 3 waiting, 2 ended · Item gifts: none");
check("search: every word, in items and characters too", Gifts.matches(gift(1, false), "aldra mega") && !Gifts.matches(gift(1, false), "aldra zenny"));
check("search: the list and the menu", Gifts.matches(gift(5, false), "item gifts") && Gifts.matches(gift(2, false), "compensation"));
check("search: empty matches all", Gifts.matches(gift(0, false), "  "));
const byName = Gifts.sorted([gift(3, false), gift(1, false), gift(2, false)], "name").map((g) => g.id);
check("sort by name", J(byName) === J([1001, 1002, 1003]), J(byName));
const ended = Gifts.sorted([gift(101, true), gift(100, true), gift(103, true)], "deadline", true).map((g) => g.id);
check("sort: ended gifts, latest deadline first", J(ended) === J([1100, 1101, 1103]), J(ended));
check("taken: one character", Gifts.takenText(gift(1, false)) === "Aldra took 1/2", Gifts.takenText(gift(1, false)));
check("taken: for a character", Gifts.takenText(Object.assign(gift(3, false), { acceptedBy: [] })) === "for Dovan");
check("taken: two characters", Gifts.takenText(Object.assign(gift(1, false), { acceptedBy: [{ characterName: "Aldra", timesAccepted: 1 },
  { characterName: "Cyra", timesAccepted: 2 }] })) === "taken by Aldra, Cyra");
check("taken: nobody", Gifts.takenText(gift(0, false)) === "not taken");

/* ---------- browser ---------- */
let chromium;
try { ({ chromium } = require("playwright")); } catch (e) { chromium = null; }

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
const jwt = (exp) => "e30." + Buffer.from(JSON.stringify({ exp })).toString("base64url") + ".x";
const TOKEN = jwt(4102444800);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
const CHARACTERS = [
  { id: 10, name: "Aldra", hr: 999, gr: 120, weaponType: "Long Sword", female: true, lastLogin: iso(NOW - 7200000), guildName: "Test Guild", guildRank: "Leader" },
  { id: 11, name: "Bexo", hr: 7, gr: 0, weaponType: "Great Sword", female: false, lastLogin: iso(NOW - 3 * DAY) }];
const REWARDS = Array.from({ length: 12 }, (_, i) => ({ cycleId: 40 - i, number: 40 - i, board: "design", place: 1, tier: "Gold", entryName: "Road " + i,
  claimable: i === 0, claimed: i > 0 ? { characterName: "Aldra", claimedAt: iso(NOW - i * 7 * DAY) } : null, reason: null }));

async function open(browser, width, hash, o) {
  o = o || {};
  const ctx = o.ctx || await browser.newContext({ viewport: { width, height: width < 600 ? 812 : 800 }, locale: "en-US", timezoneId: "UTC" });
  if (!o.ctx) await ctx.addInitScript(([t, now]) => {
    localStorage.setItem("hvmhfz.token", t);
    localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
    const Real = Date; const off = now - Real.now();
    window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + off])); } static now() { return Real.now() + off; } };
  }, [TOKEN, NOW]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|api\.hvmhfz)/, (r) => r.abort());
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const p = new URL(req.url()).pathname;
    const reply = (status, body) => route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
    if (p === "/api/account") return reply(200, { username: "Owner", roles: ["ROLE_USER", "ROLE_ADMIN"], characters: 2, lastLogin: iso(NOW - 7200000), discordLinked: true });
    if (p === "/api/account/characters") return reply(200, CHARACTERS);
    if (p === "/api/account/guilds") return reply(200, []);
    if (p === "/api/account/discord") return reply(200, { linked: true });
    if (p === "/api/account/distributions") {
      if (o.slowGifts) await new Promise((r) => setTimeout(r, o.slowGifts));
      return reply(200, { gifts: GIFTS });
    }
    if (p === "/api/road/rewards") return reply(200, REWARDS);
    if (/\/hunts$/.test(p)) return reply(200, { totalKills: 0, monsters: [], recent: [] });
    if (p === "/api/account/qol") return reply(200, qol.answer());
    if (p === "/api/account/patch-channel") return reply(200, { channel: "stable", slot: null, eligible: true, slotsAvailable: true, slots: [], characters: [], currentPatch: 41 });
    if (p === "/api/account/characters/imports") return reply(200, []);
    if (p === "/api/account/telemetry") return reply(200, { items: [], total: 0 });
    return reply(200, []);
  });
  await page.goto(server.base + "/account.html" + (hash || ""));
  if (!o.noWait) await page.waitForSelector("#gifts-waiting", { state: "attached", timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(o.wait || 300);
  return { ctx, page, errors };
}

const tab = (page) => page.$eval('.subtabs-bar [role="tab"][aria-selected="true"]', (t) => t.getAttribute("href")).catch(() => null);
const innerOn = (page, id) => page.evaluate((id) => {
  const t = document.querySelector('[data-inner-tabs] [aria-controls="' + id + '"]');
  const p = document.getElementById(id);
  return !!(t && p && t.getAttribute("aria-selected") === "true" && !p.hidden && p.getClientRects().length);
}, id);
const inView = (page, sel) => page.$eval(sel, (n) => { const r = n.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight && r.height > 0; }).catch(() => false);
const note = (page, sel) => page.$eval(sel + " .pager-note", (n) => n.textContent).catch(() => "");

async function run(browser) {
  /* Home at 375: closed folds, the summary line, sizes */
  let s = await open(browser, 375, "#home", { slowGifts: 1200, noWait: true });
  check("375: gifts line says Loading before the answer", /^Loading/.test(await s.page.textContent("#gifts-line")), await s.page.textContent("#gifts-line"));
  await s.page.waitForSelector("#gifts-waiting", { state: "attached", timeout: 8000 });
  await s.page.waitForTimeout(300);
  check("375: Gifts closed at first", !(await s.page.$eval("#gifts-panel", (d) => d.open)));
  const line = await s.page.textContent("#gifts-line");
  check("375: summary line: counts per menu", line.includes("Gifts: " + want.gifts.waiting + " waiting, " + want.gifts.ended + " ended") &&
    line.includes("Item gifts: " + want.items.waiting + " waiting, " + want.items.ended + " ended"), line);
  check("375: summary line: next deadline", /next deadline 6 Dec, 17:00 UTC/.test(line), line);
  check("375: Gifts note", (await s.page.textContent("#gifts-note")) === "28 waiting", await s.page.textContent("#gifts-note"));
  check("375: no gift row visible while closed", !(await s.page.isVisible("#gifts-waiting .gift-more")));
  check("375: Recent activity closed, newest event in its line", !(await s.page.$eval("#activity-panel", (d) => d.open)) &&
    /^Latest: Aldra last logged in/.test(await s.page.textContent("#activity-line")), await s.page.textContent("#activity-line"));
  check("375: Road rewards open by itself while a reward waits", await s.page.$eval("#road-rewards-panel", (d) => d.open));
  check("375: claimed rewards under a closed fold", (await s.page.textContent("#road-rewards-claimed > summary")) === "Show claimed (11)" &&
    !(await s.page.$eval("#road-rewards-claimed", (d) => d.open)));
  const m = await s.page.evaluate(() => {
    const px = (sel) => Array.from(document.querySelectorAll(sel)).filter((n) => n.getClientRects().length).map((n) => Math.round(n.getBoundingClientRect().height));
    const cards = Array.from(document.querySelectorAll("#panel-home .stat-grid .stat-card")).map((c) => Math.round(c.getBoundingClientRect().top));
    const tabs = Array.from(document.querySelectorAll(".subtabs-bar .tab")).map((t) => Math.round(t.getBoundingClientRect().top));
    return { height: document.documentElement.scrollHeight, sideways: document.documentElement.scrollWidth > innerWidth,
      heads: px("details.sec-fold > summary"), tabs: px(".subtabs-bar .tab"), cardRows: new Set(cards).size, tabRows: new Set(tabs).size,
      lineFont: parseFloat(getComputedStyle(document.getElementById("gifts-line")).fontSize) };
  });
  check("375: Home under 3,000 px with 74 gifts", m.height < 3000, m.height);
  check("375: no sideways scroll", !m.sideways);
  check("375: fold heads at least 44 px", m.heads.length >= 3 && m.heads.every((h) => h >= 44), J(m.heads));
  check("375: the six tabs in two rows, each at least 44 px", m.tabRows === 2 && m.tabs.length === 6 && m.tabs.every((h) => h >= 44), J(m));
  check("375: stat cards two a row", m.cardRows === 2, m.cardRows);
  check("375: summary line at 14 px or more", m.lineFont >= 14, m.lineFont);

  /* open Gifts: pages, ended fold, a row, search, sort */
  await s.page.click("#gifts-panel > summary");
  check("open: 10 waiting gifts a page", (await s.page.$$eval("#gifts-waiting .gift-more", (n) => n.length)) === 10 &&
    (await note(s.page, "#gifts-waiting")) === "Showing 1–10 of 28 gifts", await note(s.page, "#gifts-waiting"));
  const rows = await s.page.$$eval("#gifts-waiting .gift-more > summary", (n) => n.map((x) => ({ h: x.getBoundingClientRect().height,
    f: parseFloat(getComputedStyle(x.querySelector(".gift-name")).fontSize) })));
  check("375: gift rows at least 44 px, two lines at most, 14 px text", rows.every((r) => r.h >= 44 && r.h <= 90 && r.f >= 14), J(rows.slice(0, 3)));
  check("ended gifts under a closed fold", (await s.page.textContent("#gifts-ended > summary")) === "Show ended (46)" &&
    !(await s.page.$eval("#gifts-ended", (d) => d.open)) && !(await s.page.isVisible("#gifts-ended .gift-more")));
  await s.page.click("#gifts-ended > summary");
  check("ended: pages of their own", (await note(s.page, "#gifts-ended")) === "Showing 1–10 of 46 ended gifts", await note(s.page, "#gifts-ended"));
  await s.page.click("#gifts-waiting .gift-more > summary");
  check("a row opens to its items", await s.page.isVisible("#gifts-waiting .gift-more[open] .gift-row"));
  await s.page.click('#gifts-waiting [aria-label="Page 2"]');
  check("page 2", (await note(s.page, "#gifts-waiting")) === "Showing 11–20 of 28 gifts");
  await s.page.fill("#gifts-search", "festival");
  check("search filters every page and goes back to page 1", (await s.page.$$eval("#gifts-waiting .gift-more", (n) => n.length)) === 1 &&
    (await s.page.textContent("#gifts-waiting .gift-name")).includes("Festival prize"), await s.page.textContent("#gifts-results"));
  check("search: the ended fold counts its matches", (await s.page.textContent("#gifts-ended > summary")) === "Show ended (0 of 46)");
  await s.page.fill("#gifts-search", "");
  await s.page.selectOption("#gifts-sort", "name");
  check("sort by name across pages", (await s.page.$eval("#gifts-waiting .gift-name", (n) => n.textContent)) === "Gift 000");
  check("375: open gifts: no sideways scroll", !(await s.page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  if (process.env.SHOTS) await s.page.screenshot({ path: path.join(process.env.SHOTS, "check-gifts-open-375.png"), fullPage: true });
  check("375: no page errors", !s.errors.length, s.errors.join("; "));

  /* remembered: open stays open on the next visit; closed stays closed; a link opens a closed one */
  check("the visitor's choice is remembered", (await s.page.evaluate(() => localStorage.getItem("hv.fold.gifts"))) === "open");
  const ctx = s.ctx;
  await s.page.close();
  s = await open(browser, 375, "#home", { ctx });
  check("next visit: Gifts open again", await s.page.$eval("#gifts-panel", (d) => d.open));
  await s.page.click("#gifts-panel > summary");
  await s.page.waitForTimeout(100);
  check("closing is remembered", (await s.page.evaluate(() => localStorage.getItem("hv.fold.gifts"))) === "closed", await s.page.evaluate(() => localStorage.getItem("hv.fold.gifts") + " open=" + document.getElementById("gifts-panel").open));
  await s.page.close();
  s = await open(browser, 375, "#gifts", { ctx, wait: 900 });
  check("#gifts opens Home and the closed Gifts section, in view", (await tab(s.page)) === "#home" && await s.page.$eval("#gifts-panel", (d) => d.open) &&
    await inView(s.page, "#gifts-panel"));
  check("#gifts leaves the remembered choice as it was", (await s.page.evaluate(() => localStorage.getItem("hv.fold.gifts"))) === "closed");
  await s.page.close();
  s = await open(browser, 375, "#gifts-ended", { ctx, wait: 900 });
  check("#gifts-ended opens Gifts and Show ended", await s.page.$eval("#gifts-panel", (d) => d.open) && await s.page.$eval("#gifts-ended", (d) => d.open));
  await ctx.close();

  /* inner tabs and deep links (1280) */
  const links = [["#game-setup", "#game-setup", "qol-panel"], ["#roads", "#game-setup", "road-pref-panel"], ["#qol", "#game-setup", "qol-panel"],
    ["#game-options", "#game-setup", "qol-panel"], ["#options", "#game-setup", "qol-panel"], ["#settings", "#game-setup", "qol-panel"],
    ["#game-options-keys", "#game-setup", "qol-panel"], ["#patch", "#game-setup", "client-patch"], ["#patch-channel", "#game-setup", "client-patch"],
    ["#client-patch", "#game-setup", "client-patch"], ["#diagnostics", "#diagnostics", "diag-panel"], ["#diag", "#diagnostics", "diag-panel"],
    ["#diag-drop", "#diagnostics", "diag-panel"], ["#live-reports", "#diagnostics", "live-reports"], ["#account", "#account", "account-main"],
    ["#backups", "#account", "backups"], ["#transfer", "#account", "transfer"]];
  const link = async ([h, top, part]) => {
    const r = await open(browser, 1280, h, { wait: 700 });
    check(h + " opens " + top + " on " + part, (await tab(r.page)) === top && await innerOn(r.page, part), (await tab(r.page)) + " " + (await innerOn(r.page, part)));
    if (h === "#game-options-keys") check(h + " opens the Keys group", await innerOn(r.page, "game-options-keys"));
    if (r.errors.length) check(h + ": no page errors", false, r.errors.join("; "));
    await r.ctx.close();
  };
  const lane = async () => { for (let l = links.shift(); l; l = links.shift()) await link(l); };
  await Promise.all([lane(), lane(), lane()]);
  s = await open(browser, 1280, "#game-setup");
  const only = await s.page.evaluate(() => ["road-pref-panel", "qol-panel", "client-patch"].filter((id) => !document.getElementById(id).hidden));
  check("Game setup: one inner tab shown at a time", J(only) === J(["qol-panel"]), J(only));
  check("Game setup: no jump links any more", (await s.page.$$eval("#panel-game-setup .setup-contents", (n) => n.length)) === 0);
  await s.page.click('[data-inner-tabs] [aria-controls="client-patch"]');
  check("an inner tab click puts its section in the address", (await s.page.evaluate(() => location.hash)) === "#client-patch");
  await s.page.keyboard.press("ArrowLeft");
  check("inner tabs: arrow keys", await innerOn(s.page, "road-pref-panel"));
  await s.page.goto(server.base + "/account.html#game-setup");
  await s.page.waitForTimeout(400);
  check("the last inner tab is remembered", await innerOn(s.page, "road-pref-panel"));
  check("1280: no page errors", !s.errors.length, s.errors.join("; "));
  await s.ctx.close();
}

(async () => {
  if (!chromium) {
    console.log(failures.length ? "FAIL\n- " + failures.join("\n- ") : "account compact (node part) OK; playwright missing, browser part skipped");
    process.exit(failures.length ? 1 : 0);
  }
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  server.base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  try {
    await run(browser);
  } catch (e) {
    failures.push("crashed: " + (e && e.stack || e));
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) {
    console.log("FAIL");
    failures.forEach((f) => console.log("- " + f));
    process.exit(1);
  }
  console.log("account compact OK");
})();
