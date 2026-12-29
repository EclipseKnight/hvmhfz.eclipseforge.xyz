/* "Game options" on the account page's Game setup tab (loads when the tab first opens, js/subtabs.js): the client patch's
   options this account keeps, from GET /api/account/qol. The game reads them at the next login.

   Groups: the tabs of the game's own panel (Ctrl+F10), same names and order (hvmhfz_re mods/hvmods/mod_settings.c, v1.52):
   Combat, Meter, Chat, Guide & Bounties, Quest tools, Keys, Controls, Look, Data; then "More" (an option the API lists and
   this file does not know) and "Being tested: pre-release only", both hidden while empty. The group names and their panels are
   in account.html as inner tabs of js/subtabs.js: a link to each (#game-options-<group>), keyboard, the last one remembered.
   Beside each name stands a word for what is on. A group without anything from the API stays and names what the game's
   panel has there (GROUPS); below the others one line names what only the game has.

   A row (item()): name, control, one short line of help, longer text behind "?", and what a save did. A feature's
   options stand under its switch and only while it is on (a line says how many there are); its key is under Keys, with a
   link both ways.

   Where the rows come from:
   - "features": one switch each, PUT /api/account/qol {id: true|false}. GROUP_OF puts it in a group, SHORT has its short line
     (else the first sentence of the API's description); the description, the patch it needs and "Shows information the game
     normally hides" are behind the "?".
   - "damageNumbers", "damageMeter", "chatBubbles", "guide", "viewer": the options under a switch (SUB_OPTIONS and CHAT, GUIDE,
     VIEWER), PUT .../damage-numbers, /damage-meter, /chat, /guide with only the changed key, .../viewer with all six.
   - "textPreset", "previewYellow", "widerMenus" (under Look): PUT .../text {preset | previewYellow | widerMenus}, only the changed
     one. A PC takes them from the account at login too (hvmhfz_re mods/hvmods/mod_settings.c pc_apply), so everybody has them.
     They wait for "widerMenus": the API sent the other two long before the page had rows for them.
   - "sharpness" PUT .../sharpness {hitsLeft}; "controller" .../controller {buttons}; "panel" .../panel {openKey} (under
     Keys) or {controllerCombo} (under Controls); "telemetry" .../telemetry {send}; "rebind" .../rebind, always all three rows
     (a PS3 player's change of a pad button leaves "key" out: the PC's keys stay as they are stored).
   - "keys": PUT .../keys, always all five settings. "Retire on death" and its carts (under Quick retire) save at once with the
     stored keys. The keys themselves wait for "Save keys": swapping two of them has a step in between that must not be stored.
   Everything a smaller answer (an older API) does not send is not there.

   Saves go one after the other (save()), so two quick changes never overtake each other; after the last one the rows are drawn
   again from the answer. The result stands at the option that was changed, and in #qol-note for screen readers.

   Pre-release: a feature marked "preReleaseOnly" stands in the last group with its options; the keys go there when every
   feature they belong to is one. With a "lockedMessage" (the account is on Stable) its controls are greyed out and the message
   is shown. The card reloads when the Client patch box fires "hvmhfz:patch-channel".
   The guide window's "show" has no such mark in the answer: its field says "minPatch", and the page compares that with
   "stablePatch" and "channel" (drawGuide()).

   PlayStation 3: only while the answer has "ps3" with "player" true (a PS3 character or a linked PlayStation).
   - Marks: "PS3" on what works there too, "PC only" on an option under it that does not, "PS3 only" on a row of PS3_ROWS.
     What works is PS3_WORKS and the fields' newOnPs3 and ps3Note, from hvmhfz_re docs/ps3-patching.md sections 26, 30, 31, 34,
     39.1, 40.1, 40.9, 42 and 43: change them only with a new PS3 part.
   - "ps3.buttons" in the answer means the PS3 update of parts 495 and 503 is out (ps3New()): only then do its options and
     texts show. Without it the page says what the PS3 did before.
   - "Works on my PS3" (#qol-ps3-only) leaves only the marked rows; remembered on this device, and on by itself from
     #game-options-ps3.
   - To add a PS3 option: one line in PS3_ROWS. It is sent as {id: value} to PUT .../ps3 and shows only while the answer has it. */
