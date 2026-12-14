/* Sky Corridor (the Tower): what the Sky Corridor page (js/sky-corridor.js) and the hunter profile's
   Sky Corridor tab (js/hunters.js) share. Data from the public API /api/public/sky/* (overview,
   leaderboard, guilds, rewards, hunter/{charId}); shapes in the API's README, section "Sky Corridor".

   Sky.request(path) answers the JSON, or rejects with error.status (404 while the API has no Sky
   Corridor endpoints yet, or for a hunter it does not show). Sky.hunterHasData(h) says whether a
   hunter answer has anything to show; Sky.hunterPanel(h) builds the tab's content.
   The pure helpers also run under node (dev/check-sky.js). */
(function (root) {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";

  // Erupe's names for the six counters a cleared tower quest sends, in words.
  var MISSION_TYPES = {
    floors: "Floors climbed",
    antiques: "Antiques collected",
    chests: "Treasure chests opened",
    cats: "Cats saved",
    trp: "Sky Corridor Points",
    slays: "Monsters slain"
  };

  function missionLabel(typeName) { return MISSION_TYPES[typeName] || "Unknown mission"; }

  function num(value) {
    return value === null || value === undefined ? "-" : Number(value).toLocaleString("en-GB");
  }

  // Whole percent, 0-100, of current toward goal.
  function percent(current, goal) {
    if (!goal || goal <= 0) return 0;
    return Math.max(0, Math.min(100, Math.floor((current || 0) * 100 / goal)));
  }

  // "3 Nov 2026, 15:05 CET" in the visitor's time zone (js/time.js; "3 Nov 2026, 14:05 UTC" without it); "-" for none.
  function when(time) {
    if (!time) return "-";
    var d = new Date(time);
    if (isNaN(d.getTime())) return "-";
    if (typeof window !== "undefined" && window.HvTime) return HvTime.text(d);
    return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit",
      minute: "2-digit", hour12: false, timeZone: "UTC" }) + " UTC";
  }

  function districtName(n) { return "District " + n; }

  /* ---- Tower Rank (TR) and tower points (TRP) ----
     The rank is Erupe's tower.tr, which it sets from the TRP total with the client's own rank table (Erupe
     server/channelserver/sky_tower_points.go towerRankSteps, client 0x119a15a0; hvmhfz_re docs/tower.md 12.5.1).
     Below rank [0] each rank costs [1] points: ranks 1-8 cost 500, 9-19 1,000, ... up to rank 999. */
  var TOWER_RANK_STEPS = [[9, 500], [20, 1000], [40, 2000], [60, 3000], [80, 4000], [100, 5000],
    [110, 6000], [120, 7000], [130, 8000], [140, 9000], [200, 10000], [250, 11000],
    [300, 12000], [350, 15000], [400, 20000], [450, 25000], [500, 30000], [550, 45000],
    [600, 50000], [700, 60000], [800, 70000], [900, 80000], [999, 100000]];
  var TOWER_RANK_MAX = 999;
  // The Tower Rank that opens Districts 2, 3 and 4 (Erupe SkyCorridor.Endless.TowerRankGates, live since client
  // patch v1.32; the client's gate refuses while TR < the gate). An API that sends towerRankGates wins.
  var TOWER_RANK_GATES = [51, 100, 200];
  // The G Rank that also opens District 2 (Erupe SkyCorridor.Endless.SecondDistrictGR, live since 30 Nov 2026; the
  // character's G Rank as of its last save, so a rank reached in a session counts from the next town entry; 0 = off).
  // An API that sends secondDistrictGR wins.
  var SECOND_DISTRICT_GR = 500;

  // The TRP total at which a rank starts (rank 1 at 0).
  function towerPointsForRank(rank) {
    var need = 0, band = 0;
    for (var r = 1; r < Math.min(rank, TOWER_RANK_MAX); r++) {
      if (TOWER_RANK_STEPS[band][0] <= r && band < TOWER_RANK_STEPS.length - 1) band++;
      need += TOWER_RANK_STEPS[band][1];
    }
    return need;
  }

  // The rank of a TRP total, as Erupe stores it after a scored run.
  function towerRankOfPoints(trp) {
    var r = 1;
    while (r < TOWER_RANK_MAX && towerPointsForRank(r + 1) <= (trp || 0)) r++;
    return r;
  }

  // The Tower Rank the game shows (Status page, and what the District gates read). The API sends tr and trp
  // as null while they are 0; the client shows rank 1 when both are 0 (docs/tower.md 2.1).
  function towerRankShown(tr, trp) {
    if (tr !== null && tr !== undefined && tr > 0) return tr;
    return trp ? 0 : 1;
  }

  // The TRP at which the next rank starts, as the Status page's "(Next:...)"; null at the top rank.
  function towerNextAt(rank) {
    if (rank >= TOWER_RANK_MAX) return null;
    return towerPointsForRank(Math.max(rank, 1) + 1);
  }

  // The G Rank that opens District 2 as well: the API's value when it sends a number (0 = off), else the constant.
  function secondDistrictGR(value) {
    return typeof value === "number" && value >= 0 ? value : SECOND_DISTRICT_GR;
  }

  // The four districts against a Tower Rank and the character's G Rank (gr: a number, or null/undefined when
  // unknown): [{district, gate (0 = open to all), grGate (District 2 only: 0 = no G Rank way), open, gatePoints}].
  function towerDistricts(rank, gates, gr, grGate) {
    var g = Array.isArray(gates) && gates.length === 3 ? gates : TOWER_RANK_GATES;
    var byGR = secondDistrictGR(grGate);
    return [1, 2, 3, 4].map(function (d) {
      var gate = d === 1 ? 0 : Number(g[d - 2]) || 0;
      var viaGR = d === 2 ? byGR : 0;
      var open = !gate || rank >= gate || (viaGR > 0 && typeof gr === "number" && gr >= viaGR);
      return { district: d, gate: gate, grGate: viaGR, open: open, gatePoints: gate ? towerPointsForRank(gate) : 0 };
    });
  }

  // "November 2026" for "2026-11", "week 2026-W49", "all time" for "all"; "this month" when unknown.
  function recordPeriodText(period) {
    var m = /^(\d{4})-(\d{2})$/.exec(period || "");
    if (m) {
      var months = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
        "October", "November", "December"];
      return months[Number(m[2]) - 1] + " " + m[1];
    }
    if (/^\d{4}-W\d{2}$/.test(period || "")) return "week " + period;
    if (period === "all") return "all time";
    return "this month";
  }

  // A reward's milestone in words: "1 floor", "25 tower clears", "First Duremudira kill in District 3" (kind
  // district: the in-game "Early Reward" tab, one per district, threshold = the district).
  function milestone(kind, threshold) {
    if (kind === "district") return "First Duremudira kill in " + districtName(threshold);
    if (kind === "clears") return num(threshold) + (threshold === 1 ? " Sky Corridor clear" : " Sky Corridor clears");
    return num(threshold) + (threshold === 1 ? " floor" : " floors");
  }

  // Anything to show on a hunter's tab: progress, a reward reached or received, or a share of the
  // guild missions.
  function hunterHasData(h) {
    if (!h || h.tracking === false) return false;
    if ((h.kills || 0) > 0 || (h.clears || 0) > 0 || (h.floors || 0) > 0) return true;
    if ((h.rewards || []).some(function (r) { return r.reached || r.claimedAt; })) return true;
    var gm = h.guildMissions;
    return !!(gm && (gm.missions || []).some(function (m) { return (m.mine || 0) > 0; }));
  }

  function request(path) {
    return fetch(API + path, { cache: "no-store" }).then(function (response) {
      if (!response.ok) {
        var error = new Error("HTTP " + response.status);
        error.status = response.status;
        throw error;
      }
      return response.json();
    });
  }

  /* ---- DOM helpers (browser only) ---- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function link(text, href) {
    var a = el("a", null, text);
    a.href = href;
    return a;
  }

  function hunterLink(charId, name) { return link(name || "Unknown", "/hunters.html?id=" + charId); }
  function guildLink(guildId, name) { return link(name || "Unknown", "/guilds.html?id=" + guildId); }

  // One bar: label, track filled to pct, and the value text on the right (same look as the weapon bars).
  function bar(label, pct, value, done) {
    var item = el("li", (pct ? "" : "is-zero") + (done ? " is-done" : ""));
    item.appendChild(el("span", "wb-name", label));
    var track = el("span", "wb-track");
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(pct));
    track.setAttribute("aria-label", label);
    var fill = el("span", "wb-fill");
    fill.style.width = pct + "%";
    track.appendChild(fill);
    item.appendChild(track);
    item.appendChild(el("span", "wb-value", value));
    return item;
  }

  function statCard(label, value) {
    var card = el("div", "stat-card");
    card.appendChild(el("span", "stat-label", label));
    card.appendChild(el("span", "stat-value", value));
    return card;
  }

  // A table: heads [[label, class]], rows of cells (string or node), with an empty message.
  function table(heads, rows, empty) {
    var wrap = el("div", "table-wrap");
    var t = el("table", "data-table");
    var thead = el("thead");
    var tr = el("tr");
    heads.forEach(function (h) { tr.appendChild(el("th", h[1] || null, h[0])); });
    thead.appendChild(tr);
    t.appendChild(thead);
    var tbody = el("tbody");
    if (!rows.length) {
      var row = el("tr");
      var cell = el("td", "empty-cell", empty);
      cell.colSpan = heads.length;
      row.appendChild(cell);
      tbody.appendChild(row);
    }
    rows.forEach(function (cells) {
      var row = el("tr");
      cells.forEach(function (value, i) {
        var cell = el("td", heads[i][1] || null);
        if (value && value.nodeType) cell.appendChild(value);
        else cell.textContent = value === null || value === undefined ? "-" : String(value);
        row.appendChild(cell);
      });
      tbody.appendChild(row);
    });
    t.appendChild(tbody);
    wrap.appendChild(t);
    return wrap;
  }

  function panelHead(title, note) {
    var head = el("div", "panel-head");
    head.appendChild(el("h2", null, title));
    if (note) head.appendChild(note.nodeType ? note : el("span", "panel-note", note));
    return head;
  }

  // "#1 kills · #2 clears · #3 floors" on one district's boards; "-" without progress there.
  function districtRank(d, kills) {
    var bits = [];
    if (kills && d.killsRank) bits.push("#" + num(d.killsRank) + " kills");
    if (d.clearsRank) bits.push("#" + num(d.clearsRank) + " clears");
    if (d.floorsRank) bits.push("#" + num(d.floorsRank) + " floors");
    return bits.length ? bits.join(" · ") : "-";
  }

  /* The Sky Corridor block of the hunter profile and of the account's character view, from
     /api/public/sky/hunter/{id}: Tower Rank, TRP and the next rank (as the game's Status page), which districts
     the rank (or, for District 2, the G Rank: opts.gr, else h.gr) opens and the next gate, each district's floor record this period (only when the API sends
     districts[].record, null or absent hides it) and its Duremudira kills (when tracked). opts.hideScore leaves out the Tower Rank and
     TRP cards (the hunter profile's Record already shows them); opts.link = [text, href] for the head.
     Null unless the answer says tracking: true (no tower tables, an older API): the caller shows nothing. */
  function towerBlock(h, opts) {
    opts = opts || {};
    if (!h || h.tracking !== true) return null;
    var rank = towerRankShown(h.tr, h.trp);
    var trp = h.trp || 0;
    var gr = opts.gr !== undefined && opts.gr !== null ? Number(opts.gr) : (typeof h.gr === "number" ? h.gr : null);
    var districts = towerDistricts(rank, h.towerRankGates, isNaN(gr) ? null : gr, h.secondDistrictGR);
    var mine = {};
    (h.districts || []).forEach(function (d) { mine[d.district] = d; });
    var open = districts.filter(function (d) { return d.open; });
    var nextGate = districts.filter(function (d) { return !d.open; })
      .sort(function (a, b) { return a.gate - b.gate; })[0];

    var section = el("section", "panel sky-tower");
    var more = link((opts.link || [])[0] || "Sky Corridor page", (opts.link || [])[1] || "/sky-corridor.html");
    more.className = "panel-note";
    section.appendChild(panelHead("Sky Corridor", more));

    var grid = el("div", "stat-grid");
    if (!opts.hideScore) {
      grid.appendChild(statCard("Sky Corridor Rank", num(rank)));
      grid.appendChild(statCard("Sky Corridor Points", num(trp)));
    }
    var nextAt = towerNextAt(rank);
    grid.appendChild(statCard("Next rank at", nextAt === null ? "Top rank" : num(nextAt) + " SC Points"));
    grid.appendChild(statCard("Districts open", open.length + " of 4"));
    section.appendChild(grid);

    if (nextGate) {
      var toGo = nextGate.gatePoints - trp;
      section.appendChild(el("p", "note-text sky-next-gate", districtName(nextGate.district) + " opens at Sky Corridor Rank "
        + num(nextGate.gate) + " (" + num(nextGate.gatePoints) + " SC Points" + (toGo > 0 ? ", " + num(toGo) + " to go" : "") + ")"
        + (nextGate.grGate ? " or at G Rank " + num(nextGate.grGate) : "") + "."));
    }

    // per-district extras only when the API sends them for every district
    // (record: this period's floors, 0 without a row; null or missing while the API cannot read the table)
    var withRecords = (h.districts || []).length > 0
      && (h.districts || []).every(function (d) { return d.record !== undefined && d.record !== null; });
    var withKills = (h.districts || []).length > 0
      && (h.districts || []).every(function (d) { return d.kills !== undefined && d.kills !== null; });
    var heads = [["District"], ["Opens at"], ["Status"]];
    if (withRecords) heads.push(["Floor record, " + recordPeriodText(h.recordPeriod), "num"]);
    if (withKills) heads.push(["Duremudira kills", "num"]);
    section.appendChild(table(heads, districts.map(function (d) {
      var row = [link(districtName(d.district), "/sky-corridor.html#district-" + d.district),
        d.gate ? "Sky Corridor Rank " + num(d.gate) + (d.grGate ? " or GR " + num(d.grGate) : "") : "Open to all",
        d.open ? "Open" : "Locked"];
      if (withRecords) row.push(num((mine[d.district] || {}).record || 0));
      if (withKills) row.push(num((mine[d.district] || {}).kills || 0));
      return row;
    }), ""));

    var gates = districts.slice(1).map(function (d) { return num(d.gate); });
    section.appendChild(el("p", "note-text", "Sky Corridor Rank and Sky Corridor points as the game's Status page shows them. "
      + "Districts 2, 3 and 4 open at Sky Corridor Rank " + gates[0] + ", " + gates[1] + " and " + gates[2]
      + (districts[1].grGate ? ", and District 2 also at G Rank " + num(districts[1].grGate) : "")
      + " (client patch v1.32 or later)." + (withRecords ? recordResetText(h.recordPeriod) : "")));
    return section;
  }

  // When the floor records start again, for the note under the block.
  function recordResetText(period) {
    if (period === "all") return "";
    return " Floor records start again at floor 0 each " + (/^\d{4}-W\d{2}$/.test(period || "") ? "week" : "month") + " (UTC).";
  }

  // The hunter profile's Sky Corridor tab.
  function hunterPanel(h) {
    var box = el("div", "sky-hunter");

    var summary = el("section", "panel");
    var more = link("Sky Corridor boards", "/sky-corridor.html#leaderboard");
    more.className = "panel-note";
    summary.appendChild(panelHead("Sky Corridor", more));
    var grid = el("div", "stat-grid");
    var hasKills = h.kills !== undefined && h.kills !== null;
    if (hasKills) grid.appendChild(statCard("Duremudira kills", num(h.kills)));
    grid.appendChild(statCard("Sky Corridor clears", num(h.clears)));
    grid.appendChild(statCard("Floors climbed", num(h.floors)));
    if (hasKills) grid.appendChild(statCard("Kills board", h.killsRank ? "#" + num(h.killsRank) : "-"));
    grid.appendChild(statCard("Clears board", h.clearsRank ? "#" + num(h.clearsRank) : "-"));
    grid.appendChild(statCard("Floors board", h.floorsRank ? "#" + num(h.floorsRank) : "-"));
    if (h.tr !== null && h.tr !== undefined) grid.appendChild(statCard("Sky Corridor Rank", num(h.tr)));
    if (h.trp !== null && h.trp !== undefined) grid.appendChild(statCard("Sky Corridor Points", num(h.trp)));
    grid.appendChild(statCard("Last clear", when(h.lastAt)));
    summary.appendChild(grid);
    var districtKills = hasKills && (h.districts || []).every(function (d) { return d.kills !== undefined && d.kills !== null; });
    // an older API has no per-district ranks: leave the column out
    var districtRanks = (h.districts || []).some(function (d) { return "floorsRank" in d; });
    var districtHeads = [["District"]];
    if (districtKills) districtHeads.push(["Duremudira kills", "num"]);
    districtHeads.push(["Sky Corridor clears", "num"], ["Floors", "num"]);
    if (districtRanks) districtHeads.push(["Rank in the district"]);
    districtHeads.push(["Last clear"]);
    summary.appendChild(table(districtHeads,
      (h.districts || []).map(function (d) {
        var row = [link(districtName(d.district), "/sky-corridor.html#district-" + d.district)];
        if (districtKills) row.push(num(d.kills));
        row.push(num(d.clears), num(d.floors));
        if (districtRanks) row.push(districtRank(d, districtKills));
        return row.concat([when(d.lastAt)]);
      }), "No district progress yet."));
    summary.appendChild(el("p", "note-text", "The ranks above are on the all-district, all-time boards; each district's rank is on "
      + "that district's all-time boards. A cleared Sky Corridor quest counts only for hunters in a guild: the game reports it only for them."));
    box.appendChild(summary);

    var rewards = el("section", "panel");
    rewards.appendChild(panelHead("Present box", "rewards for floors, Sky Corridor clears and each district's first Duremudira kill"));
    rewards.appendChild(table([["Milestone"], ["Reward"], ["Reached"], ["Received"]],
      (h.rewards || []).map(function (r) {
        return [milestone(r.kind, r.threshold), (r.itemName || "Item " + r.itemId) + " x" + num(r.quantity),
          r.reached ? "Yes" : "Not yet", r.claimedAt ? when(r.claimedAt) : (r.reached ? "Waiting in the box" : "-")];
      }), "No present box rewards are set up."));
    box.appendChild(rewards);

    var gm = h.guildMissions;
    var missions = el("section", "panel");
    if (gm) {
      var gl = guildLink(gm.guildId, gm.guildName);
      gl.className = "panel-note";
      missions.appendChild(panelHead("Guild missions", gl));
      missions.appendChild(el("p", "note-text", (gm.guildName || "The guild") + " is on mission page "
        + num(gm.page) + " of 11. This hunter's share is what they added to this page."));
      missions.appendChild(table([["Mission"], ["District"], ["Guild", "num"], ["Goal", "num"], ["This hunter", "num"], ["Share", "num"]],
        (gm.missions || []).map(function (m) {
          var share = m.guildCurrent > 0 ? Math.round((m.mine || 0) * 100 / m.guildCurrent) + "%" : "-";
          return [missionLabel(m.typeName), districtName(m.block), num(m.guildCurrent), num(m.goal), num(m.mine), share];
        }), "No missions on this page."));
    } else {
      missions.appendChild(panelHead("Guild missions"));
      missions.appendChild(el("p", "note-text", "Not in a guild: guild missions need a guild."));
    }
    box.appendChild(missions);
    return box;
  }

  var Sky = {
    API: API,
    MISSION_TYPES: MISSION_TYPES,
    missionLabel: missionLabel,
    num: num,
    percent: percent,
    when: when,
    milestone: milestone,
    districtName: districtName,
    districtRank: districtRank,
    hunterHasData: hunterHasData,
    request: request,
    el: el,
    link: link,
    hunterLink: hunterLink,
    guildLink: guildLink,
    bar: bar,
    statCard: statCard,
    table: table,
    panelHead: panelHead,
    hunterPanel: hunterPanel,
    TOWER_RANK_GATES: TOWER_RANK_GATES,
    SECOND_DISTRICT_GR: SECOND_DISTRICT_GR,
    towerPointsForRank: towerPointsForRank,
    towerRankOfPoints: towerRankOfPoints,
    towerRankShown: towerRankShown,
    towerNextAt: towerNextAt,
    towerDistricts: towerDistricts,
    recordPeriodText: recordPeriodText,
    towerBlock: towerBlock
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Sky;
  else root.Sky = Sky;
})(this);
