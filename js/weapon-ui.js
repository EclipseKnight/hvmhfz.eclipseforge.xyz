/* Pieces of the weapon UI shared by the Weapons page (js/weapons.js) and the Damage calculator (js/damage.js):
   the sharpness bar, a weapon's element text and the move tables' rows (names, badges, later hits folded under
   their move; js/move-names.js).

   window.HvWeaponUI:
     sharpBar(index, ends, big) -> <span class="sharp-bar">   index: data/weapons/index.json; ends: a bar row
     topSharp(ends) -> the highest colour the bar reaches (0 red .. 7 sky)
     elemText(doc, w, "element"|"status") -> "Fire 250" or ""   (the game shows the true value × 10)
     field(doc, w, name) -> one value of a weapon row (doc.fields order)
     moveCell(doc, m) -> <td> with the move's name, badge, id and how it is used
     moveRows(doc, body, list, row, legend, openFolds) -> number of rows written into body (see below) */
(function () {
  "use strict";

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function field(doc, w, name) { return w[doc.fields.indexOf(name)]; }

  function topSharp(ends) {
    var top = 0;
    for (var i = 0; i < ends.length; i++) if (ends[i] > (i ? ends[i - 1] : 0)) top = i;
    return top;
  }

  function sharpBar(index, ends, big) {
    var bar = el("span", "sharp-bar" + (big ? " big" : ""));
    bar.setAttribute("role", "img");
    var parts = [], prev = 0;
    ends.forEach(function (end, i) {
      var w = end - prev;
      if (w > 0) {
        var seg = el("span", "sharp-seg");
        seg.style.width = (w / 4) + "%";
        seg.style.background = index.colourRgb[i];
        seg.title = index.colours[i] + ": " + w;
        bar.appendChild(seg);
        parts.push(index.colours[i] + " " + w);
      }
      prev = Math.max(prev, end);
    });
    bar.setAttribute("aria-label", "Sharpness: " + parts.join(", "));
    return bar;
  }

  function elemText(doc, w, kind) {
    var name = field(doc, w, kind), v = field(doc, w, kind + "Value");
    return name ? name + " " + v * 10 : "";
  }

  // The move a later hit belongs to (its "use".parent), or null.
  function parentOf(doc, m) {
    var p = m.use && m.use.parent, MN = window.HvMoveNames;
    return p ? doc.moves.filter(function (x) { return MN.ref(x) === p; })[0] || null : null;
  }

  // Name first, the confidence badge, the id small; how it is used under it; what it is, input and sources in a tap
  // detail (js/move-names.js).
  function moveCell(doc, m) {
    return window.HvMoveNames.fill(el("td", "mv-cell"), m, m.set + " #" + m.id, { slug: doc.type, parent: parentOf(doc, m) });
  }

  /* A move table's rows: the moves the "unused" toggle lets through, later hits folded under their parent
     (js/move-names.js fold). row(m) makes a move's row; a parent row gets the "+N later hits" button, its later hits
     follow it, hidden until opened (kept open across redraws in openFolds). A never-used move, shown when the toggle
     is on, is dimmed. legend: the element holding the table's legend and toggle (the toggle says how many it hides). */
  function moveRows(doc, body, list, row, legend, openFolds) {
    var MN = window.HvMoveNames, all = MN.showAll(), n = 0;
    var kept = list.filter(function (m) { return !MN.hidden(m, all); });
    var toggle = legend && legend.querySelector(".mv-toggle");
    if (toggle) toggle.setCount(list.length - kept.length);
    MN.fold(kept).forEach(function (g) {
      var tr = row(g.item);
      if (g.item.show === "hide") tr.classList.add("mv-unused");
      body.appendChild(tr);
      n++;
      var later = g.later.map(function (m) {
        var r = row(m);
        r.classList.add("mv-later");
        body.appendChild(r);
        n++;
        return r;
      });
      if (later.length) {
        var key = doc.type + ":" + MN.ref(g.item);
        tr.cells[0].appendChild(MN.foldButton(later, openFolds[key], function (o) { openFolds[key] = o; }));
      }
    });
    return n;
  }

  window.HvWeaponUI = { el: el, field: field, topSharp: topSharp, sharpBar: sharpBar, elemText: elemText,
    moveCell: moveCell, moveRows: moveRows };
})();
