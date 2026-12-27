/* A list with one picked row's detail, for the Weapons and Armour pages (js/weapons.js, js/armor-db.js); styles in
   css/armor-db.css ("list and detail side by side").

   From 1200 px wide the detail is a panel beside the list (.db-split.has-detail: the list keeps the left column, the
   panel stays in view with its own scroll). Narrower, the same element opens in the shared modal (js/modal.js: a
   centred window, a full-screen sheet on a phone), whose Back/Escape/× closes it. Picking a row never moves the list:
   when the panel first opens beside it (and the list loses a few columns), the picked row is put back where it was on
   the screen. A window resized across 1200 px moves the open detail between the two.

     var split = HvDbSplit.create({ split: <.db-split>, detail: <.db-detail>, onClose: function () {} });
     split.show(rowElement, "Weapon name");   // opens or refreshes the detail; rowElement: the picked row (or null)
     split.hide();                            // closes it (the page clears its selection itself)
     split.wide()                             // whether the panel is beside the list
     split.scroller()                         // the element that scrolls the detail (the panel or the modal body)

   onClose runs when the reader closes it (the panel's ×, the modal's ×, Escape, Back, the backdrop), not on hide();
   onSync (optional) after the modal closed for another reason (hide(), a move to the panel), when going back over its
   history entry has put the address back to what it was when it opened. */
(function () {
  "use strict";

  var WIDE = "(min-width: 1200px)";   // css/armor-db.css: .db-split.has-detail

  function create(opts) {
    var mq = window.matchMedia(WIDE);
    var split = opts.split, detail = opts.detail, home = detail.parentNode, next = detail.nextSibling;
    var modal = null, shown = false, title = "", ownCloses = 0;   // ownCloses: our own modal.close() calls not yet reported

    function ensureModal() {
      if (!modal) {
        modal = window.HvModal.create({ id: (detail.id || "db") + "-modal", wide: true, onClose: function () {
          putBack();
          // closed by hide() or a move to the panel, not by the reader: the address went back over the modal's entry,
          // so the page writes it again (opts.onSync)
          if (ownCloses) { ownCloses--; if (opts.onSync) opts.onSync(); return; }
          shown = false;
          detail.hidden = true;
          if (opts.onClose) opts.onClose();
        } });
      }
      return modal;
    }

    function putBack() {
      if (detail.parentNode !== home) home.insertBefore(detail, next && next.parentNode === home ? next : null);
    }

    function toPanel(anchor) {
      var top = anchor ? anchor.getBoundingClientRect().top : null;
      putBack();
      detail.hidden = false;
      if (!split.classList.contains("has-detail")) {
        split.classList.add("has-detail");
        // the list loses its wide columns: keep the picked row where it was on the screen
        if (anchor && top !== null) window.scrollBy({ top: anchor.getBoundingClientRect().top - top, behavior: "instant" });
      }
    }

    function toModal() {
      var m = ensureModal();
      split.classList.remove("has-detail");
      detail.hidden = false;
      m.setTitle(title);
      if (detail.parentNode !== m.body) m.body.appendChild(detail);
      if (!m.isOpen()) m.open();
    }

    var api = {
      wide: function () { return mq.matches; },
      isShown: function () { return shown; },
      scroller: function () { return mq.matches ? detail : modal && modal.body; },
      show: function (anchor, text) {
        title = text || "";
        shown = true;
        if (mq.matches) toPanel(anchor);
        else toModal();
        var s = api.scroller();
        if (s) s.scrollTop = 0;
      },
      hide: function () {
        shown = false;
        split.classList.remove("has-detail");
        if (modal && modal.isOpen()) { ownCloses++; modal.close(); }
        putBack();
        detail.hidden = true;
      }
    };

    // the panel's own × (hidden in the modal, which has its own)
    var x = detail.querySelector(".db-detail-x");
    if (x) x.addEventListener("click", function () { api.hide(); if (opts.onClose) opts.onClose(); });

    function moved() {
      if (!shown) return;
      if (mq.matches) {
        if (modal && modal.isOpen()) { ownCloses++; modal.close(); }
        toPanel(null);
      } else {
        toModal();
      }
    }
    if (mq.addEventListener) mq.addEventListener("change", moved); else mq.addListener(moved);
    return api;
  }

  /* Back to a list page (from a piece's own page): the browser cannot put the list back where it was, since the rows
     come later, so keepY remembers the position and the page calls restoreY once the rows are in. Late layout (icons,
     fonts) can still move the page, so the position is held for 1.5 s, longer while the page's height still changes
     (4 s at most), unless the reader scrolls. */
  function restoreY(y) {
    if (!y) return;
    var start = Date.now(), until = start + 1500, stop = false, height = 0;
    ["wheel", "touchstart", "keydown", "pointerdown"].forEach(function (t) {
      window.addEventListener(t, function () { stop = true; }, { once: true, passive: true });
    });
    (function pin() {
      var now = Date.now(), h = document.documentElement.scrollHeight;
      // the page still growing or shrinking (icons, fonts): hold a little longer, 4 s at most
      if (h !== height) { height = h; until = Math.min(start + 4000, Math.max(until, now + 600)); }
      if (stop || now > until) return;
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y, behavior: "instant" });
      requestAnimationFrame(pin);
    })();
  }

  /* Remembers the list position while the reader scrolls (sessionStorage "hv-list-y:<path>", a write at most every
     250 ms; read at pagehide the position can already have moved as the page unloads) and returns the one to go back
     to when this page was reached with Back or Forward, else null. */
  function keepY() {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    var key = "hv-list-y:" + location.pathname, timer = 0, saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(key)); } catch (e) { saved = null; }
    window.addEventListener("scroll", function () {
      if (timer) return;
      timer = setTimeout(function () {
        timer = 0;
        try { sessionStorage.setItem(key, JSON.stringify({ y: Math.round(window.scrollY) })); } catch (e) { /* private mode */ }
      }, 250);
    }, { passive: true });
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
    var back = nav ? nav.type === "back_forward" : false;
    if (window.HvShare && window.HvShare.again()) back = true;   // Back through the weapon's share page (js/share.js)
    return back && saved ? saved.y : null;
  }

  window.HvDbSplit = { create: create, restoreY: restoreY, keepY: keepY };
})();
