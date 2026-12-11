/* Site navigation, loaded by every page. On narrow screens (see the 1160px rule in styles.css)
   the links fold behind the Menu button so the sticky bar keeps one fixed height. Without
   JavaScript the button stays hidden and the links simply wrap under the logo. */
(function () {
  "use strict";

  var header = document.querySelector(".site-nav");
  var button = header && header.querySelector(".nav-toggle");
  var menu = header && header.querySelector("nav");
  if (!button || !menu) return;

  function setOpen(open) {
    header.classList.toggle("open", open);
    button.setAttribute("aria-expanded", open ? "true" : "false");
  }

  header.classList.add("collapsible");
  button.hidden = false;
  button.addEventListener("click", function () {
    setOpen(!header.classList.contains("open"));
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && header.classList.contains("open")) {
      setOpen(false);
      button.focus();
    }
  });
  // A tap outside the bar closes the menu, as people expect from a dropdown.
  document.addEventListener("click", function (event) {
    if (header.classList.contains("open") && !header.contains(event.target)) setOpen(false);
  });
  // Tapping a link in the open menu closes it (a link to a spot on this page would otherwise leave
  // the menu covering it). Focus goes back to the Menu button, since the link has just been hidden.
  // Search opens its own dialog and takes the focus itself, so it only closes the menu.
  menu.addEventListener("click", function (event) {
    if (!header.classList.contains("open") || !event.target.closest) return;
    if (event.target.closest("a")) {
      setOpen(false);
      button.focus();
    } else if (event.target.closest(".nav-search")) {
      setOpen(false);
    }
  });
})();

/* The nav menus (Guides, Database, Hunting Road, Community, Server). Hover opens them on a wide screen (CSS);
   this adds click and keyboard: the button toggles its menu, Escape or a click elsewhere closes it,
   and opening one closes the others. In the folded Menu the groups are always open (CSS). */
(function () {
  "use strict";

  var groups = Array.prototype.slice.call(document.querySelectorAll(".site-nav .nav-group"));
  if (!groups.length) return;

  function setOpen(group, open) {
    group.classList.toggle("open", open);
    group.querySelector(".nav-group-toggle").setAttribute("aria-expanded", open ? "true" : "false");
  }

  groups.forEach(function (group) {
    var toggle = group.querySelector(".nav-group-toggle");
    toggle.addEventListener("click", function (event) {
      var open = !group.classList.contains("open");
      groups.forEach(function (other) { setOpen(other, false); });
      setOpen(group, open);
      if (open) {
        var first = group.querySelector(".nav-menu a");
        if (first && event.detail === 0) first.focus(); // opened with the keyboard: move into the menu
      }
    });
    group.addEventListener("focusout", function (event) {
      if (!group.contains(event.relatedTarget)) setOpen(group, false);
    });
  });
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    groups.forEach(function (group) {
      if (group.classList.contains("open")) {
        setOpen(group, false);
        group.querySelector(".nav-group-toggle").focus();
      }
    });
  });
  document.addEventListener("click", function (event) {
    groups.forEach(function (group) { if (!group.contains(event.target)) setOpen(group, false); });
  });
})();

/* The account button at the end of the bar (dev/shell/nav.html): "Sign in" to /account.html in the HTML (the
   account page sends a visitor who is not signed in to the sign-in form), which this script points at the home
   page's sign-in form (/#login-form). With a saved sign-in that has not expired (the same test as js/main.js, no
   API call) it reads "Account" and goes to /account.html. */
(function () {
  "use strict";

  var link = document.querySelector(".site-nav .nav-account");
  if (!link) return;
  var signedIn = false;
  try {
    var token = localStorage.getItem("hvmhfz.token");
    if (token) {
      var payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      signedIn = payload.exp * 1000 > Date.now() + 30000;
    }
  } catch (error) {
    signedIn = false;
  }
  if (signedIn) link.textContent = "Account";
  else if (link.getAttribute("aria-current") !== "page") link.href = "/#login-form";
})();

