/* "Game options" card on the Game options tab (loads when the tab first opens, js/subtabs.js): one switch per display-only client feature from
   GET /api/account/qol (the list comes from the API, nothing is hard-coded here). A toggle saves at once with
   PUT /api/account/qol {id: true|false}. The game reads the choice at the next login.
   When the answer has "keys", a Keys part lets the player pick the keys the mods use (retire key and what to do on a
   cart or death, skip-wait key, five remote talk keys); "Save keys" sends PUT /api/account/qol/keys.
   When the feature list has "iframeViewer" and the answer has "viewer", a Viewer options part shows four checkboxes
   (iframe bar, iframe count, hitstop bar, hit indicator), a position and a size; "Save viewer options" sends all six
   keys with PUT /api/account/qol/viewer.
   Under the "damageNumbers" switch (when the answer has "damageNumbers"): "Other players' hits", "Size", "Multi-hit
   numbers" (Spread / Combine), "Show move id" and "Weak-spot star" (a checkbox, shown when the answer has
   "weakSpotStar"; it is on by default) and "Raw and element apart" (a checkbox right after it, shown when the answer has
   "elementsApart"; off by default: one number, or the raw part and each element part with the element's icon); under the "damageMeter" switch (when the answer has "damageMeter"):
   "Corner", "Size", "Show monster health", "Health as effective HP", "Show status build-up", "DPS graph" and "Time to
   kill estimate". Each change saves at once with only that key: PUT /api/account/qol/damage-numbers or /damage-meter.
   Greyed out with the switch.
   When the answer has "sharpness" ("Show sharpness hits left": no flags bit, the option alone turns it on), it gets its
   own switch line right under the Damage numbers line, with the API's name, description and lock; a toggle sends
   PUT /api/account/qol/sharpness {hitsLeft: true|false}.
   When the answer has "controller" ("Controller buttons", users.qol_keys[6] bit 14), it gets its own line at the end of
   its section: a PlayStation / Xbox select with the API's description and lock; a change sends
   PUT /api/account/qol/controller {buttons: "playstation"|"xbox"}. While locked only the way back to PlayStation is open.
   A feature the API marks "preReleaseOnly" (its minPatch is above the current stable patch; it moves up by itself when
   a stable release reaches it) is listed in its own section, "Being tested: pre-release only", with the slot name and
   a note that it works only on a pre-release patch on the Test land; the Keys and Viewer options parts go into that
   section when every feature they belong to is pre-release only. A feature with a "lockedMessage" (the account is on
   Stable, or on a slot without it) is greyed out: its switch, key pickers or viewer options are disabled and the
   message ("Switch to the pre-release (<slot>) to try these") is shown. The card reloads when the Client patch box
   fires "hvmhfz:patch-channel" (the channel changed, by the player or by the game server).
   When the answer has "chatBubbles" (users.qol_extra), three more sections follow the list, none locked by pre-release rules:
   "Chat bubbles" (a switch with six options under it; PUT /api/account/qol/chat), "Game options panel" (the key that opens
   the in-game panel, and the View + Start switch; PUT .../panel) and "Crash and usage data" (one switch, with a note while
   "telemetry.chosen" is false; PUT .../telemetry {send}). Each change saves at once and the sections redraw from the answer.
   An answer without "chatBubbles" (an older API) hides all three.
   A fourth section, "Controller and key rebinds" (users.qol_rebind), follows when the answer has "rebind": three rows (Select, L3
   and R3 button actions), each a pad select and a key-or-mouse select; a change sends all three rows with both parts to
   PUT .../rebind and the card redraws from the answer. "rebindStored" false shows the per-PC note. Without "rebind" it is hidden.
   A "Guide window" section comes last when the answer has "guide" (users.qol_guide, the in-game guide window; the API
   from 829a6ef on): "Guide window" Auto / On / Off and "Guide size" Normal / Small / Large, each change sends only its key
   to PUT .../guide ({mode} or {size}). Without "guide" (an older API) it is hidden; it does not need "chatBubbles".
   PlayStation 3: only while the answer has "ps3" with "player" true (a PS3 character or a linked PlayStation).
   - The fold "PlayStation 3" (#qol-ps3, js/folds.js remembers it) has what a PC keeps in the game's own panel: "ps3.bounty"
     (popups, size, two sounds, menu button), "ps3.meter" (small monsters, quest summary) and "ps3.camera" (the free camera
     and its starting speed). Each can be missing. A change
     sends only its key to PUT .../ps3.
   - A "PS3" mark on every option of this card that works on a PS3 too, "PC only" on an option under it that does not, and
     a line at the top that says so. What works is PS3_WORKS and the fields' pcOnly, from hvmhfz_re docs/ps3-patching.md
     sections 26, 30, 31, 34, 39.1, 40.1 and 40.9: change them only with a new PS3 part. An option whose PS3 part comes
     with the bounty menu or the meter is marked only while the answer has that part. */
