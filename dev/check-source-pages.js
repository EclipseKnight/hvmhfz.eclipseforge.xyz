#!/usr/bin/env node
/* Checks the Database's item sources in a browser (headless Chromium): the item page's "Where to get it", the
   Sources list (sources.html, js/sources.js), one source (source.html, js/source.js) and the search kind.

   At 1280 px and 390 px: sources.html lists every source of data/sources/index.json under its group and the box
   filters them (?q= kept); the Hunting Road shop's Decorations tab lists every row of its file with prices in RdP,
   its item links open items that exist, 50 rows a page (js/pager.js), the Price header sorts every page by number, ?q= filters; an unknown source says so;
   an item with a shop and a recipe (found in the data) shows "Where to get it" first, with the shop linked to its
   source page and the materials linked to their items; an item with gathering quests opens the quest list; an
   item that is fished and one only in a quest supply box (part 208) show those lines, linked to their source pages,
   the supply line says "in that quest only", and the fishing list opens; an item with no source says "No source on
   this server yet"; reward quests no list offers are marked "not offered in game" and left out of the count, the
   best chance and the index count (part 240); an approved custom quest (made-up data, title with HTML in it) is
   shown as text with "custom quest" and its place, without a link, in "Where to get it", its gathering list and
   "Rewarded by", and is never the best chance; so is one of the real data, when it has one; when the data has the Bounty milestones source, an item's milestone
   lines say what earns them and link their badges on the achievement board (/achievements.html#<code>), and its page
   lists every row with When and Badge columns; the Database search finds a source; no sideways scrolling and no
   script errors. The quest counters (dev/make-quest-counters.py): sources.html lists them first with their counts; each page
   shows its headings with the data's counts, only the first open, no list over 50 rows, links to quests that exist, who
   stands there and the way back; the search and the rank filter find what the data has; the Series Quest Counter's series
   with their chapters, its trades and item list; the item list's page links the quests. SHOTS=<dir> saves screenshots of each page at both widths.

     NODE_PATH=/root/work/pw-tools/node_modules [SHOTS=dir] node dev/check-source-pages.js
   VIEW=desktop or VIEW=phone checks one width only: run both at the same time to be done sooner.

   The data itself (every link resolves, both ways): python3 dev/check-sources.py. Exit code 0 = all as expected. */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
let failed = 0;
function check(ok, msg) { if (!ok) { failed++; console.log("FAIL " + msg); } }
function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); }

const index = readJson("data/sources/index.json");
const places = readJson("data/places.json");
const items = new Map(readJson("data/items/index.json").items.map(function (r) { return [r[0], r]; }));
const road = readJson("data/sources/road-shop-4.json");

/* An item with a shop row and a craft row with materials, one with gathering quests, one with no source at all. */
const groupOf = new Map(index.sources.map(function (s) { return [s[0], s[2]]; }));
let both = null, gatherer = null, fisher = null, supplied = null, closed = null, mixed = null, custom = null;
for (const file of fs.readdirSync(path.join(ROOT, "data/items"))) {
  if (file === "index.json" || (both && gatherer && fisher && supplied && closed && mixed && (custom || !index.custom))) continue;
  const d = readJson("data/items/" + file);
  /* reward quests: none offered (offered []), or some offered and some not */
  const rq = new Set((d.rewards || []).concat(d.custom || []).map(function (r) { return r[0]; }));
  if (!closed && rq.size && Array.isArray(d.offered) && !d.offered.length) closed = d;
  if (!mixed && (d.offered || []).length && [...rq].some(function (q) { return d.offered.indexOf(q) === -1; })) mixed = d;
  if (!custom && d.custom && !(d.rewards || []).length) custom = d;
  const w = d.where || [];
  if (!both && w.some(function (e) { return groupOf.get(e[0]) === "shop"; }) &&
      w.some(function (e) { return groupOf.get(e[0]) === "craft" && e[1].mats; })) both = d;
  if (!gatherer && (d.gather || []).length > 2) gatherer = d;
  if (!fisher && (d.fish || []).length > 1) fisher = d;
  if (!supplied && (d.supply || []).length && !w.length && !d.gather && !d.offered && !d.fish) supplied = d;
}
/* a bounty milestone gift (source bounty-milestones, from hvmhfz_re's snapshot of the enabled milestones): only
   when the data has one (it needs hvmhfz_re's db_snapshot.sql with bounty_milestones) */
