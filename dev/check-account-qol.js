#!/usr/bin/env node
/* Checks the "Game options" card on the account page (js/account-qol.js) in headless Chromium against a fake API
   (dev/account-qol-fake.js, the shape of GET/PUT /api/account/qol). Every part has pages and an account of its own; three
   parts run at a time, in one browser:

     NODE_PATH=/root/work/pw-tools/node_modules nice node dev/check-account-qol.js            all parts
     NODE_PATH=/root/work/pw-tools/node_modules nice node dev/check-account-qol.js keys ps3   only these
     ... --list                                                                              their names

   groups     the nine groups of the in-game panel in its order, with the word for what is on; the intro lines; one open at a
              time, remembered; real tabs (roles, arrows, Home, End); the lists at 1280 and 375 px; an unknown option goes
              under More; the made-up option proves the list comes from the API
   oldLinks   every old link, on a fresh page
   links      one link per group, on a fresh page
   landing    where the links to the viewer and the keys land; the links between a switch and its key
   switches   name, short line, the API's text, patch and hidden-information note behind "?"; PUT of only the toggled id; the
              result at the option and for screen readers; reload; a refused save goes back; focus stays; two quick saves go
              one after the other
   numbers    the options under Damage numbers and the sharpness row
   meter      the options under Damage meter
   viewer     the options under Iframe viewer: always all six keys
   keys       the key pickers, Save keys, its refusals, an unsaved choice kept while another option is saved; Retire on death
              and its carts save at once with the stored keys
   chat       Chat bubbles, the guide window
   controls   Controller buttons, View + Start, the rebind rows, the panel's key, crash and usage data
   pre        "Being tested: pre-release only" on Stable, on a slot, and once stable has the options
   older      answers of older APIs: what is not sent is not shown, a group without anything names what the game has
   text       Game text, Wider menus and Preview crafts in yellow, for PC players too; the per-PC note
   ps3        the marks, with each part of the answer; the filter; every PS3 option with all its choices
   ps3Skip    the PS3's skip button and the texts around it
   ps3Buttons Select, L3 and R3 for a PS3 player: no "key" in the body, the PC's keys stay; the per-PC notes
   ps3Today   a PS3 player on the API from before the PS3 update of parts 495 and 503: nothing new, the texts of then
   guideShow  the guide window's Show: under Being tested while stable has no v1.53, greyed out on Stable, working on a slot;
              under Guide size once stable has it; no row without the field; 1280 and 375 px
   ps3Window  the PS3's bounty window look, only while the API sends it; 1280 and 375 px
   phone      375 px: nothing passes the screen in any group, controls are 44 px high

   Every part also fails on a page error. Exit code 0 = every case as expected, 1 = a difference. */
"use strict";

const { chromium } = require("playwright");
const { create, serve, PS3, PS3_WINDOW, PS3_TODAY, SHARPNESS, CONTROLLER, LOCKED, FEATURES } = require("./account-qol-fake.js");

const J = JSON.stringify;
const GROUPS = ["combat", "meter", "chat", "guide", "quest", "keys", "controls", "look", "data"];
const PANEL = "#game-options-";
const EVENT_RULE = "Turned off by itself in Speedrun Cup and VS Bracket quests. A cup time or VS result made while a viewer was showing does not count.";
const PER_PC = "each PC keeps its own choice";
const description = (id) => FEATURES.find((f) => f[1] === id)[3];

const failures = [];
let browser, site;

