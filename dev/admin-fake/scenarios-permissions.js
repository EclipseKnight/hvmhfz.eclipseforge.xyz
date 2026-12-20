/* Permissions tab scenarios. */
"use strict";

module.exports = [
  { name: "permissions: tick a permission (PUT)", hash: "permissions", run: async (page, ui) => {
    await page.click('#perm-body input[data-cell="ROLE_HELPER|users|act"]');
    await page.waitForTimeout(300);
  } },
  { name: "permissions: Reset to defaults (two clicks)", hash: "permissions", run: async (page, ui) => {
    await ui.click('#perm-head button[data-reset="ROLE_MODERATOR"]');
  } }
];
