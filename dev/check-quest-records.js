#!/usr/bin/env node
/* Checks the quest record boards (js/quest-records.js) in Node and in headless Chromium on the stand-in API of
   dev/quest-records-fake.js: the pure helpers; the quest page's "Fastest hunts" (tabs, weapon filter, Show more, every
   value of `gear`, a party with a hunter who is not named, names with markup, side goal, custom quests, ranked: false),
   the Set builder button, the staff tools (and that nobody else sees or asks for them), the hunter page, the
   Leaderboards tab with its quest search, the Speedrun Cup's rows, 1280 and 390 px, and that without the API (401, 404, 500,
   no connection) every page is as it was: no section, no tab, no message.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-quest-records.js
     SHOTS=<folder>   also saves the pictures of the pages at 1600 and 390 px

   Exit code 0 = every case as expected, 1 = a difference. Takes about half a minute. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const Records = require("../js/quest-records.js");
const Calc = require("../js/armor-calc.js");
const Fake = require("./quest-records-fake.js");

const root = path.join(__dirname, "..");
const SHOTS = process.env.SHOTS;
const API = "https://api.hvmhfz.eclipseforge.xyz";
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };
const failures = [];
let done = 0;
const check = (label, ok, detail) => { done++; if (!ok) failures.push(label + (detail !== undefined ? ": " + detail : "")); };

/* ---------- pure helpers ---------- */

function pure() {
  const m = (gear, loadout) => ({ gear, loadout });
  const worn = { pieces: [{ slot: "head", id: 1 }] };
  const said = { "recorded": "", "private": "", "not recorded": "Not recorded", "no save": "Not known: the hunter left before the game saved",
    "lent": "The quest lends its gear", "changed": "Not known for sure", "something new": "Not known for sure" };
  Object.keys(said).forEach((g) => check("gearText " + g, Records.gearText(m(g, g === "recorded" ? worn : null)) === said[g]));
  const state = (...members) => Records.gearState({ members });
  check("gearState private", state(m("private")) === "");
  check("gearState old run", state(m("not recorded"), m("not recorded")) === "none");
  check("gearState mixed", state(m("private"), m("lent")) === "open" && state(m("not recorded"), m("recorded", worn)) === "open");
  check("unnamed", Records.unnamed({ hunters: 4, members: [1, 2] }) === 2 && Records.unnamed({ hunters: 1, members: [1] }) === 0);
  check("beatenBy", Records.beatenBy(72.9, 60.57) === "12.33 s" && Records.beatenBy(200.2, 95) === "1:45.20" &&
    Records.beatenBy(null, 60) === "" && Records.beatenBy(60, 60) === "");
  const d = (...ids) => ids.map((id) => ({ id, name: "D" + id }));
  const full = { pieces: [{ slot: "weapon", id: 5, name: "W", decorations: d(1) }, { slot: "head", id: 6, name: "H", level: 7, decorations: d(1, 2), towerSigils: d(3, 4) },
    { slot: "legs", id: 9, name: "L", level: 2, decorations: d(8) }], cuffs: d(7) };
  let b = Records.builderSet(full, 13, () => true, () => true);
  check("builderSet full", JSON.stringify(b.set) === JSON.stringify({ v: 1, weapon: [13, 5, [], [1]], armour: [["head", 6, 7, [1, 2, 3]], ["legs", 9, 2, [8]]], cuffs: [7] }), JSON.stringify(b.set));
  check("builderSet says what has no place", b.missing.length === 0 && b.left.join() === "1 sigil of H", b.left.join());
  check("builderSet survives the builder's own encoder", JSON.stringify(Calc.decode(Calc.encode(b.set)).armour[0]) === '["head",6,7,[1,2,3]]');
  b = Records.builderSet(full, 13, (slot) => slot !== "head", (id) => id !== 8);
  check("builderSet names what is missing", b.missing.join() === "H,D8" && b.set.armour.length === 1, b.missing.join());
  check("builderSet unknown weapon class", Records.builderSet(full, -1, () => true, () => true).missing.join() === "W");
}

/* ---------- pages ---------- */

const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

const TOKEN = "x." + Buffer.from(JSON.stringify({ sub: "me", exp: 4102444800 })).toString("base64") + ".signature-0123456789";

