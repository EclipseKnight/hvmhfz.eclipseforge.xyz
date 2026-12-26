#!/usr/bin/env node
/* Proves the Set builder's skill search (js/armor-search.js) on the players' own lists (Discord bug thread "Possible
   set in set searcher got no results", 18-20 Dec 2026), with an independent brute force, monotonicity and
   known-good sets:

   1. Reduced worlds: for each reported list (Powerghost's 13 and 14 skills, Fred's 14 with five kept Zenith pieces,
      smaller lists with weapon slots, gear tiers and decoration sources), the engine is run on the full data; the
      pieces, decorations and cuffs of its sets plus random decoys (pieces with the wanted trees, other decorations
      and cuffs, a Zenith cuff) make a small world. On that world the engine and a brute force (every piece
      combination, every decoration multiset and cuff choice, judged by the page's calculator ArmorCalc.compute,
      which follows the game's own skill limit) must give the same top list (defence / free slots), and each engine
      result the brute force's numbers for its pieces. The brute force shares no code with the engine but the
      calculator (the game's rules) and the data.
   2. Monotonicity: in every world, leaving out one wanted skill never loses a set (the top list without it is at
      least as good, place by place), more weapon slots never lose one, and every gear tier on never loses one; on
      the full data, the reported lists in pairs (13 vs 14 vs 15 skills: Powerghost saw Thunder Clad alone give
      fewer sets than Thunder Clad + Vampirism on 18 Dec).
   3. Known-good sets: the community sets (a frozen copy in this file: the site's /api/public/armor-sets, 20 Dec
      2026): their own skills searched with their weapon kept must give a set at least as good as theirs.
   4. Long lists (22 Dec 2026): Fred's 18 skills, community set 1's 21 and the Lance list end complete (no set
      unsettled), each result confirmed by the calculator, and every set the skill limit refused at first that the
      limit fill settles is settled the same by the checked fill (the calculator in the loop) where that one ends; on
      five lists the engine before (REF_ENGINE, read from git) finishes, its top list and this engine's are the same.
      The worlds include Fred's 18 (brute force).

     node dev/check-armor-search-proof.js [worlds|lists|long]   (worlds in two halves, CASE=0,1,2,3,4,5 and
                                                                 CASE=6,7,8,9,10,11,12,13,14: 9 + 12 minutes; lists 1, long
                                                                 4 minutes on the dev VM; default all)
     CASE=0,3 node dev/check-armor-search-proof.js worlds   (some worlds only; VERBOSE=1 for timings)

   Exit code 0 = all as expected. */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const Calc = require(path.join(ROOT, "js/armor-calc.js"));
const Rules = require(path.join(ROOT, "js/armor-rules.js"));
const Search = require(path.join(ROOT, "js/armor-search.js"));
function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); }
let failed = 0, checks = 0;
function check(ok, msg) { checks++; if (!ok) { failed++; console.log("FAIL " + msg); } }

const SLOTS = Calc.SLOTS;
// the reference engine of the long lists (part 4): the commit before the 22 Dec long-list work
const REF_ENGINE = "011a26da83";
const rulesJson = readJson("data/armor/rules.json"), index = readJson("data/armor/index.json");
const weaponTypes = readJson("data/weapons/index.json");
const decoSources = readJson("data/armor/deco-sources.json");
const files = {};
SLOTS.forEach(function (s) { files[s] = readJson("data/armor/" + s + ".json"); });
const weaponFiles = {};
// community set 1 (frozen from https://api.hvmhfz.eclipseforge.xyz/api/public/armor-sets, 20 Dec 2026): 21 skills
const ROAD_COMFORT = { v: 1, data: "v1.29", cuffs: [16252, 15639], weapon: [11, 17147, [], []],
  armour: [["head", 13513, 1, [13676, 13676, 13676]], ["chest", 13179, 7, [15074, 15074, 15074]], ["arms", 12096, 7, [15074, 15074, 15832]],
           ["waist", 13425, 7, [15832, 15857, 15857]], ["legs", 11534, 7, [15864, 15864, 15864]]] };
function weaponsOf(cls) {
  if (!weaponFiles[cls]) weaponFiles[cls] = readJson("data/weapons/" + weaponTypes.types.find(function (t) { return t["class"] === cls; }).slug + ".json");
  return weaponFiles[cls];
}
const FULL = { rules: rulesJson, index: index, pieces: files, weaponTypes: weaponTypes, weapons: { 3: weaponsOf(3), 7: weaponsOf(7) }, decoSources: decoSources };
Search.setData(FULL);
const R = Search.data().R;
const fullD = Search.data();

let seed = 20261220;
function rand(n) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >>> 12) % n; }
function pick(list) { return list[rand(list.length)]; }

function skill(name) {
  const k = Object.keys(R.raw.skills).find(function (id) { return R.raw.skills[id].name === name; });
  if (!k) throw new Error("no skill " + name);
  return Number(k);
}
function zen(name) {
  const k = Object.keys(R.raw.zenith.skills).find(function (id) { return R.raw.zenith.skills[id].name === name; });
  if (!k) throw new Error("no Zenith skill " + name);
  return { zenith: Number(k), level: R.raw.zenith.skills[k].points };
}
function w(name, pts) { return { skill: skill(name), level: pts }; }
const BASE13 = [zen("Skill Slots Up+3"), zen("Earplugs Up+1"), zen("Quake Res Up+1"), w("Abnormality", 15), w("Crit Conversion", 10),
  w("Drawing Arts+2", 15), w("Sword God+2", 20), w("Rush", 10), w("Issen+1", 10), w("Strong Attack+4", 30), w("Unaffected+3", 20),
  w("Ceaseless", 10), w("Furious", 10)];
