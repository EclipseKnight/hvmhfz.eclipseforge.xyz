/* The Gifts section on the account page's Home tab (GET /api/account/distributions, drawn by js/account.js through
   HvGifts.render). It folds (js/folds.js), closed until the visitor opens it, so a closed section is one bar:

     summary   per menu "N waiting, N ended" (the game's two gift menus: Gifts = list types 1, 0, 2, 4; Item gifts =
               7, 8, 9) and the next deadline of a gift still waiting
     open      a search (name, list, item, character) and a sort over the whole list, then the waiting gifts as compact
               rows (name, list, the first items, the deadline, who took it: one line on a wide screen, two on a phone),
               10 to a page (js/pager.js); a row opens to its description, every item and each character's takes.
               The ended gifts are under their own "Show ended (N)" fold, paged the same way.

   Pages rather than a scroll box: a box that scrolls inside a page that scrolls traps a thumb on a phone, and pages
   say how many there are ("Showing 1-10 of 28 gifts").
   The pure parts (menu, summary, next deadline, search, sort) also run under node: dev/check-account-compact.js. */
(function (root) {
  "use strict";

  var ITEM_MENU = [7, 8, 9];
  var PAGE = 10;

  /** "items" for the hub's second menu (Event item, Promo item, Subscription item), else "gifts". */
  function menuOf(gift) {
    if (typeof gift.listType === "number") return ITEM_MENU.indexOf(gift.listType) !== -1 ? "items" : "gifts";
    return / item$/i.test(gift.listName || "") ? "items" : "gifts";
  }

  function ms(value) {
    var t = value ? Date.parse(value) : NaN;
    return isNaN(t) ? null : t;
  }

  /** Counts per menu and the next deadline of a waiting gift: {gifts: {waiting, ended}, items: {...}, next: gift|null}. */
  function summary(list, now) {
    var out = { gifts: { waiting: 0, ended: 0 }, items: { waiting: 0, ended: 0 }, next: null };
    var nowMs = now === undefined ? Date.now() : now;
    (list || []).forEach(function (gift) {
      out[menuOf(gift)][gift.ended ? "ended" : "waiting"]++;
      var at = ms(gift.deadline);
      if (!gift.ended && at !== null && at > nowMs && (!out.next || at < ms(out.next.deadline))) out.next = gift;
    });
    return out;
  }

  /** The summary as words: "Gifts: 20 waiting, 30 ended · Item gifts: 8 waiting, 16 ended". */
  function countsText(s) {
    function part(label, c) {
      if (!c.waiting && !c.ended) return label + ": none";
      return label + ": " + c.waiting + " waiting" + (c.ended ? ", " + c.ended + " ended" : "");
    }
    return part("Gifts", s.gifts) + " · " + part("Item gifts", s.items);
  }

  function clean(text) { return String(text || "").replace(/~C\d+/g, ""); }

  /** The text a search looks through: name, list, description, items, the character it is for, who took it. */
  function searchText(gift) {
    return [gift.eventName, gift.listName, clean(gift.description), gift.targetedTo,
      menuOf(gift) === "items" ? "item gifts" : "gifts"]
      .concat((gift.items || []).map(function (i) { return (i.name || "") + " " + (i.itemTypeLabel || ""); }))
      .concat((gift.acceptedBy || []).map(function (a) { return a.characterName; }))
      .filter(Boolean).join(" ").toLowerCase();
  }

  function matches(gift, query) {
    var words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    var text = searchText(gift);
    return words.every(function (w) { return text.indexOf(w) !== -1; });
  }

  /** Sorts a copy: "deadline" (soonest first; for ended gifts the latest first), "name", "list". */
  function sorted(list, how, ended) {
    var copy = (list || []).slice();
    copy.sort(function (a, b) {
      if (how === "name") return String(a.eventName || "").localeCompare(String(b.eventName || ""));
      if (how === "list") return String(a.listName || "").localeCompare(String(b.listName || "")) ||
        String(a.eventName || "").localeCompare(String(b.eventName || ""));
      var x = ms(a.deadline), y = ms(b.deadline);
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return ended ? y - x : x - y;
    });
    return copy;
  }

  /** Who took it, short: "Aldra took 1/2", "taken by Aldra, Cyra", "taken by Aldra +2", "for Dovan", "not taken". */
  function takenText(gift) {
    var acc = gift.acceptedBy || [];
    if (!acc.length) return gift.targeted ? "for " + gift.targetedTo : "not taken";
    if (acc.length === 1) return acc[0].characterName + " took " + acc[0].timesAccepted + "/" + gift.timesAcceptable;
    return "taken by " + acc[0].characterName + (acc.length === 2 ? ", " + acc[1].characterName : " +" + (acc.length - 1));
  }

  var api = { menuOf: menuOf, summary: summary, countsText: countsText, matches: matches, sorted: sorted,
    takenText: takenText, PAGE: PAGE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  /* ---------- drawing ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function when(value, opts) {
    if (root.HvTime && ms(value) !== null) return root.HvTime.node(value, opts);
    return el("time", null, value ? new Date(value).toUTCString() : "-");
  }

  function icon(item) {
    return root.HvGameIcons && root.HvGameIcons.itemIcon ? root.HvGameIcons.itemIcon(item) : el("span", "gi");
  }

  function itemLabel(item) {
    var label = item.name || item.itemTypeLabel;
    var text = Number(item.quantity).toLocaleString() + " " + label;
    if (label !== item.itemTypeLabel) text += " (" + item.itemTypeLabel + ")";
    return text;
  }

  // one row: a <details> whose summary is the line; open, the description, every item and each character's takes
  function row(gift) {
    var li = el("li");
    var box = el("details", "gift-more");
    var line = el("summary");
    line.appendChild(el("span", "gift-list-tag", gift.listName || "Gift"));
    var name = el("span", "gift-name", gift.eventName || "Gift");
    name.title = gift.eventName || "";
    line.appendChild(name);
    var things = el("span", "gift-things");
    var items = gift.items || [];
    items.slice(0, 3).forEach(function (item) {
      var t = el("span", "gift-thing");
      t.title = itemLabel(item);
      t.appendChild(icon(item));
      t.appendChild(document.createTextNode("x" + Number(item.quantity).toLocaleString()));
      things.appendChild(t);
    });
    if (items.length > 3) things.appendChild(el("span", "gift-thing", "+" + (items.length - 3)));
    if (!items.length) things.appendChild(el("span", null, "no items"));
    line.appendChild(things);
    var whenNode = el("span", "gift-when");
    var at = ms(gift.deadline);
    if (at === null) whenNode.textContent = "no deadline";
    else {
      whenNode.appendChild(document.createTextNode(gift.ended ? "ended " : "ends "));
      whenNode.appendChild(when(gift.deadline, { year: "auto", zone: false }));
      if (!gift.ended && at - Date.now() < 86400000) whenNode.classList.add("soon");
    }
    line.appendChild(whenNode);
    var taken = el("span", "gift-taken" + ((gift.acceptedBy || []).length ? " done" : ""), takenText(gift));
    line.appendChild(taken);
    box.appendChild(line);

    var more = el("div", "gift-more-body");
    if (gift.description) more.appendChild(el("p", "note-text", clean(gift.description)));
    var tags = ["Gift list: " + gift.listName, "up to " + gift.timesAcceptable + " take" + (gift.timesAcceptable === 1 ? "" : "s") + " each"];
    if (gift.targeted) tags.push("only for " + gift.targetedTo);
    more.appendChild(el("p", "note-text", tags.join(" · ")));
    if (at !== null) {
      var dl = el("p", "note-text", gift.ended ? "Ended " : "Claim by ");
      dl.appendChild(when(gift.deadline));
      more.appendChild(dl);
    }
    if (items.length) {
      var list = el("ul", "gift-list");
      items.forEach(function (item) {
        var r = el("li", "gift-row");
        var ic = el("span", "gift-icon");
        ic.appendChild(icon(item));
        r.appendChild(ic);
        r.appendChild(el("span", "gift-label", itemLabel(item)));
        list.appendChild(r);
      });
      more.appendChild(list);
    }
    (gift.acceptedBy || []).forEach(function (a) {
      more.appendChild(el("p", "note-text", a.characterName + ": accepted " + a.timesAccepted + " of " + gift.timesAcceptable));
    });
    if (!gift.ended && !(gift.acceptedBy || []).length && !gift.targeted) {
      more.appendChild(el("p", "note-text", "None of your characters has picked this one up."));
    }
    box.appendChild(more);
    li.appendChild(box);
    return li;
  }

  // a paged list of rows; draw(gifts) shows page 1 of them
  function pagedList(into, noun, label) {
    var ul = el("ul", "gift-rows");
    var empty = el("p", "list-empty");
    empty.hidden = true;
    var nav = el("nav");
    into.appendChild(ul);
    into.appendChild(empty);
    into.appendChild(nav);
    var items = [];
    var pager = root.HvPager.create(nav, { size: PAGE, sizes: [10, 25, 50], label: label, noun: noun, onChange: show, scrollTo: ul });
    function show() {
      clear(ul);
      items.slice(pager.start(), pager.end()).forEach(function (g) { ul.appendChild(row(g)); });
    }
    return {
      draw: function (list, emptyText) {
        items = list;
        pager.reset();
        pager.total(items.length);
        empty.textContent = emptyText;
        empty.hidden = items.length > 0;
        ul.hidden = !items.length;
        show();
      }
    };
  }

  var state = { query: "", sort: "deadline" };

  function render(list) {
    var body = document.getElementById("gifts-body");
    var note = document.getElementById("gifts-note");
    var line = document.getElementById("gifts-line");
    clear(body);
    list = list || [];
    var s = summary(list);
    var waiting = s.gifts.waiting + s.items.waiting;
    var ended = s.gifts.ended + s.items.ended;
    note.textContent = !list.length ? "none" : waiting + " waiting";
    clear(line);
    if (!list.length) {
      line.textContent = "No gifts on the server right now.";
      body.appendChild(el("p", "note-text", "No gifts on the server right now."));
      return;
    }
    line.appendChild(document.createTextNode(countsText(s)));
    if (s.next) {
      line.appendChild(document.createTextNode(" · next deadline "));
      line.appendChild(el("b", null, root.HvTime ? root.HvTime.text(s.next.deadline, { year: "auto" }) : s.next.deadline));
    }

    var tools = el("div", "list-tools");
    var search = el("label", "search");
    search.appendChild(el("span", "search-label", "Search the gifts"));
    var input = el("input");
    input.type = "search";
    input.id = "gifts-search";
    input.placeholder = "Name, list, item or character";
    input.autocomplete = "off";
    input.value = state.query;
    search.appendChild(input);
    tools.appendChild(search);
    var sortLabel = el("label", "list-sort");
    sortLabel.appendChild(document.createTextNode("Sort"));
    var select = el("select");
    select.id = "gifts-sort";
    [["deadline", "Deadline"], ["name", "Name"], ["list", "Gift list"]].forEach(function (p) {
      var o = el("option", null, p[1]);
      o.value = p[0];
      if (p[0] === state.sort) o.selected = true;
      select.appendChild(o);
    });
    sortLabel.appendChild(select);
    tools.appendChild(sortLabel);
    var results = el("span", "toolbar-note");
    results.id = "gifts-results";
    tools.appendChild(results);
    body.appendChild(tools);

    var open = list.filter(function (g) { return !g.ended; });
    var gone = list.filter(function (g) { return g.ended; });
    var openList = el("div");
    openList.id = "gifts-waiting";
    body.appendChild(openList);
    var waitingPages = pagedList(openList, "gifts", "Waiting gift pages");

    var endedFold = null, endedPages = null, endedTitle = null;
    if (gone.length) {
      endedFold = el("details", "sub-fold");
      endedFold.id = "gifts-ended";
      endedFold.setAttribute("data-fold", "gifts-ended");
      endedTitle = el("summary");
      endedFold.appendChild(endedTitle);
      body.appendChild(endedFold);
      endedPages = pagedList(endedFold, "ended gifts", "Ended gift pages");
      if (root.HvFolds) root.HvFolds.wire(endedFold);
    }

    function draw() {
      var q = state.query;
      var o = sorted(open.filter(function (g) { return matches(g, q); }), state.sort, false);
      var e = sorted(gone.filter(function (g) { return matches(g, q); }), state.sort, true);
      waitingPages.draw(o, q ? "No waiting gift matches that search." : "No gifts waiting right now.");
      if (endedFold) {
        endedTitle.textContent = "Show ended (" + (q ? e.length + " of " + gone.length : gone.length) + ")";
        endedPages.draw(e, "No ended gift matches that search.");
      }
      results.textContent = q ? (o.length + e.length) + " matching" : "";
    }
    input.addEventListener("input", function () { state.query = input.value.trim(); draw(); });
    select.addEventListener("change", function () { state.sort = select.value; draw(); });
    draw();
    // a link to a part drawn just now (#gifts-ended, #gifts-search) opens it
    if (root.HvSubtabs && root.HvSubtabs.revealIn) root.HvSubtabs.revealIn(body);
  }

  function failed(text) {
    var body = document.getElementById("gifts-body");
    clear(body);
    body.appendChild(el("p", "note-text", "The gift lists could not be loaded right now."));
    document.getElementById("gifts-note").textContent = text;
    document.getElementById("gifts-line").textContent = "The gift lists could not be loaded right now.";
  }

  root.HvGifts = Object.assign(api, { render: render, failed: failed });
})(typeof window !== "undefined" ? window : this);
