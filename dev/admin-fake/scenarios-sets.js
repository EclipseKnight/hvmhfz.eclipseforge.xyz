/* Sets tab scenarios (community sets moderation). */
"use strict";

module.exports = [
  { name: "sets: Hide with a reason", hash: "sets", run: async (page, ui) => {
    await page.click('#as-list .as-card[data-id="11"]');
    await page.fill("#as-reason", "Misleading title");
    await ui.click(".as-hide");
  } },
  { name: "sets: Unhide", hash: "sets", run: async (page, ui) => {
    await page.click('#as-status .chip[data-status="hidden"]');
    await page.click('#as-list .as-card[data-id="12"]');
    await ui.click(".as-unhide");
  } },
  { name: "sets: Dismiss the reports", hash: "sets", run: async (page, ui) => {
    await page.click('#as-list .as-card[data-id="11"]');
    await ui.click(".as-dismiss");
  } }
];
