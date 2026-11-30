#!/usr/bin/env node
/* Checks that data/road-monster-levels.json (the Road builder's monster forms, level rows and Road points) is
   still a byte-for-byte copy of hvmhfz_re's data/road_monster_levels.json (part 318, docs/road-forms.md), and of
   the copies in Erupe (cmd/rengoku-build/road/road_monster_levels.json) and the API
   (src/main/resources/road/road_monster_levels.json) when their paths are given:

     node dev/check-road-forms.js [<hvmhfz_re file>] [<Erupe or API copy> ...]

   The first path defaults to /root/mhfz/hvmhfz_re/data/road_monster_levels.json. To take a new version, copy
   that file over data/road-monster-levels.json (and into Erupe and the API) and bump road.js?v= in road.html.
   Exit code 0 = all equal, 1 = a copy differs, 2 = a file is missing. */
"use strict";

const fs = require("fs");
const path = require("path");

const ours = path.join(__dirname, "..", "data", "road-monster-levels.json");
const args = process.argv.slice(2);
const files = [args[0] || "/root/mhfz/hvmhfz_re/data/road_monster_levels.json"].concat(args.slice(1));

const mine = fs.readFileSync(ours);
let failed = 0;
for (const file of files) {
  if (!fs.existsSync(file)) {
    console.error("missing " + file);
    process.exit(2);
  }
  if (Buffer.compare(fs.readFileSync(file), mine) === 0) {
    console.log("ok   " + file);
  } else {
    failed++;
    console.log("FAIL " + file + " differs from data/road-monster-levels.json");
  }
}
// The page and js/road-rules.js need these keys.
const data = JSON.parse(mine);
for (const key of ["maxLevel", "zenithClassLevels", "levels", "points", "forms"]) {
  if (data[key] === undefined) { failed++; console.log("FAIL no key " + key); }
}
console.log(failed ? failed + " differ" : "road monster data OK");
process.exit(failed ? 1 : 0);
