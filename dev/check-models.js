/* Checks the model pictures and the 3D viewer (js/models.js, css/models.css) in headless Chromium, at 1280 and 390 px.
 *
 *   NODE_PATH=/root/work/pw-tools/node_modules node dev/check-models.js
 *   MODELS=/root/work/hv-models   the models site's checkout, served on a local port (with Access-Control-Allow-Origin:
 *                                 *, as GitHub Pages sends) as the models base (window.HV_MODELS_BASE); default as shown
 *   MOTIONS=/root/work/hv-models-motions   the motions site's checkout, answering for https://eclipseknight.github.io/hv-models-motions/
 *   HD=/root/work/hv-models-hd   the High Grade models' checkout, answering for https://eclipseknight.github.io/hv-models-hd/
 *                                 (High Grade is on by default, so the monster window loads its glb and parts file there)
 *   SHOTS=/some/dir               screenshots (default /root/work/site-models-shots/)
 *
 * Without a browser: js/models.js names the models site once (BASE) and no other page or script names it (but the
 * changelog, whose dated entries may link its pages).
 * In the browser, on each width:
 *   Weapons (Great Swords): a picture on every row of the first page, at a fixed 48 px before and after it loads, the
 *   first rows' pictures loaded from the models base (thumb/weapon/<file>.webp); ?w=1 opens Iron Sword with the big
 *   picture (256 px) and "View in 3D"; it opens the 3D window (the shared modal, wide) with a WebGL canvas that has drawn
 *   the model (pixels that are not the background), no Male / Female for a weapon, "Open on the models site" =
 *   BASE?slot=melee&id=1; "Download for Blender (.glb)" saves "Iron Sword (melee 1).glb" (a glb with a skin, PNG
 *   textures, no EXT_meshopt_compression, no COLOR_0; the models site's viewer/export-glb.js); Escape closes it and focus
 *   goes back to the button; on the phone the weapon's detail sheet is still open under it.
 *   Armour (head): pictures in the list; a tap on a list picture opens Rathalos Helm in 3D; Female swaps the model and the
 *   link's g=f; × closes it. A female-only piece's picture is the female model; a piece with no model shows the quiet
 *   placeholder (disabled, no image).
 *   Its own page (/equipment.html?slot=head&id=29): the big picture in the hero, its upgrade tree's lines have small
 *   pictures, Open on the models site.
 *   Set builder: a set's cards show the pictures; "View set in 3D" opens the whole set (five pieces and the weapon),
 *   the link has slot=set and every part; the backdrop closes it.
 *   Monsters: the field guide's cards have a plain 48 px picture of the monster's model (Rathalos: em011), none for a
 *   monster with no model (Cactus); /monster.html?m=rathalos shows the figure (picture, View in 3D, Open on the models
 *   site) with the Zenith model on the Zenith rank and the normal one on G rank; no glb before the first open; the 3D
 *   window (the models site's viewer module js/monster-viewer.js and its css, both from the models base) opens on the
 *   Zenith model and draws it, with every control of the models site visible (Form, Quest, State, Colour by, Show hit
 *   capsules, parts list, Motion, Play, Loop, Follow, Speed, frame scrubber, Reset view); the motion list has the still
 *   pose, the idle loop and every motion of motion/em011_e.json; a part under the pointer (a tap on the phone, which
 *   pins it) shows its hitzone values; Colour by Cut tints the parts and goes into the link; Show hit capsules adds and
 *   removes them; a motion plays from the motions site's file (frame counter moving, Pause and the scrubber on), and
 *   "Open on the models site" carries it; the window does not scroll sideways (full width on the phone); Pause pauses;
 *   the form picker swaps the model; Escape closes it and disposes the viewer; opened again, one fresh viewer. A
 *   monster with no model shows no figure at all. The window opens with the idle loop playing (motion= not in the link), the still pose can be picked
 *   (motion=still), another form keeps the motion, and with reduced motion the idle pose stands still. In the reopened window Download for Blender saves "Zenith Rathalos
 *   (em011_e)[ HG].glb" with one animation per motion of motion/em011_e.json, the button keeping the focus.
 *   The page does not scroll sideways, no script errors, three.js is not fetched before the first open.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT = path.resolve(__dirname, "..");
const MODELS = process.env.MODELS || "/root/work/hv-models";
const SHOTS = process.env.SHOTS || "/root/work/site-models-shots";
const MOTIONS = process.env.MOTIONS || "/root/work/hv-models-motions";   // the motions site's checkout (hv-models-motions)
const HD = process.env.HD || "/root/work/hv-models-hd";
const WAIT_MS = Number(process.env.WAIT_MS) || 30000;   // longer on a busy machine: a drawn 3D page can take a minute to photograph
const CLOSE_MS = Math.max(5000, WAIT_MS / 6);   // a window closes at once, but the key waits behind the frames being drawn
let failed = 0;
function check(ok, msg) { if (!ok) { failed++; console.log("FAIL " + msg); } }

/* ---------- static ---------- */
const src = fs.readFileSync(path.join(ROOT, "js/models.js"), "utf8");
// the monster pictures' version: the same number in the three places that ask for one or draw one into a card
const pictures = { "js/models.js": src, "js/hunter-card.js": fs.readFileSync(path.join(ROOT, "js/hunter-card.js"), "utf8"),
  "dev/make-og.py": fs.readFileSync(path.join(ROOT, "dev/make-og.py"), "utf8") };
