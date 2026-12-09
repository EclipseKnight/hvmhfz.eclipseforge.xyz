#!/usr/bin/env node
/* Checks the loading indicators (js/loading.js, css/styles.css "loading indicators"):

   - the pure part in Node with fake timers: nothing shows for a request under 150 ms, the indicator shows
     after 150 ms and goes when the request ends, two requests keep it on until both end, the idle wait
     starts when the last one ends;
   - in headless Chromium on a slow stand-in API (the Hunters page, js/hunters.js):
       * while the list loads (700 ms): the top bar, a spinner on the "Loading" count, aria-busy on the
         skeleton table, the spinner in the search box (role=status, "Loading…");
       * after it answers: all of them gone;
       * when it fails (503 after 700 ms): the error text shows, the bar and skeleton busy state go, and
         the count's spinner goes once nothing has run for 2 s;
       * a search: the spinner in the box while the slow answer runs, never for a quick answer (under
         150 ms), and a newer search keeps it on when the older one answers first;
       * a guide table cell that holds the word "Loading" gets no spinner;
       * prefers-reduced-motion: no animation on the bar or the spinners;
       * 375 px: the search spinner sits inside the box, no sideways scroll; no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-loading.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const assert = require("assert");
const http = require("http");
const fs = require("fs");
const path = require("path");
const Loading = require("../js/loading.js");

const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };

/* ---- the pure part, with fake timers ---- */

function fakeTimers() {
  let now = 0, id = 0;
  const due = new Map();
  return {
    setTimeout(fn, ms) { due.set(++id, { at: now + ms, fn }); return id; },
    clearTimeout(t) { due.delete(t); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        due.forEach((t, k) => { if (t.at <= end && (!next || t.at < next[1].at)) next = [k, t]; });
        if (!next) break;
        due.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = end;
    }
  };
}

const pure = {
  "delayed: nothing for a quick request": () => {
    const t = fakeTimers(), log = [];
    const d = Loading.delayed(() => log.push("show"), () => log.push("hide"), 150, t);
    d.start(); t.advance(149); d.stop(); t.advance(500);
    assert.deepStrictEqual(log, []);
  },
  "delayed: shows after 150 ms, goes at the end": () => {
    const t = fakeTimers(), log = [];
    const d = Loading.delayed(() => log.push("show"), () => log.push("hide"), 150, t);
    d.start(); t.advance(150);
    assert.deepStrictEqual(log, ["show"]);
    d.start(); t.advance(500); // a second start while on changes nothing
    d.stop();
    assert.deepStrictEqual(log, ["show", "hide"]);
    assert.strictEqual(d.shown(), false);
  },
  "counter: on until every request ends, then the idle wait": () => {
    const t = fakeTimers(), log = [];
    const c = Loading.counter(Loading.delayed(() => log.push("show"), () => log.push("hide"), 150, t),
      Loading.delayed(() => log.push("idle"), () => {}, 2000, t));
    const a = c.begin(), b = c.begin();
    t.advance(200);
    a(); a(); // ending twice counts once
    assert.strictEqual(c.running(), 1);
    assert.deepStrictEqual(log, ["show"]);
    b();
    assert.deepStrictEqual(log, ["show", "hide"]);
    t.advance(1999);
    const again = c.begin(); // a new request stops the idle wait
    t.advance(5000);
    assert.deepStrictEqual(log, ["show", "hide", "show"]);
    again();
    t.advance(2000);
    assert.deepStrictEqual(log, ["show", "hide", "show", "hide", "idle"]);
  }
};
Object.keys(pure).forEach((name) => {
  try { pure[name](); } catch (e) { failures.push(name + ": " + e.message); }
});

/* ---- the browser part ---- */

let chromium;
try { ({ chromium } = require("playwright")); } catch (e) {
  failures.push("playwright not found: run with NODE_PATH=/root/work/pw-tools/node_modules");
}

const root = path.join(__dirname, "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".jpg": "image/jpeg" };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (file.endsWith(path.sep)) file += "index.html";
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});
const CORS = { "Access-Control-Allow-Origin": "*" };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function hunters(q) {
  const items = Array.from({ length: 3 }, (_, i) => ({ id: 100 + i, name: (q || "Hunter") + i, hr: 999, gr: 10, weapon: "Lance",
    guildName: "-", lastLogin: "2026-12-01T00:00:00Z" }));
  return { items, total: q ? 3 : 1234, page: 0, size: 25 };
}

