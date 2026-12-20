/* Bounties tab (js/admin-bounties.js): /api/admin/bounties/**. Made-up templates and gifts. Static answers. */
"use strict";

const TEMPLATES = [
  { code: "hunt-rath-1", cadence: "weekly", stageFrom: "hr1", stageTo: "hr3", size: "S", title: "Hunt a Rathalos", objective: { type: "hunt", monster: 11, count: 1 },
    weight: 10, reward: "gift-hr-s", badge: null, assigned: 42, enabled: true },
  { code: "daily-quests-3", cadence: "daily", stageFrom: null, stageTo: null, size: null, title: "Clear three quests", objective: { type: "quests", count: 3 },
    weight: 5, reward: null, badge: null, assigned: 130, enabled: false },
  { code: "milestone-100-hunts", cadence: "milestone", stageFrom: null, stageTo: null, size: null, title: "Slay 100 monsters", objective: { type: "hunts", total: 100 },
    weight: 0, reward: null, badge: "hunter-100", assigned: 8, enabled: true }
];
const REWARDS = [
  { code: "gift-hr-s", stage: "hr1", kind: "weekly", label: "Mega Potion x2", items: [{ type: 7, id: 13057, qty: 2 }] },
  { code: "gift-gr-m", stage: "gr1", kind: "weekly", label: "Zenny 50,000", items: [{ type: 10, qty: 50000 }] },
  { code: "set-bonus-gr", stage: "gr1", kind: "milestone", label: "Trial Coin G x5", items: [{ type: 20, qty: 5 }] }
];

module.exports = [
  ["GET", "/api/admin/bounties/status", { enabled: true, payout: false, tablesReady: true, templates: 3, templatesEnabled: 2, open: 17,
    lastRun: { at: "2026-12-19T04:00:00Z", tookMs: 820, touched: 150, setsMade: 3, dailiesMade: 40, credits: 12, completed: 6, paid: 0, bonuses: 1, expired: 2, failures: 0 },
    cursors: [{ source: "quest_log", lastId: 123456, updatedAt: "2026-12-19T04:00:00Z" }] }],
  ["GET", "/api/admin/bounties/templates", TEMPLATES],
  ["GET", "/api/admin/bounties/rewards", REWARDS],
  ["PUT", /^\/api\/admin\/bounties\/templates\/([^/]+)$/, (req, m) => Object.assign({}, TEMPLATES.filter((t) => t.code === decodeURIComponent(m[1]))[0] || TEMPLATES[0], req.body)],
  ["PUT", /^\/api\/admin\/bounties\/rewards\/([^/]+)$/, (req, m) => Object.assign({}, REWARDS.filter((r) => r.code === decodeURIComponent(m[1]))[0] || REWARDS[0], req.body)],
  ["POST", "/api/admin/bounties/run", { skipped: false, completed: 6, paid: 0 }]
];
