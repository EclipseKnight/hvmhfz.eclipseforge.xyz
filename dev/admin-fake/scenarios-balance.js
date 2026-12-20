/* Balance tab scenarios for dev/check-admin-requests.js. */
"use strict";

const cell = (ref, field) => '#bal-gbody tr[data-ref="' + ref + '"] td[data-field="' + field + '"]';

module.exports = [
  { name: "balance: add a row (Other rows form)", hash: "balance", run: async (page, ui) => {
    await page.waitForSelector("#bal-rows tr td:nth-child(2)", { timeout: 8000 });
    await page.click("#bal-advanced summary");
    await page.selectOption("#bal-type", "GS");
    await page.selectOption("#bal-style", "storm");
    await page.fill("#bal-entry", "0");
    await page.fill("#bal-id", "165");
    await page.selectOption("#bal-field", "mv");
    await page.selectOption("#bal-op", "set");
    await page.fill("#bal-value", "100");
    await page.fill("#bal-reason", "https://discord.example/t/42");
    await ui.click("#bal-save");
  } },
  { name: "balance: edit a grid cell (reason asked once)", hash: "balance", run: async (page, ui) => {
    await page.waitForSelector(cell("0:2", "mv") + " .bal-cell-btn", { timeout: 8000 });
    await page.click(cell("0:2", "mv") + " .bal-cell-btn");
    await page.fill(cell("0:2", "mv") + " input", "50");
    await page.press(cell("0:2", "mv") + " input", "Enter");
    await page.waitForSelector("#bal-gask:not([hidden])", { timeout: 3000 });
    await page.fill("#bal-gask-reason", "https://discord.example/t/77");
    await ui.click("#bal-gask-yes");
    await page.waitForTimeout(500);
  } },
  { name: "balance: delete a draft row", hash: "balance", run: async (page, ui) => {
    await page.waitForSelector("#bal-rows tr td:nth-child(2)", { timeout: 8000 });
    await ui.click("#bal-rows tr:last-child .bal-actions button:nth-child(2)");
  } },
  { name: "balance: reorder a draft row", hash: "balance", run: async (page, ui) => {
    await page.waitForSelector("#bal-rows tr td:nth-child(2)", { timeout: 8000 });
    await ui.click("#bal-rows tr:nth-child(2) .bal-actions button:nth-child(3)");
  } },
  { name: "balance: publish the draft (two steps)", hash: "balance", run: async (page, ui) => {
    await page.waitForSelector("#bal-rows tr td:nth-child(2)", { timeout: 8000 });
    await page.fill("#bal-pnote", "pass two");
    await page.click("#bal-publish-btn");
    await page.waitForSelector("#bal-confirm:not([hidden])", { timeout: 5000 });
    await ui.click("#bal-confirm-yes");
  } },
  { name: "balance: roll back a version", hash: "balance", run: async (page, ui) => {
    await page.waitForSelector("#bal-versions button", { timeout: 8000 });
    await page.click("#bal-versions button");
    await page.waitForSelector("#bal-rollback:not([hidden])");
    await page.fill("#bal-rnote", "back to start");
    await ui.click("#bal-rollback-yes");
  } }
];
