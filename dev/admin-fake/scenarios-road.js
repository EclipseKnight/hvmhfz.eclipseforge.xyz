/* Hunting Road tab scenarios for dev/check-admin-requests.js. Rotation 3 (voting) is open on load, rotation 2
   (closed) is the second block. Buttons are found by row and position: their text changes to "Click again ...". */
"use strict";

const CYCLE = (n) => '#road-cycles details:has-text("Rotation ' + n + ' (#' + n + ')")';
const ROW = (cycle, name) => CYCLE(cycle) + ' tbody tr:has-text("' + name + '")';

async function ready(page, cycle) {
  await page.waitForSelector("#road-cycles details");
  if (cycle !== 3) await page.click(CYCLE(cycle) + " summary");
}

module.exports = [
  { name: "road: create a rotation", hash: "road", run: async (page, ui) => {
    await page.waitForSelector("#road-start");
    await page.fill("#road-start", "2026-12-28T10:00");
    await page.fill("#road-submit-closes", "2027-01-02T10:00");
    await page.fill("#road-vote-closes", "2027-01-07T10:00");
    await ui.click("#road-create-button");
  } },
  { name: "road: pause rotations", hash: "road", run: async (page, ui) => {
    await page.waitForSelector("#road-cycles details");
    await ui.click("#road-pause");
  } },
  { name: "road: resume rotations", hash: "road", fixtures: [["GET", "/api/road/cycle", { paused: true }]], run: async (page, ui) => {
    await page.waitForSelector("#road-cycles details");
    await ui.click("#road-pause");
  } },
  { name: "road: save the dates of a rotation", hash: "road", run: async (page, ui) => {
    await ready(page, 3);
    await page.fill("#road-date-3-voteCloses", "2026-12-24T12:00");
    await ui.click(CYCLE(3) + " .admin-actions button:first-child");
  } },
  { name: "road: close the vote", hash: "road", run: async (page, ui) => {
    await ready(page, 3);
    await ui.click(CYCLE(3) + " .admin-actions button:nth-child(2)");
  } },
  { name: "road: approve the winner", hash: "road", run: async (page, ui) => {
    await ready(page, 2);
    await ui.click(CYCLE(2) + " .admin-actions button:nth-child(2)");
  } },
  { name: "road: make an entry the winner", hash: "road", run: async (page, ui) => {
    await ready(page, 3);
    await page.fill("#road-reason-3", "staff pick");
    await ui.click(ROW(3, "Frost Tower Run") + " td:last-child button:last-child");
  } },
  { name: "road: hide an entry", hash: "road", run: async (page, ui) => {
    await ready(page, 3);
    await page.fill("#road-reason-3", "spam");
    await ui.click(ROW(3, "Frost Tower Run") + " td:last-child button:nth-child(1)");
  } },
  { name: "road: unhide an entry", hash: "road", run: async (page, ui) => {
    await ready(page, 3);
    await page.fill("#road-reason-3", "checked, fine");
    await ui.click(ROW(3, "Ember Gauntlet") + " td:last-child button:nth-child(1)");
  } },
  { name: "road: disqualify an entry", hash: "road", run: async (page, ui) => {
    await ready(page, 3);
    await page.fill("#road-reason-3", "rule 4");
    await ui.click(ROW(3, "Frost Tower Run") + " td:last-child button:nth-child(2)");
  } }
];
