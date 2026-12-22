/* A stand-in for js/armor-search-worker.js (the armour search engine, docs/armor-set-builder.md "Skill search") that
   the Set builder checks serve in its place, so they test the Find sets tab against the worker's messages without
   depending on the engine's answers:
     {type: "search", query} -> {type: "progress", done, total} x3 (with 4 wanted skills the second one is the
                                 "refused" phase: refusedDone 1 of refusedTotal 4) -> {type: "done", result}
                                (a slow search, below, also sends {type: "partial", result} with the first set after
                                its first step: the best sets so far, as the real worker sends while it runs)
     {type: "cancel"}        -> nothing more for that search (as the real worker)
     {type: "stop"}          -> {type: "done"} at once with the first set only, stats.stopped, truncated (a partial
                                list, as the real worker)
   The result holds two fixed sets made of real pieces (Rathalos Helm/Mail/Greaves; the second with an Attack G in
   the helm) for the query's weapon class, and echoes the query in result.stats.query so a check can read what the
   page sent; met and missing are left to the page's calculator (met: true, missing: []). A query whose first wanted
   skill is 0 answers {type: "error"}; one with 4 or more wanted skills is slow (a second a step), so a check can
   cancel it. A query that wants Focus+1 gets the Gore Helm (automatic Focus+2) in the first set; Focus+1 and one
   more skill answers no set, stopped at the time limit (truncated, stats.timedOut); Focus+1 and two more answers no
   set after trying every set (stats.relaxed). Only the fast checks (dev/check-set-builder*.js) use it; dev/check-set-builder.js also runs the real
   worker. */
"use strict";

var timer = null;
var running = null;   // the query of the search under way, for "stop"

function sets(query) {
  var cls = query.weaponClass === null || query.weaponClass === undefined ? 7 : query.weaponClass;
  var weapon = cls === 7 ? [7, 31, [], []] : [cls, 0, [], []];
  var base = [["head", 29, 7, []], ["chest", 32, 7, []], ["arms", 0, 1, []], ["waist", 0, 1, []], ["legs", 33, 7, []]];
  var withDeco = JSON.parse(JSON.stringify(base));
  withDeco[0][3] = [5100];
  // Focus+1 (skill 303) wanted: the Gore Helm's automatic Focus+2 (no Focus points) meets it, as the real engine has it
  if ((query.wanted || []).some(function (w) { return w.skill === 303; })) withDeco[0] = ["head", 11400, 1, []];
  return [
    { set: { v: 1, data: "", weapon: weapon, armour: withDeco, cuffs: [] }, skills: [], extraSkills: [], defence: 0, res: {}, freeSlots: 5, score: 2,
      met: true, missing: [] },
    { set: { v: 1, data: "", weapon: weapon, armour: base, cuffs: [] }, skills: [], extraSkills: [], defence: 0, res: {}, freeSlots: 6, score: 1,
      met: true, missing: [] }
  ];
}

self.onmessage = function (e) {
  var m = e.data || {};
  if (m.type === "cancel") {
    clearTimeout(timer);
    return;
  }
  if (m.type === "stop") {
    clearTimeout(timer);
    if (running) self.postMessage({ type: "done", result: { results: sets(running).slice(0, 1), stats: { query: running, ms: 50, stopped: true }, truncated: true } });
    running = null;
    return;
  }
  if (m.type !== "search") return;
  var query = m.query || {};
  running = query;
  if (query.wanted && query.wanted[0] && query.wanted[0].skill === 0) {
    self.postMessage({ type: "error", message: "no such skill" });
    return;
  }
  var step = 0;
  function tick() {
    step++;
    var slow = (query.wanted || []).length >= 4;
    // (a slow search's second message: the last phase, checking the sets the skill limit refused at first, 1 of 4)
    self.postMessage(Object.assign({ type: "progress", done: step * 100, total: 300, found: step, kept: step, pass: 1, passes: 1, relaxed: false, ms: step * 30 },
      slow && step === 2 ? { checked: 7, phase: "refused", refusedDone: 1, refusedTotal: 4 } : {}));
    if (step === 1 && (query.wanted || []).length >= 4) {
      self.postMessage({ type: "partial", result: { results: sets(query).slice(0, 1), partial: true, truncated: true, stats: { query: query, ms: 30, partial: true } } });
    }
    if (step < 3) { timer = setTimeout(tick, slow ? (step === 2 ? 3000 : 1000) : 30); return; }
    running = null;
    // Focus+1 and one more skill: no set, and some sets could not be ruled in or out (unsettled: not complete);
    // Focus+1 and two more: no set after trying every set, also without one skill (relaxed)
    var focus = (query.wanted || []).some(function (w) { return w.skill === 303; }), n = (query.wanted || []).length;
    if (focus && n === 2) self.postMessage({ type: "done", result: { results: [], stats: { query: query, ms: 10000, unsettled: 3, complete: false }, truncated: true } });
    else if (focus && n === 3) self.postMessage({ type: "done", result: { results: [], stats: { query: query, ms: 900, relaxed: true, complete: true }, truncated: false } });
    else self.postMessage({ type: "done", result: { results: sets(query), stats: { query: query, ms: 90, complete: true }, truncated: false } });
  }
  timer = setTimeout(tick, 10);
};
