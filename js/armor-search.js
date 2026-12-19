/* The Set builder's skill search: the skills a hunter wants in, armour sets that give them out. No page code: the
   browser runs it in a Web Worker (js/armor-search-worker.js), node runs it in dev/check-armor-search.js.

   Every set it returns is checked with the game's own rules (js/armor-calc.js, js/armor-rules.js): the wanted
   skills are active (not dropped by the skill limit), work with the weapon class, and the set has no problem
   (gender, slots, kinds). docs/armor-set-builder.md "Skill search" has the query, the result and the method.

   Method, in short:
   1. Pieces per slot: the ones the query allows (gender, blademaster/gunner, Zenith, rank, owned, excluded), at
      their highest level (or the owned level), cut to those no other piece beats (dominance: at least the points
      in every wanted tree, as many slots, as many limit pieces, as much defence).
   2. Branch and bound over the five slots, pieces in order of defence: a branch stops when even the best pieces
      left and the best decorations in every free slot cannot reach a wanted total, or when its defence cannot
      reach the worst kept result.
   3. Each complete set gets the fewest decoration slots and cuffs that reach every wanted total (an exact small
      search over the best decorations per tree and size; cached by what is missing and the free slots), then the
      game's calculator decides. A Tower weapon takes Road gems for wanted skills a single gem reaches. SP
      decorations (hvmhfz_re part 404) go only in SP pieces: in a set's SP slots, never in another piece or a weapon.
   4. Ranked: all wanted skills met, then defence, free slots, fewer negative skills, more other skills.
   When nothing meets every wanted skill, it searches again without one wanted skill at a time and says which is
   missing. A search that hits its time limit says so (truncated).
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
  var DEFAULT_TIME_MS = 8000;
  var FILL_NODE_LIMIT = 20000;     // per decoration search; beyond it the answer may not be the cheapest
  var SLOT_COST = 16;              // a decoration slot costs more than a cuff (cuffs take no armour slot)
  var ITEMS_PER_TREE = 3;          // decorations kept per wanted tree and size (6 for "only what I own")

  var D = null;                    // the game data (setData)

  function now() {
    return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  }

  function int(v, dflt) { var n = Number(v); return isFinite(n) ? Math.trunc(n) : dflt; }

  // ---- data ----------------------------------------------------------------------------------------------

  /** Takes the site's files as parsed JSON: {rules: data/armor/rules.json, index: data/armor/index.json,
      pieces: {head: data/armor/head.json, ...}, weaponTypes: data/weapons/index.json (optional),
      weapons: {class: data/weapons/<type>.json} (optional, needed for a query with a weapon id)}. */
  function setData(src) {
    var R = Rules.make(src.rules);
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
                  sp: f.sp === undefined ? false : !!r[f.sp] };   // an SP piece: only it takes SP decorations
        // a G-rank or Zenith upgrade of an HR piece needs G Rank (js/armor-rank.js pieceCraft)
        if (p.craft) p.craft = Rank.pieceCraft(p.craft, p.rarity, p.limitKind);
        p.row = Calc.armourRow(p);
        pieces[slot].push(p);
        byId[slot][p.id] = p;
      });
    });
    var items = {}, decos = [], spItem = {};
    // SP decorations fit only SP pieces (the client's fit test 0x10babb10, hvmhfz_re part 404)
    (src.index.spDecorations || []).forEach(function (id) { spItem[id] = true; });
    src.index.decorations.forEach(function (d) {
      var it = { item: d[0], name: d[1], kind: d[2], slots: d[3], skills: d[4], obtainable: !!d[5], zenith: d[6],
                 firstTree: d[7], firstPoints: d[8], cuffKind: d[9] || "", gCuff: !!d[10], sp: !!spItem[d[0]] };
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
    D = { R: R, index: src.index, version: src.index.version || "", pieces: pieces, byId: byId, items: items,
          craft: SLOTS.every(function (s) { return src.pieces[s].fields.indexOf("craft") !== -1; }),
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
    ].concat(SLOTS.map(function (s) { return getJson("data/armor/" + s + ".json"); }))).then(function (all) {
      var pieces = {};
      SLOTS.forEach(function (s, i) { pieces[s] = all[3 + i]; });
      return setData({ rules: all[0], index: all[1], weaponTypes: all[2], pieces: pieces });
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
      maxResults: Math.max(1, Math.min(MAX_RESULTS, int(q.maxResults, DEFAULT_RESULTS))),
      timeLimitMs: Math.max(50, int(q.timeLimitMs, DEFAULT_TIME_MS)),
      wanted: [], impossible: [], notes: []
    };
    // an HR hunter (a band, no GR): no G cuffs, no G-rank or Zenith decorations; pieces go by their craft rank
    Q.noGRank = !!(Q.rank && Q.rank.band && !Q.rank.gr);
    if (Q.rank && !D.craft) {
      Q.notes.push("The game data has no craft ranks, so the rank filter was not applied");
      Q.rank = null;
    }
    var weaponId = int(q.weaponId, 0);
    if (cls >= 0 && weaponId) {
      Q.weapon = (D.weapons[cls] || {})[weaponId] || null;
      if (!Q.weapon) throw new Error("Unknown weapon " + weaponId + " of class " + cls + " (or its data is not loaded)");
    }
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
    Q.wanted.forEach(function (z) {
      if (!z.requires || byTree[z.requires.tree]) return;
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
    if (!Q.allowZenith && it.zenith) return 0;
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
      return [pieceAt(fp, Q.ownedOnly && Q.inv.pieces[slot][fp.id] ? Q.inv.pieces[slot][fp.id] : fp.maxLevel)];
    }
    var out = [];
    D.pieces[slot].forEach(function (p) {
      if (Q.exPiece[slot + ":" + p.id]) return;
      var level = p.maxLevel || 1;
      if (Q.ownedOnly) {
        var own = Q.inv.pieces[slot][p.id];
        if (!own) return;
        level = Math.min(own, level);
      } else if (!p.obtainable) return;
      if (!R.canWear(p.flags, Q.gender)) return;
      if (Q.kind && !R.kindFits(p.flags, Q.kind)) return;
      if (!Q.allowZenith && ((p.limitKind & 2) || p.zenith)) return;
      if (!Q.ownedOnly && !Rank.fits(p.craft, Q.rank)) return;   // what the character owns needs no smithy
      out.push(pieceAt(p, level));
    });
    if (!out.length) out.push(emptyPiece(slot));
    return out;
  }

  function pieceAt(p, level) {
    return { slot: p.slot, p: p, level: level, def: D.R.defenceAt(p.row, level), slots: D.R.slotsAt(p.row, level),
             rank: (p.limitKind & 1) + ((p.limitKind >> 1) & 1) };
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

  /** The pieces of a slot no other one beats for this search. A piece beats another when it has at least its
      points in every wanted tree (points above a tree's need count as the need), as many slots, as many skill
      limit pieces (G-rank / Zenith) and as much defence. Sorted by defence, highest first. */
  function bestPieces(list, wanted, tight, spMatters) {
    var groups = {};
    var wantedTree = {};
    wanted.forEach(function (w) { if (w.tree) wantedTree[w.tree] = true; });
    list.forEach(function (c) {
      var wp = c.p ? wantedPoints(c.p.skills, wanted) : { pts: new Int32Array(wanted.length), neg: 0 };
      // with a tight skill limit, the trees a piece adds points to beyond the wanted ones (they may take slots)
      c.off = 0;
      if (tight && c.p) {
        var seen = {};
        c.p.skills.forEach(function (pr) { if (pr[1] && !wantedTree[pr[0]] && !seen[pr[0]]) { seen[pr[0]] = true; c.off++; } });
      }
      if (c.p && c.p.zenith) for (var z = 0; z < wanted.length; z++) if (wanted[z].zgroup) wp.pts[z] += zenithPoints(c.p.zenith, wanted[z].zgroup);
      c.pts = wp.pts;
      c.neg = wp.neg;
      c.cap = new Int32Array(wanted.length);
      for (var i = 0; i < wanted.length; i++) c.cap[i] = Math.min(c.pts[i], wanted[i].need);
      // an SP piece's slots also take SP decorations: when one helps, only another SP piece beats it
      c.sp = !!(spMatters && c.p && c.p.sp && c.slots > 0);
      var key = Array.prototype.join.call(c.cap, ",") + "|" + c.slots + "|" + c.rank + "|" + c.off + (c.sp ? "|sp" : "");
      var g = groups[key];
      if (!g || c.def > g.def || (c.def === g.def && c.neg > g.neg)) groups[key] = c;
    });
    var keys = Object.keys(groups);
    var cands = keys.map(function (k) { return groups[k]; });
    cands.sort(function (a, b) { return b.def - a.def; });
    var kept = [];
    var W = wanted.length;
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i], beaten = false;
      for (var j = 0; j < kept.length && !beaten; j++) {
        var k = kept[j];   // kept ones have at least c's defence (sorted)
        if (k.slots < c.slots || k.rank < c.rank || k.off > c.off || (c.sp && !k.sp)) continue;
        var ok = true;
        for (var t = 0; t < W; t++) if (k.cap[t] < c.cap[t]) { ok = false; break; }
        beaten = ok;
      }
      if (!beaten) kept.push(c);
    }
    return kept;
  }

  // ---- decorations ---------------------------------------------------------------------------------------

  /** The decorations and cuffs worth trying: per wanted tree and size (cuffs take no armour slot: size 0, and their
      own cuff size csize 0-2) the best few, plus any that help two or more wanted trees; one that another beats (no
      bigger, the same cuff size, at least its points in every wanted tree) is left out unless the character's
      counts matter. Cuffs: only those that fit beside the kept ones (freeCuffFits). */
  function decoCandidates(Q, wanted, tight) {
    var W = wanted.length, useful = [];
    var wantedTree = {};
    wanted.forEach(function (w) { if (w.tree) wantedTree[w.tree] = true; });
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
      if (!helps) return;
      // near the skill limit: the unwanted trees it adds points to (multi-tree "SP" decorations switch on skills
      // of their own, which take slots); the fill pays for them
      var off = 0;
      if (tight) it.skills.forEach(function (pr) { if (pr[1] > 0 && !wantedTree[pr[0]]) off++; });
      useful.push({ it: it, size: it.kind === "c" ? 0 : it.slots, csize: it.kind === "c" ? it.slots : 0, pts: wp.pts,
                    neg: wp.neg, helps: helps, max: it.kind === "c" ? 1 : count, off: off, sp: !!it.sp });
    });
    if (!Q.ownedOnly) {
      useful = useful.filter(function (a) {
        return !useful.some(function (b) {
          if (b === a || (b.size === 0) !== (a.size === 0) || b.size > a.size || b.csize !== a.csize || b.off > a.off ||
              (b.sp && !a.sp)) return false;
          var strict = b.size < a.size || b.neg > a.neg;
          for (var i = 0; i < W; i++) {
            if (b.pts[i] < a.pts[i]) return false;
            if (b.pts[i] > a.pts[i]) strict = true;
          }
          return strict || (b.it.item < a.it.item && b.neg === a.neg);
        });
      });
    }
    var keep = {};
    var per = Q.ownedOnly ? 2 * ITEMS_PER_TREE : ITEMS_PER_TREE;
    // SP decorations (only for SP pieces) are kept apart: they never push out the ones every piece takes
    for (var t = 0; t < W; t++) [false, true].forEach(function (sp) {
      [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0], [3, 0]].forEach(function (sz) {   // [size, cuff size]
        useful.filter(function (c) { return c.size === sz[0] && c.csize === sz[1] && c.pts[t] > 0 && c.sp === sp; })
          .sort(function (a, b) { return b.pts[t] - a.pts[t] || b.helps - a.helps || b.neg - a.neg || a.it.item - b.it.item; })
          .slice(0, per).forEach(function (c) { keep[c.it.item] = c; });
        // and the best ones with no unwanted tree
        if (tight) useful.filter(function (c) { return c.size === sz[0] && c.csize === sz[1] && c.pts[t] > 0 && !c.off && c.sp === sp; })
          .sort(function (a, b) { return b.pts[t] - a.pts[t] || b.neg - a.neg || a.it.item - b.it.item; })
          .slice(0, per).forEach(function (c) { keep[c.it.item] = c; });
      });
    });
    useful.forEach(function (c) { if (c.helps >= 2) keep[c.it.item] = c; });
    var out = Object.keys(keep).map(function (k) { return keep[k]; });
    out.sort(function (a, b) { return (a.sp ? 1 : 0) - (b.sp ? 1 : 0) || a.it.item - b.it.item; });   // SP ones last
    out.forEach(function (c, i) { c.i = i; });
    return out;
  }

  /**
   * The cheapest decorations and cuffs that reach every wanted total: fill(missing points per wanted tree, bins
   * of 3, 2 and 1 slots) -> {cost, slotsUsed, picks: [candidate]} or null. Cheapest = fewest slots, then fewest
   * cuffs. Cuffs within the room the kept ones leave (room: cuffRoom): its places, size points and Hiden cuff
   * (hvmhfz_re part 360). SP decorations (candidates with sp) take at most S slots (fill's last argument: the set's
   * SP pieces' slots; placeAll puts them there). Answers are cached by the arguments.
   */
  function makeFiller(cands, W, room, limited) {
    var cuffMax = room.count, CUFF_POINTS = room.points, MAX_HIDEN = room.hiden;
    var byTree = [], rate = [], cuffBest = [];
    for (var t = 0; t < W; t++) {
      byTree.push(cands.filter(function (c) { return c.pts[t] > 0; })
        .sort(function (a, b) { return (b.pts[t] / (b.size || 0.5)) - (a.pts[t] / (a.size || 0.5)); }));
      rate.push(0);
      var cuffs = [];
      cands.forEach(function (c) {
        if (c.pts[t] <= 0) return;
        if (c.size) rate[t] = Math.max(rate[t], c.pts[t] / c.size);
        else cuffs.push(c.pts[t]);
      });
      cuffs.sort(function (a, b) { return b - a; });
      cuffBest.push(cuffs.slice(0, cuffMax).reduce(function (s, v) { return s + v; }, 0));
    }
    // How many "slot-equivalents" one decoration slot can give across the wanted trees (1 unless a decoration
    // helps two trees): the branch and bound's sum test.
    var multi = 1;
    cands.forEach(function (c) {
      if (!c.size) return;
      var s = 0;
      for (var t = 0; t < W; t++) if (c.pts[t] > 0 && rate[t] > 0) s += c.pts[t] / rate[t];
      multi = Math.max(multi, s / c.size);
    });
    // the same per pair of trees (pairM[t * W + u]): two trees no decoration serves together need their slots apart
    var pairM = new Float64Array(W * W), eq = new Float64Array(W);
    cands.forEach(function (c) {
      if (!c.size) return;
      for (var t = 0; t < W; t++) {
        if (!rate[t]) continue;
        var a = c.pts[t] > 0 ? c.pts[t] / rate[t] : 0;
        for (var u = t + 1; u < W; u++) {
          if (!rate[u]) continue;
          var e = (a + (c.pts[u] > 0 ? c.pts[u] / rate[u] : 0)) / c.size;
          if (e > pairM[t * W + u]) pairM[t * W + u] = e;
        }
      }
    });
    var cache = new Map();
    var stats = { calls: 0, hits: 0, nodes: 0, overflow: 0 };
    // many wanted trees: a cheaper search per set (its answer may use a slot more), so more sets get tried
    var nodeLimit = W > 9 ? FILL_NODE_LIMIT / 8 : FILL_NODE_LIMIT;

    function fill(miss, A, B, C, S) {
      S = S || 0;
      var key = Array.prototype.join.call(miss, ",") + "|" + A + "," + B + "," + C + (S ? "|" + S : "");
      stats.calls++;
      if (cache.has(key)) { stats.hits++; return cache.get(key); }
      var d = Array.prototype.slice.call(miss);
      var best = Infinity, bestPick = null, pick = [], seen = new Map(), used = new Int32Array(cands.length);
      var nodes = 0, over = false;
      function fits(n1, n2, n3) {
        return n3 <= A && n2 <= A - n3 + B && n1 <= 3 * (A - n3) + 2 * B + C - 2 * n2;
      }
      function rec(n1, n2, n3, cu, cp, ch, cost, cuffKey, ns) {
        if (++nodes > nodeLimit) { over = true; return; }
        var t = -1, lb = 0, sum = 0, i, pairs = 0;
        for (i = 0; i < W; i++) {
          eq[i] = 0;
          if (d[i] <= 0) continue;
          if (t < 0) t = i;
          var r = d[i] - (cu ? cuffBestLeft(i, cu) : cuffBest[i]);
          if (r > 0) {
            if (!rate[i]) return;
            lb = Math.max(lb, Math.ceil(r / rate[i] - 1e-9));
            eq[i] = r / rate[i];
            sum += eq[i];
            pairs++;
          }
        }
        if (t < 0) {
          if (cost < best) { best = cost; bestPick = pick.slice(); }
          return;
        }
        // all the missing trees together: the free slots left cannot give more than multi slot-equivalents each
        var freeSlots = 3 * A + 2 * B + C - n1 - 2 * n2 - 3 * n3;
        if (sum / multi > freeSlots + 1e-9) return;
        if (pairs > 1 && multi > 1) {
          for (i = 0; i < W; i++) {
            if (!eq[i]) continue;
            for (var j = i + 1; j < W; j++) if (eq[j] && eq[i] + eq[j] > freeSlots * pairM[i * W + j] + 1e-9) return;
          }
        }
        lb = Math.max(lb, Math.ceil(sum / multi - 1e-9));
        if (cost + lb * SLOT_COST >= best) return;
        var key = d.join(",") + "|" + n1 + "," + n2 + "," + n3 + "|" + cuffKey + (limited ? "|" + used.join(",") : "") + (S ? "|" + ns : "");
        var was = seen.get(key);
        if (was !== undefined && was <= cost) return;
        seen.set(key, cost);
        var list = byTree[t];
        for (var k = 0; k < list.length && !over; k++) {
          var c = list[k];
          if (used[c.i] >= c.max || (c.sp && ns + c.size > S)) continue;
          var m1 = n1, m2 = n2, m3 = n3, cu2 = cu, cp2 = cp, ch2 = ch;
          if (!c.size) {
            if (cu >= cuffMax || cp + c.csize > CUFF_POINTS || (!c.csize && ch >= MAX_HIDEN)) continue;
            cu2++;
            cp2 += c.csize;
            if (!c.csize) ch2++;
          }
          else {
            if (c.size === 1) m1++; else if (c.size === 2) m2++; else m3++;
            if (!fits(m1, m2, m3)) continue;
          }
          for (i = 0; i < W; i++) d[i] -= c.pts[i];
          used[c.i]++;
          pick.push(c);
          rec(m1, m2, m3, cu2, cp2, ch2, cost + (c.size ? c.size * SLOT_COST : 1) + c.off * SLOT_COST, c.size ? cuffKey : cuffKey + c.i + ".",
              c.sp ? ns + c.size : ns);
          pick.pop();
          used[c.i]--;
          for (i = 0; i < W; i++) d[i] += c.pts[i];
        }
      }
      function cuffBestLeft(i, cu) { return cu >= cuffMax ? 0 : cuffBest[i]; }
      rec(0, 0, 0, 0, 0, 0, 0, "", 0);
      stats.nodes += nodes;
      if (over) stats.overflow++;
      var out = null;
      if (bestPick) {
        var slotsUsed = 0;
        bestPick.forEach(function (c) { slotsUsed += c.size; });
        out = { cost: best, slotsUsed: slotsUsed, picks: bestPick };
      }
      cache.set(key, out);
      return out;
    }
    return { fill: fill, rate: rate, cuffBest: cuffBest, multi: multi, stats: stats };
  }

  /** Puts decorations into bins ([{owner, cap}]): 3-slot ones in 3-slot bins, 2-slot ones in 2-slot bins first,
      1-slot ones anywhere left. Returns owner -> [item ids]. */
  function placeDecos(picks, bins) {
    var room = bins.map(function (b) { return b.cap; });
    var out = {};
    bins.forEach(function (b) { out[b.owner] = []; });
    function put(item, size, order) {
      for (var k = 0; k < order.length; k++) {
        var i = order[k];
        if (room[i] >= size) { room[i] -= size; out[bins[i].owner].push(item); return true; }
      }
      return false;
    }
    var idx = bins.map(function (_, i) { return i; });
    var byCap = function (cap) { return idx.filter(function (i) { return bins[i].cap === cap; }); };
    var order3 = byCap(3), order2 = byCap(2).concat(byCap(3)), order1 = idx;
    var ok = true;
    picks.filter(function (c) { return c.size === 3; }).forEach(function (c) { ok = put(c.it.item, 3, order3) && ok; });
    picks.filter(function (c) { return c.size === 2; }).forEach(function (c) { ok = put(c.it.item, 2, order2) && ok; });
    picks.filter(function (c) { return c.size === 1; }).forEach(function (c) { ok = put(c.it.item, 1, order1) && ok; });
    return ok ? out : null;
  }

  /** placeDecos for picks with SP decorations: bins [{owner, cap, sp}], an SP decoration only in an sp bin (an SP
      piece). Tries every way (a few decorations, at most six bins). Returns owner -> [item ids] or null. */
  function placeAll(picks, bins) {
    if (!picks.some(function (c) { return c.sp; })) return placeDecos(picks, bins);
    var list = picks.slice().sort(function (a, b) { return (b.sp ? 1 : 0) - (a.sp ? 1 : 0) || b.size - a.size; });
    var room = bins.map(function (b) { return b.cap; }), where = new Array(list.length);
    function rec(k) {
      if (k === list.length) return true;
      var c = list[k], tried = {};
      for (var i = 0; i < bins.length; i++) {
        if (room[i] < c.size || (c.sp && !bins[i].sp)) continue;
        var same = room[i] + "|" + !!bins[i].sp;   // bins alike in room and kind: one try is enough
        if (tried[same]) continue;
        tried[same] = true;
        room[i] -= c.size;
        where[k] = i;
        if (rec(k + 1)) return true;
        room[i] += c.size;
      }
      return false;
    }
    if (!rec(0)) return null;
    var out = {};
    bins.forEach(function (b) { out[b.owner] = []; });
    list.forEach(function (c, k) { out[bins[where[k]].owner].push(c.it.item); });
    return out;
  }

  // ---- checking a set ------------------------------------------------------------------------------------

  /** calc's tables on the loaded data with the query's weapon. */
  function tablesFor(Q) {
    var w = Q.weapon;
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

  function rank(a, b) {
    return (b.metCount - a.metCount) || (b.defence - a.defence) || (b.freeSlots - a.freeSlots) ||
      (a.negatives - b.negatives) || (b.extras - a.extras) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  }

  // ---- the search ----------------------------------------------------------------------------------------

  /**
   * One branch and bound over the armour for a list of wanted skills (armourWanted; gems already chose theirs).
   * Pausable: step(deadline) runs until the deadline (true = finished).
   */
  function makePass(Q, allowed, armourWanted, gems, keep) {
    var W = armourWanted.length;
    // the skill limit (part 361): the wanted normal skills must fit 10, +1/+2 for 3/5 G-rank or Zenith pieces, +
    // Skill Slots Up (pieces, a kept weapon, one Zenith cuff); a wanted Tech skill from a Hiden cuff takes no slot
    var room = D.R.room, ssuG = room.slotsUpGroup;
    var techFree = armourWanted.some(function (w) { return w.orig && w.orig.hidenTech; }) ? 1 : 0;
    var normalWanted = armourWanted.filter(function (w) { return w.tree; }).length;
    var needSlots = normalWanted - techFree;
    var limitBound = needSlots > room.base;
    // near the limit, unwanted skills of the pieces push wanted ones out (the game keeps the first skills in table
    // order): the pieces' other trees count in the dominance, and a set is checked before its decorations
    var tight = needSlots > room.base;
    // cuffs: the kept ones' points are in every set (pts[0] below); the filler adds cuffs in the room they leave
    // (an HR hunter gets the cuffs that need no G Rank: itemCount, Rank.itemFits)
    var cands = decoCandidates(Q, armourWanted, tight);
    // SP decorations go only in SP pieces' slots (hvmhfz_re part 404): filler never uses them; spFiller (when one
    // helps) is for sets with SP slots, at most that many (cands has the SP ones last, so c.i fits both)
    var normalCands = cands.filter(function (c) { return !c.sp; });
    var filler = makeFiller(normalCands, W, Q.cuffRoom, Q.ownedOnly);
    var spFiller = normalCands.length < cands.length ? makeFiller(cands, W, Q.cuffRoom, Q.ownedOnly) : null;
    // the bounds' part for SP slots: the most points per wanted tree one SP slot gives (spRate) and the most slot
    // equivalents of the other decorations (filler.rate) one SP slot is worth (spMulti)
    var spRate = new Float64Array(W), spMulti = 0;
    cands.forEach(function (c) {
      if (!c.sp || !c.size) return;
      var e = 0;
      for (var t = 0; t < W; t++) {
        if (c.pts[t] <= 0) continue;
        spRate[t] = Math.max(spRate[t], c.pts[t] / c.size);
        if (filler.rate[t]) e += c.pts[t] / filler.rate[t];
      }
      spMulti = Math.max(spMulti, e / c.size);
    });
    // per pair of wanted trees (t, u), the most of both one slot gives in slot equivalents (filler.rate): two trees
    // no decoration serves together need their slots apart (pairMulti 1), which the one-for-all multi misses
    var pairMulti = new Float64Array(W * W), spPairMulti = new Float64Array(W * W);
    cands.forEach(function (c) {
      if (!c.size) return;
      var M = c.sp ? spPairMulti : pairMulti;
      for (var t = 0; t < W; t++) {
        if (!filler.rate[t]) continue;
        var a = c.pts[t] > 0 ? c.pts[t] / filler.rate[t] : 0;
        for (var u = t + 1; u < W; u++) {
          if (!filler.rate[u]) continue;
          var e = (a + (c.pts[u] > 0 ? c.pts[u] / filler.rate[u] : 0)) / c.size;
          if (e > M[t * W + u]) M[t * W + u] = e;
        }
      }
    });
    var need1 = new Float64Array(W);   // slotsFeasible's per-tree slot equivalents
    var need = armourWanted.map(function (w) { return w.need; });
    var lists = SLOTS.map(function (slot) { return bestPieces(allowed[slot], armourWanted, tight, !!spFiller); });
    var order = SLOTS.map(function (_, i) { return i; }).sort(function (a, b) { return lists[a].length - lists[b].length; });
    var N = SLOTS.length;
    var L = order.map(function (i) { return lists[i]; });
    // suffix bounds: from depth d on, the most points per tree, slots and defence the pieces left can add
    var sufPts = [], sufCap = new Int32Array(N + 1), sufDef = new Float64Array(N + 1);
    sufPts[N] = new Int32Array(W);
    for (var d = N - 1; d >= 0; d--) {
      sufPts[d] = new Int32Array(W);
      var mc = 0, md = 0;
      for (var t = 0; t < W; t++) {
        var m = -1e9;
        L[d].forEach(function (c) { if (c.cap[t] > m) m = c.cap[t]; });
        sufPts[d][t] = sufPts[d + 1][t] + m;
      }
      L[d].forEach(function (c) { if (c.slots > mc) mc = c.slots; if (c.def > md) md = c.def; });
      sufCap[d] = sufCap[d + 1] + mc;
      sufDef[d] = sufDef[d + 1] + md;
    }
    // with SP decorations: sufK[d][k] = the same bounds when at least k of the pieces from depth d on are SP pieces
    // ({pts, cap, sp: their SP slots} or null), so an SP slot to come counts with the points an SP piece gives
    var sufK = [];
    if (spFiller) {
      sufK[N] = [{ pts: sufPts[N], cap: 0, sp: 0 }];
      for (d = N - 1; d >= 0; d--) {
        var spPts = new Int32Array(W).fill(-1e9), spCap = -1;
        L[d].forEach(function (c) {
          if (!c.sp) return;
          for (var t = 0; t < W; t++) if (c.cap[t] > spPts[t]) spPts[t] = c.cap[t];
          if (c.slots > spCap) spCap = c.slots;
        });
        sufK[d] = [];
        for (var k = 0; k <= N - d; k++) {
          var a = k < sufK[d + 1].length ? sufK[d + 1][k] : null, b = k && spCap >= 0 ? sufK[d + 1][k - 1] : null;
          if (k === 0) { sufK[d].push({ pts: sufPts[d], cap: sufCap[d], sp: 0 }); continue; }
          if (!a && !b) { sufK[d].push(null); continue; }
          var e = { pts: new Int32Array(W), cap: -1, sp: -1 };
          for (t = 0; t < W; t++) {
            e.pts[t] = Math.max(a ? a.pts[t] + (sufPts[d][t] - sufPts[d + 1][t]) : -1e9, b ? b.pts[t] + spPts[t] : -1e9);
          }
          if (a) { e.cap = a.cap + sufCap[d] - sufCap[d + 1]; e.sp = a.sp; }
          if (b) { e.cap = Math.max(e.cap, b.cap + spCap); e.sp = Math.max(e.sp, b.sp + spCap); }
          sufK[d].push(e);
        }
      }
    }
    // Zenith sources: a piece gives one Zenith skill, so the Zenith columns share the pieces left and one cuff
    var zcols = [];
    armourWanted.forEach(function (w, t) { if (w.zgroup) zcols.push(t); });
    var sufZ = new Int32Array(N + 1), cuffZ = 0;
    if (zcols.length) {
      var zOf = function (c) { var s = 0; zcols.forEach(function (t) { s += c.cap[t] > 0 ? c.cap[t] : 0; }); return s; };
      for (d = N - 1; d >= 0; d--) {
        var mz = 0;
        L[d].forEach(function (c) { mz = Math.max(mz, zOf(c)); });
        sufZ[d] = sufZ[d + 1] + mz;
      }
      cands.forEach(function (c) { if (!c.size) zcols.forEach(function (t) { cuffZ = Math.max(cuffZ, c.pts[t]); }); });
    }
    // Skill Slots Up outside the pieces: the kept weapon's, and the kept Zenith cuff's or one the search may add
    var ssuFixed = (Q.weapon ? zenithPoints(Q.weapon.zenith, ssuG) : 0) + (Q.cuffRoom.zenith ? zenithPoints(Q.cuffRoom.zenith, ssuG)
      : D.decos.some(function (it) { return it.zenith && zenithPoints(it.zenith, ssuG) > 0 && freeCuffFits(Q, it); }) ? 1 : 0);
    var sufG = new Int32Array(N + 1), sufZp = new Int32Array(N + 1), sufSsu = new Int32Array(N + 1);
    function kindOf(c) {
      return { g: c.p ? c.p.limitKind & 1 : 0, z: c.p ? (c.p.limitKind >> 1) & 1 : 0, ssu: c.p ? zenithPoints(c.p.zenith, ssuG) : 0 };
    }
    for (d = N - 1; d >= 0; d--) {
      var bg = 0, bz = 0, bs = 0;
      L[d].forEach(function (c) { c.lim = kindOf(c); bg = Math.max(bg, c.lim.g); bz = Math.max(bz, c.lim.z); bs = Math.max(bs, c.lim.ssu); });
      sufG[d] = sufG[d + 1] + bg;
      sufZp[d] = sufZp[d + 1] + bz;
      sufSsu[d] = sufSsu[d + 1] + bs;
    }
    function rankBonus(count) {
      var b = D.R.rules.rank_bonus;
      for (var k = 0; k < b.length; k++) if (count >= b[k][0]) return b[k][1];
      return 0;
    }
    var gC = new Int32Array(N + 1), zC = new Int32Array(N + 1), ssuC = new Int32Array(N + 1), spC = new Int32Array(N + 1);
    var weapon = Q.weapon;
    var wCap = weapon && !weapon.tower ? weapon.slots : 0;
    var wDef = weapon ? weapon.defense || 0 : 0;
    var T = tablesFor(Q);

    var pts = [], bins = [], def = new Float64Array(N + 1), chosen = new Array(N), idx = new Int32Array(N + 1);
    for (d = 0; d <= N; d++) { pts.push(new Int32Array(W)); bins.push(new Int32Array(4)); }
    // the kept cuffs' points (and the first one's Zenith skill) are in every set from the start
    Q.cuffs.forEach(function (it) {
      var wp = wantedPoints(it.skills, armourWanted);
      for (var t = 0; t < W; t++) pts[0][t] += wp.pts[t];
    });
    if (Q.cuffRoom.zenith) zcols.forEach(function (t) { pts[0][t] += zenithPoints(Q.cuffRoom.zenith, armourWanted[t].zgroup); });
    var depth = 0, finished = false;
    var stats = { nodes: 0, leaves: 0, crowded: 0, filled: 0, checked: 0, rejected: 0 };

    function feasible(dd) {
      if (limitBound) {
        var most = room.base + rankBonus(Math.min(gC[dd] + sufG[dd], 5) + Math.min(zC[dd] + sufZp[dd], 5)) +
          Math.min(room.slotsUpMax, ssuC[dd] + sufSsu[dd] + ssuFixed);
        if (most < needSlots) return false;
      }
      if (zcols.length) {
        var zrem = 0;
        for (var z = 0; z < zcols.length; z++) zrem += Math.max(0, need[zcols[z]] - pts[dd][zcols[z]]);
        if (zrem > sufZ[dd] + cuffZ) return false;
      }
      if (!spFiller) return slotsFeasible(dd, sufPts[dd], sufCap[dd], 0);
      // SP decorations count only in the SP slots the set has or gets from k more SP pieces
      for (var k = 0; k < sufK[dd].length; k++) {
        var e = sufK[dd][k];
        if (e && slotsFeasible(dd, e.pts, e.cap, spC[dd] + e.sp)) return true;
      }
      return false;
    }

    /** Whether the decorations can still reach every wanted total: the pieces from depth dd on give at most sPts
        and sCap slots, sp of the set's slots are SP slots. */
    function slotsFeasible(dd, sPts, sCap, sp) {
      var cap = bins[dd][1] + 2 * bins[dd][2] + 3 * bins[dd][3] + sCap + wCap;
      var spA = Math.min(sp, cap);
      var maxS = 0, sumS = 0;
      for (var t = 0; t < W; t++) {
        var rem = need[t] - pts[dd][t] - sPts[t] - filler.cuffBest[t];
        need1[t] = 0;
        if (rem <= 0) continue;
        var r = filler.rate[t], best = Math.max(r, spA ? spRate[t] : 0), s;
        if (!best) return false;
        if (rem <= spA * best) s = rem / best;
        else if (!r) return false;
        else s = spA + (rem - spA * best) / r;
        if (s > maxS) maxS = s;
        need1[t] = r ? rem / r : 0;
        if (r) sumS += need1[t];
      }
      if (maxS > cap + 1e-9 || sumS > (cap - spA) * filler.multi + spA * Math.max(filler.multi, spMulti) + 1e-9) return false;
      if (sumS === 0) return true;
      for (t = 0; t < W; t++) {
        if (!need1[t]) continue;
        for (var u = t + 1; u < W; u++) {
          if (!need1[u]) continue;
          var pm = pairMulti[t * W + u];
          if (need1[t] + need1[u] > (cap - spA) * pm + spA * Math.max(pm, spPairMulti[t * W + u]) + 1e-9) return false;
        }
      }
      return true;
    }

    function worst() { return keep.list.length >= keep.max ? keep.list[keep.list.length - 1] : null; }

    var treeOrder = {}, lastWanted = -1;
    D.R.trees.forEach(function (t, i) { if (treeOrder[t.id] === undefined) treeOrder[t.id] = i; });
    armourWanted.forEach(function (w) { if (w.tree) lastWanted = Math.max(lastWanted, treeOrder[w.tree]); });
    var isWanted = {};
    armourWanted.forEach(function (w) { if (w.tree) isWanted[w.tree] = true; });

    /** Whether the pieces' own skills in other trees, before the last wanted tree in table order, leave room for
        every wanted skill under the most this set can reach (its pieces, Skill Slots Up, a Hiden cuff's Tech). */
    function roomFor() {
      var tot = {};
      for (var k = 0; k < N; k++) {
        var c = chosen[k];
        if (c.p) c.p.skills.forEach(function (pr) { if (!isWanted[pr[0]]) tot[pr[0]] = (tot[pr[0]] || 0) + pr[1]; });
      }
      var before = 0;
      Object.keys(tot).forEach(function (t) {
        if (tot[t] && treeOrder[t] < lastWanted && D.R.skillFor(Number(t), tot[t])) before++;
      });
      var most = room.base + rankBonus(Math.min(gC[N], 5) + Math.min(zC[N], 5)) +
        Math.min(room.slotsUpMax, ssuC[N] + ssuFixed) + techFree;
      return before + normalWanted <= most;
    }

    function leaf() {
      stats.leaves++;
      if (tight && !roomFor()) { stats.crowded++; return; }
      var b = bins[N];
      var A = b[3] + (wCap === 3 ? 1 : 0), B = b[2] + (wCap === 2 ? 1 : 0), C = b[1] + (wCap === 1 ? 1 : 0);
      var miss = new Int32Array(W);
      for (var t = 0; t < W; t++) miss[t] = Math.max(0, need[t] - pts[N][t]);
      // a set with SP slots may use SP decorations there; if they cannot be placed, it goes without them
      var f = spFiller && spC[N] ? spFiller.fill(miss, A, B, C, spC[N]) : null;
      var spTried = !!f;
      if (!f) f = filler.fill(miss, A, B, C);
      if (!f) return;
      stats.filled++;
      var defence = def[N] + wDef;
      var free = 3 * A + 2 * B + C - f.slotsUsed;
      var w = worst();
      if (w && (defence < w.defence || (defence === w.defence && free < w.freeSlots))) return;
      // the set
      var binList = [];
      var pieces = {};
      for (var k = 0; k < N; k++) {
        var c = chosen[k];
        pieces[c.slot] = c;
        if (c.p && c.slots > 0) binList.push({ owner: c.slot, cap: c.slots, sp: !!c.p.sp });
      }
      if (wCap) binList.push({ owner: "weapon", cap: wCap, sp: false });   // no weapon takes SP decorations
      var placed = placeAll(f.picks.filter(function (c) { return c.size; }), binList);
      if (!placed && spTried) {
        f = filler.fill(miss, A, B, C);
        if (!f) return;
        free = 3 * A + 2 * B + C - f.slotsUsed;
        if (w && defence === w.defence && free < w.freeSlots) return;
        placed = placeDecos(f.picks.filter(function (c) { return c.size; }), binList);
      }
      if (!placed) return;
      var cuffs = Q.cuffs.map(function (it) { return it.item; })
        .concat(f.picks.filter(function (c) { return !c.size; }).map(function (c) { return c.it.item; }));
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
        calcSet.weapon = { kind: D.R.weaponKind(Q.cls) === "gunner" ? "ranged" : "melee", id: weapon.id,
                           decos: weapon.tower ? new Array(weapon.slots).fill(0).concat(gems) : set.weapon[3] };
      }
      set.armour.forEach(function (a) { if (a[1]) calcSet.armour[a[0]] = { id: a[1], level: a[2], decos: a[3] }; });
      var res = Calc.calc(T, calcSet);
      var metCount = 0;
      Q.visible.forEach(function (wt) { if (meets(res, wt, Q.cls)) metCount++; });
      if (metCount < keep.needMet) { stats.rejected++; return; }
      var side = sideSkills(res, Q.wanted);
      var entry = { set: set, metCount: metCount, defence: defence, freeSlots: free, negatives: side.negatives,
                    extras: side.extras, key: set.armour.map(function (a) { return a[1]; }).join(",") + "|" + set.cuffs.join(",") };
      keep.add(entry);
    }

    function step(deadline) {
      if (finished) return true;
      while (depth >= 0) {
        if ((++stats.nodes & 511) === 0 && now() > deadline) return false;
        if (depth === N) { leaf(); depth--; continue; }
        var list = L[depth];
        var i = idx[depth]++;
        if (i >= list.length) { depth--; continue; }
        var c = list[i];
        var w = worst();
        // pieces are in order of defence: once one cannot reach the worst kept result, none after it can
        if (w && def[depth] + c.def + sufDef[depth + 1] + wDef < w.defence) { idx[depth] = list.length; continue; }
        var nd = depth + 1;
        for (var t = 0; t < W; t++) pts[nd][t] = pts[depth][t] + c.pts[t];
        for (t = 0; t < 4; t++) bins[nd][t] = bins[depth][t];
        if (c.slots > 0) bins[nd][c.slots]++;
        def[nd] = def[depth] + c.def;
        spC[nd] = spC[depth] + (c.sp ? c.slots : 0);
        gC[nd] = gC[depth] + c.lim.g;
        zC[nd] = zC[depth] + c.lim.z;
        ssuC[nd] = ssuC[depth] + c.lim.ssu;
        if (!feasible(nd)) continue;
        chosen[depth] = c;
        depth = nd;
        idx[depth] = 0;
      }
      finished = true;
      return true;
    }

    return {
      step: step,
      progress: function () { return { done: Math.min(idx[0], L[0].length), total: L[0].length }; },
      stats: function () {
        var s = Object.assign({}, stats);
        s.pieces = {};
        order.forEach(function (i, k) { s.pieces[SLOTS[i]] = L[k].length; });
        s.decorations = cands.length;
        s.fill = Object.assign({}, filler.stats);
        if (spFiller) Object.keys(s.fill).forEach(function (k) { s.fill[k] += spFiller.stats[k]; });
        return s;
      }
    };
  }

  /** The kept results, best first, at most max. needMet = how many wanted skills a result must meet. */
  function makeKeep(max, needMet) {
    var keep = { list: [], max: max, needMet: needMet, seen: {} };
    keep.add = function (e) {
      if (keep.seen[e.key]) return;
      var list = keep.list;
      if (list.length >= max && rank(e, list[list.length - 1]) >= 0) return;
      var lo = 0, hi = list.length;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (rank(list[mid], e) <= 0) lo = mid + 1; else hi = mid; }
      list.splice(lo, 0, e);
      keep.seen[e.key] = true;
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

  /** A result for the caller: the set checked by the page's calculator, with its skills and numbers. */
  function finishResult(Q, e) {
    var r = Calc.compute(e.set, ctxFor(Q.gender));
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
    return { set: r.set, skills: skills, extraSkills: extraSkills, defence: r.defence.total, res: r.res,
             freeSlots: e.freeSlots, score: score, met: missing.length === 0, missing: missing,
             problems: r.problems };
  }

  /**
   * Starts a search: start(query, onProgress) -> {step(budgetMs) -> true when done, result(), cancel()}. The Web
   * Worker runs it in short steps so it can hear "cancel"; search() runs it to the end.
   */
  function start(query, onProgress) {
    if (!D) throw new Error("ArmorSearch: load the data first (loadData or setData)");
    var t0 = now();
    var Q = readQuery(query);
    var deadline = t0 + Q.timeLimitMs;
    var allowed = {};
    SLOTS.forEach(function (slot) { allowed[slot] = allowedPieces(Q, slot); });
    var gem = chooseGems(Q);
    var armourWanted = armourFor(Q, Q.wanted, gem);
    if (!Q.impossible.length) zenithCheck(Q, allowed, armourWanted);
    var passes = [], passIndex = 0, timedOut = false, relaxed = false, cancelled = false, done = false;
    var keep = makeKeep(Q.maxResults, Q.visible.length);
    var lastProgress = 0;
    var allStats = [];

    if (Q.wanted.length && !Q.impossible.length) passes.push(makePass(Q, allowed, armourWanted, gem.gems, keep));

    function relax() {
      // nothing meets every wanted skill: once more without each wanted skill in turn
      relaxed = true;
      keep = makeKeep(Q.maxResults, Q.visible.length - 1);
      Q.visible.forEach(function (w) {
        // without w (and the tree only w's Zenith skill needed); one skill fewer may need less Skill Slots Up
        var rest = Q.wanted.filter(function (x) {
          if (x === w) return false;
          return !(x.implicit && w.requires && w.requires.tree === x.tree &&
                   !Q.visible.some(function (o) { return o !== w && o.requires && o.requires.tree === x.tree; }));
        });
        passes.push(makePass(Q, allowed, armourFor(Q, rest, gem), gem.gems, keep));
      });
    }

    function runSteps(budgetMs) {
      if (done) return true;
      var stopAt = Math.min(deadline, now() + (budgetMs === undefined ? Infinity : budgetMs));
      while (passIndex < passes.length) {
        var p = passes[passIndex];
        // relaxed passes share the time left: each gets its part when it starts
        if (relaxed && !p.deadline) p.deadline = now() + (deadline - now()) / (passes.length - passIndex);
        var fin = p.step(Math.min(stopAt, p.deadline || Infinity));
        if (onProgress && now() - lastProgress > 50) {
          lastProgress = now();
          var pr = p.progress();
          onProgress({ done: passIndex * pr.total + pr.done, total: passes.length * pr.total });
        }
        if (!fin) {
          if (now() >= deadline) { timedOut = true; allStats.push(p.stats()); break; }
          if (p.deadline && now() >= p.deadline) { allStats.push(p.stats()); passIndex++; timedOut = true; continue; }
          return false;   // the caller's step is over; the next step goes on
        }
        allStats.push(p.stats());
        passIndex++;
        if (passIndex === passes.length && !relaxed && !keep.list.length && Q.visible.length > 1 && now() < deadline) relax();
      }
      done = true;
      return true;
    }

    function result() {
      var results = keep.list.map(function (e) { return finishResult(Q, e); });
      // the page's calculator has the last word; a set it finds a problem in is a bug here, counted in stats
      var invalid = results.filter(function (r) { return r.problems.length; }).length;
      results = results.filter(function (r) { return !r.problems.length; });
      results.forEach(function (r) { delete r.problems; });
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
          impossible: Q.impossible, notes: Q.notes, relaxed: relaxed, timedOut: timedOut, cancelled: cancelled,
          gems: gem.gems, invalid: invalid, passes: allStats
        },
        truncated: timedOut || cancelled || allStats.some(function (s) { return s.fill.overflow > 0; })
      };
    }

    return { step: runSteps, result: result, cancel: function () { cancelled = true; done = true; } };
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
                      failed: failed, resolveWanted: function (w, cls) { return resolveWanted(w, int(cls, -1)); },
                      data: function () { return D; } };
  if (node) module.exports = ArmorSearch;
  else root.ArmorSearch = ArmorSearch;
})(typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : this);
