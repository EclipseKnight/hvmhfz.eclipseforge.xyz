#!/usr/bin/env node
/* Checks the hunter card (js/hunter-card.js, the "Hunter card" tab of hunters.html?id=) against canned API answers:

   - what it says, under node: a new hunter, one with HR only, one in G rank without Road and a veteran with everything
     get only the facts they have: nothing empty, no "-", no 0; Duremudira's districts are one monster; whole hours;
   - data/card-art.json: every picture on this site exists, every weapon class and guide monster with an id has one;
   - in headless Chromium at 1280 and 375 px: each of the four is drawn (its size, not one flat colour, no page error, no
     sideways scroll), the weapon and monster pictures are asked for, long and Japanese names stay inside, the saved
     frame and background, #card-<frame> and #card-<frame>-<background> links, official monster names, the download,
     a tap that shows the card large on a phone, and a card without the models site's pictures.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-hunter-card.js
     SHOTS=<folder> ... also saves the cards there.

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const Card = require("../js/hunter-card.js");

const root = path.join(__dirname, "..");
const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail !== undefined ? ": " + detail : "")); };

/* ---------- four made-up hunters in the API's shapes ---------- */

const base = { female: false, lastLogin: "2026-12-26T10:00:00Z", guildId: null, guildName: null, guildRank: null, guildJoined: null, gr: 0,
  rengokuMpStages: null, rengokuMpPoints: null, rengokuSpStages: null, rengokuSpPoints: null, titles: 0, totalKills: 0, topMonsters: [],
  playtimeSeconds: 0, online: false, weaponTime: [], weaponTimeSince: null, towerRank: null, towerPoints: null };
const place = (rank, floor) => ({ rank, of: 40, floor, points: floor ? 100 : null });
const road = (a, b, c, d) => [{ key: "0", name: "Zenith Road", current: true, open: a, solo: b }, { key: "original", name: "Original Road", current: false, open: c, solo: d }];
const none = place(null, null);
const HUNTERS = {
  1: { hunter: { ...base, id: 1, name: "Fresh", hr: 1, weapon: "Long Sword", playtimeSeconds: 240, weaponTime: [{ weaponType: 7, weapon: "Long Sword", seconds: 200 }] },
    road: road(none, none, none, none), sky: { tracking: true, floors: 0, clears: 0, kills: 0 }, runs: 0 },
  2: { hunter: { ...base, id: 2, name: "Climber", hr: 120, weapon: "Hammer", guildId: 5, guildName: "Night Watch", guildRank: "Member", guildJoined: "2026-11-02T00:00:00Z",
      playtimeSeconds: 7300, totalKills: 31, topMonsters: [{ id: 6, name: "Yian Kut-Ku", kills: 30 }, { id: 11, name: "Rathalos", kills: 1 }] }, runs: 12 },
  3: { hunter: { ...base, id: 3, name: "WWWWWWWWWWWWWWW", hr: 999, gr: 320, weapon: "Bow", guildId: 6, guildName: "WWWWWWWWWWWWWWWWWWWW", guildRank: "Sub-leader",
      playtimeSeconds: 1487053, totalKills: 900, topMonsters: [{ id: 75, name: "Volganos", kills: 90 }, { id: 132, name: "Block1 Duremudira", kills: 50 },
        { id: 145, name: "Block2 Duremudira", kills: 45 }, { id: 71, name: "White Fatalis", kills: 20 }] } },
  4: { hunter: { ...base, id: 4, name: "狩人ハンターの村", hr: 999, gr: 999, weapon: "Bow", guildId: 7, guildName: "猟団の夜明け", guildRank: "Leader", towerRank: 57,
      rengokuMpStages: 102, rengokuMpPoints: 1305313, rengokuSpStages: 44, rengokuSpPoints: 34377, playtimeSeconds: 14756400, totalKills: 41481,
      weaponTime: [{ weaponType: 13, weapon: "Magnet Spike", seconds: 90000 }, { weaponType: 10, weapon: "Bow", seconds: 4000 }, { weaponType: 3, weapon: "Lance", seconds: 60 }],
      topMonsters: [71, 150, 121, 11, 170, 80, 76].map((id, i) => ({ id, name: ["White Fatalis", "Toa Tesukatora", "Baruragaru", "Rathalos", "Bogabadorumu", "Espinas", "Tigrex"][i], kills: 3000 - i * 100 })) },
    road: road(place(3, 77), place(1, 40), place(98, 102), none), sky: { tracking: true, floors: 132, clears: 40, kills: 44, floorsRank: 4 }, runs: 310,
    cup: { classes: [{ name: "Magnet Spike", entries: [{ rank: 2, name: "狩人ハンターの村", time: "03:21" }] }] },
    badges: [{ code: "ms-gr500", name: "G Rank 500", tier: 2 }, { code: "ms-grank", name: "G Rank", tier: 2 }, { code: "ms-road-100", name: "Road Floor 100", tier: 3 }] }
};

