#!/usr/bin/env node
/* Checks the small pictures at the names in the guides (a.pl-chip, js/places.js, css/places.css) in headless Chromium.

   Mouse at 1280 px, touch at 390 px, and the keyboard (Enter): the card opens with the right title, a big picture that loads,
   a way there and the link to the Mezeporta map; Escape, the cross and the Back button close it and the focus is back at the
   name; the card of a quest counter links its quests, and data/places.json and the guide pages lead to each counter's page
   (/source.html?id=, dev/make-quest-counters.py); the card stays inside the screen. A click with Ctrl is left to the browser. Without scripts, and when
   data/place-cards.json does not load, the picture is a plain link to the map, and its #anchor exists there. The guides do not
   scroll sideways, and nothing moves while their pictures load (the browser's own layout shift count).

     NODE_PATH=/root/work/pw-tools/node_modules [SHOTS=dir] node dev/check-places.js

   Which names must have a picture: python3 dev/make-places.py --check. Exit code 0 = all as expected. */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png" };
const cards = JSON.parse(fs.readFileSync(path.join(ROOT, "data/place-cards.json"), "utf8"));
const PAGES = ["guide-frontier-basics", "guide-frontier-progression", "guide-frontier-systems", "guide-frontier-hunsterverse", "guide-frontier-quests-food", "food"];
let failed = 0, checks = 0;
function check(ok, msg) { checks++; if (!ok) { failed++; console.log("FAIL " + msg); } }

const server = http.createServer(function (req, res) {
  const file = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]).replace(/\.\.+/g, ""));
  fs.readFile(file, function (err, data) {
    res.writeHead(err ? 404 : 200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    res.end(err ? "" : data);
  });
});

async function open(browser, options, page, routes) {
  const context = await browser.newContext(options);
  await context.route("**/*", function (route) {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();         // no API, no fonts, no models: only this copy of the site
    if (routes && routes.test(url.pathname)) return route.fulfill({ status: 404, body: "" });
    return route.continue();
  });
  const tab = await context.newPage();
  await tab.goto(base + "/" + page + ".html", { waitUntil: "load" });
  return tab;
}

/* The first name with a picture that is on screen in the page (food.html has tabs). */
const CHIP = "main a.pl-chip:not(.pl-only):visible";

async function isOpen(tab) { return tab.locator("#place-card").evaluate(function (n) { return n.open; }).catch(function () { return false; }); }

async function look(tab, chip, how) {
  const id = await chip.getAttribute("data-place"), href = await chip.getAttribute("href"), card = cards[id];
  await tab.waitForSelector("#place-card[open] .pl-card-pic", { timeout: 5000 }).catch(function () {});
  check(await isOpen(tab), how + ": the card of " + id + " opens");
  if (!(await isOpen(tab))) return;
  await tab.waitForFunction(function () { const i = document.querySelector("#place-card .pl-card-pic"); return i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 })
    .catch(function () { check(false, how + ": the big picture of " + id + " loads"); });
  const seen = await tab.locator("#place-card").evaluate(function (n) {
    const box = n.getBoundingClientRect();
    return { text: n.textContent, href: n.querySelector(".pl-card-text a").getAttribute("href"), alt: n.querySelector(".pl-card-pic").alt,
      quests: [...n.querySelectorAll('a[href^="/source.html"]')].map(function (a) { return a.getAttribute("href"); }),
      inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth + 0.5 && box.bottom <= innerHeight + 0.5 };
  });
  check(seen.text.includes(card.title) && seen.text.includes(card.how), how + ": title and way there of " + id);
  check(seen.href === href && seen.alt === card.alt, how + ": map link and alt text of " + id);
  check(JSON.stringify(seen.quests) === JSON.stringify((card.quests || []).map(function (c) { return "/source.html?id=" + c[0]; })), how + ": the quest lists of " + id);
  check(seen.inside, how + ": the card of " + id + " is inside the screen");
}

async function closed(tab, chip, how) {
  await tab.waitForFunction(function () { return !document.querySelector("#place-card").open; }, null, { timeout: 3000 }).catch(function () {});
  check(!(await isOpen(tab)), how + " closes the card");
  check(await chip.evaluate(function (n) { return document.activeElement === n; }), how + ": the focus is back at the name");
}