// One part's tools: pages on one fake account.
function tools(part, context, fake) {
  const t = { fake, s: fake.s, puts: fake.puts, errors: [] };
  t.check = (label, ok, detail) => { if (!ok) failures.push(part + ": " + label + (detail === undefined ? "" : ": " + detail)); };
  t.goto = async (hash, width) => {
    if (t.page) await t.page.close();
    const page = t.page = await context.newPage();
    page.setDefaultTimeout(5000);
    if (width) await page.setViewportSize({ width, height: 812 });
    page.on("pageerror", (e) => t.errors.push(e.message));
    await page.goto(site.base + "/account.html" + (hash === undefined ? "#game-options" : hash), { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector("#qol-groups:not([hidden])", { state: "attached" });
  };
  t.group = (name) => t.page.click("#qol-tab-" + name);
  t.current = () => t.page.$$eval(".qol-tab[aria-selected=true]", (n) => n.map((x) => x.id.replace("qol-tab-", "")).join());
  t.words = () => t.page.$$eval(".qol-tab", (n) => Object.fromEntries(n.filter((x) => !x.hidden).map((x) => [x.id.replace("qol-tab-", ""), x.querySelector(".qol-tab-on").textContent])));
  t.text = (sel) => t.page.$eval(sel, (n) => n.textContent.replace(/\s+/g, " ").trim()).catch(() => null);
  t.has = async (sel) => !!(await t.page.$(sel));
  t.shown = (sel) => t.page.isVisible(sel);
  t.options = (id) => t.page.$$eval("#" + id + " option", (n) => n.map((o) => [o.value, o.textContent]));
  t.value = (id) => t.page.$eval("#" + id, (n) => (n.type === "checkbox" ? n.checked : n.value));
  t.result = (id) => t.text('.qol-status[data-for="' + id + '"]');
  // ids of the controls in a box, in order
  t.controls = (sel) => t.page.$$eval(sel + " input, " + sel + " select", (n) => n.map((x) => x.id));
  t.idle = () => t.page.waitForFunction(() => document.getElementById("qol-note").textContent !== "Saving.");
  // change a control as a player does and wait for the answer; gives the PUTs it made
  t.set = async (id, value) => {
    const n = fake.puts.length;
    if (value === undefined) await t.page.click("#" + id);
    else await t.page.selectOption("#" + id, String(value));
    await t.idle();
    return fake.puts.slice(n);
  };
  // the change sends exactly this PUT, is stored, drawn again and said at the option
  t.saves = async (id, value, where, body, said) => {
    const before = value === undefined ? await t.value(id) : null;
    const sent = await t.set(id, value);
    t.check(id + " " + (value === undefined ? "" : value) + " sends only " + where + " " + J(body), J(sent) === J([[where, body]]), J(sent));
    const now = await t.value(id).catch(() => "gone");
    t.check(id + " is drawn again from the answer", now === (value === undefined ? !before : String(value)), now);
    t.check(id + ": saved, at the option", /^Saved, from your next login/.test(await t.result(id)), await t.result(id));
    if (said) t.check(id + ": saved, for a screen reader", (await t.text("#qol-note")) === said, await t.text("#qol-note"));
  };
  // a refused save: the API's message at the option, the control back
  t.refused = async (id, value, where, answer, message) => {
    const before = await t.value(id);
    fake.refuse[where] = answer;
    await t.set(id, value);
    delete fake.refuse[where];
    t.check(id + ": a refused save goes back", (await t.value(id)) === before && (await t.page.isEnabled("#" + id)), await t.value(id));
    t.check(id + ": and says why at the option", (await t.result(id)) === message && (await t.text("#qol-note")) === message
      && await t.page.$eval('.qol-status[data-for="' + id + '"]', (n) => n.classList.contains("is-bad")), await t.result(id));
  };
  t.enabled = (sel) => t.page.$$eval(sel, (n) => n.map((x) => !x.disabled));
  return t;
}

const SAVED = (name) => name + " options saved. They take effect from your next login to the game.";
const PARTS = {};

PARTS.groups = [{ on: ["damageNumbers", "trueRaw"], unknown: true }, async (t) => {
  await t.goto();
  const { check } = t;
  const page = t.page;
  check("heading", (await t.text("#qol-panel h2")) === "Game options");
  check("the first line: also in the game, with the guide", (await t.text("#qol-ingame")) === "You can also change these in game: Ctrl+F10, or hold View + Start on a controller. The groups have the same names there. How each option works"
    && await page.$eval("#qol-ingame", (n) => n === document.querySelector("#qol-panel .panel-head").nextElementSibling && n.querySelector("a").getAttribute("href") === "/guide-game-options.html"));
  check("next-login note", (await t.text("#qol-panel")).includes("Changes take effect at your next login to the game."));
  const names = await page.$$eval(".qol-tab", (n) => n.filter((x) => x.offsetParent).map((x) => x.querySelector(".qol-tab-name").textContent));
  check("the in-game panel's groups in its order", J(names) === J(["Combat", "Meter", "Chat", "Guide & Bounties", "Quest tools", "Keys", "Controls", "Look", "Data", "More"]), J(names));
  check("the word for what is on", J(await t.words()) === J({ combat: "1 on", meter: "Off", chat: "On", guide: "Auto", quest: "Off", keys: "1 set", controls: "PlayStation", look: "2 on", data: "On", more: "Off" }), J(await t.words()));
  const where = {};
  for (const g of GROUPS.concat("more")) where[g] = await page.$$eval(PANEL + g + " .qol-body > .qol-item, " + PANEL + g + " #qol-viewer > .qol-item, " + PANEL + g + " .qol-keys > .qol-item", (n) => n.map((x) => x.id.replace("qol-row-", "")));
  check("every option in its group", J(where) === J({ combat: ["damageNumbers", "iframeViewer", "sharpnessHitsLeft"], meter: ["damageMeter"], chat: ["qol-cb-on"], guide: ["qol-guide-mode"],
    quest: ["quickRetire", "skipCompleteWait", "quickTalk", "boxSwap"],
    keys: ["qol-key-open-the-panel", "qol-key-retire-key", "qol-key-skip-wait-key"].concat([1, 2, 3, 4, 5].map((i) => "qol-key-remote-talk-key-" + i)),
    controls: ["qol-controller", "qol-panel-combo"], look: ["trueRaw", "trueElement", "qol-text-preset", "qol-text-widerMenus", "qol-text-previewYellow"], data: ["qol-telemetry"], more: ["monsterBar"] }), J(where));
  check("an unknown option shows the API's first sentence", (await t.text("#qol-row-monsterBar .qol-desc")) === "Shows the monster's remaining health.");
  check("what only the game has, with the guide", (await t.text(PANEL + "quest .qol-in-game")) === "Only in the game (Ctrl+F10): Free camera and its keys. Guide"
    && (await page.getAttribute(PANEL + "quest .qol-in-game a", "href")) === "/guide-game-options.html#free-camera" && !(await t.has(PANEL + "chat .qol-in-game")));
  check("no PlayStation 3 part without the API's", !(await t.shown("#qol-ps3")) && !(await t.has("#qol-groups .qol-mark")));

  const open = () => page.$$eval(".qol-group", (n) => n.filter((x) => x.offsetParent).map((x) => x.id.replace("game-options-", "")).join());
  check("starts on Combat, one group open", (await t.current()) === "combat" && (await open()) === "combat");
  for (const g of GROUPS) {
    await t.group(g);
    if ((await t.current()) !== g || (await open()) !== g || (await page.evaluate(() => location.hash)) !== "#game-options-" + g) check(g + " opens alone, with its link", false, (await open()) + " " + page.url());
  }
  await page.goBack();
  await page.waitForTimeout(100);
  check("Back goes to the group before", (await open()) === "look", await open());
  const roles = await page.evaluate(() => { const l = document.querySelector(".qol-tabs"); const tabs = [...l.querySelectorAll("[role=tab]")];
    return l.getAttribute("role") === "tablist" && l.getAttribute("aria-orientation") === "vertical" && tabs.every((x) => { const p = document.getElementById(x.getAttribute("aria-controls")); return p.getAttribute("role") === "tabpanel" && p.getAttribute("aria-labelledby") === x.id; })
      && tabs.filter((x) => x.tabIndex === 0).length === 1; });
  check("real tabs", roles);
  await page.focus("#qol-tab-look");
  const press = async (key) => { await page.keyboard.press(key); return (await open()) + " " + await page.evaluate(() => document.activeElement.id.replace("qol-tab-", "")); };
  check("keyboard", J([await press("ArrowDown"), await press("ArrowDown"), await press("ArrowDown"), await press("End"), await press("Home"), await press("ArrowDown"), await press("ArrowUp")])
    === J(["data data", "more more", "combat combat", "more more", "combat combat", "meter meter", "combat combat"]));
  const ring = await page.$eval("#qol-tab-combat", (n) => getComputedStyle(n).outlineStyle + parseFloat(getComputedStyle(n).outlineWidth));
  check("focus is visible", ring === "solid2", ring);
  await t.group("quest");
  await t.goto("#game-options");
  check("the open group is remembered", (await t.current()) === "quest", await t.current());

  const boxes = () => t.page.evaluate(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(); const c = r("qol-tab-combat"), m = r("qol-tab-meter"), q = r("qol-tab-quest"), k = r("qol-tab-keys"), g = r("game-options-quest");
    return { beside: g.left >= c.right && g.top < m.top, between: g.top >= q.bottom - 1 && g.bottom <= k.top + 1, high: m.height, full: c.width / innerWidth }; });
  let b = await boxes();
  check("1280: the list stands beside the group", b.beside && !b.between, J(b));
  await t.page.setViewportSize({ width: 375, height: 812 });
  b = await boxes();
  check("375: the open group stands under its own name", b.between && b.high >= 44 && b.full > 0.75, J(b));
  await t.group("data");
  await t.page.waitForTimeout(600);
  const top = await t.page.evaluate(() => document.getElementById("qol-tab-data").getBoundingClientRect().top - document.querySelector(".subtabs-bar").getBoundingClientRect().bottom);
  const room = await t.page.evaluate(() => { const r = document.getElementById("qol-telemetry").getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; });
  check("375: a tapped name and its options are in view", top >= -1 && room, top + " " + room);
}];

const OLD_LINKS = { "game-setup": "qol-panel combat", "game-options": "qol-panel combat", qol: "qol-panel combat", options: "qol-panel combat", settings: "qol-panel combat", "qol-panel": "qol-panel combat",
    "game-options-viewer": "qol-panel combat", "qol-viewer": "qol-panel combat", "qol-keys": "qol-panel keys", "game-options-ps3": "qol-panel combat",
    roads: "road-pref-panel combat", "road-pref-panel": "road-pref-panel combat", "client-patch": "client-patch combat" };

// opens each link on a page where nothing is remembered: { hash: "<inner tab> <group>" }
async function follow(t, links) {
  const inner = () => t.page.$eval('[data-inner-tabs="account.setup"] [aria-selected=true]', (n) => n.getAttribute("aria-controls"));
  for (const [hash, want] of Object.entries(links)) {
    await t.goto("#" + hash);
    await t.page.waitForTimeout(150);
    const got = (await inner()) + " " + (await t.current());
    t.check("#" + hash, got === want && (await t.shown("#panel-game-setup")), got);
    await t.page.evaluate(() => { ["account", "account.setup", "account.options"].forEach((k) => localStorage.removeItem("hv.subtabs." + k)); });
  }
}

PARTS.oldLinks = [{}, async (t) => {
  await follow(t, OLD_LINKS);
}];

PARTS.links = [{ on: ["quickRetire", "quickTalk", "skipCompleteWait", "iframeViewer"] }, async (t) => {
  await follow(t, Object.fromEntries(GROUPS.map((g) => ["game-options-" + g, "qol-panel " + g])));
}];

PARTS.landing = [{ on: ["quickRetire", "quickTalk", "skipCompleteWait", "iframeViewer"] }, async (t) => {
  const { check } = t;
  await t.goto("#game-options-viewer");
  await t.page.waitForTimeout(500);
  const y = await t.page.$eval("#qol-row-iframeViewer", (n) => n.getBoundingClientRect().top - document.querySelector(".subtabs-bar").getBoundingClientRect().bottom);
  check("#game-options-viewer lands on the iframe viewer", y >= -1 && y < 200, y);
  for (const width of [1280, 375]) {
    for (const hash of ["#qol-keys", "#game-options-keys"]) {
      await t.goto(hash, width);
      await t.page.waitForTimeout(700);
      const at = await t.page.evaluate((own) => { const top = (id) => document.getElementById(id).getBoundingClientRect().top;
        return Math.round((own ? top("qol-keys") : innerWidth < 600 ? top("qol-tab-keys") : top("game-options-keys")) - document.querySelector(".subtabs-bar").getBoundingClientRect().bottom); }, hash === "#qol-keys");
      check(width + ": " + hash + " lands on its keys, below the bar", at >= -1 && at < 60, at);
    }
  }
  await t.goto("#game-options-quest");
  for (const [row, key, name] of [["quickRetire", "retire-key", "Quick retire"], ["skipCompleteWait", "skip-wait-key", "Skip the quest-complete wait"], ["quickTalk", "remote-talk-key-1", "Remote talk"]]) {
    await t.page.click("#qol-row-" + row + " .qol-key-line a");
    await t.page.waitForTimeout(200);
    check(name + " leads to its key", (await t.current()) === "keys" && (await t.page.evaluate(() => document.activeElement.id)) === "qol-key-" + key, await t.current());
    await t.page.click(PANEL + "keys a >> text=\"" + name + "\"");
    await t.page.waitForTimeout(200);
    check("and back", (await t.current()) === "quest" && (await t.page.evaluate(() => document.activeElement.id)) === "qol-" + row, await t.current());
  }
}];

PARTS.switches = [{ unknown: true }, async (t) => {
  const { check, s } = t;
  await t.goto("#game-options-look");
  check("all switches off", (await t.page.$$eval(PANEL + "combat [role=switch], " + PANEL + "quest [role=switch], " + PANEL + "look [role=switch]:not([id^=qol-text-])", (n) => n.length === 9 && n.every((x) => !x.checked))));
  const row = await t.text("#qol-row-trueRaw");
  check("name, short line and the API's text", row.includes("True raw attack") && row.includes("Weapon attack without the class multiplier.") && row.includes(description("trueRaw")), row);
  check("true element too", (await t.text("#qol-row-trueElement")).includes(description("trueElement")));
  check("the patch it needs", row.includes("Needs client patch v1.20 or newer") && (await t.text("#qol-row-monsterBar")).includes("Needs client patch v1.22-pre1 or newer"));
  check("hidden information only where the API says so", !row.includes("normally hides") && (await t.text("#qol-row-iframeViewer")).includes("Shows information the game normally hides") && (await t.text("#qol-row-monsterBar")).includes("Shows information the game normally hides"));
  check("the event rule only on the viewers", (await t.text("#qol-row-iframeViewer")).includes(EVENT_RULE) && (await t.text("#qol-row-damageNumbers")).includes(EVENT_RULE) && !(await t.text("#qol-row-monsterBar")).includes(EVENT_RULE) && !row.includes("Speedrun"));
  const tip = "#qol-row-trueRaw .help-tip";
  check("the long text is closed behind ?", !(await t.shown("#qol-trueRaw-more")) && (await t.page.getAttribute(tip, "aria-expanded")) === "false" && (await t.page.getAttribute(tip, "aria-label")) === "More about True raw attack");
  await t.page.click(tip);
  check("? opens it", (await t.shown("#qol-trueRaw-more")) && (await t.page.getAttribute(tip, "aria-expanded")) === "true");

  await t.saves("qol-trueRaw", undefined, "", { trueRaw: true }, "Saved. True raw attack is on from your next login to the game.");
  check("the open ? stays open through a save", await t.shown("#qol-trueRaw-more"));
  check("the other stays off", !(await t.value("qol-trueElement")));
  check("the group's word follows", (await t.words()).look === "2 on");
  check("the note is a live region", (await t.page.getAttribute("#qol-note", "aria-live")) === "polite");
  await t.goto("#game-options-look");
  check("still on after a reload", await t.value("qol-trueRaw"));
  await t.saves("qol-trueRaw", undefined, "", { trueRaw: false }, "Saved. True raw attack is off from your next login to the game.");
  await t.saves("qol-trueElement", undefined, "", { trueElement: true }, "Saved. True element is on from your next login to the game.");
  check("only true element is stored", J(s.on) === J(["trueElement"]), J(s.on));
  check("only the last save's result stands", (await t.result("qol-trueRaw")) === "");
  await t.group("more");
  await t.refused("qol-monsterBar", undefined, "", [400, { error: "Unknown option" }], "Unknown option");
  await t.refused("qol-monsterBar", undefined, "", [500, null], "Could not save. Try again in a moment.");

  // keyboard: the focus is still on the switch after the rows are drawn again
  await t.group("look");
  await t.page.focus("#qol-trueRaw");
  await t.page.keyboard.press("Space");
  await t.idle();
  check("focus stays on the changed switch", (await t.page.evaluate(() => document.activeElement.id)) === "qol-trueRaw" && (await t.value("qol-trueRaw")));

  // two quick changes: the second waits for the first, both are kept
  const answer = t.fake.hold();
  const n = t.puts.length;
  await t.page.click("#qol-trueRaw");
  await t.page.click("#qol-trueElement");
  await t.page.waitForTimeout(100);
  check("one save at a time", t.puts.length === n + 1, t.puts.length - n);
  check("Saving… at both", (await t.result("qol-trueRaw")) === "Saving…" && (await t.result("qol-trueElement")) === "Saving…");
  answer();
  await t.page.waitForFunction(() => /True element is off/.test(document.getElementById("qol-note").textContent));
  check("both are stored", J(t.puts.slice(n)) === J([["", { trueRaw: false }], ["", { trueElement: false }]]) && !s.on.length && !(await t.value("qol-trueRaw")) && !(await t.value("qol-trueElement")), J(t.puts.slice(n)));

  t.fake.fail = true;
  await t.page.close();
  t.page = null;
  await t.goto().catch(() => {});
  check("a failed load says so", (await t.text("#qol-alert")) === "Your game options could not be loaded right now." && (await t.shown("#qol-alert")) && !(await t.shown("#qol-groups")), await t.text("#qol-alert"));
}];

PARTS.numbers = [{ on: [] }, async (t) => {
  const { check, s } = t;
  await t.goto("#game-options-combat");
  check("off: only how many options there are", (await t.text("#qol-row-damageNumbers .qol-folded")) === "Turn it on for 6 more options." && !(await t.has("#qol-dn-options")));
  await t.saves("qol-damageNumbers", undefined, "", { damageNumbers: true });
  check("on: its options under the switch, in order", J(await t.controls("#qol-row-damageNumbers #qol-dn-options")) === J(["othersHits", "size", "multiHit", "weakSpotStar", "elementsApart", "showMoveId"].map((x) => "qol-dn-" + x)), J(await t.controls("#qol-dn-options")));
  const text = await t.text("#qol-dn-options");
  for (const words of ["Other players' hits", "Also shows the other hunters' hits, in grey.", "Size", "Extra small needs the newest game patch; an older one shows Small.", "Multi-hit numbers",
    "Spread shows every hit as its own number; Combine adds up rapid hits on one spot.", "Weak-spot star", "A small gold star above the number when you hit a weak spot (45 or more).", "Raw and element apart",
    "Split each hit into its raw part and each element part, with the element's icon (one number when off).", "Show move id",
    "Shows which move hit (its attack record id, weapon and style) next to each of your damage numbers, and writes every hit to hvmods.log in the game folder so you can send us the list. For testing move names."]) check("says: " + words.slice(0, 40), text.includes(words));
  check("the stored values", J(await Promise.all(["othersHits", "size", "multiHit", "weakSpotStar", "elementsApart", "showMoveId"].map((x) => t.value("qol-dn-" + x)))) === J([true, "large", "spread", true, false, false]));
  check("sizes", J(await t.options("qol-dn-size")) === J([["extraSmall", "Extra small"], ["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["huge", "Huge"]]));
  check("multi-hit choices", J(await t.options("qol-dn-multiHit")) === J([["spread", "Spread"], ["combine", "Combine"]]));
  const P = "/damage-numbers", said = SAVED("Damage numbers");
  await t.saves("qol-dn-showMoveId", undefined, P, { showMoveId: true }, said);
  await t.saves("qol-dn-multiHit", "combine", P, { multiHit: "combine" }, said);
  await t.saves("qol-dn-weakSpotStar", undefined, P, { weakSpotStar: false }, said);
  await t.saves("qol-dn-weakSpotStar", undefined, P, { weakSpotStar: true }, said);
  await t.saves("qol-dn-elementsApart", undefined, P, { elementsApart: true }, said);
  await t.saves("qol-dn-elementsApart", undefined, P, { elementsApart: false }, said);
  await t.saves("qol-dn-othersHits", undefined, P, { othersHits: false }, said);
  await t.refused("qol-dn-size", "small", P, [400, { error: "Option \"size\" must be one of [normal, small]" }], "Could not save the damage numbers options: Option \"size\" must be one of [normal, small]");
  await t.saves("qol-dn-size", "extraSmall", P, { size: "extraSmall" }, said);
  check("the others are kept", J(s.damageNumbers) === J({ othersHits: false, size: "extraSmall", showMoveId: true, multiHit: "combine", weakSpotStar: true, elementsApart: false }), J(s.damageNumbers));

  const sharp = await t.text("#qol-row-sharpnessHitsLeft");
  check("sharpness: name, text, patch, hidden information", ["Show sharpness hits left", SHARPNESS, "Needs client patch v1.22-pre1 or newer", "Shows information the game normally hides"].every((x) => sharp.includes(x)), sharp);
  await t.saves("qol-sharpnessHitsLeft", undefined, "/sharpness", { hitsLeft: true }, "Saved. Show sharpness hits left is on from your next login to the game.");
  await t.refused("qol-sharpnessHitsLeft", undefined, "/sharpness", [400, { error: LOCKED }], LOCKED);
}];

PARTS.meter = [{ on: ["damageMeter"] }, async (t) => {
  const { check } = t;
  await t.goto("#game-options-meter");
  const P = "/damage-meter", said = SAVED("Damage meter");
  const all = (x) => x.map((y) => "qol-dm-" + y);
  check("its options, effective HP only with monster health", J(await t.controls("#qol-row-damageMeter #qol-dm-options")) === J(all(["corner", "size", "showHealth", "statusBuildUp", "dpsGraph", "timeToKill"])), J(await t.controls("#qol-dm-options")));
  check("corners", J(await t.options("qol-dm-corner")) === J([["topRight", "Top right"], ["topLeft", "Top left"], ["bottomRight", "Bottom right"], ["bottomLeft", "Bottom left"]]));
  check("sizes, no Extra small", J(await t.options("qol-dm-size")) === J([["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["huge", "Huge"]]));
  check("the stored values", (await t.value("qol-dm-corner")) === "bottomLeft" && (await t.value("qol-dm-size")) === "small");
  await t.saves("qol-dm-corner", "topLeft", P, { corner: "topLeft" }, said);
  await t.saves("qol-dm-size", "huge", P, { size: "huge" }, said);
  for (const [id, label, help] of [["showHealth", "Show monster health", "Shows a health bar with the number for each monster. Off in Speedrun Cup and VS quests."],
    ["effectiveHp", "Health as effective HP", "Shows the health bar's numbers divided by the monster's defence rate: how much raw damage is left. Needs \"Show monster health\"."],
    ["statusBuildUp", "Show status build-up", "Shows sleep, paralysis, stun, poison and blast on each monster: build-up now / needed, or ACTIVE. Only statuses with build-up show."],
    ["dpsGraph", "DPS graph", "Shows the team's and your damage per second over the last 2 minutes, under the meter."],
    ["timeToKill", "Time to kill estimate", "Shows each monster's remaining health over its health loss rate since its first hit: \"kill in ~m:ss\"."]]) {
    const text = await t.text("#qol-row-qol-dm-" + id);
    check(label + " with its help, off", text && text.includes(label) && text.includes(help) && !(await t.value("qol-dm-" + id)), text);
    await t.saves("qol-dm-" + id, undefined, P, { [id]: true }, said);
  }
  check("all seven in order", J(await t.controls("#qol-dm-options")) === J(all(["corner", "size", "showHealth", "effectiveHp", "statusBuildUp", "dpsGraph", "timeToKill"])));
  await t.refused("qol-dm-size", "small", P, [400, { error: "no" }], "Could not save the damage meter options: no");
  await t.set("qol-damageMeter");
  check("off: the options fold away, the values stay stored", !(await t.has("#qol-dm-options")) && t.s.damageMeter.corner === "topLeft" && (await t.text("#qol-row-damageMeter .qol-folded")) === "Turn it on for 7 more options.");
}];

PARTS.viewer = [{ on: ["iframeViewer"] }, async (t) => {
  const { check } = t;
  await t.goto("#game-options-combat");
  const ids = ["iframeBar", "iframeCount", "hitstopBar", "hitIndicator", "position", "size"];
  check("six options under the switch", J(await t.controls("#qol-row-iframeViewer #qol-viewer-options")) === J(ids.map((x) => "qol-viewer-" + x)));
  const labels = await t.page.$$eval("#qol-viewer-options .qol-name", (n) => n.map((x) => x.textContent));
  check("their names", J(labels) === J(["Iframe bar", "Iframe count", "Hitstop bar", "Hit indicator", "Position", "Size"]), J(labels));
  check("positions and sizes", J(await t.options("qol-viewer-position")) === J([["top", "Top"], ["center", "Centre"], ["bottom", "Bottom"], ["left", "Left"]])
    && J(await t.options("qol-viewer-size")) === J([["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["huge", "Huge"]]));
  check("the stored values", J(await Promise.all(ids.map((x) => t.value("qol-viewer-" + x)))) === J([true, false, true, false, "left", "large"]));
  const want = { iframeBar: true, iframeCount: false, hitstopBar: true, hitIndicator: false, position: "left", size: "large" };
  for (const [id, value] of [["iframeBar", false], ["iframeCount", true], ["hitIndicator", true], ["position", "center"], ["size", "huge"]]) {
    want[id] = value;
    await t.saves("qol-viewer-" + id, typeof value === "boolean" ? undefined : value, "/viewer", want, SAVED("Viewer"));
  }
  await t.refused("qol-viewer-size", "small", "/viewer", [400, { message: "position must be top" }], "Could not save the viewer options: position must be top");
  check("the switches and the keys are left alone", J(t.s.on) === J(["iframeViewer"]) && t.s.keys.retireKey === "Ctrl+R", J(t.s.on));
  // two at once: the second body has the first change in it
  const answer = t.fake.hold();
  const n = t.puts.length;
  await t.page.click("#qol-viewer-iframeBar");
  await t.page.selectOption("#qol-viewer-position", "top");
  answer();
  await t.page.waitForFunction(() => !document.getElementById("qol-viewer-position").disabled && !document.getElementById("qol-viewer-iframeBar").disabled);
  check("two quick changes are both stored", t.puts.length === n + 2 && t.s.viewer.iframeBar === true && t.s.viewer.position === "top" && t.s.viewer.size === "huge", J(t.s.viewer));
}];

PARTS.keys = [{ on: ["quickRetire"] }, async (t) => {
  const { check, s } = t;
  await t.goto("#game-options-keys");
  const btn = (id) => t.text("#qol-key-" + id);
  const pick = async (id, press) => { await t.page.click("#qol-key-" + id); await t.page.keyboard.press(press); };
  const saveKeys = () => t.set("qol-keys-save");
  const said = () => t.result("qol-keys-save");
  const text = await t.text("#qol-keys");
  check("the hints", text.includes("No key: always skip") && text.includes("In the game, target the NPC or object and press Shift + the key to remember it (saved on that PC). The key alone then opens the talk, in town."), text);
  check("remote talk's guide", (await t.has("#qol-keys a[href='/guide-game-options.html#remote-talk']")));
  check("a key says when its switch is off", text.includes("For Quick retire.") && text.includes("For Remote talk, which is off now."), text);
  check("the stored keys", J([await btn("retire-key"), await btn("skip-wait-key"), await btn("remote-talk-key-1"), await btn("remote-talk-key-5")]) === J(["Ctrl+R", "None", "None", "None"]));
  check("the button", (await t.text("#qol-keys-save")) === "Save keys");
  check("seven pickers", (await t.page.$$eval("#qol-keys .qol-key-btn", (n) => n.length)) === 7);
  check("nothing unsaved at first", !(await t.shown("#qol-keys-unsaved")));

  await t.page.click("#qol-key-retire-key-clear");
  check("Clear", (await btn("retire-key")) === "None" && (await t.shown("#qol-keys-unsaved")));
  await t.page.click("#qol-key-retire-key");
  check("asks for a key", (await btn("retire-key")) === "Press a key…");
  await t.page.keyboard.press("Control+KeyR");
  check("captures Ctrl+R", (await btn("retire-key")) === "Ctrl+R" && !(await t.shown("#qol-keys-unsaved")), await btn("retire-key"));
  await t.page.click("#qol-key-skip-wait-key");
  await t.page.keyboard.press("Shift");
  check("a lone modifier is ignored", (await btn("skip-wait-key")) === "Press a key…");
  await t.page.keyboard.press("Backspace");
  check("a key outside the list is refused, at the key", /cannot be used/.test(await t.result("qol-key-skip-wait-key")) && (await btn("skip-wait-key")) === "Press a key…");
  await t.page.keyboard.press("Escape");
  check("Escape cancels", (await btn("skip-wait-key")) === "None" && (await t.result("qol-key-skip-wait-key")) === "");
  await pick("remote-talk-key-1", "KeyA");
  check("a letter alone is captured", (await btn("remote-talk-key-1")) === "A");
  check("and refused by Save keys", !(await saveKeys()).length && /letters and digits need Ctrl or Alt/.test(await said()), await said());
  await pick("remote-talk-key-1", "F7");
  await pick("remote-talk-key-2", "Shift+F3");
  check("a Shift talk key is refused", (await btn("remote-talk-key-2")) === "Shift+F3" && !(await saveKeys()).length && /cannot use Shift/.test(await said()), await said());
  await pick("remote-talk-key-2", "Control+KeyR");
  check("a key used twice is refused", !(await saveKeys()).length && /same key/.test(await said()), await said());
  await pick("skip-wait-key", "Shift+F7");
  await pick("remote-talk-key-2", "Control+Alt+Numpad5");
  check("Shift + a talk key is refused", (await btn("remote-talk-key-2")) === "Ctrl+Alt+Num5" && !(await saveKeys()).length && /would clash/.test(await said()), await said());
  await t.page.click("#qol-key-skip-wait-key-clear");

  // Retire on death, under Quick retire: saved at once with the stored keys; the unsaved ones wait
  await t.group("quest");
  check("retire on death's choices", J(await t.options("qol-retire-mode")) === J([["off", "Off"], ["cart", "When I cart"], ["health", "When my health reaches 0"]]));
  check("no carts while Off", !(await t.has("#qol-retire-carts")));
  const stored = { retireKey: "Ctrl+R", retireOnDeath: "health", retireCarts: 1, skipWaitKey: null, talkKeys: [null, null, null, null, null] };
  await t.saves("qol-retire-mode", "health", "/keys", stored, SAVED("Quick retire"));
  check("no carts for health", !(await t.has("#qol-retire-carts")));
  await t.saves("qol-retire-mode", "cart", "/keys", Object.assign({}, stored, { retireOnDeath: "cart" }), SAVED("Quick retire"));
  check("carts 1 to 3 for When I cart", J(await t.options("qol-retire-carts")) === J([["1", "1"], ["2", "2"], ["3", "3"]]));
  await t.saves("qol-retire-carts", "2", "/keys", Object.assign({}, stored, { retireOnDeath: "cart", retireCarts: 2 }), SAVED("Quick retire"));
  await t.refused("qol-retire-carts", "3", "/keys", [400, { message: "no" }], "Could not save the quick retire options: no");
  await t.group("keys");
  check("the unsaved keys are still there, and say so", (await btn("remote-talk-key-1")) === "F7" && (await btn("remote-talk-key-2")) === "Ctrl+Alt+Num5" && (await t.shown("#qol-keys-unsaved")));

  const want = { retireKey: "Ctrl+R", retireOnDeath: "cart", retireCarts: 2, skipWaitKey: null, talkKeys: ["F7", "Ctrl+Alt+Num5", null, null, null] };
  const sent = await saveKeys();
  check("Save keys sends all five settings", J(sent) === J([["/keys", want]]), J(sent));
  check("saved, at the button and for a screen reader", /^Saved, from your next login/.test(await said()) && (await t.text("#qol-note")) === "Keys saved. They take effect from your next login to the game." && !(await t.shown("#qol-keys-unsaved")));
  check("the pickers show the saved keys", (await btn("remote-talk-key-2")) === "Ctrl+Alt+Num5" && (await t.words()).keys === "3 set");
  // a key picked while a save is on its way is neither sent with it nor lost
  const answer = t.fake.hold();
  await pick("remote-talk-key-4", "F10");
  await t.page.click("#qol-keys-save");
  await pick("remote-talk-key-5", "F11");
  answer();
  await t.page.waitForFunction(() => /^Saved/.test(document.querySelector('.qol-status[data-for="qol-keys-save"]').textContent));
  check("a key picked during a save stays, not saved yet", J(s.keys.talkKeys.slice(3)) === J(["F10", null]) && (await btn("remote-talk-key-5")) === "F11" && (await t.shown("#qol-keys-unsaved")), J(s.keys.talkKeys));

  await pick("remote-talk-key-3", "F9");
  t.fake.refuse["/keys"] = [400, { message: "Ctrl+R is used twice" }];
  await saveKeys();
  check("the API's refusal is shown, the choice stays", (await said()) === "Could not save the keys: Ctrl+R is used twice" && (await btn("remote-talk-key-3")) === "F9" && s.keys.talkKeys[2] === null && (await t.shown("#qol-keys-unsaved")), await said());
}];

PARTS.chat = [{}, async (t) => {
  const { check, s } = t;
  await t.goto("#game-options-chat");
  const ids = ["types", "size", "seconds", "ownLines", "linesPerHunter", "style"];
  const text = await t.text(PANEL + "chat");
  check("switch on by default, with help", (await t.value("qol-cb-on")) && text.includes("Chat lines over the hunters' heads, in town and in quests."));
  check("its options under it", J(await t.controls("#qol-row-qol-cb-on #qol-cb-options")) === J(ids.map((x) => "qol-cb-" + x)));
  check("labels and help", ["Chat types", "Which chat shows in bubbles. Never whispers.", "Text size", "Size of the bubbles' text; the bubble follows it.", "Bubble time", "Your own lines", "A bubble over your own hunter too.", "Lines per hunter", "Chat style",
    "Outlined text over the head, each line in a box, or Rasta style."].every((x) => text.includes(x)), text);
  const names = (id) => t.options("qol-cb-" + id).then((o) => J(o.map((x) => x[1])));
  check("choices, the default first", (await names("types")) === J(["Local and party", "Local only", "All but whispers"]) && (await names("size")) === J(["Medium", "Small", "Large", "Extra large"])
    && (await names("seconds")) === J(["6 s", "4 s", "10 s", "15 s"]) && (await names("linesPerHunter")) === J(["3", "1", "2", "4"]) && (await names("style")) === J(["Outlined text", "Boxes", "Rasta"]));
  check("the stored values", J(await Promise.all(ids.map((x) => t.value("qol-cb-" + x)))) === J(["localParty", "normal", "6", true, "3", "outlined"]));
  check("per-PC note while nothing is stored", text.includes(PER_PC));
  const said = SAVED("Chat bubbles");
  await t.saves("qol-cb-types", "allButWhispers", "/chat", { types: "allButWhispers" }, said);
  check("the note goes after a save", !(await t.text(PANEL + "chat")).includes(PER_PC));
  await t.saves("qol-cb-size", "huge", "/chat", { size: "huge" }, said);
  await t.saves("qol-cb-seconds", 15, "/chat", { seconds: 15 }, said);
  await t.saves("qol-cb-ownLines", undefined, "/chat", { ownLines: false }, said);
  await t.saves("qol-cb-linesPerHunter", 4, "/chat", { linesPerHunter: 4 }, said);
  await t.saves("qol-cb-style", "rasta", "/chat", { style: "rasta" }, said);
  await t.refused("qol-cb-seconds", 4, "/chat", [400, { message: "seconds must be 4, 6, 10 or 15" }], "Could not save the chat bubbles options: seconds must be 4, 6, 10 or 15");
  await t.saves("qol-cb-on", undefined, "/chat", { on: false }, said);
  check("off: the options fold away, all kept", !(await t.has("#qol-cb-options")) && J(s.chatBubbles) === J({ on: false, types: "allButWhispers", size: "huge", seconds: 15, ownLines: false, linesPerHunter: 4, style: "rasta" }), J(s.chatBubbles));

  await t.group("guide");
  check("guide: help, choices, values", (await t.text(PANEL + "guide")).includes("Your next step in a small window in town. Auto: while you are new (before G Rank, or a new character).")
    && J(await t.options("qol-guide-mode")) === J([["auto", "Auto"], ["on", "On"], ["off", "Off"]]) && J(await t.options("qol-guide-size")) === J([["normal", "Normal"], ["small", "Small"], ["large", "Large"]])
    && (await t.value("qol-guide-mode")) === "auto" && (await t.value("qol-guide-size")) === "normal");
  await t.saves("qol-guide-size", "large", "/guide", { size: "large" }, SAVED("Guide window"));
  await t.refused("qol-guide-size", "small", "/guide", [400, { error: "must be one of [normal, small, large]" }], "Could not save the guide window options: must be one of [normal, small, large]");
  await t.saves("qol-guide-mode", "off", "/guide", { mode: "off" }, SAVED("Guide window"));
  check("off: no size", !(await t.has("#qol-guide-size")) && (await t.words()).guide === "Off");
}];

const PADS = [["default", "Default (where the game has them)"], ["l3", "L3 (LS)"], ["r3", "R3 (RS)"], ["select", "Select (View)"], ["start", "Start (Menu)"], ["l1", "L1 (LB)"], ["r1", "R1 (RB)"], ["l2", "L2 (LT)"], ["r2", "R2 (RT)"], ["triangle", "Triangle (Y)"], ["circle", "Circle (B)"], ["cross", "Cross (A)"], ["square", "Square (X)"], ["dpad_up", "D-pad up"], ["dpad_down", "D-pad down"], ["dpad_left", "D-pad left"], ["dpad_right", "D-pad right"], ["none", "No pad button"]];
const REBIND_KEYS = [["none", "None"], ["mouse_middle", "Mouse middle"], ["wheel_up", "Mouse wheel up"], ["wheel_down", "Mouse wheel down"], ["q", "Q"], ["e", "E"], ["r", "R"], ["t", "T"], ["f", "F"], ["g", "G"], ["z", "Z"], ["x", "X"], ["c", "C"], ["v", "V"], ["b", "B"], ["tab", "Tab"], ["caps_lock", "Caps Lock"]];

PARTS.controls = [{}, async (t) => {
  const { check, s } = t;
  await t.goto("#game-options-controls");
  const row = await t.text("#qol-row-qol-controller");
  check("controller buttons: name, text, patch, choices", row.includes("Controller buttons") && row.includes(CONTROLLER) && row.includes("Needs client patch v1.22-pre1 or newer")
    && J(await t.options("qol-controller")) === J([["playstation", "PlayStation"], ["xbox", "Xbox"]]) && (await t.value("qol-controller")) === "playstation", row);
  await t.saves("qol-controller", "xbox", "/controller", { buttons: "xbox" }, SAVED("Controller buttons"));
  check("the group's word", (await t.words()).controls === "Xbox");
  await t.refused("qol-controller", "playstation", "/controller", [400, { error: LOCKED }], "Could not save the controller buttons options: " + LOCKED);

  let text = await t.text(PANEL + "chat") + await t.text(PANEL + "guide") + await t.text("#qol-rb-options") + await t.text(PANEL + "data");
  check("no hidden-information note and no lock on the account options", !text.includes("normally hides") && !text.includes(LOCKED));
  text = await t.text(PANEL + "controls");
  check("View + Start: on, with help and the way to the key", (await t.value("qol-panel-combo")) && text.includes("Open with View + Start") && text.includes("Hold a controller's View/Select and Start for a second.") && await t.has("#qol-row-qol-panel-combo a[href='#qol-key-open-the-panel']"));
  check("two per-PC notes while nothing is stored", text.split(PER_PC).length === 3, text);
  await t.saves("qol-panel-combo", undefined, "/panel", { controllerCombo: false }, SAVED("Game options panel"));

  let same = (await t.page.$$eval("#qol-rb-options select", (n) => n.length)) === 6;
  for (const r of ["select", "l3", "r3"]) same = same && J(await t.options("qol-rb-" + r + "-pad")) === J(PADS) && J(await t.options("qol-rb-" + r + "-key")) === J(REBIND_KEYS)
    && (await t.value("qol-rb-" + r + "-pad")) === "default" && (await t.value("qol-rb-" + r + "-key")) === "none";
  check("rebinds: six selects, all choices, the defaults", same);
  const names = await t.page.$$eval("#qol-rb-options .qol-name", (n) => n.map((x) => x.textContent));
  check("rebind names and help", J(names) === J(["Select button actions", "Select: key or mouse", "L3 actions", "L3: key or mouse", "R3 actions", "R3: key or mouse"])
    && text.includes("Moves every action the game ties to the button to another pad button, and can add a key or mouse button for them."), J(names));
  const none = { pad: "default", key: "none" };
  await t.saves("qol-rb-select-pad", "dpad_up", "/rebind", { select: { pad: "dpad_up", key: "none" }, l3: none, r3: none }, SAVED("Controller and key rebinds"));
  await t.saves("qol-rb-r3-key", "wheel_down", "/rebind", { select: { pad: "dpad_up", key: "none" }, l3: none, r3: { pad: "default", key: "wheel_down" } });
  text = await t.text(PANEL + "controls");
  check("the per-PC notes go once stored", !text.includes(PER_PC), text);

  await t.group("keys");
  const key = "qol-key-open-the-panel";
  check("the panel's key", (await t.text("#" + key)) === "Ctrl+F10" && (await t.text("#" + key + "-clear")) === "Default");
  let n = t.puts.length;
  await t.page.click("#" + key);
  await t.page.keyboard.press("Control+Shift+F9");
  await t.idle();
  check("a new key saves at once", J(t.puts.slice(n)) === J([["/panel", { openKey: "Ctrl+Shift+F9" }]]) && (await t.text("#" + key)) === "Ctrl+Shift+F9" && /^Saved/.test(await t.result(key)), J(t.puts.slice(n)));
  check("and says so", (await t.text("#qol-note")) === SAVED("Game options panel"));
  n = t.puts.length;
  await t.page.click("#" + key + "-clear");
  await t.idle();
  check("Default sends null and shows Ctrl+F10", J(t.puts.slice(n)) === J([["/panel", { openKey: null }]]) && (await t.text("#" + key)) === "Ctrl+F10", J(t.puts.slice(n)));

  await t.group("data");
  text = await t.text(PANEL + "data");
  check("crash data: on, help, link, not-chosen note", (await t.value("qol-telemetry")) && text.includes("On by default. Sends crash reports and a short health report every few minutes so we can fix bugs; local logs are always written.")
    && (await t.has(PANEL + "data a[href='/diagnostics-data.html']")) && text.includes("What is sent") && text.includes("Not chosen yet: on, and the game asks once."), text);
  await t.saves("qol-telemetry", undefined, "/telemetry", { send: false }, SAVED("Crash and usage data"));
  check("the not-chosen note goes once chosen", !(await t.text(PANEL + "data")).includes("Not chosen yet"));
  await t.saves("qol-telemetry", undefined, "/telemetry", { send: true });
  s.extraStored = false; s.telemetry = { send: true, chosen: false };
  await t.goto("#game-options-data");
  check("nothing stored: both notes are back", (await t.text(PANEL + "data")).includes(PER_PC) && (await t.text(PANEL + "data")).includes("Not chosen yet") && (await t.text(PANEL + "keys")).includes(PER_PC));
  s.extraStored = true; s.telemetry = { send: false, chosen: true };
  await t.goto("#game-options-data");
  check("stored and off: no notes", !(await t.text("#qol-groups")).includes(PER_PC) && !(await t.text("#qol-groups")).includes("Not chosen yet") && !(await t.value("qol-telemetry")) && (await t.words()).data === "Off");
}];

PARTS.pre = [{ pre: "locked", unknown: true, on: ["damageNumbers", "damageMeter", "iframeViewer", "quickRetire"] }, async (t) => {
  const { check, s } = t;
  const TESTED = ["damageNumbers", "iframeViewer", "sharpnessHitsLeft", "damageMeter", "quickRetire", "skipCompleteWait", "quickTalk", "boxSwap", "monsterBar"];
  const rows = () => t.page.$$eval(PANEL + "pre .is-check[id^=qol-row-]", (n) => n.filter((x) => !x.closest(".qol-sub")).map((x) => x.id.replace("qol-row-", "")));
  const where = async (label) => {
    check(label + ": the last group, with its name and slot", (await t.page.$$eval(".qol-tab", (n) => n.filter((x) => !x.hidden).pop().querySelector(".qol-tab-name").textContent)) === "Being tested: pre-release only"
      && (await t.text(PANEL + "pre .qol-pre-note")) === "Slot: mods. These work only on a pre-release patch on the Test land.", await t.text(PANEL + "pre .qol-pre-note"));
    check(label + ": tested options there, stable ones not", J(await rows()) === J(TESTED) && J(await t.controls(PANEL + "look")) === J(["qol-trueRaw", "qol-trueElement", "qol-text-preset", "qol-text-widerMenus", "qol-text-previewYellow"]), J(await rows()));
    check(label + ": the keys and the viewer's options too", await t.has(PANEL + "pre #qol-keys .qol-key") && await t.has(PANEL + "pre #qol-viewer-options") && await t.has(PANEL + "pre #qol-controller"));
    check(label + ": the group they come from says where they are", (await t.text(PANEL + "combat")).includes("Some of this group is being tested: see Being tested."));
  };
  await t.goto();
  check("on Stable the group does not open by itself", (await t.current()) === "combat");
  await t.group("pre");
  await where("on Stable");
  check("the word says locked", (await t.words()).pre === "locked");
  const all = PANEL + "pre input, " + PANEL + "pre select, " + PANEL + "pre .qol-key button, #qol-keys-save";
  const off = await t.enabled(all);
  check("on Stable: everything there is greyed out", off.length > 35 && off.every((x) => !x), off.length + " " + off.filter(Boolean).length);
  check("the options under the switches too", (await t.enabled("#qol-dn-options input, #qol-dn-options select, #qol-dm-options input, #qol-dm-options select")).length === 12
    && (await t.enabled("#qol-viewer-options input, #qol-viewer-options select")).length === 6 && (await t.enabled("#qol-keys button:not(.help-tip)")).length === 15);
  check("each says what to do", (await t.page.$$eval(PANEL + "pre .is-locked", (n, m) => n.length === 11 && n.every((x) => x.textContent.includes(x.id === "qol-row-qol-guide-show" ? "Switch to a pre-release patch (v1.53-pre2 or newer) to try this" : m)), LOCKED)) && (await t.page.$$eval("#qol-keys .qol-keys > .qol-locked", (n) => n.length)) === 3);
  check("the stable ones do not", !(await t.text(PANEL + "look")).includes(LOCKED));
  await t.group("look");
  await t.saves("qol-trueRaw", undefined, "", { trueRaw: true });
  await t.goto("#game-options-viewer");
  await t.page.waitForTimeout(150);
  check("#game-options-viewer follows it here", (await t.current()) === "pre");
  // the options can come long after the page has opened the link
  for (const hash of ["#qol-keys", "#game-options-viewer"]) {
    for (t.fake.slowGet of [0, 800]) {
      await t.group("look");
      await t.goto(hash);
      await t.page.waitForTimeout(300);
      check(hash + " opens Being tested, answer after " + t.fake.slowGet + " ms", (await t.current()) === "pre", await t.current());
    }
  }
  t.fake.slowGet = 0;
  s.controller = "xbox";
  await t.goto("#game-options-pre");
  check("locked on Xbox: the way back stays open", (await t.page.isEnabled("#qol-controller")) && (await t.value("qol-controller")) === "xbox");
  s.controller = "playstation";

  // the Client patch box says the channel changed: the card reloads in place
  await t.page.evaluate(() => { window.__same = 1; });
  s.pre = "open";
  await t.page.evaluate(() => document.dispatchEvent(new CustomEvent("hvmhfz:patch-channel", { detail: { channel: "pre:mods" } })));
  await t.page.waitForFunction(() => !document.getElementById("qol-monsterBar").disabled);
  check("on a slot: drawn again in place, all usable", (await t.page.evaluate(() => window.__same)) === 1 && (await t.enabled(all)).every(Boolean) && !(await t.text(PANEL + "pre")).includes(LOCKED));
  await where("on a slot");
  check("the stable choice is kept", await t.value("qol-trueRaw"));
  await t.saves("qol-monsterBar", undefined, "", { monsterBar: true });
  const sent = await t.set("qol-keys-save");
  check("Save keys works there", sent.length === 1 && sent[0][0] === "/keys");
  await t.page.evaluate(() => ["account", "account.setup", "account.options"].forEach((k) => localStorage.removeItem("hv.subtabs." + k)));
  await t.goto();
  check("a playtester starts on it", (await t.current()) === "pre", await t.current());
  await t.group("look");
  await t.goto();
  check("but not over a group chosen before", (await t.current()) === "look", await t.current());

  s.pre = "locked";
  await t.page.evaluate(() => document.dispatchEvent(new CustomEvent("hvmhfz:patch-channel", { detail: { channel: "stable" } })));
  await t.page.waitForFunction(() => document.getElementById("qol-monsterBar").disabled);
  check("back on Stable: greyed out, still on", await t.value("qol-monsterBar"));
  await t.group("pre");
  s.pre = "off";   // a stable release has them now
  await t.goto();
  check("once stable has them: no such group, the options in their own", !(await t.shown("#qol-tab-pre")) && (await t.current()) === "combat" && (await rows()).length === 0 && await t.has(PANEL + "keys #qol-keys .qol-key") && await t.has(PANEL + "combat #qol-viewer-options")
    && (await t.enabled("#qol-groups input, #qol-groups select")).every(Boolean), await t.current());
}];

PARTS.older = [{ on: ["damageNumbers", "damageMeter", "iframeViewer", "quickRetire"] }, async (t) => {
  const { check, s } = t;
  const without = async (keys, more) => { Object.assign(s, { omit: keys, leaveOut: [] }, more); await t.goto(); };
  await without(["rebind", "rebindStored"]);
  check("no rebind: only its rows are missing", !(await t.has("#qol-rb-options")) && await t.has("#qol-cb-on") && await t.has("#qol-panel-combo") && await t.has("#qol-telemetry") && await t.has("#qol-guide-mode"));
  await without(["guide"]);
  check("no guide: the group names what the game has", !(await t.has("#qol-guide-mode")) && (await t.words()).guide === "in game"
    && (await t.text(PANEL + "guide .qol-body")) === "Only in the game (Ctrl+F10): the guide window, bounty popups and their sounds, Bounty size. Guide" && await t.has("#qol-rb-options"), await t.text(PANEL + "guide .qol-body"));
  const extra = ["chatBubbles", "telemetry", "panel", "extraStored", "rebind", "rebindStored"];
  await without(extra);
  check("no chatBubbles: chat, panel, crash data and rebinds are missing, the guide window stays", !(await t.has("#qol-cb-on")) && !(await t.has("#qol-panel-combo")) && !(await t.has("#qol-key-open-the-panel")) && !(await t.has("#qol-telemetry")) && !(await t.has("#qol-rb-options"))
    && await t.has("#qol-guide-mode") && await t.has("#qol-controller"));
  check("their groups name what the game has", J([(await t.words()).chat, (await t.words()).data]) === J(["in game", "in game"]) && (await t.text(PANEL + "chat .qol-body")) === "Only in the game (Ctrl+F10): chat bubbles. Guide", await t.text(PANEL + "chat .qol-body"));
  await without(extra.concat("viewer", "damageNumbers", "damageMeter", "sharpness", "controller", "guide"));
  check("no viewer or damage options: the switches stay, without options", !(await t.has("#qol-viewer-options")) && !(await t.has("#qol-dn-options")) && !(await t.has("#qol-dm-options")) && !(await t.has(PANEL + "combat .qol-folded"))
    && await t.has("#qol-iframeViewer") && await t.has("#qol-damageNumbers") && await t.has("#qol-damageMeter"));
  check("no sharpness, no controller", !(await t.has("#qol-sharpnessHitsLeft")) && !(await t.has("#qol-controller")) && (await t.words()).controls === "in game");
  delete s.damageNumbers.weakSpotStar; delete s.damageNumbers.elementsApart;
  await without([]);
  check("no weakSpotStar and elementsApart: the other options stay", !(await t.has("#qol-dn-weakSpotStar")) && !(await t.has("#qol-dn-elementsApart")) && await t.has("#qol-dn-showMoveId") && await t.has("#qol-dn-multiHit"));
  await without([], { leaveOut: ["iframeViewer"] });
  check("viewer values without the feature: nothing", !(await t.has("#qol-iframeViewer")) && !(await t.has("#qol-viewer-options")));
  await without([], { leaveOut: ["quickRetire", "skipCompleteWait", "quickTalk"] });
  check("keys without their features: the keys and Retire on death stay", (await t.page.$$eval("#qol-keys .qol-key-btn", (n) => n.length)) === 7 && await t.has(PANEL + "quest #qol-retire-mode"));
  await without(["keys"]);
  check("no keys: no pickers but the panel's", !(await t.has("#qol-keys *")) && !(await t.has("#qol-retire-mode")) && await t.has("#qol-key-open-the-panel"));
  await without(extra.concat("viewer", "damageNumbers", "damageMeter", "sharpness", "controller", "guide", "keys"), { leaveOut: FEATURES.map((f) => f[1]) });
  check("no options at all: said", (await t.text("#qol-wait")) === "No options are available yet." && (await t.shown("#qol-wait")));
}];

const TEXT_ROWS = ["qol-text-preset", "qol-text-widerMenus", "qol-text-previewYellow"];
const LOOK_GAME = "Only in the game (Ctrl+F10): Language, Monster names, Smithy shows every piece, fonts, Menu style, Panel size, Move overlays. Guide";
const LOOK_TODAY = "nly in the game (Ctrl+F10): Language, Monster names, Game text, fonts, Menu style, Panel size, Move overlays. Guide";

PARTS.text = [{}, async (t) => {
  const { check, s } = t;
  await t.goto("#game-options-look");
  check("three rows, for a PC player too, without a mark", J((await t.controls(PANEL + "look")).slice(2)) === J(TEXT_ROWS) && !(await t.has(PANEL + "look .qol-mark")), J(await t.controls(PANEL + "look")));
  check("the choices, the game's own first", J(await t.options("qol-text-preset")) === J([["game", "Default game"], ["fixed", "Fixed"], ["compact", "Compact"]]));
  check("the defaults", J(await Promise.all(TEXT_ROWS.map(t.value))) === J(["game", true, false]));
  check("the per-PC note while nothing is stored", (await t.text(PANEL + "look .qol-extra-note")) === "Until you change these here or in the game, each PC keeps its own choice.");
  check("they are not in the list of what only the game has", (await t.text(PANEL + "look .qol-in-game")) === LOOK_GAME, await t.text(PANEL + "look .qol-in-game"));
  const said = SAVED("Game text");
  await t.saves("qol-text-preset", "compact", "/text", { preset: "compact" }, said);
  check("the note goes after a save", !(await t.has(PANEL + "look .qol-extra-note")));
  await t.saves("qol-text-preset", "fixed", "/text", { preset: "fixed" }, said);
  await t.saves("qol-text-widerMenus", undefined, "/text", { widerMenus: false }, said);
  await t.saves("qol-text-previewYellow", undefined, "/text", { previewYellow: true }, said);
  await t.refused("qol-text-preset", "game", "/text", [400, { error: "no" }], "Could not save the game text options: no");
  check("all three are kept", J(s.text) === J({ preset: "fixed", previewYellow: true, widerMenus: false }), J(s.text));
  s.today = true;
  await t.goto("#game-options-look");
  check("an API without widerMenus: no rows, the text of then", J(await t.controls(PANEL + "look")) === J(["qol-trueRaw", "qol-trueElement"]) && (await t.text(PANEL + "look .qol-in-game")) === "O" + LOOK_TODAY, await t.text(PANEL + "look .qol-in-game"));
}];

PARTS.ps3 = [{ on: ["damageNumbers", "damageMeter", "iframeViewer"] }, async (t) => {
  const { check, s } = t;
  const marks = () => t.page.$$eval("#qol-groups .qol-mark", (n) => n.map((m) => m.parentNode.textContent.trim()));
  const NUMBERS = ["Damage numbers PS3"], CHAT = ["Chat bubbles PS3"];
  // before the update of parts 495 and 503 ("ps3" without "buttons")
  const NUMBERS_THEN = NUMBERS.concat("Multi-hit numbers PC only", "Weak-spot star PC only", "Raw and element apart PC only", "Show move id PC only");
  const CHAT_THEN = CHAT.concat("Chat style PC only");
  const REBIND = ["Select button actions PS3", "Select: key or mouse PC only", "L3 actions PS3", "L3: key or mouse PC only", "R3 actions PS3", "R3: key or mouse PC only"];
  const QUEST = ["Quick retire PS3", "Skip the quest-complete wait PS3", "Remote talk PS3", "Box swap PS3"];
  const LOOK = ["True raw attack PS3", "True element PS3"];
  const TEXT = ["Game text PS3", "Wider menus PS3", "Preview crafts in yellow PS3"];
  const METER = ["Iframe viewer PS3", "Show sharpness hits left PS3"];
  const METER_ROWS = ["Damage meter PS3", "Small monsters PS3 only", "Show quest summary PS3 only"];
  const BOUNTY = ["Bounty popups PS3 only", "Popup sound PS3 only", "Gold and Frontier sound PS3 only", "Bounty size PS3 only"];
  const BUTTON = ["Bounty menu button PS3 only"];
  const same = async (label, want) => { const got = await marks(); check(label, J(got) === J(want), J(got)); };

  s.ps3 = Object.assign(PS3(), { player: false });
  await t.goto();
  await same("nothing for an account without a PS3", []);
  check("no filter either", !(await t.shown("#qol-ps3")));
  await t.goto("#game-options-ps3");
  check("its link opens Game options for them too", (await t.shown("#qol-panel")) && !(await t.shown("#qol-ps3")));
  const only = async (part) => { s.ps3 = { player: true, [part]: PS3()[part] }; await t.goto(); };
  await only("bounty");
  await same("marks with the bounty part only", [].concat(NUMBERS_THEN, CHAT_THEN, "Guide window PS3", "Show PC only", BOUNTY, QUEST, BUTTON, LOOK));
  await only("meter");
  await same("marks with the meter part only", [].concat(NUMBERS_THEN, METER, METER_ROWS, CHAT_THEN, QUEST, LOOK));
  await only("camera");
  await same("marks with the camera part only", [].concat(NUMBERS_THEN, CHAT_THEN, QUEST, "Free camera PS3 only", LOOK));
  await only("buttons");
  await same("marks with the buttons part only", [].concat(NUMBERS, CHAT, QUEST, REBIND, LOOK, TEXT));

  s.ps3 = PS3();
  await t.goto("#game-options-guide");
  await same("marks with all parts", [].concat(NUMBERS, METER, METER_ROWS, CHAT, "Guide window PS3", "Show PC only", BOUNTY, QUEST, "Free camera PS3 only", BUTTON, REBIND, LOOK, TEXT));
  const legend = await t.text("#qol-ps3-legend");
  check("the legend", (await t.shown("#qol-ps3-legend")) && ["PS3 works on your PlayStation 3 too, with the options under it, except those marked PC only.", "PS3 only is for the PlayStation 3 and changes nothing on a PC.", "Without a mark: the PC game only.", "at your next login, or when you change land."].every((x) => legend.includes(x)), legend);
  const notes = await t.page.$$eval(".qol-item > .qol-on-ps3", (n) => n.map((p) => p.textContent));
  check("the PS3's own buttons are named", notes.length === 4 && notes[0] === "On the PS3 it only shows on screen; no list is written." && notes[1].includes("L3 + Select") && notes[1].includes("at zero health, as you choose") && notes[2].includes("R3 + Select") && notes[3].includes("R3 + D-pad down"), J(notes));
  check("the keys are the PC's", (await t.text("#qol-keys")).includes("Keyboard keys are for the PC."));
  check("what a PC has only in the game", (await t.text(PANEL + "guide .qol-in-game")).startsWith("On a PC, only in the game (Ctrl+F10): "));

  // every choice of every select: sent alone, with a value the API knows, and it comes back selected
  const SOUND_NAMES = ["Notice (0x30)", "Message (0x31)", "Rank (0x72)", "Rank 2 (0x73)", "0x36", "0x5d", "0x9b", "0x4e", "0x20", "0x71", "Menu open (0x11)", "Confirm (0x13)"];
  const SOUNDS = ["default", "notice", "message", "rank", "rank2", "0x36", "0x5d", "0x9b", "0x4e", "0x20", "0x71", "menuOpen", "confirm"];
  const names = (id) => t.options(id).then((o) => J(o.map((x) => x[1])));
  check("popup sounds", (await names("qol-ps3-bounty-popupSound")) === J(["Default: Notice (0x30)"].concat(SOUND_NAMES, "Off")));
  check("gold sounds", (await names("qol-ps3-bounty-goldSound")) === J(["Default: Rank (0x72)"].concat(SOUND_NAMES, "Same")));
  check("menu buttons", (await names("qol-ps3-bounty-menuButton")) === J(["R1", "L1", "Triangle", "R3", "L3", "Off"]));
  check("the stored values", (await t.value("qol-ps3-bounty-goldSound")) === "same" && (await t.value("qol-ps3-bounty-popups")) && (await t.value("qol-ps3-meter-smallMonsters")) === "auto" && !(await t.value("qol-ps3-camera-freeCamera")));
  await t.group("quest");
  check("no flying speed while the camera is off", !(await t.has("#qol-ps3-camera-flySpeed")));
  await t.saves("qol-ps3-camera-freeCamera", undefined, "/ps3", { freeCamera: true }, SAVED("PlayStation 3"));
  check("it counts from a change of land too", (await t.result("qol-ps3-camera-freeCamera")) === "Saved, from your next login or change of land");
  check("flying speed 4", (await t.value("qol-ps3-camera-flySpeed")) === "4");
  for (const [group, id, values] of [["guide", "bounty-size", ["normal", "small", "large"]], ["guide", "bounty-popupSound", SOUNDS.concat("off")], ["guide", "bounty-goldSound", SOUNDS.concat("same")],
    ["keys", "bounty-menuButton", ["r1", "l1", "triangle", "r3", "l3", "none"]], ["meter", "meter-smallMonsters", ["auto", "show", "hide"]], ["quest", "camera-flySpeed", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]]]) {
    await t.group(group);
    const full = "qol-ps3-" + id, key = id.split("-")[1];
    check("values of " + key, J((await t.options(full)).map((x) => x[0])) === J(values.map(String)));
    for (const v of values.slice(1).concat(values[0])) {
      if ((await t.value(full)) === String(v)) continue;
      const sent = await t.set(full, v);
      if (J(sent) !== J([["/ps3", { [key]: v }]]) || (await t.value(full)) !== String(v)) check(key + " " + v, false, J(sent) + " " + await t.value(full));
    }
  }
  await t.group("meter");
  await t.saves("qol-ps3-meter-questSummary", undefined, "/ps3", { questSummary: false });
  await t.group("guide");
  await t.refused("qol-ps3-bounty-size", "large", "/ps3", [503, { error: "These PlayStation 3 options are not available yet." }], "Could not save the PlayStation 3 options: These PlayStation 3 options are not available yet.");
  await t.saves("qol-ps3-bounty-popups", undefined, "/ps3", { popups: false });
  check("no sounds while the popups are off, the size stays", !(await t.has("#qol-ps3-bounty-popupSound")) && !(await t.has("#qol-ps3-bounty-goldSound")) && await t.has("#qol-ps3-bounty-size"));

  // the filter
  await t.page.click("#qol-ps3-only");
  check("Works on my PS3: no group without a marked option", J(Object.keys(await t.words())) === J(["combat", "meter", "chat", "guide", "quest", "keys", "controls", "look"]), J(await t.words()));
  check("only marked rows", !(await marks()).some((m) => m.endsWith("PC only")) && await t.has("#qol-dn-multiHit") && await t.has("#qol-cb-style") && !(await t.has("#qol-telemetry")) && !(await t.has("#qol-controller")) && !(await t.has(".qol-in-game")));
  check("the keys a PS3 listens to stay", await t.has("#qol-key-retire-key") && await t.has("#qol-key-skip-wait-key") && await t.has("#qol-ps3-bounty-menuButton") && !(await t.has("#qol-key-remote-talk-key-1")) && !(await t.has("#qol-key-open-the-panel")));
  s.keys.talkKeys = ["F1", null, null, null, null];
  await t.goto();
  check("the filter is remembered", await t.value("qol-ps3-only"));
  await t.group("keys");
  const sent = await t.set("qol-keys-save");
  check("Save keys still sends the hidden ones", J(sent[0][1].talkKeys) === J(["F1", null, null, null, null]), J(sent));
  await t.page.click("#qol-ps3-only");
  await t.group("data");
  await t.goto();
  check("and off once turned off", !(await t.value("qol-ps3-only")) && await t.has("#qol-telemetry"));
  await t.goto("#game-options-ps3");
  await t.page.waitForTimeout(150);
  check("#game-options-ps3 turns it on, away from a group without anything", (await t.value("qol-ps3-only")) && (await t.shown("#qol-ps3")) && (await t.current()) === "combat", await t.current());
}];

PARTS.ps3Skip = [{ on: ["skipCompleteWait", "quickRetire"], ps3: PS3(), keys: { retireKey: "Ctrl+R", retireOnDeath: "health", retireCarts: 1, skipWaitKey: null, talkKeys: [null, null, null, null, null] } }, async (t) => {
  const { check, s } = t;
  const id = "qol-ps3-buttons-skipButton";
  await t.goto("#game-options-quest");
  check("under its switch, PS3 only", J(await t.controls("#qol-row-skipCompleteWait .qol-sub")) === J([id]) && (await t.text("#" + id + "-name")) === "Skip button PS3 only", await t.text("#qol-row-skipCompleteWait"));
  check("its line", (await t.text("#qol-row-" + id + " .qol-desc")) === "With a button chosen, the wait is skipped when you press it, no longer by itself.", await t.text("#qol-row-" + id + " .qol-desc"));
  check("the choices", J(await t.options(id)) === J([["none", "None"], ["l3", "L3"], ["r3", "R3"], ["select", "Select"], ["start", "Start"]]) && (await t.value(id)) === "none");
  for (const v of ["l3", "r3", "select", "start", "none"]) await t.saves(id, v, "/ps3", { skipButton: v }, SAVED("PlayStation 3"));
  check("it counts from a change of land too", (await t.result(id)) === "Saved, from your next login or change of land");
  await t.refused(id, "l3", "/ps3", [503, { error: "These PlayStation 3 options are not available yet." }], "Could not save the PlayStation 3 options: These PlayStation 3 options are not available yet.");
  const row = await t.text("#qol-row-skipCompleteWait");
  check("no text says the PS3 always skips", row.includes("On the PS3 it skips by itself. If you set a skip-wait key under Keys, press R3 + Select instead; if you choose a skip button below, press that.") && row.includes("Skip-wait key: none.") && !row.includes("always skips"), row);
  check("retire at zero health, and the text says so", (await t.value("qol-retire-mode")) === "health" && (await t.text("#qol-row-quickRetire")).includes("By itself when you cart or at zero health, as you choose below."));
  check("the keys' texts", (await t.text("#qol-keys")).includes("The PS3 has its own buttons: see Quick retire") && (await t.text("#qol-keys")).includes("No key: a PC always skips."));
  await t.page.focus("#" + id);
  await t.page.keyboard.press("ArrowDown");
  await t.idle();
  check("with the keyboard, the focus stays", s.ps3.buttons.skipButton === "l3" && (await t.page.evaluate(() => document.activeElement.id)) === id, s.ps3.buttons.skipButton);
  check("the label names the control", (await t.page.$eval("#" + id, (n) => n.labels.length)) === 1);
  await t.set("qol-skipCompleteWait");
  check("folded away while the switch is off", !(await t.has("#" + id)) && (await t.text("#qol-row-skipCompleteWait .qol-folded")) === "Turn it on for 1 more option.");
  s.ps3 = Object.assign(PS3(), { player: false });
  s.on = ["skipCompleteWait"];
  await t.goto("#game-options-quest");
  check("not for a PC player", !(await t.has("#" + id)) && (await t.text("#qol-row-skipCompleteWait")).includes("No key: always skips."));
}];

PARTS.ps3Buttons = [{ ps3: PS3(), rebind: { select: { pad: "default", key: "q" }, l3: { pad: "default", key: "none" }, r3: { pad: "start", key: "wheel_up" } } }, async (t) => {
  const { check, s } = t;
  const NOTE = "Do you play on a PC too? Until you change one of these, here or in the game, each PC keeps its own choice. After that, every PC uses what is saved on your account.";
  await t.goto("#game-options-controls");
  await t.page.click("#qol-ps3-only");
  await t.group("controls");
  const pads = ["select", "l3", "r3"].map((r) => "qol-rb-" + r + "-pad");
  check("Works on my PS3: only the three buttons", J(await t.controls(PANEL + "controls")) === J(pads), J(await t.controls(PANEL + "controls")));
  let same = true;
  for (const id of pads) same = same && J(await t.options(id)) === J(PADS);
  check("all 18 choices", same);
  const text = await t.text(PANEL + "controls");
  check("no word of keys and mouse buttons", !/key|mouse/i.test(text.replace(/Until you change.*$/, "")), text);
  check("our own pairs stay", text.includes("Button pairs such as L3 + Select or L3 + R3 stay where they are on the PS3."));
  check("the per-PC note, in words for a PS3 player", (await t.text(".qol-rebind-note")) === NOTE && !text.includes("Until you change these here"), await t.text(".qol-rebind-note"));
  await t.saves("qol-rb-l3-pad", "dpad_up", "/rebind", { select: { pad: "default" }, l3: { pad: "dpad_up" }, r3: { pad: "start" } }, SAVED("Button change"));
  check("the PC's keys stay as they were", J(s.rebind) === J({ select: { pad: "default", key: "q" }, l3: { pad: "dpad_up", key: "none" }, r3: { pad: "start", key: "wheel_up" } }), J(s.rebind));
  check("the note goes once stored", !(await t.has(".qol-rebind-note")));
  await t.refused("qol-rb-r3-pad", "none", "/rebind", [400, { error: "no" }], "Could not save the button change options: no");
  // two quick changes: the second body has the first one, still no key
  const answer = t.fake.hold();
  const n = t.puts.length;
  await t.page.selectOption("#qol-rb-select-pad", "l1");
  await t.page.selectOption("#qol-rb-r3-pad", "none");
  answer();
  await t.page.waitForFunction(() => ["select", "r3"].every((r) => !document.getElementById("qol-rb-" + r + "-pad").disabled));
  check("two quick changes", J(t.puts.slice(n)) === J([["/rebind", { select: { pad: "l1" }, l3: { pad: "dpad_up" }, r3: { pad: "start" } }], ["/rebind", { select: { pad: "l1" }, l3: { pad: "dpad_up" }, r3: { pad: "none" } }]]), J(t.puts.slice(n)));

  await t.page.click("#qol-ps3-only");
  check("without the filter: the PC's rows too", (await t.controls("#qol-rb-options")).length === 6 && await t.has("#qol-controller"));
  await t.saves("qol-rb-l3-pad", "default", "/rebind", { select: { pad: "l1" }, l3: { pad: "default" }, r3: { pad: "none" } });
  await t.saves("qol-rb-l3-key", "f", "/rebind", { select: { pad: "l1", key: "q" }, l3: { pad: "default", key: "f" }, r3: { pad: "none", key: "wheel_up" } }, SAVED("Controller and key rebinds"));

  // the notes of the other options
  for (const g of ["chat", "look"]) check(g + ": the same note", (await t.text(PANEL + g + " .qol-extra-note")) === NOTE, await t.text(PANEL + g + " .qol-extra-note"));
  await t.group("chat");
  await t.saves("qol-cb-style", "boxes", "/chat", { style: "boxes" });
  check("and gone once stored", !(await t.has(".qol-extra-note")));
}];

PARTS.ps3Today = [{ today: true, ps3: PS3_TODAY(), on: ["damageNumbers", "skipCompleteWait", "quickRetire"] }, async (t) => {
  const { check, s } = t;
  await t.goto("#game-options-quest");
  const quest = await t.text(PANEL + "quest");
  check("no skip button", !(await t.has("#qol-ps3-buttons-skipButton")) && !(await t.has("#qol-row-skipCompleteWait .qol-sub")));
  check("the texts of then", quest.includes("By itself only when you cart, not at zero health.") && quest.includes("On the PS3: always, or with R3 + Select when a skip-wait key is set under Keys.") && quest.includes("No key: always skips."), quest);
  check("Extra small is not on the PS3 yet", (await t.text("#qol-row-damageNumbers")).includes("On the PS3 the size Extra small shows as Small.") && !(await t.text("#qol-row-damageNumbers")).includes("no list is written"));
  check("PC only on what the PS3 does not have", J(await t.page.$$eval(".qol-mark.is-pc", (n) => n.filter((x) => x.closest(".qol-item")).map((x) => x.closest(".qol-name").textContent)))
    === J(["Multi-hit numbers PC only", "Weak-spot star PC only", "Raw and element apart PC only", "Show move id PC only", "Chat style PC only"]));
  check("the keys' texts", (await t.text("#qol-keys")).includes("The PS3's buttons are fixed: see Quick retire") && (await t.text("#qol-keys")).includes("No key: always skip."));
  check("no Game text rows, still named under what only the game has", !(await t.has("[id^=qol-text-]")) && (await t.text(PANEL + "look .qol-in-game")) === "On a PC, o" + LOOK_TODAY, await t.text(PANEL + "look .qol-in-game"));
  check("the per-PC notes of then", (await t.page.$$eval(".qol-extra-note, .qol-rebind-note", (n) => n.length === 5 && n.every((x) => x.textContent === "Until you change these here or in the game, each PC keeps its own choice."))));
  check("no marks in Controls", !(await t.has(PANEL + "controls .qol-mark")) && !(await t.has(PANEL + "controls .qol-on-ps3")));
  await t.group("controls");
  const none = { pad: "default", key: "none" };
  await t.saves("qol-rb-l3-pad", "r1", "/rebind", { select: none, l3: { pad: "r1", key: "none" }, r3: none }, SAVED("Controller and key rebinds"));
  await t.page.click("#qol-ps3-only");
  check("Works on my PS3: the groups of then", J(Object.keys(await t.words())) === J(["combat", "meter", "chat", "guide", "quest", "keys", "look"]), J(await t.words()));
  check("and no option it does not have", !(await t.has("#qol-dn-multiHit")) && !(await t.has("#qol-cb-style")) && !(await t.has("#qol-rb-options")));
  // the new API while the server still lacks the PS3 column: a PC player's new rows, the PS3's texts of then
  s.today = false;
  await t.goto("#game-options-look");
  check("the new API without ps3.buttons: no Game text for the PS3", !(await t.has("[id^=qol-text-]")) && !(await t.has("#qol-rb-options")));
  await t.page.click("#qol-ps3-only");
  check("but for the PC, without a mark", (await t.has("#qol-text-preset")) && !(await t.has("#qol-text-preset-name .qol-mark")));
}];

// nothing of the open group passes the window, its selects are easy to hit on a phone
async function fits(t, label, group) {
  const bad = await t.page.$$eval(PANEL + group + " *", (n) => n.filter((e) => e.offsetParent && (e.getBoundingClientRect().right > innerWidth + 1
    || (innerWidth < 600 && e.tagName === "SELECT" && e.getBoundingClientRect().height < 43.5))).map((e) => e.tagName + "#" + e.id));
  t.check(label + ": fits, and is easy to hit on a phone", (await t.shown(PANEL + group)) && !bad.length, bad.join(" "));
}

PARTS.guideShow = [{ stable: "v1.52", ps3: PS3() }, async (t) => {
  const { check, s } = t;
  const id = "qol-guide-show", ROW = "#qol-row-" + id;
  const LOCK = "Switch to a pre-release patch (v1.53-pre2 or newer) to try this";
  s.ps3.player = false;
  for (const width of [1280, 375]) {
    const at = " (" + width + " px)";
    s.slot = false;
    s.guide = { mode: "auto", size: "normal", show: "always" };
    await t.goto("#game-options-pre", width);
    check("on Stable: alone under Being tested, greyed out" + at, (await t.current()) === "pre" && J(await t.controls(PANEL + "pre")) === J([id]) && !(await t.page.isEnabled("#" + id)) && (await t.words()).pre === "locked", J(await t.words()));
    check("it says what to do" + at, (await t.text(ROW + " .qol-locked")) === LOCK && (await t.text("#" + id + "-name")) === "Guide window: Show" && (await t.text(PANEL + "pre .qol-pre-note")) === "These work only on a pre-release patch on the Test land.", await t.text(ROW));
    check("the choices, Always first" + at, J(await t.options(id)) === J([["always", "Always"], ["brief", "A few seconds"]]) && (await t.value(id)) === "always");
    check("the help" + at, (await t.text(ROW + " .qol-desc")) === "A few seconds: when you arrive in town and on a new step, then it fades away.");
    await t.page.focus(ROW + " .help-tip");
    await t.page.keyboard.press("Enter");
    check("more behind ?, by keyboard" + at, (await t.shown("#" + id + "-more")) && (await t.text("#" + id + "-more")).includes("for 8 seconds, then nothing until") && (await t.text("#" + id + "-more")).endsWith("Needs client patch v1.53-pre2 or newer"));
    await fits(t, "Being tested" + at, "pre");
    await t.group("guide");
    check("its own group points there" + at, J(await t.controls(PANEL + "guide")) === J(["qol-guide-mode", "qol-guide-size"]) && (await t.text(PANEL + "guide .qol-tested")) === "Some of this group is being tested: see Being tested.");

    s.slot = true;
    await t.page.evaluate(() => document.dispatchEvent(new CustomEvent("hvmhfz:patch-channel", { detail: { channel: "pre:mods" } })));
    await t.page.waitForFunction((x) => !document.getElementById(x).disabled, id);
    await t.group("pre");
    check("on the test patch: usable, no lock" + at, !(await t.has(ROW + " .qol-locked")) && !(await t.words()).pre, J(await t.words()));
    await t.saves(id, "brief", "/guide", { show: "brief" }, SAVED("Guide window"));
    check("mode and size stay" + at, J(s.guide) === J({ mode: "auto", size: "normal", show: "brief" }), J(s.guide));
    await t.refused(id, "always", "/guide", [400, { error: "no" }], "Could not save the guide window options: no");
    await t.page.focus("#" + id);
    await t.page.keyboard.press("ArrowUp");
    await t.page.waitForFunction(() => document.getElementById("qol-note").textContent.includes("saved"));
    check("the keyboard changes it, and the focus stays" + at, s.guide.show === "always" && (await t.page.evaluate(() => document.activeElement.id)) === id, J(s.guide));
  }

  s.ps3.player = true;
  await t.goto("#game-options-pre");
  check("a PS3 player: PC only", (await t.text("#" + id + "-name")) === "Guide window: Show PC only");
  await t.page.click("#qol-ps3-only");
  check("Works on my PS3: not there, and nothing points to it", !(await t.has("#" + id)) && !(await t.shown("#qol-tab-pre")) && !(await t.has(".qol-tested")));
  await t.page.click("#qol-ps3-only");
  s.ps3.player = false;

  for (const stable of ["v1.53", "v1.60", null]) {
    s.stable = stable;
    for (s.slot of [false, true]) {
      await t.goto("#game-options-guide");
      check("stable " + stable + ": under Guide size, usable", J(await t.controls("#qol-guide-options")) === J(["qol-guide-size", id]) && (await t.text("#" + id + "-name")) === "Show" && (await t.page.isEnabled("#" + id)) && !(await t.shown("#qol-tab-pre")));
    }
  }
  await t.set("qol-guide-mode", "off");
  check("window off: folded away with the size", !(await t.has("#" + id)) && (await t.text(PANEL + "guide .qol-folded")) === "Turn it on for 2 more options.");
  s.guide = { mode: "auto", size: "normal" };
  for (s.stable of ["v1.52", "v1.53"]) {
    await t.goto("#game-options-guide");
    check("an API without the field, stable " + s.stable + ": no row", J(await t.controls(PANEL + "guide")) === J(["qol-guide-mode", "qol-guide-size"]) && !(await t.shown("#qol-tab-pre")) && !(await t.has(".qol-tested")));
  }
}];

PARTS.ps3Window = [{ ps3: PS3_WINDOW() }, async (t) => {
  const { check, s } = t;
  const id = "qol-ps3-meter-bountyStyle", ROW = "#qol-row-" + id;
  for (const width of [1280, 375]) {
    const at = " (" + width + " px)";
    s.ps3 = PS3_WINDOW();
    await t.goto("#game-options-guide", width);
    const rows = await t.controls(PANEL + "guide");
    check("right after the bounty size, PS3 only" + at, rows.indexOf(id) === rows.indexOf("qol-ps3-bounty-size") + 1 && rows.includes(id) && (await t.text("#" + id + "-name")) === "Bounty window PS3 only", J(rows));
    check("Cards first, and one line of help" + at, J(await t.options(id)) === J([["cards", "Cards"], ["board", "Quest board"]]) && (await t.value(id)) === "cards" && (await t.text(ROW + " .qol-desc")) === "How the bounties beside the Start menu and their popups look.");
    await t.saves(id, "board", "/ps3", { bountyStyle: "board" }, SAVED("PlayStation 3"));
    check("it counts from a change of land too" + at, (await t.result(id)) === "Saved, from your next login or change of land");
    await t.refused(id, "cards", "/ps3", [503, { error: "no" }], "Could not save the PlayStation 3 options: no");
    await t.page.focus("#" + id);
    await t.page.keyboard.press("ArrowUp");
    await t.page.waitForFunction(() => document.getElementById("qol-note").textContent.includes("saved"));
    check("the keyboard changes it, and the focus stays" + at, s.ps3.meter.bountyStyle === "cards" && (await t.page.evaluate(() => document.activeElement.id)) === id, J(s.ps3.meter));
    await fits(t, "Guide & Bounties" + at, "guide");
  }
  await t.page.click("#qol-ps3-only");
  check("it works on a PS3", await t.has("#" + id));
  await t.page.click("#qol-ps3-only");
  s.ps3.player = false;
  await t.goto("#game-options-guide");
  check("nothing without a PS3", !(await t.has("#" + id)));
  s.ps3 = PS3();
  await t.goto("#game-options-guide");
  check("an API that does not send it: no row, the size stays", !(await t.has("#" + id)) && await t.has("#qol-ps3-bounty-size"));
}];

PARTS.phone = [{ on: FEATURES.map((f) => f[1]), unknown: true, ps3: PS3_WINDOW(), viewport: { width: 375, height: 812 } }, async (t) => {
  t.s.ps3.camera.freeCamera = true;
  t.s.keys.retireOnDeath = "cart";
  const wide = () => t.page.$$eval("#content *", (n) => n.filter((e) => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1 && !e.closest(".tabs")).slice(0, 5).map((e) => e.tagName + "#" + e.id + "." + e.className));
  for (const pre of ["off", "locked"]) {
    t.s.pre = pre;
    await t.goto();
    for (const g of GROUPS.concat("more", pre === "locked" ? "pre" : [])) {
      if (!(await t.shown("#qol-tab-" + g))) continue;
      await t.group(g);
      await t.page.$$eval(PANEL + g + " .help-tip", (n) => n.forEach((x) => x.click()));
      const out = await wide();
      t.check(g + " (" + pre + "): nothing passes 375 px", !out.length, out.join(" "));
      const low = await t.page.$$eval(PANEL + g + " select, " + PANEL + g + " .qol-label:has(input), " + PANEL + g + " .qol-key button, #qol-keys-save, #qol-tab-" + g, (n) => n.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 43.5).map((x) => x.id || x.textContent));
      t.check(g + " (" + pre + "): controls are 44 px high", !low.length, low.join(" "));
    }
  }
  for (const other of ["#roads", "#client-patch"]) {
    await t.goto(other);
    await t.page.waitForTimeout(200);
    const out = await wide();
    t.check(other + ": nothing passes 375 px", !out.length, out.join(" "));
  }
}];

async function runPart(name) {
  const [options, body] = PARTS[name];
  const fake = create(JSON.parse(JSON.stringify(options)));
  const context = await browser.newContext({ viewport: options.viewport || { width: 1280, height: 900 }, locale: "en-US", reducedMotion: "reduce" });
  await fake.route(context);
  const t = tools(name, context, fake);
  const start = Date.now();
  try { await body(t); } catch (e) { failures.push(name + " crashed: " + e.stack.split("\n").filter((l) => !/node_modules|node:/.test(l)).slice(0, 5).join(" ")); }
  if (t.errors.length) failures.push(name + ": page errors: " + t.errors.join("; "));
  await context.close();
  console.log(name + " (" + ((Date.now() - start) / 1000).toFixed(1) + " s)");
}

(async () => {
  const asked = process.argv.slice(2);
  if (asked.includes("--list")) { console.log(Object.keys(PARTS).join("\n")); return; }
  const unknown = asked.filter((a) => !PARTS[a]);
  if (unknown.length) { console.error("no such part: " + unknown.join(", ")); process.exit(2); }
  const LONG = ["ps3", "phone", "oldLinks", "links", "pre", "landing"];
  // the longest first, so the three lanes end together
  const todo = asked.length ? asked : LONG.concat(Object.keys(PARTS).filter((p) => !LONG.includes(p)));
  site = await serve();
  browser = await chromium.launch();
  const lane = async () => { for (let p = todo.shift(); p; p = todo.shift()) await runPart(p); };
  await Promise.all([lane(), lane(), lane()]);
  await browser.close();
  site.close();
  if (failures.length) { console.log("FAIL\n- " + failures.join("\n- ")); process.exit(1); }
  console.log("account qol card OK");
})();
