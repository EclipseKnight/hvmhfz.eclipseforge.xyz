/* Sources: /sources.html, every place items come from on Hunsterverse (data/sources/index.json, from
   dev/make-source-data.py), grouped (shops, gacha, events and gifts, Sky Corridor, crafting, exchanges, quests),
   after the counters and people that give quests ("counters", dev/make-quest-counters.py), each with how many items it gives, who has it (data/places.json) and linking to its page /source.html?id=. The box filters by name and person as you type
   (?q= stays in the address). */
(function () {
  "use strict";

  var view = document.getElementById("sources-view");
  var input = document.getElementById("sources-q");
  var count = document.getElementById("sources-count");

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function num(n) { return Number(n).toLocaleString("en-US"); }
  function plural(n, one) { return num(n) + " " + one + (n === 1 ? "" : "s"); }

  /* Who runs it: portrait and name, linked to the place in the guide (data/places.json, dev/make-places.py). */
  function whoCell(place) {
    var td = el("td", "sources-who");
    if (!place) { td.textContent = "-"; return td; }
    var link = td.appendChild(el("a"));
    link.href = place.page;
    if (place.who) {
      var face = link.appendChild(el("img"));
      face.src = "/assets/guide/places/people/" + place.who + ".webp?v=2";
      face.alt = "";
      face.width = 32;
      face.height = 40;
      face.loading = "lazy";
    }
    link.appendChild(el("span", null, place.title));
    return td;
  }

  /* One table: a panel of rows {id, name, n: how many it gives, cur: currency (none: no such column), place, about}. */
  function group(id, title, note, about, heads, list, rows) {
    var panel = el("section", "panel sources-group");
    panel.id = "group-" + id;
    var head = el("div", "panel-head");
    head.appendChild(el("h2", null, title));
    head.appendChild(el("span", "panel-head-note", note));
    panel.appendChild(head);
    panel.appendChild(el("p", "note-text", about));
    var table = panel.appendChild(el("div", "table-wrap")).appendChild(el("table", "data-table sticky-first sources-table"));
    var tr = table.appendChild(el("thead")).appendChild(el("tr"));
    heads.forEach(function (h) { tr.appendChild(el("th", h[1] || null, h[0])); });
    var body = table.appendChild(el("tbody"));
    list.forEach(function (s) {
      var row = body.appendChild(el("tr"));
      row.appendChild(el("td")).appendChild(el("a", null, s.name)).href = "/source.html?id=" + encodeURIComponent(s.id);
      row.appendChild(el("td", "num", num(s.n))).dataset.sort = s.n;
      if (s.cur !== undefined) row.appendChild(el("td", null, s.cur || "-"));
      row.appendChild(whoCell(s.place));
      row.appendChild(el("td", null, s.about || ""));
      row.dataset.hay = (s.name + " " + title + " " + (s.cur || "") + " " + (s.place ? s.place.title : "")).toLowerCase();
      rows.push([row, panel]);
    });
    view.appendChild(panel);
  }

  function render(data, where) {
    view.textContent = "";
    var rows = [];
    var counters = data.counters || [];
    if (counters.length) {
      group("counters", "Quest counters", plural(counters.length, "counter"), "Who gives quests, and every quest on their lists.",
        [["Counter"], ["Quests", "num"], ["Who has it"], ["What it is"]],
        counters.map(function (c) { return { id: c[0], name: c[1], n: c[2], about: c[3], place: where.places[c[0]] }; }), rows);
    }
    (data.groups || []).forEach(function (g) {
      var mine = (data.sources || []).filter(function (s) { return s[2] === g[0]; });
      if (!mine.length) return;
      group(g[0], g[1], plural(mine.length, "source"), g[2],
        [["Source"], ["Items", "num"], ["Currency"], ["Who has it"], ["What it is"]],
        mine.map(function (s) { return { id: s[0], name: s[1], n: s[4], cur: s[3], about: s[5], place: where.places[where.sources[s[0]]] }; }), rows);
    });
    if (data.taken) {
      view.appendChild(el("p", "note-text", "From the server's shops, events and quest lists as of " + data.taken +
        ", and the game's own tables. An item's page lists every way to get it."));
    }

    function filter() {
      var q = input.value.trim().toLowerCase();
      var shown = 0, open = {};
      rows.forEach(function (r) {
        var ok = !q || q.split(/\s+/).every(function (w) { return r[0].dataset.hay.indexOf(w) !== -1; });
        r[0].hidden = !ok;
        if (ok) { shown++; open[r[1].id] = true; }
      });
      rows.forEach(function (r) { r[1].hidden = !open[r[1].id]; });
      count.textContent = (q ? shown + " of " : "") + rows.length + " sources";
      var p = new URLSearchParams(location.search);
      if (q) p.set("q", input.value.trim()); else p.delete("q");
      var text = p.toString();
      history.replaceState(null, "", location.pathname + (text ? "?" + text : "") + location.hash);
    }
    if (window.enhanceSortableTables) window.enhanceSortableTables(view);
    input.value = new URLSearchParams(location.search).get("q") || "";
    input.addEventListener("input", filter);
    filter();
  }

  function load() {
    fetch("/data/sources/index.json").then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (data) {
      // who and where is an extra: without it the list shows everything else
      return fetch("/data/places.json").then(function (r) { return r.json(); }).catch(function () { return { places: {}, sources: {} }; })
        .then(function (where) { render(data, where); });
    }).catch(function () {
      view.textContent = "";
      view.appendChild(el("p", "empty-state", "The list of sources could not be loaded."));
      var b = el("button", "ghost-btn small", "Try again");
      b.type = "button";
      b.addEventListener("click", load);
      view.appendChild(b);
    });
  }
  load();
})();
