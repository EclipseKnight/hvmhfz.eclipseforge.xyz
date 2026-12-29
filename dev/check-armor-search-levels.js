#!/usr/bin/env node
/* Checks the armour levels of Find sets ("At your rank" / "Fully upgraded": js/armor-search.js query levels,
   js/armor-rank.js levelBand and levelAt, data/armor/level-ranks.json from dev/make-level-ranks.py;
   docs/armor-set-builder.md "Armour levels at your rank"):
   - level-ranks.json is current, knows every piece and has one character per level-up;
   - which HR band a search has, and where a piece stops (rank, a material with no known rank, the top);
   - six Low pieces worked out by hand from the live client's mhfdat.bin (records, growth table, material lists):
     the level an HR30 hunter reaches, its defence and slots, and the materials again from that file when it is here;
   - gathering: a Low Rank quest file holds the High and G Rank lists of its map; only what a point gives counts;
   - searches at Low, High, Low + High, HR5, HR6 and an HR31-50 hunter: every piece of every result is at the level
     level-ranks.json allows, the calculator agrees, and the result says why a piece is held back;
   - "Fully upgraded", no choice sent, and every G Rank search ("rank" sent or not): result by result the engine
     before (OLD_ENGINE, read from git);
   - kept pieces, "only what I own" (the owned level), a piece made with a material of unknown rank, no data file.
     node dev/check-armor-search-levels.js        (about half a minute)
   Exit code 0 = all as expected. */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const childProcess = require("child_process");
const ROOT = path.resolve(__dirname, "..");
const Calc = require(path.join(ROOT, "js/armor-calc.js"));
const Rank = require(path.join(ROOT, "js/armor-rank.js"));
const Search = require(path.join(ROOT, "js/armor-search.js"));
const OLD_ENGINE = "4b4012e093";   // the commit before the choice
const RE = process.env.HVMHFZ_RE || "/root/mhfz/hvmhfz_re";
const DAT = process.env.MHFDAT || "/var/lib/sources-auto/work/client/mhfdat.bin";
let failed = 0;
function check(ok, msg) { if (!ok) { failed++; console.log("FAIL " + msg); } }
function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); }
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

const SLOTS = Calc.SLOTS;
const ranks = readJson("data/armor/level-ranks.json");
const src = { rules: readJson("data/armor/rules.json"), index: readJson("data/armor/index.json"), pieces: {}, weaponTypes: readJson("data/weapons/index.json"),
              decoSources: readJson("data/armor/deco-sources.json"), levelRanks: ranks };
SLOTS.forEach(function (s) { src.pieces[s] = readJson("data/armor/" + s + ".json"); });
Search.setData(src);
let D = Search.data();
const R = D.R;
function patternOf(slot, id) { return ranks.patterns[ranks.pieces[slot][id]]; }
function skill(name) { return { skill: Number(Object.keys(R.raw.skills).find(function (k) { return R.raw.skills[k].name === name; })) }; }
/** The level a hunter of a band reaches, read here again on purpose (not armor-rank.js levelAt). */
function reach(slot, id, band) {
  const p = patternOf(slot, id);
  let lv = 1;
  while (lv <= p.length && "12345678".slice(0, band).indexOf(p[lv - 1]) !== -1) lv++;
  return lv;
}

// ---- the data file ----
const cur = childProcess.spawnSync("python3", [path.join(ROOT, "dev/make-level-ranks.py"), "--check"], { encoding: "utf8" });
check(cur.status === 0, "make-level-ranks.py --check: " + (cur.stdout + cur.stderr).trim());
SLOTS.forEach(function (s) {
  const bad = D.pieces[s].filter(function (p) { return !/^[1-8a-h]*$/.test(patternOf(s, p.id)) || patternOf(s, p.id).length !== p.maxLevel - 1; });
  check(!bad.length, s + ": " + bad.length + " pieces without a character per level-up, e.g. " + (bad[0] || {}).name);
});

