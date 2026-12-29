#!/usr/bin/env node
/* Pictures of the account page's Game setup tab on the checks' fake API (dev/account-qol-fake.js), phone and desktop:

     NODE_PATH=/root/work/pw-tools/node_modules node dev/shots-game-setup.js <folder> [prefix [name,name]]

   Writes <folder>/<prefix><name>-<width>.png. */
"use strict";
const path = require("path");
const { chromium } = require("playwright");
const { create, serve, PS3, PS3_WINDOW } = require("./account-qol-fake.js");

const [folder, prefix = "", only = ""] = process.argv.slice(2);
if (!folder) { console.error("usage: shots-game-setup.js <folder> [prefix [name,name]]"); process.exit(2); }

const some = { on: ["damageNumbers", "damageMeter", "quickRetire", "quickTalk", "trueRaw"], sharpness: true, extraStored: true,
  keys: { retireKey: "Ctrl+R", retireOnDeath: "cart", retireCarts: 2, skipWaitKey: null, talkKeys: ["F1", "F2", null, null, null] } };
const ps3 = Object.assign({}, some, { ps3: PS3(), extraStored: false, on: some.on.concat("skipCompleteWait") });
const SHOTS = [
  ["combat", "#game-options-combat", some],
  ["quest", "#game-options-quest", some],
  ["keys", "#game-options-keys", some],
  ["controls", "#game-options-controls", some],
  ["look", "#game-options-look", some],
  ["ps3-guide", "#game-options-guide", Object.assign({ ps3: PS3() }, some)],
  ["ps3-window", "#game-options-guide", Object.assign({ ps3: PS3_WINDOW() }, some)],
  ["show-stable", "#game-options-pre", Object.assign({}, some, { stable: "v1.52" })],
  ["show-test", "#game-options-pre", Object.assign({}, some, { stable: "v1.52", slot: true, guide: { mode: "auto", size: "normal", show: "brief" } })],
  ["ps3-filter", "#game-options-ps3", Object.assign({ ps3: PS3() }, some)],
  ["ps3-combat", "#game-options-combat", ps3],
  ["ps3-quest", "#game-options-quest", ps3],
  ["ps3-controls", "#game-options-controls", ps3, true],   // true: with "Works on my PS3" on
  ["ps3-controls-all", "#game-options-controls", ps3],
  ["ps3-look", "#game-options-look", ps3],
  ["pre-locked", "#game-options-pre", Object.assign({}, some, { pre: "locked" })],
  ["roads", "#roads", some],
  ["client-patch", "#client-patch", some]
];

(async () => {
  const site = await serve();
  const browser = await chromium.launch();
  const jobs = [1280, 375].flatMap((width) => SHOTS.filter((shot) => !only || only.split(",").includes(shot[0])).map((shot) => [width].concat(shot)));
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const [width, name, hash, options, filter] = job;
      const context = await browser.newContext({ viewport: { width, height: width < 600 ? 812 : 900 }, locale: "en-US", timezoneId: "UTC", reducedMotion: "reduce" });
      const page = await context.newPage();
      await create(JSON.parse(JSON.stringify(options))).route(page);
      if (filter) await page.addInitScript(() => localStorage.setItem("hv.qol.ps3", "on"));
      await page.goto(site.base + "/account.html" + hash);
      await page.waitForTimeout(700);
      // the whole tab, without the sticky bars over it
      await page.addStyleTag({ content: ".site-nav,.subtabs-bar,.char-bar{position:static!important}" });
      const clip = await page.$eval("#panel-game-setup", (n) => { const r = n.getBoundingClientRect(); return { x: 0, y: r.top + window.pageYOffset, width: window.innerWidth, height: r.height }; });
      await page.screenshot({ path: path.join(folder, prefix + name + "-" + width + ".png"), fullPage: true, clip });
      await context.close();
    }
  };
  await Promise.all([work(), work(), work()]);
  await browser.close();
  site.close();
})();
