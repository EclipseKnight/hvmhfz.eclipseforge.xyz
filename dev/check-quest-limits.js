#!/usr/bin/env node
/* Checks the quest builder's weapon and armour limits and the Guild Poogie switch (quest-editor.html,
   js/quest-editor.js; hvmhfz_re docs/quest-restrictions.md, part 315; API README "Equipment limits") in headless
   Chromium against a fake API, with a made-up model (no game data):
   - a "Weapon and armour limits" section after "Forced equipment (arena)": 14 weapon types, all allowed; "Weapon
     rarity" Any; five armour rarity pickers; 18 banned weapon kinds, none ticked;
   - "Blademasters only" saves equipment[1].word1 0x422 and flagsAtC0 bit 6 clear; "Gunners only" saves 0x1bdd and
     bit 6 (Magnet Spike); unticking every type but one leaves the last one ticked and says why; "Any weapon" clears;
   - weapon rarity 8 and head rarity 4 save equipment[1].piece 8 (word1 kept) and equipment[2].piece 4, and the
     Forced equipment rows of those slots say "limits set";
   - ticking G Rank and Zenith saves bannedWeaponKinds 0x20800;
   - "No Guild Poogie skills" (Rules and restrictions) saves listFlags 0x52 from 0x12, and unticking it 0x12;
   - the review's "Weapon and armour limits" line names the limits and lists no problem;
   - a 400 naming body.bannedWeaponKinds shows next to that field;
   - a draft with a forced weapon: the weapon limits are disabled and say why;
   - a draft from before banned weapon kinds existed: a note instead of the boxes, and it saves without the field;
   - at 375 px nothing in the section sticks out past the screen edge;
   - no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-quest-limits.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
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

const problems = [];
const check = (ok, text) => { if (!ok) problems.push(text); };
const ON = 0x8000;

const obj = () => ({ type: 0, target: 0, count: 0 });
const empty = () => ({ piece: 0, word1: 0, word2: 0, word3: 0 });
/** A made-up new quest (High rank). old: from before bannedWeaponKinds existed. equipment: its records. */
function model(opts) {
  const o = opts || {};
  const body = { mapId: 26, questClass: 1, objective0: { type: 1, target: 11, count: 1 }, objective1: obj(), objective2: obj(),
    zenny: 0, rewardMoney: 9000, faintPenalty: 3000, conditionNote: 0, timeLimit: 50 * 1800, maxHunters: 4,
    iconMonsters: [11, 0, 0, 0, 0], iconLabelId: 0, iconLabelCount: 0, flags: 0x000a4001, seasonFlags: 0x0a, flagByte: 0,
    level: 6, objectiveMode: 2, monsterVariants: [0, 0, 0, 0, 0], rank: 31, specialListTab: 0, postRankMin: 31,
    postRankMax: 0, joinRankMax: 0, variantFlags1: 0, variantFlags2: 0, variantFlags3: 0, flagsAtC0: 0, listFlags: 0x12,
    equipment: o.equipment || [0, 1, 2, 3, 4, 5].map(empty) };
  if (!o.old) body.bannedWeaponKinds = 0;
  return { layout: "QUEST", length: 0, header: { questClass: 1, monsterLevel: 7, monsterSize: 100, sizeClass: 2 }, raw: [],
    body, map: { mapId: 26, areaId: 224 }, startAreas: [0, 1, 2, 3].map(() => ({ areaId: 224 })), startItems: [],
    texts: [192, 320, 320, 160, 160, 768, 96, 96].map((c, i) => ({ index: i, text: i === 0 ? "Limits test" : "", capacity: c })),
    rewardGroups: [], smallSpawnGroups: [], largeSpawnAreas: [] };
}

async function openEditor(browser, base, opts) {
  const o = opts || {};
  const saved = [];
  const context = await browser.newContext({ viewport: { width: o.width || 1280, height: 900 } });
  await context.addInitScript(() => {
    localStorage.setItem("hvmhfz.token", "x");
    localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
  });
  const refuse = { next: null };
  await context.route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === base) return route.continue();
    if (!/^api\./.test(url.hostname)) return route.abort();
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/api/account/quests/maps") return json(200, { maps: [26] });
    if (url.pathname === "/api/account/quests/model") return json(200, model());
    if (url.pathname === "/api/account/quest-drafts" && req.method() === "POST") return json(200, { id: 7, revision: 1 });
    if (url.pathname === "/api/account/quest-drafts") return json(200, []);
    if (url.pathname === "/api/account/quest-drafts/7" && req.method() === "GET") return json(200, o.draft);
    if (url.pathname === "/api/account/quest-drafts/7" && req.method() === "PUT") {
      saved.push(JSON.parse(req.postData()));
      if (refuse.next) { const message = refuse.next; refuse.next = null; return json(400, { message }); }
      return json(200, { id: 7, revision: saved.length + 1 });
    }
    return json(404, { message: "Not in the fake API." });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/quest-editor.html" + (o.draft ? "?draft=7" : ""), { waitUntil: "networkidle" });
  await page.waitForSelector(".bui-section");
  return { context, page, errors, saved, refuse };
}

