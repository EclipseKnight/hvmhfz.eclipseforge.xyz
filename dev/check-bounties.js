#!/usr/bin/env node
/* Checks bounties and badges on the site (design hvmhfz_re docs/bounties.md part 283, piece 4) in headless Chromium
   against canned API answers in the API's own JSON shapes (hvmhfz_rest_api BountyViews.java: character(), hunter(),
   board(), badge(), status(), templates(), rewards(); BountyController and AdminBountiesController for the codes
   and messages):

   - js/badges.js under node: marks ("G Rank 500" -> GR500), only site pictures as art, the art set by code and tier
     (<code>.png, <code>-t<tier>.png, the @2x twin; none for an unknown code, a tier it has no file for or an
     unrevealed secret; every file ART names exists), progress, time left, reward text;
   - the account page's Bounties panel (js/account-bounties.js): the daily, this week's and last week's sets with
     progress bars, time left, reward lines and reward states; milestones "3 / 5"; the reroll (two clicks, the new
     answer drawn, the API's 409 message shown as it is: "used" and "nothing else fits"); the badge picker (up to 3,
     a 4th refused with a message, the PUT body in the order picked, "Show my rarest" sends []); 404 and 503 hide
     the panel; markup in titles shows as text;
   - achievements.html (js/achievements.js): totals, every badge with tier, how to earn, holders and rarity, first
     earners linked, a secret badge unrevealed; category and tier filters; #<code> opens on that badge; Recent
     earners; ?hunter= marks that hunter's badges with Earned / Not yet; a 404 says the board opens soon;
   - hunters.html?id=: the 3 shown badges under the name linking the board, "Badges: n / total"; the hunter card
     draws the badge row (pixels change where it sits); a 404 shows nothing;
   - admin.html#bounties (js/admin-bounties.js): status and last run, Run now, templates enable and weight (PUT
     bodies), a reward edit refused with the API's message, then saved; view-only staff get no controls; an API
     without the routes hides the tab;
   - every page at 375 and 1280 px: no sideways scroll, no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-bounties.js
     SHOTS=<folder> ... also saves screenshots there.

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const H = require("../js/badges.js");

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
const copy = (x) => JSON.parse(JSON.stringify(x));
const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
const DAY = 86400000;

/* ---------- fixtures in the API's shapes ---------- */

const SMALL = { code: "gr1-small", label: "Basic Sigil Mat x2, Armor Sphere+ x3, 3,000 zenny",
  items: [{ type: 7, id: 13057, name: "Armor Sphere", qty: 2 }, { type: 7, id: 13058, name: "Armor Sphere+", qty: 3 },
    { type: 10, id: null, name: "Zenny", qty: 3000 }] };
const MEDIUM = { code: "gr1-medium", label: "Sigil Mat Ticket x1", items: [{ type: 7, id: 13059, name: "Sigil Mat Ticket", qty: 1 }] };
const DAILY = { code: "gr1-daily", label: "Armor Sphere x2", items: [{ type: 7, id: 13057, name: "Armor Sphere", qty: 2 }] };
const bounty = (o) => Object.assign({ id: 0, cadence: "weekly", period: "2026-11-23", slot: 1, size: "S", stage: "gr1", title: "",
  progress: 0, goal: 1, state: "open", expiresAt: iso(NOW + 10 * DAY + 3 * 3600000), doneAt: null, reward: SMALL, rewardState: null,
  giftId: null, claimed: false, giftDeadline: null }, o);
const badge = (code, name, tier, category, extra) => Object.assign({ code, name, tier, tierName: H.TIERS[tier], category, art: null,
  earnedAt: "2026-11-20T10:00:00Z", shownSlot: null, holders: 3 }, extra || {});
const BADGES = [
  badge("ms-grank", "G Rank", 2, "rank", { shownSlot: 1, holders: 12 }),
  badge("ms-gr50", "G Rank 50", 1, "rank", { holders: 9 }),
  badge("ms-road-30", "Road Floor 30", 1, "road", { holders: 20 }),
  badge("ms-duremudira", "Duremudira", 2, "sky", { holders: 4 })
];

function account(id, name) {
  return {
    characterId: id, characterName: name, stage: "gr1", week: "2026-11-23", day: "2026-11-25", rerollsLeft: 1,
    weekly: [
      { period: "2026-11-23", current: true, expiresAt: iso(NOW + 10 * DAY), done: 1, total: 4, bounties: [
        bounty({ id: 101, slot: 1, title: "Hunt 2 <b>Espinas</b>", progress: 1, goal: 2 }),
        bounty({ id: 102, slot: 2, title: "Clear 3 G Rank quests", progress: 3, goal: 3, state: "done", doneAt: "2026-11-24T18:00:00Z",
          rewardState: "paid", giftId: 900, claimed: false, giftDeadline: "2026-12-22T18:00:00Z" }),
        bounty({ id: 103, slot: 3, size: "M", title: "Clear a G Rank quest solo", progress: 0, goal: 1, reward: MEDIUM }),
        bounty({ id: 104, slot: 4, size: "open", title: "Reach Road floor 20", progress: 12, goal: 20 })
      ] },
      { period: "2026-11-16", current: false, expiresAt: iso(NOW + 3 * DAY + 2 * 3600000), done: 3, total: 4, bounties: [
        bounty({ id: 91, period: "2026-11-16", slot: 1, title: "Hunt 3 Rathalos", progress: 3, goal: 3, state: "done",
          doneAt: "2026-11-18T10:00:00Z", rewardState: "held" }),
        bounty({ id: 92, period: "2026-11-16", slot: 4, size: "open", title: "Slay Duremudira", progress: 0, goal: 1,
          expiresAt: iso(NOW + 3 * DAY + 2 * 3600000) })
      ] }
    ],
    daily: bounty({ id: 201, cadence: "daily", period: "2026-11-25", slot: 1, title: "Hunt 1 Gypceros", progress: 0, goal: 1,
      expiresAt: iso(NOW + 5 * 3600000 + 20 * 60000), reward: DAILY }),
    milestones: { done: 3, total: 29, near: [
      bounty({ id: 301, cadence: "milestone", period: null, slot: 0, size: null, title: "Reach GR 100", progress: 64, goal: 100,
        expiresAt: null, reward: { code: "rank-gr100", label: "Sigil Mat Ticket x2", items: [{ type: 7, id: 13059, name: "Sigil Mat Ticket", qty: 2 }] } }),
      bounty({ id: 302, cadence: "milestone", period: null, slot: 0, size: null, title: "Hunter of 500", progress: 3, goal: 5,
        expiresAt: null, reward: null })
    ] },
    badges: copy(BADGES)
  };
}
// the answer after the reroll of 101: 101 is "rerolled" (left out), 105 takes slot 1, the reroll is used
function rerolled(id, name) {
  const a = account(id, name);
  a.rerollsLeft = 0;
  a.weekly[0].bounties[0] = bounty({ id: 105, slot: 1, title: "Hunt 2 Yian Kut-Ku", progress: 0, goal: 2 });
  return a;
}
const hunterView = (id, badges) => {
  const shown = badges.filter((b) => b.shownSlot).sort((a, b) => a.shownSlot - b.shownSlot);
  return { characterId: id, shown: shown.length ? shown : badges.slice().sort((a, b) => a.holders - b.holders).slice(0, 3),
    badges, count: badges.length, total: 29 };
};

