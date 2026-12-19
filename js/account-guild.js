/* The Guild part of the character view on the account page: one card per guild (redesign 19 Dec 2026; API README
   "Guild management"). js/account.js loads GET /api/account/guilds and calls card(guild) for each guild; this file
   draws the card, top to bottom:
   - head: name, comment, badges (guild rank from rank RP, "N of LIMIT members", Recruiting / Not recruiting,
     "You: <role>"), and one line saying what the account may do here (the same roles as in game);
   - Applications (canRecruit: leader, sub-leaders, manage right), first because it is the part that waits for
     someone: one compact card per applicant (HR, GR, weapon, last login, applied) with Accept and Deny
     (POST .../applications/{charId}/accept or /deny; the API checks the member limit and sends the game's mail),
     and for the leader (canClearStale) "Deny applications older than N days" (POST .../applications/clear-stale);
   - Settings: the recruiting switch (canRecruit: PUT /api/account/guilds/{id}/recruiting) and the comment
     (canEditComment: leader, sub-leaders: PUT .../comment, with a Shift-JIS byte count; the API checks the real
     limit: 96 bytes, no line breaks, only characters the game can show);
   - Members: a compact row per member, leader first, then sub-leaders, recruiters and members (API order inside
     each), with the online dot, role, HR / GR / SC Rank / weapon, last login, joined and RP; the page's member
     search filters these rows (filter());
   - Guild record (RP, leader, founded, room) and "Done in game" (kick, promote, hand over, mottos, leave: no website
     endpoint yet), both folded.
   Destructive actions ask first (window.confirm). After a change the tab reloads (window.HvAccountGuilds.reload) and
   the API's message, or its refusal as an error, shows on that guild's card.
   The "My applications" panel lists the account's own pending applications (GET /api/account/guild-applications)
   with Withdraw (DELETE /api/account/guild-applications/{guildId}/{charId}); it is hidden when there are none. */
