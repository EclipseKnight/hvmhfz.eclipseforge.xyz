/* Leaderboards: timed hunt boards (top hunters, top guilds, most hunted monsters) for this week, last
   week, this month, last month and all time, plus guild RP. The hunt boards come from one API call per
   period (/api/public/leaderboards/hunts); guild RP from the guild list sorted by RP; the Hunting Road
   clear board from /api/public/road/leaderboard, one board per rotation and per Road (open or solo); the Sky
   Corridor board: tower points, or Duremudira kills, floors or tower clears for all districts or one; the
   newest quest records with a quest search from js/quest-records.js, once the API has them.
   This page only picks the board, numbers the rows and shows them. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOP = 100; // the API's largest page size

  var PERIODS = {
    week: "this week",
    lastweek: "last week",
    month: "this month",
    lastmonth: "last month",
    all: "all time"
  };

  function hunterLink(hunter) {
    var link = el("a", null, hunter.name || "Unknown");
    link.href = "/hunters.html?id=" + hunter.id;
    return link;
  }

  function roadHunterLink(entry) {
    var link = el("a", null, entry.name || "Unknown");
    link.href = "/hunters.html?id=" + entry.characterId;
    return link;
  }

  // "28 Oct, 14:05 UTC": when the hunter first reached their best floor of the rotation.
  function when(time) {
    return new Date(time).toLocaleString(undefined, {
      day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC"
    }) + " UTC";
  }

  function towerHunterLink(entry) {
    var link = el("a", null, entry.name || "Unknown");
    link.href = "/hunters.html?id=" + entry.charId;
    return link;
  }

  var MODES = { open: "Open Road", solo: "Solo Road" };

  function guildLink(guild) {
    var link = el("a", null, guild.name || "Unknown");
    link.href = "/guilds.html?id=" + guild.id;
    return link;
  }

  // Each board: where its rows come from, the value(s) that decide the order (rows with the same
  // score share a rank, as on in-game boards), and the columns after the rank.
  var BOARDS = {
    hunters: {
      title: "Top hunters",
      timed: true,
      rows: function (data) { return data.hunters; },
      score: function (h) { return [h.kills]; },
      columns: [
        ["Hunter", hunterLink],
        ["Hunts", function (h) { return num(h.kills); }, "num"],
        ["Monsters", function (h) { return num(h.species); }, "num"],
        ["Guild", function (h) { return h.guildName || "-"; }]
      ]
    },
    guilds: {
      title: "Top guilds",
      timed: true,
      note: "hunts by current members",
      rows: function (data) { return data.guilds; },
      score: function (g) { return [g.kills]; },
      columns: [
        ["Guild", guildLink],
        ["Hunts", function (g) { return num(g.kills); }, "num"],
        ["Hunters", function (g) { return num(g.hunters); }, "num"]
      ]
    },
    monsters: {
      title: "Most hunted",
      timed: true,
      rows: function (data) { return data.monsters; },
      score: function (m) { return [m.kills]; },
      columns: [
        ["Monster", function (m) { return MonsterLinks.anchor(m); }],
        ["Hunts", function (m) { return num(m.kills); }, "num"]
      ]
    },
    rp: {
      title: "Guild RP",
      note: "guild rank points, all time",
      path: "/api/public/guilds?sort=rp&page=0&size=" + TOP,
      rows: function (data) { return data.items.filter(function (g) { return g.rankRp > 0; }); },
      score: function (g) { return [g.rankRp]; },
      columns: [
        ["Guild", guildLink],
        ["RP", function (g) { return num(g.rankRp); }, "num"],
        ["Members", function (g) { return num(g.members); }, "num"],
        ["Leader", function (g) { return g.leader || "Unknown"; }]
      ]
    },
    tower: {
      title: "Sky Corridor",
      note: "Sky Corridor points from cleared Sky Corridor quests",
      path: "/api/public/sky/tower-points?limit=" + TOP,
      empty: "No Sky Corridor points yet. They count from cleared Sky Corridor quests once the server turns them on.",
      rows: function (data) { return data.tracking ? (data.entries || []) : []; },
      score: function (e) { return [e.towerPoints]; },
      columns: [
        ["Hunter", towerHunterLink],
        ["Guild", function (e) { return e.guildName || "-"; }],
        ["Sky Corridor Rank", function (e) { return num(e.towerRank); }, "num"],
        ["Sky Corridor Points", function (e) { return num(e.towerPoints); }, "num"]
      ]
    },
    road: {
      title: "Hunting Road",
      road: true,
      empty: "Nobody has cleared a floor in this rotation yet.",
      rows: function (data) { return data.entries; },
      // a saved best has no date: hunters on the same floor are told apart by their points
      score: function (e) { return [e.floor, e.reachedAt || "saved-" + e.points]; },
      columns: [
        ["Hunter", roadHunterLink],
        ["Floor", function (e) { return num(e.floor); }, "num"],
        ["Points", function (e) {
          return e.points === null || e.points === undefined ? "-" : num(e.points);
        }, "num"],
        ["Reached", function (e) {
          if (!e.reachedAt) return "Saved best";
          return window.HvTime ? HvTime.node(e.reachedAt, { year: "auto" }) : when(e.reachedAt);
        }],
        ["Floors climbed", function (e) {
          // before tracking began only each hunter's best was saved: no floor count to show
          return e.floorsClimbed > 0 ? num(e.floorsClimbed) : "-";
        }, "num"],
        ["Attempts", function (e) {
          // every stay on a Hunting Road quest, cleared or not; 0 means none recorded in this window
          return e.attempts === undefined ? "-" : num(e.attempts);
        }, "num"],
        ["Guild", function (e) { return e.guildName || "-"; }]
      ]
    },
    // drawn by js/quest-records.js in #records-view; the chip shows once the API answers (recordsReady)
    records: { title: "Quest records", note: "the newest record of each quest, solo and party", records: true }
  };
  var recordsReady = false, recordsDrawn = false;

  // The Sky Corridor board: tower points (#tower), or a hunter board of /api/public/sky/leaderboard for all
  // districts or one: #tower-kills-all, #tower-floors-3, #tower-clears-1 (all time).
  var SKY_BOARDS = { points: "Sky Corridor points", kills: "Duremudira kills", floors: "Floors climbed", clears: "Sky Corridor clears" };
  var SKY_DISTRICTS = { all: "all districts", 1: "District 1", 2: "District 2", 3: "District 3", 4: "District 4" };

  function skyBoard(kind, district) {
    if (kind === "points") return BOARDS.tower;
    var here = district === "all" ? "" : " in " + SKY_DISTRICTS[district];
    return {
      title: "Sky Corridor",
      sky: true,
      note: kind === "kills" ? "the hunter's own Duremudira kills, all time"
        : kind === "floors" ? "floors climbed in Sky Corridor quests, all time" : "cleared Sky Corridor quests, all time",
      path: "/api/public/sky/leaderboard?board=" + kind + "&district=" + district + "&period=all&limit=" + TOP,
      empty: kind === "kills" ? "Nobody has killed Duremudira" + here + " yet."
        : "Nobody has cleared a Sky Corridor quest" + here + " yet.",
      rows: function (data) { return data.tracking ? (data.entries || []) : []; },
      // the API breaks ties (the other numbers, then who got there first): keep its order and ranks
      score: function (e) { return [e.rank]; },
      columns: [
        ["Hunter", towerHunterLink],
        ["Guild", function (e) { return e.guildName || "-"; }],
        ["Duremudira kills", function (e) { return num(e.kills); }, "num"],
        ["Sky Corridor clears", function (e) { return num(e.clears); }, "num"],
        ["Floors", function (e) { return num(e.floors); }, "num"]
      ]
    };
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

  function request(path) {
    return fetch(API + path, { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }

  // One request answers all three hunt boards of a period; keep it while the page is open.
  var huntCache = {};
  function huntBoards(period) {
    if (!huntCache[period]) {
      huntCache[period] = request("/api/public/leaderboards/hunts?period=" + period + "&limit=" + TOP)
        .catch(function (error) { delete huntCache[period]; throw error; });
    }
    return huntCache[period];
  }

  function sameScore(a, b) {
    return a.length === b.length && a.every(function (value, i) { return value === b[i]; });
  }

  // Standard competition ranking: 1, 2, 2, 4. Rows arrive already sorted by the API.
  function ranks(rows, score) {
    var result = [];
    rows.forEach(function (row, i) {
      var tied = i > 0 && sameScore(score(row), score(rows[i - 1]));
      result.push(tied ? result[i - 1] : i + 1);
    });
    return result;
  }

  function day(time) {
    return new Date(time).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
  }

  // "26 Oct to now, resets in 4d 8h" for a running period, "19 Oct to 25 Oct (UTC)" for a finished one.
  function periodNote(data) {
    if (!data.from) return "all time, in-game Monster List counts";
    var text = day(data.from) + " to ";
    if (!data.resetsAt) return text + day(new Date(data.to).getTime() - 1) + " (UTC)";
    var left = Math.max(0, new Date(data.resetsAt).getTime() - Date.now());
    var days = Math.floor(left / 86400000);
    var hours = Math.floor((left % 86400000) / 3600000);
    // The reset is 00:00 UTC; say when that is for the visitor (js/time.js).
    var at = window.HvTime ? ": " + HvTime.boundary(data.resetsAt, "UTC", 0, { weekday: true }) : "";
    return text + "now, resets in " + (days ? days + "d " : "") + hours + "h" + at;
  }

  function message(board, text) {
    var body = document.getElementById("board-body");
    clear(body);
    var row = el("tr");
    var cell = el("td", "empty-cell", text);
    cell.colSpan = board.columns.length + 1;
    row.appendChild(cell);
    body.appendChild(row);
  }

  function render(board, rows) {
    if (!rows.length) {
      message(board, board.empty || (board.timed ? "No hunts logged in this period yet." : "Nobody on this board yet."));
      return;
    }
    var body = document.getElementById("board-body");
    clear(body);
    var rowRanks = ranks(rows, board.score);
    rows.forEach(function (entry, i) {
      var row = el("tr");
      // a medal for the top three (css/styles.css "Leaderboards"); ties share it
      row.appendChild(el("td", rowRanks[i] <= 3 ? "rank medal-" + rowRanks[i] : "rank", String(rowRanks[i])));
      board.columns.forEach(function (column) {
        var cell = el("td", column[2] || null);
        var value = column[1](entry);
        if (typeof value === "string") cell.textContent = value;
        else cell.appendChild(value);
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
  }

  function press(groupId, attribute, value) {
    Array.prototype.forEach.call(document.querySelectorAll("#" + groupId + " .chip"), function (chip) {
      chip.setAttribute("aria-pressed", chip.getAttribute(attribute) === value ? "true" : "false");
    });
  }

  // The address keeps the board and period: #hunters-week, #guilds-month, #monsters-all, #rp, #records, #tower (Sky Corridor
  // hunter boards: #tower-kills-all, #tower-floors-3, see skyBoard); for the
  // Road, the Road and the rotation: #road (open, current), #road-solo, #road-open-2, #road-open-original,
  // #road-solo-v50800947e8d2 (a Road that was never a rotation).
  // Older links (#hr and #gr from the removed rank boards, #guilds from the guild page) still work.
  var LEGACY = { hr: "hunters-week", gr: "hunters-week", guilds: "rp" };
  function parse(hash) {
    hash = LEGACY[hash] || hash;
    var parts = hash.split("-");
    return {
      board: BOARDS[parts[0]] && (parts[0] !== "records" || recordsReady) ? parts[0] : "hunters",
      period: PERIODS[parts[1]] ? parts[1] : "week",
      mode: MODES[parts[1]] ? parts[1] : "open",
      rotation: /^(\d+|original|v[0-9a-f]{12})$/.test(parts[2] || "") ? parts[2] : "current",
      sky: SKY_BOARDS[parts[1]] ? parts[1] : "points",
      district: /^[1-4]$/.test(parts[2] || "") ? parts[2] : "all"
    };
  }

  function rotationLabel(r) {
    if (r.key === "original") return "Original Road";
    // A Road that was never a rotation (key "v" + its sha256's start), e.g. a solo half players can pick.
    if (r.number === null || r.number === undefined) return r.name || "Road " + String(r.key).slice(1, 9);
    if (r.number !== null && r.number !== undefined && r.number <= 0) return r.name || "Base Road";
    return "Rotation " + r.number + (r.name ? ": " + r.name : "");
  }

  // Fills the rotation picker from the API's list (newest first) and selects the one shown.
  function fillRotations(data) {
    var select = document.getElementById("road-rotation");
    clear(select);
    data.rotations.forEach(function (r) {
      var option = el("option", null, rotationLabel(r) + (r.current ? " (live)" : ""));
      option.value = r.current ? "current" : r.key;
      select.appendChild(option);
    });
    select.value = data.rotation.current ? "current" : data.rotation.key;
  }

  // "Ice Road by Bravo · 27 Oct to now" and, when tracking began inside the rotation, from when.
  // "Weeks start Monday 00:00 UTC" on the page: add when that is for the visitor.
  (function () {
    var span = document.getElementById("week-start-local");
    if (span && window.HvTime && HvTime.mode() !== "utc") span.textContent = " (" + HvTime.text(Date.UTC(2026, 10, 16), { date: "weekday" }) + ")";
  })();

  function roadNote(data) {
    var r = data.rotation;
    var bits = [];
    if (r.designer) bits.push("designed by " + r.designer);
    // with the year when the rotation is not all in this year
    var thisYear = new Date().getUTCFullYear();
    var withYear = (r.from && new Date(r.from).getUTCFullYear() !== thisYear) ||
      (r.to && new Date(r.to).getUTCFullYear() !== thisYear);
    function date(time) {
      return withYear ? new Date(time).toLocaleDateString(undefined,
        { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : day(time);
    }
    var from = r.from ? date(r.from) : null;
    var to = r.to ? date(new Date(r.to).getTime() - 1) : "now";
    // With js/time.js: the rotation's start and end as moments in the visitor's time zone.
    if (window.HvTime) {
      var opts = { year: withYear ? true : "auto" };
      from = r.from ? HvTime.text(r.from, opts) : null;
      to = r.to ? HvTime.text(r.to, opts) : "now";
      if (from) bits.push(from + " to " + to);
      else if (r.to) bits.push("until " + to);
    } else if (from) bits.push(from + " to " + to + " (UTC)");
    else if (r.to) bits.push("until " + to + " (UTC)");
    var endedBeforeTracking = r.to && data.trackingSince && new Date(r.to) <= new Date(data.trackingSince);
    if (endedBeforeTracking) {
      bits.push("ran before floors were tracked");
    } else if (data.trackingSince && (!r.from || new Date(data.trackingSince) > new Date(r.from))) {
      bits.push("clears tracked since " + (window.HvTime ? HvTime.text(data.trackingSince, { year: "auto" }) : day(data.trackingSince)));
    }
    if (data.hunters) bits.push(num(data.hunters) + (data.hunters === 1 ? " hunter" : " hunters"));
    if (data.savedBests) {
      bits.push(data.savedBests === data.hunters ? "every floor is a saved best (no date)"
        : num(data.savedBests) + " from saved bests (no date)");
    }
    return bits.join(" · ");
  }

  var current = "";

  function show(hash) {
    var choice = parse(hash);
    var isSky = choice.board === "tower";
    var board = isSky ? skyBoard(choice.sky, choice.district) : BOARDS[choice.board];
    var key = board.road
      ? ["road", choice.mode, choice.rotation].join("-")
      : isSky ? ["tower", choice.sky, choice.district].join("-")
      : choice.board + "-" + choice.period;
    current = key;

    press("board-chips", "data-board", choice.board);
    press("period-chips", "data-period", choice.period);
    press("mode-chips", "data-mode", choice.mode);
    press("sky-board-chips", "data-sky", choice.sky);
    press("sky-district-chips", "data-district", choice.district);
    document.getElementById("sky-board-chips").hidden = !isSky;
    document.getElementById("sky-district-chips").hidden = !board.sky;
    document.getElementById("period-chips").hidden = !board.timed;
    document.getElementById("road-controls").hidden = !board.road;
    document.getElementById("road-rule").hidden = !board.road;
    document.getElementById("board-title").textContent =
      board.title + (board.timed ? ", " + PERIODS[choice.period] : "") + (board.road ? ", " + MODES[choice.mode] : "")
      + (board.sky ? ", " + SKY_BOARDS[choice.sky] + ", " + SKY_DISTRICTS[choice.district] : "");
    document.getElementById("board-note").textContent = board.note || "";
    document.getElementById("records-view").hidden = !board.records;
    document.getElementById("board-table").hidden = !!board.records;
    if (board.records) {
      if (!recordsDrawn) window.HvQuestRecords.latest(document.getElementById("records-latest"));
      recordsDrawn = true;
      return;
    }

    var head = document.getElementById("board-head");
    clear(head);
    var headRow = el("tr");
    headRow.appendChild(el("th", null, "#"));
    board.columns.forEach(function (column) { headRow.appendChild(el("th", column[2] || null, column[0])); });
    head.appendChild(headRow);

    message(board, "Loading");
    var load = board.timed ? huntBoards(choice.period)
      : board.road ? request("/api/public/road/leaderboard?mode=" + choice.mode + "&rotation=" + choice.rotation + "&limit=" + TOP + sideParam(choice.rotation))
      : request(board.path);
    load.then(function (data) {
      if (current !== key) return; // a late answer for a board left already
      if (board.timed) {
        document.getElementById("board-note").textContent =
          periodNote(data) + (board.note ? " · " + board.note : "");
      }
      if (board.road) {
        loadRoadSides();
        refreshRoadSides();
        fillRotations(data);
        document.getElementById("board-title").textContent =
          rotationLabel(data.rotation) + ", " + MODES[choice.mode]
          + (sideParam(data.rotation) ? " (" + (roadSide === "revisit" ? "revisit" : "original") + ")" : "");
        document.getElementById("board-note").textContent = roadNote(data);
        if (!data.tracking) {
          message(board, "Hunting Road clears are recorded from the next game server update on. Climb a floor after it and you show up here.");
          return;
        }
        // Attempts live in the quest log, not the Road tables, so they are joined in here once.
        var r = data.rotation || {};
        var q = "/api/public/quests/road/attempts?mode=" + encodeURIComponent(choice.mode);
        if (r.from) q += "&from=" + encodeURIComponent(r.from);
        if (r.to) q += "&to=" + encodeURIComponent(r.to);
        request(q).then(function (a) {
          if (current !== key) return;
          var counts = (a && a.attempts) || {};
          (data.entries || []).forEach(function (e) {
            e.attempts = counts[String(e.characterId)] || 0;
          });
          render(board, board.rows(data));
        }).catch(function () { render(board, board.rows(data)); });
        return;
      }
      render(board, board.rows(data));
    }).catch(function () {
      if (current === key) message(board, "Could not load this leaderboard. Try again in a moment.");
    });
  }

  function go(board, period) {
    window.location.hash = BOARDS[board].timed ? board + "-" + period : board;
  }

  // A retired Road keeps two boards: the original one frozen when it retired, and the revisit board
  // for everything climbed since. The cycle number in the hash is what links the two to the archive.
  var roadSide = "original";
  var roadSideRetired = {};
  var roadSideLoaded = false;

  function roadCycle(rotation) {
    return rotation === "original" ? -1 : Number(rotation);
  }

  function sideParam(rotation) {
    var retired = roadSideRetired[roadCycle(rotation)];
    return rotation !== "current" && retired ? "&board=" + roadSide : "";
  }

  function loadRoadSides() {
    if (roadSideLoaded) return;
    roadSideLoaded = true;
    request("/api/public/road/versions").then(function (list) {
      (list || []).forEach(function (v) { roadSideRetired[v.cycle] = v.retiredAt; });
      refreshRoadSides();
    }).catch(function () {});
  }

  function refreshRoadSides() {
    var chips = document.getElementById("road-board-chips");
    if (!chips) return;
    var rotation = parse(window.location.hash.slice(1)).rotation;
    var retired = roadSideRetired[roadCycle(rotation)];
    var show = rotation !== "current" && !!retired;
    chips.hidden = !show;
    if (show) {
      Array.prototype.forEach.call(chips.querySelectorAll(".chip"), function (chip) {
        chip.setAttribute("aria-pressed", String(chip.getAttribute("data-board") === roadSide));
      });
    }
  }

  function goRoad(mode, rotation) {
    window.location.hash = rotation === "current"
      ? (mode === "open" ? "road" : "road-" + mode)
      : "road-" + mode + "-" + rotation;
  }

  document.getElementById("board-chips").addEventListener("click", function (event) {
    var chip = event.target.closest(".chip");
    if (chip) go(chip.getAttribute("data-board"), parse(window.location.hash.slice(1)).period);
  });
  document.getElementById("period-chips").addEventListener("click", function (event) {
    var chip = event.target.closest(".chip");
    if (chip) go(parse(window.location.hash.slice(1)).board, chip.getAttribute("data-period"));
  });
  document.getElementById("mode-chips").addEventListener("click", function (event) {
    var chip = event.target.closest(".chip");
    if (chip) goRoad(chip.getAttribute("data-mode"), parse(window.location.hash.slice(1)).rotation);
  });
  document.getElementById("road-rotation").addEventListener("change", function (event) {
    goRoad(parse(window.location.hash.slice(1)).mode, event.target.value);
  });
  document.getElementById("road-board-chips").addEventListener("click", function (event) {
    var chip = event.target.closest(".chip");
    if (!chip) return;
    roadSide = chip.getAttribute("data-board");
    show(window.location.hash.slice(1));
  });
  function goSky(kind, district) {
    window.location.hash = kind === "points" ? "tower" : "tower-" + kind + "-" + district;
  }
  document.getElementById("sky-board-chips").addEventListener("click", function (event) {
    var chip = event.target.closest(".chip");
    if (chip) goSky(chip.getAttribute("data-sky"), parse(window.location.hash.slice(1)).district);
  });
  document.getElementById("sky-district-chips").addEventListener("click", function (event) {
    var chip = event.target.closest(".chip");
    if (chip) goSky(parse(window.location.hash.slice(1)).sky, chip.getAttribute("data-district"));
  });
  window.addEventListener("hashchange", function () { show(window.location.hash.slice(1)); });

  show(window.location.hash.slice(1));

  // Quest records: no chip and no tab until the API has them.
  if (window.HvQuestRecords) window.HvQuestRecords.available().then(function (yes) {
    if (!yes) return;
    recordsReady = true;
    document.querySelector('#board-chips [data-board="records"]').hidden = false;
    if (window.location.hash === "#records") show("records");
  });
})();
