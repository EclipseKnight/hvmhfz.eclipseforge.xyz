/* Streamers tab (js/admin-streamers.js): /api/admin/streamers/**. Made-up games and creators. Static answers. */
"use strict";

const GAMES = [
  { id: 1, name: "Monster Hunter Frontier Z", aliases: ["MHF-Z", "MHFZ"], titleKeywords: ["hunsterverse"], twitchGameId: "491318", kickCategoryId: "123",
    enabled: true, sortOrder: 1, updatedBy: "boss", updatedAt: "2026-12-10T10:00:00Z" },
  { id: 2, name: "Monster Hunter Online", aliases: [], titleKeywords: [], twitchGameId: null, kickCategoryId: null,
    enabled: false, sortOrder: 2, updatedBy: null, updatedAt: null }
];
const CREATORS = [
  { id: 31, discordId: "123456789012345678", displayName: "Lumi Streams", twitch: "lumistreams", youtube: "@lumi", kick: null, tiktok: null,
    about: "Weekly G Rank runs.", status: "pending", followers: 0, decidedBy: null, decidedAt: null },
  { id: 32, discordId: "223456789012345678", displayName: "Old Hand", twitch: "oldhand", youtube: null, kick: "oldhand", tiktok: "oldhand",
    about: "", status: "approved", followers: 12, decidedBy: "boss", decidedAt: "2026-12-01T10:00:00Z" },
  { id: 33, discordId: "323456789012345678", displayName: "Skipped One", twitch: null, youtube: "UCmadeup", kick: null, tiktok: null,
    about: "", status: "declined", followers: 0, decidedBy: "mira", decidedAt: "2026-12-05T10:00:00Z" }
];

module.exports = [
  ["GET", "/api/admin/streamers/games", { tableReady: true, items: GAMES }],
  ["POST", "/api/admin/streamers/games", (req) => Object.assign({ id: 3 }, req.body)],
  ["PUT", /^\/api\/admin\/streamers\/games\/(\d+)$/, (req, m) => Object.assign({ id: Number(m[1]) }, req.body)],
  ["DELETE", /^\/api\/admin\/streamers\/games\/\d+$/, { message: "Deleted." }],
  ["GET", "/api/admin/streamers/creators", (req) => {
    const st = req.query.get("status");
    return { tableReady: true, counts: { pending: 1, approved: 1, declined: 1 }, items: CREATORS.filter((c) => st === "all" || c.status === st) };
  }],
  ["POST", /^\/api\/admin\/streamers\/creators\/\d+\/status$/, {}],
  ["DELETE", /^\/api\/admin\/streamers\/creators\/\d+$/, { message: "Removed." }]
];
