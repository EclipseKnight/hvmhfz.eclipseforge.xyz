#!/usr/bin/env node
/* Checks the quest builder's Zenith forms (quest-editor.html, js/quest-editor.js) against a fake API in headless
   Chromium, with a made-up model (no game data):
   - the first large-monster list's picker offers "Zenith Rathalos" (Rathalos's icon, #11) for the monsters with a
     Zenith form and no "Zenith Rajang"; a second large-monster list and the small monsters offer none;
   - picking "Zenith Rathalos" saves body.monsterVariants with 16 in Rathalos's slot (the list's distinct monsters,
     first appearance first), and every Rathalos row of that list shows "Zenith Rathalos";
   - removing the row before it moves the 16 to Rathalos's new slot; plain "Rathalos" puts it back to 0;
   - with a Zenith monster the quest gets body.variantFlags3 bit 4 and monster level 64 (Zenith rank 1), and a
     "Zenith rank" picker sets 64 to 67; after the last Zenith monster both go back (level 7, bit 4 off);
   - the review names "Zenith Rathalos"; a model without monsterVariants (an older API) offers no Zenith form;
   - G forms (bug report 6): in a G rank quest (class 7) the Form column offers Gore Magala "Normal" and "G form"
     (a monster with no other form shows "Normal" as text); G form saves 10 in the monster's slot, follows the
     monster when a row above is removed, "Normal" puts 0 back, and the review says "Gore Magala (G form)";
     Rathalos offers Normal, G form and Zenith; a Zenith monster drops the G forms and greys the option out, as
     does a quest outside class 7 ("G rank quests only");
   - forms on monsters 1 and 2 only (bug triage 6 Dec 2026): the 3rd monster's Form lists G form and Zenith greyed
     out ("monsters 1 and 2 only"), its monster picker greys out the "Zenith <name>" choices; a draft that opens
     with Zenith on its 3rd monster says so, shows it Normal and saves 0 there (the first two keep 16);
   - draft vs submit: a draft whose quest is in testing as v2 says beside Save "The game plays v2" and that only
     Submit puts changes in game, and Save says the game still plays v2; a live (approved) one says "Players get
     v2 (live)"; a draft never submitted, or finished testing, shows no such note;
   - no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-quest-zenith.js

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

const obj = () => ({ type: 0, target: 0, count: 0 });
const spawn = (monsterId, areaId) => ({ monsterId, count: 1, areaId });
function area(spawns) { return { areaId: 1, reserved: 0, monsterIdsOffset: 0, spawnOffset: 0, spawns }; }
function model(variants, large) {
  const body = { mapId: 26, questClass: 0, objective0: { type: 1, target: 11, count: 1 }, objective1: obj(), objective2: obj(),
    zenny: 0, rewardMoney: 0, timeLimit: 50 * 1800, maxHunters: 0, iconMonsters: [11, 0, 0, 0, 0], iconLabelId: 0, iconLabelCount: 0 };
  if (variants) body.monsterVariants = variants;
  body.variantFlags3 = 1;
  return { layout: "QUEST", length: 0, header: { questClass: 0, monsterLevel: 7 }, raw: [], body,
    map: { mapId: 26, areaId: 224 }, startAreas: [0, 1, 2, 3].map(() => ({ areaId: 224 })), startItems: [],
    texts: [192, 320, 320, 160, 160, 768, 96, 96].map((c, i) => ({ index: i, text: "", capacity: c })),
    rewardGroups: [], smallSpawnGroups: [{ groupOffset: 0, areas: [area([spawn(3, 224)])] }],
    largeSpawnAreas: large };
}

/** A model for the G form cases: class 7 (G rank, level 53, 3 faints) when gRank, else class 1 (level 12). */
function gModel(gRank, large) {
  const m = model([0, 0, 0, 0, 0], large);
  const cls = gRank ? 7 : 1;
  m.body.questClass = cls;
  m.header.questClass = cls;
  m.header.monsterLevel = gRank ? 53 : 12;
  m.body.objective0 = { type: 1, target: large[0].spawns[0].monsterId, count: 1 };
  m.body.iconMonsters = [large[0].spawns[0].monsterId, 0, 0, 0, 0];
  if (gRank) m.body.faintPenalty = 3;
  return m;
}

const problems = [];
const check = (ok, text) => { if (!ok) problems.push(text); };

