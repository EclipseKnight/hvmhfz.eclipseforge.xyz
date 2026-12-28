/* Armour page (armor.html): every armour piece of a slot (or all five) in a sortable, searchable, paged table with
   its stats; a picked piece opens beside the list (js/db-split.js: a sticky panel from 1200 px, the list keeping its
   place and its main columns; a sheet over it on a phone) with its stats, levels, upgrade tree and materials
   (js/equipment-detail.js, the same sections as its own page /equipment.html?slot=&id=). A piece tapped in the tree
   ("Show this piece") opens in the same panel, the tree kept where it was. Back from a piece's own page returns to the
   same list, filters and scroll position (js/db-split.js keepY).

   Data: data/armor/<slot>.json and data/armor/rules.json (the Set builder's, dev/make-armor-data.py), defence and
   slots by level from js/armor-rules.js (the game's growth tables), the smithy's rank from js/armor-rank.js,
   data/levels/index.json (dev/make-levels-data.py: the HR bands, the client patch) and the level-up materials
   (js/equipment-levels.js). Icons: js/game-icons.js (data/equipment-icons.json).

   URL: ?slot=head|chest|arms|waist|legs|all, q, rarity, rank (hr1-hr7, g, z, none), skill (tree id), kind
   (blademaster, gunner), all=1 (every piece, not only those players can get), sort, dir=desc, page (from 2) and
   a=<id> (a=<slot>-<id> in the all-slots list): the open piece. Defaults are left out (syncUrl, replaceState). */
