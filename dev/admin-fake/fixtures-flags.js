/* Flags tab (js/admin-flags.js): /api/admin/flags/**. Made-up characters. Static: the same answer on every read. */
"use strict";

const rule = (key, label, subject, threshold, direction, severity, ceiling, currency, enabled) => ({ key, label, subject, kind: "currency",
  threshold, cap: 9999999, direction, severity, ceiling, currency, blocksImport: false, enabled, description: label + " (made-up description).",
  calibration: "live: median 20" });
const RULES = [
  rule("gcp", "GCP far over what play earns", "character", 200000, "above", "high", 102000, "gcp", true),
  rule("netcafe_points", "Cafe points far over normal", "character", 100000, "above", "medium", 30000, "netcafe_points", true),
  rule("frontier_points", "Frontier points far over income", "account", 50000, "above", "high", 25000, "frontier_points", false),
  rule("fast_progress", "HR 999 in very little playtime", "character", 36000, "below", "medium", null, null, true)
];
const flag = (id, o) => Object.assign({ id, characterId: 1000 + id, characterName: "Aldric Vane", userId: 50 + id, username: "aldric" + id,
  rule: "gcp", ruleLabel: RULES[0].label, severity: "high", value: 450000, threshold: 200000, cap: 9999999, direction: "above",
  why: "450,000 GCP is over 200,000. Made-up description.", currency: "gcp", currentValue: 450000, suggestedValue: 102000, source: "daily",
  importId: null, firstSeen: "2026-12-17T03:00:00Z", lastSeen: "2026-12-19T03:00:00Z", status: "open", reviewer: null, reviewedAt: null,
  note: null, approvedValue: null, online: false }, o || {});
const FLAGS = [
  flag(1, { characterName: "Mira Oakheart", severity: "critical", value: 9000000, currentValue: 9000000, suggestedValue: 102000 }),
  flag(2, { characterName: "Tobias Reed" }),
  flag(7, { rule: "fast_progress", ruleLabel: RULES[3].label, severity: "medium", characterName: "Corin Hale", value: 28800, currentValue: null,
    currency: null, suggestedValue: null, threshold: 36000, direction: "below", why: "HR 999 after 8.0 hours of play." }),
  flag(5, { characterName: "Sable Quinn", status: "approved", reviewer: "boss", reviewedAt: "2026-12-18T12:00:00Z", note: "Saved up on purpose" }),
  flag(6, { characterName: "Edda Marsh", status: "cheat", reviewer: "boss", reviewedAt: "2026-12-18T13:00:00Z", note: "clear", currentValue: 102000 })
];
const HISTORY = [
  { id: 30, at: "2026-12-18T13:00:00Z", action: "cheat", actor: "boss", oldValue: 450000, newValue: 102000, note: "clear", undoneAt: null, undoneBy: null, undoable: true },
  { id: 29, at: "2026-12-17T03:00:00Z", action: "flagged", actor: "scan", oldValue: null, newValue: null, note: null, undoneAt: null, undoneBy: null, undoable: false }
];
const COUNTS = { open: 3, critical: 1, approved: 1, cheat: 1 };
const SUBJECT = {
  character: { id: 1001, name: "Mira Oakheart", hr: 999, gr: 120, mainWeapon: { name: "Lance", quests: 410, basis: "quests" }, playtimeSeconds: 900000,
    createdAt: "2026-01-02T10:00:00Z", lastLogin: "2026-12-19T09:00:00Z", guild: { id: 7, name: "Made-up Guild" }, clientPatch: 151, clientPatchName: "v1.51",
    clientPatchSeenAt: "2026-12-19T09:00:00Z", deleted: false },
  account: { id: 51, username: "aldric1", createdAt: "2026-01-02T10:00:00Z", lastLogin: "2026-12-19T09:00:00Z", ageDays: 351, roles: ["ROLE_USER"],
    discord: null, patchChannel: "stable" },
  currencies: [{ key: "gcp", label: "GCP", value: 450000, cap: 9999999, flagThreshold: 200000, earnable: "about 20,000 an hour of Diva Defense" }],
  quests: { total: 1200, last7Days: 40, last30Days: 160, lastQuestAt: "2026-12-19T08:00:00Z", top: [{ name: "Made-up quest", count: 80 }] },
  flags: [{ flag: FLAGS[0], history: [] }],
  imports: [], logins: { tracking: true, recent: [{ at: "2026-12-19T09:00:00Z", world: "Hunsterverse", character: "Mira Oakheart" }], sharedIp: { available: true, accounts: 0, names: [] } },
  otherCharacters: [{ id: 1002, name: "Mira Alt", hr: 120, gr: 0, lastLogin: "2026-12-10T09:00:00Z", deleted: false }],
  adminActions: [], notes: [{ at: "2026-12-18T10:00:00Z", author: "boss", characterId: 1001, note: "Watching this one." }]
};

module.exports = [
  ["GET", "/api/admin/flags/summary", { tableReady: true, open: COUNTS.open, critical: COUNTS.critical }],
  ["GET", "/api/admin/flags/rules", { rules: RULES }],
  ["PUT", /^\/api\/admin\/flags\/rules\/[a-z0-9_-]+$/, (req, m) => Object.assign({}, RULES.filter((r) => m[0].endsWith("/" + r.key))[0] || RULES[0], req.body)],
  ["POST", "/api/admin/flags/scan", { at: "2026-12-19T12:00:00Z", kind: "manual", characters: 1845, flagged: 3, newFlags: 1 }],
  ["POST", "/api/admin/flags/bulk", (req) => ({ done: req.body.ids.length, failed: 0, results: req.body.ids.map((id) => ({ id, ok: true, message: "" })) })],
  ["POST", /^\/api\/admin\/flags\/(\d+)\/(approve|cheat)$/, (req, m) => {
    const f = FLAGS.filter((x) => String(x.id) === m[1])[0] || FLAGS[0];
    return { flag: f, action: { id: 100, action: m[2], oldValue: f.currentValue, newValue: req.body.value !== undefined ? req.body.value : f.suggestedValue } };
  }],
  ["POST", /^\/api\/admin\/flags\/actions\/\d+\/undo$/, { flag: FLAGS[4], action: { id: 101, action: "undo" } }],
  ["POST", "/api/admin/flags/notes", (req) => ({ at: "2026-12-19T12:00:00Z", author: "boss", characterId: req.body.characterId, note: req.body.note })],
  ["GET", /^\/api\/admin\/flags\/subject\/\d+$/, SUBJECT],
  ["GET", /^\/api\/admin\/flags\/(\d+)$/, (req, m) => {
    const f = FLAGS.filter((x) => String(x.id) === m[1])[0] || FLAGS[0];
    return { flag: f, history: f.status === "cheat" ? HISTORY : [HISTORY[1]], others: [] };
  }],
  ["GET", "/api/admin/flags", (req) => {
    const st = req.query.get("status") || "open", rl = req.query.get("rule");
    return { tableReady: true, canWrite: true, counts: COUNTS, flags: FLAGS.filter((f) => (st === "all" || f.status === st) && (!rl || f.rule === rl)),
      lastScan: { at: "2026-12-19T03:00:00Z", kind: "daily", characters: 1840, flagged: 5, newFlags: 2 } };
  }]
];
