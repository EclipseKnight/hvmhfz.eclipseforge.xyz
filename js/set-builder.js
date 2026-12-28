/* Set builder page (set-builder.html): build an armour set on cards, or pick the skills you want and let "Find
   sets" (js/set-builder-find.js) look for sets that reach them.

   Layout (css/set-builder.css, docs/armor-set-builder.md "Page layout"): the main view is the set at a glance: the
   cards (weapon, five armour pieces with their level and decoration sockets, cuffs) and the set's summary (defence
   and resistances, active skills, Zenith skills, problems; every tree's points folded below). Everything you pick
   opens in one modal window (js/modal.js; a full-screen sheet on a phone): a card or socket opens its list
   (searchable, sortable, the list filters folded above it; pointing at a row compares it with what you have), a
   row opens its details (skill points, slots, defence, resistances, rank, materials) with "Use this", a filled
   card opens its piece (level, decorations, change, remove). Nothing is a dropdown-only flow: every card, socket,
   row and chip is a button; Enter in a list's search uses its first row, Escape or the phone's Back closes.

   Data (static, dev/make-armor-data.py): data/armor/index.json (decorations, cuffs, sigils, weapon Zenith skills,
   Tower flags and automatic skills, skill names), data/armor/<slot>.json (pieces; loaded when the slot is first
   opened or a set needs it), data/armor/rules.json (the game's skill rules and skill trees, read by
   js/armor-rules.js), data/weapons/index.json and data/weapons/<type>.json (weapons and their slots). The sums are
   js/armor-calc.js. The set lives in the address (#s=..., the set format of js/armor-calc.js), so a link shares it;
   nothing is sent to a server unless the player posts the set (or asks what is missing, below): the "Community
   sets" panel below the editor (js/community-api.js, js/set-post-form.js) posts it with POST
   /api/account/armor-sets, or, with &edit=<id> in the address (the link "My sets" on community-sets.html gives),
   changes that set of the player's with PUT.

   Signed in, the "Your character" panel and "Missing for this set" (js/set-builder-mine.js, js/armor-owned.js)
   load one of the player's characters from the API (read-only): its worn set or a My Set into the builder, an
   "Only what I own" filter for every list, and what the set still needs. */