const BOARD = {
  badges: [
    { code: "ms-hr2", name: "Hunter Rank 2", tier: 1, tierName: "Bronze", category: "rank", howTo: "Clear the HR 1 Urgent Quest (the HR 2-30 band).",
      art: null, secret: false, holders: 40, rarity: 62.5, firstEarners: [
        { characterId: 11, name: "Bexo", earnedAt: "2026-11-25T10:00:00Z" }, { characterId: 12, name: "Cirra", earnedAt: "2026-11-25T10:02:00Z" },
        { characterId: 30, name: "Gee", earnedAt: "2026-11-25T10:05:00Z" }] },
    { code: "ms-grank", name: "G Rank", tier: 2, tierName: "Silver", category: "rank", howTo: "Enter G Rank.", art: null, secret: false,
      holders: 12, rarity: 18.8, firstEarners: [{ characterId: 30, name: "Gee", earnedAt: "2026-11-25T10:05:00Z" }] },
    { code: "ms-gr500", name: "G Rank 500", tier: 2, tierName: "Silver", category: "rank", howTo: "Reach GR 500.",
      art: "/assets/badges/ms-gr500.png", secret: false, holders: 5, rarity: 7.8, firstEarners: [
        { characterId: 30, name: "Gee", earnedAt: "2026-11-25T10:05:00Z" }, { characterId: 31, name: "Hale", earnedAt: "2026-11-25T11:00:00Z" },
        { characterId: 32, name: "<i>Ivo</i>", earnedAt: "2026-11-25T12:00:00Z" }] },
    { code: "ms-hunts-1000", name: "Hunter of 1,000", tier: 3, tierName: "Gold", category: "monsters", howTo: "Hunt 1,000 large monsters (the Monster List counts).",
      art: null, secret: false, holders: 0, rarity: 0, firstEarners: [] },
    { code: "ms-road-solo-100", name: "Solo Road Floor 100", tier: 4, tierName: "Frontier", category: "road", howTo: "Reach floor 100 of the solo Hunting Road.",
      art: null, secret: false, holders: 1, rarity: 1.6, firstEarners: [{ characterId: 30, name: "Gee", earnedAt: "2026-11-25T10:05:00Z" }] },
    { code: "ms-duremudira", name: "Duremudira", tier: 2, tierName: "Silver", category: "sky", howTo: "Slay Duremudira in any district of the Sky Corridor.",
      art: null, secret: false, holders: 4, rarity: 6.3, firstEarners: [] },
    { code: "ms-secret-1", name: "???", tier: 4, tierName: "Frontier", category: "sky", howTo: null, art: null, secret: true, holders: 0, rarity: 0, firstEarners: [] }
  ],
  totals: { badges: 7, earnedThisWeek: 23, activeHunters: 64 },
  top: [{ characterId: 30, name: "Gee", count: 4 }, { characterId: 11, name: "Bexo", count: 2 }]
};
const EARNERS = Object.assign(copy(BOARD.badges[2]), { earners: [
  { characterId: 33, name: "Juno", earnedAt: "2026-11-25T14:00:00Z" }, { characterId: 32, name: "<i>Ivo</i>", earnedAt: "2026-11-25T12:00:00Z" },
  { characterId: 31, name: "Hale", earnedAt: "2026-11-25T11:00:00Z" }, { characterId: 30, name: "Gee", earnedAt: "2026-11-25T10:05:00Z" }] });
const GEE_BADGES = [badge("ms-gr500", "G Rank 500", 2, "rank", { art: "/assets/badges/ms-gr500.png", shownSlot: 1, holders: 5 }),
  badge("ms-road-solo-100", "Solo Road Floor 100", 4, "road", { shownSlot: 2, holders: 1 }),
  badge("ms-grank", "G Rank", 2, "rank", { shownSlot: 3, holders: 12 }),
  badge("ms-hr2", "Hunter Rank 2", 1, "rank", { holders: 40 })];
const HUNTER = { id: 30, name: "Gee", hr: 999, gr: 520, weapon: "Lance", female: false, lastLogin: "2026-11-25T10:00:00Z",
  guildName: null, weaponTime: [], topMonsters: [], playtimeSeconds: 3600, totalKills: 10 };

const STATUS = { enabled: true, payout: false, tablesReady: true,
  lastRun: { at: "2026-11-25T09:58:00Z", tookMs: 412, skipped: false, reason: null, touched: 30, setsMade: 4, dailiesMade: 9, credits: 17,
    completed: 3, paid: 0, bonuses: 0, expired: 1, failures: 0 },
  templatesEnabled: 1, templates: 3, open: 52,
  cursors: [{ source: "kill_logs", lastId: 135000, updatedAt: "2026-11-25T09:58:00Z" }, { source: "quest_sessions", lastId: 9100, updatedAt: "2026-11-25T09:58:00Z" }] };
const TEMPLATES = [
  { code: "gr1-hunt", cadence: "weekly", stageFrom: "gr1", stageTo: "gr50", size: "S", title: "Hunt {n} {monster}",
    objective: { kind: "kill", monsters: "stage", n: [1, 2] }, reward: null, badge: null, weight: 10, enabled: true, assigned: 40, updatedBy: null, updatedAt: null },
  { code: "hr12-hunt", cadence: "weekly", stageFrom: "hr1", stageTo: "hr2", size: "S", title: "Hunt {n} {monster}",
    objective: { kind: "kill", monsters: "stage", n: [1, 2] }, reward: null, badge: null, weight: 10, enabled: false, assigned: 0, updatedBy: null, updatedAt: null },
  { code: "ms-gr500", cadence: "milestone", stageFrom: null, stageTo: null, size: null, title: "Reach GR 500",
    objective: { kind: "gr", n: 500 }, reward: "rank-gr500", badge: "ms-gr500", weight: 10, enabled: false, assigned: 0, updatedBy: null, updatedAt: null }
];
const REWARDS = [
  { code: "hr1-small", stage: "hr1", kind: "small", label: "Armor Sphere x2, 2,000 zenny", items: [{ type: 7, id: 13057, qty: 2 }, { type: 10, qty: 2000 }], updatedBy: null, updatedAt: null },
  { code: "rank-gr500", stage: "gr300", kind: "milestone", label: "White Hiden decoration (your main weapon)", items: [{ type: 7, id: 9254, qty: 1, pick: "main_weapon" }], updatedBy: null, updatedAt: null }
];

