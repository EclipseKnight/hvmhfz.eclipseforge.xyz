#!/usr/bin/env node
/* Checks the Set builder's skill search (js/armor-search.js, js/armor-search-worker.js; docs/armor-set-builder.md
   "Skill search").

   Node:
   - wanted skills: a skill id alone, a skill level (1-7) and a points total (10 or more) give the right need;
     unknown, negative and other-weapon Tech skills are reported as impossible, not searched;
   - known sets: sets made from the data with a fixed seed (random obtainable pieces and decorations); the search
     for their skills finds a set at least as strong (defence), and "only what I own" with a fake character import
     that holds the known set's pieces and decorations plus decoys finds a set made only of what it owns (counts
     and levels respected);
   - the rank rule (js/armor-rank.js, hvmhfz_re part 200 "Site filter"): HR bands from an HR, the band / GR / GSR
     tests (a GSR needs G Rank), the list texts; G-rank and Zenith upgrades of HR pieces need GR 1 / GR 200, also
     when their upgrade materials put them lower (none fits an HR300-998 hunter, no Zenith piece a GR 199 one); an HR hunter gets no G-rank or Zenith decoration or G cuff
     (G cuffs from GR 50) and every result's cuffs keep to 2 cuff points and one Hiden cuff (hvmhfz_re part 360);
   - HR band 5 searches: no G-rank, Zenith or rarity 8+ piece and no G-rank decoration in any result;
   - Zenith skills: alone, with a skill, with a weapon that guards, by points; each result lit in the calculator
     with the points counted here; impossible ones (no guard weapon, gunner, below GR 200, Zenith pieces off,
     unknown) reported; a Zenith skill no set reaches is named "z" + id in missing; the results' Zenith points
     count the first Zenith cuff (SZ / PZ), and below GR 200 Skill Slots Up+1 comes from one;
   - the skill limit (hvmhfz_re part 361): 13 skills need Skill Slots Up+1, 15 with a Hiden cuff's Tech skill +2,
     and every result meets them all with that limit; 20 normal skills are refused (19 at most); Zenith levels:
     8 refused (7 sources, with a Skill Slots Up weapon), the player's reported list (10 Zenith skills, 23 levels)
     refused with its reason, Skill Slots Up+7 without a weapon refused (the 7th source is the weapon's); a mix of
     12 skills and 2 Zenith skills: the sets found meet all 14; the players' 13-skill list (IMG_9072) finishes with
     its best defence (2214);
   - kept cuffs (fixedCuffs; the player's Tonfa set): a kept Zenith cuff is in every result first and counts as the
     cuff Zenith source (Skill Slots Up+5 refused: the kept sources give 4), a kept size-1 cuff leaves no room for a
     Zenith cuff, a kept Hiden cuff gives its Tech skill a slot and a Zenith cuff is added beside it, both kept come
     back as they are, cuffs that cannot be kept together are left out with a note, none kept searches as before;
   - common searches (3 to 5 skills, with gender, blademaster / gunner, HR999 without G Rank, HR band 3, GR 50,
     GSR 1, no Zenith, a Tower weapon, a weapon with slots, fixed and excluded pieces): every result is checked on its own with ArmorCalc.compute (no
     problem, every wanted skill active and working with the weapon, defence and free slots as reported), every
     constraint holds, results are ranked, and each search finishes inside the time budget (BUDGET_MS, default
     5000 ms on node) without being truncated;
   - nothing meets every skill: results without one wanted skill, marked as such; a tiny time limit says
     truncated; progress is reported;
   - SP decorations (hvmhfz_re part 404; read here from index.json spDecorations and the pieces' sp column): no
     result of any search here puts one in a non-SP piece or on a weapon; five kept SP pieces reach Health+50 with
     an SP decoration, five kept non-SP pieces reach nothing (and the search says it tried every set), a mix uses
     them only in its SP pieces. The 13 and 15 skill and the 12 + 2 Zenith searches used to answer with sets that
     each put SP decorations in non-SP pieces; this engine finds no valid one in time, so an empty answer there
     must say truncated.
   - gear tiers before G Rank (player request 26 Dec 2026): Low, High, HR5 and HR6 searches gave GX decorations with the
     engine before (OLD_ENGINE, read from git) and use only what deco-sources.json "hr" lists for the tier now; with G
     Rank or Zenith among the tiers, no tier filter, or an older saved source list, the same sets as before; what is
     kept by hand stays; the White Fatalis list on and off.
   Browser (headless Chromium): the Web Worker loads the data, sends progress and a result that passes the same
   checks inside the browser budget (BROWSER_BUDGET_MS, default 8000 ms, data loading included); "cancel" stops a
   search with no answer for it, and the next search still answers.

     NODE_PATH=/root/work/pw-tools/node_modules [BUDGET_MS=5000] node dev/check-armor-search.js

   Exit code 0 = all as expected. */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
const Calc = require(path.join(ROOT, "js/armor-calc.js"));
const Search = require(path.join(ROOT, "js/armor-search.js"));
const Rank = require(path.join(ROOT, "js/armor-rank.js"));
// 5000 ms (was 3000): since 18 Dec 2026 the search is exhaustive (it proves no better set exists, owner's request);
// "5 skills" took about 2-2.5 s on the idle dev VM (up to 4.5 s when other tasks load its 4 CPUs), about 1 s since
// 20 Dec
const BUDGET_MS = Number(process.env.BUDGET_MS) || 5000;
const BROWSER_BUDGET_MS = Number(process.env.BROWSER_BUDGET_MS) || 8000;
let failed = 0;
function check(ok, msg) { if (!ok) { failed++; console.log("FAIL " + msg); } }
function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); }

const SLOTS = Calc.SLOTS;
const index = readJson("data/armor/index.json");
const weaponTypes = readJson("data/weapons/index.json");
const pieceFiles = {};
SLOTS.forEach(function (s) { pieceFiles[s] = readJson("data/armor/" + s + ".json"); });
const WEAPON_CLASSES = [7, 10, 9, 11];   // Long Sword, Bow, Gunlance, Tonfa (the kept cuffs case)
const weaponFiles = {};
WEAPON_CLASSES.forEach(function (cls) {
  weaponFiles[cls] = readJson("data/weapons/" + weaponTypes.types.find(function (t) { return t["class"] === cls; }).slug + ".json");
});
Search.setData({ rules: readJson("data/armor/rules.json"), index: index, pieces: pieceFiles, weaponTypes: weaponTypes,
                 weapons: weaponFiles, decoSources: readJson("data/armor/deco-sources.json") });
const HR_LISTS = readJson("data/armor/deco-sources.json").hr;   // {HR band: [decorations and cuffs first had in it]}
const D = Search.data();
const R = D.R;

function skill(name) {
  const k = Object.keys(R.raw.skills).find(function (id) { return R.raw.skills[id].name === name; });
  if (!k) throw new Error("no skill " + name);
  return Number(k);
}
function ctxWith(gender) {
  return { rules: R, gender: gender || "",
           piece: function (slot, id) { return D.byId[slot][id] || null; },
           weapon: function (cls, id) { return (D.weapons[cls] || {})[id] || null; },
           item: function (id) { return D.items[id] || null; } };
}
function wanted(names) { return names.map(function (n) { return { skill: skill(n) }; }); }

// SP decorations and SP pieces from the files (not the engine's reading): an SP decoration fits only an SP piece
const SP_DECO = new Set(index.spDecorations || []);
const SP_PIECE = new Set();
SLOTS.forEach(function (s) {
  const f = pieceFiles[s].fields.indexOf("sp");
  pieceFiles[s].pieces.forEach(function (r) { if (f >= 0 && r[f]) SP_PIECE.add(s + ":" + r[0]); });
});
/** The SP decorations a set puts in a non-SP piece or on the weapon: ["waist 123: item 6222", ...]. */
function spMisplaced(set) {
  const out = [];
  set.armour.forEach(function (a) {
    if (!SP_PIECE.has(a[0] + ":" + a[1])) a[3].forEach(function (d) { if (SP_DECO.has(d)) out.push(a[0] + " " + a[1] + ": item " + d); });
  });
  (set.weapon[3] || []).forEach(function (d) { if (SP_DECO.has(d)) out.push("weapon: item " + d); });
  return out;
}
let spChecked = 0;

/* ---- an independent check of one result ---- */

