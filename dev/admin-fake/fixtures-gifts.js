/* Gifts tab (js/admin.js): /api/admin/distributions. Made-up names. */
"use strict";

const GIFTS = [
  { id: 41, eventName: "~C07Restyle points!", description: "~C05You received a gift!", type: 1, typeName: "Event", characterId: null,
    items: [{ itemType: 7, itemTypeName: "Item", itemId: 13057, itemName: "Mega Potion", quantity: 5 }], accepted: 120, claimants: 118,
    timesAcceptable: 1, deadline: "2026-12-31T23:00:00Z", ended: false },
  { id: 40, eventName: "Welcome pack", description: "", type: 2, typeName: "Login", characterId: 1002, characterName: "Tobias Reed",
    items: [{ itemType: 10, itemTypeName: "Zenny", itemId: null, quantity: 50000 }], accepted: 1, claimants: 1,
    timesAcceptable: 1, deadline: null, ended: false },
  { id: 39, eventName: "Old event", description: "", type: 1, typeName: "Event", characterId: null,
    items: [], accepted: 3, claimants: 3, timesAcceptable: 1, deadline: "2026-11-01T00:00:00Z", ended: true }
];

module.exports = [
  ["GET", "/api/admin/distributions/options", { lists: { 1: "Event", 2: "Login" }, itemTypes: { 7: "Item", 10: "Zenny" }, itemTypesWithId: [7], maxCharacters: 10 }],
  ["GET", "/api/admin/distributions", GIFTS],
  ["POST", "/api/admin/distributions", (req) => Object.assign({ id: 42 }, req.body)],
  ["POST", /^\/api\/admin\/distributions\/\d+\/end$/, {}]
];
