/* Checks the "Hunsterverse Z" sections (js/hv-values.js, css/hv-values.css, data/hv/ from dev/make-hv-values.py):

   - the generator's own rules (make-hv-values.py --self-test);
   - data/hv against the site's data, so it cannot drift from what the pages list: every changed shop row's
     Hunsterverse price is a row of data/sources (or the row is gone from it), every quest's rank is the one
     data/quests.json says, every armour piece's materials are the ones data/equipment says; no change whose two
     values are the same; a bundle that is not live is not shown;
   - in headless Chromium at 390 and 1280 px, one page per page type: the section comes right after the page's
     heading (on a source page after the box with its place), says Hunsterverse Z and Original game value with the
     expected values, the filter and Show all on a
     shop with many changes, no section on a page that does not differ, no sideways scroll, no page errors.

   NODE_PATH=/root/work/pw-tools/node_modules node dev/check-hv-values.js
   SHOTS=<folder> also saves a screenshot of each page at each width. Prints "hv values OK". */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const childProcess = require("child_process");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const shots = process.env.SHOTS;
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

const problems = [];
const check = (ok, text) => { if (!ok) problems.push(text); };
const json = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const hv = require(path.join(root, "js/hv-values.js"));

function staticChecks() {
  const st = childProcess.spawnSync("python3", [path.join(root, "dev/make-hv-values.py"), "--self-test"], { encoding: "utf8" });
  check(st.status === 0, (st.stdout || st.stderr || "make-hv-values.py --self-test failed").trim());

  const index = json("data/hv/index.json");
  const sources = json("data/hv/sources.json");
  const quests = json("data/hv/quests.json");
  const all = [];
  for (const [k, list] of Object.entries(sources)) for (const c of list) all.push(["source " + k, c]);
  for (const [k, list] of Object.entries(quests)) for (const c of list) all.push(["quest " + k, c]);
  let items = 0;
  for (const f of fs.readdirSync(path.join(root, "data/hv/items"))) {
    for (const [k, list] of Object.entries(json("data/hv/items/" + f))) {
      items++;
      check(Math.floor(Number(k) / 1024) + ".json" === f, "data/hv/items/" + f + ": item " + k + " is in the wrong file");
      for (const c of list) all.push(["item " + k, c]);
    }
  }
  check(items === index.counts.items, "data/hv/index.json counts " + index.counts.items + " items, the files hold " + items);
  for (const [where, c] of all) {
    check(typeof c.what === "string" && c.what && Array.isArray(c.hv) && Array.isArray(c.orig), where + ": a change without what/hv/orig");
    check(hv.text(c.hv) !== hv.text(c.orig), where + ": " + c.what + " has the same value on both sides (" + hv.text(c.hv) + ")");
  }

  // shop rows: the Hunsterverse side must be what data/sources lists now (sources-auto refreshes it every 30 min)
  const srcIndex = new Map(json("data/sources/index.json").sources.map((s) => [s[0], s]));
  let shopRows = 0;
  for (const [sid, list] of Object.entries(sources)) {
    check(srcIndex.has(sid), "data/hv/sources.json: " + sid + " is not a source of data/sources/index.json");
    const rows = json("data/sources/" + sid + ".json").rows;
    for (const c of list) {
      shopRows++;
      const item = Number(/id=(\d+)/.exec(c.href || "")[1]);
      const t = hv.text(c.hv);
      const m = /^(?:x([\d,]+) for )?([\d,]+) /.exec(t);
      if (!m) {
        check(/^Not sold here/.test(t), sid + " item " + item + ": the Hunsterverse side is neither a price nor not sold: " + t);
        continue;
      }
      const qty = m[1] ? Number(m[1].replace(/,/g, "")) : 1, price = Number(m[2].replace(/,/g, ""));
      check(rows.some((r) => r.item === item && (r.qty || 1) === qty && r.price === price),
        sid + " item " + item + ": data/sources has no row x" + qty + " for " + price + " (data/hv is out of date: python3 dev/make-hv-values.py)");
    }
  }
  check(shopRows === index.counts.shopRows, "data/hv/index.json counts " + index.counts.shopRows + " shop rows, sources.json holds " + shopRows);

  const questList = new Map(json("data/quests.json").quests.map((q) => [String(q.id), q]));
  for (const [id, list] of Object.entries(quests)) {
    check(questList.has(id), "data/hv/quests.json: quest " + id + " is not in data/quests.json");
    for (const c of list) {
      if (c.what === "Rank needed") {
        check(hv.text(c.hv) === questList.get(id).rankNeed, "quest " + id + ": Hunsterverse rank " + hv.text(c.hv) + ", data/quests.json says " + questList.get(id).rankNeed);
      }
    }
  }
  // the Golden Experience quests (GR 900, live since 29 Nov) and the six orb quests (GR 100, live 5 Dec 19:40 UTC)
  for (const [id, hvRank] of [["54477", "GR 900"], ["55669", "GR 900"], ["23462", "GR 100"], ["23463", "GR 100"],
    ["23464", "GR 100"], ["23465", "GR 100"], ["23501", "GR 100"], ["23502", "GR 100"]]) {
    const c = (quests[id] || []).find((x) => x.what === "Rank needed");
    check(c && hv.text(c.hv) === hvRank && hv.text(c.orig) === "GR 1", "quest " + id + ": " + hvRank + " over original GR 1 expected");
  }
  check((quests["23468"] || [])[0] && hv.text(quests["23468"][0].orig) === "GR 200", "Zenith quest 23468: original GR 200 expected");
  check((quests["23328"] || []).some((c) => hv.text(c.hv) === "GR 900"), "GRP quest 23328: GR 900 expected");

  let pieces = 0;
  for (const slot of fs.readdirSync(path.join(root, "data/hv/equipment"))) {
    for (const f of fs.readdirSync(path.join(root, "data/hv/equipment", slot))) {
      const eq = json("data/equipment/" + slot + "/" + f).eq;
      for (const [id, list] of Object.entries(json("data/hv/equipment/" + slot + "/" + f))) {
        pieces++;
        const make = (eq[id] || {}).make || [];
        const want = make.slice().sort((a, b) => a[1] - b[1]).map((r) => r[2].map((m) => m[0] + "x" + m[1]).join(",")).join("|");
        const got = list[0].hv.filter((p) => Array.isArray(p) || p === " · or ").map((p) => (p === " · or " ? "|" : p[0] + p[2])).join(",").replace(/,\|,/g, "|");
        check(got === want, "equipment " + slot + " " + id + ": Hunsterverse materials " + got + ", data/equipment says " + want);
      }
    }
  }
  check(pieces === index.counts.equipment, "data/hv/index.json counts " + index.counts.equipment + " pieces, the files hold " + pieces);
}

