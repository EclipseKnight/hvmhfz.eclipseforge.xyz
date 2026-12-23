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
     draws the badges (bright pixels where it says they sit); a 404 shows nothing;
   - admin.html#bounties (js/admin-bounties.js): status and last run, Run now, templates enable and weight (PUT
     bodies), a reward edit refused with the API's message, then saved; view-only staff get no controls; an API
     without the routes hides the tab;
   - picking on (the answer's "picking": true, API branch bounty-picking-api BountyViews.slots): the daily's 2
     offers, this week's 4 slots and last week's open slot, each offer's progress and reward, the current pick
     pressed, a locked slot with its pick and dropped offers and no buttons, a done slot's reward state; a pick by
     keyboard (POST .../bounties/pick {cadence, period, slot, offerId}) with no layout jump and the focus kept;
     every refusal answer (rate 429, expired, disabled, no_reroll nothing fits and used, changed with the card got
     again, locked) as its short line in the slot; the slot reroll (two clicks, POST .../bounties/reroll {period,
     slot}, new offers, "used"); "picking": false keeps the one-per-slot view; at 375 px every Pick button fits its
     offer and the panel's screenshot is no wider than the page (SHOTS= saves account-bounties-picking-<width>.png);
   - gacha bounties (the answer's "gacha", BountyViews.gacha, only while they are on): the box after the weekly sets
     with up to 3 days' sets, today's first, each with its end time, its 3 bounties and the gift for all three (open,
     waiting, claimed, held); item 12452 shown as Cuff Token; no set yet today; no box under GR 700, and no box and no
     word of it without the field, with picking on or off (SHOTS= saves account-gacha-<width>.png);
   - every page at 375 and 1280 px: no sideways scroll, no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-bounties.js
     SHOTS=<folder> ... also saves screenshots there.
     PARTS=picking,gacha WIDTHS=375 ... runs only those parts (account, picking, gacha, board, hunter, admin) and widths:
     the whole check takes over a minute on a busy machine.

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
/* Picking on (API branch bounty-picking-api, BountyViews.slots): "picking" true and "slots": this week's 4, last
   week's open one, today's daily. Slot 1 unpicked with shadow progress on an offer, slot 2 picked by the player with
   no progress, slot 3 locked (progress, the others dropped), slot 4 done; last week's slot 4 unpicked; the daily's 2. */
const offer = (offerId, offerNo, title, progress, goal, state, reward) => ({ offerId, offerNo, title, progress, goal,
  reward: reward === undefined ? SMALL.label : reward, state: state || "offered" });
const pickOf = (o, bountyId, extra) => Object.assign({ bountyId, offerId: o.offerId, offerNo: o.offerNo, pickedBy: "player", title: o.title,
  progress: o.progress, goal: o.goal, reward: o.reward, rewardState: null }, extra || {});
const slot = (o) => Object.assign({ cadence: "weekly", period: "2026-11-23", current: true, slot: 1, size: "S",
  expiresAt: iso(NOW + 10 * DAY + 3 * 3600000), state: "unpicked", locked: false, pick: null, offers: [] }, o);
function pickingAccount(id, name) {
  const a = account(id, name);
  a.picking = true;
  const s2 = [offer(811, 1, "Hunt 2 Yian Kut-Ku", 0, 2, "picked"), offer(812, 2, "Hunt 1 Basarios", 0, 1), offer(813, 3, "Hunt 1 Gravios", 0, 1)];
  const s3 = [offer(821, 1, "Clear 2 G Rank quests solo", 1, 2, "picked", MEDIUM.label), offer(822, 2, "Clear a quest under 10 minutes", 0, 1, "dropped", MEDIUM.label),
    offer(823, 3, "Hunt 2 Tigrex", 0, 2, "dropped", MEDIUM.label)];
  const s4 = [offer(831, 1, "Reach Road floor 20", 20, 20, "picked"), offer(832, 2, "Slay Duremudira", 0, 1, "dropped"), offer(833, 3, "Clear 5 quests", 2, 5, "dropped")];
  a.slots = [
    slot({ slot: 1, offers: [offer(801, 1, "Hunt 2 <b>Espinas</b>", 1, 2), offer(802, 2, "Hunt 1 Rathalos", 0, 1), offer(803, 3, "Clear 3 G Rank quests", 0, 3)] }),
    slot({ slot: 2, state: "open", pick: pickOf(s2[0], 120), offers: s2 }),
    slot({ slot: 3, size: "M", state: "open", locked: true, pick: pickOf(s3[0], 121, { pickedBy: "auto" }), offers: s3 }),
    slot({ slot: 4, size: "open", state: "done", locked: true, pick: pickOf(s4[0], 122, { rewardState: "paid" }), offers: s4 }),
    slot({ period: "2026-11-16", current: false, slot: 4, size: "open", expiresAt: iso(NOW + 3 * DAY + 2 * 3600000),
      offers: [offer(841, 1, "Slay Duremudira", 0, 1), offer(842, 2, "Reach Road floor 30", 0, 30), offer(843, 3, "Hunt 3 Shogun Ceanataur", 0, 3)] }),
    slot({ cadence: "daily", period: "2026-11-25", current: true, slot: 1, expiresAt: iso(NOW + 5 * 3600000 + 20 * 60000),
      offers: [offer(851, 1, "Hunt 1 Gypceros", 0, 1, "offered", DAILY.label), offer(852, 2, "Hunt 1 Congalala", 0, 1, "offered", DAILY.label)] })
  ];
  return a;
}
/* Gacha bounties on (API BountyViews.gacha, BountyGachaTests): three days' sets open, today's first. Today: one done
   and waiting, two open; yesterday: all three done, the gift for all three waiting; the day before: ends soon. */
const today = Math.floor(NOW / DAY) * DAY;
const dayOf = (ago) => new Date(today - ago * DAY).toISOString().slice(0, 10);
const TOKEN_GIFT = (code, qty) => ({ code, label: qty + " Rusty Coin", items: [{ type: 7, id: 12452, name: "Rusty Coin", qty }] });
const gachaSet = (ago, monsters, done, bonus) => ({ period: dayOf(ago), current: ago === 0, endsAt: iso(today + (3 - ago) * DAY), done, total: 3,
  slots: monsters.map((m, i) => bounty({ id: 400 + ago * 10 + i, cadence: "gacha", period: dayOf(ago), slot: i + 1, stage: "zenith",
    title: "Hunt Zenith " + m + " (★3 or ★4)", expiresAt: iso(today + (3 - ago) * DAY), reward: TOKEN_GIFT("gacha-token", 1) }))
    .map((b, i) => i < done ? Object.assign(b, { progress: 1, state: "done", doneAt: iso(NOW - 3600000), rewardState: "paid", giftId: 950 + b.id,
    claimed: ago > 0, giftDeadline: iso(NOW + 27 * DAY) }) : b),
  bonus: Object.assign({ reward: TOKEN_GIFT("gacha-all3", 2), state: "open", giftId: null, claimed: false }, bonus || {}) });
const gachaOn = () => ({ minGr: 700, sets: [gachaSet(0, ["Espinas", "Rukodiora", "<b>Hypnoc</b>"], 1),
  gachaSet(1, ["Tigrex", "Khezu", "Gravios"], 3, { state: "paid", giftId: 990 }), gachaSet(2, ["Blangonga", "Espinas", "Anorupatisu"], 2)], eligible: true });
// the API's refusals of a pick or reroll (BountyJob.Refused): 409 {message, answer}, 429 for "rate"
const REFUSED = {
  locked: "Has progress, locked for the week.",
  no_reroll: "No other bounty can take its place.",
  used: "This character's reroll for this week is used.",
  expired: "That set is over.",
  rate: "Too many changes: at most 10 a minute.",
  changed: "That offer is no longer offered; the menu shows the new ones.",
  disabled: "Picking bounties is not on."
};
const findSlot = (a, b) => a.slots.find((s) => s.cadence === (b.cadence || "weekly") && s.period === b.period && s.slot === b.slot);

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
/* Pick a character on the account page's cards: Switch shows them (they hide once a character is open), then the card. */
async function pick(page, id) {
  if (await page.$eval("#char-picker", (n) => n.hidden)) await page.click("#char-switch");
  await page.click('#characters-body [data-details-id="' + id + '"]');
}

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
    if ((m = p.match(/^\/api\/account\/characters\/(\d+)\/bounties\/(pick|reroll)$/)) && req.method() === "POST") {
      const id = Number(m[1]);
      const a = api.chars[id];
      const s = sent && findSlot(a, sent);
      if (!s || (m[2] === "pick" && !sent.offerId)) return reply(400, { message: "Send {cadence: weekly|daily, period, slot} and, to pick, offerId or offerNo." });
      const code = api.next;
      api.next = null;
      if (code) {
        if (code === "changed") s.offers = s.offers.map((o) => offer(o.offerId + 2, o.offerNo, "New " + o.title, 0, o.goal, "offered", o.reward));
        const answer = code === "used" ? "no_reroll" : code;
        return reply(code === "rate" ? 429 : 409, { message: REFUSED[code], answer });
      }
      if (m[2] === "pick") {
        const o = s.offers.find((x) => x.offerId === sent.offerId);
        s.offers.forEach((x) => { x.state = x === o ? "picked" : "offered"; });
        s.state = "open";
        s.pick = pickOf(o, 130 + s.slot);
      } else {
        s.offers = [offer(861, 1, "Hunt 1 Lavasioth", 0, 1), offer(862, 2, "Hunt 1 Akantor", 0, 1), offer(863, 3, "Clear 2 quests", 0, 2)];
        s.state = "unpicked";
        s.pick = null;
        a.rerollsLeft = 0;
      }
      return reply(200, a);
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
  await s.page.waitForSelector("#characters-body [data-details-id]", { state: "attached" });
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
  check(L + "set bonus line", v.sectionNotes.some((t) => /^1 of 4 done\. Finish the four Easy, Medium and open bounties for the weekly set bonus/.test(t)));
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
  await pick(s.page, 11);
  await waitNote(s.page, "Bexo");
  await s.page.click('[data-reroll="103"]');
  await s.page.click('[data-reroll="103"]');
  await s.page.waitForFunction(() => Array.from(document.querySelectorAll("#bounties-panel .form-alert")).some((a) => a.textContent), null, { timeout: 5000 }).catch(() => {});
  v = await panel(s.page);
  check(L + "reroll refused: API message", v.alert === "No other bounty can take its place.", v.alert);
  await shotOf(s.page, "#bounties-panel", "account-reroll-refused-" + width + ".png");

  // 404 (bounties off) and 503 (no tables) hide the panel
  await pick(s.page, 12);
  await s.page.waitForFunction(() => document.getElementById("bounties-panel").hidden, null, { timeout: 5000 }).catch(() => {});
  check(L + "404 hides the panel", (await panel(s.page)).hidden);
  await pick(s.page, 10);
  await waitNote(s.page, "Aldra");
  check(L + "shows again for a character with bounties", !(await panel(s.page)).hidden);
  await pick(s.page, 13);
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
  await o.page.waitForFunction(() => document.querySelectorAll("#characters-body [data-details-id]").length > 0, null, { timeout: 5000 }).catch(() => {});
  await o.page.waitForTimeout(600);
  check(width + " px account off: bounties asked", off.calls.some((c) => /\/bounties$/.test(c.path)));
  check(width + " px account off: panel hidden", (await panel(o.page)).hidden);
  check(width + " px account off: no page errors", o.errors.length === 0, o.errors.join("; "));
  await o.ctx.close();
}

/* ---------- the account page with picking on ---------- */

const slotsView = (page) => page.evaluate(() => {
  const p = document.getElementById("bounties-panel");
  const all = (root, sel) => Array.from(root.querySelectorAll(sel)).map((n) => n.textContent);
  return {
    hidden: p.hidden,
    sections: all(p, ".bounty-section > h3"),
    sectionNotes: all(p, ".bounty-section-note"),
    reroll: all(p, ".bounty-rerolls")[0] || "",
    rerolls: Array.from(p.querySelectorAll("[data-slot-reroll]")).map((b) => b.getAttribute("data-slot-reroll")),
    html: p.innerHTML,
    slots: Array.from(p.querySelectorAll(".bounty-slot")).map((c) => ({
      key: c.getAttribute("data-slot"),
      name: c.querySelector(".slot-name").textContent,
      tag: c.querySelector(".slot-state").textContent,
      msg: c.querySelector(".slot-msg").textContent,
      msgClass: c.querySelector(".slot-msg").className,
      offers: Array.from(c.querySelectorAll(".offer")).map((o) => ({
        id: o.getAttribute("data-offer"),
        title: o.querySelector(".offer-title").textContent,
        count: o.querySelector(".bounty-count").textContent,
        reward: (o.querySelector(".offer-reward") || {}).textContent || "",
        button: o.querySelector(".offer-pick") ? o.querySelector(".offer-pick").textContent + (o.querySelector(".offer-pick").getAttribute("aria-pressed") === "true" ? "*" : "") : null,
        tag: (o.querySelector(".offer-tag") || {}).textContent || null
      }))
    }))
  };
});
const slotOf = (v, key) => v.slots.find((s) => s.key === key) || { offers: [], msg: "" };
const box = (page, sel) => page.evaluate((s) => { const n = document.querySelector(s); if (!n) return null; const r = n.getBoundingClientRect();
  return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height }; }, sel);
const waitMsg = (page, key, re) => page.waitForFunction(([k, src]) => {
  const c = document.querySelector('#bounties-panel [data-slot="' + k + '"] .slot-msg');
  return c && new RegExp(src).test(c.textContent);
}, [key, re.source], { timeout: 5000 }).catch(() => {});

async function openPicking(browser, width, api) {
  const s = await newPage(browser, width, true);
  await fakeApi(s.page, api);
  await s.page.goto(base() + "/account.html#characters");
  await waitNote(s.page, "Aldra");
  await s.page.waitForSelector("#bounties-panel .bounty-slot", { timeout: 5000 }).catch(() => {});
  return s;
}

async function pickingPage(browser, width) {
  const L = width + " px picking: ";
  const W1 = "weekly 2026-11-23 1", W2 = "weekly 2026-11-23 2", W3 = "weekly 2026-11-23 3", W4 = "weekly 2026-11-23 4";
  const LW = "weekly 2026-11-16 4", D = "daily 2026-11-25 1";
  const api = newApi();
  api.chars[10] = pickingAccount(10, "Aldra");
  // Bexo: "picking" false with slots filled in: the one-per-slot view, no offers
  api.chars[11] = Object.assign(account(11, "Bexo"), { picking: false, slots: pickingAccount(11, "Bexo").slots });
  const s = await openPicking(browser, width, api);
  let v = await slotsView(s.page);
  check(L + "panel shows", !v.hidden);
  check(L + "sections", JSON.stringify(v.sections) === JSON.stringify(["Today's bounty", "This week's bounties", "Last week's bounties", "Milestones", "Badges"]), JSON.stringify(v.sections));
  check(L + "slots in order", JSON.stringify(v.slots.map((x) => x.key)) === JSON.stringify([D, W1, W2, W3, W4, LW]), JSON.stringify(v.slots.map((x) => x.key)));
  check(L + "slot names", JSON.stringify(v.slots.map((x) => x.name)) === JSON.stringify(["Daily", "Slot 1 · Easy", "Slot 2 · Easy", "Slot 3 · Medium", "Slot 4 · Open", "Slot 4 · Open"]),
    JSON.stringify(v.slots.map((x) => x.name)));
  check(L + "slot states", JSON.stringify(v.slots.map((x) => x.tag)) === JSON.stringify(["Pick one", "Pick one", "Picked", "Locked", "Done", "Pick one"]), JSON.stringify(v.slots.map((x) => x.tag)));
  check(L + "set notes", v.sectionNotes.some((t) => /^1 of 4 done\. Pick one offer in each slot/.test(t)) && v.sectionNotes.some((t) => /^0 of 1 done\. Still open: 3d (1|2)h left\./.test(t)),
    JSON.stringify(v.sectionNotes));
  const w1 = slotOf(v, W1);
  check(L + "offers with progress", JSON.stringify(w1.offers.map((o) => [o.id, o.count, o.button])) === JSON.stringify([["801", "1 / 2", "Pick"], ["802", "0 / 1", "Pick"], ["803", "0 / 3", "Pick"]]),
    JSON.stringify(w1.offers));
  check(L + "offer titles as text", w1.offers[0].title === "Hunt 2 <b>Espinas</b>" && !/<b>Espinas/.test(v.html.replace(/&lt;b&gt;/g, "")), w1.offers[0].title);
  check(L + "offer reward", w1.offers[0].reward === "Reward: " + SMALL.label, w1.offers[0].reward);
  check(L + "current pick pressed", JSON.stringify(slotOf(v, W2).offers.map((o) => o.button)) === JSON.stringify(["Picked*", "Pick", "Pick"]), JSON.stringify(slotOf(v, W2).offers));
  check(L + "locked slot: no buttons, pick and dropped", JSON.stringify(slotOf(v, W3).offers.map((o) => [o.button, o.tag, o.count])) === JSON.stringify([[null, "Picked", "1 / 2"], [null, "Dropped", "0 / 1"], [null, "Dropped", "0 / 2"]])
    && /^Locked/.test(slotOf(v, W3).msg), JSON.stringify(slotOf(v, W3)));
  check(L + "done slot: reward state", slotOf(v, W4).offers.every((o) => o.button === null) && /^Reward waiting in Claim Items/.test(slotOf(v, W4).msg), slotOf(v, W4).msg);
  check(L + "daily: 2 offers", JSON.stringify(slotOf(v, D).offers.map((o) => o.id + " " + o.button)) === JSON.stringify(["851 Pick", "852 Pick"]), JSON.stringify(slotOf(v, D).offers));
  check(L + "last week's slot: 3 offers", slotOf(v, LW).offers.length === 3);
  check(L + "slot reroll on unlocked weekly slots only", JSON.stringify(v.rerolls) === JSON.stringify([W1, W2, LW]), JSON.stringify(v.rerolls));
  check(L + "rerolls left", v.reroll === "1 slot reroll left this week", v.reroll);
  check(L + "no sideways scroll", (await sideways(s.page)) <= 0, String(await sideways(s.page)));
  // every Pick button inside its offer, big enough to tap
  const fit = await s.page.$$eval("#bounties-panel .offer", (rows) => rows.filter((o) => {
    const b = o.querySelector(".offer-pick, .offer-tag"), r = o.getBoundingClientRect(), q = b.getBoundingClientRect();
    return q.left < r.left || q.right > r.right + 0.5 || q.height < 40 || o.querySelector(".offer-progress").getBoundingClientRect().right > q.left;
  }).map((o) => o.getAttribute("data-offer")));
  check(L + "buttons fit their offers", fit.length === 0, fit.join(","));
  // the screenshot check: the panel drawn at the viewport's width (no part sticking out), saved with SHOTS=
  const png = await s.page.locator("#bounties-panel").screenshot();
  const pngWidth = png.readUInt32BE(16) / (width < 600 ? 2 : 1);
  const panelBox = await box(s.page, "#bounties-panel");
  check(L + "panel screenshot within the page", png.length > 1000 && pngWidth <= width && panelBox.x >= 0 && panelBox.x + panelBox.w <= width + 0.5,
    pngWidth + " px at x " + panelBox.x);
  // saved as a clip of the whole page, so the fixed nav bar (at the page's top) does not cover the panel
  if (process.env.SHOTS) {
    // the fixed and sticky nav bars hidden for the shot only, so they do not cover the panel
    await s.page.evaluate(() => Array.from(document.querySelectorAll("body *")).forEach((n) => {
      if (/fixed|sticky/.test(getComputedStyle(n).position)) { n.setAttribute("data-shot-hidden", ""); n.style.visibility = "hidden"; }
    }));
    await s.page.screenshot({ path: path.join(process.env.SHOTS, "account-bounties-picking-" + width + ".png"), fullPage: true,
      clip: { x: panelBox.x, y: panelBox.y, width: panelBox.w, height: panelBox.h } });
    await s.page.evaluate(() => document.querySelectorAll("[data-shot-hidden]").forEach((n) => { n.style.visibility = ""; n.removeAttribute("data-shot-hidden"); }));
  }

  // a pick by keyboard: focus, Enter; the POST body; nothing moves; the focus stays on the button, now "Picked"
  const sel802 = '[data-pick="802"]';
  const before = { button: await box(s.page, sel802), card: await box(s.page, '[data-slot="' + W1 + '"]'), next: await box(s.page, '[data-slot="' + W2 + '"]') };
  await s.page.focus(sel802);
  await s.page.keyboard.press("Enter");
  await waitMsg(s.page, W1, /^Picked: /);
  v = await slotsView(s.page);
  const pickPost = api.calls.filter((c) => c.method === "POST" && c.path === "/api/account/characters/10/bounties/pick").pop();
  check(L + "pick POST body", pickPost && JSON.stringify(pickPost.body) === JSON.stringify({ cadence: "weekly", period: "2026-11-23", slot: 1, offerId: 802 }), JSON.stringify(pickPost && pickPost.body));
  check(L + "pick drawn", slotOf(v, W1).msg === "Picked: Hunt 1 Rathalos." && /is-ok/.test(slotOf(v, W1).msgClass) && slotOf(v, W1).tag === "Picked"
    && JSON.stringify(slotOf(v, W1).offers.map((o) => o.button)) === JSON.stringify(["Pick", "Picked*", "Pick"]), JSON.stringify(slotOf(v, W1)));
  const after = { button: await box(s.page, sel802), card: await box(s.page, '[data-slot="' + W1 + '"]'), next: await box(s.page, '[data-slot="' + W2 + '"]') };
  const same = (a, b) => a && b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.h - b.h) < 0.5;
  check(L + "no layout jump on pick", same(before.button, after.button) && same(before.card, after.card) && same(before.next, after.next),
    JSON.stringify([before, after]));
  check(L + "focus kept on the picked offer", await s.page.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-pick")) === "802");
  await s.page.click(sel802);
  check(L + "the picked offer sends nothing again", api.calls.filter((c) => /\/bounties\/pick$/.test(c.path)).length === 1);

  // every refusal answer as a short plain line in its slot
  const refuse = async (code, sel, key, expect, label) => {
    api.next = code;
    if (sel.startsWith("[data-slot-reroll")) await s.page.click(sel);
    await s.page.click(sel);
    await waitMsg(s.page, key, new RegExp("^" + expect.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"));
    const got = slotOf(await slotsView(s.page), key);
    check(L + label, got.msg === expect && /is-refused/.test(got.msgClass), got.msg);
  };
  await refuse("rate", '[data-pick="801"]', W1, "Too many changes. Wait a minute and try again.", "rate (429)");
  await refuse("expired", '[data-pick="801"]', W1, "This set has ended, so it cannot change.", "expired");
  await refuse("disabled", '[data-pick="803"]', W1, "Picking is switched off right now.", "disabled");
  await refuse("no_reroll", '[data-slot-reroll="' + W2 + '"]', W2, "No other offers can take this slot's place.", "no_reroll (nothing fits)");
  check(L + "a reroll refused keeps the reroll", (await slotsView(s.page)).reroll === "1 slot reroll left this week");
  const gets = api.calls.filter((c) => c.method === "GET" && /\/characters\/10\/bounties$/.test(c.path)).length;
  await refuse("changed", '[data-pick="851"]', D, "This slot changed elsewhere. Here it is as it is now.", "changed");
  v = await slotsView(s.page);
  check(L + "changed: card got again", api.calls.filter((c) => c.method === "GET" && /\/characters\/10\/bounties$/.test(c.path)).length === gets + 1
    && JSON.stringify(slotOf(v, D).offers.map((o) => o.id)) === JSON.stringify(["853", "854"]), JSON.stringify(slotOf(v, D).offers.map((o) => o.id)));
  await refuse("locked", '[data-pick="842"]', LW, "Locked: this slot has progress, so it stays for this set.", "locked");
  v = await slotsView(s.page);
  check(L + "locked: its buttons go", slotOf(v, LW).offers.every((o) => o.button === null) && v.rerolls.indexOf(LW) < 0, JSON.stringify(slotOf(v, LW)));
  await refuse("used", '[data-slot-reroll="' + W1 + '"]', W1, "Your slot reroll for this week is used.", "no_reroll (used)");
  v = await slotsView(s.page);
  check(L + "used: no reroll buttons, says so", v.rerolls.length === 0 && /^Slot reroll used this week/.test(v.reroll), v.reroll);
  const sent = api.calls.filter((c) => c.method === "POST" && /\/bounties\/(pick|reroll)$/.test(c.path));
  check(L + "reroll body", sent.some((c) => /reroll$/.test(c.path) && JSON.stringify(c.body) === JSON.stringify({ period: "2026-11-23", slot: 2 })),
    JSON.stringify(sent.map((c) => c.body)));
  check(L + "no sideways scroll after the answers", (await sideways(s.page)) <= 0, String(await sideways(s.page)));
  check(L + "no page errors", s.errors.length === 0, s.errors.join("; "));

  // picking off: the one-per-slot view as before, even with slots in the answer
  await pick(s.page, 11);
  await waitNote(s.page, "Bexo");
  const off = await panel(s.page);
  check(L + "picking false: the old view", !off.hidden && off.titles[1] === "Hunt 2 <b>Espinas</b>" && JSON.stringify(off.rerolls) === JSON.stringify(["101", "103", "104", "92"])
    && off.reroll === "1 reroll left this week" && !/class="offer/.test(off.html) && !/data-slot/.test(off.html), JSON.stringify([off.titles, off.rerolls, off.reroll]));
  await s.ctx.close();

  // a slot reroll that works: two clicks, new offers, the reroll used
  const api2 = newApi();
  api2.chars[10] = pickingAccount(10, "Aldra");
  const r = await openPicking(browser, width, api2);
  await r.page.click('[data-slot-reroll="' + W2 + '"]');
  check(L + "reroll asks first", (await r.page.textContent('[data-slot-reroll="' + W2 + '"]')) === "New offers? Click again"
    && !api2.calls.some((c) => /reroll/.test(c.path)));
  await r.page.click('[data-slot-reroll="' + W2 + '"]');
  await waitMsg(r.page, W2, /^New offers/);
  v = await slotsView(r.page);
  const rp = api2.calls.filter((c) => c.method === "POST" && c.path === "/api/account/characters/10/bounties/reroll").pop();
  check(L + "reroll POST body", rp && JSON.stringify(rp.body) === JSON.stringify({ period: "2026-11-23", slot: 2 }), JSON.stringify(rp && rp.body));
  check(L + "rerolled offers drawn", JSON.stringify(slotOf(v, W2).offers.map((o) => o.id + " " + o.button)) === JSON.stringify(["861 Pick", "862 Pick", "863 Pick"])
    && slotOf(v, W2).tag === "Pick one" && slotOf(v, W2).msg === "New offers for this slot. Pick one.", JSON.stringify(slotOf(v, W2)));
  check(L + "reroll used", v.rerolls.length === 0 && /^Slot reroll used this week/.test(v.reroll), v.reroll);
  check(L + "focus on the slot after reroll", await r.page.evaluate(() => document.activeElement && document.activeElement.getAttribute("data-slot")) === W2);
  if (width > 600) await shot(r.page, "account-picking-page-" + width + ".png");
  check(L + "reroll: no page errors", r.errors.length === 0, r.errors.join("; "));
  await r.ctx.close();
}

/* ---------- the account page with gacha bounties on ---------- */

const gachaView = (page) => page.evaluate(() => {
  const p = document.getElementById("bounties-panel");
  const all = (n, sel) => Array.from(n.querySelectorAll(sel)).map((x) => x.textContent);
  const g = p.querySelector(".bounty-gacha");
  return { sections: all(p, ".bounty-section > h3"), word: /gacha bount|cuff token|rusty coin/i.test(p.textContent), box: !g ? null : {
    notes: Array.from(g.children).filter((n) => n.tagName === "P").map((n) => n.textContent),
    buttons: g.querySelectorAll("button").length,
    sets: Array.from(g.querySelectorAll(".gacha-set")).map((s) => ({ period: s.getAttribute("data-gacha"), name: s.querySelector("h4").textContent,
      line: s.querySelector(".bounty-section-note").textContent, titles: all(s, ".bounty .bounty-title"), tags: all(s, ".bounty-size"),
      rewards: all(s, ".bounty .bounty-reward-item"), states: all(s, ".bounty .bounty-state"),
      bonus: all(s, ".gacha-bonus .bounty-reward-item").join(), bonusState: all(s, ".gacha-bonus .bounty-state").join() })) } };
});

async function gachaPage(browser, width) {
  const L = width + " px gacha: ";
  const api = newApi();
  api.chars[10] = Object.assign(pickingAccount(10, "Aldra"), { gacha: gachaOn() });
  // Bexo: under GR 700, so the API sends no sets
  api.chars[11] = Object.assign(account(11, "Bexo"), { gacha: { minGr: 700, sets: [], eligible: false } });
  const s = await openPicking(browser, width, api);
  let v = await gachaView(s.page);
  check(L + "the box after the weekly sets", JSON.stringify(v.sections) === JSON.stringify(["Today's bounty", "This week's bounties", "Last week's bounties",
    "Gacha bounties", "Milestones", "Badges"]), JSON.stringify(v.sections));
  const sets = v.box ? v.box.sets : [];
  check(L + "three days' sets, today's first", JSON.stringify(sets.map((x) => x.period)) === JSON.stringify([dayOf(0), dayOf(1), dayOf(2)])
    && sets[0].name === "Today's set" && /^Set of \d+ [A-Z][a-z]+$/.test(sets[1].name), JSON.stringify(sets.map((x) => x.name)));
  if (sets.length === 3) {
    check(L + "done and end time", sets.every((x, i) => new RegExp("^" + [1, 3, 2][i] + " of 3 done\\. Ends .+ \\((" + (2 - i) + "d |\\d+h |\\d+m).*left\\)\\.$").test(x.line)),
      JSON.stringify(sets.map((x) => x.line)));
    check(L + "three bounties a set, as text", sets.every((x) => x.titles.length === 3 && x.tags.every((t) => t === "Gacha"))
      && sets[0].titles[0] === "Hunt Zenith Espinas (★3 or ★4)" && /<b>Hypnoc<\/b>/.test(sets[0].titles[2]), JSON.stringify(sets[0]));
    check(L + "the token by its name", sets.every((x) => x.rewards.every((t) => t === "Cuff Token") && x.bonus === "Cuff Token ×2"), JSON.stringify(sets[0].rewards) + sets[0].bonus);
    check(L + "gift states", sets[0].states.length === 1 && /^Reward waiting in Claim Items/.test(sets[0].states[0]) && sets[1].states.every((t) => t === "Reward claimed"),
      JSON.stringify(sets.map((x) => x.states)));
    check(L + "bonus states", sets[0].bonusState === "" && /^Reward waiting in Claim Items/.test(sets[1].bonusState), JSON.stringify(sets.map((x) => x.bonusState)));
  }
  check(L + "the rules", v.box && /^3 a day for hunters of GR 700 and up\. .*1 Cuff Token.*2 more.*open for 3 days\.$/.test(v.box.notes[0]) && v.box.notes.length === 2, JSON.stringify(v.box && v.box.notes));
  check(L + "nothing to pick or reroll", v.box && v.box.buttons === 0);
  check(L + "no sideways scroll", (await sideways(s.page)) <= 0, String(await sideways(s.page)));
  if (process.env.SHOTS) {
    // the sticky bars hidden for the shot only, so they do not cover the box
    const bars = await s.page.addStyleTag({ content: ".site-nav,.subtabs-bar,.char-bar{visibility:hidden!important}" });
    await shotOf(s.page, "#bounties-panel .bounty-gacha", "account-gacha-" + width + ".png");
    await bars.evaluate((n) => n.remove());
  }

  // under GR 700: no box, no word
  await pick(s.page, 11);
  await waitNote(s.page, "Bexo");
  v = await gachaView(s.page);
  check(L + "under GR 700: no box", v.box === null && !v.word && v.sections.length === 5, JSON.stringify(v.sections));

  // GR 700+, nothing yet today: says when; then a claimed and a held gift for all three
  api.chars[10].gacha = { minGr: 700, sets: [], eligible: true };
  await pick(s.page, 10);
  await waitNote(s.page, "Aldra");
  v = await gachaView(s.page);
  check(L + "no set yet", v.box && v.box.sets.length === 0 && v.box.notes.some((t) => /^Today's set appears after your next login or quest/.test(t)), JSON.stringify(v.box));
  api.chars[11].gacha = { minGr: 700, eligible: true, sets: [gachaSet(1, ["Tigrex", "Khezu", "Gravios"], 3, { state: "paid", claimed: true }),
    gachaSet(2, ["Tigrex", "Khezu", "Gravios"], 3, { state: "held" })] };
  await pick(s.page, 11);
  await waitNote(s.page, "Bexo");
  v = await gachaView(s.page);
  check(L + "older sets only", v.box && v.box.sets.length === 2 && v.box.notes.some((t) => /^Today's set appears/.test(t))
    && v.box.sets[0].bonusState === "Reward claimed" && /not switched on yet/.test(v.box.sets[1].bonusState), JSON.stringify(v.box));

  // the switch off (no "gacha" in the answer): as before, with picking and without
  delete api.chars[11].gacha;
  api.chars[10] = pickingAccount(10, "Aldra");
  for (const [id, name] of [[10, "Aldra"], [11, "Bexo"]]) {
    await pick(s.page, id);
    await waitNote(s.page, name);
    v = await gachaView(s.page);
    check(L + "off: no box, no word (" + name + ")", v.box === null && !v.word && v.sections.length === 5, JSON.stringify(v.sections));
  }
  check(L + "no page errors", s.errors.length === 0, s.errors.join("; "));
  await s.ctx.close();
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

  // the card: the badges are drawn where the canvas says they sit (data-badges: x,y,w,h in the 1200 wide layout, at 1.5x)
  await s.page.evaluate(() => { window.location.hash = "#card"; });
  await s.page.waitForSelector("canvas.card-preview:not([hidden])", { timeout: 15000 }).catch(() => {});
  const ink = await s.page.evaluate(() => {
    const c = document.querySelector("canvas.card-preview");
    const at = (c.getAttribute("data-badges") || "").split(",").map(Number);
    if (at.length !== 4) return -1;
    const d = c.getContext("2d").getImageData(...at.map((n) => Math.round(n * 1.5))).data;
    let bright = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 360) bright++;
    return bright;
  });
  check(L + "card draws the badges", ink > 1500, String(ink));
  check(L + "card names the badges", (await s.page.getAttribute("canvas.card-preview", "aria-label")).includes("G Rank 500 badge"));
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
  await o.page.waitForSelector("canvas.card-preview:not([hidden])", { timeout: 15000 }).catch(() => {});
  check(L + "404: card has no badges", (await o.page.getAttribute("canvas.card-preview", "data-badges")) === "");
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
  await s.page.click("#bt-run"); // a second click: live actions without a confirmation got the two-click one (admin redesign, Dec 2026)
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
    const parts = { account: accountPage, picking: pickingPage, gacha: gachaPage, board: achievements, hunter: hunterPage, admin: adminPage };
    const names = process.env.PARTS ? process.env.PARTS.split(",") : Object.keys(parts);
    const widths = process.env.WIDTHS ? process.env.WIDTHS.split(",").map(Number) : [1280, 375];
    for (const width of widths) {
      for (const name of names) {
        if (!parts[name]) throw new Error("no such part: " + name);
        await parts[name](browser, width);
      }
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
