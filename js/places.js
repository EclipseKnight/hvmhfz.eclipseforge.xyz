/* The small pictures at the names in the guides (a.pl-chip, written by dev/make-places.py): a click, tap or Enter opens a card
   with the big picture, the way there, a link to the Mezeporta map and, at a quest counter, one to all its quests, in the shared window (js/modal.js: Escape, the cross,
   the dimmed page and Back close it). data/place-cards.json is read at the first one. Without this script, or when that file
   does not load, the chip is a plain link to the map. */
(function () {
  "use strict";

  var cards = null, modal = null, wanted = 0;

  function read() {
    if (!cards) {
      cards = fetch("/data/place-cards.json").then(function (r) {
        if (!r.ok) throw new Error("place cards: " + r.status);
        return r.json();
      });
      cards.catch(function () { cards = null; });          // the next click may try again
    }
    return cards;
  }

  function node(tag, attributes, text) {
    var n = document.createElement(tag);
    Object.keys(attributes || {}).forEach(function (k) { n.setAttribute(k, attributes[k]); });
    if (text) n.textContent = text;
    return n;
  }

  function picture(src, alt, width, height, cls) {
    return node("img", { src: "/assets/guide/places/" + src + ".webp?v=2", alt: alt, width: width, height: height, "class": cls });
  }

  function show(card, href) {
    if (!modal) modal = window.HvModal.create({ id: "place-card", className: "pl-card" });
    var body = modal.body, text = node("div", { "class": "pl-card-text" }), words = node("div");
    body.textContent = "";
    body.appendChild(picture(card.pic + "-800", card.alt, 800, 450, "pl-card-pic"));
    if (card.who) text.appendChild(picture("people/" + card.who, card.title + ", up close", 320, 400, ""));
    words.appendChild(node("p", {}, card.how));
    words.appendChild(node("a", { href: href }, "See it on the Mezeporta map"));
    (card.quests || []).forEach(function (c) {
      words.appendChild(node("p", {})).appendChild(node("a", { href: "/source.html?id=" + c[0] }, c[1] + ", all quests"));
    });
    words.appendChild(node("p", { "class": "pl-card-note" }, "Drawn from the game's files."));
    text.appendChild(words);
    body.appendChild(text);
    modal.setTitle(card.title);
    modal.open();
  }

  document.addEventListener("click", function (event) {
    var chip = event.target.closest && event.target.closest("a.pl-chip");
    if (!chip || !window.HvModal || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    var turn = ++wanted, href = chip.getAttribute("href");
    read().then(function (all) {
      if (turn !== wanted) return;                         // another one was chosen meanwhile
      if (!all[chip.dataset.place]) throw new Error("no card");
      show(all[chip.dataset.place], href);
    }).catch(function () { window.location.href = href; });
  });
})();
