#!/usr/bin/env node
/* Checks the Damage calculator page (damage.html, js/damage.js) and the Set builder's handoff to it
   (js/set-builder.js, js/damage-skills.js).

   Under node: js/damage-skills.js turns a set's skill names into the calculator's settings (Critical Eye level,
   Charge Attack Up, Adrenaline+2 / Worry, Starving Wolf+2, Fencing+2, the type's weapon technique), Ceaseless to set by
   hand, the damage skills it does not model as "not counted", and leaves other skills out.

   In headless Chromium at 1280 px and 390 px (touch):
   - the same damage as before the move: each case of dev/damage-before.json (the numbers the calculator on
     weapons.html showed for three weapons, read from that page before it moved) set on /damage.html gives the same
     summary line and the same No crit / Crit / Expected per move record; the settings go into the address and a
     reload of that address gives the same summary;
   - the weapon picker: "Choose a weapon" opens the shared modal (a full-screen sheet on the phone) with the 11
     blademaster type chips, the focus in its search box; a type chip, a search and Enter pick the weapon (the card
     and the address follow, the modal closes); rarity and element filters narrow the list, "Show more" adds rows;
   - Rathian's game hitzones: grouped by rank, G rank head (cut 50) first, Low rank head 70; red sharpness says no
     crits; a gunner type hides the form and says why;
   - the Set builder: a set with Critical Eye +3, Fencing+2 and Attack Up Large shows a "Damage" button on its weapon
     card; it opens /damage.html with the weapon and those two skills filled in, "From your set" lists them and
     Attack Up Large as not counted yet, and "Back to your set" returns to the same set;
   - the Tools menu and the Database page link /damage.html; no sideways scrolling; no script errors.
   Screenshots (SHOTS, default /root/work/site-db-ux-shots/): damage-picker-<w>.png, damage-from-set-<w>.png,
   set-builder-damage-<w>.png.

     NODE_PATH=/root/work/pw-tools/node_modules [SHOTS=dir] node dev/check-damage.js

   Exit code 0 = all as expected ("damage OK"). */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
const SHOTS = process.env.SHOTS || "/root/work/site-db-ux-shots";
const Skills = require(path.join(ROOT, "js/damage-skills.js"));
const before = JSON.parse(fs.readFileSync(path.join(ROOT, "dev/damage-before.json"), "utf8"));
let failed = 0;
function check(ok, msg) { if (!ok) { failed++; console.log("FAIL " + msg); } }

/* ---------- the skill mapping ---------- */
{
  const gs = JSON.parse(fs.readFileSync(path.join(ROOT, "data/weapons/great-sword.json"), "utf8")).tech;
  const r = Skills.fromSkills(["Critical Eye +3", "Fencing+2", "Attack Up Large", "Ceaseless", "GS Tech (Kaiden)", "Worry",
    "Adrenaline+2", "Charge Attack Up+1", "Starving Wolf+2", "Defense+20", "Fire Sword+2", "LS【Blade God】", "C. Conversion Up+1"], gs);
  check(JSON.stringify(r.params) === JSON.stringify({ eye: 3, fence: 1, tech: 3, mult: "adr", charge: 1, wolf: 1 }),
    "skills: the modelled skills become settings: " + JSON.stringify(r.params));
  check(JSON.stringify(r.byHand) === JSON.stringify(["Ceaseless"]), "skills: Ceaseless is set by hand: " + r.byHand);
  check(JSON.stringify(r.notCounted) === JSON.stringify(["Attack Up Large", "Fire Sword+2", "LS【Blade God】", "C. Conversion Up+1"]),
    "skills: damage skills not modelled are listed: " + r.notCounted);
  check(r.counted.indexOf("Defense+20") < 0 && r.notCounted.indexOf("Defense+20") < 0, "skills: a defence skill is left out");
  check(Skills.query(r) === "eye=3&charge=1&mult=adr&wolf=1&fence=1&tech=3", "skills: the address part: " + Skills.query(r));
  check(Skills.fromSkills(["Worry"], []).params.mult === "worry", "skills: Worry alone");
}

/* ---------- the page ---------- */
let chromium = null;
try { chromium = require("playwright").chromium; } catch (e) { /* no browser part */ }

function serve() {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
    ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml" };
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      const file = path.join(ROOT, p === "/" ? "index.html" : p);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    }).listen(0, "127.0.0.1", function () { resolve(srv); });
  });
}

