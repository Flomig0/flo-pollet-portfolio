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

    if (reduced || !window.SplitText) {
      title.style.visibility = "visible";
      return;
    }

    const colors = ["#CDCDCD", "#F3F3F3"];
    const original = getComputedStyle(title).color;
    const split = SplitText.create(title, {
      type: "chars",
      mask: "chars",
      charsClass: "title-char",
    });
    gsap.set(split.chars, { yPercent: 110, autoAlpha: 0 });
    title.style.visibility = "visible";

    let played = false;
    const play = () => {
      if (played) return;
      played = true;
      gsap.to(split.chars, { yPercent: 0, autoAlpha: 1, duration: 0.7, ease: "power4.out", stagger: 0.04 });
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

  // ---------- 2 + 3. bio pile and showreel ----------
  function initBioScene() {
    const section = document.querySelector("[data-v2-bio]");
    if (!section) return;
    const text = section.querySelector("[data-v2-bio-text]");
    const pile = section.querySelector("[data-v2-pile]");
    const reel = section.querySelector("[data-v2-reel]");
    const wrap = section.querySelector("[data-v2-bio-wrap]");
    if (!text || !pile) return;

    const makeCard = (src) => {
      const card = document.createElement("div");
      card.className = "v2-bio_card";
      card.setAttribute("data-v2-card", "");
      const img = document.createElement("img");
      img.className = "v2-bio_card-img";
      img.src = src;
      img.alt = "";
      img.decoding = "async";
      card.appendChild(img);
      pile.appendChild(card);
      return card;
    };

    // photos of me: the images already in the section. work: the project images from the carousel
    const mine = Array.from(pile.querySelectorAll("[data-v2-card]"));
    const seen = new Set();
    const workSrcs = Array.from(document.querySelectorAll("[data-glass-carousel-item] img"))
      .map((img) => img.currentSrc || img.src)
      .filter((src) => src && !seen.has(src) && seen.add(src))
      .slice(0, 8);
    const work = workSrcs.map(makeCard);

    // interleave, so the pile mixes both
    const cards = [];
    for (let i = 0; i < Math.max(mine.length, work.length); i++) {
      if (mine[i]) cards.push(mine[i]);
      if (work[i]) cards.push(work[i]);
    }

    if (reduced) {
      // calm version: text, then the reel, no pile and no pin
      cards.forEach((c) => (c.style.display = "none"));
      section.style.height = "auto";
      if (wrap) {
        wrap.style.position = "relative";
        wrap.style.flexDirection = "column";
        wrap.style.gap = "3rem";
        wrap.style.padding = "6rem 1.25rem";
      }
      if (reel) {
        reel.style.position = "relative";
        reel.style.left = "auto";
        reel.style.top = "auto";
        reel.style.opacity = "1";
        reel.style.visibility = "visible";
      }
      return;
    }

    // the text reveals line by line as the section comes up, before anything pins
    if (window.SplitText) {
      SplitText.create(text, {
        type: "lines",
        mask: "lines",
        linesClass: "text-line",
        autoSplit: true,
        onSplit(self) {
          return gsap.from(self.lines, {
            yPercent: 110,
            duration: 1.1,
            ease: "expo.out",
            stagger: 0.09,
            scrollTrigger: { trigger: section, start: "top 40%", once: true },
          });
        },
      });
    }

    const mm = gsap.matchMedia();
    mm.add({ desktop: "(min-width: 768px)", mobile: "(max-width: 767px)" }, (ctx) => {
      const mobile = ctx.conditions.mobile;
      const vw = () => window.innerWidth;
      const vh = () => window.innerHeight;

      const active = mobile ? cards.slice(0, 7) : cards;
      cards.slice(active.length).forEach((c) => (c.style.display = "none"));

      gsap.set(active, { xPercent: -50, yPercent: -50, autoAlpha: 1 });
      if (reel) gsap.set(reel, { xPercent: -50, yPercent: -50, autoAlpha: 0 });

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: () => "+=" + Math.round(vh() * (mobile ? 3.4 : 4.4)),
          pin: true,
          scrub: 0.7,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });

      // the prints are tossed in one after another
      const entryStart = 0.5;
      const entrySpan = 5.6;
      const step = entrySpan / Math.max(1, active.length);
      const spreadX = mobile ? 0.3 : 0.34;
      const spreadY = mobile ? 0.24 : 0.28;

      active.forEach((card, i) => {
        const finalX = () => (rnd(i, 1) - 0.5) * 2 * vw() * spreadX;
        const finalY = () => (rnd(i, 2) - 0.5) * 2 * vh() * spreadY;
        const dir = rnd(i, 3) > 0.5 ? 1 : -1;
        tl.fromTo(
          card,
          {
            x: () => finalX() * 1.5 + dir * vw() * 0.18,
            y: () => vh() * (0.95 + rnd(i, 6) * 0.3),
            rotation: () => dir * (30 + rnd(i, 4) * 40),
            scale: 0.9,
            zIndex: i + 1,
          },
          {
            x: finalX,
            y: finalY,
            rotation: () => (rnd(i, 5) - 0.5) * 30,
            scale: () => (mobile ? 0.75 : 0.9) + rnd(i, 7) * (mobile ? 0.3 : 0.5),
            ease: "power3.out",
            duration: 1.6,
          },
          entryStart + i * step
        );
      });

      // by now the text has done its job, so it steps back behind the pile
      tl.to(text, { opacity: 0.12, duration: 1.8, ease: "power1.inOut" }, 3.4);

      // the pile clears, and the last print grows into the showreel frame
      const exitAt = 7.5;
      tl.to(
        active,
        { autoAlpha: 0, scale: "+=0.18", yPercent: "-=8", duration: 0.9, ease: "power2.in", stagger: 0.04 },
        exitAt
      );

      if (reel) {
        const cardW = () => (mobile ? 12 : 15) * 16;
        const cardH = () => (mobile ? 15 : 19) * 16;
        const startScale = () => Math.min(1, cardH() / Math.max(1, reel.offsetHeight));
        const crop = () => {
          const frac = Math.min(1, cardW() / Math.max(1, reel.offsetWidth * startScale()));
          return Math.max(0, ((1 - frac) / 2) * 100).toFixed(2);
        };
        tl.to(reel, { autoAlpha: 1, duration: 0.25, ease: "none" }, exitAt - 0.6);
        tl.fromTo(
          reel,
          {
            scale: startScale,
            rotation: -5,
            clipPath: () => `inset(0% ${crop()}% 0% ${crop()}% round 4px)`,
          },
          {
            scale: 1,
            rotation: 0,
            clipPath: "inset(0% 0% 0% 0% round 12px)",
            ease: "power3.inOut",
            duration: 2.2,
          },
          exitAt - 0.6
        );
      }

      // a short hold on the finished frame before the page scrolls on
      tl.to({}, { duration: 0.8 });

      return () => {
        gsap.set(active, { clearProps: "all" });
        gsap.set(text, { clearProps: "opacity" });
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
