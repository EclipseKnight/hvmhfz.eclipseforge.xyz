/* Monster field guide: index page. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  var state = { q: "", category: "", size: "", sort: "name" };
  var all = [];
  var kills = null;    // server wide (null until the API has answered: no count is better than a false 0), by the game's monster id
  var mine = null;     // the signed-in player's hunts over all characters, by the game's monster id

  /* Small monsters (the guide's "Other" group, apart from King Shakalaka) are not in the server's kill
     log, so they get no hunt count. */
  function isSmall(monster) {
    return monster.category === "Other" && monster.slug !== "king-shakalaka";
  }

  /* The server counts hunts by the game's monster id; a guide entry lists its ids (index.json "ids").
     Lolo and Ray Gougarf share one id (they are hunted together), so both show the pair's count. */
  function count(counts, monster) {
    return (monster.ids || []).reduce(function (sum, id) { return sum + ((counts || {})[id] || 0); }, 0);
  }

  /* The game's own Monster List shows one number for a whole family: "Rathian" there is Rathian + Pink + Gold
     (client table 0x11a4e9c0, hvmhfz_re docs/save-hunt-counts.md). We count each one on its own from the same save,
     so a card of a family also shows the family's sum, the number a player sees in the game. */
  var FAMILIES = [[1, 42, 37], [2, 36, 71], [6, 38], [7, 50], [11, 41, 49], [14, 43], [15, 45], [17, 47], [20, 39], [21, 46], [26, 44], [54, 60], [74, 78, 82], [75, 79, 119, 120], [80, 81, 90], [83, 84], [85, 95], [104, 112], [122, 174], [146, 153], [147, 155], [159, 163], [170, 172]];
  function familyOf(monster) {
    var ids = monster.ids || [];
    return FAMILIES.filter(function (family) { return ids.some(function (id) { return family.indexOf(id) !== -1; }); })[0] || null;
  }

  /* Why a large monster has no count of its own, or "". Never show those as 0: players read it as a lost hunt.
     Five Musou are the normal monster in another form and share its number in the save; Raviente has a number that
     the game never raises; King Shakalaka is not one of the monsters the server keeps. */
  function noCount(monster) {
    if (!(monster.ids || []).length) return "Counted with " + shown({ name: monster.name.replace(/^Musou /, "") }) + ": the game keeps one number for both.";
    if (monster.slug === "raviente") return "The game keeps no count of Raviente hunts.";
    if (monster.slug === "king-shakalaka") return "Not in the hunt counts.";
    return "";
  }

  function signedIn() {
    try {
      var value = localStorage.getItem(TOKEN_KEY) || "";
      var claims = JSON.parse(atob(value.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      return claims.exp && claims.exp * 1000 > Date.now() + 30000 ? value : "";
    } catch (error) {
      return "";
    }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function num(value) {
    return value === null || value === undefined ? "-" : Number(value).toLocaleString();
  }

  // Monster names: Current / Official (js/names.js): the name a card shows; both names always find a monster.
  var N = window.HvNames;
  function shown(monster) { return N ? N.show(monster.name) : monster.name; }

  function iconFor(monster) {
    if (monster.icon) {
      var img = el("img");
      img.src = "/assets/monsters/icons/" + monster.icon;
      img.alt = "";
      img.loading = "lazy";
      img.width = 96;
      img.height = 96;
      return img;
    }
    var fallback = el("span", "monster-initial", (shown(monster) || "?").charAt(0).toUpperCase());
    return fallback;
  }

  function card(monster) {
    var tile = el("article", "tile monster-tile");

    var link = el("a", "monster-link");
    link.href = "/monster.html?m=" + encodeURIComponent(monster.slug);

    var art = el("div", "monster-art");
    art.appendChild(iconFor(monster));
    link.appendChild(art);

    var body = el("div", "monster-body");
    body.appendChild(el("h2", "monster-name", shown(monster)));
    body.appendChild(el("p", "tile-meta", isSmall(monster) ? "Small monster" : monster.category));
    if (monster.variants && monster.variants.length) {
      var chips = el("div", "chip-list");
      monster.variants.forEach(function (label) { chips.appendChild(el("span", "chip", label)); });
      body.appendChild(chips);
    }
    link.appendChild(body);
    // the model's picture (js/models.js, the models site); the card is one link, so the picture is not a button;
    // nothing for a monster without a model
    if (window.HvModels) link.appendChild(window.HvModels.monsterPicture(monster.slug, { open: false, name: shown(monster) }));

    tile.appendChild(link);
    if (isSmall(monster)) return tile;

    var stat = el("div", "tile-stat");
    function line(value, label, extra) {
      var row = el("span", "tile-stat-line" + (extra ? " " + extra : ""));
      row.appendChild(el("span", "tile-stat-value", value === null ? "-" : num(value || 0)));
      row.appendChild(el("span", "tile-stat-label", label));
      stat.appendChild(row);
    }
    var why = noCount(monster);
    if (why) {
      stat.appendChild(el("span", "tile-stat-note", why));
    } else {
      line(kills ? count(kills, monster) : null, "on the server");
      if (mine) line(count(mine, monster), "by you", "tile-stat-mine");
      var family = mine && familyOf(monster);
      if (family) stat.appendChild(el("span", "tile-stat-note", num(count(mine, { ids: family })) + " in the game's list, with its relatives"));
    }
    tile.appendChild(stat);
    return tile;
  }

  function render() {
    var box = document.getElementById("monsters");
    clear(box);
    var q = state.q.trim().toLowerCase();
    var rows = all.filter(function (m) {
      if (state.category && m.category !== state.category) return false;
      if (state.size === "large" && isSmall(m)) return false;
      if (state.size === "small" && !isSmall(m)) return false;
      if (!q) return true;
      return (m.name + " " + (N ? N.toOfficial(m.name) : "") + " " + m.category + " " + (m.serverNames || []).join(" ")).toLowerCase().indexOf(q) !== -1;
    });
    rows.sort(function (a, b) {
      if (state.sort === "kills" || (state.sort === "mine" && mine)) {
        var counts = state.sort === "mine" ? mine : kills;
        var ka = isSmall(a) || noCount(a) ? -1 : count(counts, a);
        var kb = isSmall(b) || noCount(b) ? -1 : count(counts, b);
        if (ka !== kb) return kb - ka;
      }
      return shown(a).localeCompare(shown(b));
    });
    rows.forEach(function (m) { box.appendChild(card(m)); });
    document.getElementById("monster-results").textContent = rows.length + (rows.length === 1 ? " monster" : " monsters");
    if (!rows.length) box.appendChild(el("p", "empty-state", "No monster matches that search."));
    sync();
  }

  /* The guide's state lives in the address (?q=&species=&size=&sort=, defaults left out), so a reload or a
     shared link opens the same list. replaceState: no history entry per keystroke. */
  function sync() {
    var params = new URLSearchParams();
    if (state.q.trim()) params.set("q", state.q.trim());
    if (state.category) params.set("species", state.category);
    if (state.size) params.set("size", state.size);
    if (state.sort !== "name") params.set("sort", state.sort);
    var text = params.toString();
    if (window.history && history.replaceState) {
      history.replaceState(null, "", location.pathname + (text ? "?" + text : "") + location.hash);
    }
  }

  function fillCategories() {
    var select = document.getElementById("monster-category");
    var cats = {};
    all.forEach(function (m) { cats[m.category] = true; });
    Object.keys(cats).sort().forEach(function (c) {
      var option = el("option", null, c);
      option.value = c;
      select.appendChild(option);
    });
  }

  function load() {
    fetch("/data/monsters/index.json")
      .then(function (r) { return r.json(); })
      .then(function (data) {
        all = data;
        document.getElementById("monster-total").textContent = data.length;
        fillCategories();
        var species = new URLSearchParams(window.location.search).get("species") || "";
        if (all.some(function (m) { return m.category === species; })) {
          state.category = species;
          document.getElementById("monster-category").value = species;
        }
        render();
      })
      .catch(function () {
        document.getElementById("monsters").appendChild(el("p", "empty-state", "Could not load the monster database."));
      });

    fetch(API + "/api/public/monsters?limit=300")
      .then(function (r) { return r.json(); })
      .then(function (list) {
        kills = kills || {};
        list.forEach(function (m) { kills[m.id] = (kills[m.id] || 0) + Number(m.kills || 0); });
        render();
      })
      .catch(function () { /* counts are optional */ });

    loadMine();
  }

  /* Signed in: add up the lifetime hunt counts (the save's Monster List "Hunted") of all the player's characters,
     from the account page's per-character call with limit=300: every monster, not the hunt log's top 15 (without
     it a monster outside a player's top 15 read "0 by you"). Optional: any failure just leaves the counts out. */
  function loadMine() {
    var value = signedIn();
    if (!value) return;
    function get(path) {
      return fetch(API + path, { headers: { Authorization: "Bearer " + value }, cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
    }
    get("/api/account/characters")
      .then(function (characters) {
        return Promise.all((characters || []).map(function (c) {
          return get("/api/account/characters/" + encodeURIComponent(c.id) + "/hunts?limit=300");
        }));
      })
      .then(function (hunts) {
        var totals = {};
        hunts.forEach(function (h) {
          (h.monsters || []).forEach(function (m) {
            totals[m.id] = (totals[m.id] || 0) + Number(m.kills || 0);
          });
        });
        mine = totals;
        document.getElementById("monster-sort-mine").hidden = false;
        render();
      })
      .catch(function () { dropMineSort(); /* optional */ });
  }

  function dropMineSort() {
    if (state.sort !== "mine") return;
    state.sort = "name";
    document.getElementById("monster-sort").value = "name";
    render();
  }

  document.getElementById("monster-search").addEventListener("input", function (event) {
    state.q = event.target.value;
    render();
  });
  document.getElementById("monster-category").addEventListener("change", function (event) {
    state.category = event.target.value;
    render();
  });
  document.getElementById("monster-size").addEventListener("change", function (event) {
    state.size = event.target.value;
    render();
  });
  document.getElementById("monster-sort").addEventListener("change", function (event) {
    state.sort = event.target.value;
    render();
  });

  // ?q= opens the guide searching (links from pages that know only a name, e.g. a monster without a page).
  var params = new URLSearchParams(window.location.search);
  state.q = (params.get("q") || "").trim();
  document.getElementById("monster-search").value = state.q;
  if (params.get("size") === "large" || params.get("size") === "small") {
    state.size = params.get("size");
    document.getElementById("monster-size").value = state.size;
  }
  // "Your hunts" only exists signed in (and once the hunts have loaded: dropMineSort if they do not).
  if (params.get("sort") === "kills" || (params.get("sort") === "mine" && signedIn())) {
    state.sort = params.get("sort");
    document.getElementById("monster-sort").value = state.sort;
  }

  load();
})();
