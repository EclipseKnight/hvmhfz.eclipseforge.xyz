/* Hunsterverse Z values first (owner's rule, 2026-11-24): on a database page whose item, shop, quest or piece of
   equipment differs on our server, a red-outlined "Hunsterverse Z" section comes first with the value players get
   here, and the original game's value kept beside it, marked as the original. Pages with no difference get nothing.

   Data: data/hv/ (dev/make-hv-values.py; what differs and where it comes from: dev/hunsterverse-values.md):
     items/<id // 1024>.json, sources.json, quests.json, equipment/<slot>/<id // 1024>.json
   each {key: [{what, href?, hv, orig, note?}]}; hv and orig are lists of text and [item id or null, name, quantity].

   Use: HvValues.mount("item" | "source" | "quest" | "equipment", id, slot?) returns an element at once (hidden);
   it fills in when the data says the page differs. Also runs under node for the checks (HvValues.box, .value). */
(function (root) {
  "use strict";

  var CHUNK = 1024;
  var SHOW = 6;          // changes shown before "Show all"
  var FILTER_FROM = 20;  // a filter box from this many changes (a shop with hundreds of changed rows)
  var ARMOUR = { head: 1, chest: 1, arms: 1, waist: 1, legs: 1 };
  var LEAD = {
    item: "What you get on our server, first. The original game's value is kept beside it for the record.",
    source: "The rows of this list that differ on our server: what you pay here first, the original game's price beside it for the record.",
    quest: "What this quest is on our server, first. The original game's value is kept beside it for the record.",
    equipment: "What making this piece costs on our server, first. The original game's materials are kept beside it for the record."
  };
  var cache = {};

  function path(kind, id, slot) {
    if (kind === "item") return "/data/hv/items/" + Math.floor(id / CHUNK) + ".json";
    if (kind === "source") return "/data/hv/sources.json";
    if (kind === "quest") return "/data/hv/quests.json";
    if (kind === "equipment" && ARMOUR[slot]) return "/data/hv/equipment/" + slot + "/" + Math.floor(id / CHUNK) + ".json";
    return null;
  }

  /* The changes of one page, or null (no file, no entry, or the data could not be read: then the page stays as
     it was, never a half box). */
  function get(kind, id, slot) {
    var p = path(kind, id, slot);
    if (!p || typeof fetch !== "function") return Promise.resolve(null);
    if (!cache[p]) {
      cache[p] = fetch(p).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    }
    return cache[p].then(function (d) {
      var list = d && d[String(id)];
      return list && list.length ? list : null;
    });
  }

  function el(doc, tag, cls, text) {
    var node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  /* One value: text pieces and [item id, name, quantity] links, as nodes in a span. */
  function value(doc, parts, cls) {
    var span = el(doc, "span", cls);
    (parts || []).forEach(function (p) {
      if (typeof p === "string") {
        span.appendChild(doc.createTextNode(p));
        return;
      }
      var name = p[1] || ("Item " + p[0]);
      if (p[0] !== null && p[0] !== undefined) {
        var a = el(doc, "a", null, name);
        a.href = "/item.html?id=" + encodeURIComponent(p[0]);
        span.appendChild(a);
      } else {
        span.appendChild(doc.createTextNode(name));
      }
      if (p[2]) span.appendChild(doc.createTextNode(" " + p[2]));
    });
    return span;
  }

  function text(parts) {
    return (parts || []).map(function (p) { return typeof p === "string" ? p : (p[1] || "") + (p[2] ? " " + p[2] : ""); }).join("");
  }

  function row(doc, c) {
    var li = el(doc, "li", "hv-values-row");
    var what = el(doc, "p", "hv-values-what");
    if (c.href) {
      var a = el(doc, "a", null, c.what);
      a.href = c.href;
      what.appendChild(a);
    } else {
      what.textContent = c.what;
    }
    li.appendChild(what);
    var hv = el(doc, "div", "hv-values-hv");
    hv.appendChild(el(doc, "span", "hv-values-label", "Hunsterverse Z"));
    hv.appendChild(value(doc, c.hv, "hv-values-val"));
    li.appendChild(hv);
    var og = el(doc, "div", "hv-values-orig");
    og.appendChild(el(doc, "span", "hv-values-label", "Original game value"));
    og.appendChild(value(doc, c.orig, "hv-values-val"));
    li.appendChild(og);
    if (c.note) li.appendChild(el(doc, "p", "hv-values-note", c.note));
    return li;
  }

  /* The red-outlined section for a list of changes (the page type picks the lead line). */
  function box(changes, kind, doc) {
    doc = doc || root.document;
    var sec = el(doc, "section", "hv-values");
    sec.id = "hunsterverse-z";
    sec.setAttribute("aria-labelledby", "hunsterverse-z-title");
    var head = el(doc, "div", "hv-values-head");
    head.appendChild(el(doc, "h2", null, "Hunsterverse Z")).id = "hunsterverse-z-title";
    head.appendChild(el(doc, "span", "hv-values-tag", changes.length === 1 ? "1 change on our server" : changes.length + " changes on our server"));
    sec.appendChild(head);
    sec.appendChild(el(doc, "p", "hv-values-lead", LEAD[kind] || LEAD.item));

    var state = { q: "", all: changes.length <= SHOW };
    var list = el(doc, "ol", "hv-values-list");
    var input = null;
    if (changes.length >= FILTER_FROM) {
      var lab = el(doc, "label", "hv-values-filter");
      lab.appendChild(el(doc, "span", "visually-hidden", "Filter the changes"));
      input = el(doc, "input");
      input.type = "search";
      input.placeholder = "Filter " + changes.length + " changes";
      input.addEventListener("input", function () { state.q = input.value.trim().toLowerCase(); draw(); });
      lab.appendChild(input);
      sec.appendChild(lab);
    }
    sec.appendChild(list);
    var more = el(doc, "button", "ghost-btn small hv-values-more");
    more.type = "button";
    more.addEventListener("click", function () { state.all = !state.all; draw(); });
    sec.appendChild(more);

    function draw() {
      list.textContent = "";
      var hits = changes.filter(function (c) {
        return !state.q || (c.what + " " + text(c.hv) + " " + text(c.orig)).toLowerCase().indexOf(state.q) !== -1;
      });
      var shown = state.all || state.q ? hits : hits.slice(0, SHOW);
      shown.forEach(function (c) { list.appendChild(row(doc, c)); });
      if (!hits.length) list.appendChild(el(doc, "li", "hv-values-none", "No change matches."));
      more.hidden = state.q !== "" || changes.length <= SHOW;
      more.textContent = state.all ? "Show fewer" : "Show all " + changes.length + " changes";
      more.setAttribute("aria-expanded", state.all ? "true" : "false");
    }
    draw();
    return sec;
  }

  /* A placeholder that becomes the section when the page differs on our server, and stays hidden otherwise. */
  function mount(kind, id, slot) {
    var doc = root.document;
    var holder = el(doc, "div", "hv-values-slot");
    holder.hidden = true;
    get(kind, id, slot).then(function (changes) {
      if (!changes) return;
      holder.appendChild(box(changes, kind, doc));
      holder.hidden = false;
      if (root.location && root.location.hash === "#hunsterverse-z" && holder.scrollIntoView) holder.scrollIntoView();
    });
    return holder;
  }

  var api = { get: get, box: box, mount: mount, value: value, text: text, path: path };
  root.HvValues = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
