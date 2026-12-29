#!/usr/bin/env node
/* Checks the "Your gifts" card on the account page (js/account-login-gifts.js) in headless Chromium at 1280 and 390 px,
   against the fake API of dev/login-gifts-fake.js (every case of the API README's "Login gifts"), at 31 Dec 2026, 12:00 UTC,
   for a visitor in Berlin:

   - weekly 4 and welcome 7 stamps, the given ones with a check mark and the others with their number, "2 of 4" for a
     screen reader; the next gift's items with icons, amounts and links to their pages (zenny without one);
   - when it comes, in the visitor's own time and in UTC after the footer's switch; ready; a full card in its own week,
     in a later week and ready; the welcome card's end; the note on the rank, only for weekly gifts;
   - 0, 1 and 3 seasons, given or not; each part switched off, both off;
   - 404, 503 and no network: nothing on the page and the layout as without the panel; 500 and 401 say so, Try again;
   - an API that answers before the page's last scripts are in;
   - an account without a character: the card under the character cards; an admin's look at another account: no card;
     another character of the same account: asked again, not cleared;
   - the API's text is never read as HTML; nothing says a gift was picked up; no sideways scroll, no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-gifts-card.js
     SHOTS=<folder> ... also saves pictures there.   Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const path = require("path");
const { chromium } = require("playwright");
const { create, CASES, NOW, serve } = require("./login-gifts-fake.js");

const J = JSON.stringify;
const failures = [];
const TOMORROW = "Thu 31 Dec, 16:00 CET", MONDAY = "Mon 4 Jan 2027, 01:00 CET";
const LINK = "All gifts, and where Claim Items is";
const RANK = "Shown for Aria, the hunter you played last. Gifts fit the rank of whoever logs in, so another hunter may get something else.";
const WAITS = " No rush, it waits for you.";
let browser, site;

async function open(name, width, options, search) {
  const fake = create(name, options);
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, locale: "en-US", timezoneId: "Europe/Berlin" });
  await context.clock.setFixedTime(new Date(NOW));
  await fake.route(context);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (options && options.slowScript) await page.route("**/js/" + options.slowScript + "*", async (route) => { await new Promise((r) => setTimeout(r, 1500)); route.fallback(); });
  await page.goto(site.base + "/account.html" + (search || "") + "#characters", { waitUntil: "domcontentloaded" });
  if (options && options.characters) await page.waitForSelector("#characters-body .empty-state");
  else await page.waitForSelector("#char-overview-top:not([hidden]) #bounties-panel:not([hidden]) .bounty");
  for (let i = 0; i < 100 && !fake.gets && !(options && options.other); i++) await page.waitForTimeout(50);
  if (CASES[name][0] === 200 && !(options && options.other)) await page.waitForSelector("#login-gifts-panel:not([hidden])");
  await page.waitForTimeout(150);
  return { fake, page, errors, close: () => context.close() };
}

// the same page with another answer: the character is opened again, as a visitor's click on it does
async function change(s, name) {
  s.fake.name = name;
  await Promise.all([s.page.waitForResponse((r) => r.url().endsWith("/api/account/login-gifts")),
    s.page.evaluate(() => { window.HvCharDetails.open("10"); })]);
  await s.page.waitForSelector("#char-overview-top:not([hidden]) #bounties-panel:not([hidden]) .bounty");
  await s.page.waitForTimeout(100);
}

