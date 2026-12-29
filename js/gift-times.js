/* The login gifts guide's times (login-gifts.html): when the next gift day and gift week start, and each season's dates,
   all in the visitor's own time (js/time.js), with "On now" at an open season. The page has them in UTC; that stays
   without scripts. The server's own rules: a gift day starts at 15:00 UTC (midnight in Japan), a gift week on Monday
   00:00 UTC; a season runs from and to a month, day and time of every year in UTC. */
(function () {
  "use strict";
  var DAY = 86400000;

  // the next start of a gift day, and of a gift week, after `now` (ms)
  function nextDay(now) {
    var d = new Date(now), at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 15);
    return at > now ? at : at + DAY;
  }
  function nextWeek(now) {
    var d = new Date(now);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 7 - (d.getUTCDay() + 6) % 7);
  }

  // The season window that is open at `now`, else the next one: { from, to, on }. start, end: "MM-DD HH:MM", UTC.
  function season(start, end, now) {
    var at = function (year, md) {
      return Date.UTC(year, Number(md.slice(0, 2)) - 1, Number(md.slice(3, 5)), Number(md.slice(6, 8)), Number(md.slice(9, 11)));
    };
    for (var year = new Date(now).getUTCFullYear() - 1; ; year++) {
      var from = at(year, start), to = at(end <= start ? year + 1 : year, end);
      if (to > now) return { from: from, to: to, on: from <= now };
    }
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { nextDay: nextDay, nextWeek: nextWeek, season: season };
  if (typeof document === "undefined" || !window.HvTime) return;

  function draw() {
    var T = window.HvTime, now = Date.now(), next = null;
    var each = function (selector, fn) { Array.prototype.forEach.call(document.querySelectorAll(selector), fn); };
    each("[data-gift-day]", function (n) { n.textContent = T.boundary(nextDay(now), "UTC", 0); });
    each("[data-gift-week]", function (n) { n.textContent = T.boundary(nextWeek(now), "UTC", 0, { date: "weekday" }); });
    each("[data-season-start]", function (row) {
      var s = season(row.getAttribute("data-season-start"), row.getAttribute("data-season-end"), now);
      var when = row.querySelector(".gift-when"), old = row.querySelector(".gift-now");
      if (old) old.remove();
      when.textContent = "";
      when.appendChild(T.node(s.from, { year: "auto", zone: false }));
      when.appendChild(document.createTextNode(" to "));
      when.appendChild(T.node(s.to, { year: "auto" }));
      if (s.on) mark(when, "On now");
      else if (!next || s.from < next.from) next = { from: s.from, when: when };
    });
    if (next) mark(next.when, "Next");
  }
  function mark(when, text) {
    var badge = document.createElement("span");
    badge.className = "badge gift-now" + (text === "Next" ? "" : " good");
    badge.textContent = text;
    when.parentNode.appendChild(badge);
  }
  draw();
  document.addEventListener("hv-times", draw); // the footer's choice: my time zone or UTC
})();
