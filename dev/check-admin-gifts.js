#!/usr/bin/env node
/* Checks the admin Gifts list (js/admin.js "the list", admin.html #gift-list-panel and #gift-group-panel) in headless
   Chromium on a fake API with the paged shapes of API 14f158f (GET /api/admin/distributions?page=..., /groups,
   /groups/{key}, POST /groups/{key}/end; made-up names), at 1280 and 390 px:

   - the first call asks ?page=0&size=1 and finds the paged API; the default view is Runs (GET /groups?...&fold=run),
     one card per run, the filter chips with the counts of the answer, "1-50 of N", Previous off on the first page;
   - Next and Previous (page=1, page=0), a source, status and type chip (the parameter sent, back to page 0), the sort,
     the search sent once after typing (debounced), "Nothing matches";
   - a run opened: name, items, rank limits (from one gift of the run), "Sent to N characters, M claimed", the
     characters table with Claimed / Not yet and its own paging; "End this run": the first click sends nothing and asks
     again, the second sends POST /groups/{key}/end once, then the run and the list are asked again;
   - Titles: a title opened lists its runs; a run opened from it, Back to the title, Back to the list;
   - Single gifts: the table with End now (two clicks: POST /api/admin/distributions/{id}/end);
   - creating a gift asks the current view again;
   - an older API (a plain array for any list call): the old table with every gift, the "Server update pending" note,
     no /groups call;
   - no page error, nothing wider than the screen; screenshots in SHOTS (default /root/work/admin-gifts-shots/).

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-admin-gifts.js

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const H = require("./admin-fake/harness.js");
const base = require("./admin-fake/fixtures-base.js");

const dir = path.join(__dirname, "admin-fake");
const others = [].concat(...fs.readdirSync(dir).filter((f) => /^fixtures-.*\.js$/.test(f)).sort()
  .map((f) => require(path.join(dir, f))).filter((f) => Array.isArray(f)));
const shots = process.env.SHOTS || "/root/work/admin-gifts-shots";
const TIME = "2026-12-20T12:00:00Z";
const J = (v) => JSON.stringify(v);
const VIEWS = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } };

const failures = [];
let passed = 0;
const check = (label, ok, detail) => { if (ok) passed++; else failures.push(label + (detail !== undefined ? ": " + detail : "")); };

/* ---------- the fake gift table: runs of copies, folded the way the API folds them ---------- */

const NAMES = ["Aldric Vane", "Tobias Reed", "Mira Holt", "Senna Grey", "Bram Okafor", "Lio Park", "Wren Adler", "Ivo Marsh"];
function build() {
  const runs = [];
  let id = 1;
  const add = (o) => {
    const chars = o.chars || 0;
    const copies = o.accountWide ? 1 : chars;
    const run = Object.assign({ key: id, ids: [], items: [], description: "", type: 1, typeName: "Event", timesAcceptable: 1 }, o);
    for (let i = 0; i < copies; i++) {
      const cid = o.accountWide ? null : 1000 + i;
      run.ids.push({ id: id++, characterId: cid, characterName: cid ? NAMES[i % NAMES.length] + (i >= NAMES.length ? " " + i : "") : null,
        claims: i % 3 === 0 ? 1 : 0 });
    }
    if (o.accountWide) run.ids[0].claims = o.claimed || 0;
    runs.push(run);
  };
  // 55 weekly coin runs (one title, more runs than the 50 keys the API lists), account-wide, older ones expired
  for (let w = 0; w < 55; w++) {
    add({ eventName: "~C05Weekly Gacha Coins", source: "weekly-coins", accountWide: true, claimed: 40 + w,
      status: w === 54 ? "active" : "expired", deadline: w === 54 ? "2027-01-10T00:00:00Z" : "2026-0" + (1 + (w % 9)) + "-01T00:00:00Z",
      items: [{ itemType: 19, itemTypeName: "Gacha coins", itemId: null, quantity: 100 }] });
  }
  // a bounty title with three runs of 4 characters
  for (let r = 0; r < 3; r++) {
    add({ eventName: "~C05Bounty: Clear any 3 quests", source: "bounty", chars: 4, status: r === 2 ? "active" : "expired",
      deadline: r === 2 ? "2027-01-15T00:00:00Z" : "2026-11-0" + (r + 1) + "T00:00:00Z",
      items: [{ itemType: 7, itemTypeName: "Item", itemId: 13057, itemName: "Mega Potion", quantity: 5 }] });
  }
  // a manual run to 60 characters (two pages of copies), with rank limits; an ended event ticket run; a Road prize
  add({ eventName: "~C07Holiday box", description: "~C05Happy holidays", source: "manual", chars: 60, status: "active", minHr: 5,
    deadline: "2027-01-02T00:00:00Z", timesAcceptable: 2, items: [{ itemType: 10, itemTypeName: "Zenny", itemId: null, quantity: 50000 }] });
  add({ eventName: "~C05Diva Defense Gift (Dec 14)", source: "event-tickets", chars: 3, status: "ended", deadline: "2026-12-15T00:00:00Z",
    items: [{ itemType: 7, itemTypeName: "Item", itemId: 2000, itemName: "Event Ticket", quantity: 3 }] });
  add({ eventName: "Hunting Road prize", source: "road", chars: 1, status: "active", deadline: null,
    items: [{ itemType: 7, itemTypeName: "Item", itemId: 2001, itemName: "Road Medal", quantity: 1 }] });
  return runs;
}

