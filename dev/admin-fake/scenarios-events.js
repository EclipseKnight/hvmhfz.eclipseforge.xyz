/* Events tab scenarios for dev/check-admin-requests.js. Rows are found by their text, their buttons by position
   (the button text changes when it asks "Confirm ..."). */
"use strict";

const ROW = (name) => '#cal-rows tr:has-text("' + name + '")';

/* The old page's button asks "Confirm delete #6" (not "Click again"), which the harness does not know: click again
   by hand when the first click sent nothing. */
async function confirm(ui, selector) {
  const before = ui.api.calls.length;
  await ui.click(selector);
  if (!ui.api.writes(before).length) await ui.click(selector);
}

module.exports = [
  { name: "events: add a run", hash: "events", run: async (page, ui) => {
    await page.selectOption("#cal-event", "diva");
    await page.fill("#cal-start", "2027-03-15T03:00");
    await page.waitForTimeout(1200); // its own live check, on both pages: a busy machine is slower than the 400 ms between the two fills
    await page.fill("#cal-note-text", "extra Diva");
    await page.waitForFunction(() => document.getElementById("cal-problems").textContent.indexOf("The checks pass.") !== -1, null, { timeout: 4000 });
    await page.waitForTimeout(1200); // let the live check (400 ms after the last edit) finish
    await ui.click("#cal-save");
    await page.waitForTimeout(1200);
  } },
  { name: "events: change a planned run", hash: "events", run: async (page, ui) => {
    await page.click(ROW("Hunter Festival") + " .cal-actions button:first-child");
    await page.fill("#cal-s-souls_hours", "480");
    await page.waitForTimeout(1200); // the live check fires once, 400 ms after the last edit
    await ui.click("#cal-save");
    await page.waitForTimeout(1200);
  } },
  { name: "events: edit the note of a started run", hash: "events", run: async (page, ui) => {
    await page.evaluate(() => { window.__promptAnswer = "Diva week 2 (to 4 Jan)"; });
    await ui.click(ROW("Diva Defense") + " .cal-actions button:first-child");
  } },
  { name: "events: cancel a planned run", hash: "events", run: async (page, ui) => {
    await confirm(ui, ROW("VS Bracket") + " .cal-actions button:last-child");
  } },
  { name: "events: stop a cycled run after its current cycle", hash: "events", run: async (page, ui) => {
    await confirm(ui, ROW("Speedrun Cup") + " .cal-actions button:last-child");
  } },
  { name: "events: extend the main loop", hash: "events", run: async (page, ui) => {
    await page.fill("#cal-gen-from", "2027-04-05");
    await page.fill("#cal-gen-weeks", "8");
    await page.click("#cal-gen-preview");
    await page.waitForSelector("#cal-gen-save:not([hidden])", { timeout: 4000 });
    await ui.click("#cal-gen-save");
  } },
  { name: "events: extend the side loop", hash: "events", run: async (page, ui) => {
    await page.fill("#cal-gen-side-from", "2027-04-15");
    await page.fill("#cal-gen-side-weeks", "6");
    await page.click("#cal-gen-side-preview");
    await page.waitForSelector("#cal-gen-side-save:not([hidden])", { timeout: 4000 });
    await ui.click("#cal-gen-side-save");
  } }
];