/* ---------- helpers ---------- */

const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name), fullPage: true }); };
const shotOf = async (page, sel, name) => { if (process.env.SHOTS) await page.locator(sel).screenshot({ path: path.join(process.env.SHOTS, name) }); };
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const settle = (page) => page.waitForTimeout(250);

async function newPage(browser, width, signedIn) {
  // phones at 2x, so the 128 px badge art is the one picked there
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: width < 600 ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((t) => {
    if (t) localStorage.setItem("hvmhfz.token", t);
    localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
  }, signedIn ? TOKEN : "");
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
  return { ctx, page, errors };
}

/* The fake API: api.off = every bounty route answers 404 "Bounties are not enabled." */
function fakeApi(page, api) {
  return page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const url = new URL(req.url());
    const p = url.pathname;
    const sent = req.postData() ? JSON.parse(req.postData()) : null;
    api.calls.push({ method: req.method(), path: p, body: sent });
    const reply = (status, body) => route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
    const OFF = { message: "Bounties are not enabled." };
    let m;
    if ((m = p.match(/^\/api\/account\/characters\/(\d+)\/bounties$/))) {
      const id = Number(m[1]);
      if (api.off || id === 12) return reply(404, OFF);
      if (id === 13) return reply(503, { message: "Bounties are not set up yet." });
      return reply(200, api.chars[id]);
    }
    if ((m = p.match(/^\/api\/account\/characters\/(\d+)\/bounties\/(\d+)\/reroll$/))) {
      const id = Number(m[1]);
      if (id === 11) return reply(409, { message: "No other bounty can take its place." });
      if (api.chars[id].rerollsLeft < 1) return reply(409, { message: "This character's reroll for this week is used." });
      api.chars[id] = rerolled(id, api.chars[id].characterName);
      return reply(200, api.chars[id]);
    }
    if ((m = p.match(/^\/api\/account\/characters\/(\d+)\/badges$/)) && req.method() === "PUT") {
      const id = Number(m[1]);
      const shown = sent && sent.shown;
      if (!Array.isArray(shown) || shown.length > 3) return reply(400, { message: "shown must be a list of up to 3 different badge codes." });
      const list = api.chars[id].badges;
      list.forEach((b) => { b.shownSlot = shown.indexOf(b.code) >= 0 ? shown.indexOf(b.code) + 1 : null; });
      return reply(200, hunterView(id, list));
    }
    if (p === "/api/public/achievements") return api.off ? reply(404, OFF) : reply(200, BOARD);
    if ((m = p.match(/^\/api\/public\/achievements\/([\w-]+)$/))) return api.off ? reply(404, OFF) : m[1] === "ms-gr500" ? reply(200, EARNERS) : reply(404, { message: "No such badge." });
    if ((m = p.match(/^\/api\/public\/hunters\/(\d+)\/badges$/))) return api.off ? reply(404, OFF) : reply(200, hunterView(30, copy(GEE_BADGES)));
    if (p === "/api/public/hunters/30") return reply(200, HUNTER);
    if (p.startsWith("/api/admin/bounties")) {
      if (api.noAdmin) return reply(404, { status: 404, error: "Not Found", path: p });
      if (p === "/api/admin/bounties/status") return reply(200, api.status);
      if (p === "/api/admin/bounties/run") return reply(200, Object.assign({}, STATUS.lastRun, { completed: 2, paid: 0 }));
      if (p === "/api/admin/bounties/templates") return reply(200, api.templates);
      if ((m = p.match(/^\/api\/admin\/bounties\/templates\/([\w-]+)$/))) {
        const t = api.templates.find((x) => x.code === m[1]);
        Object.assign(t, sent);
        return reply(200, t);
      }
      if (p === "/api/admin/bounties/rewards") return reply(200, api.rewards);
      if ((m = p.match(/^\/api\/admin\/bounties\/rewards\/([\w-]+)$/))) {
        if ((sent.items || []).some((i) => i.id === 4321)) {
          return reply(400, { message: "reward hr1-small: item 4321 (Courage Gem) is never given (design 5.3)" });
        }
        const r = api.rewards.find((x) => x.code === m[1]);
        Object.assign(r, sent, { label: sent.label || "Armor Sphere x5" });
        return reply(200, r);
      }
    }
    // the account page's other calls
    if (/\/next-step$/.test(p)) return reply(404, { status: 404 });
    if ((m = p.match(/^\/api\/account\/characters\/(\d+)\/details$/))) return reply(200, details(Number(m[1])));
    if ((m = p.match(/^\/api\/account\/characters\/(\d+)\/storage$/))) return reply(200, storage(Number(m[1])));
    if (p === "/api/account") return reply(200, { username: "tester", roles: ["ROLE_USER"], characters: CHARACTERS.length, lastLogin: null, discordLinked: true });
    if (p === "/api/account/characters") return reply(200, CHARACTERS);
    if (p === "/api/account/discord") return reply(200, { linked: true });
    if (p === "/api/account/guilds") return reply(200, []);
    if (p === "/api/account/distributions") return reply(200, { gifts: [] });
    if (/\/hunts$/.test(p)) return reply(200, { totalKills: 0, monsters: [], recent: [] });
    // the admin page's other calls
    if (p === "/api/admin/permissions/mine") return reply(200, api.mine);
    if (p === "/api/users/self") return reply(200, { username: "boss" });
    if (p === "/api/admin/distributions/options") return reply(200, { lists: { 1: "Hunter" }, itemTypes: { 7: "Item" }, itemTypesWithId: [7], maxCharacters: 100 });
    if (p === "/api/admin/distributions") return reply(200, []);
    return reply(404, { status: 404, error: "Not Found", path: p });
  });
}
const newApi = (extra) => Object.assign({ calls: [], off: false, chars: { 10: account(10, "Aldra"), 11: account(11, "Bexo") },
  status: copy(STATUS), templates: copy(TEMPLATES), rewards: copy(REWARDS),
  mine: { roles: ["ROLE_ADMIN"], admin: true, staff: true, tools: {} } }, extra || {});

const CHARACTERS = [
  { id: 10, name: "Aldra", hr: 999, gr: 37, weaponType: "Lance", female: true, lastLogin: "2026-11-16T10:00:00Z" },
  { id: 11, name: "Bexo", hr: 999, gr: 20, weaponType: "Bow", female: false, lastLogin: "2026-11-15T10:00:00Z" },
  { id: 12, name: "Cirra", hr: 1, gr: 0, weaponType: "Hammer", female: true, lastLogin: null },
  { id: 13, name: "Dovan", hr: 1, gr: 0, weaponType: "Tonfa", female: false, lastLogin: null }
];
const details = (id) => ({ characterId: id, name: CHARACTERS.find((c) => c.id === id).name, ownCharacter: true, hasSave: false,
  equipment: [], loadouts: { sets: [], notDecoded: null },
  boxes: { equipmentBox: { used: 0, capacity: 4500, pieces: [] }, itemBox: { stacks: 0, quantity: 0 }, pouch: { stacks: 0, quantity: 0 }, warehouse: { stacks: 0, quantity: 0 } },
  stats: { hr: 1, gr: 0, weaponType: "Lance", female: false, playtimeSeconds: 0, zenny: 0, gzenny: 0, cp: 0, huntsLifetime: 0, guild: null, coins: {} } });
