#!/usr/bin/env node
/* Checks that the admin page sends the same requests as before its redesign: each scenario (a main action of a tab,
   in dev/admin-fake/scenarios-*.js) runs on the page as it was at OLD_REF (default 0af5fa394, the last commit before
   the redesign; served from git) and on this worktree, against the same fake API (dev/admin-fake/fixtures-*.js),
   and the writes (every request but GET: method, path with the query, body) must be the same, in the same order.
   A scenario that sends nothing on the old page is a broken scenario and fails too. The new page's two-click
   confirmations are clicked through (harness confirmClick), so one scenario serves both pages. A scenario with
   compare: "all" compares its GETs too (filters, paging), everything it sent after the page settled.
   ONLY_OLD=1 runs the old page only (to write a scenario).

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-admin-requests.js [name filter]

   Exit code 0 = every scenario sends the same requests, 1 = a difference (printed). */
"use strict";

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const H = require("./admin-fake/harness.js");
const base = require("./admin-fake/fixtures-base.js");

const dir = path.join(__dirname, "admin-fake");
const load = (prefix) => fs.readdirSync(dir).filter((f) => f.startsWith(prefix) && f.endsWith(".js")).sort()
  .map((f) => require(path.join(dir, f)));
const fixtures = [].concat(...load("fixtures-").filter((f) => Array.isArray(f)));
const scenarios = [].concat(...load("scenarios-"));
const filter = process.argv[2] || "";
const TIME = "2026-12-20T12:00:00Z";
const J = (v) => JSON.stringify(v);

async function runOne(browser, site, s) {
  const api = H.fakeApi([].concat(s.fixtures || [], base(), fixtures));
  const { page, errors, context } = await H.openAdmin(browser, site, s.hash, { api, time: TIME, viewport: s.viewport });
  const from = api.calls.length;
  const ui = {
    page, api,
    click: (sel, o) => H.confirmClick(page, api, sel, o),
    settle: (ms) => page.waitForTimeout(ms || 300)
  };
  let failed = null;
  try { await s.run(page, ui); } catch (e) { failed = String(e && e.message || e).split("\n")[0]; }
  await page.waitForTimeout(300);
  const sent = s.compare === "all" ? api.calls.slice(from) : api.writes(from);
  const writes = sent.map((c) => ({ method: c.method, path: c.path, body: c.body }));
  await context.close();
  return { writes, errors, failed };
}

(async () => {
  const oldSite = await H.serve(H.OLD_REF);
  const newSite = await H.serve(null);
  const browser = await chromium.launch();
  const problems = [];
  let ran = 0;
  try {
    for (const s of scenarios) {
      if (filter && !s.name.includes(filter)) continue;
      ran++;
      const before = await runOne(browser, oldSite.base, s);
      const after = process.env.ONLY_OLD ? before : await runOne(browser, newSite.base, s);
      const same = J(before.writes) === J(after.writes);
      const line = (same && before.writes.length && !before.failed && !after.failed ? "ok   " : "FAIL ") + s.name + "  (" + before.writes.length + " write" + (before.writes.length === 1 ? "" : "s") + ")";
      console.log(line);
      if (before.failed) problems.push(s.name + ": the scenario failed on the old page: " + before.failed);
      if (after.failed) problems.push(s.name + ": the scenario failed on the new page: " + after.failed);
      if (!before.writes.length) problems.push(s.name + ": nothing sent on the old page (a broken scenario)");
      if (!same) problems.push(s.name + ":\n    old " + J(before.writes) + "\n    new " + J(after.writes));
      if (after.errors.length) problems.push(s.name + ": page errors on the new page: " + after.errors.join(" | "));
    }
  } finally {
    await browser.close();
    oldSite.server.close();
    newSite.server.close();
  }
  if (!ran) problems.push("no scenario matched" + (filter ? " " + J(filter) : ""));
  if (problems.length) {
    console.log("\nadmin requests: " + problems.length + " problem(s)");
    problems.forEach((p) => console.log("  - " + p));
    console.log("FAIL");
    process.exit(1);
  }
  console.log("\nadmin requests OK (" + ran + " scenarios, old " + H.OLD_REF + " vs this worktree)");
})().catch((e) => { console.error(e); process.exit(1); });
