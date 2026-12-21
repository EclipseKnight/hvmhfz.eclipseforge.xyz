/* Holiday events (holidays.html) and the holiday badge on the quest page (js/quest.js).

   Data: /data/holidays.json (dev/make-holidays.py): each season's town windows (Mezeporta Square's decorations and
   town music, yearly, UTC, client patch v1.50 and later), its quests with what their files say (rank, monsters,
   form, where in game) and the live event_quests rows of each (start, active days, inactive days), and its
   present (event_campaigns). Every status is worked out here from those rows at the time of viewing, so nothing
   needs editing when a season starts or ends:
     - a row with active days lists the quest from its start for that many days, then hides it for the inactive
       days, and starts again (Erupe's rotation; 365 days in all = every year);
     - a row with 0 active days is always listed;
     - a season with no row is "coming": not turned on on our server, so no date is promised.
   When /api/public/events sends activeDays with its rows and the whole list (quests.length = questCount), its rows
   replace the file's (applyLive), so a change on live shows without a rebuild.

   HvHolidays (window; module.exports under node): status(season, now), find(data, questId), ordered(data, now),
   townWindow(windows, now), rowWindow(row, now), applyLive(data, pool), questLine(season, now). */
(function () {
  "use strict";

  var DAY = 86400000;

  function parseMd(text, year) {
    // "12-09 03:00" in year -> ms (UTC)
    var m = /^(\d\d)-(\d\d) (\d\d):(\d\d)$/.exec(text);
    return Date.UTC(year, +m[1] - 1, +m[2], +m[3], +m[4]);
  }

  // One yearly window ({start, end, name}) around now: the occurrence that holds now, else the next one.
  function yearly(w, now) {
    var y = new Date(now).getUTCFullYear();
    var best = null;
    for (var year = y - 1; year <= y + 1; year++) {
      var start = parseMd(w.start, year);
      var end = parseMd(w.end, year);
      if (end <= start) end = parseMd(w.end, year + 1);
      if (start <= now && now < end) return { name: w.name, start: start, end: end, current: true };
      if (start > now && (!best || start < best.start)) best = { name: w.name, start: start, end: end, current: false };
    }
    return best;
  }

  // The season's town windows as their current or next occurrences, soonest first. Null when it has none.
  function townWindow(windows, now) {
    if (!windows || !windows.length) return null;
    var list = windows.map(function (w) { return yearly(w, now); }).filter(Boolean);
    list.sort(function (a, b) { return a.start - b.start; });
    var current = list.filter(function (w) { return w.current; })[0] || null;
    return { current: current, next: list.filter(function (w) { return !w.current; }), all: list };
  }

  // One live row: null when always listed (0 active days), else its open window holding now or the next one.
  function rowWindow(row, now) {
    var active = row.active || 0;
    if (!active) return null;
    var start = Date.parse(row.start);
    var cycle = (active + (row.inactive || 0)) * DAY;
    if (now < start) return { start: start, end: start + active * DAY, live: false };
    var k = cycle > 0 ? Math.floor((now - start) / cycle) : 0;
    var s = start + k * cycle;
    // (0 inactive days: the cycle is the active days, so the row never leaves the list: Erupe does the same)
    if (now < s + active * DAY) return { start: s, end: s + active * DAY, live: true, again: row.inactive > 0 ? s + cycle : null };
    return { start: s + cycle, end: s + cycle + active * DAY, live: false, again: s + 2 * cycle };
  }

  // Where a season stands at now.
  //   quests: {state: "live" | "scheduled" | "planned", start, end, again}; always: the quests listed all year;
  //   town: townWindow(); campaigns: [{campaign, state: "open" | "soon" | "over", ...}]; on: anything on now.
  function status(season, now) {
    var best = null;
    var always = [];
    (season.quests || []).forEach(function (q) {
      (q.listed || []).forEach(function (r) {
        var w = rowWindow(r, now);
        if (!w) { if (always.indexOf(q) < 0) always.push(q); return; }
        if (!best || (w.live && !best.live) || (w.live === best.live && w.start < best.start)) best = w;
      });
    });
    var quests = best ? { state: best.live ? "live" : "scheduled", start: best.start, end: best.end, again: best.again || null }
      : { state: "planned" };
    var town = townWindow(season.town, now);
    var campaigns = (season.campaigns || []).map(function (c) {
      var s = c.start ? Date.parse(c.start) : null, e = c.end ? Date.parse(c.end) : null;
      return { campaign: c, start: s, end: e, state: e !== null && now >= e ? "over" : s !== null && now < s ? "soon" : "open" };
    }).filter(function (c) { return c.state !== "over"; });
    var on = quests.state === "live" || !!(town && town.current) || campaigns.some(function (c) { return c.state === "open"; });
    // when it next matters: on now = 0; else the soonest of its quest start, town start, or its sort day
    var when = on ? 0 : Infinity;
    if (!on) {
      if (quests.state === "scheduled") when = Math.min(when, quests.start);
      if (town && town.all.length) when = Math.min(when, town.all[0].start);
      if (when === Infinity && season.sort) when = yearly({ start: season.sort + " 00:00", end: season.sort + " 00:01" }, now).start;
    }
    return { quests: quests, always: always, town: town, campaigns: campaigns, on: on, when: when };
  }

  function ordered(data, now) {
    return (data.seasons || []).map(function (s) { return { season: s, st: status(s, now) }; })
      .sort(function (a, b) {
        if (a.st.on !== b.st.on) return a.st.on ? -1 : 1;
        if (a.st.on) {   // both on now: the one ending first
          return endOf(a.st) - endOf(b.st);
        }
        return a.st.when - b.st.when;
      });
  }

  function endOf(st) {
    var ends = [];
    if (st.quests.state === "live") ends.push(st.quests.end);
    if (st.town && st.town.current) ends.push(st.town.current.end);
    return ends.length ? Math.min.apply(null, ends) : Infinity;
  }

  function find(data, questId) {
    var id = Number(questId);
    var seasons = (data && data.seasons) || [];
    for (var i = 0; i < seasons.length; i++) {
      var q = (seasons[i].quests || []).filter(function (x) { return x.id === id; })[0];
      if (q) return { season: seasons[i], quest: q };
    }
    return null;
  }

  // The API's rows (/api/public/events), when it sends them all with their rotation days: they replace the file's.
  function applyLive(data, pool) {
    var rows = pool && pool.quests;
    if (!rows || !rows.length || rows.length !== pool.questCount) return false;
    if (!rows.every(function (r) { return typeof r.activeDays === "number" && r.startTime; })) return false;
    var by = {};
    rows.forEach(function (r) {
      (by[r.questId] = by[r.questId] || []).push({ start: r.startTime, active: r.activeDays, inactive: r.inactiveDays || 0 });
    });
    (data.seasons || []).forEach(function (s) {
      (s.quests || []).forEach(function (q) {
        if (by[q.id]) q.listed = by[q.id]; else delete q.listed;
      });
    });
    return true;
  }

  /* ---- text ---- */

  function when(ms, opts) {
    if (typeof window !== "undefined" && window.HvTime) return HvTime.text(ms, opts || { year: "auto" });
    return new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }

  // One sentence on the season's quests, for the quest page and the season's list.
  function questLine(season, now) {
    var st = status(season, now);
    var q = st.quests;
    if (q.state === "live") return "Live now: on the event quest list until " + when(q.end) + "." +
      (q.again ? " Back every year; next from " + when(q.again) + "." : "");
    if (q.state === "scheduled") return "Scheduled: on the event quest list from " + when(q.start) + " to " + when(q.end) +
      ", then every year.";
    return "Coming: not turned on on our server yet, so there is no date yet.";
  }

  var api = { status: status, find: find, ordered: ordered, townWindow: townWindow, rowWindow: rowWindow,
    applyLive: applyLive, questLine: questLine, yearly: yearly };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  window.HvHolidays = api;

  /* ---- the Holiday events page ---- */

  var root = document.getElementById("holidays-root");
  if (!root) return;
  var API = "https://api.hvmhfz.eclipseforge.xyz";

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function timeNode(ms) {
    if (window.HvTime) return HvTime.node(ms, { year: "auto" });
    return el("span", null, when(ms));
  }

  // a paragraph from parts: strings and [ms] for a time
  function line(className, parts) {
    var p = el("p", className);
    parts.forEach(function (part) {
      if (part === null || part === undefined) return;
      if (typeof part === "number") p.appendChild(timeNode(part));
      else if (part.nodeType) p.appendChild(part);
      else p.appendChild(document.createTextNode(part));
    });
    return p;
  }

  function chip(text, kind) {
    return el("span", "badge holiday-chip" + (kind ? " holiday-chip-" + kind : ""), text);
  }

  function questLink(q) {
    var a = el("a", null, q.name);
    a.href = "/quest.html?id=" + q.id;
    return a;
  }

  function seasonSection(season, st, patch, now) {
    var sec = el("section", "panel holiday-season");
    sec.id = season.key;
    var head = el("div", "panel-head holiday-head");
    var h = el("h2");
    var anchor = el("a", "holiday-anchor", season.name);
    anchor.href = "#" + season.key;
    h.appendChild(anchor);
    head.appendChild(h);
    var chips = el("span", "holiday-chips");
    var qs = st.quests.state;
    chips.appendChild(qs === "live" ? chip("Quests live now", "live") : qs === "scheduled" ? chip("Quests scheduled", "next")
      : chip("Quests coming", "planned"));
    if (st.town && st.town.current) chips.appendChild(chip("Town decorated now", "live"));
    if (st.campaigns.some(function (c) { return c.state === "open"; })) chips.appendChild(chip("Present open", "live"));
    head.appendChild(chips);
    sec.appendChild(head);
    sec.appendChild(el("p", "holiday-about", season.about));

    var facts = el("ul", "holiday-facts");
    // the quests
    var li = el("li");
    li.appendChild(el("b", null, "Event quests: "));
    if (qs === "live") {
      li.appendChild(line(null, ["live now, on the list until ", st.quests.end, ".",
        st.quests.again ? " They come back every year; next from " : null, st.quests.again || null, st.quests.again ? "." : null]));
    } else if (qs === "scheduled") {
      li.appendChild(line(null, ["scheduled on our server: on the list from ", st.quests.start, " to ", st.quests.end,
        ", then every year."]));
    } else {
      li.appendChild(line(null, ["coming. Not turned on on our server yet, so there is no date yet."]));
    }
    if (st.always.length) {
      var al = line("holiday-always", ["Already on the list all year: "]);
      st.always.forEach(function (q, i) {
        if (i) al.appendChild(document.createTextNode(", "));
        al.appendChild(questLink(q));
      });
      al.appendChild(document.createTextNode("."));
      li.appendChild(al);
    }
    facts.appendChild(li);
    // the town
    li = el("li");
    li.appendChild(el("b", null, "Mezeporta Square: "));
    if (!st.town) {
      li.appendChild(line(null, ["no look of its own for this season."]));
    } else {
      var multi = season.town.length > 1;
      var parts = [];
      if (st.town.current) {
        parts.push(multi ? st.town.current.name + " look and town music now, until " : "decorated now, with its own town music, until ",
          st.town.current.end, ".");
      }
      // the windows still to come (a single-window season that is on now comes back next year: "every year" says it)
      var rest = multi ? st.town.next.filter(function (w) { return !st.town.current || w.start < st.town.current.start + 300 * DAY; })
        : (st.town.current ? [] : st.town.next);
      rest.forEach(function (w, i) {
        parts.push(i ? "; " : (st.town.current ? " Then " : ""), multi ? w.name + " look" : (st.town.current ? "decorations" : "decorations and town music"),
          " from ", w.start, " to ", w.end);
      });
      if (rest.length) parts.push(".");
      parts.push(" Every year.");
      li.appendChild(line(null, parts));
      li.appendChild(line("holiday-note", ["Needs client patch v" + patch + " or later (the launcher updates it)."]));
    }
    facts.appendChild(li);
    // the present
    st.campaigns.forEach(function (c) {
      var item = el("li");
      item.appendChild(el("b", null, c.campaign.title + ": "));
      var text = ["free on the Event Campaigns screen at the event tent in town, ",
        c.campaign.repeat === "once" ? "once per hunter, " : "", c.state === "soon" ? "from " : null, c.state === "soon" ? c.start : null,
        c.state === "soon" ? " " : null, c.end ? "until " : null, c.end || null, ". It gives "];
      text.push(c.campaign.items.map(function (it) { return it[0] + " x" + it[1]; }).join(", ") + ", into your item box.");
      item.appendChild(line(null, text));
      facts.appendChild(item);
    });
    sec.appendChild(facts);

    // the quest list
    var wrap = el("div", "table-wrap");
    var t = el("table", "data-table holiday-quests");
    var cap = el("caption", "visually-hidden", season.name + " quests");
    t.appendChild(cap);
    var thead = el("thead");
    var hr = el("tr");
    ["Quest", "Rank", "Monsters", "Form", "Where in game"].forEach(function (x) { hr.appendChild(el("th", null, x)); });
    thead.appendChild(hr);
    t.appendChild(thead);
    var body = el("tbody");
    season.quests.forEach(function (q) {
      var tr = el("tr");
      var td = el("td");
      td.appendChild(questLink(q));
      td.appendChild(el("span", "holiday-qid", " #" + q.id));
      tr.appendChild(td);
      tr.appendChild(el("td", null, (q.rank || "-") + (q.need ? " · needs " + q.need : "")));
      tr.appendChild(el("td", null, q.monsters.length ? q.monsters.join(", ") : "No large monster" + (q.objective ? ": " + q.objective : "")));
      tr.appendChild(el("td", "holiday-form holiday-form-" + q.form.toLowerCase().replace(/\s+/g, "-"), q.form));
      var listed = q.listed && q.listed.length;
      tr.appendChild(el("td", "holiday-where", listed && q.where ? q.where + (q.whereNeed ? " (needs " + q.whereNeed + ")" : "")
        : "Not on our list yet"));
      body.appendChild(tr);
    });
    t.appendChild(body);
    wrap.appendChild(t);
    sec.appendChild(wrap);
    return sec;
  }

  function summary(list, now) {
    var box = el("section", "panel holiday-now");
    var head = el("div", "panel-head");
    head.appendChild(el("h2", null, "Now and next"));
    box.appendChild(head);
    var ul = el("ul", "holiday-facts");
    var on = list.filter(function (x) { return x.st.on; });
    var next = list.filter(function (x) { return !x.st.on && (x.st.quests.state === "scheduled" || (x.st.town && x.st.town.all.length)); })[0];
    on.forEach(function (x) {
      var li = el("li");
      var a = el("a", null, x.season.name);
      a.href = "#" + x.season.key;
      var parts = [a, ": "];
      var bits = [];
      if (x.st.quests.state === "live") bits.push(["quests until ", x.st.quests.end]);
      if (x.st.town && x.st.town.current) bits.push(["town decorations until ", x.st.town.current.end]);
      x.st.campaigns.filter(function (c) { return c.state === "open"; }).forEach(function (c) {
        bits.push([c.campaign.title + (c.end ? " until " : ""), c.end || null]);
      });
      if (x.st.quests.state === "scheduled") bits.push(["quests from ", x.st.quests.start]);
      bits.forEach(function (b, i) { if (i) parts.push(", "); parts.push.apply(parts, b); });
      parts.push(".");
      li.appendChild(line(null, parts));
      ul.appendChild(li);
    });
    if (next) {
      var li2 = el("li");
      var a2 = el("a", null, next.season.name);
      a2.href = "#" + next.season.key;
      var p2 = ["Next: ", a2, ": "];
      var b2 = [];
      if (next.st.quests.state === "scheduled") b2.push(["quests from ", next.st.quests.start]);
      if (next.st.town && next.st.town.all.length) b2.push(["town decorations from ", next.st.town.all[0].start]);
      b2.forEach(function (b, i) { if (i) p2.push(", "); p2.push.apply(p2, b); });
      p2.push(".");
      li2.appendChild(line(null, p2));
      ul.appendChild(li2);
    }
    box.appendChild(ul);
    return box;
  }

  function render(data, now) {
    root.textContent = "";
    var list = ordered(data, now);
    root.appendChild(summary(list, now));
    var how = document.querySelector(".holiday-how");   // the static "How the holidays work here" after it
    if (how) root.appendChild(how);
    var contents = el("nav", "holiday-contents");
    contents.setAttribute("aria-label", "Seasons");
    list.forEach(function (x, i) {
      if (i) contents.appendChild(document.createTextNode(" · "));
      var a = el("a", null, x.season.name);
      a.href = "#" + x.season.key;
      contents.appendChild(a);
    });
    root.appendChild(contents);
    list.forEach(function (x) { root.appendChild(seasonSection(x.season, x.st, data.townPatch, now)); });
    var checked = el("p", "note-text holiday-checked");
    checked.appendChild(document.createTextNode("Quest lists and the present as on our server at "));
    checked.appendChild(timeNode(Date.parse(data.checked)));
    checked.appendChild(document.createTextNode(". Dates follow from the server's own rotation, so they stay right."));
    root.appendChild(checked);
    if (window.HvNames && window.HvNames.apply) window.HvNames.apply(root);
    if (location.hash) {
      var target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView();
    }
  }

  function fail() {
    root.textContent = "";
    var p = el("section", "panel");
    p.appendChild(el("p", "empty-state", "The holiday list could not be loaded. Check the connection and reload the page."));
    root.appendChild(p);
  }

  Promise.all([
    fetch("/data/holidays.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }),
    fetch(API + "/api/public/events").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
  ]).then(function (all) {
    applyLive(all[0], all[1]);
    render(all[0], Date.now());
  }).catch(fail);
})();
