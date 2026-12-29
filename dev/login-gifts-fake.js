/* A fake API for the account page's "Your gifts" card (js/account-login-gifts.js), for dev/check-gifts-card.js and its
   pictures. It adds to dev/account-qol-fake.js, which answers the rest of the account page:

     const fake = create("weekly");      // a name from CASES
     await fake.route(contextOrPage);
     fake.name = "seasons3";             // the next request gets that case
     fake.gets                           // how often the card was asked for

   The answers are those of hvmhfz_rest_api's README, "Login gifts" (29 Dec 2026), as they are at NOW, with the items of
   Erupe's schemas/hvmhfz/2026-12-login-gifts.sql. A gift day starts at 15:00 UTC, a gift week on Monday 00:00 UTC. */
"use strict";

const qol = require("./account-qol-fake.js");

const API = "https://api.hvmhfz.eclipseforge.xyz";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };

const NOW = "2026-12-31T12:00:00Z";            // a Thursday, with three seasons open
const NEXT_DAY = "2026-12-31T15:00:00Z";
const NEXT_WEEK = "2027-01-04T00:00:00Z";

const item = (id, name, qty) => ({ type: 7, id, name, nameJa: null, qty });
const zenny = (qty) => ({ type: 10, id: 0, name: "zenny", nameJa: "ゼニー", qty });
const ARIA = { chosenBy: "lastPlayed", id: 10, name: "Aria", rank: "grank" };
const BEXO = { chosenBy: "lastPlayed", id: 11, name: "Bexo", rank: "new" };
const NOBODY = { chosenBy: "lastPlayed", id: null, name: null, rank: "new" };

const card = (kind, given, of, next) => ({ kind, given, of, full: given === of, next });
const next = (kind, number, of, earliest, character, items) => ({ kind, number, of, ready: earliest === NOW, earliest, character, items });
const WEEKLY_1 = [item(7041, "Basic Sigil Mat", 1), item(27, "Max Potion", 1)];
const WELCOME_1 = [item(27, "Max Potion", 5), item(28, "Ancient Potion", 2), zenny(10000)];

const season = (key, name, from, to, given, items) => ({ season: key, name, nameJa: null, from, to, given, items });
const NEW_YEAR = (given) => season("newyear", "New Year gift", "2026-12-31T03:00:00Z", "2027-01-16T03:00:00Z", given,
  [item(10763, "New Years Gift \"Ram\"", 10), item(12488, "New Years Gift \"Monkey\"", 10)]);
const WINTER = (given) => season("winter", "Winter gift", "2026-12-01T03:00:00Z", "2027-03-01T03:00:00Z", given,
  [item(2910, "Cuff Base・Sprout", 10), item(2911, "Cuff Base・Red", 10)]);
const CHRISTMAS = (given) => season("christmas", "Christmas gift", "2026-12-09T03:00:00Z", "2027-01-01T03:00:00Z", given,
  [item(1044, "Christmas Card", 15), item(2070, "Old Frost Branch", 10)]);

const WEEKLY = card("weekly", 2, 4, next("weekly", 3, 4, NEXT_DAY, ARIA, [item(7041, "Basic Sigil Mat", 1)]));
const FULL = card("weekly", 4, 4, next("weekly", 1, 4, NEXT_WEEK, ARIA, WEEKLY_1));

/* name: [HTTP status, answer]; "offline": no network. */
const CASES = {
  weekly: [200, { card: WEEKLY, seasons: [] }],
  weeklyReady: [200, { card: card("weekly", 2, 4, next("weekly", 3, 4, NOW, ARIA, [zenny(10000)])), seasons: [] }],
  weeklyNone: [200, { card: card("weekly", 0, 4, next("weekly", 1, 4, NOW, ARIA, WEEKLY_1)), seasons: [] }],
  fullSameWeek: [200, { card: FULL, seasons: [] }],
  fullLaterWeek: [200, { card: card("weekly", 4, 4, next("weekly", 1, 4, NEXT_DAY, ARIA, WEEKLY_1)), seasons: [] }],
  fullReady: [200, { card: card("weekly", 4, 4, next("weekly", 1, 4, NOW, ARIA, WEEKLY_1)), seasons: [] }],
  welcomeNone: [200, { card: card("welcome", 0, 7, next("welcome", 1, 7, NOW, BEXO, WELCOME_1)), seasons: [] }],
  welcome: [200, { card: card("welcome", 3, 7, next("welcome", 4, 7, NEXT_DAY, BEXO, [item(9714, "Quick Max Potion", 3), item(1897, "Large Lucky Charm", 3)])), seasons: [] }],
  welcomeFull: [200, { card: card("welcome", 7, 7, next("weekly", 1, 4, NEXT_DAY, BEXO, [item(27, "Max Potion", 2)])), seasons: [] }],
  noCharacter: [200, { card: card("welcome", 0, 7, next("welcome", 1, 7, NOW, NOBODY, WELCOME_1)), seasons: [] }],
  noCharacterWeekly: [200, { card: card("weekly", 1, 4, next("weekly", 2, 4, NOW, NOBODY, [zenny(5000)])), seasons: [] }],
  seasons1: [200, { card: WEEKLY, seasons: [NEW_YEAR(false)] }],
  seasons3: [200, { card: FULL, seasons: [WINTER(true), CHRISTMAS(true), NEW_YEAR(false)] }],
  cardOff: [200, { seasons: [WINTER(true)] }],
  cardOffNoSeason: [200, { seasons: [] }],
  seasonsOff: [200, { card: WEEKLY }],
  bothOff: [200, {}],
  markup: [200, { card: card("weekly", 2, 4, next("weekly", 3, 4, NOW, Object.assign({}, ARIA, { name: "<b>Aria</b>" }), [item(27, "<img src=x onerror=alert(1)>", 1)])),
    seasons: [Object.assign(NEW_YEAR(false), { name: "<i>New Year</i>" })] }],
  notFound: [404, { message: "Login gifts are not enabled." }],
  unavailable: [503, { message: "The login gifts cannot be read right now." }],
  broken: [500, { message: "boom" }],
  signedOut: [401, null],
  offline: [0, null]
};

