#!/usr/bin/env node
/* Checks the admin page's areas (js/admin.js "tabs", css/admin.css) in headless Chromium on the fake API of
   dev/admin-fake/ (every tool answered, made-up names), at 1280 and 390 px:

   - the five areas (Players, Game content, Events, Community, Server) and their tools, in that order; no hash opens
     the first tool; each area tab opens its first tool, then the one last used in it;
   - every tool by its old hash (#gifts ... #permissions): its area and chip marked, only its panel shown, its one-line
     lead, no page error, nothing wider than the screen; a screenshot of each (SHOTS, default
     /root/work/admin-redesign-shots/<area>-<tool>-<desktop|phone>.png);
   - deep links: #area-<key> becomes the tool's hash, #users?q=<name> searches, an id inside a tool (#fl-rules,
     #patch-slots-panel) opens that tool and its fold and scrolls to it, an unknown hash opens the default tool;
   - the area badges add up the tools' badges (open flags; new page reports and reported sets);
   - the two-click confirmation of live actions that had none (Run the job now, Pause rotations): the first click sends
     nothing and says "Click again ...", it goes back after 5 seconds, the second click sends; the Live marks;
   - roles: a moderator has no Permissions chip, a helper only the Players area (Flags, Diagnostics).

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-admin-areas.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const H = require("./admin-fake/harness.js");
const base = require("./admin-fake/fixtures-base.js");

const dir = path.join(__dirname, "admin-fake");
const fixtures = [].concat(...fs.readdirSync(dir).filter((f) => /^fixtures-.*\.js$/.test(f)).sort()
  .map((f) => require(path.join(dir, f))).filter((f) => Array.isArray(f)));
const shots = process.env.SHOTS || "/root/work/admin-redesign-shots";
const TIME = "2026-12-20T12:00:00Z";
const J = (v) => JSON.stringify(v);

const AREAS = [
  ["players", ["users", "flags", "diagnostics"]],
  ["game", ["content", "balance", "bounties", "road"]],
  ["events", ["events", "gifts", "notices"]],
  ["community", ["quests", "reports", "sets", "streamers"]],
  ["server", ["settings", "server", "audit", "permissions"]]
];
const VIEWS = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } };

const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail !== undefined ? ": " + detail : "")); };

const state = (page) => page.evaluate(() => ({
  hash: location.hash,
  area: Array.from(document.querySelectorAll(".admin-areas .tab")).filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.id.replace("area-tab-", "")).join(","),
  tool: Array.from(document.querySelectorAll(".admin-tool")).filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.id.replace("tab-", "")).join(","),
  rows: Array.from(document.querySelectorAll(".admin-tool-row")).filter((r) => !r.hidden).map((r) => r.dataset.area).join(","),
  panels: Array.from(document.querySelectorAll(".tab-panel")).filter((p) => !p.hidden).map((p) => p.id.replace("panel-", "")).join(","),
  lead: document.getElementById("admin-lead").hidden ? "" : document.getElementById("admin-lead").textContent,
  wide: document.documentElement.scrollWidth - window.innerWidth
}));

async function open(browser, site, hash, opts) {
  const o = opts || {};
  const api = H.fakeApi([].concat(o.fixtures || [], base({ role: o.role }), fixtures));
  const r = await H.openAdmin(browser, site, hash, { api, time: TIME, viewport: o.viewport || VIEWS.desktop, settle: 900 });
  return Object.assign(r, { api });
}

async function shot(page, name) {
  fs.mkdirSync(shots, { recursive: true });
  await page.addStyleTag({ content: ".site-nav{position:static !important}" });
  await page.screenshot({ path: path.join(shots, name + ".png"), fullPage: true });
}

(async () => {
  const site = await H.serve(null);
  const browser = await chromium.launch();
  try {
    /* ---- the order of areas and tools; no hash ---- */
    let r = await open(browser, site.base, "");
    const order = await r.page.evaluate(() => Array.from(document.querySelectorAll(".admin-tool-row")).map((row) =>
      [row.dataset.area, Array.from(row.querySelectorAll(".admin-tool")).map((t) => t.id.replace("tab-", ""))]));
    check("areas and tools in order", J(order) === J(AREAS), J(order));
    let s = await state(r.page);
    check("no hash: the first tool (Users) in Players", s.area === "players" && s.tool === "users" && s.panels === "users" && s.rows === "players", J(s));
    check("no hash: the lead", /^Accounts: roles/.test(s.lead), s.lead);
    // each area tab opens its first tool; coming back opens the one last used
    for (const [area, tools] of AREAS) {
      await r.page.click("#area-tab-" + area);
      await r.page.waitForTimeout(250);
      s = await state(r.page);
      check("area " + area + ": opens " + tools[0], s.area === area && s.tool === tools[0] && s.hash === "#" + tools[0] && s.panels === tools[0], J(s));
    }
    await r.page.click("#area-tab-community");
    await r.page.click("#tab-sets");
    await r.page.waitForTimeout(250);
    await r.page.click("#area-tab-players");
    await r.page.waitForTimeout(250);
    await r.page.click("#area-tab-community");
    await r.page.waitForTimeout(250);
    s = await state(r.page);
    check("an area reopens its last used tool", s.tool === "sets" && s.hash === "#sets", J(s));
    await r.page.goBack();
    await r.page.waitForTimeout(250);
    s = await state(r.page);
    check("Back goes to the tool before", s.tool === "users", J(s));
    // the area badges
    const badges = await r.page.evaluate(() => ({
      players: document.getElementById("area-count-players").hidden ? "" : document.getElementById("area-count-players").textContent,
      community: document.getElementById("area-count-community").hidden ? "" : document.getElementById("area-count-community").textContent,
      flags: document.getElementById("count-flags").textContent, reports: document.getElementById("count-reports").textContent,
      sets: document.getElementById("count-sets").textContent }));
    check("area badges add up their tools' badges", badges.players === String(Number(badges.flags)) && badges.community === String(Number(badges.reports) + Number(badges.sets)) && badges.players !== "", J(badges));
    check("no page errors (areas)", !r.errors.length, r.errors.join(" | "));
    await r.context.close();

    /* ---- every tool by its old hash, desktop and phone, with a screenshot ---- */
    for (const [view, viewport] of Object.entries(VIEWS)) {
      for (const [area, tools] of AREAS) {
        for (const tool of tools) {
          r = await open(browser, site.base, tool, { viewport });
          await r.page.waitForTimeout(400);
          s = await state(r.page);
          const lead = await r.page.getAttribute("#tab-" + tool, "data-lead");
          check(view + " #" + tool + ": area, chip and panel", s.area === area && s.tool === tool && s.rows === area && s.panels === tool && s.hash === "#" + tool, J(s));
          check(view + " #" + tool + ": the lead", s.lead === lead && !!lead, s.lead);
          check(view + " #" + tool + ": nothing wider than the screen", s.wide <= 0, s.wide + " px");
          check(view + " #" + tool + ": no page errors", !r.errors.length, r.errors.join(" | "));
          await shot(r.page, area + "-" + tool + "-" + view);
          await r.context.close();
        }
      }
    }

    /* ---- deep links ---- */
    r = await open(browser, site.base, "area-server");
    s = await state(r.page);
    check("#area-server becomes #settings", s.hash === "#settings" && s.tool === "settings", J(s));
    await r.context.close();
    r = await open(browser, site.base, "users?q=aldric");
    s = await state(r.page);
    check("#users?q= searches", s.tool === "users" && (await r.page.inputValue("#user-search")) === "aldric" && r.api.calls.some((c) => /\/api\/admin\/users\?query=aldric/.test(c.path)), J(s));
    await r.context.close();
    r = await open(browser, site.base, "fl-rules");
    await r.page.waitForTimeout(1200);
    s = await state(r.page);
    const rules = await r.page.evaluate(() => { const d = document.getElementById("fl-rules"); const b = d.getBoundingClientRect(); return { open: d.open, top: b.top, h: innerHeight }; });
    check("#fl-rules opens Flags, its fold and scrolls to it", s.tool === "flags" && s.hash === "#fl-rules" && rules.open && rules.top >= 0 && rules.top < rules.h, J([s, rules]));
    await r.context.close();
    r = await open(browser, site.base, "patch-slots-panel");
    await r.page.waitForTimeout(1200);
    s = await state(r.page);
    check("#patch-slots-panel opens Users", s.tool === "users", J(s));
    await r.context.close();
    r = await open(browser, site.base, "no-such-thing");
    s = await state(r.page);
    check("an unknown hash opens the default tool", s.tool === "users" && s.panels === "users", J(s));
    await r.context.close();

    /* ---- two-click confirmation and Live marks ---- */
    r = await open(browser, site.base, "bounties");
    await r.page.waitForSelector("#bt-run:not([hidden])");
    let from = r.api.calls.length;
    await r.page.click("#bt-run");
    await r.page.waitForTimeout(300);
    const armed = await r.page.evaluate(() => { const b = document.getElementById("bt-run"); return { text: b.textContent, armed: b.classList.contains("is-armed") }; });
    check("first click: nothing sent, asks again", !r.api.writes(from).length && armed.text === "Click again to run the job" && armed.armed, J(armed));
    await r.page.waitForTimeout(5200);
    check("after 5 seconds the button goes back", (await r.page.textContent("#bt-run")) === "Run the job now" && !(await r.page.$eval("#bt-run", (b) => b.classList.contains("is-armed"))));
    await r.page.click("#bt-run");
    await r.page.click("#bt-run");
    await r.page.waitForTimeout(400);
    check("second click sends the run", J(r.api.writes(from).map((c) => c.method + " " + c.path)) === J(["POST /api/admin/bounties/run"]), J(r.api.writes(from)));
    check("Run the job now is marked Live", await r.page.$eval("#bt-run", (b) => b.classList.contains("live-action") && getComputedStyle(b, "::before").content !== "none"));
    await r.context.close();
    r = await open(browser, site.base, "road");
    await r.page.waitForSelector("#road-cycles details");
    from = r.api.calls.length;
    const pauseLabel = await r.page.textContent("#road-pause");
    await r.page.click("#road-pause");
    await r.page.waitForTimeout(300);
    check("Pause rotations asks again first", !r.api.writes(from).length && /^Click again to (pause|resume) rotations$/.test(await r.page.textContent("#road-pause")), await r.page.textContent("#road-pause"));
    await r.page.click("#road-pause");
    await r.page.waitForTimeout(400);
    check("Pause rotations sends on the second click", r.api.writes(from).length === 1 && r.api.writes(from)[0].path === "/api/admin/road/pause", J(r.api.writes(from)) + " " + pauseLabel);
    await r.context.close();
    r = await open(browser, site.base, "gifts");
    const live = await r.page.$$eval(".live-action", (b) => b.map((x) => x.id || x.textContent.trim()));
    check("Gifts: Create the gift and End now are Live", live.includes("gift-create") && live.includes("End now"), J(live));
    check("the help is folded", await r.page.$eval("#panel-events details.admin-help", (d) => !d.open && /One main and one side/.test(d.textContent)));
    await r.context.close();

    /* ---- roles ---- */
    r = await open(browser, site.base, "permissions", { role: "moderator" });
    s = await state(r.page);
    check("moderator: no Permissions chip, #permissions opens the default tool", (await r.page.$eval("#tab-permissions", (t) => t.hidden)) && s.tool === "users", J(s));
    await r.context.close();
    const helper = { roles: ["ROLE_HELPER"], admin: false, staff: true, tools: { flags: ["view", "notes"], diagnostics: ["view"] } };
    r = await open(browser, site.base, "gifts", { fixtures: [["GET", "/api/admin/permissions/mine", helper]] });
    s = await state(r.page);
    const areas = await r.page.$$eval(".admin-areas .tab", (t) => t.filter((n) => !n.hidden).map((n) => n.id.replace("area-tab-", "")));
    const chips = await r.page.$$eval("#admin-tools-players .admin-tool", (t) => t.filter((n) => !n.hidden).map((n) => n.id.replace("tab-", "")));
    check("helper: only Players, with Flags and Diagnostics; #gifts opens Flags", J(areas) === J(["players"]) && J(chips) === J(["flags", "diagnostics"]) && s.tool === "flags", J([areas, chips, s]));
    await r.context.close();
  } finally {
    await browser.close();
    site.server.close();
  }
  if (failures.length) {
    console.log("admin areas: " + failures.length + " problem(s)");
    failures.forEach((f) => console.log("  - " + f));
    console.log("FAIL");
    process.exit(1);
  }
  console.log("admin areas OK (screenshots in " + shots + ")");
})().catch((e) => { console.error(e); process.exit(1); });
