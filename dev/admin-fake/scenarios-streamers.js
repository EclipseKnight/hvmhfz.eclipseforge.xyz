/* Streamers tab scenarios: allowed games and content creators. */
"use strict";

module.exports = [
  { name: "streamers: add a game", hash: "streamers", run: async (page, ui) => {
    await page.click("#st-game-add");
    await page.fill("#st-f-name", "Made-up Hunter");
    await page.fill("#st-f-aliases", "MUH\nMadeUp");
    await page.fill("#st-f-keywords", "hunt night");
    await page.fill("#st-f-twitch", "555");
    await page.fill("#st-f-kick", "777");
    await page.fill("#st-f-order", "5");
    await ui.click("#st-game-form button[type=submit]");
  } },
  { name: "streamers: edit a game", hash: "streamers", run: async (page, ui) => {
    await page.click('#st-games [data-edit="1"]');
    await page.fill("#st-f-aliases", "MHF-Z\nZ Frontier");
    await page.fill("#st-f-order", "9");
    await ui.click("#st-game-form button[type=submit]");
  } },
  { name: "streamers: enable a game", hash: "streamers", run: async (page, ui) => {
    await ui.click('#st-games [data-toggle="2"]');
  } },
  { name: "streamers: disable a game", hash: "streamers", run: async (page, ui) => {
    await ui.click('#st-games [data-toggle="1"]');
  } },
  { name: "streamers: delete a game", hash: "streamers", run: async (page, ui) => {
    await ui.click('#st-games [data-delete="2"]');
  } },
  { name: "streamers: Approve a creator", hash: "streamers", run: async (page, ui) => {
    await ui.click('#st-creators [data-approve="31"]');
  } },
  { name: "streamers: Decline a creator", hash: "streamers", run: async (page, ui) => {
    await ui.click('#st-creators [data-decline="31"]');
  } },
  { name: "streamers: Remove a creator", hash: "streamers", run: async (page, ui) => {
    await ui.click('#st-creators [data-remove="31"]');
  } }
];
