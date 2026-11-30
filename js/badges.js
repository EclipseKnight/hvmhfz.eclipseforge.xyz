/* Badges and bounties: the pieces the account page (js/account-bounties.js), the achievement board
   (js/achievements.js), the hunter page and its card (js/hunters.js) and the admin tab share.

   A badge (API README "Bounties": code, name, tier 1-4, tierName, category, art, ...) is drawn as a tier frame
   (Bronze, Silver, Gold, Frontier: css/bounties.css .hvb-t1..4) holding its art, its icon or its mark:
   - art: the API's `art` field when it names a picture on this site (a path with a leading slash, or a bare file
     name such as "ms-gr500.png", read from the assets/badges folder), else the badge art set by its code (ART
     below). A missing file falls back to the frame;
   - icon: a site path to a monster or item icon, if the API ever sends one (`icon`), drawn inside the frame;
   - else the mark: the badge's initials and number ("G Rank 500" -> "GR500").

   The helpers at the top also run under node (dev/check-bounties.js). Text is always textContent. */
(function (root) {
  "use strict";

  var TIERS = ["", "Bronze", "Silver", "Gold", "Frontier"];
  /* For the canvas (the hunter card): base, light and the mark's ink, the same as css/bounties.css. */
  var TIER_COLOURS = {
    1: { base: "#6e4122", light: "#d8a06a", ring: "#e9b885", ink: "#fff2e2" },
    2: { base: "#4c545c", light: "#dfe6ec", ring: "#eef3f7", ink: "#ffffff" },
    3: { base: "#7d5a12", light: "#ffd66a", ring: "#ffe7a0", ink: "#fff8dc" },
    4: { base: "#24184f", light: "#74e0cf", ring: "#c39bff", ink: "#f4eeff" }
  };
  var CATEGORIES = { rank: "Rank", monsters: "Monsters", road: "Hunting Road", sky: "Sky Corridor",
    events: "Events", weapons: "Weapons", secret: "Secret" };
  var STAGES = { "hr1": "HR 1", "hr2": "HR 2-30", "hr3": "HR 31-50", "hr4": "HR 51-99", "hr5": "HR 100-299",
    "hr6": "HR 300-998", "hr7": "HR 999", "gr1": "GR 1-49", "gr50": "GR 50-99", "gr100": "GR 100-299",
    "zenith": "GR 300-899 (Zenith)", "gr900": "GR 900-998", "end-game": "GR 999 (end game)" };
  var SIZES = { S: "Easy", M: "Medium", H: "Hard", open: "Open" };
  var STOP = { of: 1, the: 1, a: 1, an: 1, and: 1, in: 1 };

  /* The badge art set (design 7.1): the site's monster and item icons on the four tier frames, made by
     dev/make-badges.py from dev/badges/badges.tsv. Files in /assets/badges/, each 64 px with a 128 px twin
     named "@2x" (<name>@2x.png):
     - <code>.png for a badge with one tier (every v1 badge);
     - <code>-t<tier>.png for a stepped badge (v2), one per tier it can reach: it shows its current step's tier.
     ART lists the codes with art and the tiers each has; the script rewrites it. A badge not in ART, or at a tier
     it has no file for, shows the CSS tier frame with its mark. An artist's PNG saved under the same name (and
     listed in dev/badges/hand-made.txt) replaces a badge with no change here. */
  /* make-badges:art (written by dev/make-badges.py from dev/badges/badges.tsv; do not edit by hand) */
  var ART = {"ms-hr2":"1", "ms-hr3":"1", "ms-hr4":"1", "ms-hr5":"1", "ms-hr6":"2", "ms-hr7":"2", "ms-grank":"2",
    "ms-gr50":"1", "ms-gr100":"2", "ms-gr300":"2", "ms-gr500":"2", "ms-gr700":"3", "ms-gr900":"3", "ms-gr999":"3",
    "ms-hunts-100":"1", "ms-hunts-500":"2", "ms-hunts-1000":"3", "ms-road-30":"1", "ms-road-50":"2",
    "ms-road-100":"3", "ms-road-solo-30":"2", "ms-road-solo-50":"3", "ms-road-solo-100":"4", "ms-duremudira":"2",
    "ms-duremudira-1":"2", "ms-duremudira-2":"3", "ms-duremudira-3":"3", "ms-duremudira-4":"3",
    "ms-duremudira-all":"4", "ms-sky-floors-25":"1", "ms-sky-floors-75":"2", "ms-sky-floors-150":"2",
    "ms-sky-floors-300":"3", "ms-sky-floors-500":"3", "ms-musou-10":"4", "ms-musou-50":"4", "ms-musou-100":"4",
    "hunter-rank":"12", "g-rank":"23", "hunts":"1234", "road":"1234", "road-solo":"234", "sky-districts":"234",
    "sky-floors":"123", "duremudira-slayer":"234", "endless-climb":"234", "mastery-great-sword":"123",
    "mastery-long-sword":"123", "mastery-sword-and-shield":"123", "mastery-dual-blades":"123",
    "mastery-hammer":"123", "mastery-hunting-horn":"123", "mastery-lance":"123", "mastery-gunlance":"123",
    "mastery-tonfa":"123", "mastery-switch-axe":"123", "mastery-magnet-spike":"123", "mastery-light-bowgun":"123",
    "mastery-heavy-bowgun":"123", "mastery-bow":"123", "master-of-all":"4", "quests-cleared":"123", "zenith":"23",
    "musou":"34", "musou-slayer":"4", "raviente":"123", "speedrun-cup":"134", "vs-bracket":"124", "festival":"12",
    "diva-defense":"13", "veteran":"123", "solo-zenith-4":"3", "solo-extreme-raviente":"4", "encyclopedia":"4",
    "upper-shiten":"3", "first-supremacy":"2", "first-exotic":"2", "first-hardcore":"2", "capture-100":"2",
    "join-guild":"1", "hunt-10-hunters":"2", "festival-winner":"2", "founding-hunter":"3", "speedrunner":"3",
    "one-more-floor":"2", "never-give-up":"2", "old-faithful":"2", "marathon":"2", "matching-set":"2",
    "best-friends":"2", "social-butterfly":"3", "jack-of-all-trades":"2", "festival-regular":"2", "cup-regular":"2",
    "three-peat":"4", "clean-sweep":"3"};
  /* /make-badges:art */

  function tier(n) { n = Number(n); return n >= 1 && n <= 4 ? n : 1; }
  function tierName(badge) { return (badge && badge.tierName) || TIERS[tier(badge && badge.tier)]; }
  function categoryName(code) { return CATEGORIES[code] || (code ? String(code).charAt(0).toUpperCase() + String(code).slice(1) : "Other"); }
  function stageName(stage) { return STAGES[stage] || String(stage || ""); }
  function sizeName(size) { return SIZES[size] || String(size || ""); }

  /* "G Rank 500" -> "GR500", "Hunter of 1,000" -> "H1K", "Duremudira, 1st District" -> "DD1", "Every District" -> "ED". */
  function mark(name) {
    var words = String(name || "").replace(/[^\w\s,]/g, " ").split(/\s+|,(?![0-9]{3}\b)\s*/).filter(Boolean);
    var letters = "", number = "";
    words.forEach(function (w) {
      var digits = w.replace(/,/g, "");
      if (/^\d+(st|nd|rd|th)?$/i.test(digits)) {
        if (!number) {
          var n = parseInt(digits, 10);
          number = n >= 1000 && n % 1000 === 0 ? n / 1000 + "K" : String(n);
        }
        return;
      }
      if (STOP[w.toLowerCase()] || letters.length >= 2) return;
      letters += /^[A-Z]{2,}$/.test(w) ? w.slice(0, 2 - letters.length) : w.charAt(0).toUpperCase();
    });
    if (!letters && !number) return "?";
    if (words.length === 1 && !number && /^[A-Za-z]{2,}$/.test(words[0])) return words[0].charAt(0).toUpperCase() + words[0].charAt(1);
    return letters + number;
  }

  /* Only pictures on this site: a path from the site root, or a bare "x.png" in the folder given. */
  function sitePicture(value, folder) {
    var text = String(value || "");
    if (/^\/(?!\/)[\w\/.-]+\.(png|webp|gif|svg)$/i.test(text) && text.indexOf("..") === -1) return text;
    if (folder && /^[\w.-]+\.(png|webp|gif|svg)$/i.test(text) && text.indexOf("..") === -1) return folder + text;
    return null;
  }
  /* A secret badge no one has earned comes as "???" (API BountyViews.board): its art would give it away. */
  function unrevealed(badge) { return !!(badge && badge.secret && badge.name === "???"); }
  function artSrc(badge) {
    if (!badge || unrevealed(badge)) return null;
    var named = sitePicture(badge.art, "/assets/badges/");
    if (named) return named;
    var code = String(badge.code || ""), tiers = Object.prototype.hasOwnProperty.call(ART, code) ? ART[code] : "";
    var t = String(tier(badge.tier));
    if (tiers.indexOf(t) === -1) return null;
    return "/assets/badges/" + code + (tiers.length === 1 ? "" : "-t" + t) + ".png";
  }
  /* The 128 px twin of a picture in /assets/badges/ (every PNG there has one; dev/check-badges.py), else null. */
  function art2x(src) { return /^\/assets\/badges\/[\w.-]+\.png$/.test(src || "") && !/@2x\.png$/.test(src) ? src.replace(/\.png$/, "@2x.png") : null; }
  function iconSrc(badge) { return sitePicture(badge && badge.icon, null); }

  /* "3 / 5" and the bar's width (0-100). */
  function progress(p, goal) {
    var have = Math.max(0, Number(p) || 0), want = Math.max(1, Number(goal) || 1);
    return { text: have.toLocaleString("en-US") + " / " + want.toLocaleString("en-US"),
      pct: Math.min(100, Math.round(have / want * 1000) / 10) };
  }

  /* "2d 4h left", "5h 20m left", "12m left", "ended". */
  function timeLeft(iso, nowMs) {
    var end = Date.parse(iso || "");
    if (isNaN(end)) return "";
    var mins = Math.floor((end - (nowMs === undefined ? Date.now() : nowMs)) / 60000);
    if (mins <= 0) return "ended";
    var d = Math.floor(mins / 1440), h = Math.floor(mins % 1440 / 60), m = mins % 60;
    if (d) return d + "d " + h + "h left";
    if (h) return h + "h " + m + "m left";
    return m + "m left";
  }

  /* "Armor Sphere ×2, Mega Potion ×3, 2,000 Zenny": a reward's items in words (its label when it has no items). */
  function rewardText(reward) {
    if (!reward) return "";
    var items = Array.isArray(reward.items) ? reward.items : [];
    if (!items.length) return String(reward.label || "");
    return items.map(function (i) {
      var name = String(i.name || "");
      var qty = Number(i.qty) || 1;
      if (i.type === 10 || i.type === 20 || i.type === 21) return qty.toLocaleString("en-US") + " " + name;
      return qty > 1 ? name + " ×" + qty : name;
    }).join(", ");
  }

  /* What the player does with a finished bounty's reward. */
  function rewardState(b) {
    if (!b || b.state !== "done") return "";
    if (b.rewardState === "paid") {
      return b.claimed ? "Reward claimed" : "Reward waiting in Claim Items (at the Guide or the Gacha Cat)";
    }
    if (b.rewardState === "held") return "Done. Rewards are not switched on yet, so this one is not paid";
    return "Done";
  }

  var Helpers = { TIERS: TIERS, TIER_COLOURS: TIER_COLOURS, CATEGORIES: CATEGORIES, tier: tier, tierName: tierName,
    categoryName: categoryName, stageName: stageName, sizeName: sizeName, mark: mark, artSrc: artSrc, art2x: art2x, iconSrc: iconSrc,
    ART: ART,
    sitePicture: sitePicture, progress: progress, timeLeft: timeLeft, rewardText: rewardText, rewardState: rewardState };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = Helpers;
    return;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function markNode(badge) {
    var text = mark(badge && badge.name);
    var span = el("span", "hvb-mark" + (text.length > 4 ? " is-long" : ""), text);
    span.setAttribute("aria-hidden", "true");
    return span;
  }

  /* A badge: <span class="hvb hvb-t3 hvb-md" role="img" aria-label="G Rank 700, Gold badge">. size: sm, md, lg. */
  function node(badge, size) {
    var b = badge || {};
    var box = el("span", "hvb hvb-t" + tier(b.tier) + " hvb-" + (size || "md"));
    box.setAttribute("role", "img");
    box.setAttribute("aria-label", (b.name || "Badge") + ", " + tierName(b) + " badge");
    box.title = (b.name || "Badge") + " · " + tierName(b);
    var art = artSrc(b), icon = iconSrc(b);
    if (art || icon) {
      var img = el("img", art ? "hvb-art" : "hvb-icon");
      img.alt = "";
      img.decoding = "async";
      img.loading = "lazy";
      img.onerror = function () {
        img.onerror = null;
        img.remove();
        box.classList.remove("has-art");
        box.appendChild(markNode(b));
      };
      if (art && art2x(art)) img.srcset = art + " 1x, " + art2x(art) + " 2x";
      img.src = art || icon;
      if (art) box.classList.add("has-art");
      box.appendChild(img);
    } else {
      box.appendChild(markNode(b));
    }
    return box;
  }

  /* A badge on a canvas (the hunter card): the tier frame, then the art or icon (img, loaded) or the mark. */
  function draw(ctx, badge, x, y, size, img, font) {
    var c = TIER_COLOURS[tier(badge && badge.tier)];
    var r = size / 2, cx = x + r, cy = y + r;
    ctx.save();
    if (img && artSrc(badge)) {
      ctx.drawImage(img, x, y, size, size);
      ctx.restore();
      return;
    }
    var g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    g.addColorStop(0, c.light);
    g.addColorStop(1, c.base);
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = c.ring;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.stroke();
    if (img) {
      var s = size * 0.62;
      ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);
    } else {
      var text = mark(badge && badge.name);
      var px = Math.round(size * (text.length > 4 ? 0.21 : text.length > 3 ? 0.25 : text.length > 2 ? 0.3 : 0.38));
      ctx.font = "800 " + px + "px " + (font || "system-ui, sans-serif");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.strokeText(text, cx, cy + 1);
      ctx.fillStyle = c.ink;
      ctx.fillText(text, cx, cy + 1);
    }
    ctx.restore();
  }

  /* The picture to load for a badge on the canvas (the 128 px art: the card is drawn at 1.5x), or null (the mark is drawn). */
  function pictureFor(badge) { var art = artSrc(badge); return art2x(art) || art || iconSrc(badge); }

  root.HvBadges = Object.assign({ node: node, draw: draw, pictureFor: pictureFor, el: el }, Helpers);
})(typeof window !== "undefined" ? window : this);
