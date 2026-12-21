#!/usr/bin/env node
/* Checks the Holiday events page (holidays.html, js/holidays.js, data/holidays.json) and the holiday badge on the
   quest page (js/quest.js):

   - data/holidays.json is what dev/make-holidays.py writes (its --check); every season has quests, every quest is in
     data/quests.json with a form from its file; the keys are unique; each season has exactly hvmhfz_re
     data/holiday_quests.tsv's quests, in its order (53101 and 53103 are Halloween's); every quest has its live row;
   - the dates js/holidays.js works out from the rows, at fixed clocks: Christmas live until 1 Jan 03:00 UTC and its
     town until 27 Dec 03:00, Winter live until 1 Mar 03:00, New Year scheduled from 31 Dec 03:00, then live;
     Valentine scheduled 4-18 Feb, live on 5 Feb with its town; the order (on now first, then the next); the API's
     rows replace the file's only when complete;
   - in headless Chromium, with the clock at 21 Dec 2026 20:40 UTC and the API missing: every season has its section
     and its quest table (one row per quest, each linking its quest page), the "Now and next" box names Christmas
     and Winter, then New Year next, no page errors, no sideways scroll at 390 px; the Events page links the page;
   - the quest page: 53194 has the "Christmas quest · live now" badge and its box, 53284 "Valentine quest ·
     scheduled", 53101 "Halloween quest · scheduled", quest 1 none.

   Screenshots (desktop 1280 and phone 390) go to /root/work/holiday-site-shots/ (or HOLIDAY_SHOTS).

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-holidays.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const H = require("../js/holidays.js");

const root = path.join(__dirname, "..");
const shots = process.env.HOLIDAY_SHOTS || "/root/work/holiday-site-shots";
const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };
const T = (s) => Date.parse(s);

/* ---- the data ---- */

const data = JSON.parse(fs.readFileSync(path.join(root, "data/holidays.json"), "utf8"));
const quests = new Map(JSON.parse(fs.readFileSync(path.join(root, "data/quests.json"), "utf8")).quests.map((q) => [q.id, q]));
try {
  execFileSync("python3", [path.join(root, "dev/make-holidays.py"), "--check"], { stdio: "pipe" });
} catch (e) {
  check("data/holidays.json is up to date (make-holidays.py --check)", false, String(e.stdout || e.message).trim());
}
const keys = data.seasons.map((s) => s.key);
check("14 seasons", data.seasons.length === 14, keys.join());
check("unique keys", new Set(keys).size === keys.length);
const FORMS = ["Normal", "Zenith", "Hardcore", "Supremacy", "Musou", "G form"];
for (const s of data.seasons) {
  check(`${s.key}: has quests`, s.quests.length > 0);
  for (const q of s.quests) {
    const site = quests.get(q.id);
    check(`${s.key} ${q.id}: in data/quests.json`, !!site);
    if (site) check(`${s.key} ${q.id}: name`, site.name === q.name, q.name);
    check(`${s.key} ${q.id}: form`, FORMS.includes(q.form), q.form);
    if (site && site.form) check(`${s.key} ${q.id}: form from the file`, q.form === site.form, q.form + " vs " + site.form);
  }
}
const season = (k) => data.seasons.find((s) => s.key === k);
// hvmhfz_re data/holiday_quests.tsv is the one source of each season's quests (parts 405 and 433)
const reRows = fs.readFileSync("/root/mhfz/hvmhfz_re/data/holiday_quests.tsv", "utf8").split("\n")
  .filter((l) => l.trim() && !l.startsWith("#") && !l.startsWith("season\t")).map((l) => l.split("\t"));
for (const s of data.seasons) {
  const want = reRows.filter((r) => r[0] === s.key).map((r) => Number(r[1]));
  check(`${s.key}: hvmhfz_re's quests`, JSON.stringify(s.quests.map((q) => q.id)) === JSON.stringify(want),
    s.quests.length + " vs " + want.length);
  check(`${s.key}: every quest has its live row`, s.quests.every((q) => q.listed && q.listed.length));
}
check("222 holiday quests", data.seasons.reduce((n, s) => n + s.quests.length, 0) === 222);
check("Christmas 17, New Year 9, Valentine 29", season("christmas").quests.length === 17 &&
  season("newyear").quests.length === 9 && season("valentine").quests.length === 29);
check("53101 and 53103 are Halloween's (part 433)", [53101, 53103].every((id) => H.find(data, id).season.key === "halloween"));
check("Moonlit Fanged Valentine (53216) is Moon viewing's", H.find(data, 53216).season.key === "moonviewing");
check("Sweet Message (62689) is Normal, Hardcore 50950 Hardcore, 55894 G form",
  H.find(data, 62689).quest.form === "Normal" && H.find(data, 50950).quest.form === "Hardcore" &&
  H.find(data, 55894).quest.form === "G form");