const versions = Object.keys(pictures).map(function (f) { return (pictures[f].match(/^\s*(?:var |MONSTER_)PICTURES = (\d+)/m) || [])[1]; });
check(versions[0] && versions.every(function (v) { return v === versions[0]; }), "the monster pictures' version differs: " + Object.keys(pictures) + " " + versions);
const PIC = "?v=" + versions[0];
const bases = src.match(/https:\/\/[a-z0-9.-]+\/hv-models\/|https:\/\/models\.hunsterverse\.net\//g) || [];
check(bases.length === 1, "js/models.js names the models site once (BASE), found " + bases.length);
const others = [];
fs.readdirSync(path.join(ROOT, "js")).forEach(function (f) {   // hunter-card.js draws on pages without models.js, from the same HV_MODELS_BASE
  if (f !== "models.js" && f !== "hunter-card.js" && /\.js$/.test(f) && /eclipseknight\.github\.io|models\.hunsterverse\.net/.test(fs.readFileSync(path.join(ROOT, "js", f), "utf8"))) others.push(f);
});
fs.readdirSync(ROOT).forEach(function (f) {   // the changelog's dated entries may link the models site's pages
  if (/\.html$/.test(f) && f !== "changelog.html" && /eclipseknight\.github\.io\/hv-models|models\.hunsterverse\.net/.test(fs.readFileSync(path.join(ROOT, f), "utf8"))) others.push(f);
});
check(!others.length, "only js/models.js names the models site: " + others.join(", "));

const haveModels = fs.existsSync(path.join(MODELS, "manifest/weapon.json")) && fs.existsSync(path.join(MOTIONS, "motion")) &&
  fs.existsSync(path.join(HD, "manifest.json"));
if (!haveModels) console.log("(no models checkout at " + MODELS + ", motions checkout at " + MOTIONS + " or High Grade checkout at " + HD + ": browser part skipped; set MODELS=, MOTIONS= and HD=)");

let chromium = null;
try { chromium = require("playwright").chromium; } catch (e) { /* no browser part */ }

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".glb": "model/gltf-binary" };
const fetched = [];   // models-site paths asked for
const hdFetched = [];   // High Grade-site paths asked for
const motionFetched = [];   // motions-site paths asked for
function serve(root, cors) {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (cors) fetched.push(p);
      const file = path.join(root, p.endsWith("/") ? p + "index.html" : p);
      const head = cors ? { "access-control-allow-origin": "*" } : {};
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, head); res.end(); return; }
      head["content-type"] = TYPES[path.extname(file)] || "application/octet-stream";
      res.writeHead(200, head);
      fs.createReadStream(file).pipe(res);
    }).listen(0, "127.0.0.1", function () { resolve(srv); });
  });
}

/* The 3D window's canvas has drawn something: render once and read the pixels in the same task (no
   preserveDrawingBuffer), count those that are not the background. */
function drawn(pg, which) {
  return pg.evaluate(function (which) {
    var v = window.HvModels[which || "viewer"]();
    if (!v) return -1;
    v.renderer.render(v.scene, v.camera);
    var gl = v.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    var px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    var bg = [px[0], px[1], px[2]], n = 0;
    for (var i = 0; i < px.length; i += 4 * 37) {
      if (Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) > 30) n++;
    }
    return n;
  }, which);
}

/* A screenshot with sel at the top of the screen (under the site bar), once the pictures have faded in. */
async function shot(pg, sel, name) {
  await pg.evaluate(function (s) {
    var e = document.querySelector(s), bar = document.querySelector(".site-nav");
    window.scrollTo({ top: e.getBoundingClientRect().top + scrollY - (bar ? bar.offsetHeight : 0) - 80, behavior: "instant" });
  }, sel);
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: path.join(SHOTS, name) });
}

// clicks a "Download for Blender" button: {name, bytes, json} of the .glb the browser saved (json: its JSON chunk)
async function glbDownload(pg, sel) {
  const both = await Promise.all([pg.waitForEvent("download", { timeout: 180000 }), pg.click(sel)]);
  const buf = fs.readFileSync(await both[0].path());
  const magic = buf.length > 20 && buf.toString("latin1", 0, 4) === "glTF" && buf.readUInt32LE(16) === 0x4e4f534a;
  return { name: both[0].suggestedFilename(), bytes: buf.length, json: magic ? JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12))) : null };
}
function plainGlb(g) {   // what Blender's importer needs: no packed geometry, PNG pictures, no viewer-only vertex data
  if (!g.json) return false;
  const attrs = [];
  (g.json.meshes || []).forEach(function (m) { m.primitives.forEach(function (p) { attrs.push.apply(attrs, Object.keys(p.attributes)); }); });
  return !(g.json.extensionsUsed || []).some(function (e) { return /meshopt|quantization|webp/i.test(e); }) &&
    (g.json.images || []).every(function (i) { return i.mimeType === "image/png"; }) && attrs.indexOf("POSITION") >= 0 &&
    !attrs.some(function (a) { return /^COLOR_|^_/.test(a); }) && (g.json.skins || []).length > 0;
}

async function waitReady(pg, label) {
  try {
    await pg.waitForFunction(function () { var d = document.getElementById("hvm-modal"); return d && d.open && d.dataset.ready; }, null, { timeout: 30000 });
  } catch (e) { check(false, label + ": the 3D window never got ready"); return null; }
  return pg.evaluate(function () { return document.getElementById("hvm-modal").dataset.ready; });
}

