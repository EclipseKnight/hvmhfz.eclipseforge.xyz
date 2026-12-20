/* Reports tab scenarios (page reports from players). */
"use strict";

module.exports = [
  { name: "reports: open a report and Mark confirmed with a note", hash: "reports", run: async (page, ui) => {
    await page.click('#pr-list .pr-card[data-id="21"]');
    await page.fill("#pr-note-text", "Confirmed in game.");
    await ui.click('[data-set-status="confirmed"]');
  } }
];