let base = "";
(async function () {
  await new Promise(function (ok) { server.listen(0, "127.0.0.1", ok); });
  base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  const DESKTOP = { viewport: { width: 1280, height: 900 } }, PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

  /* mouse */
  let tab = await open(browser, DESKTOP, "guide-frontier-basics"), chip = tab.locator(CHIP).first();
  await chip.click(); await look(tab, chip, "mouse");
  if (process.env.SHOTS) await tab.screenshot({ path: path.join(process.env.SHOTS, "card-desktop.png") });
  await tab.keyboard.press("Escape"); await closed(tab, chip, "Escape");
  const second = tab.locator(CHIP).nth(3);
  await second.click(); await look(tab, second, "mouse, another one");
  await tab.locator("#place-card .hv-modal-x").click(); await closed(tab, second, "the cross");
  const address = tab.url();
  await second.click(); await look(tab, second, "mouse, again");
  await tab.goBack(); await closed(tab, second, "Back");
  check(tab.url() === address, "Back stays on the guide");
  check(!(await chip.evaluate(function (n) {
    let stopped = null;
    document.addEventListener("click", function (e) { stopped = e.defaultPrevented; e.preventDefault(); }, { once: true });
    n.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
    return stopped;
  })), "a click with Ctrl is left to the browser");

  /* a quest counter's card, and the way between the guide and the counter's page */
  const counters = JSON.parse(fs.readFileSync(path.join(ROOT, "data/sources/index.json"), "utf8")).counters.map(function (c) { return c[0]; });
  const places = JSON.parse(fs.readFileSync(path.join(ROOT, "data/places.json"), "utf8"));
  for (const [id, mine] of Object.entries(places.quests)) {
    const at = places.places[id], text = at ? fs.readFileSync(path.join(ROOT, at.page.split("#")[0]), "utf8") : "";
    const section = text.split('id="' + id + '"')[1] || "";
    for (const c of mine) check(counters.includes(c) && section.split('class="pl-place"')[0].includes('href="/source.html?id=' + c + '"'), id + " leads to the quests of " + c);
  }
  check(counters.filter(function (c) { return !places.quests[c]; }).join() === "rookie-counter,opening", "every counter but the rookie counter and the opening has a place");
  const giver = tab.locator('main a.pl-chip[data-place="general-counter"]:visible, main a.pl-chip[data-place="g-rank-counter"]:visible, main a.pl-chip[data-place="guild-master"]:visible').first();
  if (await giver.count()) { await giver.click(); await look(tab, giver, "a quest counter"); await tab.keyboard.press("Escape"); await closed(tab, giver, "a quest counter, Escape"); }
  else check(false, "no quest counter with a picture in guide-frontier-basics");

  /* keyboard */
  await chip.focus(); await tab.keyboard.press("Enter"); await look(tab, chip, "keyboard");
  await tab.keyboard.press("Escape"); await closed(tab, chip, "keyboard, Escape");
  const only = tab.locator("main a.pl-only:visible").first();
  if (await only.count()) check(/^Picture: ./.test(await only.getAttribute("aria-label")), "a picture without words has a label");
  await tab.context().close();

  /* touch */
  tab = await open(browser, PHONE, "guide-frontier-progression"); chip = tab.locator(CHIP).first();
  await chip.tap(); await look(tab, chip, "touch");
  if (process.env.SHOTS) await tab.screenshot({ path: path.join(process.env.SHOTS, "card-phone.png") });
  await tab.locator("#place-card .hv-modal-x").tap(); await closed(tab, chip, "touch, the cross");
  await tab.context().close();

  /* without scripts, and without the cards file: a plain link, to an anchor that exists */
  for (const way of ["no scripts", "no cards file"]) {
    tab = way === "no scripts" ? await open(browser, Object.assign({ javaScriptEnabled: false }, DESKTOP), "guide-frontier-basics")
      : await open(browser, DESKTOP, "guide-frontier-basics", /place-cards\.json$/);
    chip = tab.locator(CHIP).first();
    const href = await chip.getAttribute("href");
    await chip.click();
    await tab.waitForURL(base + href, { timeout: 5000 }).catch(function () {});
    check(tab.url() === base + href, way + ": the picture leads to " + href);
    await tab.context().close();
  }
  const anchors = {};
  for (const file of fs.readdirSync(ROOT).filter(function (f) { return /^(guide-|food|play|faq|sky-corridor|diva-)[a-z-]*\.html$/.test(f) || /^(food|play|faq)\.html$/.test(f); })) {
    for (const m of fs.readFileSync(path.join(ROOT, file), "utf8").matchAll(/<a class="pl-chip[^>]* href="\/([a-z-]+\.html)#([^"]+)" data-place="([^"]+)"/g)) {
      const text = anchors[m[1]] = anchors[m[1]] || fs.readFileSync(path.join(ROOT, m[1]), "utf8");
      if (!text.includes('id="' + m[2] + '"') || !cards[m[3]]) check(false, file + ": " + m[3] + " leads to " + m[1] + "#" + m[2]);
    }
  }

  /* nothing moves while the pictures load, no sideways scrolling */
  await Promise.all(PAGES.map(async function (page) {
    for (const [name, options] of [["desktop", DESKTOP], ["phone", PHONE]]) {
      const t = await open(browser, options, page);
      const moved = await t.evaluate(async function () {
        const bad = [];
        new PerformanceObserver(function (list) {
          list.getEntries().forEach(function (e) { if (e.sources.some(function (s) { return s.node && s.node.parentElement && s.node.parentElement.closest("main"); })) bad.push(e.value); });
        }).observe({ type: "layout-shift", buffered: false });
        for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise(function (r) { setTimeout(r, 40); }); }
        await new Promise(function (r) { setTimeout(r, 200); });
        return { shift: bad.reduce(function (a, b) { return a + b; }, 0), wide: document.documentElement.scrollWidth - innerWidth };
      });
      check(moved.shift < 0.01, page + " (" + name + "): the text moves while pictures load, " + moved.shift.toFixed(3));
      check(moved.wide <= 0, page + " (" + name + "): " + moved.wide + " px too wide");
      await t.context().close();
    }
  }));

  await browser.close(); server.close();
  console.log(failed ? failed + " of " + checks + " checks failed" : "place cards OK: " + checks + " checks, " + Object.keys(cards).length + " cards");
  process.exit(failed ? 1 : 0);
})();
