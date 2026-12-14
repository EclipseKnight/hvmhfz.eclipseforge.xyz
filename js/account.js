/* Hunsterverse account portal: the Home tab (stats, Discord, gifts (js/account-gifts.js), Road rewards, activity; the
   last three fold, js/folds.js, with a summary line each), the character cards on the Characters tab, and the Hunts
   and Guild parts of the character view (for the character picked there). */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  /* The Storage and Details tabs became the character view on the Characters tab (9 Nov 2026), and the Hunts and
     Guild tabs parts of it (Dec 2026); old links land there (aliases and ids in account.html; js/account-details.js
     opens the matching section). */

  var state = {
    account: null,
    characters: [],
    guilds: [],
    discord: null,
    characterId: null // the character picked in the character view
  };

  /* ---------- session ---------- */

  function token() {
    return localStorage.getItem(TOKEN_KEY) || "";
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
  }

  function tokenExpiry(value) {
    try {
      var payload = value.split(".")[1];
      var claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
      return claims.exp ? claims.exp * 1000 : 0;
    } catch (error) {
      return 0;
    }
  }

  function sessionValid() {
    var value = token();
    return !!value && tokenExpiry(value) > Date.now() + 30000;
  }

  function request(path, options) {
    var opts = options || {};
    return fetch(API + path, {
      method: opts.method || "GET",
      headers: Object.assign({ Authorization: "Bearer " + token() }, opts.headers || {}),
      body: opts.body,
      cache: "no-store"
    }).then(function (response) {
      if (response.status === 401) {
        clearToken();
        window.HvNext.toSignin(); // back here after sign-in (js/signin-next.js)
        throw new Error("unauthenticated");
      }
      if (!response.ok) {
        // the API's own message (when it sends one) is kept for blocks that show it, e.g. the Road rewards
        return response.json().catch(function () { return null; }).then(function (data) {
          var error = new Error("HTTP " + response.status);
          error.status = response.status;
          error.serverMessage = data && data.message;
          throw error;
        });
      }
      return response.json();
    });
  }

  /* ---------- helpers ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function formatDate(value) {
    if (!value) return "Never";
    var date = new Date(value);
    if (isNaN(date.getTime())) return "Unknown";
    if (window.HvTime) return HvTime.text(date);
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
  }

  // A date as a <time> (viewer zone, UTC on hover) for a table cell or value; plain text when it is
  // missing or invalid, or when js/time.js is not loaded. cls: optional class name.
  function whenNode(value, cls) {
    if (!window.HvTime || !value || isNaN(new Date(value).getTime())) return el("time", cls, formatDate(value));
    var node = HvTime.node(value);
    if (cls) node.className = cls;
    return node;
  }

  // A cell/value element whose content is text or a node.
  function cellOf(tag, cls, value) {
    var node = el(tag, cls);
    if (value && value.nodeType) node.appendChild(value); else if (value !== undefined && value !== null) node.textContent = value;
    return node;
  }

  function when(value) {
    return window.HvTime && value && !isNaN(new Date(value).getTime()) ? HvTime.node(value) : formatDate(value);
  }

  function relative(value) {
    if (!value) return "";
    var minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
    if (minutes < 60) return minutes <= 1 ? "just now" : minutes + " minutes ago";
    var hours = Math.round(minutes / 60);
    if (hours < 48) return hours + (hours === 1 ? " hour ago" : " hours ago");
    return Math.round(hours / 24) + " days ago";
  }

  function number(value) {
    return value === null || value === undefined ? "-" : String(value);
  }

  // Stored HR as the game shows it: "HR100 (HR4)" (js/hr.js); the plain number when hr.js is missing.
  function hrText(value) {
    return window.HvHr && HvHr.label(value) || number(value);
  }

  function showError(message) {
    var node = document.getElementById("account-error");
    node.textContent = message;
    node.hidden = false;
  }

  /* ---------- tabs ----------
     js/subtabs.js runs the tab bar (deep links, Back/Forward, keyboard, the old #storage/#details/#qol/#patch/#diag
     links: data-subtabs-aliases in account.html). */

  /* ---------- rendering ---------- */

  function stat(id, label, value, tone) {
    var card = document.getElementById(id);
    if (!card) return;
    card.classList.remove("skeleton");
    card.className = "stat-card" + (tone ? " " + tone : "");
    card.querySelector(".stat-label").textContent = label;
    var out = card.querySelector(".stat-value");
    if (value && value.nodeType) { clear(out); out.appendChild(value); } else out.textContent = value;
  }

  function renderAccount(account) {
    document.getElementById("account-name").textContent = account.username;
    var sub = "Hunsterverse hunter account";
    if (account.lastLogin) sub += " · last login " + relative(account.lastLogin);
    document.getElementById("account-sub").textContent = sub;

    stat("stat-discord", "Discord", account.discordLinked ? "Linked" : "Not linked", account.discordLinked ? "good" : "muted");
    stat("stat-characters", "Characters", String(account.characters));
    stat("stat-lastlogin", "Last login", when(account.lastLogin));
    stat("stat-roles", "Roles", (account.roles || []).map(function (role) {
      return role.replace(/^ROLE_/, "");
    }).join(", ") || "None");

    document.getElementById("count-characters").textContent = account.characters ? "(" + account.characters + ")" : "";

    // Staff (admins, moderators, helpers) get a link to the admin panel; it shows only the
    // tabs their permissions allow, and the API checks again on every admin request.
    var staff = (account.roles || []).some(function (r) {
      return r === "ROLE_ADMIN" || r === "ROLE_MODERATOR" || r === "ROLE_HELPER";
    });
    if (staff && !document.getElementById("admin-link")) {
      var link = el("a", "ghost-btn", "Admin panel");
      link.id = "admin-link";
      link.href = "/admin.html";
      var signout = document.getElementById("signout");
      signout.parentNode.insertBefore(link, signout);
    }

    var details = document.getElementById("account-details");
    clear(details);
    [["Username", account.username],
     ["Discord", account.discordLinked ? "Linked" : "Not linked"],
     ["Roles", (account.roles || []).map(function (r) { return r.replace(/^ROLE_/, ""); }).join(", ") || "None"],
     ["Last login", when(account.lastLogin)],
     ["Characters", String(account.characters)]
    ].forEach(function (row) {
      details.appendChild(el("dt", null, row[0]));
      details.appendChild(cellOf("dd", null, row[1]));
    });
  }

  function renderDiscord(discord) {
    var body = document.getElementById("discord-body");
    var note = document.getElementById("discord-note");
    clear(body);

    if (discord.linked) {
      note.textContent = "linked";
      body.appendChild(el("p", "discord-state good", "Your Discord account is linked. Character backups and bot commands are available in the server."));
      return;
    }

    note.textContent = "not linked";
    body.appendChild(el("p", "discord-state", "In the Hunsterverse Discord, type /link and paste the code into the code box (or enter this command) to link your account:"));

    var box = el("div", "command-box");
    box.appendChild(el("code", "command", window.HvLinkCommand.command(discord)));
    var copy = el("button", "ghost-btn small copy-btn", "Copy code");
    copy.type = "button";
    copy.addEventListener("click", function () {
      var value = window.HvLinkCommand.code(discord);
      function done() {
        copy.textContent = "Copied";
        setTimeout(function () { copy.textContent = "Copy code"; }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(done, done);
      } else {
        var area = document.createElement("textarea");
        area.value = value;
        document.body.appendChild(area);
        area.select();
        try { document.execCommand("copy"); } catch (error) { /* ignore */ }
        document.body.removeChild(area);
        done();
      }
    });
    box.appendChild(copy);
    body.appendChild(box);

    var actions = el("div", "discord-actions");
    var check = el("button", "ghost-btn small dark", "Check again");
    check.type = "button";
    check.addEventListener("click", function () {
      check.disabled = true;
      request("/api/account/discord").then(function (fresh) {
        state.discord = fresh;
        renderDiscord(fresh);
        if (fresh.linked) {
          stat("stat-discord", "Discord", "Linked", "good");
          state.account.discordLinked = true;
          renderAccount(state.account);
        }
      }).catch(function () {
        showError("Could not refresh the Discord status. Try again in a moment.");
      }).finally(function () {
        check.disabled = false;
      });
    });
    actions.appendChild(check);
    body.appendChild(actions);

    body.appendChild(el("p", "note-text", "The command is valid for 24 hours. Linking lets the bot back up and restore your characters."));
  }

  /* One character as a card for the picker on the Characters tab: name, HR/GR (TR when the list sends it), weapon,
     last login, guild small. The whole card is a button: js/account-details.js opens the character
     ([data-details-id]); the hunter card link is in the character bar. */
  function characterCard(character, showTr) {
    var card = el("button", "char-card");
    card.type = "button";
    card.setAttribute("role", "listitem");
    card.setAttribute("data-details-id", String(character.id));
    card.dataset.search = [character.name, character.weaponType, character.guildName, character.guildRank]
      .filter(Boolean).join(" ").toLowerCase();
    card.appendChild(el("span", "char-card-name", character.name || "Unnamed"));
    var ranks = [hrText(character.hr), "GR " + number(character.gr)];
    if (showTr && character.towerRank !== null && character.towerRank !== undefined) ranks.push("SC Rank " + number(character.towerRank));
    card.appendChild(el("span", "char-card-ranks", ranks.join(" · ")));
    card.appendChild(el("span", "char-card-weapon", character.weaponType || "Unknown weapon"));
    var login = el("span", "char-card-login", "Last login ");
    login.appendChild(whenNode(character.lastLogin));
    card.appendChild(login);
    if (character.guildName) {
      card.appendChild(el("span", "char-card-guild", character.guildName + (character.guildRank ? " · " + character.guildRank : "")));
    }
    return card;
  }

  function renderCharacters(list) {
    var body = document.getElementById("characters-body");
    clear(body);
    // TR (Tower Rank) only once the API's character list sends towerRank (null shows "-").
    var showTr = list.some(function (c) { return "towerRank" in c; });
    var searchBar = document.getElementById("character-search-bar");
    if (searchBar) searchBar.hidden = list.length <= 6; // a search only helps a long list

    if (!list.length) {
      body.appendChild(el("p", "empty-state", "No characters on this account yet."));
      document.getElementById("characters-note").textContent = "none";
      document.getElementById("character-results").textContent = "";
      return;
    }

    list.forEach(function (character) { body.appendChild(characterCard(character, showTr)); });
    document.getElementById("characters-note").textContent = list.length + (list.length === 1 ? " hunter" : " hunters");
    document.getElementById("character-results").textContent = list.length + " shown";
  }

  function renderGuilds(guilds) {
    var container = document.getElementById("guilds");
    clear(container);

    if (!guilds.length) {
      container.appendChild(el("p", "empty-state", "No guild yet. Your characters are not in a guild."));
      document.getElementById("guild-note").textContent = "none";
      return;
    }

    document.getElementById("guild-note").textContent = guilds.length === 1 ? "1 guild" : guilds.length + " guilds";

    var totalMembers = 0;

    guilds.forEach(function (guild) {
      totalMembers += (guild.members || []).length;
      var card = el("article", "guild-card");

      var head = el("div", "guild-head");
      head.appendChild(el("h3", null, guild.name || "Unnamed guild"));
      var badges = el("div", "badge-row");
      if (guild.recruiting) badges.appendChild(el("span", "badge good", "Recruiting"));
      badges.appendChild(el("span", "badge", (guild.members || []).length +
        (guild.memberLimit ? " of " + guild.memberLimit : "") + " members"));
      if (guild.myRole && guild.myRole !== "Member") badges.appendChild(el("span", "badge", "You: " + guild.myRole));
      head.appendChild(badges);
      card.appendChild(head);

      if (guild.comment) card.appendChild(el("p", "guild-comment", guild.comment));

      var stats = el("div", "guild-stats");
      [["Rank RP", number(guild.rankRp)],
       ["Event RP", number(guild.eventRp)],
       ["Sky Corridor RP", number(guild.towerRp)],
       ["Room RP", number(guild.roomRp)],
       ["Leader", guild.leaderName || "unknown"],
       ["Created", when(guild.createdAt)],
       ["Room expires", guild.roomExpiry ? when(guild.roomExpiry) : "none"]
      ].forEach(function (row) {
        var item = el("div", "guild-stat");
        item.appendChild(el("dt", null, row[0]));
        item.appendChild(cellOf("dd", null, row[1]));
        stats.appendChild(item);
      });
      card.appendChild(stats);

      var wrap = el("div", "table-wrap");
      var table = el("table", "data-table member-table");
      var thead = el("thead");
      var headRow = el("tr");
      // Tower Rank column only once the API's roster sends towerRank (null shows "-").
      var showTr = (guild.members || []).some(function (m) { return "towerRank" in m; });
      ["Hunter", "Rank", "Manage right", "HR", "GR"].concat(showTr ? ["SC Rank"] : [],
        ["Weapon", "Joined", "RP today", "RP yesterday", "Last login"]).forEach(function (label) {
        var th = el("th", null, label);
        if (label === "SC Rank") th.title = "Sky Corridor Rank";
        headRow.appendChild(th);
      });
      thead.appendChild(headRow);
      table.appendChild(thead);

      var tbody = el("tbody");
      (guild.members || []).forEach(function (member) {
        var row = el("tr");
        row.dataset.search = [member.name, member.rank, member.weapon].filter(Boolean).join(" ").toLowerCase();
        var nameCell = el("td");
        if (member.online) {
          var dot = el("span", "online-dot");
          dot.title = "Online now";
          dot.appendChild(el("span", "visually-hidden", "Online now"));
          nameCell.appendChild(dot);
        }
        nameCell.appendChild(document.createTextNode(member.name || "Unknown"));
        if (member.own) nameCell.appendChild(el("span", "badge", "You"));
        row.appendChild(nameCell);
        [member.rank || "Member", member.recruiter ? "Yes" : "-", hrText(member.hr), number(member.gr)]
          .concat(showTr ? [number(member.towerRank)] : [], [member.weapon || "-", when(member.joinedAt),
           number(member.rpToday), number(member.rpYesterday),
           member.online ? "Online now" : when(member.lastLogin)]).forEach(function (value) {
          row.appendChild(cellOf("td", null, value));
        });
        tbody.appendChild(row);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
      card.appendChild(wrap);

      card.dataset.guild = String(guild.id);
      // Applications, recruiting and the comment for leaders, sub-leaders and recruiters (js/account-guild.js)
      if (window.HvGuildManage) window.HvGuildManage.decorate(card, guild, wrap);
      container.appendChild(card);
    });

    document.getElementById("guild-results").textContent = totalMembers + " members";
    showCharacterGuild();
  }

  /* The Guild part of the character view shows only the picked character's guild: the card whose roster has
     that character as one of the account's own (member.own and its characterId). */
  function showCharacterGuild() {
    var id = state.characterId;
    var shown = 0;
    var name = "";
    var members = 0;
    Array.prototype.forEach.call(document.querySelectorAll("#guilds .guild-card[data-guild]"), function (card) {
      var guild = state.guilds.filter(function (g) { return String(g.id) === card.dataset.guild; })[0];
      var mine = !id || !!(guild && (guild.members || []).some(function (m) { return m.own && String(m.characterId) === id; }));
      card.classList.toggle("char-other", !mine);
      if (mine) { shown++; name = guild ? guild.name : ""; members += guild ? (guild.members || []).length : 0; }
    });
    var results = document.getElementById("guild-results");
    if (results && !(document.getElementById("guild-search") || {}).value) results.textContent = members + " members";
    var none = document.getElementById("guild-none");
    if (none) none.hidden = !id || shown > 0 || !state.guilds.length;
    if (id) document.getElementById("guild-note").textContent = shown ? name : "no guild";
    var search = document.getElementById("guild-search");
    if (search) search.closest(".toolbar").hidden = !!id && !shown;
  }

  function renderActivity(characters, guilds) {
    var list = document.getElementById("activity");
    clear(list);

    var events = [];
    characters.forEach(function (character) {
      if (character.lastLogin) {
        events.push({ when: character.lastLogin, text: (character.name || "A hunter") + " last logged in" });
      }
    });
    guilds.forEach(function (guild) {
      (guild.members || []).forEach(function (member) {
        if (member.joinedAt) {
          events.push({ when: member.joinedAt, text: (member.name || "A hunter") + " joined " + (guild.name || "the guild") });
        }
      });
    });

    events.sort(function (a, b) { return new Date(b.when) - new Date(a.when); });

    var line = document.getElementById("activity-line");
    if (!events.length) {
      list.appendChild(el("li", "empty-state", "Nothing recorded yet."));
      if (line) line.textContent = "Nothing recorded yet.";
      return;
    }
    // the folded section's line: the newest event
    if (line) {
      clear(line);
      line.appendChild(document.createTextNode("Latest: " + events[0].text + ", "));
      line.appendChild(whenNode(events[0].when));
    }
    var shownCount = Math.min(6, events.length);
    var activityNote = document.getElementById("activity-note");
    if (activityNote) activityNote.textContent = shownCount + (shownCount === 1 ? " event" : " events");

    events.slice(0, 6).forEach(function (event) {
      var item = el("li");
      item.appendChild(el("span", "activity-text", event.text));
      item.appendChild(whenNode(event.when, "activity-when"));
      list.appendChild(item);
    });
  }

  /* ---------- search ---------- */

  function wireSearch(inputId, resultsId, filterFn) {
    var input = document.getElementById(inputId);
    if (!input) return;
    input.addEventListener("input", function () {
      filterFn(input.value.trim().toLowerCase(), resultsId);
    });
  }

  function filterRows(containerSelector, term, resultsId, emptyText) {
    var containers = document.querySelectorAll(containerSelector);
    var shown = 0;
    containers.forEach(function (container) {
      var rows = container.querySelectorAll("tbody tr[data-search]");
      var visible = 0;
      rows.forEach(function (row) {
        var match = !term || row.dataset.search.indexOf(term) !== -1;
        row.hidden = !match;
        if (match) visible++;
      });
      shown += visible;
      var card = container.closest(".guild-card");
      if (card) card.hidden = term !== "" && visible === 0;
      var existing = container.querySelector(".no-results");
      if (existing) existing.remove();
      if (term && visible === 0 && container.tagName === "TBODY") {
        var row = el("tr", "no-results");
        var cell = el("td", "empty-cell", emptyText || "No matches.");
        cell.colSpan = 10;
        row.appendChild(cell);
        container.appendChild(row);
      }
    });
    var results = document.getElementById(resultsId);
    if (results) results.textContent = term ? shown + " matching" : "";
  }


  /* ---------- hunts ---------- */
  /* (the item box, pouch and warehouse are in the character view, js/account-details.js) */

  function money(value) {
    return Number(value || 0).toLocaleString();
  }

  function amount(value) {
    return value === null || value === undefined ? "-" : Number(value).toLocaleString();
  }

  var huntsPaged = null;

  function renderHunts(data) {
    stat("stat-kills", "Hunts logged", money(data.totalKills));
    stat("stat-species", "Species hunted", String((data.monsters || []).length));

    // Up to one row per species (about 170): 25 to a page (js/pager.js), sorted across every page.
    var body = document.getElementById("hunts-monsters");
    if (!huntsPaged) huntsPaged = HvPager.table(body.parentNode, document.getElementById("hunts-pager"),
      { size: 25, sizes: [25, 50, 100], label: "Monster hunt pages", noun: "monsters" });
    var empty = el("tr");
    var cell = el("td", "empty-cell", "No hunts recorded for this character.");
    cell.colSpan = 2;
    empty.appendChild(cell);
    huntsPaged.rows((data.monsters || []).map(function (monster) {
      var row = el("tr");
      var nameCell = el("td");
      nameCell.appendChild(MonsterLinks.anchor(monster));
      row.appendChild(nameCell);
      row.appendChild(el("td", "num", amount(monster.kills)));
      return row;
    }), { reset: true, empty: empty });

    var recent = document.getElementById("hunts-recent");
    clear(recent);
    // a fold (closed until opened, remembered): its title says how many and the newest
    var recentTitle = document.getElementById("hunts-recent-title");
    if (recentTitle) {
      var latest = data.recent && data.recent[0];
      recentTitle.textContent = "Recent kills (" + (data.recent || []).length + ")" +
        (latest ? ", newest " + latest.monster + " " + (window.HvTime ? HvTime.relative(latest.at) : "") : "");
    }
    if (!data.recent || !data.recent.length) {
      recent.appendChild(el("li", "empty-state", "Nothing logged yet."));
    } else {
      data.recent.forEach(function (kill) {
        var item = el("li");
        item.appendChild(el("span", "activity-text", kill.monster + (kill.quantity > 1 ? " x" + kill.quantity : "")));
        item.appendChild(whenNode(kill.at, "activity-when"));
        recent.appendChild(item);
      });
    }

    document.getElementById("hunts-note").textContent = data.totalKills ? "lifetime numbers are your in-game Monster List counts (slain and captured); recent kills come from the server kill log" : "";
  }

  function loadHunts(characterId) {
    var questBox = document.getElementById("hunts-quests");
    if (questBox) questBox.innerHTML = "";
    if (questBox && window.QuestLog) window.QuestLog.mount(questBox, characterId);
    if (!characterId) return;
    request("/api/account/characters/" + encodeURIComponent(characterId) + "/hunts")
      .then(renderHunts)
      .catch(function (error) {
        if (error.message === "unauthenticated") return;
        showError("Could not read that character's hunt log.");
      });
  }

  /* The Hunts and Guild parts of the character view follow the character picked there (js/account-details.js
     sends "hv:character"). The hunt log is read for the account's own characters only. */
  function wireCharacters(characters) {
    if (!characters.length) {
      renderHunts({ totalKills: 0, monsters: [], recent: [] }); // the hunt log's own "nothing recorded" rows
      document.getElementById("hunts-note").textContent = "no characters";
    }
    if (state.characterId) pickCharacter(state.characterId);
  }

  function pickCharacter(id) {
    state.characterId = id ? String(id) : null;
    showCharacterGuild();
    if (!state.account) return; // wireCharacters picks it up once the account is in
    var own = state.characters.some(function (c) { return String(c.id) === state.characterId; });
    if (own) { loadHunts(state.characterId); return; }
    var questBox = document.getElementById("hunts-quests");
    if (questBox) questBox.innerHTML = "";
    renderHunts({ totalKills: 0, monsters: [], recent: [] });
    document.getElementById("hunts-note").textContent = "shown for your own characters only";
  }
  document.addEventListener("hv:character", function (event) { pickCharacter(event.detail && event.detail.id); });

  /* ---------- Gifts (js/account-gifts.js: the summary, search, sort, compact rows and pages) ---------- */

  function loadGifts() {
    return request("/api/account/distributions").then(function (data) {
      window.HvGifts.render(data.gifts || []);
    }).catch(function (error) {
      if (error.message === "unauthenticated") return;
      window.HvGifts.failed("unavailable (" + (error.serverMessage || error.message) + ")");
    });
  }

  /* ---------- Hunting Road rewards ---------- */

  function roadRewardAlert(text, ok) {
    var alertNode = document.getElementById("road-rewards-alert");
    var okNode = document.getElementById("road-rewards-ok");
    alertNode.textContent = ok ? "" : text || "";
    alertNode.hidden = ok || !text;
    okNode.textContent = ok ? text : "";
    okNode.hidden = !ok;
  }

  function rewardCard(reward) {
    var item = el("div", "guild-card");
    item.appendChild(el("p", "subhead", RoadRewards.title(reward)));
    var details = RoadRewards.details(reward);
    if (details) item.appendChild(el("p", null, details));
    var claimed = reward.claimed;
    if (claimed) {
      item.appendChild(el("p", "note-text", "Claimed by " + (claimed.characterName || "a character") + " on " +
        formatDate(claimed.claimedAt) + ". Look in the gift list in the game."));
      return item;
    }
    if (!reward.claimable) {
      item.appendChild(el("p", "note-text", reward.reason || "You can't claim this reward."));
      return item;
    }
    var row = el("div", "road-claim");
    var select = el("select");
    select.setAttribute("aria-label", "Character that gets the reward: " + RoadRewards.title(reward));
    state.characters.forEach(function (character) {
      var option = document.createElement("option");
      option.value = character.id;
      option.textContent = character.name;
      select.appendChild(option);
    });
    var button = el("button", "btn btn-primary btn-small", "Claim");
    button.type = "button";
    button.disabled = !state.characters.length;
    button.addEventListener("click", function () {
      button.disabled = true;
      roadRewardAlert("");
      request("/api/road/rewards/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(RoadRewards.claimBody(reward, select.value))
      }).then(function () {
        roadRewardAlert("Claimed. It is in the gift list of that character in the game.", true);
        return loadRoadRewards();
      }).catch(function (error) {
        if (error.message === "unauthenticated") return;
        roadRewardAlert(error.serverMessage || "The reward could not be claimed. Try again in a moment.");
        button.disabled = false;
      });
    });
    row.appendChild(select);
    row.appendChild(button);
    item.appendChild(row);
    return item;
  }

  /* A claimed reward as one compact row (the claimed list can grow with every rotation). */
  function rewardRow(reward) {
    var item = el("li");
    var what = el("span", "reward-what", RoadRewards.title(reward));
    var details = RoadRewards.details(reward);
    if (details) what.appendChild(el("span", "reward-who", " · " + details));
    item.appendChild(what);
    var who = el("span", "reward-who", (reward.claimed.characterName || "a character") + ", ");
    who.appendChild(whenNode(reward.claimed.claimedAt));
    item.appendChild(who);
    return item;
  }

  /* To claim first (cards with the claim button), then what can't be claimed, then the claimed ones as rows under
     "Show claimed (N)", 10 to a page. The section opens by itself while a reward waits (unless the visitor chose). */
  function renderRoadRewards(list) {
    var body = document.getElementById("road-rewards-body");
    var line = document.getElementById("road-rewards-line");
    clear(body);
    var open = list.filter(function (reward) { return !reward.claimed; });
    var claimable = open.filter(function (r) { return r.claimable; });
    var claimed = list.filter(function (reward) { return reward.claimed; });
    document.getElementById("road-rewards-note").textContent = !list.length ? "none yet" : claimable.length + " to claim";
    if (!list.length) {
      body.appendChild(el("p", "note-text", "No Hunting Road rewards yet."));
      line.textContent = "No Hunting Road rewards yet.";
      return;
    }
    clear(line);
    if (claimable.length) line.appendChild(el("b", null, claimable.length + (claimable.length === 1 ? " reward to claim" : " rewards to claim")));
    else line.appendChild(document.createTextNode("Nothing to claim"));
    line.appendChild(document.createTextNode(" · " + claimed.length + " claimed" +
      (open.length > claimable.length ? " · " + (open.length - claimable.length) + " you can't claim" : "")));
    open.forEach(function (reward) { body.appendChild(rewardCard(reward)); });
    if (!open.length) body.appendChild(el("p", "note-text", "Nothing to claim right now."));
    if (claimed.length) {
      var fold = el("details", "sub-fold");
      fold.id = "road-rewards-claimed";
      fold.setAttribute("data-fold", "road-rewards-claimed");
      fold.appendChild(el("summary", null, "Show claimed (" + claimed.length + ")"));
      var rows = el("ul", "reward-rows");
      var nav = el("nav");
      fold.appendChild(rows);
      fold.appendChild(nav);
      body.appendChild(fold);
      var pager = HvPager.create(nav, { size: 10, sizes: [10, 25, 50], label: "Claimed reward pages", noun: "rewards", scrollTo: rows,
        onChange: show });
      function show() {
        clear(rows);
        claimed.slice(pager.start(), pager.end()).forEach(function (r) { rows.appendChild(rewardRow(r)); });
      }
      pager.total(claimed.length);
      show();
      if (window.HvFolds) window.HvFolds.wire(fold);
    }
    if (claimable.length && window.HvFolds) window.HvFolds.suggest(document.getElementById("road-rewards-panel"));
    if (window.HvSubtabs && window.HvSubtabs.revealIn) window.HvSubtabs.revealIn(body); // #road-rewards-claimed
  }

  function loadRoadRewards() {
    return request("/api/road/rewards").then(renderRoadRewards).catch(function (error) {
      if (error.message === "unauthenticated") return;
      // the Road is optional: a server without it just hides the block's content
      document.getElementById("road-rewards-note").textContent = "unavailable";
      document.getElementById("road-rewards-line").textContent = "The rewards could not be loaded right now.";
      clear(document.getElementById("road-rewards-body"));
      document.getElementById("road-rewards-body").appendChild(el("p", "note-text", "The rewards could not be loaded right now."));
    });
  }

  /* ---------- boot ---------- */

  // js/account-guild.js reloads the guild tab after a change.
  window.HvAccountGuilds = {
    reload: function () {
      return request("/api/account/guilds").then(function (guilds) {
        state.guilds = guilds;
        renderGuilds(state.guilds);
        return guilds;
      });
    },
    request: request
  };

  function signOut() {
    clearToken();
    window.location.replace("/");
  }

  function load() {
    if (!sessionValid()) {
      clearToken();
      window.HvNext.toSignin();
      return;
    }

    document.getElementById("signout").addEventListener("click", signOut);
    var second = document.getElementById("signout-2");
    if (second) second.addEventListener("click", signOut);

    wireSearch("character-search", "character-results", function (term, resultsId) {
      var shown = 0;
      Array.prototype.forEach.call(document.querySelectorAll("#characters-body [data-search]"), function (card) {
        card.hidden = !!term && card.dataset.search.indexOf(term) === -1;
        if (!card.hidden) shown++;
      });
      var results = document.getElementById(resultsId);
      if (results) results.textContent = term ? shown + " matching" : "";
    });
    wireSearch("guild-search", "guild-results", function (term, resultsId) {
      filterRows("#guilds", term, resultsId, "No members match that search.");
    });

    Promise.all([
      request("/api/account"),
      request("/api/account/characters"),
      request("/api/account/guilds"),
      request("/api/account/discord")
    ]).then(function (results) {
      state.account = results[0];
      state.characters = results[1];
      state.guilds = results[2];
      state.discord = results[3];

      renderAccount(state.account);
      renderDiscord(state.discord);
      renderCharacters(state.characters);
      renderGuilds(state.guilds);
      renderActivity(state.characters, state.guilds);
      wireCharacters(state.characters);
      loadRoadRewards();
      loadGifts();

    }).catch(function (error) {
      if (error.message === "unauthenticated") return;
      showError("Could not load your account right now. Try again in a moment.");
    });
  }

  load();
})();
