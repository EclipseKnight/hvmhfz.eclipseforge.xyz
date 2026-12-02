/* Shared pager for long lists: "Showing 1-25 of N", Previous, page numbers (first, last and a few
 * around the current one), Next, and a "Per page" choice. The look is the site's .pager (catalog,
 * guilds, community sets), with numbers between the buttons.
 *
 *   var pager = HvPager.create(navElement, { size: 25, sizes: [25, 50, 100], label: "Player list pages",
 *                                           noun: "players", onChange: render });
 *   pager.total(n);           // the number of rows (after the page's own search and filters)
 *   list.slice(pager.start(), pager.end());
 *   pager.reset();            // page 1 (a new search, another range); call before total()
 *
 *   var paged = HvPager.table(tableElement, navElement, options);   // pages the rows of a table
 *   paged.rows(arrayOfTr, { reset: true, empty: emptyTr });
 *
 * HvPager.table keeps every row and puts one page in the tbody. A click on a header (js/tablesort.js)
 * sorts the whole list and goes back to page 1; new rows come in sorted the same way. The page's
 * search filters first, then this pages what is left.
 *
 * The buttons are real buttons, the current page has aria-current="page", the nav has an aria-label,
 * and keyboard focus stays on the pager when a page changes. The pure parts (pageCount, clamp, window)
 * are checked in Node by dev/check-pager.js. */
