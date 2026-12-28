/* Hunter directory and profile. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var state = { q: "", sort: "hr", page: 0, size: 30 };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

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

  // Stored HR as the game shows it: "HR100 (HR4)" (js/hr.js); the plain number when hr.js is missing.
  function hrText(value) {
    return window.HvHr && HvHr.label(value) || num(value);
  }

  function request(path) {
    return fetch(API + path, { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }

  function renderList(data) {
    var body = document.getElementById("hunter-body");
    clear(body);
    // Tower Rank column: only once the API's list sends towerRank (null shows "-"). The cells are always
    // there, hidden with the head, so the sortable header's column numbers stay right.
    var showTr = data.items.some(function (h) { return "towerRank" in h; });
    var trHead = document.getElementById("hunter-tr-head");
    if (trHead) trHead.hidden = !showTr;

    if (!data.items.length) {
      var empty = el("tr");
      var cell = el("td", "empty-cell", "No hunter matches that search.");
      cell.colSpan = showTr ? 8 : 7;
      empty.appendChild(cell);
      body.appendChild(empty);
    }

    data.items.forEach(function (hunter, index) {
      var row = el("tr");
      row.appendChild(el("td", "rank", String(state.page * state.size + index + 1)));

      var nameCell = el("td", "cell-name");
      var link = el("a", null, hunter.name || "Unknown");
      link.href = "/hunters.html?id=" + hunter.id;
      nameCell.appendChild(link);
      if (hunter.female) nameCell.appendChild(el("span", "badge", "F"));
      row.appendChild(nameCell);

      [hrText(hunter.hr), num(hunter.gr), num(hunter.towerRank), hunter.weapon || "Unknown",
       hunter.guildName || "-", dateValue(hunter.lastLogin)].forEach(function (value, i) {
        var cell = cellOf("td", null, value);
        if (i === 0) cell.dataset.sort = String(hunter.hr || 0); // the header sorts by the stored number
        if (i === 2) cell.hidden = !showTr;
        row.appendChild(cell);
      });
      body.appendChild(row);
    });

    var pages = Math.max(1, Math.ceil(data.total / data.size));
    if (!state.q) document.getElementById("hunter-total").textContent = Number(data.total).toLocaleString();
    document.getElementById("hunter-results").textContent = data.total + (data.total === 1 ? " hunter" : " hunters");
    var pager = document.getElementById("hunter-pager");
    pager.hidden = pages <= 1;
    document.getElementById("hunter-page-note").textContent = "Page " + (state.page + 1) + " of " + pages;
    document.getElementById("hunter-prev").disabled = state.page === 0;
    document.getElementById("hunter-next").disabled = state.page >= pages - 1;
  }

  function showError(message) {
    var body = document.getElementById("hunter-body");
    clear(body);
    var row = el("tr");
    var cell = el("td", "empty-cell", message);
    cell.colSpan = 7;
    row.appendChild(cell);
    body.appendChild(row);
    document.getElementById("hunter-results").textContent = "Could not load hunters";
    document.getElementById("hunter-pager").hidden = true;
  }

  // Only the newest request may draw: a slow answer to an older search must not
  // overwrite the results of the one typed after it.
  var latest = 0;

  function loadList() {
    var url = "/api/public/hunters?q=" + encodeURIComponent(state.q) + "&sort=" + state.sort +
      "&page=" + state.page + "&size=" + state.size;
    var ticket = ++latest;
    var asked = request(url);
    // The search box shows a spinner while its list loads (js/loading.js).
    if (window.HvLoading) HvLoading.search(document.getElementById("hunter-search"), asked);
    asked.then(function (data) {
      if (ticket === latest) renderList(data);
    }).catch(function () {
      if (ticket === latest) showError("The hunter list could not be loaded right now. Try again in a moment.");
    });
  }


  // The game's own playtime counter, down to the second.
  function playtime(seconds) {
    if (seconds === null || seconds === undefined) return "-";
    var h = Math.floor(seconds / 3600);
    var m = Math.floor((seconds % 3600) / 60);
    var sec = Math.floor(seconds % 60);
    return h.toLocaleString() + "h " + (m < 10 ? "0" : "") + m + "m " + (sec < 10 ? "0" : "") + sec + "s";
  }

  /* ---------- Hunting Road standings ---------- */

  // The hunter's place on the live Road's boards and on the Original Road's (open and solo), at any
  // rank, from GET /api/public/road/hunter/{id}. Resolves to {current: {name, open, solo}, original:
  // {...}}; open/solo are {rank, of, floor, points}, or null when the hunter has no clear on that board.
  // Never rejects: when the call fails both are null and the page says the boards are not available.
  var standingsCache = {};
  function roadStandings(id) {
    if (standingsCache[id]) return standingsCache[id];
    function place(p) { return p && p.rank ? p : null; }
    standingsCache[id] = request("/api/public/road/hunter/" + id)
      .then(function (list) {
        var out = { current: null, original: null };
        (list || []).forEach(function (s) {
          var item = { name: s.name, open: place(s.open), solo: place(s.solo),
                       hunters: Math.max(s.open ? s.open.of : 0, s.solo ? s.solo.of : 0) };
          if (s.current) out.current = item;
          if (s.key === "original") out.original = out.original || item;
        });
        return out;
      })
      .catch(function () { return { current: null, original: null }; });
    return standingsCache[id];
  }

  // "#3 of 6 open (floor 10) · #1 of 2 solo (floor 22)", or "" with no clear on either board.
  function standingText(s) {
    if (!s) return "";
    var bits = [];
    if (s.open) bits.push("#" + num(s.open.rank) + " of " + num(s.open.of) + " open (floor " + num(s.open.floor) + ")");
    if (s.solo) bits.push("#" + num(s.solo.rank) + " of " + num(s.solo.of) + " solo (floor " + num(s.solo.floor) + ")");
    return bits.join(" · ");
  }

  /* ---------- badges (js/badges.js; API README "Bounties") ---------- */

  // GET /api/public/hunters/{id}/badges: {shown (the picked ones, else the 3 rarest), badges, count, total}, or null
  // when the API has no bounties (404), they are off, or the call fails: then nothing about badges shows.
  var badgesCache = {};
  function hunterBadges(id) {
    if (!badgesCache[id]) {
      badgesCache[id] = window.HvBadges ? request("/api/public/hunters/" + encodeURIComponent(id) + "/badges")
        .then(function (d) { return d && Array.isArray(d.shown) ? d : null; }, function () { return null; })
        : Promise.resolve(null);
    }
    return badgesCache[id];
  }

  // Under the name: the shown badges (each linking to its place on the achievement board) and "Badges: 12 / 29".
  function badgeRow(row, data) {
    if (!data) return;
    (data.shown || []).slice(0, 3).forEach(function (b) {
      var link = el("a", "hunter-badge");
      link.href = "/achievements.html#" + encodeURIComponent(b.code);
      link.appendChild(HvBadges.node(b, "sm"));
      link.appendChild(el("span", "hunter-badge-name", b.name || b.code));
      row.appendChild(link);
    });
    var count = el("a", "badge hunter-badge-count", "Badges: " + num(data.count) + " / " + num(data.total));
    count.href = "/achievements.html?hunter=" + encodeURIComponent(data.characterId);
    row.appendChild(count);
    row.hidden = false;
  }

  /* ---------- hunter card (the picture itself: js/hunter-card.js) ---------- */

  // The chosen frame and background: the address first (#card-frost, #card-frost-hall), else what this device kept.
  var FRAME_KEY = "hvmhfz.cardFrame", PLACE_KEY = "hvmhfz.cardPlace";

  function chosen(part, key, known) {
    var fromHash = /^#card-([a-z]+)(?:-([a-z]+))?$/.exec(location.hash);
    if (fromHash && known.indexOf(fromHash[part]) !== -1) return fromHash[part];
    try {
      var saved = localStorage.getItem(key);
      if (known.indexOf(saved) !== -1) return saved;
    } catch (error) { /* storage off: the first one */ }
    return known[0];
  }

  // Time on a weapon in hours and minutes: the tracker credits once a minute, so seconds would be
  // invented precision.
  function hours(seconds) {
    if (!seconds) return "0m";
    var h = Math.floor(seconds / 3600);
    var m = Math.floor((seconds % 3600) / 60);
    if (h) return h + "h " + (m < 10 ? "0" : "") + m + "m";
    return Math.max(1, m) + "m";
  }

  // The most played weapon from the tracked hours, or null before any were tracked.
  function mainWeapon(hunter) {
    var list = hunter.weaponTime || [];
    return list.length ? list[0] : null;
  }

  function downloadCanvas(canvas, hunter, frameKey) {
    var file = (hunter.name || "hunter").replace(/[^A-Za-z0-9_-]+/g, "_") + "-hunter-card-" + frameKey + ".png";
    return new Promise(function (resolve, reject) {
      if (!canvas.toBlob) {
        resolve({ url: canvas.toDataURL("image/png"), file: file, revoke: false });
        return;
      }
      canvas.toBlob(function (blob) {
        if (!blob) { reject(new Error("The card could not be drawn.")); return; }
        resolve({ url: URL.createObjectURL(blob), file: file, revoke: true });
      }, "image/png");
    }).then(function (out) {
      var link = document.createElement("a");
      link.href = out.url;
      link.download = out.file;
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (out.revoke) setTimeout(function () { URL.revokeObjectURL(out.url); }, 4000);
    });
  }

  // A row of chips of which one is pressed; pick(key) is called on a click.
  function chipRow(label, options, chosenKey, data, pick) {
    var row = el("div", "chips card-chips");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", label);
    row.appendChild(el("span", "card-chips-label", label));
    options.forEach(function (o) {
      var chip = el("button", "chip", o.name);
      chip.type = "button";
      chip.setAttribute(data, o.key);
      chip.setAttribute("aria-pressed", o.key === chosenKey ? "true" : "false");
      chip.addEventListener("click", function () {
        Array.prototype.forEach.call(row.querySelectorAll(".chip"), function (c) {
          c.setAttribute("aria-pressed", c === chip ? "true" : "false");
        });
        pick(o.key);
      });
      row.appendChild(chip);
    });
    return row;
  }

  // The Hunter card tab: frames, backgrounds, the live preview (the very canvas that is downloaded) and the download
  // button. The card's size depends on what the hunter has, so it is drawn once, when everything has answered.
  function cardTab(panel, hunter) {
    var Card = window.HvHunterCard;
    var head = el("div", "panel-head");
    head.appendChild(el("h2", null, "Hunter card"));
    var size = el("span", "panel-note", "PNG");
    head.appendChild(size);
    panel.appendChild(head);

    var frameKeys = Object.keys(Card.FRAMES);
    var frame = chosen(1, FRAME_KEY, frameKeys), place = null, placeList = [];
    var said = null, art = null; // what the card says and its pictures, once loaded

    var pickers = el("div", "card-pickers");
    panel.appendChild(pickers);
    var stage = el("div", "card-stage");
    var wait = el("p", "note-text card-wait", "Drawing the card…");
    stage.appendChild(wait);
    var canvas = document.createElement("canvas");
    canvas.className = "card-preview";
    canvas.hidden = true;
    canvas.setAttribute("role", "img");
    canvas.addEventListener("click", function () { stage.classList.toggle("is-large"); }); // on a phone: readable size, scrolls sideways
    stage.appendChild(canvas);
    panel.appendChild(stage);

    function redraw() {
      if (!said) return Promise.resolve();
      var at = placeList.filter(function (p) { return p.key === place; })[0];
      return Card.image(at && at.src).then(function (picture) {
        if (at && at.key !== place) return; // another one was picked meanwhile
        Card.draw(canvas, said, art, { frame: frame, place: picture });
        size.textContent = canvas.width + " x " + canvas.height + " PNG";
        wait.hidden = true;
        canvas.hidden = false;
        download.disabled = false;
      });
    }
    function picked(key, value) {
      try { localStorage.setItem(key, value); } catch (error) { /* not kept */ }
      if (history.replaceState) history.replaceState(null, "", "#card-" + frame + (placeList.length && place !== placeList[0].key ? "-" + place : ""));
      redraw();
    }

    pickers.appendChild(chipRow("Frame", frameKeys.map(function (k) { return { key: k, name: Card.FRAMES[k].name }; }), frame, "data-frame",
      function (key) { frame = key; picked(FRAME_KEY, key); }));

    var bar = el("div", "badge-row card-actions");
    var download = el("button", "btn", "Download card");
    download.type = "button";
    download.disabled = true;
    download.addEventListener("click", function () {
      download.disabled = true;
      downloadCanvas(canvas, hunter, frame)
        .then(function () { download.textContent = "Downloaded"; })
        .catch(function () { download.textContent = "Could not save the card"; })
        .then(function () {
          setTimeout(function () { download.disabled = false; download.textContent = "Download card"; }, 1800);
        });
    });
    bar.appendChild(download);
    bar.appendChild(el("span", "note-text", "Your choice is remembered on this device. “Copy profile link” above gives a link that shows a card like this in Discord."));
    panel.appendChild(bar);

    Card.places().then(function (list) {
      placeList = list;
      if (!list.length) return;
      place = chosen(2, PLACE_KEY, list.map(function (p) { return p.key; }));
      pickers.appendChild(chipRow("Background", list, place, "data-place", function (key) { place = key; picked(PLACE_KEY, key); }));
    }).then(function () { return cardExtras(hunter); }).then(function (extras) {
      var m = Card.model(hunter, extras, { date: date, show: window.HvNames ? HvNames.show : null });
      return Card.loadArt(m).then(function (pictures) { said = m; art = pictures; return redraw(); });
    }).catch(function () { wait.textContent = "The card could not be drawn right now. Try again in a moment."; });
  }

  // What the profile does not hold: the Road boards, Sky Corridor totals, the best Speedrun Cup place this week or last
  // (the boards list hunters by name), the quest runs the server has tracked and the shown badges. Each is null when there
  // is nothing, the request failed or took over 10 seconds.
  function cardExtras(hunter) {
    var id = encodeURIComponent(hunter.id);
    function orNull(asked) {
      return Promise.race([asked.catch(function () { return null; }),
        new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 10000); })]);
    }
    return Promise.all([
      roadStandings(hunter.id),
      request("/api/public/sky/hunter/" + id).then(function (sky) { return sky && sky.tracking ? sky : null; }),
      request("/api/public/tournament/standings").then(function (data) { return bestCup(data, hunter.name); }),
      request("/api/public/quests/hunter/" + id + "?page=0&size=1").then(function (q) { return q && typeof q.total === "number" ? q.total : null; }),
      hunterBadges(hunter.id).then(function (data) { return data ? data.shown : null; })
    ].map(orNull)).then(function (r) { return { road: r[0], sky: r[1], cup: r[2], runs: r[3], badges: r[4] }; });
  }

  function bestCup(data, name) {
    var best = null;
    [data && data.current, data && data.last].forEach(function (cycle) {
      if (!cycle) return;
      var boards = (cycle.classes || []).slice();
      if (cycle.guild) boards.push(cycle.guild);
      boards.forEach(function (b) {
        (b.entries || []).forEach(function (e) {
          if (e.name === name && (!best || e.rank < best.rank)) {
            best = { rank: e.rank, time: e.time, board: b.name === "Guild" ? "Guild cup" : b.name };
          }
        });
      });
    });
    return best;
  }

  // Weapons: the most played weapon and hours on every weapon, from the play tracker (it credits
  // each minute online to the weapon the character last saved with).
  var WEAPON_NAMES = ["Great Sword", "Heavy Bowgun", "Hammer", "Lance", "Sword and Shield", "Light Bowgun",
    "Dual Blades", "Long Sword", "Hunting Horn", "Gunlance", "Bow", "Tonfa", "Switch Axe", "Magnet Spike"];

  function weaponBars(rows, total) {
    var list = el("ol", "weapon-bars");
    var top = rows.length ? Math.max.apply(null, rows.map(function (r) { return r.seconds; })) : 0;
    rows.forEach(function (r) {
      var item = el("li", r.seconds ? null : "is-zero");
      var label = el("span", "wb-name");
      var img = document.createElement("img");
      img.className = "weapon-icon";
      var slug = r.weapon.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      img.src = "/assets/icons/1x/" + slug + "-0.png"; // the game's weapon class icon (js/game-icons.js)
      img.srcset = "/assets/icons/2x/" + slug + "-0.png 2x";
      img.alt = "";
      img.loading = "lazy";
      label.appendChild(img);
      label.appendChild(document.createTextNode(r.weapon));
      item.appendChild(label);
      var track = el("span", "wb-track");
      var fill = el("span", "wb-fill");
      fill.style.width = top ? Math.max(r.seconds ? 1.5 : 0, (r.seconds / top) * 100) + "%" : "0";
      track.appendChild(fill);
      item.appendChild(track);
      var share = total ? Math.round((r.seconds / total) * 100) : 0;
      item.appendChild(el("span", "wb-value", hours(r.seconds) + (r.seconds && total ? " · " + share + "%" : "")));
      list.appendChild(item);
    });
    return list;
  }

  function weaponPanel(hunter) {
    var panel = el("section", "panel");
    var head = el("div", "panel-head");
    head.appendChild(el("h2", null, "Weapons"));
    head.appendChild(el("span", "panel-note", hunter.weaponTimeSince
      ? "hours tracked since " + date(hunter.weaponTimeSince) : "tracking starts with the next minute online"));
    panel.appendChild(head);
    var used = {};
    (hunter.weaponTime || []).forEach(function (w) { used[w.weaponType] = w.seconds; });
    var rows = WEAPON_NAMES.map(function (name, type) { return { weapon: name, seconds: used[type] || 0 }; })
      .sort(function (a, b) { return b.seconds - a.seconds; });
    var total = rows.reduce(function (s, r) { return s + r.seconds; }, 0);
    var main = mainWeapon(hunter);
    var grid = el("div", "stat-grid");
    grid.appendChild(statCard("Most used weapon", main ? main.weapon : "Not tracked yet"));
    grid.appendChild(statCard("Hours with it", main ? hours(main.seconds) : "-"));
    grid.appendChild(statCard("Weapons used", String((hunter.weaponTime || []).length)));
    grid.appendChild(statCard("Hours tracked", hours(total)));
    panel.appendChild(grid);
    panel.appendChild(weaponBars(rows, total));
    panel.appendChild(el("p", "note-text", "Each minute online counts for the weapon the hunter last saved with. "
      + "Hours before tracking began are not known, so this fills in from " + (hunter.weaponTimeSince ? date(hunter.weaponTimeSince) : "now") + " on."));
    return panel;
  }

  function statCard(label, value) {
    var card = el("div", "stat-card");
    card.appendChild(el("span", "stat-label", label));
    card.appendChild(el("span", "stat-value", value));
    return card;
  }

  function detail(hunter) {
    var view = document.getElementById("detail-view");
    clear(view);
    document.getElementById("list-view").hidden = true;
    view.hidden = false;

    var back = el("a", "back-link", "Back to all hunters");
    back.href = "/hunters.html";
    view.appendChild(back);

    var head = el("header", "page-head");
    head.appendChild(el("p", "kicker", "Hunter"));
    head.appendChild(el("h1", null, hunter.name));
    if (window.HvCrumbs) window.HvCrumbs.item(hunter.name);
    var badges = el("div", "badge-row");
    badges.appendChild(el("span", "badge", hunter.weapon || "Unknown weapon"));
    badges.appendChild(el("span", "badge", hunter.female ? "Female" : "Male"));
    if (hunter.guildName) {
      var guildBadge = el("a", "badge good", hunter.guildName + (hunter.guildRank ? " · " + hunter.guildRank : ""));
      // the exact guild when the API sends guildId (from 5b6d085), else the one guild of that name
      guildBadge.href = typeof hunter.guildId === "number" && hunter.guildId > 0
        ? "/guilds.html?id=" + hunter.guildId
        : "/guilds.html?name=" + encodeURIComponent(hunter.guildName);
      badges.appendChild(guildBadge);
    }
    head.appendChild(badges);
    var earned = el("div", "hunter-badges");
    earned.hidden = true;
    head.appendChild(earned);
    hunterBadges(hunter.id).then(function (data) { badgeRow(earned, data); });
    view.appendChild(head);

    var actions = el("div", "badge-row hunter-actions");
    var copy = el("button", "ghost-btn small copy-btn", "Copy profile link");
    copy.type = "button";
    copy.addEventListener("click", function () {
      // the API's share link: its preview names this hunter (js/share.js), then it opens this profile
      var url = API + "/share/hunter/" + hunter.id;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          copy.textContent = "Copied";
          setTimeout(function () { copy.textContent = "Copy profile link"; }, 1800);
        });
      }
    });
    actions.appendChild(copy);
    view.appendChild(actions);

    // Tabs: the profile, the Sky Corridor (#sky; only once /api/public/sky/hunter/{id} has something
    // to show: hidden on a 404, an older API or no progress) and the hunter card (#card, #card-<frame> or #card-<frame>-<background>).
    var tabs = el("div", "tabs");
    tabs.setAttribute("role", "tablist");
    var profilePanel = el("div", "tab-panel");
    var skyPanel = el("div", "tab-panel");
    var cardPanel = el("section", "panel tab-panel");
    var cardBuilt = false;
    var skyReady = false;
    [["profile", "Profile", profilePanel], ["sky", "Sky Corridor", skyPanel], ["card", "Hunter card", cardPanel]].forEach(function (def) {
      var tab = el("a", "tab", def[1]);
      tab.id = "tab-" + def[0];
      tab.href = "#" + def[0];
      tab.setAttribute("role", "tab");
      def[2].id = "panel-" + def[0];
      def[2].setAttribute("role", "tabpanel");
      tab.setAttribute("aria-controls", def[2].id);
      tabs.appendChild(tab);
    });
    view.appendChild(tabs);
    view.appendChild(profilePanel);
    view.appendChild(skyPanel);
    view.appendChild(cardPanel);
    var skyTab = document.getElementById("tab-sky");
    skyTab.hidden = true;
    function showTab() {
      var card = /^#card/.test(location.hash);
      var sky = !card && skyReady && location.hash === "#sky";
      profilePanel.hidden = card || sky;
      skyPanel.hidden = !sky;
      cardPanel.hidden = !card;
      document.getElementById("tab-profile").setAttribute("aria-selected", card || sky ? "false" : "true");
      skyTab.setAttribute("aria-selected", sky ? "true" : "false");
      document.getElementById("tab-card").setAttribute("aria-selected", card ? "true" : "false");
      if (card && !cardBuilt) {
        cardBuilt = true;
        cardTab(cardPanel, hunter);
      }
    }
    window.addEventListener("hashchange", showTab);
    showTab();
    // The profile's Sky Corridor block (Tower Rank, districts open, records) goes right under the Record panel;
    // it stays empty on a 404, an older API or tracking off.
    var towerSlot = el("div", "sky-tower-slot");
    if (window.Sky) {
      window.Sky.request("/api/public/sky/hunter/" + encodeURIComponent(hunter.id)).then(function (sky) {
        var block = window.Sky.towerBlock ? window.Sky.towerBlock(sky, {
          hideScore: hunter.towerRank !== null && hunter.towerRank !== undefined,
          gr: hunter.gr,
          link: window.Sky.hunterHasData(sky) ? ["Sky Corridor tab", "#sky"] : null
        }) : null;
        if (block) towerSlot.appendChild(block);
        if (!window.Sky.hunterHasData(sky)) return;
        skyPanel.appendChild(window.Sky.hunterPanel(sky));
        skyReady = true;
        skyTab.hidden = false;
        showTab();
      }).catch(function () {});
    }
    view = profilePanel; // the profile sections below go in the Profile tab

    var panel = el("section", "panel");
    panel.appendChild(el("div", "panel-head")).appendChild(el("h2", null, "Record"));
    var stats = el("div", "guild-stats");
    [["Hunter rank", hrText(hunter.hr)], ["G rank", num(hunter.gr)], ["Play time", playtime(hunter.playtimeSeconds)],
     ["Titles", num(hunter.titles)], ["Hunts logged", num(hunter.totalKills)],
     ["Last seen", dateValue(hunter.lastLogin)],
     ["Guild joined", hunter.guildJoined ? dateValue(hunter.guildJoined) : "-"]]
      .concat(hunter.towerRank === null || hunter.towerRank === undefined ? [] : [["Sky Corridor Rank", num(hunter.towerRank)]])
      .concat(hunter.towerPoints === null || hunter.towerPoints === undefined ? [] : [["Sky Corridor Points", num(hunter.towerPoints)]])
      .forEach(function (row) {
        var item = el("div", "guild-stat");
        item.appendChild(el("dt", null, row[0]));
        item.appendChild(cellOf("dd", null, row[1]));
        stats.appendChild(item);
      });
    panel.appendChild(stats);
    view.appendChild(panel);
    view.appendChild(towerSlot);

    // Hunting Road (Rengoku): the save's lifetime bests, then the hunter's place on the boards.
    var rengoku = el("section", "panel");
    var rhead = el("div", "panel-head");
    rhead.appendChild(el("h2", null, "Hunting Road (Rengoku)"));
    var rlink = el("a", "panel-note", "Road leaderboards");
    rlink.href = "/leaderboards.html#road";
    rhead.appendChild(rlink);
    rengoku.appendChild(rhead);
    var grid = el("div", "stat-grid");
    grid.appendChild(statCard("Open Road best", hunter.rengokuMpStages
      ? "Floor " + num(hunter.rengokuMpStages) + " · " + num(hunter.rengokuMpPoints) + " pts" : "-"));
    grid.appendChild(statCard("Solo Road best", hunter.rengokuSpStages
      ? "Floor " + num(hunter.rengokuSpStages) + " · " + num(hunter.rengokuSpPoints) + " pts" : "-"));
    var liveCard = statCard("Live Road board", "Loading");
    var originalCard = statCard("Original Road board", "Loading");
    liveCard.classList.add("skeleton");
    originalCard.classList.add("skeleton");
    grid.appendChild(liveCard);
    grid.appendChild(originalCard);
    rengoku.appendChild(grid);
    rengoku.appendChild(el("p", "note-text",
      "Bests are the game's own lifetime record, on any Road. Board places count every hunter with a clear on that Road's open or solo board."));
    view.appendChild(rengoku);
    roadStandings(hunter.id).then(function (road) {
      [[liveCard, road.current, "Live Road board"], [originalCard, road.original, "Original Road board"]]
        .forEach(function (pair) {
          var card = pair[0], s = pair[1];
          card.classList.remove("skeleton");
          card.querySelector(".stat-label").textContent = s && s.name ? s.name + (pair[2].indexOf("Live") === 0 ? " (live)" : "") : pair[2];
          card.querySelector(".stat-value").textContent = !s ? "Not available" : standingText(s) || "No clears on this Road";
        });
    });

    if (window.HvQuestRecords) window.HvQuestRecords.hunter(view, hunter.id); // fastest clears (js/quest-records.js)

    view.appendChild(weaponPanel(hunter));

    if (window.QuestLog) window.QuestLog.mount(view, hunter.id);

    if (hunter.topMonsters && hunter.topMonsters.length) {
      var monsters = el("section", "panel");
      var mh = el("div", "panel-head");
      mh.appendChild(el("h2", null, "Most hunted"));
      mh.appendChild(el("span", "panel-note", "lifetime, from your save. The game keeps no count of Raviente"));
      monsters.appendChild(mh);

      var wrap = el("div", "table-wrap");
      var table = el("table", "data-table");
      var thead = el("thead");
      var row = el("tr");
      ["Monster", "Hunts"].forEach(function (label, i) { row.appendChild(el("th", i === 1 ? "num" : null, label)); });
      thead.appendChild(row);
      table.appendChild(thead);
      var tbody = el("tbody");
      HvHunterCard.mergedMonsters(hunter.topMonsters).forEach(function (monster) {
        var tr = el("tr");
        var nameCell = el("td");
        nameCell.appendChild(MonsterLinks.anchor(monster));
        tr.appendChild(nameCell);
        tr.appendChild(el("td", "num", num(monster.kills)));
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
      monsters.appendChild(wrap);
      view.appendChild(monsters);
    }
  }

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
    request("/api/public/hunters/" + encodeURIComponent(id)).then(detail).catch(function () {
      // The list, working, under a note: a stale link should not leave a dead page.
      document.getElementById("list-view").hidden = false;
      startList("");
      document.getElementById("hunter-results").textContent = "Hunter not found";
    });
    return;
  }

  // ?name= comes from pages that know a hunter only by name (party members in the quest log, the weapon
  // board, the recent quests on the Worlds page: the API sends no character id there). The one hunter
  // with exactly that name opens their profile; two or none open the list searching for it.
  var byName = (params.get("name") || "").trim();
  if (byName) {
    request("/api/public/hunters?q=" + encodeURIComponent(byName) + "&sort=hr&page=0&size=" + state.size)
      .then(function (data) {
        var exact = (data.items || []).filter(function (h) { return h.name === byName; });
        if (exact.length !== 1) throw new Error("not one hunter");
        return request("/api/public/hunters/" + encodeURIComponent(exact[0].id)).then(function (hunter) {
          if (window.history && history.replaceState) history.replaceState(null, "", "/hunters.html?id=" + exact[0].id);
          detail(hunter);
        });
      })
      .catch(function () { startList(byName); });
    return;
  }

  // ?q= opens the list already searching for a name (the live board on the Worlds page links here when
  // the API gives it no character id).
  startList((params.get("q") || "").trim());

  function startList(query) {
    if (query) {
      state.q = query;
      document.getElementById("hunter-search").value = query;
    }

    document.getElementById("hunter-search").addEventListener("input", debounce(function (event) {
      state.q = event.target.value.trim();
      state.page = 0;
      loadList();
    }, 250));

    document.getElementById("hunter-sort").addEventListener("change", function (event) {
      state.sort = event.target.value;
      state.page = 0;
      loadList();
    });

    document.getElementById("hunter-prev").addEventListener("click", function () {
      if (state.page > 0) { state.page -= 1; loadList(); }
    });
    document.getElementById("hunter-next").addEventListener("click", function () {
      state.page += 1;
      loadList();
    });

    loadList();
  }
})();
