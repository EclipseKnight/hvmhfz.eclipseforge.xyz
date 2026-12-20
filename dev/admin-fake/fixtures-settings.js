/* Settings tab (js/admin-settings.js): /api/admin/settings/*. Made-up values. */
"use strict";

const NOW = "2026-12-20T11:00:00Z";
const f = (key, label, type, extra) => Object.assign({ key, label, type, min: null, max: null, enumValues: [], maxLength: 0,
  minItems: 0, maxItems: 0, pair: [], config: "GameplayOptions." + key, help: "Help for " + label + "." }, extra || {});

const SPEC = {
  mezfes: { name: "mezfes", title: "MezFes", effect: "At the next login", help: "The hub minigames.", rules: [], fields: [
    f("solo_tickets", "Solo tickets per week", "int", { min: 0, max: 100 }),
    f("group_tickets", "Group tickets per week", "int", { min: 0, max: 100 }),
    f("switch_minigame", "Tokotoko Partnya instead of Volpakkun Together", "bool")] },
  sky_corridor: { name: "sky_corridor", title: "Sky Corridor", effect: "At once", help: "The tower.", rules: [], fields: [
    f("floor_rotation", "Floor rotation", "string", { enumValues: ["off", "weekly", "daily"] }),
    f("floor_record_multiplier", "Floor record multiplier", "int", { min: 0, max: 100 })] },
  guild: { name: "guild", title: "Guild", effect: "At once", help: "Guilds.", rules: [], fields: [
    f("member_limits", "Members per guild rank", "int_pairs", { minItems: 1, maxItems: 20,
      pair: [{ label: "From guild rank", min: 0, max: 255 }, { label: "Members", min: 1, max: 100 }] })] },
  login_notices: { name: "login_notices", title: "Login notices", effect: "At the next login", help: "MHFML.", rules: [], fields: [
    f("hide", "Hide the notices", "bool"),
    f("notices", "Notices", "strings", { maxItems: 8, maxLength: 4000 })] },
  patch_gate: { name: "patch_gate", title: "Patch gate", effect: "At each login", help: "Which client patches may play.",
    rules: [{ id: "patch_gate_versions", text: "Versions are MAJOR.MINOR." }], fields: [
    f("mode", "Mode", "string", { enumValues: ["off", "latest", "latest_n", "minimum"] }),
    f("current", "Latest version", "string", { maxLength: 6 }),
    f("allow_unknown", "Allow unknown versions", "bool"),
    f("exempt_accounts", "Exempt accounts (ids)", "strings", { maxItems: 50, maxLength: 10 })] }
};

const STORED = {
  mezfes: { value: { solo_tickets: 5 }, version: 7, updatedBy: "boss", updatedAt: NOW, note: "weekend boost" },
  patch_gate: { value: { mode: "latest", current: "1.50", allow_unknown: true }, version: 4, updatedBy: "boss", updatedAt: NOW, note: null }
};
const DEFAULTS = {
  mezfes: { solo_tickets: 3, group_tickets: 1, switch_minigame: false },
  sky_corridor: { floor_rotation: "weekly", floor_record_multiplier: 3 },
  guild: { member_limits: [[0, 30], [3, 40]] },
  login_notices: { hide: false, notices: ["Welcome to the test server"] },
  patch_gate: { mode: "off", current: "1.50", allow_unknown: true, exempt_accounts: null }
};
const IDLE = { state: "default", refusal: null, appliedAt: null, process: null, stale: false };

const HISTORY = [
  { id: 12, section: "mezfes", before: null, after: { solo_tickets: 5 }, version: 7, updatedBy: "boss", updatedAt: "2026-12-19T09:00:00Z", note: "weekend boost" },
  { id: 9, section: "mezfes", before: { solo_tickets: 5 }, after: { solo_tickets: 5, group_tickets: 2 }, version: 6, updatedBy: "mod_anna", updatedAt: "2026-12-12T09:00:00Z", note: null }
];

function impact() {
  const count = (n, refused) => ({ characters: n, refused, exempt: 0, noVersion: 1, notRecorded: 1 });
  return { tracking: true, mode: "latest", oldestAllowed: 150, allowUnknown: true, describe: "v1.50 and newer play.", problems: [], recentDays: 7,
    online: count(4, 1), recent: count(9, 3),
    versions: [{ clientPatch: 150, name: "v1.50", online: 3, recent: 6, refused: false }, { clientPatch: 149, name: "v1.49", online: 1, recent: 3, refused: true }] };
}

module.exports = [
  ["GET", "/api/admin/settings", () => ({ now: NOW, tableReady: true,
    sections: Object.keys(SPEC).map((name) => ({ spec: SPEC[name], stored: STORED[name] || null, defaults: DEFAULTS[name], effective: null, state: IDLE })),
    processes: [{ process: "hunsterverse", version: 7, appliedAt: "2026-12-20T10:58:00Z", readAt: "2026-12-20T10:59:30Z", stale: false, errors: {} }],
    restartOnly: { "EventCalendar.Enabled": true, "LiveSettings.Enabled": true } })],
  ["GET", "/api/admin/settings/patch_gate/auto", { tableReady: true, enabled: true, latest: "1.51", current: "1.50", inSync: false, updatedBy: "schema", updatedAt: NOW }],
  ["PUT", "/api/admin/settings/patch_gate/auto", (req) => ({ auto: { tableReady: true, enabled: !!req.body.enabled, latest: "1.51", current: "1.51", inSync: true },
    section: { stored: STORED.patch_gate }, changes: req.body.enabled ? [{ key: "current", label: "Latest version", before: "1.50", after: "1.51", beforeDefault: false, afterDefault: false }] : [] })],
  ["GET", "/api/admin/settings/patch_gate/impact", () => impact()],
  ["POST", "/api/admin/settings/patch_gate/impact", () => impact()],
  ["GET", /^\/api\/admin\/settings\/[a-z_]+\/history$/, (req) => (/\/mezfes\//.test(req.pathname) ? HISTORY : [])],
  ["POST", /^\/api\/admin\/settings\/[a-z_]+\/check$/, (req) => ({ problems: [], changes: Object.keys(req.body.value || {}).map((k) => ({ key: k, label: k, before: 1, after: req.body.value[k], beforeDefault: true, afterDefault: false })) })],
  ["POST", /^\/api\/admin\/settings\/[a-z_]+\/revert\/\d+$/, { section: { stored: Object.assign({}, STORED.mezfes, { version: 8 }) }, changes: [] }],
  ["PUT", /^\/api\/admin\/settings\/[a-z_]+$/, (req) => ({ section: { stored: { value: req.body.value, version: 8, updatedBy: "boss", updatedAt: NOW, note: req.body.note } }, changes: [] })]
];