const VAMP = w("Vampirism+1", 10), CLAD = w("Thunder Clad", 10);
// Fred's 18 skills (feature thread, IMG_0594, 20 Dec 2026; docs/set-builder-open-items-2026-12-22.md A1)
const FRED18 = ["Abnormality", "Ceaseless", "Crit Conversion", "Drawing Arts+2", "Furious", "Rush", "Stylish Assault", "Skilled",
  "Sword God+2", "Strong Attack+4", "Point Breakthrough", "Vampirism+1", "Unaffected+3", "Issen+1"].map(function (n) { return { skill: skill(n) }; })
  .concat([zen("Skill Slots Up+2"), zen("Wind Res Up+1"), zen("Quake Res Up+1"), zen("Earplugs Up+1")]);
// Fred's kept pieces (IMG_0586): Skill Slots Up from head, arms, legs; Earplugs Up from the chest; Quake Res Up from
// the waist. His own pieces are not known: the strongest obtainable ones with those Zenith skills stand in.
function keptFred() {
  const want = { head: 1, chest: 17, arms: 1, waist: 24, legs: 1 }, fixed = {};
  Object.keys(want).forEach(function (slot) {
    fixed[slot] = fullD.pieces[slot].filter(function (p) { return p.obtainable && p.zenith === want[slot]; })
      .sort(function (a, b) { return R.defenceAt(b.row, b.maxLevel) - R.defenceAt(a.row, a.maxLevel) || a.id - b.id; })[0].id;
  });
  return fixed;
}

/* ---- the judge: does a calculated set meet a want (the page's rule, js/set-builder-find.js met) ---- */
function positivePoints(tree, sk) {
  const t = R.tree(tree);
  const l = t && t.levels.filter(function (x) { return x[1] === sk && x[0] > 0; })[0];
  return l ? l[0] : 0;
}
function meets(c, want, cls) {
  if (want.zenith) {
    const Z = R.raw.zenith, zs = Z.skills[want.zenith], row = Z.groups[zs.group];
    const at = Math.max(row.indexOf(want.zenith), want.need - 1);
    return c.zenith.some(function (z) { return z.lit && Z.skills[z.id] && Z.skills[z.id].group === zs.group && row.indexOf(z.id) >= at; });
  }
  return c.active.some(function (s) {
    if (s.dropped || !s.works || s.negative || s.tree !== want.tree) return false;
    if (cls >= 0 && R.noEffect(s.skill, cls)) return false;
    return s.from === "points" ? s.total >= want.need : positivePoints(s.tree, s.skill) >= want.need;
  });
}
/** The engine's reading of a query's wants, for the brute force: [{tree, need} | {zenith, need}], implicit ones too. */
function wantsOf(query) {
  const st = Search.search(Object.assign({}, query, { maxResults: 1, timeLimitMs: 50 })).stats;
  return st.wanted.map(function (x) { return x.zenith ? { zenith: x.zenith, need: x.need } : { tree: x.tree, need: x.need, implicit: x.implicit }; });
}

