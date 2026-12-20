/* Audit tab (js/admin.js): /api/admin/ops/audit/runs. Made-up accounts. */
"use strict";

const RUNS = [
  { startedAt: "2026-12-19T10:00:00Z", actions: 3, entries: [
    { at: "2026-12-19T11:00:00Z", account: "boss", action: "restart", target: "channel", result: "ok" },
    { at: "2026-12-19T10:30:00Z", account: "mira", action: "flag.approve", target: "flag 12", result: "ok" },
    { at: "2026-12-19T10:05:00Z", account: "boss", action: "roles.set", target: "tobias", result: "ok" }] },
  { startedAt: "2026-12-18T08:00:00Z", actions: 2, entries: [
    { at: "2026-12-18T09:30:00Z", account: "mira", action: "set.hide", target: "set 4", result: "ok" },
    { at: "2026-12-18T08:10:00Z", account: "boss", action: "restart", target: "api", result: "refused" }] }
];

module.exports = [
  ["GET", "/api/admin/ops/audit/runs", RUNS]
];
