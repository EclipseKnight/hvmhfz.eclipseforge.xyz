/* The one script of every share page (/s/<kind>/<name>.html, dev/make-share-pages.py): opens the real page.
   data-to on the script tag is that page's address. ?parameters the address does not have itself (a list's filters,
   a monster's ?rank=, ?names=) and the #anchor are passed on. The pages show their share page's address themselves
   (js/share.js), so a reload or Back lands here first: "hv-came" tells the real page how (js/share.js came()).
   A weapon and an armour piece have two pages, the list with it open and its own: data-to names one, ?in= the other
   (js/share.js write()): in=page a weapon's own page, in=list the Armour list with the piece open, in=all the same
   in the list of all five slots.
   Loaded without ?v=, so a change here needs no rewrite of the 80,000 pages: keep what data-to means. */
(function () {
  "use strict";

  var to = new URL(document.currentScript.getAttribute("data-to"), location.origin);
  var query = new URLSearchParams(location.search), where = query.get("in");
  var gear = /^\/s\/(weapon|armor)\/([a-z-]+)-(\d+)\.html$/.exec(location.pathname);
  if (gear && gear[1] === "weapon" && where === "page") {
    to = new URL("/equipment.html?slot=" + (/bow/.test(gear[2]) ? "ranged" : "melee") + "&id=" + gear[3], location.origin);
  } else if (gear && gear[1] === "armor" && (where === "list" || where === "all")) {
    to = new URL("/armor.html?slot=" + (where === "all" ? "all&a=" + gear[2] + "-" : gear[2] + "&a=") + gear[3], location.origin);
  }
  query.forEach(function (value, key) {
    if (key === "in" || to.searchParams.has(key) || !/^[a-z]{1,12}$/.test(key) || value.length > 100) return;
    if (key === "w" && !/^\d+$/.test(value)) return;
    to.searchParams.set(key, value);
  });
  if (location.hash) to.hash = location.hash;
  try {
    var nav = performance.getEntriesByType("navigation")[0];
    sessionStorage.setItem("hv-came", JSON.stringify({ at: location.pathname, how: nav ? nav.type : "", from: document.referrer }));
  } catch (e) { /* private mode, an old browser: only the scroll position is lost */ }
  location.replace(to.pathname + to.search + to.hash);
})();