/* ---- a small world from a query on the full data ---- */
function makeWorld(name, query, opts) {
  opts = opts || {};
  Search.setData(FULL);
  const D = Search.data();
  const found = Search.search(Object.assign({}, query, { maxResults: opts.seedResults || 12 }));
  const wants = wantsOf(query);
  const trees = wants.filter(function (x) { return x.tree; }).map(function (x) { return x.tree; });
  const zgroups = wants.filter(function (x) { return x.zenith; }).map(function (x) { return R.raw.zenith.skills[x.zenith].group; });
  const gives = function (skills, zenith) {
    return (skills || []).some(function (p) { return trees.indexOf(p[0]) >= 0 && p[1] > 0; }) ||
      (zenith && zgroups.indexOf((R.raw.zenith.skills[zenith] || {}).group) >= 0);
  };
  const pieces = {}, pick2 = {};
  SLOTS.forEach(function (s) { pieces[s] = []; pick2[s] = new Set(); });
  found.results.forEach(function (r) {
    r.set.armour.forEach(function (a) { if (a[1] && pick2[a[0]].size < (opts.fromResults || 2)) pick2[a[0]].add(a[1]); });
  });
  const fixed = query.fixed || {};
  SLOTS.forEach(function (s) {
    if (fixed[s]) { pieces[s] = [fixed[s]]; return; }
    const ids = Array.from(pick2[s]);
    // decoys: allowed pieces with points in a wanted tree or a wanted Zenith skill
    const pool = D.pieces[s].filter(function (p) {
      return p.obtainable && (p.flags & 3) === 3 && gives(p.skills, p.zenith) && (!query.tiers || query.tiers.indexOf(p.tier) >= 0);
    });
    for (let k = 0; k < (opts.decoys || 2) && pool.length; k++) { const p = pick(pool); if (ids.indexOf(p.id) < 0) ids.push(p.id); }
    if (!ids.length) ids.push(pick(D.pieces[s].filter(function (p) { return p.obtainable && (p.flags & 3) === 3; })).id);
    pieces[s] = ids;
  });
  // decorations and cuffs: the results' (a few) plus decoys that give a wanted tree, an SP one and a Zenith cuff
  const decos = new Set(), cuffs = new Set();
  found.results.forEach(function (r) {
    r.set.armour.forEach(function (a) { a[3].forEach(function (d) { decos.add(d); }); });
    r.set.weapon[3].forEach(function (d) { decos.add(d); });
    r.set.cuffs.forEach(function (c) { cuffs.add(c); });
  });
  const maxDecos = opts.maxDecos || 9;
  let decoList = Array.from(decos).slice(0, maxDecos);
  const pool = D.decos.filter(function (it) { return it.obtainable && gives(it.skills, it.kind === "c" ? it.zenith : 0); });
  const plain = pool.filter(function (it) { return it.kind === "d" && it.slots >= 1 && it.slots <= 3; });
  for (let k = 0; k < (opts.decoDecoys || 2) && plain.length; k++) { const it = pick(plain); if (decoList.indexOf(it.item) < 0) decoList.push(it.item); }
  const sp = plain.filter(function (it) { return it.sp; });
  if (sp.length && opts.sp !== false) { const it = pick(sp); if (decoList.indexOf(it.item) < 0) decoList.push(it.item); }
  let cuffList = Array.from(cuffs).slice(0, opts.maxCuffs || 3);
  const cpool = pool.filter(function (it) { return it.kind === "c"; });
  const zc = cpool.filter(function (it) { return it.zenith; });
  if (zc.length) { const it = pick(zc); if (cuffList.indexOf(it.item) < 0) cuffList.push(it.item); }
  if (cpool.length && opts.cuffDecoy !== false) { const it = pick(cpool); if (cuffList.indexOf(it.item) < 0) cuffList.push(it.item); }
  const keepItems = new Set(decoList.concat(cuffList));
  const worldPieces = {};
  SLOTS.forEach(function (s) {
    const F = {};
    files[s].fields.forEach(function (n, i) { F[n] = i; });
    worldPieces[s] = { fields: files[s].fields, pieces: files[s].pieces.filter(function (r) { return pieces[s].indexOf(r[F.id]) >= 0; }) };
  });
  const idx = Object.assign({}, index, { decorations: index.decorations.filter(function (d) { return keepItems.has(d[0]); }), armourSigils: [] });
  return { name: name, query: query, wants: wants, pieces: worldPieces, index: idx, src: Object.assign({}, FULL, { pieces: worldPieces, index: idx }),
           sizes: SLOTS.map(function (s) { return pieces[s].length; }).join("x") + " pieces, " + decoList.length + " decorations, " + cuffList.length + " cuffs" };
}