const storage = (id) => ({ characterId: id, name: "", zenny: 0, gzenny: 0, cp: 0, itemBox: [], pouch: [], warehouse: [],
  stamps: { hlTotal: 0, hlRedeemed: 0, exTotal: 0, exRedeemed: 0 }, house: null });

const base = () => "http://localhost:" + server.address().port;

/* ---------- the account page ---------- */

const panel = (page) => page.evaluate(() => {
  const p = document.getElementById("bounties-panel");
  const all = (sel) => Array.from(p.querySelectorAll(sel)).map((n) => n.textContent);
  return {
    hidden: p.hidden,
    note: document.getElementById("bounties-note").textContent,
    titles: all(".bounty-title"),
    counts: all(".bounty-count"),
    left: all(".bounty-left"),
    rewards: Array.from(p.querySelectorAll(".bounty-reward")).map((r) => Array.from(r.childNodes).map((n) => n.textContent).join(" ")),
    states: all(".bounty-state"),
    sections: all(".bounty-section > h3"),
    sectionNotes: all(".bounty-section-note"),
    msTitles: all(".bounty-ms-title"),
    msCounts: all(".bounty-ms-count"),
    rerolls: Array.from(p.querySelectorAll("[data-reroll]")).map((b) => b.getAttribute("data-reroll")),
    bars: Array.from(p.querySelectorAll(".bounty-bar")).map((b) => [b.getAttribute("aria-valuenow"), b.getAttribute("aria-valuemax"), b.firstChild.style.width]),
    alert: all(".form-alert").filter(Boolean)[0] || "",
    ok: all(".bounty-ok")[0] || "",
    pressed: Array.from(p.querySelectorAll(".badge-pick[aria-pressed=true]")).map((b) => b.getAttribute("data-badge")),
    picks: Array.from(p.querySelectorAll(".badge-pick")).map((b) => b.getAttribute("data-badge")),
    marks: all(".hvb-mark"),
    arts: Array.from(p.querySelectorAll("img.hvb-art")).map((i) => i.getAttribute("src") + " " + i.getAttribute("srcset")),
    html: p.innerHTML,
    reroll: all(".bounty-rerolls")[0] || ""
  };
});
const waitNote = (page, name) => page.waitForFunction((n) => document.getElementById("bounties-note").textContent === n, name, { timeout: 5000 }).catch(() => {});

