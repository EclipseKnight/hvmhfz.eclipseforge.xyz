/* Sticky table headers, on every page (the shell loads this: dev/site-shell.py).

   A table's header row should stay on screen while the reader scrolls through a long table. `position: sticky` cannot
   do that here: it sticks to the nearest scrolling ancestor, and the site's wide tables sit in horizontal scrollers
   (.table-wrap, .eq-scroll, .hb-table, a phone's main.sheet table), which are scroll containers in both directions.
   So one fixed bar is drawn instead: once a table's header has scrolled up under the site bar (and any sticky bar
   below it: the page nav, the sub-tabs, the character bar), the bar shows a copy of that header, the same column
   widths, scrolled sideways with the table, and slides up out of the way at the table's end exactly as a sticky
   header would. A click on the copy is passed on to the real header cell (the sortable columns, js/tablesort.js).

   Which tables: a thead (else a first row made of th cells only) and at least 4 body rows, or a table taller than 400 px.
   Left alone: tables inside their own vertical scroller (the Weapons and Armour detail panel, the shell's modal, the
   balance grid: they keep their own sticky head), inside a fixed box, whose body is its own scroller (.levels-table),
   or whose header holds form controls; hidden tables; tiny tables (key/value boxes, 2-3 rows).
   Print: the bar is not printed (styles.css). The copy is aria-hidden; the real header stays the one to read and focus. */