/* Server status in the bar on every page: a dot and the hunters online, from GET /api/public/status
   (the API checks the game's ports every 30 s). Clicking it opens the panel with each port's state and
   what to type into the launcher; host, ports, mode and version come from the same answer, so the
   HTML values in dev/shell/nav.html are only the fallback while the API is unreachable. The last
   answer is kept in sessionStorage so the next page shows it at once instead of "Server". */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var KEY = "hvmhfz.status";
  var REFRESH_MS = 60000;
  var box = document.querySelector(".site-nav .nav-status");
  if (!box) return;
  var toggle = box.querySelector(".nav-status-toggle");
  var panel = box.querySelector(".nav-status-panel");
  var label = box.querySelector(".nav-status-label");
  var title = box.querySelector(".nav-status-title");
  var sub = box.querySelector(".nav-status-sub");
  var ports = box.querySelector(".nav-status-ports");
  var timer = null;

  function hunters(n) { return n === 1 ? "1 hunter" : n.toLocaleString() + " hunters"; }

  function ago(iso) {
    var s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (!isFinite(s)) return "";
    if (s < 60) return "just now";
    var m = Math.round(s / 60);
    return m === 1 ? "1 minute ago" : m + " minutes ago";
  }

  /* The home page's status line under the Play button ([data-hero-status]): the state in words, without the
     hunter count (the bar beside the logo has it); hidden while the check can't be reached. */
  function heroStatus(state, status) {
    var up = state === "online" || (state === "degraded" && status && status.online);
    var words = up ? "Server online" : state === "degraded" ? "Partial outage"
        : state === "offline" ? "Server offline: restarts are announced on Discord" : null;
    document.querySelectorAll("[data-hero-status]").forEach(function (line) {
      line.setAttribute("data-state", up ? "online" : state);
      line.querySelector(".hero-status-label").textContent = words || "";
      line.hidden = !words;
    });
  }

  function render(status) {
    var state = status ? status.state : "unknown";
    box.setAttribute("data-state", state);
    var count = status && typeof status.players === "number" ? status.players : null;
    if (state === "online" || (state === "degraded" && status.online)) {
      label.textContent = count === null ? "Online" : count.toLocaleString() + " online";
      title.textContent = state === "online" ? "Online" : "Online, with a port down";
      sub.textContent = (count === null ? "Hunters online unknown" : hunters(count) + " online")
          + ". Checked " + ago(status.checkedAt) + ".";
    } else if (state === "degraded") {
      label.textContent = "Partial outage";
      title.textContent = "Partial outage";
      sub.textContent = "The game is not taking logins right now. Checked " + ago(status.checkedAt) + ".";
    } else if (state === "offline") {
      label.textContent = "Offline";
      title.textContent = "Offline";
      sub.textContent = "The game server is not answering. Restarts are announced on Discord. Checked "
          + ago(status.checkedAt) + ".";
    } else {
      label.textContent = "Status unknown";
      title.textContent = "Status unknown";
      sub.textContent = "The status check could not be reached. The connection details below still apply.";
    }
    toggle.setAttribute("aria-label", "Server status: " + label.textContent + ". Show how to connect");
    heroStatus(state, status);

    while (ports.firstChild) ports.removeChild(ports.firstChild);
    (status && status.ports || []).forEach(function (port) {
      var li = document.createElement("li");
      li.className = port.open ? "is-open" : "is-closed";
      var name = document.createElement("span");
      name.textContent = port.name + " " + port.port;
      var verdict = document.createElement("span");
      verdict.className = "nav-port-state";
      verdict.textContent = port.open ? "answering" : "not answering";
      li.appendChild(name);
      li.appendChild(verdict);
      ports.appendChild(li);
    });

    var connect = status && status.connect;
    if (connect) {
      /* The API reports the address the game server is on, an IP. The panel shows the host name from
         dev/shell/nav.html as the host and keeps the reported IP as the fallback; a name from the API
         (not an IPv4) takes the host's place. */
      var reported = connect.host ? String(connect.host) : "";
      var isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(reported);
      box.querySelectorAll("[data-connect]").forEach(function (node) {
        var key = node.getAttribute("data-connect");
        var value = key === "ip" ? (isIp ? reported : "") : key === "host" ? (isIp ? "" : reported) : connect[key];
        if (value !== undefined && value !== null && value !== "") node.textContent = String(value);
      });
    }
  }

  function load() {
    fetch(API + "/api/public/status", { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (status) {
        try { sessionStorage.setItem(KEY, JSON.stringify(status)); } catch (error) { /* private mode */ }
        render(status);
      })
      .catch(function () { render(null); });
  }

  function schedule() {
    clearInterval(timer);
    timer = setInterval(function () { if (!document.hidden) load(); }, REFRESH_MS);
  }

  function setOpen(open) {
    panel.hidden = !open;
    box.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  toggle.addEventListener("click", function (event) {
    event.stopPropagation();
    setOpen(panel.hidden);
  });
  document.addEventListener("click", function (event) {
    if (!panel.hidden && !box.contains(event.target)) setOpen(false);
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !panel.hidden) {
      setOpen(false);
      toggle.focus();
    }
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });

  box.querySelectorAll("[data-nav-copy]").forEach(function (button) {
    button.addEventListener("click", function () {
      var node = box.querySelector('[data-connect="' + button.getAttribute("data-nav-copy") + '"]');
      var text = node ? node.textContent : "";
      var done = function () {
        button.textContent = "Copied";
        setTimeout(function () { button.textContent = "Copy"; }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { button.textContent = "Select it"; });
      } else {
        button.textContent = "Select it";
      }
    });
  });

  try {
    var last = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (last && last.checkedAt) render(last);
  } catch (error) { /* ignore a damaged entry */ }
  load();
  schedule();
})();

