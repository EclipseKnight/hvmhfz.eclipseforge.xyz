/* Quest catalog: every quest file on the server, searchable and filterable. */
(function () {
  "use strict";

  var PAGE = 40;
  var state = { all: [], shown: [], page: 0, q: "", rank: "", form: "", type: "", area: "", monster: "", gate: "", sort: "",
    links: null, bands: {} };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function get(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  /* Rank and form come from each quest's own file (data/quests.json "rank", "rankNeed", "form", written by
     dev/make-quest-ranks.py): the HR band a hunter must have reached, the G★ level or the Zenith ★, or what the
     file says a quest without a rank is. The options are the game's, in the game's order; the HR bands carry the
     site's HR labels (js/hr.js, the Progression filter). */
  var RANK_GROUPS = [
    ["Hunter Rank", [["HR1", "HR1 (HR 1)"], ["HR2", "HR2 (HR 2-30)"], ["HR3", "HR3 (HR 31-50)"],
      ["HR4", "HR4 (HR 51-99)"], ["HR5", "HR5 (HR 100-299)"], ["HR6", "HR6 (HR 300-998)"], ["HR7", "HR7 (HR 999)"]]],
    ["G Rank", [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) { return ["G★" + n, "G★" + n]; })],
    ["Zenith", [1, 2, 3, 4].map(function (n) { return ["Zenith★" + n, "Zenith★" + n]; })],
    ["No rank", [["Practice", "Practice"], ["Greetings", "Greetings"], ["Hunting Road", "Hunting Road"]]]
  ];
  var FORMS = ["Zenith", "Supremacy", "Hardcore", "Musou"];
  /* Old links (?rank= from the category-text guess) that name a form open the Form filter instead. */
  var OLD_RANK_FORMS = { Zenith: 1, Supremacy: 1, Hardcore: 1 };

  /** "HR3 · needs HR 41 · Hardcore": the quest's rank line in the list and on the quest page. */
  function rankText(quest) {
    if (!quest.rank) return "";
    var parts = [quest.rank];
    if (quest.rankNeed) parts.push("needs " + quest.rankNeed);
    if (quest.form && quest.rank.indexOf(quest.form) !== 0) parts.push(quest.form);
    return parts.join(" · ");
  }

  /** Words of quest categories that name a rank or form, taken out of the Type filter's values. */
  var RANK_WORDS = [/G★\d+/i, /Supremacy\s*★?\s*\d*/i, /Zenith/i, /Hardcore|剛種/i, /G Rank|Ｇ級/i, /HR\s*\d+/i,
    /★\s*\d+/, /Master Rank/i, /High Rank/i, /Low Rank/i];

  /** The quest type: the category with rank words and the word "Quest" taken out. */
  function typeOf(category) {
    var text = category;
    for (var i = 0; i < RANK_WORDS.length; i++) text = text.replace(RANK_WORDS[i], " ");
    text = text.replace(/Quest|Event|クエスト/gi, " ").replace(/\s+/g, " ").trim();
    return text || "Other";
  }

  // Monster names: Current / Official (js/names.js): printed text follows the switch, the data (and the
  // ?monster= values) keep the current names, and the search finds both.
  var N = window.HvNames || { show: function (t) { return t; }, toOfficial: function (t) { return t; } };

  function fill(select, values, label) {
    values.forEach(function (v) {
      var opt = el("option", null, N.show(v));
      opt.value = v;
      select.appendChild(opt);
    });
    select.options[0].textContent = label;
  }

  function fillRanks(select, present) {
    RANK_GROUPS.forEach(function (group) {
      var box = el("optgroup");
      box.label = group[0];
      group[1].forEach(function (option) {
        if (!present[option[0]]) return;
        var opt = el("option", null, option[1]);
        opt.value = option[0];
        box.appendChild(opt);
      });
      if (box.children.length) select.appendChild(box);
    });
  }

  /* The list's state lives in the address (?q=&rank=&form=&type=&area=&monster=&gate=&page=, defaults left out)
     so a reload, a shared link or the quest page's back link opens the same list. replaceState: no history
     entry per keystroke. */
  var FIELDS = ["rank", "form", "type", "area", "monster", "gate"];

  /* Key Quests and Urgent Quests (data/quest-gates.json, dev/make-quest-gates.py). The "Progression" filter
     (?gate=all, or one band: ?gate=HR2) lists them by band, the Urgent Quest first, then the Key Quests in the
     game's order, unless another sort is chosen. */
  function gateText(gate) {
    return (gate.role === "urgent" ? "Urgent Quest" : "Key Quest") + " · " + gate.bandLabel;
  }

  function gateOrder(a, b) {
    return (a.gate.band - b.gate.band) || ((a.gate.role === "urgent" ? 0 : 1) - (b.gate.role === "urgent" ? 0 : 1)) ||
      (a.gate.flag - b.gate.flag);
  }

  function bandHeading(band) {
    var text = band.label + " (" + band.hr + "): " + band.keys.length + " Key Quests, ";
    text += band.urgent ? "then the Urgent Quest unlocks HR " + band.unlocksHr + " (HR" + (band.band + 1) + ")." : "no Urgent Quest.";
    return text;
  }

  /* Sort (?sort=, default left out): data/quests.json order (highest id first), lowest id first, name or
     area. Not a filter, so "Clear filters" leaves it. */
  var SORTS = {
    name: function (a, b) { // names the game left as "？？？？？" last
      var ua = !/[A-Za-z0-9]/.test(a.name), ub = !/[A-Za-z0-9]/.test(b.name);
      return (ua - ub) || N.show(a.name).localeCompare(N.show(b.name)) || a.id - b.id;
    },
    id: function (a, b) { return a.id - b.id; },
    area: function (a, b) {
      if (!a.area !== !b.area) return a.area ? -1 : 1; // quests without an area last
      return (a.area || "").localeCompare(b.area || "") || a.name.localeCompare(b.name) || a.id - b.id;
    }
  };

  function sync() {
    var params = new URLSearchParams();
    if (state.q) params.set("q", state.q);
    FIELDS.forEach(function (field) { if (state[field]) params.set(field, state[field]); });
    if (state.sort) params.set("sort", state.sort);
    if (state.page > 0) params.set("page", String(state.page + 1));
    var text = params.toString();
    if (window.history && history.replaceState) {
      history.replaceState(null, "", location.pathname + (text ? "?" + text : "") + location.hash);
    }
    document.getElementById("quest-clear").hidden = !(state.q || FIELDS.some(function (field) { return state[field]; }));
  }

  function apply(keepPage) {
    var q = state.q.toLowerCase();
    state.shown = state.all.filter(function (quest) {
      if (state.rank && quest.rank !== state.rank) return false;
      if (state.form && quest.form !== state.form) return false;
      if (state.type && quest.type !== state.type) return false;
      if (state.area && quest.area !== state.area) return false;
      if (state.monster && quest.monsters.indexOf(state.monster) === -1) return false;
      if (state.gate && !(quest.gate && (state.gate === "all" || quest.gate.bandLabel === state.gate))) return false;
      if (!q) return true;
      var text = quest.name + " " + (quest.objective || "") + " " + quest.monsters.join(" ");
      return (text + " " + N.toOfficial(text) + " " + quest.nameJp + " " + quest.category + " " + quest.id +
        (quest.gate ? " " + gateText(quest.gate).replace(" · ", " ") : ""))
        .toLowerCase().indexOf(q) >= 0;
    });
    if (SORTS[state.sort]) state.shown.sort(SORTS[state.sort]);
    else if (state.gate) state.shown.sort(gateOrder);
    document.getElementById("quest-gate-note").hidden = !state.gate;
    var pages = Math.max(1, Math.ceil(state.shown.length / PAGE));
    state.page = keepPage ? Math.min(Math.max(0, keepPage), pages - 1) : 0;
    render();
  }

  function render() {
    var body = document.getElementById("quest-body");
    while (body.firstChild) body.removeChild(body.firstChild);
    var start = state.page * PAGE;
    var rows = state.shown.slice(start, start + PAGE);
    if (!rows.length) {
      var row = el("tr");
      var cell = el("td", "empty-cell", "No quests match those filters.");
      cell.colSpan = 6;
      row.appendChild(cell);
      body.appendChild(row);
    }
    var byBand = state.gate && !SORTS[state.sort], lastBand = null;
    rows.forEach(function (quest) {
      if (byBand && quest.gate.band !== lastBand) { // a heading row where each band starts (and atop each page)
        lastBand = quest.gate.band;
        var band = state.bands[lastBand];
        var head = el("tr", "quest-band-row");
        var headCell = el("th");
        headCell.appendChild(el("span", null, bandHeading(band)));
        headCell.colSpan = 6;
        headCell.scope = "colgroup";
        head.appendChild(headCell);
        body.appendChild(head);
      }
      var tr = el("tr");

      var nameCell = el("td", "cell-name");
      var nameLink = el("a", null, N.show(quest.name));
      nameLink.href = "/quest.html?id=" + quest.id;
      nameCell.appendChild(nameLink);
      if (quest.gate) {
        var badge = el("span", "badge quest-gate quest-gate-" + quest.gate.role, gateText(quest.gate));
        badge.title = (quest.gate.role === "urgent" ? "Urgent Quest of " : "Key Quest of ") + quest.gate.bandLabel +
          " (" + state.bands[quest.gate.band].hr + ")";
        nameCell.appendChild(badge);
      }
      nameCell.appendChild(el("span", "cell-sub muted", "#" + quest.id + (quest.nameJp !== quest.name ? " · " + quest.nameJp : "")));
      tr.appendChild(nameCell);

      var catCell = el("td", null, quest.category);
      if (quest.rank) catCell.appendChild(el("div", "cell-sub muted quest-rank", rankText(quest)));
      tr.appendChild(catCell);
      tr.appendChild(el("td", null, quest.area || "-"));
      tr.appendChild(el("td", "quest-objective", N.show(quest.objective) || quest.objectiveJp || "-"));

      var monCell = el("td", "monster-icons");
      if (!quest.monsters.length) monCell.appendChild(el("span", "muted", "-"));
      quest.monsters.forEach(function (name) {
        // Every name is the field guide's (dev/make-quest-monsters.py); one without a page is plain text.
        var hit = state.links.find(name);
        var link = el(hit ? "a" : "span", "monster-chip");
        if (hit) link.href = state.links.href(hit);
        var shown = N.show(name);
        link.title = hit ? shown : shown + " (no field guide page yet)";
        if (hit && hit.icon) {
          var img = el("img");
          img.src = "/assets/monsters/icons/" + hit.icon;
          img.alt = shown;
          img.loading = "lazy";
          link.appendChild(img);
        } else {
          link.appendChild(el("span", null, shown));
        }
        monCell.appendChild(link);
      });
      tr.appendChild(monCell);

      tr.appendChild(el("td", "num", String(quest.variants.length)));
      body.appendChild(tr);
    });

    var pages = Math.max(1, Math.ceil(state.shown.length / PAGE));
    document.getElementById("quest-page").textContent = "Page " + (state.page + 1) + " of " + pages +
      " · " + state.shown.length.toLocaleString() + " quests";
    document.getElementById("quest-prev").disabled = state.page === 0;
    document.getElementById("quest-next").disabled = state.page >= pages - 1;
    sync();
  }

  function clearFilters() {
    state.q = "";
    FIELDS.forEach(function (field) {
      state[field] = "";
      document.getElementById("quest-" + field).value = "";
    });
    document.getElementById("quest-search").value = "";
    apply();
  }

  function toTable() {
    var top = document.querySelector(".quest-table");
    if (top && top.scrollIntoView) top.scrollIntoView({ block: "start" });
  }

  function fail(message) {
    var alert = document.getElementById("quest-alert");
    alert.textContent = message;
    alert.hidden = false;
    var body = document.getElementById("quest-body");
    while (body.firstChild) body.removeChild(body.firstChild);
    var row = el("tr");
    var cell = el("td", "empty-cell", "The quest catalog could not load. Reload the page to try again.");
    cell.colSpan = 6;
    row.appendChild(cell);
    body.appendChild(row);
  }

  function start() {
    // The gate list is an extra: without it the catalog still works, with no badges and no Progression choices.
    var gatesLoad = get("/data/quest-gates.json").catch(function () { return { bands: [], quests: {} }; });
    MonsterLinks.load().then(function (links) {
      state.links = links;
      return Promise.all([get("/data/quests.json"), gatesLoad]);
    }).then(function (loaded) {
      var data = loaded[0], gates = loaded[1];
      var gateSelect = document.getElementById("quest-gate");
      var gateValues = { all: 1 };
      gates.bands.forEach(function (band) {
        state.bands[band.band] = band;
        gateValues[band.label] = 1;
        var opt = el("option", null, band.label + " (" + band.hr + ")");
        opt.value = band.label;
        gateSelect.appendChild(opt);
      });
      state.all = data.quests.map(function (q) {
        q.type = typeOf(q.category);
        var gate = gates.quests[String(q.id)];
        if (gate) {
          gate.bandLabel = state.bands[gate.band].label;
          q.gate = gate;
        }
        return q;
      });
      document.getElementById("quest-count").textContent = state.all.length.toLocaleString() + " quests";

      var ranks = {}, forms = {}, types = {}, areas = {}, monsters = {};
      state.all.forEach(function (q) {
        if (q.rank) ranks[q.rank] = 1;
        if (q.form) forms[q.form] = 1;
        types[q.type] = 1;
        if (q.area) areas[q.area] = 1;
        q.monsters.forEach(function (m) { monsters[m] = 1; });
      });
      fillRanks(document.getElementById("quest-rank"), ranks);
      fill(document.getElementById("quest-form"), FORMS.filter(function (f) { return forms[f]; }), "Any form");
      fill(document.getElementById("quest-type"), Object.keys(types).sort(), "Any type");
      fill(document.getElementById("quest-area"), Object.keys(areas).sort(), "Any area");
      fill(document.getElementById("quest-monster"), Object.keys(monsters).sort(), "Any monster");

      // ?q= opens the catalog searching (the quest page's category link), ?monster= filtered to one
      // monster (a monster page's quest link), ?gate= the Key and Urgent Quests (the quest page's band link);
      // rank, form, type, area and page come back from the list's own address.
      var params = new URLSearchParams(window.location.search);
      state.q = (params.get("q") || "").trim();
      if (OLD_RANK_FORMS[params.get("rank")] && !params.get("form")) { // an old ?rank=Zenith link
        params.set("form", params.get("rank"));
        params.delete("rank");
      }
      [["rank", ranks], ["form", forms], ["type", types], ["area", areas]].forEach(function (f) {
        var value = params.get(f[0]) || "";
        if (f[1][value]) {
          state[f[0]] = value;
          document.getElementById("quest-" + f[0]).value = value;
        }
      });
      var gate = params.get("gate") || ""; // "all" or a band ("HR2")
      if (gateValues[gate]) {
        state.gate = gate;
        gateSelect.value = gate;
      }
      document.getElementById("quest-search").value = state.q;
      if (SORTS[params.get("sort")]) {
        state.sort = params.get("sort");
        document.getElementById("quest-sort").value = state.sort;
      }
      var monster = params.get("monster") || "";
      if (monsters[monster]) {
        state.monster = monster;
        document.getElementById("quest-monster").value = monster;
      } else if (monster) {
        state.q = monster; // no quest lists it: the search says so instead of showing every quest
        document.getElementById("quest-search").value = monster;
      }
      wire();
      apply(parseInt(params.get("page"), 10) - 1 || 0);
    }).catch(function (error) {
      fail("The quest catalog could not load (" + error.message + ").");
    });
  }

  function wire() {
    var timer = null;
    document.getElementById("quest-search").addEventListener("input", function (event) {
      clearTimeout(timer);
      var value = event.target.value;
      timer = setTimeout(function () { state.q = value.trim(); apply(); }, 150);
    });
    FIELDS.forEach(function (field) {
      document.getElementById("quest-" + field).addEventListener("change", function (event) {
        state[field] = event.target.value;
        apply();
      });
    });
    document.getElementById("quest-sort").addEventListener("change", function (event) {
      state.sort = SORTS[event.target.value] ? event.target.value : "";
      apply();
    });
    document.getElementById("quest-prev").addEventListener("click", function () {
      if (state.page > 0) { state.page--; render(); toTable(); }
    });
    document.getElementById("quest-next").addEventListener("click", function () {
      if ((state.page + 1) * PAGE < state.shown.length) { state.page++; render(); toTable(); }
    });
    document.getElementById("quest-clear").addEventListener("click", clearFilters);
  }

  if (document.getElementById("quest-body")) start();
})();
