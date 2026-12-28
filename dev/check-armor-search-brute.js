#!/usr/bin/env node
/* Proves the Set builder's skill search (js/armor-search.js) exhaustive on small cases: small worlds cut from the
   real data (a few pieces per slot, SP pieces among them, a few decorations with an SP one, a few cuffs), searched
   by the engine and by brute force, which tries every piece combination with every decoration and cuff fill and
   lets the page's calculator (ArmorCalc.compute) say which sets give every wanted skill.

   For each case: the engine finishes (stats.complete); each of its results is a valid set with the defence and
   free slots brute force finds for that piece combination (its most free slots); its (defence, free slots) list,
   best first, is the brute-force top N (N = maxResults: so no better set is missed, whichever tied set the engine
   lists); when no set gives every skill, the engine says so only after the whole search (relaxed results).
   Also: no result puts an SP decoration in a piece that is not SP (hvmhfz_re part 404).
   With "levels": worlds of HR pieces whose level-ups need made-up ranks, searched with levels "rank" (an HR999
   hunter); the brute force has each piece at the last level before one that needs G Rank or an unknown material.

     node dev/check-armor-search-brute.js [cases] [levels]   (default 12 cases, top 20 / 3 / 1 in turn; a few minutes)

   Exit code 0 = all as expected. */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const Calc = require(path.join(ROOT, "js/armor-calc.js"));
const Rules = require(path.join(ROOT, "js/armor-rules.js"));
const Search = require(path.join(ROOT, "js/armor-search.js"));
const Rank = require(path.join(ROOT, "js/armor-rank.js"));
function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); }
let failed = 0;
function check(ok, msg) { if (!ok) { failed++; console.log("FAIL " + msg); } }

const SLOTS = Calc.SLOTS;
const rulesJson = readJson("data/armor/rules.json"), index = readJson("data/armor/index.json");
const R = Rules.make(rulesJson);
const files = {};
SLOTS.forEach(function (s) { files[s] = readJson("data/armor/" + s + ".json"); });
const F = {};
files.head.fields.forEach(function (n, i) { F[n] = i; });
const spDeco = new Set(index.spDecorations);

const LEVELS = process.argv[3] === "levels";
let seed = 12345;
function rand(n) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >>> 12) % n; }   // high bits: the low ones repeat soon
function pick(list) { return list[rand(list.length)]; }

// a wanted skill of a tree: one of its positive skills up to 25 points (need = its points)
function someSkill(tree) {
  const t = R.tree(tree);
  if (!t) return null;
  const allPos = tree === R.rules.all_positive_tree;
  const pos = t.levels.filter(function (l, k) { return l[1] && l[0] > 0 && l[0] <= 25 && (allPos || k >= 3); });
  if (!pos.length) return null;
  const l = pick(pos);
  return { skill: l[1], need: l[0] };
}
const decoRows = index.decorations.filter(function (d) {
  return d[5] && (d[2] === "d" || d[2] === "c") && !(LEVELS && Rank.gItem({ kind: d[2], name: d[1], zenith: d[6], gCuff: d[10] }));   // an HR hunter's
});
/** Made-up ranks for a world's level-ups (data/armor/level-ranks.json), and on each piece's row the level they allow. */
function levelRanks(pieces) {
  const out = { patterns: [], pieces: {}, unknown: { levels: {}, make: {} }, items: {} };
  SLOTS.forEach(function (s) {
    out.pieces[s] = {};
    pieces[s].pieces.forEach(function (r) {
      let text = "";
      for (let k = 1; k < r[F.maxLevel]; k++) text += rand(8) ? String(1 + rand(7)) : pick(["8", "c", "h"]);
      out.pieces[s][r[F.id]] = out.patterns.push(text) - 1;
      const stop = text.search(/[8a-h]/);
      levelOf[s + ":" + r[F.id]] = stop < 0 ? r[F.maxLevel] : stop + 1;
    });
  });
  return out;
}
let levelOf = {};

