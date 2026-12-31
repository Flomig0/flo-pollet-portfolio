

// =====================================================
// Barba Page Transition
// =====================================================
// -----------------------------------------
// OSMO PAGE TRANSITION BOILERPLATE
// -----------------------------------------

gsap.registerPlugin(CustomEase);

history.scrollRestoration = "manual";

let lenis = null;
let nextPage = document;
let onceFunctionsInitialized = false;

const hasLenis = typeof window.Lenis !== "undefined";
const hasScrollTrigger = typeof window.ScrollTrigger !== "undefined";

const rmMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
let reducedMotion = rmMQ.matches;
rmMQ.addEventListener?.("change", e => (reducedMotion = e.matches));
rmMQ.addListener?.(e => (reducedMotion = e.matches)); 

const has = (s) => !!nextPage.querySelector(s);

let staggerDefault = 0.05;
let durationDefault = 0.6;

CustomEase.create("osmo", "0.625, 0.05, 0, 1");
gsap.defaults({ ease: "osmo", duration: durationDefault });



// -----------------------------------------
// FUNCTION REGISTRY
// -----------------------------------------

function initOnceFunctions() {
  initLenis();
  if (onceFunctionsInitialized) return;
  onceFunctionsInitialized = true;
  
  // Runs once on first load
  // if (has('[data-something]')) initSomething();
}

function initBeforeEnterFunctions(next) {
  nextPage = next || document;
  
  // Runs before the enter animation
  // if (has('[data-something]')) initSomething();
}

function resetWebflow(data) {
  const dom = new DOMParser().parseFromString(data.next.html, "text/html");
  const pageId = dom.documentElement.getAttribute("data-wf-page");
  if (pageId) document.documentElement.setAttribute("data-wf-page", pageId);

  if (window.Webflow) {
    window.Webflow.destroy();
    window.Webflow.ready();
    const ix2 = window.Webflow.require && window.Webflow.require("ix2");
    if (ix2) ix2.init();
    document.dispatchEvent(new Event("readystatechange"));
  }
}

let firstEnterDone = false;

function initAfterEnterFunctions(data) {
  nextPage = data.next.container || document;
    // the first load is already initialised by the call at the bottom of the file
  if (!firstEnterDone) {
    firstEnterDone = true;
    return;
  }

  resetWebflow(data); // Webflow first, so its starting states exist
  initAll();          // then your page scripts

  document.fonts.ready.then(() => {
    if (hasScrollTrigger) ScrollTrigger.refresh();
  });

  requestAnimationFrame(() => {
    if (lenis) lenis.resize();
    if (hasScrollTrigger) ScrollTrigger.refresh();
    window.dispatchEvent(new Event("resize")); // Webflow scroll animations re-measure on resize
  });
}

// -----------------------------------------
// PAGE TRANSITIONS
// -----------------------------------------

// Wipe timing (seconds): change these to tweak the transition
const wipe = {
  cover: 0.8,  // panel slides up to cover the screen
  hold: 0.1,   // pause while the screen is fully covered
  reveal: 1,   // panel continues up to reveal the new page
};

// How long the wipe waits for the menu to close (seconds).
// The menu's close animation is 0.7s, so 0.75 starts the wipe right after it finishes.
const navCloseWait = 0.2;
let pendingNavDelay = 0;
let navHandedOver = false; // the nav element has been carried into the incoming page
let fromMenu = false; // the page change was started from an open menu: the menu panel is the cover, no second wipe

// The wave used by the menu panel, mirrored so it travels upward: a wide front, tilted so the right side leads, bulging in the middle,
// with light on the surface while it moves (translucent bands that fade as it finishes flat). menu.js uses it for its exit as well.
const waveFX = (() => {
  const T = 0.2, N = 24, NB = 24;
  const dims = () => ({ W: window.innerWidth, H: window.innerHeight });
  function line(r, dy) {
    const { W, H } = dims(), A = Math.min(W, H) * 0.22;
    const y0 = -W * T - A + r * (H + W * T + 2 * A + 4);
    const b = A * Math.sin(Math.PI * Math.min(1, Math.max(0, r)));
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const x = W + 10 - (i * (W + 20)) / N, u = Math.min(1, Math.max(0, x / W));
      pts.push([x, H - (y0 + x * T + b * (1 - (2 * u - 1) * (2 * u - 1))) + (dy || 0)]);
    }
    return pts;
  }
  const poly = (pts) => "polygon(" + pts.map((a) => a[0].toFixed(1) + "px " + a[1].toFixed(1) + "px").join(",") + ")";
  // cover: the panel is the area below the front, which travels up. reveal: the panel is the area above the front, which travels up and uncovers the page.
  const cover = (r) => { const { H, W } = dims(); return poly(line(r).concat([[-10, H + 6000], [W + 10, H + 6000]])); };
  const reveal = (r) => { const { W } = dims(); return poly([[-10, -6000], [W + 10, -6000]].concat(line(r))); };
  function makeShades(panel, tone) {
    const out = [];
    for (let k = 0; k < NB; k++) {
      const d = document.createElement("div");
      d.className = "wave_shade"; d.setAttribute("aria-hidden", "true");
      if (tone) d.style.background = tone;
      panel.insertBefore(d, panel.firstChild); out.push(d);
    }
    return out;
  }
  function paintShades(divs, mode, r) {
    const { H } = dims();
    const on = r > 0.002 && r < 0.998;
    const k0 = Math.min(1, r * 5) * Math.pow(1 - r, 0.8) * 1.45;
    const front = line(r);
    divs.forEach((d, k) => {
      d.style.display = on ? "block" : "none";
      if (!on) return;
      const dist = H * 1.25 * Math.pow((k + 1) / divs.length, 1.5) + 4;
      d.style.opacity = (0.0072 * k0).toFixed(4);
      d.style.clipPath = poly(front.concat(line(r, mode === "cover" ? dist : -dist).reverse()));
    });
  }
  return { cover, reveal, makeShades, paintShades };
})();
window.__wave = waveFX;
let pageShades = null;
const pageTone = (panel) => {
  const m = (getComputedStyle(panel).backgroundColor || "").match(/\d+/g) || [16, 17, 18];
  return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) > 140 ? "#000" : "#fff";
};

function runPageOnceAnimation(next) {
  const tl = gsap.timeline();

  tl.call(() => {
    resetPage(next);
  }, null, 0);

  return tl;
}

function runPageLeaveAnimation(current, next) {
  const transitionPanel = document.querySelector("[data-transition-panel]");
  const navDelay = pendingNavDelay;

  const tl = gsap.timeline({
    onComplete: () => { current.remove(); }
  });

  if (reducedMotion || !transitionPanel) {
    // Immediate swap if the user prefers reduced motion
    return tl.set(current, { autoAlpha: 0 });
  }

  // from the open menu: the menu panel already covers the screen, so the old page just goes
  if (fromMenu) {
    // The menu is the cover, and it sits inside the old page until the new one has arrived and the nav has been carried over;
    // removing the old page any sooner would drop the menu and show the new page (title and all) before its animation.
    return new Promise(resolve => {
      const t0 = performance.now();
      const iv = setInterval(() => {
        if (navHandedOver || performance.now() - t0 > 8000) { clearInterval(iv); current.remove(); resolve(); }
      }, 16);
    });
  }

  if (!pageShades) pageShades = waveFX.makeShades(transitionPanel, pageTone(transitionPanel));
  gsap.set(transitionPanel, { yPercent: -100, autoAlpha: 1 }); // the panel fills the screen; the clip decides how much of it shows
  transitionPanel.style.clipPath = waveFX.cover(0);
  tl.set(next, { autoAlpha: 0 }, 0);

  const r = { v: 0 };
  tl.to(r, {
    v: 1, duration: wipe.cover, ease: "power2.out",
    onUpdate: () => { transitionPanel.style.clipPath = waveFX.cover(r.v); waveFX.paintShades(pageShades, "cover", r.v); }
  }, navDelay);

  tl.fromTo(current,
    { y: "0vh" },
    { y: "-15vh", duration: wipe.cover, ease: "power2.out" },
    navDelay
  );

  return tl;
}

function runPageEnterAnimation(next) {
  const transitionPanel = document.querySelector("[data-transition-panel]");
  const navDelay = pendingNavDelay;
  const tl = gsap.timeline();

  if (reducedMotion || !transitionPanel) {
    tl.set(next, { autoAlpha: 1 });
    tl.add("pageReady");
    tl.call(resetPage, [next], "pageReady");
    fromMenu = false;
    return new Promise(resolve => tl.call(resolve, null, "pageReady"));
  }

  // from the open menu: after a beat, the menu panel leaves the way the page transition panel does, uncovering the new page
  if (fromMenu && window.__menuExit) {
    return new Promise(resolve => {
      gsap.delayedCall(0.15, () => {
        gsap.set(next, { autoAlpha: 1 });
        window.scrollTo(0, 0); if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
        window.__menuExit(wipe.reveal).then(() => { fromMenu = false; resetPage(next); resolve(); });
      });
    });
  }
  fromMenu = false;

  // the reveal starts once the panel has covered the screen
  tl.add("startEnter", navDelay + wipe.cover + wipe.hold);

  tl.set(next, { autoAlpha: 1 }, "startEnter");

  const r = { v: 0 };
  tl.call(() => { transitionPanel.style.clipPath = waveFX.reveal(0); }, null, "startEnter");
  tl.to(r, {
    v: 1, duration: wipe.reveal, ease: "power3.in", // reluctant to go, then speeds up, like the menu closing
    onUpdate: () => { transitionPanel.style.clipPath = waveFX.reveal(r.v); if (pageShades) waveFX.paintShades(pageShades, "reveal", r.v); }
  }, "startEnter");

  tl.set(transitionPanel, { autoAlpha: 0, yPercent: 0, clearProps: "clipPath" }, ">");
  tl.call(() => { if (pageShades) pageShades.forEach((d) => { d.style.display = "none"; }); }, null, ">");

  tl.from(next, { y: "15vh", duration: wipe.reveal }, "startEnter");

  tl.add("pageReady");
  tl.call(resetPage, [next], "pageReady");

  return new Promise(resolve => {
    tl.call(resolve, null, "pageReady");
  });
}


// -----------------------------------------
// BARBA HOOKS + INIT
// -----------------------------------------

barba.hooks.afterEnter(data => {
  initAfterEnterFunctions(data);
  if (lenis) {
    lenis.resize();
    if (!window.__introLock) lenis.start();
  }
});
// the menu script is bound to one nav element for the whole session, so carry that element into the incoming page
// instead of letting Barba swap in a fresh, unbound copy (which left the menu opening with no panel)
barba.hooks.beforeEnter(data => {
  const keep = data.current && data.current.container && data.current.container.querySelector("nav.navigation");
  const fresh = data.next && data.next.container && data.next.container.querySelector("nav.navigation");
  if (keep && fresh && keep !== fresh) {
    fresh.replaceWith(keep);
    navHandedOver = true;
    try { initBarbaNavUpdate(data); } catch (e) {} // keep aria-current on the links in step with the new page
  }
});
barba.hooks.beforeLeave(() => {
  const nav = document.querySelector("[data-navigation-status]");
  const wasOpen = !!nav && nav.getAttribute("data-navigation-status") === "active";

  // an open menu stays as the cover and leaves with the new page (see runPageEnterAnimation); without motion it simply closes
  navHandedOver = false;
  fromMenu = wasOpen && !reducedMotion && !!window.__menuExit;
  if (wasOpen && !fromMenu) nav.setAttribute("data-navigation-status", "not-active");

  pendingNavDelay = 0;
});

// a menu link to the page you are already on just closes the menu
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("[data-menu-link]");
  if (!a || !a.pathname) return;
  if (a.pathname.replace(/\/$/, "") === location.pathname.replace(/\/$/, "")) {
    const nav = document.querySelector("[data-navigation-status]");
    if (nav) nav.setAttribute("data-navigation-status", "not-active");
  }
});

// The home page runs its own script (home-v3.js) when the page loads, and Barba does not run page scripts, so going to Home is a real page
// load. The open menu (or the wave, from a closed menu) covers the screen until the new page paints.
const isHomeHref = (href) => { try { const u = new URL(href, location.href); return u.origin === location.origin && u.pathname.replace(/\/$/, "") === ""; } catch (e) { return false; } };
document.addEventListener("click", (e) => {
  const a = e.target.closest && e.target.closest("a[href]");
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank") return;
  if (!isHomeHref(a.href) || location.pathname.replace(/\/$/, "") === "") return;
  e.preventDefault(); e.stopPropagation();
  const nav = document.querySelector("[data-navigation-status]");
  const menuOpen = !!nav && nav.getAttribute("data-navigation-status") === "active";
  const panel = document.querySelector("[data-transition-panel]");
  if (menuOpen || reducedMotion || !panel) { location.assign(a.href); return; }
  if (!pageShades) pageShades = waveFX.makeShades(panel, pageTone(panel));
  gsap.set(panel, { yPercent: -100, autoAlpha: 1 });
  panel.style.clipPath = waveFX.cover(0);
  const r = { v: 0 };
  gsap.to(r, {
    v: 1, duration: wipe.cover, ease: "power2.out",
    onUpdate: () => { panel.style.clipPath = waveFX.cover(r.v); waveFX.paintShades(pageShades, "cover", r.v); },
    onComplete: () => location.assign(a.href)
  });
}, true);

barba.init({
  debug: false, // Set to 'false' in production
  timeout: 7000,
  preventRunning: true,
  prevent: ({ href }) => isHomeHref(href),
  transitions: [
    {
      name: "default",
      sync: true,
      
      // First load
      async once(data) {
        initOnceFunctions();

        return runPageOnceAnimation(data.next.container);
      },

      // Current page leaves
      async leave(data) {
        return runPageLeaveAnimation(data.current.container, data.next.container);
      },

      // New page enters
      async enter(data) {
        return runPageEnterAnimation(data.next.container);
      }
    }
  ],
});



// -----------------------------------------
// GENERIC + HELPERS
// -----------------------------------------

const themeConfig = {
  light: {
    nav: "dark",
    transition: "light"
  },
  dark: {
    nav: "light",
    transition: "dark"
  }
};

function applyThemeFrom(container) {
  const pageTheme = container?.dataset?.pageTheme || "light";
  const config = themeConfig[pageTheme] || themeConfig.light;
  
  document.body.dataset.pageTheme = pageTheme;
  const transitionEl = document.querySelector('[data-theme-transition]');
  if (transitionEl) {
    transitionEl.dataset.themeTransition = config.transition;
  }

  const nav = document.querySelector('[data-theme-nav]');
  if (nav) {
    nav.dataset.themeNav = config.nav;
  }
}

function resetPage(container) {
  window.scrollTo(0, 0);
  gsap.set(container, { clearProps: "position,top,left,right,transform" });

  if (lenis) {
    lenis.resize();
    lenis.scrollTo(0, { immediate: true, force: true });
    lenis.start();
  }
}

function debounceOnWidthChange(fn, ms) {
  let last = innerWidth,
    timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (innerWidth !== last) {
        last = innerWidth;
        fn.apply(this, args);
      }
    }, ms);
  };
}

function initBarbaNavUpdate(data) {
  var tpl = document.createElement('template');
  tpl.innerHTML = data.next.html.trim();
  var nextNodes = tpl.content.querySelectorAll('[data-barba-update]');
  var currentNodes = document.querySelectorAll('nav [data-barba-update]');

  currentNodes.forEach(function (curr, index) {
    var next = nextNodes[index];
    if (!next) return;

    // Aria-current sync
    var newStatus = next.getAttribute('aria-current');
    if (newStatus !== null) {
      curr.setAttribute('aria-current', newStatus);
    } else {
      curr.removeAttribute('aria-current');
    }

    // Class list sync
    var newClassList = next.getAttribute('class') || '';
    curr.setAttribute('class', newClassList);
  });
}



// -----------------------------------------
// YOUR FUNCTIONS GO BELOW HERE
// -----------------------------------------


// =====================================================
// Smooth Scroll setup
// =====================================================

function initLenis() {
  if (lenis || !hasLenis) return;
  lenis = new Lenis({ autoRaf: true });
  window.__lenis = lenis;
  if (hasScrollTrigger) lenis.on("scroll", ScrollTrigger.update);
}
gsap.registerPlugin(ScrollTrigger, SplitText);

