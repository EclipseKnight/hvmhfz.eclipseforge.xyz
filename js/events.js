/* Server events: what is running, event quest pool, festa prizes. */
(function () {
  "use strict";

  // The text of each card's "how it works" part: js/event-info.js (a script tag in the page, require under node).
  var INFO = typeof HvEventInfo !== "undefined" ? HvEventInfo : require("./event-info.js");
  // What each event gives, with item ids (js/event-rewards.js, written by dev/make-event-rewards.py).
  var REWARDS = typeof HvEventRewards !== "undefined" ? HvEventRewards : typeof require === "function" ? require("./event-rewards.js") : {};

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var state = { q: "" };
  var quests = [];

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
    if (isNaN(d.getTime())) return "Unknown";
    if (typeof window !== "undefined" && window.HvTime) return HvTime.text(d, { time: false });
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(d);
  }

  function titleCase(value) {
    return String(value || "").split(/\s+/).map(function (word) {
      return word ? word.charAt(0).toUpperCase() + word.slice(1) : "";
    }).join(" ");
  }

  function table(headers, rows) {
    var wrap = el("div", "table-wrap");
    var t = el("table", "data-table");
    var thead = el("thead");
    var hr = el("tr");
    headers.forEach(function (h) { hr.appendChild(el("th", null, h)); });
    thead.appendChild(hr);
    t.appendChild(thead);
    var tbody = el("tbody");
    rows.forEach(function (r) {
      var tr = el("tr");
      r.forEach(function (cell) {
        if (cell && cell.nodeType) {
          var td = el("td");
          td.appendChild(cell);
          tr.appendChild(td);
        } else {
          tr.appendChild(el("td", null, cell));
        }
      });
      tbody.appendChild(tr);
    });
    t.appendChild(tbody);
    wrap.appendChild(t);
    return wrap;
  }

  // The API's /api/public/events lists only what the old game tables hold (its 2023 "diva" row is stale and is not
  // shown). Every event's dates come from the live schedules, the festival and the calendar, never from this file.
  // Pallone Fest: the first run (7 days of play, then 7 days of rewards; a new run every 4 weeks after it). The
  // calendar API lists the runs; these two dates are only for the static card shown while the calendar cannot be read.
  var PALLONE_START = Date.UTC(2026, 11, 17, 15, 0);
  var PALLONE_FIRST_END = Date.UTC(2026, 11, 31, 15, 0);
  var PALLONE_GUIDE = "/guide-frontier-events.html#pallone-fest";

  // In the visitor's time zone (js/time.js): "6 Nov, 01:00 CET".
  function shortDate(ms) {
    if (typeof window !== "undefined" && window.HvTime) return HvTime.text(ms, { year: "auto" });
    return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
  }

  // The calendar's run of an event that is on now (which = "now") or the first one after now ("next"), or null.
  function calendarRun(calendar, event, now, which) {
    var runs = calendar && Array.isArray(calendar.runs) ? calendar.runs : [];
    return runs.filter(function (r) {
      if (!r || r.event !== event || ms(r.startsAt) === null || ms(r.endsAt) === null) return false;
      return which === "now" ? ms(r.startsAt) <= now && now < ms(r.endsAt) : ms(r.startsAt) > now;
    }).sort(function (a, b) { return ms(a.startsAt) - ms(b.startsAt); })[0] || null;
  }

  // A card without a live schedule row: its badge and its next date from the calendar; no dates without one.
  function plannedCard(key, name, calendar, now, text) {
    var on = calendarRun(calendar, key, now, "now"), next = calendarRun(calendar, key, now, "next");
    return { key: key, name: name, badge: on ? "Live" : next ? "From " + shortDate(ms(next.startsAt)) : "Comes and goes", text: text };
  }

  function festaCard(festa, now, calendar) {
    var phases = { entry: ["Sign-up and vote", "Sign-up ends", "entryEnd"], souls: ["Collecting souls", "Souls count until", "soulsEnd"],
      judging: ["Judging", "Prizes open", "judgingEnd"], rewards: ["Prizes open", "Take yours before", "rewardsEnd"] };
    var festival = (festa && festa.festival) || {};
    var phase = phases[festival.phase];
    var next = calendarRun(calendar, "festa", now, "next");
    var card = { key: "festival", name: "Hunter Festival", details: [] };
    if (phase) {
      card.badge = "Live";
      card.text = phase[0] + "." + endsText(phase[1], festival[phase[2]]);
      if (next) card.details.push("Next festival: " + longDate(ms(next.startsAt)));
    } else {
      card.badge = next ? "From " + shortDate(ms(next.startsAt)) : "Comes and goes";
      card.text = (festa ? "No festival is on now." : "Two teams collect Souls for prizes.") + " It takes turns with Diva Defense.";
    }
    return card;
  }

  var TOURNAMENTS = "/tournaments.html";

  var MEZFES = { key: "mezfes", name: "MezFes", badge: "Live", text: "Open every day. Tickets refill each Monday, 00:00 JST" +
    (typeof window !== "undefined" && window.HvTime ? " (" + HvTime.boundary(Date.UTC(2026, 10, 8, 15, 0), "JST", 9,
      { date: "weekday" }).replace(/ \(.*\)$/, "") + ")" : "") + "." };

  // Cards for what has no schedule from the game server: always there, whatever the API says.
  function alwaysCards() {
    return [
      { key: "raviente", name: "Raviente", badge: "Live", text: "Open all the time: a server-wide hunt, no set start. Join at Kieru in the Caravan area." },
      { key: "caravan_rankings", name: "Caravan rankings", badge: "Live", text: "Merit points from caravan quests rank hunters and guilds each week. Look for the boards in the Caravan area." },
      { key: "sky_corridor", name: "Sky Corridor", badge: "Live", text: "The Sky Corridor is open: climb floors, clear Duremudira and fill the town's goals.", href: "/sky-corridor.html", linkText: "Sky Corridor" },
      { key: "road_vote", name: "Hunting Road vote", badge: "Live", text: "Players design the next Road: submit, vote, and the winner goes live. A new rotation every two weeks.", href: "/road-vote.html", linkText: "Rotation and vote" },
      { key: "event_quests", name: "Event quests", badge: "Live", text: "The event quest list is always full: every loaded quest is listed. See the pool below.", href: "#event-quests", linkText: "Event quest pool" }
    ];
  }

  function palloneBase() {
    return { key: "pallone", name: "Pallone Fest", href: PALLONE_GUIDE, linkText: "Guide: Pallone Fest", details: [] };
  }

  var PALLONE_HOW = "Clear Pallone Grand Voyage routes for a score (client patch v1.47 or later), from the Pallone Fest menu at the Route Quest Counter in Mezeporta.";

  // The card of one calendar run (event = "pallone"; the API's phases are "event" and "rewards"; its start, core end
  // and end are on the run itself), or null. Whether the run is on, and in which part, is decided from now.
  function palloneRunCard(run, next, now) {
    var start = ms(run.startsAt), coreEnd = ms(run.coreEndsAt), end = ms(run.endsAt);
    if (start === null || end === null) return null;
    if (coreEnd === null) coreEnd = end;
    var card = palloneBase();
    if (now < start) {
      card.text = "Not started yet. " + PALLONE_HOW + endsText("It starts", run.startsAt);
      card.badge = "From " + shortDate(start);
    } else if (now < coreEnd) {
      card.text = "Event period: " + PALLONE_HOW + endsText("Scores count until", run.coreEndsAt);
      card.badge = "Live";
    } else {
      card.text = "Reward week: the final rankings are open. Take your prizes from the Pallone Fest menu at the Route Quest Counter." +
        endsText("Prizes can be claimed until", run.endsAt);
      card.badge = "Live";
    }
    var nextStart = next ? ms(next.startsAt) : null;
    if (nextStart !== null) card.details.push("Next run: " + longDate(nextStart));
    return card;
  }

  // Pallone Fest's card, from the first of these that has a run: the calendar's "pallone" (the run on now, in its event or
  // reward period) with "palloneNext" after it, or "palloneNext" alone; else the "runs" list, the runs with event "pallone"
  // (an API from before those two fields). If the calendar answered with neither, there is no card. Without a calendar
  // (an error, an older API with no "runs") the first run's known dates give a static card until that run is over.
  function palloneCard(calendar, now) {
    if (calendar && typeof calendar === "object") {
      var valid = function (r) { return r && r.event === "pallone" && ms(r.startsAt) !== null && ms(r.endsAt) !== null; };
      var runs = Array.isArray(calendar.runs) ? calendar.runs.filter(valid)
        .sort(function (a, b) { return ms(a.startsAt) - ms(b.startsAt); }) : null;
      var upcoming = (runs || []).filter(function (r) { return ms(r.startsAt) > now; });
      var cur = valid(calendar.pallone) && ms(calendar.pallone.endsAt) > now ? calendar.pallone : null;
      var nxt = valid(calendar.palloneNext) && ms(calendar.palloneNext.startsAt) > now ? calendar.palloneNext : null;
      if (cur || nxt) {
        if (cur) return palloneRunCard(cur, nxt || upcoming.filter(function (r) { return ms(r.startsAt) >= ms(cur.endsAt); })[0] || null, now);
        return palloneRunCard(nxt, upcoming.filter(function (r) { return ms(r.startsAt) > ms(nxt.startsAt); })[0] || null, now);
      }
      if (runs) {
        var current = runs.filter(function (r) { return ms(r.startsAt) <= now && now < ms(r.endsAt); })[0];
        var run = current || upcoming[0];
        if (!run) return null;
        return palloneRunCard(run, (current ? upcoming[0] : upcoming[1]) || null, now);
      }
    }
    if (now >= PALLONE_FIRST_END) return null;
    var card = palloneBase();
    var live = now >= PALLONE_START;
    card.badge = live ? "Live" : "From " + shortDate(PALLONE_START);
    card.text = (live ? "The first run is on. " : "The first run starts " + shortDate(PALLONE_START) + ". ") + PALLONE_HOW +
      " A new run every 4 weeks: 7 days of play, then 7 days to claim prizes.";
    return card;
  }

  // Today's static cards: what the page shows while /api/public/events/current is not there (an API
  // from before the schedules, or an error). Each card: name, badge, text, and optionally details
  // (extra lines), note (muted, e.g. a stale schedule) and href/linkText.
  function staticCards(festa, now, calendar) {
    var cup = plannedCard("speedrun_cup", "Speedrun Cup", calendar, now, "A week of timed clears of one quest, no sign-up. Prizes in the gift box.");
    cup.href = TOURNAMENTS;
    cup.linkText = "Standings";
    var vs = plannedCard("vs_bracket", "VS Bracket", calendar, now, "Two weeks, play whenever you like. Sign up with !vs join. Prizes in the gift box.");
    vs.href = TOURNAMENTS;
    vs.linkText = "Bracket";
    return [
      plannedCard("diva", "Diva Defense", calendar, now, "Three weeks: personal points, then the guild week, then rewards and the coin shop."),
      MEZFES,
      { key: "campaigns", name: "Event campaigns", badge: "Live", text: "New & Returning Hunter Pack once per character; Weekly Supply Drop every Monday." },
      cup,
      vs,
      festaCard(festa, now, calendar),
      palloneCard(calendar, now)
    ].filter(Boolean).concat(alwaysCards());
  }

  /* ---- cards from the API's schedule rows (/api/public/events/current) ---- */

  function ms(value) {
    var t = value ? Date.parse(value) : NaN;
    return isNaN(t) ? null : t;
  }

  function endsText(label, value) {
    var t = ms(value);
    return t === null ? "" : " " + label + " " + shortDate(t) + ".";
  }

  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  // The cup's phase in words, and the quest it is about.
  function cupCard(row, now) {
    var x = row.extra || {};
    var title = x.quest && x.quest.title;
    var card = { key: "speedrun_cup", name: "Speedrun Cup", href: TOURNAMENTS, linkText: "Standings" };
    if (row.phase === "upcoming") {
      card.text = "Not open yet." + endsText("Opens", row.phaseEndsAt || row.startsAt);
    } else if (row.phase === "open") {
      card.text = "Open: clear the quest as fast as you can, no sign-up." + endsText("Clears count until", row.phaseEndsAt);
    } else if (row.phase === "tallying") {
      card.text = "Clears are closed and the results are being tallied." + endsText("Results at", row.phaseEndsAt);
    } else if (row.phase === "results") {
      card.text = "Results are in; prizes are in the gift box." + endsText("Next cup starts", row.phaseEndsAt || row.endsAt);
    } else {
      card.text = "No quest in the cup's pool this week.";
    }
    card.details = [];
    if (title) card.details.push("Quest: " + title);
    return card;
  }

  // bracket is optional: /api/public/vs-bracket/current, only used to name the winner on the results.
  function vsCard(row, bracket) {
    var x = row.extra || {};
    var card = { key: "vs_bracket", name: "VS Bracket", href: TOURNAMENTS, linkText: "Bracket" };
    var entrants = Number(x.entrants) || 0;
    card.details = [];
    if (row.phase === "signup") {
      var until = ms(x.signup_ends_at || row.phaseEndsAt);
      card.text = "Sign-up open" + (until === null ? "" : " until " + shortDate(until)) + ": type !vs join in chat.";
    } else if (row.phase === "drawing") {
      card.text = "Sign-up is over; the bracket is being drawn.";
    } else if (row.phase === "no_bracket") {
      card.text = "Fewer than two hunters signed up, so there is no bracket this time.";
    } else if (row.phase === "round") {
      card.text = "Round " + x.round + " of " + x.rounds + " is open." + endsText("It ends", row.phaseEndsAt);
      if (x.quest && x.quest.title) card.details.push("Quest: " + x.quest.title);
    } else {
      card.text = "Finished; prizes are in the gift box.";
      var champion = bracket && bracket.bracket && bracket.bracket.champion;
      if (champion) card.details.push("Winner: " + champion);
    }
    if (entrants && row.phase !== "no_bracket") card.details.push(plural(entrants, "hunter", "hunters") + " entered");
    return card;
  }

  function divaRowCard(row) {
    var weeks = { personal: "Week 1: personal points, one Prayer Gem a day", tactics: "Week 2: guild week", rewards: "Week 3: reward lists and the coin shop" };
    var card = { key: "diva", name: "Diva Defense" };
    if (weeks[row.phase]) card.text = weeks[row.phase] + "." + endsText("The week ends", row.phaseEndsAt);
    else if (row.phase === "between") card.text = "A short pause between two weeks." + endsText("Next week starts", row.phaseEndsAt);
    else card.text = "The next Diva Defense is coming." + endsText("It starts", row.startsAt);
    var next = ms(((row.extra || {}).next_run || {}).starts_at);
    if (next !== null) card.details = ["Next Diva Defense: " + longDate(next)];
    return card;
  }

  // A campaign that was not shown before: only the open ones appear; none open means no card.
  function campaignsCard(row) {
    var open = (row.extra || {}).campaigns || [];
    var list = open.map(function (c) { return c.title; }).filter(Boolean);
    if (row.phase !== "open" || !list.length) return null;
    return { key: "campaigns", name: "Event campaigns", text: "Open now: " + list.join(", ") + "." + endsText("Next change", row.phaseEndsAt), details: [],
      open: open.map(function (c) { return c.id; }).filter(Boolean) };
  }

  // One schedule row as card data, or null when the row has nothing to show. The badge is "Live" once the
  // cycle has started, else "From <start>".
  function cardFromRow(row, now, bracket) {
    var card = null;
    if (!row) return null;
    if (row.event === "speedrun_cup") card = cupCard(row, now);
    else if (row.event === "vs_bracket") card = vsCard(row, bracket);
    else if (row.event === "diva") card = divaRowCard(row);
    else if (row.event === "campaigns") card = campaignsCard(row);
    if (!card) return null;
    var start = ms(row.startsAt);
    card.badge = start !== null && start > now ? "From " + shortDate(start) : "Live";
    if (row.stale) card.note = "Schedule may be out of date";
    return card;
  }

  // All cards: from the API's rows when it answered with any, else the static ones. An event with no row is
  // off and leaves its card out; MezFes (no schedule) and the festival stay as they were.
  function eventCards(current, festa, now, bracket, calendar) {
    var rows = current && Array.isArray(current.events) ? current.events : [];
    if (!rows.length) return staticCards(festa, now, calendar);
    var byEvent = {};
    rows.forEach(function (row) { byEvent[row.event] = row; });
    var cards = [];
    push(cards, cardFromRow(byEvent.diva, now, bracket));
    cards.push(MEZFES);
    ["campaigns", "speedrun_cup", "vs_bracket"].forEach(function (name) { push(cards, cardFromRow(byEvent[name], now, bracket)); });
    cards.push(festaCard(festa, now, calendar));
    push(cards, palloneCard(calendar, now));
    return cards.concat(alwaysCards());
  }

  function push(list, item) { if (item) list.push(item); }

  /* ---- the event calendar (/api/public/events/calendar): one featured event at a time ---- */

  function longDate(ms) {
    if (typeof window !== "undefined" && window.HvTime) return HvTime.text(ms, { weekday: true, year: "auto" });
    return new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
  }

  // "Now: <event> (to <date>). Next: <event> from <date>." from the calendar's current and next main event
  // runs; null when the calendar has neither (the API is older, or nothing is planned).
  // One lane's line; `label` ("Side event") starts it, lowercased words after it: "Side event now: ... Next: ...".
  function laneLine(label, cur, next) {
    var parts = [];
    var word = function (w) { return label ? label + " " + w.toLowerCase() : w; };
    if (cur && cur.name && ms(cur.coreEndsAt) !== null) parts.push(word("Now") + ": " + cur.name + " (to " + longDate(ms(cur.coreEndsAt)) + ").");
    if (next && next.name && ms(next.startsAt) !== null) parts.push((parts.length ? "Next" : word("Next")) + ": " + next.name + " from " + longDate(ms(next.startsAt)) + ".");
    return parts.length ? parts.join(" ") : null;
  }

  function calendarLine(calendar) {
    return calendar ? laneLine("", calendar.current, calendar.next) : null;
  }

  // The side event's line (Speedrun Cup, VS Bracket) from sideCurrent and sideNext: "Side event now: ... Next: ...".
  function sideLine(calendar) {
    return calendar ? laneLine("Side event", calendar.sideCurrent, calendar.sideNext) : null;
  }

  function runningEvents(festa, current, bracket, calendar) {
    return eventCards(current, festa, Date.now(), bracket, calendar);
  }

  // One titled list or paragraph of the "how it works" part; nothing when the text has none.
  function infoSection(box, id, title, body) {
    if (!body || (Array.isArray(body) && !body.length)) return null;
    var sec = el("div", "event-sec");
    sec.setAttribute("data-sec", id);
    sec.appendChild(el("h3", "event-sec-head", title));
    if (Array.isArray(body)) {
      var list = el(id === "how" ? "ol" : "ul", "event-list");
      body.forEach(function (line) { list.appendChild(el("li", null, line)); });
      sec.appendChild(list);
    } else {
      sec.appendChild(el("p", "event-sec-text", body));
    }
    box.appendChild(sec);
    return sec;
  }

  // A reward's name: its icon and a link to its item page (a reward that is no item links to the page about it).
  function rewardLink(reward, className) {
    var a = el("a", className);
    a.href = reward.href || "/item.html?id=" + reward.id;
    if (reward.id && typeof window !== "undefined" && window.HvGameIcons) a.appendChild(window.HvGameIcons.itemIcon({ id: reward.id }, "prize-icon"));
    a.appendChild(el("span", reward.id ? "names-item" : null, reward.name));
    return a;
  }

  // An event's reward lists, folded: name, how many and when, what it is good for. The campaigns show the packs that are
  // open (event.open, their ids from the schedule); without a schedule, the ones that never close.
  function rewardLists(event) {
    var data = REWARDS[event.key];
    var lists = ((data && data.lists) || []).filter(function (l) {
      return !l.campaign || (event.open && event.open.length ? event.open.indexOf(l.campaign) !== -1 : l.campaign !== 1225);
    });
    if (!lists.length) return null;
    var sec = el("div", "event-sec event-rewards");
    sec.setAttribute("data-sec", "rewards");
    sec.appendChild(el("h3", "event-sec-head", "Every reward, and what it is for"));
    lists.forEach(function (l) {
      var fold = el("details", "fold");
      var sum = el("summary");
      sum.appendChild(el("h3", null, l.title));
      sum.appendChild(el("span", "fold-hint", l.rows.slice(0, 3).map(function (r) { return r.name; }).join(", ") +
        (l.rows.length > 3 ? " and " + (l.rows.length - 3) + " more" : "")));
      fold.appendChild(sum);
      if (l.note) fold.appendChild(el("p", "reward-note", l.note));
      var ul = el("ul", "reward-list");
      l.rows.forEach(function (r) {
        var li = el("li");
        li.appendChild(rewardLink(r, "reward-name"));
        li.appendChild(el("span", "reward-how", r.how));
        if (r.use) li.appendChild(el("span", "reward-use", r.use));
        ul.appendChild(li);
      });
      fold.appendChild(ul);
      if (l.source) {
        var all = el("a", "reward-all", "The whole list");
        all.href = l.source;
        fold.appendChild(all);
      }
      sec.appendChild(fold);
    });
    return sec;
  }

  // The part a card opens: what the event is, how to take part, what you get, when, tips and links. "When"
  // adds what the card says right now (its live dates).
  function infoPanel(event, info, id) {
    var box = el("div", "event-more");
    box.id = id;
    box.hidden = true;
    var worth = (REWARDS[event.key] || {}).worth;
    if (worth) box.appendChild(el("p", "event-worth", worth));
    infoSection(box, "what", "What it is", info.what);
    infoSection(box, "how", "How to take part", info.steps);
    infoSection(box, "gets", "What you get", info.gets);
    var rewards = rewardLists(event);
    if (rewards) box.appendChild(rewards);
    var when = infoSection(box, "when", "When", info.when || event.text);
    if (when && info.when) {
      var now = el("p", "event-sec-text event-now");
      now.appendChild(el("b", null, "Right now: "));
      now.appendChild(document.createTextNode([event.text].concat(event.details || []).join(" ")));
      when.appendChild(now);
    }
    infoSection(box, "tips", "Tips", info.tips);
    if (typeof window !== "undefined" && window.HvNames) window.HvNames.apply(box, ".names-item");
    if ((info.links || []).length) {
      var sec = el("div", "event-sec");
      sec.setAttribute("data-sec", "links");
      sec.appendChild(el("h3", "event-sec-head", "More"));
      var list = el("ul", "event-list event-links");
      info.links.forEach(function (l) {
        var li = el("li");
        var a = el("a", null, l[0]);
        a.href = l[1];
        li.appendChild(a);
        list.appendChild(li);
      });
      sec.appendChild(list);
      box.appendChild(sec);
    }
    return box;
  }

  function setOpen(card, button, open) {
    button.setAttribute("aria-expanded", open ? "true" : "false");
    card.classList.toggle("is-open", open);
    card.querySelector(".event-more").hidden = !open;
  }

  // A card. Its name is a button (Enter and Space work; the tap area is the whole card) that opens the
  // card's "how it works" part below its live text; Escape inside it closes it again.
  // Monster names: Current / Official (js/names.js): the cards' names and texts (Raviente, a cup's quest) follow the
  // switch; a winner's name is a player's own and stays as written.
  function shown(text) { return typeof window !== "undefined" && window.HvNames ? window.HvNames.show(text) : text; }

  function eventCard(event) {
    var card = el("article", "tile event-tile");
    card.appendChild(el("p", "kicker", "Server event"));
    var info = INFO[event.key];
    var head = el("h2");
    var button = null;
    if (info) {
      var id = "event-more-" + event.key;
      button = el("button", "event-toggle", shown(event.name));
      button.type = "button";
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", id);
      button.addEventListener("click", function () { setOpen(card, button, button.getAttribute("aria-expanded") !== "true"); });
      head.appendChild(button);
    } else {
      head.textContent = shown(event.name);
    }
    card.appendChild(head);
    card.appendChild(el("p", "tile-meta", shown(event.text)));
    (event.details || []).forEach(function (line) { card.appendChild(el("p", "tile-meta", /^Winner: /.test(line) ? line : shown(line))); });
    if (event.note) card.appendChild(el("p", "tile-meta muted", event.note));
    if (event.href) {
      var link = el("a", null, event.linkText);
      link.href = event.href;
      var p = el("p", "tile-meta event-link");
      p.appendChild(link);
      card.appendChild(p);
    }
    if (info) {
      var hint = el("span", "event-hint", "How it works");
      hint.setAttribute("aria-hidden", "true");
      card.appendChild(hint);
      var panel = infoPanel(event, info, "event-more-" + event.key);
      panel.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && !panel.hidden) { setOpen(card, button, false); button.focus(); }
      });
      card.appendChild(panel);
    }
    card.appendChild(el("span", event.badge === "Live" ? "badge event-live" : "badge", event.badge));
    return card;
  }

  function render(pool, festa, current, bracket, calendar) {
    var data = pool || {};
    var root = document.getElementById("events-root");
    clear(root);

    var panel = el("section", "panel");
    panel.appendChild(el("h2", "panel-head", "Running now"));
    var note = el("p", "panel-note", "Tap a card to see what the event is and how to take part. Times are in your own time zone. Each opened card lists its rewards with links. Speedrun Cup standings and the VS Bracket: ");
    var tournaments = el("a", null, "Tournaments");
    tournaments.href = TOURNAMENTS;
    note.appendChild(tournaments);
    note.appendChild(document.createTextNode("."));
    panel.appendChild(note);
    var line = calendarLine(calendar);
    if (line) {
      var next = el("p", "event-next", line);
      next.id = "events-next";
      panel.appendChild(next);
    }
    var sideText = sideLine(calendar);
    if (sideText) {
      var side = el("p", "event-next", sideText);
      side.id = "events-side-next";
      panel.appendChild(side);
    }
    var grid = el("div", "tile-grid event-grid");
    runningEvents(festa, current, bracket, calendar).forEach(function (e) { grid.appendChild(eventCard(e)); });
    panel.appendChild(grid);
    root.appendChild(panel);

    var prizePanel = el("section", "panel");
    prizePanel.id = "festa-prizes";
    prizePanel.appendChild(el("h2", "panel-head", "Festa prizes"));
    var prizes = data.prizes || [];
    if (!prizes.length) {
      prizePanel.appendChild(el("p", "empty-state", pool ? "No prize table loaded." : "The prize table could not be loaded. Try again in a moment."));
    } else {
      prizePanel.appendChild(el("p", "panel-note", "Prizes your Festa souls unlock, by tier. Souls are not spent."));
      var byTier = {};
      prizes.forEach(function (p) {
        if (!byTier[p.tier]) byTier[p.tier] = [];
        byTier[p.tier].push(p);
      });
      var tiers = Object.keys(byTier).sort(function (a, b) { return Number(a) - Number(b); });
      var tabs = el("div", "tabs");
      var prizeBody = el("div");
      var currentTier = tiers[0];
      var festaNames = {}; // the API's own names are older, and empty for some
      ((REWARDS.festival || {}).lists || []).forEach(function (l) { l.rows.forEach(function (r) { if (r.id) festaNames[r.id] = r.name; }); });

      function renderTier(tier) {
        clear(prizeBody);
        var rows = byTier[tier].map(function (p) {
          var name = el("span", "prize-name"); // every prize is an item: its page by id, its name as on that page
          if (p.itemId) name.appendChild(rewardLink({ id: p.itemId, name: festaNames[p.itemId] || p.itemName || ("Item " + p.itemId) }));
          else name.appendChild(document.createTextNode(p.itemName || "Item"));
          if (window.HvNames) window.HvNames.apply(name, ".names-item");
          return [p.type, Number(p.soulsReq).toLocaleString(), name, "x" + p.quantity];
        });
        prizeBody.appendChild(table(["Type", "Souls", "Item", "Qty"], rows));
      }

      tiers.forEach(function (tier) {
        var tab = el("button", "tab", "Tier " + tier);
        tab.type = "button";
        tab.setAttribute("role", "tab");
        tab.setAttribute("aria-selected", tier === currentTier ? "true" : "false");
        tab.addEventListener("click", function () {
          currentTier = tier;
          Array.prototype.forEach.call(tabs.children, function (other) {
            other.setAttribute("aria-selected", other === tab ? "true" : "false");
          });
          renderTier(tier);
        });
        tabs.appendChild(tab);
      });
      prizePanel.appendChild(tabs);
      prizePanel.appendChild(prizeBody);
      renderTier(currentTier);
    }
    var questPanel = el("section", "panel");
    questPanel.id = "event-quests";
    var head = el("div", "panel-head-row");
    head.appendChild(el("h2", "panel-head", "Event quest pool"));
    var search = el("label", "search");
    search.appendChild(el("span", "search-label", "Filter"));
    var input = el("input");
    input.type = "search";
    input.placeholder = "Quest id or type";
    input.value = state.q;
    search.appendChild(input);
    head.appendChild(search);
    questPanel.appendChild(head);
    questPanel.appendChild(el("p", "panel-note", pool
      ? (data.questCount || quests.length) + " event quests have been loaded on this server" +
        ((data.questCount || 0) > quests.length ? "; the list holds the most recent " + quests.length : "") +
        ". Each id opens the quest's page."
      : "The event quest pool could not be loaded. Try again in a moment."));
    var questBody = el("div");
    questPanel.appendChild(questBody);
    // 25 quests to a page (js/pager.js); the filter goes first, then the pager, from page 1.
    var questNav = el("nav");
    questPanel.appendChild(questNav);
    var questPager = HvPager.create(questNav, { size: 25, sizes: [25, 50, 100], label: "Event quest pages", noun: "quests",
      onChange: function () { renderQuests(); }, scrollTo: questPanel });
    root.appendChild(questPanel);
    root.appendChild(prizePanel);

    function renderQuests(reset) {
      clear(questBody);
      if (!pool) return;
      var q = state.q.trim().toLowerCase();
      var matches = quests.filter(function (q1) {
        return !q || String(q1.questId).indexOf(q) !== -1 || String(q1.questType).indexOf(q) !== -1;
      });
      if (reset) questPager.reset();
      questPager.total(matches.length);
      var rows = matches.slice(questPager.start(), questPager.end()).map(function (q1) {
        var link = el("a", null, String(q1.questId)); // the quest catalog has every quest file's page
        link.href = "/quest.html?id=" + encodeURIComponent(q1.questId);
        return [link, "Type " + q1.questType, q1.maxPlayers || "-", date(q1.startTime)];
      });
      if (!rows.length) {
        questBody.appendChild(el("p", "empty-state", "No event quest matches that filter."));
        return;
      }
      questBody.appendChild(table(["Quest", "Type", "Players", "Added"], rows));
    }
    input.addEventListener("input", function (event) {
      state.q = event.target.value;
      renderQuests(true);
    });
    renderQuests(true);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { staticCards: staticCards, eventCards: eventCards, palloneCard: palloneCard, cardFromRow: cardFromRow, shortDate: shortDate, info: INFO, rewards: REWARDS, calendarLine: calendarLine, sideLine: sideLine };
  }
  if (typeof document === "undefined") return;

  // The festival, the schedules, the VS bracket and the calendar are optional: an API without them (404, error) still
  // shows the page, with today's static cards.
  function optional(path) {
    return fetch(API + path)
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  var festaRequest = optional("/api/public/festa");
  var currentRequest = optional("/api/public/events/current");
  var bracketRequest = optional("/api/public/vs-bracket/current");
  var calendarRequest = optional("/api/public/events/calendar");

  // The quest pool and the prize table come from /api/public/events. When it does not answer the cards still
  // show (their text is in js/event-info.js and the static schedule), with a note in place of the pool.
  var poolRequest = optional("/api/public/events");
  Promise.all([poolRequest, festaRequest, currentRequest, bracketRequest, calendarRequest]).then(function (all) {
    quests = (all[0] && all[0].quests) || [];
    render(all[0], all[1], all[2], all[3], all[4]);
  });
})();
