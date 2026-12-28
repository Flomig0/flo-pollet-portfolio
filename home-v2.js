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


  // ---------- paper in WebGL ----------
  // Each print is a subdivided plane in a real perspective scene. The vertex shader rolls it around a
  // cylinder along its height (one soft bend, no ripple). The fragment shader samples the picture flat
  // and only nudges it by the surface slope for a liquid feel.
  // Layout (x, y, rotation, scale, fade) still comes from the GSAP-animated DOM cards, so scroll
  // timelines stay simple. bend / rx / ry live in a small state object per card.
  const VERT = `
    uniform vec2 uSize;
    uniform float uBend;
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
    const tick = (time) => {
      if (!visible) return;
      vel += (smearTarget - vel) * 0.12;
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
        m.position.set(cx, -cy, i * 2);
        m.rotation.set(st.rx, st.ry, (-get(el, "rotation") * Math.PI) / 180);
        m.scale.set(sc, sc * scY, 1);
        const dir = i % 2 ? 1 : -1;
        u.uOpacity.value = op;
        u.uBend.value = st.bend + dir * vel * 0.12;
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

  // ---------- 2 + 3. collage and showreel ----------
  // The collage follows a diagonal path: prints land one after another from top right to bottom left,
  // landscape and portrait mixed, and the showreel is the last one, bottom left.
  // x, y: centre as fractions of the viewport (from its middle) / rotation (deg) / scale / width, height (rem)
  const LAYOUT = [
    [0.28, -0.15, 4, 1.0, 17, 21], // 1. portrait, top right
    [0.2, -0.01, -3, 1.0, 20, 14], // 2. landscape
    [0.1, 0.07, 5, 1.0, 18, 12], //   3. landscape
    [0.0, 0.14, -11, 1.0, 17, 13], //  4. almost square, tilted
    [-0.11, 0.1, 2, 1.0, 14, 15], //   5. near square
    [-0.22, 0.19, -4, 1.0, 13, 16], // 6. portrait
    [-0.04, -0.06, 8, 1.0, 11, 14], // 7. small portrait filling the middle
  ];
  const REEL_SLOT = [-0.34, 0.24, -1, 1.0]; // the showreel is the last print, bottom left
  // "?collage=trail": prints land where the cursor is instead of on the path
  const TRAIL = /[?&]collage=trail/.test(location.search);
  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, moved: false };
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.moved = true;
    },
    { passive: true }
  );

  async function initBioScene() {
    const section = document.querySelector("[data-v2-bio]");
    if (!section) return;
    const stage = section.querySelector("[data-v2-pile]");
    const reel = section.querySelector("[data-v2-reel]");
    if (!stage) return;
    const cards = Array.from(stage.querySelectorAll("[data-v2-card]")).slice(0, LAYOUT.length);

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

    // statement lines: quick mask reveal, then a slow opposite drift as you scroll past
    const lines = Array.from(section.querySelectorAll("[data-v2-line]"));
    const fades = Array.from(section.querySelectorAll("[data-v2-fade], [data-v2-bio-text]"));
    if (lines.length && window.SplitText) {
      lines.forEach((el, n) => {
        SplitText.create(el, {
          type: "lines",
          mask: "lines",
          autoSplit: true,
          onSplit(self) {
            return gsap.from(self.lines, {
              yPercent: 115,
              duration: 1,
              ease: "expo.out",
              delay: n * 0.08,
              scrollTrigger: { trigger: el, start: "top 90%", once: true },
            });
          },
        });
        gsap.to(el, {
          x: () => (n % 2 ? 1 : -1) * window.innerWidth * 0.06,
          ease: "none",
          scrollTrigger: { trigger: section, start: "top bottom", end: "bottom top", scrub: 0.6 },
        });
      });
    }
    if (fades.length) {
      gsap.from(fades, {
        yPercent: 60,
        autoAlpha: 0,
        duration: 0.9,
        ease: "expo.out",
        stagger: 0.08,
        scrollTrigger: { trigger: lines[lines.length - 1] || section, start: "top 90%", once: true },
      });
    }

    // WebGL paper layer; the DOM cards stay as invisible layout drivers (and the fallback if WebGL fails)
    let gl = null;
    const states = cards.map(() => ({ bend: 0, rx: 0, ry: 0 }));
    // start WebGL (and download the pictures) only when the section is a couple of screens away
    const glReady = new Promise((resolve) => {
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
      const vw = () => window.innerWidth;
      const vh = () => window.innerHeight;
      const xk = mobile ? 1.9 : 1;
      const sk = mobile ? 0.72 : 1;
      cards.forEach((c, n) => {
        const L = LAYOUT[n];
        c.style.width = L[4] * 1.25 + "rem";
        c.style.height = L[5] * 1.25 + "rem";
      });

      gsap.set(cards, { xPercent: -50, yPercent: -50, autoAlpha: 1, force3D: true });
      if (reel) gsap.set(reel, { xPercent: -50, yPercent: -50, autoAlpha: 0, force3D: true });

      const skewSetters = cards.map((c) => gsap.quickTo(c, "skewY", { duration: 0.5, ease: "power3.out" }));
      const smear = (self) => {
        if (gl) {
          gl.setVelocity(gsap.utils.clamp(-1, 1, self.getVelocity() / -2400));
        } else {
          const v = gsap.utils.clamp(-12, 12, self.getVelocity() / -200);
          skewSetters.forEach((set) => set(v));
        }
      };

      // 1. the prints land while the stage is still scrolling up, so there is never an empty screen
      const entry = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: stage,
          start: "top 92%",
          end: "top top",
          scrub: 0.5,
          invalidateOnRefresh: true,
          onUpdate: smear,
        },
      });
      const per = 0.5;
      const stagger = 0.1;
      // where a print comes to rest: on the path, or (trail mode) under the cursor with a little scatter
      const tweens = [];
      const restX = (n, L) => () =>
        TRAIL ? pointer.x - vw() / 2 + (n % 2 ? 1 : -1) * 18 * (n % 3) : L[0] * vw() * xk;
      const restY = (n, L) => () =>
        TRAIL ? pointer.y - vh() / 2 + ((n % 3) - 1) * 14 : L[1] * vh();
      cards.forEach((card, n) => {
        const k = n;
        const L = LAYOUT[n];
        const lr = L[2];
        const ls = L[3];
        const rx = restX(n, L);
        const ry = restY(n, L);
        tweens.push(
          entry.fromTo(
            card,
            {
              x: () => rx() + vw() * 0.7,
              y: () => ry() + vh() * 0.3,
              rotation: lr + 26,
              scale: 0.7 * sk,
              scaleY: 1.4,
              zIndex: k + 1,
            },
            {
              x: rx,
              y: ry,
              rotation: lr,
              scale: ls * sk,
              scaleY: 1,
              ease: "expo.out",
              duration: per,
            },
            k * stagger
          )
        );
        // the sheet starts rolled up and tilted in depth, and settles into a gently bent, slightly tilted print
        const sgn = k % 2 ? 1 : -1;
        entry.fromTo(
          states[n],
          { bend: 0.85, rx: 0.5, ry: 0.55 },
          { bend: sgn * 0.07, rx: sgn * 0.05, ry: -sgn * 0.08, ease: "power2.out", duration: per * 2.4 },
          k * stagger
        );
      });

      // the showreel is one of the prints: same entrance, last to land, near the middle of the pile
      const cardW = () => (mobile ? 17 : 30) * 16;
      const cardH = () => (mobile ? 11 : 19.4) * 16;
      const startScale = () => (reel ? Math.min(1, cardH() / Math.max(1, reel.offsetHeight)) : 1);
      const crop = () => {
        const frac = Math.min(1, cardW() / Math.max(1, reel.offsetWidth * startScale()));
        return Math.max(0, ((1 - frac) / 2) * 100).toFixed(2);
      };
      // clip radius is in the reel's own (scaled-down) space, so divide to land on the site radius
      const cardClip = () => `inset(0% ${crop()}% 0% ${crop()}% round ${(cornerPx() / startScale()).toFixed(2)}px)`;
      if (reel) {
        const k = cards.length;
        const [rx0, ry0, rr, rs] = REEL_SLOT;
        const rrx = () => (TRAIL ? pointer.x - vw() / 2 : rx0 * vw() * xk);
        const rry = () => (TRAIL ? pointer.y - vh() / 2 : ry0 * vh());
        tweens.push(
          entry.fromTo(
            reel,
            {
              x: () => rrx() + vw() * 0.7,
              y: () => rry() + vh() * 0.3,
              rotation: rr + 26,
              scale: () => startScale() * 0.7 * sk,
              scaleY: 1.4,
              autoAlpha: 0,
              clipPath: cardClip,
              zIndex: k + 1,
            },
            {
              x: rrx,
              y: rry,
              rotation: rr,
              scale: () => startScale() * rs * sk,
              scaleY: 1,
              autoAlpha: 1,
              clipPath: cardClip,
              ease: "expo.out",
              duration: per,
            },
            k * stagger
          )
        );
      }
      if (TRAIL) {
        // until a print starts to land, keep re-reading the cursor so it lands where the mouse is now
        gsap.ticker.add(() => {
          if (!pointer.moved) return;
          pointer.moved = false;
          tweens.forEach((tw) => {
            if (tw.progress() === 0) tw.invalidate();
          });
        });
      }

      // 2. pinned: a short hold, the prints lift away, the showreel opens up from the same spot
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: stage,
          start: "top top",
          end: () => "+=" + Math.round(vh() * (mobile ? 1.6 : 1.9)),
          pin: true,
          scrub: 0.5,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: smear,
        },
      });
      const exitAt = 0.5;
      tl.to({}, { duration: exitAt });
      tl.to(cards, { yPercent: "-=80", autoAlpha: 0, ease: "power3.in", duration: 0.4, stagger: 0.03 }, exitAt);
      states.forEach((st, n) => {
        tl.to(st, { bend: -0.4, rx: -0.4, ease: "power2.in", duration: 0.4 }, exitAt + n * 0.03);
      });

      if (reel) {
        // the reel stays put while the other prints lift away, then opens up from where it sits
        const [rx0, ry0, rr, rs] = REEL_SLOT;
        const toFull = {
          x: 0,
          y: 0,
          scale: 1,
          rotation: 0,
          scaleY: 1,
          clipPath: `inset(0% 0% 0% 0% round ${cornerPx()}px)`,
          ease: "expo.inOut",
          duration: 0.9,
        };
        if (TRAIL) {
          tl.to(reel, toFull, exitAt + 0.1);
        } else {
          tl.fromTo(
            reel,
            {
              x: () => rx0 * vw() * xk,
              y: () => ry0 * vh(),
              scale: () => startScale() * rs * sk,
              rotation: rr,
              scaleY: 1,
              clipPath: cardClip,
            },
            toFull,
            exitAt + 0.1
          );
        }
      }
      tl.to({}, { duration: 0.35 });

      return () => {
        gsap.set(cards, { clearProps: "all" });
        if (reel) gsap.set(reel, { clearProps: "all" });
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