/* ---- the brute force ---- */
function brute(world, query) {
  Search.setData(world.src);
  const D = Search.data();
  const cls = query.weaponClass === undefined || query.weaponClass === null ? -1 : query.weaponClass;
  const weapon = query.weaponId ? D.weapons[cls][query.weaponId] : null;
  const ws = weapon ? (weapon.tower ? 0 : weapon.slots) : (query.weaponSlots || 0);
  const ctx = { rules: R, gender: query.gender || "", anyWeaponSlots: weapon ? 0 : ws,
                piece: function (s, id) { return D.byId[s][id] || null; },
                weapon: function (c, id) { return (D.weapons[c] || {})[id] || null; },
                item: function (id) { return D.items[id] || null; } };
  const ex = {};
  (query.excludeSources || []).forEach(function (t) { ex[t] = true; });
  // gear tiers before G Rank only: the decorations and cuffs of deco-sources.json "hr" up to the highest tier's band
  const TOP = { low: 2, high: 4, hr5: 5, hr6: 7 };
  let may = null;
  if (query.tiers && query.tiers.every(function (t) { return TOP[t]; })) {
    const top = Math.max.apply(null, query.tiers.map(function (t) { return TOP[t]; }));
    may = new Set([].concat(...Object.keys(decoSources.hr).filter(function (b) { return Number(b) <= top; }).map(function (b) { return decoSources.hr[b]; })));
  }
  const usable = function (it) { return it.obtainable && (!may || may.has(it.item)) && !(it.sources || []).some(function (t) { return ex[t]; }); };
  const decos = D.decos.filter(function (it) { return it.kind === "d" && it.slots >= 1 && it.slots <= 3 && usable(it); });
  const cuffs = D.decos.filter(function (it) { return it.kind === "c" && usable(it); });
  const cuffSets = [[]];
  cuffs.forEach(function (a, i) { cuffSets.push([a]); cuffs.slice(i + 1).forEach(function (b) { cuffSets.push([a, b]); }); });
  const wants = world.wants;
  // the cut and the points test use the wanted normal skills only: a Zenith skill's required tree (implicit) may be
  // lit another way (a skill that includes one of its skills), so the calculator alone judges it
  const normal = wants.map(function (x, i) { return x.tree && !x.implicit ? i : -1; }).filter(function (i) { return i >= 0; });
  const ptsOf = function (skills, tree) { let v = 0; (skills || []).forEach(function (p) { if (p[0] === tree) v += p[1]; }); return v; };
  const lists = SLOTS.map(function (s) {
    if (query.fixed && query.fixed[s]) return [D.byId[s][query.fixed[s]]];
    return D.pieces[s].filter(function (p) {
      return p.obtainable && R.canWear(p.flags, query.gender || "") && (!query.tiers || query.tiers.indexOf(p.tier) >= 0);
    });
  });
  const out = {};
  let calcs = 0;
  const combo = [];
  (function walk(d) {
    if (d < 5) { for (let i = 0; i < lists[d].length; i++) { combo[d] = lists[d][i]; walk(d + 1); } return; }
    const bins = combo.map(function (p, k) { return { owner: k, cap: R.slotsAt(p.row, p.maxLevel), sp: !!p.sp }; });
    if (ws) bins.push({ owner: "weapon", cap: ws, sp: false });
    const capacity = bins.reduce(function (a, b) { return a + b.cap; }, 0);
    const base = normal.map(function (i) {
      let v = 0;
      combo.forEach(function (p) { v += ptsOf(p.skills, wants[i].tree); });
      (query.fixedCuffs || []).forEach(function (id) { v += ptsOf(D.items[id].skills, wants[i].tree); });
      return v;
    });
    // per tree and from deco k on: the most points per slot the rest can add (for the cut)
    const ratio = normal.map(function (i) {
      const r = new Array(decos.length + 1).fill(0);
      for (let k = decos.length - 1; k >= 0; k--) r[k] = Math.max(r[k + 1], ptsOf(decos[k].skills, wants[i].tree) / decos[k].slots);
      return r;
    });
    const cuffMax = normal.map(function (i) {
      let m = 0;
      cuffSets.forEach(function (cs) { let v = 0; cs.forEach(function (c) { v += ptsOf(c.skills, wants[i].tree); }); m = Math.max(m, v); });
      return m;
    });
    let best = null;
    const cnt = new Array(decos.length).fill(0);
    function place() {   // decorations into the bins; SP ones only in SP pieces
      const items = [];
      decos.forEach(function (it, k) { for (let n = 0; n < cnt[k]; n++) items.push(it); });
      items.sort(function (a, b) { return (b.sp ? 1 : 0) - (a.sp ? 1 : 0) || b.slots - a.slots; });
      const room = bins.map(function (b) { return b.cap; }), put = [];
      function go(k) {
        if (k === items.length) return true;
        for (let i = 0; i < bins.length; i++) {
          if (room[i] < items[k].slots || (items[k].sp && !bins[i].sp)) continue;
          room[i] -= items[k].slots; put[k] = i;
          if (go(k + 1)) return true;
          room[i] += items[k].slots;
        }
        return false;
      }
      if (!go(0)) return null;
      const by = bins.map(function () { return []; });
      items.forEach(function (it, k) { by[put[k]].push(it.item); });
      return by;
    }
    // iterative deepening on the slots used: the first budget U with a valid fill using exactly U slots gives the
    // most free slots (every fill with fewer slots was judged at a smaller U)
    let U;
    function multis(k, used, sum) {
      if (used > U) return;
      // cut: a wanted tree the rest cannot reach (points per slot times the budget left, plus the best cuffs)
      for (let j = 0; j < normal.length; j++) {
        if (base[j] + sum[j] + Math.floor(ratio[j][k] * (U - used) + 1e-9) + cuffMax[j] < wants[normal[j]].need) return;
      }
      if (k === decos.length) {
        if (used !== U) return;
        let by;
        for (let c = 0; c < cuffSets.length; c++) {
          const cs = cuffSets[c];
          if (!normal.every(function (i2, j) {
            let v = base[j] + sum[j];
            cs.forEach(function (it) { v += ptsOf(it.skills, wants[i2].tree); });
            return v >= wants[i2].need;
          })) continue;
          if (by === undefined) by = place();
          if (!by) return;
          const set = { v: Calc.VERSION, data: "", weapon: [cls, weapon ? weapon.id : 0, [], ws ? by[bins.length - 1] : []],
                        armour: SLOTS.map(function (s, j) { return [s, combo[j].id, combo[j].maxLevel, by[j]]; }),
                        cuffs: (query.fixedCuffs || []).concat(cs.map(function (it) { return it.item; })) };
          calcs++;
          const r = Calc.compute(set, ctx);
          if (r.problems.length) continue;
          if (!wants.every(function (x) { return x.implicit || meets(r, x, cls); })) continue;
          best = { free: capacity - used, defence: r.defence.total };
          return;
        }
        return;
      }
      const it = decos[k];
      for (let n = Math.floor((U - used) / it.slots); n >= 0 && !best; n--) {
        cnt[k] = n;
        const s2 = sum.slice();
        for (let j = 0; j < normal.length; j++) s2[j] += n * ptsOf(it.skills, wants[normal[j]].tree);
        multis(k + 1, used + n * it.slots, s2);
      }
      cnt[k] = 0;
    }
    for (U = 0; U <= capacity && !best; U++) multis(0, 0, new Array(normal.length).fill(0));
    if (best) out[combo.map(function (p) { return p.id; }).join(",")] = best;
  })(0);
  return { all: out, calcs: calcs };
}

function topList(list) { return list.map(function (x) { return x.defence + "/" + x.free; }); }
function dominates(better, worse) {   // place by place, (defence, free) of better >= worse's; at least as many
  if (better.length < worse.length) return false;
  for (let i = 0; i < worse.length; i++) {
    const a = better[i], b = worse[i];
    if (a.defence < b.defence || (a.defence === b.defence && a.free < b.free)) return false;
  }
  return true;
}
function engineTop(query, src) {
  if (src) Search.setData(src);
  const res = Search.search(query);
  return { res: res, met: res.results.filter(function (r) { return r.met; }).map(function (r) {
    return { defence: r.defence, free: r.freeSlots, key: r.set.armour.map(function (a) { return a[1]; }).join(","), set: r.set };
  }) };
}