/** draft: {submission} opens /quest-editor.html?draft=7 with that latest submission, as the API answers. */
async function open(browser, theModel, saved, draft) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(() => {
    localStorage.setItem("hvmhfz.token", "x");
    localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
  });
  const base = "http://127.0.0.1:" + server.address().port;
  await context.route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === base) return route.continue();
    if (!/^api\./.test(url.hostname)) return route.abort();
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/api/account/quests/maps") return json(200, { maps: [26] });
    if (url.pathname === "/api/account/quests/model") return json(200, theModel);
    if (draft && url.pathname === "/api/account/quest-drafts/7" && req.method() === "GET") {
      return json(200, { id: 7, sourceQuestId: 0, variant: "", revision: 3, model: theModel, listing: {},
        submission: draft.submission });
    }
    if (url.pathname === "/api/account/quest-drafts" && req.method() === "POST") return json(200, { id: 7, revision: 1 });
    if (url.pathname === "/api/account/quest-drafts") return json(200, []);
    if (url.pathname === "/api/account/quest-drafts/7" && req.method() === "PUT") {
      saved.push(JSON.parse(req.postData()).model);
      return json(200, { id: 7, revision: saved.length + 1 });
    }
    return json(404, { message: "Not in the fake API." });
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push("page error: " + e.message));
  await page.goto(base + "/quest-editor.html" + (draft ? "?draft=7" : ""), { waitUntil: "networkidle" });
  await page.waitForSelector(".bui-section");
  return { context, page };
}

/** The monster picker buttons of one spawn table (data-where). */
function monsterButtons(page, where) {
  return page.locator("[data-where='" + where + "'] tbody tr td:first-child button.bui-picker-btn");
}

async function optionsOf(page, where, row) {
  const button = monsterButtons(page, where).nth(row);
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await page.waitForSelector(".bui-pop:not([hidden]) .bui-option");
  return page.evaluate(() => [...document.querySelectorAll(".bui-pop:not([hidden]) .bui-option")].map((r) => ({
    name: r.querySelector(".bui-name").textContent,
    id: ((r.querySelector(".bui-id") || {}).textContent || ""),
    icon: (r.querySelector("img") || {}).src || ""
  })));
}

async function choose(page, name) {
  await page.fill(".bui-pop .bui-search", name);
  await page.evaluate((wanted) => {
    const row = [...document.querySelectorAll(".bui-pop:not([hidden]) .bui-option")]
      .find((r) => r.querySelector(".bui-name").textContent === wanted);
    if (!row) throw new Error("no option " + wanted);
    row.click();
  }, name);
  await page.waitForTimeout(250);
}

/** The Form cell (second column) of a row of the first large-monster list. */
const formCell = (page, row) => page.locator("[data-where='largeSpawnAreas[0]'] tbody tr").nth(row).locator("td").nth(1);
const formCellText = (page, row) => formCell(page, row).evaluate((td) => td.textContent.trim());

/** The Form picker's options of a row: name, disabled, hint (the pop stays open). */
async function formOptions(page, row) {
  const button = formCell(page, row).locator("button.bui-picker-btn");
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await page.waitForSelector(".bui-pop:not([hidden]) .bui-option");
  return page.evaluate(() => [...document.querySelectorAll(".bui-pop:not([hidden]) .bui-option")].map((r) => ({
    name: r.querySelector(".bui-name").textContent,
    disabled: r.classList.contains("is-disabled"),
    hint: r.textContent
  })));
}

async function chooseForm(page, row, name) {
  await formOptions(page, row);
  await page.evaluate((wanted) => {
    const row = [...document.querySelectorAll(".bui-pop:not([hidden]) .bui-option")]
      .find((r) => r.querySelector(".bui-name").textContent === wanted);
    if (!row) throw new Error("no form " + wanted);
    row.click();
  }, name);
  await page.waitForTimeout(250);
}

const shownNames = (page, where) => monsterButtons(page, where).evaluateAll((bs) => bs.map((b) => b.querySelector(".bui-value").textContent));