function groupOf(runs, fold) {
  const first = runs[0];
  const all = [].concat(...runs.map((r) => r.ids));
  const status = runs.some((r) => r.status === "active") ? "active" : runs.some((r) => r.status === "ended") ? "ended" : "expired";
  const newest = runs.slice().sort((a, b) => b.key - a.key);
  const dl = runs.some((r) => !r.deadline) ? null : newest.map((r) => r.deadline).sort().pop();
  const chars = new Set(all.filter((c) => c.characterId != null).map((c) => c.characterId));
  return { key: Math.min(...runs.map((r) => r.key)), lastId: Math.max(...all.map((c) => c.id)), source: first.source, status,
    type: first.type, typeName: first.typeName, eventName: first.eventName, description: first.description,
    deadline: fold === "run" ? first.deadline : dl, ended: status !== "active", timesAcceptable: Math.min(...runs.map((r) => r.timesAcceptable)),
    accountWide: !!first.accountWide, gifts: all.length, characters: chars.size,
    claimed: first.accountWide ? all.reduce((n, c) => n + c.claims, 0) : all.filter((c) => c.claims).length,
    claims: all.reduce((n, c) => n + c.claims, 0), runs: runs.length, runKeys: newest.slice(0, 50).map((r) => r.key), items: first.items };
}

function giftRows(runs) {
  return [].concat(...runs.map((r) => r.ids.map((c) => ({ id: c.id, type: r.type, typeName: r.typeName, eventName: r.eventName,
    description: r.description, deadline: r.deadline, ended: r.status !== "active", status: r.status, source: r.source,
    timesAcceptable: r.timesAcceptable, characterId: c.characterId, characterName: c.characterName,
    minHr: r.minHr || null, maxHr: null, minSr: null, maxSr: null, minGr: null, maxGr: null,
    accepted: c.claims, claimants: c.claims ? 1 : 0, items: r.items }))));
}