(function () {
  "use strict";

  var MIN_ROWS = 4, MIN_HEIGHT = 400;
  var bar = null, clip = null, cloneTable = null, state = null, observer = null, queued = false;
  var root = document.documentElement;
  var tables = document.getElementsByTagName("table");

  function cs(node) { return window.getComputedStyle(node); }

  // The header rows of a table: its thead rows, else its first row when that is all th cells.
  function headRows(table) {
    var rows = [];
    if (table.tHead && table.tHead.rows.length) rows = Array.prototype.slice.call(table.tHead.rows);
    else if (table.rows.length > 1) {
      var first = table.rows[0];
      var all = first.cells.length > 0;
      Array.prototype.forEach.call(first.cells, function (c) { if (c.tagName !== "TH") all = false; });
      if (all && first.parentNode.tagName !== "TFOOT") rows = [first];
    }
    return rows;
  }

  // Own vertical scroller, a fixed box, a body that scrolls on its own: the table already keeps its head or sits in a box.
  function selfContained(table) {
    var body = table.tBodies[0];
    if (body && cs(body).display === "block") return true;
    for (var n = table; n && n !== document.body; n = n.parentElement) {
      var s = cs(n);
      if (s.position === "fixed") return true;
      if ((s.overflowY === "auto" || s.overflowY === "scroll") && n.scrollHeight > n.clientHeight + 1) return true;
    }
    return false;
  }

  // The element that scrolls the table sideways (or hides what overflows): where the bar is cut off.
  function clipper(table) {
    for (var n = table; n && n !== document.body && n !== root; n = n.parentElement) {
      var x = cs(n).overflowX;
      if (x === "auto" || x === "scroll" || x === "hidden" || x === "clip") return n;
    }
    return null;
  }

  // The bottom edge of the bars that stick above the page: the site bar, then every fixed or sticky bar that
  // starts where the previous one ends (page nav, sub-tabs, character bar).
  function stickyBottom() {
    var items = [];
    var header = document.querySelector("header.site-nav");
    var top = header ? header.getBoundingClientRect().bottom : 0;
    var found = document.querySelectorAll(".page-nav, .subtabs-bar, .char-bar");
    Array.prototype.forEach.call(found, function (n) {
      if (n.hidden) return;
      var p = cs(n).position;
      if (p !== "fixed" && p !== "sticky") return;
      var r = n.getBoundingClientRect();
      if (r.height > 0) items.push(r);
    });
    items.sort(function (a, b) { return a.top - b.top; });
    items.forEach(function (r) { if (r.top <= top + 2 && r.bottom > top) top = r.bottom; });
    return Math.max(0, top);
  }

  // The nearest opaque background behind a cell (the bar needs one so rows do not show through).
  function opaqueBehind(node) {
    for (var n = node; n; n = n.parentElement) {
      var c = cs(n).backgroundColor;
      var m = /^rgba?\(([^)]+)\)$/.exec(c);
      if (m) {
        var p = m[1].split(",");
        if (p.length === 3 || parseFloat(p[3]) >= 0.95) return c;
      }
    }
    return "#efe2c2";
  }

  var COPY = ["backgroundColor", "backgroundImage", "color", "fontFamily", "fontSize", "fontWeight", "fontStyle",
    "lineHeight", "letterSpacing", "textTransform", "textAlign", "verticalAlign", "whiteSpace", "boxSizing",
    "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderTopStyle", "borderTopColor", "borderRightWidth", "borderRightStyle", "borderRightColor",
    "borderBottomWidth", "borderBottomStyle", "borderBottomColor", "borderLeftWidth", "borderLeftStyle", "borderLeftColor"];

  function cells(rows) {
    var out = [];
    rows.forEach(function (r) { Array.prototype.forEach.call(r.cells, function (c) { out.push(c); }); });
    return out;
  }

  // Column widths from one row where every cell spans one column (a body row, else a header row).
  function columnWidths(table, rows) {
    var candidates = rows.concat(Array.prototype.slice.call(table.rows, 0, 12));
    var cols = 0;
    rows.forEach(function (r) {
      var n = 0;
      Array.prototype.forEach.call(r.cells, function (c) { n += c.colSpan; });
      cols = Math.max(cols, n);
    });
    var best = null;
    candidates.forEach(function (r) {
      if (best || r.cells.length !== cols) return;
      var single = true, visible = 0;
      Array.prototype.forEach.call(r.cells, function (c) { if (c.colSpan !== 1) single = false; if (c.getBoundingClientRect().width > 0) visible++; });
      if (single && visible) best = r;
    });
    if (!best) return null;
    var widths = [];
    Array.prototype.forEach.call(best.cells, function (c) {
      var w = c.getBoundingClientRect().width;
      if (w > 0) widths.push(w);
    });
    return widths;
  }

  function signature(table, rows) {
    var parts = [];
    rows.forEach(function (r) { parts.push(r.getBoundingClientRect().height.toFixed(1)); });
    cells(rows).forEach(function (c) { parts.push(c.getBoundingClientRect().width.toFixed(1)); });
    return parts.join(",") + "|" + table.className + "|" + root.clientWidth;
  }

  function ensureBar() {
    if (bar) return;
    bar = document.createElement("div");
    bar.className = "hv-sticky-head";
    bar.setAttribute("aria-hidden", "true");
    bar.hidden = true;
    clip = document.createElement("div");
    clip.className = "hv-sticky-clip";
    bar.appendChild(clip);
    document.body.appendChild(bar);
    bar.addEventListener("click", forwardClick);
  }

  // Copy of the header rows, laid out like the original (fixed column widths, the cells' own look as inline style).
  function build(table, rows, tableLeftInScroller) {
    ensureBar();
    while (clip.firstChild) clip.removeChild(clip.firstChild);
    var tc = cs(table);
    cloneTable = document.createElement("table");
    cloneTable.className = table.className + " hv-sticky-table";
    var thead = document.createElement("thead");
    rows.forEach(function (r) {
      var copy = r.cloneNode(true);
      copy.removeAttribute("id");
      Array.prototype.forEach.call(copy.querySelectorAll("[id]"), function (n) { n.removeAttribute("id"); });
      Array.prototype.forEach.call(copy.querySelectorAll("a, button, [tabindex]"), function (n) { n.setAttribute("tabindex", "-1"); });
      thead.appendChild(copy);
    });
    var widths = columnWidths(table, rows);
    var tableRect = rows[0].parentNode.getBoundingClientRect();
    if (widths) {
      var group = document.createElement("colgroup");
      widths.forEach(function (w) { var c = document.createElement("col"); c.style.width = w + "px"; group.appendChild(c); });
      cloneTable.appendChild(group);
    }
    cloneTable.appendChild(thead);
    cloneTable.style.cssText = "table-layout:fixed;width:" + tableRect.width + "px;margin:0 0 0 " + tableLeftInScroller + "px;" +
      "border-collapse:" + tc.borderCollapse + ";border-spacing:" + tc.borderSpacing + ";max-width:none;display:table";
    var from = cells(rows), to = cells(Array.prototype.slice.call(thead.rows));
    from.forEach(function (c, i) {
      if (!to[i]) return;
      var s = cs(c);
      COPY.forEach(function (p) { to[i].style[p] = s[p]; });
      to[i].style.removeProperty("width");
    });
    var back = opaqueBehind(rows[0].cells[0] || table);
    bar.style.background = back;
    clip.style.background = back;
    clip.appendChild(cloneTable);
    return { widths: widths };
  }

  function forwardClick(e) {
    if (!state) return;
    var path = [], n = e.target;
    var thead = cloneTable && cloneTable.tHead;
    while (n && n !== thead) { path.unshift(Array.prototype.indexOf.call(n.parentNode.children, n)); n = n.parentNode; }
    if (!n) return;
    var target = state.rows[path.shift()];
    path.forEach(function (i) { target = target && target.children[i]; });
    if (target && target.click) target.click();
  }

  function watch(rows) {
    if (observer) observer.disconnect();
    if (!window.MutationObserver) return;
    observer = new MutationObserver(function () { if (state) state.dirty = true; schedule(); });
    rows.forEach(function (r) {
      observer.observe(r, { attributes: true, childList: true, subtree: true, characterData: true });
    });
  }

  function hide() {
    if (bar && !bar.hidden) bar.hidden = true;
    if (observer) { observer.disconnect(); observer = null; }
    state = null;
  }

  // The table whose header should be on the bar now: the last one (innermost) that spans the line under the bars.
  function pick(line) {
    var chosen = null;
    for (var i = 0; i < tables.length; i++) {
      var t = tables[i];
      if (t.classList.contains("hv-sticky-table") || t.rows.length < 2) continue;
      var r = t.getBoundingClientRect();
      if (r.height < 40 || r.top >= line || r.bottom <= line) continue;
      var rows = headRows(t);
      if (!rows.length) continue;
      if (t.rows.length - rows.length < MIN_ROWS && r.height < MIN_HEIGHT) continue;
      var head = rows[0].getBoundingClientRect();
      if (head.height === 0 || head.top >= line) continue;
      if (t.querySelector("thead input, thead select, thead textarea")) continue;
      if (selfContained(t)) continue;
      if (!chosen || r.top >= chosen.rect.top) chosen = { table: t, rect: r, rows: rows };
    }
    return chosen;
  }

  function update() {
    queued = false;
    if (!document.body) return;
    var line = stickyBottom();
    var hit = pick(line);
    if (!hit) { hide(); return; }
    var t = hit.table, rows = hit.rows;
    var last = rows[rows.length - 1].getBoundingClientRect();
    var headH = last.bottom - rows[0].getBoundingClientRect().top;
    var top = Math.min(line, hit.rect.bottom - headH);
    if (top + headH <= line) { hide(); return; }
    var scroller = clipper(t);
    var view = scroller ? scroller.getBoundingClientRect() : hit.rect;
    var edge = scroller && scroller !== t ? scroller.clientLeft : 0;
    var left = Math.max(0, view.left + edge);
    var width = scroller && scroller !== t ? scroller.clientWidth : view.width;
    width = Math.min(width, root.clientWidth - left);
    var scrolled = scroller ? scroller.scrollLeft : 0;
    var inside = scroller && scroller !== t ? hit.rect.left - (view.left + edge) + scrolled : 0;
    var sig = signature(t, rows);
    ensureBar();
    if (!state || state.table !== t || state.sig !== sig || state.dirty) {
      state = { table: t, rows: rows, sig: sig, dirty: false };
      state.info = build(t, rows, inside);
      watch(rows);
    }
    bar.style.cssText = "top:" + top + "px;left:" + left + "px;width:" + width + "px;height:" + headH + "px;background:" + bar.style.background;
    bar.hidden = false;
    bar._hvTable = t; // for dev/check-sticky-tables.js
    clip.scrollLeft = scrolled;
  }

  function schedule() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  }

  function start() {
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("load", schedule);
    schedule();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