// =====================================================
// Testimonials
// =====================================================
function initLineRevealTestimonials() {
  const wraps = document.querySelectorAll("[data-testimonial-wrap]");
  if (!wraps.length) return;

  const imageClipHidden = "circle(0% at 50% 50%)";
  const imageClipVisible = "circle(50% at 50% 50%)";

  wraps.forEach((wrap) => {
    const list = wrap.querySelector("[data-testimonial-list]");
    if (!list) return;

    const items = Array.from(list.querySelectorAll("[data-testimonial-item]"));
    if (!items.length) return;

    const btnPrev = wrap.querySelector("[data-prev]");
    const btnNext = wrap.querySelector("[data-next]");
    const elCurrent = wrap.querySelector("[data-current]");
    const elTotal = wrap.querySelector("[data-total]");

    if (elTotal) elTotal.textContent = String(items.length);

    let activeIndex = 0;
    let isAnimating = false;
    let reduceMotion = false;

    const autoplayEnabled = wrap.getAttribute("data-autoplay") === "true";
    const autoplayDuration = parseInt(wrap.getAttribute("data-autoplay-duration"), 10) || 4000;

    let autoplayCall = null;
    let isInView = true;

    const slides = items.map((item) => ({
      item,
      image: item.querySelector("[data-testimonial-img]"),

      splitTargets: [
        item.querySelector("[data-testimonial-text]"),
        ...item.querySelectorAll("[data-testimonial-split]"),
      ].filter(Boolean),

      splitInstances: [],

      getLines() {
        return this.splitInstances.flatMap((instance) => instance.lines);
      },
    }));

    function setSlideState(slideIndex, isActive) {
      const { item } = slides[slideIndex];
      item.classList.toggle("is--active", isActive);
      item.setAttribute("aria-hidden", String(!isActive));
      gsap.set(item, {
        autoAlpha: isActive ? 1 : 0,
        pointerEvents: isActive ? "auto" : "none",
      });
    }

    function updateCounter() {
      if (elCurrent) elCurrent.textContent = String(activeIndex + 1);
    }

    function startAutoplay() {
      if (!autoplayEnabled) return;
      if (autoplayCall) autoplayCall.kill();

      autoplayCall = gsap.delayedCall(autoplayDuration / 1000, () => {
        if (!isInView || isAnimating) {
          startAutoplay();
          return;
        }
        goTo((activeIndex + 1) % slides.length);
        startAutoplay();
      });
    }

    function pauseAutoplay() {
      if (autoplayCall) autoplayCall.pause();
    }

    function resumeAutoplay() {
      if (!autoplayEnabled) return;
      if (!autoplayCall) startAutoplay();
      else autoplayCall.resume();
    }

    function resetAutoplay() {
      if (!autoplayEnabled) return;
      startAutoplay();
    }

    // Set initial state
    slides.forEach((_, i) => setSlideState(i, i === activeIndex));
    updateCounter();

    // Handle reduced motion preference
    gsap.matchMedia().add({ reduce: "(prefers-reduced-motion: reduce)" }, (context) => {
      reduceMotion = context.conditions.reduce;
    });

    // Create SplitText instances
    slides.forEach((slide, slideIndex) => {
      slide.splitInstances = slide.splitTargets.map((el) =>
        SplitText.create(el, {
          type: "lines",
          mask: "lines",
          linesClass: "text-line",
          autoSplit: true,
          onSplit(self) {
            if (reduceMotion) return;

            const isActive = slideIndex === activeIndex;
            gsap.set(self.lines, { yPercent: isActive ? 0 : 110 });

            if (slide.image) {
              gsap.set(slide.image, {
                clipPath: isActive ? imageClipVisible : imageClipHidden,
              });
            }
          },
        })
      );
    });

    function goTo(nextIndex) {
      if (isAnimating || nextIndex === activeIndex) return;
      isAnimating = true;

      const outgoingSlide = slides[activeIndex];
      const incomingSlide = slides[nextIndex];

      const tl = gsap.timeline({
        onComplete: () => {
          setSlideState(activeIndex, false);
          setSlideState(nextIndex, true);
          activeIndex = nextIndex;
          updateCounter();
          isAnimating = false;
        },
      });

      if (reduceMotion) {
        tl.to(outgoingSlide.item, { autoAlpha: 0, duration: 0.4, ease: "power2" }, 0)
          .fromTo(incomingSlide.item, { autoAlpha: 0 }, {
            autoAlpha: 1,
            duration: 0.4,
            ease: "power2"
          }, 0);
        return;
      }

      const outgoingLines = outgoingSlide.getLines();
      const incomingLines = incomingSlide.getLines();

      gsap.set(incomingSlide.item, { autoAlpha: 1, pointerEvents: "auto" });
      gsap.set(incomingLines, { yPercent: 110 });

      if (outgoingSlide.image) gsap.set(outgoingSlide.image, { clipPath: imageClipVisible });

      tl.to(outgoingLines, {
        yPercent: -110,
        duration: 0.6,
        ease: "power4.inOut",
        stagger: { amount: 0.25 },
      }, 0);

      if (outgoingSlide.image) {
        tl.to(outgoingSlide.image, {
          clipPath: imageClipHidden,
          duration: 0.6,
          ease: "power4.inOut",
        }, 0);
      }

      tl.to(incomingLines, {
        yPercent: 0,
        duration: 0.7,
        ease: "power4.inOut",
        stagger: { amount: 0.4 },
      }, ">-=0.3");

      if (incomingSlide.image) {
        tl.fromTo(incomingSlide.image, {
          clipPath: imageClipHidden,
        }, {
          clipPath: imageClipVisible,
          duration: 0.75,
          ease: "power4.inOut",
        }, "<");
      }

      tl.set(outgoingSlide.item, { autoAlpha: 0 }, ">");
    }

    // Start autoplay on the wrap (only works if data-autoplay is "true")
    startAutoplay();

    if (btnNext) {
      btnNext.addEventListener("click", () => {
        resetAutoplay();
        goTo((activeIndex + 1) % slides.length);
      });
    }

    if (btnPrev) {
      btnPrev.addEventListener("click", () => {
        resetAutoplay();
        goTo((activeIndex - 1 + slides.length) % slides.length);
      });
    }

    function onKeyDown(e) {
      if (!isInView) return;

      // Don't hijack arrow keys while the user is typing
      const t = e.target;
      const isTypingTarget =
        t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (isTypingTarget) return;

      if (e.key === "ArrowRight") {
        e.preventDefault();
        resetAutoplay();
        goTo((activeIndex + 1) % slides.length);
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        resetAutoplay();
        goTo((activeIndex - 1 + slides.length) % slides.length);
      }
    }

    window.addEventListener("keydown", onKeyDown);

    // Enable/disable keyboard + autoplay depending on scroll position
    ScrollTrigger.create({
      trigger: wrap,
      start: "top bottom",
      end: "bottom top",
      onEnter: () => {
        isInView = true;
        resumeAutoplay();
      },
      onEnterBack: () => {
        isInView = true;
        resumeAutoplay();
      },
      onLeave: () => {
        isInView = false;
        pauseAutoplay();
      },
      onLeaveBack: () => {
        isInView = false;
        pauseAutoplay();
      },
    });
  });
}

// =====================================================
// Text line reveals
// =====================================================
function initSelectedTextReveals() {
  const elements = document.querySelectorAll("[data-text-reveal='true']");
  if (!elements.length) return;

  const mm = gsap.matchMedia();

  mm.add(
    {
      reduceMotion: "(prefers-reduced-motion: reduce)",
      noPreference: "(prefers-reduced-motion: no-preference)",
    },
    (context) => {
      const { reduceMotion, noPreference } = context.conditions;

      // Respect the user's motion preferences
      if (reduceMotion) return;

      elements.forEach((el) => {
        SplitText.create(el, {
          type: "lines",
          mask: "lines",
          linesClass: "text-line",
          autoSplit: true,

          onSplit(self) {
            if (!noPreference) return;

            return gsap.from(self.lines, {
              yPercent: 110,
              duration: 0.8,
              ease: "power3.out",
              stagger: 0.08,
              scrollTrigger: {
                trigger: el,
                start: "top 85%",
                once: true,
              },
            });
          },
        });
      });
    }
  );
}

// =====================================================
// Image parallax
// =====================================================
function initImageParallax() {
  const images = document.querySelectorAll(".image-parallax");
  if (!images.length) return;

  gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
    images.forEach((image) => {
      const container = image.parentElement;
      if (!container) return;

      gsap.to(image, {
        yPercent: -9,
        ease: "none",
        scrollTrigger: {
          trigger: container,
          start: "top bottom",
          end: "bottom top",
          scrub: 0.5,
          invalidateOnRefresh: true,
        },
      });
    });
  });

  ScrollTrigger.refresh();
}

// =====================================================
// Title reveal
// =====================================================
function initTitleReveal() {
  const titles = document.querySelectorAll("[data-title-reveal='true']");
  if (!titles.length) return;

  const colors = [
    "#CDCDCD", // Accent 1
    "#F3F3F3", // Accent 2
  ];

  const mm = gsap.matchMedia();

  mm.add("(prefers-reduced-motion: no-preference)", () => {
    titles.forEach((title) => {
      const originalColor = getComputedStyle(title).color;

      SplitText.create(title, {
        type: "chars",
        mask: "chars",
        charsClass: "title-char",
        autoSplit: true,

        onSplit(self) {
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: title,
              start: "top 85%", // plays when the title's top reaches 85% down the viewport
              once: true,
            },
          });

          // Letter movement + opacity
          tl.fromTo(
            self.chars,
            { yPercent: 100, autoAlpha: 0 },
            {
              yPercent: 0,
              autoAlpha: 1,
              duration: 0.5,
              ease: "power4.out",
              stagger: 0.05,
            },
            0.2
          );

          // Colour reveal, then back to the original colour
          tl.fromTo(
            self.chars,
            { color: (i) => colors[i % colors.length] },
            {
              color: originalColor,
              duration: 0.2,
              ease: "power4.in",
              stagger: 0.05,
            },
            0.2
          );

          return tl;
        },
      });
    });
  });
}