(function (root) {
  "use strict";

  /** How many pages `total` rows make at `size` a page (at least 1). */
  function pageCount(total, size) {
    return Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, size)));
  }

  /** A page number (0-based) kept inside 0 .. pages-1. */
  function clamp(page, total, size) {
    var last = pageCount(total, size) - 1;
    page = Math.floor(Number(page) || 0);
    return Math.min(last, Math.max(0, page));
  }

  /** The page buttons to show (0-based page numbers, null for a gap): the first, the last, and
   * `around` pages either side of the current one; a gap of one page shows that page instead. */
  function pageWindow(page, pages, around) {
    var keep = {};
    keep[0] = true;
    keep[pages - 1] = true;
    for (var i = page - around; i <= page + around; i++) if (i >= 0 && i < pages) keep[i] = true;
    var out = [];
    var last = -1;
    for (var p = 0; p < pages; p++) {
      if (!keep[p]) continue;
      if (p - last === 2) out.push(p - 1);
      else if (p - last > 2) out.push(null);
      out.push(p);
      last = p;
    }
    return out;
  }

  /** "Showing 1-25 of 500 players" (an en dash between the numbers). */
  function note(page, size, total, noun) {
    if (total <= 0) return "";
    var start = page * size + 1;
    var end = Math.min(total, (page + 1) * size);
    return "Showing " + start.toLocaleString("en-US") + "–" + end.toLocaleString("en-US") + " of " +
      total.toLocaleString("en-US") + (noun ? " " + noun : "");
  }

  var api = { pageCount: pageCount, clamp: clamp, pageWindow: pageWindow, note: note };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function narrow() {
    return !!(root.matchMedia && root.matchMedia("(max-width: 480px)").matches);
  }

  function create(nav, opts) {
    opts = opts || {};
    var sizes = (opts.sizes || []).filter(function (n) { return n > 0; });
    var state = { page: 0, size: opts.size || sizes[0] || 25, total: 0 };
    var onChange = opts.onChange || function () {};
    nav.classList.add("pager", "hv-pager");
    nav.setAttribute("aria-label", opts.label || "Pages");
    nav.hidden = true;

    function go(page, focusKey) {
      state.page = clamp(page, state.total, state.size);
      draw(focusKey);
      onChange(state);
      // The pager sits under the list: bring the list's top back into view on a page change.
      var top = opts.scrollTo;
      if (top && top.getBoundingClientRect && top.getBoundingClientRect().top < 0 && top.scrollIntoView) {
        top.scrollIntoView({ block: "start" });
      }
    }

    function button(text, key, page, label) {
      var b = el("button", "ghost-btn small pager-btn", text);
      b.type = "button";
      b.setAttribute("data-key", key);
      if (label) b.setAttribute("aria-label", label);
      b.addEventListener("click", function () { go(page, key); });
      return b;
    }

    function draw(focusKey) {
      var hadFocus = focusKey || (nav.contains(document.activeElement) && document.activeElement.getAttribute("data-key"));
      while (nav.firstChild) nav.removeChild(nav.firstChild);
      var pages = pageCount(state.total, state.size);
      nav.hidden = state.total <= 0;
      if (nav.hidden) return;

      nav.appendChild(el("p", "pager-note", note(state.page, state.size, state.total, opts.noun)));
      if (pages > 1) {
        var list = el("div", "pager-pages");
        var prev = button("Previous", "prev", state.page - 1, "Previous page");
        prev.disabled = state.page === 0;
        list.appendChild(prev);
        pageWindow(state.page, pages, narrow() ? 1 : 2).forEach(function (p) {
          if (p === null) {
            var gap = el("span", "pager-gap", "…");
            gap.setAttribute("aria-hidden", "true");
            list.appendChild(gap);
            return;
          }
          var b = button(String(p + 1), "p" + p, p, "Page " + (p + 1));
          b.classList.add("pager-num");
          if (p === state.page) b.setAttribute("aria-current", "page");
          list.appendChild(b);
        });
        var next = button("Next", "next", state.page + 1, "Next page");
        next.disabled = state.page >= pages - 1;
        list.appendChild(next);
        nav.appendChild(list);
      }
      if (sizes.length > 1 && state.total > sizes[0]) {
        var label = el("label", "pager-size");
        label.appendChild(document.createTextNode("Per page "));
        var select = el("select");
        select.setAttribute("data-key", "size");
        sizes.forEach(function (n) {
          var o = el("option", null, String(n));
          o.value = String(n);
          if (n === state.size) o.selected = true;
          select.appendChild(o);
        });
        select.addEventListener("change", function () {
          var first = state.page * state.size;
          state.size = Number(select.value);
          go(Math.floor(first / state.size), "size");
        });
        label.appendChild(select);
        nav.appendChild(label);
      }

      if (hadFocus) {
        var again = nav.querySelector('[data-key="' + hadFocus + '"]');
        if (!again || again.disabled) again = nav.querySelector('[aria-current="page"]');
        if (again) again.focus();
      }
    }

    return {
      /** Sets the row count, keeps the page in range, and redraws (no onChange). */
      total: function (n) {
        state.total = Math.max(0, Number(n) || 0);
        state.page = clamp(state.page, state.total, state.size);
        draw();
      },
      reset: function () { state.page = 0; },
      go: function (page) { go(page); },
      page: function () { return state.page; },
      size: function () { return state.size; },
      start: function () { return state.page * state.size; },
      end: function () { return Math.min(state.total, (state.page + 1) * state.size); }
    };
  }

  /** Pages the rows of a table; see the top of the file. */
  function table(tableEl, nav, opts) {
    var body = tableEl.tBodies[0];
    var all = [];
    var emptyRow = null;
    var pager = create(nav, Object.assign({ scrollTo: tableEl }, opts || {}, { onChange: show }));

    function show() {
      while (body.firstChild) body.removeChild(body.firstChild);
      if (!all.length) {
        if (emptyRow) body.appendChild(emptyRow);
        return;
      }
      var frag = document.createDocumentFragment();
      all.slice(pager.start(), pager.end()).forEach(function (tr) { frag.appendChild(tr); });
      body.appendChild(frag);
    }

    function sortCurrent() {
      var index = tableEl.getAttribute("data-sort-index");
      if (index === null || !root.HvTableSort) return;
      all = root.HvTableSort.sortRows(all, Number(index), tableEl.getAttribute("data-sort-dir") || "asc");
    }

    // js/tablesort.js calls this instead of sorting the rows in the tbody.
    tableEl._hvPaged = {
      sort: function (sorter) {
        all = sorter(all);
        pager.reset();
        pager.total(all.length);
        show();
      }
    };

    return {
      rows: function (list, o) {
        o = o || {};
        all = Array.prototype.slice.call(list || []);
        emptyRow = o.empty || null;
        sortCurrent();
        if (o.reset) pager.reset();
        pager.total(all.length);
        show();
      },
      pager: pager,
      count: function () { return all.length; }
    };
  }

  api.create = create;
  api.table = table;
  root.HvPager = api;
})(typeof window !== "undefined" ? window : this);
