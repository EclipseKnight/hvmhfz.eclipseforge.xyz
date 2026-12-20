/* Bounties tab scenarios. */
"use strict";

module.exports = [
  { name: "bounties: toggle a template's Enabled", hash: "bounties", run: async (page, ui) => {
    await page.check('#bt-templates tr[data-template="daily-quests-3"] input[type=checkbox]');
    await page.waitForTimeout(300);
  } },
  { name: "bounties: edit a template's weight", hash: "bounties", run: async (page, ui) => {
    await page.fill('#bt-templates tr[data-template="hunt-rath-1"] .bt-weight', "25");
    await page.press('#bt-templates tr[data-template="hunt-rath-1"] .bt-weight', "Tab");
    await page.waitForTimeout(300);
  } },
  { name: "bounties: edit a reward", hash: "bounties", run: async (page, ui) => {
    await page.click('#bt-rewards tr[data-reward="gift-hr-s"] button:has-text("Edit")');
    await page.fill("#bt-label-gift-hr-s", "Mega Potion x3");
    await page.fill("#bt-items-gift-hr-s", '[{"type":7,"id":13057,"qty":3}]');
    await ui.click(".bt-edit .btn-primary");
  } },
  { name: "bounties: Run the job now", hash: "bounties", run: async (page, ui) => {
    await ui.click("#bt-run");
  } }
];
