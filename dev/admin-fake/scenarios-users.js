/* Users tab scenarios (the drawer under a row: Manage). */
"use strict";

const manage = async (page, name) => {
  await page.click('#user-rows button[aria-label="Manage ' + name + '"]');
  await page.waitForSelector("#user-rows .user-drawer");
};
const D = "#user-rows .user-drawer ";

module.exports = [
  { name: "users: roles Save (PUT, grant tester)", hash: "users", run: async (page, ui) => {
    await manage(page, "tobias");
    await page.check(D + '.role-check input[value="ROLE_TESTER"]');
    await ui.click(D + ".role-actions .btn");
  } },
  { name: "users: roles Save removing a staff role (two clicks)", hash: "users", run: async (page, ui) => {
    await manage(page, "mira");
    await page.uncheck(D + '.role-check input[value="ROLE_MODERATOR"]');
    await ui.click(D + ".role-actions .btn");
  } },
  { name: "users: chat flag toggle (op)", hash: "users", run: async (page, ui) => {
    await manage(page, "tobias");
    await ui.click(D + ".admin-flags button:has-text('op')");
  } },
  { name: "users: patch channel Set", hash: "users", run: async (page, ui) => {
    await manage(page, "tobias");
    await page.selectOption(D + ".user-patch select", "pre:balance");
    await ui.click(D + ".user-patch button");
  } },
  { name: "users: Discord Link save", hash: "users", run: async (page, ui) => {
    await manage(page, "tobias");
    await page.click(D + ".discord-view button:has-text('Link')");
    await page.fill(D + ".discord-form input", "223456789012345678");
    await ui.click(D + ".discord-form button[type=submit]");
  } },
  { name: "users: Discord Change save", hash: "users", run: async (page, ui) => {
    await manage(page, "mira");
    await page.click(D + ".discord-view button:has-text('Change')");
    await page.fill(D + ".discord-form input", "323456789012345678");
    await ui.click(D + ".discord-form button[type=submit]");
  } },
  { name: "users: Discord Unlink (two clicks)", hash: "users", run: async (page, ui) => {
    await manage(page, "mira");
    await ui.click(D + ".discord-view button:has-text('Unlink')");
  } },
  { name: "users: search all (GET)", hash: "users", compare: "all", run: async (page, ui) => {
    await ui.settle(1500);   // the page start-up reads (gifts options...) must be done first
    await page.fill("#user-search", "mira");
    await page.waitForTimeout(800);
    await page.selectOption("#user-match", "discord");
    await page.waitForTimeout(500);
    await page.fill("#user-search", "Mira");
    await page.waitForTimeout(500);
  } },
  { name: "users: open Logins (GET)", hash: "users", compare: "all", run: async (page, ui) => {
    await ui.settle(1500);   // the page start-up reads (gifts options...) must be done first
    await manage(page, "tobias");
    await page.click(D + "button:has-text('Logins')");
    await page.waitForTimeout(500);
  } }
];
