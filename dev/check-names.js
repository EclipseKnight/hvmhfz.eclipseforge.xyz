#!/usr/bin/env node
/* Checks the "Monster names: Current / Official" switch (js/names.js, data/monster-names.json; README "Monster names").

   Without a browser:
     - data/monster-names.json and the copy in js/names.js are what dev/make-monster-names.py writes from
       hvmhfz_re (its --check);
     - js/names.js swaps text with the game's rules: the cases of hvmhfz_re tests/test_names_apply.py (whole words,
       variants, plurals, a/an, possessives, the keep list: Lao-Shan, Brown, the Gu-ku gear tickets), item names with
       short forms, and nothing at all while the choice is Current.
   In headless Chromium (needs Playwright, as the other checks):
     - the switch in the header's Database menu: Current by default, a click on Official is remembered
       (localStorage hv.names) and the page shows official names; ?names= wins over the stored choice;
     - a monster page: the title in the chosen names and the other name small under it ("Volganos, officially
       Lavasioth" / "Lavasioth, current name Volganos");
     - the static monster page (db/monster/volganos.html) keeps its indexed text in current names and names the
       official one too;
     - a quest page and the quest list, an item page: names swapped when Official;
     - search both ways whatever the switch says: "Lavasioth" finds Volganos's page and "Volganos" finds it when
       Official is on (the header's search palette and the Database page);
     - the share link (Copy link) and the share page carry ?names=official; the set builder's link too;
     - at 360px nothing scrolls sideways (the monster page with the menu open).

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-names.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");

const root = path.join(__dirname, "..");
const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };

/* js/names.js in a bare sandbox, with a stored choice and an address */
function names(choice, search) {
  const store = {};
  if (choice) store["hv.names"] = choice;
  const sandbox = {
    location: { search: search || "", pathname: "/x.html", hash: "" },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
    document: { readyState: "complete", documentElement: { setAttribute() {} }, querySelector: () => null },
    history: { replaceState() {} },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(root, "js/names.js"), "utf8"), sandbox);
  return sandbox.HvNames;
}

