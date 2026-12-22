#!/usr/bin/env node
/* Times the Set builder's skill search (js/armor-search.js) on the player-reported skill lists (Discord #bug-reports,
   18 Dec 2026) and the common cases of dev/check-armor-search.js: time to finish and number of results.

     node dev/bench-armor-search.js [case name ...]     (TIME_LIMIT_MS=<ms> to pass a time limit, for the old engine)

   Not a check (no pass / fail); docs/armor-set-builder.md "Skill search" lists the numbers. */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const Calc = require(path.join(ROOT, "js/armor-calc.js"));
const Search = require(path.join(ROOT, "js/armor-search.js"));
function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); }
const index = readJson("data/armor/index.json");
const weaponTypes = readJson("data/weapons/index.json");
const pieces = {};
Calc.SLOTS.forEach(function (s) { pieces[s] = readJson("data/armor/" + s + ".json"); });
const weapons = {};
[3, 7, 10, 11].forEach(function (cls) {
  weapons[cls] = readJson("data/weapons/" + weaponTypes.types.find(function (t) { return t["class"] === cls; }).slug + ".json");
});
Search.setData({ rules: readJson("data/armor/rules.json"), index: index, pieces: pieces, weaponTypes: weaponTypes, weapons: weapons });
const R = Search.data().R;
function skill(name) {
  const k = Object.keys(R.raw.skills).find(function (id) { return R.raw.skills[id].name === name; });
  if (!k) throw new Error("no skill " + name);
  return Number(k);
}
function zenith(name) {
  const k = Object.keys(R.raw.zenith.skills).find(function (id) { return R.raw.zenith.skills[id].name === name; });
  if (!k) throw new Error("no Zenith skill " + name);
  return { zenith: Number(k), level: R.raw.zenith.skills[k].points };
}
function names(list) { return list.map(function (n) { return { skill: skill(n) }; }); }
function w(name, pts) { return { skill: skill(name), level: pts }; }

// IMG_9072 / 9073 / 9074 / 9075: Any weapon, Any gender
const BASE11 = [zenith("Skill Slots Up+3"), zenith("Earplugs Up+1"), zenith("Quake Res Up+1"), w("Abnormality", 15),
  w("Crit Conversion", 10), w("Drawing Arts+2", 15), w("Sword God+2", 20), w("Rush", 10), w("Issen+1", 10),
  w("Strong Attack+4", 30), w("Unaffected+3", 20), w("Ceaseless", 10), w("Furious", 10)];
const CASES = {
  "9072 (13 skills)": { wanted: BASE11 },
  "9073 +Vampirism (14)": { wanted: BASE11.concat([w("Vampirism+1", 10)]) },
  "9075 +Thunder Clad (14)": { wanted: BASE11.concat([w("Thunder Clad", 10)]) },
  "9074 +both (15)": { wanted: BASE11.concat([w("Vampirism+1", 10), w("Thunder Clad", 10)]) },
  // the common searches of dev/check-armor-search.js
  "3 skills (LS)": { wanted: names(["Attack Up Large", "Sharpness+1", "Evasion+2"]), weaponClass: 7, gender: "male", hunterType: "blade" },
  "4 skills (LS)": { wanted: names(["Health+50", "Attack Up Very Large", "Razor Sharp +1", "Evasion+1"]), weaponClass: 7, gender: "male", hunterType: "blade" },
  "5 skills (LS)": { wanted: names(["Health+50", "Attack Up Very Large", "Razor Sharp +1", "Evasion+1", "Guard+2"]), weaponClass: 7, gender: "male", hunterType: "blade" },
  "HR band 5": { wanted: names(["Attack Up Large", "Critical Eye +3", "Evasion+2"]), weaponClass: 7, hunterType: "blade", rankMax: { band: 5, gr: 0 } },
  "Bow, gunner, Tech": { wanted: names(["Attack Up Large", "Evasion+2", "Bow Tech (Expert)"]), weaponClass: 10, gender: "male", hunterType: "gunner" },
  "page: LS AuL+Razor+Evasion": { wanted: names(["Attack Up Large", "Razor Sharp +1", "Evasion+2"]), weaponClass: 7 },
  "page: Bow AuL": { wanted: names(["Attack Up Large"]), weaponClass: 10 }
};
// the reporter's (IMG_0586): five kept Zenith pieces (Skill Slots Up from head, arms, legs; Earplugs Up from the chest;
// Quake Res Up from the waist): the strongest such pieces in the data stand in for theirs
function keptZenith() {
  const D = Search.data(), Z = R.raw.zenith.skills, want = { head: 1, chest: 17, arms: 1, waist: 24, legs: 1 };
  const fixed = {};
  Object.keys(want).forEach(function (slot) {
    const best = D.pieces[slot].filter(function (p) { return p.obtainable && p.zenith === want[slot]; })
      .sort(function (a, b) { return R.defenceAt(b.row, b.maxLevel) - R.defenceAt(a.row, a.maxLevel) || a.id - b.id; })[0];
    fixed[slot] = best.id;
  });
  return fixed;
}
CASES["0586 kept five (14)"] = { wanted: BASE11.concat([w("Vampirism+1", 10)]), fixed: keptZenith() };
// Fred's 18 skills (feature thread, IMG_0594, 20 Dec 2026): Any weapon, 3 weapon slots (the page's default)
CASES["0594 Fred 18 (3 slots)"] = { wanted: names(["Abnormality", "Ceaseless", "Crit Conversion", "Drawing Arts+2", "Furious", "Rush",
  "Stylish Assault", "Skilled", "Sword God+2", "Strong Attack+4", "Point Breakthrough", "Vampirism+1", "Unaffected+3", "Issen+1"])
  .concat([zenith("Skill Slots Up+2"), zenith("Wind Res Up+1"), zenith("Quake Res Up+1"), zenith("Earplugs Up+1")]), weaponSlots: 3 };
