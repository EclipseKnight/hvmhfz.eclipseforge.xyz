/* Guild directory: search, sort, an "Active" filter (a member logged in during the last 7, 30 or 90 days:
   /api/public/guilds?active=N; sort "active" = most recently active first), paging, and a detail view with the
   roster (rank with Sub-leader for order slots 2-3, HR, GR, main weapon, an "online now" dot), how to join (applying
   is in game only) and the board. ?q=, ?sort= and ?active= preset the list (the account page's "Find an active
   guild" opens ?active=30&sort=active). Tiles of guilds active in the last 7 days say so. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var state = { q: "", sort: "rp", active: 0, page: 0, size: 24 };
  var SORTS = ["rp", "members", "newest", "name", "active"];
  var ACTIVE = [0, 7, 30, 90];
  var WEEK_MS = 7 * 24 * 3600 * 1000;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function date(value) {
    if (!value) return "Unknown";
    var d = new Date(value);
    if (window.HvTime && !isNaN(d.getTime())) return HvTime.text(d, { time: false });
    return isNaN(d.getTime()) ? "Unknown" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(d);
  }

  // The date as a <time> for a table cell or value (UTC time on hover); the plain text otherwise.
  function dateValue(value) {
    if (!window.HvTime || !value || isNaN(new Date(value).getTime())) return date(value);
    return HvTime.node(value, { time: false });
  }

  // A cell/value element whose content is text or a node.
  function cellOf(tag, className, value) {
    var node = el(tag, className);
    if (value && value.nodeType) node.appendChild(value); else node.textContent = value;
    return node;
  }

  function num(value) {
    return value === null || value === undefined ? "-" : Number(value).toLocaleString();
  }

  // Stored HR as the game shows it: "HR100 (HR4)" (js/hr.js), as on the hunter and account pages.
  function hrText(value) {
    return window.HvHr && window.HvHr.label(value) || num(value);
  }

  function request(path) {
    return fetch(API + path, { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }

  /* ---------- list ---------- */

  function tile(guild) {
    var link = el("a", "tile");
    link.href = "/guilds.html?id=" + guild.id;

    var head = el("div", "tile-head");
    head.appendChild(el("h3", null, guild.name || "Unnamed guild"));
    var badges = el("div", "badge-row");
    if (guild.recruiting) badges.appendChild(el("span", "badge good", "Recruiting"));
    if (guild.lastActive && Date.now() - new Date(guild.lastActive).getTime() < WEEK_MS) {
      badges.appendChild(el("span", "badge", "Active this week"));
    }
    if (badges.firstChild) head.appendChild(badges);
    link.appendChild(head);

    link.appendChild(el("p", "tile-meta", (guild.members === 1 ? "1 member" : guild.members + " members") +
      " · led by " + (guild.leader || "unknown")));
    link.appendChild(el("p", "tile-stat", num(guild.rankRp) + " guild RP" + (guild.eventRp ? " · " + num(guild.eventRp) + " event RP" : "")));
    link.appendChild(el("p", "tile-meta", "Founded " + date(guild.createdAt)));
    link.appendChild(el("p", "tile-meta", guild.lastActive ? "Last active " + date(guild.lastActive) : "No recent activity"));
    return link;
  }

  function renderList(data) {
    var grid = document.getElementById("guilds");
    clear(grid);
    if (!data.items.length) {
      grid.appendChild(el("p", "empty-state", state.active
        ? "No guild matches that search with a member active in the last " + state.active + " days."
        : "No guild matches that search."));
    } else {
      data.items.forEach(function (guild) { grid.appendChild(tile(guild)); });
    }

    var pages = Math.max(1, Math.ceil(data.total / data.size));
    document.getElementById("guild-total").textContent = Number(data.total).toLocaleString();
    document.getElementById("guild-results").textContent = data.total + (data.total === 1 ? " guild" : " guilds");
    var pager = document.getElementById("guild-pager");
    pager.hidden = pages <= 1;
    document.getElementById("guild-page-note").textContent = "Page " + (state.page + 1) + " of " + pages;
    document.getElementById("guild-prev").disabled = state.page === 0;
    document.getElementById("guild-next").disabled = state.page >= pages - 1;
  }

  function loadList() {
    var url = "/api/public/guilds?q=" + encodeURIComponent(state.q) + "&sort=" + state.sort +
      "&active=" + state.active + "&page=" + state.page + "&size=" + state.size;
    var asked = request(url);
    // The search box shows a spinner while its list loads (js/loading.js).
    if (window.HvLoading) HvLoading.search(document.getElementById("guild-search"), asked);
    asked.then(renderList).catch(function () {
      document.getElementById("guild-results").textContent = "Could not load guilds";
    });
  }

  /* ---------- detail ---------- */

  // "Online now": a green dot before the name, with the words for screen readers.
  function onlineDot() {
    var dot = el("span", "online-dot");
    dot.title = "Online now";
    dot.appendChild(el("span", "visually-hidden", "Online now"));
    return dot;
  }

  function detail(guild) {
    var view = document.getElementById("detail-view");
    clear(view);
    document.getElementById("list-view").hidden = true;
    view.hidden = false;

    var back = el("a", "back-link", "Back to all guilds");
    back.href = "/guilds.html";
    view.appendChild(back);

    var head = el("header", "page-head");
    head.appendChild(el("p", "kicker", "Guild"));
    head.appendChild(el("h1", null, guild.name));
    if (window.HvCrumbs) window.HvCrumbs.item(guild.name);

    var badges = el("div", "badge-row");
    badges.appendChild(el("span", "badge", guild.members + " members"));
    if (guild.recruiting) badges.appendChild(el("span", "badge good", "Recruiting"));
    if (guild.leader) badges.appendChild(el("span", "badge", "Leader: " + guild.leader));
    head.appendChild(badges);
    view.appendChild(head);

    if (guild.comment) {
      var panel = el("section", "panel");
      panel.appendChild(el("div", "panel-head")).appendChild(el("h2", null, "Motto"));
      panel.appendChild(el("p", "guild-comment", guild.comment));
      view.appendChild(panel);
    }

    view.appendChild(joinPanel(guild));

    var statsPanel = el("section", "panel");
    statsPanel.appendChild(el("div", "panel-head")).appendChild(el("h2", null, "Guild record"));
    var stats = el("div", "guild-stats");
    [["Guild RP", num(guild.rankRp)], ["Event RP", num(guild.eventRp)],
     ["Sky Corridor RP", num(guild.towerRp)], ["Room RP", num(guild.roomRp)],
     ["Founded", dateValue(guild.createdAt)], ["Room expires", guild.roomExpiry ? dateValue(guild.roomExpiry) : "None"]]
      .forEach(function (row) {
        var item = el("div", "guild-stat");
        item.appendChild(el("dt", null, row[0]));
        item.appendChild(cellOf("dd", null, row[1]));
        stats.appendChild(item);
      });
    statsPanel.appendChild(stats);
    view.appendChild(statsPanel);

    var rosterPanel = el("section", "panel");
    var rosterHead = el("div", "panel-head");
    rosterHead.appendChild(el("h2", null, "Roster"));
    rosterHead.appendChild(el("span", "panel-note", guild.members + (guild.members === 1 ? " hunter" : " hunters")));
    rosterPanel.appendChild(rosterHead);

    var wrap = el("div", "table-wrap");
    var table = el("table", "data-table");
    var thead = el("thead");
    var headRow = el("tr");
    // Tower Rank column only once the API's roster sends towerRank (null shows "-").
    var showTr = guild.roster.some(function (m) { return "towerRank" in m; });
    ["Hunter", "Rank", "HR", "GR"].concat(showTr ? ["SC Rank"] : [], ["Weapon", "Joined", "RP today", "RP yesterday", "Last seen"])
      .forEach(function (label) {
        var th = el("th", null, label);
        if (label === "SC Rank") th.title = "Sky Corridor Rank";
        headRow.appendChild(th);
      });
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = el("tbody");
    guild.roster.forEach(function (member) {
      var row = el("tr");
      var nameCell = el("td", "cell-name");
      var link = el("a", null, member.name || "Unknown");
      link.href = "/hunters.html?id=" + member.characterId;
      if (member.online) nameCell.appendChild(onlineDot());
      nameCell.appendChild(link);
      if (member.recruiter && member.rank !== "Recruiter") nameCell.appendChild(el("span", "badge", "Recruiter"));
      row.appendChild(nameCell);
      [member.rank || "Member", hrText(member.hr), num(member.gr)].concat(showTr ? [num(member.towerRank)] : [],
       [member.weapon || "-", dateValue(member.joinedAt), num(member.rpToday), num(member.rpYesterday),
        member.online ? "Online now" : dateValue(member.lastLogin)]).forEach(function (value, i) {
        var cell = cellOf("td", null, value);
        if (i === 1) cell.dataset.sort = String(member.hr || 0); // the header sorts by the stored number
        row.appendChild(cell);
      });
      tbody.appendChild(row);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    rosterPanel.appendChild(wrap);
    view.appendChild(rosterPanel);

    if (guild.posts && guild.posts.length) {
      var postsPanel = el("section", "panel");
      var postHead = el("div", "panel-head");
      postHead.appendChild(el("h2", null, "Guild board"));
      postHead.appendChild(el("span", "panel-note", guild.posts.length + " posts"));
      postsPanel.appendChild(postHead);

      guild.posts.forEach(function (post) {
        var item = el("article", "post");
        var meta = el("div", "post-meta");
        meta.appendChild(el("strong", null, post.title || "Untitled"));
        meta.appendChild(el("span", "muted", (post.author || "Unknown") + " · " + date(post.createdAt)));
        item.appendChild(meta);
        if (post.body) item.appendChild(el("p", "post-body", post.body));
        postsPanel.appendChild(item);
      });
      view.appendChild(postsPanel);
    }
  }

  /* How to join this guild: applying is done in game (the website has no apply yet); a guild that is not recruiting
     can't be applied to (the game greys the button). */
  function joinPanel(guild) {
    var panel = el("section", "panel guild-join");
    panel.id = "join";
    panel.appendChild(el("div", "panel-head")).appendChild(el("h2", null, "How to join"));
    if (!guild.recruiting) {
      panel.appendChild(el("p", null, "This guild is not recruiting right now, so the game won't let you apply. " +
        "Ask " + (guild.leader ? "its leader, " + guild.leader + "," : "its leader") + " in game or on Discord, or pick a recruiting guild."));
    } else {
      var steps = el("ol");
      [["Make sure your hunter is not in a guild yet."],
       ["In game, talk to the ", el("strong", null, "guild counter"), " in town and search by guild name: ", el("strong", null, guild.name), "."],
       ["Open the guild and choose the middle option to apply."],
       ["The leader, a sub-leader or a member with the manage right accepts you; the game mails you either way. " +
        "You can see and withdraw your applications on your account page."]].forEach(function (parts) {
        var li = el("li");
        parts.forEach(function (part) { li.appendChild(part.nodeType ? part : document.createTextNode(part)); });
        steps.appendChild(li);
      });
      panel.appendChild(steps);
    }
    var more = el("p", "note-text");
    var guide = el("a", null, "Joining a guild, with pictures");
    guide.href = "/guide-frontier-guild.html#joining-the-guild";
    var mine = el("a", null, "your applications");
    mine.href = "/account.html#guild";
    more.appendChild(guide);
    more.appendChild(document.createTextNode(" · Already applied? See " ));
    more.appendChild(mine);
    more.appendChild(document.createTextNode("."));
    panel.appendChild(more);
    return panel;
  }

  /* ---------- boot ---------- */

  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var self = this, args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(self, args); }, wait);
    };
  }

  var params = new URLSearchParams(window.location.search);
  var id = params.get("id");
  if (id) {
    request("/api/public/guilds/" + encodeURIComponent(id)).then(detail).catch(function () {
      // The list, working, under a note: a stale link should not leave a dead page.
      document.getElementById("list-view").hidden = false;
      wireList();
      loadList();
      document.getElementById("guild-results").textContent = "Guild not found";
    });
    return;
  }

  // ?name= comes from a hunter's profile (the API names the guild but sends no guild id): the one guild
  // with exactly that name opens; two or none open the list searching for it.
  var byName = (params.get("name") || "").trim();
  if (byName) {
    state.q = byName;
    document.getElementById("guild-search").value = byName;
    request("/api/public/guilds?q=" + encodeURIComponent(byName) + "&sort=" + state.sort + "&page=0&size=" + state.size)
      .then(function (data) {
        var exact = (data.items || []).filter(function (g) { return g.name === byName; });
        if (exact.length !== 1) throw new Error("not one guild");
        return request("/api/public/guilds/" + encodeURIComponent(exact[0].id)).then(function (guild) {
          if (window.history && history.replaceState) history.replaceState(null, "", "/guilds.html?id=" + exact[0].id);
          detail(guild);
        });
      })
      .catch(function () { loadList(); });
  }

  // ?sort= and ?active= (and ?q= when no ?name=) preset the list, e.g. from the account page's "Find an active guild".
  if (SORTS.indexOf(params.get("sort")) !== -1) state.sort = params.get("sort");
  if (ACTIVE.indexOf(Number(params.get("active"))) !== -1) state.active = Number(params.get("active"));
  if (!byName && params.get("q")) state.q = params.get("q").trim();
  document.getElementById("guild-sort").value = state.sort;
  document.getElementById("guild-active").value = String(state.active);
  if (state.q) document.getElementById("guild-search").value = state.q;

  wireList();
  if (!byName) loadList();

  function wireList() {
    document.getElementById("guild-search").addEventListener("input", debounce(function (event) {
      state.q = event.target.value.trim();
      state.page = 0;
      loadList();
    }, 250));

    document.getElementById("guild-sort").addEventListener("change", function (event) {
      state.sort = event.target.value;
      state.page = 0;
      loadList();
    });

    document.getElementById("guild-active").addEventListener("change", function (event) {
      state.active = Number(event.target.value) || 0;
      state.page = 0;
      loadList();
    });

    document.getElementById("guild-prev").addEventListener("click", function () {
      if (state.page > 0) { state.page -= 1; loadList(); }
    });
    document.getElementById("guild-next").addEventListener("click", function () {
      state.page += 1;
      loadList();
    });
  }
})();