async function accountPage(browser, width) {
  const api = newApi();
  const s = await newPage(browser, width, true);
  await fakeApi(s.page, api);
  await s.page.goto(base() + "/account.html#overview");
  await s.page.waitForSelector("#characters-body tr", { state: "attached" });
  await settle(s.page);
  check(width + " px account: nothing before the Characters tab", !api.calls.some((c) => /bounties/.test(c.path)));
  if (width > 600) await s.page.click("#tab-characters");
  else await s.page.evaluate(() => { window.location.hash = "#characters"; });
  await waitNote(s.page, "Aldra");
  let v = await panel(s.page);
  const L = width + " px account: ";
  check(L + "panel shows", !v.hidden);
  check(L + "sections", JSON.stringify(v.sections) === JSON.stringify(["Today's bounty", "This week's bounties", "Last week's bounties", "Milestones", "Badges"]), JSON.stringify(v.sections));
  check(L + "titles as text", v.titles[0] === "Hunt 1 Gypceros" && v.titles[1] === "Hunt 2 <b>Espinas</b>" && !/<b>Espinas/.test(v.html.replace(/&lt;b&gt;/g, "")), v.titles.join("|"));
  check(L + "progress counts", JSON.stringify(v.counts.slice(0, 5)) === JSON.stringify(["0 / 1", "1 / 2", "3 / 3", "0 / 1", "12 / 20"]), JSON.stringify(v.counts));
  check(L + "progress bars", v.bars[1][0] === "1" && v.bars[1][1] === "2" && v.bars[1][2] === "50%" && v.bars[4][2] === "60%", JSON.stringify(v.bars.slice(0, 5)));
  check(L + "time left", /^5h (19|20)m left$/.test(v.left[0]) && /^10d (2|3)h left$/.test(v.left[1]), JSON.stringify(v.left));
  check(L + "reward line", /Armor Sphere ×2, Armor Sphere\+ ×3, 3,000 Zenny/.test(v.rewards[1]) && /^Reward/.test(v.rewards[1]), v.rewards[1]);
  check(L + "reward states", v.states.some((t) => /^Reward waiting in Claim Items .*until /.test(t)) && v.states.some((t) => /not switched on yet/.test(t)), JSON.stringify(v.states));
  check(L + "last week's set says time left", v.sectionNotes.some((t) => /^3 of 4 done\. Still open: 3d (1|2)h left\.$/.test(t)), JSON.stringify(v.sectionNotes));
  check(L + "set bonus line", v.sectionNotes.some((t) => /^1 of 4 done\. Finish all four for the weekly set bonus/.test(t)));
  check(L + "milestones", JSON.stringify(v.msCounts) === JSON.stringify(["64 / 100", "3 / 5"]) && v.msTitles[1] === "Hunter of 500"
    && v.sectionNotes.some((t) => /^3 \/ 29 done/.test(t)), JSON.stringify(v.msCounts));
  check(L + "reroll on open weekly bounties only", JSON.stringify(v.rerolls) === JSON.stringify(["101", "103", "104", "92"]), JSON.stringify(v.rerolls));
  check(L + "badge art by code, 1x and 2x", v.marks.length === 0 && JSON.stringify(v.arts) === JSON.stringify(["ms-grank", "ms-gr50", "ms-road-30", "ms-duremudira"]
    .map((c) => "/assets/badges/" + c + ".png /assets/badges/" + c + ".png 1x, /assets/badges/" + c + "@2x.png 2x")), JSON.stringify([v.marks, v.arts]));
  check(L + "picked badge pressed", JSON.stringify(v.pressed) === JSON.stringify(["ms-grank"]), JSON.stringify(v.pressed));
  check(L + "no sideways scroll", (await sideways(s.page)) <= 0, String(await sideways(s.page)));
  await shotOf(s.page, "#bounties-panel", "account-bounties-" + width + ".png");

  // reroll: the first click asks, the second sends; the new answer is drawn; no more reroll buttons
  await s.page.click('[data-reroll="101"]');
  check(L + "reroll asks first", (await s.page.textContent('[data-reroll="101"]')) === "Swap it? Click again" && !api.calls.some((c) => /reroll/.test(c.path)));
  await s.page.click('[data-reroll="101"]');
  await s.page.waitForFunction(() => document.querySelector("#bounties-panel .bounty-ok"), null, { timeout: 5000 }).catch(() => {});
  v = await panel(s.page);
  check(L + "reroll POST", api.calls.some((c) => c.method === "POST" && c.path === "/api/account/characters/10/bounties/101/reroll"));
  check(L + "rerolled bounty drawn", v.titles[1] === "Hunt 2 Yian Kut-Ku" && /^Rerolled "Hunt 2 <b>Espinas<\/b>"/.test(v.ok), v.titles[1] + " | " + v.ok);
  check(L + "reroll used", v.rerolls.length === 0 && v.reroll === "Reroll used this week", v.reroll);

  // badge picker: up to 3, a 4th refused; Save sends the order picked
  await s.page.click('.badge-pick[data-badge="ms-duremudira"]');
  await s.page.click('.badge-pick[data-badge="ms-gr50"]');
  await s.page.click('.badge-pick[data-badge="ms-road-30"]');
  v = await panel(s.page);
  check(L + "picker keeps 3", JSON.stringify(v.pressed) === JSON.stringify(["ms-grank", "ms-gr50", "ms-duremudira"]) && /Up to 3 badges can show/.test(v.alert),
    JSON.stringify(v.pressed) + " " + v.alert);
  await shotOf(s.page, "#bounties-panel .bounty-section:last-child", "account-badge-picker-" + width + ".png");
  await s.page.click("#badges-save");
  await s.page.waitForFunction(() => /^Saved/.test((document.querySelector("#bounties-panel .bounty-ok") || {}).textContent || ""), null, { timeout: 5000 }).catch(() => {});
  const put = api.calls.filter((c) => c.method === "PUT" && c.path === "/api/account/characters/10/badges").pop();
  // the order shown is the order picked: ms-grank (already slot 1), then ms-duremudira, then ms-gr50
  check(L + "PUT shown in order picked", put && JSON.stringify(put.body) === JSON.stringify({ shown: ["ms-grank", "ms-duremudira", "ms-gr50"] }), JSON.stringify(put && put.body));
  v = await panel(s.page);
  check(L + "saved message", /^Saved: your hunter page shows these badges/.test(v.ok), v.ok);
  await s.page.click("#badges-rarest");
  await s.page.waitForFunction(() => /rarest/.test((document.querySelector("#bounties-panel .bounty-ok") || {}).textContent || ""), null, { timeout: 5000 }).catch(() => {});
  const put2 = api.calls.filter((c) => c.method === "PUT").pop();
  check(L + "Show my rarest sends []", put2 && JSON.stringify(put2.body) === JSON.stringify({ shown: [] }), JSON.stringify(put2 && put2.body));

  // the API refuses a reroll: its message as it is
  await s.page.selectOption("#details-character", "11");
  await waitNote(s.page, "Bexo");
  await s.page.click('[data-reroll="103"]');
  await s.page.click('[data-reroll="103"]');
  await s.page.waitForFunction(() => Array.from(document.querySelectorAll("#bounties-panel .form-alert")).some((a) => a.textContent), null, { timeout: 5000 }).catch(() => {});
  v = await panel(s.page);
  check(L + "reroll refused: API message", v.alert === "No other bounty can take its place.", v.alert);
  await shotOf(s.page, "#bounties-panel", "account-reroll-refused-" + width + ".png");

  // 404 (bounties off) and 503 (no tables) hide the panel
  await s.page.selectOption("#details-character", "12");
  await s.page.waitForFunction(() => document.getElementById("bounties-panel").hidden, null, { timeout: 5000 }).catch(() => {});
  check(L + "404 hides the panel", (await panel(s.page)).hidden);
  await s.page.selectOption("#details-character", "10");
  await waitNote(s.page, "Aldra");
  check(L + "shows again for a character with bounties", !(await panel(s.page)).hidden);
  await s.page.selectOption("#details-character", "13");
  await s.page.waitForFunction(() => document.getElementById("bounties-panel").hidden, null, { timeout: 5000 }).catch(() => {});
  check(L + "503 hides the panel", (await panel(s.page)).hidden);
  check(L + "no sideways scroll at the end", (await sideways(s.page)) <= 0, String(await sideways(s.page)));
  check(L + "no page errors", s.errors.length === 0, s.errors.join("; "));
  await s.ctx.close();

  // the whole API without bounties: hidden
  const off = newApi({ off: true });
  const o = await newPage(browser, width, true);
  await fakeApi(o.page, off);
  await o.page.goto(base() + "/account.html#characters");
  await o.page.waitForFunction(() => document.getElementById("details-character").options.length > 0, null, { timeout: 5000 }).catch(() => {});
  await o.page.waitForTimeout(600);
  check(width + " px account off: bounties asked", off.calls.some((c) => /\/bounties$/.test(c.path)));
  check(width + " px account off: panel hidden", (await panel(o.page)).hidden);
  check(width + " px account off: no page errors", o.errors.length === 0, o.errors.join("; "));
  await o.ctx.close();
}

/* ---------- the achievement board ---------- */

const board = (page) => page.evaluate(() => ({
  off: document.getElementById("ach-off").hidden,
  main: document.getElementById("ach-main").hidden,
  cards: Array.from(document.querySelectorAll(".ach-card")).map((c) => c.id),
  names: Array.from(document.querySelectorAll(".ach-card h2")).map((c) => c.textContent),
  tiers: Array.from(document.querySelectorAll(".ach-card .ach-tier")).map((c) => c.textContent),
  how: Array.from(document.querySelectorAll(".ach-card .ach-how")).map((c) => c.textContent),
  stats: Array.from(document.querySelectorAll(".ach-card .ach-stats")).map((c) => c.textContent),
  earners: Array.from(document.querySelectorAll(".ach-card .ach-earners")).map((c) => c.textContent),
  earnerLinks: Array.from(document.querySelectorAll(".ach-card .ach-earners a")).map((a) => a.getAttribute("href")),
  totals: Array.from(document.querySelectorAll("#ach-totals .stat-value")).map((c) => c.textContent),
  top: Array.from(document.querySelectorAll("#ach-top li")).map((c) => c.textContent),
  count: document.getElementById("ach-count").textContent,
  target: (document.querySelector(".ach-card.is-target") || {}).id || "",
  art: Array.from(document.querySelectorAll(".ach-card .hvb")).map((b) => (b.querySelector("img.hvb-art") ? "img" : (b.querySelector(".hvb-mark") || {}).textContent)),
  mine: Array.from(document.querySelectorAll(".ach-card .ach-mine")).map((c) => c.closest(".ach-card").id),
  unearned: Array.from(document.querySelectorAll(".ach-card.is-unearned")).map((c) => c.id),
  hunter: document.getElementById("ach-hunter").textContent,
  html: document.getElementById("ach-grid").innerHTML
}));