async function save(page, saved) {
  const before = saved.length;
  await page.click("#editor-save");
  for (let i = 0; i < 50 && saved.length === before; i++) await page.waitForTimeout(100);
  return saved[saved.length - 1];
}

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch();
  try {
    // Rajang, Rathalos, Rathalos again in the first list; Khezu in a second list.
    const saved = [];
    let { context, page } = await open(browser, model([0, 0, 0, 0, 0],
      [area([spawn(53, 224), spawn(11, 224), spawn(11, 224)]), area([spawn(15, 224)])]), saved);
    const first = await optionsOf(page, "largeSpawnAreas[0]", 1);
    const zr = first.find((o) => o.name === "Zenith Rathalos");
    const rath = first.find((o) => o.name === "Rathalos");
    check(zr && zr.id === "#11", "Zenith Rathalos is offered with #11: " + JSON.stringify(zr));
    check(zr && rath && zr.icon && zr.icon === rath.icon, "Zenith Rathalos has Rathalos's icon");
    check(!first.some((o) => o.name === "Zenith Rajang"), "no Zenith Rajang");
    check(first.filter((o) => /^Zenith /.test(o.name)).length === 23, "23 Zenith forms: " + first.filter((o) => /^Zenith /.test(o.name)).length);
    await choose(page, "Zenith Rathalos");
    let names = await shownNames(page, "largeSpawnAreas[0]");
    check(JSON.stringify(names) === JSON.stringify(["Rajang", "Zenith Rathalos", "Zenith Rathalos"]), "rows after the pick: " + names);
    let m = await save(page, saved);
    check(m && JSON.stringify(m.body.monsterVariants) === "[0,16,0,0,0]", "saved variants " + JSON.stringify(m && m.body.monsterVariants));
    check(m && m.largeSpawnAreas[0].spawns[1].monsterId === 11, "saved monster id 11");
    check(m && m.body.variantFlags3 === 0x11, "flags3 bit 4 set, bit 0 kept: " + (m && m.body.variantFlags3));
    check(m && m.header.monsterLevel === 64, "monster level 64: " + (m && m.header.monsterLevel));
    const rankButton = page.locator(".field", { has: page.locator("label", { hasText: /^Zenith rank/ }) }).locator("button.bui-picker-btn");
    check(await rankButton.count() === 1, "one Zenith rank picker");
    await rankButton.click();
    await page.evaluate(() => {
      const row = [...document.querySelectorAll(".bui-pop:not([hidden]) .bui-option")].find((r) => /\u2605\s*3|★3/.test(r.textContent));
      if (!row) throw new Error("no rank 3");
      row.click();
    });
    await page.waitForTimeout(200);
    m = await save(page, saved);
    check(m && m.header.monsterLevel === 66, "Zenith rank 3 is level 66: " + (m && m.header.monsterLevel));
    const review = await page.evaluate(() => (document.querySelector(".bui-review") || {}).textContent || "");
    check(/Zenith Rathalos/.test(review), "review names Zenith Rathalos: " + review);

    const second = await optionsOf(page, "largeSpawnAreas[1]", 0);
    check(!second.some((o) => /^Zenith /.test(o.name)), "the second large list offers no Zenith form");
    await page.keyboard.press("Escape");
    const small = await optionsOf(page, "smallSpawnGroups[0].areas[0]", 0);
    check(!small.some((o) => /^Zenith /.test(o.name)), "small monsters offer no Zenith form");
    await page.keyboard.press("Escape");

    // Remove Rajang (row 0): Rathalos moves to slot 0, and so does its 16.
    await page.locator("[data-where='largeSpawnAreas[0]'] tbody tr").first().locator("button", { hasText: "Remove" }).click();
    await page.waitForTimeout(250);
    m = await save(page, saved);
    check(m && JSON.stringify(m.body.monsterVariants) === "[16,0,0,0,0]", "after removing Rajang: " + JSON.stringify(m && m.body.monsterVariants));

    // Plain Rathalos: back to 0, both rows normal.
    await optionsOf(page, "largeSpawnAreas[0]", 0);
    await choose(page, "Rathalos");
    names = await shownNames(page, "largeSpawnAreas[0]");
    check(JSON.stringify(names) === JSON.stringify(["Rathalos", "Rathalos"]), "rows after plain Rathalos: " + names);
    m = await save(page, saved);
    check(m && JSON.stringify(m.body.monsterVariants) === "[0,0,0,0,0]", "after plain Rathalos: " + JSON.stringify(m && m.body.monsterVariants));
    check(m && m.body.variantFlags3 === 1 && m.header.monsterLevel === 7, "flag and level back: " + (m && [m.body.variantFlags3, m.header.monsterLevel]));
    check(await rankButton.count() === 0, "no Zenith rank picker without a Zenith monster");
    await context.close();

    // An older API: no monsterVariants in the model, no Zenith forms.
    ({ context, page } = await open(browser, model(null, [area([spawn(11, 224)])]), []));
    const old = await optionsOf(page, "largeSpawnAreas[0]", 0);
    check(!old.some((o) => /^Zenith /.test(o.name)), "no Zenith form without monsterVariants");
    await context.close();

    // G forms (bug report 6): a G rank quest with Gore Magala, Shagaru Magala and monster 3 (no G form).
    const gSaved = [];
    ({ context, page } = await open(browser, gModel(1, [area([spawn(162, 224), spawn(164, 224), spawn(3, 224)])]), gSaved));
    let forms = await formOptions(page, 0);
    check(JSON.stringify(forms.map((o) => o.name)) === '["Normal","G form"]', "Gore's forms: " + JSON.stringify(forms));
    check(forms[1] && !forms[1].disabled, "G form can be chosen in a G rank quest");
    await page.keyboard.press("Escape");
    check(await formCellText(page, 2) === "Normal", "monster 3 has no form to choose: " + await formCellText(page, 2));
    await chooseForm(page, 0, "G form");
    await chooseForm(page, 1, "G form");
    m = await save(page, gSaved);
    check(m && JSON.stringify(m.body.monsterVariants) === "[10,10,0,0,0]", "G forms saved: " + JSON.stringify(m && m.body.monsterVariants));
    check(m && m.header.monsterLevel === 53 && m.body.variantFlags3 === 1, "G form leaves level and flags: " + (m && [m.header.monsterLevel, m.body.variantFlags3]));
    const gReview = await page.evaluate(() => (document.querySelector(".bui-review") || {}).textContent || "");
    check(/Gore Magala \(G form\)/.test(gReview), "review names Gore Magala (G form): " + gReview);
    // Remove Gore (row 0): Shagaru's 10 moves to slot 0.
    await page.locator("[data-where='largeSpawnAreas[0]'] tbody tr").first().locator("button", { hasText: "Remove" }).click();
    await page.waitForTimeout(250);
    m = await save(page, gSaved);
    check(m && JSON.stringify(m.body.monsterVariants) === "[10,0,0,0,0]", "after removing Gore: " + JSON.stringify(m && m.body.monsterVariants));
    await chooseForm(page, 0, "Normal");
    m = await save(page, gSaved);
    check(m && JSON.stringify(m.body.monsterVariants) === "[0,0,0,0,0]", "Normal again: " + JSON.stringify(m && m.body.monsterVariants));
    await context.close();

    // Rathalos (G form and Zenith) with Gore: making Rathalos Zenith drops Gore's G form and greys it out.
    const zSaved = [];
    ({ context, page } = await open(browser, gModel(1, [area([spawn(162, 224), spawn(11, 224)])]), zSaved));
    forms = await formOptions(page, 1);
    check(JSON.stringify(forms.map((o) => o.name)) === '["Normal","G form","Zenith"]', "Rathalos's forms: " + JSON.stringify(forms));
    await page.keyboard.press("Escape");
    await chooseForm(page, 0, "G form");
    await chooseForm(page, 1, "Zenith");
    m = await save(page, zSaved);
    check(m && JSON.stringify(m.body.monsterVariants) === "[0,16,0,0,0]", "Zenith drops the G form: " + JSON.stringify(m && m.body.monsterVariants));
    forms = await formOptions(page, 0);
    check(forms[1] && forms[1].disabled && /Zenith/.test(forms[1].hint), "G form greyed with a Zenith monster: " + JSON.stringify(forms));
    await page.keyboard.press("Escape");
    await context.close();

    // Not a G rank quest (class 1): G form listed but greyed, "G rank quests only".
    ({ context, page } = await open(browser, gModel(0, [area([spawn(162, 224)])]), []));
    forms = await formOptions(page, 0);
    check(forms[1] && forms[1].disabled && /G rank quests only/.test(forms[1].hint), "G form greyed outside G rank: " + JSON.stringify(forms));
    await page.keyboard.press("Escape");
    check(await page.locator("#editor-version-note").isHidden(), "no version note on a new quest");
    await context.close();

    // Forms on monsters 1 and 2 only: Gore, Shagaru and Espinas (80, G form and Zenith) in a G rank quest.
    ({ context, page } = await open(browser, gModel(1, [area([spawn(162, 224), spawn(164, 224), spawn(80, 224)])]), []));
    forms = await formOptions(page, 2);
    check(JSON.stringify(forms.map((o) => o.name)) === '["Normal","G form","Zenith"]' && !forms[0].disabled
      && forms.slice(1).every((o) => o.disabled && /monsters 1 and 2 only/.test(o.hint)),
      "3rd monster's G form and Zenith greyed: " + JSON.stringify(forms));
    await page.keyboard.press("Escape");
    forms = await formOptions(page, 1);
    check(forms[1] && !forms[1].disabled, "2nd monster's G form can be chosen: " + JSON.stringify(forms));
    await page.keyboard.press("Escape");
    await context.close();

    // "Freezing Maiden": Zenith Anorupatisu (109) and Giaorugu (112), and Blangonga (51) 3rd, Zenith in an old draft.
    const fSaved = [];
    const freezing = model([16, 16, 16, 0, 0], [area([spawn(109, 224), spawn(112, 224), spawn(51, 224)])]);
    freezing.body.variantFlags3 = 0x11;
    freezing.header.monsterLevel = 64;
    ({ context, page } = await open(browser, freezing, fSaved, { submission: { id: 18, status: "testing", version: 3 } }));
    const dropNote = await page.evaluate(() => [...document.querySelectorAll(".bui-notice")].map((n) => n.textContent)
      .find((t) => /3rd monster/.test(t)) || "");
    check(/Zenith Blangonga/.test(dropNote), "the dropped form is named: " + dropNote);
    names = await shownNames(page, "largeSpawnAreas[0]");
    check(JSON.stringify(names) === JSON.stringify(["Zenith Anorupatisu", "Zenith Giaorugu", "Blangonga"]), "rows: " + names);
    forms = await formOptions(page, 2);
    check(JSON.stringify(forms.map((o) => o.name)) === '["Normal","G form","Zenith"]' && forms[2].disabled
      && /monsters 1 and 2 only/.test(forms[2].hint), "3rd monster's Zenith greyed: " + JSON.stringify(forms));
    await page.keyboard.press("Escape");
    const third = await optionsOf(page, "largeSpawnAreas[0]", 2);
    const zb = third.find((o) => o.name === "Zenith Blangonga");
    const zbRow = await page.evaluate(() => [...document.querySelectorAll(".bui-pop:not([hidden]) .bui-option")]
      .filter((r) => /^Zenith /.test(r.querySelector(".bui-name").textContent)).every((r) => r.classList.contains("is-disabled")));
    check(zb && zbRow, "the 3rd row's Zenith choices are greyed out");
    await page.keyboard.press("Escape");
    // Draft vs submit: in testing as v3.
    const vnote = page.locator("#editor-version-note");
    check(await vnote.isVisible(), "version note shown for a quest in testing");
    const vtext = await vnote.textContent();
    check(/The game plays v3\./.test(vtext) && /Save draft keeps your changes as a draft only/.test(vtext)
      && /Submit for testing to play them in game/.test(vtext), "version note text: " + vtext);
    m = await save(page, fSaved);
    check(m && JSON.stringify(m.body.monsterVariants) === "[16,16,0,0,0]", "3rd monster's form saved as 0: " + JSON.stringify(m && m.body.monsterVariants));
    check(m && m.header.monsterLevel === 64 && m.body.variantFlags3 === 0x11, "Zenith level and flag kept: " + (m && [m.header.monsterLevel, m.body.variantFlags3]));
    await page.waitForFunction(() => /Draft saved/.test(document.getElementById("editor-status").textContent));
    const status = await page.locator("#editor-status").textContent();
    check(/The game still plays v3: submit to play these changes in game/.test(status), "save message: " + status);
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const box = await vnote.boundingBox();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(box && box.width <= width && overflow <= 0, "version note fits at " + width + " px: " + JSON.stringify(box) + " overflow " + overflow);
    }
    await context.close();

    // Live (approved) v2, and finished testing (no longer in game): no "game plays" note for the latter.
    ({ context, page } = await open(browser, gModel(0, [area([spawn(162, 224)])]), [], { submission: { id: 4, status: "approved", version: 2 } }));
    const live = await page.locator("#editor-version-note").textContent();
    check(/Players get v2 \(live\)\./.test(live) && /next version, for review/.test(live), "live note: " + live);
    await context.close();
    ({ context, page } = await open(browser, gModel(0, [area([spawn(162, 224)])]), [], { submission: { id: 4, status: "ready", version: 2 } }));
    check(await page.locator("#editor-version-note").isHidden(), "no version note for a quest that finished testing");
    await context.close();
  } catch (error) {
    problems.push("run: " + (error && error.stack || error));
  } finally {
    await browser.close();
    server.close();
  }
  if (problems.length) {
    problems.forEach((p) => console.log("FAIL " + p));
    process.exit(1);
  }
  console.log("quest builder Zenith and G forms OK");
}

main();
