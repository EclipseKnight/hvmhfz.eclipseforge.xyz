#!/usr/bin/env node
/* Checks the admin Custom quests tab (js/admin-quests.js, js/admin-quest-view.js, admin.html #panel-quests) in headless
   Chromium on a fake API with the shapes of the API's admin quest moves (branch admin-quests-v2: GET
   /api/admin/quest-submissions?status=all, /moves, /{id}/history, /{id}/contents?copy=, /{id}/file?copy=, POST
   /{id}/status; made-up names), at 1280 and 390 px:

   - one list call (?status=all); the status chips carry their counts and filter on the page; the tab count is the
     quests waiting for a decision (finished testing + pending);
   - the rows name the author by character (never the account name) and show the quest id in game;
   - search by title, character, #id and quest id; "Nothing matches the search."; the sort;
   - Details: the facts, the history (who, from, to, note), the decoded contents of the approved copy (text, map,
     supply box, the reward group with item names and chances, a large monster with its Zenith form) and of the
     testing copy (no reward entries), both downloads (the file call and the file name);
   - Move to: only the targets of the move table for the quest's status, the help line, a two-click confirm, the
     POST with status and note, the list and the details loaded again; a refused move shows the API's reason;
   - a moderator (view only) gets no Move form; an API from before the moves (404) still lists and shows Details
     with "needs the server update";
   - no page error, nothing wider than the screen; screenshots in SHOTS (default /root/work/admin-quests-shots/).

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-admin-quests.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const H = require("./admin-fake/harness.js");
const base = require("./admin-fake/fixtures-base.js");

const shots = process.env.SHOTS || "/root/work/admin-quests-shots";
const TIME = "2026-12-21T18:00:00Z";
const VIEWS = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } };
const CONTENTS = JSON.parse(fs.readFileSync(path.join(__dirname, "admin-fake", "quest-contents-00001d0.json"), "utf8"));

const failures = [];
let passed = 0;
const check = (label, ok, detail) => { if (ok) passed++; else failures.push(label + (detail !== undefined ? ": " + detail : "")); };

const MOVES = {
  testing: ["pending", "approved", "rejected"], ready: ["testing", "approved", "rejected"],
  pending: ["testing", "approved", "rejected"], approved: ["testing", "pending", "retired"],
  retired: ["approved", "testing"], rejected: ["pending", "testing"], expired: ["testing"], deleted: ["testing"]
};

function quest(id, title, status, o) {
  return Object.assign({ id, title, status, note: null, account: "login" + id, discordId: null,
    authorCharacter: "Hunter" + id, size: 12256, submittedAt: "2026-12-0" + (id % 9 + 1) + "T10:00:00Z",
    reviewedAt: null, retiredAt: null, version: 1, questId: 65000 + id, deletedAt: null, questType: 18, mark: 0,
    lastActivity: "2026-12-10T10:00:00Z", expiresAt: status === "testing" ? "2026-12-24T10:00:00Z" : null,
    remindedAt: null, expiredAt: null, canResubmit: false, finishedTesting: [] }, o || {});
}

function state() {
  return {
    quests: [
      quest(12, "Rathalos at dawn", "approved", { reviewedAt: "2026-12-05T10:00:00Z", version: 3 }),
      quest(14, "Polar Sea Migration", "testing"),
      quest(15, "Desert sprint", "ready", { finishedTesting: [{ account: "login15", version: 1, verdict: "works", note: null, finishedAt: "2026-12-12T10:00:00Z" }] }),
      quest(16, "Old swamp run", "pending"),
      quest(17, "Too easy", "rejected", { note: "Needs a harder monster." }),
      quest(18, "Retired classic", "retired", { retiredAt: "2026-12-08T10:00:00Z" }),
      quest(19, "Gone one", "deleted", { deletedAt: "2026-12-09T10:00:00Z" }),
      quest(20, "Forgotten", "expired", { expiredAt: "2026-12-07T10:00:00Z", canResubmit: true }),
      quest(21, "Night hunt", "testing", { authorCharacter: null })
    ],
    moved: [],
    refuse: null
  };
}

/** The decoded file, with one large monster (Rathalos, Zenith form) added so the monster table is drawn. */
function contents(copy) {
  const m = JSON.parse(JSON.stringify(CONTENTS[copy]));
  m.largeSpawnAreas[0].monsterIds = [11, 0, 0, 0, 0];
  m.largeSpawnAreas[0].spawns = [{ monsterId: 11, count: 1, areaId: 113, position: [100.5, 0, 2000] }];
  m.body.monsterVariants = [16, 0, 0, 0, 0];
  return m;
}