/** Problems of a result against its query (empty = fine). need: [{skill, tree, need}] from stats.wanted. */
function problemsOf(res, q, need) {
  const out = [];
  const ctx = ctxWith(q.gender);
  ctx.anyWeaponSlots = q.weaponId ? 0 : q.weaponSlots || 0;   // (query weaponSlots: "any weapon" with that many slots)
  const r = Calc.compute(res.set, ctx);
  r.problems.forEach(function (p) { out.push("calculator: " + p); });
  spChecked++;
  spMisplaced(res.set).forEach(function (p) { out.push("SP decoration outside an SP piece: " + p); });
  const cls = q.weaponClass === undefined ? -1 : q.weaponClass;
  const active = r.active.filter(function (s) { return !s.dropped && s.works; });
  const missing = [];
  need.forEach(function (w) {
    if (w.zenith) {
      // a Zenith skill: lit in the calculator, at least the wanted one of its group, and the group's points from
      // the pieces (and a kept weapon) counted here on their own
      const Z = R.raw.zenith, row = Z.groups[w.group], at = row.indexOf(row[w.need - 1]);
      const lit = r.zenith.some(function (z) { return z.lit && Z.skills[z.id].group === w.group && row.indexOf(z.id) >= at; });
      let pts = 0;
      const add = function (zid) { if (zid && Z.skills[zid].group === w.group) pts += Z.skills[zid].points; };
      if (r.weapon) add(r.weapon.zenith);
      r.pieces.forEach(function (p) { if (p.piece) add(p.piece.zenith); });
      const zcuff = res.set.cuffs.map(function (id) { return D.items[id]; }).filter(function (it) { return it && it.zenith; })[0];
      if (zcuff) add(zcuff.zenith);   // the first cuff with a Zenith skill (SZ / PZ)
      if (lit && pts < w.need) out.push("Zenith skill " + w.zenith + " lit with " + pts + " of " + w.need + " points");
      if (!lit) missing.push("z" + w.zenith);
      return;
    }
    const ok = active.some(function (s) {
      if (s.tree !== w.tree) return false;
      if (s.from === "points") return s.total >= w.need && !s.negative;
      const lv = R.tree(w.tree).levels.find(function (l) { return l[1] === s.skill; });
      return lv && lv[0] >= w.need;
    });
    if (w.implicit) { if (!ok && res.met) out.push("met, but tree " + w.tree + " a Zenith skill needs is not active"); return; }
    if (!ok) missing.push(w.skill);
  });
  if (res.met !== (missing.length === 0)) out.push("met says " + res.met + ", missing " + missing.join(","));
  if (JSON.stringify(res.missing) !== JSON.stringify(missing)) out.push("missing " + res.missing + " should be " + missing);
  if (res.defence !== r.defence.total) out.push("defence " + res.defence + " should be " + r.defence.total);
  let free = 0;
  r.pieces.forEach(function (p) { if (p.piece) free += p.slots.value - p.decos.used; });
  if (r.weaponSlots && !r.weaponSlots.tower) free += r.weaponSlots.capacity - r.weaponSlots.used;
  if (res.freeSlots !== free) out.push("free slots " + res.freeSlots + " should be " + free);
  if (res.set.weapon[0] !== cls) out.push("weapon class " + res.set.weapon[0]);
  if ((q.weaponId || 0) !== res.set.weapon[1]) out.push("weapon " + res.set.weapon[1]);
  const kind = q.hunterType === "blade" ? "blademaster" : q.hunterType === "gunner" ? "gunner" : null;
  const exclude = q.exclude || [];
  const hunter = Rank.hunter(q.rankMax, index.rank.bands);
  res.set.armour.forEach(function (a) {
    const fixed = q.fixed && q.fixed[a[0]] !== undefined ? q.fixed[a[0]] : null;
    if (fixed !== null) { if (a[1] !== fixed) out.push(a[0] + " is not the fixed piece"); return; }
    if (!a[1]) return;
    const p = D.byId[a[0]][a[1]];
    if (!q.ownedOnly && !p.obtainable) out.push(p.name + " is not obtainable");
    if (!R.canWear(p.flags, q.gender || "")) out.push(p.name + " not for " + q.gender);
    if (kind && !R.kindFits(p.flags, kind)) out.push(p.name + " not a " + kind + " piece");
    if (q.allowZenith === false && ((p.limitKind & 2) || p.zenith)) out.push(p.name + " is a Zenith piece");
    if (!q.ownedOnly && !Rank.fits(p.craft, hunter)) out.push(p.name + " needs " + (Rank.text(p.craft) || "a smithy that never offers it"));
    if (exclude.indexOf(a[1]) !== -1 || exclude.indexOf(a[0] + ":" + a[1]) !== -1) out.push(p.name + " was excluded");
    a[3].forEach(function (d) {
      const it = D.items[d];
      if (it.kind !== "d") out.push(it.name + " on " + p.name);
      if (!q.ownedOnly && !it.obtainable) out.push(it.name + " is not obtainable");
      if (exclude.indexOf("item:" + d) !== -1) out.push(it.name + " was excluded");
    });
  });
  // cuffs (hvmhfz_re part 360): G cuffs need GR 50 (an HR hunter gets only the others); 2 cuff points, one Hiden
  if (hunter && hunter.band && (!hunter.gr || hunter.gr < Rank.G_CUFF_GR) && !q.ownedOnly &&
      res.set.cuffs.some(function (c) { return D.items[c].gCuff; })) out.push("G cuffs below GR " + Rank.G_CUFF_GR);
  let cuffPts = 0, hiden = 0;
  res.set.cuffs.forEach(function (c) {
    const it = D.items[c];
    if (it.kind !== "c") out.push(it.name + " in a cuff place");
    cuffPts += it.slots;
    if (!it.slots) hiden++;
  });
  if (cuffPts > R.cuffPoints) out.push("cuffs over " + R.cuffPoints + " cuff points");
  if (hiden > R.maxHidenCuffs) out.push("two Hiden cuffs");
  if (hunter && hunter.band && !hunter.gr && !q.ownedOnly) {
    res.set.armour.forEach(function (a) {
      const p = a[1] ? D.byId[a[0]][a[1]] : null;
      if (p && ((p.limitKind & 3) || p.rarity >= 8)) out.push(p.name + " (G-rank or Zenith) for an HR hunter");
      a[3].forEach(function (d) {
        const it = D.items[d];
        const band = Number(Object.keys(HR_LISTS).find(function (b) { return HR_LISTS[b].indexOf(d) !== -1; }) || 99);
        if (it.zenith || band > hunter.band) out.push(it.name + " (not to be had at that rank) for an HR hunter");
      });
    });
  }
  if (hunter && hunter.gr && hunter.gr < Rank.ZENITH_GR && !q.ownedOnly) {
    res.set.armour.forEach(function (a) {
      const p = a[1] ? D.byId[a[0]][a[1]] : null;
      // ZP lines (armour spheres, no Zenith monster material) keep the data's rank (player report 20 Dec 2026)
      if (p && (p.limitKind & 2) && p.tier !== "zp") out.push(p.name + " (Zenith) below GR " + Rank.ZENITH_GR);
    });
  }
  // kept cuffs: in every result, first, in their order (the search adds cuffs after them)
  (q.fixedCuffs || []).forEach(function (id, i) { if (res.set.cuffs[i] !== id) out.push("cuff " + (i + 1) + " is not the kept cuff " + id); });
  if (res.set.cuffs.length > 2) out.push("more than 2 cuffs");
  if (new Set(res.set.cuffs).size !== res.set.cuffs.length) out.push("the same cuff twice");
  res.set.weapon[3].forEach(function (d) {
    const it = D.items[d];
    if (it.kind === "g" && q.allowTowerDecos === false) out.push("Road gem though Sky Corridor decorations are off");
  });
  return out;
}

/** Ranked: met first, then defence, then free slots. */
function ranked(results) {
  for (let i = 1; i < results.length; i++) {
    const a = results[i - 1], b = results[i];
    const ka = [a.met ? 1 : 0, a.defence, a.freeSlots], kb = [b.met ? 1 : 0, b.defence, b.freeSlots];
    for (let k = 0; k < 3; k++) { if (ka[k] > kb[k]) break; if (ka[k] < kb[k]) return false; }
  }
  return true;
}

const cuffUse = { sets: 0, size: [0, 0, 0] };   // the cuffs results use (hvmhfz_re part 360: sizes 0-2, 2 points)
function run(label, q, opts) {
  opts = opts || {};
  const t0 = Date.now();
  let progress = 0;
  const out = Search.search(q, function (p) { progress++; if (!(p.done <= p.total)) check(false, label + ": progress " + p.done + "/" + p.total); });
  const ms = Date.now() - t0;
  out.ms = ms;
  out.progressCalls = progress;
  check(!out.stats.error, label + ": error " + out.stats.error);
  check(out.stats.invalid === 0, label + ": " + out.stats.invalid + " set(s) the calculator found a problem in");
  if (!opts.slow) {
    const budget = opts.budget || BUDGET_MS;
    check(ms <= budget, label + ": took " + ms + " ms (budget " + budget + ")");
    check(!out.truncated, label + ": truncated");
  }
  if (!opts.empty) check(out.results.length > 0, label + ": no result");
  check(out.results.length <= (q.maxResults || 50), label + ": more results than asked");
  check(ranked(out.results), label + ": results are not ranked");
  const keys = new Set(out.results.map(function (r) { return Calc.encode(r.set); }));
  check(keys.size === out.results.length, label + ": the same set twice");
  out.results.forEach(function (res, i) {
    const p = problemsOf(res, q, out.stats.wanted);
    if (res.set.cuffs.length) cuffUse.sets++;
    res.set.cuffs.forEach(function (c) { cuffUse.size[D.items[c].slots]++; });
    if (p.length) check(false, label + ": result " + i + ": " + p.slice(0, 3).join("; "));
    if (!opts.partial) check(res.met, label + ": result " + i + " does not meet every wanted skill");
    check(Array.isArray(res.skills) && Array.isArray(res.extraSkills) && typeof res.score === "number" && res.res &&
          typeof res.res.fire === "number", label + ": result " + i + " shape");
  });
  console.log("  " + label + ": " + out.results.length + " results, " + ms + " ms" + (out.truncated ? " (truncated)" : ""));
  return out;
}

/* ---- wanted skills ---- */
const ls = 7;
(function () {
  const health = R.tree(R.treeOf(skill("Health+20")));
  check(health.name === "Health", "Health+20 is in the Health tree");
  const need = function (w, cls) { return Search.resolveWanted(w, cls === undefined ? ls : cls); };
  check(need({ skill: skill("Health+20") }).need === 15, "Health+20 alone needs 15 points");
  check(need({ skill: skill("Health+10"), level: 3 }).need === 20, "Health level 3 = Health+30 = 20 points");
  check(need({ skill: skill("Health+10"), level: 25 }).need === 25, "level 25 = 25 points");
  check(need({ skill: skill("Health+30"), level: 1 }).need === 20, "a lower level never lowers the skill's own need");
  check(!!need({ skill: skill("Health-10") }).problem, "a negative skill is not searched");
  check(!!need({ skill: 999999 }).problem, "an unknown skill is not searched");
  check(!!need({ skill: skill("Bow Tech (Expert)") }, 7).problem, "a Bow Tech skill with a Long Sword is impossible");
  check(!need({ skill: skill("Bow Tech (Expert)") }, 10).problem, "a Bow Tech skill with a Bow is fine");
})();

