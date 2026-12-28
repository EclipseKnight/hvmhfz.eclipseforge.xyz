#!/usr/bin/env node
/* Writes the "Sets for this rank" boxes of the progression guide from one list, dev/rank-sets.json.

   Each set of the list becomes a card in guide-frontier-progression.html, between <!-- rank-sets:hrN:begin --> and
   <!-- rank-sets:hrN:end -->: its name, what it is for, the pictures of its weapon and pieces (the game's icons, by
   js/game-icons.js), its main skills, "Open in the Set builder" (the whole set in the address, #s=) and, once the set
   is posted and has its number, "See the set" (community-sets.html?id=N). A skill named under "show" that the set does
   not give, by the site's own calculator (js/armor-calc.js), stops the script; so does a set with a problem.

     node dev/make-rank-sets.js                          rewrite the boxes
     node dev/make-rank-sets.js --check                  exit 1 when the page or a set differs from the list
     node dev/make-rank-sets.js --ids hr1-blade=12,...   write the numbers of posted sets into the list, then the boxes
                                                         (hr1-blade= takes a number out again)
   docs/armor-set-builder.md, "Sets of the progression guide". */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const LIST = path.join(ROOT, "dev", "rank-sets.json");
const PAGE = path.join(ROOT, "guide-frontier-progression.html");
const Calc = require("../js/armor-calc.js");
const Rules = require("../js/armor-search.js");
const Icons = require("../js/game-icons.js");
const SLOTS = ["head", "chest", "arms", "waist", "legs"];
const WEAPON_KIND = { 1: "ranged", 5: "ranged", 10: "ranged" };

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* The site's set data, as the builder's search loads it. */
function loadData() {
  const pieces = {};
  SLOTS.forEach((slot) => { pieces[slot] = readJson("data/armor/" + slot + ".json"); });
  const weaponTypes = readJson("data/weapons/index.json");
  const data = Rules.setData({ rules: readJson("data/armor/rules.json"), index: readJson("data/armor/index.json"), weaponTypes,
    pieces, decoSources: readJson("data/armor/deco-sources.json"), levelRanks: readJson("data/armor/level-ranks.json") });
  weaponTypes.types.forEach((t) => Rules.addWeapons(t.class, readJson("data/weapons/" + t.slug + ".json")));
  return data;
}

/* What the calculator says about a set of the list; throws when the set is not sound. */
function compute(data, entry) {
  const result = Calc.compute(entry.set, { rules: data.R, gender: "", anyWeaponSlots: 0,
    piece: (slot, id) => data.byId[slot][id] || null,
    weapon: (cls, id) => (data.weapons[cls] || {})[id] || null,
    item: (id) => data.items[id] || null });
  if (result.problems.length) throw new Error(entry.key + ": " + result.problems.join("; "));
  if (!result.weapon) throw new Error(entry.key + ": unknown weapon");
  const works = result.active.filter((a) => a.works && !a.negative && !a.dropped && !a.idle);
  entry.show.forEach((name) => {
    if (!works.some((a) => a.name === name)) throw new Error(entry.key + ": the set does not give " + name);
  });
  return { result, skills: [...new Set(works.map((a) => a.skill))] };
}

function icon(look, name) {
  return '<img src="' + Icons.iconUrl(look.key) + '" srcset="' + Icons.iconUrl(look.key, 2) + ' 2x" alt="' + esc(name) +
    '" title="' + esc(name) + '" width="32" height="32" loading="lazy" decoding="async" />';
}

