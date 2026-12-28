/* Share links. Discord and X read a page without running its scripts, so /item.html?id=3510 previews as "Item" for
   every item, while /s/item/3510.html (a small file of dev/make-share-pages.py) previews as that item, with its own
   card, and opens the real page. Two things here use those pages:

   - The address bar. Once a page knows what it shows it calls HvShare.write(), which puts the share page's address
     in the address bar (history.replaceState: nothing loads, no history entry), so the address people copy is the
     one that previews. A reload, a bookmark or Back then goes through the share page to the real one
     (js/share-open.js). Only when the share page exists (asked once with HEAD), and never for a search engine, which
     must keep the real address (s/ is noindex). These pages must not use relative links: the base address changes
     (dev/check-embeds.py checks). Code that needs the page's real address asks HvShare.real().
     A weapon and an armour piece are shown on two pages (the list with it open, its own page): the share page opens
     the first of them, and ?in= after its address the other (js/share-open.js), so a reload stays on the same page.
   - The "Copy link" button at the end of the breadcrumbs copies the same address. Hunters, guilds, leaderboards and
     community sets are API data, so their share links are the API's (/share/hunter/<id>, /share/guild/<id>,
     /share/set/<id>, /share/leaderboard/<board>[/<option>]; the API README's "Share links"). They are on another
     host, so the address bar cannot show them: there the button is the way. With no share page it copies the
     page's own address.

   Loaded before the page's own script. The button's few styles are inline so the shared stylesheet (and every page's
   ?v=) does not change for it. */