/* ---- the rank rule ---- */
console.log("rank rule");
(function () {
  const bands = index.rank.bands;
  check(bands.length === 7 && bands[0][0] === 1 && bands[6][0] === 999, "index.json rank.bands are the 7 HR bands");
  check(index.rank.classes[7] === "Long Sword", "index.json rank.classes in the set format's class order");
  const band = function (hr) { return Rank.bandOfHr(hr, bands); };
  check(band(0) === 0 && band(1) === 1 && band(2) === 2 && band(30) === 2 && band(31) === 3 && band(99) === 4 &&
        band(100) === 5 && band(299) === 5 && band(300) === 6 && band(998) === 6 && band(999) === 7, "HR bands from an HR");
  check(Rank.hunter(null, bands) === null && Rank.hunter({ band: 0, gr: "", gsr: "" }, bands) === null, "no rank: no filter");
  check(JSON.stringify(Rank.hunter({ hr: 120, gr: 0 }, bands)) === '{"band":5,"gr":0,"gsr":null}', "the older {hr} query");
  check(JSON.stringify(Rank.hunter({ band: 2, gr: "40", gsr: "" }, bands)) === '{"band":7,"gr":40,"gsr":null}', "a GR means G Rank (band 7)");
  check(JSON.stringify(Rank.hunter({ gsr: "300" }, bands)) === '{"band":0,"gr":0,"gsr":300}', "a GSR alone filters only GSR gates");
  const h = function (b, gr, gsr) { return Rank.hunter({ band: b, gr: gr, gsr: gsr }, bands); };
  check(Rank.fits(["hr", 31, 3, "r"], h(3, 0)) && !Rank.fits(["hr", 31, 3, "r"], h(2, 0)), "an HR row needs its band");
  check(Rank.fits(["hr", 500, 6, "r"], h(7, 0)) && !Rank.fits(["gr", 1, 7, "r"], h(7, 0)) && Rank.fits(["gr", 1, 7, "r"], h(7, 1)),
        "HR999 without G Rank: no GR rows");
  check(!Rank.fits(["gr", 200, 7, "m"], h(7, 199)) && Rank.fits(["gr", 200, 7, "m"], h(7, 200)), "a GR row needs its GR");
  check(!Rank.fits(0, h(7, 999)) && Rank.fits(0, null) && Rank.fits(0, h(0, 0, 5)), "never offered: out with a band, in without one");
  const gsr = ["hr", 1, 1, "g", 7, 300];
  check(Rank.fits(gsr, h(7, 1)) && !Rank.fits(gsr, h(7, 1, 299)) && Rank.fits(gsr, h(7, 1, 300)) && Rank.fits(gsr, h(0, 0, 300)),
        "a GSR gate needs the GSR when one is given");
  check(!Rank.fits(gsr, h(5, 0)) && !Rank.fits(gsr, h(7, 0)) && !Rank.fits(gsr, h(7, 0, 300)), "a GSR gate needs G Rank (an HR hunter has no GSR)");
  // G-rank and Zenith upgrades of HR pieces (hvmhfz_re part 200: upgrades read no rank, so they carry their line's
  // HR band) need G Rank: GR 1, Zenith GR 200; a GSR gate stays
  check(JSON.stringify(Rank.pieceCraft(["hr", 100, 5, "u"], 11, 1)) === '["gr",1,7,"G"]', "a G-rank piece (flag) at HR band 5 needs GR 1");
  check(JSON.stringify(Rank.pieceCraft(["hr", 100, 5, "u"], 10, 0)) === '["gr",1,7,"G"]', "a rarity 10 piece at HR band 5 needs GR 1");
  check(JSON.stringify(Rank.pieceCraft(["hr", 1, 1, "u"], 12, 2)) === '["gr",200,7,"Z"]', "a Zenith piece at an HR band needs GR 200");
  check(JSON.stringify(Rank.pieceCraft(["hr", 1, 1, "g", 7, 300], 9, 0)) === '["gr",1,7,"G",7,300]', "a G-rank GSR piece keeps its gate");
  check(JSON.stringify(Rank.pieceCraft(["hr", 100, 5, "u"], 7, 4)) === '["hr",100,5,"u"]' && Rank.pieceCraft(0, 11, 1) === 0 &&
        JSON.stringify(Rank.pieceCraft(["gr", 50, 7, "r"], 9, 1)) === '["gr",50,7,"r"]', "HR pieces, GR pieces and never-offered pieces keep theirs");
  check(Rank.text(Rank.pieceCraft(["hr", 100, 5, "u"], 11, 1)) === "GR 1" && /G-rank upgrade of an HR piece/.test(Rank.title(["gr", 1, 7, "G"])),
        "a G-rank upgrade's list text and tooltip");
  // a Zenith line made with armour spheres (ZP, how U: its materials first at GR 1) keeps the data's rank: upgrades
  // read no rank in the client (player report 20 Dec 2026, "ZP has no GR requirement"); other Zenith pieces below
  // GR 200 (how u, r ...) still need GR 200
  check(JSON.stringify(Rank.pieceCraft(["gr", 1, 7, "U"], 12, 2)) === '["gr",1,7,"U"]' &&
        JSON.stringify(Rank.pieceCraft(["gr", 1, 7, "u"], 12, 2)) === '["gr",200,7,"Z"]' &&
        JSON.stringify(Rank.pieceCraft(["gr", 300, 7, "U"], 12, 2)) === '["gr",300,7,"U"]',
        "a ZP (armour-sphere) Zenith upgrade keeps GR 1; another Zenith piece below GR 200 needs it; one at GR 300 keeps it");
  // from the data files as they are: G-rank and Zenith upgrades of HR pieces (how u, or U when their upgrade
  // materials raised them, dev/armor_upgrade_rank.py) that the data puts below their menu's need get it from pieceCraft
  let gUp = 0, zUp = 0, hrG = 0, zLow = 0, zpLow = 0;
  SLOTS.forEach(function (s) {
    const f = {};
    pieceFiles[s].fields.forEach(function (n, i) { f[n] = i; });
    pieceFiles[s].pieces.forEach(function (r) {
      const craft = r[f.craft];
      if (!r[f.obtainable] || !craft) return;
      const p = D.byId[s][r[f.id]];
      if (r[f.limitKind] & 2) {
        if (craft[0] === "hr" || craft[1] < Rank.ZENITH_GR) zUp++;
        if (Rank.fits(p.craft, h(7, Rank.ZENITH_GR - 1))) { if (p.tier === "zp") zpLow++; else zLow++; }
      } else if ((r[f.limitKind] & 1) && craft[0] === "hr" && /^[uU]$/.test(craft[3])) gUp++;
      if (Rank.fits(p.craft, h(6, 0)) && ((r[f.limitKind] & 3) || r[f.rarity] >= 8)) hrG++;
    });
  });
  check(gUp > 100, "obtainable G-rank upgrades the data puts at an HR band: " + gUp);
  check(zUp > 1000, "Zenith pieces the data puts below GR " + Rank.ZENITH_GR + ": " + zUp);
  check(hrG === 0, hrG + " G-rank, Zenith or rarity 8+ pieces still fit an HR300-998 hunter");
  check(zLow === 0, zLow + " Zenith pieces other than ZP fit a GR " + (Rank.ZENITH_GR - 1) + " hunter");
  check(zpLow > 1000, "ZP pieces fit a GR " + (Rank.ZENITH_GR - 1) + " hunter: " + zpLow);
  const item = function (name, kind, zenith, gCuff) { return { name: name, kind: kind || "d", zenith: zenith || 0, gCuff: !!gCuff }; };
  check(!Rank.itemFits(item("G Attack・Realms"), h(5, 0)) && !Rank.itemFits(item("G Fire Res"), h(6, 0)) && Rank.itemFits(item("G Attack・Realms"), h(7, 1)) &&
        Rank.itemFits(item("Guard 1 Deco"), h(5, 0)), "G-rank decorations named \"G ...\" need G Rank");
  check(!Rank.itemFits(item("Hermit G"), h(5, 0)) && !Rank.itemFits(item("Abi BM GX3"), h(7, 0)) &&
        !Rank.itemFits(item("W.Monoblos BM GF"), h(6, 0)) && !Rank.itemFits(item("SnS・G", "c", 0, true), h(5, 0)) &&
        !Rank.itemFits(item("Skill Slots Up SZ", "c", 1, true), h(5, 0)) && !Rank.itemFits(item("SnS・G", "c", 0, true), h(7, 49)),
        "an HR hunter: no G-rank or Zenith decorations, no G cuffs (they need GR 50)");
  check(Rank.itemFits(item("Attack 2 Deco"), h(5, 0)) && Rank.itemFits(item("Sharpness SP"), h(5, 0)) &&
        Rank.itemFits(item("Para Res SC1", "c"), h(5, 0)) &&
        Rank.itemFits(item("Hermit G"), h(7, 1)) && Rank.itemFits(item("Hermit G"), null) &&
        Rank.itemFits(item("SnS・G", "c", 0, true), h(0, 0, 5)) && Rank.itemFits(item("SnS・G", "c", 0, true), h(7, 50)),
        "HR decorations and non-G cuffs for an HR hunter; G cuffs from GR 50; everything with no rank");
  check(Rank.text(["hr", 100, 5, "u"]) === "HR band 5" && Rank.text(["gr", 100, 7, "r"]) === "GR 100" &&
        Rank.text(gsr, index.rank.classes) === "GSR 300 Long Sword" && Rank.text(0) === "", "the list texts");
  // every piece the client lists for the Create/G/Zenith menus has a rank; never-offered pieces are not obtainable
  let unranked = 0, gsrGates = 0;
  SLOTS.forEach(function (s) { D.pieces[s].forEach(function (p) { if (p.obtainable && !p.craft) unranked++; if (Rank.gsrOf(p.craft)) gsrGates++; }); });
  check(unranked === 0, unranked + " obtainable pieces with no craft rank");
  check(gsrGates > 2000, "GSR gates in the data: " + gsrGates);
})();