function fakeQuests(s, opts) {
  const o = opts || {};
  const find = (id) => s.quests.find((q) => q.id === Number(id));
  if (o.old) {
    return [["GET", "/api/admin/quest-submissions", (req) => {
      const st = req.query.get("status");
      return s.quests.filter((q) => st === "all" || q.status === st).map((q) => {
        const c = Object.assign({}, q); delete c.questId; return c;
      });
    }], ["GET", "/api/admin/quest-submissions/event-slots", { used: 449, cap: 2048, free: 1599 }]];
  }
  return [
    ["GET", "/api/admin/quest-submissions", (req) => s.quests.filter((q) => req.query.get("status") === "all" || q.status === req.query.get("status"))],
    ["GET", "/api/admin/quest-submissions/event-slots", { used: 449, cap: 2048, free: 1599 }],
    ["GET", "/api/admin/quest-submissions/moves", MOVES],
    ["GET", /^\/api\/admin\/quest-submissions\/(\d+)\/history$/, (req, m) => {
      const q = find(m[1]);
      const changes = [{ from: null, to: "testing", version: 1, actor: "login" + q.id, note: null, at: "2026-12-01T10:00:00Z" }];
      if (q.status === "approved") changes.push({ from: "testing", to: "approved", version: 3, actor: "boss", note: "Great quest", at: "2026-12-05T10:00:00Z" });
      s.moved.filter((x) => x.id === q.id).forEach((x) => changes.push({ from: x.from, to: x.to, version: q.version, actor: "boss", note: x.note || null, at: TIME }));
      return { id: q.id, status: q.status, version: q.version, changes,
        dates: { submittedAt: q.submittedAt, reviewedAt: q.reviewedAt, reviewedBy: q.reviewedAt ? "boss" : null,
          retiredAt: q.retiredAt, retiredBy: null, expiredAt: q.expiredAt, deletedAt: q.deletedAt, lastActivity: q.lastActivity } };
    }],
    ["GET", /^\/api\/admin\/quest-submissions\/(\d+)\/contents$/, (req, m) => {
      const copy = req.query.get("copy") || "approved";
      return { id: Number(m[1]), questId: 65000 + Number(m[1]), copy, size: 12256, model: contents(copy) };
    }],
    ["GET", /^\/api\/admin\/quest-submissions\/(\d+)\/file$/, () => ({ status: 200, json: { fake: "bytes" } })],
    ["POST", /^\/api\/admin\/quest-submissions\/(\d+)\/status$/, (req, m) => {
      if (s.refuse) return { status: 409, json: { message: s.refuse } };
      const q = find(m[1]);
      const from = q.status;
      q.status = req.body.status;
      q.note = req.body.note || null;
      s.moved.push({ id: q.id, from, to: q.status, note: req.body.note });
      return { id: q.id, from, status: q.status, questId: q.questId, inGame: q.status === "approved" ? "everyone" : q.status === "testing" ? "author" : "nobody" };
    }]
  ];
}

const text = (page, sel) => page.locator(sel).first().textContent().then((t) => (t || "").replace(/\s+/g, " ").trim()).catch(() => "");
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 5000 }).catch(() => {});

async function open(browser, site, view, s, opts) {
  const o = opts || {};
  const api = H.fakeApi([].concat(base({ role: o.role }), fakeQuests(s, o)));
  const r = await H.openAdmin(browser, site, "quests", { api, time: TIME, viewport: VIEWS[view], settle: 900, user: o.role === "moderator" ? "mod" : "boss" });
  await until(r.page, () => /Polar Sea/.test(document.getElementById("quests-body").textContent));
  return Object.assign(r, { api });
}

async function shot(page, name) {
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, name + ".png"), fullPage: true });
}