const section = (page) => page.locator(".bui-section", { has: page.locator("h2", { hasText: "Weapon and armour limits" }) });
const gearRow = (page, name) => page.locator(".bui-section", { has: page.locator("h2", { hasText: "Forced equipment (arena)" }) })
  .locator("tbody tr", { has: page.locator("strong", { hasText: new RegExp("^" + name + "$") }) });
const review = (page) => page.evaluate(() => (document.querySelector("#editor-review") || {}).textContent || "");

/** The field labelled `label` in a section (with " (unconfirmed)" after it for a one-source field). */
function fieldOf(scope, page, label) {
  return scope.locator(".field", { has: page.locator("label", { hasText: new RegExp("^" + label + "( \\(unconfirmed\\))?$") }) }).first();
}

async function choose(page, button, name) {
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await page.waitForSelector(".bui-pop:not([hidden]) .bui-option");
  await page.evaluate((wanted) => {
    const row = [...document.querySelectorAll(".bui-pop:not([hidden]) .bui-option")]
      .find((r) => r.querySelector(".bui-name").textContent === wanted);
    if (!row) throw new Error("no option " + wanted);
    row.click();
  }, name);
  await page.waitForTimeout(150);
}

async function save(page, saved) {
  const before = saved.length;
  await page.click("#editor-save");
  for (let i = 0; i < 50 && saved.length === before; i++) await page.waitForTimeout(100);
  await page.waitForTimeout(150);
  return saved[saved.length - 1] || {};
}

const classBoxes = (page) => section(page).locator(".qe-limits-classes input[type=checkbox]");
const kindBox = (page, name) => section(page).locator(".qe-limits-kinds label.bui-check", { hasText: new RegExp("^" + name) }).locator("input");
const quick = (page, name) => section(page).locator(".qe-limits-quick button", { hasText: name });
const bodyOf = (s) => (s.model || {}).body || {};

async function editor(browser, base) {
  const { context, page, errors, saved, refuse } = await openEditor(browser, base);
  const sec = section(page);
  check(await sec.count() === 1, "no Weapon and armour limits section");
  const titles = await page.locator(".bui-section h2").allTextContents();
  check(titles.indexOf("Weapon and armour limits") === titles.indexOf("Forced equipment (arena)") + 1,
    "the limits section does not follow Forced equipment: " + titles);
  const allowed = await classBoxes(page).evaluateAll((l) => l.map((b) => b.checked));
  check(allowed.length === 14 && allowed.every(Boolean), "14 weapon types all allowed: " + allowed);
  const kinds = await sec.locator(".qe-limits-kinds input[type=checkbox]").evaluateAll((l) => l.map((b) => b.checked));
  check(kinds.length === 18 && kinds.every((x) => !x), "18 weapon kinds, none banned: " + kinds);
  check((await fieldOf(sec, page, "Weapon rarity").locator(".bui-value").textContent()) === "Any rarity", "weapon rarity not Any");
  for (const slot of ["Head", "Chest", "Arms", "Waist", "Legs"]) {
    check(await fieldOf(sec, page, slot).count() === 1, "no " + slot + " rarity");
  }

  await quick(page, "Blademasters only").click();
  await page.waitForTimeout(150);
  let b = bodyOf(await save(page, saved));
  check((b.equipment[1] || {}).word1 === 0x422 && (b.flagsAtC0 & 0x40) === 0, "blademasters only: " + JSON.stringify(b.equipment[1]) + " c0 " + b.flagsAtC0);
  await quick(page, "Gunners only").click();
  await page.waitForTimeout(150);
  b = bodyOf(await save(page, saved));
  check((b.equipment[1] || {}).word1 === 0x1bdd && (b.flagsAtC0 & 0x40) === 0x40, "gunners only: " + JSON.stringify(b.equipment[1]) + " c0 " + b.flagsAtC0);
  // Untick the three gunner types one by one: the last one stays.
  for (const c of [1, 5, 10]) {
    await classBoxes(page).nth(c).uncheck({ force: true }).catch(() => {});
    await page.waitForTimeout(150);
  }
  const left = await classBoxes(page).evaluateAll((l) => l.map((x) => x.checked));
  check(left[10] === true && left.filter(Boolean).length === 1, "the last allowed type was unticked: " + left);
  check(/At least one weapon type must stay allowed/.test(await sec.textContent()), "no reason for the last type");
  await quick(page, "Any weapon").click();
  await page.waitForTimeout(150);

  await choose(page, fieldOf(sec, page, "Weapon rarity").locator("button.bui-picker-btn"), "Rarity 8 or lower");
  await quick(page, "Blademasters only").click();
  await page.waitForTimeout(150);
  await choose(page, fieldOf(section(page), page, "Head").locator("button.bui-picker-btn"), "Rarity 4 or lower");
  await kindBox(page, "G Rank").check();
  await page.waitForTimeout(150);
  await kindBox(page, "Zenith").check();
  await page.waitForTimeout(150);
  const gp = page.locator("#rule-no-guild-poogie");
  check(await gp.count() === 1 && !(await gp.isChecked()), "no unticked Guild Poogie switch");
  await gp.check();
  await page.waitForTimeout(150);
  b = bodyOf(await save(page, saved));
  check(JSON.stringify(b.equipment[1]) === JSON.stringify({ piece: 8, word1: 0x422, word2: 0, word3: 0 }), "weapon limits: " + JSON.stringify(b.equipment[1]));
  check(JSON.stringify(b.equipment[2]) === JSON.stringify({ piece: 4, word1: 0, word2: 0, word3: 0 }), "head limit: " + JSON.stringify(b.equipment[2]));
  check(b.bannedWeaponKinds === 0x20800, "banned kinds: " + b.bannedWeaponKinds);
  check(b.listFlags === 0x52, "listFlags with Guild Poogie off: " + b.listFlags);
  const weaponNote = await gearRow(page, "Weapon").locator(".qe-gear-none").textContent();
  check(/limits set/.test(weaponNote), "forced weapon row: " + weaponNote);
  check(/limits set/.test(await gearRow(page, "Head").locator(".qe-gear-none").textContent()), "forced head row");
  check(await gearRow(page, "Weapon").locator(".qe-gear-actions button", { hasText: "Clear" }).count() === 0, "Clear offered on a limits record");
  await page.waitForTimeout(250);
  const line = await review(page);
  check(/Weapon and armour limits/.test(line) && /blademasters only/.test(line) && /weapon rarity 8 or lower/.test(line)
    && /head rarity 4 or lower/.test(line) && /banned weapons: G Rank, Zenith/.test(line), "review: " + line);
  check(!/old bytes/.test(line), "the review calls the limits old bytes: " + line);
  await page.locator("#rule-no-guild-poogie").uncheck();
  await page.waitForTimeout(150);
  b = bodyOf(await save(page, saved));
  check(b.listFlags === 0x12, "listFlags after unticking: " + b.listFlags);

  refuse.next = "Out of range: body.bannedWeaponKinds is 300000; allowed 0..262143.";
  await save(page, saved);
  await page.waitForTimeout(200);
  const problem = await fieldOf(section(page), page, "Banned weapon kinds").locator(".bui-server-problem").allTextContents();
  check(problem.some((t) => /Banned weapon kinds is 300000/.test(t)), "refusal not next to Banned weapon kinds: " + problem);
  check(!errors.length, "page errors: " + errors.join("; "));
  await context.close();
}

