/* Settings tab scenarios for dev/check-admin-requests.js. */
"use strict";

module.exports = [
  { name: "settings: change a field, review, save", hash: "settings", run: async (page, ui) => {
    await page.waitForSelector("#set-f-solo_tickets");
    await page.fill("#set-f-solo_tickets", "9");
    await (await page.$("[data-key=group_tickets] .set-default input")).uncheck();
    await page.fill("#set-f-group_tickets", "2");
    await page.fill("#set-note-text", "more group play");
    await page.click("#set-check");
    await page.waitForSelector("#set-review:not([hidden])", { timeout: 5000 });
    await ui.click("#set-save");
  } },
  { name: "settings: revert a history row", hash: "settings", run: async (page, ui) => {
    await page.waitForSelector("#set-history button");
    await ui.click("#set-history tr:first-child button");
  } },
  { name: "settings: patch gate, set Current to the latest release now", hash: "settings", run: async (page, ui) => {
    await page.click("[data-section=patch_gate]");
    await page.waitForSelector("#set-auto-now");
    await ui.click("#set-auto-now");
  } },
  { name: "settings: patch gate, switch off following the latest release", hash: "settings", run: async (page, ui) => {
    await page.click("[data-section=patch_gate]");
    await page.waitForSelector("#set-auto-on");
    await ui.click("#set-auto-on");
  } }
];