check("Holy Night Beast is Zenith", season("christmas").quests.find((q) => q.id === 55866).form === "Zenith");

/* ---- the dates, at fixed clocks ---- */

const NOW = T("2026-12-21T20:40:00Z");
let st = H.status(season("christmas"), NOW);
check("21 Dec: Christmas quests live", st.quests.state === "live" && st.quests.end === T("2027-01-01T03:00:00Z"),
  JSON.stringify(st.quests));
check("21 Dec: Christmas town on until 27 Dec 03:00", st.town && st.town.current && st.town.current.end === T("2026-12-27T03:00:00Z"));
check("21 Dec: Christmas present open until 1 Jan 03:00", st.campaigns.length === 1 && st.campaigns[0].state === "open" &&
  st.campaigns[0].end === T("2027-01-01T03:00:00Z"));
st = H.status(season("winter"), NOW);
check("21 Dec: Winter quests live until 1 Mar 03:00, no town", st.quests.state === "live" &&
  st.quests.end === T("2027-03-01T03:00:00Z") && st.town === null, JSON.stringify(st.quests));
st = H.status(season("newyear"), NOW);
check("21 Dec: New Year scheduled 31 Dec 03:00 - 16 Jan 03:00", st.quests.state === "scheduled" &&
  st.quests.start === T("2026-12-31T03:00:00Z") && st.quests.end === T("2027-01-16T03:00:00Z"), JSON.stringify(st.quests));
check("21 Dec: New Year town from 31 Dec 15:00", st.town && !st.town.current && st.town.all[0].start === T("2026-12-31T15:00:00Z"));
st = H.status(season("newyear"), T("2027-01-02T00:00:00Z"));
check("2 Jan: New Year live, town on", st.quests.state === "live" && st.town.current);
st = H.status(season("christmas"), T("2027-01-02T00:00:00Z"));
check("2 Jan: Christmas scheduled again from 9 Dec 2027", st.quests.state === "scheduled" && st.quests.start === T("2027-12-09T03:00:00Z"));
st = H.status(season("valentine"), T("2027-02-05T00:00:00Z"));
check("5 Feb: Valentine live until 18 Feb 03:00, town on until 18 Feb", st.quests.state === "live" &&
  st.quests.end === T("2027-02-18T03:00:00Z") && st.town.current && st.town.current.end === T("2027-02-18T03:00:00Z"));
st = H.status(season("valentine"), NOW);
check("21 Dec: Valentine scheduled 4-18 Feb", st.quests.state === "scheduled" && st.quests.start === T("2027-02-04T03:00:00Z") &&
  st.quests.end === T("2027-02-18T03:00:00Z"), JSON.stringify(st.quests));
st = H.status(season("tanabata"), NOW);
check("Tanabata: no town window, scheduled 1-22 Jul", st.town === null && st.quests.state === "scheduled" &&
  st.quests.start === T("2027-07-01T03:00:00Z") && st.quests.end === T("2027-07-22T03:00:00Z"));
st = H.status(season("halloween"), T("2027-10-25T00:00:00Z"));
check("25 Oct 2027: Halloween live until 4 Nov 03:00", st.quests.state === "live" && st.quests.end === T("2027-11-04T03:00:00Z"));
check("no holiday quest is listed all year", data.seasons.every((s) => H.status(s, NOW).always.length === 0));
const order = H.ordered(data, NOW).map((x) => x.season.key);
check("order on 21 Dec: Christmas, Winter, New Year, Valentine", order.slice(0, 4).join() === "christmas,winter,newyear,valentine", order.join());
check("rowWindow: always listed", H.rowWindow({ start: "2026-11-23T15:13:22Z", active: 0, inactive: 0 }, NOW) === null);
check("rowWindow: 0 inactive days stays listed (as Erupe)", H.rowWindow({ start: "2026-01-01T00:00:00Z", active: 5, inactive: 0 }, NOW).live === true);

// the API's rows: used only when complete and with the rotation days
const copy = () => JSON.parse(JSON.stringify(data));
let d2 = copy();
check("applyLive: the API today (no activeDays) is not used",
  !H.applyLive(d2, { questCount: 2, quests: [{ questId: 53194, startTime: "2026-12-09T03:00:00Z" }, { questId: 1, startTime: "x" }] }));
check("applyLive: an incomplete list is not used",
  !H.applyLive(d2, { questCount: 3, quests: [{ questId: 53284, startTime: "2027-02-04T03:00:00Z", activeDays: 14, inactiveDays: 351 }] }));
d2 = copy();
check("applyLive: a complete list is used",
  H.applyLive(d2, { questCount: 1, quests: [{ questId: 53284, startTime: "2027-02-04T03:00:00Z", activeDays: 14, inactiveDays: 351 }] }));
check("applyLive: Valentine scheduled, Christmas off", H.status(d2.seasons.find((s) => s.key === "valentine"), NOW).quests.state === "scheduled" &&
  H.status(d2.seasons.find((s) => s.key === "christmas"), NOW).quests.state === "planned");

