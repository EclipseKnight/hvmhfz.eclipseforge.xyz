/* Damage calculator page (damage.html): one blademaster weapon, the skills and buffs the formula knows, a monster
 * part, and each move's damage per hit (no crit, crit, expected). Moved here from the Weapons page (14 Dec 2026);
 * the numbers are the same: the formula is js/weapons-calc.js (HvWeaponsCalc, hvmhfz_re docs/weapons.md sections 4-5,
 * tested by dev/check-weapons.js), the moves and motion values data/weapons/<type>.json, the hitzones the game's own
 * data/monsters/game/<id>.json per rank, state and part (a monster without it uses its page's community table,
 * data/monsters/<slug>.json, marked "(community)"). dev/check-damage.js holds the numbers the old page showed.
 *
 * The weapon comes from "Choose a weapon" (a modal, js/modal.js: blademaster type chips, search, rarity, element and
 * sort, a compact list with attack, affinity, element and the sharpness bar) or from the address. The Set builder's
 * "Damage" button (js/set-builder.js, js/damage-skills.js) opens this page with the set's weapon and the skills the
 * calculator models, and "From your set" lists what was filled in, the skills of the set that change damage but are
 * not counted yet, and a link back to the set.
 *
 * Address (everything the reader sets, defaults left out, replaceState; syncUrl / readUrl):
 *   type=<slug> w=<weapon id> style=E|H|S|X sharp=<0-7> atk= aff= elem= (only where they differ from the weapon's)
 *   eye=<Critical Eye 1-5> ceas=<1-3> charge=<1-2> tech=<1-4> mult=adr|worry demon=<1-4> wolf=1 fence=1 spirit=1
 *   flat= affx= eskill= (element skill %, default 100) mon=g:<id>|c:<slug> part=<row> dmg=cut|impact zone= ezone=
 *   set=<the Set builder's set code> sk= hand= nc= (skills filled in / to set by hand / not counted, comma separated)
 */
