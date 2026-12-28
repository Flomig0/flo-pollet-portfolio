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
  try { introSeen = sessionStorage.getItem("v2-intro-seen") === "1"; } catch (e) {}

  // a stable pseudo random number per card, so the pile looks the same every time
  const rnd = (i, k) => {
    const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // ---------- 1. hero title ----------
  function initHeroTitle() {
    const title = document.querySelector("[data-v2-title]");
    if (!title) return;
    const carousel = document.querySelector("[data-glass-intro]");

    if (reduced || introSeen || !window.SplitText) {
      title.style.visibility = "visible";
      return;
    }

    const colors = ["#CDCDCD", "#F3F3F3"];
    const original = getComputedStyle(title).color;
    const split = SplitText.create(title, {
      type: "lines,chars",
      mask: "chars",
      charsClass: "title-char",
      linesClass: "title-line",
    });
    // staircase: the second line steps in from the left
    if (window.innerWidth >= 768 && split.lines[1]) split.lines[1].style.paddingLeft = "11vw";
    gsap.set(split.chars, { yPercent: 110, autoAlpha: 0 });
    title.style.visibility = "visible";

    let played = false;
    const play = () => {
      if (played) return;
      played = true;
      gsap.to(split.chars, { yPercent: 0, autoAlpha: 1, duration: 0.55, ease: "expo.out", stagger: 0.03 });
      gsap.fromTo(
        split.chars,
        { color: (i) => colors[i % colors.length] },
        { color: original, duration: 0.3, ease: "power4.in", stagger: 0.04 }
      );
    };

    if (carousel) {
      carousel.addEventListener("glassintro", (e) => {
        if (e.detail && e.detail.beat >= 3) play();
      });
      setTimeout(play, 7500); // safety net if the carousel never starts
    } else {
      play();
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

    // one axis only: the sheet flexes along its height, like a print held by its top edge
    vec3 deform(vec3 p) {
      float A = uBend * 2.2;
      if (abs(A) > 0.001) {
        float th = (p.y / uSize.y) * A;
        float R = uSize.y / A;
        p.y = R * sin(th);
        p.z += R * (1.0 - cos(th));
      }
      // lens: the lower the print sits on screen, the more it turns away, like the carousel does at its edges
      float wy = (modelMatrix * vec4(p, 1.0)).y;
      float yb = clamp(-wy / (uH * 0.5), 0.0, 1.3);
      float k = smoothstep(0.2, 1.0, yb);
      p.z -= k * k * uLens * uH * 0.3;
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
      vec3 col = texture2D(uTex, cover(vUv) + n.xy * uDisp * 0.035).rgb;
      if (!gl_FrontFacing) col = mix(vec3(0.95), col, 0.15);
      // rounded corners, same radius as the rest of the site (in screen px of the flat sheet)
      vec2 hsz = uSize * 0.5;
      vec2 q = abs((vUv - 0.5) * uSize) - (hsz - uRadius);
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
      float mask = 1.0 - smoothstep(-0.75, 0.75, d);
      gl_FragColor = vec4(col, uOpacity * mask);
      #include <colorspace_fragment>
    }
  `;

  async function createPaperGL(stage, cards, states) {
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
          uLens: { value: 0.9 },
          uH: { value: 1 },
          uDisp: { value: 0 },
          uRadius: { value: cornerPx() },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = i;
      scene.add(mesh);
      const img = el.querySelector("img");
      const src = img && pickSrc(img, cw0 * 1.6 * (window.devicePixelRatio > 1 ? 1.6 : 1));
      if (src) {
        loader.load(src, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          mat.uniforms.uTex.value = tex;
          mat.uniforms.uImg.value = tex.image.width / tex.image.height;
        });
      }
      return { el, mesh, mat, geo, cw: 272, ch: 352 };
    });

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
        u.uOpacity.value = op;
        // each print follows the scroll speed with its own lag, so a fast scroll ripples through the pile
        it.v = (it.v || 0) + (vel - (it.v || 0)) * (0.1 - (i % 6) * 0.01);
        const a = AMP[i % AMP.length];
        u.uBend.value = st.bend + a * it.v * 0.75;
        m.rotation.x += a * it.v * 0.12;
        u.uH.value = H;
        u.uDisp.value = Math.min(1, Math.abs(u.uBend.value) * 2.2);
      });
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
  const N_PRINTS = 11;
  // per print: [bend, tilt forward, tilt sideways]; the sign flips from print to print so no two neighbours curl the same way
  const BENDS = [
    [0.95, 0.2, 0.3], [-0.85, -0.2, -0.3], [1.0, 0.25, -0.3], [-0.9, 0.2, 0.3], [0.85, -0.2, 0.3], [-1.0, 0.25, -0.3],
    [0.9, 0.2, 0.3], [-0.85, -0.2, 0.3], [1.0, 0.25, -0.3], [-0.9, 0.2, -0.3], [0.95, -0.2, 0.3],
  ];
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
    const textWrap = textEl ? textEl.parentElement : null;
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

    // WebGL paper layer; the DOM cards stay as invisible layout drivers (and the fallback if WebGL fails)
    let gl = null;
    const states = cards.map(() => ({ bend: 0, rx: 0, ry: 0 }));
    // start WebGL (and download the pictures) only when the section is a couple of screens away
    new Promise((resolve) => {
      const kick = async () => {
        try {
          gl = await createPaperGL(stage, cards, states);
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

      function teardown() {
        if (pin) pin.kill(true);
        pin = null;
        if (tickFn) gsap.ticker.remove(tickFn);
        tickFn = null;
        states.forEach((st) => ((st.bend = 0), (st.rx = 0), (st.ry = 0)));
        if (textWrap) gsap.set(textWrap, { clearProps: "transform" });
        holder.style.marginTop = "0px";
      }

      function build() {
        teardown();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        lastW = vw;
        lastH = vh;
        stage.style.height = vh + "px";

        // --- where the pile sits (px, in this window)
        const w = mobile ? Math.min(vw * 0.74, 300) : Math.min(vw * 0.25, 380);
        const peek = vh * (mobile ? 0.05 : 0.055); // how much of each older print shows above the next
        // heights: mostly 4:5; a bottom print is never shorter than the one under it, so nothing pokes out below
        const ratio = [1.0, 1.1, 1.25, 1.25, 1.25, 1.25, 1.25, 1.25, 1.25, 1.25, 1.25];
        const hs = [];
        ratio.slice(0, N_PRINTS).forEach((r, k) => hs.push(Math.max(w * r, k ? hs[k - 1] - peek : 0)));
        // every print arrives at the bottom edge (bleeding off it, so there is never a gap) and each newer one pushes the older ones up by 'peek'
        const base = hs.map((h) => vh - h * 0.85);
        cards.forEach((card, k) => {
          card.style.width = Math.round(w) + "px";
          card.style.height = Math.round(hs[k]) + "px";
        });
        gsap.set(cards, { xPercent: -50, yPercent: -50, x: 0, autoAlpha: 0, force3D: true });

        // reel: a landscape print that bleeds off the bottom as well, then opens up to the full frame
        let reelInfo = null;
        if (reel) {
          const rw = mobile ? Math.min(vw * 0.84, 340) : Math.min(vw * 0.34, 500);
          const rh = rw * 0.625;
          const ss = Math.min(1, rh / Math.max(1, reel.offsetHeight));
          const frac = Math.min(1, rw / Math.max(1, reel.offsetWidth * ss));
          const crop = ((1 - frac) / 2) * 100;
          const topR = vh - rh * 0.85;
          reelInfo = { rh, ss, crop, yRest: topR + rh / 2 - vh / 2 };
          reel.style.top = "50%";
          gsap.set(reel, { xPercent: -50, yPercent: -50, autoAlpha: 0, force3D: true, zIndex: 20 });
        }
        const reelRoot = reel && reel.querySelector("[data-showreel]");
        const reelBtn = reelRoot && reelRoot.querySelector("[data-showreel-toggle]");
        if (reelBtn) gsap.set(reelBtn, { autoAlpha: 0 });
        if (reelRoot) reelRoot.dataset.gate = "closed";
        let showing = false;

        // --- when each thing happens, as a share of the pinned scroll
        const D = vh * 2.2;
        const win = [];
        cards.forEach((_, k) => win.push(k === 0 ? [0, 0.17] : [0.13 + (k - 1) * 0.046, 0.29 + (k - 1) * 0.046]));
        const RA = [0.64, 0.84]; // the reel arrives
        const XA = 0.84; // then opens up to the full frame

        // --- one function draws every frame from the scroll progress p (0..1)
        apply = (p) => {
          const es = cards.map((_, k) => outCubic(clamp01((p - win[k][0]) / (win[k][1] - win[k][0]))));
          const reelT = clamp01((p - RA[0]) / (RA[1] - RA[0]));
          const reelE = outCubic(reelT);
          // how far each print has been pushed up by the newer ones
          let push = peek * reelE;
          const off = new Array(cards.length);
          for (let k = cards.length - 1; k >= 0; k--) {
            off[k] = push;
            push += peek * es[k];
          }
          cards.forEach((card, k) => {
            const t = clamp01((p - win[k][0]) / (win[k][1] - win[k][0]));
            const e = es[k];
            const yRest = base[k] - off[k] + hs[k] / 2 - vh / 2;
            const yFrom = vh + 30 + hs[k] / 2 - vh / 2;
            gsap.set(card, { y: lerp(yFrom, yRest, e), autoAlpha: t > 0 ? 1 : 0, zIndex: k + 1 });
            const [bd, brx, bry] = BENDS[k % BENDS.length];
            states[k].bend = bd * (1 - e);
            states[k].rx = brx * (1 - e);
            states[k].ry = bry * (1 - e);
          });
          if (reel && reelInfo) {
            const t = reelT;
            const e = reelE;
            const x2 = inOut(clamp01((p - XA) / (1 - XA)));
            const yFrom = vh + 30 + reelInfo.rh / 2 - vh / 2;
            const y = lerp(lerp(yFrom, reelInfo.yRest, e), 0, x2);
            const sc = lerp(reelInfo.ss, 1, x2);
            const c = lerp(reelInfo.crop, 0, x2).toFixed(2);
            const rad = (cornerPx() / sc).toFixed(2);
            gsap.set(reel, { y, scale: sc, autoAlpha: t > 0 ? 1 : 0, clipPath: `inset(0% ${c}% 0% ${c}% round ${rad}px)` });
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
          // parallax: the bio text travels slower than the page, so the pile covers more of it as it grows
          if (textWrap) gsap.set(textWrap, { y: p * D * 0.7 });
        };

        // --- put the stage so the pin starts when the bio text is about 60% down the screen
        if (textWrap) gsap.set(textWrap, { y: 0 });
        holder.style.marginTop = "0px";
        const stageTop = stage.getBoundingClientRect().top + window.scrollY;
        const textTop = textEl ? textEl.getBoundingClientRect().top + window.scrollY : stageTop;
        holder.style.marginTop = Math.round(textTop - 0.6 * vh - stageTop) + "px";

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
          if (Math.abs(target - cur) < 0.0002) {
            if (cur !== target) {
              cur = target;
              apply(cur);
            }
            return;
          }
          cur += (target - cur) * 0.16;
          apply(cur);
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

      return () => {
        window.removeEventListener("resize", onResize);
        window.removeEventListener("load", build);
        if (textRO) textRO.disconnect();
        teardown();
        gsap.set(cards, { clearProps: "all" });
        if (reel) gsap.set(reel, { clearProps: "all" });
        stage.style.height = "";
      };
    });
  }

  function start() {
    try { initHeroTitle(); } catch (e) { console.warn("home-v2 title", e); }
    try { initBioScene().catch((e) => console.warn("home-v2 bio", e)); } catch (e) { console.warn("home-v2 bio", e); }
    ScrollTrigger.refresh();
  }

  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
})();
