/* Account page, Characters tab: "Your gifts", the player's own login gift card, like a punch card, and the open
   seasonal gifts. API README "Login gifts"; design: mhfz docs/login-gifts-design.md, "On the site".

   GET /api/account/login-gifts   {card?: {kind, given, of, full, next}, seasons?: [{name, to, given, items}]}

   One card per account, whichever of its characters is shown, so the answer is only fetched again (not cleared) when
   another one is picked. js/account-details.js says when: "hv:character" (hidden for an admin's look at another
   account's character), or "hv:no-characters", when the panel moves out of the character view to under the cards.

   A part the API leaves out (its switch is off) is not shown; with neither part the panel is hidden. While the API has
   no login gifts (404) or can't read them (503) it stays hidden too, like the bounties (js/account-bounties.js).

   The API knows that a gift was given (the game puts it in Claim Items at login), not whether it was picked up there, so
   nothing here says so. Every word from the API is text (textContent). */
(function () {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  var ITEM = 7, ZENNY = 10; // the "type" of a gift's line
  var $ = function (id) { return document.getElementById(id); };
  var panel = $("login-gifts-panel");
  var body = $("login-gifts-body");
  if (!panel || !body) return;
  var loading = 0;

  /** An element; the children are elements or text (null: left out). */
  function el(tag, className, children) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    (Array.isArray(children) ? children : [children]).forEach(function (child) {
      if (child === null || child === undefined) return;
      node.appendChild(typeof child === "object" ? child : document.createTextNode(String(child)));
    });
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  /** "Wed 6 Jan, 16:00 CET", in the visitor's own zone (or UTC, the footer's setting). */
  function when(iso) { return window.HvTime.node(iso, { weekday: true, year: "auto" }); }

  function itemList(items) {
    return el("ul", "lg-items", (items || []).map(function (item) {
      var count = Number(item.qty || 0).toLocaleString("en-US");
      if (item.type === ZENNY) return el("li", null, count + " zenny");
      var text = count + " " + (item.name || "item");
      if (item.type !== ITEM || !item.id) return el("li", null, text);
      var link = el("a", null, [window.HvGameIcons.itemIcon({ id: item.id }), el("span", null, text)]);
      link.href = "/item.html?id=" + encodeURIComponent(item.id);
      return el("li", null, link);
    }));
  }

  /** The stamps: a check mark on each gift given, the number on each one to come. One picture for a screen reader. */
  function stamps(given, of) {
    var row = el("div", "lg-stamps");
    row.setAttribute("role", "img");
    row.setAttribute("aria-label", given + " of " + of);
    row.style.setProperty("--lg-of", of);
    for (var n = 1; n <= of; n++) {
      row.appendChild(el("span", "lg-stamp" + (n <= given ? " is-given" : n === given + 1 ? " is-next" : ""), n <= given ? null : n));
    }
    return row;
  }

  /** When the next gift comes. A full card's next gift is the first one of a new weekly card. */
  function timing(card) {
    var next = card.next;
    if (card.full) {
      return next.ready ? ["Your new card starts the next time you log in."]
        : ["Your new card starts when you log in after ", when(next.earliest), "."];
    }
    return next.ready ? ["It's ready the next time you log in. No rush, it waits for you."]
      : ["It's ready when you log in after ", when(next.earliest), ". No rush, it waits for you."];
  }

  /** Weekly gifts go by the rank of the hunter who logs in; the welcome card is the same for everyone. */
  function rankNote(next) {
    if (next.kind !== "weekly") return null;
    var name = next.character && next.character.name;
    return el("p", "lg-note", name
      ? ["Shown for ", el("strong", null, name), ", the hunter you played last. Gifts fit the rank of whoever logs in, so another hunter may get something else."]
      : "Gifts fit the rank of the hunter you log in with, so yours may be different.");
  }

  function drawCard(card) {
    var welcome = card.kind === "welcome";
    var given = Number(card.given) || 0, of = Number(card.of) || 0;
    var count = el("span", "lg-count", given + " of " + of);
    count.setAttribute("aria-hidden", "true"); // the stamps say it
    var box = el("div", "lg-card" + (card.full ? " is-full" : ""), [
      el("div", "lg-card-head", [el("h3", null, welcome ? "Welcome gifts" : "Weekly gifts"), count]),
      stamps(given, of)
    ]);
    if (card.full) {
      box.appendChild(el("p", "lg-full", welcome ? "Your welcome card is full. Nice work! Weekly cards come next." : "Your card is full. Nice work!"));
    }
    var next = card.next;
    if (next) {
      box.appendChild(el("h4", null, card.full ? "First gift on your new card" : "Next: gift " + next.number + " of " + next.of));
      box.appendChild(itemList(next.items));
      box.appendChild(el("p", "lg-when", timing(card)));
      var note = rankNote(next);
      if (note) box.appendChild(note);
    }
    return box;
  }

  function drawSeason(season) {
    return el("li", "lg-season" + (season.given ? " is-given" : ""), [
      el("div", "lg-season-head", [el("h4", null, season.name || "Seasonal gift"),
        el("span", "lg-until", ["Season until ", window.HvTime.node(season.to, { year: "auto" })])]),
      itemList(season.items),
      season.given
        ? el("p", "lg-when", [el("strong", null, "It's yours."), " Pick it up at Claim Items if you haven't yet."])
        : el("p", "lg-when", "Log in once to get it.")
    ]);
  }

  function render(data) {
    var seasons = Array.isArray(data.seasons) ? data.seasons : [];
    clear(body);
    panel.hidden = !data.card && !seasons.length;
    if (data.card) body.appendChild(drawCard(data.card));
    if (seasons.length) {
      body.appendChild(el("h3", "lg-seasons-title", seasons.length === 1 ? "Seasonal gift" : "Seasonal gifts"));
      body.appendChild(el("ul", "lg-seasons", seasons.map(drawSeason)));
    }
  }

  function failed(text, retry) {
    panel.hidden = false;
    clear(body);
    body.appendChild(el("p", "form-alert", text));
    if (!retry) return;
    var button = el("button", "ghost-btn small", "Try again");
    button.type = "button";
    button.addEventListener("click", load);
    body.appendChild(button);
  }

  function load() {
    var token = window.localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    var ticket = ++loading;
    fetch(API + "/api/account/login-gifts", { headers: { Authorization: "Bearer " + token }, cache: "no-store" })
      .then(function (response) {
        return response.json().catch(function () { return null; }).then(function (data) {
          if (ticket !== loading) return;
          if (response.status === 404 || response.status === 503) panel.hidden = true;
          else if (response.status === 401) failed("Your sign-in ran out. Sign in again to see your gifts.");
          else if (!response.ok || !data) failed("Could not load your gifts right now.", true);
          else render(data);
        });
      })
      .catch(function () {
        // no network before the first answer: stay hidden, as the bounties do
        if (ticket === loading && !panel.hidden) failed("Could not load your gifts right now.", true);
      });
  }

  document.addEventListener("hv:character", function (event) {
    if (event.detail && event.detail.own === false) { loading++; panel.hidden = true; return; }
    load();
  });
  document.addEventListener("hv:no-characters", function () {
    var picker = $("char-picker");
    if (picker) picker.parentNode.insertBefore(panel, picker.nextSibling);
    load();
  });
})();
