#!/usr/bin/env node
/* Checks the "Sets for this rank" boxes of guide-frontier-progression.html (dev/make-rank-sets.js, dev/rank-sets.json).

   The list: every set is whole and sound by the site's calculator, gives the skills its card names, fits its weapon
   classes, keeps the community sets' limits (title 60, notes 1000 characters, a known band) and can be made at its
   rank: craft rank, level (js/armor-rank.js) and decorations. The page holds exactly what the script writes; the
   numbers of posted sets go in and out again.
   The page, headless Chromium at 1600 and 390 px: boxes open on a wide screen and folded on a phone, open by a tap and
   by #hr3-sets and #set-hr3-bow, every picture loads, no sideways scroll, no page error; "Open in the Set builder"
   shows the same skills there.

   Usage: NODE_PATH=/root/work/pw-tools/node_modules node dev/check-rank-sets.js   (SHOTS=<folder> saves pictures) */
"use strict";
const fs = require("fs");
const http = require("http");
const path = require("path");
const Make = require("./make-rank-sets.js");
const Calc = require("../js/armor-calc.js");
const Rank = require("../js/armor-rank.js");

const ROOT = path.join(__dirname, "..");
const PAGE = "guide-frontier-progression.html";
const BAND = { hr1: 1, hr2: 2, hr3: 3, hr4: 4, hr5: 5, hr6: 6 };
const RANGED = { "Light Bowgun": 1, "Heavy Bowgun": 1, Bow: 1 };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png",
  ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? "ok   " : "FAIL ") + name + (ok || detail === undefined ? "" : ": " + (typeof detail === "string" ? detail : JSON.stringify(detail))));
  if (!ok) failed++;
}

function checkList(list, data) {
  const keys = list.sets.map((s) => s.key);
  check("the keys are different", new Set(keys).size === keys.length);
  const types = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, "data/weapons/index.json"), "utf8")).types.map((t) => [t.class, t.name]));
  for (const s of list.sets) {
    const bad = [];
    const band = BAND[s.rank];
    let result = null;
    try { result = Make.compute(data, s).result; } catch (error) { bad.push(error.message); }
    if ([...s.title].length > 60 || [...s.notes].length > 1000 || !s.title.trim()) bad.push("title or notes too long");
    if (!s.notes.includes("Based on a set by dedsonic")) bad.push("no credit");
    if (s.band !== s.rank || !band) bad.push("band " + s.band);
    if (s.set.armour.length !== 5) bad.push("not 5 pieces");
    if (!s.suits.includes(types.get(s.set.weapon[0]))) bad.push("its weapon is not one it suits: " + types.get(s.set.weapon[0]));
    if (new Set(s.suits.map((n) => !!RANGED[n])).size !== 1) bad.push("suits blademaster and gunner");
    if (JSON.stringify(Calc.decode(Calc.encode(s.set))) !== JSON.stringify(s.set)) bad.push("the address does not hold the set");
    for (const [slot, id, level, decos] of s.set.armour) {
      const piece = data.byId[slot][id];
      if (!piece || !piece.obtainable) { bad.push(slot + " " + id + " cannot be had"); continue; }
      if (!piece.craft || piece.craft[0] !== "hr" || piece.craft[2] > band) bad.push(piece.name + " needs a higher rank");
      const reach = Rank.levelAt(piece.steps || "", band).level;
      if (level > reach) bad.push(piece.name + " level " + level + ", at this rank " + reach);
      for (const item of decos) {
        const deco = data.items[item];
        if (!deco || !deco.obtainable || !deco.hrBand || deco.hrBand > band) bad.push((deco ? deco.name : item) + " needs a higher rank");
      }
    }
    check(s.key + ": sound, and possible to make at " + s.rank.toUpperCase(), !bad.length, bad.join("; "));
    if (result && s.set.armour.length !== result.pieces.length) check(s.key + ": all pieces counted", false);
  }
  const html = fs.readFileSync(path.join(ROOT, PAGE), "utf8");
  check("the page holds what the script writes", Make.write(html, data, list) === html);
  check("the list is written as the script writes it", Make.format(list) === fs.readFileSync(path.join(ROOT, "dev/rank-sets.json"), "utf8"));
  const copy = JSON.parse(JSON.stringify(list));
  Make.setIds(copy, keys[0] + "=4711");
  check("a number adds \"See the set\"", Make.write(html, data, copy).includes('href="/community-sets.html?id=4711">See the set</a>'));
  const refused = ["nothing=1", keys[0] + "=x", keys[0], keys[0] + "=7," + keys[1] + "=7"].filter((text) => {
    try { Make.setIds(JSON.parse(JSON.stringify(list)), text); return false; } catch (error) { return true; }
  });
  check("wrong numbers are refused", refused.length === 4, refused);
}

