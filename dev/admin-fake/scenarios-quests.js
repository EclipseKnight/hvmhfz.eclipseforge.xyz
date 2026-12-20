/* Custom quests tab scenarios for dev/check-admin-requests.js. The queue opens on "Testing"; other statuses by their chip. */
"use strict";

const CHIP = (status) => '#quests-filter .chip[data-status="' + status + '"]';
const ROW = (title) => '#quests-body tr:has-text("' + title + '")';

module.exports = [
  { name: "quests: publish (counter and mark changed)", hash: "quests", run: async (page, ui) => {
    await page.waitForSelector(ROW("Rathalos Rematch"));
    await page.selectOption(ROW("Rathalos Rematch") + " select.admin-quest-listing >> nth=0", "31");
    await page.selectOption(ROW("Rathalos Rematch") + " select.admin-quest-listing >> nth=1", "2");
    await ui.click(ROW("Rathalos Rematch") + " td:last-child button:nth-of-type(1)");
  } },
  { name: "quests: reject (prompt)", hash: "quests", run: async (page, ui) => {
    await page.waitForSelector(ROW("Rathalos Rematch"));
    await page.evaluate(() => { window.__promptAnswer = "Too many monsters at once"; });
    await ui.click(ROW("Rathalos Rematch") + " td:last-child button:nth-of-type(2)");
  } },
  { name: "quests: retire (prompt)", hash: "quests", run: async (page, ui) => {
    await page.click(CHIP("approved"));
    await page.waitForSelector(ROW("Old Favourite"));
    await page.evaluate(() => { window.__promptAnswer = "Replaced by a newer quest"; });
    await ui.click(ROW("Old Favourite") + " td:last-child button");
  } }
];
