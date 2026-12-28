#!/usr/bin/env node
/* Checks the Armour page (armor.html, js/armor-db.js) and the levels and upgrade trees of the equipment page
   (equipment.html, js/equipment-levels.js) in headless Chromium, and their numbers against the raw data.

   Static: dev/make-levels-data.py --check (data/levels is what the script writes), the files stay small, the Lv7
   defence of the test pieces worked out here from data/armor/rules.json's growth table (hvmhfz_re
   docs/armor-builder.md item 11, written again here, not js/armor-rules.js), each test piece's level-up materials
   read from the live mhfdat.bin with hvmhfz_re's dat_materials.py and its level-up zenny worked out again from the
   same file (mhfo-hd.dll 0x10bab3c0: header slot 0xb8's rate row by the record's +0x1a, times its +0x0c / 100; both
   skipped when that file is not on this machine) and an evolution weapon's Lv100 attack against hvmhfz_re
   data/evo_weapons.tsv.

   At 1280 px and 390 px (touch): the head list fills in, every row has its cells, a row's Def max is the formula's,
   the short rank with its tooltip; the whole list fits without a sideways scroll (every column at 1280 px; on the
   phone only Name, Def max, Slots and Skill points);
   sort by Def max, search, filters and the open piece stay in the address over a reload; a picked piece opens in a
   sticky panel beside the list at 1280 px and in the modal sheet on the phone, the picked row staying where it was,
   with jump links (Stats, Levels, Upgrade tree, Materials) and one level row per level; "Show this piece" in its
   tree opens that piece in the same detail; × or the phone's Back closes it; Back from a piece's own page restores
   the list position; All loads the five slots; equipment.html of an LR piece with branches (Armour Sphere
   level-ups), a G-rank piece and a Zenith piece shows its stats, its levels (materials linked, the zenny of each
   level-up), jump links and its upgrade tree (the piece marked, "Comes from" as a path, each piece's key change as
   a badge, a tap showing its step with the stat changes), the trail Database > Armour (/armor.html?slot=) > the
   piece; a weapon's tree shows attack changes and its trail Database > Weapons (/weapons.html?type=); the biggest
   weapon family (Iron Lance, 80 pieces) starts with its branches 3 steps deep, "+N" unfolds one, "Show the whole
   family" draws all 80, columns per step at 1280 px and an indented list on the phone, "Show this piece" shows it in
   place with the tree still on screen and Back returns; an evolution weapon shows its 100 levels; the Weapons page's
   sticky name column on the phone (opaque cells, the next column after it); no sideways scrolling, the level table
   without a sideways swipe, 40 px touch targets on the phone, no script errors. Screenshots of armor.html with a
   piece open, the big weapon tree and one armour page, desktop and phone, and the Weapons list swiped on the phone,
   in SHOTS (default /root/work/site-armor-db-shots/).

     NODE_PATH=/root/work/pw-tools/node_modules [SHOTS=dir] node dev/check-armor-db.js

   Exit code 0 = all as expected ("armour db OK"). */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const zlib = require("zlib");
const childProcess = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const SHOTS = process.env.SHOTS || "/root/work/site-armor-db-shots";
const RE = process.env.HVMHFZ_RE || "/root/mhfz/hvmhfz_re";
const DAT = process.env.MHFDAT || "/var/lib/sources-auto/work/client/mhfdat.bin";
let failed = 0;
function check(ok, msg) { if (!ok) { failed++; console.log("FAIL " + msg); } }
function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); }

/* ---------- the test pieces ---------- */

const SLOTS = ["head", "chest", "arms", "waist", "legs"];
const armour = {};
SLOTS.forEach(function (s) {
  const doc = readJson("data/armor/" + s + ".json");
  const F = doc.fields;
  armour[s] = new Map(doc.pieces.map(function (r) { const o = {}; F.forEach(function (f, i) { o[f] = r[i]; }); return [o.id, o]; }));
});
const rules = readJson("data/armor/rules.json");
const lists = readJson("data/levels/armour-lists.json");
const listOf = {};
SLOTS.forEach(function (s) { listOf[s] = readJson("data/levels/armour-" + s + ".json").list; });
const names = readJson("data/equipment/head/names.json").names;
const SPHERES = [13057, 13058, 13059, 13060, 13061, 13062, 13063, 13064];

function byName(slot, name) {
  for (const p of armour[slot].values()) if (p.name === name) return p;
  return null;
}
const LR = byName("head", "Bone Helm");               // HR band 1, Armour Sphere level-ups, two branches
const G = byName("head", "Rathalos G Helm");          // G rank
const Z = byName("head", "Hypnoc ZY Helm");           // Zenith
const WEAPON = 1;                                     // Iron Sword: a melee line with branches
const EVO = 4369;                                     // Ophion Sword: an evolution weapon
const BIG = 103;                                      // Iron Lance: the biggest weapon family (80 pieces, 13 steps)
check(LR && G && Z, "test pieces found (Bone Helm, Rathalos G Helm, Hypnoc ZY Helm)");

