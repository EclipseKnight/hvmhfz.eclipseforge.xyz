#!/usr/bin/env node
/* Checks the policy rules of js/road-rules.js that the Go golden outputs do not cover (they run with no
   policy): the cap on the points multipliers (policy maxPoints, default 4) and editing the solo Road
   (mode 1), Duremudira (refused: it works in its own arena only), weight 0 on a base entry, the entry level
   (allowed by default; a level that is not one of the monster's is a warning, never a refusal; copied-fields
   refuses one past the game's stat table), the forms ("form", "form2": allowed by default), the levels the
   builder offers (levelChoices, from data/road-monster-levels.json) and the Road points a kill gives
   (pointsFor). Uses a small made-up Road (the monster data is the site's copy of hvmhfz_re's), so it needs
   no game data:

     node dev/check-road-policy.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const rules = require("../js/road-rules.js");

function entry(monster, level, unk04) {
  return { monster: monster, unk04: unk04 || 10, monster2: 0, unk0c: 0, level: level || 1, unk14: -1, weight: 10, flags: 0 };
}

function mode() {
  return {
    floors: [
      { floor: 1, table: 0, bonus: 0, points: 1, points2: 1, loop: 0 },
      { floor: 2, table: 0, bonus: 0, points: 2, points2: 2, loop: 1 },
      { floor: 3, table: 0, bonus: 0, points: 4, points2: 4, loop: 0 }
    ],
    // table 1: level 2 for monsters 1, 4 and 5, and a Zenith Rathalos (+0x04 16) at level 64
    tables: [[entry(1), entry(2), entry(3)], [entry(1, 2), entry(4, 2), entry(5), entry(11, 64, 16)]]
  };
}

const base = { modes: [mode(), mode()] };
const pointsAllowed = { floorFields: ["table", "points", "points2"] };

function floorEdit(m, fields) {
  return { modes: [{ mode: m, floors: [Object.assign({ floor: 2 }, fields)] }] };
}

const CASES = [
  {
    name: "the base passes",
    policy: {},
    edits: {},
    expected: []
  },
  {
    name: "points at the cap of 4 pass",
    policy: pointsAllowed,
    edits: floorEdit(0, { points: 4, points2: 0.5 }),
    expected: []
  },
  {
    name: "points over 4 are refused",
    policy: pointsAllowed,
    edits: floorEdit(0, { points: 4.5 }),
    expected: ["not-allowed 0/2 Changing the points multiplier to more than 4x is not allowed in this rotation."]
  },
  {
    name: "second points over 4 are refused",
    policy: pointsAllowed,
    edits: floorEdit(0, { points2: 5 }),
    expected: ["not-allowed 0/2 Changing the second points multiplier to more than 4x is not allowed in this rotation."]
  },
  {
    name: "points over 100 break the crash rule and the cap",
    policy: pointsAllowed,
    edits: floorEdit(0, { points: 150 }),
    expected: [
      "bad-edit -1/-1 Mode 0 floor 2: points multipliers must be above 0 and at most 100.",
      "not-allowed 0/2 Changing the points multiplier to more than 4x is not allowed in this rotation."
    ]
  },
  {
    name: "the pool's maxPoints replaces the default",
    policy: Object.assign({ maxPoints: 2 }, pointsAllowed),
    edits: floorEdit(0, { points: 3 }),
    expected: ["not-allowed 0/2 Changing the points multiplier to more than 2x is not allowed in this rotation."]
  },
  {
    name: "points are refused when the policy leaves them out",
    policy: {},
    edits: floorEdit(0, { points: 2 }),
    expected: ["not-allowed 0/2 Changing the points of a floor is not allowed in this rotation."]
  },
  {
    name: "the solo Road is refused by default",
    policy: {},
    edits: floorEdit(1, { table: 0 }),
    expected: ["not-allowed 1/-1 Changing mode 1 is not allowed in this rotation."]
  },
  {
    name: "the solo Road passes when the policy allows mode 1",
    policy: Object.assign({ modes: [0, 1] }, pointsAllowed),
    edits: floorEdit(1, { points: 3 }),
    expected: []
  },
  {
    name: "the cap applies to the solo Road too",
    policy: Object.assign({ modes: [0, 1] }, pointsAllowed),
    edits: floorEdit(1, { points: 4.25 }),
    expected: ["not-allowed 1/2 Changing the points multiplier to more than 4x is not allowed in this rotation."]
  },
  {
    name: "a level the base uses with the same fields passes, with the default policy",
    policy: {},
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 1, level: 2 }] }] },
    expected: []
  },
  {
    name: "any level 0 to 83 passes, even one that is not the monster's (a warning only)",
    policy: {},
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 0, level: 0 }, { table: 0, entry: 1, level: 3 },
      { table: 0, entry: 2, level: 83 }] }] },
    expected: []
  },
  {
    name: "a level past the stat table is refused by copied-fields",
    policy: {},
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 1, level: 84 }] }] },
    expected: ["copied-fields 0/-1 Mode 0 table 0 entry 1: level 84 is past the game's stat table (levels 0 to 83)."]
  },
  {
    name: "other fields the base never uses are still refused by copied-fields",
    policy: { entryFields: ["unk14"] },
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 1, unk14: 99 }] }] },
    expected: ["copied-fields 0/-1 Mode 0 table 0 entry 1: +0x14 99 and flags 0 " +
      "are not used by any entry of the live Road; copy them from an existing entry."]
  },
  {
    name: "a variant the monster may not have is refused by form",
    policy: { entryFields: ["unk04"] },
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 1, unk04: 99 }] }] },
    expected: ["form 0/-1 Mode 0 table 0 entry 1: monster 2 cannot have variant 99 (+0x04); it may have 10 (normal)."]
  },
  {
    name: "the default policy allows the forms: Zenith Rathalos at 65 passes",
    policy: {},
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 1, monster: 11, form: "zenith", level: 65 }] }] },
    expected: []
  },
  {
    name: "Zenith Yian Kut-Ku is refused by form",
    policy: {},
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 1, monster: 6, form: "zenith", level: 65 }] }] },
    expected: ["form 0/-1 Mode 0 table 0 entry 1: monster 6 cannot have variant 16 (+0x04); it may have 10 (normal)."]
  },
  {
    name: "a form is refused when the policy leaves it out",
    policy: { entryFields: ["monster", "level"] },
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 1, monster: 146, form: "musou", level: 55 }] }] },
    expected: ["not-allowed 0/-1 Changing the form of an entry is not allowed in this rotation."]
  },
  {
    name: "a level is refused when the policy leaves it out",
    policy: { entryFields: ["monster", "monster2", "weight", "forced"] },
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 1, level: 2 }] }] },
    expected: ["not-allowed 0/-1 Changing the level of an entry is not allowed in this rotation."]
  },
  {
    name: "Duremudira is refused whatever the policy allows (it works in its own arena only)",
    policy: {},
    edits: { modes: [{ mode: 0, entries: [{ table: 1, entry: 2, monster: 167 }, { table: 1, entry: 1, monster: 145 }] }] },
    expected: ["not-allowed 0/-1 Putting Duremudira (monster 167) on the Road is not allowed: it only works in its own arena.",
      "not-allowed 0/-1 Putting Duremudira (monster 145) on the Road is not allowed: it only works in its own arena."]
  },
  {
    name: "a base entry switched off with weight 0 passes while its table keeps 3 monsters",
    policy: {},
    edits: { modes: [{ mode: 0, entries: [{ table: 1, entry: 0, weight: 0 }] }] },
    expected: []
  },
  {
    name: "weight 0 that leaves a table 2 monsters is refused by few-monsters",
    policy: {},
    edits: { modes: [{ mode: 0, entries: [{ table: 0, entry: 0, weight: 0 }] }] },
    expected: ["few-monsters 0/-1 Mode 0 table 0 offers 2 different monsters with weight above 0 (not locked); it needs at least 3."]
  }
];

let failed = 0;
CASES.forEach((c) => {
  const got = rules.checkEdits({ base: base, policy: c.policy }, c.edits).problems
    .map((p) => p.rule + " " + p.mode + "/" + p.floor + " " + p.message);
  if (JSON.stringify(got) === JSON.stringify(c.expected)) {
    console.log("ok   " + c.name);
    return;
  }
  failed++;
  console.log("FAIL " + c.name);
  console.log("  expected:" + (c.expected.length ? "" : " none"));
  c.expected.forEach((l) => console.log("    " + l));
  console.log("  got:" + (got.length ? "" : " none"));
  got.forEach((l) => console.log("    " + l));
});
// The levels the builder offers for an entry (js/road-rules.js levelChoices): the monster's filled levels
// in its form (data/road-monster-levels.json), without 64-67 and 79-82 but for the Zenith form (64-67 only);
// for a pair, the levels both monsters have.
const data = require("../data/road-monster-levels.json");
const filled = (id) => data.levels[String(id)].filter((l) => !(l >= 64 && l <= 67) && !(l >= 79 && l <= 82));
const LEVELS = [
  { name: "normal Rathian: its filled levels", entry: entry(1), expected: filled(1) },
  { name: "normal Rathalos: no Zenith level", entry: entry(11), expected: filled(11) },
  { name: "Zenith Rathalos: 64 to 67", entry: entry(11, 64, 16), expected: [64, 65, 66, 67] },
  { name: "Musou Zinogre: Zinogre's levels", entry: entry(146, 55, 11),
    expected: [31, 45, 46, 53, 54, 55, 71, 72, 73, 77, 78] },
  { name: "Rathalos + Zinogre: the levels both have", entry: Object.assign(entry(11, 53), { monster2: 146, unk0c: 10 }),
    expected: filled(11).filter((l) => filled(146).indexOf(l) >= 0) }
];
LEVELS.forEach((c) => {
  const got = rules.levelChoices(c.entry);
  const ok = JSON.stringify(got) === JSON.stringify(c.expected) && got.length > 0;
  if (!ok) failed++;
  console.log((ok ? "ok   " : "FAIL ") + c.name + (ok ? "" : ": expected " + JSON.stringify(c.expected) + ", got " + JSON.stringify(got)));
});
// A level that is not the monster's is a warning: the Road still passes.
const warned = rules.checkEdits({ base: base, policy: {} },
  { modes: [{ mode: 0, entries: [{ table: 0, entry: 0, level: 83 }] }] });
const warnOk = warned.problems.length === 0 && warned.warnings.length === 1 && warned.warnings[0].rule === "level" &&
  warned.warnings[0].message === "Mode 0 table 0 entry 0: level 83 is not one of the levels of monster 1 in the normal form (" +
  rules.levelRanges(filled(1)) + ").";
if (!warnOk) failed++;
console.log((warnOk ? "ok   " : "FAIL ") + "level 83 for Rathian is a warning, not a problem" +
  (warnOk ? "" : ": " + JSON.stringify(warned.problems.concat(warned.warnings))));
// The Road points a kill gives (pointsFor): Zinogre 730, Elzelion 1000, Zenith Rathalos at 65 its tier-1
// column, Mi Ru none (1 a kill).
const POINTS = [[146, 55, 730, true], [166, 55, 1000, true], [11, 65, data.points["11"].points[2], true], [113, 55, 0, false]];
POINTS.forEach((c) => {
  const got = rules.pointsFor(c[0], c[1]);
  const ok = got.base === c[2] && got.row === c[3];
  if (!ok) failed++;
  console.log((ok ? "ok   " : "FAIL ") + "points of monster " + c[0] + " at " + c[1] + ": " + JSON.stringify(got));
});
const levelDefault = ["level", "form", "form2"].every((f) => rules.DEFAULT_POLICY.entryFields.indexOf(f) >= 0);
if (!levelDefault) failed++;
console.log((levelDefault ? "ok   " : "FAIL ") + "the default policy allows the level and the forms");
const total = CASES.length + LEVELS.length + 1 + POINTS.length + 1;
console.log(failed ? failed + " of " + total + " cases differ" : "all " + total + " cases match");
process.exit(failed ? 1 : 0);
