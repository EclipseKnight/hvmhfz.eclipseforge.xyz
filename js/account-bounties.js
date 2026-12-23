/* Account page, Characters tab: the "Bounties" panel for the character shown in the character view
   (js/account-details.js tells this script which one with the "hv:character" event). Design: hvmhfz_re
   docs/bounties.md (part 283) sections 6 and 7; API README "Bounties".

   GET  /api/account/characters/{id}/bounties          the weekly set(s), the daily, milestones close to done, badges
   POST /api/account/characters/{id}/bounties/{b}/reroll one reroll a character and week (409 {message} when refused)
   PUT  /api/account/characters/{id}/badges              {"shown": [codes]}: up to 3 earned badges for the hunter page

   With picking on (the answer's "picking": true; design mhfz docs/bounty-ingame.md 3.3, hvmhfz_re docs/bounties.md
   8.3) the daily and weekly parts are drawn from "slots" instead: each slot's offers with their progress, the pick,
   the lock, and
   POST /api/account/characters/{id}/bounties/pick   {cadence, period, slot, offerId}
   POST /api/account/characters/{id}/bounties/reroll {period, slot}: one slot reroll a character and week
   Both answer the bounties (200) or a refusal 409 {message, answer} (429 for "rate"); the answer shows as a short
   line in that slot, and "changed" gets the card again. With picking off the one-bounty-per-slot view is as before.

   While gacha bounties are on, the answer has "gacha" {minGr, eligible, sets}: the days' sets still open (up to 3,
   today's first), each {period, current, endsAt, done, total, slots, bonus {reward, state, giftId, claimed}}. They get
   a box of their own. Without the field (the switch is off) the panel has no word about them; a hunter under minGr
   sees no box either.

   While the API has no bounties (an older API, or bounties not switched on: 404) or their tables are missing (503)
   the panel stays hidden. Every word from the API is text (textContent). Badges are drawn by js/badges.js. */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  var MAX_SHOWN = 3;
  var CUFF_TOKEN = 12452; // the API's item list may still call it by its old name, "Rusty Coin"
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
  var slotMsg = null;    // picking: {key, ok, text}, the answer of the last pick or reroll, shown in that slot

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
      part.appendChild(document.createTextNode(B.rewardText({ items: [item.id === CUFF_TOKEN ? Object.assign({}, item, { name: "Cuff Token" }) : item] }) + (i < items.length - 1 ? "," : "")));
      line.appendChild(part);
    });
    return line;
  }

  // Monster names: Current / Official (js/names.js): a bounty's title ("Hunt 3 Volganos") follows the switch.
  function shown(text) { return window.HvNames && text ? window.HvNames.show(text) : text; }

  function bountyCard(b, rerollsLeft) {
    var card = el("li", "bounty" + (b.cadence === "daily" ? " is-daily" : "") + (b.state === "done" ? " is-done" : "")
      + (b.state === "expired" ? " is-expired" : ""));
    card.setAttribute("data-bounty", String(b.id));
    var top = el("div", "bounty-top");
    top.appendChild(el("p", "bounty-title", shown(b.title) || "Bounty"));
    top.appendChild(el("span", "bounty-size", b.cadence === "daily" ? "Daily" : b.cadence === "gacha" ? "Gacha" : B.sizeName(b.size)));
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
    var picking = d.picking === true && Array.isArray(d.slots);
    head.appendChild(el("span", "bounty-rerolls", picking
      ? (d.rerollsLeft > 0 ? d.rerollsLeft + " slot reroll left this week" : "Slot reroll used this week (a new one on Monday)")
      : (d.rerollsLeft > 0 ? "1 reroll left this week" : "Reroll used this week")));
    body.appendChild(head);

    if (picking) renderSlots(d);
    else renderSets(d);
    renderRest(d);
  }

  // Without picking: the daily and the weekly sets, one bounty per slot.
  function renderSets(d) {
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
      none.appendChild(el("p", "note-text", "Your bounties for this week appear after your next login or quest. A new set starts every Monday at 00:00 UTC."));
      body.appendChild(none);
    }
    sets.forEach(function (set) {
      var title = set.current ? "This week's bounties" : "Last week's bounties";
      var line = (Number(set.done) || 0) + " of " + (Number(set.total) || 0) + " done";
      if (set.bonusTotal != null && Number(set.bonusTotal) !== Number(set.total))
        line += " (set bonus: " + (Number(set.bonusDone) || 0) + " of " + Number(set.bonusTotal) + ")";
      line += set.current ? ". Finish the four Easy, Medium and open bounties for the weekly set bonus (once per account); the Hard one is optional." : ". Still open: " + B.timeLeft(set.expiresAt) + ".";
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
  }

  // ---- picking (API "picking": true; design mhfz docs/bounty-ingame.md 3.3): each slot's offers, pick, lock, reroll ----

  function slotKey(s) { return s.cadence + " " + s.period + " " + s.slot; }

  // the slot's line under its offers: the answer of the last pick or reroll there, else what the slot's state means
  function slotHint(s) {
    if (s.state === "done") return B.rewardState({ state: "done", rewardState: s.pick && s.pick.rewardState, claimed: false }) || "Done";
    if (s.state === "expired") return "Expired.";
    if (s.locked) return "Locked: it has progress.";
    if (!s.pick) return "No pick yet: progress on an offer picks it.";
    return s.pick.pickedBy === "auto" ? "Picked by your progress. Change it until it has progress." : "Change it until it has progress.";
  }

  function offerRow(s, o, canPick) {
    var picked = o.state === "picked" || (s.pick && s.pick.offerId === o.offerId);
    var li = el("li", "offer" + (picked ? " is-picked" : "") + (o.state === "dropped" ? " is-dropped" : ""));
    li.setAttribute("data-offer", String(o.offerId));
    li.appendChild(el("p", "offer-title", shown(o.title) || "Bounty"));
    // a pick carries the real progress; an offer's own is the shadow count since the period began
    var p = picked && s.pick ? s.pick.progress : o.progress;
    var goal = picked && s.pick ? s.pick.goal : o.goal;
    var prog = el("div", "offer-progress");
    prog.appendChild(bar(p, goal, o.title));
    prog.appendChild(el("span", "bounty-count", B.progress(p, goal).text));
    li.appendChild(prog);
    if (o.reward) li.appendChild(el("p", "offer-reward", "Reward: " + o.reward));
    if (canPick) {
      var button = el("button", "ghost-btn small offer-pick", picked ? "Picked" : "Pick");
      button.type = "button";
      button.setAttribute("data-pick", String(o.offerId));
      button.setAttribute("aria-pressed", picked ? "true" : "false");
      button.setAttribute("aria-label", (picked ? "Picked: " : "Pick: ") + (o.title || "this offer"));
      button.addEventListener("click", function () { if (!picked) pick(s, o, button); });
      li.appendChild(button);
    } else {
      // the same box as the button, so a slot that locks keeps its shape
      li.appendChild(el("span", "offer-tag", picked ? "Picked" : o.state === "dropped" ? "Dropped" : ""));
    }
    return li;
  }

  function slotCard(s, rerollsLeft) {
    var key = slotKey(s);
    var card = el("li", "bounty bounty-slot" + (s.cadence === "daily" ? " is-daily" : "") + (s.state === "done" ? " is-done" : "")
      + (s.state === "expired" ? " is-expired" : "") + (s.locked ? " is-locked" : ""));
    card.setAttribute("data-slot", key);
    card.tabIndex = -1;
    var top = el("div", "bounty-top");
    var name = s.cadence === "daily" ? "Daily" : "Slot " + s.slot + " · " + B.sizeName(s.size);
    top.appendChild(el("p", "bounty-title slot-name", name));
    var tag = s.state === "done" ? "Done" : s.state === "expired" ? "Expired" : s.locked ? "Locked" : s.pick ? "Picked" : "Pick one";
    top.appendChild(el("span", "bounty-size slot-state", tag));
    card.appendChild(top);
    var open = !s.locked && (s.state === "unpicked" || s.state === "open");
    var offers = Array.isArray(s.offers) ? s.offers : [];
    var list = el("ul", "offer-list");
    list.setAttribute("aria-label", name + " offers");
    offers.forEach(function (o) { list.appendChild(offerRow(s, o, open)); });
    // a set made before picking: its one bounty, no offers
    if (!offers.length && s.pick) {
      list.appendChild(offerRow(s, { offerId: s.pick.offerId, title: s.pick.title, progress: s.pick.progress, goal: s.pick.goal,
        reward: s.pick.reward, state: "picked" }, false));
    }
    card.appendChild(list);
    var foot = el("div", "slot-foot");
    if (s.state === "open" || s.state === "unpicked") {
      foot.appendChild(el("span", "bounty-left", B.timeLeft(s.expiresAt)));
    }
    var msg = slotMsg && slotMsg.key === key ? slotMsg : null;
    var line = el("p", "slot-msg" + (msg ? (msg.ok ? " is-ok" : " is-refused") : ""), msg ? msg.text : slotHint(s));
    line.setAttribute("aria-live", "polite");
    foot.appendChild(line);
    card.appendChild(foot);
    if (s.cadence === "weekly" && open && rerollsLeft > 0) {
      var actions = el("div", "bounty-actions");
      var button = el("button", "ghost-btn small", "Reroll offers");
      button.type = "button";
      button.setAttribute("data-slot-reroll", key);
      button.title = "Swap this slot's offers for new ones of the same size (one slot reroll a week)";
      var armed = false, timer = null;
      button.addEventListener("click", function () {
        if (!armed) {
          armed = true;
          button.textContent = "New offers? Click again";
          timer = setTimeout(function () { armed = false; button.textContent = "Reroll offers"; }, 5000);
          return;
        }
        clearTimeout(timer);
        rerollSlot(s, button);
      });
      actions.appendChild(button);
      card.appendChild(actions);
    }
    return card;
  }

  function renderSlots(d) {
    var slots = d.slots;
    var daily = slots.filter(function (s) { return s.cadence === "daily"; });
    var thisWeek = slots.filter(function (s) { return s.cadence === "weekly" && s.current; });
    var lastWeek = slots.filter(function (s) { return s.cadence === "weekly" && !s.current; });
    var done = function (list) { return list.filter(function (s) { return s.state === "done"; }).length; };

    var ds = section("Today's bounty", "Pick one of two. A new pair every day at 00:00 UTC. Daily bounties cannot be rerolled.");
    if (daily.length) {
      var dl = el("ul", "bounty-list slot-list");
      daily.forEach(function (s) { dl.appendChild(slotCard(s, 0)); });
      ds.appendChild(dl);
    } else ds.appendChild(el("p", "note-text", "Your daily offers appear after your next login or quest today."));
    body.appendChild(ds);

    var ws = section("This week's bounties", thisWeek.length
      ? done(thisWeek) + " of " + thisWeek.length + " done. Pick one offer in each slot; finish the four Easy, Medium and open bounties for the weekly set bonus (once per account). The Hard bounty is optional and pays more."
      : null);
    ws.setAttribute("data-period", String(d.week || ""));
    if (thisWeek.length) {
      var wl = el("ul", "bounty-list slot-list");
      thisWeek.forEach(function (s) { wl.appendChild(slotCard(s, d.rerollsLeft)); });
      ws.appendChild(wl);
    } else ws.appendChild(el("p", "note-text", "Your offers for this week appear after your next login or quest. A new set starts every Monday at 00:00 UTC."));
    body.appendChild(ws);

    if (lastWeek.length) {
      var ls = section("Last week's bounties", done(lastWeek) + " of " + lastWeek.length + " done. Still open: "
        + B.timeLeft(lastWeek[0].expiresAt) + ". The same rules apply until it ends.");
      ls.setAttribute("data-period", String(lastWeek[0].period || ""));
      var ll = el("ul", "bounty-list slot-list");
      lastWeek.forEach(function (s) { ll.appendChild(slotCard(s, d.rerollsLeft)); });
      ls.appendChild(ll);
      body.appendChild(ls);
    }
    body.appendChild(el("p", "note-text", "Pick or change an offer until your pick has progress; then the slot locks for that set. "
      + "Progress on any offer counts from the start of the week, so picking one you already played takes its progress. "
      + "One slot reroll per character each week swaps an unlocked slot's offers for new ones. Progress updates every few minutes after a quest."));
  }

  // ---- gacha bounties (API "gacha", only sent while they are on) ----

  // "2026-12-22" -> "22 December": the sets go by the UTC day, so no change to the viewer's zone
  function dayName(period) {
    var d = new Date(period + "T00:00:00Z");
    return isNaN(d.getTime()) ? String(period) : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  }

  function gachaSet(set) {
    var box = el("div", "gacha-set");
    box.setAttribute("data-gacha", String(set.period || ""));
    box.appendChild(el("h4", null, set.current ? "Today's set" : "Set of " + dayName(set.period)));
    box.appendChild(el("p", "bounty-section-note", (Number(set.done) || 0) + " of " + (Number(set.total) || 0) + " done. Ends "
      + when(set.endsAt) + " (" + B.timeLeft(set.endsAt) + ")."));
    var list = el("ul", "bounty-list");
    (set.slots || []).forEach(function (b) { list.appendChild(bountyCard(b, 0)); });
    box.appendChild(list);
    var bonus = set.bonus;
    if (bonus && bonus.reward) {
      var row = el("div", "gacha-bonus" + (bonus.state === "open" ? "" : " is-done"));
      row.appendChild(el("p", "bounty-title", "Bonus for all three"));
      row.appendChild(rewardLine(bonus.reward));
      if (bonus.state !== "open") {
        row.appendChild(el("p", "bounty-state" + (bonus.state === "held" ? " is-held" : ""),
          B.rewardState({ state: "done", rewardState: bonus.state, claimed: bonus.claimed })));
      }
      box.appendChild(row);
    }
    return box;
  }

  function renderGacha(g) {
    var sets = g && Array.isArray(g.sets) ? g.sets : [];
    if (!g || (!g.eligible && !sets.length)) return;
    var s = section("Gacha bounties", "3 a day for hunters of GR " + (Number(g.minGr) || 700) + " and up. Each one pays 1 Cuff Token, "
      + "and all three of a day's set pay 2 more. Each day's set stays open for 3 days.");
    s.classList.add("bounty-gacha");
    if (!sets.some(function (set) { return set.current; })) {
      s.appendChild(el("p", "note-text", "Today's set appears after your next login or quest today."));
    }
    sets.forEach(function (set) { s.appendChild(gachaSet(set)); });
    s.appendChild(el("p", "note-text", "Does your game call the item \"Rusty Coin\"? That is the Cuff Token's old name."));
    body.appendChild(s);
  }

  // Gacha bounties, milestones and badges: the same with or without picking.
  function renderRest(d) {
    renderGacha(d.gacha);

    // milestones
    var ms = d.milestones || {};
    var msSec = section("Milestones", (Number(ms.done) || 0) + " / " + (Number(ms.total) || 0)
      + " done. Each one earns a badge for good; many also send a reward.");
    var near = Array.isArray(ms.near) ? ms.near : [];
    if (near.length) {
      var ml = el("ul", "bounty-milestones");
      near.forEach(function (m) {
        var li = el("li");
        li.appendChild(el("span", "bounty-ms-title", shown(m.title) || ""));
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

  // A refusal of a pick or reroll (409 {message, answer}, 429 for "rate") as one short plain line.
  function refusal(r) {
    var answer = r.data && r.data.answer;
    var said = (r.data && r.data.message) || "";
    if (answer === "locked") return "Locked: this slot has progress, so it stays for this set.";
    if (answer === "no_reroll") {
      if (/used/i.test(said)) return "Your slot reroll for this week is used.";
      if (/daily/i.test(said)) return "Daily bounties cannot be rerolled.";
      return "No other offers can take this slot's place.";
    }
    if (answer === "expired") return "This set has ended, so it cannot change.";
    if (answer === "rate" || r.status === 429) return "Too many changes. Wait a minute and try again.";
    if (answer === "changed") return "This slot changed elsewhere. Here it is as it is now.";
    if (answer === "disabled") return "Picking is switched off right now.";
    return said || "Could not save that right now. Try again in a moment.";
  }

  // Draws the answer and puts the keyboard focus back where it was: the offer's button, else the slot.
  function redraw(key, focusSel) {
    render();
    var card = body.querySelector('[data-slot="' + key + '"]');
    var target = card && focusSel ? card.querySelector(focusSel) : null;
    if (target) target.focus({ preventScroll: true });
    else if (card) card.focus({ preventScroll: true });
  }

  // "changed": the card is out of date; get it again without the loading skeleton (no jump), then say so.
  function refresh(key, text) {
    var id = currentId;
    request("/api/account/characters/" + encodeURIComponent(id) + "/bounties").then(function (r) {
      if (id !== currentId) return;
      if (r.ok && r.data) data = r.data;
      slotMsg = { key: key, ok: false, text: text };
      redraw(key, null);
    }).catch(function () {
      slotMsg = { key: key, ok: false, text: "This slot changed elsewhere. Reload the page to see it." };
      redraw(key, null);
    });
  }

  // POST .../bounties/pick and .../bounties/reroll: 200 the bounties, else a refusal.
  function slotAction(s, path, payload, button, busy, done) {
    var id = currentId, key = slotKey(s);
    var card = button.closest(".bounty-slot");
    if (card) Array.prototype.forEach.call(card.querySelectorAll("button"), function (b) { b.disabled = true; });
    button.textContent = busy;
    request("/api/account/characters/" + encodeURIComponent(id) + "/bounties/" + path, "POST", payload).then(function (r) {
      if (id !== currentId) return;
      if (r.ok && r.data) {
        data = r.data;
        slotMsg = { key: key, ok: true, text: done };
        redraw(key, payload.offerId ? '[data-pick="' + payload.offerId + '"]' : null);
        return;
      }
      var text = refusal(r);
      if (r.data && r.data.answer === "changed") { refresh(key, text); return; }
      if (r.data && r.data.answer === "no_reroll" && /used/i.test(r.data.message || "") && data) data.rerollsLeft = 0;
      if (r.data && r.data.answer === "locked" && data) s.locked = true;
      slotMsg = { key: key, ok: false, text: text };
      redraw(key, payload.offerId ? '[data-pick="' + payload.offerId + '"]' : null);
    }).catch(function () {
      slotMsg = { key: key, ok: false, text: "Could not save that right now. Try again in a moment." };
      redraw(key, payload.offerId ? '[data-pick="' + payload.offerId + '"]' : null);
    });
  }

  function pick(s, o, button) {
    slotAction(s, "pick", { cadence: s.cadence, period: s.period, slot: s.slot, offerId: o.offerId }, button, "Saving",
      "Picked: " + (o.title || "this offer") + ".");
  }

  function rerollSlot(s, button) {
    slotAction(s, "reroll", { period: s.period, slot: s.slot }, button, "Rerolling", "New offers for this slot. Pick one.");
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
    if (String(id) !== currentId) { picked = null; message = null; slotMsg = null; }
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