/* the doc's defence rule: +0x12 as a float32, times the growth row's factor per level above 1, rounded up each step */
function defenceAt(p, level) {
  const f = Math.fround;
  let d = f(p.defence);
  const row = rules.growth.defence[Math.min(p.defGrowth, 31)];
  for (let k = 1; k < level; k++) {
    d = f(f(row[k]) * d);
    if (Math.floor(d) < d) d = f(Math.floor(d) + 1);
  }
  return Math.trunc(d);
}
function slotsAt(p, level) {
  return Math.min(p.maxSlots, rules.growth.slots[Math.min(p.slotGrowth, 15)][Math.min(level, 7) - 1] + p.slots);
}
function steps(slot, p) {
  const li = listOf[slot][p.id];
  return li >= 0 ? lists.lists[li].slice(0, p.maxLevel - 1) : null;
}

/* ---------- static checks ---------- */

const wantZenny = {};
function staticChecks() {
  const r = childProcess.spawnSync("python3", [path.join(ROOT, "dev/make-levels-data.py"), "--check"], { encoding: "utf8" });
  check(r.status === 0, "make-levels-data.py --check: " + (r.stdout + r.stderr).trim());
  const gz = function (rel) { return zlib.gzipSync(fs.readFileSync(path.join(ROOT, rel))).length; };
  check(gz("data/levels/armour-lists.json") < 120000, "data/levels/armour-lists.json over 120 kB gzipped");
  SLOTS.forEach(function (s) { check(gz("data/levels/armour-" + s + ".json") < 20000, "data/levels/armour-" + s + ".json over 20 kB gzipped"); });
  check(gz("data/levels/evo.json") < 10000, "data/levels/evo.json over 10 kB gzipped");
  [LR, G, Z].forEach(function (p) {
    if (!p) return;
    check(p.maxLevel === 7 && steps("head", p) && steps("head", p).length === 6, p.name + ": 7 levels with 6 level-ups");
  });
  check(LR && steps("head", LR).some(function (st) { return st.some(function (m) { return SPHERES.indexOf(m[0]) >= 0; }); }), "Bone Helm's level-ups cost Armour Spheres (our patch)");
  // the level-up materials against the live client file, read by hvmhfz_re's own reader
  if (fs.existsSync(DAT) && fs.existsSync(path.join(RE, "tools/translate/dat_materials.py"))) {
    const py = "import sys,json; sys.path.insert(0, sys.argv[1]); import dat_materials as dm\n" +
      "b = open(sys.argv[2], 'rb').read(); L = dm.lists(b); P = {(k, r): li for k, r, n, li, ml in dm.pieces(b)}\n" +
      "out = {}\n" +
      "for pid in sys.argv[3:]:\n" +
      "    li = P[('head', int(pid))]\n" +
      "    out[pid] = [[[it, q[c]] for it, q, f in L[li] if q[c]] for c in range(1, 7)]\n" +
      "print(json.dumps(out))";
    const ids = [LR, G, Z].filter(Boolean).map(function (p) { return String(p.id); });
    const res = childProcess.spawnSync("python3", ["-I", "-c", py, path.join(RE, "tools/translate"), DAT].concat(ids), { encoding: "utf8" });
    check(res.status === 0, "reading the live mhfdat.bin: " + res.stderr);
    if (res.status === 0) {
      const live = JSON.parse(res.stdout);
      [LR, G, Z].filter(Boolean).forEach(function (p) {
        check(JSON.stringify(steps("head", p)) === JSON.stringify(live[p.id]), p.name + ": level-up materials differ from the live mhfdat.bin");
      });
    }
  } else {
    console.log("note: " + DAT + " not here; level-up materials not compared with the live file");
  }
  // the level-up zenny, worked out again from the live file: mhfo-hd.dll 0x10bab3c0
  if (fs.existsSync(DAT)) {
    const b = fs.readFileSync(DAT);
    const rates = b.readUInt32LE(0xb8), recs = b.readUInt32LE(0x50);
    [LR, G, Z].filter(Boolean).forEach(function (p) {
      const rec = recs + p.id * 0x48, price = b.readUInt32LE(rec + 0x0c), row = Math.min(b[rec + 0x1a], 15);
      wantZenny[p.id] = [];
      for (let col = 1; col < p.maxLevel; col++) {
        const v = b.readUInt16LE(rates + 2 * (row * 7 + col)) * price;   // small enough here: no 32-bit wrap
        wantZenny[p.id].push(Math.trunc(v / 100).toLocaleString("en-US") + " z");
      }
    });
    check(LR && JSON.stringify(wantZenny[LR.id]) === JSON.stringify(["40 z", "80 z", "120 z", "160 z", "320 z", "800 z"]),
      "Bone Helm level-up zenny from the live file: " + (LR && wantZenny[LR.id]));
  }
  // an evolution weapon's Lv100 attack (hvmhfz_re data/evo_weapons.tsv, from the same tables)
  const tsv = path.join(RE, "data/evo_weapons.tsv");
  if (fs.existsSync(tsv)) {
    const evo = readJson("data/levels/evo.json");
    const rows = fs.readFileSync(tsv, "utf8").trim().split("\n").map(function (l) { return l.split("\t"); });
    const head = rows.shift();
    const want = rows.filter(function (r) { return r[0] === "melee" && Number(r[1]) === EVO; })[0];
    const hit = evo.melee[EVO];
    check(want && hit && Number(want[head.indexOf("series")]) === hit[0], "Ophion Sword: evolution series");
    const cls = Number(readJson("data/weapons/sword-and-shield.json").class);
    const st = hit && readJson("data/levels/evo/" + hit[0] + ".json").stats[cls];
    check(st && want && st[99][0] === Number(want[head.indexOf("lv100_attack")]) && st[0][0] === Number(want[head.indexOf("lv1_attack")]),
      "Ophion Sword: Lv1/Lv100 attack " + (st ? st[0][0] + "/" + st[99][0] : "none") + ", evo_weapons.tsv " + (want ? want[6] + "/" + want[7] : "none"));
  }
}