async function main(browser, site, view) {
  const s = state();
  const { page, errors, api, context } = await open(browser, site, view, s);
  const tag = view + ": ";

  const listCalls = api.calls.filter((c) => c.path.startsWith("/api/admin/quest-submissions?"));
  check(tag + "one list call, every status", listCalls.length === 1 && listCalls[0].path.endsWith("?status=all"), JSON.stringify(listCalls));
  check(tag + "Testing chip counts 2", (await text(page, "#quests-filter .chip[data-status='testing']")) === "Testing 2", await text(page, "#quests-filter .chip[data-status='testing']"));
  check(tag + "All chip counts 9", (await text(page, "#quests-filter .chip[data-status='all']")) === "All 9");
  check(tag + "tab counts the quests waiting for a decision", (await text(page, "#count-quests")) === "(2)", await text(page, "#count-quests"));
  const body = await text(page, "#quests-body");
  check(tag + "testing rows only", body.includes("Polar Sea") && body.includes("Night hunt") && !body.includes("Rathalos"), body);
  check(tag + "author by character", body.includes("Hunter14") && body.includes("(no character)"), body);
  check(tag + "never the account name", !/login\d/.test(body), body);
  check(tag + "quest id in game and submission id", body.includes("65014") && body.includes("#14"), body);
  if (view === "desktop") await shot(page, "quests-list-desktop");

  // Search and sort.
  await page.click("#quests-filter .chip[data-status='all']");
  await until(page, () => /Rathalos/.test(document.getElementById("quests-body").textContent));
  await page.fill("#quests-search", "65018");
  await until(page, () => !/Polar/.test(document.getElementById("quests-body").textContent));
  check(tag + "search by quest id", (await page.locator("#quests-body tr").count()) === 1 && (await text(page, "#quests-body")).includes("Retired classic"), await text(page, "#quests-body"));
  await page.fill("#quests-search", "hunter15");
  await until(page, () => /Desert/.test(document.getElementById("quests-body").textContent));
  check(tag + "search by character", (await text(page, "#quests-body")).includes("Desert sprint") && (await page.locator("#quests-body tr").count()) === 1);
  await page.fill("#quests-search", "zzz nothing");
  await until(page, () => /Nothing matches/.test(document.getElementById("quests-body").textContent));
  check(tag + "nothing matches", (await text(page, "#quests-body")).includes("Nothing matches the search."));
  await page.fill("#quests-search", "");
  await page.selectOption("#quests-sort", "title");
  await page.waitForTimeout(300);
  check(tag + "sort by title", (await text(page, "#quests-body tr:first-child td:first-child")).startsWith("Desert sprint"), await text(page, "#quests-body tr:first-child td:first-child"));
  await page.selectOption("#quests-sort", "oldest");

  // Details of the approved quest.
  await page.click("#quests-filter .chip[data-status='approved']");
  await until(page, () => /Rathalos/.test(document.getElementById("quests-body").textContent));
  await page.click("#quests-body tr:has-text('Rathalos') button.aq-details");
  await until(page, () => /Hunter Basics 101/.test((document.getElementById("quest-detail") || {}).textContent || ""));
  await until(page, () => /Great quest/.test((document.getElementById("quest-detail") || {}).textContent || ""));
  const detail = await text(page, "#quest-detail");
  check(tag + "details: quest id and who sees it", detail.includes("Quest id 65012 · seen by everyone"), detail.slice(0, 400));
  check(tag + "details: author by character, also in the history", detail.includes("Hunter12") && !/login12/.test(detail) && detail.includes("by the author (Hunter12)"), detail.slice(0, 900));
  check(tag + "details: history with who and note", /testing → approved \(v3\) · by boss “Great quest”/.test(detail), detail);
  check(tag + "details: the title text", detail.includes("Hunter Basics 101"));
  check(tag + "details: the map by name", /Jungle \(day\) \(6\)/.test(detail), detail.match(/Map[^·]{0,60}/));
  check(tag + "details: time limit in minutes", detail.includes("50 minutes (90000)"));
  check(tag + "details: supply box items named", /Supply box.*\(657\)/.test(detail), "");
  check(tag + "details: reward chances", detail.includes("70% (weight 70)") && /always paid on a clear/.test(detail));
  check(tag + "details: Zenith Rathalos", /Rathalos \(11\).*Zenith/.test(detail), detail.match(/Large monsters.{0,200}/));
  check(tag + "details: the stat table note", detail.includes("the file holds no HP"));
  const other = await text(page, "#quest-detail .aq-section:has-text('Other fields')");
  check(tag + "details: other fields with their names", other.includes("body.listFlags") && other.includes("Quest list row flags"), other.slice(0, 300));
  check(tag + "move targets are the table's", JSON.stringify(await page.$$eval("#aq-move-to option", (os) => os.map((x) => x.value))) === JSON.stringify(MOVES.approved));
  check(tag + "help for testing", (await text(page, ".aq-move-help")).includes("14-day expiry starts again"));
  if (view === "desktop") await shot(page, "quest-details-desktop");
  if (view === "phone") await shot(page, "quest-details-phone");

  // The testing copy.
  await page.click("#quest-detail .chip[data-copy='testing']");
  await until(page, () => /testing copy pays no items/.test(document.getElementById("quest-detail").textContent));
  check(tag + "testing copy: no reward entries", (await text(page, "#quest-detail")).includes("No entries (the testing copy pays no items)."));
  check(tag + "asked for the testing copy", api.calls.some((c) => /\/12\/contents\?copy=testing$/.test(c.path)));

  // Download.
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 5000 }).catch(() => null),
    page.click("#quest-detail button:has-text('Download testing file')")]);
  check(tag + "download: the file call", api.calls.some((c) => /\/12\/file\?copy=testing$/.test(c.path)));
  check(tag + "download: named after the quest id", dl && dl.suggestedFilename() === "65012d0-v3-testing.bin", dl && dl.suggestedFilename());

  // Move it back to testing, with a note: two clicks, one POST.
  await page.selectOption("#aq-move-to", "testing");
  await page.fill("#aq-move-note", "Fix the reward table");
  const before = api.calls.length;
  await page.click("#quest-detail .aq-move button[type=submit]");
  await page.waitForTimeout(300);
  check(tag + "first click sends nothing", api.writes(before).length === 0);
  check(tag + "first click asks again", /Click again to move it to testing/.test(await text(page, "#quest-detail .aq-move button[type=submit]")));
  await page.click("#quest-detail .aq-move button[type=submit]");
  await until(page, () => /approved → testing/.test(document.getElementById("quest-detail").textContent));
  const writes = api.writes(before);
  check(tag + "one POST with status and note", writes.length === 1 && writes[0].path === "/api/admin/quest-submissions/12/status"
    && writes[0].body.status === "testing" && writes[0].body.note === "Fix the reward table", JSON.stringify(writes));
  check(tag + "details reopened with the new status", (await text(page, "#quest-detail")).includes("seen by its author"), (await text(page, "#quest-detail")).slice(0, 300));
  check(tag + "the list loaded again", api.calls.slice(before).some((c) => c.path === "/api/admin/quest-submissions?status=all"));
  check(tag + "the history shows the move", (await text(page, "#quest-detail")).includes("approved → testing (v3) · by boss “Fix the reward table”"));
  check(tag + "chips counted again", (await text(page, "#quests-filter .chip[data-status='testing']")) === "Testing 3");

  // A refused move shows the API's reason.
  s.refuse = "Submission #14 of the same quest draft is already waiting or in testing.";
  await page.selectOption("#aq-move-to", "pending");
  await page.click("#quest-detail .aq-move button[type=submit]");
  await page.click("#quest-detail .aq-move button[type=submit]");
  await until(page, () => /same quest draft/.test(document.getElementById("quest-detail").textContent));
  check(tag + "refused move: the reason", (await text(page, ".aq-move-out")).includes("same quest draft"), await text(page, ".aq-move-out"));

  check(tag + "nothing wider than the screen", (await wide(page)) <= 0, await wide(page));
  await page.click("#quest-detail button:has-text('Back to the list')");
  check(tag + "back to the list closes details", await page.isHidden("#quest-detail"));
  check(tag + "no page errors", !errors.length, errors.join("; "));
  await context.close();
}

