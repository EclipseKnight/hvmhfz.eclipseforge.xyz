/* Weapons page: weapon list per type, and a picked weapon's detail beside it (js/db-split.js: a sticky panel from
 * 1200 px, the list keeping its place; a sheet over it on a phone): its stats and sharpness, then the same sections as
 * its own page (/equipment.html; js/equipment-detail.js: Levels of an evolution weapon, Upgrade tree, Materials) and
 * the moves of its type. A weapon tapped in the tree ("Show this piece") opens in the same panel. The damage
 * calculator is its own page (/damage.html, js/damage.js); the detail's "Open in damage calculator" opens the weapon
 * there, and the old /weapons.html#calc address forwards to it.
 *
 * Data: data/weapons/index.json (types, sharpness multipliers, skill names) and one data/weapons/<type>.json per
 * weapon type, both written by dev/make-weapons-data.py from the game files.
 *
 * URL: ?type=<slug>&w=<weapon id> opens a type and a weapon; q, elem, rarity, sort, dir=desc and page (from 2) keep
 * the list's search, filters, sort and page (defaults left out; syncUrl). Back from a weapon's own page returns to the
 * same list and scroll position (js/db-split.js keepY).
 */
(function () {
  "use strict";

  var Icons = window.HvGameIcons;
  var UI = window.HvWeaponUI;
  var PAGE_SIZE = 100;

  var $ = function (id) { return document.getElementById(id); };
  var index = null;         // data/weapons/index.json
  var doc = null;           // the open type's file
  var cache = {};
  var state = { sort: "id", dir: 1, page: 0, weapon: null, style: "", rows: [] };
  var split = null;         // js/db-split.js, made in init
  var iconData = null;      // data/equipment-icons.json (null until loaded, or when it cannot be): placeholders then

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function getJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ": " + r.status);
      return r.json();
    });
  }

  /* A weapon's in-game icon, its type in its rank colour (js/game-icons.js, the same lookup as the catalog), as
     a <span class="gi">. extra: the size class (gi-small 20 px, gi-large 48 px). null when the helper is missing. */
  function weaponIcon(w, extra) {
    return Icons ? Icons.equipmentIcon(iconData, { id: field(w, "id"), kind: isMelee() ? "melee" : "ranged" }, extra) : null;
  }

  function field(w, name) { return w[doc.fields.indexOf(name)]; }

  function isMelee() { return doc && doc.kind === "melee"; }
  function hasElement() { return doc && (doc.kind === "melee" || doc.kind === "bow"); }

  function sharpBar(ends, big) { return UI.sharpBar(index, ends, big); }

  /* ---------- list ---------- */

  function columns() {
    var base = [
      { key: "name", label: "Name" }, { key: "rarity", label: "Rarity", num: true },
      { key: "shown", label: "Attack", num: true, title: "As the game shows it (true attack × the type's factor)" },
      { key: "attack", label: "True", num: true, title: "True attack: what the damage formula uses", split: true },
      { key: "affinity", label: "Affinity", num: true }
    ];
    if (doc.kind === "melee") {
      base.push({ key: "element", label: "Element" }, { key: "status", label: "Status" },
        { key: "slots", label: "Slots", num: true, split: true }, { key: "sharpness", label: "Sharpness", nosort: true });
      if (doc.class === 8 || doc.class === 9 || doc.class === 12) {
        base.push({ key: "special", label: { 8: "Notes", 9: "Shelling", 12: "Phial" }[doc.class], split: true });
      }
    } else if (doc.kind === "bow") {
      base.push({ key: "element", label: "Element" },
        { key: "slots", label: "Slots", num: true, split: true }, { key: "charge", label: "Charge levels", split: true },
        { key: "arcShot", label: "Arc shot" });
    } else {
      base.push({ key: "slots", label: "Slots", num: true }, { key: "recoil", label: "Recoil", num: true },
        { key: "reload", label: "Reload", num: true });
    }
    return base;
  }

  function elemText(w, kind) { return UI.elemText(doc, w, kind); }

  // split: a column hidden while the detail is open beside the list (css .db-split-hide), so the list still fits
  function colClass(c) { return [c.num ? "num" : "", c.split ? "db-split-hide" : ""].filter(Boolean).join(" "); }

  function sortValue(w, key) {
    if (key === "element" || key === "status") return field(w, key) ? field(w, key) + String(1000 + field(w, key + "Value")) : "";
    return field(w, key);
  }

  function renderHead() {
    var tr = el("tr");
    columns().forEach(function (c) {
      var th = el("th", colClass(c));
      th.scope = "col";
      if (c.nosort) { th.textContent = c.label; tr.appendChild(th); return; }
      var b = el("button", "wp-sort", c.label);
      b.type = "button";
      if (c.title) b.title = c.title;
      b.addEventListener("click", function () {
        state.dir = state.sort === c.key ? -state.dir : (c.num ? -1 : 1);
        state.sort = c.key;
        state.page = 0;
        renderList();
      });
      th.setAttribute("aria-sort", state.sort === c.key ? (state.dir > 0 ? "ascending" : "descending") : "none");
      th.appendChild(b);
      tr.appendChild(th);
    });
    var head = $("wp-head");
    head.textContent = "";
    head.appendChild(tr);
  }

  function filtered() {
    var q = $("wp-search").value.trim().toLowerCase();
    var elem = $("wp-elem").value, rarity = $("wp-rarity").value;
    var rows = doc.weapons.filter(function (w) {
      if (q && String(field(w, "id")) !== q && field(w, "name").toLowerCase().indexOf(q) < 0) return false;
      if (rarity && String(field(w, "rarity")) !== rarity) return false;
      if (elem === "none" && (field(w, "element") || field(w, "status"))) return false;
      if (elem && elem !== "none" && field(w, "element") !== elem && field(w, "status") !== elem) return false;
      return true;
    });
    var key = state.sort, dir = state.dir;
    rows.sort(function (a, b) {
      var x = sortValue(a, key), y = sortValue(b, key);
      if (x === y) return field(a, "id") - field(b, "id");
      if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
      if (x === "") return 1;
      if (y === "") return -1;
      return String(x).localeCompare(String(y)) * dir;
    });
    return rows;
  }

  function renderList() {
    renderHead();
    var rows = state.rows = filtered();
    var pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages - 1);
    var body = $("wp-body");
    body.textContent = "";
    var cols = columns();
    if (!rows.length) {
      var tr0 = el("tr", "no-results"), td0 = el("td", "", "No weapon matches.");
      td0.colSpan = cols.length;
      tr0.appendChild(td0);
      body.appendChild(tr0);
    }
    rows.slice(state.page * PAGE_SIZE, (state.page + 1) * PAGE_SIZE).forEach(function (w) {
      var tr = el("tr");
      tr.dataset.id = String(field(w, "id"));
      if (state.weapon && field(state.weapon, "id") === field(w, "id")) tr.className = "is-picked";
      cols.forEach(function (c) {
        var td = el("td", colClass(c));
        if (c.key === "name") {
          // the model's picture (js/models.js; a tap opens it in 3D), then the icon, the name and the id
          var cell = td;
          if (window.HvModels) {
            var box = td.appendChild(el("div", "wp-name"));
            box.appendChild(window.HvModels.picture(isMelee() ? "melee" : "ranged", field(w, "id"), { name: field(w, "name") }));
            cell = box.appendChild(el("span", "wp-name-text"));
          }
          var ic = weaponIcon(w, "gi-small");
          if (ic) cell.appendChild(ic);
          var b = el("button", "wp-pick", field(w, "name"));
          b.type = "button";
          b.addEventListener("click", function () { pick(w, b); });
          cell.appendChild(b);
          cell.appendChild(el("span", "wp-id", "#" + field(w, "id")));
        } else if (c.key === "sharpness") {
          td.appendChild(sharpBar(doc.bars[field(w, "sharpness")]));
        } else if (c.key === "element" || c.key === "status") {
          td.textContent = elemText(w, c.key);
        } else if (c.key === "affinity") {
          var a = field(w, "affinity");
          td.textContent = a ? (a > 0 ? "+" : "") + a + "%" : "0%";
        } else {
          td.textContent = field(w, c.key);
        }
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    $("wp-results").textContent = rows.length === doc.weapons.length ? "" : rows.length + " of " + doc.weapons.length;
    $("wp-pager").hidden = pages < 2;
    $("wp-page-note").textContent = "Page " + (state.page + 1) + " of " + pages;
    $("wp-prev").disabled = state.page === 0;
    $("wp-next").disabled = state.page >= pages - 1;
    syncUrl();
  }

  /* The URL mirrors the open type, weapon and the list's search, filters, sort and page (defaults left out),
     so a reload or a shared link shows the same list. Replaces the entry; no history is added. */
  function syncUrl() {
    if (!doc) return;
    // real(): with a weapon open the address bar shows its share page, which previews as that weapon (js/share.js)
    var u = new URL(window.HvShare ? window.HvShare.real() : location.href, location.origin), sp = u.searchParams;
    function put(name, value) { if (value) sp.set(name, value); else sp.delete(name); }
    sp.set("type", doc.type);
    put("w", state.weapon ? String(field(state.weapon, "id")) : "");
    put("q", $("wp-search").value.trim());
    put("elem", $("wp-elem").value);
    put("rarity", $("wp-rarity").value);
    put("sort", state.sort !== "id" || state.dir < 0 ? state.sort : "");
    put("dir", state.dir < 0 ? "desc" : "");
    put("page", state.page > 0 ? String(state.page + 1) : "");
    if (window.HvShare) window.HvShare.write(u, "weapon", state.weapon ? doc.type + "-" + field(state.weapon, "id") : "", ["type", "w"]);
    else history.replaceState(history.state, "", u);
  }

  /* The list state from the URL (after the type's filters are filled): only values that exist are taken. */
  function applyUrlState(params) {
    var q = (params.get("q") || "").trim();
    if (q) $("wp-search").value = q;
    ["elem", "rarity"].forEach(function (name) {
      var sel = $("wp-" + name), v = params.get(name);
      if (v && Array.prototype.some.call(sel.options, function (o) { return o.value === v; })) sel.value = v;
    });
    var col = columns().filter(function (c) { return c.key === params.get("sort") && !c.nosort; })[0];
    if (col) state.sort = col.key;
    if (params.get("dir") === "desc") state.dir = -1;
    if (/^[1-9]\d{0,4}$/.test(params.get("page") || "")) state.page = Number(params.get("page")) - 1;
  }

  function fillFilters() {
    var elemSel = $("wp-elem"), rar = $("wp-rarity");
    $("wp-elem-wrap").hidden = !hasElement();
    elemSel.length = 1;
    rar.length = 1;
    if (hasElement()) {
      var seen = {};
      doc.weapons.forEach(function (w) {
        if (field(w, "element")) seen[field(w, "element")] = 1;
        if (field(w, "status")) seen[field(w, "status")] = 2;
      });
      elemSel.add(new Option("None", "none"));
      Object.keys(seen).sort().forEach(function (k) { elemSel.add(new Option(k, k)); });
    }
    var rs = {};
    doc.weapons.forEach(function (w) { rs[field(w, "rarity")] = 1; });
    Object.keys(rs).map(Number).sort(function (a, b) { return a - b; }).forEach(function (r) { rar.add(new Option(String(r), String(r))); });
  }

  /* ---------- detail ---------- */

  function styleText(s) { return s || "?"; }

  var openFolds = {};

  function mvText(m) { return m.mv.join(" + ") + (m.repeats ? " (repeats)" : ""); }

  function bonusOf(kind, id) { return doc.mvBonus[kind + ":" + id] || null; }

  // the Moves section's parts, made with the detail (renderMoves and renderStyleChips fill them)
  var movesUi = null;

  function renderMoves() {
    if (!movesUi) return;
    var body = movesUi.body;
    body.textContent = "";
    var style = state.style;
    UI.moveRows(doc, body, doc.moves.filter(function (m) { return !style || !m.styles || m.styles.indexOf(style) >= 0; }), function (m) {
      var tr = el("tr");
      tr.appendChild(UI.moveCell(doc, m));
      tr.appendChild(el("td", "", styleText(m.styles)));
      tr.appendChild(el("td", "num", String(m.mv.length)));
      tr.appendChild(el("td", "", mvText(m)));
      var es = [];
      if (m.element) es.push(m.element + (m.elementValue ? " " + m.elementValue : ""));
      if (m.status) es.push(m.status);
      tr.appendChild(el("td", "", es.join(", ")));
      tr.appendChild(el("td", "num", m.ko ? String(m.ko) : ""));
      var bon = m.chain.map(function (id) { return bonusOf(m.kind, id); }).filter(Boolean);
      tr.appendChild(el("td", "", bon.length ? bon.map(function (b) { return "+" + b[0] + " / +" + b[1]; }).join(", ") : ""));
      return tr;
    }, movesUi.legend, openFolds);
  }

  function renderStyleChips() {
    if (!movesUi) return;
    var box = movesUi.styles;
    box.textContent = "";
    [["", "All styles"], ["E", "Earth"], ["H", "Heaven"], ["S", "Storm"], ["X", "Extreme"]].forEach(function (s) {
      var b = el("button", "chip", s[1]);
      b.type = "button";
      b.setAttribute("aria-pressed", String(state.style === s[0]));
      b.addEventListener("click", function () {
        state.style = s[0];
        renderStyleChips();
        renderMoves();
        calcLink();
      });
      box.appendChild(b);
    });
  }

  // The Moves section: every attack record of the type, by style (js/move-names.js names and badges)
  function buildMoves(sec) {
    var about = sec.appendChild(el("details", "wp-about"));
    about.appendChild(el("summary", null, "About this table"));
    about.appendChild(el("p", "wp-help", "Every attack record this weapon type uses, from the client's mhfsdt.bin: motion value (MV) per hit, element or status of the move, KO (stun) and the extra MV with Charge Attack Up. Styles: E Earth, H Heaven, S Storm, X Extreme; X is read from the game's action table, E/H/S from its code (an upper bound), blank when not known. Each move shows its name first and its record id small (\"k0 #165\", what a balance change edits); tap a move for what it is, its input and where the name comes from. Names come from the community's move lists (Wycademy, the Japanese MHF-Z wiki) matched by motion values and checked against the game's own data. Under each move: how you use it (own input, a combo from another move, a charge or state, part of another move, not used, or not identified) and how sure that is. Later hits of a move sit under it behind \"+N later hits\"; the moves the game never uses are left out unless \"Show unused and unknown moves\" is on."));
    var legend = sec.appendChild(el("div"));
    legend.id = "wp-moves-legend";
    legend.appendChild(window.HvMoveNames.legend());
    legend.appendChild(window.HvMoveNames.toggle(function () { if (doc) renderMoves(); }));
    var styles = sec.appendChild(el("div", "chips"));
    styles.id = "wp-styles";
    styles.setAttribute("role", "group");
    styles.setAttribute("aria-label", "Style");
    var wrap = sec.appendChild(el("div", "table-wrap"));
    var table = wrap.appendChild(el("table", "data-table wp-moves"));
    table.setAttribute("data-nosort", "");
    var tr = table.appendChild(el("thead")).appendChild(el("tr"));
    [["Move"], ["Styles"], ["Hits", "num"], ["MV per hit"], ["Element / status"], ["KO", "num"], ["Charge Attack Up"]].forEach(function (h) {
      tr.appendChild(el("th", h[1] || "", h[0]));
    });
    var body = table.appendChild(el("tbody"));
    body.id = "wp-moves-body";
    movesUi = { legend: legend, styles: styles, body: body };
    renderStyleChips();
    renderMoves();
  }

  function stat(dl, label, value) {
    if (value === "" || value === null || value === undefined) return;
    var d = el("div", "wp-stat");
    d.appendChild(el("dt", "", label));
    d.appendChild(el("dd", "", String(value)));
    dl.appendChild(d);
  }

  // The Stats section: the list's numbers and the sharpness bar drawn big
  function buildStats(sec) {
    var w = state.weapon;
    var dl = sec.appendChild(el("dl", "wp-stats"));
    dl.id = "wp-stats";
    stat(dl, "Rarity", field(w, "rarity"));
    stat(dl, "Attack", field(w, "shown") + " (true " + field(w, "attack") + ")");
    stat(dl, "Affinity", field(w, "affinity") + "%");
    stat(dl, "Slots", field(w, "slots"));
    if (field(w, "defense")) stat(dl, "Defence", (field(w, "defense") > 0 ? "+" : "") + field(w, "defense"));
    if (isMelee()) {
      stat(dl, "Element", elemText(w, "element"));
      stat(dl, "Status", elemText(w, "status"));
      stat(dl, { 8: "Notes", 9: "Shelling", 12: "Phial" }[doc.class] || "", field(w, "special"));
      var ends = doc.bars[field(w, "sharpness")];
      var bar = sec.appendChild(el("div"));
      bar.id = "wp-detail-bar";
      bar.appendChild(el("h4", "eq-sub", "Sharpness"));
      bar.appendChild(sharpBar(ends, true));
      bar.appendChild(el("p", "wp-help", "Bar row " + field(w, "sharpness") + ", gauge 0-400. Top colour: " + index.colours[UI.topSharp(ends)] + "."));
    } else if (doc.kind === "bow") {
      stat(dl, "Element", elemText(w, "element"));
      stat(dl, "Charge levels", field(w, "charge"));
      stat(dl, "Arc shot", field(w, "arcShot"));
    } else {
      stat(dl, "Recoil stat", field(w, "recoil"));
      stat(dl, "Reload stat", field(w, "reload"));
    }
  }

  // "Open in damage calculator": the weapon, and the style picked in the moves
  function calcLink() {
    var w = state.weapon, a = $("wp-to-calc");
    a.hidden = !w || !isMelee();
    if (w) a.href = "/damage.html?type=" + doc.type + "&w=" + field(w, "id") + (state.style ? "&style=" + state.style : "");
  }

  function renderDetail(fromTree) {
    var w = state.weapon;
    calcLink();
    // Back to the Items page's melee or ranged section, searched by the id the API uses there: the game id as
    // 4 hex digits, byte-swapped (6635 = 0x19EB -> "EB19"; js/catalog.js gameId does the reverse).
    var hex = function (n) { return ("0" + n.toString(16).toUpperCase()).slice(-2); };
    var wid = field(w, "id"), slot = doc.kind === "melee" ? "melee" : "ranged";
    var toCatalog = $("wp-to-catalog");
    toCatalog.hidden = false;
    toCatalog.href = "/items.html?slot=" + slot + "&q=" + hex(wid & 255) + hex(wid >> 8);
    $("wp-full").href = "/equipment.html?slot=" + slot + "&id=" + wid;
    $("wp-detail-type").textContent = doc.name + " · rarity " + field(w, "rarity") + " · id " + wid;
    var head = $("wp-detail-h");
    head.textContent = field(w, "name");
    var big = weaponIcon(w, "gi-large");
    if (big) head.insertBefore(big, head.firstChild);
    var body = $("wp-detail-body");
    body.textContent = "";
    // the model's big picture, "View in 3D" and "Open on the models site" (js/models.js)
    if (window.HvModels) body.appendChild(window.HvModels.figure(slot, wid, field(w, "name")));
    movesUi = null;
    var spot = fromTree ? fromTree.getBoundingClientRect().top : null;
    var done = window.HvEquipDetail.render(body, { slot: slot, id: wid, mode: "panel", stats: buildStats,
      extra: [{ key: "moves", title: "Moves", note: doc.name, build: buildMoves }], onOpen: openFromTree });
    return { spot: spot, done: done };
  }

  // "Show this piece" in the tree: the weapon in this panel (its type's list when it is another type)
  function openFromTree(id, from) {
    var slot = doc.kind === "melee" ? "melee" : "ranged";
    window.HvLevels.weapon(slot, id).then(function (x) {
      if (!x) { location.href = "/equipment.html?slot=" + slot + "&id=" + id; return; }
      if (x.type !== doc.type) { openType(x.type, id); return; }
      var w = doc.weapons.filter(function (r) { return field(r, "id") === id; })[0];
      if (w) pick(w, null, from);
    });
  }

  function markPicked() {
    var id = state.weapon ? String(field(state.weapon, "id")) : "";
    Array.prototype.forEach.call($("wp-body").rows, function (tr) { tr.classList.toggle("is-picked", tr.dataset.id === id); });
  }

  /* ---------- picking ---------- */

  /* Opens weapon w beside the list (or in the sheet); null closes it. anchor: the name button of the list row it was picked from (kept in
     place on the screen); fromTree: the piece tapped in the open tree (the new weapon's place in the tree is put
     there). The list itself never moves. */
  function pick(w, anchor, fromTree) {
    state.weapon = w;
    if (!w) { split.hide(); markPicked(); syncUrl(); return; }
    var r = renderDetail(fromTree);
    split.show(fromTree ? null : anchor, field(w, "name"));
    if (r.spot !== null) {
      r.done.then(function () {
        var sc = split.scroller(), here = sc && sc.querySelector(".eq-n-card.is-here");
        if (here) sc.scrollTop += here.getBoundingClientRect().top - r.spot;
      });
    }
    markPicked();
    syncUrl();
  }

  function renderTypeChips() {
    var box = $("wp-types");
    box.textContent = "";
    index.types.forEach(function (t) {
      var b = el("button", "chip", t.name);
      b.type = "button";
      b.setAttribute("aria-pressed", String(doc && doc.type === t.slug));
      b.addEventListener("click", function () { openType(t.slug, null); });
      box.appendChild(b);
    });
  }

  function openType(slug, weaponId, urlState) {
    var t = index.types.filter(function (x) { return x.slug === slug; })[0] || index.types[0];
    var p = cache[t.slug] ? Promise.resolve(cache[t.slug]) : getJson("/data/weapons/" + t.slug + ".json");
    return p.then(function (d) {
      cache[t.slug] = doc = d;
      state.page = 0;
      state.sort = "id";
      state.dir = 1;
      state.style = "";
      renderTypeChips();
      fillFilters();
      $("wp-count").textContent = d.weapons.length.toLocaleString("en-US") + " weapons · " + d.moves.length + " attack records";
      if (urlState) applyUrlState(urlState);
      var w = null;
      if (weaponId !== null && weaponId !== undefined) {
        w = d.weapons.filter(function (x) { return String(field(x, "id")) === String(weaponId); })[0] || null;
      }
      state.weapon = w;
      renderList(); // also writes ?type=&w= and the list state to the URL (syncUrl)
      pick(w, null);
    });
  }

  var restored = false, backY = null;   // backY: the list position to go back to (js/db-split.js keepY)

  function init() {
    // the menu's old Damage calculator link (/weapons.html#calc) and bookmarks of it: the calculator's own page
    if (location.hash === "#calc") {
      var q = new URLSearchParams(location.search), to = new URLSearchParams();
      if (q.get("type")) to.set("type", q.get("type"));
      if (q.get("w")) to.set("w", q.get("w"));
      location.replace("/damage.html" + (to.toString() ? "?" + to.toString() : ""));
      return;
    }
    split = window.HvDbSplit.create({ split: $("wp-split"), detail: $("wp-detail"), onClose: function () {
      state.weapon = null;
      markPicked();
      syncUrl();
    }, onSync: function () { syncUrl(); } });
    backY = window.HvDbSplit.keepY();
    getJson("/data/weapons/index.json").then(function (ix) {
      index = ix;
      $("wp-source").textContent = "client patch " + ix.source.patch + ", " + ix.source.zip;
      var params = new URLSearchParams(location.search);
      // The icon data first, so the first list already has its icons; without it the placeholder shows.
      return getJson("/data/equipment-icons.json").catch(function () { return null; }).then(function (data) {
        iconData = data;
        return openType(params.get("type") || "great-sword", params.get("w"), params);
      }).then(function () {
        // Back from a weapon's own page: the list where it was (the browser cannot restore it: the rows come later)
        if (!restored) window.HvDbSplit.restoreY(backY);
        restored = true;
      });
    }).catch(function (e) {
      $("wp-body").innerHTML = "";
      var tr = el("tr", "no-results"), td = el("td", "", "The weapon data could not be loaded (" + e.message + ").");
      td.colSpan = 9;
      tr.appendChild(td);
      $("wp-body").appendChild(tr);
    });

    var redraw = function () { state.page = 0; renderList(); };
    $("wp-search").addEventListener("input", redraw);
    $("wp-elem").addEventListener("change", redraw);
    $("wp-rarity").addEventListener("change", redraw);
    $("wp-prev").addEventListener("click", function () { state.page--; renderList(); });
    $("wp-next").addEventListener("click", function () { state.page++; renderList(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
