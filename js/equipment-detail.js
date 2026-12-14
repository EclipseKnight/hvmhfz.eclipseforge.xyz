/* The sections of one weapon or armour piece, shared by its own page (/equipment.html, js/equipment.js) and the
   detail beside the Weapons and Armour lists (js/weapons.js, js/armor-db.js: a panel beside the list on a wide
   screen, a sheet on a phone). In this order, with jump links to each above them so nothing is only at the bottom:

     Stats          an armour piece's facts (js/equipment-levels.js armourFacts), a weapon's from the page (opts.stats)
                    or one line (weaponSummary)
     Levels         an armour piece's per-level table; an evolution weapon's 100 levels (hidden for other weapons)
     Upgrade tree   where it comes from and what it upgrades into (HvLevels.tree); a tap on a piece opens its step,
                    "Show this piece" calls opts.onOpen (the page shows it in place)
     Materials      every way to make it (js/equipment-materials.js), a Tower weapon's upgrade costs
     opts.extra     more sections after these (the Weapons page's Moves)

   HvEquipDetail.render(host, {slot, id, mode: "page"|"panel", piece, stats(section), extra: [{key, title, build}],
   onOpen(id, fromElement)}) -> Promise (resolves when the tree has been drawn, or failed). "page" draws each section
   as a panel with ids stats, levels, tree, materials (so /equipment.html#tree works) and links; "panel" draws
   lighter sections, ids prefixed with "pd-", jump buttons that scroll the panel. Game text goes in as textContent. */
(function () {
  "use strict";

  var ARMOUR = { head: 1, chest: 1, arms: 1, waist: 1, legs: 1 };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function render(host, opts) {
    var L = window.HvLevels, M = window.HvMaterials;
    var slot = opts.slot, id = opts.id, page = opts.mode !== "panel";
    var prefix = page ? "" : "pd-";
    var jump = el("nav", "eq-jump");
    jump.setAttribute("aria-label", "Sections");
    var jumpList = jump.appendChild(el("ul"));
    host.appendChild(jump);

    function section(key, title, note) {
      var sec;
      if (page) {
        sec = el("section", "panel");
        var head = sec.appendChild(el("div", "panel-head"));
        head.appendChild(el("h2", null, title));
        if (note) head.appendChild(el("span", "panel-head-note", note));
      } else {
        sec = el("section", "eq-sec");
        var h = sec.appendChild(el("h3", "eq-sec-h", title));
        if (note) h.appendChild(el("span", "eq-sec-note", note));
      }
      sec.id = prefix + key;
      sec.dataset.key = key;
      host.appendChild(sec);
      var li = jumpList.appendChild(el("li"));
      li.dataset.key = key;
      if (page) {
        li.appendChild(el("a", null, title)).href = "#" + key;
      } else {
        var b = li.appendChild(el("button", "eq-jump-btn", title));
        b.type = "button";
        b.addEventListener("click", function () { sec.scrollIntoView({ block: "start", behavior: "smooth" }); });
      }
      sec.setHidden = function (hidden) { sec.hidden = hidden; li.hidden = hidden; };
      return sec;
    }
    function failed(sec, what) { sec.appendChild(el("p", "note-text", what + " could not be loaded.")); }

    var armour = !!ARMOUR[slot];
    var stats = section("stats", "Stats");
    var levels = section("levels", "Levels", armour && opts.piece ? "Lv1 to Lv" + Math.max(1, opts.piece.maxLevel) : armour ? "" : "evolution weapon");
    var tree = section("tree", "Upgrade tree");
    var mats = section("materials", "Materials");
    (opts.extra || []).forEach(function (x) { x.build(section(x.key, x.title, x.note)); });

    // Stats and Levels
    if (armour) {
      if (opts.piece) {
        Promise.all([L.rules(), L.levelsIndex().catch(function () { return {}; }),
          L.armourSteps(slot, id, opts.piece.maxLevel).catch(function () { return { steps: null, items: {} }; })])
          .then(function (res) {
            stats.appendChild(L.armourFacts(res[0], opts.piece, res[1].bands));
            levels.appendChild(L.levelTable(res[0], opts.piece, res[2].steps, res[2].items, res[2].zenny));
          }).catch(function () { failed(stats, "The stats"); });
      } else {
        stats.appendChild(el("p", "note-text", "Stats unknown: this id is not in the game's armour list."));
        levels.setHidden(true);
      }
    } else {
      levels.setHidden(true);
      var w = L.weapon(slot, id);
      if (opts.stats) opts.stats(stats);
      else w.then(function (x) { stats.appendChild(el("p", null, x ? L.weaponSummary(x) : "Stats unknown: this id is not in the Weapons page's data.")); });
      w.then(function (x) { return L.evoLevels(slot, id, x); }).then(function (box) {
        if (box) { levels.appendChild(box); levels.setHidden(false); }
      }).catch(function () { /* no levels */ });
    }

    // Materials (and a Tower weapon's upgrade costs)
    var loaded = M.load(slot, id);
    loaded.then(function (data) {
      var make = (data.entry && data.entry.make) || [];
      if (make.length) {
        var note = make.length + (make.length === 1 ? " way to make it" : " ways to make it");
        var head = mats.querySelector(page ? ".panel-head" : ".eq-sec-h");
        head.appendChild(el("span", page ? "panel-head-note" : "eq-sec-note", note));
      }
      mats.appendChild(M.list(data, slot, id));
      var tower = (data.entry && data.entry.tower) || [];
      if (tower.length) {
        mats.appendChild(el("h4", "eq-sub", "Sky Corridor upgrades: each stat to its maximum"));
        var table = el("table", "data-table");
        table.setAttribute("data-nosort", "");
        var tr = table.appendChild(el("thead")).appendChild(el("tr"));
        ["Stat", "Levels", "Materials in all"].forEach(function (h) { tr.appendChild(el("th", null, h)); });
        var body = table.appendChild(el("tbody"));
        tower.forEach(function (t) {
          var row = body.appendChild(el("tr"));
          row.appendChild(el("td", null, t[0]));
          row.appendChild(el("td", "num", String(t[1])));
          row.appendChild(el("td")).appendChild(M.mats(data, t[2]));
        });
        var wrap = el("div", "table-wrap");
        wrap.appendChild(table);
        mats.appendChild(wrap);
      }
    }).catch(function () { failed(mats, "The materials"); });

    // Upgrade tree
    var sk = tree.appendChild(el("p", "skeleton-line w60"));
    return loaded.then(function (data) {
      if (!data.names[id]) {
        sk.remove();
        tree.appendChild(el("p", "note-text", "No smithy recipe names this piece, so it has no upgrade tree."));
        return;
      }
      return L.tree(slot, id, { onOpen: opts.onOpen }).then(function (box) {
        sk.remove();
        tree.appendChild(box);
      });
    }).catch(function () {
      if (sk.parentNode) sk.remove();
      failed(tree, "The upgrade tree");
    });
  }

  window.HvEquipDetail = { render: render };
})();