async function forcedWeapon(browser, base) {
  const equipment = [empty(), { piece: 464, word1: ON, word2: ON, word3: ON }, empty(), empty(), empty(), empty()];
  const draft = { id: 7, revision: 3, model: model({ equipment }), listing: { questType: 18, mark: 0 } };
  const { context, page, errors } = await openEditor(browser, base, { draft });
  const disabled = await classBoxes(page).evaluateAll((l) => l.map((x) => x.disabled));
  check(disabled.length === 14 && disabled.every(Boolean), "weapon types enabled with a forced weapon: " + disabled);
  check(await fieldOf(section(page), page, "Weapon rarity").locator("button.bui-picker-btn").isDisabled(), "weapon rarity enabled with a forced weapon");
  check(/forces a weapon/.test(await section(page).textContent()), "no reason for the disabled weapon limits");
  check(!errors.length, "page errors (forced weapon): " + errors.join("; "));
  await context.close();
}

async function oldDraft(browser, base) {
  const draft = { id: 7, revision: 3, model: model({ old: true }), listing: { questType: 18, mark: 0 } };
  const { context, page, errors, saved } = await openEditor(browser, base, { draft });
  check(await section(page).locator(".qe-limits-kinds").count() === 0, "old draft shows the kinds");
  check(/saved before banned weapon kinds/.test(await section(page).textContent()), "old draft: no note");
  const b = bodyOf(await save(page, saved));
  check(!("bannedWeaponKinds" in b), "old draft saved with bannedWeaponKinds");
  check(!errors.length, "page errors (old draft): " + errors.join("; "));
  await context.close();
}

async function phone(browser, base) {
  const { context, page, errors } = await openEditor(browser, base, { width: 375 });
  await section(page).scrollIntoViewIfNeeded();
  const sticking = await section(page).evaluate((s) => [...s.querySelectorAll("*")]
    .filter((n) => n.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length);
  check(sticking === 0, sticking + " parts of the section stick out at 375 px");
  check(!errors.length, "page errors (375): " + errors.join("; "));
  await context.close();
}

(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  try {
    await editor(browser, base);
    await forcedWeapon(browser, base);
    await oldDraft(browser, base);
    await phone(browser, base);
  } catch (e) {
    problems.push("crashed: " + (e && e.stack || e));
  } finally {
    await browser.close();
    server.close();
  }
  if (problems.length) {
    problems.forEach((p) => console.log(p));
    console.log(problems.length + " problem(s)");
    process.exit(1);
  }
  console.log("quest builder weapon and armour limits OK");
})();