/* ---- known sets ---- */
let seed = 20261115;
function rnd(n) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; }

/** A random set of obtainable pieces (male, blademaster) at their highest level with random decorations, and up
    to three of its positive skills from points that work with a Long Sword. */
function knownSet() {
  const decos = D.decos.filter(function (d) { return d.kind === "d" && d.obtainable; });
  for (;;) {
    const set = Calc.empty();
    set.weapon = [ls, 0, [], []];
    set.armour.forEach(function (a) {
      const list = D.pieces[a[0]].filter(function (p) {
        return p.obtainable && R.canWear(p.flags, "male") && R.kindFits(p.flags, "blademaster") && p.rarity >= 5;
      });
      const p = list[rnd(list.length)];
      a[1] = p.id;
      a[2] = p.maxLevel;
      let room = R.slotsAt(p.row, p.maxLevel);
      while (room > 0) {
        const d = decos[rnd(decos.length)];
        if (d.slots <= room) { a[3].push(d.item); room -= d.slots; }
      }
    });
    const r = Calc.compute(set, ctxWith("male"));
    const good = r.active.filter(function (s) { return !s.dropped && !s.negative && s.works && s.from === "points"; });
    if (r.problems.length || good.length < 3) continue;
    good.sort(function (a, b) { return b.total - a.total; });
    return { set: set, defence: r.defence.total, wanted: good.slice(0, 3).map(function (s) { return { skill: s.skill, level: s.total }; }) };
  }
}

console.log("known sets");
for (let k = 0; k < 4; k++) {
  const known = knownSet();
  const names = known.wanted.map(function (w) { return R.skillName(w.skill) + " (" + w.level + ")"; }).join(", ");
  const q = { wanted: known.wanted, weaponClass: ls, weaponId: 0, gender: "male", hunterType: "blade", maxResults: 10 };
  const out = run("known set " + k + " [" + names + "]", q);
  check(out.results.length && out.results[0].defence >= known.defence,
        "known set " + k + ": best defence " + (out.results[0] || {}).defence + " is below the known set's " + known.defence);

  // only what I own: the known set's pieces and decorations, plus decoys (other pieces, one of each)
  const owned = [], items = {};
  known.set.armour.forEach(function (a, i) {
    owned.push([a[0], a[1], a[2], [], i]);
    a[3].forEach(function (d) { items[d] = (items[d] || 0) + 1; });
  });
  SLOTS.forEach(function (s, i) {
    for (let j = 0; j < 6; j++) {
      const p = D.pieces[s][rnd(D.pieces[s].length)];
      owned.push([s, p.id, 1 + rnd(p.maxLevel || 1), [], 10 + i * 6 + j]);
    }
  });
  const imp = { hunting: [], town: [], mySets: [], owned: owned, items: items, inEquipment: {}, zenny: 0, online: false, hasSave: true };
  const oq = Object.assign({}, q, { ownedOnly: true, owned: imp });
  const own = run("known set " + k + ", only what I own", oq);
  const level = {};
  owned.forEach(function (o) { level[o[0] + ":" + o[1]] = Math.max(level[o[0] + ":" + o[1]] || 0, o[2]); });
  own.results.forEach(function (res, i) {
    const uses = {};
    res.set.armour.forEach(function (a) {
      if (a[1] && !(level[a[0] + ":" + a[1]] >= a[2])) check(false, "owned search " + k + " result " + i + ": " + a[0] + " " + a[1] + " Lv" + a[2] + " is not owned");
      a[3].forEach(function (d) { uses[d] = (uses[d] || 0) + 1; });
    });
    res.set.cuffs.forEach(function (d) { uses[d] = (uses[d] || 0) + 1; });
    Object.keys(uses).forEach(function (d) {
      if (uses[d] > (items[d] || 0)) check(false, "owned search " + k + " result " + i + ": uses " + uses[d] + " of item " + d + ", owns " + (items[d] || 0));
    });
  });
}

/* ---- decorations of the gear tiers (player request 26 Dec 2026: "when searching for low, high and HR5-6 sets it will
   suggest gx decos") ---- */
console.log("decorations of the gear tiers");
(function () {
  const OLD_ENGINE = "be5119c3af";   // the commit before the rule
  const deco = readJson("data/armor/deco-sources.json");
  const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "armor-search-old-"));
  ["armor-rules.js", "armor-calc.js", "armor-owned.js", "armor-rank.js", "armor-search.js"].forEach(function (f) {
    fs.writeFileSync(path.join(dir, f), require("child_process").execFileSync("git", ["show", OLD_ENGINE + ":js/" + f], { cwd: ROOT }));
  });
  const Old = require(path.join(dir, "armor-search.js"));
  fs.rmSync(dir, { recursive: true });
  Old.setData({ rules: readJson("data/armor/rules.json"), index: index, pieces: pieceFiles, weaponTypes: weaponTypes, weapons: weaponFiles, decoSources: deco });
  const itemsOf = function (r) { return [].concat(r.set.weapon[3], r.set.cuffs, ...r.set.armour.map(function (a) { return a[3]; })); };
  const using = function (res, bad) { return res.results.filter(function (r) { return itemsOf(r).some(bad); }).length; };
  const isGx = function (id) { return / G[FX]\d*$/.test(D.items[id].name); };
  const sets = function (res) { return JSON.stringify(res.results.map(function (r) { return [r.set, r.defence, r.freeSlots]; })); };
  const base = { wanted: wanted(["Attack Up Large", "Critical Eye +3", "Evasion+2"]), weaponClass: 7, gender: "male", hunterType: "blade" };
  const find = function (engine, more) { return engine.search(Object.assign({}, base, more)); };

  // the last HR band of each choice, written out here on purpose (not read from armor-rank.js)
  [[["low"], 2], [["high"], 4], [["hr5"], 5], [["hr6"], 7], [["hr5", "hr6"], 7], [["low", "high", "hr5", "hr6"], 7]].forEach(function (c) {
    const name = c[0].join("+"), may = new Set();
    Object.keys(deco.hr).forEach(function (b) { if (Number(b) <= c[1]) deco.hr[b].forEach(function (id) { may.add(id); }); });
    const before = find(Old, { tiers: c[0] }), now = find(Search, { tiers: c[0] });
    check(using(before, isGx) > 0, name + ": the engine before gave GX decorations (" + using(before, isGx) + " sets)");
    check(now.results.length === 50 && now.stats.complete && now.results.every(function (r) { return r.met; }), name + ": 50 sets, complete");
    check(using(now, isGx) === 0 && using(now, function (id) { return !may.has(id); }) === 0,
          name + ": only decorations and cuffs of that rank (" + using(now, function (id) { return !may.has(id); }) + " sets with another)");
    now.results.forEach(function (r) { const p = problemsOf(r, base, now.stats.wanted); if (p.length) check(false, name + ": " + p.join("; ")); });
    console.log("  " + name + ": " + may.size + " decorations and cuffs; sets with GX before " + using(before, isGx) + ", now " + using(now, isGx));
  });

  // G Rank, Zenith or Sky Corridor gear among the tiers, no tier filter, an older saved list of sources: as before
  [["low+high+hr5+hr6+gx", { tiers: ["low", "high", "hr5", "hr6", "gx"] }], ["low+g", { tiers: ["low", "g"] }], ["hr6+z", { tiers: ["hr6", "z"] }],
   ["low+sky", { tiers: ["low", "sky"] }], ["every tier", { tiers: null }], ["saved sources without fatalis", { excludeSources: ["raviente", "musou"], tiers: ["gx", "zx"] }]
  ].forEach(function (c) {
    const before = find(Old, c[1]), now = find(Search, c[1]);
    check(now.results.length > 0 && now.stats.complete && sets(before) === sets(now), c[0] + ": the same sets as before (" + before.results.length + " / " + now.results.length + ")");
  });

  // kept by hand: a G cuff and a GX piece stay in Low sets, and what the search adds still follows the tier
  const gCuff = D.decos.find(function (it) { return it.kind === "c" && it.gCuff && it.obtainable && it.slots === 1; });
  const gxHead = D.pieces.head.find(function (p) { return p.tier === "gx" && p.obtainable && R.canWear(p.flags, "male") && R.kindFits(p.flags, "blademaster"); });
  const kept = find(Search, { tiers: ["low"], fixedCuffs: [gCuff.item], fixed: { head: gxHead.id } });
  check(kept.results.length > 0 && kept.results.every(function (r) { return r.set.cuffs[0] === gCuff.item && r.set.armour[0][1] === gxHead.id; }) &&
        using(kept, isGx) === 0, "Low with a kept G cuff (" + gCuff.name + ") and GX head: both in every set, no GX decoration added");

  // Road gems on a kept Sky Corridor weapon: none with tiers before G Rank
  const tower = Object.keys(D.weapons[7]).map(function (id) { return D.weapons[7][id]; }).find(function (w) { return w.tower && w.slots < 3; });
  const gem = { wanted: wanted(["Attack Up Large"]), weaponId: tower.id };
  check(find(Search, Object.assign({ tiers: null }, gem)).stats.gems.length > 0 && !find(Search, Object.assign({ tiers: ["low"] }, gem)).stats.gems.length,
        "Road gems on a kept Sky Corridor weapon only with G Rank among the tiers");

  // the rule itself: the tiers' hunter, and an old cached deco-sources.json (no "hr"): the names decide
  check(Rank.tierHunter(null) === null && Rank.tierHunter([]) === null && Rank.tierHunter(["low", "gf"]) === null && Rank.tierHunter(["low", "hr5"]).band === 5, "tierHunter");
  const plain = { 1: { kind: "d", name: "Abi BM GX3", obtainable: true }, 2: { kind: "d", name: "Attack 2 Deco", obtainable: true } };
  Rank.setHrBands(plain, { sources: [] });
  check(!Rank.itemFits(plain[1], Rank.tierHunter(["hr6"])) && Rank.itemFits(plain[2], Rank.tierHunter(["low"])), "without \"hr\" the names decide");
  // SP β decorations are made from SP α ones, which need a G Rank material; Flute G only from HR100 materials
  const by = function (n) { return D.decos.find(function (it) { return it.name === n; }); };
  check(by("Flute G").hrBand === 5 && by("Jess BM GX1").hrBand === 0 && by("SnS Hiden? White").hrBand === 0 && by("Paralysis 1 Deco").hrBand === 1,
        "ranks from the data: Flute G HR100, Jess GX, Hiden? G Rank, Paralysis 1 Deco HR1");

  // White Fatalis decorations: their list, and the tick on and off
  const wf = new Set(deco.sources.find(function (s) { return s[0] === "fatalis"; })[2]);
  check(Array.from(wf).every(function (id) {   // what the tick's hint says (js/set-builder-find.js SOURCES)
    return readJson("data/items/" + id + ".json").where.some(function (x) { return /^road-shop/.test(x[0]) && x[1].price === 30000 && x[1].gate === "GR1"; });
  }), "the Road shop sells the White Fatalis decorations for 30,000 Road points from GR 1, as the page says");
  const isWf = function (id) { return wf.has(id); };
  const fq = { wanted: wanted(["Rush", "Skilled", "Stylish", "Issen+3"]), gender: "" };
  const on = find(Search, fq), off = find(Search, Object.assign({ excludeSources: ["fatalis"] }, fq));
  check(wf.size === 10 && Array.from(wf).every(function (id) { return /^Wht Fatalis /.test(D.items[id].name); }), "the White Fatalis list: 10 decorations");
  check(using(on, isWf) > 0 && off.results.length === 50 && off.stats.complete && using(off, isWf) === 0,
        "White Fatalis on " + using(on, isWf) + " sets, off " + using(off, isWf));
  check(sets(on) === sets(find(Old, fq)), "White Fatalis ticked (the default): the same sets as before");
})();

