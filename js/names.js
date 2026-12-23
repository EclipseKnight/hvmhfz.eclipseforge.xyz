/* Monster names: Current / Official (hvmhfz_re docs/monster-names-toggle.md, section 4.4; README "Monster names").

   The site's data keeps the names the game shows today (Volganos, Raviente, Baru Blood). A player can pick the
   official localised names (Lavasioth, Laviente, Barla Blood) with the switch in the header's Database menu; pages
   swap the names as they print them, with the same rules as the game's official-names text set
   (hvmhfz_re tools/translate/names_apply.py):
     - whole words only, case as written ("Lavish" and "durable" are no hits), a variant follows its monster
       (Red Volganos -> Red Lavasioth, B.Hypnoc -> B.Hypnocatrice), a plural "s" is kept (Gu-kus -> Goocoos);
     - "a"/"an" in front follows the new first letter (a Goruganosu -> an Aurisioth); a bare possessive
       apostrophe after a name ending in s takes "'s" when the new name does not (Volganos' -> Lavasioth's);
     - item names also take the short forms (Baru Blood -> Barla Blood; HvNames.item); gear names (weapons,
       armour) are series names and never change, so pages print them as they are;
     - nothing inside a span of the keep list changes (Lao-Shan, the Brown gear series, Volga Tkt, Disu Kit, the
       Gu-ku gear tickets, "(Was: Pelagus ...)").
   The game shortens a few item names to fit its 22-byte item box (Barla Exq. Tentacle); the site has the room and
   prints the plain swap.

   The choice: ?names=official|current in the address wins, else localStorage "hv.names", else Current. Links the
   site makes for others (share links, builder links) carry ?names= through HvNames.link(url).

   API (window.HvNames):
     HvNames.official          true when this page shows official names
     HvNames.show(text)        text as this page should print it (monster, quest, bounty, description text)
     HvNames.item(text)        an item name as this page should print it (also the short forms)
     HvNames.toOfficial(text, item)  the official form whatever the switch says (search aliases)
     HvNames.other(name)       for a monster's name as the site's data has it: {current, official} when it has
                               an official name of its own, else null (the monster page's "officially ..." line)
     HvNames.link(url)         url with names= added when this page was asked for one or shows official names
     HvNames.set(choice)       remember "official" or "current" and reload the page

   The table between the names-data markers is written by dev/make-monster-names.py (a copy of
   data/monster-names.json); edit the TSVs in hvmhfz_re and run it, never the block. */
