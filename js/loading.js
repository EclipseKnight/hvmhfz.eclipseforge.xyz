/* Loading indicators for every page (window.HvLoading). Each page loads this in its <head>, before any
 * other script, so it sees every request the page makes.
 *
 * 1. The top bar: every fetch() counts while it runs (until its body is read). When one has run for
 *    150 ms a thin gold bar slides along the top of the window; it goes when the last one ends. Quick
 *    requests (and the Worlds page's 30-second refreshes when they are quick) never show it.
 * 2. "Loading" text gets a spinner: an element whose whole text starts with "Loading" (the "Loading the
 *    sets." notes, the "Loading" cells of an empty table, the "Loading" counts in page headings) gets the
 *    class hv-loading-text (a small spinner before the text) for as long as its text says so; when the
 *    page writes the result or its error text there, the spinner goes. Table cells count only as
 *    .empty-cell (a guide table can hold the word "Loading"); data-no-loading on an element opts it and
 *    everything inside out. A skeleton (the .skeleton / .skeleton-line placeholders) gets no spinner.
 *    Some pages leave their "Loading" text when a request fails (and show the error elsewhere): once no
 *    request has run for 2 seconds, the spinners on the page go, so none spins forever.
 * 3. Skeletons tell screen readers: the element holding a skeleton gets aria-busy="true" until the
 *    skeleton is replaced.
 * 4. HvLoading.search(input, promise): a spinner at the right end of a search box that fetches, from
 *    the request until its answer (or failure). A newer search on the same box takes over, so the
 *    older answer does not hide the spinner of the newer one. Nothing shows under 150 ms.
 *
 * Every animation stops under prefers-reduced-motion (css/styles.css, "loading indicators"). The pure
 * timing part (show after a delay, never for a quick request) is checked in Node by dev/check-loading.js,
 * the rest in headless Chromium on a slow stand-in API. */
