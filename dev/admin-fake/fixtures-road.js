/* Hunting Road tab (js/admin.js, roadAlert..startRoad): /api/admin/road/* and /api/road/cycle. Made-up names. */
"use strict";

const entry = (id, name, status, extra) => Object.assign({ id, name, description: "A test road", reason: null, characterName: "Hunter " + id, status, votes: 10 + id }, extra || {});

const CYCLES = [
  { id: 3, number: 3, state: "voting", submitOpens: "2026-12-14T00:00:00Z", submitCloses: "2026-12-18T00:00:00Z", voteCloses: "2026-12-23T00:00:00Z",
    liveFrom: "2026-12-23T00:00:00Z", deployedAt: null, winnerId: null, entries: [
      entry(31, "Frost Tower Run", "visible"),
      entry(32, "Ember Gauntlet", "hidden", { reason: "duplicate of 31" }),
      entry(33, "Broken Road", "disqualified", { reason: "cheating" })] },
  { id: 2, number: 2, state: "closed", submitOpens: "2026-12-07T00:00:00Z", submitCloses: "2026-12-11T00:00:00Z", voteCloses: "2026-12-16T00:00:00Z",
    liveFrom: "2026-12-16T00:00:00Z", deployedAt: null, winnerId: 21, entries: [
      entry(21, "Swamp Marathon", "visible", { votes: 40 }),
      entry(22, "Cave Dash", "visible", { votes: 31 })] },
  { id: 1, number: 1, state: "live", submitOpens: "2026-11-30T00:00:00Z", submitCloses: "2026-12-04T00:00:00Z", voteCloses: "2026-12-09T00:00:00Z",
    liveFrom: "2026-12-09T00:00:00Z", deployedAt: "2026-12-09T01:00:00Z", winnerId: 11, entries: [entry(11, "Old Keep Rush", "visible", { votes: 52 })] }
];

module.exports = [
  ["GET", "/api/admin/road/cycles", CYCLES],
  ["GET", "/api/road/cycle", { paused: false }],
  ["POST", "/api/admin/road/cycles", { id: 4, number: 4, state: "submitting" }],
  ["PUT", /^\/api\/admin\/road\/cycles\/\d+$/, {}],
  ["POST", "/api/admin/road/pause", (req) => ({ paused: !!req.body.paused })],
  ["POST", /^\/api\/admin\/road\/cycles\/\d+\/(close|approve|winner)$/, {}],
  ["POST", /^\/api\/admin\/road\/entries\/\d+\/(hide|unhide|disqualify)$/, {}]
];
