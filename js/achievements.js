/* The achievement board (achievements.html): every badge with its tier, how to earn it, how many hunters hold it
   and how rare it is, the first three earners, filters by category and tier, and the hunters with the most badges.
   Design: hvmhfz_re docs/bounties.md 7.2; API README "Bounties".

   GET /api/public/achievements             the board (cached 5 minutes by the API)
   GET /api/public/achievements/{code}      one badge with up to 100 earners, newest first ("Recent earners")
   GET /api/public/hunters/{id}/badges      with ?hunter=<id>: which badges that hunter holds

   achievements.html#<code> opens on that badge. While the API has no bounties (404, or 503 without the tables) the
   page says the board opens soon. Every word from the API is text (textContent). */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var B = window.HvBadges;
  var $ = function (id) { return document.getElementById(id); };
  if (!B || !$("ach-grid")) return;
  var el = B.el;
  var TIER_ORDER = [1, 2, 3, 4];
  var state = { category: "all", tier: "all", mine: "all", board: null, hunter: null, earned: {} };
  var params = new URLSearchParams(window.location.search);
  var hunterId = /^\d+$/.test(params.get("hunter") || "") ? params.get("hunter") : null;

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function num(n) { return Number(n || 0).toLocaleString(); }
  function day(iso) {
    if (!iso) return "";
    if (window.HvTime) return HvTime.text(iso, { time: false }) || "";
    var d = new Date(iso);
    return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
  }

  function request(path) {
    return fetch(API + path, { cache: "no-store" }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, ok: r.ok, data: d }; });
    });
  }

  function hunterLink(e) {
    var a = el("a", null, e.name || "Hunter");
    a.href = "/hunters.html?id=" + encodeURIComponent(e.characterId);
    return a;
  }

  function chips(holder, key, options) {
    clear(holder);
    options.forEach(function (o) {
      var c = el("button", "chip", o[1]);
      c.type = "button";
      c.setAttribute("data-" + key, o[0]);
      c.setAttribute("aria-pressed", String(state[key] === o[0]));
      c.addEventListener("click", function () {
        state[key] = o[0];
        Array.prototype.forEach.call(holder.children, function (x) {
          x.setAttribute("aria-pressed", String(x.getAttribute("data-" + key) === o[0]));
        });
        renderGrid();
      });
      holder.appendChild(c);
    });
    holder.hidden = options.length <= 2;
  }

  function card(b) {
    var earned = state.earned[b.code];
    var li = el("li", "ach-card" + (hunterId && !earned ? " is-unearned" : ""));
    li.id = b.code;
    li.setAttribute("data-category", b.category || "");
    li.setAttribute("data-tier", String(B.tier(b.tier)));
    li.appendChild(B.node(b, "lg"));
    var h = el("h2");
    // Monster names: Current / Official (js/names.js): a badge's name and how-to follow the switch
    var show = window.HvNames ? window.HvNames.show : function (t) { return t; };
    var a = el("a", null, show(b.name) || "???");
    a.href = "#" + encodeURIComponent(b.code);
    h.appendChild(a);
    li.appendChild(h);
    li.appendChild(el("span", "ach-tier", B.tierName(b) + " · " + B.categoryName(b.category)));
    li.appendChild(el("p", "ach-how", show(b.howTo) || (b.secret ? "A secret badge: the first hunter to earn it reveals how." : "")));
    if (earned) li.appendChild(el("p", "ach-mine", "Earned" + (earned.earnedAt ? " " + day(earned.earnedAt) : "")));
    var holders = Number(b.holders) || 0;
    var stats = holders === 0 ? "No hunter has it yet. Be the first!"
      : num(holders) + (holders === 1 ? " hunter has it" : " hunters have it");
    if (b.rarity !== null && b.rarity !== undefined && holders) stats += " · " + b.rarity + "% of active hunters";
    li.appendChild(el("p", "ach-stats", stats));
    if (holders && b.rarity !== null && b.rarity !== undefined) {
      var rbar = el("div", "ach-rarity");
      rbar.setAttribute("aria-hidden", "true");
      var fill = el("span");
      fill.style.width = Math.max(2, Math.min(100, Number(b.rarity) || 0)) + "%";
      rbar.appendChild(fill);
      li.appendChild(rbar);
    }
    var first = Array.isArray(b.firstEarners) ? b.firstEarners : [];
    if (first.length) {
      var p = el("p", "ach-earners");
      p.appendChild(document.createTextNode("First to earn it: "));
      first.forEach(function (e, i) {
        if (i) p.appendChild(document.createTextNode(", "));
        p.appendChild(hunterLink(e));
        if (e.earnedAt) p.appendChild(document.createTextNode(" (" + day(e.earnedAt) + ")"));
      });
      li.appendChild(p);
    }
    if (holders > first.length) {
      var more = el("button", "ghost-btn small ach-more", "Recent earners");
      more.type = "button";
      more.addEventListener("click", function () { recent(b.code, li, more); });
      li.appendChild(more);
    }
    return li;
  }

  function recent(code, li, button) {
    button.disabled = true;
    button.textContent = "Loading";
    request("/api/public/achievements/" + encodeURIComponent(code)).then(function (r) {
      var box = el("div", "ach-earners");
      var list = r.ok && r.data && Array.isArray(r.data.earners) ? r.data.earners.slice(0, 10) : null;
      if (!list) {
        box.textContent = "The earners could not be loaded right now.";
      } else {
        box.appendChild(document.createTextNode("Most recent:"));
        var ol = el("ol");
        list.forEach(function (e) {
          var item = el("li");
          item.appendChild(hunterLink(e));
          if (e.earnedAt) item.appendChild(document.createTextNode(" · " + day(e.earnedAt)));
          ol.appendChild(item);
        });
        box.appendChild(ol);
      }
      button.replaceWith(box);
    }).catch(function () {
      button.disabled = false;
      button.textContent = "Recent earners";
    });
  }

  function shown(b) {
    if (state.category !== "all" && (b.category || "") !== state.category) return false;
    if (state.tier !== "all" && String(B.tier(b.tier)) !== state.tier) return false;
    if (state.mine === "earned" && !state.earned[b.code]) return false;
    if (state.mine === "missing" && state.earned[b.code]) return false;
    return true;
  }

  function renderGrid() {
    var grid = $("ach-grid");
    clear(grid);
    var list = (state.board.badges || []).filter(shown);
    list.forEach(function (b) { grid.appendChild(card(b)); });
    var total = (state.board.badges || []).length;
    $("ach-count").textContent = list.length === total ? total + " badges" : list.length + " of " + total + " badges";
    $("ach-empty").hidden = list.length > 0;
  }

  function renderTotals(board) {
    var t = board.totals || {};
    var box = $("ach-totals");
    clear(box);
    [["Badges to earn", num(t.badges)], ["Earned this week", num(t.earnedThisWeek)],
     ["Active hunters (90 days)", num(t.activeHunters)]].forEach(function (pair) {
      var c = el("div", "stat-card");
      c.appendChild(el("span", "stat-label", pair[0]));
      c.appendChild(el("span", "stat-value", pair[1]));
      box.appendChild(c);
    });
  }

  function renderTop(board) {
    var top = Array.isArray(board.top) ? board.top : [];
    var ol = $("ach-top");
    clear(ol);
    top.forEach(function (h) {
      var li = el("li");
      li.appendChild(hunterLink(h));
      li.appendChild(document.createTextNode(" · " + num(h.count) + (Number(h.count) === 1 ? " badge" : " badges")));
      ol.appendChild(li);
    });
    $("ach-top-panel").hidden = !top.length;
  }

  function goToHash() {
    var code = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    if (!code) return;
    var target = document.getElementById(code);
    if (!target || !target.classList.contains("ach-card")) return;
    Array.prototype.forEach.call(document.querySelectorAll(".ach-card.is-target"), function (n) { n.classList.remove("is-target"); });
    target.classList.add("is-target");
    target.scrollIntoView({ block: "center" });
  }

  function render(board) {
    state.board = board;
    $("ach-off").hidden = true;
    $("ach-main").hidden = false;
    renderTotals(board);
    var cats = [], tiers = [];
    (board.badges || []).forEach(function (b) {
      if (cats.indexOf(b.category || "") === -1) cats.push(b.category || "");
      if (tiers.indexOf(B.tier(b.tier)) === -1) tiers.push(B.tier(b.tier));
    });
    var order = Object.keys(B.CATEGORIES);
    cats.sort(function (a, b) { return (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99; });
    chips($("ach-cat"), "category", [["all", "All"]].concat(cats.map(function (c) { return [c, B.categoryName(c)]; })));
    chips($("ach-tier"), "tier", [["all", "Every tier"]].concat(TIER_ORDER.filter(function (t) { return tiers.indexOf(t) !== -1; })
      .map(function (t) { return [String(t), B.TIERS[t]]; })));
    renderGrid();
    renderTop(board);
    goToHash();
  }

  function off() {
    $("ach-main").hidden = true;
    $("ach-off").hidden = false;
  }

  function failed() {
    $("ach-main").hidden = true;
    var box = $("ach-off");
    box.hidden = false;
    clear(box);
    box.appendChild(el("p", "form-alert", "The achievement board could not be loaded right now."));
    var retry = el("button", "ghost-btn small", "Try again");
    retry.type = "button";
    retry.addEventListener("click", function () { window.location.reload(); });
    box.appendChild(retry);
  }

  // ?hunter=<id>: mark that hunter's badges and add "Earned / Not yet" chips.
  function loadHunter() {
    if (!hunterId) return Promise.resolve();
    return Promise.all([request("/api/public/hunters/" + hunterId + "/badges"), request("/api/public/hunters/" + hunterId)])
      .then(function (both) {
        var badges = both[0], hunter = both[1];
        if (!badges.ok || !badges.data) { hunterId = null; return; }
        (badges.data.badges || []).forEach(function (b) { state.earned[b.code] = b; });
        var name = hunter.ok && hunter.data && hunter.data.name ? hunter.data.name : "Hunter " + hunterId;
        var line = $("ach-hunter");
        clear(line);
        line.appendChild(document.createTextNode("Badges of "));
        var a = el("a", null, name);
        a.href = "/hunters.html?id=" + encodeURIComponent(hunterId);
        line.appendChild(a);
        line.appendChild(document.createTextNode(": " + num(badges.data.count) + " / " + num(badges.data.total) + ". "));
        var all = el("a", null, "Show the whole board");
        all.href = "/achievements.html";
        line.appendChild(all);
        line.hidden = false;
        chips($("ach-mine"), "mine", [["all", "All"], ["earned", "Earned"], ["missing", "Not yet"]]);
      })
      .catch(function () { hunterId = null; });
  }

  request("/api/public/achievements").then(function (r) {
    if (r.status === 404 || r.status === 503) { off(); return; }
    if (!r.ok || !r.data) { failed(); return; }
    return loadHunter().then(function () { render(r.data); });
  }).catch(failed);

  window.addEventListener("hashchange", goToHash);
})();
