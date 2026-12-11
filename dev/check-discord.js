#!/usr/bin/env node
/* Checks the Discord button in the bar and the home page's Discord card (js/nav.js "Discord counts", css/styles.css
   "Discord button in the bar" and "the Discord card") in headless Chromium, with the API's
   GET /api/public/discord/counts faked:
   - api: the API answers both servers: the bar reads 155 ("Discord · 155" from 1760px), the card
     "Join 155 hunters on our Discord (45 online)" and "Part of Hunsterverse: 143k members on its main Discord.";
   - down: the API does not answer, Discord's public invite does: our numbers, no main-server line;
   - nothing: neither answers: the button and card without numbers, the link still there.
   At 320, 360, 390x844, 414, 768, 1161, 1280, 1366x800, 1599, 1600, 1700, 1759, 1760 and 1920 wide (the full bar
   signed out and in): the button shows in the bar (not in the
   folded Menu), nothing overlaps it, the bar keeps its height and the menus stay inside it, the logo stays 100px wide or more, the page does not
   scroll sideways. The numbers arrive late (the fake answers wait until the page is measured without them) without moving the card or the bar; a second
   page in the same tab asks nobody (sessionStorage). Needs Playwright with Chromium:

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-discord.js
     SHOTS=<folder> NODE_PATH=... node dev/check-discord.js   (also saves screenshots: 390x844 and 1366x800, each mode)

   Weekly growth (README "Discord counts"; the API's ours.joinedWeek and top-level hunters.newWeek), checked at 320 to
   1920 wide, each with its own fake answer:
   - week: both numbers: the bar's "+24 this week" shows from 1760px (narrower it stays in the button's name and title only),
     the card says "31 new hunters this week · +24 on Discord" and its title the 7 days;
   - only-discord / only-hunters: one number: the card says "+24 on Discord this week" or "31 new hunters this week";
   - no-fields (today's API), below floors (0 and 2), negative, null, stale (3 days old), not numbers: nothing shows, no
     "0", "undefined" or "NaN", and the card and bar are as without the numbers.

   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
const shots = process.env.SHOTS;
const INVITE = "https://discord.gg/NQrvRdRwU8";
const COUNTS = {
  checkedAt: "2026-12-09T15:30:00Z", stale: false,
  ours: { name: "Hunsterverse Z", invite: INVITE, members: 155, online: 45, updatedAt: "2026-12-09T15:30:00Z", stale: false },
  main: { name: "Hunsterverse", invite: null, members: 143464, online: 12681, updatedAt: "2026-12-09T15:30:00Z", stale: false },
};
const fresh = () => new Date(Date.now() - 20 * 60 * 1000).toISOString();
const old3 = () => new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
const withWeek = (joinedWeek, hunters, at) => {
  const body = JSON.parse(JSON.stringify(COUNTS));
  body.ours.updatedAt = at || fresh();
  if (joinedWeek !== undefined) body.ours.joinedWeek = joinedWeek;
  if (hunters !== undefined) body.hunters = hunters;
  return body;
};
const hun = (n, at) => ({ newWeek: n, newToday: 3, since: "2026-12-04T00:00:00Z", updatedAt: at || fresh() });
// each growth mode: the API's answer, what the bar's extra and the card's line must say ("" = nothing at all)
const GROWTH = {
  week: { body: () => withWeek(24, hun(31)), bar: "+24 this week", card: "31 new hunters this week · +24 on Discord" },
  "only-discord": { body: () => withWeek(24, null), bar: "+24 this week", card: "+24 on Discord this week" },
  "only-hunters": { body: () => withWeek(null, hun(31)), bar: "", card: "31 new hunters this week" },
  "floor-edge": { body: () => withWeek(1, hun(3)), bar: "+1 this week", card: "3 new hunters this week · +1 on Discord" },
  "no-fields": { body: () => COUNTS, bar: "", card: "" },
  "below-floors": { body: () => withWeek(0, hun(2)), bar: "", card: "" },
  negative: { body: () => withWeek(-3, hun(-5)), bar: "", card: "" },
  nulls: { body: () => withWeek(null, null), bar: "", card: "" },
  stale: { body: () => withWeek(24, hun(31, old3()), old3()), bar: "", card: "" },
  "stale-flag": { body: () => { const b = withWeek(24, hun(31)); b.ours.stale = true; return b; }, bar: "", card: "31 new hunters this week" },
  "not-numbers": { body: () => withWeek("24", { newWeek: "31", updatedAt: fresh() }), bar: "", card: "" },
  "no-time": { body: () => { const b = withWeek(24, { newWeek: 31 }); delete b.ours.updatedAt; return b; }, bar: "", card: "" },
};
const INVITE_ANSWER = { code: "NQrvRdRwU8", approximate_member_count: 155, approximate_presence_count: 45 };
const STATUS = { state: "online", online: true, players: 12, checkedAt: "2026-12-09T15:30:00Z", ports: [] };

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

/* A browser tab whose outside requests get the mode's fake answers; counts the Discord requests. */
// a saved sign-in that expires in an hour (only its payload is read by js/nav.js)
const fakeToken = "x." + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url") + ".x";

