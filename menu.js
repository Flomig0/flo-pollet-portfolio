/* Menu: diagonal wipe panel, hamburger/close CTA, label hover (letter swap, bendy image, contact options).
   Everything keys off data-navigation-status on nav.navigation (main.js toggles it and closes it on page changes). */
(function () {
  if (window.__menuInit) return;
  window.__menuInit = true;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wide = window.matchMedia("(min-width: 992px)");
  const canHover = window.matchMedia("(hover: hover)");
  const hoverMode = () => wide.matches && canHover.matches;

  const IMG = { home: { left: 4.7 }, projects: { left: 16.5 }, about: { left: 25.8 } }; // vw, left edge of each image
  const IMG_W = 20, IMG_H = 23.5, IMG_BOTTOM = 10.8; // vw
  const WORDS = { home: "Home", projects: "Projects", about: "About", contact: "Contact" };

  let nav, panel, cta, ctaLabel, word, list, links, socials, media;
  let open = false, wipe = { p: 0 }, wipeTween = null, introTl = null;
  let active = null, leaveTimer = null;

  const q = (s, r) => (r || document).querySelector(s);
  const qa = (s, r) => Array.from((r || document).querySelectorAll(s));

  function ready() {
    nav = q("nav.navigation[data-navigation-status]");
    if (!nav || !window.gsap) return false;
    panel = q("[data-menu-panel]", nav);
    cta = q(".menu_cta", nav);
    if (!panel || !cta) return false;
    ctaLabel = q(".menu_cta-label", cta);
    word = q("[data-menu-word]", nav);
    list = q("[data-menu-list]", nav);
    links = qa("[data-menu-link]", nav);
    socials = q("[data-menu-socials]", nav);
    media = q("[data-menu-media]", nav);
    return true;
  }

  /* ---------- diagonal wave wipe (top right to bottom left) ---------- */
  function clipFor(p) {
    const W = window.innerWidth, H = window.innerHeight, s = Math.SQRT1_2;
    const total = (W + H) * s + 2;
    const D = p * total;
    const amp = Math.min(W, H) * 0.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, p)));
    const L = (W + H) * s;
    const N = 28, pts = [];
    // d = direction of travel (to the bottom left), n = along the front
    for (let i = 0; i <= N; i++) {
      const k = -L + (2 * L * i) / N;
      const b = amp * (1 - Math.min(1, (k / L) * (k / L)));
      const dd = D + b;
      pts.push([W - dd * s + k * s, dd * s + k * s]);
    }
    const first = pts[0], last = pts[N];
    pts.push([last[0] + 6000 * s, last[1] - 6000 * s], [first[0] + 6000 * s, first[1] - 6000 * s]);
    return "polygon(" + pts.map((a) => a[0].toFixed(1) + "px " + a[1].toFixed(1) + "px").join(",") + ")";
  }
  function renderWipe() { panel.style.clipPath = clipFor(wipe.p); }

  /* ---------- big word: letter by letter ---------- */
  let wordText = "Menu", wordTl = null, wordSplit = null;
  function splitWord() {
    if (wordSplit) wordSplit.revert();
    const t = q("*", word) || word;
    wordSplit = window.SplitText ? SplitText.create(t, { type: "chars", mask: "chars", charsClass: "menu-char", maskClass: "menu-char-mask" }) : null;
  }
  function setWord(text, instant) {
    if (!word || text === wordText) return;
    const target = q("*", word) || word;
    wordText = text;
    if (wordTl) wordTl.kill();
    if (reduced || instant || !window.SplitText) {
      if (wordSplit) { wordSplit.revert(); wordSplit = null; }
      target.textContent = text;
      return;
    }
    if (!wordSplit) splitWord();
    const out = wordSplit ? wordSplit.chars : [];
    wordTl = gsap.timeline();
    wordTl.to(out, { yPercent: -110, duration: 0.28, ease: "power2.in", stagger: 0.025 });
    wordTl.add(() => {
      if (wordSplit) wordSplit.revert();
      target.textContent = text;
      splitWord();
      if (wordSplit) gsap.set(wordSplit.chars, { yPercent: 110 });
    });
    wordTl.add(() => {
      if (wordSplit) gsap.to(wordSplit.chars, { yPercent: 0, duration: 0.55, ease: "power4.out", stagger: 0.04, onComplete: () => { if (wordSplit) { wordSplit.revert(); wordSplit = null; } } });
    });
  }

  /* ---------- WebGL images (desktop with hover) ---------- */
  let gl = null, glLoading = null;
  const VERT = `
    uniform vec2 uDir; uniform float uBend; uniform vec2 uSize;
    varying vec2 vUv;
    void main(){
      vUv = uv; vec3 p = position;
      float along = dot(p.xy / uSize * 2.0, uDir);          // -1 trailing .. 1 leading edge
      float k = smoothstep(-1.0, 1.0, along);
      p.z += uBend * uSize.y * 0.55 * k * k;                // leading edge comes toward the viewer
      p.xy += uDir * uBend * uSize.y * 0.06 * k;
      p.xy -= uDir * uBend * uSize.y * 0.03 * (1.0 - k);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`;
  const FRAG = `
    uniform sampler2D uTex; uniform vec2 uCover; uniform vec2 uSize; uniform float uA; uniform float uB; uniform float uR;
    varying vec2 vUv;
    void main(){
      float y = vUv.y + (vUv.x - 0.5) * 0.14;               // slanted band edge
      if (y > uB || y < uA) discard;
      vec2 pp = (vUv - 0.5) * uSize; vec2 qq = abs(pp) - uSize * 0.5 + uR;
      float d = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - uR;
      float a = 1.0 - smoothstep(-0.8, 0.4, d);
      vec2 uv = (vUv - 0.5) * uCover + 0.5;
      vec4 c = texture2D(uTex, uv);
      gl_FragColor = vec4(c.rgb, a);
    }`;

  async function initGL() {
    if (gl || glLoading) return glLoading;
    glLoading = (async () => {
      const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js");
      const canvas = document.createElement("canvas");
      media.appendChild(canvas);
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setClearColor(0x000000, 0);
      const scene = new THREE.Scene();
      const fov = 30;
      const camera = new THREE.PerspectiveCamera(fov, 1, 1, 6000);
      const items = {};
      const loader = new THREE.TextureLoader(); loader.setCrossOrigin("anonymous");
      gl = { THREE, canvas, renderer, scene, camera, fov, items, W: 0, H: 0, dir: new THREE.Vector2(0, 1), bend: 0, lean: 0, kick: 0, running: false };
      qa("[data-menu-img]", media).forEach((img) => {
        const key = img.getAttribute("data-menu-img");
        const u = { uTex: { value: null }, uCover: { value: new THREE.Vector2(1, 1) }, uSize: { value: new THREE.Vector2(100, 100) }, uA: { value: -0.2 }, uB: { value: -0.2 }, uR: { value: 5 }, uDir: { value: new THREE.Vector2(0, 1) }, uBend: { value: 0 } };
        const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthTest: false });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 14, 18), mat);
        mesh.visible = false; scene.add(mesh);
        items[key] = { key, mesh, u, loaded: false, shown: false, tw: null };
        const src = img.currentSrc || img.src;
        loader.load(src, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
          u.uTex.value = tex; items[key].loaded = true; items[key].aspect = tex.image.width / tex.image.height;
          layoutGL(); if (active === key) showImage(key);
        }, undefined, () => {});
      });
      resizeGL();
      return gl;
    })().catch((e) => { console.warn("menu gl", e); gl = null; });
    return glLoading;
  }

  function resizeGL() {
    if (!gl) return;
    const W = window.innerWidth, H = window.innerHeight;
    gl.W = W; gl.H = H;
    gl.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    gl.renderer.setSize(W, H, false);
    gl.camera.aspect = W / H;
    gl.camera.position.z = H / 2 / Math.tan((gl.fov * Math.PI) / 360);
    gl.camera.updateProjectionMatrix();
    layoutGL();
  }
  function layoutGL() {
    if (!gl) return;
    const vw = gl.W / 100;
    Object.values(gl.items).forEach((it) => {
      const cfg = IMG[it.key]; if (!cfg) return;
      const w = IMG_W * vw, h = IMG_H * vw;
      it.mesh.scale.set(w, h, 1);
      it.mesh.position.set(cfg.left * vw + w / 2 - gl.W / 2, -gl.H / 2 + IMG_BOTTOM * vw + h / 2, 0);
      it.u.uSize.value.set(w, h);
      if (it.aspect) {
        const ra = w / h;
        it.u.uCover.value.set(it.aspect > ra ? ra / it.aspect : 1, it.aspect > ra ? 1 : it.aspect / ra);
      }
    });
  }
  function startLoop() {
    if (!gl || gl.running) return;
    gl.running = true; gsap.ticker.add(tick);
  }
  let lastT = 0, px = 0, py = 0, pvx = 0, pvy = 0, rawvx = 0, rawvy = 0, lastMove = 0, nx = 0, rowActive = false;
  function tick(time) {
    if (!gl) return;
    const dt = Math.min(0.05, time - lastT || 0.016); lastT = time;
    const f = dt * 60;
    rawvx *= Math.pow(0.8, f); rawvy *= Math.pow(0.8, f);
    pvx += (rawvx - pvx) * Math.min(1, 0.3 * f); pvy += (rawvy - pvy) * Math.min(1, 0.3 * f);
    // bend vector: lean from the cursor position along the row, plus the pointer's velocity (scene y points up)
    const lean = rowActive ? nx * 0.32 : 0;
    const bx = lean + pvx / 2600, by = -pvy / 2600;
    const mag = Math.min(0.5, Math.hypot(bx, by));
    if (mag > 0.02) { gl.dir.x += (bx / (mag || 1) - gl.dir.x) * Math.min(1, 0.35 * f); gl.dir.y += (by / (mag || 1) - gl.dir.y) * Math.min(1, 0.35 * f); const l = Math.hypot(gl.dir.x, gl.dir.y) || 1; gl.dir.x /= l; gl.dir.y /= l; }
    const target = mag + gl.kick;
    gl.bend += (target - gl.bend) * Math.min(1, (target > gl.bend ? 0.3 : 0.12) * f);
    let live = false;
    Object.values(gl.items).forEach((it) => {
      it.u.uDir.value.copy(gl.dir); it.u.uBend.value = gl.bend;
      const vis = it.u.uB.value > -0.15 && it.u.uA.value < 1.05;
      it.mesh.visible = vis && it.loaded; if (vis) live = true;
    });
    gl.renderer.render(gl.scene, gl.camera);
    if (!live && gl.bend < 0.003) { gl.running = false; gsap.ticker.remove(tick); gl.renderer.clear(); }
  }
  function showImage(key) {
    if (!gl || !gl.items[key]) return;
    const it = gl.items[key]; if (!it.loaded) return;
    if (it.tw) it.tw.kill();
    it.shown = true;
    it.u.uA.value = -0.2; it.u.uB.value = -0.2;
    gl.dir.set(0, 1); gl.kick = 0.32; gsap.to(gl, { kick: 0, duration: 1.1, ease: "expo.out" });
    it.tw = gsap.to(it.u.uB, { value: 1.2, duration: reduced ? 0 : 0.75, ease: "power3.out" });
    startLoop();
  }
  function hideImage(key, fast) {
    if (!gl || !gl.items[key]) return;
    const it = gl.items[key]; if (!it.shown) return;
    it.shown = false; if (it.tw) it.tw.kill();
    it.tw = gsap.to(it.u.uA, { value: 1.2, duration: reduced ? 0 : fast ? 0.2 : 0.5, ease: "power3.out" });
  }

  /* ---------- contact options ---------- */
  function showSocials(on) {
    if (!socials || !hoverMode()) return;
    const rows = qa(".menu_social", socials);
    gsap.killTweensOf(rows);
    if (on) {
      socials.classList.add("is-on");
      gsap.fromTo(rows, { clipPath: "inset(100% 0% 0% 0%)", y: 16 }, { clipPath: "inset(0% 0% 0% 0%)", y: 0, duration: reduced ? 0 : 0.6, ease: "power4.out", stagger: 0.07 });
    } else {
      gsap.to(rows, { clipPath: "inset(0% 0% 100% 0%)", duration: reduced ? 0 : 0.25, ease: "power2.in", stagger: 0.03, onComplete: () => { if (active !== "contact") { socials.classList.remove("is-on"); gsap.set(rows, { clearProps: "clipPath,y" }); } } });
    }
  }

  /* ---------- hover state ---------- */
  function setActive(key) {
    if (key === active) return;
    const prev = active; active = key;
    if (!hoverMode()) return;
    setWord(key ? WORDS[key] : "Menu");
    if (prev && IMG[prev]) hideImage(prev);
    if (prev === "contact") showSocials(false);
    if (key && IMG[key]) { initGL().then(() => { if (active === key) showImage(key); }); }
    if (key === "contact") showSocials(true);
  }

  function bindHover() {
    links.forEach((a) => {
      const key = a.getAttribute("data-menu-link");
      const enter = () => { clearTimeout(leaveTimer); setActive(key); };
      const leave = () => { clearTimeout(leaveTimer); leaveTimer = setTimeout(() => setActive(null), key === "contact" ? 700 : 40); };
      a.addEventListener("mouseenter", enter); a.addEventListener("mouseleave", leave);
      a.addEventListener("focus", enter); a.addEventListener("blur", leave);
      a.addEventListener("mousemove", (e) => {
        const r = a.getBoundingClientRect();
        nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / Math.max(1, window.innerWidth - r.left)) * 2 - 1)); rowActive = true;
      });
      a.addEventListener("mouseleave", () => { rowActive = false; });
    });
    if (socials) {
      socials.addEventListener("mouseenter", () => { clearTimeout(leaveTimer); });
      socials.addEventListener("mouseleave", () => { leaveTimer = setTimeout(() => setActive(null), 150); });
    }
    window.addEventListener("pointermove", (e) => {
      const t = performance.now(); const dt = Math.max(8, t - lastMove); lastMove = t;
      rawvx = ((e.clientX - px) / dt) * 1000; rawvy = ((e.clientY - py) / dt) * 1000; px = e.clientX; py = e.clientY;
    }, { passive: true });
  }

  /* ---------- open / close ---------- */
  function setCtaLabel(text) {
    if (!ctaLabel) return;
    cta.setAttribute("aria-label", text); cta.setAttribute("aria-expanded", text === "Close" ? "true" : "false");
    if (reduced || !wide.matches) { ctaLabel.textContent = text; return; }
    gsap.to(ctaLabel, { yPercent: -110, duration: 0.2, ease: "power2.in", onComplete: () => { ctaLabel.textContent = text; gsap.fromTo(ctaLabel, { yPercent: 110 }, { yPercent: 0, duration: 0.45, ease: "power4.out" }); } });
  }

  function onOpen() {
    open = true; nav.setAttribute("data-menu-busy", "");
    if (window.__lenis) window.__lenis.stop();
    setCtaLabel("Close");
    if (wipeTween) wipeTween.kill(); if (introTl) introTl.kill();
    setWord("Menu", true);
    const texts = qa(".menu_link-text", nav);
    gsap.set(texts, { yPercent: 110 });
    if (!hoverMode() && socials) gsap.set(qa(".menu_social", socials), { y: 24, opacity: 0 });
    if (!hoverMode()) gsap.set(word, { yPercent: 12 });
    wipeTween = gsap.to(wipe, { p: 1, duration: reduced ? 0 : 1.3, ease: "power2.out", onUpdate: renderWipe, onComplete: () => { panel.style.clipPath = "none"; nav.removeAttribute("data-menu-busy"); } });
    introTl = gsap.timeline({ delay: reduced ? 0 : 0.3 });
    introTl.to(texts, { yPercent: 0, duration: reduced ? 0 : 0.8, ease: "power4.out", stagger: 0.07 }, 0);
    if (!hoverMode()) {
      introTl.to(word, { yPercent: 0, duration: 0.9, ease: "power4.out" }, 0.05);
      if (socials) introTl.to(qa(".menu_social", socials), { y: 0, opacity: 1, duration: 0.7, ease: "power4.out", stagger: 0.06 }, 0.15);
    } else { initGL(); }
  }

  function onClose() {
    open = false; nav.setAttribute("data-menu-busy", "");
    clearTimeout(leaveTimer);
    if (window.__lenis && !window.__introLock) window.__lenis.start();
    setCtaLabel("Menu");
    if (wipeTween) wipeTween.kill();
    if (wipe.p >= 1) { wipe.p = 1; renderWipe(); }
    wipeTween = gsap.to(wipe, { p: 0, duration: reduced ? 0 : 0.85, ease: "power3.inOut", onUpdate: renderWipe, onComplete: () => {
      nav.removeAttribute("data-menu-busy");
      active = null; setWord("Menu", true);
      Object.values((gl && gl.items) || {}).forEach((it) => { if (it.tw) it.tw.kill(); it.u.uA.value = -0.2; it.u.uB.value = -0.2; it.shown = false; });
      if (socials) { socials.classList.remove("is-on"); gsap.set(qa(".menu_social", socials), { clearProps: "all" }); }
      panel.style.clipPath = "";
    } });
  }

  function sync() {
    const isOpen = nav.getAttribute("data-navigation-status") === "active";
    if (isOpen && !open) onOpen(); else if (!isOpen && open) onClose();
  }

  function init() {
    if (!ready()) return false;
    wipe.p = 0; renderWipe();
    new MutationObserver(sync).observe(nav, { attributes: true, attributeFilter: ["data-navigation-status"] });
    cta.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); cta.click(); } });
    bindHover();
    window.addEventListener("resize", () => { if (gl) resizeGL(); if (open && wipe.p < 1) renderWipe(); });
    sync();
    return true;
  }

  if (!init()) {
    let tries = 0;
    const t = setInterval(() => { if (init() || ++tries > 40) clearInterval(t); }, 150);
  }
})();