(function () {
  "use strict";

  var flash = {};   // guild id -> {text, error}: the last action's message, shown after the reload

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  // A date as a <time> (viewer zone, UTC on hover) when js/time.js is loaded, else text; "-" when missing.
  function dateText(value, dayOnly) {
    if (!value) return "-";
    var d = new Date(value);
    if (isNaN(d.getTime())) return "-";
    if (window.HvTime) return HvTime.node(value, dayOnly ? { time: false } : undefined);
    return new Intl.DateTimeFormat(undefined, dayOnly ? { dateStyle: "medium" } : { dateStyle: "medium", timeStyle: "short" }).format(d);
  }

  // Appends text and nodes in order (a date may be either).
  function put(parent) {
    for (var i = 1; i < arguments.length; i++) {
      var part = arguments[i];
      if (part === null || part === undefined || part === "") continue;
      parent.appendChild(part.nodeType ? part : document.createTextNode(String(part)));
    }
    return parent;
  }

  function num(value) {
    return value === null || value === undefined ? "-" : String(value);
  }

  // Stored HR as the game shows it: "HR100 (HR4)" (js/hr.js); "HR <n>" when hr.js is missing.
  function hrText(value) {
    return window.HvHr && HvHr.label(value) || "HR " + num(value);
  }

  // Bytes in Shift-JIS as the game counts them: ASCII and half-width katakana 1, the rest 2.
  function sjisBytes(text) {
    var n = 0;
    for (var i = 0; i < text.length; i++) {
      var c = text.codePointAt(i);
      if (c > 0xffff) i++;
      n += c < 0x80 || (c >= 0xff61 && c <= 0xff9f) ? 1 : 2;
    }
    return n;
  }

  var COMMENT_BYTES = 96;

  /* The guild's rank from its rank RP: the API's GuildRules.rank (Erupe Guild.Rank for ZZ). Game data, fixed. */
  var RANK_RP = [24, 48, 96, 144, 192, 240, 288, 360, 432, 504, 600, 696, 792, 888, 984, 1080, 1200];
  function guildRank(rankRp) {
    var rp = Number(rankRp) || 0;
    for (var i = 0; i < RANK_RP.length; i++) if (rp < RANK_RP[i]) return i;
    return RANK_RP.length;
  }

  var ROLE_ORDER = { "Leader": 0, "Sub-leader": 1, "Recruiter": 2 };

  function api() {
    return window.HvAccountGuilds;
  }

  function onlineDot() {
    var dot = el("span", "online-dot");
    dot.title = "Online now";
    dot.appendChild(el("span", "visually-hidden", "Online now"));
    return dot;
  }

  function hunterLink(id, name) {
    var link = el("a", null, name || "Unknown");
    link.href = "/hunters.html?id=" + id;
    return link;
  }

  /* ---------- actions ---------- */

  // Runs one change: the card's controls are off while it runs, the pressed button says what it does; then the
  // tab reloads and the API's message shows on the card.
  function send(guildId, path, method, body, button, doing) {
    var a = api();
    if (!a) return Promise.reject(new Error("not ready"));
    var card = button && button.closest(".guild-card");
    if (card) busy(card, true);
    if (button && doing) button.textContent = doing;
    return a.request(path, {
      method: method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    }).then(function (data) {
      flash[guildId] = { text: (data && data.message) || "Saved.", error: false };
    }, function (error) {
      if (error.message === "unauthenticated") throw error;
      flash[guildId] = { text: error.serverMessage || "That did not work (no answer from the server). Try again in a moment.", error: true };
    }).then(function () {
      loadOwnApplications();
      return a.reload();
    }).then(function () {
      var status = document.querySelector('.guild-card[data-guild="' + guildId + '"] .guild-manage-status');
      if (status && status.textContent && status.scrollIntoView) status.scrollIntoView({ block: "nearest" });
    }).catch(function (error) {
      if (card && card.isConnected) busy(card, false);
      throw error;
    });
  }

  function busy(root, on) {
    root.querySelectorAll("button, input, select").forEach(function (node) { node.disabled = on; });
    root.setAttribute("aria-busy", on ? "true" : "false");
  }

  function quiet() { /* the message is already on the card */ }

  /* ---------- the card ---------- */

  function card(guild) {
    var article = el("article", "guild-card");
    article.dataset.guild = String(guild.id);
    var members = guild.members || [];

    var head = el("div", "guild-head");
    var title = el("div", "guild-title");
    title.appendChild(el("h3", null, guild.name || "Unnamed guild"));
    if (guild.comment) title.appendChild(el("p", "guild-comment", guild.comment));
    head.appendChild(title);
    var badges = el("div", "badge-row");
    badges.appendChild(el("span", "badge", "Rank " + guildRank(guild.rankRp)));
    badges.appendChild(el("span", "badge", members.length + (guild.memberLimit ? " of " + guild.memberLimit : "") + " members"));
    badges.appendChild(guild.recruiting ? el("span", "badge good", "Recruiting") : el("span", "badge", "Not recruiting"));
    if (guild.myRole && guild.myRole !== "Member") badges.appendChild(el("span", "badge", "You: " + guild.myRole));
    head.appendChild(badges);
    article.appendChild(head);

    var you = youLine(guild);
    if (you) article.appendChild(you);

    var status = el("p", "guild-manage-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    var pending = flash[guild.id];
    if (pending) {
      status.textContent = pending.text;
      if (pending.error) status.classList.add("is-error");
      delete flash[guild.id];
    }
    article.appendChild(status);

    if (guild.canRecruit) article.appendChild(applications(guild));
    if (guild.canRecruit || guild.canEditComment) article.appendChild(settings(guild));
    article.appendChild(memberList(guild));
    article.appendChild(record(guild));
    article.appendChild(inGame(guild));
    return article;
  }

  // What the account may do in this guild, in words (myRole is the highest role among the account's members).
  function youLine(guild) {
    if (!guild.myRole) return null; // an older API without roles
    var can = [];
    if (guild.canRecruit) can.push("accept or deny applicants", "switch recruiting");
    if (guild.canEditComment) can.push("edit the comment");
    if (guild.canClearStale) can.push("deny old applications in one go");
    var text = can.length
      ? "You are " + withArticle(guild.myRole) + " here: you can " + list(can) + "."
      : "You are a member. The leader, the sub-leaders and members with the manage right handle applications and recruiting.";
    return el("p", "guild-you", text);
  }

  function withArticle(role) {
    if (role === "Leader") return "the leader";
    return (/^[AEIOU]/.test(role) ? "an " : "a ") + role.toLowerCase();
  }

  function list(items) {
    return items.length < 2 ? items.join("") : items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
  }

  function section(cls, heading, count) {
    var box = el("section", "guild-sec " + cls);
    var head = el("div", "guild-sec-head");
    var h = el("h4", null, heading);
    if (count !== undefined) h.appendChild(el("span", "guild-count", String(count)));
    head.appendChild(h);
    box.appendChild(head);
    return box;
  }

  /* ---------- Applications ---------- */

  function applications(guild) {
    var apps = guild.applications || [];
    var box = section("guild-apps", "Applications", apps.length);
    var members = (guild.members || []).length;
    var full = !!guild.memberLimit && members >= guild.memberLimit;
    if (guild.memberLimit) {
      box.querySelector(".guild-sec-head").appendChild(el("span", "toolbar-note",
        members + " of " + guild.memberLimit + " members at this guild's rank" + (full ? ": full" : "")));
    }

    if (!apps.length) {
      box.appendChild(el("p", "note-text", guild.recruiting
        ? "No one is waiting. Hunters apply in game at the guild counter while recruiting is on."
        : "No one is waiting. Recruiting is off, so the game doesn't let hunters apply: switch it on below to get applicants."));
      return box;
    }

    var ul = el("ul", "guild-app-list");
    apps.forEach(function (app) { ul.appendChild(applicant(guild, app, full)); });
    box.appendChild(ul);
    if (full) box.appendChild(el("p", "note-text", "The guild is full: it needs a higher guild rank or a free place before you can accept anyone."));
    if (guild.canClearStale) box.appendChild(clearStale(guild));
    return box;
  }

  function applicant(guild, app, full) {
    var li = el("li", "guild-app");
    li.dataset.character = String(app.characterId);
    var who = el("div", "guild-app-who");
    var name = el("p", "guild-app-name");
    if (app.online) name.appendChild(onlineDot());
    name.appendChild(hunterLink(app.characterId, app.name));
    who.appendChild(name);
    who.appendChild(el("p", "guild-app-ranks", [hrText(app.hr), "GR " + num(app.gr), app.weapon || "Unknown weapon"].join(" · ")));
    var when = el("p", "guild-app-when");
    put(when, app.online ? "Online now" : "Last login ", app.online ? null : dateText(app.lastLogin), " · applied ", dateText(app.appliedAt));
    who.appendChild(when);
    li.appendChild(who);

    var actions = el("div", "guild-app-actions");
    var accept = el("button", "btn btn-primary btn-small guild-accept", "Accept");
    accept.type = "button";
    var deny = el("button", "btn btn-secondary btn-small guild-deny", "Deny");
    deny.type = "button";
    if (app.inGuild) {
      accept.disabled = true;
      actions.appendChild(el("span", "guild-app-flag", "In another guild"));
    } else if (full) {
      accept.disabled = true;
      actions.appendChild(el("span", "guild-app-flag", "Guild full"));
    }
    var base = "/api/account/guilds/" + guild.id + "/applications/" + app.characterId;
    accept.addEventListener("click", function () {
      if (!window.confirm("Accept " + app.name + " into " + guild.name + "? They get the game's \"Accepted!\" mail.")) return;
      send(guild.id, base + "/accept", "POST", undefined, accept, "Accepting…").catch(quiet);
    });
    deny.addEventListener("click", function () {
      if (!window.confirm("Deny " + app.name + "'s application? They get the game's \"Rejected\" mail.")) return;
      send(guild.id, base + "/deny", "POST", undefined, deny, "Denying…").catch(quiet);
    });
    actions.appendChild(accept);
    actions.appendChild(deny);
    li.appendChild(actions);
    return li;
  }

  function clearStale(guild) {
    var row = el("div", "guild-manage-row guild-stale");
    var id = "guild-stale-" + guild.id;
    var label = el("label", "search-label", "Deny applications older than");
    label.htmlFor = id;
    var select = el("select");
    select.id = id;
    [14, 30, 60, 90].forEach(function (days) {
      var option = el("option", null, days + " days");
      option.value = String(days);
      select.appendChild(option);
    });
    var go = el("button", "btn btn-secondary btn-small", "Deny old applications");
    go.type = "button";
    go.addEventListener("click", function () {
      var days = Number(select.value);
      if (!window.confirm("Deny every application to " + guild.name + " older than " + days +
        " days? Each applicant gets the game's \"Rejected\" mail.")) return;
      send(guild.id, "/api/account/guilds/" + guild.id + "/applications/clear-stale", "POST", { days: days }, go, "Denying…")
        .catch(quiet);
    });
    row.appendChild(label);
    row.appendChild(select);
    row.appendChild(go);
    return row;
  }

  /* ---------- Settings ---------- */

  function settings(guild) {
    var box = section("guild-settings", "Settings");
    box.appendChild(el("p", "note-text", "Changes apply at once. Hunters in game see them after they reopen the guild menu."));
    if (guild.canRecruit) box.appendChild(recruitingRow(guild));
    if (guild.canEditComment) box.appendChild(commentRow(guild));
    return box;
  }

  function recruitingRow(guild) {
    var row = el("div", "guild-manage-row");
    var label = el("label", "guild-switch");
    var input = el("input");
    input.type = "checkbox";
    input.setAttribute("role", "switch");
    input.checked = !!guild.recruiting;
    label.appendChild(input);
    var text = el("span", "guild-switch-text");
    text.appendChild(el("strong", null, guild.recruiting ? "Recruiting: on" : "Recruiting: off"));
    text.appendChild(el("span", "guild-switch-hint", guild.recruiting
      ? "Hunters can apply in game."
      : "The game doesn't let hunters apply."));
    label.appendChild(text);
    input.addEventListener("change", function () {
      send(guild.id, "/api/account/guilds/" + guild.id + "/recruiting", "PUT", { recruiting: input.checked }, input).catch(quiet);
    });
    row.appendChild(label);
    return row;
  }

  function commentRow(guild) {
    var row = el("div", "guild-manage-row guild-comment-edit");
    var id = "guild-comment-" + guild.id;
    var label = el("label", "search-label", "Guild comment");
    label.htmlFor = id;
    var input = el("input");
    input.type = "text";
    input.id = id;
    input.value = guild.comment || "";
    input.autocomplete = "off";
    var count = el("span", "toolbar-note");
    var save = el("button", "btn btn-secondary btn-small", "Save comment");
    save.type = "button";
    function update() {
      var bytes = sjisBytes(input.value);
      count.textContent = bytes + " / " + COMMENT_BYTES + " bytes";
      count.classList.toggle("is-error", bytes > COMMENT_BYTES);
      save.disabled = bytes > COMMENT_BYTES || input.value === (guild.comment || "");
    }
    input.addEventListener("input", update);
    save.addEventListener("click", function () {
      send(guild.id, "/api/account/guilds/" + guild.id + "/comment", "PUT", { comment: input.value }, save, "Saving…").catch(quiet);
    });
    row.appendChild(label);
    var line = el("div", "guild-comment-line");
    line.appendChild(input);
    line.appendChild(save);
    row.appendChild(line);
    row.appendChild(count);
    update();
    return row;
  }

  /* ---------- Members ---------- */

  function memberList(guild) {
    var members = (guild.members || []).slice().sort(function (a, b) {
      var ra = ROLE_ORDER[a.rank] === undefined ? 3 : ROLE_ORDER[a.rank];
      var rb = ROLE_ORDER[b.rank] === undefined ? 3 : ROLE_ORDER[b.rank];
      return ra - rb;
    });
    var online = members.filter(function (m) { return m.online; }).length;
    var box = section("guild-members", "Members", members.length);
    if (online) box.querySelector(".guild-sec-head").appendChild(el("span", "toolbar-note", online + " online now"));
    // SC Rank only once the API's roster sends towerRank (null shows "-").
    var showTr = members.some(function (m) { return "towerRank" in m; });
    var ul = el("ul", "guild-member-list");
    members.forEach(function (member) { ul.appendChild(memberRow(member, showTr)); });
    box.appendChild(ul);
    var none = el("p", "empty-state guild-member-none", "No members match that search.");
    none.hidden = true;
    box.appendChild(none);
    return box;
  }

  function memberRow(member, showTr) {
    var li = el("li", "guild-member");
    var rank = member.rank || "Member";
    li.dataset.search = [member.name, rank, member.weapon, member.recruiter ? "manage right" : ""]
      .filter(Boolean).join(" ").toLowerCase();
    li.dataset.rank = rank;

    var name = el("p", "guild-member-name");
    if (member.online) name.appendChild(onlineDot());
    name.appendChild(member.characterId ? hunterLink(member.characterId, member.name) : el("span", null, member.name || "Unknown"));
    if (member.own) name.appendChild(el("span", "badge", "You"));
    if (rank !== "Member") name.appendChild(el("span", "badge role-badge", rank));
    if (member.recruiter && rank !== "Recruiter") name.appendChild(el("span", "badge", "Manage right"));
    li.appendChild(name);

    var ranks = [hrText(member.hr), "GR " + num(member.gr)];
    if (showTr) ranks.push("SC Rank " + num(member.towerRank));
    ranks.push(member.weapon || "Unknown weapon");
    li.appendChild(el("p", "guild-member-ranks", ranks.join(" · ")));

    var meta = el("p", "guild-member-meta");
    put(meta, member.online ? "Online now" : "Last login ", member.online ? null : dateText(member.lastLogin),
      " · joined ", dateText(member.joinedAt, true),
      " · RP today " + num(member.rpToday) + ", yesterday " + num(member.rpYesterday));
    li.appendChild(meta);
    return li;
  }

  /* The member search (account.html #guild-search): hides rows that don't match, in every card; returns the count. */
  function filter(container, term) {
    var shown = 0;
    container.querySelectorAll(".guild-card[data-guild]").forEach(function (guildCard) {
      var visible = 0;
      guildCard.querySelectorAll(".guild-member[data-search]").forEach(function (row) {
        var match = !term || row.dataset.search.indexOf(term) !== -1;
        row.hidden = !match;
        if (match) visible++;
      });
      var none = guildCard.querySelector(".guild-member-none");
      if (none) none.hidden = !term || visible > 0;
      if (!guildCard.classList.contains("char-other")) shown += visible;
    });
    return shown;
  }

  /* ---------- Guild record and Done in game ---------- */

  function fold(cls, title) {
    var details = el("details", "sub-fold " + cls);
    details.appendChild(el("summary", null, title));
    return details;
  }

  function record(guild) {
    var details = fold("guild-record", "Guild record");
    var stats = el("dl", "guild-stats");
    [["Guild rank", "Rank " + guildRank(guild.rankRp)],
     ["Rank RP", num(guild.rankRp)],
     ["Event RP", num(guild.eventRp)],
     ["Sky Corridor RP", num(guild.towerRp)],
     ["Room RP", num(guild.roomRp)],
     ["Leader", guild.leaderName || "unknown"],
     ["Created", dateText(guild.createdAt)],
     ["Room expires", guild.roomExpiry ? dateText(guild.roomExpiry) : "none"]
    ].forEach(function (row) {
      var item = el("div", "guild-stat");
      item.appendChild(el("dt", null, row[0]));
      item.appendChild(put(el("dd"), row[1]));
      stats.appendChild(item);
    });
    details.appendChild(stats);
    var link = el("a", null, "Public guild page");
    link.href = "/guilds.html?id=" + guild.id;
    details.appendChild(put(el("p", "note-text"), "What everyone sees, with the guild board: ", link, "."));
    return details;
  }

  // Guild actions the website can't do yet (no API endpoint): where to do them in game.
  function inGame(guild) {
    var details = fold("guild-ingame", "Done in game");
    var items = guild.myRole === "Leader" ? [
      "Kick a member (you or a sub-leader): guild menu, the member list.",
      "Make a sub-leader, or move members in the order: the member order screen (slots 2 and 3 are sub-leaders).",
      "Give or take the manage right (accepting applicants): the member list.",
      "Hand over leadership: resign in the guild menu; the next member in the order who doesn't avoid leadership takes over.",
      "Mottos, Poogies and the guild board: the guild menu."
    ] : guild.myRole === "Sub-leader" ? [
      "Kick a member: guild menu, the member list.",
      "Mottos and the guild board: the guild menu.",
      "Leave the guild: guild menu."
    ] : [
      "Leave the guild: guild menu.",
      "Avoid leadership (so a resigning leader doesn't pick you): guild menu.",
      "The guild board, Poogies and donating RP: the guild menu."
    ];
    var ul = el("ul", "guild-ingame-list");
    items.forEach(function (text) { ul.appendChild(el("li", null, text)); });
    details.appendChild(ul);
    details.appendChild(el("p", "note-text", "The website can't do these yet."));
    return details;
  }

  /* ---------- My applications ---------- */

  function renderOwn(list) {
    var panel = document.getElementById("guild-apps-panel");
    var body = document.getElementById("guild-apps");
    if (!panel || !body) return;
    clear(body);
    panel.hidden = !list.length;
    if (!list.length) return;
    var ul = el("ul", "guild-own-apps");
    list.forEach(function (app) {
      var li = el("li");
      var text = el("span");
      text.appendChild(document.createTextNode((app.characterName || "Your hunter") + " applied to "));
      var link = el("a", null, app.guildName || "a guild");
      link.href = "/guilds.html?id=" + app.guildId;
      text.appendChild(link);
      text.appendChild(document.createTextNode(" · "));
      put(text, dateText(app.appliedAt));
      if (!app.recruiting) text.appendChild(el("span", "badge", "Not recruiting now"));
      li.appendChild(text);
      var withdraw = el("button", "btn btn-secondary btn-small", "Withdraw");
      withdraw.type = "button";
      withdraw.addEventListener("click", function () {
        if (!window.confirm("Withdraw " + app.characterName + "'s application to " + app.guildName + "?")) return;
        withdraw.disabled = true;
        withdraw.textContent = "Withdrawing…";
        var a = api();
        a.request("/api/account/guild-applications/" + app.guildId + "/" + app.characterId, { method: "DELETE" })
          .then(function (data) { status((data && data.message) || "Withdrawn.", false); },
            function (error) {
              if (error.message === "unauthenticated") return;
              status(error.serverMessage || "That did not work (no answer from the server). Try again in a moment.", true);
            })
          .then(loadOwnApplications);
      });
      li.appendChild(withdraw);
      ul.appendChild(li);
    });
    body.appendChild(ul);
  }

  function status(text, error) {
    var node = document.getElementById("guild-apps-status");
    if (!node) return;
    node.textContent = text;
    node.classList.toggle("is-error", !!error);
  }

  function loadOwnApplications() {
    var a = api();
    if (!a || !document.getElementById("guild-apps")) return;
    a.request("/api/account/guild-applications").then(renderOwn, function () {
      // an older API without the list: the panel stays hidden
    });
  }

  window.HvGuildManage = { card: card, filter: filter, sjisBytes: sjisBytes, guildRank: guildRank };

  document.addEventListener("DOMContentLoaded", loadOwnApplications);
})();