/* Discord counts: the bar's Discord button on every page (dev/shell/nav.html, .nav-discord) and the home page's
   Discord card ([data-discord-card]). The numbers come from the API's GET /api/public/discord/counts (our server and
   the main Hunsterverse server, read from Discord at most every 10 minutes); when the API is not there or has no
   numbers for our server, from Discord's public invite (our server only: the main-server line stays out). With
   nothing, the button and card show no numbers. The answer is kept 10 minutes in sessionStorage (a failure 2
   minutes), so moving between pages does not ask again. The main server gets no link (owner's rule). */
var HvDiscord = (function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var INVITE = "NQrvRdRwU8";
  var KEY = "hvmhfz.discord";
  var KEEP_MS = 10 * 60 * 1000;
  var KEEP_EMPTY_MS = 2 * 60 * 1000;
  var STALE_MS = 2 * 24 * 60 * 60 * 1000; // a weekly figure older than this is not shown
  var FLOOR_DISCORD = 1;  // "+N this week" on the button and card: from 1
  var FLOOR_HUNTERS = 3;  // "N new hunters this week": from 3 (fewer is not worth saying)

  /* A weekly gain to show, or null: a whole number at or above its floor, from an answer that is not marked stale
     and whose updatedAt is known and under 2 days old (a missing field, the API without the numbers, shows nothing). */
  function weekly(value, floor, updatedAt, stale) {
    if (stale === true || typeof value !== "number" || !isFinite(value) || value < floor) return null;
    var at = typeof updatedAt === "string" ? Date.parse(updatedAt) : NaN;
    if (!isFinite(at) || Date.now() - at > STALE_MS) return null;
    return Math.floor(value);
  }

  function pick(server) {
    return server && typeof server.members === "number"
      ? { members: server.members, online: typeof server.online === "number" ? server.online : null,
          joinedWeek: weekly(server.joinedWeek, FLOOR_DISCORD, server.updatedAt, server.stale) }
      : null;
  }

  function pickHunters(hunters) {
    return hunters && typeof hunters === "object"
      ? weekly(hunters.newWeek, FLOOR_HUNTERS, hunters.updatedAt, hunters.stale) : null;
  }

  /* 155 -> "155", 12,681 -> "12,681", 143,464 -> "143k", 1,250,000 -> "1.2M": rounded down, never more than there are. */
  function round(n) {
    if (n >= 1e6) return (Math.floor(n / 1e5) / 10).toLocaleString("en-US") + "M";
    if (n >= 1e5) return Math.floor(n / 1000) + "k";
    return n.toLocaleString("en-US");
  }

  function fromInvite() {
    return fetch("https://discord.com/api/v10/invites/" + INVITE + "?with_counts=true")
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (invite) {
        return pick({ members: invite.approximate_member_count, online: invite.approximate_presence_count });
      });
  }

  function fetchCounts() {
    return fetch(API + "/api/public/discord/counts")
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (body) {
        var counts = { ours: pick(body && body.ours), main: pick(body && body.main), hunters: pickHunters(body && body.hunters) };
        if (counts.ours) return counts;
        return fromInvite().then(function (ours) { counts.ours = ours; return counts; },
          function () { return counts; });
      }, function () {
        return fromInvite().then(function (ours) { return { ours: ours, main: null, hunters: null }; });
      })
      .catch(function () { return { ours: null, main: null, hunters: null }; });
  }

  function showCounts(counts) {
    var ours = counts && counts.ours, main = counts && counts.main;
    // the weekly gains were checked (floor, freshness) when the answer came; a kept answer is only type-checked here
    var joined = ours && typeof ours.joinedWeek === "number" && ours.joinedWeek >= FLOOR_DISCORD ? Math.floor(ours.joinedWeek) : null;
    var hunters = counts && typeof counts.hunters === "number" && counts.hunters >= FLOOR_HUNTERS ? Math.floor(counts.hunters) : null;
    document.querySelectorAll(".nav-discord").forEach(function (link) {
      link.setAttribute("data-state", ours ? "ok" : "none");
      var n = link.querySelector(".nav-discord-n");
      if (n) n.textContent = ours ? round(ours.members) : "";
      var week = link.querySelector(".nav-discord-week");
      if (week) {
        week.hidden = !joined;
        week.textContent = joined ? " +" + round(joined) + " this week" : "";
      }
      link.title = ours
        ? "Our Discord: " + ours.members.toLocaleString("en-US") + " members"
          + (ours.online !== null ? ", " + ours.online.toLocaleString("en-US") + " online" : "")
          + (joined ? ". " + joined.toLocaleString("en-US") + (joined === 1 ? " person" : " people")
            + " joined our Discord in the last 7 days" : "")
        : "Join our Discord";
    });
    // The card's HTML holds stand-ins ("the hunters", a hidden "(00 online)") of about the numbers' size.
    document.querySelectorAll("[data-discord-card]").forEach(function (card) {
      var members = card.querySelector("[data-discord-members]");
      var online = card.querySelector("[data-discord-online]");
      var sub = card.querySelector("[data-discord-sub]");
      var growth = card.querySelector("[data-discord-growth]");
      if (members && ours) members.textContent = round(ours.members) + " hunters";
      if (online && ours && ours.online !== null) online.textContent = " (" + round(ours.online) + " online)";
      if (sub && main) sub.textContent = "Part of Hunsterverse: " + round(main.members) + " members on its main Discord.";
      if (growth) {
        var parts = [];
        if (hunters) parts.push(round(hunters) + " new hunters this week");
        if (joined) parts.push("+" + round(joined) + " on Discord" + (hunters ? "" : " this week"));
        growth.hidden = !parts.length;
        growth.textContent = parts.join(" \u00b7 ");
        growth.title = joined ? joined.toLocaleString("en-US") + (joined === 1 ? " person" : " people")
          + " joined our Discord in the last 7 days" : "";
      }
      card.setAttribute("data-state", ours ? "ok" : "none");
      // without an online count its stand-in stays hidden but keeps its place (no jump in any case)
      card.toggleAttribute("data-online", !!(ours && ours.online !== null));
    });
  }

  function loadCounts() {
    try {
      var kept = JSON.parse(sessionStorage.getItem(KEY) || "null");
      var keep = kept && kept.counts && kept.counts.ours ? KEEP_MS : KEEP_EMPTY_MS;
      if (kept && typeof kept.at === "number" && Date.now() - kept.at < keep && Date.now() >= kept.at) {
        showCounts(kept.counts);
        return;
      }
    } catch (error) { /* a damaged entry: ask again */ }
    fetchCounts().then(function (counts) {
      try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), counts: counts })); } catch (error) { /* private mode */ }
      showCounts(counts);
    });
  }

  if (document.querySelector(".nav-discord, [data-discord-card]")) loadCounts();
  return { round: round, show: showCounts };
})();

