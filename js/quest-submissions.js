/* Account: submit a custom quest for approval, and watch its status. Nothing here makes a quest
   playable; an admin does that from the admin panel.

   Expiry (API README "Custom quest expiry"): a testing quest expires after 14 days without activity (the
   submit, a resubmit, "Keep testing", or starting it in game). The API sends expiresAt and remindedAt once
   the 3-day reminder went out; the reminder shows at the top of the page (#quest-reminders) whichever tab is
   open. An expired quest can be resubmitted at any time (canResubmit). Drafts never expire.
   An API without these fields simply shows "-" and no buttons.

   Versions and delete (API README "Custom quest versions and delete"): submitting a builder draft again while it is
   in testing updates that quest and bumps its version, shown as "v2" beside the title (and beside the draft). Delete
   takes one of the player's own testing (or pending) quests out of testing and out of the game's list, after a
   confirm; the draft stays. Both need the API's version field: an older API shows neither.

   The confirm is in the page (the first click turns the button into "Confirm delete" for a few seconds, the second
   deletes), not window.confirm: some in-app browsers answer window.confirm with "cancel" without showing it, so the
   button looked dead (player report 2026-11-15: no delete from that account ever reached the API).

   Finished testing (API README "Custom quest finished testing"): a testing quest has "Finished testing"; it opens a
   small form in the row (verdict Works / Has problems / none, an optional short note) whose Send posts
   /finish. The quest becomes "ready" (shown as "finished testing"): it leaves the in-game list, frees its testing
   slot and waits for an admin; the row offers "Back to testing" (the resubmit endpoint) and Delete. An API without
   the feature sends no finishedAt field, so the button is not shown. */
