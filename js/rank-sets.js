/* The "Sets for this rank" boxes of guide-frontier-progression.html (<details class="rs-box">, written by
   dev/make-rank-sets.js). On a wide screen they start open; on a phone they start folded, one line each. A link to a
   box or a set in it (#hr3-sets, #set-hr3-bow) opens the box. Without JavaScript they stay folded and open by a tap. */
(function () {
  "use strict";

  var wide = window.matchMedia("(min-width: 721px)");
  var boxes = document.querySelectorAll("details.rs-box");

  function fit() {
    for (var i = 0; i < boxes.length; i++) boxes[i].open = wide.matches;
  }
  function showTarget() {
    var target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    var box = target && target.closest("details.rs-box");
    if (!box) return;
    box.open = true;
    target.scrollIntoView();
  }
  fit();
  if (wide.addEventListener) wide.addEventListener("change", fit);
  window.addEventListener("hashchange", showTarget);
  showTarget();
})();
