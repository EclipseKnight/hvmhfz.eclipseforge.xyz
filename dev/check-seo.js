#!/usr/bin/env node
/* Checks, in headless Chromium, what the search-engine work changed on the pages (README "Search engines"):

   - the home page, at 1280 and 375 px: the title and H1 say "Monster Hunter Frontier ZZ private server ...
     in English", the Play button links /play.html and shows in the first screen, the six pitch lines say
     nothing about the Steam Deck, Android or how many play, the sign-in form is in the Account row; the status
     line under the Play button says "Server online" (no hunter count) for an online answer, "Server offline"
     for an offline one, and hides when the check can't be reached; no sideways scrolling, no script errors;
   - canonical links: a quest page names /quest.html?id=<id> (other parameters such as ?rank= dropped), a
     monster page its static page /db/monster/<slug>.html (also when opened by its old slug), a list page
     keeps the static canonical from its HTML;
   - /faq.html lists its questions; a static monster page shows its hitzone table, links the interactive page
     and fits a 375 px screen.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-seo.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const SITE = "https://frontier.hunsterverse.net";
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (file.endsWith(path.sep)) file += "index.html";
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };

const monsters = JSON.parse(fs.readFileSync(path.join(root, "data/monsters/index.json"), "utf8"));
const old = monsters.find((m) => m.oldSlug && m.oldSlug !== m.slug);
const quest = JSON.parse(fs.readFileSync(path.join(root, "data/quests.json"), "utf8")).quests[0];
const CORS = { "Access-Control-Allow-Origin": "*" };
const STATUS = {
  online: { state: "online", online: true, players: 7, checkedAt: new Date().toISOString(), ports: [] },
  offline: { state: "offline", online: false, players: 0, checkedAt: new Date().toISOString(), ports: [] },
};

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();

  // status: "online", "offline" or "down" (the check can't be reached); everything else off the site is cut off
  async function open(url, width, status) {
    const context = await browser.newContext({ viewport: { width, height: 800 } });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
      const u = route.request().url();
      if (u.endsWith("/api/public/status") && STATUS[status]) {
        return route.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: JSON.stringify(STATUS[status]) });
      }
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + url);
    await page.waitForLoadState("load");
    return { page, context, errors };
  }

  async function canonical(page) {
    return page.evaluate(() => { const l = document.querySelector('link[rel="canonical"]'); return l ? l.href : null; });
  }

  for (const width of [1280, 375]) {
    const { page, context, errors } = await open("/", width, "online");
    const tag = "home " + width + " px: ";
    await page.waitForFunction(() => !document.querySelector("[data-hero-status]").hidden, null, { timeout: 5000 }).catch(() => {});
    check(tag + "title", (await page.title()) === "Monster Hunter Frontier ZZ Private Server in English · Hunsterverse", await page.title());
    const h1 = (await page.textContent("h1")).trim();
    check(tag + "H1", /^Monster Hunter Frontier ZZ private server, in English$/.test(h1), h1);
    const play = page.locator(".hero .btn-play");
    check(tag + "one Play button to /play.html", (await play.count()) === 1 && (await play.getAttribute("href")) === "/play.html");
    const box = await play.boundingBox();
    check(tag + "the Play button is in the first screen", box && box.y + box.height <= 800, box && JSON.stringify(box));
    const pitch = await page.locator(".hero-pitch li").allTextContents();
    check(tag + "six pitch lines", pitch.length === 6, String(pitch.length));
    // the pitch and the status line make no population claim; the Discord card's member counts (owner, 9 Dec 2026:
    // "how many people are in it") are Discord's own numbers and sit apart from the pitch, so they are left out here
    const hero = await page.evaluate(() => {
      const copy = document.querySelector(".hero").cloneNode(true);
      copy.querySelectorAll("[data-discord-card]").forEach((card) => card.remove());
      return copy.textContent;
    });
    check(tag + "no Steam Deck, Android or population claims in the pitch", !/steam deck|android|\d[\d,]* *(players|hunters|members|online)/i.test(hero));
    check(tag + "sign-in form in the hero, no second one", (await page.locator(".hero #login-form #username").count()) === 1 && (await page.locator("#username").count()) === 1);
    const status = (await page.textContent("[data-hero-status] .hero-status-label")).trim();
    check(tag + "status line says online, without a count", status === "Server online" && !/\d/.test(await page.textContent("[data-hero-status]")), status);
    check(tag + "no sideways scrolling", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    check(tag + "no script errors", errors.length === 0, errors.join("; "));
    check(tag + "canonical is /", (await canonical(page)) === SITE + "/");
    await context.close();
  }
  {
    const { page, context } = await open("/", 1280, "offline");
    await page.waitForFunction(() => !document.querySelector("[data-hero-status]").hidden, null, { timeout: 5000 }).catch(() => {});
    const text = (await page.textContent("[data-hero-status] .hero-status-label")).trim();
    check("home: offline answer says so", /^Server offline/.test(text), text);
    await context.close();
  }
  {
    const { page, context } = await open("/", 1280, "down");
    await page.waitForFunction(() => document.querySelector(".nav-status").getAttribute("data-state") !== "loading", null, { timeout: 5000 }).catch(() => {});
    check("home: status line hidden when the check can't be reached", await page.locator("[data-hero-status]").isHidden());
    await context.close();
  }

  // Canonical links set by the scripts once the item is known.
  async function canonicalOf(url, want) {
    const { page, context } = await open(url, 1280, "down");
    await page.waitForFunction((w) => { const l = document.querySelector('link[rel="canonical"]'); return l && l.href === w; }, want, { timeout: 6000 }).catch(() => {});
    const got = await canonical(page);
    check("canonical of " + url, got === want, String(got));
    await context.close();
  }
  await canonicalOf("/quest.html?id=" + quest.id + "&rank=g-rank", SITE + "/quest.html?id=" + quest.id);
  await canonicalOf("/monster.html?m=rathian&rank=low-rank#drops", SITE + "/db/monster/rathian.html");
  if (old) await canonicalOf("/monster.html?m=" + old.oldSlug, SITE + "/db/monster/" + old.slug + ".html");
  await canonicalOf("/monsters.html?q=rath", SITE + "/monsters.html");
  await canonicalOf("/rules.html", SITE + "/rules.html");

  {
    const { page, context, errors } = await open("/faq.html", 375, "down");
    check("faq: thirteen questions", (await page.locator(".faq-item h2").count()) === 13);
    check("faq: no script errors", errors.length === 0, errors.join("; "));
    await context.close();
  }
  {
    const { page, context, errors } = await open("/db/monster/rathian.html", 375, "down");
    check("static monster page: title", (await page.title()) === "Rathian hitzones, HP and drops · MHF-ZZ · Hunsterverse", await page.title());
    check("static monster page: hitzone tables", (await page.locator("#hitzones table.hitzone-table").count()) >= 1);
    check("static monster page: links the interactive page", (await page.locator('a[href="/monster.html?m=rathian"]').count()) >= 1);
    check("static monster page: Monsters marked in the menu", (await page.locator('a.navlink[href="/monsters.html"][aria-current="page"]').count()) === 1);
    check("static monster page: no sideways scrolling at 375 px", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    check("static monster page: no script errors", errors.length === 0, errors.join("; "));
    await context.close();
  }

  await browser.close();
  server.close();
  failures.forEach((f) => console.log("FAIL " + f));
  console.log(failures.length ? failures.length + " failure(s)" : "seo pages OK");
  process.exit(failures.length ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