function fakeGifts(state) {
  const bad = (m) => ({ status: 400, json: { message: m } });
  const titles = () => {
    const by = new Map();
    state.runs.forEach((r) => { const k = r.eventName + "|" + r.source + "|" + !!r.accountWide; if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
    return Array.from(by.values());
  };
  const tally = (rows, typeOf) => {
    const c = { all: rows.length, status: { active: 0, ended: 0, expired: 0 }, source: {}, type: { personal: 0, "account-wide": 0 } };
    ["manual", "bounty", "milestone", "event-tickets", "weekly-coins", "tournament", "road"].forEach((s) => { c.source[s] = 0; });
    rows.forEach((x) => { c.status[x.status]++; c.source[x.source]++; c.type[typeOf(x)]++; });
    return c;
  };
  const filter = (rows, q, typeOf, names) => {
    const status = q.get("status") || "all", type = q.get("type") || "all", source = q.get("source") || "all";
    const text = (q.get("q") || "").toLowerCase(), sort = q.get("sort") || "newest";
    if (!["all", "active", "ended", "expired"].includes(status)) return null;
    let out = rows.filter((x) => (status === "all" || x.status === status) && (source === "all" || x.source === source) &&
      (type === "all" || typeOf(x) === type) && (!text || names(x).some((n) => String(n).toLowerCase().includes(text))));
    out = out.sort((a, b) => sort === "oldest" ? a.key - b.key : sort === "deadline" ? String(a.deadline || "9").localeCompare(String(b.deadline || "9")) : b.key - a.key);
    return out;
  };
  const page = (q, list, counts) => {
    const p = Number(q.get("page") || 0), s = Math.min(200, Number(q.get("size") || 50));
    return { total: list.length, page: p, size: s, items: list.slice(p * s, p * s + s), counts };
  };
  const findRun = (key) => state.runs.find((r) => r.ids.some((c) => c.id === key));
  return [
    ["GET", "/api/admin/distributions", (req) => {
      if (state.plain || ![...req.query.keys()].length) return giftRows(state.runs).sort((a, b) => b.id - a.id);
      const rows = giftRows(state.runs).map((g) => Object.assign({ key: g.id }, g));
      const typeOf = (g) => g.characterId == null ? "account-wide" : "personal";
      const list = filter(rows, req.query, typeOf, (g) => [g.eventName, g.characterName || "", "#" + g.id + "#", "#" + g.characterId + "#"].map((x) => /^\d+$/.test(req.query.get("q") || "") ? x : x.replace(/#.*#/, "")).map((x) => x === "#" + req.query.get("q") + "#" ? req.query.get("q") : x));
      if (!list) return bad("Unknown status");
      return page(req.query, list.map((g) => { const c = Object.assign({}, g); delete c.key; return c; }), tally(rows, typeOf));
    }],
    ["GET", "/api/admin/distributions/groups", (req) => {
      if (state.plain) return { status: 404, json: { message: "Not Found" } };
      const fold = req.query.get("fold") || "run";
      if (!["run", "title"].includes(fold)) return bad("Unknown fold");
      const groups = (fold === "run" ? state.runs.map((r) => [r]) : titles()).map((rs) => Object.assign(groupOf(rs, fold), { _names: [].concat(...rs.map((r) => r.ids.map((c) => c.characterName || ""))) }));
      const typeOf = (g) => g.accountWide ? "account-wide" : "personal";
      const list = filter(groups, req.query, typeOf, (g) => [g.eventName].concat(g._names));
      if (!list) return bad("Unknown status");
      const strip = (g) => { const c = Object.assign({}, g); delete c._names; return c; };
      return page(req.query, list.map(strip), tally(groups, typeOf));
    }],
    ["GET", /^\/api\/admin\/distributions\/groups\/(\d+)$/, (req, m) => {
      const key = Number(m[1]);
      const run = findRun(key);
      if (!run) return { status: 404, json: { message: "No such gift" } };
      const fold = req.query.get("fold") || "run";
      const rs = fold === "title" ? titles().find((t) => t.includes(run)) : [run];
      const copies = [].concat(...rs.map((r) => r.ids.map((c) => ({ giftId: c.id, characterId: c.characterId, characterName: c.characterName,
        claims: c.claims, status: r.status, deadline: r.deadline, runKey: r.key })))).sort((a, b) => b.giftId - a.giftId);
      const p = Number(req.query.get("page") || 0), s = Number(req.query.get("size") || 50);
      return { group: groupOf(rs, fold), total: copies.length, page: p, size: s, characters: copies.slice(p * s, p * s + s) };
    }],
    ["POST", /^\/api\/admin\/distributions\/groups\/(\d+)\/end$/, (req, m) => {
      const run = findRun(Number(m[1]));
      if (!run) return { status: 404, json: { message: "No such gift" } };
      const was = run.status === "active";
      run.status = was ? "ended" : run.status;
      return { key: run.key, gifts: run.ids.length, ended: was ? run.ids.length : 0 };
    }],
    ["POST", "/api/admin/distributions", () => ({ id: 999, ids: [999] })],
    ["POST", /^\/api\/admin\/distributions\/\d+\/end$/, { status: 204 }]
  ];
}

const OPTIONS = ["GET", "/api/admin/distributions/options", { lists: { 1: "Event", 2: "Login" }, itemTypes: { 7: "Item", 10: "Zenny" }, itemTypesWithId: [7], maxCharacters: 10 }];

async function open(browser, site, viewport, state) {
  const api = H.fakeApi([].concat(base(), [OPTIONS], fakeGifts(state), others));
  const r = await H.openAdmin(browser, site, "gifts", { api, time: TIME, viewport, settle: 900 });
  return Object.assign(r, { api });
}

async function shot(page, name) {
  fs.mkdirSync(shots, { recursive: true });
  await page.addStyleTag({ content: ".site-nav{position:static !important}" });
  await page.screenshot({ path: path.join(shots, name + ".png"), fullPage: true });
}

const gets = (api, from, prefix) => api.calls.slice(from).filter((c) => c.method === "GET" && c.path.startsWith(prefix)).map((c) => c.path);
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const text = (page, sel) => page.$eval(sel, (n) => n.textContent.replace(/\s+/g, " ").trim());
const cards = (page) => page.$$eval("#gift-groups .gift-card", (l) => l.map((c) => ({ key: c.dataset.key, name: c.querySelector(".gift-name").textContent, text: c.textContent })));

(async () => {
  const site = await H.serve(null);
  const browser = await chromium.launch();
  try {
    /* ---- the paged API, desktop ---- */
    let state = { runs: build() };
    let r = await open(browser, site.base, VIEWS.desktop, state);
    let { page, api } = r;
    const first = api.calls.filter((c) => c.path.startsWith("/api/admin/distributions") && !c.path.includes("options")).map((c) => c.path);
    check("first call finds the paged API, then asks the runs", first[0] === "/api/admin/distributions?page=0&size=1" && first[1] === "/api/admin/distributions/groups?page=0&size=50&fold=run", J(first));
    check("no pending note with the paged API", await page.$eval("#gift-pending", (n) => n.hidden));
    let list = await cards(page);
    const totalRuns = state.runs.length;
    check("Runs: 50 cards on the first page", list.length === 50, list.length);
    check("Runs: newest first, colour codes off the name", list[0].name === "Hunting Road prize" && list[1].name === "Diva Defense Gift (Dec 14)", J(list.slice(0, 2).map((c) => c.name)));
    check("pager: 1-50 of N, Previous off", (await text(page, "#gift-page")) === "1-50 of " + totalRuns && await page.$eval("#gift-prev", (b) => b.disabled) && !(await page.$eval("#gift-next", (b) => b.disabled)), await text(page, "#gift-page"));
    check("count line", (await text(page, "#gift-count")) === totalRuns + " runs", await text(page, "#gift-count"));
    const chipText = await page.$$eval("#gift-f-source .chip", (l) => l.map((c) => c.textContent));
    check("source chips with counts", J(chipText) === J(["All" + totalRuns, "Manual1", "Bounty3", "Milestone0", "Event tickets1", "Weekly coins55", "Tournament0", "Hunting Road1"]), J(chipText));
    const holiday = list.find((c) => c.name === "Holiday box");
    check("a run card: who got it and claimed, the end", holiday && /Sent to 60 characters, 20 claimed/.test(holiday.text) && /Ends /.test(holiday.text) && /Zenny x50,000/.test(holiday.text), holiday && holiday.text);
    const coin = list.find((c) => c.name === "Weekly Gacha Coins");
    check("an account-wide card", coin && /For every character/.test(coin.text) && /Everyone/.test(coin.text), coin && coin.text);
    check("no horizontal overflow (desktop)", (await wide(page)) <= 0);
    await shot(page, "runs-desktop");

    let from = api.calls.length;
    await page.click("#gift-next");
    await page.waitForTimeout(300);
    check("Next asks page 1", J(gets(api, from, "/api/admin/distributions/groups")) === J(["/api/admin/distributions/groups?page=1&size=50&fold=run"]), J(gets(api, from, "/api/admin/")));
    check("page 2: 51-N of N, Next off", (await text(page, "#gift-page")) === "51-" + totalRuns + " of " + totalRuns && await page.$eval("#gift-next", (b) => b.disabled), await text(page, "#gift-page"));
    await page.click("#gift-prev");
    await page.waitForTimeout(300);
    check("Previous back to 1-50", (await text(page, "#gift-page")) === "1-50 of " + totalRuns);

    await page.click("#gift-next");
    await page.waitForTimeout(300);
    from = api.calls.length;
    await page.click("#gift-f-source .chip[data-value=bounty]");
    await page.waitForTimeout(300);
    check("source chip: source=bounty from page 0", J(gets(api, from, "/api/admin/distributions/groups")) === J(["/api/admin/distributions/groups?page=0&size=50&source=bounty&fold=run"]), J(gets(api, from, "/api/admin/")));
    list = await cards(page);
    check("bounty: 3 runs, chip pressed", list.length === 3 && list.every((c) => /Bounty/.test(c.name)) && await page.$eval("#gift-f-source .chip[data-value=bounty]", (b) => b.getAttribute("aria-pressed") === "true"), J(list.map((c) => c.name)));
    check("count says match", (await text(page, "#gift-count")) === "3 runs match", await text(page, "#gift-count"));
    from = api.calls.length;
    await page.click("#gift-f-status .chip[data-value=active]");
    await page.waitForTimeout(300);
    check("status chip adds status=active", gets(api, from, "/api/admin/distributions/groups")[0] === "/api/admin/distributions/groups?page=0&size=50&status=active&source=bounty&fold=run", J(gets(api, from, "/api/admin/")));
    check("active bounty: one run", (await cards(page)).length === 1);
    await page.click("#gift-f-status .chip[data-value=all]");
    await page.click("#gift-f-source .chip[data-value=all]");
    await page.waitForTimeout(300);
    from = api.calls.length;
    await page.click("#gift-f-type .chip[data-value=account-wide]");
    await page.waitForTimeout(300);
    check("type chip: type=account-wide", gets(api, from, "/api/admin/distributions/groups")[0] === "/api/admin/distributions/groups?page=0&size=50&type=account-wide&fold=run");
    await page.click("#gift-f-type .chip[data-value=all]");
    await page.waitForTimeout(300);
    from = api.calls.length;
    await page.selectOption("#gift-sort", "deadline");
    await page.waitForTimeout(300);
    check("sort=deadline sent", gets(api, from, "/api/admin/distributions/groups")[0] === "/api/admin/distributions/groups?page=0&size=50&sort=deadline&fold=run");
    await page.selectOption("#gift-sort", "newest");
    await page.waitForTimeout(300);

    from = api.calls.length;
    await page.type("#gift-q", "Tobias", { delay: 40 });
    await page.waitForTimeout(700);
    const searched = gets(api, from, "/api/admin/distributions/groups");
    check("search: one request after typing", J(searched) === J(["/api/admin/distributions/groups?page=0&size=50&q=Tobias&fold=run"]), J(searched));
    list = await cards(page);
    check("search: the runs with that character", list.length === 5 && list.every((c) => /Bounty|Holiday|Diva/.test(c.name)), J(list.map((c) => c.name)));
    await page.fill("#gift-q", "zzzz");
    await page.waitForTimeout(700);
    check("search: Nothing matches", /Nothing matches/.test(await text(page, "#gift-groups")) && (await text(page, "#gift-page")) === "0 of 0");
    await page.fill("#gift-q", "");
    await page.waitForTimeout(700);

    /* ---- one run: details, characters with paging, end in two clicks ---- */
    const holidayKey = state.runs.find((x) => x.eventName === "~C07Holiday box").key;
    from = api.calls.length;
    await page.click("#gift-groups .gift-card[data-key='" + holidayKey + "'] .gift-open");
    await page.waitForTimeout(400);
    check("open a run: list hidden, details shown", await page.$eval("#gift-list-panel", (n) => n.hidden) && !(await page.$eval("#gift-group-panel", (n) => n.hidden)));
    check("open a run asks the group with fold=run", gets(api, from, "/api/admin/distributions/groups/")[0] === "/api/admin/distributions/groups/" + holidayKey + "?fold=run&page=0&size=50", J(gets(api, from, "/api/admin/")));
    const facts = await text(page, "#gg-facts");
    check("run details: name, items, claims, rank limits, reach", /~C07Holiday box/.test(facts) && /Zenny x50,000/.test(facts) && /Up to 2 each/.test(facts) && /HR 5 to any/.test(facts) && /Sent to 60 characters, 20 claimed/.test(facts), facts);
    const rows = await page.$$eval("#gg-rows tr", (l) => l.map((x) => x.textContent));
    check("characters: 50 on the first page, claimed or not", rows.length === 50 && rows.some((x) => /Claimed/.test(x)) && rows.some((x) => /Not yet/.test(x)), rows.length);
    check("characters pager 1-50 of 60", (await text(page, "#gg-page")) === "1-50 of 60" && !(await page.$eval("#gg-pager", (n) => n.hidden)));
    await shot(page, "run-detail-desktop");
    from = api.calls.length;
    await page.click("#gg-next");
    await page.waitForTimeout(300);
    check("characters Next: page=1", gets(api, from, "/api/admin/distributions/groups/")[0] === "/api/admin/distributions/groups/" + holidayKey + "?fold=run&page=1&size=50" && (await text(page, "#gg-page")) === "51-60 of 60");
    from = api.calls.length;
    await page.click("#gg-end");
    await page.waitForTimeout(300);
    check("End this run: the first click sends nothing and asks again", !api.writes(from).length && /^Click again to end run #/.test(await text(page, "#gg-end")), await text(page, "#gg-end"));
    await page.click("#gg-end");
    await page.waitForTimeout(500);
    const ends = api.writes(from);
    check("End this run: one POST /groups/{key}/end", J(ends.map((w) => w.method + " " + w.path)) === J(["POST /api/admin/distributions/groups/" + holidayKey + "/end"]), J(ends));
    check("after the end: the run and the list asked again", gets(api, from, "/api/admin/distributions/groups/" + holidayKey).length >= 1 && gets(api, from, "/api/admin/distributions/groups?").length >= 1, J(gets(api, from, "/api/admin/")));
    check("after the end: done line, no End button, status Ended early", /Run #\d+ ended: 60 copies closed/.test(await text(page, "#gg-ok")) && await page.$eval("#gg-actions", (n) => n.hidden) && /Ended early/.test(await text(page, "#gg-facts")), await text(page, "#gg-ok"));
    await page.click("#gg-back");
    await page.waitForTimeout(300);
    check("Back to the list", !(await page.$eval("#gift-list-panel", (n) => n.hidden)) && await page.$eval("#gift-group-panel", (n) => n.hidden));

    /* ---- titles: a title's runs, a run from it, back twice ---- */
    from = api.calls.length;
    await page.click("#gift-view .chip[data-view=title]");
    await page.waitForTimeout(400);
    check("Titles asks fold=title", gets(api, from, "/api/admin/distributions/groups")[0] === "/api/admin/distributions/groups?page=0&size=50&fold=title", J(gets(api, from, "/api/admin/")));
    list = await cards(page);
    const coins = list.find((c) => c.name === "Weekly Gacha Coins");
    check("Titles: one card per title, the coins with 55 runs", list.length === 5 && coins && /55 runs/.test(coins.text), J(list.map((c) => c.name)));
    await shot(page, "titles-desktop");
    await page.click("#gift-groups .gift-card[data-key='" + coins.key + "'] .gift-open");
    await page.waitForTimeout(400);
    const runChips = await page.$$eval("#gg-runs .chip", (l) => l.map((c) => c.textContent));
    check("title: its runs listed (50 newest), the rest said", runChips.length === 50 && /5 oldest are not listed/.test(await text(page, "#gg-runs-note")), runChips.length + " " + await text(page, "#gg-runs-note"));
    check("title: no End button, a Run column", await page.$eval("#gg-actions", (n) => n.hidden) && (await page.$$("#gg-rows button")).length > 0);
    await shot(page, "title-detail-desktop");
    from = api.calls.length;
    await page.click("#gg-runs .chip >> nth=0");
    await page.waitForTimeout(400);
    const newestCoin = state.runs.filter((x) => x.source === "weekly-coins").pop().key;
    check("a run from the title: fold=run", gets(api, from, "/api/admin/distributions/groups/")[0] === "/api/admin/distributions/groups/" + newestCoin + "?fold=run&page=0&size=50" && (await text(page, "#gg-back")) === "Back to the title", J(gets(api, from, "/api/admin/")));
    check("that run can be ended (active)", !(await page.$eval("#gg-actions", (n) => n.hidden)));
    await page.click("#gg-back");
    await page.waitForTimeout(400);
    check("Back to the title", (await text(page, "#gg-title")) === "Weekly Gacha Coins" && !(await page.$eval("#gg-runs-box", (n) => n.hidden)) && (await text(page, "#gg-back")) === "Back to the list");
    await page.click("#gg-back");
    await page.waitForTimeout(300);
    check("then back to the list", !(await page.$eval("#gift-list-panel", (n) => n.hidden)));

    /* ---- single gifts: the table and End now ---- */
    from = api.calls.length;
    await page.click("#gift-view .chip[data-view=single]");
    await page.waitForTimeout(400);
    check("Single gifts asks the list with paging", gets(api, from, "/api/admin/distributions?")[0] === "/api/admin/distributions?page=0&size=50", J(gets(api, from, "/api/admin/")));
    check("Single gifts: the table, 50 rows, no cards", !(await page.$eval("#gift-table", (n) => n.hidden)) && await page.$eval("#gift-groups", (n) => n.hidden) && (await page.$$("#gift-rows tr")).length === 50);
    await shot(page, "single-desktop");
    from = api.calls.length;
    await H.confirmClick(page, api, "#gift-rows tr:first-child button");
    const single = api.writes(from);
    check("End now (two clicks): POST /distributions/{id}/end", single.length === 1 && /^\/api\/admin\/distributions\/\d+\/end$/.test(single[0].path), J(single));

    /* ---- creating a gift asks the current view again ---- */
    await page.fill("#gift-name", "Holiday box 2");
    if (!(await page.$("#gift-items .admin-item"))) await page.click("#gift-add-item");
    await page.fill("#gift-items .admin-item .item-id", "13057");
    await page.fill("#gift-items .admin-item .item-qty", "3");
    await page.click("#gift-review");
    from = api.calls.length;
    await H.confirmClick(page, api, "#gift-create");
    await page.waitForTimeout(300);
    check("create: the same POST, then the view asked again", api.writes(from).length === 1 && api.writes(from)[0].path === "/api/admin/distributions" && gets(api, from, "/api/admin/distributions?page=0&size=50").length === 1, J(api.calls.slice(from).map((c) => c.method + " " + c.path)));
    check("no page errors (desktop)", !r.errors.length, r.errors.join(" | "));
    await r.context.close();

    /* ---- phone ---- */
    state = { runs: build() };
    r = await open(browser, site.base, VIEWS.phone, state);
    page = r.page;
    check("phone: cards, nothing wider than the screen", (await cards(page)).length === 50 && (await wide(page)) <= 0, await wide(page));
    await shot(page, "runs-phone");
    await page.click("#gift-groups .gift-card[data-key='" + holidayKey + "'] .gift-open");
    await page.waitForTimeout(400);
    check("phone: run details fit", (await wide(page)) <= 0, await wide(page));
    await shot(page, "run-detail-phone");
    check("no page errors (phone)", !r.errors.length, r.errors.join(" | "));
    await r.context.close();

    /* ---- an older API: the plain array ---- */
    for (const [name, viewport] of [["desktop", VIEWS.desktop], ["phone", VIEWS.phone]]) {
      state = { runs: build(), plain: true };
      r = await open(browser, site.base, viewport, state);
      page = r.page;
      api = r.api;
      const asked = api.calls.filter((c) => c.path.startsWith("/api/admin/distributions") && !c.path.includes("options")).map((c) => c.path);
      check("old API (" + name + "): one list call, no groups", J(asked) === J(["/api/admin/distributions?page=0&size=1"]), J(asked));
      check("old API (" + name + "): pending note, old table, no filters or pager", !(await page.$eval("#gift-pending", (n) => n.hidden)) && /Server update pending/.test(await text(page, "#gift-pending")) &&
        await page.$eval("#gift-browse", (n) => n.hidden) && await page.$eval("#gift-pager", (n) => n.hidden) && !(await page.$eval("#gift-table", (n) => n.hidden)), await text(page, "#gift-count"));
      const all = giftRows(state.runs);
      const live = all.filter((g) => !g.ended).length;
      check("old API (" + name + "): every gift, ended folded", (await text(page, "#gift-count")) === all.length + " gifts" && (await page.$$("#gift-rows tr:not([hidden])")).length === live + 1, await text(page, "#gift-count"));
      if (name === "desktop") {
        const before = api.calls.length;
        await H.confirmClick(page, api, "#gift-rows tr:first-child button");
        const w = api.writes(before);
        check("old API: End now still works and reloads the plain list", w.length === 1 && /\/end$/.test(w[0].path) && gets(api, before, "/api/admin/distributions").includes("/api/admin/distributions"), J(api.calls.slice(before)));
      }
      check("old API (" + name + "): fits", (await wide(page)) <= 0, await wide(page));
      await shot(page, "fallback-" + name);
      check("no page errors (old API " + name + ")", !r.errors.length, r.errors.join(" | "));
      await r.context.close();
    }
  } finally {
    await browser.close();
    site.server.close();
  }
  if (failures.length) {
    console.log("admin gifts: " + failures.length + " failure(s), " + passed + " passed");
    failures.forEach((f) => console.log("  - " + f));
    console.log("FAIL");
    process.exit(1);
  }
  console.log("admin gifts: " + passed + " checks passed; screenshots in " + shots);
  console.log("OK");
})().catch((e) => { console.error(e); process.exit(1); });