function card(data, looks, entry) {
  const [cls, weaponId] = entry.set.weapon;
  const pics = [icon(Icons.equipmentLook(looks, { kind: WEAPON_KIND[cls] || "melee", id: weaponId }), data.weapons[cls][weaponId].name)]
    .concat(entry.set.armour.map(([slot, id]) => icon(Icons.equipmentLook(looks, { slot, id }), data.byId[slot][id].name)));
  const links = [];
  if (entry.id) links.push('<a class="rs-see" href="/community-sets.html?id=' + entry.id + '">See the set</a>');
  links.push('<a href="/set-builder.html#s=' + Calc.encode(entry.set) + '">Open in the Set builder</a>');
  return '<li class="rs-card" id="set-' + entry.key + '">\n' +
    '<p class="rs-name"><strong>' + esc(entry.name) + "</strong> " + esc(entry.for) + "</p>\n" +
    '<p class="rs-pics">' + pics.join("") + "</p>\n" +
    '<p class="rs-skills">' + entry.show.map(esc).join(" · ") + "</p>\n" +
    '<p class="rs-links">' + links.join(" ") + "</p>\n</li>";
}

function box(data, looks, rank, sets) {
  const count = sets.length === 1 ? "1 set" : sets.length + " sets";
  return '<details class="rs-box" id="' + rank + '-sets">\n<summary><strong>Sets for this rank</strong> <span>' + count +
    "</span></summary>\n<ul>\n" + sets.map((s) => card(data, looks, s)).join("\n") + "\n</ul>\n</details>";
}

function write(html, data, list) {
  const looks = readJson("data/equipment-icons.json");
  const ranks = [...new Set(list.sets.map((s) => s.rank))];
  ranks.forEach((rank) => {
    const begin = "<!-- rank-sets:" + rank + ":begin -->", end = "<!-- rank-sets:" + rank + ":end -->";
    const from = html.indexOf(begin), to = html.indexOf(end);
    if (from < 0 || to < from) throw new Error("guide-frontier-progression.html has no markers for " + rank);
    html = html.slice(0, from + begin.length) + "\n" + box(data, looks, rank, list.sets.filter((s) => s.rank === rank)) + "\n" + html.slice(to);
  });
  return html;
}

/* The list as it is kept in git: one line per set code and per short list. */
function format(list) {
  const lines = JSON.stringify(list, null, 1);
  return lines.replace(/"(suits|show)": \[([^\]]*)\]/g, (m, key, body) => '"' + key + '": [' + body.trim().split(/,\n\s*/).join(", ") + "]")
    .replace(/"set": \{[\s\S]*?"cuffs": \[\]\s*\}/g, (m) => '"set": ' + JSON.stringify(JSON.parse(m.slice(7)))) + "\n";
}

function setIds(list, text) {
  const posted = new Set();
  text.split(",").forEach((pair) => {
    const [key, id] = pair.split("=").map((s) => s.trim());
    const entry = list.sets.find((s) => s.key === key);
    if (!entry) throw new Error("no set " + key + " in dev/rank-sets.json");
    if (id === undefined || !/^(|[1-9]\d*)$/.test(id)) throw new Error(pair + ": give key=number, or key= to take it out");
    entry.id = id ? Number(id) : null;
  });
  list.sets.forEach((s) => {
    if (s.id && posted.has(s.id)) throw new Error("two sets have the number " + s.id);
    posted.add(s.id);
  });
}

function main(args) {
  const list = JSON.parse(fs.readFileSync(LIST, "utf8"));
  const data = loadData();
  list.sets.forEach((s) => compute(data, s));
  const before = fs.readFileSync(PAGE, "utf8");
  if (args[0] === "--check") {
    if (write(before, data, list) !== before) {
      console.log("guide-frontier-progression.html: the set boxes differ from dev/rank-sets.json; run node dev/make-rank-sets.js");
      return 1;
    }
    console.log("guide-frontier-progression.html: " + list.sets.length + " sets, the boxes match dev/rank-sets.json");
    return 0;
  }
  if (args[0] === "--ids") { setIds(list, args[1] || ""); fs.writeFileSync(LIST, format(list)); }
  else if (args.length) throw new Error("unknown argument " + args[0]);
  fs.writeFileSync(PAGE, write(before, data, list));
  console.log("guide-frontier-progression.html: " + list.sets.length + " sets written, " + list.sets.filter((s) => s.id).length + " with a number");
  return 0;
}

module.exports = { loadData, compute, format, write, setIds };
if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