(function () {
  "use strict";

  var L = window.HvLevels, Rank = window.ArmorRank, Icons = window.HvGameIcons;
  var SLOTS = [["head", "Head"], ["chest", "Chest"], ["arms", "Arms"], ["waist", "Waist"], ["legs", "Legs"], ["all", "All"]];
  var SLOT_NAME = { head: "Head", chest: "Chest", arms: "Arms", waist: "Waist", legs: "Legs" };
  var PAGE_SIZE = 100;
  var RES_SHORT = ["Fire", "Water", "Thunder", "Dragon", "Ice"];

  var $ = function (id) { return document.getElementById(id); };
  var R = null, index = null, iconData = null;
  var state = { slot: "head", sort: "id", dir: 1, page: 0, open: null, rows: [], all: [] };
  var loadSeq = 0;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function num(n) { return Number(n).toLocaleString("en-US"); }
  function signed(n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n); }

  /* ---------- rows ---------- */

  function bandOf(p, c) {
    if (!c) return "none";
    if (p.limitKind & 2) return "z";
    return c[0] === "gr" ? "g" : "hr" + c[2];
  }

  /* The list's short rank: the lowest HR of the piece's band ("HR31") or its GR ("GR1", "GR200"), a GSR gate after
     it; the full band and how the smithy lists it go in the cell's tooltip (ArmorRank.title). */
  function rankShort(c) {
    if (!c) return "None";
    var bands = (index && index.bands) || [], g = Rank && Rank.gsrOf(c);
    var t = c[0] === "gr" ? "GR" + c[1] : "HR" + (c[2] > 1 && bands[c[2] - 2] ? bands[c[2] - 2][0] + 1 : c[2] === 1 ? 1 : "?" + c[2]);
    if (!g) return t;
    return c[0] === "hr" && c[2] === 1 ? "GSR" + g.level : t + " GSR" + g.level;
  }

  function rowOf(slot, p) {
    var lv = L.levels(R, p), top = lv[lv.length - 1];
    var c = Rank ? Rank.pieceCraft(p.craft, p.rarity, p.limitKind) : p.craft;
    var pts = {};
    (p.skills || []).forEach(function (s) { pts[s[0]] = (pts[s[0]] || 0) + s[1]; });
    return {
      slot: slot, id: p.id, name: p.name, lname: p.name.toLowerCase(), rarity: p.rarity, piece: p,
      band: bandOf(p, c), rankText: L.rankText(p, index && index.bands), rankOrder: Rank ? Rank.order(c) : 0,
      rankShort: Rank ? rankShort(c) : L.rankText(p, index && index.bands),
      rankTitle: Rank ? Rank.title(c, index && index.bands, null) : "",
      def1: lv[0].defence, defMax: top.defence, maxLevel: Math.max(1, p.maxLevel), slots1: lv[0].slots, slotsMax: top.slots,
      res: p.res, pts: pts, flags: p.flags, kind: L.kindText(p.flags), obtainable: p.obtainable ? 1 : 0
    };
  }

  function loadSlot(slot) {
    return L.armourSlot(slot).then(function (a) {
      return Object.keys(a.byId).map(function (id) { return rowOf(slot, a.piece(Number(id))); })
        .sort(function (x, y) { return x.id - y.id; });
    });
  }

  /* ---------- the table ---------- */

  /* Every column at 1280 px without a sideways scroll; on a phone (css/armor-db.css, under 720 px) only the "phone"
     ones: name, defence at the top level, slots and skill points (the rest is in the piece's detail). */
  function columns() {
    var c = [{ key: "name", label: "Name", phone: true }];
    if (state.slot === "all") c.push({ key: "slot", label: "Slot" });
    c.push({ key: "rarity", label: "Rar", num: true, title: "Rarity" },
      { key: "rankOrder", label: "Rank", title: "Where the smithy lists it: the lowest HR of its band, or its GR (the full band in each cell's tooltip)" },
      { key: "def1", label: "Def Lv1", num: true, title: "Defence at level 1" },
      { key: "defMax", label: "Def max", num: true, title: "Defence at the top level", phone: true },
      { key: "maxLevel", label: "Max Lv", num: true, title: "Top level" },
      { key: "slotsMax", label: "Slots", num: true, title: "Decoration slots at Lv1 → at the top level", phone: true });
    RES_SHORT.forEach(function (n, i) { c.push({ key: "res" + i, label: n, num: true, title: n + " resistance" }); });
    c.push({ key: "skill", label: "Skill points", nosort: !$("ar-skill").value, title: "Sorts by the chosen skill's points", phone: true },
      { key: "kind", label: "Worn by" }, { key: "obtainable", label: "Players can get it" });
    return c;
  }

  // beside an open piece (from 1200 px) the list keeps the phone columns plus slot, rarity and rank
  var SPLIT_KEEP = { slot: 1, rarity: 1, rankOrder: 1 };
  function colClass(c, base) {
    var out = (base || "").split(" ").filter(Boolean);
    [c.num ? "num" : "", c.phone ? "" : "ar-wide", c.phone || SPLIT_KEEP[c.key] ? "" : "db-split-hide"].forEach(function (k) { if (k && out.indexOf(k) < 0) out.push(k); });
    return out.join(" ");
  }

  function sortValue(r, key) {
    if (key.indexOf("res") === 0) return r.res[Number(key.slice(3))];
    if (key === "skill") return r.pts[$("ar-skill").value] || 0;
    if (key === "name") return r.lname;
    return r[key];
  }

  function renderHead() {
    var tr = el("tr");
    columns().forEach(function (c) {
      var th = el("th", colClass(c));
      th.scope = "col";
      if (c.nosort) { th.textContent = c.label; if (c.title) th.title = c.title; tr.appendChild(th); return; }
      var b = el("button", "wp-sort", c.label);
      b.type = "button";
      if (c.title) b.title = c.title;
      b.addEventListener("click", function () {
        state.dir = state.sort === c.key ? -state.dir : (c.num || c.key === "skill" ? -1 : 1);
        state.sort = c.key;
        state.page = 0;
        renderList();
      });
      th.setAttribute("aria-sort", state.sort === c.key ? (state.dir > 0 ? "ascending" : "descending") : "none");
      th.appendChild(b);
      tr.appendChild(th);
    });
    var head = $("ar-head");
    head.textContent = "";
    head.appendChild(tr);
  }

  function filtered() {
    var q = $("ar-search").value.trim().toLowerCase();
    var rarity = $("ar-rarity").value, rank = $("ar-rank").value, skill = $("ar-skill").value, kind = $("ar-kind").value;
    var only = $("ar-only").checked;
    var rows = state.all.filter(function (r) {
      if (q && String(r.id) !== q && r.lname.indexOf(q) < 0) return false;
      if (rarity && String(r.rarity) !== rarity) return false;
      if (rank && r.band !== rank) return false;
      if (skill && !((r.pts[skill] || 0) > 0)) return false;
      if (kind && !R.kindFits(r.flags, kind)) return false;
      if (only && !r.obtainable) return false;
      return true;
    });
    var key = state.sort, dir = state.dir;
    rows.sort(function (a, b) {
      var x = sortValue(a, key), y = sortValue(b, key);
      if (x === y) return a.slot === b.slot ? a.id - b.id : a.slot < b.slot ? -1 : 1;
      if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
      return String(x).localeCompare(String(y)) * dir;
    });
    return rows;
  }

  function skillCell(r) {
    var td = el("td", "ar-skills"), chosen = Number($("ar-skill").value);
    (r.piece.skills || []).forEach(function (s, i) {
      if (i) td.appendChild(document.createTextNode(", "));
      var t = el("span", s[0] === chosen ? "ar-hit" : (s[1] < 0 ? "ar-neg" : ""), treeName(s[0]) + " " + signed(s[1]));
      td.appendChild(t);
    });
    return td;
  }

  var treeNames = {};
  function treeName(id) { return treeNames[id] || "Tree " + id; }

  function openKey(r) { return state.slot === "all" ? r.slot + "-" + r.id : String(r.id); }

  function renderList() {
    renderHead();
    var rows = state.rows = filtered();
    var pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages - 1);
    var body = $("ar-body");
    body.textContent = "";
    var cols = columns();
    if (!rows.length) {
      var tr0 = el("tr", "no-results"), td0 = el("td", "", "No armour piece matches.");
      td0.colSpan = cols.length;
      tr0.appendChild(td0);
      body.appendChild(tr0);
    }
    rows.slice(state.page * PAGE_SIZE, (state.page + 1) * PAGE_SIZE).forEach(function (r) {
      var tr = el("tr");
      tr.dataset.key = r.slot + "-" + r.id;
      if (state.open && state.open.slot === r.slot && state.open.id === r.id) tr.className = "is-picked";
      cols.forEach(function (c) {
        var td;
        if (c.key === "name") {
          td = el("td");
          var cell = td.appendChild(el("div", "ar-name"));
          // the model's picture (js/models.js): a tap opens it in 3D
          if (window.HvModels) cell.appendChild(window.HvModels.picture(r.slot, r.id, { name: r.name }));
          if (Icons) cell.appendChild(Icons.equipmentIcon(iconData, { id: r.id, slot: r.slot }, "gi-small"));
          var b = el("button", "wp-pick", r.name);
          b.type = "button";
          b.addEventListener("click", function () { openPiece(r, b); });
          cell.appendChild(b);
          var a = el("a", "wp-id ar-open", "#" + r.id);
          a.href = "/equipment.html?slot=" + r.slot + "&id=" + r.id;
          a.title = "Its page: upgrade tree and materials";
          // the slot on a phone, where the All list hides its Slot column
          if (state.slot === "all") a.appendChild(el("span", "ar-slot-inline", " · " + SLOT_NAME[r.slot]));
          cell.appendChild(a);
        } else if (c.key === "slot") {
          td = el("td", null, SLOT_NAME[r.slot]);
        } else if (c.key === "rankOrder") {
          td = el("td", "ar-rank", r.rankShort);
          td.title = r.rankTitle || r.rankText;
        } else if (c.key === "slotsMax") {
          td = el("td", "num", r.slots1 === r.slotsMax ? String(r.slotsMax) : r.slots1 + "→" + r.slotsMax);
        } else if (c.key.indexOf("res") === 0) {
          var v = r.res[Number(c.key.slice(3))];
          td = el("td", "ar-res" + (v < 0 ? " ar-neg" : ""), v ? signed(v) : "0");
        } else if (c.key === "skill") {
          td = skillCell(r);
        } else if (c.key === "obtainable") {
          td = el("td", r.obtainable ? "" : "ar-no", r.obtainable ? "Yes" : "No");
        } else if (c.num) {
          td = el("td", "num", num(r[c.key]));
        } else {
          td = el("td", null, String(r[c.key]));
        }
        td.className = colClass(c, td.className);
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    $("ar-results").textContent = rows.length === state.all.length ? "" : num(rows.length) + " of " + num(state.all.length);
    $("ar-count").textContent = num(state.all.length) + " pieces";
    $("ar-pager").hidden = pages < 2;
    $("ar-page-note").textContent = "Page " + (state.page + 1) + " of " + pages;
    $("ar-prev").disabled = state.page === 0;
    $("ar-next").disabled = state.page >= pages - 1;
    syncUrl();
  }

  /* ---------- the address ---------- */

  function syncUrl() {
    // real(): with a piece open the address bar shows its share page, which previews as that piece (js/share.js)
    var u = new URL(window.HvShare ? window.HvShare.real() : location.href, location.origin), sp = u.searchParams;
    function put(name, value) { if (value) sp.set(name, value); else sp.delete(name); }
    sp.set("slot", state.slot);
    put("q", $("ar-search").value.trim());
    ["rarity", "rank", "skill", "kind"].forEach(function (n) { put(n, $("ar-" + n).value); });
    put("all", $("ar-only").checked ? "" : "1");
    put("sort", state.sort !== "id" || state.dir < 0 ? state.sort : "");
    put("dir", state.dir < 0 ? "desc" : "");
    put("page", state.page > 0 ? String(state.page + 1) : "");
    put("a", state.open ? (state.slot === "all" ? state.open.slot + "-" + state.open.id : String(state.open.id)) : "");
    if (window.HvShare) window.HvShare.write(u, "armor", state.open ? state.open.slot + "-" + state.open.id : "", ["slot", "a"], state.slot === "all" ? "all" : "list");
    else history.replaceState(history.state, "", u);
  }

  function applyUrlState(params) {
    var q = (params.get("q") || "").trim();
    if (q) $("ar-search").value = q;
    ["rarity", "rank", "skill", "kind"].forEach(function (name) {
      var sel = $("ar-" + name), v = params.get(name);
      if (v && Array.prototype.some.call(sel.options, function (o) { return o.value === v; })) sel.value = v;
    });
    if (params.get("all") === "1") $("ar-only").checked = false;
    var col = columns().filter(function (c) { return c.key === params.get("sort") && !c.nosort; })[0];
    if (col) state.sort = col.key;
    if (params.get("dir") === "desc") state.dir = -1;
    if (/^[1-9]\d{0,4}$/.test(params.get("page") || "")) state.page = Number(params.get("page")) - 1;
  }

  /* ---------- filters ---------- */

  function fillFilters() {
    var rar = $("ar-rarity"), rank = $("ar-rank"), skill = $("ar-skill");
    var keep = { rarity: rar.value, rank: rank.value, skill: skill.value };
    rar.length = 1;
    rank.length = 1;
    skill.length = 1;
    var rs = {}, bands = {}, trees = {};
    state.all.forEach(function (r) {
      rs[r.rarity] = 1;
      bands[r.band] = 1;
      Object.keys(r.pts).forEach(function (t) { if (r.pts[t] > 0) trees[t] = 1; });
    });
    Object.keys(rs).map(Number).sort(function (a, b) { return a - b; }).forEach(function (r) { rar.add(new Option(String(r), String(r))); });
    var labels = (index && index.bands) || [];
    for (var b = 1; b <= 7; b++) if (bands["hr" + b]) rank.add(new Option(labels[b - 1] ? labels[b - 1][1] : "HR band " + b, "hr" + b));
    [["g", "G Rank"], ["z", "Zenith"], ["none", "Not at the smithy"]].forEach(function (o) { if (bands[o[0]]) rank.add(new Option(o[1], o[0])); });
    Object.keys(trees).sort(function (a, b) { return treeName(a).localeCompare(treeName(b)); })
      .forEach(function (t) { skill.add(new Option(treeName(t), t)); });
    [["rarity", rar], ["rank", rank], ["skill", skill]].forEach(function (p) {
      if (keep[p[0]] && Array.prototype.some.call(p[1].options, function (o) { return o.value === keep[p[0]]; })) p[1].value = keep[p[0]];
    });
  }

  /* ---------- the detail panel ---------- */

  var split = null;   // js/db-split.js, made in init

  function markPicked() {
    var key = state.open ? state.open.slot + "-" + state.open.id : "";
    Array.prototype.forEach.call($("ar-body").rows, function (tr) { tr.classList.toggle("is-picked", tr.dataset.key === key); });
  }

  /* Opens piece r beside the list (or in the sheet). anchor: the name button of the list row it was picked from (kept in place), or a
     piece of the open tree (the tree is kept where it was in the panel). Nothing in the list moves. */
  function openPiece(r, anchor, fromTree) {
    state.open = r ? { slot: r.slot, id: r.id } : null;
    if (!r) { split.hide(); markPicked(); syncUrl(); return; }
    var h = $("ar-detail-h");
    h.textContent = r.name;
    if (Icons) h.insertBefore(Icons.equipmentIcon(iconData, { id: r.id, slot: r.slot }, "gi-large"), h.firstChild);
    $("ar-detail-slot").textContent = SLOT_NAME[r.slot] + " · rarity " + r.rarity + " · id " + r.id;
    $("ar-full").href = "/equipment.html?slot=" + r.slot + "&id=" + r.id;
    var body = $("ar-detail-body");
    body.textContent = "";
    // the model's big picture, "View in 3D" and "Open on the models site" (js/models.js)
    if (window.HvModels) body.appendChild(window.HvModels.figure(r.slot, r.id, r.name));
    var spot = fromTree ? fromTree.getBoundingClientRect().top : null;
    split.show(fromTree ? null : anchor, r.name);
    var done = window.HvEquipDetail.render(body, { slot: r.slot, id: r.id, mode: "panel", piece: r.piece, onOpen: function (id, from) {
      var next = state.all.filter(function (x) { return x.slot === r.slot && x.id === id; })[0];
      if (next) openPiece(next, null, from);
      else location.href = "/equipment.html?slot=" + r.slot + "&id=" + id;
    } });
    if (spot !== null) {
      // the tree: put the newly opened piece where the tapped one was
      done.then(function () {
        var sc = split.scroller(), here = sc && sc.querySelector(".eq-n-card.is-here");
        if (here) sc.scrollTop += here.getBoundingClientRect().top - spot;
      });
    }
    markPicked();
    syncUrl();
  }

  function findOpen(param) {
    var m = /^(?:(head|chest|arms|waist|legs)-)?(\d{1,6})$/.exec(param || "");
    if (!m) return null;
    var slot = m[1] || (state.slot === "all" ? null : state.slot), id = Number(m[2]);
    return state.all.filter(function (r) { return r.id === id && (!slot || r.slot === slot); })[0] || null;
  }

  /* ---------- slots ---------- */

  function renderSlotChips() {
    var box = $("ar-slots");
    box.textContent = "";
    SLOTS.forEach(function (s) {
      var b = el("button", "chip", s[1]);
      b.type = "button";
      b.setAttribute("aria-pressed", String(state.slot === s[0]));
      b.addEventListener("click", function () {
        if (state.slot === s[0]) return;
        if (state.open) openPiece(null);
        state.page = 0;
        openSlot(s[0], null);
      });
      box.appendChild(b);
    });
  }

  function openSlot(slot, params) {
    state.slot = slot;
    renderSlotChips();
    $("ar-all-note").hidden = slot !== "all";
    var mine = ++loadSeq;
    var body = $("ar-body");
    body.textContent = "";
    var tr = body.appendChild(el("tr")), td = tr.appendChild(el("td", "empty-cell", "Loading the " + (slot === "all" ? "armour" : SLOT_NAME[slot].toLowerCase()) + " list…"));
    td.colSpan = 15;
    var slots = slot === "all" ? ["head", "chest", "arms", "waist", "legs"] : [slot];
    return Promise.all(slots.map(loadSlot)).then(function (lists) {
      if (mine !== loadSeq) return;
      state.all = [].concat.apply([], lists);
      fillFilters();
      if (params) applyUrlState(params);
      renderList();
      if (params && params.get("a")) {
        var r = findOpen(params.get("a"));
        if (r) openPiece(r, null);
      }
      // Back from a piece's own page: the list where it was (the browser cannot restore it: the rows come later)
      if (!restored) window.HvDbSplit.restoreY(backY);
      restored = true;
    }).catch(function () {
      if (mine !== loadSeq) return;
      body.textContent = "";
      var t = body.appendChild(el("tr")), c = t.appendChild(el("td", "empty-cell", "The armour list could not be loaded. "));
      c.colSpan = 15;
      var again = el("button", "ghost-btn small", "Try again");
      again.type = "button";
      again.addEventListener("click", function () { openSlot(slot, params); });
      c.appendChild(again);
    });
  }

  var restored = false, backY = null;   // backY: the list position to go back to (js/db-split.js keepY)

  function init() {
    var params = new URLSearchParams(location.search);
    split = window.HvDbSplit.create({ split: $("ar-split"), detail: $("ar-detail"), onClose: function () {
      state.open = null;
      markPicked();
      syncUrl();
    }, onSync: function () { syncUrl(); } });
    backY = window.HvDbSplit.keepY();
    var slot = params.get("slot");
    if (!SLOTS.some(function (s) { return s[0] === slot; })) slot = "head";
    renderSlotChips();
    Promise.all([L.rules(), L.levelsIndex().catch(function () { return null; }), Icons ? Icons.load() : null]).then(function (res) {
      R = res[0];
      index = res[1];
      iconData = res[2];
      R.trees.forEach(function (t) { treeNames[t.id] = t.name; });
      if (index && index.source && index.source.patch) $("ar-source").textContent = "client patch " + index.source.patch;
      return openSlot(slot, params);
    }).catch(function () {
      var body = $("ar-body");
      body.textContent = "";
      var c = body.appendChild(el("tr")).appendChild(el("td", "empty-cell", "The armour data could not be loaded. Reload the page to try again."));
      c.colSpan = 15;
    });
    var redraw = function () { state.page = 0; renderList(); };
    $("ar-search").addEventListener("input", redraw);
    ["ar-rarity", "ar-rank", "ar-kind", "ar-only"].forEach(function (id) { $(id).addEventListener("change", redraw); });
    $("ar-skill").addEventListener("change", function () {
      // a chosen skill sorts by its points, best first; back to the id order when cleared
      if ($("ar-skill").value) { state.sort = "skill"; state.dir = -1; }
      else if (state.sort === "skill") { state.sort = "id"; state.dir = 1; }
      redraw();
    });
    $("ar-prev").addEventListener("click", function () { state.page--; renderList(); $("ar-list-h").scrollIntoView({ block: "start" }); });
    $("ar-next").addEventListener("click", function () { state.page++; renderList(); $("ar-list-h").scrollIntoView({ block: "start" }); });
  }

  init();
})();