const PAGES = [
  { name: "item", url: "/item.html?id=9254", hero: ".item-hero", hv: "25,000 RdP · GR 500+", orig: "10,000 RdP" },
  { name: "source", url: "/source.html?id=road-shop-4", hero: ".page-head", filter: true },
  { name: "quest", url: "/quest.html?id=23468", hero: ".page-head", hv: "GR 300", orig: "GR 200" },
  { name: "equipment", url: "/equipment.html?slot=head&id=4239", hero: ".item-hero", hv: "SnS Soul (High) x5, SnS Soul (Top) x2, Hypnoc Old Bezoar x1 + 3,300 z",
    orig: "SnS Soul (High) x20, SnS Soul (Top) x5, Hypnoc Old Bezoar x1 + 3,300 z" },
  { name: "item-unchanged", url: "/item.html?id=1", none: true },
  { name: "weapon-unchanged", url: "/equipment.html?slot=melee&id=1", none: true },
];

async function browserChecks() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: width < 800 ? 844 : 900 }, hasTouch: width < 800 });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    // the cookie choice made, so its banner does not cover the screenshots
    await context.addInitScript(() => localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() })));
    for (const p of PAGES) {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const at = p.name + " at " + width + " px";
      await page.goto(base + p.url, { waitUntil: "load" });
      if (p.none) {
        await page.waitForSelector("h1", { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(800);
        check(await page.locator(".hv-values").count() === 0, at + ": a Hunsterverse Z section on a page that does not differ");
      } else {
        const ok = await page.waitForSelector(".hv-values", { timeout: 8000 }).then(() => true).catch(() => false);
        check(ok, at + ": no Hunsterverse Z section");
        if (ok) {
          const info = await page.evaluate((hero) => {
            const box = document.querySelector(".hv-values");
            const slot = box.parentElement;
            let prev = slot.previousElementSibling;
            // a source page shows who runs the source and where (js/source.js, placeBox) under its heading first
            if (prev && prev.matches(".src-place")) prev = prev.previousElementSibling;
            const style = getComputedStyle(box);
            return {
              afterHead: !!prev && prev.matches(hero),
              title: box.querySelector("h2").textContent,
              labels: Array.from(box.querySelectorAll(".hv-values-label")).slice(0, 2).map((n) => n.textContent),
              first: box.querySelector(".hv-values-hv .hv-values-val") && box.querySelector(".hv-values-hv .hv-values-val").textContent,
              firstOrig: box.querySelector(".hv-values-orig .hv-values-val") && box.querySelector(".hv-values-orig .hv-values-val").textContent,
              border: style.borderTopColor + " " + style.borderTopWidth,
              rows: box.querySelectorAll(".hv-values-row").length,
              more: box.querySelector(".hv-values-more") && !box.querySelector(".hv-values-more").hidden,
              filter: !!box.querySelector(".hv-values-filter input"),
              hvLeft: box.querySelector(".hv-values-hv").getBoundingClientRect().left,
              origLeft: box.querySelector(".hv-values-orig").getBoundingClientRect().left,
              hvTop: box.querySelector(".hv-values-hv").getBoundingClientRect().top,
              origTop: box.querySelector(".hv-values-orig").getBoundingClientRect().top,
            };
          }, p.hero);
          check(info.afterHead, at + ": the section is not right after the page's heading");
          check(info.title === "Hunsterverse Z", at + ": heading " + info.title);
          check(info.labels.join() === "Hunsterverse Z,Original game value", at + ": labels " + info.labels.join());
          check(info.border === "rgb(200, 40, 30) 3px", at + ": outline " + info.border);
          // Hunsterverse first: left of the original on a wide screen, above it on a phone
          check(width < 800 ? info.hvTop < info.origTop : info.hvLeft < info.origLeft, at + ": the original comes before our value");
          if (p.hv) check(info.first === p.hv, at + ": Hunsterverse value " + info.first + ", want " + p.hv);
          if (p.orig) check(info.firstOrig === p.orig, at + ": original value " + info.firstOrig + ", want " + p.orig);
          if (p.filter) {
            check(info.filter && info.more && info.rows === 6, at + ": a long list should show 6 rows, a filter and Show all (" + JSON.stringify(info) + ")");
            await page.fill(".hv-values-filter input", "Herbal Science");
            const n = await page.locator(".hv-values-row").count();
            check(n >= 1 && n < 6, at + ": the filter left " + n + " rows");
            await page.fill(".hv-values-filter input", "");
            await page.click(".hv-values-more");
            const all = await page.locator(".hv-values-row").count();
            check(all > 100, at + ": Show all shows " + all + " rows");
            await page.click(".hv-values-more");
          }
        }
      }
      const wide = await page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth);
      check(wide <= 1, at + ": scrolls sideways by " + wide + " px");
      check(!errors.length, at + ": page errors " + errors.join("; "));
      if (shots) {
        fs.mkdirSync(shots, { recursive: true });
        const box = page.locator(".hv-values");
        if (await box.count()) await box.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(shots, p.name + "-" + width + ".png"), fullPage: false });
      }
      await page.close();
    }
    await context.close();
  }
  await browser.close();
  server.close();
}

staticChecks();
browserChecks().then(() => {
  if (problems.length) {
    console.log(problems.length + " problem(s):\n  " + problems.join("\n  "));
    process.exit(1);
  }
  console.log("hv values OK");
}).catch((e) => { console.error(e); server.close(); process.exit(1); });