/** A small world: 2 wanted trees, 4 pieces per slot, a few decorations and cuffs. */
function world() {
  for (;;) {
    const sp = decoRows.filter(function (d) { return d[2] === "d" && spDeco.has(d[0]) && d[4].length; });
    const spRow = pick(sp);
    const trees = [spRow[4][0][0]];
    const other = pick(decoRows.filter(function (d) { return d[2] === "d" && !spDeco.has(d[0]) && d[4][0][1] > 0 && d[4][0][0] !== trees[0]; }));
    trees.push(other[4][0][0]);
    if (rand(2)) {   // a third tree half the time
      const third = pick(decoRows.filter(function (d) { return d[2] === "d" && d[4][0][1] > 0 && trees.indexOf(d[4][0][0]) < 0; }));
      trees.push(third[4][0][0]);
    }
    const wanted = trees.map(someSkill);
    if (wanted.some(function (w) { return !w; })) continue;
    const gives = function (d, t) { return d[4].some(function (p) { return p[0] === t && p[1] > 0; }); };
    const decos = [spRow];
    trees.forEach(function (t) {
      const plain = decoRows.filter(function (d) { return d[2] === "d" && !spDeco.has(d[0]) && gives(d, t); });
      for (let k = 0; k < 2 && plain.length; k++) { const d = pick(plain); if (decos.indexOf(d) < 0) decos.push(d); }
      const cuffs = decoRows.filter(function (d) { return d[2] === "c" && !d[6] && gives(d, t); });
      if (cuffs.length) { const c = pick(cuffs); if (decos.indexOf(c) < 0) decos.push(c); }
    });
    const pieces = {};
    let ok = true;
    SLOTS.forEach(function (s) {
      const rows = files[s].pieces.filter(function (r) { return r[F.obtainable] && !r[F.auto] && (r[F.flags] & 3) === 3 && (r[F.flags] & 12) === 12 && !r[F.zenith] &&
        (!LEVELS || (r[F.craft] && Rank.pieceCraft(r[F.craft], r[F.rarity], r[F.limitKind])[0] === "hr" && r[F.craft].length < 5)); });
      const useful = rows.filter(function (r) { return r[F.skills].some(function (p) { return trees.indexOf(p[0]) >= 0 && p[1] > 0; }); });
      const spRows = rows.filter(function (r) { return r[F.sp]; });
      const chosen = [];
      [useful, useful, spRows, rows].forEach(function (from) {
        if (!from.length) return;
        const r = pick(from);
        if (chosen.indexOf(r) < 0) chosen.push(r);
      });
      if (chosen.length < 2) ok = false;
      pieces[s] = { fields: files[s].fields, pieces: chosen };
    });
    if (!ok) continue;
    const idx = Object.assign({}, index, { decorations: decos, armourSigils: [], spDecorations: index.spDecorations });
    return { wanted: wanted, trees: trees, pieces: pieces, index: idx, decos: decos };
  }
}

