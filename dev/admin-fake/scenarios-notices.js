/* Notices tab scenarios for dev/check-admin-requests.js. */
"use strict";

module.exports = [
  { name: "notices: send now (check, then send)", hash: "notices", run: async (page, ui) => {
    await page.waitForSelector("#not-send-text");
    await page.fill("#not-send-text", "Event at 20:00 UTC");
    await page.fill("#not-send-ja", "20時にイベント開始");
    await page.check("#not-send-discord");
    // Today: the first click checks (a POST) and asks, the second sends. The harness stops after a write, so click by hand.
    await ui.click("#not-send-btn");
    await page.waitForFunction(() => /^click again/i.test(document.getElementById("not-send-btn").textContent.trim()), null, { timeout: 4000 });
    await ui.click("#not-send-btn");
  } },
  { name: "notices: schedule a notice", hash: "notices", run: async (page, ui) => {
    await page.waitForSelector("#not-sched-text");
    await page.fill("#not-sched-text", "Cup opens in 1 hour");
    await page.fill("#not-sched-ja", "カップは1時間後に開始");
    await page.fill("#not-sched-at", "2026-12-22T14:00");
    await ui.click("#not-sched-btn");
  } },
  { name: "notices: cancel a scheduled notice", hash: "notices", run: async (page, ui) => {
    await page.waitForSelector("#not-planned button");
    await ui.click("#not-planned tr:first-child button");
  } },
  { name: "notices: save login notices", hash: "notices", run: async (page, ui) => {
    await page.waitForSelector("#not-login-list textarea");
    await page.check("#not-hide");
    await page.fill("#not-login-1", "<BODY>Second page, new text");
    await ui.click("#not-login-save");
    await page.waitForTimeout(500);
  } }
];
