/* Users tab (js/admin.js, js/admin-patches.js): /api/admin/users, roles, patch slots and channel. Made-up names. */
"use strict";

const NOW = "2026-12-19T12:00:00Z";
const chars = (id, names, patch) => names.map((name, i) => ({ id: id * 10 + i, name, hr: 300 + i * 40, gr: i ? 120 : 0, weapon: ["Lance", "Bow", "Hammer"][i % 3],
  deleted: false, isNew: false, lastLogin: NOW, clientPatch: patch, clientPatchSeenAt: NOW }));

const USERS = [
  { id: 1, username: "boss", roles: ["ROLE_USER", "ROLE_ADMIN"], characters: 2, lastLogin: NOW, discordLinked: false, discordId: null,
    op: false, timer: false, patchChannel: "stable", characterList: chars(1, ["Alder Voss", "Brisa Quill"], 151) },
  { id: 2, username: "mira", roles: ["ROLE_USER", "ROLE_MODERATOR", "ROLE_TESTER"], characters: 1, lastLogin: NOW, discordLinked: true,
    discordId: "123456789012345678", discordName: "Mira Vale", discordUsername: "miravale", op: true, timer: false, patchChannel: "stable",
    characterList: chars(2, ["Mira Hammer"], 150) },
  { id: 3, username: "tobias", roles: ["ROLE_USER", "ROLE_PLAYTESTER"], characters: 3, lastLogin: "2026-12-10T08:00:00Z", discordLinked: false,
    discordId: null, op: false, timer: true, patchChannel: "pre:mods", characterList: chars(3, ["Tobias Reed", "Tobi Alt", "Tobi Bow"], 152) },
  { id: 4, username: "kaito", roles: ["ROLE_USER", "ROLE_HELPER"], characters: 0, lastLogin: null, discordLinked: false, discordId: null,
    op: false, timer: false, patchChannel: "stable", characterList: [] }
];
const SLOTS = { slotsAvailable: true,
  slots: [{ slot: "mods", version: "v1.52-pre1", notes: ["Quick retire", "New HUD option"], published: "2026-12-18T21:15:37Z",
    release: "20261218T211537Z-d60ee84fea4b", users: [{ id: 3, username: "tobias" }] },
  { slot: "balance", version: "v1.52-pre2", notes: [], published: "2026-12-17T18:00:00Z", release: "20261217T180000Z-aaaaaaaaaaaa", users: [] }],
  unpublished: [] };
const ROLES = { roles: [{ role: "ROLE_USER", editable: false }].concat(
  ["ROLE_HELPER", "ROLE_MODERATOR", "ROLE_ADMIN", "ROLE_TESTER", "ROLE_PLAYTESTER"].map((role) => ({ role, editable: true }))) };

module.exports = [
  ["GET", "/api/admin/users", (req) => {
    const q = (req.query.get("query") || "").toLowerCase();
    const list = q ? USERS.filter((u) => u.username.indexOf(q) !== -1 || (u.discordName || "").toLowerCase().indexOf(q) !== -1
      || u.characterList.some((c) => c.name.toLowerCase().indexOf(q) !== -1)) : USERS;
    return { total: list.length, page: 0, size: 25, summary: { accounts: 4, admins: 1, moderators: 1, linked: 1 }, users: list,
      patchTracking: true, patches: [{ clientPatch: 151, characters: 5, seenLast7Days: 4 }, { clientPatch: 150, characters: 2, seenLast7Days: 1 },
        { clientPatch: 0, characters: 3, seenLast7Days: 0 }, { clientPatch: null, characters: 40, seenLast7Days: 0 }] };
  }],
  ["GET", "/api/admin/patch-slots", SLOTS],
  ["GET", "/api/admin/roles/available", ROLES],
  ["PUT", /^\/api\/admin\/roles\/users\/\d+$/, { message: "Roles saved." }],
  ["POST", "/api/admin/roles", { message: "Role saved." }],
  ["POST", /^\/api\/admin\/users\/\d+\/flags$/, { message: "Flag saved." }],
  ["POST", /^\/api\/admin\/users\/\d+\/discord$/, { message: "Discord saved." }],
  ["POST", "/api/admin/patch-channel", (req) => ({ message: req.body.username + " is on the " + req.body.channel + " channel." })]
];