/** opts: width, staff ("staff" | "player"), api ("401" | "404" | "500" | "down" for the records), names ("official"). */
async function open(t, url, opts) {
  const o = opts || {};
  const context = await t.browser.newContext({ viewport: { width: o.width || 1280, height: 900 }, timezoneId: "America/New_York", locale: "en-GB" });
  await context.addInitScript(([token, names]) => {
    localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
    if (token) localStorage.setItem("hvmhfz.token", token);
    if (names) localStorage.setItem("hv.names", names);
  }, [o.staff ? TOKEN : "", o.names || ""]);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const s = { page, errors: [], calls: [], fail: o.api || "", close: () => context.close() };
  page.on("pageerror", (e) => s.errors.push(e.message));
  await page.route((u) => !u.href.startsWith(t.base), async (route) => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin !== API) return route.abort();
    const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    s.calls.push(req.method() + " " + u.pathname + u.search);
    const records = /records/.test(u.pathname);
    if (records && s.fail === "down") return route.abort();
    const a = records && s.fail ? { status: Number(s.fail), body: { message: "x" } }
      : Fake.answer(req.method(), u.pathname, u.searchParams, req.postData() ? JSON.parse(req.postData()) : null, o.staff);
    return route.fulfill({ status: a.status, headers, contentType: "application/json", body: JSON.stringify(a.body) });
  });
  await page.goto(t.base + url, { waitUntil: "domcontentloaded", timeout: 20000 });
  return s;
}

const text = (p, sel) => p.$eval(sel, (n) => n.innerText.replace(/\s+/g, " ").trim());
const texts = (p, sel) => p.$$eval(sel, (ns) => ns.map((n) => n.innerText.replace(/\s+/g, " ").trim()));
const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const BOARD = "#fastest-hunts";
/** Scrolls to the section's place, as a reader does: it loads when it comes near the screen. */
async function near(p) {
  await p.waitForSelector(".qr-place", { state: "attached" });
  await p.$eval(".qr-place", (n) => n.scrollIntoView());
}
const run = (n) => `#run-${n}`;
async function openRun(p, n) {
  await p.click(run(n) + " .qr-toggle");
  await p.waitForFunction((sel) => { const d = document.querySelector(sel).nextElementSibling; return d && d.classList.contains("qr-drawer") && !/Loading/.test(d.innerText); }, run(n));
  return (await p.$eval(run(n), (r) => r.nextElementSibling.innerText)).replace(/\s+/g, " ").trim();
}
async function shot(p, name, sel) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await p.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }); })));
  await p.waitForTimeout(300); // the pictures' room is settled
  await (sel ? p.locator(sel).first() : p).screenshot(Object.assign({ path: path.join(SHOTS, name + ".png") }, sel ? {} : { fullPage: true }));
}

