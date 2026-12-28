#!/usr/bin/env node
/* Checks the Set builder: the calculator and rules (js/armor-calc.js, js/armor-rules.js) under node, the data
   files (data/armor/, dev/make-armor-data.py) and the page (set-builder.html, js/set-builder.js) in a browser
   (headless Chromium).

   The client's answers: every set of hvmhfz_re data/armor_calc_cases.json (3,000 sets run through the client's own
   code under unicorn) must come out of ArmorCalc.calc exactly: the active skills in the client's order with their
   sort keys, the automatic skills, the Tower Deco skills, the Zenith skills and whether each is lit, the skill
   limit, each piece's defence and slots. The tables are hvmhfz_re's own files; then every row of data/armor
   (pieces, decorations, sigils, weapon Zenith skills and Tower flags, automatic skills, the rules) must equal the
   row it was made from, and every case the page's set format can hold must give the same answer through
   ArmorCalc.compute on the site's files. HVMHFZ_RE (default /root/mhfz/hvmhfz_re) names the hvmhfz_re checkout;
   its files must be the data version of data/armor/rules.json.

   Calculator: a set's code survives #s= encode/decode and junk codes are refused; a real set's skill points equal
   the sums of its rows, its defence the level growth plus the weapon; too many decorations for a piece's slots, a
   cuff in an armour slot and a sigil on armour or a non-Tower weapon are reported; the six cuff cases of hvmhfz_re
   part 360 (PZ4 a size-2 cuff, Hiden + PZ4, PZ4 + SA1 over, SC1 + PC1, two Hiden, PZ4 in armour) and G cuffs at GR 50;
   part 361's skill limits (Pietra GF 12, Varusa GX 10 named as not counting, Ranvuo GX with GR Armor Sigils on 2 / 3 /
   5 pieces 10 / 11 / 12, an armour sigil's size with the decorations, none on other armour, a Z set with the Skill
   Slots Up SZ cuff 19, + a Hiden cuff 20 in game and 19 of 19 shown with its Tech skill apart); a Tech cuff of another weapon
   does nothing; gender is a hard rule, blademaster/gunner only a list filter; a Tower weapon's Road gem gives its
   skill outside the limit and sigils go to the sigil places.

   Page, at 1600 px and 390 px (docs/armor-set-builder.md "Page layout"): the main view is the cards and no list; an
   empty set offers the quick start (weapon class, Find sets, one-skill searches); every list opens in the modal
   (js/modal.js: a centred window, a full-screen sheet on a phone, the focus in its search box): pick a weapon class
   (tiles) and weapon (Enter uses the first row), a head piece (its slot's list loads on the first open; pointing at
   a row previews the defence it adds, with a mouse), its details (defence by level, slots, resistances, rank, skill
   points, what it changes, materials; Use this focused), a decoration (the list moves on to the next free socket and
   says so) and a cuff, each by search; closing gives the focus back to the card; the summary shows the skills, one
   bar per tree, the defence and resistances the calculator gives for that set; the address holds the set and a
   reload restores it; a filled card opens its piece (level, decorations, change, remove); the phone's Back closes
   the modal and keeps the page and the set; the list sorts by a header and a skill tree's name, a skill's name
   ("Attack Up Large", "Evasion+2") or the start of one tree's names ("attack up") as the search lists only pieces
   (and decorations) with its points, best first; G-rank upgrades of HR pieces show "GR 1" and an HR100-299 hunter
   (the list's Filters) sees no G-rank row, GSR piece, G-rank or Zenith decoration or G cuff (only cuffs that need no
   G Rank); the cuff list (hvmhfz_re part 360) shows each cuff's size, greys a second Hiden cuff and, beside S. Assault
   Up PZ4 (size 2, which goes in), every cuff that needs a slot, with the reason; "What I can get" ticks
   "Only what players can get", says what it means, shows on the main view's filters line and is shared with Find
   sets (unticking clears the rank); a level pip changes the level and drops the decorations that no longer fit; a
   cuff for another weapon marks the skill "no effect"; an old link (a fixed code of the 15 Nov format) opens the same
   set; a broken link says so. Layout: cards and summary side by side on a wide screen; on a phone the summary under
   the cards (no Skills tab) and every control on the main view at least 40 px tall. Find sets, fast
   (dev/fake-armor-search-worker.js served as js/armor-search-worker.js): a skill level
   chip makes the wanted skill, Find sets sends the engine the query of the interface, shows progress and one card
   per result with the defence and the wanted skills met as the calculator says, Compare lines a result up with the
   builder's set (in a modal), Load into builder puts it in the address, Cancel stops a search at once; without the worker file
   the tab says the search is not there. Find sets with the real engine (js/armor-search-worker.js), at both sizes:
   Attack Up Large + Razor Sharp +1 + Evasion+2 for a Long Sword and Attack Up Large for a Bow (gunner) give sets
   whose cards the calculator confirms (defence, every wanted skill, no problem, gunner pieces); sorting by
   defence, "Show more", keeping a result's piece and leaving one out search again with it fixed or excluded;
   adding Power Sword+3 (no Long Sword set reaches it) says it blocks the search and each card misses it, and "Search
   without" it finds full sets again; an HR100-299 search sends the band and no card has a G-rank, GX, Zenith or
   rarity 8+ piece, a G-rank or Zenith decoration or a G cuff; the Zenith category has a tile per Zenith group and
   Skill Slots Up+2 gives cards where the calculator lights it. The skill limit (hvmhfz_re part 361): the head counts
   normal skills ("N of 19", 20 with a Weapon Tech skill) and Zenith levels ("Zenith N of 6 (+1 from a Zenith
   weapon)", 7 with one kept) apart; the player's reported Zenith list is refused pick by pick with the reason (7
   levels, the 7th the weapon's); a Long Sword (Stormedge) on the weapon card has a Damage button to /damage.html with
   the weapon and the set (the calculator side: dev/check-damage.js); a kept Zenith weapon (Stormedge) puts its Zenith skill in the wanted list, "from the
   weapon", counted in "Zenith N of 7" with a note; 15 skills with a Tech skill say what they need (5 G-rank or Zenith
   pieces, Skill Slots Up+2) and give cards the calculator confirms, each showing its own limit. The player's Zenith
   report of 10 Dec: no weapon kept, Skill Slots Up+6 fills 6 of 6 boxes and Vampirism Up+1 is refused; Apophis
   Tonfa "Glory" (Skill Slots Up+1) kept, the same skill wanted is one chip ("Skill Slots Up+6", "1 from the weapon"),
   Vampirism Up+1 makes 7 of 7, Skill Slots Up+7 is refused, the chips' levels add up to the head and the cards light
   Skill Slots Up+6; Keep on the builder's Zenith head searches again (every card wears it) and counts it ("1 from
   the weapon, 1 from the kept head"); another skill wanted with the weapon gives the weapon's its own chip and the
   counts follow Keep on the head and the weapon. Cuffs (player report 10 Dec, round 4): the player's set (Divine
   Caduceus and five ZX pieces kept) offers "+ Keep" for each of its two cuffs; Keep on Skill Slots Up PZ1 makes
   "Skill Slots Up+4 ... 1 from the kept cuff" and "Zenith 7 of 7"; Keep on the Hiden cuff Tonfa・S. Attack gives a
   wanted Tonfa Tech skill its slot ("1 of 20"), not a Long Sword one ("of 19"); every card wears both kept cuffs with
   Skill Slots Up+4 lit and the Hiden slot on; un-keep brings the chips back and the search picks its own cuffs.
   Armour levels: at High every piece is at the level an HR99 hunter can reach (data/armor/level-ranks.json) and the
   card says why, "Fully upgraded" gives the top levels, the level stays in the opened set and its link, and the piece's
   view says what the next level gives and needs; no choice for G Rank gear.
   No sideways scrolling and no script errors. SHOTS=<dir> saves screenshots
   (the Find sets ones with the real engine's results).

   One data version: the API's crafting data (HVMHFZ_API, default /root/mhfz/hvmhfz_rest_api) names the page's
   mhfdat.bin and its community-sets catalog the page's version, and offers every piece and item the page does.

     NODE_PATH=/root/work/pw-tools/node_modules [SHOTS=dir] [HVMHFZ_RE=dir] [HVMHFZ_API=dir] node dev/check-set-builder.js

   Exit code 0 = all as expected. */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
const RE = process.env.HVMHFZ_RE || "/root/mhfz/hvmhfz_re";
const Calc = require(path.join(ROOT, "js/armor-calc.js"));
const Rules = require(path.join(ROOT, "js/armor-rules.js"));
let failed = 0;
function check(ok, msg) { if (!ok) { failed++; console.log("FAIL " + msg); } }
function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); }
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function sorted(o) { const r = {}; Object.keys(o).sort().forEach(function (k) { r[k] = o[k]; }); return JSON.stringify(r); }

const SLOTS = ["head", "chest", "arms", "waist", "legs"];
const index = readJson("data/armor/index.json");
const decoSourcesJson = readJson("data/armor/deco-sources.json");
// the decorations and cuffs an HR100-299 hunter can get (deco-sources.json "hr", bands 1-5), by id and by name
const HR5_ITEMS = new Set([].concat(...Object.keys(decoSourcesJson.hr).filter(function (b) { return Number(b) <= 5; }).map(function (b) { return decoSourcesJson.hr[b]; })));
const HR5_NAMES = new Set(index.decorations.filter(function (d) { return HR5_ITEMS.has(d[0]); }).map(function (d) { return d[1]; }));
const RankJs = require(path.join(ROOT, "js/armor-rank.js"));
const rulesJson = readJson("data/armor/rules.json");
const rules = Rules.make(rulesJson);
const pieces = {};
SLOTS.forEach(function (s) { pieces[s] = readJson("data/armor/" + s + ".json"); });

/* The page's objects (js/set-builder.js pieceObject, loadWeapons and the items it builds). */
function pieceObj(row) {
  return row && { id: row[0], name: row[1], rarity: row[2], defence: row[3], slots: row[4], maxSlots: row[5],
                  res: row[6], flags: row[7], maxLevel: row[8], skills: row[9], auto: row[10], obtainable: !!row[11],
                  defGrowth: row[12], slotGrowth: row[13], limitKind: row[14], zenith: row[15], craft: row[16] || 0, sp: !!row[17] };
}
const pieceById = {};
SLOTS.forEach(function (s) { pieceById[s] = {}; pieces[s].pieces.forEach(function (p) { pieceById[s][p[0]] = p; }); });
const items = {};
const SP_DECO = new Set(index.spDecorations || []);   // SP decorations: only SP pieces take them (hvmhfz_re part 404)
index.decorations.forEach(function (d) {
  items[d[0]] = { item: d[0], name: d[1], kind: d[2], slots: d[3], skills: d[4], obtainable: !!d[5], zenith: d[6],
                  firstTree: d[7], firstPoints: d[8], cuffKind: d[9] || "", gCuff: !!d[10], sp: SP_DECO.has(d[0]) };
});
(index.armourSigils || []).forEach(function (s) {
  items[s[0]] = { item: s[0], name: s[1], kind: "a", slots: s[3], skills: [], effect: s[2], zenith: 0, firstTree: s[4],
                  firstPoints: 0, obtainable: !!s[5] };
});
index.sigils.forEach(function (s) {
  items[s[0]] = { item: s[0], name: s[1], kind: "s", slots: 1, skills: s[3], effect: s[2], zenith: s[4],
                  firstTree: s[5], firstPoints: s[6] };
});
const weaponTypes = readJson("data/weapons/index.json").types;
const weaponLists = {};
function weapons(cls) {
  if (weaponLists[cls]) return weaponLists[cls];
  const type = weaponTypes.find(function (t) { return t.class === cls; });
  const json = readJson("data/weapons/" + type.slug + ".json");
  const f = {};
  json.fields.forEach(function (n, i) { f[n] = i; });
  const table = json.kind === "melee" ? "melee" : "ranged";
  const byId = {};
  json.weapons.forEach(function (w) {
    const x = index.weapons[table][w[f.id]] || [0, 0];
    byId[w[f.id]] = { id: w[f.id], name: w[f.name], slots: w[f.slots] || 0, defense: w[f.defense] || 0,
                      auto: index.weaponAuto[table][w[f.id]] || 0, zenith: x[0], tower: !!x[1] };
  });
  return (weaponLists[cls] = byId);
}
function ctxWith(gender, gr) {
  return { rules: rules, gender: gender || "", gr: gr === undefined ? null : gr,
           piece: function (slot, id) { return pieceObj(pieceById[slot][id]); },
           weapon: function (cls, id) { return weapons(cls)[id] || null; },
           item: function (id) { return items[id] || null; } };
}
const byName = function (list, name) { return list.find(function (r) { return r[1] === name; }); };

/* ---- data ---- */
check(pieces.head.pieces.length > 10000 && index.decorations.length > 5000, "data/armor has pieces and decorations");
let unknownTree = 0;
SLOTS.forEach(function (s) { pieces[s].pieces.forEach(function (p) { p[9].forEach(function (x) { if (!rules.tree(x[0])) unknownTree++; }); }); });
index.decorations.forEach(function (d) { d[4].forEach(function (x) { if (!rules.tree(x[0])) unknownTree++; }); });
check(unknownTree === 0, "every tree of a piece or decoration has an activation row (" + unknownTree + " unknown)");
check(rulesJson.data_version === index.source.mhfdatSha256.slice(0, 12),
      "rules.json comes from the same mhfdat.bin as the pieces (" + rulesJson.data_version + ")");
check(rulesJson.trees.length === 213 && rulesJson.rules.base_active === 10 && rulesJson.rules.max_active === 28,
      "rules.json: 213 activation rows, limit 10 to 28");