/* ---- the pages ---- */

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (file.endsWith(path.sep)) file += "index.html";
  fs.readFile(file, (err, body) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  });
});

async function open(browser, url, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: "UTC" });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript(() => localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() })));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => route.fulfill({ status: 404, contentType: "application/json",
    headers: { "Access-Control-Allow-Origin": "*" }, body: "{}" }));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.goto(url);
  return { page, errors };
}

async function holidaysPage(browser, base, width) {
  const { page, errors } = await open(browser, base + "/holidays.html", width);
  await page.waitForSelector("#holidays-root .holiday-season", { timeout: 8000 });
  const sections = await page.$$eval("#holidays-root .holiday-season", (ns) => ns.map((n) => n.id));
  check(`${width}: one section per season`, sections.length === 14 && sections.slice(0, 3).join() === "christmas,winter,newyear", sections.join());
  for (const s of data.seasons) {
    const rows = await page.$$eval(`#${s.key} .holiday-quests tbody tr`, (ns) => ns.length);
    check(`${width}: ${s.key} table rows`, rows === s.quests.length, String(rows));
    const links = await page.$$eval(`#${s.key} .holiday-quests tbody tr td:first-child a`, (as) => as.map((a) => a.getAttribute("href")));
    check(`${width}: ${s.key} quest links`, links.every((h, i) => h === "/quest.html?id=" + s.quests[i].id));
  }
  const now = await page.$eval(".holiday-now", (n) => n.textContent);
  check(`${width}: Now and next`, /Christmas: quests until 1 Jan 2027, 03:00/.test(now) &&
    /Winter: quests until 1 Mar 2027, 03:00/.test(now) && /Next: New Year: quests from 31 Dec, 03:00/.test(now), now);
  const xmas = await page.$eval("#christmas", (n) => n.textContent);
  check(`${width}: Christmas text`, xmas.includes("Quests live now") && xmas.includes("Town decorated now") &&
    xmas.includes("Christmas Present 2026") && xmas.includes("Santa D Tkt x5") && xmas.includes("client patch v1.50"), xmas.slice(0, 400));
  const val = await page.$eval("#valentine", (n) => n.textContent);
  check(`${width}: Valentine scheduled`, val.includes("Quests scheduled") && !val.includes("no date yet") && val.includes("4 Feb") &&
    val.includes("18 Feb"), val.slice(0, 400));
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`${width}: no sideways scroll`, wide <= 1, String(wide));
  check(`${width}: errors`, errors.length === 0, errors.join("; "));
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, `holidays-${width}.png`), fullPage: true });
  await page.screenshot({ path: path.join(shots, `holidays-${width}-top.png`) });
  await page.context().close();
}

async function questPage(browser, base, id, width, expect) {
  const { page, errors } = await open(browser, base + "/quest.html?id=" + id, width);
  await page.waitForSelector("main .quest-facts", { timeout: 8000 });
  const badge = await page.$eval(".page-head .quest-holiday", (n) => n.textContent).catch(() => null);
  check(`quest ${id}: badge`, badge === expect, String(badge));
  if (expect) {
    const box = await page.$eval("#holiday", (n) => n.textContent).catch(() => "");
    check(`quest ${id}: holiday box links its season`, box.includes("Holiday events") &&
      (await page.$eval("#holiday a", (a) => a.getAttribute("href"))).startsWith("/holidays.html#"), box);
    if (width) {
      fs.mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: path.join(shots, `quest-${id}-${width}.png`) });
    }
  }
  check(`quest ${id}: errors`, errors.length === 0, errors.join("; "));
  await page.context().close();
}

async function main() {
  const { chromium } = require("playwright");
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  try {
    await holidaysPage(browser, base, 1280);
    await holidaysPage(browser, base, 390);
    await questPage(browser, base, 53194, 1280, "Christmas quest · live now");
    await questPage(browser, base, 53194, 390, "Christmas quest · live now");
    await questPage(browser, base, 53284, 0, "Valentine quest · scheduled");
    await questPage(browser, base, 53101, 0, "Halloween quest · scheduled");
    await questPage(browser, base, 62294, 0, "Winter quest · live now");
    await questPage(browser, base, 1, 0, null);
    const { page } = await open(browser, base + "/events.html", 1280);
    check("events.html links the Holiday events page", await page.$('.page-head a[href="/holidays.html"]') !== null);
    await page.context().close();
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) {
    console.log(failures.length + " problem(s):\n  " + failures.join("\n  "));
    process.exit(1);
  }
  console.log("holidays OK: " + data.seasons.length + " seasons, " + data.seasons.reduce((n, s) => n + s.quests.length, 0) +
    " quests; page and quest badges checked at 1280 and 390 px; screenshots in " + shots);
}

main().catch((e) => { console.error(e); process.exit(1); });