async function achievements(browser, width) {
  const L = width + " px board: ";
  const api = newApi();
  const s = await newPage(browser, width, false);
  await fakeApi(s.page, api);
  await s.page.goto(base() + "/achievements.html#ms-gr500");
  await s.page.waitForSelector(".ach-card", { timeout: 5000 }).catch(() => {});
  await settle(s.page);
  let v = await board(s.page);
  check(L + "shown", v.off && !v.main);
  check(L + "every badge", JSON.stringify(v.cards) === JSON.stringify(BOARD.badges.map((b) => b.code)), JSON.stringify(v.cards));
  check(L + "totals", JSON.stringify(v.totals) === JSON.stringify(["7", "23", "64"]), JSON.stringify(v.totals));
  check(L + "tier and category", v.tiers[0] === "Bronze · Rank" && v.tiers[4] === "Frontier · Hunting Road" && v.tiers[5] === "Silver · Sky Corridor", JSON.stringify(v.tiers));
  check(L + "how to earn", v.how[2] === "Reach GR 500." && /secret badge/.test(v.how[6]), JSON.stringify(v.how));
  check(L + "holders and rarity", v.stats[0] === "40 hunters have it · 62.5% of active hunters" && v.stats[4] === "1 hunter has it · 1.6% of active hunters"
    && /No hunter has it yet/.test(v.stats[3]), JSON.stringify(v.stats));
  check(L + "first earners linked", v.earnerLinks.slice(0, 3).join() === "/hunters.html?id=11,/hunters.html?id=12,/hunters.html?id=30", v.earnerLinks.join());
  check(L + "names as text", v.earners.some((t) => /<i>Ivo<\/i>/.test(t)) && !/<i>Ivo/.test(v.html));
  check(L + "art by code or as the API names it; an unrevealed secret gets the mark", JSON.stringify(v.art) === JSON.stringify(["img", "img", "img", "img", "img", "img", "?"]), JSON.stringify(v.art));
  check(L + "#code opens on the badge", v.target === "ms-gr500", v.target);
  check(L + "most badges", v.top[0] === "Gee · 4 badges" && v.top.length === 2, JSON.stringify(v.top));
  await shot(s.page, "achievements-" + width + ".png");
  check(L + "no sideways scroll", (await sideways(s.page)) <= 0, String(await sideways(s.page)));

  // filters
  await s.page.click('#ach-cat [data-category="road"]');
  v = await board(s.page);
  check(L + "category filter", JSON.stringify(v.cards) === JSON.stringify(["ms-road-solo-100"]) && v.count === "1 of 7 badges", JSON.stringify(v.cards) + " " + v.count);
  await s.page.click('#ach-cat [data-category="all"]');
  await s.page.click('#ach-tier [data-tier="2"]');
  v = await board(s.page);
  check(L + "tier filter", JSON.stringify(v.cards) === JSON.stringify(["ms-grank", "ms-gr500", "ms-duremudira"]), JSON.stringify(v.cards));
  await s.page.click('#ach-cat [data-category="monsters"]');
  check(L + "nothing matches says so", await s.page.isVisible("#ach-empty"));
  await s.page.click('#ach-tier [data-tier="all"]');
  await s.page.click('#ach-cat [data-category="all"]');

  // recent earners
  await s.page.click("#ms-gr500 .ach-more");
  await s.page.waitForSelector("#ms-gr500 ol li", { timeout: 5000 }).catch(() => {});
  const recent = await s.page.$$eval("#ms-gr500 ol li", (lis) => lis.map((l) => l.textContent));
  check(L + "recent earners", recent.length === 4 && /^Juno · /.test(recent[0]), JSON.stringify(recent));
  check(L + "no page errors", s.errors.length === 0, s.errors.join("; "));
  await s.ctx.close();

  // ?hunter=30: that hunter's badges
  const h = await newPage(browser, width, false);
  await fakeApi(h.page, newApi());
  await h.page.goto(base() + "/achievements.html?hunter=30");
  await h.page.waitForSelector(".ach-card", { timeout: 5000 }).catch(() => {});
  await settle(h.page);
  v = await board(h.page);
  check(L + "hunter line", /^Badges of Gee: 4 \/ 29\./.test(v.hunter), v.hunter);
  check(L + "hunter's badges marked", JSON.stringify(v.mine) === JSON.stringify(["ms-hr2", "ms-grank", "ms-gr500", "ms-road-solo-100"]), JSON.stringify(v.mine));
  await h.page.click('#ach-mine [data-mine="missing"]');
  v = await board(h.page);
  check(L + "Not yet filter", JSON.stringify(v.cards) === JSON.stringify(["ms-hunts-1000", "ms-duremudira", "ms-secret-1"]), JSON.stringify(v.cards));
  await shot(h.page, "achievements-hunter-" + width + ".png");
  check(L + "hunter: no page errors", h.errors.length === 0, h.errors.join("; "));
  await h.ctx.close();

  // 404: opens soon
  const o = await newPage(browser, width, false);
  await fakeApi(o.page, newApi({ off: true }));
  await o.page.goto(base() + "/achievements.html");
  await o.page.waitForFunction(() => !document.getElementById("ach-off").hidden, null, { timeout: 5000 }).catch(() => {});
  v = await board(o.page);
  check(L + "404: opens soon, nothing else", !v.off && v.main && v.cards.length === 0);
  await shot(o.page, "achievements-off-" + width + ".png");
  check(L + "404: no sideways scroll", (await sideways(o.page)) <= 0);
  check(L + "404: no page errors", o.errors.length === 0, o.errors.join("; "));
  await o.ctx.close();
}

/* ---------- the hunter page and card ---------- */