/** Every valid set of a world by brute force: {key: {defence, free, ids}} (key = the piece ids in slot order). */
function brute(w) {
  const items = {};
  w.decos.forEach(function (d) {
    items[d[0]] = { item: d[0], name: d[1], kind: d[2], slots: d[3], skills: d[4], obtainable: true, zenith: d[6],
                    firstTree: d[7], firstPoints: d[8], cuffKind: d[9] || "", gCuff: !!d[10], sp: spDeco.has(d[0]) };
  });
  const byId = {};
  SLOTS.forEach(function (s) {
    byId[s] = {};
    w.pieces[s].pieces.forEach(function (r) {
      const p = {}; Object.keys(F).forEach(function (k) { p[k] = r[F[k]]; });
      p.obtainable = !!p.obtainable; p.sp = !!p.sp;
      byId[s][p.id] = p;
    });
  });
  const ctx = { rules: R, gender: "", piece: function (s, id) { return byId[s][id] || null; }, weapon: function () { return null; },
                item: function (id) { return items[id] || null; } };
  const decos = w.decos.filter(function (d) { return d[2] === "d"; }).map(function (d) { return items[d[0]]; });
  const cuffs = w.decos.filter(function (d) { return d[2] === "c"; }).map(function (d) { return items[d[0]]; });
  // cuff choices: none, one, two (the calculator refuses what does not fit together)
  const cuffSets = [[]];
  cuffs.forEach(function (a, i) { cuffSets.push([a.item]); cuffs.slice(i + 1).forEach(function (b) { cuffSets.push([a.item, b.item]); }); });
  const out = {};
  const lists = SLOTS.map(function (s) { return Object.keys(byId[s]).map(Number); });
  function meets(r) {
    return w.wanted.every(function (wt, i) {
      return r.active.some(function (a) { return !a.dropped && a.works && a.from === "points" && a.tree === w.trees[i] && a.total >= wt.need && !a.negative; });
    });
  }
  function place(multi, bins) {   // decorations into the pieces' slots; SP ones only in SP pieces
    const room = bins.map(function (b) { return b.cap; }), put = bins.map(function () { return []; });
    const order = multi.slice().sort(function (a, b) { return b.sp - a.sp || b.slots - a.slots; });
    function go(k) {
      if (k === order.length) return true;
      for (let i = 0; i < bins.length; i++) {
        if (room[i] < order[k].slots || (order[k].sp && !bins[i].sp)) continue;
        room[i] -= order[k].slots; put[i].push(order[k].item);
        if (go(k + 1)) return true;
        room[i] += order[k].slots; put[i].pop();
      }
      return false;
    }
    return go(0) ? put : null;
  }
  const combo = [0, 0, 0, 0, 0];
  (function walk(d) {
    if (d < 5) { for (let i = 0; i < lists[d].length; i++) { combo[d] = lists[d][i]; walk(d + 1); } return; }
    const ids = combo.slice();
    const bins = SLOTS.map(function (s, k) {
      const p = byId[s][ids[k]];
      const level = LEVELS ? levelOf[s + ":" + p.id] : p.maxLevel;
      return { slot: s, cap: R.slotsAt(Calc.armourRow(p), level), sp: p.sp, level: level };
    });
    const capacity = bins.reduce(function (a, b) { return a + b.cap; }, 0);
    // the wanted trees' points of the pieces, then of a fill: below a need, the calculator is not asked (it could
    // only say no)
    const base = w.trees.map(function (t) {
      let v = 0;
      SLOTS.forEach(function (s, k) { byId[s][ids[k]].skills.forEach(function (p) { if (p[0] === t) v += p[1]; }); });
      return v;
    });
    const ptsOf = function (it, t) { let v = 0; it.skills.forEach(function (p) { if (p[0] === t) v += p[1]; }); return v; };
    let bestFree = -1, bestDef = 0;
    // every multiset of decorations of at most capacity slots
    (function multis(k, list, used) {
      if (capacity - used <= bestFree) return;   // only a fill with more free slots matters for this combination
      if (k === decos.length) {
        const sum = base.map(function (v, i) { list.forEach(function (it) { v += ptsOf(it, w.trees[i]); }); return v; });
        let put;
        for (let c = 0; c < cuffSets.length; c++) {
          const enough = sum.every(function (v, i) {
            cuffSets[c].forEach(function (id) { v += ptsOf(items[id], w.trees[i]); });
            return v >= w.wanted[i].need;
          });
          if (!enough) continue;
          if (put === undefined) put = place(list, bins);
          if (!put) return;
          const set = { v: Calc.VERSION, data: "", weapon: [-1, 0, [], []],
                        armour: SLOTS.map(function (s, j) { return [s, ids[j], bins[j].level, put[j]]; }), cuffs: cuffSets[c] };
          const r = Calc.compute(set, ctx);
          if (r.problems.length || !meets(r)) continue;
          bestFree = capacity - used; bestDef = r.defence.total;
          return;
        }
        return;
      }
      for (let n = 0; used + n * decos[k].slots <= capacity; n++) {
        const more = list.concat(new Array(n).fill(decos[k]));
        multis(k + 1, more, used + n * decos[k].slots);
      }
    })(0, [], 0);
    if (bestFree >= 0) out[ids.join(",")] = { defence: bestDef, free: bestFree };
  })(0);
  return out;
}