// =====================================================
// Liquid glass carousel (autoplay on all breakpoints + drag, images and videos)
// =====================================================
async function initLiquidGlassCarousel() {

  const wrappers = document.querySelectorAll("[data-glass-carousel]");
  if (!wrappers.length) return;

  const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js");

  // ================= SETTINGS =================
  const panelHeight = 1; // 1 is the full height of the section
  const panelGap = 10; // px between images
  const wheel = "horizontal"; // "horizontal" | "all" | "off"

  // Autoplay (all breakpoints)
  const autoplay = true;
  const autoplaySpeed = 2; // px per frame at 60fps, higher is faster
  const autoplayDelay = 1500; // ms without interaction before it starts drifting again
  const autoplayPauseOnHover = false; // true = pause while the mouse is over the section

  // Oval size
  const lensWidth = 1;
  const lensHeight = 0.6;
  const lensRotation = 90; // degrees
  const lensWidthNarrow = 3; // the same three, below 768px
  const lensHeightNarrow = 0.65;
  const lensRotationNarrow = 90;
  const lensZoomNarrow = 0.2; // mobile magnification, 0 = flat
  const lensRimWaveNarrow = 0.14; // mobile edge bend
  const lensRimStartNarrow = 0.78; // mobile: bend only starts this far from the centre

  const lensColor = "#009dff"; // the ring and its aura
  const lensGlow = 4; // brightness of the ring, the outline and the centre, 0 to 17
  const lensRing = 0.05; // the coloured ring, 0 removes it
  const lensRingRadius = 0.9; // 0.1 sits near the middle, 0.49 on the edge
  const lensRingWidth = 0.1; // higher is softer and wider
  const lensRimLine = 0; // the white outline, 0 removes it
  const lensNova = 0; // white bloom in the middle, 0 to 1
  const lensDispersion = 0.5; // how far red and blue split near the edge
  const lensRimWave = 0.26; // how much the edge ripples
  const lensZoom = 0.62; // how much the glass magnifies, 0 is flat
  const lensVignette = 0; // darkens the corners of the section, 0 to 1
  const lensShimmer = true; // animates the ring

  // Finer shader detail, rarely worth touching
  const lensNovaSize = 12;
  const lensShimmerFreq = 12;
  const lensShimmerSpeed = 1;
  const lensShimmerDepth = 0.12;
  const lensRimStart = 0.75;
  const lensRimFreq1 = 2;
  const lensRimFreq2 = 1;
  const lensRimLinePos = 0.488;
  const lensRimLineWidth = 0.01;
  const lensVignetteSize = 0.3;
  const lensSamples = 2;

  const textureDetail = 2.5; // texture resolution over the size it is drawn at
  const rtQuality = 1.5; // offscreen buffer resolution, multiple of the screen
  const panelWidthMax = 0.78; // the widest image never passes this share of the section width
  const panelWidthMaxNarrow = 5; // same, below 768px (multiple of the section width)
  const narrowBreakpoint = 768;

  // Motion
  const repeats = 4;
  const ease = 0.15;
  const wheelSpeed = 1;
  const dragSpeed = 1.6;
  const touchSpeed = 1.8;
  const touchEase = 0.3;
  const friction = 0.9;
  const snapIdle = 120;
  const snapEase = 0.09;
  const shrinkAmount = 0.1; // how much the images shrink while moving, 0 removes it
  const shrinkMax = 60;
  const shrinkAttack = 0.25;
  const shrinkDecay = 0.06;
  const clickSlop = 6;
  const touchClickSlop = 12;
  const flickIdle = 130;
  // ============================================

  const vertexShader = `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  const fragmentShader = `
    #define PI 3.14159265
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec2  uRes;
    uniform vec2  uCenter;
    uniform float uSizeX;
    uniform float uSizeY;
    uniform float uAspect;
    uniform float uZoom;
    uniform float uDispersion;
    uniform float uGlow;
    uniform float uWhiteGlow;
    uniform float uNovaSize;
    uniform float uBlueRing;
    uniform float uRingRadius;
    uniform float uRingWidth;
    uniform float uShimmer;
    uniform float uShimmerFreq;
    uniform float uShimmerSpeed;
    uniform float uShimmerDepth;
    uniform float uTime;
    uniform float uRimStart;
    uniform float uRimTangential;
    uniform float uRimFreq1;
    uniform float uRimFreq2;
    uniform vec3  uBlueColor;
    uniform float uRimLine;
    uniform float uRimLinePos;
    uniform float uRimLineWidth;
    uniform float uVignette;
    uniform float uVignetteSize;
    uniform float uRotation;
    uniform int   uSamples;

    const int MAX_SAMPLES = 16;

    vec3 discLens(vec2 center, float aspectCorrect, out float outA) {
      vec2 p = (vUv - center);
      p.x *= aspectCorrect;
      float ca = cos(uRotation), sa = sin(uRotation);
      p = mat2(ca, -sa, sa, ca) * p;
      vec2 halfSize = vec2(uSizeX, uSizeY);
      float dist = length(p / halfSize);
      outA = 0.0;

      float maskND = dist;
      if (maskND > 1.0) return vec3(0.0);

      float shapeND = clamp(maskND, 0.0, 1.0);
      float nd = clamp(dist, 0.0, 1.0);
      vec2  offset = vUv - center;
      vec2  radialDir = normalize(offset + 1e-6);
      vec2  tangentDir = vec2(-radialDir.y, radialDir.x);
      float angle = atan(p.y, p.x);

      float pull = uZoom * 0.30 * (nd * nd);
      float rimStrength = smoothstep(uRimStart, 1.0, nd);
      float fluidWave = sin(angle * uRimFreq1) * 0.55 + sin(angle * uRimFreq2) * 0.25;
      float rScreen = (uSizeX + uSizeY) * 0.5;
      vec2  rimOff = tangentDir * fluidWave * rimStrength * rScreen * uRimTangential;

      vec2 baseUV = center + offset * (1.0 - pull) + rimOff;

      float rimMask = smoothstep(0.55, 1.0, nd);
      vec2  dispDir = offset * uDispersion * 0.004 * rimMask;
      int N = uSamples;
      if (N < 2) N = 2;
      if (N > MAX_SAMPLES) N = MAX_SAMPLES;
      vec3 col = vec3(0.0);
      vec3 caW = vec3(0.0);
      for (int i = 0; i < MAX_SAMPLES; i++) {
        if (i >= N) break;
        float t = float(i) / float(N - 1);
        vec2 sUV = baseUV + dispDir * (t - 0.5);
        vec3 s = texture2D(uTex, sUV).rgb;
        vec3 w = vec3(
          exp(-pow((t - 0.00) / 0.38, 2.0)),
          exp(-pow((t - 0.50) / 0.38, 2.0)),
          exp(-pow((t - 1.00) / 0.38, 2.0))
        );
        col += s * w;
        caW += w;
      }
      col /= max(caW, vec3(0.001));

      float r2 = shapeND * shapeND * 0.25;
      float gs = max(uNovaSize * uGlow * 0.003, 0.004);
      float nova = exp(-r2 / gs) + exp(-r2 / (gs * 7.0)) * 0.18;
      nova *= uWhiteGlow * (uGlow / 17.0) * 1.15;
      col += vec3(nova);

      float dC = shapeND * 0.5;
      float tR = clamp(uRingRadius, 0.1, 0.49);
      float rW = max(uRingWidth, 0.003);
      float ring = exp(-pow((dC - tR) / rW, 2.0));
      ring *= uBlueRing * (uGlow / 17.0) * 1.8;
      if (uShimmer > 0.5) ring *= sin(angle * uShimmerFreq + uTime * uShimmerSpeed) * uShimmerDepth + (1.0 - uShimmerDepth);
      float ringAura = exp(-pow((dC - tR) / (rW * 6.0), 2.0)) * 0.28 * uBlueRing * (uGlow / 17.0);
      col += uBlueColor * (ring + ringAura);
      col += vec3(exp(-pow((dC - uRimLinePos) / max(uRimLineWidth, 0.0001), 2.0)) * uRimLine);

      outA = smoothstep(1.0, 0.93, maskND);
      return col;
    }

    void main(){
      vec3 base = texture2D(uTex, vUv).rgb;
      vec3 outc = base;

      float a = 0.0;
      vec3 c = discLens(uCenter, uAspect, a);
      outc = mix(outc, c, a);

      if (uVignette > 0.001) {
        vec2 vc = vUv - 0.5;
        vc.x *= uAspect;
        float d = length(vc) / max(uVignetteSize, 0.0001);
        float vig = 1.0 - uVignette * smoothstep(0.5, 1.0, d);
        outc *= clamp(vig, 0.0, 1.0);
      }

      gl_FragColor = vec4(outc, 1.0);
      #include <colorspace_fragment>
    }
  `;

  function backgroundOf(element) {
    let node = element;
    while (node && node !== document.documentElement) {
      const color = getComputedStyle(node).backgroundColor;
      if (color && color !== "transparent" && color !== "rgba(0, 0, 0, 0)") return color;
      node = node.parentElement;
    }
    return "#ffffff";
  }

  function setupInstance(wrapper) {
    const mount = wrapper.querySelector("[data-glass-carousel-canvas]");
    const items = Array.from(wrapper.querySelectorAll("[data-glass-carousel-item]"));
    if (!mount || !items.length) return null;
    if (wrapper.getAttribute("data-glass-carousel") === "canvas") return null;

    const captionEl = wrapper.querySelector("[data-glass-carousel-caption]");
    const counterEl = wrapper.querySelector("[data-glass-carousel-counter]");

    const total = items.length;
    let W = Math.max(1, mount.clientWidth);
    let H = Math.max(1, mount.clientHeight);
    let narrow = W < narrowBreakpoint;
    let panelH = 0;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, canvas: mount });
    } catch {
      return null; // no webgl, the authored list stays as it is
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    renderer.setClearColor(new THREE.Color(backgroundOf(wrapper)), 1);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -100, 100);
    camera.position.z = 10;

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // each item is either a video (Webflow background video or a <video>) or an image
    // Webflow background videos carry the URL of their poster frame; it is the picture shown until the film itself can play
    const posterOf = (item, video) => {
      const el = item.querySelector("[data-poster-url]");
      let u = el && el.getAttribute("data-poster-url");
      if (!u && video) {
        u = video.getAttribute("poster");
        if (!u) {
          const m = /url\(["']?([^"')]+)/.exec(video.style.backgroundImage || getComputedStyle(video).backgroundImage || "");
          u = m && m[1];
        }
      }
      if (u) return u;
      // no poster of its own yet: the showreel's poster stands in (cropped to the card), so a card is never empty while its film loads
      const reelVideo = document.querySelector("[data-v2-reel] video");
      return (reelVideo && (reelVideo.dataset.posterMobile || reelVideo.dataset.posterDesktop)) || "";
    };
    const sources = items.map((item) => {
      const video = item.querySelector("video");
      return {
        posterUrl: video ? posterOf(item, video) : "",
        posterOwn: !!(video && (item.querySelector("[data-poster-url]") || video.getAttribute("poster"))),
        isPoster: false,
        tex: null,
        aspect: 1,
        video: video || null,
        player: null,
        lastPlayTry: 0,
        image: video ? null : (item.querySelector("[data-glass-carousel-image]") || item.querySelector("img")),
      };
    });

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    function fitToPanel(image) {
      const cap = Math.round(panelH * Math.min(window.devicePixelRatio || 1, 2) * textureDetail);
      const height = image.naturalHeight || image.height;
      const width = image.naturalWidth || image.width;
      if (!height || cap < 16 || height <= cap) return image; // panelH not measured yet (cap 0) would make an empty canvas
      const scaled = document.createElement("canvas");
      scaled.width = Math.max(1, Math.round(width * (cap / height)));
      scaled.height = cap;
      const ctx = scaled.getContext("2d");
      if (!ctx) return image; // mobile Safari can run out of canvas memory, the full picture still works
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, scaled.width, scaled.height);
      return scaled;
    }

    // Mobile Safari can keep the picture it fetched for the <img> (no CORS headers) and then refuse the CORS request WebGL needs for the
    // very same URL, mostly on reloads. Retrying with a different query string forces a fresh CORS request.
    const withTry = (url, n) => (n ? url + (url.includes("?") ? "&" : "?") + "cors=" + n : url);

    // The texture is loaded straight from the picture's URL; it never waits for the <img> itself. Webflow marks the pictures lazy, and once the
    // list is clipped to 1px for the canvas, a lazy picture can simply never load: that left cards grey.
    function pickImageUrl(image) {
      const set = (image.getAttribute("srcset") || "")
        .split(",")
        .map((p) => p.trim().split(/\s+/))
        .filter((p) => p[0] && /w$/.test(p[1] || ""))
        .map((p) => ({ url: p[0], w: parseInt(p[1], 10) }))
        .sort((a, b) => a.w - b.w);
      if (set.length) {
        const want = panelH * Math.min(window.devicePixelRatio || 1, 2) * textureDetail * 1.6;
        return (set.find((c) => c.w >= want) || set[set.length - 1]).url;
      }
      return image.currentSrc || image.getAttribute("src") || image.src || "";
    }

    function adoptTexture(source, tryNo = 0) {
      const image = source.image;
      if (!image || source.tex) return;
      source.busyAt = performance.now();
      source.tryNo = tryNo;
      measurePanel();
      const baseUrl = pickImageUrl(image).replace(/([?&])cors=\d+/, "");
      if (!baseUrl) {
        if (tryNo < 12) setTimeout(() => adoptTexture(source, tryNo + 1), 300);
        else if (source.done) source.done();
        return;
      }
      const url = withTry(baseUrl, tryNo % 5);
      loader.load(url, (tex) => {
        if (source.tex) { tex.dispose(); return; }
        try {
        source.aspect = tex.image.width / tex.image.height;
        measurePanel();
        tex.image = fitToPanel(tex.image);
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.anisotropy = maxAnisotropy;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        source.tex = tex;
        measurePanel();
        recomputeTotal();
        if (!userInteracted) {
          scroll = centerForIndex(0);
          target = scroll;
        }
        if (source.done) source.done();
        } catch (err) {
          console.warn("Glass Carousel: texture setup failed", err);
          source.tex = null;
          if (tryNo < 8) setTimeout(() => adoptTexture(source, tryNo + 1), 500);
          else if (source.done) source.done();
        }
      }, undefined, () => {
        console.warn("Glass Carousel: image failed to load", url);
        if (tryNo < 8) setTimeout(() => adoptTexture(source, tryNo + 1), 500 * Math.min(4, tryNo + 1));
        else if (source.done) source.done();
      });
    }

    function pickVideoUrl(video) {
      const direct = video.currentSrc || video.getAttribute("src");
      if (direct) return direct;
      const list = Array.from(video.querySelectorAll("source[src]"));
      const playable = list.find((s) => !s.type || video.canPlayType(s.type));
      return playable ? playable.src : (list[0] && list[0].src) || "";
    }

    // The poster frame goes in first as a plain picture, so every card has something to show; the film replaces it once it can play.
    function adoptPoster(source, tryNo = 0) {
      if (source.tex || !source.posterUrl) return;
      const base = source.posterUrl.replace(/([?&])cors=\d+/, "");
      const url = withTry(base, tryNo % 5);
      loader.load(url, (tex) => {
        if (source.tex) { tex.dispose(); if (source.done) source.done(); return; }
        try {
          const pa = tex.image.width / tex.image.height;
          if (source.posterOwn) {
            source.aspect = pa;
          } else {
            // a stand-in picture: the card keeps a typical card shape and the picture is cropped to fill it
            const want = 0.8355;
            source.aspect = want;
            if (pa > want) { tex.repeat.x = want / pa; tex.offset.x = (1 - tex.repeat.x) / 2; }
            else { tex.repeat.y = pa / want; tex.offset.y = (1 - tex.repeat.y) / 2; }
          }
          measurePanel();
          tex.image = fitToPanel(tex.image);
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = true;
          tex.anisotropy = maxAnisotropy;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          source.tex = tex;
          source.isPoster = true;
          measurePanel();
          recomputeTotal();
          if (!userInteracted) {
            scroll = centerForIndex(0);
            target = scroll;
          }
        } catch (err) {
          console.warn("Glass Carousel: poster setup failed", err);
          source.tex = null;
        }
        if (source.done) source.done();
      }, undefined, () => {
        console.warn("Glass Carousel: poster failed to load", url);
        if (tryNo < 8) setTimeout(() => adoptPoster(source, tryNo + 1), 500 * Math.min(4, tryNo + 1));
        else if (source.done) source.done();
      });
    }

    function adoptVideo(source) {
      const url = pickVideoUrl(source.video);
      if (!url) {
        console.warn("Glass Carousel: no video source found for an item");
        return;
      }

      // a separate player just for the canvas, so Webflow's own video element is left alone
      const v = document.createElement("video");
      v.crossOrigin = "anonymous";
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.setAttribute("playsinline", "");
      v.preload = "auto";
      v.src = url;
      v.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;";
      wrapper.appendChild(v);
      source.player = v;

      // the original is hidden behind the canvas, so stop it decoding twice
      try { source.video.pause(); } catch {}

      v.addEventListener("loadeddata", () => {
        if (source.vdone) source.vdone();
        if (!v.videoWidth || (source.tex && !source.isPoster)) return;
        source.aspect = v.videoWidth / v.videoHeight;
        measurePanel();
        const tex = new THREE.VideoTexture(v);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        const poster = source.isPoster ? source.tex : null;
        source.tex = tex;
        if (poster) {
          // the film takes the card over from its poster frame
          source.isPoster = false;
          const si = sources.indexOf(source);
          pool.forEach((p) => { if (p.srcIndex === si) p.bound = false; });
          poster.dispose();
        }
        recomputeTotal();
        if (!userInteracted) {
          scroll = centerForIndex(0);
          target = scroll;
        }
      }, { once: true });

      v.addEventListener("error", () => {
        if (source.vdone) source.vdone();
        console.warn("Glass Carousel: video failed", url, v.error && v.error.code, v.error && v.error.message);
      });
      v.load();
    }

    // The pictures are fetched centre card first, then outward, three at a time: on a phone, nine large downloads started together
    // fight each other (and the rest of the page), and the cards the landing needs first could arrive last.
    function bindTextures() {
      const dist = (i) => Math.min(i, sources.length - i);
      const order = sources.map((_, i) => i).sort((a, b) => dist(a) - dist(b) || a - b);
      let next = 0;
      let inflight = 0;
      // phase 2: the films, two at a time and only once every picture and poster is in, so they never starve the landing
      const films = [];
      let vInflight = 0;
      const vPump = () => {
        while (vInflight < 2 && films.length) {
          const source = films.shift();
          vInflight++;
          let fin = false;
          const rel = () => {
            if (fin) return;
            fin = true;
            vInflight--;
            vPump();
          };
          source.vdone = rel;
          setTimeout(rel, 10000);
          adoptVideo(source);
        }
      };
      const pump = () => {
        while (inflight < 3 && next < order.length) {
          const source = sources[order[next++]];
          const isVideo = !!source.video;
          if (isVideo && !source.posterUrl) {
            films.push(source); // no poster frame to show first: the film is all there is
            continue;
          }
          if (!isVideo && !source.image) continue;
          if (!isVideo) source.image.loading = "eager";
          inflight++;
          let fin = false;
          const release = () => {
            if (fin) return;
            fin = true;
            inflight--;
            if (isVideo) films.push(source);
            pump();
          };
          source.done = release;
          setTimeout(release, 6000); // a request that stalls never holds its place in the queue
          if (isVideo) adoptPoster(source);
          else adoptTexture(source);
        }
        if (next >= order.length && inflight === 0) vPump();
      };
      pump();
    }

    // only videos that are on screen (or about to be) keep playing
    function updatePlayers(visible) {
      const now = performance.now();
      sources.forEach((s, i) => {
        const p = s.player;
        if (!p) return;
        const shouldPlay = inView && visible.has(i);
        if (shouldPlay && p.paused) {
          if (now - s.lastPlayTry > 1000) {
            s.lastPlayTry = now;
            p.play().catch(() => {});
          }
        } else if (!shouldPlay && !p.paused) {
          p.pause();
        }
      });
    }

    function measurePanel() {
      let widest = 1;
      for (let i = 0; i < sources.length; i++) widest = Math.max(widest, sources[i].aspect);
      const maxShare = narrow ? panelWidthMaxNarrow : panelWidthMax;
      panelH = Math.min(H * panelHeight, (W * maxShare) / widest);
    }
    measurePanel();

    function slotWidth(index) {
      return sources[index].aspect * panelH + panelGap;
    }

    let offsets = [];
    let totalWidth = 0;
    function recomputeTotal() {
      offsets = [];
      let acc = 0;
      for (let i = 0; i < sources.length; i++) {
        offsets.push(acc);
        acc += slotWidth(i);
      }
      totalWidth = acc;
    }
    recomputeTotal();

    function slotCenter(index) {
      return offsets[index] + slotWidth(index) / 2 - panelGap / 2;
    }

    function centerForIndex(index) {
      const loop = Math.floor(index / total);
      const s = ((index % total) + total) % total;
      return slotCenter(s) + loop * totalWidth;
    }

    function nearestIndex(value) {
      if (!totalWidth) return 0;
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < total; i++) {
        const center = slotCenter(i);
        const k = Math.round((value - center) / totalWidth);
        const dist = Math.abs(center + k * totalWidth - value);
        if (dist < bestDist) {
          bestDist = dist;
          best = i + k * total;
        }
      }
      return best;
    }

    function sourceIndex(value) {
      return ((nearestIndex(value) % total) + total) % total;
    }

    const cornerPx = (() => {
      const probe = document.createElement("div");
      probe.style.cssText = "position:absolute;visibility:hidden;width:var(--corner-radius--small, 0.25rem)";
      document.body.appendChild(probe);
      const px = probe.getBoundingClientRect().width || 4;
      probe.remove();
      return px;
    })();
    const panelGeometry = new THREE.PlaneGeometry(1, 1, 6, 36); // segmented so a card can ripple while it grows
    let parSmooth = 0.5;
    const rippleClock = { value: 0 };
    const parU = { value: new THREE.Vector2(1, 0) }; // x: zoom, y: vertical image offset (parallax inside each card)
    const scrollBend = (window.__sb = { value: 0 }); // smoothed page-scroll velocity, bends the cards' trailing edge
    const pool = [];
    for (let r = 0; r < repeats; r++) {
      for (let i = 0; i < total; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true });
        const ripU = { value: 0 };
        const phaseU = { value: 0 };
        // rounded corners using the site's "Corner Radius / Small" variable
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.uCornerPx = { value: cornerPx };
          sh.uniforms.uRip = ripU;
          sh.uniforms.uPh = phaseU;
          sh.uniforms.uRT = rippleClock;
          sh.uniforms.uSB = scrollBend;
          sh.uniforms.uPar = parU;
          sh.vertexShader = sh.vertexShader
            .replace("#include <common>", "#include <common>\nvarying vec2 vQ;\nvarying vec2 vSz;\nuniform float uRip;\nuniform float uPh;\nuniform float uRT;\nuniform float uSB;\nuniform vec2 uPar;")
            .replace("#include <uv_vertex>", `#include <uv_vertex>
              #ifdef USE_MAP
                vMapUv = (vMapUv - 0.5) / uPar.x + 0.5 + vec2(0.0, uPar.y);
              #endif`)
            .replace("#include <begin_vertex>", `#include <begin_vertex>
              vQ = uv;
              vSz = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
              // paper-like bend: the top of the sheet trails behind the bottom, bows to one side
              // (direction differs per card), overshoots once and settles. No travelling wave.
              float bw = uv.y * uv.y;
              transformed.x += uRip * 0.16 * bw * sin(uPh);
              transformed.x += uRip * 0.035 * sin(uv.y * 3.14159) * cos(uPh * 1.7);
              transformed.y -= abs(uRip) * 0.05 * bw;
              // scroll drag: the bottom edge bows inward (up) in the middle while scrolling down, outward when scrolling up (the canvas clips outward)
              // both edges pull inward (never outward, so the canvas can't clip them): the sheet pinches a little
              // in the middle, plus a wide slow wave that runs across all cards by world position
              float sb = abs(uSB);
              float wx = (modelMatrix * vec4(transformed, 1.0)).x;
              float wv = 0.5 + 0.5 * sin(wx * 0.0045 - uRT * 2.6);
              float pinch = sb * (0.022 * sin(uv.x * 3.14159) + 0.03 * wv);
              transformed.y -= pinch * uv.y * uv.y;
              transformed.y += pinch * (1.0 - uv.y) * (1.0 - uv.y);
            `);
          sh.fragmentShader = sh.fragmentShader
            .replace("#include <common>", "#include <common>\nuniform float uCornerPx;\nvarying vec2 vQ;\nvarying vec2 vSz;")
            .replace("#include <dithering_fragment>", `#include <dithering_fragment>
              vec2 hs = vSz * 0.5;
              vec2 qq = abs((vQ - 0.5) * vSz) - (hs - uCornerPx);
              float dd = length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - uCornerPx;
              gl_FragColor.a *= 1.0 - smoothstep(-0.75, 0.75, dd);`);
        };
        const mesh = new THREE.Mesh(panelGeometry, mat);
        mesh.visible = false;
        scene.add(mesh);
        pool.push({ mesh, mat, srcIndex: i, bound: false, ripU, phaseU });
      }
    }

    let scroll = centerForIndex(0);
    let target = scroll;
    let userInteracted = false;
    let velocity = 0;
    let prevScroll = 0;
    let scrollEnergy = 0;
    let lastInput = performance.now();
    let lastFrame = performance.now();
    let snapped = false;
    let lastCenter = -1;
    let inView = true;

    // ---- optional intro, opt in with data-glass-intro on the wrapper (three beats) ----
    let introSeen = false;
    try { introSeen = sessionStorage.getItem("v2-intro-seen") === "1" && !document.querySelector("[data-v2-title]"); } catch (e) {} // Home V2 plays its intro on every visit
    const introMode = wrapper.hasAttribute("data-glass-intro") && !introSeen;
    // Home V2 hero: the section is as tall as the viewport allows (--v2-car-final), the canvas keeps that
    // size and hangs from the bottom, and the section itself grows during the intro (--v2-car-h)
    const v2Hero = wrapper.hasAttribute("data-glass-intro") && !!document.querySelector("[data-v2-title]");
    const growMode = v2Hero && introMode;
    if (v2Hero) {
      wrapper.style.setProperty("height", "var(--v2-car-h, var(--v2-car-final, 492px))", "important"); // the Webflow class sets its height with !important
      wrapper.style.transition = "none";
      mount.style.cssText += ";position:absolute;left:0;bottom:0;top:auto;width:100%;height:var(--v2-car-final, 492px)";
    }
    const introState = { p: introMode ? 0 : 1 };
    // landing timeline in seconds: beat 1 rise 0 to 0.8, pause 0.35, beat 2 (title) 1.15 to 2.05, pause 0.35, beat 3 (growth) 2.4 to 3.7
    const T_BEAT2 = 1.15;
    const T_BEAT3 = 1.9;
    const T_GROW = 1.3;
    const INTRO_SECONDS = growMode ? T_BEAT3 + T_GROW + 0.03 : 2.6;
    let settleFrames = 0;
    let introStarted = !introMode;
    let introDone = !introMode;
    let introBeat = 0;
    const introBorn = performance.now();
    const clamp01 = (v) => Math.min(1, Math.max(0, v));
    const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
    const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

    function introEvent(beat) {
      if (beat <= introBeat) return;
      introBeat = beat;
      wrapper.setAttribute("data-glass-beat", String(beat)); // lets the hero script catch up if it starts after the landing did
      wrapper.dispatchEvent(new CustomEvent("glassintro", { detail: { beat } }));
    }

    function maybeStartIntro(now) {
      if (introStarted) return;
      const waited = now - introBorn;
      const heroReady = !!sources[0].tex;
      const allReady = sources.every((s) => s.tex);
      if (growMode && allReady && ++settleFrames < 20) return; // let the first frames (texture uploads) pass before the intro clock starts
      // the landing needs every picture ready, otherwise cards pop in grey in random order
      if (!(allReady || (growMode ? waited > 14000 : (heroReady && waited > 2500) || waited > 6000))) return;
      introStarted = true;
      window.__heroGlStarted = true; // the rest of the page's WebGL (closing section) waits for this, so the landing's pictures get the bandwidth
      window.dispatchEvent(new Event("heroglstart"));
      const delay = parseFloat(wrapper.getAttribute("data-glass-intro-delay")) || (growMode ? 0.35 : 0.2);
      gsap.to(introState, {
        p: 1,
        duration: INTRO_SECONDS,
        delay,
        ease: "none",
        onStart: () => introEvent(1),
        onUpdate: () => {
          if (growMode) {
            const t = introState.p * INTRO_SECONDS;
            if (t >= T_BEAT2) introEvent(2); // beat 2 after a pause
            if (t >= T_BEAT3) introEvent(3); // beat 3 after another pause
            if (t >= T_BEAT3 + T_GROW) introEvent(4);
          } else {
            if (introState.p >= 0.16) introEvent(2);
            if (introState.p >= 0.5) introEvent(3);
          }
        },
        onComplete: () => {
          introState.p = 1;
          introEvent(3);
          introEvent(4);
          try { sessionStorage.setItem("v2-intro-seen", "1"); } catch (e) {}
        },
      });
    }

    // seconds to wait before the caption shows, so it lands with the third beat
    function introHold() {
      if (!introMode || introState.p >= 0.5) return 0;
      return introStarted ? (0.5 - introState.p) * INTRO_SECONDS : 1.4;
    }

    // beat 1: the lens starts strongly bent and settles flat
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    const easeInOutQuart = (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);
    const GROW_SPAN = 0.72; // share of the growth each card takes, the rest is the stagger between cards
    const GROW_STAGGER = 0.047; // delay per card away from the centre
    const STRIP = window.__glRipple && innerWidth < 768 ? 0.27 : 0.37; // the strip is this share of the final carousel height (phone mockup: about 90px)
    function growState() {
      const g = clamp01((introState.p * INTRO_SECONDS - T_BEAT3) / T_GROW);
      // gE follows the first card (it grows first), so the title is always pushed by the tallest card
      return { gRaw: g, gE: easeOutQuart(clamp01(g / GROW_SPAN)) };
    }
    function applyGrowVars() {
      const root = document.documentElement;
      if (!growMode || introState.p >= 1) {
        // the page head holds the strip height as the starting value, so the end state is set explicitly
        root.style.setProperty("--v2-car-h", "var(--v2-car-final, 492px)");
        root.style.removeProperty("--v2-grow");
        return;
      }
      const { gE } = growState();
      root.style.setProperty("--v2-car-h", (H * (STRIP + (1 - STRIP) * gE)).toFixed(1) + "px");
      root.style.setProperty("--v2-grow", gE.toFixed(4));
    }
    function applyIntroLens() {
      if (growMode) {
        // no distortion on the small strip: the lens opens up only as the cards become big
        const { gE } = growState();
        const curH = H * (STRIP + (1 - STRIP) * gE);
        const e = Math.max(0.001, Math.pow(gE, 1.5)); // the lens opens together with the cards
        lensUniforms.uCenter.value.set(0.5, curH / 2 / H);
        lensUniforms.uSizeX.value = (narrow ? lensWidthNarrow : lensWidth) * (W / H) * e;
        lensUniforms.uSizeY.value = (narrow ? lensHeightNarrow : lensHeight) * (W / H) * e;
        // while the cards grow the glass bends harder, a wave that peaks halfway and settles to the resting look
        const bump = Math.sin(Math.PI * clamp01(growState().gRaw));
        lensUniforms.uZoom.value = (narrow ? lensZoomNarrow : lensZoom) * (1 + 1.1 * bump);
        lensUniforms.uRimTangential.value = (narrow ? lensRimWaveNarrow : lensRimWave) * (1 + 1.1 * bump);
        return;
      }
      const k = 1 - easeOutExpo(clamp01(introState.p / 0.55));
      lensUniforms.uZoom.value = (narrow ? lensZoomNarrow : lensZoom) * (1 + 3.4 * k);
      lensUniforms.uDispersion.value = lensDispersion * (1 + 9 * k);
      lensUniforms.uRimTangential.value = (narrow ? lensRimWaveNarrow : lensRimWave) * (1 + 2.4 * k);
    }

    const dpr = renderer.getPixelRatio() || 1;
    const bufferW = () => Math.max(1, Math.round(W * dpr * rtQuality));
    const bufferH = () => Math.max(1, Math.round(H * dpr * rtQuality));
    let rt = new THREE.WebGLRenderTarget(bufferW(), bufferH(), { samples: 4 });
    const lensScene = new THREE.Scene();
    const lensCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const lensUniforms = {
      uTex: { value: rt.texture },
      uRes: { value: new THREE.Vector2(bufferW(), bufferH()) },
      uCenter: { value: new THREE.Vector2(0.5, 0.5) },
      uSizeX: { value: (narrow ? lensWidthNarrow : lensWidth) * (W / H) },
      uSizeY: { value: (narrow ? lensHeightNarrow : lensHeight) * (W / H) },
      uRotation: { value: ((narrow ? lensRotationNarrow : lensRotation) * Math.PI) / 180 },
      uAspect: { value: W / H },
      uZoom: { value: narrow ? lensZoomNarrow : lensZoom },
      uDispersion: { value: lensDispersion },
      uGlow: { value: lensGlow },
      uWhiteGlow: { value: lensNova },
      uNovaSize: { value: lensNovaSize },
      uBlueRing: { value: lensRing },
      uRingRadius: { value: lensRingRadius },
      uRingWidth: { value: lensRingWidth },
      uShimmer: { value: lensShimmer ? 1 : 0 },
      uShimmerFreq: { value: lensShimmerFreq },
      uShimmerSpeed: { value: lensShimmerSpeed },
      uShimmerDepth: { value: lensShimmerDepth },
      uTime: { value: 0 },
      uRimStart: { value: narrow ? lensRimStartNarrow : lensRimStart },
      uRimTangential: { value: narrow ? lensRimWaveNarrow : lensRimWave },
      uRimFreq1: { value: lensRimFreq1 },
      uRimFreq2: { value: lensRimFreq2 },
      uBlueColor: { value: new THREE.Color(lensColor) },
      uRimLine: { value: lensRimLine },
      uRimLinePos: { value: lensRimLinePos },
      uRimLineWidth: { value: lensRimLineWidth },
      uVignette: { value: lensVignette },
      uVignetteSize: { value: lensVignetteSize },
      uSamples: { value: lensSamples },
    };
    const lensMat = new THREE.ShaderMaterial({ uniforms: lensUniforms, vertexShader, fragmentShader });
    const lensQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lensMat);
    lensScene.add(lensQuad);

    function applyLook() {
      renderer.setClearColor(new THREE.Color(backgroundOf(wrapper)), 1);
      const active = sourceIndex(scroll);
      measurePanel();
      recomputeTotal();
      scroll = centerForIndex(active);
      target = scroll;
      lensUniforms.uAspect.value = W / H;
      lensUniforms.uSizeX.value = (narrow ? lensWidthNarrow : lensWidth) * (W / H);
      lensUniforms.uSizeY.value = (narrow ? lensHeightNarrow : lensHeight) * (W / H);
      lensUniforms.uRotation.value = ((narrow ? lensRotationNarrow : lensRotation) * Math.PI) / 180;
      lensUniforms.uZoom.value = narrow ? lensZoomNarrow : lensZoom;
      lensUniforms.uRimTangential.value = narrow ? lensRimWaveNarrow : lensRimWave;
      lensUniforms.uRimStart.value = narrow ? lensRimStartNarrow : lensRimStart;
    }

    let panelRects = [];
    let centeredPanel = null;

    function layout() {
      panelRects = [];
      centeredPanel = null;
      let centeredDist = Infinity;
      const half = W / 2;
      const buffer = panelH;
      const visibleSrc = new Set();
      const gl = growMode && introState.p < 1 ? growState() : null;
      const sG = 1;
      // landing: every card is laid out one after the other with the real gap between neighbours,
      // so the gap stays constant while the cards grow (card 0 stays at the centre)
      const glMap = new Map();
      if (gl) {
        const avgSlot = totalWidth / total;
        const giOf = (g) => {
          const rank = Math.min(Math.abs(g), 6);
          return easeOutQuart(clamp01((gl.gRaw - rank * GROW_STAGGER) / GROW_SPAN));
        };
        const growOf = (g) => STRIP + (1 - STRIP) * giOf(g);
        const wOf = (g) => {
          const idx = ((g % total) + total) % total;
          return sources[idx].aspect * panelH * growOf(g);
        };
        const G = total * 2;
        glMap.set(0, { pos: 0, s: growOf(0), gi: giOf(0) });
        for (let g = 1; g <= G; g++) {
          const prev = glMap.get(g - 1);
          glMap.set(g, { pos: prev.pos + wOf(g - 1) / 2 + panelGap + wOf(g) / 2, s: growOf(g), gi: giOf(g) });
        }
        for (let g = -1; g >= -G; g--) {
          const prev = glMap.get(g + 1);
          glMap.set(g, { pos: prev.pos - wOf(g + 1) / 2 - panelGap - wOf(g) / 2, s: growOf(g), gi: giOf(g) });
        }
        glMap.avgSlot = avgSlot;
      }

      pool.forEach((p, poolIdx) => {
        const rep = Math.floor(poolIdx / total);
        const i = p.srcIndex;
        const src = sources[i];

        let x = slotCenter(i) - scroll;
        x = ((x % totalWidth) + totalWidth) % totalWidth;
        x += (rep - Math.floor(repeats / 2)) * totalWidth;
        if (x > half + totalWidth) x -= totalWidth * repeats;

        const centerX = x;
        let glCard = null;
        let glG = 0;
        if (gl) {
          glG = i + total * Math.round((x + scroll - slotCenter(i)) / totalWidth);
          glCard = glMap.get(glG);
          if (!glCard || Math.abs(glCard.pos) > half + panelH) {
            p.mesh.visible = false;
            return;
          }
        } else {
          const cullK = introState.p < 1 ? 2.2 : 1; // during the intro, cards beyond the edges join the fan
          if (centerX < (-half - buffer) * cullK || centerX > (half + buffer) * cullK) {
            p.mesh.visible = false;
            return;
          }
        }

        visibleSrc.add(i);
        // a card whose picture has not arrived is not drawn (no grey placeholder): it joins as soon as its texture is there
        if (!src.tex) {
          p.mesh.visible = false;
          return;
        }

        const shrink = 1 - shrinkAmount * scrollEnergy;
        let h = panelH * shrink;
        let w = src.aspect * panelH * shrink;
        let px = centerX;
        let py = 0;
        let pz = 0;
        let rz = 0;

        if (gl) {
          // landing: a strip of small cards rises from the bottom edge (centre first), then every card grows up out of it
          const dist = Math.min(1.5, Math.abs(glG) / Math.max(1, half / (glMap.avgSlot * STRIP)));
          const delay = 0.27 * Math.pow(dist, 1.2); // seconds: the further from the centre, the later
          const local = clamp01((introState.p * INTRO_SECONDS - 0.03 - delay) / 0.5);
          const eR = easeOutCubic(local);
          h *= glCard.s;
          w *= glCard.s;
          px = glCard.pos;
          py = -H / 2 + h / 2 - (1 - eR) * (h + 14);
        } else if (introState.p < 1) {
          const hero = Math.abs(centerX) < slotWidth(i) / 2;
          if (hero) {
            // beat 1: the first image arrives on its own
            const s = 0.45 + 0.55 * easeOutExpo(clamp01(introState.p / 0.2));
            w *= s;
            h *= s;
          } else {
            // beat 2: the cards fan out from behind it one after another, like a hand of cards
            const steps = Math.abs(centerX) / Math.max(1, slotWidth(i));
            const rank = Math.min(steps, 9);
            const local = clamp01((introState.p - 0.1 - rank * 0.045) / 0.34);
            if (local <= 0) {
              p.mesh.visible = false;
              return;
            }
            const e2 = easeOutExpo(local);
            px = centerX * e2 * (0.5 + 0.5 * e2); // bunched at first, then the hand opens
            rz = (1 - e2) * (centerX > 0 ? -1 : 1) * 0.42;
            const s = 0.55 + 0.45 * e2;
            w *= s;
            h *= s;
            pz = -Math.min(40, Math.abs(centerX) / 20);
          }
        }

        if (src.tex && !p.bound) {
          p.mat.map = src.tex;
          p.mat.color.set(0xffffff);
          p.mat.needsUpdate = true;
          p.bound = true;
        }

        // sheet ripple while this card grows (only on pages that opt in), each card on its own phase
        if (gl && glCard && window.__glRipple) {
          const gi = glCard.gi;
          p.ripU.value = Math.min(1, gi * 10) * (1 - gi) * Math.exp(-2 * gi) * Math.cos(gi * 8) * 1.6;
          p.phaseU.value = glG * 2.3 + 0.8;
        } else if (p.ripU.value !== 0) {
          p.ripU.value = 0;
        }
        p.mesh.visible = true;
        p.mesh.position.set(px, py, pz);
        p.mesh.rotation.z = rz;
        p.mesh.scale.set(w, h, 1);

        const sx = px + W / 2;
        const sy = H / 2 - py;
        panelRects.push({
          left: sx - w / 2,
          right: sx + w / 2,
          top: sy - h / 2,
          bottom: sy + h / 2,
          poolIdx,
          srcIndex: i,
          centerX,
        });

        if (Math.abs(centerX) < centeredDist) {
          centeredDist = Math.abs(centerX);
          centeredPanel = { srcIndex: i, poolIdx };
        }
      });

      updatePlayers(visibleSrc);
    }

    const el = mount;
    wrapper.setAttribute("data-glass-carousel-wheel", wheel);

    function rectOf(px, py) {
      const bounds = el.getBoundingClientRect();
      const x = px - bounds.left;
      const y = py - bounds.top;
      for (let i = 0; i < panelRects.length; i++) {
        const r = panelRects[i];
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return r;
      }
      return null;
    }

    let dragging = false;
    let dragPointerId = null;
    let dragLastX = 0;
    let dragDist = 0;
    let dragVel = 0;
    let dragMoveT = 0;
    let suppressClick = false;
    let dragPointerType = "mouse";
    let lastPointerX = NaN;
    let lastPointerY = NaN;
    let pointerInside = false;
    let lastPointerType = "mouse";

    let pointerState = "";

    function setPointer(v) {
      if (v === pointerState) return;
      pointerState = v;
      wrapper.setAttribute("data-glass-carousel-pointer", v);
    }

    function setHover(on) {
      setPointer(dragging ? "grabbing" : on ? "grab" : "");
    }

    function refreshHover() {
      if (!pointerInside || lastPointerType !== "mouse") return;
      if (!Number.isFinite(lastPointerX)) return;
      setHover(rectOf(lastPointerX, lastPointerY) !== null);
    }

    function onWheel(e) {
      if (wheel === "off") return;
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (wheel === "horizontal" && !sideways) return;
      e.preventDefault();
      userInteracted = true;
      target += (sideways ? e.deltaX : e.deltaY) * wheelSpeed;
      lastInput = performance.now();
      snapped = false;
    }

    function onPointerDown(e) {
      suppressClick = false;
      if (dragging) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      dragging = true;
      dragPointerId = e.pointerId;
      dragPointerType = e.pointerType || "mouse";
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      dragLastX = e.clientX;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      dragDist = 0;
      dragVel = 0;
      dragMoveT = performance.now();
      setHover(false);
      velocity = 0;
      userInteracted = true;
      snapped = false;
      lastInput = dragMoveT;
    }

    function onPointerMove(e) {
      if (dragging && e.pointerId === dragPointerId) {
        const sens = dragPointerType === "mouse" ? dragSpeed : touchSpeed;
        const dx = e.clientX - dragLastX;
        dragLastX = e.clientX;
        dragDist += Math.abs(dx);
        target -= dx * sens;
        dragVel = dragVel * 0.6 + -dx * sens * 0.4;
        dragMoveT = performance.now();
        lastInput = dragMoveT;
        snapped = false;
      }
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      lastPointerType = e.pointerType || "mouse";
      pointerInside = true;
      if (e.pointerType !== "mouse") return;
      setHover(rectOf(e.clientX, e.clientY) !== null);
    }

    function onPointerUp(e) {
      if (!dragging) return;
      if (e && dragPointerId !== null && e.pointerId !== dragPointerId) return;
      dragging = false;
      if (dragPointerId !== null) {
        try {
          el.releasePointerCapture(dragPointerId);
        } catch {}
        dragPointerId = null;
      }
      velocity = performance.now() - dragMoveT > flickIdle ? 0 : dragVel;
      dragVel = 0;
      lastInput = performance.now();
      snapped = false;
      suppressClick = dragDist > (dragPointerType === "mouse" ? clickSlop : touchClickSlop);
      if (dragPointerType === "mouse") setHover(rectOf(lastPointerX, lastPointerY) !== null);
      else setHover(false);
    }

    function onEnter(e) {
      pointerInside = true;
      lastPointerType = e.pointerType || "mouse";
    }

    function onLeave() {
      pointerInside = false;
      setHover(false);
    }

    function onClick(e) {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      const hit = rectOf(e.clientX, e.clientY);
      if (!hit) return;
      if (centeredPanel && hit.poolIdx === centeredPanel.poolIdx) {
        followLink(hit.srcIndex, e);
        return;
      }
      userInteracted = true;
      lastInput = performance.now();
      velocity = 0;
      target = centerForIndex(nearestIndex(scroll + hit.centerX));
      snapped = true;
      setHover(false);
    }

    function followLink(srcIndex, e) {
      const item = items[srcIndex];
      const link = item && (item.matches("a[href]") ? item : item.querySelector("a[href]"));
      if (!link) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || link.target === "_blank") {
        window.open(link.href, link.target || "_blank", "noopener");
        return;
      }
      link.click();
    }

    function showActive(index) {
      if (counterEl) {
        counterEl.textContent = `${String(index + 1).padStart(2, "0")}/${String(total).padStart(2, "0")}`;
      }
      const content = items[index].querySelector("[data-glass-carousel-content]");
      if (captionEl && content) {
        captionEl.replaceChildren(content.cloneNode(true));
        gsap.fromTo(captionEl, { yPercent: 25, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.4, ease: "power3.out", delay: introHold() });
      }
    }

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerUp);
    el.addEventListener("pointerenter", onEnter);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("click", onClick);

    // autoplay and videos only run while the section is on screen
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
    });
    visibilityObserver.observe(wrapper);

    let raf = 0;
    function tick() {
      if (!wrapper.isConnected) return destroy();

      const now = performance.now();
      const dt = Math.min(3, (now - lastFrame) / 16.667); // 1 = one frame at 60fps
      lastFrame = now;

      if (!dragging) {
        target += velocity;
        velocity *= friction;
        if (Math.abs(velocity) < 0.05) velocity = 0;

        const idleTime = now - lastInput;
        const hoverPaused = autoplayPauseOnHover && pointerInside && lastPointerType === "mouse";

        if (autoplay && inView && velocity === 0 && idleTime > autoplayDelay && !hoverPaused) {
          target += autoplaySpeed * dt;
          snapped = false;
        } else if (!snapped && velocity === 0 && idleTime > snapIdle) {
          target = centerForIndex(nearestIndex(scroll));
          snapped = true;
        }
      }

      const follow = dragging && dragPointerType !== "mouse"
        ? touchEase
        : snapped
          ? snapEase
          : ease;
      scroll += (target - scroll) * follow;

      const ci = sourceIndex(scroll);
      if (ci !== lastCenter) {
        lastCenter = ci;
        showActive(ci);
      }

      const rawSpeed = scroll - prevScroll;
      prevScroll = scroll;
      const norm = Math.min(1, Math.abs(rawSpeed) / Math.max(1, shrinkMax));
      const k = norm > scrollEnergy ? shrinkAttack : shrinkDecay;
      scrollEnergy += (norm - scrollEnergy) * k;

      if (!introDone) {
        maybeStartIntro(now);
        lastInput = now; // no drifting until the intro is over
        applyIntroLens();
        applyGrowVars();
        if (introState.p >= 1) {
          introDone = true;
          lastInput = now - (autoplayDelay - 500); // drifting starts 0.5s after the intro
          lensUniforms.uCenter.value.set(0.5, 0.5);
          lensUniforms.uSizeX.value = (narrow ? lensWidthNarrow : lensWidth) * (W / H);
          lensUniforms.uSizeY.value = (narrow ? lensHeightNarrow : lensHeight) * (W / H);
        }
      }

      layout();
      refreshHover();

      lensUniforms.uTime.value = performance.now() * 0.001;
      rippleClock.value = performance.now() * 0.001;
      // no parallax inside the hero cards: the picture fills each card at its natural size (parU stays at zoom 1, no offset)
      {
        const v = window.__glRipple && window.__lenis ? window.__lenis.velocity || 0 : 0;
        const tgt = Math.max(-1, Math.min(1, v / 11));
        scrollBend.value += (tgt - scrollBend.value) * 0.2;
        if (Math.abs(scrollBend.value) < 0.001) scrollBend.value = 0;
      }

      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(lensScene, lensCam);

      raf = requestAnimationFrame(tick);
    }

    function onResize() {
      const nextW = mount.clientWidth;
      const nextH = mount.clientHeight;
      if (!nextW || !nextH) return;
      W = nextW;
      H = nextH;
      renderer.setSize(W, H, false);
      camera.left = -W / 2;
      camera.right = W / 2;
      camera.top = H / 2;
      camera.bottom = -H / 2;
      camera.updateProjectionMatrix();
      rt.setSize(bufferW(), bufferH());
      lensUniforms.uRes.value.set(bufferW(), bufferH());
      narrow = W < narrowBreakpoint;
      applyLook();
    }

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);

    // the hero restyles the canvas box above, after W / H were first measured: measure again now, so the first frame is already the right size
    // (waiting for the ResizeObserver let one frame through with the small cards in the middle of the screen)
    if (v2Hero) onResize();
    wrapper.setAttribute("data-glass-carousel", "canvas");
    // the GPU can drop the canvas (low memory, tab in the background): everything is bound again once it is back
    mount.addEventListener("webglcontextlost", (e) => e.preventDefault(), false);
    mount.addEventListener("webglcontextrestored", () => {
      pool.forEach((p) => (p.bound = false));
      sources.forEach((src) => {
        if (src.tex) src.tex.needsUpdate = true;
      });
    }, false);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return;
      sources.forEach((src) => {
        if (src.image && !src.tex) adoptTexture(src, (src.tryNo || 0) + 1);
        else if (src.video && src.posterUrl && !src.tex) adoptPoster(src, 1);
      });
    });
    bindTextures();
    // watchdog: a picture that has neither loaded nor failed after a while (a stalled request) is asked for again, so no card stays grey
    let watchRuns = 0;
    const watchdog = setInterval(() => {
      if (++watchRuns > 24) { clearInterval(watchdog); return; }
      const now = performance.now();
      sources.forEach((src) => {
        if (src.image && !src.tex && now - (src.busyAt || 0) > 5000) adoptTexture(src, (src.tryNo || 0) + 1);
      });
    }, 2500);
    showActive(0);
    applyGrowVars();
    tick();

    function destroy() {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerUp);
      el.removeEventListener("pointerenter", onEnter);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("click", onClick);
      sources.forEach((s) => {
        if (s.player) {
          s.player.pause();
          s.player.removeAttribute("src");
          s.player.load();
          s.player.remove();
        }
      });
      renderer.dispose();
      rt.dispose();
      lensQuad.geometry.dispose();
      lensMat.dispose();
      panelGeometry.dispose();
      pool.forEach((p) => p.mat.dispose());
      sources.forEach((s) => {
        if (s.tex) s.tex.dispose();
      });
      wrapper.setAttribute("data-glass-carousel", "");
    }

    return { destroy };
  }

  const instances = [];
  const mm = gsap.matchMedia();

  mm.add("(prefers-reduced-motion: no-preference)", () => {
    wrappers.forEach((wrapper) => {
      const instance = setupInstance(wrapper);
      if (instance) instances.push(instance);
    });

    return () => {
      instances.forEach((instance) => instance.destroy());
      instances.length = 0;
    };
  });
}
// =====================================================
// Bio paragraph: scroll-driven underline + image swap
// =====================================================
function initBioScroll() {
  const wraps = document.querySelectorAll(".home-bio-wrap");
  if (!wraps.length) return;

  gsap.registerPlugin(ScrollTrigger);

  // ================= SETTINGS =================
  const MARKERS = false; // true to see the start/end lines while tuning

  // start / end: where the paragraph's top/bottom meets the screen ("top 50%" = halfway down the viewport)
  // in:  [from, to] = scroll progress (0-1) where the underline draws in
  // out: [from, to] = where it retracts (leave out = stays underlined)
  // image: how far through the draw-in the image swaps (0 = start, 1 = end)

  const DESKTOP = {
    start: "top 50%",
    end: "bottom 18%",
    spans: {
      "1": { in: [0.05, 0.30], out: [0.50, 0.65], image: 0.5 },
      "2": { in: [0.50, 0.75], image: 0.5 },
    },
  };

  const MOBILE = {
    start: "top 50%",
    end: "bottom 20%",
    spans: {
      "1": { in: [0.05, 0.30], out: [0.50, 0.65], image: 0.5 },
      "2": { in: [0.50, 0.75], image: 0.5 },
    },
  };
  // ============================================

  const HIDDEN = "inset(100% 0% 0% 0%)"; // wipes up from the bottom
  const SHOWN = "inset(0% 0% 0% 0%)";
  const clamp = (v) => Math.min(1, Math.max(0, v));

  // the span number comes from data-bio-link, or from the is--1 / is--2 class if attributes aren't available
  const keyOf = (el) =>
    el.dataset.bioLink ||
    (el.classList.contains("is--2") ? "2" : el.classList.contains("is--1") ? "1" : null);

  const getPieces = (wrap) =>
    Array.from(new Set(wrap.querySelectorAll(".home-bio-span, [data-bio-link]"))).filter(
      (el) => keyOf(el) !== null
    );

  const controllers = Array.from(wraps).map((wrap) => {
    const images = Array.from(wrap.querySelectorAll("[data-bio-image]"));
    const byKey = (key) => images.find((img) => img.dataset.bioImage === key);
    let current = "0";
    let z = 1;

    gsap.set(images, { clipPath: HIDDEN, zIndex: 0 });
    if (byKey("0")) gsap.set(byKey("0"), { clipPath: SHOWN, zIndex: 1 });

    function setImage(key) {
      if (key === current) return;
      const next = byKey(key);
      if (!next) return;
      current = key;

      const inner = next.querySelector("img");
      gsap.killTweensOf(next);
      if (inner) gsap.killTweensOf(inner);

      gsap.set(next, { zIndex: ++z, clipPath: HIDDEN });
      gsap.to(next, {
        clipPath: SHOWN,
        duration: 0.8,
        ease: "power4.inOut",
        onComplete: () => {
          if (current !== key) return; // a newer swap is running
          images.forEach((img) => {
            if (img !== next) {
              gsap.killTweensOf(img);
              gsap.set(img, { clipPath: HIDDEN });
            }
          });
        },
      });
      if (inner) {
        gsap.fromTo(inner, { scale: 1.25 }, { scale: 1, duration: 1.2, ease: "power3.out" });
      }
    }

    return { wrap, setImage };
  });

  function makeUpdate(wrap, setImage, cfg) {
    const keys = Object.keys(cfg.spans);

    return (p) => {
      // look the pieces up every time so a SplitText re-split never leaves stale references
      const all = getPieces(wrap);
      let active = "0";

      keys.forEach((key) => {
        const s = cfg.spans[key];
        const [inFrom, inTo] = s.in;
        const inLocal = clamp((p - inFrom) / (inTo - inFrom));
        const outLocal = s.out ? clamp((p - s.out[0]) / (s.out[1] - s.out[0])) : 0;
        const fill = inLocal * (1 - outLocal);
        const retracting = outLocal > 0;

        const pieces = all.filter((el) => keyOf(el) === key);
        const widths = pieces.map((el) => el.getBoundingClientRect().width || 1);
        const total = widths.reduce((a, b) => a + b, 0);

        if (!retracting) {
          // drawing in: anchored left, first line then second line
          let before = 0;
          pieces.forEach((el, i) => {
            el.style.setProperty("--pos", "0%");
            el.style.setProperty("--draw", clamp((fill * total - before) / widths[i]));
            before += widths[i];
          });
        } else {
          // retracting: anchored right, so it shrinks toward the right
          let after = 0;
          for (let i = pieces.length - 1; i >= 0; i--) {
            pieces[i].style.setProperty("--pos", "100%");
            pieces[i].style.setProperty("--draw", clamp((fill * total - after) / widths[i]));
            after += widths[i];
          }
        }

        const swapAt = inFrom + (inTo - inFrom) * (s.image ?? 0.5);
        if (p >= swapAt) active = key;
      });

      setImage(active);
    };
  }

  const mm = gsap.matchMedia();

  mm.add({ desktop: "(min-width: 768px)", mobile: "(max-width: 767px)" },
    (context) => {
      const cfg = context.conditions.mobile ? MOBILE : DESKTOP;

      controllers.forEach(({ wrap, setImage }) => {
        const update = makeUpdate(wrap, setImage, cfg);
        const trigger = wrap.querySelector("[data-bio-trigger]") || wrap;

        ScrollTrigger.create({
          trigger,
          start: cfg.start,
          end: cfg.end,
          markers: MARKERS,
          onUpdate: (self) => update(self.progress),
          onRefresh: (self) => update(self.progress),
        });
      });

      return () => {
        controllers.forEach(({ wrap, setImage }) => {
          getPieces(wrap).forEach((el) => {
            el.style.removeProperty("--draw");
            el.style.removeProperty("--pos");
          });
          setImage("0");
        });
      };
    }
  );
}

