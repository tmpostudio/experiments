// record-three: three.js line-art illustrations in the Track record art slot (experiment).
// The illustrations come from the "kamino-line art animations" tool (src/illustrations/*.js), copied in unchanged
// under js/home/three/. Each tab can have one; tabs without one keep the hand-drawn 2D figures from closing.js.
// three.js (0.170, the tool's version) is vendored under js/vendor/three and only loads once the section is near.
// The scene sits on its own canvas over the 2D one, with the same size and mask, and the two crossfade by tab.
// The camera copies the tool's: orthographic, frustum 9.5 high, 12 units out, zoom/azimuth/elevation per scene.

const SCENES = {
  // Tab id -> illustration. Swap Routing has no preset of its own in the tool, so it uses the tool's start view.
  processed: { file: './three/swap-routing.js', factory: 'createAutomation2', camera: { zoom: 0.72, azimuth: 19, elevation: -32 } },
  // App Home ships its own preset in the tool
  borrowed: { file: './three/app-home.js', factory: 'createAppHome', camera: { zoom: 0.72, azimuth: 53, elevation: -38 } },
  // Guilloche for security audits, with its own preset (face-on) and the tool's solid line. Sized up to fill the
  // slot like the others. still = seconds in for the reduced-motion frame.
  audits: {
    file: './three/guilloche.js', factory: 'createGuilloche', camera: { zoom: 0.72, azimuth: 0, elevation: 0 }, still: 5,
    // The whole scene at 75%, faded as one picture (on the canvas, so the overlapping ellipses don't show through each other)
    opacity: 0.75,
    setup: (ill) => ill.set('size', 3.9),
    // Start from the plain circle each time the tab opens (its loop is ~10s, longer than a tab's turn). Setting the
    // ellipse count rebuilds the copies and zeroes the tool's clock.
    onShow: (ill) => ill.set('count', 24),
  },
};

const FRUSTUM_HEIGHT = 9.5, DISTANCE = 12, MAX_DPR = 2, FADE_MS = 700, INK = 0xffffff;

const stage = document.querySelector('#record .l-recstage');
const flat = stage && stage.querySelector('.l-recart');
if (stage && flat) {
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    start().catch((err) => console.warn('record-three: staying on the 2D art', err));
  }, { rootMargin: '800px 0px' });
  near.observe(stage);
}

async function start() {
  const THREE = await import('three');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const canvas = document.createElement('canvas');
  canvas.className = 'l-recart l-recart--three';
  canvas.setAttribute('aria-hidden', 'true');
  flat.after(canvas);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (err) {
    canvas.remove();
    throw err;
  }
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);

  // Load every illustration up front (they're small); keyed by tab id
  const built = {};
  for (const [id, def] of Object.entries(SCENES)) {
    const mod = await import(def.file);
    const ill = mod[def.factory]();
    ill.group.traverse((o) => o.material?.color?.set(INK)); // the tool draws black ink on white; this section is dark
    def.setup?.(ill);
    ill.group.visible = false;
    scene.add(ill.group);
    built[id] = { ill, def };
  }

  const aim = ({ zoom, azimuth, elevation }) => {
    const polar = THREE.MathUtils.degToRad(90 - elevation);
    camera.position.setFromSpherical(new THREE.Spherical(DISTANCE, THREE.MathUtils.clamp(polar, 0.02, Math.PI - 0.02), THREE.MathUtils.degToRad(azimuth)));
    camera.lookAt(0, 0, 0);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  };

  // Same box as the 2D canvas (its layout differs between desktop and phone, so measure rather than restyle)
  let w = 0, h = 0, dpr = 1;
  const place = () => {
    const host = flat.parentElement.getBoundingClientRect(), r = flat.getBoundingClientRect();
    const alpha = canvas.style.getPropertyValue('--three-alpha'); // keep the scene's opacity through a resize
    canvas.style.cssText = `--three-alpha:${alpha || 1};position:absolute;left:${r.left - host.left}px;top:${r.top - host.top}px;width:${r.width}px;height:${r.height}px;margin:0;translate:none;right:auto;bottom:auto`;
    dpr = Math.min(devicePixelRatio || 1, MAX_DPR);
    w = r.width; h = r.height;
    if (!w || !h) return;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    Object.assign(camera, { left: (-FRUSTUM_HEIGHT / 2) * aspect, right: (FRUSTUM_HEIGHT / 2) * aspect, top: FRUSTUM_HEIGHT / 2, bottom: -FRUSTUM_HEIGHT / 2 });
    camera.updateProjectionMatrix();
    for (const { ill } of Object.values(built)) ill.setResolution(w * dpr, h * dpr);
    // The page's line weight, not the tool's (closing.js sets it for the whole section; the tool's
    // lineWidth is in device pixels, so it drew thinner than the hand-drawn figures on a retina screen)
    const weight = (KW.recordLine ?? ((r) => Math.max(1, 0.6 * r)))(dpr);
    for (const { ill } of Object.values(built)) ill.group.traverse((o) => { if (o.material?.isLineMaterial) o.material.linewidth = weight; });
  };
  new ResizeObserver(place).observe(flat);
  addEventListener('resize', place);
  place();

  // Which illustration is up follows the tab (closing.js writes data-stat on the stage)
  let current = null, inView = false, raf = 0, fadingUntil = 0, last = 0;
  const view = () => ({ camera, height: h * dpr, pixelRatio: dpr });
  const frame = (now) => {
    raf = 0;
    const dt = Math.min((now - last) / 1000 || 0, 0.1);
    last = now;
    if (current) current.ill.update(dt, view());
    renderer.render(scene, camera);
    if (inView && (current || now < fadingUntil)) raf = requestAnimationFrame(frame);
  };
  const run = () => {
    if (reduced || raf || !inView) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const show = (id) => {
    const next = built[id] ?? null;
    if (next === current) return stage.toggleAttribute('data-three-on', !!next);
    swap(next); // closing.js only changes data-stat while the art is faded out, so this can cut straight over
  };
  const swap = (next) => {
    if (next) {
      for (const b of Object.values(built)) b.ill.group.visible = b === next;
      next.def.onShow?.(next.ill);
      canvas.style.setProperty('--three-alpha', next.def.opacity ?? 1); // only while it's hidden or fading in
      aim(next.def.camera);
      if (reduced) {
        for (let i = 0, n = (next.def.still ?? 3) * 30; i < n; i++) next.ill.update(1 / 30, view()); // a still with routes on it
        renderer.render(scene, camera);
      }
    } else {
      fadingUntil = performance.now() + FADE_MS; // keep the old scene moving while it fades out
    }
    current = next;
    stage.toggleAttribute('data-three-on', !!next);
    run();
  };
  new MutationObserver(() => show(stage.dataset.stat)).observe(stage, { attributes: true, attributeFilter: ['data-stat'] });
  new IntersectionObserver(([e]) => {
    inView = e.isIntersecting;
    run();
  }).observe(canvas);
  show(stage.dataset.stat || 'processed');
}
