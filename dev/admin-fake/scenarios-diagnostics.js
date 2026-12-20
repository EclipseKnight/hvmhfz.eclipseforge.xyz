/* Diagnostics tab scenarios (uploaded reports and live telemetry): reads only, so the GETs are compared. */
"use strict";

module.exports = [
  { name: "diagnostics: reports filter and open", hash: "diagnostics", compare: "all", run: async (page, ui) => {
    await ui.settle(1500);   // the page start-up reads (gifts options...) must be done first
    await page.fill("#diag-user", "3");
    await page.selectOption("#diag-area", "crash");
    await page.click("#diag-filter");
    await page.waitForTimeout(500);
    await page.click("#diag-rows tr:first-child button");
    await page.waitForTimeout(500);
  } },
  { name: "diagnostics: telemetry filter and open", hash: "diagnostics", compare: "all", run: async (page, ui) => {
    await ui.settle(1500);   // the page start-up reads (gifts options...) must be done first
    await page.selectOption("#tel-kind", "health");
    await page.fill("#tel-patch", "150");
    await page.click("#tel-filter");
    await page.waitForTimeout(500);
    await page.click("#tel-rows tr:first-child button");
    await page.waitForTimeout(500);
    await page.click("#tel-this-char");
    await page.waitForTimeout(500);
  } }
];