(function () {
  "use strict";

  var Calc = window.HvWeaponsCalc;
  var Icons = window.HvGameIcons;
  var UI = window.HvWeaponUI;
  var STYLE_NAMES = { E: "Earth", H: "Heaven", S: "Storm", X: "Extreme" };
  var ELEMENT_ZONE = { Fire: "fire", Water: "water", Thunder: "thunder", Dragon: "dragon", Ice: "ice" };
  var IMPACT_CLASSES = [2, 8, 11]; // Hammer, Hunting Horn, Tonfa deal impact damage; the rest cut by default
  var GAME_COLS = ["cut", "impact", "shot", "fire", "water", "thunder", "dragon", "ice", "stun"];
  var DEFAULTS = { atk: 500, aff: 0, elem: 0, sharp: 5, zone: 45, ezone: 20, eskill: 100 };
  var PICK_PAGE = 60;      // picker rows before "Show more"

  var $ = function (id) { return document.getElementById(id); };
  var index = null;         // data/weapons/index.json
  var doc = null;           // the weapon type's file
  var weapon = null;        // the chosen weapon's row, or null (numbers typed in)
  var cache = {};
  var monsterCache = {};
  var monstersLoaded = null;
  var iconData = null;
  var openFolds = {};
  var ready = false;        // the address is read: from now on every change is written back to it
  var preset = null;        // the hitzones the picked part gave (so typed-in ones are kept in the address)

  var el = UI.el;
  function field(w, name) { return UI.field(doc, w, name); }
  function isMelee() { return doc && doc.kind === "melee"; }

  function getJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ": " + r.status);
      return r.json();
    });
  }

  function loadType(slug) {
    return cache[slug] ? Promise.resolve(cache[slug]) : getJson("/data/weapons/" + slug + ".json").then(function (d) { cache[slug] = d; return d; });
  }

  function weaponIcon(d, w, extra) {
    return Icons ? Icons.equipmentIcon(iconData, { id: UI.field(d, w, "id"), kind: d.kind === "melee" ? "melee" : "ranged" }, extra) : null;
  }

  /* ---------- controls ---------- */

  function fillCalcControls() {
    var k = index.constants;
    var eye = $("c-crit-eye");
    eye.length = 1;
    index.skills.critEye.forEach(function (n, i) { eye.add(new Option(n + " (+" + k.critEye[i] + "%)", String(k.critEye[i]))); });
    var ch = $("c-charge");
    ch.length = 1;
    index.skills.chargeUp.forEach(function (n, i) { ch.add(new Option(n, String(i + 1))); });
    var mult = $("c-mult");
    mult.length = 1;
    mult.add(new Option(index.skills.adrenaline + " (×" + k.adrenaline + ")", String(k.adrenaline)));
    mult.add(new Option(index.skills.worry + " (×" + k.worry + ")", String(k.worry)));
    var demon = $("c-demon");
    demon.length = 0;
    k.demon.forEach(function (m, i) { demon.add(new Option(i ? "Level " + i + " (×" + m + ")" : "Off", String(i))); });
    $("c-wolf-label").textContent = index.skills.starvingWolf + " (crit ×" + Math.round(k.critStarvingWolf * 100) / 100 + ")";
    $("c-fencing-label").textContent = index.skills.fencing + " (×" + k.fencing + " on some moves)";
    var sharp = $("c-sharp");
    sharp.length = 0;
    index.colours.forEach(function (c, i) { sharp.add(new Option(c + " (×" + index.sharpMult[i][0] + ")", String(i))); });
    sharp.value = String(DEFAULTS.sharp); // white until a weapon is picked
  }

  /* The type's own controls: its techniques, demon mode / spirit gauge, its damage type; a technique level is kept
     when the new type has it too. */
  function setupTypeCalc() {
    var melee = isMelee();
    $("calc-gunner").hidden = melee;
    $("dmg-numbers").hidden = !melee;
    $("dmg-skills").hidden = !melee;
    $("dmg-monster").hidden = !melee;
    $("calc").hidden = !melee;
    document.querySelectorAll(".wp-only").forEach(function (n) { n.hidden = String(doc.class) !== n.dataset.only; });
    var tech = $("c-tech"), keep = tech.value;
    tech.length = 1;
    (doc.tech || []).forEach(function (t) {
      tech.add(new Option(t.name + " (×" + Calc.techMult(doc.class, t.level, index.constants) + ")", String(t.level)));
    });
    if (Array.prototype.some.call(tech.options, function (o) { return o.value === keep; })) tech.value = keep;
    $("c-type").value = typeDamage();
  }

  function typeDamage() { return IMPACT_CLASSES.indexOf(doc.class) >= 0 ? "impact" : "cut"; }

  function num(id, lo, hi) {
    var v = Number($(id).value);
    if (!isFinite(v)) v = 0;
    return Math.max(lo, Math.min(hi, Math.trunc(v)));
  }

  function inputs() {
    var k = index.constants;
    return {
      attack: num("c-attack", 0, 3000), flat: num("c-flat", 0, 1000),
      attackMult: Number($("c-mult").value), techMult: Calc.techMult(doc.class, Number($("c-tech").value), k),
      demonMult: doc.class === 6 ? k.demon[Number($("c-demon").value)] : 1,
      spirit: doc.class === 7 && $("c-spirit").checked,
      sharp: Number($("c-sharp").value), zone: num("c-zone", 0, 200),
      elementValue: num("c-element", 0, 255), elementZone: num("c-ezone", 0, 200), elementSkill: num("c-elem-skill", 0, 300),
      affinity: num("c-affinity", -100, 100) + Number($("c-crit-eye").value) + num("c-aff-extra", -100, 100),
      starvingWolf: $("c-wolf").checked, ceaseless: Number($("c-ceaseless").value)
    };
  }

  function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
  function bonusOf(kind, id) { return doc.mvBonus[kind + ":" + id] || null; }

  /* ---------- the damage table ---------- */

  function renderCalc() {
    if (!isMelee()) { syncUrl(); return; }
    var k = index.constants, base = inputs(), style = $("c-style").value;
    var charge = Number($("c-charge").value), fencing = $("c-fencing").checked && doc.fencing;
    var body = $("calc-body");
    body.textContent = "";
    // A later hit shows its own damage when its parent is opened; it is not added to the parent's numbers (the
    // data does not say every later hit lands: Lv1 and Lv2 charges share a first hit, Rotation repeats its middle).
    var shown = UI.moveRows(doc, body, doc.moves.filter(function (m) {
      return !(m.styles && m.styles.indexOf(style) < 0) && m.mv.some(function (x) { return x > 0; });
    }), function (m) {
      var c = Object.assign({}, base, { mv: m.mv });
      c.bonus = m.chain.map(function (id) { var b = bonusOf(m.kind, id); return b && charge ? b[charge - 1] : 0; });
      var fenceHit = fencing && m.kind === doc.fencing.kind && doc.fencing.styles.indexOf(style) >= 0;
      // Fencing applies per record; when only some hits of a chain are listed, split by hit.
      var r = { nonCrit: 0, crit: 0, expected: 0, canCrit: false };
      m.mv.forEach(function (mv, i) {
        var one = Object.assign({}, c, { mv: [mv], bonus: [c.bonus[i]],
          fencingHit: !!(fenceHit && doc.fencing.ids.indexOf(m.chain[i]) >= 0) });
        var h = Calc.move(one, k, index.sharpMult);
        r.nonCrit += h.nonCrit; r.crit += h.crit; r.expected += h.expected; r.canCrit = h.canCrit;
      });
      var tr = el("tr");
      tr.appendChild(UI.moveCell(doc, m));
      tr.appendChild(el("td", "wp-wide", m.styles || "?"));
      tr.appendChild(el("td", "num wp-wide", String(m.mv.length)));
      var mvs = m.mv.map(function (x, i) { return x + (c.bonus[i] ? "+" + c.bonus[i] : ""); }).join(" + ");
      tr.appendChild(el("td", "wp-wide", mvs + (m.repeats ? " (repeats)" : "")));
      tr.appendChild(el("td", "num", fmt(r.nonCrit)));
      tr.appendChild(el("td", "num", r.canCrit ? fmt(r.crit) : "no crit"));
      tr.appendChild(el("td", "num wp-expected", (Math.round(r.expected * 10) / 10).toFixed(1)));
      return tr;
    }, $("calc-legend"), openFolds);
    if (!shown) {
      var tr0 = el("tr", "no-results"), td0 = el("td", "", "No move of this weapon type is known for this style.");
      td0.colSpan = 7;
      tr0.appendChild(td0);
      body.appendChild(tr0);
    }
    var aff = Math.max(-100, Math.min(100, base.affinity));
    var canCrit = base.sharp >= k.minCritSharpness;
    var critNote = !aff ? "no crits" : canCrit
      ? (aff > 0 ? aff + "% crit chance (MV × " + (Math.round(Calc.critFactor(base, k) * 100) / 100) + ")" : -aff + "% chance of a weak hit (MV × 0.75)")
      : "no crits below green sharpness";
    $("calc-summary").textContent = "True attack " + Calc.trueAttack(base, k) + " · affinity " + aff + "%: " + critNote +
      " · " + index.colours[base.sharp] + " sharpness (raw ×" + index.sharpMult[base.sharp][0] + ") · " + STYLE_NAMES[style] +
      " style, " + shown + " moves.";
    syncUrl();
  }

  /* ---------- monster presets ---------- */

  function loadMonsters() {
    if (monstersLoaded) return monstersLoaded;
    monstersLoaded = Promise.all([getJson("/data/monsters/index.json"),
      getJson("/data/monsters/game/index.json").catch(function () { return {}; })]).then(function (res) {
      var list = res[0], game = res[1], seen = {}, opts = [];
      list.forEach(function (m) {
        var id = (m.ids || []).filter(function (i) { return game[i] && game[i][2]; })[0];
        if (id && !seen[id]) { seen[id] = true; opts.push([m.name, "g:" + id]); }
        else if (!id && m.hasHitzones) opts.push([m.name + " (community)", "c:" + m.slug]);
      });
      Object.keys(game).forEach(function (id) {
        if (!seen[id] && game[id][2] && !game[id][1]) opts.push([game[id][0], "g:" + id]);
      });
      var sel = $("c-monster");
      opts.sort(function (a, b) { return a[0].localeCompare(b[0]); })
        .forEach(function (o) { sel.add(new Option(o[0], o[1])); });
    }).catch(function () { $("c-zone-note").textContent = "Monster hitzones could not be loaded; type them in."; });
    return monstersLoaded;
  }

  function partRows(m) {
    var out = [], count = {};
    if (m.ranks) { // the game's data: one group per rank, a line per state and part
      m.ranks.forEach(function (rank) {
        rank.hz.forEach(function (state) {
          state.rows.forEach(function (r) {
            var row = {};
            GAME_COLS.forEach(function (c, i) { row[c] = r[i + 2]; });
            out.push({ group: rank.label, rank: rank.label, row: row,
              label: r[0] + (state.label === "Normal" ? "" : " (" + state.label.toLowerCase() + ")") });
          });
        });
      });
      return out;
    }
    function add(rows, suffix) {
      (rows || []).forEach(function (r) {
        var key = r.part + suffix;
        count[key] = (count[key] || 0) + 1;
        out.push({ label: r.part + suffix + (count[key] > 1 ? " (" + count[key] + ")" : ""), row: r });
      });
    }
    add(m.hitzones, "");
    add(m.hitzonesEnraged, " (enraged)");
    return out;
  }

  function monsterUrl(key) {
    return key.slice(0, 2) === "g:" ? "/data/monsters/game/" + key.slice(2) + ".json" : "/data/monsters/" + key.slice(2) + ".json";
  }

  var defaultPart = 0;

  /* The monster picked: its parts in the second list, the highest rank's first part chosen (or part, from the
     address), and its hitzones put in. */
  function pickMonster(part) {
    var key = $("c-monster").value;
    var wrap = $("c-part-wrap"), sel = $("c-part");
    if (!key) { wrap.hidden = true; preset = null; renderCalc(); return Promise.resolve(); }
    var p = monsterCache[key] ? Promise.resolve(monsterCache[key]) : getJson(monsterUrl(key));
    return p.then(function (m) {
      monsterCache[key] = m;
      sel.textContent = "";
      var groups = {}, last = null;
      partRows(m).forEach(function (r, i) {
        var opt = new Option(r.label, String(i));
        if (r.group) {
          if (!groups[r.group]) {
            groups[r.group] = document.createElement("optgroup");
            groups[r.group].label = r.group;
            sel.appendChild(groups[r.group]);
          }
          groups[r.group].appendChild(opt);
          if (!last || last.group !== r.group) last = { group: r.group, index: i };
        } else sel.appendChild(opt);
      });
      defaultPart = last ? last.index : 0;
      sel.value = String(defaultPart); // the highest rank's first part
      if (part !== undefined && part !== null && Array.prototype.some.call(sel.options, function (o) { return o.value === part; })) sel.value = part;
      wrap.hidden = false;
      applyPart();
    }).catch(function () { $("c-zone-note").textContent = "This monster's hitzones could not be loaded; type them in."; });
  }

  function applyPart() {
    var key = $("c-monster").value;
    preset = null;
    if (!key || !monsterCache[key]) { renderCalc(); return; }
    var rows = partRows(monsterCache[key]);
    var r = rows[Number($("c-part").value)] || rows[0];
    if (!r) { renderCalc(); return; }
    $("c-zone").value = r.row[$("c-type").value];
    var w = weapon, ekey = w && isMelee() ? ELEMENT_ZONE[field(w, "element")] : null;
    var note = r.rank ? "Hitzones from the game's data: " + monsterCache[key].name + ", " + r.rank + "."
      : "Hitzones from the " + monsterCache[key].name + " page (community data).";
    if (ekey && r.row[ekey] !== undefined) $("c-ezone").value = r.row[ekey];
    else if (w && isMelee() && field(w, "element")) note += " " + field(w, "element") + " has no column there: type its hitzone in.";
    preset = { zone: $("c-zone").value, ezone: $("c-ezone").value };
    $("c-zone-note").textContent = note;
    renderCalc();
  }

  /* ---------- the weapon ---------- */

  function weaponCard() {
    var name = $("calc-weapon-note"), facts = $("dmg-weapon-facts"), bar = $("dmg-weapon-bar"), page = $("dmg-weapon-page");
    name.textContent = "";
    facts.textContent = "";
    bar.textContent = "";
    if (!weapon) {
      name.textContent = "No weapon chosen: type its numbers in, or choose one" + (doc ? " (" + doc.name + " moves)" : "") + ".";
      page.hidden = true;
      $("dmg-pick").textContent = "Choose a weapon";
      return;
    }
    var w = weapon;
    var small = weaponIcon(doc, w, "gi-large");
    if (small) name.appendChild(small);
    name.appendChild(el("strong", null, field(w, "name")));
    var parts = [doc.name, "rarity " + field(w, "rarity"), "attack " + field(w, "shown") + " (true " + field(w, "attack") + ")",
      "affinity " + field(w, "affinity") + "%"];
    if (UI.elemText(doc, w, "element")) parts.push(UI.elemText(doc, w, "element"));
    if (UI.elemText(doc, w, "status")) parts.push(UI.elemText(doc, w, "status"));
    facts.textContent = parts.join(" · ") + ". Sharpness is set to its top colour; change any number below to try other values.";
    if (isMelee()) bar.appendChild(UI.sharpBar(index, doc.bars[field(w, "sharpness")], true));
    page.hidden = false;
    page.href = "/weapons.html?type=" + doc.type + "&w=" + field(w, "id");
    $("dmg-pick").textContent = "Choose another weapon";
  }

  /* Puts weapon w (a row of doc) in: its attack, affinity, element and top sharpness. */
  function setWeapon(w) {
    weapon = w;
    if (w && isMelee()) {
      $("c-attack").value = field(w, "attack");
      $("c-affinity").value = field(w, "affinity");
      $("c-element").value = field(w, "elementValue");
      $("c-sharp").value = String(UI.topSharp(doc.bars[field(w, "sharpness")]));
    }
    weaponCard();
  }

  /* A type and weapon from the picker or the address. */
  function useWeapon(slug, id) {
    return loadType(slug).then(function (d) {
      var changed = doc !== d;
      doc = d;
      if (changed) setupTypeCalc();
      var w = id === null || id === undefined ? null : d.weapons.filter(function (x) { return String(UI.field(d, x, "id")) === String(id); })[0] || null;
      setWeapon(w);
      applyPart();
    });
  }

  /* ---------- the weapon picker (a modal) ---------- */

  var picker = null;

  function meleeTypes() { return index.types.filter(function (t) { return t.kind === "melee"; }); }

  function openPicker() {
    if (!picker) buildPicker();
    picker.type = doc && isMelee() ? doc.type : picker.type || meleeTypes()[0].slug;
    picker.limit = PICK_PAGE;
    renderPickerTypes();
    picker.modal.open();
    showPickerType();
  }

  function buildPicker() {
    // closing goes back over the modal's history entry, so the address is written again then (js/modal.js)
    var m = window.HvModal.create({ id: "dmg-picker", title: "Choose a weapon", wide: true, onClose: function () { syncUrl(); $("dmg-pick").focus(); } });
    var b = m.body;
    b.classList.add("dmg-picker");
    var types = b.appendChild(el("div", "chips"));
    types.id = "dmg-pick-types";
    types.setAttribute("role", "group");
    types.setAttribute("aria-label", "Weapon type");
    var bar = b.appendChild(el("div", "toolbar dmg-pick-bar"));
    var search = bar.appendChild(el("label", "search"));
    search.appendChild(el("span", "search-label", "Search"));
    var q = search.appendChild(el("input"));
    q.type = "search";
    q.id = "dmg-pick-q";
    q.placeholder = "Weapon name or id";
    q.autocomplete = "off";
    q.setAttribute("data-modal-focus", "");
    function select(id, label, opts) {
      var w = bar.appendChild(el("label", "select-wrap"));
      w.appendChild(el("span", "search-label", label));
      var s = w.appendChild(el("select"));
      s.id = id;
      opts.forEach(function (o) { s.add(new Option(o[1], o[0])); });
      return s;
    }
    var rarity = select("dmg-pick-rarity", "Rarity", [["", "Any"]]);
    var elem = select("dmg-pick-elem", "Element", [["", "Any"]]);   // element or status
    var sort = select("dmg-pick-sort", "Sort", [["", "Game order"], ["attack", "Attack"], ["affinity", "Affinity"], ["rarity", "Rarity"], ["name", "Name"]]);
    var count = b.appendChild(el("p", "note-text dmg-pick-count"));
    count.setAttribute("aria-live", "polite");
    var list = b.appendChild(el("ul", "dmg-pick-list"));
    list.id = "dmg-pick-list";
    var more = b.appendChild(el("button", "ghost-btn small dmg-pick-more", "Show more"));
    more.type = "button";
    picker = { modal: m, q: q, rarity: rarity, elem: elem, sort: sort, count: count, list: list, more: more, types: types, limit: PICK_PAGE, type: null, doc: null };
    function again() { picker.limit = PICK_PAGE; renderPickerList(); }
    q.addEventListener("input", again);
    [rarity, elem, sort].forEach(function (s) { s.addEventListener("change", again); });
    q.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      var first = list.querySelector(".dmg-pick-row");
      if (first) first.click();
    });
    more.addEventListener("click", function () { picker.limit += PICK_PAGE; renderPickerList(); });
  }

  function renderPickerTypes() {
    picker.types.textContent = "";
    meleeTypes().forEach(function (t) {
      var b = el("button", "chip", t.name);
      b.type = "button";
      b.setAttribute("aria-pressed", String(picker.type === t.slug));
      b.addEventListener("click", function () {
        if (picker.type === t.slug) return;
        picker.type = t.slug;
        picker.limit = PICK_PAGE;
        renderPickerTypes();
        showPickerType();
      });
      picker.types.appendChild(b);
    });
  }

  function showPickerType() {
    var slug = picker.type;
    picker.list.textContent = "";
    picker.count.textContent = "Loading…";
    loadType(slug).then(function (d) {
      if (picker.type !== slug) return;
      picker.doc = d;
      var keep = { r: picker.rarity.value, e: picker.elem.value };
      picker.rarity.length = 1;
      picker.elem.length = 1;
      var rs = {}, es = {};
      d.weapons.forEach(function (w) {
        rs[UI.field(d, w, "rarity")] = 1;
        if (UI.field(d, w, "element")) es[UI.field(d, w, "element")] = 1;
        if (UI.field(d, w, "status")) es[UI.field(d, w, "status")] = 1;
      });
      Object.keys(rs).map(Number).sort(function (a, b) { return a - b; }).forEach(function (r) { picker.rarity.add(new Option(String(r), String(r))); });
      picker.elem.add(new Option("None", "none"));
      Object.keys(es).sort().forEach(function (k) { picker.elem.add(new Option(k, k)); });
      [[picker.rarity, keep.r], [picker.elem, keep.e]].forEach(function (p) {
        if (Array.prototype.some.call(p[0].options, function (o) { return o.value === p[1]; })) p[0].value = p[1];
      });
      renderPickerList();
    }).catch(function () { picker.count.textContent = "The weapon list could not be loaded."; });
  }

  function renderPickerList() {
    var d = picker.doc;
    if (!d) return;
    var f = function (w, n) { return UI.field(d, w, n); };
    var q = picker.q.value.trim().toLowerCase(), r = picker.rarity.value, e = picker.elem.value, s = picker.sort.value;
    var rows = d.weapons.filter(function (w) {
      if (q && String(f(w, "id")) !== q && f(w, "name").toLowerCase().indexOf(q) < 0) return false;
      if (r && String(f(w, "rarity")) !== r) return false;
      if (e === "none" && (f(w, "element") || f(w, "status"))) return false;
      if (e && e !== "none" && f(w, "element") !== e && f(w, "status") !== e) return false;
      return true;
    });
    if (s) {
      rows.sort(function (a, b) {
        if (s === "name") return f(a, "name").localeCompare(f(b, "name"));
        return (f(b, s) - f(a, s)) || (f(a, "id") - f(b, "id"));
      });
    }
    var list = picker.list;
    list.textContent = "";
    var current = weapon && doc === d ? f(weapon, "id") : null;
    rows.slice(0, picker.limit).forEach(function (w) {
      var li = list.appendChild(el("li"));
      var b = li.appendChild(el("button", "dmg-pick-row" + (f(w, "id") === current ? " is-current" : "")));
      b.type = "button";
      var ic = weaponIcon(d, w, "gi-small");
      var nm = b.appendChild(el("span", "dmg-pick-name"));
      if (ic) nm.appendChild(ic);
      nm.appendChild(el("span", null, f(w, "name")));
      b.appendChild(el("span", "dmg-pick-rar", "R" + f(w, "rarity")));
      b.appendChild(el("span", "dmg-pick-atk", f(w, "shown") + " atk"));
      var a = f(w, "affinity");
      b.appendChild(el("span", "dmg-pick-aff", (a > 0 ? "+" : "") + a + "%"));
      b.appendChild(el("span", "dmg-pick-elem", [UI.elemText(d, w, "element"), UI.elemText(d, w, "status")].filter(Boolean).join(", ") || "—"));
      b.appendChild(el("span", "dmg-pick-sharp")).appendChild(UI.sharpBar(index, d.bars[f(w, "sharpness")]));
      b.addEventListener("click", function () {
        useWeapon(d.type, f(w, "id")).then(function () { picker.modal.close(); });
      });
    });
    picker.count.textContent = rows.length ? Math.min(rows.length, picker.limit) + " of " + rows.length + " " + d.name + (rows.length === 1 ? " weapon" : " weapons") : "No weapon matches.";
    picker.more.hidden = rows.length <= picker.limit;
  }

  /* ---------- the address ---------- */

  function critEyeLevel() { var i = index.constants.critEye.indexOf(Number($("c-crit-eye").value)); return i >= 0 ? i + 1 : 0; }

  function syncUrl() {
    if (!ready || !doc) return;
    var u = new URL(location.href), sp = u.searchParams;
    function put(name, value) { if (value !== "" && value !== null && value !== undefined && value !== false) sp.set(name, String(value)); else sp.delete(name); }
    var w = weapon;
    sp.set("type", doc.type);
    put("w", w ? field(w, "id") : "");
    put("style", $("c-style").value !== "E" ? $("c-style").value : "");
    var dflt = w && isMelee() ? { atk: field(w, "attack"), aff: field(w, "affinity"), elem: field(w, "elementValue"), sharp: UI.topSharp(doc.bars[field(w, "sharpness")]) } : DEFAULTS;
    [["atk", "c-attack"], ["aff", "c-affinity"], ["elem", "c-element"], ["sharp", "c-sharp"]].forEach(function (p) {
      put(p[0], Number($(p[1]).value) !== Number(dflt[p[0]]) ? $(p[1]).value : "");
    });
    put("eye", critEyeLevel() || "");
    put("ceas", $("c-ceaseless").value !== "0" ? $("c-ceaseless").value : "");
    put("charge", $("c-charge").value !== "0" ? $("c-charge").value : "");
    put("tech", $("c-tech").value !== "0" ? $("c-tech").value : "");
    var mult = Number($("c-mult").value);
    put("mult", mult === index.constants.adrenaline ? "adr" : mult === index.constants.worry ? "worry" : "");
    put("demon", doc.class === 6 && $("c-demon").value !== "0" ? $("c-demon").value : "");
    put("wolf", $("c-wolf").checked ? "1" : "");
    put("fence", $("c-fencing").checked ? "1" : "");
    put("spirit", doc.class === 7 && $("c-spirit").checked ? "1" : "");
    put("flat", Number($("c-flat").value) ? $("c-flat").value : "");
    put("affx", Number($("c-aff-extra").value) ? $("c-aff-extra").value : "");
    put("eskill", Number($("c-elem-skill").value) !== DEFAULTS.eskill ? $("c-elem-skill").value : "");
    var mon = $("c-monster").value;
    put("mon", mon);
    put("part", mon && $("c-part").value !== String(defaultPart) ? $("c-part").value : "");
    put("dmg", $("c-type").value !== typeDamage() ? $("c-type").value : "");
    var zd = preset || DEFAULTS;
    put("zone", Number($("c-zone").value) !== Number(zd.zone) ? $("c-zone").value : "");
    put("ezone", Number($("c-ezone").value) !== Number(zd.ezone) ? $("c-ezone").value : "");
    history.replaceState(history.state, "", u);
  }

  /* The settings in the address (after the weapon is in); only values the controls know are taken. */
  function readSkills(p) {
    function sel(id, v) {
      if (v === null || v === undefined || v === "") return;
      var s = $(id);
      if (Array.prototype.some.call(s.options, function (o) { return o.value === v; })) s.value = v;
    }
    function numIn(id, v) { if (v !== null && v !== "" && /^-?\d{1,4}$/.test(v)) $(id).value = v; }
    sel("c-style", p.get("style"));
    numIn("c-attack", p.get("atk"));
    numIn("c-affinity", p.get("aff"));
    numIn("c-element", p.get("elem"));
    sel("c-sharp", p.get("sharp"));
    var eye = Number(p.get("eye"));
    if (eye >= 1 && eye <= index.constants.critEye.length) $("c-crit-eye").value = String(index.constants.critEye[eye - 1]);
    sel("c-ceaseless", p.get("ceas"));
    sel("c-charge", p.get("charge"));
    sel("c-tech", p.get("tech"));
    if (p.get("mult") === "adr") $("c-mult").value = String(index.constants.adrenaline);
    if (p.get("mult") === "worry") $("c-mult").value = String(index.constants.worry);
    sel("c-demon", p.get("demon"));
    if (p.get("wolf") === "1") $("c-wolf").checked = true;
    if (p.get("fence") === "1") $("c-fencing").checked = true;
    if (p.get("spirit") === "1") $("c-spirit").checked = true;
    numIn("c-flat", p.get("flat"));
    numIn("c-aff-extra", p.get("affx"));
    numIn("c-elem-skill", p.get("eskill"));
    sel("c-type", p.get("dmg"));
  }

  /* "From your set": the Set builder's Damage button (set, sk, hand, nc in the address) */
  function fromSet(p) {
    var code = p.get("set");
    if (!code || !/^[A-Za-z0-9_-]{1,2000}$/.test(code)) return;
    var box = $("dmg-from-body");
    box.textContent = "";
    $("dmg-back").href = "/set-builder.html#s=" + code;
    function names(key) { return (p.get(key) || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 40); }
    function line(label, list, cls) {
      var row = box.appendChild(el("p", "dmg-from-line" + (cls ? " " + cls : "")));
      row.appendChild(el("strong", null, label + ": "));
      row.appendChild(document.createTextNode(list));
      return row;
    }
    line("Weapon", weapon ? field(weapon, "name") : "none in the set (or not a blademaster weapon)");
    var sk = names("sk"), hand = names("hand"), nc = names("nc");
    line("Skills filled in below", sk.length ? sk.join(", ") : "none of the set's skills is one the calculator models");
    if (hand.length) line("Set by hand", hand.join(", ") + " (its level rises while you keep hitting: pick it under Skills)");
    if (nc.length) line("Not counted yet", nc.join(", ") + ": these change damage, but the calculator does not model them yet", "dmg-from-nc");
    else line("Not counted yet", "nothing: every skill of your set that changes damage is counted");
    box.appendChild(el("p", "note-text", "Change anything below to try other values; your set itself does not change."));
    $("dmg-from").hidden = false;
  }

  /* ---------- start ---------- */

  function init() {
    ["calc-legend"].forEach(function (id) {
      $(id).appendChild(window.HvMoveNames.legend());
      $(id).appendChild(window.HvMoveNames.toggle(function () { if (doc) renderCalc(); }));
    });
    var params = new URLSearchParams(location.search);
    getJson("/data/weapons/index.json").then(function (ix) {
      index = ix;
      $("wp-source").textContent = "client patch " + ix.source.patch;
      fillCalcControls();
      var mons = loadMonsters();
      return getJson("/data/equipment-icons.json").catch(function () { return null; }).then(function (data) {
        iconData = data;
        var slug = params.get("type");
        if (!index.types.some(function (t) { return t.slug === slug; })) slug = "great-sword";
        return useWeapon(slug, params.get("w"));
      }).then(function () {
        readSkills(params);
        fromSet(params);
        return mons;
      }).then(function () {
        var mon = params.get("mon");
        if (mon && Array.prototype.some.call($("c-monster").options, function (o) { return o.value === mon; })) {
          $("c-monster").value = mon;
          return pickMonster(params.get("part"));
        }
      }).then(function () {
        // typed-in hitzones over the preset
        ["zone", "ezone"].forEach(function (k) {
          var v = params.get(k);
          if (v && /^\d{1,3}$/.test(v)) $("c-" + k).value = v;
        });
        ready = true;
        renderCalc();
      });
    }).catch(function (e) {
      $("calc-summary").textContent = "The weapon data could not be loaded (" + e.message + ").";
    });

    $("calc-form").addEventListener("input", function (e) {
      if (!index || !doc) return;
      if (e.target.id === "c-monster") return;
      if (e.target.id === "c-part" || e.target.id === "c-type") applyPart(); else renderCalc();
    });
    $("c-monster").addEventListener("change", function () { pickMonster(null); });
    $("dmg-pick").addEventListener("click", function () { if (index) openPicker(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
