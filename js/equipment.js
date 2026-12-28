/* Equipment page: /equipment.html?slot=<head|chest|arms|waist|legs|melee|ranged>&id=<the game's id>. The
   piece's name and rarity, then its sections from js/equipment-detail.js with jump links above them: Stats (an armour
   piece: defence and slots at Lv1 and the top level, resistances, skills; a weapon: attack, affinity, element,
   sharpness, slots), Levels (an armour piece: defence, slots and the materials of each level-up; an evolution weapon:
   its 100 levels and their points), Upgrade tree (where it comes from as a short path, then what it upgrades into;
   a tap on a piece opens its step's materials and stat changes, "Show this piece" shows it here without a reload,
   the address following it so Back returns) and Materials (every way to make it, a Tower weapon's upgrade costs).
   Data and lists: js/equipment-materials.js (dev/make-use-data.py), js/equipment-levels.js (data/armor/,
   data/levels/, data/weapons/). Weapons link to their stats on /weapons.html?type=&w= (data/weapons/ids.json),
   armour pieces to /armor.html. */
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

  function fail(message) {
    view.textContent = "";
    view.appendChild(el("p", "empty-state", message));
    var back = el("p", "note-text");
    back.appendChild(el("a", null, "Search Items")).href = "/items.html";
    view.appendChild(back);
  }

  function title(s) { return s.replace(/-/g, " ").replace(/^./, function (c) { return c.toUpperCase(); }); }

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
    // the address bar shows the piece's share page, which previews as this piece (js/share.js)
    if (window.HvShare) {
      window.HvShare.write(new URL("/equipment.html?slot=" + slot + "&id=" + id + extra() + location.hash, location.origin),
        type ? "weapon" : "armor", ARMOUR[slot] ? slot + "-" + id : type ? type + "-" + id : "", ["slot", "id"], type ? "page" : "");
    }
    if (window.HvCrumbs) window.HvCrumbs.item(name);
    var placeholder = document.getElementById("equipment-head");
    if (placeholder) placeholder.hidden = true;
    view.textContent = "";

    var head = el("header", "item-hero");
    // the model's big picture, "View in 3D" and "Open on the models site" (js/models.js)
    if (window.HvModels) {
      head.classList.add("has-model");
      head.appendChild(window.HvModels.figure(slot, id, name));
    }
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

    // Stats, Levels, Upgrade tree, Materials (js/equipment-detail.js); a piece tapped in the tree is shown in place
    var body = view.appendChild(el("div", "eq-detail"));
    return window.HvEquipDetail.render(body, { slot: slot, id: id, mode: "page", piece: piece, onOpen: openInPlace });
  }

  /* "Show this piece" in the tree: the page shows that piece without reloading, the address follows (Back returns),
     and the tree keeps the tapped piece where it was on the screen, so the reader does not lose the tree. */
  function openInPlace(next, from) {
    var top = from ? from.getBoundingClientRect().top : null;
    history.pushState({ eq: next }, "", "/equipment.html?slot=" + slot + "&id=" + next);
    show(next).then(function () {
      var here = document.querySelector('#tree .eq-n-card.is-here');
      if (here && top !== null) {
        here.scrollIntoView({ block: "start" });
        window.scrollBy(0, -Math.max(0, Math.min(top, window.innerHeight / 2)));
      }
    });
  }

  window.addEventListener("popstate", function () {
    // the entry's address is the piece's real one or its share page's
    var m = /^\/s\/(?:armor|weapon)\/[a-z-]+-(\d+)\.html$/.exec(location.pathname);
    var next = m ? m[1] : new URLSearchParams(location.search).get("id");
    if (/^\d+$/.test(next || "") && Number(next) !== id) show(Number(next));
  });

  // what else the address holds (?names=)
  function extra() {
    var q = new URLSearchParams(location.search);
    ["slot", "id", "in"].forEach(function (k) { q.delete(k); });
    return q.toString() ? "&" + q.toString() : "";
  }

  var params = new URLSearchParams(window.location.search);
  var slot = params.get("slot") || "";
  var id = /^\d+$/.test(params.get("id") || "") ? Number(params.get("id")) : null;
  if (!SLOTS[slot] || id === null) {
    fail("No piece of equipment chosen.");
    return;
  }
  var weapon = slot === "melee" || slot === "ranged";

  function show(next) {
    id = next;
    return Promise.all([
      M.load(slot, id),
      weapon ? fetch("/data/weapons/ids.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : null,
      // an armour piece no recipe names still has its stats in the Set builder's list (data/armor/<slot>.json)
      !weapon && L ? L.armourSlot(slot).then(function (a) { return a.piece(id); }).catch(function () { return null; }) : null
    ]).then(function (res) {
      if (!res[0].names[id] && !res[2]) {
        fail("No recipe names " + SLOTS[slot].toLowerCase() + " " + id + ".");
        return;
      }
      return render(slot, id, res[0], res[1], res[2]);
    }).catch(function () { fail("The equipment list could not be loaded."); });
  }
  show(id);
})();
