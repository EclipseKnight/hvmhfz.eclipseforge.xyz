#!/usr/bin/env node
/* Checks the static database pages of items, quests and skills (dev/make-db-pages.py with dev/db-pages-kinds.py)
   and the landing pages for search (README "Search engines").

   1. Files (no browser):
      - db/item, db/quest and db/skill hold pages (at least 4,000 items, 1,500 quests and 150 skills): every one
        with its own title ("<name> – where to get it, uses · MHF-Z · Hunsterverse" and the like), a description,
        a self-canonical, no noindex, one h1, the site header and footer, and no "undefined", "NaN" or "[object";
        every one is in sitemap.xml;
      - the pages are the records the rules pick: items that players can get on our server and are not a
        decoration or an unused slot, quests a counter offers (data/quest-where.json), skill trees that gear players
        can get gives; js/item.js staticPage(), js/quest.js and js/skill.js give the same answer, so the
        interactive pages name exactly these pages as canonical;
      - values: Rathian Scale (392) comes from Rathian, linked to her static page, and Rewarded by starts with its best
        quest players can start; Potion (7) says what it does from the item pouch; quest 21454 names
        Rathian and its rewards; skill tree 10 (Thunder Res) lists its levels and decorations; a decoration has no
        page; an item with a Hunsterverse Z change shows the red box first.
      - the landing pages (how-to-play-monster-hunter-frontier, monster-hunter-frontier-english, diva-defense-guide,
        about): title, description, self-canonical, their own preview card, in the sitemap, linked from the footer;
        HowTo JSON-LD only on the how-to page, with the visible steps.
   2. Pages (when Playwright is found), 1280 and 390 px: one item, quest and skill page and every landing page
      show their h1, have no sideways scrolling and no script errors; item.html?id=392, quest.html?id=21454 and
      skill.html?id=10 name their static pages as canonical. SHOTS=<dir> saves a screenshot of each.

     NODE_PATH=/root/work/pw-tools/node_modules [SHOTS=dir] node dev/check-db-pages.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
const SITE = "https://frontier.hunsterverse.net";
const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const json = (rel) => JSON.parse(read(rel));
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

/* ---------- 1. files ---------- */
const sitemap = read("sitemap.xml");
const inSitemap = new Set((sitemap.match(/<loc>[^<]*<\/loc>/g) || []).map((l) => l.slice(5, -6)));
const TITLES = { item: / – where to get it, uses · MHF-Z · Hunsterverse$/, quest: / – quest rewards, monsters · MHF-Z · Hunsterverse$/,
  skill: / skill – levels, decorations, armour · MHF-Z · Hunsterverse$/ };