// The Hunters page on a stand-in API: the list answers after `delay(q)` ms (or 503 when fail(q)).
async function huntersPage(browser, opts) {
  const page = await browser.newPage({ viewport: opts.viewport || { width: 1280, height: 900 }, reducedMotion: opts.reducedMotion });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/public/hunters") {
      const q = url.searchParams.get("q") || "";
      await wait(opts.delay(q));
      if (opts.fail && opts.fail(q)) return route.fulfill({ status: 503, headers: CORS, body: "" }).catch(() => {});
      return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(hunters(q)) })
        .catch(() => {});
    }
    return route.fulfill({ status: 404, headers: CORS, body: "" });
  });
  // js/nav.js's Discord counts fall back to Discord's public invite: answer it here too, so nothing leaves the VM
  await page.route("https://discord.com/**", (route) => route.fulfill({ status: 404, headers: CORS, body: "" }));
  await page.goto("http://127.0.0.1:" + server.address().port + "/hunters.html");
  return { page, errors };
}

const state = (page) => page.evaluate(() => {
  const spin = document.querySelector("#hunter-search + .hv-search-spin");
  return {
    bar: !!document.querySelector(".hv-topbar.is-on"),
    barHidden: (document.querySelector(".hv-topbar") || {}).getAttribute ? document.querySelector(".hv-topbar").getAttribute("aria-hidden") : null,
    total: document.getElementById("hunter-total").textContent,
    totalSpin: document.getElementById("hunter-total").classList.contains("hv-loading-text"),
    busy: document.getElementById("hunter-body").closest("[aria-busy=true]") !== null,
    search: !!spin && !spin.hidden,
    searchSaid: spin ? spin.getAttribute("role") + ":" + spin.textContent : "",
    inputBusy: document.getElementById("hunter-search").getAttribute("aria-busy"),
    results: (document.getElementById("hunter-results") || {}).textContent || ""
  };
});