/* ---------- the browser ---------- */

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
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const width of [1280, 390]) {
    const V = width + " px";
    const phone = width < 800;
    const context = await browser.newContext({ viewport: { width: width, height: phone ? 844 : 900 }, hasTouch: phone, isMobile: phone });
    await context.addInitScript(function () { localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() })); });
    await context.route("**/*", function (r) { return r.request().url().startsWith(base) ? r.continue() : r.abort(); });
    const pg = await context.newPage();
    const errors = [];
    pg.on("pageerror", function (e) { errors.push(e.message); });
    pg.on("console", function (m) { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
    const noSideways = async function (what) {
      check(await pg.evaluate(function () { return document.documentElement.scrollWidth <= innerWidth + 1; }), V + ": " + what + " scrolls sideways");
    };
    const params = async function () { return new URL(await pg.evaluate(function () { return HvShare.real(); }), base).searchParams; };
    const cellOf = async function (row, label) {
      return pg.evaluate(function (a) {
        const ths = Array.from(document.querySelectorAll("#ar-head th")).map(function (t) { return t.textContent; });
        const tr = document.querySelectorAll("#ar-body tr")[a.row];
        return tr && tr.cells[ths.indexOf(a.label)] ? tr.cells[ths.indexOf(a.label)].textContent : null;
      }, { row: row, label: label });
    };

    /* armor.html */
    await pg.goto(base + "/armor.html", { waitUntil: "load" });
    await pg.waitForSelector("#ar-body .wp-pick");
    check((await params()).get("slot") === "head", V + ": the head list by default");
    const heads = await pg.$$eval("#ar-head th", function (ths) { return ths.map(function (t) { return t.textContent; }); });
    ["Name", "Rar", "Rank", "Def Lv1", "Def max", "Max Lv", "Slots", "Fire", "Water", "Thunder", "Dragon", "Ice", "Skill points", "Worn by", "Players can get it"]
      .forEach(function (h) { check(heads.indexOf(h) >= 0, V + ": column " + h); });
    const shown = await pg.$$eval("#ar-head th", function (ths) { return ths.filter(function (t) { return t.offsetParent; }).map(function (t) { return t.textContent; }); });
    check(JSON.stringify(shown) === JSON.stringify(phone ? ["Name", "Def max", "Slots", "Skill points"] : heads),
      V + ": columns shown: " + shown.join(", "));
    const fits = async function (what) {
      check(await pg.$$eval(".table-wrap", function (ws) { return ws.every(function (w) { return w.scrollWidth <= w.clientWidth + 1; }); }), V + ": " + what + " scrolls sideways inside its box");
    };
    await fits("the armour list");
    const rows = await pg.$$eval("#ar-body tr", function (trs) { return trs.length; });
    check(rows === 100, V + ": 100 rows a page (" + rows + ")");
    const rank0 = await pg.$eval("#ar-body tr td.ar-rank", function (td) { return [td.textContent, td.title]; });
    check(/^(HR\d+|GR\d+|GSR\d+|None)( GSR\d+)?$/.test(rank0[0]) && /HR|GR|smithy/.test(rank0[1]), V + ": short rank with its tooltip: " + rank0.join(" / "));
    check(await pg.$$eval("#ar-body .gi-unknown", function (n) { return n.length; }) === 0, V + ": every row has its game icon");
    // the first row against the formula
    const firstId = Number((await pg.$eval("#ar-body tr .wp-id", function (a) { return a.textContent; })).slice(1));
    const fp = armour.head.get(firstId);
    check(fp && Number((await cellOf(0, "Def max")).replace(/,/g, "")) === defenceAt(fp, fp.maxLevel), V + ": first row's Def max is the formula's");
    // sort, search, filters, reload
    await pg.click('#ar-head button:text-is("Def max")');
    const d1 = Number((await cellOf(0, "Def max")).replace(/,/g, "")), d2 = Number((await cellOf(1, "Def max")).replace(/,/g, ""));
    check(d1 >= d2 && (await params()).get("sort") === "defMax" && (await params()).get("dir") === "desc", V + ": sort by Def max, best first, in the address");
    await pg.fill("#ar-search", "rathalos");
    await pg.selectOption("#ar-rank", "g");
    await pg.waitForFunction(function () { return new URL(HvShare.real(), location.origin).searchParams.get("rank") === "g"; });
    const names1 = await pg.$$eval("#ar-body .wp-pick", function (b) { return b.map(function (x) { return x.textContent; }); });
    check(names1.length > 0 && names1.every(function (n) { return /rathalos/i.test(n); }), V + ": search and rank filter: " + names1.slice(0, 3).join(", "));
    const pickBtn = pg.locator('#ar-body .wp-pick:text-is("Rathalos G Helm")');
    await pickBtn.scrollIntoViewIfNeeded().catch(function () {});
    const pickTop = await pickBtn.evaluate(function (b) { return Math.round(b.getBoundingClientRect().top); }).catch(function () { return null; });
    await pickBtn.click().catch(function () { check(false, V + ": Rathalos G Helm in the G-rank Rathalos rows"); });
    await pg.waitForSelector("#pd-levels .lv-table");
    // the piece opens beside the list (a sticky panel) at 1280 px, in the modal sheet on the phone; the list stays put
    const where = await pg.evaluate(function () {
      const d = document.getElementById("ar-detail");
      return { inModal: !!d.closest("dialog[open]"), split: document.getElementById("ar-split").classList.contains("has-detail"), pos: getComputedStyle(d).position };
    });
    check(phone ? where.inModal && !where.split : where.split && !where.inModal && where.pos === "sticky", V + ": the piece opens " + (phone ? "in the sheet" : "beside the list") + ": " + JSON.stringify(where));
    const pickAfter = await pg.$eval("#ar-body tr.is-picked .wp-pick", function (b) { return Math.round(b.getBoundingClientRect().top); });
    check(pickTop !== null && Math.abs(pickAfter - pickTop) <= 3, V + ": the picked row stays where it was (" + pickTop + " -> " + pickAfter + ")");
    const arJumps = await pg.$$eval("#ar-detail .eq-jump li:not([hidden])", function (l) { return l.map(function (x) { return x.textContent; }); });
    check(JSON.stringify(arJumps) === JSON.stringify(["Stats", "Levels", "Upgrade tree", "Materials"]), V + ": the detail's jump links: " + arJumps);
    check((await params()).get("a") === String(G.id), V + ": the open piece in the address (a=" + (await params()).get("a") + ")");
    await pg.reload({ waitUntil: "load" });
    await pg.waitForSelector("#pd-levels .lv-table");
    check(await pg.inputValue("#ar-search") === "rathalos" && await pg.inputValue("#ar-rank") === "g" && (await params()).get("sort") === "defMax",
      V + ": a reload keeps the search, filter and sort");
    const lvRows = await pg.$$eval("#pd-levels .lv-table tbody tr", function (t) { return t.map(function (r) { return Array.from(r.cells).map(function (c) { return c.textContent; }); }); });
    check(lvRows.length === 7 && Number(lvRows[6][1].replace(/,/g, "")) === defenceAt(G, 7) && Number(lvRows[0][1].replace(/,/g, "")) === defenceAt(G, 1),
      V + ": Rathalos G Helm: 7 level rows, Lv1 " + defenceAt(G, 1) + " and Lv7 " + defenceAt(G, 7) + " defence (" + (lvRows[6] || [])[1] + ")");
    check(lvRows.length === 7 && Number(lvRows[6][2]) === slotsAt(G, 7), V + ": Rathalos G Helm: Lv7 slots");
    check(await pg.$eval("#ar-full", function (a) { return a.getAttribute("href"); }) === "/equipment.html?slot=head&id=" + G.id, V + ": the detail links its page");
    check(await pg.$$eval("#ar-body tr .wp-id", function (as) { return as.every(function (a) { return /^\/equipment\.html\?slot=head&id=\d+$/.test(a.getAttribute("href")); }); }), V + ": every row links its page");
    await noSideways("armor.html");
    await fits("the list and the level table");
    if (phone) {
      const small = await pg.$$eval(".armor-page .chip, #ar-head .wp-sort, #ar-body .wp-pick", function (ns) {
        return ns.filter(function (n) { return n.getBoundingClientRect().height < 40 && n.offsetParent; }).map(function (n) { return n.textContent; });
      });
      check(small.length === 0, V + ": touch targets under 40 px: " + small.slice(0, 5).join(", "));
    }
    // the default list (obtainable only) with Bone Helm open, for the screenshots; a piece of its tree ("Show this
    // piece") opens in the same panel and the address follows; closing it (× or the phone's Back) drops a=
    await pg.goto(base + "/armor.html?slot=head&a=" + LR.id, { waitUntil: "load" });
    await pg.waitForSelector("#pd-levels .lv-table");
    await pg.waitForSelector("#pd-tree .eq-grid");
    await pg.screenshot({ path: path.join(SHOTS, "armor-" + (phone ? "phone-detail" : "desktop") + ".png") });
    await pg.click("#pd-tree .eq-n:not(:has(.is-here)) .eq-n-toggle");
    await pg.click("#pd-tree .eq-n-open");
    await pg.waitForFunction(function (id) { return new URL(HvShare.real(), location.origin).searchParams.get("a") !== String(id); }, LR.id);
    await pg.waitForSelector("#pd-tree .eq-grid");
    const nextA = Number((await params()).get("a"));
    check(names[nextA] && names[nextA][2] === LR.id && await pg.textContent("#ar-detail-h") === names[nextA][0]
      && /Bone Helm/.test(await pg.textContent("#pd-tree .eq-from")), V + ": Show this piece opens " + (names[nextA] || [])[0] + " in the same detail, Bone Helm in its Comes from");
    if (phone) await pg.goBack(); else await pg.click("#ar-detail .db-detail-x");
    await pg.waitForFunction(function () { return !new URL(HvShare.real(), location.origin).searchParams.has("a") && !document.querySelector("dialog[open]"); });
    check(await pg.isHidden("#ar-detail"), V + ": closing the piece hides it and drops a=");
    if (phone) {   // the list: its four phone columns, nothing to swipe
      await pg.$eval("#ar-head", function (h) { window.scrollTo(0, h.getBoundingClientRect().top + scrollY - 70); });
      await pg.waitForTimeout(150);
      await pg.screenshot({ path: path.join(SHOTS, "armor-phone.png") });
    }
    // Back from a piece's own page: the list where it was
    // at once: the site scrolls smoothly, and on a busy machine that began only after the page had been taken for settled
    await pg.evaluate(function () { window.scrollTo({ top: 2000, behavior: "instant" }); });
    // let the layout settle (a closed panel widens the list): the position kept is the one the page ends at
    await pg.waitForFunction(function () { const y = scrollY, w = window.__lastY; window.__lastY = y; return w === y; }, null, { polling: 400, timeout: 5000 }).catch(function () {});
    const listY = Math.round(await pg.evaluate(function () { return scrollY; }));
    const rowAt = function () { return pg.evaluate(function () { const n = document.elementFromPoint(innerWidth / 2, 300), tr = n && n.closest("#ar-body tr"); return tr ? tr.querySelector(".wp-pick").textContent : null; }); };
    const rowBefore = await rowAt();
    await pg.goto(base + "/equipment.html?slot=head&id=" + LR.id, { waitUntil: "load" });
    await pg.goBack({ waitUntil: "load" });
    await pg.waitForSelector("#ar-body .wp-pick");
    await pg.waitForTimeout(4200);
    const rowBack = await rowAt();
    check(listY > 1000 && rowBefore && rowBack === rowBefore && Math.abs(await pg.evaluate(function () { return scrollY; }) - listY) < 40, V + ": Back from a piece's page shows the list where it was (" + rowBefore + " at the same place, y " + listY + "): " + rowBack + ", y " + await pg.evaluate(function () { return scrollY; }));
    await pg.click('#ar-slots .chip:text-is("All")');
    await pg.waitForFunction(function () { return /pieces/.test(document.getElementById("ar-count").textContent) && new URL(HvShare.real(), location.origin).searchParams.get("slot") === "all"; });
    const total = SLOTS.reduce(function (n, s) { return n + armour[s].size; }, 0);
    check(await pg.textContent("#ar-count") === total.toLocaleString("en-US") + " pieces", V + ": All lists every piece (" + await pg.textContent("#ar-count") + ")");
    check(heads.length + 1 === (await pg.$$eval("#ar-head th", function (t) { return t.length; })), V + ": All adds the Slot column");
    await fits("the All list");

    /* equipment.html: the LR piece with its branches */
    await pg.goto(base + "/equipment.html?slot=head&id=" + LR.id, { waitUntil: "load" });
    await pg.waitForSelector("#levels .lv-table");
    await pg.waitForSelector("#tree .eq-grid");
    const lr = await pg.$$eval("#levels .lv-table tbody tr", function (t) { return t.map(function (r) { return Array.from(r.cells).map(function (c) { return c.textContent; }); }); });
    check(lr.length === 7 && Number(lr[6][1].replace(/,/g, "")) === defenceAt(LR, 7), V + ": Bone Helm Lv7 defence " + defenceAt(LR, 7) + " (" + (lr[6] || [])[1] + ")");
    if (wantZenny[LR.id]) check(JSON.stringify(lr.slice(1).map(function (r) { return r[4]; })) === JSON.stringify(wantZenny[LR.id]),
      V + ": Bone Helm level-up zenny " + lr.slice(1).map(function (r) { return r[4]; }).join(", ") + " want " + wantZenny[LR.id].join(", "));
    const crumbs = async function () {
      return pg.$$eval("nav.breadcrumbs li", function (lis) { return lis.map(function (li) { const a = li.querySelector("a"); return li.textContent.trim() + (a ? " " + a.getAttribute("href") : ""); }); });
    };
    const lrCrumbs = await crumbs();
    check(JSON.stringify(lrCrumbs) === JSON.stringify(["Home /", "Database /database.html", "Armour /armor.html?slot=head", "Bone Helm"]), V + ": Bone Helm's trail: " + lrCrumbs.join(" > "));
    const lrSteps = steps("head", LR);
    const lvLinks = await pg.$$eval("#levels .lv-table tbody tr", function (t) {
      return t.map(function (r) { return Array.from(r.querySelectorAll(".src-mat")).map(function (a) { return a.getAttribute("href") + " " + a.textContent; }); });
    });
    lrSteps.forEach(function (st, i) {
      const want = st.map(function (m) { return "/item.html?id=" + m[0] + " x" + m[1]; });
      const got = (lvLinks[i + 1] || []).map(function (s) { return s.replace(/ .* x/, " x"); });
      check(JSON.stringify(got) === JSON.stringify(want), V + ": Bone Helm Lv" + (i + 1) + "->" + (i + 2) + " materials " + got.join(", ") + " want " + want.join(", "));
    });
    const jumpTo = await pg.$$eval(".eq-jump li:not([hidden]) a", function (l) { return l.map(function (x) { return x.getAttribute("href"); }); });
    check(JSON.stringify(jumpTo) === JSON.stringify(["#stats", "#levels", "#tree", "#materials"]), V + ": equipment.html jump links: " + jumpTo);
    // every piece of the tree opened (a tap shows its step: materials, zenny, stat changes)
    const openAll = async function () {
      const n = await pg.$$eval("#tree .eq-n-toggle[aria-expanded=false]", function (b) { b.forEach(function (x) { x.click(); }); return b.length; });
      return n;
    };
    await openAll();
    const tree = await pg.$$eval("#tree .eq-n", function (ns) { return ns.map(function (n) { return { here: !!n.querySelector(".eq-n-card.is-here"), name: n.querySelector(".eq-n-name").textContent, badge: (n.querySelector(".eq-badge") || {}).textContent || "" }; }); });
    const kids = names.map(function (n, i) { return n && n[2] === LR.id ? i : 0; }).filter(Boolean);
    check(tree.length >= 1 + kids.length && tree.filter(function (n) { return n.here; }).length === 1 && tree.filter(function (n) { return n.here; })[0].name === "Bone Helm",
      V + ": Bone Helm's tree: " + tree.length + " pieces, the piece marked, its " + kids.length + " branches");
    check(tree.some(function (n) { return /^\+\d+ def$/.test(n.badge); }), V + ": the pieces carry their key change as a badge: " + tree.map(function (n) { return n.badge; }).filter(Boolean).slice(0, 3));
    const deltas = await pg.$$eval("#tree .eq-delta", function (d) { return d.map(function (x) { return x.textContent; }); });
    check(deltas.length >= kids.length && deltas.some(function (d) { return /Defence \+\d+/.test(d); }), V + ": the steps show stat changes: " + deltas.slice(0, 2).join(" | "));
    check(await pg.$$eval("#tree .eq-node-step .src-mat", function (a) { return a.length; }) > 0, V + ": the steps list their materials");
    check(await pg.$$eval("#tree .eq-n .gi-unknown", function (n) { return n.length; }) === 0, V + ": the tree's pieces have their icons");
    check(/Fire|Water|Thunder|Dragon|Ice/.test(await pg.textContent("#stats")) && /Skill points/.test(await pg.textContent("#stats")), V + ": the stats panel");
    await noSideways("equipment.html (Bone Helm)");
    await fits("equipment.html's level table (Bone Helm)");
    await pg.screenshot({ path: path.join(SHOTS, "armour-detail-" + (phone ? "phone" : "desktop") + ".png"), fullPage: true });

    /* a G-rank and a Zenith piece */
    for (const p of [G, Z]) {
      await pg.goto(base + "/equipment.html?slot=head&id=" + p.id, { waitUntil: "load" });
      await pg.waitForSelector("#levels .lv-table");
      await pg.waitForSelector("#tree .eq-grid");
      const t = await pg.$$eval("#levels .lv-table tbody tr", function (r) { return r.map(function (x) { return x.cells[1].textContent; }); });
      check(t.length === 7 && Number(t[6].replace(/,/g, "")) === defenceAt(p, 7), V + ": " + p.name + " Lv7 defence " + defenceAt(p, 7) + " (" + t[6] + ")");
      check(await pg.$$eval("#tree .eq-n-card.is-here", function (n) { return n.length; }) === 1, V + ": " + p.name + " marked in its tree");
      if (p === Z) check(/Comes from/.test(await pg.textContent("#tree .eq-from")) && await pg.isVisible("#tree .eq-from"), V + ": " + p.name + ": where it comes from, as a path above the tree");
      const mats = await pg.$$eval("#levels .lv-table tbody tr:nth-child(2) .src-mat", function (a) { return a.map(function (x) { return x.getAttribute("href"); }); });
      check(JSON.stringify(mats) === JSON.stringify(steps("head", p)[0].map(function (m) { return "/item.html?id=" + m[0]; })), V + ": " + p.name + " Lv1->2 materials");
      const z = await pg.$$eval("#levels .lv-table tbody tr", function (r) { return r.slice(1).map(function (x) { return x.cells[4].textContent; }); });
      if (wantZenny[p.id]) check(JSON.stringify(z) === JSON.stringify(wantZenny[p.id]), V + ": " + p.name + " level-up zenny " + z.join(", ") + " want " + wantZenny[p.id].join(", "));
      await noSideways("equipment.html (" + p.name + ")");
    }

    /* a weapon's tree and an evolution weapon */
    await pg.goto(base + "/equipment.html?slot=melee&id=" + WEAPON, { waitUntil: "load" });
    await pg.waitForSelector("#tree .eq-grid");
    await openAll();
    const wd = await pg.$$eval("#tree .eq-delta", function (d) { return d.map(function (x) { return x.textContent; }); });
    check(wd.length > 0 && wd.some(function (d) { return /Attack \+\d+ \(true \+\d+\)/.test(d); }), V + ": Iron Sword's tree shows attack changes: " + wd.slice(0, 2).join(" | "));
    check(/Attack \d+ \(true \d+\)/.test(await pg.textContent("#stats")), V + ": weapon stats");
    check(await pg.$eval("#levels", function (s) { return s.hidden; }), V + ": no levels for an ordinary weapon");
    const wType = readJson("data/weapons/ids.json");
    const wSlug = wType.types[wType.melee.charCodeAt(WEAPON) - 97];
    const wCrumbs = await crumbs();
    check(JSON.stringify(wCrumbs.slice(1, 3)) === JSON.stringify(["Database /database.html", "Weapons /weapons.html?type=" + wSlug]) && wCrumbs.length === 4,
      V + ": Iron Sword's trail: " + wCrumbs.join(" > "));
    await noSideways("equipment.html (Iron Sword)");
    /* a big weapon family (Iron Lance, 80 pieces): its branches 3 steps deep, deeper ones behind "+N", the whole family
       on request; left to right in columns on a wide screen, an indented list on the phone; Show this piece in place */
    await pg.goto(base + "/equipment.html?slot=melee&id=" + BIG, { waitUntil: "load" });
    await pg.waitForSelector("#tree .eq-grid");
    const focus = await pg.$$eval("#tree .eq-n", function (n) { return n.length; });
    const plus = await pg.$$eval("#tree .eq-n-more", function (b) { return b.map(function (x) { return x.textContent; }); });
    check(focus > 3 && focus < 40 && plus.length > 0, V + ": Iron Lance's tree starts with " + focus + " pieces and " + plus.length + " folded branches (" + plus.slice(0, 3) + ")");
    const display = await pg.$eval("#tree .eq-grid", function (g) { return getComputedStyle(g).display; });
    check(display === (phone ? "block" : "grid"), V + ": the tree is " + (phone ? "an indented list" : "in columns per step") + " (" + display + ")");
    await pg.click("#tree .eq-n-more");
    check(await pg.$$eval("#tree .eq-n", function (n) { return n.length; }) > focus, V + ": +N unfolds a branch");
    await pg.click("#tree .eq-whole");
    check(await pg.$$eval("#tree .eq-n", function (n) { return n.length; }) === 80 && /whole family: 80 pieces/.test(await pg.textContent("#tree .eq-tree-note")), V + ": Show the whole family draws all 80");
    await pg.screenshot({ path: path.join(SHOTS, "weapon-tree-" + (phone ? "phone" : "desktop") + ".png"), fullPage: true });
    await pg.click("#tree .eq-whole");
    const firstKid = readJson("data/equipment/melee/names.json").names.map(function (n, i) { return n && n[2] === BIG ? i : 0; }).filter(Boolean)[0];
    await pg.click('#tree .eq-n[data-id="' + firstKid + '"] .eq-n-toggle');
    await pg.click('#tree .eq-n[data-id="' + firstKid + '"] .eq-n-open');
    await pg.waitForFunction(function (k) { return new URL(HvShare.real(), location.origin).searchParams.get("id") === String(k); }, firstKid);
    await pg.waitForSelector("#tree .eq-n-card.is-here");
    const hereOn = await pg.$eval("#tree .eq-n-card.is-here", function (c) { const r = c.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; });
    check(hereOn && /Iron Lance/.test(await pg.textContent("#tree .eq-from")), V + ": Show this piece shows it in place, the tree still on screen around it");
    await pg.goBack();
    await pg.waitForFunction(function (b) {
      const here = document.querySelector("#tree .eq-n-card.is-here .eq-n-name");
      return new URL(HvShare.real(), location.origin).searchParams.get("id") === String(b) && here && here.textContent === "Iron Lance";
    }, BIG, { timeout: 8000 }).catch(function () {});
    check(await pg.$eval("#tree .eq-n-card.is-here .eq-n-name", function (n) { return n.textContent; }) === "Iron Lance", V + ": Back shows Iron Lance again");
    await noSideways("equipment.html (Iron Lance)");
    await pg.goto(base + "/equipment.html?slot=melee&id=" + EVO, { waitUntil: "load" });
    await pg.waitForSelector("#levels .lv-table");
    const ev = await pg.$$eval("#levels .lv-table tbody tr", function (r) { return r.map(function (x) { return !x.hidden; }); });
    check(ev.length === 100 && ev.filter(Boolean).length === 19, V + ": Ophion Sword: 100 levels, 19 shown at first (" + ev.filter(Boolean).length + ")");
    await pg.click('#levels button:text-is("Show all 100 levels")');
    check(await pg.$$eval("#levels .lv-table tbody tr", function (r) { return r.every(function (x) { return !x.hidden; }); }), V + ": Show all shows the 100 levels");
    await noSideways("equipment.html (Ophion Sword)");

    /* the Weapons page's list on the phone: its name column sticks, each sticky cell opaque, the next column after it */
    if (phone) {
      await pg.goto(base + "/weapons.html?type=great-sword&w=1", { waitUntil: "load" });
      await pg.waitForSelector("table.sticky-first tbody tr td .wp-pick");
      const st = await pg.evaluate(function () {
        const t = document.querySelector("table.sticky-first");
        return Array.from(t.tBodies[0].rows).slice(0, 8).map(function (tr) {
          const c = tr.cells[0], bg = getComputedStyle(c).backgroundColor;
          const opaque = /^rgb\(/.test(bg) || /^rgba\(.*,\s*1\)$/.test(bg);
          return { opaque: opaque, sticky: getComputedStyle(c).position === "sticky", after: tr.cells[1].getBoundingClientRect().left >= c.getBoundingClientRect().right - 0.5, picked: tr.classList.contains("is-picked") };
        });
      });
      check(st.length > 0 && st.every(function (r) { return r.opaque && r.sticky && r.after; }) && st.some(function (r) { return r.picked; }),
        V + ": Weapons page: sticky name cells opaque (the picked row too) and the next column after them: " + JSON.stringify(st.filter(function (r) { return !(r.opaque && r.sticky && r.after); })));
      await pg.keyboard.press("Escape");   // the weapon's sheet
      await pg.waitForFunction(function () { return !document.querySelector("dialog[open]"); });
      await pg.$eval("table.sticky-first", function (t) {
        document.documentElement.style.scrollBehavior = "auto";
        window.scrollTo(0, t.getBoundingClientRect().top + scrollY - 70);
        t.closest(".table-wrap").scrollLeft = 160;
      });
      await pg.waitForTimeout(150);
      await pg.screenshot({ path: path.join(SHOTS, "weapons-phone-swiped.png") });
    }

    check(errors.length === 0, V + ": script errors: " + errors.slice(0, 3).join(" | "));
    await context.close();
  }
  await browser.close();
  srv.close();
}

staticChecks();
let chromium;
try { chromium = require("playwright").chromium; } catch (e) { console.log("FAIL playwright missing: NODE_PATH=/root/work/pw-tools/node_modules"); process.exit(1); }
run(chromium).then(function () {
  if (failed) { console.log(failed + " problem(s)"); process.exit(1); }
  console.log("armour db OK; screenshots in " + SHOTS);
}).catch(function (e) { console.log("FAIL " + (e && e.stack || e)); process.exit(1); });