const PARTS = {
  async board(t) {
    const s = await open(t, "/quest.html?id=22034"), p = s.page;
    await near(p);
    await p.waitForSelector(BOARD);
    check("board: top ten first", (await p.$$(BOARD + " tbody tr")).length === 10);
    check("board: asked once", s.calls.filter((c) => /22034\/records/.test(c)).length === 1, s.calls.join());
    check("board: tabs", (await texts(p, BOARD + " .chips .chip")).join().toLowerCase() === "solo (19),party (2)", (await texts(p, BOARD + " .chips .chip")).join());
    check("board: signed out sees no staff tools and asks for none", !(await p.$(".qr-staff")) && !s.calls.some((c) => /admin/.test(c)));
    const date = await p.$eval(run(654) + " td.qr-wide time", (n) => [n.dateTime, n.innerText, n.title]);
    check("board: date in the viewer's own time zone", /2026-11-01T13:00/.test(date[0]) && /08:00/.test(date[1]) && /13:00 UTC/.test(date[2]), date.join(" | "));
    check("board: viewer mark only on true", (await p.$$(BOARD + " .qr-viewer")).length === 1 && !!(await p.$(run(8001) + " .qr-viewer")));
    check("board: old run says so and has no button", /Not recorded$/.test(await text(p, run(654))) && !(await p.$(run(654) + " .qr-toggle")));
    check("board: private gear says nothing", (await text(p, run(6968) + " .qr-gear")) === "");
    check("board: hunter link", (await p.getAttribute(run(654) + " .qr-name", "href")) === "/hunters.html?id=1001");
    check("board: null name", (await text(p, run(8004) + " .qr-name")) === "Unknown hunter");
    check("board: weapon icon", (await p.getAttribute(run(8001) + " img.qr-class", "src")) === "/assets/icons/1x/magnet-spike-0.png");
    const nasty = await p.$eval(run(8002) + " .qr-name", (n) => [n.textContent, n.children.length]);
    check("names: markup stays text", nasty[0] === Fake.NASTY && nasty[1] === 0 && /<b>Guild<\/b> & Co/.test(await text(p, run(8002))), nasty.join());
    check("names: nothing ran", !(await p.evaluate(() => window.hacked)));
    check("gear: no save", /^Not known: the hunter left before the game saved$/.test(await openRun(p, 8002)));
    check("gear: lent", (await openRun(p, 8003)) === "The quest lends its gear");
    check("gear: changed", (await openRun(p, 8004)) === "Not known for sure");
    const set = await openRun(p, 8001);
    check("gear: loadout", ["Magnet Spike · Extreme Style", "Korinyi ZF Band", "Looks like Rajang D Festa", "G Issen・Vigor", "Vampirism Up SZ", "viewer available on this run"].every((w) => set.includes(w)) && /Chest · Level 7/i.test(set), set);
    await p.waitForFunction(() => /Bramble Spike Rozenmag/.test(document.querySelector(".qr-drawer:not([hidden]) .qr-pieces")?.innerText || "") || [...document.querySelectorAll(".qr-pieces")].some((n) => /Bramble Spike Rozenmag/.test(n.innerText)));
    const hrefs = await p.$$eval(run(8001) + " + tr a", (as) => as.map((a) => a.getAttribute("href")));
    check("gear: links", ["/equipment.html?slot=melee&id=16940", "/equipment.html?slot=head&id=12248", "/equipment.html?slot=head&id=14586", "/item.html?id=14942", "/item.html?id=13885"].every((h) => hrefs.includes(h)), hrefs.join());
    check("gear: icons are the site's own", (await p.$$eval(run(8001) + " + tr .gi img", (is) => is.filter((i) => /assets\/icons/.test(i.src)).length)) >= 10);
    await shot(p, "x-board-1280", BOARD);
    await p.click(run(8001) + " .qr-toggle");
    check("row closes", await p.$eval(run(8001) + " + tr", (r) => r.hidden));
    await p.click(run(8001) + " td:nth-child(4)");
    check("a tap on the row opens it", !(await p.$eval(run(8001) + " + tr", (r) => r.hidden)));
    await p.click(BOARD + " .qr-foot button");
    await p.waitForFunction(() => document.querySelectorAll("#fastest-hunts tbody tr[id^=run]").length === 19);
    check("show more: the rest, and the button goes", !(await p.isVisible(BOARD + " .qr-foot button")) && /Showing 19 of 19/.test(await text(p, BOARD + " .qr-foot")));
    check("show more keeps the open row", !(await p.$eval(run(8001) + " + tr", (r) => r.hidden)));
    const options = await texts(p, BOARD + " select option");
    check("weapon filter: only what the answer offers", options[0] === "All weapons" && options.length === new Set(options).size && options.includes("Magnet Spike"), options.join());
    await p.selectOption(BOARD + " select", "13");
    await p.waitForFunction(() => document.querySelectorAll("#fastest-hunts tbody tr[id^=run]").length === 3);
    check("weapon filter: ranks of that filter", (await texts(p, BOARD + " td.rank")).join() === "1,2,3");
    await p.click(BOARD + ' [data-board="party"]');
    await p.waitForSelector(run(7984));
    check("party: filter starts again", (await p.$eval(BOARD + " select", (n) => n.value)) === "");
    check("party: everybody and +1", /Hunter 3 Hunter 4 Lefty \+1/.test(await text(p, run(7984) + " .qr-hunters")), await text(p, run(7984) + " .qr-hunters"));
    const party = await openRun(p, 7984);
    check("party: one hunter at a time, and the missing one is explained", /1 more hunter in this run left early or is not shown publicly/.test(party) && !/Brimstren/.test(party), party);
    await p.click(run(7984) + " + tr .chip:nth-child(2)");
    check("party: the second hunter's gear", /Brimstren Drakepride/.test(await text(p, run(7984) + " + tr")) && /Nothing worn: chest, arms, waist, legs/.test(await text(p, run(7984) + " + tr")));
    await p.click(run(7984) + " + tr .chip:nth-child(3)");
    check("party: a member without gear", /the hunter left before the game saved/.test(await text(p, run(7984) + " + tr")));
    check("unknowable line", /Halk, transcend, food/.test(await text(p, BOARD + " .qr-unknown")));
    s.fail = "500";
    await p.click(BOARD + ' [data-board="solo"]');
    await p.waitForFunction(() => /could not be loaded/.test(document.querySelector("#fastest-hunts tbody").innerText));
    s.fail = "";
    await p.click(BOARD + " tbody button");
    await p.waitForSelector(run(654));
    check("board: a failed tab can be tried again", true);
    check("board: no errors", !s.errors.length, s.errors.join());
    await s.close();
  },

  async builder(t) {
    const s = await open(t, "/quest.html?id=22034"), p = s.page;
    await near(p);
    await p.waitForSelector(BOARD);
    await openRun(p, 8005);
    await p.click(run(8005) + " + tr .qr-builder button");
    await p.waitForSelector(run(8005) + " + tr .qr-builder a");
    const said = await text(p, run(8005) + " + tr .qr-builder");
    check("builder: never a half set without saying so", /does not have Head 65000/.test(said) && /no place for the weapon's rolled sigils, 1 sigil of Gore Mail/.test(said) && /Open it without those/.test(said) && !/set-builder/.test(p.url()), said);
    await openRun(p, 8001);
    await p.click(run(8001) + " + tr .qr-builder button");
    await p.waitForURL(/set-builder\.html#s=/);
    const set = Calc.decode(p.url().split("#s=")[1]);
    check("builder: the whole set", JSON.stringify(set.weapon) === "[13,16940,[],[]]" && set.armour.map((a) => a[1]).join() === "12248,10506,10497,10719,10521" && set.armour[0][2] === 1 &&
      set.armour[1][3].join() === "14942,14940,13368" && set.cuffs.join() === "13885", JSON.stringify(set));
    await p.waitForFunction(() => /Korinyi ZF Band/.test(document.querySelector("main").innerText) && /Bramble Spike Rozenmag/.test(document.querySelector("main").innerText));
    check("builder: opens there", true);
    await s.close();
  },

  async staff(t) {
    let s = await open(t, "/quest.html?id=22034", { staff: "player" });
    await near(s.page);
    await s.page.waitForSelector(BOARD);
    await s.page.waitForFunction(() => sessionStorage.getItem("hv.records.staff"));
    check("staff: a player sees no tools", !(await s.page.$(".qr-staff")) && !(await s.page.$(run(654) + " .qr-toggle")));
    await s.close();
    s = await open(t, "/quest.html?id=22034", { staff: "staff" });
    const p = s.page;
    await near(p);
    await p.waitForSelector(".qr-staff");
    await openRun(p, 654);
    const box = run(654) + " + tr .qr-staff";
    await p.click(box + " button");
    check("staff: a reason is needed", /Give a reason/.test(await text(p, box)) && !s.calls.some((c) => /^PUT/.test(c)));
    await p.fill(box + " input", "finished by the side goal");
    await p.click(box + " button");
    await p.waitForFunction((b) => /Off the board: finished by the side goal/.test(document.querySelector(b).innerText), box);
    check("staff: taken off", s.calls.includes("PUT /api/admin/quest-records/654/hidden") && await p.$eval(run(654), (r) => r.classList.contains("is-off")));
    await p.click(box + " button");
    await p.waitForFunction((r) => !document.querySelector(r).classList.contains("is-off"), run(654));
    check("staff: put back", s.calls.includes("DELETE /api/admin/quest-records/654/hidden"));
    await openRun(p, 8003);
    await p.fill(run(8003) + " + tr .qr-staff input", "test");
    await p.press(run(8003) + " + tr .qr-staff input", "Enter");
    await p.waitForFunction((b) => /quest_record_hidden is missing/.test(document.querySelector(b).innerText), run(8003) + " + tr .qr-staff");
    check("staff: the API's refusal is shown", true);
    await p.fill(BOARD + " > .qr-staff input", "654");
    await p.click(BOARD + " > .qr-staff button");
    await p.waitForFunction(() => /The run is back/.test(document.querySelector("#fastest-hunts > .qr-staff").innerText));
    check("staff: no errors", !s.errors.length, s.errors.join());
    await s.close();
  },

  async kinds(t) {
    let s = await open(t, "/quest.html?id=23250"), p = s.page;
    await near(p);
    await p.waitForSelector(BOARD);
    check("only parties: the party board shows at once", (await p.getAttribute(BOARD + ' [data-board="party"]', "aria-pressed")) === "true" && !!(await p.$(run(7984))));
    check("side goal line", /can also be finished by a side goal, so a time can be of that/.test(await text(p, BOARD)));
    await s.close();
    s = await open(t, "/quest.html?id=22033"); p = s.page;
    await near(p);
    await p.waitForSelector(BOARD);
    check("empty board of a quest players can take", /Nobody has a time on this quest yet/.test(await text(p, BOARD)));
    await s.close();
    s = await open(t, "/quest.html?id=65050"); p = s.page;
    await p.waitForSelector(BOARD);
    check("custom quest: its name and board, as text", (await text(p, "#quest-view h1")) === 'Custom <i>hunt</i> & "more"' && (await p.$$(BOARD + " tr[id^=run]")).length === 2 && !/not found/i.test(await text(p, "main")));
    await s.close();
    for (const id of [65051, 1]) {
      s = await open(t, "/quest.html?id=" + id); p = s.page;
      await p.waitForFunction(() => !document.querySelector("#quest-view .skeleton-line"));
      await p.evaluate(() => window.scrollTo(0, 500));
      await p.waitForTimeout(500);
      check("ranked false (" + id + "): no board", !(await p.$(BOARD)) && s.calls.some((c) => c.includes("/" + id + "/records")), s.calls.join());
      if (id === 65051) check("unpublished custom quest: not found, as before", /Quest not found/i.test(await text(p, "main")));
      await s.close();
    }
    s = await open(t, "/quest.html?id=22034#fastest-hunts-party", { names: "official" }); p = s.page;
    await p.waitForSelector(run(7984));
    await p.waitForTimeout(300);
    const top = await p.$eval(BOARD, (n) => n.getBoundingClientRect().top);
    check("link to the party board lands there", top > -5 && top < 400, top);
    await s.close();
  },

  async hunter(t) {
    const s = await open(t, "/hunters.html?id=1003"), p = s.page;
    await near(p);
    await p.waitForSelector("#quest-records tbody tr:nth-child(10)");
    const all = await text(p, "#quest-records");
    check("hunter: first places", /2 first places · 23 boards/i.test(all), all.slice(0, 200));
    const first = await text(p, "#quest-records tbody tr");
    check("hunter: the site's own quest name, place, party", /Gurenzeburu of the Highlands with Hunter 4, Lefty and 1 more/.test(first) && /1 of 7 1:00\.5/.test(first), first);
    check("hunter: a quest opens at the right board", (await p.getAttribute("#quest-records .qr-quest", "href")) === "/quest.html?id=22034#fastest-hunts-party");
    await p.click("#quest-records .qr-toggle");
    await p.waitForSelector("#quest-records .qr-pieces");
    await p.click("#quest-records .pager-pages [data-key=p2]");
    await p.waitForFunction(() => document.querySelectorAll("#quest-records tbody tr").length === 3 && !/Loading/.test(document.querySelector("#quest-records tbody").innerText));
    check("hunter: paged by the API", s.calls.some((c) => /hunter\/1003\?page=2&size=10/.test(c)));
    check("hunter: no errors", !s.errors.length, s.errors.join());
    await s.close();
  },

  async leaderboards(t) {
    const s = await open(t, "/leaderboards.html#records"), p = s.page;
    await p.waitForSelector("#records-latest .qr-quest");
    check("latest: ten a page of 23", (await p.$$("#records-latest tbody tr")).length === 10 && /of 23 records/.test(await text(p, "#records-latest .pager-note")));
    const rows = await texts(p, "#records-latest tbody tr");
    check("latest: beat the old time by", /Gurenzeburu of the Highlands Party/.test(rows[0]) && /12\.33 s \(was 1:12\.90\)/.test(rows[0]), rows[0]);
    check("latest: first clear, custom quest", /First clear/.test(rows[2]) && /Custom <i>hunt<\/i>/.test(rows[1]), rows.slice(1, 3).join(" | "));
    check("latest: the other board is put away", !(await p.isVisible("#board-table")) && !(await p.isVisible("#period-chips")));
    await p.fill("#records-latest input", "gurenzeburu of the hi");
    await p.waitForSelector(".qr-results a");
    check("search: leads to the board", (await p.getAttribute(".qr-results a", "href")) === "/quest.html?id=22034#fastest-hunts", await text(p, ".qr-results"));
    await p.fill("#records-latest input", "65050");
    await p.waitForFunction(() => /Quest 65050/.test(document.querySelector(".qr-results").innerText));
    await p.fill("#records-latest input", "zzzz");
    await p.waitForFunction(() => /No quest matches that/.test(document.querySelector(".qr-results").innerText));
    await p.click('[data-board="hunters"]');
    await p.waitForFunction(() => /Hunter 3/.test(document.querySelector("#board-body").innerText));
    check("other boards still work", (await p.isVisible("#board-table")) && !(await p.isVisible("#records-view")));
    check("latest: no errors", !s.errors.length, s.errors.join());
    await s.close();
    const c = await open(t, "/tournaments.html"), q = c.page;
    await q.waitForSelector("#cup .qr-toggle");
    const cup = await texts(q, "#cup tbody tr");
    check("cup: a run opens, a row without one does not", cup.length === 3 && /Gear$/i.test(cup[0]) && !/Gear/i.test(cup[1]), cup.join(" | "));
    await q.click("#cup .qr-toggle >> nth=0");
    await q.waitForSelector("#cup .qr-pieces");
    await q.click("#cup .qr-toggle >> nth=1");
    await q.waitForFunction(() => /This run is not shown any more/.test(document.querySelector("#cup").innerText));
    check("cup: no errors", !c.errors.length, c.errors.join());
    await shot(q, "x-cup-1280", "#cup");
    await c.close();
  },

  // Until the API has records, every page is as it was.
  async without(t) {
    await Promise.all(["401", "404", "500", "down"].map(async (api) => {
      let s = await open(t, "/quest.html?id=22034#fastest-hunts", { api, staff: "staff" });
      await s.page.waitForSelector("#monster-hp:not([hidden])");
      await s.page.waitForTimeout(300);
      check("no API (" + api + "): quest page", !(await s.page.$(BOARD)) && !/Fastest hunts|could not/i.test(await text(s.page, "main")) && s.calls.some((c) => /22034\/records/.test(c)));
      check("no API (" + api + "): the empty place takes no room", (await s.page.$eval(".qr-place", (n) => n.offsetHeight)) === 0);
      check("no API (" + api + "): nobody asked for staff rights", !s.calls.some((c) => /admin/.test(c)));
      check("no API (" + api + "): quest page errors", !s.errors.length, s.errors.join());
      await s.close();
      s = await open(t, "/hunters.html?id=1003", { api });
      await near(s.page);
      await s.page.waitForTimeout(400);
      check("no API (" + api + "): hunter page", !/Quest records/i.test(await text(s.page, "main")) && s.calls.some((c) => /records\/hunter/.test(c)));
      await s.close();
      s = await open(t, "/leaderboards.html#records", { api });
      await s.page.waitForFunction(() => /Hunter 3/.test(document.querySelector("#board-body").innerText));
      await s.page.waitForTimeout(300);
      check("no API (" + api + "): leaderboards", !(await s.page.isVisible('[data-board="records"]')) && !(await s.page.isVisible("#records-view")) && /Top hunters/i.test(await text(s.page, "#board-title")));
      await s.close();
      s = await open(t, "/quest.html?id=65050", { api });
      await s.page.waitForFunction(() => /Quest not found/i.test(document.querySelector("main").innerText));
      await s.close();
    }));
  },

  async phone(t) {
    const s = await open(t, "/quest.html?id=22034", { width: 390 }), p = s.page;
    await near(p);
    await p.waitForSelector(BOARD, { state: "attached" });
    check("phone: the section starts folded with the best time", !(await p.$eval(BOARD, (n) => n.open)) && /Best solo time: 1:35\.5/.test(await text(p, BOARD + " summary")), await text(p, BOARD + " summary"));
    await p.click(BOARD + " summary");
    await openRun(p, 8001);
    check("phone: no sideways scroll", (await sideways(p)) <= 0, await sideways(p));
    check("phone: the table fits", await p.$eval(BOARD + " .table-wrap", (n) => n.scrollWidth <= n.clientWidth + 1));
    check("phone: guild and date stand in the row", /Azure Star/.test(await text(p, run(8001))) && /27 Dec/.test(await text(p, run(8001))));
    check("phone: errors", !s.errors.length, s.errors.join());
    await s.close();
    for (const [url, sel] of [["/leaderboards.html#records", "#records-latest"], ["/hunters.html?id=1003", "#quest-records"], ["/tournaments.html", "#cup"]]) {
      const r = await open(t, url, { width: 390 });
      if (sel === "#quest-records") {
        await near(r.page);
        await r.page.waitForSelector(sel);
        await r.page.click(sel + " summary");
      }
      await r.page.waitForSelector(sel + " .qr-toggle");
      await r.page.click(sel + " .qr-toggle >> nth=0");
      await r.page.waitForSelector(sel + " .qr-pieces");
      check("phone " + sel + ": fits", (await sideways(r.page)) <= 0 && await r.page.$eval(sel + " .table-wrap", (n) => n.scrollWidth <= n.clientWidth + 1));
      await r.close();
    }
  },

  // The owner's pictures (SHOTS=<folder>): the pages at 1600 and 390 px, the boards closed and with a loadout open.
  async pictures(t) {
    if (!SHOTS) return;
    for (const width of [1600, 390]) {
      let s = await open(t, "/quest.html?id=22034", { width });
      let p = s.page;
      await near(p);
    await p.waitForSelector(BOARD, { state: "attached" });
      await p.waitForSelector("#monster-hp:not([hidden])");
      if (width === 390) { await shot(p, "quest-folded-" + width, BOARD); await p.click(BOARD + " summary"); }
      await shot(p, "quest-page-" + width);
      await shot(p, "quest-board-" + width, BOARD);
      await openRun(p, 8001);
      await p.waitForTimeout(400);
      await shot(p, "quest-gear-open-" + width, BOARD);
      await p.click(BOARD + ' [data-board="party"]');
      await p.waitForSelector(run(7984));
      await openRun(p, 7984);
      await p.waitForTimeout(400);
      await shot(p, "quest-party-open-" + width, BOARD);
      await s.close();
      s = await open(t, "/hunters.html?id=1003", { width });
      p = s.page;
      await near(p);
      await p.waitForSelector("#quest-records", { state: "attached" });
      if (width === 390) await p.click("#quest-records summary");
      await shot(p, "hunter-records-" + width, "#quest-records");
      await s.close();
      s = await open(t, "/leaderboards.html#records", { width });
      p = s.page;
      await p.waitForSelector("#records-latest .qr-quest");
      await shot(p, "leaderboards-" + width, "main > section");
      await p.fill("#records-latest input", "gurenzeburu");
      await p.waitForSelector(".qr-results a");
      await p.click("#records-rules summary");
      await shot(p, "leaderboards-search-rules-" + width, "main > section");
      await s.close();
      s = await open(t, "/quest.html?id=22034", { width, staff: "staff" });
      p = s.page;
      await near(p);
      await p.waitForSelector(".qr-staff", { state: "attached" });
      if (width === 390) await p.click(BOARD + " summary");
      await openRun(p, 654);
      await shot(p, "staff-" + width, BOARD);
      await s.close();
    }
  }
};

(async () => {
  pure();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const t = { base: "http://127.0.0.1:" + server.address().port, browser: await chromium.launch() };
  const only = process.argv.slice(2);
  const names = Object.keys(PARTS).filter((n) => !only.length || only.includes(n));
  // three parts at a time: the VM has 4 CPUs for everybody. The staff part hides a run in the stand-in, so it goes alone at the end.
  const queue = names.filter((n) => n !== "staff");
  const work = async (n) => { try { await PARTS[n](t); } catch (e) { failures.push(n + " stopped: " + e.message.split("\n").slice(0, 3).join(" ")); } };
  await Promise.all([1, 2, 3].map(async () => { while (queue.length) await work(queue.shift()); }));
  if (names.includes("staff")) await work("staff");
  await t.browser.close();
  server.close();
  failures.forEach((f) => console.log("FAIL " + f));
  console.log(failures.length ? failures.length + " problem(s)" : "quest records OK (" + done + " checks)");
  process.exit(failures.length ? 1 : 0);
})();
