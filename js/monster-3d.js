/* The 3D window of a monster, with the hit parts of the models site's monsters.html (an ES module, loaded by
   js/models.js on the first click: HvModels.openMonster). three.js, the monster's glb and its parts file all come from
   the models site (base); nothing of them is copied here.

   The models site's files (hvmhfz_re tools/models/build_monsters.py): monster/<key>.glb carries each vertex's hit part
   in COLOR_0 red x 255 (not a colour: read back, then the vertex colours are dropped); monster/<key>.json lists the
   parts (hitzone row and break part), the hitzone rows per quest class and state, and the break values.
   Point at a part (mouse) or tap it (touch): it lights up and its values show under the picture. Animate plays the
   idle loop from the game's motion bank. The same rules as the models site's js/monsters-site.js (keep them alike). */
const COLS = ["cut", "impact", "shot", "fire", "water", "ice", "thunder", "dragon", "stun"];
const LABEL = { cut: "Cut", impact: "Impact", shot: "Shot", fire: "Fire", water: "Water", ice: "Ice", thunder: "Thunder", dragon: "Dragon", stun: "Stun" };
const WEAK = { cut: 45, impact: 45, shot: 45, fire: 20, water: 20, ice: 20, thunder: 20, dragon: 20, stun: 1000 };
const CLASSES = { 0: "Low Rank", 1: "High Rank", 3: "HR100+ and Hardcore", 7: "G Rank", 9: "Zenith" };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let libs = null;
function loadLibs(base) {
  if (!libs) {
    const v = base + "viewer/vendor/three/";
    libs = Promise.all([import(v + "three.module.min.js"), import(v + "addons/controls/OrbitControls.js"),
      import(v + "addons/loaders/GLTFLoader.js"), import(v + "addons/libs/meshopt_decoder.module.js")])
      .then((m) => ({ THREE: m[0], OrbitControls: m[1].OrbitControls, GLTFLoader: m[2].GLTFLoader, MeshoptDecoder: m[3].MeshoptDecoder }))
      .catch((e) => { libs = null; throw e; });
  }
  return libs;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

let ui = null, modal = null, session = null, returnTo = null;

function build(Modal, onClose) {
  modal = Modal.create({ id: "hvm-monster-modal", wide: true, stack: true, className: "hvm-modal hvm-monster-modal", onClose });
  ui = {};
  const body = modal.body;
  const view = body.appendChild(el("div", "hvm-view"));
  ui.stage = view.appendChild(el("div", "hvm-stage"));
  ui.msg = view.appendChild(el("p", "hvm-msg"));
  ui.msg.setAttribute("role", "status");
  ui.card = body.appendChild(el("div", "hvm-card"));
  ui.card.setAttribute("aria-live", "polite");
  const tools = body.appendChild(el("div", "hvm-tools"));
  const field = (label, id) => {
    const l = tools.appendChild(el("label", "hvm-field"));
    l.appendChild(el("span", "hvm-field-label", label));
    const s = l.appendChild(el("select"));
    s.id = id;
    return s;
  };
  ui.form = field("Form", "hvm-m-form");
  ui.cls = field("Quest", "hvm-m-cls");
  ui.state = field("State", "hvm-m-state");
  ui.animate = tools.appendChild(el("button", "ghost-btn small hvm-animate", "Animate"));
  ui.animate.type = "button";
  ui.animate.setAttribute("aria-pressed", "false");
  ui.animate.hidden = true;
  ui.reset = tools.appendChild(el("button", "ghost-btn small hvm-reset", "Reset view"));
  ui.reset.type = "button";
  ui.reset.setAttribute("data-modal-focus", "");
  ui.site = tools.appendChild(el("a", "ghost-btn small hvm-site", "Open on the models site"));
  ui.site.target = "_blank";
  ui.site.rel = "noopener";
  body.appendChild(el("p", "hvm-help", "Drag to turn it, the mouse wheel or a pinch to zoom. Point at a part (or tap it) to see its hitzone " +
    "values. Models and textures from the game (© CAPCOM)."));
}

/** Opens the window: ctx = { base, Modal (HvModal), entries: [manifest entries of one monster], key, title, siteUrl(key) }. */
export async function open(ctx) {
  const { base, Modal, entries } = ctx;
  if (!modal) {
    build(Modal, () => {
      if (session && session.dispose) session.dispose();
      session = null;
      ui.stage.textContent = "";
      const back = returnTo;
      returnTo = null;
      if (back && back.isConnected && typeof back.focus === "function") back.focus({ preventScroll: true });
    });
  }
  returnTo = document.activeElement;
  const mine = {};
  session = mine;
  modal.setTitle(ctx.title ? ctx.title + " in 3D" : "View in 3D");
  ui.msg.hidden = false;
  ui.msg.textContent = "Loading the 3D viewer…";
  ui.card.textContent = "";
  delete modal.dialog.dataset.ready;
  ui.form.textContent = "";
  entries.forEach((e) => { const o = ui.form.appendChild(el("option", null, e.form || "Normal")); o.value = e.key; });
  ui.form.value = ctx.key;
  ui.form.parentNode.hidden = entries.length < 2;
  modal.open();
  let L;
  try { L = await loadLibs(base); } catch (e) { fail(e); return; }
  if (session !== mine || !modal.isOpen()) return;
  start(L, mine, ctx);
}

function fail(e) {
  ui.msg.hidden = false;
  ui.msg.textContent = "The 3D model could not be loaded (" + (e && e.message ? e.message : "no answer") + ").";
  if (modal) modal.dialog.dataset.ready = "error";
}

function start({ THREE, OrbitControls, GLTFLoader, MeshoptDecoder }, mine, ctx) {
  const { base, entries } = ctx;
  const stage = ui.stage;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b130d);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3028, 2.0));
  const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(3, 5, 4); scene.add(sun);
  const rim = new THREE.DirectionalLight(0xbcd0ff, 0.9); rim.position.set(-4, 2, -5); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  const clock = new THREE.Clock();
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

  let info = null, root = null, meshes = [], mixer = null, action = null, home = null;
  let hover = -1, pinned = -1, showing = 0, animOn = false, mouse = null, frameNo = 0, current = null;

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  // a per-vertex tint (rgb + amount) mixed over the lit colour: how a part lights up
  function addTint(mat) {
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = "attribute vec4 hlc;\nvarying vec4 vHlc;\n" +
        sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvHlc = hlc;");
      sh.fragmentShader = "varying vec4 vHlc;\n" + sh.fragmentShader.replace("#include <dithering_fragment>",
        "gl_FragColor.rgb = mix(gl_FragColor.rgb, vHlc.rgb, vHlc.a);\n#include <dithering_fragment>");
    };
    mat.customProgramCacheKey = () => "hlc";
  }

  const cls = () => (info ? info.by_class[ui.cls.value] : null);
  function values(g) {
    const c = cls(), r = c ? c.rows[Math.min(+ui.state.value, c.rows.length - 1)] : null, row = r && r[g.hitzone];
    return row ? Object.fromEntries(COLS.map((k, i) => [k, row[i]])) : null;
  }
  const active = () => (pinned >= 0 ? pinned : hover);
  const unnamed = (n) => /^(part|hitzone) \d+$/.test(n);
  // a part's label: the break part's community name, else its hitzone row's, else "part N"
  const label = (g) => (unnamed(g.break_name) && !unnamed(g.hitzone_name) ? g.hitzone_name : g.break_name);

  function cardHtml(g) {
    const v = values(g), c = cls();
    const br = c && c.breaks ? c.breaks[g.break_part] : null;
    const hz = /^hitzone \d+$/.test(g.hitzone_name) ? "hitzone row " + g.hitzone : esc(g.hitzone_name) + " hitzone (row " + g.hitzone + ")";
    let h = `<p class="hvm-card-head"><b>${esc(label(g))}</b> <span>${hz}</span></p>`;
    if (!v) return h + '<p class="hvm-hint">No hitzone values for this quest class.</p>';
    h += '<dl class="hvm-hz">';
    for (const k of COLS) if (v[k] != null) h += `<div class="${v[k] >= WEAK[k] ? "weak" : ""}"><dt>${LABEL[k]}</dt><dd>${v[k]}</dd></div>`;
    if (br != null) h += `<div><dt>Break</dt><dd>${br}</dd></div>`;
    return h + "</dl>";
  }

  function paint() {
    if (!info) return;
    const a = active();
    for (const m of meshes) {
      const hg = m.geometry.getAttribute("_hitgroup"), t = m.geometry.getAttribute("hlc");
      for (let i = 0; i < t.count; i++) {
        const g = hg ? hg.getX(i) : -1;
        if (g === a && a >= 0) t.setXYZW(i, 1.0, 0.62, 0.1, 0.6);
        else t.setXYZW(i, 0, 0, 0, a >= 0 ? 0.25 : 0); // dim the rest while a part is lit
      }
      t.needsUpdate = true;
    }
    ui.card.innerHTML = a >= 0 ? cardHtml(info.groups[a]) :
      '<p class="hvm-hint">' + (info.groups.length ? "Point at a part of the monster, or tap it, to see its hitzone values." :
        "This model has no hit parts to show.") + "</p>";
  }

  function states(want) {
    const c = cls(), n = c ? c.rows.length : 1;
    ui.state.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i}">${i === 0 ? "Normal" : "State " + i}</option>`).join("");
    ui.state.value = String(Math.min(+(want || 0), n - 1));
    ui.state.disabled = n < 2;
  }

  function centre() { root.updateMatrixWorld(true); return new THREE.Box3().setFromObject(root, true).getCenter(new THREE.Vector3()); }

  // Animate: the idle loop from the game's motion bank; off = back to the still (bind) pose
  function setAnimate(on) {
    if (!mixer || on === animOn) return;
    const before = centre();
    animOn = on;
    ui.animate.setAttribute("aria-pressed", String(on));
    if (on) { action.reset().play(); mixer.update(0); } else action.stop();
    const d = centre().sub(before); // keep the monster where it was on the screen (the loop stands it up)
    camera.position.add(d); controls.target.add(d); controls.update();
    if (home) { home.pos.add(d); home.target.add(d); }
  }

  function fit() {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const mid = box.getCenter(new THREE.Vector3());
    const r = box.getBoundingSphere(new THREE.Sphere()).radius;
    const half = Math.min(THREE.MathUtils.degToRad(camera.fov / 2),
      Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
    const dir = new THREE.Vector3(0.9, 0.45, 1.0).normalize();
    camera.position.copy(mid).addScaledVector(dir, r / Math.sin(half) * 0.8);
    camera.near = r / 50; camera.far = r * 20; camera.updateProjectionMatrix();
    controls.target.copy(mid); controls.update();
    home = { pos: camera.position.clone(), target: mid.clone() };
  }

  async function show(key) {
    const token = ++showing;
    const e = entries.find((x) => x.key === key) || entries[0];
    ui.msg.hidden = false;
    ui.msg.textContent = "Loading the model…";
    delete modal.dialog.dataset.ready;
    ui.site.href = ctx.siteUrl(e.key);
    let doc, gltf;
    try {
      [doc, gltf] = await Promise.all([
        fetch(base + "monster/" + e.key + ".json").then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }),
        loader.loadAsync(base + "monster/" + e.key + ".glb")]);
    } catch (err) { if (token === showing && session === mine) fail(err); return; }
    if (token !== showing || session !== mine) return;
    if (root) { scene.remove(root); root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
    current = e; info = doc; root = gltf.scene; meshes = []; hover = -1; pinned = -1; animOn = false;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const col = o.geometry.getAttribute("color");
      if (col) {
        const a = new Uint16Array(col.count);
        for (let i = 0; i < col.count; i++) a[i] = Math.round(col.getX(i) * 255);
        o.geometry.setAttribute("_hitgroup", new THREE.BufferAttribute(a, 1));
        o.geometry.deleteAttribute("color");
      }
      o.material = o.material.clone();
      o.material.vertexColors = false;
      o.material.metalness = 0; o.material.roughness = Math.max(o.material.roughness, 0.75);
      addTint(o.material);
      o.geometry.setAttribute("hlc", new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 4), 4));
      o.frustumCulled = false;
      meshes.push(o);
    });
    scene.add(root);
    const clip = gltf.animations && gltf.animations[0];
    mixer = clip ? new THREE.AnimationMixer(root) : null;
    action = clip ? mixer.clipAction(clip) : null;
    ui.animate.hidden = !clip;
    ui.animate.setAttribute("aria-pressed", "false");
    resize();
    fit();
    const ks = Object.keys(info.by_class).sort((a, b) => a - b);
    ui.cls.innerHTML = ks.map((k) => `<option value="${k}">${CLASSES[k] || esc(info.by_class[k].name)}</option>`).join("") ||
      '<option value="">No values</option>';
    ui.cls.disabled = ks.length < 2;
    if (info.class != null) ui.cls.value = String(info.class);
    states(0);
    ui.form.value = e.key;
    ui.msg.textContent = info.groups.length ? "" : "No hit parts for this model.";
    ui.msg.hidden = !ui.msg.textContent;
    paint();
    modal.dialog.dataset.ready = "ok";
  }

  // pointer: hover with a mouse, tap on touch
  function pick(x, y) {
    const rect = renderer.domElement.getBoundingClientRect();
    ptr.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(meshes, false)[0]; // a skinned mesh raycasts against the current pose
    const hg = hit && hit.object.geometry.getAttribute("_hitgroup");
    return hg ? hg.getX(hit.face.a) : -1;
  }
  function hoverAt(m) {
    if (animOn) for (const o of meshes) if (o.isSkinnedMesh) o.computeBoundingSphere();
    const g = pick(m.x, m.y);
    if (g !== hover) { hover = g; paint(); }
  }
  const dom = renderer.domElement;
  dom.addEventListener("pointermove", (ev) => {
    if (!info || ev.buttons || ev.pointerType === "touch") return;
    mouse = { x: ev.clientX, y: ev.clientY };
    hoverAt(mouse);
  });
  dom.addEventListener("pointerleave", () => { mouse = null; if (hover !== -1) { hover = -1; paint(); } });
  let down = null;
  dom.addEventListener("pointerdown", (ev) => { down = [ev.clientX, ev.clientY]; });
  dom.addEventListener("pointerup", (ev) => {
    if (!info || !down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 6) return;
    if (animOn) for (const o of meshes) if (o.isSkinnedMesh) o.computeBoundingSphere();
    const g = pick(ev.clientX, ev.clientY);
    pinned = g === pinned ? -1 : g;
    paint();
  });

  ui.form.onchange = () => show(ui.form.value);
  ui.cls.onchange = () => { states(ui.state.value); paint(); };
  ui.state.onchange = paint;
  ui.reset.onclick = () => { if (home) { camera.position.copy(home.pos); controls.target.copy(home.target); controls.update(); } };
  ui.animate.onclick = () => setAnimate(!animOn);

  renderer.setAnimationLoop(() => {
    const dt = clock.getDelta();
    if (animOn) {
      mixer.update(dt);
      if (mouse && ++frameNo % 3 === 0) hoverAt(mouse); // the part under a still mouse changes as it moves
    }
    controls.update();
    renderer.render(scene, camera);
  });

  mine.dispose = () => {
    showing++;
    renderer.setAnimationLoop(null);
    ro.disconnect();
    controls.dispose();
    if (root) root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    renderer.dispose();
    renderer.forceContextLoss();
    dom.remove();
    ui.form.onchange = ui.cls.onchange = ui.state.onchange = ui.reset.onclick = ui.animate.onclick = null;
  };
  mine.viewer = { hoverGroup: (g) => { hover = g; paint(); }, info: () => info };
  show(ctx.key);
}
