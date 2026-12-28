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


  // feel: the new one (prints flat at rest, bending with scroll speed, timed entrance). Add ?feel=old to see the previous scrubbed version.
  const FEEL_OLD = /[?&]feel=old/.test(location.search);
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
      if (!FEEL_OLD) {
        // scroll speed measured every frame, so the bend relaxes by itself when you stop
        const now = performance.now();
        const dt = Math.max(0.001, (now - lastT) / 1000);
        const y = window.scrollY;
        const raw = gsap.utils.clamp(-1, 1, (y - lastY) / dt / -2400);
        lastY = y;
        lastT = now;
        vel += (raw - vel) * 0.16;
      } else {
        vel += (smearTarget - vel) * 0.12;
      }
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
        if (FEEL_OLD) {
          u.uBend.value = st.bend + dir * vel * 0.12;
        } else {
          // each print follows the scroll speed with its own lag, so a fast scroll ripples through the pile
          it.v = (it.v || 0) + (vel - (it.v || 0)) * (0.1 - (i % 6) * 0.01);
          const a = AMP[i % AMP.length];
          u.uBend.value = st.bend + a * it.v * 0.75;
          m.rotation.x += a * it.v * 0.12;
        }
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
  // The collage is laid out from the Figma frames (px at the frame's width), so it scales with the viewport.
  // Each print: [centre x, centre y, width, height, rotation in deg], y measured in the frame.
  // The order of the prints is the order of the images in the Webflow stage (bottom of this list = lands last);
  // they land by their vertical position, top to bottom.
  const DESK = {
    W: 2042, // frame width
    textBottom: 490, // where the bio text ends in the frame
    // the prints follow a curve: down the right side, then sweeping left along the bottom (cubic bezier, frame px)
    path: [[1607, 423], [1780, 860], [1250, 1190], [290, 1130]],
    ts: [0, 0.09, 0.18, 0.27, 0.36, 0.45, 0.54, 0.63, 0.72, 0.81, 0.9],
    // width, height, rotation of each print (the reel is the end of the curve)
    items: [
      [340, 425, 7], //  1 portrait 4:5
      [300, 300, -6], // 2 square
      [330, 248, 6.5], // 3 landscape 4:3
      [250, 312, -3], // 4 portrait 4:5
      [340, 227, -13], // 5 landscape 3:2
      [260, 325, 7], //  6 portrait 4:5
      [300, 225, -5], // 7 landscape 4:3
      [240, 300, 5], //  8 portrait 4:5
      [320, 213, -8], // 9 landscape 3:2
      [250, 312, 4], // 10 portrait 4:5
      [280, 280, -6], // 11 square
    ],
    reel: [535, 334, 0], // landscape 16:10, no rotation
  };
  const MOB = {
    W: 400,
    textBottom: 270,
    shift: 70, // start lower so the text stays readable
    size: 1,
    items: [
      [120, 300, 170, 170, 4.5],
      [245, 370, 140, 175, -6],
      [300, 470, 160, 120, 4],
      [110, 520, 130, 163, -2],
      [210, 600, 150, 100, -10],
      [300, 690, 130, 163, 6],
      [100, 730, 150, 113, -5],
      [215, 800, 125, 156, 7],
      [305, 880, 140, 93, -6],
      [110, 925, 130, 130, 4],
      [235, 990, 140, 175, -4],
    ],
    reel: [130, 1120, 240, 150, 0],
  };
  // how each print rolls up when it arrives: [bend, tilt forward, tilt sideways, extra rotation in deg]; varied per print
  const BENDS = [
    [0.8, 0.25, 0.4, 9],
    [-0.65, -0.2, -0.35, -8],
    [0.7, 0.3, -0.4, 7],
    [-0.8, 0.2, 0.45, -9],
    [0.6, -0.25, 0.35, 8],
    [-0.7, 0.3, -0.4, -7],
    [0.75, -0.2, 0.4, 8],
    [-0.6, 0.25, -0.35, -9],
    [0.8, 0.2, 0.4, 7],
    [-0.75, -0.3, 0.35, -8],
    [0.65, 0.3, -0.4, 9],
  ];
  const bezier = (p, t) => {
    const u = 1 - t;
    return [0, 1].map((i) => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]);
  };
  // resolve a layout into [cx, cy, w, h, rot] per print plus the reel
  function resolve(P) {
    if (P.path) {
      return {
        items: P.items.map((it, n) => [...bezier(P.path, P.ts[n]), it[0], it[1], it[2]]),
        reel: [...P.path[3], ...P.reel],
      };
    }
    const k = P.size || 1;
    const sh = P.shift || 0;
    const fix = (a) => [a[0], a[1] + sh, a[2] * k, a[3] * k, a[4]];
    return { items: P.items.map(fix), reel: fix(P.reel) };
  }

  async function initBioScene() {
    const section = document.querySelector("[data-v2-bio]");
    if (!section) return;
    const stage = section.querySelector("[data-v2-pile]");
    const reel = section.querySelector("[data-v2-reel]");
    if (!stage) return;
    const allCards = Array.from(stage.querySelectorAll("[data-v2-card]"));
    const cards = allCards.slice(0, DESK.items.length);
    allCards.slice(DESK.items.length).forEach((c) => (c.style.display = "none"));
    const textEl = document.querySelector(".home-bio .h2-home-bio, .home-bio-wrap h2");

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

    const smear = (self) => {
      if (gl) gl.setVelocity(gsap.utils.clamp(-1, 1, self.getVelocity() / -2400));
    };

    const mm = gsap.matchMedia();
    mm.add({ desktop: "(min-width: 768px)", mobile: "(max-width: 767px)" }, (ctx) => {
      const mobile = ctx.conditions.mobile;
      const P0 = mobile ? MOB : DESK;
      const P = Object.assign({ W: P0.W, textBottom: P0.textBottom }, resolve(P0));
      let built = [];
      let lastW = 0;
      let lastH = 0;

      const absTop = () => stage.getBoundingClientRect().top + window.scrollY;

      function teardown() {
        built.forEach((t) => {
          if (t.scrollTrigger) t.scrollTrigger.kill();
          t.kill();
        });
        built = [];
        states.forEach((st) => ((st.bend = 0), (st.rx = 0), (st.ry = 0)));
      }

      function build() {
        teardown();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        lastW = vw;
        lastH = vh;
        const f = mobile ? Math.min(vw / P.W, 1.25) : vw / P.W; // frame px -> screen px

        // 1. the stage reaches up behind the bio text so the prints overlap it, as in the design
        const all = P.items.concat([P.reel]);
        const minT = Math.min(...all.map((a) => a[1] - a[3] / 2));
        const maxB = Math.max(...all.map((a) => a[1] + a[3] / 2));
        // on a short or narrow window the prints would sit too close together to be seen one by one,
        // so the vertical gaps between them open up until the collage is about a screen tall
        const ky = FEEL_OLD ? Math.min(1.25, Math.max(1, vh / ((maxB - minT) * f))) : mobile ? 1.15 : Math.max(1.2, Math.min(1.4, vh / ((maxB - minT) * f)));
        const Yr = (cy) => (cy - P.textBottom) * ky * f; // centre of a print, relative to the end of the bio text
        const yTop = Math.min(...all.map((a) => Yr(a[1]) - (a[3] * f) / 2)) - 40; // stage top, same reference
        const Y = (cy) => Yr(cy) - yTop; // centre of a print, inside the stage

        stage.style.marginTop = "0px";
        const textBottom = textEl ? textEl.getBoundingClientRect().bottom + window.scrollY : absTop();
        stage.style.marginTop = Math.round(textBottom + yTop - absTop()) + "px";

        // 2. when each print lands (in scroll px from the stage top): one after another, never together
        const win = 0.4 * vh;
        const gap = (FEEL_OLD ? 0.1 : 0.05) * vh;
        const order = P.items.map((_, i) => i); // they land in the order of the images in Webflow
        const plan = new Array(P.items.length);
        let prevS = -Infinity;
        order.forEach((idx, rank) => {
          const S = Math.max(Y(P.items[idx][1]) - 1.0 * vh, prevS + gap);
          plan[idx] = { S, E: S + win, rank };
          prevS = S;
        });
        const yr = Y(P.reel[1]);
        const rS = Math.max(yr - 1.0 * vh, prevS + (FEEL_OLD ? gap : 0.35 * vh)); // the reel lands once the last print has played
        const rE = rS + win;
        const X0 = Math.max(rE, yr - 0.5 * vh) + 0.1 * vh; // the reel opens up after a beat
        const X1 = X0 + 0.8 * vh;
        const Yn = X1 + 0.5 * vh; // where the full showreel frame sits
        const reelH = reel ? reel.offsetHeight : 0;
        const H = Math.round(Yn + reelH / 2 + 0.1 * vh);
        stage.style.height = H + "px";

        // 3. size and place the prints (offsets from the stage centre, which is what the paper layer reads)
        cards.forEach((card, n) => {
          const [cx, cy, w, h] = P.items[n];
          card.style.width = Math.round(w * f) + "px";
          card.style.height = Math.round(h * f) + "px";
        });
        gsap.set(cards, { xPercent: -50, yPercent: -50, autoAlpha: 0, force3D: true });
        let lastFire = -1e9;
        const track = (self) => smear(self);
        built.push(
          ScrollTrigger.create({ trigger: stage, start: "top bottom", end: "bottom top", onUpdate: track })
        );

        cards.forEach((card, n) => {
          const [cx, cy, , , rot] = P.items[n];
          const rx = (cx - P.W / 2) * f;
          const ry = Y(cy) - H / 2;
          const { S, E, rank } = plan[n];
          const dir = rot < 0 ? -1 : 1;
          const sgn = rank % 2 ? 1 : -1;
          gsap.set(card, { zIndex: rank + 1 });
          const [bd, brx, bry, brot] = BENDS[n % BENDS.length];
          if (!FEEL_OLD) {
            // timed entrance: set off by scroll, then it plays by itself (no travel; a quick fade and one roll that settles)
            gsap.set(card, { x: rx, y: ry, rotation: rot, scale: 1 });
            const tl = gsap.timeline({ paused: true });
            tl.fromTo(card, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22, ease: "power1.out" }, 0);
            tl.fromTo(card, { scale: 0.97, rotation: rot + brot * 0.45 }, { scale: 1, rotation: rot, duration: 0.95, ease: "expo.out" }, 0);
            tl.fromTo(states[n], { bend: bd * 0.85, rx: brx, ry: bry }, { bend: 0, rx: 0, ry: 0, duration: 1.05, ease: "expo.out" }, 0);
            let dc = null;
            const trig = ScrollTrigger.create({
              trigger: stage,
              start: () => absTop() + S + 0.15 * vh,
              invalidateOnRefresh: true,
              onEnter: () => {
                if (dc) dc.kill();
                const t = performance.now();
                const d = Math.max(0, (lastFire + 200 - t) / 1000); // prints that arrive together still come one after another
                lastFire = t + d * 1000;
                dc = gsap.delayedCall(d, () => tl.timeScale(1).play());
              },
              onLeaveBack: () => {
                if (dc) dc.kill();
                tl.timeScale(1.8).reverse();
              },
            });
            trig.v2done = () => {
              // after a re-layout, prints already passed stay in place instead of playing again
              if (trig.scroll() >= trig.start) {
                if (dc) dc.kill();
                tl.progress(1);
              }
            };
            built.push(trig, tl);
            return;
          }
          const tl = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: stage,
              start: () => absTop() + S,
              end: () => absTop() + E,
              scrub: 0.5,
              invalidateOnRefresh: true,
            },
          });
          // no travel: the print appears in place, rolled up, and flattens onto the page
          tl.fromTo(card, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.1, ease: "none" }, 0);
          tl.fromTo(
            card,
            { x: rx + (brot > 0 ? 1 : -1) * vw * 0.008, y: ry, rotation: rot + brot * 0.8, scale: 0.98 },
            { x: rx, y: ry, rotation: rot, scale: 1, ease: "power2.out", duration: 1 },
            0
          );
          tl.fromTo(
            states[n],
            { bend: bd, rx: brx, ry: bry },
            { bend: sgn * 0.05, rx: sgn * 0.04, ry: -sgn * 0.06, ease: "power1.out", duration: 1 },
            0
          );
          built.push(tl);
        });

        // 4. the showreel is the last print, bottom left, and opens up to the full frame as you keep scrolling
        if (reel) {
          const [cx, , cw, chh, rot] = P.reel;
          const ss = Math.min(1, (chh * f) / Math.max(1, reel.offsetHeight));
          const frac = Math.min(1, (cw * f) / Math.max(1, reel.offsetWidth * ss));
          const crop = (((1 - frac) / 2) * 100).toFixed(2);
          const cardClip = `inset(0% ${crop}% 0% ${crop}% round ${(cornerPx() / ss).toFixed(2)}px)`;
          const fullClip = `inset(0% 0% 0% 0% round ${cornerPx()}px)`;
          const rx = (cx - P.W / 2) * f;
          const ry = yr - Yn;
          reel.style.top = Yn + "px";
          gsap.set(reel, { xPercent: -50, yPercent: -50, autoAlpha: 0, force3D: true, zIndex: 20 });
          const reelRoot = reel.querySelector("[data-showreel]");
          const reelBtn = reelRoot && reelRoot.querySelector("[data-showreel-toggle]");
          let showing = false;
          if (reelBtn) gsap.set(reelBtn, { autoAlpha: 0 });
          if (reelRoot) reelRoot.dataset.gate = "closed";
          const total = X1 - rS;
          const a = (rE - rS) / total;
          const b = (X0 - rS) / total;
          const tl = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: stage,
              start: () => absTop() + rS,
              end: () => absTop() + X1,
              scrub: 0.5,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                // the video only plays once the reel has opened up into the showreel frame
                const open = self.progress >= b + (1 - b) * (showing ? 0.7 : 0.9);
                if (open !== showing) {
                  showing = open;
                  if (reelBtn) gsap.to(reelBtn, { autoAlpha: open ? 1 : 0, duration: 0.5, ease: "power2.out", overwrite: true });
                  if (reelRoot) {
                    reelRoot.dataset.gate = open ? "open" : "closed";
                    reelRoot.dispatchEvent(new Event("showreelgate"));
                  }
                }
              },
            },
          });
          tl.fromTo(reel, { autoAlpha: 0 }, { autoAlpha: 1, duration: a * 0.1, ease: "none" }, 0);
          tl.fromTo(
            reel,
            { x: rx, y: ry, rotation: 0, scale: ss * 0.98, scaleY: 1, clipPath: cardClip },
            { x: rx, y: ry, rotation: 0, scale: ss, scaleY: 1, clipPath: cardClip, ease: "power2.out", duration: a },
            0
          );
          tl.fromTo(
            reel,
            { x: rx, y: ry, rotation: 0, scale: ss, scaleY: 1, clipPath: cardClip },
            { x: 0, y: 0, rotation: 0, scale: 1, scaleY: 1, clipPath: fullClip, ease: "power2.inOut", duration: 1 - b },
            b
          );
          built.push(tl);
        }
        ScrollTrigger.refresh();
        // start every print exactly where the scroll is, so nothing slides into place after a re-layout
        built.forEach((t) => {
          if (t.v2done) t.v2done();
          else if (typeof t.progress === "function" && t.scrollTrigger) t.progress(t.scrollTrigger.progress);
        });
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
      // fonts and images change the height of the text above, so lay the collage out again once they settle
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
        stage.style.marginTop = "";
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
