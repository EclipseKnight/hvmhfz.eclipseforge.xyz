/* Model pictures and the 3D viewer of a weapon or armour piece (window.HvModels), from the models site
   (EclipseKnight/hv-models: a glb file and a 256 px WebP picture of every model, manifests that map the game's
   ids to them). BASE below is the one place that names the models site.

     HvModels.picture(slot, id, { name, size: "list" | "tree" | "big", open: true })
         -> a fixed-size box (nothing moves when it fills) holding the model's picture, lazy-loaded; with open (the
            default) a button that opens the 3D viewer. A quiet placeholder when the piece has no model.
     HvModels.figure(slot, id, name)       -> the big picture with "View in 3D" and "Open on the models site" under it
     HvModels.viewButton(slot, id, name)   -> a "View in 3D" button
     HvModels.open({ slot, id } | { set: { gender, head, chest, arms, waist, legs, weapon: [kind, id] } }, { title, gender })
         -> the 3D viewer in the shared modal (js/modal.js, stacked over an open one): orbit, wheel or pinch zoom,
            Male / Female for armour, Reset view, "Download for Blender (.glb)" (the models site's viewer/export-glb.js,
            loaded on the first press), "Open on the models site"; three.js loads on the first open only
     HvModels.siteUrl(spec, gender)        -> that piece, weapon or set on the models site
     HvModels.monsterPicture(page, { name, size, open, zenith }) / monsterFigure(page, name, { zenith })
         -> the same for a monster, by its page slug on the main site (/monster.html?m=): a picture, "View in 3D" and
            "Open on the models site". The 3D window is the models site's own monster viewer (its ES module
            js/monster-viewer.js, imported from BASE on the first open: the same controls as its monsters.html: hit
            parts with hitzone values, Quest, State, Colour by, hit capsules, the parts list, every motion with Play,
            Loop, Follow, speed and a frame scrubber, Download for Blender); its "Open on the models site" carries what is on show (form,
            motion, colour, capsules). zenith: the Zenith model when the models site has one for the monster. No
            model: the box stays hidden (no placeholder, no broken image).

   slot: head, chest, arms, waist, legs (armour) or melee, ranged (weapons); id: the game's id, as on
   /equipment.html?slot=&id=. The manifests (about 20 KB gzipped each) load once per page, when the first picture of
   their kind is asked for. An armour picture shows the male model, or the female one when only female hunters can
   wear the piece (the models site draws one per gender). Styles: css/models.css. */
