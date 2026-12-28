/* The rank the smithy needs for an armour piece or weapon, and whether a hunter's rank reaches it: hvmhfz_re part 200
   (its docs/armor-builder.md "Rank needed to craft", "Site filter"). Used by the Set builder's lists
   (js/set-builder.js), Find sets (js/set-builder-find.js) and the skill search (js/armor-search.js, node and Web Worker).

   A piece's or weapon's `craft` (data/armor/<slot>.json, data/armor/weapon-craft.json; dev/make-armor-data.py):
   0 = the smithy never offers it (event, transmog-only and unused pieces), else [rank "hr" | "gr", value, band 1-7,
   how] plus [GSR weapon class, GSR level] behind a GSR gate. `how`: r = listed from that rank (earlier once one of its
   flagged materials was obtained), m = listed once a flagged material was obtained (the menu's rank), o = always
   listed, g = GSR gate, u = no create row: the rank of the piece it is upgraded from, U = an upgrade raised to the
   lowest rank at which all its upgrade materials can be obtained on our server (dev/armor_upgrade_rank.py).

   A hunter: {band, gr, gsr}. band = the HR band 1-7 (index.json rank.bands: HR1, HR2-30, HR31-50, HR51-99, HR100-299,
   HR300-998, HR999; G Rank = band 7), 0 = any (no rank filter); gr = GR (0 = no G Rank yet); gsr = the G Supremacy
   Rank to compare with a GSR gate (null = not given: GSR pieces stay in, with a warning). The rule (hvmhfz_re "Site
   filter"): a piece fits when rank is "hr" and band <= the hunter's band, or rank is "gr" and value <= the hunter's
   GR; and, behind a GSR gate, the GSR level <= the hunter's GSR (and some G Rank: a hunter with an HR band and no GR
   has no GSR). The game's GSR is per weapon class; this filter takes one number for every class.

   Upgrades read no rank in the client, so a G-rank or Zenith piece upgraded from an HR line carries that line's HR
   band in the data, or the rank where its upgrade materials drop (how U), which for a Zenith line can be GR 1 (armour
   spheres). pieceCraft() raises them to the menu's own need: GR 1 for G-rank pieces (the client's G-rank piece flag,
   or rarity 8 and up: no HR armour is rarer than 7) and GR 200 for Zenith pieces (Zenith monsters open at GR 200),
   except the ZP lines made with armour spheres (how U: they keep the GR their materials need; player report 20 Dec
   2026).
   Decorations and cuffs: itemFits() gives an HR hunter (a band, no GR) only what data/armor/deco-sources.json "hr" lists
   up to that band: the lowest rank of any way to get the item here (dev/make-deco-sources.py: recipe materials, quests,
   shop gates, refining = G Rank; no G cuffs, no Zenith decorations). setHrBands() puts it on the items as hrBand. An
   item without it (the file did not load, or an item nobody can get here) goes by its name ("... G", "... GF", "... GX1" to
   "GX5", "G ..."). A hunter below GR 50 gets no G cuffs. Find sets' gear tiers ask the same: tierHunter(). A cuff is a G cuff by the client's flag (index.json gCuff: item row +0x1e, and every SZ, PZ and Hiden cuff;
   hvmhfz_re part 360); 930 S and 1,061 P cuffs need no G Rank. */
