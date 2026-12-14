/* Per-level stats and the upgrade tree of an armour piece or a weapon, for a piece's sections (js/equipment-detail.js:
   /equipment.html and the Weapons and Armour pages' detail).

   Data:
   - data/armor/<slot>.json and data/armor/rules.json (the Set builder's, dev/make-armor-data.py): a piece's stats;
     its defence and slots at each level come from js/armor-rules.js (defenceAt, slotsAt: hvmhfz_re
     docs/armor-builder.md items 11-12), resistances and skill points do not change with the level (the same doc);
   - data/levels/ (dev/make-levels-data.py, from the live client patch's mhfdat.bin): armour-<slot>.json "list"[id] =
     the piece's material list, "price"[id] and "rate"[id] its level-up zenny inputs, armour-lists.json the six
     level-ups of each list (Lv1->2 .. Lv6->7) and "zennyRates" (levelUpZenny below: mhfo-hd.dll 0x10bab3c0), evo.json and
     evo/<series>.json the evolution weapons' 100 levels, upgrades.json the pieces upgraded from more than one piece;
   - data/equipment/<slot>/ (dev/make-use-data.py, through js/equipment-materials.js): names, the first parent of
     each piece and the smithy's upgrade rows (materials and zenny);
   - data/weapons/ids.json, data/weapons/index.json and data/weapons/<type>.json (dev/make-weapons-data.py): a weapon's
     stats.

   window.HvLevels:
     armourSlot(slot) -> Promise {fields, byId}      rules() -> Promise of ArmorRules (js/armor-rules.js)
     armourPiece(row, fields) -> {id, name, ...}      levels(R, piece) -> [{level, defence, slots}]
     armourSteps(slot, id, maxLevel) -> Promise {steps: [[[item, qty]] per level-up] | null, items, zenny: [z per level-up] | null}
     levelTable(R, piece, steps, items, zenny) -> <div> armourFacts(R, piece, bands) -> <dl>
     tree(slot, id, {onOpen, whole}) -> Promise <div> (where it comes from, then its branches; the whole family on
                                         request; onOpen(id, link): show that piece in place instead of its page)
     badgeText(R, a, b) -> "+23 def", "+40 atk" (the key change from piece a to piece b; R null for weapons)
     evoLevels(slot, id, weapon) -> Promise <div> | null (an evolution weapon's 100 levels)
   Everything is drawn with textContent: no game text is read as HTML. */