// =====================================================
// Showreel (desktop/mobile sources, play/pause button)
// =====================================================
function initShowreel() {
  document.querySelectorAll("[data-showreel]").forEach((root) => {
    const video = root.querySelector("video");
    const btn = root.querySelector("[data-showreel-toggle]");
    if (!video || !btn) return;

    const mobile = window.matchMedia("(max-width: 767px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    // inside the collage the film plays from the start (it is drawn in WebGL on the card); only the play button waits for the open frame
    const gated = !!root.closest("[data-v2-reel]");
    let userPaused = reduced.matches; // reduced motion = start paused
    let inView = false;
    const gateOpen = () => true;

    video.muted = true;

    const setState = () => {
      if (video.paused && !userPaused && !inView)
        return; // paused only because it scrolled away
      const playing = !video.paused;
      root.dataset.state = playing ? "playing" : "paused";
      btn.setAttribute("aria-label", playing ? "Pause showreel" : "Play showreel");
    };

    const loadSource = () => {
      const isMobile = mobile.matches;
      const src = isMobile ? video.dataset.srcMobile : video.dataset.srcDesktop;
      const poster = isMobile ? video.dataset.posterMobile : video.dataset.posterDesktop;

      if (poster) video.poster = poster;
      if (video.getAttribute("src") === src) return;

      video.src = src;
      video.load();
      if (inView && gateOpen() && !userPaused) video.play().catch(() => {});
    };

    const sync = () => {
      if (inView && gateOpen() && !userPaused) video.play().catch(() => {});
      else video.pause();
    };
    root.addEventListener("showreelgate", sync);

    video.addEventListener("play", setState);
    video.addEventListener("pause", setState);

    btn.addEventListener("click", () => {
      if (video.paused) {
        userPaused = false;
        video.play().catch(() => {});
      } else {
        userPaused = true;
        video.pause();
      }
    });

    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }, { threshold: 0.25 }).observe(root);

    mobile.addEventListener("change", loadSource);
    loadSource();
    setState();
  });
}

