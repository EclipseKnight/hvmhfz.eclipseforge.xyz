/* A fake API for the account page's Game setup tab, for dev/check-account-qol.js and its pictures. Each call of create()
   is an account of its own, so parts of the check can run side by side.

     const fake = create({ pre: "off", ps3: null, ... });   // see DEFAULTS
     await fake.route(contextOrPage);                       // answers every request to the API, blocks the outside world
     fake.puts        [["/viewer", {...}], ...]             // every PUT below /api/account/qol, in order ("" = the switches)
     fake.refuse      { "/chat": [400, { message: "..." }] }  // that path's PUTs are refused
     fake.s           the stored values and what the answer sends; change it and reload the page

   The option names, texts and fields are those of hvmhfz_rest_api's qol package (29 Dec 2026, with the
   PS3's skip button, Wider menus and the guide window's "show"; PS3_WINDOW() is what it sends with hvmhfz.ps3.bounty-style on). "today: true" with PS3_TODAY() is the API that was live on 25 Dec 2026, before them. */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml" };
const API = "https://api.hvmhfz.eclipseforge.xyz";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" };
const TOKEN = "e30." + Buffer.from(JSON.stringify({ exp: 4102444800 })).toString("base64url") + ".x";
const LOCKED = "Switch to the pre-release (mods) to try these";

const CUP = "Turned off by itself in Speedrun Cup and VS Bracket quests; a cup time or VS result made while a viewer was showing does not count.";
// bit, id, name, description, revealsHiddenInfo, minPatch
const FEATURES = [
  [0, "trueRaw", "True raw attack", "Shows weapon attack as the true value damage uses, without the weapon-class multiplier (a Great Sword's 1022 shows as 213), on the status screen, guild card, equipment and smithy weapon details, the equipment list and the Partner screen. Display only: damage and the server's numbers do not change; gunlance shells keep their damage.", false, "1.20"],
  [1, "trueElement", "True element", "Shows weapon element and status values as the weapon stores them, without the 0 the game adds at the end (Fire 250 shows as 25, Poison 120 as 12), on the equipment and smithy weapon details, the equipment list and item details. Display only: damage and the server's numbers do not change.", false, "1.20"],
  [2, "boxSwap", "Box swap", "Outside a quest, a small item box in town, the halls and lobbies opens the smithy box (sell and upgrade without walking to the smithy). With a quest accepted, during a quest and in the Tore's base it stays the item box.", false, "1.22-pre1"],
  [3, "quickRetire", "Quick retire", "Leave a quest at once with your retire key (set under Keys; default Ctrl+R) instead of the menu. Optionally retire automatically when you cart (after 1-3 carts) or when your health reaches 0. The quest ends as a retire from the menu does.", false, "1.22-pre1"],
  [4, "skipCompleteWait", "Skip the quest-complete wait", "After you clear a quest, skip the wait before the results: always, or only when you press your skip key (set under Keys). The clear and its time are recorded before the skip.", false, "1.22-pre1"],
  [8, "quickTalk", "Remote talk", "Talk to a chosen NPC or object in town from anywhere with a key (up to 5 keys, set under Keys). In the game, target the NPC or object and press Shift + the key once to remember it on this PC; then the key alone talks to it.", false, "1.22-pre1"],
  [5, "iframeViewer", "Iframe viewer", "Draws bars over the game for your invulnerability frames (iframes) and hitstop, the iframe count next to the bar, and a red flash when a hit lands on you. It shows frame counts the game hides. " + CUP, true, "1.22-pre1"],
  [6, "damageNumbers", "Damage numbers", "Shows the damage of your own hits as numbers over the monster: yellow and larger for critical hits, blue for negative ones, cyan when the element part is larger. It shows numbers the game hides. " + CUP, true, "1.22-pre1"],
  [9, "damageMeter", "Damage meter", "Shows, per monster, the damage each hunter dealt this quest, their share, damage per second, hits and critical rate in a small panel in a corner, and a summary when the quest ends. It shows numbers the game hides. " + CUP, true, "1.22-pre1"],
  // not a real option: the page must show what the API lists, also an id it does not know
  [12, "monsterBar", "Monster health bar", "Shows the monster's remaining health. A made-up option.", true, "1.22-pre1"]
];
const SHARPNESS = "Shows a number right of the game's sharpness gauge: how many hits before the colour drops (a normal hit uses one point). Works without the other viewers. Turned off by itself in Speedrun Cup and VS Bracket quests.";
const CONTROLLER = "Shows A/B/X/Y, LB/RB, LT/RT and LS/RS in the game's button prompts instead of the PlayStation symbols. Takes effect at your next login.";