/* ---------- what it says ---------- */

const sorted = (list) => { // as js/hunters.js roadStandings
  const p = (x) => (x && x.rank ? x : null);
  return list && { current: { name: list[0].name, open: p(list[0].open), solo: p(list[0].solo) }, original: { name: list[1].name, open: p(list[1].open), solo: p(list[1].solo) } };
};
function said(id) {
  const h = HUNTERS[id];
  const cup = h.cup && { rank: 2, time: "03:21", board: "Magnet Spike" };
  return Card.model(h.hunter, { road: sorted(h.road), sky: h.sky, cup, runs: h.runs, badges: h.badges });
}
function words() {
  const [fresh, climber, g, veteran] = [1, 2, 3, 4].map(said);
  check("new hunter: name, rank and weapon only", JSON.stringify([fresh.rank.unit, fresh.rank.value, fresh.weapon.name, fresh.weapon.time, fresh.monsters, fresh.facts, fresh.badges, fresh.guild])
    === JSON.stringify(["HR", "1", "Long Sword", "", [], [], [], ""]), JSON.stringify(fresh));
  check("HR only: the game's rank and the way to 999", climber.rank.unit + climber.rank.value + " " + climber.rank.ofText === "HR4 120 of 999", JSON.stringify(climber.rank));
  check("HR only: facts", climber.facts.map((f) => f.label + "=" + f.value).join() === "Hunts=31,Play time=2 hours,Quest runs=12", JSON.stringify(climber.facts));
  check("HR only: monsters", climber.monsters.map((m) => m.name + "=" + m.kills).join() === "Yian Kut-Ku=30 hunts,Rathalos=1 hunt", JSON.stringify(climber.monsters));
  check("G rank: GR large, HR small", g.rank.unit + g.rank.value + " " + g.rank.small === "GR320 HR7");
  check("G rank: Duremudira once, most first", g.monsters.map((m) => m.name + "=" + m.kills).join() === "Duremudira=95 hunts,Volganos=90 hunts,White Fatalis=20 hunts", JSON.stringify(g.monsters));
  check("G rank: no Road or Sky", g.facts.map((f) => f.label).join() === "Hunts,Play time", JSON.stringify(g.facts));
  check("veteran: the weapon with the most hours", veteran.weapon.slug === "magnet-spike" && veteran.weapon.time === "25 hours", JSON.stringify(veteran.weapon));
  check("veteran: eight facts, two rows", veteran.facts.map((f) => f.label + "=" + f.value).join("|") ===
    "Hunts=41,481|Play time=4,099 hours|Open Road best=Floor 102|Solo Road best=Floor 44|Sky Corridor=132 floors|Speedrun Cup=#2|Zenith Road=#1|Original Road=#98", JSON.stringify(veteran.facts));
  check("veteran: six monsters, three badges", veteran.monsters.length === 6 && veteran.badges.length === 3);
  const odd = Card.model({ id: 9, name: null, hr: 0, gr: null, weapon: "Unknown", topMonsters: null }, null);
  check("nothing known: still a card", odd.name === "Hunter" && odd.rank === null && odd.weapon === null && !odd.facts.length, JSON.stringify(odd));
  [fresh, climber, g, veteran, odd].forEach((m, i) => {
    const values = m.facts.map((f) => f.value).concat(m.monsters.map((x) => x.kills));
    check("hunter " + (i + 1) + ": no stand-ins", !values.some((v) => /^-?$|^0\b|undefined|null|NaN/.test(v)), values.join("|"));
  });
  check("rows close up", JSON.stringify([1, 3, 4, 5, 7].map((n) => Card.rows(n, 3))) === "[[1],[3],[2,2],[3,2],[3,2,2]]");

  const art = JSON.parse(fs.readFileSync(path.join(root, "data/card-art.json"), "utf8"));
  [].concat(art.places.map((p) => p.src), Object.values(art.weapons), Object.values(art.monsters)).forEach((p) => {
    check("card-art: " + p, p.startsWith("models/thumb/") || fs.existsSync(path.join(root, p)), "no such file");
  });
  const names = /var WEAPON_NAMES = \[([^\]]*)\]/.exec(fs.readFileSync(path.join(root, "js/hunters.js"), "utf8"))[1].match(/"[^"]+"/g).map((n) => Card.slug(JSON.parse(n)));
  names.forEach((n) => check("card-art: weapon " + n, !!art.weapons[n] && fs.existsSync(path.join(root, "assets/icons/2x", n + "-0.png"))));
  const missing = JSON.parse(fs.readFileSync(path.join(root, "data/monsters/index.json"), "utf8")).filter((m) => (m.ids || []).some((id) => !art.monsters[id]));
  check("card-art: every monster with an id (else run dev/make-card-art.py)", !missing.length, missing.map((m) => m.slug).join());
}

