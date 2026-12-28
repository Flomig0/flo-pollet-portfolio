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
  // cylinder (bend), peels it along its height (curl) and ripples it (wave). The fragment shader lights
  // it from the surface normal, so a bent sheet reads as paper and not as a skewed rectangle.
  // Layout (x, y, rotation, scale, fade) still comes from the GSAP-animated DOM cards, so scroll
  // timelines stay simple. bend / rx / ry / wave live in a small state object per card.
  const VERT = `
    uniform vec2 uSize;
    uniform float uBend, uCurl, uWave, uTime;
    varying vec2 vUv;
    varying vec3 vNormalV;
    varying vec3 vPosV;

    vec3 deform(vec3 p, vec2 uvv) {
      float A = uBend * 2.4;
      if (abs(A) > 0.001) {
        float th = (p.x / uSize.x) * A;
        float R = uSize.x / A;
        p.x = R * sin(th);
        p.z += R * (1.0 - cos(th));
      }
      float C = uCurl * 2.2;
      if (abs(C) > 0.001) {
        float th = (p.y / uSize.y) * C;
        float R = uSize.y / C;
        p.y = R * sin(th);
        p.z += R * (1.0 - cos(th));
      }
      p.z += sin(uvv.y * 7.5 + uTime * 2.6 + uvv.x * 3.2) * uWave * uSize.x * 0.05 * (0.35 + uvv.y);
      return p;
    }

    void main() {
      vUv = uv;
      float e = 0.01;
      vec3 p0 = deform(position, uv);
      vec3 px = deform(position + vec3(uSize.x * e, 0.0, 0.0), uv + vec2(e, 0.0));
      vec3 py = deform(position + vec3(0.0, uSize.y * e, 0.0), uv + vec2(0.0, e));
      vec3 n = normalize(cross(px - p0, py - p0));
      vNormalV = normalize(normalMatrix * n);
      vec4 mv = modelViewMatrix * vec4(p0, 1.0);
      vPosV = mv.xyz;
      gl_Position = projectionMatrix * mv;
    }
  `;
  const FRAG = `
    uniform sampler2D uTex;
    uniform vec2 uSize;
    uniform float uImg, uOpacity, uShade, uDisp;
    varying vec2 vUv;
    varying vec3 vNormalV;
    varying vec3 vPosV;

    vec2 cover(vec2 uv) {
      float ca = uSize.x / uSize.y;
      if (uImg > ca) uv.x = (uv.x - 0.5) * (ca / uImg) + 0.5;
      else uv.y = (uv.y - 0.5) * (uImg / ca) + 0.5;
      return uv;
    }

    void main() {
      vec3 n = normalize(vNormalV);
      bool front = gl_FrontFacing;
      if (!front) n = -n;
      vec2 uv = cover(vUv);
      // liquid look: the picture is refracted by the surface slope, split slightly per colour channel
      vec2 off = n.xy * uDisp * 0.06;
      vec3 col;
      col.r = texture2D(uTex, uv + off * 1.0).r;
      col.g = texture2D(uTex, uv + off * 1.35).g;
      col.b = texture2D(uTex, uv + off * 1.7).b;
      if (!front) col = mix(vec3(0.94), col, 0.08);

      vec3 L = normalize(vec3(-0.35, 0.55, 0.85));
      vec3 V = normalize(-vPosV);
      float diff = dot(n, L);
      float lit = mix(1.0, 0.8 + 0.3 * diff, uShade);
      float spec = pow(max(dot(reflect(-L, n), V), 0.0), 18.0) * 0.16 * uShade;
      col = col * lit + spec;
      gl_FragColor = vec4(col, uOpacity);
      #include <colorspace_fragment>
    }
  `;

  async function createPaperGL(stage, cards) {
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

    const states = cards.map(() => ({ bend: 0, rx: 0, ry: 0, wave: 0 }));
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
          uCurl: { value: 0 },
          uWave: { value: 0 },
          uTime: { value: 0 },
          uShade: { value: 0 },
          uDisp: { value: 0 },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = i;
      scene.add(mesh);
      const img = el.querySelector("img");
      const src = img && (img.currentSrc || img.src);
      if (src) {
        loader.load(src, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
          mat.uniforms.uTex.value = tex;
          mat.uniforms.uImg.value = tex.image.width / tex.image.height;
        });
      }
      return { el, mesh, mat, geo };
    });

    function resize() {
      W = stage.clientWidth;
      H = stage.clientHeight;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.position.z = H / 2 / Math.tan((camera.fov * Math.PI) / 360);
      camera.updateProjectionMatrix();
      const first = cards[0];
      cw = first.offsetWidth || 272;
      ch = first.offsetHeight || 352;
      items.forEach((it) => {
        it.mesh.geometry.dispose();
        it.mesh.geometry = new THREE.PlaneGeometry(cw, ch, 30, 40);
        it.mat.uniforms.uSize.value.set(cw, ch);
      });
    }

    const get = gsap.getProperty;
    const tick = (time) => {
      if (!visible) return;
      const t = performance.now() / 1000;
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
        const cx = get(el, "x") + ((get(el, "xPercent") + 50) / 100) * cw;
        const cy = get(el, "y") + ((get(el, "yPercent") + 50) / 100) * ch;
        const st = states[i];
        m.position.set(cx, -cy, i * 2);
        m.rotation.set(st.rx, st.ry, (-get(el, "rotation") * Math.PI) / 180);
        m.scale.set(sc, sc * scY, 1);
        const dir = i % 2 ? 1 : -1;
        u.uOpacity.value = op;
        u.uBend.value = st.bend + dir * vel * 0.35;
        u.uCurl.value = vel * 0.55 * dir;
        u.uWave.value = st.wave + Math.abs(vel) * 0.8;
        u.uTime.value = t;
        const flex = Math.min(1, Math.abs(st.bend) * 1.6 + Math.abs(vel) * 1.4 + st.wave * 0.6);
        u.uShade.value = 0.25 + 0.75 * flex;
        u.uDisp.value = flex;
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
      states,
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
  // layout of the 8 prints as fractions of the viewport: x, y, rotation, size
  const LAYOUT = [
    [-0.3, -0.2, -9, 1.05],
    [0.29, -0.22, 7, 0.95],
    [-0.06, 0.02, -3, 1.3],
    [0.34, 0.2, 11, 0.95],
    [-0.35, 0.24, 6, 1.0],
    [0.08, -0.3, -6, 0.8],
    [0.15, 0.28, -8, 1.05],
    [-0.2, -0.04, 4, 0.9],
  ];
  const ORDER = [2, 0, 1, 3, 4, 5, 6, 7]; // which print lands first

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
    try {
      gl = await createPaperGL(stage, cards);
      stage.classList.add("v2-gl");
    } catch (e) {
      console.warn("home-v2: WebGL paper unavailable, using flat cards", e);
    }
    const states = gl ? gl.states : cards.map(() => ({ bend: 0, rx: 0, ry: 0, wave: 0 }));

    const mm = gsap.matchMedia();
    mm.add({ desktop: "(min-width: 768px)", mobile: "(max-width: 767px)" }, (ctx) => {
      const mobile = ctx.conditions.mobile;
      const vw = () => window.innerWidth;
      const vh = () => window.innerHeight;
      const xk = mobile ? 1.9 : 1;
      const sk = mobile ? 0.72 : 1;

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
      cards.forEach((card, n) => {
        const slot = ORDER.indexOf(n);
        const k = slot < 0 ? n : slot;
        const [lx, ly, lr, ls] = LAYOUT[k];
        const dir = lx < 0 ? -1 : 1;
        entry.fromTo(
          card,
          {
            x: () => lx * vw() * xk * 1.6,
            y: () => vh() * 0.9,
            rotation: dir * 34,
            scale: 0.7 * sk,
            scaleY: 1.4,
            zIndex: k + 1,
          },
          {
            x: () => lx * vw() * xk,
            y: () => ly * vh(),
            rotation: lr,
            scale: ls * sk,
            scaleY: 1,
            ease: "expo.out",
            duration: per,
          },
          k * stagger
        );
        // the sheet starts rolled up and tilted in depth, and settles into a gently bent, slightly tilted print
        const sgn = k % 2 ? 1 : -1;
        entry.fromTo(
          states[n],
          { bend: dir * 1.4, rx: 1.0, ry: dir * 1.2, wave: 1.2 },
          { bend: sgn * 0.12, rx: sgn * 0.08, ry: -sgn * 0.14, wave: 0, ease: "power2.out", duration: per * 2.6 },
          k * stagger
        );
      });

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
        tl.to(st, { bend: (n % 2 ? -1 : 1) * 0.9, rx: -0.7, wave: 0.6, ease: "power2.in", duration: 0.4 }, exitAt + n * 0.03);
      });

      if (reel) {
        const cardW = () => (mobile ? 12 : 17) * 16;
        const cardH = () => (mobile ? 15 : 22) * 16;
        const startScale = () => Math.min(1, cardH() / Math.max(1, reel.offsetHeight));
        const crop = () => {
          const frac = Math.min(1, cardW() / Math.max(1, reel.offsetWidth * startScale()));
          return Math.max(0, ((1 - frac) / 2) * 100).toFixed(2);
        };
        tl.fromTo(reel, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.12 }, exitAt + 0.15);
        tl.fromTo(
          reel,
          {
            scale: startScale,
            rotation: -6,
            y: () => vh() * 0.2,
            clipPath: () => `inset(0% ${crop()}% 0% ${crop()}% round 2px)`,
          },
          {
            scale: 1,
            rotation: 0,
            y: 0,
            clipPath: "inset(0% 0% 0% 0% round 12px)",
            ease: "expo.inOut",
            duration: 0.9,
          },
          exitAt + 0.15
        );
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
