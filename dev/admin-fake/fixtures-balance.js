/* Balance tab (js/admin-balance.js, admin-balance-grid.js): /api/admin/balance/*. Made-up reasons. The weapon data the
   grid shows comes from the site's own data/weapons files, not from the API. /api/account is the role check
   (canWrite) of this tab. */
"use strict";

const CLASSES = ["GS", "HBG", "Hammer", "Lance", "SnS", "LBG", "DS", "LS", "HH", "GL", "Bow", "Tonfa", "SAF", "MS"];
const F = (kind, name, scale, min, max) => ({ kind, name, offset: 0, size: 2, scale, min, max });
const FIELDS = [F("attack", "delay", true, 0, 65535), F("attack", "mv", true, 0, 65535), F("attack", "reaction", false, 0, 65535),
  F("attack", "element_value", true, 0, 65535), F("attack", "ko", true, 0, 255),
  F("melee", "sharpness", false, 0, 127), F("melee", "attack", true, 1, 1500), F("melee", "affinity", false, -100, 100),
  F("ranged", "attack", true, 1, 1500), F("ranged", "recoil", false, 0, 20), F("ranged", "charge_row", false, 0, 67),
  F("attack", "element_flags", false, 0, 0x7FFFFFFF), F("attack", "hitstop", true, 0, 255), F("melee", "element", false, 0, 18),
  F("melee", "special", false, 0, 26), F("ranged", "arc_shot", false, 0, 3)];

const row = (id, position, o) => Object.assign({ id, position, kind: "attack", weaponClass: "GS", style: "storm", entry: 0, recordId: 165,
  field: "mv", op: "set", value: 100, reason: "https://discord.example/t/1", author: "boss", updatedAt: "2026-12-10T14:00:00Z" }, o || {});

const ROWS = [
  row(3, 1),
  row(4, 2, { weaponClass: "LS", style: null, entry: null, recordId: null, field: "mv", op: "scale", value: 1.05, reason: "all LS a little stronger" }),
  row(5, 3, { kind: "melee", weaponClass: null, style: null, entry: null, recordId: 1, field: "attack", op: "set", value: 62, reason: "iron sword" }),
  row(6, 4, { weaponClass: "SnS", style: "heaven", entry: 0, recordId: 22, field: "ko", value: 4, reason: "sns ko" })];
const PUBLISHED_ROWS = [row(3, 1, { value: 90 }),
  row(5, 2, { kind: "melee", weaponClass: null, style: null, entry: null, recordId: 1, field: "attack", op: "set", value: 62, reason: "iron sword" }),
  row(7, 3, { weaponClass: "SnS", entry: 0, recordId: 22, field: "mv", value: 30, reason: "old" })];
const VERSIONS = [
  { version: 2, sha256: "ab", rowCount: 3, publishedBy: "boss", publishedAt: "2026-12-10T15:00:00Z", note: "first pass", rollbackOf: null },
  { version: 1, sha256: "cd", rowCount: 2, publishedBy: "boss", publishedAt: "2026-12-09T15:00:00Z", note: "start", rollbackOf: null }];

function diff() {
  const pub = new Map(PUBLISHED_ROWS.map((r) => [r.id, r]));
  const cur = new Map(ROWS.map((r) => [r.id, r]));
  const added = ROWS.filter((r) => !pub.has(r.id));
  const removed = PUBLISHED_ROWS.filter((r) => !cur.has(r.id));
  const strip = (r) => JSON.stringify(Object.assign({}, r, { position: 0, updatedAt: 0 }));
  const changed = ROWS.filter((r) => pub.has(r.id) && strip(pub.get(r.id)) !== strip(r)).map((r) => ({ before: pub.get(r.id), after: r }));
  return { from: 2, to: null, added, removed, changed, unchanged: ROWS.length - added.length - changed.length, orderChanged: false };
}

module.exports = [
  ["GET", "/api/account", { username: "boss", roles: ["ROLE_ADMIN"] }],
  ["GET", "/api/admin/balance", () => ({ tableReady: true, publicEnabled: false, fields: FIELDS, classes: CLASSES, styles: ["earth", "heaven", "storm", "extreme"],
    maxRows: 4096, meleeRecords: 17568, rangedRecords: 4223, rows: ROWS, problems: [], fingerprint: "f1", published: VERSIONS[0],
    publishGate: { allowed: true, stablePatch: "v1.51", minimumPatch: "v1.21-pre8", reason: null } })],
  ["GET", "/api/admin/balance/diff", () => diff()],
  ["GET", "/api/admin/balance/versions", VERSIONS],
  ["POST", "/api/admin/balance/rows/order", (req) => ({ rows: req.body.ids.map((id, i) => Object.assign({}, ROWS.find((r) => r.id === id), { position: i + 1 })) })],
  ["POST", /^\/api\/admin\/balance\/rows\/(\d+)\/delete$/, (req, m) => ({ deleted: Number(m[1]) })],
  ["POST", "/api/admin/balance/rows", (req) => Object.assign({ id: 10, position: 5, author: "boss", updatedAt: "2026-12-20T11:00:00Z" }, req.body)],
  ["PUT", /^\/api\/admin\/balance\/rows\/(\d+)$/, (req, m) => Object.assign({ id: Number(m[1]), position: 1, author: "boss", updatedAt: "2026-12-20T11:00:00Z" }, req.body)],
  ["POST", "/api/admin/balance/publish", (req) => ({ version: 3, sha256: "ee", rowCount: ROWS.length, publishedBy: "boss", publishedAt: "2026-12-20T12:00:00Z", note: req.body.note, rollbackOf: null })],
  ["POST", /^\/api\/admin\/balance\/rollback\/(\d+)$/, (req, m) => ({ version: 3, sha256: "ff", rowCount: 2, publishedBy: "boss", publishedAt: "2026-12-20T12:00:00Z", note: req.body.note, rollbackOf: Number(m[1]) })]
];
