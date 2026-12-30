/* The quests a counter or person gives: /source.html?id=<counter> (js/source.js calls HvSourceQuests.render for an id of
   "counters" in data/sources/index.json). Data: data/sources/quests/<counter>.json, dev/make-quest-counters.py.
   The headings are the game's own menu: one fold each, only the first open, filled when it opens, 50 rows a page
   (js/pager.js). A search (?q=) or a rank (?rank=) shows one list of the matching quests instead, with where each is in the
   menu. Two parts for somebody who also has item lists: Quests here, Items links those lists (data/places.json). */
(function () {
  "use strict";

  var PAGE = 50;
  var FORMS = ["Zenith", "Supremacy", "Hardcore", "Musou"];

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function link(text, href) { var a = el("a", null, text); a.href = href; return a; }
  function count(n, one) { return Number(n).toLocaleString("en-US") + " " + one + (n === 1 ? "" : "s"); }
  function idOf(row) { return Array.isArray(row) ? row[0] : row; }

  /* Every quest row under a part, each with the headings above it. */
  function rowsOf(part, above) {
    var path = above.concat(part.t);
    if (part.parts) return part.parts.reduce(function (all, p) { return all.concat(rowsOf(p, path)); }, []);
    return (part.rows || []).map(function (r) { return { row: r, path: path, say: part.say }; });
  }

  /* One quest: name, rank, main target, and what it needs. path: where it is in the menu (only in a search). */
  function questRow(data, row, chapters, path) {
    var id = idOf(row), more = Array.isArray(row) ? row[1] : {}, quest = data.quests[id];
    var tr = el("tr"), name = el("td", "sq-name"), rank = el("td", "sq-rank", quest[1] || "-");
    if (chapters) tr.appendChild(el("td", "sq-chapter", more.ch ? (more.ch.length > 1 ? "Chapters " : "Chapter ") + more.ch.join(", ") : "-"));
    name.appendChild(link(quest[0], "/quest.html?id=" + id));
    if (quest[3]) name.appendChild(el("span", "badge sq-badge", quest[3]));
    if (more.unsure) name.appendChild(el("span", "badge sq-badge sq-unsure", "Unconfirmed"));
    if (path) name.appendChild(el("span", "sq-more", path));
    if (more.say) name.appendChild(el("span", "sq-more", more.say));
    tr.appendChild(name);
    if (quest[4]) rank.appendChild(el("span", "sq-more", "needs " + quest[4]));
    tr.appendChild(rank);
    tr.appendChild(el("td", "sq-target", quest[2] || "-"));
    return tr;
  }

  function questTable(label, chapters) {
    var table = el("table", "data-table sq-table" + (chapters ? " has-chapters" : "")), tr = el("tr");
    table.setAttribute("aria-label", label);
    (chapters ? ["Chapter"] : []).concat("Quest", "Rank", "Main target").forEach(function (h) {
      tr.appendChild(el("th", null, h)).scope = "col";
    });
    table.appendChild(el("thead")).appendChild(tr);
    table.appendChild(el("tbody"));
    return table;
  }

  function fillRows(box, data, part) {
    var chapters = part.rows.some(function (r) { return r[1] && r[1].ch; });
    var table = box.appendChild(questTable(part.t, chapters)), nav = el("nav");
    var rows = part.rows.map(function (r) { return questRow(data, r, chapters); });
    if (rows.length <= PAGE) { rows.forEach(function (tr) { table.tBodies[0].appendChild(tr); }); return; }
    box.appendChild(nav);
    window.HvPager.table(table, nav, { size: PAGE, label: part.t + " pages", noun: "quests" }).rows(rows);
  }

  /* The folds of a level; more than a page of them (the Veteran series) come in pages too. */
  function fillFolds(box, data, parts, openFirst, level) {
    var list = box.appendChild(el("div", "sq-folds")), nav = el("nav"), pager = null;
    function draw() {
      var from = pager ? pager.start() : 0;
      list.textContent = "";
      parts.slice(from, pager ? pager.end() : parts.length).forEach(function (p, i) {
        list.appendChild(fold(data, p, openFirst && !from && !i, level));
      });
    }
    if (parts.length > PAGE) {
      box.appendChild(nav);
      pager = window.HvPager.create(nav, { size: 25, label: "Pages of the list", noun: "series", scrollTo: list, onChange: draw });
      pager.total(parts.length);
    }
    draw();
  }

  function fill(box, data, part, level) {
    if (part.say) box.appendChild(el("p", "note-text", part.say + "."));
    if (part.parts) { fillFolds(box, data, part.parts, true, level + 1); return; }
    if (part.items) {                               // trades, no quests: what they are called, and where the items are listed
      box.appendChild(el("p", "note-text")).appendChild(link("What you pay and what you get", "/source.html?id=" + part.items));
      var names = box.appendChild(el("ul", "sq-trades"));
      part.names.forEach(function (n) { names.appendChild(el("li", null, n)); });
    } else if (part.rows.length) fillRows(box, data, part);
  }

  function fold(data, part, open, level) {
    var node = el("details", "fold sq-fold"), head = node.appendChild(el("summary")), body = node.appendChild(el("div", "sq-body"));
    head.appendChild(el(level ? "h4" : "h3", null, part.t));
    head.appendChild(el("span", "fold-hint", part.items ? count(part.names.length, "trade") : part.n ? count(part.n, "quest") : "no quests of its own"));
    function once() { if (!body.firstChild) fill(body, data, part, level); }
    node.addEventListener("toggle", function () { if (node.open) once(); });
    if (open) { node.open = true; once(); }
    return node;
  }

  /* The ranks and kinds this counter has, in the order of the game's ranks. */
  function rankFilter(data) {
    var ranks = {}, forms = {}, select = el("select");
    Object.keys(data.quests).forEach(function (id) {
      var q = data.quests[id];
      if (q[1]) ranks[q[1]] = true;
      if (q[3]) forms[q[3]] = true;
    });
    function option(value, text) { var o = el("option", null, text); o.value = value; return o; }
    select.appendChild(option("", "Every rank"));
    var order = ["HR", "G★", "Zenith"];
    function place(r) { var at = order.findIndex(function (o) { return r.indexOf(o) === 0; }); return at < 0 ? order.length : at; }
    [["Rank", Object.keys(ranks).sort(function (a, b) { return place(a) - place(b) || a.localeCompare(b, "en", { numeric: true }); })],
      ["Kind", FORMS.filter(function (f) { return forms[f]; })]].forEach(function (g) {
      if (!g[1].length) return;
      var group = select.appendChild(el("optgroup"));
      group.label = g[0];
      g[1].forEach(function (v) { group.appendChild(option(v, v)); });
    });
    return select;
  }

  function field(label, cls, input) {
    var node = el("label", cls);
    node.appendChild(el("span", "search-label", label));
    node.appendChild(input);
    return node;
  }

  function questsPanel(data) {
    var panel = el("section", "panel sq-quests"), tools = panel.appendChild(el("div", "toolbar"));
    panel.id = "quests";
    var input = el("input"), select = rankFilter(data), note = el("span", "toolbar-note");
    input.type = "search";
    input.placeholder = "Name, monster or quest number";
    tools.appendChild(field("Find a quest", "search", input));
    tools.appendChild(field("Rank", "sq-rank-filter", select));
    note.setAttribute("aria-live", "polite");
    tools.appendChild(note);
    var menu = panel.appendChild(el("div", "sq-menu")), found = panel.appendChild(el("div", "sq-found"));
    fillFolds(menu, data, data.parts, true, 0);

    /* one row for each quest, with every place it has in this menu */
    var all = {}, order = [];
    data.parts.forEach(function (p) {
      rowsOf(p, []).forEach(function (r) {
        var id = idOf(r.row);
        if (!all[id]) { all[id] = { rows: [], paths: [] }; order.push(id); }
        all[id].rows.push(r);
        all[id].paths.push(r.path.join(" > "));
      });
    });
    order.forEach(function (id) {
      var q = data.quests[id], official = window.HvNames ? window.HvNames.show : String;
      all[id].hay = [id, q[0], official(q[0]), q[2], official(q[2] || ""), all[id].paths.join(" ")].join(" ").toLowerCase();
    });
    var table = null, paged = null;
    function filter() {
      var text = input.value.trim(), rank = select.value, asked = !!(text || rank);
      var parts = text.toLowerCase().split(/\s+/);
      menu.hidden = asked;
      found.hidden = !asked;
      if (asked) {
        if (!table) {
          table = found.appendChild(questTable("Quests found", false));
          paged = window.HvPager.table(table, found.appendChild(el("nav")), { size: PAGE, label: "Quests found, pages", noun: "quests" });
        }
        var hits = order.filter(function (id) {
          var q = data.quests[id];
          return (!rank || q[1] === rank || q[3] === rank) && parts.every(function (w) { return all[id].hay.indexOf(w) !== -1; });
        });
        var none = el("tr");
        none.appendChild(el("td", "empty-cell", "No quest here matches that.")).colSpan = 3;
        paged.rows(hits.map(function (id) {
          // a place known for sure says more than an unconfirmed one
          var first = all[id].rows.find(function (r) { return !(r.row[1] && r.row[1].unsure); }) || all[id].rows[0];
          var more = Object.assign({}, Array.isArray(first.row) ? first.row[1] : {});
          more.say = [first.say, more.say].filter(Boolean).join(". ");
          return questRow(data, [id, more], false, all[id].paths.join(" · "));
        }), { reset: true, empty: none });
        note.textContent = hits.length.toLocaleString("en-US") + " of " + count(data.n, "quest");
      } else note.textContent = count(data.n, "quest");
      var query = new URLSearchParams(location.search);
      if (text) query.set("q", text); else query.delete("q");
      if (rank) query.set("rank", rank); else query.delete("rank");
      history.replaceState(history.state, "", location.pathname + (query.toString() ? "?" + query : "") + location.hash);
    }
    var asked = new URLSearchParams(location.search);
    input.value = asked.get("q") || "";
    select.value = asked.get("rank") || "";
    if (select.selectedIndex < 0) select.value = "";
    input.addEventListener("input", filter);
    select.addEventListener("change", filter);
    filter();
    return panel;
  }

  /* Quests players made are on the same counters, but not in these lists: their names, linked to their boards. */
  function customNote(data, custom) {
    var mine = Object.keys(custom || {}).filter(function (id) {
      return custom[id][2].split(" or ").some(function (path) { return data.menus.indexOf(path.split(" > ")[0]) !== -1; });
    });
    var p = el("p", "note-text sq-custom", "Quests made by players are not in this list. ");
    if (mine.length) {
      p.appendChild(document.createTextNode("At this counter now: "));
      mine.forEach(function (id, i) {
        if (i) p.appendChild(document.createTextNode(", "));
        p.appendChild(link(custom[id][0] || "quest " + id, "/quest.html?id=" + id));
      });
      p.appendChild(document.createTextNode(". "));
    }
    p.appendChild(document.createTextNode("Make your own with the "));
    p.appendChild(link("Quest builder", "/quest-editor.html"));
    p.appendChild(document.createTextNode("."));
    return p;
  }

  /* view: the page; data: the counter's file; index: data/sources/index.json; places: data/places.json;
     placeBox: js/source.js's box with the picture, the portrait and the way there. */
  function render(view, data, index, places, placeBox) {
    var head = el("header", "page-head");
    head.appendChild(el("p", "kicker", "Quest counter"));
    head.appendChild(el("h1", null, data.name));
    head.appendChild(el("p", "page-sub", data.about + " " + count(data.n, "quest") + "."));
    view.appendChild(head);

    var lists = (index.sources || []).filter(function (s) { return places.sources[s[0]] === data.id; });
    if (lists.length) {
      var tabs = view.appendChild(el("nav", "chips sq-parts"));
      tabs.setAttribute("aria-label", "On this page");
      tabs.appendChild(link("Quests (" + data.n.toLocaleString("en-US") + ")", "#quests")).className = "chip";
      tabs.appendChild(link("Items (" + count(lists.length, "list") + ")", "#items")).className = "chip";
    }
    var place = places.places[data.id];
    if (place) view.appendChild(placeBox(place));
    var also = Object.keys(places.quests || {}).filter(function (p) { return places.quests[p].indexOf(data.id) !== -1 && p !== data.id && places.places[p]; });
    var quests = questsPanel(data);
    if (also.length) {
      var p = quests.insertBefore(el("p", "note-text sq-also", "The same quests in your Guild Hall: "), quests.firstChild);
      also.forEach(function (id, i) {
        if (i) p.appendChild(document.createTextNode(", "));
        p.appendChild(link(places.places[id].title + " (" + places.places[id].room + ")", places.places[id].page));
      });
      p.appendChild(document.createTextNode("."));
    }
    quests.appendChild(customNote(data, index.custom));
    view.appendChild(quests);
    if (lists.length) {
      var items = view.appendChild(el("section", "panel sq-items"));
      items.id = "items";
      items.appendChild(el("h2", null, "Items"));
      var ul = items.appendChild(el("ul"));
      lists.forEach(function (s) {
        var li = ul.appendChild(el("li"));
        li.appendChild(link(s[1], "/source.html?id=" + s[0]));
        li.appendChild(el("span", "sq-more", count(s[4], "item") + (s[3] ? ", prices in " + s[3] : "")));
      });
    }
  }

  window.HvSourceQuests = { render: render };
})();
