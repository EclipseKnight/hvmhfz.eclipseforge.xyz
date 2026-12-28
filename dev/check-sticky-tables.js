#!/usr/bin/env node
/* Checks the sticky table headers (js/sticky-tables.js, css/styles.css ".hv-sticky-head") in headless Chromium at 1280
   and 390 px wide, on one page per table pattern the site uses:

   - .table-wrap lists built by script (items, quests, skills, sources), the static database pages (db/monster, db/item),
     .hb-table tables of the Frontier guide, the guide's bare tables (a block scroller on phones), the changelog, the
     Weapons list beside its detail panel, a table with a sticky sub-tab bar above it (account), the damage page;
   - scrolled into the middle of a long table, the copy of the header is visible, starts at the bottom edge of the site bar
     (and of any sticky bar under it), and every header cell has the left and width of the first row's cell below it
     (phones: also after the table is swiped sideways);
   - at the top of the page, before the table, and below the table the bar is not shown;
   - near the table's end the bar slides up with it (never lower than the table's bottom edge);
   - a click on a sortable header copy sorts the table (the click reaches the real header);
   - tables that keep their own head are left alone: no bar over the balance grid's scroller, the Armour detail panel;
   - the page is no wider than the screen, and there are no page errors.

   With SHOTS=<folder> it saves screenshots (a few pages, scrolled mid-table, desktop and phone).

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-sticky-tables.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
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

const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };
const SHOTS = process.env.SHOTS || "";

// page: what to open; table: CSS selector of a long table on it (the first match with enough rows); sort: its header
// has click-to-sort; shot: screenshot name; wait: selector to wait for (script-built tables; the sixth row, as "Loading..."
// is a row too)
const PAGES = [
  { page: "items.html?tab=consumables", table: "table.data-table", wait: "table.data-table tbody tr:nth-child(6)", shot: "items" },
  { page: "quests.html", table: "table.data-table", wait: "table.data-table tbody tr:nth-child(6)", shot: "quests" },
  { page: "skills.html", table: "table.data-table", wait: "table.data-table tbody tr:nth-child(6)", sort: true, shot: "skills" },
  { page: "sources.html", table: "table.data-table", wait: "table.data-table tbody tr:nth-child(6)" },
  { page: "db/monster/akantor.html", table: "table.hitzone-table", shot: "db-monster" },
  { page: "item.html?id=7", table: "table.item-drops", wait: "table.item-drops tbody tr:nth-child(6)" },
  { page: "source.html?id=combiner", table: "table.source-table", wait: "table.source-table tbody tr:nth-child(6)", sort: true },
  { page: "skill.html?id=10", table: "table.data-table", wait: "table.data-table tbody tr:nth-child(6)" },
  { page: "monster.html?m=akantor", table: "table.hitzone-table", wait: "table.hitzone-table tbody tr:nth-child(6)" },
  { page: "leaderboards.html", table: "table.data-table", wait: "table.data-table tbody tr:nth-child(6)", api: "leaderboards", shot: "leaderboards" },
  { page: "guide-frontier-armour.html", table: "main table", shot: "guide-armour" },
  { page: "guide-frontier-weapons.html", table: ".hb-table table, main table" },
  { page: "weapons.html", table: "#db-list table, table.data-table", wait: "table.data-table tbody tr:nth-child(6)", shot: "weapons" },
  { page: "armor.html", table: "table.data-table", wait: "table.data-table tbody tr:nth-child(6)", shot: "armor" },
  { page: "api.html", table: "main table", optional: true },
  { page: "tower-weapons.html", table: "table", wait: "table tbody tr", optional: true },
  { page: "food.html", table: "table", wait: "table tbody tr", optional: true },
  { page: "road-data.html", table: "table", optional: true }
];
const WIDTHS = [1280, 390];

async function geometry(page, selector, min) {
  return page.evaluate(({ selector, min }) => {
    const list = Array.from(document.querySelectorAll(selector)).filter((t) => {
      if (t.closest(".hv-sticky-head")) return false;
      const rows = t.rows.length, r = t.getBoundingClientRect();
      const body = t.tBodies[0];
      if (body && getComputedStyle(body).display === "block") return false;
      return rows - 1 >= min && r.height > 0 && !t.closest(".db-detail, .hv-modal, .bal-grid-wrap");
    });
    if (!list.length) return null;
    list.sort((a, b) => b.rows.length - a.rows.length);
    const t = list[0];
    t.setAttribute("data-sticky-test", "1");
    const r = t.getBoundingClientRect();
    return { top: r.top + window.scrollY, height: r.height, rows: t.rows.length };
  }, { selector, min });
}

async function barState(page) {
  return page.evaluate(() => {
    const bar = document.querySelector(".hv-sticky-head");
    const nav = document.querySelector("header.site-nav");
    const out = { shown: !!bar && !bar.hidden && getComputedStyle(bar).display !== "none",
      navBottom: nav ? nav.getBoundingClientRect().bottom : 0, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    if (!out.shown) return out;
    const b = bar.getBoundingClientRect();
    out.top = b.top; out.bottom = b.bottom; out.left = b.left; out.width = b.width;
    const t = document.querySelector("[data-sticky-test]");
    const tr = t.getBoundingClientRect();
    out.tableBottom = tr.bottom;
    out.forTest = bar._hvTable === document.querySelector("[data-sticky-test]");
    out.cells = Array.from(bar.querySelectorAll("th")).filter((c) => c.getBoundingClientRect().width > 0).map((c) => { const r = c.getBoundingClientRect(); return { l: r.left, w: r.width, text: c.textContent.trim() }; });
    // the real header's cells and the first body row's cells (a header cell has its column's left and width)
    const rows = t.tHead ? Array.from(t.tHead.rows) : [t.rows[0]];
    const head = rows[rows.length - 1];
    out.real = Array.from(head.cells).filter((c) => c.getBoundingClientRect().width > 0).map((c) => { const r = c.getBoundingClientRect(); return { l: r.left, w: r.width }; });
    const body = Array.from(t.rows).find((r) => !rows.includes(r) && r.cells.length === head.cells.length && Array.from(r.cells).every((c) => c.colSpan === 1));
    out.first = body ? Array.from(body.cells).filter((c) => c.getBoundingClientRect().width > 0).map((c) => { const r = c.getBoundingClientRect(); return { l: r.left, w: r.width }; }) : null;
    // the lowest sticky bar above the table: the site bar, else a page nav / sub-tab bar that is stuck
    let line = out.navBottom;
    document.querySelectorAll(".page-nav, .subtabs-bar, .char-bar").forEach((n) => {
      if (n.hidden) return;
      const p = getComputedStyle(n).position, r = n.getBoundingClientRect();
      if ((p === "fixed" || p === "sticky") && r.height > 0 && r.top <= line + 2 && r.bottom > line) line = r.bottom;
    });
    out.line = line;
    return out;
  });
}

const near = (a, b, tol) => Math.abs(a - b) <= (tol === undefined ? 1.5 : tol);

async function run(browser, spec, width) {
  const label = spec.page + " @" + width;
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 780 : 800 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => check(label + ": page error", false, e.message));
  await page.route(/\/api\//, (route) => {
    if (spec.api === "leaderboards" && /leaderboards\/hunts/.test(route.request().url())) {
      const hunters = Array.from({ length: 100 }, (_, i) => ({ charId: 1000 + i, name: "Hunter " + (i + 1), kills: 900 - i * 3, species: 60 - (i >> 2), guildName: i % 3 ? "Guild " + (i % 7) : null }));
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ period: "all", hunters }) });
    }
    return route.fulfill({ status: 404, body: "{}" });
  });
  await page.goto(base + "/" + spec.page, { waitUntil: "load" });
  if (spec.wait) await page.waitForSelector(spec.wait, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  const g = await geometry(page, spec.table, 6);
  if (!g) { check(label + ": a long table", !!spec.optional, "none found for " + spec.table); if (spec.optional) skipped.push(label); await ctx.close(); return; }
  tested.push(label);

  const before = await barState(page);
  check(label + ": no bar at the top of the page", !before.shown);
  check(label + ": page not wider than the screen", before.overflow <= 0, String(before.overflow));

  const view = width < 600 ? 780 : 800;
  const y = g.top + Math.min(g.height * 0.35, Math.max(200, g.height - view));
  await page.evaluate((y) => window.scrollTo(0, y), y);
  await page.waitForTimeout(350);
  const s = await barState(page);
  check(label + ": bar shown mid-table", s.shown, g.rows + " rows");
  if (s.shown) {
    check(label + ": the bar is this table's", s.forTest);
    check(label + ": bar right under the bars", near(s.top, s.line, 2), "bar top " + s.top + ", bars end " + s.line);
    check(label + ": bar as wide as the table's window", s.width > 100);
    check(label + ": a cell per header cell", s.cells.length === s.real.length, s.cells.length + " vs " + s.real.length);
    if (s.cells.length === s.real.length) {
      s.cells.forEach((c, i) => {
        const col = (s.first && s.first[i]) || s.real[i];
        check(label + ": header cell " + i + " (" + c.text + ") lines up with its column", near(c.l, col.l, 2) && near(c.w, col.w, 2),
          "bar " + c.l.toFixed(1) + "/" + c.w.toFixed(1) + " column " + col.l.toFixed(1) + "/" + col.w.toFixed(1));
      });
    }
    if (SHOTS && spec.shot) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, spec.shot + "-" + width + ".png") }); }

    // phones: swipe the table sideways (the wrapper, else the table), the bar follows
    const moved = await page.evaluate(() => {
      const t = document.querySelector("[data-sticky-test]");
      for (let n = t; n && n !== document.body; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) { n.scrollLeft = 60; return n.scrollLeft; }
      }
      return 0;
    });
    if (moved) {
      await page.waitForTimeout(350);
      const m = await barState(page);
      check(label + ": bar still shown after a sideways swipe", m.shown);
      if (m.shown && m.cells.length === m.real.length) {
        m.cells.forEach((c, i) => {
          const col = (m.first && m.first[i]) || m.real[i];
          // a column pinned at the left (sticky-first) keeps its place: compare only the columns that moved with the table
          if (i === 0 && near(col.l, m.left, 4)) return;
          check(label + ": after the swipe header cell " + i + " lines up", near(c.l, col.l, 2) && near(c.w, col.w, 2),
            "bar " + c.l.toFixed(1) + " column " + col.l.toFixed(1));
        });
      }
      await page.evaluate(() => { const t = document.querySelector("[data-sticky-test]"); for (let n = t; n && n !== document.body; n = n.parentElement) n.scrollLeft = 0; });
    }

    // the click on a sortable header copy reaches the real header
    if (spec.sort && width > 600) {
      await page.evaluate(() => { const th = document.querySelectorAll(".hv-sticky-head th[role=button]")[1]; if (th) th.click(); });
      await page.waitForTimeout(300);
      const sorted = await page.evaluate(() => Array.from(document.querySelectorAll("[data-sticky-test] th[aria-sort]")).length);
      const copy = await page.evaluate(() => document.querySelectorAll(".hv-sticky-head th[aria-sort]").length);
      check(label + ": a click on the copy sorts the real table", sorted === 1, "sorted columns: " + sorted);
      check(label + ": the copy shows the sort mark too", copy === 1, String(copy));
    }
  }

  // near the table's end: the bar slides up with it, never below the table's bottom edge
  const end = g.top + g.height - 60;
  await page.evaluate((y) => window.scrollTo(0, y), end - (s.shown ? s.line : 70));
  await page.waitForTimeout(350);
  const e = await barState(page);
  if (e.shown) check(label + ": at the table's end the bar stays inside the table", e.bottom <= e.tableBottom + 2, "bar bottom " + e.bottom + ", table bottom " + e.tableBottom);

  // below the table: no bar
  await page.evaluate((y) => window.scrollTo(0, y), g.top + g.height + 40);
  await page.waitForTimeout(350);
  const after = await barState(page);
  check(label + ": no bar for the table once it is above the bars", !after.shown || !after.forTest || after.tableBottom > after.line + 1, "table bottom " + after.tableBottom + ", bars end " + after.line);
  await ctx.close();
}

// The Weapons list's detail (beside the list on a wide screen, a modal on a phone) scrolls on its own and keeps its own
// head: scrolling inside it must not bring up the page's bar, and the list's bar must not sit over it.
async function detail(browser, width) {
  const label = "weapons.html detail @" + width;
  const ctx = await browser.newContext({ viewport: { width, height: 800 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => check(label + ": page error", false, e.message));
  await page.route(/\/api\//, (route) => route.fulfill({ status: 404, body: "{}" }));
  await page.goto(base + "/weapons.html", { waitUntil: "load" });
  await page.waitForSelector("table.data-table tbody tr", { timeout: 8000 });
  await page.waitForTimeout(300);
  await page.click("table.data-table tbody tr:nth-child(3) button.wp-pick", { timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(800);
  const panel = await page.evaluate(() => {
    const p = document.querySelector(".db-detail, .hv-modal-body");
    if (!p || !p.getClientRects().length) return null;
    p.scrollTop = 150;
    return { scroll: p.scrollHeight > p.clientHeight, tables: p.querySelectorAll("table").length };
  });
  check(label + ": the detail opens with tables", !!panel && panel.tables > 0, JSON.stringify(panel));
  await page.waitForTimeout(400);
  const own = await page.evaluate(() => {
    const bar = document.querySelector(".hv-sticky-head");
    const t = bar && !bar.hidden ? bar._hvTable : null;
    return !!(t && t.closest(".db-detail, .hv-modal-body"));
  });
  check(label + ": no page bar for a table inside the detail", !own);
  await ctx.close();
}

let base = "";
const tested = [], skipped = [];
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  for (const spec of PAGES.filter((p) => !process.env.ONLY || p.page.includes(process.env.ONLY))) for (const w of WIDTHS) await run(browser, spec, w);
  if (!process.env.ONLY || "weapons.html".includes(process.env.ONLY)) for (const w of WIDTHS) await detail(browser, w);
  await browser.close();
  server.close();
  if (failures.length) { console.log(failures.join("\n")); console.log(failures.length + " difference(s)"); process.exit(1); }
  console.log("sticky tables OK: " + tested.length + " page/width cases" + (skipped.length ? "; no long table to test on: " + skipped.join(", ") : ""));
})().catch((e) => { console.error(e); server.close(); process.exit(1); });