(function () {
  "use strict";
  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";

  var file = document.getElementById("quest-file");
  var title = document.getElementById("quest-title");
  var send = document.getElementById("quest-submit");
  var note = document.getElementById("quest-submit-note");
  var list = document.getElementById("quest-submit-list");
  var draftList = document.getElementById("quest-draft-list");
  var reminders = document.getElementById("quest-reminders");
  if (!file || !send || !list) return;

  var submissions = [];

  function token() {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function say(target, text, bad) {
    if (!target) return;
    target.textContent = text;
    target.classList.toggle("bad", !!bad);
  }

  // The API's own reason when it sends one ({"message": ...}, from API 5b6d085 on: 400 bad file, 413 too
  // big, 409 duplicate ...), else a plain sentence for the status. A 401 here means the sign-in ran out.
  function refusal(status, body) {
    if (body && typeof body.message === "string" && body.message) return body.message;
    if (status === 401) return "Your sign-in has run out. Sign in again and retry.";
    if (status === 413) return "That file is too big.";
    return "The server refused it (HTTP " + status + ").";
  }

  function call(path, method, payload) {
    var headers = { Authorization: "Bearer " + token() };
    if (payload !== undefined) headers["Content-Type"] = "application/json";
    return fetch(API + path, {
      method: method || "GET", headers: headers, cache: "no-store",
      body: payload === undefined ? undefined : JSON.stringify(payload)
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (body) {
        if (!r.ok) throw new Error(refusal(r.status, body));
        return body;
      });
    });
  }

  function when(iso) {
    if (!iso) return "-";
    var d = new Date(iso);
    if (window.HvTime && !isNaN(d)) return HvTime.text(d, { time: false });
    return isNaN(d) ? "-" : d.toLocaleDateString();
  }

  // The date as an element of that tag (a <time> with the UTC time on hover); plain text when empty.
  function whenEl(tag, cls, iso) {
    if (!window.HvTime || !iso || isNaN(new Date(iso))) return el(tag, cls, when(iso));
    var n = HvTime.node(iso, { time: false }, tag);
    if (cls) n.className = cls;
    return n;
  }

  function button(text, primary, onClick) {
    var b = el("button", primary ? "btn btn-primary btn-small" : "ghost-btn small", text);
    b.type = "button";
    b.addEventListener("click", function () {
      b.disabled = true;
      onClick().catch(function () {}).then(function () { b.disabled = false; });
    });
    return b;
  }

  function emptyRow(body, cols, text) {
    var tr = el("tr");
    var td = el("td", "empty-cell", text);
    td.colSpan = cols;
    tr.appendChild(td);
    if (body) body.appendChild(tr);
    return tr;
  }

  /* The submissions and drafts tables: 10 rows to a page (js/pager.js; a header sort sorts every page) when the page
     has the pager's <nav> (account.html), else every row. A redraw (after Keep testing, Resubmit ...) keeps the page. */
  var paged = {};
  function fillTable(body, rows, navId, cols, emptyText, noun) {
    var nav = document.getElementById(navId);
    if (!window.HvPager || !nav) {
      body.innerHTML = "";
      if (!rows.length) emptyRow(body, cols, emptyText);
      rows.forEach(function (tr) { body.appendChild(tr); });
      return;
    }
    if (!paged[navId]) {
      paged[navId] = window.HvPager.table(body.parentNode, nav, { size: 10, sizes: [10, 25, 50], label: noun + " pages", noun: noun });
    }
    paged[navId].rows(rows, { empty: emptyRow(null, cols, emptyText) });
  }

  // ---- actions -------------------------------------------------------------------------------

  function keepQuest(id) {
    return call("/api/account/quest-submissions/" + id + "/keep", "POST").then(function (res) {
      say(note, "Kept: in testing until " + when(res && res.expiresAt) + ".", false);
      return load();
    }).catch(function (error) { say(note, error.message, true); throw error; });
  }

  var ARMED_MS = 6000;

  function questName(row) {
    return "“" + row.title + "” (v" + row.version + ")";
  }

  // Delete with its confirm step: the first click asks (in the note) and arms the button, a second click within
  // ARMED_MS deletes; otherwise it goes back to "Delete".
  function deleteButton(row) {
    var b = el("button", "ghost-btn small", "Delete");
    b.type = "button";
    var armed = null;
    b.addEventListener("click", function () {
      if (!armed) {
        say(note, "Delete " + questName(row) + " from testing? It leaves your in-game quest list now and frees its"
          + " testing slot. Your draft in the quest builder is kept. Click “Confirm delete” to go ahead.", false);
        b.textContent = "Confirm delete";
        armed = setTimeout(function () { armed = null; b.textContent = "Delete"; }, ARMED_MS);
        return;
      }
      clearTimeout(armed);
      armed = null;
      b.disabled = true;
      deleteQuest(row).catch(function () {}).then(function () { b.disabled = false; b.textContent = "Delete"; });
    });
    return b;
  }

  function deleteQuest(row) {
    var name = questName(row);
    return call("/api/account/quest-submissions/" + row.id, "DELETE").then(function () {
      say(note, "Deleted " + name + ". Its draft, if it has one, is still in the quest builder.", false);
      return Promise.all([load(), loadDrafts()]);
    }).catch(function (error) { say(note, error.message, true); throw error; });
  }

  function resubmit(id) {
    return call("/api/account/quest-submissions/" + id + "/resubmit", "POST").then(function () {
      say(note, "Back in testing for 14 days. Find it in game under Event.", false);
      return load();
    }).catch(function (error) { say(note, error.message, true); throw error; });
  }

  // "Finished testing": the button opens a small form in its cell (no browser dialog, see Delete above); Send posts it.
  var NOTE_MAX = 200;

  function finishButton(row, cell) {
    var b = el("button", "ghost-btn small", "Finished testing");
    b.type = "button";
    b.addEventListener("click", function () {
      if (cell.querySelector(".quest-finish-form")) return;
      cell.appendChild(finishForm(row, function () { b.hidden = false; }));
      b.hidden = true;
    });
    return b;
  }

  function finishForm(row, onCancel) {
    var form = el("div", "quest-finish-form");
    // Laid out here rather than in css/styles.css, which every page loads (one ?v= bump instead of dozens).
    form.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px";
    var verdict = el("select");
    verdict.setAttribute("aria-label", "How did testing go?");
    [["", "No verdict"], ["works", "Works"], ["problems", "Has problems"]].forEach(function (pair) {
      var o = el("option", null, pair[1]);
      o.value = pair[0];
      verdict.appendChild(o);
    });
    var text = el("input");
    text.type = "text";
    text.maxLength = NOTE_MAX;
    text.placeholder = "Note for the admin (optional)";
    text.setAttribute("aria-label", "Note for the admin");
    var sendIt = el("button", "btn btn-primary btn-small", "Send");
    sendIt.type = "button";
    var cancel = el("button", "ghost-btn small", "Cancel");
    cancel.type = "button";
    sendIt.addEventListener("click", function () {
      sendIt.disabled = true;
      finishQuest(row, verdict.value, text.value.trim()).catch(function () { sendIt.disabled = false; });
    });
    cancel.addEventListener("click", function () {
      form.remove();
      say(note, "", false);
      onCancel();
    });
    [verdict, text, sendIt, cancel].forEach(function (n) { form.appendChild(n); });
    say(note, "Finished testing " + questName(row) + "? It leaves your in-game quest list and frees its testing slot;"
      + " an admin then publishes or rejects it. You can put it back into testing later.", false);
    return form;
  }

  function finishQuest(row, verdict, text) {
    var name = questName(row);
    var payload = {};
    if (verdict) payload.verdict = verdict;
    if (text) payload.note = text;
    return call("/api/account/quest-submissions/" + row.id + "/finish", "POST", payload).then(function () {
      say(note, "Marked " + name + " as finished testing. Its testing slot is free; an admin will publish or reject it.", false);
      return Promise.all([load(), loadDrafts()]);
    }).catch(function (error) { say(note, error.message, true); throw error; });
  }

  // The status as players read it: "ready" is the API's name for a quest whose author finished testing it.
  function statusText(status) {
    return status === "ready" ? "finished testing" : status;
  }

  // ---- submissions ---------------------------------------------------------------------------

  function expiryCell(row) {
    var td = el("td", "cell-sub");
    var finishes = "finishedAt" in row; // an API without "Finished testing" leaves the field out
    if (row.status === "testing" && row.expiresAt) {
      td.appendChild(whenEl("span", row.remindedAt ? "badge bad" : null, row.expiresAt));
      td.appendChild(document.createTextNode(" "));
      td.appendChild(button("Keep testing", false, function () { return keepQuest(row.id); }));
      if (finishes) {
        td.appendChild(document.createTextNode(" "));
        td.appendChild(finishButton(row, td));
      }
    } else if (row.status === "ready") {
      td.appendChild(el("span", "muted", row.finishedAt ? "Finished " + when(row.finishedAt) + " " : "Finished "));
      td.appendChild(button("Back to testing", false, function () { return resubmit(row.id); }));
    } else if (row.status === "expired" && row.canResubmit) {
      td.appendChild(el("span", "muted", "Expired " + when(row.expiredAt) + " "));
      td.appendChild(button("Resubmit", true, function () { return resubmit(row.id); }));
    } else if (row.status === "expired") {
      td.appendChild(el("span", "muted", "File removed"));
    } else {
      td.appendChild(el("span", "muted", "-"));
    }
    if ((row.status === "testing" || row.status === "pending" || row.status === "ready") && typeof row.version === "number") {
      td.appendChild(document.createTextNode(" "));
      td.appendChild(deleteButton(row));
    }
    return td;
  }

  function render(rows) {
    submissions = rows || [];
    var trs = [];
    submissions.forEach(function (row) {
      var tr = el("tr");
      var name = el("td", null, row.title);
      if (typeof row.version === "number") name.appendChild(el("span", "muted", " v" + row.version));
      tr.appendChild(name);
      tr.appendChild(el("td", "cell-sub muted", statusText(row.status)));
      tr.appendChild(el("td", null, row.note || "-"));
      var submittedCell = el("td");
      submittedCell.appendChild(whenEl("time", null, row.submittedAt));
      tr.appendChild(submittedCell);
      tr.appendChild(expiryCell(row));
      trs.push(tr);
    });
    fillTable(list, trs, "quest-submit-pager", 5, "No submissions yet.", "submissions");
    renderReminders();
  }

  function load() {
    if (!token()) return Promise.resolve();
    return call("/api/account/quest-submissions").then(render).catch(function () { render([]); });
  }

  // ---- drafts (never expire) ----------------------------------------------------------

  function renderDrafts(rows) {
    rows = rows || [];
    var trs = [];
    rows.forEach(function (row) {
      var tr = el("tr");
      var name = el("td");
      var link = el("a", null, row.title || "Untitled quest");
      link.href = "/quest-editor.html?draft=" + row.id;
      name.appendChild(link);
      if (row.submission) {
        name.appendChild(el("span", "muted", " · " + statusText(row.submission.status) + " v" + row.submission.version));
      }
      tr.appendChild(name);
      var activityCell = el("td");
      activityCell.appendChild(whenEl("time", null, row.lastActivity || row.updatedAt));
      tr.appendChild(activityCell);
      trs.push(tr);
    });
    fillTable(draftList, trs, "quest-draft-pager", 2, "No drafts. Start one in the quest builder.", "drafts");
  }

  function loadDrafts() {
    if (!token() || !draftList) return Promise.resolve();
    return call("/api/account/quest-drafts").then(renderDrafts).catch(function () {
      fillTable(draftList, [], "quest-draft-pager", 2, "Your drafts could not be loaded.", "drafts");
    });
  }

  // ---- the reminder at the top of the page ---------------------------------------------------

  function renderReminders() {
    if (!reminders) return;
    reminders.innerHTML = "";
    var items = [];
    submissions.forEach(function (row) {
      if (row.status === "testing" && row.remindedAt) {
        items.push({ text: "Your testing quest “" + row.title + "” expires on " + when(row.expiresAt)
          + " unless you play it or keep it.", label: "Keep testing", run: function () { return keepQuest(row.id); } });
      }
    });
    reminders.hidden = !items.length;
    if (!items.length) return;
    var ul = el("ul", "quest-reminder-list");
    items.forEach(function (item) {
      var li = el("li", null, item.text + " ");
      li.appendChild(button(item.label, false, item.run));
      ul.appendChild(li);
    });
    reminders.appendChild(ul);
    var more = el("a", null, "See your custom quests");
    more.href = "#quests";
    reminders.appendChild(more);
  }

  // ---- submit --------------------------------------------------------------------------------

  send.addEventListener("click", function () {
    var chosen = file.files && file.files[0];
    if (!chosen) { say(note, "Choose a quest file first.", true); return; }
    if (!token()) { say(note, "Sign in to submit a quest.", true); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var base64 = String(reader.result).split(",")[1] || "";
      send.disabled = true;
      call("/api/account/quest-submissions", "POST", { title: title.value.trim(), fileBase64: base64 })
        .then(function () {
          say(note, "Submitted. An admin will review it.", false);
          file.value = "";
          title.value = "";
          load();
        }).catch(function (error) { say(note, error.message || "Could not submit that file.", true); })
        .then(function () { send.disabled = false; });
    };
    reader.readAsDataURL(chosen);
  });

  load();
  loadDrafts();
})();