const DEFAULTS = () => ({
  on: [],                   // ids of the switches that are on
  unknown: false,           // list the made-up "monsterBar" too
  leaveOut: [],             // ids the list does not have (an older API)
  omit: [],                 // keys of the answer that are not sent (an older API): "viewer", "guide", "chatBubbles", ...
  pre: "off",               // "off": all in the stable patch; "locked": 1.22 is a pre-release and the account on Stable;
                            // "open": the account is on that pre-release
  stable: "v1.53",          // the stable patch while "pre" is "off"; before v1.53 the guide window's "show" is a test option
  slot: false,              // the account is on a pre-release slot, whatever "pre" says
  keys: { retireKey: "Ctrl+R", retireOnDeath: "off", retireCarts: 1, skipWaitKey: null, talkKeys: [null, null, null, null, null] },
  viewer: { iframeBar: true, iframeCount: false, hitstopBar: true, hitIndicator: false, position: "left", size: "large" },
  damageNumbers: { othersHits: true, size: "large", showMoveId: false, multiHit: "spread", weakSpotStar: true, elementsApart: false },
  damageMeter: { corner: "bottomLeft", size: "small", showHealth: false, statusBuildUp: false, effectiveHp: false, dpsGraph: false, timeToKill: false },
  sharpness: false,
  controller: "playstation",
  chatBubbles: { on: true, types: "localParty", size: "normal", seconds: 6, ownLines: true, linesPerHunter: 3, style: "outlined" },
  telemetry: { send: true, chosen: false },
  panel: { openKey: "Ctrl+F10", controllerCombo: true },
  extraStored: false,
  rebind: { select: { pad: "default", key: "none" }, l3: { pad: "default", key: "none" }, r3: { pad: "default", key: "none" } },
  rebindStored: false,
  guide: { mode: "auto", size: "normal", show: "always" },   // without "show": an API before 28 Dec 2026
  text: { preset: "game", previewYellow: false, widerMenus: true },
  today: false,             // the API before the PS3 update of parts 495 and 503: no "widerMenus", /rebind wants every "key"
  ps3: null                 // null: an API without "ps3"; else what it sends
});

const PS3_TODAY = () => ({ player: true, bounty: { popups: true, size: "normal", popupSound: "default", goldSound: "same", menuButton: "r1" },
  meter: { smallMonsters: "auto", questSummary: true }, camera: { freeCamera: false, flySpeed: 4 } });
const PS3 = () => Object.assign(PS3_TODAY(), { buttons: { skipButton: "none" } });
const PS3_WINDOW = () => { const p = PS3(); p.meter.bountyStyle = "cards"; return p; };