(function (root) {
  "use strict";

  var DELAY = 150; // ms before an indicator shows: shorter requests never flicker one
  var SETTLE = 2000; // ms with no request running before leftover "Loading" spinners go

  /** An indicator that shows only once something has run for `delay` ms. start() may be called again
   * while it runs; stop() hides it (or cancels the pending show). */
  function delayed(show, hide, delay, timers) {
    timers = timers || root;
    var timer = null;
    var on = false;
    return {
      start: function () {
        if (on || timer !== null) return;
        timer = timers.setTimeout(function () { timer = null; on = true; show(); }, delay === undefined ? DELAY : delay);
      },
      stop: function () {
        if (timer !== null) { timers.clearTimeout(timer); timer = null; }
        if (on) { on = false; hide(); }
      },
      shown: function () { return on; }
    };
  }

  /** Counts running jobs and keeps `indicator` on while there is at least one. `idle` (optional) is an
   * indicator started when the count drops to zero and stopped when a job begins. */
  function counter(indicator, idle) {
    var running = 0;
    return {
      begin: function () {
        running++;
        if (idle) idle.stop();
        indicator.start();
        var ended = false;
        return function end() {
          if (ended) return;
          ended = true;
          running--;
          if (running <= 0) { running = 0; indicator.stop(); if (idle) idle.start(); }
        };
      },
      running: function () { return running; }
    };
  }

  /** True when an element's text asks for a spinner (see 2. above). */
  var LOADING = /^Loading\b/;
  var NEVER = { A: 1, BUTTON: 1, LABEL: 1, OPTION: 1, SCRIPT: 1, STYLE: 1, TEXTAREA: 1, TITLE: 1, TH: 1, CODE: 1, PRE: 1 };
  function wantsSpinner(node) {
    if (!node || node.nodeType !== 1 || NEVER[node.tagName] || node.children.length) return false;
    if (node.tagName === "TD" && !node.classList.contains("empty-cell")) return false;
    var text = (node.textContent || "").trim();
    if (text.length > 100 || !LOADING.test(text)) return false;
    if (node.closest && node.closest("[data-no-loading], .skeleton, .skeleton-line")) return false;
    return true;
  }

  var api = { DELAY: DELAY, SETTLE: SETTLE, delayed: delayed, counter: counter, wantsSpinner: wantsSpinner };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  /* ---------- 1. the top bar ---------- */

  var bar = null;
  var requests = counter(delayed(function () {
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "hv-topbar";
      bar.setAttribute("aria-hidden", "true"); // screen readers hear the page's own "Loading" text and aria-busy
    }
    if (!bar.parentNode && document.body) document.body.appendChild(bar);
    bar.classList.add("is-on");
  }, function () {
    if (bar) bar.classList.remove("is-on");
  }), delayed(function () { settle(); }, function () {}, SETTLE));

  // The request counts until its body is read: fetch() itself answers when the headers come, but a big
  // JSON file is still downloading then. The page's .then() reads the body straight away, before a zero
  // timeout fires; a response nobody reads ends the count at that timeout.
  var BODY = ["json", "text", "blob", "arrayBuffer", "formData"];
  function follow(response, end) {
    if (!response || typeof response !== "object") { end(); return; }
    var reading = false;
    BODY.forEach(function (name) {
      var read = response[name];
      if (typeof read !== "function") return;
      try {
        response[name] = function () {
          reading = true;
          var p = read.apply(response, arguments);
          p.then(end, end);
          return p;
        };
      } catch (e) { /* a frozen object: the count ends at the timeout */ }
    });
    root.setTimeout(function () { if (!reading) end(); }, 0);
  }

  if (typeof root.fetch === "function" && !root.fetch._hvLoading) {
    var nativeFetch = root.fetch;
    var tracked = function () {
      var p = nativeFetch.apply(root, arguments);
      var end = requests.begin();
      p.then(function (response) { follow(response, end); }, end);
      return p;
    };
    tracked._hvLoading = true;
    root.fetch = tracked;
  }

  /* ---------- 2 and 3. "Loading" text and skeletons ---------- */

  var marked = [];   // elements with the spinner class
  var busy = [];     // elements with aria-busy for their skeleton

  function scan(node) {
    if (!node || node.nodeType !== 1) return;
    if ((node.textContent || "").indexOf("Loading") !== -1) {
      var all = [node].concat(Array.prototype.slice.call(node.querySelectorAll("*")));
      all.forEach(function (n) {
        if (wantsSpinner(n) && !n.classList.contains("hv-loading-text")) {
          n.classList.add("hv-loading-text");
          marked.push(n);
        }
      });
    }
    var skeletons = node.matches(".skeleton, .skeleton-line") ? [node] : [];
    skeletons = skeletons.concat(Array.prototype.slice.call(node.querySelectorAll(".skeleton, .skeleton-line")));
    skeletons.forEach(function (s) {
      var holder = s.parentNode && s.parentNode.closest ? s.parentNode.closest("[id], section, table") || s.parentNode : s.parentNode;
      if (holder && holder.nodeType === 1 && holder.getAttribute("aria-busy") !== "true") {
        holder.setAttribute("aria-busy", "true");
        busy.push(holder);
      }
    });
  }

  function recheck() {
    marked = marked.filter(function (n) {
      if (n.isConnected && wantsSpinner(n)) return true;
      n.classList.remove("hv-loading-text");
      return false;
    });
    busy = busy.filter(function (n) {
      if (n.isConnected && n.querySelector(".skeleton, .skeleton-line")) return true;
      n.removeAttribute("aria-busy");
      return false;
    });
  }

  // No request for SETTLE ms: whatever still says "Loading" is not waiting on one any more.
  function settle() {
    marked.forEach(function (n) { n.classList.remove("hv-loading-text"); });
    marked = [];
  }

  function watch() {
    scan(document.body);
    if (!root.MutationObserver) return;
    new MutationObserver(function (changes) {
      changes.forEach(function (c) {
        if (c.type === "childList") Array.prototype.forEach.call(c.addedNodes, scan);
        else if (c.type === "characterData" && c.target.parentNode) scan(c.target.parentNode);
      });
      recheck();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
  else watch();

  /* ---------- 4. search boxes that fetch ---------- */

  function search(input, promise) {
    if (!input || !promise || typeof promise.then !== "function") return promise;
    var s = input._hvSearch;
    if (!s) {
      var spin = document.createElement("span");
      spin.className = "hv-spin hv-search-spin";
      spin.setAttribute("role", "status");
      spin.hidden = true;
      var said = document.createElement("span");
      said.className = "visually-hidden";
      spin.appendChild(said);
      s = input._hvSearch = { token: 0, spin: spin };
      s.indicator = delayed(function () {
        if (!spin.parentNode && input.parentNode) input.parentNode.insertBefore(spin, input.nextSibling);
        // Next to the input in the same parent, so both have the same offsetParent: inside its right end.
        spin.style.top = (input.offsetTop + (input.offsetHeight - 14) / 2) + "px";
        spin.style.left = (input.offsetLeft + input.offsetWidth - 14 - 12) + "px";
        spin.hidden = false;
        said.textContent = "Loading…";
        input.classList.add("is-searching");
        input.setAttribute("aria-busy", "true");
      }, function () {
        spin.hidden = true;
        said.textContent = "";
        input.classList.remove("is-searching");
        input.removeAttribute("aria-busy");
      });
    }
    var token = ++s.token;
    s.indicator.start();
    var end = function () { if (token === s.token) s.indicator.stop(); };
    promise.then(end, end);
    return promise;
  }

  api.search = search;
  api.running = requests.running;
  root.HvLoading = api;
})(typeof window !== "undefined" ? window : this);
