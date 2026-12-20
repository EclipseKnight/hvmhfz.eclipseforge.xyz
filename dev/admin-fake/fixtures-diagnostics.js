/* Diagnostics tab (js/admin-diag.js, js/admin-telemetry.js) and the Logins panel of the Users drawer. Made-up names. */
"use strict";

const ANSWER = { outcome: "The game crashed in our patch, the stage fallback (mhfo-hd.dll 0x1089f165).",
  findings: [{ kind: "crash", text: "What to do: report it to staff with this file." }, { kind: "patch-old", text: "Your patch is v1.50; the current one is v1.51." }],
  facts: [["Edition", "HD (mhfo-hd.dll)"], ["Patch", "v1.50 (150)"], ["Scene", "town"]] };
const NOTE = "The game crashed when I broke a part in the 3rd District, right after the quest timer reached ten minutes.";
const REPORTS = [
  { id: 9, userId: 3, username: "tobias", createdAt: "2026-12-18T02:00:00Z", kind: "diag", fileName: "hvdiag.txt", outcome: "No problem recorded.",
    patchName: "v1.51", problems: [], note: null, area: null },
  { id: 7, userId: 3, username: "tobias", createdAt: "2026-12-17T01:05:00Z", kind: "crash", fileName: "hvcrash-20261217-010203.txt",
    outcome: ANSWER.outcome, patchName: "v1.50", problems: ["stage-file-missing"], note: NOTE, area: "crash" },
  { id: 5, userId: 2, username: "mira", createdAt: "2026-12-15T21:00:00Z", kind: "diag", fileName: "hvdiag.txt", outcome: "One problem.",
    patchName: "v1.51", problems: ["qol-off"], note: "Quest timer hidden.", area: "other" }
];
const TELEMETRY = [
  { id: 31, receivedAt: "2026-12-18T20:00:00Z", kind: "crash", charId: 30, userId: 3, username: "tobias", edition: "HD", patch: 151, hvmods: 12,
    crashAt: "mhfo-hd.dll+0x0089f165", crashException: "c0000005", problems: [], errors: null, fps: 58.2, drawn: 310.5 },
  { id: 30, receivedAt: "2026-12-18T19:00:00Z", kind: "health", charId: 20, userId: 2, username: "mira", edition: "HD", patch: 150, hvmods: 12,
    crashAt: null, crashException: null, problems: ["low-fps"], errors: 1, fps: 24.1, drawn: 800 },
  { id: 29, receivedAt: "2026-12-17T10:00:00Z", kind: "health", charId: 10, userId: 1, username: "boss", edition: "HD", patch: 151, hvmods: 12,
    crashAt: null, crashException: null, problems: [], errors: null, fps: 60, drawn: 120 }
];
const LOGINS = { tracking: true, logins: [
  { id: 2, charId: 30, charName: "Tobias Reed", loginAt: "2026-12-18T01:50:00Z", logoutAt: null, serverId: 9, land: "Test land", clientPatch: 15200,
    clientPatchName: "v1.52-pre1", qolFlags: 0, qolNames: [], refusal: "gate: client v1.49, oldest allowed v1.50", disconnect: null },
  { id: 1, charId: 30, charName: "Tobias Reed", loginAt: "2026-12-17T00:00:00Z", logoutAt: "2026-12-17T01:00:00Z", serverId: 1, land: "Hunsterverse",
    clientPatch: 150, clientPatchName: "v1.50", qolFlags: 3, qolNames: ["True raw attack", "True element"], refusal: null, disconnect: "logout" }
] };

module.exports = [
  ["GET", "/api/admin/diagnostics", (req) => {
    const user = req.query.get("user"), area = req.query.get("area");
    return REPORTS.filter((r) => (!user || String(r.userId) === user) && (!area || r.area === area));
  }],
  ["GET", /^\/api\/admin\/diagnostics\/(\d+)$/, (req, m) => {
    const r = REPORTS.filter((x) => String(x.id) === m[1])[0] || REPORTS[0];
    return Object.assign({}, r, { answer: ANSWER, moves: [], text: "HVCRASH 1\r\ntime: 2026-12-17 01:02:03Z\r\nat: mhfo-hd.dll+0x0089f165\r\n" });
  }],
  ["GET", "/api/admin/telemetry/summary", { days: 7, healthWithErrors: 1,
    crashes: [{ crashAt: "mhfo-hd.dll+0x0089f165", count: 4, lastSeen: "2026-12-18T20:00:00Z", patches: [150, 151] }],
    perPatch: [{ patch: 151, reports: 2, sessions: 2, avgFps: 59.1, avgDrawn: 215.2 }, { patch: 150, reports: 1, sessions: 1, avgFps: 24.1, avgDrawn: 800 }] }],
  ["GET", "/api/admin/telemetry", (req) => {
    const kind = req.query.get("kind"), patch = req.query.get("patch");
    return TELEMETRY.filter((r) => (!kind || r.kind === kind) && (!patch || String(r.patch) === patch));
  }],
  ["GET", /^\/api\/admin\/telemetry\/(\d+)$/, (req, m) => {
    const r = TELEMETRY.filter((x) => String(x.id) === m[1])[0] || TELEMETRY[0];
    return Object.assign({}, r, { sessionId: "ab12cd34", seq: 2, flags: 3, answer: ANSWER, text: "HVTEL 1\nfps 58.2\n" });
  }],
  ["GET", /^\/api\/admin\/users\/\d+\/logins$/, LOGINS]
];
