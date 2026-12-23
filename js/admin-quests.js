/* Admin: the custom quest approval queue. Players submit a decompressed quest file; nothing becomes
   playable until an admin approves it here. A testing quest shows when it expires (14 days without
   activity, API README "Custom quest expiry"); a published one stays until an admin retires it here.
   Each quest shows where it is listed (counter and mark, API README "Custom quest listing"); before publishing,
   the admin can change both: any counter, not only the ones the quest builder offers authors.
   Finished testing (API README "Custom quest finished testing"): an author can mark a testing quest as finished
   (status "ready", filter "Finished testing"); it waits here for Publish or Reject like a testing one. Every row
   lists who finished which version, when, their verdict and note (finishedTesting; absent from an older API).
   The list (owner, 21 Dec 2026: "needs to be better"): every quest is loaded once (?status=all) and the status chips,
   with their counts, the search (title, author's character, submission id or quest id in game) and the sort work on
   it here; a chip click loads it again. The author is shown by their character's name, never the account name (half a
   login). Details opens one quest (js/admin-quest-view.js): its contents, history and the move to another status. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  var status = "testing";
  var started = false;
  var all = [];          // every quest, as the API sent them
  var moves = null;      // the API's move table (GET .../moves), null before the moves update
  var openId = null;     // the quest open in Details

  /* Counters (event_quests.quest_type) by the names in the website's docs/quest-builder-gap.md: first the ones
     authors may pick (the API's QuestListing.AUTHOR_TYPES), then the event systems with rules of their own
     (Raviente counters make Erupe replace the player cap; Campaign, VS, Festa and Interception are event modes) and
     the ones no live row uses. */
  var COUNTERS = [
    [18, "HR Event"], [26, "Daily"], [28, "G Event"], [31, "G Urgent"], [38, "HR Exotic"],
    [39, "G Exotic"], [43, "Superior / Zenith"]
  ];
  // Series: no counter in game lists this type (dev/quest-where.md); its label is the warning, also on older quests.
  var OTHER_COUNTERS = [
    [24, "Series (never shown in game)"],
    [8, "Festa winners"], [9, "Campaign"], [13, "VS"], [16, "Raviente"], [22, "Raviente violent"],
    [40, "Raviente berserk"], [50, "Raviente extreme"], [51, "Raviente small berserk"], [46, "Interception"],
    [47, "Interception branch"], [48, "Interception urgent"], [30, "G Daily (untested)"],
    [52, "Superior (untested)"], [53, "G Superior (untested)"], [54, "G Armor (untested)"]
  ];
  var MARKS = [[0, "No mark"], [1, "Recommended"], [2, "New"]];

  function counterName(type) {
    var hit = COUNTERS.concat(OTHER_COUNTERS).filter(function (c) { return c[0] === type; })[0];
    return hit ? hit[1] : "Counter " + type;
  }

  function markName(mark) {
    var hit = MARKS.filter(function (m) { return m[0] === mark; })[0];
    return hit ? hit[1] : "Mark " + mark;
  }

  /** A select of [value, label] pairs (optgroups: [[label, pairs], ...]) with value chosen. */
  function select(groups, value, label) {
    var s = el("select", "admin-quest-listing");
    s.setAttribute("aria-label", label);
    var known = groups.some(function (g) { return g[1].some(function (pair) { return pair[0] === value; }); });
    // A value no list names (an older row) stays selected, so publishing does not change it by accident.
    if (!known) groups = [[null, [[value, "(as set)"]]]].concat(groups);
    groups.forEach(function (g) {
      var parent = s;
      if (g[0]) { parent = el("optgroup"); parent.label = g[0]; s.appendChild(parent); }
      g[1].forEach(function (pair) {
        var o = el("option", null, pair[0] + " " + pair[1]);
        o.value = String(pair[0]);
        if (pair[0] === value) o.selected = true;
        parent.appendChild(o);
      });
    });
    return s;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function $(id) { return document.getElementById(id); }

  function token() {
    try {
      var value = localStorage.getItem(TOKEN_KEY) || "";
      var claims = JSON.parse(atob(value.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      return claims.exp && claims.exp * 1000 > Date.now() + 30000 ? value : "";
    } catch (e) {
      return "";
    }
  }

  function request(path, opts) {
    var o = opts || {};
    var headers = { Authorization: "Bearer " + token() };
    if (o.body) headers["Content-Type"] = "application/json";
    return fetch(API + path, { method: o.method || "GET", headers: headers, body: o.body, cache: "no-store" })
      .then(function (r) {
        if (!r.ok) {
          // The API's reason (e.g. the event quest list is full) is shown as it is.
          return r.json().catch(function () { return {}; }).then(function (b) {
            var e = new Error("HTTP " + r.status);
            e.status = r.status;
            e.apiMessage = b && b.message;
            throw e;
          });
        }
        return r.json();
      });
  }

  function when(iso) {
    var d = new Date(iso);
    if (!isNaN(d) && window.HvTime) return HvTime.text(d) || "-";
    return isNaN(d) ? "-" : d.toLocaleString();
  }

  var VERDICTS = { works: "works", problems: "has problems" };

  /** "Finished testing" records, newest first: "Finished by NAME · v2 · works · DATE" and the note. */
  function finishedList(item) {
    var list = Array.isArray(item.finishedTesting) ? item.finishedTesting : [];
    if (!list.length) return null;
    var ul = el("ul", "cell-sub muted quest-finished-list");
    ul.style.cssText = "margin:4px 0 0;padding-left:1.1em";
    list.forEach(function (f) {
      // The author is named by their character (the account name is half a login); another tester by account.
      var who = f.account && f.account === item.account && item.authorCharacter ? item.authorCharacter : f.account;
      var bits = ["Finished by " + (who || "?")];
      if (typeof f.version === "number") bits.push("v" + f.version);
      if (f.verdict) bits.push(VERDICTS[f.verdict] || f.verdict);
      if (f.finishedAt) bits.push(when(f.finishedAt));
      var li = el("li", null, bits.join(" \u00b7 "));
      if (f.note) li.appendChild(el("span", null, ": \u201c" + f.note + "\u201d"));
      ul.appendChild(li);
    });
    return ul;
  }

  function row(item) {
    var tr = el("tr");
    var name = el("td", "cell-name", item.title);
    var listed = typeof item.questType === "number";
    if (listed) {
      name.appendChild(el("span", "cell-sub muted", counterName(item.questType) + " counter"
        + (item.mark ? " \u00b7 " + markName(item.mark) : "")
        + (typeof item.version === "number" ? " \u00b7 v" + item.version : "")));
    }
    tr.appendChild(name);
    tr.appendChild(el("td", null, authorName(item)));
    var ids = el("td", "num", String(questId(item)));
    ids.appendChild(el("span", "cell-sub muted", "#" + item.id));
    tr.appendChild(ids);
    var sub = el("td", null, when(item.submittedAt));
    if (window.HvTime && !isNaN(new Date(item.submittedAt))) { sub.textContent = ""; sub.appendChild(HvTime.node(item.submittedAt)); }
    tr.appendChild(sub);
    var st = el("td");
    st.appendChild(el("span", "badge " + (item.status === "approved" ? "good" : ""),
      item.status === "ready" ? "finished testing" : item.status));
    if (item.status === "testing" && item.expiresAt) {
      st.appendChild(el("span", "cell-sub muted", " expires " + when(item.expiresAt)));
    }
    var finished = finishedList(item);
    if (finished) st.appendChild(finished);
    tr.appendChild(st);
    tr.appendChild(el("td", "cell-sub muted", item.note || "-"));

    var actions = el("td");
    // New submissions are "testing"; "ready" is one its author finished testing; "pending" is older rows.
    if (item.status === "testing" || item.status === "ready" || item.status === "pending") {
      var counter = null;
      var mark = null;
      if (listed) {
        // The author's choice, changeable before publishing; only a changed value is sent.
        counter = select([[null, COUNTERS], ["Event systems and untested", OTHER_COUNTERS]], item.questType,
          "Counter for " + item.title);
        mark = select([[null, MARKS]], item.mark, "Mark for " + item.title);
        actions.appendChild(counter);
        actions.appendChild(document.createTextNode(" "));
        actions.appendChild(mark);
        actions.appendChild(document.createTextNode(" "));
      }
      var approve = el("button", "btn btn-primary btn-small live-action", "Publish");
      approve.type = "button";
      approve.setAttribute("data-confirm", "Click again to publish");
      approve.addEventListener("click", function () {
        var listing = {};
        if (counter && Number(counter.value) !== item.questType) listing.questType = Number(counter.value);
        if (mark && Number(mark.value) !== item.mark) listing.mark = Number(mark.value);
        decide(item.id, true, "", listing);
      });
      var reject = el("button", "ghost-btn small live-action", "Reject");
      reject.type = "button";
      reject.addEventListener("click", function () {
        var note = window.prompt("Why is this quest rejected? The player sees this.", "");
        if (note === null) return;
        decide(item.id, false, note);
      });
      actions.appendChild(approve);
      actions.appendChild(document.createTextNode(" "));
      actions.appendChild(reject);
    } else if (item.status === "approved") {
      var retire = el("button", "ghost-btn small live-action", "Retire");
      retire.type = "button";
      retire.addEventListener("click", function () {
        var why = window.prompt("Retire \u201c" + item.title + "\u201d? It leaves the game for everyone. "
          + "Optional note for the player:", "");
        if (why === null) return;
        request("/api/admin/quest-submissions/" + item.id + "/retire", {
          method: "POST",
          body: JSON.stringify({ note: why })
        }).then(function () { load(); })
          .catch(function () { note2("Could not retire that quest."); });
      });
      actions.appendChild(retire);
    } else if (item.status === "retired") {
      actions.appendChild(el("span", "muted", item.retiredAt ? "retired " + when(item.retiredAt) : "retired"));
    } else if (item.status === "deleted") {
      // The author deleted it from testing (API README "Custom quest versions and delete"); row and file are kept.
      actions.appendChild(el("span", "muted", item.deletedAt ? "deleted by author " + when(item.deletedAt) : "deleted by author"));
    } else {
      var rev = el("span", "muted", item.reviewedAt ? when(item.reviewedAt) : "-");
      if (item.reviewedAt && window.HvTime && !isNaN(new Date(item.reviewedAt))) HvTime.set(rev, item.reviewedAt);
      actions.appendChild(rev);
    }
    var details = el("button", "ghost-btn small aq-details", "Details");
    details.type = "button";
    details.setAttribute("aria-label", "Details of " + item.title);
    details.addEventListener("click", function () { openDetails(item); });
    actions.appendChild(document.createTextNode(" "));
    actions.appendChild(details);
    if (item.id === openId) tr.className = "aq-open";
    tr.appendChild(actions);
    return tr;
  }

  /** The quest id in game: 65000 + submission id (an API before the moves update sends no questId). */
  function questId(item) {
    return typeof item.questId === "number" ? item.questId : 65000 + item.id;
  }

  /** The author by their character's name; the account name is half a login, so it is never shown. */
  function authorName(item) {
    return item.authorCharacter || "(no character)";
  }

  function listingText(item) {
    if (typeof item.questType !== "number") return "-";
    return counterName(item.questType) + " counter" + (item.mark ? " \u00b7 " + markName(item.mark) : "");
  }

  function openDetails(item) {
    var root = $("quest-detail");
    if (!root || !window.HvAdminQuestView) return;
    openId = item.id;
    HvAdminQuestView.open(root, item, {
      request: request,
      raw: raw,
      moves: moves,
      authorName: authorName,
      listing: listingText,
      onMoved: function (id) {
        load().then(function () {
          var fresh = all.filter(function (q) { return q.id === id; })[0];
          if (fresh) openDetails(fresh);
        });
      },
      onClose: function () { openId = null; show(); }
    });
    show();
  }

  /** A stored file, for the download (the token goes in a header, so a plain link cannot fetch it). */
  function raw(path) {
    return fetch(API + path, { headers: { Authorization: "Bearer " + token() }, cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.blob(); });
  }

  /** listing: {questType?, mark?}, sent with an approval only when the admin changed them. */
  function decide(id, approve, note, listing) {
    var payload = { approve: approve, note: note };
    if (listing && listing.questType !== undefined) payload.questType = listing.questType;
    if (listing && listing.mark !== undefined) payload.mark = listing.mark;
    request("/api/admin/quest-submissions/" + id + "/decide", {
      method: "POST",
      body: JSON.stringify(payload)
    }).then(function () { load(); })
      .catch(function (e) { note2(e && e.apiMessage ? e.apiMessage : "Could not save that decision."); });
  }

  /** Approved quests share the in-game event quest list with the festival, Cup and VS quests (API: quest.event-list-cap). */
  function loadSlots() {
    var n = $("quests-slots");
    if (!n) return;
    request("/api/admin/quest-submissions/event-slots").then(function (s) {
      n.textContent = s && typeof s.used === "number" && typeof s.cap === "number"
        ? s.used + " of " + s.cap + " event quest slots used" + (s.used >= s.cap ? ". Publishing is blocked until one is freed." : ".")
        : "";
    }).catch(function () { n.textContent = ""; });
  }

  function note2(text) {
    var n = $("quests-note");
    if (n) n.textContent = text;
  }

  var paged = null, pagedKey = null;

  var SORTS = {
    oldest: function (a, b) { return String(a.submittedAt).localeCompare(String(b.submittedAt)); },
    newest: function (a, b) { return String(b.submittedAt).localeCompare(String(a.submittedAt)); },
    activity: function (a, b) { return String(b.lastActivity || b.submittedAt).localeCompare(String(a.lastActivity || a.submittedAt)); },
    title: function (a, b) { return String(a.title || "").localeCompare(String(b.title || "")); },
    id: function (a, b) { return a.id - b.id; }
  };

  /** True when the search words are all in the title, the author's character, "#id" or the quest id in game. */
  function matches(item, words) {
    if (!words.length) return true;
    var hay = [item.title, item.authorCharacter, "#" + item.id, String(item.id), String(questId(item))]
      .join(" ").toLowerCase();
    return words.every(function (w) { return hay.indexOf(w) !== -1; });
  }

  function counts() {
    var n = { all: all.length };
    all.forEach(function (q) { n[q.status] = (n[q.status] || 0) + 1; });
    Array.prototype.forEach.call(document.querySelectorAll("#quests-filter .chip"), function (chip) {
      var count = chip.querySelector(".chip-n");
      if (!count) { count = el("span", "chip-n"); chip.appendChild(count); }
      count.textContent = " " + (n[chip.getAttribute("data-status")] || 0);
    });
    var tab = $("count-quests");
    // The tab says how many wait for a decision: finished testing and pending.
    if (tab) tab.textContent = (n.ready || 0) + (n.pending || 0) ? "(" + ((n.ready || 0) + (n.pending || 0)) + ")" : "";
  }

  /** Draws the rows of the chosen status that match the search, in the chosen order. */
  function show() {
    var body = $("quests-body");
    if (!body) return;
    var q = $("quests-search") ? $("quests-search").value.trim().toLowerCase() : "";
    var words = q ? q.split(/\s+/) : [];
    var sort = SORTS[$("quests-sort") ? $("quests-sort").value : "oldest"] || SORTS.oldest;
    var list = all.filter(function (x) { return (status === "all" || x.status === status) && matches(x, words); })
      .slice().sort(sort);
    // 25 to a page (js/pager.js); another status or search starts on page 1, a reload after an action keeps the page.
    if (!paged) paged = HvPager.table(body.parentNode, $("quests-pager"),
      { size: 25, sizes: [25, 50, 100], label: "Custom quest pages", noun: "submissions" });
    var tr = el("tr");
    var td = el("td", "empty-cell", words.length ? "Nothing matches the search." : "Nothing " + (status === "ready"
      ? "finished testing" : status) + " right now.");
    td.colSpan = 7;
    tr.appendChild(td);
    var key = status + "|" + q;
    paged.rows(list.map(row), { reset: key !== pagedKey, empty: tr });
    pagedKey = key;
    note2(list.length + " submission" + (list.length === 1 ? "" : "s") + (status === "all" && !words.length ? "" : " of " + all.length));
  }

  function load() {
    var body = $("quests-body");
    if (!body) return Promise.resolve();
    loadSlots();
    if (!all.length) {
      body.innerHTML = "";
      var placeholder = el("tr");
      var cell = el("td", "empty-cell", "Loading submissions.");
      cell.colSpan = 7;
      placeholder.appendChild(cell);
      body.appendChild(placeholder);
    }
    return request("/api/admin/quest-submissions?status=all").then(function (list) {
      all = Array.isArray(list) ? list : [];
      counts();
      show();
    }).catch(function () { note2("Could not load the queue."); });
  }

  /** The move table; an API from before the moves answers 404 (or a fake answers a list): no Move in Details. */
  function loadMoves() {
    request("/api/admin/quest-submissions/moves").then(function (m) {
      moves = m && typeof m === "object" && !Array.isArray(m) ? m : null;
    }).catch(function () { moves = null; });
  }

  function wire() {
    var chips = $("quests-filter");
    if (!chips) return;
    chips.addEventListener("click", function (event) {
      var chip = event.target.closest(".chip");
      if (!chip) return;
      status = chip.getAttribute("data-status");
      Array.prototype.forEach.call(chips.querySelectorAll(".chip"), function (c) {
        c.setAttribute("aria-pressed", String(c === chip));
      });
      show();
      load();
    });
    var search = $("quests-search");
    var timer = null;
    if (search) search.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(show, 150); });
    var sort = $("quests-sort");
    if (sort) sort.addEventListener("change", show);
    loadMoves();
  }

  window.startQuestSubmissions = function () {
    if (!started) {
      started = true;
      wire();
    }
    load();
  };
})();
