/* The Set builder's "Find sets" tab (set-builder.html, docs/armor-set-builder.md "Find sets"): every skill as a
   category grid with a chip per level (and a name search), the skills wanted with how much room is left, the
   filters (weapon class, gender, hunter type, rank, only what I own, decorations and cuffs by source), pieces to
   keep or leave out, search, and the sets found as cards: pieces, a bar per wanted skill, other skills, defence,
   free slots; sortable; "Load into builder" puts a set on the cards, "Compare" lines up to three sets beside the
   builder's (in a modal, js/modal.js). A result's piece can be kept for every search or left out of it from its card.

   The search itself is the armour search engine (js/armor-search.js, run in the Web Worker
   js/armor-search-worker.js; docs/armor-set-builder.md "Skill search"). Messages:
     page -> worker  {type: "search", query}; Stop sends {type: "stop"} (the worker ends the search and sends the
                     sets found so far as its "done", stats.stopped); a new search ends the worker at once
     worker -> page  {type: "progress", done, total, found, kept, pass, passes, relaxed, without, ms, band, checked,
                     phase, refusedDone, refusedTotal} ...
                     {type: "partial", result} (the best sets so far while it runs, about once a second when they
                     change: shown as cards marked "so far", never with a "no set" claim, so a long search is usable
                     before it ends)
                     {type: "done", result: {results: [{set, skills, extraSkills, defence, res, freeSlots, score,
                     met, missing}], stats, truncated}} ({type: "error", message} too). stats: ms, impossible
                     [{skill, problem}], relaxed (nothing met every skill: the results each miss one, named in
                     missing), complete (every set ruled in or out), stopped, notes, error.
   The search has no time limit (owner, 18 Dec 2026): it runs until every set is ruled in or out, so the list is the
   true best MAX_RESULTS and "no set" is said only then; a stopped search's list is marked partial.
   query = {wanted: [{skill, level, tree}], weaponClass, weaponId, gender, hunterType, rankMax, ownedOnly, owned,
            allowZenith, allowTowerDecos, fixed, fixedCuffs, exclude, maxResults}. wanted[].skill is the skill id of
   the level picked, level its points threshold (always 10 or more, so the engine reads it as points) and tree its
   skill tree. A Zenith skill (the "Zenith" category: one tile per Zenith group of rules.json, a chip per skill) is
   {zenith, level}: the Zenith skill id and the group's points; on this page its skill key is "z" + id and its tree
   key "z" + group, and the engine names it so in missing. When the worker file is not on the site the tab says so
   and searches nothing.

   How many skills (hvmhfz_re part 361, js/armor-rules.js room): normal skills and Zenith skills are counted apart.
   A set holds 19 normal skills at best (10, +2 for 5 G-rank or Zenith pieces, +7 Skill Slots Up), 20 when one is a
   Weapon Tech skill a Hiden cuff gives (its slot is the cuff's); 13 or more need Skill Slots Up, which takes Zenith
   levels. Zenith skills are outside the limit but come one level per source (weapon, five pieces, one cuff), and
   levels of the same skill add up (weapon Skill Slots Up+1 + five pieces' = Skill Slots Up+6): 7 levels at most, 6
   while no weapon is kept (the search picks no weapon; the head says "6 of 6 (+1 from a Zenith weapon)"). A kept
   weapon's or piece's Zenith skill is counted once, as the game adds it in: a wanted level of the same skill is its
   total ("Skill Slots Up+6, 1 from the weapon", one chip), another skill gets a chip of its own ("from the weapon")
   (player reports 10 Dec). A pick past either is refused with the reason; the search finds out whether a set
   reaches the rest, and each card shows its limit. Keep on a piece, the weapon or a cuff searches again when sets are
   shown. A kept cuff (one chip per cuff, as each takes its own cuff place) is in every set; the search fills only the
   cuff room it leaves, its Zenith skill is the cuff source and a kept Hiden cuff's Tech skill takes no slot.

   Every result is recalculated here with js/armor-calc.js for what the cards show, so the cards always follow the
   game's rules as the builder does. js/set-builder.js creates this with a host object (see create()). */
