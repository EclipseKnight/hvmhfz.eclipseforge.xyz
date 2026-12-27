/* The one script of every share page (/s/<kind>/<name>.html, dev/make-share-pages.py): opens the real page.
   data-to on the script tag is that page's address. ?parameters the address does not have itself (a list's filters,
   a monster's ?rank=, ?names=) and the #anchor are passed on. The pages show their share page's address themselves
   (js/share.js), so a reload or Back lands here first: "hv-came" tells the real page how (js/share.js came()).
   Loaded without ?v=, so a change here needs no rewrite of the 36,000 pages: keep what data-to means. */
(function () {
  "use strict";

  var to = new URL(document.currentScript.getAttribute("data-to"), location.origin);
  new URLSearchParams(location.search).forEach(function (value, key) {
    if (to.searchParams.has(key) || !/^[a-z]{1,12}$/.test(key) || value.length > 100) return;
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