(function () {
  "use strict";

  var page = location.pathname.replace(/^.*\//, "");
  var API = "https://api.hvmhfz.eclipseforge.xyz";

  // ---------- the address bar ----------

  var CRAWLER = /bot|crawl|spider|slurp|google|bingpreview|yandex|baidu|lighthouse|facebookexternalhit/i;
  var exists = {};      // share page -> true, false, or a promise while asked
  // what the page shows: { file, page, own, where } (own: the parameters the share page stands for; where: its ?in=)
  var now = null;

  function ask(file) {
    if (exists[file] === undefined) {
      exists[file] = fetch(file, { method: "HEAD" }).then(function (r) { return (exists[file] = r.ok); },
        function () { delete exists[file]; return false; });
    }
    return Promise.resolve(exists[file]);
  }

  function query(rest, where) {
    var text = (where ? "in=" + where : "") + (where && rest.toString() ? "&" : "") + rest.toString();
    return text ? "?" + text : "";
  }

  /* Puts the address of what the page shows in the address bar. url: the real address (a URL object); kind and key:
     its share page /s/<kind>/<key>.html (no key: none, the real address is written); own: the url's parameters that
     the share page stands for (the rest, such as filters, stay in the address); where: which page of the thing this is,
     when it is not the one the share page opens. */
  function write(url, kind, key, own, where) {
    var real = url.pathname + url.search + url.hash;
    var me = now = { file: key ? "/s/" + kind + "/" + key + ".html" : null, page: url.pathname, own: new URLSearchParams(), where: where };
    var rest = new URLSearchParams(url.search);
    (own || []).forEach(function (k) { if (rest.has(k)) { me.own.set(k, rest.get(k)); rest.delete(k); } });
    var share = me.file + query(rest, where);
    function put(address) {
      if (address !== location.pathname + location.search + location.hash) history.replaceState(history.state, "", address);
    }
    if (!me.file || CRAWLER.test(navigator.userAgent)) { put(real); return; }
    if (exists[me.file] === true) { put(share + url.hash); keepPlace(me.file); return; }
    put(real);
    ask(me.file).then(function (ok) {
      // not when the page shows something else by now; the #anchor and filters may have changed meanwhile
      if (!ok || now !== me) return;
      var q = new URLSearchParams(location.search);
      me.own.forEach(function (v, k) { q.delete(k); });
      put(me.file + query(q, where) + location.hash);
      keepPlace(me.file);
    });
  }

  /* The page's real address (path, query and hash), whatever the address bar shows. */
  function real() {
    if (!now || !now.file || location.pathname !== now.file) return location.pathname + location.search + location.hash;
    var q = new URLSearchParams(now.own.toString());
    new URLSearchParams(location.search).forEach(function (v, k) { if (!q.has(k) && !(now.where && k === "in")) q.set(k, v); });
    return now.page + (q.toString() ? "?" + q.toString() : "") + location.hash;
  }

  // How this page was reached when it came through its share page (js/share-open.js), read once: a reload or Back.
  var came = null;
  try { came = JSON.parse(sessionStorage.getItem("hv-came")); sessionStorage.removeItem("hv-came"); } catch (e) { came = null; }
  var again = !!came && (came.how === "back_forward" || came.how === "reload");

  // The browser cannot put a page back where it was after a reload or Back through the share page, so the position is
  // kept per share page and held for a moment while the page fills, unless the reader scrolls.
  var kept = false;
  function keepPlace(file) {
    if (kept) return;
    kept = true;
    window.addEventListener("pagehide", function () {
      try { sessionStorage.setItem("hv-y:" + location.pathname, String(Math.round(window.scrollY))); } catch (e) { /* private mode */ }
    });
    if (!again || came.at !== file || page === "weapons.html" || page === "armor.html" || page === "changelog.html") return; // these do it themselves
    var y = 0, stop = false, until = Date.now() + 1500;
    try { y = Number(sessionStorage.getItem("hv-y:" + file)) || 0; } catch (e) { return; }
    if (!y) return;
    ["wheel", "touchstart", "keydown", "pointerdown"].forEach(function (t) {
      window.addEventListener(t, function () { stop = true; }, { once: true, passive: true });
    });
    (function hold() {
      if (stop || Date.now() > until) return;
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y, behavior: "instant" });
      requestAnimationFrame(hold);
    })();
  }

  // A link to a section of this very page, written with its real address, only scrolls there, as before.
  document.addEventListener("click", function (event) {
    var a = event.target.closest ? event.target.closest("a[href]") : null;
    if (!a || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (a.target || a.origin !== location.origin || !a.hash || location.pathname.indexOf("/s/") !== 0) return;
    if (a.pathname + a.search !== real().split("#")[0]) return;
    event.preventDefault();
    location.hash = a.hash;
  });

  // The changelog: the day (and topic) of the #d- anchor. Any other anchor or none: the page itself.
  if (page === "changelog.html") {
    var changelogAddress = function () {
      var day = /^#d-(\d{4}-\d\d-\d\d)(-[a-z0-9-]+)?$/.exec(location.hash);
      if (day || location.pathname !== "/changelog.html") {
        write(new URL("/changelog.html" + location.search + location.hash, location.origin), "changelog", day && day[1], []);
      }
    };
    changelogAddress();
    window.addEventListener("hashchange", changelogAddress);
  }

  // ---------- Copy link ----------

  // The leaderboard's API share link for the board in the hash (as js/leaderboards.js reads it: no hash is
  // this week's top hunters; #hr, #gr and #guilds are old links), or null for a past Road rotation, which
  // has no share link.
  var BOARD_LEGACY = { "": "hunters-week", hr: "hunters-week", gr: "hunters-week", guilds: "rp" };
  var TIMED = { hunters: 1, guilds: 1, monsters: 1 };
  var PERIOD = { week: 1, lastweek: 1, month: 1, lastmonth: 1, all: 1 };
  function boardLink(hash) {
    hash = BOARD_LEGACY.hasOwnProperty(hash) ? BOARD_LEGACY[hash] : hash;
    var parts = hash.split("-");
    if (TIMED[parts[0]]) return "/share/leaderboard/" + parts[0] + "/" + (PERIOD[parts[1]] ? parts[1] : "week");
    if (parts[0] === "rp") return "/share/leaderboard/rp";
    if (parts[0] === "records") return null;   // no share link of its own: the page's address
    if (parts[0] === "tower") {   // the Sky Corridor's: points, or #tower-kills-all, #tower-floors-3
      if (!/^(kills|floors|clears)$/.test(parts[1] || "")) return "/share/leaderboard/tower";
      return "/share/leaderboard/tower/" + parts[1] + "-" + (/^[1-4]$/.test(parts[2] || "") ? parts[2] : "all");
    }
    if (parts[0] === "road") {
      if (/^(\d+|original)$/.test(parts[2] || "")) return null;
      return "/share/leaderboard/road/" + (parts[1] === "solo" ? "solo" : "open");
    }
    return "/share/leaderboard/hunters/week";
  }

  // A monster link may name its old slug (oldSlug, formerSlugs); share pages exist for the current ones.
  function monsterSlug(slug) {
    return fetch("/data/monsters/index.json").then(function (r) { return r.json(); }).then(function (list) {
      var hit = (list || []).filter(function (m) {
        return m.slug === slug || m.oldSlug === slug || (m.formerSlugs || []).indexOf(slug) !== -1;
      })[0];
      return hit ? hit.slug : null;
    });
  }

  // The share page for what this page shows now: {file, query} for a file in /s/, {url} for an API share
  // link, or null.
  function target() {
    var digits = function (v) { return /^\d+$/.test(v || "") ? v : null; };
    // read now, not at load: these pages change their address (?name= becomes ?id=, boards change the hash)
    var current = new URLSearchParams(new URL(real(), location.origin).search);
    var id = digits(current.get("id"));
    if (page === "hunters.html" && id) return Promise.resolve({ url: API + "/share/hunter/" + id });
    if (page === "guilds.html" && id) return Promise.resolve({ url: API + "/share/guild/" + id });
    // a community set: the API's share link names the set (title, weapon, skills) and opens it on community-sets.html
    if (page === "community-sets.html" && id) return Promise.resolve({ url: API + "/share/set/" + id });
    if (page === "leaderboards.html") {
      var board = boardLink(location.hash.slice(1));
      return Promise.resolve(board ? { url: API + board } : null);
    }
    if (page === "monster.html" && /^[a-z0-9-]+$/.test(current.get("m") || "")) {
      return monsterSlug(current.get("m")).then(function (slug) {
        return slug ? { file: "/s/monster/" + slug + ".html", query: "" } : null;
      });
    }
    if (page === "quest.html" && id) return Promise.resolve({ file: "/s/quest/" + id + ".html", query: "" });
    if (page === "item.html" && id) return Promise.resolve({ file: "/s/item/" + id + ".html", query: "" });
    // js/equipment.js and js/armor-db.js write the address of the piece they show
    if ((page === "equipment.html" || page === "armor.html") && now && now.file) return Promise.resolve({ file: now.file, query: "" });
    if (page === "skill.html" && id) return Promise.resolve({ file: "/s/skill/" + id + ".html", query: "" });
    if (page === "source.html" && /^[a-z0-9-]+$/.test(current.get("id") || "")) {
      return Promise.resolve({ file: "/s/source/" + current.get("id") + ".html", query: "" });
    }
    if (page === "weapons.html") {
      var type = /^[a-z-]+$/.test(current.get("type") || "") ? current.get("type") : "great-sword";
      var w = digits(current.get("w"));
      return Promise.resolve({ file: "/s/weapon/" + type + (w ? "-" + w : "") + ".html", query: "" });
    }
    var day = /^#d-(\d{4}-\d\d-\d\d)(-[a-z0-9-]+)?$/.exec(location.hash);
    if (page === "changelog.html" && day) return Promise.resolve({ file: "/s/changelog/" + day[1] + ".html", query: location.hash });
    return Promise.resolve(null);
  }

  // The share page's full address if it exists on the site, else this page's own address.
  // A link to a page of this site carries the monster names this page shows (?names=, js/names.js), so the
  // person it is sent to sees the same names; the share pages pass it on (dev/make-share-pages.py).
  function named(url) { return window.HvNames ? window.HvNames.link(url) : url; }

  function shareUrl() {
    var own = named(location.origin + real());
    return target().then(function (t) {
      if (!t) return own;
      if (t.url) return t.url; // the API answers every id, a 404 page included, so no check is needed
      return ask(t.file).then(function (ok) {
        return ok ? named(location.origin + t.file + t.query) : own;
      });
    }).catch(function () { return own; });
  }

  function copy(text, button) {
    var done = function () {
      button.textContent = "Copied";
      setTimeout(function () { button.textContent = "Copy link"; }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt("Copy this link:", text); });
    } else {
      window.prompt("Copy this link:", text);
    }
  }

  function start() {
    var crumbs = document.querySelector("nav.breadcrumbs");
    if (!crumbs || crumbs.querySelector(".share-copy")) return;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "ghost-btn small share-copy";
    button.textContent = "Copy link";
    button.title = "Copies a link that shows this page's own title and picture when pasted in Discord or X";
    button.style.marginLeft = "auto";
    button.addEventListener("click", function () {
      shareUrl().then(function (url) { copy(url, button); });
    });
    crumbs.style.display = "flex";
    crumbs.style.flexWrap = "wrap";
    crumbs.style.alignItems = "center";
    crumbs.style.gap = "8px";
    crumbs.appendChild(button);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.HvShare = {
    url: shareUrl, write: write, real: real,
    /* whether this page was reached by Back or a reload that went through its share page */
    again: function () { return again; },
    /* the page the reader came from (document.referrer, also through the share page) */
    from: function () { return came && came.from ? came.from : document.referrer; }
  };
})();