(function () {
  "use strict";

  var WORKER_URL = "/js/armor-search-worker.js?v=15";
  var MAX_RESULTS = 50;
  var MAX_COMPARE = 3;
  var PAGE = 12;                // result cards shown before "Show more"
  var UI = window.BuilderUI;
  var Calc = window.ArmorCalc;
  var SLOT_NAMES = { head: "Head", chest: "Chest", arms: "Arms", waist: "Waist", legs: "Legs" };
  var SLOTS = ["head", "chest", "arms", "waist", "legs"];
  var RES_NAMES = { fire: "Fire", water: "Water", thunder: "Thunder", ice: "Ice", dragon: "Dragon" };
  var RES_ORDER = ["fire", "water", "thunder", "ice", "dragon"];
  var CATEGORIES = [["attack", "Attack"], ["defence", "Defence"], ["res", "Resistance"], ["gunner", "Gunner"],
                    ["tech", "Weapon Tech"], ["other", "Other"], ["zenith", "Zenith"]];
  var SORTS = [["best", "Best match"], ["def", "Defence"], ["free", "Free slots"], ["extra", "Extra skills"],
               ["res", "Resistances"], ["rarity", "Lowest rarity"]];
  var TIERS = window.ArmorRank.TIERS;
  // The one list of decoration and cuff filters (owner, 22 Dec 2026: it was three groups, "Allow", "Decorations" and
  // "Leave out", where a tick meant opposite things; player requests of 20 and 22 Dec, Fred): a tick always means "may
  // be used" and all are ticked by default. [source id, label, short name in the summary, hint]. The ids are the lists
  // of data/armor/deco-sources.json (dev/make-deco-sources.py has the rules), sent in excludeSources when unticked,
  // but "tower" is the engine's allowTowerDecos. The summary says "no <short> decorations", or OTHER_SHORT's words.
  var SOURCES = [
    ["raviente", "Raviente decorations", "Raviente", "Decorations refined from Raviente armour"],
    ["festival", "Festival decorations and cuffs", "Festival", "Made with Hunter Festival prizes, or refined from Festival armour"],
    ["musou", "Musou decorations", "Musou",
     "Decorations of the Musou monsters' series: Elysium, Demonclad, Dojiclad, Rafan, Bonne, Fonce, Heruto and Iroasu, and any other whose every recipe needs a material only Musou quests (G Rank Event Quests) reward"],
    ["fatalis", "White Fatalis decorations", "White Fatalis",
     "Refined from White Fatalis armour, or 30,000 Road points each in the Road shop from GR 1"],
    ["road", "Road shop only (Road points)", "Road shop", "Decorations and cuffs only the Hunting Road shop sells; every PZ cuff is one of them"],
    ["tower", "Sky Corridor decorations (Road gems)", "Sky Corridor", "Road gems, which go only in a Sky Corridor weapon you keep"],
    ["tech", "Weapon Tech decorations and cuffs", null,
     "Hiden cuffs (\u201cSnS\u30fbS. Atk\u201d) and the Hiden? / True? decorations: every cuff and decoration with Weapon Tech points (armour pieces you keep or the search picks still count)"],
    ["pz", "PZ cuffs", null, "P cuffs with a Zenith skill (Skill Slots Up PZ1 ...)"]
  ];
  var OTHER_SHORT = { tech: "no Weapon Tech", pz: "no PZ cuffs" };
  // Categories by tree name (the game has none): the first pattern that matches wins; Tech trees by their class.
  // First the trees whose names would land them in the wrong group (player report 10 Dec, checked against the
  // community Armor Skill List's sections and the effects in data/skills): Adrenaline, Adaptation, Survivor,
  // Vigorous, Fasting, Charge Attack Up, Drug Knowledge, Abnormality and the crystal Sword skills (Poison and
  // Sleep Sword matched Resistance) raise damage; Three Worlds (Unaffected) is earplugs, quake and wind.
  var CATEGORY_RULES = [
    ["attack", /Sword|Adrenaline|Adaptation|Survivor|Vigorous|Fasting|Charge Atk|Drug Knowledge|Abnormality/],
    ["res", /Three Worlds/],
    ["gunner", /S\.Up|S\.Add|C\.Add|Reload|Recoil|Bullet|Rapid Fire|Sniper|Loading|Precision|Gunnery|Ammo|Gentle Shot|Spacing|Critical Shot|Steady Hand/],
    ["res", /Res\b|Res Up|Paralysis|Sleep|Stun|Poison|Deoderant|Hearing|Wind Pressure|Anti-Theft|Sobriety/],
    ["defence", /Defense|Guard|Protection|Health|Recover|Absolute|Fortification|Def Lock|Vitality|Guts|Evasion|Evade|Relief|Mindfulness|Reinforcement|Light Tread|Stamina|Everlasting|Passive/],
    ["attack", /Attack|Sharpness|Artisan|Expert|Edgemaster|Sword|Issen|Furious|Determination|Crit|Breaking|Drawing|Combo|Rush|Thunder Clad|Dissolver|Tenderizer|Element|Assault|Lavish|Bomb Boost|Fencing|Power|Rage|Ceaseless|Sharpening|Handling|Trained|Skilled|Compensation|Reflect|Grace|Vampirism|Dark Pulse|Lone Wolf|Shiriagari|Focus|Iron Arm|Encourage|Status|Combat|Obscurity/]
  ];
  // Thresholds this high are the game's special Zenith markers (Reflect+3, Encourage+2), never reached by points.
  var MAX_POINTS = 1000;

  function el(tag, cls, text) { return UI.el(tag, cls, text); }

  function signed(v) { return v > 0 ? "+" + v : String(v); }

  /** Chip labels for a tree's levels: what their names do not share ("Attack Up Large" -> "Large", "Health+20" ->
      "+20"), or the whole names when that would leave nothing or two alike. */
  function shortLabels(names) {
    if (names.length < 2) return names.slice();
    var p = names[0];
    names.forEach(function (n) { while (p && n.indexOf(p) !== 0) p = p.slice(0, -1); });
    var cut = Math.max(p.lastIndexOf(" ") + 1, p.lastIndexOf("+"));
    if (cut <= 0) return names.slice();
    var out = names.map(function (n) { return n.slice(cut).trim(); });
    var seen = {};
    var ok = out.every(function (s) { if (!s || seen[s]) return false; seen[s] = true; return true; });
    return ok ? out : names.slice();
  }

  /**
   * host: {box, data, mine, getSet(), gender(), loadForSet(set) -> Promise, compute(set), typeOf(cls),
   *        weaponIcon(cls, weapon), pieceIcon(slot, piece), itemIcon(id), colourOf(rarity), treeName(id),
   *        thresholds(tree), deltaNode(before, after), piece(slot, id), loadSet(set, note) -> Promise,
   *        showFind()}
   */
  function create(host) {
    var R = host.data.rules;
    var f = {
      q: "", cat: "all", wanted: [], weaponClass: null, gender: null, hunterType: "any",
      ownedOnly: false,
      weaponSlots: 3,     // the decoration slots of the weapon used when none is kept (Athena's "weapon slots")
      tiers: null,        // gear tiers allowed (js/armor-rank.js TIERS ids), null = every tier
      levels: "rank",     // armour levels: "rank" = what the search's HR band can reach, "full" = fully upgraded
      exSources: [],      // the SOURCES unticked: their decorations and cuffs are left out
      fixed: {},          // {slot: piece id} kept in every search; weapon: true keeps the builder's weapon
      cuffs: [],          // skill cuff item ids kept in every search (the engine's fixedCuffs), in the order kept
      exclude: [],        // [{key: "head:123" | "item:5803", name}]
      sort: "best", filtersOpen: null, limit: PAGE,
      rankOpen: false,    // the rank row (HR band, GR, GSR) unfolded under What I can get
      engine: null, worker: null, running: false, progress: null, asked: null,
      result: null, shown: null, error: "", stopped: false, compare: [], notice: ""
    };
    var trees = null;   // the trees the picker offers: [{tree, name, cat, cls, levels, labels, text}]
    // data/armor/deco-sources.json sources: [[id, name, [item ids]]]; none when it did not load (no source filter)
    var decoSources = (host.data.decoSources && host.data.decoSources.sources) || [];

    function pickable() {
      if (trees) return trees;
      trees = [];
      R.trees.forEach(function (t) {
        var levels = host.thresholds(t).filter(function (l) { return l[0] > 0 && l[0] < MAX_POINTS; });
        if (!/[A-Za-z]/.test(t.name) || !levels.length) return;
        var tech = t.weapon_class !== null && t.weapon_class !== undefined;
        var cat = tech ? "tech" : "other";
        if (!tech) {
          for (var i = 0; i < CATEGORY_RULES.length; i++) if (CATEGORY_RULES[i][1].test(t.name)) { cat = CATEGORY_RULES[i][0]; break; }
        }
        var names = levels.map(function (l) { return R.skillName(l[1]); });
        trees.push({ tree: t.id, name: t.name, cat: cat, cls: tech ? t.weapon_class : null, levels: levels,
                     labels: shortLabels(names), text: (t.name + " " + names.join(" ")).toLowerCase() });
      });
      zenithTiles().forEach(function (t) { trees.push(t); });
      trees.sort(function (a, b) { return a.name.localeCompare(b.name); });
      return trees;
    }

    /** The Zenith skills as tiles: one per group of rules.json zenith.groups (points 1-7 give the group's skill),
        a level per skill at the fewest points that give it; the tree it needs (when it needs one) in its text. */
    function zenithTiles() {
      var Z = R.raw.zenith, out = [];
      Z.groups.forEach(function (row, g) {
        var levels = [];
        row.forEach(function (zid, k) {
          var z = Z.skills[zid];
          if (!z || !z.group || levels.some(function (l) { return l[1] === "z" + zid; })) return;
          if (levels.some(function (l) { return R.zenithName(Number(l[1].slice(1))) === z.name; })) return;
          levels.push([k + 1, "z" + zid]);
        });
        if (!levels.length) return;
        var names = levels.map(function (l) { return nameOf(l[1]); });
        var need = Z.skills[row[0]].requires_tree;
        var base = names[0].replace(/\s*\+\d+$/, "");
        out.push({ tree: "z" + g, name: base, cat: "zenith", cls: null, levels: levels, labels: shortLabels(names),
                   zenith: true, needs: need ? host.treeName(need) : "",
                   text: (base + " zenith " + names.join(" ") + (need ? " " + host.treeName(need) : "")).toLowerCase() });
      });
      return out;
    }

    /** The name of a wanted skill key: a skill id, or "z" + a Zenith skill id. */
    function nameOf(key) {
      return typeof key === "string" && key.charAt(0) === "z" ? R.zenithName(Number(key.slice(1))) : R.skillName(key);
    }

    function isZenith(w) { return typeof w.skill === "string" && w.skill.charAt(0) === "z"; }

    var ROOM = R.room;

    /** The kept builder weapon's Zenith skill id (0: none kept, or none on it). */
    function keptWeaponZenith() {
      var id = keptWeapon(), w = id ? host.data.weapons[effClass()] : null;
      var x = w && w.byId ? w.byId[id] : null;
      return x ? x.zenith || 0 : 0;
    }

    /** The Zenith skills the kept gear gives in every set, as the game adds them up (hvmhfz_re docs/armor-builder.md
        "Zenith skills": 7 sources, the weapon, the five pieces and the first cuff with one; each gives one Zenith
        skill, levels of the same skill add up, a skill stops at +7). {list: [{from, id, group, points}] per kept
        source that has one, armour: kept pieces (with a Zenith skill or not), weapon: a weapon is kept, cuffs: kept
        cuffs, cuffFree: the search can still add a Zenith cuff (no kept cuff has a Zenith skill and an SZ / PZ cuff,
        size 2, fits beside the kept ones)}. Kept cuffs come first in every set, so the first kept cuff with a
        Zenith skill is the cuff source. */
    function keptZenith() {
      var out = { list: [], armour: 0, weapon: !!keptWeapon(), cuffs: f.cuffs.length, cuffFree: false };
      function add(from, id) {
        var z = id ? R.raw.zenith.skills[id] : null;
        if (z) out.list.push({ from: from, id: id, group: z.group || "id" + id, points: z.points || 1 });
      }
      if (out.weapon) add("weapon", keptWeaponZenith());
      SLOTS.forEach(function (slot) {
        if (!f.fixed[slot]) return;
        out.armour++;
        var p = host.piece(slot, f.fixed[slot]);
        add(SLOT_NAMES[slot].toLowerCase(), p ? p.zenith : 0);
      });
      var zc = f.cuffs.map(cuffItem).filter(function (d) { return d && d.zenith; })[0];
      if (zc) add("cuff", zc.zenith);
      var room = cuffRoom();
      out.cuffFree = !zc && room.count > 0 && room.points >= 2;
      return out;
    }

    function cuffItem(id) { var d = host.data.items[id]; return d && d.kind === "c" ? d : null; }

    /** The cuff room the kept cuffs leave (hvmhfz_re part 360: 2 places sharing 2 size points, a Hiden cuff size 0,
        one Hiden cuff at most): {count: places, points: size points, hiden: the kept Hiden cuff or null}. */
    function cuffRoom() {
      var out = { count: R.cuffSlots - f.cuffs.length, points: R.cuffPoints, hiden: null };
      f.cuffs.forEach(function (id) { var d = cuffItem(id); if (!d) return; out.points -= d.slots; if (!d.slots) out.hiden = d; });
      return out;
    }

    /** Why a cuff cannot be kept beside the kept ones ("" = it can), as the game's equip screen refuses it. */
    function cuffBlocked(id) {
      var d = cuffItem(id), room = cuffRoom();
      if (!d) return "not a skill cuff";
      if (!room.count) return "both cuff places are kept";
      if (!d.slots && room.hiden) return "one Hiden cuff at most";
      if (d.slots > room.points) return "needs " + d.slots + " cuff slots, " + room.points + " left";
      return "";
    }

    /** Whether a set can have a Weapon Tech skill of this tree from a Hiden cuff (its slot is the cuff's): the kept
        Hiden cuff's tree when one is kept, else any while a Hiden cuff (size 0) still fits (every Tech tree has
        Hiden cuffs). */
    function hidenTechFor(tree) {
      var room = cuffRoom();
      if (room.hiden) return room.hiden.skills.some(function (pr) { return pr[0] === tree && pr[1] > 0; });
      return room.count > 0;
    }

    /** The Zenith skill of a group at a level (1-7), as a Zenith skill id. */
    function zenithAt(g, level) {
      var row = R.raw.zenith.groups[g];
      return row ? row[Math.min(level, row.length) - 1] : 0;
    }

    /** What a list of wanted skills takes: normal skills against the most a set holds, the Skill Slots Up they need,
        and the Zenith levels against their sources. Zenith levels count once per skill: a wanted level is the
        skill's total, the kept gear's levels of it included (as the engine reads it: js/armor-search.js armourFor),
        so per skill the highest of what is wanted, what the normal skills need of Skill Slots Up and what the kept
        weapon, pieces and cuff give. The sources: a kept weapon, piece or Zenith cuff gives its own Zenith level
        (a kept piece none without one), every other piece one level each and the cuff one while a Zenith cuff still
        fits; the search picks no weapon, so 6 while none is kept. */
    function roomOf(list) {
      var normal = list.filter(function (w) { return !isZenith(w); });
      var tech = normal.some(function (w) { return R.isTechTree(w.tree) && hidenTechFor(w.tree); });
      var slotsUp = ROOM.slotsUp(normal.length, tech);
      var kz = keptZenith(), kept = {}, keptAll = 0, wanted = {};
      kz.list.forEach(function (s) { kept[s.group] = Math.min(ROOM.slotsUpMax, (kept[s.group] || 0) + s.points); });
      Object.keys(kept).forEach(function (g) { keptAll += kept[g]; });
      var need = {}, ssu = 0;
      var want = function (g, p) { need[g] = Math.max(need[g] || 0, p); };
      list.forEach(function (w) {
        if (!isZenith(w)) return;
        var g = Number(w.tree.slice(1));
        if (g === ROOM.slotsUpGroup) ssu = w.points;
        wanted[g] = w.points;
        want(g, w.points);
      });
      if (slotsUp) want(ROOM.slotsUpGroup, slotsUp);
      Object.keys(kept).forEach(function (g) { want(g, kept[g]); });
      var zen = 0;
      Object.keys(need).forEach(function (g) { zen += need[g]; });
      // the sources the search fills: the pieces not kept and a Zenith cuff when one still fits (it never picks a weapon)
      var free = ROOM.sources - 2 - kz.armour + (kz.cuffFree ? 1 : 0);
      return { skills: normal.length, cap: ROOM.maxSkills + (tech ? 1 : 0), tech: tech, slotsUp: slotsUp,
               slotsUpWanted: ssu, zenith: zen, need: need, wanted: wanted, kept: kept, keptAll: keptAll,
               sources: kz.list, weaponKept: kz.weapon, armourKept: kz.armour, cuffsKept: kz.cuffs, cuffFree: kz.cuffFree,
               cuffZenith: kz.list.some(function (s) { return s.from === "cuff"; }),
               // Skill Slots Up the normal skills need past what is wanted and kept of it (the meter marks it)
               zenithUp: Math.max(0, slotsUp - Math.max(ssu, kept[ROOM.slotsUpGroup] || 0)),
               zenithCap: free + kz.list.reduce(function (n, s) { return n + s.points; }, 0) };
    }

    /** "the kept weapon's Skill Slots Up+1 and head's Vampirism Up+1", or "" when nothing kept has one. */
    function keptText(r) {
      var parts = r.sources.map(function (s) { return s.from + "'s " + R.zenithName(s.id); });
      if (!parts.length) return "";
      return "the kept " + (parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0]);
    }

    /** Where a Zenith skill's kept levels come from: {text: "1 from the weapon" | "from the weapon" (all of it) |
        "1 from the weapon, 1 from the kept head", weapon: the weapon is one}. */
    function keptFrom(r, g) {
      var mine = r.sources.filter(function (s) { return String(s.group) === String(g); });
      var all = r.kept[g] >= r.need[g];
      return {
        weapon: mine.some(function (s) { return s.from === "weapon"; }),
        text: mine.map(function (s) {
          return (all && mine.length === 1 ? "" : s.points + " ") + "from the " + (s.from === "weapon" ? "weapon" : "kept " + s.from);
        }).join(", ")
      };
    }

    function ordinal(n) { return n + (n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"); }

    /** Why a list of wanted skills cannot be searched as it is ("" = it can). */
    function refusal(r) {
      if (r.skills > r.cap) {
        return "a set holds " + ROOM.maxSkills + " skills at most (" + ROOM.base + ", +" + ROOM.rankBonus + " for 5 G-rank or Zenith pieces, +" +
          ROOM.slotsUpMax + " Skill Slots Up)" + (r.tech ? ", " + r.cap + " with the Weapon Tech skill from a Hiden cuff" : "");
      }
      var by = r.slotsUp > r.slotsUpWanted ? " (" + r.skills + " skills take Skill Slots Up+" + r.slotsUp + " of them)" : "";
      if (r.zenith <= r.zenithCap) return "";
      // one level short and no weapon kept: the weapon is the source the search leaves out
      if (!r.weaponKept && r.zenith === r.zenithCap + 1) {
        return "the " + ordinal(r.zenith) + " Zenith level is the weapon's: put a weapon with a Zenith skill in Your set and keep it here" + by;
      }
      var kt = keptText(r);
      return "Zenith skills come " + ROOM.sources + " levels at most, one per source: the weapon, five pieces and one cuff" +
        (kt ? " (" + kt + " " + (r.sources.length > 1 ? "are" : "is") + " among them)" : "") +
        (r.zenithCap < ROOM.sources ? "; " + r.zenithCap + (r.armourKept || r.weaponKept || r.cuffsKept ? " with what is kept" : " without a kept Zenith weapon") : "") +
        (r.cuffsKept && !r.cuffZenith && !r.cuffFree ? " (the kept cuffs leave no room for a Zenith cuff)" : "") + by;
    }

    /** The wanted list with one level of a tree picked (or that tree's pick changed). */
    function withLevel(t, level) {
      var w = wantedOf(t.tree);
      return f.wanted.filter(function (x) { return x !== w; })
        .concat([{ tree: t.tree, skill: level[1], points: level[0], name: t.name }]);
    }

    // ---- what the filters mean -------------------------------------------------------------------------

    function builderClass() { return host.getSet().weapon[0]; }
    function effClass() { return f.weaponClass === null ? builderClass() : f.weaponClass; }
    function effGender() { return f.gender === null ? host.gender() : f.gender; }
    function effType() {
      var cls = effClass();
      if (cls >= 0) return R.weaponKind(cls) === "gunner" ? "gunner" : "blade";
      return f.hunterType;
    }
    function imp() { return host.mine && host.mine.importData ? host.mine.importData() : null; }
    function className(cls) { var t = host.typeOf(cls); return t ? t.name : "weapon"; }

    function keptWeapon() {
      var set = host.getSet(), cls = effClass();
      return f.fixed.weapon && cls >= 0 && set.weapon[0] === cls && set.weapon[1] ? set.weapon[1] : 0;
    }

    /** The query for the engine (the interface in the header). */
    function query() {
      var cls = effClass();
      var h = host.rank();
      var fixed = {};
      SLOTS.forEach(function (s) { if (f.fixed[s]) fixed[s] = f.fixed[s]; });
      var i = imp();
      return {
        wanted: f.wanted.map(function (w) {
          return isZenith(w) ? { zenith: Number(w.skill.slice(1)), level: w.points } : { skill: w.skill, level: w.points, tree: w.tree };
        }),
        weaponClass: cls >= 0 ? cls : null,
        weaponId: keptWeapon(),
        gender: effGender(),
        hunterType: effType(),
        rankMax: h ? { band: h.band, gr: h.gr, gsr: h.gsr } : null,
        ownedOnly: !!(f.ownedOnly && i),
        owned: i || null,
        allowZenith: true,   // the gear tiers choose Zenith pieces
        allowTowerDecos: f.exSources.indexOf("tower") === -1,
        fixed: fixed,
        fixedCuffs: f.cuffs.slice(),
        exclude: f.exclude.map(function (x) { return x.key; }),
        weaponSlots: keptWeapon() ? 0 : f.weaponSlots,
        tiers: f.tiers ? f.tiers.slice() : null,
        levels: f.levels,
        excludeSources: f.exSources.filter(function (x) { return x !== "tower"; }),
        maxResults: MAX_RESULTS
      };
    }

    // ---- the engine ----------------------------------------------------------------------------------------

    function checkEngine() {
      if (f.engine !== null) return Promise.resolve(f.engine);
      return fetch(WORKER_URL, { method: "HEAD", cache: "no-store" }).then(function (res) {
        f.engine = res.ok;
        return f.engine;
      }, function () { f.engine = false; return false; });
    }

    var shownTurn = 0;   // counts the lists shown: a list whose pieces load after a newer one (or a new search) is dropped
    function endWorker() {
      if (f.worker) f.worker.terminate();
      f.worker = null;
      f.running = false;
      shownTurn++;
    }

    function search() {
      if (againTimer) { clearTimeout(againTimer); againTimer = null; }
      f.again = false;
      if (!f.wanted.length) return;
      if (f.running) endWorker();
      f.error = "";
      f.result = null;
      f.shown = null;
      f.stopped = false;
      f.compare = [];
      f.limit = PAGE;
      checkEngine().then(function (ok) {
        if (!ok) {
          f.error = "The skill search is not on the site yet, so nothing was searched. Build the set on the Your set tab for now.";
          render();
          return;
        }
        var w;
        try { w = new Worker(WORKER_URL); } catch (e) { f.error = "Your browser could not start the search: " + e.message; render(); return; }
        f.worker = w;
        f.running = true;
        f.progress = { done: 0, total: 0 };
        f.stopping = false;
        f.asked = f.wanted.map(function (x) { return { tree: x.tree, skill: x.skill, points: x.points, name: x.name }; });
        f.askedSlots = keptWeapon() ? 0 : f.weaponSlots;
        f.askedQuery = query();
        w.onmessage = function (e) {
          if (w !== f.worker) return;
          var m = e.data || {};
          if (m.type === "progress") { f.progress = m; renderProgress(); }
          else if (m.type === "partial") showSets(m.result, false);
          else if (m.type === "done") finish(m.result);
          else if (m.type === "error") fail(m.message || "the search stopped");
        };
        w.onerror = function (e) {
          if (e.preventDefault) e.preventDefault();
          if (w === f.worker) fail(e.message || "the search stopped");
        };
        w.postMessage({ type: "search", query: f.askedQuery });
        render();
      });
    }

    /** Stop: the worker ends the search and sends the sets it found so far (a partial list, stats.stopped). */
    function stopSearch() {
      if (!f.worker || f.stopping) return;
      f.stopping = true;
      f.worker.postMessage({ type: "stop" });
      render();
    }

    function fail(message) {
      endWorker();
      f.error = "The search did not finish: " + message + ".";
      render();
    }

    function finish(result) {
      endWorker();
      showSets(result, true);
    }

    /** The sets of a result as cards: the final one (done), or the best so far while the search runs (partial: only
        the results panel is drawn again, the picks to compare follow their sets). */
    function showSets(result, final) {
      if (!final && !f.running) return;
      var turn = ++shownTurn;
      var list = ((result || {}).results || []).slice(0, MAX_RESULTS).filter(function (r) { return r && r.set; });
      var sets = list.map(function (r) { return Calc.normalize(r.set); });
      // the sets picked to compare, by their set (a new list puts them elsewhere or drops them)
      var picked = (f.compare || []).map(function (i) { return f.shown && f.shown[i] ? Calc.encode(f.shown[i].set) : null; });
      if (final) { f.result = result || { results: [] }; f.shown = null; }
      Promise.all(sets.map(host.loadForSet)).then(function () {
        if (turn !== shownTurn || (!final && !f.running)) return;   // a later answer (or another search) came first
        if (!final) f.result = result;
        f.shown = list.map(function (r, i) {
          var c = host.compute(sets[i], { anyWeaponSlots: f.askedSlots || 0 });
          // the weapon slots asked for count as free when the set put nothing in them (no "any weapon" then)
          var wFree = !c.weapon && !sets[i].weapon[1] ? f.askedSlots || 0 : 0;
          return { engine: r, set: sets[i], calc: c, rank: i, free: freeSlots(c) + wFree, extra: extraCount(c),
                   res: RES_ORDER.reduce(function (n, k) { return n + c.res[k]; }, 0),
                   rarity: c.pieces.reduce(function (n, p) { return n + (p.piece ? p.piece.rarity : 0); }, 0) };
        });
        if (picked.some(Boolean)) {
          var codes = f.shown.map(function (r) { return Calc.encode(r.set); });
          f.compare = picked.map(function (code) { return code ? codes.indexOf(code) : -1; }).filter(function (i) { return i >= 0; });
        }
        if (!final) { renderResults(); return; }
        render();
        if (!wideScreen()) {
          var box = document.getElementById("sb-find-results");
          if (box && box.scrollIntoView) box.scrollIntoView({ block: "start" });
        }
      }, function () {
        if (turn !== shownTurn || !final) return;   // (sets so far: the next answer tries again)
        f.error = "Could not load the pieces of the results. Try again.";
        render();
      });
    }

    function wideScreen() { return window.matchMedia("(min-width: 1200px)").matches; }

    // ---- wanted skills --------------------------------------------------------------------------------------

    function wantedOf(tree) { return f.wanted.filter(function (w) { return w.tree === tree; })[0] || null; }

    function toggleWanted(t, level) {
      var w = wantedOf(t.tree);
      f.notice = "";
      if (w && w.skill === level[1]) f.wanted = f.wanted.filter(function (x) { return x !== w; });
      else {
        var why = refusal(roomOf(withLevel(t, level)));
        if (why) f.notice = nameOf(level[1]) + " not added: " + why + ".";
        else if (w) { w.skill = level[1]; w.points = level[0]; }
        else f.wanted.push({ tree: t.tree, skill: level[1], points: level[0], name: t.name });
      }
      wantedChanged();
    }

    /** The wanted list changed (a level tapped, a chip's ×, Clear skills). While a search runs, or once sets are
        shown, the old search no longer answers the list: it ends at once and a new one starts after a short pause
        (several taps in a row make one search); no skill left clears the results (player report 20 Dec 2026: "people
        might realize they forgot/want to add a skill while it's searching or while they look at the results"). */
    var againTimer = null;
    var AGAIN_MS = 700;
    function wantedChanged() {
      if (againTimer) { clearTimeout(againTimer); againTimer = null; }
      var active = f.running || f.result || f.stopped;
      if (!active) { render(); return; }
      if (f.running) endWorker();
      if (!f.wanted.length) {
        f.result = null; f.shown = null; f.stopped = false; f.compare = []; f.again = false;
        render();
        return;
      }
      if (refusal(roomOf(f.wanted))) { f.again = false; render(); return; }   // the notice says why; Find sets is up to them
      f.again = true;   // the progress line says the skills changed; the old sets answered another list
      f.result = null; f.shown = null; f.stopped = false; f.compare = [];
      render();
      againTimer = setTimeout(function () { againTimer = null; if (f.again) search(); }, AGAIN_MS);
    }

    /** Quick start from the Your set tab: want these skills ([skill id]) and search. */
    function quick(skills) {
      f.wanted = [];
      skills.forEach(function (sk) {
        var t = pickable().filter(function (x) { return x.levels.some(function (l) { return l[1] === sk; }); })[0];
        if (!t || wantedOf(t.tree)) return;
        var l = t.levels.filter(function (x) { return x[1] === sk; })[0];
        f.wanted.push({ tree: t.tree, skill: sk, points: l[0], name: t.name });
      });
      render();
      search();
    }

    // ---- the skill grid ---------------------------------------------------------------------------------------

    function pickerPanel() {
      var box = UI.section("All skills", "tap a level to want it");
      box.classList.add("sb-find-picker");
      var bar = el("div", "sb-picker-bar");
      var search = el("input", "sb-search");
      search.type = "search";
      search.placeholder = "Search skills (Attack, Evasion, Guard Up...)";
      search.setAttribute("aria-label", "Search skills");
      search.setAttribute("data-focus", "find|q");
      search.id = "sb-find-q";
      search.value = f.q;
      // a new word looks in every category (the tab goes back to All); a tab then narrows the matches to it (player
      // report 20 Dec 2026: with a word typed the tabs lit up but the list stayed the same)
      search.addEventListener("input", function () {
        var had = !!f.q.trim();
        f.q = search.value;
        if (!had && f.q.trim() && f.cat !== "all") f.cat = "all";
        renderCats();
        renderTrees();
      });
      search.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") {
          var first = box.querySelector(".sb-level-chip:not([disabled])");
          if (first) { e.preventDefault(); first.focus(); }
        }
      });
      bar.appendChild(search);
      var cats = el("div", "sb-chips sb-cats");
      cats.id = "sb-find-cats";
      cats.setAttribute("role", "group");
      cats.setAttribute("aria-label", "Skill categories");
      bar.appendChild(cats);
      box.appendChild(bar);
      var list = el("div", "sb-skill-grid");
      list.id = "sb-find-trees";
      box.appendChild(list);
      return box;
    }

    /** The trees the word matches (all of them with no word); Tech skills of another weapon class are left out. */
    function matching() {
      var words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      var cls = effClass();
      return pickable().filter(function (t) {
        if (t.cls !== null && cls >= 0 && t.cls !== cls) return false;
        return words.every(function (w) { return t.text.indexOf(w) !== -1; });
      });
    }

    /** The category tabs; with a word typed each says how many of its skills match. */
    function renderCats() {
      var cats = document.getElementById("sb-find-cats");
      if (!cats) return;
      cats.textContent = "";
      var word = !!f.q.trim(), hits = word ? matching() : null;
      [["all", "All"]].concat(CATEGORIES).forEach(function (c) {
        var n = word ? hits.filter(function (t) { return c[0] === "all" || t.cat === c[0]; }).length : -1;
        var b = chip(c[1], f.cat === c[0], "find|cat|" + c[0], function () { f.cat = c[0]; renderCats(); renderTrees(); });
        b.setAttribute("data-cat", c[0]);
        if (word) {
          b.appendChild(el("span", "sb-cat-count", " " + n));
          b.setAttribute("aria-label", c[1] + ", " + n + " matching");
          if (!n) b.classList.add("is-empty");
        }
        cats.appendChild(b);
      });
    }

    function renderTrees() {
      var list = document.getElementById("sb-find-trees");
      if (!list) return;
      list.textContent = "";
      var word = f.q.trim();
      var all = matching();
      // the tab narrows the list, with or without a word
      var shown = all.filter(function (t) { return f.cat === "all" || t.cat === f.cat; });
      if (!shown.length) {
        var catName = (CATEGORIES.filter(function (c) { return c[0] === f.cat; })[0] || ["", ""])[1];
        list.appendChild(el("p", "note-text", word && all.length
          ? "No " + catName + " skill matches \u201c" + word + "\u201d; " + all.length + " in other categories (All shows them)."
          : "No skill matches."));
        return;
      }
      CATEGORIES.forEach(function (c) {
        var mine = shown.filter(function (t) { return t.cat === c[0]; });
        if (!mine.length) return;
        var group = el("section", "sb-skill-cat");
        group.setAttribute("data-cat", c[0]);
        var h = el("h3", "sb-skill-cat-name", c[1]);
        h.appendChild(el("span", "sb-skill-cat-count", String(mine.length)));
        group.appendChild(h);
        var ul = el("ul", "sb-skill-picks");
        mine.forEach(function (t) { ul.appendChild(treeTile(t)); });
        group.appendChild(ul);
        list.appendChild(group);
      });
    }

    function treeTile(t) {
      var w = wantedOf(t.tree);
      var li = el("li", "sb-skill-pick" + (w ? " is-wanted" : ""));
      li.setAttribute("data-tree", t.tree);
      var top = el("div", "sb-skill-pick-top");
      top.appendChild(el("span", "sb-skill-pick-name", t.name));
      // a Zenith skill the kept gear gives: its level shows on the tile; a wanted level is the total with it
      var keptLv = 0;
      if (t.zenith) keptZenith().list.forEach(function (s) { if ("z" + s.group === t.tree) keptLv += s.points; });
      if (w) top.appendChild(el("span", "sb-skill-pick-now", nameOf(w.skill)));
      else if (keptLv) top.appendChild(el("span", "sb-skill-pick-now", R.zenithName(zenithAt(Number(t.tree.slice(1)), keptLv)) + " kept"));
      if (t.zenith) li.title = "Zenith skill: from Zenith pieces (GR " + window.ArmorRank.ZENITH_GR + ") and Zenith weapons" +
        (t.needs ? "; lit only while a " + t.needs + " skill is active (the search aims for it too)" : "");
      li.appendChild(top);
      var levels = el("span", "sb-level-chips");
      levels.setAttribute("role", "group");
      levels.setAttribute("aria-label", t.name + " levels");
      t.levels.forEach(function (l, k) {
        var on = !!(w && w.skill === l[1]);
        var fullName = nameOf(l[1]);
        var b = chip("", on, "find|want|" + t.tree + "|" + l[1], function () { toggleWanted(t, l); });
        b.classList.add("sb-level-chip");
        b.setAttribute("data-skill", l[1]);
        b.appendChild(el("span", "sb-level-name", t.labels[k]));
        b.appendChild(el("span", "sb-level-pts", String(l[0])));
        var ptsWord = t.zenith ? " Zenith point" + (l[0] === 1 ? "" : "s") : " points";
        b.setAttribute("aria-label", fullName + ", " + l[0] + ptsWord);
        b.title = (on ? "Remove " : "Want ") + fullName + " (" + l[0] + ptsWord + ")";
        // a pick past what a set holds is refused with the reason (shown on a tap too: phones have no tooltips)
        var why = on ? "" : refusal(roomOf(withLevel(t, l)));
        if (why) {
          b.classList.add("is-blocked");
          b.setAttribute("aria-disabled", "true");
          b.title = "Not possible: " + why;
        }
        levels.appendChild(b);
      });
      li.appendChild(levels);
      return li;
    }

    // ---- wanted skills, room, filters, pieces (top) -----------------------------------------------------

    function searchPanel() {
      var n = f.wanted.length;
      var r = roomOf(f.wanted);
      // Zenith: every level once, against the sources there are (no 7th box while no weapon is kept: the search
      // picks no weapon, so it could never fill; say what one would add instead)
      var box = UI.section("Skills you want", n || r.sources.length ? r.skills + " of " + r.cap + " skills · Zenith " + r.zenith + " of " +
        r.zenithCap + (r.weaponKept ? "" : " (+1 from a Zenith weapon)") : "");
      box.id = "sb-find-search";
      box.classList.add("sb-find-search");
      var top = el("div", "sb-find-top");
      var chips = el("div", "sb-wanted");
      chips.id = "sb-find-wanted";
      if (!n) chips.appendChild(el("p", "note-text", "Pick skills from the grid: one level per skill. The search finds the sets that reach all of them."));
      f.wanted.forEach(function (w) {
        var c = el("span", "sb-want");
        c.setAttribute("data-skill", w.skill);
        // a Zenith skill the kept gear also gives: one chip with the skill's total and where its kept part comes from
        var g = isZenith(w) ? Number(w.tree.slice(1)) : null;
        var from = g !== null && r.kept[g] ? keptFrom(r, g) : null;
        if (from) {
          c.classList.add("is-kept-zenith");
          if (from.weapon) c.id = "sb-find-weapon-zenith";
          c.setAttribute("data-total", String(r.need[g]));
          c.title = "The total level with your kept gear's: " + from.text + ", the rest from the pieces and the cuff the search picks.";
        }
        c.appendChild(el("span", "sb-want-name", from ? R.zenithName(zenithAt(g, r.need[g])) : nameOf(w.skill)));
        c.appendChild(el("span", "sb-want-pts", from ? from.text : w.name + " " + w.points));
        var x = el("button", "sb-want-x", "×");
        x.type = "button";
        x.setAttribute("aria-label", "Remove " + nameOf(w.skill));
        x.setAttribute("data-focus", "find|unwant|" + w.tree);
        x.addEventListener("click", function () { f.wanted = f.wanted.filter(function (o) { return o !== w; }); f.notice = ""; wantedChanged(); });
        c.appendChild(x);
        chips.appendChild(c);
      });
      // a kept weapon's or piece's Zenith skill nobody asked for: in game it is in the same Zenith list and takes its
      // source, so it is listed and counted too (no ×: stop keeping the piece to free it)
      Object.keys(r.kept).forEach(function (g) {
        if (r.wanted[g]) return;
        var from = keptFrom(r, g);
        var wc = el("span", "sb-want is-weapon");
        if (from.weapon) wc.id = "sb-find-weapon-zenith";
        wc.setAttribute("data-skill", "z" + zenithAt(g, r.kept[g]));
        wc.setAttribute("data-total", String(r.kept[g]));
        wc.title = "Kept gear's Zenith skill: it counts in the Zenith levels, as in game. Stop keeping it to free its source.";
        wc.appendChild(el("span", "sb-want-name", R.zenithName(zenithAt(g, r.kept[g]))));
        wc.appendChild(el("span", "sb-want-pts", from.text));
        chips.appendChild(wc);
      });
      top.appendChild(chips);
      top.appendChild(roomMeter(r));
      var actions = el("div", "bui-actions sb-find-actions");
      var go = el("button", "btn btn-primary", f.running ? "Searching" : "Find sets");
      go.type = "button";
      go.id = "sb-find-go";
      go.setAttribute("data-focus", "find|go");
      go.disabled = !n || f.running || !!(f.tiers && !f.tiers.length);
      go.addEventListener("click", search);
      actions.appendChild(go);
      if (f.running) {
        var stop = el("button", "ghost-btn small", f.stopping ? "Stopping" : "Stop");
        stop.type = "button";
        stop.id = "sb-find-cancel";
        stop.title = "End the search now and show the best sets found so far (a partial list)";
        stop.disabled = !!f.stopping;
        stop.setAttribute("data-focus", "find|cancel");
        stop.addEventListener("click", stopSearch);
        actions.appendChild(stop);
      }
      if (n && !f.running) {
        var clear = el("button", "ghost-btn small", "Clear skills");
        clear.type = "button";
        clear.setAttribute("data-focus", "find|clear");
        clear.addEventListener("click", function () { f.wanted = []; f.notice = ""; wantedChanged(); });
        actions.appendChild(clear);
      }
      top.appendChild(actions);
      box.appendChild(top);
      var why = n ? refusal(r) : "";
      var tierMsg = f.tiers && !f.tiers.length ? "No gear tier is on: turn one on under Filters (All = every tier)." : "";
      if (f.notice || why || tierMsg) {
        var nt = el("p", "sb-room-notice", f.notice || (why ? "These skills cannot all be searched: " + why + "." : tierMsg));
        nt.id = "sb-find-notice";
        nt.setAttribute("role", "status");
        box.appendChild(nt);
      }
      var prog = el("div", "sb-progress");
      prog.id = "sb-find-progress";
      prog.setAttribute("role", "status");
      box.appendChild(prog);
      box.appendChild(filters());
      var pieces = piecesRow();
      if (pieces) box.appendChild(pieces);
      if (f.engine === false && !f.error) {
        box.appendChild(el("p", "note-text sb-engine-note", "The skill search is not on the site yet: you can pick skills and filters, " +
          "but Find sets has nothing to run."));
      }
      if (f.error) {
        var e = el("p", "form-alert", f.error);
        e.id = "sb-find-error";
        e.setAttribute("role", "alert");
        box.appendChild(e);
      }
      return box;
    }

    /** How many places the wanted skills take, as boxes: the normal skills against the most a set holds (10 to
        start, 2 for G-rank or Zenith pieces, 7 for Skill Slots Up, 1 for a Hiden cuff's Tech skill), and the
        Zenith levels against their 7 sources (the Skill Slots Up the skills need marked). */
    function roomMeter(r) {
      var box = el("div", "sb-room");
      box.id = "sb-find-room";
      var used = r.skills - (r.tech ? 1 : 0);   // the Tech skill from a Hiden cuff fills the cuff's own box
      var line = el("div", "sb-room-line");
      line.appendChild(el("span", "sb-room-label", "Skills"));
      var meter = el("div", "sb-meter sb-meter-skills");
      meter.setAttribute("aria-hidden", "true");
      var parts = [[ROOM.base, "is-base"], [ROOM.rankBonus, "is-rank"], [ROOM.slotsUpMax, "is-up"]];
      if (r.tech) parts.push([1, "is-tech"]);
      var k = 0;
      parts.forEach(function (p) {
        var g = el("span", "sb-meter-group " + p[1]);
        for (var i = 0; i < p[0]; i++, k++) {
          g.appendChild(el("span", "sb-meter-box" + ((p[1] === "is-tech" ? r.tech : k < used) ? " is-used" : "")));
        }
        meter.appendChild(g);
      });
      line.appendChild(meter);
      box.appendChild(line);
      var zline = el("div", "sb-room-line");
      zline.appendChild(el("span", "sb-room-label", "Zenith"));
      var zm = el("div", "sb-meter sb-meter-zenith");
      zm.setAttribute("aria-hidden", "true");
      // a box per source level there is: the kept gear's levels first, then the wanted ones, then the Skill Slots Up
      // the normal skills need; boxes past the sources (a refused list) show as over
      for (var z = 0; z < Math.max(r.zenith, r.zenithCap); z++) {
        var cls = "sb-meter-box" + (z < r.keptAll ? " is-used is-kept" : z < r.zenith - r.zenithUp ? " is-used" : z < r.zenith ? " is-used is-up" : "") +
          (z >= r.zenithCap ? " is-over" : "");
        zm.appendChild(el("span", cls));
      }
      zline.appendChild(zm);
      box.appendChild(zline);
      var left = r.cap - r.skills;
      box.appendChild(el("span", "sb-room-text", left > 0 ? "Room for " + left + " more skill" + (left === 1 ? "" : "s") : "Full: " + r.cap + " skills"));
      // what the skills ask of a set, as in game (hvmhfz_re part 361)
      var need = "";
      var n = r.skills - (r.tech ? 1 : 0);
      var pieces = function (count) {
        var b = ROOM.rankPieces.filter(function (x) { return x[1] >= count; })[0];
        return b ? b[0] + " G-rank or Zenith pieces" : "";
      };
      if (n > ROOM.base + ROOM.rankBonus) need = r.skills + " skills need " + pieces(ROOM.rankBonus) + " and Skill Slots Up+" + r.slotsUp;
      else if (n > ROOM.base) need = r.skills + " skills need " + pieces(n - ROOM.base) + " (or Skill Slots Up)";
      if (need && r.tech) need += "; the Weapon Tech skill from a Hiden cuff takes no slot";
      if (need) box.appendChild(el("span", "sb-room-need", need + "."));
      // where the Zenith levels come from: the kept gear's are counted once, in the wanted skill's total
      var kt = keptText(r);
      var zNote = kt ? "Zenith: " + kt + " count" + (r.sources.length > 1 ? "" : "s") + " in the " + r.zenithCap +
          " levels; a wanted level of the same skill is its total with " + (r.sources.length > 1 ? "them" : "it") + "."
        : r.zenith >= r.zenithCap && !r.weaponKept ? "Zenith: five pieces and the cuff give " + r.zenithCap + " levels; keep a weapon with a Zenith skill for one more."
        : r.weaponKept && !r.sources.some(function (s) { return s.from === "weapon"; }) && r.zenith >= r.zenithCap ? "Zenith: the kept weapon has no Zenith skill." : "";
      // kept cuffs with no Zenith skill that leave no room for one (an SZ / PZ cuff takes 2 cuff slots)
      if (r.cuffsKept && !r.cuffZenith && !r.cuffFree) zNote = (zNote ? zNote + " " : "") + "The kept cuffs leave no room for a Zenith cuff (it takes 2 cuff slots).";
      if (zNote) {
        var zn = el("span", "sb-room-need", zNote);
        zn.id = "sb-find-zenith-note";
        box.appendChild(zn);
      }
      box.title = "Normal skills: " + ROOM.base + " fit any set; 3 or 5 G-rank or Zenith pieces add 1 or 2 (GX, Hiden and some other G-rank " +
        "series do not count); Skill Slots Up+1 to +" + ROOM.slotsUpMax + " adds as many, so " + ROOM.maxSkills + " at most, " +
        (ROOM.maxSkills + ROOM.hiden) + " with a Weapon Tech skill from a Hiden cuff. Zenith skills are outside that limit: one level per source " +
        "(weapon, five pieces, one cuff), " + ROOM.sources + " at most, levels of one skill adding up; the search uses a weapon's only when you keep " +
        "the builder's weapon, and a kept piece or cuff gives its own.";
      return box;
    }

    function chip(text, pressed, focusKey, onClick) {
      var b = el("button", "chip sb-chip", text);
      b.type = "button";
      b.setAttribute("aria-pressed", pressed ? "true" : "false");
      if (focusKey) b.setAttribute("data-focus", focusKey);
      b.addEventListener("click", onClick);
      return b;
    }

    function group(label, node, cls) {
      var g = el("div", "sb-filter" + (cls ? " " + cls : ""));
      g.appendChild(el("span", "sb-filter-label", label));
      g.appendChild(node);
      return g;
    }

    function check(label, checked, focusKey, onChange, disabled, hint) {
      var l = el("label", "bui-check sb-check");
      var c = el("input");
      c.type = "checkbox";
      c.checked = checked;
      c.disabled = !!disabled;
      c.setAttribute("data-focus", focusKey);
      c.addEventListener("change", function () { onChange(c.checked); render(); });
      l.appendChild(c);
      l.appendChild(document.createTextNode(label));
      if (hint) l.title = hint;
      return l;
    }

    /** One line saying what the filters are, for the folded filters. */
    function filtersSummary() {
      var cls = effClass();
      var parts = [cls >= 0 ? className(cls) : "Any weapon"];
      var g = effGender();
      parts.push(g ? (g === "male" ? "Male" : "Female") : "Any gender");
      if (cls < 0 && f.hunterType !== "any") parts.push(f.hunterType === "gunner" ? "Gunner" : "Blademaster");
      if (f.tiers) parts.push(f.tiers.length ? "only " + TIERS.filter(function (t) { return f.tiers.indexOf(t[0]) !== -1; }).map(function (t) { return t[1]; }).join(", ") : "no gear tier");
      if (levelBand()) parts.push(f.levels === "rank" ? "levels at your rank" : "fully upgraded");
      var h = host.rank();
      if (host.canGet && host.canGet()) parts.push("what I can get");
      if (h && h.gr) parts.push("up to GR " + h.gr);
      else if (h && h.band) parts.push("up to " + window.ArmorRank.bandLabel(h.band, host.data.index.rank.bands));
      if (h && h.gsr !== null) parts.push("GSR " + h.gsr);
      if (f.ownedOnly && imp()) parts.push("only what I own");
      if (!keptWeapon()) parts.push(f.weaponSlots + " weapon slot" + (f.weaponSlots === 1 ? "" : "s"));
      parts = parts.concat(sourcesSummary());
      return parts.join(" · ");
    }

    /** The HR band that sets the armour levels of a search with these filters (js/armor-rank.js), 0 = no such band. */
    function levelBand() { return window.ArmorRank.levelBand(f.tiers, host.rank()); }

    /** "At your rank" or "Fully upgraded": shown only when the filters are before G Rank (player request 26 Dec 2026). */
    function levelChoice(band) {
      var box = el("div");
      var chips = el("div", "sb-chips sb-tier-chips");
      chips.id = "sb-find-levels";
      chips.setAttribute("role", "group");
      chips.setAttribute("aria-label", "Armour levels");
      [["rank", "At your rank"], ["full", "Fully upgraded"]].forEach(function (l) {
        var b = chip(l[1], f.levels === l[0], "find|levels|" + l[0], function () { f.levels = l[0]; filterChanged(); });
        b.setAttribute("data-levels", l[0]);
        chips.appendChild(b);
      });
      box.appendChild(chips);
      box.appendChild(el("p", "sb-levels-note", f.ownedOnly && imp() ? "Pieces you own count at the level they have now."
        : f.levels === "rank" ? "Each piece counts at the highest level you can reach with materials from quests and shops up to HR" +
          host.data.index.rank.bands[band - 1][0] + "."
        : "Each piece counts at its top level, even when the materials for it only come at a higher rank."));
      return box;
    }

    /** The fold's line: the rank set (HR band or GR, GSR), or "any". */
    function rankFoldText() {
      var h = host.rank();
      if (!h) return "any";
      var t = h.gr ? "up to GR " + h.gr : h.band ? "up to " + window.ArmorRank.bandLabel(h.band, host.data.index.rank.bands) : "any HR";
      return t + (h.gsr !== null ? ", GSR " + h.gsr : "");
    }

    /** The rank controls (the list filters' band chips, GR, GSR) folded under What I can get; a set rank shows on
        the folded line, so the fold need not be opened to see it. */
    function rankFold() {
      var d = el("details", "sb-rank-fold" + (host.rank() ? " is-set" : ""));
      d.id = "sb-find-rank";
      d.open = f.rankOpen;
      d.addEventListener("toggle", function () { f.rankOpen = d.open; });
      var sum = el("summary", "sb-rank-fold-sum");
      sum.setAttribute("data-focus", "find|rankfold");
      sum.appendChild(el("span", "sb-rank-fold-label", "Rank"));
      sum.appendChild(el("span", "sb-rank-fold-now", rankFoldText()));
      sum.title = "The same rank as the Your set tab's list filters: only pieces the smithy offers at it (an HR band alone " +
        "means no G-rank pieces and no G cuffs; G cuffs need GR 50); what your character owns always counts with Only what I own";
      d.appendChild(sum);
      d.appendChild(host.rankControls("find", host.rerender));
      return d;
    }

    /** Whether a gear tier is on (no tier filter = all on). */
    function tierOn(id) { return !f.tiers || f.tiers.indexOf(id) !== -1; }

    /** Turns one tier on or off; all on again is no filter. */
    function toggleTier(id) {
      var on = TIERS.map(function (t) { return t[0]; }).filter(tierOn);
      on = tierOn(id) ? on.filter(function (x) { return x !== id; }) : on.concat([id]);
      f.tiers = on.length === TIERS.length ? null : on;
      filterChanged();
    }

    /** A filter that changes which sets exist: shown sets (or a running search) are searched again with it. */
    function filterChanged() {
      f.notice = "";
      if (f.wanted.length && (f.result || f.running || f.stopped) && !(f.tiers && !f.tiers.length)) search();
      else render();
    }

    function filters() {
      var details = el("details", "sb-find-filters");
      if (f.filtersOpen === null) f.filtersOpen = wideScreen();
      details.open = f.filtersOpen;
      details.addEventListener("toggle", function () { f.filtersOpen = details.open; });
      var sum = el("summary", "sb-find-filters-sum");
      sum.appendChild(el("span", "sb-filter-label", "Filters"));
      sum.appendChild(el("span", "sb-find-filters-now", filtersSummary()));
      details.appendChild(sum);
      var box = el("div", "sb-filters");
      var cls = effClass();
      var classes = el("div", "sb-chips sb-class-chips");
      classes.setAttribute("role", "group");
      classes.setAttribute("aria-label", "Weapon class");
      classes.appendChild(chip("Any", cls < 0, "find|class|any", function () { f.weaponClass = -1; render(); }));
      host.data.types.forEach(function (t) {
        var b = chip("", cls === t.class, "find|class|" + t.class, function () { f.weaponClass = t.class; render(); });
        b.title = t.name;
        var img = el("img", "sb-icon sb-chip-icon");
        img.alt = "";
        img.src = host.weaponIcon(t.class, null);
        b.appendChild(img);
        b.appendChild(el("span", null, t.name));
        classes.appendChild(b);
      });
      box.appendChild(group("Weapon", classes, "is-wide"));

      var genders = el("div", "sb-chips");
      genders.setAttribute("role", "group");
      genders.setAttribute("aria-label", "Gender");
      [["", "Any"], ["male", "Male"], ["female", "Female"]].forEach(function (g) {
        genders.appendChild(chip(g[1], effGender() === g[0], "find|gender|" + (g[0] || "any"), function () { f.gender = g[0]; render(); }));
      });
      box.appendChild(group("Gender", genders));

      var types = el("div", "sb-chips");
      types.setAttribute("role", "group");
      types.setAttribute("aria-label", "Hunter type");
      [["any", "Any"], ["blade", "Blademaster"], ["gunner", "Gunner"]].forEach(function (t) {
        var b = chip(t[1], effType() === t[0], "find|type|" + t[0], function () { f.hunterType = t[0]; render(); });
        if (cls >= 0) { b.disabled = true; b.title = "Set by the weapon class"; }
        types.appendChild(b);
      });
      box.appendChild(group("Hunter type", types));

      // the weapon's decoration slots (Athena's "weapon slots"): the search picks no weapon, so it fills the slots of
      // the weapon you will use; a kept weapon brings its own
      var ws = el("div", "sb-chips");
      ws.id = "sb-find-wslots";
      ws.setAttribute("role", "group");
      ws.setAttribute("aria-label", "Weapon slots");
      [0, 1, 2, 3].forEach(function (n) {
        var b = chip(String(n), !keptWeapon() && f.weaponSlots === n, "find|wslots|" + n, function () { f.weaponSlots = n; filterChanged(); });
        if (keptWeapon()) { b.disabled = true; b.title = "The kept weapon's own slots are used"; }
        ws.appendChild(b);
      });
      var wsg = group("Weapon slots", ws);
      wsg.title = "Decoration slots of the weapon you will use: the sets fill them as \u201cany weapon with N slots\u201d. Keep the builder's weapon to use its own slots and skills.";
      box.appendChild(wsg);

      // gear tiers (player request 20 Dec 2026): from the data, js/armor-rank.js tier(); kept pieces always count.
      // The main tier choice, shown before What I can get and its folded rank (owner, 22 Dec 2026)
      var tiers = el("div", "sb-chips sb-tier-chips");
      tiers.id = "sb-find-tiers";
      tiers.setAttribute("role", "group");
      tiers.setAttribute("aria-label", "Gear tiers");
      var allOn = !f.tiers;
      var allB = chip("All", allOn, "find|tier|all", function () { f.tiers = null; filterChanged(); });
      allB.title = "Every gear tier";
      tiers.appendChild(allB);
      TIERS.forEach(function (t) {
        var b = chip(t[1], !allOn && tierOn(t[0]), "find|tier|" + t[0], function () {
          // from "All", a tap means "only this tier"; then each tap adds or removes one
          if (!f.tiers) { f.tiers = [t[0]]; filterChanged(); } else toggleTier(t[0]);
        });
        b.setAttribute("data-tier", t[0]);
        b.title = t[2] + (allOn ? " (tap: only this tier; tap others to add them)" : "");
        tiers.appendChild(b);
      });
      var tg = group("Gear tiers", tiers, "is-wide");
      tg.title = "Only pieces of the tiers picked (pieces you keep always count). With only Low, High, HR5 or HR6, the sets " +
        "also use only decorations and cuffs you can get at that rank, and pieces count at the level you can reach there. All = no tier filter.";
      box.appendChild(tg);
      var band = levelBand();
      if (band) box.appendChild(group("Armour levels", levelChoice(band), "is-wide"));

      // What I can get, with the old "Rank (up to)" row (band chips, GR, GSR) folded under it: a loaded character
      // fills it; the fold's line says the rank when one is set (owner, 22 Dec 2026)
      var hunter = el("div", "sb-find-hunter");
      if (host.canGetControl) hunter.appendChild(host.canGetControl("find", host.rerender));
      hunter.appendChild(rankFold());
      box.appendChild(group("Hunter", hunter, "is-wide"));

      var opts = el("div", "sb-checks");
      var i = imp();
      opts.appendChild(check("Only what I own", f.ownedOnly && !!i, "find|owned", function (v) { f.ownedOnly = v; }, !i,
                             i ? "Only pieces and decorations " + i.name + " has" : "Load a character in Your character first"));
      box.appendChild(group("Owned gear", opts));
      var srcs = group("Decorations and cuffs the sets may use", sourceTicks(), "is-wide");
      // tiers before G Rank only: the engine leaves out what such a hunter cannot get (js/armor-rank.js tierHunter)
      if (window.ArmorRank.tierHunter(f.tiers)) {
        srcs.appendChild(el("p", "sb-sources-note", "With these gear tiers, sets use only decorations and cuffs you can get at that rank: none from G Rank."));
      }
      box.appendChild(srcs);
      details.appendChild(box);
      return details;
    }

    // ---- decoration and cuff sources (SOURCES) --------------------------------------------------------------

    /** The SOURCES this page can filter: the lists the loaded deco-sources.json has, and "tower" (the engine's own). */
    function sources() {
      return SOURCES.filter(function (t) { return t[0] === "tower" || sourceItems(t[0]); });
    }

    function sourceItems(id) {
      var d = decoSources.filter(function (x) { return x[0] === id; })[0];
      return d ? d[2] : null;
    }

    /** The ticks, all on by default (= every item may be used). */
    function sourceTicks() {
      var box = el("div", "sb-checks sb-checks-many");
      box.id = "sb-find-sources";
      sources().forEach(function (t) {
        var items = sourceItems(t[0]);
        box.appendChild(check(t[1], f.exSources.indexOf(t[0]) === -1, "find|source|" + t[0], function (v) {
          f.exSources = f.exSources.filter(function (x) { return x !== t[0]; });
          if (!v) f.exSources.push(t[0]);
          setTimeout(filterChanged, 0);
        }, false, t[3] + (items ? " (" + items.length + " items)" : "")));
      });
      return box;
    }

    /** The summary line's parts for what is unticked: "no Raviente, Musou decorations", "no Weapon Tech". */
    function sourcesSummary() {
      var off = sources().filter(function (t) { return f.exSources.indexOf(t[0]) !== -1; });
      var decos = off.filter(function (t) { return t[2]; }).map(function (t) { return t[2]; });
      return (decos.length ? ["no " + decos.join(", ") + " decorations"] : [])
        .concat(off.filter(function (t) { return !t[2]; }).map(function (t) { return OTHER_SHORT[t[0]]; }));
    }

    function weaponName(cls, id) {
      var w = host.data.weapons[cls];
      var item = w && w.byId[id];
      return item ? item.name : "#" + id;
    }

    function pieceName(slot, id) {
      var p = host.piece(slot, id);
      return p ? p.name : "#" + id;
    }

    function cuffName(id) { var d = cuffItem(id); return d ? d.name : "#" + id; }

    /** Pieces kept in every search and pieces left out: a chip each, and the builder's pieces as quick keeps. */
    function piecesRow() {
      var set = host.getSet();
      var cls = effClass();
      var row = el("div", "sb-chips sb-find-pieces");
      row.id = "sb-find-pieces";
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", "Pieces kept and left out");
      var any = false;
      function pinned(label, focusKey, title, onRemove, cls2) {
        var c = el("span", "sb-pin " + cls2);
        c.appendChild(el("span", "sb-pin-text", label));
        var x = el("button", "sb-want-x", "×");
        x.type = "button";
        x.title = title;
        x.setAttribute("aria-label", title);
        x.setAttribute("data-focus", focusKey);
        x.addEventListener("click", onRemove);
        c.appendChild(x);
        row.appendChild(c);
        any = true;
      }
      if (set.weapon[0] >= 0 && set.weapon[1] && set.weapon[0] === cls) {
        var wname = weaponName(set.weapon[0], set.weapon[1]);
        if (f.fixed.weapon) pinned("Keep: " + wname, "find|keep|weapon", "Stop keeping " + wname, function () { delete f.fixed.weapon; keepChanged(); }, "is-keep");
        else {
          var kw = chip("+ Keep " + wname, false, "find|keep|weapon", function () { f.fixed.weapon = true; keepChanged(); });
          kw.title = "Search with the builder's weapon and its slots";
          row.appendChild(kw);
          any = true;
        }
      }
      SLOTS.forEach(function (slot, k) {
        var a = set.armour[k];
        if (f.fixed[slot]) {
          var nm = pieceName(slot, f.fixed[slot]);
          pinned("Keep " + SLOT_NAMES[slot] + ": " + nm, "find|keep|" + slot, "Stop keeping " + nm,
                 function () { delete f.fixed[slot]; keepChanged(); }, "is-keep");
        } else if (a[1]) {
          var b = chip("+ Keep " + pieceName(slot, a[1]), false, "find|keep|" + slot, function () {
            f.fixed[slot] = a[1];
            f.exclude = f.exclude.filter(function (x) { return x.key !== slot + ":" + a[1]; });
            keepChanged();
          });
          b.title = "Keep the builder's " + SLOT_NAMES[slot].toLowerCase() + " piece in every set";
          row.appendChild(b);
          any = true;
        }
      });
      // skill cuffs: a chip per cuff, as each takes its own cuff place (player report 10 Dec, round 4); the search
      // fills only the places and cuff slots the kept ones leave. A builder cuff that does not fit beside the kept
      // ones (over the 2 cuff slots, a second Hiden cuff) is not offered.
      f.cuffs.forEach(function (id) {
        var nm = cuffName(id);
        pinned("Keep Cuff: " + nm, "find|keep|cuff|" + id, "Stop keeping " + nm,
               function () { f.cuffs = f.cuffs.filter(function (x) { return x !== id; }); keepChanged(); }, "is-keep");
      });
      set.cuffs.forEach(function (id) {
        if (f.cuffs.indexOf(id) !== -1 || cuffBlocked(id)) return;
        var b = chip("+ Keep " + cuffName(id), false, "find|keep|cuff|" + id, function () { f.cuffs = f.cuffs.concat([id]); keepChanged(); });
        b.title = "Keep the builder's cuff in every set (its skills and Zenith skill count; the search fills the cuff slots left)";
        row.appendChild(b);
        any = true;
      });
      f.exclude.forEach(function (x) {
        pinned("Not: " + x.name, "find|unexclude|" + x.key, "Allow " + x.name + " again",
               function () { f.exclude = f.exclude.filter(function (o) { return o !== x; }); render(); }, "is-out");
      });
      return any ? group("Pieces", row, "sb-find-pieces-group") : null;
    }

    /** A Keep chip was turned on or off: the counts follow at once, and sets already found (or being searched)
        are searched again with it, as Keep on a result's piece does (player report 10 Dec: "toggling it on didn't
        do anything", the cards still showed other pieces). */
    function keepChanged() {
      f.notice = "";
      if (f.wanted.length && (f.result || f.running || f.stopped)) search();
      else render();
    }

    function keepPiece(slot, id) {
      f.fixed[slot] = id;
      f.exclude = f.exclude.filter(function (x) { return x.key !== slot + ":" + id; });
      search();
    }

    function excludeKey(key, name) {
      if (f.exclude.some(function (x) { return x.key === key; })) return;
      f.exclude.push({ key: key, name: name });
      var m = /^(head|chest|arms|waist|legs):(\d+)$/.exec(key);
      if (m && f.fixed[m[1]] === Number(m[2])) delete f.fixed[m[1]];
      search();
    }

    // ---- results ---------------------------------------------------------------------------------------------

    function freeSlots(c) {
      var free = 0;
      c.pieces.forEach(function (p) { if (p.piece) free += Math.max(0, p.slots.value - p.decos.used); });
      if (c.weaponSlots) free += Math.max(0, c.weaponSlots.capacity - c.weaponSlots.used);
      return free;
    }

    function asked() { return f.asked || f.wanted; }

    function wantedTree(tree) { return asked().some(function (w) { return w.tree === tree; }); }

    function extraCount(c) {
      return c.active.filter(function (s) { return !s.dropped && s.works && !s.negative && !(s.from === "points" && wantedTree(s.tree)); }).length;
    }

    /** The set's Zenith points in a group (weapon, pieces, first Zenith cuff; js/armor-calc.js zenithSources). */
    function zenithGroupPoints(c, group) {
      var Z = R.raw.zenith, p = 0;
      var add = function (zid) { var z = zid ? Z.skills[zid] : null; if (z && z.group === group) p += z.points; };
      if (c.weapon) add(c.weapon.zenith);
      c.pieces.forEach(function (x) { if (x.piece) add(x.piece.zenith); });
      var zc = c.cuffs.filter(function (d) { return d.zenith; })[0];   // the first cuff with a Zenith skill
      if (zc) add(zc.zenith);
      return p;
    }

    function met(c, w) {
      if (isZenith(w)) {
        var Z = R.raw.zenith, g = Number(w.tree.slice(1)), row = Z.groups[g], at = row.indexOf(row[w.points - 1]);
        return c.zenith.some(function (z) { return z.lit && Z.skills[z.id] && Z.skills[z.id].group === g && row.indexOf(z.id) >= at; });
      }
      return c.active.some(function (s) {
        if (s.dropped || !s.works || s.negative || s.tree !== w.tree) return false;
        return s.from === "points" ? s.total >= w.points : givenPoints(s) >= w.points;
      });
    }

    /** The points an automatic or Road gem skill stands for: its level's points in its tree (Focus+2 is 20), so it
        meets a wanted level at or below it, as js/armor-search.js meets() and the game's tree levels have it. */
    function givenPoints(s) {
      var t = R.tree(s.tree);
      var l = t && t.levels.filter(function (x) { return x[1] === s.skill && x[0] > 0; })[0];
      return l ? l[0] : 0;
    }

    function pointsOf(c, tree) {
      if (typeof tree === "string") return zenithGroupPoints(c, Number(tree.slice(1)));
      var t = c.trees.filter(function (x) { return x.tree === tree; })[0];
      var pts = t ? t.total : 0;
      c.active.forEach(function (s) {
        if (s.tree === tree && s.from !== "points" && s.works && !s.dropped) pts = Math.max(pts, givenPoints(s));
      });
      return pts;
    }

    function sortedShown() {
      var list = f.shown.slice();
      var by = {
        def: function (r) { return r.calc.defence.total; },
        free: function (r) { return r.free; },
        extra: function (r) { return r.extra; },
        res: function (r) { return r.res; },               // the five resistances added up
        rarity: function (r) { return -r.rarity; }         // the pieces' rarities added up, lowest first (easier to make)
      }[f.sort];
      if (by) list.sort(function (a, b) { return by(b) - by(a) || a.rank - b.rank; });
      return list;
    }

    function skillNames(ids) { return ids.map(nameOf); }

    function orList(names) {
      if (names.length < 2) return names.join("");
      return names.slice(0, -1).join(", ") + " or " + names[names.length - 1];
    }

    /** What the search says beyond its sets: a skill that blocks it, nothing found, the caps it hit. */
    function verdict(box) {
      var stats = f.result.stats || {};
      var n = f.shown.length;
      var all = asked();
      if (stats.error) {
        var e = el("p", "form-alert", "The search could not run: " + stats.error + ".");
        e.id = "sb-find-error";
        box.appendChild(e);
        return;
      }
      var blockers = [];      // [{skill, why}]
      (stats.impossible || []).forEach(function (x) {
        var why = x.problem === "unknown skill" || x.problem === "unknown Zenith skill" ? "the game data has no such skill"
          : "it " + x.problem;
        blockers.push({ skill: x.zenith ? "z" + x.zenith : x.skill, why: why });
      });
      // a skill no set of these filters reaches on its own (js/armor-search.js unreachable): say which and how far
      (stats.unreachable || []).forEach(function (x) {
        var key = x.skill;
        if (x.implicit) {   // the tree a wanted Zenith skill needs: name the Zenith skill
          var zw = all.filter(function (o) { return isZenith(o) && R.raw.zenith.skills[Number(o.skill.slice(1))].requires_tree === x.tree; })[0];
          if (zw) key = zw.skill;
        }
        var why = "these filters give " + (x.implicit ? host.treeName(x.tree) : "it") + " at most " + x.most +
          " of the " + x.need + " points it needs (the best piece in every slot, every slot with its best decoration, the weapon slots and cuffs)";
        var had = blockers.filter(function (b) { return String(b.skill) === String(key); })[0];
        if (had) { had.why = had.why || why; return; }
        blockers.push({ skill: key, why: why });
      });
      if (stats.relaxed && n) {
        var count = {};
        f.shown.forEach(function (r) { (r.engine.missing || []).forEach(function (s) { count[s] = (count[s] || 0) + 1; }); });
        Object.keys(count).map(function (k) { return /^z/.test(k) ? k : Number(k); }).sort(function (a, b) { return count[b] - count[a]; }).forEach(function (s) {
          if (!blockers.some(function (b) { return String(b.skill) === String(s); })) blockers.push({ skill: s, why: "" });
        });
      }
      if (blockers.length) {
        var b = el("div", "sb-find-blocked");
        b.id = "sb-find-blocked";
        b.setAttribute("role", "status");
        var names = skillNames(blockers.map(function (x) { return x.skill; }));
        var head = el("p", "sb-find-blocked-head");
        head.appendChild(el("strong", null, stats.stopped
          ? "No set with all " + all.length + " skills was found before you stopped the search. "
          : stats.unsettled ? "No set with all " + all.length + " skills was found, but " + stats.unsettled + " could not be ruled in or out. "
          : "Nothing matches all " + all.length + " skills. "));
        if (blockers.length === 1) {
          head.appendChild(document.createTextNode(names[0] + " blocks it" + (blockers[0].why ? ": " + blockers[0].why + "." : ".")));
        } else if (blockers.some(function (x) { return x.why; })) {
          head.appendChild(document.createTextNode(blockers.map(function (x, k) { return names[k] + (x.why ? ": " + x.why : " blocks it"); }).join(". ") + "."));
        } else {
          head.appendChild(document.createTextNode("Any one of " + orList(names) + " blocks it."));
        }
        b.appendChild(head);
        if (n) b.appendChild(el("p", "sb-find-blocked-sub", blockers.length === 1 && !(stats.impossible || []).length
          ? "The sets below have every other skill you asked for."
          : "Each set below has all but one of your skills; its card says which it misses."));
        var acts = el("div", "sb-chips");
        blockers.forEach(function (x, k) {
          var w = all.filter(function (o) { return o.skill === x.skill; })[0];
          if (!w) return;
          var drop = el("button", "ghost-btn small sb-drop", "Search without " + names[k]);
          drop.type = "button";
          drop.setAttribute("data-focus", "find|drop|" + x.skill);
          drop.addEventListener("click", function () {
            f.wanted = f.wanted.filter(function (o) { return o.tree !== w.tree; });
            search();
          });
          acts.appendChild(drop);
        });
        b.appendChild(acts);
        box.appendChild(b);
      } else if (!n && (stats.stopped || stats.unsettled || f.result.truncated)) {
        // not every set was ruled in or out: never "no set" (the page sends no time limit; tests may)
        var cut = el("div", "sb-find-blocked");
        cut.id = "sb-find-blocked";
        cut.setAttribute("role", "status");
        cut.appendChild(el("p", "sb-find-blocked-head", stats.stopped ? "You stopped the search before it found a set."
          : stats.unsettled ? "No set found, but " + stats.unsettled + " could not be ruled in or out."
          : "The search ended before it had tried every set, and found none so far. A set may still exist."));
        cut.appendChild(el("p", "sb-find-blocked-sub", stats.stopped || !stats.unsettled ? "It had not tried every set yet, so sets may still exist: search again and let it finish."
          : "Their pieces bring so many other skills that the skill limit may push one of yours out, and checking every decoration for them takes too long."));
        box.appendChild(cut);
      } else if (!n) {
        var none = el("div", "sb-find-blocked");
        none.id = "sb-find-blocked";
        none.setAttribute("role", "status");
        var one = all.length === 1;
        none.appendChild(el("p", "sb-find-blocked-head", one
          ? "Nothing gives " + nameOf(all[0].skill) + " with these filters."
          : "No set reaches these " + all.length + " skills with these filters" +
            (stats.relaxed ? ", not even with one of them left out." : ".")));
        var tips = [];
        if (one) {
          var lower = pickable().filter(function (t) { return t.tree === all[0].tree; })[0];
          if (lower && lower.levels[0][1] !== all[0].skill) tips.push("pick a lower level");
        } else tips.push("pick fewer skills or lower levels");
        if (host.canGet && host.canGet()) tips.push("untick What I can get");
        var hr = host.rank();
        if (hr && hr.band && hr.band < 7) tips.push("raise the rank");
        else if (hr && hr.band && !hr.gr) tips.push("add a GR (an HR alone leaves out G-rank pieces and G cuffs)");
        if (hr && hr.gsr !== null) tips.push("raise or clear the GSR");
        if (Object.keys(f.fixed).length || f.cuffs.length || f.exclude.length) tips.push("keep or leave out fewer pieces");
        if (f.ownedOnly && imp()) tips.push("untick Only what I own");
        if (sourcesSummary().length) tips.push("tick more decorations and cuffs");
        if (tips.length) none.appendChild(el("p", "sb-find-blocked-sub", "Try to " + orList(tips) + "."));
        box.appendChild(none);
      }
      var notes = [];
      if (n >= MAX_RESULTS) notes.push("Showing the best " + MAX_RESULTS + " sets: the search found more. Add a skill or a filter to see others.");
      if (stats.stopped && n) notes.push("You stopped the search, so this list is partial: the best of the sets found so far. Better ones may exist; search again and let it finish.");
      else if (stats.unsettled && n) notes.push(stats.unsettled + " set" + (stats.unsettled === 1 ? "" : "s") + " could not be ruled in or out (the skill limit, with too many decorations to check), so the list may miss some.");
      else if (f.result.truncated && !stats.stopped && n) notes.push("The search ended before it had tried every set, so better ones may exist.");
      (stats.notes || []).forEach(function (t) { notes.push(t + "."); });
      if (notes.length) {
        var nt = el("p", "sb-find-note sb-find-cap", notes.join(" "));
        nt.id = "sb-find-truncated";
        box.appendChild(nt);
      }
    }

    function resultsPanel() {
      var box = el("section", "sb-find-results");
      box.id = "sb-find-results";
      box.setAttribute("aria-label", "Sets found");
      if (f.stopped && !f.running) {
        var st = el("p", "sb-find-note sb-find-cap", "Search stopped. Search again to see sets.");
        st.id = "sb-find-stopped";
        box.appendChild(st);
      }
      if (!f.result) {
        if (!f.running && !f.stopped && !f.again) {
          var empty = el("div", "sb-find-empty");
          empty.appendChild(el("p", "sb-find-empty-head", "Pick the skills you want, then Find sets."));
          empty.appendChild(el("p", null, "Sets that reach them show here as cards, best first: every wanted skill, then defence, " +
            "free slots and fewer bad skills. Sort them, compare up to three, keep a piece or leave one out, and load one into the builder."));
          box.appendChild(empty);
        }
        return box;
      }
      if (!f.shown) { box.appendChild(el("p", "sb-find-empty", "Loading the pieces of the sets found.")); return box; }
      var head = el("div", "sb-find-head");
      var n = f.shown.length;
      var soFar = !!f.result.partial;   // the best sets so far, while the search runs
      head.appendChild(el("h2", "sb-find-count", soFar ? "Best " + n + (n === 1 ? " set" : " sets") + " so far"
        : n ? n + (n === 1 ? " set found" : " sets found") : "No set found"));
      var stats = f.result.stats || {};
      if (stats.ms !== undefined && !soFar) head.appendChild(el("span", "sb-find-time", (stats.ms / 1000).toFixed(1) + " s"));
      if (n > 1) {
        var sorts = el("div", "sb-chips sb-sorts");
        sorts.setAttribute("role", "group");
        sorts.setAttribute("aria-label", "Sort the sets by");
        sorts.appendChild(el("span", "sb-filter-label", "Sort"));
        SORTS.forEach(function (s) {
          sorts.appendChild(chip(s[1], f.sort === s[0], "find|sort|" + s[0], function () { f.sort = s[0]; render(); }));
        });
        head.appendChild(sorts);
      }
      box.appendChild(head);
      if (soFar) {
        var sf = el("p", "sb-find-note sb-find-cap", "Still searching: these are the best sets found so far, and better ones may " +
          "still come. You can look at them, compare or load one now; the list updates as the search goes on.");
        sf.id = "sb-find-sofar";
        sf.setAttribute("role", "status");
        box.appendChild(sf);
      } else verdict(box);
      if (!n) return box;
      if (f.compare.length) box.appendChild(compareBar());
      var grid = el("div", "sb-results");
      var list = sortedShown();
      list.slice(0, f.limit).forEach(function (r) { grid.appendChild(resultCard(r)); });
      box.appendChild(grid);
      if (list.length > f.limit) {
        var more = el("button", "ghost-btn sb-more", "Show " + Math.min(PAGE, list.length - f.limit) + " more (" +
          (list.length - f.limit) + " left)");
        more.type = "button";
        more.id = "sb-find-more";
        more.setAttribute("data-focus", "find|more");
        more.addEventListener("click", function () { f.limit += PAGE; render(); });
        box.appendChild(more);
      }
      return box;
    }

    /** Pieces behind a GSR gate while no GSR is given: the card says what they need. */
    function gsrWarning(set) {
      var h = host.rank();
      if (h && h.gsr !== null) return null;
      var need = [];
      set.armour.forEach(function (a) {
        var p = a[1] ? host.piece(a[0], a[1]) : null;
        if (p && window.ArmorRank.gsrOf(p.craft)) need.push(p.name + ": " + host.rankText(p.craft));
      });
      if (!need.length) return null;
      var n = el("p", "sb-find-note sb-result-gsr", "Needs " + need.join("; ") + ". Set your GSR under Rank to leave out what you cannot make.");
      return n;
    }

    /** Pieces the search shows below their top level, with what the next one needs, and pieces with a material whose
        rank is not known (js/armor-search.js levelNotes). */
    function levelNote(r) {
      var notes = r.engine.levels || {}, lines = [], bands = host.data.index.rank.bands;
      r.set.armour.forEach(function (a) {
        var x = notes[a[0]], p = x && host.piece(a[0], a[1]);
        if (!p) return;
        if (x.why) lines.push(p.name + " Lv " + a[2] + " of " + x.max + ": Lv " + (a[2] + 1) + " needs " + (x.why === "rank"
          ? "materials from " + (bands[x.band - 1] ? bands[x.band - 1][1] : "G Rank")
          : (x.items.join(", ") || "materials") + ", and we don't know the rank for that") + ".");
        if (x.make.length) lines.push(p.name + " is made with " + x.make.join(", ") + ", and we don't know the rank for that.");
      });
      if (!lines.length) return null;
      var ul = el("ul", "sb-result-levels");
      lines.forEach(function (t) { ul.appendChild(el("li", null, t)); });
      return ul;
    }

    function resultCard(r) {
      var c = r.calc, i = r.rank;
      var missing = r.engine.missing || [];
      var card = el("article", "sb-result" + (missing.length ? " is-partial" : ""));
      card.setAttribute("data-index", String(i));
      card.setAttribute("data-set", Calc.encode(r.set));
      var head = el("header", "sb-result-head");
      head.appendChild(el("span", "sb-result-rank", "#" + (i + 1)));
      var def = el("strong", "sb-result-def", "Def " + c.defence.total);
      def.setAttribute("data-defence", String(c.defence.total));
      head.appendChild(def);
      head.appendChild(el("span", "sb-result-free", r.free + " free slot" + (r.free === 1 ? "" : "s")));
      // the set's own skill limit and Zenith sources, as the Your set tab counts them (a Hiden cuff's Tech skill apart)
      var lim = el("span", "sb-result-limit", "Skills " + c.limit.shownCount + "/" + c.limit.shownLimit +
        (c.zenithSources ? " · Zenith " + c.zenith.length + " from " + c.zenithSources + "/" + ROOM.sources + " sources" : ""));
      lim.title = "Active skills " + c.limit.shownCount + " of the set's limit " + c.limit.shownLimit +
        (c.limit.hidenTech ? " (plus the Hiden cuff's Tech skill)" : "") + "; Zenith skills are outside it, one level per source";
      head.appendChild(lim);
      if (missing.length) {
        var miss = el("span", "sb-result-miss", "Misses " + skillNames(missing).join(", "));
        head.appendChild(miss);
      } else head.appendChild(el("span", "sb-result-all", "All " + asked().length + " skills"));
      var res = el("span", "sb-result-res");
      RES_ORDER.forEach(function (k) {
        var v = c.res[k];
        var s = el("span", "sb-res is-" + k + (v < 0 ? " is-neg" : ""), RES_NAMES[k].charAt(0) + " " + signed(v));
        s.title = RES_NAMES[k] + " " + signed(v);
        res.appendChild(s);
      });
      head.appendChild(res);
      card.appendChild(head);

      var ul = el("ul", "sb-result-pieces");
      var cls = r.set.weapon[0];
      var anyName = (cls >= 0 ? "Any " + className(cls) : "Any weapon") + " with " + f.askedSlots + " slot" + (f.askedSlots === 1 ? "" : "s");
      var anyTip = "Any weapon with " + f.askedSlots + " decoration slot" + (f.askedSlots === 1 ? "" : "s") + " (Filters: Weapon slots): put these decorations in yours";
      if (c.weapon && c.weapon.any) ul.appendChild(pieceLine({ icon: host.weaponIcon(cls, null), slot: "Weapon", name: anyName, tip: anyTip,
                                                             decos: r.set.weapon[3] }));
      else if (c.weapon) ul.appendChild(pieceLine({ icon: host.weaponIcon(cls, c.weapon), slot: "Weapon", name: c.weapon.name,
                                               rarity: c.weapon.rarity, decos: r.set.weapon[3] }));
      else if (f.askedSlots) ul.appendChild(pieceLine({ icon: host.weaponIcon(cls, null), slot: "Weapon", name: anyName, tip: anyTip + " (none needed)", decos: [] }));
      else if (cls >= 0) ul.appendChild(pieceLine({ icon: host.weaponIcon(cls, null), slot: "Weapon", name: "Any " + className(cls),
                                                    tip: "Any weapon of the class: its slots are not used", decos: [] }));
      c.pieces.forEach(function (p, k) {
        var a = r.set.armour[k];
        if (p.piece) {
          ul.appendChild(pieceLine({ icon: host.pieceIcon(a[0], p.piece), slot: SLOT_NAMES[a[0]], name: p.piece.name, level: p.level,
                                     rarity: p.piece.rarity, decos: a[3], slotKey: a[0], id: a[1], kept: f.fixed[a[0]] === a[1] }));
        } else ul.appendChild(pieceLine({ icon: host.pieceIcon(a[0], null), slot: SLOT_NAMES[a[0]], name: "empty", decos: [] }));
      });
      if (r.set.cuffs.length) {
        ul.appendChild(pieceLine({ icon: host.itemIcon(r.set.cuffs[0]), slot: "Cuffs", name: r.set.cuffs.map(function (id) {
          var d = host.data.items[id]; return d ? d.name : "#" + id; }).join(", "), decos: [], cuffs: r.set.cuffs,
          kept: r.set.cuffs.some(function (id) { return f.cuffs.indexOf(id) !== -1; }) }));
      }
      card.appendChild(ul);
      var gsrNote = gsrWarning(r.set);
      if (gsrNote) card.appendChild(gsrNote);
      var lvNote = levelNote(r);
      if (lvNote) card.appendChild(lvNote);

      var bars = el("ul", "sb-result-bars");
      asked().forEach(function (w) {
        var ok = met(c, w);
        var pts = pointsOf(c, w.tree);
        var li = el("li", "sb-rbar " + (ok ? "is-met" : "is-unmet"));
        li.setAttribute("data-skill", w.skill);
        var top = el("div", "sb-rbar-top");
        top.appendChild(el("span", "sb-rbar-name", (ok ? "✓ " : "✗ ") + nameOf(w.skill)));
        top.appendChild(el("span", "sb-rbar-pts", pts + " / " + w.points));
        li.appendChild(top);
        var bar = el("div", "sb-bar");
        bar.setAttribute("aria-hidden", "true");
        var fill = el("span", "sb-bar-fill");
        fill.style.left = "0";
        fill.style.width = Math.max(0, Math.min(100, pts / w.points * 100)).toFixed(1) + "%";
        bar.appendChild(fill);
        li.appendChild(bar);
        bars.appendChild(li);
      });
      card.appendChild(bars);

      var skills = el("div", "sb-result-skills");
      c.active.forEach(function (s) {
        if (s.dropped || (s.tree && wantedTree(s.tree) && s.from === "points" && !s.negative)) return;
        if (s.negative) skills.appendChild(el("span", "sb-d is-down", s.name));
        else if (s.works) skills.appendChild(el("span", "sb-d is-pts", s.name));
      });
      var dropped = c.active.filter(function (s) { return s.dropped; }).length;
      if (dropped) skills.appendChild(el("span", "sb-d is-down", dropped + " over the limit"));
      if (skills.firstChild) {
        var sk = el("div", "sb-result-extra");
        sk.appendChild(el("span", "sb-filter-label", "Also"));
        sk.appendChild(skills);
        card.appendChild(sk);
      }

      var actions = el("div", "sb-result-actions");
      var load = el("button", "btn btn-primary btn-small sb-result-load", "Load into builder");
      load.type = "button";
      load.setAttribute("data-focus", "find|load|" + i);
      load.addEventListener("click", function () { loadResult(r.set, "Loaded set #" + (i + 1) + " from Find sets into the builder."); });
      actions.appendChild(load);
      var on = f.compare.indexOf(i) !== -1;
      var cmp = el("button", "ghost-btn small sb-result-compare", on ? "Comparing" : "Compare");
      cmp.type = "button";
      cmp.setAttribute("aria-pressed", on ? "true" : "false");
      cmp.setAttribute("data-focus", "find|compare|" + i);
      cmp.disabled = !on && f.compare.length >= MAX_COMPARE;
      if (cmp.disabled) cmp.title = "Compare up to " + MAX_COMPARE + " sets";
      cmp.setAttribute("aria-haspopup", "dialog");
      cmp.addEventListener("click", function () {
        if (on) f.compare = f.compare.filter(function (x) { return x !== i; });
        else f.compare.push(i);
        render();
        if (!on) openCompare();
      });
      actions.appendChild(cmp);
      if (!missing.length) {
        var more = el("button", "ghost-btn small sb-result-more", "More skills that fit");
        more.type = "button";
        more.title = "Skills the free slots and cuff room of this set can still add, with every skill you want kept";
        more.setAttribute("data-focus", "find|moreskills|" + i);
        more.setAttribute("aria-haspopup", "dialog");
        more.addEventListener("click", function () { openMore(r); });
        actions.appendChild(more);
      }
      card.appendChild(actions);
      return card;
    }

    // ---- more skills that fit one set (Athena's "additional skills"; js/armor-search.js moreSkills) ----------

    var moreModal = null, moreSeq = 0, afterMore = null;
    function helper() {
      if (!f.helper) {
        f.helper = new Worker(WORKER_URL);
        f.helper.onmessage = function (e) { var m = e.data || {}; if (m.type === "more" && m.id === moreSeq) showMore(m.result); };
      }
      return f.helper;
    }
    function openMore(r) {
      // a set loaded from it waits for the window to close: closing goes back over its history entry, and the
      // builder writes the loaded set to the address (js/modal.js onClose)
      if (!moreModal) moreModal = window.HvModal.create({ id: "sb-more-modal", title: "More skills that fit", wide: true, onClose: function () {
        var then = afterMore; afterMore = null; if (then) then();
      } });
      moreModal.body.textContent = "";
      moreModal.body.appendChild(el("p", "note-text", "Set #" + (r.rank + 1) + ": skills its free slots" + (r.free ? " (" + r.free + ")" : "") +
        " and free cuff room can still add, each on its own, with all " + asked().length + " of your skills kept. Checking every skill tree..."));
      moreModal.open();
      f.moreFor = r;
      try {
        helper().postMessage({ type: "more", id: ++moreSeq, query: f.askedQuery, set: r.set });
      } catch (e) { showMore({ skills: [], error: e.message }); }
    }
    function showMore(res) {
      if (!moreModal || !f.moreFor) return;
      var r = f.moreFor, body = moreModal.body;
      body.textContent = "";
      if (res.error) { body.appendChild(el("p", "form-alert", "Could not check: " + res.error + ".")); return; }
      body.appendChild(el("p", "note-text", res.skills.length
        ? "Set #" + (r.rank + 1) + " can also have one of these " + res.skills.length + " skills, with all " + asked().length +
          " of yours kept (cheapest first: decorations in its free slots, or a cuff in its free cuff room). Load with one to put it in the builder."
        : "Set #" + (r.rank + 1) + " has no room for another skill: its free slots and cuff room add none without losing one of yours."));
      var list = el("ul", "sb-more-list");
      list.id = "sb-more-list";
      res.skills.forEach(function (x) {
        var li = el("li", "sb-more-item");
        li.setAttribute("data-skill", x.skill);
        li.appendChild(el("strong", "sb-more-name", x.name));
        var what = x.decos.concat(x.cuffs).map(function (id) { var d = host.data.items[id]; return d ? d.name : "#" + id; });
        li.appendChild(el("span", "sb-more-what", " + " + what.join(", ") + (x.slots ? " (" + x.slots + " slot" + (x.slots === 1 ? "" : "s") + ")" : " (cuff)")));
        var use = el("button", "ghost-btn small", "Load with it");
        use.type = "button";
        use.addEventListener("click", function () {
          afterMore = function () { loadResult(x.set, "Loaded set #" + (r.rank + 1) + " with " + x.name + " from Find sets into the builder."); };
          moreModal.close();
        });
        li.appendChild(use);
        list.appendChild(li);
      });
      body.appendChild(list);
    }

    /** Loads a result's set into the builder. Decorations for "any weapon" stay in the set and count there; the weapon
        card shows them until a weapon is picked (js/set-builder.js anyWeaponSlots). */
    function loadResult(set, note) {
      host.loadSet(set, note + (!set.weapon[1] && set.weapon[3].length
        ? " Choose your weapon next: its decorations are ready on the weapon card." : ""));
    }

    function rarityClass(rarity) {
      return rarity ? " rc-" + host.colourOf(rarity) : "";
    }

    /** A piece of a result card: icon, slot, name in its rarity colour, level, decorations, and for armour the
        quick actions "keep it in every search" and "leave it out". */
    function pieceLine(o) {
      var li = el("li", o.kept ? "is-kept" : null);
      var img = el("img", "sb-icon sb-result-icon");
      img.alt = "";
      img.src = o.icon;
      li.appendChild(img);
      li.appendChild(el("span", "sb-result-slot", o.slot));
      var what = el("span", "sb-result-what");
      what.appendChild(el("span", "sb-result-name" + rarityClass(o.rarity), o.name));
      if (o.level) what.appendChild(el("span", "sb-result-lv", " Lv " + o.level));
      what.title = o.tip || o.name + (o.level ? " Lv " + o.level : "");
      li.appendChild(what);
      if (o.slotKey) {
        var acts = el("span", "sb-piece-acts");
        if (!o.kept) {
          var keep = el("button", "sb-piece-act", "Keep");
          keep.type = "button";
          keep.title = "Keep " + o.name + " in every set and search again";
          keep.setAttribute("aria-label", keep.title);
          keep.setAttribute("data-focus", "find|pin|" + o.slotKey + "|" + o.id);
          keep.addEventListener("click", function () { keepPiece(o.slotKey, o.id); });
          acts.appendChild(keep);
        } else acts.appendChild(el("span", "sb-piece-kept", "Kept"));
        var out = el("button", "sb-piece-act is-out", "×");
        out.type = "button";
        out.title = "Leave " + o.name + " out and search again";
        out.setAttribute("aria-label", out.title);
        out.setAttribute("data-focus", "find|out|" + o.slotKey + "|" + o.id);
        out.addEventListener("click", function () { excludeKey(o.slotKey + ":" + o.id, o.name); });
        acts.appendChild(out);
        li.appendChild(acts);
      }
      var items = o.decos || [];
      if (items.length) {
        var decos = el("span", "sb-result-decos");
        items.forEach(function (id) {
          var d = host.data.items[id];
          var nm = d ? d.name : "#" + id;
          var b = el("button", "sb-deco", nm);
          b.type = "button";
          b.title = "Leave " + nm + " out and search again";
          b.setAttribute("aria-label", b.title);
          b.addEventListener("click", function () { excludeKey("item:" + id, nm); });
          decos.appendChild(b);
        });
        li.appendChild(decos);
      }
      return li;
    }

    /** Over the results while sets are picked to compare: how many, open the table, clear. */
    function compareBar() {
      var bar = el("div", "sb-compare-bar");
      bar.appendChild(el("span", null, "Comparing " + f.compare.map(function (i) { return "#" + (i + 1); }).join(", ") + " with your builder set"));
      var open = el("button", "ghost-btn small", "Open compare");
      open.type = "button";
      open.id = "sb-compare-open";
      open.setAttribute("data-focus", "find|compare-open");
      open.setAttribute("aria-haspopup", "dialog");
      open.addEventListener("click", openCompare);
      bar.appendChild(open);
      var clear = el("button", "ghost-btn small", "Clear");
      clear.type = "button";
      clear.setAttribute("data-focus", "find|compare-clear");
      clear.addEventListener("click", function () { f.compare = []; render(); });
      bar.appendChild(clear);
      return bar;
    }

    /** The compare table in a modal (js/modal.js); it follows the picks while open. */
    var cmpModal = null;
    function openCompare() {
      if (!f.compare.length) return;
      if (!cmpModal) cmpModal = window.HvModal.create({ id: "sb-compare-modal", title: "Compare sets", wide: true });
      fillCompare();
      cmpModal.open();
    }

    function fillCompare() {
      cmpModal.body.textContent = "";
      if (!f.compare.length || !f.shown) { cmpModal.body.appendChild(UI.note("No set picked to compare.")); return; }
      cmpModal.body.appendChild(el("p", "note-text", "Your builder set and the sets picked, side by side. ✓ = active, – = not there."));
      cmpModal.body.appendChild(compareTable());
    }

    /** The builder's set and the sets picked to compare, side by side: stats, wanted skills, other skills. */
    function compareTable() {
      var cols = [{ name: "Your builder set", calc: host.compute(host.getSet()) }].concat(f.compare.map(function (i) {
        return { name: "#" + (i + 1), calc: f.shown[i].calc };
      }));
      var wrap = el("div", "sb-table-wrap sb-compare-wrap");
      var table = el("table", "data-table sb-compare");
      table.id = "sb-compare";
      table.setAttribute("data-nosort", "");
      var thead = el("thead");
      var tr = el("tr");
      tr.appendChild(el("th", null, ""));
      cols.forEach(function (c) { tr.appendChild(el("th", "num", c.name)); });
      thead.appendChild(tr);
      table.appendChild(thead);
      var tbody = el("tbody");
      function row(label, cells, cls) {
        var r = el("tr", cls || null);
        r.appendChild(el("th", null, label));
        cells.forEach(function (v) { r.appendChild(el("td", "num", v)); });
        tbody.appendChild(r);
      }
      row("Defence", cols.map(function (c) { return String(c.calc.defence.total); }));
      RES_ORDER.forEach(function (k) { row(RES_NAMES[k], cols.map(function (c) { return signed(c.calc.res[k]); })); });
      row("Free slots", cols.map(function (c) { return String(freeSlots(c.calc)); }));
      asked().forEach(function (w) {
        row(nameOf(w.skill), cols.map(function (c) { return met(c.calc, w) ? "✓" : "–"; }), "is-wanted");
      });
      var names = {};
      var order = [];
      cols.forEach(function (c) {
        c.calc.active.forEach(function (s) {
          if (s.dropped || names[s.skill]) return;
          if (asked().some(function (w) { return w.skill === s.skill; })) return;
          names[s.skill] = s.name;
          order.push(s.skill);
        });
      });
      order.forEach(function (sk) {
        row(names[sk], cols.map(function (c) {
          var s = c.calc.active.filter(function (x) { return x.skill === sk && !x.dropped; })[0];
          return s ? (s.works ? "✓" : "no effect") : "–";
        }));
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
      return wrap;
    }

    // ---- render ----------------------------------------------------------------------------------------------

    function renderProgress() {
      var box = document.getElementById("sb-find-progress");
      if (!box) return;
      box.textContent = "";
      if (f.again && !f.running) {
        box.appendChild(el("span", "sb-progress-text", "Your skills changed: searching again with the new list."));
        return;
      }
      if (!f.running) return;
      var g = f.progress || {};
      var p = el("progress");
      // only counts the engine knows exactly: a share of the walk is no estimate of the time (the first branches take
      // most of it), so the bar moves only while the sets the skill limit refused are checked (M of N)
      var last = g.phase === "refused" && g.refusedTotal > 0;
      if (last) { p.max = g.refusedTotal; p.value = Math.min(g.refusedDone || 0, g.refusedTotal); }
      box.appendChild(p);
      var n = function (x) { return (x || 0).toLocaleString("en-US"); };
      var text = !g.total ? "Loading the game data and starting the search"
        : (f.stopping ? "Stopping: " : last ? "Checking decorations for " + n(g.refusedTotal) + " set" + (g.refusedTotal === 1 ? "" : "s") +
           " the skill limit refused at first: " + n(g.refusedDone) + " done; " : "Searching every set: ") +
          n(g.found) + " matching set" + (g.found === 1 ? "" : "s") + " found so far" +
          (g.checked ? ", " + n(g.checked) + " set" + (g.checked === 1 ? "" : "s") + " checked" : "") +
          // a wider defence round (the best sets first, then wider until the list is full)
          (g.band > 1 ? ", round " + g.band : "") + ", " +
          Math.round((g.ms || 0) / 1000) + " s" +
          (g.relaxed ? ". Nothing has every skill: now trying without " + (g.without ? nameOf(g.without) : "one") + " (" + g.pass + " of " + g.passes + ")" : "") +
          ". It takes as long as it needs; Stop shows the best found so far.";
      box.appendChild(el("span", "sb-progress-text", text));
    }

    /** Draws the results panel again (the sets so far), keeping the focus there. */
    function renderResults() {
      var old = document.getElementById("sb-find-results");
      if (!old) { render(); return; }
      var focus = document.activeElement && old.contains(document.activeElement) && document.activeElement.getAttribute("data-focus");
      var fresh = resultsPanel();
      old.parentNode.replaceChild(fresh, old);
      if (focus) {
        var again = fresh.querySelector('[data-focus="' + focus + '"]');
        if (again && !again.disabled) again.focus({ preventScroll: true });
      }
      if (cmpModal && cmpModal.isOpen()) fillCompare();
    }

    function render() {
      var box = host.box;
      var focus = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-focus");
      var sel = null;
      try { if (focus && typeof document.activeElement.selectionStart === "number") sel = [document.activeElement.selectionStart, document.activeElement.selectionEnd]; } catch (e) { sel = null; }
      // the skill grid keeps its scroll across a re-render
      var oldGrid = document.getElementById("sb-find-trees");
      var scroll = oldGrid ? oldGrid.scrollTop : 0;
      box.textContent = "";
      box.appendChild(searchPanel());
      box.appendChild(pickerPanel());
      box.appendChild(resultsPanel());
      renderCats();
      renderTrees();
      renderProgress();
      var grid = document.getElementById("sb-find-trees");
      if (grid && scroll) grid.scrollTop = scroll;
      if (focus) {
        var again = box.querySelector('[data-focus="' + focus + '"]');
        if (again && !again.disabled) {
          again.focus({ preventScroll: true });
          if (sel && again.setSelectionRange) try { again.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not text */ }
        }
      }
      if (cmpModal && cmpModal.isOpen()) fillCompare();
      if (f.engine === null) checkEngine().then(function () { if (f.engine === false) render(); });
    }

    /** A character was loaded (the builder has already filled the shared rank from it). */
    function characterChanged() { }

    return { render: render, characterChanged: characterChanged, query: query, quick: quick };
  }

  window.SetBuilderFind = { create: create, shortLabels: shortLabels };
})();