/* ---- common searches and constraints ---- */
console.log("common searches");
const towerLs = Object.keys(index.weapons.melee).map(Number).find(function (id) { return index.weapons.melee[id][1] && D.weapons[ls][id] && D.weapons[ls][id].slots < 3; });
const slotLs = Object.keys(D.weapons[ls]).map(Number).find(function (id) { return D.weapons[ls][id].slots === 3 && !D.weapons[ls][id].tower; });
const COMMON = [
  ["3 skills", { wanted: wanted(["Attack Up Large", "Sharpness+1", "Evasion+2"]), weaponClass: ls, gender: "male", hunterType: "blade" }],
  ["4 skills, female", { wanted: wanted(["Attack Up Large", "Razor Sharp +1", "Evasion+1", "Health+30"]), weaponClass: ls, gender: "female", hunterType: "blade" }],
  ["5 skills", { wanted: wanted(["Health+50", "Attack Up Very Large", "Razor Sharp +1", "Evasion+1", "Guard+2"]), weaponClass: ls, gender: "male", hunterType: "blade" }],
  ["HR999, no G Rank", { wanted: wanted(["Attack Up Large", "Sharpness+1", "Evasion+1"]), weaponClass: ls, gender: "female", hunterType: "blade", rankMax: { hr: 999, gr: 0 } }],
  ["HR band 3", { wanted: wanted(["Attack Up Small", "Evasion+1"]), weaponClass: ls, gender: "male", hunterType: "blade", rankMax: { band: 3, gr: 0 } }],
  ["HR band 5 (HR100-299)", { wanted: wanted(["Attack Up Large", "Critical Eye +3", "Evasion+2"]), weaponClass: ls, gender: "", hunterType: "blade", rankMax: { band: 5, gr: "", gsr: "" } }],
  ["HR band 5, one skill", { wanted: wanted(["Attack Up Large"]), weaponClass: ls, gender: "", hunterType: "blade", rankMax: { band: 5, gr: 0 } }],
  ["GR 50", { wanted: wanted(["Attack Up Large", "Sharpness+1", "Evasion+1"]), weaponClass: ls, gender: "male", hunterType: "blade", rankMax: { band: 7, gr: 50 } }],
  ["GSR 1", { wanted: wanted(["Attack Up Large", "Evasion+2"]), weaponClass: 4, gender: "male", hunterType: "blade", rankMax: { gsr: 1 } }],
  ["no Zenith", { wanted: wanted(["Attack Up Large", "Speed Sharpening", "Evasion+2", "Guard+1"]), weaponClass: ls, gender: "male", allowZenith: false }],
  ["Bow, gunner, Tech", { wanted: wanted(["Attack Up Large", "Evasion+2", "Bow Tech (Expert)"]), weaponClass: 10, gender: "male", hunterType: "gunner" }],
  ["Gunlance, any kind", { wanted: wanted(["Artillery Expert", "Guard+2", "Attack Up Medium"]), weaponClass: 9, gender: "", hunterType: "any" }],
  ["Sky Corridor weapon with Road gems", { wanted: wanted(["Attack Up Large", "Sharpness+1", "Evasion+2"]), weaponClass: ls, weaponId: towerLs, gender: "male" }],
  ["Sky Corridor weapon, Road gems off", { wanted: wanted(["Attack Up Large", "Sharpness+1", "Evasion+2"]), weaponClass: ls, weaponId: towerLs, gender: "male", allowTowerDecos: false }],
  // budget 15 s (not BUDGET_MS): its best pieces bring so many other skills that the skill limit refuses dozens of sets
  // with their cheapest fill, and each then needs the calculator-checked fill (every decoration mix that could get past
  // the limit): about 8-11 s on the dev VM since the search is exhaustive (18 Dec 2026)
  ["weapon with 3 slots", { wanted: wanted(["Attack Up Large", "Sharpness+1", "Evasion+2", "Health+20"]), weaponClass: ls, weaponId: slotLs, gender: "male" }, { budget: 15000 }],
  ["fixed head, excluded pieces", { wanted: wanted(["Attack Up Large", "Sharpness+1"]), weaponClass: ls, gender: "male", fixed: { head: 1, legs: 0 }, exclude: ["chest:3592", 9229, "item:5803"], maxResults: 20 }]
];
COMMON.forEach(function (c) {
  const out = run(c[0], c[1], c[2]);
  if (c[0].indexOf("Road gems off") !== -1) check(!out.stats.gems.length, c[0] + ": no Road gems");
  if (c[0] === "Sky Corridor weapon with Road gems") {
    check(out.stats.gems.length > 0 && out.results.every(function (r) { return r.set.weapon[3].length > 0; }), c[0] + ": Road gems on the weapon");
  }
});

/* ---- Zenith skills ---- */
console.log("Zenith skills");
function zenith(name) {
  const id = R.raw.zenith.skills.findIndex(function (z) { return z.name === name; });
  if (id < 1) throw new Error("no Zenith skill " + name);
  return id;
}
const ZEN = [
  ["Zenith: Skill Slots Up+3", { wanted: [{ zenith: zenith("Skill Slots Up+3") }], weaponClass: ls, gender: "male", rankMax: { band: 7, gr: 999 } }],
  ["Zenith + skill: Vampirism Up+2, Attack Up Large", { wanted: [{ zenith: zenith("Vampirism Up+2") }].concat(wanted(["Attack Up Large"])), weaponClass: ls, gender: "female" }],
  ["Zenith with a weapon that guards: Guard Up+1, Lance", { wanted: [{ zenith: zenith("Guard Up+1") }].concat(wanted(["Evasion+1"])), weaponClass: 3, gender: "male", rankMax: { band: 7, gr: 300 } }],
  ["Zenith, points level: Earplugs Up 2 points", { wanted: [{ zenith: zenith("Earplugs Up+1"), level: 2 }], weaponClass: 10, hunterType: "gunner" }]
];
ZEN.forEach(function (c) {
  const out = run(c[0], c[1]);
  const zw = out.stats.wanted.filter(function (w) { return w.zenith; });
  check(zw.length === 1, c[0] + ": the Zenith skill in stats.wanted");
  const req = R.raw.zenith.skills[c[1].wanted[0].zenith].requires_tree;
  // the tree it needs is searched for, or (Athena round, 20 Dec 2026) the passes aim for every tree that lights it
  // (rules zenithLit: a skill of the tree or one that includes one): either way each result has it lit
  if (req) check(out.results.length > 0 && out.results.every(function (r) { return r.met; }) &&
                 (out.stats.wanted.some(function (w) { return w.tree === req; }) || out.stats.passes.length > 1),
                 c[0] + ": the tree it needs (or one that lights it) is searched for too");
});
check(run("Zenith, points level: Earplugs Up 2 points", ZEN[3][1]).stats.wanted.some(function (w) { return w.zenith && w.need === 2; }),
      "a Zenith level asks for that many points");
[["Guard Up+1", { weaponClass: ls }, "works only with a weapon that guards"],
 ["Stylish Up", { weaponClass: 10 }, "works only with a blademaster weapon"],
 ["Skill Slots Up+1", { weaponClass: ls, rankMax: { band: 5, gr: 0 } }, "needs Zenith pieces, which need GR 200"],
 ["Skill Slots Up+2", { weaponClass: ls, rankMax: { band: 7, gr: 199 }, tiers: ["z", "zf", "zy", "zx"] }, "needs 2 Zenith levels: Zenith pieces need GR 200, and a Zenith cuff gives 1 level"],
 ["Skill Slots Up+1", { weaponClass: ls, allowZenith: false }, "needs Zenith pieces, which the filters leave out"]].forEach(function (c) {
  const out = Search.search(Object.assign({ wanted: [{ zenith: zenith(c[0]) }] }, c[1]));
  check(!out.results.length && out.stats.impossible.length === 1 && out.stats.impossible[0].zenith === zenith(c[0]) &&
        out.stats.impossible[0].problem === c[2], c[0] + " " + JSON.stringify(c[1]) + ": impossible, " + c[2] + " (got " + JSON.stringify(out.stats.impossible) + ")");
});
const zbad = Search.search({ wanted: [{ zenith: 999 }], weaponClass: ls });
check(!zbad.results.length && zbad.stats.impossible[0].problem === "unknown Zenith skill", "an unknown Zenith skill is reported");
// nothing meets both: the partial result names the Zenith skill as "z" + id
// (a Zenith cuff can give Drug Knowledge Up, but nothing here reaches a skill that lights it with Fire Res+20; with
// Fire Res+10 one does since lighting takes other trees too, 20 Dec 2026)
const zpart = run("Zenith blocked by fixed pieces", { wanted: [{ zenith: zenith("Drug Knowledge Up") }].concat(wanted(["Fire Res+20"])), weaponClass: ls,
  gender: "male", fixed: { head: 53, chest: 0, arms: 0, waist: 0, legs: 0 }, timeLimitMs: 3000 }, { partial: true });