// =====================================================
// Projects cards hover
// =====================================================

function initCardVideos() {
  if (!window.matchMedia("(hover: hover)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (window.__cardVideosBound) return; // listeners are attached once, so a page transition never stacks them
  window.__cardVideosBound = true;

  const getVideo = (card) => card.querySelector("video[data-card-video]");

  const getSrc = (card, video) => {
    if (video.dataset.src) return video.dataset.src.trim();
    const holder = card.querySelector("[data-card-video-src]");
    return holder ? holder.textContent.trim() : "";
  };

  document.addEventListener("mouseover", (e) => {
    const card = e.target.closest("[data-card]");
    if (!card || (e.relatedTarget && card.contains(e.relatedTarget))) return;
    const video = getVideo(card);
    if (!video) return;

    video.muted = true;
    if (!video.getAttribute("src")) {
      const src = getSrc(card, video);
      if (!src) return;
      video.src = src;
    }
    video.currentTime = 0;
    video.play().catch(() => {});
  });

  document.addEventListener("mouseout", (e) => {
    const card = e.target.closest("[data-card]");
    if (!card || (e.relatedTarget && card.contains(e.relatedTarget))) return;
    const video = getVideo(card);
    if (video) video.pause();
  });
}

// =====================================================
// Navigation Menu
// =====================================================
function initScalingHamburgerNavigation() {
  // Toggle Navigation
  document.querySelectorAll('[data-navigation-toggle="toggle"]').forEach(toggleBtn => {
    toggleBtn.addEventListener('click', () => {
      const navStatusEl = document.querySelector('[data-navigation-status]');
      if (!navStatusEl) return;
      if (navStatusEl.getAttribute('data-navigation-status') === 'not-active') {
        navStatusEl.setAttribute('data-navigation-status', 'active');
        // If you use Lenis you can 'stop' Lenis here: Example Lenis.stop();
      } else {
        navStatusEl.setAttribute('data-navigation-status', 'not-active');
        // If you use Lenis you can 'start' Lenis here: Example Lenis.start();
      }
    });
  });

  // Close Navigation
  document.querySelectorAll('[data-navigation-toggle="close"]').forEach(closeBtn => {
    closeBtn.addEventListener('click', () => {
      const navStatusEl = document.querySelector('[data-navigation-status]');
      if (!navStatusEl) return;
      navStatusEl.setAttribute('data-navigation-status', 'not-active');
      // If you use Lenis you can 'start' Lenis here: Example Lenis.start();
    });
  });

  // Key ESC - Close Navigation
  document.addEventListener('keydown', e => {
    if (e.keyCode === 27) {
      const navStatusEl = document.querySelector('[data-navigation-status]');
      if (!navStatusEl) return;
      if (navStatusEl.getAttribute('data-navigation-status') === 'active') {
        navStatusEl.setAttribute('data-navigation-status', 'not-active');
       // If you use Lenis you can 'start' Lenis here: Example Lenis.start();
      }
    }
  });
}

// =====================================================
// Navigation Menu
// =====================================================
function initScalingHamburgerNavigation() {
  const getNav = () => document.querySelector('[data-navigation-status]');

  const setStatus = (status) => {
    const nav = getNav();
    if (nav) nav.setAttribute('data-navigation-status', status);
  };

  const isActive = () => {
    const nav = getNav();
    return !!nav && nav.getAttribute('data-navigation-status') === 'active';
  };

  // the menu always starts closed, including after a page transition
  setStatus('not-active');

  // handlers are attached once, so repeated calls never stack up
  if (window.__hamburgerNavBound) return;
  window.__hamburgerNavBound = true;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-navigation-toggle]');
    if (!btn) return;

    const type = btn.getAttribute('data-navigation-toggle');
    if (type === 'toggle') {
      setStatus(isActive() ? 'not-active' : 'active');
      // Lenis: lenis.stop() when opened, lenis.start() when closed, if you want to lock the page scroll
    } else if (type === 'close') {
      setStatus('not-active');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isActive()) setStatus('not-active');
  });
}

// =====================================================
// Data Class
// =====================================================

function initDataClass() {
  document.querySelectorAll("[data-class]").forEach((element) => {
    const customClass = element.getAttribute("data-class");
    if (customClass) element.classList.add(customClass);
  });
}

// =====================================================
// Brand image reveal (no pin: each image scales in over its own scroll range)
// =====================================================
let brandRevealMM = null;

function initBrandReveal() {
  if (brandRevealMM) brandRevealMM.revert(); // removes any earlier triggers before creating new ones
  const sections = document.querySelectorAll("[data-brand-reveal]");
  if (!sections.length) return;

  gsap.registerPlugin(ScrollTrigger);

  // ================= SETTINGS =================
  // Each range says when an image plays, as the section scrolls up the screen.
  // "top 80%" = the section's top edge is 80% of the way down the screen; "top 30%" = 30% down.
  // ranges[0] is image 2, ranges[1] is image 3. The overlap is the part where two ranges share scroll distance.
  // startScale: size the cards start at (1 = full frame)
  // scrub:      smoothing of the scroll link in seconds (0 = locked to the scroll)
  const DESKTOP = {
    startScale: 0,
    scrub: 0.5,
    ranges: [
      { start: "top 40%", end: "top -05%" }, // image 2
      { start: "top 10%", end: "top -35%" }, // image 3: starts later and ends at 30%
    ],
  };
  const MOBILE = {
    startScale: 0,
    scrub: 0.5,
    ranges: [
      { start: "top 50%", end: "top -0.5%" },
      { start: "top 20%", end: "top -35%" },
    ],
  };
  // ============================================

  const mm = (brandRevealMM = gsap.matchMedia());

  mm.add(
    { motion: "(prefers-reduced-motion: no-preference)", mobile: "(max-width: 767px)" },
    (context) => {
      if (!context.conditions.motion) return; // reduced motion: images stay stacked, the last one on top
      const cfg = context.conditions.mobile ? MOBILE : DESKTOP;

      sections.forEach((section) => {
        const images = Array.from(section.querySelectorAll("[data-brand-image]"))
          .sort((a, b) => Number(a.dataset.brandImage) - Number(b.dataset.brandImage));
        if (images.length < 2) return;

        images.forEach((img, i) => gsap.set(img, { zIndex: i + 1 })); // image 1 at the bottom, image 3 on top

        images.slice(1).forEach((img, i) => {
          const range = cfg.ranges[i] || cfg.ranges[cfg.ranges.length - 1];

          const tl = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: section,
              start: range.start,
              end: range.end,
              scrub: cfg.scrub,
              invalidateOnRefresh: true,
            },
          });

          tl.fromTo(
            img,
            { scale: cfg.startScale, transformOrigin: "50% 50%" },
            { scale: 1, duration: 1 },
            0
          );

          // every image after the first card stays hidden until its own range begins
          if (i > 0) {
            tl.fromTo(img, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.1 }, 0);
          }
        });
      });
    }
  );
}

// =====================================================
// Mockup grid: each slot is revealed by a mask from its own side
// =====================================================
let mockupGridMM = null;

function initMockupGrid() {
  if (mockupGridMM) mockupGridMM.revert(); // removes earlier triggers before creating new ones
  const slots = document.querySelectorAll("[data-mockup-slot], .mockup-slot");
  if (!slots.length) return;

  gsap.registerPlugin(ScrollTrigger);

  // ================= SETTINGS =================
  // distX / distY: how far a slot slides while the mask opens, in px (small = subtle)
  // sideYFactor:   slots coming from a side also rise a little (0 = purely sideways)
  // centerZone:    slots whose centre is within this share of the grid width from the middle count as "centred"
  // start:         when it plays ("top 92%" = the slot's top edge is 92% down the screen)
  const DESKTOP = { distX: 40, distY: 40, sideYFactor: 0.3, centerZone: 0.12, duration: 1.5, ease: "expo.out", start: "top 92%" };
  const MOBILE  = { distX: 20, distY: 30, sideYFactor: 0.4, centerZone: 0.12, duration: 1.5, ease: "expo.out", start: "top 95%" };
  // ============================================

  const mm = (mockupGridMM = gsap.matchMedia());

  mm.add(
    { motion: "(prefers-reduced-motion: no-preference)", mobile: "(max-width: 767px)" },
    (context) => {
      if (!context.conditions.motion) return;
      const cfg = context.conditions.mobile ? MOBILE : DESKTOP;

      slots.forEach((slot) => {
        if (!slot.offsetParent) return; // hidden layout: nothing to animate

        const grid = slot.parentElement;
        const g = grid.getBoundingClientRect();
        const r = slot.getBoundingClientRect();
        if (!g.width || !r.width) return;

        // where the slot sits in its grid (measured before any animation moves it)
        const dx = (r.left + r.width / 2 - (g.left + g.width / 2)) / g.width; // about -0.5 (left) to 0.5 (right)
        let from = slot.dataset.from;
        if (!from) from = Math.abs(dx) < cfg.centerZone ? "bottom" : dx < 0 ? "left" : "right";

        // the mask opens from the side the slot comes from
        const clips = {
          left:   "inset(0% 100% 0% 0%)",
          right:  "inset(0% 0% 0% 100%)",
          bottom: "inset(100% 0% 0% 0%)",
          top:    "inset(0% 0% 100% 0%)",
        };
        const open = "inset(0% 0% 0% 0%)";

        const vars = { clipPath: clips[from] || clips.bottom };
        if (from === "left")       { vars.x = -cfg.distX; vars.y = cfg.distY * cfg.sideYFactor; }
        else if (from === "right") { vars.x = cfg.distX;  vars.y = cfg.distY * cfg.sideYFactor; }
        else if (from === "top")   { vars.y = -cfg.distY; }
        else                       { vars.y = cfg.distY; }

        gsap.fromTo(
          slot,
          vars,
          {
            clipPath: open,
            x: 0,
            y: 0,
            duration: cfg.duration,
            ease: cfg.ease,
            clearProps: "clipPath,transform", // leaves no clip or transform behind once it has played
            scrollTrigger: {
              trigger: slot,
              start: cfg.start,
              once: true,
            },
          }
        );
      });
    }
  );
}

