/* Gifts tab scenarios for dev/check-admin-requests.js: each does one main action the way staff do it. */
"use strict";

module.exports = [
  { name: "gifts: create a gift for everyone", hash: "gifts", run: async (page, ui) => {
    await page.fill("#gift-name", "Holiday box");
    await page.selectOption("#gift-list", "2");
    await page.fill("#gift-description", "Happy holidays");
    await page.fill("#gift-times", "2");
    await page.click("#new-gift .admin-limits summary");
    await page.fill("#gift-minhr", "5");
    if (!(await page.$("#gift-items .admin-item"))) await page.click("#gift-add-item");
    await page.fill("#gift-items .admin-item .item-id", "13057");
    await page.fill("#gift-items .admin-item .item-qty", "3");
    await page.click("#gift-review");
    await ui.click("#gift-create");
  } },
  { name: "gifts: end a gift", hash: "gifts", run: async (page, ui) => {
    await ui.click("#gift-rows tr:first-child button");
  } }
];
