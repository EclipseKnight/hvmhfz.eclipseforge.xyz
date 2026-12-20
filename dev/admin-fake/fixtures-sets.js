/* Sets tab (js/admin-sets.js): /api/admin/armor-sets. Made-up sets and accounts. Static answers. */
"use strict";

const SET_A = { id: 11, title: "Rathalos tank setup", account: "tobias", characterName: "Tobias Reed", weaponClass: 3, band: "G Rank", stage: "Endgame",
  votes: 4, createdAt: "2026-12-15T10:00:00Z", openReports: 2, hidden: false };
const SET_B = { id: 12, title: "Budget Gunlance", account: "mira", characterName: null, weaponClass: 3, band: "HR 5", stage: null,
  votes: 1, createdAt: "2026-12-12T08:00:00Z", openReports: 0, hidden: true };
const ITEMS = [SET_A, SET_B];
const DETAIL = (it) => Object.assign({}, it, { showAuthor: true, notes: "Works with a Diva song.",
  hiddenBy: it.hidden ? "boss" : null, hiddenAt: it.hidden ? "2026-12-16T09:00:00Z" : null, hiddenReason: it.hidden ? "Offensive title" : null,
  reports: it.id === 11 ? [{ account: "kaito", at: "2026-12-16T07:00:00Z", reason: "Name is misleading", resolvedAt: null },
    { account: "boss", at: "2026-12-15T12:00:00Z", reason: "Spam?", resolvedAt: null }] : [],
  log: [{ at: "2026-12-15T10:00:00Z", account: null, action: "posted", detail: "" }] });

module.exports = [
  ["GET", "/api/admin/armor-sets", (req) => {
    const st = req.query.get("status");
    const list = st === "hidden" ? [SET_B] : st === "reported" ? [SET_A] : ITEMS;
    return { items: req.query.get("size") === "1" ? list.slice(0, 1) : list, total: list.length, openReports: 2 };
  }],
  ["GET", /^\/api\/admin\/armor-sets\/(\d+)$/, (req, m) => DETAIL(ITEMS.filter((x) => String(x.id) === m[1])[0] || SET_A)],
  ["POST", /^\/api\/admin\/armor-sets\/(\d+)\/(hide|unhide|dismiss)$/, (req, m) => {
    const it = ITEMS.filter((x) => String(x.id) === m[1])[0] || SET_A;
    return DETAIL(Object.assign({}, it, m[2] === "dismiss" ? { openReports: 0 } : { hidden: m[2] === "hide" }));
  }]
];
