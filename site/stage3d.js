// tallao Studio home: the blueprint in WebGL (three.js, vendored in vendor/three.min.js).
// The page wireframe floats as exploded layers over a drafting grid, with the +page.svelte it comes
// from lying underneath. Hovering a block lifts it, draws Studio's dashed selection and sends a beam
// down to its line of source. The view switch moves the camera: 3D, Page (flat) and Source (every
// block flies onto its line). The links stay real <a> elements laid over the scene; without WebGL
// this module does nothing and the 2D wireframe in the HTML stays as it is.
import * as T from "./vendor/three.min.js";

const stage = document.querySelector(".stage");
const wrap = stage?.parentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

if (stage && wrap && webgl()) start();

function webgl() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function start() {
  /* ── geometry of the page, in % of the page box, as in styles.css ── */
  const W = 15.5, H = 10;
  // where +page.svelte lies: behind the page, down and to the left so the code shows beside the layers
  const SRC = { x: -2.8, y: -1.8, z: -5.2 };
  const BLOCKS = {
    nav:       { page: [0, 0, 100, 8],       src: [7.5, 33.2, 9, 6],  z: 0.9, line: 5 },
    how:       { page: [0, 12, 64, 44],      src: [7.5, 40.5, 27, 6], z: 1.7, line: 6 },
    start:     { page: [67, 12, 33, 18],     src: [7.5, 47.8, 44, 6], z: 2.7, line: 7 },
    fig:       { page: [67, 33, 33, 23],     src: [7.5, 55.1, 13, 6], z: 1.7, line: 8 },
    section:   { page: [-1, 58, 102, 43],    src: [7.5, 62.4, 20, 6], z: 0.5, line: 9 },
    agents:    { page: [0, 60, 31.5, 40],    src: [9.5, 69.7, 21, 6], z: 1.2, line: 10 },
    security:  { page: [34.25, 60, 31.5, 40], src: [9.5, 77, 23, 6],  z: 1.2, line: 11 },
    questions: { page: [68.5, 60, 31.5, 40], src: [9.5, 84.3, 24, 6], z: 1.2, line: 12 },
  };
  const HREF = { how: "how/", start: "start/", agents: "agents/", security: "security/", questions: "questions/" };
  const ORDER = ["section", "nav", "how", "fig", "agents", "security", "questions", "start"];

  const C = {
    line: new T.Color("#e7dcff"),
    accent: new T.Color("#c084fc"),
    ink: "#f6f2ff", dim: "#a99ad3", faint: "#7a6ea3", tag: "#c084fc",
  };

  /* ── renderer, scene, camera ── */
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  stage.prepend(canvas);
  stage.classList.add("three");
  wrap.classList.add("three-on");

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 200);
  const target = new T.Vector3();

  /* ── the drafting grid, fading out from the middle ── */
  {
    const pos = [], col = [];
    const X = 26, Y = 18, step = 1;
    const fade = (x, y) => Math.max(0, 1 - Math.hypot(x / X, y / Y) * 1.15);
    const seg = (x1, y1, x2, y2) => {
      // split each line so the fade follows the distance from the centre
      const n = 24;
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n;
        const ax = x1 + (x2 - x1) * a, ay = y1 + (y2 - y1) * a, bx = x1 + (x2 - x1) * b, by = y1 + (y2 - y1) * b;
        pos.push(ax, ay, 0, bx, by, 0);
        const major = (Math.abs(x1 - x2) < 1e-6 ? Math.round(x1) : Math.round(y1)) % 4 === 0 ? 1 : 0.55;
        col.push(0.91, 0.86, 1, fade(ax, ay) * 0.16 * major, 0.91, 0.86, 1, fade(bx, by) * 0.16 * major);
      }
    };
    for (let x = -X; x <= X; x += step) seg(x, -Y, x, Y);
    for (let y = -Y; y <= Y; y += step) seg(-X, y, X, y);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(col, 4));
    var grid = new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    grid.position.z = SRC.z - 0.05;
    scene.add(grid);
  }

  /* ── the source file: +page.svelte drawn on a canvas texture ── */
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = 2048;
  srcCanvas.height = Math.round(2048 / 1.55);
  const srcTex = new T.CanvasTexture(srcCanvas);
  srcTex.colorSpace = T.SRGBColorSpace;
  srcTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const A = C.tag, D = C.dim, I = C.ink;
  const CODE = {
    1: [["<script>", A]],
    2: [['  import { Nav, Hero, Button, Figure, Card } from "tallao";', D]],
    3: [["</script>", A]],
    5: [["<Nav", A], [" ", D], ["/>", A]],
    6: [["<Hero>", A], ["How it works", I], ["</Hero>", A]],
    7: [["<Button", A], [' href="/start"', D], [">", A], ["Get started", I], ["</Button>", A]],
    8: [["<Figure", A], [" ", D], ["/>", A]],
    9: [["<section", A], [' class="grid"', D], [">", A]],
    10: [["  ", D], ["<Card>", A], ["Agents", I], ["</Card>", A]],
    11: [["  ", D], ["<Card>", A], ["Security", I], ["</Card>", A]],
    12: [["  ", D], ["<Card>", A], ["Questions", I], ["</Card>", A]],
    13: [["</section>", A]],
  };
  function drawSource() {
    const g = srcCanvas.getContext("2d");
    const w = srcCanvas.width, h = srcCanvas.height, fs = Math.round(w * 0.0165);
    g.clearRect(0, 0, w, h);
    g.fillStyle = "rgba(10,5,26,.55)";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(231,220,255,.22)";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(w * 0.065, 0);
    g.lineTo(w * 0.065, h);
    g.stroke();
    g.font = `500 ${fs}px "JetBrains Mono", ui-monospace, monospace`;
    g.textBaseline = "middle";
    for (let n = 1; n <= 13; n++) {
      const y = h * (0.04 + (n - 1) * 0.073 + 0.03);
      g.fillStyle = C.faint;
      g.textAlign = "right";
      g.fillText(String(n), w * 0.052, y);
      g.textAlign = "left";
      let x = w * 0.085;
      for (const [text, color] of CODE[n] ?? []) {
        g.fillStyle = color;
        g.fillText(text, x, y);
        x += g.measureText(text).width;
      }
    }
    g.fillStyle = C.dim;
    g.font = `500 ${Math.round(fs * 0.9)}px "JetBrains Mono", ui-monospace, monospace`;
    srcTex.needsUpdate = true;
  }
  drawSource();
  document.fonts?.load('500 34px "JetBrains Mono"').then(drawSource, () => {});

  const srcPlane = new T.Mesh(
    new T.PlaneGeometry(W, H),
    new T.MeshBasicMaterial({ map: srcTex, transparent: true, depthWrite: false, side: T.DoubleSide }),
  );
  srcPlane.position.set(SRC.x, SRC.y, SRC.z);
  scene.add(srcPlane);
  const srcEdge = outline(W, H, 0.3);
  srcEdge.position.set(SRC.x, SRC.y, SRC.z);
  scene.add(srcEdge);

  /* ── the page plate the layers stand on ── */
  const plate = outline(W, H, 0.22);
  scene.add(plate);

  /* ── the blocks ── */
  const unitBox = new T.BoxGeometry(1, 1, 1);
  const unitEdges = new T.EdgesGeometry(unitBox);
  const blocks = ORDER.map((key, i) => {
    const def = BLOCKS[key];
    const link = !!HREF[key];
    const deco = !link;
    const group = new T.Group();
    const fill = new T.Mesh(unitBox, new T.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.03, depthWrite: false }));
    const edges = new T.LineSegments(unitEdges, new T.LineBasicMaterial({ color: C.line, transparent: true, opacity: deco ? 0.3 : 0.85 }));
    group.add(fill, edges);
    if (key === "fig") group.add(cross());
    scene.add(group);
    const anchor = link ? stage.querySelector(`a.blk[href="${HREF[key]}"]`) : null;
    const b = {
      key, def, link, deco, group, fill, edges, anchor, i,
      cur: null, from: null, to: null, t0: 0, dur: 1, delay: 0,
      lift: 0, glow: 0,
    };
    fill.userData.block = b;
    return b;
  });
  const linkBlocks = blocks.filter((b) => b.link);

  function cross() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute([-0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5], 3));
    return new T.LineSegments(g, new T.LineBasicMaterial({ color: C.line, transparent: true, opacity: 0.22 }));
  }
  function outline(w, h, opacity) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], 3));
    return new T.LineLoop(g, new T.LineBasicMaterial({ color: C.line, transparent: true, opacity }));
  }

  // a rect in % of the page → centre and size in world units
  function rect([x, y, w, h]) {
    return { cx: -W / 2 + ((x + w / 2) / 100) * W, cy: H / 2 - ((y + h / 2) / 100) * H, sw: (w / 100) * W, sh: (h / 100) * H };
  }
  function srcRect(r) {
    const o = rect(r);
    return { ...o, cx: o.cx + SRC.x, cy: o.cy + SRC.y };
  }
  function pose(b, view) {
    if (view === "source") {
      const r = srcRect(b.def.src);
      return { ...r, z: SRC.z + 0.06, d: 0.02, o: b.key === "section" || b.key === "nav" || b.key === "fig" ? 0 : 1 };
    }
    const r = rect(b.def.page);
    if (view === "page") return { ...r, z: 0.02 + b.i * 0.004, d: 0.02, o: b.key === "section" ? 0 : 1 };
    return { ...r, z: b.def.z, d: 0.16, o: 1 };
  }

  /* ── the selection, the beam and its spark ── */
  const dashed = new T.LineLoop(new T.BufferGeometry(), new T.LineDashedMaterial({ color: C.accent, dashSize: 0.16, gapSize: 0.1, transparent: true }));
  dashed.geometry.setAttribute("position", new T.Float32BufferAttribute(new Float32Array(12), 3));
  dashed.visible = false;
  scene.add(dashed);
  const srcMark = new T.LineLoop(new T.BufferGeometry(), new T.LineDashedMaterial({ color: C.accent, dashSize: 0.12, gapSize: 0.08, transparent: true }));
  srcMark.geometry.setAttribute("position", new T.Float32BufferAttribute(new Float32Array(12), 3));
  srcMark.visible = false;
  scene.add(srcMark);
  const beam = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial({ color: C.accent, transparent: true, opacity: 0.9 }));
  beam.geometry.setAttribute("position", new T.Float32BufferAttribute(new Float32Array(6), 3));
  beam.visible = false;
  scene.add(beam);
  const spark = new T.Mesh(new T.SphereGeometry(0.07, 16, 12), new T.MeshBasicMaterial({ color: "#f3e8ff" }));
  spark.visible = false;
  scene.add(spark);

  function setRect(line, cx, cy, sw, sh, z, pad) {
    const a = line.geometry.attributes.position;
    const x0 = cx - sw / 2 - pad, x1 = cx + sw / 2 + pad, y0 = cy - sh / 2 - pad, y1 = cy + sh / 2 + pad;
    a.array.set([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]);
    a.needsUpdate = true;
    line.computeLineDistances();
  }

  /* ── views ── */
  const CAM = {
    "3d": { az: -0.74, el: 0.4, look: [0.9, -1.5, -1.8], zoom: 1.5 },
    "3d-tall": { az: -0.6, el: 0.46, look: [1.0, -1.4, -1.8], zoom: 1.12 }, // portrait screens
    page: { az: 0, el: 0, look: [0, 0, 0], zoom: 1 },
    source: { az: 0, el: 0, look: [SRC.x, SRC.y, SRC.z], zoom: 1 },
  };
  let view = "3d";
  const cam = { az: CAM["3d"].az - 0.5, el: CAM["3d"].el + 0.25, look: new T.Vector3(...CAM["3d"].look), zoom: 1.5 };
  const fade = { src: 0, grid: 0, plate: 0 };
  const fadeTo = { src: 0.7, grid: 1, plate: 1 };

  function go(next, first = false) {
    view = next;
    stage.classList.toggle("v-source", next === "source");
    stage.classList.toggle("v-page", next === "page");
    const now = performance.now();
    for (const b of blocks) {
      const to = pose(b, next);
      if (first) {
        b.from = { ...to, z: to.z + 7, o: 0 };
        b.delay = reduce ? 0 : 250 + b.i * 120;
        b.dur = reduce ? 1 : 1100;
      } else {
        b.from = { ...b.cur };
        b.delay = reduce ? 0 : b.i * 45;
        b.dur = reduce ? 1 : 900;
      }
      b.to = to;
      b.t0 = now;
      if (!b.cur) b.cur = { ...b.from };
    }
    fadeTo.src = next === "page" ? 0 : next === "source" ? 1 : 0.7;
    fadeTo.grid = next === "3d" ? 1 : 0.45;
    fadeTo.plate = next === "source" ? 0 : 1;
    for (const btn of buttons) btn.setAttribute("aria-pressed", String(btn.dataset.view === next));
  }

  /* ── the view switch: the module owns it once WebGL runs ── */
  const buttons = [...document.querySelectorAll(".view button")];
  for (const btn of buttons) {
    btn.hidden = false;
    btn.addEventListener("click", () => go(btn.dataset.view));
  }

  /* ── pointer: parallax, hover by ray, click ── */
  const ray = new T.Raycaster();
  const ndc = new T.Vector2(9, 9);
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  let hover = null, labelHover = null, focusBlock = null, down = null;

  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  });
  canvas.addEventListener("pointerleave", () => ndc.set(9, 9));
  addEventListener("pointermove", (e) => {
    par.tx = (e.clientX / innerWidth) * 2 - 1;
    par.ty = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });
  canvas.addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY]));
  canvas.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const b = pick();
    if (b) location.href = b.anchor.href;
  });
  for (const b of linkBlocks) {
    b.anchor.addEventListener("mouseenter", () => (labelHover = b));
    b.anchor.addEventListener("mouseleave", () => labelHover === b && (labelHover = null));
    b.anchor.addEventListener("focus", () => (focusBlock = b));
    b.anchor.addEventListener("blur", () => focusBlock === b && (focusBlock = null));
  }
  function pick() {
    if (ndc.x > 2) return null;
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(linkBlocks.map((b) => b.fill), false)[0];
    return hit ? hit.object.userData.block : null;
  }

  /* ── size ── */
  let vw = 1, vh = 1;
  function resize() {
    const r = stage.getBoundingClientRect();
    vw = Math.max(1, r.width);
    vh = Math.max(1, r.height);
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  // distance at which the page box fills the view, with a margin
  function fitDistance(zoom) {
    const v = T.MathUtils.degToRad(camera.fov) / 2;
    const h = Math.atan(Math.tan(v) * camera.aspect);
    const dW = (W * 0.5 * 1.06) / Math.tan(h);
    const dH = (H * 0.5 * 1.12) / Math.tan(v);
    return Math.max(dW, dH) * zoom;
  }

  /* ── frame ── */
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const easeOut = (k) => 1 - Math.pow(1 - k, 3);
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  let last = performance.now(), spark_t = 0, lastSaid = null;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    // camera: settle on the view, breathe a little, follow the pointer
    const c = view === "3d" && camera.aspect < 1 ? CAM["3d-tall"] : CAM[view];
    par.x = damp(par.x, reduce ? 0 : par.tx, 3, dt);
    par.y = damp(par.y, reduce ? 0 : par.ty, 3, dt);
    const idle = reduce || view !== "3d" ? 0 : Math.sin(now / 5200) * 0.05;
    const amt = view === "3d" ? 1 : 0.18;
    cam.az = damp(cam.az, c.az + idle + par.x * 0.16 * amt, 2.6, dt);
    cam.el = damp(cam.el, c.el - par.y * 0.09 * amt, 2.6, dt);
    cam.zoom = damp(cam.zoom, c.zoom, 2.2, dt);
    cam.look.x = damp(cam.look.x, c.look[0], 2.6, dt);
    cam.look.y = damp(cam.look.y, c.look[1], 2.6, dt);
    cam.look.z = damp(cam.look.z, c.look[2], 2.6, dt);
    const dist = fitDistance(cam.zoom);
    camera.position.set(
      cam.look.x + dist * Math.cos(cam.el) * Math.sin(cam.az),
      cam.look.y + dist * Math.sin(cam.el),
      cam.look.z + dist * Math.cos(cam.el) * Math.cos(cam.az),
    );
    target.copy(cam.look);
    camera.lookAt(target);

    // planes fade with the view
    fade.src = damp(fade.src, fadeTo.src, 4, dt);
    fade.grid = damp(fade.grid, fadeTo.grid, 4, dt);
    fade.plate = damp(fade.plate, fadeTo.plate, 4, dt);
    srcPlane.material.opacity = fade.src;
    srcEdge.material.opacity = 0.3 * fade.src;
    grid.material.opacity = fade.grid;
    plate.material.opacity = 0.22 * fade.plate;

    // who is selected: the pointer on the scene, a label, or keyboard focus
    const picked = pick();
    hover = focusBlock || labelHover || picked;
    canvas.style.cursor = picked ? "pointer" : "";

    // blocks move toward their pose
    for (const b of blocks) {
      const k = Math.min(1, Math.max(0, (now - b.t0 - b.delay) / b.dur));
      const e = b.from.o === 0 && b.from.z > b.to.z + 1 ? easeOut(k) : ease(k);
      const p = {};
      for (const key of ["cx", "cy", "sw", "sh", "z", "d", "o"]) p[key] = b.from[key] + (b.to[key] - b.from[key]) * e;
      b.cur = p;
      b.lift = damp(b.lift, hover === b && view === "3d" ? 0.55 : 0, 8, dt);
      b.glow = damp(b.glow, hover === b ? 1 : 0, 10, dt);
      b.group.position.set(p.cx, p.cy, p.z + b.lift);
      b.group.scale.set(p.sw, p.sh, p.d);
      b.fill.material.opacity = (0.03 + b.glow * 0.16) * p.o;
      b.edges.material.opacity = (b.deco ? 0.3 : 0.85) * p.o;
      b.group.visible = p.o > 0.01;
      if (b.group.children[2]) b.group.children[2].material.opacity = 0.22 * p.o;
    }

    // selection, beam and spark
    if (hover) {
      const p = hover.cur;
      const top = p.z + hover.lift + p.d / 2 + 0.01;
      setRect(dashed, p.cx, p.cy, p.sw, p.sh, top, view === "source" ? 0.06 : 0.14);
      dashed.visible = true;
      if (view === "3d") {
        const s = srcRect(hover.def.src);
        setRect(srcMark, s.cx, s.cy, s.sw, s.sh, SRC.z + 0.02, 0.05);
        srcMark.visible = true;
        const a = beam.geometry.attributes.position;
        const from = [p.cx, p.cy, p.z + hover.lift - p.d / 2];
        const to = [s.cx, s.cy, SRC.z + 0.02];
        a.array.set([...from, ...to]);
        a.needsUpdate = true;
        beam.geometry.computeBoundingSphere();
        beam.visible = true;
        spark_t = reduce ? 1 : (spark_t + dt / 0.9) % 1;
        const k = easeOut(spark_t);
        spark.position.set(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k);
        spark.visible = true;
      } else {
        srcMark.visible = beam.visible = spark.visible = false;
      }
    } else {
      dashed.visible = srcMark.visible = beam.visible = spark.visible = false;
    }

    // labels follow their block's top-left corner
    const v = new T.Vector3();
    for (const b of linkBlocks) {
      const p = b.cur;
      v.set(p.cx - p.sw / 2 + 0.22, p.cy + p.sh / 2 - 0.22, p.z + b.lift + p.d / 2);
      v.project(camera);
      const x = ((v.x + 1) / 2) * vw, y = ((1 - v.y) / 2) * vh;
      b.anchor.style.setProperty("--px", `${x.toFixed(1)}px`);
      b.anchor.style.setProperty("--py", `${y.toFixed(1)}px`);
      b.anchor.style.opacity = String(p.o);
      b.anchor.classList.toggle("hot", hover === b);
    }

    // tell the status line where the selection lives, as Studio would
    if (hover !== lastSaid) {
      lastSaid = hover;
      if (hover) stage.dispatchEvent(new CustomEvent("blockhover", { detail: hover.anchor.querySelector(".chip").textContent }));
    }

    renderer.render(scene, camera);
    if (!document.hidden) requestAnimationFrame(frame);
  }

  go("3d", true);
  requestAnimationFrame(frame);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { last = performance.now(); requestAnimationFrame(frame); }
  });
}