// what the card says, line by line
const read = (page) => page.evaluate(() => {
  const p = document.getElementById("login-gifts-panel");
  const words = (n) => n.textContent.replace(/\s+/g, " ").trim();
  const all = (sel, root) => Array.from((root || p).querySelectorAll(sel)).map(words);
  const row = p.querySelector(".lg-stamps");
  return {
    shown: p.offsetParent !== null, text: words(p), html: p.innerHTML, heads: all("h2, h3, h4"),
    stamps: row && { label: row.getAttribute("aria-label"), role: row.getAttribute("role"), words: all(".lg-stamp"),
      checks: Array.from(row.children).map((n) => getComputedStyle(n, "::after").content !== "none"),
      wide: row.lastChild.getBoundingClientRect().right <= row.parentNode.getBoundingClientRect().right },
    count: all(".lg-count")[0], full: all(".lg-full")[0],
    items: all(".lg-card .lg-items li"), links: Array.from(p.querySelectorAll(".lg-card .lg-items a")).map((a) => a.getAttribute("href")),
    icons: Array.from(p.querySelectorAll(".lg-items a img")).map((i) => i.getAttribute("src")), linked: p.querySelectorAll(".lg-items a").length,
    when: all(".lg-card .lg-when")[0], note: all(".lg-note")[0],
    seasons: Array.from(p.querySelectorAll(".lg-season")).map((s) => [words(s.querySelector("h4")), words(s.querySelector(".lg-until")), all("li", s).join(", "), words(s.querySelector(".lg-when"))]),
    foot: Array.from(p.querySelectorAll(".lg-foot a")).map((a) => [a.textContent, a.getAttribute("href")]),
    alert: all(".form-alert")[0], sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
});

// [card title, count, next's title, items, when, note, full]
const NO = undefined;
const CARDS = {
  weekly: ["Weekly gifts", "2 of 4", "Next: gift 3 of 4", ["1 Basic Sigil Mat"], "It's ready when you log in after " + TOMORROW + "." + WAITS, RANK, NO],
  weeklyReady: ["Weekly gifts", "2 of 4", "Next: gift 3 of 4", ["10,000 zenny"], "It's ready the next time you log in." + WAITS, RANK, NO],
  weeklyNone: ["Weekly gifts", "0 of 4", "Next: gift 1 of 4", ["1 Basic Sigil Mat", "1 Max Potion"], "It's ready the next time you log in." + WAITS, RANK, NO],
  fullSameWeek: ["Weekly gifts", "4 of 4", "First gift on your new card", ["1 Basic Sigil Mat", "1 Max Potion"], "Your new card starts when you log in after " + MONDAY + ".", RANK, "Your card is full. Nice work!"],
  fullLaterWeek: ["Weekly gifts", "4 of 4", "First gift on your new card", ["1 Basic Sigil Mat", "1 Max Potion"], "Your new card starts when you log in after " + TOMORROW + ".", RANK, "Your card is full. Nice work!"],
  fullReady: ["Weekly gifts", "4 of 4", "First gift on your new card", ["1 Basic Sigil Mat", "1 Max Potion"], "Your new card starts the next time you log in.", RANK, "Your card is full. Nice work!"],
  welcomeNone: ["Welcome gifts", "0 of 7", "Next: gift 1 of 7", ["5 Max Potion", "2 Ancient Potion", "10,000 zenny"], "It's ready the next time you log in." + WAITS, NO, NO],
  welcome: ["Welcome gifts", "3 of 7", "Next: gift 4 of 7", ["3 Quick Max Potion", "3 Large Lucky Charm"], "It's ready when you log in after " + TOMORROW + "." + WAITS, NO, NO],
  welcomeFull: ["Welcome gifts", "7 of 7", "First gift on your new card", ["2 Max Potion"], "Your new card starts when you log in after " + TOMORROW + ".", RANK.replace("Aria", "Bexo"), "Your welcome card is full. Nice work! Weekly cards come next."]
};
const SEASONS = {
  winter: ["Winter gift", "Season until 1 Mar 2027, 04:00 CET", "10 Cuff Base・Sprout, 10 Cuff Base・Red", "It's yours. Pick it up at Claim Items if you haven't yet."],
  christmas: ["Christmas gift", "Season until 1 Jan 2027, 04:00 CET", "15 Christmas Card, 10 Old Frost Branch", "It's yours. Pick it up at Claim Items if you haven't yet."],
  newyear: ["New Year gift", "Season until 16 Jan 2027, 04:00 CET", "10 New Years Gift \"Ram\", 10 New Years Gift \"Monkey\"", "Log in once to get it."]
};

async function at(width) {
  const check = (label, ok, detail) => { if (!ok) failures.push(width + " px, " + label + (detail === undefined ? "" : ": " + detail)); };
  const shot = async (s, name, sel) => { 
    if (!process.env.SHOTS) return;
    const size = s.page.viewportSize();
    await s.page.setViewportSize({ width, height: 3000 });    // all of it below the sticky bars
    await s.page.locator(sel).screenshot({ path: path.join(process.env.SHOTS, name + "-" + width + ".png") });
    await s.page.setViewportSize(size);
  };
  // every page: fits, says nothing it can't know, no errors
  const sane = (name, v, s) => {
    check(name + ": no sideways scroll", v.sideways <= 0, v.sideways);
    check(name + ": never says a gift was claimed", !/\bclaimed\b|picked up/i.test(v.text), v.text);
    check(name + ": no page errors", !s.errors.length, s.errors.join("; "));
  };

  const s = await open("weekly", width);
  for (const [name, want] of Object.entries(CARDS)) {
    if (name !== "weekly") await change(s, name);
    const v = await read(s.page);
    const [given, of] = want[1].split(" of ").map(Number);
    check(name + ": the card", v.shown && J([v.heads[0], v.heads[1], v.count, v.heads[2], v.items, v.when, v.note, v.full]) === J(["Your gifts", want[0], want[1], want[2], want[3], want[4], want[5], want[6]]), J(v));
    check(name + ": stamps", v.stamps && v.stamps.role === "img" && v.stamps.label === want[1] && v.stamps.wide
      && J(v.stamps.checks) === J(Array.from({ length: of }, (_, i) => i < given))
      && J(v.stamps.words) === J(Array.from({ length: of }, (_, i) => (i < given ? "" : String(i + 1)))), J(v.stamps));
    const ids = CASES[name][1].card.next.items.filter((i) => i.type === 7).map((i) => "/item.html?id=" + i.id);
    check(name + ": items link to their pages, zenny does not", J(v.links) === J(ids), J(v.links));
    check(name + ": the guide's link", J(v.foot) === J([[LINK, "/login-gifts.html"]]), J(v.foot));
    check(name + ": no seasons, no heading for them", !v.seasons.length && v.heads.length === 3, J(v.heads));
    sane(name, v, s);
    if (name === "weekly") {
      check("signed in as the visitor", /^Bearer ./.test(s.fake.auth || ""), s.fake.auth);
      await shot(s, "weekly", "#char-overview-top");
      await s.page.selectOption("#hv-times", "utc");
      const utc = await read(s.page);
      check("the footer's switch to UTC", utc.when.includes("Thu 31 Dec, 15:00 UTC"), utc.when);
      // another character of the account: asked again; a failing answer then says so
      if (await s.page.$eval("#char-switch", (n) => n.offsetParent !== null && n.getAttribute("aria-expanded") === "false")) await s.page.click("#char-switch");
      s.fake.name = "broken";
      await s.page.click('[data-details-id="11"]');
      await s.page.waitForSelector("#login-gifts-body .form-alert");
      check("another character: asked again, 500 says so", s.fake.gets === 2 && (await read(s.page)).alert === "Could not load your gifts right now.", s.fake.gets);
      s.fake.name = "weeklyReady";
      await s.page.click("#login-gifts-body button");
      await s.page.waitForSelector("#login-gifts-body .lg-card");
      check("Try again", (await read(s.page)).items[0] === "10,000 zenny" && !(await read(s.page)).alert);
      await s.page.selectOption("#hv-times", "local");
    }
    if (name === "welcome") await shot(s, "welcome", "#char-overview-top");
  }

  for (const [name, seasons, heading, hasCard] of [["seasons1", [SEASONS.newyear], "Seasonal gift", true],
    ["seasons3", [SEASONS.winter, SEASONS.christmas, SEASONS.newyear], "Seasonal gifts", true], ["cardOff", [SEASONS.winter], "Seasonal gift", false]]) {
    await change(s, name);
    const v = await read(s.page);
    check(name, J(v.seasons) === J(seasons) && v.heads.includes(heading) && !!v.stamps === hasCard, J([v.seasons, v.heads]));
    await s.page.locator("#login-gifts-panel").scrollIntoViewIfNeeded();
    await s.page.waitForFunction(() => Array.from(document.querySelectorAll(".lg-items a img")).every((i) => /\/icons\/1x\/item-/.test(i.getAttribute("src")))).catch(() => {});
    const icons = (await read(s.page)).icons;
    check(name + ": every item has its own icon", icons.length === v.linked && icons.every((i) => /\/icons\/1x\/item-/.test(i)), J(icons));
    sane(name, v, s);
    if (name === "seasons3") {
      await shot(s, "full-seasons", "#char-overview-top");
      if (width < 600) await shot(s, "phone", "#login-gifts-panel");
    }
  }

  {
    await change(s, "seasonsOff");
    const v = await read(s.page);
    check("seasonsOff: the card alone", !!v.stamps && !v.seasons.length && !/season/i.test(v.text), v.text);
  }

  // nothing to show: the page is as it was before the card existed
  const layout = (page) => page.evaluate(() => {
    const box = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); };
    return { next: box("next-step-panel"), bounties: box("bounties-panel"), details: box("details-body") };
  });
  const nothing = async (t, name, without) => {
    const v = await read(t.page), now = J(await layout(t.page));
    check(name + ": nothing at all, no gap", !v.shown && !v.alert && now === without, now + " / " + without);
    check(name + ": no page errors", !t.errors.length, t.errors.join("; "));
  };
  for (const noNextStep of [false, true]) {
    const t = await open("notFound", width, { noNextStep });
    const now = await layout(t.page);
    await t.page.evaluate(() => { window.giftsPanel = document.getElementById("login-gifts-panel"); window.giftsPlace = window.giftsPanel.nextSibling; window.giftsBox = window.giftsPanel.parentNode; window.giftsPanel.remove(); });
    const without = J(await layout(t.page));
    await t.page.evaluate(() => window.giftsBox.insertBefore(window.giftsPanel, window.giftsPlace));
    await nothing(t, "notFound" + (noNextStep ? " without a next step" : ""), without);
    if (noNextStep && width > 600) check("no empty column beside the bounties", now.bounties[2] > 900, J(now));
    if (!noNextStep) {
      for (const name of ["unavailable", "bothOff", "cardOffNoSeason"]) {
        await change(t, "weekly");      // a card that was there goes away again
        await change(t, name);
        await nothing(t, name, without);
      }
      const off = await open("offline", width);
      await nothing(off, "offline", without);
      await off.close();
    }
    await t.close();
  }

  {
    const t = await open("weekly", width, { slowScript: "account-login-gifts.js" });
    check("an API quicker than the page's last scripts: the card still shows", (await read(t.page)).shown);
    await t.close();
  }

  {
    await change(s, "signedOut");
    const v = await read(s.page);
    check("401 says to sign in again", v.alert === "Your sign-in ran out. Sign in again to see your gifts." && !v.stamps, v.alert);
  }

  {
    await change(s, "markup");
    const v = await read(s.page);
    check("the API's text stays text", v.items[0] === "1 <img src=x onerror=alert(1)>" && v.note.startsWith("Shown for <b>Aria</b>,")
      && v.seasons[0][0] === "<i>New Year</i>" && !/<i>|<b>|<img src="?x/.test(v.html), v.html);
    sane("markup", v, s);
  }
  await s.close();

  for (const name of ["noCharacter", "noCharacterWeekly"]) {
    const s = await open(name, width, { characters: [] });
    const v = await read(s.page);
    check(name + ": the card shows under the character cards", v.shown && v.stamps
      && await s.page.$eval("#char-picker", (n) => n.nextElementSibling.id === "login-gifts-panel"), J(v.heads));
    check(name + ": no hunter's name", v.note === (name === "noCharacter" ? undefined : "Gifts fit the rank of the hunter you log in with, so yours may be different.") && !/null|undefined/.test(v.text), v.text);
    sane(name, v, s);
    await s.close();
  }

  {
    const s = await open("weekly", width, { admin: true, other: true }, "?char=99");
    const v = await read(s.page);
    check("an admin's look at another account's character: not the admin's own card", !v.shown && s.fake.gets === 0, s.fake.gets);
    await s.close();
  }
}

(async () => {
  site = await serve();
  browser = await chromium.launch();
  try { await Promise.all([1280, 390].map(at)); } finally { await browser.close(); site.close(); }
  if (failures.length) { console.log(failures.length + " differences:\n" + failures.map((f) => "  " + f).join("\n")); process.exit(1); }
  console.log("gifts card OK: " + Object.keys(CASES).length + " answers at 1280 and 390 px");
})().catch((e) => { console.error(e); process.exit(1); });
