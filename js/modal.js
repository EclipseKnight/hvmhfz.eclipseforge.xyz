/* A modal window for any page (window.HvModal): the native <dialog> opened with showModal(), so the browser keeps
   focus inside it and makes the page behind it inert; css/modal.css styles it (a centred window on a wide screen,
   a full-screen sheet on a phone). One per purpose; the page fills its body and may swap the body's content while it
   is open (a list, then one row's details, and back).

     var m = HvModal.create({ id: "my-modal", title: "Pick a piece", wide: true, onClose: function (how) {} });
     m.body.appendChild(...);   // the content (the page's own markup)
     m.open();                  // focuses the first [autofocus] / [data-modal-focus] element in it, else the close button
     m.setTitle("Head pieces"); m.setBack(function () { ... } | null);   // a back button left of the title
     m.close();  m.isOpen();

   Closing: the × button, Escape, a click on the dimmed backdrop, or the phone's (browser's) Back button. Opening
   adds one history entry with the same address, so Back closes the window instead of leaving the page; closing it
   any other way goes back over that entry. onClose(how) runs once that is done ("button", "escape", "backdrop",
   "back" or "code"), so a page that keeps state in its address (#...) should write it there in onClose, not while
   the window is open: going back returns the address to what it was when the window opened.

   Classes: .hv-modal (the dialog), .hv-modal.is-wide (a wider window for tables), .hv-modal-head, .hv-modal-title,
   .hv-modal-back, .hv-modal-x, .hv-modal-body (scrolls on its own). <html> gets .hv-modal-open while one is open
   (the page behind does not scroll). The "Report a problem" form (js/page-report.js) predates this and keeps its
   own dialog.

   { stack: true }: this modal opens over one already open instead of closing it (the 3D model viewer, js/models.js,
   over the Weapons and Armour pages' detail sheet or a Set builder list); closing it, or Back, returns to that one. */
(function (root) {
  "use strict";

  var doc = root.document;
  var openOne = null;          // the modal on top (the only one, unless a { stack: true } modal opened over another)
  var under = [];              // the modals a stacked one opened over, the most recent last
  var backPending = false;     // we asked the history to go back over our entry; its popstate is ours
  var afterBack = [];          // work that waits for that popstate (opening another modal, onClose)
  var seq = 0;

  function el(tag, cls, text) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  root.addEventListener("popstate", function () {
    if (backPending) {
      backPending = false;
      var jobs = afterBack;
      afterBack = [];
      jobs.forEach(function (job) { job(); });
      return;
    }
    // the browser's Back while a modal is open: the history already left our entry
    if (openOne && openOne._pushed) openOne._finish("back", false);
  });

  function create(opts) {
    opts = opts || {};
    var id = opts.id || "hv-modal-" + (++seq);
    var dialog = el("dialog", "hv-modal" + (opts.wide ? " is-wide" : "") + (opts.className ? " " + opts.className : ""));
    dialog.id = id;
    var titleId = id + "-title";
    dialog.setAttribute("aria-labelledby", titleId);

    var head = el("div", "hv-modal-head");
    var back = el("button", "hv-modal-back", "‹");
    back.type = "button";
    back.hidden = true;
    back.setAttribute("aria-label", "Back");
    var title = el("h2", "hv-modal-title", opts.title || "");
    title.id = titleId;
    var x = el("button", "hv-modal-x", "×");
    x.type = "button";
    x.setAttribute("aria-label", "Close");
    x.title = "Close (Esc)";
    head.appendChild(back);
    head.appendChild(title);
    head.appendChild(x);
    var body = el("div", "hv-modal-body");
    dialog.appendChild(head);
    dialog.appendChild(body);
    doc.body.appendChild(dialog);

    var backFn = null;
    var m = {
      dialog: dialog, body: body, head: head, _pushed: false,
      isOpen: function () { return openOne === m || under.indexOf(m) >= 0; },   // also when a stacked one covers it
      setTitle: function (text) { title.textContent = text; },
      setBack: function (fn, label) {
        backFn = fn || null;
        back.hidden = !backFn;
        back.setAttribute("aria-label", label ? "Back to " + label : "Back");
        back.title = label ? "Back to " + label : "Back";
      },
      open: function () {
        if (openOne === m || under.indexOf(m) >= 0) return;
        if (openOne && opts.stack) under.push(openOne);
        else if (openOne) openOne._finish("code", true);
        openOne = m;
        if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
        doc.documentElement.classList.add("hv-modal-open");
        body.scrollTop = 0;
        m.focus();
        var push = function () {
          if (openOne !== m || m._pushed) return;
          try { root.history.pushState({ hvModal: id }, ""); m._pushed = true; } catch (e) { m._pushed = false; }
        };
        if (backPending) afterBack.push(push); else push();
      },
      /** Focuses the first [autofocus] or [data-modal-focus] element in the body, else the close button. */
      focus: function () {
        var first = body.querySelector("[autofocus], [data-modal-focus]");
        (first && !first.disabled ? first : x).focus({ preventScroll: true });
      },
      close: function () { m._finish("code", true); },
      /* how: why it closes; goBack: whether our history entry is still there to go back over. Stacked modals that
         cover this one (closed by code under them) close with it, the history going back over their entries too. */
      _finish: function (how, goBack) {
        var at = under.indexOf(m);
        if (openOne !== m && at < 0) return;
        var shut = [];
        if (openOne !== m) {
          shut = under.splice(at + 1).concat([openOne]).reverse().map(function (c) { return c._shut("code"); });
          under.pop();
        }
        openOne = under.pop() || null;
        shut.push(m._shut(how));
        if (!openOne) doc.documentElement.classList.remove("hv-modal-open");
        var steps = 0;
        shut.forEach(function (r) { if (r.pushed) steps++; });
        var jobs = shut.map(function (r) { return r.done; });
        if (steps && goBack) {
          backPending = true;
          afterBack.push.apply(afterBack, jobs);
          if (steps === 1) root.history.back(); else root.history.go(-steps);
        } else jobs.forEach(function (job) { job(); });
      },
      /* closes the dialog; { pushed: whether its history entry was there, done: its onClose } */
      _shut: function (how) {
        if (dialog.open) { if (typeof dialog.close === "function") dialog.close(); else dialog.removeAttribute("open"); }
        var pushed = m._pushed;
        m._pushed = false;
        return { pushed: pushed, done: function () { if (opts.onClose) opts.onClose(how); } };
      }
    };

    x.addEventListener("click", function () { m._finish("button", true); });
    back.addEventListener("click", function () { if (backFn) backFn(); });
    // Escape: the dialog's cancel event; closed our way so the history and onClose follow. Caught on the way down
    // too, so Escape closes even in a search box with text (which would only clear its text).
    dialog.addEventListener("cancel", function (e) { e.preventDefault(); m._finish("escape", true); });
    dialog.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      m._finish("escape", true);
    }, true);
    // a click on the backdrop lands on the dialog itself (its content is inside head and body); a press that
    // started inside (selecting text in the search box and letting go outside) is not one
    var downOnBackdrop = false;
    dialog.addEventListener("pointerdown", function (e) { downOnBackdrop = e.target === dialog; });
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog && downOnBackdrop) m._finish("backdrop", true);
      downOnBackdrop = false;
    });
    // the dialog element closed some other way (form method=dialog, devtools)
    dialog.addEventListener("close", function () { if (openOne === m) m._finish("code", true); });
    return m;
  }

  root.HvModal = { create: create, current: function () { return openOne; } };
})(window);