function logic() {
  try {
    execFileSync("python3", [path.join(root, "dev/make-monster-names.py"), "--check"], { stdio: "pipe" });
  } catch (e) {
    check("data/monster-names.json or js/names.js out of date", false, String(e.stdout || e.message).trim());
  }
  const json = JSON.parse(fs.readFileSync(path.join(root, "data/monster-names.json"), "utf8"));
  const N = names("official");
  check("js/names.js holds data/monster-names.json", JSON.stringify(N.data) === JSON.stringify(json));
  check("24 agreed names", json.names.length === 24, String(json.names.length));

  const same = (label, got, want) => check(label, got === want, JSON.stringify(got) + ", expected " + JSON.stringify(want));
  // hvmhfz_re tests/test_names_apply.py, the full-name swap
  [["Hunt a Volganos.", "Hunt a Lavasioth."], ["Red Volganos and Volganos", "Red Lavasioth and Lavasioth"],
    ["B.Hypnoc Pelt", "B.Hypnocatrice Pelt"], ["Hypnocatrice stays", "Hypnocatrice stays"], ["Ravientes", "Lavientes"],
    ["Ravientesque", "Ravientesque"], ["Lavish durable", "Lavish durable"], ["≪Raviente≫", "≪Laviente≫"],
    ["Hunt a Goruganosu", "Hunt an Aurisioth"], ["A Goruganosu!", "An Aurisioth!"], ["Lao-Shan Lung", "Lao-Shan Lung"],
    ["Brown Espinas", "Flaming Espinas"], ["Break Volganos' fin", "Break Lavasioth's fin"],
    ["Red Volganos' head\nVolganos'", "Red Lavasioth's head\nLavasioth's"], ["called 'Volganos'", "called 'Lavasioth'"],
    ["Volganos's", "Lavasioth's"], ["Hug your Gu-ku. Gu-kus love Gu-ku-shaped toys.", "Hug your Goocoo. Goocoos love Goocoo-shaped toys."],
    ["a Gu-ku's pot, Gu-kus, Guuku", "a Goocoo's pot, Goocoos, Goocoo"], ["Gu-kus' toys", "Goocoos' toys"],
    ["Certain Hypnocs", "Certain Hypnocatrices"], ["Volganoss", "Volganoss"], ["Gu-kuku Guukuland", "Gu-kuku Guukuland"],
    ["Gold Gu-ku Tkt D", "Gold Gu-ku Tkt D"], ["Gu-ku Crane Tkt", "Gu-ku Crane Tkt"], ["Gu-ku Feather", "Goocoo Feather"],
    // the site's own names for the same monsters (data/monsters/index.json)
    ["Orange Espinas", "Flaming Espinas"], ["Breeding Season Hypnocatrice", "Bright Hypnocatrice"],
    ["Musou Bogabadorumu", "Musou Boggerbadorme"], ["Toa Tesukatora", "Toastra"],
  ].forEach(([text, want]) => same("show " + JSON.stringify(text), N.show(text), want));
  // item names: short forms too, the keep list
  [["Volga Fin", "Lavas Fin"], ["Baru Blood", "Barla Blood"], ["Brown Fabric", "Brown Fabric"], ["Volga Tkt", "Volga Tkt"],
    ["Disu D Tkt", "Disu D Tkt"], ["Disu Kit", "Disu Kit"], ["Disu Scale", "Vors Scale"], ["R. Volga Finblade", "R. Lavas Finblade"],
    ["Hypnoc Crimson Pelt", "Hypnocatrice Crimson Pelt"], ["Bogabado Fang", "Bogga Fang"], ["Rare Item (Was: Pelagus Tail I)", "Rare Item (Was: Pelagus Tail I)"],
  ].forEach(([text, want]) => same("item " + JSON.stringify(text), N.item(text), want));
  same("show leaves short forms", N.show("Volga Fin"), "Volga Fin");

  const C = names(null);
  check("Current by default", !C.official && C.show("Volganos") === "Volganos" && C.item("Baru Blood") === "Baru Blood");
  same("toOfficial whatever the switch", C.toOfficial("Volganos"), "Lavasioth");
  same("other (current)", JSON.stringify(C.other("Volganos")), JSON.stringify({ current: "Volganos", official: "Lavasioth" }));
  same("Current adds no names=", C.link("/monster.html?m=volganos"), "/monster.html?m=volganos");
  same("Official adds names=", N.link("/monster.html?m=volganos#drops"), "/monster.html?m=volganos&names=official#drops");
  same("names= replaced", N.link("/x.html?names=current&a=1"), "/x.html?a=1&names=official");
  const U = names("official", "?m=volganos&names=current");
  check("?names= wins over the stored choice", !U.official, "stored official, ?names=current");
  same("an asked names= is kept in links", U.link("/s/monster/volganos.html"), "/s/monster/volganos.html?names=current");
  check("?names=official wins over nothing stored", names(null, "?names=official").official);
}

/* ---- in the browser ---- */
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (file.endsWith(path.sep)) file += "index.html";
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(req.method === "HEAD" ? undefined : data);
  });
});

