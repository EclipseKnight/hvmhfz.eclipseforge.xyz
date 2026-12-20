/* Reports tab (js/admin-reports.js): /api/admin/page-reports. Made-up players. Static answers. */
"use strict";

const ITEMS = [
  { id: 21, kind: "item", pageId: "13057", pageName: "Mega Potion", pageUrl: "https://hvmhfz.example/item.html?id=13057", problem: "wrong-info",
    description: "The page says it heals 50 but it heals 60 in game.", status: "new", account: "tobias", userId: 3, createdAt: "2026-12-18T09:00:00Z", files: 0 },
  { id: 20, kind: "monster", pageId: "rathalos", pageName: "Rathalos", pageUrl: "https://hvmhfz.example/monster.html?m=rathalos", problem: "missing-source",
    description: "Dropped a Rathalos Plate from a sky quest, not listed.", status: "confirmed", account: "mira", userId: 2, createdAt: "2026-12-16T09:00:00Z", files: 1,
    statusBy: "boss", statusAt: "2026-12-17T09:00:00Z" },
  { id: 19, kind: "quest", pageId: "60001", pageName: "Made-up quest", pageUrl: "https://hvmhfz.example/quest.html?id=60001", problem: "other",
    description: "Typo in the description.", status: "fixed", account: "kaito", userId: 4, createdAt: "2026-12-10T09:00:00Z", files: 0 }
];
const COUNTS = { "new": 1, confirmed: 1, fixed: 1, rejected: 0 };
const DETAIL = (it) => Object.assign({}, it, { location: "Drops table", questId: it.kind === "quest" ? 60001 : null, monster: it.kind === "monster" ? "Rathalos" : null,
  staffNote: it.status === "confirmed" ? "Checked in game." : null, pictures: [] });

module.exports = [
  ["GET", "/api/admin/page-reports", (req) => {
    const st = req.query.get("status"), kind = req.query.get("kind");
    const list = ITEMS.filter((x) => (st === "all" || x.status === st) && (!kind || x.kind === kind));
    return { items: req.query.get("size") === "1" ? list.slice(0, 1) : list, total: list.length, counts: COUNTS, kinds: { item: 1, monster: 1, quest: 1 } };
  }],
  ["GET", /^\/api\/admin\/page-reports\/(\d+)$/, (req, m) => DETAIL(ITEMS.filter((x) => String(x.id) === m[1])[0] || ITEMS[0])],
  ["POST", /^\/api\/admin\/page-reports\/(\d+)\/status$/, (req, m) => Object.assign(DETAIL(ITEMS.filter((x) => String(x.id) === m[1])[0] || ITEMS[0]),
    { status: req.body.status, staffNote: req.body.note, statusBy: "boss", statusAt: "2026-12-19T12:00:00Z" })]
];