/* ---- 1 and 2: worlds ---- */
const MAX = 6;
const CASES = [
  ["Powerghost 13 (IMG_9072)", { wanted: BASE13, gender: "", hunterType: "any" }, { decoys: 1, maxDecos: 6, decoDecoys: 1, maxCuffs: 2, cuffDecoy: false }],
  ["Powerghost 14 +Vampirism (IMG_9073)", { wanted: BASE13.concat([VAMP]), gender: "", hunterType: "any" }, { decoys: 1, maxDecos: 6, decoDecoys: 1, maxCuffs: 2, cuffDecoy: false }],
  ["Powerghost 14 +Thunder Clad (IMG_9075)", { wanted: BASE13.concat([CLAD]), gender: "", hunterType: "any" }, { decoys: 1, maxDecos: 6, decoDecoys: 1, maxCuffs: 2, cuffDecoy: false }],
  ["Fred 14, five kept Zenith pieces (IMG_0586)", { wanted: BASE13.concat([VAMP]), gender: "", hunterType: "any", fixed: keptFred() }, { maxDecos: 10, decoDecoys: 3 }],
  ["Fred 14, kept pieces, 3 weapon slots", { wanted: BASE13.concat([VAMP]), gender: "", hunterType: "any", fixed: keptFred(), weaponSlots: 3 }, { maxDecos: 10, decoDecoys: 3 }],
  ["Powerghost 13, 2 weapon slots", { wanted: BASE13, gender: "", hunterType: "any", weaponSlots: 2 }, { decoys: 1, maxDecos: 6, decoDecoys: 1, maxCuffs: 2, cuffDecoy: false }],
  ["LS 3 skills, 3 weapon slots", { wanted: [w("Attack Up Large", 20), w("Critical Eye +3", 20), w("Evasion+2", 20)], weaponClass: 7, gender: "male", hunterType: "blade", weaponSlots: 3 }, { decoys: 2 }],
  ["GP only: 4 skills", { wanted: [w("Attack Up Large", 20), w("Critical Eye +3", 20), w("Evasion+2", 20), w("Sword God+2", 20)], gender: "", hunterType: "any", tiers: ["gp"], weaponSlots: 1 }, { decoys: 2 }],
  ["Z only: Skill Slots Up+2 and 3 skills", { wanted: [zen("Skill Slots Up+2"), w("Attack Up Large", 20), w("Issen+1", 10), w("Furious", 10)], gender: "", hunterType: "any", tiers: ["z"] }, { decoys: 2 }],
  ["no Raviente or Festival decorations: 5 skills", { wanted: [w("Attack Up Large", 20), w("Critical Eye +3", 20), w("Evasion+2", 20), w("Sword God+2", 20), w("Strong Attack+4", 30)], gender: "", hunterType: "any", excludeSources: ["raviente", "festival"], weaponSlots: 3 }, { decoys: 2 }],
  ["HR5 tier only: 6 skills", { wanted: [w("Sword God+2", 20), w("Strong Attack+4", 30), w("Issen+1", 10), w("Drawing Arts+2", 15), w("Unaffected+3", 20), w("Abnormality", 15)], gender: "", hunterType: "any", tiers: ["hr5"], weaponSlots: 3 }, { decoys: 2, maxDecos: 6 }],
  ["Fred 18 (IMG_0594), 3 weapon slots", { wanted: FRED18, gender: "", hunterType: "any", weaponSlots: 3 }, { decoys: 1, maxDecos: 8, decoDecoys: 1, maxCuffs: 3, cuffDecoy: false }],
  ["Lance 12 skills with a kept Zenith weapon", { wanted: [zen("Skill Slots Up+2"), w("Reflect+1", 10), w("Guard+2", 20), w("Auto-Guard", 10), w("Sword God+1", 10), w("Issen+1", 10), w("Abnormality", 10), w("Strong Attack+3", 25)], weaponClass: 3, weaponId: 17541, gender: "", hunterType: "any" }, { decoys: 1, maxDecos: 8 }],
  ["Low tier: 3 skills", { wanted: [w("Attack Up Large", 20), w("Critical Eye +3", 20), w("Evasion+2", 20)], gender: "", hunterType: "any", tiers: ["low"], weaponSlots: 3 }, { decoys: 2, decoDecoys: 4 }],
  ["High, HR5 and HR6 tiers: 4 skills", { wanted: [w("Attack Up Large", 20), w("Critical Eye +3", 20), w("Evasion+2", 20), w("Guard+1", 10)], gender: "", hunterType: "any", tiers: ["high", "hr5", "hr6"], weaponSlots: 3 }, { decoys: 2, decoDecoys: 4 }]
];
const part = process.argv[2] || "all";   // worlds | lists (the full data: reported lists and known sets) | known | long | all
const quick = part === "worlds" || part === "quick" || part === "long";
if (part !== "lists" && part !== "known" && part !== "long") console.log("worlds: engine against brute force (top " + MAX + "), then monotonicity");
let compared = 0, worldsNone = 0;
const only = process.env.CASE ? process.env.CASE.split(",").map(Number) : null;
CASES.forEach(function (c, ci) {
  if (only && only.indexOf(ci) < 0) return;
  if (part === "lists" || part === "known" || part === "long") return;
  const t0 = Date.now();
  const world = makeWorld(c[0], c[1], c[2]);
  const q = Object.assign({}, c[1], { maxResults: MAX });
  const eng = engineTop(q, world.src);
  const tE = Date.now() - t0;
  if (process.env.VERBOSE) console.log("  (" + c[0] + ": world and engine " + tE + " ms, " + world.sizes + ")");
  const b = brute(world, q);
  const valid = Object.keys(b.all).map(function (k) { return Object.assign({ key: k }, b.all[k]); })
    .sort(function (x, y) { return y.defence - x.defence || y.free - x.free; });
  const name = c[0] + " [" + world.sizes + "]";
  // the sets the calculator refused with their cheapest fill (the skill limit) and how they were settled
  const sum = function (k) { return (eng.res.stats.passes || []).reduce(function (n, p) { return n + (p[k] || 0); }, 0); };
  console.log("  " + name + ": engine " + eng.met.length + " / brute force " + valid.length + " valid, " + tE + " ms + brute " + (Date.now() - t0 - tE) + " ms (" + b.calcs + " sets judged)" +
              (sum("rejected") ? "; " + sum("rejected") + " refused at first, " + sum("limitFills") + " limit fills" : ""));
  check(eng.res.stats.complete, name + ": the engine finished");
  check(!eng.res.stats.invalid, name + ": no result the calculator refuses");
  if (!valid.length) {
    worldsNone++;
    check(!eng.met.length, name + ": no valid set, yet the engine says one meets every skill");
  } else {
    compared++;
    check(eng.met.length === Math.min(MAX, valid.length), name + ": " + eng.met.length + " results, brute force has " + valid.length + " valid sets");
    eng.met.forEach(function (r) {
      const x = b.all[r.key];
      check(x && x.defence === r.defence && x.free === r.free, name + ": result " + r.key + " " + r.defence + "/" + r.free + " vs brute force " + JSON.stringify(x));
    });
    check(topList(eng.met).join(" ") === topList(valid.slice(0, eng.met.length)).join(" "),
          name + ": top list " + topList(eng.met).join(" ") + " vs brute force " + topList(valid.slice(0, MAX)).join(" "));
  }
  // monotonicity in the world: one wanted skill fewer, more weapon slots, every tier
  const all = eng.met;
  q.wanted.forEach(function (x, i) {
    const fewer = engineTop(Object.assign({}, q, { wanted: q.wanted.filter(function (_, j) { return j !== i; }) }), world.src).met;
    check(dominates(fewer, all), name + ": without wanted #" + (i + 1) + " the list is not at least as good (" + topList(fewer).join(" ") + " vs " + topList(all).join(" ") + ")");
  });
  if (!q.weaponId && (q.weaponSlots || 0) < 3) {
    const more = engineTop(Object.assign({}, q, { weaponSlots: 3 }), world.src).met;
    check(dominates(more, all), name + ": 3 weapon slots lose a set (" + topList(more).join(" ") + " vs " + topList(all).join(" ") + ")");
  }
  if (q.tiers || q.excludeSources) {
    const wide = engineTop(Object.assign({}, q, { tiers: null, excludeSources: [] }), world.src).met;
    check(dominates(wide, all), name + ": every tier and source on loses a set");
  }
});
Search.setData(FULL);