function create(options) {
  const s = Object.assign(DEFAULTS(), options || {});
  const fake = { s, puts: [], refuse: {}, gets: 0, gate: null, slowGet: 0 /* ms */ };

  fake.answer = () => {
    const pre = s.pre !== "off";
    const lock = (is) => ({ preReleaseOnly: is, preReleaseSlot: is ? "mods" : null, lockedMessage: is && s.pre === "locked" ? LOCKED : null });
    const out = {
      features: FEATURES.filter((f) => (f[1] !== "monsterBar" || s.unknown) && !s.leaveOut.includes(f[1])).map(([bit, id, name, description, revealsHiddenInfo, minPatch]) =>
        Object.assign({ id, bit, name, description, revealsHiddenInfo, minPatch, enabled: s.on.includes(id) }, lock(pre && minPatch !== "1.20"))),
      flags: FEATURES.reduce((n, f) => (s.on.includes(f[1]) ? n | (1 << f[0]) : n), 0),
      takesEffect: "next login", keys: s.keys, viewer: s.viewer, damageNumbers: s.damageNumbers, damageMeter: s.damageMeter,
      sharpness: Object.assign({ hitsLeft: s.sharpness, name: "Show sharpness hits left", description: SHARPNESS, revealsHiddenInfo: true, minPatch: "1.22-pre1" }, lock(pre)),
      controller: Object.assign({ buttons: s.controller, name: "Controller buttons", description: CONTROLLER, minPatch: "1.22-pre1" }, lock(pre)),
      stablePatch: pre ? "v1.20" : s.stable, channel: s.pre === "open" || s.slot ? "pre:mods" : "stable",
      chatBubbles: s.chatBubbles, telemetry: s.telemetry, panel: s.panel, extraStored: s.extraStored,
      rebind: s.rebind, rebindStored: s.rebindStored, textPreset: s.text.preset, previewYellow: s.text.previewYellow, widerMenus: s.text.widerMenus, guide: s.guide, guideStored: false
    };
    if (s.ps3) out.ps3 = s.ps3;
    if (s.today) { delete out.widerMenus; out.guide = { mode: s.guide.mode, size: s.guide.size }; }
    s.omit.forEach((k) => { delete out[k]; });
    return JSON.parse(JSON.stringify(out));
  };

  // stores the change; gives the API's message when it refuses it
  function store(where, body) {
    if (where === "") Object.entries(body).forEach(([id, on]) => { s.on = s.on.filter((x) => x !== id).concat(on ? [id] : []); });
    else if (where === "/keys") s.keys = body;
    else if (where === "/viewer") s.viewer = Object.assign({}, s.viewer, body);
    else if (where === "/damage-numbers") s.damageNumbers = Object.assign({}, s.damageNumbers, body);
    else if (where === "/damage-meter") s.damageMeter = Object.assign({}, s.damageMeter, body);
    else if (where === "/sharpness") s.sharpness = body.hitsLeft;
    else if (where === "/controller") s.controller = body.buttons;
    else if (where === "/guide" && Object.keys(body).some((k) => !(k in s.guide))) return "Unknown guide window option";
    else if (where === "/guide") s.guide = Object.assign({}, s.guide, body);
    else if (where === "/rebind") {
      const rows = ["select", "l3", "r3"];
      if (Object.keys(body).length !== 3 || rows.some((r) => !body[r] || !body[r].pad || (s.today && !body[r].key))) return "All three rows are required";
      rows.forEach((r) => { s.rebind[r] = Object.assign({}, s.rebind[r], body[r]); });   // a row without "key" keeps its key
      s.rebindStored = true;
    }
    else if (where === "/ps3") {
      const parts = Object.values(s.ps3).filter((p) => p && typeof p === "object");
      if (Object.keys(body).some((k) => !parts.some((p) => k in p))) return "Unknown option";
      Object.entries(body).forEach(([k, v]) => parts.forEach((p) => { if (k in p) p[k] = v; }));
    }
    else {
      if (where === "/chat") s.chatBubbles = Object.assign({}, s.chatBubbles, body);
      else if (where === "/panel") s.panel = Object.assign({}, s.panel, body.openKey === null ? { openKey: "Ctrl+F10" } : body);
      else if (where === "/telemetry") s.telemetry = { send: body.send, chosen: true };
      else if (where === "/text") {
        if (Object.keys(body).some((k) => !(k in s.text) || (s.today && k === "widerMenus"))) return "Unknown option";
        s.text = Object.assign({}, s.text, body);
      } else throw new Error("fake API: no such path " + where);
      s.extraStored = true;
    }
  }

  // no PUT is answered until the function this gives is called
  fake.hold = () => { let open; fake.gate = new Promise((r) => { open = r; }); return () => { fake.gate = null; open(); }; };

  fake.route = async (target) => {
    await target.addInitScript((t) => {
      localStorage.setItem("hvmhfz.token", t);
      localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() }));
    }, TOKEN);
    await target.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    await target.route(API + "/**", async (route) => {
      const req = route.request();
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
      const p = new URL(req.url()).pathname;
      const reply = (status, body) => route.fulfill({ status, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
      if (p.startsWith("/api/account/qol")) {
        const where = p.slice("/api/account/qol".length);
        if (req.method() === "GET") { fake.gets++; if (fake.slowGet) await new Promise((r) => setTimeout(r, fake.slowGet)); return fake.fail ? reply(500, { message: "boom" }) : reply(200, fake.answer()); }
        const body = JSON.parse(req.postData());
        fake.puts.push([where, body]);
        if (fake.gate) await fake.gate;
        if (fake.refuse[where]) return reply(fake.refuse[where][0], fake.refuse[where][1]);
        const refused = store(where, body);
        return refused ? reply(400, { error: refused }) : reply(200, fake.answer());
      }
      if (p === "/api/account") return reply(200, { username: "hunter", roles: ["ROLE_USER"], characters: 0, lastLogin: null });
      if (p === "/api/public/road/versions") return reply(200, [
        { sha256: "z".repeat(64), name: "Zenith Road", soloName: "Original", live: true }, { sha256: "o".repeat(64), name: "Original Road", soloName: "Zenith" }]);
      if (p === "/api/account/road-preference") return reply(200, { sha: "", soloSha: "" });
      if (p === "/api/account/patch-channel") return reply(200, { channel: "stable", slot: null, eligible: false, confirmationRequired: true, slotsAvailable: true,
        slots: [{ slot: "mods", version: "v1.53-pre1", notes: ["Hold R3 to lock the camera"], published: "2026-12-25T18:00:00Z" }], currentPatch: "v1.52",
        characters: [{ id: 5, name: "Aldra", clientPatch: 152, clientPatchName: "v1.52", clientPatchSeenAt: "2026-12-25T22:00:00Z" }, { id: 6, name: "Bexo", clientPatch: null }] });
      return reply(200, p.endsWith("/distributions") ? { global: [], targeted: [] } : []);
    });
  };
  return fake;
}

// the site itself, on a free port of this machine: { base, close }
function serve() {
  const server = http.createServer((req, res) => {
    fs.readFile(path.join(root, decodeURIComponent(req.url.split("?")[0])), (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(req.url.split("?")[0])] || "application/octet-stream" });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ base: "http://127.0.0.1:" + server.address().port, close: () => server.close() })));
}

module.exports = { create, serve, PS3, PS3_WINDOW, PS3_TODAY, FEATURES, SHARPNESS, CONTROLLER, LOCKED };
