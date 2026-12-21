#!/usr/bin/env node
/* Checks "Finished testing" for custom quests (API README "Custom quest finished testing") in headless Chromium against
   a fake API, with made-up quests (no game data):

   - account page: a testing quest has "Finished testing", pending, approved and expired ones do not; its click opens
     a small form in the row (verdict, note) and sends nothing, with no browser dialog; Cancel closes it; Send posts
     /finish for that id with the verdict and note; after the reload the row reads "finished testing", "Finished
     <date>", has "Back to testing" (posts /resubmit) and Delete, and the draft reads "finished testing v2";
   - an API without the feature (no finishedAt field): no "Finished testing" button;
   - admin: a "Finished testing" filter; the row says "finished testing", lists who finished which version with the
     verdict and note, and offers Publish and Reject;
   - the account page's limit text says ten;
   - no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-quest-finished.js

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

const jwt = (exp) => "e30." + Buffer.from(JSON.stringify({ exp })).toString("base64url") + ".x";
const TOKEN = jwt(4102444800); // 2100
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };
const text = (page, sel) => page.textContent(sel).then((t) => (t || "").replace(/\s+/g, " ").trim());
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 5000 }).catch(() => {});

function freshApi(old) {
  const sub = (id, title, status, version, extra) => Object.assign({ id, title, status, note: null,
    submittedAt: "2026-11-01T10:00:00Z", reviewedAt: null, size: 4096, lastActivity: "2026-11-01T10:00:00Z",
    expiresAt: status === "testing" ? "2026-11-20T10:00:00Z" : null, remindedAt: null, expiredAt: null,
    canResubmit: false, version, draftId: null }, old ? {} : { finishedAt: null }, extra || {});
  return {
    calls: [],
    submissions: [
      sub(1, "Polar Sea Migration", "testing", 2, { draftId: 7 }),
      sub(2, "Waiting one", "pending", 1),
      sub(3, "Old hunt", "expired", 1, { expiredAt: "2026-10-20T10:00:00Z", canResubmit: true }),
      sub(4, "Published", "approved", 4)
    ],
    drafts: [{ id: 7, sourceQuestId: 0, variant: "d0", revision: 5, updatedAt: "2026-11-12T10:00:00Z",
      title: "Polar Sea Migration", lastActivity: "2026-11-12T10:00:00Z", submission: { id: 1, status: "testing", version: 2 } }],
    admin: [
      { id: 1, title: "Polar Sea Migration", status: "ready", note: null, account: "author", size: 4096,
        submittedAt: "2026-11-01T10:00:00Z", reviewedAt: null, expiresAt: null, questType: 18, mark: 0, version: 2,
        finishedTesting: [{ account: "author", version: 2, verdict: "problems", note: "Boss never spawns in area 3.",
          finishedAt: "2026-11-29T10:00:00Z" }, { account: "author", version: 1, verdict: "works", note: null,
          finishedAt: "2026-11-20T10:00:00Z" }] },
      { id: 5, title: "Still testing", status: "testing", note: null, account: "other", size: 4096,
        submittedAt: "2026-11-01T10:00:00Z", reviewedAt: null, expiresAt: "2026-11-20T10:00:00Z", questType: 18, mark: 0,
        version: 1, finishedTesting: [] }
    ]
  };
}

function fakeApi(page, api) {
  return page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    const p = url.pathname;
    const reply = (status, body) => route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
    if (/quest|admin/.test(p)) api.calls.push({ method: req.method(), path: p + url.search, body: req.postData() });
    let m;
    if (p === "/api/account/quest-submissions" && req.method() === "GET") return reply(200, api.submissions);
    if ((m = p.match(/^\/api\/account\/quest-submissions\/(\d+)\/finish$/)) && req.method() === "POST") {
      const s = api.submissions.find((x) => x.id === Number(m[1]));
      s.status = "ready"; s.finishedAt = "2026-11-30T10:00:00Z"; s.expiresAt = null;
      api.drafts.forEach((d) => { if (d.submission && d.submission.id === s.id) d.submission.status = "ready"; });
      return reply(200, { id: s.id, status: "ready", version: s.version, finishedAt: s.finishedAt });
    }
    if ((m = p.match(/^\/api\/account\/quest-submissions\/(\d+)\/resubmit$/)) && req.method() === "POST") {
      const s = api.submissions.find((x) => x.id === Number(m[1]));
      s.status = "testing"; s.expiresAt = "2026-12-14T10:00:00Z";
      return reply(200, { id: s.id, status: "testing" });
    }
    if (p === "/api/account/quest-drafts" && req.method() === "GET") return reply(200, api.drafts);
    if (p === "/api/admin/quest-submissions") {
      const status = url.searchParams.get("status");
      return reply(200, api.admin.filter((x) => status === "all" || x.status === status));
    }
    if (p === "/api/admin/quest-submissions/event-slots") return reply(200, { used: 449, cap: 2048, free: 1599 });
    if (p === "/api/users/self") return reply(200, { username: "boss" });
    if (p === "/api/account") return reply(200, { name: "author", roles: ["ROLE_USER"], characters: 0, lastLogin: null });
    if (p.startsWith("/api/public/")) return reply(200, []);
    return reply(200, p.endsWith("/distributions") ? { global: [], targeted: [] } : []);
  });
}

async function open(browser, url, api) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: "en-US" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((t) => localStorage.setItem("hvmhfz.token", t), TOKEN);
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
  await fakeApi(page, api);
  await page.goto(url);
  return { page, errors };
}

const rowsOf = (page) => page.$$eval("#quest-submit-list tr", (trs) => trs.map((tr) => tr.textContent.replace(/\s+/g, " ").trim()));
const POLAR = "#quest-submit-list tr:has-text('Polar Sea')";

async function account(browser, base) {
  const api = freshApi(false);
  const { page, errors } = await open(browser, base + "/account.html#quests", api);
  await until(page, () => /Polar/.test(document.getElementById("quest-submit-list").textContent));
  let rows = await rowsOf(page);
  const rowOf = (t) => rows.find((r) => r.startsWith(t)) || "";
  check("testing quest has Finished testing", rowOf("Polar Sea Migration").includes("Finished testing"), rowOf("Polar Sea Migration"));
  for (const t of ["Waiting one", "Old hunt", "Published"]) {
    check(t + " has no Finished testing", !rowOf(t).includes("Finished testing"), rowOf(t));
  }
  const intro = await text(page, "#quest-submit-panel");
  check("the limit text says ten", intro.includes("Up to ten waiting for review or in testing") && intro.includes("neither do quests you marked Finished testing"), intro.slice(0, 300));

  let dialogs = 0;
  page.on("dialog", (d) => { dialogs++; d.dismiss(); });
  await page.click(POLAR + " button:has-text('Finished testing')");
  check("the click opens the form in the row", await page.isVisible(POLAR + " .quest-finish-form select"));
  check("the click sends nothing", !api.calls.some((c) => c.method === "POST"));
  const asked = await text(page, "#quest-submit-note");
  check("the note explains, naming quest and version", asked.includes("“Polar Sea Migration” (v2)") && asked.includes("slot"), asked);
  await page.click(POLAR + " .quest-finish-form button:has-text('Cancel')");
  check("Cancel closes the form", !(await page.isVisible(POLAR + " .quest-finish-form")));
  check("Cancel brings the button back", await page.isVisible(POLAR + " button:has-text('Finished testing')"));

  await page.click(POLAR + " button:has-text('Finished testing')");
  await page.selectOption(POLAR + " .quest-finish-form select", "problems");
  await page.fill(POLAR + " .quest-finish-form input", "Boss never spawns in area 3.");
  await page.click(POLAR + " .quest-finish-form button:has-text('Send')");
  await until(page, () => /finished testing/.test(document.getElementById("quest-submit-list").textContent));
  const sent = api.calls.find((c) => c.method === "POST" && c.path === "/api/account/quest-submissions/1/finish");
  check("Send posts /finish for quest 1", !!sent, JSON.stringify(api.calls.filter((c) => c.method !== "GET")));
  let body = {};
  try { body = JSON.parse((sent && sent.body) || "{}"); } catch (e) { /* checked below */ }
  check("with the verdict and note", body.verdict === "problems" && body.note === "Boss never spawns in area 3.", sent && sent.body);
  const said = await text(page, "#quest-submit-note");
  check("the note says it is finished and the slot free", /^Marked “Polar Sea Migration” \(v2\) as finished testing\. Its testing slot is free/.test(said), said);
  rows = await rowsOf(page);
  const polar = rowOf("Polar Sea Migration");
  check("the row reads finished testing", polar.includes("finished testing") && polar.includes("Finished"), polar);
  check("the row offers Back to testing and Delete", polar.includes("Back to testing") && polar.includes("Delete"), polar);
  check("no Keep testing or Finished testing on it", !polar.includes("Keep testing") && !polar.includes("Finished testing"), polar);
  await until(page, () => /finished testing v2/.test(document.getElementById("quest-draft-list").textContent));
  check("the draft reads finished testing v2", (await text(page, "#quest-draft-list")).includes("finished testing v2"),
    await text(page, "#quest-draft-list"));

  await page.click(POLAR + " button:has-text('Back to testing')");
  await until(page, () => /Keep testing/.test(document.querySelector("#quest-submit-list tr").textContent));
  check("Back to testing posts /resubmit for quest 1",
    api.calls.some((c) => c.method === "POST" && c.path === "/api/account/quest-submissions/1/resubmit"));
  rows = await rowsOf(page);
  check("back in testing, with Finished testing again", rowOf("Polar Sea Migration").includes("Finished testing"), rowOf("Polar Sea Migration"));
  check("no browser dialog", dialogs === 0, String(dialogs));
  check("no page errors", !errors.length, errors.join("; "));
  await page.close();
}