if (!quick) {
  /* ---- 2b: the reported lists on the full data, in pairs ---- */
  if (part !== "known") {
  console.log("monotonicity on the full data (the reported lists)");
  const full = {};
  function fullRun(key, wanted) {
    const t0 = Date.now();
    full[key] = engineTop({ wanted: wanted, gender: "", hunterType: "any", maxResults: 50 });
    console.log("  " + key + ": " + full[key].met.length + " sets, best " + (full[key].met[0] ? full[key].met[0].defence + "/" + full[key].met[0].free : "none") +
      ", " + (Date.now() - t0) + " ms, complete " + full[key].res.stats.complete);
  }
  fullRun("13", BASE13);
  fullRun("13+Vampirism", BASE13.concat([VAMP]));
  fullRun("13+Thunder Clad", BASE13.concat([CLAD]));
  fullRun("13+both", BASE13.concat([VAMP, CLAD]));
  [["13", "13+Vampirism"], ["13", "13+Thunder Clad"], ["13+Vampirism", "13+both"], ["13+Thunder Clad", "13+both"]].forEach(function (p) {
    check(full[p[0]].res.stats.complete && full[p[1]].res.stats.complete, p.join(" / ") + ": both complete");
    check(dominates(full[p[0]].met, full[p[1]].met), p[0] + " is not at least as good as " + p[1] + " (" + topList(full[p[0]].met).slice(0, 5).join(" ") +
      " vs " + topList(full[p[1]].met).slice(0, 5).join(" ") + ")");
  });
  check(full["13+Thunder Clad"].met.length >= full["13+both"].met.length, "Thunder Clad alone gives at least as many sets as with Vampirism too");
  }

  /* ---- 3: known-good sets ---- */
  console.log("known-good sets");
  const KNOWN_TOP = 10;
  // the two community sets (frozen from https://api.hvmhfz.eclipseforge.xyz/api/public/armor-sets, 20 Dec 2026; set 2
  // was refused before 20 Dec: Guard Up lit by Fortification+2 counted as a 16th skill). Fred's list with his kept
  // pieces has its known-good set in the worlds above (the brute force finds it without the engine).
  const KNOWN = [
    ["community set 2: Lance Reflect Set (Road Progression)", { v: 1, data: "v1.29", cuffs: [16222], weapon: [3, 17541, [], [11019, 14616]],
      armour: [["head", 14084, 7, [13667, 13666, 13664]], ["chest", 11001, 7, [15537, 15537, 15537]], ["arms", 12956, 7, [15858, 15858, 15858]],
               ["waist", 11214, 7, [14769, 14769, 11483]], ["legs", 12386, 7, [14150, 14150, 14921]]] }],
    ["community set 1: Road Comfort", ROAD_COMFORT]
  ];
  KNOWN.forEach(function (k) {
    const set = Calc.normalize(k[1]);
    const cls = set.weapon[0];
    const fullD = Search.data();
    if (!fullD.weapons[cls]) Search.addWeapons(cls, weaponsOf(cls));
    const ctx = { rules: R, gender: "", piece: function (s, id) { return fullD.byId[s][id] || null; },
                  weapon: function (c, id) { return (fullD.weapons[c] || {})[id] || null; }, item: function (id) { return fullD.items[id] || null; } };
    const c = Calc.compute(set, ctx);
    check(!c.problems.length, k[0] + ": the calculator takes it (" + c.problems.join("; ") + ")");
    // its own working skills (from points, not negative) and lit Zenith skills
    const wanted = [];
    c.active.forEach(function (s) { if (!s.dropped && s.works && !s.negative && s.from === "points") wanted.push({ skill: s.skill, level: s.total >= 10 ? positivePoints(s.tree, s.skill) : 0 }); });
    c.zenith.forEach(function (z) { if (z.lit) wanted.push({ zenith: z.id }); });
    const free = c.pieces.reduce(function (n, p) { return n + (p.piece ? p.slots.value - p.decos.used : 0); }, 0) +
      (c.weaponSlots && !c.weaponSlots.tower ? c.weaponSlots.capacity - c.weaponSlots.used : 0);
    const t0 = Date.now();
    const q = { wanted: wanted, weaponClass: cls, weaponId: set.weapon[1], gender: "", hunterType: "any", maxResults: KNOWN_TOP };
    const eng = engineTop(q);
    const known = { defence: c.defence.total, free: free };
    console.log("  " + k[0] + ": " + wanted.length + " skills, its defence " + known.defence + " free " + free + "; search " + eng.met.length +
      " sets, best " + (eng.met[0] ? eng.met[0].defence + "/" + eng.met[0].free : "none") + ", " + (Date.now() - t0) + " ms");
    // (a long list can leave a few sets unsettled: stats.unsettled, said on the page; the sets found still count)
    if (!eng.res.stats.complete) console.log("    (not complete: " + eng.res.stats.unsettled + " sets unsettled)");
    check(eng.met.length > 0, k[0] + ": the search finds a set with all its skills");
    const worst = eng.met[eng.met.length - 1];
    if (eng.met.length >= KNOWN_TOP) check(worst.defence > known.defence || (worst.defence === known.defence && worst.free >= known.free), k[0] + ": its last set ranks below the known set");
    else check(eng.met.some(function (r) { return r.key === set.armour.map(function (a) { return a[1]; }).join(","); }) ||
               eng.met.some(function (r) { return r.defence > known.defence || (r.defence === known.defence && r.free >= known.free); }),
               k[0] + ": fewer than 50 sets and none at least as good as the known set");
  });
}

