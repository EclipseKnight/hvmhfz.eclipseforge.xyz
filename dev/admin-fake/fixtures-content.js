/* Content tab (js/admin-content.js): /api/admin/content/*. Made-up rows. The first table opened is Festival prizes. */
"use strict";

const AT_ONCE = "At once: Erupe reads it at each request (no restart, no cache).";
const F = (name, label, type, extra) => Object.assign({ name, label, type, nullable: false, dflt: null, min: null, max: null, choices: [],
  names: null, help: "", maxBytes: 0 }, extra || {});
const T = (key, group, title, fields, extra) => Object.assign({ key, group, title, table: key, id: "id", idGiven: false,
  fixed: {}, filters: [], parent: null, fields, maxRows: 0, effect: AT_ONCE, lockable: false }, extra || {});

const SPECS = {
  items: 16700, eventQuestsMax: 509, restart: "None of these edits needs an Erupe restart: Erupe reads the tables at each request.",
  groups: [
    { key: "festival", title: "Festival", tables: [
      T("festa-prizes", "festival", "Festival prizes", [F("type", "List", "choice", { choices: ["personal", "guild"] }),
        F("tier", "Tier", "int", { min: 1, max: 10 }), F("souls_req", "Souls needed", "int", { min: 0, max: 10000000 }),
        F("item_id", "Item", "int", { min: 1, max: 65535, names: "item" }), F("num_item", "Quantity", "int", { min: 1, max: 999 })], { lockable: true }),
      T("festa-trials", "festival", "Festival trials", [F("objective", "Objective", "int", { min: 0, max: 65535 })], { maxRows: 255 })] },
    { key: "event-quests", title: "Event quests", tables: [
      T("event-quests", "event-quests", "Event quests", [F("quest_id", "Quest", "int", { names: "quest" }), F("quest_type", "Quest type", "int"),
        F("start_time", "Start", "time", { dflt: "now" })])] },
    { key: "cup", title: "Speedrun Cup", tables: [
      T("cup-quests", "cup", "Speedrun Cup quests", [F("solo_quest_id", "Solo quest", "int", { names: "quest" }),
        F("guild_quest_id", "Group quest", "int", { names: "quest", nullable: true }), F("quest_type", "Quest type", "int", { dflt: 18 }),
        F("title", "Title", "text", { maxBytes: 62 }), F("enabled", "In the rotation", "bool", { dflt: true })])] }
  ]
};

const ROWS = {
  "festa-prizes": { tableReady: true, lock: null, count: 3, maxRows: 0, rows: [
    { id: 41, type: "guild", tier: 2, souls_req: 5000, item_id: 1520, num_item: 3, _labels: { item_id: "Festi Ticket" } },
    { id: 42, type: "personal", tier: 1, souls_req: 1000, item_id: 7, num_item: 5, _labels: { item_id: "Potion" } },
    { id: 43, type: "personal", tier: 3, souls_req: 20000, item_id: 1520, num_item: 1, _labels: { item_id: "Festi Ticket" } }] },
  "festa-trials": { tableReady: true, lock: null, count: 1, maxRows: 255, rows: [{ id: 1, objective: 3, _labels: {} }] },
  "event-quests": { tableReady: true, listed: 2, listedMax: 509, count: 2, rows: [
    { id: 10, quest_id: 58043, quest_type: 46, start_time: "2026-12-01T00:00:00Z", _labels: { quest_id: "Keoaruboru Test Quest" } },
    { id: 11, quest_id: 58011, quest_type: 46, start_time: "2026-12-05T00:00:00Z", _labels: { quest_id: "HC Support Test Quest" }, _disabled: true,
      _disabledBy: "boss", _disabledAt: "2026-12-10T12:00:00Z" }] },
  "cup-quests": { tableReady: true, lock: null, count: 4, maxRows: 100,
    rotation: { mode: "queue", cycle: 2, phase: "open", currentRow: 1, enabled: 3,
      queue: [{ id: 2, title: "Speedrun Cup: Test Hypnocatrice" }, { id: 13, title: "Speedrun Cup: Test Rukodiora" }, { id: 1, title: "Speedrun Cup: Test Espinas" }],
      note: "The Speedrun Cup is open: this week plays #1 (Speedrun Cup: Test Espinas).",
      weeks: [{ cycle: 3, startsAt: "2026-12-24T15:00:00Z", row: 2 }, { cycle: 4, startsAt: "2027-01-14T15:00:00Z", row: 13 },
        { cycle: 5, startsAt: "2027-02-04T15:00:00Z", row: 1 }] },
    rows: [
      { id: 1, solo_quest_id: 60562, guild_quest_id: 60561, quest_type: 18, title: "Speedrun Cup: Test Espinas", enabled: true, _labels: { solo_quest_id: "Espinas Solo", guild_quest_id: "Espinas Group" } },
      { id: 2, solo_quest_id: 60493, guild_quest_id: 60494, quest_type: 18, title: "Speedrun Cup: Test Hypnocatrice", enabled: true, _labels: { solo_quest_id: "Hypnocatrice Solo", guild_quest_id: "Hypnocatrice Group" } },
      { id: 12, solo_quest_id: 64812, guild_quest_id: 64832, quest_type: 28, title: "Speedrun Cup: Test Elzelion", enabled: false, _labels: { solo_quest_id: "Elzelion Solo", guild_quest_id: "Elzelion Group" } },
      { id: 13, solo_quest_id: 64800, guild_quest_id: 64820, quest_type: 43, title: "Speedrun Cup: Test Rukodiora", enabled: true, _labels: { solo_quest_id: "Rukodiora Solo", guild_quest_id: "Rukodiora Group" } }] }
};

const done = (req, m) => ({ table: m[1], id: Number(m[2]), row: {}, warnings: [] });

module.exports = [
  ["GET", "/api/admin/content", SPECS],
  ["GET", "/api/admin/content/quest-search", [{ id: 58043, name: "Keoaruboru Test Quest", category: "G Event" }]],
  ["POST", "/api/admin/content/cup-quests/queue", (req) => ({ order: req.body.order })],
  ["GET", /^\/api\/admin\/content\/(festa-prizes|festa-trials|event-quests|cup-quests)$/, (req, m) => ROWS[m[1]]],
  ["POST", /^\/api\/admin\/content\/(festa-prizes|festa-trials|event-quests|cup-quests)$/, (req, m) => ({ table: m[1], id: 50, row: Object.assign({ id: 50 }, req.body), warnings: [] })],
  ["PUT", /^\/api\/admin\/content\/(festa-prizes|festa-trials|event-quests|cup-quests)\/(\d+)$/, (req, m) => ({ table: m[1], id: Number(m[2]), row: req.body, warnings: [] })],
  ["POST", /^\/api\/admin\/content\/(festa-prizes|festa-trials|event-quests|cup-quests)\/(\d+)\/(?:delete|disable|enable)$/, done],
  ["POST", /^\/api\/admin\/content\/(event-quests)\/disabled\/(\d+)\/delete$/, done]
];