check(!/\*/.test(fs.readFileSync(path.join(ROOT, "set-builder.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "").replace(/<script[\s\S]*?<\/script>/g, "").split("<main")[1] || ""),
      "set-builder.html has no * markers");

/* ---- the client's answers (hvmhfz_re data/armor_calc_cases.json) ---- */
const reFiles = ["armor_rules.json", "armor_builder.json", "armor_calc_cases.json"].map(function (f) { return path.join(RE, "data", f); });
if (!reFiles.every(fs.existsSync)) {
  check(false, "hvmhfz_re's armour files are not in " + RE + "/data (set HVMHFZ_RE)");
} else {
  const reRules = JSON.parse(fs.readFileSync(reFiles[0], "utf8"));
  const builder = JSON.parse(fs.readFileSync(reFiles[1], "utf8"));
  const cases = JSON.parse(fs.readFileSync(reFiles[2], "utf8"));
  [reRules, builder, cases].forEach(function (doc, i) {
    check(doc.data_version === rulesJson.data_version, path.basename(reFiles[i]) + " is data " + doc.data_version +
          ", the site's " + rulesJson.data_version + " (HVMHFZ_RE=" + RE + ")");
  });
  const reR = Rules.make(reRules);
  const T = Calc.tablesFromRe(reR, builder);
  const diffs = {};
  let bad = 0;
  function compare(mine, client) {
    const d = [];
    if (!same(mine.active, client.active)) d.push("active");
    if (!same(mine.automatic, client.automatic)) d.push("automatic");
    if (!same(mine.tower, client.tower)) d.push("tower");
    if (!same(mine.zenith, client.zenith)) d.push("zenith");
    if (mine.limit.limit !== client.limit) d.push("limit");
    if (sorted(mine.defence) !== sorted(client.defence)) d.push("defence");
    if (sorted(mine.slots) !== sorted(client.slots)) d.push("slots");
    return d;
  }
  cases.cases.forEach(function (c, i) {
    const d = compare(Calc.calc(T, c.set), c.client);
    if (d.length) {
      if (bad < 3) console.log("case " + i + " differs in " + d.join(", ") + ": " + JSON.stringify(c.set));
      bad++;
      d.forEach(function (k) { diffs[k] = (diffs[k] || 0) + 1; });
    }
  });
  check(cases.cases.length === 3000 && bad === 0, "ArmorCalc.calc matches the client on all " + cases.cases.length +
        " sets (" + bad + " differ " + JSON.stringify(diffs) + ")");

  // the site's rows = hvmhfz_re's
  const site = Object.assign({}, rulesJson);
  ["_about", "version", "source"].forEach(function (k) { delete site[k]; });
  const reCopy = JSON.parse(JSON.stringify(reRules));
  delete reCopy._about;
  // with the site's names for badly shortened skills (dev/skill-name-fixes.json, as dev/make-armor-data.py applies them)
  const nameFixes = JSON.parse(fs.readFileSync(path.join(ROOT, "dev", "skill-name-fixes.json"), "utf8"));
  reCopy.trees.forEach(function (t) { if (nameFixes.trees[String(t.id)]) t.name = nameFixes.trees[String(t.id)]; });
  Object.keys(nameFixes.skills).forEach(function (k) { if (reCopy.skills[k]) reCopy.skills[k].name = nameFixes.skills[k]; });
  check(sorted(site) === sorted(reCopy), "data/armor/rules.json = hvmhfz_re data/armor_rules.json (+ dev/skill-name-fixes.json)");
  check(rulesJson.trees.some(function (t) { return t.id === 119 && t.name === "Power Sword"; }) &&
        rulesJson.skills["257"].name === "Power Sword+1" && index.skillNames["259"] === "Power Sword+3",
        "tree 119 (強撃剣) is Power Sword, its skills Power Sword+1 to +3, not the client's \"Power\" / \"PwrSwd\"");
  let rowBad = 0, rowFirst = "";
  function merged(pairs) {
    const m = {};
    pairs.forEach(function (p) { m[p[0]] = (m[p[0]] || 0) + p[1]; });
    return Object.keys(m).filter(function (k) { return m[k]; }).map(function (k) { return Number(k) + ":" + m[k]; }).sort().join(",");
  }
  function rowCheck(ok, what) { if (!ok) { rowBad++; if (!rowFirst) rowFirst = what; } }
  SLOTS.forEach(function (slot) {
    pieces[slot].pieces.forEach(function (row) {
      const p = pieceObj(row), r = T.armour(slot, p.id);
      rowCheck(r && p.name === r.name && p.defence === r.defence && p.defGrowth === r.def_growth && p.slots === r.slots &&
               p.maxSlots === r.max_slots && p.slotGrowth === r.slot_growth && same(p.res, r.resist) &&
               p.flags === (r.flags & 15) && p.maxLevel === Math.max(1, r.max_level) && p.zenith === r.zenith &&
               p.auto === r.auto && (p.limitKind & 1) === r.g_piece && ((p.limitKind >> 1) & 1) === r.z_piece &&
               ((p.limitKind >> 2) & 1) === r.tower_piece && merged(p.skills) === merged(r.skills) &&
               p.obtainable === !!r.obtainable, slot + " " + p.id);
    });
  });
  // the site's item name may be newer than hvmhfz_re's file (dev/item_names.py)
  const siteNames = {};
  JSON.parse(fs.readFileSync(path.join(ROOT, "data/items/index.json"), "utf8")).items.forEach(function (r) { siteNames[r[0]] = r[1]; });
  Object.keys(items).forEach(function (id) {
    const d = items[id], r = T.deco(Number(id));
    // a cuff is the item category (re column cuff, part 360), with its real size; armour Tower Sigils carry their size
    // and type (the first tree byte)
    rowCheck(r && (d.name === r.name || d.name === siteNames[id]) && d.slots === r.slots && d.zenith === r.zenith && (d.kind === "c") === !!r.cuff &&
             (d.kind !== "c" || (d.cuffKind === r.cuff_kind && d.gCuff === !!r.g_cuff)) &&
             (d.kind !== "a" || r.kind === "sigil") &&
             d.firstTree === r.first_tree && d.firstPoints === r.first_points && merged(d.skills) === merged(r.skills),
             "item " + id);
  });
  weaponTypes.forEach(function (t) {
    const list = weapons(t.class);
    const kind = rulesJson.rules.class_kind[t.class] & 2 ? "ranged" : "melee";
    Object.keys(list).forEach(function (id) {
      const w = list[id], r = T.weapon(kind, Number(id));
      rowCheck(r && r["class"] === t.class && r.slots === w.slots && r.zenith === w.zenith && !!r.tower === w.tower &&
               r.auto === w.auto, kind + " weapon " + id);
    });
  });
  check(rowBad === 0, "every data/armor row equals hvmhfz_re's (" + rowBad + " differ, first " + rowFirst + ")");

  // the page's path, through compute on the site's files. The page's set format holds a fixture set as it is (then
  // the client's answer must come out), or after dropping what the game's equip screens refuse: cuff items in armour
  // slots, a cuff the cuff places refuse (part 360: not a cuff, over the 2 cuff points, a second Hiden cuff; 956 of the
  // fixture's cuff sets, skill-code cases for calc above), Tower armour plates, SP decorations outside an SP piece
  // (part 404: in a non-SP piece or on a weapon); then compute must equal calc on hvmhfz_re's own tables for the same
  // cleaned set.
  let held = 0, pageBad = 0, cleaned = 0, cleanBad = 0, refusedCuffs = 0, refusedSp = 0;
  cases.cases.forEach(function (c, i) {
    const s = c.set;
    let ok = true, changed = false;
    const reSet = { armour: {}, cuffs: [] };
    if (s.weapon_class !== undefined) reSet.weapon_class = s.weapon_class;
    let cuffPts = 0, hiden = 0;
    (s.cuffs || []).forEach(function (x) {
      const it = items[x];
      if (!it || it.kind !== "c" || reSet.cuffs.length >= 2 || cuffPts + it.slots > 2 || (!it.slots && hiden >= 1)) { changed = true; return; }
      cuffPts += it.slots;
      if (!it.slots) hiden++;
      reSet.cuffs.push(x);
    });
    if (reSet.cuffs.length !== (s.cuffs || []).length) refusedCuffs++;
    const set = { weapon: [-1, 0, [], []], armour: [], cuffs: reSet.cuffs.slice() };
    SLOTS.forEach(function (slot) {
      const p = s.armour[slot];
      if (!p) return;
      if (!pieceById[slot][p.id] || p.level > pieceById[slot][p.id][8]) ok = false;
      if (p.plates) changed = true;
      const spPiece = !!(pieceById[slot][p.id] && pieceById[slot][p.id][17]);
      const decos = (p.decos || []).filter(function (x) { return items[x] && (items[x].kind === "d" || items[x].kind === "g") && (spPiece || !items[x].sp); });
      if (decos.length !== (p.decos || []).length) changed = true;
      if ((p.decos || []).some(function (x) { return items[x] && items[x].sp && !spPiece; })) refusedSp++;
      set.armour.push([slot, p.id, p.level, decos]);
      reSet.armour[slot] = { id: p.id, level: p.level, decos: decos };
    });
    if (s.weapon) {
      const row = T.weapon(s.weapon.kind, s.weapon.id);
      const w = row && weapons(row["class"])[s.weapon.id];
      if (!w || (s.weapon_class !== undefined && s.weapon_class !== row["class"])) ok = false;
      else {
        let decos = s.weapon.decos || [];
        if (w.tower) {
          decos.forEach(function (x, k) {   // a Sky Corridor weapon's places go by position: the page holds them as they are
            const it = items[x];
            if (!it || it.kind !== (k < w.slots ? "s" : "g")) ok = false;
          });
        } else {
          decos = decos.filter(function (x) { return items[x] && (items[x].kind === "d" || items[x].kind === "g") && !items[x].sp; });
          if (decos.length !== (s.weapon.decos || []).length) changed = true;
        }
        set.weapon = [row["class"], s.weapon.id, [], decos];
        reSet.weapon = { kind: s.weapon.kind, id: s.weapon.id, decos: decos };
      }
    } else if (s.weapon_class !== undefined) {
      set.weapon = [s.weapon_class, 0, [], []];
    }
    if (!ok) return;
    const mine = Calc.compute(set, ctxWith("")).calc;
    if (!changed) {
      held++;
      const d = compare(mine, c.client);
      if (d.length) {
        if (pageBad < 3) console.log("page path, case " + i + " differs in " + d.join(", "));
        pageBad++;
      }
    }
    cleaned++;
    const ref = Calc.calc(T, reSet);
    const d2 = compare(mine, { active: ref.active, automatic: ref.automatic, tower: ref.tower, zenith: ref.zenith,
                               limit: ref.limit.limit, defence: ref.defence, slots: ref.slots });
    if (d2.length || ref.final_limit !== mine.final_limit) {
      if (cleanBad < 3) console.log("page path (cleaned), case " + i + " differs in " + d2.join(", "));
      cleanBad++;
    }
  });
  check(held > 0 && pageBad === 0, "ArmorCalc.compute on the site's files matches the client on the " + held +
        " sets the page holds as they are (" + pageBad + " differ)");
  check(cleaned > 1500 && cleanBad === 0, "ArmorCalc.compute equals calc on hvmhfz_re's tables on the " + cleaned +
        " fixture sets with what the game refuses dropped (" + cleanBad + " differ)");
  console.log("  fixture pieces with an SP decoration the game refuses (part 404), dropped on the page: " + refusedSp);
  check(refusedCuffs === 956, "the fixture's sets with cuffs the game would refuse (part 360: 956) lose them on the page: " +
        refusedCuffs);
}

/* ---- upgraded pieces' rank: where their upgrade materials drop (dev/armor_upgrade_rank.py; player report 17 Nov:
   HR31-50 searches gave HR100 upgrades) ---- */
(function () {
  const Rank = require(path.join(ROOT, "js/armor-rank.js"));
  const bands = index.rank.bands;
  const hunter = function (band, gr) { return Rank.hunter({ band: band, gr: gr }, bands); };
  const site = function (slot, id) { const p = pieceById[slot][id]; return Rank.pieceCraft(p[16], p[2], p[14]); };
  // the four reported pieces: upgrades of HR1 / HR2-30 lines whose materials drop from HR100 (or G Rank) on our
  // server; the band and the material that sets it (dev/armor_upgrade_rank.py --why, the owner's review aid)
  const why = function (name) {
    try {
      return require("child_process").execFileSync("python3", [path.join(ROOT, "dev/armor_upgrade_rank.py"), "--why",
        name], { encoding: "utf8", env: Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: "1" }) });
    } catch (e) { return String(e.stdout || e); }
  };
  [["head", 8824, "Risaaza HS Head", "GR 1", "Netcafe Token"],
   ["head", 11122, "Eguiene HS Head", "HR band 5", "Peach Festi Memory"],
   ["head", 8924, "Rodokuru HS Head", "HR band 5", "Fermium Note"],
   ["head", 2574, "Gravios LX Helm", "HR band 5", "F.Wyvern Hardtail"]].forEach(function (t) {
    const p = pieceById[t[0]][t[1]], c = site(t[0], t[1]);
    const out = why(t[2]), m = /decided by ([^:]+): (.*?)\); the lists/.exec(out);
    check(p && p[1] === t[2] && c && c[3] === "U" && !Rank.fits(c, hunter(3, 0)) && !Rank.fits(c, hunter(4, 0)) &&
          Rank.fits(c, hunter(7, 1)) && Rank.text(c) === t[3] && m && m[1] === t[4],
          t[2] + " is " + t[3] + " (was HR1 / HR2-30), set by " + t[4] + ", not HR31-50: " + Rank.text(c) + ", " +
          (m ? m[1] + " (" + m[2] + ")" : out.trim().split("\n").pop()));
  });
  // zenny-only upgrades keep their base piece's rank (no rarity guess; the game's row asks only for zenny):
  // Golden Moon Helm (rarity 7) = ["u", 25, [], 50000] from Rathian Helm (rarity 4, HR 8), and a same-rarity colour
  // swap (Rath Soul Helm from Rathalos Helm)
  [["head", 125, "Golden Moon Helm", "head", 25], ["head", 101, "Rath Soul Helm", "head", 29]].forEach(function (t) {
    const p = pieceById[t[0]][t[1]], b = pieceById[t[3]][t[4]], c = p && p[16];
    check(p && p[1] === t[2] && b && c && c[3] === "u" && JSON.stringify(c.slice(0, 3)) ===
          JSON.stringify(b[16].slice(0, 3)) && /its upgrade rows take only zenny/.test(why(t[2])),
          t[2] + " keeps its base piece's rank (how u, zenny-only upgrade): " + JSON.stringify(c) + " vs " +
          (b && b[1]) + " " + JSON.stringify(b && b[16]));
  });
  // pieces that must not move: made from scratch, or upgrades whose materials are no rarer than their base
  [["head", 1, ["hr", 1, 1, "o"]], ["head", 40, ["hr", 15, 2, "r"]], ["head", 169, ["hr", 15, 2, "u"]],
   ["head", 11119, ["hr", 1, 1, "r"]], ["head", 8921, ["hr", 1, 1, "m"]]].forEach(function (t) {
    const p = pieceById[t[0]][t[1]];
    check(p && same(p[16], t[2]), p[1] + " keeps " + JSON.stringify(t[2]) + ": " + JSON.stringify(p && p[16]));
  });
  // every other piece keeps hvmhfz_re's rank; a raised one (how U) is a "u" upgrade there and only goes up
  const file = path.join(RE, "data", "armor_craft_rank.json");
  if (!fs.existsSync(file)) { check(false, "hvmhfz_re data/armor_craft_rank.json is missing (set HVMHFZ_RE)"); return; }
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  const col = {};
  doc.piece_columns.forEach(function (n, i) { col[n] = i; });
  const key = function (c) { return c[0] === "gr" ? 7000 + c[1] : c[2] * 1000; };
  let bad = 0, raised = 0, first = "";
  SLOTS.forEach(function (slot) {
    doc.armour[slot].forEach(function (r) {
      const p = pieceById[slot][r[col.id]];
      if (!p) return;
      const c = p[16];
      let ok;
      if (c && c[3] === "U") {
        raised++;
        ok = r[col.how] === "upgrade" && key(c) > key([r[col.rank], r[col.value], r[col.band] || 7]) &&
             same(c.slice(4), r[col.gsr] || []);
      } else {
        ok = r[col.rank] === null ? c === 0 : c && c[0] === r[col.rank] && c[1] === r[col.value] &&
             c[2] === (r[col.rank] === "hr" ? r[col.band] : 7) && same(c.slice(4), r[col.gsr] || []);
      }
      if (!ok) { bad++; if (!first) first = slot + " " + r[col.id]; }
    });
  });
  check(bad === 0 && raised > 1000, "craft ranks: hvmhfz_re's, upgrades only raised (" + raised + " raised, " + bad +
        " wrong, first " + first + ")");
})();

/* ---- one data version: the API's crafting data and community-sets catalog (HVMHFZ_API) ---- */
const API = process.env.HVMHFZ_API || "/root/mhfz/hvmhfz_rest_api";
const crafting = path.join(API, "src/main/resources/builder/crafting.tsv.gz");
const catalogFile = path.join(API, "src/main/resources/armor-sets/catalog.json");
if (!fs.existsSync(crafting) || !fs.existsSync(catalogFile)) {
  check(false, "the API's builder data is not in " + API + " (set HVMHFZ_API)");
} else {
  const first = require("zlib").gunzipSync(fs.readFileSync(crafting)).toString("utf8").split("\n", 1)[0];
  check(first === "V\t" + index.source.mhfdatSha256.slice(0, 12), "the API's crafting data is the page's game data (" +
        first.replace("\t", " ") + " vs " + index.source.mhfdatSha256.slice(0, 12) + "): no \"made with game data\" note");
  const apiCatalog = JSON.parse(fs.readFileSync(catalogFile, "utf8"));
  check(apiCatalog.data === index.version, "the API's community-sets catalog is " + apiCatalog.data + ", the page " + index.version);
  let offered = 0;
  SLOTS.forEach(function (slot) {
    pieces[slot].pieces.forEach(function (p) { if (apiCatalog.armour[slot][p[0]] !== "1") offered++; });
  });
  Object.keys(items).forEach(function (id) { if ((apiCatalog.items[id] || "-") !== items[id].kind) offered++; });
  check(offered === 0, "the API's catalog offers every piece and item the page offers (" + offered + " missing)");
}

/* ---- the set format ---- */
const lsData = readJson("data/weapons/long-sword.json");
const LS = lsData.fields;
const helm = byName(pieces.head.pieces, "Rathalos Helm");
const katana = lsData.weapons.find(function (r) { return r[LS.indexOf("name")] === "Black Katana Mk.Ⅲ"; });
const attackG = byName(index.decorations, "Attack G");
const snsCuff = byName(index.decorations, "SnS・G");
check(helm && katana && attackG && snsCuff, "found the test pieces in the data");
const set = { v: 1, data: index.version, weapon: [7, katana[0], [], []],
  armour: [["head", helm[0], helm[8], [attackG[0]]]], cuffs: [snsCuff[0]] };
const code = Calc.encode(set);
check(/^[A-Za-z0-9_-]+$/.test(code), "the code is URL-safe");
const back = Calc.decode(code);
check(back && back.armour.length === 5 && back.armour[0][1] === helm[0] && same(back.cuffs, [snsCuff[0]]) &&
      back.armour[1][1] === 0, "encode/decode keeps the set and fills the empty slots");
check(Calc.decode("not a code!") === null && Calc.decode("e30") !== null && Calc.decode("WzFd") === null,
      "decode refuses junk and arrays, accepts {}");
check(same(Calc.normalize({ armour: [["legs", 5, 99, [1, 2, 3, 4, 5]]] }).armour[4][3], [1, 2, 3]), "at most 3 decorations a piece");

/* ---- a real set, summed here independently ---- */
const r = Calc.compute(set, ctxWith());
const want = {};
[helm[9], attackG[4], snsCuff[4]].forEach(function (list) {
  list.forEach(function (x) { want[x[0]] = (want[x[0]] || 0) + x[1]; });
});
const got = {};
r.trees.forEach(function (t) { got[t.tree] = t.total; });
check(same(Object.keys(want).sort(), Object.keys(got).sort()) &&
      Object.keys(want).every(function (k) { return want[k] === got[k]; }), "skill points = the rows' sums " + JSON.stringify(got));
const helmObj = pieceObj(helm);
const helmDef = r.pieces[0].defence.value;
check(helmDef > helm[3] && helmDef === rules.defenceAt({ defence: helm[3], def_growth: helm[12] }, helm[8]),
      "defence grows with the level (Rathalos Helm " + helm[3] + " -> " + helmDef + ")");
check(r.defence.total === helmDef + katana[LS.indexOf("defense")], "defence = piece + weapon (" + r.defence.total + ")");
check(Calc.RES.every(function (name, i) { return r.res[name] === helm[6][i]; }), "resistances = the piece's");
check(r.pieces[0].slots.value === rules.slotsAt({ slots: helm[4], max_slots: helm[5], slot_growth: helm[13] }, helm[8]) &&
      r.pieces[0].decos.used === attackG[3], "slots grow with the level");
const snsTree = rulesJson.trees.find(function (t) { return t.name === "SnS Tech"; }).id;
const sns = r.active.find(function (a) { return a.tree === snsTree; });
check(sns && !sns.works, "SnS Tech from a cuff does nothing with a Long Sword");
check(r.problems.length === 0, "the test set has no problems: " + r.problems.join("; "));
check(r.limit.limit === 11 && r.limit.parts.cuffs === 1, "a cuff whose Tech skill is reached keeps its slot, even " +
      "when the skill does nothing with this weapon: limit 11 " + JSON.stringify(r.limit));
const basicCuff = byName(index.decorations, "SnS・Basic");   // 6 SnS Tech points: not enough for the skill
const noTech = Calc.compute({ weapon: [4, 0, [], []], cuffs: [basicCuff[0]] }, ctxWith());
check(noTech.limit.parts.cuffs === 1 && noTech.limit.limit === 10 && !noTech.active.length,
      "a cuff whose Tech skill is not on adds no slot (" + JSON.stringify(noTech.limit) + ")");
const r1 = Calc.compute({ armour: [["head", helm[0], 1, [attackG[0]]]] }, ctxWith());
check(r1.problems.some(function (p) { return /slots/.test(p); }), "level 1 has no slots for a decoration");
const r2 = Calc.compute({ armour: [["head", helm[0], 7, [snsCuff[0], index.sigils[0][0]]]] }, ctxWith());
check(r2.problems.length === 2, "a cuff and a sigil in an armour slot are refused");
const r3 = Calc.compute({ weapon: [7, katana[0], [], [index.sigils[0][0]]] }, ctxWith());
check(r3.problems.some(function (p) { return /Sky Corridor weapon/.test(p); }), "a sigil on a non-Sky Corridor weapon is refused");
const maleOnly = pieces.head.pieces.find(function (p) { return (p[7] & 3) === 1; });
check(Calc.compute({ armour: [["head", maleOnly[0], 1, []]] }, ctxWith("female")).problems.length === 1 &&
      Calc.compute({ armour: [["head", maleOnly[0], 1, []]] }, ctxWith("male")).problems.length === 0,
      "gender is a hard rule (" + maleOnly[1] + ")");
const gunnerOnly = pieces.head.pieces.find(function (p) { return (p[7] & 12) === 8 && (p[7] & 3) === 3; });
check(Calc.compute({ weapon: [7, katana[0], [], []], armour: [["head", gunnerOnly[0], 1, []]] }, ctxWith()).problems.length === 0 &&
      !rules.kindFits(gunnerOnly[7], "blademaster") && rules.kindFits(gunnerOnly[7], "gunner"),
      "blademaster / gunner is a list filter, not a rule (" + gunnerOnly[1] + ")");
check(rules.weaponKind(10) === "gunner" && rules.weaponKind(7) === "blademaster" && rules.weaponKind(-1) === null,
      "weapon kinds from class_kind");

/* ---- skill cuffs (hvmhfz_re part 360): a cuff is an item category; two places share 2 size points; one Hiden ---- */
(function () {
  const Rank = require(path.join(ROOT, "js/armor-rank.js"));
  const PZ4 = 15639, SA1 = 2341, SC1 = 2413, PC1 = 2261, HIDEN_BASIC = 16160, HIDEN_G = 16161;
  const it = items[PZ4];
  check(it && it.name === "S. Assault Up PZ4" && it.kind === "c" && it.slots === 2 && it.cuffKind === "P" && it.gCuff,
        "S. Assault Up PZ4 is a size-2 P cuff (a G cuff), not an armour decoration: " + JSON.stringify(it));
  const cuffs = function (list, gr) { return Calc.compute({ cuffs: list }, ctxWith("", gr)); };
  const c1 = cuffs([PZ4]);
  check(c1.problems.length === 0 && c1.cuffs.length === 1 && c1.limit.parts.cuffs === 0 && c1.calc.points[207] === 5,
        "PZ4 alone is legal, gives its points and adds no skill slot: " + c1.problems.join("; "));
  const c2 = cuffs([HIDEN_BASIC, PZ4]);
  check(c2.problems.length === 0 && c2.cuffs.length === 2, "a Hiden cuff beside PZ4 (0 + 2 points) is legal: " + c2.problems.join("; "));
  const c3 = cuffs([PZ4, SA1]);
  check(c3.problems.length === 1 && /no free cuff slot/.test(c3.problems[0]) && c3.cuffs.length === 1 && !c3.calc.points[57],
        "PZ4 + Para Res SA1 (2 + 2 points): the second is refused and adds nothing: " + c3.problems.join("; "));
  const c4 = cuffs([SC1, PC1]);
  check(c4.problems.length === 0 && c4.cuffs.length === 2 && c4.notes.some(function (n) { return /Poogie outfit/.test(n); }),
        "SC1 + PC1 (1 + 1 points) are legal, the P cuff noted: " + c4.problems.concat(c4.notes).join("; "));
  const c5 = cuffs([HIDEN_BASIC, HIDEN_G]);
  check(c5.problems.length === 1 && /only 1 Hiden cuff/.test(c5.problems[0]) && c5.cuffs.length === 1,
        "two Hiden cuffs: the second is refused: " + c5.problems.join("; "));
  const c6 = Calc.compute({ armour: [["head", helm[0], helm[8], [PZ4]]] }, ctxWith());
  check(c6.problems.length === 1 && /is a skill cuff/.test(c6.problems[0]) && !c6.calc.points[207],
        "PZ4 in an armour slot is refused: " + c6.problems.join("; "));
  // SP decorations (hvmhfz_re part 404): only in an SP piece; not in another piece, not on a weapon with slots
  const spRow = pieces.chest.pieces.find(function (r) { return r[1] === "Kushala Diru SP Red"; });
  const healthSp = index.decorations.find(function (d) { return d[1] === "Health SP β"; })[0];
  check(index.pieceFields[17] === "sp" && pieces.chest.fields[17] === "sp" && spRow && spRow[17] === 1 && helm[17] === 0 &&
        SP_DECO.has(healthSp) && SP_DECO.size === 130 &&
        SLOTS.reduce(function (n, s) { return n + pieces[s].pieces.filter(function (r) { return r[17]; }).length; }, 0) === 903,
        "the data has the SP column (903 SP pieces) and 130 SP decorations, Health SP β one of them");
  const spIn = Calc.compute({ armour: [["chest", spRow[0], spRow[8], [healthSp]]] }, ctxWith());
  check(spIn.problems.length === 0 && spIn.calc.points[rules.treeOf(Object.keys(rules.raw.skills).map(Number).find(function (k) { return rules.raw.skills[k].name === "Health+50"; }))] >= 40,
        "Health SP β in an SP piece is legal and gives its points: " + spIn.problems.join("; "));
  const spOut = Calc.compute({ armour: [["head", helm[0], helm[8], [healthSp]]] }, ctxWith());
  check(spOut.problems.length === 1 && /is an SP decoration: it goes only in SP armour/.test(spOut.problems[0]),
        "Health SP β in a non-SP piece is refused: " + spOut.problems.join("; "));
  const spWeapon = Calc.compute({ weapon: [7, 31, [], [healthSp]], armour: [] }, ctxWith());
  check(spWeapon.problems.some(function (p) { return /is an SP decoration/.test(p); }), "Health SP β on a weapon is refused: " + spWeapon.problems.join("; "));
  check(cuffs([PZ4], 30).notes.some(function (n) { return /G cuff.*GR 50/.test(n); }) &&
        !cuffs([PZ4], 50).notes.some(function (n) { return /G cuff/.test(n); }) && !cuffs([PZ4]).notes.some(function (n) { return /G cuff/.test(n); }),
        "a G cuff says it needs GR 50 when the hunter's GR is under it");
  const hunter = function (band, gr) { return Rank.hunter({ band: band, gr: gr }, index.rank.bands); };
  check(Rank.itemFits(items[SC1], hunter(5, 0)) && !Rank.itemFits(it, hunter(5, 0)) && !Rank.itemFits(it, hunter(7, 30)) &&
        Rank.itemFits(it, hunter(7, 50)) && !Rank.itemFits(items[HIDEN_G], hunter(7, 49)),
        "cuffs by rank: an HR hunter gets non-G cuffs (SC1), G cuffs (PZ4, Hiden) need GR 50");
  let size = { 0: 0, 1: 0, 2: 0 }, kinds = { S: 0, P: 0, H: 0 }, n = 0;
  index.decorations.forEach(function (d) { if (d[2] === "c") { n++; size[d[3]]++; kinds[d[9]]++; } });
  check(n > 3000 && kinds.H === size[0] && size[0] >= 130 && size[1] > 1000 && size[2] > 1000,
        "the cuff list has the S, P and Hiden cuffs by size " + JSON.stringify({ n: n, size: size, kinds: kinds }));
})();

