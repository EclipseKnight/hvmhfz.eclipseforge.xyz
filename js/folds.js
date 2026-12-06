/* Folding sections (the account page): a long section is a <details> whose <summary> holds its title and a one-line
   summary, so a closed section is one short bar and the page stays short on a phone.

     <details class="panel sec-fold" id="gifts-panel" data-fold="gifts">
       <summary class="panel-head"><h2>Gifts</h2><span class="panel-note">3 waiting</span><span class="fold-line">...</span></summary>
       ...
     </details>

   Any <details data-fold="<key>"> (also one a script makes, after HvFolds.wire(node)) remembers the visitor's own
   open/closed choice on this device (localStorage "hv.fold.<key>"); a fold the visitor never touched keeps its
   markup's state (closed, or open with the open attribute). A link to the section or to something inside it opens
   it (js/subtabs.js opens closed <details> around a link's target), without changing the remembered choice.
   HvFolds.suggest(node) opens a fold the visitor has not chosen for (the Road rewards when one is waiting).
   Load it before js/subtabs.js so a remembered choice is in place before a link opens a fold. */
(function () {
  "use strict";

  var PREFIX = "hv.fold.";

  function keyOf(node) { return PREFIX + node.getAttribute("data-fold"); }
  function stored(node) {
    try { return window.localStorage.getItem(keyOf(node)); } catch (e) { return null; }
  }
  function remember(node) {
    try { window.localStorage.setItem(keyOf(node), node.open ? "open" : "closed"); } catch (e) { /* private mode */ }
  }

  function wire(node) {
    if (!node || node.hvFold || !node.getAttribute("data-fold")) return;
    node.hvFold = true;
    var choice = stored(node);
    if (choice === "open") node.open = true;
    else if (choice === "closed") node.open = false;
    var summary = null;
    for (var i = 0; i < node.children.length; i++) {
      if (node.children[i].tagName === "SUMMARY") { summary = node.children[i]; break; }
    }
    if (!summary) return;
    // only the visitor's own click (or Enter / Space, which click) is remembered, not a link or a script opening it
    var byVisitor = false;
    summary.addEventListener("click", function () { byVisitor = true; });
    node.addEventListener("toggle", function () {
      if (!byVisitor) return;
      byVisitor = false;
      remember(node);
    });
  }

  function wireAll(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll("details[data-fold]"), wire);
  }

  window.HvFolds = {
    wire: function (node) { if (node && node.querySelectorAll) { wire(node); wireAll(node); } },
    /* Open a fold unless the visitor chose for it before. */
    suggest: function (node) {
      if (node && !node.open && !stored(node)) node.open = true;
    },
    chosen: function (node) { return stored(node); }
  };

  wireAll(document);
})();