async function slowSuccess(browser) {
  const { page, errors } = await huntersPage(browser, { delay: () => 700 });
  await wait(400);
  let s = await state(page);
  check("load: top bar while the list loads", s.bar && s.barHidden === "true", JSON.stringify(s));
  check("load: spinner on the Loading count", s.totalSpin && s.total === "Loading", JSON.stringify(s));
  check("load: skeleton table aria-busy", s.busy, JSON.stringify(s));
  check("load: spinner in the search box", s.search && s.searchSaid === "status:Loading…" && s.inputBusy === "true", JSON.stringify(s));
  await page.waitForFunction(() => document.getElementById("hunter-total").textContent === "1,234", null, { timeout: 5000 }).catch(() => {});
  await wait(100);
  s = await state(page);
  check("load: all gone after the answer", !s.bar && !s.totalSpin && !s.busy && !s.search && s.inputBusy === null, JSON.stringify(s));
  check("load: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

async function slowFailure(browser) {
  const { page, errors } = await huntersPage(browser, { delay: () => 700, fail: () => true });
  await wait(400);
  let s = await state(page);
  check("fail: indicators while it runs", s.bar && s.totalSpin && s.busy, JSON.stringify(s));
  await page.waitForFunction(() => /Could not load/.test(document.getElementById("hunter-results").textContent), null, { timeout: 5000 }).catch(() => {});
  await wait(100);
  s = await state(page);
  check("fail: the error text shows", /Could not load hunters/.test(s.results) &&
    /could not be loaded/.test(await page.textContent("#hunter-body")), s.results);
  check("fail: bar, busy and search spinner gone", !s.bar && !s.busy && !s.search, JSON.stringify(s));
  await wait(2200);
  s = await state(page);
  check("fail: the count's spinner goes after 2 s with no request", !s.totalSpin, JSON.stringify(s));
  check("fail: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

async function searches(browser) {
  const delays = { "": 50, slow: 900, fast: 30, older: 600, newer: 1500 };
  const { page, errors } = await huntersPage(browser, { delay: (q) => delays[q] === undefined ? 50 : delays[q] });
  await page.waitForFunction(() => document.getElementById("hunter-total").textContent === "1,234", null, { timeout: 5000 });
  // Record every moment the spinner was on screen.
  await page.evaluate(() => {
    window.spinSeen = 0;
    new MutationObserver(() => {
      const s = document.querySelector("#hunter-search + .hv-search-spin");
      if (s && !s.hidden) window.spinSeen++;
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });

  await page.fill("#hunter-search", "fast");
  await wait(700);
  check("search: no spinner for a quick answer", (await page.evaluate(() => window.spinSeen)) === 0);

  await page.fill("#hunter-search", "slow");
  await wait(250 + 400);
  let s = await state(page);
  check("search: spinner while the slow answer runs", s.search && s.inputBusy === "true", JSON.stringify(s));
  await page.waitForFunction(() => document.querySelector("#hunter-body a") && document.querySelector("#hunter-body a").textContent === "slow0",
    null, { timeout: 5000 }).catch(() => {});
  await wait(50);
  s = await state(page);
  check("search: spinner gone after the answer", !s.search && s.inputBusy === null, JSON.stringify(s));

  // An older search answers while the newer one runs: the spinner stays for the newer one.
  await page.fill("#hunter-search", "older");
  await wait(250 + 200);
  await page.fill("#hunter-search", "newer");
  await wait(250 + 600); // the older answer (600 ms) is in by now
  s = await state(page);
  check("search: a newer search keeps the spinner on", s.search, JSON.stringify(s));
  await page.waitForFunction(() => document.querySelector("#hunter-body a") && document.querySelector("#hunter-body a").textContent === "newer0",
    null, { timeout: 5000 }).catch(() => {});
  await wait(50);
  s = await state(page);
  check("search: off after the newer answer", !s.search, JSON.stringify(s));
  check("search: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

async function phone(browser) {
  const { page, errors } = await huntersPage(browser, { delay: () => 1500, viewport: { width: 375, height: 800 } });
  await wait(600);
  const box = await page.evaluate(() => {
    const i = document.getElementById("hunter-search").getBoundingClientRect();
    const s = document.querySelector("#hunter-search + .hv-search-spin").getBoundingClientRect();
    return { inside: s.left >= i.left && s.right <= i.right && s.top >= i.top && s.bottom <= i.bottom,
      wide: document.documentElement.scrollWidth, i: [i.left, i.top, i.right, i.bottom], s: [s.left, s.top, s.right, s.bottom] };
  });
  check("375 px: the search spinner sits inside the box", box.inside, JSON.stringify(box));
  check("375 px: no sideways scroll", box.wide <= 375, String(box.wide));
  check("375 px: no page errors", errors.length === 0, errors.join(" | "));
  await page.close();
}

async function reducedMotion(browser) {
  const { page } = await huntersPage(browser, { delay: () => 1500, reducedMotion: "reduce" });
  await wait(500);
  const anim = await page.evaluate(() => ({
    bar: getComputedStyle(document.querySelector(".hv-topbar"), "::before").animationName,
    text: getComputedStyle(document.getElementById("hunter-total"), "::before").animationName,
    search: getComputedStyle(document.querySelector(".hv-search-spin")).animationName
  }));
  check("reduced motion: nothing moves", anim.bar === "none" && anim.text === "none" && anim.search === "none", JSON.stringify(anim));
  await page.close();
}

async function guide(browser) {
  const page = await browser.newPage();
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => route.fulfill({ status: 404, headers: CORS, body: "" }));
  await page.route("https://discord.com/**", (route) => route.fulfill({ status: 404, headers: CORS, body: "" }));
  await page.goto("http://127.0.0.1:" + server.address().port + "/guide-frontier-armour.html");
  await wait(300);
  const marked = await page.$$eval(".hv-loading-text", (ns) => ns.map((n) => n.textContent));
  check("guide: a table cell saying Loading gets no spinner", marked.length === 0, marked.join(","));
  await page.close();
}

(async () => {
  if (chromium) {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const browser = await chromium.launch();
    try {
      await slowSuccess(browser);
      await slowFailure(browser);
      await searches(browser);
      await phone(browser);
      await reducedMotion(browser);
      await guide(browser);
    } catch (e) {
      failures.push("browser run: " + e.message);
    } finally {
      await browser.close();
      server.close();
    }
  }
  if (failures.length) {
    console.log("loading: " + failures.length + " problem(s)");
    failures.forEach((f) => console.log("  - " + f));
    process.exit(1);
  }
  console.log("loading OK");
})();
