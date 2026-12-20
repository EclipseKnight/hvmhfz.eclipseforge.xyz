/* Audit tab scenarios: filters are in the page, Refresh reads again. */
"use strict";

module.exports = [
  { name: "audit: filters and refresh", hash: "audit", compare: "all", run: async (page, ui) => {
    await ui.settle(1500);   // the page start-up reads (gifts options...) must be done first
    await page.selectOption("#audit-action", "restart");
    await page.selectOption("#audit-account", "boss");
    await page.fill("#audit-search", "channel");
    await page.waitForTimeout(400);
    await page.click("#audit-refresh");
    await page.waitForTimeout(500);
  } }
];
