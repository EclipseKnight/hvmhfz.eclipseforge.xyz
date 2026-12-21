/* Admin: one custom quest in full (admin.html #quest-detail, opened by Details in js/admin-quests.js).

   - What the row says, with the dates, who sees it in game and the quest id in game (65000 + submission id).
   - Move: a status from the API's move table (GET /api/admin/quest-submissions/moves) with a note for the player and a
     two-click confirm; POST /api/admin/quest-submissions/{id}/status (API README "Custom quest admin moves and
     history"). What each move does in game is written under the choice.
   - History: GET .../{id}/history, every status change with who and the note (quests older than the history table
     show their dates only).
   - Contents: GET .../{id}/contents?copy=approved|testing is the API's QuestCodec model of the stored file (the model
     the quest builder edits). It is named here with the builder's own data files (monsters, items, maps, areas,
     objective types, quest-fields.json, the restriction names), so this page decodes nothing itself. Every field the
     model has is listed (the ones not in a section under "Other fields", with quest-fields.json's names), and the raw
     model is in a fold. Both stored files download (GET .../{id}/file?copy=).

   An API from before the moves (404 on any of these) shows what it can and says the rest needs the server update. */
(function () {
  "use strict";

  var DATA = null; // the name tables, loaded on the first Details

  var TICKS_PER_MINUTE = 1800; // body.timeLimit: 30 per second (js/quest-editor.js)
  var TEXTS = ["Title", "Main target", "Sub-target A", "Sub-target B", "Clear condition", "Fail conditions", "Client",
    "Description"];
  /* body.equipment's six records, in file order (API QuestEquipment.SLOTS). */
  var GEAR_SLOTS = ["Legs", "Weapon", "Head", "Chest", "Arms", "Waist"];
  /* Weapon classes of the weapon record's word1 (API README "Weapon and armour limits"); 13 is body.flagsAtC0 bit 6. */
  var WEAPON_CLASSES = ["Great Sword", "Heavy Bowgun", "Hammer", "Lance", "Sword & Shield", "Light Bowgun",
    "Dual Swords", "Long Sword", "Hunting Horn", "Gunlance", "Bow", "Tonfa", "Switch Axe F"];
  /* body.bannedWeaponKinds bit by bit (API QuestCodec.WEAPON_KINDS, the game's names). */
  var WEAPON_KINDS = ["SC", "Evolution", "Master's", "HC", "SP", "RN Gou", "Gou", "Heaven", "Supremacy",
    "G Supremacy", "Burst", "G Rank", "G Level", "Origin", "Other", "Exotic", "Prayer", "Zenith"];
  var FORMS = { 0: "normal", 10: "G form", 11: "Musou form", 16: "Zenith" };
  /* Objective types whose target is an item, not a monster (js/quest-editor.js isItemObjective). */
  var ITEM_OBJECTIVES = { 2: true, 4098: true };

  /* What a move to each status does, in the game and to the dates (API README). */
  var MOVE_HELP = {
    testing: "Back in the author's in-game list only (and their channel's while they are on it), served without item"
      + " rewards. The 14-day expiry starts again. Players who still hold an old public list can start it until"
      + " they reopen the counter, and get no item rewards.",
    pending: "Out of the game, waiting for review. Not counted as testing by the expiry job.",
    approved: "Public for everyone, with the author's rewards. Discord posts a quest only the first time it is"
      + " approved.",
    rejected: "Out of the game. The note tells the author why.",
    retired: "Out of the game for everyone. The Discord post stays."
  };
  var IN_GAME = { approved: "everyone", testing: "its author (and their channel)" };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function when(iso) {
    if (!iso) return "-";
    var d = new Date(iso);
    if (!isNaN(d) && window.HvTime) return HvTime.text(d) || "-";
    return isNaN(d) ? "-" : d.toLocaleString();
  }

  function hex(v, width) {
    if (typeof v !== "number") return String(v);
    var s = (v >>> 0).toString(16);
    while (s.length < (width || 2)) s = "0" + s;
    return "0x" + s;
  }

  function loadData() {
    if (DATA) return DATA;
    function grab(url) {
      return fetch(url).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
    }
    DATA = Promise.all([
      grab("/data/monster-ids.json"), grab("/data/item-ids.json"), grab("/data/map-ids.json"),
      grab("/data/area-ids.json"), grab("/data/objective-types.json"), grab("/data/quest-fields.json?v=2"),
      grab("/data/quest-condition-notes.json?v=2")
    ]).then(function (r) {
      var fields = {};
      ((r[5] || {}).fields || []).forEach(function (f) { fields[f.key] = f; });
      var notes = {};
      ((r[6] || {}).notes || []).forEach(function (n) { notes[n.id] = n.name; });
      return { monsters: r[0] || {}, items: r[1] || {}, maps: r[2] || {}, areas: r[3] || {}, objectives: r[4] || {},
        fields: fields, notes: notes };
    });
    return DATA;
  }

  /* ---- names ---- */

  function monster(d, id) { return d.monsters[String(id)] ? d.monsters[String(id)] + " (" + id + ")" : "Monster " + id; }
  function item(d, id) { return d.items[String(id)] ? d.items[String(id)] + " (" + id + ")" : "Item " + id; }
  /* Area 0 is "no area" in a spawn record; area-ids.json names it "Loading...", the loading screen. */
  function area(d, id) { return id && d.areas[String(id)] ? d.areas[String(id)] + " (" + id + ")" : "Area " + id; }
  function map(d, id) {
    var m = d.maps[String(id)];
    return m && m.name ? m.name + " (" + id + ")" : "Map " + id;
  }
  /** A named value of a quest-fields.json field ("name" of an object value, or the string), else null. */
  function named(d, key, value) {
    var f = d.fields[key];
    var v = f && f.values ? f.values[String(value)] : null;
    if (v && typeof v === "object") v = v.name;
    // Survey counts in the names ("main target only (12,924 files)") are for the builder, not here.
    return v ? String(v).replace(/ \([\d,]+ files[^)]*\)/, "") : null;
  }
  function label(d, key, fallback) {
    var f = d.fields[key];
    var name = f && (f.label || f.name);
    return name || fallback || key;
  }
  function withName(d, key, value) {
    var n = named(d, key, value);
    return n ? n + " (" + value + ")" : String(value);
  }
  /** Game text: colour codes (~C05) left out for reading; the raw text is in the model fold. */
  function gameText(t) {
    return t ? String(t).replace(/~C\d\d/g, "") : "";
  }
  function bits(value, names) {
    var out = [];
    names.forEach(function (n, i) { if (value & (1 << i)) out.push(n); });
    return out;
  }

  /* ---- building blocks ---- */

  function facts(pairs) {
    var dl = el("dl", "aq-facts");
    pairs.forEach(function (p) {
      if (!p) return;
      dl.appendChild(el("dt", null, p[0]));
      var dd = el("dd");
      if (p[1] instanceof Node) dd.appendChild(p[1]); else dd.textContent = p[1] === null || p[1] === undefined || p[1] === "" ? "-" : String(p[1]);
      dl.appendChild(dd);
    });
    return dl;
  }

  function table(head, rows, empty) {
    if (!rows.length) return el("p", "note-text", empty || "None.");
    var wrap = el("div", "table-wrap");
    var t = el("table", "data-table aq-table");
    var tr = el("tr");
    head.forEach(function (h) { tr.appendChild(el("th", null, h)); });
    var thead = el("thead");
    thead.appendChild(tr);
    t.appendChild(thead);
    var tbody = el("tbody");
    rows.forEach(function (r) {
      var row = el("tr");
      r.forEach(function (c) { row.appendChild(c instanceof Node ? (function () { var td = el("td"); td.appendChild(c); return td; })() : el("td", null, c)); });
      tbody.appendChild(row);
    });
    t.appendChild(tbody);
    wrap.appendChild(t);
    return wrap;
  }

  function section(title) {
    var s = el("section", "aq-section");
    s.appendChild(el("h4", "aq-h", title));
    return s;
  }

  /* ---- the contents, from the model ---- */

  function objectiveText(d, o) {
    if (!o || !o.type) return null;
    var type = d.objectives[String(o.type)] || named(d, "body.objective0.type", o.type) || "Type " + o.type;
    var target = ITEM_OBJECTIVES[o.type] ? item(d, o.target) : (o.target ? monster(d, o.target) : "-");
    return type + ": " + o.count + " × " + target;
  }

  function seasonText(v) {
    if (typeof v !== "number") return "-";
    var time = (v & 0x18) === 0x18 ? "day and night" : v & 0x08 ? "day" : v & 0x10 ? "night" : "no time of day";
    var seasons = bits(v & 7, ["breeding", "warm", "cold"]);
    return time + ", " + (seasons.length ? seasons.join(" + ") + " season" : "no season");
  }

  function rankText(b) {
    var parts = ["join from HR " + b.rank];
    if (typeof b.joinRankMax === "number" && b.joinRankMax) parts.push("join up to " + b.joinRankMax);
    if (typeof b.postRankMin === "number" && b.postRankMin) parts.push("post from " + b.postRankMin);
    if (typeof b.postRankMax === "number" && b.postRankMax) parts.push("post up to " + b.postRankMax);
    return parts.join(", ") + (b.questClass === 7 ? " (G rank quest: G rank needed)" : "");
  }

  function playersText(v) {
    var n = (v || 0) & 7;
    return n === 1 ? "solo" : "up to " + (n || 4) + " hunters";
  }

  /** The forced equipment and the limits (API README "Weapon and armour limits"). */
  function gearRows(d, b) {
    var rows = [];
    (b.equipment || []).forEach(function (p, i) {
      if (!p) return;
      var inForce = (p.word1 & 0x8000) !== 0 && (p.piece & 0x4000) === 0;
      var text;
      if (inForce) {
        var decos = [p.word1, p.word2, p.word3].map(function (w) { return w & 0x7fff; }).filter(Boolean);
        text = "forced piece " + (p.piece & 0x3fff) + (i === 1 && (p.piece & 0x8000) ? " (gunner)" : "")
          + (decos.length ? ", decorations " + decos.map(function (x) { return item(d, x); }).join(", ") : "");
      } else {
        var limits = [];
        if (p.piece) limits.push("rarity " + p.piece + " at most");
        if (i === 1 && p.word1) limits.push("no " + bits(p.word1 & 0x1fff, WEAPON_CLASSES).join(", "));
        if (i === 1 && (b.flagsAtC0 & 0x40)) limits.push("no Magnet Spike");
        if (!limits.length) return;
        text = limits.join("; ");
      }
      rows.push([GEAR_SLOTS[i] || "Slot " + i, text]);
    });
    if (b.bannedWeaponKinds) rows.push(["Weapon kinds", "no " + bits(b.bannedWeaponKinds, WEAPON_KINDS).join(", ")]);
    if (b.listFlags & 0x40) rows.push(["Guild Poogie", "skills off for the quest"]);
    return rows;
  }

  /** Every scalar of header and body not shown in a section, with its quest-fields.json name. */
  var SHOWN = {
    header: ["pointers", "monsterSize", "sizeClass", "monsterLevel", "objective0Points", "fallbackPoints",
      "objective1Points", "objective2Points", "questClass"],
    body: ["level", "questClass", "maxHunters", "zenny", "rewardMoney", "objective1Money", "objective2Money",
      "timeLimit", "mapId", "conditionNote", "objective0", "objective1", "objective2", "objectiveMode", "rank",
      "postRankMin", "postRankMax", "joinRankMax", "fourthObjectiveType", "fourthObjectiveTarget",
      "fourthObjectiveCount", "iconLabelId", "iconLabelCount", "monsterVariants", "equipment", "rewardFlag",
      "previewItems", "bannedWeaponKinds", "seasonFlags", "faintPenalty"]
  };
  var HEX_FIELDS = { flags: 8, flagByte: 2, listFlags: 2, variantFlags1: 2, variantFlags2: 2, variantFlags3: 2,
    flagsAtC0: 8, seasonFlags: 2 };

  function otherFields(d, m) {
    var rows = [];
    ["header", "body"].forEach(function (part) {
      var obj = m[part] || {};
      Object.keys(obj).forEach(function (k) {
        if (SHOWN[part].indexOf(k) !== -1) return;
        var v = obj[k];
        var text = Array.isArray(v) ? v.join(", ") : v && typeof v === "object" ? JSON.stringify(v)
          : HEX_FIELDS[k] ? hex(v, HEX_FIELDS[k]) + " (" + v + ")" : String(v);
        rows.push([label(d, part + "." + k, part + "." + k), part + "." + k, text]);
      });
    });
    return rows;
  }

  function renderContents(box, d, answer) {
    box.textContent = "";
    if (answer.error || !answer.model) {
      box.appendChild(el("p", "note-text", answer.error || "No decoded contents."));
      return;
    }
    var m = answer.model, h = m.header || {}, b = m.body || {};

    var text = section("Text");
    text.appendChild(facts((m.texts || []).map(function (t, i) {
      var n = el("span", "aq-text", gameText(t.text));
      return [TEXTS[t.index !== undefined ? t.index : i] || "Text " + i, n];
    })));
    box.appendChild(text);

    var quest = section("Quest");
    var start = (m.startAreas || [])[0];
    quest.appendChild(facts([
      ["Quest class", withName(d, "body.questClass", b.questClass)],
      ["Stars", b.level],
      ["Map", map(d, b.mapId)],
      ["Start area", start ? area(d, start.areaId) : "-"],
      ["Base camp (map record)", m.map ? area(d, m.map.areaId) : "-"],
      ["Time and season", seasonText(b.seasonFlags)],
      ["Time limit", Math.round((b.timeLimit || 0) / TICKS_PER_MINUTE) + " minutes (" + b.timeLimit + ")"],
      ["Hunters", playersText(b.maxHunters)],
      ["Rank requirements", rankText(b)],
      ["Restriction", b.conditionNote ? (d.notes[b.conditionNote] || "note " + b.conditionNote) + " (" + b.conditionNote + ")" : "none"],
      b.iconLabelId ? ["Required item", item(d, b.iconLabelId) + " × " + b.iconLabelCount] : null,
      ["Targets to clear", withName(d, "body.objectiveMode", b.objectiveMode)],
      ["Main target", objectiveText(d, b.objective0) || "none"],
      ["Sub-target A", objectiveText(d, b.objective1) || "none"],
      ["Sub-target B", objectiveText(d, b.objective2) || "none"],
      b.fourthObjectiveType ? ["Fail objective", objectiveText(d, { type: b.fourthObjectiveType, target: b.fourthObjectiveTarget, count: b.fourthObjectiveCount })] : null
    ]));
    box.appendChild(quest);

    var mon = section("Monsters");
    mon.appendChild(facts([
      ["Strength (level row)", withName(d, "header.monsterLevel", h.monsterLevel)
        + ". HP and attack come from the game's stat table for this row; the file holds no HP."],
      ["Size", h.monsterSize + "% (spread " + withName(d, "header.sizeClass", h.sizeClass) + ")"]
    ]));
    // The form of large monster slot i is body.monsterVariants[i], slot i being the first area's monster id list.
    var slots = ((m.largeSpawnAreas || [])[0] || {}).monsterIds || [];
    var large = [];
    (m.largeSpawnAreas || []).forEach(function (a, ai) {
      (a.spawns || []).forEach(function (s) {
        var slot = slots.indexOf(s.monsterId);
        var form = slot !== -1 && b.monsterVariants ? b.monsterVariants[slot] : 0;
        large.push([monster(d, s.monsterId), String(s.count), area(d, s.areaId),
          FORMS[form] || "form " + form, s.position ? s.position.map(function (x) { return Math.round(x); }).join(", ") : "-",
          String(ai + 1)]);
      });
    });
    mon.appendChild(el("h5", "aq-sub", "Large monsters"));
    mon.appendChild(table(["Monster", "Count", "Area", "Form", "Position", "Record"], large));
    var small = {};
    (m.smallSpawnGroups || []).forEach(function (g) {
      (g.areas || []).forEach(function (a) {
        (a.spawns || []).forEach(function (s) {
          var k = s.monsterId + "@" + s.areaId;
          small[k] = small[k] || [monster(d, s.monsterId), 0, area(d, s.areaId)];
          small[k][1] += s.count;
        });
      });
    });
    mon.appendChild(el("h5", "aq-sub", "Small monsters"));
    mon.appendChild(table(["Monster", "Count", "Area"], Object.keys(small).map(function (k) {
      return [small[k][0], String(small[k][1]), small[k][2]];
    })));
    box.appendChild(mon);

    var gear = gearRows(d, b);
    if (gear.length) {
      var eq = section("Equipment rules");
      eq.appendChild(table(["Slot", "Rule"], gear));
      box.appendChild(eq);
    }

    var supply = section("Supply box");
    supply.appendChild(table(["Item", "Count"], (m.startItems || []).filter(function (s) { return s.itemId; })
      .map(function (s) { return [item(d, s.itemId), String(s.count)]; }), "Empty."));
    box.appendChild(supply);

    var rew = section("Rewards");
    var preview = (b.previewItems || []).filter(Boolean);
    rew.appendChild(facts([
      ["Reward flag", typeof b.rewardFlag === "number" ? withName(d, "body.rewardFlag", b.rewardFlag) : "-"],
      ["Quest list Reward 1/2/3", preview.length ? preview.map(function (x) { return item(d, x); }).join(", ") : "none"],
      ["Money", "contract fee " + b.zenny + "z; main reward " + b.rewardMoney + "z; sub-target A " + b.objective1Money
        + "z; sub-target B " + b.objective2Money + "z"],
      ["Points", "main " + h.objective0Points + ", sub-target A " + h.objective1Points + ", sub-target B "
        + h.objective2Points + ", not cleared " + h.fallbackPoints],
      [label(d, "body.faintPenalty", "Faint penalty"), b.faintPenalty]
    ]));
    var groups = m.rewardGroups || [];
    if (!groups.length) rew.appendChild(el("p", "note-text", "No reward groups."));
    groups.forEach(function (g) {
      var total = (g.entries || []).reduce(function (n, e) { return n + (e.weight > 0 ? e.weight : 0); }, 0);
      rew.appendChild(el("h5", "aq-sub", withName(d, "rewardGroups[].groupId", g.groupId)
        + " · weights add up to " + total));
      rew.appendChild(table(["Item", "Count", "Chance"], (g.entries || []).map(function (e) {
        return [item(d, e.itemId), String(e.count), total ? Math.round(e.weight * 1000 / total) / 10 + "% (weight " + e.weight + ")" : "-"];
      }), "No entries (the testing copy pays no items)."));
    });
    box.appendChild(rew);

    var other = section("Other fields");
    other.appendChild(table(["Field", "Key", "Value"], otherFields(d, m)));
    var raw = el("details", "fold aq-raw");
    raw.appendChild(el("summary", null, "The whole model (JSON)"));
    raw.appendChild(el("pre", "aq-json", JSON.stringify(m, null, 1)));
    other.appendChild(raw);
    box.appendChild(other);
  }

  /* ---- history ---- */

  /** Who made a change: the author by their character (the account name is half a login), staff by account. */
  function actorText(c, item) {
    if (!c.actor) return "not recorded";
    if (item && item.account && c.actor === item.account) return "by the author" + (item.authorCharacter ? " (" + item.authorCharacter + ")" : "");
    return "by " + c.actor;
  }

  function renderHistory(box, h, item) {
    box.textContent = "";
    var changes = h.changes || [];
    if (changes.length) {
      var ol = el("ol", "aq-history");
      changes.forEach(function (c) {
        var li = el("li");
        li.appendChild(el("span", "aq-when", when(c.at)));
        li.appendChild(document.createTextNode(" " + (c.from ? c.from + " → " : "made, ") + c.to
          + (typeof c.version === "number" ? " (v" + c.version + ")" : "")
          + " · " + actorText(c, item)));
        if (c.note) li.appendChild(el("span", "aq-note", " “" + c.note + "”"));
        ol.appendChild(li);
      });
      box.appendChild(ol);
    } else {
      box.appendChild(el("p", "note-text", "No status changes recorded yet (the history starts with the server update"
        + " of 21 Dec 2026); the dates below are what the quest keeps."));
    }
    var dt = h.dates || {};
    box.appendChild(facts([
      ["Submitted", when(dt.submittedAt)],
      dt.reviewedAt ? ["Last reviewed", when(dt.reviewedAt) + (dt.reviewedBy ? " by " + dt.reviewedBy : "")] : null,
      dt.retiredAt ? ["Retired", when(dt.retiredAt) + (dt.retiredBy ? " by " + dt.retiredBy : "")] : null,
      dt.expiredAt ? ["Expired", when(dt.expiredAt)] : null,
      dt.deletedAt ? ["Deleted by the author", when(dt.deletedAt)] : null,
      ["Last activity", when(dt.lastActivity)]
    ]));
  }

  /* ---- the move form ---- */

  function moveForm(item, ctx) {
    var targets = ctx.moves && Array.isArray(ctx.moves[item.status]) ? ctx.moves[item.status] : null;
    if (!targets || !targets.length) return null;
    if (window.hvStaff && !window.hvStaff.can("quests", "act")) return null;
    var form = el("form", "aq-move");
    form.setAttribute("novalidate", "");
    var row = el("div", "aq-move-row");
    var f1 = el("div", "field");
    var lab = el("label", null, "Move to");
    lab.htmlFor = "aq-move-to";
    var sel = el("select");
    sel.id = "aq-move-to";
    targets.forEach(function (t) {
      var o = el("option", null, t === "ready" ? "finished testing" : t);
      o.value = t;
      sel.appendChild(o);
    });
    f1.appendChild(lab);
    f1.appendChild(sel);
    row.appendChild(f1);
    var f2 = el("div", "field aq-move-note");
    var lab2 = el("label", null, "Note for the author (optional)");
    lab2.htmlFor = "aq-move-note";
    var note = el("textarea");
    note.id = "aq-move-note";
    note.maxLength = 500;
    note.rows = 2;
    f2.appendChild(lab2);
    f2.appendChild(note);
    row.appendChild(f2);
    form.appendChild(row);
    var help = el("p", "note-text aq-move-help");
    function explain() { help.textContent = MOVE_HELP[sel.value] || ""; go.setAttribute("data-confirm", "Click again to move it to " + sel.value); }
    var go = el("button", "btn btn-primary btn-small live-action", "Move");
    go.type = "submit";
    form.appendChild(help);
    form.appendChild(go);
    var out = el("p", "note-text aq-move-out");
    out.setAttribute("role", "status");
    form.appendChild(out);
    sel.addEventListener("change", explain);
    explain();
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      go.disabled = true;
      out.textContent = "Moving.";
      ctx.request("/api/admin/quest-submissions/" + item.id + "/status", {
        method: "POST", body: JSON.stringify({ status: sel.value, note: note.value.trim() })
      }).then(function (r) {
        out.textContent = "Moved from " + r.from + " to " + r.status + ".";
        if (ctx.onMoved) ctx.onMoved(item.id);
      }).catch(function (e) {
        go.disabled = false;
        out.textContent = e && e.apiMessage ? e.apiMessage : "Could not move it.";
      });
    });
    return form;
  }

  /* ---- downloads ---- */

  function download(ctx, item, copy, button) {
    button.disabled = true;
    ctx.raw("/api/admin/quest-submissions/" + item.id + "/file?copy=" + copy).then(function (blob) {
      var a = el("a");
      a.href = URL.createObjectURL(blob);
      a.download = (65000 + item.id) + "d0-v" + (item.version || 1) + "-" + copy + ".bin";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }).catch(function () {
      button.textContent = "Not available";
    }).then(function () { button.disabled = false; });
  }

  /**
   * Opens one quest in root. item: a row of GET /api/admin/quest-submissions. ctx: {request(path, opts) -> JSON,
   * raw(path) -> Blob, moves: the move table or null, onMoved(id), onClose(), authorName(item)}.
   */
  function open(root, item, ctx) {
    root.textContent = "";
    root.hidden = false;
    var head = el("div", "aq-head");
    var title = el("h3", "aq-title", item.title || "Untitled quest");
    head.appendChild(title);
    var close = el("button", "ghost-btn small", "Back to the list");
    close.type = "button";
    close.addEventListener("click", function () { root.hidden = true; root.textContent = ""; if (ctx.onClose) ctx.onClose(); });
    head.appendChild(close);
    root.appendChild(head);

    var qid = typeof item.questId === "number" ? item.questId : 65000 + item.id;
    root.appendChild(facts([
      ["Status", (item.status === "ready" ? "finished testing" : item.status)
        + (item.status === "testing" && item.expiresAt ? " · expires " + when(item.expiresAt) : "")],
      ["In game", "Quest id " + qid + " · seen by " + (IN_GAME[item.status] || "nobody")],
      ["Submission", "#" + item.id + (typeof item.version === "number" ? " · version " + item.version : "")
        + " · " + (item.size ? Math.max(1, Math.round(item.size / 1024)) + " KB" : "-")],
      ["Author", ctx.authorName ? ctx.authorName(item) : item.authorCharacter || "-"],
      ["Listed at", ctx.listing ? ctx.listing(item) : "-"],
      ["Note to the author", item.note || "-"]
    ]));

    var form = moveForm(item, ctx);
    if (form) root.appendChild(form);

    var hist = section("History");
    var histBox = el("div", null);
    histBox.appendChild(el("p", "note-text", "Loading the history."));
    hist.appendChild(histBox);
    root.appendChild(hist);
    ctx.request("/api/admin/quest-submissions/" + item.id + "/history").then(function (h) {
      renderHistory(histBox, h || {}, item);
    }).catch(function (e) {
      histBox.textContent = "";
      histBox.appendChild(el("p", "note-text", e && e.status === 503 ? (e.apiMessage || "The history needs the database update.")
        : "The history needs the server update."));
    });

    var cont = section("Contents");
    var bar = el("div", "aq-copybar");
    var chips = el("div", "chips");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Which copy");
    var copies = [["approved", "Approved copy (with rewards)"], ["testing", "Testing copy (no item rewards)"]];
    copies.forEach(function (c, i) {
      var chip = el("button", "chip", c[1]);
      chip.type = "button";
      chip.setAttribute("data-copy", c[0]);
      chip.setAttribute("aria-pressed", String(i === 0));
      chips.appendChild(chip);
    });
    bar.appendChild(chips);
    var dl = el("div", "aq-downloads");
    copies.forEach(function (c) {
      var b = el("button", "ghost-btn small", "Download " + c[0] + " file");
      b.type = "button";
      b.addEventListener("click", function () { download(ctx, item, c[0], b); });
      dl.appendChild(b);
    });
    bar.appendChild(dl);
    cont.appendChild(bar);
    cont.appendChild(el("p", "note-text", "The approved copy is the file as the author made it, served once the quest"
      + " is approved. The testing copy is what Erupe serves while it is in testing: the same file with every item"
      + " reward and Reward 1/2/3 emptied (the money stays)."));
    var box = el("div", "aq-contents");
    cont.appendChild(box);
    root.appendChild(cont);

    function show(copy) {
      box.textContent = "";
      box.appendChild(el("p", "note-text", "Loading the quest file."));
      Promise.all([loadData(), ctx.request("/api/admin/quest-submissions/" + item.id + "/contents?copy=" + copy)])
        .then(function (r) { renderContents(box, r[0], r[1] || {}); })
        .catch(function (e) {
          box.textContent = "";
          box.appendChild(el("p", "note-text", e && e.status === 404 && e.apiMessage && /no .* copy/i.test(e.apiMessage)
            ? e.apiMessage : "The contents need the server update."));
        });
    }
    chips.addEventListener("click", function (event) {
      var chip = event.target.closest(".chip");
      if (!chip) return;
      Array.prototype.forEach.call(chips.querySelectorAll(".chip"), function (c) {
        c.setAttribute("aria-pressed", String(c === chip));
      });
      show(chip.getAttribute("data-copy"));
    });
    show("approved");
    if (root.scrollIntoView) root.scrollIntoView({ block: "start" });
  }

  window.HvAdminQuestView = { open: open };
})();