check(zpart.stats.relaxed && zpart.results.length && zpart.results.every(function (r) { return !r.met && r.missing[0] === "z" + zenith("Drug Knowledge Up"); }),
      "a Zenith skill no set can reach is named in missing");

/* ---- the skill limit and Zenith levels (hvmhfz_re part 361; player report 9 Dec: Find sets took 10 skills at
   most, Zenith ones included, and any number of Zenith levels) ---- */
console.log("skill limit and Zenith levels");
function limitOf(res, q) { return Calc.compute(res.set, ctxWith(q.gender)).limit; }
// 13 normal skills (no Tech skill): a set holds 12 without Skill Slots Up, so every result has Skill Slots Up+1 or
// more and a limit of 13 or more; the wanted list is the active skills of a set made from the data (reachable)
const thirteen = { wanted: wanted(["Quake Res+2", "Strong Attack+3", "Sword God+2", "Wide-Area+2", "Unaffected+2", "Rush", "Issen+1",
                                  "Lone Wolf", "Thunder Clad", "Speed Eating", "Status Attack Up", "Critical Eye +1", "Recovery Items Up"]),
                   weaponClass: ls, gender: "male", hunterType: "blade", timeLimitMs: 4000, maxResults: 10 };
const t13 = run("13 skills with Skill Slots Up", thirteen, { slow: true, empty: true });
check(t13.stats.slotsUp.need === 1 && t13.stats.slotsUp.skills === 13, "13 skills need Skill Slots Up+1 (got " + JSON.stringify(t13.stats.slotsUp) + ")");
check(t13.results.length > 0 || t13.truncated, "13 skills: no set only when the search ran out of time (truncated)");
check(t13.results.every(function (r) {
  const l = limitOf(r, thirteen);
  return r.met && l.limit >= 13 && l.parts.skill_slots_up >= 1;
}), "13 skills: every result meets all 13 with a limit of 13 or more from Skill Slots Up");
// 15 with a Long Sword Tech skill a Hiden cuff gives (its slot is the cuff's): Skill Slots Up+2 at least. No set of
// these 15 has more than about 2150 defence (the top is 2222), so the exhaustive search (18 Dec 2026) needs minutes:
// within its time limit it may find none yet (empty allowed); whatever it returns must hold Skill Slots Up+2
const fifteen = { wanted: wanted(["Combination+30%", "Strong Attack+3", "Trap Master", "Autotracker", "Focus+1", "LS Tech (Expert)",
                                 "Critical Eye +1", "Unaffected+1", "Sword God+1", "Vampirism+1", "Saving Master", "Issen+1", "Speed Eating",
                                 "Marathon Runner", "Earplugs"]), weaponClass: ls, gender: "male", hunterType: "blade", timeLimitMs: 6000, maxResults: 5 };
const t15 = run("15 skills with a Tech skill and Skill Slots Up", fifteen, { slow: true, empty: true });
check(t15.stats.slotsUp.need === 2, "15 skills with a Hiden cuff's Tech skill need Skill Slots Up+2 (got " + JSON.stringify(t15.stats.slotsUp) + ")");
check(t15.results.every(function (r) { return r.met && limitOf(r, fifteen).parts.skill_slots_up >= 2; }), "15 skills: Skill Slots Up+2 or more in every result");
// more than a set can hold: 20 normal skills without a Tech skill
const twenty = Search.search({ wanted: Object.keys(R.raw.skills).map(Number).filter(function (id) {
  const t = R.tree(R.treeOf(id));
  return t && !R.isTechTree(t.id) && t.levels.slice(3).some(function (l) { return l[1] === id; });
}).filter(function (id, i, all) { return all.findIndex(function (o) { return R.treeOf(o) === R.treeOf(id); }) === i; }).slice(0, 20)
  .map(function (id) { return { skill: id }; }), weaponClass: ls });
check(!twenty.results.length && twenty.stats.impossible.length === 1 && /makes 20 skills, and a set holds 19 at most/.test(twenty.stats.impossible[0].problem),
      "20 normal skills are refused: a set holds 19 (got " + JSON.stringify(twenty.stats.impossible) + ")");
// Zenith levels: one per source (weapon, five pieces, one cuff)
const ssuLs = Object.keys(D.weapons[ls]).map(Number).find(function (id) { return D.weapons[ls][id].zenith === zenith("Skill Slots Up+1"); });
check(!!ssuLs, "a Long Sword with Skill Slots Up+1");
const eight = Search.search({ wanted: [{ zenith: zenith("Skill Slots Up+7") }, { zenith: zenith("Thunder Clad Up+1") }].concat(wanted(["Thunder Clad"])),
                              weaponClass: ls, weaponId: ssuLs });
check(!eight.results.length && eight.stats.impossible.length === 1 && eight.stats.impossible[0].zenith === zenith("Thunder Clad Up+1") &&
      /takes the Zenith skills to 8 levels, and these filters allow 7 at most/.test(eight.stats.impossible[0].problem),
      "8 Zenith levels are refused, 7 sources (got " + JSON.stringify(eight.stats.impossible) + ")");
// the player's list: ten Zenith skills, 23 levels
const shot = ["Skill Slots Up+7", "Vigorous Up", "Para Res Up+2", "Earplugs Up+3", "Bullet Saver Up+2", "C. Conversion Up+2",
              "Encourage Up+2", "Poison Res Up+2", "Assistance Up", "Drug Knowledge Up"];
const shotOut = Search.search({ wanted: shot.map(function (n) { return { zenith: zenith(n) }; }), weaponClass: ls });
check(!shotOut.results.length && shotOut.stats.impossible.length === 1 &&
      /^takes the Zenith skills to 23 levels, and these filters allow 6 at most: one Zenith skill of 1 level per source \(five pieces, one cuff\)$/.test(shotOut.stats.impossible[0].problem),
      "the reported list (10 Zenith skills, 23 levels) is refused with the reason (got " + JSON.stringify(shotOut.stats.impossible) + ")");
// Skill Slots Up for 19 skills takes all seven sources: without a kept weapon one is missing, said so
const ssu7 = Search.search({ wanted: [{ zenith: zenith("Skill Slots Up+7") }], weaponClass: ls });
check(!ssu7.results.length && /needs 7 Zenith levels, and the pieces and cuffs these filters allow give 6; keep a weapon with that Zenith skill for one more/.test(
      (ssu7.stats.impossible[0] || {}).problem), "Skill Slots Up+7 without a weapon: the 7th source is the weapon (got " + JSON.stringify(ssu7.stats.impossible) + ")");
// a reachable mix: 12 normal skills and two Zenith skills lit by two of them; a Zenith cuff counts as a source. The
// exhaustive search (18 Dec 2026) first rules out the higher sets whose cheapest fill the skill limit refuses (each
// then needs the calculator-checked fill), so within the time limit it may find none yet (empty allowed); whatever it
// returns must meet all 14
const mixQ = { wanted: wanted(["Issen+2", "Sword God+2", "Strong Attack+3", "Unaffected+2", "Thunder Clad", "Vampirism+1", "Saving Master",
                               "Load UP", "Hi-Speed Gathering", "Fishing Expert", "Gathering +1", "Critical Eye +1"])
                 .concat([{ zenith: zenith("Thunder Clad Up+1") }, { zenith: zenith("Vampirism Up+1") }]),
               weaponClass: ls, gender: "male", hunterType: "blade", timeLimitMs: 6000, maxResults: 5 };
const mix = run("12 skills and 2 Zenith skills", mixQ, { slow: true, empty: true });
check(mix.results.every(function (r) { return r.met; }), "the Zenith + normal mix: every set found meets all 14");
// the players' list (Discord #bug-reports, 18 Dec 2026, IMG_9072: 13 skills, Any weapon): the exhaustive search
// finishes (every set ruled in or out) and its best set has the most defence any set of them has (2214, found by an
// integer-programming solver on the same model); about 15-25 s on the dev VM
const players = run("players' 13 skills (IMG_9072)", { wanted: [{ zenith: zenith("Skill Slots Up+3") }, { zenith: zenith("Earplugs Up+1") },
    { zenith: zenith("Quake Res Up+1") }].concat(wanted(["Abnormality", "Crit Conversion", "Drawing Arts+2", "Sword God+2", "Rush", "Issen+1",
    "Strong Attack+4", "Unaffected+3", "Ceaseless", "Furious"])), gender: "", hunterType: "any" }, { slow: true });
check(players.stats.complete && !players.truncated, "players' 13 skills: the search finishes (complete)");
check(players.results.length === 50 && players.results[0].defence === 2214, "players' 13 skills: 50 sets, the best with 2214 defence (got " +
      (players.results[0] ? players.results[0].defence : "none") + ")");
const gr199 = run("Skill Slots Up+1 at GR 199, no ZP (a Zenith cuff)", { wanted: [{ zenith: zenith("Skill Slots Up+1") }], weaponClass: ls,
  rankMax: { band: 7, gr: 199 }, tiers: ["g", "gf", "gx", "gp", "z", "zf", "zy", "zx"] });