(function () {
  "use strict";

  var ARMOUR = ["head", "chest", "arms", "waist", "legs"];
  var RES = ["Fire", "Water", "Thunder", "Dragon", "Ice"];   // record order +0x14..+0x18 (data/armor/index.json res)
  var EVO_FIRST = 10;      // evolution levels shown before "Show all 100 levels"
  var cache = {};

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function json(path) {
    if (!cache[path]) {
      cache[path] = fetch(path).then(function (r) {
        if (!r.ok) throw new Error(path + ": HTTP " + r.status);
        return r.json();
      });
      cache[path].catch(function () { delete cache[path]; });
    }
    return cache[path];
  }

  function num(n) { return Number(n).toLocaleString("en-US"); }
  function signed(n) { return n ? (n > 0 ? "+" : "−") + Math.abs(n) : "0"; }
  function isArmour(slot) { return ARMOUR.indexOf(slot) >= 0; }

  /* ---------- armour ---------- */

  function armourPiece(row, F) {
    var o = {};
    F.forEach(function (f, i) { o[f] = row[i]; });
    return o;
  }

  function armourSlot(slot) {
    var key = "slot:" + slot;
    if (!cache[key]) {
      cache[key] = json("/data/armor/" + slot + ".json").then(function (doc) {
        var byId = {};
        doc.pieces.forEach(function (row) { byId[row[0]] = row; });
        return { fields: doc.fields, byId: byId, piece: function (id) { var r = byId[id]; return r ? armourPiece(r, doc.fields) : null; } };
      });
    }
    return cache[key];
  }

  function rules() {
    if (!cache.rules) {
      cache.rules = Promise.all([json("/data/armor/rules.json"), Promise.resolve(window.ArmorRules)]).then(function (res) {
        if (!res[1]) throw new Error("js/armor-rules.js is not loaded");
        return res[1].make(res[0]);
      });
    }
    return cache.rules;
  }

  function levelsIndex() { return json("/data/levels/index.json"); }

  function rec(p) {
    return { defence: p.defence, def_growth: p.defGrowth, slots: p.slots, max_slots: p.maxSlots, slot_growth: p.slotGrowth };
  }

  function levels(R, p) {
    var out = [], r = rec(p);
    for (var lv = 1; lv <= Math.max(1, p.maxLevel); lv++) out.push({ level: lv, defence: R.defenceAt(r, lv), slots: R.slotsAt(r, lv) });
    return out;
  }

  /* The smithy's zenny to level a piece up to level column + 1 (column 1-6, the material list's column): the client's
     0x10bab3c0 (mhfo-hd.dll), rates[min(rate, 15)][column] * price / 100 in 32-bit C int arithmetic (Math.imul, then
     a division that truncates), 0 past column 6. price = the armour record's +0x0c, rate its +0x1a. */
  function levelUpZenny(rates, price, rate, column) {
    if (column > 6 || !rates[Math.min(rate, 15)]) return 0;
    return Math.trunc(Math.imul(rates[Math.min(rate, 15)][column], price | 0) / 100);
  }

  /* {steps: [[[item, qty]]] (maxLevel - 1 of them) or null when the piece has no list, items: {id: [name, icon]},
     zenny: [zenny per level-up] (maxLevel - 1) or null when the data has none} */
  function armourSteps(slot, id, maxLevel) {
    return Promise.all([json("/data/levels/armour-" + slot + ".json"), json("/data/levels/armour-lists.json")]).then(function (res) {
      var li = (res[0].list || [])[id];
      var list = li !== undefined && li >= 0 ? res[1].lists[li] : null;
      var n = Math.max(0, maxLevel - 1), rates = res[1].zennyRates, price = (res[0].price || [])[id], zenny = null;
      if (rates && price !== undefined) {
        zenny = [];
        for (var k = 1; k <= n; k++) zenny.push(levelUpZenny(rates, price, (res[0].rate || [])[id] || 0, k));
      }
      return { steps: list ? list.slice(0, n) : null, items: res[1].items || {}, zenny: zenny };
    });
  }

  function mats(items, list) {
    if (window.HvMaterials) return window.HvMaterials.mats({ items: items }, list);
    return el("span", null, list.map(function (m) { return (items[m[0]] || ["Item " + m[0]])[0] + " x" + m[1]; }).join(", "));
  }

  /* The per-level table: one row per level with defence, slots and what it takes to reach it. */
  function levelTable(R, p, steps, items, zenny) {
    var box = el("div", "lv-box");
    var rows = levels(R, p);
    var table = el("table", "data-table lv-table");
    table.setAttribute("data-nosort", "");
    var tr = table.appendChild(el("thead")).appendChild(el("tr"));
    ["Level", "Defence", "Slots", "Materials to reach it", "Zenny"].forEach(function (h, i) {
      var th = el("th", i === 1 || i === 2 ? "num" : i === 4 ? "num lv-zcol" : "", h);
      th.scope = "col";
      tr.appendChild(th);
    });
    var body = table.appendChild(el("tbody"));
    rows.forEach(function (r, i) {
      var row = body.appendChild(el("tr"));
      var lv = row.appendChild(el("th", null, "Lv" + r.level));
      lv.scope = "row";
      row.appendChild(el("td", "num", num(r.defence)));
      row.appendChild(el("td", "num", String(r.slots)));
      var cell = row.appendChild(el("td"));
      if (!i) cell.appendChild(el("span", "note-text", "Made or upgraded into (see Materials)"));
      else if (!steps) cell.appendChild(el("span", "note-text", "unknown"));
      else if (!steps[i - 1] || !steps[i - 1].length) cell.appendChild(el("span", "note-text", "No materials"));
      else cell.appendChild(mats(items, steps[i - 1]));
      // the zenny: its own column, or (a phone, css/armor-db.css) a line under the materials
      var z = !i ? "" : zenny && zenny[i - 1] !== undefined ? num(zenny[i - 1]) + " z" : "unknown";
      if (z) cell.appendChild(el("span", "lv-zenny-inline", "Zenny: " + z));
      row.appendChild(el("td", "num lv-zcol" + (z === "unknown" ? " lv-unknown" : ""), z));
    });
    var wrap = el("div", "table-wrap");
    wrap.appendChild(table);
    box.appendChild(wrap);
    var note = "Materials: our server's values, read from the live client patch (Armour Spheres since v1.19, cheaper Hiden armour since v1.32). " +
      "Zenny: what the smithy charges for the level-up, worked out the way the game does it (a percentage of the piece's price that depends on the level). " +
      "Resistances and skill points stay the same at every level.";
    box.appendChild(el("p", "note-text lv-note", note));
    return box;
  }

  function skillText(R, skills) {
    return (skills || []).map(function (s) { return treeName(R, s[0]) + " " + signed(s[1]); }).join(", ");
  }

  function treeName(R, id) {
    var t = R.trees.filter(function (x) { return x.id === id; })[0];
    return t ? t.name : "Tree " + id;
  }

  function kindText(flags) {
    var bm = flags & 4, gn = flags & 8;
    return bm && gn ? "Both" : bm ? "Blademaster" : gn ? "Gunner" : "Neither";
  }

  function rankText(p, bands) {
    var Rk = window.ArmorRank;
    if (!Rk) return "";
    var c = Rk.pieceCraft(p.craft, p.rarity, p.limitKind);
    if (!c) return "Not at the smithy";
    var t = Rk.text(c, null);
    if (c[0] === "hr" && bands && bands[c[2] - 1]) t += " (" + bands[c[2] - 1][1] + ")";
    return t;
  }

  function fact(dl, label, value) {
    var d = el("div", "wp-stat");
    d.appendChild(el("dt", null, label));
    d.appendChild(el("dd", null, value));
    dl.appendChild(d);
  }

  /* The stats of one piece: defence and slots at Lv1 and the top level, resistances, skills, who wears it. */
  function armourFacts(R, p, bands) {
    var dl = el("dl", "wp-stats lv-facts");
    var lv = levels(R, p), top = lv[lv.length - 1];
    fact(dl, "Rarity", String(p.rarity));
    fact(dl, "Defence", lv.length > 1 ? num(lv[0].defence) + " → " + num(top.defence) + " (Lv" + top.level + ")" : num(top.defence));
    fact(dl, "Slots", lv.length > 1 && lv[0].slots !== top.slots ? lv[0].slots + " → " + top.slots : String(top.slots));
    fact(dl, "Max level", String(Math.max(1, p.maxLevel)));
    fact(dl, "Resistances", RES.map(function (n, i) { return n + " " + signed(p.res[i]); }).join(", "));
    fact(dl, "Skill points", skillText(R, p.skills) || "None");
    fact(dl, "Worn by", kindText(p.flags));
    var rank = rankText(p, bands);
    if (rank) fact(dl, "Smithy rank", rank);
    fact(dl, "Players can get it", p.obtainable ? "Yes" : "No (no source on this server)");
    return dl;
  }

  /* "+12 def (Lv1), +20 (Lv7), +1 slot, Fire +2, Attack +1": what changes from piece a to piece b. */
  function armourDiff(R, a, b) {
    var out = [];
    var la = levels(R, a), lb = levels(R, b);
    var d1 = lb[0].defence - la[0].defence, dm = lb[lb.length - 1].defence - la[la.length - 1].defence;
    function pair(label, lo, hi) {
      if (lo === hi) return label + " " + signed(lo);
      return label + " " + [lo ? signed(lo) + " (Lv1)" : "", hi ? signed(hi) + " (max)" : ""].filter(Boolean).join(", ");
    }
    if (d1 || dm) out.push(pair("Defence", d1, dm));
    var s1 = lb[0].slots - la[0].slots, sm = lb[lb.length - 1].slots - la[la.length - 1].slots;
    if (s1 || sm) out.push(pair("Slots", s1, sm));
    if (b.maxLevel !== a.maxLevel) out.push("Max level " + a.maxLevel + " → " + b.maxLevel);
    RES.forEach(function (n, i) { if (b.res[i] !== a.res[i]) out.push(n + " " + signed(b.res[i] - a.res[i])); });
    var pa = {}, pb = {}, order = [];
    (a.skills || []).forEach(function (s) { if (!(s[0] in pa) && !(s[0] in pb)) order.push(s[0]); pa[s[0]] = (pa[s[0]] || 0) + s[1]; });
    (b.skills || []).forEach(function (s) { if (!(s[0] in pa) && !(s[0] in pb)) order.push(s[0]); pb[s[0]] = (pb[s[0]] || 0) + s[1]; });
    order.forEach(function (t) {
      var d = (pb[t] || 0) - (pa[t] || 0);
      if (d) out.push(treeName(R, t) + " " + signed(d));
    });
    if (b.rarity !== a.rarity) out.push("Rarity " + a.rarity + " → " + b.rarity);
    return out;
  }

  function armourSummary(R, p) {
    var lv = levels(R, p), top = lv[lv.length - 1];
    var parts = ["Def " + num(lv[0].defence) + (lv.length > 1 ? "→" + num(top.defence) : ""),
      "Slots " + lv[0].slots + (top.slots !== lv[0].slots ? "→" + top.slots : "")];
    var res = RES.map(function (n, i) { return p.res[i] ? n + " " + signed(p.res[i]) : ""; }).filter(Boolean);
    if (res.length) parts.push(res.join(" "));
    var sk = skillText(R, p.skills);
    if (sk) parts.push(sk);
    return parts.join(" · ");
  }

  /* ---------- weapons ---------- */

  function weaponIndex() { return json("/data/weapons/index.json"); }

  function weaponTypes() {
    if (!cache.wtypes) {
      cache.wtypes = Promise.all([json("/data/weapons/ids.json"), weaponIndex()]).then(function (res) {
        return { ids: res[0], index: res[1] };
      });
    }
    return cache.wtypes;
  }

  function weaponType(ids, slot, id) {
    var ch = ids && ids[slot] ? ids[slot].charAt(id) : "";
    return ch && ch !== "." ? ids.types[ch.charCodeAt(0) - 97] : null;
  }

  /* A weapon's row as an object, with its type's file: {fields..., doc}. null when the type has no such weapon. */
  function weapon(slot, id) {
    return weaponTypes().then(function (t) {
      var type = weaponType(t.ids, slot, id);
      if (!type) return null;
      return json("/data/weapons/" + type + ".json").then(function (doc) {
        var key = "wrows:" + type;
        if (!cache[key]) {
          var m = {};
          doc.weapons.forEach(function (w) { m[w[0]] = w; });
          cache[key] = m;
        }
        var row = cache[key][id];
        if (!row) return null;
        var o = { doc: doc, index: t.index, type: type };
        doc.fields.forEach(function (f, i) { o[f] = row[i]; });
        return o;
      });
    }).catch(function () { return null; });
  }

  function topColour(ends) {
    var top = 0;
    for (var i = 0; i < ends.length; i++) if (ends[i] > (i ? ends[i - 1] : 0)) top = i;
    return top;
  }

  function sharpInfo(w) {
    if (!w.doc.bars || w.sharpness === undefined) return null;
    var ends = w.doc.bars[w.sharpness];
    if (!ends) return null;
    var top = topColour(ends);
    return { ends: ends, top: top, name: w.index.colours[top], len: ends[top] - (top ? ends[top - 1] : 0) };
  }

  function elemText(w, kind) {
    var name = w[kind], v = w[kind + "Value"];
    return name ? name + " " + v * 10 : "";
  }

  function weaponSummary(w) {
    var parts = ["Attack " + w.shown + " (true " + w.attack + ")"];
    if (w.affinity) parts.push("Affinity " + signed(w.affinity) + "%");
    if (w.element) parts.push(elemText(w, "element"));
    if (w.status) parts.push(elemText(w, "status"));
    var s = sharpInfo(w);
    if (s) parts.push("Sharpness " + s.name + " " + s.len);
    parts.push("Slots " + w.slots);
    return parts.join(" · ");
  }

  function weaponDiff(a, b) {
    var out = [];
    if (b.attack !== a.attack) out.push("Attack " + signed(b.shown - a.shown) + " (true " + signed(b.attack - a.attack) + ")");
    if (b.affinity !== a.affinity) out.push("Affinity " + signed(b.affinity - a.affinity) + "%");
    ["element", "status"].forEach(function (k) {
      var ta = elemText(a, k), tb = elemText(b, k);
      if (ta === tb) return;
      if (a[k] && a[k] === b[k]) out.push(b[k] + " " + signed((b[k + "Value"] - a[k + "Value"]) * 10));
      else out.push((ta || "no " + k) + " → " + (tb || "no " + k));
    });
    var sa = sharpInfo(a), sb = sharpInfo(b);
    if (sa && sb && (sa.top !== sb.top || sa.len !== sb.len)) {
      out.push(sa.top === sb.top ? "Sharpness " + sb.name + " " + signed(sb.len - sa.len) : "Sharpness " + sa.name + " → " + sb.name + " " + sb.len);
    }
    if (b.slots !== a.slots) out.push("Slots " + signed(b.slots - a.slots));
    if (b.type !== a.type) out.push("Becomes a " + b.doc.name);
    if (b.rarity !== a.rarity) out.push("Rarity " + a.rarity + " → " + b.rarity);
    return out;
  }

  /* ---------- evolution weapons (levels 1-100) ---------- */

  function evoLevels(slot, id, w) {
    if (!w) return Promise.resolve(null);
    return json("/data/levels/evo.json").then(function (evo) {
      var hit = (evo[slot] || {})[id];
      if (!hit) return null;
      var series = evo.series[hit[0]], wallet = hit[1];
      return json("/data/levels/evo/" + hit[0] + ".json").then(function (st) {
        var rows = st.stats[w.doc.class] || st.stats[String(w.doc.class)];
        if (!rows) return null;
        var factor = (w.index.types.filter(function (t) { return t.slug === w.type; })[0] || {}).displayFactor || 100;
        return evoTable(series, wallet, rows, factor, w);
      });
    }).catch(function () { return null; });
  }

  function evoTable(series, wallet, rows, factor, w) {
    var box = el("div", "lv-box");
    box.appendChild(el("p", "note-text", "An evolution weapon (" + series.name + "): it is not upgraded with materials. Each level costs " +
      (wallet === "Gg" ? "Gg" : "g") + " points, which the smithy makes from Power Gems; at Lv100 it can be derived into the next weapon of its line, " +
      "which starts again at Lv1. Points are our server's (the client patch divides the original costs by 50 since v1.32); the original game's are beside them."));
    var table = el("table", "data-table lv-table");
    table.setAttribute("data-nosort", "");
    var tr = table.appendChild(el("thead")).appendChild(el("tr"));
    var hasAff = rows.some(function (r) { return r[2]; }), hasSharp = rows.some(function (r) { return r[3] !== null; });
    var heads = ["Level", "Attack", "True", "Element"];
    if (hasAff) heads.push("Affinity");
    if (hasSharp) heads.push("Sharpness (of 400)");
    heads.push(wallet + " points to reach it", "Original game", "Rank needed");
    heads.forEach(function (h, i) { var th = el("th", i ? "num" : "", h); th.scope = "col"; tr.appendChild(th); });
    var body = table.appendChild(el("tbody"));
    var elemName = w.element || w.status || "";
    rows.forEach(function (r, i) {
      var row = body.appendChild(el("tr"));
      if (i >= EVO_FIRST && (i + 1) % 10) row.hidden = true;
      var th = row.appendChild(el("th", null, "Lv" + (i + 1)));
      th.scope = "row";
      row.appendChild(el("td", "num", num(Math.floor(r[0] * factor / 100))));
      row.appendChild(el("td", "num", num(r[0])));
      row.appendChild(el("td", "num", r[1] ? (elemName ? elemName + " " : "") + r[1] * 10 : "—"));
      if (hasAff) row.appendChild(el("td", "num", r[2] ? signed(r[2]) + "%" : "0%"));
      if (hasSharp) row.appendChild(el("td", "num", r[3] === null ? "" : String(r[3])));
      row.appendChild(el("td", "num", i ? num(series.cost[i]) : "—"));
      row.appendChild(el("td", "num lv-orig", i && series.orig[i] !== null ? num(series.orig[i]) : "—"));
      row.appendChild(el("td", "num", series.rank[i] > 1 ? "HR " + series.rank[i] : "—"));
    });
    var wrap = el("div", "table-wrap");
    wrap.appendChild(table);
    box.appendChild(wrap);
    var total = series.cost.reduce(function (a, b) { return a + b; }, 0);
    var orig = series.orig.reduce(function (a, b) { return a + (b || 0); }, 0);
    var foot = el("p", "lv-foot");
    var all = el("button", "ghost-btn small", "Show all 100 levels");
    all.type = "button";
    all.addEventListener("click", function () {
      Array.prototype.forEach.call(body.rows, function (r) { r.hidden = false; });
      all.remove();
    });
    foot.appendChild(all);
    foot.appendChild(el("span", "note-text", " Lv1 → Lv100: " + num(total) + " " + wallet + " points on our server (original game " + num(orig) + ")."));
    box.appendChild(foot);
    return box;
  }

  /* ---------- the upgrade tree ----------
     Drawn around the piece shown: the pieces it comes from as a short path on top, then the piece and the branches it
     can go into, 3 steps deep (a deeper branch behind "+N" on its last piece), each piece a compact line (icon, name,
     rarity, the key stat change from the piece before it as a badge: "+40 atk", "+23 def"); a tap on a piece opens its
     stats, the step's materials, zenny and every stat change, and "Show this piece". "Show the whole family" draws
     every piece from the first made one. On a wide box (css/armor-db.css, a container query) the tree runs left to
     right, one column per step, a piece's first upgrade on its own row; on a narrow one it is an indented list. */

  var FOCUS_DEPTH = 3;     // steps below the piece shown before a branch folds behind "+N"
  var PATH_SHORT = 4;      // a longer "comes from" path shows its first piece, "…" and its last two

  /* names: data/equipment/<slot>/names.json "names"; extra: upgrades.json extra[slot] ({piece: [more parents]}). */
  function family(names, extra, id) {
    var kids = {}, parents = {};
    names.forEach(function (n, i) { if (n && n[2]) { (kids[n[2]] = kids[n[2]] || []).push(i); (parents[i] = parents[i] || []).push(n[2]); } });
    Object.keys(extra || {}).forEach(function (c) {
      extra[c].forEach(function (p) {
        (kids[p] = kids[p] || []).push(Number(c));
        (parents[c] = parents[c] || []).push(p);
      });
    });
    var root = id, seen = {}, up = [];
    seen[id] = true;
    while (names[root] && names[root][2] && !seen[names[root][2]] && names[names[root][2]]) {
      root = names[root][2];
      seen[root] = true;
      up.unshift(root);
    }
    var nodes = {}, order = [];
    (function walk(n, depth) {
      if (nodes[n] || depth > 60) return;
      nodes[n] = true;
      order.push(n);
      (kids[n] || []).forEach(function (c) { walk(c, depth + 1); });
    })(root, 0);
    // path: the current piece and its first parents up to the root (a set); up: those parents, first made first
    return { root: root, kids: kids, parents: parents, nodes: order, path: seen, up: up };
  }

  function chunkOf(slot, id) { return window.HvMaterials.load(slot, id); }

  function stepOf(entry, parent) {
    return ((entry && entry.make) || []).filter(function (m) { return m[0] === "u" && m[1] === parent; })[0] || null;
  }

  /* opts: {onOpen(id): show that piece in place (else the pieces link to /equipment.html), whole: start with the
     whole family}. Resolves to the tree's <div class="eq-tree-box">. */
  function tree(slot, id, opts) {
    var M = window.HvMaterials;
    var armour = isArmour(slot);
    return Promise.all([M.load(slot, id), json("/data/levels/upgrades.json").catch(function () { return { extra: {} }; }),
      window.HvGameIcons ? window.HvGameIcons.load() : null,
      armour ? Promise.all([armourSlot(slot), rules()]) : null]).then(function (res) {
      var names = res[0].names, iconData = res[2];
      var fam = family(names, (res[1].extra || {})[slot], id);
      // each piece's own chunk (its upgrade rows) and stats
      return Promise.all(fam.nodes.map(function (n) {
        return Promise.all([chunkOf(slot, n), armour ? Promise.resolve(res[3][0].piece(n)) : weapon(slot, n)]);
      })).then(function (per) {
        var info = {};
        fam.nodes.forEach(function (n, i) { info[n] = { data: per[i][0], stats: per[i][1] }; });
        return draw(slot, id, fam, info, armour ? res[3][1] : null, iconData, opts || {});
      });
    });
  }

  /* The key change from piece a to piece b in a few characters: armour its defence at the top level ("+23 def"),
     else slots or the first other change; a weapon its attack as shown ("+40 atk"), else element, affinity, slots. */
  function badgeText(R, a, b) {
    if (!a || !b) return "";
    if (R) {
      var la = levels(R, a), lb = levels(R, b);
      var dm = lb[lb.length - 1].defence - la[la.length - 1].defence;
      if (dm) return signed(dm) + " def";
      var sm = lb[lb.length - 1].slots - la[la.length - 1].slots;
      if (sm) return signed(sm) + (Math.abs(sm) === 1 ? " slot" : " slots");
      var d = armourDiff(R, a, b);
      return d.length ? d[0] : "";
    }
    if (b.shown !== a.shown) return signed(b.shown - a.shown) + " atk";
    var ek = b.element ? "element" : b.status ? "status" : "";
    if (ek && a[ek] === b[ek] && b[ek + "Value"] !== a[ek + "Value"]) return b[ek] + " " + signed((b[ek + "Value"] - a[ek + "Value"]) * 10);
    if (ek && a[ek] !== b[ek]) return b[ek];
    if (b.affinity !== a.affinity) return signed(b.affinity - a.affinity) + "% aff";
    if (b.slots !== a.slots) return signed(b.slots - a.slots) + " slot";
    var w = weaponDiff(a, b);
    return w.length ? w[0] : "";
  }

  function draw(slot, id, fam, info, R, iconData, opts) {
    var M = window.HvMaterials;
    var box = el("div", "eq-tree-box");
    var count = fam.nodes.length;
    var ui = { whole: !!opts.whole, open: {}, expanded: {}, pathOpen: false };
    function nameOf(n) {
      var e = info[n] && info[n].data.names[n];
      return e ? e[0] : info[n] && info[n].stats ? info[n].stats.name : "Piece " + n;
    }
    function kidsOf(n) { return (fam.kids[n] || []).filter(function (c) { return info[c]; }); }
    function below(n) {
      var seen = {}, k = 0;
      (function walk(list) {
        list.forEach(function (c) { if (seen[c] || !info[c]) return; seen[c] = true; k++; walk(fam.kids[c] || []); });
      })(kidsOf(n));
      return k;
    }
    // open: the pieces whose upgrades are shown. Focus: the piece shown and its branches FOCUS_DEPTH steps deep;
    // whole family: every piece.
    function openFrom(n, steps) {
      var seen = {};
      (function walk(x, d) {
        if (seen[x] || d >= steps) return;
        seen[x] = true;
        ui.open[x] = true;
        kidsOf(x).forEach(function (c) { walk(c, d + 1); });
      })(n, 0);
    }
    function resetOpen() {
      ui.open = {};
      if (ui.whole) fam.nodes.forEach(function (n) { ui.open[n] = true; });
      else openFrom(id, FOCUS_DEPTH);
    }
    resetOpen();

    // a piece's own link (its page); with opts.onOpen a plain click shows it in place instead (a middle click, or a
    // click with a modifier key, still opens the page)
    function openControl(n, cls, text) {
      var a = el("a", cls, text);
      a.href = "/equipment.html?slot=" + slot + "&id=" + n;
      if (opts.onOpen) {
        a.addEventListener("click", function (e) {
          if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          opts.onOpen(n, a);
        });
      }
      return a;
    }

    if (count === 1) {
      box.appendChild(el("p", "note-text", "Nothing is upgraded into this piece and it upgrades into nothing: it is the whole line."));
    }

    // "Comes from": the first parents, first made first (a long path folds its middle behind "…"), and other parents
    var from = el("div", "eq-from");
    function drawFrom() {
      from.textContent = "";
      from.hidden = ui.whole || !fam.up.length;
      if (from.hidden) return;
      from.appendChild(el("span", "eq-from-label", "Comes from"));
      var ol = from.appendChild(el("ol", "eq-line"));
      var list = fam.up.slice(), short = !ui.pathOpen && list.length > PATH_SHORT;
      list.forEach(function (p, i) {
        if (short && i > 0 && i < list.length - 2) {
          if (i === 1) {
            var more = el("button", "eq-from-more", "… " + (list.length - 3) + " more");
            more.type = "button";
            more.title = "Show every step";
            more.addEventListener("click", function () { ui.pathOpen = true; drawFrom(); });
            ol.appendChild(el("li")).appendChild(more);
          }
          return;
        }
        ol.appendChild(el("li")).appendChild(openControl(p, "eq-from-piece", nameOf(p)));
      });
      ol.appendChild(el("li", "eq-line-here", nameOf(id)));
      var others = (fam.parents[id] || []).filter(function (p) { return fam.up[fam.up.length - 1] !== p && info[p]; });
      if (others.length) {
        var also = from.appendChild(el("p", "note-text eq-from-also"));
        also.appendChild(document.createTextNode("Also upgraded from "));
        others.forEach(function (p, i) {
          if (i) also.appendChild(document.createTextNode(", "));
          also.appendChild(openControl(p, "eq-from-piece", nameOf(p)));
        });
      }
    }
    box.appendChild(from);

    var bar = el("div", "eq-tree-bar");
    var wholeBtn = el("button", "ghost-btn small eq-whole");
    wholeBtn.type = "button";
    wholeBtn.addEventListener("click", function () { ui.whole = !ui.whole; resetOpen(); redraw(); });
    var summary = el("span", "note-text eq-tree-note");
    bar.appendChild(summary);
    bar.appendChild(wholeBtn);
    if (count > 1) box.appendChild(bar);

    var scroll = box.appendChild(el("div", "eq-scroll"));
    var grid = scroll.appendChild(el("div", "eq-grid"));
    grid.setAttribute("role", "tree");
    grid.setAttribute("aria-label", "Upgrade tree");

    // one compact piece; parent: the piece before it in this drawing (null for the top one); again: drawn elsewhere
    function node(n, parent, depth, again) {
      var cell = el("div", "eq-n");
      cell.setAttribute("role", "treeitem");
      cell.dataset.id = String(n);
      cell.style.setProperty("--d", String(depth));
      var card = cell.appendChild(el("div", "eq-n-card" + (n === id ? " is-here" : "")));
      var row = card.appendChild(el("div", "eq-n-row"));
      var detailId = "eq-d-" + slot + "-" + id + "-" + n + "-" + (parent === null ? "top" : parent);
      var t = row.appendChild(el("button", "eq-n-toggle"));
      t.type = "button";
      t.setAttribute("aria-expanded", String(!!ui.expanded[n + ":" + parent]));
      t.setAttribute("aria-controls", detailId);
      // the model's small picture (js/models.js; part of the toggle, so a tap opens the step as before)
      if (window.HvModels) t.appendChild(window.HvModels.picture(slot, n, { size: "tree", open: false }));
      if (window.HvGameIcons) t.appendChild(window.HvGameIcons.equipmentIcon(iconData, isArmour(slot) ? { id: n, slot: slot } : { id: n, kind: slot }, "gi-small"));
      t.appendChild(el("span", "eq-n-name", nameOf(n)));
      var stats = info[n].stats, e = info[n].data.names[n];
      t.appendChild(el("span", "eq-n-rar", "R" + (stats ? stats.rarity : e ? e[1] : "?")));
      var ps = parent !== null && info[parent] ? info[parent].stats : null;
      var badge = badgeText(R, ps, stats);
      if (badge) t.appendChild(el("span", "eq-badge" + (/^[−-]/.test(badge) ? " is-down" : ""), badge));
      if (n === id) t.appendChild(el("span", "eq-here-tag", "this piece"));
      var kids = again ? [] : kidsOf(n);
      if (kids.length && !ui.open[n]) {
        var k = below(n);
        var more = row.appendChild(el("button", "eq-n-more", "+" + k));
        more.type = "button";
        more.title = "Show the " + k + (k === 1 ? " upgrade" : " upgrades") + " after " + nameOf(n);
        more.setAttribute("aria-label", more.title);
        more.addEventListener("click", function () { openFrom(n, FOCUS_DEPTH); redraw(n); });
      }
      var detail = card.appendChild(el("div", "eq-n-detail"));
      detail.id = detailId;
      detail.hidden = !ui.expanded[n + ":" + parent];
      t.addEventListener("click", function () {
        var open = detail.hidden;
        if (open && !detail.firstChild) fillDetail(detail, n, parent);
        detail.hidden = !open;
        ui.expanded[n + ":" + parent] = open;
        t.setAttribute("aria-expanded", String(open));
      });
      if (!detail.hidden) fillDetail(detail, n, parent);
      if (again) card.appendChild(el("p", "note-text eq-node-again", "Its upgrades are shown under its other parent."));
      return cell;
    }

    function fillDetail(box2, n, parent) {
      var stats = info[n].stats;
      box2.appendChild(el("p", "eq-node-stats", stats ? (R ? armourSummary(R, stats) : weaponSummary(stats)) : "Stats unknown"));
      var from2 = parent !== null ? parent : n === id && fam.up.length ? fam.up[fam.up.length - 1] : null;
      if (from2 !== null && info[from2]) {
        var step = box2.appendChild(el("div", "eq-node-step"));
        var row = stepOf(info[n].data.entry, from2);
        var label = step.appendChild(el("p", "eq-step-head"));
        label.appendChild(document.createTextNode("Upgrade from " + nameOf(from2)));
        if (row && row[3] !== null && row[3] !== undefined) label.appendChild(el("span", "where-facts", " · " + num(row[3]) + " zenny"));
        if (row) step.appendChild(M.mats(info[n].data, row[2]));
        else step.appendChild(el("p", "note-text", "Materials unknown"));
        var ps = info[from2].stats;
        if (stats && ps) {
          var diff = R ? armourDiff(R, ps, stats) : weaponDiff(ps, stats);
          step.appendChild(el("p", "eq-delta", diff.length ? diff.join(", ") : "No stat changes"));
        }
      } else if (info[n].data.entry && info[n].data.entry.make && info[n].data.entry.make.length) {
        box2.appendChild(el("p", "note-text", "Made at the smithy (its materials are under Materials on its page)."));
      }
      if (n !== id) {
        var act = box2.appendChild(el("p", "eq-n-actions"));
        act.appendChild(openControl(n, "ghost-btn small eq-n-open", opts.onOpen ? "Show this piece" : "Open its page"));
      }
    }

    // places the visible pieces: a piece's first upgrade on its row in the next column, the others on new rows; the
    // lines between a piece and its upgrades are the cells' borders (css: data-conn) and fillers in the empty rows
    function redraw(keep) {
      var keepTop = null;
      if (keep !== undefined) {
        var before = grid.querySelector('.eq-n[data-id="' + keep + '"]');
        if (before) keepTop = before.getBoundingClientRect().top;
      }
      grid.textContent = "";
      var drawn = {}, row = 0, cols = 1, fillers = [], shown = 0;
      function place(n, parent, depth, conn) {
        var again = !!drawn[n];
        drawn[n] = true;
        shown++;
        var cell = node(n, parent, depth, again);
        cell.style.gridRow = String(row + 1);
        cell.style.gridColumn = String(depth + 1);
        if (conn) cell.dataset.conn = conn;
        cols = Math.max(cols, depth + 1);
        grid.appendChild(cell);
        if (again || !ui.open[n]) return;
        var kids = kidsOf(n), kidRows = [];
        kids.forEach(function (c, i) {
          if (i) row++;
          kidRows.push(row);
          place(c, n, depth + 1, kids.length === 1 ? "only" : !i ? "first" : i === kids.length - 1 ? "last" : "mid");
        });
        for (var i = 1; i < kidRows.length; i++) {
          for (var r = kidRows[i - 1] + 1; r < kidRows[i]; r++) fillers.push({ row: r, col: depth + 2 });
        }
      }
      var top = ui.whole ? fam.root : id;
      place(top, null, 0, "");
      // fillers: the rows between two upgrades of one piece carry the line down their column
      fillers.forEach(function (f) {
        var v = el("div", "eq-fill");
        v.setAttribute("aria-hidden", "true");
        v.style.gridRow = String(f.row + 1);
        v.style.gridColumn = String(f.col);
        grid.appendChild(v);
      });
      grid.style.setProperty("--cols", String(cols));
      summary.textContent = ui.whole ? "The whole family: " + count + " pieces." :
        shown < count ? "This piece and what it upgrades into (" + shown + " of " + count + " pieces in its family)." : "";
      wholeBtn.textContent = ui.whole ? "Only this piece's upgrades" : "Show the whole family (" + count + ")";
      wholeBtn.hidden = !ui.whole && shown >= count && !fam.up.length;
      wholeBtn.setAttribute("aria-pressed", String(ui.whole));
      drawFrom();
      if (keepTop !== null) {
        var after = grid.querySelector('.eq-n[data-id="' + keep + '"]');
        if (after) window.scrollBy({ top: after.getBoundingClientRect().top - keepTop, behavior: "instant" });
      }
    }
    redraw();
    return box;
  }

  window.HvLevels = {
    armourSlot: armourSlot, armourPiece: armourPiece, rules: rules, levels: levels, levelsIndex: levelsIndex,
    armourSteps: armourSteps, levelTable: levelTable, levelUpZenny: levelUpZenny, armourFacts: armourFacts, armourDiff: armourDiff,
    armourSummary: armourSummary, rankText: rankText, kindText: kindText, skillText: skillText, RES: RES,
    weapon: weapon, weaponDiff: weaponDiff, weaponSummary: weaponSummary, evoLevels: evoLevels,
    family: family, tree: tree, badgeText: badgeText, isArmour: isArmour
  };
})();
