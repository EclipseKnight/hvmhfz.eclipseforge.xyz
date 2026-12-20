/* Permissions tab (js/admin-permissions.js): /api/admin/permissions (the page's own /permissions/mine is in
   fixtures-base.js). Static answers: a write returns the same table. */
"use strict";

const DATA = {
  tableReady: true,
  roles: ["ROLE_ADMIN", "ROLE_MODERATOR", "ROLE_HELPER"],
  fixed: ["ROLE_ADMIN"],
  tools: [
    { key: "users", label: "Users", actions: [{ key: "view", label: "View" }, { key: "act", label: "Change" }] },
    { key: "flags", label: "Flags", actions: [{ key: "view", label: "View" }, { key: "approve", label: "Approve" }, { key: "cheat", label: "Cheat" }] },
    { key: "server", label: "Server", actions: [{ key: "view", label: "View" }, { key: "act", label: "Restart" }] }
  ],
  grants: {
    ROLE_MODERATOR: { users: ["view"], flags: ["view", "approve"], server: ["view", "act"] },
    ROLE_HELPER: { users: ["view"], flags: ["view"] }
  },
  defaults: {
    ROLE_MODERATOR: { users: ["view"], flags: ["view", "approve"], server: ["view"] },
    ROLE_HELPER: { users: ["view"], flags: ["view"] }
  }
};

module.exports = [
  ["GET", "/api/admin/permissions", DATA],
  ["PUT", "/api/admin/permissions", DATA],
  ["POST", "/api/admin/permissions/reset", DATA]
];
