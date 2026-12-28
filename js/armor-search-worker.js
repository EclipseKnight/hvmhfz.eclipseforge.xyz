/* The skill search (js/armor-search.js) in a Web Worker, so a long search never freezes the Set builder.

   Messages in:   {type: "search", query}   starts a search (a running one is dropped)
                  {type: "cancel"}          drops the running search; nothing more is sent for it
                  {type: "stop"}            ends the running search now and sends what it found ("done", with
                                            stats.stopped and truncated: a partial list)
                  {type: "more", id, query, set}   the skills that still fit one set (moreSkills); answered with
                                            {type: "more", id, result: {skills, ms, error}}
   Messages out:  {type: "progress", done, total, found, kept, pass, passes, relaxed, without, ms, band, checked,
                                    phase, refusedDone, refusedTotal}
                                                    now and then while it runs (js/armor-search.js start)
                  {type: "partial", result}         the best sets found so far, while it runs ({results, partial:
                                                    true, truncated, stats}: the list can still change), from
                                                    PARTIAL_FIRST_MS on, at most every PARTIAL_MS and only when the
                                                    list changed, so a long search is usable before it ends
                  {type: "done", result}            {results, stats, truncated}; when the search could not run
                                                    (data did not load, bad query) results is empty and
                                                    stats.error says why

   The data (data/armor/*.json, data/weapons/index.json and the query's weapon class) is loaded once, from paths
   next to this file's folder, and kept for later searches. The search runs in short steps (STEP_MS) with a
   pause between them, so a "cancel" or a new "search" is heard at once.

   docs/armor-set-builder.md "Skill search". */
/* global importScripts, ArmorSearch */
// the page's ?v= on this file versions the scripts it loads too, so a new search engine is never mixed with an old one
var SCRIPT_V = self.location.search;
importScripts("armor-rules.js" + SCRIPT_V, "armor-calc.js" + SCRIPT_V, "armor-owned.js" + SCRIPT_V,
              "armor-rank.js" + SCRIPT_V, "armor-search.js" + SCRIPT_V);

(function () {
  "use strict";

  var STEP_MS = 40;
  var PARTIAL_FIRST_MS = 600, PARTIAL_MS = 1000;   // the sets so far: not for a search that ends at once, then 1 a second
  var run = 0;          // the current search's number; an older one stops at its next step
  var current = null;   // the running search's job, for "stop"

  function getJson(rel) {
    // the filter lists go with the page's filters: this file's ?v= keeps an old cached copy out
    var v = rel === "data/armor/deco-sources.json" || rel === "data/armor/level-ranks.json" ? SCRIPT_V : "";
    return fetch(new URL("../" + rel + v, self.location.href).href).then(function (res) {
      if (!res.ok) throw new Error(rel + ": " + res.status);
      return res.json();
    });
  }

  function done(my, result) {
    if (my === run) self.postMessage({ type: "done", result: result });
  }

  function pump(my, job, at) {
    if (my !== run) return;
    var finished, part = null, t;
    try {
      finished = job.step(STEP_MS);
      t = Date.now();
      if (!finished && t - at.start >= PARTIAL_FIRST_MS && t - at.partial >= PARTIAL_MS) part = job.partial();
    } catch (err) {
      done(my, ArmorSearch.failed(err));
      return;
    }
    if (finished) { current = null; done(my, job.result()); return; }
    if (part) { at.partial = t; self.postMessage({ type: "partial", result: part }); }
    setTimeout(function () { pump(my, job, at); }, 0);
  }

  self.onmessage = function (event) {
    var msg = event.data || {};
    if (msg.type === "cancel") { run++; current = null; return; }
    if (msg.type === "stop") {
      // the search ends here; the next pump step (or this) sends its partial result
      if (current) { current.stop(); var job = current; current = null; done(run, job.result()); run++; }
      return;
    }
    if (msg.type === "more") {
      // more skills that still fit one set (js/armor-search.js moreSkills); a helper worker, not the search's
      ArmorSearch.loadData(getJson, msg.query).then(function () {
        self.postMessage({ type: "more", id: msg.id, result: ArmorSearch.moreSkills(msg.query, msg.set) });
      }).catch(function (err) {
        self.postMessage({ type: "more", id: msg.id, result: { skills: [], error: String(err && err.message || err) } });
      });
      return;
    }
    if (msg.type !== "search") return;
    var my = ++run;
    ArmorSearch.loadData(getJson, msg.query).then(function () {
      if (my !== run) return;
      var job = ArmorSearch.start(msg.query, function (p) {
        if (my === run) self.postMessage(Object.assign({ type: "progress" }, p));
      });
      current = job;
      pump(my, job, { start: Date.now(), partial: 0 });
    }).catch(function (err) { done(my, ArmorSearch.failed(err)); });
  };
})();