// =====================================================
// Case study page load sequence
// =====================================================
// =====================================================
// Case study intro: the snapshot images fly in as folded paper
// =====================================================
// Each snapshot image is drawn in WebGL on a transparent canvas over the page for its flight: it enters from outside the screen
// (top edge, then right edge, alternating), folded at a corner and turned, and relaxes to flat exactly over its place. At the end of
// its flight the real <img> underneath is opened (instantly) and the card is dropped, so everything after (the mask exit) stays as it was.
const SNAP_VERT = `
  uniform vec2 uSize, uDir;
  uniform float uBend;
  varying vec2 vUv;
  varying vec3 vNormalV;
  vec2 curl(float v, float S, float amt) {
    float b = clamp(amt, 0.0, 1.5);
    float c = 0.55 * S * b;
    float r = 0.175 * S;
    float h = 0.5 * S - c;
    if (v <= h) return vec2(v, 0.0);
    float phi = (v - h) / r;
    return vec2(h + r * sin(phi), r * (1.0 - cos(phi)));
  }
  vec3 deform(vec3 q) {
    vec2 p = q.xy;
    float S = abs(uDir.x) * uSize.x + abs(uDir.y) * uSize.y;
    float v = dot(p, uDir);
    vec2 cv = curl(v, S, uBend * 1.15);
    return vec3(p + uDir * (cv.x - v), cv.y);
  }
  void main() {
    vUv = uv;
    float e = 0.004;
    vec3 p0 = deform(position);
    vec3 px = deform(position + vec3(uSize.x * e, 0.0, 0.0));
    vec3 py = deform(position + vec3(0.0, uSize.y * e, 0.0));
    vNormalV = normalize(normalMatrix * normalize(cross(px - p0, py - p0)));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p0, 1.0);
  }
`;
const SNAP_FRAG = `
  uniform sampler2D uTex;
  uniform vec2 uSize;
  uniform float uImg, uRadius;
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
    vec3 col = texture2D(uTex, cover(vUv)).rgb;
    if (!gl_FrontFacing) col = mix(vec3(0.96), col, 0.1);
    col *= 1.0 + 0.14 * (dot(n, normalize(vec3(0.0, 0.55, 0.83))) - 0.83);
    vec2 q = abs((vUv - 0.5) * uSize) - (uSize * 0.5 - uRadius);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
    gl_FragColor = vec4(col, 1.0 - smoothstep(-0.75, 0.75, d));
  }
`;

async function createSnapFlights(imgs) {
  let THREE;
  try {
    THREE = await import("https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js");
  } catch (e) {
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:50;display:block";
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  } catch (e) {
    return null;
  }
  const W = Math.max(1, window.innerWidth);
  const H = Math.max(1, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  const LENS = 30;
  const camera = new THREE.PerspectiveCamera(LENS, W / H, 10, 20000);
  const dist = H / 2 / Math.tan((LENS * Math.PI) / 360);
  camera.position.set(0, 0, dist);
  camera.far = dist * 6;
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  document.body.appendChild(canvas);

  // textures need a copy of each picture fetched with CORS (the page's own <img> is not, so it would taint WebGL); one that fails to
  // arrive in time simply falls back to the plain mask reveal
  const loadCors = (img) =>
    new Promise((res) => {
      const url = img.currentSrc || img.src;
      if (!url) return res(null);
      const copy = new Image();
      copy.crossOrigin = "anonymous";
      const t = setTimeout(() => res(null), 3000);
      copy.onload = () => { clearTimeout(t); res(copy); };
      copy.onerror = () => { clearTimeout(t); res(null); };
      copy.src = url;
    });
  const copies = await Promise.all(imgs.map(loadCors));

  // one card per picture; its size and place are measured at the moment its flight starts (the layout may still have been settling)
  const cards = imgs.map((img, i) => {
    const pic = copies[i];
    if (!pic) return null;
    const tex = new THREE.Texture(pic);
    tex.colorSpace = THREE.NoColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      vertexShader: SNAP_VERT,
      fragmentShader: SNAP_FRAG,
      side: THREE.DoubleSide,
      transparent: true,
      uniforms: {
        uTex: { value: tex },
        uSize: { value: new THREE.Vector2(100, 100) },
        uImg: { value: pic.naturalWidth / pic.naturalHeight },
        uRadius: { value: 0 },
        uDir: { value: new THREE.Vector2(0.55, -0.83).normalize() },
        uBend: { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(100, 100, 40, 40), mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = i;
    scene.add(mesh);
    return {
      mesh, mat, tex, w: 0, h: 0, cx: 0, cy: 0,
      from: i % 2 === 0 ? "top" : "right", // alternating: the first from the top edge, the next from the right edge, and so on
      state: { p: 0 },
    };
  });

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const draw = () => {
    const live = cards.filter((c) => c && c.mesh.visible);
    renderer.clear();
    live.forEach((c) => {
      cards.forEach((o) => { if (o) o.mesh.userData.v = o.mesh.visible; });
      cards.forEach((o) => { if (o) o.mesh.visible = o === c; });
      renderer.clearDepth();
      renderer.render(scene, camera);
      cards.forEach((o) => { if (o) o.mesh.visible = o.mesh.userData.v; });
    });
  };
  const place = (c) => {
    const p = c.state.p;
    if (p <= 0 || p >= 1 || !c.w) { c.mesh.visible = false; return; }
    c.mesh.visible = true;
    const e = 1 - Math.pow(1 - p, 3.2);
    const q = clamp01(p / 0.85);
    const eq = 1 - Math.pow(1 - q, 2.4);
    let x0, y0, roll, twirl;
    if (c.from === "top") {
      x0 = c.cx - c.w * 0.25; // a little to the left, so it swings across as it drops
      y0 = H / 2 + c.h * 0.9; // wholly above the top edge
      roll = 0.7;
      twirl = 0.6;
    } else {
      x0 = W / 2 + c.w * 0.7; // wholly beyond the right edge
      y0 = c.cy - Math.min(c.h * 0.5, H * 0.12);
      roll = -0.7;
      twirl = -0.6;
    }
    // a gently bowed path: the cross-axis lags behind the main one, so it curves in rather than running in a straight line
    const ex = c.from === "top" ? 1 - Math.pow(1 - p, 2.2) : e;
    const ey = c.from === "top" ? e : 1 - Math.pow(1 - p, 2.2);
    c.mesh.position.set(x0 + (c.cx - x0) * ex, y0 + (c.cy - y0) * ey, 0);
    c.mesh.rotation.set(0, twirl * (1 - eq), roll * (1 - eq));
    c.mat.uniforms.uBend.value = 1.0 * Math.pow(1 - clamp01(p / 0.95), 1.3);
    c.mat.uniforms.uDir.value.set(c.from === "top" ? 0.55 : -0.55, -0.83).normalize();
  };
  const tick = () => {
    cards.forEach((c) => c && place(c));
    draw();
  };
  gsap.ticker.add(tick);

  let destroyed = false;
  return {
    has: (i) => !!cards[i],
    // starts image i's flight now; its real image opens the moment the card lands
    start(i, dur, open) {
      const c = cards[i];
      const img = imgs[i];
      const r = img.getBoundingClientRect();
      c.w = Math.round(r.width);
      c.h = Math.round(r.height);
      c.cx = r.left + r.width / 2 - W / 2;
      c.cy = H / 2 - (r.top + r.height / 2);
      c.mesh.geometry.dispose();
      c.mesh.geometry = new THREE.PlaneGeometry(c.w, c.h, 40, 40);
      c.mat.uniforms.uSize.value.set(c.w, c.h);
      c.mat.uniforms.uRadius.value = parseFloat(getComputedStyle(img).borderTopLeftRadius) || 0;
      gsap.to(c.state, {
        p: 1,
        duration: dur,
        ease: "none",
        onComplete: () => {
          gsap.set(img, { clipPath: open });
          c.mesh.visible = false;
        },
      });
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      gsap.ticker.remove(tick);
      cards.forEach((c) => {
        if (!c) return;
        scene.remove(c.mesh);
        c.mesh.geometry.dispose();
        c.mat.dispose();
        c.tex.dispose();
      });
      renderer.dispose();
      canvas.remove();
    },
  };
}

// =====================================================
// Case study page load sequence
// =====================================================
async function initCaseStudyIntro() {
  const root = document.querySelector("[data-case-state]");
  if (!root || root.__introStarted || root.dataset.caseState === "done") return;
  root.__introStarted = true;

  gsap.registerPlugin(SplitText, ScrollTrigger);

  // ================= SETTINGS =================
  const DESKTOP = {
    startDelay: 0.1,
    titleScale: 1.8,          // how much bigger than its final size the title starts (capped to fit the screen width)
    titleOrigin: "0% 100%",   // the title scales around its bottom-left corner
    titleStagger: 0.05,       // delay between letters
    titleDur: 0.7,            // how long each letter takes to rise
    titleFrom: 130,           // where letters start, in % of their height (above 100 so the mask hides them fully)
    bottomPad: 32,            // px between the big title and the bottom of the screen
    snapStep: 0.2,            // delay between one snapshot image and the next
    snapReveal: 0.4,          // how long each snapshot takes to open (plain mask fallback)
    snapFly: 0.75,            // how long each snapshot's folded flight takes
    snapHold: 0.1,            // pause once step 1 is done, before step 2 starts
    snapExit: 0.5,            // how long each snapshot takes to close
    step2Share: 0.7,          // share of the upward travel done in step 2 (the rest happens in step 3)
    step2Dur: 0.9,            // step 2 also brings the title to its final size
    metaFrom: 130,            // where the detail letters start (% of their height)
    metaDur: 1,               // how long each detail letter takes to rise
    metaEase: "power2.out",   // a softer curve than power4, so each rise stays visible for longer
    metaStep: 0.3,            // delay between one detail column and the next (project type, then role, ...)
    metaCharSpread: 0.25,     // total time over which one column's letters start (the same for every column)
    metaTrigger: 0.95,        // the row starts its reveal when its top is this far down the screen (0.95 = just entering)
    step3Dur: 1.1,
    step3Overlap: 0.25,       // step 3 starts this much before step 2 has finished
    heroDelay: 0.1,
    heroAnchor: "top",        // "top" | "center" | "bottom": where the hero mask opens from
    heroImageScale: 1.2,      // the hero image settles from this scale down to 1
    navDur: 0.6,
  };
  const MOBILE = { ...DESKTOP, titleScale: 1.5, bottomPad: 20, snapStep: 0.18, step2Dur: 0.8, step3Dur: 1 };
  // ============================================

  const cfg = innerWidth < 768 ? MOBILE : DESKTOP;
  const open = "inset(0% 0% 0% 0%)";

  const title = root.querySelector("[data-case-title]");
  const stackAll = gsap.utils.toArray(root.querySelectorAll("[data-case-stack]"));
  // if one stack element sits inside another, only the outer one moves (a nested pair would be pushed twice)
  const stack = stackAll.filter((el) => !stackAll.some((o) => o !== el && o.contains(el)));
  const metaItems = gsap.utils.toArray(root.querySelectorAll("[data-case-meta-item]"));
  const hero = root.querySelector("[data-case-hero]");
  const heroImages = gsap.utils.toArray(root.querySelectorAll("[data-hero-image]"));
  const snapWrap = root.querySelector("[data-case-snapshot]");
  const snapImages = gsap.utils.toArray(root.querySelectorAll("[data-case-snapshot-image]"));
  const navPieces = [
    ...new Set(root.querySelectorAll('[data-navigation-toggle="toggle"], .hamburger-nav__toggle, .hamburger-nav__bg')),
  ];
  const getLenis = () => (typeof lenis !== "undefined" && lenis ? lenis : null);
  let metaTl = null;
  let flights = null; // the folded WebGL flights of the snapshot images (null until ready; a card that is not ready uses the plain mask reveal)
  let finished = false;
  let flightsReady = null;
  const introT0 = performance.now();
  if (snapImages.length && title && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    flightsReady = createSnapFlights(snapImages)
      .then((f) => { if (finished || !f) { if (f) f.destroy(); return; } flights = f; })
      .catch(() => {});
  }

  // ---- keep ScrollTrigger measuring the real layout, not the pushed-down intro state ----
  let savedY = [];
  const beforeRefresh = () => {
    savedY = stack.map((el) => gsap.getProperty(el, "y"));
    gsap.set(stack, { y: 0 });
  };
  const afterRefresh = () => {
    stack.forEach((el, i) => gsap.set(el, { y: savedY[i] || 0 }));
  };
  ScrollTrigger.addEventListener("refreshInit", beforeRefresh);
  ScrollTrigger.addEventListener("refresh", afterRefresh);

  // ---- scroll lock: the scrollbar stays visible, scrolling is blocked in other ways ----
  const html = document.documentElement;
  const stopWheel = (e) => e.preventDefault();
  const stopKeys = (e) => {
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) e.preventDefault();
  };
  const keepTop = () => {
    if (window.scrollY > 0) {
      const l = getLenis();
      if (l) l.scrollTo(0, { immediate: true, force: true });
      else window.scrollTo(0, 0);
    }
  };

  const lockScroll = () => {
    window.__introLock = true;
    html.setAttribute("data-lenis-prevent", ""); // Lenis ignores wheel and touch input while this is set
    window.addEventListener("wheel", stopWheel, { passive: false });
    window.addEventListener("touchmove", stopWheel, { passive: false });
    window.addEventListener("keydown", stopKeys);
    gsap.ticker.add(keepTop);
    const l = getLenis();
    if (l) { l.start(); l.scrollTo(0, { immediate: true, force: true }); }
    else window.scrollTo(0, 0);
  };

  const unlockScroll = () => {
    window.__introLock = false;
    html.removeAttribute("data-lenis-prevent");
    window.removeEventListener("wheel", stopWheel);
    window.removeEventListener("touchmove", stopWheel);
    window.removeEventListener("keydown", stopKeys);
    gsap.ticker.remove(keepTop);
    const l = getLenis();
    if (l) { l.resize(); l.scrollTo(0, { immediate: true, force: true }); l.start(); }
    else window.scrollTo(0, 0);
  };

  const finish = () => {
    ScrollTrigger.removeEventListener("refreshInit", beforeRefresh);
    ScrollTrigger.removeEventListener("refresh", afterRefresh);
    if (metaTl) metaTl.progress(1);
    finished = true;
    if (flights) { flights.destroy(); flights = null; }
    root.dataset.caseState = "done";
    gsap.set(stack, { clearProps: "transform" });
    if (title) gsap.set(title, { clearProps: "transform,transformOrigin,visibility" });
    gsap.set([...metaItems, hero, ...navPieces].filter(Boolean), { clearProps: "clipPath,visibility" });
    if (snapWrap) (snapWrap.parentElement || snapWrap).style.display = "none";
    unlockScroll();
    ScrollTrigger.refresh();
    // settle the parallax smoothing, so the hero image doesn't slide into place after the intro
    ScrollTrigger.getAll().forEach((t) => {
      const tw = t.getTween && t.getTween();
      if (tw) tw.progress(1);
    });
  };

  if (!title || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finish();
    return;
  }

  lockScroll();

  try {
    await document.fonts.ready;

    // split the text first, then measure the final layout
    const titleChars = SplitText.create(title, {
      type: "words,chars", mask: "chars", charsClass: "case-char",
    }).chars;
    const metaChars = metaItems.map(
      (item) => SplitText.create(item, { type: "words,chars", mask: "chars", charsClass: "case-char" }).chars
    );

    const tr = title.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(title);
    const textW = range.getBoundingClientRect().width || tr.width;
    const maxScale = (innerWidth - tr.left * 2) / textW;
    const S = Math.max(1, Math.min(cfg.titleScale, maxScale));
    // anchor the letters themselves to the bottom: the title box has empty space under the baseline (line height, descender room),
    // so measure where the baseline really is. Titles with descenders (g, j, p, q, y) keep their room so nothing is cut off.
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
    title.appendChild(probe);
    const baseGap = Math.max(0, tr.bottom - probe.getBoundingClientRect().bottom);
    probe.remove();
    const fontPx = parseFloat(getComputedStyle(title).fontSize) || 0;
    const descent = /[gjpqyQ,;()]/.test(title.textContent) ? fontPx * 0.2 : 0;
    const inkGap = Math.max(0, baseGap - descent); // empty space under the letters, at the title's unscaled size
    let Y0 = Math.max(0, innerHeight - cfg.bottomPad + S * inkGap - tr.bottom);

    const heroFrom =
      cfg.heroAnchor === "center" ? "inset(50% 0% 50% 0%)" :
      cfg.heroAnchor === "bottom" ? "inset(100% 0% 0% 0%)" :
      "inset(0% 0% 100% 0%)";

    // starting state
    gsap.set(stack, { y: Y0 });
    gsap.set(title, { scale: S, transformOrigin: cfg.titleOrigin, visibility: "visible" });
    gsap.set(titleChars, { yPercent: cfg.titleFrom });
    metaItems.forEach((item, i) => {
      gsap.set(item, { visibility: "visible" });
      gsap.set(metaChars[i], { yPercent: cfg.metaFrom });
    });
    if (hero) gsap.set(hero, { visibility: "visible", clipPath: heroFrom });
    gsap.set(heroImages, { scale: cfg.heroImageScale });
    gsap.set(snapImages, { clipPath: "inset(100% 0% 0% 0%)", zIndex: (i) => i + 1 });
    gsap.set(navPieces, { clipPath: "inset(100% 0% 0% 0%)" });

    // the layout can still shift after the first measurement (fonts, images, a resized window),
    // so wait two frames and correct the push-down against what is really on screen
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const gap = innerHeight - cfg.bottomPad + S * inkGap - title.getBoundingClientRect().bottom;
    if (Math.abs(gap) > 1) {
      Y0 = Math.max(0, Y0 + gap);
      gsap.set(stack, { y: Y0 });
    }

    // the details reveal as a sequence: project type, then role, then year, then agency
    metaTl = gsap.timeline({ paused: true });
    metaChars.forEach((chars, i) => {
      metaTl.to(
        chars,
        { yPercent: 0, duration: cfg.metaDur, ease: cfg.metaEase, stagger: { amount: cfg.metaCharSpread } },
        i * cfg.metaStep
      );
    });
    let metaArmed = false; // set when step 2 starts, so nothing reveals earlier even if the row is visible
    let metaFired = false;
    const checkMeta = () => {
      if (!metaArmed || metaFired || !metaItems.length) return;
      const top = Math.min(...metaItems.map((item) => item.getBoundingClientRect().top));
      if (top < innerHeight * cfg.metaTrigger) {
        metaFired = true;
        metaTl.play();
      }
    };

    // give the folded flights up to 1.5s (counted from the start of the intro) to get ready; if they are not, every image uses the mask reveal
    if (flightsReady) {
      await Promise.race([flightsReady, new Promise((r) => setTimeout(r, Math.max(0, 1500 - (performance.now() - introT0))))]);
    }
    const use3D = !!flights;

    // the sequence
    const tl = gsap.timeline({ delay: cfg.startDelay, onComplete: finish, onUpdate: checkMeta });

    // step 1: the snapshots and the big title start together
    snapImages.forEach((img, i) => {
      // decided at the moment each image is due: a ready card flies in, otherwise the plain mask reveal plays
      tl.call(() => {
        if (use3D && flights.has(i)) flights.start(i, cfg.snapFly, open);
        else gsap.to(img, { clipPath: open, duration: cfg.snapReveal, ease: "expo.out" });
      }, null, i * cfg.snapStep);
    });
    tl.to(titleChars, { yPercent: 0, duration: cfg.titleDur, ease: "power4.out", stagger: cfg.titleStagger }, 0);

    const snapEnd = snapImages.length ? (snapImages.length - 1) * cfg.snapStep + cfg.snapFly : 0;
    const titleEnd = cfg.titleDur + cfg.titleStagger * Math.max(0, titleChars.length - 1);
    const tExit = Math.max(snapEnd, titleEnd) + cfg.snapHold;

    // step 2: snapshots leave through a mask, details come up, the title reaches its final size
    tl.call(() => { metaArmed = true; checkMeta(); }, null, tExit);
    if (snapImages.length) {
      tl.to(snapImages, { clipPath: "inset(0% 0% 100% 0%)", duration: cfg.snapExit, ease: "power4.inOut", stagger: 0.08 }, tExit);
    }
    tl.to(stack, { y: Y0 * (1 - cfg.step2Share), duration: cfg.step2Dur, ease: "osmo" }, tExit);
    tl.to(title, { scale: 1, duration: cfg.step2Dur, ease: "osmo" }, tExit);

    // step 3: the hero image opens
    const t3 = tExit + cfg.step2Dur - cfg.step3Overlap;
    tl.to(stack, { y: 0, duration: cfg.step3Dur, ease: "osmo" }, t3);
    if (hero) tl.to(hero, { clipPath: open, duration: cfg.step3Dur, ease: "osmo" }, t3 + cfg.heroDelay);
    tl.to(heroImages, { scale: 1, duration: cfg.step3Dur + 0.3, ease: "expo.out" }, t3 + cfg.heroDelay);

    // step 4: the menu button appears
    tl.to(navPieces, { clipPath: open, duration: cfg.navDur, ease: "expo.out" }, "-=0.35");
  } catch (e) {
    console.error("[case intro]", e);
    finish();
  }
}// =====================================================
// Init
// =====================================================

// =====================================================
// Media + text sections: masked reveal + the two slots scroll at different paces
// =====================================================
let mediaTextMM = null;

function initMediaText() {
  if (mediaTextMM) mediaTextMM.revert(); // removes earlier triggers before creating new ones
  const sections = Array.from(document.querySelectorAll("[data-media-section]")).filter((s) => s.offsetParent);
  if (!sections.length) return;

  gsap.registerPlugin(ScrollTrigger);

  // ================= SETTINGS =================
  // reveal
  //   from:         side the mask opens from ("bottom" | "top" | "left" | "right")
  //   revealStart:  when the reveal plays ("top 80%" = the section's top is 80% down the screen)
  //   slotDelay:    delay between the first slot and the second
  //   mediaScale:   the image / video inside settles from this scale down to 1
  // pace (the lagging slot): starts startOffset px lower and ends endOffset px higher than the other one
  //   scrub:        smoothing of the scroll link, in seconds
  const DESKTOP = {
    from: "bottom", revealStart: "top 80%", revealDur: 1.5, revealEase: "expo.out", slotDelay: 0.15, mediaScale: 1.15,
    startOffset: 120, endOffset: 60, scrub: 0.6,
  };
  const MOBILE = {
    ...DESKTOP, revealStart: "top 88%", mediaScale: 1.1,
    startOffset: 30, endOffset: 15, // the same pace difference, much more subtle
  };
  // ============================================

  const clips = {
    bottom: "inset(100% 0% 0% 0%)",
    top: "inset(0% 0% 100% 0%)",
    left: "inset(0% 100% 0% 0%)",
    right: "inset(0% 0% 0% 100%)",
  };
  const open = "inset(0% 0% 0% 0%)";

  const mm = (mediaTextMM = gsap.matchMedia());

  mm.add(
    { motion: "(prefers-reduced-motion: no-preference)", mobile: "(max-width: 767px)" },
    (context) => {
      if (!context.conditions.motion) return;
      const cfg = context.conditions.mobile ? MOBILE : DESKTOP;

      sections.forEach((section, si) => {
        const slots = Array.from(section.querySelectorAll("[data-media-slot]"));
        if (!slots.length) return;

        // ---- masked reveal, played once ----
        const medias = slots.map((slot) => Array.from(slot.querySelectorAll("img, video")));
        slots.forEach((slot, i) => {
          gsap.set(slot, { clipPath: clips[cfg.from] || clips.bottom });
          gsap.set(medias[i], { scale: cfg.mediaScale });
        });

        const tl = gsap.timeline({
          scrollTrigger: { trigger: section, start: cfg.revealStart, once: true },
        });
        slots.forEach((slot, i) => {
          tl.to(slot, { clipPath: open, duration: cfg.revealDur, ease: cfg.revealEase, clearProps: "clipPath" }, i * cfg.slotDelay);
          tl.to(medias[i], { scale: 1, duration: cfg.revealDur + 0.2, ease: cfg.revealEase, clearProps: "transform" }, i * cfg.slotDelay);
        });

        // ---- the two slots scroll at different paces ----
        // the first section on the page: the second slot lags. The next section: the first slot lags (reversed).
        const reversed = si % 2 === 1;
        const lagging = slots[reversed ? 0 : 1];
        if (!lagging) return;

        gsap.fromTo(
          lagging,
          { y: cfg.startOffset },
          {
            y: -cfg.endOffset,
            ease: "none",
            scrollTrigger: {
              trigger: section,
              start: "top bottom",
              end: "bottom top",
              scrub: cfg.scrub,
              invalidateOnRefresh: true,
            },
          }
        );
      });
    }
  );
}


// =====================================================
// Projects page: the CMS grid reveals row by row
// =====================================================
// Each project card opens through a mask rising from its bottom edge (the same masked, no-fade language as the rest of the site) while
// it slides up a little and its picture settles from a slight zoom. Cards that enter together (one row) follow each other left to right.
// Fast on purpose: about 0.9s per card, 0.09s between neighbours. Cards below the fold play as they scroll into view.
let projectsGridMM = null;

function initProjectsGrid() {
  if (projectsGridMM) projectsGridMM.revert();
  const items = gsap.utils.toArray(".projects-projects_container .w-dyn-item");
  if (!items.length) return;
  gsap.registerPlugin(ScrollTrigger);

  // ================= SETTINGS =================
  const CFG = { duration: 0.9, ease: "expo.out", rise: 48, zoom: 1.14, stagger: 0.09, delay: 0.2, start: "top 94%" };
  // ============================================

  const open = "inset(0% 0% 0% 0%)";
  const mm = (projectsGridMM = gsap.matchMedia());
  mm.add(
    { motion: "(prefers-reduced-motion: no-preference)" },
    (context) => {
      if (!context.conditions.motion) {
        items.forEach((el) => el.setAttribute("data-pi-ready", ""));
        return;
      }
      items.forEach((el) => {
        gsap.set(el, { clipPath: "inset(100% 0% 0% 0%)", y: CFG.rise });
        gsap.set(el.querySelectorAll("img, video"), { scale: CFG.zoom, transformOrigin: "50% 100%" });
        el.setAttribute("data-pi-ready", ""); // from here the inline state hides it (the stylesheet's pre-hide steps aside)
      });
      // the pictures near the top start downloading right away (lazy loading would wait until the cards are on screen, and the cards
      // are masked, so they would open on an empty frame); the ones in the first screen also load first
      items.forEach((el) => {
        const top = el.getBoundingClientRect().top;
        el.querySelectorAll("img").forEach((img) => {
          if (top < innerHeight * 1.8) img.loading = "eager";
          if (top < innerHeight) img.fetchPriority = "high";
        });
      });
      // a card only opens once its pictures have arrived (never longer than MAX_WAIT), so it never reveals an empty frame
      const MAX_WAIT = 1800;
      const mediaReady = (el) =>
        Promise.all(
          Array.from(el.querySelectorAll("img")).map((img) =>
            img.complete && img.naturalWidth
              ? Promise.resolve()
              : new Promise((res) => {
                  img.addEventListener("load", res, { once: true });
                  img.addEventListener("error", res, { once: true });
                })
          )
        );
      ScrollTrigger.batch(items, {
        start: CFG.start,
        once: true,
        interval: 0.12,
        onEnter: async (batch) => {
          await Promise.race([Promise.all(batch.map(mediaReady)), new Promise((r) => setTimeout(r, MAX_WAIT))]);
          batch.sort((a, b) => {
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            return Math.abs(ra.top - rb.top) > 20 ? ra.top - rb.top : ra.left - rb.left;
          });
          gsap.to(batch, { clipPath: open, y: 0, duration: CFG.duration, ease: CFG.ease, stagger: CFG.stagger, delay: CFG.delay, clearProps: "clipPath,transform" });
          batch.forEach((el, i) => {
            gsap.to(el.querySelectorAll("img, video"), { scale: 1, duration: CFG.duration + 0.4, ease: "expo.out", delay: CFG.delay + i * CFG.stagger, clearProps: "transform" });
          });
        },
      });
      return () => {
        items.forEach((el) => {
          gsap.set(el, { clearProps: "clipPath,transform" });
          el.setAttribute("data-pi-ready", "");
        });
      };
    }
  );
}

// =====================================================
// Footer: the contact options rise out of a mask when the footer comes into view (same move as the menu's contact options)
// =====================================================
// Case study header: takes the project's accent colour (CMS field "Accent Colour", bound to the header section's background in the Designer)
// and eases to white as you scroll. On dark colours the type is white and eases back to its normal colour on the way.
let caseAccentCtx = null;
const CASE_ACCENT_FALLBACK = { valentino: "#B3202D", airbnb: "#FF5A5F", diesel: "#E8D44D", "c-herrera": "#F0C9D0" }; // only used until the CMS colour is bound in the Designer
function initCaseAccent() {
  if (caseAccentCtx) { caseAccentCtx.revert(); caseAccentCtx = null; }
  const header = document.querySelector("section.case-study-header");
  if (!header) return;
  const parse = (c) => { const m = (c || "").match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(",").map((v) => parseFloat(v)); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  let col = parse(getComputedStyle(header).backgroundColor);
  if (!col || col.a === 0) {
    const slug = location.pathname.replace(/\/+$/, "").split("/").pop();
    const hex = CASE_ACCENT_FALLBACK[slug];
    if (!hex) return;
    header.style.backgroundColor = hex;
    col = parse(getComputedStyle(header).backgroundColor);
  }
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = 0.2126 * lin(col.r) + 0.7152 * lin(col.g) + 0.0722 * lin(col.b);
  const dark = lum < 0.28;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const from = header.style.backgroundColor || getComputedStyle(header).backgroundColor;
  const title = header.querySelector("[data-case-title]");
  const details = header.querySelector(".case-study-project-details_wrapper");
  const labels = gsap.utils.toArray(header.querySelectorAll(".case-study-project-details_wrapper .Label"));
  const inkEls = [title, details].filter(Boolean);
  caseAccentCtx = gsap.context(() => {
    const tl = gsap.timeline({
      defaults: { ease: "power2.out" },
      scrollTrigger: { trigger: header, start: "top top", end: () => "+=" + Math.round(window.innerHeight * 0.75), scrub: 0.5 },
    });
    tl.fromTo(header, { backgroundColor: from }, { backgroundColor: "rgb(255, 255, 255)", clearProps: "backgroundColor" }, 0);
    if (dark && !reduced) {
      inkEls.forEach((el) => { const to = getComputedStyle(el).color; tl.fromTo(el, { color: "#fdfeff" }, { color: to, clearProps: "color", duration: 0.45 }, 0); });
      labels.forEach((el) => { const to = getComputedStyle(el).color; tl.fromTo(el, { color: "rgba(253,254,255,0.75)" }, { color: to, clearProps: "color", duration: 0.45 }, 0); });
    }
  });
}

let footerIO = null;
let footerCtx = null;
function initFooterContacts() {
  if (footerCtx) { footerCtx.revert(); footerCtx = null; }
  if (footerIO) { footerIO.disconnect(); footerIO = null; }
  const rows = gsap.utils.toArray("section.footer .menu_social");
  if (!rows.length) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) { rows.forEach((r) => r.setAttribute("data-fc-ready", "")); return; }
  const reveal = () => {
    if (footerIO) { footerIO.disconnect(); footerIO = null; }
    if (footerCtx) footerCtx.add(() => {
      gsap.to(rows, { clipPath: "inset(0% 0% 0% 0%)", y: 0, duration: 0.6, ease: "power4.out", stagger: 0.07, clearProps: "clipPath,y" });
    });
  };
  footerCtx = gsap.context(() => {
    gsap.set(rows, { clipPath: "inset(100% 0% 0% 0%)", y: 16 });
    rows.forEach((r) => r.setAttribute("data-fc-ready", ""));
  });
  // IntersectionObserver instead of a ScrollTrigger offset: it doesn't depend on layout measured mid page transition
  footerIO = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) reveal();
  }, { threshold: 0 });
  footerIO.observe(rows[0].closest(".menu_socials") || rows[0]);
}