/* ---- the skill limit (hvmhfz_re part 361 "EndgameLimits"): which armour counts, GR Armor Sigils on Tower armour,
   Skill Slots Up from all seven Zenith sources, a Hiden cuff's slot and its Tech skill shown apart ---- */
(function () {
  const series = function (name) {
    return SLOTS.map(function (slot) {
      const p = pieces[slot].pieces.find(function (r) { return r[1].indexOf(name + " ") === 0 && r[11]; });
      return [slot, p[0], p[8], []];
    });
  };
  const lim = function (set) { return Calc.compute(set, ctxWith()); };
  const pietra = lim({ armour: series("Pietra GF") });
  check(pietra.limit.limit === 12 && pietra.limit.shownLimit === 12 && !pietra.limit.notCounting.length,
        "5 Pietra GF: limit 12 " + JSON.stringify(pietra.limit));
  const varusa = lim({ armour: series("Varusa GX") });
  check(varusa.limit.limit === 10 && varusa.limit.notCounting.length === 5, "5 Varusa GX: limit 10, the five named as not counting");
  const GR_SIGIL = 11452, DEF_SIGIL = 11449;
  check(items[GR_SIGIL] && items[GR_SIGIL].kind === "a" && items[GR_SIGIL].slots === 2 && items[GR_SIGIL].firstTree === 10,
        "GR Armor Sigil is an armour Sky Corridor Sigil of size 2, type 10");
  [[2, 10], [3, 11], [5, 12]].forEach(function (t) {
    const a = series("Ranvuo GX");
    for (let i = 0; i < t[0]; i++) a[i][3] = [GR_SIGIL];
    const r = lim({ armour: a });
    check(r.problems.length === 0 && r.limit.limit === t[1] && r.limit.parts.tower_plates === t[0] &&
          r.limit.notCounting.length === 5 - t[0],
          "Ranvuo GX with a GR Armor Sigil on " + t[0] + " pieces: limit " + t[1] + " (" + r.limit.limit + ") " + r.problems.join("; "));
  });
  const defSigils = series("Ranvuo GX");
  defSigils.forEach(function (a) { a[3] = [DEF_SIGIL]; });
  check(lim({ armour: defSigils }).limit.limit === 10, "Defense UP Sigils on Sky Corridor armour add nothing to the limit");
  const tooBig = series("Ranvuo GX");
  tooBig[0][3] = [GR_SIGIL, attackG[0], attackG[0]];
  check(lim({ armour: tooBig }).problems.some(function (p) { return /need 4 slots, it has 3/.test(p); }),
        "an armour sigil's size counts with the decorations' against the piece's slots");
  const onPietra = series("Pietra GF");
  onPietra[0][3] = [GR_SIGIL];
  const rp = lim({ armour: onPietra });
  check(rp.problems.some(function (p) { return /goes only on Sky Corridor armour/.test(p); }) && rp.limit.parts.tower_plates === 0,
        "an armour Sky Corridor Sigil on other armour is refused: " + rp.problems.join("; "));
  // five Z pieces with Skill Slots Up+1, a Skill Slots Up+1 weapon and Skill Slots Up SZ as the cuff: 12 + 7 = 19
  const z = SLOTS.map(function (slot) {
    const p = pieces[slot].pieces.find(function (r) { return r[15] === 1 && (r[14] & 2) && r[11]; });
    return [slot, p[0], 1, []];
  });
  let wcls = -1, wid = 0;
  weaponTypes.some(function (t) {
    const list = weapons(t.class);
    const id = Object.keys(list).find(function (k) { return list[k].zenith === 1; });
    if (id) { wcls = t.class; wid = Number(id); }
    return !!id;
  });
  const SZ = 13879;
  const zs = { weapon: [wcls, wid, [], []], armour: z, cuffs: [SZ] };
  const r19 = lim(zs);
  check(items[SZ].kind === "c" && r19.problems.length === 0 && r19.limit.limit === 19 && r19.limit.shownLimit === 19 &&
        r19.limit.parts.skill_slots_up === 7 && r19.zenithSources === 7,
        "Z set + Skill Slots Up SZ cuff: limit 19 from the 7 Zenith sources " + JSON.stringify(r19.limit) + " " + r19.problems.join("; "));
  // + the strongest Hiden cuff of that weapon class's Tech tree: 20 in game, its Tech skill listed apart, 19 of 19 shown
  const tech = Number(Object.keys(rulesJson.rules.tech_trees).find(function (k) { return rulesJson.rules.tech_trees[k] === wcls; }));
  const hiden = index.decorations.filter(function (d) { return d[2] === "c" && d[3] === 0 && d[4].length && d[4][0][0] === tech; })
    .sort(function (a, b) { return b[4][0][1] - a[4][0][1]; })[0];
  const r20 = lim({ weapon: zs.weapon, armour: z, cuffs: [SZ, hiden[0]] });
  const techSkill = r20.active.filter(function (s) { return s.hidenCuff; });
  check(r20.problems.length === 0 && r20.limit.limit === 20 && r20.limit.shownLimit === 19 && r20.limit.hidenTech === 1 &&
        techSkill.length === 1 && techSkill[0].tree === tech && r20.limit.shownCount === r20.limit.count - 1,
        "+ Hiden cuff " + hiden[1] + ": the game's limit 20, shown 19 with its Tech skill apart " + JSON.stringify(r20.limit));
})();

/* ---- a Tower weapon: sigils in the sigil places, the best Road gem of a tree gives its skill ---- */
let towerCls = -1, towerW = null;
weaponTypes.some(function (t) {
  const list = weapons(t.class);
  const id = Object.keys(list).find(function (k) { return list[k].tower && list[k].slots < 3 && !list[k].zenith; });
  if (id) { towerCls = t.class; towerW = list[id]; return true; }
  return false;
});
const gem = index.decorations.find(function (d) {
  if (d[2] !== "g" || !d[4].length) return false;
  return rules.skillFor(d[4][0][0], d[4][0][1]) > 0;
});
check(towerW && gem, "found a Sky Corridor weapon and a Road gem that reaches a skill alone");
if (towerW && gem) {
  const sigil = index.sigils.find(function (s) { return s[6] !== rulesJson.rules.tower_zenith_marker; });
  const rt = Calc.compute({ weapon: [towerCls, towerW.id, [], [gem[0], sigil[0]]] }, ctxWith());
  const towerSkill = rules.skillFor(gem[4][0][0], gem[4][0][1]);
  check(rt.problems.length === 0 && same(rt.weaponSlots.ids.slice(0, towerW.slots).filter(Boolean), [sigil[0]]),
        "the sigil goes to a sigil place, the gem after it: " + JSON.stringify(rt.weaponSlots.ids) + " " + rt.problems.join("; "));
  check(rt.active.some(function (a) { return a.from === "tower" && a.skill === towerSkill; }) && rt.limit.count === 0 &&
        !rt.trees.length, "the Road gem's skill is on, outside the limit, and its points are not skill points");
}

