#!/usr/bin/env node
/* Checks the login gifts guide (login-gifts.html, js/gift-times.js) and the guild missions guide (guild-missions.html):

   - their tables are what dev/make-gift-data.py writes (--check); every item of a card or season has the gift as a source
     in data/items/<id>.json, with its amount, and no other item has;
   - the numbers the text says itself: the most a bonus gives, the quests a small guild needs, the numbers on the map;
   - the dates of js/gift-times.js at fixed clocks: the day at 15:00 UTC, the week on Monday 00:00 UTC, seasons over New Year;
   - in headless Chromium at 1280 and 390 px, clock at 29 Dec 2026 12:00 UTC in Berlin: the times are the visitor's own
     and follow the footer's UTC choice, Winter and Christmas are "On now" and New Year is "Next", every picture loads,
     no page errors, no sideways scroll, nothing cut off in the tables; without scripts the UTC times stand;
   - the source pages of the three gifts link the guide and show the Guide's place.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-gifts.js      (GIFT_SHOTS=folder: also takes pictures)

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const G = require("../js/gift-times.js");

const root = path.join(__dirname, "..");
const shots = process.env.GIFT_SHOTS;
const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail === undefined ? "" : ": " + detail)); };
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const json = (f) => JSON.parse(read(f));
const T = (s) => Date.parse(s);

/* ---- the data ---- */

try {
  execFileSync("python3", ["-B", path.join(root, "dev/make-gift-data.py"), "--check"], { stdio: "pipe" });
} catch (e) {
  check("the tables are up to date", false, String(e.stdout || e.message).trim());
}
const facts = json("dev/gifts-missions.json");
const GIFTS = ["welcome-card", "weekly-card", "seasonal-gifts"];
const want = new Set();
const add = (src, items) => items.forEach(([item, qty]) => { if (item) want.add([src, item, qty].join()); });
for (const [band, cards] of Object.entries(facts.cards)) {
  check(`${band}: every card has the same number of gifts`, cards.every((c) => c.length === (band === "welcome" ? 7 : 4)));
  check(`${band}: number of cards`, cards.length === (band === "welcome" ? 1 : 4));
  cards.flat().forEach((gift) => add(band === "welcome" ? "welcome-card" : "weekly-card", gift));
}
facts.seasons.forEach((s) => add("seasonal-gifts", s.items));
const have = new Set();
for (const src of GIFTS) json(`data/sources/${src}.json`).rows.forEach((r) => have.add([src, r.item, r.qty].join()));
check("the gifts are the sources' rows", [...want].sort().join(" ") === [...have].sort().join(" "));
for (const key of want) {
  const [src, item, qty] = key.split(",");
  check(`item ${item} has ${src} as a source`, (json(`data/items/${item}.json`).where || []).some((w) => w[0] === src && w[1].qty === Number(qty)));
}

/* ---- the text ---- */

const missions = read("guild-missions.html"), gifts = read("login-gifts.html");
const hunts = (goal, each, party) => Math.ceil(goal / (each * party));
const goal = (id) => facts.missions.find((m) => m.id === id).amount;
check("text: 6 Doragyurosu, two members 3 hunts", goal(431203) === 6 && hunts(6, 1, 2) === 3 && missions.includes("Two members need 3 hunts"));
check("text: 60 Cephalos in 3 quests", hunts(goal(431209), 20, 1) === 3 && missions.includes("60 Cephalos in 3 quests"));
check("text: 15 hunts alone, 4 for a party", [431213, 431215].every((id) => goal(id) === 15) && hunts(15, 1, 4) === 4 && missions.includes("15 hunts alone, but 4 hunts"));
check("text: six goals are easier", facts.missions.filter((m) => m.lower).length === 6 && missions.includes("Six of them are easier"));
const places = json("data/places.json");
check("the three gifts are at the Guide", GIFTS.every((s) => JSON.stringify(places).includes(`"${s}"`)));
for (const [page, place, text] of [[gifts, "guide-lady", "number 2 on the map"], [missions, "guild-counter", "number 5 on the map"]]) {
  const pin = new RegExp(`class="pl-pin" href="[^"]*#${place}"[^>]*>(\\d+)<`).exec(page);
  check(`${place}: ${text}`, pin && text.includes(` ${pin[1]} `) && page.includes(text), pin && pin[1]);
}

/* ---- the dates ---- */

