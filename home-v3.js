/* =====================================================
   Home V2 motion (loaded on the Home V2 page only)
   1. Hero title arrives on the third beat of the carousel intro
   2. Bio: text first, then a pile of tossed prints builds over it
   3. The last print grows into the showreel frame
   ===================================================== */
(function () {
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  if (window.SplitText) gsap.registerPlugin(SplitText);

  // the site's own corner radius ("Corner Radius / Small" variable), so every image and video matches
  const cornerPx = () => {
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;width:var(--corner-radius--small, 0.25rem)";
    document.body.appendChild(probe);
    const px = probe.getBoundingClientRect().width || 4;
    probe.remove();
    return px;
  };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let introSeen = false;
  // Home V2 plays its landing animation on every visit, so there is no "seen" flag

  // Texture loading that survives mobile Safari's cache: it may keep the picture it fetched for the <img> (no CORS headers) and then
  // refuse the CORS request WebGL needs for the same URL, mostly on reloads. A retry with a different query string forces a fresh
  // request. Up to 4 retries, with growing pauses; a card never stays grey after one failed attempt.
  const loadTexRetry = (loader, url, ok, fail, n = 0) => {
    const base = url.replace(/([?&])cors=\d+/, "");
    loader.load(
      n ? base + (base.includes("?") ? "&" : "?") + "cors=" + n : base,
      ok,
      undefined,
      () => {
        if (n < 4) setTimeout(() => loadTexRetry(loader, base, ok, fail, n + 1), 500 * (n + 1));
        else if (fail) fail();
      }
    );
  };

  // a stable pseudo random number per card, so the pile looks the same every time
  const rnd = (i, k) => {
    const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // the bio keeps its two highlighted phrases but the scroll-drawn underline is gone on Home V2
  (function () {
    const st = document.createElement("style");
    st.textContent = ".home-bio-span{background-image:none !important}";
    document.head.appendChild(st);
  })();

  // ---------- 1. hero landing: logo, strip, title, growing carousel ----------
  const LOGO_SVG =
    '<svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">' +
    '<text x="60" y="84" text-anchor="middle" font-family="Georgia, \'Times New Roman\', serif" font-weight="400" font-size="86" fill="currentColor" letter-spacing="-14">FP</text></svg>';

  // ---------- hero: the FLO ’27 wordmark ----------
  // The H1 holds the plain text "FLO ’27" (that is what screen readers and search engines get). The script swaps what is drawn for layers:
  // FL + O on the left, ’27 on the right. The O later turns into a superscript © as a visual joke only, the accessible name never changes.
  function initHeroTitle() {
    const title = document.querySelector("[data-v2-title]");
    if (!title) return;
    const carousel = document.querySelector("[data-glass-intro]");
    const intro = document.querySelector("[data-v2-intro]");
    const root = document.documentElement;
    document.body.classList.add("v2-hero");

    const css = document.createElement("style");
    css.textContent =
      ".v2-hero section.home-header,.v2-hero [data-v2-title]{transition:none !important}" +
      ".v2-hero section.home-header{min-height:calc(100svh - var(--v2-car-h, var(--v2-car-final, 492px)) - 8px);align-items:stretch !important}" +
      ".v2-hero .glass-carousel.projects-carousel{margin-bottom:8px}" +
      ".v2-hero .v2-header-container{margin-top:0 !important;flex:1 1 auto;width:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;align-items:stretch;text-align:left;padding:var(--v2-pad-top) var(--v2-pad) var(--v2-pad-bottom)}" +
      ".v2-hero .v2-header-container .home-header{width:100%;flex:0 0 auto}" +
      // the wordmark: two layers pinned to the edges, size follows the width of the screen so both always look equally big
      ".v2-hero [data-v2-title]{display:flex;justify-content:space-between;align-items:flex-end;width:100%;margin:0;font-size:var(--v2-mark-fs);line-height:.78;letter-spacing:-.035em;font-variation-settings:'wght' var(--v2-mark-w);font-weight:var(--v2-mark-w);text-align:left;text-transform:uppercase;white-space:nowrap}" +
      ".v2-mark__sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}" +
      ".v2-mark__l,.v2-mark__r{display:flex;align-items:flex-start;will-change:transform}" +
      ".v2-mark__l{margin-left:var(--v2-ink-l, 0px)}" +
      ".v2-mark__r{margin-right:var(--v2-ink-r, 0px);text-transform:none}" +
      ".v2-mark__o{display:flex;transform-origin:50% 55%}" +
      ".v2-mark__c{display:flex;width:0;font-size:var(--v2-c-size);margin-left:var(--v2-c-gap);transform:translateY(var(--v2-c-y));transform-origin:30% 50%;white-space:nowrap}" +
      ".v2-mark__ch{display:block;overflow:hidden;padding:.14em .02em 0;margin:-.14em -.02em 0}" +
      ".v2-mark__ch>span{display:block;will-change:transform}" +
      // the paragraph and the mark share one set of side margins
      "[data-v2-intro]{max-width:var(--v2-intro-w);text-align:left}" + // the type itself comes from the h3-large style in Webflow
      "[data-v2-intro] .v2-line-mask{overflow:hidden}" +
      "@media (max-width:767px){.v2-hero .home-bio_container{padding-top:80px}}";
    document.head.appendChild(css);

    // ---- build the layers from the H1 text ("FLO ’27"): every letter sits in its own mask ----
    const raw = (title.textContent || "FLO ’27").replace(/\s+/g, " ").trim();
    const words = raw.split(" ");
    const leftWord = words[0] || "FLO";
    const rightWord = words.slice(1).join(" ") || "’27";
    const stem = leftWord.slice(0, -1);
    const lastCh = leftWord.slice(-1);
    title.setAttribute("aria-label", raw);
    title.textContent = "";
    const mk = (cls, html, parent) => {
      const el = document.createElement("span");
      el.className = cls;
      if (html != null) el.innerHTML = html;
      if (parent) parent.appendChild(el);
      return el;
    };
    const sr = mk("v2-mark__sr", raw, title);
    const L = mk("v2-mark__l", null, title);
    const R = mk("v2-mark__r", null, title);
    L.setAttribute("aria-hidden", "true");
    R.setAttribute("aria-hidden", "true");
    const letters = [];
    const addLetters = (txt, parent) => {
      for (const ch of txt) {
        const m = mk("v2-mark__ch", null, parent);
        letters.push(mk("", ch, m));
      }
    };
    addLetters(stem, L);
    const oWrap = mk("v2-mark__o", null, L);
    const oM = mk("v2-mark__ch", null, oWrap);
    const oI = mk("", lastCh, oM);
    const cWrap = mk("v2-mark__c", null, L);
    const cI = mk("", "©", cWrap);
    addLetters(rightWord, R);
    const rises = letters.concat([oI]);

    // ---- optical alignment + sizes ----
    // 1) The ink of the F lines up with the ink of the paragraph's first letter (same font, so the same side bearing, just at another size),
    //    and the 7 sits the same distance from the right edge.
    // 2) The carousel takes the height the screen leaves over. The gap between paragraph and mark never goes past a maximum, so on tall
    //    screens it is the carousel that grows; below a minimum the carousel gives way.
    let bearL = 0.05, bearR = 0.04; // em, measured from the font once it is loaded
    const measureBearings = () => {
      try {
        const cs = getComputedStyle(title);
        const c = document.createElement("canvas").getContext("2d");
        c.font = "800 200px " + cs.fontFamily;
        const f = c.measureText("F");
        const sev = c.measureText(rightWord.slice(-1));
        bearL = Math.max(0, -f.actualBoundingBoxLeft) / 200;
        bearR = Math.max(0, sev.width - sev.actualBoundingBoxRight) / 200;
      } catch (e) {}
    };
    const fit = () => {
      const phone = window.innerWidth < 768;
      const fsMark = parseFloat(getComputedStyle(title).fontSize) || 0;
      const fsIntro = intro ? parseFloat(getComputedStyle(intro).fontSize) || 0 : 0;
      // ink margins in px
      const inkL = fsIntro ? bearL * (fsIntro - fsMark) : 0; // pulls the F back so its ink meets the paragraph's ink
      root.style.setProperty("--v2-ink-l", inkL.toFixed(2) + "px");
      root.style.setProperty("--v2-ink-r", (bearL * (fsIntro || fsMark) - bearR * fsMark).toFixed(2) + "px");
      // carousel height
      const box = title.closest(".v2-header-container");
      const cs = box ? getComputedStyle(box) : null;
      const padV = cs ? (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) : 0;
      const above = padV + (intro ? intro.offsetHeight : 0) + title.offsetHeight;
      const vh = window.innerHeight;
      const available = vh - 8 - above;
      const base = Math.max(phone ? 300 : 340, vh * (phone ? 0.4 : 0.44));
      const gapMax = phone ? 224 : 200;
      const gapMin = phone ? 120 : 80;
      const gap = Math.min(gapMax, Math.max(gapMin, available - base));
      const car = Math.max(phone ? 240 : 280, available - gap);
      root.style.setProperty("--v2-car-final", Math.round(car) + "px");
    };
    measureBearings();
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureBearings(); fit(); });
    let fitT;
    window.addEventListener("resize", () => { clearTimeout(fitT); fitT = setTimeout(fit, 120); });

    // sep 0 = both layers together in the middle of the screen, sep 1 = pushed out to the edges.
    // Called on every frame of the tweens: the O turning into the © changes the width, so the pair re-centres itself.
    const pose = { sep: 1 };
    const layout = () => {
      const vw = document.documentElement.clientWidth;
      const lx = gsap.getProperty(L, "x");
      const rx = gsap.getProperty(R, "x");
      const lr = L.getBoundingClientRect();
      const rr = R.getBoundingClientRect();
      const left0 = lr.left - lx;
      const right0 = rr.right - rx;
      const gap = parseFloat(getComputedStyle(title).fontSize) * 0.12;
      const total = lr.width + gap + rr.width;
      const xcL = (vw - total) / 2 - left0;
      const xcR = (vw + total) / 2 - right0;
      gsap.set(L, { x: xcL * (1 - pose.sep) });
      gsap.set(R, { x: xcR * (1 - pose.sep) });
    };

    const finalState = () => { // the end pose, used for reduced motion and as the safety net
      pose.sep = 1;
      gsap.set(rises, { yPercent: 0 });
      gsap.set([L, R], { x: 0 });
      gsap.set(oWrap, { width: 0, autoAlpha: 0 });
      gsap.set(cWrap, { width: "auto", autoAlpha: 1 });
      if (intro) { intro.style.visibility = "visible"; }
      title.style.visibility = "visible";
    };

    const instant = reduced || !window.SplitText;
    if (instant) {
      finalState();
      return;
    }

    // no scrolling while the landing animation plays (the scrollbar stays, input is blocked)
    const htmlEl = document.documentElement;
    const stopInput = (e) => e.preventDefault();
    const stopKeys = (e) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) e.preventDefault();
    };
    let lenisStopped = false;
    const keepTop = () => {
      const l = window.__lenis;
      if (l && !lenisStopped) { // Lenis exists: stop it, which also blocks native scrolling
        lenisStopped = true;
        l.scrollTo(0, { immediate: true, force: true });
        l.stop();
      }
      if (window.scrollY > 0) {
        if (l) l.scrollTo(0, { immediate: true, force: true });
        else window.scrollTo(0, 0);
      }
    };
    let locked = true;
    window.addEventListener("wheel", stopInput, { passive: false });
    window.addEventListener("touchmove", stopInput, { passive: false });
    window.addEventListener("keydown", stopKeys);
    gsap.ticker.add(keepTop);
    const unlock = () => {
      if (!locked) return;
      locked = false;
      window.removeEventListener("wheel", stopInput);
      window.removeEventListener("touchmove", stopInput);
      window.removeEventListener("keydown", stopKeys);
      gsap.ticker.remove(keepTop);
      if (window.__lenis && lenisStopped) window.__lenis.start();
    };
    setTimeout(unlock, 15000); // never leave the page locked

    // start pose: the letters sit hidden under their masks, both layers together in the middle of the screen
    gsap.set(rises, { yPercent: 115 });
    gsap.set(cWrap, { autoAlpha: 0, scale: 0.3 });
    if (intro) intro.style.visibility = "visible"; // its lines are masked by the split below
    pose.sep = 0;
    layout();
    title.style.visibility = "visible";

    let lineSplit = null;
    if (intro) {
      lineSplit = SplitText.create(intro, { type: "lines", mask: "lines", linesClass: "v2-line" });
      gsap.set(lineSplit.lines, { yPercent: 110 });
    }

    const done = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const onBeat = (b) => {
      if (done[b]) return;
      done[b] = 1;
      if (b === 1) {
        // the carousel cards appear small; the letters rise out of their masks, one after the other
        gsap.to(rises, { yPercent: 0, duration: 0.7, ease: "expo.out", stagger: 0.045, delay: 0.1 });
      } else if (b === 2) {
        // the O shrinks away while the © grows in: both fast, one quick fade each
        gsap.to(oI.parentNode, { scale: 0.3, autoAlpha: 0, duration: 0.3, ease: "expo.out" });
        gsap.to(oWrap, { width: 0, duration: 0.4, ease: "expo.out", onUpdate: layout });
        gsap.to(cWrap, { width: "auto", duration: 0.4, ease: "expo.out", onUpdate: layout });
        gsap.to(cWrap, { scale: 1, autoAlpha: 1, duration: 0.35, ease: "expo.out", delay: 0.06 });
      } else if (b === 3) {
        // the layers push out to the edges while the carousel grows, then the paragraph lines come up
        gsap.to(pose, { sep: 1, duration: 1.2, ease: "expo.out", onUpdate: layout });
        if (lineSplit) gsap.to(lineSplit.lines, { yPercent: 0, duration: 0.7, ease: "expo.out", stagger: 0.08, delay: 0, onComplete: () => lineSplit.revert() });
      } else if (b === 4) {
        unlock(); // the landing animation is done
      }
    };
    if (carousel) {
      carousel.addEventListener("glassintro", (e) => {
        const bt = e.detail && e.detail.beat;
        for (let k = 1; k <= bt; k++) onBeat(k);
      });
      setTimeout(() => { // safety net if the carousel never starts
        if (done[1]) return;
        for (let k = 1; k <= 4; k++) onBeat(k);
        root.style.removeProperty("--v2-grow");
      }, 12000);
    } else {
      for (let k = 1; k <= 4; k++) onBeat(k);
      root.style.removeProperty("--v2-grow");
    }
  }


  // how much, and which way, each print answers to scroll speed (sign = direction of the bend)
  const AMP = [1, -0.85, 0.95, -1, 0.8, -0.9, 0.9, -0.8, 1, -0.95, 0.85];

  // ---------- paper in WebGL ----------
  // Each print is a subdivided plane in a real perspective scene. The vertex shader rolls it around a
  // cylinder along its height (one soft bend, no ripple). The fragment shader samples the picture flat
  // and only nudges it by the surface slope for a liquid feel.
  // Layout (x, y, rotation, scale, fade) still comes from the GSAP-animated DOM cards, so scroll
  // timelines stay simple. bend / rx / ry live in a small state object per card.
  const VERT = `
    uniform vec2 uSize;
    uniform float uBend, uLens, uH;
    varying vec2 vUv;
    varying vec3 vNormalV;

    // the top edge stays flat; the lower the point on the print, the more it opens out and comes toward you
    vec3 deform(vec3 p) {
      float v = p.y / uSize.y + 0.5; // 0 = bottom edge, 1 = top edge
      float wb = pow(clamp(1.0 - v, 0.0, 1.0), 2.0);
      float A = uBend;
      p.x *= 1.0 + wb * A * 0.55; // corners spread less than before, the fold does the work
      p.z += wb * A * uSize.x * 0.95;
      p.y -= wb * A * uSize.y * 0.12;
      return p;
    }

    void main() {
      vUv = uv;
      float e = 0.01;
      vec3 p0 = deform(position);
      vec3 px = deform(position + vec3(uSize.x * e, 0.0, 0.0));
      vec3 py = deform(position + vec3(0.0, uSize.y * e, 0.0));
      vNormalV = normalize(normalMatrix * normalize(cross(px - p0, py - p0)));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p0, 1.0);
    }
  `;
  const FRAG = `
    uniform sampler2D uTex;
    uniform vec2 uSize;
    uniform float uImg, uOpacity, uDisp, uRadius;
    uniform vec2 uPar;
    varying vec2 vUv;
    varying vec3 vNormalV;

    vec2 cover(vec2 uv) {
      float ca = uSize.x / uSize.y;
      if (uImg > ca) uv.x = (uv.x - 0.5) * (ca / uImg) + 0.5;
      else uv.y = (uv.y - 0.5) * (uImg / ca) + 0.5;
      return uv;
    }

    void main() {
      vec3 n = normalize(vNormalV);
      if (!gl_FrontFacing) n = -n;
      // liquid feel: the picture is nudged by the surface slope, the same for every colour channel
      vec3 col = texture2D(uTex, (cover(vUv) - 0.5) / uPar.x + 0.5 + vec2(0.0, uPar.y) + n.xy * uDisp * 0.035).rgb;
      if (!gl_FrontFacing) col = mix(vec3(0.95), col, 0.15);
      col *= 1.0 + 0.14 * (dot(n, normalize(vec3(0.0, 0.55, 0.83))) - 0.83); // very light shading so the fold reads in 3D; a flat card is untouched
      // rounded corners, same radius as the rest of the site (in screen px of the flat sheet)
      vec2 hsz = uSize * 0.5;
      vec2 q = abs((vUv - 0.5) * uSize) - (hsz - uRadius);
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
      float mask = 1.0 - smoothstep(-0.75, 0.75, d);
      gl_FragColor = vec4(col, uOpacity * mask);
      #include <colorspace_fragment>
    }
  `;

  // The showreel sheet: same family as the prints, but sized live (card -> full frame), with a poster -> film crossfade
  // and a soft ripple + bend while it opens.
  const REEL_VERT = `
    uniform vec2 uSize;
    uniform float uBend, uBendR, uRip, uTime, uProg;
    varying vec2 vUv;
    varying vec3 vNormalV;

    vec3 deform(vec2 q) {
      vec3 p = vec3(q * uSize, 0.0);
      float v = q.y + 0.5; // 0 = bottom edge, 1 = top edge
      float wb = pow(clamp(1.0 - v, 0.0, 1.0), 2.0);
      // uBend: the fold of the card arriving in the pile (bottom edge opens out toward you)
      // uBendR: the reversed fold during the scale-up (bottom edge narrows and falls away from you)
      p.x *= 1.0 + wb * (uBend * 0.55 - uBendR * 0.3);
      p.z += wb * (uBend - uBendR) * uSize.x * 0.95;
      p.y -= wb * (uBend + uBendR) * uSize.y * 0.12;
      // ripple: one wide, mostly horizontal wave front that sweeps down the sheet while it opens:
      // at the start the disturbance sits at the top edge, at the end it has reached the bottom edge.
      // The phase is tied to the sheet's progress (no clock), and a slow sideways wobble keeps the crests from being ruler-straight.
      float d = v - (1.0 - uProg);
      float env = exp(-d * d / (2.0 * 0.68 * 0.68));
      float wob = 0.55 * sin(q.x * 4.2 + v * 2.6) + 0.25 * sin(q.x * 9.0 - v * 5.0);
      p.z += uRip * uSize.y * 0.1 * env * sin(d * 3.0 + wob);
      return p;
    }

    void main() {
      vUv = uv;
      float e = 0.01;
      vec2 q = position.xy;
      vec3 p0 = deform(q);
      vec3 px = deform(q + vec2(e, 0.0));
      vec3 py = deform(q + vec2(0.0, e));
      vNormalV = normalize(normalMatrix * normalize(cross(px - p0, py - p0)));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p0, 1.0);
    }
  `;
  const REEL_FRAG = `
    uniform sampler2D uTexA, uTexB;
    uniform vec2 uSize;
    uniform float uImgA, uImgB, uMix, uOpacity, uDisp, uRadius, uVid;
    uniform vec2 uPar;
    varying vec2 vUv;
    varying vec3 vNormalV;

    vec2 cover(vec2 uv, float img) {
      float ca = uSize.x / uSize.y;
      if (img > ca) uv.x = (uv.x - 0.5) * (ca / img) + 0.5;
      else uv.y = (uv.y - 0.5) * (img / ca) + 0.5;
      return uv;
    }

    void main() {
      vec3 n = normalize(vNormalV);
      if (!gl_FrontFacing) n = -n;
      vec2 nudge = n.xy * uDisp * 0.035;
      vec3 a = texture2D(uTexA, (cover(vUv, uImgA) - 0.5) / uPar.x + 0.5 + vec2(0.0, uPar.y) + nudge).rgb;
      vec3 b = texture2D(uTexB, (cover(vUv, uImgB) - 0.5) / uPar.x + 0.5 + vec2(0.0, uPar.y) + nudge).rgb;
      vec3 col = mix(a, b, uMix);
      // video frames reach the shader still sRGB-encoded; bring them to linear like the pictures, or the output stage washes them out
      col = mix(col, pow(col, vec3(2.2)), uVid);
      col *= 1.0 + 0.14 * (dot(n, normalize(vec3(0.0, 0.55, 0.83))) - 0.83); // very light shading so the fold reads in 3D; a flat card is untouched
      vec2 hsz = uSize * 0.5;
      vec2 q = abs((vUv - 0.5) * uSize) - (hsz - uRadius);
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
      float mask = 1.0 - smoothstep(-0.75, 0.75, d);
      gl_FragColor = vec4(col, uOpacity * mask);
      #include <colorspace_fragment>
    }
  `;

  async function createPaperGL(stage, cards, states, reelVideo) {
    const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("data-v2-gl", "");
    Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "2" });
    stage.insertBefore(canvas, stage.firstChild);

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 10, 8000);
    const loader = new THREE.TextureLoader();
    const cw0 = cards[0].offsetWidth || 272;
    // use the smallest Webflow-generated size that is still sharp enough, not the original upload
    function pickSrc(img, want) {
      const set = (img.getAttribute("srcset") || "")
        .split(",")
        .map((p) => p.trim().split(/\s+/))
        .filter((p) => p[0] && /w$/.test(p[1] || ""))
        .map((p) => ({ url: p[0], w: parseInt(p[1], 10) }))
        .sort((a, b) => a.w - b.w);
      if (!set.length) return img.currentSrc || img.src;
      return (set.find((c) => c.w >= want) || set[set.length - 1]).url;
    }

    let vel = 0;
    let W = 1, H = 1, cw = 1, ch = 1;
    let visible = true;

    const items = cards.map((el, i) => {
      const geo = new THREE.PlaneGeometry(1, 1, 30, 40);
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: THREE.DoubleSide,
        transparent: true,
        depthTest: false,
        uniforms: {
          uTex: { value: null },
          uSize: { value: new THREE.Vector2(1, 1) },
          uImg: { value: 1 },
          uOpacity: { value: 0 },
          uBend: { value: 0 },
          uLens: { value: 0 },
          uH: { value: 1 },
          uDisp: { value: 0 },
          uRadius: { value: cornerPx() },
          uPar: { value: new THREE.Vector2(1, 0) },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = i;
      scene.add(mesh);
      const img = el.querySelector("img");
      const src = img && pickSrc(img, cw0 * 1.6 * (window.devicePixelRatio > 1 ? 1.6 : 1));
      if (src) {
        loadTexRetry(loader, src, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          mat.uniforms.uTex.value = tex;
          mat.uniforms.uImg.value = tex.image.width / tex.image.height;
        });
      }
      return { el, mesh, mat, geo, cw: 272, ch: 352 };
    });

    // --- the showreel sheet
    let reelApi = null;
    if (reelVideo) {
      const posterA = reelVideo.dataset.posterMobile || reelVideo.dataset.posterDesktop;
      const posterB = reelVideo.dataset.posterDesktop || posterA;
      const rmat = new THREE.ShaderMaterial({
        vertexShader: REEL_VERT,
        fragmentShader: REEL_FRAG,
        side: THREE.DoubleSide,
        transparent: true,
        depthTest: false,
        uniforms: {
          uTexA: { value: null },
          uTexB: { value: null },
          uSize: { value: new THREE.Vector2(1, 1) },
          uImgA: { value: 1 },
          uImgB: { value: 1 },
          uMix: { value: 0 },
          uOpacity: { value: 0 },
          uBend: { value: 0 },
          uBendR: { value: 0 },
          uRip: { value: 0 },
          uTime: { value: 0 },
          uProg: { value: 0 },
          uDisp: { value: 0 },
          uRadius: { value: cornerPx() },
          uPar: { value: new THREE.Vector2(1, 0) },
          uVid: { value: 0 },
        },
      });
      const rmesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 40, 40), rmat);
      rmesh.renderOrder = 100;
      rmesh.frustumCulled = false; // the plane is 1x1 until the shader sizes it, so three.js would cull it as soon as its centre leaves the screen
      rmesh.visible = false;
      scene.add(rmesh);
      const st = { ready: false, w: 1, h: 1, y: 0, bend: 0, bendR: 0, rip: 0, prog: 0, mix: 0, op: 0 };
      let texA = null;
      let texB = null;
      let vtex = null;
      let loaded = 0;
      const load = (url, slot, imgKey) =>
        loadTexRetry(loader, url, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          rmat.uniforms[slot].value = tex;
          rmat.uniforms[imgKey].value = tex.image.width / tex.image.height;
          if (slot === "uTexB") texB = tex;
          else texA = tex;
          if (++loaded === 2) st.ready = true;
        });
      if (posterA) load(posterA, "uTexA", "uImgA");
      if (posterB) load(posterB, "uTexB", "uImgB");
      reelApi = {
        state: st,
        get ready() { return st.ready; },
        set(o) { Object.assign(st, o); },
        update(time) {
          if (!st.ready) return;
          rmesh.visible = st.op > 0.003;
          if (!rmesh.visible) return;
          const u = rmat.uniforms;
          // once the film is playing, the sheet shows it instead of the still
          const filmReady = reelVideo.readyState >= 2 && reelVideo.videoWidth > 0 && (reelVideo.currentTime > 0 || !reelVideo.paused);
          if (filmReady) {
            // the film is on the sheet from the start (card and full frame); the stills are only the fallback until the first frame arrives
            if (!vtex) {
              vtex = new THREE.VideoTexture(reelVideo);
              vtex.colorSpace = THREE.SRGBColorSpace;
            }
            const ratio = reelVideo.videoWidth / reelVideo.videoHeight;
            u.uTexA.value = vtex;
            u.uTexB.value = vtex;
            u.uImgA.value = ratio;
            u.uImgB.value = ratio;
            u.uVid.value = 1;
          } else {
            u.uVid.value = 0;
            if (texA) {
              u.uTexA.value = texA;
              u.uImgA.value = texA.image.width / texA.image.height;
            }
            if (texB) {
              u.uTexB.value = texB;
              u.uImgB.value = texB.image.width / texB.image.height;
            }
          }
          u.uSize.value.set(st.w, st.h);
          u.uMix.value = window.innerWidth < 768 ? 0 : st.mix; // on a phone the card and the full frame are the same portrait picture
          u.uOpacity.value = st.op;
          u.uBend.value = Math.max(0, st.bend);
          u.uBendR.value = Math.max(0, st.bendR);
          u.uRip.value = st.rip;
          u.uTime.value = time;
          u.uProg.value = st.prog;
          u.uDisp.value = Math.min(0.6, (st.bend + st.bendR) * 0.5 + st.rip * 0.5);
          // z = 0: any distance toward the camera magnifies the sheet around the screen centre, which pushed the full frame through its padding and its top edge up over the print above
          rmesh.position.set(0, -st.y, 0);
        },
      };
    }

    function resize() {
      W = stage.clientWidth;
      H = stage.clientHeight;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.position.z = H / 2 / Math.tan((camera.fov * Math.PI) / 360);
      camera.updateProjectionMatrix();
      items.forEach((it) => {
        it.cw = it.el.offsetWidth || 272;
        it.ch = it.el.offsetHeight || 352;
        it.mesh.geometry.dispose();
        it.mesh.geometry = new THREE.PlaneGeometry(it.cw, it.ch, 30, 40);
        it.mat.uniforms.uSize.value.set(it.cw, it.ch);
      });
    }

    const get = gsap.getProperty;
    let lastY = window.scrollY;
    let lastT = performance.now();
    const tick = (time) => {
      if (!visible) return;
      // scroll speed measured every frame, so the bend relaxes by itself when you stop
      const now = performance.now();
      const dt = Math.max(0.001, (now - lastT) / 1000);
      const y = window.scrollY;
      const raw = gsap.utils.clamp(-1, 1, (y - lastY) / dt / -2400);
      lastY = y;
      lastT = now;
      vel += (raw - vel) * 0.16;
      items.forEach((it, i) => {
        const el = it.el;
        const op = get(el, "opacity");
        const m = it.mesh;
        const u = it.mat.uniforms;
        if (!u.uTex.value || op < 0.003) {
          m.visible = false;
          return;
        }
        m.visible = true;
        const sc = get(el, "scale");
        const scY = get(el, "scaleY");
        const cx = get(el, "x") + ((get(el, "xPercent") + 50) / 100) * it.cw;
        const cy = get(el, "y") + ((get(el, "yPercent") + 50) / 100) * it.ch;
        const st = states[i];
        const zi = +get(el, "zIndex") || i;
        m.renderOrder = zi;
        m.position.set(cx, -cy, zi * 2);
        m.rotation.set(st.rx, st.ry, (-get(el, "rotation") * Math.PI) / 180);
        m.scale.set(sc, sc * scY, 1);
        const dir = i % 2 ? 1 : -1;
        // image parallax inside the print, same settings as .image-parallax (9% of the picture's height across its pass through the viewport, smoothed); only on pages that opt in
        if (window.__glRipple) {
          const vh = window.innerHeight;
          const ph = it.ch * sc * scY;
          const p = Math.max(0, Math.min(1, (vh - (cy - ph / 2)) / (vh + ph)));
          it.par = it.par === undefined ? p : it.par + (p - it.par) * 0.12;
          const Z = 1.1;
          u.uPar.value.set(Z, -(it.par - 0.5) * (1 - 1 / Z));
        } else if (u.uPar.value.x !== 1) {
          u.uPar.value.set(1, 0);
        }
        u.uOpacity.value = op;
        // the print opens out at the bottom while it arrives, and a little more while you scroll fast
        it.v = (it.v || 0) + (vel - (it.v || 0)) * (0.1 - (i % 6) * 0.01);
        u.uBend.value = Math.max(0, st.bend); // bend depends only on where the print is on screen
        u.uH.value = H;
        u.uDisp.value = Math.min(0.4, u.uBend.value * 0.5);
      });
      if (reelApi) reelApi.update(time);
      renderer.render(scene, camera);
    };

    let smearTarget = 0;
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    resize();
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: "20% 0px" });
    io.observe(stage);
    gsap.ticker.add(tick);

    return {
      reel: reelApi,
      setVelocity(v) { smearTarget = v; },
      destroy() {
        gsap.ticker.remove(tick);
        ro.disconnect();
        io.disconnect();
        renderer.dispose();
        canvas.remove();
      },
    };
  }

  // ---------- 2 + 3. the pile and the showreel ----------
  // The section is a one-screen stage pinned while you scroll. The prints rise from the bottom edge one after another,
  // centred, and stack like a pile of cards (each newer one lower, so the tops of the older ones peek out above it).
  // The whole pile drifts up faster than the bio text, so it covers more of the text as it grows.
  // The last print is the showreel; it arrives like the others, then opens up to the full frame.
  const N_PRINTS = 3; // 3 prints + the reel = a column of 4
  const PAR = 1.08; // the stack travels slightly faster than the text, so it never looks static against it
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const outCubic = (t) => 1 - Math.pow(1 - t, 3);
  const inOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  async function initBioScene() {
    const section = document.querySelector("[data-v2-bio]");
    if (!section) return;
    const stage = section.querySelector("[data-v2-pile]");
    const reel = section.querySelector("[data-v2-reel]");
    if (!stage) return;
    const allCards = Array.from(stage.querySelectorAll("[data-v2-card]"));
    const cards = allCards.slice(0, N_PRINTS);
    allCards.slice(N_PRINTS).forEach((c) => (c.style.display = "none"));
    const textEl = document.querySelector(".home-bio .h2-home-bio, .home-bio-wrap h2");
    const holder = stage.parentElement; // takes the negative margin, so the pin spacer stays simple

    if (reduced) {
      // calm version: no motion, prints hidden, reel in place
      cards.forEach((c) => (c.style.display = "none"));
      stage.style.height = "auto";
      stage.style.overflow = "visible";
      if (reel) {
        reel.style.position = "relative";
        reel.style.left = "auto";
        reel.style.top = "auto";
        reel.style.opacity = "1";
        reel.style.margin = "0 auto";
      }
      return;
    }

    // the reel is the last card of the pile: it arrives like the others, stays at the centre while they leave, then opens to the showreel frame
    if (reel && getComputedStyle(stage).position === "static") stage.style.position = "relative";

    // WebGL paper layer; the DOM cards stay as invisible layout drivers (and the fallback if WebGL fails)
    let gl = null;
    const states = cards.map(() => ({ bend: 0, rx: 0, ry: 0 }));
    // start WebGL (and download the pictures) only when the section is a couple of screens away
    new Promise((resolve) => {
      const kick = async () => {
        try {
          gl = await createPaperGL(stage, cards, states, reel ? reel.querySelector("video") : null);
        } catch (e) {
          console.warn("home-v2: WebGL paper unavailable, using flat cards", e);
          stage.classList.add("v2-flat");
        }
        resolve();
      };
      const io = new IntersectionObserver(
        ([en]) => {
          if (en.isIntersecting) {
            io.disconnect();
            kick();
          }
        },
        { rootMargin: "250% 0px" }
      );
      io.observe(stage);
    });

    const mm = gsap.matchMedia();
    mm.add({ desktop: "(min-width: 768px)", mobile: "(max-width: 767px)" }, (ctx) => {
      const mobile = ctx.conditions.mobile;
      let pin = null;
      let apply = () => {};
      let target = 0;
      let cur = 0;
      let lastW = 0;
      let lastH = 0;
      let tickFn = null;
      let lastTextTop = null;

      function teardown() {
        if (pin) pin.kill(true);
        pin = null;
        if (tickFn) gsap.ticker.remove(tickFn);
        tickFn = null;
        states.forEach((st) => ((st.bend = 0), (st.rx = 0), (st.ry = 0)));
        holder.style.marginTop = "0px";
      }

      function build() {
        teardown();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        lastW = vw;
        lastH = vh;
        stage.style.height = vh + "px";

        // --- same-size portrait prints, centred; each newer one sits 8px lower than the one before, so a thin edge of the older one shows above it
        // phone mockup: prints about 60% of the width, a little less tall, 10px apart
        const w = mobile ? Math.min(vw * 0.605, 300) : Math.min(vw * 0.26, 390);
        const h = w * (mobile ? 1.18 : 1.25);
        const GAP = mobile ? 10 : 8;
        // the final showreel frame keeps the section's side padding (.section-large: 1.25rem, 1rem on tablet, 0.9375rem on phones) on every side
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
        const padPx = rem * (vw <= 479 ? 0.9375 : vw <= 991 ? 1 : 1.25);
        cards.forEach((card) => {
          card.style.width = Math.round(w) + "px";
          card.style.height = Math.round(h) + "px";
        });
        gsap.set(cards, { xPercent: -50, yPercent: -50, x: 0, autoAlpha: 0, force3D: true });

        // the pin starts early: the bottom of the bio text is ~85% down the screen, and the first print sits right under it (it is part of the page before the pin starts)
        const textH = textEl ? textEl.getBoundingClientRect().height : 0;
        const fs = textEl ? parseFloat(getComputedStyle(textEl).fontSize) || 40 : 40;
        const X = Math.min(0.6, Math.max(0.1, (0.85 * vh - textH) / vh));
        // the first print waits just below the bottom edge at the start of the pin, so it only shows up once the text has been read (FIRST_TOP: 1 = right at the edge)
        const FIRST_TOP = 1.0;
        // phone mockup: the first print sits right under the text (16px) and then closes in on it as the pile rises faster than the text
        const top0s = mobile ? X * vh + textH + 16 : vh * FIRST_TOP + 12;
        // parallax: the pile has to close the gap to the text so that, by the time the top of the bio text reaches the top of the screen,
        // the first print overlaps its last lines a little (never at the start, when the text is still being read)
        const OVERLAP = 0.09 * vh;
        const PARe = Math.min(1.5, Math.max(PAR, (top0s - (textH - OVERLAP)) / Math.max(1, X * vh)));
        const n = cards.length + (reel ? 1 : 0);
        // the cards form a simple vertical column (like a flex box, GAP between them); the column rises with the scroll and each card pushes the one above it up and out
        // the whole pile travels with the text, a touch faster (PAR). Phase A: the prints arrive until the last one (the reel) reaches the centre of the screen.
        // Phase B: the pile keeps leaving with the text, the reel stays at the centre and opens to the showreel frame.
        // phase A ends when the reel (last in the column) reaches the centre of the screen
        const RISE_A = Math.max(0.3 * vh, top0s + (n - 1) * (h + GAP) + h / 2 - vh / 2);
        const DA = RISE_A / (PARe * vh);
        const DB = mobile ? 0.65 : 0.8;
        const D = vh * (DA + DB);
        const fA = DA / (DA + DB);
        const yFromC = vh + 30 + h / 2 - vh / 2; // centre offset of a print waiting just below the screen

        // the bend is a function of where the print is on screen: full at the bottom edge, nothing from the middle upwards
        const bendAt = (cy) => {
          const c0 = 0.58 * vh;
          const c1 = vh + 30 + h / 2;
          const t = clamp01((cy - c0) / (c1 - c0));
          return 1.25 * t * t * (3 - 2 * t);
        };

        // --- the reel: a portrait card like the others (centre crop of the film), then it opens to the full frame
        let ss = 1;
        let cropX = 0;
        let cropY = 0;
        let showing = false;
        let reelRoot = null;
        let reelBtn = null;
        let posterImg = null;
        let reelVid = null;
        let reelW = 1;
        let reelH = 1;
        if (reel) {
          if (!reel.dataset.v2Ratio) reel.dataset.v2Ratio = String(reel.offsetHeight / Math.max(1, reel.offsetWidth) || 9 / 16);
          const fRatio = parseFloat(reel.dataset.v2Ratio) || 9 / 16;
          const W = Math.max(1, Math.round(vw - 2 * padPx));
          // phone: the showreel fills the screen height (100vh minus the section padding top and bottom); larger screens keep the film's 16:9
          const H = Math.max(1, mobile ? Math.round(vh - 2 * padPx) : Math.min(Math.round(W * fRatio), Math.round(vh - 2 * padPx)));
          reel.style.width = W + "px";
          reel.style.height = H + "px";
          reelW = W;
          reelH = H;
          reelVid = reel.querySelector("video");
          if (reelVid) {
            reelVid.preload = "auto";
            // WebGL can only read the film if the CDN answers with CORS headers and the element asks for them
            if (reelVid.crossOrigin !== "anonymous") {
              reelVid.crossOrigin = "anonymous";
              reelVid.load();
            }
            const btn0 = reel.querySelector("[data-showreel-toggle]");
            if (btn0 && !btn0.dataset.v2Bound) {
              btn0.dataset.v2Bound = "1";
              // runs after the site's own click handler: remember if the visitor paused it on purpose
              btn0.addEventListener("click", () => (reelVid.dataset.userPaused = reelVid.paused ? "1" : "0"));
            }
          }
          ss = Math.max(h / H, w / W);
          cropX = ((1 - Math.min(1, w / (W * ss))) / 2) * 100;
          cropY = ((1 - Math.min(1, h / (H * ss))) / 2) * 100;
          reel.style.top = "50%";
          gsap.set(reel, { xPercent: -50, yPercent: -50, x: 0, y: 0, autoAlpha: 0, force3D: true, zIndex: 20 });
          reelRoot = reel.querySelector("[data-showreel]");
          reelBtn = reelRoot && reelRoot.querySelector("[data-showreel-toggle]");
          if (reelBtn) gsap.set(reelBtn, { autoAlpha: 0 });
          if (reelRoot) reelRoot.dataset.gate = "closed";
          // the site's .showreel has its own aspect ratio (4:5 on phones), which left it shorter than this frame, so the button sat above the bottom edge
          if (reelRoot) Object.assign(reelRoot.style, { width: "100%", height: "100%", aspectRatio: "auto" });
          // portrait poster laid over the film, sized to exactly the visible card window
          const vid = reel.querySelector("video");
          const posterUrl = vid && (vid.dataset.posterMobile || vid.dataset.posterDesktop);
          if (reelRoot && posterUrl) {
            posterImg = reelRoot.querySelector("[data-v2-reel-poster]");
            if (!posterImg) {
              posterImg = document.createElement("img");
              posterImg.setAttribute("data-v2-reel-poster", "");
              posterImg.alt = "";
              posterImg.src = posterUrl;
              reelRoot.appendChild(posterImg);
            }
            Object.assign(posterImg.style, {
              position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)",
              objectFit: "cover", pointerEvents: "none", zIndex: "1",
              width: Math.round(w / ss) + "px", height: Math.round(h / ss) + "px",
            });
            if (getComputedStyle(reelRoot).position === "static") reelRoot.style.position = "relative";
          }
        }

        apply = (p) => {
          const pa = clamp01(p / fA);
          const pb = clamp01((p - fA) / (1 - fA));
          const top0 = top0s - PARe * D * p; // the pile always travels with the text, a touch faster
          const slotY = (k) => top0 + k * (h + GAP) + h / 2 - vh / 2;
          const onScreen = (y) => vh / 2 + y - h / 2 < vh + 40 && vh / 2 + y + h / 2 > -40;
          cards.forEach((card, k) => {
            const y = slotY(k);
            gsap.set(card, { y, autoAlpha: onScreen(y) ? 1 : 0, zIndex: k + 1 });
            const b = bendAt(vh / 2 + y);
            states[k].bend = b;
            states[k].rx = (0.3 * b) / 1.25;
            states[k].ry = 0;
          });
          if (reel) {
            const k = cards.length;
            const x2 = inOut(clamp01(pb / 0.7)); // starts the moment the pile is centred, fully open a little before the pin ends
            // top-aligned: the top edge rides with the column until it reaches its place in the frame (centred, padding on every side), then the sheet grows downwards, never over the print above it
            const curH = lerp(h, reelH, x2);
            const colTop = top0 + k * (h + GAP);
            const top = Math.max((vh - reelH) / 2, colTop);
            const y = top + curH / 2 - vh / 2; // centre offset from the middle of the screen
            const onR = top < vh + 40 && top + curH > -40;
            const sc = lerp(ss, 1, x2);
            const cx = lerp(cropX, 0, x2).toFixed(2);
            const cy = lerp(cropY, 0, x2).toFixed(2);
            gsap.set(reel, {
              y,
              scale: sc,
              autoAlpha: onR ? 1 : 0,
              clipPath: `inset(${cy}% ${cx}% ${cy}% ${cx}% round ${(cornerPx() / sc).toFixed(2)}px)`,
            });
            // in WebGL the sheet is drawn by the paper layer (bend while low on the screen, bend + ripple while it opens);
            // the DOM reel stays only for the play button and the video element it reads from
            const glReel = gl && gl.reel && gl.reel.ready ? gl.reel : null;
            if (glReel) {
              const mixv = clamp01((x2 - 0.2) / 0.5);
              glReel.set({
                w: lerp(w, reelW, x2),
                h: lerp(h, reelH, x2),
                y: y,
                // arriving in the pile: the original fold. Once the scale-up starts it flips to the reversed fold
                bend: bendAt(vh / 2 + y) * (1 - Math.min(1, x2 * 20)),
                bendR: Math.max(0.3 * Math.sin(Math.PI * x2), bendAt(vh / 2 + y) * Math.min(1, x2 * 20)),
                rip: Math.sin(Math.PI * x2),
                prog: x2,
                mix: mixv * mixv * (3 - 2 * mixv),
                op: onR ? 1 : 0,
              });
            }
            if (reelVid) {
              reelVid.style.opacity = glReel ? "0" : "";
              // the film is already running when the card shows up (unless the visitor paused it)
              if (glReel && onR && reelVid.paused && reelVid.dataset.userPaused !== "1") reelVid.play().catch(() => {});
            }
            // the portrait poster overlay is only the fallback when WebGL is not available
            if (posterImg) posterImg.style.opacity = glReel ? "0" : String(1 - clamp01(x2 / 0.4));
            // the video only plays once the reel has opened up into the showreel frame
            const open = x2 >= (showing ? 0.75 : 0.92);
            if (open !== showing) {
              showing = open;
              if (reelBtn) gsap.to(reelBtn, { autoAlpha: open ? 1 : 0, duration: 0.5, ease: "power2.out", overwrite: true });
              if (reelRoot) {
                reelRoot.dataset.gate = open ? "open" : "closed";
                reelRoot.dispatchEvent(new Event("showreelgate"));
              }
            }
          }
        };

        // --- the pin starts when the bio text is X down the screen; the text itself scrolls at the normal speed
        holder.style.marginTop = "0px";
        const stageTop = stage.getBoundingClientRect().top + window.scrollY;
        const textTop = textEl ? textEl.getBoundingClientRect().top + window.scrollY : stageTop;
        holder.style.marginTop = Math.round(textTop - X * vh - stageTop) + "px";
        lastTextTop = textTop;

        pin = ScrollTrigger.create({
          trigger: stage,
          start: "top top",
          end: () => "+=" + D,
          pin: true,
          pinSpacing: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => (target = self.progress),
        });
        ScrollTrigger.refresh();
        cur = target = pin.progress;
        apply(cur);
        // a light smoothing on top of the scroll, so quick flicks still glide
        tickFn = () => {
          if (Math.abs(target - cur) > 0.0002) {
            cur += (target - cur) * 0.32;
            apply(cur);
          } else if (cur !== target) {
            cur = target;
            apply(cur);
          }
        };
        gsap.ticker.add(tickFn);
      }

      build();
      let rt;
      const onResize = () => {
        clearTimeout(rt);
        rt = setTimeout(() => {
          const dw = Math.abs(window.innerWidth - lastW);
          const dh = Math.abs(window.innerHeight - lastH);
          // ignore the mobile address bar growing and shrinking
          if (dw > 2 || dh > lastH * 0.15) build();
        }, 250);
      };
      window.addEventListener("resize", onResize);
      // fonts and images change the height of the text above, so lay the pile out again once they settle
      window.addEventListener("load", build, { once: true });
      let lastTextH = textEl ? textEl.offsetHeight : 0;
      const textRO = textEl
        ? new ResizeObserver(() => {
            if (Math.abs(textEl.offsetHeight - lastTextH) > 2) {
              lastTextH = textEl.offsetHeight;
              clearTimeout(rt);
              rt = setTimeout(build, 200);
            }
          })
        : null;
      if (textRO) textRO.observe(textEl);
      // the hero grows and settles during the intro and moves the text; lay the pile out again if the text ends up somewhere else (only before the pin starts)
      const posTimer = setInterval(() => {
        if (!textEl || lastTextTop === null) return;
        const top = textEl.getBoundingClientRect().top + window.scrollY;
        if (Math.abs(top - lastTextTop) > 2 && (!pin || window.scrollY < pin.start - 5)) build();
      }, 400);

      return () => {
        window.removeEventListener("resize", onResize);
        window.removeEventListener("load", build);
        if (textRO) textRO.disconnect();
        clearInterval(posTimer);
        teardown();
        gsap.set(cards, { clearProps: "all" });
        if (reel) gsap.set(reel, { clearProps: "all" });
        stage.style.height = "";
      };
    });
  }

  // Project card hover. The Webflow hover interaction was built on the original Home and points at that page's
  // element ids, so on a duplicated page it finds nothing. Same animation here: the arrow button scales 0 -> 1
  // (0.3s) and the picture scales 1 -> 1.05 (0.2s), reversing on mouse leave.
  function initProjectHover() {
    if (!window.matchMedia("(hover: hover)").matches) return;
    document.querySelectorAll(".home-projects_project-1, .home-projects_project-2").forEach((card) => {
      const arrow = card.querySelector(".home-projects_button-icon");
      const imgs = card.querySelectorAll("img.image-parallax");
      if (arrow) gsap.set(arrow, { scale: 0, transformOrigin: "50% 50%" });
      card.addEventListener("mouseenter", () => {
        if (arrow) gsap.to(arrow, { scale: 1, duration: 0.3, ease: "power2.out", overwrite: true });
        if (imgs.length) gsap.to(imgs, { scale: 1.05, duration: 0.2, ease: "power1.out", overwrite: "auto" });
      });
      card.addEventListener("mouseleave", () => {
        if (arrow) gsap.to(arrow, { scale: 0, duration: 0.25, ease: "power2.in", overwrite: true });
        if (imgs.length) gsap.to(imgs, { scale: 1, duration: 0.3, ease: "power2.out", overwrite: "auto" });
      });
    });
  }

  // The original Home had a Mouse-X interaction (legacy Webflow, can't be copied to new pages): the two project
  // cards trade width with the cursor, wider on the side the mouse is on, resting at 50/50. Now stronger (65/35 at the edges)
  // and snappy: every move re-aims an expo-out tween, like the rest of the page.
  function initProjectWidths() {
    if (!window.matchMedia("(hover: hover)").matches) return;
    document.querySelectorAll("section.home-projects").forEach((row) => {
      const c1 = row.querySelector(".home-projects_project-1");
      const c2 = row.querySelector(".home-projects_project-2");
      if (!c1 || !c2) return;
      const pos = { v: 50 };
      const sideBySide = () => Math.abs(c1.getBoundingClientRect().top - c2.getBoundingClientRect().top) < 4;
      const apply = () => {
        if (!sideBySide()) { c1.style.width = ""; c2.style.width = ""; return; }
        const w1 = 65 - pos.v * 0.3; // mouse 0% -> 65 / 35, mouse 100% -> 35 / 65
        c1.style.width = w1 + "%";
        c2.style.width = 100 - w1 + "%";
      };
      const to = gsap.quickTo(pos, "v", { duration: 0.55, ease: "expo.out", onUpdate: apply });
      row.addEventListener("mousemove", (e) => {
        if (!sideBySide()) return;
        const r = row.getBoundingClientRect();
        to(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)));
      });
      row.addEventListener("mouseleave", () => to(50));
    });
  }

  // Latest projects, version B. While the cursor is over a card, the picture and its frame are redrawn in WebGL and bend the way the
  // cursor is travelling: the leading edge of the card opens out toward you (same fold as the trail and the prints), stronger the faster
  // the cursor moves, and it relaxes when the cursor stops. The card's edges bend too (the canvas is larger than the card so they can
  // move). At rest the redraw is identical to the normal picture (it reads the DOM image's live rectangle, so parallax, the hover
  // zoom and the width changes carry over), so the swap is invisible.
  const GL_HOVER_VERT = `
    uniform vec2 uSize, uDir;
    uniform float uBend;
    varying vec2 vLoc;
    varying float vW;
    void main() {
      vec2 q = position.xy;                       // -0.5 .. 0.5 across the card
      vLoc = vec2(q.x + 0.5, 0.5 - q.y) * uSize;  // position on the flat card, px, top-down
      vec3 p = vec3(q * uSize, 0.0);
      float half_ = 0.5 * (abs(uDir.x) * uSize.x + abs(uDir.y) * uSize.y);
      float t = dot(p.xy, uDir) / max(half_, 1.0); // -1 trailing edge ... 1 leading edge
      float wb = pow(clamp(0.5 + 0.5 * t, 0.0, 1.0), 2.0);
      vec2 perp = vec2(-uDir.y, uDir.x);
      p.xy += perp * dot(p.xy, perp) * wb * uBend * 0.25;
      p.z += wb * uBend * min(uSize.x, uSize.y) * 0.5;
      p.xy += uDir * wb * uBend * half_ * 0.1;
      vW = wb * uBend;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `;
  const GL_HOVER_FRAG = `
    uniform sampler2D uTex;
    uniform vec2 uSize;
    uniform vec4 uRect;      // the DOM image inside the card: left, top, width, height (px, top-down)
    uniform float uTexA, uRadius;
    varying vec2 vLoc;
    varying float vW;
    void main() {
      vec2 uv = (vLoc - uRect.xy) / uRect.zw;
      float ca = uRect.z / uRect.w;
      float tu;
      float tv;
      if (uTexA > ca) { tu = (uv.x - 0.5) * (ca / uTexA) + 0.5; tv = uv.y; }
      else { tu = uv.x; tv = uv.y * (uTexA / ca); }   // object-fit: cover, object-position: 50% 0%
      vec3 col = texture2D(uTex, vec2(tu, 1.0 - tv)).rgb;
      col *= 1.0 + 0.1 * vW;                           // the faintest light on the leading edge
      vec2 q = abs(vLoc - 0.5 * uSize) - (0.5 * uSize - uRadius);
      float dd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
      float mask = 1.0 - smoothstep(-0.75, 0.75, dd);
      gl_FragColor = vec4(col * mask, mask);
      #include <colorspace_fragment>
    }
  `;
  async function initProjectsGL() {
    if (!window.matchMedia("(hover: hover) and (min-width: 768px)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!document.querySelector("[data-projects-b] [data-gl-card]")) return;
    const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js");
    const loader = new THREE.TextureLoader();
    const FOV = 30;
    document.querySelectorAll("[data-projects-b] [data-gl-card]").forEach((card) => {
      const cont = card.querySelector(".home-project_project-1_image-container");
      const imgs = [...card.querySelectorAll("img.image-parallax")];
      const icon = card.querySelector(".home-projects_button-icon");
      if (!cont || !imgs.length) return;
      if (getComputedStyle(card).position === "static") card.style.position = "relative";
      if (icon) icon.style.zIndex = "6";
      const canvas = document.createElement("canvas");
      Object.assign(canvas.style, { position: "absolute", pointerEvents: "none", zIndex: "5", opacity: "0" });
      card.appendChild(canvas);
      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" });
      } catch (e) { canvas.remove(); return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);
      const mat = new THREE.ShaderMaterial({
        vertexShader: GL_HOVER_VERT,
        fragmentShader: GL_HOVER_FRAG,
        transparent: true,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTex: { value: null },
          uSize: { value: new THREE.Vector2(1, 1) },
          uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
          uTexA: { value: 1 },
          uRadius: { value: 6 },
          uDir: { value: new THREE.Vector2(1, 0) },
          uBend: { value: 0 },
        },
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 48, 48), mat);
      mesh.scale.set(1, 1, 1);
      const scene = new THREE.Scene();
      scene.add(mesh);
      const cam = new THREE.PerspectiveCamera(FOV, 1, 1, 6000);
      const u = mat.uniforms;
      let loading = false;
      const ensureTex = () => {
        if (u.uTex.value || loading) return;
        const img = imgs.find((i) => getComputedStyle(i).display !== "none") || imgs[imgs.length - 1];
        const src = img.currentSrc || img.src;
        if (!src) return;
        loading = true;
        loadTexRetry(loader, src, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          u.uTex.value = tex;
          u.uTexA.value = tex.image.width / tex.image.height;
        }, () => { loading = false; });
      };
      ensureTex();
      let shown = false;
      let hovering = false;
      let bend = 0;
      let cw = 0;
      let ch = 0;
      const dir = { x: 1, y: 0 };
      const vel = { x: 0, y: 0 }; // smoothed pointer velocity, px per second (screen space, y down)
      const raw = { x: 0, y: 0 };
      let lastX = 0;
      let lastY = 0;
      let lastT = 0;
      const MAXBEND = 0.42;
      const setShown = (on) => {
        if (shown === on) return;
        shown = on;
        canvas.style.opacity = on ? "1" : "0";
        imgs.forEach((i) => { i.style.opacity = on ? "0" : ""; });
      };
      card.addEventListener("mouseenter", (e) => {
        ensureTex();
        hovering = true;
        lastX = e.clientX;
        lastY = e.clientY;
        lastT = performance.now();
      });
      card.addEventListener("mousemove", (e) => {
        const now = performance.now();
        const dt = Math.max(0.008, (now - lastT) / 1000);
        raw.x = (e.clientX - lastX) / dt;
        raw.y = (e.clientY - lastY) / dt;
        lastX = e.clientX;
        lastY = e.clientY;
        lastT = now;
      });
      card.addEventListener("mouseleave", () => {
        hovering = false;
        raw.x = 0;
        raw.y = 0;
      });
      gsap.ticker.add((t, dtMs) => {
        const f = Math.min(3, (dtMs || 16.7) / 16.7);
        if (!hovering && bend < 0.003) {
          if (shown) { bend = 0; setShown(false); }
          return;
        }
        if (!u.uTex.value) return; // picture not loaded yet: the plain DOM image stays
        // the pointer's speed and direction, smoothed; with no new move events the velocity dies away on its own
        vel.x += (raw.x - vel.x) * Math.min(1, 0.3 * f);
        vel.y += (raw.y - vel.y) * Math.min(1, 0.3 * f);
        raw.x *= Math.pow(0.8, f);
        raw.y *= Math.pow(0.8, f);
        const sp = Math.hypot(vel.x, vel.y);
        if (sp > 60) {
          dir.x += (vel.x / sp - dir.x) * Math.min(1, 0.4 * f);
          dir.y += (vel.y / sp - dir.y) * Math.min(1, 0.4 * f);
          const n = Math.hypot(dir.x, dir.y) || 1;
          dir.x /= n;
          dir.y /= n;
        }
        const target = MAXBEND * Math.min(1, sp / 1800);
        bend += (target - bend) * Math.min(1, (target > bend ? 0.35 : 0.14) * f); // quick to bend, a touch slower to settle
        u.uBend.value = bend;
        u.uDir.value.set(dir.x, -dir.y); // scene space: y up
        const cr = cont.getBoundingClientRect();
        const kr = card.getBoundingClientRect();
        const w = Math.max(1, cr.width);
        const h = Math.max(1, cr.height);
        const M = Math.round(0.12 * Math.max(w, h)) + 20; // room around the card for the frame to move into
        const CW = Math.round(w + 2 * M);
        const CH = Math.round(h + 2 * M);
        Object.assign(canvas.style, { left: cr.left - kr.left - M + "px", top: cr.top - kr.top - M + "px", width: CW + "px", height: CH + "px" });
        if (CW !== cw || CH !== ch) {
          cw = CW;
          ch = CH;
          renderer.setSize(CW, CH, false);
          cam.aspect = CW / CH;
          cam.position.z = CH / 2 / Math.tan((FOV * Math.PI) / 360); // the card's plane maps 1:1 to screen pixels
          cam.updateProjectionMatrix();
        }
        u.uSize.value.set(w, h);
        const ir = imgs.find((i) => getComputedStyle(i).display !== "none").getBoundingClientRect();
        u.uRect.value.set(ir.left - cr.left, ir.top - cr.top, ir.width, ir.height);
        u.uRadius.value = parseFloat(getComputedStyle(cont).borderTopLeftRadius) || 6;
        renderer.render(scene, cam);
        setShown(true);
      });
    });
  }

  // Same fold as the prints (VERT), but the fold runs along the direction the pointer was travelling: the leading edge of the picture
  // opens out toward you, the trailing edge stays flat. uDir is a unit vector in screen space (y up).
  const TRAIL_VERT = `
    uniform vec2 uSize, uDir;
    uniform float uBend, uLens, uH;
    varying vec2 vUv;
    varying vec3 vNormalV;

    vec3 deform(vec3 p) {
      float half_ = 0.5 * (abs(uDir.x) * uSize.x + abs(uDir.y) * uSize.y);
      float t = dot(p.xy, uDir) / max(half_, 1.0); // -1 trailing edge ... 1 leading edge
      float wb = pow(clamp(0.5 + 0.5 * t, 0.0, 1.0), 2.0);
      float A = uBend;
      vec2 perp = vec2(-uDir.y, uDir.x);
      p.xy += perp * dot(p.xy, perp) * wb * A * 0.55;
      p.z += wb * A * uSize.x * 0.95;
      p.xy += uDir * wb * A * half_ * 0.24;
      return p;
    }

    void main() {
      vUv = uv;
      float e = 0.01;
      vec3 p0 = deform(position);
      vec3 px = deform(position + vec3(uSize.x * e, 0.0, 0.0));
      vec3 py = deform(position + vec3(0.0, uSize.y * e, 0.0));
      vNormalV = normalize(normalMatrix * normalize(cross(px - p0, py - p0)));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p0, 1.0);
    }
  `;

  // Closing section ("Currently at: Nespresso"). On a mouse screen (desktop width) the pointer leaves a trail of brand images over
  // the whole section: every time it has travelled far enough, the next image of the pool pops in under it and fades away while the
  // trail moves on. The images are drawn in WebGL with the same paper fold as the prints (a soft bend that relaxes as they land).
  // Phones and tablets have no hover, so there the single photo under the word does the job (CSS only).
  async function initClosing() {
    const section = document.querySelector("[data-close-a]");
    const trail = section && section.querySelector("[data-close-a-trail]");
    if (!section || !trail) return;
    if (!window.matchMedia("(hover: hover) and (min-width: 992px)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const imgs = Array.from(trail.querySelectorAll("img"));
    if (!imgs.length) return;
    imgs.forEach((im) => {
      im.loading = "eager";
      im.decoding = "async";
    });
    const STEP = 90; // px the pointer travels between two images
    const HOLD = 0.22; // seconds an image stays fully visible
    const SHRINK = 0.06; // each step back along the trail takes this much off the size
    const SHRINK_MIN = 0.72; // the oldest pictures never get smaller than this
    const DRIFT = 0; // px the picture travels on in the pointer's direction (was 26)
    const FADE = 0.14; // and how fast it is gone: a quick cut, not a visible fade
    const BEND = 0.5; // the fold when an image lands at a slow pace; it grows with the pointer speed (the prints in the pile go up to 1.25)
    let idx = 0;
    let last = null;
    // the section's box is measured on resize and scroll, not on every mouse move
    let box = { left: 0, top: 0, w: 1, h: 1 };
    const measure = () => {
      const r = trail.getBoundingClientRect();
      box = { left: r.left, top: r.top, w: Math.max(1, Math.round(r.width)), h: Math.max(1, Math.round(r.height)) };
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });

    let spawn = null;
    try {
      const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js");
      const loader = new THREE.TextureLoader();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      // two layers: even images are drawn on a canvas behind the title, odd ones on a canvas in front of it
      // (the title block sits at z-index 1 between them; the wrapper itself makes no stacking context)
      const mkLayer = (z) => {
        const canvas = document.createElement("canvas");
        Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: String(z) });
        trail.appendChild(canvas);
        const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "low-power" });
        renderer.setPixelRatio(dpr);
        renderer.setClearColor(0x000000, 0);
        const camera = new THREE.PerspectiveCamera(30, 1, 10, 8000);
        const layer = { canvas, renderer, scene: new THREE.Scene(), camera, dirty: false };
        layer.size = () => {
          renderer.setSize(box.w, box.h, false);
          camera.aspect = box.w / box.h;
          camera.position.z = box.h / 2 / Math.tan((camera.fov * Math.PI) / 360);
          camera.updateProjectionMatrix();
          layer.dirty = true;
        };
        layer.size();
        return layer;
      };
      const layers = [mkLayer(0), mkLayer(2)];
      window.addEventListener("resize", () => {
        measure();
        layers.forEach((l) => l.size());
      });
      const pick = (img, want) => {
        const set = (img.getAttribute("srcset") || "")
          .split(",")
          .map((p) => p.trim().split(/\s+/))
          .filter((p) => p[0] && /w$/.test(p[1] || ""))
          .map((p) => ({ url: p[0], w: parseInt(p[1], 10) }))
          .sort((x, y) => x.w - y.w);
        if (!set.length) return img.currentSrc || img.src;
        return (set.find((c) => c.w >= want) || set[set.length - 1]).url;
      };
      const items = imgs.map((el, i) => {
        const w = el.offsetWidth || 120;
        const h = el.offsetHeight || 150;
        const layer = layers[i % 2];
        const mat = new THREE.ShaderMaterial({
          vertexShader: TRAIL_VERT,
          fragmentShader: FRAG,
          side: THREE.DoubleSide,
          transparent: true,
          depthTest: false,
          uniforms: {
            uDir: { value: new THREE.Vector2(0, -1) },
            uTex: { value: null },
            uSize: { value: new THREE.Vector2(w, h) },
            uImg: { value: 1 },
            uOpacity: { value: 0 },
            uBend: { value: 0 },
            uLens: { value: 0 },
            uH: { value: 1 },
            uDisp: { value: 0 },
            uRadius: { value: cornerPx() },
            uPar: { value: new THREE.Vector2(1, 0) },
          },
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 12, 16), mat);
        mesh.visible = false;
        mesh.frustumCulled = false;
        layer.scene.add(mesh);
        const it = { mesh, mat, w, h, layer, on: false, tl: null, dir: { x: 0, y: -1 }, base: { x: 0, y: 0 }, sc: { s: 1 }, order: 0, st: { a: 0, bend: 0, drift: 0 } };
        const src = pick(el, w * 2 * dpr);
        if (src) {
          loadTexRetry(loader, src, (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.generateMipmaps = true;
            mat.uniforms.uTex.value = tex;
            mat.uniforms.uImg.value = tex.image.width / tex.image.height;
          });
        }
        return it;
      });
      let z = 0;
      let flip = 1;
      // only a layer that has something to show is drawn, and it is cleared once when its last image has gone
      const tick = () => {
        layers.forEach((l) => {
          const live = items.some((it) => it.layer === l && it.on);
          if (!live && !l.dirty) return;
          items.forEach((it) => {
            if (it.layer !== l || !it.on) return;
            const u = it.mat.uniforms;
            u.uOpacity.value = it.st.a;
            u.uBend.value = it.st.bend;
            u.uDisp.value = Math.min(0.6, Math.abs(it.st.bend) * 0.5);
            const k = (0.3 * it.st.bend) / 1.25; // tilts the leading edge toward you, around the axis across the travel direction
            it.mesh.rotation.x = -k * it.dir.y;
            it.mesh.rotation.y = -k * it.dir.x;
            // the picture keeps a little of the pointer's momentum and slides on in the same direction while it settles
            it.mesh.scale.setScalar(it.sc.s);
            it.mesh.position.set(it.base.x + it.dir.x * DRIFT * it.st.drift, it.base.y + it.dir.y * DRIFT * it.st.drift, 0);
          });
          l.renderer.render(l.scene, l.camera);
          l.dirty = live;
        });
      };
      gsap.ticker.add(tick);
      spawn = (x, y, dx, dy, amp) => {
        // the next picture of the pool whose texture has arrived (one that is still loading is skipped, not waited for)
        let it = null;
        for (let k = 0; k < items.length && !it; k++) {
          const c = items[idx];
          idx = (idx + 1) % items.length;
          if (c.mat.uniforms.uTex.value) it = c;
        }
        if (!it) return;
        if (it.tl) it.tl.kill();
        it.on = true;
        it.mesh.visible = true;
        it.mesh.renderOrder = ++z;
        it.order = z;
        gsap.killTweensOf(it.sc);
        it.sc.s = 1;
        // the trail tapers: the newest picture is full size, every older one still on screen steps down a little more
        items
          .filter((o) => o.on && o !== it)
          .sort((p, q) => q.order - p.order)
          .forEach((o, r) => gsap.to(o.sc, { s: Math.max(SHRINK_MIN, 1 - SHRINK * (r + 1)), duration: 0.35, ease: "power3.out", overwrite: true }));
        const px = Math.max(0, Math.min(box.w - it.w, x - it.w / 2));
        const py = Math.max(0, Math.min(box.h - it.h, y - it.h / 2));
        it.base.x = px + it.w / 2 - box.w / 2;
        it.base.y = -(py + it.h / 2 - box.h / 2);
        // direction of travel in scene space (screen y points down, scene y points up)
        it.dir.x = dx;
        it.dir.y = -dy;
        it.mat.uniforms.uDir.value.set(it.dir.x, it.dir.y);
        it.st.a = 0;
        it.st.bend = amp;
        it.st.drift = 0;
        it.tl = gsap
          .timeline({
            onComplete: () => {
              it.on = false;
              it.mesh.visible = false;
              it.layer.dirty = true; // one last draw to clear the canvas
            },
          })
          .to(it.st, { a: 1, duration: 0.05, ease: "none" }, 0)
          .to(it.st, { bend: 0, duration: 1.1, ease: "expo.out" }, 0)
          .to(it.st, { drift: 1, duration: 1.1, ease: "expo.out" }, 0)
          .to(it.st, { a: 0, duration: FADE, ease: "power1.in" }, HOLD);
      };
    } catch (e) {
      console.warn("home-v3 closing gl", e);
      // without WebGL: the same pop and fade with the plain images
      gsap.set(imgs, { autoAlpha: 0 });
      spawn = (x, y) => {
        const im = imgs[idx];
        idx = (idx + 1) % imgs.length;
        gsap.killTweensOf(im);
        const w = im.offsetWidth || 120;
        const h = im.offsetHeight || 150;
        gsap.set(im, { x: Math.max(0, Math.min(box.w - w, x - w / 2)), y: Math.max(0, Math.min(box.h - h, y - h / 2)), autoAlpha: 1 });
        gsap.to(im, { autoAlpha: 0, duration: FADE, delay: HOLD, ease: "power2.out" });
      };
    }

    const local = (e) => ({ x: e.clientX - box.left, y: e.clientY - box.top });
    let lastT = 0;
    section.addEventListener("mouseenter", (e) => {
      measure();
      last = local(e);
      lastT = performance.now();
    });
    section.addEventListener("mousemove", (e) => {
      const p = local(e);
      if (!last) last = p;
      const dist = Math.hypot(p.x - last.x, p.y - last.y);
      if (dist < STEP) return;
      const now = performance.now();
      const speed = dist / Math.max(0.016, (now - lastT) / 1000); // px per second since the previous picture
      const dx = (p.x - last.x) / dist;
      const dy = (p.y - last.y) / dist;
      last = p;
      lastT = now;
      // a slow drift gives a gentle fold, a quick flick a stronger one
      spawn(p.x, p.y, dx, dy, Math.min(0.85, BEND * (0.7 + speed / 2200)));
    });
    section.addEventListener("mouseleave", () => (last = null));
  }

  function start() {
    try { initHeroTitle(); } catch (e) { console.warn("home-v2 title", e); }
    try { initBioScene().catch((e) => console.warn("home-v2 bio", e)); } catch (e) { console.warn("home-v2 bio", e); }
    try { initProjectWidths(); } catch (e) { console.warn("home-v2 widths", e); }
    try { initProjectHover(); } catch (e) { console.warn("home-v2 hover", e); }
    initClosing().catch((e) => console.warn("home-v3 closing", e));
    try { initProjectsGL(); } catch (e) { console.warn("home-v3 projects gl", e); }
    ScrollTrigger.refresh();
  }

  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
})();
