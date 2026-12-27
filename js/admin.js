/* Admin panel: gifts (Erupe "distributions") and the Hunting Road rotation (end of the file). Lists every gift and creates new ones through the API's
   /api/admin/distributions, which only admin accounts may use (the API checks the role on every
   request; this page only hides itself from others). A new gift is in the game's gift list at once,
   so the form shows a summary and asks again before it creates anything. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  var HAS_TIME = typeof window !== "undefined" && !!window.HvTime; // times show in the viewer's zone (js/time.js)
  var options = null;      // gift lists and item types, from the API
  var chosen = [];         // characters picked for the gift: {id, name}

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  /** A table cell holding a time: a <time> in the viewer's zone with the UTC time on hover; the old text when there is no time. */
  function timeCell(iso, text, opts, prefix) {
    var td = el("td", null, "");
    if (HAS_TIME && iso && !isNaN(new Date(iso).getTime())) {
      if (prefix) td.appendChild(document.createTextNode(prefix));
      td.appendChild(HvTime.node(iso, opts));
    } else td.textContent = text;
    return td;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function $(id) { return document.getElementById(id); }

  // What this account may do, from /api/admin/permissions/mine (window.hvStaff, set in start()). With no answer
  // (an older API) everything is allowed here and the API's 403 decides, as before.
  function can(tool, action) { return !window.hvStaff || window.hvStaff.can(tool, action); }

  function token() {
    try {
      var value = localStorage.getItem(TOKEN_KEY) || "";
      var claims = JSON.parse(atob(value.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      return claims.exp && claims.exp * 1000 > Date.now() + 30000 ? value : "";
    } catch (error) {
      return "";
    }
  }

  function request(path, opts) {
    var o = opts || {};
    var headers = { Authorization: "Bearer " + token() };
    if (o.body) headers["Content-Type"] = "application/json";
    return fetch(API + path, { method: o.method || "GET", headers: headers, body: o.body, cache: "no-store" })
      .then(function (response) {
        if (response.status === 401) throw new Error("signin");
        if (response.status === 403) throw new Error("forbidden");
        if (response.status === 204) return null;
        return response.json().catch(function () { return null; }).then(function (data) {
          if (!response.ok) {
            var error = new Error((data && data.message) || "HTTP " + response.status);
            error.server = true;
            error.status = response.status;
            throw error;
          }
          return data;
        });
      });
  }

  function alertBox(text) {
    var box = $("admin-alert");
    box.textContent = text || "";
    box.hidden = !text;
  }

  // The catalog lists items by their 4-digit hex id as the game data writes it (low byte first);
  // a gift wants the number. "BF39" -> 0x39BF = 14783.
  function itemNumber(hex) {
    return (parseInt(hex.slice(2, 4), 16) << 8) | parseInt(hex.slice(0, 2), 16);
  }

  function num(value) {
    return value === null || value === undefined ? "-" : Number(value).toLocaleString();
  }

  /* ---------- the list ---------- */

  /* Two ways to show the gifts. The API since 14f158f pages, filters and folds them (GET /api/admin/distributions with
     parameters, /groups, /groups/{key}): the panel shows runs (one row per gift sent to many characters at once),
     titles (every run of the same gift) or single gifts, with filter chips, a search, a sort and Previous/Next. An
     older API ignores the parameters and answers the plain array: then the old table shows every gift, with a note. */
  var GIFT_SOURCES = [["manual", "Manual"], ["bounty", "Bounty"], ["milestone", "Milestone"], ["event-tickets", "Event tickets"],
    ["weekly-coins", "Weekly coins"], ["tournament", "Tournament"], ["road", "Hunting Road"]];
  var GIFT_STATUSES = [["active", "Active"], ["ended", "Ended early"], ["expired", "Expired"]];
  var GIFT_TYPES = [["personal", "Personal"], ["account-wide", "Everyone"]];
  var GIFT_VIEWS = { run: "runs", title: "titles", single: "gifts" };
  var gifts = { paged: null, view: "run", page: 0, size: 50, status: "all", source: "all", type: "all", q: "", sort: "newest", asked: 0 };
  var giftOpen = [];       // the groups opened, the last one on screen: {key, fold, page}
  var giftDetailAsked = 0;

  function who(gift) {
    if (gift.characterId === null || gift.characterId === undefined) return "Everyone";
    return (gift.characterName || "Character") + " (#" + gift.characterId + ")";
  }

  function itemsText(gift) {
    return (gift.items || []).map(function (item) {
      var name = item.itemName || item.itemTypeName + (item.itemId ? " " + item.itemId : "");
      return name + " x" + num(item.quantity);
    }).join(", ") || "none";
  }

  function ends(gift) {
    if (!gift.deadline) return gift.ended ? "Ended" : "No end";
    var date = HAS_TIME ? HvTime.text(gift.deadline) : new Date(gift.deadline).toLocaleString();
    return (gift.ended ? "Ended " : "") + date;
  }

  // The game's colour codes (~C05) make names hard to read in a list; the details keep them.
  function plainName(name) { return String(name || "").replace(/~C\d\d/g, "").trim() || "(no name)"; }

  function labelOf(list, key) {
    for (var i = 0; i < list.length; i++) if (list[i][0] === key) return list[i][1];
    return key || "";
  }

  function plural(n, one, many) { return num(n) + " " + (Number(n) === 1 ? one : many); }

  /** "Ends 3 Jan, 12:00" / "Ended early 2 Jan" / "Expired ..." / "No end", with the time in the viewer's zone. */
  function whenNode(status, iso) {
    var span = el("span", "gift-when");
    var word = status === "ended" ? "Ended early " : status === "expired" ? "Expired " : "Ends ";
    if (!iso) { span.textContent = status === "active" ? "No end" : labelOf(GIFT_STATUSES, status); return span; }
    span.appendChild(document.createTextNode(word));
    if (HAS_TIME && !isNaN(new Date(iso).getTime())) span.appendChild(HvTime.node(iso));
    else span.appendChild(document.createTextNode(new Date(iso).toLocaleString()));
    return span;
  }

  function statusBadge(status) {
    return el("span", "badge gift-st-" + (status || "active"), labelOf(GIFT_STATUSES, status) || "Active");
  }

  function giftRow(gift) {
    var row = el("tr", gift.ended ? "is-ended" : null);
    row.appendChild(el("td", "rank", String(gift.id)));
    var name = el("td", "cell-name");
    name.appendChild(el("span", null, gift.eventName));
    if (gift.description) name.appendChild(el("span", "admin-desc", gift.description));
    row.appendChild(name);
    row.appendChild(el("td", null, gift.typeName));
    row.appendChild(el("td", null, who(gift)));
    row.appendChild(el("td", "admin-items-cell", itemsText(gift)));
    var claims = el("td", "num", num(gift.accepted));
    claims.title = num(gift.claimants) + " characters, up to " + gift.timesAcceptable + " each";
    row.appendChild(claims);
    row.appendChild(timeCell(gift.deadline, ends(gift), null, gift.ended ? "Ended " : ""));
    var action = el("td");
    if (!gift.ended && can("gifts", "act")) {
      var end = el("button", "ghost-btn small live-action", "End now");
      end.type = "button";
      end.addEventListener("click", function () { askEnd(gift, end); });
      action.appendChild(end);
    }
    row.appendChild(action);
    return row;
  }

  function emptyRow(body, text) {
    var empty = el("tr");
    var cell = el("td", "empty-cell", text);
    cell.colSpan = 8;
    empty.appendChild(cell);
    body.appendChild(empty);
  }

  // The older API: every gift in one table, ended ones folded under one row (as before the paged list).
  function renderList(list) {
    var body = $("gift-rows");
    clear(body);
    $("gift-browse").hidden = true;
    $("gift-groups").hidden = true;
    $("gift-pager").hidden = true;
    $("gift-table").hidden = false;
    $("gift-pending").hidden = false;
    $("gift-count").textContent = list.length + (list.length === 1 ? " gift" : " gifts");
    if (!list.length) { emptyRow(body, "No gifts yet."); return; }
    var ended = list.filter(function (gift) { return gift.ended; });
    list.filter(function (gift) { return !gift.ended; }).forEach(function (gift) {
      body.appendChild(giftRow(gift));
    });
    if (ended.length) {
      var toggle = el("tr", "ended-toggle");
      var cell = el("td");
      cell.colSpan = 8;
      var button = el("button", "ghost-btn small", "Show " + ended.length + " ended");
      button.type = "button";
      cell.appendChild(button);
      toggle.appendChild(cell);
      body.appendChild(toggle);
      var rows = ended.map(function (gift) {
        var row = giftRow(gift);
        row.hidden = true;
        body.appendChild(row);
        return row;
      });
      button.addEventListener("click", function () {
        var show = rows[0].hidden;
        rows.forEach(function (row) { row.hidden = !show; });
        button.textContent = (show ? "Hide " : "Show ") + ended.length + " ended";
      });
    }
  }

  // Ending takes two clicks on the same button: the first asks, the second ends it.
  function askEnd(gift, button) {
    if (button.getAttribute("data-armed") !== "1") {
      button.setAttribute("data-armed", "1");
      button.textContent = "Click again to end #" + gift.id;
      setTimeout(function () {
        button.removeAttribute("data-armed");
        button.textContent = "End now";
      }, 5000);
      return;
    }
    button.disabled = true;
    request("/api/admin/distributions/" + gift.id + "/end", { method: "POST" })
      .then(loadList)
      .catch(showError);
  }

  function giftQuery() {
    var parts = ["page=" + gifts.page, "size=" + gifts.size];
    ["status", "type", "source", "sort"].forEach(function (key) {
      var value = gifts[key];
      if (value && value !== "all" && !(key === "sort" && value === "newest")) parts.push(key + "=" + encodeURIComponent(value));
    });
    if (gifts.q) parts.push("q=" + encodeURIComponent(gifts.q));
    if (gifts.view !== "single") parts.push("fold=" + gifts.view);
    return (gifts.view === "single" ? "/api/admin/distributions?" : "/api/admin/distributions/groups?") + parts.join("&");
  }

  /** Loads the list as it is set now (after a filter, a page, creating or ending a gift). The first call finds out
      whether the API pages: an older one answers ?page=0&size=1 with every gift as an array. */
  function loadList() {
    if (gifts.paged === false) return request("/api/admin/distributions").then(renderList);
    if (gifts.paged === null) {
      return request("/api/admin/distributions?page=0&size=1").then(function (data) {
        if (Array.isArray(data)) { gifts.paged = false; renderList(data); return; }
        gifts.paged = true;
        $("gift-browse").hidden = false;
        $("gift-pending").hidden = true;
        return loadList();
      });
    }
    var asked = ++gifts.asked;
    var view = gifts.view;
    $("gift-count").textContent = "Loading";
    var reload = giftOpen.length ? loadGroup() : null;
    return Promise.all([request(giftQuery()), reload]).then(function (answers) {
      if (asked !== gifts.asked) return; // a newer filter or page was asked meanwhile
      renderPaged(answers[0], view);
    });
  }

  function giftChips(box, list, key, counts, all) {
    clear(box);
    [["all", "All"]].concat(list).forEach(function (pair) {
      var chip = el("button", "chip", pair[1]);
      chip.type = "button";
      chip.setAttribute("data-value", pair[0]);
      chip.setAttribute("aria-pressed", gifts[key] === pair[0] ? "true" : "false");
      var n = pair[0] === "all" ? all : counts && counts[pair[0]];
      chip.appendChild(el("span", "chip-count", n === undefined || n === null ? "" : num(n)));
      chip.addEventListener("click", function () {
        if (gifts[key] === pair[0]) return;
        gifts[key] = pair[0];
        gifts.page = 0;
        loadList().catch(showError);
      });
      box.appendChild(chip);
    });
  }

  function renderPaged(data, view) {
    var counts = data.counts || {};
    giftChips($("gift-f-status"), GIFT_STATUSES, "status", counts.status, counts.all);
    giftChips($("gift-f-source"), GIFT_SOURCES, "source", counts.source, counts.all);
    giftChips($("gift-f-type"), GIFT_TYPES, "type", counts.type, counts.all);
    Array.prototype.forEach.call(document.querySelectorAll("#gift-view .chip"), function (chip) {
      chip.setAttribute("aria-pressed", chip.getAttribute("data-view") === view ? "true" : "false");
    });
    var items = data.items || [];
    var total = Number(data.total) || 0;
    var filtered = gifts.status !== "all" || gifts.source !== "all" || gifts.type !== "all" || gifts.q;
    $("gift-count").textContent = plural(total, GIFT_VIEWS[view].replace(/s$/, ""), GIFT_VIEWS[view]) + (filtered ? " match" : "");
    $("gift-table").hidden = view !== "single";
    $("gift-groups").hidden = view === "single";
    if (view === "single") {
      var body = $("gift-rows");
      clear(body);
      if (!items.length) emptyRow(body, filtered ? "No gift matches." : "No gifts yet.");
      items.forEach(function (gift) { body.appendChild(giftRow(gift)); });
    } else {
      var box = $("gift-groups");
      clear(box);
      if (!items.length) box.appendChild(el("li", "empty-cell", filtered ? "Nothing matches." : "No gifts yet."));
      items.forEach(function (group) { box.appendChild(groupCard(group, view)); });
    }
    var from = total ? data.page * data.size + 1 : 0;
    var to = Math.min(total, data.page * data.size + items.length);
    $("gift-pager").hidden = false;
    $("gift-page").textContent = total ? num(from) + "-" + num(to) + " of " + num(total) : "0 of 0";
    $("gift-prev").disabled = data.page <= 0;
    $("gift-next").disabled = to >= total;
  }

  function groupLine(group, fold) {
    var parts = [];
    if (group.accountWide) parts.push("For every character, " + plural(group.claimed, "character", "characters") + " claimed");
    else parts.push("Sent to " + plural(group.characters, "character", "characters") + ", " + num(group.claimed) + " claimed");
    if (fold === "title") parts.push(plural(group.runs, "run", "runs"));
    return parts.join(" · ");
  }

  function groupBadges(group, fold) {
    var row = el("span", "badge-row gift-badges");
    row.appendChild(statusBadge(group.status));
    row.appendChild(el("span", "badge gift-src", labelOf(GIFT_SOURCES, group.source)));
    row.appendChild(el("span", "badge", group.accountWide ? "Everyone" : "Personal"));
    if (group.typeName) row.appendChild(el("span", "badge gift-list-name", group.typeName));
    if (fold === "title" && group.runs > 1) row.appendChild(el("span", "badge", plural(group.runs, "run", "runs")));
    return row;
  }

  function groupCard(group, fold) {
    var card = el("li", "gift-card gift-" + (group.status || "active"));
    card.setAttribute("data-key", String(group.key));
    var main = el("div", "gift-card-main");
    var top = el("div", "gift-card-top");
    top.appendChild(el("strong", "gift-name", plainName(group.eventName)));
    top.appendChild(el("span", "gift-ids", group.lastId && group.lastId !== group.key ? "#" + group.key + "-" + group.lastId : "#" + group.key));
    main.appendChild(top);
    main.appendChild(groupBadges(group, fold));
    main.appendChild(el("div", "gift-items", itemsText(group)));
    var meta = el("div", "gift-meta");
    meta.appendChild(el("span", "gift-reach", groupLine(group, fold)));
    meta.appendChild(whenNode(group.status, group.deadline));
    main.appendChild(meta);
    card.appendChild(main);
    var open = el("button", "ghost-btn small gift-open", "Open");
    open.type = "button";
    open.setAttribute("aria-label", "Open " + plainName(group.eventName) + " #" + group.key);
    open.addEventListener("click", function () { openGroup(group.key, fold, false); });
    card.appendChild(open);
    return card;
  }

  /* ---------- one group: its details and its characters ---------- */

  function openGroup(key, fold, stacked) {
    if (!stacked) giftOpen = [];
    giftOpen.push({ key: key, fold: fold, page: 0 });
    $("gift-list-panel").hidden = true;
    $("gift-group-panel").hidden = false;
    $("gg-alert").hidden = true;
    $("gg-ok").hidden = true;
    clear($("gg-facts"));
    clear($("gg-rows"));
    emptyRow($("gg-rows"), "Loading");
    $("gg-title").textContent = (fold === "title" ? "Title" : "Run") + " #" + key;
    $("gift-group-panel").scrollIntoView({ block: "start" });
    return loadGroup().catch(groupFail);
  }

  function closeGroup() {
    giftOpen.pop();
    if (giftOpen.length) { loadGroup().catch(groupFail); return; }
    $("gift-group-panel").hidden = true;
    $("gift-list-panel").hidden = false;
    $("gift-list-panel").scrollIntoView({ block: "start" });
  }

  function groupFail(error) {
    if (error.message === "signin" || error.message === "forbidden") { showError(error); return; }
    var box = $("gg-alert");
    box.textContent = error.server ? error.message : "The API did not answer. Try again in a moment.";
    box.hidden = false;
  }

  function loadGroup() {
    var open = giftOpen[giftOpen.length - 1];
    if (!open) return Promise.resolve();
    var asked = ++giftDetailAsked;
    var path = "/api/admin/distributions/groups/" + open.key + "?fold=" + open.fold + "&page=" + open.page + "&size=50";
    // A group has no rank limits; for a run they are the same on every copy, so one gift of it tells them.
    var limits = open.fold === "run" ? request("/api/admin/distributions?q=" + open.key + "&size=200").catch(function () { return null; }) : null;
    return Promise.all([request(path), limits]).then(function (answers) {
      if (asked !== giftDetailAsked) return;
      var gift = null;
      ((answers[1] && answers[1].items) || []).forEach(function (row) { if (row.id === open.key) gift = row; });
      renderGroup(answers[0], open, gift);
    });
  }

  function limitsText(gift) {
    if (!gift) return null;
    var parts = [];
    [["HR", gift.minHr, gift.maxHr], ["SR", gift.minSr, gift.maxSr], ["GR", gift.minGr, gift.maxGr]].forEach(function (r) {
      if (r[1] == null && r[2] == null) return;
      parts.push(r[0] + " " + (r[1] == null ? "up" : r[1]) + " to " + (r[2] == null ? "any" : r[2]));
    });
    return parts.length ? parts.join(", ") : "None";
  }

  function fact(list, label, value) {
    list.appendChild(el("dt", null, label));
    var dd = el("dd");
    if (value && value.nodeType) dd.appendChild(value); else dd.textContent = value;
    list.appendChild(dd);
  }

  function renderGroup(data, open, gift) {
    var group = data.group || {};
    var fold = open.fold;
    $("gg-title").textContent = plainName(group.eventName);
    $("gg-back").textContent = giftOpen.length > 1 ? "Back to the title" : "Back to the list";
    var facts = $("gg-facts");
    clear(facts);
    facts.appendChild(groupBadges(group, fold));
    var list = el("dl", "gift-facts");
    fact(list, fold === "title" ? "Title" : "Run", (fold === "title" ? "every run of this gift, " : "one sending, ") + "gifts #" + group.key + (group.lastId && group.lastId !== group.key ? " to #" + group.lastId : ""));
    fact(list, "Name", group.eventName || "");
    if (group.description) fact(list, "Description", group.description);
    fact(list, "Gift list", group.typeName || String(group.type));
    fact(list, "Items", itemsText(group));
    fact(list, "Claims", "Up to " + group.timesAcceptable + " each" + (fold === "title" ? " (the lowest of its runs)" : ""));
    if (fold === "run") fact(list, "Rank limits", limitsText(gift) || "Not known");
    else fact(list, "Rank limits", "Open a run to see its limits");
    fact(list, "Reach", groupLine(group, fold) + ", " + plural(group.claims, "claim", "claims") + " in all, " + plural(group.gifts, "gift row", "gift rows"));
    fact(list, fold === "title" ? "Last deadline" : "Deadline", whenNode(group.status, group.deadline));
    facts.appendChild(list);

    // A title: its runs, newest first, each openable (the API lists at most 50 keys).
    var runsBox = $("gg-runs-box");
    var runs = $("gg-runs");
    clear(runs);
    runsBox.hidden = fold !== "title";
    if (fold === "title") {
      (group.runKeys || []).forEach(function (key) {
        var li = el("li");
        var button = el("button", "chip", "Run #" + key);
        button.type = "button";
        button.addEventListener("click", function () { openGroup(key, "run", true); });
        li.appendChild(button);
        runs.appendChild(li);
      });
      var more = (group.runs || 0) - (group.runKeys || []).length;
      $("gg-runs-note").textContent = plural(group.runs, "run", "runs") + ", newest first" + (more > 0 ? "; the " + num(more) + " oldest are not listed (open them from a character below)" : "") + ".";
    }

    var end = $("gg-end");
    var canEnd = fold === "run" && group.status === "active" && can("gifts", "act");
    $("gg-actions").hidden = !canEnd;
    end.disabled = false;
    end.textContent = "End this run";
    end.setAttribute("data-confirm", "Click again to end run #" + group.key);
    end.setAttribute("data-key", String(group.key));

    var body = $("gg-rows");
    clear(body);
    var members = data.characters || [];
    if (!members.length) emptyRow(body, "No copies.");
    members.forEach(function (m) {
      var row = el("tr", m.status !== "active" ? "is-ended" : null);
      row.appendChild(el("td", "rank", String(m.giftId)));
      row.appendChild(el("td", null, m.characterId == null ? "Everyone" : (m.characterName || "Character") + " (#" + m.characterId + ")"));
      // An account-wide copy is one row every character claims from: its count is claims, not one character's.
      row.appendChild(el("td", null, !m.claims ? "Not yet" : m.characterId == null ? plural(m.claims, "claim", "claims") : "Claimed" + (m.claims > 1 ? " x" + num(m.claims) : "")));
      var st = el("td");
      st.appendChild(statusBadge(m.status));
      row.appendChild(st);
      var when = el("td");
      when.appendChild(whenNode(m.status, m.deadline));
      row.appendChild(when);
      var runCell = el("td");
      if (fold === "title") {
        var go = el("button", "ghost-btn small", "Run #" + m.runKey);
        go.type = "button";
        go.addEventListener("click", function () { openGroup(m.runKey, "run", true); });
        runCell.appendChild(go);
      }
      row.appendChild(runCell);
      body.appendChild(row);
    });
    var total = Number(data.total) || 0;
    var from = total ? data.page * data.size + 1 : 0;
    var to = Math.min(total, data.page * data.size + members.length);
    $("gg-count").textContent = plural(total, "copy", "copies");
    $("gg-page").textContent = total ? num(from) + "-" + num(to) + " of " + num(total) : "0 of 0";
    $("gg-prev").disabled = data.page <= 0;
    $("gg-next").disabled = to >= total;
    $("gg-pager").hidden = total <= data.size && data.page === 0;
  }

  function endRun() {
    var open = giftOpen[giftOpen.length - 1];
    var key = Number($("gg-end").getAttribute("data-key"));
    if (!open || !key) return;
    $("gg-end").disabled = true;
    $("gg-alert").hidden = true;
    request("/api/admin/distributions/groups/" + key + "/end", { method: "POST" })
      .then(function (answer) {
        $("gg-ok").textContent = "Run #" + key + " ended" + (answer && answer.ended !== undefined ? ": " + plural(answer.ended, "copy", "copies") + " closed." : ".");
        $("gg-ok").hidden = false;
        return loadList();
      })
      .catch(function (error) { $("gg-end").disabled = false; groupFail(error); });
  }

  function wireList() {
    var timer = null;
    Array.prototype.forEach.call(document.querySelectorAll("#gift-view .chip"), function (chip) {
      chip.addEventListener("click", function () {
        var view = chip.getAttribute("data-view");
        if (view === gifts.view) return;
        gifts.view = view;
        gifts.page = 0;
        loadList().catch(showError);
      });
    });
    $("gift-q").addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var q = $("gift-q").value.trim().slice(0, 100);
        if (q === gifts.q) return;
        gifts.q = q;
        gifts.page = 0;
        loadList().catch(showError);
      }, 350);
    });
    $("gift-sort").addEventListener("change", function () {
      gifts.sort = $("gift-sort").value;
      gifts.page = 0;
      loadList().catch(showError);
    });
    $("gift-prev").addEventListener("click", function () { gifts.page = Math.max(0, gifts.page - 1); loadList().catch(showError); });
    $("gift-next").addEventListener("click", function () { gifts.page++; loadList().catch(showError); });
    $("gg-back").addEventListener("click", function () { $("gg-ok").hidden = true; closeGroup(); });
    $("gg-prev").addEventListener("click", function () { var o = giftOpen[giftOpen.length - 1]; o.page = Math.max(0, o.page - 1); loadGroup().catch(groupFail); });
    $("gg-next").addEventListener("click", function () { giftOpen[giftOpen.length - 1].page++; loadGroup().catch(groupFail); });
    $("gg-end").addEventListener("click", endRun);
  }

  /* ---------- the form ---------- */

  function fillSelect(select, map, chosen) {
    clear(select);
    Object.keys(map).map(Number).sort(function (a, b) { return a - b; }).forEach(function (key) {
      var option = el("option", null, map[key] + " (" + key + ")");
      option.value = String(key);
      if (key === chosen) option.selected = true;
      select.appendChild(option);
    });
  }

  function needsId(type) {
    return options.itemTypesWithId.indexOf(Number(type)) >= 0;
  }

  function addItemRow(preset) {
    var p = preset || { itemType: 7, quantity: 1 };
    var row = el("div", "admin-item");
    var typeField = el("div", "field");
    typeField.appendChild(el("label", null, "Type"));
    var type = el("select", "item-type");
    fillSelect(type, options.itemTypes, p.itemType);
    typeField.appendChild(type);

    var idField = el("div", "field item-id-field");
    var idLabel = el("label", null, "Item");
    idField.appendChild(idLabel);
    var idInput = el("input", "item-id");
    idInput.type = "search";
    idInput.autocomplete = "off";
    idInput.placeholder = "Search an item, or type its number";
    idField.appendChild(idInput);
    var idNote = el("p", "note-text item-id-note");
    idField.appendChild(idNote);
    var suggest = el("ul", "admin-suggest");
    suggest.hidden = true;
    idField.appendChild(suggest);

    var qtyField = el("div", "field");
    qtyField.appendChild(el("label", null, "Quantity"));
    var qty = el("input", "item-qty");
    qty.type = "number";
    qty.min = "1";
    qty.max = "999999";
    qty.value = String(p.quantity || 1);
    qtyField.appendChild(qty);

    var remove = el("button", "ghost-btn small admin-remove", "Remove");
    remove.type = "button";
    remove.addEventListener("click", function () { row.parentNode.removeChild(row); });

    row.appendChild(typeField);
    row.appendChild(idField);
    row.appendChild(qtyField);
    row.appendChild(remove);
    $("gift-items").appendChild(row);

    function refresh() {
      var t = Number(type.value);
      idField.hidden = !needsId(t);
      idInput.placeholder = t === 7 ? "Search an item, or type its number" : "Its number";
      idLabel.textContent = t === 7 ? "Item" : t === 15 ? "Outfit (1-31)" : "Number";
      if (!needsId(t)) idInput.value = "";
    }
    type.addEventListener("change", function () { idInput.removeAttribute("data-id"); idNote.textContent = ""; refresh(); });
    refresh();

    // Item search for type 7, from the public catalog.
    var timer = null;
    idInput.addEventListener("input", function () {
      idInput.removeAttribute("data-id");
      idNote.textContent = "";
      clearTimeout(timer);
      var q = idInput.value.trim();
      if (Number(type.value) !== 7 || q.length < 2 || /^\d+$/.test(q)) { suggest.hidden = true; return; }
      timer = setTimeout(function () {
        var asked = fetch(API + "/api/public/catalog/items?q=" + encodeURIComponent(q) + "&page=0&size=8");
        if (window.HvLoading) HvLoading.search(idInput, asked); // a spinner in the box until it answers (js/loading.js)
        asked
          .then(function (r) { return r.json(); })
          .then(function (page) {
            clear(suggest);
            (page.items || []).forEach(function (item) {
              var li = el("li");
              var pick = el("button", null, item.name + " (" + itemNumber(item.id) + ")");
              pick.type = "button";
              pick.addEventListener("click", function () {
                idInput.value = item.name;
                idInput.setAttribute("data-id", String(itemNumber(item.id)));
                idNote.textContent = "Item " + itemNumber(item.id);
                suggest.hidden = true;
              });
              li.appendChild(pick);
              suggest.appendChild(li);
            });
            suggest.hidden = !suggest.firstChild;
          })
          .catch(function () { suggest.hidden = true; });
      }, 250);
    });
  }

  function itemOf(row) {
    var type = Number(row.querySelector(".item-type").value);
    var idInput = row.querySelector(".item-id");
    var raw = idInput.getAttribute("data-id") || idInput.value.trim();
    var item = { itemType: type, quantity: Number(row.querySelector(".item-qty").value) };
    if (needsId(type)) item.itemId = /^\d+$/.test(raw) ? Number(raw) : null;
    return item;
  }

  function optionalNumber(id) {
    var value = $(id).value.trim();
    return value === "" ? null : Number(value);
  }

  function readForm() {
    var deadline = $("gift-deadline").value;
    return {
      type: Number($("gift-list").value),
      eventName: $("gift-name").value.trim(),
      description: $("gift-description").value.trim(),
      deadline: deadline ? new Date(deadline).toISOString() : null,
      timesAcceptable: Number($("gift-times").value),
      // An API before multiple characters (maxCharacters missing) gets characterId only, never a
      // list it would ignore (which would turn the gift into one for everyone).
      characterId: $("gift-who").value === "chosen" && chosen.length ? chosen[0].id : null,
      characterIds: $("gift-who").value === "chosen" && maxCharacters() > 1 ? chosen.map(function (c) { return c.id; }) : undefined,
      minHr: optionalNumber("gift-minhr"), maxHr: optionalNumber("gift-maxhr"),
      minSr: optionalNumber("gift-minsr"), maxSr: optionalNumber("gift-maxsr"),
      minGr: optionalNumber("gift-mingr"), maxGr: optionalNumber("gift-maxgr"),
      items: Array.prototype.map.call(document.querySelectorAll("#gift-items .admin-item"), itemOf)
    };
  }

  // Problems the page can see before asking the server (the server checks all of them again).
  function problem(gift) {
    if (!gift.eventName) return "Give the gift a name.";
    if ($("gift-who").value === "chosen" && !chosen.length) return "Add at least one character from the search list.";
    if (!gift.items.length) return "Add at least one item.";
    for (var i = 0; i < gift.items.length; i++) {
      var item = gift.items[i];
      if (!(item.quantity >= 1)) return "Item " + (i + 1) + ": quantity must be at least 1.";
      if (needsId(item.itemType) && !item.itemId) return "Item " + (i + 1) + ": pick the item or type its number.";
    }
    return null;
  }

  function summary(gift) {
    var whom = $("gift-who").value !== "chosen" ? "every character"
      : chosen.length === 1 ? "only " + chosen[0].name + " (#" + chosen[0].id + ")"
      : chosen.length + " characters (" + chosen.map(function (c) { return c.name; }).join(", ") + "), one copy each";
    var items = gift.items.map(function (item) {
      return options.itemTypes[item.itemType] + (item.itemId ? " " + item.itemId : "") + " x" + item.quantity;
    }).join(", ");
    return "Create \"" + gift.eventName + "\" in the " + options.lists[gift.type] + " list for " + whom +
      ", claimable " + gift.timesAcceptable + (gift.timesAcceptable === 1 ? " time" : " times") + " each, " +
      (gift.deadline ? "until " + (HAS_TIME ? HvTime.text(gift.deadline) : new Date(gift.deadline).toLocaleString()) : "with no end") + ". Items: " + items +
      ". It shows in the game at once.";
  }

  var pending = null;

  function maxCharacters() {
    return options && options.maxCharacters ? options.maxCharacters : 1;
  }

  function addCharacter(character) {
    if (chosen.some(function (c) { return c.id === character.id; })) return;
    if (chosen.length >= maxCharacters()) {
      alertBox(maxCharacters() === 1 ? "This API takes one character per gift." : "At most " + maxCharacters() + " characters at once.");
      return;
    }
    alertBox("");
    chosen.push(character);
    renderChosen();
  }

  function renderChosen() {
    var box = $("gift-characters");
    clear(box);
    chosen.forEach(function (c, index) {
      var chip = el("li", "admin-chip");
      chip.appendChild(el("span", null, c.name + " #" + c.id));
      var remove = el("button", null, "\u00d7");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove " + c.name);
      remove.addEventListener("click", function () { chosen.splice(index, 1); renderChosen(); });
      chip.appendChild(remove);
      box.appendChild(chip);
    });
    $("gift-character-note").textContent = chosen.length
      ? chosen.length + (chosen.length === 1 ? " character" : " characters") + " chosen; each gets their own copy of the gift."
      : "Search, then pick from the list. Each chosen character gets their own copy of the gift.";
  }

  function wireForm() {
    fillSelect($("gift-list"), options.lists, 1);
    addItemRow();
    $("gift-add-item").addEventListener("click", function () { addItemRow(); });
    $("gift-who").addEventListener("change", function () {
      $("gift-character-field").hidden = $("gift-who").value !== "chosen";
    });

    // Character search, from the public hunter list. Each pick is added to the chosen list.
    var timer = null;
    $("gift-character").addEventListener("input", function () {
      clearTimeout(timer);
      var q = $("gift-character").value.trim();
      var list = $("gift-character-list");
      if (q.length < 2) { list.hidden = true; return; }
      timer = setTimeout(function () {
        var asked = fetch(API + "/api/public/hunters?q=" + encodeURIComponent(q) + "&sort=name&page=0&size=8");
        if (window.HvLoading) HvLoading.search($("gift-character"), asked); // a spinner in the box until it answers (js/loading.js)
        asked
          .then(function (r) { return r.json(); })
          .then(function (page) {
            clear(list);
            (page.items || []).forEach(function (h) {
              var li = el("li");
              var pick = el("button", null, h.name + " · " + (window.HvHr && HvHr.label(h.hr) || "HR " + h.hr) + " GR " + h.gr + " · #" + h.id);
              pick.type = "button";
              pick.addEventListener("click", function () {
                addCharacter({ id: h.id, name: h.name });
                $("gift-character").value = "";
                list.hidden = true;
                $("gift-character").focus();
              });
              li.appendChild(pick);
              list.appendChild(li);
            });
            list.hidden = !list.firstChild;
          })
          .catch(function () { list.hidden = true; });
      }, 250);
    });

    $("gift-form").addEventListener("submit", function (event) {
      event.preventDefault();
      alertBox("");
      var gift = readForm();
      var wrong = problem(gift);
      if (wrong) { alertBox(wrong); return; }
      pending = gift;
      $("gift-summary").textContent = summary(gift);
      $("gift-confirm").hidden = false;
      $("gift-review-row").hidden = true;
      $("gift-create").focus();
    });
    $("gift-back").addEventListener("click", function () {
      pending = null;
      $("gift-confirm").hidden = true;
      $("gift-review-row").hidden = false;
    });
    $("gift-create").addEventListener("click", function () {
      if (!pending) return;
      var button = $("gift-create");
      button.disabled = true;
      request("/api/admin/distributions", { method: "POST", body: JSON.stringify(pending) })
        .then(function (created) {
          alertBox("");
          var ids = created.ids && created.ids.length ? created.ids : [created.id];
          $("gift-summary").textContent = (ids.length === 1 ? "Created gift #" + ids[0] : "Created " + ids.length + " gifts, #" + ids[0] + " to #" + ids[ids.length - 1]) +
            ". " + (ids.length === 1 ? "It is" : "They are") + " in the game's gift list now.";
          $("gift-create").hidden = true;
          $("gift-back").textContent = "New gift";
          pending = null;
          return loadList();
        })
        .catch(showError)
        .finally(function () { button.disabled = false; });
    });
    $("gift-back").addEventListener("click", function () {
      $("gift-create").hidden = false;
      $("gift-back").textContent = "Back to editing";
    });
  }

  function showError(error) {
    if (error.message === "signin") alertBox("Your sign-in has expired. Sign in again on the home page.");
    else if (error.message === "forbidden") alertBox("This account is not an admin.");
    else alertBox(error.server ? error.message : "The API did not answer. Try again in a moment.");
  }


  /* ---------- Hunting Road ---------- */

  var roadOpen = {};   // cycle id -> true while its block is open

  function roadAlert(text, ok) {
    var bad = $("road-alert");
    var good = $("road-ok");
    bad.textContent = ok ? "" : text || "";
    bad.hidden = ok || !text;
    good.textContent = ok ? text : "";
    good.hidden = !ok;
  }

  function roadFail(error) {
    if (error.message === "signin") roadAlert("Your sign-in has expired. Sign in again on the home page.");
    else if (error.message === "forbidden") roadAlert("This account is not an admin.");
    else roadAlert(error.server ? error.message : "The API did not answer. Try again in a moment.");
  }

  function when(value) {
    if (!value) return "-";
    var date = new Date(value);
    if (HAS_TIME && !isNaN(date.getTime())) return HvTime.text(date) || "Unknown";
    return isNaN(date.getTime()) ? "Unknown" : date.toLocaleString();
  }

  // <input type="datetime-local"> works in local time without a zone; the API wants an ISO instant.
  function toInput(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    function two(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + "T" + two(d.getHours()) + ":" + two(d.getMinutes());
  }

  function fromInput(id) {
    var value = $(id).value;
    return value ? new Date(value).toISOString() : undefined;
  }

  // A button that needs a second click within 5 seconds, like "End now" for gifts.
  function twoClicks(button, label, ask, action) {
    button.addEventListener("click", function () {
      if (button.getAttribute("data-armed") !== "1") {
        button.setAttribute("data-armed", "1");
        button.textContent = ask;
        setTimeout(function () {
          button.removeAttribute("data-armed");
          button.textContent = label;
        }, 5000);
        return;
      }
      button.disabled = true;
      action();
    });
  }

  function roadAction(path, body, done) {
    roadAlert("");
    return request(path, { method: "POST", body: JSON.stringify(body || {}) })
      .then(function () { roadAlert(done, true); return loadRoad(); })
      .catch(function (error) { roadFail(error); return loadRoad().catch(function () {}); });
  }

  function lower(value) { return String(value || "").toLowerCase(); }

  function entryActions(entry, reason) {
    var cell = el("td");
    var status = lower(entry.status);
    function add(label, path, done) {
      var button = el("button", "ghost-btn small live-action", label);
      button.type = "button";
      button.setAttribute("data-confirm", "Click again to " + label.toLowerCase() + " #" + entry.id);
      button.addEventListener("click", function () {
        button.disabled = true;
        roadAction("/api/admin/road/entries/" + entry.id + "/" + path, { reason: reason.value.trim() }, done);
      });
      cell.appendChild(button);
      cell.appendChild(document.createTextNode(" "));
    }
    if (status === "hidden") add("Unhide", "unhide", "Entry #" + entry.id + " is visible again.");
    else if (status !== "disqualified") add("Hide", "hide", "Entry #" + entry.id + " is hidden.");
    if (status !== "disqualified") add("Disqualify", "disqualify", "Entry #" + entry.id + " is disqualified.");
    return cell;
  }

  function winnerOf(cycle) {
    var id = cycle.winnerId !== undefined ? cycle.winnerId : cycle.winnerEntryId;
    return id === undefined ? null : id;
  }

  function renderCycle(cycle) {
    var details = el("details", "road-cycle");
    details.open = !!roadOpen[cycle.id];
    details.addEventListener("toggle", function () { roadOpen[cycle.id] = details.open; });
    var summary = el("summary", null, "Rotation " + cycle.number + " (#" + cycle.id + ")");
    summary.appendChild(el("span", "muted", cycle.state + " · " + (cycle.entries || []).length + " entries"));
    details.appendChild(summary);
    var body = el("div", "road-cycle-body");
    details.appendChild(body);

    var dates = el("div", "road-cycle-dates");
    [["Submissions open", "submitOpens"], ["Submissions close", "submitCloses"], ["Voting closes", "voteCloses"]].forEach(function (pair) {
      var field = el("div", "field");
      var label = el("label", null, pair[0]);
      var input = el("input");
      input.type = "datetime-local";
      input.id = "road-date-" + cycle.id + "-" + pair[1];
      label.htmlFor = input.id;
      input.value = toInput(cycle[pair[1]]);
      field.appendChild(label);
      field.appendChild(input);
      dates.appendChild(field);
    });
    body.appendChild(dates);
    body.appendChild(el("p", "note-text", "Goes live: " + when(cycle.liveFrom || cycle.voteCloses) +
      (cycle.deployedAt ? " · deployed " + when(cycle.deployedAt) : "") +
      (winnerOf(cycle) !== null ? " · winner: entry #" + winnerOf(cycle) : "")));

    var actions = el("div", "admin-actions");
    var save = el("button", "ghost-btn small live-action", "Save dates");
    save.type = "button";
    save.setAttribute("data-confirm", "Click again to save the dates");
    save.addEventListener("click", function () {
      save.disabled = true;
      roadAlert("");
      var payload = {
        submitOpens: fromInput("road-date-" + cycle.id + "-submitOpens"),
        submitCloses: fromInput("road-date-" + cycle.id + "-submitCloses"),
        voteCloses: fromInput("road-date-" + cycle.id + "-voteCloses")
      };
      request("/api/admin/road/cycles/" + cycle.id, { method: "PUT", body: JSON.stringify(payload) })
        .then(function () { roadAlert("Dates of rotation " + cycle.number + " saved.", true); return loadRoad(); })
        .catch(function (error) { roadFail(error); save.disabled = false; });
    });
    actions.appendChild(save);
    var state = lower(cycle.state);
    if (state === "submitting" || state === "voting") {
      var close = el("button", "ghost-btn small live-action", "Close the vote now");
      close.type = "button";
      twoClicks(close, "Close the vote now", "Click again: close and pick the winner", function () {
        roadAction("/api/admin/road/cycles/" + cycle.id + "/close", {}, "Rotation " + cycle.number + " is closed.");
      });
      actions.appendChild(close);
    }
    if (state === "closed") {
      var approve = el("button", "btn btn-primary btn-small live-action", "Approve the winner");
      approve.type = "button";
      twoClicks(approve, "Approve the winner", "Click again to approve", function () {
        roadAction("/api/admin/road/cycles/" + cycle.id + "/approve", {}, "The winner of rotation " + cycle.number + " is approved.");
      });
      actions.appendChild(approve);
    }
    body.appendChild(actions);

    var reasonField = el("div", "field");
    var reasonLabel = el("label", null, "Reason (for hide, unhide and disqualify)");
    var reason = el("input");
    reason.type = "text";
    reason.maxLength = 200;
    reason.id = "road-reason-" + cycle.id;
    reasonLabel.htmlFor = reason.id;
    reasonField.appendChild(reasonLabel);
    reasonField.appendChild(reason);
    body.appendChild(reasonField);

    var wrap = el("div", "table-wrap");
    var table = el("table", "data-table admin-table");
    var head = el("thead");
    var headRow = el("tr");
    ["#", "Road", "Credit", "Status", "Votes", ""].forEach(function (text, i) {
      headRow.appendChild(el("th", i === 4 ? "num" : null, text));
    });
    head.appendChild(headRow);
    table.appendChild(head);
    var rows = el("tbody");
    var entries = cycle.entries || [];
    if (!entries.length) {
      var emptyRow = el("tr");
      var cell = el("td", "empty-cell", "No entries.");
      cell.colSpan = 6;
      emptyRow.appendChild(cell);
      rows.appendChild(emptyRow);
    }
    entries.forEach(function (entry) {
      var row = el("tr", winnerOf(cycle) === entry.id ? "is-winner" : null);
      row.appendChild(el("td", "rank", String(entry.id)));
      var name = el("td", "cell-name");
      name.appendChild(el("span", null, entry.name));
      if (entry.description) name.appendChild(el("span", "admin-desc", entry.description));
      if (entry.reason) name.appendChild(el("span", "admin-desc", "Reason: " + entry.reason));
      var view = el("a", null, "View edits");
      view.href = "/road.html?entry=" + encodeURIComponent(entry.id);
      view.className = "admin-desc";
      name.appendChild(view);
      row.appendChild(name);
      row.appendChild(el("td", null, entry.characterName || "-"));
      row.appendChild(el("td", null, entry.status || "-"));
      row.appendChild(el("td", "num", num(entry.votes)));
      var actionsCell = entryActions(entry, reason);
      if (winnerOf(cycle) !== entry.id && lower(entry.status) !== "disqualified" && state !== "live") {
        var make = el("button", "ghost-btn small live-action", "Make winner");
        make.type = "button";
        twoClicks(make, "Make winner", "Click again: override the winner", function () {
          roadAction("/api/admin/road/cycles/" + cycle.id + "/winner", { entryId: entry.id },
            "Entry #" + entry.id + " is the winner of rotation " + cycle.number + ". It needs approval.");
        });
        actionsCell.appendChild(make);
      }
      row.appendChild(actionsCell);
      rows.appendChild(row);
    });
    table.appendChild(rows);
    wrap.appendChild(table);
    body.appendChild(wrap);
    return details;
  }

  function renderRoad(data) {
    var cycles = Array.isArray(data.cycles) ? data.cycles : [];
    cycles.sort(function (a, b) { return b.number - a.number; });
    if (roadOpen.first === undefined && cycles.length) { roadOpen[cycles[0].id] = true; roadOpen.first = true; }
    $("road-note").textContent = cycles.length + (cycles.length === 1 ? " rotation" : " rotations") + (data.paused ? " · paused" : "");
    var pause = $("road-pause");
    pause.textContent = data.paused ? "Resume rotations" : "Pause rotations";
    pause.disabled = data.paused === null;
    pause.title = data.paused ? "New rotations and the deploy are paused" : "";
    pause.setAttribute("data-confirm", data.paused ? "Click again to resume rotations" : "Click again to pause rotations");
    pause.onclick = function () {
      pause.disabled = true;
      roadAction("/api/admin/road/pause", { paused: !data.paused }, data.paused ? "Rotations resumed." : "Rotations paused.");
    };
    var box = $("road-cycles");
    clear(box);
    if (!cycles.length) box.appendChild(el("p", "note-text", "No rotation yet. Create the first one above."));
    cycles.forEach(function (cycle) { box.appendChild(renderCycle(cycle)); });
  }

  function loadRoad() {
    return Promise.all([
      request("/api/admin/road/cycles"),
      request("/api/road/cycle").catch(function () { return null; })
    ]).then(function (results) {
      var list = results[0];
      var data = Array.isArray(list) ? { cycles: list } : (list || { cycles: [] });
      if (data.paused === undefined) data.paused = results[1] && results[1].paused !== undefined ? !!results[1].paused : null;
      renderRoad(data);
    });
  }

  function wireRoad() {
    $("road-create").addEventListener("submit", function (event) {
      event.preventDefault();
      roadAlert("");
      var opens = fromInput("road-start");
      if (!opens) { roadAlert("Choose when submissions open."); return; }
      var payload = { submitOpens: opens };
      var closes = fromInput("road-submit-closes");
      var votes = fromInput("road-vote-closes");
      if (closes) payload.submitCloses = closes;
      if (votes) payload.voteCloses = votes;
      var button = $("road-create-button");
      button.disabled = true;
      request("/api/admin/road/cycles", { method: "POST", body: JSON.stringify(payload) })
        .then(function () { roadAlert("The rotation is created.", true); return loadRoad(); })
        .catch(roadFail)
        .then(function () { button.disabled = false; });
    });
  }

  function startRoad() {
    $("road-panel").hidden = false;
    wireRoad();
    loadRoad().catch(roadFail);
  }

  /* ---------- tabs ---------- */

  var TAB_PANELS = { gifts: "panel-gifts", events: "panel-events", settings: "panel-settings", notices: "panel-notices", content: "panel-content", balance: "panel-balance", flags: "panel-flags", sets: "panel-sets", reports: "panel-reports", streamers: "panel-streamers", bounties: "panel-bounties", road: "panel-road", quests: "panel-quests", users: "panel-users", diagnostics: "panel-diagnostics", server: "panel-server", audit: "panel-audit", permissions: "panel-permissions" };
  var roadStarted = false;
  var usersWired = false;
  var serverWired = false;
  var auditWired = false;
  var audit = { entries: [], runs: [], query: "", action: "", account: "" };
  var ops = { service: "erupe", errors: false };
  var currentName = "";

  // A tab shows when the account may view its tool (the tab keys are the tool keys); Permissions is for admins.
  function tabAllowed(key) {
    if (!window.hvStaff) return key !== "permissions";
    return key === "permissions" ? window.hvStaff.admin : window.hvStaff.can(key, "view");
  }

  // The tools are chips (a.admin-tool#tab-<key>) in one row per area (.admin-tool-row[data-area]); the area row on top
  // shows one area's tools at a time. The last tool used, overall and per area, is remembered on this browser.
  var LAST_TOOL = "hv.admin.tool";
  var LAST_IN_AREA = "hv.admin.area.";

  function remember(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* private mode */ } }
  function recalled(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

  function toolLinks() { return Array.prototype.slice.call(document.querySelectorAll(".admin-tool")); }

  function areaOf(key) {
    var tab = $("tab-" + key);
    var row = tab && tab.closest(".admin-tool-row");
    return row ? row.getAttribute("data-area") : null;
  }

  function firstAllowedTab(area) {
    var tabs = toolLinks();
    for (var i = 0; i < tabs.length; i++) {
      var key = tabs[i].id.replace("tab-", "");
      if (TAB_PANELS[key] && tabAllowed(key) && (!area || areaOf(key) === area)) return key;
    }
    return null;
  }

  // No hash (or one this account may not open): the last tool used here, else the first allowed one.
  function defaultTab() {
    var last = recalled(LAST_TOOL);
    return last && TAB_PANELS[last] && tabAllowed(last) ? last : firstAllowedTab();
  }

  // The tool a hash names: a tool key (#flags, as before the areas), an area (#area-players: its last used tool), or
  // any element inside a tool's panel (#fl-rules, #patch-slots-panel), which then opens that tool and scrolls to it.
  function toolOfHash(name) {
    if (!name) return null;
    if (TAB_PANELS[name]) return name;
    var area = /^area-([a-z]+)$/.exec(name);
    if (area && $("admin-tools-" + area[1])) {
      var last = recalled(LAST_IN_AREA + area[1]);
      return last && TAB_PANELS[last] && areaOf(last) === area[1] && tabAllowed(last) ? last : firstAllowedTab(area[1]);
    }
    var target = document.getElementById(name);
    var panel = target && target.closest(".tab-panel");
    if (!panel) return null;
    for (var key in TAB_PANELS) if (TAB_PANELS[key] === panel.id) return key;
    return null;
  }

  // The hash is "#users" or "#users?q=<name>" (the Flags character panel links to the second form).
  function hashName() { return window.location.hash.replace("#", "").split("?")[0]; }

  function hashParam(name) {
    var query = window.location.hash.split("?")[1] || "";
    var found = null;
    query.split("&").forEach(function (pair) {
      var parts = pair.split("=");
      if (parts[0] === name && parts.length > 1) { try { found = decodeURIComponent(parts[1].replace(/\+/g, " ")); } catch (e) { found = parts[1]; } }
    });
    return found;
  }

  // An anchor inside a tool: open the folds around it and scroll to it once its script has shown it (up to 5 s).
  function reveal(id) {
    var target = $(id);
    if (!target) return;
    for (var node = target.parentNode; node && node !== document; node = node.parentNode) {
      if (node.tagName === "DETAILS") node.open = true;
    }
    if (target.tagName === "DETAILS") target.open = true;
    var tries = 0;
    (function look() {
      if (target.getClientRects().length) { target.scrollIntoView({ block: "start" }); return; }
      if (++tries < 25) setTimeout(look, 200);
    })();
  }

  // Marks the tool's area and chip, shows the area's chips and the tool's one-line lead.
  function showNav(name) {
    var area = areaOf(name);
    Array.prototype.forEach.call(document.querySelectorAll(".admin-tool-row"), function (row) {
      row.hidden = row.getAttribute("data-area") !== area;
    });
    Array.prototype.forEach.call(document.querySelectorAll(".admin-areas .tab"), function (tab) {
      tab.setAttribute("aria-selected", tab.id === "area-tab-" + area ? "true" : "false");
    });
    var lead = $("admin-lead");
    var tool = $("tab-" + name);
    if (lead && tool) {
      lead.textContent = tool.getAttribute("data-lead") || "";
      lead.hidden = !lead.textContent;
    }
    remember(LAST_TOOL, name);
    if (area) remember(LAST_IN_AREA + area, name);
  }

  // The area tabs add up their tools' badges (open flags; new page reports and reported sets).
  function areaBadges() {
    Array.prototype.forEach.call(document.querySelectorAll(".admin-tool-row"), function (row) {
      var badge = $("area-count-" + row.getAttribute("data-area"));
      if (!badge) return;
      var total = 0, critical = false;
      Array.prototype.forEach.call(row.querySelectorAll(".fl-badge"), function (b) {
        if (b.hidden || b.closest("[hidden]") !== null && b.closest("[hidden]") !== row) return;
        if (b.classList.contains("is-critical")) critical = true;
        else total += parseInt(b.textContent, 10) || 0;
      });
      var text = total ? String(total) : "";
      if (badge.textContent !== text) badge.textContent = text;
      if (badge.hidden !== !total) badge.hidden = !total;
      if (badge.classList.contains("is-critical") !== (critical && !!total)) badge.classList.toggle("is-critical", critical && !!total);
    });
  }

  function hideTabs() {
    Object.keys(TAB_PANELS).forEach(function (key) {
      var tab = $("tab-" + key);
      var panel = $(TAB_PANELS[key]);
      if (tab) tab.hidden = !tabAllowed(key);
      if (panel && !tabAllowed(key)) panel.hidden = true;
    });
    Array.prototype.forEach.call(document.querySelectorAll(".admin-tool-row"), function (row) {
      var area = $("area-tab-" + row.getAttribute("data-area"));
      if (area) area.hidden = !firstAllowedTab(row.getAttribute("data-area"));
    });
  }

  function activateTab(hash) {
    var name = toolOfHash(hash);
    if (!name || !tabAllowed(name)) name = defaultTab();
    if (!name) return;
    if (/^area-/.test(hash || "") && window.history && history.replaceState) history.replaceState(null, "", "#" + name);
    showNav(name);
    if (hash && !TAB_PANELS[hash] && toolOfHash(hash) === name && $(hash)) reveal(hash);
    Object.keys(TAB_PANELS).forEach(function (key) {
      var panel = $(TAB_PANELS[key]);
      if (panel) panel.hidden = key !== name;
      var tab = $("tab-" + key);
      if (tab) tab.setAttribute("aria-selected", key === name ? "true" : "false");
    });
    if (name === "road" && !roadStarted) {
      roadStarted = true;
      startRoad();
    }
    if (name === "quests") {
      if (window.startQuestSubmissions) window.startQuestSubmissions();
    }
    if (name === "events") {
      if (window.startAdminEvents) window.startAdminEvents();
    }
    if (name === "settings") {
      if (window.startAdminSettings) window.startAdminSettings();
    }
    if (name === "notices") {
      if (window.startAdminNotices) window.startAdminNotices();
    }
    if (name === "content") {
      if (window.startAdminContent) window.startAdminContent();
    }
    if (name === "balance") {
      if (window.startAdminBalance) window.startAdminBalance();
    }
    if (name === "flags") {
      if (window.startAdminFlags) window.startAdminFlags();
    }
    if (name === "sets") {
      if (window.startAdminSets) window.startAdminSets();
    }
    if (name === "reports") {
      if (window.startAdminReports) window.startAdminReports();
    }
    if (name === "streamers") {
      if (window.startAdminStreamers) window.startAdminStreamers();
    }
    if (name === "bounties") {
      if (window.startAdminBounties) window.startAdminBounties();
    }
    if (name === "diagnostics") {
      if (window.startAdminDiag) window.startAdminDiag();
    }
    if (name === "permissions") {
      if (window.startAdminPermissions) window.startAdminPermissions();
    }
    if (name === "users") {
      if (!usersWired) {
        usersWired = true;
        wireUsers();
      }
      var wanted = hashParam("q");
      if (wanted !== null && wanted !== users.query) {
        users.query = wanted;
        users.page = 0;
        $("user-search").value = wanted;
      }
      loadUsers().catch(usersFail);
    }
    if (name === "audit") {
      if (!auditWired) {
        auditWired = true;
        wireAudit();
      }
      loadAuditPage().catch(auditFail);
    }
    if (name === "server") {
      if (!serverWired) {
        serverWired = true;
        wireServer();
      }
      loadServers().catch(serverFail);
      loadAudit().catch(serverFail);
    }
  }

  function wireTabs() {
    $("admin-nav").addEventListener("click", function (event) {
      var link = event.target.closest(".admin-areas .tab, .admin-tool");
      if (!link) return;
      event.preventDefault();
      var tool = toolOfHash(link.getAttribute("href").slice(1));
      if (tool) window.location.hash = tool; // an area opens its last used tool
    });
    window.addEventListener("hashchange", function () {
      activateTab(hashName());
    });
    if (window.MutationObserver) {
      new MutationObserver(areaBadges).observe($("admin-nav"), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
    }
  }

  /* ---------- users ---------- */

  var users = { page: 0, size: 25, query: "", match: "all", open: null, notice: null, roles: null, byId: {} };

  function usersAlert(text) {
    var box = $("users-alert");
    box.textContent = text || "";
    box.hidden = !text;
  }

  function usersFail(error) {
    if (error.message === "signin") usersAlert("Your sign-in has expired. Sign in again on the home page.");
    else if (error.message === "forbidden") usersAlert("This account is not an admin.");
    else usersAlert(error.message || "The user list could not be loaded.");
  }

  function stamp(value) {
    if (!value) return "never";
    if (HAS_TIME) return HvTime.text(value, { time: false }) || "never";
    return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  function roleBadge(role) {
    var extra = role === "ROLE_ADMIN" ? " role-admin" : role === "ROLE_MODERATOR" ? " role-mod" : role === "ROLE_HELPER" ? " role-helper" : role === "ROLE_TESTER" ? " role-tester" : role === "ROLE_PLAYTESTER" ? " role-playtester" : "";
    return el("span", "role-badge" + extra, role.replace("ROLE_", ""));
  }

  // Patch channel: which client patch the Mezeporta launcher gives the account (POST /api/admin/patch-channel).
  // The API says "stable" or "pre:<slot>" ("pre" from an older API means the default slot, mods). A select offers
  // Stable, each published slot and, when the account sits on a slot that is not out, that slot too.
  // An API without the field gets no patch channel section.
  function patchSlotOf(channel) {
    if (channel === "pre") return "mods";
    var m = /^pre:([a-z0-9][a-z0-9-]*)$/.exec(String(channel || ""));
    return m ? m[1] : null;
  }

  function patchChannelBlock(user) {
    var slot = patchSlotOf(user.patchChannel);
    if (user.patchChannel !== "stable" && slot === null) return null;
    var current = slot === null ? "stable" : "pre:" + slot;
    var box = el("div", "user-patch");
    box.appendChild(slot !== null ? el("span", "role-badge role-pre", "pre: " + slot) : el("span", "admin-desc", "stable"));
    if (!can("patches", "act")) return box;
    var select = el("select", "patch-channel-select");
    select.setAttribute("aria-label", "Patch channel of " + user.username);
    var published = (users.slots || []).map(function (s) { return s.slot; });
    function option(value, text) {
      var o = el("option", "", text);
      o.value = value;
      select.appendChild(o);
    }
    option("stable", "Stable");
    (users.slots || []).forEach(function (s) {
      option("pre:" + s.slot, s.slot + (s.version ? " (" + s.version + ")" : ""));
    });
    if (slot !== null && published.indexOf(slot) === -1) option(current, slot + " (not out)");
    select.value = current;
    box.appendChild(select);
    var button = el("button", "ghost-btn small live-action", "Set");
    button.type = "button";
    button.setAttribute("data-confirm", "Click again to set");
    button.addEventListener("click", function () {
      button.disabled = true;
      request("/api/admin/patch-channel", {
        method: "POST",
        body: JSON.stringify({ username: user.username, channel: select.value })
      }).then(function (data) {
        note(user, (data && data.message) || "Saved.");
        return loadUsers();
      }).catch(function (error) {
        button.disabled = false;
        actionFail(user, error);
      });
    });
    box.appendChild(button);
    return box;
  }

  // "Pre-release slots" panel (GET /api/admin/patch-slots): each published slot with its version, publish time,
  // release id, notes and the accounts on it, then accounts on a slot that is not out (they get stable).
  // `data` null: the API has no such endpoint (older API), so the panel stays hidden.
  function userNames(list) {
    return (list || []).map(function (u) { return u.username; }).join(", ") || "nobody";
  }

  // "Who can use this" of a private slot. The API sends privateLists to the owner only: [{slot, published, members:
  // [{id, username, addedBy, addedAt}]}]. Being on the list is the only way in, also for admins.
  var privateSaid = null; // {slot, text, bad}: the last answer, shown again after the panel is redrawn

  function changePrivate(slot, username, remove, button) {
    button.disabled = true;
    return request("/api/admin/prerelease-access" + (remove ? "/remove" : ""), {
      method: "POST", body: JSON.stringify({ slot: slot, username: username })
    }).then(function (data) {
      privateSaid = { slot: slot, text: (data && data.message) || "Saved." };
      return loadUsers();
    }).catch(function (error) {
      button.disabled = false;
      privateSaid = { slot: slot, text: (error && error.message) || "Could not save. Try again in a moment.", bad: true };
      showPrivateSaid();
    });
  }

  function showPrivateSaid() {
    document.querySelectorAll("#patch-slots-body .patch-private").forEach(function (box) {
      var line = box.querySelector(".patch-private-note");
      var mine = privateSaid && privateSaid.slot === box.getAttribute("data-slot");
      line.textContent = mine ? privateSaid.text : "";
      line.className = "patch-private-note " + (mine && privateSaid.bad ? "form-alert" : "note-text");
      line.hidden = !mine;
    });
  }

  function privateList(entry) {
    var box = el("div", "patch-private");
    box.setAttribute("data-slot", entry.slot);
    box.appendChild(el("h3", "patch-slot-sub", "Who can use this"));
    var members = entry.members || [];
    box.appendChild(el("p", "note-text", members.length
      ? "Only these accounts can download and play this patch. Testers and other staff, admins too, do not see it at all."
      : "Nobody yet. Add your own account too: being an admin is not enough."));
    var list = el("ul", "patch-private-list");
    members.forEach(function (m) {
      var row = el("li");
      var who = el("span", "patch-private-who");
      who.appendChild(el("b", "", m.username));
      who.appendChild(el("span", "admin-desc", "added " + since(m.addedAt) + (m.addedBy ? " by " + m.addedBy : "")));
      row.appendChild(who);
      var remove = el("button", "ghost-btn small live-action", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove " + m.username);
      remove.setAttribute("data-confirm", "Click again to remove");
      remove.addEventListener("click", function () { changePrivate(entry.slot, m.username, true, remove); });
      row.appendChild(remove);
      list.appendChild(row);
    });
    if (members.length) box.appendChild(list);
    var form = el("form", "patch-private-add");
    var label = el("label", "", "Account name");
    var input = el("input");
    input.type = "text";
    input.name = "username";
    input.required = true;
    input.autocomplete = "off";
    input.setAttribute("autocapitalize", "none");
    input.spellcheck = false;
    label.appendChild(input);
    form.appendChild(label);
    var add = el("button", "btn btn-primary btn-small", "Add");
    add.type = "submit";
    form.appendChild(add);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var name = input.value.trim();
      if (name) changePrivate(entry.slot, name, false, add);
    });
    box.appendChild(form);
    box.appendChild(el("p", "admin-desc", "Exactly as they log in, capitals included. Someone you remove gets the stable patch at their next launcher login."));
    var line = el("p", "patch-private-note note-text");
    line.setAttribute("role", "status");
    line.hidden = true;
    box.appendChild(line);
    return box;
  }

  function renderPatchSlots(data) {
    var panel = $("patch-slots-panel");
    var body = $("patch-slots-body");
    if (!panel || !body) return;
    clear(body);
    panel.hidden = !data;
    if (!data) return;
    if (data.slotsAvailable === false) {
      body.appendChild(el("p", "form-alert", "Could not load the pre-releases from the game server."));
      return;
    }
    var slots = data.slots || [];
    var lists = data.privateLists || [];
    if (!slots.length) body.appendChild(el("p", "note-text", "No pre-release is out right now."));
    slots.forEach(function (s) {
      var box = el("div", "patch-slot");
      var head = el("p", "patch-slot-head");
      head.appendChild(el("b", "", s.slot));
      head.appendChild(document.createTextNode(" " + (s.version || "version unknown") + " "));
      if (s.private === true) head.appendChild(el("span", "role-badge role-pre", "Private test"));
      box.appendChild(head);
      var meta = [];
      if (s.published) meta.push("published " + since(s.published));
      if (s.release) meta.push("release " + s.release);
      if (meta.length) box.appendChild(el("p", "admin-desc", meta.join(" · ")));
      if (s.notes && s.notes.length) {
        var list = el("ul", "patch-slot-notes");
        s.notes.forEach(function (n) { list.appendChild(el("li", "", n)); });
        box.appendChild(list);
      }
      box.appendChild(el("p", "admin-desc", "On it: " + userNames(s.users)));
      lists.filter(function (l) { return l.slot === s.slot; }).forEach(function (l) { box.appendChild(privateList(l)); });
      body.appendChild(box);
    });
    // A private slot with nothing in it: its list can be made ready before the patch is out.
    lists.filter(function (l) { return !l.published; }).forEach(function (l) {
      var box = el("div", "patch-slot");
      var head = el("p", "patch-slot-head");
      head.appendChild(el("b", "", l.slot));
      head.appendChild(document.createTextNode(" not out right now "));
      head.appendChild(el("span", "role-badge role-pre", "Private test"));
      box.appendChild(head);
      box.appendChild(privateList(l));
      body.appendChild(box);
    });
    showPrivateSaid();
    var lost = data.unpublished || [];
    if (lost.length) {
      body.appendChild(el("h3", "patch-slot-sub", "On a slot that is not out (they get stable)"));
      lost.forEach(function (s) {
        var box = el("div", "patch-slot");
        var head = el("p", "patch-slot-head");
        head.appendChild(el("b", "", s.slot));
        head.appendChild(document.createTextNode(": " + userNames(s.users)));
        box.appendChild(head);
        body.appendChild(box);
      });
    }
  }

  function chatToggle(user, field) {
    var on = !!user[field];
    var button = el("button", "ghost-btn small live-action" + (on ? " is-on" : ""), field);
    button.type = "button";
    button.setAttribute("data-confirm", "Click again: " + field + " " + (on ? "off" : "on"));
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.title = field + " is " + (on ? "on" : "off") + " for " + user.username;
    if (!can("users", "act")) { button.disabled = true; return button; }
    button.addEventListener("click", function () {
      button.disabled = true;
      var body = {};
      body[field] = !on;
      request("/api/admin/users/" + user.id + "/flags", { method: "POST", body: JSON.stringify(body) })
        .then(function (data) {
          note(user, (data && data.message) || "Saved.");
          return loadUsers();
        }).catch(function (error) {
          button.disabled = false;
          actionFail(user, error);
        });
    });
    return button;
  }


  // A character chip: links to the hunter page; deleted and never-played slots are shown but not linked.
  // With patch tracking the chip also shows the client patch it last logged in with (js/admin-patches.js).
  function userCharacter(character, query, tracking) {
    var label = character.name || ("Character " + character.id);
    var bits = [];
    if (character.hr) bits.push(window.HvHr && HvHr.label(character.hr) || "HR " + character.hr);
    if (character.gr) bits.push("GR " + character.gr);
    if (character.weapon) bits.push(character.weapon);
    var patch = window.AdminPatches ? window.AdminPatches.chipLabel(character, tracking, users.patchCurrent) : "";
    if (patch) bits.push(patch);
    var chip;
    if (character.deleted || character.isNew) {
      chip = el("span", "char-chip is-off");
      chip.appendChild(el("span", "char-chip-name", label));
      chip.appendChild(el("span", "char-chip-tag", character.deleted ? "deleted" : "unplayed"));
    } else {
      chip = el("a", "char-chip");
      chip.href = "/hunters.html?id=" + encodeURIComponent(character.id);
      chip.target = "_blank";
      chip.rel = "noopener";
      chip.appendChild(el("span", "char-chip-name", label));
    }
    if (bits.length) chip.appendChild(el("span", "char-chip-meta", bits.join(" · ")));
    chip.title = label + " (id " + character.id + ")" + (character.lastLogin ? ", last played " + stamp(character.lastLogin) : "")
      + (patch ? ", client " + patch + (character.clientPatchSeenAt ? " at " + stamp(character.clientPatchSeenAt) : "") : "");
    if (query && label.toLowerCase().indexOf(query.toLowerCase()) !== -1) chip.className += " is-match";
    return chip;
  }

  // ---- the drawer under a row (Manage) ----
  // Roles come from GET /api/admin/roles/available (the fixed list below when the API has none) and are saved
  // with one PUT /api/admin/roles/users/{id}; an older API answers 404/405 and the old POST /api/admin/roles
  // is sent once per changed role instead.
  var FALLBACK_ROLES = [
    { role: "ROLE_USER", editable: false }, { role: "ROLE_HELPER", editable: true }, { role: "ROLE_MODERATOR", editable: true },
    { role: "ROLE_ADMIN", editable: true }, { role: "ROLE_TESTER", editable: true }, { role: "ROLE_PLAYTESTER", editable: true }
  ];
  var STAFF_ROLES = { ROLE_ADMIN: "admin", ROLE_MODERATOR: "moderator", ROLE_HELPER: "helper" };
  var ROLE_HINTS = {
    ROLE_USER: "Every account has this role.",
    ROLE_ADMIN: "Full access, including roles. Nobody can remove their own admin role.",
    ROLE_MODERATOR: "Staff: access follows the Permissions tab.",
    ROLE_HELPER: "Helper: staff with the narrowest default access (see the Permissions tab).",
    ROLE_TESTER: "Custom quest and road tester: can load and try custom content before it is published.",
    ROLE_PLAYTESTER: "Playtester: may choose a pre-release client patch (players also join on their account page)."
  };

  // Role changes are for admins only (the API keeps them admin only, whatever the Permissions tab says, so nobody
  // can raise their own role); other staff see the roles read only.
  function canEditRoles() { return !window.hvStaff || window.hvStaff.admin; }

  function loadRoleList() {
    if (!canEditRoles()) return Promise.resolve(null);
    if (users.roles) return Promise.resolve(users.roles);
    return request("/api/admin/roles/available").then(function (data) {
      var list = data && Array.isArray(data.roles) ? data.roles.filter(function (r) { return r && typeof r.role === "string"; }) : [];
      return list.length ? list : FALLBACK_ROLES;
    }).catch(function () { return FALLBACK_ROLES; }).then(function (list) {
      users.roles = list;
      return list;
    });
  }

  // The message line of the open drawer; it survives the list reload that follows an action.
  function note(user, text, bad) {
    users.notice = text ? { id: user.id, text: text, bad: !!bad } : null;
    paintNote();
  }

  function paintNote() {
    var box = document.querySelector("#user-rows .user-note");
    if (!box) return;
    var n = users.notice && users.notice.id === users.open ? users.notice : null;
    box.textContent = n ? n.text : "";
    box.hidden = !n;
    box.classList.toggle("is-bad", !!(n && n.bad));
  }

  function actionFail(user, error) {
    if (error.message === "signin" || error.message === "forbidden") usersFail(error);
    else note(user, error.message || "That did not work.", true);
  }

  function section(title) {
    var box = el("div", "user-sec");
    box.appendChild(el("h4", "user-sec-title", title));
    return box;
  }

  function roleLabel(role) {
    var s = role.replace("ROLE_", "").toLowerCase();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function rolesSection(user) {
    var sec = section("Roles");
    if (!canEditRoles()) {
      var view = el("div", "role-cell");
      if (!user.roles.length) view.appendChild(el("span", "role-badge", "none"));
      else user.roles.forEach(function (role) { view.appendChild(roleBadge(role)); });
      sec.appendChild(view);
      sec.appendChild(el("p", "admin-desc", "Only admins change roles."));
      return sec;
    }
    var list = (users.roles || FALLBACK_ROLES).slice();
    var listed = list.map(function (r) { return r.role; });
    user.roles.forEach(function (role) { if (listed.indexOf(role) === -1) list.push({ role: role, editable: false }); });
    var self = !!(currentName && user.username === currentName);
    var boxes = [];
    var grid = el("div", "role-checks");
    list.forEach(function (item) {
      var had = user.roles.indexOf(item.role) !== -1;
      var label = el("label", "role-check");
      var input = el("input");
      input.type = "checkbox";
      input.value = item.role;
      input.checked = had || item.role === "ROLE_USER";
      var hint = ROLE_HINTS[item.role] || (item.editable ? "" : "Not changed here.");
      if (!item.editable) {
        input.disabled = true;
        hint = item.role === "ROLE_USER" ? "Every account." : hint;
      } else if (item.role === "ROLE_ADMIN" && had && self) {
        input.disabled = true;
        label.title = "You can't remove your own admin role.";
      }
      label.appendChild(input);
      var text = el("span", "role-check-text");
      text.appendChild(el("b", "", roleLabel(item.role)));
      if (hint) text.appendChild(el("span", "role-hint", hint));
      label.appendChild(text);
      if (!label.title && hint) label.title = hint;
      grid.appendChild(label);
      boxes.push({ role: item.role, editable: !!item.editable, had: had, input: input });
    });
    sec.appendChild(grid);

    var actions = el("div", "role-actions");
    var save = el("button", "btn btn-primary btn-small live-action", "Save");
    save.type = "button";
    save.disabled = true;
    var reset = el("button", "ghost-btn small", "Reset");
    reset.type = "button";
    var warn = el("span", "admin-desc role-warn");
    actions.appendChild(save);
    actions.appendChild(reset);
    actions.appendChild(warn);
    sec.appendChild(actions);

    var armed = null;
    function changed() { return boxes.some(function (b) { return b.editable && !b.input.disabled && b.input.checked !== b.had; }); }
    function removedStaff() {
      return boxes.filter(function (b) { return b.had && !b.input.checked && STAFF_ROLES[b.role]; }).map(function (b) { return STAFF_ROLES[b.role]; });
    }
    function disarm() {
      if (armed) clearTimeout(armed);
      armed = null;
      save.textContent = "Save";
      save.classList.remove("is-armed");
      warn.textContent = "";
    }
    function syncSave() { disarm(); save.disabled = !changed(); }
    boxes.forEach(function (b) { b.input.addEventListener("change", syncSave); });
    reset.addEventListener("click", function () {
      boxes.forEach(function (b) { if (!b.input.disabled) b.input.checked = b.had; });
      syncSave();
    });

    function legacy() {
      var chain = Promise.resolve();
      boxes.forEach(function (b) {
        if (!b.editable || b.input.disabled || b.input.checked === b.had) return;
        chain = chain.then(function () {
          return request("/api/admin/roles", { method: "POST", body: JSON.stringify({ username: user.username, role: b.role, grant: b.input.checked }) });
        });
      });
      return chain.then(function () { return { message: "Roles saved." }; }, function (error) {
        return loadUsers().then(function () { throw error; }, function () { throw error; });
      });
    }

    save.addEventListener("click", function () {
      if (save.disabled) return;
      var gone = removedStaff();
      if (gone.length && !armed) {
        save.textContent = "Confirm save";
        save.classList.add("is-armed");
        warn.textContent = "Confirm: remove " + gone.join(", ") + " from " + user.username;
        armed = setTimeout(disarm, 5000);
        return;
      }
      if (armed) clearTimeout(armed);
      armed = null;
      save.disabled = true;
      reset.disabled = true;
      var wanted = boxes.filter(function (b) { return b.editable && b.input.checked; }).map(function (b) { return b.role; });
      request("/api/admin/roles/users/" + user.id, { method: "PUT", body: JSON.stringify({ roles: wanted }) })
        .catch(function (error) {
          if (error.status === 404 || error.status === 405) return legacy();
          throw error;
        }).then(function (data) {
          note(user, (data && data.message) || "Roles saved.");
          return loadUsers();
        }).catch(function (error) {
          actionFail(user, error);
          var live = document.querySelector("#user-rows .user-drawer .role-actions .btn");
          if (live) {
            live.disabled = false;
            var rs = live.parentNode.querySelector(".ghost-btn");
            if (rs) rs.disabled = false;
          }
        });
    });
    return sec;
  }

  function discordSection(user) {
    var sec = section("Discord");
    var view = el("div", "discord-view");
    if (user.discordId) {
      if (user.discordName || user.discordUsername) view.appendChild(el("span", "discord-name", user.discordName || "@" + user.discordUsername));
      view.appendChild(el("code", "discord-id", user.discordId));
    } else {
      view.appendChild(el("span", "admin-desc", "not linked"));
    }
    var edit = el("button", "ghost-btn small", user.discordId ? "Change" : "Link");
    edit.type = "button";
    view.appendChild(edit);
    if (user.discordId) {
      var unlink = el("button", "ghost-btn small live-action", "Unlink");
      unlink.type = "button";
      var armed = null;
      unlink.addEventListener("click", function () {
        if (!armed) {
          unlink.textContent = "Confirm unlink";
          unlink.classList.add("is-armed");
          armed = setTimeout(function () { armed = null; unlink.textContent = "Unlink"; unlink.classList.remove("is-armed"); }, 5000);
          return;
        }
        clearTimeout(armed);
        unlink.disabled = true;
        saveDiscord(user, "", unlink);
      });
      view.appendChild(unlink);
    }
    var form = el("form", "discord-form");
    form.hidden = true;
    var input = el("input");
    input.type = "text";
    input.inputMode = "numeric";
    input.placeholder = "Discord user id";
    input.value = user.discordId || "";
    input.setAttribute("aria-label", "Discord user id for " + user.username);
    var save = el("button", "btn btn-primary btn-small live-action", "Save");
    save.type = "submit";
    var cancel = el("button", "ghost-btn small", "Cancel");
    cancel.type = "button";
    form.appendChild(input);
    form.appendChild(save);
    form.appendChild(cancel);
    edit.addEventListener("click", function () {
      view.hidden = true;
      form.hidden = false;
      input.focus();
      input.select();
    });
    cancel.addEventListener("click", function () {
      form.hidden = true;
      view.hidden = false;
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var value = input.value.trim();
      if (value && !/^\d{17,20}$/.test(value)) {
        note(user, "A Discord user id is 17 to 20 digits (Developer Mode on, right-click the user, Copy User ID).", true);
        return;
      }
      save.disabled = true;
      saveDiscord(user, value, save);
    });
    sec.appendChild(view);
    sec.appendChild(form);
    sec.appendChild(el("p", "admin-desc", "Link sets the Discord user id by hand, the same link /link makes; the Hunter role follows within 30 minutes."));
    return sec;
  }

  function saveDiscord(user, value, button) {
    request("/api/admin/users/" + user.id + "/discord", { method: "POST", body: JSON.stringify({ discordId: value }) })
      .then(function (data) {
        note(user, (data && data.message) || "Saved.");
        return loadUsers();
      }).catch(function (error) {
        button.disabled = false;
        actionFail(user, error);
      });
  }

  function buildDrawer(user) {
    var tr = el("tr", "user-drawer");
    var td = el("td");
    td.colSpan = USER_COLS;
    var body = el("div", "user-drawer-body");
    var head = el("div", "user-drawer-head");
    head.appendChild(el("h3", "user-drawer-title", "Manage " + user.username));
    var close = el("button", "ghost-btn small", "Close");
    close.type = "button";
    close.addEventListener("click", function () { closeDrawer(true); });
    head.appendChild(close);
    body.appendChild(head);
    var msg = el("p", "user-note");
    msg.setAttribute("role", "status");
    msg.hidden = true;
    body.appendChild(msg);
    var grid = el("div", "user-grid");
    grid.appendChild(rolesSection(user));
    if (can("users", "act")) grid.appendChild(discordSection(user));
    var chat = section("Chat");
    var flags = el("div", "admin-flags");
    flags.appendChild(chatToggle(user, "op"));
    flags.appendChild(chatToggle(user, "timer"));
    chat.appendChild(flags);
    chat.appendChild(el("p", "admin-desc", "op: in-game chat commands. timer: quest timer."));
    grid.appendChild(chat);
    var patch = patchChannelBlock(user);
    if (patch) {
      var ps = section("Patch channel");
      ps.appendChild(patch);
      ps.appendChild(el("p", "admin-desc", "Which client patch the launcher gives this account. A slot that is not out gives stable."));
      grid.appendChild(ps);
    }
    var chars = section("Characters (" + (user.characterList || []).length + ")");
    if ((user.characterList || []).length) {
      var chips = el("div", "char-chips");
      user.characterList.forEach(function (c) { chips.appendChild(userCharacter(c, users.query, users.patchTracking)); });
      chars.appendChild(chips);
    } else chars.appendChild(el("span", "admin-desc", "none"));
    grid.appendChild(chars);
    if (window.AdminDiag && can("diagnostics", "view")) {
      var lg = section("Logins");
      var logins = el("button", "ghost-btn small", "Logins");
      logins.type = "button";
      logins.title = "Recent logins of this account (land, patch, refusals, how each ended)";
      logins.addEventListener("click", function () { window.AdminDiag.showLogins(user); });
      lg.appendChild(logins);
      grid.appendChild(lg);
    }
    body.appendChild(grid);
    td.appendChild(body);
    tr.appendChild(td);
    return tr;
  }

  function userRowOf(id) { return document.querySelector('#user-rows tr.user-row[data-id="' + id + '"]'); }

  function closeDrawer(focus) {
    var drawer = document.querySelector("#user-rows .user-drawer");
    if (drawer) drawer.parentNode.removeChild(drawer);
    var row = document.querySelector("#user-rows .user-row.is-open");
    if (row) {
      row.classList.remove("is-open");
      var btn = row.querySelector(".user-manage");
      if (btn) {
        btn.setAttribute("aria-expanded", "false");
        if (focus) btn.focus();
      }
    }
    users.open = null;
  }

  function openDrawer(id) {
    closeDrawer(false);
    var user = users.byId && users.byId[id];
    var row = userRowOf(id);
    if (!user || !row) return;
    if (users.notice && users.notice.id !== id) users.notice = null;
    row.classList.add("is-open");
    row.querySelector(".user-manage").setAttribute("aria-expanded", "true");
    row.parentNode.insertBefore(buildDrawer(user), row.nextSibling);
    users.open = id;
    paintNote();
  }

  // ---- the rows ----

  function userCharacters(user) {
    var cell = el("td", "char-cell");
    var list = user.characterList || [];
    var count = Math.max(Number(user.characters) || 0, list.length);
    if (!count) {
      cell.appendChild(el("span", "admin-desc", "none"));
      return cell;
    }
    var q = (users.query || "").toLowerCase();
    var hits = function (c) { return !!q && (c.name || "").toLowerCase().indexOf(q) !== -1; };
    // Matching characters first, so a match is never hidden behind "more".
    var ordered = list.filter(hits).concat(list.filter(function (c) { return !hits(c); }));
    var shown = ordered.slice(0, 3);
    cell.appendChild(el("span", "char-count", String(count)));
    var wrap = el("div", "char-chips");
    shown.forEach(function (c) { wrap.appendChild(userCharacter(c, users.query, users.patchTracking)); });
    cell.appendChild(wrap);
    if (count > shown.length) cell.appendChild(el("span", "admin-desc char-rest", "+" + (count - shown.length) + " more in Manage"));
    return cell;
  }

  function copyText(text, button) {
    var done = function (ok) {
      button.textContent = ok ? "Copied" : "Press Ctrl+C";
      setTimeout(function () { button.textContent = "Copy id"; }, 1500);
    };
    var fallback = function () {
      var box = document.createElement("textarea");
      box.value = text;
      box.setAttribute("readonly", "");
      box.style.position = "fixed";
      box.style.opacity = "0";
      document.body.appendChild(box);
      box.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (error) { ok = false; }
      document.body.removeChild(box);
      done(ok);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    else fallback();
  }

  // Discord cell: the name with @username smaller, the id in the title and behind "Copy id"; the id itself shows
  // when the API gave no name (older API, or not fetched yet).
  function userDiscordCell(user) {
    var cell = el("td", "discord-cell");
    if (!user.discordId) {
      cell.appendChild(el("span", "admin-desc", "not linked"));
      return cell;
    }
    var q = (users.query || "").toLowerCase();
    var wide = users.match === "all" || users.match === "discord";
    var hit = function (t) { return !!(q && wide && t && String(t).toLowerCase().indexOf(q) !== -1); };
    var box = el("div", "discord-line");
    box.title = "Discord id " + user.discordId;
    var name = user.discordName, uname = user.discordUsername;
    var idEl = el("code", "discord-id", user.discordId);
    if (name || uname) {
      var main = el("span", "discord-name" + (hit(name || "@" + uname) || (!name && hit(uname)) ? " is-match" : ""), name || "@" + uname);
      box.appendChild(main);
      if (name && uname && uname !== name) box.appendChild(el("span", "discord-user" + (hit(uname) ? " is-match" : ""), "@" + uname));
      if (hit(user.discordId)) {
        idEl.className += " is-match";
        box.appendChild(idEl);
      }
    } else {
      if (hit(user.discordId)) idEl.className += " is-match";
      box.appendChild(idEl);
    }
    cell.appendChild(box);
    var copy = el("button", "ghost-btn small copy-id", "Copy id");
    copy.type = "button";
    copy.addEventListener("click", function () { copyText(user.discordId, copy); });
    cell.appendChild(copy);
    return cell;
  }

  function userStatusCell(user) {
    var cell = el("td", "status-cell");
    var slot = patchSlotOf(user.patchChannel);
    if (slot !== null) cell.appendChild(el("span", "role-badge role-pre", "pre: " + slot));
    if (user.op) cell.appendChild(el("span", "role-badge role-flag", "op"));
    if (user.timer) cell.appendChild(el("span", "role-badge role-flag", "timer"));
    if (!cell.firstChild) cell.appendChild(el("span", "admin-desc", "-"));
    return cell;
  }

  var USER_COLS = 8;

  function userRow(user) {
    var row = el("tr", "user-row");
    row.dataset.id = String(user.id);
    row.appendChild(el("td", "rank", String(user.id)));
    var name = el("td", "cell-name");
    name.appendChild(el("span", null, user.username));
    if (currentName && user.username === currentName) name.appendChild(el("span", "admin-desc", "you"));
    row.appendChild(name);
    row.appendChild(userDiscordCell(user));
    var rolesCell = el("td");
    var roles = el("div", "role-cell");
    if (!user.roles.length) roles.appendChild(el("span", "role-badge", "none"));
    else user.roles.forEach(function (role) { roles.appendChild(roleBadge(role)); });
    rolesCell.appendChild(roles);
    row.appendChild(rolesCell);
    row.appendChild(userCharacters(user));
    row.appendChild(timeCell(user.lastLogin, stamp(user.lastLogin), { time: false }));
    row.appendChild(userStatusCell(user));
    var manage = el("td", "manage-cell");
    var button = el("button", "ghost-btn small user-manage", "Manage");
    button.type = "button";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", "Manage " + user.username);
    button.addEventListener("click", function () {
      if (users.open === user.id) closeDrawer(false);
      else openDrawer(user.id);
    });
    manage.appendChild(button);
    row.appendChild(manage);
    return row;
  }

  function renderUsers(data) {
    var body = $("user-rows");
    var keep = users.open;
    users.open = null;
    clear(body);
    $("users-summary").textContent = num(data.summary.accounts) + " accounts · " + data.summary.admins + " admins · "
      + data.summary.moderators + " moderators · " + num(data.summary.linked) + " Discord links";
    $("count-users").textContent = "(" + num(data.summary.accounts) + ")";
    $("users-page").textContent = num(data.total) + (data.total === 1 ? " match" : " matches")
      + " · page " + (data.page + 1) + " of " + Math.max(1, Math.ceil(data.total / data.size));
    $("users-prev").disabled = data.page <= 0;
    $("users-next").disabled = (data.page + 1) * data.size >= data.total;
    users.patchTracking = data.patchTracking;
    users.byId = {};
    if (!data.users.length) {
      var empty = el("tr");
      var cell = el("td", "empty-cell", users.match === "character" ? "No character matches that search."
        : users.match === "account" ? "No account matches that search."
        : users.match === "discord" ? "No Discord name or id matches that search."
        : "No account, character or Discord name or id matches that search.");
      cell.colSpan = USER_COLS;
      empty.appendChild(cell);
      body.appendChild(empty);
      return;
    }
    data.users.forEach(function (user) {
      users.byId[user.id] = user;
      body.appendChild(userRow(user));
    });
    if (keep !== null && users.byId[keep]) openDrawer(keep);
  }

  // The client patch summary line (current / older / unknown), from the API's counts and the site's version file.
  function renderPatches(data) {
    var line = $("users-patches");
    if (!line || !window.AdminPatches) return;
    window.AdminPatches.loadCurrent().then(function (current) {
      line.textContent = window.AdminPatches.summaryText(data, current);
      line.title = window.AdminPatches.breakdown(data);
      line.hidden = false;
    });
  }

  function loadUsers() {
    // The pre-release slots first (the select in the drawer needs them); an older API answers 404: no slots, no panel.
    var slotsRead = can("patches", "view") ? request("/api/admin/patch-slots").catch(function () { return null; }) : Promise.resolve(null);
    var asked = Promise.all([slotsRead, loadRoleList()]).then(function (got) {
      var slotData = got[0];
      users.slots = slotData && slotData.slotsAvailable !== false ? (slotData.slots || []) : [];
      renderPatchSlots(slotData);
      return request("/api/admin/users?query=" + encodeURIComponent(users.query) + "&match=" + users.match
        + "&page=" + users.page + "&size=" + users.size);
    }).then(function (data) {
      // The current patch version first (read once), so chips can mark pre-release versions.
      var current = window.AdminPatches ? window.AdminPatches.loadCurrent() : Promise.resolve(null);
      return current.then(function (value) {
        users.patchCurrent = value;
        renderUsers(data);
        renderPatches(data);
      });
    });
    // The search box shows a spinner while the user list loads (js/loading.js).
    if (window.HvLoading && $("user-search")) HvLoading.search($("user-search"), asked);
    return asked;
  }

  function wireUsers() {
    $("users-prev").addEventListener("click", function () {
      if (users.page > 0) {
        users.page -= 1;
        loadUsers().catch(usersFail);
      }
    });
    $("users-next").addEventListener("click", function () {
      users.page += 1;
      loadUsers().catch(usersFail);
    });
    $("user-match").addEventListener("change", function () {
      users.match = $("user-match").value;
      users.page = 0;
      if (users.query) loadUsers().catch(usersFail);
    });
    var timer = null;
    $("user-search").addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        users.query = $("user-search").value.trim();
        users.page = 0;
        loadUsers().catch(usersFail);
      }, 250);
    });
    // Manage: a click on the row (not on a link or control inside it) opens the drawer; Esc closes it.
    $("user-rows").addEventListener("click", function (event) {
      var row = event.target.closest("tr.user-row");
      if (!row || event.target.closest("a, button, input, select, textarea, summary, label")) return;
      var id = Number(row.dataset.id);
      if (users.open === id) closeDrawer(false);
      else openDrawer(id);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && users.open !== null) closeDrawer(true);
    });
  }

  /* ---------- servers ---------- */

  function serverAlert(text, ok) {
    var alert = $("server-alert");
    var good = $("server-ok");
    alert.textContent = ok ? "" : (text || "");
    alert.hidden = ok || !text;
    good.textContent = ok ? (text || "") : "";
    good.hidden = !ok;
  }

  function serverFail(error) {
    if (error.message === "signin") serverAlert("Your sign-in has expired. Sign in again on the home page.");
    else if (error.message === "forbidden") serverAlert("Only admins and moderators can use the server tools.");
    else serverAlert(error.message || "The server tools could not be reached.");
  }

  function since(iso) {
    if (!iso) return "";
    if (HAS_TIME) return HvTime.text(iso, { year: "auto" }) || "";
    return new Date(iso).toLocaleString(undefined, {
      day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC"
    }) + " UTC";
  }

  // "active (running)" from systemd -> "Running"; anything else stays as systemd wrote it.
  function stateText(service) {
    if (!service.available) return "not set up";
    var state = String(service.state || "unknown");
    if (state.indexOf("active") === 0) return "Running";
    return state.charAt(0).toUpperCase() + state.slice(1);
  }

  function serviceCard(service) {
    var card = el("div", "ops-card");
    var head = el("div", "ops-card-head");
    head.appendChild(el("span", "ops-name", service.label));
    var state = el("span", "ops-state" + (service.available && service.state.indexOf("active") === 0 ? " is-up" : " is-down"),
      stateText(service));
    head.appendChild(state);
    card.appendChild(head);
    var facts = [];
    if (service.since) facts.push("up since " + since(service.since));
    if (service.restarts !== null && service.restarts !== undefined) facts.push(service.restarts + " restarts");
    if (service.players !== null && service.players !== undefined) facts.push(service.players + " players");
    if (facts.length) card.appendChild(el("p", "note-text", facts.join(" · ")));
    (service.notes || []).slice(0, 3).forEach(function (note) {
      card.appendChild(el("p", "note-text", note));
    });
    var actions = el("div", "ops-card-actions");
    ["logs", "errors"].forEach(function (kind) {
      var button = el("button", "ghost-btn small", kind === "logs" ? "Logs" : "Errors");
      button.type = "button";
      button.addEventListener("click", function () {
        ops.service = service.service;
        ops.errors = kind === "errors";
        loadLog().catch(serverFail);
      });
      actions.appendChild(button);
    });
    var restart = el("button", "ghost-btn small ops-restart live-action", "Restart");
    restart.type = "button";
    restart.disabled = !service.available;
    restart.addEventListener("click", function () {
      if (restart.getAttribute("data-armed") !== "1") {
        restart.setAttribute("data-armed", "1");
        restart.textContent = "Click again to restart " + service.label;
        setTimeout(function () {
          restart.removeAttribute("data-armed");
          restart.textContent = "Restart";
        }, 5000);
        return;
      }
      restart.disabled = true;
      serverAlert("");
      request("/api/admin/ops/services/" + service.service + "/restart", { method: "POST" })
        .then(function (data) {
          serverAlert(((data && data.message) || "restart=ok") + " (they come back by themselves).", true);
          return loadServers();
        })
        .catch(function (error) {
          restart.disabled = false;
          serverAlert(error.message || "The restart failed.");
        });
    });
    if (can("server", "act")) actions.appendChild(restart);
    card.appendChild(actions);
    return card;
  }

  function renderServers(list) {
    var body = $("server-services");
    clear(body);
    var up = list.filter(function (s) { return s.available && s.state.indexOf("active") === 0; }).length;
    $("server-note").textContent = up + " of " + list.length + " running";
    list.forEach(function (service) { body.appendChild(serviceCard(service)); });
  }

  function loadServers() {
    return request("/api/admin/ops/services").then(renderServers);
  }

  function renderLog(data) {
    var box = $("ops-log");
    box.textContent = (data.lines && data.lines.length) ? data.lines.join("\n") : "(nothing)";
    $("ops-log-title").textContent = (data.service || ops.service) + (ops.errors ? " errors" : " log") + ", newest last";
  }

  function loadLog() {
    $("ops-log").textContent = "Loading";
    var path = "/api/admin/ops/services/" + ops.service + "/logs?lines=200"
      + (ops.errors ? "&errors=true" : "");
    return request(path).then(renderLog).catch(function (error) {
      $("ops-log").textContent = ["Could not load the log: " + (error.message || error)].join("");
      throw error;
    });
  }

  function renderAudit(list) {
    var body = $("ops-audit");
    clear(body);
    if (!list.length) {
      var empty = el("tr");
      var cell = el("td", "empty-cell", "No actions recorded yet.");
      cell.colSpan = 5;
      empty.appendChild(cell);
      body.appendChild(empty);
      return;
    }
    list.forEach(function (entry) {
      var row = el("tr");
      row.appendChild(timeCell(entry.at, since(entry.at), { year: "auto" }));
      row.appendChild(el("td", null, entry.account || "-"));
      row.appendChild(el("td", null, entry.action || "-"));
      row.appendChild(el("td", null, entry.target || "-"));
      row.appendChild(el("td", null, entry.result || "-"));
      body.appendChild(row);
    });
  }

  function loadAudit() {
    return request("/api/admin/ops/audit?max=20").then(renderAudit);
  }


  /* ---------- audit log ---------- */

  function auditFail(error) {
    var box = $("audit-alert");
    box.textContent = error && error.message === "forbidden"
      ? "Only admins can read the audit log."
      : "Could not load the audit log: " + ((error && error.message) || error);
    box.hidden = false;
  }

  function auditMatches(entry) {
    if (audit.action && entry.action !== audit.action) return false;
    if (audit.account && entry.account !== audit.account) return false;
    if (!audit.query) return true;
    var haystack = [entry.account, entry.action, entry.target, entry.result].join(" ").toLowerCase();
    return haystack.indexOf(audit.query) !== -1;
  }

  function fillFilter(select, values, current, allLabel) {
    clear(select);
    var all = el("option", null, allLabel);
    all.value = "";
    select.appendChild(all);
    values.forEach(function (value) {
      var option = el("option", null, value);
      option.value = value;
      select.appendChild(option);
    });
    select.value = values.indexOf(current) === -1 ? "" : current;
  }

  function auditTable(entries) {
    var wrap = el("div", "table-wrap");
    var table = el("table", "data-table admin-table");
    var head = el("thead");
    var hr = el("tr");
    ["When", "Account", "What", "Target", "Outcome"].forEach(function (label) { hr.appendChild(el("th", null, label)); });
    head.appendChild(hr);
    table.appendChild(head);
    var body = el("tbody");
    entries.forEach(function (entry) {
      var row = el("tr");
      var when = timeCell(entry.at, entry.at ? new Date(entry.at).toLocaleString() : "-");
      when.setAttribute("data-sort", entry.at || "");
      row.appendChild(when);
      row.appendChild(el("td", null, entry.account || "-"));
      row.appendChild(el("td", null, entry.action || "-"));
      row.appendChild(el("td", null, entry.target || "-"));
      row.appendChild(el("td", null, entry.result || "-"));
      body.appendChild(row);
    });
    table.appendChild(body);
    wrap.appendChild(table);
    return wrap;
  }

  function renderAuditPage() {
    var box = $("audit-runs");
    clear(box);
    var loaded = audit.runs.map(function (run) {
      return { run: run, entries: (run.entries || []).filter(auditMatches) };
    }).filter(function (item) { return item.entries.length > 0; });
    var total = audit.runs.reduce(function (n, run) { return n + (run.actions || 0); }, 0);
    var shown = loaded.reduce(function (n, item) { return n + item.entries.length; }, 0);
    $("audit-note").textContent = shown + " of " + total + " actions in " + audit.runs.length + " runs";
    if (!loaded.length) {
      box.appendChild(el("p", "empty-cell", total ? "Nothing matches those filters." : "No actions recorded yet."));
      return;
    }
    loaded.forEach(function (item, index) {
      var details = el("details", "audit-run");
      if (index === 0) details.open = true;
      var summary = el("summary");
      var at = item.run.startedAt ? new Date(item.run.startedAt) : null;
      var runTime = el("span", "audit-run-time", at && !isNaN(at) ? at.toLocaleString() : "Unknown run");
      if (HAS_TIME && at && !isNaN(at)) HvTime.set(runTime, item.run.startedAt);
      summary.appendChild(runTime);
      summary.appendChild(el("span", "audit-run-count",
        item.entries.length + (item.entries.length === 1 ? " action" : " actions") +
        (item.entries.length !== item.run.actions ? " of " + item.run.actions : "")));
      details.appendChild(summary);
      details.appendChild(auditTable(item.entries));
      box.appendChild(details);
    });
    if (window.enhanceSortableTables) window.enhanceSortableTables($("audit-panel"));
  }

  function loadAuditPage() {
    $("audit-alert").hidden = true;
    return request("/api/admin/ops/audit/runs?runs=10&entries=200").then(function (list) {
      audit.runs = list || [];
      audit.entries = [];
      var actions = {};
      var accounts = {};
      audit.runs.forEach(function (run) {
        (run.entries || []).forEach(function (entry) {
          audit.entries.push(entry);
          if (entry.action) actions[entry.action] = true;
          if (entry.account) accounts[entry.account] = true;
        });
      });
      fillFilter($("audit-action"), Object.keys(actions).sort(), audit.action, "All actions");
      fillFilter($("audit-account"), Object.keys(accounts).sort(), audit.account, "All accounts");
      renderAuditPage();
    }).catch(function (error) { auditFail(error); throw error; });
  }

  function auditCsv() {
    var rows = [["when", "account", "action", "target", "outcome"]];
    audit.entries.filter(auditMatches).forEach(function (entry) {
      rows.push([entry.at || "", entry.account || "", entry.action || "", entry.target || "", entry.result || ""]);
    });
    var text = rows.map(function (row) {
      return row.map(function (value) {
        var s = String(value);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(",");
    }).join("\n");
    var link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text + "\n"], { type: "text/csv" }));
    link.download = "hvmhfz-audit-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  }

  function wireAudit() {
    var timer = null;
    $("audit-search").addEventListener("input", function () {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        audit.query = $("audit-search").value.trim().toLowerCase();
        renderAuditPage();
      }, 120);
    });
    $("audit-action").addEventListener("change", function () {
      audit.action = $("audit-action").value;
      renderAuditPage();
    });
    $("audit-account").addEventListener("change", function () {
      audit.account = $("audit-account").value;
      renderAuditPage();
    });
    $("audit-refresh").addEventListener("click", function () { loadAuditPage().catch(auditFail); });
    $("audit-export").addEventListener("click", auditCsv);
  }

  function wireServer() {
    $("ops-refresh").addEventListener("click", function () { loadLog().catch(serverFail); });
    $("ops-errors").addEventListener("click", function () {
      ops.errors = !ops.errors;
      loadLog().catch(serverFail);
    });
  }

  // Two-click confirmation for live actions that had none: a button with data-confirm="Click again to ..." only acts on
  // its second click within 5 seconds (the first shows that text, as the older two-click buttons do). It runs in the
  // capture phase, before the button's own handler, so what the handler sends is unchanged.
  function wireConfirms() {
    // Armed = asked once and still showing the question (a script that redrew the button since starts it over).
    function confirmArmed(button) {
      return button.getAttribute("data-confirm-armed") === "1" && button.textContent === button.getAttribute("data-confirm");
    }
    function disarmConfirm(button) {
      if (button.getAttribute("data-confirm-armed") !== "1") return;
      clearTimeout(Number(button.getAttribute("data-confirm-timer")));
      if (confirmArmed(button)) button.textContent = button.getAttribute("data-confirm-label");
      button.removeAttribute("data-confirm-armed");
      button.classList.remove("is-armed");
    }
    document.addEventListener("click", function (event) {
      var button = event.target.closest && event.target.closest("button[data-confirm]");
      if (!button || button.disabled) return;
      if (confirmArmed(button)) { disarmConfirm(button); return; }
      disarmConfirm(button);
      event.preventDefault();
      event.stopImmediatePropagation();
      button.setAttribute("data-confirm-label", button.textContent);
      button.setAttribute("data-confirm-armed", "1");
      button.textContent = button.getAttribute("data-confirm");
      button.classList.add("is-armed");
      button.setAttribute("data-confirm-timer", String(setTimeout(function () { disarmConfirm(button); }, 5000)));
    }, true);
  }

  // window.hvStaff (for the tab modules): can(tool, action), admin, roles, staff. Tools are the tab keys plus "patches".
  function setStaff(mine) {
    var tools = mine.tools || {};
    var admin = !!mine.admin;
    window.hvStaff = {
      admin: admin,
      staff: !!mine.staff || admin,
      roles: mine.roles || [],
      can: function (tool, action) {
        if (admin) return true;
        var list = tools[tool];
        return !!list && list.indexOf(action) !== -1;
      }
    };
  }

  // Asks what the account may do. Old API (404, or an answer without "tools"): no hvStaff, today's behaviour.
  function loadStaff() {
    return request("/api/admin/permissions/mine").then(function (mine) {
      if (mine && typeof mine.tools === "object" && mine.tools !== null) setStaff(mine);
    }).catch(function (error) {
      if (error.message === "signin") throw error;
    });
  }

  function begin() {
    if (window.hvStaff && !window.hvStaff.staff) {
      hideTabs();
      $("admin-nav").hidden = true;
      alertBox("This account is not an admin.");
      return;
    }
    hideTabs();
    if (window.hvStaff && !firstAllowedTab()) {
      $("admin-nav").hidden = true;
      alertBox("This account has no admin tools yet. Ask an admin for access.");
      return;
    }
    activateTab(hashName());
    if (window.hvFlagsBadge && can("flags", "view")) window.hvFlagsBadge();
    if (window.hvSetsBadge && can("sets", "view")) window.hvSetsBadge();
    if (window.hvReportsBadge && can("reports", "view")) window.hvReportsBadge();
    request("/api/users/self")
      .then(function (self) { currentName = (self && self.username) || ""; })
      .catch(function () { /* the list still works; only the "you" mark is missing */ });
    if (!can("gifts", "view")) return;
    request("/api/admin/distributions/options")
      .then(function (data) {
        options = data;
        $("new-gift").hidden = !can("gifts", "act");
        $("gift-list-panel").hidden = false;
        wireForm();
        wireList();
        return loadList();
      })
      .catch(showError);
  }

  function start() {
    if (!token()) {
      alertBox("Sign in on the home page with an admin account first.");
      return;
    }
    wireConfirms();
    wireTabs();
    loadStaff().then(begin).catch(showError);
  }

  start();
})();