const CHARACTERS = [
  { id: 10, name: "Aria", hr: 999, gr: 120, weaponType: "Long Sword", female: true, lastLogin: "2026-12-31T09:00:00Z" },
  { id: 11, name: "Bexo", hr: 7, gr: 0, weaponType: "Hammer", female: false, lastLogin: "2026-12-20T09:00:00Z" }];
const DETAILS = (id) => ({ characterId: id, name: (CHARACTERS.find((c) => c.id === id) || { name: "Cirra" }).name, ownCharacter: id !== 99, hasSave: false,
  equipment: [], loadouts: { sets: [], notDecoded: null },
  boxes: { equipmentBox: { used: 0, capacity: 4500, pieces: [] }, itemBox: { stacks: 0, quantity: 0 }, pouch: { stacks: 0, quantity: 0 }, warehouse: { stacks: 0, quantity: 0 } },
  stats: { hr: 999, gr: 120, weaponType: "Long Sword", female: true, playtimeSeconds: 360000, zenny: 52000, gzenny: 0, cp: 0, huntsLifetime: 812, guild: null, coins: {} } });
const STORAGE = (id) => ({ characterId: id, name: "", zenny: 52000, gzenny: 0, cp: 0, itemBox: [], pouch: [], warehouse: [],
  stamps: { hlTotal: 0, hlRedeemed: 0, exTotal: 0, exRedeemed: 0 }, house: null });
const NEXT_STEP = { characterName: "Aria", summary: "GR 120: you are on the G Rank road.", recommended: "Hunt G Rank quests until GR 200.", details: [], notes: [], links: [] };
const bounty = (id, title, progress, goal, size) => ({ id, cadence: "weekly", title, size, progress, goal, state: "open", expiresAt: "2027-01-10T00:00:00Z",
  reward: { items: [{ type: 7, id: 7041, name: "Basic Sigil Mat", quantity: 2 }] } });
const BOUNTIES = (id) => ({ characterId: id, characterName: DETAILS(id).name, stage: null, rerollsLeft: 1, daily: null, badges: [], milestones: { done: 3, total: 29, near: [] },
  weekly: [{ period: "2026-W53", current: true, done: 0, total: 3, expiresAt: "2027-01-10T00:00:00Z",
    bounties: [bounty(1, "Hunt 2 Espinas", 1, 2, "small"), bounty(2, "Clear 5 G Rank quests", 3, 5, "medium"), bounty(3, "Hunt 3 large monsters", 0, 3, "small")] }] });

function create(name, options) {
  const o = options || {};     // characters: [] for an account without one; admin; noNextStep: that route answers 404
  const rest = qol.create();
  const characters = o.characters || CHARACTERS;
  const fake = { name, gets: 0, auth: null };
  fake.route = async (target) => {
    await rest.route(target);
    await target.route(API + "/api/account**", route);
    await target.route(API + "/api/account/**", route);
  };
  function route(r) {
    const p = new URL(r.request().url()).pathname;
    const reply = (status, body) => r.fulfill({ status, contentType: "application/json", headers: CORS, body: body === null ? "" : JSON.stringify(body) });
    if (r.request().method() === "OPTIONS") return r.fallback();
    if (p === "/api/account/login-gifts") {
      fake.gets++;
      fake.auth = r.request().headers().authorization;
      const [status, body] = CASES[fake.name];
      return status ? reply(status, body) : r.abort();
    }
    if (p === "/api/account") return reply(200, { username: "hunter", roles: o.admin ? ["ROLE_USER", "ROLE_ADMIN"] : ["ROLE_USER"], characters: characters.length, lastLogin: null, discordLinked: true });
    if (p === "/api/account/characters") return reply(200, characters);
    const m = p.match(/^\/api\/account\/characters\/(\d+)\/([a-z-]+)$/);
    if (!m) return r.fallback();
    const id = Number(m[1]);
    if (m[2] === "details") return reply(200, DETAILS(id));
    if (m[2] === "storage") return reply(200, STORAGE(id));
    if (m[2] === "next-step") return o.noNextStep ? reply(404, {}) : reply(200, NEXT_STEP);
    if (m[2] === "bounties") return reply(200, BOUNTIES(id));
    if (m[2] === "hunts") return reply(200, { totalKills: 0, monsters: [], recent: [] });
    return r.fallback();
  }
  return fake;
}

module.exports = { create, CASES, NOW, serve: qol.serve };
