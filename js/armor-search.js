/* The Set builder's skill search: the skills a hunter wants in, armour sets that give them out. No page code: the
   browser runs it in a Web Worker (js/armor-search-worker.js), node runs it in dev/check-armor-search.js.

   Every set it returns is checked with the game's own rules (js/armor-calc.js, js/armor-rules.js): the wanted
   skills are active (not dropped by the skill limit), work with the weapon class, and the set has no problem
   (gender, slots, kinds). docs/armor-set-builder.md "Skill search" has the query, the result and the method.

   Method, in short:
   1. Pieces per slot: the ones the query allows (gender, blademaster/gunner, Zenith, rank, owned, excluded), at
      their highest level (or the owned one, or with query levels "rank" the highest one whose materials can be
      had at the search's HR band: topLevel). No plain dominance cut (a beaten piece can still be in the top
      list); only k-dominance in step 2.
   2. Exhaustive branch and bound (makePass) over piece classes per slot (pieces that need the very same
      decorations), in defence bands from the best down: a branch stops when the pieces left, the decorations their
      slots can take and the cuffs cannot reach a wanted total or the skill limit (point ranges and a bank of LP dual
      vectors), when it cannot beat the worst kept result, or when keep.max other pieces beat a piece in every set.
   3. Each class combination gets the fewest decoration slots and cuffs that reach every wanted total (makeFiller:
      exact branch and bound with an LP bound, reduced-cost fixing; cached), then the game's calculator decides;
      when it refuses (the skill limit) the set waits until its defence band is walked, then the cheapest fill it
      accepts is searched, best sets first: when the limit leaves no room for another skill before the last wanted
      one, as rows of the points fill (makePass limitCheck: exact), else with the calculator in the loop
      (CHECKED_FILL_STEPS). A Tower weapon takes Road gems for wanted skills a single gem reaches.
   4. Ranked: all wanted skills met, then defence, free slots, fewer negative skills, more other skills.
   When nothing meets every wanted skill, it searches again without one wanted skill at a time and says which is
   missing. There is no time limit unless the caller sets one (tests); a search that is stopped, hits a set time
   limit or leaves a set unsettled (CHECKED_FILL_STEPS) says so: stats.complete false, truncated.
   Zenith skills ({zenith} in wanted) are one more column per Zenith group: the pieces' and Zenith cuffs' points
   (decorations give none), with the tree a Zenith skill needs to be lit as an implicit want; the calculator decides
   lit. The skill limit (hvmhfz_re part 361): more than 12 normal skills need Skill Slots Up (an implicit Zenith
   want: 13 skills +1 ... 19 skills +7; a wanted Tech skill a Hiden cuff gives takes no slot); Zenith skills are
   outside the limit but come one level per source (weapon, five pieces, one cuff), so wanted Zenith levels past
   what the allowed sources give are refused up front (stats.impossible).
   Kept cuffs (query fixedCuffs, item ids): in every set before the cuffs the search adds, their points counted from
   the start; the search fills only the cuff places and size points they leave (cuffRoom), and the first kept cuff
   with a Zenith skill is the set's cuff Zenith source. */
