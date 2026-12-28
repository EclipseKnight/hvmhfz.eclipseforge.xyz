/* The hunter card (hunters.html, tab "Hunter card"): a Frontier Guild Card as a PNG, drawn on a canvas.

     HvHunterCard.model(hunter, extras)            what the card says: only what the hunter has, ready to print
     HvHunterCard.draw(canvas, model, art, look)   draws it; art: the loaded pictures (loadArt), look: { frame, place }
     HvHunterCard.loadArt(model)                   -> Promise of the pictures, null for one that does not load
     HvHunterCard.places()                         -> Promise of the backgrounds [{ key, name, src }], the first is the default

   The top (name, guild, rank, badges, weapon class, place) and the first three monsters are also a hunter's link preview,
   drawn by the API (share/HunterCard.java): change both together. The pictures are named in data/card-art.json
   (dev/make-card-art.py), which the API reads too.

   The card is 1200 wide and as high as its facts need, 630 to about 1000 (Discord shows a picture at most 350 px high, so
   a taller one would be unreadable there), rendered at 1.5x. For the same reason no text is planned under 24 px. A fact
   the hunter does not have takes no room. model() also runs under node (dev/check-hunter-card.js). */
(function (root) {
  "use strict";

  var W = 1200, MIN_H = 630, SCALE = 1.5, PAD = 56, GAP = 14;
  var SERIF = "Georgia, 'Palatino Linotype', 'Book Antiqua', 'Noto Serif JP', 'Yu Mincho', serif";
  var SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans JP', 'Yu Gothic', sans-serif";

  /* Card frames: a palette plus a border painter; the rest of the card reads only the palette, so a new frame is one
     entry here. The key is kept in the address (#card-frost) and in localStorage. */
  var FRAMES = {
    brass: {
      name: "Brass",
      bg: ["#1f150e", "#0b0705"], shade: "14,9,6", glow: "rgba(232,190,90,0.42)",
      accent: "#b78a33", heading: "#e8c877", value: "#ffe6a8",
      text: "#fdf3dc", soft: "#d8c8a4", tile: "rgba(30,20,12,0.72)", line: "rgba(232,200,119,0.34)",
      border: function (ctx, H) {
        ctx.strokeStyle = "#8a6530";
        ctx.lineWidth = 8;
        ctx.strokeRect(16, 16, W - 32, H - 32);
        ctx.strokeStyle = "rgba(232,200,119,0.45)";
        ctx.lineWidth = 2;
        ctx.strokeRect(27, 27, W - 54, H - 54);
      }
    },
    frost: {
      name: "Frost",
      bg: ["#101824", "#05080d"], shade: "6,11,19", glow: "rgba(130,190,245,0.40)",
      accent: "#7fb0d8", heading: "#cfe3f5", value: "#eaf4ff",
      text: "#f3f8fd", soft: "#b9cbdb", tile: "rgba(14,24,38,0.72)", line: "rgba(160,200,235,0.36)",
      border: function (ctx, H) {
        ctx.strokeStyle = "#4b6a86";
        ctx.lineWidth = 5;
        ctx.strokeRect(17, 17, W - 34, H - 34);
        ctx.strokeStyle = "#cfe3f5"; // corner brackets
        ctx.lineWidth = 4;
        [[29, 29, 1, 1], [W - 29, 29, -1, 1], [29, H - 29, 1, -1], [W - 29, H - 29, -1, -1]].forEach(function (c) {
          ctx.beginPath();
          ctx.moveTo(c[0], c[1] + 46 * c[3]);
          ctx.lineTo(c[0], c[1]);
          ctx.lineTo(c[0] + 46 * c[2], c[1]);
          ctx.stroke();
        });
      }
    },
    ember: {
      name: "Ember",
      bg: ["#22090a", "#0a0303"], shade: "18,5,4", glow: "rgba(240,110,50,0.42)",
      accent: "#d0552d", heading: "#ffb36b", value: "#ffd9b0",
      text: "#fff0e2", soft: "#e0bba2", tile: "rgba(40,12,9,0.72)", line: "rgba(255,150,100,0.36)",
      border: function (ctx, H) {
        var g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, "#8a2a17");
        g.addColorStop(0.5, "#e0703a");
        g.addColorStop(1, "#8a2a17");
        ctx.strokeStyle = g;
        ctx.lineWidth = 9;
        ctx.strokeRect(16, 16, W - 32, H - 32);
        ctx.strokeStyle = "rgba(255,170,110,0.45)";
        ctx.lineWidth = 2;
        ctx.strokeRect(28, 28, W - 56, H - 56);
      }
    }
  };

  /* ---------- what the card says ---------- */

  function num(value) { return Number(value).toLocaleString("en-US"); }

  // "Great Sword" -> "great-sword": the class icons (assets/icons) and data/card-art.json use this name.
  function slug(weapon) { return String(weapon).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

  // Whole hours, or "" under one: a few minutes say nothing on a card.
  function played(seconds) {
    var h = Math.floor((seconds || 0) / 3600);
    return h ? num(h) + (h === 1 ? " hour" : " hours") : "";
  }

  /* The server counts Duremudira once per Sky Corridor district ("Block1 Duremudira", "Block2 Duremudira"): one monster
     to a player, so add them up under one name. Other names pass through, most kills first. */
  function mergedMonsters(list) {
    var byName = {}, out = [];
    (list || []).forEach(function (m) {
      var name = String(m.name || "").replace(/^Block\d+\s+/, "");
      if (!byName[name]) {
        byName[name] = { id: m.id, name: name, kills: 0 };
        out.push(byName[name]);
      }
      byName[name].kills += m.kills || 0;
    });
    return out.sort(function (a, b) { return b.kills - a.kills; });
  }

  // A hunter's place on one Road (js/hunters.js roadStandings): the better of open and solo, or null.
  function roadFact(standing, label) {
    if (!standing || !(standing.open || standing.solo)) return null;
    var solo = !standing.open || (standing.solo && standing.solo.rank < standing.open.rank);
    var best = solo ? standing.solo : standing.open;
    return { label: standing.name || label, value: "#" + num(best.rank), note: (solo ? "Solo" : "Open") + ", floor " + num(best.floor) };
  }

  /* hunter: GET /api/public/hunters/{id}. extras, each null or left out when there is nothing: road { current, original }
     (standings), sky (/sky/hunter/{id}), cup { rank, time, board }, runs (quest runs tracked), badges (the shown ones).
     opts: { show: monster name -> name to print, date: ISO date -> text }. */
  function model(hunter, extras, opts) {
    extras = extras || {};
    opts = opts || {};
    var show = opts.show || function (name) { return name; };
    var hr = root.HvHr ? root.HvHr.rank(hunter.hr) : 0;
    var gr = hunter.gr > 0 ? hunter.gr : 0;
    var used = (hunter.weaponTime || []).filter(function (w) { return w.seconds > 0; });
    var weapon = used.length ? used[0].weapon : hunter.weapon;
    if (weapon === "Unknown") weapon = null;

    var facts = [];
    function fact(label, value, note) { facts.push({ label: label, value: value, note: note || "" }); }
    if (hunter.totalKills > 0) fact("Hunts", num(hunter.totalKills));
    if (played(hunter.playtimeSeconds)) fact("Play time", played(hunter.playtimeSeconds));
    if (hunter.rengokuMpStages > 0) fact("Open Road best", "Floor " + num(hunter.rengokuMpStages), hunter.rengokuMpPoints > 0 ? num(hunter.rengokuMpPoints) + " points" : "");
    if (hunter.rengokuSpStages > 0) fact("Solo Road best", "Floor " + num(hunter.rengokuSpStages), hunter.rengokuSpPoints > 0 ? num(hunter.rengokuSpPoints) + " points" : "");
    var road = extras.road || {}, sky = extras.sky, cup = extras.cup;
    if (sky && (sky.floors > 0 || sky.clears > 0 || sky.kills > 0)) {
      fact("Sky Corridor", sky.floors > 0 ? num(sky.floors) + (sky.floors === 1 ? " floor" : " floors") : num(sky.clears || sky.kills) + (sky.clears ? " clears" : " kills"),
        [sky.floorsRank ? "#" + num(sky.floorsRank) : "", hunter.towerRank ? "Rank " + num(hunter.towerRank) : ""].filter(Boolean).join(" · "));
    }
    if (cup) fact("Speedrun Cup", "#" + num(cup.rank), [cup.board, cup.time].filter(Boolean).join(" · "));
    [roadFact(road.current, "Live Road"), roadFact(road.original, "Original Road")].forEach(function (f) { if (f) facts.push(f); });
    if (extras.runs > 0) fact("Quest runs", num(extras.runs), "tracked");
    var often = used.filter(function (w) { return played(w.seconds); });
    if (often.length > 1) fact("Weapons used", String(often.length), "over an hour each");

    return {
      id: hunter.id,
      name: String(hunter.name || "").trim() || "Hunter",
      guild: hunter.guildName || "",
      guildNote: hunter.guildName ? [hunter.guildRank, hunter.guildJoined && opts.date ? "since " + opts.date(hunter.guildJoined) : ""].filter(Boolean).join(" · ") : "",
      // G rank: the big GR with the HR over it. Before that the game's rank, and how far the stored number is to 999.
      rank: gr ? { unit: "GR", value: num(gr), small: hr ? "HR" + hr : "" } : hr ? { unit: "HR", value: String(hr), small: "", of: Math.min(1, hunter.hr / 999), ofText: num(hunter.hr) + " of 999" } : null,
      weapon: weapon ? { name: weapon, slug: slug(weapon), // only the hours since the server began to track weapons: say so, or an old hunter reads it as all of them
        time: used.length && played(used[0].seconds) ? played(used[0].seconds) + (hunter.weaponTimeSince && opts.date ? " since " + opts.date(hunter.weaponTimeSince) : "") : "" } : null,
      monsters: mergedMonsters(hunter.topMonsters).filter(function (m) { return m.kills > 0; }).slice(0, 6)
        .map(function (m) { return { id: m.id, name: show(m.name), kills: num(m.kills) + (m.kills === 1 ? " hunt" : " hunts") }; }),
      facts: facts.slice(0, 8), // two rows of four, the ones that say most first
      badges: (extras.badges || []).slice(0, 3)
    };
  }

  // The card in words, for the picture's label.
  function words(m) {
    return ["Hunter card of " + m.name, m.rank ? m.rank.unit + " " + m.rank.value : "", m.guild ? "guild " + m.guild : "", m.weapon ? m.weapon.name : ""]
      .concat(m.monsters.map(function (x) { return x.name + " " + x.kills; }))
      .concat(m.facts.map(function (f) { return f.label + " " + f.value; }))
      .concat(m.badges.map(function (b) { return b.name + " badge"; })).filter(Boolean).join(", ");
  }

  /* n cells in rows of at most `most`, as even as they go: 5 in threes -> [3, 2], 4 -> [2, 2]. */
  function rows(n, most) {
    var count = Math.ceil(n / most), out = [];
    for (var i = 0; i < count; i++) out.push(Math.floor(n / count) + (i < n % count ? 1 : 0));
    return out;
  }

  var api = { FRAMES: FRAMES, model: model, words: words, rows: rows, slug: slug, mergedMonsters: mergedMonsters };
  if (typeof module !== "undefined" && module.exports) {
    root.HvHr = require("./hr.js");
    module.exports = api;
    return;
  }

  /* ---------- pictures ---------- */

  var MODELS = root.HV_MODELS_BASE || "https://eclipseknight.github.io/hv-models/";
  var PICTURES = 2;   // the monster pictures' version, as in js/models.js; not in data/card-art.json, which the API reads too
  var LOGO = "/assets/brand/hunsterverse-static.png";
  var images = {}, artList = null;

  // The picture, or null when it does not load within 8 seconds. Every one is kept, so a new frame redraws at once.
  function image(src) {
    if (!src) return Promise.resolve(null);
    if (!images[src]) {
      images[src] = new Promise(function (resolve) {
        var img = new Image();
        var late = setTimeout(function () { resolve(null); }, 8000);
        function done(value) { clearTimeout(late); resolve(value); }
        img.crossOrigin = "anonymous"; // the models site allows it; without, the canvas could not be saved
        img.onload = function () { done(img); };
        img.onerror = function () { delete images[src]; done(null); };
        img.src = src;
      });
    }
    return images[src];
  }

  function list() {
    if (!artList) {
      artList = fetch("/data/card-art.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .catch(function () { artList = null; return { places: [], weapons: {}, monsters: {} }; });
    }
    return artList;
  }
  function places() { return list().then(function (a) { return a.places; }); }

  function monsterImage(path) { return image(path && path.indexOf("models/") === 0 ? MODELS + path.slice(7) + "?v=" + PICTURES : path); }

  function loadArt(m) {
    return list().then(function (a) {
      return Promise.all([
        image(LOGO),
        image(m.weapon && a.weapons[m.weapon.slug]),
        image(m.weapon && "/assets/icons/2x/" + m.weapon.slug + "-0.png"),
        Promise.all(m.monsters.map(function (x) { return monsterImage(a.monsters[x.id]); })),
        Promise.all(m.badges.map(function (b) { return image(root.HvBadges.pictureFor(b)); }))
      ]);
    }).then(function (p) { return { logo: p[0], weapon: p[1], icon: p[2], monsters: p[3], badges: p[4] }; });
  }

  /* ---------- drawing ---------- */

  // Sets the largest font from `size` down to `min` at which the text fits, and returns the text: cut with an ellipsis
  // when even the smallest is too wide.
  function fit(ctx, text, width, size, min, family, weight) {
    for (var s = size; ; s -= 2) {
      ctx.font = weight + " " + Math.max(s, min) + "px " + family;
      if (ctx.measureText(text).width <= width) return text;
      if (s <= min) break;
    }
    var chars = Array.from(text);
    while (chars.length > 1 && ctx.measureText(chars.join("") + "…").width > width) chars.pop();
    return chars.join("").trim() + "…";
  }

  function write(ctx, text, x, y, width, size, min, family, weight, colour) {
    var shown = fit(ctx, text, width, size, min, family, weight);
    ctx.fillStyle = colour;
    ctx.fillText(shown, x, y);
    return ctx.measureText(shown).width;
  }

  // A monster's name: whole on one line, or parted at the space that leaves the shortest lines ("Daimyo", "Hermitaur").
  function twoLines(ctx, name, width) {
    ctx.font = "700 26px " + SANS;
    var parts = name.split(" "), best = [name], least = ctx.measureText(name).width;
    if (least <= width) return best;
    for (var i = 1; i < parts.length; i++) {
      var pair = [parts.slice(0, i).join(" "), parts.slice(i).join(" ")];
      var widest = Math.max(ctx.measureText(pair[0]).width, ctx.measureText(pair[1]).width);
      if (widest < least) { best = pair; least = widest; }
    }
    return best;
  }

  function contain(ctx, img, x, y, w, h) {
    var k = Math.min(w / img.width, h / img.height);
    ctx.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k);
  }

  function box(ctx, f, x, y, w, h) {
    ctx.fillStyle = f.tile;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = f.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }

  var HERO = 408, HEAD = 40, MONSTER_H = 104, FACT_H = 116, FOOT = 92;

  function heightOf(m) {
    var h = HERO + FOOT;
    if (m.monsters.length) h += HEAD + rows(m.monsters.length, 3).length * (MONSTER_H + GAP);
    if (m.facts.length) h += rows(m.facts.length, 4).length * (FACT_H + GAP);
    return h;
  }

  function cells(items, most, y, height, paint) {
    var i = 0;
    rows(items.length, most).forEach(function (count) {
      var w = (W - 2 * PAD - GAP * (count - 1)) / count;
      for (var c = 0; c < count; c++, i++) paint(items[i], PAD + c * (w + GAP), y, w, i);
      y += height + GAP;
    });
    return y;
  }

  // place: the loaded background picture (or null). Returns the canvas.
  function draw(canvas, m, art, look) {
    var f = FRAMES[look.frame] || FRAMES.brass;
    var need = heightOf(m), H = Math.max(MIN_H, need);
    var hero = HERO + H - need; // a card with little to say gives its room to the hunter and the weapon
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    var ctx = canvas.getContext("2d");
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingQuality = "high";
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";

    // the place, dark at the words and gone where the boxes begin
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, f.bg[0]);
    g.addColorStop(1, f.bg[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (look.place) {
      ctx.drawImage(look.place, 0, 0, W, W * look.place.height / look.place.width);
      g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, "rgba(" + f.shade + ",0.88)");
      g.addColorStop(0.45, "rgba(" + f.shade + ",0.66)");
      g.addColorStop(1, "rgba(" + f.shade + ",0.22)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      g = ctx.createLinearGradient(0, hero - 200, 0, 660);
      g.addColorStop(0, "rgba(" + f.shade + ",0)");
      g.addColorStop(1, "rgba(" + f.shade + ",1)");
      ctx.fillStyle = g;
      ctx.fillRect(0, hero - 200, W, H - hero + 200);
    }

    // the weapon class they play most
    if (m.weapon) {
      var size = Math.min(hero - 28, 500), cx = 920, cy = 32 + size / 2;
      g = ctx.createRadialGradient(cx, cy, 20, cx, cy, size * 0.62);
      g.addColorStop(0, f.glow);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(cx - size, 0, size * 2, cy + size);
      if (art.weapon) {
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.7)";
        ctx.shadowBlur = 24 * SCALE;
        ctx.shadowOffsetY = 8 * SCALE;
        contain(ctx, art.weapon, cx - size / 2, cy - size / 2, size, size);
        ctx.restore();
      }
    }

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.85)"; // the words stand on a picture
    ctx.shadowBlur = 8 * SCALE;
    if (m.weapon) { // its name on a plate: some weapons fill the corner
      var wy = hero - (m.weapon.time ? 50 : 26);
      ctx.textAlign = "right";
      var weapon = fit(ctx, m.weapon.name, 336, 40, 28, SANS, "700"); // wider would reach the badges
      var ww = ctx.measureText(weapon).width, px = W - PAD - ww - 92;
      box(ctx, f, px, wy - 44, W - PAD - px, m.weapon.time ? 92 : 62);
      write(ctx, m.weapon.name, W - PAD - 16, wy, 336, 40, 28, SANS, "700", f.text);
      if (m.weapon.time) write(ctx, m.weapon.time, W - PAD - 16, wy + 34, 380, 28, 24, SANS, "600", f.soft);
      ctx.textAlign = "left";
      if (art.icon) contain(ctx, art.icon, px + 12, wy - 39, 52, 52);
    }

    // who: closes up without a guild, and sits in the middle of a taller top
    var left = 640, y = 48 + (hero - HERO) / 2 + (m.guild ? 0 : 34);
    write(ctx, "HUNTER CARD", PAD, y + 28, left, 28, 28, SANS, "700", f.heading);
    y += 28;
    write(ctx, m.name, PAD, y + 88, left, 92, 46, SERIF, "700", f.text);
    y += 88;
    if (m.guild) {
      write(ctx, m.guild, PAD, y + 54, left - 20, 42, 28, SANS, "700", f.heading);
      y += 54;
      if (m.guildNote) { write(ctx, m.guildNote, PAD, y + 38, left - 20, 28, 24, SANS, "500", f.soft); y += 38; }
    }
    y += 116;
    var x = PAD;
    if (m.rank) {
      ctx.font = "700 46px " + SANS;
      var uw = ctx.measureText(m.rank.unit).width;
      write(ctx, m.rank.unit, x, y, 200, 46, 46, SANS, "700", f.heading);
      if (m.rank.small) write(ctx, m.rank.small, x, y - 50, 200, 34, 34, SANS, "700", f.soft);
      x += uw + 12;
      x += write(ctx, m.rank.value, x, y, 260, 116, 60, SANS, "800", f.value) + 30;
      if (m.rank.ofText) {
        write(ctx, m.rank.ofText, x, y - 34, 200, 28, 24, SANS, "600", f.soft);
        ctx.fillStyle = f.line;
        ctx.fillRect(x, y - 18, 180, 12);
        ctx.fillStyle = f.accent;
        ctx.fillRect(x, y - 18, Math.max(4, 180 * m.rank.of), 12);
        x += 180 + 26;
      }
    }
    ctx.restore();
    var bs = Math.min(96, (PAD + left + 10 - x) / Math.max(1, m.badges.length) - 8);
    canvas.setAttribute("data-badges", m.badges.length ? [x, y - 88, bs * m.badges.length, bs].map(Math.round).join(",") : "");
    m.badges.forEach(function (b, i) { root.HvBadges.draw(ctx, b, x + i * (bs + 8), y - 88, bs, art.badges[i], SANS); });

    // what they hunt
    y = hero;
    if (m.monsters.length) {
      write(ctx, "MOST HUNTED", PAD, y + 24, 400, 26, 26, SANS, "700", f.heading);
      var hw = ctx.measureText("MOST HUNTED").width;
      ctx.fillStyle = f.line;
      ctx.fillRect(PAD + hw + 18, y + 14, W - 2 * PAD - hw - 18, 2);
      y = cells(m.monsters, 3, y + HEAD, MONSTER_H, function (x2, cxx, cyy, w, i) {
        box(ctx, f, cxx, cyy, w, MONSTER_H);
        var img = art.monsters[i], tx = cxx + (img ? 118 : 18), tw = cxx + w - 12 - tx;
        if (img) {
          var light = ctx.createRadialGradient(cxx + 59, cyy + 52, 4, cxx + 59, cyy + 52, 62); // dark monsters stand out too
          light.addColorStop(0, f.glow);
          light.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = light;
          ctx.fillRect(cxx + 2, cyy + 2, 114, MONSTER_H - 4);
          contain(ctx, img, cxx + 6, cyy + 2, 106, 100);
        }
        var lines = twoLines(ctx, x2.name, tw);
        lines.forEach(function (line, n) {
          write(ctx, line, tx, cyy + (lines.length > 1 ? 34 + n * 27 : 44), tw, lines.length > 1 ? 26 : 30, 20, SANS, "700", f.text);
        });
        write(ctx, x2.kills, tx, cyy + (lines.length > 1 ? 93 : 82), tw, lines.length > 1 ? 28 : 32, 24, SANS, "700", f.value);
      });
    }

    if (m.facts.length) {
      cells(m.facts, 4, y, FACT_H, function (t, cxx, cyy, w) {
        box(ctx, f, cxx, cyy, w, FACT_H);
        ctx.fillStyle = f.accent;
        ctx.fillRect(cxx, cyy, 5, FACT_H);
        var low = t.note ? 0 : 10;
        write(ctx, t.label, cxx + 18, cyy + 32 + low, w - 28, 24, 20, SANS, "600", f.soft);
        write(ctx, t.value, cxx + 18, cyy + 70 + low, w - 28, 36, 24, SANS, "700", f.value);
        if (t.note) write(ctx, t.note, cxx + 18, cyy + 102, w - 28, 24, 20, SANS, "500", f.soft);
      });
    }

    write(ctx, "frontier.hunsterverse.net/hunters.html?id=" + m.id, PAD, H - 48, 760, 26, 24, SANS, "500", f.soft);
    if (art.logo) {
      var lw = art.logo.width * 62 / art.logo.height;
      ctx.drawImage(art.logo, W - PAD - lw, H - 88, lw, 62);
    }
    f.border(ctx, H);
    canvas.setAttribute("aria-label", words(m));
    return canvas;
  }

  api.places = places;
  api.image = image;
  api.loadArt = loadArt;
  api.draw = draw;
  root.HvHunterCard = api;
})(typeof window !== "undefined" ? window : this);