// the Lance list of docs/set-builder-open-items-2026-12-22.md A1 (3 weapon slots)
CASES["Lance 4 skills (3 slots)"] = { wanted: names(["Guard+2", "Health+50", "Attack Up Large", "Razor Sharp +1"]), weaponClass: 3, weaponSlots: 3 };
// community set 1 "Road Comfort" (dev/check-armor-search-proof.js "known-good sets"): its own 21 skills, its weapon kept
CASES["community 1 (21, kept weapon)"] = function () { return communityQuery(); };
function communityQuery() {
  const set = Calc.normalize({ v: 1, data: "v1.29", cuffs: [16252, 15639], weapon: [11, 17147, [], []],
    armour: [["head", 13513, 1, [13676, 13676, 13676]], ["chest", 13179, 7, [15074, 15074, 15074]], ["arms", 12096, 7, [15074, 15074, 15832]],
             ["waist", 13425, 7, [15832, 15857, 15857]], ["legs", 11534, 7, [15864, 15864, 15864]]] });
  const D = Search.data();
  const ctx = { rules: R, gender: "", piece: function (s, id) { return D.byId[s][id] || null; },
                weapon: function (c, id) { return (D.weapons[c] || {})[id] || null; }, item: function (id) { return D.items[id] || null; } };
  const c = Calc.compute(set, ctx), wanted = [];
  c.active.forEach(function (s) {
    if (s.dropped || !s.works || s.negative || s.from !== "points") return;
    const l = s.total >= 10 && R.tree(s.tree).levels.filter(function (x) { return x[1] === s.skill && x[0] > 0; })[0];
    wanted.push({ skill: s.skill, level: l ? l[0] : 0 });
  });
  c.zenith.forEach(function (z) { if (z.lit) wanted.push({ zenith: z.id }); });
  return { wanted: wanted, weaponClass: 11, weaponId: 17147, maxResults: 10 };
}

const pick = process.argv.slice(2);
Object.keys(CASES).filter(function (n) { return !pick.length || pick.some(function (x) { return n.indexOf(x) === 0; }); }).forEach(function (n) {
  const q = Object.assign({ gender: "", hunterType: "any", maxResults: 50 }, typeof CASES[n] === "function" ? CASES[n]() : CASES[n]);
  if (process.env.TIME_LIMIT_MS) q.timeLimitMs = Number(process.env.TIME_LIMIT_MS);
  if (process.env.WEAPON_SLOTS) q.weaponSlots = Number(process.env.WEAPON_SLOTS);
  const t0 = Date.now();
  const res = Search.search(q);
  const ms = Date.now() - t0;
  const met = res.results.filter(function (r) { return r.met; }).length;
  console.log(n.padEnd(26) + " " + String(ms).padStart(7) + " ms  results " + String(res.results.length).padStart(3) +
    " (all met " + met + ")" + (res.truncated ? " TRUNCATED" : "") + (res.stats.relaxed ? " relaxed" : "") +
    (res.stats.impossible.length ? " impossible " + JSON.stringify(res.stats.impossible) : "") +
    (res.results[0] ? "  best def " + res.results[0].defence + " free " + res.results[0].freeSlots : "") +
    (res.stats.complete !== undefined ? "  complete " + res.stats.complete : "") + (res.stats.unsettled ? "  unsettled " + res.stats.unsettled : ""));
  if (process.env.STATS) console.log(JSON.stringify(res.stats.passes));
});
