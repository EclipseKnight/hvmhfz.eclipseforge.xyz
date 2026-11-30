/* Hunting Road rules, in the browser. A port of the Go package road (Erupe, cmd/rengoku-build/road:
   edits.go Apply and copyFrom, rules.go Check, ParseEdits/ParseProblem). The API checks the same rules
   (road/RoadRules.java), so rule names, messages and the order of the problems must stay the same as in
   the Go code; dev/check-road-rules.js runs this file against the Go golden outputs.

   Not here: the rule "too-big", which needs the encoded file size. Only the API (POST /api/road/check)
   can say it.

   No game data is in this file. The base Road and the policy come from GET /api/road/pool. The monster
   names below are Erupe's own table (common/mhfmon, MIT), not taken from the client. The monster forms,
   level rows and Road points come from data/road-monster-levels.json (a copy of hvmhfz_re
   data/road_monster_levels.json, part 318; dev/check-road-forms.js keeps the copy equal): the page loads it
   and hands it to setMonsterData; under Node it is read from the site's data folder.

   Monsters: any of the 176 the game knows (ids 1 to 176) may go on the Road; the owner chose all 176 on
   2026-10-28. "extra" below is the set of ids allowed besides the base's ({id: true}); checkEdits uses
   all 176 unless told otherwise, as rengoku-build does without -allow-monsters. Duremudira (132, 145, 167) is
   refused by the policy check instead (ARENA_ONLY_MONSTERS, rule "not-allowed"), like the API.

   "edits" are a player's Road: only the fields that differ from the base (see edits.go). "base" and
   "road" are whole Roads as `rengoku-build decode` prints them: {modes: [{floors: [...], tables: [[...]]}]}.

   The policy (pool.policy, rule "not-allowed") says what players may change. Every key is optional and
   a missing key means the default below, which is the contract's default:
     modes           [0]                                    modes players may edit
     floorFields     ["table"]                              floor fields: table, loop, points, points2, bonus
     entryFields     ["monster","monster2","weight","forced","zenith","level","form","form2"]
                                                            entry fields: also unk04, unk0c, unk14, flags
     floorCount      false                                  may change a mode's floor count
     modeCount       false                                  may change the mode count
     maxAddedEntries 64                                     entries added over the base, all tables together
     maxWeight       1000                                   a weight may be 0 to this
     maxPoints       4                                      a floor's points multipliers may be up to this
                                                            (the crash rule allows 100; the base uses 0.5 to 4,
                                                            and a higher cap would let one vote inflate
                                                            everyone's Road points)
*/
(function (root) {
  "use strict";

  var FLAG_FORCED = 2;
  var FLAG_LOCKED = 8;
  var FLAG_PARTY = 4;
  // +0x04 (first monster) and +0x0c (second monster) are the monster's quest slot variant, its form (Go
  // forms.go): 10 the G form every normal Road entry uses, 16 Zenith (the client tests it with 0x10), 11 Musou.
  var VARIANT_NORMAL = 10;
  var VARIANT_MUSOU = 11;
  var VARIANT_ZENITH = 16;
  // The forms an edit may ask for ("form", "form2") and their variant.
  var FORMS = { normal: VARIANT_NORMAL, zenith: VARIANT_ZENITH, musou: VARIANT_MUSOU };
  var MIN_MONSTERS = 3;
  var MAX_POINTS = 100;
  // Duremudira (1st 132, 2nd 145, Musou 167) works in its own arena only: on a Road floor Musou Duremudira
  // spawned outside the arena, gave 0 points and the game crashed (bug report 13). Refused as a product rule
  // (policyProblems, as the API's PolicyRules), not a crash rule, so the Go golden outputs stay as they are.
  var ARENA_ONLY_MONSTERS = [132, 145, 167];

  // Erupe common/mhfmon Monsters at 05fb945, index = monster id (0 is no monster). Keep the names the
  // same as there: the API and the game server tool use that table.
  var MONSTER_NAMES = [
    "Mon0", "Rathian", "Fatalis", "Kelbi", "Mosswine", "Bullfango", "Yian Kut-Ku", "Lao-Shan Lung",
    "Cephadrome", "Felyne", "Veggie Elder", "Rathalos", "Aptonoth", "Genprey", "Diablos", "Khezu",
    "Velociprey", "Gravios", "Mon18", "Vespoid", "Gypceros", "Plesioth", "Basarios", "Melynx", "Hornetaur",
    "Apceros", "Monoblos", "Velocidrome", "Gendrome", "Mon29", "Ioprey", "Iodrome", "Mon32", "Kirin",
    "Cephalos", "Giaprey", "Crimson Fatalis", "Pink Rathian", "Blue Yian Kut-Ku", "Purple Gypceros",
    "Yian Garuga", "Silver Rathalos", "Gold Rathian", "Black Diablos", "White Monoblos", "Red Khezu",
    "Green Plesioth", "Black Gravios", "Daimyo Hermitaur", "Azure Rathalos", "Ashen Lao-Shan Lung",
    "Blangonga", "Congalala", "Rajang", "Kushala Daora", "Shen Gaoren", "Great Thunderbug", "Shakalaka",
    "Yama Tsukami", "Chameleos", "Rusted Kushala Daora", "Blango", "Conga", "Remobra", "Lunastra", "Teostra",
    "Hermitaur", "Shogun Ceanataur", "Bulldrome", "Anteka", "Popo", "White Fatalis", "Mon72", "Ceanataur",
    "Hypnocatrice", "Lavasioth", "Tigrex", "Akantor", "Breeding Season Hypnocatrice", "Lavasioth Subspecies",
    "Espinas", "Flaming Espinas", "Silver Hypnocatrice", "Akura Vashimu", "Akura Jebia", "Berukyurosu",
    "Mon86", "Mon87", "Mon88", "Pariapuria", "Espinas Rare Species", "Kamu Orugaron", "Nono Orugaron",
    "Raviente", "Dyuragaua", "Doragyurosu", "Gurenzeburu", "Burukku", "Erupe", "Rukodiora",
    "Unknown (Black Flying Wyvern)", "Gogomoa", "Kokomoa", "Taikun Zamuza", "Abiorugu", "Kuarusepusu",
    "Odibatorasu", "Disufiroa", "Rebidiora", "Anorupatisu", "Hyujikiki", "Midogaron", "Giaorugu", "Mi Ru",
    "Farunokku", "Pokaradon", "Shantien", "Pokara", "Mon118", "Goruganosu", "Aruganosu", "Baruragaru",
    "Zerureusu", "Gougarf", "Uruki", "Forokururu", "Meraginasu", "Diorekkusu", "Garuba Daora", "Inagami",
    "Varusaburosu", "Poborubarumu", "1st Block Duremudira", "Mon133", "Mon134", "Mon135", "Mon136", "Mon137",
    "Mon138", "Gureadomosu", "Harudomerugu", "Toridcless", "Gasurabazura", "Kusubami", "Yama Kurai",
    "2nd Block Duremudira", "Zinogre", "Deviljho", "Brachydios", "Berserk Raviente", "Toa Tesukatora",
    "Barioth", "Uragaan", "Stygian Zinogre", "Guanzorumu", "Savage Deviljho", "Mon156", "Egyurasu", "Voljang",
    "Nargacuga", "Keoaruboru", "Zenaserisu", "Gore Magala", "Blinking Nargacuga", "Shagaru Magala", "Amatsu",
    "Eruzerion", "Arrogant Duremudira", "Mon168", "Seregios", "Bogabadorumu", "Mon171",
    "Bombardier Bogabadorumu", "Costumed Uruki", "Sparkling Zerureusu", "Rappy", "King Shakalaka"
  ];
  var KNOWN_MONSTERS = MONSTER_NAMES.length - 1; // 176

  // What the pages show (the Road builder, road-data.html): the field guide's name (data/monsters/index.json,
  // the English client's own word where it has one) where Erupe's differs. Display only: the rules, their
  // messages and dev/check-road-rules.js keep MONSTER_NAMES. dev/check-wiki-names.py keeps this table equal
  // to the guide. Gougarf (123) and Costumed Uruki (173) keep Erupe's name: the guide has no single page for them.
  var GUIDE_NAMES = {
    75: "Volganos", 79: "Red Volganos", 81: "Orange Espinas", 90: "White Espinas", 100: "Unknown",
    132: "Duremudira (1st)", 145: "Duremudira (2nd)", 155: "Musou Deviljho", 163: "Musou Nargacuga",
    166: "Elzelion", 167: "Duremudira (Musou)", 172: "Musou Bogabadorumu", 174: "Musou Zerureusu"
  };

  function displayName(id) {
    return GUIDE_NAMES[id] || MONSTER_NAMES[id];
  }

  // An entry's monster as the pages show it: "Zenith <name>" when the entry is the Zenith form.
  function entryName(id, zenith) {
    return (zenith ? "Zenith " : "") + displayName(id);
  }

  // Ids 1 to KNOWN_MONSTERS, as extra: every monster the game knows (Go road.AllMonsters).
  function allMonsters() {
    var ids = {};
    for (var id = 1; id <= KNOWN_MONSTERS; id++) ids[id] = true;
    return ids;
  }

  var RULES = {
    tableIndex: "table-index", fewMonsters: "few-monsters", noLoop: "no-loop", forcedTwice: "forced-twice",
    unknownMonster: "unknown-monster", copiedFields: "copied-fields", form: "form", level: "level",
    tooBig: "too-big", mode1Missing: "mode1-missing", badEdit: "bad-edit", notAllowed: "not-allowed"
  };

  var DEFAULT_POLICY = {
    modes: [0],
    floorFields: ["table"],
    entryFields: ["monster", "monster2", "weight", "forced", "zenith", "level", "form", "form2"],
    floorCount: false,
    modeCount: false,
    maxAddedEntries: 64,
    maxWeight: 1000,
    maxPoints: 4
  };

  function problem(rule, mode, floor, table, entry, message) {
    return { rule: rule, mode: mode, floor: floor, table: table, entry: entry, message: message };
  }

  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  /* ---------- parsing (Go ParseEdits, ParseProblem) ---------- */

  // The JSON types of the edits format, as Go's decoder sees them.
  var SCHEMA = {
    edits: { format: "int", modeCount: "int", modes: ["mode"] },
    mode: { mode: "int", floorCount: "int", floors: ["floor"], entries: ["entry"] },
    floor: { floor: "int", table: "u32", loop: "u32", points: "f32", points2: "f32", bonus: "u32" },
    entry: { table: "int", entry: "int", monster: "u32", monster2: "u32", weight: "u32", forced: "bool",
             level: "u32", unk04: "u32", unk0c: "u32", unk14: "i32", flags: "u32", zenith: "bool",
             form: "string", form2: "string" }
  };

  function isObject(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }

  function validNumber(type, v) {
    if (typeof v !== "number" || !isFinite(v)) return false;
    if (type === "f32") return true;
    if (!Number.isInteger(v)) return false;
    if (type === "u32") return v >= 0 && v <= 4294967295;
    if (type === "i32") return v >= -2147483648 && v <= 2147483647;
    return Math.abs(v) <= 9007199254740991; // "int"
  }

  // Go matches keys without regard to case, so this does too.
  function keyOf(schema, key) {
    var lower = key.toLowerCase();
    for (var name in schema) {
      if (Object.prototype.hasOwnProperty.call(schema, name) && name.toLowerCase() === lower) return name;
    }
    return null;
  }

  var NOT_VALID = { invalid: true };

  // Reads one object of the schema; returns the cleaned copy (the keys in their canonical spelling),
  // or {unknown: key} / NOT_VALID for the first thing Go's decoder would refuse.
  function readObject(kind, value) {
    if (value === null) value = {}; // Go: null for a struct changes nothing
    if (!isObject(value)) return NOT_VALID;
    var schema = SCHEMA[kind];
    var out = {};
    var keys = Object.keys(value);
    for (var i = 0; i < keys.length; i++) {
      var name = keyOf(schema, keys[i]);
      if (name === null) return { unknown: keys[i] };
      var v = value[keys[i]];
      var type = schema[name];
      if (v === null) continue; // null leaves the field unset
      if (Array.isArray(type)) {
        if (!Array.isArray(v)) return NOT_VALID;
        var list = [];
        for (var j = 0; j < v.length; j++) {
          var item = readObject(type[0], v[j]);
          if (item === NOT_VALID || item.unknown !== undefined) return item;
          list.push(item);
        }
        out[name] = list;
      } else if (type === "bool") {
        if (typeof v !== "boolean") return NOT_VALID;
        out[name] = v;
      } else if (type === "string") {
        if (typeof v !== "string") return NOT_VALID;
        out[name] = v;
      } else {
        if (!validNumber(type, v)) return NOT_VALID;
        out[name] = v;
      }
    }
    return out;
  }

  // The problem for text or an object that is not valid edits (Go ParseProblem). Same wording as the API.
  function parseProblem(unknownKey) {
    var message = unknownKey === undefined
      ? "The Road JSON is not valid."
      : "The Road JSON has an unknown key " + JSON.stringify(unknownKey) + ".";
    return problem(RULES.badEdit, -1, -1, -1, -1, message);
  }

  // value: the edits as text or as a parsed object. Returns {edits} or {problem}.
  function parseEdits(value) {
    if (typeof value === "string") {
      try { value = JSON.parse(value); } catch (error) { return { problem: parseProblem() }; }
    }
    var edits = readObject("edits", value);
    if (edits === NOT_VALID) return { problem: parseProblem() };
    if (edits.unknown !== undefined) return { problem: parseProblem(edits.unknown) };
    if (edits.format !== undefined && edits.format !== 0 && edits.format !== 1) return { problem: parseProblem() };
    return { edits: edits };
  }

  /* ---------- Apply and copyFrom (Go edits.go) ---------- */

  function sameFlags(flags) { return (flags & ~FLAG_FORCED) >>> 0; }

  // The base entry a new monster's level and other fields are copied from: the same pair in the same
  // table, else in the same mode at the slot's level, else anywhere in the same mode, else in any mode.
  // A pair the base never uses with a monster from extra copies from the same table: a drawn entry (a
  // monster and weight above 0) at the slot's level and with a second monster or not, as the pair, else
  // the table's first drawn entry; else the same from the mode's other tables. Only entries whose variants
  // the pair may have count (a Zenith table gives a non-Zenith monster nothing; with no second monster
  // +0x0c must be 0). Weight-0 fillers (a forced monster 71 starts some live tables) are skipped. The
  // table's own fields fit the floors that use it, and they pass copied-fields and form.
  function copyFrom(base, extra, mode, table, monster, monster2, level) {
    function same(e) { return e.monster === monster && e.monster2 === monster2; }
    if (mode < base.modes.length && table < base.modes[mode].tables.length) {
      var own = base.modes[mode].tables[table];
      for (var i = 0; i < own.length; i++) if (same(own[i])) return own[i];
    }
    var modes = [mode];
    for (var m = 0; m < base.modes.length; m++) if (m !== mode) modes.push(m);
    for (var k = 0; k < modes.length; k++) {
      var index = modes[k];
      if (index >= base.modes.length) continue;
      var first = null;
      var tables = base.modes[index].tables;
      for (var t = 0; t < tables.length; t++) {
        for (var j = 0; j < tables[t].length; j++) {
          var e = tables[t][j];
          if (!same(e)) continue;
          if (k === 0 && e.level === level) return e;
          if (first === null) first = e;
        }
      }
      if (first !== null) return first;
    }
    var allowed = (monster !== 0 && !!extra && !!extra[monster]) || (monster2 !== 0 && !!extra && !!extra[monster2]);
    if (!allowed || mode >= base.modes.length || table >= base.modes[mode].tables.length) return null;
    function fits(c) {
      if (c.monster === 0 || c.weight === 0 || (monster !== 0 && !variantAllowed(monster, c.unk04))) return false;
      return monster2 === 0 ? c.unk0c === 0 : variantAllowed(monster2, c.unk0c);
    }
    var order = [table];
    for (var o = 0; o < base.modes[mode].tables.length; o++) if (o !== table) order.push(o);
    for (var q = 0; q < order.length; q++) {
      var drawn = null;
      var entries = base.modes[mode].tables[order[q]];
      for (var d = 0; d < entries.length; d++) {
        var c = entries[d];
        if (!fits(c)) continue;
        if (c.level === level && (c.monster2 !== 0) === (monster2 !== 0)) return c;
        if (drawn === null) drawn = c;
      }
      if (drawn !== null) return drawn;
    }
    return null;
  }

  function isZenith(e) { return e.unk04 === VARIANT_ZENITH; }

  // The base entry that gives a monster its Zenith form (zenith true) or its normal form (Go copyForm),
  // searched as copyFrom searches: the same pair in that form in the same table, else in the same mode at
  // the slot's level, else anywhere in the same mode, else in any mode. A Zenith form must be one the base
  // gives that pair. A normal form for a pair the base never uses in it comes from the first drawn normal
  // entry with a second monster or not, as the pair, in the same table, else in the same mode.
  function copyForm(base, mode, table, monster, monster2, level, zenith) {
    function sameForm(e) { return e.monster === monster && e.monster2 === monster2 && isZenith(e) === zenith; }
    if (mode < base.modes.length && table < base.modes[mode].tables.length) {
      var own = base.modes[mode].tables[table];
      for (var i = 0; i < own.length; i++) if (sameForm(own[i])) return own[i];
    }
    var modes = [mode];
    for (var m = 0; m < base.modes.length; m++) if (m !== mode) modes.push(m);
    for (var k = 0; k < modes.length; k++) {
      var index = modes[k];
      if (index >= base.modes.length) continue;
      var first = null;
      var tables = base.modes[index].tables;
      for (var t = 0; t < tables.length; t++) {
        for (var j = 0; j < tables[t].length; j++) {
          var e = tables[t][j];
          if (!sameForm(e)) continue;
          if (k === 0 && e.level === level) return e;
          if (first === null) first = e;
        }
      }
      if (first !== null) return first;
    }
    if (zenith || mode >= base.modes.length) return null;
    function drawnNormal(c) {
      return c.monster !== 0 && c.weight > 0 && !isZenith(c) && (c.monster2 !== 0) === (monster2 !== 0);
    }
    var modeTables = base.modes[mode].tables;
    if (table < modeTables.length) {
      for (var d = 0; d < modeTables[table].length; d++) if (drawnNormal(modeTables[table][d])) return modeTables[table][d];
    }
    for (var u = 0; u < modeTables.length; u++) {
      for (var v = 0; v < modeTables[u].length; v++) if (drawnNormal(modeTables[u][v])) return modeTables[u][v];
    }
    return null;
  }

  // Makes one entry edit; returns why it cannot be made (a form the Road has no entry for), or "".
  function applyEntry(base, extra, mode, table, en, ee) {
    var newPair = (ee.monster !== undefined && ee.monster !== en.monster) ||
      (ee.monster2 !== undefined && ee.monster2 !== en.monster2);
    if (ee.monster !== undefined) en.monster = ee.monster;
    if (ee.monster2 !== undefined) en.monster2 = ee.monster2;
    function copyFields(t) {
      var forced = (en.flags & FLAG_FORCED) >>> 0;
      en.unk04 = t.unk04;
      en.unk0c = t.unk0c;
      en.level = t.level;
      en.unk14 = t.unk14;
      en.flags = ((sameFlags(t.flags)) | forced) >>> 0;
    }
    var given = ee.level !== undefined || ee.unk04 !== undefined || ee.unk0c !== undefined ||
      ee.unk14 !== undefined || ee.flags !== undefined;
    if (newPair && !given) {
      var t = copyFrom(base, extra, mode, table, en.monster, en.monster2, en.level);
      if (t) copyFields(t);
    }
    var why = "";
    if (ee.zenith !== undefined && isZenith(en) !== ee.zenith) {
      var z = copyForm(base, mode, table, en.monster, en.monster2, en.level, ee.zenith);
      if (z) copyFields(z);
      else if (ee.zenith && en.monster2 !== 0 && variantAllowed(en.monster, VARIANT_ZENITH) &&
        variantAllowed(en.monster2, VARIANT_ZENITH)) {
        // A Zenith pair: the base has none to copy, so both variants become 16 and the level the first
        // Zenith level unless it is one already (Go applyEntry).
        en.unk04 = VARIANT_ZENITH;
        en.unk0c = VARIANT_ZENITH;
        if (!zenithLevel(en.level)) en.level = 64;
      } else if (ee.zenith && en.monster2 !== 0 && variantAllowed(en.monster, VARIANT_ZENITH)) {
        why = "the second monster " + en.monster2 + " has no Zenith form on the Road.";
      } else if (ee.zenith) why = "monster " + en.monster + " has no Zenith form on the Road.";
      else why = "monster " + en.monster + " has no normal form on the Road.";
    }
    // "form" and "form2" set the first and the second monster's variant, nothing else (Go applyEntry).
    [ee.form, ee.form2].forEach(function (f, slot) {
      if (f === undefined) return;
      if (!Object.prototype.hasOwnProperty.call(FORMS, f)) {
        if (!why) why = "form \"" + f + "\" is not normal, zenith or musou.";
      } else if (slot === 0) {
        en.unk04 = FORMS[f];
      } else if (en.monster2 === 0) {
        if (!why) why = "form2 needs a second monster.";
      } else {
        en.unk0c = FORMS[f];
      }
    });
    if (ee.level !== undefined) en.level = ee.level;
    if (ee.unk04 !== undefined) en.unk04 = ee.unk04;
    if (ee.unk0c !== undefined) en.unk0c = ee.unk0c;
    if (ee.unk14 !== undefined) en.unk14 = ee.unk14;
    if (ee.flags !== undefined) en.flags = ee.flags;
    if (ee.weight !== undefined) en.weight = ee.weight;
    if (ee.forced !== undefined) {
      if (ee.forced) en.flags = (en.flags | FLAG_FORCED) >>> 0;
      else en.flags = (en.flags & ~FLAG_FORCED) >>> 0;
    }
    return why;
  }

  // The base with the edits made. Edits that point nowhere are reported with the rule "bad-edit" and
  // skipped. edits: as parseEdits returns them; extra: see copyFrom (null for none). Returns {road, problems}.
  function apply(base, edits, extra) {
    var road = clone(base);
    var problems = [];
    function bad(message) { problems.push(problem(RULES.badEdit, -1, -1, -1, -1, message)); }

    (edits.modes || []).forEach(function (me) {
      var mn = me.mode === undefined ? 0 : me.mode;
      if (mn < 0 || mn >= road.modes.length) { bad("Mode " + mn + " does not exist."); return; }
      var mode = road.modes[mn];
      (me.floors || []).forEach(function (fe) {
        var fn = fe.floor === undefined ? 0 : fe.floor;
        if (fn < 1 || fn > mode.floors.length) { bad("Mode " + mn + " has no floor " + fn + "."); return; }
        var f = mode.floors[fn - 1];
        if (fe.table !== undefined) f.table = fe.table;
        if (fe.loop !== undefined) {
          if (fe.loop > 1) { bad("Mode " + mn + " floor " + fn + ": loop must be 0 or 1."); return; }
          f.loop = fe.loop;
        }
        [fe.points, fe.points2].forEach(function (p) {
          if (p !== undefined && !(p > 0 && p <= MAX_POINTS)) {
            bad("Mode " + mn + " floor " + fn + ": points multipliers must be above 0 and at most " + MAX_POINTS + ".");
          }
        });
        if (fe.points !== undefined && fe.points > 0 && fe.points <= MAX_POINTS) f.points = fe.points;
        if (fe.points2 !== undefined && fe.points2 > 0 && fe.points2 <= MAX_POINTS) f.points2 = fe.points2;
        if (fe.bonus !== undefined) f.bonus = fe.bonus;
      });
      (me.entries || []).forEach(function (ee) {
        var tn = ee.table === undefined ? 0 : ee.table;
        var en = ee.entry === undefined ? 0 : ee.entry;
        if (tn < 0 || tn >= mode.tables.length) { bad("Mode " + mn + " has no table " + tn + "."); return; }
        var table = mode.tables[tn];
        if (en < 0 || en > table.length) {
          bad("Mode " + mn + " table " + tn + " has no entry " + en + " (it has " + table.length +
            "; add entries one after another).");
          return;
        }
        if (en === table.length) {
          if (ee.monster === undefined) {
            bad("Mode " + mn + " table " + tn + " entry " + en + ": a new entry needs a monster.");
            return;
          }
          table.push({ monster: 0, unk04: 0, monster2: 0, unk0c: 0, level: 0, unk14: -1, weight: 0, flags: 0 });
        }
        var why = applyEntry(base, extra, mn, tn, table[en], ee);
        if (why) bad("Mode " + mn + " table " + tn + " entry " + en + ": " + why);
      });
      if (me.floorCount !== undefined) {
        if (me.floorCount < 0 || me.floorCount > mode.floors.length) {
          bad("Mode " + mn + ": floor count " + me.floorCount + " must be between 0 and " + mode.floors.length + ".");
        } else {
          mode.floors = mode.floors.slice(0, me.floorCount);
        }
      }
    });
    if (edits.modeCount !== undefined) {
      if (edits.modeCount < 1 || edits.modeCount > road.modes.length) {
        bad("Mode count " + edits.modeCount + " must be between 1 and " + road.modes.length + ".");
      } else {
        road.modes = road.modes.slice(0, edits.modeCount);
      }
    }
    return { road: road, problems: problems };
  }

  /* ---------- Check (Go rules.go) ---------- */

  // What copied-fields compares (Go keyOf): +0x14, the flags but forced, and whether there is a second
  // monster. The variants are the rule "form"'s.
  function fieldKey(e) {
    return [e.unk14, sameFlags(e.flags), e.monster2 !== 0].join(",");
  }

  // The monster ids the base uses (first and second monsters, 0 left out), sorted.
  function monsters(base) {
    var seen = {};
    base.modes.forEach(function (mode) {
      mode.tables.forEach(function (entries) {
        entries.forEach(function (e) {
          if (e.monster !== 0) seen[e.monster] = true;
          if (e.monster2 !== 0) seen[e.monster2] = true;
        });
      });
    });
    return Object.keys(seen).map(Number).sort(function (a, b) { return a - b; });
  }

  /* ---------- forms, levels and points (Go forms.go; hvmhfz_re docs/road-forms.md section 8) ---------- */

  /* The level of an entry (+0x10) is the monster's strength level: the client puts it in place of the
     quest's monster level, and it picks a row of the monster's 84-row stat table in the client's mhfemd.bin
     (levels 0 to 83, MAX_LEVEL). A row the game never filled in plays at the monster's base strength.
     data/road-monster-levels.json "levels" lists each monster's filled rows. A level of 64-67 or 79-82 makes
     the floor a Zenith floor (quest class 9), so the normal and Musou forms leave those out and the Zenith
     form has 64-67 only. The builder offers only these levels; a Road saved before (any level 0 to 83 was
     allowed from 2026-11-05) gets a warning (rule "level"), never a refusal. */

  var MAX_LEVEL = 83;
  var monsterData = null;

  // data: data/road-monster-levels.json, parsed.
  function setMonsterData(data) { monsterData = data; }

  function needData() {
    if (!monsterData) throw new Error("road-rules.js: setMonsterData was not called (data/road-monster-levels.json)");
    return monsterData;
  }

  // Whether monster may have variant on the Road (Go VariantAllowed): 10 for every monster, and a form row
  // with status "offer" (16 for the 20 Zenith species, 11 for 146 and 166). The "test" rows wait for their
  // in-game test.
  function variantAllowed(monster, variant) {
    if (variant === VARIANT_NORMAL) return true;
    return needData().forms.some(function (f) {
      return f.monster === monster && f.variant === variant && f.status === "offer";
    });
  }

  // The forms the builder offers a monster, by name: "normal", then "zenith" and "musou" where allowed.
  function formsFor(monster) {
    return ["normal", "zenith", "musou"].filter(function (name) { return variantAllowed(monster, FORMS[name]); });
  }

  function formName(variant) {
    if (variant === 0) return "plain";
    if (variant === VARIANT_NORMAL) return "normal";
    if (variant === VARIANT_ZENITH) return "Zenith";
    if (variant === VARIANT_MUSOU) return "Musou";
    return "variant " + variant;
  }

  // The name of an entry slot's form for the page ("normal", "zenith", "musou"), or null for another variant.
  function formOf(variant) {
    for (var name in FORMS) if (FORMS[name] === variant) return name;
    return null;
  }

  function zenithLevel(level) { return level >= 64 && level <= 67; }

  // The levels monster may have in the form variant, in order (Go LevelsFor).
  function levelsFor(monster, variant) {
    var d = needData();
    if (variant === VARIANT_ZENITH) {
      for (var i = 0; i < d.forms.length; i++) {
        if (d.forms[i].monster === monster && d.forms[i].variant === VARIANT_ZENITH) return d.forms[i].levels.slice();
      }
      return [];
    }
    return (d.levels[String(monster)] || []).filter(function (l) { return d.zenithClassLevels.indexOf(l) < 0; });
  }

  // "0-26, 31, 36-43" (Go levelRanges).
  function levelRanges(levels) {
    var parts = [];
    for (var i = 0; i < levels.length;) {
      var j = i;
      while (j + 1 < levels.length && levels[j + 1] === levels[j] + 1) j++;
      parts.push(j === i ? String(levels[i]) : levels[i] + "-" + levels[j]);
      i = j + 1;
    }
    return parts.length ? parts.join(", ") : "none";
  }

  function allowedVariants(monster) {
    var parts = ["10 (normal)"];
    [VARIANT_ZENITH, VARIANT_MUSOU].forEach(function (v) {
      if (variantAllowed(monster, v)) parts.push(v + " (" + formName(v) + ")");
    });
    return parts.join(", ");
  }

  // Whether the monster in slot 0 (first) or 1 (second) may have its variant (Go variantOK): variant 0 is
  // also accepted on the first monster of a party entry (flag 4), as the live Road's party entries have it.
  function variantOK(en, slot) {
    if (slot === 0) return variantAllowed(en.monster, en.unk04) || (en.unk04 === 0 && (en.flags & FLAG_PARTY) !== 0);
    return variantAllowed(en.monster2, en.unk0c);
  }

  // Why an entry's variants break the rule "form", or [] (Go formProblems).
  function formProblems(en) {
    var out = [];
    if (en.monster !== 0 && !variantOK(en, 0)) {
      out.push("monster " + en.monster + " cannot have variant " + en.unk04 + " (+0x04); it may have " +
        allowedVariants(en.monster) + ".");
    }
    if (en.monster2 !== 0 && !variantOK(en, 1)) {
      out.push("the second monster " + en.monster2 + " cannot have variant " + en.unk0c + " (+0x0c); it may have " +
        allowedVariants(en.monster2) + ".");
    }
    if (en.monster2 === 0 && en.unk0c !== 0) {
      out.push("+0x0c is " + en.unk0c + " but the entry has no second monster; it must be 0.");
    }
    if (out.length || en.monster === 0 || en.monster2 === 0) return out;
    if ((en.unk04 === VARIANT_ZENITH) !== (en.unk0c === VARIANT_ZENITH)) {
      out.push("a Zenith monster's partner must be Zenith too (monster " + en.monster + " is " + formName(en.unk04) +
        ", monster " + en.monster2 + " is " + formName(en.unk0c) + ").");
    } else if (en.monster === en.monster2 && en.unk04 !== en.unk0c) {
      out.push("monster " + en.monster + " twice must have one form (it is " + formName(en.unk04) + " and " +
        formName(en.unk0c) + ").");
    }
    return out;
  }

  // Why an entry's level is not one of its monsters' levels in their form, or [] (Go levelWarnings).
  function levelWarnings(en) {
    var out = [];
    [[en.monster, en.unk04], [en.monster2, en.unk0c]].forEach(function (pair, slot) {
      var monster = pair[0];
      var variant = pair[1];
      if (monster === 0 || !variantOK(en, slot) || (slot === 1 && monster === en.monster && variant === en.unk04)) return;
      var levels = levelsFor(monster, variant);
      if (levels.indexOf(en.level) < 0) {
        out.push("level " + en.level + " is not one of the levels of monster " + monster + " in the " +
          formName(variant) + " form (" + levelRanges(levels) + ").");
      }
    });
    return out;
  }

  // The levels the builder offers an entry: those of each of its monsters in its form (the first monster's
  // when there is no second one), in order.
  function levelChoices(en) {
    var levels = en.monster ? levelsFor(en.monster, en.unk04 === 0 ? VARIANT_NORMAL : en.unk04) : [];
    if (en.monster2) {
      var second = levelsFor(en.monster2, en.unk0c);
      levels = levels.filter(function (l) { return second.indexOf(l) >= 0; });
    }
    return levels;
  }

  // The Road points a kill of monster gives at level (client 0x101cec30, mhfdat's Road points table):
  // {base, row}. base is the table's value (a kill scores max(1, base x the floor's points multiplier x
  // 0.05)); 0 when the monster has no row, or its column is empty, so a kill scores 1. The column: 0, or for
  // a monster with flag 4 (the Zenith species, White Fatalis, the Shakalakas) at level 64-67, the tier
  // (level - 64) plus flag bits 0 and 1.
  function pointsFor(monster, level) {
    var row = needData().points[String(monster)];
    if (!row) return { base: 0, row: false };
    var column = 0;
    if ((row.flags & 4) !== 0 && zenithLevel(level)) column = (level - 64) + (row.flags & 1) + ((row.flags >> 1) & 1);
    return { base: row.points[column] || 0, row: true };
  }

  // The level warnings (rule "level") of road (Go Warnings): never a refusal.
  function warnings(base, road, extra) {
    var known = {};
    monsters(base).forEach(function (id) { known[id] = true; });
    Object.keys(extra || {}).forEach(function (id) { if (extra[id]) known[id] = true; });
    var out = [];
    road.modes.forEach(function (mode, m) {
      mode.tables.forEach(function (entries, t) {
        entries.forEach(function (en, e) {
          if ((en.monster !== 0 && !known[en.monster]) || (en.monster2 !== 0 && !known[en.monster2]) || en.level > MAX_LEVEL) return;
          levelWarnings(en).forEach(function (why) {
            out.push(problem(RULES.level, m, -1, t, e, "Mode " + m + " table " + t + " entry " + e + ": " + why));
          });
        });
      });
    });
    return out;
  }

  // Every crash rule road breaks except too-big, base being the live file. extra: the monster ids
  // allowed besides the base's ({id: true}, null for none).
  function check(base, road, extra) {
    var problems = [];
    function add(rule, mode, floor, table, entry, message) {
      problems.push(problem(rule, mode, floor, table, entry, message));
    }
    var known = {};
    var knownCount = 0;
    monsters(base).forEach(function (id) { known[id] = true; knownCount++; });
    Object.keys(extra || {}).forEach(function (id) {
      if (extra[id] && !known[id]) { known[id] = true; knownCount++; }
    });
    var copied = {};
    base.modes.forEach(function (mode) {
      mode.tables.forEach(function (entries) {
        entries.forEach(function (e) { copied[fieldKey(e)] = true; });
      });
    });

    if (road.modes.length < 2) {
      add(RULES.mode1Missing, 1, -1, -1, -1, "The solo Road (mode 1) is missing; both modes are needed.");
    } else if (road.modes[1].floors.length === 0 || road.modes[1].tables.length === 0) {
      add(RULES.mode1Missing, 1, -1, -1, -1, "The solo Road (mode 1) has no floors or no tables.");
    }
    road.modes.forEach(function (mode, m) {
      mode.floors.forEach(function (f, i) {
        if (f.table >= mode.tables.length) {
          add(RULES.tableIndex, m, i + 1, f.table, -1,
            "Mode " + m + " floor " + (i + 1) + " uses table " + f.table + ", but the mode has " +
            mode.tables.length + " tables (0 to " + (mode.tables.length - 1) + ").");
        }
      });
      var loop = false;
      for (var i = 0; i + 1 < mode.floors.length; i++) {
        if (mode.floors[i].loop === 1) { loop = true; break; }
      }
      if (!loop) add(RULES.noLoop, m, -1, -1, -1, "Mode " + m + " has no loop start (loop 1) before its last floor.");
      mode.tables.forEach(function (entries, t) {
        var distinct = {};
        var distinctCount = 0;
        var forced = 0;
        entries.forEach(function (en, e) {
          if (en.weight > 0 && (en.flags & FLAG_LOCKED) === 0 && en.monster !== 0 && !distinct[en.monster]) {
            distinct[en.monster] = true;
            distinctCount++;
          }
          if ((en.flags & FLAG_FORCED) !== 0) forced++;
          var unknown = false;
          [en.monster, en.monster2].forEach(function (id) {
            if (id !== 0 && !known[id]) {
              unknown = true;
              add(RULES.unknownMonster, m, -1, t, e,
                "Mode " + m + " table " + t + " entry " + e + ": monster " + id + " is not one of the " +
                knownCount + " allowed monsters.");
            }
          });
          if (!unknown && !copied[fieldKey(en)]) {
            add(RULES.copiedFields, m, -1, t, e,
              "Mode " + m + " table " + t + " entry " + e + ": +0x14 " + en.unk14 + " and flags " +
              sameFlags(en.flags) + " are not used by any entry of the live Road; copy them from an existing entry.");
          }
          if (!unknown) {
            formProblems(en).forEach(function (why) {
              add(RULES.form, m, -1, t, e, "Mode " + m + " table " + t + " entry " + e + ": " + why);
            });
          }
          if (!unknown && en.level > MAX_LEVEL) {
            add(RULES.copiedFields, m, -1, t, e,
              "Mode " + m + " table " + t + " entry " + e + ": level " + en.level +
              " is past the game's stat table (levels 0 to " + MAX_LEVEL + ").");
          }
        });
        if (distinctCount < MIN_MONSTERS) {
          add(RULES.fewMonsters, m, -1, t, -1,
            "Mode " + m + " table " + t + " offers " + distinctCount + " different monsters with weight above 0 " +
            "(not locked); it needs at least " + MIN_MONSTERS + ".");
        }
        if (forced > 1) {
          add(RULES.forcedTwice, m, -1, t, -1, "Mode " + m + " table " + t + " has " + forced +
            " forced entries; at most 1 is allowed.");
        }
      });
    });
    return problems;
  }

  /* ---------- the policy (rule "not-allowed") ---------- */

  function policyValue(policy, key) {
    return policy && policy[key] !== undefined && policy[key] !== null ? policy[key] : DEFAULT_POLICY[key];
  }

  function notAllowed(mode, floor, table, entry, what) {
    return problem(RULES.notAllowed, mode, floor, table, entry, "Changing " + what + " is not allowed in this rotation.");
  }

  // What the edits change that the policy does not allow. Only fields that are in the edits count, so an
  // edit that is not there never breaks the policy. road: the base with the edits made (apply).
  function policyProblems(base, edits, road, policy) {
    var problems = [];
    var modes = policyValue(policy, "modes");
    var floorFields = policyValue(policy, "floorFields");
    var entryFields = policyValue(policy, "entryFields");
    var maxWeight = policyValue(policy, "maxWeight");
    var maxAdded = policyValue(policy, "maxAddedEntries");
    var maxPoints = policyValue(policy, "maxPoints");

    (edits.modes || []).forEach(function (me) {
      var mn = me.mode === undefined ? 0 : me.mode;
      if (modes.indexOf(mn) < 0) {
        problems.push(notAllowed(mn, -1, -1, -1, "mode " + mn));
        return;
      }
      if (me.floorCount !== undefined && !policyValue(policy, "floorCount")) {
        problems.push(notAllowed(mn, -1, -1, -1, "the number of floors of mode " + mn));
      }
      (me.floors || []).forEach(function (fe) {
        ["table", "loop", "points", "points2", "bonus"].forEach(function (field) {
          if (fe[field] !== undefined && floorFields.indexOf(field) < 0) {
            problems.push(notAllowed(mn, fe.floor === undefined ? 0 : fe.floor, -1, -1, "the " + field + " of a floor"));
          }
        });
        ["points", "points2"].forEach(function (field) {
          if (fe[field] !== undefined && fe[field] > maxPoints) {
            problems.push(notAllowed(mn, fe.floor === undefined ? 0 : fe.floor, -1, -1,
              "the " + (field === "points" ? "" : "second ") + "points multiplier to more than " + maxPoints + "x"));
          }
        });
      });
      (me.entries || []).forEach(function (ee) {
        var tn = ee.table === undefined ? 0 : ee.table;
        var en = ee.entry === undefined ? 0 : ee.entry;
        ["monster", "monster2", "weight", "forced", "level", "unk04", "unk0c", "unk14", "flags", "zenith", "form", "form2"].forEach(function (field) {
          if (ee[field] !== undefined && entryFields.indexOf(field) < 0) {
            problems.push(notAllowed(mn, -1, tn, en, "the " + field + " of an entry"));
          }
        });
        if (ee.weight !== undefined && ee.weight > maxWeight) {
          problems.push(notAllowed(mn, -1, tn, en, "the weight to more than " + maxWeight));
        }
        ["monster", "monster2"].forEach(function (field) {
          if (ee[field] !== undefined && ARENA_ONLY_MONSTERS.indexOf(ee[field]) >= 0) {
            problems.push(problem(RULES.notAllowed, mn, -1, tn, en, "Putting Duremudira (monster " + ee[field]
              + ") on the Road is not allowed: it only works in its own arena."));
          }
        });
      });
    });
    if (edits.modeCount !== undefined && !policyValue(policy, "modeCount")) {
      problems.push(notAllowed(-1, -1, -1, -1, "the number of modes"));
    }
    var added = 0;
    road.modes.forEach(function (mode, m) {
      if (m >= base.modes.length) return;
      mode.tables.forEach(function (entries, t) {
        if (t < base.modes[m].tables.length) added += Math.max(0, entries.length - base.modes[m].tables[t].length);
      });
    });
    if (added > maxAdded) {
      problems.push(problem(RULES.notAllowed, -1, -1, -1, -1,
        "Adding more than " + maxAdded + " entries is not allowed in this rotation."));
    }
    return problems;
  }

  /* ---------- everything together ---------- */

  // What the page shows while you edit: the crash rules (except too-big) and the policy, in the order
  // the API lists them (parse and apply problems, crash rules, policy). editsValue: edits as text or as a
  // parsed object. pool: {base, policy}; with no policy (null, or opts.ignorePolicy) all edits are allowed.
  // opts.extra: the monsters allowed besides the base's (default all 176, allMonsters).
  // Returns {problems, warnings, road}; road is null when the edits could not be read. warnings (rule
  // "level") never stop a Road.
  function checkEdits(pool, editsValue, opts) {
    var parsed = parseEdits(editsValue);
    if (parsed.problem) return { problems: [parsed.problem], warnings: [], road: null };
    var extra = opts && opts.extra ? opts.extra : allMonsters();
    var applied = apply(pool.base, parsed.edits, extra);
    var problems = applied.problems.concat(check(pool.base, applied.road, extra));
    var useful = !(opts && opts.ignorePolicy) && pool.policy;
    if (useful) problems = problems.concat(policyProblems(pool.base, parsed.edits, applied.road, pool.policy));
    return { problems: problems, warnings: warnings(pool.base, applied.road, extra), road: applied.road };
  }

  var api = {
    RULES: RULES,
    DEFAULT_POLICY: DEFAULT_POLICY,
    FLAG_FORCED: FLAG_FORCED,
    FLAG_LOCKED: FLAG_LOCKED,
    VARIANT_NORMAL: VARIANT_NORMAL,
    VARIANT_MUSOU: VARIANT_MUSOU,
    VARIANT_ZENITH: VARIANT_ZENITH,
    FORMS: FORMS,
    MIN_MONSTERS: MIN_MONSTERS,
    MAX_LEVEL: MAX_LEVEL,
    MAX_POINTS: MAX_POINTS,
    ARENA_ONLY_MONSTERS: ARENA_ONLY_MONSTERS,
    MONSTER_NAMES: MONSTER_NAMES,
    KNOWN_MONSTERS: KNOWN_MONSTERS,
    GUIDE_NAMES: GUIDE_NAMES,
    displayName: displayName,
    entryName: entryName,
    isZenith: isZenith,
    setMonsterData: setMonsterData,
    variantAllowed: variantAllowed,
    formsFor: formsFor,
    formOf: formOf,
    levelsFor: levelsFor,
    levelRanges: levelRanges,
    formProblems: formProblems,
    levelWarnings: levelWarnings,
    pointsFor: pointsFor,
    warnings: warnings,
    copyForm: copyForm,
    allMonsters: allMonsters,
    parseEdits: parseEdits,
    parseProblem: parseProblem,
    apply: apply,
    copyFrom: copyFrom,
    monsters: monsters,
    levelChoices: levelChoices,
    check: check,
    policyProblems: policyProblems,
    policyValue: policyValue,
    checkEdits: checkEdits
  };

  if (typeof module !== "undefined" && module.exports) {
    // Under Node (the dev checks) the data comes from the site's own copy.
    setMonsterData(require("../data/road-monster-levels.json"));
    module.exports = api;
  }
  root.RoadRules = api;
})(typeof window !== "undefined" ? window : this);
