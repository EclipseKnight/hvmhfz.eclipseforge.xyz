/* Sky Corridor page: the town's Duremudira progress per district, the hunter boards (floors, Duremudira kills or tower clears,
   per district, all time or this week; #district-N opens a district's board), the guild missions and the present box, from
   /api/public/sky/* (js/sky.js). While the API has no Sky Corridor endpoints yet (404) or its
   database has no Sky Corridor tables (tracking: false) the page says the stats are coming soon. */
(function () {
  "use strict";

  var S = window.Sky;
  var el = S.el, num = S.num;
  var TOP = 50;

  function byId(id) { return document.getElementById(id); }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  // Whether the API counts real Duremudira kills (overview: killsTracked, goals.kills, totals.kills).
  // False until the overview says so: an older API shows the old clears display.
  var killsTracked = false;
  var lastBoard = null;

  var DATA_PANELS = ["sky-overview", "leaderboard", "missions", "rewards"];
  var soonShown = false;

  function soon() {
    if (soonShown) return;
    soonShown = true;
    byId("sky-soon").hidden = false;
    DATA_PANELS.forEach(function (id) { byId(id).hidden = true; });
  }

  function failed(error) {
    if (error && error.status === 404) { soon(); return true; }
    return false;
  }

  function placeholder(node, text) {
    clear(node);
    node.appendChild(el("p", "note-text", text));
  }

  /* ---- Overview ---- */

  function overview(data) {
    if (!data.tracking) { soon(); return; }
    var goals = data.goals || {};
    var totals = data.totals || {};
    var tracked = data.killsTracked === true && goals.kills !== undefined && totals.kills !== undefined;
    var grid = byId("sky-totals");
    clear(grid);
    if (tracked) {
      grid.appendChild(S.statCard("Duremudira kills", num(totals.kills)));
      grid.appendChild(S.statCard("Sky Corridor clears", num(totals.clears)));
    } else {
      grid.appendChild(S.statCard("Duremudira clears", num(totals.clears)));
    }
    grid.appendChild(S.statCard("Floors climbed", num(totals.floors)));
    grid.appendChild(S.statCard("Hunters with a clear", num(totals.players)));
    grid.appendChild(S.statCard("Last clear", data.lastActivity ? S.when(data.lastActivity) : "None yet"));
    byId("sky-goals-note").textContent = tracked
      ? "goals per district: " + num(goals.kills) + " Duremudira kills, " + num(goals.floors) + " floors"
      : "goals per district: " + num(goals.clears) + " clears, " + num(goals.floors) + " floors";
    var wasTracked = killsTracked;
    killsTracked = tracked;
    document.querySelector('#sky-board-chips [data-board="kills"]').hidden = !tracked;
    if (wasTracked !== tracked && lastBoard) renderBoard(lastBoard);

    var list = byId("sky-districts");
    clear(list);
    (data.districts || []).forEach(function (d) {
      var card = el("div", "sky-district");
      var head = el("div", "sky-district-head");
      head.appendChild(el("h3", null, S.districtName(d.district)));
      head.appendChild(el("span", "badge" + (d.shownInGame ? " good" : ""), d.shownInGame ? "Shown in town" : "On District Progress"));
      card.appendChild(head);
      var bars = el("ol", "weapon-bars sky-bars");
      if (tracked) {
        bars.appendChild(S.bar("Duremudira kills", d.killsPercent || 0,
          num(d.kills) + " / " + num(goals.kills) + (d.killsGoalReached ? " · done" : ""), d.killsGoalReached));
      } else {
        bars.appendChild(S.bar("Duremudira clears", d.clearsPercent || 0,
          num(d.clears) + " / " + num(goals.clears) + (d.clearsGoalReached ? " · done" : ""), d.clearsGoalReached));
      }
      bars.appendChild(S.bar("Floors", d.floorsPercent || 0,
        num(d.floors) + " / " + num(goals.floors) + (d.floorsGoalReached ? " · done" : ""), d.floorsGoalReached));
      card.appendChild(bars);
      // party runs (a party of four is one run) and tower clears (once per hunter) of this district
      var counts = [num(d.players) + (d.players === 1 ? " hunter" : " hunters")];
      if (tracked && d.runs !== undefined) counts.push(num(d.runs) + (d.runs === 1 ? " party run" : " party runs"));
      if (tracked) counts.push(num(d.clears) + (d.clears === 1 ? " Sky Corridor clear" : " Sky Corridor clears"));
      card.appendChild(el("p", "note-text", counts.join(" · ")
        + " · last clear " + (d.lastActivity ? S.when(d.lastActivity) : "none yet")));
      var boardLink = S.link(S.districtName(d.district) + " board", "#district-" + d.district);
      boardLink.addEventListener("click", function (event) {
        event.preventDefault();
        history.replaceState(null, "", "#district-" + d.district);
        state.district = String(d.district);
        showBoard();
        byId("leaderboard").scrollIntoView();
      });
      var boardLine = el("p", "note-text");
      boardLine.appendChild(boardLink);
      card.appendChild(boardLine);
      list.appendChild(card);
    });
  }

  /* ---- Leaderboard ---- */

  var BOARDS = { floors: "Floors climbed", kills: "Duremudira kills", clears: "Sky Corridor clears" };
  var state = { board: "floors", district: "all", period: "all" };
  var boardKey = "";

  function press(groupId, attribute, value) {
    Array.prototype.forEach.call(byId(groupId).querySelectorAll(".chip"), function (chip) {
      chip.setAttribute("aria-pressed", chip.getAttribute(attribute) === value ? "true" : "false");
    });
  }

  // The table's second number column: floors board shows kills (clears when kills are not tracked),
  // the kills and clears boards show floors.
  function renderBoard(data) {
    var holder = byId("sky-board");
    var board = data.board || state.board;
    var other = board === "floors" ? (killsTracked ? "kills" : "clears") : "floors";
    byId("sky-board-note").textContent = num(data.hunters) + (data.hunters === 1 ? " hunter" : " hunters")
      + (data.from ? " · since " + S.when(data.from) : "");
    clear(holder);
    holder.appendChild(S.table(
      [["#", "rank"], ["Hunter"], [BOARDS[board], "num"], [BOARDS[other], "num"], ["Guild"], ["Last clear"]],
      (data.entries || []).map(function (e) {
        return [String(e.rank), S.hunterLink(e.charId, e.name), num(e.value), num(e[other]),
          e.guildId ? S.guildLink(e.guildId, e.guildName) : (e.guildName || "-"), S.when(e.lastAt)];
      }),
      state.period === "week" ? "Nobody has cleared a Sky Corridor quest this week yet."
        : "Nobody has cleared a Sky Corridor quest yet. Be the first!"));
  }

  function showBoard() {
    press("sky-board-chips", "data-board", state.board);
    press("sky-district-chips", "data-district", state.district);
    press("sky-period-chips", "data-period", state.period);
    byId("sky-week-rule").hidden = state.period !== "week";
    var since = byId("sky-week-local");
    if (since && window.HvTime && HvTime.mode() !== "utc") since.textContent = " (" + HvTime.text(Date.UTC(2026, 10, 16), { date: "weekday" }) + ")";
    byId("sky-board-title").textContent = BOARDS[state.board]
      + (state.district === "all" ? ", all districts" : ", " + S.districtName(state.district))
      + (state.period === "week" ? ", this week" : ", all time");
    var key = state.board + "-" + state.district + "-" + state.period;
    boardKey = key;
    var holder = byId("sky-board");
    placeholder(holder, "Loading");
    S.request("/api/public/sky/leaderboard?board=" + state.board + "&district=" + state.district
      + "&period=" + state.period + "&limit=" + TOP).then(function (data) {
      if (boardKey !== key) return;
      if (!data.tracking) { soon(); return; }
      lastBoard = data;
      renderBoard(data);
    }).catch(function (error) {
      if (boardKey !== key || failed(error)) return;
      placeholder(holder, "Could not load this board. Try again in a moment.");
    });
  }

  function chipGroup(id, attribute, field) {
    byId(id).addEventListener("click", function (event) {
      var chip = event.target.closest(".chip");
      if (!chip) return;
      state[field] = chip.getAttribute(attribute);
      showBoard();
    });
  }

  /* ---- Guild missions ---- */

  var missionList = [];
  var missionPage = 1;

  function showMissionPage() {
    press("sky-page-chips", "data-page", String(missionPage));
    var holder = byId("sky-page");
    clear(holder);
    var rows = missionList.filter(function (m) { return m.page === missionPage; }).map(function (m) {
      return [String(m.slot), S.missionLabel(m.typeName), S.districtName(m.block), num(m.goal)];
    });
    holder.appendChild(S.table([["#", "rank"], ["Mission"], ["District"], ["Goal", "num"]], rows,
      "No missions on this page."));
  }

  function missionCell(missions) {
    var list = el("ul", "sky-mission-list");
    (missions || []).forEach(function (m) {
      var item = el("li", m.percent >= 100 ? "is-done" : null);
      item.appendChild(el("span", null, S.missionLabel(m.typeName) + " (" + S.districtName(m.block) + ")"));
      item.appendChild(el("strong", null, " " + num(m.current) + " / " + num(m.goal) + " · " + (m.percent || 0) + "%"));
      list.appendChild(item);
    });
    return list;
  }

  function guilds(data) {
    if (!data.tracking) { soon(); return; }
    missionList = data.missions || [];
    var pages = data.pages || Math.ceil(missionList.length / 3);
    var chips = byId("sky-page-chips");
    clear(chips);
    for (var p = 1; p <= pages; p++) {
      var chip = el("button", "chip", "Page " + p);
      chip.type = "button";
      chip.setAttribute("data-page", String(p));
      chip.setAttribute("aria-pressed", "false");
      chips.appendChild(chip);
    }
    byId("sky-missions-note").textContent = num(missionList.length) + " missions on " + num(pages) + " pages";
    showMissionPage();

    byId("sky-guilds-note").textContent = num(data.total) + (data.total === 1 ? " guild" : " guilds");
    var holder = byId("sky-guilds");
    clear(holder);
    holder.appendChild(S.table(
      [["#", "rank"], ["Guild"], ["Page", "num"], ["This page's missions"], ["Members", "num"], ["Helped", "num"]],
      (data.guilds || []).map(function (g) {
        return [String(g.rank), S.guildLink(g.guildId, g.name), g.allDone ? num(g.page) + " (all done)" : num(g.page),
          missionCell(g.missions), num(g.members), num(g.contributors)];
      }),
      "No guild has started the Sky Corridor missions yet."));
  }

  /* ---- Present box ---- */

  function rewards(data) {
    if (!data.tracking) { soon(); return; }
    var holder = byId("sky-rewards");
    clear(holder);
    // floors, then clears, then each district's Early Reward (kind district, threshold = the district)
    var ORDER = { floors: 0, clears: 1, district: 2 };
    var list = (data.rewards || []).slice().sort(function (a, b) {
      var ka = a.kind in ORDER ? ORDER[a.kind] : 3, kb = b.kind in ORDER ? ORDER[b.kind] : 3;
      return ka !== kb ? ka - kb : a.threshold - b.threshold || a.id - b.id;
    });
    holder.appendChild(S.table(
      [["Milestone"], ["Reward"], ["Hunters there", "num"], ["Received", "num"]],
      list.map(function (r) {
        return [S.milestone(r.kind, r.threshold), (r.itemName || "Item " + r.itemId) + " x" + num(r.quantity),
          num(r.reached), num(r.claimed)];
      }),
      "No present box rewards are set up."));
  }

  function load(path, render, holderId) {
    S.request(path).then(render).catch(function (error) {
      if (failed(error)) return;
      if (holderId) placeholder(byId(holderId), "Could not load this. Try again in a moment.");
    });
  }

  // #district-N (the district cards' and the hunter profile's links): that district's board.
  function districtFromHash() {
    var m = /^#district-([1-4])$/.exec(location.hash);
    if (!m) return false;
    state.district = m[1];
    return true;
  }
  window.addEventListener("hashchange", function () {
    if (!districtFromHash()) return;
    showBoard();
    byId("leaderboard").scrollIntoView();
  });
  var startDistrict = districtFromHash();

  chipGroup("sky-board-chips", "data-board", "board");
  chipGroup("sky-district-chips", "data-district", "district");
  chipGroup("sky-period-chips", "data-period", "period");
  byId("sky-page-chips").addEventListener("click", function (event) {
    var chip = event.target.closest(".chip");
    if (!chip) return;
    missionPage = Number(chip.getAttribute("data-page"));
    showMissionPage();
  });

  load("/api/public/sky/overview", overview, "sky-districts");
  showBoard();
  if (startDistrict) byId("leaderboard").scrollIntoView();
  load("/api/public/sky/guilds?limit=" + TOP, guilds, "sky-guilds");
  load("/api/public/sky/rewards", rewards, "sky-rewards");
})();