// ---- the rule ----
[[null, null, 0], [["low"], null, 2], [["high"], null, 4], [["low", "high"], null, 4], [["hr5"], null, 5], [["hr6"], null, 7], [["low", "gx"], null, 0],
 [null, { band: 3, gr: 0, gsr: null }, 3], [["low"], { band: 5, gr: 0, gsr: null }, 2], [["hr5"], { band: 3, gr: 0, gsr: null }, 3],
 [null, { band: 7, gr: 0, gsr: null }, 7], [null, { band: 7, gr: 200, gsr: null }, 0], [["low"], { band: 7, gr: 200, gsr: null }, 2], [["gx"], { band: 7, gr: 1, gsr: null }, 0]
].forEach(function (c) { check(Rank.levelBand(c[0], c[1]) === c[2], "band of " + JSON.stringify(c)+ ": " + Rank.levelBand(c[0], c[1])); });
[["", 2, 1, "", 0], ["111111", 2, 7, "", 0], ["111155", 2, 5, "rank", 5], ["155111", 4, 2, "rank", 5], ["888888", 7, 1, "rank", 8], ["11b111", 2, 3, "unknown", 2],
 ["11e111", 2, 3, "rank", 5]].forEach(function (c) {
  const got = Rank.levelAt(c[0], c[1]);
  check(got.level === c[2] && got.why === c[3] && got.band === c[4], "levelAt " + JSON.stringify(c) + ": " + JSON.stringify(got));
});

// ---- six Low pieces by hand: [id, name, level at HR30, defence and slots there, defence and slots at Lv 7, sphere of each level-up] ----
const AS = 13057, ASP = 13058, ADV = 13059, HARD = 13060, HEAVEN = 13061, TRUE = 13062;
const HAND = [
  [1, "Leather Helm", 7, 10, 1, 10, 1, [0, AS, AS, ASP, ASP, ASP]],
  [29, "Rathalos Helm", 7, 68, 2, 68, 2, [AS, AS, ASP, ASP, ADV, ADV]],
  [1018, "Buran Piercing", 6, 62, 1, 75, 1, [ADV, ADV, HARD, HARD, HARD, HEAVEN]],
  [426, "Espinas U Brain", 5, 35, 2, 74, 2, [HARD, HARD, HARD, HARD, HEAVEN, HEAVEN]],
  [502, "Hypnoc S Helm", 2, 28, 1, 95, 2, [HARD, HEAVEN, HEAVEN, TRUE, TRUE, TRUE]],
  [373, "Espinas F Brain", 1, 78, 1, 101, 1, [HEAVEN, HEAVEN, HEAVEN, HEAVEN, HEAVEN, HEAVEN]]
];
HAND.forEach(function (h) {
  const p = D.byId.head[h[0]], at = Rank.levelAt(p.steps, 2);
  check(p.name === h[1] && p.tier === "low", h[1] + ": a Low piece " + p.name + " " + p.tier);
  check(at.level === h[2] && at.why === (h[2] < 7 ? "rank" : "") && (h[2] === 7 || at.band === 5), h[1] + ": " + JSON.stringify(at) + ", by hand Lv " + h[2]);
  check(R.defenceAt(p.row, h[2]) === h[3] && R.slotsAt(p.row, h[2]) === h[4] && R.defenceAt(p.row, 7) === h[5] && R.slotsAt(p.row, 7) === h[6], h[1] + ": defence and slots");
});
if (fs.existsSync(DAT) && fs.existsSync(path.join(RE, "tools/translate/dat_materials.py"))) {
  const py = "import sys,json; sys.path.insert(0, sys.argv[1]); import dat_materials as dm\n" +
    "b = open(sys.argv[2], 'rb').read(); L = dm.lists(b); P = {(k, r): li for k, r, n, li, ml in dm.pieces(b)}\n" +
    "print(json.dumps([[[it, q[c]] for it, q, f in L[P[('head', int(i))]] if q[c]] for i in sys.argv[3:] for c in range(1, 7)]))";
  const res = childProcess.spawnSync("python3", ["-I", "-c", py, path.join(RE, "tools/translate"), DAT].concat(HAND.map(function (h) { return String(h[0]); })), { encoding: "utf8" });
  const want = [].concat.apply([], HAND.map(function (h) { return h[7].map(function (i) { return i ? [[i, 1]] : []; }); }));
  check(res.status === 0 && same(JSON.parse(res.stdout), want), "the six pieces' materials in the live mhfdat.bin: " + (res.stderr || res.stdout));
} else console.log("note: " + DAT + " not here; the six pieces' materials not compared with the live file");