(function () {
  "use strict";

  var BASE = window.HV_MODELS_BASE || "https://eclipseknight.github.io/hv-models/";   // the models site; ends with /
  var VIEWER = "viewer/viewer.js?v=2";   // the models site's viewer module (ES module, three.js r170 beside it)
  var ARMOUR = { head: 1, chest: 1, arms: 1, waist: 1, legs: 1 };
  var manifests = {};    // manifest name -> Promise of its JSON (null when it cannot be loaded)
  var viewerModule = null;
  var MONSTER_VIEWER = "js/monster-viewer.js?v=9";   // the models site's monster viewer (ES module; the same one its monsters.html uses)
  var PICTURES = 2;   // one more when the models site's monster pictures are drawn again: browsers keep the old ones (js/hunter-card.js and dev/make-og.py have the same)
  var monsterModule = null;
  var mModal = null, mUi = null, mViewer = null, mSession = null, mReturnTo = null;
  var modal = null, viewer = null, current = null, currentTitle = "", returnTo = null;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function manifest(slot) {
    var name = slot === "monster" ? "monsters" : ARMOUR[slot] ? "armour-" + slot : "weapon";
    if (!manifests[name]) {
      manifests[name] = fetch(BASE + "manifest/" + name + ".json").then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      }).catch(function () { return null; });
    }
    return manifests[name];
  }

  /* The model file of an item: { path, gender } (armour: the male model, the female one when only female hunters
     can wear it), or null. The same rule as the models site's viewer.js armourPath / weaponPath. */
  function modelOf(man, slot, id, gender) {
    if (!man) return null;
    var model, path;
    if (ARMOUR[slot]) {
      var g = gender || (man.m[id] != null ? "m" : "f");
      model = (man[g] || [])[id];
      if (model == null) return null;
      path = man.path.replace("{g}", g).replace("{model}", model);
      return { path: man.alias[path] || path, gender: g };
    }
    model = (man[slot] || [])[id];
    if (model == null) return null;
    path = "weapon/w" + String.fromCharCode(101 + Math.floor(model / 1000)) + ("00" + (model % 1000)).slice(-3) + ".glb";
    return { path: man.alias[path] || path, gender: null };
  }

  /** Promise of { src, gender } of the item's picture, or null when it has no model. */
  function thumb(slot, id) {
    return manifest(slot).then(function (man) {
      var m = modelOf(man, slot, Number(id));
      return m ? { src: BASE + "thumb/" + m.path.replace(/\.glb$/, ".webp"), gender: m.gender } : null;
    });
  }

  var SIZES = { list: 48, tree: 32, hero: 132, big: 256 };

  function picture(slot, id, opts) {
    opts = opts || {};
    var size = SIZES[opts.size] ? opts.size : "list";
    var px = SIZES[size];
    var name = opts.name || "";
    var open = opts.open !== false;
    var box = el(open ? "button" : "span", "hvm-pic hvm-pic-" + size + " is-loading");
    if (open) {
      box.type = "button";
      box.setAttribute("aria-label", "View " + (name || "it") + " in 3D");
      box.title = "View in 3D";
    }
    box.dataset.slot = slot;
    box.dataset.id = String(id);
    thumb(slot, id).then(function (t) {
      box.classList.remove("is-loading");
      if (!t) {
        box.classList.add("is-none");
        box.title = "No 3D model";
        if (open) { box.disabled = true; box.setAttribute("aria-label", "No 3D model of " + (name || "it")); }
        return;
      }
      var img = el("img");
      // the name is beside a list picture (and a button's label says it); the big one names the piece
      img.alt = size === "big" ? (name ? name + ", the model" : "The model") : "";
      img.width = px;
      img.height = px;
      img.decoding = "async";
      if (size !== "big") img.loading = "lazy";
      img.addEventListener("load", function () { box.classList.add("is-in"); });
      img.addEventListener("error", function () { box.classList.add("is-none"); img.remove(); });
      img.src = t.src;
      box.appendChild(img);
      box.dataset.gender = t.gender || "";
    });
    if (open) {
      box.addEventListener("click", function (e) {
        e.stopPropagation();
        HvModelsOpen({ slot: slot, id: Number(id) }, { title: name, gender: box.dataset.gender || null });
      });
    }
    return box;
  }

  function viewButton(slot, id, name) {
    var b = el("button", "ghost-btn small hvm-view-btn", "View in 3D");
    b.type = "button";
    b.addEventListener("click", function () {
      thumb(slot, id).then(function (t) {
        HvModelsOpen({ slot: slot, id: Number(id) }, { title: name, gender: t && t.gender });
      });
    });
    return b;
  }

  /** The big picture with "View in 3D" and "Open on the models site" under it, for the top of a piece's detail or page. */
  function figure(slot, id, name) {
    var box = el("div", "hvm-figure");
    box.appendChild(picture(slot, id, { name: name, size: "big" }));
    var actions = box.appendChild(el("p", "hvm-figure-actions"));
    actions.appendChild(viewButton(slot, id, name));
    thumb(slot, id).then(function (t) {
      if (!t) {
        actions.textContent = "";
        actions.appendChild(el("span", "hvm-none-note", "No 3D model of this piece."));
        return;
      }
      var a = actions.appendChild(el("a", "hvm-site-link", "Open on the models site"));
      a.href = siteUrl({ slot: slot, id: Number(id) }, t.gender);
      a.target = "_blank";
      a.rel = "noopener";
    });
    return box;
  }

  /* ---- monsters ---- */

  /* The manifest's entries of one main-site monster page: { normal, zenith, all } (null when it has none). A page that
     has two plain models (Uruki and Costumed Uruki) shows the one with hit parts. */
  function monsterEntries(man, page) {
    if (!man || !page) return null;
    var list = (man.monsters || []).filter(function (e) { return e.page === page; });
    if (!list.length) return null;
    function best(zenith) {
      var c = list.filter(function (e) { return !!e.form === zenith; });
      c.sort(function (a, b) { return (b.parts - a.parts) || (a.id - b.id); });
      return c[0] || null;
    }
    var normal = best(false), zenith = best(true);
    return { normal: normal, zenith: zenith, all: [normal, zenith].filter(Boolean) };
  }

  /** Promise of { entry, src, entries, zenith } for a monster page, or null when the models site has no model of it. */
  function monsterThumb(page, wantZenith) {
    return manifest("monster").then(function (man) {
      var m = monsterEntries(man, page);
      if (!m) return null;
      var entry = (wantZenith && m.zenith) || m.normal || m.zenith;
      return { entry: entry, entries: m.all, zenith: !!entry.form, hasZenith: !!m.zenith,
        src: BASE + "thumb/monster/" + entry.key + ".webp?v=" + PICTURES };
    });
  }

  function monsterSiteUrl(key) { return BASE + "monsters.html?m=" + encodeURIComponent(key); }

  /* The monster's 3D window: the shared modal (stacked), the viewer mounted in it on each open and disposed on close. */
  function buildMonsterModal() {
    mModal = window.HvModal.create({ id: "hvm-monster-modal", wide: true, stack: true, className: "hvm-modal hvm-monster-modal", onClose: function () {
      if (mViewer) { mViewer.dispose(); mViewer = null; }
      mSession = null;
      var back = mReturnTo;
      mReturnTo = null;
      if (back && back.isConnected && typeof back.focus === "function") back.focus({ preventScroll: true });
    } });
    mUi = {};
    var body = mModal.body;
    mUi.msg = body.appendChild(el("p", "hvm-msg hvm-m-msg"));
    mUi.msg.setAttribute("role", "status");
    mUi.mount = body.appendChild(el("div", "hvm-m-mount"));
    var tools = body.appendChild(el("div", "hvm-tools"));
    tools.appendChild(el("span", "hvm-help", "Models, textures and motions from the game (© CAPCOM)."));
    mUi.site = tools.appendChild(el("a", "ghost-btn small hvm-site", "Open on the models site"));
    mUi.site.target = "_blank";
    mUi.site.rel = "noopener";
  }

  function openMonster(t, title) {
    if (!window.HvModal) return;
    if (!mModal) buildMonsterModal();
    if (mViewer) { mViewer.dispose(); mViewer = null; }
    mReturnTo = document.activeElement;
    var mine = {};
    mSession = mine;
    mModal.setTitle(title ? title + " in 3D" : "View in 3D");
    mUi.msg.hidden = false;
    mUi.msg.textContent = "Loading the 3D viewer…";
    mUi.site.href = monsterSiteUrl(t.entry.key);
    delete mModal.dialog.dataset.ready;
    mModal.open();
    if (!monsterModule) monsterModule = import(BASE + MONSTER_VIEWER).catch(function (e) { monsterModule = null; throw e; });
    monsterModule.then(function (m) {
      if (mSession !== mine || !mModal.isOpen()) return;
      mUi.msg.hidden = true;
      mViewer = m.mountMonsterViewer(mUi.mount, {
        entries: t.entries, key: t.entry.key, pickLabel: "Form", optionLabel: function (e) { return e.form || "Normal"; },
        compact: true, idPrefix: "hvm-m-", status: mModal.dialog,
        onChange: function (q) { mUi.site.href = BASE + "monsters.html?" + q.toString(); }
      });
      var reset = mViewer.root.querySelector(".mm-reset");
      if (reset) reset.focus({ preventScroll: true });
    }).catch(function (e) {
      if (mSession !== mine) return;
      mUi.msg.hidden = false;
      mUi.msg.textContent = "The 3D viewer could not be loaded (" + (e && e.message ? e.message : "no answer") + ").";
      mModal.dialog.dataset.ready = "error";
    });
  }

  /** A picture box of a monster (like picture()); it fills in later, and stays hidden when there is no model. */
  function monsterPicture(page, opts) {
    opts = opts || {};
    var size = SIZES[opts.size] ? opts.size : "list";
    var px = SIZES[size];
    var name = opts.name || "";
    var open = opts.open !== false;
    var box = el(open ? "button" : "span", "hvm-pic hvm-pic-" + size + " is-loading");
    box.hidden = true;   // nothing at all for a monster without a model
    if (open) {
      box.type = "button";
      box.setAttribute("aria-label", "View " + (name || "it") + " in 3D");
      box.title = "View in 3D";
    }
    box.dataset.page = page;
    function fill(t) {
      box.textContent = "";
      box.classList.remove("is-in");
      if (!t) { box.hidden = true; return; }
      box.hidden = false;
      box.classList.remove("is-loading");
      box._thumb = t;
      var img = el("img");
      img.alt = size === "big" || size === "hero" ? (name ? name + ", the model" : "The model") : "";
      img.width = px;
      img.height = px;
      img.decoding = "async";
      if (size !== "big" && size !== "hero") img.loading = "lazy";
      img.addEventListener("load", function () { box.classList.add("is-in"); });
      img.addEventListener("error", function () { box.hidden = true; img.remove(); });
      img.src = t.src;
      box.appendChild(img);
      box.dataset.key = t.entry.key;
    }
    box.setZenith = function (on) { return monsterThumb(page, on).then(fill); };
    box.setZenith(!!opts.zenith);
    if (open) {
      box.addEventListener("click", function (e) {
        e.stopPropagation();
        if (box._thumb) openMonster(box._thumb, name);
      });
    }
    return box;
  }

  /** The picture with "View in 3D" and "Open on the models site" under it, hidden until the manifest has answered and
      for a monster with no model. figure.setZenith(bool) swaps the model. */
  function monsterFigure(page, name, opts) {
    opts = opts || {};
    var box = el("div", "hvm-figure hvm-figure-monster");
    box.hidden = true;
    var pic = box.appendChild(monsterPicture(page, { name: name, size: "hero", zenith: opts.zenith }));
    var actions = box.appendChild(el("p", "hvm-figure-actions"));
    var view = actions.appendChild(el("button", "ghost-btn small hvm-view-btn", "View in 3D"));
    view.type = "button";
    var link = actions.appendChild(el("a", "hvm-site-link", "Open on the models site"));
    link.target = "_blank";
    link.rel = "noopener";
    function sync(t) {
      box.hidden = !t;
      if (t) { link.href = monsterSiteUrl(t.entry.key); view._thumb = t; }
    }
    view.addEventListener("click", function () { if (view._thumb) openMonster(view._thumb, name); });
    monsterThumb(page, !!opts.zenith).then(sync);
    box.setZenith = function (on) {
      return pic.setZenith(on).then(function () { return monsterThumb(page, on).then(sync); });
    };
    return box;
  }

  /** The address of a piece, weapon or set on the models site (its index.html reads ?slot=&id=&g=). */
  function siteUrl(spec, gender) {
    var q = new URLSearchParams();
    if (spec.set) {
      q.set("slot", "set");
      ["head", "chest", "arms", "waist", "legs"].forEach(function (s) { if (spec.set[s]) q.set(s, String(spec.set[s])); });
      if (spec.set.weapon) q.set(spec.set.weapon[0], String(spec.set.weapon[1]));
      q.set("g", gender || spec.set.gender || "m");
    } else {
      q.set("slot", spec.slot);
      q.set("id", String(spec.id));
      if (ARMOUR[spec.slot]) q.set("g", gender || "m");
    }
    return BASE + "?" + q.toString();
  }

  function loadViewer() {
    if (!viewerModule) viewerModule = import(BASE + VIEWER).catch(function (e) { viewerModule = null; throw e; });
    return viewerModule;
  }

  // the modal's parts, made once
  var ui = null;
  function build() {
    modal = window.HvModal.create({ id: "hvm-modal", wide: true, stack: true, className: "hvm-modal", onClose: function () {
      if (viewer) { viewer.dispose(); viewer = null; }
      current = null;
      ui.stage.textContent = "";
      var back = returnTo;
      returnTo = null;
      if (back && back.isConnected && typeof back.focus === "function") back.focus({ preventScroll: true });
    } });
    ui = {};
    var body = modal.body;
    var view = body.appendChild(el("div", "hvm-view"));
    ui.stage = view.appendChild(el("div", "hvm-stage"));
    ui.msg = view.appendChild(el("p", "hvm-msg"));
    ui.msg.setAttribute("role", "status");
    var tools = body.appendChild(el("div", "hvm-tools"));
    ui.genders = tools.appendChild(el("span", "hvm-genders"));
    ui.genders.setAttribute("role", "group");
    ui.genders.setAttribute("aria-label", "Hunter");
    ui.g = {};
    [["m", "Male"], ["f", "Female"]].forEach(function (g) {
      var b = ui.genders.appendChild(el("button", "ghost-btn small hvm-g", g[1]));
      b.type = "button";
      b.dataset.g = g[0];
      b.addEventListener("click", function () { setGender(g[0]); });
      ui.g[g[0]] = b;
    });
    ui.reset = tools.appendChild(el("button", "ghost-btn small hvm-reset", "Reset view"));
    ui.reset.type = "button";
    ui.reset.setAttribute("data-modal-focus", "");
    ui.reset.addEventListener("click", function () { if (viewer) viewer.resetView(); });
    ui.dl = tools.appendChild(el("button", "ghost-btn small hvm-export", "Download for Blender (.glb)"));
    ui.dl.type = "button";
    ui.dl.title = "The model on show as a .glb file: in Blender, File > Import > glTF 2.0";
    ui.dl.addEventListener("click", download);
    ui.site = tools.appendChild(el("a", "ghost-btn small hvm-site", "Open on the models site"));
    ui.site.target = "_blank";
    ui.site.rel = "noopener";
    body.appendChild(el("p", "hvm-help", "Drag to turn it, the mouse wheel or a pinch to zoom. Models and textures from the game (© CAPCOM)."));
  }

  // Download for Blender: the model on show as a .glb (the viewer's exportGlb, the models site's viewer/export-glb.js)
  function fileLabel() {
    var spec = current, g = viewer && viewer.gender === "f" ? "female" : "male";
    if (!spec) return "model";
    if (spec.set) {
      var bits = [g];
      ["head", "chest", "arms", "waist", "legs"].forEach(function (s) { if (spec.set[s]) bits.push(s + " " + spec.set[s]); });
      if (spec.set.weapon) bits.push(spec.set.weapon[0] + " " + spec.set.weapon[1]);
      return (currentTitle || "Set") + " (" + bits.join(", ") + ")";
    }
    return (currentTitle || spec.slot + " " + spec.id) + " (" + spec.slot + " " + spec.id + (ARMOUR[spec.slot] ? ", " + g : "") + ")";
  }
  function download() {
    if (!viewer || !current || !viewer.exportGlb || ui.dl.getAttribute("aria-disabled") === "true") return;
    var spec = current, b = ui.dl, label = fileLabel();
    b.setAttribute("aria-disabled", "true");   // not disabled: the button keeps the focus while it works
    b.textContent = "Preparing…";
    ui.msg.hidden = false;
    ui.msg.textContent = "Preparing the file…";
    Promise.all([import(BASE + "viewer/export-glb.js?v=1"), viewer.exportGlb({ name: label })]).then(function (r) {
      if (current !== spec) return;
      var name = r[0].fileName(label);
      r[0].saveBlob(r[1], name, modal.dialog);
      ui.msg.textContent = "Saved " + name + " (" + (r[1].size / 1048576).toFixed(1) + " MB). In Blender: File > Import > glTF 2.0.";
      modal.dialog.dataset.exported = name;
    }).catch(function (e) {
      if (current !== spec) return;
      ui.msg.textContent = "The file could not be made (" + (e && e.message ? e.message : "no answer") + ").";
      modal.dialog.dataset.exported = "error";
    }).then(function () {
      b.removeAttribute("aria-disabled");
      b.textContent = "Download for Blender (.glb)";
    });
  }

  function report(r) {
    if (!r || r.message === "superseded") return;
    var g = viewer ? viewer.gender : "m";
    ui.msg.textContent = r.ok ? (r.message ? "Not shown: " + r.message + "." : "") : "No 3D model: " + r.message + ".";
    ui.msg.hidden = !ui.msg.textContent;
    ui.g.m.setAttribute("aria-pressed", String(g === "m"));
    ui.g.f.setAttribute("aria-pressed", String(g === "f"));
    ui.site.href = siteUrl(current, current.slot && !ARMOUR[current.slot] ? null : g);
    modal.dialog.dataset.ready = r.ok ? "ok" : "none";
    ui.dl.disabled = !r.ok;
  }

  function setGender(g) {
    if (!viewer || !current) return;
    ui.msg.hidden = false;
    ui.msg.textContent = "Loading the model…";
    viewer.setGender(g).then(report, failed);
  }

  function failed(e) {
    ui.msg.hidden = false;
    ui.msg.textContent = "The 3D model could not be loaded (" + (e && e.message ? e.message : "no answer") + ").";
    if (modal) modal.dialog.dataset.ready = "error";
  }

  function HvModelsOpen(spec, opts) {
    opts = opts || {};
    if (!window.HvModal) return;
    if (!modal) build();
    returnTo = document.activeElement;
    current = spec;
    var armour = !!(spec.set || ARMOUR[spec.slot]);
    var g = opts.gender || (spec.set && spec.set.gender) || "m";
    modal.setTitle(opts.title ? opts.title + " in 3D" : spec.set ? "Your set in 3D" : "View in 3D");
    ui.genders.hidden = !armour;
    ui.g.m.setAttribute("aria-pressed", String(g === "m"));
    ui.g.f.setAttribute("aria-pressed", String(g === "f"));
    ui.site.href = siteUrl(spec, armour ? g : null);
    ui.msg.hidden = false;
    ui.msg.textContent = "Loading the 3D viewer…";
    delete modal.dialog.dataset.ready;
    delete modal.dialog.dataset.exported;
    ui.dl.disabled = true;
    currentTitle = opts.title || "";
    modal.open();
    loadViewer().then(function (m) {
      if (current !== spec || !modal.isOpen()) return;
      if (!viewer) viewer = m.createViewer(ui.stage, { base: BASE, gender: g, background: 0x1b130d });
      ui.msg.textContent = "Loading the model…";
      var p = spec.set ? viewer.showSet(Object.assign({}, spec.set, { gender: g }))
        : armour ? viewer.showPiece(spec.slot, spec.id, g) : viewer.showWeapon(spec.slot, spec.id);
      return p.then(function (r) { if (current === spec) report(r); });
    }).catch(failed);
  }

  window.HvModels = {
    base: BASE, picture: picture, figure: figure, viewButton: viewButton, open: HvModelsOpen, siteUrl: siteUrl, thumb: thumb,
    monsterPicture: monsterPicture, monsterFigure: monsterFigure, monsterThumb: monsterThumb, monsterSiteUrl: monsterSiteUrl,
    viewer: function () { return viewer; }, monsterViewer: function () { return mViewer; }
  };
})();