// Footer wordmark: same build as the homepage mark. Every letter sits in its own mask and rises when the footer comes into view,
// then the O shrinks away while the superscript © grows in (same sizes and easing as home-v3.js). The pieces stay together, no edge split.
let footerMarkIO = null;
let footerMarkCtx = null;
function initFooterWordmark() {
  if (footerMarkCtx) { footerMarkCtx.revert(); footerMarkCtx = null; }
  if (footerMarkIO) { footerMarkIO.disconnect(); footerMarkIO = null; }
  const el = document.querySelector("section.footer .footer-wordmark");
  if (!el || el.hasAttribute("data-fm-ready")) return;
  const raw = (el.textContent || "").trim();
  const i = raw.indexOf("\u00a9");
  if (i < 0) return;
  const stem = raw.slice(0, i);
  const rest = raw.slice(i + 1);
  el.textContent = "";
  const mk = (cls, txt, parent) => {
    const n = document.createElement("span");
    n.className = cls;
    if (txt != null) n.textContent = txt;
    if (parent) parent.appendChild(n);
    return n;
  };
  const letters = [];
  const add = (txt, parent) => {
    for (const ch of txt) letters.push(mk("", ch, mk("fm__ch", null, parent)));
  };
  add(stem, el);
  const oWrap = mk("fm__o", null, el);
  const oI = mk("", "O", mk("fm__ch", null, oWrap));
  const cWrap = mk("fm__c", null, el);
  mk("", "\u00a9", cWrap);
  add(rest, el);
  el.setAttribute("data-fm-ready", "");
  const rises = letters.concat([oI]);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finalState = () => {
    gsap.set(rises, { yPercent: 0 });
    gsap.set(oWrap, { width: 0, autoAlpha: 0 });
    gsap.set(cWrap, { width: "auto", autoAlpha: 1, scale: 1 });
  };
  if (reduced) { finalState(); return; }
  const cGap = () => -0.22 * (parseFloat(getComputedStyle(cWrap).fontSize) || 0);
  footerMarkCtx = gsap.context(() => {
    gsap.set(rises, { yPercent: 115 });
    gsap.set(cWrap, { autoAlpha: 0, scale: 0.3, marginLeft: 0, marginRight: 0 });
  });
  const play = () => {
    if (footerMarkIO) { footerMarkIO.disconnect(); footerMarkIO = null; }
    if (!footerMarkCtx) return;
    footerMarkCtx.add(() => {
      gsap.to(rises, { yPercent: 0, duration: 0.7, ease: "expo.out", stagger: 0.045, delay: 0.1 });
      const tl = gsap.timeline({ delay: 0.95 }); // the O turns into the © once the letters are up
      tl.to(oI.parentNode, { scale: 0.3, autoAlpha: 0, duration: 0.3, ease: "expo.out" }, 0)
        .to(oWrap, { width: 0, duration: 0.4, ease: "expo.out" }, 0)
        .to(cWrap, { width: "auto", marginLeft: cGap(), marginRight: cGap() * -0.45, duration: 0.4, ease: "expo.out", clearProps: "marginLeft,marginRight" }, 0)
        .to(cWrap, { scale: 1, autoAlpha: 1, duration: 0.35, ease: "expo.out" }, 0.06);
    });
  };
  footerMarkIO = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) play();
  }, { threshold: 0.4 });
  footerMarkIO.observe(el);
}

function initAll() {
  [
    initCaseStudyIntro,
    initScalingHamburgerNavigation,
    initMediaText,
    initDataClass,
    initScalingHamburgerNavigation,
    initCardVideos,
    initLiquidGlassCarousel,
    initLineRevealTestimonials,
    initTitleReveal,
    initSelectedTextReveals,
    initImageParallax,
    initBioScroll,
    initShowreel,
    initBrandReveal,
    initMockupGrid,
    initProjectsGrid,
    initAboutCards,
    initFooterContacts,
    initFooterWordmark,
    initCaseAccent,
  ].forEach((fn) => {
    try {
      const result = fn();
      if (result && typeof result.catch === "function") {
        result.catch((e) => console.error("[init]", fn.name, e));
      }
    } catch (e) {
      console.error("[init]", fn.name, e);
    }
  });
}

// Runs right away if the page is already parsed (how Slater usually loads), otherwise waits for it
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAll);
} else {
  initAll();
}


// =====================================================
// About page: the gallery cards travel in on scroll
// =====================================================
// The gallery tiles (two videos and a portrait) are drawn in WebGL as sheets of paper that fly in from the side while you scroll:
// they come in rolled over (bottom edge first), twirling about a vertical axis with a corner fold that relaxes, and settle exactly
// on their place in the Webflow layout (flat, same crop, same corners), so the end state is the page as designed.
//   wide screens: all three come from the left, one after the other
//   stacked layouts (tablet / phone): left, right, left, each as it scrolls into view
// The original tiles stay in the layout as the spacers and the source of the pictures; they are only hidden while the canvas runs.
// Progress is read from each tile's live position on every frame (not from a measured-once trigger) and smoothed a little.
let aboutCards = null;