(function () {
  "use strict";
  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";
  var PS3_KEY = "hv.qol.ps3";

  var byNode = function (id) { return document.getElementById(id); };
  var groupsBox = byNode("qol-groups");
  var note = byNode("qol-note");
  var alertNode = byNode("qol-alert");
  var wait = byNode("qol-wait");
  var ps3Box = byNode("qol-ps3");
  var ps3Only = byNode("qol-ps3-only");
  // two boxes that stay in the page, for the links #game-options-viewer and #qol-keys
  var viewerHost = byNode("qol-viewer");
  var keysHost = byNode("qol-keys");
  if (!groupsBox) return;
  var tabList = groupsBox.querySelector('[role="tablist"]');

  var lastData = null;   // the last answer
  var byId = {};         // its features, by id
  var results = {};      // what the last saves did, by control id: { text, bad }
  var openHelp = {};     // the "?" texts that are open, by control id
  var tally = {};        // while drawing: per group { rows, on, switches, word, tested }

  /* ---- The groups ---- */
  // game: what only the game's panel has; whole: all that is there, for a group the website has nothing in; link: the guide's part.
  var GROUPS = {
    combat: { game: "Damage font", whole: "damage numbers, the iframe viewer, sharpness hits left" },
    meter: { game: "Small monsters, Show quest summary", whole: "the damage meter and its monster lines" },
    chat: { game: "", whole: "chat bubbles" },
    guide: { game: "Hide until the next step, Bounty popups and their sounds, Bounty size", whole: "the guide window, bounty popups and their sounds, Bounty size", link: "bounty-size" },
    quest: { game: "Free camera and its keys", whole: "quick retire, skipping the wait, remote talk, box swap, the free camera", link: "free-camera" },
    keys: { game: "Bounty menu key and button", whole: "the keys for the panel, the bounty menu, quick retire, skipping the wait and remote talk" },
    controls: { game: "World-style mouse (Mouse look, sensitivity, buttons)", whole: "button pictures, moving Select, L3 and R3, World-style mouse" },
    look: { game: "Language, Monster names, Game text, fonts, Menu style, Panel size, Move overlays", whole: "language, monster names, game text, true raw and element, fonts, menu style, moving the overlays",
      withText: "Language, Monster names, Smithy shows every piece, fonts, Menu style, Panel size, Move overlays" },   // once the page has the Game text rows
    data: { game: "Discord status", whole: "crash and usage data, Discord status" },
    more: { game: "", whole: "" },
    pre: { game: "", whole: "" }
  };
  // In the game's order; an id that is not here goes under "More".
  var GROUP_OF = { damageNumbers: "combat", iframeViewer: "combat", sharpnessHitsLeft: "combat", damageMeter: "meter",
    quickRetire: "quest", skipCompleteWait: "quest", quickTalk: "quest", boxSwap: "quest", trueRaw: "look", trueElement: "look" };
  var ORDER = Object.keys(GROUP_OF);
  var SHORT = {
    damageNumbers: "Your hits' damage over the monster. Off in Cup and VS quests.",
    iframeViewer: "Bars for your invulnerable frames and hitstop. Off in Cup and VS quests.",
    sharpnessHitsLeft: "Hits before the colour drops, next to the gauge. Off in Cup and VS quests.",
    damageMeter: "Each hunter's damage, share and DPS per monster. Off in Cup and VS quests.",
    quickRetire: "Leave a quest at once with your retire key.",
    skipCompleteWait: "Go to the results at once after a clear.",
    quickTalk: "Talk to remembered NPCs from anywhere in town.",
    boxSwap: "Outside quests the small item box opens the smithy box.",
    trueRaw: "Weapon attack without the class multiplier.",
    trueElement: "Element and status without the added 0."
  };

  function body(group) { return byNode("game-options-" + group).querySelector(".qol-body"); }
  function tabOf(group) { return byNode("qol-tab-" + group); }

  function token() {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function link(text, href) {
    var a = el("a", "", text);
    a.href = href;
    return a;
  }

  // A link to another row of this card: js/subtabs.js opens its group and scrolls; the control gets the focus.
  function rowLink(text, id) {
    var a = link(text, "#" + id);
    a.addEventListener("click", function () {
      setTimeout(function () { var n = byNode(id); if (n) n.focus({ preventScroll: true }); }, 60);
    });
    return a;
  }

  // A line of text and links: strings and nodes.
  function line(parts, className) {
    var p = el("p", "note-text" + (className ? " " + className : ""));
    [].concat(parts).forEach(function (part) { p.appendChild(typeof part === "string" ? document.createTextNode(part) : part); });
    return p;
  }

  function isObject(v) { return !!v && typeof v === "object"; }

  function pick(list, value, fallback) {
    for (var i = 0; i < list.length; i++) if (list[i][0] === value) return value;
    return fallback;
  }

  var VIEWER_EVENT_RULE = "Turned off by itself in Speedrun Cup and VS Bracket quests. A cup time or VS result made while a viewer was showing does not count.";

  function lockOf(id) { return byId[id] && byId[id].lockedMessage ? byId[id].lockedMessage : ""; }

  /* ---- What works on a PS3 too ---- */
  // By option id: the part of the answer it came to the PS3 with ("" = any), what is different there, and the same since the
  // update that came with "ps3.buttons" (left out: no change).
  var PS3_WORKS = {
    trueRaw: ["", ""],
    trueElement: ["", ""],
    boxSwap: ["", ""],
    quickRetire: ["", "On the PS3: L3 + Select, while a retire key is set under Keys. By itself only when you cart, not at zero health.",
      "On the PS3: L3 + Select, while a retire key is set under Keys. By itself when you cart or at zero health, as you choose below."],
    skipCompleteWait: ["", "On the PS3: always, or with R3 + Select when a skip-wait key is set under Keys.",
      "On the PS3 it skips by itself. If you set a skip-wait key under Keys, press R3 + Select instead; if you choose a skip button below, press that."],
    quickTalk: ["", "On the PS3: R3 + D-pad down remembers the NPC or object you target (one, until you close the game), R3 + D-pad up talks to it."],
    damageNumbers: ["", "On the PS3 the size Extra small shows as Small.", ""],
    iframeViewer: ["meter", ""],
    damageMeter: ["meter", ""],
    sharpnessHitsLeft: ["meter", ""],
    chatBubbles: ["", ""],
    guide: ["bounty", ""]
  };

  // The answer's "ps3" for a PS3 player, else null.
  function ps3() {
    var p = lastData && lastData.ps3;
    return p && p.player === true && (p.bounty || p.meter || p.camera || p.buttons) ? p : null;
  }

  // A PS3 player whose PS3 has the update of parts 495 and 503.
  function ps3New() { return !!(ps3() && ps3().buttons); }

  function ps3Text(id) { var w = PS3_WORKS[id]; return ps3New() && w[2] !== undefined ? w[2] : w[1]; }

  function onPs3(id) {
    var works = PS3_WORKS[id];
    return !!(works && ps3() && (!works[0] || ps3()[works[0]]));
  }

  // "Works on my PS3" is on: only rows that do.
  function onlyPs3() { return !!(ps3() && ps3Only.checked); }

  function mark(node, kind) {
    node.appendChild(document.createTextNode(" "));
    node.appendChild(el("span", "qol-mark" + (kind === "PC only" ? " is-pc" : kind === "PS3 only" ? " is-ps3" : ""), kind));
  }

  /* ---- Saving ---- */
  var queue = [];
  var running = false;

  function announce(text) { note.textContent = text || ""; }

  function result(id, text, bad) {
    results[id] = { text: text, bad: !!bad };
    Array.prototype.forEach.call(groupsBox.querySelectorAll(".qol-status"), function (n) {
      if (n.getAttribute("data-for") === id) showResult(n, results[id]);
    });
  }

  function showResult(node, r) {
    node.textContent = r ? r.text : "";
    node.classList.toggle("is-bad", !!(r && r.bad));
  }

  /* job: { path, input: the changed control (greyed out until the answer), id: where the result stands (input.id),
     body: the PUT's body, or a function that makes it from the last answer when its turn comes, said: the words for a screen
     reader, failed: the start of the error, when: from when it counts, done: runs once it is stored } */
  function save(job) {
    job.id = job.id || job.input.id;
    job.focus = document.activeElement === job.input;
    if (!running && !queue.length) results = {};
    Array.prototype.forEach.call(groupsBox.querySelectorAll(".qol-status"), function (n) { showResult(n, results[n.getAttribute("data-for")]); });
    job.input.disabled = true;
    result(job.id, "Saving…");
    announce("Saving.");
    queue.push(job);
    if (!running) next();
  }

  function next() {
    var job = queue.shift();
    running = true;
    fetch(API + "/api/account/qol" + job.path, {
      method: "PUT",
      headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" },
      body: JSON.stringify(typeof job.body === "function" ? job.body(lastData) : job.body)
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        if (!r.ok || !isObject(data)) {
          var err = new Error("HTTP " + r.status);
          err.serverMessage = data && (data.message || data.error);
          throw err;
        }
        return data;
      });
    }).then(function (data) {
      lastData = data;
      if (job.done) job.done();
      result(job.id, "Saved, from your next login" + (job.when || ""));
      announce(job.said);
    }, function (e) {
      var text = e.serverMessage ? (job.failed ? job.failed + ": " : "") + e.serverMessage : (job.failed || "Could not save") + ". Try again in a moment.";
      result(job.id, text, true);
      announce(text);
    }).then(function () {
      running = false;
      if (queue.length) { next(); return; }
      render(lastData);
      var control = job.focus && byNode(job.id);
      if (control && (!document.activeElement || document.activeElement === document.body)) control.focus({ preventScroll: true });
    });
  }

  // The words of a save of one option: "Chat bubbles options saved. ..."
  function saveOption(name, job) {
    job.said = name + " options saved. They take effect from your next login to the game.";
    job.failed = "Could not save the " + (name === "PlayStation 3" ? name : name.toLowerCase()) + " options";
    save(job);
  }

  /* ---- One row ---- */
  /* o: { id: of the control, name, control: the node, check: the control is a checkbox (it stands before the name), marks: [..],
     help: the short line (text, or a list of texts and links), more: [longer texts, behind "?"], locked: message, sub: node } */
  function item(o) {
    var row = el("div", "qol-item" + (o.check ? " is-check" : ""));
    row.id = "qol-row-" + (o.row || o.id);
    var top = el("div", "qol-line");
    var label = el(o.plain ? "span" : "label", "qol-label");
    if (!o.plain) label.htmlFor = o.id;
    if (o.check) label.appendChild(o.control);
    var name = el("span", "qol-name", o.name);
    name.id = o.id + "-name";
    (o.marks || []).forEach(function (m) { if (m) mark(name, m); });
    label.appendChild(name);
    top.appendChild(label);
    if (!o.check) top.appendChild(o.control);
    var more = (o.more || []).filter(Boolean);
    var moreBox = null;
    if (more.length) {
      moreBox = el("div", "qol-more");
      moreBox.id = o.id + "-more";
      moreBox.hidden = !openHelp[o.id];
      more.forEach(function (m) { moreBox.appendChild(typeof m === "string" ? el("p", "note-text", m) : m); });
      var tip = el("button", "help-tip qol-tip", "?");
      tip.type = "button";
      tip.setAttribute("aria-label", "More about " + o.name);
      tip.setAttribute("aria-expanded", String(!moreBox.hidden));
      tip.setAttribute("aria-controls", moreBox.id);
      tip.addEventListener("click", function () {
        moreBox.hidden = !moreBox.hidden;
        openHelp[o.id] = !moreBox.hidden;
        tip.setAttribute("aria-expanded", String(!moreBox.hidden));
      });
      top.appendChild(tip);
    }
    row.appendChild(top);
    var help = line(o.help || [], "qol-desc" + (o.help && o.help.length ? "" : " is-bare"));
    var status = el("span", "qol-status");
    status.setAttribute("data-for", o.id);
    showResult(status, results[o.id]);
    help.appendChild(status);
    row.appendChild(help);
    if (moreBox) row.appendChild(moreBox);
    (o.lines || []).forEach(function (n) { if (n) row.appendChild(n); });
    if (o.locked) {
      row.classList.add("is-locked");
      row.appendChild(el("p", "note-text qol-locked", o.locked));
    }
    if (o.sub) row.appendChild(o.sub);
    return row;
  }

  function checkbox(id, checked, disabled, onChange) {
    var box = el("input");
    box.type = "checkbox";
    box.setAttribute("role", "switch");
    box.id = id;
    box.checked = checked;
    box.disabled = !!disabled;
    box.addEventListener("change", function () { onChange(box); });
    return box;
  }

  function select(id, options, value, disabled, onChange) {
    var node = el("select");
    node.id = id;
    options.forEach(function (o) {
      var opt = el("option", "", o[1]);
      opt.value = o[0];
      node.appendChild(opt);
    });
    if (options.some(function (o) { return o[1].length > 18; })) node.className = "is-wide";
    node.value = value;
    node.disabled = !!disabled;
    node.addEventListener("change", function () { onChange(node); });
    return node;
  }

  /* ---- The options under a switch ---- */
  /* A field: { id, type "check" | "select", label, hint: the short line, more: longer help, options, fallback, num: sent as a
     number, def: on when the answer does not say (check), optional: not shown when the answer has no such key, under: only
     while that other field is on, newOnPs3: works there only with ps3New(), ps3Note: what is different there then } */
  var OVERLAY_SIZES = [["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["huge", "Huge"]];
  // The damage numbers also have Extra small (stored as Small plus users.qol_extra bit 26; hvmods.dll 28).
  var NUMBER_SIZES = [["extraSmall", "Extra small"]].concat(OVERLAY_SIZES);
  var VIEWER = { key: "viewer", path: "/viewer", prefix: "qol-viewer-", name: "Viewer", fields: [
    { id: "iframeBar", type: "check", def: true, label: "Iframe bar", hint: "The bar of invulnerable frames." },
    { id: "iframeCount", type: "check", def: true, label: "Iframe count", hint: "The count next to the bar." },
    { id: "hitstopBar", type: "check", def: true, label: "Hitstop bar", hint: "How long a hit freezes you." },
    { id: "hitIndicator", type: "check", def: true, label: "Hit indicator", hint: "A red flash when a hit lands on you." },
    { id: "position", type: "select", label: "Position", options: [["top", "Top"], ["center", "Centre"], ["bottom", "Bottom"], ["left", "Left"]], fallback: "top" },
    { id: "size", type: "select", label: "Size", options: OVERLAY_SIZES, fallback: "normal" }
  ] };
  var SUB_OPTIONS = {
    iframeViewer: VIEWER,
    damageNumbers: { key: "damageNumbers", path: "/damage-numbers", prefix: "qol-dn-", name: "Damage numbers", fields: [
      { id: "othersHits", type: "check", label: "Other players' hits", hint: "Also shows the other hunters' hits, in grey." },
      { id: "size", type: "select", label: "Size", options: NUMBER_SIZES, fallback: "normal", hint: "Extra small needs the newest game patch; an older one shows Small." },
      { id: "multiHit", type: "select", newOnPs3: true, label: "Multi-hit numbers", options: [["spread", "Spread"], ["combine", "Combine"]], fallback: "spread", hint: "Every hit its own number, or rapid hits added up.",
        more: "Spread shows every hit as its own number; Combine adds up rapid hits on one spot." },
      { id: "weakSpotStar", type: "check", newOnPs3: true, label: "Weak-spot star", optional: true, hint: "A small gold star above the number when you hit a weak spot (45 or more)." },
      { id: "elementsApart", type: "check", newOnPs3: true, label: "Raw and element apart", optional: true, hint: "Two numbers: raw, and each element with its icon.",
        more: "Split each hit into its raw part and each element part, with the element's icon (one number when off)." },
      { id: "showMoveId", type: "check", newOnPs3: true, label: "Show move id", hint: "The move's id next to your hits, for testing move names.",
        more: "Shows which move hit (its attack record id, weapon and style) next to each of your damage numbers, and writes every hit to hvmods.log in the game folder so you can send us the list. For testing move names.",
        ps3Note: "On the PS3 it only shows on screen; no list is written." }
    ] },
    damageMeter: { key: "damageMeter", path: "/damage-meter", prefix: "qol-dm-", name: "Damage meter", fields: [
      { id: "corner", type: "select", label: "Corner", options: [["topRight", "Top right"], ["topLeft", "Top left"], ["bottomRight", "Bottom right"], ["bottomLeft", "Bottom left"]], fallback: "topRight" },
      { id: "size", type: "select", label: "Size", options: OVERLAY_SIZES, fallback: "normal" },
      { id: "showHealth", type: "check", label: "Show monster health", hint: "Each monster's health: a bar and the number.",
        more: "Shows a health bar with the number for each monster. Off in Speedrun Cup and VS quests." },
      { id: "effectiveHp", type: "check", under: "showHealth", label: "Health as effective HP", hint: "How much raw damage is left.",
        more: "Shows the health bar's numbers divided by the monster's defence rate: how much raw damage is left. Needs \"Show monster health\"." },
      { id: "statusBuildUp", type: "check", label: "Show status build-up", hint: "Sleep, paralysis, stun, poison and blast on each monster.",
        more: "Shows sleep, paralysis, stun, poison and blast on each monster: build-up now / needed, or ACTIVE. Only statuses with build-up show." },
      { id: "dpsGraph", type: "check", label: "DPS graph", hint: "Team and own damage per second, last 2 minutes.",
        more: "Shows the team's and your damage per second over the last 2 minutes, under the meter." },
      { id: "timeToKill", type: "check", label: "Time to kill estimate", hint: "\"kill in ~m:ss\" for each monster.",
        more: "Shows each monster's remaining health over its health loss rate since its first hit: \"kill in ~m:ss\"." }
    ] }
  };
  // "Chat bubbles" (users.qol_extra); numbers are sent as numbers.
  var CHAT = { key: "chatBubbles", path: "/chat", prefix: "qol-cb-", name: "Chat bubbles", fields: [
    { id: "types", type: "select", label: "Chat types", options: [["localParty", "Local and party"], ["localOnly", "Local only"], ["allButWhispers", "All but whispers"]], fallback: "localParty", hint: "Which chat shows in bubbles. Never whispers." },
    { id: "size", type: "select", label: "Text size", options: [["normal", "Medium"], ["small", "Small"], ["large", "Large"], ["huge", "Extra large"]], fallback: "normal", hint: "Size of the bubbles' text; the bubble follows it." },
    { id: "seconds", type: "select", num: true, label: "Bubble time", options: [[6, "6 s"], [4, "4 s"], [10, "10 s"], [15, "15 s"]], fallback: 6, hint: "How long each line stays." },
    { id: "ownLines", type: "check", label: "Your own lines", hint: "A bubble over your own hunter too." },
    { id: "linesPerHunter", type: "select", num: true, label: "Lines per hunter", options: [[3, "3"], [1, "1"], [2, "2"], [4, "4"]], fallback: 3, hint: "How many lines stand over one hunter." },
    { id: "style", type: "select", newOnPs3: true, label: "Chat style", options: [["outlined", "Outlined text"], ["boxes", "Boxes"], ["rasta", "Rasta"]], fallback: "outlined", hint: "Outlined text over the head, each line in a box, or Rasta style." }
  ] };
  // The in-game guide window (users.qol_guide).
  var GUIDE = { key: "guide", path: "/guide", prefix: "qol-guide-", name: "Guide window", fields: [
    { id: "mode", type: "select", label: "Guide window", options: [["auto", "Auto"], ["on", "On"], ["off", "Off"]], fallback: "auto",
      hint: "Your next step in a small window in town. Auto: while you are new (before G Rank, or a new character)." },
    { id: "size", type: "select", label: "Guide size", options: [["normal", "Normal"], ["small", "Small"], ["large", "Large"]], fallback: "normal", hint: "Size of the guide window." },
    // hvmhfz_re docs/guide-overlay.md, part 538: 20 s of the full window or 8 s of it, counted only while it is on the screen
    { id: "show", type: "select", label: "Show", alone: "Guide window: Show", minPatch: "1.53-pre2", options: [["always", "Always"], ["brief", "A few seconds"]], fallback: "always",
      hint: "A few seconds: when you arrive in town and on a new step, then it fades away.",
      more: "Always: the full window for 20 seconds, then one small line that stays. A few seconds: the full window for 8 seconds, then nothing until you arrive in town again or get a new step." }
  ] };

  // The game's letters and menus (users.qol_extra), with the words of the game's panel.
  var TEXT = { key: "text", path: "/text", prefix: "qol-text-", name: "Game text", fields: [
    { id: "preset", type: "select", label: "Game text", options: [["game", "Default game"], ["fixed", "Fixed"], ["compact", "Compact"]], fallback: "game", hint: "Fixed and Compact have narrower letters, so long names fit.",
      more: "Default game: the game's own wide letters; long names may be cut off. Fixed: normal-width English and smaller text in lists. Compact: smaller still, for the longest names. On a PC some text changes only after you restart the game." },
    { id: "widerMenus", type: "check", def: true, label: "Wider menus", hint: "Wider counter menus and quest lists, for English titles. Works with any Game text." },
    { id: "previewYellow", type: "check", label: "Preview crafts in yellow", hint: "The game's yellow for pieces the smithy only previews.",
      more: "The game shows pieces you can only preview in yellow. On our server that is nearly every row at the smithy, so they have the plain colour unless you turn this on." }
  ] };

  function valueOf(o, values) {
    var v = values[o.id];
    if (o.type === "check") return o.def ? v !== false : v === true;
    return pick(o.options, v, o.fallback);
  }

  function fieldRow(sub, o, values, opts) {
    opts = opts || {};
    function change(input) {
      var value = o.type === "check" ? input.checked : o.num ? Number(input.value) : input.value;
      saveOption(sub.name, { path: sub.path, input: input, when: opts.when, body: function (data) {
        var out = {};
        // the viewer's six go together, the others alone
        if (sub === VIEWER) VIEWER.fields.forEach(function (f) { out[f.id] = valueOf(f, data.viewer || {}); });
        out[o.id] = value;
        return out;
      } });
    }
    var id = sub.prefix + o.id;
    var value = valueOf(o, values);
    return item({ id: id, name: opts.name || o.label, check: o.type === "check", help: o.hint, more: [o.more, o.minPatch && patchLine(o.minPatch)], locked: opts.message,
      marks: [opts.mark || (o.newOnPs3 && ps3() && !ps3New() && "PC only")],
      lines: [o.ps3Note && ps3New() ? el("p", "note-text qol-on-ps3", o.ps3Note) : null],
      control: o.type === "check" ? checkbox(id, value, opts.locked, change) : select(id, o.options, value, opts.locked, change) });
  }

  function fieldRows(box, sub, values, opts) {
    sub.fields.forEach(function (o) {
      if (o.optional && values[o.id] === undefined) return;   // an older API without this option
      if (o.newOnPs3 && onlyPs3() && !ps3New()) return;
      var parent = o.under && sub.fields.filter(function (f) { return f.id === o.under; })[0];
      if (parent && !valueOf(parent, values)) return;
      box.appendChild(fieldRow(sub, o, values, opts));
    });
  }

  // The options' box under a switch: while it is off, only how many there are.
  function under(box, on) {
    var n = box.children.length;
    if (!n) return null;
    return on ? box : el("p", "note-text qol-folded", "Turn it on for " + n + " more option" + (n > 1 ? "s" : "") + ".");
  }

  /* ---- PlayStation 3 only: what a PC keeps in the game's own panel, with that panel's words ---- */
  function sounds(first, last) {
    return [["default", "Default: " + first], ["notice", "Notice (0x30)"], ["message", "Message (0x31)"], ["rank", "Rank (0x72)"], ["rank2", "Rank 2 (0x73)"],
      ["0x36", "0x36"], ["0x5d", "0x5d"], ["0x9b", "0x9b"], ["0x4e", "0x4e"], ["0x20", "0x20"], ["0x71", "0x71"],
      ["menuOpen", "Menu open (0x11)"], ["confirm", "Confirm (0x13)"], last];
  }
  /* One line per option (a field as above), in the order they show:
     part: the key of the answer's "ps3" that holds it; at: a group of GROUPS, or a feature's id to stand under its switch;
     under: only while that other row of the same part is on. */
  var PS3_ROWS = [
    { part: "bounty", id: "popups", at: "guide", type: "check", label: "Bounty popups", hint: "A badge earned or a bounty done shows at the top of the screen in town. Off: a chat line instead." },
    { part: "bounty", id: "popupSound", at: "guide", under: "popups", type: "select", label: "Popup sound", options: sounds("Notice (0x30)", ["off", "Off"]), fallback: "default", hint: "One of the game's own sounds, at your sound effect volume." },
    { part: "bounty", id: "goldSound", at: "guide", under: "popups", type: "select", label: "Gold and Frontier sound", options: sounds("Rank (0x72)", ["same", "Same"]), fallback: "default", hint: "The sound for Gold and Frontier badges. Same: the Popup sound." },
    { part: "bounty", id: "size", at: "guide", type: "select", label: "Bounty size", options: [["normal", "Normal"], ["small", "Small"], ["large", "Large"]], fallback: "normal", hint: "Size of the bounty list beside the Start menu and of the popups." },
    { part: "meter", id: "bountyStyle", at: "guide", type: "select", label: "Bounty window", options: [["cards", "Cards"], ["board", "Quest board"]], fallback: "cards", hint: "How the bounties beside the Start menu and their popups look." },
    { part: "bounty", id: "menuButton", at: "keys", type: "select", label: "Bounty menu button", options: [["r1", "R1"], ["l1", "L1"], ["triangle", "Triangle"], ["r3", "R3"], ["l3", "L3"], ["none", "Off"]], fallback: "r1", hint: "The button that moves you into the bounty menu beside the Start menu." },
    { part: "buttons", id: "skipButton", at: "skipCompleteWait", type: "select", label: "Skip button", options: [["none", "None"], ["l3", "L3"], ["r3", "R3"], ["select", "Select"], ["start", "Start"]], fallback: "none", hint: "With a button chosen, the wait is skipped when you press it, no longer by itself." },
    { part: "meter", id: "smallMonsters", at: "damageMeter", type: "select", label: "Small monsters", options: [["auto", "Auto"], ["show", "Show"], ["hide", "Hide"]], fallback: "auto", hint: "Auto: only while 2 or fewer monsters were hit.",
      more: "Auto: small monsters only while 2 or fewer monsters were hit, then large ones only. Hide: never." },
    { part: "meter", id: "questSummary", at: "damageMeter", type: "check", label: "Show quest summary", hint: "The meter's summary mid-screen after a quest.",
      more: "The meter's summary mid-screen after a quest. Off: the corner meter stays. The Start menu closes it." },
    { part: "camera", id: "freeCamera", at: "quest", type: "check", label: "Free camera", hint: "Hold L3 + R3 for half a second to fly, and again to land.",
      more: "Hold L3 + R3 for half a second to fly, and again to land. Start locks the camera, Select hides the UI. Off in Cup and VS quests." },
    { part: "camera", id: "flySpeed", at: "quest", under: "freeCamera", type: "select", num: true, label: "Flying speed", options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return [n, String(n)]; }), fallback: 4, hint: "The speed it starts with. While flying, D-pad up and down change it." }
  ];

  // The PS3 rows that stand at a group or under a feature.
  function ps3Rows(at, locked) {
    var p = ps3();
    if (!p) return [];
    var shown = PS3_ROWS.filter(function (o) { return o.at === at && p[o.part] && p[o.part][o.id] !== undefined; });
    function draw(o) {
      var row = fieldRow({ path: "/ps3", prefix: "qol-ps3-" + o.part + "-", name: "PlayStation 3" }, o, p[o.part],
        { mark: "PS3 only", when: " or change of land", locked: locked });
      var box = el("div", "qol-sub");
      shown.filter(function (x) { return x.under === o.id && x.part === o.part; }).forEach(function (x) { box.appendChild(draw(x)); });
      var options = under(box, p[o.part][o.id] === true);
      if (options) row.appendChild(options);
      return row;
    }
    return shown.filter(function (o) { return !o.under; }).map(draw);
  }

  /* ---- Drawing ---- */
  function count(group, on) {
    tally[group].switches++;
    if (on) tally[group].on++;
  }

  function add(group, row) {
    body(group).appendChild(row);
    tally[group].rows++;
  }

  function heading(group, text) { body(group).appendChild(el("h4", "qol-heading", text)); }

  // Nothing is stored for the account yet. A PS3 player may never have seen the PC game, so for them it says whom it is about.
  function eachPcNote(group, stored, className) {
    if (stored !== false) return;
    body(group).appendChild(el("p", "note-text " + (className || "qol-extra-note"), !ps3New() ? "Until you change these here or in the game, each PC keeps its own choice."
      : "Do you play on a PC too? Until you change one of these, here or in the game, each PC keeps its own choice. After that, every PC uses what is saved on your account."));
  }

  function patchLine(minPatch) { return el("p", "note-text qol-patch", "Needs client patch v" + minPatch + " or newer"); }

  // "v1.53-pre2" as a number in release order (a release comes after its pre-releases); 0 when it is not a version.
  function build(version) {
    var m = /^v?(\d+)\.(\d+)(?:-pre(\d+))?$/.exec(version || "");
    return m ? (Number(m[1]) * 1000 + Number(m[2])) * 1000 + (m[3] ? Number(m[3]) : 999) : 0;
  }

  function longHelp(o) {
    return [o.description, o.minPatch && patchLine(o.minPatch),
      o.revealsHiddenInfo && el("p", "note-text qol-hidden", "Shows information the game normally hides"),
      (o.id === "iframeViewer" || o.id === "damageNumbers") && el("p", "note-text qol-event", VIEWER_EVENT_RULE)];
  }

  function firstSentence(text) {
    var m = /^.*?[.!?](?=\s|$)/.exec(text || "");
    return m ? m[0] : text || "";
  }

  function featureRow(f) {
    var id = "qol-" + f.id;
    var on = !!f.enabled;
    var works = onPs3(f.id);
    var sub = SUB_OPTIONS[f.id];
    var box = el("div", "qol-sub");
    if (sub) box.id = sub.prefix + "options";
    if (sub && isObject(lastData[sub.key])) fieldRows(box, sub, lastData[sub.key], { locked: !!f.lockedMessage });
    if (f.id === "quickRetire") retireRows(box, !!f.lockedMessage);
    ps3Rows(f.id, !!f.lockedMessage).forEach(function (row) { box.appendChild(row); });
    var row = item({ id: id, row: f.id, name: f.name, check: true, marks: [works && "PS3"], help: SHORT[f.id] || firstSentence(f.description), more: longHelp(f),
      control: checkbox(id, on, f.lockedMessage, function (input) {
        var change = {};
        change[f.bodyKey || f.id] = input.checked;
        save({ path: f.path || "", input: input, body: change, said: "Saved. " + f.name + " is " + (input.checked ? "on" : "off") + " from your next login to the game." });
      }),
      lines: [works && ps3Text(f.id) ? el("p", "note-text qol-on-ps3", ps3Text(f.id)) : null, on ? keyLine(f.id) : null],
      locked: f.lockedMessage, sub: under(box, on) });
    return row;
  }

  var BUTTONS = [["playstation", "PlayStation"], ["xbox", "Xbox"]];
  function controllerRow(c) {
    var value = pick(BUTTONS, c.buttons, "playstation");
    return item({ id: "qol-controller", name: c.name || "Controller buttons", help: "The game's button prompts: PlayStation or Xbox.", more: longHelp(c), locked: c.lockedMessage,
      // while locked the way back to the game's own buttons stays open
      control: select("qol-controller", BUTTONS, value, c.lockedMessage && value !== "xbox", function (input) {
        saveOption("Controller buttons", { path: "/controller", input: input, body: { buttons: input.value } });
      }) });
  }

  function render(data) {
    if (capturing) { later = data; return; }
    lastData = data;
    byId = {};
    tally = {};
    viewerHost.textContent = "";
    keysHost.textContent = "";
    Object.keys(GROUPS).forEach(function (g) {
      body(g).textContent = "";
      tally[g] = { rows: 0, on: 0, switches: 0, word: "", tested: false };
    });
    body("combat").appendChild(viewerHost);
    var p = ps3();
    ps3Box.hidden = !p;

    var features = (data.features || []).slice();
    var none = !features.length;
    var sh = data.sharpness;
    // "Show sharpness hits left" has no flags bit: a row like the others, with a path of its own.
    if (isObject(sh)) features.push(Object.assign({}, sh, { id: "sharpnessHitsLeft", name: sh.name || "Show sharpness hits left", enabled: sh.hitsLeft === true, path: "/sharpness", bodyKey: "hitsLeft" }));
    features.forEach(function (f) { byId[f.id] = f; });
    var slots = [];
    function tested(group, o) {
      if (o.preReleaseSlot && slots.indexOf(o.preReleaseSlot) < 0) slots.push(o.preReleaseSlot);
      tally[group].tested = true;
      return "pre";
    }
    function rank(f) { var i = ORDER.indexOf(f.id); return i < 0 ? ORDER.length : i; }
    features.map(function (f, i) { return [rank(f), i, f]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).forEach(function (x) {
      var f = x[2];
      if (onlyPs3() && !onPs3(f.id)) return;
      var group = GROUP_OF[f.id] || "more";
      if (f.preReleaseOnly) group = tested(group, f);
      if (f.id === "iframeViewer") {
        body(group).appendChild(viewerHost);
        viewerHost.appendChild(featureRow(f));
        tally[group].rows++;
      } else add(group, featureRow(f));
      count(group, f.enabled);
    });
    // options of a feature this answer does not list still need a place
    if (!byId.quickRetire) {
      var retire = el("div");
      retireRows(retire, false);
      while (retire.firstChild) add("quest", retire.firstChild);
    }
    if (!byId.damageMeter) ps3Rows("damageMeter").forEach(function (row) { add("meter", row); });

    drawChat(data);
    drawGuide(data, tested);
    ps3Rows("guide").forEach(function (row) { add("guide", row); });
    ps3Rows("quest").forEach(function (row) { add("quest", row); });
    if (p && p.camera) count("quest", p.camera.freeCamera);
    drawKeys(data);
    drawControls(data, tested);
    drawText(data);
    drawData(data);

    if (tally.pre.rows) {
      body("pre").insertBefore(el("p", "note-text qol-pre-note", (slots.length ? (slots.length > 1 ? "Slots: " : "Slot: ") + slots.join(", ") + ". " : "")
        + "These work only on a pre-release patch on the Test land."), body("pre").firstChild);
      if (features.some(function (f) { return f.preReleaseOnly && f.lockedMessage; })) tally.pre.word = "locked";
    }
    Object.keys(GROUPS).forEach(finish);
    wait.hidden = !none;
    if (none) wait.textContent = "No options are available yet.";
    groupsBox.hidden = false;
    var tabs = tabList.innerGroup;
    if (tabs && tabs.current && tabs.current.hidden) {
      var first = tabs.tabs.filter(function (t) { return !t.hidden; })[0];
      if (first) tabs.show(first, false);
    }
  }

  // The group's last line (what only the game has), its word in the list, and whether it is in the list at all.
  function finish(group) {
    var t = tally[group], g = GROUPS[group], empty = !t.rows;
    tabOf(group).hidden = empty && (group === "more" || group === "pre" || onlyPs3());
    tabOf(group).querySelector(".qol-tab-on").textContent = t.word || (empty ? (t.tested ? "" : "in game") : !t.switches ? "" : t.switches === 1 ? (t.on ? "On" : "Off") : t.on ? t.on + " on" : "Off");
    if (t.tested) body(group).appendChild(line(["Some of this group is being tested: see ", link("Being tested", "#game-options-pre"), "."], "qol-tested"));
    var names = empty && !t.tested ? g.whole : (g.withText && lastData.widerMenus !== undefined && g.withText) || g.game;
    if (!names || onlyPs3()) return;
    body(group).appendChild(line([(ps3() ? "On a PC, only in the game" : "Only in the game") + " (Ctrl+F10): " + names + ". ", link("Guide", "/guide-game-options.html#" + (g.link || "tabs"))], "qol-in-game"));
  }

  /* ---- Chat, guide window, controls, data ---- */
  function drawChat(data) {
    var chat = data.chatBubbles;
    if (!isObject(chat)) return;   // an older API
    var box = el("div", "qol-sub");
    box.id = "qol-cb-options";
    fieldRows(box, CHAT, chat);
    var on = chat.on !== false;
    eachPcNote("chat", data.extraStored);
    add("chat", item({ id: "qol-cb-on", name: "Chat bubbles", check: true, marks: [onPs3("chatBubbles") && "PS3"], help: "Chat lines over the hunters' heads, in town and in quests.",
      control: checkbox("qol-cb-on", on, false, function (input) { saveOption(CHAT.name, { path: CHAT.path, input: input, body: { on: input.checked } }); }),
      sub: under(box, on) }));
    count("chat", on);
  }

  function drawGuide(data, tested) {
    var g = data.guide;
    if (!isObject(g) || (onlyPs3() && !onPs3("guide"))) return;   // an API before the guide window
    var mode = GUIDE.fields[0], value = valueOf(mode, g);
    var row = fieldRow(GUIDE, mode, g, { mark: onPs3("guide") && "PS3" });
    var box = el("div", "qol-sub");
    box.id = "qol-guide-options";
    box.appendChild(fieldRow(GUIDE, GUIDE.fields[1], g));
    var show = GUIDE.fields[2], stable = build(data.stablePatch), pcOnly = onPs3("guide") && "PC only";
    var here = g.show !== undefined && !onlyPs3();   // an older API without it; a PS3 does not have it
    if (here && stable && stable < build(show.minPatch)) {
      var message = String(data.channel || "").indexOf("pre:") === 0 ? "" : "Switch to a pre-release patch (v" + show.minPatch + " or newer) to try this";
      add(tested("guide", {}), fieldRow(GUIDE, show, g, { name: show.alone, mark: pcOnly, locked: !!message, message: message }));
      if (message) tally.pre.word = "locked";
    } else if (here) box.appendChild(fieldRow(GUIDE, show, g, { mark: pcOnly }));
    row.appendChild(under(box, value !== "off"));
    add("guide", row);
    tally.guide.word = mode.options.filter(function (o) { return o[0] === value; })[0][1];
  }

  function drawControls(data, tested) {
    if (onlyPs3()) {   // the rest is a PC's
      if (ps3New()) drawRebind(data);
      return;
    }
    var c = data.controller, panel = data.panel;
    var here = isObject(c) && !c.preReleaseOnly;
    if (here || (isObject(data.chatBubbles) && isObject(panel))) heading("controls", "Controller");
    if (isObject(c)) add(c.preReleaseOnly ? tested("controls", c) : "controls", controllerRow(c));
    if (here) tally.controls.word = pick(BUTTONS, c.buttons, "playstation") === "xbox" ? "Xbox" : "PlayStation";
    if (isObject(data.chatBubbles)) {
      var combo = !isObject(panel) || panel.controllerCombo !== false;
      eachPcNote("controls", data.extraStored);
      add("controls", item({ id: "qol-panel-combo", name: "Open with View + Start", check: true, help: ["Hold a controller's View/Select and Start for a second. The ", rowLink("panel's key", "qol-key-open-the-panel"), " is under Keys."],
        control: checkbox("qol-panel-combo", combo, false, function (input) { saveOption("Game options panel", { path: "/panel", input: input, body: { controllerCombo: input.checked } }); }) }));
      count("controls", combo);
    }
    if (isObject(data.chatBubbles)) drawRebind(data);
  }

  function drawText(data) {
    if (data.widerMenus === undefined || (onlyPs3() && !ps3New())) return;   // an older API
    heading("look", "Letters and menus");
    eachPcNote("look", data.extraStored);
    var values = { preset: data.textPreset, widerMenus: data.widerMenus, previewYellow: data.previewYellow };
    TEXT.fields.forEach(function (o) {
      add("look", fieldRow(TEXT, o, values, { mark: ps3New() && "PS3" }));
      if (o.type === "check") count("look", valueOf(o, values));
    });
  }

  function drawData(data) {
    if (!isObject(data.chatBubbles) || onlyPs3()) return;   // an older API
    var tel = isObject(data.telemetry) ? data.telemetry : {};
    var on = tel.send !== false;
    eachPcNote("data", data.extraStored);
    add("data", item({ id: "qol-telemetry", name: "Send crash and usage data", check: true, help: ["Helps us fix bugs. On by default. ", link("What is sent", "/diagnostics-data.html")],
      more: ["On by default. Sends crash reports and a short health report every few minutes so we can fix bugs; local logs are always written."],
      control: checkbox("qol-telemetry", on, false, function (input) { saveOption("Crash and usage data", { path: "/telemetry", input: input, body: { send: input.checked } }); }),
      lines: [tel.chosen === false ? el("p", "note-text qol-telemetry-note", "Not chosen yet: on, and the game asks once.") : null] }));
    count("data", on);
  }

  /* ---- Select, L3 and R3 on other buttons (users.qol_rebind): every change sends all three rows, both parts ---- */
  var REBIND_PADS = [["default", "Default (where the game has them)"], ["l3", "L3 (LS)"], ["r3", "R3 (RS)"], ["select", "Select (View)"], ["start", "Start (Menu)"],
    ["l1", "L1 (LB)"], ["r1", "R1 (RB)"], ["l2", "L2 (LT)"], ["r2", "R2 (RT)"], ["triangle", "Triangle (Y)"], ["circle", "Circle (B)"], ["cross", "Cross (A)"],
    ["square", "Square (X)"], ["dpad_up", "D-pad up"], ["dpad_down", "D-pad down"], ["dpad_left", "D-pad left"], ["dpad_right", "D-pad right"], ["none", "No pad button"]];
  var REBIND_KEYS = [["none", "None"], ["mouse_middle", "Mouse middle"], ["wheel_up", "Mouse wheel up"], ["wheel_down", "Mouse wheel down"], ["q", "Q"], ["e", "E"],
    ["r", "R"], ["t", "T"], ["f", "F"], ["g", "G"], ["z", "Z"], ["x", "X"], ["c", "C"], ["v", "V"], ["b", "B"], ["tab", "Tab"], ["caps_lock", "Caps Lock"]];
  var REBIND_ROWS = [["select", "Select button actions", "Select: key or mouse"], ["l3", "L3 actions", "L3: key or mouse"], ["r3", "R3 actions", "R3: key or mouse"]];

  function drawRebind(data) {
    var r = data.rebind;
    if (!isObject(r)) return;   // an older API
    var fresh = ps3New();
    heading("controls", "Select, L3 and R3");
    body("controls").appendChild(el("p", "note-text", onlyPs3() ? "Moves every action the game ties to the button to another button."
      : "Moves every action the game ties to the button to another pad button, and can add a key or mouse button for them."));
    if (fresh) body("controls").appendChild(el("p", "note-text qol-on-ps3", "Button pairs such as L3 + Select or L3 + R3 stay where they are on the PS3."));
    eachPcNote("controls", data.rebindStored, "qol-rebind-note");
    var parts = [["pad", 1, REBIND_PADS, "default"], ["key", 2, REBIND_KEYS, "none"]];
    function stored(from, row, part) { return pick(part[2], isObject(from) && isObject(from[row[0]]) ? from[row[0]][part[0]] : undefined, part[3]); }
    var box = el("div", "qol-rebinds");
    box.id = "qol-rb-options";
    REBIND_ROWS.forEach(function (row) {
      parts.forEach(function (part) {
        if (part[0] === "key" && onlyPs3()) return;
        var id = "qol-rb-" + row[0] + "-" + part[0];
        // a PS3 player's change of a button does not touch the PC's keys
        var sent = fresh && part[0] === "pad" ? parts.slice(0, 1) : parts;
        box.appendChild(item({ id: id, name: row[part[1]], marks: [fresh && (part[0] === "pad" ? "PS3" : "PC only")], control: select(id, part[2], stored(r, row, part), false, function (input) {
          var value = input.value;
          saveOption(onlyPs3() ? "Button change" : "Controller and key rebinds", { path: "/rebind", input: input, body: function (now) {
            var out = {};
            REBIND_ROWS.forEach(function (x) { out[x[0]] = {}; sent.forEach(function (y) { out[x[0]][y[0]] = stored(now.rebind, x, y); }); });
            out[row[0]][part[0]] = value;
            return out;
          } });
        }) }));
      });
    });
    add("controls", box);
  }

  /* ---- Keys ---- */
  var NAMED = { Insert: 1, Delete: 1, Home: 1, End: 1, PageUp: 1, PageDown: 1 };
  var KEY_IDS = ["quickRetire", "skipCompleteWait", "quickTalk"];   // the features the keys belong to
  var draft = null;      // the keys as picked, until "Save keys": { retire, skip, talk: [5] }, each {key, ctrl, shift, alt} or null
  var capturing = null;  // the picker waiting for a key: { btn, get, set, none }
  var later = null;      // an answer that came while a picker was waiting: drawn when it is done

  function nameFromCode(code) {
    var m;
    if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
    if ((m = /^Digit([0-9])$/.exec(code))) return m[1];
    if ((m = /^Numpad([0-9])$/.exec(code))) return "Num" + m[1];
    if (/^F([1-9]|1[0-2])$/.test(code)) return code;
    if (NAMED[code] === 1) return code;
    return "";
  }

  function validName(name) {
    return /^(F([1-9]|1[0-2])|[A-Z]|[0-9]|Num[0-9])$/.test(name) || NAMED[name] === 1;
  }

  function needsModifier(name) {
    return /^([A-Z]|[0-9]|Num[0-9])$/.test(name);
  }

  function fmt(k) {
    if (!k) return "";
    return (k.ctrl ? "Ctrl+" : "") + (k.shift ? "Shift+" : "") + (k.alt ? "Alt+" : "") + k.key;
  }

  function parse(text) {
    if (!text) return null;
    var parts = String(text).split("+");
    var k = { key: parts.pop(), ctrl: false, shift: false, alt: false };
    if (!validName(k.key)) return null;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] === "Ctrl") k.ctrl = true;
      else if (parts[i] === "Shift") k.shift = true;
      else if (parts[i] === "Alt") k.alt = true;
      else return null;
    }
    return k;
  }

  // The keys stand with the pre-release options while every feature they belong to is one.
  function keysGroup() {
    var known = KEY_IDS.filter(function (id) { return byId[id]; });
    return known.length && known.every(function (id) { return byId[id].preReleaseOnly; }) ? "pre" : "keys";
  }

  function storedKeys(k) {
    var talk = [];
    for (var i = 0; i < 5; i++) talk.push(parse((k.talkKeys || [])[i]));
    return { retire: parse(k.retireKey), skip: parse(k.skipWaitKey), talk: talk };
  }

  function retireOf(k) {
    var carts = parseInt(k.retireCarts, 10);
    return { mode: k.retireOnDeath === "cart" || k.retireOnDeath === "health" ? k.retireOnDeath : "off", carts: carts >= 1 && carts <= 3 ? carts : 1 };
  }

  // The body of PUT .../keys: always all five settings.
  function keysBody(keys, retire) {
    return { retireKey: fmt(keys.retire) || null, retireOnDeath: retire.mode, retireCarts: retire.mode === "cart" ? retire.carts : 1,
      skipWaitKey: fmt(keys.skip) || null, talkKeys: keys.talk.map(function (k) { return fmt(k) || null; }) };
  }

  function unsaved() {
    var k = lastData && lastData.keys;
    return !!(k && draft && JSON.stringify(keysBody(draft, retireOf(k))) !== JSON.stringify(keysBody(storedKeys(k), retireOf(k))));
  }

  // "Retire on death" and its carts, under Quick retire: saved at once, with the keys as they are stored.
  function retireRows(box, locked) {
    var k = lastData.keys;
    if (!k) return;
    var now = retireOf(k);
    function saveRetire(input, what) {
      saveOption("Quick retire", { path: "/keys", input: input, body: function (data) {
        return keysBody(storedKeys(data.keys), Object.assign(retireOf(data.keys), what));
      } });
    }
    box.appendChild(item({ id: "qol-retire-mode", name: "Retire on death", help: "Retire by itself when you cart or reach 0 health.",
      control: select("qol-retire-mode", [["off", "Off"], ["cart", "When I cart"], ["health", "When my health reaches 0"]], now.mode, locked, function (input) { saveRetire(input, { mode: input.value }); }) }));
    if (now.mode !== "cart") return;
    box.appendChild(item({ id: "qol-retire-carts", name: "Retire after N carts", help: "With \"When I cart\".",
      control: select("qol-retire-carts", [["1", "1"], ["2", "2"], ["3", "3"]], String(now.carts), locked, function (input) { saveRetire(input, { carts: Number(input.value) }); }) }));
  }

  // Under a switch: the key it uses now, and the way to it.
  function keyLine(id) {
    var k = lastData.keys;
    if (!k || KEY_IDS.indexOf(id) < 0 || (id === "quickTalk" && onlyPs3())) return null;
    var keys = storedKeys(k), text, to;
    // "always skips" is only true of a PC: a PS3 may have a skip button
    if (id === "skipCompleteWait" && !keys.skip && ps3New()) { text = "Skip-wait key: none"; to = "qol-key-skip-wait-key"; }
    else if (id === "quickRetire") { text = "Retire key: " + (fmt(keys.retire) || "none"); to = "qol-key-retire-key"; }
    else if (id === "skipCompleteWait") { text = keys.skip ? "Skip-wait key: " + fmt(keys.skip) : "No key: always skips"; to = "qol-key-skip-wait-key"; }
    else { text = "Keys: " + (keys.talk.map(fmt).filter(Boolean).join(", ") || "none yet, it needs one"); to = "qol-key-remote-talk-key-1"; }
    return line([text + ". ", rowLink(keysGroup() === "pre" ? "Change it below" : "Change it under Keys", to)], "qol-key-line");
  }

  // Under a key: the switch it belongs to.
  function switchLine(id) {
    var f = byId[id];
    return f ? ["For ", rowLink(f.name, "qol-" + id), f.enabled ? "." : ", which is off now."] : [];
  }

  function stopCapture() {
    if (!capturing) return;
    var c = capturing;
    capturing = null;
    c.btn.classList.remove("capturing");
    c.btn.textContent = fmt(c.get()) || c.none;
    if (later) { var data = later; later = null; render(data); }
  }

  function onCaptureKey(e) {
    if (!capturing) return;
    var code = e.code || "";
    if (/^(Control|Shift|Alt)(Left|Right)$/.test(code) || e.key === "Control" || e.key === "Shift" || e.key === "Alt") return;
    e.preventDefault();
    e.stopPropagation();
    if (code === "Escape" || e.key === "Escape") { tell(capturing.btn.id, ""); stopCapture(); return; }
    var name = nameFromCode(code);
    if (!name) {
      capturing.btn.textContent = "Press a key…";
      tell(capturing.btn.id, "That key cannot be used. Use F1-F12, a letter, a digit, a number pad digit, Insert, Delete, Home, End, Page Up or Page Down.", true);
      return;
    }
    var set = capturing.set;
    tell(capturing.btn.id, "");
    var key = { key: name, ctrl: !!e.ctrlKey, shift: !!e.shiftKey, alt: !!e.altKey };
    var id = capturing.btn.id;
    capturing.get = function () { return key; };
    stopCapture();
    set(key);
    if (byNode(id) && document.activeElement === document.body) byNode(id).focus({ preventScroll: true });
  }
  document.addEventListener("keydown", onCaptureKey, true);

  function tell(id, text, bad) {
    result(id, text, bad);
    announce(text);
  }

  // o: { label, get, set, help, locked, none: text of an empty key, clear: text of the clear button }
  function picker(o) {
    var none = o.none || "None";
    var id = "qol-key-" + o.label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    var box = el("span", "qol-key");
    var btn = el("button", "btn btn-secondary btn-small qol-key-btn", fmt(o.get()) || none);
    btn.type = "button";
    btn.id = id;
    btn.setAttribute("aria-labelledby", id + "-name " + id);
    var clear = el("button", "ghost-btn small qol-key-clear", o.clear || "Clear");
    clear.type = "button";
    clear.id = id + "-clear";
    clear.setAttribute("aria-label", (o.clear || "Clear") + ": " + o.label);
    btn.addEventListener("click", function () {
      var was = capturing;
      stopCapture();
      if (was && was.btn === btn) return;
      capturing = { btn: btn, get: o.get, none: none, set: o.set };
      btn.classList.add("capturing");
      btn.textContent = "Press a key…";
      tell(id, "");
    });
    btn.addEventListener("blur", function () { if (capturing && capturing.btn === btn) stopCapture(); });
    clear.addEventListener("click", function () {
      stopCapture();
      btn.textContent = none;
      tell(id, "");
      o.set(null);
    });
    btn.disabled = clear.disabled = !!o.locked;
    box.appendChild(btn);
    box.appendChild(clear);
    return item({ id: id, name: o.label, plain: true, control: box, help: o.help });
  }

  function drawKeys(data) {
    var menus = isObject(data.chatBubbles) && !onlyPs3();
    var button = ps3Rows("keys");
    if (menus || button.length) heading("keys", "Menus");
    if (menus) {
      var openKey = parse(isObject(data.panel) ? data.panel.openKey : null);
      eachPcNote("keys", data.extraStored);
      var row = picker({ label: "Open the panel", get: function () { return openKey; }, none: "Ctrl+F10", clear: "Default",
        help: "The in-game panel. Saved at once. Default sets Ctrl+F10 back.",
        set: function (k) { saveOption("Game options panel", { path: "/panel", input: byNode("qol-key-open-the-panel"), body: { openKey: fmt(k) || null } }); } });
      add("keys", row);
    }
    button.forEach(function (r) { add("keys", r); });

    var k = data.keys;
    if (!k) { body("keys").appendChild(keysHost); return; }
    if (!draft) draft = storedKeys(k);
    var group = keysGroup();
    if (group === "pre") tally.keys.tested = true;
    var box = el("div", "qol-keys");
    function changed() { byNode("qol-keys-unsaved").hidden = !unsaved(); }
    function block(title, id, rows) {
      box.appendChild(el("h4", "qol-heading", title));
      rows.forEach(function (r) { box.appendChild(r); });
      if (lockOf(id)) box.appendChild(el("p", "note-text qol-locked", lockOf(id)));
    }
    if (ps3()) box.appendChild(el("p", "note-text qol-on-ps3", "Keyboard keys are for the PC. The PS3" + (ps3New() ? " has its own buttons" : "'s buttons are fixed") + ": see Quick retire, Skip the quest-complete wait and Remote talk under Quest tools."));
    block("Quest keys", "quickRetire", [picker({ label: "Retire key", locked: lockOf("quickRetire"), help: switchLine("quickRetire"),
      get: function () { return draft.retire; }, set: function (v) { draft.retire = v; changed(); } })]);
    box.appendChild(picker({ label: "Skip-wait key", locked: lockOf("skipCompleteWait"), help: [ps3New() ? "No key: a PC always skips. " : "No key: always skip. "].concat(switchLine("skipCompleteWait")),
      get: function () { return draft.skip; }, set: function (v) { draft.skip = v; changed(); } }));
    if (lockOf("skipCompleteWait")) box.appendChild(el("p", "note-text qol-locked", lockOf("skipCompleteWait")));
    if (!onlyPs3()) {
      block("Remote talk", "quickTalk", [line(["In the game, target the NPC or object and press Shift + the key to remember it (saved on that PC). The key alone then opens the talk, in town. "]
        .concat(switchLine("quickTalk"), [" ", link("How remote talk works", "/guide-game-options.html#remote-talk")]))].concat([0, 1, 2, 3, 4].map(function (i) {
        return picker({ label: "Remote talk key " + (i + 1), locked: lockOf("quickTalk"),
          get: function () { return draft.talk[i]; }, set: function (v) { draft.talk[i] = v; changed(); } });
      })));
    }
    var actions = el("div", "qol-keys-actions");
    var button2 = el("button", "btn btn-primary btn-small", "Save keys");
    button2.type = "button";
    button2.id = "qol-keys-save";
    button2.disabled = KEY_IDS.every(lockOf);
    button2.addEventListener("click", function () { saveKeys(button2); });
    actions.appendChild(button2);
    var hint = el("span", "note-text qol-unsaved", "Not saved yet");
    hint.id = "qol-keys-unsaved";
    hint.hidden = !unsaved();
    actions.appendChild(hint);
    var status = el("span", "qol-status");
    status.setAttribute("data-for", "qol-keys-save");
    showResult(status, results["qol-keys-save"]);
    actions.appendChild(status);
    box.appendChild(actions);
    add(group, keysHost);
    keysHost.appendChild(box);
    if (group === "keys") {
      var stored = storedKeys(k);
      var n = [stored.retire, stored.skip].concat(stored.talk).filter(Boolean).length;
      tally.keys.word = n ? n + " set" : "None set";
    }
  }

  // The same checks as the API (rules 2-4); returns a message, or "" when all is well.
  function keyProblem() {
    var all = [["Retire key", draft.retire], ["Skip-wait key", draft.skip]];
    for (var i = 0; i < 5; i++) all.push(["Remote talk key " + (i + 1), draft.talk[i]]);
    var j, k;
    for (j = 0; j < all.length; j++) {
      k = all[j][1];
      if (k && needsModifier(k.key) && !k.ctrl && !k.alt) return all[j][0] + " (" + fmt(k) + "): letters and digits need Ctrl or Alt, they type text in the chat.";
    }
    for (j = 2; j < all.length; j++) {
      k = all[j][1];
      if (k && k.shift) return all[j][0] + " (" + fmt(k) + "): remote talk keys cannot use Shift, Shift + the key is how the game remembers a target.";
    }
    for (j = 0; j < all.length; j++) {
      for (var m = j + 1; m < all.length; m++) {
        if (all[j][1] && all[m][1] && fmt(all[j][1]) === fmt(all[m][1])) return all[j][0] + " and " + all[m][0] + " use the same key (" + fmt(all[j][1]) + "). Every key must be different.";
      }
    }
    for (j = 2; j < all.length; j++) {
      k = all[j][1];
      if (!k) continue;
      var withShift = fmt({ key: k.key, ctrl: k.ctrl, shift: true, alt: k.alt });
      for (var o = 0; o < all.length; o++) {
        if (o !== j && all[o][1] && fmt(all[o][1]) === withShift) return all[j][0] + " (" + fmt(k) + "): Shift + it is the same as " + all[o][0] + ", which would clash with remembering a target.";
      }
    }
    return "";
  }

  function saveKeys(button) {
    stopCapture();
    var problem = keyProblem();
    if (problem) { tell(button.id, problem, true); return; }
    var sent = JSON.stringify(draft), keys = JSON.parse(sent);
    byNode("qol-keys-unsaved").hidden = true;
    save({ path: "/keys", input: button, body: function (data) { return keysBody(keys, retireOf(data.keys)); },
      said: "Keys saved. They take effect from your next login to the game.", failed: "Could not save the keys",
      // a key picked while the save was on its way stays, as not saved yet
      done: function () { if (JSON.stringify(draft) === sent) draft = null; } });
  }

  /* ---- Loading ---- */
  function failed(text, bad) {
    groupsBox.hidden = true;
    ps3Box.hidden = true;
    wait.hidden = !!bad;
    wait.textContent = bad ? "" : text;
    alertNode.hidden = !bad;
    alertNode.textContent = bad ? text : "";
  }

  // #game-options-ps3 turns the filter on. #game-options-viewer and #qol-keys need nothing here: js/subtabs.js opens the
  // group their box is in, also after it has moved to the pre-release group.
  function fromAddress() {
    var hash = window.location.hash.slice(1);
    if ((hash === "game-options-ps3" || hash === "qol-ps3") && ps3() && !ps3Only.checked) {
      ps3Only.checked = true;
      render(lastData);
    }
  }

  // refresh: a reload after the channel changed; the card stays as it is when the call fails.
  function load(refresh) {
    if (!token()) { failed("Sign in to change your game options."); return; }
    fetch(API + "/api/account/qol", { headers: { Authorization: "Bearer " + token() }, cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).then(function (data) {
        if (running) return;   // a save's own answer is newer
        draft = null;
        alertNode.hidden = true;
        render(data);
        if (refresh) return;
        // A playtester on a pre-release patch starts with its options, unless they have a group of their own already.
        var tabs = tabList.innerGroup, chosen = null;
        try { chosen = localStorage.getItem("hv.subtabs.account.options"); } catch (e) { /* private mode */ }
        if (tabs && !chosen && String(data.channel || "").indexOf("pre:") === 0 && !tabOf("pre").hidden && !/^#(game-options|qol)-(?!panel)/.test(window.location.hash)) tabs.show(tabOf("pre"), false);
        fromAddress();
      })
      .catch(function () {
        if (!refresh) failed("Your game options could not be loaded right now.", true);
      });
  }

  try { ps3Only.checked = localStorage.getItem(PS3_KEY) === "on"; } catch (e) { /* private mode */ }
  ps3Only.addEventListener("change", function () {
    try { localStorage.setItem(PS3_KEY, ps3Only.checked ? "on" : "off"); } catch (e) { /* private mode */ }
    if (lastData) render(lastData);
  });

  // The chosen group in view: on a phone its name goes to the top, elsewhere only when the list has scrolled away.
  tabList.addEventListener("click", function (e) {
    var tab = e.target.closest('[role="tab"]');
    if (!tab) return;
    var stacked = window.matchMedia("(max-width:720px)").matches;
    var top = parseFloat(window.getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    if (stacked) tab.scrollIntoView({ block: "start" });
    else if (groupsBox.getBoundingClientRect().top < top - 16) groupsBox.scrollIntoView({ block: "start" });
  });

  window.addEventListener("hashchange", function () { if (lastData) fromAddress(); });
  document.addEventListener("hvmhfz:patch-channel", function () { load(true); });

  if (window.HvSubtabs) window.HvSubtabs.whenOpen(groupsBox, function () { load(false); });
  else load(false);
})();