async function run() {
  const site = await serve(ROOT, false), models = await serve(MODELS, true);
  const SITE = "http://127.0.0.1:" + site.address().port, BASE = "http://127.0.0.1:" + models.address().port + "/";
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  fs.mkdirSync(SHOTS, { recursive: true });
  try {
    for (const view of [{ name: "desktop", width: 1280, height: 900 }, { name: "phone", width: 390, height: 844 }]) {
      const V2 = view.name;
      const phone = view.name === "phone";
      const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: phone ? 2 : 1,
        hasTouch: phone, isMobile: phone });
      await ctx.addInitScript(function (b) {
        window.HV_MODELS_BASE = b;
        try { localStorage.setItem("hvmhfz.consent", JSON.stringify({ choice: "declined", at: new Date().toISOString() })); } catch (e) { /* */ }
      }, BASE);
      await ctx.route(/api\.hvmhfz|discord\.com|discordapp|frontier\.hunsterverse\.net\/api|challenges\.cloudflare/, function (r) { r.abort(); });
      // the motions site (https://eclipseknight.github.io/hv-models-motions/, named by the models site's viewer) from its checkout
      await ctx.route(/^https:\/\/eclipseknight\.github\.io\/hv-models-motions\//, function (r) {
        const p = new URL(r.request().url()).pathname, file = path.join(MOTIONS, p.replace(/^\/hv-models-motions\//, ""));
        motionFetched.push(p);
        if (!file.startsWith(MOTIONS) || !fs.existsSync(file)) { r.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "" }); return; }
        r.fulfill({ path: file, headers: { "access-control-allow-origin": "*", "content-type": TYPES[path.extname(file)] || "application/octet-stream" } });
      });
      // the High Grade models (the viewer's HD_BASE) from their checkout too, not the live site
      await ctx.route(/^https:\/\/eclipseknight\.github\.io\/hv-models-hd\//, function (r) {
        const p = new URL(r.request().url()).pathname, file = path.join(HD, p.replace(/^\/hv-models-hd\//, ""));
        hdFetched.push(p);
        if (!file.startsWith(HD) || !fs.existsSync(file)) { r.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "" }); return; }
        r.fulfill({ path: file, headers: { "access-control-allow-origin": "*", "content-type": TYPES[path.extname(file)] || "application/octet-stream" } });
      });
      ctx.setDefaultTimeout(WAIT_MS); const pg = await ctx.newPage();
      const errors = [];
      pg.on("pageerror", function (e) { errors.push(e.message); });
      pg.on("console", function (m) { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
      fetched.length = 0;
      hdFetched.length = 0;

      /* ----- Weapons ----- */
      await pg.goto(SITE + "/weapons.html?type=great-sword", { waitUntil: "load" });
      await pg.waitForSelector("#wp-body .hvm-pic");
      const firstSize = await pg.evaluate(function () {
        var b = document.querySelector("#wp-body .hvm-pic").getBoundingClientRect();
        return [Math.round(b.width), Math.round(b.height)];
      });
      await pg.waitForFunction(function () { return document.querySelectorAll("#wp-body .hvm-pic.is-in").length >= 5; }, null, { timeout: 20000 })
        .catch(function () { check(false, V2 + " weapons: list pictures loaded"); });
      const wl = await pg.evaluate(function () {
        var rows = Array.from(document.querySelectorAll("#wp-body tr"));
        var pics = Array.from(document.querySelectorAll("#wp-body .hvm-pic"));
        var first = document.querySelector("#wp-body tr .hvm-pic img");
        var b = pics[0].getBoundingClientRect();
        return { rows: rows.length, pics: pics.length, size: [Math.round(b.width), Math.round(b.height)],
          src: first ? first.getAttribute("src") : "", loading: first ? first.loading : "", alt: first ? first.hasAttribute("alt") : false,
          label: pics[0].getAttribute("aria-label"), three: performance.getEntriesByType("resource").some(function (e) { return /three\.module/.test(e.name); }),
          wide: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      check(wl.rows === 100 && wl.pics === 100, V2 + " weapons: a picture on every row of the first page (" + wl.pics + " of " + wl.rows + ")");
      check(firstSize[0] === 48 && firstSize[1] === 48 && wl.size[0] === 48 && wl.size[1] === 48, V2 + " weapons: pictures 48 px before and after loading: " + firstSize + " / " + wl.size);
      const wman = JSON.parse(fs.readFileSync(path.join(MODELS, "manifest/weapon.json"), "utf8"));
      const wm1 = wman.melee[1], wfile = "weapon/w" + String.fromCharCode(101 + Math.floor(wm1 / 1000)) + String(wm1 % 1000).padStart(3, "0") + ".glb";
      check(wl.src === BASE + "thumb/" + (wman.alias[wfile] || wfile).replace(/\.glb$/, ".webp"), V2 + " weapons: Iron Sword's picture from the models base: " + wl.src);
      check(wl.loading === "lazy" && wl.alt, V2 + " weapons: list pictures lazy with alt");
      check(wl.label === "View Iron Sword in 3D", V2 + " weapons: the picture button's label: " + wl.label);
      check(!wl.three, V2 + " weapons: three.js not loaded before the first open");
      check(!wl.wide, V2 + " weapons: no sideways scroll");
      check(fetched.filter(function (p) { return p === "/manifest/weapon.json"; }).length === 1, V2 + " weapons: the manifest fetched once: " + fetched.filter(function (p) { return /manifest/.test(p); }).join(","));
      await shot(pg, "#wp-body", "weapons-list-" + view.width + ".png");

      // the detail: big picture, View in 3D
      await pg.click('#wp-body tr[data-id="1"] .wp-pick');
      await pg.waitForSelector("#wp-detail .hvm-pic-big.is-in", { timeout: 20000 }).catch(function () { check(false, V2 + " weapons: the detail's big picture"); });
      const det = await pg.evaluate(function () {
        var p = document.querySelector("#wp-detail .hvm-pic-big"), b = p.getBoundingClientRect();
        var a = document.querySelector("#wp-detail .hvm-site-link");
        return { w: Math.round(b.width), h: Math.round(b.height), alt: p.querySelector("img").alt, btn: !!document.querySelector("#wp-detail .hvm-view-btn"),
          site: a ? a.href : "" };
      });
      check(det.w === 256 && det.h === 256, V2 + " weapons: the big picture is 256 px: " + det.w + "x" + det.h);
      check(det.alt === "Iron Sword, the model" && det.btn, V2 + " weapons: the big picture's alt and View in 3D");
      check(det.site === BASE + "?slot=melee&id=1", V2 + " weapons: the detail's models site link: " + det.site);
      if (phone) { await pg.waitForTimeout(600); await pg.screenshot({ path: path.join(SHOTS, "weapons-detail-" + view.width + ".png") }); }
      else await shot(pg, "#wp-split", "weapons-detail-" + view.width + ".png");
      await pg.click("#wp-detail .hvm-view-btn");
      const ready = await waitReady(pg, V2 + " weapons");
      check(ready === "ok", V2 + " weapons: Iron Sword shown in 3D: " + ready);
      await pg.waitForTimeout(400);
      const wm = await pg.evaluate(function () {
        var d = document.getElementById("hvm-modal"), c = d.querySelector("canvas"), r = c ? c.getBoundingClientRect() : null;
        return { canvas: !!c, cw: r ? Math.round(r.width) : 0, ch: r ? Math.round(r.height) : 0, wide: d.classList.contains("is-wide"),
          genders: !d.querySelector(".hvm-genders").hidden, site: d.querySelector(".hvm-site").href, title: d.querySelector(".hv-modal-title").textContent,
          dw: Math.round(d.getBoundingClientRect().width), three: performance.getEntriesByType("resource").some(function (e) { return /three\.module/.test(e.name); }) };
      });
      check(wm.canvas && wm.cw > 200 && wm.ch > 200, V2 + " weapons: a canvas in the 3D window: " + wm.cw + "x" + wm.ch);
      check(wm.three, V2 + " weapons: three.js loaded on the first open");
      check(!wm.genders, V2 + " weapons: no Male / Female for a weapon");
      check(wm.site === BASE + "?slot=melee&id=1", V2 + " weapons: Open on the models site: " + wm.site);
      check(wm.title === "Iron Sword in 3D", V2 + " weapons: the window's title: " + wm.title);
      if (phone) check(wm.dw === view.width, V2 + " weapons: the 3D window is full width on a phone: " + wm.dw);
      check((await drawn(pg)) > 50, V2 + " weapons: the canvas has drawn the model");
      const wdl = await glbDownload(pg, "#hvm-modal .hvm-export").catch(function (e) { return { name: "", error: e.message }; });
      check(wdl.name === "Iron Sword (melee 1).glb" && wdl.bytes > 2000 && plainGlb(wdl), V2 + " weapons: Download for Blender saves a plain glb: " + wdl.name + " " + wdl.bytes + " " + (wdl.error || ""));
      check(/^Saved Iron Sword \(melee 1\)\.glb/.test(await pg.textContent("#hvm-modal .hvm-msg")) && !(await pg.isDisabled("#hvm-modal .hvm-export")), V2 + " weapons: the window says the file was saved");
      await pg.screenshot({ path: path.join(SHOTS, "modal-weapon-" + view.width + ".png") });
      await pg.keyboard.press("Escape");
      await pg.waitForFunction(function () { return !document.getElementById("hvm-modal").open; }, null, { timeout: CLOSE_MS })
        .catch(function () { check(false, V2 + " weapons: Escape closes the 3D window"); });
      await pg.waitForTimeout(300);
      const after = await pg.evaluate(function () {
        var a = document.activeElement;
        return { focus: a ? a.className : "", detail: !document.getElementById("wp-detail").hidden,
          sheet: !!document.querySelector("#wp-detail-modal[open]"), canvas: !!document.querySelector("#hvm-modal canvas"), w: new URL(HvShare.real(), location.origin).searchParams.get("w") };
      });
      check(/hvm-view-btn/.test(after.focus), V2 + " weapons: focus back on View in 3D: " + after.focus);
      check(after.detail && after.w === "1", V2 + " weapons: the weapon's detail still open after the 3D window closed (w=" + after.w + ")");
      if (phone) check(after.sheet, V2 + " weapons: the detail sheet is still open under the 3D window");
      check(!after.canvas, V2 + " weapons: the viewer disposed on close");

      /* ----- Armour ----- */
      await pg.goto(SITE + "/armor.html?slot=head&q=rathalos", { waitUntil: "load" });
      await pg.waitForSelector("#ar-body .hvm-pic.is-in", { timeout: 20000 }).catch(function () { check(false, V2 + " armour: list pictures"); });
      const al = await pg.evaluate(function () {
        var rows = document.querySelectorAll("#ar-body tr[data-key]").length, pics = document.querySelectorAll("#ar-body .hvm-pic").length;
        var helm = document.querySelector('#ar-body tr[data-key="head-29"] .hvm-pic img');
        return { rows: rows, pics: pics, src: helm ? helm.getAttribute("src") : "", wide: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      check(al.rows > 0 && al.rows === al.pics, V2 + " armour: a picture on every row (" + al.pics + " of " + al.rows + ")");
      check(/^http:\/\/127\.0\.0\.1:\d+\/thumb\/armour\/m\/head\/\d+\.webp$/.test(al.src), V2 + " armour: Rathalos Helm's male picture: " + al.src);
      check(!al.wide, V2 + " armour: no sideways scroll");
      await shot(pg, "#ar-body", "armour-list-" + view.width + ".png");
      await pg.click('#ar-body tr[data-key="head-29"] .hvm-pic');
      check((await waitReady(pg, V2 + " armour")) === "ok", V2 + " armour: Rathalos Helm in 3D from the list picture");
      const am = await pg.evaluate(function () {
        var d = document.getElementById("hvm-modal");
        return { genders: !d.querySelector(".hvm-genders").hidden, m: d.querySelector('.hvm-g[data-g="m"]').getAttribute("aria-pressed"),
          site: d.querySelector(".hvm-site").href, title: d.querySelector(".hv-modal-title").textContent };
      });
      check(am.genders && am.m === "true", V2 + " armour: Male / Female shown, Male pressed");
      check(am.site === BASE + "?slot=head&id=29&g=m", V2 + " armour: models site link: " + am.site);
      check(am.title === "Rathalos Helm in 3D", V2 + " armour: title: " + am.title);
      const before = await pg.evaluate(function () { var v = window.HvModels.viewer(); var n = 0; v.scene.traverse(function (o) { if (o.isMesh) n++; }); return n; });
      fetched.length = 0;
      await pg.click('#hvm-modal .hvm-g[data-g="f"]');
      await pg.waitForFunction(function () { return document.querySelector('#hvm-modal .hvm-g[data-g="f"]').getAttribute("aria-pressed") === "true"; }, null, { timeout: 15000 })
        .catch(function () { check(false, V2 + " armour: Female pressed"); });
      await pg.waitForTimeout(300);
      const af = await pg.evaluate(function () { return document.querySelector("#hvm-modal .hvm-site").href; });
      check(af === BASE + "?slot=head&id=29&g=f", V2 + " armour: the link follows the gender: " + af);
      check(fetched.some(function (p) { return /^\/armour\/f\/head\/\d+\.glb$/.test(p); }), V2 + " armour: Female loads the female model: " + fetched.join(","));
      check(before > 0 && (await drawn(pg)) > 50, V2 + " armour: the female model drawn");
      if (phone) await pg.screenshot({ path: path.join(SHOTS, "modal-armour-" + view.width + ".png") });
      await pg.click("#hvm-modal .hv-modal-x");
      await pg.waitForFunction(function () { return !document.getElementById("hvm-modal").open; }, null, { timeout: CLOSE_MS })
        .catch(function () { check(false, V2 + " armour: × closes"); });
      const focusBack = await pg.evaluate(function () { var a = document.activeElement; return a && a.classList.contains("hvm-pic") ? a.dataset.id : ""; });
      check(focusBack === "29", V2 + " armour: focus back on the list picture: " + focusBack);

      // a female-only piece shows the female picture; a piece with no model the placeholder (found from the manifest)
      const sample = JSON.parse(fs.readFileSync(path.join(MODELS, "manifest/armour-head.json"), "utf8"));
      const fOnly = sample.f.findIndex(function (m, i) { return i > 0 && m != null && sample.m[i] == null; });
      const none = sample.m.findIndex(function (m, i) { return i > 0 && m == null && sample.f[i] == null; });
      const probe = await pg.evaluate(function (ids) {
        function wait(el) { return new Promise(function (res) { (function t() { if (!el.classList.contains("is-loading")) res(); else setTimeout(t, 30); })(); }); }
        var a = window.HvModels.picture("head", ids[0], { name: "x" }), b = window.HvModels.picture("head", ids[1], { name: "y" });
        document.body.appendChild(a); document.body.appendChild(b);
        return Promise.all([wait(a), wait(b)]).then(function () {
          var r = { f: a.dataset.gender, fsrc: a.querySelector("img") ? a.querySelector("img").getAttribute("src") : "",
            none: b.classList.contains("is-none"), disabled: b.disabled, img: !!b.querySelector("img"), w: b.getBoundingClientRect().width };
          a.remove(); b.remove();
          return r;
        });
      }, [fOnly, none]);
      check(fOnly < 0 || (probe.f === "f" && /\/thumb\/armour\/f\/head\//.test(probe.fsrc)), V2 + " armour: female-only head " + fOnly + " shows the female picture: " + probe.fsrc);
      check(none < 0 || (probe.none && probe.disabled && !probe.img && probe.w === 48), V2 + " armour: head " + none + " with no model: a disabled 48 px placeholder");

      /* ----- its own page ----- */
      await pg.goto(SITE + "/equipment.html?slot=head&id=29", { waitUntil: "load" });
      await pg.waitForSelector(".item-hero .hvm-pic-big.is-in", { timeout: 20000 }).catch(function () { check(false, V2 + " page: the big picture in the hero"); });
      await pg.waitForSelector(".eq-n-toggle .hvm-pic", { timeout: 20000 }).catch(function () { check(false, V2 + " page: pictures in the upgrade tree"); });
      const ep = await pg.evaluate(function () {
        var t = document.querySelectorAll(".eq-n-toggle .hvm-pic"), b = t[0] ? t[0].getBoundingClientRect() : { width: 0 };
        return { tree: t.length, tw: Math.round(b.width), button: t[0] ? t[0].tagName : "", site: (document.querySelector(".item-hero .hvm-site-link") || {}).href,
          wide: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      check(ep.tree > 0 && ep.tw === 32 && ep.button === "SPAN", V2 + " page: tree lines have 32 px pictures (" + ep.tree + ", " + ep.tw + " px, " + ep.button + ")");
      check(ep.site === BASE + "?slot=head&id=29&g=m", V2 + " page: models site link: " + ep.site);
      check(!ep.wide, V2 + " page: no sideways scroll");
      await pg.screenshot({ path: path.join(SHOTS, "equipment-page-" + view.width + ".png") });
      await pg.click(".item-hero .hvm-view-btn");
      check((await waitReady(pg, V2 + " page")) === "ok", V2 + " page: View in 3D");
      await pg.keyboard.press("Escape");
      await pg.waitForFunction(function () { return !document.getElementById("hvm-modal").open; }, null, { timeout: CLOSE_MS })
        .catch(function () { check(false, V2 + " page: Escape closes"); });
      check(/(\?slot=head&id=29|\/s\/armor\/head-29\.html)$/.test(pg.url()), V2 + " page: the address back to the piece after closing: " + pg.url());

      /* ----- Set builder ----- */
      const set = { v: 1, data: "", weapon: [0, 1, [], []], armour: [["head", 29, 1, []], ["chest", 32, 1, []], ["arms", 32, 1, []], ["waist", 36, 1, []], ["legs", 33, 1, []]], cuffs: [] };
      const code = Buffer.from(JSON.stringify(set), "utf8").toString("base64");
      await pg.goto(SITE + "/set-builder.html#s=" + code, { waitUntil: "load" });
      await pg.waitForSelector("#sb-app[data-ready]", { timeout: 30000 });
      await pg.waitForFunction(function () { return document.querySelectorAll("#sb-editor .sb-card-top .hvm-pic.is-in").length >= 6; }, null, { timeout: 20000 })
        .catch(function () { check(false, V2 + " set builder: pictures on the six cards"); });
      check(await pg.locator("#sb-editor .sb-3d").count() === 1, V2 + " set builder: View set in 3D");
      await shot(pg, "#sb-editor", "set-builder-" + view.width + ".png");
      fetched.length = 0;
      await pg.click("#sb-editor .sb-3d");
      check((await waitReady(pg, V2 + " set builder")) === "ok", V2 + " set builder: the set in 3D");
      const sm = await pg.evaluate(function () {
        var d = document.getElementById("hvm-modal");
        return { site: d.querySelector(".hvm-site").href, title: d.querySelector(".hv-modal-title").textContent };
      });
      const su = new URL(sm.site);
      check(su.origin + su.pathname === BASE.replace(/\/$/, "/") && su.searchParams.get("slot") === "set" && su.searchParams.get("head") === "29" &&
        su.searchParams.get("legs") === "33" && su.searchParams.get("melee") === "1" && su.searchParams.get("g") === "m", V2 + " set builder: the set's link: " + sm.site);
      check(fetched.filter(function (p) { return /\.glb$/.test(p); }).length === 6, V2 + " set builder: five pieces and the weapon loaded: " + fetched.filter(function (p) { return /\.glb$/.test(p); }).join(","));
      check(sm.title === "Your set in 3D", V2 + " set builder: title: " + sm.title);
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: path.join(SHOTS, "modal-set-" + view.width + ".png") });
      // the backdrop (outside the window; the phone sheet has none: × there)
      if (!phone) await pg.mouse.click(5, view.height - 5); else await pg.click("#hvm-modal .hv-modal-x");
      await pg.waitForFunction(function () { return !document.getElementById("hvm-modal").open; }, null, { timeout: CLOSE_MS })
        .catch(function () { check(false, V2 + " set builder: the backdrop (×) closes"); });
      await pg.waitForTimeout(300);
      check(/^#s=/.test(new URL(pg.url()).hash), V2 + " set builder: the set's address kept after closing");

      /* ----- Monsters: the field guide's pictures, a monster page's figure and its 3D window ----- */
      await pg.goto(SITE + "/monsters.html?q=rathalos", { waitUntil: "load" });
      await pg.waitForSelector(".monster-tile");
      await pg.waitForFunction(function () { return document.querySelector(".monster-tile .hvm-pic.is-in"); }, null, { timeout: 20000 })
        .catch(function () { check(false, V2 + " monsters: the list picture loaded"); });
      const ml = await pg.evaluate(function () {
        var t = Array.from(document.querySelectorAll(".monster-tile")).find(function (x) { return /^Rathalos$/.test(x.querySelector(".monster-name").textContent); });
        var p = t && t.querySelector(".hvm-pic"), i = p && p.querySelector("img"), b = p && p.getBoundingClientRect();
        return { src: i && i.src, tag: p && p.tagName, size: b && [Math.round(b.width), Math.round(b.height)] };
      });
      check(ml.src === BASE + "thumb/monster/em011.webp" + PIC && ml.tag === "SPAN" && ml.size[0] === 48, V2 + " monsters: Rathalos' card has the plain 48 px picture of the normal model: " + JSON.stringify(ml));
      await pg.goto(SITE + "/monsters.html?q=cactus", { waitUntil: "load" });
      await pg.waitForSelector(".monster-tile");
      await pg.waitForTimeout(800);
      const nm = await pg.evaluate(function () {
        var t = document.querySelector(".monster-tile"), p = t.querySelector(".hvm-pic");
        var shown = Array.from(document.querySelectorAll(".monster-tile .hvm-pic")).filter(function (x) { return x.offsetWidth > 0; });
        return { pic: !p || p.hidden, shown: shown.length, name: t.querySelector(".monster-name").textContent };
      });
      check(nm.name === "Cactus" && nm.pic && nm.shown === 0, V2 + " monsters: a monster with no model shows no picture: " + JSON.stringify(nm));
      await pg.goto(SITE + "/monsters.html", { waitUntil: "load" });
      await pg.waitForSelector(".monster-tile");
      await pg.waitForTimeout(1500);
      const broken = await pg.evaluate(function () {
        return Array.from(document.querySelectorAll(".monster-tile .hvm-pic img")).filter(function (i) { return i.complete && i.naturalWidth === 0; }).length;
      });
      check(broken === 0, V2 + " monsters: no broken picture in the list: " + broken);
      await shot(pg, ".monster-tile", "monsters-list-" + view.width + ".png");

      await pg.goto(SITE + "/monster.html?m=rathalos", { waitUntil: "load" });
      await pg.waitForSelector(".hvm-figure-monster:not([hidden]) img", { timeout: 20000 });
      const mp = await pg.evaluate(function () {
        var f = document.querySelector(".hvm-figure-monster");
        return { src: f.querySelector("img").src, link: f.querySelector(".hvm-site-link").href, w: Math.round(f.querySelector(".hvm-pic").getBoundingClientRect().width) };
      });
      check(mp.src === BASE + "thumb/monster/em011_e.webp" + PIC, V2 + " monster page: Rathalos opens on the Zenith rank, so its Zenith model: " + mp.src);
      check(mp.link === BASE + "monsters.html?m=em011_e", V2 + " monster page: the link to the models site: " + mp.link);
      await pg.click(".mg-ranks .chip:nth-child(4)");   // G rank
      await pg.waitForFunction(function (u) { var i = document.querySelector(".hvm-figure-monster img"); return i && i.src === u; }, BASE + "thumb/monster/em011.webp" + PIC, { timeout: 10000 })
        .catch(function () { check(false, V2 + " monster page: the G rank shows the normal model's picture"); });
      check(await pg.evaluate(function () { return document.querySelector(".hvm-site-link").href; }) === BASE + "monsters.html?m=em011", V2 + " monster page: the link follows the form");
      await pg.click(".mg-ranks .chip:nth-child(5)");   // Zenith again
      await pg.waitForFunction(function () { return /em011_e/.test((document.querySelector(".hvm-figure-monster img") || {}).src || ""); }, null, { timeout: 10000 });
      await shot(pg, ".monster-hero", "monster-page-" + view.width + ".png");
      check(!fetched.concat(hdFetched).some(function (p) { return /monster\/.*\.glb$/.test(p); }), V2 + " monster page: no glb is fetched before the first open");
      await pg.click(".hvm-figure-monster .hvm-view-btn");
      try {
        await pg.waitForFunction(function () { var d = document.getElementById("hvm-monster-modal"); return d && d.open && d.dataset.ready; }, null, { timeout: 40000 });
      } catch (e) { check(false, V2 + " monster page: the 3D window never got ready"); }
      check((await pg.evaluate(function () { var d = document.getElementById("hvm-monster-modal"); return d && d.dataset.ready; })) === "ok", V2 + " monster page: the 3D window is ready");
      check(hdFetched.indexOf("/hv-models-hd/monster/em011_e.glb") >= 0 && hdFetched.indexOf("/hv-models-hd/monster/em011_e.json") >= 0, V2 + " monster page: the Zenith glb and its parts file came from the High Grade models site");
      check(fetched.some(function (p) { return p === "/js/monster-viewer.js"; }) && fetched.some(function (p) { return p === "/css/monster-viewer.css"; }), V2 + " monster page: the viewer module and its styles came from the models site");
      const mm = await pg.evaluate(function () {
        var d = document.getElementById("hvm-monster-modal"), q = function (s) { return d.querySelector(s); };
        return { title: q(".hv-modal-title").textContent, site: q(".hvm-site").href, forms: q("#hvm-m-mon").options.length,
          classes: q("#hvm-m-cls").options.length, canvas: !!q(".mv-stage canvas"), parts: d.querySelectorAll("#hvm-m-parts li").length,
          controls: ["#hvm-m-state", "#hvm-m-heat", "#hvm-m-boxes", "#hvm-m-motion", "#hvm-m-play", "#hvm-m-loop", "#hvm-m-follow", "#hvm-m-speed", "#hvm-m-scrub", "#hvm-m-reset"]
            .filter(function (s) { var e = q(s); return !e || !e.offsetParent; }) };
      });
      check(mm.title === "Rathalos in 3D" && mm.canvas && mm.forms === 2 && mm.classes >= 1 && mm.parts > 0 && !mm.controls.length, V2 + " monster page: the window has every control of the models site: " + JSON.stringify(mm));
      check(mm.site === BASE + "monsters.html?m=em011_e", V2 + " monster page: Open on the models site: " + mm.site);
      const now = function () { return pg.evaluate(function () { return window.HvModels.monsterViewer().current(); }); };
      const siteMotion = async function () { return new URL(await pg.getAttribute("#hvm-monster-modal .hvm-site", "href")).searchParams.get("motion"); };
      const i1 = await now();
      await pg.waitForTimeout(700);
      const i2 = await now();
      check(i1 && i1.value === "idle" && !i1.paused && i2.time !== i1.time && (await pg.inputValue("#hvm-m-motion")) === "idle", V2 + " monster page: the window opens with the idle loop playing: " + JSON.stringify([i1, i2]));
      check((await drawn(pg, "monsterViewer")) > 50, V2 + " monster page: the canvas has drawn the model");
      // the motion list: every motion of motion/em011_e.json, the idle loop first
      const mlist = JSON.parse(fs.readFileSync(path.join(MOTIONS, "motion/em011_e.json"), "utf8"));
      await pg.waitForFunction(function () { return document.querySelectorAll("#hvm-m-motion option").length > 2; }, null, { timeout: 20000 })
        .catch(function () { check(false, V2 + " monster page: the motion list loaded"); });
      const mo = await pg.evaluate(function () {
        var o = Array.from(document.querySelectorAll("#hvm-m-motion option")).map(function (x) { return x.value; });
        return { n: o.length, first: o.slice(0, 2) };
      });
      check(mo.n === mlist.motions.length + 2 && mo.first[0] === "" && mo.first[1] === "idle", V2 + " monster page: the motion list has the still pose, the idle loop, then all " + mlist.motions.length + " motions: " + JSON.stringify(mo));
      await pg.selectOption("#hvm-m-motion", "");
      check(!(await now()) && (await siteMotion()) === "still", V2 + " monster page: the still pose can be picked, and the link carries it: " + (await siteMotion()));
      await pg.selectOption("#hvm-m-motion", "idle");
      await pg.waitForFunction(function () { return window.HvModels.monsterViewer().current(); }, null, { timeout: 20000 });
      await pg.click("#hvm-m-play");   // held still for the pointer
      check((await now()).paused && (await siteMotion()) === null, V2 + " monster page: back to the idle loop, the link plain again");
      // a part under the pointer (hover) or finger (tap) lights up and shows its hitzone values
      const cv = await pg.locator("#hvm-monster-modal .mv-stage canvas").boundingBox();
      let card = "";
      for (let k = 0; k < 40 && !/Cut/.test(card); k++) {
        const x = cv.x + cv.width * (0.2 + 0.6 * (k % 8) / 7), y = cv.y + cv.height * (0.3 + 0.4 * Math.floor(k / 8) / 4);
        if (phone) await pg.touchscreen.tap(x, y); else await pg.mouse.move(x, y);
        await pg.waitForTimeout(60);
        card = await pg.locator("#hvm-m-card").innerText();
      }
      check(/Cut/.test(card) && /Break/.test(card), V2 + " monster page: " + (phone ? "tapping" : "pointing at") + " a part shows its hitzone values: " + card.replace(/\n/g, " ").slice(0, 80));
      if (phone) check(new URL(await pg.getAttribute("#hvm-monster-modal .hvm-site", "href")).searchParams.has("part"), V2 + " monster page: a tapped part is pinned (part= in the link)");
      else await pg.mouse.move(cv.x + 4, cv.y + 4);
      // Colour by: the parts take the heat map's colours
      const tinted = function () {
        return pg.evaluate(function () {
          var n = 0;
          window.HvModels.monsterViewer().scene.traverse(function (o) {
            var t = o.isMesh && o.geometry.getAttribute("hlc");
            if (t) for (var i = 0; i < t.count; i += 7) if (t.getX(i) + t.getY(i) + t.getZ(i) > 0 && t.getX(i) !== 1) n++;
          });
          return n;
        });
      };
      const tint0 = await tinted();
      await pg.selectOption("#hvm-m-heat", "cut");
      const tint1 = await tinted();
      check(tint0 === 0 && tint1 > 100, V2 + " monster page: Colour by Cut tints the parts: " + tint0 + " -> " + tint1);
      check(new URL(await pg.getAttribute("#hvm-monster-modal .hvm-site", "href")).searchParams.get("heat") === "cut", V2 + " monster page: the link carries the colour");
      // Show hit capsules on and off
      const capsules = function () {
        return pg.evaluate(function () {
          var n = 0;
          window.HvModels.monsterViewer().scene.traverse(function (o) { if (o.isMesh && o.material && o.material.isMeshBasicMaterial && o.userData.group != null) n++; });
          return n;
        });
      };
      await pg.check("#hvm-m-boxes");
      const caps1 = await capsules();
      await pg.uncheck("#hvm-m-boxes");
      const caps0 = await capsules();
      await pg.check("#hvm-m-boxes");
      check(caps1 > 0 && caps0 === 0 && (await capsules()) === caps1, V2 + " monster page: Show hit capsules toggles the capsules: " + caps1 + " / " + caps0);
      // a motion plays (its file from the motions site), the frame counter moves, Pause stops it, the link carries it
      const pickM = mlist.motions.find(function (r) { return r[1] > 40 && r[0] > 1; }) || mlist.motions[0];
      await pg.selectOption("#hvm-m-motion", String(pickM[0]));
      await pg.waitForFunction(function () { return document.getElementById("hvm-monster-modal").dataset.motion === "ok"; }, null, { timeout: 30000 })
        .catch(function () { check(false, V2 + " monster page: motion " + pickM[0] + " loaded"); });
      check(motionFetched.some(function (p) { return p === "/hv-models-motions/motion/" + mlist.file + ".bin"; }), V2 + " monster page: the motion file came from the motions site: " + motionFetched.join(","));
      const t1 = await pg.evaluate(function () { return window.HvModels.monsterViewer().current(); });
      await pg.waitForTimeout(700);
      const t2 = await pg.evaluate(function () { return window.HvModels.monsterViewer().current(); });
      const frameTxt = await pg.textContent("#hvm-m-frame");
      check(t1 && t1.value === String(pickM[0]) && t2 && !t2.paused && t2.time !== t1.time && /^frame \d+ \/ \d+$/.test(frameTxt), V2 + " monster page: motion " + pickM[0] + " plays: " + JSON.stringify([t1, t2, frameTxt]));
      check((await pg.textContent("#hvm-m-play")) === "Pause" && !(await pg.isDisabled("#hvm-m-scrub")), V2 + " monster page: Pause and the frame scrubber on while it plays");
      const msite = new URL(await pg.getAttribute("#hvm-monster-modal .hvm-site", "href"));
      check(msite.searchParams.get("m") === "em011_e" && msite.searchParams.get("motion") === String(pickM[0]) && msite.searchParams.get("boxes") === "1", V2 + " monster page: Open on the models site carries the motion: " + msite.search);
      await pg.waitForTimeout(500);
      const mw = await pg.evaluate(function () {
        var b = document.querySelector("#hvm-monster-modal .hv-modal-body"), d = document.getElementById("hvm-monster-modal").getBoundingClientRect();
        return { wide: b.scrollWidth > b.clientWidth + 1, dw: Math.round(d.width), dh: Math.round(d.height), scroll: b.scrollHeight > b.clientHeight };
      });
      check(!mw.wide, V2 + " monster page: the window does not scroll sideways");
      if (phone) check(mw.dw === view.width, V2 + " monster page: the window is full width on a phone: " + mw.dw);
      await pg.evaluate(function () { document.querySelector("#hvm-monster-modal .hv-modal-body").scrollTop = 0; });   // the canvas in view
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: path.join(SHOTS, "monster-modal-" + view.width + ".png") });
      if (phone) {   // the controls under the canvas, scrolled to
        await pg.evaluate(function () { var b = document.querySelector("#hvm-monster-modal .hv-modal-body"); b.scrollTop = document.getElementById("hvm-m-cls").getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop - 80; });
        await pg.waitForTimeout(300);
        await pg.screenshot({ path: path.join(SHOTS, "monster-modal-" + view.width + "-controls.png") });
        await pg.evaluate(function () { document.querySelector("#hvm-monster-modal .hv-modal-body").scrollTop = 0; });
      }
      await pg.click("#hvm-m-play");
      const t3 = await pg.evaluate(function () { return window.HvModels.monsterViewer().current(); });
      check(t3 && t3.paused && (await pg.textContent("#hvm-m-play")) === "Play", V2 + " monster page: Pause pauses the motion");
      // the form picker swaps the model
      await pg.selectOption("#hvm-m-mon", "em011");
      await pg.waitForFunction(function () { var d = document.getElementById("hvm-monster-modal"); return d.dataset.ready === "ok" && new URL(d.querySelector(".hvm-site").href).searchParams.get("m") === "em011"; }, null, { timeout: 30000 })
        .catch(function () { check(false, V2 + " monster page: the form picker swaps the model"); });
      check(hdFetched.indexOf("/hv-models-hd/monster/em011.glb") >= 0, V2 + " monster page: the normal form's glb loaded");
      check(((await now()) || {}).value === String(pickM[0]), V2 + " monster page: the other form keeps the motion: " + JSON.stringify(await now()));
      await pg.screenshot({ path: path.join(SHOTS, "monster-modal-normal-" + view.width + ".png") });
      const pressed = Date.now();
      await pg.keyboard.press("Escape");
      await pg.waitForFunction(function () { return !document.getElementById("hvm-monster-modal").open; }, null, { timeout: CLOSE_MS })
        .catch(function () { check(false, V2 + " monster page: Escape closes the 3D window"); });
      if (Date.now() - pressed > 5000) console.log("note: " + V2 + " monster page: the 3D window took " + (Date.now() - pressed) + " ms to close");
      check(!(await pg.evaluate(function () { return !!document.querySelector("#hvm-monster-modal canvas") || !!window.HvModels.monsterViewer(); })), V2 + " monster page: the viewer disposed on close");
      // opened again by a visitor who asked for reduced motion: a fresh viewer on the Zenith model, in the idle pose, still
      await pg.emulateMedia({ reducedMotion: "reduce" });
      await pg.click(".hvm-figure-monster .hvm-view-btn");
      await pg.waitForFunction(function () { var d = document.getElementById("hvm-monster-modal"); return d.open && d.dataset.ready === "ok"; }, null, { timeout: 30000 })
        .catch(function () { check(false, V2 + " monster page: the window opens again"); });
      check(await pg.evaluate(function () { var v = window.HvModels.monsterViewer(); return v && v.entry().key === "em011_e" && v.current() && v.current().value === "idle" && v.current().paused && document.querySelectorAll("#hvm-monster-modal canvas").length === 1; }), V2 + " monster page: opened again, one fresh viewer on the Zenith model, its idle pose standing still (reduced motion)");
      // Download for Blender (last: the export's work and garbage would slow the timed checks above on a busy machine)
      const mdl = await glbDownload(pg, "#hvm-m-export").catch(function (e) { return { name: "", error: e.message }; });
      check(/^Zenith Rathalos \(em011_e\)( HG)?\.glb$/.test(mdl.name) && plainGlb(mdl) && (mdl.json.animations || []).length === mlist.motions.length,
        V2 + " monster page: Download for Blender saves the model with every motion: " + mdl.name + " " + mdl.bytes + " " + (mdl.json ? (mdl.json.animations || []).length : "") + " " + (mdl.error || ""));
      check(/^Saved Zenith Rathalos/.test(await pg.textContent("#hvm-m-export-note")) && (await pg.evaluate(function () { return document.activeElement && document.activeElement.id; })) === "hvm-m-export",
        V2 + " monster page: the viewer says the file was saved, the button keeps the focus");
      await pg.keyboard.press("Escape");
      for (const slug of ["duremudira-1st", "kelbi"]) {
        await pg.goto(SITE + "/monster.html?m=" + slug, { waitUntil: "load" });
        await pg.waitForSelector(".hvm-figure-monster:not([hidden]) img", { timeout: 20000 })
          .catch(function () { check(false, V2 + " monster page: " + slug + " has its figure"); });
      }
      await pg.goto(SITE + "/monster.html?m=cactus", { waitUntil: "load" });
      await pg.waitForSelector(".monster-hero");
      await pg.waitForTimeout(800);
      const nof = await pg.evaluate(function () {
        var f = document.querySelector(".hvm-figure-monster");
        return { hidden: !f || f.offsetWidth === 0, imgs: document.querySelectorAll(".hvm-figure-monster img").length };
      });
      check(nof.hidden && nof.imgs === 0, V2 + " monster page: a monster with no model shows no figure: " + JSON.stringify(nof));
      check(!(await pg.evaluate(function () { return document.documentElement.scrollWidth > innerWidth + 1; })), V2 + " monster page: no sideways scroll");

      check(!errors.length, V2 + ": no script errors: " + errors.slice(0, 3).join(" | "));
      await ctx.close();
    }

    /* ----- the models site (restyled) and its deep links ----- */
    for (const view of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 1 });
      await ctx.route("https://frontier.hunsterverse.net/data/**", function (r) {
        r.fulfill({ path: path.join(ROOT, new URL(r.request().url()).pathname), headers: { "access-control-allow-origin": "*", "content-type": "application/json" } });
      });
      ctx.setDefaultTimeout(WAIT_MS); const pg = await ctx.newPage();
      const errors = [];
      pg.on("pageerror", function (e) { errors.push(e.message); });
      await pg.goto(BASE + "?slot=head&id=29&g=f", { waitUntil: "load" });
      await pg.waitForSelector("body[data-ready]", { timeout: 30000 });
      await pg.waitForSelector(".mv-tile img");
      const ms = await pg.evaluate(function () {
        return { what: document.getElementById("mv-what").textContent, f: document.getElementById("f").getAttribute("aria-pressed"),
          logo: !!document.querySelector(".site-nav .brand-logo"), back: (document.querySelector(".site-nav .nav-cta") || {}).href,
          tiles: document.querySelectorAll(".mv-tile").length, wide: document.documentElement.scrollWidth > innerWidth + 1,
          font: getComputedStyle(document.body).fontFamily };
      });
      check(ms.what === "Rathalos Helm · female" && ms.f === "true", view.width + " models site: ?slot=head&id=29&g=f shows the female Rathalos Helm: " + ms.what);
      check(ms.logo && ms.back === "https://frontier.hunsterverse.net/", view.width + " models site: the Hunsterverse Z bar with the way back");
      check(/Iowan Old Style/.test(ms.font), view.width + " models site: the main site's fonts");
      check(ms.tiles === 60, view.width + " models site: 60 pictures in the grid, " + ms.tiles);
      check(!ms.wide, view.width + " models site: no sideways scroll");
      await pg.screenshot({ path: path.join(SHOTS, "models-site-" + view.width + ".png"), fullPage: view.width > 400 });
      await pg.goto(BASE + "?slot=melee&id=1", { waitUntil: "load" });
      await pg.waitForSelector("body[data-ready]", { timeout: 30000 });
      check((await pg.textContent("#mv-what")) === "Iron Sword", view.width + " models site: ?slot=melee&id=1 shows Iron Sword");
      check(!errors.length, view.width + " models site: no script errors: " + errors.slice(0, 3).join(" | "));
      await ctx.close();
    }
  } finally {
    await browser.close();
    site.close();
    models.close();
  }
}

(async function () {
  if (chromium && haveModels) {
    try { await run(); } catch (e) { check(false, "browser part: " + (e && e.stack || e)); }
  } else if (!chromium) console.log("(Playwright not found: browser part skipped; set NODE_PATH=/root/work/pw-tools/node_modules)");
  if (failed) { console.log(failed + " problem(s)"); process.exit(1); }
  console.log("models OK");
})();