// ---- gathering: what a point gives, not what the file holds ----
const gives = {};
fs.readFileSync(path.join(ROOT, "dev/quest-gathering.tsv"), "utf8").split("\n").forEach(function (l) {
  if (/^\d/.test(l)) l.split("\t")[0].split(",").forEach(function (q) { gives[q] = l.split("\t")[1].split(",").map(Number); });
});
check(gives[1].indexOf(AS) !== -1 && gives[1].indexOf(ADV) === -1 && gives[1].indexOf(TRUE) === -1,
      "quest 1 (HR1): its points give plain Armor Spheres, no Advanced or True ones (its file holds lists with them that no point uses)");
/* The item pages' "Gathering in quests" comes from hvmhfz_re's own reader (tools/items/quest_snapshot.py, part 559): both
   read the same points, so no page may name a quest whose points do not give the item. */
const levelItems = Object.keys(readJson("data/levels/armour-lists.json").items).map(Number), wrong = [];
let pairs = 0;
levelItems.forEach(function (item) {
  const file = path.join(ROOT, "data/items/" + item + ".json");
  if (!fs.existsSync(file)) return;
  (JSON.parse(fs.readFileSync(file, "utf8")).gather || []).forEach(function (q) {
    if (!gives[q]) return;
    pairs++;
    if (gives[q].indexOf(item) === -1) wrong.push(item + " in quest " + q);
  });
});
check(pairs > 1000 && !wrong.length, "item pages name only quests whose points give the item (" + pairs + " looked at): " + wrong.length + " wrong, " + wrong.slice(0, 5).join("; "));
check(gives[22008].indexOf(ADV) !== -1 && gives[22008].indexOf(HEAVEN) === -1, "quest 22008 (HR1, Volcano): its points give Advanced Armor Spheres, no Heaven ones");

// ---- searches ----
const LS = { weaponClass: 7, weaponSlots: 3 };
const TWO = [skill("Attack Up Large"), skill("Evasion+2")];
function find(more, engine) { return (engine || Search).search(Object.assign({ wanted: TWO }, LS, more)); }
let held = 0;
[["Low", { tiers: ["low"], wanted: [skill("Attack Up Large"), skill("Evasion+1")] }, 2], ["High", { tiers: ["high"] }, 4], ["Low + High", { tiers: ["low", "high"] }, 4],
 ["HR5", { tiers: ["hr5"] }, 5], ["HR6", { tiers: ["hr6"] }, 7], ["an HR31-50 hunter", { rankMax: { band: 3, gr: 0 } }, 3]].forEach(function (c) {
  const res = find(Object.assign({ levels: "rank" }, c[1]));
  check(res.results.length > 0 && res.stats.complete && res.stats.levelBand === c[2], c[0] + ": " + res.results.length + " sets, band " + res.stats.levelBand);
  res.results.forEach(function (r, i) {
    const what = c[0] + " #" + (i + 1);
    const calc = Calc.compute(r.set, { rules: R, gender: "", anyWeaponSlots: 3, piece: function (s, id) { return D.byId[s][id] || null; },
                                       weapon: function () { return null; }, item: function (id) { return D.items[id] || null; } });
    check(!calc.problems.length && calc.defence.total === r.defence && r.met, what + ": the calculator " + calc.problems.join("; "));
    r.set.armour.forEach(function (a) {
      if (!a[1]) return;
      const p = D.byId[a[0]][a[1]], lv = reach(a[0], a[1], c[2]), note = r.levels[a[0]];
      check(a[2] === lv, what + ": " + p.name + " at Lv " + a[2] + ", reachable Lv " + lv);
      if (lv < p.maxLevel) { held++; check(note && note.max === p.maxLevel && note.why && note.band > 0, what + ": no reason for " + p.name + " Lv " + lv); }
      else check(!note || (!note.why && note.make.length), what + ": a reason for a fully upgraded " + p.name);
    });
  });
});
check(held > 0, "some results hold a piece below its top level (" + held + ")");

// ---- the engine before, result by result ----
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "armor-search-old-"));
["armor-rules.js", "armor-calc.js", "armor-owned.js", "armor-rank.js", "armor-search.js"].forEach(function (f) {
  fs.writeFileSync(path.join(dir, f), childProcess.execFileSync("git", ["show", OLD_ENGINE + ":js/" + f], { cwd: ROOT }));
});
const Old = require(path.join(dir, "armor-search.js"));
fs.rmSync(dir, { recursive: true });
Old.setData(src);
const list = function (res) { return JSON.stringify(res.results); };
const G = [["GX", { tiers: ["gx"] }], ["G to GP", { tiers: ["g", "gf", "gx", "gp"] }], ["GX + ZX", { tiers: ["gx", "zx"] }], ["HR6 + G", { tiers: ["hr6", "g"] }],
           ["Sky Corridor", { tiers: ["sky"] }], ["no filter", {}], ["GR 1", { rankMax: { band: 7, gr: 1 } }], ["GR 500", { rankMax: { band: 7, gr: 500 } }]];