(function () {
  "use strict";
  var API = "https://api.hvmhfz.eclipseforge.xyz";
  var TOKEN_KEY = "hvmhfz.token";

  var list = document.getElementById("qol-list");
  var note = document.getElementById("qol-note");
  var alertNode = document.getElementById("qol-alert");
  var keysBox = document.getElementById("qol-keys");
  var viewerBox = document.getElementById("qol-viewer");
  var extraBox = document.getElementById("qol-extra");
  var ps3Box = document.getElementById("qol-ps3");
  var ps3Legend = document.getElementById("qol-ps3-legend");
  var preBox = document.getElementById("qol-pre");
  var preNote = document.getElementById("qol-pre-note");
  var preList = document.getElementById("qol-pre-list");
  if (!list || !extraBox) return;
  var byId = {};   // the features of the last answer, by id
  var lastData = null;   // the last answer, for the options under the damage switches

  function token() {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function say(text, bad) {
    note.textContent = text || "";
    alertNode.hidden = !bad;
    alertNode.textContent = bad ? text : "";
    if (bad) note.textContent = "";
  }

  var VIEWER_EVENT_RULE = "Turned off by itself in Speedrun Cup and VS Bracket quests. A cup time or VS result made while a viewer was showing does not count.";

  function lockOf(id) { return byId[id] && byId[id].lockedMessage ? byId[id].lockedMessage : ""; }

  /* ---- What works on a PS3 too ---- */
  // By option id: the part of the answer it came to the PS3 with ("" = any), and what is different there.
  var PS3_WORKS = {
    trueRaw: ["", ""],
    trueElement: ["", ""],
    boxSwap: ["", ""],
    quickRetire: ["", "On the PS3: L3 + Select, while a retire key is set under Keys. By itself only when you cart, not at zero health."],
    skipCompleteWait: ["", "On the PS3: always, or with R3 + Select when a skip-wait key is set under Keys."],
    quickTalk: ["", "On the PS3: R3 + D-pad down remembers the NPC or object you target (one, until you close the game), R3 + D-pad up talks to it."],
    damageNumbers: ["", "On the PS3 the size Extra small shows as Small."],
    iframeViewer: ["meter", ""],
    damageMeter: ["meter", ""],
    sharpnessHitsLeft: ["meter", ""],
    chatBubbles: ["", ""],
    guide: ["bounty", ""]
  };

  // The answer's "ps3" for a PS3 player, else null.
  function ps3() {
    var p = lastData && lastData.ps3;
    return p && p.player === true && (p.bounty || p.meter || p.camera) ? p : null;
  }

  function onPs3(id) {
    var works = PS3_WORKS[id];
    return !!(works && ps3() && (!works[0] || ps3()[works[0]]));
  }

  function mark(node, pcOnly) {
    node.appendChild(document.createTextNode(" "));
    node.appendChild(el("span", "qol-mark" + (pcOnly ? " is-pc" : ""), pcOnly ? "PC only" : "PS3"));
  }

  function featureRow(f) {
    var row = el("div", "qol-item");
    var label = el("label", "qol-label");
    var box = el("input");
    box.type = "checkbox";
    box.setAttribute("role", "switch");
    box.id = "qol-" + f.id;
    box.checked = !!f.enabled;
    label.htmlFor = box.id;
    label.appendChild(box);
    var name = el("span", "qol-name", f.name);
    if (onPs3(f.id)) mark(name);
    label.appendChild(name);
    row.appendChild(label);
    row.appendChild(el("p", "note-text qol-desc", f.description));
    if (onPs3(f.id) && PS3_WORKS[f.id][1]) row.appendChild(el("p", "note-text qol-on-ps3", PS3_WORKS[f.id][1]));
    if (f.minPatch) row.appendChild(el("p", "note-text qol-patch", "Needs client patch v" + f.minPatch + " or newer"));
    if (f.revealsHiddenInfo) row.appendChild(el("p", "note-text qol-hidden", "Shows information the game normally hides"));
    if (f.id === "iframeViewer" || f.id === "damageNumbers") row.appendChild(el("p", "note-text qol-event", VIEWER_EVENT_RULE));
    if (f.lockedMessage) {
      box.disabled = true;
      row.classList.add("is-locked");
      row.appendChild(el("p", "note-text qol-locked", f.lockedMessage));
    }
    var sub = SUB_OPTIONS[f.id];
    if (sub && lastData && lastData[sub.key] && typeof lastData[sub.key] === "object") row.appendChild(subOptions(f, sub, lastData[sub.key]));
    box.addEventListener("change", function () { save(f, box); });
    return row;
  }

  var BUTTONS = [["playstation", "PlayStation"], ["xbox", "Xbox"]];
  function controllerRow(c) {
    var row = el("div", "qol-item");
    var value = pick(BUTTONS, c.buttons, "playstation");
    var select = viewerSelect(row, "qol-controller", c.name || "Controller buttons", BUTTONS, value);
    row.appendChild(el("p", "note-text qol-desc", c.description || ""));
    if (c.minPatch) row.appendChild(el("p", "note-text qol-patch", "Needs client patch v" + c.minPatch + " or newer"));
    if (c.lockedMessage) {
      row.classList.add("is-locked");
      row.appendChild(el("p", "note-text qol-locked", c.lockedMessage));
      select.disabled = value !== "xbox";   // the way back to the game's own buttons stays open
    }
    select.addEventListener("change", function () {
      saveSub({ path: "controller", name: "Controller buttons" }, select, { buttons: select.value });
    });
    return row;
  }

  /* ---- Options under the damage numbers and damage meter switches ---- */
  var OVERLAY_SIZES = [["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["huge", "Huge"]];
  // The damage numbers also have Extra small (stored as Small plus users.qol_extra bit 26; hvmods.dll 28).
  var NUMBER_SIZES = [["extraSmall", "Extra small"]].concat(OVERLAY_SIZES);
  var SUB_OPTIONS = {
    damageNumbers: { key: "damageNumbers", path: "damage-numbers", prefix: "qol-dn-", name: "Damage numbers", fields: [
      { id: "othersHits", type: "check", label: "Other players' hits", hint: "Also shows the other hunters' hits, in grey." },
      { id: "size", type: "select", label: "Size", options: NUMBER_SIZES, fallback: "normal", hint: "Extra small needs the newest game patch; an older one shows Small." },
      { id: "multiHit", type: "select", pcOnly: true, label: "Multi-hit numbers", options: [["spread", "Spread"], ["combine", "Combine"]], fallback: "spread", hint: "Spread shows every hit as its own number; Combine adds up rapid hits on one spot." },
      { id: "weakSpotStar", type: "check", pcOnly: true, label: "Weak-spot star", optional: true, hint: "A small gold star above the number when you hit a weak spot (45 or more)." },
      { id: "elementsApart", type: "check", pcOnly: true, label: "Raw and element apart", optional: true, hint: "Split each hit into its raw part and each element part, with the element's icon (one number when off)." },
      { id: "showMoveId", type: "check", pcOnly: true, label: "Show move id", hint: "Shows which move hit (its attack record id, weapon and style) next to each of your damage numbers, and writes every hit to hvmods.log in the game folder so you can send us the list. For testing move names." }
    ] },
    damageMeter: { key: "damageMeter", path: "damage-meter", prefix: "qol-dm-", name: "Damage meter", fields: [
      { id: "corner", type: "select", label: "Corner", options: [["topRight", "Top right"], ["topLeft", "Top left"], ["bottomRight", "Bottom right"], ["bottomLeft", "Bottom left"]], fallback: "topRight" },
      { id: "size", type: "select", label: "Size", options: OVERLAY_SIZES, fallback: "normal" },
      { id: "showHealth", type: "check", label: "Show monster health", hint: "Shows a health bar with the number for each monster. Off in Speedrun Cup and VS quests." },
      { id: "effectiveHp", type: "check", label: "Health as effective HP", hint: "Shows the health bar's numbers divided by the monster's defence rate: how much raw damage is left. Needs \"Show monster health\"." },
      { id: "statusBuildUp", type: "check", label: "Show status build-up", hint: "Shows sleep, paralysis, stun, poison and blast on each monster: build-up now / needed, or ACTIVE. Only statuses with build-up show." },
      { id: "dpsGraph", type: "check", label: "DPS graph", hint: "Shows the team's and your damage per second over the last 2 minutes, under the meter." },
      { id: "timeToKill", type: "check", label: "Time to kill estimate", hint: "Shows each monster's remaining health over its health loss rate since its first hit: \"kill in ~m:ss\"." }
    ] }
  };

  // The options under the "Chat bubbles" switch (users.qol_extra); numbers are sent as numbers.
  var CHAT = { key: "chatBubbles", path: "chat", prefix: "qol-cb-", name: "Chat bubbles", fields: [
    { id: "types", type: "select", label: "Chat types", options: [["localParty", "Local and party"], ["localOnly", "Local only"], ["allButWhispers", "All but whispers"]], fallback: "localParty", hint: "Which chat shows in bubbles. Never whispers." },
    { id: "size", type: "select", label: "Text size", options: [["normal", "Medium"], ["small", "Small"], ["large", "Large"], ["huge", "Extra large"]], fallback: "normal", hint: "Size of the bubbles' text; the bubble follows it." },
    { id: "seconds", type: "select", num: true, label: "Bubble time", options: [[6, "6 s"], [4, "4 s"], [10, "10 s"], [15, "15 s"]], fallback: 6 },
    { id: "ownLines", type: "check", label: "Your own lines", hint: "A bubble over your own hunter too." },
    { id: "linesPerHunter", type: "select", num: true, label: "Lines per hunter", options: [[3, "3"], [1, "1"], [2, "2"], [4, "4"]], fallback: 3 },
    { id: "style", type: "select", pcOnly: true, label: "Chat style", options: [["outlined", "Outlined text"], ["boxes", "Boxes"], ["rasta", "Rasta"]], fallback: "outlined", hint: "Outlined text over the head, each line in a box, or Rasta style." }
  ] };

  function subOptions(f, sub, values) {
    var box = el("div", "qol-sub");
    box.id = sub.prefix + "options";
    var lock = !!f.lockedMessage;
    sub.fields.forEach(function (o) {
      if (o.optional && values[o.id] === undefined) return;   // an older API without this option
      var id = sub.prefix + o.id;
      var input;
      if (o.type === "check") {
        var label = el("label", "qol-label");
        input = el("input");
        input.type = "checkbox";
        input.id = id;
        input.checked = values[o.id] === true;
        label.htmlFor = id;
        label.appendChild(input);
        label.appendChild(el("span", "qol-name", o.label));
        if (o.pcOnly && ps3()) mark(label.lastChild, true);
        box.appendChild(label);
      } else {
        input = viewerSelect(box, id, o.label, o.options, pick(o.options, values[o.id], o.fallback));
        if (o.pcOnly && ps3()) mark(input.parentNode.firstChild, true);
      }
      if (o.hint) box.appendChild(el("p", "note-text", o.hint));
      input.disabled = lock;
      input.addEventListener("change", function () {
        var body = {};
        body[o.id] = o.type === "check" ? input.checked : o.num ? Number(input.value) : input.value;
        saveSub(sub, input, body);
      });
    });
    return box;
  }

  function saveSub(sub, input, body) {
    input.disabled = true;
    say("Saving.");
    fetch(API + "/api/account/qol/" + sub.path, {
      method: "PUT",
      headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        if (!r.ok) {
          var err = new Error("HTTP " + r.status);
          err.serverMessage = data && (data.message || data.error);
          throw err;
        }
        return data;
      });
    }).then(function (data) {
      render(data);
      say(sub.name + " options saved. They take effect from your next login to the game.");
    }).catch(function (e) {
      if (lastData) render(lastData);
      var what = sub.lower || sub.name.toLowerCase();
      say(e.serverMessage ? "Could not save the " + what + " options: " + e.serverMessage : "Could not save the " + what + " options. Try again in a moment.", true);
    });
  }

  function render(data) {
    lastData = data;
    list.innerHTML = "";
    preList.innerHTML = "";
    byId = {};
    var features = data.features || [];
    var slots = [];
    var numbersRow = null;
    features.forEach(function (f) {
      byId[f.id] = f;
      var row = featureRow(f);
      if (f.id === "damageNumbers") numbersRow = row;
      if (f.preReleaseOnly) {
        preList.appendChild(row);
        if (f.preReleaseSlot && slots.indexOf(f.preReleaseSlot) < 0) slots.push(f.preReleaseSlot);
      } else {
        list.appendChild(row);
      }
    });
    // "Show sharpness hits left": its own line, right under Damage numbers (or at the end of its section).
    var sh = data.sharpness;
    if (sh && typeof sh === "object") {
      var shRow = featureRow({ id: "sharpnessHitsLeft", name: sh.name || "Show sharpness hits left", description: sh.description || "",
        minPatch: sh.minPatch, revealsHiddenInfo: sh.revealsHiddenInfo, enabled: sh.hitsLeft === true, lockedMessage: sh.lockedMessage,
        path: "/sharpness", bodyKey: "hitsLeft" });
      if (numbersRow && !!byId.damageNumbers.preReleaseOnly === !!sh.preReleaseOnly) numbersRow.parentNode.insertBefore(shRow, numbersRow.nextSibling);
      else (sh.preReleaseOnly ? preList : list).appendChild(shRow);
      if (sh.preReleaseOnly && sh.preReleaseSlot && slots.indexOf(sh.preReleaseSlot) < 0) slots.push(sh.preReleaseSlot);
    }
    // "Controller buttons": its own line with a select, at the end of its section.
    var co = data.controller;
    if (co && typeof co === "object") {
      (co.preReleaseOnly ? preList : list).appendChild(controllerRow(co));
      if (co.preReleaseOnly && co.preReleaseSlot && slots.indexOf(co.preReleaseSlot) < 0) slots.push(co.preReleaseSlot);
    }
    if (!features.length) list.appendChild(el("p", "note-text", "No options are available yet."));
    renderExtra(data);
    renderPs3();
    preNote.textContent = (slots.length ? (slots.length > 1 ? "Slots: " : "Slot: ") + slots.join(", ") + ". " : "")
      + "These work only on a pre-release patch on the Test land.";
    place();
  }

  // The Keys and Viewer options parts sit in the pre-release section when every feature they belong to is pre-release only.
  function inPre(ids) {
    var any = false;
    for (var i = 0; i < ids.length; i++) {
      if (!byId[ids[i]]) continue;
      if (!byId[ids[i]].preReleaseOnly) return false;
      any = true;
    }
    return any;
  }

  function place() {
    var anchor = preBox;
    [[keysBox, ["quickRetire", "skipCompleteWait", "quickTalk"]], [viewerBox, ["iframeViewer"]]].forEach(function (p) {
      if (inPre(p[1])) preBox.appendChild(p[0]);
      else if (p[0].parentNode === preBox) anchor.parentNode.insertBefore(p[0], anchor);
    });
    // After a move back the two parts must keep their order: keys, then viewer.
    if (keysBox.parentNode === viewerBox.parentNode && keysBox.compareDocumentPosition(viewerBox) & 2) {
      keysBox.parentNode.insertBefore(keysBox, viewerBox);
    }
    preBox.hidden = !(preList.firstChild || (keysBox.parentNode === preBox && !keysBox.hidden)
      || (viewerBox.parentNode === preBox && !viewerBox.hidden));
  }

  /* ---- Chat bubbles, game options panel, crash and usage data (users.qol_extra) ---- */
  var REBIND_PADS = [["default", "Default (where the game has them)"], ["l3", "L3 (LS)"], ["r3", "R3 (RS)"], ["select", "Select (View)"], ["start", "Start (Menu)"],
    ["l1", "L1 (LB)"], ["r1", "R1 (RB)"], ["l2", "L2 (LT)"], ["r2", "R2 (RT)"], ["triangle", "Triangle (Y)"], ["circle", "Circle (B)"], ["cross", "Cross (A)"],
    ["square", "Square (X)"], ["dpad_up", "D-pad up"], ["dpad_down", "D-pad down"], ["dpad_left", "D-pad left"], ["dpad_right", "D-pad right"], ["none", "No pad button"]];
  var REBIND_KEYS = [["none", "None"], ["mouse_middle", "Mouse middle"], ["wheel_up", "Mouse wheel up"], ["wheel_down", "Mouse wheel down"], ["q", "Q"], ["e", "E"],
    ["r", "R"], ["t", "T"], ["f", "F"], ["g", "G"], ["z", "Z"], ["x", "X"], ["c", "C"], ["v", "V"], ["b", "B"], ["tab", "Tab"], ["caps_lock", "Caps Lock"]];
  var REBIND_ROWS = [["select", "Select button actions", "Select: key or mouse"], ["l3", "L3 actions", "L3: key or mouse"], ["r3", "R3 actions", "R3: key or mouse"]];

  // Controller and key rebinds (users.qol_rebind): every change sends all three rows, both parts.
  function rebindPart(data, takes) {
    var r = data.rebind;
    if (!r || typeof r !== "object") return;   // an older API
    var part = extraPart("Controller and key rebinds");
    if (data.rebindStored === false) part.appendChild(el("p", "note-text qol-rebind-note", "Until you change these here or in the game, each PC keeps its own choice."));
    part.appendChild(el("p", "note-text", "Moves every action the game ties to the Select, L3 or R3 button to another pad button, and can add a key or mouse button for them. The same rows are in the in-game panel's Controls tab (Ctrl+F10); a change here reaches the game at your next login."));
    var box = el("div", "qol-sub");
    box.id = "qol-rb-options";
    var selects = [];
    var sub = { path: "rebind", name: "Controller and key rebinds" };
    function send(input) {
      var body = {};
      selects.forEach(function (s) {
        body[s.row] = body[s.row] || {};
        body[s.row][s.part] = s.input.value;
      });
      saveSub(sub, input, body);
    }
    REBIND_ROWS.forEach(function (row) {
      var v = r[row[0]] && typeof r[row[0]] === "object" ? r[row[0]] : {};
      [["pad", row[1], REBIND_PADS, "default"], ["key", row[2], REBIND_KEYS, "none"]].forEach(function (p) {
        var input = viewerSelect(box, "qol-rb-" + row[0] + "-" + p[0], p[1], p[2], pick(p[2], v[p[0]], p[3]));
        selects.push({ row: row[0], part: p[0], input: input });
        input.addEventListener("change", function () { send(input); });
      });
    });
    part.appendChild(box);
    part.appendChild(el("p", "note-text", takes));
  }

  function extraSwitch(parent, id, name, help, checked, onChange) {
    var row = el("div", "qol-item");
    var label = el("label", "qol-label");
    var box = el("input");
    box.type = "checkbox";
    box.setAttribute("role", "switch");
    box.id = id;
    box.checked = checked;
    label.htmlFor = id;
    label.appendChild(box);
    label.appendChild(el("span", "qol-name", name));
    row.appendChild(label);
    if (help) row.appendChild(el("p", "note-text qol-desc", help));
    box.addEventListener("change", function () { onChange(box); });
    parent.appendChild(row);
    return row;
  }

  function extraPart(title) {
    var part = el("div", "qol-keys");
    part.appendChild(el("h3", "", title));
    extraBox.appendChild(part);
    return part;
  }

  function renderExtra(data) {
    extraBox.innerHTML = "";
    var chat = data.chatBubbles;
    var takes = "Takes effect at your next login; changes made in the game are saved here.";
    if (!chat || typeof chat !== "object") {   // an older API: only the guide window, when the answer has it
      guidePart(data, takes);
      extraBox.hidden = !extraBox.firstChild;
      return;
    }
    extraBox.hidden = false;

    if (data.extraStored === false) extraBox.appendChild(el("p", "note-text qol-extra-note", "Until you change these here or in the game, each PC keeps its own choice."));
    var part = extraPart("Chat bubbles");
    if (onPs3("chatBubbles")) mark(part.firstChild);
    var row = extraSwitch(part, "qol-cb-on", "Chat bubbles", "Chat lines over the hunters' heads, in town and in quests.", chat.on !== false, function (box) {
      saveSub(CHAT, box, { on: box.checked });
    });
    row.appendChild(subOptions({}, CHAT, chat));
    part.appendChild(el("p", "note-text", takes));

    var panel = data.panel && typeof data.panel === "object" ? data.panel : {};
    part = extraPart("Game options panel");
    var panelSub = { path: "panel", name: "Game options panel" };
    var openKey = parse(panel.openKey);
    var keyRow = el("div", "qol-item");
    picker(keyRow, "Open the panel", function () { return openKey; }, function (k) {
      openKey = k;
      saveSub(panelSub, keyRow.querySelector(".qol-key-btn"), { openKey: fmt(k) || null });
    }, "The in-game panel, opened with Ctrl+F10 unless you pick another key. Default sets it back.", false, { none: "Ctrl+F10", clear: "Default" });
    part.appendChild(keyRow);
    extraSwitch(part, "qol-panel-combo", "Open with View + Start", "Hold a controller's View/Select and Start for a second.", panel.controllerCombo !== false, function (box) {
      saveSub(panelSub, box, { controllerCombo: box.checked });
    });
    part.appendChild(el("p", "note-text", takes));

    var tel = data.telemetry && typeof data.telemetry === "object" ? data.telemetry : {};
    part = extraPart("Crash and usage data");
    row = extraSwitch(part, "qol-telemetry", "Send crash and usage data", "On by default. Sends crash reports and a short health report every few minutes so we can fix bugs; local logs are always written. ", tel.send !== false, function (box) {
      saveSub({ path: "telemetry", name: "Crash and usage data" }, box, { send: box.checked });
    });
    var help = row.querySelector(".qol-desc");
    var more = el("a", "", "What is sent");
    more.href = "/diagnostics-data.html";
    help.appendChild(more);
    if (tel.chosen === false) row.appendChild(el("p", "note-text qol-telemetry-note", "Not chosen yet: on, and the game asks once."));
    part.appendChild(el("p", "note-text", takes));
    rebindPart(data, takes);
    guidePart(data, takes);
  }

  // The in-game guide window (users.qol_guide): mode and size, each change sends only its key to PUT .../guide.
  var GUIDE = { key: "guide", path: "guide", prefix: "qol-guide-", name: "Guide window", fields: [
    { id: "mode", type: "select", label: "Guide window", options: [["auto", "Auto"], ["on", "On"], ["off", "Off"]], fallback: "auto",
      hint: "Your next step in a small window in town. Auto: while you are new (before G Rank, or a new character)." },
    { id: "size", type: "select", label: "Guide size", options: [["normal", "Normal"], ["small", "Small"], ["large", "Large"]], fallback: "normal" }
  ] };
  function guidePart(data, takes) {
    var g = data.guide;
    if (!g || typeof g !== "object") return;   // an API before the guide window (no "guide" in the answer)
    var part = extraPart("Guide window");
    if (onPs3("guide")) mark(part.firstChild);
    part.appendChild(subOptions({}, GUIDE, g));
    part.appendChild(el("p", "note-text", takes));
  }

  /* ---- PlayStation 3 (users.qol_ps3, users.qol_ps3_meter): the PC's words, from the game's own panel ---- */
  function sounds(first, last) {
    return [["default", "Default: " + first], ["notice", "Notice (0x30)"], ["message", "Message (0x31)"], ["rank", "Rank (0x72)"], ["rank2", "Rank 2 (0x73)"],
      ["0x36", "0x36"], ["0x5d", "0x5d"], ["0x9b", "0x9b"], ["0x4e", "0x4e"], ["0x20", "0x20"], ["0x71", "0x71"],
      ["menuOpen", "Menu open (0x11)"], ["confirm", "Confirm (0x13)"], last];
  }
  var PS3_PARTS = [
    { key: "bounty", title: "Bounties", path: "ps3", prefix: "qol-ps3-bounty-", name: "PlayStation 3", lower: "PlayStation 3", fields: [
      { id: "popups", type: "check", label: "Bounty popups", hint: "A badge earned or a bounty done shows at the top of the screen in town. Off: a chat line instead." },
      { id: "size", type: "select", label: "Bounty size", options: [["normal", "Normal"], ["small", "Small"], ["large", "Large"]], fallback: "normal", hint: "Size of the bounty list beside the Start menu and of the popups." },
      { id: "popupSound", type: "select", label: "Popup sound", options: sounds("Notice (0x30)", ["off", "Off"]), fallback: "default", hint: "One of the game's own sounds, at your sound effect volume." },
      { id: "goldSound", type: "select", label: "Gold and Frontier sound", options: sounds("Rank (0x72)", ["same", "Same"]), fallback: "default", hint: "The sound for Gold and Frontier badges. Same: the Popup sound." },
      { id: "menuButton", type: "select", label: "Bounty menu button", options: [["r1", "R1"], ["l1", "L1"], ["triangle", "Triangle"], ["r3", "R3"], ["l3", "L3"], ["none", "Off"]], fallback: "r1", hint: "The button that moves you into the bounty menu beside the Start menu." }
    ] },
    { key: "meter", title: "Damage meter", path: "ps3", prefix: "qol-ps3-meter-", name: "PlayStation 3", lower: "PlayStation 3", fields: [
      { id: "smallMonsters", type: "select", label: "Small monsters", options: [["auto", "Auto"], ["show", "Show"], ["hide", "Hide"]], fallback: "auto", hint: "Auto: small monsters only while 2 or fewer monsters were hit, then large ones only. Hide: never." },
      { id: "questSummary", type: "check", label: "Show quest summary", hint: "The meter's summary mid-screen after a quest. Off: the corner meter stays. The Start menu closes it." }
    ] },
    { key: "camera", title: "Free camera", path: "ps3", prefix: "qol-ps3-camera-", name: "PlayStation 3", lower: "PlayStation 3", fields: [
      { id: "freeCamera", type: "check", label: "Free camera", hint: "Hold L3 + R3 for half a second to fly, and again to land. Start locks the camera, Select hides the UI. Off in Cup and VS quests." },
      { id: "flySpeed", type: "select", num: true, label: "Flying speed", options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return [n, String(n)]; }), fallback: 4, hint: "The speed it starts with. While flying, D-pad up and down change it." }
    ] }
  ];
  function hidePs3() {
    if (ps3Box) ps3Box.hidden = true;
    if (ps3Legend) ps3Legend.hidden = true;
  }
  function renderPs3() {
    var p = ps3();
    if (ps3Legend) ps3Legend.hidden = !p;
    if (!ps3Box) return;
    clearFold(ps3Box);
    ps3Box.hidden = !p;
    if (!p) return;
    if (p.bounty && lastData.guide) ps3Box.appendChild(el("p", "note-text", "The guide window's mode and size above count for the PS3 too."));
    PS3_PARTS.forEach(function (sub) {
      if (!p[sub.key]) return;
      var group = el("div", "qol-keys-group");
      group.appendChild(el("h4", "qol-key-name", sub.title));
      group.appendChild(subOptions({}, sub, p[sub.key]));
      ps3Box.appendChild(group);
    });
    ps3Box.appendChild(el("p", "note-text", "Takes effect at your next login on the PS3, or when you change land."));
  }

  /* ---- Keys ---- */
  var NAMED = { Insert: 1, Delete: 1, Home: 1, End: 1, PageUp: 1, PageDown: 1 };
  var keyState = null;   // { retire, mode, carts, skip, talk: [5] }, each key {key, ctrl, shift, alt} or null
  var capturing = null;  // the picker waiting for a key: { btn, set }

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

  function cartsValue(v) {
    v = parseInt(v, 10);
    return v >= 1 && v <= 3 ? v : 1;
  }

  function stopCapture() {
    if (!capturing) return;
    capturing.btn.classList.remove("capturing");
    capturing.btn.textContent = fmt(capturing.get()) || capturing.none;
    capturing = null;
  }

  function onCaptureKey(e) {
    if (!capturing) return;
    var code = e.code || "";
    if (/^(Control|Shift|Alt)(Left|Right)$/.test(code) || e.key === "Control" || e.key === "Shift" || e.key === "Alt") return;
    e.preventDefault();
    e.stopPropagation();
    if (code === "Escape" || e.key === "Escape") { stopCapture(); return; }
    var name = nameFromCode(code);
    if (!name) {
      capturing.btn.textContent = "Press a key…";
      say("That key cannot be used. Use F1-F12, a letter, a digit, a number pad digit, Insert, Delete, Home, End, Page Up or Page Down.", true);
      return;
    }
    var target = capturing;
    target.set({ key: name, ctrl: !!e.ctrlKey, shift: !!e.shiftKey, alt: !!e.altKey });
    stopCapture();
    say("");
  }
  document.addEventListener("keydown", onCaptureKey, true);

  // opts: {none: text of an empty key, clear: text of the clear button}
  function picker(parent, label, get, set, hint, locked, opts) {
    var none = opts && opts.none || "None";
    var row = el("div", "qol-key-row");
    var id = "qol-key-" + label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    row.appendChild(el("span", "qol-key-name", label));
    var btn = el("button", "btn btn-secondary btn-small qol-key-btn", fmt(get()) || none);
    btn.type = "button";
    btn.id = id;
    var clear = el("button", "btn btn-secondary btn-small qol-key-clear", opts && opts.clear || "Clear");
    clear.type = "button";
    clear.id = id + "-clear";
    btn.addEventListener("click", function () {
      var was = capturing;
      stopCapture();
      if (was && was.btn === btn) return;
      capturing = { btn: btn, get: get, none: none, set: function (k) { set(k); btn.textContent = fmt(k) || none; } };
      btn.classList.add("capturing");
      btn.textContent = "Press a key…";
      say("");
    });
    btn.addEventListener("blur", function () { if (capturing && capturing.btn === btn) stopCapture(); });
    clear.addEventListener("click", function () {
      stopCapture();
      set(null);
      btn.textContent = none;
      say("");
    });
    if (locked) { btn.disabled = true; clear.disabled = true; }
    row.appendChild(btn);
    row.appendChild(clear);
    parent.appendChild(row);
    if (hint) parent.appendChild(el("p", "note-text", hint));
  }

  // The Keys and Viewer options parts are folds (<details>): a redraw keeps their <summary>.
  function clearFold(box) {
    var summary = box.querySelector("summary");
    box.innerHTML = "";
    if (summary) box.appendChild(summary);
  }

  function renderKeys(k) {
    capturing = null;
    clearFold(keysBox);
    if (!k) { keysBox.hidden = true; return; }
    var talk = [];
    for (var i = 0; i < 5; i++) talk.push(parse((k.talkKeys || [])[i]));
    keyState = {
      retire: parse(k.retireKey),
      mode: k.retireOnDeath === "cart" || k.retireOnDeath === "health" ? k.retireOnDeath : "off",
      carts: cartsValue(k.retireCarts),
      skip: parse(k.skipWaitKey),
      talk: talk
    };
    keysBox.hidden = false;
    if (!keysBox.querySelector("summary")) keysBox.appendChild(el("h3", "", "Keys"));

    if (ps3()) keysBox.appendChild(el("p", "note-text qol-on-ps3", "Keyboard keys are for the PC. The PS3's buttons are fixed: see Quick retire, Skip the quest-complete wait and Remote talk above."));

    var lock1 = lockOf("quickRetire"), lock2 = lockOf("skipCompleteWait"), lock3 = lockOf("quickTalk");
    var g1 = el("div", "qol-keys-group");
    picker(g1, "Retire key", function () { return keyState.retire; }, function (v) { keyState.retire = v; }, "", lock1);
    var modeRow = el("div", "field");
    var modeLabel = el("label", "", "Retire on death");
    modeLabel.htmlFor = "qol-retire-mode";
    var mode = el("select");
    mode.id = "qol-retire-mode";
    [["off", "Off"], ["cart", "When I cart"], ["health", "When my health reaches 0"]].forEach(function (o) {
      var opt = el("option", "", o[1]);
      opt.value = o[0];
      mode.appendChild(opt);
    });
    mode.value = keyState.mode;
    mode.disabled = !!lock1;
    modeRow.appendChild(modeLabel);
    modeRow.appendChild(mode);
    g1.appendChild(modeRow);
    var cartsRow = el("div", "field");
    var cartsLabel = el("label", "", "Retire after N carts");
    cartsLabel.htmlFor = "qol-retire-carts";
    var carts = el("select");
    carts.id = "qol-retire-carts";
    for (var n = 1; n <= 3; n++) {
      var co = el("option", "", String(n));
      co.value = String(n);
      carts.appendChild(co);
    }
    carts.value = String(keyState.carts);
    carts.disabled = !!lock1;
    cartsRow.appendChild(cartsLabel);
    cartsRow.appendChild(carts);
    cartsRow.hidden = keyState.mode !== "cart";
    g1.appendChild(cartsRow);
    mode.addEventListener("change", function () {
      keyState.mode = mode.value;
      cartsRow.hidden = mode.value !== "cart";
    });
    carts.addEventListener("change", function () { keyState.carts = cartsValue(carts.value); });
    if (lock1) g1.appendChild(el("p", "note-text qol-locked", lock1));
    keysBox.appendChild(g1);

    var g2 = el("div", "qol-keys-group");
    picker(g2, "Skip-wait key", function () { return keyState.skip; }, function (v) { keyState.skip = v; }, "No key: always skip", lock2);
    if (lock2) g2.appendChild(el("p", "note-text qol-locked", lock2));
    keysBox.appendChild(g2);

    var g3 = el("div", "qol-keys-group");
    for (var t = 0; t < 5; t++) {
      (function (idx) {
        picker(g3, "Remote talk key " + (idx + 1), function () { return keyState.talk[idx]; }, function (v) { keyState.talk[idx] = v; }, "", lock3);
      })(t);
    }
    var talkHint = el("p", "note-text", "In the game, target the NPC or object and press Shift + the key to remember it (saved on that PC). The key alone then opens the talk, in town. ");
    var talkGuide = el("a", null, "How remote talk works");
    talkGuide.href = "/guide-game-options.html#remote-talk";
    talkHint.appendChild(talkGuide);
    g3.appendChild(talkHint);
    if (lock3) g3.appendChild(el("p", "note-text qol-locked", lock3));
    keysBox.appendChild(g3);

    var actions = el("div", "qol-keys-actions");
    var saveBtn = el("button", "btn btn-primary btn-small", "Save keys");
    saveBtn.type = "button";
    saveBtn.id = "qol-keys-save";
    saveBtn.addEventListener("click", function () { saveKeys(saveBtn); });
    saveBtn.disabled = !!(lock1 && lock2 && lock3);
    actions.appendChild(saveBtn);
    keysBox.appendChild(actions);
  }

  /* ---- Viewer options ---- */
  var VIEWER_BOXES = [["iframeBar", "Iframe bar"], ["iframeCount", "Iframe count"], ["hitstopBar", "Hitstop bar"], ["hitIndicator", "Hit indicator"]];
  var VIEWER_POSITIONS = [["top", "Top"], ["center", "Centre"], ["bottom", "Bottom"], ["left", "Left"]];
  var VIEWER_SIZES = [["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["huge", "Huge"]];

  function pick(list, value, fallback) {
    for (var i = 0; i < list.length; i++) if (list[i][0] === value) return value;
    return fallback;
  }

  function viewerSelect(parent, id, label, options, value) {
    var row = el("div", "field");
    var l = el("label", "", label);
    l.htmlFor = id;
    var sel = el("select");
    sel.id = id;
    options.forEach(function (o) {
      var opt = el("option", "", o[1]);
      opt.value = o[0];
      sel.appendChild(opt);
    });
    sel.value = value;
    row.appendChild(l);
    row.appendChild(sel);
    parent.appendChild(row);
    return sel;
  }

  function renderViewer(data) {
    clearFold(viewerBox);
    var has = (data.features || []).some(function (f) { return f.id === "iframeViewer"; });
    var v = data.viewer;
    if (!has || !v || typeof v !== "object") { viewerBox.hidden = true; return; }
    viewerBox.hidden = false;
    var viewerLock = lockOf("iframeViewer");
    if (!viewerBox.querySelector("summary")) viewerBox.appendChild(el("h3", "", "Viewer options"));
    viewerBox.appendChild(el("p", "note-text", "What the iframe viewer draws, where and how big. They apply while the Iframe viewer switch is on." + (onPs3("iframeViewer") ? " On the PS3 too." : "")));
    var boxes = {};
    var checks = el("div", "qol-viewer-checks");
    VIEWER_BOXES.forEach(function (b) {
      var label = el("label", "qol-label");
      var box = el("input");
      box.type = "checkbox";
      box.id = "qol-viewer-" + b[0];
      box.checked = v[b[0]] !== false;
      box.disabled = !!viewerLock;
      label.htmlFor = box.id;
      label.appendChild(box);
      label.appendChild(el("span", "qol-name", b[1]));
      checks.appendChild(label);
      boxes[b[0]] = box;
    });
    viewerBox.appendChild(checks);
    var position = viewerSelect(viewerBox, "qol-viewer-position", "Position", VIEWER_POSITIONS, pick(VIEWER_POSITIONS, v.position, "top"));
    var size = viewerSelect(viewerBox, "qol-viewer-size", "Size", VIEWER_SIZES, pick(VIEWER_SIZES, v.size, "normal"));
    var actions = el("div", "qol-keys-actions");
    var saveBtn = el("button", "btn btn-primary btn-small", "Save viewer options");
    saveBtn.type = "button";
    saveBtn.id = "qol-viewer-save";
    saveBtn.addEventListener("click", function () {
      var body = {};
      VIEWER_BOXES.forEach(function (b) { body[b[0]] = boxes[b[0]].checked; });
      body.position = position.value;
      body.size = size.value;
      saveViewer(saveBtn, body);
    });
    position.disabled = !!viewerLock;
    size.disabled = !!viewerLock;
    saveBtn.disabled = !!viewerLock;
    actions.appendChild(saveBtn);
    if (viewerLock) viewerBox.appendChild(el("p", "note-text qol-locked", viewerLock));
    viewerBox.appendChild(actions);
  }

  function saveViewer(btn, body) {
    btn.disabled = true;
    say("Saving.");
    fetch(API + "/api/account/qol/viewer", {
      method: "PUT",
      headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        if (!r.ok) {
          var err = new Error("HTTP " + r.status);
          err.serverMessage = data && (data.message || data.error);
          throw err;
        }
        return data;
      });
    }).then(function (data) {
      render(data);
      renderKeys(data.keys);
      renderViewer(data);
      place();
      say("Viewer options saved. They take effect from your next login to the game.");
    }).catch(function (e) {
      btn.disabled = false;
      say(e.serverMessage ? "Could not save the viewer options: " + e.serverMessage : "Could not save the viewer options. Try again in a moment.", true);
    });
  }

  // The same checks as the API (rules 2-4); returns a message, or "" when all is well.
  function keyProblem() {
    var all = [["Retire key", keyState.retire], ["Skip-wait key", keyState.skip]];
    for (var i = 0; i < 5; i++) all.push(["Remote talk key " + (i + 1), keyState.talk[i]]);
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

  function saveKeys(btn) {
    stopCapture();
    var problem = keyProblem();
    if (problem) { say(problem, true); return; }
    var body = {
      retireKey: fmt(keyState.retire) || null,
      retireOnDeath: keyState.mode,
      retireCarts: keyState.mode === "cart" ? keyState.carts : 1,
      skipWaitKey: fmt(keyState.skip) || null,
      talkKeys: keyState.talk.map(function (k) { return fmt(k) || null; })
    };
    btn.disabled = true;
    say("Saving.");
    fetch(API + "/api/account/qol/keys", {
      method: "PUT",
      headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        if (!r.ok) {
          var err = new Error("HTTP " + r.status);
          err.serverMessage = data && (data.message || data.error);
          throw err;
        }
        return data;
      });
    }).then(function (data) {
      render(data);
      renderKeys(data.keys);
      renderViewer(data);
      place();
      say("Keys saved. They take effect from your next login to the game.");
    }).catch(function (e) {
      btn.disabled = false;
      say(e.serverMessage ? "Could not save the keys: " + e.serverMessage : "Could not save the keys. Try again in a moment.", true);
    });
  }

  // feature.path / feature.bodyKey: a line that is not a flags bit (sharpness: PUT /api/account/qol/sharpness {hitsLeft}).
  function save(feature, box) {
    var body = {};
    body[feature.bodyKey || feature.id] = box.checked;
    box.disabled = true;
    say("Saving.");
    fetch(API + "/api/account/qol" + (feature.path || ""), {
      method: "PUT",
      headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) {
        if (!r.ok) {
          var err = new Error("HTTP " + r.status);
          err.serverMessage = data && (data.message || data.error);
          throw err;
        }
        return data;
      });
    }).then(function (data) {
      render(data);
      say("Saved. " + feature.name + " is " + (box.checked ? "on" : "off") + " from your next login to the game.");
    }).catch(function (e) {
      box.checked = !box.checked;
      box.disabled = false;
      say(e.serverMessage || "Could not save. Try again in a moment.", true);
    });
  }

  // refresh: a reload after the channel changed; the card stays as it is when the call fails.
  function load(refresh) {
    if (!token()) {
      say("Sign in to change your game options.");
      list.innerHTML = ""; preList.innerHTML = ""; preBox.hidden = true; keysBox.hidden = true; viewerBox.hidden = true; extraBox.hidden = true;
      hidePs3();
      return;
    }
    fetch(API + "/api/account/qol", { headers: { Authorization: "Bearer " + token() }, cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).then(function (data) {
        render(data);
        renderKeys(data.keys);
        renderViewer(data);
        place();
        // A playtester on a pre-release patch sees its options open; everyone else gets the fold closed.
        if (!refresh && String(data.channel || "").indexOf("pre:") === 0) preBox.open = true;
      })
      .catch(function () {
        if (refresh) return;
        list.innerHTML = "";
        preList.innerHTML = "";
        preBox.hidden = true;
        keysBox.hidden = true;
        viewerBox.hidden = true;
        extraBox.hidden = true;
        hidePs3();
        say("Your game options could not be loaded right now.", true);
      });
  }

  document.addEventListener("hvmhfz:patch-channel", function () { load(true); });

  if (window.HvSubtabs) window.HvSubtabs.whenOpen(list, function () { load(false); });
  else load(false);
})();