check(gr199.results.every(function (r) { return r.set.cuffs.some(function (c) { return D.items[c].zenith === zenith("Skill Slots Up+1"); }); }),
      "below GR 200, without ZP pieces, Skill Slots Up+1 comes from a Zenith cuff");
const gr199zp = run("Skill Slots Up+2 at GR 199 (ZP pieces)", { wanted: [{ zenith: zenith("Skill Slots Up+2") }], weaponClass: ls, rankMax: { band: 7, gr: 199 } });
check(gr199zp.results.length > 0 && gr199zp.results.every(function (r) {
  return r.met && r.set.armour.every(function (a) { const p = a[1] ? D.byId[a[0]][a[1]] : null; return !p || !(p.limitKind & 2) || p.tier === "zp"; });
}), "at GR 199 Skill Slots Up+2 comes from ZP pieces (no GR 200 need), no other Zenith piece");

/* ---- kept cuffs (player report 10 Dec, round 4: the builder's cuffs had no Keep in Find sets). The player's set:
   Divine Caduceus (Tonfa, Skill Slots Up+1), five ZX pieces (three Zenith skills of their own, Skill Slots Up+1 on
   the chest and waist), Skill Slots Up PZ1 (size 2, Skill Slots Up+1: the 7th Zenith source) and the Hiden cuff
   Tonfa・S. Attack (size 0, Tonfa Tech 12). Kept cuffs are in every result, first; the search fills the room left. */
console.log("kept cuffs");
const PZ1 = 15567, HIDEN_TONFA = 16252, SZ = 13879, SC = D.decos.find(function (it) { return it.kind === "c" && it.slots === 1 && it.obtainable; }).item;
const tonfaKept = { weaponClass: 11, weaponId: 17147, gender: "male", hunterType: "blade",
                    fixed: { head: 13631, chest: 12372, arms: 10522, waist: 12050, legs: 12386 }, timeLimitMs: 3000 };
const zFour = { zenith: zenith("Skill Slots Up+4") };
// the weapon, chest, waist and the kept PZ1 give Skill Slots Up+4: met with nothing else to search
const pz = run("weapon, five pieces and a Zenith cuff kept: Skill Slots Up+4", Object.assign({ wanted: [zFour], fixedCuffs: [PZ1] }, tonfaKept));
check(pz.results.length > 0 && pz.results.every(function (r) { return r.met && r.set.cuffs[0] === PZ1 && r.set.cuffs.every(function (c) { return !D.items[c].slots || c === PZ1; }); }),
      "the kept PZ1 is in every result and counts its Skill Slots Up+1 (only a Hiden cuff fits beside it)");
// without the kept cuff the same wants also find sets (the search picks a Zenith cuff itself), but +5 is refused
// with the cuff kept: weapon 1 + chest 1 + waist 1 + cuff 1 = 4, the other three pieces have other Zenith skills
const five = Search.search(Object.assign({ wanted: [{ zenith: zenith("Skill Slots Up+5") }], fixedCuffs: [PZ1] }, tonfaKept));
check(!five.results.length && five.stats.impossible.length === 1 && /needs 5 Zenith levels, and the pieces and cuffs these filters allow give 4/.test(five.stats.impossible[0].problem),
      "with all seven sources kept Skill Slots Up+5 is refused: they give 4 (got " + JSON.stringify(five.stats.impossible) + ")");
// a kept size-1 cuff leaves no room for a Zenith cuff (size 2): the cuff is no Zenith source any more
const noZ = Search.search(Object.assign({ wanted: [zFour], fixedCuffs: [SC] }, tonfaKept));
check(!noZ.results.length && /give 3/.test((noZ.stats.impossible[0] || {}).problem),
      "a kept size-1 cuff takes the Zenith cuff's place: Skill Slots Up+4 refused, 3 sources (got " + JSON.stringify(noZ.stats.impossible) + ")");
// the Hiden cuff kept: a wanted Tonfa Tech skill takes no slot (the cuff adds it), and the search may add a Zenith cuff
// beside it (size 0 + size 2), which is the 7th source
const tech = skill("Tonfa Tech (Expert)");   // 10 points: the kept Hiden cuff's 12 reach it
const hq = Object.assign({ wanted: [zFour, { skill: tech }], fixedCuffs: [HIDEN_TONFA] }, tonfaKept);
const hk = run("Hiden cuff kept: its Tech skill and Skill Slots Up+4", hq);
check(hk.results.length > 0 && hk.results.every(function (r) {
  const c = Calc.compute(r.set, ctxWith("male"));
  return r.met && r.set.cuffs[0] === HIDEN_TONFA && r.set.cuffs.some(function (x) { return D.items[x].zenith === zenith("Skill Slots Up+1"); }) && c.limit.hidenTech;
}), "the kept Hiden cuff is in every result, its Tech skill on with its own slot, a Zenith cuff added beside it");
// both kept (the player's set): every result wears both, Skill Slots Up+4 and the Tech skill met, nothing else added
const both = run("both cuffs kept (the player's set)", Object.assign({}, hq, { fixedCuffs: [PZ1, HIDEN_TONFA] }));
check(both.results.length > 0 && both.results.every(function (r) { return r.met && JSON.stringify(r.set.cuffs) === JSON.stringify([PZ1, HIDEN_TONFA]); }),
      "both kept cuffs in every result, in their order, and nothing added");
// cuffs that cannot be kept together are left out with a note (PZ1 and the SZ cuff: 4 size points; a second Hiden)
const bad = Search.search(Object.assign({ wanted: [zFour], fixedCuffs: [PZ1, SZ] }, tonfaKept));
check(bad.stats.notes.some(function (n) { return /Kept cuff Skill Slots Up SZ needs 2 cuff slots, 0 left and was left out/.test(n); }) &&
      bad.results.every(function (r) { return r.set.cuffs[0] === PZ1 && r.set.cuffs.indexOf(SZ) === -1; }),
      "a kept cuff past the cuff room is left out with a note (got " + JSON.stringify(bad.stats.notes) + ")");
const twoH = Search.search(Object.assign({ wanted: [zFour], fixedCuffs: [HIDEN_TONFA, 16251] }, tonfaKept));
check(twoH.stats.notes.some(function (n) { return /is a second Hiden cuff/.test(n); }), "a second kept Hiden cuff is left out with a note");
// no kept cuff: the same search picks its own cuffs again
const free = run("the same without kept cuffs", Object.assign({}, hq, { fixedCuffs: [] }));
check(free.results.length > 0 && free.results.every(function (r) { return r.met; }), "without kept cuffs the search picks its own again");

/* ---- limits ---- */
console.log("limits");
const hard = { wanted: wanted(["Attack Up Absolute", "Health+50", "Evasion+2", "Razor Sharp +2", "Guard+2", "Speed Sharpening",
                               "Critical Eye +3", "Auto-Guard"]), weaponClass: ls, gender: "female", rankMax: { hr: 999, gr: 0 },
               timeLimitMs: 6000, maxResults: 10 };
// one fixed piece (Red Piercing: Fire Res 10) and nothing else: Fire Res+10 can be met, Attack Up Absolute (80) not
const noFull = { wanted: wanted(["Fire Res+10", "Attack Up Absolute"]), weaponClass: ls, gender: "male",
                 rankMax: { hr: 999, gr: 0 }, fixed: { head: 53, chest: 0, arms: 0, waist: 0, legs: 0 }, timeLimitMs: 3000 };
const relaxed = run("nothing meets every skill", noFull, { partial: true });
check(relaxed.stats.relaxed, "a search with no full answer searches again without one skill");
check(relaxed.results.length === 1 && !relaxed.results[0].met &&
      JSON.stringify(relaxed.results[0].missing) === JSON.stringify([skill("Attack Up Absolute")]),
      "the partial result says Attack Up Absolute is missing");
const tiny = Search.search(Object.assign({}, COMMON[2][1], { timeLimitMs: 50, wanted: hard.wanted, rankMax: null }));
check(tiny.truncated && tiny.stats.timedOut, "a 50 ms limit on an 8 skill search says truncated");
const imp = Search.search({ wanted: wanted(["Attack Up Large", "Bow Tech (Expert)"]), weaponClass: ls });
check(!imp.results.length && imp.stats.impossible.length === 1 && imp.stats.impossible[0].skill === skill("Bow Tech (Expert)"),
      "a Bow Tech skill with a Long Sword: no result, reported as impossible");
let threw = false;
try { Search.search({ wanted: wanted(["Evasion+1"]), ownedOnly: true, owned: null }); } catch (e) { threw = true; }
check(threw, "\"only what I own\" without a character import is refused");
check(run("progress", COMMON[0][1]).progressCalls >= 1, "progress is reported");
// the sets so far (job.partial, the worker's "partial"): while the search runs, valid sets marked partial; none again
// until the list changes; the final list is at least as good. 5 skills with 3 weapon slots runs long enough
(function () {
  const q = Object.assign({}, COMMON[2][1], { weaponSlots: 3 });
  const job = Search.start(q);
  let part = null, steps = 0, finished = false;
  while (!part && !finished) { finished = job.step(20); steps++; if (!finished) part = job.partial(); }
  check(!!part, "partial: the sets so far while the search runs (" + steps + " steps)");
  if (!part) return;
  const again = job.partial();
  while (!job.step(1000)) { /* to the end */ }
  const fin = job.result();
  check(part.partial && part.truncated && part.stats.partial && part.results.length > 0, "partial: marked partial, with sets");
  check(again === null || again.results.length >= part.results.length, "partial: nothing new, or the list grew");
  part.results.forEach(function (res, i) {
    const p = problemsOf(res, q, fin.stats.wanted);
    if (p.length) check(false, "partial result " + i + ": " + p.slice(0, 3).join("; "));
  });
  check(ranked(part.results), "partial: ranked");
  check(job.partial() === null, "partial: none once the search is done");
  check(fin.stats.complete && fin.results.length && fin.results[0].defence >= part.results[0].defence,
        "partial: the final best is at least the best so far (" + fin.results[0].defence + " >= " + part.results[0].defence + ")");
  console.log("  partial: " + part.results.length + " sets so far after " + steps + " steps of 20 ms, best def " + part.results[0].defence +
              "; final best def " + fin.results[0].defence);
})();
check(Search.failed(new Error("x")).stats.error === "x", "failed() has the search result's shape");