const cases = Number(process.argv[2]) || 12;
let compared = 0, none = 0, held = 0;
for (let n = 0; n < cases; n++) {
  const w = world(), t0 = Date.now();
  levelOf = {};
  Search.setData({ rules: rulesJson, index: w.index, pieces: w.pieces, levelRanks: LEVELS ? levelRanks(w.pieces) : null });
  held += Object.keys(levelOf).filter(function (k) { const x = k.split(":"); return levelOf[k] < Search.data().byId[x[0]][x[1]].maxLevel; }).length;
  const max = [20, 3, 1][n % 3];   // top 1: the worst kept result bounds the search the most
  const res = Search.search({ wanted: w.wanted.map(function (x) { return { skill: x.skill, level: x.need }; }), maxResults: max,
                              levels: LEVELS ? "rank" : undefined, rankMax: LEVELS ? { band: 7, gr: 0 } : null });
  const name = "case " + n + " (" + w.wanted.map(function (x) { return R.skillName(x.skill); }).join(", ") + ", top " + max + ")";
  check(res.stats.complete && !res.truncated, name + ": the search finished");
  const tEngine = Date.now() - t0;
  const all = brute(w);
  if (process.env.VERBOSE) console.log(name + ": engine " + tEngine + " ms, brute force " + (Date.now() - t0 - tEngine) + " ms, " + Object.keys(all).length + " valid");
  const valid = Object.keys(all).map(function (k) { return all[k]; });
  valid.sort(function (a, b) { return b.defence - a.defence || b.free - a.free; });
  const D = Search.data();
  res.results.forEach(function (r) {
    r.set.armour.forEach(function (a) {
      const p = D.byId[a[0]][a[1]];
      a[3].forEach(function (id) { check(!spDeco.has(id) || (p && p.sp), name + ": SP decoration " + id + " in " + (p ? p.name : a[0]) + ", not SP"); });
    });
  });
  if (!valid.length) {
    none++;
    check(res.results.every(function (r) { return !r.met; }), name + ": no valid set, yet a result meets every skill");
    check(res.stats.relaxed || !res.results.length, name + ": no valid set: the results leave a skill out");
    continue;
  }
  compared++;
  const met = res.results.filter(function (r) { return r.met; });
  check(met.length === Math.min(max, valid.length), name + ": " + met.length + " results, brute force has " + valid.length + " valid sets");
  met.forEach(function (r) {
    const key = r.set.armour.map(function (a) { return a[1]; }).join(",");
    const b = all[key];
    check(b && b.defence === r.defence && b.free === r.freeSlots, name + ": result " + key + " def " + r.defence + " free " + r.freeSlots +
      " vs brute force " + JSON.stringify(b));
  });
  const got = met.map(function (r) { return r.defence + "/" + r.freeSlots; }).join(" ");
  const want = valid.slice(0, met.length).map(function (b) { return b.defence + "/" + b.free; }).join(" ");
  check(got === want, name + ": top list (defence/free) " + got + " vs brute force " + want);
}
console.log((failed ? "FAILED " + failed : "exhaustive search OK") + ": " + cases + " cases, " + compared + " compared with brute force, " +
  none + " with no valid set" + (LEVELS ? ", " + held + " pieces held below their top level" : ""));
process.exit(failed ? 1 : 0);