(function (root) {
  "use strict";

  var node = typeof module !== "undefined" && module.exports;
  var Calc = node ? require("./armor-calc.js") : root.ArmorCalc;
  var Rules = node ? require("./armor-rules.js") : root.ArmorRules;
  var Owned = node ? require("./armor-owned.js") : root.ArmorOwned;
  var Rank = node ? require("./armor-rank.js") : root.ArmorRank;

  var SLOTS = Calc.SLOTS;
  var MAX_WANTED = 40;             // wanted skills read at most (a set holds 19 normal skills and 7 Zenith levels)
  var DEFAULT_RESULTS = 50, MAX_RESULTS = 200;
  var SLOT_COST = 16;              // a decoration slot costs more than a cuff (cuffs take no armour slot)
  var FILL_CACHE_MAX = 20000;      // decoration answers kept at most (memory on phones; cleared when full)
  // The calculator-checked fill of one set (the calculator refused its cheapest fill: the skill limit) tries at most
  // this many steps. Past it the set is "unsettled": counted in stats, and the search is then not complete (the page
  // says the list may miss sets and never says "no set"). Proving that no fill of such a set gets past the limit can
  // take millions of steps (13 skills, 3,600 items that differ only in their other skills); the cheapest fills of
  // points (every other set) have no limit.
  var CHECKED_FILL_STEPS = 50000;
  // A refused set whose limit leaves room for other skills gets the checked fill for this many steps first (exact when
  // it ends within them), then the limit fill (makePass limitCheck), then the checked fill with CHECKED_FILL_STEPS.
  var CHECKED_FIRST_STEPS = 2000;

  var D = null;                    // the game data (setData)
  // While a search's step runs: a function that reports its progress (start: report), called now and then from inside
  // a long fill too, so the page hears from the search at least once a second (null between steps)
  var tick = null, tickCount = 0;

  function now() {
    return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  }

  function int(v, dflt) { var n = Number(v); return isFinite(n) ? Math.trunc(n) : dflt; }

  // ---- data ----------------------------------------------------------------------------------------------

  /** Takes the site's files as parsed JSON: {rules: data/armor/rules.json, index: data/armor/index.json,
      pieces: {head: data/armor/head.json, ...}, weaponTypes: data/weapons/index.json (optional),
      weapons: {class: data/weapons/<type>.json} (optional, needed for a query with a weapon id), levelRanks:
      data/armor/level-ranks.json (optional, needed for a query with levels "rank")}. */
  function setData(src) {
    var R = Rules.make(src.rules);
    var ranks = src.levelRanks || null;
    var pieces = {}, byId = {};
    SLOTS.forEach(function (slot) {
      var f = {};
      src.pieces[slot].fields.forEach(function (n, i) { f[n] = i; });
      pieces[slot] = [];
      byId[slot] = {};
      src.pieces[slot].pieces.forEach(function (r) {
        var p = { slot: slot, id: r[f.id], name: r[f.name], rarity: r[f.rarity], defence: r[f.defence],
                  slots: r[f.slots], maxSlots: r[f.maxSlots], res: r[f.res], flags: r[f.flags],
                  maxLevel: r[f.maxLevel], skills: r[f.skills], auto: r[f.auto], obtainable: !!r[f.obtainable],
                  defGrowth: r[f.defGrowth], slotGrowth: r[f.slotGrowth], limitKind: r[f.limitKind],
                  zenith: r[f.zenith], craft: f.craft === undefined ? null : r[f.craft] || 0,
                  sp: f.sp !== undefined && !!r[f.sp] };   // an SP piece: only it takes SP decorations (part 404)
        // a G-rank or Zenith upgrade of an HR piece needs G Rank (js/armor-rank.js pieceCraft)
        if (p.craft) p.craft = Rank.pieceCraft(p.craft, p.rarity, p.limitKind);
        p.tier = Rank.tier(p);   // gear tier (query tiers)
        p.row = Calc.armourRow(p);
        // the HR band each level-up needs (Rank.levelAt); a piece the file does not know: its materials are not known
        if (ranks) {
          p.steps = ranks.patterns[ranks.pieces[slot][p.id]];
          if (p.steps === undefined || p.steps.length !== Math.max(1, p.maxLevel) - 1) p.steps = new Array(Math.max(1, p.maxLevel)).join("a");
        }
        pieces[slot].push(p);
        byId[slot][p.id] = p;
      });
    });
    var items = {}, decos = [], spItems = {};
    (src.index.spDecorations || []).forEach(function (id) { spItems[id] = true; });
    src.index.decorations.forEach(function (d) {
      var it = { item: d[0], name: d[1], kind: d[2], slots: d[3], skills: d[4], obtainable: !!d[5], zenith: d[6],
                 firstTree: d[7], firstPoints: d[8], cuffKind: d[9] || "", gCuff: !!d[10], sp: !!spItems[d[0]] };
      it.row = Calc.decoRow(it);
      items[it.item] = it;
      decos.push(it);
    });
    // armour Tower Sigils (Tower armour plate items): known to the calculator, never searched for
    (src.index.armourSigils || []).forEach(function (s) {
      var it = { item: s[0], name: s[1], kind: "a", slots: s[3], skills: [], effect: s[2], zenith: 0, firstTree: s[4],
                 firstPoints: 0, obtainable: !!s[5] };
      it.row = Calc.decoRow(it);
      items[it.item] = it;
    });
    src.index.sigils.forEach(function (s) {
      var it = { item: s[0], name: s[1], kind: "s", slots: 1, skills: s[3], effect: s[2], zenith: s[4],
                 firstTree: s[5], firstPoints: s[6] };
      it.row = Calc.decoRow(it);
      items[it.item] = it;
    });
    // decoration and cuff sources a query may leave out (data/armor/deco-sources.json, query excludeSources)
    ((src.decoSources && src.decoSources.sources) || []).forEach(function (row) {
      row[2].forEach(function (id) { var it = items[id]; if (it) (it.sources || (it.sources = [])).push(row[0]); });
    });
    Rank.setHrBands(items, src.decoSources);
    D = { R: R, index: src.index, version: src.index.version || "", pieces: pieces, byId: byId, items: items,
          craft: SLOTS.every(function (s) { return src.pieces[s].fields.indexOf("craft") !== -1; }), levelRanks: ranks,
          decos: decos, types: src.weaponTypes ? src.weaponTypes.types : null, weapons: {} };
    Object.keys(src.weapons || {}).forEach(function (cls) { addWeapons(Number(cls), src.weapons[cls]); });
    return D;
  }

  /** One class's weapons (data/weapons/<type>.json), as js/set-builder.js loadWeapons reads them. */
  function addWeapons(cls, json) {
    var f = {};
    json.fields.forEach(function (n, i) { f[n] = i; });
    var table = json.kind === "melee" ? "melee" : "ranged";
    var auto = D.index.weaponAuto[table] || {}, extra = D.index.weapons[table] || {};
    var byId = {};
    json.weapons.forEach(function (w) {
      var x = extra[w[f.id]] || [0, 0];
      byId[w[f.id]] = { id: w[f.id], name: w[f.name], rarity: w[f.rarity], slots: w[f.slots] || 0,
                        defense: w[f.defense] || 0, auto: auto[w[f.id]] || 0, zenith: x[0], tower: !!x[1] };
    });
    D.weapons[cls] = byId;
  }

  /** Loads what a query needs with getJson(path relative to the site root) -> Promise of parsed JSON. */
  function loadData(getJson, query) {
    var base = D ? Promise.resolve(D) : Promise.all([
      getJson("data/armor/rules.json"), getJson("data/armor/index.json"), getJson("data/weapons/index.json")
    ].concat(SLOTS.map(function (s) { return getJson("data/armor/" + s + ".json"); }),
             [getJson("data/armor/deco-sources.json").catch(function () { return null; }),
              getJson("data/armor/level-ranks.json").catch(function () { return null; })])).then(function (all) {
      var pieces = {};
      SLOTS.forEach(function (s, i) { pieces[s] = all[3 + i]; });
      return setData({ rules: all[0], index: all[1], weaponTypes: all[2], pieces: pieces, decoSources: all[3 + SLOTS.length],
                       levelRanks: all[4 + SLOTS.length] });
    });
    return base.then(function () {
      var cls = query ? int(query.weaponClass, -1) : -1;
      if (cls < 0 || !int(query.weaponId, 0) || D.weapons[cls]) return D;
      var type = (D.types || []).filter(function (t) { return t["class"] === cls; })[0];
      if (!type) throw new Error("Unknown weapon class " + cls);
      return getJson("data/weapons/" + type.slug + ".json").then(function (json) { addWeapons(cls, json); return D; });
    });
  }

  /** The page calculator's ctx (js/armor-calc.js compute) on the loaded data. */
  function ctxFor(gender) {
    return {
      rules: D.R, gender: gender || "",
      piece: function (slot, id) { return (D.byId[slot] || {})[id] || null; },
      weapon: function (cls, id) { return (D.weapons[cls] || {})[id] || null; },
      item: function (id) { return D.items[id] || null; }
    };
  }

  // ---- the query -----------------------------------------------------------------------------------------

  /** A tree's positive skills, lowest points first: [{points, skill}], each skill once (its lowest points). */
  function positiveLevels(tree) {
    var allPos = tree.id === D.R.rules.all_positive_tree;
    var out = [];
    tree.levels.forEach(function (l, k) {
      if (!l[1] || l[0] <= 0 || (!allPos && k < 3)) return;
      if (out.some(function (o) { return o.skill === l[1]; })) return;
      out.push({ points: l[0], skill: l[1] });
    });
    out.sort(function (a, b) { return a.points - b.points; });
    return out;
  }

  /** {skill, level} -> {skill, tree, need} or {skill, problem}. level up to 7 = the tree's n-th positive skill
      (1 = the lowest), 10 or more = a points total (no positive skill needs fewer than 10 points). */
  function resolveWanted(w, cls) {
    var skill = int(w && w.skill, 0);
    var tree = D.R.tree(D.R.treeOf(skill));
    if (!skill || !tree) return { skill: skill, problem: "unknown skill" };
    var levels = positiveLevels(tree);
    var base = levels.filter(function (l) { return l.skill === skill; })[0];
    if (!base) return { skill: skill, problem: "not a positive skill" };
    var need = base.points;
    var level = int(w.level, 0);
    if (level >= 1 && level <= 7) need = Math.max(need, levels[Math.min(level, levels.length) - 1].points);
    else if (level >= 10) need = Math.max(need, level);
    var reached = D.R.skillFor(tree.id, need);
    if (cls >= 0 && reached && D.R.noEffect(reached, cls)) {
      return { skill: skill, problem: "works only with another weapon class" };
    }
    return { skill: skill, tree: tree.id, need: need };
  }

  /** {zenith, level} -> {zenith, zgroup, need, requires} or {zenith, problem}. zenith = a Zenith skill id
      (rules.json zenith.skills); need = the fewest Zenith points of its group that give it (level 1-7 raises it);
      requires = the lowest positive skill of the tree it needs to be lit ({skill, tree, need}), or null. Zenith
      points come from the weapon, the five pieces and the first cuff with one (js/armor-calc.js zenithSources). */
  function resolveZenith(w, cls) {
    var R = D.R, Z = R.raw.zenith, r = R.rules;
    var zid = int(w && w.zenith, 0);
    var row = zid >= 1 ? Z.skills[zid] : null;
    var levels = row && row.group ? Z.groups[row.group] : null;
    var need = levels ? levels.indexOf(zid) + 1 : 0;
    if (!need) return { zenith: zid, problem: "unknown Zenith skill" };
    var level = int(w.level, 0);
    if (level >= 1 && level <= 7) need = Math.max(need, level);
    if (r.zenith_guard_skills.indexOf(zid) !== -1 && r.guard_classes.indexOf(cls) === -1) {
      return { zenith: zid, problem: "works only with a weapon that guards" };
    }
    if (r.zenith_blademaster_skills.indexOf(zid) !== -1 && (cls < 0 || r.class_kind[cls] & 2)) {
      return { zenith: zid, problem: "works only with a blademaster weapon" };
    }
    var requires = null;
    if (row.requires_tree) {
      var tree = R.tree(row.requires_tree);
      var low = tree ? positiveLevels(tree)[0] : null;
      if (!low) return { zenith: zid, problem: "needs a skill the game data does not have" };
      if (cls >= 0 && R.noEffect(low.skill, cls)) return { zenith: zid, problem: "works only with another weapon class" };
      requires = { skill: low.skill, tree: tree.id, need: low.points };
    }
    return { zenith: zid, zgroup: row.group, need: need, requires: requires };
  }

  /** The ways to light a Zenith skill that needs a tree: per tree, the lowest positive level from which every level
      lights it (the game's lit rule, js/armor-rules.js zenithLit: a skill of the needed tree, or one that includes
      one): [{skill, tree, need}], the needed tree's own first. */
  function lightWays(zid, cls) {
    var R = D.R, need = R.zenithNeeds(zid), out = [];
    R.trees.forEach(function (t) {
      var lv = positiveLevels(t);
      for (var i = 0; i < lv.length; i++) {
        if (lv.slice(i).every(function (l) { return R.zenithLit(zid, [l.skill], cls); })) {
          if (lv[i].points < 1000) out.push({ skill: lv[i].skill, tree: t.id, need: lv[i].points });
          break;
        }
      }
    });
    out.sort(function (a, b) { return (b.tree === need) - (a.tree === need) || a.tree - b.tree; });
    return out;
  }

  /** The wanted lists for every combination of the ways to light (Q.alts): Q.wanted plus one way per Zenith skill,
      as an implicit want (merged into a wanted tree: the higher need); combinations that end up alike once. */
  function wantedWays(Q, skip) {
    var lists = [Q.wanted.slice()], seen = {};
    Q.alts.forEach(function (g) {
      if (g.zenith === skip) return;
      var next = [];
      lists.forEach(function (list) {
        g.ways.forEach(function (way) {
          var had = list.filter(function (w) { return w.tree === way.tree; })[0];
          var l2 = list.slice();
          if (had) { if (had.need < way.need) l2[l2.indexOf(had)] = Object.assign({}, had, { need: way.need }); }
          else l2.push({ skill: way.skill, tree: way.tree, need: way.need, implicit: true });
          next.push(l2);
        });
      });
      lists = next;
    });
    return lists.filter(function (l) {
      var k = l.filter(function (w) { return w.tree; }).map(function (w) { return w.tree + ":" + w.need; }).sort().join(",");
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    });
  }

  /** Zenith points of a Zenith skill id in a group (0 when it is of another group). */
  function zenithPoints(zid, group) {
    var row = zid ? D.R.raw.zenith.skills[zid] : null;
    return row && row.group === group ? row.points : 0;
  }

  function readQuery(q) {
    q = q || {};
    var cls = q.weaponClass === null || q.weaponClass === undefined ? -1 : int(q.weaponClass, -1);
    var Q = {
      cls: cls, weapon: null, gender: q.gender === "male" || q.gender === "female" ? q.gender : "",
      kind: q.hunterType === "blade" || q.hunterType === "blademaster" ? "blademaster"
        : q.hunterType === "gunner" ? "gunner" : null,
      rank: Rank.hunter(q.rankMax, D.index.rank ? D.index.rank.bands : []),
      ownedOnly: !!q.ownedOnly, inv: null,
      allowZenith: q.allowZenith !== false, allowTowerDecos: q.allowTowerDecos !== false,
      fixed: {}, exPiece: {}, exItem: {},
      // gear tiers allowed (js/armor-rank.js TIERS ids; null = all) and decoration sources left out (deco-sources.json)
      tiers: Array.isArray(q.tiers) ? q.tiers.reduce(function (m, t) { m[t] = true; return m; }, {}) : null,
      // only tiers before G Rank: the decorations, Road gems and cuffs the search adds are ones a hunter of those tiers
      // can get (js/armor-rank.js itemFits; player request 26 Dec 2026)
      tierHunter: Array.isArray(q.tiers) ? Rank.tierHunter(q.tiers) : null,
      exSources: (q.excludeSources || []).reduce(function (m, t) { m[t] = true; return m; }, {}),
      maxResults: Math.max(1, Math.min(MAX_RESULTS, int(q.maxResults, DEFAULT_RESULTS))),
      // no time limit unless the caller sets one (tests): the search ends when every set is ruled in or out
      timeLimitMs: q.timeLimitMs ? Math.max(50, int(q.timeLimitMs, 0)) : 0,
      crossCheck: !!q.crossCheck,   // (dev checks only: makePass settleRefused)
      wanted: [], impossible: [], notes: []
    };
    // an HR hunter (a band, no GR): no G cuffs, no G-rank or Zenith decorations; pieces go by their craft rank
    Q.noGRank = !!(Q.rank && Q.rank.band && !Q.rank.gr);
    if (Q.rank && !D.craft) {
      Q.notes.push("The game data has no craft ranks, so the rank filter was not applied");
      Q.rank = null;
    }
    // levels "rank": pieces count at the highest level whose materials can be had at this HR band (0 = at their top level)
    Q.levelBand = q.levels === "rank" ? Rank.levelBand(q.tiers, Q.rank) : 0;
    if (Q.levelBand && !D.levelRanks) {
      Q.notes.push("The list of what each armour level needs did not load, so pieces are shown fully upgraded");
      Q.levelBand = 0;
    }
    var weaponId = int(q.weaponId, 0);
    if (cls >= 0 && weaponId) {
      Q.weapon = (D.weapons[cls] || {})[weaponId] || null;
      if (!Q.weapon) throw new Error("Unknown weapon " + weaponId + " of class " + cls + " (or its data is not loaded)");
    }
    // no weapon kept: the decoration slots of the weapon the hunter will use (0-3, as Athena's search asks), filled
    // by the search; the set names them as "any weapon" (Calc.ANY_WEAPON) with those slots
    Q.weaponSlots = Q.weapon ? 0 : Math.max(0, Math.min(Calc.MAX_DECOS, int(q.weaponSlots, 0)));
    if (Q.ownedOnly) {
      if (!q.owned) throw new Error("\"Only what I own\" needs the character import (owned)");
      Q.inv = Owned.inventory(q.owned, function () { return -1; });
    }
    Object.keys(q.fixed || {}).forEach(function (slot) {
      if (SLOTS.indexOf(slot) === -1) return;
      var id = int(q.fixed[slot], -1);
      if (id === 0) { Q.fixed[slot] = 0; return; }
      if (id > 0 && D.byId[slot][id]) Q.fixed[slot] = id;
      else Q.notes.push("Fixed " + slot + " piece " + q.fixed[slot] + " is unknown and was left free");
    });
    // kept cuffs (q.fixedCuffs, item ids in place order): in every result, before the cuffs the search adds, which
    // only fill the room they leave (hvmhfz_re part 360: 2 places sharing 2 size points, one Hiden cuff at most)
    Q.cuffs = [];
    (q.fixedCuffs || []).forEach(function (x) {
      var it = D.items[int(x, 0)], room = cuffRoom(Q.cuffs);
      var why = !it || it.kind !== "c" ? "is not a skill cuff" : Q.cuffs.indexOf(it) !== -1 ? "is kept twice"
        : !room.count ? "has no cuff place left" : it.slots > room.points ? "needs " + it.slots + " cuff slots, " + room.points + " left"
        : !it.slots && !room.hiden ? "is a second Hiden cuff" : "";
      if (why) Q.notes.push("Kept cuff " + (it ? it.name : x) + " " + why + " and was left out");
      else Q.cuffs.push(it);
    });
    Q.cuffRoom = cuffRoom(Q.cuffs);
    (q.exclude || []).forEach(function (x) {
      if (typeof x === "number") { SLOTS.forEach(function (s) { Q.exPiece[s + ":" + x] = true; }); return; }
      var m = /^(head|chest|arms|waist|legs|item):(\d+)$/.exec(String(x));
      if (!m) return;
      if (m[1] === "item") Q.exItem[Number(m[2])] = true;
      else Q.exPiece[m[1] + ":" + m[2]] = true;
    });
    var byTree = {}, byGroup = {};
    (q.wanted || []).slice(0, MAX_WANTED).forEach(function (w) {
      if (w && w.zenith) {
        var z = resolveZenith(w, cls);
        if (z.problem) { Q.impossible.push(z); return; }
        if (byGroup[z.zgroup]) { if (z.need > byGroup[z.zgroup].need) { byGroup[z.zgroup].need = z.need; byGroup[z.zgroup].zenith = z.zenith; } return; }
        byGroup[z.zgroup] = z;
        Q.wanted.push(z);
        return;
      }
      var r = resolveWanted(w, cls);
      if (r.problem) { Q.impossible.push(r); return; }
      if (byTree[r.tree]) { byTree[r.tree].need = Math.max(byTree[r.tree].need, r.need); return; }
      byTree[r.tree] = r;
      Q.wanted.push(r);
    });
    // a Zenith skill with a required tree is lit only while a positive skill of that tree is: aim for its lowest
    // one too (an implicit want: not counted as met or missing on its own)
    // ... unless a wanted skill already lights it, at its level and every higher one of its tree (the game's lit rule
    // also takes a skill that includes one of the needed tree: Fortification+2 lights Guard Up; community set 2,
    // 20 Dec 2026, was refused as 16 skills needing Skill Slots Up+3)
    var lights = function (zid, w) {
      if (!w.tree || w.implicit) return false;
      var lv = positiveLevels(D.R.tree(w.tree)).filter(function (l) { return l.points >= w.need; });
      return lv.length > 0 && lv.every(function (l) { return D.R.zenithLit(zid, [l.skill], cls); });
    };
    // When no wanted skill lights it and other trees can (Earplugs Up: Hearing, Three Worlds or Grace), each way is a
    // pass of its own (Q.alts; start() runs every combination into one result list): forcing the required tree lost
    // sets (proof check, 20 Dec 2026: Fred's list without Unaffected+3 found nothing, though Unaffected still lights
    // Earplugs Up and Quake Res Up).
    Q.alts = [];
    Q.wanted.forEach(function (z) {
      if (!z.requires || byTree[z.requires.tree]) return;
      if (Q.wanted.some(function (w) { return lights(z.zenith, w); })) { z.requires = null; return; }
      var alts = lightWays(z.zenith, cls);
      if (alts.length > 1) { Q.alts.push({ zenith: z, ways: alts }); return; }
      byTree[z.requires.tree] = { skill: z.requires.skill, tree: z.requires.tree, need: z.requires.need, implicit: true };
      Q.wanted.push(byTree[z.requires.tree]);
    });
    Q.visible = Q.wanted.filter(function (w) { return !w.implicit; });
    if ((q.wanted || []).length > MAX_WANTED) Q.notes.push("Only the first " + MAX_WANTED + " wanted skills are searched");
    // a wanted Tech skill that a Hiden cuff gives takes no slot: the cuff adds one for it (one Hiden cuff at most)
    var tech = Q.wanted.filter(function (w) { return w.tree && D.R.isTechTree(w.tree) && hidenCuffFor(Q, w.tree); })[0];
    if (tech) tech.hidenTech = true;
    var room = D.R.room, normal = Q.wanted.filter(function (w) { return w.tree; });
    var slots = normal.length - (tech ? 1 : 0);
    if (slots > room.maxSkills) {
      var last = normal.filter(function (w) { return !w.implicit; }).pop() || normal[normal.length - 1];
      Q.impossible.push({ skill: last.skill, problem: "makes " + normal.length + " skills, and a set holds " + room.maxSkills +
        " at most (" + room.base + ", +" + room.rankBonus + " for 5 G-rank or Zenith pieces, +" + room.slotsUpMax +
        " Skill Slots Up" + (tech ? "" : "; one more with a Weapon Tech skill from a Hiden cuff") + ")" });
    }
    return Q;
  }

  /** The cuff room kept cuffs leave: {count: places, points: size points, hiden: Hiden cuffs, zenith: the Zenith
      skill id of the first kept cuff with one (it is the set's cuff Zenith source: kept cuffs come first)}. */
  function cuffRoom(kept) {
    var R = D.R, points = 0, hiden = 0, zenith = 0;
    kept.forEach(function (it) { points += it.slots; if (!it.slots) hiden++; if (!zenith && it.zenith) zenith = it.zenith; });
    return { count: R.cuffSlots - kept.length, points: R.cuffPoints - points, hiden: R.maxHidenCuffs - hiden, zenith: zenith };
  }

  /** Whether the search may add this cuff beside the kept ones (not one of them, and it fits their room). */
  function freeCuffFits(Q, it) {
    var room = Q.cuffRoom;
    return it.kind === "c" && room.count > 0 && it.slots <= room.points && (it.slots > 0 || room.hiden > 0) &&
      Q.cuffs.indexOf(it) === -1 && itemCount(Q, it) > 0;
  }

  /** Whether a Hiden cuff (size 0) the query may use gives points in a tree: the kept Hiden cuff when there is
      one (one at most), else one the search may add. */
  function hidenCuffFor(Q, tree) {
    var gives = function (it) { return it.skills.some(function (pr) { return pr[0] === tree && pr[1] > 0; }); };
    var kept = Q.cuffs.filter(function (it) { return it.slots === 0; })[0];
    if (kept) return gives(kept);
    return D.decos.some(function (it) { return it.kind === "c" && it.slots === 0 && gives(it) && freeCuffFits(Q, it); });
  }

  /** How many of an item the query may use: Infinity, or what the character has for "only what I own". */
  function itemCount(Q, it) {
    if (Q.exItem[it.item]) return 0;
    if (it.sources) for (var s = 0; s < it.sources.length; s++) if (Q.exSources[it.sources[s]]) return 0;
    if (!Q.allowZenith && it.zenith) return 0;
    if (!Rank.itemFits(it, Q.tierHunter)) return 0;   // like the pieces' tiers, what the character owns too
    if (Q.ownedOnly) {
      var own = Q.inv.items[it.item];
      return own ? Math.max(0, own.have) + Math.max(0, own.inEquipment) : 0;
    }
    if (!Rank.itemFits(it, Q.rank)) return 0;   // an HR hunter: no G-rank or Zenith decorations (owned ones count)
    return it.obtainable ? Infinity : 0;
  }

  // ---- pieces --------------------------------------------------------------------------------------------

  /** Every allowed piece of a slot at the level the search uses: [{p, level, def, slots, rank}]. */
  function allowedPieces(Q, slot) {
    var R = D.R;
    if (Q.fixed[slot] !== undefined) {
      if (!Q.fixed[slot]) return [emptyPiece(slot)];
      var fp = D.byId[slot][Q.fixed[slot]];
      return [pieceAt(fp, Q.ownedOnly && Q.inv.pieces[slot][fp.id] ? Q.inv.pieces[slot][fp.id] : topLevel(Q, fp))];
    }
    var out = [], anyEx = Object.keys(Q.exPiece).length > 0;
    D.pieces[slot].forEach(function (p) {
      if (anyEx && Q.exPiece[slot + ":" + p.id]) return;
      var level = Q.ownedOnly ? p.maxLevel || 1 : topLevel(Q, p);   // what the character owns counts as it is
      if (Q.ownedOnly) {
        var own = Q.inv.pieces[slot][p.id];
        if (!own) return;
        level = Math.min(own, level);
      } else if (!p.obtainable) return;
      if (!R.canWear(p.flags, Q.gender)) return;
      if (Q.kind && !R.kindFits(p.flags, Q.kind)) return;
      if (!Q.allowZenith && ((p.limitKind & 2) || p.zenith)) return;
      if (Q.tiers && !Q.tiers[p.tier]) return;
      if (!Q.ownedOnly && !Rank.fits(p.craft, Q.rank)) return;   // what the character owns needs no smithy
      out.push(pieceAt(p, level));
    });
    if (!out.length) out.push(emptyPiece(slot));
    return out;
  }

  /** The highest level a piece counts at: its top one, or with levels "rank" what the search's HR band can reach. */
  function topLevel(Q, p) {
    return Q.levelBand ? Rank.levelAt(p.steps, Q.levelBand).level : p.maxLevel || 1;
  }

  /** With levels "rank", what the page says about a set's pieces: {slot: {max, why, band, items, make}} for a piece
      below its top level (why "rank": the next level needs HR band `band`, 8 = G Rank; "unknown": it needs `items`,
      materials with no known rank) and for one that is made with such materials (make: their names). */
  function levelNotes(Q, set) {
    var out = {}, U = D.levelRanks.unknown;
    var names = function (part, a) {
      return (((U[part] || {})[a[0]] || {})[a[1]] || []).map(function (id) { return D.levelRanks.items[id] || "Item " + id; });
    };
    set.armour.forEach(function (a) {
      var p = a[1] ? D.byId[a[0]][a[1]] : null;
      if (!p || (Q.ownedOnly && Q.inv.pieces[a[0]][a[1]])) return;
      var at = Rank.levelAt(p.steps, Q.levelBand), make = names("make", a);
      if (at.why || make.length) out[a[0]] = { max: p.maxLevel || 1, why: at.why, band: at.band, items: at.why === "unknown" ? names("levels", a) : [], make: make };
    });
    return out;
  }

  function pieceAt(p, level) {
    // a piece's defence and slots at a level, worked out once per data (the next search asks again)
    var at = p.atLevel || (p.atLevel = {}), x = at[level];
    if (!x) x = at[level] = { def: D.R.defenceAt(p.row, level), slots: D.R.slotsAt(p.row, level) };
    return { slot: p.slot, p: p, level: level, def: x.def, slots: x.slots, rank: (p.limitKind & 1) + ((p.limitKind >> 1) & 1) };
  }

  function emptyPiece(slot) { return { slot: slot, p: null, level: 1, def: 0, slots: 0, rank: 0 }; }

  /** Points of a piece (or item) in the wanted trees, and the sum of its negative points elsewhere. */
  function wantedPoints(skills, wanted) {
    var pts = new Int32Array(wanted.length), neg = 0;
    (skills || []).forEach(function (pr) {
      var hit = false;
      for (var i = 0; i < wanted.length; i++) if (wanted[i].tree === pr[0]) { pts[i] += pr[1]; hit = true; }
      if (!hit && pr[1] < 0) neg += pr[1];
    });
    return { pts: pts, neg: neg };
  }

  // ---- decorations ---------------------------------------------------------------------------------------

  /** The decorations and cuffs a set may take for these wanted skills: every one the query allows that gives a
      wanted tree (or, a Zenith cuff, a wanted Zenith group) points; cuffs only those that fit beside the kept ones
      (freeCuffFits). all: every such item, for the exact search of a set the calculator refused with the cheapest
      fill; reduced: without the ones others beat on points alone (no bigger, the same cuff kind, not SP when it is
      not, at least its points in every wanted column), which keeps the cheapest fill's cost: an item with no count
      limit needs one such item kept, a cuff (each used once, two at most) two, a counted one ("only what I own")
      is never dropped. */
  function decoCandidates(Q, wanted, side) {
    var W = wanted.length, all = [], others = [];
    D.decos.forEach(function (it) {
      if (it.kind === "g" || it.kind === "a") return;
      if (it.kind === "c" ? !freeCuffFits(Q, it) : it.slots < 1 || it.slots > 3) return;
      var count = itemCount(Q, it);
      if (!count) return;
      var wp = wantedPoints(it.skills, wanted);
      // a Zenith cuff (SZ, PZ: size 2, so one per set, the first cuff with a Zenith skill) gives its Zenith point,
      // unless a kept cuff has one already (kept cuffs come first)
      if (it.kind === "c" && it.zenith && !Q.cuffRoom.zenith) for (var z = 0; z < W; z++) if (wanted[z].zgroup) wp.pts[z] += zenithPoints(it.zenith, wanted[z].zgroup);
      var helps = 0;
      for (var i = 0; i < W; i++) if (wp.pts[i] > 0) helps++;
      var cuff = it.kind === "c";
      var c = { it: it, cuff: cuff, size: cuff ? 0 : it.slots, csize: cuff ? it.slots : 0, sp: !cuff && it.sp ? 1 : 0,
                pts: wp.pts, neg: wp.neg, helps: helps, max: cuff ? 1 : count };
      if (helps) all.push(c);
      else if (side && side(it)) others.push(c);   // no wanted points, but it may switch off a skill that crowds the limit
    });
    all.sort(function (a, b) { return a.it.item - b.it.item; });
    all.forEach(function (c, i) { c.i = i; });
    var reduced = reduceByPoints(all, W);
    if (!side) return { all: all, reduced: reduced };
    // the calculator-checked fill: the same reduction, but only among items with the very same side (sideKey)
    var groups = new Map();
    all.concat(others).forEach(function (c) {
      var k = side(c.it, true);
      var g = groups.get(k);
      if (!g) { g = []; groups.set(k, g); }
      g.push(c);
    });
    var exact = [];
    groups.forEach(function (g) { exact = exact.concat(reduceByPoints(g, W)); });
    exact.sort(function (a, b) { return a.it.item - b.it.item; });
    return { all: all, reduced: reduced, exact: exact, helpers: others.length };
  }

  /** The items no others beat on points alone (see decoCandidates), in item order. */
  function reduceByPoints(all, W) {
    all.forEach(function (c) { c.sum = 0; for (var t = 0; t < W; t++) c.sum += c.pts[t]; });
    function beats(b, a) {
      if (b.cuff !== a.cuff || b.sp > a.sp) return false;
      if (b.cuff ? (b.csize === 0) !== (a.csize === 0) || b.csize > a.csize : b.size > a.size) return false;
      var strict = b.size < a.size || b.csize < a.csize || b.sp < a.sp;
      for (var t = 0; t < W; t++) {
        if (b.pts[t] < a.pts[t]) return false;
        if (b.pts[t] > a.pts[t]) strict = true;
      }
      return strict || b.it.item < a.it.item;
    }
    // a beater comes before what it beats in this order, so counting the kept ones is enough
    var order = all.slice().sort(function (a, b) {
      return b.sum - a.sum || a.size - b.size || a.csize - b.csize || a.sp - b.sp || a.it.item - b.it.item;
    });
    var reduced = [];
    order.forEach(function (a) {
      var needBeaters = a.cuff ? 2 : a.max === Infinity ? 1 : Infinity;
      var n = 0;
      for (var k = 0; k < reduced.length && n < needBeaters; k++) {
        var b = reduced[k];
        if ((b.cuff || b.max === Infinity) && beats(b, a)) n++;
      }
      if (n < needBeaters) reduced.push(a);
    });
    reduced.sort(function (a, b) { return a.it.item - b.it.item; });
    return reduced;
  }

  /** The cuffs among picks as a key, in item order (the same cuffs in any order are one state). */
  function cuffList(picks) {
    var out = [];
    for (var k = 0; k < picks.length; k++) if (picks[k].cuff) out.push(picks[k].i);
    return out.sort(function (a, b) { return a - b; }).join(".");
  }

  /** Whether decorations of sizes 1, 2 and 3 (n1, n2, n3) fit bins of 3, 2 and 1 slots (A, B, C): 3-slot ones only
      in 3-slot bins, 2-slot ones in 2-slot bins or 3-slot bins (leaving 1), 1-slot ones anywhere. Exact. */
  function fits3(n1, n2, n3, A, B, C) {
    return n3 <= A && n2 <= A - n3 + B && n1 <= 3 * (A - n3) + 2 * B + C - 2 * n2;
  }

  /** Whether n normal and s SP decorations (by size) fit bins [A, B, C, As, Bs, Cs] (As, Bs, Cs: those of them on SP
      pieces): SP ones only in the SP bins, the rest anywhere left. Exact (a small search, remembered). */
  var spMemo = new Map();
  function fitsTyped(n1, n2, n3, s1, s2, s3, bins) {
    if (!s1 && !s2 && !s3) return fits3(n1, n2, n3, bins[0], bins[1], bins[2]);
    var key = n1 + "," + n2 + "," + n3 + "," + s1 + "," + s2 + "," + s3 + "|" + bins.join(",");
    var was = spMemo.get(key);
    if (was !== undefined) return was;
    var found = false, seen = new Set();
    // c3, c2, c1: the SP bins' room as bins of 3, 2 and 1 slots left; x3, x2, x1: SP decorations still to place
    (function go(c3, c2, c1, x3, x2, x1) {
      if (found) return;
      var k = c3 + "," + c2 + "," + c1 + "," + x3 + "," + x2 + "," + x1;
      if (seen.has(k)) return;
      seen.add(k);
      if (x3) { if (c3) go(c3 - 1, c2, c1, x3 - 1, x2, x1); return; }
      if (x2) { if (c2) go(c3, c2 - 1, c1, 0, x2 - 1, x1); if (c3) go(c3 - 1, c2, c1 + 1, 0, x2 - 1, x1); return; }
      if (x1) {
        if (c1) go(c3, c2, c1 - 1, 0, 0, x1 - 1);
        if (c2) go(c3, c2 - 1, c1 + 1, 0, 0, x1 - 1);
        if (c3) go(c3 - 1, c2 + 1, c1, 0, 0, x1 - 1);
        return;
      }
      if (fits3(n1, n2, n3, bins[0] - bins[3] + c3, bins[1] - bins[4] + c2, bins[2] - bins[5] + c1)) found = true;
    })(bins[3], bins[4], bins[5], s3, s2, s1);
    if (spMemo.size > 50000) spMemo.clear();
    spMemo.set(key, found);
    return found;
  }

  /**
   * The LP bound of a fill: the fewest decoration slots any fill of `miss` can use, as a linear program with
   * fractional items (decorations any number of times, each cuff at most once). lp(cands, W).solve(miss, ctx) ->
   * {z, y, x}: z = a lower bound on the slots (Infinity: no fill at all), y = per wanted column the price of a point
   * (a dual vector: no decoration gives more than its size, see makePass "bank"), x = the LP's item amounts (an
   * order for the branches). ctx: {off, used} (items left out, uses so far, by place in cands), cuffCount,
   * cuffPoints, cuffHiden (the cuff room left), spCap (slots left in SP pieces: SP decorations go only there),
   * cap3 / cap23 (decorations of 3 slots, of 2 or 3 slots, that still fit the bins: fits3), capLeft (slots left).
   *
   * Rows: per short column sum(min(pts, miss) x) >= miss, and, since items come whole, a few rounded copies
   * sum(ceil(min(pts, miss) / k) x) >= ceil(miss / k) (Chvatal-Gomory: valid for every whole fill; they make the LP
   * see that 1 point short still takes an item). It is solved as its dual (max sum(rhs y) - room prices) by a
   * dictionary simplex. The bound returned is recomputed from the dual point after scaling it into the dual's
   * constraints, so it is a valid bound whatever the float error (weak duality); with no answer in the
   * iterations the bound is 0 (none).
   */
  var LP_CG_ROWS = 6, LP_MAX_PIVOTS = 5000, QUICK_DEPTH = 4;
  // a miss at or below this switches a column off (makePass limitCheck: a crowding tree the branch leaves free)
  var OFF_COL = -(1 << 19), COL_OFF = -(1 << 20);

  /** A dictionary simplex for max cost.v subject to A v <= b, v >= 0, with b >= 0 (the slack basis is feasible):
      A (m x nv, row-major), b, cost, rowLab, colLab are changed in place (the final dictionary: a row's basic
      variable is rowLab[i], valued b[i]; labels nv.. are the rows' slacks). Largest-coefficient entry, Bland's rule
      after a run of degenerate steps (no cycling). True when it reached the optimum within LP_MAX_PIVOTS (false:
      unbounded or out of steps; callers then take no bound). */
  function dictSimplex(A, b, cost, rowLab, colLab, m, nv, stats) {
    var degen = 0, i, j;
    for (var iter = 0; iter < LP_MAX_PIVOTS; iter++) {
      var e = -1;
      if (degen < 30) { var bc = 1e-9; for (j = 0; j < nv; j++) if (cost[j] > bc) { bc = cost[j]; e = j; } }
      else for (j = 0; j < nv; j++) if (cost[j] > 1e-9 && (e < 0 || colLab[j] < colLab[e])) e = j;   // Bland: no cycling
      if (e < 0) return true;
      var l = -1, best = Infinity;
      for (i = 0; i < m; i++) {
        var a = A[i * nv + e];
        if (a <= 1e-11) continue;
        var r = b[i] / a;
        if (r < best - 1e-12 || (r <= best + 1e-12 && rowLab[i] < rowLab[l])) { best = r; l = i; }
      }
      if (l < 0) { if (stats) stats.ray = e; return false; }   // unbounded along e (the caller may check the ray)
      degen = best < 1e-12 ? degen + 1 : 0;
      if (stats) stats.pivots++;
      var lo = l * nv, inv = 1 / A[lo + e];
      // the pivot row over the pivot; then every other row (and the cost row) less f times it, the pivot column set
      // after each (no branch in the inner loops)
      for (j = 0; j < nv; j++) A[lo + j] *= inv;
      A[lo + e] = inv;
      b[l] *= inv;
      var bl = b[l];
      for (i = 0; i < m; i++) {
        if (i === l) continue;
        var io = i * nv, f = A[io + e];
        if (f === 0) continue;
        for (j = 0; j < nv; j++) A[io + j] -= f * A[lo + j];
        A[io + e] = -f * inv;
        b[i] -= f * bl;
      }
      var ce = cost[e];
      for (j = 0; j < nv; j++) cost[j] -= ce * A[lo + j];
      cost[e] = -ce * inv;
      var tmp = rowLab[l]; rowLab[l] = colLab[e]; colLab[e] = tmp;
    }
    return false;
  }

  function makeLp(cands, W, packFrom) {
    if (packFrom === undefined) packFrom = W;
    var cutK = [];   // per column: the item points above 1, largest first (the divisors of the rounded rows)
    // packing columns (packFrom and up, makeFiller): rows sum(pts x) >= miss with points of both signs and any miss
    // (a crowding tree's room: see makePass limitFill); pushCap: per such column the most one slot (and one cuff) can
    // take from it, so a row no fill within the room left can break is left out (a relaxation)
    var pushRate = new Float64Array(W), pushCuff = new Float64Array(W);
    for (var t0 = 0; t0 < W; t0++) {
      if (t0 >= packFrom) {
        var pv = {};
        cands.forEach(function (c) { var a = Math.abs(c.pts[t0]); if (a > 1) pv[a] = true; });
        cutK.push(Object.keys(pv).map(Number).sort(function (a, b) { return b - a; }));
        cands.forEach(function (c) {
          if (c.pts[t0] >= 0) return;
          if (c.cuff) pushCuff[t0] = Math.max(pushCuff[t0], -c.pts[t0]);
          else pushRate[t0] = Math.max(pushRate[t0], -c.pts[t0] / c.size);
        });
        continue;
      }
      var vals = {};
      cands.forEach(function (c) { if (c.pts[t0] > 1) vals[c.pts[t0]] = true; });
      cutK.push(Object.keys(vals).map(Number).sort(function (a, b) { return b - a; }));
    }
    var stats = { solves: 0, pivots: 0, items: 0, rows: 0, infeasible: 0, ray: -1 };
    var bufA = new Float64Array(0), bufB = new Float64Array(0), bufC = new Float64Array(0), bufR = new Int32Array(0), bufL = new Int32Array(0);

    /** Whether some short column cannot be reached at all by the items ctx allows (the LP's "unbounded"). */
    function unreachable(miss, items) {
      for (var t = 0; t < W; t++) {
        if (miss[t] <= 0) continue;
        var deco = false, c1 = 0, c2 = 0;
        for (var k = 0; k < items.length; k++) {
          var c = items[k], v = c.pts[t];
          if (v <= 0) continue;
          if (!c.cuff) { deco = true; break; }
          if (v > c1) { c2 = c1; c1 = v; } else if (v > c2) c2 = v;
        }
        if (!deco && c1 + c2 < miss[t]) return true;   // two cuffs at most
      }
      return false;
    }

    function solve(miss, ctx) {
      stats.solves++;
      var rT = [], rK = [], rRhs = [], t, j, i;
      for (t = packFrom; t < W; t++) {
        if (miss[t] <= -(ctx.capLeft * pushRate[t] + ctx.cuffCount * pushCuff[t]) - 1e-9) continue;   // cannot bind
        rT.push(t); rK.push(1); rRhs.push(miss[t]);
        // rounded copies (Chvatal-Gomory, valid for whole fills whatever the signs): a tree with 9 points of room
        // takes four +2 decorations, not 4.5
        var pk = cutK[t];
        for (var q0 = 0; q0 < pk.length && q0 < LP_CG_ROWS; q0++) {
          if (miss[t] % pk[q0] === 0) continue;   // (no stronger than the row itself)
          rT.push(t); rK.push(pk[q0]); rRhs.push(Math.ceil(miss[t] / pk[q0]));
        }
      }
      var nPack = rT.length;
      for (t = 0; t < packFrom; t++) {
        if (miss[t] <= 0) continue;
        rT.push(t); rK.push(1); rRhs.push(miss[t]);
        var ks = cutK[t], added = 0;
        for (var q = 0; q < ks.length && added < LP_CG_ROWS; q++) {
          if (ks[q] >= miss[t] && q + 1 < ks.length && ks[q + 1] >= miss[t]) continue;   // the same "one item" row
          if (ks[q] >= miss[t] && ks[q] > 1 && miss[t] === 1) continue;
          rT.push(t); rK.push(ks[q]); rRhs.push(Math.ceil(miss[t] / ks[q]));
          added++;
        }
      }
      var ny = rT.length, y0 = new Float64Array(W);
      if (!ny) return { z: 0, y: y0, x: null, items: [] };
      // the items the node may take that give a short column something
      var items = [], places = [], hasCuff = false, hasSp = false, has3 = false, has2 = false;
      for (i = 0; i < cands.length; i++) {
        var c = cands[i];
        if (ctx.off && ctx.off[i]) continue;
        if (c.cuff) {
          if (ctx.cuffCount <= 0 || c.csize > ctx.cuffPoints || (!c.csize && ctx.cuffHiden <= 0)) continue;
        } else {
          if (ctx.used && ctx.used[i] >= c.max) continue;
          if (c.size > ctx.capLeft || (c.sp && c.size > ctx.spCap) || (c.size === 3 && ctx.cap3 <= 0) || (c.size >= 2 && ctx.cap23 <= 0)) continue;
        }
        var gives = false;
        for (j = 0; j < ny; j++) if (c.pts[rT[j]] > 0 && (j < nPack || miss[rT[j]] > 0)) { gives = true; break; }
        if (!gives) continue;
        items.push(c); places.push(i);
        if (c.cuff) hasCuff = true;
        else { if (c.sp) hasSp = true; if (c.size === 3) has3 = true; if (c.size >= 2) has2 = true; }
      }
      stats.items += items.length; stats.rows += ny;
      if (unreachable(miss, items)) return { z: Infinity, y: y0, x: null, items: items };
      // dual variables: the rows' y, then the cuff room (count, size points, Hiden: a, b, h), the SP room (s), the
      // 3-slot and 2-or-3-slot bins (r3, r2). A cuff is taken at most once: that bound (its own dual g) is left out
      // of the simplex (half the columns) and put back in the bound below, where each cuff's g is what it needs
      var vA = -1, vB = -1, vH = -1, vS = -1, v3 = -1, v2 = -1, nv = ny;
      if (hasCuff) { vA = nv++; vB = nv++; vH = nv++; }
      if (hasSp) vS = nv++;
      if (has3) v3 = nv++;
      if (has2) v2 = nv++;
      var m = items.length;
      // the dictionary, in buffers kept between solves (grown when too small)
      if (bufA.length < m * nv) bufA = new Float64Array(2 * m * nv);
      if (bufB.length < m) { bufB = new Float64Array(2 * m); bufR = new Int32Array(2 * m); }
      if (bufC.length < nv) { bufC = new Float64Array(2 * nv); bufL = new Int32Array(2 * nv); }
      var A = bufA, b = bufB, cost = bufC, rowLab = bufR, colLab = bufL;
      A.fill(0, 0, m * nv);
      cost.fill(0, 0, nv);
      for (j = 0; j < ny; j++) cost[j] = rRhs[j];
      if (hasCuff) { cost[vA] = -ctx.cuffCount; cost[vB] = -ctx.cuffPoints; cost[vH] = -ctx.cuffHiden; }
      if (hasSp) cost[vS] = -ctx.spCap;
      if (has3) cost[v3] = -ctx.cap3;
      if (has2) cost[v2] = -ctx.cap23;
      for (i = 0; i < m; i++) {
        var it = items[i], o = i * nv;
        for (j = 0; j < ny; j++) {
          var v = it.pts[rT[j]];
          if (j < nPack) { A[o + j] = rK[j] === 1 ? v : Math.ceil(v / rK[j]); continue; }   // (a packing row: points as they are)
          if (v <= 0) continue;
          v = Math.min(v, miss[rT[j]]);   // a whole item never needs to give more than what is missing
          A[o + j] = rK[j] === 1 ? v : Math.ceil(v / rK[j]);
        }
        if (it.cuff) {
          A[o + vA] = -1; A[o + vB] = -it.csize; if (!it.csize) A[o + vH] = -1;
          b[i] = 0;
        } else {
          if (it.sp) A[o + vS] = -it.size;
          if (it.size === 3) A[o + v3] = -1;
          if (it.size >= 2) A[o + v2] = -1;
          b[i] = it.size;
        }
        rowLab[i] = nv + i;
      }
      for (j = 0; j < nv; j++) colLab[j] = j;
      stats.ray = -1;
      var solved = dictSimplex(A, b, cost, rowLab, colLab, m, nv, stats);
      if (!solved) {
        // Unbounded (a ray of the dual) means no fractional fill at all, so none: kept only when the ray, checked
        // against the rows rebuilt from the items, proves it (Farkas: r >= 0, each item's row . r <= eps, and
        // rhs . r above what eps can add over any fill within the room: x <= slots left / size, a cuff once)
        if (stats.ray >= 0 && rayProves(stats.ray)) { stats.infeasible++; return { z: Infinity, y: y0, x: null, items: items }; }
        return { z: 0, y: y0, x: null, items: items };
      }
      function rayProves(e) {
        var r = new Float64Array(nv), q, jj;
        if (colLab[e] < nv) r[colLab[e]] = 1;
        for (q = 0; q < m; q++) if (rowLab[q] < nv) r[rowLab[q]] = Math.max(0, -A[q * nv + e]);
        var gain = 0;
        for (jj = 0; jj < ny; jj++) gain += rRhs[jj] * r[jj];
        if (hasCuff) gain -= ctx.cuffCount * r[vA] + ctx.cuffPoints * r[vB] + ctx.cuffHiden * r[vH];
        if (hasSp) gain -= ctx.spCap * r[vS];
        if (has3) gain -= ctx.cap3 * r[v3];
        if (has2) gain -= ctx.cap23 * r[v2];
        var slack = 0;
        for (q = 0; q < m; q++) {
          var it4 = items[q], a4 = 0;
          for (jj = 0; jj < ny; jj++) {
            var v4 = it4.pts[rT[jj]];
            if (jj < nPack) { a4 += (rK[jj] === 1 ? v4 : Math.ceil(v4 / rK[jj])) * r[jj]; continue; }
            if (v4 <= 0) continue;
            v4 = Math.min(v4, miss[rT[jj]]);
            a4 += (rK[jj] === 1 ? v4 : Math.ceil(v4 / rK[jj])) * r[jj];
          }
          if (it4.cuff) a4 -= r[vA] + it4.csize * r[vB] + (it4.csize ? 0 : r[vH]);
          else a4 -= (it4.sp ? it4.size * r[vS] : 0) + (it4.size === 3 ? r[v3] : 0) + (it4.size >= 2 ? r[v2] : 0);
          if (a4 > 0) slack += a4 * (it4.cuff ? 1 : Math.max(0, ctx.capLeft) / it4.size);
        }
        return gain > 1e-6 && gain > 2 * slack + 1e-9;
      }
      var val = new Float64Array(nv);
      for (i = 0; i < m; i++) if (rowLab[i] < nv) val[rowLab[i]] = Math.max(0, b[i]);
      // the bound from the dual point, scaled into the dual's constraints (valid whatever the float error)
      var act = new Float64Array(m), scale = 1;
      for (i = 0; i < m; i++) {
        var s = 0, o2 = i * nv, it2 = items[i];
        for (j = 0; j < ny; j++) {
          var v2v = it2.pts[rT[j]];
          if (j < nPack) { s += (rK[j] === 1 ? v2v : Math.ceil(v2v / rK[j])) * val[j]; continue; }
          if (v2v <= 0) continue;
          v2v = Math.min(v2v, miss[rT[j]]);
          s += (rK[j] === 1 ? v2v : Math.ceil(v2v / rK[j])) * val[j];
        }
        act[i] = s;
        if (!it2.cuff) {
          var lim = s - (it2.sp ? it2.size * val[vS] : 0) - (it2.size === 3 ? val[v3] : 0) - (it2.size >= 2 ? val[v2] : 0);
          if (lim / it2.size > scale) scale = lim / it2.size;
        }
      }
      var z = 0;
      for (j = 0; j < ny; j++) z += rRhs[j] * val[j];
      if (hasCuff) z -= ctx.cuffCount * val[vA] + ctx.cuffPoints * val[vB] + ctx.cuffHiden * val[vH];
      if (hasSp) z -= ctx.spCap * val[vS];
      if (has3) z -= ctx.cap3 * val[v3];
      if (has2) z -= ctx.cap23 * val[v2];
      z /= scale;
      var gSum = 0;
      if (hasCuff) {
        for (i = 0; i < m; i++) {
          if (!items[i].cuff) continue;
          var over = (act[i] - val[vA] - items[i].csize * val[vB] - (items[i].csize ? 0 : val[vH])) / scale;
          if (over > 0) gSum += over;
        }
        z -= gSum;
      }
      for (j = 0; j < ny; j++) y0[rT[j]] += val[j] / rK[j] / scale;
      // reduced costs (by place in cands): for every fill of this node, slots >= z + sum(rc x) (cuffs: those the bound
      // does not count as taken), so an item whose rc is above the slots left over the bound is in no such fill
      var rc = new Float64Array(cands.length);
      for (i = 0; i < m; i++) {
        var it3 = items[i];
        if (it3.cuff) {
          var ov = (act[i] - val[vA] - it3.csize * val[vB] - (it3.csize ? 0 : val[vH])) / scale;
          rc[places[i]] = ov < 0 ? -ov : 0;
        } else {
          var lim3 = act[i] - (it3.sp ? it3.size * val[vS] : 0) - (it3.size === 3 ? val[v3] : 0) - (it3.size >= 2 ? val[v2] : 0);
          rc[places[i]] = Math.max(0, it3.size - lim3 / scale);
        }
      }
      // the primal: each item's amount is its dual row's reduced cost
      var x = new Float64Array(cands.length);
      for (j = 0; j < nv; j++) if (colLab[j] >= nv) x[places[colLab[j] - nv]] = Math.max(0, -cost[j]);
      // the dual point, for quick() at the child nodes
      var dv = new Float64Array(ny);
      for (j = 0; j < ny; j++) dv[j] = val[j] / scale;
      var dual = { rT: rT, rK: rK, val: dv, nPack: nPack, a: hasCuff ? val[vA] / scale : 0, b: hasCuff ? val[vB] / scale : 0,
                   h: hasCuff ? val[vH] / scale : 0, g: gSum, s: hasSp ? val[vS] / scale : 0,
                   r3: has3 ? val[v3] / scale : 0, r2: has2 ? val[v2] / scale : 0 };
      return { z: Math.max(0, z - 1e-7), y: y0, x: x, items: items, dual: dual, rc: rc };
    }

    /** The bound a node's dual point gives at a child node (one item more, as many left out or more, less room): the
        child's items are among the node's, each with no more points in what is missing, so the point stays inside
        the child's dual constraints and its objective there is a valid bound (weak duality), with no simplex. Not
        below an item that takes points from a wanted column (a column then misses more: makeFiller NO_QUICK). */
    function quick(dual, miss, ctx) {
      var z = 0, rT = dual.rT, rK = dual.rK, val = dual.val;
      for (var j = 0; j < rT.length; j++) {
        var mt = miss[rT[j]];
        if (j < dual.nPack) z += val[j] * (rK[j] === 1 ? mt : Math.ceil(mt / rK[j]));   // (a packing row, whatever its sign)
        else if (mt > 0 && val[j]) z += val[j] * (rK[j] === 1 ? mt : Math.ceil(mt / rK[j]));
      }
      z -= ctx.cuffCount * dual.a + ctx.cuffPoints * dual.b + ctx.cuffHiden * dual.h + dual.g + ctx.spCap * dual.s +
           ctx.cap3 * dual.r3 + ctx.cap23 * dual.r2;
      return Math.max(0, z - 1e-7);
    }
    /** The bound a dual point of another node gives here (other items, other caps): each item's dual row is checked
        anew and the point scaled into all of them (as in solve), so the bound is valid; no simplex. */
    function rescaled(dual, miss, ctx) {
      var rT = dual.rT, rK = dual.rK, val = dual.val, scale = 1, z = 0, i, j, cuffAct = [], cuffIt = [];
      for (j = 0; j < rT.length; j++) {
        var mt = miss[rT[j]];
        if (j < dual.nPack) z += val[j] * (rK[j] === 1 ? mt : Math.ceil(mt / rK[j]));
        else if (mt > 0 && val[j]) z += val[j] * (rK[j] === 1 ? mt : Math.ceil(mt / rK[j]));
      }
      for (i = 0; i < cands.length; i++) {
        var c = cands[i];
        if (ctx.off && ctx.off[i]) continue;
        if (c.cuff) {
          if (ctx.cuffCount <= 0 || c.csize > ctx.cuffPoints || (!c.csize && ctx.cuffHiden <= 0)) continue;
        } else {
          if (ctx.used && ctx.used[i] >= c.max) continue;
          if (c.size > ctx.capLeft || (c.sp && c.size > ctx.spCap) || (c.size === 3 && ctx.cap3 <= 0) || (c.size >= 2 && ctx.cap23 <= 0)) continue;
        }
        var act = 0;
        for (j = 0; j < rT.length; j++) {
          var v = c.pts[rT[j]], mm = miss[rT[j]];
          if (j < dual.nPack) { act += (rK[j] === 1 ? v : Math.ceil(v / rK[j])) * val[j]; continue; }
          if (v <= 0 || mm <= 0 || !val[j]) continue;
          v = Math.min(v, mm);
          act += (rK[j] === 1 ? v : Math.ceil(v / rK[j])) * val[j];
        }
        if (c.cuff) { cuffAct.push(act); cuffIt.push(c); continue; }
        var lim = act - (c.sp ? c.size * dual.s : 0) - (c.size === 3 ? dual.r3 : 0) - (c.size >= 2 ? dual.r2 : 0);
        if (lim / c.size > scale) scale = lim / c.size;
      }
      z = (z - ctx.cuffCount * dual.a - ctx.cuffPoints * dual.b - ctx.cuffHiden * dual.h - ctx.spCap * dual.s -
           ctx.cap3 * dual.r3 - ctx.cap23 * dual.r2) / scale;
      for (i = 0; i < cuffAct.length; i++) {
        var over = (cuffAct[i] - dual.a - cuffIt[i].csize * dual.b - (cuffIt[i].csize ? 0 : dual.h)) / scale;
        if (over > 0) z -= over;
      }
      return Math.max(0, z - 1e-7);
    }
    return { solve: solve, quick: quick, rescaled: rescaled, stats: stats };
  }

  /**
   * The cheapest decorations and cuffs that reach every wanted total: fill(missing points per wanted column,
   * bins [A, B, C, As, Bs, Cs], maxUsed, accept) -> {cost, slotsUsed, picks: [candidate]} or null. A, B, C = the
   * set's bins of 3, 2 and 1 slots; As, Bs, Cs = those of them on SP pieces (an SP decoration fits only there:
   * hvmhfz_re part 404, 0x10babb10). Cheapest = fewest slots (one such fill: free slots rank sets, the number of
   * cuffs does not); null when no fill uses at most
   * maxUsed slots (default: all). Cuffs within the room the kept ones leave (room: cuffRoom): its places, size
   * points and Hiden cuff (hvmhfz_re part 360).
   *
   * Packing columns (packFrom and up, default none): rows sum(points x) >= miss whose points may have either sign
   * and whose miss may be below 0 (the room a crowding tree has: makePass limitCheck); the LP keeps them while they
   * can bind, a fill must meet them like the others.
   *
   * Exact branch and bound, no step limit: a node takes the short column with the fewest items left (then the one the
   * LP prices highest) and branches on each
   * item that gives it points, an item tried in one branch left out of the later ones (so every fill is met once);
   * a node stops when the LP bound (makeLp) says no fill of what is missing fits the slots left. Without accept the
   * answer is cached by the arguments (points alone decide; a "none within maxUsed" answer is kept as a lower
   * bound); with accept (a function of the picks: the calculator's verdict) it returns the cheapest fill accept
   * takes, uncached: every fill whose items are all needed is met, cheapest first in effect.
   */
  function makeFiller(cands, W, room, boundCands, packFrom) {
    if (packFrom === undefined) packFrom = W;
    var cuffMax = room.count, CUFF_POINTS = room.points, MAX_HIDEN = room.hiden;
    var rate = [], cuffBest = [], byCol = [];
    for (var t = 0; t < W; t++) {
      rate.push(0);
      var cuffs = [], list = [];
      cands.forEach(function (c, k) {
        if (c.pts[t] <= 0) return;
        list.push(k);
        if (c.size) rate[t] = Math.max(rate[t], c.pts[t] / c.size);
        else cuffs.push(c.pts[t]);
      });
      byCol.push(list);
      cuffs.sort(function (a, b) { return b - a; });
      cuffBest.push(cuffs.slice(0, cuffMax).reduce(function (s, v) { return s + v; }, 0));
    }
    // How many "slot-equivalents" one decoration slot can give across the wanted trees (1 unless a decoration
    // helps two trees): the walk's sum test.
    var multi = 1;
    cands.forEach(function (c) {
      if (!c.size) return;
      var s = 0;
      for (var u = 0; u < packFrom; u++) if (c.pts[u] > 0 && rate[u] > 0) s += c.pts[u] / rate[u];
      multi = Math.max(multi, s / c.size);
    });
    // the LP: on the items themselves, or on boundCands (a list that beats every item on points: its LP bound is the
    // same and it is smaller; then the node's left-out items are not left out of the LP, a weaker but valid bound)
    var lp = makeLp(boundCands || cands, W, packFrom);
    var cache = new Map();
    var stats = { calls: 0, hits: 0, nodes: 0, quick: 0, recentCut: 0, exact: 0, anticipated: 0, lp: lp.stats };
    var NC = cands.length;
    // per column: whether no item takes points from it (then a covered column's surplus never matters)
    var colNonneg = [];
    for (var u0 = 0; u0 < W; u0++) colNonneg.push(cands.every(function (c) { return c.pts[u0] >= 0; }));
    // items that take points from a wanted column: below one, a column can need more than at the node above, so an
    // ancestor's dual point may leave the child's dual constraints (quick then has no valid bound: NO_QUICK)
    var takes = new Uint8Array(NC), NO_QUICK = {};
    cands.forEach(function (c, k) { for (var u = 0; u < packFrom; u++) if (c.pts[u] < 0) takes[k] = 1; });   // (packing rows: uncapped, see quick)
    var value = new Float64Array(NC);   // an item's points in all, for ties in the branch order
    cands.forEach(function (c, k) { var s = 0; for (var u = 0; u < packFrom; u++) s += Math.max(0, c.pts[u]); value[k] = s / (c.size || 0.5); });
    byCol.forEach(function (list) { list.sort(function (a, b) { return value[b] - value[a] || a - b; }); });

    /** Leaves out (off) the items others beat on what is missing (see fill). */
    function rootReduce(miss, off) {
      var live = [];
      for (var k = 0; k < NC; k++) if (!off[k]) live.push(k);
      // capped points per live item; a beater must not be beaten itself (ties: the lower place stays)
      var cp = live.map(function (k) {
        var c = cands[k], v = new Float64Array(W);
        for (var u = 0; u < W; u++) v[u] = miss[u] <= OFF_COL ? 0 : colNonneg[u] ? (miss[u] > 0 ? Math.min(c.pts[u], miss[u]) : 0) : c.pts[u];
        return v;
      });
      var sum = cp.map(function (v) { var t = 0; for (var u = 0; u < W; u++) t += v[u]; return t; });
      var ord = live.map(function (_, i) { return i; }).sort(function (a, b) {
        var ca = cands[live[a]], cb = cands[live[b]];
        return sum[b] - sum[a] || ca.size - cb.size || ca.csize - cb.csize || ca.sp - cb.sp || live[a] - live[b];
      });
      var kept = [];
      ord.forEach(function (i) {
        var a = cands[live[i]], need2 = a.cuff ? 2 : 1, got = 0;
        if (!a.cuff && a.max !== Infinity) { kept.push(i); return; }   // counted ("only what I own"): kept
        for (var q = 0; q < kept.length && got < need2; q++) {
          var j = kept[q], b = cands[live[j]];
          if (b.cuff !== a.cuff || (!b.cuff && b.max !== Infinity)) continue;
          if (b.cuff ? (b.csize === 0) !== (a.csize === 0) || b.csize > a.csize : b.size > a.size || b.sp > a.sp) continue;
          var ge = true;
          for (var u = 0; u < W && ge; u++) if (cp[j][u] < cp[i][u]) ge = false;
          if (ge) got++;
        }
        if (got >= need2) off[live[i]] = 1;
        else kept.push(i);
      });
    }

    /** The crowd bound's per-tree rates (a decoration slot's least and most points, the cuffs' best one or two) over
        the items a fill with these bins can take. */
    function crowdRates(crowd, bins, off) {
      var n = crowd.n, lo = new Float64Array(n), hi = new Float64Array(n), cv = [];
      for (var j = 0; j < n; j++) cv.push([]);
      var big = bins[0] ? 3 : bins[1] ? 2 : 1;
      for (var k = 0; k < NC; k++) {
        var c = cands[k], sd = crowd.side[k];
        if (off[k] || !sd.length || (!c.cuff && c.size > big)) continue;
        for (var q = 0; q < sd.length; q += 2) {
          if (c.cuff) cv[sd[q]].push(sd[q + 1]);
          else { lo[sd[q]] = Math.min(lo[sd[q]], sd[q + 1] / c.size); hi[sd[q]] = Math.max(hi[sd[q]], sd[q + 1] / c.size); }
        }
      }
      var cLo1 = new Float64Array(n), cLo2 = new Float64Array(n), cHi1 = new Float64Array(n), cHi2 = new Float64Array(n);
      cv.forEach(function (v, j) {
        var neg = v.filter(function (x) { return x < 0; }).sort(function (a, b) { return a - b; });
        var pos = v.filter(function (x) { return x > 0; }).sort(function (a, b) { return b - a; });
        cLo1[j] = neg[0] || 0; cLo2[j] = (neg[0] || 0) + (neg[1] || 0);
        cHi1[j] = pos[0] || 0; cHi2[j] = (pos[0] || 0) + (pos[1] || 0);
      });
      return Object.assign({}, crowd, { lo: lo, hi: hi, cLo1: cLo1, cLo2: cLo2, cHi1: cHi1, cHi2: cHi2 });
    }

    function ctxFor(bins, n, s, spUsed, slots, K, cu, cp, ch, off, used) {
      return { off: off, used: used, cuffCount: cuffMax - cu, cuffPoints: CUFF_POINTS - cp, cuffHiden: MAX_HIDEN - ch,
               spCap: 3 * bins[3] + 2 * bins[4] + bins[5] - spUsed, cap3: bins[0] - n[2] - s[2],
               cap23: bins[0] + bins[1] - n[1] - n[2] - s[1] - s[2], capLeft: K - slots };
    }

    var lastRoot = null;   // rootBound's LP, which fill's root node then takes instead of solving it again
    // the duals of the last roots the LP ruled out (rootBound tries them first)
    var recent = [], RECENT = 4, RECENT_EVERY = 6, recentTurn = 0;
    /** The LP bound of a fill at its root: {lb: the fewest slots (Infinity: none), y}. */
    function rootBound(miss, bins, maxUsed) {
      var CAP = 3 * bins[0] + 2 * bins[1] + bins[2];
      var off = null;
      if (!bins[3] && !bins[4] && !bins[5]) { off = new Uint8Array(NC); cands.forEach(function (c, k) { if (c.sp) off[k] = 1; }); }
      var K = Math.min(CAP, maxUsed === undefined ? Infinity : maxUsed);
      var ctx = ctxFor(bins, [0, 0, 0], [0, 0, 0], 0, 0, K, 0, 0, 0, off, null);
      // a recent root's dual, checked anew here, often rules this one out too (no simplex, no new bank vector)
      // (every RECENT_EVERY-th such leaf still gets its own LP: its dual, a new bank vector, cuts higher up)
      if (++recentTurn % RECENT_EVERY !== 0) {
        for (var q = recent.length - 1; q >= 0; q--) {
          var zq = lp.rescaled(recent[q], miss, ctx);
          if (Math.ceil(zq - 1e-6) > K) { stats.recentCut++; return { lb: Math.ceil(zq - 1e-6), y: null }; }
        }
      }
      var r = lp.solve(miss, ctx);
      lastRoot = { key: Array.prototype.join.call(miss, ",") + "|" + bins.join(",") + "|" + K, r: r };
      var lb = r.z === Infinity ? Infinity : Math.ceil(r.z - 1e-6);
      if (lb > K && r.dual) { recent.push(r.dual); if (recent.length > RECENT) recent.shift(); }
      return { lb: lb, y: r.y };
    }

    function fill(miss, bins, maxUsed, accept, crowd, stepCap) {
      if (maxUsed === undefined) maxUsed = Infinity;
      var key = Array.prototype.join.call(miss, ",") + "|" + bins.join(",");
      var was = null;
      if (!accept) {
        stats.calls++;
        was = cache.get(key);
        if (was) {
          if (was.sol) { stats.hits++; return was.sol.slotsUsed <= maxUsed ? was.sol : null; }
          if (was.lb > maxUsed) { stats.hits++; return null; }
        }
      } else stats.exact++;
      var CAP = 3 * bins[0] + 2 * bins[1] + bins[2], K0 = Math.min(CAP, maxUsed);
      var d = new Float64Array(W);
      for (var i = 0; i < W; i++) d[i] = miss[i];
      var off = new Uint8Array(NC), used = new Int32Array(NC);
      if (!bins[3] && !bins[4] && !bins[5]) cands.forEach(function (c, k) { if (c.sp) off[k] = 1; });
      // at the root, without accept: an item another one beats on what is missing (capped there, no bigger, the same
      // kind, not SP when it is not; a cuff needs two such: each is taken once) is never needed (swap it): left out
      if (!accept) rootReduce(miss, off);
      var noSp = null;   // boundCands: SP ones left out of the LP when the set has no SP bins
      if (boundCands && !bins[3] && !bins[4] && !bins[5]) { noSp = new Uint8Array(boundCands.length); boundCands.forEach(function (c, k) { if (c.sp) noSp[k] = 1; }); }
      // lim: the most slots a better fill may use (a fill with the fewest slots is the answer: free slots rank sets,
      // the cuffs' count does not)
      var lim = K0, bestC = 0, bestPick = null, pick = [], pickK = [];
      var n = [0, 0, 0], s = [0, 0, 0];
      // the crowd (accept only): the points in the crowding trees so far; the rates of the items this fill can take
      // (not SP ones without SP bins, nor ones bigger than the bins)
      var tot = crowd ? Float64Array.from(crowd.base) : null;
      if (crowd) crowd = crowdRates(crowd, bins, off);

      /** How many crowding trees may have a skill in any fill below this node: crowd.allow (the most the set's limit
          can be) less what only a cuff the fill can no longer take would give. The Skill Slots Up cuff raises the
          limit only as the set's Zenith cuff (the first cuff with a Zenith skill: hvmhfz_re part 360), so not once
          another Zenith cuff is taken, nor while a Zenith column of another group still misses points (only that cuff
          can give them; decorations give none), nor without the cuff room for it; a wanted Tech skill's place needs
          a Hiden cuff of its tree. */
      function allowAt(cu, cp, ch) {
        var a = crowd.allow, zk = crowd.zkind, q, f;
        if (crowd.ssuOpt) {
          var zf = -1;
          for (q = 0; q < pickK.length && zf < 0; q++) if (zk[pickK[q]] & 1) zf = zk[pickK[q]];
          var ok = zf >= 0 ? (zf & 2) !== 0 : cu < cuffMax && CUFF_POINTS - cp >= crowd.ssuCuffSize;
          if (ok && zf < 0) for (q = 0; q < W; q++) if (crowd.otherZ[q] && d[q] > 0) { ok = false; break; }
          if (!ok) a -= crowd.ssuOpt;
        }
        if (crowd.techOpt) {
          var hf = -1;
          for (q = 0; q < pickK.length; q++) { f = zk[pickK[q]]; if (f & 4) hf = Math.max(hf, f); }
          if (!(hf >= 0 ? (hf & 8) !== 0 : cu < cuffMax && ch < MAX_HIDEN)) a -= crowd.techOpt;
        }
        return a;
      }

      /** Whether, whatever the slots and cuffs left add, more crowding trees certainly have a skill than allowed.
          add (optional): per crowding tree, points the fill certainly adds (see anticipated). */
      function crowdCut(slots, cu, cp, ch, add) {
        var rem = lim - slots, cl = cuffMax - cu, cnt = 0, allow = allowAt(cu, cp, ch);
        if (allow < 0) return true;
        for (var j = 0; j < crowd.n; j++) {
          var a = Math.floor(tot[j] + (add ? add[j] : 0) + rem * crowd.lo[j] + (cl >= 2 ? crowd.cLo2[j] : cl === 1 ? crowd.cLo1[j] : 0));
          var b = Math.ceil(tot[j] + rem * crowd.hi[j] + (cl >= 2 ? crowd.cHi2[j] : cl === 1 ? crowd.cHi1[j] : 0));
          if (crowd.certain(j, a, b) && ++cnt > allow) return true;
        }
        return false;
      }
      /** Points every fill below this node certainly adds to each crowding tree from the decorations and cuffs it
          still needs for its short wanted columns (null when none): when every item that may still give column t
          points (not left out, fits the room left) also gives tree j points, at least rho = min(side j / min(points
          t, missing t)) each, the fill adds at least rho * missing t to j through them (the items giving t give
          missing t points at least, counted at most missing t each). The items that take points from j count in
          crowdCut's own range (crowd.lo, the cuffs), so this is added to its low end only. */
      var hitN = new Int32Array(crowd ? crowd.n : 0), hitR = new Float64Array(crowd ? crowd.n : 0), hitT = [];
      var addBuf = new Float64Array(crowd ? crowd.n : 0);
      function anticipated(slots, cu, cp, ch) {
        var any = false, q, j;
        addBuf.fill(0);
        for (var t = 0; t < W; t++) {
          var dt = d[t];
          if (dt <= 0) continue;
          var col = byCol[t], nItems = 0;
          for (var k = 0; k < col.length; k++) {
            var ki = col[k], c = cands[ki];
            if (off[ki] || used[ki] >= c.max) continue;
            if (c.cuff ? cu >= cuffMax || cp + c.csize > CUFF_POINTS || (!c.csize && ch >= MAX_HIDEN) : slots + c.size > lim) continue;
            var pc = Math.min(c.pts[t], dt), sd = crowd.side[ki];
            for (q = 0; q < sd.length; q += 2) {
              j = sd[q];
              if (sd[q + 1] <= 0 || hitN[j] !== nItems) continue;
              if (!nItems) { hitT.push(j); hitR[j] = sd[q + 1] / pc; } else hitR[j] = Math.min(hitR[j], sd[q + 1] / pc);
              hitN[j]++;
            }
            nItems++;
            if (nItems > 1 && !hitT.length) break;
          }
          if (!nItems) return null;   // (no item gives it: the LP above has no fill)
          for (q = 0; q < hitT.length; q++) {
            j = hitT[q];
            if (hitN[j] === nItems && hitR[j] * dt > addBuf[j]) { addBuf[j] = hitR[j] * dt; any = true; }
            hitN[j] = 0;
          }
          hitT.length = 0;
        }
        return any ? addBuf : null;
      }
      /** Whether item k moves a crowding tree that has a skill now toward none (see the refused case in rec). */
      function toward(k) {
        var sd = crowd.side[k];
        for (var j = 0; j < sd.length; j += 2) {
          var x = tot[sd[j]], v = sd[j + 1];
          if (((x > 0 && v < 0) || (x < 0 && v > 0)) && crowd.certain(sd[j], x, x)) return true;
        }
        return false;
      }
      function addSide(k, sign) {
        var sd = crowd.side[k];
        for (var j = 0; j < sd.length; j += 2) tot[sd[j]] += sign * sd[j + 1];
      }

      /** Tries item ki in a child node (when it fits); false when it does not fit. */
      function tryItem(ki, slots, spUsed, cu, cp, ch, pd) {
        var c = cands[ki], u, ok;
        if (c.cuff) {
          ok = cu < cuffMax && cp + c.csize <= CUFF_POINTS && (c.csize > 0 || ch < MAX_HIDEN);
        } else if (slots + c.size > lim) ok = false;
        else {
          (c.sp ? s : n)[c.size - 1]++;
          ok = fitsTyped(n[0], n[1], n[2], s[0], s[1], s[2], bins);
          (c.sp ? s : n)[c.size - 1]--;
        }
        if (!ok) return;
        for (u = 0; u < W; u++) d[u] -= c.pts[u];
        if (tot) addSide(ki, 1);
        used[ki]++;
        pick.push(c);
        pickK.push(ki);
        if (takes[ki]) duals.push(NO_QUICK);   // (it takes points: the duals above stop being valid below, see quick)
        if (c.cuff) rec(slots, spUsed, cu + 1, cp + c.csize, ch + (c.csize ? 0 : 1), pd);
        else {
          (c.sp ? s : n)[c.size - 1]++;
          rec(slots + c.size, spUsed + (c.sp ? c.size : 0), cu, cp, ch, pd);
          (c.sp ? s : n)[c.size - 1]--;
        }
        if (takes[ki]) duals.pop();
        pick.pop();
        pickK.pop();
        used[ki]--;
        if (tot) addSide(ki, -1);
        for (u = 0; u < W; u++) d[u] += c.pts[u];
      }

      /** A decoration's reduced cost at a dual point of the LP (makeLp solve: scaled into its constraints). */
      function rcOf(dual, c) {
        var act = 0, rT = dual.rT, rK = dual.rK, val = dual.val;
        for (var j = 0; j < rT.length; j++) {
          var v = c.pts[rT[j]], mm = d[rT[j]];
          if (j < dual.nPack) { act += (rK[j] === 1 ? v : Math.ceil(v / rK[j])) * val[j]; continue; }
          if (v <= 0 || mm <= 0 || !val[j]) continue;
          v = Math.min(v, mm);
          act += (rK[j] === 1 ? v : Math.ceil(v / rK[j])) * val[j];
        }
        return c.size - (act - (c.sp ? c.size * dual.s : 0) - (c.size === 3 ? dual.r3 : 0) - (c.size >= 2 ? dual.r2 : 0));
      }

      function dominatedBy(ki, earlier) {   // (see the sibling cut in rec)
        var a = cands[ki];
        for (var q = 0; q < earlier.length; q++) {
          var b = cands[earlier[q]];
          if (b.cuff !== a.cuff) continue;
          if (b.cuff ? (b.csize === 0) !== (a.csize === 0) || b.csize > a.csize : b.size > a.size || b.sp > a.sp) continue;
          var ge = true;
          for (var u = 0; u < W && ge; u++) {
            if (d[u] <= OFF_COL) continue;   // (a column switched off: it never binds)
            if (colNonneg[u]) { if (d[u] > 0 && Math.min(b.pts[u], d[u]) < Math.min(a.pts[u], d[u])) ge = false; }
            else if (b.pts[u] < a.pts[u]) ge = false;
          }
          if (ge) return true;
        }
        return false;
      }

      function rec(slots, spUsed, cu, cp, ch, pd) {
        stats.nodes++;
        if (tick !== null && (++tickCount & 255) === 0) tick();
        if (stepLimit && ++steps > stepLimit) { over = true; return; }
        if (over) return;
        var short = false, k, u;
        if (tot && crowdCut(slots, cu, cp, ch)) return;
        for (u = 0; u < W; u++) {
          if (d[u] <= 0) continue;
          short = true;
          // one column alone: the cuffs left, then its best decoration rate
          var r0 = d[u] - (cu >= cuffMax ? 0 : cuffBest[u]);
          if (r0 > 0 && (!rate[u] || slots + Math.ceil(r0 / rate[u] - 1e-9) > lim)) return;
        }
        if (!short) {
          if (slots > lim) return;
          if (!accept || accept(pick)) { lim = slots - 1; bestC = cu; bestPick = pick.slice(); return; }
          if (!tot) return;
          // refused (the limit): only an item that moves a crowding tree with a skill toward none, or a cuff that
          // raises the limit, can help. (Items that do neither leave every such tree with its skill and the limit as
          // it is, so a fill refused here stays refused with them: an accepted fill below this one holds one of these
          // items, and is met in that item's branch, the earlier ones left out as usual.)
          var offH = [];
          for (k = 0; k < NC; k++) {
            if (off[k] || !crowd.helper[k] || used[k] >= cands[k].max) continue;
            if (!crowd.raise[k] && !toward(k)) continue;
            tryItem(k, slots, spUsed, cu, cp, ch, null);
            off[k] = 1;
            offH.push(k);
          }
          for (k = 0; k < offH.length; k++) off[offH[k]] = 0;
          return;
        }
        var ctx = ctxFor(bins, n, s, spUsed, slots, lim, cu, cp, ch, boundCands ? noSp : off, boundCands ? null : used);
        // the duals of the node's nearest ancestors first (items only drop out and room only shrinks down a branch, so
        // they stay valid): often enough, and no simplex
        for (var a2 = duals.length - 1; a2 >= 0 && a2 >= duals.length - QUICK_DEPTH; a2--) {
          if (duals[a2] === NO_QUICK) break;
          if (slots + Math.ceil(lp.quick(duals[a2], d, ctx) - 1e-6) > lim) { stats.quick++; return; }
        }
        var r = null;
        if (!pick.length && !boundCands && lastRoot && lastRoot.key === rootKey) r = lastRoot.r;
        else r = lp.solve(d, ctx);
        if (r.z === Infinity) return;
        var lb = Math.ceil(r.z - 1e-6);
        if (slots + lb > lim) return;
        // reduced-cost fixing: an item whose reduced cost is above the slots left over the LP bound is in no fill of
        // this node within lim (slots >= z + sum(rc x)): left out below (the LP's own items only: not with boundCands)
        // (with boundCands: the decorations' reduced costs from the same dual point, which every item meets: each is
        // beaten on points by one of boundCands)
        var fixed = null, gap = lim - slots - r.z + 1e-6;
        if (r.rc && !boundCands) {
          for (k = 0; k < NC; k++) {
            if (off[k] || r.rc[k] <= gap) continue;
            off[k] = 1;
            (fixed || (fixed = [])).push(k);
          }
        } else if (r.dual && boundCands && gap < 3) {
          // (only when every decoration meets the dual point, rc >= 0: then slots >= z + sum(rc x) holds here too)
          var rcs = new Float64Array(NC), okRc = true;
          for (k = 0; k < NC && okRc; k++) if (!cands[k].cuff) { rcs[k] = rcOf(r.dual, cands[k]); if (rcs[k] < -1e-9) okRc = false; }
          for (k = 0; okRc && k < NC; k++) {
            if (off[k] || cands[k].cuff || rcs[k] <= gap) continue;
            off[k] = 1;
            (fixed || (fixed = [])).push(k);
          }
        }
        // the crowding trees the decorations and cuffs still needed certainly push up
        if (tot) {
          var add = anticipated(slots, cu, cp, ch);
          if (add && crowdCut(slots, cu, cp, ch, add)) {
            stats.anticipated++;
            if (fixed) for (k = 0; k < fixed.length; k++) off[fixed[k]] = 0;
            return;
          }
        }
        // branch on the short column with the fewest items left that give it points (fail first: fewer branches),
        // then the one the LP prices highest
        var t = -1, tv = 0, tn = Infinity;
        for (u = 0; u < W; u++) {
          if (d[u] <= 0) continue;
          var cnt = 0, cl = byCol[u];
          for (k = 0; k < cl.length; k++) if (!off[cl[k]] && used[cl[k]] < cands[cl[k]].max) cnt++;
          var pv = r.y[u] * d[u] + 1e-9 * d[u] / (rate[u] || 0.01);
          if (cnt < tn || (cnt === tn && pv > tv)) { tn = cnt; tv = pv; t = u; }
        }
        var opts = [];
        var col = byCol[t];
        for (k = 0; k < col.length; k++) {
          var ci = col[k];
          if (off[ci] || used[ci] >= cands[ci].max) continue;
          opts.push(ci);
        }
        var x = boundCands ? null : r.x;
        // by the LP's amounts, then points per slot (byCol is in that second order already)
        if (x) opts.sort(function (a, b2) { return x[b2] - x[a] || value[b2] - value[a] || a - b2; });
        var offed = [];
        for (k = 0; k < opts.length; k++) {
          var ki = opts[k];
          // an earlier branch's item that gives at least this one's points in every short column (and fits wherever
          // it fits) makes this branch needless: a fill with this item and not that one stays a fill with the swap,
          // which that branch met (not with accept: the calculator also sees the other trees)
          if (!accept && dominatedBy(ki, offed)) continue;
          if (r.dual) duals.push(r.dual);
          tryItem(ki, slots, spUsed, cu, cp, ch, r.dual);
          if (r.dual) duals.pop();
          off[ki] = 1;   // the later branches leave it out: each fill is met once
          offed.push(ki);
        }
        for (k = 0; k < offed.length; k++) off[offed[k]] = 0;
        if (fixed) for (k = 0; k < fixed.length; k++) off[fixed[k]] = 0;
      }
      var rootKey = key + "|" + K0, duals = [];
      var steps = 0, over = false, stepLimit = accept ? stepCap || CHECKED_FILL_STEPS : 0;
      if (K0 >= 0) rec(0, 0, 0, 0, 0, null);
      lastRoot = null;
      var out = null;
      if (over && !bestPick) return { unsettled: true };   // (accept only, over its step limit: see CHECKED_FILL_STEPS)
      if (bestPick) {
        var slotsUsed = 0;
        bestPick.forEach(function (c) { slotsUsed += c.size; });
        out = { cost: slotsUsed * SLOT_COST + bestC, slotsUsed: slotsUsed, picks: bestPick, overLimit: over };
      }
      if (!accept) {
        if (cache.size >= FILL_CACHE_MAX) cache.clear();   // memory: a long search keeps the newest answers
        cache.set(key, out ? { sol: out, lb: out.slotsUsed } : { sol: null, lb: Math.max(K0 + 1, was ? was.lb : 0) });
      }
      return out;
    }
    /** What an earlier fill (on points, exact) already says of these totals and bins: {lb: the fewest slots a fill
        takes (no fill has fewer)}, or null when none was asked yet. */
    function known(miss, bins) {
      var was = cache.get(Array.prototype.join.call(miss, ",") + "|" + bins.join(","));
      return was ? { lb: was.sol ? was.sol.slotsUsed : was.lb } : null;
    }
    /** Notes that no fill of these totals and bins uses fewer than lb slots (rootBound said so): known() then answers
        it. */
    function noteBound(miss, bins, lb) {
      var key = Array.prototype.join.call(miss, ",") + "|" + bins.join(","), was = cache.get(key);
      if (was && (was.sol || was.lb >= lb)) return;
      if (cache.size >= FILL_CACHE_MAX) cache.clear();
      cache.set(key, { sol: null, lb: lb });
    }
    return { fill: fill, rootBound: rootBound, known: known, noteBound: noteBound, rate: rate, cuffBest: cuffBest, multi: multi, stats: stats };
  }

  /** Puts decorations into bins ([{owner, cap, sp}]): an SP decoration only in an SP piece's bin. Exact (a small
      search; a set has at most six bins). Returns owner -> [item ids] or null. */
  function placeDecos(picks, bins) {
    var items = picks.slice().sort(function (a, b) { return b.sp - a.sp || b.size - a.size || a.it.item - b.it.item; });
    var room = bins.map(function (b) { return b.cap; });
    var put = [];
    function go(k) {
      if (k === items.length) return true;
      var c = items[k];
      for (var i = 0; i < bins.length; i++) {
        if (room[i] < c.size || (c.sp && !bins[i].sp)) continue;
        room[i] -= c.size; put[k] = i;
        if (go(k + 1)) return true;
        room[i] += c.size;
      }
      return false;
    }
    if (!go(0)) return null;
    var out = {};
    bins.forEach(function (b) { out[b.owner] = []; });
    items.forEach(function (c, k) { out[bins[put[k]].owner].push(c.it.item); });
    return out;
  }

  // ---- checking a set ------------------------------------------------------------------------------------

  /** calc's tables on the loaded data with the query's weapon. */
  function tablesFor(Q) {
    var w = Q.weapon || (Q.weaponSlots ? Calc.anyWeapon(Q.weaponSlots) : null);
    var wrow = w ? { "class": Q.cls, zenith: w.zenith || 0, tower: w.tower ? 1 : 0, slots: w.slots, auto: w.auto || 0 } : null;
    return {
      R: D.R,
      armour: function (slot, id) { var p = D.byId[slot][id]; return p ? p.row : null; },
      deco: function (item) { var it = D.items[item]; return it ? it.row : null; },
      weapon: function (kind, id) { return w && w.id === id ? wrow : null; }
    };
  }

  /** The skill ids a calc result lists that take effect (active, automatic, Tower Deco). */
  function listed(c, cls) {
    var out = c.active.map(function (a) { return a[0]; })
      .concat(c.automatic.map(function (a) { return a[1]; }), c.tower.map(function (t) { return t[0]; }));
    return out.filter(function (s) { return cls < 0 || !D.R.noEffect(s, cls); });
  }

  /** Whether a calc result meets one wanted skill: the tree's skill from points is active with at least the
      wanted points, or an automatic or Tower Deco skill of the tree is at least the wanted level. */
  function meets(c, w, cls) {
    var R = D.R;
    if (w.zgroup) {
      // a Zenith skill: lit, and its group's skill at least the wanted one
      var Z = R.raw.zenith, row = Z.groups[w.zgroup], at = row.indexOf(row[w.need - 1]);
      return c.zenith.some(function (z) {
        return z[1] && Z.skills[z[0]] && Z.skills[z[0]].group === w.zgroup && row.indexOf(z[0]) >= at;
      });
    }
    var ids = listed(c, cls);
    var fromPoints = R.skillFor(w.tree, c.points[w.tree] || 0);
    if (fromPoints && (c.points[w.tree] || 0) >= w.need && c.active.some(function (a) { return a[0] === fromPoints; }) &&
        ids.indexOf(fromPoints) !== -1) return true;
    var levels = positiveLevels(R.tree(w.tree));
    var others = c.automatic.map(function (a) { return a[1]; }).concat(c.tower.map(function (t) { return t[0]; }));
    return others.some(function (s) {
      if (ids.indexOf(s) === -1 || R.treeOf(s) !== w.tree) return false;
      var l = levels.filter(function (x) { return x.skill === s; })[0];
      return !!l && l.points >= w.need;
    });
  }

  /** Negative skills and other positive skills (from points) of a calc result. */
  function sideSkills(c, wanted) {
    var neg = 0, extra = 0;
    c.active.forEach(function (a) {
      if (a[2] < 200) { neg++; return; }
      var tree = D.R.treeOf(a[0]);
      if (!wanted.some(function (w) { return w.tree === tree; })) extra++;
    });
    return { negatives: neg, extras: extra + c.automatic.length };
  }

  /** The ranking (best first): more wanted skills met, more defence, more free slots, fewer negative skills, more
      other skills; then the pieces' ids and the cuffs, in slot order, lowest first (a fixed order for ties). */
  function rank(a, b) {
    return (b.metCount - a.metCount) || (b.defence - a.defence) || (b.freeSlots - a.freeSlots) ||
      (a.negatives - b.negatives) || (b.extras - a.extras) || compareIds(a.ids, b.ids);
  }

  function compareIds(a, b) {
    for (var i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return a.length - b.length;
  }

  // ---- the search ----------------------------------------------------------------------------------------

  /**
   * One exhaustive branch and bound over the armour for a list of wanted skills (armourWanted; gems already chose
   * theirs). Every armour combination is ruled in or out; the bounds and the piece cuts below never drop a set that
   * belongs in the best keep.max. Pausable: step(deadline) runs until the deadline (true = finished).
   */
  function makePass(Q, allowed, armourWanted, gems, keep) {
    var R = D.R, W = armourWanted.length, N = SLOTS.length, NK = keep.max;
    // the skill limit (part 361): the wanted normal skills must fit 10, +1/+2 for 3/5 G-rank or Zenith pieces, +
    // Skill Slots Up (pieces, a kept weapon, one Zenith cuff); a wanted Tech skill from a Hiden cuff takes no slot
    var room = R.room, ssuG = room.slotsUpGroup;
    var techFree = armourWanted.some(function (w) { return w.orig && w.orig.hidenTech; }) ? 1 : 0;
    var techTree = techFree ? armourWanted.filter(function (w) { return w.orig && w.orig.hidenTech; })[0].tree : 0;
    var normalWanted = armourWanted.filter(function (w) { return w.tree; }).length;
    var needSlots = normalWanted - techFree;
    var limitBound = needSlots > room.base;
    var need = armourWanted.map(function (w) { return w.need; });
    var weapon = Q.weapon;
    var wCap = weapon ? (weapon.tower ? 0 : weapon.slots) : Q.weaponSlots;
    var wDef = weapon ? weapon.defense || 0 : 0;
    var T = tablesFor(Q);

    // ---- what each piece brings ----
    var BIG = 1 << 20;   // a column an automatic skill meets on its own
    var treeOrder = {}, lastWanted = -1, isWanted = {};
    R.trees.forEach(function (t, i) { if (treeOrder[t.id] === undefined) treeOrder[t.id] = i; });
    armourWanted.forEach(function (w) { if (w.tree) { isWanted[w.tree] = true; lastWanted = Math.max(lastWanted, treeOrder[w.tree]); } });
    // trees whose skills can push a wanted one out of the limit: the others before the last wanted one in table
    // order (the game keeps the first skills of the table; later ones drop first)
    var before = {};
    R.trees.forEach(function (t) { if (!isWanted[t.id] && treeOrder[t.id] < lastWanted) before[t.id] = true; });

    // decorations and cuffs: the cheapest fill on points from the reduced list; the calculator-checked fill (a set
    // the calculator refused with that fill: the skill limit) from the items reduced only among the same side: the
    // same points in every tree before the last wanted one, and for a cuff the same skills and Zenith skill (a cuff
    // can raise the limit: Skill Slots Up, a Hiden cuff's Tech skill). Items with no wanted points that could switch
    // off a crowding skill are in that list too. SP decorations go only in SP pieces (hvmhfz_re part 404): a fill
    // uses them only with SP bins.
    function limitCuff(it) {
      return it.kind === "c" && (zenithPoints(it.zenith, ssuG) > 0 ||
                                 (it.slots === 0 && it.skills.some(function (pr) { return R.isTechTree(pr[0]); })));
    }
    function sideOf(it, asKey) {
      var pairs = it.skills.filter(function (pr) { return before[pr[0]] && pr[1]; });
      if (!asKey) return pairs.length > 0 || limitCuff(it);
      return pairs.map(function (pr) { return pr[0] + ":" + pr[1]; }).sort().join(",") +
        (it.kind === "c" ? "|c" + (it.zenith || 0) + "|" + JSON.stringify(it.skills) : "");
    }
    var dc = decoCandidates(Q, armourWanted, sideOf);
    var spDecos = dc.all.some(function (c) { return c.sp; });
    var filler = makeFiller(dc.reduced, W, Q.cuffRoom), exactFiller = makeFiller(dc.exact, W, Q.cuffRoom, dc.reduced);
    var bound = filler;   // the bounds take every item, SP ones too
    function autoMeets(skill, w) {
      if (!skill || !w.tree || R.treeOf(skill) !== w.tree || (Q.cls >= 0 && R.noEffect(skill, Q.cls))) return false;
      var l = positiveLevels(R.tree(w.tree)).filter(function (x) { return x.skill === skill; })[0];
      return !!l && l.points >= w.need;
    }
    var lists0 = SLOTS.map(function (slot) {
      return allowed[slot].map(function (c0) {
        var c = Object.assign({}, c0);
        var wp = c.p ? wantedPoints(c.p.skills, armourWanted) : { pts: new Int32Array(W), neg: 0 };
        if (c.p && c.p.zenith) for (var z = 0; z < W; z++) if (armourWanted[z].zgroup) wp.pts[z] += zenithPoints(c.p.zenith, armourWanted[z].zgroup);
        c.auto = false;
        if (c.p && c.p.auto) for (var t = 0; t < W; t++) if (autoMeets(c.p.auto, armourWanted[t])) { wp.pts[t] = BIG; c.auto = true; }
        c.pts = wp.pts;
        c.neg = wp.neg;
        c.sp = c.p && c.p.sp ? 1 : 0;
        c.lim = { g: c.p ? c.p.limitKind & 1 : 0, z: c.p ? (c.p.limitKind >> 1) & 1 : 0, ssu: c.p ? zenithPoints(c.p.zenith, ssuG) : 0 };
        c.id = c.p ? c.p.id : 0;
        c.unw = [];
        if (c.p) c.p.skills.forEach(function (pr) { if (before[pr[0]] && pr[1]) c.unw.push(pr); });
        c.unw.sort(function (a, b) { return a[0] - b[0]; });
        return c;
      });
    });

    // ---- ranges: the most and least points a tree can get from everything but one slot's piece ----
    var maxCap = wCap;
    lists0.forEach(function (list) { var m = 0; list.forEach(function (c) { m = Math.max(m, c.slots); }); maxCap += m; });
    var keptPts = {};
    Q.cuffs.forEach(function (it) { it.skills.forEach(function (pr) { keptPts[pr[0]] = (keptPts[pr[0]] || 0) + pr[1]; }); });
    var fillLo = {}, fillHi = {};   // decorations (per slot, times the most slots) and the free cuffs
    (function () {
      var dLo = {}, dHi = {}, cLo = {}, cHi = {};
      dc.all.forEach(function (c) {
        c.it.skills.forEach(function (pr) {
          if (c.cuff) { cLo[pr[0]] = Math.min(cLo[pr[0]] || 0, pr[1]); cHi[pr[0]] = Math.max(cHi[pr[0]] || 0, pr[1]); }
          else { var r = pr[1] / c.size; dLo[pr[0]] = Math.min(dLo[pr[0]] || 0, r); dHi[pr[0]] = Math.max(dHi[pr[0]] || 0, r); }
        });
      });
      var trees = {};
      [dLo, dHi, cLo, cHi].forEach(function (m) { Object.keys(m).forEach(function (k) { trees[k] = true; }); });
      Object.keys(trees).forEach(function (k) {
        fillLo[k] = Math.floor((dLo[k] || 0) * maxCap) + Q.cuffRoom.count * (cLo[k] || 0);
        fillHi[k] = Math.ceil((dHi[k] || 0) * maxCap) + Q.cuffRoom.count * (cHi[k] || 0);
      });
    })();
    // per wanted column: the most points any fill (decorations in every slot, the free cuffs) can take from it. A set's
    // surplus over a need counts for the fill (a decoration that takes 2 Evasion is free while the pieces give 2 more
    // than needed), up to this: more surplus than that is the same to every fill
    var fillTake = need.map(function (_, t) {
      var dLo = 0, cLo = 0;
      dc.all.concat(dc.exact).forEach(function (c) {
        if (c.cuff) cLo = Math.min(cLo, c.pts[t]);
        else dLo = Math.min(dLo, c.pts[t] / c.size);
      });
      return Math.ceil(-dLo * maxCap) - Q.cuffRoom.count * cLo;
    });
    // per slot and tree: the least and most points of its pieces (0 when a piece has none)
    var pLo = [], pHi = [];
    lists0.forEach(function (list) {
      var lo = {}, hi = {}, has = {};
      list.forEach(function (c) {
        if (!c.p) return;
        var sk = c.p.skills;
        for (var a = 0; a < sk.length; a++) {   // each tree once, its points added up
          var k = sk[a][0], v = sk[a][1], q;
          for (q = 0; q < a && sk[q][0] !== k; q++) { /* seen before? */ }
          if (q < a) continue;
          for (q = a + 1; q < sk.length; q++) if (sk[q][0] === k) v += sk[q][1];
          has[k] = (has[k] || 0) + 1;
          lo[k] = lo[k] === undefined ? v : Math.min(lo[k], v);
          hi[k] = hi[k] === undefined ? v : Math.max(hi[k], v);
        }
      });
      Object.keys(has).forEach(function (k) { if (has[k] < list.length) { lo[k] = Math.min(lo[k], 0); hi[k] = Math.max(hi[k], 0); } });
      pLo.push(lo); pHi.push(hi);
    });
    function restLo(s, tree) {   // the least the other slots, the fill and the kept cuffs give a tree
      var v = (keptPts[tree] || 0) + (fillLo[tree] || 0);
      for (var k = 0; k < N; k++) if (k !== s) v += pLo[k][tree] || 0;
      return v;
    }
    function restHi(s, tree) {
      var v = (keptPts[tree] || 0) + (fillHi[tree] || 0);
      for (var k = 0; k < N; k++) if (k !== s) v += pHi[k][tree] || 0;
      return v;
    }
    function reached(tree, x) { return !!R.skillFor(tree, x); }   // (a few comparisons: cheaper than a memo)

    // Whether the limit can push a wanted skill out at all: the wanted normal skills and the most other skills
    // before the last wanted one (each needs its tree's points to reach a skill) against the base limit (10). When
    // it cannot, the other trees do not matter for a set's validity.
    var canBind = false;
    if (normalWanted) {
      var possible = [], budget = 0;
      Object.keys(before).forEach(function (k) {
        var tree = Number(k), lo = restLo(-1, tree), hi = restHi(-1, tree), thr = Infinity;
        for (var x = lo; x <= hi; x++) if (reached(tree, x)) thr = Math.min(thr, Math.abs(x));
        if (thr < Infinity) possible.push(thr);
      });
      // the points all pieces, decorations and cuffs can put into those trees, at most
      lists0.forEach(function (list) {
        var m = 0;
        list.forEach(function (c) { var s = 0; c.unw.forEach(function (pr) { s += Math.abs(pr[1]); }); m = Math.max(m, s); });
        budget += m;
      });
      var dm = 0, cm = 0;
      dc.all.forEach(function (c) {
        var s = 0;
        c.it.skills.forEach(function (pr) { if (before[pr[0]]) s += Math.abs(pr[1]); });
        if (c.cuff) cm = Math.max(cm, s); else dm = Math.max(dm, s / c.size);
      });
      Object.keys(keptPts).forEach(function (k) { if (before[k]) budget += Math.abs(keptPts[k]); });
      budget += dm * maxCap + cm * Q.cuffRoom.count;
      possible.sort(function (a, b) { return a - b; });
      var most = 0, used = 0;
      while (most < possible.length && used + possible[most] <= budget) used += possible[most++];
      canBind = normalWanted + most > room.base;
    }


    // ---- the crowd: for the calculator-checked fill ----
    // When the limit can bind, a set the calculator refuses has skills before the last wanted one (in table order)
    // that crowd it out. The checked fill then needs items that switch such a skill off (or a cuff that raises the
    // limit): makeFiller's crowd bound stops a branch once, whatever the slots and cuffs left add, more of those
    // trees certainly have a skill than the limit leaves room for; and a branch that reaches every total but is
    // refused goes on only with such items (crowd.helper).
    var crowdStatic = null;
    if (canBind) {
      (function () {
        var trees = [], at = {};
        function use(tree) { if (at[tree] === undefined) { at[tree] = trees.length; trees.push(tree); } }
        lists0.forEach(function (list) { list.forEach(function (c) { c.unw.forEach(function (pr) { use(pr[0]); }); }); });
        dc.exact.forEach(function (c) { c.it.skills.forEach(function (pr) { if (before[pr[0]] && pr[1]) use(pr[0]); }); });
        Object.keys(keptPts).forEach(function (k) { if (before[k] && keptPts[k]) use(Number(k)); });
        var n = trees.length, OFF = 1024;
        var lo = new Float64Array(n), hi = new Float64Array(n), cLo1 = new Float64Array(n), cLo2 = new Float64Array(n),
            cHi1 = new Float64Array(n), cHi2 = new Float64Array(n);
        var cuffVals = trees.map(function () { return []; });
        var side = dc.exact.map(function (c) {
          var out = [];
          c.it.skills.forEach(function (pr) {
            if (at[pr[0]] === undefined || !pr[1]) return;
            var k = at[pr[0]];
            for (var q = 0; q < out.length; q += 2) if (out[q] === k) { out[q + 1] += pr[1]; return; }   // one entry per tree
            out.push(k, pr[1]);
          });
          for (var q = out.length - 2; q >= 0; q -= 2) if (!out[q + 1]) out.splice(q, 2);
          // per tree: a decoration slot's least and most points; a cuff's
          for (var j = 0; j < out.length; j += 2) {
            if (c.cuff) cuffVals[out[j]].push(out[j + 1]);
            else { lo[out[j]] = Math.min(lo[out[j]], out[j + 1] / c.size); hi[out[j]] = Math.max(hi[out[j]], out[j + 1] / c.size); }
          }
          return out;
        });
        cuffVals.forEach(function (v, k) {
          var neg = v.filter(function (x) { return x < 0; }).sort(function (a, b) { return a - b; });
          var pos = v.filter(function (x) { return x > 0; }).sort(function (a, b) { return b - a; });
          cLo1[k] = neg[0] || 0; cLo2[k] = (neg[0] || 0) + (neg[1] || 0);
          cHi1[k] = pos[0] || 0; cHi2[k] = (pos[0] || 0) + (pos[1] || 0);
        });
        // per tree: how many points in -OFF..x give no skill (a range is "certain" when it holds none)
        var gaps = trees.map(function (tree) {
          var a = new Int32Array(2 * OFF + 2);
          for (var x = -OFF; x <= OFF; x++) a[x + OFF + 1] = a[x + OFF] + (reached(tree, x) ? 0 : 1);
          return a;
        });
        crowdStatic = {
          n: n, at: at, side: side, lo: lo, hi: hi, cLo1: cLo1, cLo2: cLo2, cHi1: cHi1, cHi2: cHi2,
          helper: dc.exact.map(function (c, k) { return side[k].length > 0 || (c.cuff && limitCuff(c.it)); }),
          raise: dc.exact.map(function (c) { return !!c.cuff && limitCuff(c.it); }),
          // per item: a Zenith cuff (1), one whose Zenith skill gives Skill Slots Up (2); a Hiden cuff (4), one with
          // the wanted Tech tree (8): see allowAt in makeFiller
          zkind: dc.exact.map(function (c) {
            if (!c.cuff) return 0;
            var f = 0;
            if (c.it.zenith) { f |= 1; if (zenithPoints(c.it.zenith, ssuG) > 0) f |= 2; }
            if (!c.it.slots) { f |= 4; if (techTree && c.it.skills.some(function (pr) { return pr[0] === techTree && pr[1] > 0; })) f |= 8; }
            return f;
          }),
          // the Zenith columns of groups other than Skill Slots Up (a short one needs the one Zenith cuff)
          otherZ: armourWanted.map(function (w) { return !!w.zgroup && w.zgroup !== ssuG; }),
          ssuCuffSize: (function () {
            var m = Infinity;
            dc.exact.forEach(function (c) { if (c.cuff && c.it.zenith && zenithPoints(c.it.zenith, ssuG) > 0) m = Math.min(m, c.csize); });
            return m;
          })(),
          certain: function (k, a, b) {   // every total in a..b gives a skill
            if (a < -OFF || b > OFF) return false;
            var g = gaps[k];
            return g[b + OFF + 1] - g[a + OFF] === 0;
          }
        };
      })();
    }

    // ---- k-dominance: a piece is left out when keep.max others beat it ----
    // b beats a when, whatever the other four pieces and the fill, a set with b is valid whenever the one with a is
    // and ranks strictly higher: at least as many slots, G-rank / Zenith pieces and Skill Slots Up; in every wanted
    // column at least a's points (or as many as can ever count: the need less the least the rest can give); SP when
    // a is (SP decorations); when the limit can bind, in each tree before the last wanted one, whatever the rest
    // gives, b's points reach a skill only where a's do; and more defence, or as much and more slots, or the same
    // piece in every way with a lower id. A combination whose pieces have k1 ... k5 such beaters has (k1 + 1) ...
    // (k5 + 1) - 1 sets above it, so a branch stops once that reaches keep.max.
    // Counted with bitsets over each slot's pieces (sorted by defence, then slots, then id): per piece a, the AND of
    // the pieces meeting each condition against a, within the ones above it with more defence (or as much and
    // more slots); the same piece with a lower id comes from its own block.
    function popcount(x) { x = x - ((x >>> 1) & 0x55555555); x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; }
    function sameRow(a, b) {
      if (!a.p || !b.p) return !a.p && !b.p;
      var x = a.p, y = b.p;
      return x.auto === y.auto && x.zenith === y.zenith && x.limitKind === y.limitKind && !!x.sp === !!y.sp &&
        JSON.stringify(x.skills) === JSON.stringify(y.skills);
    }
    var lists = lists0.map(function (list, s) {
      var cap = armourWanted.map(function (w) { return w.zgroup ? w.need : w.need - restLo(s, w.tree); });
      var P = list.slice().sort(function (a, b) { return b.def - a.def || b.slots - a.slots || a.id - b.id; });
      var n = P.length, words = (n + 31) >> 5;
      if (n <= 1) { P.forEach(function (c) { c.k = 0; }); return P; }
      var cache = new Map();
      function setOf(key, test) {
        var b = cache.get(key);
        if (b) return b;
        b = new Int32Array(words);
        for (var i = 0; i < n; i++) if (test(P[i])) b[i >> 5] |= 1 << (i & 31);
        cache.set(key, b);
        return b;
      }
      // the trees before the last wanted one that a piece of this slot has points in
      var unwTrees = {};
      P.forEach(function (c) { c.unw.forEach(function (pr) { unwTrees[pr[0]] = true; }); });
      var unwList = canBind ? Object.keys(unwTrees).map(Number) : [];
      var okMemo = new Map();
      function subsetOk(tree, vb, va) {   // whatever the rest gives, vb reaches a skill only where va does
        if (vb === va) return true;
        var key = tree * 1048576 + (vb + 512) * 1024 + (va + 512), ok = okMemo.get(key);
        if (ok === undefined) {
          ok = true;
          for (var r = restLo(s, tree), hi = restHi(s, tree); r <= hi && ok; r++) if (reached(tree, vb + r) && !reached(tree, va + r)) ok = false;
          okMemo.set(key, ok);
        }
        return ok;
      }
      // each piece's points in each of those trees (one pass over the pieces)
      var treeAt = {};
      unwList.forEach(function (tree, ti) { treeAt[tree] = ti; });
      var vals = unwList.map(function () { return new Int32Array(n); });
      P.forEach(function (c, i) { c.unw.forEach(function (pr) { var ti = treeAt[pr[0]]; if (ti !== undefined) vals[ti][i] += pr[1]; }); });
      // per tree and value of a: everything (no AND needed) or its set
      var unwSet = unwList.map(function (tree, ti) {
        var m = new Map(), byVal = null;   // byVal: the pieces of each value in the tree (few values)
        return function (va) {
          var b = m.get(va);
          if (b === undefined) {
            if (!byVal) {
              // the pieces with points in the tree by value; the rest (most) have 0
              byVal = new Map();
              var zero = new Int32Array(words), vt = vals[ti];
              zero.fill(-1);
              for (var i = 0; i < n; i++) {
                if (!vt[i]) continue;
                var bv = byVal.get(vt[i]);
                if (!bv) { bv = new Int32Array(words); byVal.set(vt[i], bv); }
                bv[i >> 5] |= 1 << (i & 31);
                zero[i >> 5] &= ~(1 << (i & 31));
              }
              if (n & 31) zero[words - 1] &= (1 << (n & 31)) - 1;
              byVal.set(0, zero);
            }
            b = new Int32Array(words);
            var all = true;
            byVal.forEach(function (bits, vb) {
              if (!subsetOk(tree, vb, va)) { all = false; return; }
              for (var x = 0; x < words; x++) b[x] |= bits[x];
            });
            if (all) b = null;
            m.set(va, b);
          }
          return b;
        };
      });
      var acc = new Int32Array(words);
      var starts = new Int32Array(n);   // where each piece's block (same defence and slots) starts
      for (var i0 = 1; i0 < n; i0++) starts[i0] = P[i0 - 1].def !== P[i0].def || P[i0 - 1].slots !== P[i0].slots ? i0 : starts[i0 - 1];
      P.forEach(function (c, i) { c.pos = i; c.k = undefined; });
      // counted when the walk first reaches a piece (most never are: the defence bound stops the walk first)
      P.kOf = function (i) {
        var a = P[i], blockStart = starts[i];
        var k = 0;
        // the same piece in every way with a lower id, from its own block (same defence and slots)
        for (var j = blockStart; j < i && k < NK; j++) {
          var b0 = P[j];
          if (b0.id < a.id && sameRow(a, b0) && (!spDecos || b0.sp >= a.sp)) k++;
        }
        var end = blockStart;   // pieces with more defence, or as much and more slots
        if (end > 0 && k < NK) {
          var w2 = (end + 31) >> 5;
          for (var x = 0; x < w2; x++) acc[x] = -1;
          if (end & 31) acc[w2 - 1] = (1 << (end & 31)) - 1;
          var live = true;   // (none left: no beater, the rest of the ANDs is skipped)
          var andWith = function (bits) { var any = 0; for (var y = 0; y < w2; y++) any |= (acc[y] &= bits[y]); live = any !== 0; };
          andWith(setOf("s" + a.slots, function (c) { return c.slots >= a.slots; }));
          if (live && a.lim.g) andWith(setOf("g", function (c) { return c.lim.g >= 1; }));
          if (live && a.lim.z) andWith(setOf("z", function (c) { return c.lim.z >= 1; }));
          if (live && a.lim.ssu) andWith(setOf("u" + a.lim.ssu, function (c) { return c.lim.ssu >= a.lim.ssu; }));
          if (live && spDecos && a.sp) andWith(setOf("sp", function (c) { return c.sp >= 1; }));
          for (var t = 0; live && t < W; t++) {
            var th = Math.min(a.pts[t], cap[t]);
            if (th <= -BIG) continue;
            andWith(setOf("p" + t + ":" + th, function (c) { return c.pts[t] >= th; }));
          }
          for (var ti = 0; live && ti < unwList.length; ti++) {
            var bits = unwSet[ti](vals[ti][i]);
            if (bits) andWith(bits);
          }
          for (x = 0; x < w2 && k < NK; x++) if (acc[x]) k += popcount(acc[x]);
        }
        return k;
      };
      return P;
    });
    // ---- classes: pieces that need the very same decorations ----
    // Two pieces of a slot with the same points in every wanted column (a column counts as BIG, met, when the
    // piece's points reach the need whatever the rest gives: need less the least the rest can give), slots, SP
    // mark, G-rank / Zenith marks and Skill Slots Up make the same totals, bins and limit room with any other
    // pieces: the bounds and the decoration fill are the same. The walk goes over classes (each by its best
    // defence); a class combination that can be filled then has its pieces walked (members, by defence).
    var classes = lists.map(function (P, s) {
      var cap = armourWanted.map(function (w) { return w.zgroup ? w.need : w.need - restLo(s, w.tree); });
      var byKey = new Map(), out = [];
      P.forEach(function (c) {
        var bp = new Float64Array(W);
        for (var t = 0; t < W; t++) bp[t] = c.pts[t] >= cap[t] ? BIG : c.pts[t];
        var key = bp.join(",") + "|" + c.slots + "|" + c.sp + "|" + c.lim.g + "," + c.lim.z + "," + c.lim.ssu;
        var g = byKey.get(key);
        if (!g) {
          g = { pts: bp, slots: c.slots, sp: c.sp, lim: c.lim, def: c.def, minDef: c.def, minId: c.id, autos: 0, members: [] };
          byKey.set(key, g);
          out.push(g);   // P is by defence, so the classes are too (by their best piece)
        }
        g.members.push(c);
        g.minDef = c.def;   // members come by defence: the last is the lowest
        g.minId = Math.min(g.minId, c.id);
        if (c.p && c.p.auto) g.autos = 1;
      });
      return out;
    });
    var order = SLOTS.map(function (_, i) { return i; }).sort(function (a, b) { return classes[a].length - classes[b].length; });
    var L = order.map(function (i) { return classes[i]; });

    // ---- suffix bounds: from depth d on, the most the pieces left can add ----
    var rate = bound.rate, multi = bound.multi, cuffBest = bound.cuffBest;
    var sufPts = [], sufCap = new Float64Array(N + 1), sufDef = new Float64Array(N + 1), sufV = new Float64Array(N + 1);
    var sufMinDef = new Float64Array(N + 1);   // the least defence the pieces left can add (the bands, below)
    sufPts[N] = new Float64Array(W);
    var d, t;
    for (d = N - 1; d >= 0; d--) {
      sufPts[d] = new Float64Array(W);
      var mc = 0, md = 0, mv = 0;
      for (t = 0; t < W; t++) {
        var m = -1e9;
        L[d].forEach(function (c) { if (c.pts[t] > m) m = c.pts[t]; });
        sufPts[d][t] = sufPts[d + 1][t] + m;
      }
      L[d].forEach(function (c) {
        if (c.slots > mc) mc = c.slots;
        if (c.def > md) md = c.def;
        // slot-equivalents a piece stands for in the sum test: its points (up to the need) over the best decoration
        // rate of each tree, and its slots
        var v = multi * c.slots;
        for (var u = 0; u < W; u++) if (rate[u] > 0 && c.pts[u] > 0) v += Math.min(c.pts[u], need[u]) / rate[u];
        if (v > mv) mv = v;
      });
      sufCap[d] = sufCap[d + 1] + mc;
      sufDef[d] = sufDef[d + 1] + md;
      sufV[d] = sufV[d + 1] + mv;
      var mn = Infinity;
      L[d].forEach(function (c) { if (c.minDef < mn) mn = c.minDef; });
      sufMinDef[d] = sufMinDef[d + 1] + mn;
    }
    // Zenith sources: a piece gives one Zenith skill, so the Zenith columns share the pieces left and one cuff
    var zcols = [];
    armourWanted.forEach(function (w, i) { if (w.zgroup) zcols.push(i); });
    var sufZ = new Int32Array(N + 1), cuffZ = 0;
    if (zcols.length) {
      var zOf = function (c) { var s = 0; zcols.forEach(function (i) { s += c.pts[i] > 0 ? Math.min(c.pts[i], need[i]) : 0; }); return s; };
      for (d = N - 1; d >= 0; d--) {
        var mz = 0;
        L[d].forEach(function (c) { mz = Math.max(mz, zOf(c)); });
        sufZ[d] = sufZ[d + 1] + mz;
      }
      dc.all.forEach(function (c) { if (c.cuff) zcols.forEach(function (i) { cuffZ = Math.max(cuffZ, c.pts[i]); }); });
    }
    // Skill Slots Up outside the pieces: the kept weapon's, and the kept Zenith cuff's or one the search may add
    var ssuFree = !Q.cuffRoom.zenith && D.decos.some(function (it) { return it.zenith && zenithPoints(it.zenith, ssuG) > 0 && freeCuffFits(Q, it); }) ? 1 : 0;
    var ssuFixed = (weapon ? zenithPoints(weapon.zenith, ssuG) : 0) + (Q.cuffRoom.zenith ? zenithPoints(Q.cuffRoom.zenith, ssuG) : ssuFree);
    // a kept Hiden cuff with the wanted Tech skill's tree: that skill's place is the kept cuff's
    var keptTech = techTree && Q.cuffs.some(function (it) { return !it.slots && it.skills.some(function (pr) { return pr[0] === techTree && pr[1] > 0; }); }) ? 1 : 0;
    var sufG = new Int32Array(N + 1), sufZp = new Int32Array(N + 1), sufSsu = new Int32Array(N + 1);
    for (d = N - 1; d >= 0; d--) {
      var bg = 0, bz = 0, bs = 0;
      L[d].forEach(function (c) { bg = Math.max(bg, c.lim.g); bz = Math.max(bz, c.lim.z); bs = Math.max(bs, c.lim.ssu); });
      sufG[d] = sufG[d + 1] + bg;
      sufZp[d] = sufZp[d + 1] + bz;
      sufSsu[d] = sufSsu[d + 1] + bs;
    }
    function rankBonus(count) {
      var b = R.rules.rank_bonus;
      for (var k = 0; k < b.length; k++) if (count >= b[k][0]) return b[k][1];
      return 0;
    }


    // ---- the bank: dual vectors that bound whole branches ----
    // For any y >= 0 (a price per point of each wanted column), every valid set has
    //   sum over its pieces of g(piece) + lam * weapon slots + h + kept >= tau, where
    //   g(piece) = y . min(points, need) + lam * slots (+ sig * slots for an SP piece), tau = y . need,
    //   lam = the most y-value a decoration slot gives (non-SP decorations), lam + sig = the same for SP ones,
    //   h = the most y-value the free cuffs give within their room, kept = the kept cuffs' y-value:
    // the columns' totals reach the needs, and the decorations' y-value is at most lam per slot used (and sig more per
    // SP slot). The slack (left side - tau) / lam is also the most free slots the set can keep. So a branch whose best
    // remaining pieces leave a negative slack has no valid set, and one whose free-slot bound is below the worst kept
    // result's (at its defence) none that ranks. A node is also checked as a whole (childList0): each remaining
    // slot limited to the classes that can still reach the defence floor (pm: the best g among them).
    // The vectors come from the leaves' LP (makeLp: its optimal dual), the single columns (y = 1 / best rate, the
    // non-SP rate too, and all columns summed) and the Zenith columns (one source each). The check is a few sums per
    // node.
    var BANK_MAX = 48, bankFixed = Infinity;
    var bank = [];
    var cuffCands = dc.reduced.filter(function (c) { return c.cuff; });
    var keptPtsW = new Float64Array(W);
    Q.cuffs.forEach(function (it) { var wp = wantedPoints(it.skills, armourWanted); for (var i = 0; i < W; i++) keptPtsW[i] += wp.pts[i]; });
    if (Q.cuffRoom.zenith) armourWanted.forEach(function (w, i) { if (w.zgroup) keptPtsW[i] += zenithPoints(Q.cuffRoom.zenith, w.zgroup); });
    function yValue(y, ptsArr) {
      var v = 0;
      for (var t = 0; t < W; t++) if (y[t] && ptsArr[t] > 0) v += y[t] * Math.min(ptsArr[t], need[t]);
      return v;
    }
    // per class: its positive points capped at the need, as (column, value) pairs (few: a fast yValue)
    L.forEach(function (list) {
      list.forEach(function (c) {
        var at = [], v = [];
        for (var t = 0; t < W; t++) if (c.pts[t] > 0) { at.push(t); v.push(Math.min(c.pts[t], need[t])); }
        c.capAt = Int32Array.from(at); c.capV = Float64Array.from(v);
      });
    });
    /** The most y-value the free cuffs give: the best one or two within the room (sizes, one Hiden). */
    function cuffValue(y) {
      var room = Q.cuffRoom, cv = cuffCands.map(function (c) { return yValue(y, c.pts); }), h = 0;
      for (var k = 0; k < cuffCands.length && room.count > 0; k++) {
        var a = cuffCands[k];
        if (a.csize > room.points) continue;
        h = Math.max(h, cv[k]);
        if (room.count < 2) continue;
        for (var k2 = k + 1; k2 < cuffCands.length; k2++) {
          var b2 = cuffCands[k2];
          if (a.csize + b2.csize > room.points || (!a.csize && !b2.csize && room.hiden < 2)) continue;
          h = Math.max(h, cv[k] + cv[k2]);
        }
      }
      return h;
    }
    function addBank(y) {
      var lam = 0, spr = 0, t, k;
      dc.reduced.forEach(function (c) {
        if (c.cuff) return;
        var v = yValue(y, c.pts) / c.size;
        if (c.sp) spr = Math.max(spr, v); else lam = Math.max(lam, v);
      });
      var sig = Math.max(0, spr - lam);
      var h = cuffValue(y);
      var tau = 0;
      for (t = 0; t < W; t++) tau += y[t] * need[t];
      var e = { y: y, lam: lam, sig: sig, h: h + yValue(y, keptPtsW) + lam * wCap - tau, g: [], rem: new Float64Array(N + 1),
                acc: new Float64Array(N + 1), hits: 0 };
      e.pm = [];
      for (var dd = N - 1; dd >= 0; dd--) {
        var arr = new Float64Array(L[dd].length), mx = -Infinity;
        var list = L[dd];
        for (var i = 0; i < list.length; i++) {
          var c = list[i], at = c.capAt, cv = c.capV, v = lam * c.slots + (c.sp ? sig * c.slots : 0);
          for (var q = 0; q < at.length; q++) v += y[at[q]] * cv[q];
          arr[i] = v;
          if (v > mx) mx = v;
        }
        e.g[dd] = arr;
        e.rem[dd] = e.rem[dd + 1] + mx;
        // the best g among the first i + 1 classes by defence (L is by defence): the best a slot gives at a floor
        var pm = new Float64Array(arr.length), run = -Infinity;
        for (var q = 0; q < arr.length; q++) { run = Math.max(run, arr[q]); pm[q] = run; }
        e.pm[dd] = pm;
      }
      // the running sums of the current path (the walk keeps them up to date from here on)
      for (dd = 0; dd < depth && dd < N; dd++) e.acc[dd + 1] = e.acc[dd] + e.g[dd][chosenIdx[dd]];
      if (bank.length >= BANK_MAX) {
        // drop the one that cut least (never the first ones: single columns and Zenith)
        var worstAt = -1;
        for (k = bankFixed; k < bank.length; k++) if (worstAt < 0 || bank[k].hits < bank[worstAt].hits) worstAt = k;
        if (worstAt < 0) return;
        bank.splice(worstAt, 1);
      }
      bank.push(e);
      stats.bankAdded++;
    }
    /** The children a node at depth dd walks: the classes (by defence) that can still reach the defence floor, or
        none when the node is ruled out as a whole (below). Sets childLen[dd]. */
    var childLen = new Int32Array(N + 1);
    /** The defence a set's pieces must reach to matter: the worst kept result's or the band's floor. */
    function piecesFloor() { var w = worst(); return Math.max(w ? w.defence : -Infinity, floorDef) - wDef; }
    var maxDefAt0 = L.map(function (list) { var m = 0; list.forEach(function (c) { m = Math.max(m, c.def); }); return m; });
    var defsAt = L.map(function (list) { return Float64Array.from(list, function (c) { return c.def; }); });
    var cntAt = new Int32Array(N);
    function countDefAtLeast(k, x) {   // classes of depth k (by defence) with at least x
      var a = defsAt[k], lo = 0, hi = a.length;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (a[mid] >= x) lo = mid + 1; else hi = mid; }
      return lo;
    }
    function childList0(dd) {
      var list = L[dd], thrP = piecesFloor(), thr = thrP - (def[dd] + sufDef[dd + 1]);
      var n = list.length, k;
      // the whole node at once: each remaining slot can only take classes that still reach the defence floor with
      // the others at their best; a vector whose best over those leaves a negative slack rules every child out
      if (thrP > -Infinity) {
        for (k = dd; k < N; k++) {
          cntAt[k] = countDefAtLeast(k, thrP - def[dd] - (sufDef[dd] - maxDefAt0[k]));
          if (!cntAt[k]) { childLen[dd] = 0; return; }
        }
        for (var j0 = 0; j0 <= bank.length; j0++) {
          // the vector that cut a node last first (then all in order)
          var j = j0 === 0 ? lastNodeCut : j0 - 1;
          if (j >= bank.length || (j0 > 0 && j === lastNodeCut)) continue;
          var e0 = bank[j], tot = e0.acc[dd] + e0.h;
          for (k = dd; k < N; k++) tot += e0.pm[k][cntAt[k] - 1];
          if (tot < -1e-7) { e0.hits++; stats.bankDefCut++; childLen[dd] = 0; lastNodeCut = j; return; }
        }
      }
      if (thr > -Infinity) n = countDefAtLeast(dd, thr);
      childLen[dd] = n;
    }

    /** The bank's verdict on the path with class i at depth dd: -1 = no valid set below, else the most free slots a
        set below can keep (Infinity: no bound). */
    var lastCut = new Int32Array(N + 1), lastNodeCut = 0;   // per depth: the vector that cut last (tried first: it often cuts again)
    function bankCheck(dd, i) {
      var fub = Infinity, e, k = lastCut[dd];
      if (k < bank.length) {
        e = bank[k];
        if (e.acc[dd] + e.g[dd][i] + e.rem[dd + 1] + e.h < -1e-7) { e.hits++; return -1; }
      }
      for (k = 0; k < bank.length; k++) {
        e = bank[k];
        var a = e.acc[dd] + e.g[dd][i];
        e.acc[dd + 1] = a;
        var slack = a + e.rem[dd + 1] + e.h;
        if (slack < -1e-7) { e.hits++; lastCut[dd] = k; return -1; }
        if (e.lam > 0) fub = Math.min(fub, slack / e.lam);
      }
      return fub;
    }

    // ---- the walk ----
    var pts = [], bins = [], def = new Float64Array(N + 1), chosen = new Array(N), idx = new Int32Array(N + 1);
    var chosenIdx = new Int32Array(N), minDefP = new Float64Array(N + 1);
    var gC = new Int32Array(N + 1), zC = new Int32Array(N + 1), ssuC = new Int32Array(N + 1);
    var pc = new Array(N);   // the pieces of the set being checked (members of the chosen classes)
    var mem = { active: false, depth: -1, idx: new Int32Array(N + 1), def: new Float64Array(N + 1), kp: new Float64Array(N + 1),
                suf: new Float64Array(N + 1), f: null, capacity: 0, hasSp: false, binArr: null, miss: null };
    for (d = 0; d <= N; d++) { pts.push(new Float64Array(W)); bins.push(new Int32Array(7)); }   // bins: [-, 1, 2, 3, sp1, sp2, sp3]
    // the kept cuffs' points (and the first one's Zenith skill) are in every set from the start
    Q.cuffs.forEach(function (it) {
      var wp = wantedPoints(it.skills, armourWanted);
      for (var i = 0; i < W; i++) pts[0][i] += wp.pts[i];
    });
    if (Q.cuffRoom.zenith) zcols.forEach(function (i) { pts[0][i] += zenithPoints(Q.cuffRoom.zenith, armourWanted[i].zgroup); });
    var depth = 0, finished = false;
    var stats = { unsettled: 0, nodes: 0, leaves: 0, sets: 0, crowded: 0, filled: 0, checked: 0, rejected: 0, found: 0, cut: 0, dropped: 0,
                  canBind: canBind, bankCut: 0, bankDefCut: 0, bankFreeCut: 0, defCut: 0, bandSkip: 0, feasCut: 0, bankAdded: 0, lpCut: 0, knownCut: 0, lateCut: 0, tieCut: 0, bands: 1, limitFills: 0, limitNone: 0, limitFallback: 0, refusedCut: 0, crossAgree: 0, crossDiff: 0, crossOpen: 0, crossFirst: null };
    // the first bank vectors: each column alone (its best decoration rate) and the Zenith columns (each piece and
    // the cuff give a group's point at most once: every subset of them, at most 5 groups)
    (function () {
      var t;
      // per column: priced by its best decoration rate, and by its best non-SP rate (SP slots then count extra: sig);
      // and all columns together at each
      var plain = [], sumAll = new Float64Array(W), sumPlain = new Float64Array(W);
      for (t = 0; t < W; t++) {
        var r = 0;
        dc.reduced.forEach(function (c) { if (!c.cuff && !c.sp && c.pts[t] > 0) r = Math.max(r, c.pts[t] / c.size); });
        plain.push(r);
      }
      for (t = 0; t < W; t++) {
        if (armourWanted[t].zgroup || !rate[t]) continue;
        var y = new Float64Array(W);
        y[t] = 1 / rate[t];
        addBank(y);
        sumAll[t] = 1 / rate[t];
        if (plain[t] && plain[t] < rate[t]) { var yp = new Float64Array(W); yp[t] = 1 / plain[t]; addBank(yp); }
        if (plain[t]) sumPlain[t] = 1 / plain[t];
      }
      if (sumAll.filter(Boolean).length > 1) addBank(sumAll);
      if (sumPlain.filter(Boolean).length > 1) addBank(sumPlain);
      var zc = [];
      for (t = 0; t < W; t++) if (armourWanted[t].zgroup) zc.push(t);
      zc = zc.slice(0, 5);
      for (var mask = 1; mask < (1 << zc.length); mask++) {
        var yz = new Float64Array(W);
        zc.forEach(function (c, k) { if (mask & (1 << k)) yz[c] = 1; });
        addBank(yz);
      }
    })();
    bankFixed = bank.length;
    BANK_MAX = bankFixed + 32;

    // ---- defence bands ----
    // The walk first takes only the sets within BAND_FIRST of the highest defence the pieces allow, then, while
    // fewer than keep.max sets are found, walks again with a band twice as wide (and so on until every set is in):
    // the best sets are met first, so the worst kept result soon bounds the rest. A set already judged in a band
    // above is skipped (the decoration answers are cached).
    var BAND_FIRST = 10, BAND_GROW = 2;
    var topDef = sufDef[0] + wDef, floorDef = topDef - BAND_FIRST, prevFloor = Infinity;
    if (floorDef <= sufMinDef[0] + wDef) floorDef = -Infinity;

    /** -1 when the pieces left cannot reach every wanted total and limit, else the fewest decoration slots the
        set still needs at best. */
    function feasible(dd) {
      if (limitBound) {
        var most = room.base + rankBonus(Math.min(gC[dd] + sufG[dd], 5) + Math.min(zC[dd] + sufZp[dd], 5)) +
          Math.min(room.slotsUpMax, ssuC[dd] + sufSsu[dd] + ssuFixed);
        if (most < needSlots) return -1;
      }
      var p = pts[dd];
      if (zcols.length) {
        var zrem = 0;
        for (var z = 0; z < zcols.length; z++) zrem += Math.max(0, need[zcols[z]] - p[zcols[z]]);
        if (zrem > sufZ[dd] + cuffZ) return -1;
      }
      var b = bins[dd];
      var capNow = b[1] + 2 * b[2] + 3 * b[3] + wCap, cap = capNow + sufCap[dd];
      var maxS = 0, sumE = 0;
      for (var i = 0; i < W; i++) {
        var e = need[i] - p[i] - cuffBest[i];
        var rem = e - sufPts[dd][i];
        if (rem > 0) {
          if (!rate[i]) return -1;
          var s = rem / rate[i];
          if (s > cap + 1e-9) return -1;
          if (s > maxS) maxS = s;
        }
        if (e > 0 && rate[i]) sumE += e / rate[i];
      }
      // all the trees together (each piece left counted by its own slot-equivalents)
      if (sumE - sufV[dd] > multi * capNow + 1e-9) return -1;
      return Math.ceil(maxS - 1e-9);
    }

    function worst() { return keep.list.length >= keep.max ? keep.list[keep.list.length - 1] : null; }

    /** Whether the pieces' own skills before the last wanted tree, that no decoration or cuff can switch off, leave
        no room for every wanted skill under the most this set can reach (its pieces, Skill Slots Up, a Hiden cuff's
        Tech skill). */
    function crowded() {
      var tot = {};
      for (var k = 0; k < N; k++) {
        var c = pc[k];
        if (c.auto) return false;   // an automatic skill meets a want without the tree's entry: no count here
        c.unw.forEach(function (pr) { tot[pr[0]] = (tot[pr[0]] || 0) + pr[1]; });
      }
      Object.keys(keptPts).forEach(function (tr) { if (before[tr]) tot[tr] = (tot[tr] || 0) + keptPts[tr]; });
      var certain = 0;
      Object.keys(tot).forEach(function (tr) {
        var tree = Number(tr), lo = tot[tr] + (fillLo[tr] || 0), hi = tot[tr] + (fillHi[tr] || 0), all = true;
        for (var x = lo; x <= hi && all; x++) if (!reached(tree, x)) all = false;
        if (all) certain++;
      });
      var most = room.base + rankBonus(Math.min(lG, 5) + Math.min(lZ, 5)) +
        Math.min(room.slotsUpMax, lSsu + ssuFixed) + techFree;
      return certain + normalWanted > most;
    }

    /** The crowd bound's start for the set pc (see crowdStatic): its pieces' and kept cuffs' points in the crowding
        trees, and how many of them may have a skill beside the wanted ones; null when it does not apply. */
    function crowdFor() {
      if (!crowdStatic) return null;
      var base = new Float64Array(crowdStatic.n);
      for (var k = 0; k < N; k++) {
        var c = pc[k];
        if (c.auto) return null;   // an automatic skill meets a want without the tree's entry: no count here
        c.unw.forEach(function (pr) { base[crowdStatic.at[pr[0]]] += pr[1]; });
      }
      Object.keys(keptPts).forEach(function (tr) { if (crowdStatic.at[tr] !== undefined) base[crowdStatic.at[tr]] += keptPts[tr]; });
      var most = room.base + rankBonus(Math.min(lG, 5) + Math.min(lZ, 5)) + Math.min(room.slotsUpMax, lSsu + ssuFixed) + techFree;
      // what of `most` only a cuff of the fill gives: the free Skill Slots Up cuff's level (when no Zenith cuff is
      // kept) and a wanted Tech skill's place (when no Hiden cuff of its tree is kept)
      var ssuOpt = ssuFree ? Math.min(room.slotsUpMax, lSsu + ssuFixed) - Math.min(room.slotsUpMax, lSsu + ssuFixed - ssuFree) : 0;
      var techOpt = techFree && !keptTech ? 1 : 0;
      return Object.assign({ base: base, allow: most - normalWanted, ssuOpt: ssuOpt, techOpt: techOpt }, crowdStatic);
    }

    /** The set of the chosen pieces with these decorations and cuffs, checked by the game's calculator: an entry
        for keep, or null when a wanted skill is not met. */
    function evaluate(picks, capacity) {
      var binList = [], pieces = {};
      for (var k = 0; k < N; k++) {
        var c = pc[k];
        pieces[c.slot] = c;
        if (c.p && c.slots > 0) binList.push({ owner: c.slot, cap: c.slots, sp: !!c.sp });
      }
      if (wCap) binList.push({ owner: "weapon", cap: wCap, sp: false });
      var decoPicks = picks.filter(function (c) { return !c.cuff; });
      var placed = placeDecos(decoPicks, binList);
      if (!placed) return null;
      var used = 0;
      decoPicks.forEach(function (c) { used += c.size; });
      var cuffs = Q.cuffs.map(function (it) { return it.item; })
        .concat(picks.filter(function (c) { return c.cuff; }).map(function (c) { return c.it.item; }));
      var set = {
        v: Calc.VERSION, data: D.version,
        weapon: [Q.cls, weapon ? weapon.id : 0, [], weapon && weapon.tower ? gems.slice() : (placed.weapon || [])],
        armour: SLOTS.map(function (slot) {
          var c = pieces[slot];
          return [slot, c.p ? c.p.id : 0, c.p ? c.level : 1, c.p ? placed[slot] || [] : []];
        }),
        cuffs: cuffs
      };
      stats.checked++;
      var calcSet = { armour: {}, cuffs: cuffs };
      if (Q.cls >= 0) calcSet.weapon_class = Q.cls;
      if (weapon) {
        calcSet.weapon = { kind: R.weaponKind(Q.cls) === "gunner" ? "ranged" : "melee", id: weapon.id,
                           decos: weapon.tower ? new Array(weapon.slots).fill(0).concat(gems) : set.weapon[3] };
      } else if (set.weapon[3].length) {
        // decorations in the slots of "any weapon" (query weaponSlots)
        calcSet.weapon = { kind: R.weaponKind(Q.cls) === "gunner" ? "ranged" : "melee", id: Calc.ANY_WEAPON, decos: set.weapon[3] };
      }
      set.armour.forEach(function (a) { if (a[1]) calcSet.armour[a[0]] = { id: a[1], level: a[2], decos: a[3] }; });
      var res = Calc.calc(T, calcSet);
      var metCount = 0;
      Q.visible.forEach(function (wt) { if (meets(res, wt, Q.cls)) metCount++; });
      if (metCount < keep.needMet) return null;
      var side = sideSkills(res, Q.wanted);
      var ids = set.armour.map(function (a) { return a[1]; }).concat(cuffs);
      return { set: set, metCount: metCount, defence: mem.def[N] + wDef, freeSlots: capacity - used, negatives: side.negatives,
               extras: side.extras, ids: ids, key: ids.join(",") };
    }

    // ---- the tie-breaks' bound ----
    // Sets that tie the worst kept result on defence and free slots rank by fewer negative skills, more other skills,
    // then their ids (rank). A set has at least 0 negative skills; at most as many other skills as the skill limit
    // leaves beside the wanted ones it must have (plus the automatic skills, twice: one may also stand for a wanted
    // skill); ids no lower than its slots' lowest. A leaf or set whose best possible key does not beat the worst kept
    // result is passed over without its fill or calculator check (many sets tie: "1 skill" lists, 13-15 skills).
    var keptIds = Q.cuffs.map(function (it) { return it.item; });
    var wantedMin = Math.max(0, normalWanted - 2 * (Q.visible.length - keep.needMet));
    function extrasBound(gc, zc, ssu, autos) {
      var most = room.base + rankBonus(Math.min(gc, 5) + Math.min(zc, 5)) + Math.min(room.slotsUpMax, ssu + ssuFixed) + room.hiden;
      return Math.max(0, most - wantedMin) + 2 * (autos + (weapon && weapon.auto ? 1 : 0));
    }
    function tieCut(defUB, freeUB, extrasUB, ids) {
      var w = worst();
      if (!w || defUB !== w.defence || freeUB !== w.freeSlots) return false;
      return rank({ metCount: Q.visible.length, defence: defUB, freeSlots: freeUB, negatives: 0, extras: extrasUB, ids: ids }, w) >= 0;
    }
    // A set's side skills counted fast from its points (pieces, the leaf's fill, the kept cuffs; no calculator): when
    // it reaches no more skills than the lowest limit it can have, the limit drops none, so the calculator takes that
    // fill (every wanted total is reached) and its other skills are at most the positive ones counted here plus the
    // automatic ones.
    var maxTree = 0;
    R.trees.forEach(function (t) { maxTree = Math.max(maxTree, t.id); });
    var wantedTree = new Uint8Array(maxTree + 1), scratch = new Int32Array(maxTree + 1), mark = new Uint8Array(maxTree + 1), touched = [];
    Q.wanted.forEach(function (wt) { if (wt.tree && wt.tree <= maxTree) wantedTree[wt.tree] = 1; });
    var activeAt = [], ACT_OFF = 512;   // per tree, lazily: whether a total in -512..511 reaches a skill (1), else 0
    function active(tree, x) {
      if (x < -ACT_OFF || x >= ACT_OFF) return reached(tree, x);
      var a = activeAt[tree];
      if (!a) {
        a = activeAt[tree] = new Uint8Array(2 * ACT_OFF);
        for (var v = -ACT_OFF; v < ACT_OFF; v++) a[v + ACT_OFF] = reached(tree, v) ? 1 : 0;
      }
      return a[x + ACT_OFF] === 1;
    }
    function addSkills(pairs) {
      for (var q = 0; q < pairs.length; q++) {
        var tr = pairs[q][0];
        if (tr > maxTree) continue;
        if (!mark[tr]) { mark[tr] = 1; touched.push(tr); }
        scratch[tr] += pairs[q][1];
      }
    }
    // (the count skips trees at 0 points: no tree has a skill there; if one ever did, the fast count is off)
    var fastOk = !R.trees.some(function (t) { return reached(t.id, 0); });
    function fastSide(picks) {
      var autos = weapon && weapon.auto ? 1 : 0, entries = 0, pos = 0, k;
      for (k = 0; k < N; k++) if (pc[k].p) { addSkills(pc[k].p.skills); if (pc[k].p.auto) autos++; }
      for (k = 0; k < picks.length; k++) addSkills(picks[k].it.skills);
      for (k = 0; k < Q.cuffs.length; k++) addSkills(Q.cuffs[k].skills);
      for (k = 0; k < touched.length; k++) {
        var tr2 = touched[k], x = scratch[tr2];
        if (x && active(tr2, x)) { entries++; if (x >= 1 && !wantedTree[tr2]) pos++; }
        scratch[tr2] = 0;
        mark[tr2] = 0;
      }
      touched.length = 0;
      return { entries: entries, extrasUB: pos + autos, limitLB: room.base + rankBonus(Math.min(lG, 5) + Math.min(lZ, 5)) };
    }
    function leafIds(cls) {   // the lowest ids a set of these classes can have, in slot order, then the kept cuffs
      var ids = new Array(N);
      for (var k = 0; k < N; k++) ids[order[k]] = cls[k].minId;
      return ids.concat(keptIds);
    }

    /** A class combination (the walk's leaf): the LP rules it out, or it waits in `pending` to be settled. Leaves are
        settled best first (most defence, then most free slots by the LP), a batch at a time (LEAF_BATCH): the worst
        kept result then soon reaches its final rank, and the later leaves need no fill (their LP bound is below it). */
    var LEAF_BATCH = 256;
    var pending = [], queue = [], queueAt = 0;
    var lc = null, lG = 0, lZ = 0, lSsu = 0;   // the leaf being settled: its classes (by depth), G-rank, Zenith, Skill Slots Up
    function leaf() {
      stats.leaves++;
      var b = bins[N];
      var binArr = [b[3] + (wCap === 3 ? 1 : 0), b[2] + (wCap === 2 ? 1 : 0), b[1] + (wCap === 1 ? 1 : 0), b[6], b[5], b[4]];
      var capacity = 3 * binArr[0] + 2 * binArr[1] + binArr[2];
      var hasSp = spDecos && binArr[3] + binArr[4] + binArr[5] > 0;
      var miss = new Int32Array(W);
      // what each column still needs; a surplus as a negative number (down to what a fill can take: fillTake)
      for (var t = 0; t < W; t++) miss[t] = Math.max(-fillTake[t], Math.min(need[t] - pts[N][t], 1 << 15));
      var w = worst();
      // the most slots a fill may use: all, unless the best members only tie the worst kept result's defence
      var maxUsed = w && def[N] + wDef === w.defence ? capacity - w.freeSlots : capacity;
      // a fill of the same totals and bins asked before (many leaves repeat one: 3 weapon slots, a few skills) answers
      // without the LP; else the LP: when it rules the leaf out, its dual joins the bank (it may rule out branches
      // like this one)
      var kn = filler.known(miss, binArr);
      if (kn && kn.lb > maxUsed) { stats.knownCut++; return; }
      var rb = kn || filler.rootBound(miss, binArr, maxUsed);
      // (a bound within maxUsed holds for every fill; past it, only that none uses maxUsed slots or fewer)
      if (!kn) filler.noteBound(miss, binArr, rb.lb > maxUsed ? maxUsed + 1 : rb.lb);
      if (rb.lb > maxUsed) {
        stats.lpCut++;
        if (rb.lb !== Infinity && rb.y && rb.y.some(function (v) { return v > 0; })) addBank(rb.y);
        return;
      }
      pending.push({ cls: chosen.slice(), def: def[N], g: gC[N], z: zC[N], ssu: ssuC[N], miss: miss, binArr: binArr,
                     capacity: capacity, hasSp: hasSp, lb: rb.lb });
      if (pending.length >= LEAF_BATCH) takeQueue();
    }
    function takeQueue() {
      queue = pending.sort(function (a, b) { return b.def - a.def || (b.capacity - b.lb) - (a.capacity - a.lb); });
      pending = [];
      queueAt = 0;
    }
    /** A waiting leaf: its cheapest decoration fill on points, then its pieces (members). */
    function settle(e) {
      // the settled leaf's own state (the walk keeps its path in chosen, def, gC...: it goes on after this)
      lc = e.cls; lG = e.g; lZ = e.z; lSsu = e.ssu;
      var lDef = e.def;
      var w = worst(), capacity = e.capacity, miss = e.miss, binArr = e.binArr, hasSp = e.hasSp;
      if (w && (lDef + wDef < w.defence || (lDef + wDef === w.defence && capacity - e.lb < w.freeSlots))) { stats.lateCut++; return; }
      var autos = 0;
      for (var k1 = 0; k1 < N; k1++) autos += lc[k1].autos;
      mem.extrasUB = extrasBound(lG, lZ, lSsu, autos);
      if (tieCut(lDef + wDef, capacity - e.lb, mem.extrasUB, leafIds(lc))) { stats.tieCut++; return; }
      var maxUsed = w && lDef + wDef === w.defence ? capacity - w.freeSlots : capacity;
      var f = filler.fill(miss, binArr, maxUsed);
      if (!f) return;   // no fill reaches the totals (within maxUsed): none of the sets of these pieces ranks
      stats.filled++;
      // the cheapest fill on points is the most free slots any valid fill can leave
      w = worst();
      if (w && (lDef + wDef < w.defence || (lDef + wDef === w.defence && capacity - f.slotsUsed < w.freeSlots))) return;
      if (tieCut(lDef + wDef, capacity - f.slotsUsed, mem.extrasUB, leafIds(lc))) { stats.tieCut++; return; }
      mem.f = f; mem.capacity = capacity; mem.hasSp = hasSp; mem.binArr = binArr; mem.miss = miss;
      mem.suf[N] = 0;
      for (var k = N - 1; k >= 0; k--) mem.suf[k] = mem.suf[k + 1] + lc[k].def;
      mem.depth = 0; mem.idx[0] = 0; mem.def[0] = 0; mem.kp[0] = 1;
      mem.active = true;
    }

    /** The pieces of the current class combination, by defence (resumable like the walk): the defence bound and
        the k-dominance cut per piece, then each set checked. */
    function members(deadline) {
      var fs0;
      while (mem.depth >= 0) {
        if ((++stats.nodes & 255) === 0 && now() > deadline) return false;
        var md = mem.depth;
        if (md === N) {
          if (mem.def[N] + wDef < prevFloor) {   // (else a band above judged it)
            var ids = new Array(N);
            for (var q = 0; q < N; q++) ids[order[q]] = pc[q].id;
            var dN = mem.def[N] + wDef, fN = mem.capacity - mem.f.slotsUsed, idsN = ids.concat(keptIds), wN = worst();
            if (tieCut(dN, fN, mem.extrasUB, idsN)) stats.tieCut++;
            else if (fastOk && wN && dN === wN.defence && fN === wN.freeSlots && (fs0 = fastSide(mem.f.picks)).entries <= fs0.limitLB &&
                     tieCut(dN, fN, fs0.extrasUB, idsN)) stats.tieCut++;
            else checkSet();
          }
          mem.depth--;
          continue;
        }
        var list = lc[md].members, i = mem.idx[md]++;
        if (i >= list.length) { mem.depth--; continue; }
        var c = list[i];
        if (c.k === undefined) { c.k = lists[order[md]].kOf(c.pos); if (c.k >= NK) stats.dropped++; }
        if (c.k >= NK) continue;   // keep.max pieces beat it: it is in no set of the best keep.max
        // below this band: none after it (members are by defence) is in it
        if (mem.def[md] + c.def + mem.suf[md + 1] + wDef < floorDef) { mem.idx[md] = list.length; continue; }
        var w = worst();
        if (w) {
          // members are by defence: once one cannot reach the worst kept result, none after it can
          var ub = mem.def[md] + c.def + mem.suf[md + 1] + wDef;
          if (ub < w.defence || (ub === w.defence && mem.capacity - mem.f.slotsUsed < w.freeSlots)) { mem.idx[md] = list.length; continue; }
        }
        mem.kp[md + 1] = mem.kp[md] * (c.k + 1);
        if (mem.kp[md + 1] - 1 >= NK) { stats.cut++; continue; }   // keep.max sets with beaten pieces swapped are better
        mem.def[md + 1] = mem.def[md] + c.def;
        pc[md] = c;
        mem.depth = md + 1;
        mem.idx[md + 1] = 0;
      }
      mem.active = false;
      return true;
    }

    // ---- the limit fill: a refused set that may have no crowding skill at all ----
    // When the most the set's limit can be leaves no room for any skill of a crowding tree (allow 0: Fred's 18 skills,
    // the Zenith cuff's place taken by a Zenith skill of another group), a fill the calculator takes has every
    // crowding tree's total where the tree has no skill: between its negative skill's points and its first positive
    // skill's, both left out. Those are rows of the points fill (makeFiller packing columns: per tree "its total stays
    // at most U" and, when it has a negative skill, "at least L"), so the cheapest such fill is an exact points
    // problem, with the LP's bound and its cuts (the LP sees how the decorations a wanted skill needs crowd a tree).
    // Every fill the calculator takes meets these rows, so the cheapest one is a lower bound and, when the
    // calculator takes it, the answer; when it does not (none of the lists in the checks), the checked fill decides.
    var limitFill = null;   // {filler, cols: [{j, sign}], U, L, touched, W2} or false (a tree whose no-skill points are not one range)
    function limitFillFor() {
      if (limitFill !== null) return limitFill;
      limitFill = false;
      if (!crowdStatic) return false;
      var n = crowdStatic.n, treeOf = new Array(n), OFF = 1024;
      Object.keys(crowdStatic.at).forEach(function (k) { treeOf[crowdStatic.at[k]] = Number(k); });
      var touched = new Uint8Array(n);
      crowdStatic.side.forEach(function (sd) { for (var q = 0; q < sd.length; q += 2) touched[sd[q]] = 1; });
      var cols = [], U = new Float64Array(n), L = new Float64Array(n);
      for (var j = 0; j < n; j++) {
        var tree = treeOf[j], P = Infinity, M = -Infinity, x;
        for (x = 1; x <= OFF; x++) if (reached(tree, x)) { P = x; break; }
        for (x = -1; x >= -OFF; x--) if (reached(tree, x)) { M = x; break; }
        // the rows below are exact only when the tree has no skill exactly at M+1 .. P-1 (every total a set can have
        // is within +-OFF)
        for (x = -OFF; x <= OFF; x++) if (crowdStatic.certain(j, x, x) !== (x <= M || x >= P)) return false;
        U[j] = P - 1; L[j] = M + 1;
        if (!touched[j]) continue;
        if (P !== Infinity) cols.push({ j: j, sign: -1 });
        if (M !== -Infinity) cols.push({ j: j, sign: 1 });
      }
      // (the Skill Slots Up a free cuff adds is one level: ssuFree, crowdFor ssuOpt)
      if (dc.exact.some(function (c, k) { return (crowdStatic.zkind[k] & 2) && zenithPoints(c.it.zenith, ssuG) !== 1; })) return false;
      // two more columns, covering ones: a Skill Slots Up cuff, a Hiden cuff of the wanted Tech tree (the limit modes)
      var W2 = W + cols.length + 2, cSsu = W2 - 2, cTech = W2 - 1;
      var cands2 = dc.exact.map(function (c, k) {
        var c2 = Object.assign({}, c, { k2: k }), p2 = new Int32Array(W2), sd = crowdStatic.side[k];
        for (var t = 0; t < W; t++) p2[t] = c.pts[t];
        for (var q = 0; q < cols.length; q++) {
          for (var r = 0; r < sd.length; r += 2) if (sd[r] === cols[q].j) p2[W + q] = cols[q].sign * sd[r + 1];
        }
        if (crowdStatic.zkind[k] & 2) p2[cSsu] = 1;
        if (crowdStatic.zkind[k] & 8) p2[cTech] = 1;
        c2.pts = p2;
        return c2;
      });
      // an item another one beats in every column (the crowding trees' too: reduceByPoints, two beaters for a cuff)
      // is in no cheapest fill: swap it
      cands2 = reduceByPoints(cands2, W2);
      limitFill = { filler: makeFiller(cands2, W2, Q.cuffRoom, undefined, W), cols: cols, U: U, L: L, touched: touched, W2: W2,
                    cSsu: cSsu, cTech: cTech, n: n };
      return limitFill;
    }
    /** The limit modes of the set pc's fills: [{ssu, tech, allow}]: whether the fill's Zenith cuff is a Skill Slots Up
        one that raises the limit (ssu), whether a Hiden cuff gives the wanted Tech skill its own place (tech), and the
        most crowding trees with a skill each allows. Every fill the calculator takes is in one of them (makeFiller
        allowAt: the Skill Slots Up cuff cannot raise the limit while a Zenith column of another group misses points,
        nor without the cuff room). */
    function limitModes(cf, miss) {
      var room = Q.cuffRoom, base = cf.allow - cf.ssuOpt - cf.techOpt, out = [];
      var ssuOk = cf.ssuOpt > 0 && room.count > 0 && room.points >= cf.ssuCuffSize;
      for (var q = 0; ssuOk && q < W; q++) if (cf.otherZ[q] && miss[q] > 0) ssuOk = false;
      var techOk = cf.techOpt > 0 && room.count > 0 && room.hiden > 0;
      [0, 1].forEach(function (ssu) {
        if (ssu && !ssuOk) return;
        [0, 1].forEach(function (tech) {
          if (tech && !techOk) return;
          if (ssu && tech && room.count < 2) return;
          out.push({ ssu: ssu, tech: tech, allow: base + (ssu ? cf.ssuOpt : 0) + (tech ? cf.techOpt : 0) });
        });
      });
      return out;
    }
    var LIMIT_NODES = 4000;   // branches of one set's limit fill at most (past it the checked fill decides)
    /** The limit fill of the set pc: the cheapest fill the calculator takes, as an exact points problem. Per limit
        mode (limitModes) at most `allow` crowding trees may have a skill. The fill on points with rows for the trees
        that must have none (packing columns, makeFiller; the others switched off) is a lower bound; when its answer
        leaves more trees with a skill than allowed, one of them, j, splits the fills: j has no skill (a row for j
        too), or j has one (counted: one fewer allowed for the rest); with none allowed left, every other tree gets its
        row. Each fill is in one branch, so the cheapest answer of the branches is the cheapest fill with at most
        `allow` crowding skills, and the calculator, which takes no other fill, has the last word.
        Returns {none: true} (no fill the calculator can take), {e} (the cheapest, taken), or null (it does not apply,
        it went past LIMIT_NODES, or the calculator refused its answer: the checked fill decides). */
    function limitCheck(room, capacity) {
      // (not with a kept Tower weapon or one with an automatic skill: their skills meet wants outside these counts)
      if (weapon && (weapon.tower || weapon.auto)) return null;
      var cf = crowdFor();
      if (!cf) return null;
      var modes = limitModes(cf, mem.miss);
      if (!modes.length || modes.every(function (m) { return m.allow < 0; })) { stats.limitNone++; return { none: true }; }
      var lf = limitFillFor();
      if (!lf) return null;
      var n = lf.n, j, q, fixedOn = 0;
      for (j = 0; j < n; j++) if (!lf.touched[j] && (cf.base[j] > lf.U[j] || cf.base[j] < lf.L[j])) fixedOn++;
      var colOf = {};   // tree -> its packing columns
      lf.cols.forEach(function (c, i) { (colOf[c.j] || (colOf[c.j] = [])).push(i); });
      var tot = new Float64Array(n), nodes = 0, over = false;
      function solve(F, S, b, lim, mode) {
        if (b < 0 || lim < 0 || over) return null;
        if (++nodes > LIMIT_NODES) { over = true; return null; }
        var miss2 = new Int32Array(lf.W2), k;
        for (k = 0; k < W; k++) miss2[k] = mem.miss[k];
        for (q = 0; q < lf.cols.length; q++) {
          var col = lf.cols[q], t0 = cf.base[col.j];
          var on = F[col.j] || (b === 0 && !S[col.j]);
          miss2[W + q] = !on ? COL_OFF : col.sign < 0 ? t0 - lf.U[col.j] : lf.L[col.j] - t0;
        }
        miss2[lf.cSsu] = mode.ssu ? 1 : COL_OFF;
        miss2[lf.cTech] = mode.tech ? 1 : COL_OFF;
        stats.limitFills++;
        var f = lf.filler.fill(miss2, mem.binArr, lim);
        if (!f) return null;
        // the crowding trees with a skill in its answer (not counted yet)
        for (k = 0; k < n; k++) tot[k] = cf.base[k];
        f.picks.forEach(function (c) { var sd = crowdStatic.side[c.k2]; for (var r = 0; r < sd.length; r += 2) tot[sd[r]] += sd[r + 1]; });
        var A = [];
        for (k = 0; k < n; k++) if (lf.touched[k] && !S[k] && (tot[k] > lf.U[k] || tot[k] < lf.L[k])) A.push(k);
        if (A.length <= b) return f;
        var jj = A[0];
        for (k = 1; k < A.length; k++) if (Math.max(tot[A[k]] - lf.U[A[k]], lf.L[A[k]] - tot[A[k]]) > Math.max(tot[jj] - lf.U[jj], lf.L[jj] - tot[jj])) jj = A[k];
        F[jj] = 1;
        var r1 = solve(F, S, b, lim, mode);
        F[jj] = 0;
        S[jj] = 1;
        var r2 = solve(F, S, b - 1, r1 ? r1.slotsUsed - 1 : lim, mode);
        S[jj] = 0;
        return r2 || r1;
      }
      var best = null;
      for (var mi = 0; mi < modes.length; mi++) {
        var m = modes[mi], b0 = m.allow - fixedOn;
        if (b0 < 0) continue;
        var f = solve(new Uint8Array(n), new Uint8Array(n), b0, best ? best.slotsUsed - 1 : room, m);
        if (over) { stats.limitFallback++; return null; }
        if (f) best = f;
      }
      if (!best) { stats.limitNone++; return { none: true }; }
      var e = evaluate(best.picks, capacity);
      if (e) return { e: e };
      stats.limitFallback++;
      return null;
    }

    /** One set (pieces pc, the class combination's fill): checked by the game's calculator, kept when it ranks. A
        set the calculator refuses with that fill (the skill limit) waits in `refused` (see settleRefused). */
    var refused = [], refusedAt = 0, inRefused = false;
    function checkSet() {
      stats.sets++;
      if (canBind && crowded()) { stats.crowded++; return; }
      var w = worst(), defence = mem.def[N] + wDef, capacity = mem.capacity, f = mem.f;
      if (w && (defence < w.defence || (defence === w.defence && capacity - f.slotsUsed < w.freeSlots))) return;
      var e = evaluate(f.picks, capacity);
      if (!e) {
        stats.rejected++;
        var ids = new Array(N);
        for (var q = 0; q < N; q++) ids[order[q]] = pc[q].id;
        refused.push({ pc: pc.slice(), def: mem.def[N], f: f, miss: mem.miss, binArr: mem.binArr, capacity: capacity, hasSp: mem.hasSp,
                       g: lG, z: lZ, ssu: lSsu, extrasUB: mem.extrasUB, ids: ids.concat(keptIds) });
        return;
      }
      stats.found++;
      keep.add(e);
    }

    /** The refused sets of a band, once its walk is over: best first (defence, then the free slots their cheapest fill
        on points leaves, the most any valid fill can leave), each one passed over when it can no longer rank, else
        the cheapest fill the calculator takes (limitCheck, else the checked fill), within the free slots that still
        rank. Settled after the band's other sets, the worst kept result is then near its final rank, so most of these
        are ruled out by their bound or by the LP at the fill's root. */
    function settleRefused(r) {
      for (var k = 0; k < N; k++) pc[k] = r.pc[k];
      mem.def[N] = r.def; mem.f = r.f; mem.miss = r.miss; mem.binArr = r.binArr; mem.capacity = r.capacity; mem.hasSp = r.hasSp;
      mem.extrasUB = r.extrasUB; lG = r.g; lZ = r.z; lSsu = r.ssu;
      var w = worst(), defence = r.def + wDef, capacity = r.capacity, freeUB = capacity - r.f.slotsUsed;
      if (w && (defence < w.defence || (defence === w.defence && freeUB < w.freeSlots))) { stats.refusedCut++; return; }
      if (tieCut(defence, freeUB, r.extrasUB, r.ids)) { stats.refusedCut++; return; }
      // within the slots that could still rank (all, unless the defence only ties the worst kept result)
      var room = w && defence === w.defence ? capacity - w.freeSlots : capacity;
      var got = null, checked = function (cap) {
        got = null;
        return exactFiller.fill(r.miss, r.binArr, room, function (picks) {
          var x = evaluate(picks, capacity);
          if (x) got = x;
          return !!x;
        }, crowdFor(), cap);
      };
      var lc0;
      if (Q.crossCheck) {
        // (dev/check-armor-search-proof.js: the limit fill and the checked fill, the calculator in the loop, settle
        // the same set; the free slots must agree wherever the checked fill ends within its step cap)
        lc0 = limitCheck(room, capacity);
        if (lc0) {
          var ref = checked();
          if (!ref || (!ref.unsettled && !ref.overLimit)) {
            var a1 = lc0.none ? -1 : lc0.e.freeSlots, a2 = got ? got.freeSlots : -1;
            if (a1 === a2) stats.crossAgree++;
            else { stats.crossDiff++; if (!stats.crossFirst) stats.crossFirst = { ids: r.ids, limit: a1, checked: a2 }; }
          } else stats.crossOpen++;
        }
      }
      // when the limit leaves room for other skills (the limit fill then branches), first the checked fill for a few
      // steps (exact when it ends within them: most sets of short lists); then the limit fill, then the checked fill
      // with its whole step cap
      var cf0 = crowdFor(), roomy = !cf0 || limitModes(cf0, r.miss).some(function (m) { return m.allow > 0; });
      var ex = roomy ? checked(CHECKED_FIRST_STEPS) : { unsettled: true };
      if (ex && (ex.unsettled || ex.overLimit)) {
        if (lc0 === undefined) lc0 = limitCheck(room, capacity);
        if (lc0) {
          if (lc0.none) return;
          stats.found++;
          keep.add(lc0.e);
          return;
        }
        ex = checked();
      }
      // over its step limit with no fill the calculator takes: not ruled in or out (see CHECKED_FILL_STEPS); a fill
      // found within it is kept, though one with more free slots may exist: also not settled
      if (ex && ex.unsettled) { stats.unsettled++; return; }
      if (ex && ex.overLimit) stats.unsettled++;
      if (!got) return;
      stats.found++;
      keep.add(got);
    }
    function byRank(a, b) {
      return b.def - a.def || (b.capacity - b.f.slotsUsed) - (a.capacity - a.f.slotsUsed) || compareIds(a.ids, b.ids);
    }

    function step(deadline) {
      if (finished) return true;
      for (;;) {
      while (depth >= 0 || pending.length || queueAt < queue.length || mem.active) {
        if (mem.active) { if (!members(deadline)) return false; continue; }
        if ((++stats.nodes & 255) === 0 && now() > deadline) return false;
        if (queueAt < queue.length) { settle(queue[queueAt++]); continue; }
        if (depth < 0) { takeQueue(); continue; }   // the walk is over: the last leaves
        if (depth === N) { leaf(); depth--; continue; }
        var list = L[depth];
        if (idx[depth] === 0) childList0(depth);
        var at = idx[depth]++;
        if (at >= childLen[depth]) { depth--; continue; }
        var i = at;
        var c = list[i];
        var w = worst();
        // below the worst kept result's defence (or the band)
        var ubd = def[depth] + c.def + sufDef[depth + 1] + wDef;
        if ((w && ubd < w.defence) || ubd < floorDef) {
          stats.defCut++;
          idx[depth] = childLen[depth];   // by defence: none after it can either
          continue;
        }
        // every set below was judged in a band above
        if (minDefP[depth] + c.minDef + sufMinDef[depth + 1] + wDef >= prevFloor) { stats.bandSkip++; continue; }
        var nd = depth + 1;
        var pn = pts[nd], pd = pts[depth];
        for (var t = 0; t < W; t++) pn[t] = pd[t] + c.pts[t];
        var bn = bins[nd], bd = bins[depth];
        for (t = 0; t < 7; t++) bn[t] = bd[t];
        if (c.slots > 0) { bn[c.slots]++; if (c.sp) bn[3 + c.slots]++; }
        def[nd] = def[depth] + c.def;
        gC[nd] = gC[depth] + c.lim.g;
        zC[nd] = zC[depth] + c.lim.z;
        ssuC[nd] = ssuC[depth] + c.lim.ssu;
        var lb = feasible(nd);
        if (lb < 0) { stats.feasCut++; continue; }
        var fub = bankCheck(depth, i);
        if (fub < 0) { stats.bankCut++; continue; }
        if (w) {
          var ubDef = def[nd] + sufDef[nd] + wDef;
          if (ubDef === w.defence && bn[1] + 2 * bn[2] + 3 * bn[3] + wCap + sufCap[nd] - lb < w.freeSlots) continue;
          if (ubDef === w.defence && Math.floor(fub + 1e-7) < w.freeSlots) { stats.bankFreeCut++; continue; }
        }
        chosen[depth] = c;
        chosenIdx[depth] = i;
        minDefP[nd] = minDefP[depth] + c.minDef;
        depth = nd;
        idx[depth] = 0;
      }
      // the band's refused sets, best first
      if (refusedAt === 0 && refused.length) refused.sort(byRank);
      inRefused = refused.length > 0;
      while (refusedAt < refused.length) {
        if (now() > deadline) return false;
        settleRefused(refused[refusedAt++]);
      }
      refused = []; refusedAt = 0; inRefused = false;
      // the band is walked: done when keep.max sets are in (all better than any set below the band) or no set is
      // below it; else once more with a band twice as wide
      if (keep.list.length >= keep.max || floorDef === -Infinity) { finished = true; return true; }
      prevFloor = floorDef;
      floorDef = topDef - BAND_FIRST * (Math.pow(BAND_GROW, stats.bands + 1) - 1) / (BAND_GROW - 1);
      if (floorDef <= sufMinDef[0] + wDef) floorDef = -Infinity;
      stats.bands++;
      depth = 0;
      idx[0] = 0;
      }
    }

    /** How far the walk of the current defence band is, 0-1: each class's subtree weighs the same within its slot (a
        wider band starts again from 0; band() says which). */
    function progress() {
      if (finished) return 1;
      var frac = 0, scale = 1;
      for (var k = 0; k < N && k <= depth; k++) {
        var len = childLen[k] || 1;
        var at = Math.max(0, Math.min(idx[k], len) - (k < depth ? 1 : 0));
        frac += scale * at / len;
        scale /= len;
      }
      return Math.min(1, frac);
    }

    return {
      step: step,
      progress: progress,
      band: function () { return stats.bands; },   // the defence round the walk is in (1 = the highest band)
      // what the pass is doing, in counts the page can show as they are: the sets checked so far, and in the band's
      // last phase the refused sets settled of how many (settleRefused)
      work: function () { return { checked: stats.sets, phase: inRefused ? "refused" : "walk", refusedDone: refusedAt, refusedTotal: refused.length }; },
      found: function () { return stats.found; },
      stats: function () {
        var s = Object.assign({}, stats);
        s.pieces = {};
        s.classes = {};
        order.forEach(function (i, k) { s.pieces[SLOTS[i]] = lists[i].length; s.classes[SLOTS[i]] = L[k].length; });
        s.decorations = dc.all.length;
        s.exactItems = dc.exact.length;
        s.fill = {};
        [["points", filler], ["checked", exactFiller]].concat(limitFill ? [["limit", limitFill.filler]] : []).forEach(function (x) {
          s.fill[x[0]] = JSON.parse(JSON.stringify(x[1].stats));
        });
        s.bank = bank.length;
        s.finished = finished;
        return s;
      }
    };
  }

  /** The kept results, best first, at most max. needMet = how many wanted skills a result must meet. */
  function makeKeep(max, needMet) {
    var keep = { list: [], max: max, needMet: needMet, seen: {}, version: 0 };   // version: counts the changes
    keep.add = function (e) {
      if (keep.seen[e.key]) return;
      var list = keep.list;
      if (list.length >= max && rank(e, list[list.length - 1]) >= 0) return;
      var lo = 0, hi = list.length;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (rank(list[mid], e) <= 0) lo = mid + 1; else hi = mid; }
      list.splice(lo, 0, e);
      keep.seen[e.key] = true;
      keep.version++;
      if (list.length > max) delete keep.seen[list.pop().key];
    };
    return keep;
  }

  /** Road gems on a Tower weapon: wanted skills that one gem reaches on its own, the hardest first, as many as
      the weapon has gem places. Returns {gems: [item], covered: {tree: true}}. */
  function chooseGems(Q) {
    var out = { gems: [], covered: {} };
    var w = Q.weapon;
    if (!w || !w.tower || !Q.allowTowerDecos) return out;
    var places = Math.max(0, Calc.MAX_DECOS - w.slots);
    var gems = D.decos.filter(function (it) { return it.kind === "g" && itemCount(Q, it) > 0; });
    Q.wanted.filter(function (wt) { return wt.tree; }).sort(function (a, b) { return b.need - a.need; }).forEach(function (wt) {
      if (out.gems.length >= places) return;
      var best = null, bestPts = 0;
      gems.forEach(function (g) {
        var p = 0;
        g.skills.forEach(function (pr) { if (pr[0] === wt.tree) p += pr[1]; });
        if (p >= wt.need && (!best || p < bestPts)) { best = g; bestPts = p; }
      });
      if (best && out.gems.filter(function (x) { return x === best.item; }).length < itemCount(Q, best)) {
        out.gems.push(best.item);
        out.covered[wt.tree] = true;
      }
    });
    return out;
  }

  /** A kept weapon's Zenith points in a group. */
  function weaponZenith(Q, group) { return Q.weapon ? zenithPoints(Q.weapon.zenith, group) : 0; }

  /** The armour's part of a list of wants (copies: a kept weapon's Zenith points and Road gems count already),
      plus the Skill Slots Up the list's normal skills need (part 361: 13 skills or more; a Road gem's skill is
      outside the limit, a wanted Tech skill from a Hiden cuff takes no slot): a Zenith column that raises a wanted
      Skill Slots Up or an implicit one. */
  function armourFor(Q, list, gem) {
    var out = [];
    list.forEach(function (w) {
      if (w.tree && gem.covered[w.tree]) return;
      var a = Object.assign({}, w, { orig: w });
      if (w.zgroup) {
        a.need = w.need - weaponZenith(Q, w.zgroup);
        if (a.need <= 0) return;
      }
      out.push(a);
    });
    var up = slotsUpNeed(list, gem);
    if (up.need > 0) {
      var g = D.R.room.slotsUpGroup, left = up.need - weaponZenith(Q, g);
      var col = out.filter(function (a) { return a.zgroup === g; })[0];
      if (col) { col.need = Math.max(col.need, left); col.slotsUp = up; }
      else if (left > 0) {
        var zid = D.R.raw.zenith.groups[g][up.need - 1];
        out.push({ zenith: zid, zgroup: g, need: left, requires: null, implicit: true, slotsUp: up, orig: { implicit: true } });
      }
    }
    return out;
  }

  /** {need, skills}: the Skill Slots Up level a list's normal skills need at best (0 up to 12 skills). */
  function slotsUpNeed(list, gem) {
    var normal = list.filter(function (w) { return w.tree && !gem.covered[w.tree]; });
    var tech = normal.some(function (w) { return w.hidenTech; });
    return { need: D.R.room.slotsUp(normal.length, tech), skills: normal.length };
  }

  /** Refuses wanted Zenith levels the sources cannot give (stats.impossible): each source (a kept weapon, each
      piece, the first cuff with one) gives one Zenith skill of 1 level (2 for a few unobtainable ZP pieces and one
      weapon), so per group and in all the wanted levels must fit what the allowed pieces and cuffs give. */
  function zenithCheck(Q, allowed, armourWanted) {
    var Z = D.R.raw.zenith;
    var cols = armourWanted.filter(function (a) { return a.zgroup; });
    var groups = {};
    Q.wanted.forEach(function (w) { if (w.zgroup) groups[w.zgroup] = true; });
    cols.forEach(function (a) { groups[a.zgroup] = true; });
    if (!Object.keys(groups).length) return;
    var capG = {}, capAll = 0;
    Object.keys(groups).forEach(function (g) { capG[g] = 0; });
    function best(zids) {   // the most one source of these gives: in all and per wanted group
      var b = { all: 0, g: {} };
      zids.forEach(function (zid) {
        var row = zid ? Z.skills[zid] : null;
        if (!row || !groups[row.group]) return;
        b.all = Math.max(b.all, row.points);
        b.g[row.group] = Math.max(b.g[row.group] || 0, row.points);
      });
      return b;
    }
    var sources = [Q.weapon ? [Q.weapon.zenith] : []];
    SLOTS.forEach(function (slot) { sources.push(allowed[slot].map(function (c) { return c.p ? c.p.zenith : 0; })); });
    // the cuff: the first kept cuff with a Zenith skill, else a Zenith cuff that fits beside the kept ones
    sources.push(Q.cuffRoom.zenith ? [Q.cuffRoom.zenith]
      : D.decos.filter(function (it) { return it.zenith && freeCuffFits(Q, it); }).map(function (it) { return it.zenith; }));
    sources.forEach(function (zids) {
      var b = best(zids);
      capAll += b.all;
      Object.keys(b.g).forEach(function (g) { capG[g] += b.g[g]; });
    });
    var up = cols.filter(function (a) { return a.slotsUp; })[0];
    var upText = up ? " (Skill Slots Up+" + up.slotsUp.need + " for " + up.slotsUp.skills + " skills)" : "";
    var lowRank = !Q.ownedOnly && Q.rank && Q.rank.band && Q.rank.gr < Rank.ZENITH_GR;
    // without a kept weapon the search has no weapon source: say so when one more level would do
    var noWeapon = function (short) { return !Q.weapon && short === 1 ? "; keep a weapon with that Zenith skill for one more" : ""; };
    function blame(a) {   // the want a refusal names: a wanted Zenith skill, else the last normal skill
      if (a && !a.implicit) return { zenith: a.orig.zenith };
      var z = Q.visible.filter(function (w) { return w.zgroup; }).pop();
      if (z) return { zenith: z.zenith };
      var n = Q.visible.filter(function (w) { return w.tree; }).pop();
      return n ? { skill: n.skill } : { zenith: a.zenith };
    }
    function push(a, problem) { var x = blame(a); x.problem = problem; Q.impossible.push(x); }
    // in all: every wanted group's levels, a group a kept weapon covers alone included (it takes the weapon)
    var total = 0;
    Q.wanted.forEach(function (w) {
      if (w.zgroup && !cols.some(function (a) { return a.zgroup === w.zgroup; })) total += w.need;
    });
    cols.forEach(function (a) { total += a.need + weaponZenith(Q, a.zgroup); });
    // two or more Zenith groups past the sources: say so in all (one group: its own reason below)
    if (total > capAll && Object.keys(groups).length > 1) {
      var z = cols.filter(function (c) { return !c.implicit; }).pop() || cols[cols.length - 1];
      push(z, "takes the Zenith skills to " + total + " level" + (total === 1 ? "" : "s") + upText + ", and these filters allow " + capAll +
        " at most: one Zenith skill of 1 level per source (" + (Q.weapon ? "the kept weapon, " : "") + "five pieces, one cuff)" +
        noWeapon(total - capAll));
      return;
    }
    for (var i = 0; i < cols.length; i++) {
      var a = cols[i], full = a.need + weaponZenith(Q, a.zgroup), cap = capG[a.zgroup];
      if (full <= cap) continue;
      var what = a.slotsUp && a.slotsUp.need >= full ? "makes " + a.slotsUp.skills + " skills, which need Skill Slots Up+" + a.slotsUp.need +
        " (" + (D.R.room.base + D.R.room.rankBonus) + " at most without it)" : "needs " + full + " Zenith level" + (full === 1 ? "" : "s");
      if (!Q.allowZenith) push(a, a.implicit ? what + ", from Zenith pieces, which the filters leave out" : "needs Zenith pieces, which the filters leave out");
      else if (lowRank && !cap && !a.implicit) push(a, "needs Zenith pieces, which need GR " + Rank.ZENITH_GR);
      else if (lowRank) push(a, what + ": Zenith pieces need GR " + Rank.ZENITH_GR + (cap ? ", and a Zenith cuff gives 1 level" : ""));
      else push(a, what + ", and the pieces and cuffs these filters allow give " + cap + noWeapon(full - cap));
      return;
    }
  }

  /** How a result names a wanted skill in missing: its skill id, or "z" + the Zenith skill id. */
  function wantedKey(w) { return w.zgroup ? "z" + w.zenith : w.skill; }

  /** The wanted normal skills no set of these filters can reach on its own, whatever the other wants: per tree the
      most points of the best piece per slot with its slots full of the best decoration (points per slot, rounded
      up: an upper bound), the weapon's slots, the kept cuffs and the best cuffs the room leaves. A want an automatic
      skill or a Road gem meets is reachable. [{skill, tree, need, most}] (most < need), for the page's "why". */
  function unreachable(Q, allowed, gem) {
    var out = [];
    var decos = D.decos.filter(function (it) { return (it.kind === "d" && it.slots >= 1 && it.slots <= 3) && itemCount(Q, it) > 0; });
    var cuffs = D.decos.filter(function (it) { return it.kind === "c" && freeCuffFits(Q, it); });
    function pts(skills, tree) { var v = 0; (skills || []).forEach(function (pr) { if (pr[0] === tree) v += pr[1]; }); return v; }
    var ws = Q.wanted.filter(function (w) { return w.tree && !gem.covered[w.tree]; });
    var at = {};   // tree -> places in ws
    ws.forEach(function (w, i) { (at[w.tree] || (at[w.tree] = [])).push(i); });
    var ratio = ws.map(function () { return 0; }), ratioSp = ratio.slice();
    decos.forEach(function (it) {
      it.skills.forEach(function (pr) {
        (at[pr[0]] || []).forEach(function (i) {
          var r = pts(it.skills, pr[0]) / it.slots;
          if (r > ratioSp[i]) ratioSp[i] = r;
          if (!it.sp && r > ratio[i]) ratio[i] = r;
        });
      });
    });
    // per slot and wanted skill: the most of its best piece (its points and its slots full of the best decoration);
    // whether a piece's automatic skill meets it
    var most = ws.map(function () { return 0; }), auto = ws.map(function () { return false; });
    var p = new Float64Array(ws.length);
    SLOTS.forEach(function (slot) {
      var best = ws.map(function () { return -Infinity; });
      allowed[slot].forEach(function (c) {
        var i;
        if (!c.p) { for (i = 0; i < ws.length; i++) best[i] = Math.max(best[i], 0); return; }
        p.fill(0);
        c.p.skills.forEach(function (pr) { var a = at[pr[0]]; if (a) for (var q = 0; q < a.length; q++) p[a[q]] += pr[1]; });
        var autoTree = c.p.auto ? D.R.treeOf(c.p.auto) : null;
        for (i = 0; i < ws.length; i++) {
          var w = ws[i];
          if (autoTree === w.tree && !auto[i]) {
            var l = positiveLevels(D.R.tree(w.tree)).filter(function (x) { return x.skill === c.p.auto; })[0];
            if (l && l.points >= w.need && !(Q.cls >= 0 && D.R.noEffect(c.p.auto, Q.cls))) auto[i] = true;
          }
          var v = p[i] + Math.ceil(c.slots * (c.p.sp ? ratioSp[i] : ratio[i]));
          if (v > best[i]) best[i] = v;
        }
      });
      for (var i = 0; i < ws.length; i++) most[i] += best[i] === -Infinity ? 0 : best[i];
    });
    ws.forEach(function (w, wi) {
      if (auto[wi]) return;
      var ratio1 = ratio[wi], most1 = most[wi];
      var wSlots = Q.weapon ? (Q.weapon.tower ? 0 : Q.weapon.slots) : Q.weaponSlots;
      most1 += Math.ceil(wSlots * ratio1);
      Q.cuffs.forEach(function (it) { most1 += pts(it.skills, w.tree); });
      // the best cuff, or two (a cuff with no points in the tree adds nothing to a pair)
      var room = Q.cuffRoom, bestCuffs = 0;
      var pos = cuffs.map(function (it) { return { it: it, v: pts(it.skills, w.tree) }; }).filter(function (x) { return x.v > 0; });
      pos.forEach(function (a, i) {
        if (room.count >= 1) bestCuffs = Math.max(bestCuffs, a.v);
        if (room.count >= 2) for (var j = i + 1; j < pos.length; j++) {
          var b = pos[j];
          if (a.it.slots + b.it.slots > room.points || (!a.it.slots && !b.it.slots && room.hiden < 2)) continue;
          bestCuffs = Math.max(bestCuffs, a.v + b.v);
        }
      });
      most1 += bestCuffs;
      if (most1 < w.need) out.push({ skill: w.skill, tree: w.tree, need: w.need, most: Math.max(0, most1), implicit: !!w.implicit });
    });
    return out;
  }

  /** A result for the caller: the set checked by the page's calculator, with its skills and numbers. */
  function finishResult(Q, e) {
    var ctx = ctxFor(Q.gender);
    ctx.anyWeaponSlots = Q.weaponSlots;
    var r = Calc.compute(e.set, ctx);
    var c = r.calc;
    var missing = Q.visible.filter(function (w) { return !meets(c, w, Q.cls); }).map(wantedKey);
    var skills = r.active.filter(function (s) { return !s.dropped; });
    var wantedTrees = Q.visible.map(function (w) { return w.tree; });
    var extraSkills = skills.filter(function (s) {
      return !s.negative && s.works && wantedTrees.indexOf(s.tree) === -1;
    });
    var side = sideSkills(c, Q.wanted);
    var score = (Q.visible.length - missing.length) * 1e8 + r.defence.total * 1e3 + e.freeSlots * 20 -
      side.negatives * 5 + side.extras;
    var out = { set: r.set, skills: skills, extraSkills: extraSkills, defence: r.defence.total, res: r.res,
                freeSlots: e.freeSlots, score: score, met: missing.length === 0, missing: missing,
                problems: r.problems };
    if (Q.levelBand) out.levels = levelNotes(Q, r.set);
    return out;
  }

  /**
   * Starts a search: start(query, onProgress) -> {step(budgetMs) -> true when done, result(), partial(), stop(),
   * cancel()}. partial(): while it runs, the best sets so far ({results, partial: true, stats}), null when unchanged.
   * The search is exhaustive: it ends when every armour combination has been ruled in or out (stats.complete),
   * however long that takes, unless the caller stops it (stop(): the result holds the best sets found so far,
   * stats.stopped) or the query sets a time limit (timeLimitMs, for tests: stats.timedOut). The Web Worker runs it
   * in short steps so it can hear "stop"; search() runs it to the end. onProgress({done, total, found, kept, pass,
   * passes, relaxed, ms}) now and then: done / total = an estimate of the share of the search walked (each piece's
   * branch weighs the same in its slot), found = valid sets met so far.
   */
  function start(query, onProgress) {
    if (!D) throw new Error("ArmorSearch: load the data first (loadData or setData)");
    var t0 = now();
    var Q = readQuery(query);
    var allowed = {};
    SLOTS.forEach(function (slot) { allowed[slot] = allowedPieces(Q, slot); });
    var gem = chooseGems(Q);
    var armourWanted = armourFor(Q, Q.wanted, gem);
    if (!Q.impossible.length) zenithCheck(Q, allowed, armourWanted);
    // wants no set of these filters reaches on its own: no set meets them all, and only the pass without the one
    // such want (when there is just one) can find sets that miss one skill
    var cannot = Q.impossible.length ? [] : unreachable(Q, allowed, gem);
    var passes = [], passIndex = 0, relaxed = false, done = false, stopped = false, cancelled = false, timedOut = false;
    var keep = makeKeep(Q.maxResults, Q.visible.length);
    var lastProgress = 0, foundBefore = 0, checkedBefore = 0;
    var allStats = [];
    var names = [];   // per pass: the wanted skill it leaves out (relaxed passes)

    if (Q.wanted.length && !Q.impossible.length && !cannot.length) {
      wantedWays(Q).forEach(function (list) { passes.push(makePass(Q, allowed, armourFor(Q, list, gem), gem.gems, keep)); names.push(null); });
    }
    if (cannot.length && Q.visible.length > 1) relax();

    function relax() {
      // nothing meets every wanted skill: once more without each wanted skill in turn
      relaxed = true;
      keep = makeKeep(Q.maxResults, Q.visible.length - 1);
      Q.visible.forEach(function (w) {
        // a set without w still misses the others no set reaches
        if (cannot.some(function (c) { return c.tree !== w.tree && !(c.implicit && w.requires && w.requires.tree === c.tree); })) return;
        // without w (and the tree only w's Zenith skill needed); one skill fewer may need less Skill Slots Up
        var rest = Q.wanted.filter(function (x) {
          if (x === w) return false;
          return !(x.implicit && w.requires && w.requires.tree === x.tree &&
                   !Q.visible.some(function (o) { return o !== w && o.requires && o.requires.tree === x.tree; }));
        });
        // the ways to light the other Zenith skills: the needed tree's (a partial list; the calculator decides)
        Q.alts.forEach(function (g) {
          if (g.zenith === w || rest.some(function (x) { return x.tree === g.ways[0].tree; })) return;
          rest.push({ skill: g.ways[0].skill, tree: g.ways[0].tree, need: g.ways[0].need, implicit: true });
        });
        passes.push(makePass(Q, allowed, armourFor(Q, rest, gem), gem.gems, keep));
        names.push(wantedKey(w));
      });
    }

    function found() { return foundBefore + (passIndex < passes.length ? passes[passIndex].found() : 0); }

    function report(force) {
      if (!onProgress || (!force && now() - lastProgress < 100)) return;
      lastProgress = now();
      // the first pass is the whole search unless it finds nothing; the passes without one skill share the rest
      var share = passIndex < passes.length ? (passIndex + passes[passIndex].progress()) / passes.length : 1;
      var wk = passIndex < passes.length ? passes[passIndex].work() : { checked: 0, phase: "done", refusedDone: 0, refusedTotal: 0 };
      onProgress({ done: Math.round(1000 * share), total: 1000, found: found(), kept: keep.list.length,
                   checked: checkedBefore + wk.checked, phase: wk.phase, refusedDone: wk.refusedDone, refusedTotal: wk.refusedTotal,
                   pass: Math.min(passIndex + 1, passes.length), passes: passes.length, relaxed: relaxed,
                   without: relaxed ? names[passIndex] || null : null, ms: Math.round(now() - t0),
                   band: passIndex < passes.length ? passes[passIndex].band() : 0 });
    }

    function closePass() {
      var p = passes[passIndex];
      foundBefore += p.found();
      checkedBefore += p.work().checked;
      allStats.push(p.stats());
      passIndex++;
    }

    function runSteps(budgetMs) {
      if (done) return true;
      var stopAt = now() + (budgetMs === undefined ? Infinity : budgetMs);
      if (Q.timeLimitMs) stopAt = Math.min(stopAt, t0 + Q.timeLimitMs);
      while (passIndex < passes.length) {
        tick = report;
        var fin;
        try { fin = passes[passIndex].step(stopAt); } finally { tick = null; }
        report();
        if (!fin) {
          if (Q.timeLimitMs && now() >= t0 + Q.timeLimitMs) { timedOut = true; closePass(); done = true; return true; }
          return false;   // the caller's step is over; the next step goes on
        }
        closePass();
        if (passIndex === passes.length && !relaxed && !keep.list.length && Q.visible.length > 1) relax();
      }
      done = true;
      report(true);
      return true;
    }

    /** Ends the search now; result() then holds the best sets found so far (stats.stopped, not complete). */
    function stop() {
      if (done) return;
      stopped = true;
      done = true;
      if (passIndex < passes.length) closePass();
    }

    /** The kept sets as results (the page's calculator has the last word: a set it finds a problem in is a bug here,
        counted in invalid). */
    function keptResults() {
      var results = keep.list.map(function (e) { return finishResult(Q, e); });
      var invalid = results.filter(function (r) { return r.problems.length; }).length;
      results = results.filter(function (r) { return !r.problems.length; });
      results.forEach(function (r) { delete r.problems; });
      return { results: results, invalid: invalid };
    }

    /** While the search runs: the best sets found so far, as result() gives them but marked partial (the list can still
        change; a set below may yet be beaten), or null when the kept list has not changed since the last call. */
    var lastKeep = null, lastVersion = -1;
    function partial() {
      if (done || (keep === lastKeep && keep.version === lastVersion)) return null;
      lastKeep = keep;
      lastVersion = keep.version;
      if (!keep.list.length) return null;
      var kr = keptResults();
      return { results: kr.results, partial: true, truncated: true,
               stats: { ms: Math.round(now() - t0), partial: true, relaxed: relaxed, found: found(), invalid: kr.invalid,
                        impossible: Q.impossible, notes: Q.notes, unreachable: cannot, levelBand: Q.levelBand } };
    }

    function result() {
      var kr = keptResults(), results = kr.results, invalid = kr.invalid;
      var unsettled = allStats.reduce(function (n, p) { return n + (p.unsettled || 0); }, 0);
      var complete = !stopped && !timedOut && !cancelled && !unsettled;
      return {
        results: results,
        stats: {
          ms: Math.round(now() - t0),
          wanted: Q.wanted.map(function (w) {
            return w.zgroup ? { zenith: w.zenith, group: w.zgroup, need: w.need }
              : { skill: w.skill, tree: w.tree, need: w.need, implicit: !!w.implicit };
          }),
          // the Skill Slots Up the wanted normal skills need at best (13 skills or more), and how many they are
          slotsUp: slotsUpNeed(Q.wanted, gem),
          impossible: Q.impossible, notes: Q.notes, relaxed: relaxed, unreachable: cannot, complete: complete, stopped: stopped,
          levelBand: Q.levelBand, timedOut: timedOut, cancelled: cancelled, unsettled: unsettled, found: found(), gems: gem.gems, invalid: invalid,
          passes: allStats
        },
        // not every set was ruled in or out, so better ones may exist
        truncated: !complete
      };
    }

    return { step: runSteps, result: result, partial: partial, stop: stop, cancel: function () { cancelled = true; stop(); } };
  }

  /**
   * "More skills that still fit" (Athena's additional skills): for one set (a search result), the skills of other
   * trees that its free decoration slots (pieces, the kept or "any" weapon) and free cuff room can still turn on,
   * with every wanted skill still met and the new skill not pushed out by the skill limit. Per tree the cheapest
   * addition (fewest slots, then fewest cuffs) of up to MORE_ITEMS items, checked by the page's calculator.
   * Returns {skills: [{skill, tree, name, points, decos: [item], cuffs: [item], slots, set}], ms}.
   */
  var MORE_ITEMS = 4, MORE_STEPS = 4000;
  function moreSkills(query, rawSet) {
    var t0 = now(), R = D.R;
    var Q = readQuery(query);
    var set = Calc.normalize(rawSet);
    var ctx = ctxFor(Q.gender);
    ctx.anyWeaponSlots = Q.weaponSlots;
    var base = Calc.compute(set, ctx);
    if (base.problems.length) return { skills: [], ms: Math.round(now() - t0), error: base.problems[0] };
    var wantedTrees = {};
    Q.wanted.forEach(function (w) { if (w.tree) wantedTrees[w.tree] = true; });
    function ok(c) { return Q.visible.every(function (w) { return meets(c.calc, w, Q.cls); }); }
    if (!ok(base)) return { skills: [], ms: Math.round(now() - t0) };
    // free decoration room: [{where: armour index | "weapon", room, sp}]
    var bins = [];
    base.pieces.forEach(function (p, k) {
      if (p.piece && p.slots.value - p.decos.used > 0) bins.push({ where: k, room: p.slots.value - p.decos.used, sp: !!p.piece.sp });
    });
    var anyWeapon = !set.weapon[1] && Q.weaponSlots > 0;
    if (base.weaponSlots && !base.weaponSlots.tower && base.weaponSlots.capacity > base.weaponSlots.used) {
      bins.push({ where: "weapon", room: base.weaponSlots.capacity - base.weaponSlots.used, sp: false });
    } else if (anyWeapon && !base.weapon) bins.push({ where: "weapon", room: Q.weaponSlots, sp: false });
    var room = cuffRoom(set.cuffs.map(function (id) { return D.items[id]; }).filter(Boolean));
    var maxBin = bins.reduce(function (m, b) { return Math.max(m, b.room); }, 0);
    var active = {};
    base.active.forEach(function (a) { if (!a.dropped && !a.negative) active[a.tree] = true; });
    var out = [];
    R.trees.forEach(function (t) {
      if (wantedTrees[t.id] || active[t.id] || !/[A-Za-z]/.test(t.name)) return;
      var levels = positiveLevels(t);
      if (!levels.length || levels[0].points >= 1000) return;
      if (Q.cls >= 0 && R.noEffect(levels[0].skill, Q.cls)) return;
      if (Q.cls < 0 && R.isTechTree(t.id)) return;   // a Tech skill works only with its weapon class: none picked
      var want = { skill: levels[0].skill, tree: t.id, need: levels[0].points };
      var have = 0;
      base.trees.forEach(function (x) { if (x.tree === t.id) have = x.total; });
      var gives = function (it) { var v = 0; it.skills.forEach(function (pr) { if (pr[0] === t.id) v += pr[1]; }); return v; };
      var cands = D.decos.filter(function (it) {
        if (it.kind === "c") return room.count > 0 && it.slots <= room.points && (it.slots > 0 || room.hiden > 0) && itemCount(Q, it) > 0 && gives(it) > 0;
        return it.kind === "d" && it.slots >= 1 && it.slots <= maxBin && itemCount(Q, it) > 0 && gives(it) > 0 &&
          (!it.sp || bins.some(function (b) { return b.sp; }));
      }).sort(function (a, b) { return gives(b) - gives(a) || a.slots - b.slots || a.item - b.item; });
      if (!cands.length) return;
      var best = null, steps = 0, picks = [];
      function cost(list) {
        var sl = 0, cu = 0;
        list.forEach(function (it) { if (it.kind === "c") cu++; else sl += it.slots; });
        return sl * 4 + cu;
      }
      function tryList(list) {
        // place the decorations (SP ones only in SP bins), add the cuffs, ask the calculator
        var decos = list.filter(function (it) { return it.kind !== "c"; }).sort(function (a, b) { return b.sp - a.sp || b.slots - a.slots; });
        var left = bins.map(function (b) { return b.room; }), put = [];
        var placed = (function go(k) {
          if (k === decos.length) return true;
          for (var i = 0; i < bins.length; i++) {
            if (left[i] < decos[k].slots || (decos[k].sp && !bins[i].sp)) continue;
            left[i] -= decos[k].slots; put[k] = i;
            if (go(k + 1)) return true;
            left[i] += decos[k].slots;
          }
          return false;
        })(0);
        if (!placed) return null;
        var cu = list.filter(function (it) { return it.kind === "c"; });
        var pts = 0, hid = 0;
        cu.forEach(function (it) { pts += it.slots; if (!it.slots) hid++; });
        if (cu.length > room.count || pts > room.points || hid > room.hiden) return null;
        var ns = Calc.normalize(JSON.parse(JSON.stringify(set)));
        decos.forEach(function (it, k) {
          var b = bins[put[k]];
          if (b.where === "weapon") ns.weapon[3].push(it.item); else ns.armour[b.where][3].push(it.item);
        });
        cu.forEach(function (it) { ns.cuffs.push(it.item); });
        var c = Calc.compute(ns, ctx);
        if (c.problems.length || !ok(c) || !meets(c.calc, want, Q.cls)) return null;
        return ns;
      }
      (function dfs(from, sum) {
        if (++steps > MORE_STEPS) return;
        if (sum + have >= want.need) {
          var c0 = cost(picks);
          if (!best || c0 < best.cost) {
            var ns = tryList(picks);
            if (ns) best = { cost: c0, list: picks.slice(), set: ns };
          }
          return;
        }
        if (picks.length >= MORE_ITEMS) return;
        for (var i = from; i < cands.length; i++) {
          var it = cands[i];
          if (it.kind === "c" && picks.indexOf(it) !== -1) continue;   // a cuff once
          picks.push(it);
          if (!best || cost(picks) < best.cost) dfs(it.kind === "c" ? i + 1 : i, sum + gives(it));
          picks.pop();
        }
      })(0, 0);
      if (!best) return;
      out.push({ skill: want.skill, tree: t.id, name: R.skillName(want.skill), points: want.need,
                 decos: best.list.filter(function (it) { return it.kind !== "c"; }).map(function (it) { return it.item; }),
                 cuffs: best.list.filter(function (it) { return it.kind === "c"; }).map(function (it) { return it.item; }),
                 slots: best.list.reduce(function (n, it) { return n + (it.kind === "c" ? 0 : it.slots); }, 0), set: best.set });
    });
    out.sort(function (a, b) { return a.slots - b.slots || a.cuffs.length - b.cuffs.length || a.name.localeCompare(b.name); });
    return { skills: out, ms: Math.round(now() - t0) };
  }

  /** Runs a whole search: {results, stats, truncated}. */
  function search(query, onProgress) {
    var job = start(query, onProgress);
    job.step();
    return job.result();
  }

  /** The answer for a search that could not run (an error), in the shape of a search result. */
  function failed(err) {
    return { results: [], stats: { error: String(err && err.message || err) }, truncated: false };
  }

  var ArmorSearch = { setData: setData, loadData: loadData, addWeapons: addWeapons, start: start, search: search,
                      failed: failed, moreSkills: moreSkills, resolveWanted: function (w, cls) { return resolveWanted(w, int(cls, -1)); },
                      data: function () { return D; } };
  if (node) module.exports = ArmorSearch;
  else root.ArmorSearch = ArmorSearch;
})(typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : this);