const at = (ms) => new Date(ms).toISOString().slice(0, 16);
const is = (label, got, expected) => check(label, got === expected, got + " instead of " + expected);
is("day: before 15:00", at(G.nextDay(T("2026-12-29T14:59:59Z"))), "2026-12-29T15:00");
is("day: at 15:00", at(G.nextDay(T("2026-12-29T15:00:00Z"))), "2026-12-30T15:00");
is("day: end of the year", at(G.nextDay(T("2026-12-31T23:00:00Z"))), "2027-01-01T15:00");
is("week: Sunday night", at(G.nextWeek(T("2027-01-03T23:59:59Z"))), "2027-01-04T00:00");
is("week: Monday 00:00", at(G.nextWeek(T("2027-01-04T00:00:00Z"))), "2027-01-11T00:00");
const seasonAt = (key, now) => {
  const s = facts.seasons.find((x) => x.key === key), w = G.season(s.start, s.end, T(now));
  return `${at(w.from)} ${at(w.to)} ${w.on}`;
};
is("Winter in December", seasonAt("winter", "2026-12-29T12:00:00Z"), "2026-12-01T03:00 2027-03-01T03:00 true");
is("Winter in February", seasonAt("winter", "2027-02-01T12:00:00Z"), "2026-12-01T03:00 2027-03-01T03:00 true");
is("Winter at its end", seasonAt("winter", "2027-03-01T03:00:00Z"), "2027-12-01T03:00 2028-03-01T03:00 false");
is("New Year before", seasonAt("newyear", "2026-12-31T02:59:59Z"), "2026-12-31T03:00 2027-01-16T03:00 false");
is("New Year in January", seasonAt("newyear", "2027-01-05T00:00:00Z"), "2026-12-31T03:00 2027-01-16T03:00 true");
is("Valentine at its start", seasonAt("valentine", "2027-02-04T03:00:00Z"), "2027-02-04T03:00 2027-02-18T03:00 true");

/* ---- the pages ---- */

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  fs.readFile(file, (err, body) => {
    res.writeHead(err ? 404 : 200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(err ? "" : body);
  });
});

async function visit(browser, url, width, more) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: "Europe/Berlin", locale: "en-GB", ...more });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-12-29T12:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() })));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.goto(url);
  return { page, errors };
}

async function guide(browser, base, name, width) {
  const { page, errors } = await visit(browser, `${base}/${name}.html`, width);
  const label = `${name} ${width}`;
  const broken = await page.evaluate(async () => {
    const all = [...document.querySelectorAll("main img")];
    all.forEach((i) => { i.loading = "eager"; });
    await Promise.all(all.map((i) => i.decode().catch(() => 0)));
    return all.filter((i) => !i.naturalWidth).map((i) => i.getAttribute("src"));
  });
  check(`${label}: pictures`, !broken.length, broken.join());
  const wide = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth,
    ...[...document.querySelectorAll(".gift-table, .gift-nums, .gift-table td, .gift-nums td")].map((n) => n.scrollWidth - n.clientWidth)]);
  check(`${label}: nothing wider than the screen`, wide.length > 20 && Math.max(...wide) <= 1, Math.max(...wide));
  if (name === "login-gifts") {
    const text = (sel) => page.$eval(sel, (n) => n.textContent.trim());
    is(`${label}: day`, await text("[data-gift-day]"), "16:00 your time (15:00 UTC)");
    is(`${label}: week`, await text("[data-gift-week]"), "Mon 01:00 your time (Mon 00:00 UTC)");
    const marks = () => page.$$eval("#season-table tbody tr", (rows) => rows.map((r) => {
      const badge = r.querySelector(".gift-now");
      return badge ? r.cells[0].textContent.trim() + "=" + badge.textContent : "";
    }).filter(Boolean).join());
    is(`${label}: seasons`, await marks(), "New Year=Next,Winter=On now,Christmas=On now");
    const newYear = '[data-season-start="12-31 03:00"] .gift-when';
    is(`${label}: New Year`, await text(newYear), "31 Dec, 04:00 to 16 Jan 2027, 04:00 CET");
    await page.selectOption("#hv-times", "utc");
    is(`${label}: New Year in UTC`, await text(newYear), "31 Dec, 03:00 to 16 Jan 2027, 03:00 UTC");
    is(`${label}: day in UTC`, await text("[data-gift-day]"), "15:00 UTC");
    is(`${label}: seasons in UTC`, await marks(), "New Year=Next,Winter=On now,Christmas=On now");
    await page.selectOption("#hv-times", "local");
  }
  if (shots) await page.screenshot({ path: path.join(shots, `${name}-${width}.png`), fullPage: true });
  check(`${label}: no page errors`, !errors.length, errors.join("; "));
  await page.context().close();
}

(async () => {
  const { chromium } = require("playwright");
  if (shots) fs.mkdirSync(shots, { recursive: true });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const width of [1280, 390]) for (const name of ["login-gifts", "guild-missions"]) await guide(browser, base, name, width);
    const plain = await visit(browser, base + "/login-gifts.html", 390, { javaScriptEnabled: false });
    check("without scripts: UTC", (await plain.page.textContent("main")).includes("31 Dec 03:00 UTC to 16 Jan 03:00 UTC"));
    await plain.page.context().close();
    for (const src of GIFTS) {
      const { page, errors } = await visit(browser, `${base}/source.html?id=${src}`, 390);
      await page.waitForSelector(".src-place", { timeout: 8000 });
      check(`${src}: links the guide`, await page.$('#source-view a[href^="/login-gifts.html#"]') !== null);
      check(`${src}: at the Guide`, (await page.textContent(".src-place h2")) === "Guide");
      check(`${src}: no page errors`, !errors.length, errors.join("; "));
      await page.context().close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(failures.length ? failures.join("\n") + `\n${failures.length} problem(s)` : "gifts and missions OK");
  process.exit(failures.length ? 1 : 0);
})();
