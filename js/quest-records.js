/* Quest records (window.HvQuestRecords): who cleared a quest fastest, and with what gear. The API's answers are in
   hvmhfz_rest_api docs/quest-records-page.md, the rules behind them in its README "Quest records".

     HvQuestRecords.quest(parent, questId, opts)   the quest page's section "Fastest hunts"
     HvQuestRecords.customQuest(main, questId)     a published custom quest, which the site's own data does not have
     HvQuestRecords.hunter(parent, charId)         the hunter page's section "Quest records"
     HvQuestRecords.available()                    a promise: does the API have records yet?
     HvQuestRecords.latest(box)                    the Leaderboards tab: a quest search and the newest records
     HvQuestRecords.opener(tr, columns, load)      a table row that opens to the gear of a run (Tournaments)

   An API without records (404) or a failed first call shows nothing at all: no heading, no error. Names of hunters,
   guilds and custom quests are typed by players, so everything goes in with textContent. The pure helpers at the top
   also run under node (dev/check-quest-records.js). Styles: css/quest-records.css. */
(function (root) {
  "use strict";

  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  var PAGE = 10;          // rows shown at first, and added by "Show more"
  var LATEST = 50;        // the newest records asked for (the API's most)
  var BUILDER_DECOS = 3;  // decorations per piece in the Set builder's format (js/armor-calc.js)

  // The game's weapon classes by number: name (as the API and the hunter page say it), icon, and data/weapons/ file.
  var CLASSES = [
    ["Great Sword", "great-sword", "great-sword"], ["Heavy Bowgun", "heavy-bowgun", "heavy-bowgun"],
    ["Hammer", "hammer", "hammer"], ["Lance", "lance", "lance"],
    ["Sword and Shield", "sword-and-shield", "sword-and-shield"], ["Light Bowgun", "light-bowgun", "light-bowgun"],
    ["Dual Blades", "dual-blades", "dual-swords"], ["Long Sword", "long-sword", "long-sword"],
    ["Hunting Horn", "hunting-horn", "hunting-horn"], ["Gunlance", "gunlance", "gunlance"], ["Bow", "bow", "bow"],
    ["Tonfa", "tonfa", "tonfa"], ["Switch Axe", "switch-axe", "switch-axe-f"],
    ["Magnet Spike", "magnet-spike", "magnet-spike"]
  ];
  var ARMOUR = ["head", "chest", "arms", "waist", "legs"];
  var SLOT_NAMES = { weapon: "Weapon", head: "Head", chest: "Chest", arms: "Arms", waist: "Waist", legs: "Legs" };
  var BOARDS = { solo: "Solo", party: "Party" };

  // What `gear` says when there is no loadout to show ("private" says nothing).
  var GEAR = {
    "not recorded": "Not recorded",
    "no save": "Not known: the hunter left before the game saved",
    "lent": "The quest lends its gear",
    "changed": "Not known for sure"
  };

  /* ---------- pure helpers ---------- */

  function list(value) { return Array.isArray(value) ? value : []; }

  /** The sentence for a member whose loadout is not shown; "" when nothing is to be said (private, or a loadout). */
  function gearText(member) {
    if (!member || member.gear === "private" || hasLoadout(member)) return "";
    return GEAR[member.gear] || GEAR.changed;
  }

  function hasLoadout(member) {
    return !!member && member.gear === "recorded" && !!member.loadout && list(member.loadout.pieces).length > 0;
  }

  /** What a row offers: "open" (gear, or a sentence worth a click), "none" (an old run: just say so) or "" (private). */
  function gearState(entry) {
    var members = list(entry && entry.members);
    if (members.some(hasLoadout)) return "open";
    var said = members.map(gearText).filter(Boolean);
    if (!said.length) return "";
    return said.every(function (t) { return t === GEAR["not recorded"]; }) ? "none" : "open";
  }

  /** Hunters of the run who are not named (left early, or not shown publicly). */
  function unnamed(entry) {
    return Math.max(0, (Number(entry && entry.hunters) || 0) - list(entry && entry.members).length);
  }

  /** "12.33 s" or "1:05.20" between the old record and the new one; "" when it is not known. */
  function beatenBy(previousSeconds, seconds) {
    if (typeof previousSeconds !== "number" || typeof seconds !== "number") return "";
    var hundredths = Math.round((previousSeconds - seconds) * 100);
    if (!(hundredths > 0)) return "";
    if (hundredths < 6000) return (hundredths / 100).toFixed(2) + " s";
    var rest = (hundredths % 6000) / 100;
    return Math.floor(hundredths / 6000) + ":" + (rest < 10 ? "0" : "") + rest.toFixed(2);
  }

  function count(n, one, many) { return Number(n).toLocaleString("en-US") + " " + (n === 1 ? one : many); }

  function idsOf(items) {
    return list(items).map(function (i) { return Number(i && i.id) || 0; }).filter(function (id) { return id > 0; });
  }

  /** A loadout as the Set builder's set (js/armor-calc.js "Set format") and what of it cannot go in.
      weaponClass: 0-13, or -1 when it is not known. known(slot, id) and knownItem(id) say whether the site's data has
      them. Returns {set, missing: [names our data lacks], left: [what the builder's format has no room for]}. */
  function builderSet(loadout, weaponClass, known, knownItem) {
    var set = { v: 1, weapon: [-1, 0, [], []], armour: [], cuffs: [] };
    var missing = [], left = [];
    function keep(items) {
      return idsOf(items).filter(function (id) {
        if (knownItem(id)) return true;
        var item = list(items).filter(function (i) { return i.id === id; })[0];
        missing.push(item.name || "Item " + id);
        return false;
      });
    }
    list(loadout && loadout.pieces).forEach(function (piece) {
      var weapon = piece.slot === "weapon";
      if (!weapon && ARMOUR.indexOf(piece.slot) === -1) return;
      var name = piece.name || SLOT_NAMES[piece.slot] + " " + piece.id;
      if ((weapon && weaponClass < 0) || !known(piece.slot, piece.id)) { missing.push(name); return; }
      var items = keep(list(piece.decorations).concat(list(piece.towerSigils)));
      if (items.length > BUILDER_DECOS) {
        left.push(count(items.length - BUILDER_DECOS, "sigil", "sigils") + " of " + name);
        items = items.slice(0, BUILDER_DECOS);
      }
      if (weapon) set.weapon = [weaponClass, piece.id, [], items];
      else set.armour.push([piece.slot, piece.id, piece.level || 1, items]);
      if (list(piece.sigils).length) left.push("the weapon's rolled sigils");
    });
    set.cuffs = keep(loadout && loadout.cuffs);
    return { set: set, missing: missing, left: left };
  }

  var pure = { CLASSES: CLASSES, gearText: gearText, gearState: gearState, hasLoadout: hasLoadout, unnamed: unnamed,
               beatenBy: beatenBy, builderSet: builderSet };
  if (typeof module !== "undefined" && module.exports) module.exports = pure;
  if (typeof document === "undefined") return;

  /* ---------- small DOM and network helpers ---------- */

  // Monster names: Current / Official (js/names.js) for quest and item names; gear and players' names stay as they are.
  var N = root.HvNames || { show: function (t) { return t; }, item: function (t) { return t; } };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function link(href, text, className) {
    var a = el("a", className, text);
    a.href = href;
    return a;
  }

  function button(text, onClick) {
    var b = el("button", "ghost-btn small", text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  /** The sign-in token while it is valid (the account page's), else "". */
  function token() {
    try {
      var value = localStorage.getItem(TOKEN_KEY) || "";
      var claims = JSON.parse(atob(value.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      return claims.exp && claims.exp * 1000 > Date.now() + 30000 ? value : "";
    } catch (e) {
      return "";
    }
  }

  function get(path) {
    return fetch(API + path).then(function (r) {
      if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
      return r.json();
    });
  }

  /** A staff call. A refusal rejects with the API's own message. */
  function staffCall(method, path, body) {
    var headers = { Authorization: "Bearer " + token() };
    if (body) headers["Content-Type"] = "application/json";
    return fetch(API + path, { method: method, headers: headers, cache: "no-store", body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (data) {
          if (r.ok) return data;
          throw new Error((data && data.message) || (r.status === 401 ? "Sign in again: your session has ended."
            : r.status === 403 ? "You may not use this tool." : "HTTP " + r.status));
        });
      });
  }

  var files = {};
  /** One of the site's own data files, fetched once; a failed load is asked again the next time. */
  function data(url) {
    if (!files[url]) {
      files[url] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).catch(function (error) { delete files[url]; throw error; });
    }
    return files[url];
  }

  /** The site's own quest names {id: name}; {} when they do not load (the API's name is used then). */
  function questNames() {
    return data("/data/search/quests.json").then(function (d) {
      var names = {};
      list(d.quests).forEach(function (q) { if (q[1]) names[q[0]] = q[1]; });
      return names;
    }).catch(function () { return {}; });
  }

  function questLink(row, names) {
    var name = names[row.questId] || row.quest;
    return link("/quest.html?id=" + encodeURIComponent(row.questId) + "#fastest-hunts" + (row.board === "party" ? "-party" : ""),
      name ? N.show(name) : "Quest " + row.questId, "qr-quest");
  }

  /** short: the day only, for the phone's narrow rows (the time is in its title). */
  function dateNode(value, short) {
    if (root.HvTime && value) return HvTime.node(value, short ? { year: "auto", time: false } : { year: "auto" });
    var d = new Date(value);
    return el("span", null, isNaN(d) ? "-" : short ? d.toLocaleDateString() : d.toLocaleString());
  }

  function classIcon(type, name) {
    var cls = CLASSES[type];
    if (type === null || type === undefined || !cls) return el("span", "qr-class");
    var img = el("img", "weapon-icon qr-class");
    img.src = "/assets/icons/1x/" + cls[1] + "-0.png";
    img.srcset = "/assets/icons/2x/" + cls[1] + "-0.png 2x";
    img.alt = img.title = name || cls[0];
    img.width = img.height = 20;
    return img;
  }

  /** Runs fn once, when the node comes near the screen (at once in a browser that cannot tell). */
  function whenNear(node, fn) {
    if (!root.IntersectionObserver) { fn(); return; }
    var seen = new IntersectionObserver(function (changes) {
      if (!changes.some(function (c) { return c.isIntersecting; })) return;
      seen.disconnect();
      fn();
    }, { rootMargin: "500px 0px" });
    seen.observe(node);
  }

  function messageRow(columns, text) {
    var tr = el("tr");
    var td = el("td", "empty-cell", text);
    td.colSpan = columns;
    tr.appendChild(td);
    return tr;
  }

  /** A table whose rows open: heads are [text, class]. The API sorts and pages, so the heads do not sort. */
  function table(heads) {
    var wrap = el("div", "table-wrap");
    var t = el("table", "data-table qr-table");
    t.setAttribute("data-nosort", "");
    var tr = el("tr");
    heads.forEach(function (h) { tr.appendChild(el("th", h[1] || null, h[0])); });
    t.appendChild(el("thead")).appendChild(tr);
    var body = t.appendChild(el("tbody"));
    wrap.appendChild(t);
    return { wrap: wrap, body: body, columns: heads.length };
  }

  function panel(title, key, id) {
    // open on a wide screen; on a phone it starts as one bar with the best time on it (js/folds.js keeps the choice)
    var box = el("details", "panel qr-panel");
    if (id) box.id = id;
    box.setAttribute("data-fold", key);
    box.setAttribute("data-names-keep", "");
    box.open = !(root.matchMedia && root.matchMedia("(max-width: 720px)").matches);
    var head = el("summary", "panel-head");
    head.appendChild(el("h2", null, title));
    var note = head.appendChild(el("span", "panel-note"));
    var line = head.appendChild(el("span", "qr-line"));
    box.appendChild(head);
    if (root.HvFolds) HvFolds.wire(box);
    return { box: box, note: note, line: line };
  }

  /* ---------- the cells of a run ---------- */

  function hunterLink(member) {
    return link("/hunters.html?id=" + encodeURIComponent(member.charId), member.name || "Unknown hunter", "qr-name");
  }

  /** Each hunter on a line: weapon icon, name, and (on a phone, where the Guild column is hidden) the guild. */
  function huntersCell(entry) {
    var td = el("td", "qr-hunters");
    list(entry.members).forEach(function (m) {
      var line = el("div", "qr-hunter");
      line.appendChild(classIcon(m.weaponType, m.weapon));
      var who = line.appendChild(el("span", "qr-who"));
      who.appendChild(hunterLink(m));
      if (m.guild) who.appendChild(el("span", "qr-narrow qr-sub", m.guild));
      td.appendChild(line);
    });
    if (unnamed(entry)) td.appendChild(moreNode(entry));
    return td;
  }

  function moreNode(entry) {
    var more = el("div", "qr-more", "+" + unnamed(entry));
    more.title = "Left early, or not shown publicly";
    return more;
  }

  function guildsCell(entry) {
    var td = el("td", "qr-wide");
    list(entry.members).forEach(function (m) { td.appendChild(el("div", "qr-guild", m.guild || "-")); });
    return td;
  }

  function timeCell(entry, withDate) {
    var td = el("td", "num qr-time");
    td.appendChild(el("strong", null, entry.time || "-"));
    if (entry.viewers === true) {
      var mark = el("span", "badge qr-viewer", "Viewer");
      mark.title = "Damage or i-frame viewer available";
      td.appendChild(mark);
    }
    if (withDate) td.appendChild(el("div", "qr-narrow qr-sub")).appendChild(dateNode(entry.date, true));
    return td;
  }

  function dateCell(entry) {
    var td = el("td", "qr-wide");
    td.appendChild(dateNode(entry.date));
    return td;
  }

  /* ---------- a row that opens ---------- */

  var drawers = 0;

  /** The last cell of a row: a Gear button that opens a row under it. load() gives the entry (or a promise of it);
      state: gearState() of an entry known already ("" and "none" get no button), or "open".
      extra(drawerBox): more to put in the drawer (the staff tools). */
  function opener(tr, columns, load, state, extra) {
    var td = tr.appendChild(el("td", "qr-gear"));
    if (state === "none" && !extra) { td.appendChild(el("span", "qr-sub", GEAR["not recorded"])); return tr; }
    if (!state && !extra) return tr;
    var drawer = null;
    var toggle = button(state === "open" ? "Gear" : "Run", function () {
      var open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      tr.classList.toggle("is-open", open);
      if (drawer) { drawer.hidden = !open; return; }
      drawer = el("tr", "qr-drawer");
      drawer.id = "qr-drawer-" + (++drawers);
      toggle.setAttribute("aria-controls", drawer.id);
      var cell = drawer.appendChild(el("td"));
      cell.colSpan = columns;
      cell.setAttribute("data-names-keep", "");
      cell.appendChild(el("p", "note-text", "Loading the gear…"));
      tr.parentNode.insertBefore(drawer, tr.nextSibling);
      Promise.all([Promise.resolve().then(load), root.HvGameIcons ? HvGameIcons.load() : null]).then(function (got) {
        clear(cell);
        gear(cell, got[0], got[1]);
        if (extra) extra(cell);
      }).catch(function (error) {
        clear(cell);
        cell.appendChild(el("p", "note-text", error && error.status === 404 ? "This run is not shown any more."
          : "The gear could not be loaded. Try again in a moment."));
        // closed and opened again, it asks again
        if (!error || error.status !== 404) toggle.addEventListener("click", function () {
          if (drawer) drawer.remove();
          drawer = null;
        }, { once: true });
      });
    });
    toggle.classList.add("qr-toggle");
    toggle.setAttribute("aria-expanded", "false");
    td.appendChild(toggle);
    // a tap anywhere on the row opens it too
    tr.classList.add("qr-opens");
    tr.addEventListener("click", function (event) {
      if (event.target.closest("a, button")) return;
      if (root.getSelection && String(root.getSelection())) return;
      toggle.click();
    });
    return tr;
  }

  /* ---------- the gear ---------- */

  function gear(box, entry, icons) {
    var members = list(entry && entry.members);
    var shown = members.filter(function (m) { return hasLoadout(m) || gearText(m); });
    if (entry.viewers === true) box.appendChild(el("p", "note-text", "Damage or i-frame viewer available on this run."));
    if (!shown.length) box.appendChild(el("p", "note-text", "There is no gear to show for this run."));
    var place = el("div", "qr-member");
    function show(member) {
      clear(place);
      if (hasLoadout(member)) loadout(place, member, icons);
      else place.appendChild(el("p", "note-text", gearText(member)));
    }
    // a party: one hunter at a time, so a phone does not scroll through four sets
    if (members.length > 1 && shown.length) {
      var chips = el("div", "chips");
      chips.setAttribute("role", "group");
      chips.setAttribute("aria-label", "Hunter");
      var first = shown.filter(hasLoadout)[0] || shown[0];
      shown.forEach(function (m) {
        var chip = el("button", "chip qr-chip");
        chip.type = "button";
        chip.appendChild(classIcon(m.weaponType, m.weapon));
        chip.appendChild(el("span", null, m.name || "Unknown hunter"));
        chip.setAttribute("aria-pressed", String(m === first));
        chip.addEventListener("click", function () {
          Array.prototype.forEach.call(chips.children, function (c) { c.setAttribute("aria-pressed", String(c === chip)); });
          show(m);
        });
        chips.appendChild(chip);
      });
      box.appendChild(chips);
      show(first);
    } else if (shown.length) show(shown[0]);
    box.appendChild(place);
    if (unnamed(entry)) {
      box.appendChild(el("p", "note-text", count(unnamed(entry), "more hunter", "more hunters") +
        " in this run left early or " + (unnamed(entry) === 1 ? "is" : "are") + " not shown publicly."));
    }
  }

  function equipmentHref(piece) {
    return "/equipment.html?slot=" + encodeURIComponent(piece.slot === "weapon" ? piece.kind : piece.slot) + "&id=" + encodeURIComponent(piece.id);
  }

  function itemNode(item) {
    var a = link("/item.html?id=" + encodeURIComponent(item.id), null, "qr-item");
    if (root.HvGameIcons) a.appendChild(HvGameIcons.itemIcon(item.id, "gi-small"));
    a.appendChild(el("span", null, item.name ? N.item(item.name) : "Item " + item.id));
    return a;
  }

  /** The class number of the weapon worn, by the site's own data, else by what the API says the class was. */
  function classOf(piece, member, icons) {
    var key = piece && icons && root.HvGameIcons ? HvGameIcons.equipmentLook(icons, piece).key || "" : "";
    for (var i = 0; i < CLASSES.length; i++) if (key.replace(/-\d+$/, "") === CLASSES[i][1]) return i;
    return CLASSES[member.weaponType] ? member.weaponType : -1;
  }

  /** The names of a slot's pieces by id, from the files the Set builder reads. */
  function pieceNames(slot, cls) {
    if (slot !== "weapon") {
      return data("/data/armor/" + slot + ".json").then(function (d) {
        var out = {};
        d.pieces.forEach(function (p) { out[p[0]] = p[1]; });
        return out;
      });
    }
    if (cls < 0) return Promise.resolve({});
    return data("/data/weapons/" + CLASSES[cls][2] + ".json").then(function (d) {
      var id = d.fields.indexOf("id"), name = d.fields.indexOf("name"), out = {};
      d.weapons.forEach(function (w) { out[w[id]] = w[name]; });
      return out;
    });
  }

  function loadout(box, member, icons) {
    var worn = member.loadout;
    var weapon = list(worn.pieces).filter(function (p) { return p.slot === "weapon"; })[0];
    var cls = classOf(weapon, member, icons);
    var facts = [];
    if (cls >= 0) facts.push(CLASSES[cls][0]);
    if (worn.style) facts.push(worn.style + " Style");
    if (facts.length) box.appendChild(el("p", "qr-style", facts.join(" · ")));

    var grid = box.appendChild(el("div", "detail-grid qr-pieces"));
    list(worn.pieces).forEach(function (piece) {
      var card = el("article", "detail-piece");
      var head = card.appendChild(el("div", "detail-piece-head"));
      if (root.HvGameIcons) head.appendChild(HvGameIcons.equipmentIcon(icons, piece, "gi-piece"));
      var text = head.appendChild(el("div", "detail-piece-text"));
      text.appendChild(el("span", "detail-slot", (SLOT_NAMES[piece.slot] || piece.slot) + (piece.level ? " · Level " + piece.level : "")));
      var name = text.appendChild(link(equipmentHref(piece), piece.name || SLOT_NAMES[piece.slot] + " " + piece.id, "detail-name"));
      if (!piece.name) {
        // the API has no name for it: the site's own data may
        pieceNames(piece.slot, cls).then(function (names) { if (names[piece.id]) name.textContent = names[piece.id]; }, function () {});
      }
      var items = list(piece.decorations).concat(list(piece.towerSigils));
      if (items.length) {
        var decos = card.appendChild(el("div", "qr-items"));
        items.forEach(function (i) { decos.appendChild(itemNode(i)); });
      }
      if (list(piece.sigils).length) card.appendChild(el("p", "detail-meta", count(piece.sigils.length, "rolled sigil", "rolled sigils")));
      if (piece.look) {
        var look = card.appendChild(el("p", "detail-meta", "Looks like "));
        look.appendChild(link(equipmentHref({ slot: piece.slot, kind: piece.kind, id: piece.look.id }), piece.look.name || "piece " + piece.look.id));
      }
      grid.appendChild(card);
    });
    if (list(worn.cuffs).length) {
      var cuffs = grid.appendChild(el("article", "detail-piece"));
      cuffs.appendChild(el("span", "detail-slot", worn.cuffs.length === 1 ? "Cuff" : "Cuffs"));
      var row = cuffs.appendChild(el("div", "qr-items"));
      worn.cuffs.forEach(function (c) { row.appendChild(itemNode(c)); });
    }
    var empty = ["weapon"].concat(ARMOUR).filter(function (slot) {
      return !worn.pieces.some(function (p) { return p.slot === slot; });
    });
    if (empty.length) box.appendChild(el("p", "note-text", "Nothing worn: " + empty.map(function (s) { return SLOT_NAMES[s].toLowerCase(); }).join(", ") + "."));
    if (root.ArmorCalc) builderButton(box, worn, cls);
  }

  /** "Open in the Set builder": first checks every piece against the data the builder reads (the same files, so they are
      in the cache when it opens). With something missing it says what, and only then offers the rest. */
  function builderButton(box, worn, cls) {
    var line = box.appendChild(el("div", "qr-builder"));
    var said = el("p", "note-text");
    said.setAttribute("role", "status");
    var open = button("Open in the Set builder", function () {
      open.disabled = true;
      said.textContent = "Loading the pieces…";
      var slots = list(worn.pieces).map(function (p) { return p.slot; });
      Promise.all([data("/data/armor/index.json")].concat(slots.map(function (s) { return pieceNames(s, cls); }))).then(function (got) {
        var items = {}, names = {};
        [got[0].decorations, got[0].sigils, got[0].armourSigils].forEach(function (rows) { list(rows).forEach(function (r) { items[r[0]] = true; }); });
        slots.forEach(function (s, i) { names[s] = got[i + 1]; });
        var made = builderSet(worn, cls, function (slot, id) { return names[slot] && names[slot][id] !== undefined; },
          function (id) { return !!items[id]; });
        var href = "/set-builder.html#s=" + ArmorCalc.encode(made.set);
        open.disabled = false;
        if (!made.missing.length && !made.left.length) {
          said.textContent = "";
          location.href = href;
          return;
        }
        said.textContent = (made.missing.length ? "Our data does not have " + made.missing.join(", ") + ". " : "") +
          (made.left.length ? "The Set builder has no place for " + made.left.join(", ") + ". " : "");
        said.appendChild(link(href, "Open it without " + (made.missing.length + made.left.length === 1 ? "that" : "those")));
      }).catch(function () {
        open.disabled = false;
        said.textContent = "The pieces could not be checked. Try again in a moment.";
      });
    });
    line.appendChild(open);
    line.appendChild(said);
  }

  /* ---------- staff: take a run off the boards, or put it back (permission "Custom quests: Change") ---------- */

  var NOT_STAFF = "hv.records.staff"; // sessionStorage: the token this session asked for and got a no
  var staffAsked = null;
  function mayHide() {
    var mine = token();
    if (!mine) return Promise.resolve(false);
    try { if (sessionStorage.getItem(NOT_STAFF) === mine.slice(-16)) return Promise.resolve(false); } catch (e) { /* private mode */ }
    if (!staffAsked) {
      staffAsked = staffCall("GET", "/api/admin/permissions/mine").then(function (m) {
        return !!m && (!!m.admin || list(m.tools && m.tools.quests).indexOf("act") !== -1);
      }, function () { return false; }).then(function (yes) {
        if (!yes) try { sessionStorage.setItem(NOT_STAFF, mine.slice(-16)); } catch (e) { /* asked again on the next page */ }
        return yes;
      });
    }
    return staffAsked;
  }

  function hiddenPath(run) { return "/api/admin/quest-records/" + encodeURIComponent(run) + "/hidden"; }

  /** The tools in a row's drawer. hidden: {run: reason} of the runs taken off on this page, so they can go back. */
  function staffTools(box, run, tr, hidden) {
    var form = box.appendChild(el("form", "qr-staff"));
    form.addEventListener("submit", function (event) { event.preventDefault(); });
    function drawStaff(error) {
      clear(form);
      var off = hidden[run] !== undefined;
      tr.classList.toggle("is-off", off);
      form.appendChild(el("strong", null, "Staff · run " + run));
      var said = el("span", "qr-staff-said" + (error ? " is-bad" : ""), error || (off ? "Off the board: " + hidden[run] + ". Players see it gone within a minute." : ""));
      said.setAttribute("role", "status");
      var act;
      if (off) {
        act = button("Put back", function () { send("DELETE"); });
      } else {
        var reason = el("input");
        reason.type = "text";
        reason.maxLength = 200;
        reason.placeholder = "Reason, for example: finished by the side goal";
        reason.setAttribute("aria-label", "Reason");
        form.appendChild(reason);
        act = button("Take off the board", function () {
          if (reason.value.trim()) send("PUT", reason.value.trim());
          else { said.textContent = "Give a reason."; reason.focus(); }
        });
        act.type = "submit";
      }
      form.appendChild(act);
      form.appendChild(said);
      function send(method, why) {
        act.disabled = true;
        staffCall(method, hiddenPath(run), why ? { reason: why } : undefined).then(function () {
          if (why) hidden[run] = why;
          else delete hidden[run];
          drawStaff();
        }, function (e) { drawStaff(e.message); });
      }
    }
    drawStaff();
  }

  /** A run taken off earlier is on no board any more, so staff put it back by its number (it is in the audit log). */
  function putBackLine() {
    var form = el("form", "qr-staff");
    form.appendChild(el("strong", null, "Staff · put a run back"));
    var number = form.appendChild(el("input"));
    number.type = "number";
    number.min = "1";
    number.required = true;
    number.placeholder = "Run number";
    number.setAttribute("aria-label", "Run number");
    var act = form.appendChild(el("button", "ghost-btn small", "Put back"));
    act.type = "submit";
    var said = form.appendChild(el("span", "qr-staff-said"));
    said.setAttribute("role", "status");
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      act.disabled = true;
      staffCall("DELETE", hiddenPath(number.value)).then(function (d) { return (d && d.message) || "The run is back."; },
        function (e) { return e.message; }).then(function (text) { act.disabled = false; said.textContent = text; });
    });
    return form;
  }

  /* ---------- the quest page: Fastest hunts ---------- */

  function boardPath(questId, board, weapon, page) {
    return "/api/public/quests/" + encodeURIComponent(questId) + "/records?board=" + board +
      (weapon === "" ? "" : "&weapon=" + weapon) + "&page=" + page + "&size=" + PAGE;
  }

  /** Draws a quest's board into `place` from the first answer. */
  function drawBoard(place, questId, first) {
    var state = { board: first.board === "party" ? "party" : "solo", weapon: "", page: 0, entries: [], answer: first, ticket: 0, staff: false };
    var hidden = {};
    var p = panel("Fastest hunts", "quest-records", "fastest-hunts");
    var totals = first.totals || {};
    p.note.textContent = (totals.solo || 0).toLocaleString("en-US") + " solo · " + (totals.party || 0).toLocaleString("en-US") + " party";
    var best = list(first.entries)[0];
    if (best) p.line.textContent = "Best " + BOARDS[state.board].toLowerCase() + " time: " + best.time;

    var tools = p.box.appendChild(el("div", "qr-tools"));
    var tabs = tools.appendChild(el("div", "chips"));
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "Board");
    Object.keys(BOARDS).forEach(function (key) {
      var chip = tabs.appendChild(el("button", "chip", BOARDS[key] + " (" + (totals[key] || 0).toLocaleString("en-US") + ")"));
      chip.type = "button";
      chip.setAttribute("data-board", key);
      chip.addEventListener("click", function () {
        if (state.board === key) return;
        state.board = key;
        state.weapon = "";
        restart();
      });
    });
    var filter = tools.appendChild(el("label", "qr-filter"));
    filter.appendChild(el("span", null, "Weapon"));
    var select = filter.appendChild(el("select"));
    select.addEventListener("change", function () { state.weapon = select.value; restart(); });

    if (first.sideGoal) p.box.appendChild(el("p", "note-text", "This quest can also be finished by a side goal, so a time can be of that."));
    var t = table([["#"], ["Hunter"], ["Guild", "qr-wide"], ["Time", "num"], ["Date", "qr-wide"], ["Gear"]]);
    p.box.appendChild(t.wrap);
    var foot = p.box.appendChild(el("div", "qr-foot"));
    var more = foot.appendChild(button("Show more", function () { ask(state.page + 1); }));
    var shown = foot.appendChild(el("span", "note-text"));
    shown.setAttribute("role", "status");
    var note = p.box.appendChild(el("p", "note-text qr-unknown",
      "Not known, because the game does not tell the server: Halk, transcend, food and other buffs, and NPC companions on a solo run. "));
    note.appendChild(link("/leaderboards.html#records", "Which runs count"));

    function row(entry) {
      var tr = el("tr");
      tr.id = "run-" + entry.run;
      tr.appendChild(el("td", entry.rank <= 3 ? "rank medal-" + entry.rank : "rank", String(entry.rank)));
      tr.appendChild(huntersCell(entry));
      tr.appendChild(guildsCell(entry));
      tr.appendChild(timeCell(entry, true));
      tr.appendChild(dateCell(entry));
      return opener(tr, t.columns, function () { return entry; }, gearState(entry),
        state.staff ? function (box) { staffTools(box, entry.run, tr, hidden); } : null);
    }

    function drawEntries(added) {
      var answer = state.answer;
      Array.prototype.forEach.call(tabs.children, function (c) {
        c.setAttribute("aria-pressed", String(c.getAttribute("data-board") === state.board));
      });
      var classes = list(answer.weapons).filter(function (n) { return CLASSES[n]; });
      filter.hidden = classes.length < 2 && state.weapon === "";
      clear(select);
      [["", "All weapons"]].concat(classes.map(function (n) { return [String(n), CLASSES[n][0]]; })).forEach(function (o) {
        var option = select.appendChild(el("option", null, o[1]));
        option.value = o[0];
      });
      select.value = state.weapon;
      if (!added) clear(t.body);
      (added || state.entries).forEach(function (e) { t.body.appendChild(row(e)); });
      if (!state.entries.length) {
        t.body.appendChild(messageRow(t.columns, state.weapon !== "" ? "Nobody has a time with this weapon yet."
          : state.board === "party" ? "No party has a time on this quest yet." : "Nobody has a time on this quest yet."));
      }
      // the gear column says nothing while the server keeps gear private
      t.wrap.classList.toggle("no-gear", !state.staff && !state.entries.some(gearState));
      more.hidden = (state.page + 1) * PAGE >= (answer.total || 0);
      more.disabled = false;
      shown.textContent = state.entries.length ? "Showing " + state.entries.length + " of " + count(answer.total, "entry", "entries") : "";
    }

    function restart() {
      state.entries = [];
      clear(t.body);
      t.body.appendChild(messageRow(t.columns, "Loading the board…"));
      more.hidden = true;
      shown.textContent = "";
      Array.prototype.forEach.call(tabs.children, function (c) {
        c.setAttribute("aria-pressed", String(c.getAttribute("data-board") === state.board));
      });
      ask(0);
    }

    function ask(page) {
      var ticket = ++state.ticket;
      more.disabled = true;
      if (page) shown.textContent = "Loading more…";
      get(boardPath(questId, state.board, state.weapon, page)).then(function (answer) {
        if (ticket !== state.ticket) return; // another board or weapon was picked meanwhile
        take(answer, page);
      }).catch(function () {
        if (ticket !== state.ticket) return;
        more.disabled = false;
        if (page) { shown.textContent = "The next times could not be loaded. Try again in a moment."; return; }
        clear(t.body);
        var tr = messageRow(t.columns, "The board could not be loaded. ");
        tr.firstChild.appendChild(button("Try again", restart));
        t.body.appendChild(tr);
      });
    }

    function take(answer, page) {
      // a new record while reading shifts the pages: a run that is already here is not listed twice
      var have = {};
      if (!page) state.entries = [];
      state.entries.forEach(function (e) { have[e.run] = true; });
      var added = list(answer.entries).filter(function (e) { return !have[e.run]; });
      state.entries = state.entries.concat(added);
      state.answer = answer;
      state.page = page;
      drawEntries(page ? added : null);
    }

    take(first, 0);
    place.appendChild(p.box);
    mayHide().then(function (yes) {
      if (!yes) return;
      state.staff = true;
      drawEntries();
      p.box.appendChild(putBackLine());
    });
    return p.box;
  }

  /** The first answer: the solo board, or the party board when asked for or when nobody has a solo time. Null when
      there is nothing to show. */
  function firstBoard(questId, party) {
    return get(boardPath(questId, party ? "party" : "solo", "", 0)).then(function (answer) {
      if (!answer || !answer.ranked) return null;
      var totals = answer.totals || {};
      var other = party ? "solo" : "party";
      if (!list(answer.entries).length && totals[other]) return get(boardPath(questId, other, "", 0));
      return answer;
    });
  }

  function askedFor() { return /^#fastest-hunts(-party)?$/.exec(location.hash); }

  /** opts.offered: the quest can be taken on our server, so an empty board is worth showing. */
  function quest(parent, questId, opts) {
    var place = parent.appendChild(el("div", "qr-place"));
    var asked = askedFor();
    function load() {
      firstBoard(questId, !!asked && !!asked[1]).then(function (answer) {
        if (!answer) return;
        if (!answer.total && !(opts && opts.offered)) return;
        var box = drawBoard(place, questId, answer);
        if (!asked) return;
        box.open = true;
        box.scrollIntoView();
      }).catch(function () { /* no records yet, or no answer: the page stays as it is */ });
    }
    if (asked) load();
    else whenNear(place, load);
  }

  /** The site's quest data has no custom quests. A published one has a board, so its page shows that. */
  function customQuest(main, questId) {
    firstBoard(questId, false).then(function (answer) {
      if (!answer) return;
      var name = answer.quest || "Quest " + questId;
      clear(main);
      var stand = document.getElementById("quest-head");
      if (stand) stand.hidden = true;
      document.title = name + " · Hunsterverse";
      if (root.HvCrumbs) HvCrumbs.item(name);
      var head = main.appendChild(el("header", "page-head"));
      head.setAttribute("data-names-keep", "");
      head.appendChild(el("h1", null, name));
      head.appendChild(el("p", "page-sub", "Custom quest · quest " + questId + ". Its board starts again when a changed version is published."));
      drawBoard(main, questId, answer).open = true;
    }).catch(function () { /* the page already says that the quest was not found */ });
  }

  /* ---------- the hunter page: Quest records ---------- */

  function hunter(parent, charId) {
    var place = parent.appendChild(el("div", "qr-place"));
    function path(page) { return "/api/public/quests/records/hunter/" + encodeURIComponent(charId) + "?page=" + page + "&size=" + PAGE; }
    whenNear(place, function () {
      Promise.all([get(path(0)), questNames()]).then(function (got) {
        if (got[0] && got[0].total) drawHunter(place, charId, path, got[0], got[1]);
      }).catch(function () { /* no records yet, or no answer: nothing to show */ });
    });
  }

  function drawHunter(place, charId, path, first, names) {
    var p = panel("Quest records", "hunter-records", "quest-records");
    p.note.textContent = count(first.first || 0, "first place", "first places") + " · " + count(first.total, "board", "boards");
    p.line.textContent = first.first ? "Holds the record on " + count(first.first, "board", "boards") : "Best place: #" + ((list(first.records)[0] || {}).entry || {}).rank;
    p.box.appendChild(el("p", "note-text", "The hunter's best run on each quest's solo and party board, best place first. A board where another character of the same account is faster is left out."));
    var t = table([["Quest"], ["Board", "qr-wide"], ["Place"], ["Time", "num"], ["Date", "qr-wide"], ["Gear"]]);
    p.box.appendChild(t.wrap);
    var nav = p.box.appendChild(el("nav"));
    var ticket = 0;
    var pager = HvPager.create(nav, { size: PAGE, noun: "boards", label: "Quest record pages", scrollTo: p.box, onChange: function (s) {
      var mine = ++ticket;
      clear(t.body);
      t.body.appendChild(messageRow(t.columns, "Loading the records…"));
      get(path(s.page)).then(function (answer) { if (mine === ticket) drawRecords(answer); }, function () {
        if (mine !== ticket) return;
        clear(t.body);
        t.body.appendChild(messageRow(t.columns, "These records could not be loaded. Try again in a moment."));
      });
    } });

    function drawRecords(answer) {
      clear(t.body);
      list(answer.records).forEach(function (r) {
        var tr = el("tr");
        var entry = r.entry || {};
        var self = list(entry.members).filter(function (m) { return String(m.charId) === String(charId); })[0] || {};
        var others = list(entry.members).filter(function (m) { return m !== self; });
        var cell = tr.appendChild(el("td", "qr-hunters"));
        cell.appendChild(questLink(r, names));
        var sub = cell.appendChild(el("div", "qr-narrow qr-sub"));
        sub.appendChild(classIcon(self.weaponType, self.weapon));
        sub.appendChild(document.createTextNode(BOARDS[r.board] || r.board));
        if (others.length || unnamed(entry)) {
          var party = cell.appendChild(el("div", "qr-sub", "with "));
          others.forEach(function (m, i) {
            if (i) party.appendChild(document.createTextNode(", "));
            party.appendChild(hunterLink(m));
          });
          if (unnamed(entry)) party.appendChild(document.createTextNode((others.length ? " and " : "") + count(unnamed(entry), "more", "more")));
        }
        var board = tr.appendChild(el("td", "qr-wide"));
        board.appendChild(classIcon(self.weaponType, self.weapon));
        board.appendChild(document.createTextNode(BOARDS[r.board] || r.board));
        tr.appendChild(el("td", entry.rank <= 3 ? "rank medal-" + entry.rank : "rank", entry.rank + " of " + r.of));
        tr.appendChild(timeCell(entry, true));
        tr.appendChild(dateCell(entry));
        t.body.appendChild(opener(tr, t.columns, function () { return entry; }, gearState(entry)));
      });
      t.wrap.classList.toggle("no-gear", !list(answer.records).some(function (r) { return gearState(r.entry); }));
      pager.total(answer.total);
    }
    drawRecords(first);
    place.appendChild(p.box);
  }

  /* ---------- the Leaderboards tab: a quest search and the newest records ---------- */

  function available() {
    return get("/api/public/quests/records/latest?limit=1").then(function (d) { return !!d && Array.isArray(d.records); },
      function () { return false; });
  }

  function latest(box) {
    clear(box);
    box.setAttribute("data-names-keep", "");
    questSearch(box);
    var t = table([["Quest"], ["Hunter", "qr-wide"], ["Time", "num"], ["Beat the old time by", "qr-wide"], ["Date", "qr-wide"], ["Gear"]]);
    box.appendChild(t.wrap);
    var nav = box.appendChild(el("nav"));
    var rows = [], names = {};
    var pager = HvPager.create(nav, { size: PAGE, sizes: [PAGE, 25, 50], noun: "records", label: "Newest record pages", scrollTo: t.wrap, onChange: drawLatest });

    // before: words in front of the difference, where no column head says what it is
    function beat(r, before) {
      if (!r.previous) return "First clear";
      var by = beatenBy(r.previousSeconds, r.entry.seconds);
      return by ? (before || "") + by + " (was " + r.previous + ")" : "The old time was " + r.previous;
    }

    function drawLatest() {
      clear(t.body);
      if (!rows.length) t.body.appendChild(messageRow(t.columns, "No records yet."));
      rows.slice(pager.start(), pager.end()).forEach(function (r) {
        var tr = el("tr");
        var cell = tr.appendChild(el("td", "qr-hunters"));
        cell.appendChild(questLink(r, names));
        cell.appendChild(el("div", "qr-sub", BOARDS[r.board] || r.board));
        // on a phone the hunters and "beat the old time by" stand under the quest
        var narrow = cell.appendChild(el("div", "qr-narrow"));
        var who = huntersCell(r.entry);
        while (who.firstChild) narrow.appendChild(who.firstChild);
        narrow.appendChild(el("div", "qr-sub", beat(r, "Faster by ")));
        var hunters = huntersCell(r.entry);
        hunters.classList.add("qr-wide");
        tr.appendChild(hunters);
        tr.appendChild(timeCell(r.entry, true));
        tr.appendChild(el("td", "qr-wide", beat(r)));
        tr.appendChild(dateCell(r.entry));
        t.body.appendChild(opener(tr, t.columns, function () { return r.entry; }, gearState(r.entry)));
      });
      t.wrap.classList.toggle("no-gear", !rows.some(function (r) { return gearState(r.entry); }));
    }

    t.body.appendChild(messageRow(t.columns, "Loading the newest records…"));
    Promise.all([get("/api/public/quests/records/latest?limit=" + LATEST), questNames()]).then(function (got) {
      rows = list(got[0].records).filter(function (r) { return r && r.entry; });
      names = got[1];
      pager.total(rows.length);
      drawLatest();
    }).catch(function () {
      clear(t.body);
      var tr = messageRow(t.columns, "The newest records could not be loaded. ");
      tr.firstChild.appendChild(button("Try again", function () { latest(box); }));
      t.body.appendChild(tr);
    });
  }

  /** A search box over the quests (js/search.js has the index); a result opens the quest page at its board. */
  function questSearch(box) {
    var wrap = box.appendChild(el("div", "qr-search"));
    var label = wrap.appendChild(el("label", "search"));
    label.appendChild(el("span", "search-label", "Find a quest's board"));
    var input = label.appendChild(el("input"));
    input.type = "search";
    input.autocomplete = "off";
    input.placeholder = "Quest, monster or quest id";
    var results = wrap.appendChild(el("ul", "qr-results"));
    results.hidden = true;
    input.addEventListener("input", function () {
      var query = input.value.trim();
      if (!root.HvSearch || query.length < 2) { results.hidden = true; return; }
      var asked = HvSearch.load("quests");
      if (root.HvLoading) HvLoading.search(input, asked);
      asked.then(function (ok) {
        if (query !== input.value.trim()) return;
        clear(results);
        results.hidden = false;
        var hits = ok ? HvSearch.find("quests", query, 8) : { rows: [], total: 0 };
        hits.rows.forEach(function (hit) {
          var a = results.appendChild(el("li")).appendChild(link(hit.href + "#fastest-hunts", hit.title));
          a.appendChild(el("span", "qr-sub", hit.sub));
        });
        // custom quests are not in the index, but their number works
        if (!hits.rows.length && /^\d+$/.test(query)) {
          results.appendChild(el("li")).appendChild(link("/quest.html?id=" + query + "#fastest-hunts", "Quest " + query));
        } else if (!hits.rows.length) {
          results.appendChild(el("li", "qr-none", ok ? "No quest matches that." : "The quest list could not be loaded. Try again in a moment."));
        } else if (hits.total > hits.rows.length) {
          results.appendChild(el("li", "qr-none", (hits.total - hits.rows.length).toLocaleString("en-US") + " more: type a little more of the name."));
        }
      });
    });
    input.addEventListener("keydown", function (event) {
      var first = results.hidden ? null : results.querySelector("a");
      if (event.key === "Enter" && first) location.href = first.href;
      if (event.key === "Escape") results.hidden = true;
    });
  }

  /** One run by its number (the Speedrun Cup's rows). */
  function run(number) {
    return get("/api/public/quests/records/run/" + encodeURIComponent(number)).then(function (d) { return d.entry; });
  }

  pure.quest = quest;
  pure.customQuest = customQuest;
  pure.hunter = hunter;
  pure.available = available;
  pure.latest = latest;
  pure.run = run;
  pure.opener = function (tr, columns, load) { return opener(tr, columns, load, "open"); };
  root.HvQuestRecords = pure;
})(typeof window !== "undefined" ? window : this);