async function hunterPage(browser, width) {
  const L = width + " px hunter: ";
  const s = await newPage(browser, width, false);
  await fakeApi(s.page, newApi());
  await s.page.goto(base() + "/hunters.html?id=30");
  await s.page.waitForSelector(".hunter-badges:not([hidden])", { timeout: 5000 }).catch(() => {});
  const row = await s.page.evaluate(() => Array.from(document.querySelectorAll(".hunter-badges a")).map((a) => [(a.querySelector(".hunter-badge-name") || a).textContent, a.getAttribute("href")]));
  check(L + "3 shown badges and the count", JSON.stringify(row) === JSON.stringify([
    ["G Rank 500", "/achievements.html#ms-gr500"], ["Solo Road Floor 100", "/achievements.html#ms-road-solo-100"],
    ["G Rank", "/achievements.html#ms-grank"], ["Badges: 4 / 29", "/achievements.html?hunter=30"]]), JSON.stringify(row));
  check(L + "no sideways scroll", (await sideways(s.page)) <= 0, String(await sideways(s.page)));
  const loaded = await s.page.waitForFunction(() => {
    const imgs = Array.from(document.querySelectorAll(".hunter-badges img.hvb-art"));
    return imgs.length === 3 && imgs.every((i) => i.complete && i.naturalWidth >= 64) ? imgs.map((i) => i.currentSrc.replace(/^.*\//, "")) : null;
  }, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => null);
  check(L + "badge art loads (the 2x file on a 2x screen)", JSON.stringify(loaded) === JSON.stringify(["ms-gr500", "ms-road-solo-100", "ms-grank"]
    .map((c) => c + (width < 600 ? "@2x" : "") + ".png")), JSON.stringify(loaded));
  await shotOf(s.page, "#detail-view .page-head", "hunter-badges-" + width + ".png");

  // the card: the badge row is drawn where it sits (between the band and the footer line)
  await s.page.evaluate(() => { window.location.hash = "#card"; });
  await s.page.waitForSelector("canvas.card-preview", { timeout: 5000 }).catch(() => {});
  await s.page.waitForTimeout(1200);
  const ink = await s.page.evaluate(() => {
    const c = document.querySelector("canvas.card-preview");
    const ctx = c.getContext("2d");
    // the first badge's circle: x 60 + "BADGES" + 22 .. +48, y 872..920 in the 1200 x 1000 layout, at 1.5x
    const d = ctx.getImageData(Math.round(150 * 1.5), Math.round(880 * 1.5), Math.round(300 * 1.5), Math.round(36 * 1.5)).data;
    let bright = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 360) bright++;
    return bright;
  });
  check(L + "card draws the badge row", ink > 200, String(ink));
  if (process.env.SHOTS) await s.page.locator("canvas.card-preview").screenshot({ path: path.join(process.env.SHOTS, "hunter-card-" + width + ".png") });
  check(L + "no page errors", s.errors.length === 0, s.errors.join("; "));
  await s.ctx.close();

  // 404: nothing about badges
  const o = await newPage(browser, width, false);
  await fakeApi(o.page, newApi({ off: true }));
  await o.page.goto(base() + "/hunters.html?id=30");
  await o.page.waitForSelector("#detail-view .page-head h1", { timeout: 5000 }).catch(() => {});
  await o.page.waitForTimeout(500);
  check(L + "404: no badge row", await o.page.evaluate(() => { const r = document.querySelector(".hunter-badges"); return !!r && r.hidden && !r.children.length; }));
  await o.page.evaluate(() => { window.location.hash = "#card"; });
  await o.page.waitForTimeout(1000);
  const ink0 = await o.page.evaluate(() => {
    const c = document.querySelector("canvas.card-preview");
    const d = c.getContext("2d").getImageData(Math.round(150 * 1.5), Math.round(880 * 1.5), Math.round(300 * 1.5), Math.round(36 * 1.5)).data;
    let bright = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 360) bright++;
    return bright;
  });
  check(L + "404: card has no badge row", ink0 === 0, String(ink0));
  check(L + "404: no page errors", o.errors.length === 0, o.errors.join("; "));
  await o.ctx.close();
}

/* ---------- the admin tab ---------- */

async function adminPage(browser, width) {
  const L = width + " px admin: ";
  const api = newApi();
  const s = await newPage(browser, width, true);
  await fakeApi(s.page, api);
  await s.page.goto(base() + "/admin.html#bounties");
  await s.page.waitForSelector("#bt-templates tr", { timeout: 5000 }).catch(() => {});
  const status = await s.page.$$eval("#bt-status .stat-value", (n) => n.map((x) => x.textContent));
  check(L + "status", JSON.stringify(status) === JSON.stringify(["On", "Off (rewards held)", "Ready", "1 of 3", "52"]), JSON.stringify(status));
  check(L + "last run", /^Last run .* in 412 ms: 30 characters, 4 sets and 9 dailies made, 17 credits, 3 done, 0 paid/.test(await s.page.textContent("#bt-lastrun")));
  check(L + "cursors", (await s.page.$$("#bt-cursors tr")).length === 2);
  check(L + "templates", (await s.page.$$("#bt-templates tr")).length === 3);
  // enable a template
  await s.page.check('[data-template="hr12-hunt"] input[type=checkbox]');
  await s.page.waitForFunction(() => !document.getElementById("bt-ok").hidden, null, { timeout: 5000 }).catch(() => {});
  const put = api.calls.filter((c) => c.method === "PUT" && c.path === "/api/admin/bounties/templates/hr12-hunt").pop();
  check(L + "enable PUT", put && JSON.stringify(put.body) === JSON.stringify({ enabled: true }), JSON.stringify(put && put.body));
  check(L + "enabled count", /2 of 3 enabled/.test(await s.page.textContent("#bt-templates-note")));
  // weight
  await s.page.fill('[data-template="gr1-hunt"] input.bt-weight', "25");
  await s.page.dispatchEvent('[data-template="gr1-hunt"] input.bt-weight', "change");
  await s.page.waitForTimeout(300);
  const wput = api.calls.filter((c) => c.method === "PUT" && c.path === "/api/admin/bounties/templates/gr1-hunt").pop();
  check(L + "weight PUT", wput && JSON.stringify(wput.body) === JSON.stringify({ weight: 25 }), JSON.stringify(wput && wput.body));
  // stage filter
  await s.page.selectOption("#bt-stage", "hr1");
  check(L + "stage filter", JSON.stringify(await s.page.$$eval("#bt-templates tr", (r) => r.map((x) => x.getAttribute("data-template"))))
    === JSON.stringify(["hr12-hunt", "ms-gr500"]));
  await s.page.selectOption("#bt-stage", "");
  // a reward edit refused, then saved
  await s.page.click('[data-reward="hr1-small"] button');
  await s.page.fill("#bt-items-hr1-small", '[{"type":7,"id":4321,"qty":1}]');
  await s.page.click(".bt-edit .btn-primary");
  await s.page.waitForFunction(() => { const a = document.querySelector(".bt-edit .form-alert"); return a && !a.hidden; }, null, { timeout: 5000 }).catch(() => {});
  check(L + "reward refused: API message", (await s.page.textContent(".bt-edit .form-alert")) === "reward hr1-small: item 4321 (Courage Gem) is never given (design 5.3)");
  await s.page.fill("#bt-items-hr1-small", "not json");
  await s.page.click(".bt-edit .btn-primary");
  check(L + "bad JSON caught", /must be a JSON list/.test(await s.page.textContent(".bt-edit .form-alert")));
  await shot(s.page, "admin-bounties-" + width + ".png");
  await s.page.fill("#bt-items-hr1-small", '[{"type":7,"id":13057,"qty":5}]');
  await s.page.click(".bt-edit .btn-primary");
  await s.page.waitForFunction(() => !document.querySelector(".bt-edit"), null, { timeout: 5000 }).catch(() => {});
  const rput = api.calls.filter((c) => c.method === "PUT" && c.path === "/api/admin/bounties/rewards/hr1-small").pop();
  check(L + "reward PUT (label left to the API)", rput && JSON.stringify(rput.body) === JSON.stringify({ items: [{ type: 7, id: 13057, qty: 5 }] }), JSON.stringify(rput && rput.body));
  check(L + "reward saved", /Armor Sphere x5/.test(await s.page.textContent('[data-reward="hr1-small"]')));
  // run now
  await s.page.click("#bt-run");
  await s.page.waitForFunction(() => /^Run done/.test(document.getElementById("bt-ok").textContent), null, { timeout: 5000 }).catch(() => {});
  check(L + "run now", api.calls.some((c) => c.method === "POST" && c.path === "/api/admin/bounties/run"));
  check(L + "no sideways scroll", (await sideways(s.page)) <= 0, String(await sideways(s.page)));
  check(L + "no page errors", s.errors.length === 0, s.errors.join("; "));
  await s.ctx.close();

  // view-only staff: no controls
  const mod = newApi({ mine: { roles: ["ROLE_MODERATOR"], admin: false, staff: true, tools: { bounties: ["view"] } } });
  const m = await newPage(browser, width, true);
  await fakeApi(m.page, mod);
  await m.page.goto(base() + "/admin.html#bounties");
  await m.page.waitForSelector("#bt-templates tr", { timeout: 5000 }).catch(() => {});
  const controls = await m.page.$$eval("#panel-bounties input, #bt-rewards button", (n) => n.length);
  check(L + "view only: no controls", controls === 0 && await m.page.isHidden("#bt-run"), String(controls));
  check(L + "view only: no page errors", m.errors.length === 0, m.errors.join("; "));
  await m.ctx.close();

  // staff without the tool, and an API without the routes: no tab
  const none = newApi({ mine: { roles: ["ROLE_MODERATOR"], admin: false, staff: true, tools: { gifts: ["view"] } } });
  const n = await newPage(browser, width, true);
  await fakeApi(n.page, none);
  await n.page.goto(base() + "/admin.html");
  await n.page.waitForTimeout(500);
  check(L + "no tool: no tab", await n.page.isHidden("#tab-bounties"));
  await n.ctx.close();
  const old = newApi({ noAdmin: true });
  const o = await newPage(browser, width, true);
  await fakeApi(o.page, old);
  await o.page.goto(base() + "/admin.html#bounties");
  await o.page.waitForFunction(() => !document.getElementById("bt-missing").hidden, null, { timeout: 5000 }).catch(() => {});
  check(L + "404: tab hidden, says why", await o.page.isHidden("#tab-bounties") && /no bounty tools/.test(await o.page.textContent("#bt-missing")));
  check(L + "404: no page errors", o.errors.length === 0, o.errors.join("; "));
  await o.ctx.close();
}