const MIN = { item: 4000, quest: 1500, skill: 150 };
const made = {};
for (const kind of Object.keys(TITLES)) {
  const files = fs.existsSync(path.join(ROOT, "db", kind)) ? fs.readdirSync(path.join(ROOT, "db", kind)).filter((f) => f.endsWith(".html")) : [];
  made[kind] = new Set(files.map((f) => Number(f.slice(0, -5))));
  check(kind + " pages: at least " + MIN[kind], files.length >= MIN[kind], String(files.length));
  for (const f of files) {
    const rel = "db/" + kind + "/" + f, text = read(rel), url = SITE + "/" + rel;
    const title = (text.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
    const bad = [];
    if (!TITLES[kind].test(title.replace(/&amp;/g, "&"))) bad.push("title " + title);
    if (!/<meta name="description" content="[^"]{40,}"/.test(text)) bad.push("description");
    if (text.indexOf('<link rel="canonical" href="' + url + '" />') === -1) bad.push("canonical");
    if (/noindex/.test(text)) bad.push("noindex");
    if ((text.match(/<h1[\s>]/g) || []).length !== 1) bad.push("h1 count");
    if (text.indexOf('<header class="site-nav"') === -1 || text.indexOf('<footer class="site-foot"') === -1) bad.push("site shell");
    if (/undefined|NaN|\[object /.test(text.replace(/<script[\s\S]*?<\/script>/g, ""))) bad.push("undefined/NaN in the text");
    if (!inSitemap.has(url)) bad.push("not in sitemap.xml");
    check(rel, !bad.length, bad.join(", "));
  }
}

// The rules: which records get a page, and the interactive pages' scripts agree.
const info = {};
fs.readdirSync(path.join(ROOT, "data/uses/info")).forEach((f) => Object.assign(info, json("data/uses/info/" + f).items));
const itemJs = read("js/item.js");
const fnSrc = (itemJs.match(/  function staticPage\(id, detail, facts\) \{[\s\S]*?\n  \}\n/) || [])[0];
check("js/item.js has staticPage()", !!fnSrc);
const staticPage = fnSrc ? new Function(fnSrc + "\nreturn staticPage;")() : () => null;
const index = json("data/items/index.json").items;
let itemsDiffer = 0, decoPages = 0;
const firstDiffer = [];
for (const row of index) {
  const id = row[0];
  if (!exists("data/items/" + id + ".json")) continue;
  const detail = json("data/items/" + id + ".json");
  const facts = info[id] || null;
  const js = staticPage(id, row[4] ? detail : null, facts);
  // the page's rule, written out again here so a change in either place shows
  const gettable = ["where", "offered", "gather", "fish", "supply"].some((k) => detail[k] && detail[k].length);
  const f = facts || {};
  const wanted = gettable && !f.status && f.kind !== "decoration" && /[A-Za-z]/.test(detail.name || "") && !/^(none|item)$/i.test(detail.name || "");
  if (wanted !== made.item.has(id) || (js !== null) !== wanted) {
    itemsDiffer++;
    if (firstDiffer.length < 5) firstDiffer.push(id + " rule " + wanted + " page " + made.item.has(id) + " js " + js);
  }
  if (f.kind === "decoration" && made.item.has(id)) decoPages++;
}
check("items: the pages, the rule and js/item.js staticPage() agree", itemsDiffer === 0, itemsDiffer + " differ: " + firstDiffer.join("; "));
check("items: no decoration has a page", decoPages === 0, String(decoPages));

const where = json("data/quest-where.json").quests;
const offered = new Set(Object.keys(where).filter((k) => where[k].status === "offered").map(Number));
const questDiff = [...offered].filter((q) => !made.quest.has(q)).concat([...made.quest].filter((q) => !offered.has(q)));
check("quests: a page for exactly the offered quests", questDiff.length === 0, questDiff.slice(0, 5).join(", "));
// js/quest.js reads the piece's where (dev/make-quest-pieces.py): it must say "offered" for the same quests
let pieceDiff = 0;
fs.readdirSync(path.join(ROOT, "data/quests/pieces")).forEach((f) => {
  const qs = json("data/quests/pieces/" + f).quests;
  Object.keys(qs).forEach((k) => { if (((qs[k].where || {}).status === "offered") !== offered.has(Number(k))) pieceDiff++; });
});
check("quests: the pieces' where (js/quest.js) agrees with data/quest-where.json", pieceDiff === 0, String(pieceDiff));
check("js/quest.js names /db/quest/<id>.html for an offered quest", /quest\.where\.status === "offered"[^\n]*canonical\("\/db\/quest\/"/.test(read("js/quest.js")));

const trees = json("data/skills/index.json").trees;
const skillDiff = [];
trees.forEach((t) => {
  if (!exists("data/skills/" + t[0] + ".json")) return;
  const s = json("data/skills/" + t[0] + ".json");
  const gettable = s.armour.some((r) => r[5]) || s.decorations.some((r) => r[5]) || s.automatic.some((r) => r[4]);
  if (gettable !== made.skill.has(t[0])) skillDiff.push(t[0]);
});
check("skills: a page for exactly the trees gear players can get gives", skillDiff.length === 0, skillDiff.slice(0, 5).join(", "));
check("js/skill.js names /db/skill/<id>.html", /canonical\("\/db\/skill\/" \+ t\.id/.test(read("js/skill.js")));

// Values.
function text(rel) { return exists(rel) ? read(rel).replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ") : ""; }
const scale = exists("db/item/392.html") ? read("db/item/392.html") : "";
check("Rathian Scale: from Rathian, linked to her static page", /href="\/db\/monster\/rathian\.html">Rathian</.test(scale));
// its best reward among the quests players can start (data/items/392.json "rewards" is best chance first); linked
// to the quest's static page, or to quest.html when data/quest-where.json does not call that quest offered (the item
// data's "offered" comes from the live quest lists, dev/make-source-data.py, and a few quests differ)
const scaleData = json("data/items/392.json");
const best = scaleData.rewards.find((r) => scaleData.offered.indexOf(r[0]) !== -1);
check("Rathian Scale: Rewarded by starts with its best offered quest", best &&
  new RegExp('id="rewards"[\\s\\S]*?<tbody>\\s*<tr><td><a href="(/db/quest/' + best[0] + '\\.html|/quest\\.html\\?id=' + best[0] + ')">').test(scale), best && String(best[0]));
check("Potion: what it does from the item pouch", /Item pouch.*use it from the item pouch during a quest/.test(text("db/item/7.html")));
const q = text("db/quest/21454.html");
check("quest 21454: names Rathian and its rewards", /Monsters Rathian/.test(q) && /Rewards/.test(q) && /Where to take it on Hunsterverse/.test(q));
const thunder = text("db/skill/10.html");
check("skill 10: Thunder Res levels and decorations", /Thunder Res/.test(thunder) && /Levels/.test(thunder) && /Decorations/.test(thunder));
const hv = json("data/hv/items/0.json");
const hvId = Object.keys(hv).map(Number).find((id) => made.item.has(id));
if (hvId !== undefined) {
  const page = read("db/item/" + hvId + ".html");
  check("item " + hvId + ": the Hunsterverse Z box comes before Where to get it",
    page.indexOf('id="hunsterverse-z"') !== -1 && page.indexOf('id="hunsterverse-z"') < page.indexOf('id="where"'));
}

// The landing pages.
const LANDING = ["how-to-play-monster-hunter-frontier", "monster-hunter-frontier-english", "diva-defense-guide", "about"];
const footer = read("dev/shell/footer.html");
for (const name of LANDING) {
  const rel = name + ".html", page = exists(rel) ? read(rel) : "";
  const bad = [];
  if (!/<title>[^<]+ · Hunsterverse<\/title>/.test(page)) bad.push("title");
  if (!/<meta name="description" content="[^"]{60,}"/.test(page)) bad.push("description");
  if (page.indexOf('<link rel="canonical" href="' + SITE + "/" + rel + '" />') === -1) bad.push("canonical");
  if (page.indexOf('og:image" content="' + SITE + "/assets/og/" + name + '.png"') === -1 || !exists("assets/og/" + name + ".png")) bad.push("preview card");
  if (!inSitemap.has(SITE + "/" + rel)) bad.push("sitemap");
  if (footer.indexOf('href="/' + rel + '"') === -1) bad.push("footer link");
  if (/discord\.gg\/(?!NQrvRdRwU8)/.test(page) || /#mhfrontier/i.test(page)) bad.push("a Discord link other than our server's");
  const howto = /"@type": "HowTo"/.test(page);
  if (howto !== (name === "how-to-play-monster-hunter-frontier")) bad.push("HowTo JSON-LD only on the how-to page");
  if (howto) {
    const ld = JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const visible = (page.match(/<li id="step-\d+"><strong>([^<]+)<\/strong>/g) || []).map((s) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\.$/, ""));
    const steps = (ld.step || []).map((s) => s.name);
    if (JSON.stringify(steps) !== JSON.stringify(visible)) bad.push("HowTo steps differ from the visible steps: " + JSON.stringify(steps) + " vs " + JSON.stringify(visible));
  }
  check(rel, !bad.length, bad.join(", "));
}

/* ---------- 2. pages ---------- */
let chromium = null;
try { chromium = require("playwright").chromium; } catch (e) { console.log("Playwright not found: page checks skipped"); }

async function pages() {
  if (!chromium) return;
  const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
    ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
  const server = http.createServer((req, res) => {
    let file = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
    if (file.endsWith(path.sep)) file += "index.html";
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
      res.end(data);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  const shots = process.env.SHOTS;
  if (shots) fs.mkdirSync(shots, { recursive: true });
  async function open(url, width) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + url);
    await page.waitForLoadState("load");
    return { page, context, errors };
  }
  const list = ["/db/item/392.html", "/db/quest/21454.html", "/db/skill/10.html"].concat(LANDING.map((n) => "/" + n + ".html"));
  for (const url of list) {
    for (const width of [1280, 390]) {
      const { page, context, errors } = await open(url, width);
      const tag = url + " " + width + " px: ";
      check(tag + "h1 shows", await page.locator("main h1").first().isVisible());
      check(tag + "no sideways scrolling", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        String(await page.evaluate(() => document.documentElement.scrollWidth)));
      check(tag + "no script errors", errors.length === 0, errors.join("; "));
      if (shots) await page.screenshot({ path: path.join(shots, url.replace(/^\//, "").replace(/[/.]/g, "_") + "-" + width + ".png"), fullPage: true });
      await context.close();
    }
  }
  for (const [url, want] of [["/item.html?id=392", "/db/item/392.html"], ["/quest.html?id=21454&rank=x", "/db/quest/21454.html"],
                             ["/skill.html?id=10", "/db/skill/10.html"]]) {
    const { page, context } = await open(url, 1280);
    await page.waitForFunction((w) => { const l = document.querySelector('link[rel="canonical"]'); return l && l.href === w; },
      SITE + want, { timeout: 8000 }).catch(() => {});
    const got = await page.evaluate(() => { const l = document.querySelector('link[rel="canonical"]'); return l ? l.href : null; });
    check("canonical of " + url, got === SITE + want, String(got));
    await context.close();
  }
  await browser.close();
  server.close();
}

pages().then(() => {
  failures.forEach((f) => console.log("FAIL " + f));
  console.log(failures.length ? failures.length + " failure(s)" : "db and landing pages OK");
  process.exit(failures.length ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
