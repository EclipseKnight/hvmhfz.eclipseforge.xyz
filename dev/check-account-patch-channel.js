#!/usr/bin/env node
/* Checks the "Client patch" box on the account page (js/account-patch-channel.js) in headless Chromium against a
   fake API with the shape of GET/PUT /api/account/patch-channel (several slots, characters, notes):

   - the box is on the Client patch tab and loads when that tab opens; it is hidden when the endpoint is missing (404) or
     fails (500), and the tab says it could not be loaded;
   - a plain user sees the characters (version, "pre-release", when seen; "not seen yet"), the published slots with
     their notes, and the one choice (Stable + one button per slot, Stable marked, the Test-land warning); there is
     no "Join the playtest" switch any more;
   - a plain user's first pre-release click shows the explanation (Test land only, nothing saved, no normal lands, switch
     back, Playtester role lost again on Stable) and sends nothing; "Cancel" sends nothing; "I understand" PUTs
     {"channel": "pre:<slot>", "confirm": true}, shows the API's message and marks the slot; the next pre-release click
     and Stable need no confirmation; a stale page whose PUT answers 409 shows the explanation too;
   - "No pre-release is out right now." with no slots (and no choice); "Could not load the pre-releases." when slotsAvailable is false;
   - a tester sees the choice (Stable + one button per slot, current one aria-pressed) and the owner's Test-land text
     next to it; a click PUTs {"channel": "pre:<slot>"}, shows the API's message and moves the mark, and it
     survives a reload; a slot that is not published shows as "(not out: you get stable)";
   - a 403 refusal shows the API's message as an error and leaves the mark where it was;
   - the box refreshes by itself (fake clock, no reload): the GET repeats every 20 seconds while the page is visible; when
     the server put the account back on Stable the box shows Stable marked and the notice "Your account was switched back
     to Stable (you joined a normal land on a pre-release patch)", and the Game options card is asked again; a choice
     made by the player shows no notice; nothing is fetched while the page is hidden, and the box refreshes at once when
     it is visible again or gets focus; a failing refresh keeps the box; a refresh leaves an open confirmation alone;
   - a slot with "private": true is marked "Private test", needs no confirmation and gives no role, while an ordinary slot
     still asks; when it is taken away the box shows Stable, nothing of the slot, and a notice that is true;
   - no horizontal overflow at 375px, no page errors.

     NODE_PATH=/root/work/pw-tools/node_modules node dev/check-account-patch-channel.js [part...]

   Parts (three at a time): unavailable, user, confirm, no-slots, tester, not-out, private, refresh, phone. SHOTS=<folder>: pictures of the private part.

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
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
});

const jwt = (exp) => "e30." + Buffer.from(JSON.stringify({ exp })).toString("base64url") + ".x";
const TOKEN = jwt(4102444800);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
const failures = [];
const check = (label, ok, detail) => { if (!ok) failures.push(label + (detail ? ": " + detail : "")); };

const SLOTS = [
  { slot: "balance", version: "v1.21-pre1", notes: ["Weapon tuning"], published: "2026-11-09T18:00:00Z" },
  { slot: "mods", version: "v1.21-pre2", notes: ["Quick retire", "Skip wait"], published: "2026-11-09T21:15:37Z" }
];
const CHARS = [
  { id: 5, name: "Hunter", clientPatch: 12102, clientPatchName: "v1.21-pre2", clientPatchSeenAt: "2026-11-09T22:00:00Z" },
  { id: 6, name: "Old<b>Guy</b>", clientPatch: 120, clientPatchName: "v1.20", clientPatchSeenAt: "2026-11-08T10:30:00Z" },
  { id: 7, name: "Fresh", clientPatch: null, clientPatchName: null, clientPatchSeenAt: null },
  { id: 8, name: "Ahead", clientPatch: 121, clientPatchName: "v1.21", clientPatchSeenAt: "2026-11-09T08:00:00Z" }
];

// mode: "user" (not eligible until it confirms a pre-release), "missing" (404), "broken" (500), "old" (API before slots), "tester";
// state.slots, state.slotsAvailable; state.role (a confirmed player holds the Playtester role, default false);
// state.stale (GET says no confirmation is needed, the PUT still asks for it)
async function open(browser, base, mode, state, width, clock) {
  const page = await browser.newPage({ viewport: { width: width || 1280, height: 900 }, locale: "en-US" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (clock) await page.clock.install();
  await page.addInitScript((t) => localStorage.setItem("hvmhfz.token", t), TOKEN);
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
  await page.route("https://api.hvmhfz.eclipseforge.xyz/**", (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const p = new URL(req.url()).pathname;
    const reply = (status, body) => route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
    if (p === "/api/account/patch-channel") {
      if (mode === "missing") return reply(404, { message: "Not found" });
      if (mode === "broken") return reply(500, { message: "boom" });
      if (mode === "old" && req.method() === "GET") return reply(200, { channel: "pre", eligible: true });
      if (req.method() === "GET" && state.fail === true) return reply(500, { message: "boom" });
      if (req.method() === "GET") {
        state.gets = (state.gets || 0) + 1;
        const slot = state.channel.startsWith("pre:") ? state.channel.slice(4) : null;
        return reply(200, { channel: state.channel, slot, eligible: mode === "tester" || state.role === true,
          confirmationRequired: !(mode === "tester" || state.role === true || state.stale === true), slotsAvailable: state.slotsAvailable !== false,
          slots: state.slotsAvailable === false ? [] : state.slots, characters: state.characters || CHARS, currentPatch: "v1.20" });
      }
      if (req.method() === "PUT") {
        const body = JSON.parse(req.postData());
        state.puts.push(body);
        if (state.refuse) return reply(403, { message: "Your account cannot use the pre-release patch." });
        const closed = state.slots.some((s) => s.private === true && "pre:" + s.slot === body.channel);
        if (body.channel !== "stable" && mode !== "tester" && state.role !== true && !closed) {
          if (body.confirm !== true) return reply(409, { message: "Pre-release patches play only on the Test land.", confirmationRequired: true });
          state.role = true;
        }
        state.channel = body.channel;
        return reply(200, { channel: state.channel, slot: body.channel === "stable" ? null : body.channel.slice(4), eligible: true,
          message: body.channel === "stable" ? "Stable patch on from your next launcher login." : "Pre-release " + body.channel.slice(4) + " on from your next launcher login." });
      }
    }
    if (p === "/api/account") return reply(200, { name: "author", roles: ["ROLE_USER"], characters: 0, lastLogin: null });
    if (p === "/api/account/qol") state.qolGets = (state.qolGets || 0) + 1;
    if (p === "/api/account/qol") return reply(200, { features: [], flags: 0, takesEffect: "next login" });
    if (p.startsWith("/api/public/")) return reply(200, []);
    return reply(200, p.endsWith("/distributions") ? { global: [], targeted: [] } : []);
  });
  await page.goto(base + "/account.html#client-patch");
  // #client-patch is the Client patch part of the Game setup tab
  await page.waitForSelector("#panel-game-setup #client-patch", { timeout: 5000 });
  await page.waitForTimeout(600);
  return { page, errors };
}

const marked = (page) => page.$$eval("#patch-channel-choices [data-channel]", (n) => n.filter((b) => b.classList.contains("is-on") && b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.channel));
const J = JSON.stringify;

// every part has pages and an account of its own; three run at a time, or only the ones named on the command line
const PARTS = {};
PARTS["unavailable"] = async (browser, base) => {
  // An API without the endpoint, or a broken one: the box stays hidden.
  // An API from before slots ({channel, eligible} only) too: its answer would show a wrong picture.
  for (const mode of ["missing", "broken", "old"]) {
    const { page, errors } = await open(browser, base, mode, { channel: "stable", puts: [], slots: SLOTS });
    check("box hidden for " + mode, !(await page.isVisible("#patch-channel-panel")));
    check("the Client patch part says it could not load (" + mode + ")", await page.isVisible("#patch-channel-off"));
    check("no page errors for " + mode, !errors.length, errors.join("; "));
    await page.close();
  }
};

PARTS["user"] = async (browser, base) => {
  // A plain user: information only, no switch.
  {
    const { page, errors } = await open(browser, base, "user", { channel: "stable", puts: [], slots: SLOTS });
    check("box shown for a plain user", await page.isVisible("#patch-channel-panel") && !(await page.isVisible("#patch-channel-off")));
    check("heading", (await page.textContent("#patch-channel-panel h2")) === "Client patch");
    const chars = await page.$$eval("#patch-chars li", (n) => n.map((x) => x.textContent));
    check("character: pre-release build", chars[0] === "Hunter: v1.21-pre2, pre-release, 9 Nov, 22:00 UTC", J(chars));
    check("character: current release, no pre-release", chars[1] === "Old<b>Guy</b>: v1.20, 8 Nov, 10:30 UTC", J(chars));
    check("character: not seen", chars[2] === "Fresh: not seen yet", J(chars));
    check("character: newer than current is pre-release", chars[3].startsWith("Ahead: v1.21, pre-release, "), J(chars));
    check("API text not parsed as HTML", (await page.$$("#patch-chars b")).length === 0);
    const slots = await page.textContent("#patch-slots");
    check("slot lines", slots.includes("Pre-release available: v1.21-pre2 (mods)") && slots.includes("Pre-release available: v1.21-pre1 (balance)"), slots);
    check("notes", slots.includes("What you are testing:") && (await page.$$eval("#patch-slots .patch-notes li", (n) => n.map((x) => x.textContent))).join("|") === "Weapon tuning|Quick retire|Skip wait");
    check("choice shown for a plain user, Stable marked", await page.isVisible("#patch-switch")
      && J(await page.$$eval("#patch-channel-choices [data-channel]", (n) => n.map((b) => b.dataset.channel))) === J(["stable", "pre:balance", "pre:mods"])
      && J(await marked(page)) === J(["stable"]));
    check("no playtest switch and no not-eligible line", (await page.$$("#playtest-box, #playtest-toggle, #patch-not-eligible")).length === 0);
    check("confirmation hidden at first", !(await page.isVisible("#patch-confirm")));
    check("no page errors (user)", !errors.length, errors.join("; "));
    await page.close();
  }
};

PARTS["confirm"] = async (browser, base) => {
  // The first pre-release choice of a plain user: explanation, cancel, "I understand", then no more questions.
  {
    const st = { channel: "stable", puts: [], slots: SLOTS, role: false };
    const { page, errors } = await open(browser, base, "user", st);
    await page.click('[data-channel="pre:mods"]');
    check("explanation shown, nothing sent", await page.isVisible("#patch-confirm") && st.puts.length === 0 && st.channel === "stable", J(st.puts));
    const text = await page.textContent("#patch-confirm");
    check("explanation text", ["only on the Test land", "nothing you do there is saved", "cannot play on the normal lands", "Switch back to Stable any time",
      "the server switches you back", "Playtester", "You lose that again as soon as you are back on Stable"].every((t) => text.includes(t)), text);
    check("buttons", (await page.textContent("#patch-confirm-ok")) === "I understand" && (await page.textContent("#patch-confirm-cancel")) === "Cancel");
    check("mark still on stable while asking", J(await marked(page)) === J(["stable"]));
    await page.click("#patch-confirm-cancel");
    check("cancel hides it and sends nothing", !(await page.isVisible("#patch-confirm")) && st.puts.length === 0);

    await page.click('[data-channel="pre:mods"]');
    await page.click("#patch-confirm-ok");
    await page.waitForFunction(() => /Pre-release mods on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
    check("I understand PUTs the channel with confirm", J(st.puts) === J([{ channel: "pre:mods", confirm: true }]), J(st.puts));
    check("API message shown, slot marked, explanation gone", (await page.textContent("#patch-channel-note")) === "Pre-release mods on from your next launcher login."
      && J(await marked(page)) === J(["pre:mods"]) && !(await page.isVisible("#patch-confirm")));
    check("role granted by that one call", st.role === true);

    await page.click('[data-channel="stable"]');
    await page.waitForFunction(() => /Stable patch on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
    await page.click('[data-channel="pre:balance"]');
    await page.waitForFunction(() => /Pre-release balance on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
    check("later choices need no confirmation", J(st.puts) === J([{ channel: "pre:mods", confirm: true }, { channel: "stable" }, { channel: "pre:balance" }]) && !(await page.isVisible("#patch-confirm")), J(st.puts));
    check("no page errors (confirm)", !errors.length, errors.join("; "));
    await page.close();

    // Stable never asks, even before the first confirmation.
    const s2 = { channel: "pre:mods", puts: [], slots: SLOTS, role: false };
    const o = await open(browser, base, "user", s2);
    await o.page.click('[data-channel="stable"]');
    await o.page.waitForFunction(() => /Stable patch on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
    check("Stable sends no confirm", J(s2.puts) === J([{ channel: "stable" }]) && !(await o.page.isVisible("#patch-confirm")), J(s2.puts));
    await o.page.close();

    // A stale page (the GET said no confirmation needed): the 409 shows the explanation, and confirming works.
    const s3 = { channel: "stable", puts: [], slots: SLOTS, role: false, stale: true };
    const t = await open(browser, base, "user", s3);
    await t.page.click('[data-channel="pre:mods"]');
    await t.page.waitForSelector("#patch-confirm:not([hidden])", { timeout: 5000 }).catch(() => {});
    check("409 shows the explanation, no error", await t.page.isVisible("#patch-confirm") && !(await t.page.isVisible("#patch-channel-alert"))
      && J(await marked(t.page)) === J(["stable"]) && !(await t.page.isDisabled('[data-channel="pre:mods"]')));
    await t.page.click("#patch-confirm-ok");
    await t.page.waitForFunction(() => /Pre-release mods on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
    check("409 then confirm", J(s3.puts) === J([{ channel: "pre:mods" }, { channel: "pre:mods", confirm: true }]) && s3.channel === "pre:mods", J(s3.puts));
    await t.page.close();
  }
};

PARTS["no-slots"] = async (browser, base) => {
  // No slot out, and the slot list not loadable.
  {
    const a = await open(browser, base, "user", { channel: "stable", puts: [], slots: [] });
    check("no pre-release text", (await a.page.textContent("#patch-slots")) === "No pre-release is out right now.");
    check("no choice when nothing is out", !(await a.page.isVisible("#patch-switch")));
    await a.page.close();
    const b = await open(browser, base, "tester", { channel: "stable", puts: [], slots: [], slotsAvailable: false });
    check("slots unavailable text", (await b.page.textContent("#patch-slots")) === "Could not load the pre-releases.");
    await b.page.close();
    // On a pre-release while the list cannot be read: the choice stays, so the account can go back to Stable.
    const c = await open(browser, base, "tester", { channel: "pre:mods", puts: [], slots: [], slotsAvailable: false });
    check("choice stays with Stable while on a pre-release", J(await c.page.$$eval("#patch-channel-choices [data-channel]", (n) => n.map((x) => x.dataset.channel))) === J(["stable", "pre:mods"]));
    await c.page.close();
  }
};

PARTS["tester"] = async (browser, base) => {
  // A tester.
  const state = { channel: "stable", puts: [], refuse: false, slots: SLOTS };
  const { page, errors } = await open(browser, base, "tester", state);
  check("box shown for a tester", await page.isVisible("#patch-channel-panel"));
  check("switch shown", await page.isVisible("#patch-switch"));
  const warn = (await page.textContent("#patch-warning")).trim();
  check("warning text", warn === "Pre-release patches play only on the Test land, where nothing is saved. They cannot play on normal lands; switch back to Stable to play normally (if you try a normal land, you are switched back automatically).", warn);
  check("warning visible next to the switch", await page.isVisible("#patch-warning")
    && await page.evaluate(() => document.getElementById("patch-warning").previousElementSibling === document.getElementById("patch-channel-choices")));
  const labels = await page.$$eval("#patch-channel-choices [data-channel]", (n) => n.map((b) => b.dataset.channel + ":" + b.textContent.trim()));
  check("choices", J(labels) === J(["stable:Stable", "pre:balance:balance (v1.21-pre1)", "pre:mods:mods (v1.21-pre2)"]), J(labels));
  check("stable marked", J(await marked(page)) === J(["stable"]), J(await marked(page)));

  await page.click('[data-channel="pre:mods"]');
  await page.waitForFunction(() => /Pre-release mods on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
  check("PUT sends pre:mods without confirm (staff are not asked)", J(state.puts) === J([{ channel: "pre:mods" }]) && !(await page.isVisible("#patch-confirm")), J(state.puts));
  check("message shown", (await page.textContent("#patch-channel-note")) === "Pre-release mods on from your next launcher login.", await page.textContent("#patch-channel-note"));
  check("pre:mods marked", J(await marked(page)) === J(["pre:mods"]), J(await marked(page)));

  await page.reload();
  await page.waitForSelector("#patch-channel-panel:not([hidden])", { timeout: 5000 });
  check("choice survives a reload", J(await marked(page)) === J(["pre:mods"]));

  await page.click('[data-channel="pre:balance"]');
  await page.waitForFunction(() => /Pre-release balance on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
  check("other slot marked", J(await marked(page)) === J(["pre:balance"]));

  await page.click('[data-channel="stable"]');
  await page.waitForFunction(() => /Stable patch on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
  check("PUT sends stable", J(state.puts[2]) === J({ channel: "stable" }), J(state.puts));
  check("stable marked again", J(await marked(page)) === J(["stable"]));

  // A 403 refusal: the API's message is shown, the mark stays.
  state.refuse = true;
  await page.click('[data-channel="pre:mods"]');
  await page.waitForSelector("#patch-channel-alert:not([hidden])", { timeout: 5000 }).catch(() => {});
  check("403 message shown", (await page.textContent("#patch-channel-alert")) === "Your account cannot use the pre-release patch.", await page.textContent("#patch-channel-alert"));
  check("mark stays on stable after a refusal", J(await marked(page)) === J(["stable"]));
  check("buttons usable again", !(await page.isDisabled('[data-channel="pre:mods"]')));
  check("no page errors", !errors.length, errors.join("; "));
  await page.close();
};

PARTS["not-out"] = async (browser, base) => {
  // On a slot that is not out: shown and marked, saying what the player gets.
  {
    const st = { channel: "pre:ghost", puts: [], slots: SLOTS };
    const o = await open(browser, base, "tester", st);
    const gone = await o.page.$$eval('#patch-channel-choices [data-channel="pre:ghost"]', (n) => n.map((b) => b.textContent));
    check("unpublished slot shown", J(gone) === J(["ghost (not out: you get stable)"]), J(gone));
    check("unpublished slot marked", J(await marked(o.page)) === J(["pre:ghost"]));
    await o.page.close();
  }
};

PARTS["private"] = async (browser, base) => {
  // The API sends a private slot only to the accounts on its list; 375px, as most people see it.
  const secret = { slot: "secret", version: "v1.30-pre1", notes: ["The new area"], published: "2026-11-09T21:15:37Z", private: true };
  const st = { channel: "stable", puts: [], slots: SLOTS.concat([secret]) };
  const { page, errors } = await open(browser, base, "user", st, 375);
  const marks = await page.$$eval("#patch-slots .patch-slot-out", (n) => n.map((b) => [b.textContent.includes("(secret)"), b.querySelectorAll(".role-badge").length, b.textContent.includes("Private test")]));
  check("only the private slot has the mark", J(marks) === J([[false, 0, false], [false, 0, false], [true, 1, true]]), J(marks));
  check("its button says so", (await page.textContent('#patch-channel-choices [data-channel="pre:secret"]')) === "secret (v1.30-pre1), private test");
  await page.click('#patch-channel-choices [data-channel="pre:secret"]');
  await page.waitForFunction(() => /Pre-release secret on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
  check("private: saved at once, no confirmation", J(st.puts) === J([{ channel: "pre:secret" }]) && !(await page.isVisible("#patch-confirm")), J(st.puts));
  check("private: marked", J(await marked(page)) === J(["pre:secret"]));
  const w = await page.evaluate(() => Math.max.apply(null, Array.from(document.querySelectorAll("#patch-channel-panel *")).map((e) => e.getBoundingClientRect().right)));
  check("private: inside 375px", w <= 375, String(w));
  if (process.env.SHOTS) await page.addStyleTag({ content: "header, nav, [class*=cookie], [class*=consent], [id*=consent] { display: none !important }" });
  if (process.env.SHOTS) await page.locator("#patch-channel-panel").screenshot({ path: path.join(process.env.SHOTS, "account-private-test-375.png") });
  await page.reload();
  await page.waitForSelector("#patch-channel-choices [data-channel]", { timeout: 5000 });
  await page.click('#patch-channel-choices [data-channel="pre:mods"]');
  check("an ordinary slot still asks", (await page.isVisible("#patch-confirm")) && st.puts.length === 1, J(st.puts));
  await page.click("#patch-confirm-cancel");
  // Taken off the list: the next refresh has Stable and no trace of the slot.
  st.channel = "stable"; st.slots = SLOTS;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForFunction(() => !document.getElementById("patch-switched-notice").hidden, null, { timeout: 5000 }).catch(() => {});
  check("taken off: the notice", (await page.textContent("#patch-switched-notice")) === "You are back on Stable: the pre-release you were on is no longer available to you.", await page.textContent("#patch-switched-notice"));
  check("taken off: nothing left of it", !/secret|private/i.test(await page.textContent("#patch-channel-panel")) && J(await marked(page)) === J(["stable"]));
  check("no page errors (private)", !errors.length, errors.join("; "));
  await page.close();
};

PARTS["refresh"] = async (browser, base) => {
  // The box refreshes by itself, without a reload. A fake clock drives the 20 second poll.
  {
    const st = { channel: "pre:mods", puts: [], slots: SLOTS, role: true };
    const { page, errors } = await open(browser, base, "user", st, 1280, true);
    await page.evaluate(() => { window.__sameDocument = 1; });
    const SWITCHED = "Your account was switched back to Stable (you joined a normal land on a pre-release patch).";
    check("starts on the pre-release, no notice", J(await marked(page)) === J(["pre:mods"]) && !(await page.isVisible("#patch-switched-notice")));
    // From here only runFor moves the page's clock, and the count starts right after a refresh: on a busy machine the time
    // the page took to load must not count.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    for (let g = st.gets, n = 0; st.gets === g && n < 25; n++) { await page.clock.runFor(1000); await page.waitForTimeout(50); }
    await page.waitForTimeout(300);
    const g0 = st.gets, q0 = st.qolGets || 0; // Game options loads with the Game setup tab, once
    await page.clock.runFor(19000);
    check("no refresh before 20 seconds", st.gets === g0, st.gets + " vs " + g0);
    await page.clock.runFor(1500);
    await page.waitForTimeout(300);
    check("refresh after 20 seconds", st.gets === g0 + 1, st.gets + " vs " + g0);
    check("same channel: no notice, Game options not reloaded", !(await page.isVisible("#patch-switched-notice")) && (st.qolGets || 0) === q0, st.qolGets + " vs " + q0);

    // The game server puts the account back on Stable (the role goes with it).
    st.channel = "stable"; st.role = false;
    await page.clock.runFor(20000);
    await page.waitForFunction(() => !document.getElementById("patch-switched-notice").hidden, null, { timeout: 5000 }).catch(() => {});
    check("notice shown", (await page.textContent("#patch-switched-notice")) === SWITCHED, await page.textContent("#patch-switched-notice"));
    check("Stable marked without a reload", J(await marked(page)) === J(["stable"]) && (await page.evaluate(() => window.__sameDocument)) === 1);
    check("Game options card asked again", st.qolGets === q0 + 1, st.qolGets + " vs " + q0);
    // Not eligible any more: the next pre-release click asks again.
    await page.click('[data-channel="pre:mods"]');
    check("the next pre-release asks for the confirmation again", await page.isVisible("#patch-confirm") && st.puts.length === 0, J(st.puts));
    // A refresh leaves the open confirmation alone.
    await page.clock.runFor(20000);
    await page.waitForTimeout(300);
    check("refresh leaves an open confirmation alone", await page.isVisible("#patch-confirm"));
    await page.click("#patch-confirm-cancel");

    // A choice made here shows no notice and tells the card.
    st.channel = "stable"; st.role = true;
    const q1 = st.qolGets || 0;
    await page.click('[data-channel="pre:mods"]');
    await page.click("#patch-confirm-ok"); // the page still knows the role is gone
    await page.waitForFunction(() => /Pre-release mods on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
    // the card's GET can land a moment after the note (Game options shares the Game setup tab, so it is always loaded)
    for (let t = 0; t < 20 && (st.qolGets || 0) < q1 + 1; t++) await page.waitForTimeout(100);
    await page.waitForTimeout(150); // and no second one
    check("own choice: no notice, card reloaded", !(await page.isVisible("#patch-switched-notice")) && st.qolGets === q1 + 1, st.qolGets + " vs " + q1);
    await page.click('[data-channel="stable"]');
    await page.waitForFunction(() => /Stable patch on/.test(document.getElementById("patch-channel-note").textContent), null, { timeout: 5000 }).catch(() => {});
    await page.clock.runFor(20000);
    await page.waitForTimeout(300);
    check("own switch to Stable shows no notice", !(await page.isVisible("#patch-switched-notice")));

    // Hidden: nothing is fetched; visible again: refresh at once.
    const hide = (hidden) => page.evaluate((h) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await hide(true);
    await page.waitForTimeout(200);
    const gh = st.gets;
    await page.clock.runFor(70000);
    await page.waitForTimeout(300);
    check("nothing fetched while hidden", st.gets === gh, st.gets + " vs " + gh);
    st.channel = "pre:balance";
    await hide(false);
    await page.waitForFunction(() => document.querySelector('#patch-channel-choices [data-channel="pre:balance"].is-on'), null, { timeout: 5000 }).catch(() => {});
    check("visible again: refresh at once", st.gets === gh + 1 && J(await marked(page)) === J(["pre:balance"]), st.gets + " vs " + gh + " " + J(await marked(page)));
    await page.clock.runFor(20000);
    await page.waitForTimeout(300);
    check("polling resumes", st.gets === gh + 2, st.gets + " vs " + gh);
    st.channel = "pre:mods";
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForFunction(() => document.querySelector('#patch-channel-choices [data-channel="pre:mods"].is-on'), null, { timeout: 5000 }).catch(() => {});
    check("focus refreshes", st.gets === gh + 3 && J(await marked(page)) === J(["pre:mods"]), st.gets + " vs " + gh);

    // A failing refresh keeps the box as it is.
    st.fail = true;
    await page.clock.runFor(20000);
    await page.waitForTimeout(300);
    check("failing refresh keeps the box", await page.isVisible("#patch-channel-panel") && J(await marked(page)) === J(["pre:mods"]));
    check("no page errors (refresh)", !errors.length, errors.join("; "));
    await page.close();
  }
};

PARTS["phone"] = async (browser, base) => {
  // 375px: nothing passes the screen (tester, long notes; the page's own tab strip scrolls sideways, so only the box is measured).
  {
    const st = { channel: "pre:mods", puts: [], slots: [{ slot: "mods", version: "v1.21-pre2", published: "2026-11-09T21:15:37Z",
      notes: ["A very long note without any spaces in it to see whether the box wraps: " + "x".repeat(120), "Short"] }] };
    const m = await open(browser, base, "tester", st, 375);
    const w = await m.page.evaluate(() => ({ right: document.getElementById("patch-channel-panel").getBoundingClientRect().right,
      widest: Math.max.apply(null, Array.from(document.querySelectorAll("#patch-channel-panel *")).map((e) => e.getBoundingClientRect().right)) }));
    check("box and everything in it inside 375px", w.right <= 375 && w.widest <= 375, J(w));
    check("no page errors (375px)", !m.errors.length, m.errors.join("; "));
    await m.page.close();
  }
};

(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  const asked = process.argv.slice(2).filter((name) => PARTS[name]);
  const todo = asked.length ? asked : ["refresh", "confirm"].concat(Object.keys(PARTS).filter((name) => name !== "refresh" && name !== "confirm"));
  const lane = async () => {
    for (let name = todo.shift(); name; name = todo.shift()) {
      try { await PARTS[name](browser, base); } catch (e) { failures.push(name + " crashed: " + e.message); }
    }
  };
  await Promise.all([lane(), lane(), lane()]);
  await browser.close();
  server.close();
  if (failures.length) { console.log("FAIL\n- " + failures.join("\n- ")); process.exit(1); }
  console.log("account patch channel box OK");
})();