function serve() {
  const server = http.createServer((request, response) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(request.url, "http://x").pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done(server)));
}

async function checkPage(browser, base, width, list) {
  const at = width + " px: ";
  const phone = width < 721;
  const context = await browser.newContext({ viewport: { width, height: phone ? 844 : 1000 }, hasTouch: phone, reducedMotion: "reduce" });
  // the Set builder's piece pictures come from the models' own site; only pictures for a person need them
  const pictures = process.env.SHOTS ? "https://eclipseknight.github.io" : base;
  await context.route((url) => url.origin !== base && url.origin !== pictures, (route) => route.abort());
  await context.addInitScript(() => {
    localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
  });
  const errors = [];
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(base + "/" + PAGE, { waitUntil: "load" });
  const boxes = page.locator("details.rs-box");
  const ranks = new Set(list.sets.map((s) => s.rank)).size;
  check(at + "a box for each rank with sets", await boxes.count() === ranks);
  const open = await page.locator("details.rs-box[open]").count();
  check(at + (phone ? "the boxes start folded" : "the boxes start open"), open === (phone ? 0 : ranks), open);
  if (phone) await page.locator("#hr3-sets summary").tap();
  check(at + "the sets of HR3 are seen", await page.locator("#set-hr3-bow").isVisible());
  await page.goto(base + "/" + PAGE + "#set-hr5-bow", { waitUntil: "load" });
  await page.reload({ waitUntil: "load" });
  check(at + "a link to a set opens its box", await page.locator("#set-hr5-bow").isVisible());
  await page.evaluate(() => { document.querySelectorAll("details.rs-box").forEach((d) => { d.open = true; }); });
  const broken = await page.evaluate(async () => {
    const pics = [...document.querySelectorAll(".rs-pics img")];
    pics.forEach((p) => { p.loading = "eager"; });
    await Promise.all(pics.map((p) => p.decode().catch(() => {})));
    return { count: pics.length, bad: pics.filter((p) => !p.naturalWidth).map((p) => p.src) };
  });
  check(at + "every picture loads", broken.count === list.sets.length * 6 && !broken.bad.length, broken);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(at + "no sideways scroll", wide <= 0, wide);
  const small = await page.evaluate((least) => [...document.querySelectorAll(".rs-links a, .rs-box summary")]
    .filter((e) => e.getBoundingClientRect().height < least).length, phone ? 40 : 32);
  check(at + "links and folds are big enough to tap", small === 0, small);
  if (process.env.SHOTS) {
    const styles = await page.addStyleTag({ content: "header,nav,.site-nav,.page-jump{visibility:hidden!important}" });
    for (const rank of ["hr1", "hr2", "hr3", "hr5"]) {
      await page.locator("#" + rank + "-sets").screenshot({ path: path.join(process.env.SHOTS, "box-" + rank + "-" + width + ".png") });
    }
    await styles.evaluate((element) => { element.remove(); });
    await page.goto(base + "/" + PAGE + "?again#hr3", { waitUntil: "load" });
    await page.waitForTimeout(700);
    await page.evaluate(() => { document.getElementById("hr3").scrollIntoView(); });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(process.env.SHOTS, "guide-hr3-" + width + ".png") });
  }
  const sets = phone ? list.sets.slice(6, 7) : list.sets;
  for (const s of sets) {
    const href = await page.locator("#set-" + s.key + " .rs-links a").last().getAttribute("href");
    const builder = await context.newPage();
    builder.on("pageerror", (error) => errors.push(s.key + ": " + error.message));
    await builder.goto(base + href, { waitUntil: "load" });
    const missing = await builder.waitForFunction((names) => {
      const text = document.querySelector("main").innerText;
      return names.every((n) => text.includes(n));
    }, s.show, { timeout: 20000 }).then(() => null, () => "a skill of the card is not shown");
    check(at + s.key + " opens in the Set builder with its skills", missing === null, missing);
    if (process.env.SHOTS && s.key === "hr3-bow") {
      await builder.waitForTimeout(3500);
      await builder.screenshot({ path: path.join(process.env.SHOTS, "set-opened-" + width + ".png"), fullPage: phone });
    }
    await builder.close();
  }
  check(at + "no page errors", !errors.length, errors);
  await context.close();
}

(async () => {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, "dev/rank-sets.json"), "utf8"));
  checkList(list, Make.loadData());
  const { chromium } = require("playwright");
  const server = await serve();
  const browser = await chromium.launch();
  const base = "http://127.0.0.1:" + server.address().port;
  try { for (const width of [1600, 390]) await checkPage(browser, base, width, list); }
  finally { await browser.close(); server.close(); }
  console.log(failed ? failed + " checks failed" : "all checks passed");
  process.exitCode = failed ? 1 : 0;
})().catch((error) => { console.error(error); process.exit(1); });