async function browser() {
  const { chromium } = require("playwright");
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const b = await chromium.launch();
  const context = async (choice, viewport) => {
    const c = await b.newContext({ viewport: viewport || { width: 1280, height: 900 } });
    await c.addInitScript((choice) => {
      localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
      if (choice && !sessionStorage.getItem("names-set")) { localStorage.setItem("hv.names", choice); sessionStorage.setItem("names-set", "1"); }
    }, choice);
    await c.route("**/*", (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
    await c.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
    return c;
  };
  const text = (page, sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, " ").trim()).catch(() => null);

  try {
    // the switch: Current by default, Official remembered
    let c = await context(null);
    let page = await c.newPage();
    await page.goto(base + "/monster.html?m=volganos");
    await page.waitForSelector(".monster-title");
    check("switch: Current pressed by default",
      (await page.getAttribute('.nav-names button[data-names="current"]', "aria-pressed")) === "true");
    check("monster page, Current: title Volganos", (await text(page, ".monster-title")) === "Volganos", await text(page, ".monster-title"));
    check("monster page, Current: officially Lavasioth", (await text(page, ".monster-othername")) === "Volganos, officially Lavasioth",
      await text(page, ".monster-othername"));
    await page.hover('.nav-group-toggle[aria-controls="nav-database"]');
    await page.click('.nav-names button[data-names="official"]');
    await page.waitForLoadState("load");
    await page.waitForSelector(".monster-title");
    check("switch: Official remembered", (await page.evaluate(() => localStorage.getItem("hv.names"))) === "official");
    check("monster page, Official: title Lavasioth", (await text(page, ".monster-title")) === "Lavasioth", await text(page, ".monster-title"));
    check("monster page, Official: current name under it", (await text(page, ".monster-othername")) === "Lavasioth, current name Volganos",
      await text(page, ".monster-othername"));
    check("monster page, Official: the tab title", (await page.title()).startsWith("Lavasioth"), await page.title());
    // ?names= wins
    await page.goto(base + "/monster.html?m=volganos&names=current");
    await page.waitForSelector(".monster-title");
    check("?names=current wins over the stored Official", (await text(page, ".monster-title")) === "Volganos");
    await c.close();

    // the static page: indexed text in current names, the official one named
    const db = fs.readFileSync(path.join(root, "db/monster/volganos.html"), "utf8");
    check("static page: title in current names", /<title>Volganos hitzones/.test(db));
    check("static page: names Lavasioth", /officially Lavasioth/.test(db) && /<meta name="description" content="[^"]*Lavasioth/.test(db));

    // quest, quest list, item, share links, search: Official
    c = await context("official");
    page = await c.newPage();
    const quests = JSON.parse(fs.readFileSync(path.join(root, "data/quests.json"), "utf8"));
    const fields = quests.fields || null;
    const qrow = quests.quests.find((q) => /\bVolganos\b/.test(Array.isArray(q) ? q.join(" ") : JSON.stringify(q)));
    const qid = Array.isArray(qrow) ? qrow[fields ? fields.indexOf("id") : 0] : qrow.id;
    await page.goto(base + "/quest.html?id=" + qid);
    await page.waitForFunction(() => document.querySelector("h1") && !/Loading/i.test(document.querySelector("h1").textContent));
    await page.waitForTimeout(400);
    const qtext = await page.evaluate(() => document.querySelector("main").innerText);
    check("quest page, Official: Lavasioth shown", /\bLavasioth\b/.test(qtext), "quest " + qid);
    check("quest page, Official: no Volganos left", !/\bVolganos\b/.test(qtext), "quest " + qid);

    await page.goto(base + "/quests.html?q=Lavasioth");
    await page.waitForTimeout(1200);
    const qlist = await page.evaluate(() => document.querySelector("main").innerText);
    check("quest list, Official: searching Lavasioth finds quests", /\bLavasioth\b/.test(qlist) && !/\bVolganos\b/.test(qlist));

    const item = JSON.parse(fs.readFileSync(path.join(root, "data/items/index.json"), "utf8")).items.find((r) => /^Volga /.test(r[1]) && !/Tkt/.test(r[1]));
    await page.goto(base + "/item.html?id=" + item[0]);
    await page.waitForSelector("h1.names-item");
    check("item page, Official: short form", (await text(page, "h1.names-item")).startsWith("Lavas "), item[1] + " -> " + (await text(page, "h1.names-item")));

    await page.goto(base + "/monster.html?m=volganos");
    await page.waitForSelector(".monster-title");
    const copy = await page.$("[data-share-copy], .share-copy");
    if (copy) {
      await copy.click();
      await page.waitForTimeout(200);
      const link = await page.evaluate(() => navigator.clipboard.readText());
      check("share link, Official: carries ?names=official", /\/s\/monster\/volganos\.html\?names=official$/.test(link), link);
    } else check("share link: no Copy link button on the monster page", false);
    await page.goto(base + "/s/monster/volganos.html?names=official");
    await page.waitForURL(/monster\.html/);
    check("share page passes ?names= on", /[?&]names=official/.test(page.url()), page.url());

    // search both ways: the header palette and the Database page
    for (const [choice, q, want] of [["official", "Volganos", "Lavasioth"], ["official", "Lavasioth", "Lavasioth"],
      [null, "Lavasioth", "Volganos"], [null, "Volganos", "Volganos"], [null, "Laviente", "Raviente"], [null, "Barlagual", "Baruragaru"]]) {
      const cc = await context(choice);
      const p = await cc.newPage();
      await p.goto(base + "/database.html?q=" + encodeURIComponent(q));
      await p.waitForTimeout(1200);
      const first = await p.evaluate(() => {
        const a = document.querySelector('a[href*="/monster.html?m="]');
        return a ? a.textContent.replace(/\s+/g, " ").trim() : null;
      });
      check(`database search "${q}" (${choice || "current"}) finds ${want}`, !!first && first.indexOf(want) !== -1, String(first));
      await cc.close();
    }
    {
      const cc = await context(null);
      const p = await cc.newPage();
      await p.goto(base + "/index.html");
      await p.click(".nav-search");
      await p.fill(".cmdk input", "Lavasioth");
      await p.waitForTimeout(1000);
      const hit = await p.evaluate(() => [...document.querySelectorAll('a[href*="/monster.html?m=volganos"]')].length);
      check('search palette "Lavasioth" (current) finds Volganos', hit > 0);
      const mon = await cc.newPage();
      await mon.goto(base + "/monsters.html?q=Lavasioth");
      await mon.waitForTimeout(1000);
      check('monster list "Lavasioth" (current) finds Volganos', /\bVolganos\b/.test(await mon.evaluate(() => document.querySelector("main").innerText)));
      await cc.close();
    }

    // the set builder's link carries names=
    {
      const cc = await context("official");
      const p = await cc.newPage();
      await p.goto(base + "/set-builder.html");
      await p.waitForTimeout(1500);
      const link = await p.evaluate(() => (window.HvNames ? HvNames.link(location.origin + "/set-builder.html?s=abc") : null));
      check("builder link, Official: names=official", /names=official/.test(String(link)), String(link));
      const btn = await p.waitForSelector("#sb-copy", { state: "attached", timeout: 15000 }).catch(() => null);
      if (btn) {
        await p.evaluate(() => document.getElementById("sb-copy").click());
        await p.waitForTimeout(300);
        const copied = await p.evaluate(() => navigator.clipboard.readText());
        check("set builder Copy link, Official: names=official", /set-builder\.html\?names=official(#|$)/.test(copied), copied);
      } else check("set builder: no Copy link button (#sb-copy)", false);
      await cc.close();
    }

    // phone: nothing sideways at 360px, with the menu open
    {
      const cc = await context("official", { width: 360, height: 740 });
      const p = await cc.newPage();
      await p.goto(base + "/monster.html?m=volganos");
      await p.waitForSelector(".monster-title");
      check("360px monster page: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await p.click(".nav-toggle");
      const sw = await p.evaluate(() => {
        const b = document.querySelector('.nav-names button[data-names="official"]');
        b.scrollIntoView({ block: "nearest" });
        const r = b.getBoundingClientRect();
        return { sideways: document.documentElement.scrollWidth > innerWidth, h: r.height, right: r.right };
      });
      check("360px menu open: no sideways scroll", !sw.sideways);
      check("360px menu: the switch's buttons are 44px tall and on screen", sw.h >= 43.5 && sw.right <= 360, JSON.stringify(sw));
      await cc.close();
    }
  } finally {
    await b.close();
    server.close();
  }
}

(async () => {
  logic();
  if (!process.argv.includes("--no-browser")) await browser();
  if (failures.length) {
    console.log(failures.length + " problem(s):\n  - " + failures.join("\n  - "));
    process.exit(1);
  }
  console.log("monster names OK");
})().catch((e) => { console.error(e); process.exit(1); });