(function () {
  "use strict";

  var UI = window.BuilderUI;
  var Calc = window.ArmorCalc;
  var Rank = window.ArmorRank;
  var SLOT_NAMES = { head: "Head", chest: "Chest", arms: "Arms", waist: "Waist", legs: "Legs" };
  var RES_NAMES = { fire: "Fire", water: "Water", thunder: "Thunder", ice: "Ice", dragon: "Dragon" };
  var RES_ORDER = ["fire", "water", "thunder", "ice", "dragon"];   // as the game's status screen lists them
  var PAGE = 80;                                                     // list rows shown before "Show more"
  // hvmhfz_re part 360: the cuff places' rule, on the cuff card and above the cuff list
  var CUFF_HINT = "A cuff takes 1 or 2 of the 2 slots. Only a Hiden cuff adds a skill slot while its Tech skill is on; " +
    "one Hiden cuff at most.";
  // The game's equipment icon colours by rarity (js/game-icons.js RANK_COLOUR; our data's rarity counts from 1).
  var RANK_COLOUR = [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  // Weapon class slugs whose icon file has another name (assets/icons/1x/<slug>-<colour>.png).
  var ICON_SLUG = { "dual-swords": "dual-blades", "switch-axe-f": "switch-axe" };

  var app = document.getElementById("sb-app");
  var editor = document.getElementById("sb-editor");
  var summary = document.getElementById("sb-summary");
  var findBox = document.getElementById("sb-find");
  var mineBox = document.getElementById("sb-mine-box");
  var status = document.getElementById("sb-status");
  var postBox = document.getElementById("sb-post");
  var Api = window.CommunityApi;
  var Form = window.SetPostForm;
  // The one modal window of the editor. Its view stack (ui.stack, last = shown): {view: "list"} (the list of
  // state.edit), {view: "detail", id} (one row of that list), {view: "slot", where} (a filled card: "weapon" or an
  // armour slot), {view: "filters"} (the list filters), {view: "missing"} (Missing for this set).
  var ui = { modal: null, stack: [], returnFocus: null, shownView: "" };
  var listBox = null;      // the list's <section id="sb-list"> while the list view is shown

  var data = { index: null, rules: null, types: [], weapons: {}, pieces: {}, items: {}, weaponIds: null };
  var loading = {};
  // edit: what the centre list is for: {kind: "class"|"weapon"|"piece"|"deco"|"cuff", slot, where, index}
  // rank: the hunter's rank for the lists and Find sets (js/armor-rank.js): band 0 = any, 1-7; gr and gsr as typed
  // canGet: "What I can get" = only what players can get, at the hunter's rank (filled from a loaded character)
  // filtersOpen: the list filters unfolded above a list; treesOpen: every tree's points unfolded in the summary
  var state = { set: Calc.empty(), gender: "", obtainable: true, canGet: false, rank: { band: 0, gr: "", gsr: "" }, edit: { kind: "class" },
                view: "equip", list: freshList(), allTrees: false, preview: null, filtersOpen: false, treesOpen: null };
  var optionCache = {};
  var current = null;      // the last compute() of the set shown
  // the Community sets panel: editId = the player's set the address names (&edit=), item = that set once loaded,
  // open = the form is showing, done = what the last post or save answered
  var post = { editId: null, item: null, open: false, done: null, note: "", loading: false, form: null };
  // the player's character part (js/set-builder-mine.js) and Find sets (js/set-builder-find.js); null until loaded
  var mine = null;
  var find = null;

  function freshList() { return { q: "", sort: "", dir: 0, limit: PAGE, slotted: false }; }

  /** The part of a list's cache key that the character changes (owned marks, the "only what I own" filter). */
  function ownKey() { return mine && mine.loaded() ? (mine.filtering() ? "|own" : "|have") + mine.version() : ""; }

  function el(tag, cls, text) { return UI.el(tag, cls, text); }

  function getJson(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error(url + ": " + res.status);
      return res.json();
    });
  }

  // ---- data ----------------------------------------------------------------------------------------

  function pieceObject(row) {
    return { id: row[0], name: row[1], rarity: row[2], defence: row[3], slots: row[4], maxSlots: row[5],
             res: row[6], flags: row[7], maxLevel: row[8], skills: row[9], auto: row[10], obtainable: !!row[11],
             defGrowth: row[12], slotGrowth: row[13], limitKind: row[14], zenith: row[15],
             // a G-rank or Zenith upgrade of an HR piece needs G Rank (js/armor-rank.js pieceCraft)
             craft: Rank.pieceCraft(row[16] || 0, row[2], row[14]),
             sp: !!row[17] };   // an SP piece: only it takes SP decorations (hvmhfz_re part 404)
  }

  // ---- the hunter's rank --------------------------------------------------------------------------------

  function rankBands() { return (data.index && data.index.rank && data.index.rank.bands) || []; }
  function rankClasses() { return (data.index && data.index.rank && data.index.rank.classes) || []; }

  /** The hunter's rank as js/armor-rank.js reads it (null = no filter). */
  function hunterRank() { return Rank.hunter(state.rank, rankBands()); }

  function rankKey() { var h = hunterRank(); return h ? "|r" + h.band + "." + h.gr + "." + h.gsr : ""; }

  /** A character was loaded: "What I can get" turns on (the first time) and its HR and GR fill the rank (with the
      tick on, or when no rank is set). */
  function rankFromCharacter(imp) {
    if (!imp) return;
    if (!state.canGetSeen) { state.canGetSeen = true; state.canGet = true; state.obtainable = true; }
    if (!state.canGet && (state.rank.band || state.rank.gr !== "")) return;
    fillRank(imp);
  }

  function fillRank(imp) {
    if (imp.gr) { state.rank.band = Rank.G_BAND; state.rank.gr = String(imp.gr); }
    else if (imp.hr) { state.rank.band = Rank.bandOfHr(imp.hr, rankBands()); state.rank.gr = ""; }
  }

  function charImport() { return mine && mine.importData ? mine.importData() : null; }

  /** "What I can get" on or off (the list filters and Find sets share it): on = only what players can get, at the
      loaded character's rank (or the rank picked); off = any rank. */
  function setCanGet(on) {
    state.canGet = !!on;
    state.canGetSeen = true;
    if (on) {
      state.obtainable = true;
      var imp = charImport();
      if (imp && (imp.hr || imp.gr)) fillRank(imp);
    } else state.rank = { band: 0, gr: "", gsr: state.rank.gsr };
  }

  /** The "What I can get" tick with a line saying what it means now (prefix "filter" / "find"). */
  function canGetControl(prefix, onChange) {
    var box = el("div", "sb-canget");
    var label = el("label", "bui-check sb-check sb-canget-check");
    var check = el("input");
    check.type = "checkbox";
    check.checked = state.canGet;
    check.setAttribute("data-focus", prefix + "|canget");
    check.addEventListener("change", function () { setCanGet(check.checked); onChange(); });
    label.appendChild(check);
    label.appendChild(el("strong", null, "What I can get"));
    box.appendChild(label);
    var h = hunterRank(), imp = charImport();
    var rank = h && h.gr ? "GR " + h.gr : h && h.band ? Rank.bandLabel(h.band, rankBands()) + " (no G Rank)" : "";
    var text = !state.canGet ? "Only what your rank allows and players can get" + (imp ? "" : " (sign in and load a character, or set your rank)")
      : (rank ? "Up to " + rank + (h.gsr !== null ? ", GSR " + h.gsr : "") : "Any rank: set your rank below") +
        " · only what players can get" + (imp ? " · from " + imp.name : "");
    var note = el("span", "sb-canget-note", text);
    note.id = prefix === "find" ? "sb-find-canget-note" : "sb-canget-note";
    box.appendChild(note);
    box.title = "Pieces the smithy offers at your HR band, GR and GSR (G-rank and Zenith upgrades need G Rank; an HR " +
      "hunter gets only decorations and cuffs of that rank), and only what players can get on this server. " +
      "Only what I own is a different filter: what is in your boxes.";
    return box;
  }

  /** The rank controls (band chips, GR, GSR), in the list filters and in Find sets (prefix "filter" / "find"). */
  function rankControls(prefix, onChange) {
    var box = el("div", "sb-rank-box");
    var chips = el("div", "sb-chips sb-rank-bands");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "HR band");
    for (var b = 0; b <= Rank.G_BAND; b++) {
      (function (band) {
        chips.appendChild(chip(Rank.bandLabel(band, rankBands()), state.rank.band === band, prefix + "|band|" + band, function () {
          state.rank.band = band;
          if (band !== Rank.G_BAND) state.rank.gr = "";
          if (!band) state.canGet = false;
          onChange();
        }));
      })(b);
    }
    box.appendChild(chips);
    var nums = el("div", "sb-rank");
    [["GR", "gr", "Your G Rank (0 before G Rank)"],
     ["GSR", "gsr", "Your G Supremacy Rank: pieces behind a GSR gate need it in one weapon class; this number is used for every class. Empty: GSR pieces stay in the lists, marked"]].forEach(function (r) {
      var l = el("label", "sb-rank-field");
      l.title = r[2];
      l.appendChild(el("span", null, r[0]));
      var input = el("input");
      input.type = "number";
      input.min = "0";
      input.max = "999";
      input.placeholder = "any";
      input.value = state.rank[r[1]];
      input.setAttribute("data-focus", prefix + "|" + r[1]);
      input.addEventListener("input", function () { state.rank[r[1]] = input.value; });
      input.addEventListener("change", function () {
        if (r[1] === "gr" && Number(input.value) > 0) state.rank.band = Rank.G_BAND;
        onChange();
      });
      l.appendChild(input);
      nums.appendChild(l);
    });
    box.appendChild(nums);
    return box;
  }

  /** The list cell of a piece's or weapon's craft rank; a GSR gate without a GSR given is marked. */
  function rankCell(r) {
    if (!r.craft) return el("span", "sb-none", "–");
    var g = Rank.gsrOf(r.craft);
    var h = hunterRank();
    var s = el("span", "sb-craft" + (g && (!h || h.gsr === null) ? " is-warn" : ""), Rank.text(r.craft, rankClasses()));
    s.title = Rank.title(r.craft, rankBands(), rankClasses()) + (g && (!h || h.gsr === null) ? ". Set your GSR to filter these" : "");
    return s;
  }

  /** The pieces of one slot, loaded once. */
  function loadSlot(slot) {
    if (data.pieces[slot]) return Promise.resolve(data.pieces[slot]);
    if (!loading[slot]) {
      loading[slot] = getJson("/data/armor/" + slot + ".json").then(function (json) {
        var byId = {};
        json.pieces.forEach(function (row) { byId[row[0]] = pieceObject(row); });
        data.pieces[slot] = { list: json.pieces, byId: byId };
        return data.pieces[slot];
      });
    }
    return loading[slot];
  }

  function typeOf(cls) {
    for (var i = 0; i < data.types.length; i++) if (data.types[i].class === cls) return data.types[i];
    return null;
  }

  /** The weapons of one class, loaded once. */
  function loadWeapons(cls) {
    var type = typeOf(cls);
    if (!type) return Promise.resolve(null);
    if (data.weapons[cls]) return Promise.resolve(data.weapons[cls]);
    var key = "w" + cls;
    if (!loading[key]) {
      loading[key] = Promise.all([getJson("/data/weapons/" + type.slug + ".json"), loadWeaponCraft()]).then(function (got) {
        var json = got[0];
        var f = {};
        json.fields.forEach(function (name, i) { f[name] = i; });
        var table = json.kind === "melee" ? "melee" : "ranged";   // bowguns and bows share the game's ranged table
        var auto = data.index.weaponAuto[table] || {};
        var extra = data.index.weapons[table] || {};
        var craft = (got[1] && got[1][table]) || {};
        var byId = {};
        json.weapons.forEach(function (w) {
          var x = extra[w[f.id]] || [0, 0];
          byId[w[f.id]] = { id: w[f.id], name: w[f.name], rarity: w[f.rarity], slots: w[f.slots] || 0,
                            defense: w[f.defense] || 0, auto: auto[w[f.id]] || 0, zenith: x[0], tower: !!x[1],
                            craft: craft[w[f.id]] || 0 };
        });
        // tech: the type's weapon techniques, for the Damage calculator's link (damageHref)
        data.weapons[cls] = { list: json.weapons, byId: byId, fields: f, kind: json.kind, tech: json.tech || [] };
        return data.weapons[cls];
      });
    }
    return loading[key];
  }

  /** The smithy's rank per weapon (data/armor/weapon-craft.json), loaded once; null when it does not load. */
  function loadWeaponCraft() {
    if (!loading.weaponCraft) loading.weaponCraft = getJson("/data/armor/weapon-craft.json").catch(function () { return null; });
    return loading.weaponCraft;
  }

  /** Loads what a set needs (its weapon class and pieces' slots). */
  function loadForSet(set) {
    var jobs = [];
    if (set.weapon[0] >= 0) jobs.push(loadWeapons(set.weapon[0]));
    set.armour.forEach(function (a) { if (a[1]) jobs.push(loadSlot(a[0])); });
    return Promise.all(jobs);
  }

  function ctx() {
    return {
      rules: data.rules,
      gender: state.gender,
      gr: hunterRank() && hunterRank().band ? hunterRank().gr : null,   // G cuffs need GR 50 (a note)
      piece: function (slot, id) { var p = data.pieces[slot]; return p ? p.byId[id] || null : null; },
      weapon: function (cls, id) { var w = data.weapons[cls]; return w ? w.byId[id] || null : null; },
      item: function (id) { return data.items[id] || null; }
    };
  }

  /** The weapon slots a set without a weapon uses: a set from Find sets keeps its "any weapon with N slots"
      decorations (weapon id 0), and they count until a weapon is picked, as they did in the search (Fred, 26 Dec
      2026: Strong Attack was 50 in the result and 47 in the opened set). 0 with a weapon or no such decorations. */
  function anyWeaponSlots(set) {
    if (set.weapon[1]) return 0;
    var used = set.weapon[3].reduce(function (sum, id) { return sum + itemSize(id); }, 0);
    return Math.min(used, Calc.MAX_DECOS);
  }

  /** extra: more ctx for js/armor-calc.js compute (Find sets: anyWeaponSlots, the weapon slots a result fills). */
  function compute(set, extra) { return Calc.compute(set, Object.assign(ctx(), { anyWeaponSlots: anyWeaponSlots(set) }, extra || {})); }

  function cloneSet(set) { return Calc.normalize(JSON.parse(JSON.stringify(set))); }

  // ---- icons and words --------------------------------------------------------------------------------

  function colourOf(rarity) { var c = RANK_COLOUR[Math.max(0, (rarity || 1) - 1)]; return c === undefined ? 0 : c; }

  function pieceIcon(slot, piece) { return "/assets/icons/1x/" + slot + "-" + (piece ? colourOf(piece.rarity) : 0) + ".png"; }

  function weaponIcon(cls, weapon) {
    var type = typeOf(cls);
    if (!type) return UI.PLACEHOLDER;
    return "/assets/icons/1x/" + (ICON_SLUG[type.slug] || type.slug) + "-" + (weapon ? colourOf(weapon.rarity) : 0) + ".png";
  }

  function icon(src, cls) {
    var img = el("img", "sb-icon" + (cls ? " " + cls : ""));
    img.alt = "";
    img.src = src || UI.PLACEHOLDER;
    if (src && src.indexOf("/assets/icons/1x/") === 0) {
      img.srcset = src + " 32w, " + src.replace("/1x/", "/2x/") + " 64w";
      img.sizes = "40px";
    }
    img.addEventListener("error", function () {
      img.removeAttribute("srcset");
      if (img.src.indexOf(UI.PLACEHOLDER) === -1) img.src = UI.PLACEHOLDER;
    });
    return img;
  }

  function itemIcon(id) { return UI.iconFor("item", id) || UI.PLACEHOLDER; }

  function treeName(id) { var t = data.rules.tree(id); return t ? t.name : "Tree " + id; }

  function skillText(skills) {
    return (skills || []).map(function (s) { return treeName(s[0]) + " " + signed(s[1]); }).join(", ");
  }

  function slotWord(n) { return n === 1 ? "1 slot" : n + " slots"; }

  function signed(v) { return v > 0 ? "+" + v : String(v); }

  function kindLabel(cls) { return data.rules.weaponKind(cls) === "gunner" ? "Gunner" : "Blademaster"; }

  // ---- the lists' rows ----------------------------------------------------------------------------------

  /** Per slot, each piece's defence and slots at its highest level and its search text (built once). */
  function slotFacts(slot) {
    var d = data.pieces[slot];
    if (!d.facts) {
      d.facts = {};
      d.list.forEach(function (row) {
        var p = d.byId[row[0]];
        d.facts[p.id] = {
          def: data.rules.defenceAt({ defence: p.defence, def_growth: p.defGrowth }, p.maxLevel),
          slots: data.rules.slotsAt({ slots: p.slots, max_slots: p.maxSlots, slot_growth: p.slotGrowth }, p.maxLevel),
          text: (p.name + " " + skillText(p.skills) + (p.zenith ? " " + data.rules.zenithName(p.zenith) : "")).toLowerCase()
        };
      });
    }
    return d.facts;
  }

  /** The pieces a slot's list offers: who can wear them, the weapon's kind, obtainable, owned. */
  function pieceRows(slot) {
    var kind = data.rules.weaponKind(state.set.weapon[0]);
    var key = slot + "|" + kind + "|" + state.gender + "|" + state.obtainable + ownKey() + rankKey();
    var rank = hunterRank();
    if (optionCache[key]) return optionCache[key];
    var own = mine && mine.filtering();
    var facts = slotFacts(slot);
    var rows = [];
    data.pieces[slot].list.forEach(function (row) {
      var p = data.pieces[slot].byId[row[0]];
      var level = mine && mine.loaded() ? mine.ownedLevel(slot, p.id) : 0;
      if (own && !level) return;
      if (state.obtainable && !p.obtainable && !level) return;
      if (!data.rules.canWear(p.flags, state.gender) || !data.rules.kindFits(p.flags, kind)) return;
      if (!level && !Rank.fits(p.craft, rank)) return;     // what the character owns needs no smithy
      var f = facts[p.id];
      rows.push({ id: p.id, name: p.name, icon: pieceIcon(slot, p), rarity: p.rarity, def: f.def, slots: f.slots,
                  skills: p.skills, text: f.text, owned: level ? "Lv " + level : "", obtainable: p.obtainable, craft: p.craft,
                  note: p.zenith ? data.rules.zenithName(p.zenith) : p.auto ? "automatic " + data.rules.skillName(p.auto) : "" });
    });
    optionCache[key] = rows;
    return rows;
  }

  function weaponRows(cls) {
    var key = "w" + cls + "|" + state.obtainable + ownKey() + rankKey();
    var rank = hunterRank();
    if (optionCache[key]) return optionCache[key];
    var w = data.weapons[cls];
    var own = mine && mine.filtering();
    var rows = [];
    w.list.forEach(function (row) {
      var id = row[w.fields.id];
      var item = w.byId[id];
      var owned = mine && mine.loaded() && mine.ownsWeapon(cls, id);
      if (own && !owned) return;
      if (!owned && !Rank.fits(item.craft, rank)) return;
      var note = item.tower ? "Sky Corridor weapon, " + item.slots + " sigil place" + (item.slots === 1 ? "" : "s") : "";
      if (item.zenith) note += (note ? " · " : "") + data.rules.zenithName(item.zenith);
      if (item.auto) note += (note ? " · " : "") + "automatic " + data.rules.skillName(item.auto);
      rows.push({ id: id, name: item.name, icon: weaponIcon(cls, item), rarity: item.rarity, def: item.defense,
                  slots: item.slots, skills: [], text: (item.name + " " + note).toLowerCase(), owned: owned ? "yours" : "",
                  obtainable: true, note: note, craft: item.craft });
    });
    optionCache[key] = rows;
    return rows;
  }

  /** What the character has in its boxes or gear: listed even when "Only what players can get" would hide it
      (an item with no known source here, for example one brought by a character transfer), as pieces are. */
  function ownsItem(id) {
    return !!(mine && mine.loaded() && mine.ownsItem(id));
  }

  /** Decorations that fit in `room` slots. A Tower weapon (tower true) takes Tower sigils and Road gems (Tower
      Decos) instead, one a place; sigils go on nothing else. Tower armour (towerArmour) also takes the armour Tower
      Sigils (its plate items, hvmhfz_re part 361), by their sizes. SP decorations only for an SP piece (spPiece:
      the client's fit test, hvmhfz_re part 404). */
  function decoRows(room, tower, towerArmour, spPiece) {
    var key = "d" + room + "|" + tower + "|" + !!towerArmour + "|" + !!spPiece + "|" + state.obtainable + ownKey() + rankKey();
    if (optionCache[key]) return optionCache[key];
    var own = mine && mine.filtering();
    var rank = hunterRank();
    var rows = [];
    data.index.decorations.forEach(function (d) {
      if (d[2] === "c" || (tower ? d[2] !== "g" : d[3] > room)) return;
      if (!spPiece && data.items[d[0]] && data.items[d[0]].sp) return;
      if (own ? !mine.ownsItem(d[0]) : state.obtainable && !d[5] && !ownsItem(d[0])) return;
      // an HR hunter: only the decorations of that rank (js/armor-rank.js itemFits), and what the character has
      if (!Rank.itemFits(data.items[d[0]], rank) && !(mine && mine.loaded() && mine.ownsItem(d[0]))) return;
      rows.push({ id: d[0], name: d[1], icon: itemIcon(d[0]), size: tower ? 1 : d[3], skills: d[4],
                  kind: d[2] === "g" ? "Road gem" : "", text: (d[1] + " " + skillText(d[4])).toLowerCase(),
                  owned: mine && mine.loaded() ? mine.itemHint(d[0]) : "", obtainable: !!d[5] });
    });
    if (towerArmour) {
      (data.index.armourSigils || []).forEach(function (s) {
        if (s[3] > room) return;
        if (own ? !mine.ownsItem(s[0]) : state.obtainable && !s[5] && !ownsItem(s[0])) return;
        rows.push({ id: s[0], name: s[1], icon: itemIcon(s[0]), size: s[3], skills: [], kind: "Armour sigil", note: s[2],
                    text: (s[1] + " " + s[2]).toLowerCase(), owned: mine && mine.loaded() ? mine.itemHint(s[0]) : "",
                    obtainable: !!s[5] });
      });
    }
    if (tower) {
      data.index.sigils.forEach(function (s) {
        if (own && !mine.ownsItem(s[0])) return;
        rows.push({ id: s[0], name: s[1], icon: itemIcon(s[0]), size: 1, skills: s[3], kind: "Sigil", note: s[2],
                    text: (s[1] + " " + s[2]).toLowerCase(), owned: mine && mine.loaded() ? mine.itemHint(s[0]) : "",
                    obtainable: true });
      });
    }
    optionCache[key] = rows;
    return rows;
  }

  function cuffRows() {
    var key = "c|" + state.obtainable + ownKey() + rankKey();
    if (optionCache[key]) return optionCache[key];
    var own = mine && mine.filtering();
    var rank = hunterRank();
    var rows = [];
    data.index.decorations.forEach(function (d) {
      if (d[2] !== "c") return;
      if (own ? !mine.ownsItem(d[0]) : state.obtainable && !d[5] && !ownsItem(d[0])) return;
      if (!Rank.itemFits(data.items[d[0]], rank) && !(mine && mine.loaded() && mine.ownsItem(d[0]))) return;   // as the decorations
      rows.push({ id: d[0], name: d[1], icon: itemIcon(d[0]), size: d[3], skills: d[4], kind: d[9] === "H" ? "Hiden" : "",
                  text: (d[1] + " " + skillText(d[4]) + (d[9] === "H" ? " hiden" : "")).toLowerCase(),
                  owned: mine && mine.loaded() ? mine.itemHint(d[0]) : "", obtainable: !!d[5] });
    });
    optionCache[key] = rows;
    return rows;
  }

  /** Why a cuff cannot go in cuff place `index` beside the set's other cuff (hvmhfz_re part 360: the two places share
      2 size points, one Hiden cuff at most), or "" when it fits. */
  function cuffBlock(size, index) {
    var R = data.rules;
    var points = 0, hiden = 0;
    state.set.cuffs.forEach(function (id, i) {
      var d = data.items[id];
      if (i === index || !d || d.kind !== "c") return;
      points += d.slots;
      if (!d.slots) hiden++;
    });
    if (!size && hiden >= R.maxHidenCuffs) return "Only " + R.maxHidenCuffs + " Hiden cuff";
    if (points + size > R.cuffPoints) {
      var free = Math.max(0, R.cuffPoints - points);
      return "Needs " + size + " cuff slot" + (size === 1 ? "" : "s") + ", " + (free ? "only " + free : "none") + " left";
    }
    return "";
  }

  // ---- changing the set ---------------------------------------------------------------------------------

  function changed() {
    writeAddress();
    render();
  }

  /** The set into the address (#s=...). Also run when the modal closes: going back over its history entry returns
      the address to what it was when it opened (js/modal.js). */
  function writeAddress() {
    var code = Calc.encode(state.set);
    var hash = "#s=" + code + (post.editId ? "&edit=" + post.editId : "");
    if (location.hash !== hash) history.replaceState(history.state, "", location.pathname + location.search + hash);
  }

  function slotIndex(slot) { return Calc.SLOTS.indexOf(slot); }

  function itemSize(id, tower) { var d = data.items[id]; return tower || !d ? 1 : d.slots; }

  /** The decorations of the holder an edit names: {list, capacity, tower} or null when it holds none. */
  function holderOf(set, where, result) {
    if (where === "weapon") {
      var w = result.weapon;
      if (!w) return null;
      return { list: set.weapon[3], capacity: w.tower ? Calc.MAX_DECOS : w.slots, tower: w.tower };
    }
    var info = result.pieces[slotIndex(where)];
    if (!info || !info.piece) return null;
    return { list: set.armour[slotIndex(where)][3], capacity: info.slots.value, tower: false,
             towerArmour: !!(info.piece.limitKind & 4), spPiece: !!info.piece.sp };
  }

  /** Applies a list choice (target t, id; 0 = clear) to a set: the one place both choosing and the compare
      preview change a set. A new piece keeps the decorations that still fit. */
  function applyChoice(set, t, id) {
    if (t.kind === "class") {
      set.weapon = [id, 0, [], set.weapon[1] ? [] : set.weapon[3]];
    } else if (t.kind === "weapon") {
      // the decorations of "any weapon" (anyWeaponSlots) move to the weapon picked, those that fit; a Sky Corridor
      // weapon takes none
      var picked = id ? ctx().weapon(set.weapon[0], id) : null;
      var room = picked && !picked.tower && !set.weapon[1] ? picked.slots : 0;
      set.weapon[1] = id;
      set.weapon[3] = set.weapon[3].filter(function (d) { room -= itemSize(d); return room >= 0; });
    } else if (t.kind === "piece") {
      var a = set.armour[slotIndex(t.slot)];
      var piece = id ? ctx().piece(t.slot, id) : null;
      var owned = piece && mine && mine.filtering() ? mine.ownedLevel(t.slot, id) : 0;
      a[1] = id;
      a[2] = piece ? (owned ? Math.min(owned, piece.maxLevel) : piece.maxLevel) : 1;
      var cap = piece ? data.rules.slotsAt({ slots: piece.slots, max_slots: piece.maxSlots, slot_growth: piece.slotGrowth }, a[2]) : 0;
      var used = 0;
      // an SP decoration fits only an SP piece (hvmhfz_re part 404)
      a[3] = a[3].filter(function (d) { return !(piece && !piece.sp && data.items[d] && data.items[d].sp); })
        .filter(function (d) { used += itemSize(d); return used <= cap; });
    } else if (t.kind === "deco") {
      var list = t.where === "weapon" ? set.weapon[3] : set.armour[slotIndex(t.where)][3];
      if (id) list[Math.min(t.index, list.length)] = id;
      else list.splice(t.index, 1);
    } else if (t.kind === "cuff") {
      var cuffs = set.cuffs.slice();
      if (id) cuffs[Math.min(t.index, cuffs.length)] = id; else cuffs.splice(t.index, 1);
      set.cuffs = cuffs.filter(Boolean);
    }
    return set;
  }

  /** Uses a list row (id; 0 = clear) for state.edit, then moves on: a weapon class opens its weapons, a decoration
      moves to the next free socket while there is room, anything else goes back to the piece it was opened from
      or closes the modal. */
  function choose(id) {
    var t = state.edit;
    applyChoice(state.set, t, id);
    state.preview = null;
    popTo("list");
    if (t.kind === "class") {
      state.edit = { kind: "weapon" };
      state.list = freshList();
      loadWeapons(id).then(function () { changed(); if (ui.modal && ui.modal.isOpen()) ui.modal.focus(); },
                           function () { showStatus("Could not load the weapons."); });
      return;
    }
    if (t.kind === "deco" && id) {
      // fill the sockets one after another: the next free one, while there is room
      var r = compute(state.set);
      var h = holderOf(state.set, t.where, r);
      var used = 0;
      if (h) h.list.forEach(function (d) { used += itemSize(d, h.tower); });
      if (h && t.index === h.list.length - 1 && used < h.capacity && h.list.length < Calc.MAX_DECOS) {
        state.edit = { kind: "deco", where: t.where, index: h.list.length };
        state.list.q = "";
        state.list.limit = PAGE;
        state.list.done = (data.items[id] ? data.items[id].name : "It") + " is in slot " + (t.index + 1) + ".";
        changed();
        return;
      }
    }
    ui.stack.pop();   // the list is done
    if (!ui.stack.length) closeModal();
    changed();
  }

  /** Opens the list for a card or socket: in the modal, on top of the piece's view when it is open (fromSlot). */
  function edit(t, fromSlot) {
    var sameList = listKind(t) === listKind(state.edit);
    state.edit = t;
    state.preview = null;
    if (!sameList) state.list = freshList();
    var cls = state.set.weapon[0];
    var job = t.kind === "piece" ? loadSlot(t.slot) : t.kind === "weapon" && cls >= 0 ? loadWeapons(cls) : null;
    openView({ view: "list" }, fromSlot);
    // a list loaded the first time: draw it and put the focus in its search box
    if (job) job.then(function () { render(); if (ui.modal.isOpen()) ui.modal.focus(); }, function () { showStatus("Could not load the list. Try again."); });
  }

  // ---- the modal: its views ------------------------------------------------------------------------------

  function topView() { return ui.stack.length ? ui.stack[ui.stack.length - 1] : null; }

  /** Shows a view: on top of the ones open (push) or alone. Opens the modal when it is closed. */
  function openView(v, push) {
    if (!ui.modal) ui.modal = HvModal.create({ id: "sb-modal", wide: true, onClose: modalClosed });
    if (!ui.modal.isOpen()) {
      var a = document.activeElement;
      ui.returnFocus = a && a.getAttribute ? a.getAttribute("data-focus") : null;
      ui.stack = [];
    }
    if (!push) ui.stack = [];
    ui.stack.push(v);
    state.preview = null;
    if (!ui.modal.isOpen()) ui.modal.open();
    render();
    ui.modal.focus();
  }

  /** Back one view (the modal's back button). */
  function backView() {
    ui.stack.pop();
    state.preview = null;
    if (!ui.stack.length) { closeModal(); return; }
    render();
    ui.modal.focus();
  }

  /** Drops the views above the last one of this kind (a detail above its list). */
  function popTo(kind) {
    while (ui.stack.length && topView().view !== kind) ui.stack.pop();
  }

  function closeModal() { if (ui.modal && ui.modal.isOpen()) ui.modal.close(); }

  function modalClosed() {
    ui.stack = [];
    ui.shownView = "";
    state.preview = null;
    listBox = null;
    writeAddress();
    render();
    var again = ui.returnFocus && document.querySelector('[data-focus="' + ui.returnFocus + '"]');
    if (again && !again.disabled) again.focus({ preventScroll: true });
    ui.returnFocus = null;
  }

  function listKind(t) {
    return t.kind === "deco" ? "deco|" + t.where : t.kind === "piece" ? "piece|" + t.slot : t.kind === "cuff" ? "cuff" : t.kind;
  }

  // ---- the cards (main view) ------------------------------------------------------------------------------

  /** A button that runs onClick (cards, sockets, the piece view's actions). */
  function actButton(cls, text, focusKey, label, onClick) {
    var b = el("button", cls, text);
    b.type = "button";
    if (focusKey) b.setAttribute("data-focus", focusKey);
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", onClick);
    return b;
  }

  /** A button that opens the list for a target (on top of the piece view when fromSlot). */
  function editButton(cls, text, focusKey, target, label, fromSlot) {
    var b = actButton(cls, text, focusKey, label, function () { edit(target, fromSlot); });
    b.setAttribute("aria-haspopup", "dialog");
    return b;
  }

  function card(slotKey, title, iconSrc) {
    var box = el("section", "sb-card");
    box.setAttribute("data-slot", slotKey);
    box.setAttribute("aria-label", title);
    var top = el("div", "sb-card-top");
    top.appendChild(icon(iconSrc, "sb-card-icon"));
    var main = el("div", "sb-card-main");
    top.appendChild(main);
    box.appendChild(top);
    return { box: box, top: top, main: main };
  }

  /** "melee" or "ranged": the game's weapon table of a class (bowguns and bows share the ranged one). */
  function weaponTable(cls) {
    var list = data.weapons[cls];
    if (list) return list.kind === "melee" ? "melee" : "ranged";
    var type = typeOf(cls);
    return type && data.rules.weaponKind(cls) !== "gunner" ? "melee" : "ranged";
  }

  /** A filled card shows the model's picture (js/models.js) in place of its icon; a tap opens it in 3D. */
  function modelPicture(c, slot, id, name) {
    if (!window.HvModels) return;
    var pic = window.HvModels.picture(slot, id, { name: name });
    pic.setAttribute("data-focus", "card|3d|" + slot);
    c.top.replaceChild(pic, c.top.firstChild);
  }

  /** "View set in 3D" under the cards (js/models.js: the five pieces on one hunter, the weapon beside them). */
  function setModelLine() {
    var p = el("p", "sb-3d-line");
    var set = { gender: state.gender === "female" ? "f" : "m" }, any = false;
    state.set.armour.forEach(function (a) { if (a[1]) { set[a[0]] = a[1]; any = true; } });
    if (state.set.weapon[0] >= 0 && state.set.weapon[1]) { set.weapon = [weaponTable(state.set.weapon[0]), state.set.weapon[1]]; any = true; }
    if (!any || !window.HvModels) return null;
    p.appendChild(actButton("ghost-btn small sb-3d", "View set in 3D", "main|3d", "View the set in 3D", function () {
      window.HvModels.open({ set: set }, { gender: set.gender });
    }));
    return p;
  }

  function clearButton(focusKey, label, onClick) {
    var b = actButton("sb-card-clear", "×", focusKey, label, onClick);
    b.title = label;
    return b;
  }

  /** The sockets of a piece or weapon: one button per decoration (it spans its size) and one per free slot; each
      opens the decoration list. keys: the data-focus prefix ("head" on the card, "sheet|head" in the piece view). */
  function sockets(where, list, capacity, tower, title, keys, fromSlot) {
    var row = el("div", "sb-sockets");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", title + " decoration slots");
    if (!capacity) {
      row.appendChild(el("span", "sb-socket-none", "No slots"));
      return row;
    }
    var used = 0;
    list.forEach(function (id, i) {
      var d = data.items[id];
      var size = itemSize(id, tower);
      used += size;
      var name = d ? d.name : "Item " + id;
      var b = editButton("sb-socket is-filled", null, keys + "|deco|" + i, { kind: "deco", where: where, index: i },
                         title + " slot " + (i + 1) + ": " + name + ". Change or remove it", fromSlot);
      b.setAttribute("data-size", String(size));
      b.appendChild(icon(itemIcon(id), "sb-socket-icon"));
      b.appendChild(el("span", "sb-socket-name", name));
      b.title = name + (d && d.skills ? " · " + skillText(d.skills) : "");
      row.appendChild(b);
    });
    var free = Math.max(0, capacity - used);
    var room = list.length < Calc.MAX_DECOS;
    for (var k = 0; k < free; k++) {
      var e = editButton("sb-socket is-empty", "+", keys + "|deco|" + (list.length + k),
                         { kind: "deco", where: where, index: list.length }, title + ": empty slot, choose a decoration", fromSlot);
      if (!room) { e.disabled = true; e.title = "At most 3 decorations a piece"; }
      row.appendChild(e);
    }
    var note = el("span", "sb-socket-count" + (used > capacity ? " sb-bad" : ""), used + "/" + capacity);
    note.title = tower ? used + " of 3 places used" : used + " of " + slotWord(capacity) + " used";
    row.appendChild(note);
    return row;
  }

  function weaponFacts(w) {
    return "R" + w.rarity + " · " + (w.tower ? "Sky Corridor weapon" : slotWord(w.slots)) + (w.defense ? " · Def +" + w.defense : "") +
      (w.zenith ? " · " + data.rules.zenithName(w.zenith) : "") + (w.auto ? " · automatic " + data.rules.skillName(w.auto) : "");
  }

  function weaponCard(result) {
    var cls = state.set.weapon[0];
    var type = typeOf(cls);
    var any = result.weapon && result.weapon.any ? result.weapon : null;   // decorations without a weapon yet
    var w = any ? null : result.weapon;
    var c = card("weapon", "Weapon", cls >= 0 ? weaponIcon(cls, w) : UI.PLACEHOLDER);
    c.box.classList.add("sb-weapon");
    if (w) modelPicture(c, weaponTable(cls), w.id, w.name);
    if (!w) c.box.classList.add("is-empty");
    var kind = el("div", "sb-card-kind");
    kind.appendChild(el("span", null, "Weapon"));
    if (type) kind.appendChild(editButton("sb-card-class", type.name, "weapon|class", { kind: "class" }, "Weapon class " + type.name + ": change it"));
    c.main.appendChild(kind);
    if (cls < 0) {
      c.main.appendChild(editButton("sb-card-name is-empty", "Choose a weapon class", "weapon|class", { kind: "class" }));
      if (any) anyWeaponDecos(c, any);
      return c.box;
    }
    var anyName = "Any " + type.name + (any ? " with " + slotWord(any.slots) : "");
    var name = w ? actButton("sb-card-name", w.name, "weapon|id", w.name + ": details, decorations, change", function () { openView({ view: "slot", where: "weapon" }); })
      : editButton("sb-card-name is-empty", anyName + ": choose one", "weapon|id", { kind: "weapon" }, anyName + ": choose a weapon");
    if (w) name.setAttribute("aria-haspopup", "dialog");
    c.main.appendChild(name);
    c.top.appendChild(clearButton("weapon|clear", "Remove the weapon", function () { state.set.weapon = [-1, 0, [], []]; changed(); }));
    if (w) {
      var facts = el("p", "sb-card-facts", weaponFacts(w) + " ");
      if (mine && mine.loaded()) facts.appendChild(ownBadge(mine.ownsWeapon(cls, w.id) ? "yours" : "", mine.ownsWeapon(cls, w.id) ? 1 : 0));
      c.main.appendChild(facts);
      var dmg = damageHref(result);
      if (dmg) {
        var go = el("a", "ghost-btn small sb-damage", "Damage");
        go.href = dmg;
        go.title = "Open the Damage calculator with this weapon and the set's skills";
        c.main.appendChild(el("p", "sb-card-actions")).appendChild(go);
      }
      c.box.appendChild(sockets("weapon", state.set.weapon[3], w.tower ? Calc.MAX_DECOS : w.slots, w.tower, w.name, "weapon"));
    } else {
      c.main.appendChild(el("p", "sb-card-facts", kindLabel(cls) + (mine && mine.loaded() ? " · yours: " + mine.weaponCount(cls) : "") +
        " · skills that do nothing with it are marked"));
      if (any) anyWeaponDecos(c, any);
    }
    return c.box;
  }

  /** The weapon card's decorations while no weapon is picked (a set from Find sets). */
  function anyWeaponDecos(c, any) {
    c.main.appendChild(el("p", "sb-card-facts sb-any-weapon", "These decorations count already. They go into the weapon you choose if it has " +
      (any.slots < Calc.MAX_DECOS ? "at least " : "") + slotWord(any.slots) + "."));
    c.box.appendChild(sockets("weapon", state.set.weapon[3], any.slots, false, any.name, "weapon"));
  }

  /** The Damage calculator (/damage.html, js/damage.js) with the set's weapon and the active skills it models
      (js/damage-skills.js): the skills that do something with this weapon, lit Zenith skills too; what it does not
      model is listed there as "not counted yet", and its "Back to your set" returns here (set=). null for a gunner
      weapon (the calculator covers blademasters) or when the type's data is not loaded. */
  function damageHref(result) {
    var cls = state.set.weapon[0], type = typeOf(cls), w = result.weapon, list = data.weapons[cls];
    if (!w || w.any || !type || !list || list.kind !== "melee" || !window.HvDamageSkills) return null;
    var names = [];
    result.active.forEach(function (s) { if (!s.dropped && s.works && names.indexOf(s.name) < 0) names.push(s.name); });
    (result.zenith || []).forEach(function (z) { if (z.lit && names.indexOf(z.name) < 0) names.push(z.name); });
    var r = window.HvDamageSkills.fromSkills(names, list.tech);
    var q = new URLSearchParams();
    q.set("type", type.slug);
    q.set("w", String(w.id));
    var sk = window.HvDamageSkills.query(r);
    var extra = new URLSearchParams(sk);
    extra.forEach(function (v, k) { q.set(k, v); });
    q.set("set", Calc.encode(state.set));
    if (r.counted.length) q.set("sk", r.counted.join(","));
    if (r.byHand.length) q.set("hand", r.byHand.join(","));
    if (r.notCounted.length) q.set("nc", r.notCounted.join(","));
    return "/damage.html?" + q.toString();
  }

  function ownBadge(text, have) {
    var badge = el("span", "badge" + (have ? " sb-badge-own" : ""), text || "not yours");
    badge.setAttribute("data-owned", String(have));
    return badge;
  }

  function slotCard(index, result) {
    var a = state.set.armour[index];
    var slot = a[0];
    var info = result.pieces[index];
    var piece = info && info.piece;
    var c = card(slot, SLOT_NAMES[slot], pieceIcon(slot, piece));
    c.box.classList.add("sb-slot");
    if (piece) modelPicture(c, slot, piece.id, piece.name);
    if (!piece) c.box.classList.add("is-empty");
    var kind = el("div", "sb-card-kind");
    kind.appendChild(el("span", null, SLOT_NAMES[slot]));
    if (piece) {
      kind.appendChild(el("span", "sb-card-lv", piece.maxLevel > 1 ? "Lv " + info.level + "/" + piece.maxLevel : "Lv 1"));
      kind.appendChild(el("span", "sb-card-def", "Def " + info.defence.value));
    }
    c.main.appendChild(kind);
    if (!piece) {
      c.main.appendChild(editButton("sb-card-name is-empty", "Choose a " + SLOT_NAMES[slot].toLowerCase() + " piece", slot + "|piece",
                                    { kind: "piece", slot: slot }, SLOT_NAMES[slot] + ", empty: choose a piece"));
      return c.box;
    }
    var name = actButton("sb-card-name", piece.name, slot + "|piece", piece.name + ": details, level, decorations, change",
                         function () { openView({ view: "slot", where: slot }); });
    name.setAttribute("aria-haspopup", "dialog");
    c.main.appendChild(name);
    c.top.appendChild(clearButton(slot + "|clear", "Take off the " + SLOT_NAMES[slot].toLowerCase() + " piece", function () {
      applyChoice(state.set, { kind: "piece", slot: slot }, 0);
      changed();
    }));
    var facts = el("p", "sb-card-facts");
    facts.appendChild(document.createTextNode((piece.skills.length ? skillText(piece.skills) : "No skill points") +
      (piece.zenith ? " · " + data.rules.zenithName(piece.zenith) : "") + (piece.auto ? " · automatic " + data.rules.skillName(piece.auto) : "") + " "));
    if (!piece.obtainable) facts.appendChild(el("span", "badge sb-badge-bad", "not obtainable"));
    if (mine && mine.loaded()) {
      var have = mine.ownedLevel(slot, piece.id);
      facts.appendChild(ownBadge(have ? "yours: Lv " + have : "", have));
    }
    c.main.appendChild(facts);
    c.box.appendChild(sockets(slot, a[3], info.slots.value, false, SLOT_NAMES[slot], slot));
    return c.box;
  }

  /** Level pips 1..max (the piece view): each a button, the current one pressed. */
  function levelRow(index, info, piece) {
    var a = state.set.armour[index];
    var row = el("div", "sb-levels");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", SLOT_NAMES[a[0]] + " level");
    row.appendChild(el("span", "sb-levels-label", "Level"));
    var owned = mine && mine.loaded() ? mine.ownedLevel(a[0], piece.id) : 0;
    for (var l = 1; l <= piece.maxLevel; l++) {
      (function (l) {
        var b = el("button", "sb-level" + (owned && l <= owned ? " is-owned" : ""), String(l));
        b.type = "button";
        b.setAttribute("data-focus", a[0] + "|level|" + l);
        b.setAttribute("aria-pressed", l === info.level ? "true" : "false");
        b.setAttribute("aria-label", "Level " + l);
        b.addEventListener("click", function () {
          a[2] = l;
          var cap = data.rules.slotsAt(info.row, l);
          var used = 0;
          a[3] = a[3].filter(function (id) { used += itemSize(id); return used <= cap; });
          changed();
        });
        row.appendChild(b);
      })(l);
    }
    return row;
  }

  /** What the next level of a worn piece gives and needs (data/levels/, js/equipment-levels.js). */
  function nextLevel(slot, info, piece) {
    var box = el("div", "sb-next-level"), next = info.level + 1;
    var def = data.rules.defenceAt(info.row, next), slots = data.rules.slotsAt(info.row, next);
    box.appendChild(el("p", "note-text", "Lv " + next + " gives defence " + def + " (+" + (def - info.defence.value) + ")" +
      (slots !== info.slots.value ? " and " + slotWord(slots) + " (+" + (slots - info.slots.value) + ")" : "") + "."));
    if (!window.HvLevels || !window.HvMaterials) return box;
    window.HvLevels.armourSteps(slot, piece.id, piece.maxLevel).then(function (got) {
      var mats = got.steps && got.steps[info.level - 1];
      if (!box.isConnected || !mats) return;
      var line = el("div", "sb-next-needs", "Needs ");
      if (mats.length) line.appendChild(window.HvMaterials.mats({ items: got.items }, mats));
      else line.appendChild(document.createTextNode("no materials"));
      if (got.zenny) line.appendChild(document.createTextNode(" and " + got.zenny[info.level - 1].toLocaleString("en-US") + " zenny"));
      box.appendChild(line);
    }, function () { /* the level data did not load: what the level gives still shows */ });
    return box;
  }

  function cuffCard() {
    var c = card("cuffs", "Skill cuffs", itemIcon(state.set.cuffs[0]) || UI.PLACEHOLDER);
    if (!state.set.cuffs.length) c.box.classList.add("is-empty");
    var kind = el("div", "sb-card-kind");
    kind.appendChild(el("span", null, "Skill cuffs"));
    kind.appendChild(el("span", "sb-card-def", data.rules.cuffPoints + " cuff slots"));
    c.main.appendChild(kind);
    c.main.appendChild(el("p", "sb-card-facts", CUFF_HINT));
    var row = el("div", "sb-sockets");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Cuff slots");
    for (var i = 0; i < data.rules.cuffSlots; i++) {
      var id = state.set.cuffs[i] || 0;
      var target = { kind: "cuff", index: Math.min(i, state.set.cuffs.length) };
      var d = id ? data.items[id] : null;
      var b = editButton("sb-socket sb-cuff " + (id ? "is-filled" : "is-empty"), id ? null : "+ Cuff", "cuff|" + i, target,
                         "Cuff " + (i + 1) + ": " + (d ? d.name + ". Change or remove it" : "empty, choose a cuff"));
      if (d) {
        b.setAttribute("data-size", String(d.slots));
        b.appendChild(icon(itemIcon(id), "sb-socket-icon"));
        b.appendChild(el("span", "sb-socket-name", d.name));
        if (!d.slots) b.appendChild(el("span", "sb-socket-size", "Hiden"));   // sizes 2 and 3: the socket's dots (CSS)
        b.title = d.name + " · " + (d.slots ? "size " + d.slots : "Hiden, size 0") + (d.skills.length ? " · " + skillText(d.skills) : "");
      }
      row.appendChild(b);
    }
    var points = 0;
    state.set.cuffs.forEach(function (id) { var d = data.items[id]; if (d && d.kind === "c") points += d.slots; });
    var count = el("span", "sb-socket-count" + (points > data.rules.cuffPoints ? " sb-bad" : ""), points + "/" + data.rules.cuffPoints);
    count.title = points + " of the " + data.rules.cuffPoints + " cuff slots used (a Hiden cuff takes none)";
    row.appendChild(count);
    c.box.appendChild(row);
    return c.box;
  }

  // ---- the list filters (the modal's list and its Filters view) -----------------------------------------------

  /** What the list filters are set to, in one line. */
  function filtersText() {
    var parts = [state.gender ? (state.gender === "male" ? "Male" : "Female") : "Any gender"];
    var h = hunterRank();
    parts.push(h && h.gr ? "up to GR " + h.gr : h && h.band ? "up to " + Rank.bandLabel(h.band, rankBands()) : "any rank");
    if (h && h.gsr !== null) parts.push("GSR " + h.gsr);
    if (state.canGet) parts.push("what I can get");
    else if (state.obtainable) parts.push("only what players can get");
    if (mine && mine.filtering()) parts.push("only what I own");
    return parts.join(" · ");
  }

  /** The main view's line under the cards: the filters in a line, a button to change them. */
  function filtersLine() {
    var p = el("p", "sb-filters-line");
    p.appendChild(el("span", "sb-filters-label", "Lists show"));
    var now = el("span", "sb-filters-now", filtersText());
    now.id = "sb-filters-now";
    p.appendChild(now);
    var b = actButton("ghost-btn small sb-filters-open", "Filters", "main|filters", "List filters: gender, rank, what players can get",
                      function () { openView({ view: "filters" }); });
    b.setAttribute("aria-haspopup", "dialog");
    p.appendChild(b);
    return p;
  }

  /** The hunter's filters for every list: gender, What I can get, only what players can get, the rank, and with a
      character Only what I own. */
  function filterControls() {
    var box = el("div", "sb-hunter");
    box.appendChild(el("div", "sb-filter-label", "Gender"));
    var chips = el("div", "sb-chips");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Gender (some pieces are made for one)");
    [["", "Any"], ["male", "Male"], ["female", "Female"]].forEach(function (g) {
      chips.appendChild(chip(g[1], state.gender === g[0], "filter|gender|" + (g[0] || "any"), function () {
        state.gender = g[0];
        render();
      }));
    });
    box.appendChild(chips);
    box.appendChild(canGetControl("filter", render));
    var label = el("label", "bui-check sb-check");
    var check = el("input");
    check.type = "checkbox";
    check.checked = state.obtainable;
    check.setAttribute("data-focus", "filter|obtainable");
    check.addEventListener("change", function () {
      state.obtainable = check.checked;
      if (!check.checked) state.canGet = false;
      render();
    });
    label.appendChild(check);
    label.appendChild(document.createTextNode("Only what players can get"));
    box.appendChild(label);
    if (mine && mine.loaded()) {
      var own = el("label", "bui-check sb-check");
      var oc = el("input");
      oc.type = "checkbox";
      oc.checked = mine.filtering();
      oc.setAttribute("data-focus", "filter|owned");
      oc.addEventListener("change", function () { mine.setOwnedOnly(oc.checked); });
      own.appendChild(oc);
      own.appendChild(document.createTextNode("Only what I own (" + mine.importData().name + ")"));
      box.appendChild(own);
    }
    var rk = el("div", "sb-hunter-rank");
    rk.appendChild(el("div", "sb-filter-label", "Rank (up to)"));
    rk.appendChild(rankControls("filter", render));
    rk.title = "Lists show only what the smithy offers at this rank (and what your character owns)";
    box.appendChild(rk);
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

  // ---- the list (centre) ----------------------------------------------------------------------------------

  /** What the centre list shows for the current edit: {kind, title, rows, current, clear, columns, ...}. */
  function listModel(result) {
    var t = state.edit;
    var cls = state.set.weapon[0];
    var type = typeOf(cls);
    if (t.kind === "class" || (t.kind === "weapon" && cls < 0)) return { kind: "class", title: "Weapon class" };
    if (t.kind === "weapon") {
      if (!data.weapons[cls]) return { kind: "loading", title: type.name };
      return { kind: "weapon", title: type.name + " weapons", rows: weaponRows(cls), current: state.set.weapon[1],
               clear: state.set.weapon[1] ? "Any " + type.name : "", what: "weapon" };
    }
    if (t.kind === "piece") {
      if (!data.pieces[t.slot]) return { kind: "loading", title: SLOT_NAMES[t.slot] };
      var id = state.set.armour[slotIndex(t.slot)][1];
      return { kind: "piece", title: SLOT_NAMES[t.slot] + " pieces", rows: pieceRows(t.slot), current: id,
               clear: id ? "Leave the slot empty" : "", what: SLOT_NAMES[t.slot].toLowerCase() + " piece" };
    }
    if (t.kind === "deco") {
      var h = holderOf(state.set, t.where, result);
      if (!h) return { kind: "none", title: "Decorations", text: "Pick the " + (t.where === "weapon" ? "weapon" : SLOT_NAMES[t.where].toLowerCase() + " piece") + " first." };
      var cur = h.list[t.index] || 0;
      var used = 0;
      h.list.forEach(function (d) { used += itemSize(d, h.tower); });
      var room = h.capacity - used + (cur ? itemSize(cur, h.tower) : 0);
      var holder = t.where === "weapon" ? (result.weapon ? result.weapon.name : "Weapon") : SLOT_NAMES[t.where];
      if (room <= 0 && !cur) return { kind: "none", title: "Decorations for " + holder, text: "No free slots left." };
      return { kind: "deco", title: (h.tower ? "Sigils and Road gems for " : "Decorations for ") + holder + ", slot " + (Math.min(t.index, h.list.length) + 1),
               rows: decoRows(Math.max(1, room), h.tower, h.towerArmour, h.spPiece), current: cur, clear: cur ? "Empty this slot" : "", what: "decoration",
               sub: h.tower ? "A Sky Corridor weapon's places take one sigil or gem each."
                 : room + " slot" + (room === 1 ? "" : "s") + " free here" +
                   (h.towerArmour ? ". Sky Corridor armour also takes armour Sky Corridor Sigils; each GR Armor Sigil counts like a G-rank piece for the skill limit." : "") +
                   (h.spPiece ? ". An SP piece also takes SP decorations." : "") };
    }
    var curCuff = state.set.cuffs[t.index] || 0;
    var cuffs = cuffRows().map(function (r) {
      var why = cuffBlock(r.size, t.index);
      return why ? Object.assign({}, r, { blocked: why }) : r;
    });
    return { kind: "cuff", title: "Skill cuffs, slot " + (t.index + 1), rows: cuffs, current: curCuff,
             clear: curCuff ? "Take the cuff off" : "", what: "cuff", sub: CUFF_HINT };
  }

  function columnsFor(kind, match) {
    var cols = [{ key: "name", label: "Name", sort: function (r) { return r.name; } }];
    if (kind === "piece" || kind === "weapon") {
      cols.push({ key: "rarity", label: "R", title: "Rarity", num: true, sort: function (r) { return r.rarity; }, cell: function (r) { return String(r.rarity); } });
      cols.push({ key: "def", label: "Def", title: kind === "piece" ? "Defence at the highest level" : "Defence bonus", num: true,
                  sort: function (r) { return r.def; }, cell: function (r) { return String(r.def || 0); } });
      cols.push({ key: "slots", label: "Slots", title: kind === "piece" ? "Decoration slots at the highest level" : "Slots (sigil places on a Sky Corridor weapon)",
                  num: true, sort: function (r) { return r.slots; }, cell: function (r) { return slotDots(r.slots); } });
    }
    if (kind === "deco") {
      cols.push({ key: "size", label: "Size", num: true, sort: function (r) { return r.size; }, cell: function (r) { return slotDots(r.size); } });
    }
    if (kind === "cuff") {
      cols.push({ key: "size", label: "Size", title: "Cuff slots it takes (of 2)", num: true, sort: function (r) { return r.size; },
                  cell: function (r) { return r.size ? slotDots(r.size) : el("span", "sb-dots is-zero", "0"); } });
    }
    if (match) {
      cols.push({ key: "pts", label: match.name, title: match.name + " points", num: true, sort: function (r) { return pointsIn(r, match.id); },
                  cell: function (r) { return signed(pointsIn(r, match.id)); } });
    }
    if (kind === "piece" || kind === "weapon") {
      cols.push({ key: "rank", label: "Rank", title: "Rank the smithy needs", sort: function (r) { return -Rank.order(r.craft); },
                  cell: rankCell });
    }
    if (kind !== "weapon") cols.push({ key: "skills", label: "Skills", cell: skillCell });
    else cols.push({ key: "notes", label: "Notes", cell: function (r) { return r.note || ""; } });
    if (mine && mine.loaded()) cols.push({ key: "own", label: "Yours", cell: ownedCell, sort: function (r) { return r.owned ? 1 : 0; } });
    return cols;
  }

  function slotDots(n) {
    var s = el("span", "sb-dots");
    s.setAttribute("aria-label", slotWord(n || 0));
    s.textContent = n ? new Array(n + 1).join("●") : "–";
    return s;
  }

  function pointsIn(row, tree) {
    var p = 0;
    (row.skills || []).forEach(function (s) { if (s[0] === tree) p += s[1]; });
    return p;
  }

  function skillCell(r) {
    var box = el("span", "sb-row-skills");
    (r.skills || []).forEach(function (s) {
      box.appendChild(el("span", "sb-pt" + (s[1] < 0 ? " is-neg" : ""), treeName(s[0]) + " " + signed(s[1])));
    });
    if (r.note) box.appendChild(el("span", "sb-pt is-note", r.note));
    return box;
  }

  function ownedCell(r) {
    if (!r.owned) return "";
    var mineText = /^you have none/.test(r.owned) ? "" : r.owned;
    return mineText ? el("span", "badge sb-badge-own", mineText) : el("span", "sb-none", "none");
  }

  function squash(text) { return String(text).toLowerCase().replace(/\s+/g, ""); }

  /** The skill tree a search names: a tree's whole name ("Attack"), a skill's whole name ("Attack Up Large",
      "Evasion+2"), or the start of the names of one tree only ("attack up", "razor sh"); null otherwise. The list
      then shows only rows with the tree's points, best first. Spaces and case do not count. */
  function treeMatch(q) {
    var want = squash(q);
    if (!want) return null;
    var trees = data.rules.trees.filter(function (t) { return /[A-Za-z]/.test(t.name); });
    var names = function (t) {
      return [t.name].concat(t.levels.map(function (l) { return l[1] ? data.rules.skillName(l[1]) : ""; })).map(squash);
    };
    var i, t;
    for (i = 0; i < trees.length; i++) if (squash(trees[i].name) === want) return trees[i];
    for (i = 0; i < trees.length; i++) if (names(trees[i]).indexOf(want) !== -1) return trees[i];
    if (want.length < 3) return null;
    var hit = null;
    for (i = 0; i < trees.length; i++) {
      t = trees[i];
      if (!names(t).some(function (n) { return n && n.indexOf(want) === 0; })) continue;
      if (hit) return null;   // two trees: the words search below
      hit = t;
    }
    return hit;
  }

  function filteredRows(model) {
    var q = state.list.q.trim().toLowerCase();
    var match = model.kind === "weapon" ? null : treeMatch(q);   // weapons carry no skill points
    var rows = model.rows;
    if (match) rows = rows.filter(function (r) { return pointsIn(r, match.id) !== 0; });
    else if (q) {
      var words = q.split(/\s+/);
      rows = rows.filter(function (r) { return words.every(function (w) { return r.text.indexOf(w) !== -1; }); });
    }
    if (state.list.slotted) rows = rows.filter(function (r) { return (r.slots || r.size || 0) > 0; });
    var cols = columnsFor(model.kind, match);
    var key = state.list.sort || (match ? "pts" : model.kind === "piece" ? "def" : model.kind === "weapon" ? "rarity" : "name");
    var col = cols.filter(function (c) { return c.key === key && c.sort; })[0] || cols[0];
    var dir = state.list.dir || (col.key === "name" ? 1 : -1);
    rows = rows.slice().sort(function (a, b) {
      var x = col.sort(a), y = col.sort(b);
      var d = typeof x === "string" ? x.localeCompare(y) : x - y;
      return d * dir || a.name.localeCompare(b.name);
    });
    // rows that cannot go in (a cuff beside the other one) after the ones that can, greyed with the reason
    if (rows.some(function (r) { return r.blocked; })) {
      rows = rows.filter(function (r) { return !r.blocked; }).concat(rows.filter(function (r) { return r.blocked; }));
    }
    return { rows: rows, cols: cols, sortKey: col.key, dir: dir, match: match };
  }

  /** The list of state.edit, into the modal's body: search (focused), the filters folded above it, the preview of
      the row pointed at (wide screens), the rows; a row's name opens its details, "Use" takes it. */
  function renderList(result, host) {
    var model = listModel(result);
    listBox = el("section", "sb-list");
    listBox.id = "sb-list";
    listBox.setAttribute("aria-label", model.title);
    listBox.setAttribute("data-kind", model.kind);
    host.appendChild(listBox);
    ui.modal.setTitle(model.title);
    var head = el("div", "sb-list-head");
    var count = el("span", "sb-list-count");
    count.id = "sb-list-count";
    head.appendChild(count);
    listBox.appendChild(head);
    if (model.kind === "class") {
      listBox.appendChild(classTiles());
      return;
    }
    if (model.kind === "loading") { listBox.appendChild(UI.note("Loading the list.")); return; }
    if (model.kind === "none") { listBox.appendChild(UI.note(model.text)); return; }

    var bar = el("div", "sb-list-bar");
    var search = el("input", "sb-search");
    search.type = "search";
    search.placeholder = model.kind === "weapon" ? "Search weapons" : "Search a name or skill";
    search.title = model.kind === "weapon" ? "" : "A skill's name (Attack, Attack Up Large, Evasion+2) lists what gives its points, best first";
    search.setAttribute("aria-label", "Search the " + model.what + " list. Enter uses the first row");
    search.setAttribute("data-focus", "list|q");
    search.setAttribute("data-modal-focus", "");
    search.setAttribute("enterkeyhint", "done");
    search.value = state.list.q;
    search.addEventListener("input", function () {
      // a skill tree's name as the search sorts by its points, whatever sort was picked before
      if (model.kind !== "weapon" && treeMatch(search.value) !== treeMatch(state.list.q)) { state.list.sort = ""; state.list.dir = 0; }
      state.list.q = search.value;
      state.list.limit = PAGE;
      renderRows(model);
    });
    search.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        var first = listBox.querySelector(".sb-use:not([disabled])");
        if (first) first.click();
      } else if (e.key === "ArrowDown") {
        var row = listBox.querySelector(".sb-pick");
        if (row) { e.preventDefault(); row.focus(); }
      }
    });
    bar.appendChild(search);
    if (model.kind === "piece" || model.kind === "weapon") {
      bar.appendChild(chip("Has slots", state.list.slotted, "list|slotted", function () {
        state.list.slotted = !state.list.slotted;
        state.list.limit = PAGE;
        render();
      }));
    }
    if (model.kind === "weapon") {
      var other = el("button", "ghost-btn small", "Change class");
      other.type = "button";
      other.setAttribute("data-focus", "list|classes");
      other.addEventListener("click", function () { state.edit = { kind: "class" }; state.list = freshList(); render(); ui.modal.focus(); });
      bar.appendChild(other);
    }
    if (model.kind === "deco" || model.kind === "cuff") {
      bar.appendChild(actButton("ghost-btn small sb-list-done", "Done", "list|done", "Done: back to " + (ui.stack.length > 1 ? "the piece" : "the set"), backView));
    }
    if (model.clear) {
      var clear = el("button", "ghost-btn small sb-clear", model.clear);
      clear.type = "button";
      clear.id = "sb-list-clear";
      clear.setAttribute("data-focus", "list|clear");
      clear.addEventListener("click", function () { choose(0); });
      bar.appendChild(clear);
    }
    listBox.appendChild(bar);
    listBox.appendChild(filtersFold());
    if (state.list.done) {
      var done = el("p", "road-ok sb-list-done-note", state.list.done + " Pick one for this slot too, or Done.");
      done.setAttribute("role", "status");
      listBox.appendChild(done);
      state.list.done = "";
    }
    if (model.sub) listBox.appendChild(el("p", "note-text sb-list-sub", model.sub));
    var preview = el("div", "sb-preview");
    preview.id = "sb-preview";
    preview.setAttribute("aria-live", "polite");
    listBox.appendChild(preview);
    var rowsBox = el("div", "sb-rows");
    rowsBox.id = "sb-rows";
    listBox.appendChild(rowsBox);
    renderRows(model);
    showPreview(null);
  }

  /** The list filters folded above a list: what they are in the summary line, the controls inside. */
  function filtersFold() {
    var d = el("details", "sb-list-filters");
    d.id = "sb-filters";
    d.open = !!state.filtersOpen;
    var sum = el("summary", "sb-list-filters-sum");
    sum.setAttribute("data-focus", "list|filters");
    sum.appendChild(el("span", "sb-filter-label", "Filters"));
    sum.appendChild(el("span", "sb-list-filters-now", filtersText()));
    d.appendChild(sum);
    d.appendChild(filterControls());
    d.addEventListener("toggle", function () { state.filtersOpen = d.open; });
    return d;
  }

  function renderRows(model) {
    var box = document.getElementById("sb-rows");
    var f = filteredRows(model);
    var countNode = document.getElementById("sb-list-count");
    countNode.textContent = f.rows.length.toLocaleString("en-US") + (f.rows.length === 1 ? " match" : " match");
    box.textContent = "";
    if (!f.rows.length) {
      box.appendChild(UI.note(mine && mine.filtering() ? "Nothing here that you own matches." : "Nothing matches."));
      return;
    }
    // not .table-wrap: js/tablesort.js's swipe hint would go in and out as the phone layout reflows
    var wrap = el("div", "sb-table-wrap");
    var table = el("table", "data-table sb-table");
    table.setAttribute("data-nosort", "");
    var thead = el("thead");
    var tr = el("tr");
    f.cols.forEach(function (c) {
      var th = el("th", c.num ? "num" : null);
      if (c.sort) {
        var b = el("button", "sb-sort", c.label);
        b.type = "button";
        b.setAttribute("data-focus", "list|sort|" + c.key);
        if (c.title) b.title = "Sort by " + c.title.toLowerCase();
        th.setAttribute("aria-sort", f.sortKey === c.key ? (f.dir > 0 ? "ascending" : "descending") : "none");
        b.addEventListener("click", function () {
          if (f.sortKey === c.key) state.list.dir = -f.dir;
          else { state.list.sort = c.key; state.list.dir = c.key === "name" ? 1 : -1; }
          state.list.sort = c.key;
          renderRows(model);
          var again = box.querySelector('[data-focus="list|sort|' + c.key + '"]');
          if (again) again.focus();
        });
        th.appendChild(b);
      } else {
        th.textContent = c.label;
      }
      tr.appendChild(th);
    });
    var useHead = el("th", "sb-col-use");
    useHead.appendChild(el("span", "visually-hidden", "Use"));
    tr.appendChild(useHead);
    thead.appendChild(tr);
    table.appendChild(thead);
    var tbody = el("tbody");
    // the model's picture in the piece and weapon lists (js/models.js); the row's details show it in 3D
    var picSlot = !window.HvModels ? null : model.kind === "piece" ? state.edit.slot
      : model.kind === "weapon" ? weaponTable(state.set.weapon[0]) : null;
    f.rows.slice(0, state.list.limit).forEach(function (r) {
      var row = el("tr", (r.id === model.current ? "is-current" : "") + (r.blocked ? " is-blocked" : "") || null);
      row.setAttribute("data-id", String(r.id));
      f.cols.forEach(function (c, i) {
        var td = el("td", c.num ? "num" : "sb-col-" + c.key);
        if (i === 0) {
          var b = el("button", "sb-pick");
          b.type = "button";
          b.setAttribute("data-id", String(r.id));
          b.setAttribute("data-focus", "list|row|" + r.id);
          b.setAttribute("aria-haspopup", "dialog");
          b.title = "Details of " + r.name;
          if (r.id === model.current) b.setAttribute("aria-current", "true");
          if (picSlot) b.appendChild(window.HvModels.picture(picSlot, r.id, { open: false }));
          b.appendChild(icon(r.icon, "sb-row-icon"));
          b.appendChild(el("span", "sb-row-name", r.name));
          td.appendChild(b);
          if (r.kind) td.appendChild(el("span", "badge sb-kind", r.kind));
          if (!r.obtainable) td.appendChild(el("span", "badge sb-badge-bad", "not obtainable"));
          if (r.blocked) td.appendChild(el("span", "badge sb-badge-bad sb-blocked", r.blocked));
        } else {
          var v = c.cell(r);
          if (v instanceof Node) td.appendChild(v); else td.textContent = v;
        }
        if (c.label) td.setAttribute("data-label", c.label);
        row.appendChild(td);
      });
      var useCell = el("td", "sb-col-use");
      var use = el("button", "ghost-btn small sb-use", r.id === model.current ? "Now" : "Use");
      use.type = "button";
      use.setAttribute("data-id", String(r.id));
      use.setAttribute("data-focus", "list|use|" + r.id);
      use.setAttribute("aria-label", (r.id === model.current ? "Keep " : "Use ") + r.name + (r.blocked ? ": " + r.blocked : ""));
      if (r.blocked && r.id !== model.current) { use.disabled = true; use.title = r.blocked; }
      useCell.appendChild(use);
      row.appendChild(useCell);
      tbody.appendChild(row);
    });
    table.appendChild(tbody);
    tbody.addEventListener("click", function (e) {
      var u = e.target.closest(".sb-use");
      if (u) { choose(Number(u.getAttribute("data-id"))); return; }
      var b = e.target.closest(".sb-pick");
      if (b) openView({ view: "detail", id: Number(b.getAttribute("data-id")) }, true);
    });
    tbody.addEventListener("mouseover", function (e) {
      var row = e.target.closest("tr[data-id]");
      if (row) showPreview(Number(row.getAttribute("data-id")));
    });
    tbody.addEventListener("focusin", function (e) {
      var row = e.target.closest("tr[data-id]");
      if (row) showPreview(Number(row.getAttribute("data-id")));
    });
    tbody.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      var picks = Array.prototype.slice.call(tbody.querySelectorAll(".sb-pick"));
      var at = picks.indexOf(document.activeElement);
      if (at === -1) return;
      e.preventDefault();
      var next = picks[at + (e.key === "ArrowDown" ? 1 : -1)];
      if (next) next.focus();
      else if (e.key === "ArrowUp") { var s = listBox.querySelector(".sb-search"); if (s) s.focus(); }
    });
    table.addEventListener("mouseleave", function () { showPreview(null); });
    wrap.appendChild(table);
    box.appendChild(wrap);
    if (f.rows.length > state.list.limit) {
      var more = el("button", "ghost-btn small sb-more", "Show " + Math.min(PAGE, f.rows.length - state.list.limit) + " more of " +
        (f.rows.length - state.list.limit).toLocaleString("en-US"));
      more.type = "button";
      more.setAttribute("data-focus", "list|more");
      more.addEventListener("click", function () {
        state.list.limit += PAGE;
        renderRows(model);
        var next = box.querySelectorAll(".sb-pick")[state.list.limit - PAGE];
        if (next) next.focus();
      });
      box.appendChild(more);
    }
  }

  function isEmptySet() {
    var set = state.set;
    return set.weapon[0] < 0 && !set.armour.some(function (a) { return a[1]; }) && !set.cuffs.length;
  }

  // A few skills hunters ask for most, for the quick start: [tree name, points].
  var QUICK_SKILLS = [["Attack", 25], ["Expert", 20], ["Sharpness", 10], ["Evasion", 20], ["Guard", 10], ["Health", 20]];

  /** An empty set's welcome: pick a weapon class (the tiles below it), or let Find sets build a set from skills. */
  function quickStart() {
    var box = el("div", "sb-start");
    box.id = "sb-start";
    var two = el("div", "sb-start-ways");
    var a = el("div", "sb-start-way");
    a.appendChild(el("span", "sb-start-step", "1"));
    var at = el("div");
    at.appendChild(el("h3", "sb-start-title", "Build it piece by piece"));
    at.appendChild(el("p", "sb-start-text", "Pick your weapon class, then tap each card to choose a piece: the list shows " +
      "what every choice changes, and a piece's details its skills, slots and materials."));
    var cls = el("button", "btn btn-primary btn-small", "Choose a weapon class");
    cls.type = "button";
    cls.id = "sb-start-class";
    cls.setAttribute("data-focus", "start|class");
    cls.setAttribute("aria-haspopup", "dialog");
    cls.addEventListener("click", function () { edit({ kind: "class" }); });
    at.appendChild(cls);
    a.appendChild(at);
    two.appendChild(a);
    var b = el("div", "sb-start-way is-find");
    b.appendChild(el("span", "sb-start-step", "2"));
    var bt = el("div");
    bt.appendChild(el("h3", "sb-start-title", "Or start from the skills you want"));
    bt.appendChild(el("p", "sb-start-text", "Find sets searches every piece, decoration and cuff for sets that reach them."));
    var go = el("button", "ghost-btn small", "Find sets for skills");
    go.type = "button";
    go.id = "sb-start-find";
    go.setAttribute("data-focus", "start|find");
    go.addEventListener("click", function () { setView("find"); });
    bt.appendChild(go);
    var quick = el("div", "sb-chips sb-start-quick");
    quick.setAttribute("role", "group");
    quick.setAttribute("aria-label", "Search for one skill");
    QUICK_SKILLS.forEach(function (q) {
      var t = data.rules.trees.filter(function (x) { return x.name === q[0]; })[0];
      var l = t && t.levels.filter(function (x) { return x[0] === q[1] && x[1]; })[0];
      if (!l) return;
      var name = data.rules.skillName(l[1]);
      var c = chip(name, false, "start|skill|" + l[1], function () { setView("find"); find.quick([l[1]]); });
      c.title = "Find sets with " + name;
      quick.appendChild(c);
    });
    if (quick.firstChild) bt.appendChild(quick);
    b.appendChild(bt);
    two.appendChild(b);
    box.appendChild(two);
    return box;
  }

  /** Weapon classes as tiles with their icons. */
  function classTiles() {
    var grid = el("div", "sb-classes");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "Weapon classes");
    data.types.forEach(function (t) {
      var b = el("button", "sb-class");
      b.type = "button";
      b.setAttribute("data-focus", "list|class|" + t.class);
      b.setAttribute("aria-pressed", state.set.weapon[0] === t.class ? "true" : "false");
      b.appendChild(icon(weaponIcon(t.class, null), "sb-class-icon"));
      b.appendChild(el("span", "sb-class-name", t.name));
      b.appendChild(el("span", "sb-class-kind", kindLabel(t.class) + (mine && mine.loaded() ? " · yours: " + mine.weaponCount(t.class) : "")));
      b.addEventListener("click", function () { choose(t.class); });
      grid.appendChild(b);
    });
    return grid;
  }

  // ---- compare a row with what you have -----------------------------------------------------------------

  function showPreview(id) {
    var box = document.getElementById("sb-preview");
    if (!box) return;
    if (id === state.preview && box.firstChild) return;
    state.preview = id;
    box.textContent = "";
    if (id === null || id === undefined) {
      box.appendChild(el("p", "sb-preview-hint", "Point at a row (or tab to it) to see what it changes."));
      return;
    }
    var model = listModel(current);
    var row = (model.rows || []).filter(function (r) { return r.id === id; })[0];
    if (!row || id === model.current) {
      box.appendChild(el("p", "sb-preview-hint", row ? row.name + " is what you have now." : ""));
      return;
    }
    var after = compute(applyChoice(cloneSet(state.set), state.edit, id));
    box.appendChild(el("p", "sb-preview-title", "With " + row.name + ":"));
    box.appendChild(deltaNode(current, after));
  }

  /** Chips for what changes between two computed sets: defence, skills gained and lost, points per tree. */
  function deltaNode(before, after) {
    var box = el("div", "sb-delta");
    function add(text, cls) { box.appendChild(el("span", "sb-d " + cls, text)); }
    var dd = after.defence.total - before.defence.total;
    if (dd) add("Def " + signed(dd), dd > 0 ? "is-up" : "is-down");
    function on(r) {
      var out = {};
      r.active.forEach(function (s) { if (!s.dropped && s.works && !s.negative) out[s.skill] = s.name; });
      return out;
    }
    function bad(r) {
      var out = {};
      r.active.forEach(function (s) { if (!s.dropped && s.negative) out[s.skill] = s.name; });
      return out;
    }
    var a = on(before), b = on(after), na = bad(before), nb = bad(after);
    Object.keys(b).forEach(function (k) { if (!a[k]) add("+ " + b[k], "is-up"); });
    Object.keys(a).forEach(function (k) { if (!b[k]) add("− " + a[k], "is-down"); });
    Object.keys(nb).forEach(function (k) { if (!na[k]) add("+ " + nb[k], "is-down"); });
    Object.keys(na).forEach(function (k) { if (!nb[k]) add("− " + na[k], "is-up"); });
    var tot = {};
    before.trees.forEach(function (t) { tot[t.tree] = [t.total, 0, t.name]; });
    after.trees.forEach(function (t) { (tot[t.tree] || (tot[t.tree] = [0, 0, t.name]))[1] = t.total; });
    Object.keys(tot).map(function (k) { return tot[k]; }).filter(function (v) { return v[0] !== v[1]; })
      .sort(function (x, y) { return Math.abs(y[1] - y[0]) - Math.abs(x[1] - x[0]); }).slice(0, 8)
      .forEach(function (v) { add(v[2] + " " + signed(v[1] - v[0]) + " (" + v[1] + ")", "is-pts" + (v[1] > v[0] ? " is-up" : " is-down")); });
    if (!box.firstChild) add("No change to skills or defence", "is-pts");
    return box;
  }

  // ---- the modal's views: one row's details, a filled card's piece, the filters --------------------------------

  /** A definition list of facts: [[label, value (text or node), title]]; empty values are left out. */
  function factList(pairs) {
    var dl = el("dl", "sb-facts");
    pairs.forEach(function (p) {
      if (p[1] === null || p[1] === undefined || p[1] === "") return;
      var pair = el("div", "sb-fact");
      pair.appendChild(el("dt", null, p[0]));
      var dd = el("dd");
      if (p[1] instanceof Node) dd.appendChild(p[1]); else dd.textContent = String(p[1]);
      if (p[2]) dd.title = p[2];
      pair.appendChild(dd);
      dl.appendChild(pair);
    });
    return dl;
  }

  /** Skill points as a list, each tree linked to its page; negative points marked. */
  function pointsList(skills) {
    var ul = el("ul", "sb-detail-points");
    (skills || []).forEach(function (s) {
      var li = el("li", "sb-pt" + (s[1] < 0 ? " is-neg" : ""));
      var a = el("a", null, treeName(s[0]));
      a.href = "/skill.html?id=" + s[0];
      li.appendChild(a);
      li.appendChild(el("span", "sb-detail-pts", signed(s[1])));
      ul.appendChild(li);
    });
    if (!ul.firstChild) ul.appendChild(el("li", "sb-none", "No skill points"));
    return ul;
  }

  /** Resistances of a piece (the data's order: fire, water, thunder, dragon, ice) in the game's screen order. */
  function resNode(res) {
    var box = el("span", "sb-detail-res");
    var by = {};
    ["fire", "water", "thunder", "dragon", "ice"].forEach(function (k, i) { by[k] = (res || [])[i] || 0; });
    RES_ORDER.forEach(function (k) { box.appendChild(el("span", "sb-res is-" + k + (by[k] < 0 ? " is-neg" : ""), RES_NAMES[k] + " " + signed(by[k]))); });
    return box;
  }

  function wearText(flags) {
    var F = window.ArmorRules.FLAG;
    var who = (flags & F.male) && (flags & F.female) ? "Any gender" : flags & F.male ? "Male only" : flags & F.female ? "Female only" : "";
    var kind = (flags & F.blademaster) && (flags & F.gunner) ? "Blademaster and Gunner" : flags & F.blademaster ? "Blademaster" : flags & F.gunner ? "Gunner" : "";
    return [kind, who].filter(Boolean).join(" · ");
  }

  function rankNode(craft) {
    if (!craft) return "Not made at the smithy";
    return rankCell({ craft: craft });
  }

  /** The recipes of a piece or weapon (data/equipment/<slot>/<chunk>.json, js/equipment-materials.js), loaded
      when shown; the names of the pieces it is upgraded from come from the lists the page has. */
  var recipeCache = {};
  function recipeNode(slot, id, names) {
    var box = el("div", "sb-detail-mats");
    var link = el("a", "sb-detail-more", "Upgrade line and every source on its equipment page");
    link.href = "/equipment.html?slot=" + slot + "&id=" + id;
    if (!window.HvMaterials) { box.appendChild(link); return box; }
    var key = slot + "/" + Math.floor(id / 1024);
    var status = el("p", "note-text", "Loading the recipe.");
    box.appendChild(status);
    box.appendChild(link);
    if (!recipeCache[key]) recipeCache[key] = getJson("/data/equipment/" + key + ".json").catch(function () { return null; });
    recipeCache[key].then(function (chunk) {
      if (!box.isConnected) return;
      if (!chunk) { status.textContent = "The recipe did not load."; return; }
      var lookup = {};
      var entry = chunk.eq[id] || null;
      ((entry && entry.make) || []).forEach(function (m) { if (m[0] === "u" && names(m[1])) lookup[m[1]] = [names(m[1])]; });
      box.replaceChild(window.HvMaterials.list({ names: lookup, entry: entry, items: chunk.items || {} }, slot, id), status);
    });
    return box;
  }

  /** What the row's thing is, for the detail and piece views: {name, icon, facts, points, extra, slot, recipe}. */
  function aboutRow(kind, id, level) {
    var cls = state.set.weapon[0];
    if (kind === "piece") {
      var slot = state.edit.slot;
      var p = data.pieces[slot] && data.pieces[slot].byId[id];
      if (!p) return null;
      var row = { defence: p.defence, def_growth: p.defGrowth, slots: p.slots, max_slots: p.maxSlots, slot_growth: p.slotGrowth };
      var lv = level || p.maxLevel;
      var def1 = data.rules.defenceAt(row, 1), defN = data.rules.defenceAt(row, lv);
      var sl1 = data.rules.slotsAt(row, 1), slN = data.rules.slotsAt(row, lv);
      return {
        name: p.name, icon: pieceIcon(slot, p), model: [slot, id], rarity: p.rarity, obtainable: p.obtainable,
        owned: mine && mine.loaded() ? mine.ownedLevel(slot, id) : -1,
        facts: [["Defence", lv > 1 ? def1 + " at Lv 1, " + defN + " at Lv " + lv : String(defN)],
                ["Slots", lv > 1 && sl1 !== slN ? sl1 + " at Lv 1, " + slN + " at Lv " + lv : slotWord(slN)],
                ["Levels", p.maxLevel > 1 ? "1 to " + p.maxLevel : "1"],
                ["Resistances", resNode(p.res)],
                ["Rank to craft", rankNode(p.craft)],
                ["Who wears it", wearText(p.flags)],
                ["Zenith skill", p.zenith ? data.rules.zenithName(p.zenith) : ""],
                ["Automatic skill", p.auto ? data.rules.skillName(p.auto) : ""]],
        points: p.skills, recipe: { slot: slot, names: function (x) { var q = data.pieces[slot].byId[x]; return q ? q.name : ""; } }
      };
    }
    if (kind === "weapon") {
      var w = data.weapons[cls] && data.weapons[cls].byId[id];
      if (!w) return null;
      var wslot = data.weapons[cls].kind === "melee" ? "melee" : "ranged";
      return {
        name: w.name, icon: weaponIcon(cls, w), model: [wslot, id], rarity: w.rarity, obtainable: true,
        owned: mine && mine.loaded() ? (mine.ownsWeapon(cls, id) ? 1 : 0) : -1,
        facts: [["Class", typeOf(cls).name + " (" + kindLabel(cls) + ")"],
                [w.tower ? "Places" : "Slots", w.tower ? w.slots + " sigil places, the rest Road gems (3 in all)" : slotWord(w.slots)],
                ["Defence bonus", w.defense ? "+" + w.defense : "none"],
                ["Rank to craft", rankNode(w.craft)],
                ["Zenith skill", w.zenith ? data.rules.zenithName(w.zenith) : ""],
                ["Automatic skill", w.auto ? data.rules.skillName(w.auto) : ""]],
        points: null, recipe: { slot: wslot, names: function (x) { var q = data.weapons[cls].byId[x]; return q ? q.name : ""; } }
      };
    }
    var d = data.items[id];
    if (!d) return null;
    var kindText = d.kind === "c" ? (d.cuffKind === "H" ? "Hiden skill cuff (adds a skill slot while its Tech skill is on)"
        : (d.cuffKind === "P" ? "P skill cuff" : "S skill cuff") + (d.gCuff ? ", G cuff (from GR " + data.rules.gCuffGr + ")" : ""))
      : d.kind === "g" ? "Road gem (Sky Corridor weapons)" : d.kind === "s" ? "Sky Corridor sigil (Sky Corridor weapons)"
      : d.kind === "a" ? "Armour Sky Corridor Sigil (Sky Corridor armour)" : "Decoration";
    return {
      name: d.name, icon: itemIcon(id), rarity: 0, obtainable: d.kind === "s" || d.obtainable,
      ownedText: mine && mine.loaded() ? mine.itemHint(id) : "",
      facts: [["Kind", kindText],
              ["Size", d.kind === "c" ? (d.slots ? d.slots + " of the 2 cuff slots" : "0 (one Hiden cuff beside any other cuff)")
                : d.kind === "g" || d.kind === "s" ? "1 place" : slotWord(d.slots)],
              ["Effect", d.effect || ""],
              ["Zenith skill", d.zenith ? data.rules.zenithName(d.zenith) : ""]],
      points: d.skills, item: id
    };
  }

  /** The head of a detail or piece view: icon, name, rarity and badges. */
  function aboutHead(a) {
    var head = el("div", "sb-detail-head");
    // a piece or weapon: the model's picture (js/models.js), a tap opens it in 3D over this window
    if (a.model && window.HvModels) head.appendChild(window.HvModels.picture(a.model[0], a.model[1], { name: a.name }));
    else head.appendChild(icon(a.icon, "sb-detail-icon"));
    var t = el("div", "sb-detail-title");
    t.appendChild(el("h3", "sb-detail-name", a.name));
    var tags = el("p", "sb-detail-tags");
    if (a.rarity) tags.appendChild(el("span", "badge", "Rarity " + a.rarity));
    if (!a.obtainable) tags.appendChild(el("span", "badge sb-badge-bad", "not obtainable"));
    if (a.owned > 0) tags.appendChild(ownBadge(a.owned > 1 || state.edit.kind === "piece" ? "yours: Lv " + a.owned : "yours", a.owned));
    else if (a.owned === 0) tags.appendChild(ownBadge("", 0));
    if (a.ownedText) tags.appendChild(el("span", "badge" + (/^yours/.test(a.ownedText) ? " sb-badge-own" : ""), a.ownedText));
    if (tags.firstChild) t.appendChild(tags);
    head.appendChild(t);
    return head;
  }

  function aboutBody(box, a) {
    box.appendChild(factList(a.facts));
    if (a.points) {
      box.appendChild(el("h4", "sb-group", "Skill points"));
      box.appendChild(pointsList(a.points));
    }
  }

  /** One row of the list: what it is, what it changes, its recipe; "Use this ..." takes it. */
  function renderDetail(result, host, id) {
    var model = listModel(result);
    var row = (model.rows || []).filter(function (r) { return r.id === id; })[0];
    var a = row && aboutRow(model.kind, id);
    var box = el("section", "sb-detail");
    box.id = "sb-detail";
    host.appendChild(box);
    ui.modal.setTitle(model.title);
    if (!a) { box.appendChild(UI.note("This row is not in the list any more.")); return; }
    box.setAttribute("data-id", String(id));
    box.appendChild(aboutHead(a));
    var actions = el("div", "bui-actions sb-detail-actions");
    var isNow = id === model.current;
    var use = el("button", "btn btn-primary", isNow ? "Keep it" : "Use this " + (model.kind === "deco" ? "decoration" : model.what));
    use.type = "button";
    use.id = "sb-detail-use";
    use.setAttribute("data-modal-focus", "");
    use.addEventListener("click", function () { choose(id); });
    if (row.blocked && !isNow) use.disabled = true;
    actions.appendChild(use);
    actions.appendChild(actButton("ghost-btn", "Back to the list", "detail|back", null, backView));
    box.appendChild(actions);
    if (row.blocked && !isNow) box.appendChild(el("p", "form-alert sb-blocked-note", row.blocked + ": it does not fit beside the other cuff."));
    if (!isNow) {
      box.appendChild(el("h4", "sb-group", "With it, your set gets"));
      box.appendChild(deltaNode(result, compute(applyChoice(cloneSet(state.set), state.edit, id))));
    } else box.appendChild(UI.note("This is what the set has now."));
    aboutBody(box, a);
    if (a.recipe) {
      box.appendChild(el("h4", "sb-group", "Materials"));
      box.appendChild(recipeNode(a.recipe.slot, id, a.recipe.names));
    } else if (a.item) {
      var more = el("a", "sb-detail-more", "Where to get it and what it is used for");
      more.href = "/item.html?id=" + a.item;
      box.appendChild(more);
    }
  }

  /** A filled card's piece (or weapon): its facts at its level, the level, its decorations, change and remove. */
  function renderSlotView(result, host, where) {
    var box = el("section", "sb-detail sb-piece-view");
    box.id = "sb-slot";
    box.setAttribute("data-slot", where);
    host.appendChild(box);
    var actions = el("div", "bui-actions sb-detail-actions");
    if (where === "weapon") {
      var cls = state.set.weapon[0];
      var w = result.weapon;
      ui.modal.setTitle("Weapon");
      if (!w || w.any) { box.appendChild(UI.note("No weapon picked.")); return; }
      state.edit = { kind: "weapon" };
      box.appendChild(aboutHead(aboutRow("weapon", w.id)));
      var cw = editButton("btn btn-primary", "Change weapon", "sheet|change", { kind: "weapon" }, null, true);
      cw.setAttribute("data-modal-focus", "");
      actions.appendChild(cw);
      actions.appendChild(editButton("ghost-btn", "Change class", "sheet|class", { kind: "class" }, null, true));
      actions.appendChild(actButton("ghost-btn", "Remove", "sheet|remove", "Remove the weapon", function () {
        state.set.weapon = [-1, 0, [], []];
        closeModal();
        changed();
      }));
      box.appendChild(actions);
      if (w.tower) {
        var ws = result.weaponSlots;
        box.appendChild(el("p", "sb-card-hint", ws.sigilPlaces + " sigil and " + ws.gemPlaces + " Road gem place" +
          (ws.gemPlaces === 1 ? "" : "s") + ": Road gems give their own skills (outside the limit)."));
      }
      box.appendChild(el("h4", "sb-group", w.tower ? "Sigils and Road gems" : "Decorations"));
      box.appendChild(sockets("weapon", state.set.weapon[3], w.tower ? Calc.MAX_DECOS : w.slots, w.tower, w.name, "sheet|weapon", true));
      aboutBody(box, aboutRow("weapon", w.id));
      box.appendChild(el("h4", "sb-group", "Materials"));
      box.appendChild(recipeNode(data.weapons[cls].kind === "melee" ? "melee" : "ranged", w.id, function (x) { var q = data.weapons[cls].byId[x]; return q ? q.name : ""; }));
      return;
    }
    var index = slotIndex(where);
    var info = result.pieces[index];
    var piece = info && info.piece;
    ui.modal.setTitle(SLOT_NAMES[where]);
    if (!piece) { box.appendChild(UI.note("No " + SLOT_NAMES[where].toLowerCase() + " piece picked.")); return; }
    state.edit = { kind: "piece", slot: where };
    var a = aboutRow("piece", piece.id, info.level);
    box.appendChild(aboutHead(a));
    var cp = editButton("btn btn-primary", "Change piece", "sheet|change", { kind: "piece", slot: where }, null, true);
    cp.setAttribute("data-modal-focus", "");
    actions.appendChild(cp);
    actions.appendChild(actButton("ghost-btn", "Remove", "sheet|remove", "Take off the " + SLOT_NAMES[where].toLowerCase() + " piece", function () {
      applyChoice(state.set, { kind: "piece", slot: where }, 0);
      closeModal();
      changed();
    }));
    box.appendChild(actions);
    box.appendChild(factList([["Defence now", String(info.defence.value)], ["Slots now", slotWord(info.slots.value)]]));
    if (piece.maxLevel > 1) box.appendChild(levelRow(index, info, piece));
    if (info.level < piece.maxLevel) box.appendChild(nextLevel(where, info, piece));
    box.appendChild(el("h4", "sb-group", "Decorations"));
    box.appendChild(sockets(where, state.set.armour[index][3], info.slots.value, false, SLOT_NAMES[where], "sheet|" + where, true));
    aboutBody(box, a);
    box.appendChild(el("h4", "sb-group", "Materials"));
    box.appendChild(recipeNode(where, piece.id, a.recipe.names));
  }

  function renderFiltersView(host) {
    ui.modal.setTitle("List filters");
    var box = el("section", "sb-filters-view");
    box.id = "sb-filters-view";
    box.appendChild(el("p", "note-text", "Every list (weapons, pieces, decorations, cuffs) shows only what these allow. " +
      "Find sets has the same rank and What I can get."));
    box.appendChild(filterControls());
    var done = actButton("btn btn-primary", "Done", "filters|done", null, closeModal);
    done.setAttribute("data-modal-focus", "");
    var row = el("div", "bui-actions");
    row.appendChild(done);
    box.appendChild(row);
    host.appendChild(box);
  }

  /** Fills the modal with its top view (after a change, the same view again at the same scroll). */
  function renderModal(result) {
    var v = topView();
    if (!v || !ui.modal) return;
    var body = ui.modal.body;
    var key = v.view + "|" + (v.id || v.where || "") + "|" + listKind(state.edit) + "|" + (state.edit.index || 0);
    var keep = key === ui.shownView ? body.scrollTop : 0;
    body.textContent = "";
    listBox = null;
    if (v.view === "list") renderList(result, body);
    else if (v.view === "detail") renderDetail(result, body, v.id);
    else if (v.view === "slot") renderSlotView(result, body, v.where);
    else if (v.view === "filters") renderFiltersView(body);
    else if (v.view === "missing") {
      ui.modal.setTitle("Missing for this set");
      var box = el("section", "sb-missing");
      box.id = "sb-missing";
      body.appendChild(box);
      if (mine) mine.renderMissing(box);
    }
    body.scrollTop = keep;
    ui.shownView = key;
    var below = ui.stack.length > 1 ? ui.stack[ui.stack.length - 2] : null;
    ui.modal.setBack(below ? backView : null, below ? (below.view === "list" ? "the list" : below.view === "slot" ? "the piece" : "") : "");
  }

  // ---- the skills panel (right) -----------------------------------------------------------------------------

  function summaryView(result) {
    var frag = document.createDocumentFragment();

    var stats = UI.section("Defence and resistances", "armour and weapon");
    var dl = el("dl", "sb-stats");
    function stat(name, value, title, cls) {
      var pair = el("div", "sb-stat" + (cls ? " " + cls : ""));
      var dd = el("dd", null, value);
      if (title) dd.title = title;
      pair.appendChild(el("dt", null, name));
      pair.appendChild(dd);
      dl.appendChild(pair);
    }
    stat("Defence", String(result.defence.total), "Armour " + result.defence.pieces + ", weapon " + result.defence.weapon, "is-def");
    RES_ORDER.forEach(function (r) { stat(RES_NAMES[r], signed(result.res[r]), null, "is-" + r + (result.res[r] < 0 ? " is-neg" : "")); });
    dl.setAttribute("data-defence", result.defence.total);
    stats.appendChild(dl);
    stats.title = "Skills such as Defense+ or Fire Res+ are not added here.";
    frag.appendChild(stats);

    // the numbers leave out a Hiden cuff's Tech skill and the slot the cuff adds for it (hvmhfz_re part 361)
    var lim = result.limit;
    var skills = UI.section("Active skills", lim.shownCount + " of " + lim.shownLimit);
    skills.id = "sb-active";
    skills.setAttribute("data-limit", lim.shownLimit);
    skills.setAttribute("data-game-limit", lim.limit);
    skills.appendChild(limitMeter(lim, result));
    if (!result.active.length) skills.appendChild(UI.note("No skills yet: pick armour and decorations."));
    var groups = [["points", false, null, false], ["points", false, "Tech skill from the Hiden cuff (no slot)", true],
                  ["automatic", false, "Automatic skills (outside the limit)"],
                  ["tower", false, "Road gem skills (outside the limit)"], ["points", true, "Over the limit: not active"]];
    groups.forEach(function (g) {
      var items = result.active.filter(function (s) {
        return s.from === g[0] && s.dropped === g[1] && (g[3] === undefined || !!s.hidenCuff === g[3]);
      });
      if (!items.length) return;
      if (g[2]) skills.appendChild(el("h3", "sb-group", g[2]));
      var ul = el("ul", "sb-active-list");
      items.forEach(function (s) { ul.appendChild(skillItem(s)); });
      skills.appendChild(ul);
    });
    if (lim.over) {
      skills.appendChild(el("p", "form-alert sb-over", "More skills than the limit of " + lim.shownLimit + ": the game keeps " +
        "them in the order of its skill table, so the ones marked are off."));
    }
    var p = lim.parts;
    var why = [data.rules.rules.base_active + " to start"];
    var counted = p.rank_pieces + p.zenith_pieces + p.tower_plates;
    if (p.rank_bonus) why.push("+" + p.rank_bonus + " for " + counted + " G-rank pieces, Zenith pieces or GR Armor Sigils");
    if (p.skill_slots_up) why.push("+" + p.skill_slots_up + " Skill Slots Up");
    var line = UI.note("Skill limit " + lim.shownLimit + ": " + why.join(", ") + ". Automatic and Road gem skills and the " +
      "Hiden cuff's Tech skill do not count; Zenith skills have their own list.");
    line.id = "sb-limit-why";
    skills.appendChild(line);
    if (p.cuffs && !lim.hidenTech) {
      skills.appendChild(UI.note("The Hiden cuff adds no skill slot: its Tech skill is not on."));
    }
    if (lim.notCounting.length >= 3) {
      var nc = UI.note(lim.notCounting.join(", ") + ": these pieces do not raise the skill limit (in game neither). " +
        "Only G-rank pieces of the plain G/GF/GS/GP series, Zenith pieces and GR Armor Sigils on Sky Corridor armour count.");
      nc.id = "sb-limit-pieces";
      skills.appendChild(nc);
    }
    frag.appendChild(skills);

    if (result.zenith.length) {
      var zen = UI.section("Zenith skills (outside the limit)", result.zenith.length + ", from " + result.zenithSources + " of " +
        data.rules.rules.zenith_source_count + " sources");
      zen.id = "sb-zenith";
      var zl = el("ul", "sb-active-list");
      result.zenith.forEach(function (z) {
        var li = el("li", "sb-skill" + (z.lit ? " is-lit" : " is-idle"));
        li.setAttribute("data-zenith", z.id);
        li.setAttribute("data-lit", z.lit ? "1" : "0");
        li.appendChild(el("span", "sb-mark", z.lit ? "✦" : "✧"));
        li.appendChild(el("span", "sb-skill-name", z.name));
        if (z.needs) li.appendChild(el("span", "sb-skill-meta", "needs a " + z.needs + " skill"));
        if (!z.lit) li.appendChild(el("span", "sb-skill-warn", "not lit: no effect"));
        zl.appendChild(li);
      });
      zen.appendChild(zl);
      frag.appendChild(zen);
    }

    frag.appendChild(treesPanel(result));

    if (result.problems.length) {
      var prob = UI.section("Problems with this set");
      var pl = el("ul", "sb-problems");
      result.problems.forEach(function (x) { pl.appendChild(el("li", null, x)); });
      prob.appendChild(pl);
      frag.appendChild(prob);
    }
    if (result.notes.length) {
      var notes = UI.section("In game");
      notes.id = "sb-notes";
      var nl = el("ul", "sb-notes");
      result.notes.forEach(function (x) { nl.appendChild(el("li", null, x)); });
      notes.appendChild(nl);
      frag.appendChild(notes);
    }

    var share = UI.section("Share and more");
    var actions = el("div", "bui-actions");
    var copy = UI.button("Copy link", function () {
      // the link keeps the monster names this page shows (?names=, js/names.js)
      var url = window.HvNames ? HvNames.link(location.href) : location.href;
      var done = function () { copy.textContent = "Link copied"; setTimeout(function () { copy.textContent = "Copy link"; }, 2000); };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { prompt("Copy this link", url); });
      else prompt("Copy this link", url);
    });
    copy.id = "sb-copy";
    copy.classList.add("copy-btn"); // the copy mark (css/styles.css "Copy buttons")
    var reset = UI.button("Start over", function () {
      if (reset.classList.contains("is-armed")) {
        state.set = Calc.empty();
        state.set.data = data.index.version;
        state.edit = { kind: "class" };
        changed();
        return;
      }
      reset.classList.add("is-armed");
      reset.textContent = "Click again to clear";
    });
    reset.setAttribute("data-focus", "summary|reset");
    actions.appendChild(copy);
    actions.appendChild(reset);
    if (mine && mine.importData && mine.importData()) {
      var miss = UI.button("What am I missing?", function () {
        openView({ view: "missing" });
        mine.missingFirst();
      });
      miss.id = "sb-missing-open";
      miss.setAttribute("data-focus", "summary|missing");
      miss.setAttribute("aria-haspopup", "dialog");
      miss.title = "What " + mine.importData().name + " still needs for this set: pieces, decorations, materials and zenny";
      actions.appendChild(miss);
    }
    share.appendChild(actions);
    share.appendChild(UI.note("The link holds the whole set; nothing is saved on our server."));
    frag.appendChild(share);
    return frag;
  }

  /** The skill limit as boxes: used, free, and the skills that fell off past it. */
  function limitMeter(lim, result) {
    var dropped = result.active.filter(function (s) { return s.dropped; }).length;
    var box = el("div", "sb-meter");
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", lim.shownCount + " of " + lim.shownLimit + " skill slots used" + (dropped ? ", " + dropped + " over the limit" : ""));
    for (var i = 0; i < lim.shownLimit + dropped; i++) {
      box.appendChild(el("span", "sb-meter-box" + (i < lim.shownCount ? " is-used" : i >= lim.shownLimit ? " is-over" : "")));
    }
    return box;
  }

  function skillItem(s) {
    var li = el("li", "sb-skill" + (s.negative ? " is-negative" : "") + (s.works ? "" : " is-idle") + (s.dropped ? " is-dropped" : ""));
    li.setAttribute("data-skill", s.skill);
    li.setAttribute("data-from", s.from);
    li.appendChild(el("span", "sb-mark", s.dropped ? "✕" : !s.works ? "–" : s.negative ? "▼" : "▲"));
    var name = s.tree ? el("a", "sb-skill-name", s.name) : el("span", "sb-skill-name", s.name);
    if (s.tree) name.href = "/skill.html?id=" + s.tree;
    li.appendChild(name);
    var meta = s.hidenCuff ? s.treeName + " " + signed(s.total) + ", the Hiden cuff's own slot"
      : s.from === "automatic" ? "automatic, from " + s.source
      : s.from === "tower" ? "Road gem skill of " + s.source
      : s.treeName + " " + signed(s.total);
    li.appendChild(el("span", "sb-skill-meta", meta));
    if (!s.works) {
      var type = typeOf(state.set.weapon[0]);
      li.appendChild(el("span", "sb-skill-warn", "no effect with " + (type ? type.name : "this weapon")));
    }
    if (s.dropped) li.appendChild(el("span", "sb-skill-warn", "over the limit: not active"));
    return li;
  }

  /** The positive thresholds of a tree, [[points, skill]] without repeats (levels 3-7; all levels for the
      all-positive tree). */
  function thresholds(tree) {
    var out = [];
    var from = tree.id === data.rules.rules.all_positive_tree ? 0 : 3;
    tree.levels.slice(from).forEach(function (l) {
      if (l[1] && !out.some(function (o) { return o[1] === l[1]; })) out.push(l);
    });
    return out.sort(function (a, b) { return a[0] - b[0]; });
  }

  /** A panel that folds: its head is the <summary> (title and a note), the rest shows when open. */
  function foldSection(title, note, open, onToggle) {
    var box = el("details", "panel bui-section sb-fold");
    box.open = !!open;
    var head = el("summary", "panel-head");
    head.appendChild(el("h2", null, title));
    if (note) head.appendChild(el("span", "panel-note", note));
    box.appendChild(head);
    box.addEventListener("toggle", function () { onToggle(box.open); });
    return box;
  }

  function treesPanel(result) {
    if (state.treesOpen === null) state.treesOpen = window.matchMedia("(min-width: 1000px)").matches;
    var box = foldSection("Skill points", state.allTrees ? "every skill tree" : result.trees.length + " trees with points", state.treesOpen,
                          function (open) { state.treesOpen = open; });
    box.id = "sb-trees";
    var actions = el("div", "sb-trees-bar");
    var all = chip(state.allTrees ? "Only trees with points" : "All skill trees", false, "summary|alltrees", function () {
      state.allTrees = !state.allTrees;
      render();
    });
    actions.appendChild(all);
    box.appendChild(actions);
    var byTree = {};
    result.trees.forEach(function (t) { byTree[t.tree] = t; });
    var activeBy = {};
    result.active.forEach(function (s) { if (s.from === "points") activeBy[s.tree] = s; });
    var trees = result.trees.slice();
    if (state.allTrees) {
      data.rules.trees.forEach(function (t) {
        if (!byTree[t.id] && /[A-Za-z]/.test(t.name) && thresholds(t).length) trees.push({ tree: t.id, name: t.name, total: 0, parts: [] });
      });
    }
    if (!trees.length) { box.appendChild(UI.note("No skill points yet.")); return box; }
    var ul = el("ul", "sb-trees");
    trees.forEach(function (t) { ul.appendChild(treeRow(t, activeBy[t.tree])); });
    box.appendChild(ul);
    return box;
  }

  /** One tree: name, points, a bar from 0 (or its first negative threshold) to its next threshold with a tick for
      each threshold, and what it reaches or how many points the next level needs. */
  function treeRow(t, active) {
    var tree = data.rules.tree(t.tree);
    var li = el("li", "sb-tree" + (active ? (active.dropped ? " is-dropped" : active.works ? "" : " is-idle") + (active.negative ? " is-negative" : " is-active") : ""));
    li.setAttribute("data-tree", t.tree);
    var top = el("div", "sb-tree-top");
    var name = el("a", "sb-tree-name", t.name);
    name.href = "/skill.html?id=" + t.tree;
    top.appendChild(name);
    top.appendChild(el("span", "sb-tree-pts", signed(t.total)));
    li.appendChild(top);
    var pos = thresholds(tree);
    var neg = tree.id === data.rules.rules.all_positive_tree ? [] : tree.levels.slice(0, 3).filter(function (l) { return l[1]; });
    var next = pos.filter(function (l) { return l[0] > t.total; })[0];
    var hi = Math.max(t.total, next ? next[0] : pos.length ? pos[pos.length - 1][0] : 10, 1);
    var lo = Math.min(0, t.total, neg.length ? Math.max.apply(null, neg.map(function (l) { return l[0]; })) : 0);
    var span = hi - lo || 1;
    var at = function (v) { return ((v - lo) / span * 100).toFixed(1) + "%"; };
    var bar = el("div", "sb-bar");
    bar.setAttribute("aria-hidden", "true");
    var fill = el("span", "sb-bar-fill" + (t.total < 0 ? " is-neg" : ""));
    var a = Math.min(0, t.total), b = Math.max(0, t.total);
    fill.style.left = at(a);
    fill.style.width = ((b - a) / span * 100).toFixed(1) + "%";
    bar.appendChild(fill);
    pos.concat(neg).forEach(function (l) {
      if (l[0] < lo || l[0] > hi) return;
      var tick = el("span", "sb-tick" + (l[0] < 0 ? " is-neg" : "") + ((l[0] > 0 ? t.total >= l[0] : t.total <= l[0]) ? " is-hit" : ""));
      tick.style.left = at(l[0]);
      tick.title = data.rules.skillName(l[1]) + " at " + signed(l[0]);
      bar.appendChild(tick);
    });
    li.appendChild(bar);
    var reached = t.skill ? t.skill.name : "";
    var text = reached ? reached : "";
    if (next && t.total >= 0) text += (text ? " · " : "") + (next[0] - t.total) + " more for " + data.rules.skillName(next[1]);
    var info = el("div", "sb-tree-info", text || "–");
    if (active && active.dropped) info.appendChild(el("span", "sb-skill-warn", " over the limit"));
    else if (active && !active.works) info.appendChild(el("span", "sb-skill-warn", " no effect with this weapon"));
    li.appendChild(info);
    if (t.parts && t.parts.length) li.title = t.parts.map(function (p) { return p.from + " " + signed(p.points); }).join(", ");
    return li;
  }

  // ---- posting to Community sets ------------------------------------------------------------------------

  /** The skill ids the calculator says are active and do something: what the community list filters on. */
  function activeSkillIds() {
    var seen = {};
    var ids = [];
    compute(state.set).active.forEach(function (s) {
      if (s.dropped || !s.works || s.negative || seen[s.skill]) return;
      seen[s.skill] = true;
      ids.push(s.skill);
    });
    return ids;
  }

  function postBody(v) {
    var set = Calc.normalize(state.set);
    set.data = data.index.version;
    // the API's rules: a weapon class (lists filter on it), and a weapon or at least one armour piece
    if (set.weapon[0] < 0) throw new Error("Pick a weapon class first: community sets are listed by weapon.");
    var empty = !set.weapon[1] && !set.armour.some(function (a) { return a[1]; });
    if (empty) throw new Error("Pick a weapon or some armour first: there is nothing to post yet.");
    if (!set.weapon[1] && set.weapon[3].length) throw new Error("Choose a weapon first: this set has decorations for its weapon slots.");
    return { title: v.title, notes: v.notes, set: set, band: v.band, stage: v.stage, skills: activeSkillIds(),
             showAuthor: v.showAuthor, charId: v.charId };
  }

  function openPostForm() {
    post.loading = true;
    post.note = "";
    renderPost();
    Promise.all([Api.loadOptions(), Api.loadCharacters()]).then(function (all) {
      var item = post.item;
      post.form = Form.create({
        options: all[0], characters: all[1], submitLabel: item ? "Save changes" : "Post set",
        values: item ? { title: item.title, notes: item.notes, band: item.band, stage: item.stage,
                         showAuthor: item.showAuthor, charId: item.charId } : {},
        onCancel: function () { post.open = false; post.form = null; renderPost(); },
        submit: function (v) {
          var body = postBody(v);
          var editId = post.editId;
          return Api.request("/api/account/armor-sets" + (editId ? "/" + editId : ""),
                             { method: editId ? "PUT" : "POST", body: body, auth: true }).then(function (saved) {
            post.done = { id: saved.id, edited: !!editId };
            post.open = false;
            post.form = null;
            renderPost();
          });
        }
      });
      post.open = true;
      post.loading = false;
      renderPost();
    }, function (error) {
      post.loading = false;
      post.note = error.message;
      renderPost();
    });
  }

  /** With &edit=<id> in the address: that set's details from the player's own list, then the form opens on them. */
  function resolveEdit() {
    post.item = null;
    if (!post.editId || !Api.signedIn()) { renderPost(); return; }
    Api.request("/api/account/armor-sets", { auth: true }).then(function (res) {
      var found = ((res && res.items) || []).filter(function (it) { return it.id === post.editId; })[0];
      if (found) {
        post.item = found;
        openPostForm();
        return;
      }
      post.note = "Set " + post.editId + " is not one of your sets (it may be deleted), so this posts a new set.";
      post.editId = null;
      history.replaceState(null, "", location.pathname + location.search + "#s=" + Calc.encode(state.set));
      renderPost();
    }, function (error) {
      post.note = error.message;
      renderPost();
    });
  }

  function renderPost() {
    postBox.hidden = false;
    postBox.textContent = "";
    var head = el("div", "panel-head");
    head.appendChild(el("h2", null, "Community sets"));
    postBox.appendChild(head);
    if (!Api.signedIn()) {
      var p = el("p", "note-text");
      var a = el("a", "btn btn-primary", "Sign in to post");
      a.id = "sb-post-signin";
      a.href = Api.signinUrl("/set-builder.html" + location.hash);
      p.appendChild(a);
      p.appendChild(document.createTextNode(" Share this set with other hunters. Browsing needs no account: "));
      var all = el("a", null, "see the community sets");
      all.href = "/community-sets.html";
      p.appendChild(all);
      p.appendChild(document.createTextNode("."));
      postBox.appendChild(p);
      return;
    }
    if (post.note) {
      var note = el("p", "form-alert", post.note);
      note.setAttribute("role", "alert");
      postBox.appendChild(note);
    }
    if (post.done) {
      var ok = el("p", "road-ok");
      ok.id = "sb-post-done";
      ok.setAttribute("role", "status");
      ok.appendChild(document.createTextNode(post.done.edited ? "Saved. " : "Posted. "));
      var link = el("a", null, "See the set on Community sets");
      link.href = "/community-sets.html?id=" + post.done.id;
      ok.appendChild(link);
      ok.appendChild(document.createTextNode("."));
      postBox.appendChild(ok);
    }
    if (post.open && post.form) {
      if (post.item) postBox.appendChild(el("p", "note-text", "Changing your set \"" + post.item.title +
        "\" to the set shown above. The title, notes and the rest can be changed too."));
      postBox.appendChild(post.form.el);
      return;
    }
    var row = el("div", "bui-actions");
    var open = UI.button(post.loading ? "Loading" : post.editId && post.item ? "Save this set over \"" + post.item.title + "\""
      : "Post to Community Sets", openPostForm);
    open.id = "sb-post-open";
    open.disabled = post.loading;
    row.appendChild(open);
    postBox.appendChild(row);
    postBox.appendChild(UI.note("Posting shows the set, your title and notes to everyone, right away. Staff hide sets that are reported. " +
      "Your characters' items are never shown."));
  }

  // ---- tabs and render --------------------------------------------------------------------------------------

  function setView(view) {
    state.view = view;
    app.setAttribute("data-view", view);
    Array.prototype.forEach.call(document.querySelectorAll(".sb-tab"), function (tab) {
      var on = tab.getAttribute("data-view") === view;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
    });
    if (view === "find" && find) find.render();
  }

  function setupTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".sb-tab"));
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () { setView(tab.getAttribute("data-view")); });
      tab.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
        var shown = tabs.filter(function (t) { return t.offsetParent !== null; });
        var at = shown.indexOf(tab);
        var next = e.key === "Home" ? shown[0] : e.key === "End" ? shown[shown.length - 1]
          : shown[(at + (e.key === "ArrowRight" ? 1 : shown.length - 1)) % shown.length];
        e.preventDefault();
        next.focus();
        setView(next.getAttribute("data-view"));
      });
    });
  }

  function rememberFocus() {
    var a = document.activeElement;
    var key = a && a.getAttribute && a.getAttribute("data-focus");
    if (!key) return null;
    var sel = null;
    try { if (typeof a.selectionStart === "number") sel = [a.selectionStart, a.selectionEnd]; } catch (e) { sel = null; }
    return { key: key, sel: sel };
  }

  function restoreFocus(f) {
    if (!f) return;
    var again = document.querySelector('[data-focus="' + f.key + '"]');
    if (!again || again.disabled) return;
    again.focus({ preventScroll: true });
    if (f.sel && again.setSelectionRange) try { again.setSelectionRange(f.sel[0], f.sel[1]); } catch (e) { /* not a text input */ }
  }

  function render() {
    var focus = rememberFocus();
    var result = compute(state.set);
    current = result;
    mineBox.textContent = "";
    if (mine) mineBox.appendChild(mine.panel());
    editor.textContent = "";
    if (isEmptySet()) editor.appendChild(quickStart());
    editor.appendChild(weaponCard(result));
    state.set.armour.forEach(function (_a, i) { editor.appendChild(slotCard(i, result)); });
    editor.appendChild(cuffCard());
    var line3d = setModelLine();
    if (line3d) editor.appendChild(line3d);
    editor.appendChild(filtersLine());
    summary.textContent = "";
    summary.appendChild(summaryView(result));
    if (ui.modal && ui.modal.isOpen()) renderModal(result);
    if (find && state.view === "find") find.render();
    restoreFocus(focus);
    app.setAttribute("data-ready", "1");
  }

  function showStatus(text) {
    status.textContent = text;
    status.hidden = !text;
  }

  function fromHash() {
    var m = /(?:^#|&)s=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) return null;
    var set = Calc.decode(m[1]);
    if (!set) showStatus("This link's set could not be read; starting with an empty set.");
    return set;
  }

  function editFromHash() {
    var m = /(?:^#|&)edit=(\d{1,10})(?:&|$)/.exec(location.hash);
    return m ? Number(m[1]) : null;
  }

  /** The first thing to edit for a set: the weapon class when there is none, else its first armour piece (whose
      list the set already loaded), else the weapon. Never loads a slot's list by itself. */
  function firstEdit(set) {
    if (set.weapon[0] < 0) return { kind: "class" };
    for (var i = 0; i < set.armour.length; i++) {
      if (set.armour[i][1] && data.pieces[set.armour[i][0]]) return { kind: "piece", slot: set.armour[i][0] };
    }
    return { kind: "weapon" };
  }

  function loadHash() {
    var set = fromHash() || Calc.empty();
    state.set = set;
    var editId = editFromHash();
    var editChanged = editId !== post.editId;
    post.editId = editId;
    return loadForSet(set).then(function () {
      if (set.data && data.index && set.data !== data.index.version) {
        showStatus("This set was made with the game data of " + set.data + "; the page now uses " +
          data.index.version + ", so numbers may differ.");
      }
      set.data = data.index.version;
      state.edit = firstEdit(set);
      state.list = freshList();
      render();
      if (editChanged || !postBox.firstChild) {
        post.done = null;
        post.open = false;
        post.form = null;
        resolveEdit();
      }
    });
  }

  /** Replaces the set shown (a loaded character set or a Find sets result) and goes back to the cards. */
  function loadSet(set, note) {
    state.set = Calc.normalize(set);
    state.set.data = data.index.version;
    return loadForSet(state.set).then(function () {
      state.edit = firstEdit(state.set);
      state.list = freshList();
      if (note) showStatus(note);
      changed();
    }, function () { showStatus("Could not load the set's data. Try again."); });
  }

  function start() {
    setupTabs();
    Promise.all([
      getJson("/data/armor/index.json"),
      getJson("/data/armor/rules.json"),
      getJson("/data/weapons/index.json"),
      UI.loadIcons(["items"]),
      Api.signedIn() ? getJson("/data/weapons/ids.json") : null,
      getJson("/data/armor/deco-sources.json?v=5").catch(function () { return null; })   // without it: no source filters
    ]).then(function (all) {
      data.decoSources = all[5];
      data.weaponIds = all[4];
      data.index = all[0];
      data.rules = window.ArmorRules.make(all[1]);
      data.types = all[2].types.map(function (t) { return { slug: t.slug, name: t.name, class: t.class }; });
      data.types.sort(function (a, b) { return a.name.localeCompare(b.name); });
      var spItems = {};   // SP decorations: only SP pieces take them (hvmhfz_re part 404)
      (data.index.spDecorations || []).forEach(function (id) { spItems[id] = true; });
      data.index.decorations.forEach(function (d) {
        data.items[d[0]] = { item: d[0], name: d[1], kind: d[2], slots: d[3], skills: d[4], obtainable: !!d[5],
                             zenith: d[6], firstTree: d[7], firstPoints: d[8], cuffKind: d[9] || "", gCuff: !!d[10],
                             sp: !!spItems[d[0]] };
      });
      (data.index.armourSigils || []).forEach(function (s) {
        data.items[s[0]] = { item: s[0], name: s[1], kind: "a", slots: s[3], skills: [], effect: s[2], zenith: 0,
                             firstTree: s[4], firstPoints: 0, obtainable: !!s[5] };
      });
      data.index.sigils.forEach(function (s) {
        data.items[s[0]] = { item: s[0], name: s[1], kind: "s", slots: 1, skills: s[3], effect: s[2], zenith: s[4],
                             firstTree: s[5], firstPoints: s[6] };
      });
      Rank.setHrBands(data.items, data.decoSources);
      document.getElementById("sb-data").textContent = "Game data: client patch " + data.index.version +
        ". Skill rules: the game's own, read from the client.";
      state.set.data = data.index.version;
      app.hidden = false;
      mine = window.SetBuilderMine.create({
        data: data,
        getSet: function () { return state.set; },
        setGender: function (g) {
          state.gender = g;
          rankFromCharacter(mine && mine.importData ? mine.importData() : null);
          if (find) find.characterChanged();
        },
        render: render,
        fold: foldSection,
        maxLevelOf: function (slot, id) { var p = ctx().piece(slot, id); return p ? p.maxLevel : 0; },
        loadSet: function (set) { loadSet(set); }
      });
      find = window.SetBuilderFind.create({
        box: findBox, data: data, mine: mine, getSet: function () { return state.set; },
        gender: function () { return state.gender; },
        loadForSet: loadForSet, typeOf: typeOf,
        compute: compute, weaponIcon: weaponIcon, pieceIcon: pieceIcon,
        itemIcon: itemIcon, colourOf: colourOf, treeName: treeName, thresholds: thresholds, deltaNode: deltaNode,
        piece: function (slot, id) { return ctx().piece(slot, id); },
        rank: hunterRank, rankControls: rankControls, rankText: function (craft) { return Rank.text(craft, rankClasses()); },
        canGet: function () { return state.canGet; }, canGetControl: canGetControl,
        rerender: render,
        loadSet: function (set, note) { setView("equip"); return loadSet(set, note); }
      });
      setView(state.view);
      return loadHash().then(function () { mine.start(); });
    }).catch(function (err) {
      showStatus("The Set builder's data did not load. Reload the page to try again.");
      if (window.console) console.warn(err);
    });
    window.addEventListener("hashchange", function () {
      if (ui.modal && ui.modal.isOpen()) return;   // the modal's own history entry; it writes the set when it closes
      var set = fromHash();
      if (set && Calc.encode(set) !== Calc.encode(state.set)) loadHash();
    });
  }

  start();
})();
