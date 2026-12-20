/* Admin: the Bounties tab. API /api/admin/bounties/** (staff tool "bounties": "view" reads, "act" changes; API
   README "Bounties", design hvmhfz_re docs/bounties.md 8.4):
   - Status: the two switches (enabled, payout), whether db/bounties.sql has run, the job's last run and its
     cursors; "Run the job now" (POST /run).
   - Templates: every weekly pool and milestone template, filtered by cadence and stage; enable or disable one and
     change its weight (PUT /templates/{code}, partial).
   - Rewards: every reward gift; edit its items (JSON) and label (PUT /rewards/{code}). The API checks every edit
     as it checks the seed (design 5.3: no decorations, no rank skips...) and its refusal is shown as it is.
   Who may do what comes from window.hvStaff (js/admin.js): with only "view" no buttons are drawn; without hvStaff
   (an older API) they show and the API's 403 decides. An API without these routes (404) hides the tab. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  var STAGES = ["hr1", "hr2", "hr3", "hr4", "hr5", "hr6", "hr7", "gr1", "gr50", "gr100", "zenith", "gr900", "end-game"];
  var state = { cadence: "all", stage: "", templates: [], rewards: [], editing: null };
  var started = false;

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function can(action) { return !window.hvStaff || window.hvStaff.can("bounties", action); }

  function stageName(s) { return window.HvBadges ? HvBadges.stageName(s) : s; }

  function utc(iso) {
    var t = iso ? Date.parse(iso) : NaN;
    if (isNaN(t)) return "";
    if (window.HvTime) return HvTime.text(t) || "";
    return new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  }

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
    if (o.body !== undefined) headers["Content-Type"] = "application/json";
    return fetch(API + path, { method: o.method || "GET", headers: headers, cache: "no-store",
                               body: o.body !== undefined ? JSON.stringify(o.body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (data) {
          if (!r.ok) {
            var fallback = r.status === 401 ? "Sign in again: your session has ended." :
              r.status === 403 ? "You may not use this tool." : "HTTP " + r.status;
            throw Object.assign(new Error((data && data.message) || fallback), { status: r.status });
          }
          return data;
        });
      });
  }

  function say(id, text) {
    var box = $(id);
    box.textContent = text || "";
    box.hidden = !text;
  }

  function ok(text) { say("bt-alert", ""); say("bt-ok", text); }
  function fail(error) { say("bt-ok", ""); say("bt-alert", error.message); }

  /* ---------- status ---------- */

  function statCard(label, value, good) {
    var c = el("div", "stat-card" + (good === true ? " good" : good === false ? " muted" : ""));
    c.appendChild(el("span", "stat-label", label));
    c.appendChild(el("span", "stat-value", value));
    return c;
  }

  function renderStatus(s) {
    var box = $("bt-status");
    clear(box);
    box.appendChild(statCard("Bounties", s.enabled ? "On" : "Off", !!s.enabled));
    box.appendChild(statCard("Payout", s.payout ? "On" : "Off (rewards held)", !!s.payout));
    box.appendChild(statCard("Tables", s.tablesReady ? "Ready" : "Run db/bounties.sql", !!s.tablesReady));
    if (s.tablesReady) {
      box.appendChild(statCard("Templates enabled", (s.templatesEnabled || 0) + " of " + (s.templates || 0)));
      box.appendChild(statCard("Open bounties", String(s.open || 0)));
    }
    var r = s.lastRun;
    var line = $("bt-lastrun");
    if (!r) {
      line.textContent = s.enabled ? "The job has not run since the API started." : "The job runs only while bounties are on.";
    } else if (r.skipped) {
      line.textContent = "Last run " + utc(r.at) + ": skipped (" + (r.reason || "no reason given") + ").";
    } else {
      line.textContent = "Last run " + utc(r.at) + " in " + (r.tookMs || 0) + " ms: " + (r.touched || 0) + " characters, "
        + (r.setsMade || 0) + " sets and " + (r.dailiesMade || 0) + " dailies made, " + (r.credits || 0) + " credits, "
        + (r.completed || 0) + " done, " + (r.paid || 0) + " paid, " + (r.bonuses || 0) + " set bonuses, "
        + (r.expired || 0) + " expired, " + (r.failures || 0) + " failures.";
    }
    var cursors = $("bt-cursors");
    clear(cursors);
    (s.cursors || []).forEach(function (c) {
      var tr = el("tr");
      tr.appendChild(el("td", null, c.source));
      tr.appendChild(el("td", "num", String(c.lastId)));
      tr.appendChild(el("td", null, utc(c.updatedAt)));
      cursors.appendChild(tr);
    });
    $("bt-cursors-wrap").hidden = !(s.cursors || []).length;
    $("bt-run").hidden = !can("act") || !s.tablesReady;
    $("bt-lists").hidden = !s.tablesReady;
  }

  function loadStatus() {
    return request("/api/admin/bounties/status").then(function (s) {
      $("bt-main").hidden = false;
      renderStatus(s || {});
      return s || {};
    });
  }

  /* ---------- templates ---------- */

  function stagesOf(t) {
    if (t.cadence === "milestone") return "any";
    if (!t.stageFrom) return "any";
    return t.stageFrom === t.stageTo ? stageName(t.stageFrom) : stageName(t.stageFrom) + " to " + stageName(t.stageTo);
  }

  function inStage(t, stage) {
    if (!stage || t.cadence === "milestone" || !t.stageFrom) return true;
    var i = STAGES.indexOf(stage);
    return i >= STAGES.indexOf(t.stageFrom) && i <= STAGES.indexOf(t.stageTo || t.stageFrom);
  }

  function putTemplate(code, body, done) {
    request("/api/admin/bounties/templates/" + encodeURIComponent(code), { method: "PUT", body: body })
      .then(function (t) {
        state.templates = state.templates.map(function (x) { return x.code === code ? t : x; });
        ok("Saved " + code + ".");
        renderTemplates();
      })
      .catch(function (e) { fail(e); if (done) done(); });
  }

  function renderTemplates() {
    var body = $("bt-templates");
    clear(body);
    var list = state.templates.filter(function (t) {
      return (state.cadence === "all" || t.cadence === state.cadence) && inStage(t, state.stage);
    });
    list.forEach(function (t) {
      var tr = el("tr");
      tr.setAttribute("data-template", t.code);
      tr.appendChild(el("td", null, t.code));
      tr.appendChild(el("td", null, t.cadence));
      tr.appendChild(el("td", null, stagesOf(t)));
      tr.appendChild(el("td", null, t.size || "-"));
      var title = el("td", null, t.title);
      var obj = el("code", null, JSON.stringify(t.objective));
      title.appendChild(el("br"));
      title.appendChild(obj);
      tr.appendChild(title);
      var wcell = el("td", "num");
      if (can("act") && t.cadence !== "milestone") {
        var w = el("input", "bt-weight");
        w.type = "number";
        w.min = "0";
        w.max = "1000";
        w.value = String(t.weight);
        w.setAttribute("aria-label", "Weight of " + t.code);
        w.addEventListener("change", function () {
          var n = parseInt(w.value, 10);
          if (isNaN(n)) { w.value = String(t.weight); return; }
          putTemplate(t.code, { weight: n }, function () { w.value = String(t.weight); });
        });
        wcell.appendChild(w);
      } else {
        wcell.textContent = t.cadence === "milestone" ? "-" : String(t.weight);
      }
      tr.appendChild(wcell);
      tr.appendChild(el("td", null, t.reward || (t.cadence === "milestone" ? "badge only" : "stage gift")));
      tr.appendChild(el("td", null, t.badge || "-"));
      tr.appendChild(el("td", "num", String(t.assigned || 0)));
      var on = el("td");
      if (can("act")) {
        var box = el("input");
        box.type = "checkbox";
        box.checked = !!t.enabled;
        box.setAttribute("aria-label", "Enable " + t.code);
        box.addEventListener("change", function () {
          var want = box.checked;
          putTemplate(t.code, { enabled: want }, function () { box.checked = !want; });
        });
        on.appendChild(box);
      } else {
        on.textContent = t.enabled ? "Yes" : "No";
      }
      tr.appendChild(on);
      body.appendChild(tr);
    });
    var enabled = state.templates.filter(function (t) { return t.enabled; }).length;
    $("bt-templates-note").textContent = list.length + " shown · " + enabled + " of " + state.templates.length + " enabled";
  }

  /* ---------- rewards ---------- */

  function itemText(i) {
    var name = i.type === 10 ? "Zenny" : i.type === 20 ? "Trial Coin G" : i.type === 21 ? "Frontier Points" : "item " + i.id;
    return name + " ×" + i.qty + (i.pick ? " (" + i.pick + ")" : "");
  }

  function rewardEditor(r, tr) {
    var row = el("tr", "bt-edit");
    var cell = el("td");
    cell.colSpan = 6;
    var labelField = el("div", "field");
    var lid = "bt-label-" + r.code;
    var lab = el("label", null, "Label");
    lab.htmlFor = lid;
    labelField.appendChild(lab);
    var label = el("input");
    label.type = "text";
    label.id = lid;
    label.value = r.label || "";
    labelField.appendChild(label);
    cell.appendChild(labelField);
    var itemsField = el("div", "field");
    var iid = "bt-items-" + r.code;
    var il = el("label", null, "Items (JSON)");
    il.htmlFor = iid;
    itemsField.appendChild(il);
    var items = el("textarea");
    items.id = iid;
    items.value = JSON.stringify(r.items, null, 1);
    itemsField.appendChild(items);
    cell.appendChild(itemsField);
    cell.appendChild(el("p", "note-text", "Types: 7 item (id, qty up to 99), 10 zenny, 20 Trial Coin G and 21 Frontier Points (set bonus only). "
      + "At most 5 rows. Leave the label as it is to have it made from the items."));
    var alert = el("p", "form-alert");
    alert.hidden = true;
    alert.setAttribute("role", "alert");
    cell.appendChild(alert);
    var save = el("button", "btn btn-primary btn-small live-action", "Save");
    save.type = "button";
    var cancel = el("button", "ghost-btn small", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", function () { state.editing = null; renderRewards(); });
    save.addEventListener("click", function () {
      var parsed;
      try {
        parsed = JSON.parse(items.value);
        if (!Array.isArray(parsed)) throw new Error("not a list");
      } catch (e) {
        alert.textContent = "Items must be a JSON list, like [{\"type\":7,\"id\":13057,\"qty\":2}].";
        alert.hidden = false;
        return;
      }
      var body = { items: parsed };
      if (label.value.trim() !== (r.label || "")) body.label = label.value.trim();
      save.disabled = true;
      request("/api/admin/bounties/rewards/" + encodeURIComponent(r.code), { method: "PUT", body: body })
        .then(function (saved) {
          state.rewards = state.rewards.map(function (x) { return x.code === r.code ? saved : x; });
          state.editing = null;
          ok("Saved reward " + r.code + ".");
          renderRewards();
        })
        .catch(function (e) {
          save.disabled = false;
          alert.textContent = e.message;
          alert.hidden = false;
        });
    });
    var bar = el("div", "badge-row");
    bar.appendChild(save);
    bar.appendChild(cancel);
    cell.appendChild(bar);
    row.appendChild(cell);
    tr.parentNode.insertBefore(row, tr.nextSibling);
  }

  function renderRewards() {
    var body = $("bt-rewards");
    clear(body);
    var list = state.rewards.filter(function (r) {
      if (state.stage && r.stage !== state.stage) return false;
      if (state.cadence === "milestone") return r.kind === "milestone";
      if (state.cadence === "weekly") return r.kind !== "milestone";
      return true;
    });
    list.forEach(function (r) {
      var tr = el("tr");
      tr.setAttribute("data-reward", r.code);
      tr.appendChild(el("td", null, r.code));
      tr.appendChild(el("td", null, r.stage ? stageName(r.stage) : "-"));
      tr.appendChild(el("td", null, r.kind));
      tr.appendChild(el("td", null, r.label));
      tr.appendChild(el("td", null, (r.items || []).map(itemText).join(", ")));
      var act = el("td");
      if (can("act")) {
        var edit = el("button", "ghost-btn small", "Edit");
        edit.type = "button";
        edit.addEventListener("click", function () {
          state.editing = r.code;
          renderRewards();
        });
        act.appendChild(edit);
      }
      tr.appendChild(act);
      body.appendChild(tr);
      if (state.editing === r.code) rewardEditor(r, tr);
    });
    $("bt-rewards-note").textContent = list.length + " of " + state.rewards.length + " gifts";
  }

  /* ---------- wiring ---------- */

  function loadLists() {
    return Promise.all([request("/api/admin/bounties/templates"), request("/api/admin/bounties/rewards")])
      .then(function (both) {
        state.templates = both[0] || [];
        state.rewards = both[1] || [];
        renderTemplates();
        renderRewards();
      });
  }

  function load() {
    say("bt-alert", "");
    return loadStatus().then(function (s) {
      if (s.tablesReady) return loadLists();
    }).catch(function (e) {
      if (e.status === 404) {
        // an API without the bounty tools: hide the tab, say why if it is open
        var tab = $("tab-bounties");
        if (tab) tab.hidden = true;
        $("bt-main").hidden = true;
        say("bt-missing", "This API has no bounty tools yet.");
        return;
      }
      fail(e);
    });
  }

  function wire() {
    var stage = $("bt-stage");
    STAGES.forEach(function (s) {
      var o = el("option", null, stageName(s));
      o.value = s;
      stage.appendChild(o);
    });
    stage.addEventListener("change", function () {
      state.stage = stage.value;
      renderTemplates();
      renderRewards();
    });
    Array.prototype.forEach.call($("bt-cadence").querySelectorAll(".chip"), function (chip) {
      chip.addEventListener("click", function () {
        state.cadence = chip.getAttribute("data-cadence");
        Array.prototype.forEach.call($("bt-cadence").querySelectorAll(".chip"), function (c) {
          c.setAttribute("aria-pressed", String(c === chip));
        });
        renderTemplates();
        renderRewards();
      });
    });
    $("bt-refresh").addEventListener("click", function () { load(); });
    $("bt-run").addEventListener("click", function () {
      var button = $("bt-run");
      button.disabled = true;
      request("/api/admin/bounties/run", { method: "POST" })
        .then(function (r) {
          ok(r && r.skipped ? "The job did not run: " + (r.reason || "another run holds the lock") + "."
            : "Run done: " + ((r && r.completed) || 0) + " bounties done, " + ((r && r.paid) || 0) + " paid.");
          return load();
        })
        .catch(fail)
        .then(function () { button.disabled = false; });
    });
  }

  window.startAdminBounties = function () {
    if (!started) {
      started = true;
      wire();
    }
    load();
  };
})();