async function open(browser, base, mode, w, h, signedIn) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800 });
  if (signedIn) await context.addInitScript((token) => localStorage.setItem("hvmhfz.token", token), fakeToken);
  await context.addInitScript(() => localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() })));
  const asked = { api: 0, invite: 0 };
  // the answers wait until the check has measured the page without them (release())
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    const json = (body) => route.fulfill({ contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(body) });
    if (url.includes("/api/public/status")) return json(STATUS);
    if (url.includes("/api/public/discord/counts")) {
      asked.api++;
      await gate;
      if (GROWTH[mode]) return json(GROWTH[mode].body());
      return mode === "api" ? json(COUNTS) : route.abort();
    }
    if (url.startsWith("https://discord.com/api/v10/invites/NQrvRdRwU8")) {
      asked.invite++;
      await gate;
      return mode === "down" ? json(INVITE_ANSWER) : route.abort();
    }
    return route.abort();
  });
  return { context, asked, release };
}

function measure(page) {
  return page.evaluate(() => {
    // what a sighted visitor reads: text in elements that are drawn and wider than the 1px visually-hidden box
    const visible = (el, inner) => [...el.childNodes].map((n) => {
      if (n.nodeType === 3) return n.textContent;
      if (n.nodeType !== 1) return "";
      const st = getComputedStyle(n), r = n.getBoundingClientRect();
      if (st.display === "none" || st.visibility === "hidden" || r.width <= 1) return "";
      return visible(n, true);
    }).join("").replace(/\s+/g, " ").replace(inner ? /^$/ : /^\s+|\s+$/g, "");
    const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
    const link = document.querySelector(".site-nav .nav-discord");
    const card = document.querySelector("[data-discord-card]");
    const others = [".brand", ".nav-status", ".nav-toggle", ".site-nav nav"].map((s) => document.querySelector(s))
      .filter((el) => el && el.offsetParent && getComputedStyle(el).display !== "none");
    return {
      state: link && link.dataset.state,
      visible: !!(link && link.offsetParent),
      href: link && link.getAttribute("href"),
      text: link && visible(link),
      navOverflow: (() => { const nav = document.querySelector(".site-nav nav"); const wrap = document.querySelector(".site-nav .wrap");
        if (!nav.offsetParent || getComputedStyle(nav).position === "absolute") return 0;
        return Math.max(nav.scrollWidth - nav.clientWidth, nav.getBoundingClientRect().right - wrap.getBoundingClientRect().right); })(),
      label: link && link.textContent.replace(/\s+/g, " ").trim(),
      link: box(link),
      overlaps: others.filter((el) => {
        const a = el.getBoundingClientRect(), b = link.getBoundingClientRect();
        return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      }).map((el) => el.className || el.tagName),
      bar: box(document.querySelector(".site-nav")),
      logo: box(document.querySelector(".brand-logo")),
      sideways: document.documentElement.scrollWidth - innerWidth,
      card: box(card),
      cardTitle: card && visible(card.querySelector(".hero-discord-title")),
      cardSub: card && card.querySelector("[data-discord-sub]").textContent,
      week: link && link.querySelector(".nav-discord-week") && { hidden: link.querySelector(".nav-discord-week").hidden,
        text: link.querySelector(".nav-discord-week").textContent.trim(), shown: visible(link).includes("this week") },
      linkTitle: link && link.title,
      growth: card && card.querySelector("[data-discord-growth]") && { hidden: card.querySelector("[data-discord-growth]").hidden,
        text: visible(card.querySelector("[data-discord-growth]").parentNode) && card.querySelector("[data-discord-growth]").textContent,
        shown: !!card.querySelector("[data-discord-growth]").offsetParent, title: card.querySelector("[data-discord-growth]").title },
      cardBtn: card && card.querySelector("a").getAttribute("href"),
      pitch: box(document.querySelector(".hero-pitch")),
    };
  });
}

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  if (shots) fs.mkdirSync(shots, { recursive: true });

  const widths = [[320, 700], [360, 740], [390, 844], [414, 896], [768, 1024], [1161, 800], [1280, 800], [1366, 800], [1599, 900], [1600, 900], [1700, 900], [1759, 900], [1760, 900], [1920, 1000]];
  const cases = [];
  for (const mode of ["api", "down", "nothing"]) for (const [w, h] of widths) cases.push([mode, w, h, false]);
  // signed in, the account button reads "Account": the full bar's tightest case
  for (const [w, h] of widths) if (w > 1160) cases.push(["api", w, h, true]);
  {
    for (const [mode, w, h, signedIn] of cases) {
      const tag = `${mode} ${w}x${h}${signedIn ? " signed in" : ""}`;
      const { context, asked, release } = await open(browser, base, mode, w, h, signedIn);
      const page = await context.newPage();
      await page.goto(base + "/", { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(50);
      const before = await measure(page);
      release();
      await page.waitForFunction(() => document.querySelector(".nav-discord").dataset.state !== "loading", null, { timeout: 5000 });
      await page.waitForTimeout(100);
      const after = await measure(page);

      const wantNumber = mode !== "nothing";
      check(after.visible, `${tag}: the Discord button is not visible in the bar`);
      check(after.href === INVITE, `${tag}: the button goes to ${after.href}`);
      check(after.state === (wantNumber ? "ok" : "none"), `${tag}: state ${after.state}`);
      check(after.link.r <= w && after.link.l >= 0, `${tag}: the button is off the screen`);
      check(!after.overlaps.length, `${tag}: the button overlaps ${after.overlaps.join(", ")}`);
      check(after.sideways <= 0, `${tag}: the page scrolls ${after.sideways}px sideways`);
      check(after.bar.h <= (w <= 720 ? 57 : 65), `${tag}: the bar is ${Math.round(after.bar.h)}px tall`);
      check(after.logo.w >= 100, `${tag}: the logo is only ${Math.round(after.logo.w)}px wide`);
      check(/Discord/.test(after.label), `${tag}: the button's name "${after.label}" does not say Discord`);
      if (w < 360) check(after.text === "", `${tag}: the button shows "${after.text}"`);
      check(after.navOverflow <= 1, `${tag}: the menus run ${Math.round(after.navOverflow)}px past the bar`);
      if (wantNumber) check(/155 members/.test(after.label), `${tag}: the button's name "${after.label}" does not say "155 members"`);
      if (wantNumber && w >= 1760) check(after.text.replace(/\s/g, "") === "Discord·155", `${tag}: the button reads "${after.text}"`);
      if (wantNumber && w >= 360 && w < 1760) check(after.text === "155", `${tag}: the button reads "${after.text}"`);
      if (!wantNumber) check(after.text === (w >= 1760 ? "Discord" : ""), `${tag}: the button reads "${after.text}"`);
      // nothing moves when the numbers arrive (a 3-digit count fills the kept place)
      if (wantNumber) {
        check(Math.abs(before.link.w - after.link.w) < 1 && Math.abs(before.link.l - after.link.l) < 1,
          `${tag}: the button moved or changed width when the number came (${Math.round(before.link.l)}+${Math.round(before.link.w)} -> ${Math.round(after.link.l)}+${Math.round(after.link.w)})`);
      }
      check(before.state === "loading", `${tag}: the numbers were there before the answer (${before.state})`);
      check(Math.abs(before.card.h - after.card.h) < 1 && Math.abs(before.pitch.t - after.pitch.t) < 1,
        `${tag}: the home card changed height or the list under it moved (${before.card.h} -> ${after.card.h}, ${before.pitch.t} -> ${after.pitch.t})`);
      check(after.cardBtn === INVITE, `${tag}: the card's button goes to ${after.cardBtn}`);
      if (mode === "api") {
        check(after.cardTitle === "Join 155 hunters on our Discord (45 online)", `${tag}: card title "${after.cardTitle}"`);
        check(after.cardSub === "Part of Hunsterverse: 143k members on its main Discord.", `${tag}: card line "${after.cardSub}"`);
        check(asked.invite === 0, `${tag}: asked Discord although the API answered`);
      } else if (mode === "down") {
        check(after.cardTitle === "Join 155 hunters on our Discord (45 online)", `${tag}: card title "${after.cardTitle}"`);
        check(!/Part of Hunsterverse/.test(after.cardSub), `${tag}: the main-server line shows without the API`);
      } else {
        check(after.cardTitle === "Join the hunters on our Discord", `${tag}: card title "${after.cardTitle}"`);
      }
      if (shots && !signedIn && (w === 390 || w === 1366)) {
        await page.screenshot({ path: `${shots}/home-${mode}-${w}x${h}.png` });
        if (w === 390) await page.screenshot({ path: `${shots}/home-${mode}-${w}x${h}-full.png`, fullPage: true });
      }

      // another page in the same tab: from sessionStorage, nobody asked again, the number there at once
      if (!signedIn && (w === 390 || w === 1366)) {
        const n = asked.api + asked.invite;
        await page.goto(base + "/worlds.html", { waitUntil: "domcontentloaded" });
        await page.waitForTimeout(150);
        const next = await measure(page);
        check(asked.api + asked.invite === n, `${tag}: the next page asked again (${asked.api + asked.invite - n} requests)`);
        check(next.state === after.state, `${tag}: the next page's button is ${next.state}`);
        if (shots && mode === "api") await page.screenshot({ path: `${shots}/worlds-${mode}-${w}x${h}.png` });
      }
      await context.close();
    }
  }

  // weekly growth: the bar's extra and the card's line
  for (const mode of Object.keys(GROWTH)) {
    const want = GROWTH[mode];
    for (const [w, h] of [[320, 700], [390, 844], [768, 1024], [1366, 800], [1759, 900], [1760, 900], [1920, 1000]]) {
      for (const signedIn of w >= 1759 ? [false, true] : [false]) {
        const tag = `${mode} ${w}x${h}${signedIn ? " signed in" : ""}`;
        const { context, release } = await open(browser, base, mode, w, h, signedIn);
        const page = await context.newPage();
        await page.goto(base + "/", { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(50);
        const before = await measure(page);
        release();
        await page.waitForFunction(() => document.querySelector(".nav-discord").dataset.state !== "loading", null, { timeout: 5000 });
        await page.waitForTimeout(100);
        const a = await measure(page);
        const all = JSON.stringify(a);
        check(!/undefined|NaN|null/.test(a.week.text + a.growth.text + a.linkTitle + a.cardTitle), `${tag}: undefined, NaN or null in the text`);
        check(a.week.hidden === !want.bar, `${tag}: the bar's extra is ${a.week.hidden ? "hidden" : "there"}`);
        check(a.growth.hidden === !want.card && a.growth.shown === !!want.card, `${tag}: the card's line is ${a.growth.shown ? "there" : "hidden"}`);
        if (want.bar) check(a.week.text === want.bar, `${tag}: the bar's extra reads "${a.week.text}"`);
        if (want.card) check(a.growth.text === want.card, `${tag}: the card's line reads "${a.growth.text}"`);
        check(a.week.shown === (!!want.bar && w >= 1760), `${tag}: the extra is ${a.week.shown ? "drawn" : "not drawn"} in the bar`);
        if (want.bar) {
          check(/ joined our Discord in the last 7 days/.test(a.linkTitle), `${tag}: the button's title "${a.linkTitle}"`);
          check(/\+\d+ this week/.test(a.label), `${tag}: the button's name "${a.label}" lacks the weekly gain`);
        } else {
          check(!/joined|this week/.test(a.linkTitle + a.label), `${tag}: the button mentions growth without a number ("${a.label}")`);
        }
        // without the numbers the bar and card are as before; with them nothing breaks
        check(a.visible && a.state === "ok", `${tag}: the Discord button is not shown with its number`);
        check(!a.overlaps.length, `${tag}: the button overlaps ${a.overlaps.join(", ")}`);
        check(a.sideways <= 0, `${tag}: the page scrolls ${a.sideways}px sideways`);
        check(a.link.r <= w && a.link.l >= 0, `${tag}: the button is off the screen`);
        check(a.bar.h <= (w <= 720 ? 57 : 65), `${tag}: the bar is ${Math.round(a.bar.h)}px tall`);
        check(a.logo.w >= 100, `${tag}: the logo is only ${Math.round(a.logo.w)}px wide`);
        check(a.navOverflow <= 1, `${tag}: the menus run ${Math.round(a.navOverflow)}px past the bar`);
        check(a.cardTitle === "Join 155 hunters on our Discord (45 online)", `${tag}: card title "${a.cardTitle}"`);
        if (!want.bar && w >= 360) check(a.text.replace(/\s/g, "") === (w >= 1760 ? "Discord·155" : "155"), `${tag}: the button reads "${a.text}"`);
        if (!want.card) check(Math.abs(before.card.h - a.card.h) < 1 && Math.abs(before.pitch.t - a.pitch.t) < 1, `${tag}: the card moved with no numbers`);
        if (!want.bar && w < 1760) check(Math.abs(before.link.w - a.link.w) < 1, `${tag}: the button changed width`);
        if (shots && !signedIn && (w === 390 || w === 1366 || w === 1920) && ["week", "only-hunters", "no-fields"].includes(mode)) {
          await page.screenshot({ path: `${shots}/growth-${mode}-${w}x${h}.png` });
          if (w === 390) await page.screenshot({ path: `${shots}/growth-${mode}-${w}x${h}-full.png`, fullPage: true });
          if (w === 390 && mode === "week") await page.evaluate(() => scrollTo(0, 0));
        }
        await context.close();
      }
    }
  }

  // the rounding the card uses
  {
    const { context, release } = await open(browser, base, "nothing", 1366, 800);
    release();
    const page = await context.newPage();
    await page.goto(base + "/", { waitUntil: "load" });
    const r = await page.evaluate(() => [155, 12681, 99999, 143464, 1250000].map(HvDiscord.round));
    check(JSON.stringify(r) === JSON.stringify(["155", "12,681", "99,999", "143k", "1.2M"]), `rounding: ${r.join(" ")}`);
    await context.close();
  }

  await browser.close();
  server.close();
}

main().then(() => {
  if (problems.length) { console.log(problems.join("\n")); console.log(problems.length + " problem(s)"); process.exit(1); }
  console.log("Discord button and card OK");
}, (err) => { console.error(err); server.close(); process.exit(1); });
