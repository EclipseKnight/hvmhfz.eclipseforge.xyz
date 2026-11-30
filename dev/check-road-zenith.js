#!/usr/bin/env node
/* Checks the Road builder's monster forms (road.html, js/road.js) in headless Chromium against a fake API with a
   small made-up Road (no game data): table 0 normal (+0x04 10, level 53), table 1 Zenith (+0x04 16, level 64),
   as the live file keeps them. The forms, levels and points come from data/road-monster-levels.json.

   - the monster pickers list the 173 monsters (no Duremudira: 132, 145, 167) and no "Zenith ..." options: the
     form is a choice beside each monster, offering only the forms the monster has (Fatalis: Normal only);
   - Zenith on normal Rathalos sends {"form": "zenith", "level": 64}, the row shows 64 and the changes name
     "Zenith Rathalos"; Musou on Zinogre sends {"form": "musou", "level": 55}; Zenith on the first monster of a
     Rathalos + Khezu pair makes both Zenith; Normal on a Zenith entry sends {"form": "normal", "level": 53};
   - the Points column shows a kill's Road points (Zinogre 730, Zenith Rathalos at 64 650) and "1 per kill: no
     Road points for this monster" for Mi Ru;
   - a draft saved with a level that is not the monster's (Rathian at 83) loads, shows the level with a note,
     and Checks lists a warning, not a problem;
   - a policy without "form"/"form2" disables the form choices;
   - no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-road-zenith.js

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

function jwt(exp) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  return b64({ alg: "HS256" }) + "." + b64({ sub: "hunter", exp }) + ".sig";
}
const TOKEN = jwt(4102444800); // 2100
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS" };

function entry(monster, unk04, level, weight) {
  return { monster, unk04, monster2: 0, unk0c: 0, level, unk14: -1, weight: weight === undefined ? 1 : weight, flags: 0 };
}
// Monsters: 11 Rathalos, 15 Khezu, 76 Tigrex have a Zenith form; 146 Zinogre a Musou form; 2 Fatalis neither.
// Table 0 entry 6 is the pair Rathalos + Khezu.
function mode() {
  const pair = entry(11, 10, 53);
  pair.monster2 = 15;
  pair.unk0c = 10;
  return {
    floors: [{ floor: 1, table: 0, loop: 1, points: 1, points2: 1, bonus: 0 },
             { floor: 2, table: 1, loop: 0, points: 1, points2: 1, bonus: 0 }],
    tables: [
      [entry(2, 10, 53), entry(53, 10, 53), entry(11, 10, 53), entry(15, 10, 53), entry(76, 10, 53), entry(146, 10, 53), pair,
        entry(1, 10, 53)],
      [entry(11, 16, 64), entry(15, 16, 64), entry(76, 16, 64)]
    ]
  };
}
const BASE = { version: 1, unk08: 0, unk10: 0, modes: [mode(), mode()] };
const POLICY = { modes: [0], floorFields: ["table"], entryFields: ["monster", "monster2", "weight", "forced", "zenith", "level", "form", "form2"],
  floorCount: false, modeCount: false, maxAddedEntries: 64, maxWeight: 1000, maxPoints: 4 };

// The fake API: answers the page's requests to the public API (page.route).
function fakeApi(policy, sent, draft) {
  return async (route) => {
    const req = route.request();
    const url = new URL(req.url()).pathname;
    const json = (status, value) => route.fulfill({ status, headers: CORS, contentType: "application/json",
      body: value === undefined ? "" : JSON.stringify(value) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS, body: "" });
    if (url === "/api/road/pool") {
      return json(200, { base: BASE, policy, monsters: [2, 11, 15, 53, 76].map((id) => ({ id, name: "Monster " + id })), extra: [] });
    }
    if (url === "/api/road/check" && req.method() === "POST") {
      sent.push(JSON.parse(req.postData()).edits);
      return json(200, { ok: true, size: 4000, problems: [] });
    }
    if (url === "/api/road/cycle") return json(200, null);
    if (url === "/api/account/road-drafts/1" && draft) return json(200, { id: 1, name: "old", data: JSON.stringify(draft) });
    return json(200, []);
  };
}

async function openPage(browser, port, policy, sent, errors, draft) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript((token) => { localStorage.setItem("hvmhfz.token", token); }, TOKEN);
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", fakeApi(policy, sent, draft));
  await page.goto("http://127.0.0.1:" + port + "/road.html" + (draft ? "?draft=1" : ""));
  await page.waitForSelector("#road-app:not([hidden])", { timeout: 15000 });
  return page;
}

async function openTable(page, t) {
  await page.evaluate((id) => { const d = document.getElementById(id); d.open = true; d.dispatchEvent(new Event("toggle")); }, "road-table-0-" + t);
  await page.waitForSelector("#road-table-0-" + t + " .road-entries tbody tr");
}

// Opens the first monster picker of an entry and returns the options' texts.
async function optionsOf(page, t, e, label) {
  await page.click("#road-table-0-" + t + " [aria-label='" + (label || "Monster of entry ") + e + "']");
  await page.waitForSelector(".bui-pop:not([hidden]) .bui-option");
  const texts = await page.$$eval(".bui-pop .bui-option", (rows) => rows.map((r) => ({
    text: r.textContent, disabled: r.classList.contains("is-disabled"),
    icon: (r.querySelector("img") || {}).src || "" })));
  return texts;
}

async function choose(page, name) {
  const search = await page.$(".bui-pop .bui-search:not([hidden])");
  if (search) await search.fill(name);
  await page.$$eval(".bui-pop .bui-option", (rows, wanted) => {
    const row = rows.find((r) => r.querySelector(".bui-name").textContent === wanted);
    if (!row) throw new Error("no option " + wanted);
    row.click();
  }, name);
  await page.waitForTimeout(400);
}

async function sentEdits(page, sent) {
  const before = sent.length;
  await page.click("#road-check");
  for (let i = 0; i < 50 && sent.length === before; i++) await page.waitForTimeout(100);
  return sent[sent.length - 1];
}

(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const browser = await chromium.launch();
  const errors = [];
  try {
    const sent = [];
    const page = await openPage(browser, port, POLICY, sent, errors);

    await openTable(page, 0);
    const first = await optionsOf(page, 0, 0);
    const names = first.map((o) => o.text);
    check("no Zenith options in the monster picker", !names.some((n) => /^Zenith /.test(n)), names.join(" | "));
    check("173 monsters, no Duremudira", first.length === 173 && !names.some((n) => /Duremudira/.test(n)),
      first.length + ": " + names.filter((n) => /Duremudira/.test(n)).join(" | "));
    await page.keyboard.press("Escape");

    const formSel = (t, e, second) => "#road-table-0-" + t + " [aria-label='Form of the " + (second ? "second " : "") +
      "monster of entry " + e + "']";
    const formsOf = (sel) => page.$eval(sel, (s) => ({ values: Array.from(s.options).map((o) => o.value), disabled: s.disabled,
      hidden: s.hidden, value: s.value }));
    const row = (t, e) => "#road-table-0-" + t + " .road-entries tbody tr:nth-child(" + (e + 1) + ")";
    const cellText = (t, e, label) => page.$eval(row(t, e) + " td[data-label='" + label + "']", (td) => td.textContent.trim());
    const find = (edits, t, e) => ((edits.modes || [])[0] || { entries: [] }).entries.find((x) => x.table === t && x.entry === e);

    let f = await formsOf(formSel(0, 0));
    check("Fatalis: Normal only, so the choice is off", JSON.stringify(f.values) === '["normal"]' && f.disabled, JSON.stringify(f));
    f = await formsOf(formSel(0, 2));
    check("Rathalos: Normal and Zenith", JSON.stringify(f.values) === '["normal","zenith"]' && !f.disabled && f.value === "normal",
      JSON.stringify(f));
    f = await formsOf(formSel(0, 5));
    check("Zinogre: Normal and Musou", JSON.stringify(f.values) === '["normal","musou"]', JSON.stringify(f));
    check("Zinogre's points: 730", (await cellText(0, 5, "Points")) === "730", await cellText(0, 5, "Points"));

    // Zenith Rathalos (entry 2).
    await page.selectOption(formSel(0, 2), "zenith");
    await page.waitForTimeout(300);
    let edits = await sentEdits(page, sent);
    let e2 = find(edits, 0, 2);
    check("Zenith sends form zenith and level 64", e2 && e2.form === "zenith" && e2.level === 64 && e2.zenith === undefined,
      JSON.stringify(e2));
    check("the row shows level 64", (await cellText(0, 2, "Level")) === "64", await cellText(0, 2, "Level"));
    check("Zenith Rathalos at 64: 650 points", (await cellText(0, 2, "Points")) === "650", await cellText(0, 2, "Points"));
    const changes = await page.$eval("#road-changes", (d) => d.textContent);
    check("changes name the form", changes.indexOf("monster Rathalos → Zenith Rathalos") >= 0, changes);

    // Musou Zinogre (entry 5).
    await page.selectOption(formSel(0, 5), "musou");
    await page.waitForTimeout(300);
    edits = await sentEdits(page, sent);
    const e5 = find(edits, 0, 5);
    check("Musou sends form musou and level 55", e5 && e5.form === "musou" && e5.level === 55, JSON.stringify(e5));

    // The pair (entry 6): Zenith on Rathalos makes Khezu Zenith too.
    await page.selectOption(formSel(0, 6), "zenith");
    await page.waitForTimeout(300);
    edits = await sentEdits(page, sent);
    const e6 = find(edits, 0, 6);
    check("a Zenith pair sends both forms and level 64", e6 && e6.form === "zenith" && e6.form2 === "zenith" && e6.level === 64,
      JSON.stringify(e6));
    check("the second form shows Zenith", (await formsOf(formSel(0, 6, true))).value === "zenith");

    // Mi Ru has no Road points row.
    await optionsOf(page, 0, 0);
    await choose(page, "Mi Ru");
    check("Mi Ru: 1 per kill", (await cellText(0, 0, "Points")) === "1 per kill: no Road points for this monster",
      await cellText(0, 0, "Points"));

    // Table 1 (Zenith): Normal on Zenith Rathalos.
    await openTable(page, 1);
    await page.selectOption(formSel(1, 0), "normal");
    await page.waitForTimeout(300);
    edits = await sentEdits(page, sent);
    const t10 = find(edits, 1, 0);
    check("Normal on a Zenith entry sends form normal and level 53", t10 && t10.form === "normal" && t10.level === 53,
      JSON.stringify(t10));
    const problems = await page.$eval("#road-problems", (d) => d.textContent);
    check("no problems listed", /No problems found/.test(problems) && !/Warning/.test(problems), problems);
    await page.close();

    // A draft saved before the level lists: Rathian (entry 7) at 83 loads with a warning, not a problem.
    const page3 = await openPage(browser, port, POLICY, [], errors, { modes: [{ mode: 0, entries: [{ table: 0, entry: 7, level: 83 }] }] });
    await openTable(page3, 0);
    const listed = await page3.$eval("#road-problems", (d) => d.textContent);
    check("a saved off-list level is a warning", /No problems found/.test(listed) &&
      /Warning: Mode 0 table 0 entry 7: level 83 is not one of the levels of monster 1 in the normal form/.test(listed), listed);
    const note = await page3.$eval("#road-problems-note", (d) => d.textContent);
    check("the note counts it", note === "no problems found, 1 warning", note);
    const lv = await page3.$eval("#road-table-0-0 .road-entries tbody tr:nth-child(8) td[data-label='Level']", (td) => td.textContent.trim());
    check("the level shows with a note", lv === "83 (not one of this monster's levels)", lv);
    await page3.close();

    // A rotation that does not allow "form"/"form2".
    const narrow = Object.assign({}, POLICY, { entryFields: ["monster", "monster2", "weight", "forced"] });
    const page2 = await openPage(browser, port, narrow, [], errors);
    await openTable(page2, 0);
    const off = await page2.$eval("#road-table-0-0 [aria-label='Form of the monster of entry 2']", (s) => s.disabled);
    check("without form in the policy the form choice is off", off === true);
    await page2.close();
  } catch (error) {
    failures.push("run: " + (error && error.stack || error));
  } finally {
    await browser.close();
    server.close();
  }
  errors.forEach((e) => failures.push("page error: " + e));
  if (failures.length) {
    failures.forEach((f) => console.log("FAIL " + f));
    process.exit(1);
  }
  console.log("Road builder forms OK");
})();
