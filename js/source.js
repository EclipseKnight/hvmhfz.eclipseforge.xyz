/* One item source: /source.html?id=<source id> (a shop tab, a gacha, an event, a Sky Corridor district, a crafting
   table...). Data from dev/make-source-data.py: data/sources/index.json (names, groups) and data/sources/<id>.json
   (every item it gives with quantity, price, chance, limits and materials); item names and icons from
   data/items/index.json. The table filters as you type (?q= stays in the address) and sorts by any column
   (js/tablesort.js), 50 rows to a page (js/pager.js). A shop or counter shows who runs it and where (data/places.json).
   The id of a quest counter ("counters" in the index) shows the quests it gives instead: js/source-quests.js. Each item links to its page, whose "Where to get it" links back here. */
(function () {
  "use strict";

  var view = document.getElementById("source-view");
  // Monster names: Current / Official (js/names.js): the view is swapped as it fills, item names (.src-mat) with
  // the item rule; gear pieces are marked data-names-keep (gear names never change).
  if (window.HvNames) window.HvNames.watch(view, ".src-mat");

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function json(path) {
    return fetch(path).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function num(n) { return Number(n).toLocaleString("en-US"); }
  function pct(v) { return (Math.round(v * 1000) / 1000) + "%"; }

  function fail(message, retry) {
    view.textContent = "";
    view.appendChild(el("p", "empty-state", message));
    var p = el("p", "note-text");
    if (retry) {
      var b = el("button", "ghost-btn small", "Try again");
      b.type = "button";
      b.addEventListener("click", function () { location.reload(); });
      p.appendChild(b);
      p.appendChild(document.createTextNode(" "));
    }
    p.appendChild(el("a", null, "All sources")).href = "/sources.html";
    view.appendChild(p);
  }

  function itemCell(id, items, qty) {
    var row = items[id];
    var a = el("a", "src-mat");
    a.href = "/item.html?id=" + id;
    if (row && row[2]) {
      var img = el("img");
      img.src = "/assets/icons/1x/" + row[2] + ".png";
      img.alt = "";
      img.loading = "lazy";
      a.appendChild(img);
    }
    a.appendChild(el("span", null, (row ? row[1] : "Item " + id) + (qty ? " x" + qty : "")));
    return a;
  }

  /* Who runs this source and where: picture of the place, portrait, map with a pin and the way there
     (data/places.json, written by dev/make-places.py; css/places.css). A source without a place gets no box. */
  function placePicture(name, alt, sizes, wide, tall) {
    var img = el("img");
    img.srcset = "/assets/guide/places/" + name + "-" + wide[0] + ".webp?v=2 " + wide[0] + "w, /assets/guide/places/" + name + ".webp?v=2 " + wide[1] + "w";
    img.sizes = sizes;
    img.src = "/assets/guide/places/" + name + "-" + wide[0] + ".webp?v=2";
    img.alt = alt;
    img.width = wide[1];
    img.height = tall;
    img.loading = "lazy";
    img.decoding = "async";
    return img;
  }

  /* counter: the row of the quest counter this person also is, on the page of one of its item lists */
  function placeBox(place, counter) {
    var box = el("section", "panel src-place");
    box.setAttribute("aria-labelledby", "src-place-title");
    if (place.pic) {
      var view = box.appendChild(el("figure", "src-view"));
      view.appendChild(placePicture(place.pic, place.title + " (" + place.room + ")", "(max-width:760px) 92vw, 460px", [800, 1600], 900));
      view.appendChild(el("figcaption", null, place.title + ". Drawn from the game's files."));
    }
    var who = box.appendChild(el("div", "src-who"));
    if (place.who) {
      var face = el("img");
      face.src = "/assets/guide/places/people/" + place.who + ".webp?v=2";
      face.alt = place.title + ", up close";
      face.width = 320;
      face.height = 400;
      face.loading = "lazy";
      who.appendChild(face);
    }
    var text = who.appendChild(el("div"));
    text.appendChild(el("h2", null, place.title)).id = "src-place-title";
    text.appendChild(el("p", null, place.how));
    text.appendChild(el("p")).appendChild(el("a", null, "See it in the guide")).href = place.page;
    if (counter) text.appendChild(el("p")).appendChild(el("a", null, "All " + num(counter[2]) + " quests of this counter")).href = "/source.html?id=" + counter[0];
    if (place.map) {
      var map = box.appendChild(el("div", "src-map"));
      map.appendChild(placePicture(place.map, "Map with a pin where to find " + place.title, "220px", [700, 1200], place.tall));
      var pin = map.appendChild(el("span", "pl-pin", "\u25CF"));
      pin.setAttribute("aria-hidden", "true");
      pin.style.left = place.pin[0] + "%";
      pin.style.top = place.pin[1] + "%";
    }
    return box;
  }

  /* The columns a source's rows use, in this order; a column shows only when a row has a value for it. */
  var COLUMNS = [
    ["qty", "Qty", "num"], ["price", "Price", "num"], ["chance", "Chance", "num"], ["quests", "Quests", "num"],
    ["when", "When"], ["gate", "Rank"], ["limit", "Limit", "num"], ["mats", "Made from"], ["note", "Note"],
    ["badges", "Badge"]
  ];

  function start(src) {
    document.title = src.name + " · Hunsterverse";
    if (window.HvCrumbs) window.HvCrumbs.item(src.name);
    // the address bar shows the source's share page, which previews as this source (js/share.js)
    if (window.HvShare) window.HvShare.write(new URL(location.href), "source", src.id, ["id"]);
    var placeholder = document.getElementById("source-head");
    if (placeholder) placeholder.hidden = true;
    view.textContent = "";
  }

  function render(src, groups, items, place, counter) {
    start(src);
    var head = el("header", "page-head");
    head.appendChild(el("p", "kicker", groups[src.group] || "Source"));
    head.appendChild(el("h1", null, src.name));
    var distinct = {};
    src.rows.forEach(function (r) { distinct[r.item || r.name] = true; });
    var songs = !src.rows[0].item; // the Diva shop sells Song Skills, no items
    var n = Object.keys(distinct).length;
    head.appendChild(el("p", "page-sub", (src.about ? src.about + " " : "") + num(n) + (songs ? " Song Skills" : n === 1 ? " item" : " items") +
      (src.cur ? ", prices in " + src.cur : "") + "."));
    if (src.guide) { // [address, words]: the page that explains it
      var more = head.appendChild(el("p", "page-sub"));
      more.appendChild(el("a", null, src.guide[1])).href = src.guide[0];
    }
    view.appendChild(head);
    if (place) view.appendChild(placeBox(place, counter));
    // the rows that differ on our server, before the list (js/hv-values.js, data/hv/sources.json)
    if (window.HvValues) view.appendChild(window.HvValues.mount("source", src.id));

    var cols = COLUMNS.filter(function (c) {
      return src.rows.some(function (r) {
        if (c[0] === "mats") return (r.mats && r.mats.length) || (r.pieces && r.pieces.length);
        if (c[0] === "qty") return r.qty > 1;
        return r[c[0]] !== undefined && r[c[0]] !== "";
      });
    });
    var hasBuiltin = src.rows.some(function (r) { return r.builtin; });

    var panel = el("section", "panel");
    var tools = el("div", "toolbar");
    var label = el("label", "search");
    label.appendChild(el("span", "search-label", "Find an item"));
    var input = el("input");
    input.type = "search";
    input.placeholder = "Item name or id";
    var params = new URLSearchParams(location.search);
    input.value = params.get("q") || "";
    label.appendChild(input);
    tools.appendChild(label);
    var count = el("span", "toolbar-note");
    count.setAttribute("aria-live", "polite");
    tools.appendChild(count);
    panel.appendChild(tools);

    var wrap = el("div", "table-wrap");
    var table = el("table", "data-table sticky-first source-table");
    var tr = el("tr");
    tr.appendChild(el("th", null, songs ? "Song Skill" : "Item"));
    cols.forEach(function (c) { tr.appendChild(el("th", c[2] || null, c[1])); });
    table.appendChild(el("thead")).appendChild(tr);
    var body = el("tbody");
    table.appendChild(body);
    wrap.appendChild(table);
    panel.appendChild(wrap);
    // One page of rows at a time (js/pager.js): the search filters first, a header sort sorts every row.
    var nav = el("nav");
    panel.appendChild(nav);
    var paged = HvPager.table(table, nav, { size: 50, sizes: [50, 100, 200], label: "Source rows pages", noun: "rows" });
    if (hasBuiltin) panel.appendChild(el("p", "note-text", "* A row of the game's own Road shop list (the client's), shown next to the server's rows."));
    view.appendChild(panel);

    var trs = src.rows.map(function (r) {
      var row = el("tr");
      var name = el("td", "source-item");
      name.appendChild(r.item ? itemCell(r.item, items) : el("span", null, r.name));
      if (r.builtin) name.appendChild(el("span", "item-src", " *"));
      row.appendChild(name);
      cols.forEach(function (c) {
        var k = c[0], td = el("td", c[2] || null);
        if (k === "mats") {
          (r.mats || []).forEach(function (m, i) {
            if (i) td.appendChild(document.createTextNode(", "));
            td.appendChild(itemCell(m[0], items, m[1]));
          });
          (r.pieces || []).forEach(function (p, i) {
            if (i || (r.mats && r.mats.length)) td.appendChild(document.createTextNode(", "));
            td.appendChild(el("span", null, (p[2] || "piece " + p[1]) + " (" + p[0] + ")")).setAttribute("data-names-keep", "");
          });
        } else if (k === "badges" && r.badges && r.badges.length) {
          // a bounty milestone's badges, each linked to its place on the achievement board
          r.badges.forEach(function (b, i) {
            if (i) td.appendChild(document.createTextNode(", "));
            td.appendChild(el("a", null, b[1])).href = "/achievements.html#" + encodeURIComponent(b[0]);
            if (b[2]) td.appendChild(document.createTextNode(" (" + b[2] + ")"));
          });
        } else if (k === "price" && r.price !== undefined) {
          td.textContent = num(r.price) + ((r.cur || src.cur) ? " " + (r.cur || src.cur) : "");
          td.dataset.sort = r.price;
        } else if (k === "chance" && r.chance !== undefined) {
          td.textContent = pct(r.chance);
          td.dataset.sort = r.chance;
        } else if (k === "qty") {
          td.textContent = "x" + (r.qty || 1) + (r.qty_max ? "-" + r.qty_max : "");
          td.dataset.sort = r.qty || 1;
        } else if (r[k] !== undefined) {
          td.textContent = typeof r[k] === "number" ? num(r[k]) : r[k];
          if (typeof r[k] === "number") td.dataset.sort = r[k];
        } else {
          td.textContent = "-";
        }
        row.appendChild(td);
      });
      var it = items[r.item];
      row.dataset.hay = ((it ? it[1] + " " + (it[3] || "") : "") + " " + (r.item || r.name)).toLowerCase();
      return row;
    });
    var empty = el("tr");
    empty.appendChild(el("td", "empty-cell", "No row matches that search.")).colSpan = cols.length + 1;

    function filter() {
      var q = input.value.trim().toLowerCase();
      var matches = trs.filter(function (row) {
        return !q || q.split(/\s+/).every(function (w) { return row.dataset.hay.indexOf(w) !== -1; });
      });
      var shown = matches.length;
      paged.rows(matches, { reset: true, empty: empty });
      count.textContent = q ? shown + " of " + trs.length + " rows" : trs.length + (trs.length === 1 ? " row" : " rows");
      var p = new URLSearchParams(location.search);
      if (q) p.set("q", input.value.trim()); else p.delete("q");
      history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p.toString() : "") + location.hash);
    }
    input.addEventListener("input", filter);
    filter();
    if (window.enhanceSortableTables) window.enhanceSortableTables(panel);

    var back = el("p", "note-text item-more");
    back.appendChild(el("a", null, "All sources")).href = "/sources.html";
    view.appendChild(back);
  }

  var id = new URLSearchParams(location.search).get("id") || "";
  if (!/^[a-z0-9-]+$/.test(id)) {
    fail("No source chosen.");
    return;
  }
  // the place is an extra: without it the page shows everything else
  var places = json("/data/places.json").catch(function () { return { places: {}, sources: {} }; });
  var index = json("/data/sources/index.json");
  function counterOf(all, wanted) { return (all.counters || []).filter(function (c) { return c[0] === wanted; })[0]; }
  index.then(function (all) {
    if (counterOf(all, id)) {
      return Promise.all([json("/data/sources/quests/" + id + ".json"), places]).then(function (res) {
        start(res[0]);
        window.HvSourceQuests.render(view, res[0], all, res[1], placeBox);
      });
    }
    return items(all);
  }).catch(function () { fail("The source could not be loaded.", true); });

  function items(all) {
    return Promise.all([all, json("/data/items/index.json"), places]).then(function (res) {
      var known = (res[0].sources || []).some(function (s) { return s[0] === id; });
      if (!known) {
        fail("There is no source called " + id + ".");
        return;
      }
      var groups = {}, rows = {}, at = res[2].sources[id];
      (res[0].groups || []).forEach(function (g) { groups[g[0]] = g[1]; });
      (res[1].items || []).forEach(function (r) { rows[r[0]] = r; });
      return json("/data/sources/" + id + ".json").then(function (src) {
        render(src, groups, rows, res[2].places[at], counterOf(res[0], ((res[2].quests || {})[at] || [])[0]));
      });
    });
  }
})();
