#!/usr/bin/env node
/* Checks the guild tools in headless Chromium against a fake API with the shapes of the API README
   "Guild management": the account page's Guild part (js/account.js, js/account-guild.js, redesign 19 Dec 2026) and
   the guild directory (js/guilds.js).

   - Leader: the card's head (Rank from rank RP, "N of LIMIT members", Recruiting, "You: Leader", what you can do);
     Applications first: one card per applicant (HR, GR, weapon, link), Accept/Deny ask first (Cancel sends nothing)
     and POST .../accept and .../deny, an applicant in another guild can't be accepted ("In another guild"), a full
     guild can't accept ("Guild full"), "Deny old applications" POSTs {days}; Settings: the recruiting switch PUTs
     {recruiting}, the comment counts Shift-JIS bytes, Save is off over 96 and PUTs {comment}; the API's message
     shows on the card after the reload, a refusal (409) as an error; Members: leader, sub-leader, recruiter in
     that order, the online dot, "You", HR/GR/weapon, an SC Rank only when the API sends towerRank; the record and
     "Done in game" folds; the character card says "2 applications".
   - Recruiter: applications and the switch, no comment box, no "Deny old applications". Member: no applications
     and no settings, a line saying who handles them. Older API (no role fields): no manage parts, no errors.
   - The Guild part follows the picked character: a character in no guild gets the "find a guild" box (link to
     the directory with active=30); an account with no guild too; a failed guild load shows the error with
     Try again, which loads it; a long roster gets the member search, which filters rows and says when none match.
   - My applications: listed with Withdraw (asks, then DELETE), hidden when there are none or the endpoint is
     missing.
   - Phone (390px): nothing in the Guild part passes the screen, for the leader, member and no-guild views.
   - Directory: ?active=30&sort=active preset the selects and the request; the Active select sends active=N; tiles
     show "Last active" and "Active this week"; a guild page has "How to join" (steps when recruiting, "not
     recruiting" otherwise); the public roster has the dot, Sub-leader, HR, GR and weapon.
   - No page errors anywhere.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-account-guild.js
     SHOTS=/root/work/guild-mgmt-shots NODE_PATH=... node dev/check-account-guild.js   (also saves screenshots of the
     leader, member and no-guild views and a guild page, desktop and phone)

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const SHOTS = process.env.SHOTS || "";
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
const TOKEN = jwt(4102444800);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };
const J = JSON.stringify;
const recent = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();

// API order is the guild's member order; the page puts the leader, sub-leaders and recruiters first.
const MEMBERS = [
  { characterId: 30, name: "Scout", rank: "Recruiter", recruiter: true, joinedAt: "2026-10-03T10:00:00Z", lastLogin: "2026-11-14T07:00:00Z",
    rpToday: 0, rpYesterday: 0, hr: 500, gr: 100, weapon: "Bow", online: false, own: false },
  { characterId: 10, name: "Lead", rank: "Leader", recruiter: false, joinedAt: "2026-10-01T10:00:00Z", lastLogin: "2026-11-15T08:00:00Z",
    rpToday: 3, rpYesterday: 5, hr: 999, gr: 500, weapon: "Great Sword", online: false, own: true },
  { characterId: 20, name: "Second", rank: "Sub-leader", recruiter: false, joinedAt: "2026-10-02T10:00:00Z", lastLogin: "2026-11-15T07:00:00Z",
    rpToday: 0, rpYesterday: 0, hr: 700, gr: 200, weapon: "Lance", online: true, own: false }
];
const APPS = [
  { characterId: 50, name: "Hopeful", hr: 200, gr: 10, weapon: "Hammer", lastLogin: "2026-11-15T06:00:00Z", online: true,
    appliedAt: "2026-11-14T06:00:00Z", inGuild: false },
  { characterId: 70, name: "Elsewhere", hr: 400, gr: 50, weapon: "Tonfa", lastLogin: "2026-08-01T06:00:00Z", online: false,
    appliedAt: "2026-11-13T06:00:00Z", inGuild: true }
];

function guild(role, extra) {
  const can = { Leader: [true, true, true], "Sub-leader": [true, true, false], Recruiter: [true, false, false], Member: [false, false, false] }[role];
  return Object.assign({ id: 100, name: "Hunters", comment: "Old comment", rankRp: 100, eventRp: 0, towerRp: 0, roomRp: 0,
    recruiting: true, createdAt: "2026-01-01T00:00:00Z", roomExpiry: null, leaderName: "Lead", members: MEMBERS,
    memberLimit: 30, myRole: role, canRecruit: can[0], canEditComment: can[1], canClearStale: can[2],
    applications: can[0] ? APPS : [] }, extra || {});
}

// the account's characters: Lead (id 10) is in the guild (own member), Solo (id 11) in none
const CHARACTERS = [{ id: 10, name: "Lead", hr: 999, gr: 500, weaponType: "Great Sword", lastLogin: "2026-11-15T08:00:00Z", guildName: "Hunters" },
  { id: 11, name: "Solo", hr: 50, gr: 0, weaponType: "Bow", lastLogin: "2026-11-10T08:00:00Z" }];

// state: {guilds: () => [...] | "fail", own: [...] | "missing", calls: [], refuse: {path: [status, message]}, cancel}
async function open(browser, base, state, width) {
  const page = await browser.newPage({ viewport: { width: width || 1280, height: 900 }, locale: "en-US" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => { state.dialogs = (state.dialogs || 0) + 1; return state.cancel ? d.dismiss() : d.accept(); });
  await page.addInitScript((t) => {
    localStorage.setItem("hvmhfz.token", t);
    // the cookie note answered, so it doesn't cover the screenshots
    localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
  }, TOKEN);
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    const p = url.pathname;
    const reply = (status, body) => route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
    if (req.method() !== "GET") {
      state.calls.push({ method: req.method(), path: p, body: req.postData() ? JSON.parse(req.postData()) : null });
      const refusal = state.refuse && state.refuse[p];
      if (refusal) return reply(refusal[0], { message: refusal[1] });
      return reply(200, { message: "Done: " + req.method() + " " + p });
    }
    if (p === "/api/account/guilds") {
      const g = state.guilds();
      return g === "fail" ? reply(500, { message: "Database busy" }) : reply(200, g);
    }
    if (p === "/api/account/guild-applications") {
      if (state.own === "missing") return reply(404, { message: "Not found" });
      return reply(200, state.own || []);
    }
    if (p === "/api/public/guilds") {
      state.listQueries = (state.listQueries || []).concat([url.search]);
      return reply(200, { items: [{ id: 100, name: "Hunters", leader: "Lead", members: 3, rankRp: 50, eventRp: 0, recruiting: true,
        createdAt: "2026-01-01T00:00:00Z", lastActive: recent },
        { id: 101, name: "Sleepers", leader: "Nap", members: 1, rankRp: 5, eventRp: 0, recruiting: false,
          createdAt: "2026-01-01T00:00:00Z", lastActive: "2026-05-01T00:00:00Z" }], page: 0, size: 24, total: 2 });
    }
    if (p === "/api/public/guilds/100" || p === "/api/public/guilds/101") {
      return reply(200, { id: p.endsWith("100") ? 100 : 101, name: p.endsWith("100") ? "Hunters" : "Sleepers", leader: "Lead",
        comment: "", rankRp: 50, eventRp: 0, towerRp: 0, roomRp: 0, recruiting: p.endsWith("100"),
        createdAt: "2026-01-01T00:00:00Z", roomExpiry: null, members: 3, posts: [],
        roster: MEMBERS.map((m) => ({ characterId: m.characterId, name: m.name, rank: m.rank, recruiter: m.recruiter,
          joinedAt: m.joinedAt, lastLogin: m.lastLogin, rpToday: 0, rpYesterday: 0, hr: m.hr, gr: m.gr, weapon: m.weapon, online: m.online })) });
    }
    if (p === "/api/account") return reply(200, { username: "leader", roles: ["ROLE_USER"], characters: 2, lastLogin: null });
    if (p === "/api/account/characters") return reply(200, CHARACTERS);
    if (/^\/api\/account\/characters\/\d+\/storage$/.test(p)) return reply(200, { itemBox: [], pouch: [], warehouse: [] });
    if (/^\/api\/account\/characters\/\d+\/(details|next-step|bounties)$/.test(p)) return reply(404, { message: "Not found" });
    if (p.startsWith("/api/public/")) return reply(200, []);
    return reply(200, p.endsWith("/distributions") ? { global: [], targeted: [] } : []);
  });
  await page.goto(base + "/account.html#guild");
  // the Guild part of the character view (Characters tab)
  await page.waitForSelector("#guild", { timeout: 5000 });
  await page.waitForTimeout(700);
  return { page, errors };
}

const texts = (page, sel) => page.$$eval(sel, (n) => n.map((x) => x.textContent.trim()));
const visible = (page, sel) => page.isVisible(sel);

// Nothing inside the Guild part passes the right edge of the screen.
async function fitsWidth(page, width) {
  return page.evaluate((w) => {
    const part = document.getElementById("guild");
    const over = Array.from(part.querySelectorAll("*")).filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > w + 0.5);
    return over.slice(0, 3).map((e) => e.tagName + "." + e.className + " " + Math.round(e.getBoundingClientRect().right));
  }, width);
}

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: true });
}

async function run(browser, base) {
  // Leader: head, applications, settings, members, and every action.
  {
    const st = { calls: [], guilds: () => [guild("Leader")], own: [] };
    const { page, errors } = await open(browser, base, st);
    const badges = await texts(page, ".guild-card .guild-head .badge");
    check("head badges", J(badges) === J(["Rank 3", "3 of 30 members", "Recruiting", "You: Leader"]), J(badges));
    check("what you can do", (await page.textContent(".guild-you")).includes("accept or deny applicants"), await page.textContent(".guild-you"));
    const order = await page.$$eval(".guild-card > .guild-sec", (n) => n.map((x) => x.classList[1]));
    check("applications first, then settings, then members", J(order) === J(["guild-apps", "guild-settings", "guild-members"]), J(order));
    check("applications count", (await page.textContent(".guild-apps .guild-count")) === "2");

    const names = await texts(page, ".guild-member .guild-member-name a");
    check("members: leader, sub-leader, recruiter", J(names) === J(["Lead", "Second", "Scout"]), J(names));
    const second = await page.textContent(".guild-member:nth-child(2)");
    check("sub-leader row", second.includes("Sub-leader") && second.includes("Lance") && second.includes("GR 200") && second.includes("Online now"), second);
    check("online dot on the online member only", (await page.$$(".guild-member .online-dot")).length === 1);
    check("You badge on own hunter", (await page.textContent(".guild-member:first-child .guild-member-name")).includes("You"));
    check("no SC Rank without towerRank", !(await page.textContent(".guild-members")).includes("SC Rank"));
    check("character card: 2 applications", (await page.$eval('#characters-body [data-details-id="10"]', (c) => c.textContent)).includes("2 applications"));
    check("record and Done in game folds", await page.$(".guild-card details.guild-record") !== null
      && (await page.textContent(".guild-ingame")).includes("Hand over leadership"));
    check("short roster: no member search", !(await visible(page, "#guild-search")));
    check("My applications hidden when empty", !(await visible(page, "#guild-apps-panel")));

    const apps = await texts(page, ".guild-app .guild-app-name a");
    check("applications listed", J(apps) === J(["Hopeful", "Elsewhere"]), J(apps));
    check("in another guild: accept disabled", await page.$eval(".guild-app:nth-child(2) .guild-accept", (b) => b.disabled)
      && (await page.textContent(".guild-app:nth-child(2)")).includes("In another guild"));
    check("hunter link", (await page.getAttribute(".guild-app:first-child a", "href")) === "/hunters.html?id=50");
    check("applicant ranks", (await page.textContent(".guild-app:first-child .guild-app-ranks")).includes("GR 10 · Hammer"));
    await shot(page, "after-desktop-leader");

    // Cancel sends nothing.
    st.cancel = true;
    await page.click(".guild-app:first-child .guild-accept");
    await page.waitForTimeout(200);
    check("cancelled accept sends nothing", st.calls.length === 0, J(st.calls));
    st.cancel = false;

    await page.click(".guild-app:first-child .guild-accept");
    await page.waitForTimeout(500);
    check("accept POST", J(st.calls[0]) === J({ method: "POST", path: "/api/account/guilds/100/applications/50/accept", body: null }), J(st.calls));
    check("message after reload", (await page.textContent(".guild-manage-status")) === "Done: POST /api/account/guilds/100/applications/50/accept");

    await page.click(".guild-app:first-child .guild-deny");
    await page.waitForTimeout(500);
    check("deny POST", st.calls[1] && st.calls[1].path === "/api/account/guilds/100/applications/50/deny", J(st.calls));

    await page.selectOption(".guild-stale select", "30");
    await page.click(".guild-stale .btn");
    await page.waitForTimeout(500);
    check("clear stale POST with days", st.calls[2] && st.calls[2].path === "/api/account/guilds/100/applications/clear-stale"
      && J(st.calls[2].body) === J({ days: 30 }), J(st.calls[2]));

    check("switch says on", (await page.textContent(".guild-switch")).includes("Recruiting: on"));
    await page.click(".guild-switch input");
    await page.waitForTimeout(500);
    check("recruiting PUT", st.calls[3] && st.calls[3].method === "PUT" && st.calls[3].path === "/api/account/guilds/100/recruiting"
      && J(st.calls[3].body) === J({ recruiting: false }), J(st.calls[3]));

    const input = ".guild-comment-edit input";
    check("save disabled while unchanged", await page.$eval(".guild-comment-edit button", (b) => b.disabled));
    await page.fill(input, "ハンター募集中");
    check("byte count counts Japanese as 2", (await page.textContent(".guild-comment-edit .toolbar-note")) === "14 / 96 bytes");
    await page.fill(input, "a".repeat(97));
    check("over 96 bytes: save disabled", await page.$eval(".guild-comment-edit button", (b) => b.disabled)
      && await page.$eval(".guild-comment-edit .toolbar-note", (n) => n.classList.contains("is-error")));
    await page.fill(input, "Weekly hunts");
    await page.click(".guild-comment-edit button");
    await page.waitForTimeout(500);
    check("comment PUT", st.calls[4] && st.calls[4].path === "/api/account/guilds/100/comment"
      && J(st.calls[4].body) === J({ comment: "Weekly hunts" }), J(st.calls[4]));

    // A refusal shows the API's message as an error.
    st.refuse = { "/api/account/guilds/100/applications/50/accept": [409, "The guild is full (30 of 30 members at its rank)."] };
    await page.click(".guild-app:first-child .guild-accept");
    await page.waitForTimeout(500);
    check("refusal shown", (await page.textContent(".guild-manage-status")) === "The guild is full (30 of 30 members at its rank)."
      && await page.$eval(".guild-manage-status", (n) => n.classList.contains("is-error")));

    // Members with towerRank: an SC Rank, "-" for null.
    st.guilds = () => [guild("Leader", { members: MEMBERS.map((m, i) => Object.assign({ towerRank: [3, 57, null][i] }, m)) })];
    await page.reload();
    await page.waitForSelector(".guild-member");
    check("SC Rank shown", (await page.textContent(".guild-member:first-child .guild-member-ranks")).includes("SC Rank 57")
      && (await page.textContent(".guild-member:nth-child(2) .guild-member-ranks")).includes("SC Rank -"));

    // A full guild: Accept off, "Guild full".
    st.guilds = () => [guild("Leader", { memberLimit: 3 })];
    await page.reload();
    await page.waitForSelector(".guild-app");
    check("full guild: accept off and said", await page.$eval(".guild-app:first-child .guild-accept", (b) => b.disabled)
      && (await page.textContent(".guild-app:first-child")).includes("Guild full")
      && (await page.textContent(".guild-apps .guild-sec-head")).includes(": full"));
    check("no page errors (leader)", !errors.length, errors.join("; "));
    await page.close();
  }

  // The Guild part follows the picked character.
  {
    const st = { calls: [], guilds: () => [guild("Leader")], own: [] };
    const { page, errors } = await open(browser, base, st);
    check("#guild opens the Characters tab on the first character", await visible(page, "#panel-characters")
      && (await page.textContent("#char-bar-name")) === "Lead");
    check("its guild's card", await visible(page, '.guild-card[data-guild="100"]') && !(await visible(page, "#guild-none"))
      && (await page.textContent("#guild-note")) === "Hunters", await page.textContent("#guild-note"));
    await page.click("#char-switch");
    await page.click('#characters-body [data-details-id="11"]');
    await page.waitForFunction(() => document.getElementById("char-bar-name").textContent === "Solo" && !document.getElementById("guild").hidden, null, { timeout: 5000 });
    check("a character in no guild gets the find-a-guild box", await visible(page, "#guild-none") && !(await visible(page, '.guild-card[data-guild="100"]'))
      && (await page.textContent("#guild-note")) === "no guild", await page.textContent("#guild-note"));
    check("find link to active guilds", (await page.getAttribute("#guild-none .btn-primary", "href")) === "/guilds.html?active=30&sort=active");
    check("no member search for no guild", !(await visible(page, "#guild-search")));
    await page.click("#char-switch");
    await page.click('#characters-body [data-details-id="10"]');
    await page.waitForFunction(() => document.getElementById("char-bar-name").textContent === "Lead" && !document.getElementById("guild").hidden, null, { timeout: 5000 });
    check("back to the guild's character: its card again", await visible(page, '.guild-card[data-guild="100"]') && !(await visible(page, "#guild-none")));
    check("no page errors (per character)", !errors.length, errors.join("; "));
    await page.close();
  }

  // Recruiter, member, older API.
  {
    const st = { calls: [], guilds: () => [guild("Recruiter")], own: [] };
    const { page, errors } = await open(browser, base, st);
    check("recruiter: switch and applications", await visible(page, ".guild-switch") && await visible(page, ".guild-app"));
    check("recruiter: no comment box", !(await page.$(".guild-comment-edit")));
    check("recruiter: no clear stale", !(await page.$(".guild-stale")));
    check("no page errors (recruiter)", !errors.length, errors.join("; "));
    await page.close();
  }
  {
    const st = { calls: [], guilds: () => [guild("Member", { recruiting: false })], own: [] };
    const { page, errors } = await open(browser, base, st);
    check("member: no applications, no settings", !(await page.$(".guild-apps")) && !(await page.$(".guild-settings")));
    check("member: who handles applications", (await page.textContent(".guild-you")).includes("You are a member"));
    check("member: Not recruiting badge", (await texts(page, ".guild-head .badge")).includes("Not recruiting"));
    check("member: no applications badge on the card", !(await page.$(".char-card-todo")));
    await shot(page, "after-desktop-member");
    check("no page errors (member)", !errors.length, errors.join("; "));
    await page.close();
  }
  {
    const old = guild("Leader");
    ["memberLimit", "myRole", "canRecruit", "canEditComment", "canClearStale", "applications"].forEach((k) => delete old[k]);
    const st = { calls: [], guilds: () => [old], own: "missing" };
    const { page, errors } = await open(browser, base, st);
    check("older API: no manage parts", !(await page.$(".guild-apps")) && !(await page.$(".guild-settings")) && !(await page.$(".guild-you")));
    check("older API: members badge", (await texts(page, ".guild-card .guild-head .badge")).includes("3 members"));
    check("older API: My applications hidden", !(await visible(page, "#guild-apps-panel")));
    check("no page errors (older API)", !errors.length, errors.join("; "));
    await page.close();
  }

  // An account with no guild at all, with one application pending (My applications).
  {
    const st = { calls: [], guilds: () => [], own: [{ characterId: 10, characterName: "Lead", guildId: 100, guildName: "Hunters",
      recruiting: false, appliedAt: "2026-11-14T06:00:00Z" }] };
    const { page, errors } = await open(browser, base, st);
    check("no guild: the find-a-guild box", await visible(page, "#guild-none") && (await page.textContent("#guild-note")) === "no guild");
    check("My applications shown", await visible(page, "#guild-apps-panel"));
    const item = await page.textContent("#guild-apps li");
    check("application text", item.includes("Lead applied to Hunters") && item.includes("Not recruiting now"), item);
    await shot(page, "after-desktop-none");
    st.own = [];
    await page.click("#guild-apps li button");
    await page.waitForTimeout(500);
    check("withdraw DELETE", J(st.calls) === J([{ method: "DELETE", path: "/api/account/guild-applications/100/10", body: null }]), J(st.calls));
    check("withdraw message", (await page.textContent("#guild-apps-status")) === "Done: DELETE /api/account/guild-applications/100/10");
    check("panel hidden once empty", !(await visible(page, "#guild-apps-panel")));
    check("no page errors (own)", !errors.length, errors.join("; "));
    await page.close();
  }

  // The guild list fails to load: the rest of the page works, Try again loads it.
  {
    let fail = true;
    const st = { calls: [], guilds: () => (fail ? "fail" : [guild("Leader")]), own: [] };
    const { page, errors } = await open(browser, base, st);
    check("load error shown with the API's message", (await page.textContent(".guild-load-error")).includes("Database busy")
      && !(await visible(page, "#guild-none")));
    check("rest of the page loaded", (await page.textContent("#char-bar-name")) === "Lead");
    fail = false;
    await page.click(".guild-load-error button");
    await page.waitForSelector('.guild-card[data-guild="100"]', { timeout: 5000 });
    check("Try again loads the guild", !(await page.$(".guild-load-error")));
    check("no page errors (load error)", !errors.length, errors.join("; "));
    await page.close();
  }

  // A long roster: the member search shows and filters.
  {
    const many = MEMBERS.concat(Array.from({ length: 9 }, (_, i) => ({ characterId: 200 + i, name: "Extra" + i, rank: "Member",
      recruiter: false, joinedAt: "2026-10-05T10:00:00Z", lastLogin: "2026-11-01T07:00:00Z", rpToday: 0, rpYesterday: 0,
      hr: 100, gr: 0, weapon: "Lance", online: false, own: false })));
    const st = { calls: [], guilds: () => [guild("Member", { members: many })], own: [] };
    const { page, errors } = await open(browser, base, st);
    check("long roster: member search shown", await visible(page, "#guild-search"));
    await page.fill("#guild-search", "lance");
    await page.waitForTimeout(150);
    check("search filters rows", (await page.$$(".guild-member:not([hidden])")).length === 10
      && (await page.textContent("#guild-results")) === "10 matching", await page.textContent("#guild-results"));
    await page.fill("#guild-search", "nobody");
    await page.waitForTimeout(150);
    check("no match says so", await visible(page, ".guild-member-none"));
    check("no page errors (search)", !errors.length, errors.join("; "));
    await page.close();
  }

  // Phone: leader, member and no-guild views fit 390px.
  for (const [role, name] of [["Leader", "leader"], ["Member", "member"], [null, "none"]]) {
    const st = { calls: [], guilds: () => (role ? [guild(role)] : []), own: role ? [] : [{ characterId: 10, characterName: "Lead",
      guildId: 100, guildName: "Hunters", recruiting: true, appliedAt: "2026-11-14T06:00:00Z" }] };
    const { page, errors } = await open(browser, base, st, 390);
    const over = await fitsWidth(page, 390);
    check("phone " + name + ": inside 390px", !over.length, J(over));
    await shot(page, "after-phone-" + name);
    check("no page errors (phone " + name + ")", !errors.length, errors.join("; "));
    await page.close();
  }

  // Directory and public guild page.
  {
    const st = { calls: [], guilds: () => [], own: [] };
    const { page, errors } = await open(browser, base, st);
    await page.goto(base + "/guilds.html?active=30&sort=active");
    await page.waitForSelector("#guilds .tile", { timeout: 5000 });
    const first = (st.listQueries || [])[0] || "";
    check("URL presets the list", first.includes("active=30") && first.includes("sort=active")
      && (await page.inputValue("#guild-active")) === "30" && (await page.inputValue("#guild-sort")) === "active", first);
    const tile = await page.textContent("#guilds .tile");
    check("tile: last active and Active this week", tile.includes("Last active") && tile.includes("Active this week"), tile);
    check("old guild: no Active this week", !(await page.textContent("#guilds .tile:nth-child(2)")).includes("Active this week"));
    check("join note", (await page.textContent(".guild-join-note")).includes("Looking for a guild?"));
    await page.selectOption("#guild-active", "7");
    await page.waitForTimeout(400);
    const last = (st.listQueries || []).slice(-1)[0] || "";
    check("active filter sent", last.includes("active=7") && last.includes("page=0"), last);

    await page.goto(base + "/guilds.html?id=100");
    await page.waitForSelector("#detail-view table", { timeout: 5000 });
    const join = await page.textContent("#join");
    check("How to join: steps with the name", join.includes("guild counter") && join.includes("Hunters"), join);
    const heads = await texts(page, "#detail-view thead th");
    check("public roster columns", J(heads) === J(["Hunter", "Rank", "HR", "GR", "Weapon", "Joined", "RP today", "RP yesterday", "Last seen"]), J(heads));
    const row = await texts(page, "#detail-view tbody tr:nth-child(3) td");
    check("public sub-leader row", row[1] === "Sub-leader" && row[2] === "HR700 (HR5)" && row[4] === "Lance" && row[8] === "Online now", J(row));
    check("public online dot", (await page.$$("#detail-view .online-dot")).length === 1);
    const scout = await page.textContent("#detail-view tbody tr:nth-child(1) td");
    check("no doubled Recruiter badge", (scout.match(/Recruiter/g) || []).length === 0, scout);
    await shot(page, "after-desktop-guild-page");

    await page.goto(base + "/guilds.html?id=101");
    await page.waitForSelector("#join", { timeout: 5000 });
    check("not recruiting: says so", (await page.textContent("#join")).includes("not recruiting right now"));
    check("no page errors (directory)", !errors.length, errors.join("; "));
    await page.close();
  }
  if (SHOTS) {
    const st = { calls: [], guilds: () => [], own: [] };
    const { page } = await open(browser, base, st, 390);
    await page.goto(base + "/guilds.html?id=100");
    await page.waitForSelector("#join", { timeout: 5000 });
    await shot(page, "after-phone-guild-page");
    await page.goto(base + "/guilds.html");
    await page.waitForSelector("#guilds .tile", { timeout: 5000 });
    await shot(page, "after-phone-guild-list");
    await page.close();
  }
}

(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  try { await run(browser, base); } catch (e) { failures.push("crashed: " + e.message); }
  await browser.close();
  server.close();
  if (failures.length) { console.log("FAIL\n- " + failures.join("\n- ")); process.exit(1); }
  console.log("account guild management OK");
})();