async function oldApi(browser, base) {
  const api = freshApi(true);
  const { page, errors } = await open(browser, base + "/account.html#quests", api);
  await until(page, () => /Polar/.test(document.getElementById("quest-submit-list").textContent));
  const rows = await rowsOf(page);
  check("old API: no Finished testing", !rows.some((r) => r.includes("Finished testing")), rows.join(" | "));
  check("old API: Keep testing still there", rows.some((r) => r.includes("Keep testing")), rows.join(" | "));
  check("old API: no page errors", !errors.length, errors.join("; "));
  await page.close();
}

async function admin(browser, base) {
  const api = freshApi(false);
  const { page, errors } = await open(browser, base + "/admin.html#quests", api);
  await until(page, () => /Still testing/.test(document.getElementById("quests-body").textContent));
  check("admin: Testing has no finished list on an unfinished quest", !(await text(page, "#quests-body")).includes("Finished by"),
    await text(page, "#quests-body"));
  check("admin: Finished testing filter", await page.isVisible("#quests-filter .chip[data-status='ready']"));
  await page.click("#quests-filter .chip[data-status='ready']");
  await until(page, () => /Polar/.test(document.getElementById("quests-body").textContent));
  // The tab loads every quest once (?status=all) and the chip filters them on the page (admin panel v2, Dec 2026).
  check("admin: asks for every quest", api.calls.some((c) => c.path === "/api/admin/quest-submissions?status=all"));
  check("admin: Finished testing shows only finished quests", !(await text(page, "#quests-body")).includes("Still testing"),
    await text(page, "#quests-body"));
  const row = await text(page, "#quests-body tr:has-text('Polar Sea')");
  check("admin: the row says finished testing", row.includes("finished testing"), row);
  check("admin: who finished v2, verdict and note", /Finished by author · v2 · has problems · .*“Boss never spawns in area 3\.”/.test(row), row);
  check("admin: the earlier version's record too", /Finished by author · v1 · works/.test(row), row);
  check("admin: Publish and Reject offered", await page.isVisible("#quests-body tr:has-text('Polar Sea') button:has-text('Publish')")
    && await page.isVisible("#quests-body tr:has-text('Polar Sea') button:has-text('Reject')"));
  check("admin: no page errors", !errors.length, errors.join("; "));
  await page.close();
}

(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  try {
    await account(browser, base);
    await oldApi(browser, base);
    await admin(browser, base);
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) {
    console.log(failures.join("\n"));
    console.log(failures.length + " difference(s)");
    process.exit(1);
  }
  console.log("quest finished testing OK");
})().catch((e) => { console.error(e); process.exit(1); });