/* ---- a wanted skill's surplus (20 Dec 2026, task set-search-speed): Health 2 Deco takes 2 Evasion. Five kept pieces
   that give Evasion 13 of the 10 needed: nine Health 2 Decos (-18) and three Nimble G (+15) leave 3 of 15 slots free.
   The fill used to read the met Evasion as exactly 10 and paid for the 3 extra points with a fourth Nimble G (2 free);
   a want an automatic skill meets was read the same way, so sets that lean on one were missed (the "4 skills" and "5
   skills" lists with weapon slots: best defence 1946 and 1934 before, 2122 and 2100 now) ---- */
console.log("surplus of a wanted skill");
(function () {
  const ev = R.treeOf(skill("Evasion+1")), hp = R.treeOf(skill("Health+50"));
  function pts(p, t) { let v = 0; p.skills.forEach(function (pr) { if (pr[0] === t) v += pr[1]; }); return v; }
  const ok = function (p) { return p.obtainable && (p.flags & 1) && (p.flags & 4) && !p.sp && R.slotsAt(p.row, p.maxLevel) === 3 && !pts(p, hp); };
  const evAt = { head: 8, chest: 5, arms: 0, waist: 0, legs: 0 }, fixed = {};
  SLOTS.forEach(function (s) {
    const p = D.pieces[s].filter(ok).filter(function (x) {
      return pts(x, ev) === evAt[s] && x.skills.every(function (pr) { return pr[0] === ev || pr[1] >= 0; });
    }).sort(function (a, b) { return a.id - b.id; })[0];
    fixed[s] = p.id;
  });
  const res = run("five kept pieces with 3 Evasion over the need: Health+50, Evasion+1",
                  { wanted: wanted(["Health+50", "Evasion+1"]), weaponClass: ls, gender: "male", hunterType: "blade", fixed: fixed, maxResults: 3 });
  check(res.results.length && res.results[0].freeSlots === 3, "the surplus Evasion pays for part of the Health 2 Decos: 3 free slots (got " +
        (res.results[0] && res.results[0].freeSlots) + ")");
})();

/* ---- SP decorations (hvmhfz_re part 404) ---- */
console.log("SP decorations");
check(SP_DECO.size === 130 && SP_PIECE.size === 903, "130 SP decorations and 903 SP pieces in the data (got " + SP_DECO.size + ", " + SP_PIECE.size + ")");
// per slot the best-defence obtainable SP piece a male blademaster wears with a slot, and a non-SP one of its
// rarity with one slot
const spKeep = {}, nonKeep = {};
SLOTS.forEach(function (slot) {
  const ok = function (p) { return p.obtainable && (p.flags & 1) && (p.flags & 4) && R.slotsAt(p.row, p.maxLevel) >= 1; };
  const byDef = function (a, b) { return b.defence - a.defence || a.id - b.id; };
  const sp = D.pieces[slot].filter(function (p) { return SP_PIECE.has(slot + ":" + p.id) && ok(p); }).sort(byDef)[0];
  const non = D.pieces[slot].filter(function (p) {
    return !SP_PIECE.has(slot + ":" + p.id) && ok(p) && R.slotsAt(p.row, p.maxLevel) === 1 && p.rarity === sp.rarity;
  }).sort(byDef)[0];
  spKeep[slot] = sp.id;
  nonKeep[slot] = non.id;
});
function usesSp(r) { return r.set.armour.some(function (a) { return a[3].some(function (d) { return SP_DECO.has(d); }); }); }
const spQ = { wanted: wanted(["Health+50"]), weaponClass: ls, gender: "male", hunterType: "blade" };
const allSp = run("five kept SP pieces: Health+50", Object.assign({}, spQ, { fixed: spKeep }));
check(allSp.results.length > 0 && allSp.results.every(usesSp), "five SP pieces reach Health+50 with an SP decoration");
const noSp = run("five kept non-SP pieces: Health+50", Object.assign({}, spQ, { fixed: nonKeep }), { empty: true });
check(!noSp.results.length && !noSp.truncated && !noSp.stats.timedOut, "five non-SP pieces: no set, and the search tried every set");
const mixedKeep = { head: nonKeep.head, chest: nonKeep.chest, arms: spKeep.arms, waist: spKeep.waist, legs: spKeep.legs };
const mixed = run("two non-SP and three SP pieces kept: Health+50, Evasion+2",
                  Object.assign({}, spQ, { fixed: mixedKeep, wanted: wanted(["Health+50", "Evasion+2"]) }));
check(mixed.results.some(usesSp), "the mixed set uses SP decorations (only in its SP pieces: every result is checked for that)");
console.log("  results checked for SP decorations outside SP pieces: " + spChecked);

/* ---- the Web Worker in a browser ---- */
function serve() {
  const types = { ".txt": "text/plain", ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css" };
  const srv = http.createServer(function (req, res) {
    const p = decodeURIComponent(req.url.split("?")[0].split("#")[0]);
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(function (resolve) { srv.listen(0, "127.0.0.1", function () { resolve(srv); }); });
}

async function browser(chromium) {
  console.log("browser worker");
  const srv = await serve();
  const base = "http://127.0.0.1:" + srv.address().port;
  const b = await chromium.launch();
  try {
    const pg = await b.newPage();
    const errors = [];
    pg.on("pageerror", function (e) { errors.push(e.message); });
    await pg.goto(base + "/robots.txt");
    const q = COMMON[2][1];
    const got = await pg.evaluate(function (args) {
      return new Promise(function (resolve) {
        const w = new Worker("/js/armor-search-worker.js");
        const log = [];
        const t0 = performance.now();
        let phase = "cancel";
        w.onerror = function (e) { resolve({ error: e.message }); };
        w.onmessage = function (e) {
          const m = e.data;
          log.push({ type: m.type, phase: phase, done: m.done, total: m.total,
                     n: m.result && m.result.results ? m.result.results.length : 0, partial: !!(m.result && m.result.partial) });
          if (m.type !== "done") return;
          if (phase === "first") {
            phase = "second";
            const ms = performance.now() - t0;
            const first = m.result;
            // cancel: a search cancelled at once sends nothing; the next one answers
            phase = "cancelled";
            w.postMessage({ type: "search", query: args.slow });
            w.postMessage({ type: "cancel" });
            setTimeout(function () {
              phase = "after";
              w.postMessage({ type: "search", query: args.q });
              w.onmessage = function (e2) {
                log.push({ type: e2.data.type, phase: phase });
                if (e2.data.type === "done") resolve({ first: first, ms: ms, log: log, after: e2.data.result.results.length });
              };
            }, 1500);
          }
        };
        phase = "first";
        w.postMessage({ type: "search", query: args.q });
      });
    }, { q: q, slow: Object.assign({}, hard, { timeLimitMs: 1000 }) });
    check(!got.error, "worker: " + got.error);
    if (!got.error) {
      const out = got.first;
      check(!out.stats.error, "worker: " + out.stats.error);
      check(out.results.length > 0 && !out.truncated, "worker: the 5 skill search has results");
      out.results.forEach(function (res, i) {
        const pr = problemsOf(res, q, out.stats.wanted);
        if (pr.length) check(false, "worker result " + i + ": " + pr.slice(0, 3).join("; "));
      });
      check(got.ms <= BROWSER_BUDGET_MS, "worker: data and search took " + Math.round(got.ms) + " ms (budget " + BROWSER_BUDGET_MS + ")");
      check(got.log.some(function (l) { return l.type === "progress" && l.done <= l.total; }), "worker: sends progress");
      // the sets so far: from 0.6 s into a search, at most once a second while the list changes
      const parts = got.log.filter(function (l) { return l.type === "partial" && l.phase === "first"; });
      check(parts.every(function (l) { return l.n > 0 && l.partial; }), "worker: the sets so far are marked partial, with sets");
      console.log("  worker: " + parts.length + " lists of the sets so far before the answer");
      check(!got.log.some(function (l) { return l.phase === "cancelled" && l.type === "done"; }), "worker: a cancelled search sends no answer");
      check(got.after > 0, "worker: the search after a cancel answers");
      console.log("  worker: " + out.results.length + " results, " + Math.round(got.ms) + " ms with the data load");
    }
    const bad = await pg.evaluate(function () {
      return new Promise(function (resolve) {
        const w = new Worker("/js/armor-search-worker.js");
        w.onmessage = function (e) { if (e.data.type === "done") resolve(e.data.result); };
        w.postMessage({ type: "search", query: { wanted: [{ skill: 79 }], weaponClass: 7, weaponId: 99999999 } });
      });
    });
    check(bad.results.length === 0 && /Unknown weapon/.test(bad.stats.error || ""), "worker: a bad query answers done with stats.error");
    check(errors.length === 0, "worker: no page errors: " + errors.join("; "));
  } finally {
    await b.close();
    srv.close();
  }
}

let chromium;
try { chromium = require("playwright").chromium; } catch (e) { console.log("needs playwright (NODE_PATH=/root/work/pw-tools/node_modules)"); process.exit(2); }
browser(chromium).then(function () {
  check(cuffUse.sets > 0 && cuffUse.size[0] > 0 && cuffUse.size[2] > 0, "results use Hiden and size-2 cuffs within the 2 " +
        "cuff points: " + JSON.stringify(cuffUse));
  console.log("  cuffs in results: " + JSON.stringify(cuffUse));
  console.log(failed ? failed + " check(s) failed" : "armor search OK");
  process.exit(failed ? 1 : 0);
}, function (e) { console.log("FAIL " + (e && e.stack || e)); process.exit(1); });
