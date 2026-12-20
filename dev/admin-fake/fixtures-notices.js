/* Notices tab (js/admin-notices.js): /api/admin/notices/* and the login_notices setting. Made-up texts. */
"use strict";

const NOW = "2026-12-20T11:00:00Z";
const SAMPLE = "<BODY><CENTER><SIZE_3><C_4>Welcome to the test server!<BR><BODY><LEFT><SIZE_2><C_5>Read the rules<C_7> please<BR><BODY><WAT>";

function row(id, at, text, status, extra) {
  return Object.assign({ id, sendAt: at, text, toGame: true, toDiscord: false, status, result: null, claimedAt: null,
    doneAt: null, createdBy: "boss", createdAt: NOW, cancelledBy: null, textJa: null }, extra || {});
}

module.exports = [
  ["GET", "/api/admin/settings/login_notices", { spec: { name: "login_notices", title: "Login notices", effect: "At the next login", help: "MHFML.", rules: [], fields: [] },
    stored: { value: { hide: false, notices: [SAMPLE, "<BODY>Second page"] }, version: 4, updatedBy: "boss", updatedAt: NOW, note: null },
    defaults: { hide: false, notices: [SAMPLE] }, effective: null, state: { state: "applied" } }],
  ["POST", "/api/admin/settings/login_notices/check", { problems: [], changes: [] }],
  ["PUT", "/api/admin/settings/login_notices", (req) => ({ section: { stored: { value: req.body.value, version: 5, updatedBy: "boss", updatedAt: NOW, note: req.body.note } }, changes: [] })],
  ["POST", "/api/admin/notices/check", { problems: [] }],
  ["POST", "/api/admin/notices/send", { ok: true, outcomes: [{ target: "game", ok: true, detail: "sent=12" }], summary: "game: sent=12" }],
  ["GET", "/api/admin/notices/scheduled", { now: NOW, tableReady: true,
    planned: [row(5, "2026-12-21T15:00:00Z", "Winter event starts in one hour", "planned", { textJa: "冬のイベントは1時間後に開始" }),
      row(6, "2026-12-24T18:00:00Z", "Server restart tonight", "planned", { toDiscord: true })],
    recent: [row(3, "2026-12-15T10:00:00Z", "Maintenance done", "sent", { result: "game: sent=9", doneAt: "2026-12-15T10:00:05Z" }),
      row(4, "2026-12-16T10:00:00Z", "Cancelled notice", "cancelled", { cancelledBy: "boss" })] }],
  ["POST", "/api/admin/notices/scheduled", (req) => ({ id: 7, sendAt: req.body.sendAt, text: req.body.text, toGame: req.body.game, toDiscord: req.body.discord,
    status: "planned", result: null, createdBy: "boss", createdAt: NOW, cancelledBy: null, textJa: req.body.textJa || null })],
  ["POST", /^\/api\/admin\/notices\/scheduled\/\d+\/cancel$/, { id: 5, status: "cancelled", cancelledBy: "boss" }]
];