/* ---------- the tab ---------- */

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
  fs.readFile(path.join(root, decodeURIComponent(req.url.split("?")[0])), (err, data) => {
    res.writeHead(err ? 404 : 200, { "Content-Type": types[path.extname(req.url.split("?")[0])] || "application/octet-stream" });
    res.end(err ? "" : data);
  });
});
const base_ = () => "http://127.0.0.1:" + server.address().port;
const PIXEL = fs.readFileSync(path.join(root, "assets/icons/2x/bow-0.png")); // stands in for the models site's pictures

async function open(browser, width, url, opts) {
  opts = opts || {};
  const ctx = opts.ctx || await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: width < 600 ? 2 : 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const s = { ctx, page, errors: [], models: [] };
  page.on("pageerror", (e) => s.errors.push(e.message));
  await page.route((u) => u.host !== new URL(base_()).host, (route) => {
    const u = new URL(route.request().url()), headers = { "Access-Control-Allow-Origin": "*" };
    if (u.host === "eclipseknight.github.io") {
      s.models.push(u.pathname);
      return opts.noModels ? route.abort() : route.fulfill({ body: PIXEL, headers, contentType: "image/png" });
    }
    const m = /\/api\/public\/(hunters|road\/hunter|sky\/hunter|quests\/hunter)\/(\d+)(\/badges)?$/.exec(u.pathname);
    const h = m && HUNTERS[m[2]];
    let json = null;
    if (h && m[1] === "hunters") json = m[3] ? (h.badges ? { characterId: +m[2], shown: h.badges, count: 3, total: 37 } : null) : h.hunter;
    else if (h && m[1] === "road/hunter") json = h.road;
    else if (h && m[1] === "sky/hunter") json = h.sky;
    else if (h) json = h.runs === undefined ? null : { items: [], total: h.runs };
    else if (u.pathname.endsWith("/tournament/standings")) json = { current: HUNTERS[4].cup, last: null };
    return route.fulfill(json ? { json, headers } : { status: 404, json: {}, headers });
  });
  await page.goto(base_() + url);
  await page.waitForSelector("canvas.card-preview:not([hidden])", { timeout: 20000 }).catch(() => {});
  return s;
}
const facts = (page) => page.evaluate(() => {
  const c = document.querySelector("canvas.card-preview");
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  const at = (x, y) => Array.from(d.slice((y * c.width + x) * 4, (y * c.width + x) * 4 + 3)).join();
  const seen = new Set();
  for (let i = 0; i < 4000; i++) seen.add(at((i * 97) % c.width, (i * 61) % c.height));
  return { w: c.width, h: c.height, colours: seen.size, label: c.getAttribute("aria-label"), corner: at(24, 600), sky: at(1500, 80),
    sideways: document.documentElement.scrollWidth - window.innerWidth,
    pressed: Array.from(document.querySelectorAll(".card-chips [aria-pressed=true]")).map((b) => b.textContent).join() };
});