/* ---- the page ---- */
const FAKE_WORKER = path.join(ROOT, "dev/fake-armor-search-worker.js");
// what /js/armor-search-worker.js serves: "fake" (the stand-in), "real" (the engine) or "none" (404, as on a site
// without the engine)
let engine = "fake";
function serve() {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
    ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".gif": "image/gif" };
  const srv = http.createServer(function (req, res) {
    let p = decodeURIComponent(req.url.split("?")[0].split("#")[0]);
    if (p.endsWith("/")) p += "index.html";
    let file = path.join(ROOT, p);
    if (p === "/js/armor-search-worker.js" && engine !== "real") file = engine === "fake" ? FAKE_WORKER : path.join(ROOT, "no such file");
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    if (req.method === "HEAD") { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(function (resolve) { srv.listen(0, "127.0.0.1", function () { resolve(srv); }); });
}

// The first fake result (dev/fake-armor-search-worker.js) for a Long Sword query, as the page normalizes it.
const fakeSet0 = Calc.normalize({ weapon: [7, 31, [], []], armour: [["head", 29, 7, [attackG[0]]], ["chest", 32, 7, []],
  ["legs", 33, 7, []]], cuffs: [] });
const fake0 = Calc.compute(fakeSet0, ctxWith());
const attackTree = rulesJson.trees.find(function (t) { return t.name === "Attack"; });
const attackLarge = attackTree.levels.find(function (l) { return l[0] === 25; });   // [25, skill]
const fake0Free = fake0.pieces.reduce(function (n, p) { return n + (p.piece ? p.slots.value - p.decos.used : 0); }, 0) +
  (fake0.weaponSlots ? fake0.weaponSlots.capacity - fake0.weaponSlots.used : 0);
const fake0Met = fake0.active.some(function (s) { return !s.dropped && s.works && s.tree === attackTree.id && s.total >= 25; });

// PART=page-desktop | page-phone | real-desktop | real-phone runs one browser part (the data checks above always
// run), so the four can run side by side; without PART everything runs.
const PARTS = ["page-desktop", "page-phone", "real-desktop", "real-phone"];
const PART = process.env.PART || "";
if (PART && PARTS.indexOf(PART) === -1) { console.log("PART is one of " + PARTS.join(", ")); process.exit(2); }
function views(kind) {
  return [{ name: "desktop", width: 1600, height: 1000 }, { name: "phone", width: 390, height: 844 }]
    .filter(function (w) { return !PART || PART === kind + "-" + w.name; });
}

async function run(chromium) {
  const srv = await serve();
  const base = "http://127.0.0.1:" + srv.address().port;
  const browser = await chromium.launch();
  const shots = process.env.SHOTS;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  try {
    for (const view of views("page")) {
      const V = view.name;
      const phone = V === "phone";
      engine = "fake";
      const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: phone ? 2 : 1 });
      const pg = await ctx.newPage();
      const errors = [];
      pg.on("pageerror", function (e) { errors.push(e.message); });
      await pg.route(/api\.hvmhfz\.eclipseforge\.xyz/, function (rt) { rt.abort(); });
      await pg.addInitScript(function () {
        localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
        // record what the page sends the search worker
        window.__sbSent = [];
        const post = Worker.prototype.postMessage;
        Worker.prototype.postMessage = function (m) { window.__sbSent.push(JSON.parse(JSON.stringify(m))); return post.apply(this, arguments); };
      });
      async function noSideways(what) {
        const over = await pg.evaluate(function () {
          const m = document.querySelector("main") || document.body;
          return Math.max(m.scrollWidth - m.clientWidth, Math.ceil(m.getBoundingClientRect().right - document.documentElement.clientWidth));
        });
        check(over <= 0, V + " " + what + ": no sideways scrolling (" + over + " px)");
      }
      async function shot(name, full) {
        if (!shots) return;
        const nav = await pg.addStyleTag({ content: ".site-nav{position:static !important}" });   // no header over a full-page picture
        await pg.screenshot({ path: path.join(shots, V + "-" + name + ".png"), fullPage: full !== false });
        await nav.evaluate(function (n) { n.remove(); });
      }
      const modalOpen = function () { return pg.evaluate(function () { return !!document.querySelector("#sb-modal[open]"); }); };
      // close the modal (Escape) and wait until it is gone and the address holds the set again
      async function closeModal() {
        if (!(await modalOpen())) return;
        await pg.keyboard.press("Escape");
        await pg.waitForFunction(function () { return !document.querySelector("dialog[open]") && /#s=/.test(location.hash); });
      }
      // open a card's or socket's list (in the modal), search it and use the row with exactly this name; a list
      // that stays open (the next free socket) is closed
      async function pick(focusKey, typed, exact) {
        await closeModal();
        await pg.click('[data-focus="' + focusKey + '"]');
        await pg.waitForSelector("#sb-modal[open] #sb-list .sb-search");
        await pg.fill("#sb-list .sb-search", typed);
        const use = '#sb-list tr:has(.sb-row-name:text-is("' + exact + '")) .sb-use';
        await pg.waitForSelector(use);
        await pg.click(use);
        await pg.waitForTimeout(50);
        await closeModal();
      }
      // a filled card opens its piece view; Change opens the list on top of it
      async function openList(slot) {
        await closeModal();
        await pg.click('[data-focus="' + slot + '|piece"]');
        await pg.waitForSelector("#sb-modal[open] #sb-slot");
        await pg.click('[data-focus="sheet|change"]');
        await pg.waitForSelector('#sb-list[data-kind="piece"] .sb-search');
      }
      async function filtersOpen() {
        if (!(await pg.evaluate(function () { return document.getElementById("sb-filters").open; }))) await pg.click('[data-focus="list|filters"]');
        await pg.waitForSelector('#sb-filters[open] [data-focus="filter|band|0"]');
      }
      const setInAddress = function () {
        return pg.evaluate(function () { return location.hash; }).then(function (h) { return Calc.decode(/s=([A-Za-z0-9_-]+)/.exec(h)[1]); });
      };
      const loaded = [];
      pg.on("request", function (req) { if (/\/data\/armor\/\w+\.json/.test(req.url())) loaded.push(req.url().split("/").pop()); });

      await pg.goto(base + "/set-builder.html", { waitUntil: "load" });
      await pg.waitForSelector("#sb-app[data-ready]");
      check(!loaded.some(function (f) { return SLOTS.indexOf(f.replace(".json", "")) !== -1; }), V + " no slot list loads before it is opened");
      check((await pg.textContent("#sb-data")).indexOf(index.version) !== -1, V + " names the data version");
      check(await pg.$('a[href="https://d0t-execute.github.io/frontier-set-searcher/"]') !== null && await pg.$("iframe") === null,
            V + " the other searcher is a link, not embedded");
      check(await pg.isVisible("#sb-start-class") && await pg.isVisible("#sb-start-find") && (await pg.$$eval(".sb-start-quick .sb-chip", function (n) { return n.length; })) >= 4,
            V + " an empty set offers a weapon class, Find sets and one-skill searches");
      check(!(await modalOpen()) && (await pg.$$eval("#sb-editor .sb-card", function (n) { return n.length; })) === 7,
            V + " the main view is the set: weapon, five pieces and cuffs as cards, no list until one is opened");
      await shot("empty", false);

      // the weapon class tiles in the modal (focus in it, the page behind inert), weapon, head piece with its details
      // and the compare preview, decoration socket, cuff
      await pg.click("#sb-start-class");
      await pg.waitForSelector("#sb-modal[open] #sb-list .sb-class");
      check(await pg.$$eval("#sb-list .sb-class", function (n) { return n.length; }) === weaponTypes.length,
            V + " Choose a weapon class opens the class tiles in the modal");
      const geo = await pg.evaluate(function () {
        const d = document.getElementById("sb-modal").getBoundingClientRect();
        return { l: d.left, t: d.top, w: d.width, h: d.height, vw: document.documentElement.clientWidth, vh: innerHeight,
                 inModal: document.getElementById("sb-modal").contains(document.activeElement), title: document.getElementById("sb-modal-title").textContent };
      });
      check(geo.inModal && /class/i.test(geo.title), V + " the modal takes the focus and names the list " + JSON.stringify(geo));
      if (phone) check(geo.l <= 0 && geo.t <= 0 && geo.w >= geo.vw - 1 && geo.h >= geo.vh - 1, V + " the modal is a full-screen sheet " + JSON.stringify(geo));
      else check(geo.l > 20 && geo.w < geo.vw - 40 && geo.t > 10, V + " the modal is a centred window " + JSON.stringify(geo));
      await shot("modal-classes", false);
      await pg.click('[data-focus="list|class|7"]');
      await pg.waitForSelector('#sb-list[data-kind="weapon"] .sb-search');
      check(await pg.evaluate(function () { return document.activeElement && document.activeElement.classList.contains("sb-search"); }),
            V + " a list opens with its search box focused");
      // Enter in the search uses the first row
      await pg.fill("#sb-list .sb-search", "Black Katana Mk.Ⅲ");
      await pg.waitForFunction(function () { const n = document.querySelector("#sb-list .sb-row-name"); return n && n.textContent === "Black Katana Mk.Ⅲ"; });
      await pg.press("#sb-list .sb-search", "Enter");
      await pg.waitForSelector('[data-focus="weapon|id"]:text("Black Katana")');
      await pg.waitForFunction(function () { return !document.querySelector("dialog[open]"); });
      check(true, V + " Enter in a list's search uses its first row and closes the modal");
      await pg.click('[data-focus="head|piece"]');
      await pg.waitForSelector('#sb-list[data-kind="piece"] .sb-search');
      await pg.fill("#sb-list .sb-search", "Rathalos Helm");
      const helmRow = '#sb-list .sb-pick:has(.sb-row-name:text-is("Rathalos Helm"))';
      await pg.waitForSelector(helmRow);
      const helmDef = rules.defenceAt({ defence: helm[3], def_growth: helm[12] }, helm[8]);
      if (!phone) {
        await pg.hover(helmRow);
        await pg.waitForSelector("#sb-preview .sb-delta");
        const preview = await pg.textContent("#sb-preview");
        check(new RegExp("Def \\+" + helmDef + "(?!\\d)").test(preview), V + " pointing at a piece previews the defence it adds: " + preview);
      } else {
        check(!(await pg.isVisible("#sb-preview")), V + " no pointer, no preview box: the row's details show it");
      }
      await shot("modal-list", false);
      await pg.click(helmRow);
      await pg.waitForSelector("#sb-detail");
      const detail = await pg.evaluate(function () {
        const d = document.getElementById("sb-detail");
        return { name: d.querySelector(".sb-detail-name").textContent, delta: d.querySelector(".sb-delta").textContent,
                 facts: Array.from(d.querySelectorAll(".sb-fact")).map(function (f) { return f.textContent; }).join(" | "),
                 points: Array.from(d.querySelectorAll(".sb-detail-points li")).map(function (li) { return li.textContent; }),
                 focus: document.activeElement && document.activeElement.id, back: !document.querySelector("#sb-modal .hv-modal-back").hidden };
      });
      const helmPoints = helm[9].map(function (s) { return rules.tree(s[0]).name + (s[1] > 0 ? "+" : "") + s[1]; });
      check(detail.name === "Rathalos Helm" && new RegExp("Def \\+" + helmDef + "(?!\\d)").test(detail.delta) &&
            new RegExp(helmDef + " at Lv " + helm[8]).test(detail.facts) && /Resistances/.test(detail.facts) && /Rank to craft/.test(detail.facts) &&
            same(detail.points, helmPoints) && detail.focus === "sb-detail-use" && detail.back,
            V + " a row's details: defence by level, slots, resistances, rank, skill points, what it changes; Use focused " + JSON.stringify(detail));
      await pg.waitForSelector("#sb-detail .mat-ways, #sb-detail .sb-detail-mats .note-text:text('did not load')");
      check(await pg.$("#sb-detail .mat-ways .mat-list a.src-mat") !== null, V + " the details list the piece's materials");
      await shot("modal-detail", false);
      await pg.click("#sb-detail-use");
      await pg.waitForFunction(function () { return !document.querySelector("dialog[open]"); });
      check(loaded.indexOf("head.json") !== -1 && loaded.indexOf("legs.json") === -1, V + " only the opened slot's list loaded");
      check(await pg.evaluate(function () { return document.activeElement && document.activeElement.getAttribute("data-focus"); }) === "head|piece",
            V + " closing the modal gives the focus back to the card");
      await pg.waitForSelector('[data-focus="head|deco|0"]');
      // a decoration moves on to the next free socket and stays open
      await pg.click('[data-focus="head|deco|0"]');
      await pg.fill("#sb-list .sb-search", "Attack G");
      await pg.click('#sb-list tr:has(.sb-row-name:text-is("Attack G")) .sb-use');
      await pg.waitForFunction(function () { return /slot 2/.test(document.getElementById("sb-modal-title").textContent); });
      check(/Attack G is in slot 1/.test(await pg.textContent("#sb-list")), V + " a decoration moves on to the next free socket and says so");
      await closeModal();
      await pick("cuff|0", "SnS", "SnS・G");
      const fromPage = await setInAddress();
      check(fromPage && same(fromPage.armour[0], ["head", helm[0], helm[8], [attackG[0]]]) &&
            fromPage.weapon[1] === katana[0] && same(fromPage.cuffs, [snsCuff[0]]), V + " the address holds the set");
      const shown = await pg.evaluate(function () {
        return { def: document.querySelector(".sb-stats").getAttribute("data-defence"),
                 skills: Array.from(document.querySelectorAll("#sb-active .sb-skill")).map(function (li) { return Number(li.getAttribute("data-skill")); }),
                 idle: Array.from(document.querySelectorAll("#sb-active .sb-skill.is-idle")).map(function (li) { return li.textContent; }),
                 trees: Array.from(document.querySelectorAll("#sb-trees .sb-tree")).map(function (li) {
                   return [Number(li.getAttribute("data-tree")), li.querySelector(".sb-tree-pts").textContent]; }),
                 socket: (document.querySelector('[data-focus="head|deco|0"]') || {}).textContent };
      });
      check(Number(shown.def) === r.defence.total, V + " defence shown = calculator (" + shown.def + ")");
      check(same(shown.skills, r.active.map(function (a) { return a.skill; })), V + " active skills shown = calculator");
      check(same(shown.trees, r.trees.map(function (t) { return [t.tree, (t.total > 0 ? "+" : "") + t.total]; })), V + " one bar per tree with its points");
      check(shown.idle.some(function (t) { return /no effect with Long Sword/.test(t); }), V + " SnS Tech marked no effect");
      check(/Attack G/.test(shown.socket || ""), V + " the decoration sits in the head's first socket");
      await noSideways("set");
      const layout = await pg.evaluate(function () {
        const box = function (id) { const b = document.getElementById(id).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width }; };
        return { cards: box("sb-editor"), skills: box("sb-summary"), tabs: document.querySelectorAll(".sb-tab").length };
      });
      if (!phone) {
        check(layout.skills.l >= layout.cards.r - 1 && layout.skills.w > 0 && layout.tabs === 2, V + " cards and summary side by side " + JSON.stringify(layout));
      } else {
        check(layout.skills.w > 0 && layout.skills.t >= layout.cards.b - 1 && layout.tabs === 2, V + " the summary under the cards, no Skills tab " + JSON.stringify(layout));
        // a finger's size: every button and field on the main view at least 40 px tall (links inside text aside)
        const small = await pg.evaluate(function () {
          return Array.from(document.querySelectorAll("#sb-app button, #sb-app input:not([type=checkbox]), #sb-app summary, #sb-summary a"))
            .filter(function (b) { return b.offsetParent !== null && !b.closest(".sb-find"); })
            .map(function (b) { const q = b.getBoundingClientRect(); return [b.getAttribute("data-focus") || b.className, Math.round(q.height)]; })
            .filter(function (x) { return x[1] < 40; });
        });
        check(!small.length, V + " every control on the main view is at least 40 px tall " + JSON.stringify(small.slice(0, 8)));
      }
      await shot("set", false);

      // the piece view of a filled card: level pips, decorations, change, remove
      await pg.click('[data-focus="head|piece"]');
      await pg.waitForSelector("#sb-modal[open] #sb-slot");
      check(await pg.$$eval('#sb-slot [data-focus^="head|level|"]', function (n) { return n.length; }) === helm[8] &&
            /Attack G/.test(await pg.textContent('#sb-slot [data-focus="sheet|head|deco|0"]')) && await pg.isVisible('[data-focus="sheet|remove"]'),
            V + " a filled card opens its piece: level, decorations, change, remove");
      await shot("modal-piece", false);
      // the phone's Back closes the modal, not the page; the set stays
      const before = await pg.evaluate(function () { return location.href; });
      await pg.goBack();
      await pg.waitForFunction(function () { return !document.querySelector("dialog[open]"); });
      check(await pg.evaluate(function () { return location.href; }) === before && Number(await pg.getAttribute(".sb-stats", "data-defence")) === r.defence.total,
            V + " Back closes the modal and stays on the page with the set");

      // sorting and a skill tree's name as the search
      await openList("head");
      await pg.fill("#sb-list .sb-search", "");
      await pg.waitForSelector('#sb-list th[aria-sort="descending"] [data-focus="list|sort|def"]');
      await pg.click('[data-focus="list|sort|def"]');
      await pg.waitForSelector('#sb-list th[aria-sort="ascending"] [data-focus="list|sort|def"]');
      const defs = await pg.$$eval("#sb-list tbody tr", function (rows) { return rows.slice(0, 20).map(function (tr) { return Number(tr.children[2].textContent); }); });
      check(defs.length === 20 && defs.every(function (d, i) { return !i || defs[i - 1] <= d; }), V + " Def sorts lowest first on a click " + defs.join(","));
      await pg.fill("#sb-list .sb-search", "Attack");
      await pg.waitForSelector('[data-focus="list|sort|pts"]');
      const pts = await pg.$$eval("#sb-list tbody tr", function (rows) {
        const col = Array.from(document.querySelectorAll("#sb-list thead th")).findIndex(function (th) { return th.textContent.indexOf("Attack") === 0; });
        return rows.slice(0, 30).map(function (tr) { return Number(tr.children[col].textContent); });
      });
      check(pts.length > 5 && pts[0] > 0 && pts.every(function (v, i) { return v !== 0 && (!i || pts[i - 1] >= v); }),
            V + " a tree name lists pieces with its points, best first " + pts.slice(0, 8).join(","));
      // a skill's name, or the start of one tree's names, lists the same way (player report, 16 Nov: "typing Attack
      // should list every decoration ... that gives Attack points, sorted by points")
      const treePoints = function (tree) {
        return pg.$$eval("#sb-list tbody tr", function (rows, tree) {
          const col = Array.from(document.querySelectorAll("#sb-list thead th")).findIndex(function (th) { return th.textContent.indexOf(tree) === 0; });
          return col < 0 ? [] : rows.slice(0, 30).map(function (tr) { return Number(tr.children[col].textContent); });
        }, tree);
      };
      const byPoints = function (list) { return list.length > 3 && list[0] > 0 && list.every(function (v, i) { return v !== 0 && (!i || list[i - 1] >= v); }); };
      for (const typed of [["Attack Up Large", "Attack"], ["attack up", "Attack"], ["Evasion+2", "Evasion"], ["razor sharp", "Sharpness"]]) {
        await pg.fill("#sb-list .sb-search", typed[0]);
        await pg.waitForFunction(function (tree) {
          return Array.from(document.querySelectorAll("#sb-list thead th")).some(function (th) { return th.textContent.indexOf(tree) === 0; });
        }, typed[1]);
        const got = await treePoints(typed[1]);
        check(byPoints(got), V + " \"" + typed[0] + "\" lists pieces with " + typed[1] + " points, best first " + got.slice(0, 8).join(","));
      }

      // the hunter's rank (the list's Filters): each row shows the smithy's rank; a band, a GR and a GSR filter the list
      await pg.fill("#sb-list .sb-search", "");
      await filtersOpen();
      const count = async function () { return Number((await pg.textContent("#sb-list-count")).replace(/\D/g, "")); };
      const anyRank = await count();
      const rankTexts = function () { return pg.$$eval("#sb-list tbody .sb-col-rank", function (tds) { return tds.map(function (td) { return td.textContent; }); }); };
      const allRanks = await rankTexts();
      check(allRanks.length > 20 && allRanks.every(function (t) { return /^((HR band \d|GR \d+)( · GSR \d+ .+)?|GSR \d+ .+|–)$/.test(t); }) &&
            allRanks.some(function (t) { return /^GR \d+$/.test(t); }), V + " the list shows each piece's craft rank " + allRanks.slice(0, 3).join(", "));
      // G-rank upgrades of HR pieces need GR 1 (hvmhfz_re part 200 put them at their line's HR band): an HR hunter
      // does not see them
      await pg.fill("#sb-list .sb-search", "Uragaan GX");
      await pg.waitForFunction(function () { return document.querySelectorAll("#sb-list tbody .sb-col-rank").length > 0; });
      const gx = await rankTexts();
      check(gx.length > 0 && gx.every(function (t) { return t === "GR 1"; }), V + " Uragaan GX pieces need GR 1 " + gx.join(", "));
      await pg.click('[data-focus="filter|band|5"]');
      await pg.waitForSelector('[data-focus="filter|band|5"][aria-pressed="true"]');
      await pg.waitForFunction(function () { return !document.querySelector("#sb-list tbody .sb-col-rank"); });
      check(/up to HR100-299/.test(await pg.textContent("#sb-filters .sb-list-filters-now")), V + " the Filters line says the rank");
      await pg.fill("#sb-list .sb-search", "");
      await pg.waitForFunction(function () { return document.querySelectorAll("#sb-list tbody .sb-col-rank").length > 20; });
      const band5 = await rankTexts();
      check(band5.every(function (t) { return /^(HR band [1-5]( · GSR \d+ .+)?|GSR \d+ .+)$/.test(t); }) && !band5.some(function (t) { return /GSR/.test(t); }),
            V + " HR100-299 lists no G-rank row and no GSR piece " + band5.slice(0, 4).join(", "));
      await pg.click('[data-focus="filter|band|3"]');
      await pg.waitForSelector('[data-focus="filter|band|3"][aria-pressed="true"]');
      const band3 = await rankTexts();
      check(band3.length > 20 && band3.every(function (t) { return /^HR band [123]$/.test(t); }) && (await count()) < anyRank,
            V + " HR band 3 lists only pieces of bands 1-3 " + band3.slice(0, 4).join(", "));
      await pg.click('[data-focus="filter|band|7"]');
      await pg.fill('[data-focus="filter|gr"]', "100");
      await pg.press('[data-focus="filter|gr"]', "Enter");
      await pg.waitForFunction(function () { return Array.from(document.querySelectorAll("#sb-list tbody .sb-col-rank")).some(function (td) { return /^GR /.test(td.textContent); }); });
      const gr100 = await rankTexts();
      check(gr100.every(function (t) { var m = /^GR (\d+)/.exec(t); return !m || Number(m[1]) <= 100; }), V + " GR 100 lists G rows up to GR 100");
      await pg.click('[data-focus="filter|band|0"]');
      await pg.fill("#sb-list .sb-search", "Kensei");
      await pg.waitForFunction(function () { return document.querySelector("#sb-list tbody .sb-craft.is-warn"); });
      check(/GSR \d+ /.test(await pg.textContent("#sb-list tbody .sb-craft.is-warn")), V + " a GSR piece is marked while no GSR is given");
      await pg.fill('[data-focus="filter|gsr"]', "0");
      await pg.press('[data-focus="filter|gsr"]', "Enter");
      await pg.waitForFunction(function () { return !document.querySelector("#sb-list tbody .sb-craft.is-warn"); });
      check(!(await rankTexts()).some(function (t) { return /GSR/.test(t); }), V + " GSR 0 leaves out every GSR piece");
      await pg.fill('[data-focus="filter|gsr"]', "");
      await pg.press('[data-focus="filter|gsr"]', "Enter");
      await pg.fill("#sb-list .sb-search", "");
      await pg.waitForFunction(function (n) { return Number(document.getElementById("sb-list-count").textContent.replace(/\D/g, "")) === n; }, anyRank);

      // the decoration list: a skill's name lists decorations with its points, best first; an HR hunter gets no
      // G-rank or Zenith decoration and no cuff
      await closeModal();
      await pg.click('[data-focus="head|deco|0"]');
      await pg.waitForSelector('#sb-list[data-kind="deco"] .sb-search');
      await pg.fill("#sb-list .sb-search", "Attack Up Large");
      await pg.waitForFunction(function () { return Array.from(document.querySelectorAll("#sb-list thead th")).some(function (th) { return th.textContent.indexOf("Attack") === 0; }); });
      const decoPts = await treePoints("Attack");
      check(byPoints(decoPts), V + " \"Attack Up Large\" lists decorations with Attack points, best first " + decoPts.slice(0, 8).join(","));
      await shot("list-skill-name", false);
      const decoNames = function () { return pg.$$eval("#sb-list tbody .sb-row-name", function (n) { return n.map(function (x) { return x.textContent; }); }); };
      check((await decoNames()).some(function (n) { return / G(F|X)?\d*$/.test(n); }), V + " G-rank decorations listed with no rank set");
      await filtersOpen();
      await pg.click('[data-focus="filter|band|5"]');
      await pg.waitForSelector('[data-focus="filter|band|5"][aria-pressed="true"]');
      const hrDecos = await decoNames();
      check(hrDecos.length > 3 && hrDecos.every(function (n) { return HR5_NAMES.has(n) && !/ G[FX]\d*$/.test(n); }),
            V + " HR100-299: only decorations of that rank " + hrDecos.slice(0, 5).join(", "));
      await closeModal();
      await pg.click('[data-focus="cuff|0"]');
      await pg.waitForSelector('#sb-list[data-kind="cuff"]');
      const hrCuffs = await pg.$$eval("#sb-list tbody tr:not(.is-current)", function (n) { return n.map(function (x) { return Number(x.getAttribute("data-id")); }); });
      check(hrCuffs.length > 50 && !hrCuffs.some(function (id) { return !items[id] || items[id].kind !== "c" || items[id].gCuff; }),
            V + " HR100-299: only cuffs that need no G Rank (" + hrCuffs.length + ")");
      await filtersOpen();
      await pg.click('[data-focus="filter|band|0"]');

      // cuff places (hvmhfz_re part 360): beside the Hiden cuff of place 1, another Hiden cuff is greyed with its
      // reason and S. Assault Up PZ4 (size 2) goes in; then beside PZ4 only a Hiden cuff fits (no points left)
      await closeModal();
      await pg.click('[data-focus="cuff|1"]');
      await pg.waitForSelector('#sb-list[data-kind="cuff"] .sb-search');
      check(/A cuff takes 1 or 2 of the 2 slots/.test(await pg.textContent("#sb-list .sb-list-sub")), V + " the cuff list says the 2-slot rule");
      await pg.fill("#sb-list .sb-search", "SnS");
      await pg.waitForSelector('#sb-list tr[data-id="16160"]');
      check(await pg.$('#sb-list tr.is-blocked[data-id="16160"] .sb-use[disabled]') &&
            /Only 1 Hiden cuff/.test(await pg.textContent('#sb-list tr[data-id="16160"] .sb-blocked')),
            V + " beside a Hiden cuff, another Hiden cuff is greyed: only 1 Hiden cuff");
      await pg.fill("#sb-list .sb-search", "PZ4");
      await pg.waitForSelector('#sb-list tr[data-id="15639"]');
      check(!(await pg.$('#sb-list tr.is-blocked[data-id="15639"]')) &&
            (await pg.textContent('#sb-list tr[data-id="15639"] td[data-label="Size"]')).trim() === "●●",
            V + " S. Assault Up PZ4 shows size 2 and fits beside the Hiden cuff");
      await shot("cuff-list-pz4", false);
      await pg.click('#sb-list tr[data-id="15639"] .sb-use');
      await pg.waitForFunction(function () { return !document.querySelector("#sb-modal[open]") || !document.querySelector('#sb-list[data-kind="cuff"]'); });
      await closeModal();
      const withPz4 = await setInAddress();
      check(same(withPz4.cuffs, [snsCuff[0], 15639]), V + " PZ4 is in the second cuff place " + JSON.stringify(withPz4.cuffs));
      check(/2\/2/.test(await pg.textContent('.sb-card[data-slot="cuffs"] .sb-socket-count')) &&
            !(await pg.$(".sb-problems")), V + " the cuff card counts 2 of 2 cuff slots, no problem");
      await shot("cuffs-pz4-card", false);
      await pg.click('[data-focus="cuff|0"]');
      await pg.waitForSelector('#sb-list[data-kind="cuff"] .sb-search');
      await pg.fill("#sb-list .sb-search", "SA1");
      await pg.waitForSelector("#sb-list tbody tr");
      const sa = await pg.$$eval("#sb-list tbody tr", function (n) {
        return n.map(function (x) { return [x.classList.contains("is-blocked"), (x.querySelector(".sb-blocked") || {}).textContent || ""]; });
      });
      check(sa.length > 0 && sa.every(function (x) { return x[0] && /Needs 2 cuff slots, none left/.test(x[1]); }),
            V + " beside PZ4, a size-2 cuff is greyed: " + JSON.stringify(sa.slice(0, 2)));
      await pg.fill("#sb-list .sb-search", "SnS");
      await pg.waitForSelector('#sb-list tr[data-id="16160"]');
      check(!(await pg.$('#sb-list tr.is-blocked[data-id="16160"]')), V + " beside PZ4, a Hiden cuff fits");
      await closeModal();
      await pg.click('[data-focus="cuff|1"]');
      await pg.waitForSelector("#sb-list-clear");
      await pg.click("#sb-list-clear");
      await closeModal();
      check(same((await setInAddress()).cuffs, [snsCuff[0]]), V + " the second cuff comes off again");
      await openList("head");
      await filtersOpen();

      // "What I can get": only what players can get at the hunter's rank (no character here: the rank picked)
      check(!(await pg.isChecked('[data-focus="filter|canget"]')), V + " What I can get starts off without a character");
      await pg.click('[data-focus="filter|obtainable"]');
      check(!(await pg.isChecked('[data-focus="filter|obtainable"]')), V + " Only what players can get unticks");
      await pg.click('[data-focus="filter|canget"]');
      check((await pg.isChecked('[data-focus="filter|canget"]')) && (await pg.isChecked('[data-focus="filter|obtainable"]')),
            V + " What I can get ticks Only what players can get too");
      await pg.click('[data-focus="filter|band|5"]');
      check(/Up to HR100-299 \(no G Rank\) · only what players can get/.test(await pg.textContent("#sb-canget-note")) &&
            (await pg.isChecked('[data-focus="filter|canget"]')), V + " What I can get says what it means: " + await pg.textContent("#sb-canget-note"));
      await closeModal();
      check(/up to HR100-299 · what I can get/.test(await pg.textContent("#sb-filters-now")), V + " the main view's line says the list filters");
      await pg.click("#sb-tab-find");
      if (!(await pg.evaluate(function () { return document.querySelector(".sb-find-filters").open; }))) await pg.click(".sb-find-filters-sum");
      check((await pg.isChecked('[data-focus="find|canget"]')) && /what I can get/.test(await pg.textContent(".sb-find-filters-now")),
            V + " Find sets shows the same What I can get");
      // the old rank row (band chips, GR, GSR) is folded under What I can get, the gear tiers come first (owner, 22 Dec
      // 2026); folded, its line says the rank set (here from the list filters)
      const rankFold = function () {
        return pg.evaluate(function () {
          const d = document.getElementById("sb-find-rank"), t = document.getElementById("sb-find-tiers");
          const chipBox = d && d.querySelector('[data-focus="find|band|5"]');
          return { open: !!(d && d.open), set: !!(d && d.classList.contains("is-set")), now: d ? d.querySelector(".sb-rank-fold-now").textContent : "",
                   chipShown: !!(chipBox && chipBox.checkVisibility()),
                   underCanGet: !!(d && d.parentNode.querySelector('[data-focus="find|canget"]')),
                   tiersFirst: !!(d && t && (t.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING)) };
        });
      };
      let rf = await rankFold();
      check(!rf.open && !rf.chipShown && rf.underCanGet && rf.tiersFirst && rf.set && rf.now === "up to HR100-299",
            V + " Find sets: the rank row is folded under What I can get, after the gear tiers, its line says the rank " + JSON.stringify(rf));
      await pg.click('[data-focus="find|canget"]');
      check(await pg.getAttribute('[data-focus="find|band|0"]', "aria-pressed") === "true", V + " unticking What I can get clears the rank");
      rf = await rankFold();
      check(!rf.open && !rf.set && rf.now === "any", V + " Find sets: with no rank the fold says any " + JSON.stringify(rf));
      // unfolded: the same controls; a GR (and GSR) typed shows on the line, and the fold stays open over re-renders
      await pg.click('[data-focus="find|rankfold"]');
      await pg.fill('[data-focus="find|gr"]', "500");
      await pg.dispatchEvent('[data-focus="find|gr"]', "change");
      await pg.fill('[data-focus="find|gsr"]', "300");
      await pg.dispatchEvent('[data-focus="find|gsr"]', "change");
      rf = await rankFold();
      check(rf.open && rf.chipShown && rf.set && rf.now === "up to GR 500, GSR 300" &&
            (await pg.getAttribute('[data-focus="find|band|7"]', "aria-pressed")) === "true" &&
            /up to GR 500 · GSR 300/.test(await pg.textContent(".sb-find-filters-now")),
            V + " Find sets: the unfolded rank row sets GR and GSR, the line says them " + JSON.stringify(rf));
      await pg.click('[data-focus="find|band|0"]');   // back to any rank (Any clears the GR) and no GSR, as before
      await pg.fill('[data-focus="find|gsr"]', "");
      await pg.dispatchEvent('[data-focus="find|gsr"]', "change");
      await pg.click('[data-focus="find|rankfold"]');
      rf = await rankFold();
      check(!rf.open && !rf.set && rf.now === "any", V + " Find sets: Any clears it and the rank row folds again " + JSON.stringify(rf));
      await pg.click("#sb-tab-equip");
      await pg.click('[data-focus="main|filters"]');
      await pg.waitForSelector('#sb-modal[open] [data-focus="filter|canget"]');
      check(!(await pg.isChecked('[data-focus="filter|canget"]')), V + " and the list filters' tick follows");
      await closeModal();

      await pg.reload({ waitUntil: "load" });
      await pg.waitForSelector("#sb-app[data-ready]");
      await pg.waitForSelector(".sb-skill", { state: "attached" });
      const again = await pg.evaluate(function () { return document.querySelector(".sb-stats").getAttribute("data-defence"); });
      check(Number(again) === r.defence.total, V + " a reload restores the set");
      check((await pg.textContent('[data-focus="head|piece"]')).indexOf("Rathalos Helm") !== -1, V + " the piece's name is back");

      // a level pip (the piece view): level 1 has no slots, so the decoration comes off
      await pg.click('[data-focus="head|piece"]');
      await pg.waitForSelector("#sb-modal[open] #sb-slot");
      await pg.click('[data-focus="head|level|1"]');
      await pg.waitForFunction(function () { return document.querySelector('[data-focus="head|level|1"][aria-pressed="true"]'); });
      let s1 = await setInAddress();
      check(s1.armour[0][2] === 1 && s1.armour[0][3].length === 0, V + " level 1 from its pip, the decoration that no longer fits is off " + JSON.stringify(s1.armour[0]));
      await pg.click('[data-focus="head|level|' + helm[8] + '"]');
      await pg.waitForFunction(function (l) { return document.querySelector('[data-focus="head|level|' + l + '"][aria-pressed="true"]'); }, helm[8]);
      await closeModal();
      check(/Lv 7\/7/.test(await pg.textContent('.sb-slot[data-slot="head"] .sb-card-lv')), V + " the card shows the level");

      // an old link (the address format of 15 Nov) opens the same set: this code must never change meaning
      const OLD_LINK = "eyJ2IjoxLCJkYXRhIjoidjEuMjkiLCJ3ZWFwb24iOls3LDMxLFtdLFs1MTAwXV0sImFybW91ciI6W1siaGVhZCIsMjksNyxbNTEwMF1dLFsiY2hlc3QiLDAsMSxbXV0sWyJhcm1zIiwwLDEsW11dLFsid2Fpc3QiLDAsMSxbXV0sWyJsZWdzIiwwLDEsW11dXSwiY3VmZnMiOlsxNjE2MV19";
      const oldSet = { v: 1, data: "v1.29", weapon: [7, 31, [], [5100]], armour: [["head", 29, 7, [5100]], ["chest", 0, 1, []], ["arms", 0, 1, []],
                       ["waist", 0, 1, []], ["legs", 0, 1, []]], cuffs: [16161] };
      check(same(Calc.decode(OLD_LINK), oldSet), "the old link's code still decodes to its set");
      await pg.goto(base + "/set-builder.html#s=" + OLD_LINK, { waitUntil: "load" });
      await pg.waitForSelector("#sb-app[data-ready]");
      await pg.waitForSelector(".sb-skill", { state: "attached" });
      const oldR = Calc.compute(oldSet, ctxWith());
      check(Number(await pg.getAttribute(".sb-stats", "data-defence")) === oldR.defence.total &&
            (await pg.textContent('[data-focus="head|piece"]')) === "Rathalos Helm" && /Black Katana/.test(await pg.textContent('[data-focus="weapon|id"]')) &&
            (await pg.evaluate(function () { return location.hash; })) === "#s=" + OLD_LINK, V + " an old link opens the same set and keeps its address");
      await pg.goBack();
      await pg.waitForSelector("#sb-app[data-ready]");
      await pg.waitForSelector(".sb-skill", { state: "attached" });

      // SP decorations are offered only for an SP piece's slots: not for the Rathalos Helm, not on the weapon
      const spChest = byName(pieces.chest.pieces, "Kushala Diru SP Red");
      const spSet = { v: 1, data: "v1.29", weapon: [7, 31, [], []], armour: [["head", 29, 7, []], ["chest", spChest[0], spChest[8], []], ["arms", 0, 1, []],
                      ["waist", 0, 1, []], ["legs", 0, 1, []]], cuffs: [] };
      await pg.goto(base + "/set-builder.html#s=" + Calc.encode(spSet), { waitUntil: "load" });
      await pg.waitForSelector("#sb-app[data-ready]");
      const offered = async function (socket) {
        await pg.click('[data-focus="' + socket + '"]');
        await pg.waitForSelector('#sb-list[data-kind="deco"] .sb-search');
        await pg.fill("#sb-list .sb-search", "SP β");
        await pg.waitForFunction(function () {
          return Array.from(document.querySelectorAll("#sb-list tbody .sb-row-name")).every(function (n) { return /SP β/.test(n.textContent); });
        });
        const ids = await pg.$$eval("#sb-list tbody tr[data-id]", function (r) { return r.map(function (x) { return Number(x.getAttribute("data-id")); }); });
        const sub = await pg.textContent("#sb-modal");
        await closeModal();
        return { ids: ids, sub: sub };
      };
      const headOffer = await offered("head|deco|0"), chestOffer = await offered("chest|deco|0"), weaponOffer = await offered("weapon|deco|0");
      check(!headOffer.ids.some(function (id) { return SP_DECO.has(id); }) && !/SP piece/.test(headOffer.sub),
            V + " a non-SP piece is offered no SP decoration " + headOffer.ids.slice(0, 5));
      check(chestOffer.ids.length > 0 && chestOffer.ids.every(function (id) { return SP_DECO.has(id); }) && /An SP piece also takes SP decorations/.test(chestOffer.sub),
            V + " an SP piece is offered SP decorations (" + chestOffer.ids.length + ")");
      check(!weaponOffer.ids.some(function (id) { return SP_DECO.has(id); }), V + " a weapon is offered no SP decoration");
      await pg.goBack();
      await pg.waitForSelector("#sb-app[data-ready]");
      await pg.waitForSelector(".sb-skill", { state: "attached" });

      // Find sets with the stand-in engine
      await pg.click("#sb-tab-find");
      await pg.waitForSelector("#sb-find-q");
      await pg.fill("#sb-find-q", "Attack");
      const chipSel = '[data-focus="find|want|' + attackTree.id + '|' + attackLarge[1] + '"]';
      await pg.waitForSelector(chipSel);
      await pg.click(chipSel);
      await pg.waitForSelector('#sb-find-wanted .sb-want[data-skill="' + attackLarge[1] + '"]');
      check(await pg.getAttribute(chipSel, "aria-pressed") === "true", V + " the level chip is pressed once wanted");
      await pg.click("#sb-find-go");
      await pg.waitForSelector(".sb-result");
      const sent = await pg.evaluate(function () { return window.__sbSent; });
      const q = sent.filter(function (m) { return m.type === "search"; }).pop();
      const query = q && q.query;
      check(query && same(query.wanted, [{ skill: attackLarge[1], level: 25, tree: attackTree.id }]) && query.weaponClass === 7 &&
            query.weaponId === 0 && query.hunterType === "blade" && query.gender === "" && query.rankMax === null &&
            query.ownedOnly === false && query.owned === null && query.allowZenith === true && query.allowTowerDecos === true &&
            same(query.fixed, {}) && same(query.exclude, []) && query.maxResults === 50 && query.timeLimitMs === undefined,
            V + " Find sets sends the interface's query " + JSON.stringify(query));
      const cards = await pg.evaluate(function () {
        return Array.from(document.querySelectorAll(".sb-result")).map(function (c) {
          return { def: c.querySelector(".sb-result-def").textContent, free: c.querySelector(".sb-result-free").textContent,
                   met: c.querySelectorAll(".is-met").length, unmet: c.querySelectorAll(".is-unmet").length,
                   pieces: c.querySelectorAll(".sb-result-pieces li").length };
        });
      });
      check(cards.length === 2 && cards[0].def === "Def " + fake0.defence.total && cards[0].free === fake0Free + " free slots" && cards[0].pieces === 6,
            V + " one card per result with the calculator's defence and free slots " + JSON.stringify(cards));
      check(cards[0].met === (fake0Met ? 1 : 0) && cards[0].unmet === (fake0Met ? 0 : 1), V + " wanted skill met as the calculator says");
      await pg.click('.sb-result[data-index="0"] .sb-result-compare');
      await pg.waitForSelector("#sb-compare");
      const cmp = await pg.evaluate(function () {
        const rows = Array.from(document.querySelectorAll("#sb-compare tbody tr"));
        return { cols: document.querySelectorAll("#sb-compare thead th").length, def: rows[0].children[2].textContent };
      });
      check(cmp.cols === 3 && cmp.def === String(fake0.defence.total), V + " Compare lines the result up with the builder's set " + JSON.stringify(cmp));
      check(await pg.isVisible("#sb-compare-modal[open] #sb-compare") && await pg.isVisible("#sb-compare-open"),
            V + " Compare opens the table in a modal; the results keep a button to open it again");
      await shot("compare", false);
      await pg.keyboard.press("Escape");
      await pg.waitForFunction(function () { return !document.querySelector("dialog[open]"); });
      await noSideways("find results");
      await pg.click('.sb-result[data-index="0"] .sb-result-load');
      await pg.waitForFunction(function () { return document.getElementById("sb-app").getAttribute("data-view") === "equip"; });
      const loadedSet = await setInAddress();
      check(same(Calc.normalize(loadedSet).armour, fakeSet0.armour) && same(loadedSet.weapon, fakeSet0.weapon),
            V + " Load into builder puts the result in the address " + JSON.stringify(loadedSet));
      check((await pg.textContent('[data-focus="chest|piece"]')).indexOf("Rathalos Mail") !== -1, V + " the loaded set is on the cards");

      // Stop a slow search (the stand-in is slow with 4 wanted skills): the sets found so far, marked partial, no
      // "no set" claim; the progress says how many sets it found so far
      await pg.click("#sb-tab-find");
      await pg.fill("#sb-find-q", "");
      for (const name of ["Guard", "Evasion", "Expert"]) {
        await pg.fill("#sb-find-q", name);
        await pg.click('#sb-find-trees .sb-skill-pick:has(.sb-skill-pick-name:text-is("' + name + '")) .sb-level-chip >> nth=0');
      }
      await pg.click("#sb-find-go");
      await pg.waitForSelector("#sb-find-cancel");
      await pg.waitForSelector("#sb-find-progress progress");
      await pg.waitForFunction(function () { return /found so far/.test(document.getElementById("sb-find-progress").textContent); });
      // (no share of the walk: it is no estimate of the time; the bar runs without a value)
      check(/1 matching set found so far, 0 s/.test(await pg.textContent("#sb-find-progress")) && !/% tried/.test(await pg.textContent("#sb-find-progress")) &&
            !(await pg.$eval("#sb-find-progress progress", function (p) { return p.hasAttribute("value"); })) && /Stop/.test(await pg.textContent("#sb-find-cancel")),
            V + " the progress shows the sets found so far, with Stop: " + (await pg.textContent("#sb-find-progress")));
      // the sets so far show as cards while it runs (the worker's "partial"), with no "no set" claim
      await pg.waitForSelector("#sb-find-sofar");
      check((await pg.$$(".sb-result")).length === 1 && /Best 1 set so far/.test(await pg.textContent("#sb-find-results .sb-find-count")) &&
            !(await pg.$("#sb-find-blocked")) && !!(await pg.$("#sb-find-cancel")),
            V + " the best sets so far show as cards while the search runs: " + (await pg.textContent("#sb-find-results .sb-find-count")));
      // the last phase (docs/set-builder-open-items-2026-12-22.md A2): what is left, counted exactly, on the bar too
      await pg.waitForFunction(function () { return /Checking decorations/.test(document.getElementById("sb-find-progress").textContent); });
      const lastPhase = await pg.textContent("#sb-find-progress");
      const bar = await pg.$eval("#sb-find-progress progress", function (p) { return p.value + "/" + p.max; });
      check(/Checking decorations for 4 sets the skill limit refused at first: 1 done; 2 matching sets found so far, 7 sets checked, 0 s/.test(lastPhase) &&
            bar === "1/4" && !/% tried/.test(lastPhase),
            V + " the last phase says how many refused sets are checked, of how many (" + bar + "): " + lastPhase);
      await pg.click("#sb-find-cancel");
      await pg.waitForSelector("#sb-find-truncated");
      check(/stopped the search, so this list is partial/.test(await pg.textContent("#sb-find-truncated")) && !(await pg.$("#sb-find-cancel")) &&
            (await pg.$$(".sb-result")).length === 1 && !(await pg.$("#sb-find-blocked")) &&
            (await pg.evaluate(function () { return window.__sbSent.some(function (m) { return m.type === "stop"; }); })),
            V + " Stop sends stop and shows the sets found so far as a partial list");

      // after Stop the category tabs still switch, with and without a word in the skill search (player report 20 Dec
      // 2026: with "stylish" typed the tabs lit up but the list stayed the same); a new word goes back to All
      const catsShown = function () {
        return pg.$$eval("#sb-find-trees .sb-skill-cat", function (l) { return l.map(function (x) { return x.getAttribute("data-cat"); }).join(","); });
      };
      await pg.fill("#sb-find-q", "");
      await pg.click('[data-focus="find|cat|zenith"]');
      const zOnly = await catsShown();
      await pg.click('[data-focus="find|cat|other"]');
      const oOnly = await catsShown();
      await pg.fill("#sb-find-q", "stylish");
      const wordAll = await catsShown();
      const allPressed = await pg.getAttribute('[data-focus="find|cat|all"]', "aria-pressed");
      await pg.click('[data-focus="find|cat|zenith"]');
      const wordZ = await catsShown();
      const zCount = await pg.textContent('[data-focus="find|cat|zenith"]');
      await pg.click('[data-focus="find|cat|gunner"]');
      const wordNone = await pg.textContent("#sb-find-trees");
      check(zOnly === "zenith" && oOnly === "other" && allPressed === "true" && wordAll.split(",").length > 1 && wordZ === "zenith" &&
            /Zenith\s*2/.test(zCount) && /No Gunner skill matches .stylish.; 4 in other categories/.test(wordNone),
            V + " after Stop the tabs switch, and narrow a word's matches " + JSON.stringify([zOnly, oOnly, allPressed, wordAll, wordZ, zCount, wordNone]));
      await pg.click('[data-focus="find|cat|all"]');
      await pg.fill("#sb-find-q", "");

      // a skill added after the (stopped) results searches again with the new list, after a short pause
      const searches = async function () { return pg.evaluate(function () { return window.__sbSent.filter(function (m) { return m.type === "search"; }).length; }); };
      const searchesBefore = await searches();
      const wantedBefore = (await pg.$$("#sb-find-wanted .sb-want")).length;
      await pg.fill("#sb-find-q", "Hunger");
      // the page says so for a short pause only (AGAIN_MS): recorded as it is drawn, as a busy machine reads it too late
      await pg.evaluate(function () {
        window.__sbAgain = null;
        const look = function () {
          const p = document.querySelector("#sb-find-progress");
          if (!window.__sbAgain && p && /Your skills changed: searching again/.test(p.textContent)) {
            window.__sbAgain = { results: document.querySelectorAll(".sb-result").length };
          }
        };
        window.__sbAgainObs = new MutationObserver(look);
        window.__sbAgainObs.observe(document.body, { childList: true, subtree: true, characterData: true });
      });
      await pg.click('#sb-find-trees .sb-skill-pick:has(.sb-skill-pick-name:text-is("Hunger")) .sb-level-chip >> nth=0');
      await pg.fill("#sb-find-q", "");
      const saidAgain = await pg.evaluate(function () { window.__sbAgainObs.disconnect(); return window.__sbAgain; });
      check(saidAgain && saidAgain.results === 0,
            V + " a skill added after the results clears them and says it searches again");
      await pg.waitForSelector("#sb-find-cancel");
      const lastQ = await pg.evaluate(function () { return window.__sbSent.filter(function (m) { return m.type === "search"; }).pop().query; });
      check((await searches()) === searchesBefore + 1 && lastQ.wanted.length === wantedBefore + 1, V + " ... with the new list (" + lastQ.wanted.length + ")");
      // and one removed while it runs: the running search ends, one new search with 3 skills starts
      await pg.click('#sb-find-wanted .sb-want:last-child .sb-want-x');
      await pg.waitForFunction(function (n) { return window.__sbSent.filter(function (m) { return m.type === "search"; }).length === n; }, searchesBefore + 2);
      const q3 = await pg.evaluate(function () { return window.__sbSent.filter(function (m) { return m.type === "search"; }).pop().query; });
      check(q3.wanted.length === wantedBefore, V + " a skill removed while the search runs starts it again with the skills left");
      await pg.waitForSelector(".sb-result");
      check(q3.weaponSlots === 3 && q3.tiers === null && Array.isArray(q3.excludeSources) && !q3.excludeSources.length,
            V + " the query asks for 3 weapon slots, every tier and source by default " + JSON.stringify([q3.weaponSlots, q3.tiers, q3.excludeSources]));
      check(q3.levels === "rank", V + " the query asks for the levels at the hunter's rank by default: " + q3.levels);

      // an automatic skill above the wanted level meets it (the stand-in gives the Gore Helm, automatic Focus+2, for
      // Focus+1): the card's bar agrees with the calculator and the engine (js/armor-search.js meets)
      await pg.click('[data-focus="find|clear"]');
      await pg.fill("#sb-find-q", "Focus");
      await pg.click('[data-focus="find|want|128|303"]');
      await pg.fill("#sb-find-q", "");
      await pg.click("#sb-find-go");
      await pg.waitForSelector(".sb-result");
      const autoCard = await pg.$eval('.sb-result[data-index="0"]', function (c) {
        const b = c.querySelector('.sb-rbar[data-skill="303"]');
        return { set: c.getAttribute("data-set"), met: !!b && b.classList.contains("is-met"), pts: b ? b.querySelector(".sb-rbar-pts").textContent : "" };
      });
      const autoJudge = judge(autoCard.set, [{ tree: 128, skill: 303, points: 10 }]);
      check(autoJudge.met[0] && autoJudge.set.armour[0][1] === 11400 && autoCard.met && autoCard.pts === "20 / 10",
            V + " automatic Focus+2 meets a wanted Focus+1 on the card as in the calculator " + JSON.stringify([autoCard.met, autoCard.pts, autoJudge.met]));

      // no set: a search that could not rule every set in or out says so and that a set may still exist (the
      // stand-in answers Focus+1 + one skill so: unsettled); only a search that tried every set (Focus+1 + two:
      // relaxed, complete) says "No set reaches"
      const noSetText = async function (name) {
        await pg.fill("#sb-find-q", name);
        await pg.click('#sb-find-trees .sb-skill-pick:has(.sb-skill-pick-name:text-is("' + name + '")) .sb-level-chip >> nth=0');
        await pg.fill("#sb-find-q", "");
        await pg.click("#sb-find-go");
        await pg.waitForSelector("#sb-find-blocked");
        return { text: await pg.textContent("#sb-find-blocked"), note: (await pg.$("#sb-find-truncated")) ? await pg.textContent("#sb-find-truncated") : "" };
      };
      const unsettled = await noSetText("Evasion");
      check(/No set found, but 3 could not be ruled in or out\./.test(unsettled.text) &&
            !/No set reaches|Nothing matches|not even/.test(unsettled.text) && !unsettled.note,
            V + " a search that could not rule every set in or out says so, never \"no set\": " + unsettled.text);
      await shot("find-unsettled", false);
      const complete = await noSetText("Guard");
      check(/No set reaches these 3 skills with these filters, not even with one of them left out\./.test(complete.text) && !/stopped/.test(complete.text),
            V + " a search that tried every set says no set reaches them: " + complete.text);

      if (!phone) {
        engine = "none";
        await pg.reload({ waitUntil: "load" });
        await pg.waitForSelector("#sb-app[data-ready]");
        await pg.click("#sb-tab-find");
        await pg.waitForSelector(".sb-engine-note");
        check(/not on the site yet/.test(await pg.textContent(".sb-engine-note")), V + " without the worker file Find sets says the search is not there");
      }

      await pg.goto(base + "/set-builder.html#s=bm90IGpzb24", { waitUntil: "load" });
      await pg.waitForSelector("#sb-app[data-ready]");
      check(await pg.isVisible("#sb-status"), V + " a broken link says so");
      await noSideways("empty");
      check(!errors.length, V + ": no script errors " + errors.join(" | "));
      await ctx.close();
    }
    for (const view of views("real")) {
      await realSearch(browser, base, view, shots);
    }
  } finally {
    await browser.close();
    srv.close();
  }
}

/* ---- Find sets with the real engine (js/armor-search-worker.js) ---- */
function level(treeName, points) {
  const t = rulesJson.trees.find(function (x) { return x.name === treeName; });
  const l = t.levels.find(function (x) { return x[0] === points && x[1]; });
  return { tree: t.id, skill: l[1], points: points, name: treeName };
}
const WANT_LS = [level("Attack", 25), level("Sharpness", 10), level("Evasion", 20)];
const BLOCKER = level("Power Sword", 20);   // Power Sword+3: no Long Sword set reaches it (dev/check-armor-search.js data)

/** What the calculator says about a card's set (its data-set): defence, wanted skills met, problems, pieces. The
    decorations of "any weapon" (no weapon picked: Find sets' weapon slots, 3 by default) fit up to wslots. */
function judge(code, wanted, wslots) {
  const set = Calc.decode(code);
  const r = Calc.compute(set, Object.assign(ctxWith(""), { anyWeaponSlots: wslots === undefined ? 3 : wslots }));
  const met = wanted.map(function (w) {
    return r.active.some(function (a) {
      if (a.dropped || !a.works || a.tree !== w.tree || a.negative) return false;
      if (a.from === "points") return a.total >= w.points;
      // an automatic or Road gem skill of the tree counts at its level's points (as js/armor-search.js meets)
      const lv = rulesJson.trees.find(function (t) { return t.id === w.tree; }).levels.find(function (l) { return l[1] === a.skill && l[0] > 0; });
      return !!lv && lv[0] >= w.points;
    });
  });
  return { set: set, def: r.defence.total, met: met, problems: r.problems };
}

async function realSearch(browser, base, view, shots) {
  const V = view.name + " real engine";
  const phone = view.name === "phone";
  engine = "real";
  const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: phone ? 2 : 1 });
  const pg = await ctx.newPage();
  const errors = [];
  pg.on("pageerror", function (e) { errors.push(e.message); });
  await pg.route(/api\.hvmhfz\.eclipseforge\.xyz/, function (rt) { rt.abort(); });
  await pg.addInitScript(function () {
    localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
    window.__sbSent = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (m) { window.__sbSent.push(JSON.parse(JSON.stringify(m))); return post.apply(this, arguments); };
  });
  async function shot(name) {
    if (!shots) return;
    const nav = await pg.addStyleTag({ content: ".site-nav{position:static !important}" });
    await pg.screenshot({ path: path.join(shots, view.name + "-" + name + ".png"), fullPage: true });
    await nav.evaluate(function (n) { n.remove(); });
  }
  const setInAddressOf = async function (p) {
    return Calc.decode(await p.evaluate(function () { return (/#s=([^&]+)/.exec(location.hash) || [])[1] || ""; }));
  };
  const lastQuery = function () {
    return pg.evaluate(function () { return window.__sbSent.filter(function (m) { return m.type === "search"; }).pop().query; });
  };
  const cards = function () {
    return pg.$$eval(".sb-result", function (list) {
      return list.map(function (c) {
        return { set: c.getAttribute("data-set"), def: Number(c.querySelector(".sb-result-def").getAttribute("data-defence")),
                 unmet: c.querySelectorAll(".sb-rbar.is-unmet").length,
                 unmetSkills: Array.prototype.map.call(c.querySelectorAll(".sb-rbar.is-unmet"), function (b) { return b.getAttribute("data-skill"); }), miss: (c.querySelector(".sb-result-miss") || {}).textContent || "" };
      });
    });
  };
  async function want(w) {
    await pg.fill("#sb-find-q", w.name);
    await pg.click('[data-focus="find|want|' + w.tree + "|" + w.skill + '"]');
    await pg.waitForSelector('#sb-find-wanted .sb-want[data-skill="' + w.skill + '"]');
    await pg.fill("#sb-find-q", "");
  }
  async function searched() {
    await pg.click("#sb-find-go");
    await pg.waitForSelector("#sb-find-results .sb-find-count", { timeout: 30000 });
  }
  // a search that may take minutes (the search is exhaustive since 18 Dec 2026): Stop after ms if it is still going;
  // true when it was stopped (the page then shows the best sets found so far, or says none was found yet)
  async function searchedOrStopped(ms) {
    await pg.click("#sb-find-go");
    const done = await pg.waitForSelector("#sb-find-results .sb-find-count", { timeout: ms }).then(function () { return true; }, function () { return false; });
    if (done) return false;
    await pg.click("#sb-find-cancel");
    await pg.waitForSelector("#sb-find-results .sb-find-count, #sb-find-blocked", { timeout: 30000 });
    return true;
  }
  async function weaponClass(cls) {
    if (!(await pg.evaluate(function () { return document.querySelector(".sb-find-filters").open; }))) await pg.click(".sb-find-filters-sum");
    await pg.click('[data-focus="find|class|' + cls + '"]');
  }
  function allConfirmed(list, wanted, what, gunner, wslots) {
    let bad = null;
    list.forEach(function (c, i) {
      const j = judge(c.set, wanted, wslots);
      if (bad) return;
      if (j.def !== c.def) bad = "#" + (i + 1) + " defence " + c.def + " vs calculator " + j.def;
      else if (j.problems.length) bad = "#" + (i + 1) + " problems " + j.problems.join("; ");
      else if (!j.met.every(Boolean) || c.unmet) bad = "#" + (i + 1) + " misses a wanted skill " + JSON.stringify(j.met) +
        (c.unmet ? " card unmet " + JSON.stringify(c.unmetSkills) + " set " + c.set : "");
      else if (gunner && j.set.armour.some(function (a) { return a[1] && !rules.kindFits(pieceById[a[0]][a[1]][7], "gunner"); })) bad = "#" + (i + 1) + " has a blademaster piece";
    });
    check(list.length > 0 && !bad, V + " " + what + ": " + list.length + " cards, each confirmed by the calculator " + (bad || ""));
  }

  await pg.goto(base + "/set-builder.html", { waitUntil: "load" });
  await pg.waitForSelector("#sb-app[data-ready]");
  await pg.click("#sb-tab-find");
  await pg.waitForSelector("#sb-find-q");
  await weaponClass(7);
  for (const w of WANT_LS) await want(w);
  check((await pg.textContent("#sb-find-room")).indexOf("Room for 16 more skills") !== -1, V + " the room counter counts the wanted skills (19 at most)");
  check(/^3 of 19 skills · Zenith 0 of 6 \(\+1 from a Zenith weapon\)$/.test(await pg.textContent("#sb-find-search .panel-note")), V + " the head counts skills and Zenith levels apart: " +
        await pg.textContent("#sb-find-search .panel-note"));
  await searched();
  let q = await lastQuery();
  check(q.weaponClass === 7 && q.hunterType === "blade" && q.wanted.length === 3 &&
        q.wanted.every(function (w, i) { return w.skill === WANT_LS[i].skill && w.level === WANT_LS[i].points && w.tree === WANT_LS[i].tree; }),
        V + " the query names each wanted skill, its points and tree " + JSON.stringify(q.wanted));
  let list = await cards();
  allConfirmed(list, WANT_LS, "Long Sword, 3 skills");
  check(list.length === 12 && /found/.test(await pg.textContent(".sb-find-count")), V + " 12 cards first, then Show more");
  if (await pg.$("#sb-find-more")) {
    await pg.click("#sb-find-more");
    check((await cards()).length === 24, V + " Show more adds 12 cards");
  }
  if (await pg.$("#sb-find-truncated")) check(/best 50|limit/.test(await pg.textContent("#sb-find-truncated")), V + " the cap is said plainly");
  await pg.click('[data-focus="find|sort|def"]');
  list = await cards();
  check(list.every(function (c, i) { return !i || list[i - 1].def >= c.def; }), V + " sort by defence, highest first");
  await pg.click('[data-focus="find|sort|best"]');
  await shot("find");

  // keep the first card's head piece: the next search has it fixed and every set wears it
  const first = Calc.decode((await cards())[0].set);
  const head = first.armour[0][1];
  await pg.click('.sb-result[data-index="0"] [data-focus="find|pin|head|' + head + '"]');
  await pg.waitForSelector('#sb-find-pieces [data-focus="find|keep|head"]');
  await pg.waitForSelector("#sb-find-results .sb-find-count", { timeout: 30000 });
  q = await lastQuery();
  list = await cards();
  check(q.fixed.head === head && list.length && list.every(function (c) { return Calc.decode(c.set).armour[0][1] === head; }),
        V + " Keep on a card's piece searches again with it in every set");
  // leave the first card's chest piece out: the next search excludes it and no set wears it
  const chest = Calc.decode(list[0].set).armour[1][1];
  await pg.click('.sb-result[data-index="0"] [data-focus="find|out|chest|' + chest + '"]');
  await pg.waitForSelector('#sb-find-pieces [data-focus="find|unexclude|chest:' + chest + '"]');
  await pg.waitForSelector("#sb-find-results .sb-find-count", { timeout: 30000 });
  q = await lastQuery();
  list = await cards();
  check(q.exclude.indexOf("chest:" + chest) !== -1 && list.length && list.every(function (c) { return Calc.decode(c.set).armour[1][1] !== chest; }),
        V + " × on a card's piece searches again without it");
  allConfirmed(list, WANT_LS, "with a kept and an excluded piece");
  await pg.click('[data-focus="find|keep|head"]');
  await pg.click('[data-focus="find|unexclude|chest:' + chest + '"]');

  // a skill no Long Sword set reaches: it blocks the search, the cards miss it, "Search without" it finds full sets
  await want(BLOCKER);
  await searched();
  await pg.waitForSelector("#sb-find-blocked");
  const blocked = await pg.textContent("#sb-find-blocked");
  const blockName = rules.skillName(BLOCKER.skill);
  list = await cards();
  check(blocked.indexOf(blockName + " blocks it") !== -1, V + " says which skill blocks the search: " + blocked.slice(0, 120));
  check(list.length > 0 && list.every(function (c) { return c.miss === "Misses " + blockName && c.unmet === 1; }),
        V + " every card says it misses " + blockName);
  await shot("find-blocked");
  await pg.click('[data-focus="find|drop|' + BLOCKER.skill + '"]');
  await pg.waitForFunction(function () { return !document.getElementById("sb-find-blocked") && document.querySelector(".sb-result"); }, null, { timeout: 30000 });
  allConfirmed(await cards(), WANT_LS, "Search without " + blockName);

  // a gunner: Bow with Attack Up Large
  await pg.click('[data-focus="find|clear"]');
  await weaponClass(10);
  await want(WANT_LS[0]);
  await searched();
  q = await lastQuery();
  check(q.weaponClass === 10 && q.hunterType === "gunner", V + " a Bow search is a gunner search");
  allConfirmed(await cards(), [WANT_LS[0]], "Bow, Attack Up Large", true);

  // an HR hunter (HR100-299, no GR): no G-rank, GX or Zenith piece, no G-rank or Zenith decoration, no G cuff (player
  // report, 16 Nov: "Find sets with the rank limited to HR299 returns G-rank pieces")
  await pg.click('[data-focus="find|clear"]');
  await weaponClass(7);
  // the rank row is folded under What I can get: unfold it (it stays open over the searches' re-renders)
  if (!(await pg.evaluate(function () { return document.getElementById("sb-find-rank").open; }))) await pg.click('[data-focus="find|rankfold"]');
  await pg.click('[data-focus="find|band|5"]');
  const WANT_HR = [WANT_LS[0], WANT_LS[2]];
  for (const w of WANT_HR) await want(w);
  await searched();
  q = await lastQuery();
  check(q.rankMax && q.rankMax.band === 5 && !q.rankMax.gr, V + " an HR100-299 search sends the band " + JSON.stringify(q.rankMax));
  list = await cards();
  allConfirmed(list, WANT_HR, "HR100-299, Attack Up Large + Evasion+2");
  let gBad = null;
  list.forEach(function (c, i) {
    const set = Calc.decode(c.set);
    set.cuffs.forEach(function (x) { if (items[x].gCuff) gBad = gBad || "#" + (i + 1) + " has a G cuff, " + items[x].name; });
    set.armour.forEach(function (a) {
      const row = a[1] ? pieceById[a[0]][a[1]] : null;
      if (row && ((row[14] & 3) || row[2] >= 8)) gBad = gBad || "#" + (i + 1) + " " + row[1] + " (rarity " + row[2] + ")";
      a[3].forEach(function (d) { if (!HR5_ITEMS.has(d)) gBad = gBad || "#" + (i + 1) + " " + items[d].name; });
    });
  });
  check(list.length > 0 && !gBad, V + " HR100-299: no G-rank or Zenith piece, decoration or cuff in " + list.length + " cards " + (gBad || ""));
  await shot("find-hr299");
  await pg.click('[data-focus="find|band|0"]');

  // Zenith skills: their own category, a tile per Zenith group; a search finds sets where the skill is lit
  await pg.click('[data-focus="find|clear"]');
  await pg.fill("#sb-find-q", "");
  await pg.click('[data-focus="find|cat|zenith"]');
  const zTiles = await pg.$$eval('#sb-find-trees .sb-skill-cat[data-cat="zenith"] .sb-skill-pick', function (n) { return n.length; });
  const zGroups = rulesJson.zenith.groups.filter(function (row, g) { return g && rulesJson.zenith.skills[row[0]].group; }).length;
  check(zTiles === zGroups && zTiles >= 26, V + " the Zenith category has a tile per Zenith group (" + zTiles + " of " + zGroups + ")");
  await pg.click('[data-focus="find|cat|all"]');
  const SLOTS_UP = { name: "Skill Slots", tree: "z1", skill: "z2", points: 2 };
  await want(SLOTS_UP);
  await searched();
  q = await lastQuery();
  check(q.wanted.length === 1 && q.wanted[0].zenith === 2 && q.wanted[0].level === 2, V + " a Zenith skill goes to the engine as {zenith, level} " + JSON.stringify(q.wanted));
  list = await cards();
  let zBad = null;
  list.forEach(function (c, i) {
    const r = Calc.compute(Calc.decode(c.set), ctxWith(""));
    const row = rulesJson.zenith.groups[1];
    const lit = r.zenith.some(function (z) { return z.lit && row.indexOf(z.id) >= row.indexOf(2); });
    if (!lit || c.unmet || r.problems.length) zBad = zBad || "#" + (i + 1) + " " + JSON.stringify(r.zenith);
  });
  check(list.length > 0 && !zBad, V + " Skill Slots Up+2: " + list.length + " cards, each lit in the calculator " + (zBad || ""));
  await shot("find-zenith");

  // the skill limit and Zenith levels (hvmhfz_re part 361; player report 9 Dec: "still a limit of 10 and no limit on
  // Zenith Skills"): normal skills and Zenith levels counted apart; a pick past them is refused with the reason
  const zPick = function (name) {
    const zid = rulesJson.zenith.skills.findIndex(function (z) { return z && z.name === name; });
    const g = rulesJson.zenith.skills[zid].group;
    return { tree: "z" + g, skill: "z" + zid, points: rulesJson.zenith.groups[g].indexOf(zid) + 1, name: name.replace(/\s*\+\d+$/, "") };
  };
  const byName = function (name) {
    for (const t of rulesJson.trees) {
      const l = t.levels.find(function (x) { return x[1] && x[0] > 0 && rules.skillName(x[1]) === name; });
      if (l) return { tree: t.id, skill: l[1], points: l[0], name: t.name };
    }
    throw new Error("no skill " + name);
  };
  async function tryWant(w) {
    await pg.fill("#sb-find-q", w.name);
    // a refused chip is aria-disabled but still answers a tap with the reason (phones show no tooltip)
    await pg.click('[data-focus="find|want|' + w.tree + "|" + w.skill + '"]', { force: true });
    await pg.fill("#sb-find-q", "");
  }
  const notice = async function () { return (await pg.$("#sb-find-notice")) ? pg.textContent("#sb-find-notice") : ""; };
  await pg.click('[data-focus="find|clear"]');
  const REPORTED = ["Skill Slots Up+7", "Vigorous Up", "Para Res Up+2", "Earplugs Up+3", "Bullet Saver Up+2", "C. Conversion Up+2",
                    "Encourage Up+2", "Poison Res Up+2", "Assistance Up", "Drug Knowledge Up"];
  const notices = {};
  for (const n of REPORTED) { await tryWant(zPick(n)); notices[n] = await notice(); }
  const kept = await pg.$$eval("#sb-find-wanted .sb-want", function (ns) { return ns.map(function (x) { return x.getAttribute("data-skill"); }); });
  const levels = kept.reduce(function (sum, k) { return sum + REPORTED.map(zPick).find(function (z) { return z.skill === k; }).points; }, 0);
  check(levels <= 6 && kept.length >= 2, V + " the reported Zenith list: only " + levels + " Zenith levels taken (6 without a weapon kept) " + JSON.stringify(kept));
  check(/^Skill Slots Up\+7 not added: the 7th Zenith level is the weapon's/.test(notices["Skill Slots Up+7"]),
        V + " Skill Slots Up+7 without a kept weapon is refused with the reason: " + notices["Skill Slots Up+7"]);
  check(Object.keys(notices).some(function (n) { return /not added: Zenith skills come 7 levels at most, one per source/.test(notices[n]); }),
        V + " a pick past 7 Zenith levels is refused with the reason " + JSON.stringify(notices));
  check(/Zenith 6 of 6 \(\+1 from a Zenith weapon\)$/.test(await pg.textContent("#sb-find-search .panel-note")), V + " the head says Zenith 6 of 6 (+1 from a Zenith weapon)");
  check(await pg.$eval('[data-focus="find|want|' + zPick("Encourage Up+2").tree + "|" + zPick("Encourage Up+2").skill + '"]',
        function (b) { return b.classList.contains("is-blocked") && b.getAttribute("aria-disabled") === "true" && /Not possible/.test(b.title); }),
        V + " a Zenith chip past the levels is greyed with the reason");
  await shot("find-zenith-limit");

  // a kept Zenith weapon (player report 10 Dec): its Zenith skill is listed with the wanted ones and counted, as the
  // game lists the weapon's Zenith skill with the pieces' (the first of the 7 sources)
  const STORMEDGE = 15147;   // Long Sword with Dissolver Up (index.json weapons.melee)
  await pg.evaluate(function (id) {
    location.hash = "#s=" + window.ArmorCalc.encode({ v: 1, data: "v1.29", weapon: [7, id, [], []],
      armour: [["head", 0, 1, []], ["chest", 0, 1, []], ["arms", 0, 1, []], ["waist", 0, 1, []], ["legs", 0, 1, []]], cuffs: [] });
  }, STORMEDGE);
  await pg.waitForFunction(function () { return /Stormedge/.test(document.body.textContent); });
  // the weapon card's Damage button: the Damage calculator with this Long Sword, the set's modelled skills and the set
  // itself for "Back to your set" (js/damage-skills.js; the page it opens: dev/check-damage.js)
  const dmgHref = await pg.$eval('.sb-card[data-slot="weapon"] .sb-damage', function (a) { return a.getAttribute("href"); }).catch(function () { return ""; });
  const dmgQ = new URL(dmgHref || "/", base).searchParams;
  check(/^\/damage\.html\?/.test(dmgHref) && dmgQ.get("type") === "long-sword" && dmgQ.get("w") === String(STORMEDGE)
        && "#s=" + dmgQ.get("set") === await pg.evaluate(function () { return location.hash; }),
        V + " the weapon card's Damage button opens the calculator with the weapon and the set: " + dmgHref.slice(0, 90));
  if (!(await pg.isVisible("#sb-find-q"))) await pg.click("#sb-tab-find");
  await pg.click('[data-focus="find|keep|weapon"]');
  await pg.waitForSelector("#sb-find-weapon-zenith");
  const wzText = await pg.textContent("#sb-find-weapon-zenith");
  check(/Dissolver Up/.test(wzText) && /from the weapon/.test(wzText), V + " the kept weapon's Zenith skill is in the wanted list: " + wzText);
  check(new RegExp("Zenith " + (levels + 1) + " of 7$").test(await pg.textContent("#sb-find-search .panel-note")),
        V + " and counts in the Zenith levels (" + levels + " picked + the weapon's): " + await pg.textContent("#sb-find-search .panel-note"));
  check(/the kept weapon's Dissolver Up(\+1)? counts in the 7 levels/.test(await pg.textContent("#sb-find-zenith-note")),
        V + " a note says why: " + await pg.textContent("#sb-find-zenith-note"));
  await shot("find-zenith-weapon");
  await pg.click('[data-focus="find|keep|weapon"]');   // stop keeping it
  await pg.waitForFunction(function () { return !document.getElementById("sb-find-weapon-zenith"); });
  check(/Zenith 6 of 6 \(\+1 from a Zenith weapon\)$/.test(await pg.textContent("#sb-find-search .panel-note")), V + " without the kept weapon: Zenith 6 of 6 again");

  // 15 normal skills (a Long Sword Tech skill from a Hiden cuff among them): Skill Slots Up+2, sets that reach them
  await pg.click('[data-focus="find|clear"]');
  const FIFTEEN = ["Combination+30%", "Strong Attack+3", "Trap Master", "Autotracker", "Focus+1", "LS Tech (Expert)", "Critical Eye +1",
                   "Unaffected+1", "Sword God+1", "Vampirism+1", "Saving Master", "Issen+1", "Speed Eating", "Marathon Runner", "Earplugs"].map(byName);
  for (const w of FIFTEEN) await want(w);
  check(/^15 of 20 skills · Zenith 2 of 6 \(\+1 from a Zenith weapon\)$/.test(await pg.textContent("#sb-find-search .panel-note")),
        V + " 15 skills with a Tech skill: 15 of 20, Skill Slots Up+2 in the Zenith count: " + await pg.textContent("#sb-find-search .panel-note"));
  check(/15 skills need 5 G-rank or Zenith pieces and Skill Slots Up\+2/.test(await pg.textContent("#sb-find-room")), V + " the room says what 15 skills need");
  // no set of these 15 has more than about 2150 defence, so the exhaustive search takes minutes: Stop after 20 s;
  // whatever it shows must be right and marked partial (or say it found none yet, never "no set")
  const stopped15 = await searchedOrStopped(20000);
  q = await lastQuery();
  check(q.wanted.length === 15, V + " all 15 skills go to the engine (" + q.wanted.length + ")");
  list = await cards();
  if (list.length) {
    allConfirmed(list, FIFTEEN, "15 skills with Skill Slots Up");
    const limits = await pg.$$eval(".sb-result-limit", function (ns) { return ns.map(function (x) { return x.textContent; }); });
    check(limits.every(function (t) { const m = /^Skills (\d+)\/(\d+)/.exec(t); return m && Number(m[2]) >= 14 && Number(m[1]) <= Number(m[2]); }),
          V + " each card shows its own skill limit (14+ here, the Tech skill apart) " + JSON.stringify(limits.slice(0, 3)));
  }
  if (stopped15) {
    const what = await pg.textContent("#sb-find-results");
    check(list.length ? /You stopped the search, so this list is partial/.test(what) : /You stopped the search before it found a set/.test(what),
          V + " 15 skills, stopped: the page says the list is partial / none found yet, and makes no \"no set\" claim: " + what.slice(0, 160));
    check(!/Nothing matches all|No set reaches/.test(what), V + " 15 skills, stopped: no \"no set\" claim");
  }
  await shot("find-15");

  // Zenith levels with a kept weapon and kept armour (player report 10 Dec, round 3: "6 Zenith skills at first but
  // once i add a weapon i can have 8", the weapon's Skill Slots Up+1 listed twice, "a piece of armor toggled on
  // didn't do anything"). In game levels of one Zenith skill add up over the 7 sources (hvmhfz_re
  // docs/armor-builder.md "Zenith skills"), so a wanted level is the skill's total and each level counts once.
  const APOPHIS = 16547;     // Apophis Tonfa "Glory", Skill Slots Up+1 (the player's weapon)
  const SSU_HEAD = 1450;     // Savage Hair Guard ZP, Skill Slots Up+1
  const zHead = async function () { return pg.textContent("#sb-find-search .panel-note"); };
  const zBoxes = function () {
    return pg.$$eval("#sb-find-room .sb-meter-zenith .sb-meter-box", function (l) {
      return { all: l.length, used: l.filter(function (x) { return x.classList.contains("is-used"); }).length,
               kept: l.filter(function (x) { return x.classList.contains("is-kept"); }).length };
    });
  };
  // the Zenith chips as the player reads them: one per skill, and their levels add up to the head's count
  const zChips = function () {
    return pg.$$eval('#sb-find-wanted .sb-want[data-skill^="z"]', function (l) {
      return l.map(function (c) {
        return { name: c.querySelector(".sb-want-name").textContent, from: c.querySelector(".sb-want-pts").textContent };
      });
    });
  };
  const addsUp = async function (what) {
    const chips = await zChips(), h = await zHead();
    const sum = chips.reduce(function (n, c) { const m = /\+(\d)$/.exec(c.name); return n + (m ? Number(m[1]) : 1); }, 0);
    const names = chips.map(function (c) { return c.name.replace(/\+\d$/, ""); });
    check(new RegExp("Zenith " + sum + " of ").test(h) && names.every(function (n, i) { return names.indexOf(n) === i; }),
          V + " " + what + ": one chip per Zenith skill and their levels add up to the head (" + JSON.stringify(chips) + " | " + h + ")");
  };
  await pg.evaluate(function (ids) {
    location.hash = "#s=" + window.ArmorCalc.encode({ v: 1, data: "v1.29", weapon: [11, ids[0], [], []],
      armour: [["head", ids[1], 1, []], ["chest", 0, 1, []], ["arms", 0, 1, []], ["waist", 0, 1, []], ["legs", 0, 1, []]], cuffs: [] });
  }, [APOPHIS, SSU_HEAD]);
  await pg.waitForFunction(function () { return /Apophis Tonfa/.test(document.body.textContent); });
  if (!(await pg.isVisible("#sb-find-q"))) await pg.click("#sb-tab-find");
  await pg.click('[data-focus="find|clear"]');
  await weaponClass(11);
  // no weapon kept: Skill Slots Up+6 fills the 6 levels there are, and says what a Zenith weapon would add
  await want(zPick("Skill Slots Up+6"));
  check(/Zenith 6 of 6 \(\+1 from a Zenith weapon\)$/.test(await zHead()), V + " no weapon kept: Zenith 6 of 6 (+1 from a Zenith weapon): " + await zHead());
  let zb = await zBoxes();
  check(zb.all === 6 && zb.used === 6, V + " no weapon kept: 6 Zenith boxes, no 7th that can never fill " + JSON.stringify(zb));
  await tryWant(zPick("Vampirism Up+1"));
  check(/^Vampirism Up\+1 not added: the 7th Zenith level is the weapon's/.test(await notice()) &&
        !(await pg.$('#sb-find-wanted [data-skill="' + zPick("Vampirism Up+1").skill + '"]')),
        V + " no weapon kept: Vampirism Up+1 after Skill Slots Up+6 is refused: " + await notice());
  await shot("find-zenith-no-weapon");
  // the weapon kept: its Skill Slots Up+1 is part of the wanted +6 (one chip), Vampirism Up+1 takes the 7th level
  await pg.click('[data-focus="find|keep|weapon"]');
  await pg.waitForSelector("#sb-find-weapon-zenith");
  await tryWant(zPick("Vampirism Up+1"));
  let chips = await zChips();
  check(chips.length === 2 && chips[0].name === "Skill Slots Up+6" && chips[0].from === "1 from the weapon" &&
        chips[1].name === "Vampirism Up+1" && (await pg.getAttribute("#sb-find-weapon-zenith", "data-skill")) === zPick("Skill Slots Up+6").skill,
        V + " weapon kept + the same Zenith skill wanted: one chip, Skill Slots Up+6, 1 from the weapon " + JSON.stringify(chips));
  check(/Zenith 7 of 7$/.test(await zHead()), V + " weapon kept: Zenith 7 of 7 (6 + 1, the weapon's level inside the 6): " + await zHead());
  zb = await zBoxes();
  check(zb.all === 7 && zb.used === 7 && zb.kept === 1, V + " weapon kept: 7 boxes, the weapon's marked " + JSON.stringify(zb));
  await addsUp("weapon kept");
  await tryWant(zPick("Skill Slots Up+7"));
  check(/^Skill Slots Up\+7 not added: Zenith skills come 7 levels at most.*the kept weapon's Skill Slots Up\+1 is among them/.test(await notice()),
        V + " weapon kept: Skill Slots Up+7 with Vampirism Up+1 is refused (8 levels): " + await notice());
  await shot("find-zenith-weapon-same");
  // the search agrees: the wanted +6 is the total, the weapon's level included, and the cards light it
  await searched();
  q = await lastQuery();
  check(q.weaponId === APOPHIS && q.wanted.some(function (w) { return w.zenith === zPick("Skill Slots Up+6").skill.slice(1) * 1 && w.level === 6; }),
        V + " the query wants Skill Slots Up+6 with the weapon kept " + JSON.stringify(q.wanted));
  const ssuLit = function (list, level) {
    let bad = null;
    const row = rulesJson.zenith.groups[1];
    list.forEach(function (c, i) {
      const r = Calc.compute(Calc.decode(c.set), ctxWith(""));
      const ok = r.zenith.some(function (z) { return z.lit && row.indexOf(z.id) >= level - 1; });
      if (!ok || c.unmet || r.problems.length) bad = bad || "#" + (i + 1) + " " + JSON.stringify(r.zenith);
    });
    return bad;
  };
  list = await cards();
  let bad = ssuLit(list, 6);
  check(list.length > 0 && !bad, V + " weapon kept, Skill Slots Up+6 + Vampirism Up+1: " + list.length + " cards, each with Skill Slots Up+6 in the calculator " + (bad || ""));
  // Keep on the builder's head (Skill Slots Up+1 too): counted at once, and the shown sets are searched again with it
  const before = await pg.evaluate(function () { return window.__sbSent.filter(function (m) { return m.type === "search"; }).length; });
  await pg.click('[data-focus="find|keep|head"]');
  await pg.waitForFunction(function (n) { return window.__sbSent.filter(function (m) { return m.type === "search"; }).length > n; }, before);
  await pg.waitForSelector("#sb-find-results .sb-find-count", { timeout: 30000 });
  q = await lastQuery();
  list = await cards();
  check(q.fixed.head === SSU_HEAD && list.length > 0 && list.every(function (c) { return Calc.decode(c.set).armour[0][1] === SSU_HEAD; }),
        V + " Keep on the builder's head searches again and every set wears it (" + list.length + " cards)");
  bad = ssuLit(list, 6);
  check(!bad, V + " with the kept head every card still has Skill Slots Up+6 " + (bad || ""));
  chips = await zChips();
  check(chips[0].name === "Skill Slots Up+6" && chips[0].from === "1 from the weapon, 1 from the kept head" && /Zenith 7 of 7$/.test(await zHead()) &&
        (await zBoxes()).kept === 2, V + " the kept head's level is counted in the same chip " + JSON.stringify(chips) + " " + await zHead());
  await shot("find-zenith-kept-head");
  // a different Zenith skill wanted with the weapon: the weapon's gets its own chip and both count; the kept head
  // adds its level to the weapon's skill, and stopping keeping the weapon drops its level and the 7th source
  await pg.click('[data-focus="find|clear"]');
  await pg.click('[data-focus="find|keep|head"]');
  await want(zPick("Vampirism Up+1"));
  chips = await zChips();
  check(chips.length === 2 && chips[1].name === "Skill Slots Up+1" && chips[1].from === "from the weapon" && /Zenith 2 of 7$/.test(await zHead()),
        V + " weapon kept + another Zenith skill: two chips, Zenith 2 of 7 " + JSON.stringify(chips) + " " + await zHead());
  await addsUp("weapon kept, another skill wanted");
  await pg.click('[data-focus="find|keep|head"]');
  await pg.waitForSelector('#sb-find-pieces .sb-pin [data-focus="find|keep|head"]');
  chips = await zChips();
  check(chips[1].name === "Skill Slots Up+2" && chips[1].from === "1 from the weapon, 1 from the kept head" && /Zenith 3 of 7$/.test(await zHead()),
        V + " Keep on a Zenith head changes the counts: " + JSON.stringify(chips) + " " + await zHead());
  await pg.click('[data-focus="find|keep|weapon"]');
  await pg.waitForFunction(function () { return !document.getElementById("sb-find-weapon-zenith"); });
  chips = await zChips();
  check(chips[1].name === "Skill Slots Up+1" && chips[1].from === "from the kept head" && /Zenith 2 of 6 \(\+1 from a Zenith weapon\)$/.test(await zHead()),
        V + " the weapon no longer kept: the head's level alone, 6 sources " + JSON.stringify(chips) + " " + await zHead());
  await addsUp("head kept, no weapon");
  await pg.click('[data-focus="find|keep|head"]');
  await pg.click('[data-focus="find|clear"]');

  // Keep on the builder's cuffs (player report 10 Dec, round 4: "cuffs ... don't appear in the pieces part"). The
  // player's set: Divine Caduceus (Skill Slots Up+1) and five ZX pieces (Skill Slots Up+1 on the chest and waist;
  // Rush Up, S. Assault Up+1, Obscurity Up on the others) kept, the cuffs Skill Slots Up PZ1 (size 2, Skill Slots
  // Up+1: the first cuff with a Zenith skill is the 7th source) and Tonfa・S. Attack (Hiden, size 0, Tonfa Tech 12).
  const CADUCEUS = 17147, ZX = [13631, 12372, 10522, 12050, 12386], PZ1 = 15567, HIDEN = 16252;
  await pg.evaluate(function (ids) {
    location.hash = "#s=" + window.ArmorCalc.encode({ v: 1, data: "v1.29", weapon: [11, ids[0], [], []],
      armour: ["head", "chest", "arms", "waist", "legs"].map(function (s, i) { return [s, ids[1][i], 1, []]; }), cuffs: [ids[2], ids[3]] });
  }, [CADUCEUS, ZX, PZ1, HIDEN]);
  await pg.waitForFunction(function () { return /Divine Caduceus/.test(document.body.textContent); });
  if (!(await pg.isVisible("#sb-find-q"))) await pg.click("#sb-tab-find");
  await weaponClass(11);
  for (const k of ["weapon", "head", "chest", "arms", "waist", "legs"]) {
    await pg.click('[data-focus="find|keep|' + k + '"]');
    await pg.waitForSelector('#sb-find-pieces .sb-pin [data-focus="find|keep|' + k + '"]');
  }
  const cuffChip = function (id) { return '#sb-find-pieces [data-focus="find|keep|cuff|' + id + '"]'; };
  check((await pg.textContent(cuffChip(PZ1))) === "+ Keep Skill Slots Up PZ1" && (await pg.textContent(cuffChip(HIDEN))) === "+ Keep Tonfa・S. Attack",
        V + " the builder's two cuffs are in the Pieces row with a Keep chip each");
  check(/Zenith 6 of 7$/.test(await zHead()) && (await zChips()).some(function (c) { return c.name === "Skill Slots Up+3"; }),
        V + " the player's case before: weapon + 5 pieces kept, Zenith 6 of 7, Skill Slots Up+3 " + await zHead());
  // the Zenith cuff kept: its Skill Slots Up+1 joins the same chip, the 7th level
  await pg.click(cuffChip(PZ1));
  await pg.waitForSelector('#sb-find-pieces .sb-pin [data-focus="find|keep|cuff|' + PZ1 + '"]');
  chips = await zChips();
  const ssuChip = chips.find(function (c) { return /^Skill Slots Up/.test(c.name); });
  check(ssuChip && ssuChip.name === "Skill Slots Up+4" && ssuChip.from === "1 from the weapon, 1 from the kept chest, 1 from the kept waist, 1 from the kept cuff" &&
        /Zenith 7 of 7$/.test(await zHead()), V + " Keep on the Zenith cuff: Skill Slots Up+4 with the cuff as a source, Zenith 7 of 7 " + JSON.stringify(chips) + " " + await zHead());
  zb = await zBoxes();
  check(zb.all === 7 && zb.used === 7 && zb.kept === 7, V + " Zenith cuff kept: 7 boxes, all kept gear's " + JSON.stringify(zb));
  await addsUp("weapon, five pieces and the Zenith cuff kept");
  check(/Keep Cuff: Skill Slots Up PZ1/.test(await pg.textContent("#sb-find-pieces")) && !!(await pg.$(cuffChip(HIDEN))),
        V + " the kept cuff has its chip; the Hiden cuff (size 0) still fits beside it and is offered");
  // the Hiden cuff kept too: a wanted Tonfa Tech skill takes the slot the cuff adds (1 of 20 skills)
  await pg.click(cuffChip(HIDEN));
  await pg.waitForSelector('#sb-find-pieces .sb-pin [data-focus="find|keep|cuff|' + HIDEN + '"]');
  const TONFA_TECH = byName("Tonfa Tech (Expert)");
  await want(TONFA_TECH);
  check(/^1 of 20 skills · Zenith 7 of 7$/.test(await zHead()), V + " a kept Tonfa Hiden cuff: the Tonfa Tech skill takes its own slot (of 20) " + await zHead());
  await want(zPick("Skill Slots Up+4"));
  chips = await zChips();
  check(chips.filter(function (c) { return /^Skill Slots Up/.test(c.name); }).length === 1 && /Zenith 7 of 7$/.test(await zHead()),
        V + " wanting Skill Slots Up+4 (the kept total) keeps one chip and 7 of 7 " + JSON.stringify(chips));
  await searched();
  q = await lastQuery();
  list = await cards();
  check(JSON.stringify(q.fixedCuffs) === JSON.stringify([PZ1, HIDEN]) && q.weaponId === CADUCEUS && q.fixed.legs === ZX[4],
        V + " the query keeps both cuffs, the weapon and the pieces " + JSON.stringify(q.fixedCuffs));
  let cuffBad = null;
  list.forEach(function (c, i) {
    const s = Calc.decode(c.set), r = Calc.compute(s, ctxWith(""));
    const row = rulesJson.zenith.groups[1];
    if (JSON.stringify(s.cuffs) !== JSON.stringify([PZ1, HIDEN])) cuffBad = cuffBad || "#" + (i + 1) + " cuffs " + JSON.stringify(s.cuffs);
    else if (!r.zenith.some(function (z) { return z.lit && row.indexOf(z.id) >= 3; })) cuffBad = cuffBad || "#" + (i + 1) + " no Skill Slots Up+4 " + JSON.stringify(r.zenith);
    else if (!r.limit.hidenTech || c.unmet || r.problems.length) cuffBad = cuffBad || "#" + (i + 1) + " Hiden slot " + JSON.stringify(r.limit) + " " + r.problems.join("; ");
  });
  check(list.length > 0 && !cuffBad, V + " both cuffs kept: " + list.length + " cards, each wears both, Skill Slots Up+4 lit and the Hiden cuff's slot on " + (cuffBad || ""));
  await shot("find-cuffs-kept");
  // a Hiden cuff of another weapon's Tech tree: no slot for a Long Sword Tech skill (one Hiden cuff at most)
  await pg.click('[data-focus="find|clear"]');
  await weaponClass(7);
  await want(byName("LS Tech (Expert)"));
  check(/^1 of 19 skills/.test(await zHead()), V + " the kept Tonfa Hiden cuff gives no slot to a Long Sword Tech skill (of 19) " + await zHead());
  await pg.click('[data-focus="find|clear"]');
  await weaponClass(11);
  // stop keeping both: the chips come back, the counts drop to 6 of 7, the search picks cuffs again
  await pg.click('#sb-find-pieces .sb-pin [data-focus="find|keep|cuff|' + HIDEN + '"]');
  await pg.waitForSelector('#sb-find-pieces button.sb-chip[data-focus="find|keep|cuff|' + HIDEN + '"]');
  await pg.click('#sb-find-pieces .sb-pin [data-focus="find|keep|cuff|' + PZ1 + '"]');
  await pg.waitForSelector('#sb-find-pieces button.sb-chip[data-focus="find|keep|cuff|' + PZ1 + '"]');
  check(/Zenith 6 of 7$/.test(await zHead()) && !(await pg.$("#sb-find-pieces .sb-pin [data-focus^=\"find|keep|cuff|\"]")),
        V + " cuffs no longer kept: Keep chips back, Zenith 6 of 7 " + await zHead());
  await want(zPick("Skill Slots Up+4"));
  await searched();
  q = await lastQuery();
  list = await cards();
  check(q.fixedCuffs.length === 0 && list.length > 0 && list.every(function (c) { return !c.unmet; }) && !ssuLit(list, 4),
        V + " un-keep: the search picks its own cuffs again and still reaches Skill Slots Up+4 (" + list.length + " cards)");
  await pg.click('[data-focus="find|clear"]');
  for (const k of ["weapon", "head", "chest", "arms", "waist", "legs"]) await pg.click('#sb-find-pieces .sb-pin [data-focus="find|keep|' + k + '"]');

  // gear tiers, decoration sources and weapon slots (player requests 20 Dec 2026): from All a tier chip means only
  // that tier; the query carries them and every card follows them
  await weaponClass(7);
  await want(level("Attack", 25));
  await want(level("Evasion", 20));
  await pg.click('[data-focus="find|tier|gp"]');
  await pg.click('[data-focus="find|source|raviente"]');
  await pg.click('[data-focus="find|wslots|0"]');
  check(/only GP/.test(await pg.textContent(".sb-find-filters-now")) && /no Raviente decorations/.test(await pg.textContent(".sb-find-filters-now")) &&
        /0 weapon slots/.test(await pg.textContent(".sb-find-filters-now")), V + " the filters' summary names the tier, source and weapon slots: " +
        await pg.textContent(".sb-find-filters-now"));
  await shot("find-filters");
  await searched();
  q = await lastQuery();
  list = await cards();
  const ravi = new Set(decoSourcesJson.sources.find(function (x) { return x[0] === "raviente"; })[2]);
  let tierBad = null;
  list.forEach(function (c, i) {
    const s = Calc.decode(c.set);
    s.armour.forEach(function (a) {
      const p = a[1] ? pieceObj(pieceById[a[0]][a[1]]) : null;
      if (p && RankJs.tier(Object.assign({}, p, { craft: RankJs.pieceCraft(p.craft, p.rarity, p.limitKind) })) !== "gp") tierBad = tierBad || "#" + (i + 1) + " " + p.name;
      a[3].forEach(function (d) { if (ravi.has(d)) tierBad = tierBad || "#" + (i + 1) + " Raviente decoration " + d; });
    });
    if (s.weapon[3].length) tierBad = tierBad || "#" + (i + 1) + " weapon decorations with 0 weapon slots";
  });
  check(JSON.stringify(q.tiers) === '["gp"]' && q.excludeSources.indexOf("raviente") !== -1 && q.weaponSlots === 0,
        V + " the query has the tier, the source left out and 0 weapon slots " + JSON.stringify([q.tiers, q.excludeSources, q.weaponSlots]));
  check(list.length > 0 && !tierBad, V + " GP only, no Raviente decorations, no weapon slots: " + list.length + " cards " + (tierBad || ""));
  allConfirmed(list, [level("Attack", 25), level("Evasion", 20)], "GP only", false, 0);
  // 3 weapon slots: the sets found are searched again (a filter that changes which sets exist) and fill them
  await pg.click('[data-focus="find|wslots|3"]');
  await pg.waitForSelector("#sb-find-results .sb-find-count", { timeout: 30000 });
  q = await lastQuery();
  list = await cards();
  check(q.weaponSlots === 3, V + " weapon slots 3 searches again with them");
  allConfirmed(list, [level("Attack", 25), level("Evasion", 20)], "GP only, 3 weapon slots", false, 3);
  check(/Any Long Sword with 3 slots/.test(await pg.textContent('.sb-result[data-index="0"]')), V + " the card names the weapon's slots it fills");
  // more skills that fit the first set (Athena's additional skills): a list, and Load with it puts set and skill in
  await pg.click('.sb-result[data-index="0"] .sb-result-more');
  await pg.waitForSelector("#sb-more-list li", { timeout: 30000 });
  const moreN = (await pg.$$("#sb-more-list li")).length;
  const moreFirst = await pg.textContent("#sb-more-list li:first-child .sb-more-name");
  await shot("find-more-skills");
  const hashBefore = await pg.evaluate(function () { return location.hash; });
  await pg.click("#sb-more-list li:first-child button");
  await pg.waitForFunction(function () { return document.getElementById("sb-app").getAttribute("data-view") === "equip"; });
  await pg.waitForFunction(function (h) { return location.hash !== h; }, hashBefore);
  const withMore = await setInAddressOf(pg);
  const mr = Calc.compute(withMore, Object.assign(ctxWith(""), { anyWeaponSlots: 3 }));
  check(moreN > 0 && mr.active.some(function (a) { return !a.dropped && a.name === moreFirst; }) && !mr.problems.length,
        V + " More skills that fit lists " + moreN + " skills; Load with it gives a set with " + moreFirst + " " +
        JSON.stringify([withMore, mr.problems, mr.active.map(function (a) { return a.name + (a.dropped ? "(dropped)" : ""); })]));
  await pg.click("#sb-tab-find");
  await pg.click('[data-focus="find|tier|all"]');
  await pg.click('[data-focus="find|source|raviente"]');

  // Low gear only (player request 26 Dec 2026): no G Rank decoration or cuff in the sets, and a line says so; with a G
  // Rank tier added the line goes
  await pg.click('[data-focus="find|tier|low"]');
  check(/none from G Rank/.test(await pg.textContent(".sb-sources-note")), V + " Low only: a line says the decorations follow the tier");
  await shot("find-low-filters");
  await searched();
  q = await lastQuery();
  list = await cards();
  const LOW = new Set((decoSourcesJson.hr["1"] || []).concat(decoSourcesJson.hr["2"] || []));
  const lowBad = [].concat(...list.map(function (c) { const s = Calc.decode(c.set); return [].concat(s.weapon[3], s.cuffs, ...s.armour.map(function (a) { return a[3]; })); }))
    .filter(function (id) { return !LOW.has(id); }).map(function (id) { return items[id].name; });
  check(JSON.stringify(q.tiers) === '["low"]' && list.length > 0 && list.every(function (c) { return !c.unmet; }) && !lowBad.length,
        V + " Low only: " + list.length + " cards, only decorations and cuffs up to HR30 " + lowBad.slice(0, 5).join(", "));
  allConfirmed(list, [level("Attack", 25), level("Evasion", 20)], "Low only", false, 3);
  await shot("find-low");
  await pg.click('[data-focus="find|tier|gx"]');
  check(!(await pg.$(".sb-sources-note")), V + " Low and GX: no such line");
  await pg.click('[data-focus="find|tier|all"]');

  // Musou, Weapon Tech and PZ cuffs (player request 22 Dec 2026, Fred: "musou decos", "exclude weapon tech and PZ
  // cuffs"): on by default; each one unticked sends its deco-sources.json list in excludeSources and no card has an item of it. This Long
  // Sword list has a Musou decoration, a Weapon Tech item and a PZ cuff in every one of its 50 sets with all ticked.
  await leaveOutCase(pg, V, { want: want, searched: searched, lastQuery: lastQuery, cards: cards, zPick: zPick, byName: byName, shot: shot });
  await openAnyWeaponCase(pg, V, { want: want, searched: searched, cards: cards, byName: byName, shot: shot });
  await levelsCase(pg, V, { want: want, searched: searched, lastQuery: lastQuery, cards: cards, setInAddress: function () { return setInAddressOf(pg); }, shot: shot });

  const over = await pg.evaluate(function () {
    const m = document.querySelector("main") || document.body;
    return Math.max(m.scrollWidth - m.clientWidth, Math.ceil(m.getBoundingClientRect().right - document.documentElement.clientWidth));
  });
  check(over <= 0, V + ": no sideways scrolling (" + over + " px)");
  check(!errors.length, V + ": no script errors " + errors.join(" | "));
  await ctx.close();
}

/** A result with decorations for "any weapon" opened in the builder shows the same skill points as its card, and picking a
    weapon keeps the decorations that fit (Fred, 26 Dec 2026: Strong Attack 50 on the card, 47 in the opened set). */
async function openAnyWeaponCase(pg, V, h) {
  // (leaveOutCase cleared the wanted skills) Low gear: small decorations, so the sets need the weapon's slots, and the search is quick
  // fully upgraded: at a Low hunter's level the pieces have fewer slots, and no set of the list uses the weapon's
  await pg.click('[data-focus="find|tier|low"]');
  check(await pg.getAttribute('#sb-find-levels [data-levels="rank"]', "aria-pressed") === "true", V + " levels: Low starts at your rank");
  await pg.click('#sb-find-levels [data-levels="full"]');
  const names = [level("Attack", 25), level("Sharpness", 10)];
  for (const w of names) await h.want(w);
  await h.searched();
  const list = await h.cards();
  const at = list.findIndex(function (c) { const s = Calc.decode(c.set); return !s.weapon[1] && s.weapon[3].length; });
  check(at >= 0, V + " open a result: one of " + list.length + " cards has decorations for any weapon");
  if (at < 0) return;
  const sel = '.sb-result[data-index="' + at + '"]', want = Calc.decode(list[at].set);
  const bars = await pg.$$eval(sel + " .sb-rbar", function (l) {
    return l.map(function (b) { return [b.getAttribute("data-skill"), parseInt(b.querySelector(".sb-rbar-pts").textContent, 10)]; });
  });
  await pg.click(sel + " .sb-result-load");
  await pg.waitForFunction(function () { return document.getElementById("sb-app").getAttribute("data-view") === "equip"; });
  const inAddress = function () {
    return pg.evaluate(function () { return location.hash; }).then(function (x) { return Calc.decode(/s=([A-Za-z0-9_-]+)/.exec(x)[1]); });
  };
  const points = function () {
    return pg.$$eval("#sb-summary .sb-skill-meta", function (l) { return l.map(function (e) { return e.textContent; }).join(" | "); });
  };
  const opened = await inAddress(), text = await points();
  check(opened.weapon[1] === 0 && JSON.stringify(opened.weapon[3]) === JSON.stringify(want.weapon[3]),
        V + " the opened set keeps the weapon's decorations " + JSON.stringify(opened.weapon));
  check(bars.length === names.length && bars.every(function (b) { return text.indexOf(" +" + b[1]) !== -1; }),
        V + " the opened set shows the card's points " + JSON.stringify(bars) + " in " + text.slice(0, 160));
  check(!/need a weapon picked/.test(await pg.textContent("#sb-app")), V + " no problem line about the missing weapon");
  check((await pg.$$(".sb-weapon .sb-socket.is-filled")).length === want.weapon[3].length && !!(await pg.$(".sb-any-weapon")),
        V + " the weapon card shows them without a weapon");
  await h.shot("open-any-weapon");
  // pick a weapon with 3 slots: they move into it
  await pg.click('[data-focus="weapon|id"]');
  await pg.waitForSelector("#sb-rows .sb-row-name");
  const name = await pg.$$eval("#sb-rows tbody tr", function (l) {
    const tr = l.find(function (x) { const c = x.querySelector('[data-label="Slots"]'); return c && c.textContent === "\u25cf\u25cf\u25cf"; });
    if (!tr) return "";
    tr.querySelector(".sb-use").click();
    return tr.querySelector(".sb-row-name").textContent;
  });
  check(!!name, V + " the weapon list has a weapon with 3 slots");
  await pg.waitForFunction(function () { return !document.querySelector("dialog[open]"); });
  const picked = await inAddress(), after = await points();
  check(picked.weapon[1] > 0 && JSON.stringify(picked.weapon[3]) === JSON.stringify(want.weapon[3]),
        V + " a weapon with 3 slots takes the decorations " + JSON.stringify(picked.weapon) + " " + name);
  check(bars.every(function (b) { return after.indexOf(" +" + b[1]) !== -1; }), V + " the points stay with the weapon " + after.slice(0, 160));
}

/** Armour levels (player request 26 Dec 2026, .itsfred): at High each piece is shown at the level an HR99 hunter can reach,
    "Fully upgraded" gives the top levels; the level goes with the set into the builder, its link and a reload, and
    the piece's view says what the next level gives and needs. No choice with G Rank gear. */
async function levelsCase(pg, V, h) {
  await pg.click("#sb-tab-find");
  await pg.click('[data-focus="find|clear"]');
  await pg.click('[data-focus="find|tier|all"]');
  check(!(await pg.$("#sb-find-levels")), V + " levels: no choice without a tier before G Rank");
  await pg.click('[data-focus="find|tier|gx"]');
  check(!(await pg.$("#sb-find-levels")), V + " levels: no choice for GX");
  await pg.click('[data-focus="find|tier|all"]');
  await pg.click('[data-focus="find|tier|high"]');
  await pg.click('#sb-find-levels [data-levels="rank"]');   // openAnyWeaponCase chose the other one
  const pressed = function () { return pg.$$eval("#sb-find-levels [data-levels]", function (l) { return l.map(function (b) { return b.textContent + ":" + b.getAttribute("aria-pressed"); }).join(" "); }); };
  check(await pressed() === "At your rank:true Fully upgraded:false" && /up to HR99\./.test(await pg.textContent(".sb-levels-note")),
        V + " levels: High at your rank goes up to HR99: " + await pressed() + " " + await pg.textContent(".sb-levels-note"));
  const high = await pg.evaluate(function () {
    const of = function (s) { return Math.min.apply(null, Array.from(document.querySelectorAll(s), function (b) { return b.getBoundingClientRect().height; })); };
    return { levels: of("#sb-find-levels button"), tiers: of('[data-focus^="find|tier|"]') };
  });
  check(high.levels >= (/phone/.test(V) ? 40 : high.tiers), V + " levels: the two buttons are as big as the tier buttons, 40 px on a phone " + JSON.stringify(high));
  for (const w of [level("Attack", 25), level("Evasion", 20)]) await h.want(w);
  await h.searched();
  const ranks = readJson("data/armor/level-ranks.json");
  const reach = function (a) {   // the level-ups whose materials come up to HR99 (bands 1-4), from the data file
    const p = ranks.patterns[ranks.pieces[a[0]][a[1]]], stop = p.search(/[^1-4]/);
    return stop < 0 ? p.length + 1 : stop + 1;
  };
  const armour = function (c) { return Calc.decode(c.set).armour.filter(function (a) { return a[1]; }); };
  const topOf = function (a) { return pieceById[a[0]][a[1]][8]; };
  let list = await h.cards();
  check((await h.lastQuery()).levels === "rank" && list.length > 0 && list.every(function (c) { return !c.unmet && armour(c).every(function (a) { return a[2] === reach(a); }); }),
        V + " levels: every piece of " + list.length + " High cards at the level an HR99 hunter can reach");
  const at = list.findIndex(function (c) { return armour(c).some(function (a) { return a[2] < topOf(a); }); });
  check(at >= 0, V + " levels: a High card has a piece below its top level");
  if (at < 0) return;
  const sel = '.sb-result[data-index="' + at + '"]', held = armour(list[at]).find(function (a) { return a[2] < topOf(a); });
  const note = await pg.textContent(sel + " .sb-result-levels");
  check(note.indexOf(pieceById[held[0]][held[1]][1] + " Lv " + held[2] + " of 7: Lv " + (held[2] + 1) + " needs materials from HR100-299.") !== -1, V + " levels: the card says why: " + note);
  const ink = await pg.evaluate(function (s) {   // dark text on the card's parchment
    return getComputedStyle(document.querySelector(s + " .sb-result-levels li")).color.match(/\d+/g).slice(0, 3).map(Number);
  }, sel);
  check(Math.max.apply(null, ink) < 130, V + " levels: the reason is readable on the card " + ink);
  await h.shot("find-levels-rank");
  // fully upgraded: searched again at once, top levels
  await pg.click('#sb-find-levels [data-levels="full"]');
  await pg.waitForFunction(function () {
    const s = window.__sbSent.filter(function (m) { return m.type === "search"; }).pop(), c = document.querySelector("#sb-find-results .sb-find-count");
    return s.query.levels === "full" && c && !/so far/.test(c.textContent) && !document.querySelector("#sb-find-cancel:not([hidden])");
  }, null, { timeout: 60000 });
  list = await h.cards();
  check(list.length > 0 && list.every(function (c) { return armour(c).every(function (a) { return a[2] === topOf(a); }); }) && !(await pg.$(".sb-result-levels")) &&
        /fully upgraded/.test(await pg.textContent(".sb-find-filters-now")), V + " levels: Fully upgraded gives the top levels in " + list.length + " cards");
  await pg.click('#sb-find-levels [data-levels="rank"]');
  await h.searched();
  await pg.waitForSelector(sel + " .sb-result-levels");
  // into the builder: the level is in the address and stays after a reload; the piece says what the next level needs
  await pg.click(sel + " .sb-result-load");
  await pg.waitForFunction(function () { return document.getElementById("sb-app").getAttribute("data-view") === "equip"; });
  const same = function (set) { const a = set.armour.find(function (x) { return x[0] === held[0]; }); return a[1] === held[1] && a[2] === held[2]; };
  check(same(await h.setInAddress()), V + " levels: the opened set keeps Lv " + held[2]);
  await pg.reload({ waitUntil: "load" });
  await pg.waitForSelector("#sb-app[data-ready]");
  check(same(await h.setInAddress()), V + " levels: the link keeps Lv " + held[2]);
  await pg.click('[data-focus="' + held[0] + '|piece"]');
  await pg.waitForSelector(".sb-next-needs");
  const next = await pg.textContent(".sb-next-level"), row = pieceById[held[0]][held[1]];
  const def = rules.defenceAt({ defence: row[3], def_growth: row[12] }, held[2] + 1);
  const li = readJson("data/levels/armour-" + held[0] + ".json").list[held[1]], lists = readJson("data/levels/armour-lists.json");
  const needs = lists.lists[li][held[2] - 1].map(function (m) { return lists.items[m[0]][0]; });
  check(next.indexOf("Lv " + (held[2] + 1) + " gives defence " + def + " ") === 0 && needs.length && needs.every(function (n) { return next.indexOf(n) !== -1; }) && /zenny/.test(next),
        V + " levels: the next level: " + next + " (" + needs.join(", ") + ")");
  await h.shot("next-level");
  await pg.keyboard.press("Escape");
  await pg.waitForFunction(function () { return !document.querySelector("dialog[open]"); });
  await pg.click("#sb-tab-find");
}

/** The decoration and cuff ticks with the real engine (see the call in realSearch). h: realSearch's helpers. */
async function leaveOutCase(pg, V, h) {
  const LO = ["musou", "tech", "pz"];
  const lists = {};
  LO.forEach(function (k) {
    const row = decoSourcesJson.sources.find(function (x) { return x[0] === k; });
    lists[k] = new Set(row ? row[2] : []);
  });
  const festi = decoSourcesJson.sources.find(function (x) { return x[0] === "festival"; })[2];
  check(festi.length > 500 && festi.indexOf(7911) !== -1 && festi.indexOf(7931) !== -1,
        V + " the festival list has the GX decorations refined from Festival armour (Roses BM GX1, Strega BM GX1): " + festi.length);
  check(lists.musou.size === 52 && lists.tech.size > 200 && lists.pz.size > 200,
        V + " deco-sources.json has the musou (52: the rule + the player's series list), tech and pz lists: " + LO.map(function (k) { return k + " " + lists[k].size; }).join(", "));
  const uses = function (list, k) {
    return list.filter(function (c) {
      const s = Calc.decode(c.set);
      const ids = [].concat(s.weapon[3], s.cuffs, ...s.armour.map(function (a) { return a[3]; }));
      return ids.some(function (id) { return lists[k].has(id); });
    }).length;
  };
  const summary = function () { return pg.textContent(".sb-find-filters-now"); };
  // the search's own answer, not the "Best N sets so far" of a running one
  const finished = function () {
    return pg.waitForFunction(function () {
      const c = document.querySelector("#sb-find-results .sb-find-count");
      return c && !/so far/.test(c.textContent) && !document.querySelector("#sb-find-cancel:not([hidden])");
    }, null, { timeout: 60000 });
  };
  await pg.click('[data-focus="find|clear"]');
  for (const w of [h.zPick("Skill Slots Up+1"), h.byName("Strong Attack+4"), h.byName("Issen+2"), h.byName("LS Tech (Kaiden)")]) await h.want(w);
  // one list (owner, 22 Dec 2026): a tick always means "may be used", all on by default; no "Zenith pieces" tick
  const ALL = ["raviente", "festival", "musou", "fatalis", "road", "tower", "tech", "pz"];
  const boxes = await pg.$$eval("#sb-find-sources input", function (l) { return l.map(function (i) { return [i.getAttribute("data-focus"), i.checked]; }); });
  check(JSON.stringify(boxes) === JSON.stringify(ALL.map(function (k) { return ["find|source|" + k, true]; })),
        V + " one list of eight decoration and cuff ticks, all on by default " + JSON.stringify(boxes));
  const filterText = await pg.textContent(".sb-find-filters");
  check(!(await pg.$('[data-focus="find|zenith"], [data-focus="find|tower"], #sb-find-leaveout, [data-focus^="find|leaveout"]')) &&
        !/Leave out Musou|Zenith pieces/.test(filterText) && !!(await pg.$('[data-focus="find|owned"]')),
        V + " no Leave out group and no Zenith pieces tick; Only what I own is still there");
  // the Sky Corridor tick is the engine's own switch, not a source; two unticked are named together
  await pg.click('[data-focus="find|source|tower"]');
  await pg.click('[data-focus="find|source|musou"]');
  await h.searched();
  const two = await h.lastQuery();
  check(two.allowTowerDecos === false && two.allowZenith === true && JSON.stringify(two.excludeSources) === '["musou"]' &&
        /no Musou, Sky Corridor decorations/.test(await summary()),
        V + " Sky Corridor and Musou unticked: the query and the summary say so " + JSON.stringify([two.allowTowerDecos, two.excludeSources]) + " " + await summary());
  await pg.click('[data-focus="find|source|tower"]');
  await pg.click('[data-focus="find|source|musou"]');
  await finished();
  await h.searched();
  await finished();   // not the "so far" list of a running search
  let q = await h.lastQuery();
  const base = await h.cards();
  const off = LO.map(function (k) { return uses(base, k); });
  check(q.excludeSources.length === 0 && base.length > 0 && base.every(function (c) { return !c.unmet; }) && off.every(function (n) { return n > 0; }) &&
        !/ · no /.test(await summary()),
        V + " all ticked: the plain search, the sets use Musou decorations, Tech items and PZ cuffs " + JSON.stringify([q.excludeSources, base.length, off]));
  const labels = { musou: /no Musou decorations/, tech: /no Weapon Tech/, pz: /no PZ cuffs/ };
  for (const k of LO) {
    await pg.click('[data-focus="find|source|' + k + '"]');
    await pg.waitForFunction(function (k) {
      const s = window.__sbSent.filter(function (m) { return m.type === "search"; }).pop();
      return s && s.query.excludeSources.indexOf(k) !== -1;
    }, k);
    await finished();
    q = await h.lastQuery();
    const list = await h.cards();
    check(JSON.stringify(q.excludeSources) === JSON.stringify([k]) && labels[k].test(await summary()),
          V + " without " + k + ": the query and the summary say so " + JSON.stringify(q.excludeSources) + " " + await summary());
    check(list.length > 0 && uses(list, k) === 0 && list.every(function (c) { return !c.unmet; }),
          V + " without " + k + ": " + list.length + " cards, none with an item of it (" + uses(list, k) + ")");
    if (k === "pz") await h.shot("find-leave-out");
    await pg.click('[data-focus="find|source|' + k + '"]');
    await pg.waitForFunction(function () {
      const s = window.__sbSent.filter(function (m) { return m.type === "search"; }).pop();
      return s && s.query.excludeSources.length === 0;
    });
    await finished();
  }
  const again = await h.cards();
  check(JSON.stringify(again.map(function (c) { return c.set; })) === JSON.stringify(base.map(function (c) { return c.set; })),
        V + " everything ticked again gives the same sets as before (" + again.length + " vs " + base.length + ", first difference at card " +
        (again.findIndex(function (c, i) { return !base[i] || c.set !== base[i].set; }) + 1) + ")");
  await pg.click('[data-focus="find|clear"]');
}

let chromium;
try { chromium = require("playwright").chromium; } catch (e) { console.log("needs playwright (NODE_PATH=/root/work/pw-tools/node_modules)"); process.exit(2); }
run(chromium).then(function () {
  console.log(failed ? failed + " problem(s)" : "set builder OK" + (PART ? " (" + PART + ")" : ""));
  process.exit(failed ? 1 : 0);
}).catch(function (e) { console.log("FAIL " + e.stack); process.exit(1); });