async function moderator(browser, site) {
  const s = state();
  const { page, errors, context } = await open(browser, site, "desktop", s, { role: "moderator" });
  await page.click("#quests-body tr:has-text('Polar Sea') button.aq-details");
  await until(page, () => /Hunter Basics 101/.test((document.getElementById("quest-detail") || {}).textContent || ""));
  check("moderator: details open", (await text(page, "#quest-detail")).includes("Hunter Basics 101"));
  check("moderator: no Move form", (await page.locator("#quest-detail .aq-move").count()) === 0);
  check("moderator: no page errors", !errors.length, errors.join("; "));
  await context.close();
}

async function oldApi(browser, site) {
  const s = state();
  const { page, errors, context } = await open(browser, site, "desktop", s, { old: true });
  const body = await text(page, "#quests-body");
  check("old API: the list", body.includes("Polar Sea") && body.includes("65014"), body);
  await page.click("#quests-body tr:has-text('Polar Sea') button.aq-details");
  await until(page, () => /server update/.test((document.getElementById("quest-detail") || {}).textContent || ""));
  const d = await text(page, "#quest-detail");
  check("old API: no Move form", (await page.locator("#quest-detail .aq-move").count()) === 0);
  check("old API: says the server update is needed", d.includes("The contents need the server update.") && d.includes("The history needs the server update."), d);
  check("old API: no page errors", !errors.length, errors.join("; "));
  await context.close();
}

(async () => {
  const { server, base: site } = await H.serve(null);
  const browser = await chromium.launch();
  try {
    await main(browser, site, "desktop");
    await main(browser, site, "phone");
    await moderator(browser, site);
    await oldApi(browser, site);
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) {
    console.log(failures.join("\n"));
    console.log(failures.length + " difference(s), " + passed + " passed");
    process.exit(1);
  }
  console.log("admin custom quests: " + passed + " checks passed; screenshots in " + shots);
})().catch((e) => { console.error(e); process.exit(1); });
