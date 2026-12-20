/* Content tab scenarios for dev/check-admin-requests.js. The first table is Festival prizes; other groups by their chip. */
"use strict";

const GROUP = (name) => '#content-groups button:has-text("' + name + '")';
const ROW = (text) => '#content-rows tr:has-text("' + text + '")';

module.exports = [
  { name: "content: add a row", hash: "content", run: async (page, ui) => {
    await page.waitForSelector("#content-f-tier");
    await page.selectOption("#content-f-type", "guild");
    await page.fill("#content-f-tier", "2");
    await page.fill("#content-f-souls_req", "6000");
    await page.fill("#content-f-item_id", "7");
    await page.fill("#content-f-num_item", "3");
    await ui.click("#content-save");
  } },
  { name: "content: edit a row", hash: "content", run: async (page, ui) => {
    await page.waitForSelector(ROW("Potion"));
    await page.click(ROW("Potion") + " .cal-actions button:first-child");
    await page.fill("#content-f-num_item", "9");
    await ui.click("#content-save");
  } },
  { name: "content: delete a row", hash: "content", run: async (page, ui) => {
    await page.waitForSelector(ROW("Potion"));
    await ui.click(ROW("Potion") + " .cal-actions button:nth-child(2)");
  } },
  { name: "content: disable an event quest", hash: "content", run: async (page, ui) => {
    await page.click(GROUP("Event quests"));
    await page.waitForSelector(ROW("Keoaruboru"));
    await ui.click(ROW("Keoaruboru") + " .cal-actions button:nth-child(3)");
  } },
  { name: "content: enable a disabled event quest", hash: "content", run: async (page, ui) => {
    await page.click(GROUP("Event quests"));
    await page.waitForSelector(ROW("HC Support"));
    await ui.click(ROW("HC Support") + " .cal-actions button:nth-child(2)");
  } },
  { name: "content: delete a disabled event quest", hash: "content", run: async (page, ui) => {
    await page.click(GROUP("Event quests"));
    await page.waitForSelector(ROW("HC Support"));
    await ui.click(ROW("HC Support") + " .cal-actions button:last-child");
  } },
  { name: "content: move a Speedrun Cup quest in the queue", hash: "content", run: async (page, ui) => {
    await page.click(GROUP("Speedrun Cup"));
    await page.waitForSelector("#content-queue li");
    await ui.click("#content-queue li:first-child button:last-child");
  } }
];
