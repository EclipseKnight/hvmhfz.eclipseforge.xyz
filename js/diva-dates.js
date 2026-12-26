/* The Diva Defense guide's dates (diva-defense-guide.html): the run that is on now, else the next one, from the event
   calendar. The page says "see the Events page" where a date belongs; that stays when the calendar can't be read. */
(function () {
  "use strict";
  var URL = "https://api.hvmhfz.eclipseforge.xyz/api/public/events/calendar";

  function time(value) { var t = value ? Date.parse(value) : NaN; return isNaN(t) ? null : t; }

  // The run to show ({run, on}) from a calendar answer: the one that is on at `now`, else the next one, else null.
  function pick(calendar, now) {
    var runs = [].concat((calendar && calendar.current) || [], (calendar && calendar.next) || [], (calendar && calendar.runs) || [])
      .filter(function (r) { return r && r.event === "diva" && Array.isArray(r.phases) && time(r.startsAt) !== null && time(r.endsAt) > now; })
      .sort(function (a, b) { return time(a.startsAt) - time(b.startsAt); });
    return runs.length ? { run: runs[0], on: time(runs[0].startsAt) <= now } : null;
  }

  function fill(calendar, now) {
    var found = pick(calendar, now), said = {};
    if (!found) return;
    var show = function (t) { return window.HvTime.text(t, { weekday: true, year: "auto" }); };
    found.run.phases.forEach(function (p) {
      var from = time(p.starts_at), to = time(p.ends_at);
      if (from === null || to === null) return;
      said[p.name] = now >= to ? "Over since " + show(to) : now >= from ? "On now, until " + show(to) : show(from) + " to " + show(to);
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-diva]"), function (n) {
      if (said[n.getAttribute("data-diva")]) n.textContent = said[n.getAttribute("data-diva")];
    });
    var line = document.getElementById("diva-now");
    if (line) line.textContent = found.on ? "Diva Defense is on now, until " + show(time(found.run.endsAt)) + "."
      : "The next Diva Defense starts " + show(time(found.run.startsAt)) + ".";
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { pick: pick };
  if (typeof document === "undefined") return;
  fetch(URL).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) { if (c) fill(c, Date.now()); }).catch(function () {});
})();
