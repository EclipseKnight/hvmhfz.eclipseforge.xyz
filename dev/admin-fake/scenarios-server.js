/* Server tab scenarios. */
"use strict";

module.exports = [
  { name: "server: restart a service (two clicks)", hash: "server", run: async (page, ui) => {
    await ui.click("#server-services .ops-card:first-child .ops-restart");
  } },
  { name: "server: Logs and Errors only", hash: "server", compare: "all", run: async (page, ui) => {
    await ui.settle(1500);   // the page start-up reads (gifts options...) must be done first
    await page.click("#server-services .ops-card:first-child button:has-text('Logs')");
    await page.waitForTimeout(400);
    await page.click("#ops-errors");
    await page.waitForTimeout(400);
    await page.click("#ops-refresh");
    await page.waitForTimeout(400);
  } }
];
