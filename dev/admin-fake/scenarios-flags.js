/* Flags tab scenarios. The confirm box (#fl-confirm) is the review step of every flag action. */
"use strict";

module.exports = [
  { name: "flags: Approve one flag", hash: "flags", run: async (page, ui) => {
    await page.click('#fl-list .fl-card[data-id="2"] .fl-actions button:has-text("Approve")');
    await page.fill("#fl-cnote", "Looks fine");
    await ui.click("#fl-confirm-yes");
  } },
  { name: "flags: Cheat with an edited value", hash: "flags", run: async (page, ui) => {
    await page.click('#fl-list .fl-card[data-id="1"] .fl-actions button:has-text("Cheat")');
    await page.fill("#fl-value", "50000");
    await page.fill("#fl-cnote", "Edited save");
    await ui.click("#fl-confirm-yes");
  } },
  { name: "flags: Undo a history entry", hash: "flags", run: async (page, ui) => {
    await page.click('#fl-status button[data-status="cheat"]');
    await page.waitForSelector('#fl-list .fl-card[data-id="6"]');
    await page.click('#fl-list .fl-card[data-id="6"] button:has-text("Details")');
    await page.waitForSelector("#fl-detail-body .fl-history button");
    await page.click("#fl-detail-body .fl-history button:has-text('Undo')");
    await ui.click("#fl-confirm-yes");
  } },
  { name: "flags: bulk Approve on ticked flags", hash: "flags", run: async (page, ui) => {
    await page.check('#fl-list .fl-card[data-id="1"] input[type=checkbox]');
    await page.check('#fl-list .fl-card[data-id="2"] input[type=checkbox]');
    await page.click("#fl-bulk-approve");
    await page.fill("#fl-cnote", "Bulk ok");
    await ui.click("#fl-confirm-yes");
  } },
  { name: "flags: save a rule", hash: "flags", run: async (page, ui) => {
    await page.click("#fl-rules summary");
    await page.fill('#fl-rules-body tr[data-rule="gcp"] input[aria-label^="Threshold"]', "250000");
    await page.selectOption('#fl-rules-body tr[data-rule="gcp"] select', "critical");
    await ui.click('#fl-rules-body tr[data-rule="gcp"] button:has-text("Save")');
  } },
  { name: "flags: Scan now", hash: "flags", run: async (page, ui) => {
    await ui.click("#fl-scan");
  } },
  { name: "flags: add a note in the Character panel", hash: "flags", run: async (page, ui) => {
    await page.click('#fl-list .fl-card[data-id="1"] button:has-text("Details")');
    await page.waitForSelector("#fl-subject-note");
    await page.fill("#fl-subject-note", "Asked the player about the GCP.");
    await ui.click("#fl-subject-notes button:has-text('Add note')");
  } }
];
