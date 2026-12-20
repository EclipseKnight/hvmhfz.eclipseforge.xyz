/* Events tab (js/admin-events.js): /api/admin/events/*. Made-up notes; time in the checks is fixed at 2026-12-20T12:00Z. */
"use strict";

const NOW = "2026-12-20T12:00:00Z";
const LANE_OF = { festa: "featured", diva: "featured", speedrun_cup: "side", vs_bracket: "side" };
const LANE_NAMES = { featured: "Main event", side: "Side event", background: "Transition" };
const CUP_PHASES = [{ name: "cycle", starts_at: "2026-12-17T15:00:00Z", ends_at: "2026-12-24T15:00:00Z", cycle: 0,
  open_ends_at: "2026-12-23T15:00:00Z", tally_ends_at: "2026-12-23T16:00:00Z" }];

function run(id, event, name, lane, status, s, c, e, settings, extra) {
  return Object.assign({ id, event, name, lane, laneName: LANE_NAMES[lane], eventLane: LANE_OF[event], status,
    startsAt: s, coreEndsAt: c, endsAt: e, settings, phases: null, note: null, createdBy: "seed", createdAt: NOW,
    updatedBy: null, updatedAt: NOW, started: Date.parse(s) <= Date.parse(NOW),
    editable: status === "planned" && Date.parse(s) > Date.parse(NOW) }, extra || {});
}

const RUNS = [
  run(2, "diva", "Diva Defense", "featured", "running", "2026-12-14T03:00:00Z", "2026-12-28T03:00:00Z", "2027-01-04T03:00:00Z", {},
    { phases: [{ name: "personal", starts_at: "2026-12-14T03:00:00Z", ends_at: "2026-12-21T02:00:00Z" }], note: "Diva week 2" }),
  run(3, "speedrun_cup", "Speedrun Cup", "side", "running", "2026-12-17T15:00:00Z", "2026-12-31T15:00:00Z", "2026-12-31T15:00:00Z",
    { first_cycle: 0, cycles: 2, cycle_days: 7, open_days: 6, tally_hours: 1 }, { phases: CUP_PHASES }),
  run(5, "festa", "Hunter Festival", "featured", "planned", "2027-01-11T15:00:00Z", "2027-02-08T03:00:00Z", "2027-03-02T17:30:00Z",
    { entry_hours: 336, souls_hours: 504, judging_hours: 2.5, rewards_hours: 504 }, { note: "new year festival" }),
  run(6, "vs_bracket", "VS Bracket", "side", "planned", "2027-01-14T15:00:00Z", "2027-01-28T15:00:00Z", "2027-01-28T15:00:00Z",
    { first_cycle: 1, cycles: 1, cycle_days: 14, registration_days: 3, round_days: 2, max_rounds: 5 })
];

const RULES = { events: [
  { event: "festa", name: "Hunter Festival", lane: "featured", loopSettings: { entry_hours: 168, souls_hours: 168, judging_hours: 2.5, rewards_hours: 333.5 } },
  { event: "vs_bracket", name: "VS Bracket", lane: "side", loopSettings: { cycles: 1, cycle_days: 14, registration_days: 3, round_days: 2, max_rounds: 5 } },
  { event: "diva", name: "Diva Defense", lane: "featured", loopSettings: {} },
  { event: "speedrun_cup", name: "Speedrun Cup", lane: "side", loopSettings: { cycles: 1, cycle_days: 7, open_days: 6, tally_hours: 1 } }],
  lanes: ["featured", "side", "background"], laneNames: LANE_NAMES,
  boundary: "Monday 03:00 UTC", boundaries: { featured: "Monday 03:00 UTC", side: "Thursday 15:00 UTC" }, loops: { featured: 28, side: 21 }, loopDays: 28 };

const GENERATED = {
  main: ["festa", "diva", "festa"].map((e, i) => ({ event: e, name: e, startsAt: "2027-0" + (4 + i) + "-05T03:00:00Z",
    coreEndsAt: "2027-0" + (4 + i) + "-19T03:00:00Z", endsAt: "2027-0" + (4 + i) + "-26T03:00:00Z", settings: {}, exists: i === 0, problems: [] })),
  side: ["speedrun_cup", "vs_bracket"].map((e, i) => ({ event: e, name: e, startsAt: "2027-04-" + (15 + 7 * i) + "T15:00:00Z",
    coreEndsAt: "2027-04-" + (22 + 7 * i) + "T15:00:00Z", endsAt: "2027-04-" + (22 + 7 * i) + "T15:00:00Z", settings: { first_cycle: 2 + i }, exists: i === 0, problems: [] }))
};

module.exports = [
  ["GET", "/api/admin/events/rules", RULES],
  ["GET", "/api/admin/events/calendar", () => ({ now: NOW, tableReady: true, runs: RUNS,
    warnings: ["No side event from Thu 31 Dec 2026 15:00 UTC to Thu 14 Jan 2027 15:00 UTC."],
    loopNext: { lane: "main", from: "2027-04-05", first: "festa" }, sideLoopNext: { lane: "side", from: "2027-04-15", first: "speedrun_cup" },
    alwaysOn: ["MezFes (every day)", "Raviente"] })],
  ["POST", "/api/admin/events/calendar/check", (req) => ({ event: req.body.event, startsAt: req.body.startsAt, coreEndsAt: "2027-03-29T03:00:00Z",
    endsAt: "2027-04-05T03:00:00Z", settings: req.body.settings || {}, problems: [], warnings: [] })],
  ["POST", "/api/admin/events/calendar/generate", (req) => ({ message: null, runs: GENERATED[req.body.lane] || [], problems: [], warnings: [],
    saved: req.body.dryRun ? 0 : 2, ids: req.body.dryRun ? [] : [21, 22] })],
  ["POST", "/api/admin/events/calendar", (req) => ({ id: 20, event: req.body.event, name: "Diva Defense", lane: "featured", laneName: "Main event",
    eventLane: "featured", status: "planned", startsAt: req.body.startsAt, coreEndsAt: "2027-03-29T03:00:00Z", endsAt: "2027-04-05T03:00:00Z",
    settings: req.body.settings || {}, phases: null, note: req.body.note || null, editable: true })],
  ["PUT", /^\/api\/admin\/events\/calendar\/\d+$/, (req, m) => Object.assign({}, RUNS.find((r) => "/api/admin/events/calendar/" + r.id === m[0]) || RUNS[0], req.body)],
  ["POST", /^\/api\/admin\/events\/calendar\/\d+\/(cancel|stop-after-current)$/, {}]
];
