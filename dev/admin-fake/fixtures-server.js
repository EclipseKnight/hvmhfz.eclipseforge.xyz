/* Server tab (js/admin.js): /api/admin/ops/services, logs and the short audit list. Made-up services. */
"use strict";

const SERVICES = [
  { service: "channel", label: "Game channel", available: true, state: "active (running)", since: "2026-12-10T04:00:00Z", restarts: 2, players: 14, notes: [] },
  { service: "login", label: "Login server", available: true, state: "active (running)", since: "2026-12-10T04:00:00Z", restarts: 0, players: null, notes: ["Patch gate on"] },
  { service: "api", label: "Website API", available: true, state: "failed", since: null, restarts: 5, players: null, notes: [] },
  { service: "voice", label: "Voice relay", available: false, state: "unknown", notes: [] }
];

module.exports = [
  ["GET", "/api/admin/ops/services", SERVICES],
  ["GET", /^\/api\/admin\/ops\/services\/[a-z-]+\/logs$/, (req) => ({ service: "channel",
    lines: req.query.get("errors") === "true" ? ["Dec 19 11:58:02 error: stage 394 missing"] : ["Dec 19 11:58:01 started quest 60001", "Dec 19 11:58:02 error: stage 394 missing"] })],
  ["POST", /^\/api\/admin\/ops\/services\/[a-z-]+\/restart$/, { message: "restart=ok" }],
  ["GET", "/api/admin/ops/audit", [
    { at: "2026-12-19T11:00:00Z", account: "boss", action: "restart", target: "channel", result: "ok" },
    { at: "2026-12-18T09:30:00Z", account: "mira", action: "flag.approve", target: "flag 12", result: "ok" }] ]
];