async function run() {
  // helpers under node
  check("mark", H.mark("G Rank 500") === "GR500" && H.mark("Hunter of 1,000") === "H1K" && H.mark("Duremudira, 1st District") === "DD1"
    && H.mark("HR cap 50") === "HR50" && H.mark("???") === "?" && H.mark("Every District") === "ED");
  check("art: site pictures only", H.artSrc({ art: "ms-gr500.png" }) === "/assets/badges/ms-gr500.png" && H.artSrc({ art: "/assets/badges/x.png" }) === "/assets/badges/x.png"
    && H.artSrc({ art: "//evil.example/x.png" }) === null && H.artSrc({ art: "javascript:alert(1)" }) === null && H.artSrc({ art: "/a/../b.png" }) === null && H.artSrc({}) === null);
  const art = (b) => H.artSrc(b);
  check("art by code and tier", art({ code: "ms-gr500", tier: 2 }) === "/assets/badges/ms-gr500.png" && art({ code: "hunts", tier: 4 }) === "/assets/badges/hunts-t4.png"
    && art({ code: "road-solo", tier: 1 }) === null && art({ code: "ms-gr500", tier: 3 }) === null && art({ code: "nope", tier: 1 }) === null
    && art({ code: "constructor", tier: 1 }) === null && art({ code: "speedrunner", tier: 3, secret: true, name: "???" }) === null
    && art({ code: "speedrunner", tier: 3, secret: true, name: "Speedrunner" }) === "/assets/badges/speedrunner.png"
    && art({ code: "x", tier: 1, art: "ms-gr500.png" }) === "/assets/badges/ms-gr500.png");
  check("art 2x", H.art2x("/assets/badges/hunts-t4.png") === "/assets/badges/hunts-t4@2x.png" && H.art2x("/assets/badges/a@2x.png") === null
    && H.art2x("/assets/monsters/icons/rathalos.png") === null && H.art2x(null) === null);
  const missingArt = [];
  Object.keys(H.ART).forEach((code) => H.ART[code].split("").forEach((t) => {
    const src = H.artSrc({ code, tier: Number(t) });
    [src, H.art2x(src)].forEach((f) => { if (!f || !fs.existsSync(path.join(root, f))) missingArt.push(f || code + " t" + t); });
  }));
  check("every file ART names exists (dev/make-badges.py)", Object.keys(H.ART).length > 0 && missingArt.length === 0, missingArt.join(", "));
  check("progress", H.progress(3, 5).text === "3 / 5" && H.progress(3, 5).pct === 60 && H.progress(9, 5).pct === 100 && H.progress(1200, 1000).text === "1,200 / 1,000");
  check("time left", H.timeLeft("2026-11-25T12:00:00Z", Date.parse("2026-11-23T10:30:00Z")) === "2d 1h left"
    && H.timeLeft("2026-11-25T12:00:00Z", Date.parse("2026-11-25T11:50:00Z")) === "10m left" && H.timeLeft("2026-11-25T12:00:00Z", Date.parse("2026-11-26T00:00:00Z")) === "ended");
  check("reward text", H.rewardText(SMALL) === "Armor Sphere ×2, Armor Sphere+ ×3, 3,000 Zenny" && H.rewardText({ label: "x", items: [] }) === "x");
  check("reward state", H.rewardState({ state: "done", rewardState: "paid", claimed: true }) === "Reward claimed" && H.rewardState({ state: "open" }) === "");

  await new Promise((resolve) => server.listen(0, resolve));
  const browser = await chromium.launch();
  try {
    for (const width of [1280, 375]) {
      await accountPage(browser, width);
      await achievements(browser, width);
      await hunterPage(browser, width);
      await adminPage(browser, width);
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length) {
    console.log("bounties: " + failures.length + " problem(s)");
    failures.forEach((f) => console.log("  - " + f));
    process.exit(1);
  }
  console.log("bounties OK");
}

run().catch((error) => { console.error(error); process.exit(1); });