(function () {
  "use strict";

  /* names-data:begin */
  var DATA = {"_about":"Monster names: Current / Official (js/names.js). Written by dev/make-monster-names.py from hvmhfz_re data/monster_names_official.tsv and data/monster_names_keep.tsv; do not edit.","source":"hvmhfz_re 2c28b87","names":[{"key":"barlagual","kind":"monster","ids":[121],"current":["Baruragaru"],"site":[],"official":"Barlagual","currentShort":["Baru"],"officialShort":"Barla"},{"key":"boggerbadorme","kind":"monster","ids":[170,172],"current":["Bogabadorumu"],"site":[],"official":"Boggerbadorme","currentShort":["Boga","Bogabado"],"officialShort":"Bogga"},{"key":"duragaur","kind":"monster","ids":[94],"current":["Dyuragaua"],"site":[],"official":"Duragaur","currentShort":["Dyura"],"officialShort":"Dura"},{"key":"lavasioth","kind":"monster","ids":[75,171],"current":["Volganos"],"site":[],"official":"Lavasioth","currentShort":["Volga"],"officialShort":"Lavas"},{"key":"red-lavasioth","kind":"variant","ids":[79],"current":["Red Volganos"],"site":[],"official":"Red Lavasioth","currentShort":["R. Volga"],"officialShort":"R. Lavas"},{"key":"vorsphyroa","kind":"monster","ids":[107],"current":["Disufiroa"],"site":[],"official":"Vorsphyroa","currentShort":["Disu"],"officialShort":"Vors"},{"key":"laviente","kind":"monster","ids":[93],"current":["Raviente"],"site":[],"official":"Laviente","currentShort":["Ravi"],"officialShort":"Lavi"},{"key":"berserk-laviente","kind":"variant","ids":[149],"current":["Berserk Raviente"],"site":[],"official":"Berserk Laviente","currentShort":["Berserk Ravi"],"officialShort":"Berserk Lavi"},{"key":"xiang-tien","kind":"monster","ids":[116],"current":["Shantien"],"site":[],"official":"Xiang-Tien","currentShort":["Shan"],"officialShort":"Xiang"},{"key":"diorex","kind":"monster","ids":[127],"current":["Diorekkusu"],"site":[],"official":"Diorex","currentShort":[],"officialShort":"Diore"},{"key":"zerulos","kind":"monster","ids":[122,174],"current":["Zerureusu"],"site":[],"official":"Zerulos","currentShort":[],"officialShort":"Zeru"},{"key":"varsablos","kind":"monster","ids":[130],"current":["Varusaburosu"],"site":[],"official":"Varsablos","currentShort":["Varusa"],"officialShort":"Varsa"},{"key":"melaginas","kind":"monster","ids":[126],"current":["Meraginasu"],"site":[],"official":"Melaginas","currentShort":["Mera"],"officialShort":"Mela"},{"key":"toastra","kind":"monster","ids":[150],"current":["Toa Tesukatora"],"site":[],"official":"Toastra","currentShort":[],"officialShort":"Toa"},{"key":"argasioth","kind":"monster","ids":[120],"current":["Aruganosu","Arganos"],"site":[],"official":"Argasioth","currentShort":["Aruganos"],"officialShort":"Argas"},{"key":"aurisioth","kind":"monster","ids":[119],"current":["Goruganosu","Golganos"],"site":[],"official":"Aurisioth","currentShort":["Goruganos"],"officialShort":"Auris"},{"key":"flaming-espinas","kind":"variant","ids":[81],"current":["Brown Espinas","Orange Espinas"],"site":["Burning Espinas"],"official":"Flaming Espinas","currentShort":["Brown"],"officialShort":"Flaming"},{"key":"falnocatrice","kind":"monster","ids":[114],"current":["Farunokku"],"site":[],"official":"Falnocatrice","currentShort":["Farunokku"],"officialShort":"Falno"},{"key":"hypnocatrice","kind":"monster","ids":[74],"current":["Hypnoc"],"site":[],"official":"Hypnocatrice","currentShort":[],"officialShort":"Hypno"},{"key":"bright-hypnocatrice","kind":"variant","ids":[78],"current":["Bright Hypnoc"],"site":["Breeding Season Hypnocatrice"],"official":"Bright Hypnocatrice","currentShort":[],"officialShort":"Hypno"},{"key":"silver-hypnocatrice","kind":"variant","ids":[82],"current":["Silver Hypnoc"],"site":["White Hypnoc"],"official":"Silver Hypnocatrice","currentShort":[],"officialShort":"Hypno"},{"key":"poogie","kind":"term","ids":[],"current":["Pugi"],"site":[],"official":"Poogie","currentShort":[],"officialShort":""},{"key":"goocoo","kind":"term","ids":[],"current":["Guuku","Gu-ku"],"site":[],"official":"Goocoo","currentShort":[],"officialShort":""},{"key":"fanged-beast","kind":"term","ids":[],"current":["Pelagus"],"site":[],"official":"Fanged Beast","currentShort":[],"officialShort":""}],"keep":[{"file":"*","pattern":"Lao-Shan","reason":"Lao-Shan Lung, another monster: \"Shan\" is Shantien's short form only on its own"},{"file":"mhfdat","pattern":"\\bBrown\\b(?! Espinas)","reason":"the Brown gear series and the colour: \"Flaming\", Brown Espinas' official short form, is already a gear word (Flaming Axe, Boga Flaming Fog Gem); owner 9 Dec 2026: keep the current word where a swap clashes"},{"file":"mhfdat","pattern":"\\bDisu(?= D Tkt| Kit\\b)","reason":"item tickets and kits name the gear series (Disu D, Disu): gear series stay (owner answer 4)"},{"file":"mhfdat","pattern":"\\bShantien(?= Kit\\b)","reason":"Shantien kits name the gear series: gear series stay (owner answer 4)"},{"file":"mhfdat","pattern":"\\bVolga(?= Tkt\\b)","reason":"Volga Tkt names the gear series: gear series stay (owner answer 4)"},{"file":"mhfdat","pattern":"(?<=\\(Was: )Pelagus\\b","reason":"an item's former name as players knew it (\"Was: Pelagus Tail I\", part 116): it stays what it was"},{"file":"mhfdat","pattern":"\\bGu-ku(?=(?: [A-Za-z]+)? Tkt\\b)","reason":"the Gu-ku gear tickets (items 15793-15817: Gold Gu-ku Tkt D, Gu-ku Crane Tkt...) name the Gu-ku gear series (Patapata Gu-ku, the Guuku weapons): gear series stay (owner answer 4, part 359)"}]};
  /* names-data:end */

  var KEY = "hv.names";
  var VOWELS = "AEIOUaeiou";

  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function fromUrl() {
    var m = /[?&]names=(official|current)(?:&|#|$)/.exec(location.search + "&");
    return m ? m[1] : null;
  }
  var asked = fromUrl();
  var choice = asked || (stored() === "official" ? "official" : "current");

  /* the tables: current name -> official name (full names), current short form -> official short form (items) */
  var full = {}, shorts = {}, byName = {};
  (DATA.names || []).forEach(function (e) {
    e.current.concat(e.site || []).forEach(function (n) {
      full[n] = e.official;
      byName[n] = { current: n, official: e.official };
    });
    (e.currentShort || []).forEach(function (n) { if (e.officialShort) shorts[n] = e.officialShort; });
  });
  var keep = [];
  (DATA.keep || []).forEach(function (k) {
    try { keep.push(new RegExp(k.pattern, "g")); } catch (e) { /* a browser without lookbehind: that row is skipped */ }
  });

  function escape(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function matcher(table) {
    var words = Object.keys(table).sort(function (a, b) { return b.length - a.length; });
    // the lookahead lets the regex fall back to a shorter name, as the game's (Python) regex does
    return words.length ? new RegExp("(" + words.map(escape).join("|") + ")(s?)(?![A-Za-z])", "g") : null;
  }
  var fullRx = matcher(full), shortRx = matcher(shorts);

  function isLetter(c) { return !!c && /[A-Za-z]/.test(c); }

  function keptSpans(text) {
    var spans = [];
    keep.forEach(function (rx) {
      rx.lastIndex = 0;
      var m;
      while ((m = rx.exec(text))) {
        if (m[0].length) spans.push([m.index, m.index + m[0].length]);
        else rx.lastIndex++;
      }
    });
    return spans;
  }

  /* text with every whole-word key of the table swapped (names_apply.py's swap) */
  function swap(text, table, rx) {
    if (!rx || !text) return text;
    var spans = keptSpans(text), out = "", at = 0, m;
    rx.lastIndex = 0;
    while ((m = rx.exec(text))) {
      var start = m.index, name = m[1], plural = m[2];
      // the plural "s" only after a name that does not end in s, and nothing but a non-letter after it
      if (plural && /[Ss]$/.test(name)) plural = "";
      var end = start + name.length + plural.length;
      if (plural && isLetter(text.charAt(end))) { plural = ""; end = start + name.length; }
      if (isLetter(text.charAt(start - 1)) || isLetter(text.charAt(end)) ||
          spans.some(function (s) { return s[0] < end && start < s[1]; })) {
        rx.lastIndex = start + 1;
        continue;
      }
      out += text.slice(at, start);
      var now = table[name] + plural;
      var art = /(?:^|[^A-Za-z])([Aa])(n?) $/.exec(out);
      if (art && (VOWELS.indexOf(name.charAt(0)) !== -1) !== (VOWELS.indexOf(now.charAt(0)) !== -1)) {
        out = out.slice(0, out.length - art[2].length - 1) + (VOWELS.indexOf(now.charAt(0)) !== -1 ? "n " : " ");
      }
      out += now;
      at = end;
      var whole = name + plural;
      if (text.charAt(at) === "'" && !isLetter(text.charAt(at + 1)) && /s$/.test(whole) && !/s$/.test(now) &&
          text.charAt(start - 1) !== "'") {
        out += "'s";
        at += 1;
      }
      rx.lastIndex = end;
    }
    return out + text.slice(at);
  }

  function toOfficial(text, item) {
    if (text == null) return text;
    var s = swap(String(text), full, fullRx);
    return item ? swap(s, shorts, shortRx) : s;
  }

  var on = choice === "official";
  var api = {
    data: DATA,
    choice: choice,
    official: on,
    show: function (text) { return on ? toOfficial(text, false) : text; },
    item: function (text) { return on ? toOfficial(text, true) : text; },
    toOfficial: toOfficial,
    other: function (name) { return byName[name] || null; },
    param: function () { return asked || (on ? "official" : null); },
    link: function (url) {
      var p = api.param();
      if (!p || url == null) return url;
      var hash = "", i = String(url).indexOf("#");
      url = String(url);
      if (i !== -1) { hash = url.slice(i); url = url.slice(0, i); }
      url = url.replace(/([?&])names=[^&]*&?/, "$1").replace(/[?&]$/, "");
      return url + (url.indexOf("?") === -1 ? "?" : "&") + "names=" + p + hash;
    },
    /* Swap every text node under NODE (when official), for a part of a page made only of game text (a quest's
       facts, objective, description and rewards). Text inside an element matching ITEMS (a selector) takes the
       item rule; inside [data-names-keep] (gear names, players' own text) nothing changes. Running it twice
       changes nothing more: no official name holds a current one. */
    apply: function (node, items) {
      if (!on || !node) return node;
      var walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null), t, list = [];
      while ((t = walk.nextNode())) list.push(t);
      list.forEach(function (t) {
        var p = t.parentNode;
        if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName) || (p.closest && p.closest("[data-names-keep]"))) return;
        var now = toOfficial(t.nodeValue, !!(items && p.closest && p.closest(items)));
        if (now !== t.nodeValue) t.nodeValue = now;
      });
      ["title", "alt"].forEach(function (a) {
        Array.prototype.forEach.call(node.querySelectorAll ? node.querySelectorAll("[" + a + "]") : [], function (e) {
          if (e.closest("[data-names-keep]")) return;
          var v = e.getAttribute(a), now = toOfficial(v, !!(items && e.closest(items)));
          if (now !== v) e.setAttribute(a, now);
        });
      });
      return node;
    },
    /* apply() now and to everything later added under NODE (lists that page, filter or load late). Gear names
       printed under NODE must sit in a [data-names-keep] element. */
    watch: function (node, items) {
      if (!on || !node || !window.MutationObserver) return node;
      api.apply(node, items);
      new MutationObserver(function (records) {
        records.forEach(function (r) {
          Array.prototype.forEach.call(r.addedNodes, function (n) {
            if (n.nodeType === 1) api.apply(n, items);
            else if (n.nodeType === 3 && n.parentNode) api.apply(n.parentNode, items);
          });
        });
      }).observe(node, { childList: true, subtree: true });
      return node;
    },
    set: function (value) {
      value = value === "official" ? "official" : "current";
      try { localStorage.setItem(KEY, value); } catch (e) { /* private mode: only this page */ }
      // the address's own names= would win over the new choice: drop it
      var url = location.pathname + location.search.replace(/([?&])names=[^&]*&?/, "$1").replace(/[?&]$/, "") + location.hash;
      if (url !== location.pathname + location.search + location.hash) history.replaceState(null, "", url);
      location.reload();
    }
  };
  window.HvNames = api;
  if (on) document.documentElement.setAttribute("data-names", "official");

  /* the switch in the header's Database menu (dev/shell/nav.html, .nav-names) */
  function wire() {
    var box = document.querySelector(".site-nav .nav-names");
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll("button[data-names]"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-names") === choice ? "true" : "false");
      b.addEventListener("click", function () {
        if (b.getAttribute("data-names") !== choice || asked) api.set(b.getAttribute("data-names"));
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();
})();
