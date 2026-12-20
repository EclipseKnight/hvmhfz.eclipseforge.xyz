/* Custom quests tab (js/admin-quests.js): /api/admin/quest-submissions. Made-up quests and accounts. */
"use strict";

const sub = (id, title, status, extra) => Object.assign({ id, title, account: "tester_" + id, size: 48000 + id * 100, submittedAt: "2026-12-15T10:00:00Z",
  status, note: null, questType: 28, mark: 0, version: 1, expiresAt: null, finishedTesting: [], reviewedAt: null }, extra || {});

const ALL = [
  sub(101, "Test Hunt: Rathalos Rematch", "testing", { expiresAt: "2026-12-29T10:00:00Z" }),
  sub(102, "Test Hunt: Frozen Peaks", "ready", { questType: 18, mark: 1, version: 2,
    finishedTesting: [{ account: "friend_1", version: 2, verdict: "works", finishedAt: "2026-12-18T09:00:00Z", note: "fun" }] }),
  sub(103, "Test Hunt: Old Favourite", "approved", { reviewedAt: "2026-12-10T10:00:00Z", mark: 2 }),
  sub(104, "Test Hunt: Too Hard", "rejected", { reviewedAt: "2026-12-11T10:00:00Z", note: "Unbeatable" }),
  sub(105, "Test Hunt: Gone", "retired", { retiredAt: "2026-12-12T10:00:00Z" })
];

module.exports = [
  ["GET", "/api/admin/quest-submissions/event-slots", { used: 120, cap: 509 }],
  ["GET", "/api/admin/quest-submissions", (req) => {
    const s = req.query.get("status") || "testing";
    return s === "all" ? ALL : ALL.filter((x) => x.status === s);
  }],
  ["POST", /^\/api\/admin\/quest-submissions\/\d+\/(decide|retire)$/, {}]
];
