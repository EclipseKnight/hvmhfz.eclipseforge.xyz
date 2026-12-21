/* Pages that moved to a new address (catalog.html is now items.html; ps3.html is the Play page's PS3 card): sends an old link on to the new page with
   its query and #anchor, so a shared /catalog.html?slot=melee&q=0100 still opens the same list. The page's meta
   refresh does the same, without the query, for a browser without JavaScript. */
(function () {
  "use strict";

  var MOVED = { "/catalog": "/items.html", "/ps3": "/play.html" };
  // ps3.html became the Play page's PS3 card (21 Dec 2026): its old sections go to the card's steps.
  var HASHES = { "/ps3": { "": "#ps3", "#need": "#ps3-need", "#install": "#ps3-install", "#connect": "#ps3-link",
                           "#differences": "#ps3-differences", "#help-test": "#ps3-help-test", "#testing": "#ps3" } };
  var from = location.pathname.replace(/\.html$/, "");
  var to = MOVED[from];
  var hash = location.hash;
  if (HASHES[from]) hash = HASHES[from][hash] || "#ps3";
  if (to) location.replace(to + location.search + hash);
})();