async function four(browser, width) {
  const heights = { 1: 630, 2: 0, 3: 0, 4: 1036 };
  await Promise.all([1, 2, 3, 4].map(async (id) => {
    const L = width + " px hunter " + id + ": ";
    const s = await open(browser, width, "/hunters.html?id=" + id + "#card");
    const f = await facts(s.page);
    check(L + "size", f.w === 1800 && f.h >= 945 && f.h <= 1560 && (!heights[id] || f.h === heights[id] * 1.5), f.w + " x " + f.h);
    check(L + "drawn", f.colours > 500, f.colours);
    check(L + "label", f.label.includes(HUNTERS[id].hunter.name) && !/ - |undefined|null/.test(f.label), f.label);
    check(L + "monster pictures asked", s.models.filter((p) => p.includes("/thumb/monster/")).length === Card.model(HUNTERS[id].hunter).monsters.length, s.models.join());
    check(L + "no sideways scroll", f.sideways <= 0, f.sideways);
    check(L + "first frame and background", f.pressed === "Brass,Mezeporta", f.pressed);
    check(L + "no page errors", !s.errors.length, s.errors.join("; "));
    if (process.env.SHOTS) {
      const data = await s.page.evaluate(() => document.querySelector("canvas.card-preview").toDataURL("image/png"));
      fs.writeFileSync(path.join(process.env.SHOTS, "card-" + id + "-" + width + ".png"), Buffer.from(data.split(",")[1], "base64"));
    }
    await s.ctx.close();
  }));
}

async function choices(browser) {
  // an old link, then a pick: the address and the next visit keep it
  const s = await open(browser, 1280, "/hunters.html?id=2#card-frost");
  const frost = await facts(s.page);
  check("#card-frost", frost.pressed === "Frost,Mezeporta", frost.pressed);
  await s.page.click('[data-frame="ember"]');
  await s.page.click('[data-place="hall"]');
  await s.page.waitForTimeout(600);
  const ember = await facts(s.page);
  check("a pick is drawn", ember.corner !== frost.corner && ember.sky !== frost.sky, frost.corner + " / " + ember.corner);
  check("a pick is in the address", s.page.url().endsWith("#card-ember-hall"), s.page.url());
  const [file] = await Promise.all([s.page.waitForEvent("download", { timeout: 10000 }), s.page.click("text=Download card")]);
  check("download name", file.suggestedFilename() === "Climber-hunter-card-ember.png", file.suggestedFilename());
  check("download is a PNG", fs.readFileSync(await file.path()).subarray(1, 4).toString() === "PNG");
  const again = await open(browser, 1280, "/hunters.html?id=1#card", { ctx: s.ctx });
  check("the pick is remembered", (await facts(again.page)).pressed === "Ember,Guild Hall", (await facts(again.page)).pressed);
  const link = await open(browser, 1280, "/hunters.html?id=1#card-brass-sky", { ctx: s.ctx });
  check("a link wins over it", (await facts(link.page)).pressed === "Brass,Sky Corridor", (await facts(link.page)).pressed);
  check("choices: no page errors", ![s, again, link].some((x) => x.errors.length));
  await s.ctx.close();
}

async function rest(browser) {
  const names = await open(browser, 1280, "/hunters.html?id=3&names=official#card");
  check("official monster names", (await facts(names.page)).label.includes("Lavasioth 90 hunts"), (await facts(names.page)).label);
  await names.ctx.close();
  const bare = await open(browser, 1280, "/hunters.html?id=4#card", { noModels: true });
  check("without the models site: still drawn, and it can be saved", (await facts(bare.page)).colours > 500 && !bare.errors.length, bare.errors.join());
  await bare.ctx.close();
  const phone = await open(browser, 375, "/hunters.html?id=4#card");
  await phone.page.click("canvas.card-preview");
  const large = await phone.page.evaluate(() => [document.querySelector("canvas.card-preview").getBoundingClientRect().width, document.documentElement.scrollWidth - window.innerWidth]);
  check("phone: a tap shows it large inside its box", large[0] === 900 && large[1] <= 0, large.join());
  await phone.ctx.close();
}

(async () => {
  words();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch();
  try {
    await Promise.all([four(browser, 1280), choices(browser)]);
    await Promise.all([four(browser, 375), rest(browser)]);
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) { console.log(failures.length + " differences:\n  " + failures.join("\n  ")); process.exit(1); }
  console.log("hunter card OK");
})().catch((e) => { console.error(e); process.exit(1); });
