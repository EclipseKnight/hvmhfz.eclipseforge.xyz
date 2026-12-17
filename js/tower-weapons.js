/* Tower weapons: /tower-weapons.html. Plan a Tower weapon's upgrades at the Tower smithy ("Level GR Weapons"):
   pick a weapon, set each stat line's level and see the stats, the points used against the weapon's budget, the
   materials, the Sky Corridor clears that pay the gems per District and what the rest costs in this server's shops.
   Then the list of all 63 Tower weapons. The page calls them Sky Corridor weapons; the model pictures and the 3D
   viewer are js/models.js's (every one of the 63 has a model on the models site, 17 Dec 2026).

   Data: data/tower-weapons.json (dev/make-tower-weapons.py, from the game's own tables; what each field means: its
   "_about"). The build stays in the address: ?w=<weapon id>&lv=<level per line, in the weapon's line order>
   &st=<Poison|Paralysis|Sleep>&el=<0-4, the element sigil>.

   The calculation (levels -> gains, points, materials, shop prices) runs under node too: module.exports. */
(function (root) {
  "use strict";

  /* ---------- the calculation ---------- */

  function sum(list, n) {
    var s = 0;
    for (var i = 0; i < n && i < list.length; i++) s += list[i];
    return s;
  }

  // The gain and points columns of a line ({gain, points}); Status has one column per status sigil.
  function column(line, status) {
    if (line.status) return line.status[status] || line.status.Poison;
    return line;
  }

  function maxLevel(line, status) {
    return column(line, status).gain.length;
  }

  // Materials {item id: qty} for the first `level` levels of a line.
  function lineMaterials(line, level, out) {
    out = out || {};
    line.cost.forEach(function (row) {
      var n = Math.min(row[1], level - 1) - row[0] + 1;
      if (n <= 0) return;
      row[2].forEach(function (m) { out[m[0]] = (out[m[0]] || 0) + m[1] * n; });
    });
    return out;
  }

  /* A build: levels[i] for weapon.lines[i]. Returns {points, budget, over, gains: {stat: n}, materials: {item:
     qty}, sigilLines: how many lines that need a sigil have levels}. */
  function build(weapon, levels, status) {
    var out = { points: 0, budget: weapon.budget, gains: {}, materials: {}, sigilLines: 0 };
    weapon.lines.forEach(function (line, i) {
      var lv = Math.max(0, Math.min(levels[i] || 0, maxLevel(line, status)));
      var col = column(line, status);
      out.points += sum(col.points, lv);
      out.gains[line.stat] = sum(col.gain, lv);
      lineMaterials(line, lv, out.materials);
      if (line.sigil && lv > 0) out.sigilLines++;
    });
    out.over = out.points > out.budget;
    return out;
  }

  // The highest level line i can take with the other lines as they are (the smithy refuses a level over budget).
  function maxAllowed(weapon, levels, i, status) {
    var line = weapon.lines[i], col = column(line, status);
    var others = 0;
    weapon.lines.forEach(function (l, j) {
      if (j !== i) others += sum(column(l, status).points, Math.min(levels[j] || 0, maxLevel(l, status)));
    });
    var lv = 0, used = others;
    while (lv < col.gain.length && used + col.points[lv] <= weapon.budget) { used += col.points[lv]; lv++; }
    return lv;
  }

  // Attack as the game shows it: true attack x the type's factor.
  function shownAttack(attack, factor) {
    return Math.floor(attack * factor / 100);
  }

  /* Element or status as the game shows it: true value x 10. The weapon panel (mhfo-hd.dll 0x1098d620) adds the
     Tower Element / Status bonus to the weapon's own value (0 on every Tower weapon) and prints it with a 0 after it
     (mhfpac 0x97c entries 0xc / 0xd "%3d0"; hvmhfz_re docs/qol-options.md part 80), the rule js/weapons.js elemText
     uses; tenrouz.github.io's simulator shows its stored values x 10 too (Virus Element 100: 280, shown 2800). */
  function shownElement(value) {
    return value * 10;
  }

  // The whole budget into Attack: its level and gain.
  function maxAttack(weapon) {
    var line = weapon.lines[0], used = 0, lv = 0;
    while (lv < line.gain.length && used + line.points[lv] <= weapon.budget) { used += line.points[lv]; lv++; }
    return { level: lv, gain: sum(line.gain, lv) };
  }

  /* What the materials cost in each shop that sells them: [{shop, currency, total, purchases, items: [ids]}]. A
     material sold in several rows of the same shop and currency takes the cheapest per piece. */
  function shopCost(materials, shops) {
    var by = {};
    Object.keys(materials).forEach(function (id) {
      var best = {};
      (shops[id] || []).forEach(function (r) {
        var shop = r[0].indexOf("road-shop-") === 0 ? "road-shop" : r[0];
        var key = shop + "|" + r[1];
        if (!best[key] || r[2] / r[3] < best[key][2] / best[key][3]) best[key] = r;
      });
      Object.keys(best).forEach(function (key) {
        var r = best[key], n = Math.ceil(materials[id] / r[3]);
        var b = by[key] || (by[key] = { shop: key.split("|")[0], currency: r[1], total: 0, purchases: 0, items: [] });
        b.total += n * r[2];
        b.purchases += n;
        b.items.push(+id);
      });
    });
    return Object.keys(by).sort().map(function (k) { return by[k]; });
  }

  // Tower clears that pay the gems on average in a District: rates = [Courage, Glittering, Divine] a clear.
  function skyClears(materials, gems, rates) {
    var most = 0;
    gems.forEach(function (id, i) {
      if (materials[id] && rates[i]) most = Math.max(most, materials[id] / rates[i]);
    });
    return Math.ceil(most);
  }

  /* The sharpness the game's weapon panel shows (mhfo-hd.dll 0x1098f740): the whole bar, covered in black from
     view.base + view.step x the level, the level being the weapon's sharpStart plus its Sharpness levels' gain;
     nothing covered from view.full up. Returns the shown end on the bar's 0-view.scale scale, null for a weapon
     without sharpness. */
  function sharpShown(weapon, gain, view) {
    if (!weapon.sharpness || weapon.sharpStart === null || weapon.sharpStart === undefined) return null;
    var level = Math.min(view.full, weapon.sharpStart + (gain || 0));
    return Math.min(view.scale, view.base + view.step * level);
  }

  // The bar's colour lengths up to `shown`: [{colour index, length}], empty colours left out.
  function sharpSegments(ends, shown) {
    var out = [], prev = 0;
    ends.forEach(function (end, i) {
      var to = Math.min(end, shown);
      if (to > prev) out.push({ colour: i, length: to - prev });
      prev = Math.max(prev, to);
    });
    return out;
  }

  // All materials a line can cost, in the order of its cost rows: [item id].
  function lineItems(line) {
    var out = [];
    line.cost.forEach(function (row) {
      row[2].forEach(function (m) { if (out.indexOf(m[0]) < 0) out.push(m[0]); });
    });
    return out;
  }

  var api = { build: build, maxAllowed: maxAllowed, maxLevel: maxLevel, lineMaterials: lineMaterials,
    shownAttack: shownAttack, shownElement: shownElement, maxAttack: maxAttack, shopCost: shopCost, skyClears: skyClears,
    sharpShown: sharpShown, sharpSegments: sharpSegments, lineItems: lineItems };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.HvTowerWeapons = api;
  if (typeof document === "undefined") return;

  /* ---------- the page ----------
     Layout: the weapon picker (search, type, the weapons grouped by type with their model pictures; beside the
     planner from 1100 px, a "Change weapon" button that opens it above the planner when narrower), the planner (the
     model with View in 3D, the facts and sigils, the points bar, one card per stat line with a slider or the
     sharpness bar and - / + steppers, the stats beside the base stats, the materials, Sky Corridor clears, shops and
     recipe in cards), then the list of all weapons. Pictures and the 3D viewer: js/models.js (window.HvModels). */

  var SHOP_NAMES = { "road-shop": "Hunting Road shop", "gcp-item-shop": "Diva GCP item shop" };
  var SHOP_LINKS = { "road-shop": "/sources.html?q=Hunting%20Road%20shop", "gcp-item-shop": "/source.html?id=gcp-item-shop" };
  var STATUSES = ["Poison", "Paralysis", "Sleep"];
  var NARROW = "(max-width: 1099px)";   // below it the picker is a "Change weapon" button above the planner (css)
  var $ = function (id) { return document.getElementById(id); };
  var data, types = {}, weapon = null, levels = [], status = "Poison", element = 0;
  var rows = [];    // the planner's stat lines: {line, range, sharp, num, of, full, adds, pts, minus, plus, qty} (drawLines)
  var picks = {};   // weapon id -> {w, li, button, text} of the picker
  var over = "";    // the last level the budget refused, said under the points bar until the next change

  // a colour per stat line: its dot and its part of the points bar
  var LINE_COLOURS = { Attack: "#b23a2e", Sharpness: "#3068ee", Affinity: "#c99a2e", Element: "#2e8a6e", Status: "#8a4fb0",
    "Shelling Level": "#b0642a", Reload: "#2e6f8c", Recoil: "#7d6a48", "Charge 1": "#4f7a2a", "Charge 2": "#6b8f35",
    "Charge 3": "#86a548", "Charge 4": "#a2bb5e" };
  function lineColour(stat) { return LINE_COLOURS[stat] || "#7d6a48"; }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function fmt(n) { return Number(n).toLocaleString("en-GB"); }
  function plural(n, word) { return fmt(n) + " " + word + (n === 1 ? "" : "s"); }
  function narrow() { return window.matchMedia && window.matchMedia(NARROW).matches; }

  // an item name follows Monster names: Current / Official (js/names.js); weapon names are gear names and stay
  function itemName(id) { var n = data.items[id] || "Item " + id; return window.HvNames ? HvNames.item(n) : n; }

  function itemLink(id, qty) {
    var a = el("a", null, itemName(id) + (qty ? " x" + fmt(qty) : ""));
    a.href = "/item.html?id=" + id;
    return a;
  }

  // the weapon's model picture (js/models.js; a quiet empty plate without it). open: a button that opens it in 3D.
  function modelPic(w, size, open) {
    if (!window.HvModels) return el("span", "hvm-pic hvm-pic-" + size + " is-none");
    return window.HvModels.picture(w.kind, w.id, { name: w.name, size: size, open: open });
  }

  var SHARP_NAMES = ["Red", "Orange", "Yellow", "Green", "Blue", "White", "Purple", "Sky"];

  /* One sharpness bar as the game's weapon panel draws it: the colours up to `shown`, the rest of the 0-400 bar
     covered (dark, with a tick at each step a level uncovers). `from` > 0 outlines the part uncovered since it. */
  function sharpBar(ends, shown, from, label) {
    var view = data.sharpView, scale = view.scale;
    var bar = el("span", "sharp-bar big tw-sharp-bar");
    bar.setAttribute("role", "img");
    var parts = [];
    api.sharpSegments(ends, shown).forEach(function (s) {
      var seg = el("span", "sharp-seg");
      seg.style.width = (s.length / scale * 100) + "%";
      seg.style.background = data.colourRgb[s.colour];
      seg.title = SHARP_NAMES[s.colour] + ": " + s.length;
      bar.appendChild(seg);
      parts.push(SHARP_NAMES[s.colour] + " " + s.length);
    });
    if (shown < scale) {
      var cover = el("span", "tw-sharp-cover");
      cover.style.width = ((scale - shown) / scale * 100) + "%";
      cover.style.setProperty("--tw-step", (view.step / (scale - shown) * 100) + "%");
      cover.title = "Not shown yet: " + (scale - shown);
      bar.appendChild(cover);
    }
    if (from && from < shown) {
      var gained = el("span", "tw-sharp-gained");
      gained.style.left = (from / scale * 100) + "%";
      gained.style.width = ((shown - from) / scale * 100) + "%";
      bar.appendChild(gained);
    }
    bar.setAttribute("aria-label", label + ": " + parts.join(", ") + (shown < scale ? ", " + (scale - shown) + " not shown" : ""));
    return bar;
  }

  // The colour the shown part ends in.
  function topColour(ends, shown) {
    var segs = api.sharpSegments(ends, shown);
    return segs.length ? SHARP_NAMES[segs[segs.length - 1].colour] : "none";
  }

  // Before and after the Sharpness levels, with what each shows.
  function sharpBox(gain) {
    var w = weapon, view = data.sharpView;
    var before = api.sharpShown(w, 0, view), after = api.sharpShown(w, gain, view);
    var box = el("div", "tw-sharp");
    function row(name, shown, from) {
      var r = el("div", "tw-sharp-row");
      r.appendChild(el("span", "tw-sharp-name", name));
      r.appendChild(sharpBar(w.sharpness, shown, from, name));
      r.appendChild(el("span", "tw-sharp-text", shown + " of " + view.scale + ", to " + topColour(w.sharpness, shown)));
      box.appendChild(r);
    }
    row("Before levels", before, 0);
    row(gain ? "Sharpness +" + gain : "With levels", after, before);
    var lines = w.lines.filter(function (l) { return l.stat === "Sharpness"; })[0];
    var most = lines ? api.sharpShown(w, api.maxLevel(lines, status), view) : before;
    box.appendChild(el("p", "tw-small", "The game shows " + view.base + " of the bar's " + view.scale +
      " before levels and covers the rest; each Sharpness level shows " + view.step + " more" +
      (most < view.scale ? ", up to " + most + " for this weapon." : ", the whole bar at " +
      Math.max(0, view.full - w.sharpStart) + " levels.")));
    return box;
  }

  function sigilName(id) { return (data.items[id] || "").replace(/ Sigil$/, ""); }

  function lineLabel(line) {
    var label = line.stat;
    if (line.sigil === "element") label = "Element (" + sigilName(data.sigils.element[element]) + ")";
    if (line.sigil === "status") label = "Status (" + status + ")";
    return label;
  }

  function sigilItem(line) {
    if (line.sigil === "affinity") return data.sigils.affinity;
    if (line.sigil === "element") return data.sigils.element[element];
    if (line.sigil === "status") return data.sigils.status[status];
    return 0;
  }

  // the points line i uses at `level` (its own column for the status sigil)
  function linePoints(i, level) {
    var line = weapon.lines[i], col = line.status ? line.status[status] || line.status.Poison : line;
    return sum(col.points, level);
  }

  /* ---------- address ---------- */

  function readAddress() {
    var q = new URLSearchParams(location.search);
    var id = +q.get("w");
    if (STATUSES.indexOf(q.get("st")) >= 0) status = q.get("st");
    var e = +q.get("el");
    if (e >= 0 && e < 5) element = e;
    var w = data.weapons.filter(function (x) { return x.id === id; })[0] || data.weapons[0];
    var lv = (q.get("lv") || "").split(",").map(function (x) { return Math.max(0, parseInt(x, 10) || 0); });
    var asked = w.id === id ? lv : [];
    pick(w, asked);
    // a link asking for more than the budget holds: say so (the levels were taken line by line until it was full)
    if (w.lines.some(function (l, i) { return Math.min(asked[i] || 0, api.maxLevel(l, status)) > levels[i]; })) {
      over = "Over budget: this link asks for more levels than " + w.name + "'s " + w.budget + " points hold. " +
        "The levels are taken line by line until the budget is full.";
      updatePlanner();
    }
  }

  function writeAddress() {
    var q = new URLSearchParams();
    q.set("w", weapon.id);
    if (levels.some(function (x) { return x > 0; })) q.set("lv", levels.join(","));
    if (status !== "Poison") q.set("st", status);
    if (element) q.set("el", element);
    history.replaceState(null, "", location.pathname + "?" + q.toString() + location.hash);
  }

  /* ---------- weapon picker ---------- */

  function buildPicker() {
    var list = $("tw-pick-list"), typeSel = $("tw-type"), search = $("tw-search");
    data.types.forEach(function (t) {
      var ws = data.weapons.filter(function (w) { return w.type === t.slug; });
      if (!ws.length) return;
      var o = el("option", null, t.name);
      o.value = t.slug;
      typeSel.appendChild(o);
      var group = el("section", "tw-group");
      group.dataset.type = t.slug;
      var h = el("h3", "tw-group-h", t.name + " ");
      h.id = "tw-g-" + t.slug;
      h.appendChild(el("span", "tw-group-n", String(ws.length)));
      group.setAttribute("aria-labelledby", h.id);
      group.appendChild(h);
      var ul = el("ul", "tw-group-list");
      ws.forEach(function (w) {
        var li = el("li");
        var b = el("button", "tw-pick");
        b.type = "button";
        b.dataset.id = String(w.id);
        b.appendChild(modelPic(w, "list", false));
        var text = el("span", "tw-pick-text");
        text.appendChild(el("span", "tw-pick-name", w.name));
        text.appendChild(el("span", "tw-pick-meta", (w.budget === 300 ? "Rarity " + w.rarity : "Zenith") + " · " + w.budget + " points"));
        b.appendChild(text);
        b.addEventListener("click", function () { choose(w); });
        li.appendChild(b);
        ul.appendChild(li);
        picks[w.id] = { w: w, li: li, button: b,
          text: (w.name + " " + t.name + " " + t.short + (w.budget === 100 ? " zenith" : "")).toLowerCase() };
      });
      group.appendChild(ul);
      list.appendChild(group);
    });
    search.addEventListener("input", filterPicker);
    typeSel.addEventListener("change", filterPicker);
    // Enter in the search box takes the first weapon it shows
    search.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      var first = list.querySelector("li:not([hidden]) .tw-pick");
      if (first) { e.preventDefault(); first.click(); }
    });
    $("tw-pick-toggle").addEventListener("click", function () { setPickerOpen(!$("tw-picker").classList.contains("is-open")); });
    $("tw-picker").addEventListener("keydown", function (e) {
      if (e.key === "Escape" && narrow() && $("tw-picker").classList.contains("is-open")) {
        setPickerOpen(false);
        $("tw-pick-toggle").focus();
      }
    });
    filterPicker();
  }

  function filterPicker() {
    var words = $("tw-search").value.trim().toLowerCase().split(/\s+/).filter(Boolean), type = $("tw-type").value;
    var shown = 0, total = data.weapons.length;
    Object.keys(picks).forEach(function (id) {
      var p = picks[id];
      var ok = (!type || p.w.type === type) && words.every(function (x) { return p.text.indexOf(x) >= 0; });
      p.li.hidden = !ok;
      if (ok) shown++;
    });
    Array.prototype.forEach.call($("tw-pick-list").children, function (g) { g.hidden = !g.querySelector("li:not([hidden])"); });
    $("tw-pick-none").hidden = shown > 0;
    $("tw-pick-count").textContent = shown === total ? total + " weapons" : shown + " of " + total;
  }

  // narrow screens: the picker opens above the planner and closes again once a weapon is picked
  function setPickerOpen(open) {
    $("tw-picker").classList.toggle("is-open", open);
    $("tw-pick-toggle").setAttribute("aria-expanded", String(open));
    if (open) { revealPicked(); $("tw-search").focus(); }
  }

  function markPicked() {
    Object.keys(picks).forEach(function (id) {
      var on = picks[id].w === weapon;
      if (on) picks[id].button.setAttribute("aria-current", "true"); else picks[id].button.removeAttribute("aria-current");
    });
  }

  // the picked weapon in the middle of the picker's own scroll (the page itself does not move)
  function revealPicked() {
    var p = weapon && picks[weapon.id], list = $("tw-pick-list");
    if (!p || p.li.hidden || !list.clientHeight) return;
    list.scrollTop = Math.max(0, p.li.offsetTop - list.clientHeight / 2 + p.li.offsetHeight / 2);
  }

  // a weapon picked in the picker or the list
  function choose(w) {
    pick(w, []);
    writeAddress();
    if (narrow() && $("tw-picker").classList.contains("is-open")) {
      setPickerOpen(false);
      $("tw-pick-toggle").focus();
    }
  }

  /* ---------- planner ---------- */

  function pick(w, lv) {
    weapon = w;
    levels = w.lines.map(function () { return 0; });
    // apply the asked levels line by line, each within what the budget still allows
    w.lines.forEach(function (_l, i) { levels[i] = Math.min(lv[i] || 0, api.maxAllowed(w, levels, i, status)); });
    over = "";
    markPicked();
    drawHead();
    drawLines();
  }

  /* A level asked for line i: within 0 and the line's last level, and refused past what the budget allows (the line
     stops there and the points bar says why). */
  function setLevel(i, value) {
    var line = weapon.lines[i], max = api.maxLevel(line, status);
    value = Math.max(0, Math.min(value, max));
    var allowed = api.maxAllowed(weapon, levels, i, status);
    over = "";
    if (value > allowed) {
      var others = api.build(weapon, levels, status).points - linePoints(i, levels[i]);
      over = "Over budget: " + lineLabel(line) + " +" + value + " needs " + plural(linePoints(i, value), "point") + ", and " +
        fmt(weapon.budget - others) + " of the " + weapon.budget + " are left for it. The smithy refuses a level over the budget, so it stops at +" + allowed + ".";
    }
    levels[i] = Math.min(value, allowed);
    updatePlanner();
    writeAddress();
  }

  /* The Sharpness line's control: a slider (role=slider) drawn as the weapon's sharpness bar on the game panel's
     0-400 scale, split into the panel's steps (the part shown before levels, then one step of view.step a level
     up to view.full). The part the chosen level shows is in colour, the rest covered dark; steps past this
     weapon's last level are hatched. A click, a drag (mouse, pen or touch) or the arrow / Page / Home / End keys
     set the level through setLevel, which refuses what the budget does not allow, as the other lines do. The steps
     are always all drawn, so the control's size never changes. Returns {node, update(level, max, allowed)}. */
  function sharpControl(i, line) {
    var w = weapon, view = data.sharpView, scale = view.scale;
    var gainTo = function (lv) { return line.gain.slice(0, lv).reduce(function (a, g) { return a + g; }, 0); };
    var shownAt = function (lv) { return api.sharpShown(w, gainTo(lv), view); };
    // the steps: [{from, to, level}], level null for a step this weapon's levels never reach
    var steps = [];
    for (var k = 0; k <= view.full; k++) {
      var to = Math.min(scale, view.base + view.step * k), from = k ? steps[k - 1].to : 0, lv = null;
      for (var l = 0; l <= line.gain.length; l++) if (shownAt(l) >= to) { lv = l; break; }
      steps.push({ from: from, to: to, level: lv });
    }
    var node = el("div", "tw-sc");
    node.tabIndex = 0;
    node.setAttribute("role", "slider");
    node.setAttribute("aria-label", lineLabel(line) + " level");
    node.setAttribute("aria-valuemin", "0");
    var bar = el("span", "sharp-bar big tw-sc-bar");
    bar.setAttribute("aria-hidden", "true");
    api.sharpSegments(w.sharpness, scale).forEach(function (s) {
      var seg = el("span", "sharp-seg");
      seg.style.width = (s.length / scale * 100) + "%";
      seg.style.background = data.colourRgb[s.colour];
      bar.appendChild(seg);
    });
    var cells = steps.map(function (s, k) {
      var c = el("span", "tw-sc-step", k ? "+" + (s.level === null ? k : s.level) : "");
      c.style.left = (s.from / scale * 100) + "%";
      c.style.width = ((s.to - s.from) / scale * 100) + "%";
      bar.appendChild(c);
      return c;
    });
    node.appendChild(bar);
    var cur = 0, most = 0;
    // the level a point on the bar (clientX) picks: its step's level, the last level past the weapon's steps
    function levelAt(x) {
      var r = bar.getBoundingClientRect();
      var at = Math.max(0, Math.min(1, (x - r.left) / r.width)) * scale;
      for (var k = 0; k < steps.length; k++) if (at <= steps[k].to || k === steps.length - 1) return steps[k].level === null ? most : steps[k].level;
      return most;
    }
    function set(lv) { if (lv !== cur) setLevel(i, lv); }
    var dragging = false;
    node.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      dragging = true;
      node.focus();
      if (node.setPointerCapture) node.setPointerCapture(e.pointerId);
      set(levelAt(e.clientX));
      e.preventDefault();
    });
    node.addEventListener("pointermove", function (e) { if (dragging) set(levelAt(e.clientX)); });
    var stop = function () { dragging = false; };
    node.addEventListener("pointerup", stop);
    node.addEventListener("pointercancel", stop);
    node.addEventListener("keydown", function (e) {
      var to = { ArrowRight: cur + 1, ArrowUp: cur + 1, PageUp: cur + 1, ArrowLeft: cur - 1, ArrowDown: cur - 1,
        PageDown: cur - 1, Home: 0, End: most }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      set(Math.max(0, Math.min(most, to)));
    });
    function update(level, max, allowed) {
      cur = level;
      most = max;
      var shown = shownAt(level);
      node.setAttribute("aria-valuemax", String(max));
      node.setAttribute("aria-valuenow", String(level));
      node.setAttribute("aria-valuetext", "Sharpness +" + level + ", shows " + shown + " of " + scale);
      node.title = "Sharpness +" + level + ": shows " + shown + " of " + scale + (allowed < max ? "; the budget allows +" + allowed : "");
      steps.forEach(function (s, k) {
        var c = cells[k];
        c.classList.toggle("tw-sc-off", s.to > shown);
        c.classList.toggle("tw-sc-none", s.level === null || s.level > max);
        c.classList.toggle("tw-sc-budget", s.level !== null && s.level <= max && s.level > allowed);
      });
    }
    return { node: node, update: update };
  }

  /* The most materials any line at this place costs among the weapons of this type: every line keeps that many
     material lines, so switching weapons of a type keeps each line's height (and the sliders where they are). */
  function materialLines(i) {
    var n = 1;
    data.weapons.forEach(function (w) {
      if (w.type === weapon.type && w.lines[i]) n = Math.max(n, api.lineItems(w.lines[i]).length);
    });
    return n;
  }

  // a - or + button of a line (aria-disabled at the ends, so it keeps the focus)
  function stepButton(text, label, go) {
    var b = el("button", "tw-step", text);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.addEventListener("click", function () { if (b.getAttribute("aria-disabled") !== "true") go(); });
    return b;
  }

  // The weapon's model, name, facts and links, at the top of the planner (a fixed size: nothing below moves).
  function drawHead() {
    var w = weapon, t = types[w.type];
    $("tw-name").textContent = w.name;
    $("tw-name").title = w.name;
    var fig = $("tw-figure");
    fig.textContent = "";
    if (window.HvModels) fig.appendChild(window.HvModels.figure(w.kind, w.id, w.name));
    var dl = $("tw-facts");
    dl.textContent = "";
    function fact(name, value) {
      var d = el("div");
      d.appendChild(el("dt", null, name));
      var dd = el("dd");
      if (typeof value === "string") { dd.textContent = value; dd.title = value; } else dd.appendChild(value);
      d.appendChild(dd);
      dl.appendChild(d);
    }
    var wl = el("a", null, t.name);
    wl.href = "/weapons.html?type=" + w.type + "&w=" + w.id;
    wl.title = t.name + " on the Weapons page";
    fact("Type", wl);
    fact("Rarity", String(w.rarity));
    fact("Attack", fmt(w.base.shown) + " (true " + fmt(w.base.attack) + ")");
    fact("Budget", w.budget + " points" + (w.budget === 100 ? " (Zenith)" : ""));
    fact("Sky Corridor Sigil slots", String(w.sigils));
    fact("Sky Corridor Decoration slots", String(w.decos));
    var links = $("tw-links");
    links.textContent = "";
    var ml = el("a", null, "Materials and upgrade line");
    ml.href = "/equipment.html?slot=" + w.kind + "&id=" + w.id;
    links.appendChild(ml);
    var cur = $("tw-pick-current");
    cur.textContent = "";
    cur.appendChild(modelPic(w, "tree", false));
    var ct = el("span", "tw-pick-current-text");
    ct.appendChild(el("strong", null, w.name));
    ct.appendChild(el("span", null, t.name + (w.budget === 100 ? " · Zenith" : "")));
    cur.appendChild(ct);
  }

  /* Draws the stat lines for a weapon, element or status (built here once; a level change only updates their
     values, updatePlanner, so a slider being dragged stays the same element in the same place). */
  function drawLines() {
    var w = weapon;
    var list = $("tw-lines");
    list.textContent = "";
    rows = w.lines.map(function (line, i) {
      var li = el("li", "tw-line");
      li.style.setProperty("--tw-c", lineColour(line.stat));
      var head = el("div", "tw-line-head");
      var name = el("span", "tw-stat");
      name.appendChild(el("span", "tw-dot"));
      name.appendChild(document.createTextNode(line.stat));
      head.appendChild(name);
      var sig = sigilItem(line);
      if (sig) {
        var note = el("span", "tw-needs");
        note.appendChild(document.createTextNode("needs "));
        note.appendChild(itemLink(sig));
        head.appendChild(note);
      }
      li.appendChild(head);
      var out = el("div", "tw-line-out");
      var adds = el("span", "tw-adds");
      var pts = el("span", "tw-pts");
      out.appendChild(adds);
      out.appendChild(pts);
      li.appendChild(out);
      var box = el("div", "tw-level");
      var sharp = line.stat === "Sharpness" && api.sharpShown(w, 0, data.sharpView) !== null ? sharpControl(i, line) : null;
      var range = sharp ? sharp.node : el("input");
      if (!sharp) {
        range.type = "range";
        range.min = 0;
        range.setAttribute("aria-label", lineLabel(line) + " level");
        range.addEventListener("input", function () { setLevel(i, +range.value); });
      }
      var minus = stepButton("−", lineLabel(line) + ": one level less", function () { setLevel(i, levels[i] - 1); });
      var plus = stepButton("+", lineLabel(line) + ": one level more", function () { setLevel(i, levels[i] + 1); });
      var num = el("input", "tw-num");
      num.type = "number";
      num.min = 0;
      num.setAttribute("aria-label", lineLabel(line) + " level, number");
      num.addEventListener("change", function () { setLevel(i, parseInt(num.value, 10) || 0); });
      var of = el("span", "tw-of");
      var full = el("span", "tw-full", "budget full");
      box.appendChild(minus);
      box.appendChild(range);
      box.appendChild(plus);
      box.appendChild(num);
      box.appendChild(of);
      box.appendChild(full);
      if (sharp) box.classList.add("tw-level-sharp");
      li.appendChild(box);
      var mbox = el("div", "tw-mats");
      var items = api.lineItems(line), qty = {};
      mbox.style.setProperty("--tw-mat-lines", materialLines(i));
      items.forEach(function (id) {
        var m = el("span", "tw-mat");
        qty[id] = el("span", "tw-q");
        m.appendChild(qty[id]);
        m.appendChild(document.createTextNode(" × "));
        var a = itemLink(id);
        a.title = data.items[id] ? itemName(id) : "";
        m.appendChild(a);
        mbox.appendChild(m);
      });
      li.appendChild(mbox);
      list.appendChild(li);
      return { line: line, range: range, sharp: sharp, num: num, of: of, full: full, adds: adds, pts: pts, minus: minus, plus: plus, qty: qty };
    });
    updatePlanner();
  }

  // The values of a build: every line's level, max, gain, points and materials, the points bar, the stats and costs.
  function updatePlanner() {
    var w = weapon, t = types[w.type];
    var b = api.build(w, levels, status);
    var used = [];
    rows.forEach(function (r, i) {
      var line = r.line, max = api.maxLevel(line, status);
      var allowed = api.maxAllowed(w, levels, i, status);
      r.num.max = max;
      if (r.sharp) r.sharp.update(levels[i], max, allowed);
      else { r.range.max = max; r.range.value = levels[i]; }
      if (document.activeElement !== r.num || +r.num.value !== levels[i]) r.num.value = levels[i];
      r.of.textContent = "/ " + max;
      r.full.style.visibility = allowed < max && allowed === levels[i] ? "visible" : "hidden";
      r.minus.setAttribute("aria-disabled", String(levels[i] <= 0));
      r.plus.setAttribute("aria-disabled", String(levels[i] >= max));
      r.adds.textContent = gainText(line, b.gains[line.stat]);
      var pts = linePoints(i, Math.min(levels[i], max));
      used.push(pts);
      r.pts.textContent = plural(pts, "point");
      var mats = api.lineMaterials(line, Math.min(levels[i], max));
      Object.keys(r.qty).forEach(function (id) {
        r.qty[id].textContent = fmt(mats[id] || 0);
        r.qty[id].parentNode.classList.toggle("tw-zero", !mats[id]);
      });
    });
    drawBudget(b, used);
    var warn = $("tw-warn");
    warn.hidden = b.sigilLines <= w.sigils;
    warn.textContent = "This build needs " + b.sigilLines + " Sky Corridor Sigils (Affinity, Element and Status each need " +
      "their own), but " + w.name + " has " + w.sigils + " sigil slot" + (w.sigils === 1 ? "" : "s") + ".";
    drawStats(b, w.base, t);
    drawCost(b);
  }

  // The points bar: one part per line in its colour, gold-edged when full, red with the reason when a level was refused.
  function drawBudget(b, used) {
    var track = $("tw-points-track");
    track.textContent = "";
    weapon.lines.forEach(function (line, i) {
      if (!used[i]) return;
      var s = el("span", "tw-seg");
      s.style.width = (used[i] / b.budget * 100) + "%";
      s.style.background = lineColour(line.stat);
      s.title = line.stat + ": " + plural(used[i], "point");
      track.appendChild(s);
    });
    var full = b.points >= b.budget;
    track.classList.toggle("is-full", full);
    $("tw-points").textContent = fmt(b.points) + " of " + fmt(b.budget) + " points used" +
      (full ? ", budget full" : " (" + fmt(b.budget - b.points) + " left)");
    // the reason a level was refused; else what the bar is
    $("tw-over").textContent = over || "Each level uses points; the smithy refuses a level over the budget.";
    $("tw-budget").classList.toggle("is-over", !!over);
  }

  function gainText(line, g) {
    if (!g) return "-";
    if (line.stat === "Affinity") return "+" + g + "%";
    if (line.stat === "Sharpness" && api.sharpShown(weapon, g, data.sharpView) !== null)
      return "+" + g + " (shows " + api.sharpShown(weapon, g, data.sharpView) + ")";
    if (line.stat === "Shelling Level" || line.stat === "Sharpness" || /^(Charge|Reload|Recoil)/.test(line.stat))
      return "+" + (line.stat === "Shelling Level" ? g / 3 : g) + " level" + ((line.stat === "Shelling Level" ? g / 3 : g) === 1 ? "" : "s");
    if (line.stat === "Attack") return "+" + fmt(api.shownAttack(g, types[weapon.type].displayFactor)) + " (true +" + g + ")";
    if (line.stat === "Element" || line.stat === "Status") return "+" + fmt(api.shownElement(g)) + " (true +" + g + ")";
    return "+" + fmt(g);
  }

  // The stats: the weapon's base values beside the values with these levels (a changed one stands out).
  function drawStats(b, base, t) {
    var body = $("tw-stats").tBodies[0];
    body.textContent = "";
    function stat(name, before, after, changed) {
      var tr = el("tr");
      var th = el("th", null, name);
      th.scope = "row";
      tr.appendChild(th);
      if (after === undefined) {
        var td = el("td", "tw-stats-wide");
        td.colSpan = 2;
        td.appendChild(before);
        tr.appendChild(td);
      } else {
        tr.appendChild(el("td", "tw-base", before));
        tr.appendChild(el("td", changed ? "tw-with tw-up" : "tw-with", after));
      }
      body.appendChild(tr);
    }
    var atk = base.attack + (b.gains.Attack || 0);
    stat("Attack", fmt(api.shownAttack(base.attack, t.displayFactor)) + " (true " + fmt(base.attack) + ")",
      fmt(api.shownAttack(atk, t.displayFactor)) + " (true " + fmt(atk) + ")", b.gains.Attack);
    stat("Affinity", base.affinity + "%", (base.affinity + (b.gains.Affinity || 0)) + "%", b.gains.Affinity);
    // the weapon's own element and status are 0 (data: base.elementValue, base.statusValue), so the levels are all of it
    var both = function (v) { return fmt(api.shownElement(v)) + " (true " + fmt(v) + ")"; };
    if ("Element" in b.gains) stat("Element", "None", b.gains.Element ? sigilName(data.sigils.element[element]) + " " + both(b.gains.Element) : "None", b.gains.Element);
    if ("Status" in b.gains) stat("Status", "None", b.gains.Status ? status + " " + both(b.gains.Status) : "None", b.gains.Status);
    if (weapon.sharpness && api.sharpShown(weapon, 0, data.sharpView) !== null) stat("Sharpness", sharpBox(b.gains.Sharpness || 0));
    if ("Shelling Level" in b.gains) {
      var shells = data.shells, i = shells.indexOf(base.special);
      var lv = (b.gains["Shelling Level"] || 0);
      stat("Shelling", base.special, i >= 0 && shells[i + lv] ? shells[i + lv] : base.special + (lv ? " +" + lv / 3 : ""), lv);
    }
    ["Reload", "Recoil"].forEach(function (s) {
      if (s in b.gains) stat(s, "Stat " + (base[s.toLowerCase()] || 0), "Stat " + (base[s.toLowerCase()] || 0) +
        (b.gains[s] ? ", +" + b.gains[s] + " level" + (b.gains[s] === 1 ? "" : "s") : ""), b.gains[s]);
    });
    if (base.charge) {
      base.charge.split(" / ").forEach(function (c, i) {
        var g = b.gains["Charge " + (i + 1)] || 0;
        stat("Charge " + (i + 1), c, c + (g ? ", +" + g + " level" + (g === 1 ? "" : "s") : ""), g);
      });
    }
  }

  // a card of the results: {node, body}
  function card(id, title) {
    var c = el("section", "tw-card");
    var h = el("h3", "tw-h3", title);
    h.id = id;
    c.setAttribute("aria-labelledby", id);
    c.appendChild(h);
    return c;
  }

  // The materials in all, the Sky Corridor clears that pay the gems, the shops and the recipe, one card each.
  function drawCost(b) {
    var box = $("tw-cost");
    box.textContent = "";
    var ids = Object.keys(b.materials);
    var mc = box.appendChild(card("tw-mats-h", "Materials in all"));
    if (!ids.length) {
      mc.appendChild(el("p", "note-text", "Set a level above to see the materials."));
    } else {
      var ul = el("ul", "tw-mat-list");
      ids.sort(function (a, c) { return b.materials[c] - b.materials[a]; }).forEach(function (id) {
        var li = el("li");
        li.appendChild(itemLink(id, b.materials[id]));
        if (!data.shops[id]) li.appendChild(el("span", "tw-small", data.gems.indexOf(+id) >= 0 ? " · from the Sky Corridor" :
          " · no shop: see where to get it"));
        ul.appendChild(li);
      });
      mc.appendChild(ul);
    }
    // The gems: since client patch v1.32 only the Sky Corridor pays them (data.sky, per District, a clear with a
    // Duremudira kill and one without).
    if (data.gems.some(function (id) { return b.materials[id]; })) {
      var ord = { "1": "1st", "2": "2nd", "3": "3rd", "4": "4th" };
      var round = function (rates) { return rates.map(function (x) { return Math.round(x); }).join(" / "); };
      var sc = box.appendChild(card("tw-sky-h", "Sky Corridor clears for the gems"));
      var table = el("table", "tw-sky");
      var thead = table.appendChild(el("thead")).appendChild(el("tr"));
      ["District", "Duremudira killed", "Not killed"].forEach(function (x) { var th = el("th", null, x); th.scope = "col"; thead.appendChild(th); });
      var tb = table.appendChild(el("tbody"));
      Object.keys(data.sky.districts).sort().forEach(function (d) {
        var r = data.sky.districts[d];
        var kill = api.skyClears(b.materials, data.gems, r.kill), none = api.skyClears(b.materials, data.gems, r.noKill);
        var tr = el("tr");
        tr.setAttribute("data-district", d);
        var th = el("th");
        th.scope = "row";
        var a = el("a", null, "Sky Corridor, " + ord[d] + " District");
        a.href = "/source.html?id=sky-treasure-" + d;
        th.appendChild(a);
        th.appendChild(el("span", "tw-small", "a clear pays about " + round(r.kill) + " with a kill, " + round(r.noKill) + " without"));
        tr.appendChild(th);
        var tk = tr.appendChild(el("td", "num", "about " + plural(kill, "clear")));
        var tn = tr.appendChild(el("td", "num", "about " + plural(none, "clear")));
        tk.setAttribute("data-label", "Duremudira killed");   // the column's name over it on a phone (css)
        tn.setAttribute("data-label", "Not killed");
        tb.appendChild(tr);
      });
      sc.appendChild(table);
      var dr = data.sky.draws;
      sc.appendChild(el("p", "note-text", "Courage / Glittering / Divine Gems a Sky Corridor clear pays on average, from this " +
        "server's reward tables for client patch " + data.sky.since + " (no shop sells them since then): about " +
        Math.round(dr.kill) + " reward draws with a Duremudira kill plus about " + Math.round(dr.extraKill) +
        " from the kill's extra table, " + Math.round(dr.noKillRange[0]) + " to " + Math.round(dr.noKillRange[1]) +
        " without, by the floor reached."));
    }
    var costs = api.shopCost(b.materials, data.shops);
    if (costs.length) {
      var bc = box.appendChild(card("tw-buy-h", "Where to buy them here"));
      var p = el("ul", "tw-buy");
      costs.forEach(function (c) {
        var li = el("li");
        var a = el("a", null, SHOP_NAMES[c.shop] || c.shop);
        a.href = SHOP_LINKS[c.shop] || "/sources.html";
        li.appendChild(a);
        li.appendChild(document.createTextNode(": " + fmt(c.total) + " " + c.currency + " in " + fmt(c.purchases) +
          " purchase" + (c.purchases === 1 ? "" : "s") + " (" + c.items.map(function (id) { return data.items[id]; }).join(", ") + ")"));
        p.appendChild(li);
      });
      bc.appendChild(p);
    }
    // making the weapon itself
    var w = weapon;
    var kc = box.appendChild(card("tw-make-h", "Making it"));
    var made = el("p", "tw-made");
    made.appendChild(document.createTextNode("At the Sky Corridor smithy (Sky Corridor Weapons, 0 zenny) from "));
    w.craft.forEach(function (m, i) {
      if (i) made.appendChild(document.createTextNode(" and "));
      made.appendChild(itemLink(m[0], m[1]));
      var shops = data.shops[m[0]];
      if (shops) made.appendChild(document.createTextNode(" (" + shops.map(function (r) {
        return fmt(r[2]) + " " + r[1] + " in the " + SHOP_NAMES[r[0].indexOf("road-shop-") === 0 ? "road-shop" : r[0]];
      }).join(", ") + ")"));
    });
    made.appendChild(document.createTextNode("."));
    kc.appendChild(made);
  }

  /* ---------- list of all Sky Corridor weapons ---------- */

  function drawList() {
    var tbody = $("tw-list");
    tbody.textContent = "";
    data.weapons.forEach(function (w) {
      var t = types[w.type], m = api.maxAttack(w);
      var tr = el("tr");
      var td = el("td");
      var cell = el("div", "tw-list-name");
      // the model's picture (a tap opens it in 3D), then the name, which opens the weapon in the planner
      cell.appendChild(modelPic(w, "list", true));
      var btn = el("button", "link-btn", w.name);
      btn.type = "button";
      btn.addEventListener("click", function () {
        choose(w);
        revealPicked();
        $("planner").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      cell.appendChild(btn);
      td.appendChild(cell);
      tr.appendChild(td);
      tr.appendChild(el("td", null, t.name));
      tr.appendChild(el("td", "num", String(w.rarity)));
      tr.appendChild(el("td", "num", fmt(w.base.shown)));
      tr.appendChild(el("td", "num", fmt(api.shownAttack(w.base.attack + m.gain, t.displayFactor)) + " (Lv " + m.level + ")"));
      tr.appendChild(el("td", "num", String(w.budget)));
      tr.appendChild(el("td", "num", w.sigils + " / " + w.decos));
      var made = el("td");
      w.craft.forEach(function (c, i) {
        if (i) made.appendChild(document.createTextNode(" + "));
        made.appendChild(itemLink(c[0]));
      });
      tr.appendChild(made);
      tbody.appendChild(tr);
    });
  }

  /* ---------- start ---------- */

  function start() {
    $("tw-reset").addEventListener("click", function () {
      levels = weapon.lines.map(function () { return 0; });
      over = "";
      updatePlanner();
      writeAddress();
    });
    $("tw-max-attack").addEventListener("click", function () {
      levels = weapon.lines.map(function () { return 0; });
      levels[0] = api.maxAttack(weapon).level;
      over = "";
      updatePlanner();
      writeAddress();
    });
    var es = $("tw-element"), ss = $("tw-status");
    data.sigils.element.forEach(function (id, i) {
      var o = el("option", null, data.items[id]);
      o.value = i;
      es.appendChild(o);
    });
    STATUSES.forEach(function (s) {
      var o = el("option", null, data.items[data.sigils.status[s]]);
      o.value = s;
      ss.appendChild(o);
    });
    es.addEventListener("change", function () { element = +es.value; over = ""; drawLines(); writeAddress(); });
    ss.addEventListener("change", function () {
      status = ss.value;
      over = "";
      // a different status sigil has its own column: keep the levels within it and the budget
      weapon.lines.forEach(function (_l, i) { levels[i] = Math.min(levels[i], api.maxAllowed(weapon, levels, i, status)); });
      drawLines();   // the labels and sigil links change
      writeAddress();
    });
    buildPicker();
    readAddress();
    es.value = element;
    ss.value = status;
    drawList();
    revealPicked();
    $("tw-source").textContent = "Client patch " + data.source.patch;
  }

  fetch("/data/tower-weapons.json?v=2").then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(function (d) {
    data = d;
    d.types.forEach(function (t) { types[t.slug] = t; });
    $("tw-loading").hidden = true;
    $("tw-app").hidden = false;
    start();
  }).catch(function () {
    $("tw-loading").textContent = "The Sky Corridor weapon data did not load. Reload the page to try again.";
  });
})(typeof window !== "undefined" ? window : this);
