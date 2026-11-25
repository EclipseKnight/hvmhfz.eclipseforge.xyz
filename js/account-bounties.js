/* Account page, Characters tab: the "Bounties" panel for the character shown in the character view
   (js/account-details.js tells this script which one with the "hv:character" event). Design: hvmhfz_re
   docs/bounties.md (part 283) sections 6 and 7; API README "Bounties".

   GET  /api/account/characters/{id}/bounties          the weekly set(s), the daily, milestones close to done, badges
   POST /api/account/characters/{id}/bounties/{b}/reroll one reroll a character and week (409 {message} when refused)
   PUT  /api/account/characters/{id}/badges              {"shown": [codes]}: up to 3 earned badges for the hunter page

   While the API has no bounties (an older API, or bounties not switched on: 404) or their tables are missing (503)
   the panel stays hidden. Every word from the API is text (textContent). Badges are drawn by js/badges.js. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  var MAX_SHOWN = 3;
  var $ = function (id) { return document.getElementById(id); };
  var panel = $("bounties-panel");
  if (!panel || !window.HvBadges) return;
  var B = window.HvBadges;
  var el = B.el;
  var note = $("bounties-note");
  var body = $("bounties-body");
  var loading = 0;
  var currentId = null;
  var data = null;
  var picked = null;     // the codes picked in the badge picker (null: not changed yet)
  var message = null;    // {ok|error, text} shown at the top once

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function token() { return window.localStorage.getItem(TOKEN_KEY) || ""; }

  function request(path, method, payload) {
    var headers = { Authorization: "Bearer " + token() };
    if (payload !== undefined) headers["Content-Type"] = "application/json";
    return fetch(API + path, { method: method || "GET", headers: headers, cache: "no-store",
      body: payload === undefined ? undefined : JSON.stringify(payload) })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, ok: r.ok, data: d }; });
      });
  }

  function when(iso) {
    if (!iso) return "";
    if (window.HvTime) return HvTime.text(iso, { time: true }) || "";
    var d = new Date(iso);
    return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
  }

  function bar(p, goal, label) {
    var pr = B.progress(p, goal);
    var track = el("div", "bounty-bar");
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", String(Math.max(1, Number(goal) || 1)));
    track.setAttribute("aria-valuenow", String(Math.max(0, Number(p) || 0)));
    track.setAttribute("aria-label", (label || "Progress") + ": " + pr.text);
    var fill = el("span");
    fill.style.width = pr.pct + "%";
    track.appendChild(fill);
    return track;
  }

  function rewardLine(reward) {
    var line = el("p", "bounty-reward");
    line.appendChild(el("span", "bounty-reward-label", "Reward"));
    var items = reward && Array.isArray(reward.items) ? reward.items : [];
    if (!items.length) {
      line.appendChild(document.createTextNode(B.rewardText(reward) || "a badge"));
      return line;
    }
    items.forEach(function (item, i) {
      var part = el("span", "bounty-reward-item");
      if (item.type === 7 && item.id && window.HvGameIcons) part.appendChild(HvGameIcons.itemIcon({ id: item.id }, "gi-small"));
      part.appendChild(document.createTextNode(B.rewardText({ items: [item] }) + (i < items.length - 1 ? "," : "")));
      line.appendChild(part);
    });
    return line;
  }

  function bountyCard(b, rerollsLeft) {
    var card = el("li", "bounty" + (b.cadence === "daily" ? " is-daily" : "") + (b.state === "done" ? " is-done" : "")
      + (b.state === "expired" ? " is-expired" : ""));
    card.setAttribute("data-bounty", String(b.id));
    var top = el("div", "bounty-top");
    top.appendChild(el("p", "bounty-title", b.title || "Bounty"));
    top.appendChild(el("span", "bounty-size", b.cadence === "daily" ? "Daily" : B.sizeName(b.size)));
    card.appendChild(top);
    card.appendChild(bar(b.progress, b.goal, b.title));
    var meta = el("div", "bounty-meta");
    meta.appendChild(el("span", "bounty-count", B.progress(b.progress, b.goal).text));
    if (b.state === "open") meta.appendChild(el("span", "bounty-left", B.timeLeft(b.expiresAt)));
    else if (b.state === "done") meta.appendChild(el("span", null, "Done" + (b.doneAt ? " " + when(b.doneAt) : "")));
    else if (b.state === "expired") meta.appendChild(el("span", null, "Expired"));
    card.appendChild(meta);
    if (b.reward) card.appendChild(rewardLine(b.reward));
    var state = B.rewardState(b);
    if (state) {
      var s = el("p", "bounty-state" + (b.rewardState === "held" ? " is-held" : ""), state);
      if (b.rewardState === "paid" && !b.claimed && b.giftDeadline) s.textContent += ", until " + when(b.giftDeadline);
      card.appendChild(s);
    }
    if (b.cadence === "weekly" && b.state === "open" && rerollsLeft > 0) {
      var actions = el("div", "bounty-actions");
      var button = el("button", "ghost-btn small", "Reroll");
      button.type = "button";
      button.setAttribute("data-reroll", String(b.id));
      button.title = "Swap this bounty for another of the same size (one reroll a week)";
      var armed = false, timer = null;
      button.addEventListener("click", function () {
        if (!armed) {
          armed = true;
          button.textContent = "Swap it? Click again";
          timer = setTimeout(function () { armed = false; button.textContent = "Reroll"; }, 5000);
          return;
        }
        clearTimeout(timer);
        reroll(b, button);
      });
      actions.appendChild(button);
      card.appendChild(actions);
    }
    return card;
  }

  function section(title, noteText) {
    var s = el("div", "bounty-section");
    s.appendChild(el("h3", null, title));
    if (noteText) s.appendChild(el("p", "bounty-section-note", noteText));
    return s;
  }

  function render() {
    var d = data || {};
    clear(body);
    note.textContent = d.characterName || "";
    if (message) {
      body.appendChild(el("p", message.ok ? "bounty-ok" : "form-alert", message.text));
      if (!message.ok) body.lastChild.setAttribute("role", "alert");
    }

    var head = el("p", "bounty-head-line");
    if (d.stage) {
      var stage = el("span");
      stage.appendChild(document.createTextNode("Stage: "));
      var link = el("a", null, B.stageName(d.stage));
      link.href = "/guide-frontier-progression.html#" + encodeURIComponent(d.stage);
      stage.appendChild(link);
      head.appendChild(stage);
    }
    head.appendChild(el("span", "bounty-rerolls", (d.rerollsLeft > 0 ? "1 reroll left this week" : "Reroll used this week")));
    body.appendChild(head);

    // today's daily
    var daily = section("Today's bounty", "A new one every day at 00:00 UTC. Daily bounties cannot be rerolled.");
    var dl = el("ul", "bounty-list");
    if (d.daily) dl.appendChild(bountyCard(d.daily, 0));
    else daily.appendChild(el("p", "note-text", "Your daily bounty appears after your next login or quest today."));
    if (d.daily) daily.appendChild(dl);
    body.appendChild(daily);

    // the weekly set(s)
    var sets = Array.isArray(d.weekly) ? d.weekly : [];
    if (!sets.length) {
      var none = section("This week's bounties");
      none.appendChild(el("p", "note-text", "Your four bounties for this week appear after your next login or quest. A new set starts every Monday at 00:00 UTC."));
      body.appendChild(none);
    }
    sets.forEach(function (set) {
      var title = set.current ? "This week's bounties" : "Last week's bounties";
      var line = (Number(set.done) || 0) + " of " + (Number(set.total) || 0) + " done";
      line += set.current ? ". Finish all four for the weekly set bonus (once per account)." : ". Still open: " + B.timeLeft(set.expiresAt) + ".";
      var s = section(title, line);
      s.setAttribute("data-period", String(set.period || ""));
      var list = el("ul", "bounty-list");
      (set.bounties || []).forEach(function (b) { list.appendChild(bountyCard(b, d.rerollsLeft)); });
      s.appendChild(list);
      body.appendChild(s);
    });
    if (sets.length) {
      body.appendChild(el("p", "note-text", "One free reroll per character each week swaps any open weekly bounty for another of the same size. "
        + "Each set stays open for 14 days. Progress updates every few minutes after a quest."));
    }

    // milestones
    var ms = d.milestones || {};
    var msSec = section("Milestones", (Number(ms.done) || 0) + " / " + (Number(ms.total) || 0)
      + " done. Each one earns a badge for good; many also send a reward.");
    var near = Array.isArray(ms.near) ? ms.near : [];
    if (near.length) {
      var ml = el("ul", "bounty-milestones");
      near.forEach(function (m) {
        var li = el("li");
        li.appendChild(el("span", "bounty-ms-title", m.title || ""));
        li.appendChild(el("span", "bounty-ms-count", B.progress(m.progress, m.goal).text));
        li.appendChild(bar(m.progress, m.goal, m.title));
        ml.appendChild(li);
      });
      msSec.appendChild(ml);
    }
    var board = el("p", "note-text");
    var boardLink = el("a", null, "Every badge on the achievement board");
    boardLink.href = "/achievements.html";
    board.appendChild(boardLink);
    msSec.appendChild(board);
    body.appendChild(msSec);

    body.appendChild(badgeSection(Array.isArray(d.badges) ? d.badges : []));
  }

  // The badges earned, and the picker: up to 3 to show on the hunter page and card, in the order picked.
  function badgeSection(badges) {
    var s = section("Badges", badges.length
      ? "Pick up to " + MAX_SHOWN + " to show on your hunter page and hunter card, in the order you pick them. With none picked, your 3 rarest show."
      : "No badges yet. Reach a milestone to earn your first.");
    if (!badges.length) return s;
    var chosen = picked || badges.filter(function (b) { return b.shownSlot; })
      .sort(function (a, b) { return a.shownSlot - b.shownSlot; }).map(function (b) { return b.code; });
    var shelf = el("ul", "badge-shelf");
    shelf.setAttribute("aria-label", "Badges earned");
    var limit = el("p", "form-alert", "");
    limit.hidden = true;
    limit.setAttribute("role", "alert");
    badges.forEach(function (b) {
      var li = el("li");
      var btn = el("button", "badge-pick");
      btn.type = "button";
      btn.setAttribute("data-badge", b.code);
      var at = chosen.indexOf(b.code);
      btn.setAttribute("aria-pressed", at >= 0 ? "true" : "false");
      btn.appendChild(B.node(b, "md"));
      btn.appendChild(el("span", "badge-pick-name", b.name || b.code));
      btn.appendChild(el("span", "note-text", B.tierName(b)));
      if (at >= 0) btn.appendChild(el("span", "badge-pick-slot", String(at + 1)));
      btn.title = (b.name || b.code) + (b.earnedAt ? " · earned " + when(b.earnedAt) : "");
      btn.addEventListener("click", function () {
        var list = chosen.slice();
        var i = list.indexOf(b.code);
        if (i >= 0) list.splice(i, 1);
        else if (list.length >= MAX_SHOWN) {
          limit.textContent = "Up to " + MAX_SHOWN + " badges can show. Take one off first.";
          limit.hidden = false;
          return;
        } else list.push(b.code);
        picked = list;
        message = null;
        render();
        var again = body.querySelector('[data-badge="' + b.code + '"]');
        if (again) again.focus();
      });
      li.appendChild(btn);
      shelf.appendChild(li);
    });
    s.appendChild(shelf);
    s.appendChild(limit);
    var actions = el("div", "bounty-actions");
    var save = el("button", "btn btn-primary btn-small", "Save shown badges");
    save.type = "button";
    save.id = "badges-save";
    save.disabled = picked === null;
    save.addEventListener("click", function () { saveShown(chosen, save); });
    actions.appendChild(save);
    var rarest = el("button", "ghost-btn small", "Show my rarest");
    rarest.type = "button";
    rarest.id = "badges-rarest";
    rarest.addEventListener("click", function () { saveShown([], rarest); });
    actions.appendChild(rarest);
    if (currentId) {
      var view = el("a", "ghost-btn small", "See my hunter page");
      view.href = "/hunters.html?id=" + encodeURIComponent(currentId);
      actions.appendChild(view);
    }
    s.appendChild(actions);
    return s;
  }

  function saveShown(codes, button) {
    var id = currentId;
    button.disabled = true;
    button.textContent = "Saving";
    request("/api/account/characters/" + encodeURIComponent(id) + "/badges", "PUT", { shown: codes }).then(function (r) {
      if (id !== currentId) return;
      if (r.ok && r.data) {
        var slots = {};
        (r.data.badges || []).forEach(function (b) { slots[b.code] = b.shownSlot; });
        (data.badges || []).forEach(function (b) { b.shownSlot = slots[b.code] === undefined ? null : slots[b.code]; });
        picked = null;
        message = { ok: true, text: codes.length ? "Saved: your hunter page shows these badges." : "Saved: your hunter page shows your 3 rarest badges." };
      } else {
        message = { ok: false, text: (r.data && r.data.message) || "Could not save the badges right now." };
      }
      render();
    }).catch(function () {
      message = { ok: false, text: "Could not save the badges right now." };
      render();
    });
  }

  function reroll(b, button) {
    var id = currentId;
    button.disabled = true;
    button.textContent = "Rerolling";
    request("/api/account/characters/" + encodeURIComponent(id) + "/bounties/" + encodeURIComponent(b.id) + "/reroll", "POST")
      .then(function (r) {
        if (id !== currentId) return;
        if (r.ok && r.data) {
          data = r.data;
          message = { ok: true, text: "Rerolled \"" + (b.title || "the bounty") + "\". Your new bounty is in its place." };
        } else if (r.status === 409 || r.status === 400) {
          message = { ok: false, text: (r.data && r.data.message) || "That bounty cannot be rerolled." };
          if (data) data.rerollsLeft = /reroll for this week is used/i.test(message.text) ? 0 : data.rerollsLeft;
        } else {
          message = { ok: false, text: "Could not reroll right now. Try again in a moment." };
        }
        render();
      })
      .catch(function () {
        message = { ok: false, text: "Could not reroll right now. Try again in a moment." };
        render();
      });
  }

  function failed(text, retry) {
    clear(body);
    note.textContent = "";
    body.appendChild(el("p", "form-alert", text));
    if (retry) {
      var button = el("button", "ghost-btn small", "Try again");
      button.type = "button";
      button.addEventListener("click", function () { load(currentId); });
      body.appendChild(button);
    }
  }

  function load(id) {
    if (!id || !token()) return;
    var ticket = ++loading;
    if (String(id) !== currentId) { picked = null; message = null; }
    currentId = String(id);
    note.textContent = "loading";
    clear(body);
    body.appendChild(el("span", "skeleton-line w80"));
    request("/api/account/characters/" + encodeURIComponent(id) + "/bounties").then(function (r) {
      if (ticket !== loading) return;
      // 404: no bounties on this API (or not this account's character); 503: their tables are not set up
      if (r.status === 404 || r.status === 503) { panel.hidden = true; return; }
      panel.hidden = false;
      if (r.status === 401) { failed("Your sign-in ran out. Sign in again to see your bounties."); return; }
      if (!r.ok || !r.data) { failed("Could not load the bounties right now.", true); return; }
      data = r.data;
      render();
    }).catch(function () {
      if (ticket !== loading) return;
      // a network failure before the first answer: stay hidden rather than show an empty card
      if (panel.hidden) return;
      failed("Could not load the bounties right now.", true);
    });
  }

  document.addEventListener("hv:character", function (event) { load(event.detail && event.detail.id); });
})();
