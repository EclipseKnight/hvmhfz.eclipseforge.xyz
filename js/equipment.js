/* Equipment page: /equipment.html?slot=<head|chest|arms|waist|legs|melee|ranged>&id=<the game's id>. The
   piece's name and rarity, its stats (an armour piece: defence and slots at Lv1 and the top level, resistances,
   skills; a weapon: attack, affinity, element, sharpness, slots), its levels (an armour piece: defence, slots and the
   materials of each level-up; an evolution weapon: its 100 levels and their points), its upgrade line (the pieces it
   is upgraded from, first made one first, and what it upgrades into), the whole upgrade tree of its family with the
   materials, zenny and stat changes of each step, every way to make it with the materials linked to their item
   pages, and a Tower weapon's upgrade costs. Data and lists: js/equipment-materials.js (dev/make-use-data.py),
   js/equipment-levels.js (data/armor/, data/levels/, data/weapons/). Weapons link to their stats on
   /weapons.html?type=&w= (data/weapons/ids.json), armour pieces to /armor.html. */
(function () {
  "use strict";

  var view = document.getElementById("equipment-view");
  var SLOTS = { head: "Head", chest: "Chest", arms: "Arms", waist: "Waist", legs: "Legs", melee: "Melee weapon", ranged: "Ranged weapon" };
  var M = window.HvMaterials;
  var L = window.HvLevels;
  var ARMOUR = { head: 1, chest: 1, arms: 1, waist: 1, legs: 1 };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function section(title, note) {
    var panel = el("section", "panel");
    var head = el("div", "panel-head");
    head.appendChild(el("h2", null, title));
    if (note) head.appendChild(el("span", "panel-head-note", note));
    panel.appendChild(head);
    return panel;
  }

  function fail(message) {
    view.textContent = "";
    view.appendChild(el("p", "empty-state", message));
    var back = el("p", "note-text");
    back.appendChild(el("a", null, "Search Items")).href = "/items.html";
    view.appendChild(back);
  }

  function title(s) { return s.replace(/-/g, " ").replace(/^./, function (c) { return c.toUpperCase(); }); }

  function failed(panel, what) {
    panel.appendChild(el("p", "note-text", what + " could not be loaded."));
  }

  /* The trail's list crumb (Items in dev/shell/pages.json) becomes the piece's own list: Database > Armour >
     <piece> (/armor.html?slot=) or Database > Weapons > <weapon> (/weapons.html?type=), and the site menu marks
     that list. */
  function listCrumb(slot, type) {
    var href = ARMOUR[slot] ? "/armor.html?slot=" + slot : "/weapons.html" + (type ? "?type=" + type : "");
    var label = ARMOUR[slot] ? "Armour" : "Weapons";
    var crumb = document.querySelector('nav.breadcrumbs a[href="/items.html"]');
    if (crumb) {
      crumb.href = href;
      crumb.textContent = label;
    }
    var page = ARMOUR[slot] ? "/armor.html" : "/weapons.html";
    Array.prototype.forEach.call(document.querySelectorAll('.navlink[aria-current="page"][href="/items.html"]'), function (a) {
      a.removeAttribute("aria-current");
    });
    Array.prototype.forEach.call(document.querySelectorAll('.navlink[href="' + page + '"]'), function (a) {
      a.setAttribute("aria-current", "page");
    });
  }

  function render(slot, id, data, types, piece) {
    var e = data.names[id] || [piece.name, piece.rarity, 0];
    var name = e[0];
    var type = null;
    if (types && types[slot]) {
      var ch = types[slot].charAt(id);
      if (ch && ch !== ".") type = types.types[ch.charCodeAt(0) - 97];
    }
    document.title = name + " · Hunsterverse";
    listCrumb(slot, type);
    if (window.HvCrumbs) window.HvCrumbs.item(name);
    var placeholder = document.getElementById("equipment-head");
    if (placeholder) placeholder.hidden = true;
    view.textContent = "";

    var head = el("header", "item-hero");
    var info = el("div", "item-hero-info");
    info.appendChild(el("p", "kicker", type ? title(type) : SLOTS[slot]));
    info.appendChild(el("h1", null, name));
    var sub = el("p", "page-sub", "Rarity " + e[1] + " · " + SLOTS[slot] + " id " + id);
    if (type) {
      sub.appendChild(document.createTextNode(" · "));
      sub.appendChild(el("a", null, "Stats and moves on the Weapons page")).href = "/weapons.html?type=" + type + "&w=" + id;
    }
    if (ARMOUR[slot]) {
      sub.appendChild(document.createTextNode(" · "));
      sub.appendChild(el("a", null, "In the Armour list")).href = "/armor.html?slot=" + slot + "&a=" + id;
    }
    info.appendChild(sub);
    if (window.HvSkillLinks) info.appendChild(window.HvSkillLinks.piece(slot, id)); // "Skills: ..." (js/skill-links.js)
    head.appendChild(info);
    view.appendChild(head);
    // what making it costs on our server, where it differs from the original game (js/hv-values.js, data/hv/equipment/)
    if (window.HvValues) view.appendChild(window.HvValues.mount("equipment", id, slot));

    if (L && ARMOUR[slot]) {
      var stats = section("Stats", piece ? "" : "not in the game's armour list");
      stats.id = "stats";
      var lv = section("Levels", piece ? "Lv1 to Lv" + Math.max(1, piece.maxLevel) : "");
      lv.id = "levels";
      view.appendChild(stats);
      view.appendChild(lv);
      if (piece) {
        Promise.all([L.rules(), L.levelsIndex().catch(function () { return {}; }), L.armourSteps(slot, id, piece.maxLevel).catch(function () { return { steps: null, items: {} }; })])
          .then(function (res) {
            stats.appendChild(L.armourFacts(res[0], piece, res[1].bands));
            lv.appendChild(L.levelTable(res[0], piece, res[2].steps, res[2].items, res[2].zenny));
          }).catch(function () { failed(stats, "The stats"); });
      } else {
        stats.appendChild(el("p", "note-text", "Stats unknown: this id is not in the game's armour list."));
      }
    } else if (L) {
      var ws = section("Stats");
      ws.id = "stats";
      view.appendChild(ws);
      var evo = section("Levels", "evolution weapon");
      evo.id = "levels";
      evo.hidden = true;
      view.appendChild(evo);
      L.weapon(slot, id).then(function (w) {
        ws.appendChild(el("p", null, w ? L.weaponSummary(w) : "Stats unknown: this id is not in the Weapons page's data."));
        return L.evoLevels(slot, id, w).then(function (box) {
          if (box) { evo.appendChild(box); evo.hidden = false; }
        });
      }).catch(function () { failed(ws, "The stats"); });
    }

    // the line: parents up to the first made piece (names.json keeps the first parent of each)
    var path = [], seen = {}, cur = e[2];
    seen[id] = true;
    while (cur && !seen[cur] && data.names[cur] && path.length < 60) {
      seen[cur] = true;
      path.unshift(cur);
      cur = data.names[cur][2];
    }
    var into = [];
    data.names.forEach(function (n, i) { if (n && n[2] === id) into.push(i); });
    var line = section("Upgrade line", path.length ? "step " + (path.length + 1) : "");
    var ol = el("ol", "eq-line");
    path.forEach(function (p) { ol.appendChild(el("li")).appendChild(M.pieceLink(data, slot, p)); });
    ol.appendChild(el("li", "eq-line-here", name));
    line.appendChild(ol);
    if (into.length) {
      var up = el("p", "eq-into");
      up.appendChild(document.createTextNode("Upgrades into: "));
      into.forEach(function (t, i) {
        if (i) up.appendChild(document.createTextNode(", "));
        up.appendChild(M.pieceLink(data, slot, t));
      });
      line.appendChild(up);
    } else {
      line.appendChild(el("p", "note-text", "No smithy upgrade goes on from this piece."));
    }
    view.appendChild(line);

    if (L) {
      var tree = section("Upgrade tree", "every piece of its line, with each step's materials and stat changes");
      tree.id = "tree";
      tree.appendChild(el("p", "skeleton-line w60"));
      view.appendChild(tree);
      L.tree(slot, id).then(function (box) {
        tree.removeChild(tree.querySelector(".skeleton-line"));
        tree.appendChild(box);
        var here = box.querySelector(".is-here");
        if (here && box.querySelectorAll(".eq-node").length > 1) tree.querySelector(".panel-head").appendChild(el("span", "panel-head-note eq-tree-count", box.querySelectorAll(".eq-node").length + " pieces"));
      }).catch(function () {
        var sk = tree.querySelector(".skeleton-line");
        if (sk) tree.removeChild(sk);
        failed(tree, "The upgrade tree");
      });
    }

    var make = (data.entry && data.entry.make) || [];
    var panel = section("Materials", make.length ? make.length + (make.length === 1 ? " way to make it" : " ways to make it") : "");
    panel.id = "materials";
    panel.appendChild(M.list(data, slot, id));
    view.appendChild(panel);

    var tower = (data.entry && data.entry.tower) || [];
    if (tower.length) {
      var tp = section("Sky Corridor upgrades", "each stat to its maximum");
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
      tp.appendChild(wrap);
      view.appendChild(tp);
    }
  }

  var params = new URLSearchParams(window.location.search);
  var slot = params.get("slot") || "";
  var id = /^\d+$/.test(params.get("id") || "") ? Number(params.get("id")) : null;
  if (!SLOTS[slot] || id === null) {
    fail("No piece of equipment chosen.");
    return;
  }
  var weapon = slot === "melee" || slot === "ranged";
  Promise.all([
    M.load(slot, id),
    weapon ? fetch("/data/weapons/ids.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : null,
    // an armour piece no recipe names still has its stats in the Set builder's list (data/armor/<slot>.json)
    !weapon && L ? L.armourSlot(slot).then(function (a) { return a.piece(id); }).catch(function () { return null; }) : null
  ]).then(function (res) {
    if (!res[0].names[id] && !res[2]) {
      fail("No recipe names " + SLOTS[slot].toLowerCase() + " " + id + ".");
      return;
    }
    render(slot, id, res[0], res[1], res[2]);
  }).catch(function () { fail("The equipment list could not be loaded."); });
})();
