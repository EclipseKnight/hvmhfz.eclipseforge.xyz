/* Site search. The header's Search button, Ctrl/Cmd+K or "/" open a palette over monsters, quests, items and
   weapons (the site's own small indexes, loaded on first use) and the API's guilds, hunters, equipment and hunt
   counts. The same engine is window.HvSearch, which the Database page's search box (js/database.js) uses:
     HvSearch.load(kind)            -> Promise of true (loaded) or false (could not be loaded)
     HvSearch.find(kind, q, limit)  -> {total, rows: [{title, sub, href}], more: list page href or null}
   kinds in HvSearch.KINDS: pages (header search only, shown first; not in HvSearch.ORDER), monsters, quests, items, weapons, sources, currencies, skills, food. A query matches a row when every word of it is in
   the row's name (or other name, monsters, category, Key/Urgent Quest role); rows whose name starts with the query come first.
   Monster names follow the switch (js/names.js) and both names always find (withNames).
   Indexes: data/search/pages.json (dev/make-search-index.py), data/monsters/index.json, data/items/index.json, data/search/quests.json and data/search/weapons.json
   (dev/make-search-index.py), data/sources/index.json (dev/make-source-data.py), data/currencies.json (by hand), data/skills/index.json (dev/make-skill-data.py),
   data/food-recipes.json (dev/copy-food-data.py). */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";

  function norm(value) {
    var s = String(value || "").toLowerCase();
    if (s.normalize) s = s.normalize("NFKD").replace(/[̀-ͯ]/g, "");
    return s.replace(/\s+/g, " ").trim();
  }

  function getJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  /* Each kind: where its index is, how to turn it into rows {name, extra, id, title, sub, href} and its list page. */
  var KINDS = {
    pages: {
      // The site's own pages (guides, FAQ, Play, Rules, tools...) and their sections (h2/h3 with an id; the id's words find too: #transfer), from
      // data/search/pages.json. A section is "<heading> - <page title>" and opens page#id. Header search only: the
      // Database page's ORDER leaves it out (it searches game data).
      label: "Guides and pages", url: "/data/search/pages.json", min: 2,
      rows: function (data) {
        var pages = data.pages || [];
        var out = pages.map(function (p) {
          return { name: p[1], extra: p[2], title: p[1], sub: "Page", bias: 0, href: p[0] === "index.html" ? "/" : "/" + p[0] };
        });
        (data.sections || []).forEach(function (s) {
          var p = pages[s[0]];
          if (p) out.push({ name: s[2] + " - " + p[1], extra: s[1].replace(/-/g, " "), title: s[2], sub: p[1], bias: 3,
                            href: "/" + p[0] + "#" + s[1] });
        });
        return out;
      },
      more: null
    },
    monsters: {
      label: "Monsters", url: "/data/monsters/index.json", min: 1,
      rows: function (data) {
        monsterIds = {};
        return (data || []).map(function (m) {
          (m.ids || []).forEach(function (id) { monsterIds[id] = "/monster.html?m=" + encodeURIComponent(m.slug); });
          return { name: m.name, extra: m.category, title: m.name, sub: m.category,
                   href: "/monster.html?m=" + encodeURIComponent(m.slug) };
        });
      },
      more: function (q) { return "/monsters.html?q=" + encodeURIComponent(q); }
    },
    quests: {
      label: "Quests", url: "/data/search/quests.json", min: 2,
      rows: function (data) {
        var cats = data.categories || [], mons = data.monsters || [];
        return (data.quests || []).map(function (r) {
          var monsters = (r[3] || []).map(function (i) { return mons[i]; });
          // r[4]: a Key Quest's or Urgent Quest's role and band ("Urgent Quest HR2"), so "urgent" finds them.
          var sub = [r[4], cats[r[2]], monsters.slice(0, 3).join(", ") + (monsters.length > 3 ? " +" + (monsters.length - 3) : ""),
            "#" + r[0]].filter(Boolean).join(" · "); // the id tells apart quests of the same name
          return { name: r[1] || "Quest " + r[0], extra: monsters.join(" ") + " " + (cats[r[2]] || "") + " " + (r[4] || ""), id: r[0],
                   title: r[1] || "Quest " + r[0], sub: sub, href: "/quest.html?id=" + r[0] };
        });
      },
      more: function (q) { return "/quests.html?q=" + encodeURIComponent(q); }
    },
    items: {
      label: "Items", url: "/data/items/index.json", min: 2,
      rows: function (data) {
        return (data.items || []).filter(function (r) { return r[0] > 0; }).map(function (r) {
          return { name: r[1], extra: r[3], id: r[0], title: r[1], sub: r[3] ? "also " + r[3] : "Item " + r[0],
                   href: "/item.html?id=" + r[0] };
        });
      },
      more: function (q) { return "/items.html?q=" + encodeURIComponent(q); }
    },
    weapons: {
      label: "Weapons", url: "/data/search/weapons.json", min: 2,
      rows: function (data) {
        var types = data.types || [];
        return (data.weapons || []).map(function (r) {
          var t = types[r[0]] || ["", ""];
          return { name: r[2], extra: t[1], title: r[2], sub: t[1] + " · Rarity " + r[3],
                   href: "/weapons.html?type=" + encodeURIComponent(t[0]) + "&w=" + r[1] };
        });
      },
      more: null
    },
    sources: {
      label: "Sources", url: "/data/sources/index.json", min: 2,
      rows: function (data) {
        var groups = {};
        (data.groups || []).forEach(function (g) { groups[g[0]] = g[1]; });
        return (data.sources || []).map(function (s) {
          return { name: s[1], extra: (groups[s[2]] || "") + " " + (s[3] || ""), title: s[1],
                   sub: (groups[s[2]] || "Source") + " · " + s[4] + (s[4] === 1 ? " item" : " items"),
                   href: "/source.html?id=" + encodeURIComponent(s[0]) };
        });
      },
      more: function (q) { return "/sources.html?q=" + encodeURIComponent(q); }
    },
    currencies: {
      label: "Currencies", url: "/data/currencies.json", min: 2,
      rows: function (data) {
        return (data.currencies || []).map(function (c) {
          var also = (c.also || []).join(", ");
          return { name: c.name, extra: also, title: c.name, sub: also ? "Currency · also " + also : "Currency",
                   href: "/currencies.html#" + encodeURIComponent(c.id) };
        });
      },
      more: function (q) { return "/currencies.html?q=" + encodeURIComponent(q); }
    },
    skills: {
      label: "Skills", url: "/data/skills/index.json", min: 2,
      rows: function (data) {
        var out = (data.trees || []).map(function (t) {
          var levels = t[3].map(function (l) { return l[2]; });
          return { name: t[1], extra: levels.join(" "), title: t[1], sub: t[2] + " · " + levels.slice(0, 3).join(", "),
                   href: "/skill.html?id=" + t[0] };
        });
        (data.road || []).forEach(function (r) {
          out.push({ name: r[1], extra: "road skill", title: r[1], sub: "Road skill · " + r[4], href: "/skill.html?road=" + r[0] });
        });
        (data.sigils || []).forEach(function (r) {
          out.push({ name: r[1], extra: "sky corridor sigil tower sigil " + r[3], title: r[1], sub: "Sky Corridor sigil · " + r[3], href: "/skill.html?sigil=" + r[0] });
        });
        return out;
      },
      more: function (q) { return "/skills.html?q=" + encodeURIComponent(q); }
    },
    food: {
      // The Food and Bentos page itself, its ingredients (each opens the bentos made with it), the 16 dish names and
      // the 16 SR bentos.
      label: "Food and Bentos", url: "/data/food-recipes.json", min: 2,
      rows: function (data) {
        var page = "/food.html", ing = {}, dishes = {};
        var out = [{ name: "Food and Bentos", extra: "bento bentos food lunchbox meal buff recipes 弁当", title: "Food and Bentos",
                     sub: "Every bento, its buff and where to buy the ingredients", href: page }];
        (data.ingredients || []).forEach(function (i) {
          ing[i.id] = i;
          out.push({ name: i.en, extra: i.ja + " bento ingredient" + (i.sr ? " sr" : ""), title: i.en,
                     sub: (i.sr ? "SR bento ingredient · " : "Bento ingredient · ") + i.ja,
                     href: i.sr ? page + "#sr" : page + "?q=" + encodeURIComponent(i.en) + "#bentos" });
        });
        (data.bentos || []).forEach(function (b) {
          var d = dishes[b.name.en] || (dishes[b.name.en] = { ja: b.name.ja, n: 0 });
          d.n++;
        });
        Object.keys(dishes).forEach(function (name) {
          out.push({ name: name, extra: dishes[name].ja + " bento dish", title: name,
                     sub: "Bento dish · " + dishes[name].n + " ingredient pairs", href: page + "?q=" + encodeURIComponent(name) + "#bentos" });
        });
        (data.sr_bentos || []).forEach(function (b) {
          var pair = (ing[b.a] || {}).en + " + " + (ing[b.b] || {}).en;
          out.push({ name: b.name.en, extra: b.name.ja + " sr bento " + pair, title: b.name.en, sub: "SR bento · " + pair,
                     href: page + "#sr" });
        });
        return out;
      },
      more: function (q) { return "/food.html?q=" + encodeURIComponent(q) + "#bentos"; }
    }
  };
  var ORDER = ["monsters", "quests", "items", "weapons", "sources", "currencies", "skills", "food"];
  var cache = {};
  var monsterIds = {}; // the server's monster id -> its page, from the monster index

  /* Monster names: Current / Official (js/names.js). The indexes hold the current names; a row shows the names
     the switch asks for, and both the current and the official name find it, whatever the switch says
     ("Lavasioth" finds Volganos). Items also take the short forms (Barla Blood). */
  var NAMED = { monsters: "show", quests: "show", items: "item", sources: "show" };
  function withNames(kind, row) {
    var N = window.HvNames, how = NAMED[kind];
    if (!N || !how) return row;
    var item = how === "item", official = N.toOfficial(row.name, item);
    if (official !== row.name) {
      row.alias = norm(N.official ? row.name : official);
      if (row.title === row.name) row.title = N.official ? official : row.name;
      row.name = N.official ? official : row.name;
    }
    var extra = N.toOfficial(row.extra || "", item);
    if (extra !== (row.extra || "")) row.extra = (row.extra || "") + " " + extra;
    if (row.sub) row.sub = item ? N.item(row.sub) : N.show(row.sub);
    return row;
  }

  function load(kind) {
    var k = KINDS[kind];
    if (!cache[kind]) {
      cache[kind] = getJson(k.url).then(function (data) {
        k.list = k.rows(data).map(function (row) {
          row = withNames(kind, row);
          row.n = norm(row.name);
          row.hay = row.n + " " + (row.alias || "") + " " + norm(row.extra);
          return row;
        });
        return true;
      }).catch(function () {
        k.list = null;
        delete cache[kind]; // try again on the next search
        return false;
      });
    }
    return cache[kind];
  }

  function find(kind, q, limit) {
    var k = KINDS[kind], needle = norm(q), words = needle.split(" ").filter(Boolean);
    var out = { total: 0, rows: [], more: null };
    if (!k.list || needle.length < k.min) return out;
    var asId = /^\d+$/.test(needle) ? Number(needle) : null;
    var hits = [];
    function nameRank(n) {
      if (n.indexOf(needle) === 0) return 1;
      if ((" " + n).indexOf(" " + needle) !== -1) return 2;
      if (n.indexOf(needle) !== -1) return 3;
      if (words.every(function (w) { return n.indexOf(w) !== -1; })) return 4;
      return 9;
    }
    k.list.forEach(function (row, at) {
      // the row's name, or its other name (the official one, or the current one when the page shows official)
      var rank = Math.min(nameRank(row.n), row.alias ? nameRank(row.alias) : 9);
      if (asId !== null && row.id === asId) rank = 0;
      else if (rank === 9 && words.every(function (w) { return row.hay.indexOf(w) !== -1; })) rank = 5;
      else if (rank === 9) return;
      hits.push([rank + (row.bias || 0), row.n.length, at, row]); // pages: a page's title before its sections
    });
    hits.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; });
    out.total = hits.length;
    out.rows = hits.slice(0, limit || 6).map(function (h) { return h[3]; });
    out.more = k.more && hits.length > out.rows.length ? k.more(q.trim()) : null;
    return out;
  }

  var PALETTE = ["pages"].concat(ORDER); // the header search lists the pages first
  window.HvSearch = { KINDS: KINDS, ORDER: ORDER, load: load, find: find, norm: norm };

  /* ---- The palette ---- */
  var overlay, input, list;
  var items = [];
  var active = 0;
  var timer = null;
  var controller = null;
  var seq = 0;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function ensureDom() {
    if (overlay) return;
    overlay = el("div", "cmdk");
    overlay.hidden = true;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Search the site");

    var panel = el("div", "cmdk-panel");
    input = el("input", "cmdk-input");
    input.type = "search";
    input.placeholder = "Search guides, monsters, quests, items, hunters...";
    input.setAttribute("autocomplete", "off");
    input.setAttribute("aria-label", "Search");

    list = el("div", "cmdk-results");
    panel.appendChild(input);
    panel.appendChild(list);
    var hint = el("p", "cmdk-hint", "Up/Down to move, Enter to open, Esc to close · ");
    hint.appendChild(el("a", null, "Database search")).href = "/database.html";
    panel.appendChild(hint);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) close();
    });
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { run(input.value); }, 120);
    });
    input.addEventListener("keydown", onKey);
  }

  function open() {
    ensureDom();
    overlay.hidden = false;
    document.body.classList.add("cmdk-open");
    input.value = "";
    input.focus();
    run("");
  }

  function close() {
    if (!overlay) return;
    overlay.hidden = true;
    document.body.classList.remove("cmdk-open");
    if (controller) controller.abort();
  }

  function addGroup(title, rows) {
    if (!rows.length) return;
    list.appendChild(el("p", "cmdk-group", title));
    rows.forEach(function (row) {
      var item = el("a", "cmdk-item");
      item.href = row.href;
      item.appendChild(el("span", "cmdk-title", row.title));
      if (row.sub) item.appendChild(el("span", "cmdk-sub", row.sub));
      list.appendChild(item);
      items.push(item);
    });
  }

  function renderResults(data, q) {
    clear(list);
    items = [];
    active = 0;

    PALETTE.forEach(function (kind) {
      addGroup(KINDS[kind].label, find(kind, q, kind === "pages" ? 6 : 5).rows);
    });
    if (data) {
      addGroup("Guilds", (data.guilds || []).map(function (g) {
        return { title: g.name, sub: g.members + " members", href: "/guilds.html?id=" + g.id };
      }));
      addGroup("Hunters", (data.hunters || []).map(function (h) {
        return { title: h.name, sub: (window.HvHr && HvHr.label(h.hr) || "HR " + h.hr) + " · GR " + h.gr + " · " + h.weapon, href: "/hunters.html?id=" + h.id };
      }));
      // Items and weapons come from the site's own indexes (above); the API's hits only add armour.
      addGroup("Equipment", (data.items || []).filter(function (i) {
        return i.slot !== "item" && i.slot !== "melee" && i.slot !== "ranged";
      }).map(function (i) {
        return { title: i.name, sub: "Equipment", href: "/items.html?q=" + encodeURIComponent(i.name) };
      }));
      addGroup("Monster hunt counts", (data.monsters || []).map(function (m) {
        // The server's monster id is in the guide's index ("ids"); a monster without a page opens the guide's search.
        return { title: window.HvNames ? HvNames.show(m.name) : m.name, sub: Number(m.kills).toLocaleString() + " hunts",
                 href: monsterIds[m.id] || "/monsters.html?q=" + encodeURIComponent(m.name) };
      }));
    }

    if (!items.length) {
      list.appendChild(el("p", "cmdk-empty", q ? "Nothing matches \"" + q + "\"." : "Type at least two characters."));
    } else {
      highlight(0);
    }
  }

  function highlight(index) {
    if (!items.length) return;
    active = (index + items.length) % items.length;
    items.forEach(function (item, i) { item.classList.toggle("active", i === active); });
    items[active].scrollIntoView({ block: "nearest" });
  }

  function withHr(needed) {
    if (!needed || window.HvHr) return Promise.resolve();
    return new Promise(function (done) {
      var script = document.createElement("script");
      script.src = "/js/hr.js?v=1";
      script.onload = script.onerror = function () { done(); };
      document.head.appendChild(script);
    });
  }

  function run(q) {
    ensureDom();
    var query = q.trim(), mine = ++seq;
    if (query.length < 2) {
      return load("monsters").then(function () {
        if (mine === seq) renderResults(null, query);
      });
    }
    // A spinner in the box until the API's results are in (js/loading.js; a newer search takes it over).
    var searching = Promise.all(PALETTE.map(load)).then(function () {
      if (mine !== seq) return;
      renderResults(null, query); // the site's own results at once; the API's follow
      if (controller) controller.abort();
      controller = new AbortController();
      return fetch(API + "/api/public/search?q=" + encodeURIComponent(query), { signal: controller.signal })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (!data) return;
          // The hunter rows show HR the game's way (/js/hr.js, loaded here: search.js is on every page).
          return withHr(data.hunters && data.hunters.length).then(function () { if (mine === seq) renderResults(data, query); });
        })
        .catch(function () { /* aborted or no answer: the site's own results stay */ });
    });
    if (window.HvLoading) HvLoading.search(input, searching);
  }

  function onKey(event) {
    if (event.key === "Escape") { close(); return; }
    if (event.key === "ArrowDown") { event.preventDefault(); highlight(active + 1); return; }
    if (event.key === "ArrowUp") { event.preventDefault(); highlight(active - 1); return; }
    if (event.key === "Enter" && items[active]) { event.preventDefault(); location.href = items[active].href; }
  }

  function isTyping(event) {
    var tag = (event.target.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || event.target.isContentEditable;
  }

  document.addEventListener("keydown", function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      overlay && !overlay.hidden ? close() : open();
    } else if (event.key === "/" && !isTyping(event) && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      var box = document.getElementById("db-search"); // the Database page has its own search box
      if (box) box.focus(); else open();
    }
  });

  // A visible entry point in the nav, injected so no page markup has to change.
  document.addEventListener("DOMContentLoaded", function () {
    var nav = document.querySelector(".site-nav nav");
    if (!nav) return;
    var button = el("button", "navlink nav-search", "Search");
    button.type = "button";
    button.title = "Search (Ctrl+K)";
    button.addEventListener("click", open);
    nav.insertBefore(button, nav.firstChild);

    if (location.hash.indexOf("#search") === 0) {
      open();
      var term = decodeURIComponent(location.hash.split("=")[1] || "");
      if (term) {
        input.value = term;
        run(term);
      }
    }
  });
})();