(function (root) {
  "use strict";

  var G_BAND = 7;
  var ZENITH_GR = 200;
  var G_RARITY = 8, ZENITH_RARITY = 12;
  // "Hermit G", "W.Monoblos BM GF", "Abi BM GX3"; "G Attack・Realms", "G Fire Res" (50 G-rank decorations from the
  // Road shop, G-rank quests and the smithy, named G first: an HR hunter got them before 20 Dec 2026)
  var G_ITEM = /\sG(F|X)?\d*$|^G\s/;
  var G_CUFF_GR = 50;              // the save's G-cuff bit is set from GR 50 (rules.json g_cuff_gr, hvmhfz_re part 360)
  var HOW = {
    r: "listed from this rank, earlier once you have had one of its materials",
    m: "listed once you have had one of its materials",
    o: "always listed",
    g: "needs your GSR in that weapon class",
    u: "upgraded from a piece of this rank",
    U: "an upgrade whose materials are first obtained at this rank on Hunsterverse",
    G: "a G-rank upgrade of an HR piece: its materials drop only in G rank",
    Z: "a Zenith upgrade of an HR piece: its materials drop only from Zenith monsters"
  };

  function int(v) { var n = Math.trunc(Number(v)); return isFinite(n) && n > 0 ? n : 0; }

  /** The HR band (1-7) of a shown HR, from the bands' caps; 0 for no HR. */
  function bandOfHr(hr, bands) {
    hr = int(hr);
    if (!hr) return 0;
    for (var i = 0; i < bands.length; i++) if (hr <= bands[i][0]) return i + 1;
    return bands.length;
  }

  /** {band, gr, gsr} from a query's or the page's rank ({band} or the older {hr}, gr, gsr); null = no filter at all. */
  function hunter(r, bands) {
    if (!r) return null;
    var gr = Math.min(int(r.gr), 999);
    var band = Math.min(int(r.band), G_BAND) || (r.hr ? bandOfHr(r.hr, bands || []) : 0);
    if (gr) band = G_BAND;
    var gsr = r.gsr === null || r.gsr === undefined || r.gsr === "" || !isFinite(Number(r.gsr)) ? null : Math.min(int(r.gsr), 999);
    if (!band && gsr === null) return null;
    return { band: band, gr: gr, gsr: gsr };
  }

  /** The craft rank the site uses for an armour piece: the data's, except a G-rank or Zenith piece the data puts at
      an HR band (an upgrade of an HR piece): GR 1, or GR 200 for a Zenith piece, and a Zenith piece (flag) the data
      puts below GR 200 (an upgrade whose materials drop at G Rank, how U): GR 200; a GSR gate stays. */
  function pieceCraft(craft, rarity, limitKind) {
    if (!craft) return craft;
    var zenith = (limitKind & 2) || (craft[0] === "hr" && rarity >= ZENITH_RARITY);
    if (craft[0] === "gr") {
      // a Zenith line made with armour spheres (ZP: how U, its materials first obtained at that GR; player report 20
      // Dec 2026, "ZP has no GR requirement"): upgrades read no rank in the client, so it keeps the data's rank
      if (!zenith || craft[1] >= ZENITH_GR || craft[3] === "U") return craft;
    } else if (!zenith && !(limitKind & 1) && !(rarity >= G_RARITY)) return craft;
    var out = ["gr", zenith ? ZENITH_GR : 1, G_BAND, zenith ? "Z" : "G"];
    if (craft.length > 5) out.push(craft[4], craft[5]);
    return out;
  }

  /** Gear tiers for Find sets' tier filter (player request 20 Dec 2026: Low, High, Elite HR5 / HR6, G, GF, GX, GP,
      Z, ZF, ZY, ZX, ZP), from the data: Sky Corridor armour by its flag (limitKind 4); G-rank and Zenith pieces by the
      series mark in the game's own piece name ("Pietra GF Helm", "Nerihi Headguard ZX", "Evol ZP Head・White");
      other G-rank pieces (the G-rank flag, rarity 8 and up, GS) are "G"; the rest by the rank the smithy needs
      (pieceCraft; a zenny-only upgrade keeps its base piece's rank, so some HS lines are Low): HR bands 1-2 Low, 3-4 High, 5 HR5 (Exotic armour is HR100+ too), 6-7 and G Rank HR6 (HR-type
      pieces, rarity 7 at most, whose upgrade materials come only in G Rank). A piece the smithy never offers (owned
      only) goes by its rarity. */
  var TIERS = [["low", "Low", "HR1-30"], ["high", "High", "HR31-99"], ["hr5", "HR5", "HR100-299, Exotic"],
               ["hr6", "HR6", "HR300 and up, and HR-type gear made only in G Rank"], ["g", "G", "G rank: G, GS and other G-rank pieces"], ["gf", "GF", "G rank GF"],
               ["gx", "GX", "G rank GX"], ["gp", "GP", "G rank GP"], ["z", "Z", "Zenith Z"], ["zf", "ZF", "Zenith ZF"],
               ["zy", "ZY", "Zenith ZY"], ["zx", "ZX", "Zenith ZX"], ["zp", "ZP", "Zenith ZP (armour-sphere lines)"],
               ["sky", "Sky Corridor", "Sky Corridor armour"]];
  var SERIES = /\s(ZP|ZX|ZY|ZF|Z|GP|GX|GF|G)(?=\s|$|\[|【|・)/;   // a word after the series name ("G・Knight" is a name)
  /** The tier id of a piece {name, rarity, limitKind, craft (the site's: pieceCraft)}. */
  function tier(p) {
    var lk = p.limitKind || 0, m = SERIES.exec(p.name || ""), mark = m ? m[1].toLowerCase() : "";
    if (lk & 4) return "sky";
    var craft = p.craft;
    if ((lk & 2) || (p.rarity >= ZENITH_RARITY && !(craft && craft[0] === "gr"))) return mark.charAt(0) === "z" ? mark : "z";
    if (mark.charAt(0) === "g") return mark;
    if ((lk & 1) || p.rarity >= G_RARITY) return "g";
    // an HR-type piece (rarity 7 at most, no G-rank flag) whose upgrade materials come only in G Rank: band 7
    var band = craft ? craft[2] : p.rarity <= 3 ? 1 : p.rarity <= 6 ? 3 : 5;
    return band <= 2 ? "low" : band <= 4 ? "high" : band === 5 ? "hr5" : "hr6";
  }

  // the last HR band whose gear a tier before G Rank holds (TIERS; hr6 = HR300 up to HR999)
  var TIER_BAND = { low: 2, high: 4, hr5: 5, hr6: 7 };
  /** The hunter whose decorations go with these gear tiers: {band, gr: 0} of the highest one when all are before G
      Rank, else null (no tier filter, or G Rank, Zenith or Sky Corridor gear among them: every decoration). */
  function tierHunter(tiers) {
    if (!tiers || !tiers.length || !tiers.every(function (t) { return TIER_BAND[t]; })) return null;
    return { band: Math.max.apply(null, tiers.map(function (t) { return TIER_BAND[t]; })), gr: 0, gsr: null };
  }

  /** The HR band whose materials set the armour levels of a search ("At your rank"): the highest ticked gear tier's
      when all are before G Rank, and an HR hunter's own (a band, no GR); the lower of the two when both are set. 0 =
      neither, so every level counts (no such filter, a G Rank search). h: hunter() above or null. */
  function levelBand(tiers, h) {
    var t = tierHunter(tiers);
    var own = h && h.band && !h.gr ? h.band : 0;
    return t && own ? Math.min(t.band, own) : t ? t.band : own;
  }

  /** The highest level of a piece whose level-up materials a hunter of an HR band can get here. steps: one character
      per level-up (data/armor/level-ranks.json: "1"-"7" the band it needs, "8" G Rank, "a"-"h" the same with a
      material whose rank is not known). {level, why, band}: why it stops there: "" (the top level), "rank" (the next
      level needs `band`) or "unknown" (the next level needs a material nobody can place: never guessed). */
  function levelAt(steps, band) {
    for (var i = 0; i < steps.length; i++) {
      var known = steps.charCodeAt(i) < 58, need = steps.charCodeAt(i) - (known ? 48 : 96);
      if (need > band) return { level: i + 1, why: "rank", band: need };
      if (!known) return { level: i + 1, why: "unknown", band: need };
    }
    return { level: steps.length + 1, why: "", band: 0 };
  }

  /** Sets hrBand on the decorations and cuffs of items ({id: item}) from deco-sources.json: the HR band a hunter can
      first get it in, 0 = G Rank. An item nobody can get here keeps none (itemFits then goes by its name). */
  function setHrBands(items, decoSources) {
    if (!decoSources || !decoSources.hr) return;
    Object.keys(items).forEach(function (id) {
      var it = items[id];
      if (it.obtainable && (it.kind === "d" || it.kind === "c" || it.kind === "g")) it.hrBand = 0;
    });
    Object.keys(decoSources.hr).forEach(function (band) {
      decoSources.hr[band].forEach(function (id) { if (items[id]) items[id].hrBand = Number(band); });
    });
  }

  /** A G-rank decoration by its name (for an item with no hrBand), a Zenith decoration or a G cuff. */
  function gItem(it) {
    if (!it) return false;
    if (it.kind === "c") return !!it.gCuff;
    return !!it.zenith || G_ITEM.test(it.name || "");
  }

  /** Whether a hunter reaches a decoration, Road gem or cuff ({kind, name, zenith, gCuff, hrBand}): an HR hunter (a
      band, no GR) gets what can be had up to that band, a hunter below GR 50 no G cuff. */
  function itemFits(it, h) {
    if (!h || !h.band) return true;
    if (!h.gr) return it && it.hrBand !== undefined ? it.hrBand > 0 && it.hrBand <= h.band : !gItem(it);
    return !(it && it.kind === "c" && it.gCuff && h.gr < G_CUFF_GR);
  }

  function gsrOf(craft) { return craft && craft.length > 5 ? { cls: craft[4], level: craft[5] } : null; }

  /** Whether a hunter (hunter() above, or null) reaches a craft rank. */
  function fits(craft, h) {
    if (!h) return true;
    if (h.band) {
      if (!craft) return false;
      if (craft[0] === "hr" ? craft[2] > h.band : craft[1] > h.gr) return false;
    }
    var g = gsrOf(craft);
    if (g && h.band && !h.gr) return false;   // a GSR needs G Rank
    return !(g && h.gsr !== null && g.level > h.gsr);
  }

  /** "HR band 5", "GR 100", "GSR 300 Long Sword", "HR band 3 · GSR 1 Bow"; "" when the smithy never offers it. */
  function text(craft, classes) {
    if (!craft) return "";
    var g = gsrOf(craft);
    var rank = craft[0] === "gr" ? "GR " + craft[1] : "HR band " + craft[2];
    if (!g) return rank;
    var gsr = "GSR " + g.level + " " + ((classes && classes[g.cls]) || "class " + g.cls);
    return craft[0] === "hr" && craft[2] === 1 ? gsr : rank + " · " + gsr;
  }

  /** A longer line for a tooltip: the band's HRs, how the smithy lists it. */
  function title(craft, bands, classes) {
    if (!craft) return "The smithy never offers it (event, transmog-only or unused)";
    var band = craft[0] === "hr" && bands && bands[craft[2] - 1] ? " (" + bands[craft[2] - 1][1] + ")" : "";
    var out = text(craft, classes) + band + ": " + (HOW[craft[3]] || "");
    var g = gsrOf(craft);
    if (g && craft[3] !== "g") out += "; " + HOW.g;
    return out;
  }

  /** Sort key: HR bands first, then GR, then the GSR level; never offered last. */
  function order(craft) {
    if (!craft) return 1e7;
    var g = gsrOf(craft);
    return (craft[0] === "gr" ? 1000 + craft[1] : craft[2]) * 1000 + (g ? g.level : 0);
  }

  /** Labels of the band chips: the bands' labels, the last one "HR999 / G Rank". */
  function bandLabel(band, bands) {
    if (!band) return "Any";
    var b = bands && bands[band - 1];
    return band === G_BAND ? (b ? b[1] + " / G Rank" : "G Rank") : b ? b[1] : "HR band " + band;
  }

  var api = { G_BAND: G_BAND, ZENITH_GR: ZENITH_GR, G_CUFF_GR: G_CUFF_GR, bandOfHr: bandOfHr, hunter: hunter, fits: fits, gsrOf: gsrOf,
              pieceCraft: pieceCraft, gItem: gItem, itemFits: itemFits, text: text, title: title, order: order,
              bandLabel: bandLabel, TIERS: TIERS, tier: tier, tierHunter: tierHunter, setHrBands: setHrBands,
              levelBand: levelBand, levelAt: levelAt };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ArmorRank = api;
})(typeof self !== "undefined" ? self : this);
