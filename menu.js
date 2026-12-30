/* Menu: diagonal wipe panel, hamburger/close CTA, label hover (letter swap, bendy image, contact options).
   Everything keys off data-navigation-status on nav.navigation (main.js toggles it and closes it on page changes). */
(function () {
  if (window.__menuInit) return;
  window.__menuInit = true;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wide = window.matchMedia("(min-width: 992px)");
  const canHover = window.matchMedia("(hover: hover)");
  const hoverMode = () => wide.matches && canHover.matches;

  const IMG = { home: { left: 4.7, bottom: 10.7 }, projects: { left: 16.5, bottom: 7.7 }, about: { left: 26.5, bottom: 10.6 } }; // vw, left edge and bottom edge of each image (from the Figma hover screens)
  const IMG_W = 20, IMG_H = 23.5, IMG_BOTTOM = 6; // vw
  const WORDS = { home: "Home", projects: "Projects", about: "About", contact: "Contact" };

  let nav, panel, cta, ctaLabel, word, list, links, socials, media;
  let open = false, wipe = { p: 0 }, wipeTween = null, introTl = null;
  let active = null, leaveTimer = null, beatTimer = null;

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
  function frontLine(p, dy) {
    const W = window.innerWidth, H = window.innerHeight, t = 0.2;
    const A = Math.min(W, H) * 0.22;
    const y0 = -W * t - A + p * (H + W * t + 2 * A + 4) + (dy || 0);
    const b = A * Math.sin(Math.PI * Math.min(1, Math.max(0, p)));
    const N = 24, pts = [];
    for (let i = 0; i <= N; i++) {
      const x = W + 10 - (i * (W + 20)) / N, u = Math.min(1, Math.max(0, x / W));
      pts.push([x, y0 + x * t + b * (1 - (2 * u - 1) * (2 * u - 1))]);
    }
    return pts;
  }
  const poly = (pts) => "polygon(" + pts.map((a) => a[0].toFixed(1) + "px " + a[1].toFixed(1) + "px").join(",") + ")";
  function clipFor(p) {
    // like the showreel wave: a wide front that mostly comes down from the top, tilted a little so the right side leads
    const W = window.innerWidth;
    return poly([[-10, -6000], [W + 10, -6000]].concat(frontLine(p)));
  }
  // light across the whole panel while it is still "bent": 24 translucent bands, each from the front back by a growing distance, so it is
  // brightest at the front and fades gently over the entire sheet; it fades away as the panel finishes flat
  let shades = null;
  const NSH = 24;
  function renderShade(p) {
    if (!panel) return;
    if (!shades) {
      shades = [];
      for (let k = 0; k < NSH; k++) { const d = document.createElement("div"); d.className = "menu_shade"; d.setAttribute("aria-hidden", "true"); panel.insertBefore(d, panel.firstChild); shades.push(d); }
    }
    const on = p > 0.002 && p < 0.998;
    const H = window.innerHeight;
    const k0 = Math.min(1, p * 5) * Math.pow(1 - p, 0.8) * 1.45;     // ramps in at the start, gone when flat
    const front = frontLine(p, 0);
    shades.forEach((d, k) => {
      d.style.display = on ? "block" : "none";
      if (!on) return;
      const dist = H * 1.25 * Math.pow((k + 1) / NSH, 1.5) + 4;
      d.style.opacity = (0.0072 * k0).toFixed(4);
      d.style.clipPath = poly(front.concat(frontLine(p, -dist).reverse()));
    });
  }
  function renderWipe() { panel.style.clipPath = clipFor(wipe.p); renderShade(wipe.p); }

  /* ---------- small layouts: the word fills the width of the grid ---------- */
  let wordRatio = 0; // width of "Menu" at a 100px font, measured once the font is there
  function fitWord(remeasure) {
    if (!word) return;
    const el = q("*", word) || word;
    if ((remeasure || !wordRatio) && wordText === "Menu") {
      word.style.fontSize = "100px";
      wordRatio = (el.getBoundingClientRect().width || 100) / 100;
    }
    if (!wordRatio) return;
    // large: "Menu" is 43.3vw wide like in the design; small and medium: it fills the grid
    let fs = (wide.matches ? window.innerWidth * 0.433 : window.innerWidth - 24) / wordRatio;
    if (!wide.matches) { fs = Math.min(fs, (window.innerHeight * 0.34) / 0.74); curPad = 20; nav.style.removeProperty("--menu-pad"); nav.style.removeProperty("--menu-up"); } // never taller than a third of the screen
    else fs = squeeze(fs);
    word.style.fontSize = fs.toFixed(1) + "px";
    if (socials && socials.classList.contains("is-on")) placeSocials();
  }

  /* ---------- large layouts on short screens: keep links + contact options clear of the big word ---------- */
  let curPad = 20; // px of padding above and below each link (the 40px gap of the design is two of these)
  function squeeze(fsNom) {
    const vw = window.innerWidth, vh = window.innerHeight, n = links.length || 4, LINE = 55, GAP = 30, CLEAR = 24;
    const socH = (socials && socials.offsetHeight) || 74;
    const bottomPx = parseFloat(getComputedStyle(word).bottom) || 0;
    const topNom = vw * 0.075, topMin = 80;
    const groupBottom = (top, pad) => top + n * LINE + (2 * n - 2) * pad + GAP + socH;
    const glyphTop = (fs) => vh - bottomPx - 0.70 * fs;
    let top = topNom, pad = 20, fs = fsNom;
    if (groupBottom(top, pad) > glyphTop(fs) - CLEAR) {          // 1. push the group up
      top = Math.max(topMin, topNom - (groupBottom(top, pad) - (glyphTop(fs) - CLEAR)));
      while (pad > 6 && groupBottom(top, pad) > glyphTop(fs) - CLEAR) pad -= 1; // 2. tighten the gaps between links
      if (groupBottom(top, pad) > glyphTop(fs) - CLEAR) {          // 3. last resort: a smaller word
        fs = Math.max(fsNom * 0.4, (vh - bottomPx - CLEAR - groupBottom(top, pad)) / 0.70);
      }
    }
    curPad = pad;
    nav.style.setProperty("--menu-pad", pad + "px");
    nav.style.setProperty("--menu-up", (topNom - top).toFixed(1) + "px");
    return fs;
  }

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
    uniform vec2 uBend; uniform vec2 uSize;
    varying vec2 vUv; varying vec3 vN;
    // The edge on the side of the bend curls up toward the viewer like a sheet of paper: past a hinge line the card wraps around a
    // small cylinder, so a strong bend shows the back of the card. Along one axis; v is the coordinate toward the curling edge.
    vec2 curl(float v, float S, float amt) {
      float b = clamp(amt, 0.0, 1.0);
      float c = 0.55 * S * b;              // how much of the card curls
      float r = 0.175 * S;                 // radius of the roll: a full bend turns the edge right over
      float h = 0.5 * S - c;               // hinge
      if (v <= h) return vec2(v, 0.0);
      float phi = (v - h) / r;
      return vec2(h + r * sin(phi), r * (1.0 - cos(phi)));
    }
    // q is the unit plane (-0.5..0.5); the mesh is scaled to the card size afterwards. Returns the position in px (x, y, z).
    // The fold runs along the direction of the bend, so a corner bend folds the card on a diagonal hinge.
    vec3 deform(vec3 q) {
      vec2 p = q.xy * uSize;
      float m = length(uBend);
      vec2 u = m > 0.0001 ? uBend / m : vec2(0.0, 1.0);
      float S = abs(u.x) * uSize.x + abs(u.y) * uSize.y;   // length of the card measured along the fold direction
      float v = dot(p, u);
      vec2 cv = curl(v, S, m * 1.1);
      vec3 o = vec3(p + u * (cv.x - v), cv.y);
      float s = 1.0 / (1.0 - o.z / (max(uSize.x, uSize.y) * 5.0)); // slight perspective around the card's own centre
      o.xy *= s;
      return o;
    }
    void main() {
      vUv = uv;
      vec3 p0 = deform(position);
      vec3 pX = deform(position + vec3(0.004, 0.0, 0.0));
      vec3 pY = deform(position + vec3(0.0, 0.004, 0.0));
      vN = normalize(cross(pX - p0, pY - p0));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p0.xy / uSize, p0.z, 1.0);
    }`;
  const FRAG = `
    uniform sampler2D uTex; uniform vec2 uCover; uniform vec2 uSize; uniform float uA; uniform float uB; uniform float uR;
    varying vec2 vUv; varying vec3 vN;
    void main(){
      float y = vUv.y + (vUv.x - 0.5) * 0.14;               // slanted band edge
      if (y > uB || y < uA) discard;
      vec2 pp = (vUv - 0.5) * uSize; vec2 qq = abs(pp) - uSize * 0.5 + uR;
      float d = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - uR;
      float a = 1.0 - smoothstep(-0.8, 0.4, d);
      vec2 uv = (vUv - 0.5) * uCover + 0.5;
      vec3 c = texture2D(uTex, uv).rgb;
      vec3 L = normalize(vec3(-0.35, 0.55, 0.8));
      vec3 n = normalize(vN);
      if (!gl_FrontFacing) { n = -n; c = vec3(0.955, 0.95, 0.94); }   // the back of the card is paper white
      float lit = clamp((dot(n, L) - L.z) * 2.2, -1.0, 1.0);
      c *= 1.0 + 0.16 * lit;                                 // light and shade on the curl, a flat card is untouched
      gl_FragColor = vec4(c, a);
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
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -4000, 4000); // flat projection: the fold can never shift the card on screen
      const items = {};
      const loader = new THREE.TextureLoader(); loader.setCrossOrigin("anonymous");
      gl = { THREE, canvas, renderer, scene, camera, fov, items, W: 0, H: 0, bx: 0, by: 0, kick: 0, running: false };
      qa("[data-menu-img]", media).forEach((img) => {
        const key = img.getAttribute("data-menu-img");
        const u = { uTex: { value: null }, uCover: { value: new THREE.Vector2(1, 1) }, uSize: { value: new THREE.Vector2(100, 100) }, uA: { value: -0.2 }, uB: { value: -0.2 }, uR: { value: 5 }, uBend: { value: new THREE.Vector2(0, 0) } };
        const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 64, 80), mat);
        mesh.visible = false; scene.add(mesh);
        items[key] = { key, mesh, u, loaded: false, shown: false, tw: null };
        const src = img.currentSrc || img.src;
        loader.load(src, (tex) => {
          tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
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
    gl.camera.left = -W / 2; gl.camera.right = W / 2; gl.camera.top = H / 2; gl.camera.bottom = -H / 2;
    gl.camera.position.z = 1000;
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
      it.mesh.position.set(cfg.left * vw + w / 2 - gl.W / 2, -gl.H / 2 + cfg.bottom * vw + h / 2, 0);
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
  let lastT = 0, px = 0, py = 0, pvx = 0, pvy = 0, rawvx = 0, rawvy = 0, lastMove = 0, nx = 0, ny = 0, rowActive = false;
  function tick(time) {
    if (!gl) return;
    const dt = Math.min(0.05, time - lastT || 0.016); lastT = time;
    const f = dt * 60;
    rawvx *= Math.pow(0.8, f); rawvy *= Math.pow(0.8, f);
    pvx += (rawvx - pvx) * Math.min(1, 0.3 * f); pvy += (rawvy - pvy) * Math.min(1, 0.3 * f);
    // the card only bends, it never moves. Vertical is the stronger axis, horizontal stays subtle.
    // lean: where the cursor sits along the row (x) and the screen (y); velocity adds a little on top (scene y points up)
    const tx = Math.max(-0.8, Math.min(0.8, (rowActive ? nx * 0.6 : 0)));
    const ty = Math.max(-1.0, Math.min(1.0, (rowActive ? -ny * 0.9 : 0) - pvy / 4500 + gl.kick));
    gl.bx += (tx - gl.bx) * Math.min(1, 0.09 * f);
    gl.by += (ty - gl.by) * Math.min(1, 0.09 * f);
    let live = false;
    Object.values(gl.items).forEach((it) => {
      it.u.uBend.value.set(gl.bx, gl.by);
      const vis = it.u.uB.value > -0.15 && it.u.uA.value < 1.05;
      it.mesh.visible = vis && it.loaded; if (vis) live = true;
    });
    gl.renderer.render(gl.scene, gl.camera);
    if (!live && Math.abs(gl.bx) + Math.abs(gl.by) < 0.003) { gl.running = false; gsap.ticker.remove(tick); gl.renderer.clear(); }
  }
  function showImage(key) {
    if (!gl || !gl.items[key]) return;
    const it = gl.items[key]; if (!it.loaded) return;
    if (it.tw) it.tw.kill();
    it.shown = true;
    it.u.uA.value = -0.2; it.u.uB.value = -0.2;
    gl.kick = 0.6; gsap.to(gl, { kick: 0, duration: 1.1, ease: "expo.out" });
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
  function placeSocials() {
    if (!socials) return;
    const c = links.find((l) => l.getAttribute("data-menu-link") === "contact");
    if (!hoverMode() || !c) { socials.style.left = socials.style.top = socials.style.bottom = socials.style.width = ""; return; }
    const r = c.getBoundingClientRect(), pr = panel.getBoundingClientRect();
    socials.style.left = (r.left - pr.left) + "px";
    socials.style.top = (r.bottom - pr.top + (30 - curPad)) + "px";
    socials.style.width = Math.max(200, pr.right - r.left - 24) + "px";
    socials.style.bottom = "auto";
  }
  function showSocials(on) {
    if (!socials || !hoverMode()) return;
    const rows = qa(".menu_social", socials);
    gsap.killTweensOf(rows);
    if (on) {
      placeSocials();
      socials.classList.add("is-on");
      gsap.fromTo(rows, { clipPath: "inset(100% 0% 0% 0%)", y: 16 }, { clipPath: "inset(0% 0% 0% 0%)", y: 0, duration: reduced ? 0 : 0.6, ease: "power4.out", stagger: 0.07 });
    } else {
      gsap.to(rows, { clipPath: "inset(0% 0% 100% 0%)", duration: reduced ? 0 : 0.25, ease: "power2.in", stagger: 0.03, onComplete: () => { if (active !== "contact") { socials.classList.remove("is-on"); gsap.set(rows, { clearProps: "clipPath,y" }); } } });
    }
  }

  /* ---------- label letters replay on hover ---------- */
  const labelSplits = new Map();
  function replayLabel(key) {
    if (reduced || !window.SplitText || (introTl && introTl.isActive())) return;
    const a = links.find((l) => l.getAttribute("data-menu-link") === key); if (!a) return;
    const t = q(".menu_link-text", a); if (!t) return;
    const old = labelSplits.get(t); if (old) { old.tl.kill(); old.sp.revert(); }
    const sp = SplitText.create(t, { type: "chars", mask: "chars", charsClass: "menu-char", maskClass: "menu-char-mask" });
    gsap.set(t, { yPercent: 0 });
    const tl = gsap.fromTo(sp.chars, { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: "power4.out", stagger: 0.035, onComplete: () => { sp.revert(); labelSplits.delete(t); } });
    labelSplits.set(t, { sp, tl });
  }

  /* ---------- hover state ---------- */
  function setActive(key) {
    if (key === active) return;
    const prev = active; active = key;
    if (!hoverMode()) return;
    links.forEach((l) => l.classList.toggle("is-dim", !!key && l.getAttribute("data-menu-link") !== key));
    if (key) replayLabel(key);
    setWord(key ? WORDS[key] : "Menu");
    clearTimeout(beatTimer);
    if (prev && IMG[prev]) hideImage(prev);
    if (prev === "contact") showSocials(false);
    // beat 1 is the letters (word and label); beat 2 is the image or the contact options
    const BEAT = reduced ? 0 : 520;
    if (key && IMG[key]) { initGL(); beatTimer = setTimeout(() => { initGL().then(() => { if (active === key) showImage(key); }); }, BEAT); }
    if (key === "contact") beatTimer = setTimeout(() => { if (active === "contact") showSocials(true); }, BEAT);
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
        nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / Math.max(1, window.innerWidth - 30 - r.left)) * 2 - 1));
        ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1)); rowActive = true;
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
  let ctaSplit = null, ctaTl = null;
  function measureCta() { if (ctaLabel) cta.style.setProperty("--lw", ctaLabel.offsetWidth + "px"); }
  function setCtaLabel(text) {
    if (!ctaLabel) return;
    cta.setAttribute("aria-label", text); cta.setAttribute("aria-expanded", text === "Close" ? "true" : "false");
    if (ctaTl) ctaTl.kill();
    if (ctaSplit) { ctaSplit.revert(); ctaSplit = null; }
    if (reduced || !wide.matches || !window.SplitText) { ctaLabel.textContent = text; measureCta(); return; }
    const split = (type) => SplitText.create(ctaLabel, { type: "chars", mask: "chars", charsClass: "menu-char", maskClass: "menu-char-mask" });
    ctaSplit = split();
    ctaTl = gsap.timeline();
    ctaTl.to(ctaSplit.chars, { yPercent: -110, duration: 0.25, ease: "power2.in", stagger: 0.02 });
    ctaTl.add(() => {
      ctaSplit.revert(); ctaLabel.textContent = text; measureCta();
      ctaSplit = split(); gsap.set(ctaSplit.chars, { yPercent: 110 });
    });
    ctaTl.add(() => { gsap.to(ctaSplit.chars, { yPercent: 0, duration: 0.5, ease: "power4.out", stagger: 0.03, onComplete: () => { if (ctaSplit) { ctaSplit.revert(); ctaSplit = null; } } }); });
  }

  function onOpen() {
    open = true; nav.setAttribute("data-menu-busy", "");
    if (window.__lenis) window.__lenis.stop();
    setCtaLabel("Close");
    fitWord();
    if (wipeTween) wipeTween.kill(); if (introTl) introTl.kill();
    setWord("Menu", true);
    const texts = qa(".menu_link-text", nav);
    gsap.set(texts, { yPercent: 150 });
    if (!hoverMode() && socials) gsap.set(qa(".menu_social", socials), { y: 24, opacity: 0 });
    if (window.SplitText && !reduced) { splitWord(); if (wordSplit) gsap.set(wordSplit.chars, { yPercent: 110 }); }
    wipeTween = gsap.to(wipe, { p: 1, duration: reduced ? 0 : 0.95, ease: "power2.out", onUpdate: renderWipe, onComplete: () => { panel.style.clipPath = "none"; nav.removeAttribute("data-menu-busy"); } });
    // beat 1: panel. beat 2: the big word. beat 3: the labels (and contact options on small layouts)
    introTl = gsap.timeline();
    const T2 = reduced ? 0 : 0.36, T3 = reduced ? 0 : 0.58;
    introTl.to(texts, { yPercent: 0, duration: reduced ? 0 : 0.8, ease: "power4.out", stagger: 0.07 }, T3);
    if (!hoverMode()) {
      if (socials) introTl.to(qa(".menu_social", socials), { y: 0, opacity: 1, duration: 0.7, ease: "power4.out", stagger: 0.06 }, T3 + 0.2);
    } else { initGL(); }
    if (wordSplit) introTl.to(wordSplit.chars, { yPercent: 0, duration: 0.8, ease: "power4.out", stagger: 0.06, onComplete: () => { if (wordSplit) { wordSplit.revert(); wordSplit = null; } } }, T2);
    placeSocials();
  }

  function onClose() {
    open = false; nav.setAttribute("data-menu-busy", "");
    clearTimeout(leaveTimer);
    if (window.__lenis && !window.__introLock) window.__lenis.start();
    setCtaLabel("Menu");
    if (wipeTween) wipeTween.kill();
    if (wipe.p >= 1) { wipe.p = 1; renderWipe(); }
    wipeTween = gsap.to(wipe, { p: 0, duration: reduced ? 0 : 0.7, ease: "power3.in", onUpdate: renderWipe, onComplete: resetClosed });
  }

  function resetClosed() {
    nav.removeAttribute("data-menu-busy");
    active = null; setWord("Menu", true); links.forEach((l) => l.classList.remove("is-dim"));
    Object.values((gl && gl.items) || {}).forEach((it) => { if (it.tw) it.tw.kill(); it.u.uA.value = -0.2; it.u.uB.value = -0.2; it.shown = false; });
    if (socials) { socials.classList.remove("is-on"); gsap.set(qa(".menu_social", socials), { clearProps: "all" }); }
    panel.style.clipPath = "";
    wipe.p = 0;
    if (shades) shades.forEach((d) => { d.style.display = "none"; });
  }

  // Leaving with a page change: the open menu stays as the cover while the page swaps, then its panel exits upward like the page transition
  // panel does (main.js), uncovering the new page. Resolves when it is gone.
  window.__menuExit = (dur) => new Promise((resolve) => {
    if (!open || !panel || !window.__wave) { resolve(); return; }
    open = false; clearTimeout(leaveTimer); clearTimeout(beatTimer);
    if (wipeTween) wipeTween.kill(); if (introTl) introTl.kill();
    nav.setAttribute("data-menu-busy", "");
    setCtaLabel("Menu");
    nav.setAttribute("data-navigation-status", "not-active");
    if (window.__lenis && !window.__introLock) window.__lenis.start();
    renderShade(0.5); // makes sure the light layers exist
    const o = { r: 0 };
    panel.style.clipPath = window.__wave.reveal(0);
    gsap.to(o, {
      r: 1, duration: reduced ? 0 : dur, ease: "power3.in",
      onUpdate: () => { panel.style.clipPath = window.__wave.reveal(o.r); window.__wave.paintShades(shades, "reveal", o.r); },
      onComplete: () => { resetClosed(); resolve(); }
    });
  });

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
    window.addEventListener("resize", () => { fitWord(); if (gl) resizeGL(); measureCta(); if (open && wipe.p < 1) renderWipe(); });
    fitWord(); measureCta(); document.fonts && document.fonts.ready.then(() => { fitWord(true); measureCta(); });
    sync();
    return true;
  }

  if (!init()) {
    let tries = 0;
    const t = setInterval(() => { if (init() || ++tries > 40) clearInterval(t); }, 150);
  }
})();