const milestones = fs.existsSync(path.join(ROOT, "data/sources/bounty-milestones.json")) ? readJson("data/sources/bounty-milestones.json") : null;
const milestoneRow = milestones && milestones.rows.find(function (r) { return r.badges && r.badges.length; });
if (!custom) console.log("note: no custom quest reward in the data: only the made-up one is checked");
if (!milestones) console.log("note: no bounty-milestones source in the data: its checks skipped");
const none = [...items.values()].find(function (r) { return r[0] > 0 && !r[4]; });
check(both && gatherer && none && fisher && supplied && closed && mixed, "found test items in the data");

function serve() {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
    ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".gif": "image/gif" };
  const srv = http.createServer(function (req, res) {
    let p = decodeURIComponent(req.url.split("?")[0].split("#")[0]);
    if (p.endsWith("/")) p += "index.html";
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(function (resolve) { srv.listen(0, "127.0.0.1", function () { resolve(srv); }); });
}

async function run(chromium) {
  const srv = await serve();
  const base = "http://127.0.0.1:" + srv.address().port;
  const browser = await chromium.launch();
  const shots = process.env.SHOTS;
  const PAGE = 50;
  try {
    for (const view of [{ name: "desktop", width: 1280, height: 900 }, { name: "phone", width: 390, height: 844 }]
      .filter(function (v) { return !process.env.VIEW || v.name === process.env.VIEW; })) {
      const V = view.name;
      const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: V === "phone" ? 2 : 1 });
      const pg = await ctx.newPage();
      const errors = [];
      pg.on("pageerror", function (e) { errors.push(e.message); });
      await pg.route(/api\.hvmhfz\.eclipseforge\.xyz/, function (r) { r.abort(); });
      await pg.addInitScript(function () { localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() })); });
      async function noSideways(what) {
        const over = await pg.evaluate(function () {
          const m = document.querySelector("main") || document.body;
          return Math.max(m.scrollWidth - m.clientWidth, Math.ceil(m.getBoundingClientRect().right - document.documentElement.clientWidth));
        });
        check(over <= 0, V + " " + what + ": no sideways scrolling (" + over + " px)");
      }
      // source.html pages its rows (js/pager.js, 50 a page): the total is in "Showing 1-50 of N rows".
      async function pagedTotal() {
        const text = await pg.$eval(".source-table ~ nav .pager-note, nav.hv-pager .pager-note", function (n) { return n.textContent; }).catch(function () { return ""; });
        const m = /of ([\d,]+) rows/.exec(text);
        return m ? Number(m[1].replace(/,/g, "")) : -1;
      }
      async function shot(name) { if (shots) await pg.screenshot({ path: path.join(shots, name + "-" + V + ".png"), fullPage: true }); }

      /* sources.html */
      await pg.goto(base + "/sources.html", { waitUntil: "load" });
      await pg.waitForSelector("#sources-view .sources-group");
      const listed = await pg.$$eval("#sources-view tbody td:first-child a, #sources-view tbody th a", function (a) { return a.map(function (x) { return x.getAttribute("href"); }); });
      const total_ = index.sources.length + index.counters.length;
      check(listed.length === total_ && index.counters.every(function (c, i) { return listed[i] === "/source.html?id=" + c[0]; }),
            V + ": sources.html lists the counters, then the sources: " + listed.length + " of " + total_);
      const given = await pg.$$eval("#group-counters tbody td.num", function (t) { return t.map(function (x) { return Number(x.dataset.sort); }); });
      check(given.join() === index.counters.map(function (c) { return c[2]; }).join(), V + ": the counters' quest counts: " + given);
      check(listed.every(function (h) { return /^\/source\.html\?id=[a-z0-9-]+$/.test(h); }), V + ": every source links its page");
      const who = await pg.$$eval("#sources-view .sources-who a", function (a) { return a.map(function (x) { return x.getAttribute("href"); }); });
      const placed = Object.keys(places.sources).length + index.counters.filter(function (c) { return places.places[c[0]]; }).length;
      check(who.length === placed && who.every(function (h) { return /^\/guide-mezeporta[a-z-]*\.html#[a-z0-9-]+$/.test(h); }),
            V + ": who has it, for " + who.length + " of " + placed + " sources and counters with a place");
      const groups = await pg.$$eval("#sources-view .sources-group h2", function (h) { return h.map(function (x) { return x.textContent; }); });
      check(groups.join("|") === ["Quest counters"].concat(index.groups.map(function (g) { return g[1]; })).join("|"), V + ": groups in order: " + groups.join(", "));
      await noSideways("sources.html");
      await shot("sources");
      await pg.fill("#sources-q", "road shop");
      const shown = await pg.$$eval("#sources-view tbody tr:not([hidden])", function (r) { return r.length; });
      check(shown === 9 && /q=road\+shop/.test(pg.url()), V + ": the box filters to the 9 Road shop tabs (" + shown + ") and keeps ?q=");

      /* source.html */
      await pg.goto(base + "/source.html?id=road-shop-4", { waitUntil: "load" });
      await pg.waitForSelector(".source-table tbody tr");
      const rows = await pg.$$eval(".source-table tbody tr", function (r) { return r.length; });
      const total = await pagedTotal();
      check(total === road.rows.length && rows === Math.min(PAGE, total),
            V + ": Decorations tab pages " + total + " of " + road.rows.length + " rows, " + rows + " on page 1");
      check(/Hunting Road shop: Decorations/.test(await pg.textContent("#source-view h1")), V + ": source title");
      check(/Decorations/.test(await pg.textContent(".breadcrumbs")) && /Sources/.test(await pg.textContent(".breadcrumbs")), V + ": crumbs Sources › name");
      const hrefs = await pg.$$eval(".source-table tbody td.source-item a", function (a) { return a.map(function (x) { return x.getAttribute("href"); }); });
      check(hrefs.length === rows && hrefs.every(function (h) { const m = /^\/item\.html\?id=(\d+)$/.exec(h); return m && items.has(Number(m[1])); }), V + ": every item link opens an item that exists");
      check(/RdP/.test(await pg.textContent(".source-table tbody")), V + ": prices in RdP");
      check((await pg.$$(".src-place img")).length === 3 && (await pg.getAttribute(".src-place p a", "href")) === places.places["road-counter"].page,
            V + ": who has it: place, portrait, map and the link to the guide");
      await noSideways("source.html");
      await shot("source-road-decorations");
      await pg.goto(base + "/source.html?id=quest-rewards", { waitUntil: "load" });
      await pg.waitForSelector(".source-table tbody tr");
      check((await pg.$$(".src-place")).length === 0, V + ": a source without a place has no box");
      await pg.goto(base + "/source.html?id=road-shop-4", { waitUntil: "load" });
      await pg.waitForSelector(".source-table tbody tr");
      if (V === "desktop") {
        const priceTh = await pg.$$eval(".source-table thead th", function (t) { return t.map(function (x) { return x.textContent; }).indexOf("Price"); });
        await pg.click(".source-table thead th:nth-child(" + (priceTh + 1) + ")");
        const prices = await pg.$$eval(".source-table tbody tr td:nth-child(" + (priceTh + 1) + ")", function (t) { return t.map(function (x) { return Number(x.dataset.sort); }); });
        const sorted = prices.every(function (p, i) { return !i || prices[i - 1] <= p; }) || prices.every(function (p, i) { return !i || prices[i - 1] >= p; });
        check(sorted, V + ": the Price header sorts by number");
        const low = Math.min.apply(null, road.rows.map(function (r) { return r.price; }).filter(function (p) { return p !== undefined; }));
        const high = Math.max.apply(null, road.rows.map(function (r) { return r.price; }).filter(function (p) { return p !== undefined; }));
        check(prices[0] === low || prices[0] === high, V + ": the sort covers every page, not just page 1 (" + prices[0] + ", " + low + "-" + high + ")");
      }
      await pg.goto(base + "/source.html?id=road-shop-4&q=" + encodeURIComponent(items.get(road.rows[0].item)[1]), { waitUntil: "load" });
      await pg.waitForSelector(".source-table tbody tr");
      const visible = await pagedTotal();
      check(visible >= 1 && visible < road.rows.length, V + ": ?q= filters the rows (" + visible + ")");
      await pg.goto(base + "/source.html?id=no-such-source", { waitUntil: "load" });
      await pg.waitForSelector("#source-view .empty-state");
      check(/There is no source/.test(await pg.textContent("#source-view")), V + ": an unknown source says so");

      /* the quests of each counter */
      for (const [cid, name, n] of index.counters) {
        const data = readJson("data/sources/quests/" + cid + ".json");
        await pg.goto(base + "/source.html?id=" + cid, { waitUntil: "load" });
        await pg.waitForSelector(".sq-menu .sq-table tbody tr");
        const seen = await pg.evaluate(function () {
          const all = function (q, f) { return [...document.querySelectorAll(q)].map(f); };
          return {
            h1: document.querySelector("#source-view h1").textContent, note: document.querySelector(".sq-quests .toolbar-note").textContent,
            heads: all(".sq-menu > .sq-folds > .sq-fold > summary", function (s) { return s.firstChild.textContent + "=" + s.lastChild.textContent; }),
            open: all(".sq-menu > .sq-folds > .sq-fold", function (d) { return d.open; }), rows: all(".sq-menu .sq-table", function (t) { return t.tBodies[0].rows.length; }),
            links: all(".sq-menu .sq-name a", function (a) { return a.getAttribute("href"); }), faces: all(".src-place img", function (i) { return i.src; }).length,
            guide: (document.querySelector(".src-place p a") || { getAttribute: function () { return null; } }).getAttribute("href"),
            lists: all(".sq-items a", function (a) { return a.getAttribute("href"); })
          };
        });
        const say = function (p) { const c = p.items ? p.names.length : p.n; return p.t + "=" + c.toLocaleString("en-US") + (p.items ? " trade" : " quest") + (c === 1 ? "" : "s"); };
        check(seen.h1 === name && seen.note === n.toLocaleString("en-US") + (n === 1 ? " quest" : " quests"), V + ": " + cid + ": title and count (" + seen.h1 + ", " + seen.note + ")");
        check(seen.heads.join("|") === data.parts.map(say).join("|"), V + ": " + cid + ": the menu's headings with their counts: " + seen.heads.join("|"));
        check(seen.open.every(function (o, i) { return o === !i; }), V + ": " + cid + ": only the first heading is open");
        check(seen.rows.length === 1 && seen.rows[0] <= PAGE, V + ": " + cid + ": one list open, " + seen.rows + " rows");
        check(seen.links.length && seen.links.every(function (h) { return data.quests[(/^\/quest\.html\?id=(\d+)$/.exec(h) || [])[1]]; }), V + ": " + cid + ": every row links a quest of the counter");
        const place = places.places[cid];
        check(place ? seen.faces >= 2 && seen.guide === place.page : !seen.faces, V + ": " + cid + ": who stands there, and the way to the guide");
        const lists = index.sources.filter(function (s) { return places.sources[s[0]] === cid; }).map(function (s) { return "/source.html?id=" + s[0]; });
        check(seen.lists.join() === lists.join(), V + ": " + cid + ": its item lists (" + seen.lists.length + " of " + lists.length + ")");
        await noSideways(cid);
        if (/^(general|series)-counter$/.test(cid)) await shot(cid);
      }
      /* every fold of the biggest menu opens with the right number of rows and pages; search and rank */
      await pg.goto(base + "/source.html?id=general-counter", { waitUntil: "load" });
      await pg.waitForSelector(".sq-menu .sq-table tbody tr");
      const general = readJson("data/sources/quests/general-counter.json");
      const events = general.parts.find(function (p) { return p.t === "Event Quests"; });
      await pg.click(".sq-menu > .sq-folds > .sq-fold:nth-child(" + (general.parts.indexOf(events) + 1) + ") > summary");
      await pg.waitForSelector(".sq-menu .hv-pager .pager-note");
      const note = await pg.textContent(".sq-menu .hv-pager .pager-note");
      check(note.indexOf("1–50 of " + events.n + " quests") !== -1, V + ": a long list comes in pages: " + note);
      await noSideways("general-counter with a long list open");
      const hc = Object.keys(general.quests).filter(function (q) { return general.quests[q][3] === "Hardcore"; });
      await pg.selectOption(".sq-rank-filter select", "Hardcore");
      const byRank = await pg.textContent(".sq-quests .toolbar-note");
      check(hc.length && byRank === hc.length + " of " + general.n.toLocaleString("en-US") + " quests", V + ": the filter finds the Hardcore quests: " + byRank);
      check(await pg.$$eval(".sq-found .sq-name", function (t) { return t.length && t.every(function (x) { return /Hardcore/.test(x.textContent); }); }), V + ": each found row is marked Hardcore");
      check(/rank=Hardcore/.test(pg.url()) && await pg.isHidden(".sq-menu"), V + ": the filter stays in the address and hides the menu");
      await pg.selectOption(".sq-rank-filter select", "");
      await pg.fill(".sq-quests input[type=search]", "no such quest");
      check(/No quest here matches/.test(await pg.textContent(".sq-found")), V + ": a search with no hit says so");
      await pg.goto(base + "/source.html?id=general-counter&q=22030", { waitUntil: "load" });
      await pg.waitForSelector(".sq-found .sq-name");
      check((await pg.$$(".sq-found .sq-name")).length === 1 && /Hunter Quests > /.test(await pg.textContent(".sq-found .sq-name")), V + ": ?q= finds a quest by number, with its place in the menu");
      await noSideways("general-counter search");
      /* the Series Quest Counter */
      const series = readJson("data/sources/quests/series-counter.json"), veteran = series.parts[1], bare = veteran.parts.find(function (p) { return !p.n; });
      await pg.goto(base + "/source.html?id=series-counter", { waitUntil: "load" });
      await pg.waitForSelector(".sq-menu .sq-chapter");
      check(/^Chapter 5$/.test(await pg.textContent(".sq-menu td.sq-chapter")), V + ": a series lists its quests by chapter");
      await pg.click(".sq-menu > .sq-folds > .sq-fold:nth-child(2) > summary");
      const tab2 = ".sq-menu > .sq-folds > .sq-fold:nth-child(2)";
      await pg.waitForSelector(tab2 + " > .sq-body > .hv-pager .pager-note");   // a fold fills right after it opens
      check((await pg.$$(tab2 + " > .sq-body > .sq-folds > .sq-fold")).length === 25 && (await pg.textContent(tab2 + " > .sq-body > .hv-pager .pager-note")).indexOf(" of " + veteran.parts.length + " series") !== -1, V + ": the Veteran series come in pages");
      const at = veteran.parts.indexOf(bare) % 25 + 1;
      await pg.click(tab2 + " .sq-fold:nth-child(" + at + ") > summary");
      await pg.waitForSelector(tab2 + " .sq-fold:nth-child(" + at + ") .note-text");
      check((await pg.textContent(tab2 + " .sq-fold:nth-child(" + at + ")")).indexOf(bare.say) !== -1, V + ": a series without quests says what it is: " + bare.t);
      await pg.click(".sq-menu > .sq-folds > .sq-fold:nth-child(3) > summary");
      await pg.waitForSelector(".sq-menu > .sq-folds > .sq-fold:nth-child(3) .sq-trades li");
      check(await pg.getAttribute(".sq-menu > .sq-folds > .sq-fold:nth-child(3) .note-text a", "href") === "/source.html?id=series-exchange", V + ": the trades link their item list");
      await noSideways("series-counter with folds open");
      await pg.goto(base + "/source.html?id=series-exchange", { waitUntil: "load" });
      await pg.waitForSelector(".source-table tbody tr");
      check((await pg.$$(".src-place a[href='/source.html?id=series-counter']")).length === 1, V + ": the item list links the same person's quests");

      /* item.html */
      await pg.goto(base + "/item.html?id=" + both.id, { waitUntil: "load" });
      await pg.waitForSelector("#where");
      const first = await pg.$eval("#item-view .panel", function (p) { return p.id; });
      check(first === "where", V + ": Where to get it comes first (item " + both.id + ")");
      const whereLinks = await pg.$$eval("#where .where-src a", function (a) { return a.map(function (x) { return x.getAttribute("href"); }); });
      const known = new Set(index.sources.map(function (s) { return "/source.html?id=" + s[0]; }));
      check(whereLinks.length > 0 && whereLinks.filter(function (h) { return /source\.html/.test(h); }).every(function (h) { return known.has(h); }), V + ": every source link resolves");
      const heads = await pg.$$eval("#where h3", function (h) { return h.map(function (x) { return x.textContent; }); });
      check(heads.indexOf("Shops") !== -1 && heads.indexOf("Crafting") !== -1, V + ": Shops and Crafting groups: " + heads.join(", "));
      const mats = await pg.$$eval("#where .where-mats a", function (a) { return a.map(function (x) { return x.getAttribute("href"); }); });
      check(mats.length > 0 && mats.every(function (h) { const m = /^\/item\.html\?id=(\d+)$/.exec(h); return m && items.has(Number(m[1])); }), V + ": materials link their items");
      await noSideways("item with sources");
      await shot("item-" + both.id);

      await pg.goto(base + "/item.html?id=" + gatherer.id, { waitUntil: "load" });
      await pg.waitForSelector("#where .where-fold");
      await pg.click("#where .where-fold summary");
      await pg.waitForSelector("#where .where-quests li");
      const ql = await pg.$$eval("#where .where-quests li", function (l) { return l.length; });
      const qn = await pg.$eval("#where .where-fold .pager-note", function (n) { return n.textContent; }).catch(function () { return ""; });
      check(ql === Math.min(PAGE, gatherer.gather.length) && qn.indexOf(" of " + gatherer.gather.length.toLocaleString("en-US") + " quests") !== -1,
            V + ": the gathering list shows " + ql + " on page 1 (" + qn + ") of " + gatherer.gather.length + " quests");
      await shot("item-" + gatherer.id + "-gathering");

      /* part 208: fishing and the quest supply box */
      await pg.goto(base + "/item.html?id=" + fisher.id, { waitUntil: "load" });
      await pg.waitForSelector("#where .where-fishing");
      check(await pg.$eval("#where .where-fishing .where-src a", function (a) { return a.getAttribute("href"); }) === "/source.html?id=fishing",
            V + ": the fishing line links its source page (item " + fisher.id + ")");
      await pg.click("#where .where-fishing .where-fold summary");
      await pg.waitForSelector("#where .where-fishing .where-quests li");
      const fl = await pg.$$eval("#where .where-fishing .where-quests li", function (l) { return l.length; });
      check(fl === Math.min(PAGE, fisher.fish.length), V + ": the fishing list shows " + fl + " of " + fisher.fish.length + " quests on page 1");
      await noSideways("item with fishing");
      await shot("item-" + fisher.id + "-fishing");
      await pg.goto(base + "/item.html?id=" + supplied.id, { waitUntil: "load" });
      await pg.waitForSelector("#where .where-quest-supply-box");
      const sup = await pg.textContent("#where .where-quest-supply-box");
      check(/Quest supply box/.test(sup) && /in that quest only/.test(sup), V + ": the supply line says it is for that quest only (item " + supplied.id + ")");
      check(!/No source on this server yet/.test(await pg.textContent("#where")), V + ": a supply-only item is not shown as having no source");
      await noSideways("item with a supply box");
      await shot("item-" + supplied.id + "-supply");
      for (const sid of ["fishing", "quest-supply-box"]) {
        await pg.goto(base + "/source.html?id=" + sid, { waitUntil: "load" });
        await pg.waitForSelector(".source-table tbody tr");
        const n = await pagedTotal();
        const want = readJson("data/sources/" + sid + ".json").rows.length;
        check(n === want, V + ": " + sid + " lists " + n + " of " + want + " items");
        await noSideways(sid);
      }

      await pg.goto(base + "/item.html?id=" + none[0], { waitUntil: "load" });
      await pg.waitForSelector("#where");
      check(/No source on this server yet/.test(await pg.textContent("#where")), V + ": an item with no source says No source on this server yet");
      await shot("item-" + none[0] + "-none");

      /* quests no list offers: marked "not offered in game", left out of the count and the best chance */
      for (const d of [closed, mixed]) {
        const rq = [...new Set(d.rewards.concat(d.custom || []).map(function (r) { return r[0]; }))];
        const shut = rq.filter(function (q) { return d.offered.indexOf(q) === -1; }).length;
        await pg.goto(base + "/item.html?id=" + d.id, { waitUntil: "load" });
        await pg.waitForSelector("#rewards");
        const badges = await pg.$$eval("#rewards .src-unlisted", function (b) { return b.map(function (x) { return x.textContent; }); });
        const rows = await pg.$$eval("#rewards tbody tr", function (r) { return r.length; });
        check(badges.length && badges.every(function (t) { return t === "not offered in game"; }),
              V + ": item " + d.id + " marks its quests no list offers \"not offered in game\"");
        const panel = await pg.textContent("#rewards");
        check(panel.indexOf((rq.length - shut) + (rq.length - shut === 1 ? " quest" : " quests") + " players can start · " + shut + " not offered in game") !== -1,
              V + ": item " + d.id + " counts " + (rq.length - shut) + " offered and " + shut + " not offered quests (rows " + rows + ")");
        if (d === closed) {
          check(/No quest players can start rewards it/.test(panel), V + ": item " + d.id + " has no best chance from a quest not offered");
          check(items.get(d.id)[4] === ["drops", "quests", "where", "gather", "fish", "supply"].reduce(function (n, k) { return n + (d[k] || []).length; }, 0),
                V + ": item " + d.id + "'s index count leaves its not-offered quests out");
        }
        await noSideways("item with quests not offered");
        await shot("item-" + d.id + "-not-offered");
      }

      /* approved custom quests: marked, their place, no link, the title as text, never the best chance */
      const madeUp = { 65001: ["<img src=x onerror=\"window.hacked=1\"> Duo", "G", "G Rank Quest Counter > Event Quests"], 65002: ["No Place", "HR", ""] };
      const fake = Object.assign({}, gatherer, { offered: [65001, 65002], gather: [65001].concat(gatherer.gather), rewards: [],
        custom: [[65001, "main target", 20, 100], [65001, "sub-target A", "1-3", 50], [65002, "main target", 1, 100]] });
      await pg.route("**/data/items/" + fake.id + ".json", function (r) { r.fulfill({ json: fake }); });
      await pg.route("**/data/sources/index.json", function (r) { r.fulfill({ json: Object.assign({}, index, { custom: madeUp }) }); });
      await pg.goto(base + "/item.html?id=" + fake.id, { waitUntil: "load" });
      await pg.waitForSelector("#rewards");
      const cl = await pg.$$eval("#where .where-custom", function (l) { return l.map(function (x) { return x.textContent; }); });
      check(cl.join("|") === madeUp[65001][0] + "custom quest" + madeUp[65001][2] + "|No Placecustom quest", V + ": Where to get it lists the custom quests, with a place only when known: " + cl.join("|"));
      const cr = await pg.$$eval("#rewards tbody tr", function (t) { return t.map(function (x) { return x.textContent; }); });
      check(cr.length === 3 && cr.every(function (t) { return /custom quest/.test(t); }) && cr.some(function (t) { return t.indexOf(madeUp[65001][0]) === 0 && /GSub-target Ax1-350%$/.test(t); }),
            V + ": Rewarded by lists the custom quests' rows: " + cr.join("|"));
      const ct = await pg.textContent("#rewards");
      check(/2 quests players can start/.test(ct) && !/Best chance|No quest players can start/.test(ct) && /room for 24 rewards/.test(ct), V + ": custom quests are counted, not the best chance, and explained");
      await pg.click("#where .where-gathering .where-fold summary");
      await pg.waitForSelector("#where .where-quests li");
      check((await pg.textContent("#where .where-quests li")).indexOf(madeUp[65001][0] + "custom quest") === 0, V + ": the gathering list names a custom quest");
      check(await pg.$$eval("#item-view a", function (a) { return a.every(function (x) { return !/id=6500/.test(x.href); }); }), V + ": a custom quest has no link");
      check(await pg.evaluate(function () { return !window.hacked && !document.querySelector("#item-view img[src='x']"); }), V + ": a custom quest's title is text, never HTML");
      await noSideways("item with custom quests");
      await pg.unroute("**/data/items/" + fake.id + ".json");
      await pg.unroute("**/data/sources/index.json");
      if (custom) {
        await pg.goto(base + "/item.html?id=" + custom.id, { waitUntil: "load" });
        await pg.waitForSelector("#rewards");
        const cq = index.custom[custom.custom[0][0]];
        const text = await pg.textContent("#rewards tbody") + await pg.textContent("#where");
        check(text.split(cq[0]).length > 2 && text.indexOf(cq[2]) !== -1, V + ": item " + custom.id + " names its custom quest " + cq[0] + " and its place");
        await noSideways("item with a real custom quest");
        await shot("item-" + custom.id + "-custom");
      }

      /* bounty milestones: the line says what earns it and links the badge on the achievement board */
      if (milestoneRow) {
        await pg.goto(base + "/item.html?id=" + milestoneRow.item, { waitUntil: "load" });
        await pg.waitForSelector("#where");
        const lines = await pg.$$eval("#where .where-line", function (ls) {
          return ls.filter(function (l) { const a = l.querySelector(".where-src a"); return a && a.getAttribute("href") === "/source.html?id=bounty-milestones"; })
            .map(function (l) { return { text: l.textContent, badges: [...l.querySelectorAll(".where-badges a")].map(function (a) { return a.getAttribute("href"); }) }; });
        });
        const mine = milestones.rows.filter(function (r) { return r.item === milestoneRow.item; });
        check(lines.length === mine.length, V + ": item " + milestoneRow.item + " shows " + lines.length + " of " + mine.length + " bounty milestone lines");
        check(lines.length && lines.every(function (l) { return /Bounty milestones/.test(l.text) && l.badges.length && l.badges.every(function (h) { return /^\/achievements\.html#[a-z0-9-]+$/.test(h); }); }),
              V + ": each bounty milestone line links its badge on the achievement board");
        check(lines.some(function (l) { return l.text.indexOf(milestoneRow.when) !== -1; }), V + ": a line says what earns it (" + milestoneRow.when + ")");
        await noSideways("item with a bounty milestone");
        await shot("item-" + milestoneRow.item + "-milestone");
        await pg.goto(base + "/source.html?id=bounty-milestones", { waitUntil: "load" });
        await pg.waitForSelector(".source-table tbody tr");
        const heads = await pg.$$eval(".source-table thead th", function (t) { return t.map(function (x) { return x.textContent; }); });
        const n = await pagedTotal();
        const links = await pg.$$eval(".source-table tbody a[href^='/achievements.html#']", function (a) { return a.length; });
        check(n === milestones.rows.length && heads.indexOf("When") !== -1 && heads.indexOf("Badge") !== -1,
              V + ": the Bounty milestones page lists " + n + " of " + milestones.rows.length + " rows with When and Badge (" + heads.join(", ") + ")");
        check(links >= milestones.rows.slice(0, PAGE).filter(function (r) { return r.badges && r.badges.length; }).length, V + ": every row's badge on the page is linked (" + links + ")");
        await noSideways("bounty milestones");
        await shot("source-bounty-milestones");
      }

      /* the Database search */
      await pg.goto(base + "/database.html?q=" + encodeURIComponent("Diva limited shop"), { waitUntil: "load" });
      /* wait for the result itself: the word "Sources" can be there while the lists are still loading */
      await pg.waitForSelector("#db-results a[href='/source.html?id=diva-limited-shop']", { timeout: 15000 }).catch(function () {});
      const hit = await pg.$$eval("#db-results a", function (a) { return a.map(function (x) { return x.getAttribute("href"); }); });
      check(hit.indexOf("/source.html?id=diva-limited-shop") !== -1, V + ": the Database search finds the Diva limited shop");
      await shot("database-search");

      check(errors.length === 0, V + ": no script errors: " + errors.join(" | "));
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.close();
  }
}

(async function () {
  let chromium = null;
  try { chromium = require("playwright").chromium; } catch (e) { console.log("Playwright not found: set NODE_PATH"); process.exit(1); }
  await run(chromium);
  if (failed) { console.log(failed + " check(s) failed"); process.exit(1); }
  console.log("source pages OK");
})();
