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

  function initBioScene() {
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
        const v = gsap.utils.clamp(-12, 12, self.getVelocity() / -200);
        skewSetters.forEach((set) => set(v));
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
    try { initBioScene(); } catch (e) { console.warn("home-v2 bio", e); }
    ScrollTrigger.refresh();
  }

  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
})();