// The test set: per slot the obtainable blademaster piece with the most Expert, Fencing and Attack points (picked
// from data/armor once, 14 Dec 2026): Critical Eye +3, Fencing+2, Attack Up Large; Rusty Claymore (Long Sword 372).
const SET = { v: 1, data: "v1.29", weapon: [7, 372, [], []], cuffs: [],
  armour: [["head", 14385, 7, []], ["chest", 9908, 7, []], ["arms", 10081, 7, []], ["waist", 10303, 7, []], ["legs", 11892, 7, []]] };

async function pageChecks() {
  const srv = await serve();
  const base = "http://127.0.0.1:" + srv.address().port;
  const browser = await chromium.launch();
  fs.mkdirSync(SHOTS, { recursive: true });
  try {
    for (const view of [{ name: "1280", width: 1280, height: 900 }, { name: "390", width: 390, height: 844, touch: true }]) {
      const V = view.name;
      const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, isMobile: !!view.touch, hasTouch: !!view.touch });
      await ctx.addInitScript(function () { localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() })); });
      const pg = await ctx.newPage();
      const errors = [];
      pg.on("pageerror", function (e) { errors.push(e.message); });
      pg.on("console", function (m) { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
      await pg.route(/\/api\/|api\.hvmhfz\.eclipseforge\.xyz/, function (r) { r.abort(); });

      // the same numbers as weapons.html showed before the move
      for (const c of before.cases) {
        await pg.goto(base + "/damage.html?type=" + c.type + "&w=" + c.w, { waitUntil: "load" });
        await pg.waitForSelector("#calc-body tr");
        await pg.selectOption("#c-style", c.style);
        await pg.selectOption("#c-crit-eye", c.critEye);
        await pg.selectOption("#c-ceaseless", c.ceaseless);
        await pg.selectOption("#c-charge", c.charge);
        await pg.selectOption("#c-tech", c.tech);
        await pg.selectOption("#c-mult", c.mult);
        await pg.setChecked("#c-wolf", c.wolf);
        await pg.setChecked("#c-fencing", c.fencing);
        if (c.monster) {
          await pg.waitForFunction(function (m) { return !!document.querySelector('#c-monster option[value="' + m + '"]'); }, c.monster);
          await pg.selectOption("#c-monster", c.monster);
          await pg.waitForFunction(function () { return !document.getElementById("c-part-wrap").hidden; });
          await pg.selectOption("#c-part", c.part);
        }
        check(await pg.inputValue("#c-attack") === c.attack && await pg.inputValue("#c-affinity") === c.affinity && await pg.inputValue("#c-sharp") === c.sharp
          && await pg.inputValue("#c-element") === c.element && await pg.inputValue("#c-zone") === c.zone && await pg.inputValue("#c-type") === c.damageType,
          V + " " + c.type + " #" + c.w + ": the weapon and preset fill in the same numbers as before");
        const got = await pg.evaluate(function () {
          return { summary: document.getElementById("calc-summary").textContent, rows: Array.prototype.map.call(document.querySelectorAll("#calc-body tr"), function (r) {
            const id = r.querySelector(".mv-id");
            return { move: id ? id.textContent : null, cells: Array.prototype.slice.call(r.cells, 4).map(function (x) { return x.textContent; }) };
          }) };
        });
        check(got.summary === c.summary, V + " " + c.type + ": summary as before: " + got.summary);
        c.rows.forEach(function (r) {
          const g = got.rows.filter(function (x) { return x.move === r.move; })[0];
          check(g && g.cells[0] === r.nonCrit && g.cells[1] === r.crit && g.cells[2] === r.expected,
            V + " " + c.type + " " + r.move + ": " + JSON.stringify(g && g.cells) + " = before " + JSON.stringify([r.nonCrit, r.crit, r.expected]));
        });
        // the address holds it all; a reload of it gives the same
        const url = pg.url();
        await pg.goto(url, { waitUntil: "load" });
        await pg.waitForFunction(function (s) { return document.getElementById("calc-summary").textContent === s; }, c.summary, { timeout: 8000 }).catch(function () {});
        check(await pg.textContent("#calc-summary") === c.summary, V + " " + c.type + ": the address " + url.replace(base, "") + " gives the same summary");
      }

      // the weapon picker
      await pg.goto(base + "/damage.html", { waitUntil: "load" });
      await pg.waitForSelector("#calc-body tr");
      await pg.click("#dmg-pick");
      await pg.waitForSelector("#dmg-picker[open] .dmg-pick-row");
      const chips = await pg.$$eval("#dmg-pick-types .chip", function (c) { return c.map(function (x) { return x.textContent; }); });
      check(chips.length === 11 && chips.indexOf("Bow") < 0 && chips.indexOf("Long Sword") >= 0, V + ": the picker offers the 11 blademaster types: " + chips);
      check(await pg.evaluate(function () { return document.activeElement && document.activeElement.id; }) === "dmg-pick-q", V + ": the picker opens with the focus in its search");
      const box = await pg.$eval("#dmg-picker", function (d) { const r = d.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
      if (view.touch) check(box[0] >= view.width - 1 && box[1] >= view.height - 1, V + ": the picker is a full-screen sheet: " + box);
      const all = await pg.$$eval("#dmg-pick-list .dmg-pick-row", function (r) { return r.length; });
      check(all === 60 && await pg.isVisible(".dmg-pick-more"), V + ": the list shows 60 rows and Show more: " + all);
      await pg.click(".dmg-pick-more");
      check(await pg.$$eval("#dmg-pick-list .dmg-pick-row", function (r) { return r.length; }) === 120, V + ": Show more adds 60 rows");
      await pg.click('#dmg-pick-types .chip:text-is("Long Sword")');
      await pg.waitForFunction(function () { return /Long Sword/.test(document.querySelector(".dmg-pick-count").textContent); });
      await pg.selectOption("#dmg-pick-elem", "Fire");
      check(await pg.$$eval("#dmg-pick-list .dmg-pick-elem", function (e) { return e.length > 0 && e.every(function (x) { return /Fire/.test(x.textContent); }); }), V + ": the element filter keeps Fire weapons");
      await pg.selectOption("#dmg-pick-elem", "");
      await pg.selectOption("#dmg-pick-sort", "attack");
      const atk = await pg.$$eval("#dmg-pick-list .dmg-pick-atk", function (e) { return e.slice(0, 3).map(function (x) { return parseInt(x.textContent, 10); }); });
      check(atk[0] >= atk[1] && atk[1] >= atk[2], V + ": sort by attack: " + atk);
      await pg.selectOption("#dmg-pick-sort", "");
      await pg.fill("#dmg-pick-q", "rusty");
      check(await pg.$$eval("#dmg-pick-list .dmg-pick-row", function (r) { return r.length === 1 && /Rusty Claymore/.test(r[0].textContent) && !!r[0].querySelector(".sharp-bar"); }),
        V + ": a search finds Rusty Claymore with its sharpness bar");
      if (view.name) await pg.screenshot({ path: path.join(SHOTS, "damage-picker-" + V + ".png") });
      await pg.keyboard.press("Enter");
      await pg.waitForFunction(function () { return !document.querySelector("dialog[open]") && /w=372/.test(location.search); });
      check(/Rusty Claymore/.test(await pg.textContent("#calc-weapon-note")) && await pg.inputValue("#c-attack") === "160" && /type=long-sword/.test(pg.url()),
        V + ": Enter picks the first row: the card, the numbers and the address follow: " + pg.url().replace(base, ""));
      check(await pg.evaluate(function () { return document.activeElement && document.activeElement.id; }) === "dmg-pick", V + ": the focus goes back to Choose a weapon");

      // Rathian's game hitzones, red sharpness, a gunner type
      const gameRathian = JSON.parse(fs.readFileSync(path.join(ROOT, "data/monsters/game/1.json"), "utf8"));
      await pg.waitForFunction(function () { return !!document.querySelector('#c-monster option[value="g:1"]'); });
      await pg.selectOption("#c-monster", "g:1");
      await pg.waitForFunction(function () { return !document.getElementById("c-part-wrap").hidden; });
      const groups = await pg.$$eval("#c-part optgroup", function (g) { return g.map(function (x) { return x.label; }); });
      check(JSON.stringify(groups) === JSON.stringify(gameRathian.ranks.map(function (r) { return r.label; })), V + ": Rathian's parts grouped by the game's ranks: " + groups);
      check(await pg.inputValue("#c-zone") === "50" && /game's data: Rathian, G rank/.test(await pg.textContent("#c-zone-note")), V + ": Rathian starts on G rank head, cut 50");
      await pg.selectOption("#c-part", { label: "Head" });
      check(await pg.inputValue("#c-zone") === "70" && new URL(pg.url()).searchParams.get("mon") === "g:1", V + ": Low rank head cut 70, the monster in the address");
      await pg.selectOption("#c-sharp", "0");
      await pg.fill("#c-affinity", "100");
      check(/no crits below green/.test(await pg.textContent("#calc-summary")), V + ": red sharpness says no crits");
      const overflow = await pg.evaluate(function () {
        const m = document.querySelector("main");
        return Math.max(m.scrollWidth - m.clientWidth, Math.ceil(m.getBoundingClientRect().right - document.documentElement.clientWidth));
      });
      check(overflow <= 0, V + ": no sideways scrolling (" + overflow + " px)");
      await pg.goto(base + "/damage.html?type=heavy-bowgun", { waitUntil: "load" });
      await pg.waitForFunction(function () { return !document.getElementById("calc-gunner").hidden; });
      check(await pg.isHidden("#dmg-numbers") && await pg.isHidden("#calc"), V + ": a gunner type hides the form and the table and says why");
      // the menu and the Database page
      check(await pg.$$eval('#nav-tools a[href="/damage.html"]', function (a) { return a.length; }) === 1, V + ": the Tools menu links /damage.html");
      await pg.goto(base + "/database.html", { waitUntil: "load" });
      check(await pg.$$eval('a.tile[href="/damage.html"]', function (a) { return a.length; }) === 1, V + ": the Database page's Tools tile links /damage.html");

      // the Set builder's Damage button
      await pg.goto(base + "/set-builder.html", { waitUntil: "load" });
      await pg.waitForFunction(function () { return window.ArmorCalc && !document.getElementById("sb-app").hidden; });
      await pg.evaluate(function (set) { location.hash = "#s=" + window.ArmorCalc.encode(set); }, SET);
      await pg.waitForSelector(".sb-damage", { timeout: 20000 });
      const setHash = await pg.evaluate(function () { return location.hash; });
      const href = await pg.getAttribute(".sb-damage", "href");
      const hq = new URL(href, base).searchParams;
      check(hq.get("type") === "long-sword" && hq.get("w") === "372" && hq.get("eye") === "3" && hq.get("fence") === "1" && hq.get("nc") === "Attack Up Large"
        && "#s=" + hq.get("set") === setHash, V + ": the Damage button carries the weapon, the skills and the set: " + href.slice(0, 120));
      await pg.locator('.sb-card[data-slot="weapon"]').screenshot({ path: path.join(SHOTS, "set-builder-damage-" + V + ".png") });
      await pg.click(".sb-damage");
      await pg.waitForSelector("#dmg-from:not([hidden])");
      await pg.waitForFunction(function () { return /Rusty Claymore/.test(document.getElementById("calc-weapon-note").textContent); });
      const from = (await pg.textContent("#dmg-from-body")).replace(/\s+/g, " ");
      check(/Weapon: Rusty Claymore/.test(from) && /Skills filled in below: Critical Eye \+3, Fencing\+2/.test(from) && /Not counted yet: Attack Up Large/.test(from),
        V + ": From your set lists the weapon, the skills filled in and what is not counted: " + from);
      check(await pg.inputValue("#c-crit-eye") === "30" && await pg.isChecked("#c-fencing"), V + ": Critical Eye +3 and Fencing+2 are set");
      check(await pg.getAttribute("#dmg-back", "href") === "/set-builder.html" + setHash, V + ": Back to your set links the same set");
      await pg.screenshot({ path: path.join(SHOTS, "damage-from-set-" + V + ".png") });
      await pg.click("#dmg-back");
      await pg.waitForSelector(".sb-damage", { timeout: 20000 });
      check(await pg.evaluate(function () { return location.hash; }) === setHash, V + ": Back to your set opens the same set");
      check(errors.length === 0, V + ": no script errors: " + errors.join(" | "));
      await ctx.close();
    }
  } finally {
    await browser.close();
    srv.close();
  }
}

(async function () {
  if (chromium) await pageChecks();
  else console.log("(Playwright not found: page part skipped; set NODE_PATH=/root/work/pw-tools/node_modules)");
  if (failed) { console.log(failed + " check(s) failed"); process.exit(1); }
  console.log("damage OK: " + before.cases.length + " cases as before, picker, Set builder handoff" + (chromium ? "" : " (no browser)"));
})();