async function initAboutCards() {
  if (aboutCards) {
    aboutCards.destroy();
    aboutCards = null;
  }
  const gallery = document.querySelector(".about-gallery_container-gallery");
  if (!gallery || reducedMotion) return;
  const tileEls = Array.from(gallery.querySelectorAll(".about-gallery_container-image"));
  if (tileEls.length < 2) return;

  const THREE = await import("https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js");
  if (!gallery.isConnected) return;

  // ---------------- SETTINGS ----------------
  const WIDE_START = 0.92; // wide screens: the first card starts when the gallery's top is this far down the screen (1 = bottom edge)...
  const WIDE_END = 0.22; // ...and the last has landed when it reaches this height
  const WIDE_DELAY = 0.3; // wide screens: the outer two cards start this share of the scroll distance after the middle one, and all three land together
  const STACK_START = 0.8; // stacked: each card starts when its own top is this far down the screen...
  const STACK_END = 0.12; // ...and has landed when its top reaches this height
  const ROLL = 1.25; // radians the card is rolled over at the start (bottom edge leading); the sign follows the side it comes from
  const TWIRL = 0.95; // radians of turn about a vertical axis on the way in (a partial swing, no full revolution)
  const SETTLE = 0.86; // the rotations are finished at this point of the card's travel, the last stretch is a calm glide
  const FOLD_START = 1.0; // corner fold at the start of the flight (0 flat, 1 turned right over), relaxing to 0
  const STACK_FOLD = 1.04; // the middle card's starting fold when stacked (a little deeper than on wide screens)
  const WIDE_ROLL = 1.0; // wide screens: the starting tilt in radians (top of the card leaning left), held until the glide begins and relaxed through it
  const WIDE_FOLD = 1.25; // wide screens: the starting fold, held until the sideways glide begins and then relaxed through it
  const START_UP = 0.4; // the card starts this share of the screen height above its place, so it comes in diagonally
  const BOW = 0.45; // how much the path bows (0 = straight diagonal, higher = wider swoop)
  const SMOOTH = 9; // how quickly the cards follow the scroll (per second; higher = tighter)
  const LENS = 30; // field of view in degrees

  const VERT = `
    uniform vec2 uSize, uDir;
    uniform float uBend;
    varying vec2 vUv;
    varying vec3 vNormalV;

    vec2 curl(float v, float S, float amt) {
      float b = clamp(amt, 0.0, 1.5);
      float c = 0.55 * S * b;
      float r = 0.175 * S;
      float h = 0.5 * S - c;
      if (v <= h) return vec2(v, 0.0);
      float phi = (v - h) / r;
      return vec2(h + r * sin(phi), r * (1.0 - cos(phi)));
    }

    vec3 deform(vec3 q) {
      vec2 p = q.xy;
      float S = abs(uDir.x) * uSize.x + abs(uDir.y) * uSize.y;
      float v = dot(p, uDir);
      vec2 cv = curl(v, S, uBend * 1.15);
      return vec3(p + uDir * (cv.x - v), cv.y);
    }

    void main() {
      vUv = uv;
      float e = 0.004;
      vec3 p0 = deform(position);
      vec3 px = deform(position + vec3(uSize.x * e, 0.0, 0.0));
      vec3 py = deform(position + vec3(0.0, uSize.y * e, 0.0));
      vNormalV = normalize(normalMatrix * normalize(cross(px - p0, py - p0)));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p0, 1.0);
    }
  `;
  // The pictures are read as plain numbers and written back unchanged (no colour space conversion either way), so they come out
  // exactly as in the page; the converted path made pictures look lifted and washed.
  const FRAG = `
    uniform sampler2D uTex;
    uniform vec2 uSize, uPar;
    uniform float uImg, uRadius, uReady;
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
      vec3 col = texture2D(uTex, (cover(vUv) - 0.5) / uPar.x + 0.5 + vec2(0.0, uPar.y)).rgb;
      if (uReady < 0.5) col = vec3(0.82);
      // the back of the sheet: white paper with the faintest ghost of the picture
      if (!gl_FrontFacing) col = mix(vec3(0.96), col, 0.1);
      col *= 1.0 + 0.14 * (dot(n, normalize(vec3(0.0, 0.55, 0.83))) - 0.83); // a flat card is untouched; folds and turns shade softly
      vec2 hsz = uSize * 0.5;
      vec2 q = abs((vUv - 0.5) * uSize) - (hsz - uRadius);
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
      float mask = 1.0 - smoothstep(-0.75, 0.75, d);
      gl_FragColor = vec4(col, mask);
    }
  `;

  // The canvas lives in the page (position:absolute in document space) rather than fixed to the screen: it then scrolls natively with
  // the page (on phones the compositor moves it, so cards never jitter against the page), and every card is placed relative to the
  // canvas's own live rectangle. It covers the gallery plus the room above it that the cards fly in through.
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;z-index:2;display:block;visibility:hidden";
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  } catch (e) {
    console.warn("About cards: no WebGL", e);
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(LENS, 1, 10, 20000);
  document.body.appendChild(canvas);
  // a probe that is always the tallest the screen gets (browser bars hidden), so nothing changes size while bars slide in and out
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:100lvh;visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const stableVH = () => probe.offsetHeight || window.innerHeight;
  let CW = 0;
  let CH = 0;
  const sizeCanvas = (wantW, wantH) => {
    if (Math.abs(wantW - CW) < 1 && Math.abs(wantH - CH) < 1) return;
    CW = wantW;
    CH = wantH;
    canvas.style.width = CW + "px";
    canvas.style.height = CH + "px";
    renderer.setPixelRatio(Math.max(1, Math.min(window.devicePixelRatio || 1, 2, 4000 / CH)));
    renderer.setSize(CW, CH, false);
    camera.aspect = CW / CH;
    const dist = CH / 2 / Math.tan((LENS * Math.PI) / 360); // the plane z = 0 is drawn 1:1 in CSS pixels
    camera.position.set(0, 0, dist);
    camera.far = dist * 6;
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };

  // ---------------- media ----------------
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  const media = new Map(); // tile element -> { tex, aspect, ready, player }
  let active = false;
  const pickVideoUrl = (video) => {
    const direct = video.currentSrc || video.getAttribute("src");
    if (direct) return direct;
    const list = Array.from(video.querySelectorAll("source[src]"));
    const playable = list.find((s) => !s.type || video.canPlayType(s.type));
    return playable ? playable.src : (list[0] && list[0].src) || "";
  };
  const loadImage = (m, url, n = 0) => {
    const base = url.replace(/([?&])cors=\d+/, "");
    loader.load(
      n ? base + (base.includes("?") ? "&" : "?") + "cors=" + n : base,
      (tex) => {
        tex.colorSpace = THREE.NoColorSpace;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        m.tex = tex;
        m.aspect = tex.image.width / tex.image.height;
        m.ready = true;
      },
      undefined,
      () => {
        if (n < 4) setTimeout(() => loadImage(m, base, n + 1), 500 * (n + 1));
      }
    );
  };
  const mediaFor = (tile) => {
    let m = media.get(tile);
    if (m) return m;
    m = { tex: null, aspect: 1, ready: false, player: null };
    media.set(tile, m);
    const video = tile.querySelector("video");
    const img = tile.querySelector("img");
    if (video) {
      const url = pickVideoUrl(video);
      if (url) {
        const v = document.createElement("video");
        v.crossOrigin = "anonymous";
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.setAttribute("playsinline", "");
        v.preload = "auto";
        v.src = url;
        v.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none";
        gallery.appendChild(v);
        m.player = v;
        try { video.pause(); } catch {}
        v.addEventListener("loadeddata", () => {
          if (!v.videoWidth) return;
          const tex = new THREE.VideoTexture(v);
          tex.colorSpace = THREE.NoColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          m.tex = tex;
          m.aspect = v.videoWidth / v.videoHeight;
          m.ready = true;
          if (active) v.play().catch(() => {});
        }, { once: true });
        v.load();
      }
    } else if (img) {
      const url = img.currentSrc || img.src;
      if (url) loadImage(m, url);
    }
    return m;
  };

  // ---------------- the cards ----------------
  const radiusPx = (tile) => parseFloat(getComputedStyle(tile).borderTopLeftRadius) || 4;
  const cards = tileEls.map((el) => {
    const m = mediaFor(el);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
      transparent: true,
      uniforms: {
        uTex: { value: null },
        uSize: { value: new THREE.Vector2(100, 100) },
        uImg: { value: 1 },
        uRadius: { value: 4 },
        uReady: { value: 0 },
        uPar: { value: new THREE.Vector2(1.12, 0) },
        uDir: { value: new THREE.Vector2(0.55, -0.83).normalize() },
        uBend: { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(100, 100, 40, 40), mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return { el, m, mat, mesh, w: 0, h: 0, p: -1 };
  });

  const ease3 = (t) => 1 - Math.pow(1 - t, 3);
  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  let hidden = false;
  const setOriginalsHidden = (hide) => {
    if (hidden === hide) return;
    hidden = hide;
    tileEls.forEach((t) => {
      if (hide) {
        t.dataset.cardsBg = t.style.background || "";
        t.style.background = "transparent";
      } else {
        t.style.background = t.dataset.cardsBg || "";
        delete t.dataset.cardsBg;
      }
      t.querySelectorAll(".image-parallax").forEach((el) => (el.style.visibility = hide ? "hidden" : ""));
    });
  };

  const startedAt = performance.now();
  let started = false;
  let wasActive = false;
  const tick = (time, deltaMs) => {
    if (!gallery.isConnected) {
      if (aboutCards) { aboutCards.destroy(); aboutCards = null; }
      return;
    }
    if (!active) {
      if (wasActive) {
        wasActive = false;
        canvas.style.visibility = "hidden";
      }
      return;
    }
    // nothing takes over from the flat tiles until every picture has arrived (or a few seconds have passed)
    cards.forEach((c) => {
      if (c.m.ready && c.mat.uniforms.uReady.value < 0.5) {
        c.mat.uniforms.uTex.value = c.m.tex;
        c.mat.uniforms.uImg.value = c.m.aspect;
        c.mat.uniforms.uReady.value = 1;
      }
    });
    if (!started) {
      if (!cards.every((c) => c.m.ready) && performance.now() - startedAt < 6000) return;
      started = true;
      setOriginalsHidden(true);
    }
    if (!wasActive) {
      wasActive = true;
      canvas.style.visibility = "visible";
    }
    const dt = Math.min(0.05, (deltaMs || 16) / 1000);
    const k = 1 - Math.exp(-dt * SMOOTH);
    const vh = stableVH();
    const rects = cards.map((c) => c.el.getBoundingClientRect());
    if (rects.some((r) => r.width < 2)) return;
    const gr = gallery.getBoundingClientRect();
    // canvas: from well above the gallery (room for the flight in) to just below it, and as wide as the page
    const hMax = Math.max(...rects.map((r) => r.height));
    const TOP = Math.round(vh * 0.95 + hMax * 1.2);
    sizeCanvas(document.documentElement.clientWidth, Math.round(gr.height + TOP + 40));
    let cr = canvas.getBoundingClientRect();
    const fixY = gr.top - TOP - cr.top;
    const fixX = -cr.left;
    if (Math.abs(fixY) > 0.4 || Math.abs(fixX) > 0.4) {
      canvas.style.top = (parseFloat(canvas.style.top) || 0) + fixY + "px";
      canvas.style.left = (parseFloat(canvas.style.left) || 0) + fixX + "px";
      cr = canvas.getBoundingClientRect();
    }
    const spreadX = Math.max(...rects.map((r) => r.left)) - Math.min(...rects.map((r) => r.left));
    const spreadY = Math.max(...rects.map((r) => r.top)) - Math.min(...rects.map((r) => r.top));
    const stacked = spreadY > spreadX;
    // visual order: left to right on wide screens, top to bottom when stacked
    const order = cards.map((c, i) => i).sort((a, b) => (stacked ? rects[a].top - rects[b].top : rects[a].left - rects[b].left));
    const n = cards.length;
    const wideP = clamp01((vh * WIDE_START - gr.top) / (vh * (WIDE_START - WIDE_END)));
    const hasMid = n === 3;
    let midE = 1; // eased progress of the middle card, which drives the outer cards' gap when stacked
    order.forEach((ci, rank) => {
      const isOuter = hasMid && rank !== 1;
      const c = cards[ci];
      const r = rects[ci];
      let target;
      let from; // -1: arrives from the left, 1: from the right
      if (stacked) {
        // stacked: only the middle card flies in (alternating side kept for 2-card layouts); the outer ones stay put
        target = isOuter ? 1 : clamp01((vh * STACK_START - r.top) / (vh * (STACK_START - STACK_END)));
        from = hasMid ? -1 : rank % 2 === 0 ? -1 : 1;
      } else {
        // wide: the middle card leads, the outer two start later, everything lands at the same scroll position
        target = isOuter ? clamp01((wideP - WIDE_DELAY) / (1 - WIDE_DELAY)) : wideP;
        from = -1;
      }
      c.p = c.p < 0 ? target : c.p + (target - c.p) * k;
      const p = c.p;
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      if (Math.abs(w - c.w) > 1 || Math.abs(h - c.h) > 1) {
        c.w = w;
        c.h = h;
        c.mesh.geometry.dispose();
        c.mesh.geometry = new THREE.PlaneGeometry(w, h, 40, 40);
        c.mat.uniforms.uSize.value.set(w, h);
        c.mat.uniforms.uRadius.value = radiusPx(c.el);
      }
      const cx = r.left + r.width / 2 - (cr.left + CW / 2);
      const cy = CH / 2 - (r.top + r.height / 2 - cr.top);
      const e = ease3(p);
      const q = clamp01(p / SETTLE);
      const eq = 1 - Math.pow(1 - q, 2.2);
      // an L-shaped path, rounded off (a smooth cubic Bezier): it enters just outside the left edge, drops almost straight down, turns
      // a soft corner near the height of its place, then glides to the right into position
      const x0 = -CW / 2 - cr.left - w * 0.55;
      const y0 = cy + Math.min(h * 1.7, CH * 0.45);
      const x1 = x0 + (cx - x0) * 0.02;
      const y1 = cy + h * 0.3;
      const x2 = cx - w * 0.5;
      const y2 = cy + h * 0.04;
      let wideFold = 0;
      let wideRoll = 0;
      let wideTwirl = 0;
      const t = e;
      const mt = 1 - t;
      const b0 = mt * mt * mt;
      const b1 = 3 * mt * mt * t;
      const b2 = 3 * mt * t * t;
      const b3 = t * t * t;
      if (stacked) {
        c.mesh.position.set(b0 * x0 + b1 * x1 + b2 * x2 + b3 * cx, b0 * y0 + b1 * y1 + b2 * y2 + b3 * cy, 0);
      } else {
        // wide screens: a true L, rounded: the drop is done early (fast ease), the sideways glide starts a little later and eases in and out
        const ty = 1 - Math.pow(1 - p, 3.5);
        const u = clamp01((p - 0.18) / 0.82);
        const tx = u * u * (3 - 2 * u);
        c.mesh.position.set(x0 + (cx - x0) * tx, y0 + (cy - y0) * ty, 0);
        wideFold = WIDE_FOLD * Math.pow(1 - tx, 0.85);
        wideRoll = WIDE_ROLL * Math.pow(1 - tx, 0.9);
        wideTwirl = TWIRL * 0.7 * Math.pow(1 - tx, 1.1);
      }
      if (hasMid && rank === 1) midE = ease3(clamp01((p - 0.2) / 0.8)); // the outer cards hold together a moment, then part
      if (isOuter) {
        // the outer cards never fly: they sit in line, tucked together with no gap, and part as the middle card arrives
        c.mesh.position.set(cx, cy, 0);
        if (stacked) {
          // stacked: the bottom card starts up against the top one and drops down
          if (rank === 2) c.mesh.position.y += (rects[order[2]].top - rects[order[0]].bottom - (rects[order[1]].top - rects[order[0]].bottom)) * (1 - midE); // keeps the normal gap between them
        } else {
          // side by side: both close in on the centre and slide apart (later in the scroll than the middle card starts, landing together)
          const gap = rects[order[2]].left - rects[order[0]].right - (rects[order[1]].left - rects[order[0]].right); // closes up to the normal gap
          c.mesh.position.x += (rank === 0 ? 1 : -1) * (gap / 2) * (1 - e);
        }
      }
      if (isOuter) c.mesh.rotation.set(0, 0, 0);
      else if (stacked) c.mesh.rotation.set(0, -from * TWIRL * (1 - eq), from * ROLL * (1 - ease3(q)));
      else c.mesh.rotation.set(0, -from * wideTwirl, wideRoll);
      c.mat.uniforms.uBend.value = isOuter ? 0 : (stacked ? STACK_FOLD * Math.pow(1 - clamp01(p / 0.94), 1.2) : wideFold);
      c.mat.uniforms.uDir.value.set(from < 0 ? 0.55 : -0.55, -0.83).normalize();
      // the picture drifts a little with the page, like the parallax of the flat tiles
      const par = clamp01((vh - r.top) / (vh + r.height));
      const Z = 1.12;
      c.mat.uniforms.uPar.value.set(Z, -(par - 0.5) * (1 - 1 / Z));
      c.mesh.renderOrder = isOuter ? 0 : 3;
      c.mesh.visible = isOuter || p > 0.001;
    });
    // one card at a time with a fresh depth buffer, so cards never cut through each other (only their own folds use depth)
    const drawn = cards.filter((c) => c.mesh.visible).sort((a, b) => a.mesh.renderOrder - b.mesh.renderOrder);
    renderer.clear();
    drawn.forEach((c) => {
      cards.forEach((o) => { o.mesh.userData.v = o.mesh.visible; o.mesh.visible = o === c; });
      renderer.clearDepth();
      renderer.render(scene, camera);
      cards.forEach((o) => { o.mesh.visible = o.mesh.userData.v; });
    });
  };

  // ---------------- lifecycle ----------------
  const io = new IntersectionObserver(
    (entries) => {
      active = entries.some((e) => e.isIntersecting);
      media.forEach((m) => {
        if (!m.player) return;
        if (active) m.player.play().catch(() => {});
        else m.player.pause();
      });
    },
    { rootMargin: "25% 0px" }
  );
  io.observe(gallery);
  gsap.ticker.add(tick);

  aboutCards = {
    destroy() {
      gsap.ticker.remove(tick);
      probe.remove();
      io.disconnect();
      setOriginalsHidden(false);
      cards.forEach((c) => {
        scene.remove(c.mesh);
        c.mesh.geometry.dispose();
        c.mat.dispose();
      });
      media.forEach((m) => {
        if (m.player) {
          m.player.pause();
          m.player.removeAttribute("src");
          m.player.load();
          m.player.remove();
        }
        if (m.tex) m.tex.dispose();
      });
      renderer.dispose();
      canvas.remove();
    },
  };
}