/* Breadcrumbs on a detail page (one monster, quest, hunter or guild): HvCrumbs.item(name) puts the
   item's name last. The trail itself comes from dev/shell/pages.json (dev/site-shell.py). If its last
   crumb is a stand-in (data-crumb-item) the name replaces it; otherwise that crumb (the list page)
   becomes a link and the name is added after it. Calling it again only changes the name.
   It also gives the page its canonical link when the HTML has none (detail pages: dev/site-shell.py writes
   none, because one address serves every item): the page with only the parameters that name the item
   (CANONICAL_KEYS), so search engines keep /quest.html?id=1 and /quest.html?id=2 apart and drop ?rank= and
   the like. A page with a better address sets its own first (the monster page: /db/monster/<slug>.html). */
window.HvCrumbs = {
  CANONICAL_KEYS: ["m", "id", "slot", "type"],
  canonical: function (href) {
    var link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = new URL(href, "https://frontier.hunsterverse.net/").href;
  },
  item: function (name) {
    if (!document.querySelector('link[rel="canonical"]')) {
      var params = new URLSearchParams(location.search), keep = new URLSearchParams();
      this.CANONICAL_KEYS.forEach(function (key) { if (params.get(key)) keep.set(key, params.get(key)); });
      this.canonical(location.pathname + (keep.toString() ? "?" + keep.toString() : ""));
    }
    var list = document.querySelector("nav.breadcrumbs ol");
    if (!list || !name) return;
    var last = list.lastElementChild;
    if (!last) return;
    if (!last.hasAttribute("data-crumb-item")) {
      var link = document.createElement("a");
      link.href = location.pathname;
      link.textContent = last.textContent;
      last.textContent = "";
      last.removeAttribute("aria-current");
      last.appendChild(link);
      last = document.createElement("li");
      last.setAttribute("aria-current", "page");
      last.setAttribute("data-crumb-item", "");
      list.appendChild(last);
    }
    last.textContent = name;
  }
};

/* The site bar's real height as --site-nav-h (its border, or a bar that wraps), for everything that sticks under it:
   the sub-tabs, the Frontier guide's side column, the page nav (js/page-nav.js) and html's scroll-padding-top. */
(function () {
  "use strict";

  var header = document.querySelector("header.site-nav");
  if (!header) return;
  var root = document.documentElement;
  function measure() {
    var h = header.getBoundingClientRect().height;
    if (h && root.style.getPropertyValue("--site-nav-h") !== h + "px") root.style.setProperty("--site-nav-h", h + "px");
  }
  measure();
  if (window.ResizeObserver) new ResizeObserver(measure).observe(header);
  else window.addEventListener("resize", measure);
})();