G.forEach(function (c) {
  const old = find(c[1], Old), now = find(Object.assign({ levels: "rank" }, c[1]));
  check(list(old) === list(now) && now.stats.levelBand === 0, "G Rank search " + c[0] + ": the same " + old.results.length + " sets as before");
});
[["Low", { tiers: ["low"] }], ["High", { tiers: ["high"] }], ["HR5", { tiers: ["hr5"] }], ["HR6", { tiers: ["hr6"] }], ["HR31-50", { rankMax: { band: 3, gr: 0 } }]].forEach(function (c) {
  const old = list(find(c[1], Old));
  check(old === list(find(Object.assign({ levels: "full" }, c[1]))), c[0] + " fully upgraded: the same sets as before");
  check(old === list(find(c[1])), c[0] + " with no choice sent: the same sets as before");
});

// ---- kept, owned, unknown, no file ----
const one = [skill("Health+10")];
let res = find({ wanted: one, tiers: ["low"], levels: "rank", fixed: { head: 502 } });
check(res.results.length > 0 && res.results.every(function (r) { return r.set.armour[0][1] === 502 && r.set.armour[0][2] === 2 && r.levels.head.why === "rank"; }), "a kept Hypnoc S Helm at Low is Lv 2");
const owned = SLOTS.map(function (s, i) { return [s, D.pieces[s].find(function (p) { return p.tier === "low" && p.maxLevel === 7 && /5$/.test(p.steps) && p.skills.length; }).id, i + 3, [], i]; });
const imp = { hunting: [], town: [], mySets: [], owned: owned, items: { 5100: 9 }, inEquipment: {}, zenny: 0, online: false, hasSave: true };
const deco = src.index.decorations.find(function (d) { return d[5] && d[2] === "d" && d[3] === 1 && d[4].length && D.items[d[0]].hrBand === 1; });
imp.items = {}; imp.items[deco[0]] = 99;
const tree = R.tree(deco[4][0][0]).levels.find(function (l, k) { return k > 2 && l[1] && l[0] > 0; });
const oq = { wanted: [{ skill: tree[1] }], ownedOnly: true, owned: imp, tiers: ["low"] };
res = find(Object.assign({ levels: "rank" }, oq));
check(list(res) !== "[]" && res.results.every(function (r) { return !Object.keys(r.levels).length && r.set.armour.every(function (a, i) { return !a[1] || a[2] === owned[i][2]; }); }),
      "only what I own: the owned levels, no reasons " + JSON.stringify(res.results[0]));
const ryu = D.pieces.head.find(function (p) { return p.name === "Ryu HS Head・Red"; });
res = find({ wanted: one, tiers: ["low"], levels: "rank", fixed: { head: ryu.id } });
check(res.results.length > 0 && same(res.results[0].levels.head.make, ["BOF Tkt"]), "Ryu HS Head・Red says BOF Tkt has no known rank " + JSON.stringify((res.results[0] || {}).levels));
const saved = D.byId.head[29].steps;
D.byId.head[29].steps = "11b111";   // no obtainable HR piece needs one today: a stand-in for a level-up with an unknown material
res = find({ wanted: one, tiers: ["low"], levels: "rank", fixed: { head: 29 } });
check(res.results.length > 0 && res.results[0].set.armour[0][2] === 3 && res.results[0].levels.head.why === "unknown", "an unknown material: the level before it, and it says so");
D.byId.head[29].steps = saved;
Search.setData(Object.assign({}, src, { levelRanks: null }));
D = Search.data();
res = find({ tiers: ["high"], levels: "rank" });
check(list(res) === list(find({ tiers: ["high"] }, Old)) && res.stats.notes.some(function (n) { return /did not load/.test(n); }), "without the data file: fully upgraded, and a note says so");

console.log(failed ? "FAILED " + failed : "armour levels at a rank OK (" + held + " pieces held below their top level in the results)");
process.exit(failed ? 1 : 0);
