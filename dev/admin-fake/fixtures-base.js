/* Fixtures every admin page check needs: the signed-in admin and what it may do. Made-up names only. */
"use strict";

const TOOLS = ["gifts", "events", "settings", "notices", "content", "balance", "road", "quests", "users", "patches",
  "flags", "sets", "reports", "streamers", "bounties", "diagnostics", "server", "audit"];

function mine(role) {
  if (role === "moderator") {
    const tools = {};
    TOOLS.forEach((t) => { tools[t] = ["view"]; });
    tools.flags = ["view", "approve", "notes"];
    tools.server = ["view", "act"];
    return { roles: ["ROLE_MODERATOR"], admin: false, staff: true, tools };
  }
  const tools = {};
  TOOLS.forEach((t) => { tools[t] = t === "flags" ? ["view", "approve", "cheat", "undo", "notes", "act"] : ["view", "act"]; });
  return { roles: ["ROLE_ADMIN"], admin: true, staff: true, tools };
}

module.exports = (opts) => {
  const o = opts || {};
  return [
    ["GET", "/api/admin/permissions/mine", () => mine(o.role)],
    ["GET", "/api/users/self", { username: "boss" }]
  ];
};
module.exports.mine = mine;
module.exports.TOOLS = TOOLS;