/* ---- 4: long lists end complete, and equal a reference ----
   Fred's 18 skills (IMG_0594, 3 weapon slots) and community set 1's own 21 skills (its weapon kept) must end complete:
   every set ruled in or out (stats.complete, no set unsettled), each result confirmed by the calculator. The engine
   before 22 Dec (REF_ENGINE, from git, run without a time limit) is the reference on the lists it finishes: the
   same top list (defence / free slots, place by place). The brute force of the worlds above (the Fred 18 world)
   is the other reference. docs/armor-set-builder.md "Long lists". */
if (part === "long" || part === "all") {
  console.log("long lists: complete, and against the engine of " + REF_ENGINE);
  Search.setData(FULL);
  const D = Search.data();
  if (!D.weapons[11]) Search.addWeapons(11, weaponsOf(11));
  const ctxFor = function (cls, weaponSlots) {
    return { rules: R, gender: "", anyWeaponSlots: weaponSlots || 0, piece: function (s, id) { return D.byId[s][id] || null; },
             weapon: function (c, id) { return (D.weapons[c] || {})[id] || null; }, item: function (id) { return D.items[id] || null; } };
  };
  // crossCheck (query, dev only): each refused set the limit fill settles is settled again by the checked fill (the
  // calculator in the loop, another method): the free slots (or none) must agree wherever it ends within its step cap
  const confirm = function (name, q) {
    const t0 = Date.now(), res = Search.search(Object.assign({ crossCheck: true }, q)), ms = Date.now() - t0, st = res.stats;
    const sum = function (k) { return (st.passes || []).reduce(function (n, p) { return n + (p[k] || 0); }, 0); };
    const unsettled = sum("unsettled"), refused = sum("rejected");
    console.log("  " + name + ": " + res.results.length + " sets, best " + (res.results[0] ? res.results[0].defence + "/" + res.results[0].freeSlots : "none") +
                ", " + ms + " ms with the cross-check, complete " + st.complete + " (" + refused + " refused by the limit at first, " + unsettled +
                " unsettled; limit fill and checked fill agree on " + sum("crossAgree") + ", differ on " + sum("crossDiff") + ", " + sum("crossOpen") + " past the checked fill's cap)");
    check(st.complete === true && !res.truncated && unsettled === 0, name + ": ends complete (" + unsettled + " unsettled)");
    check(sum("crossDiff") === 0, name + ": the limit fill and the checked fill agree (first difference: " + JSON.stringify((st.passes || []).map(function (p) { return p.crossFirst; }).filter(Boolean)[0]) + ")");
    check(!refused || sum("crossAgree") > 0, name + ": the cross-check compared refused sets");
    check(res.results.length === q.maxResults && res.results.every(function (r) { return r.met; }), name + ": " + q.maxResults + " sets with every skill");
    const wants = wantsOf(q), cls = q.weaponClass === undefined ? -1 : q.weaponClass;
    res.results.forEach(function (r, i) {
      const c = Calc.compute(r.set, ctxFor(cls, q.weaponId ? 0 : q.weaponSlots));
      check(!c.problems.length && wants.every(function (x) { return x.implicit || meets(c, x, cls); }),
            name + ": result " + (i + 1) + " confirmed by the calculator (" + c.problems.join("; ") + ")");
    });
    return res;
  };
  confirm("Fred 18 (IMG_0594), 3 weapon slots", { wanted: FRED18, gender: "", hunterType: "any", weaponSlots: 3, maxResults: 50 });
  confirm("Lance: Guard+2, Health+50, Attack Up Large, Razor Sharp +1, 3 weapon slots",
          { wanted: ["Guard+2", "Health+50", "Attack Up Large", "Razor Sharp +1"].map(function (n) { return { skill: skill(n) }; }), weaponClass: 3,
            gender: "", hunterType: "any", weaponSlots: 3, maxResults: 50 });
  (function () {
    const set = Calc.normalize(ROAD_COMFORT), c = Calc.compute(set, ctxFor(11, 0)), wanted = [];
    c.active.forEach(function (x) { if (!x.dropped && x.works && !x.negative && x.from === "points") wanted.push({ skill: x.skill, level: x.total >= 10 ? positivePoints(x.tree, x.skill) : 0 }); });
    c.zenith.forEach(function (z) { if (z.lit) wanted.push({ zenith: z.id }); });
    check(wanted.length === 21, "community set 1 has 21 skills (" + wanted.length + ")");
    confirm("community set 1, its 21 skills, its weapon kept", { wanted: wanted, weaponClass: 11, weaponId: set.weapon[1], gender: "", hunterType: "any", maxResults: 10 });
  })();
  // the reference engine, from git (its own calculator and rules files of that commit, the same data)
  let Old = null;
  try {
    const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "ref-engine-"));
    ["armor-search.js", "armor-calc.js", "armor-rules.js", "armor-owned.js", "armor-rank.js"].forEach(function (f) {
      fs.writeFileSync(path.join(dir, f), require("child_process").execFileSync("git", ["show", REF_ENGINE + ":js/" + f], { cwd: ROOT }));
    });
    Old = require(path.join(dir, "armor-search.js"));
    Old.setData(FULL);
  } catch (err) {
    check(false, "the reference engine " + REF_ENGINE + " loads from git (" + (err && err.message) + ")");
  }
  if (Old) {
    const LS5 = ["Health+50", "Attack Up Very Large", "Razor Sharp +1", "Evasion+1", "Guard+2"].map(function (n) { return { skill: skill(n) }; });
    const REF_LISTS = [
      ["13 (IMG_9072)", { wanted: BASE13 }],
      ["13+Vampirism (IMG_9073)", { wanted: BASE13.concat([VAMP]) }],
      ["15: 13+both (IMG_9074), 3 weapon slots", { wanted: BASE13.concat([VAMP, CLAD]), weaponSlots: 3 }],
      ["LS 5 skills, 3 weapon slots", { wanted: LS5, weaponClass: 7, gender: "male", hunterType: "blade", weaponSlots: 3 }],
      ["Fred 14, kept pieces, 3 weapon slots", { wanted: BASE13.concat([VAMP]), fixed: keptFred(), weaponSlots: 3 }]
    ];
    REF_LISTS.forEach(function (l) {
      const q = Object.assign({ gender: "", hunterType: "any", maxResults: 50 }, l[1]);
      const t0 = Date.now(), a = Old.search(q), t1 = Date.now(), b = Search.search(q), t2 = Date.now();
      const top = function (res) { return res.results.map(function (r) { return r.defence + "/" + r.freeSlots + (r.met ? "" : "-"); }).join(" "); };
      console.log("  " + l[0] + ": reference " + (t1 - t0) + " ms, complete " + a.stats.complete + "; this engine " + (t2 - t1) + " ms, complete " + b.stats.complete);
      check(b.stats.complete, l[0] + ": this engine ends complete");
      if (!a.stats.complete) { console.log("    (the reference does not finish this list: not compared)"); return; }
      check(top(a) === top(b), l[0] + ": the same top list as the reference (" + top(b).slice(0, 80) + " vs " + top(a).slice(0, 80) + ")");
    });
  }
}

console.log((failed ? "FAILED " + failed + " of " + checks : "search proof OK (" + checks + " checks)") + ": " + CASES.length + " worlds, " + compared +
  " compared with brute force, " + worldsNone + " with no valid set");
process.exit(failed ? 1 : 0);
