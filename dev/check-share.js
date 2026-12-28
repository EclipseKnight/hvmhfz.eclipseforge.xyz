#!/usr/bin/env node
/* Checks, in headless Chromium, the share links (dev/make-share-pages.py, js/share.js):

   - the address bar: an item, monster, quest, skill, source, weapon or changelog day shows its share page's address,
     and that survives a reload (with the place on the page), Back and Forward, a new tab, anchors, filters, a
     monster's rank and tab, ?names=, the weapon window's own history entry; no loop, one history entry per page, no
     file or link under /s/, the canonical link and robots tag unharmed, search engines keep the real address, and
     a thing without a share page keeps its own;

   - armour: a piece beside the list, in the list of all slots and on its own page, and a weapon on its own page, show
     the share page with ?in= and a reload opens that same page again; Back in the upgrade tree;

   - each share page opens the real page: /s/monster/akantor.html -> /monster.html?m=akantor,
     /s/weapon/lance.html?w=<id> -> /weapons.html?type=lance&w=<id> (nothing in the query can
     change what the page is for), /s/changelog/<day>.html#d-<day>-<topic> -> the changelog at that topic;
   - the "Copy link" button copies the share page's address: a monster opened by its old slug gives the
     current slug's share page, a quest and an item theirs, the weapon page the type's share page with the
     open weapon, the changelog the day of its #d- anchor; an unused item without a share page and
     the changelog without an anchor copy the page's own address;
   - on the hunter, guild and leaderboard pages (API data) it copies the API's share link
     (https://api.hvmhfz.eclipseforge.xyz/share/...; the API README's "Share links"): a hunter or guild by
     id, a community set by id (/share/set/<id>), the board in the hash (no hash: this week's top hunters; old #guilds: Guild RP), the live Road's
     board, the Sky Corridor's; a past Road rotation and the hunter list copy the page's own address. The hunter profile's own
     "Copy profile link" copies the hunter's share link too;
   - the button fits beside the breadcrumbs at 375 px.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-share.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (file.endsWith(path.sep)) file += "index.html";
  fs.readFile(file, (err, data) => {
    if (err) {   // as GitHub Pages: 404.html
      res.writeHead(404, { "Content-Type": "text/html" });
      res.end(req.method === "HEAD" ? undefined : fs.readFileSync(path.join(root, "404.html")));
      return;
    }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(req.method === "HEAD" ? undefined : data);
  });
});

const failures = [];
const check = (label, ok, detail) => {
  if (ok) return;
  failures.push(label + (detail ? ": " + detail : ""));
  console.log("FAIL " + failures[failures.length - 1]);
};

const monsters = JSON.parse(fs.readFileSync(path.join(root, "data/monsters/index.json"), "utf8"));
const old = monsters.find((m) => m.oldSlug && m.oldSlug !== m.slug);
const quest = JSON.parse(fs.readFileSync(path.join(root, "data/quests.json"), "utf8")).quests[0];
const lance = JSON.parse(fs.readFileSync(path.join(root, "data/weapons/lance.json"), "utf8"));
const lanceId = lance.weapons[5][lance.fields.indexOf("id")];
const itemIds = fs.readdirSync(path.join(root, "data/items")).filter((f) => /^\d+\.json$/.test(f)).map((f) => parseInt(f, 10));
const itemWith = itemIds[0];
// an item no source gives has a share page too; an unused entry of the game's list has none
const shared = (id) => fs.existsSync(path.join(root, "s/item/" + id + ".html"));
let itemUnsourced = 1;
while (itemIds.includes(itemUnsourced) || !shared(itemUnsourced)) itemUnsourced += 1;
let itemWithout = 1;
while (shared(itemWithout)) itemWithout += 1;
const armourHead = JSON.parse(fs.readFileSync(path.join(root, "data/armor/head.json"), "utf8"));
const field = (row, name) => row[armourHead.fields.indexOf(name)];
const headId = field(armourHead.pieces.find((p) => field(p, "obtainable") && field(p, "rarity") === 5), "id");
const headNone = field(armourHead.pieces.find((p) => !field(p, "obtainable")), "id");
const changelog = fs.readFileSync(path.join(root, "changelog.html"), "utf8");
const day = /id="d-(\d{4}-\d\d-\d\d)"/.exec(changelog)[1];
const topic = new RegExp('href="#(d-' + day + '-[a-z0-9-]+)"').exec(changelog)[1];

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  // the pages also call the live API (quest stats, standings): answer nothing, quickly
  await context.route(/api\.hvmhfz\.eclipseforge\.xyz/, (route) => route.fulfill({ status: 404, body: "" }));

  const item = "/s/item/" + itemWith + ".html";

  /* from opens the real page want (the request that was made) and the address bar ends as shows */
  async function lands(from, want, shows) {
    const page = await context.newPage();
    const asked = [];
    page.on("request", (q) => { if (q.isNavigationRequest() && q.frame() === page.mainFrame()) asked.push(q.url().replace(base, "")); });
    await page.goto(base + from).catch(() => {});
    await at(page, shows);
    const last = asked[asked.length - 1].split("#")[0];
    check("share page " + from + " opens " + want, last === want.split("#")[0], "opened " + asked.join(" then "));
    check("no loop on " + from, asked.length === 2, asked.join(" then "));
    check(from + " shows " + shows, here(page) === shows, "shows " + here(page));
    await page.close();
  }

  const here = (page) => page.url().replace(base, "");
  const at = (page, want) => page.waitForFunction((w) => location.pathname + location.search + location.hash === w && document.readyState === "complete",
    want, { timeout: 12000 }).catch(() => {});
  const title = (page) => page.evaluate(() => document.title);

  /* The address bar on the pages of one thing (js/share.js write()). */
  async function address() {
    const other = "/s/item/" + itemIds[7] + ".html";
    const { page, errors, missing, shows } = await newPage();
    await page.goto(base + "/item.html?id=" + itemWith);
    await shows("an item shows its share page's address", item);
    const name = await title(page);
    const head = await page.evaluate(() => ({ robots: (document.querySelector('meta[name="robots"]') || {}).content || "",
      canonical: document.querySelector('link[rel="canonical"]').href }));
    check("canonical is not a share page", /\/(db\/item\/\d+|item)\.html/.test(head.canonical) && !/\/s\//.test(head.canonical), head.canonical);
    await page.goto(base + "/item.html?id=" + itemWith, { waitUntil: "commit" });
    const before = await page.evaluate(() => (document.querySelector('meta[name="robots"]') || {}).content || "").catch(() => "");
    check("the page's robots tag is its own", head.robots === before || !before, head.robots);
    await shows("the item again", item);

    // reload, with the page scrolled
    await page.waitForFunction(() => document.documentElement.scrollHeight > innerHeight + 300, null, { timeout: 8000 }).catch(() => {});
    await page.evaluate(() => window.scrollTo(0, 250));
    const y = await page.evaluate(() => Math.round(scrollY));
    await page.reload();
    await shows("a reload keeps the address", item);
    await page.waitForTimeout(900);
    check("a reload keeps the item", (await title(page)) === name, await title(page));
    check("a reload keeps the place on the page", Math.abs((await page.evaluate(() => scrollY)) - y) < 5, y + " became " + (await page.evaluate(() => scrollY)));

    // back and forward between two things and a list
    const length = await page.evaluate(() => history.length);
    await page.evaluate((u) => { location.href = u; }, other.replace("/s/item/", "/item.html?id=").replace(/\.html$/, ""));
    await shows("a link to another item", other);
    await page.evaluate(() => { location.href = "/items.html"; });
    await at(page, "/items.html");
    check("one history entry per page", (await page.evaluate(() => history.length)) === length + 2, length + " to " + (await page.evaluate(() => history.length)));
    await page.goBack(); await shows("Back to the second item", other);
    await page.goBack(); await shows("Back to the first item", item);
    await page.waitForFunction((n) => document.title === n, name, { timeout: 8000 }).catch(() => {});
    check("Back shows the first item", (await title(page)) === name, await title(page));
    await page.goForward(); await shows("Forward to the second item", other);
    await page.goForward(); await shows("Forward to the list", "/items.html");

    // the address in a new tab (a bookmark, a shared link), anchors, ?name=, the report form, the sign-in link
    const tab = await context.newPage();
    await tab.goto(base + item + "#uses");
    await at(tab, item + "#uses");
    check("a shared address with an anchor", here(tab) === item + "#uses" && (await title(tab)) === name, here(tab));
    check("a share page's address leaves the real one for scripts", (await tab.evaluate(() => HvShare.real())) === "/item.html?id=" + itemWith + "#uses",
      await tab.evaluate(() => HvShare.real()));
    await tab.evaluate(() => { window.stays = true; const a = document.createElement("a"); a.href = HvShare.real().split("#")[0] + "#where"; document.body.appendChild(a); a.click(); });
    check("a link to a section of this page only scrolls", here(tab) === item + "#where" && (await tab.evaluate(() => window.stays === true)), here(tab));
    const real = await tab.evaluate(() => Array.from(document.querySelectorAll("a[href], img[src], link[href], script[src]"))
      .map((n) => n.href || n.src).filter((u) => u.startsWith(location.origin + "/s/") && u.indexOf("#") < 0));
    check("no link or file under /s/ on the page", !real.length, real.slice(0, 3).join(", "));
    await tab.close();
    const itemName = JSON.parse(fs.readFileSync(path.join(root, "data/items/" + itemWith + ".json"), "utf8")).name;
    await page.goto(base + "/item.html?name=" + encodeURIComponent(itemName));
    await page.waitForFunction(() => /^\/s\/item\//.test(location.pathname), null, { timeout: 8000 }).catch(() => {});
    check("an old ?name= link", /^\/s\/item\/\d+\.html$/.test(here(page)), here(page));

    // an item without a share page keeps its address; a share page that is gone opens the real page
    await page.goto(base + "/item.html?id=" + itemWithout);
    await page.waitForTimeout(1500);
    check("no share page: the address stays", here(page) === "/item.html?id=" + itemWithout, here(page));
    await page.goto(base + "/s/item/" + itemWithout + ".html").catch(() => {});
    await shows("a share page that is gone opens the item", "/item.html?id=" + itemWithout);

    await done(page, errors, missing);
  }

  async function newPage() {
    const page = await context.newPage(), errors = [], missing = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("response", (r) => { if (r.status() === 404 && r.url().startsWith(base)) missing.push(r.url().replace(base, "")); });
    const shows = async (label, want) => { await at(page, want); check(label, here(page) === want, "shows " + here(page)); };
    return { page, errors, missing, shows };
  }

  async function done(page, errors, missing) {
    check("no script errors", !errors.length, errors.slice(0, 3).join(" | "));
    const odd = missing.filter((m) => m.startsWith("/s/") && m !== "/s/item/" + itemWithout + ".html" && m !== "/s/armor/head-" + headNone + ".html");
    check("nothing asked for under /s/ that is not there", !odd.length, odd.slice(0, 5).join(", "));
    await page.close();
  }

  async function addressOfMonsters() {
    const { page, errors, missing, shows } = await newPage();
    // a monster: the old slug, the rank and the tab stay through a reload
    await page.goto(base + "/monster.html?m=" + old.oldSlug);
    await shows("a monster by its old name", "/s/monster/" + old.slug + ".html");
    await page.goto(base + "/monster.html?m=akantor");
    await shows("a monster", "/s/monster/akantor.html");
    await page.locator(".mg-ranks .chip, .chip").filter({ hasText: /^(LR|HR|Low|High|G Rank)/ }).first().click().catch(() => {});
    await page.locator('[data-tab="drops"]').click();
    const ranked = here(page);
    check("rank and tab in the address", /^\/s\/monster\/akantor\.html(\?rank=[a-z0-9-]+)?#drops$/.test(ranked), ranked);
    await page.reload();
    await shows("a reload keeps rank and tab", ranked);
    check("the tab is open after a reload", (await page.locator('[data-tab="drops"]').getAttribute("aria-selected").catch(() => "")) === "true");
    const crumb = await page.evaluate(() => Array.from(document.querySelectorAll("nav.breadcrumbs a")).map((a) => a.getAttribute("href")).join(" "));
    check("the breadcrumbs link no share page", crumb.indexOf("/s/") < 0, crumb);

    await done(page, errors, missing);
  }

  async function addressOfWeapons() {
    const { page, errors, missing, shows } = await newPage();
    // weapons: beside the list (wide) and in the modal (narrow), which has its own history entry
    for (const width of [1400, 800]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base + "/items.html");
      await page.goto(base + "/weapons.html?type=lance&rarity=5");
      await page.locator("#wp-body .wp-pick").nth(3).waitFor();
      await page.locator("#wp-body .wp-pick").nth(3).click();
      await page.waitForFunction(() => /^\/s\/weapon\/lance-\d+\.html$/.test(location.pathname), null, { timeout: 8000 }).catch(() => {});
      const open = here(page);
      check(width + " px: a picked weapon with the list's filter", /^\/s\/weapon\/lance-\d+\.html\?rarity=5$/.test(open), open);
      await page.reload();
      await shows(width + " px: a reload keeps the weapon", open);
      check(width + " px: a reload keeps the filter", (await page.locator("#wp-rarity").inputValue()) === "5");
      if (width < 1200) await page.keyboard.press("Escape");
      else await page.locator(".db-detail-x").click();
      await shows(width + " px: closing the weapon gives the list's address", "/weapons.html?type=lance&rarity=5");
    }
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto(base + "/items.html");
    await page.goto(base + "/weapons.html?type=lance&rarity=5");
    await page.locator("#wp-body .wp-pick").nth(3).click();
    await page.waitForFunction(() => /^\/s\/weapon\//.test(location.pathname), null, { timeout: 8000 }).catch(() => {});
    await page.goBack();
    await shows("Back closes the weapon's window", "/weapons.html?type=lance&rarity=5");
    check("Back closed the window", (await page.locator("dialog[open]").count()) === 0);
    await page.goBack();
    await shows("Back again leaves the page", "/items.html");

    await done(page, errors, missing);
  }

  async function addressOfArmour() {
    const { page, errors, missing, shows } = await newPage();
    const own = "/s/armor/head-" + headId + ".html", real = () => page.evaluate(() => HvShare.real());
    await page.goto(base + "/equipment.html?slot=head&id=" + headId);
    await shows("an armour piece's own page", own);
    await page.reload();
    await shows("a reload keeps the piece", own);
    check("the piece's real address", (await real()) === "/equipment.html?slot=head&id=" + headId, await real());

    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto(base + "/armor.html?slot=head&rarity=5");
    await page.locator("#ar-body .wp-pick").first().click();
    await page.waitForFunction(() => /^\/s\/armor\/head-\d+\.html$/.test(location.pathname), null, { timeout: 8000 }).catch(() => {});
    const open = here(page);
    check("a piece beside the list, with its filter", open === own + "?in=list&rarity=5", open);
    await page.reload();
    await shows("a reload keeps the piece in the list", open);
    check("a reload keeps the Armour page and its filter", (await real()) === "/armor.html?slot=head&a=" + headId + "&rarity=5"
      && (await page.locator("#ar-rarity").inputValue()) === "5", await real());
    await page.locator(".db-detail-x").click();
    await shows("closing the piece gives the list's address", "/armor.html?slot=head&rarity=5");
    await page.goto(base + "/armor.html?slot=all&a=head-" + headId);
    await shows("a piece in the list of all slots", own + "?in=all");
    await page.reload();
    await shows("a reload keeps the list of all slots", own + "?in=all");
    check("all slots after a reload", (await real()) === "/armor.html?slot=all&a=head-" + headId, await real());
    await page.goto(base + "/equipment.html?slot=head&id=" + headNone);
    await page.waitForTimeout(1500);
    check("a piece nobody can get keeps its address", here(page) === "/equipment.html?slot=head&id=" + headNone, here(page));

    // a weapon's own page is not the page its share page opens
    const weapon = "/s/weapon/lance-" + lanceId + ".html?in=page";
    await page.goto(base + "/equipment.html?slot=melee&id=" + lanceId);
    await shows("a weapon's own page", weapon);
    await page.reload();
    await shows("a reload keeps the weapon's own page", weapon);
    check("still its own page", (await real()) === "/equipment.html?slot=melee&id=" + lanceId, await real());
    // the tree shows another piece in place; Back returns to the first
    const first = await title(page);
    const next = page.locator("#tree .eq-n-card:not(.is-here)").first();
    await next.click();
    await page.locator("#tree .eq-n-show, #tree a", { hasText: "Show this piece" }).first().click();
    await page.waitForFunction((t) => document.title !== t && /^\/s\/weapon\//.test(location.pathname), first, { timeout: 8000 }).catch(() => {});
    check("another piece of the tree has its own address", here(page) !== weapon && /^\/s\/weapon\/lance-\d+\.html\?in=page/.test(here(page)), here(page));
    await page.goBack();
    await page.waitForFunction((t) => document.title === t, first, { timeout: 8000 }).catch(() => {});
    check("Back shows the first piece", (await title(page)) === first, await title(page));
    await shows("Back gives its address", weapon);

    await done(page, errors, missing);
  }

  async function addressElsewhere() {
    const { page, errors, missing, shows } = await newPage();
    // the changelog follows its anchor
    await page.goto(base + "/changelog.html");
    check("the changelog's own address", here(page) === "/changelog.html", here(page));
    await page.evaluate((t) => { location.hash = t; }, topic);
    await shows("a changelog topic", "/s/changelog/" + day + ".html#" + topic);
    await page.evaluate(() => { location.hash = "live"; });
    await shows("another anchor of the changelog", "/changelog.html#live");
    await page.goBack();
    await shows("Back to the topic", "/s/changelog/" + day + ".html#" + topic);

    await done(page, errors, missing);

    // a search engine that runs scripts keeps the real address
    const google = await browser.newContext({ userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" });
    await google.route(/api\.hvmhfz\.eclipseforge\.xyz/, (route) => route.fulfill({ status: 404, body: "" }));
    const seen = await google.newPage();
    await seen.goto(base + "/item.html?id=" + itemWith);
    await seen.waitForTimeout(2000);
    check("Googlebot keeps the real address", here(seen) === "/item.html?id=" + itemWith, here(seen));
    await google.close();

    // without scripts the share page still opens the thing
    const plain = await browser.newContext({ javaScriptEnabled: false });
    const quiet = await plain.newPage();
    await quiet.goto(base + item).catch(() => {});
    await quiet.waitForURL(/\/item\.html\?id=/, { timeout: 5000 }).catch(() => {});
    check("a share page without scripts", here(quiet) === "/item.html?id=" + itemWith, here(quiet));
    await plain.close();
  }

  async function copies(from, want, width) {
    const page = await context.newPage();
    if (width) await page.setViewportSize({ width, height: 800 });
    await page.goto(base + from);
    const button = page.locator("nav.breadcrumbs .share-copy");
    await button.waitFor({ timeout: 5000 }).catch(() => {});
    if (!(await button.count())) {
      check("Copy link on " + from, false, "no button");
      await page.close();
      return;
    }
    await button.click();
    await page.waitForFunction(() => document.querySelector(".share-copy").textContent === "Copied", null, { timeout: 5000 }).catch(() => {});
    const got = await page.evaluate(() => navigator.clipboard.readText());
    // a want with its own scheme is an address elsewhere (the API's share links), else a path on this site
    const full = /^https:/.test(want) ? want : base + want;
    check("Copy link on " + from + " copies " + want, got === full, "copied " + got);
    if (width) {
      const fits = await page.evaluate(() => {
        const b = document.querySelector(".share-copy").getBoundingClientRect();
        // only the button: the header's menu toggle already pokes past 375 px on every page
        return b.left >= 0 && b.right <= document.documentElement.clientWidth;
      });
      check("Copy link fits at " + width + " px on " + from, fits);
    }
    await page.close();
  }

  const lanceShare = "/s/weapon/lance-" + lanceId + ".html";
  async function links() {
  await lands("/s/monster/akantor.html", "/monster.html?m=akantor", "/s/monster/akantor.html");
  await lands("/s/quest/" + quest.id + ".html", "/quest.html?id=" + quest.id, "/s/quest/" + quest.id + ".html");
  await lands(lanceShare, "/weapons.html?type=lance&w=" + lanceId, lanceShare);
  // links posted before each weapon had its page
  await lands("/s/weapon/lance.html?w=" + lanceId, "/weapons.html?type=lance&w=" + lanceId, lanceShare);
  await lands("/s/armor/head-" + headId + ".html", "/equipment.html?slot=head&id=" + headId, "/s/armor/head-" + headId + ".html");
  await lands("/s/item/" + itemUnsourced + ".html", "/item.html?id=" + itemUnsourced, "/s/item/" + itemUnsourced + ".html");
  await lands("/s/skill/65.html?in=page", "/skill.html?id=65", "/s/skill/65.html");
  await lands("/s/weapon/lance.html?w=1%26type%3Dbow", "/weapons.html?type=lance", "/weapons.html?type=lance");
  await lands("/s/weapon/lance.html?type=bow", "/weapons.html?type=lance", "/weapons.html?type=lance");
  await lands("/s/changelog/" + day + ".html#" + topic, "/changelog.html#" + topic, "/s/changelog/" + day + ".html#" + topic);
  await lands("/s/skill/65.html?names=official", "/skill.html?id=65&names=official", "/s/skill/65.html?names=official");
  await lands("/s/source/general-store.html", "/source.html?id=general-store", "/s/source/general-store.html");
  }

  async function copyLinks() {
  await copies("/monster.html?m=" + old.oldSlug, "/s/monster/" + old.slug + ".html");
  await copies("/monster.html?m=akantor", "/s/monster/akantor.html", 375);
  await copies("/quest.html?id=" + quest.id, "/s/quest/" + quest.id + ".html");
  await copies("/item.html?id=" + itemWith, "/s/item/" + itemWith + ".html");
  await copies("/item.html?id=" + itemWithout, "/item.html?id=" + itemWithout);
  await copies("/weapons.html?type=lance&w=" + lanceId, lanceShare);
  await copies("/equipment.html?slot=melee&id=" + lanceId, lanceShare);
  await copies("/equipment.html?slot=head&id=" + headId, "/s/armor/head-" + headId + ".html", 375);
  await copies("/armor.html?slot=head&a=" + headId, "/s/armor/head-" + headId + ".html");
  await copies("/changelog.html#" + topic, "/s/changelog/" + day + ".html#" + topic);
  await copies("/changelog.html", "/changelog.html");

  const share = "https://api.hvmhfz.eclipseforge.xyz/share";
  await copies("/hunters.html?id=42", share + "/hunter/42", 375);
  await copies("/hunters.html", "/hunters.html");
  await copies("/guilds.html?id=7", share + "/guild/7");
  await copies("/community-sets.html?id=12", share + "/set/12");
  await copies("/community-sets.html", "/community-sets.html");
  await copies("/leaderboards.html", share + "/leaderboard/hunters/week");
  await copies("/leaderboards.html#guilds-lastmonth", share + "/leaderboard/guilds/lastmonth");
  await copies("/leaderboards.html#monsters-all", share + "/leaderboard/monsters/all");
  await copies("/leaderboards.html#guilds", share + "/leaderboard/rp");
  await copies("/leaderboards.html#road-solo", share + "/leaderboard/road/solo");
  await copies("/leaderboards.html#tower", share + "/leaderboard/tower");
  await copies("/leaderboards.html#tower-floors-3", share + "/leaderboard/tower/floors-3");
  await copies("/leaderboards.html#road-open-12", "/leaderboards.html#road-open-12");

  // the hunter profile's own button: a stand-in profile, since the live API is not called here
  {
    const page = await context.newPage();
    await page.route(/api\.hvmhfz\.eclipseforge\.xyz\/api\/public\/hunters\/42$/, (route) => route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ id: 42, name: "Test Hunter", hr: 7, gr: 100, weapon: "Lance", topMonsters: [], weaponTime: [] })
    }));
    await page.goto(base + "/hunters.html?id=42");
    const button = page.locator("button", { hasText: "Copy profile link" });
    await button.waitFor({ timeout: 5000 }).catch(() => {});
    if (await button.count()) {
      await button.click();
      await page.waitForFunction(() => Array.from(document.querySelectorAll("button")).some((b) => b.textContent === "Copied"),
        null, { timeout: 5000 }).catch(() => {});
      const got = await page.evaluate(() => navigator.clipboard.readText());
      check("Copy profile link copies " + share + "/hunter/42", got === share + "/hunter/42", "copied " + got);
    } else {
      check("Copy profile link on /hunters.html?id=42", false, "no button");
    }
    await page.close();
  }

  }

  // each part has its own page; only one at a time uses the clipboard. A name after the script runs that part alone.
  const parts = { links, address, addressOfMonsters, addressOfWeapons, addressOfArmour, addressElsewhere, copyLinks };
  const wanted = process.argv.slice(2);
  await Promise.all(Object.keys(parts).filter((k) => !wanted.length || wanted.includes(k)).map((k) =>
    parts[k]().catch((e) => check(k + " stopped", false, String(e.message).split("\n")[0]))));

  await browser.close();
  server.close();
  console.log(failures.length ? failures.length + " failure(s)" : "share links OK");
  process.exit(failures.length ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
