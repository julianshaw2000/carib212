/*!
 * Carib Motion — a small, dependency-free UI motion kit.
 * v1.0.0 · MIT
 *
 * Native APIs only: CSS transitions, requestAnimationFrame,
 * IntersectionObserver, Pointer Events, matchMedia.
 *
 * Usage:
 *   <link rel="stylesheet" href="motion.css">
 *   <script type="module" src="motion.js"></script>
 *
 * Opt an element in with a data attribute:
 *   <button data-magnetic>…</button>
 *   <section data-spotlight>…</section>
 *   <article data-tilt>…</article>
 *   <div data-reveal>…</div>
 *   <nav data-sticky-nav>…</nav>
 *   <div data-dropdown>…</div>
 *   <button data-back-to-top>…</button>
 *   <button data-theme-toggle>…</button>
 *   <button data-cursor-toggle>…</button>
 */

const EASES = {
  out: 'cubic-bezier(0.22, 1, 0.36, 1)',
  inout: 'cubic-bezier(0.65, 0, 0.35, 1)',
  spring: 'cubic-bezier(0.34, 1.4, 0.64, 1)',
  linear: 'linear',
};

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const FINE_QUERY = '(pointer: fine)';

const settings = {
  /** Global 0–1.5 multiplier for magnetic / tilt displacement. */
  intensity: 1,
  /** Global multiplier for CSS duration tokens. */
  duration: 1,
  /** out | inout | spring | linear */
  easing: 'out',
  /** Master switch; false behaves like reduced motion. */
  enabled: true,
};

const cleanups = [];
let initialized = false;
let globalsBound = false;
let revealObserver = null;

/* ── environment helpers ─────────────────────────────────────── */

const isBrowser = () =>
  typeof window !== 'undefined' && typeof document !== 'undefined';

function media(query) {
  if (!isBrowser()) {
    return { matches: false, addEventListener() {}, removeEventListener() {} };
  }
  return window.matchMedia(query);
}

const reducedMQL = media(REDUCED_QUERY);
const fineMQL = media(FINE_QUERY);

/** True when motion should be suppressed. */
export function prefersReducedMotion() {
  return !settings.enabled || reducedMQL.matches;
}

/** Mouse-dependent effects are only bound where a precise pointer exists. */
export function hasFinePointer() {
  return fineMQL.matches;
}

function number(value, fallback) {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/* ── settings ────────────────────────────────────────────────── */

/** Push the current settings into CSS custom properties + root classes. */
function applySettings() {
  if (!isBrowser()) return;
  const root = document.documentElement;
  const style = root.style;
  const d = settings.duration;

  style.setProperty('--dur-fast', `${Math.round(160 * d)}ms`);
  style.setProperty('--dur', `${Math.round(260 * d)}ms`);
  style.setProperty('--dur-slow', `${Math.round(620 * d)}ms`);
  style.setProperty('--ease-out', EASES[settings.easing] ?? EASES.out);
  style.setProperty('--motion-intensity', String(settings.intensity));
  style.setProperty('--reveal-y', `${Math.round(26 * settings.intensity)}px`);
  style.setProperty('--reveal-x', `${Math.round(26 * settings.intensity)}px`);

  root.classList.toggle('motion-disabled', !settings.enabled);
}

/**
 * Update motion settings at runtime.
 * @param {{intensity?:number,duration?:number,easing?:'out'|'inout'|'spring'|'linear',enabled?:boolean}} patch
 */
export function configureMotion(patch = {}) {
  const wasEnabled = settings.enabled;
  if (typeof patch.intensity === 'number') {
    settings.intensity = clamp(patch.intensity, 0, 2);
  }
  if (typeof patch.duration === 'number') {
    settings.duration = clamp(patch.duration, 0.25, 3);
  }
  if (typeof patch.easing === 'string' && EASES[patch.easing]) {
    settings.easing = patch.easing;
  }
  if (typeof patch.enabled === 'boolean') {
    settings.enabled = patch.enabled;
  }
  applySettings();

  /* Enabling/disabling changes which effects are allowed to bind. */
  if (wasEnabled !== settings.enabled) refreshMotion();

  return { ...settings };
}

export function getMotionSettings() {
  return { ...settings };
}

/* ── 1. Magnetic buttons ─────────────────────────────────────── */

function initMagnetic(root) {
  if (prefersReducedMotion() || !hasFinePointer()) return;

  const teardown = [];

  root
    .querySelectorAll('[data-magnetic]:not([data-magnetic-bound])')
    .forEach((el) => {
      el.setAttribute('data-magnetic-bound', '');
      const ac = new AbortController();
      let raf = 0;
      let targetX = 0;
      let targetY = 0;

      const strength = number(el.dataset.magnetic, 0.34);
      const max = number(el.dataset.magneticMax, 22);

      const apply = () => {
        raf = 0;
        el.style.setProperty('--mx', `${targetX.toFixed(2)}px`);
        el.style.setProperty('--my', `${targetY.toFixed(2)}px`);
      };

      const onMove = (event) => {
        const rect = el.getBoundingClientRect();
        const dx = event.clientX - (rect.left + rect.width / 2);
        const dy = event.clientY - (rect.top + rect.height / 2);
        const scale = strength * settings.intensity;
        targetX = clamp(dx * scale, -max, max);
        targetY = clamp(dy * scale, -max, max);
        if (!raf) raf = requestAnimationFrame(apply);
      };

      const onLeave = () => {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        el.classList.remove('is-magnetic-moving');
        el.style.setProperty('--mx', '0px');
        el.style.setProperty('--my', '0px');
      };

      const onEnter = () => el.classList.add('is-magnetic-moving');

      el.addEventListener('pointerenter', onEnter, { signal: ac.signal, passive: true });
      el.addEventListener('pointermove', onMove, { signal: ac.signal, passive: true });
      el.addEventListener('pointerleave', onLeave, { signal: ac.signal, passive: true });
      el.addEventListener('blur', onLeave, { signal: ac.signal });

      teardown.push(() => {
        ac.abort();
        if (raf) cancelAnimationFrame(raf);
        el.removeAttribute('data-magnetic-bound');
        el.classList.remove('is-magnetic-moving');
        el.style.removeProperty('--mx');
        el.style.removeProperty('--my');
      });
    });

  return () => teardown.forEach((fn) => fn());
}

/* ── 2. Cursor spotlight ─────────────────────────────────────── */

function initSpotlight(root) {
  if (prefersReducedMotion() || !hasFinePointer()) return;

  const teardown = [];

  root
    .querySelectorAll('[data-spotlight]:not([data-spotlight-bound])')
    .forEach((el) => {
      el.setAttribute('data-spotlight-bound', '');
      const ac = new AbortController();
      let raf = 0;

      const onMove = (event) => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const rect = el.getBoundingClientRect();
          el.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
          el.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
        });
      };

      const onEnter = (event) => {
        el.classList.add('is-spotlit');
        onMove(event);
      };
      const onLeave = () => {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        el.classList.remove('is-spotlit');
      };

      el.addEventListener('pointerenter', onEnter, { signal: ac.signal, passive: true });
      el.addEventListener('pointermove', onMove, { signal: ac.signal, passive: true });
      el.addEventListener('pointerleave', onLeave, { signal: ac.signal, passive: true });

      teardown.push(() => {
        ac.abort();
        if (raf) cancelAnimationFrame(raf);
        el.removeAttribute('data-spotlight-bound');
        el.classList.remove('is-spotlit');
        el.style.removeProperty('--spot-x');
        el.style.removeProperty('--spot-y');
      });
    });

  return () => teardown.forEach((fn) => fn());
}

/* ── 3. 3D tilt cards ────────────────────────────────────────── */

function initTilt(root) {
  if (prefersReducedMotion() || !hasFinePointer()) return;

  const teardown = [];

  root.querySelectorAll('[data-tilt]:not([data-tilt-bound])').forEach((el) => {
    el.setAttribute('data-tilt-bound', '');
    const ac = new AbortController();
    let raf = 0;

    /* data-tilt is the max tilt in degrees; data-tilt-scale is hover scale. */
    const maxTilt = number(el.dataset.tilt, 9);
    const scale = number(el.dataset.tiltScale, 1.025);

    const reset = () => {
      el.classList.remove('is-tilting');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
      el.style.setProperty('--tilt-scale', '1');
      el.style.setProperty('--glare', '0');
      el.style.setProperty('--gx', '50%');
      el.style.setProperty('--gy', '50%');
    };

    const onMove = (event) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const rect = el.getBoundingClientRect();
        const px = clamp((event.clientX - rect.left) / rect.width, 0, 1);
        const py = clamp((event.clientY - rect.top) / rect.height, 0, 1);
        const limit = maxTilt * settings.intensity;

        el.classList.add('is-tilting');
        el.style.setProperty('--rx', `${((0.5 - py) * limit * 2).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${((px - 0.5) * limit * 2).toFixed(2)}deg`);
        el.style.setProperty('--tilt-scale', String(1 + (scale - 1) * settings.intensity));
        el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
        el.style.setProperty('--glare', '1');
      });
    };

    el.addEventListener('pointerenter', onMove, { signal: ac.signal, passive: true });
    el.addEventListener('pointermove', onMove, { signal: ac.signal, passive: true });
    el.addEventListener('pointerleave', reset, { signal: ac.signal, passive: true });
    el.addEventListener('blur', reset, { signal: ac.signal });

    teardown.push(() => {
      ac.abort();
      if (raf) cancelAnimationFrame(raf);
      el.removeAttribute('data-tilt-bound');
      reset();
    });
  });

  return () => teardown.forEach((fn) => fn());
}

/* ── 4. Scroll reveal ────────────────────────────────────────── */

function revealAll(root) {
  root.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-revealed'));
}

function initReveal(root) {
  const elements = [...root.querySelectorAll('[data-reveal]:not([data-reveal-bound])')];
  elements.forEach((el) => {
    el.setAttribute('data-reveal-bound', '');
    if (prefersReducedMotion()) el.classList.add('is-revealed');
  });

  if (prefersReducedMotion()) {
    revealAll(root);
    return () => {
      elements.forEach((el) => el.removeAttribute('data-reveal-bound'));
    };
  }

  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-revealed');
          revealObserver.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }
    );
  }

  elements.forEach((el) => revealObserver.observe(el));

  return () => {
    elements.forEach((el) => {
      revealObserver?.unobserve(el);
      el.removeAttribute('data-reveal-bound');
    });
  };
}

/** Re-run entrance animations — handy for demo "replay" controls. */
export function replayReveals(root = document) {
  const elements = [...root.querySelectorAll('[data-reveal]')];
  if (prefersReducedMotion()) {
    elements.forEach((el) => el.classList.add('is-revealed'));
    return;
  }
  elements.forEach((el) => {
    el.classList.remove('is-revealed');
    revealObserver?.unobserve(el);
  });
  /* Force a style flush so removing the class restarts the transition. */
  void document.body.offsetWidth;
  elements.forEach((el) => revealObserver?.observe(el));
}

/* ── 5. Sticky navigation state ──────────────────────────────── */

function initStickyNav(root) {
  const navs = [...root.querySelectorAll('[data-sticky-nav]:not([data-sticky-bound])')];
  if (!navs.length) return;

  navs.forEach((nav) => nav.setAttribute('data-sticky-bound', ''));
  const ac = new AbortController();
  let raf = 0;

  const update = () => {
    raf = 0;
    const threshold = number(navs[0]?.dataset.stickyNav, 24);
    const stuck = window.scrollY > threshold;
    navs.forEach((nav) => nav.classList.toggle('is-stuck', stuck));
    document.documentElement.classList.toggle('page-scrolled', stuck);
  };

  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(update);
  };

  window.addEventListener('scroll', onScroll, { passive: true, signal: ac.signal });
  window.addEventListener('resize', onScroll, { passive: true, signal: ac.signal });
  update();

  return () => {
    ac.abort();
    if (raf) cancelAnimationFrame(raf);
    navs.forEach((nav) => {
      nav.removeAttribute('data-sticky-bound');
      nav.classList.remove('is-stuck');
    });
    document.documentElement.classList.remove('page-scrolled');
  };
}

/* ── 6. Animated dropdowns ───────────────────────────────────── */

function initDropdowns(root) {
  const teardown = [];

  root.querySelectorAll('[data-dropdown]:not([data-dropdown-bound])').forEach((dd) => {
    dd.setAttribute('data-dropdown-bound', '');
    const trigger = dd.querySelector('[data-dropdown-trigger]');
    const panel = dd.querySelector('[data-dropdown-panel]');
    if (!trigger || !panel) return;

    const ac = new AbortController();
    let hoverTimer = 0;
    let closeTimer = 0;
    const hoverEnabled = dd.dataset.dropdownHover !== 'false' && hasFinePointer();

    const items = () => [...panel.querySelectorAll('[role="menuitem"], a[href], button')];

    const setOpen = (open, { focus = false } = {}) => {
      dd.classList.toggle('is-open', open);
      trigger.setAttribute('aria-expanded', String(open));
      panel.setAttribute('aria-hidden', String(!open));
      try {
        panel.inert = !open;
      } catch {
        if (open) panel.removeAttribute('inert');
        else panel.setAttribute('inert', '');
      }
      if (open && focus) {
        requestAnimationFrame(() => items()[0]?.focus());
      }
      if (!open && panel.contains(document.activeElement)) {
        trigger.focus({ preventScroll: true });
      }
    };

    const isOpen = () => dd.classList.contains('is-open');

    const toggle = () => setOpen(!isOpen(), { focus: !isOpen() });

    const onTriggerClick = (event) => {
      event.preventDefault();
      clearTimeout(closeTimer);
      toggle();
    };

    const onKeydown = (event) => {
      if (event.key === 'Escape' && isOpen()) {
        event.preventDefault();
        setOpen(false);
        trigger.focus({ preventScroll: true });
      }
    };

    const onTriggerKeydown = (event) => {
      if (event.key === 'ArrowDown' || event.key === 'Down') {
        event.preventDefault();
        setOpen(true, { focus: true });
      }
    };

    const onPanelKeydown = (event) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const list = items();
      if (!list.length) return;
      event.preventDefault();
      const index = list.indexOf(document.activeElement);
      let next = index;
      if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = list.length - 1;
      else if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % list.length;
      else next = index <= 0 ? list.length - 1 : index - 1;
      list[next].focus();
    };

    const onOutside = (event) => {
      if (!dd.contains(event.target)) setOpen(false);
    };

    const onEnter = () => {
      if (!hoverEnabled) return;
      clearTimeout(closeTimer);
      hoverTimer = window.setTimeout(() => setOpen(true), 90);
    };

    const onLeave = () => {
      if (!hoverEnabled) return;
      clearTimeout(hoverTimer);
      closeTimer = window.setTimeout(() => setOpen(false), 160);
    };

    trigger.addEventListener('click', onTriggerClick, { signal: ac.signal });
    trigger.addEventListener('keydown', onTriggerKeydown, { signal: ac.signal });
    dd.addEventListener('keydown', onKeydown, { signal: ac.signal });
    panel.addEventListener('keydown', onPanelKeydown, { signal: ac.signal });
    panel.addEventListener(
      'click',
      (event) => {
        if (event.target.closest('a[href], [role="menuitem"]')) setOpen(false);
      },
      { signal: ac.signal }
    );
    document.addEventListener('pointerdown', onOutside, { signal: ac.signal });
    dd.addEventListener('pointerenter', onEnter, { signal: ac.signal, passive: true });
    dd.addEventListener('pointerleave', onLeave, { signal: ac.signal, passive: true });
    trigger.setAttribute('aria-haspopup', 'true');
    setOpen(false);

    teardown.push(() => {
      clearTimeout(hoverTimer);
      clearTimeout(closeTimer);
      ac.abort();
      dd.classList.remove('is-open');
      dd.removeAttribute('data-dropdown-bound');
      trigger.setAttribute('aria-expanded', 'false');
    });
  });

  return () => teardown.forEach((fn) => fn());
}

/* ── 7. Custom cursor ────────────────────────────────────────── */

const CURSOR_KEY = 'carib:cursor';

function createCursorLayer() {
  const layer = document.createElement('div');
  layer.className = 'cm-cursor';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML =
    '<span class="cm-cursor__ring"></span><span class="cm-cursor__dot"></span>';
  document.body.appendChild(layer);
  return layer;
}

function initCursor(root) {
  const toggles = [...root.querySelectorAll('[data-cursor-toggle]')];

  if (!hasFinePointer()) {
    toggles.forEach((btn) => {
      btn.hidden = true;
    });
    return;
  }

  /* No opt-in control on this page: do not add a cursor layer at all. */
  if (!toggles.length) return;

  const layer = root.querySelector('.cm-cursor') || createCursorLayer();
  const ring = layer.querySelector('.cm-cursor__ring');
  const dot = layer.querySelector('.cm-cursor__dot');
  const ac = new AbortController();

  let enabled = false;
  try {
    enabled = localStorage.getItem(CURSOR_KEY) === 'true';
  } catch {
    /* Storage can be blocked; default off. */
  }

  const state = { x: -100, y: -100, rx: -100, ry: -100, raf: 0, visible: false };

  const paint = () => {
    state.raf = 0;
    const instant = reducedMQL.matches;
    state.rx = instant ? state.x : state.rx + (state.x - state.rx) * 0.18;
    state.ry = instant ? state.y : state.ry + (state.y - state.ry) * 0.18;
    ring.style.transform = `translate3d(${state.rx.toFixed(2)}px, ${state.ry.toFixed(2)}px, 0) translate(-50%, -50%)`;
    dot.style.transform = `translate3d(${state.x}px, ${state.y}px, 0) translate(-50%, -50%)`;
    if (enabled && state.visible && !instant) {
      state.raf = requestAnimationFrame(paint);
    }
  };

  const start = () => {
    if (!state.raf) state.raf = requestAnimationFrame(paint);
  };

  const setEnabled = (value, { persist = true } = {}) => {
    enabled = value;
    document.documentElement.classList.toggle('cursor-enabled', value);
    layer.classList.toggle('is-active', value);
    toggles.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(value));
      btn.setAttribute('aria-label', value ? 'Disable custom cursor' : 'Enable custom cursor');
    });
    if (persist) {
      try {
        localStorage.setItem(CURSOR_KEY, String(value));
      } catch {
        /* ignore */
      }
    }
    if (value) start();
    else if (state.raf) {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    }
  };

  const onMove = (event) => {
    state.x = event.clientX;
    state.y = event.clientY;
    if (!state.visible) {
      state.visible = true;
      state.rx = state.x;
      state.ry = state.y;
      layer.classList.add('is-visible');
      if (enabled) {
        if (reducedMQL.matches) paint();
        else start();
      }
    }
  };

  const onLeave = (event) => {
    if (event.relatedTarget) return;
    state.visible = false;
    layer.classList.remove('is-visible');
  };

  const onOver = (event) => {
    const interactive = event.target.closest(
      'a, button, [role="button"], input, select, textarea, summary, label, [data-cursor="grow"]'
    );
    layer.classList.toggle('is-interactive', Boolean(interactive));
  };

  const onToggle = () => setEnabled(!enabled);

  toggles.forEach((btn) => {
    btn.hidden = false;
    btn.addEventListener('click', onToggle, { signal: ac.signal });
  });
  window.addEventListener('pointermove', onMove, { signal: ac.signal, passive: true });
  window.addEventListener('pointerover', onOver, { signal: ac.signal, passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave, {
    signal: ac.signal,
    passive: true,
  });

  setEnabled(enabled, { persist: false });

  return () => {
    ac.abort();
    if (state.raf) cancelAnimationFrame(state.raf);
    document.documentElement.classList.remove('cursor-enabled');
    layer.classList.remove('is-active', 'is-visible', 'is-interactive');
  };
}

/** Programmatic control for the optional custom cursor. */
export function setCursorEnabled(value) {
  const toggle = document.querySelector('[data-cursor-toggle]');
  if (!hasFinePointer() || !toggle) return false;
  const target = Boolean(value);
  const current = document.documentElement.classList.contains('cursor-enabled');
  if (current !== target) toggle.click();
  return target;
}

/* ── 8. Smooth anchor scrolling ──────────────────────────────── */

function initSmoothScroll(root) {
  const ac = new AbortController();

  const onClick = (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor) return;

    const hash = anchor.getAttribute('href');
    if (!hash || hash === '#') return;

    let id = hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      /* keep raw */
    }
    const target = document.getElementById(id);
    if (!target || target === document.body) return;

    event.preventDefault();

    const nav = document.querySelector('[data-sticky-nav]');
    const offset = (nav?.getBoundingClientRect().height ?? 0) + 18;
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset);

    window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });

    if (history.pushState) history.pushState(null, '', hash);

    /* Move focus for keyboard and screen-reader users without a second jump. */
    const hadTabindex = target.hasAttribute('tabindex');
    if (!hadTabindex) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    if (!hadTabindex) {
      target.addEventListener(
        'blur',
        () => target.removeAttribute('tabindex'),
        { once: true }
      );
    }
  };

  document.addEventListener('click', onClick, { signal: ac.signal });

  return () => ac.abort();
}

/* ── 9. Back to top ──────────────────────────────────────────── */

function initBackToTop(root) {
  const buttons = [...root.querySelectorAll('[data-back-to-top]:not([data-top-bound])')];
  if (!buttons.length) return;

  buttons.forEach((btn) => btn.setAttribute('data-top-bound', ''));
  const ac = new AbortController();
  let raf = 0;
  const threshold = number(buttons[0]?.dataset.backToTop, 560);

  const update = () => {
    raf = 0;
    const visible = window.scrollY > threshold;
    buttons.forEach((btn) => {
      btn.classList.toggle('is-visible', visible);
      btn.tabIndex = visible ? 0 : -1;
      btn.setAttribute('aria-hidden', String(!visible));
    });
  };

  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(update);
  };

  const onClick = () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    const heading = document.querySelector('h1');
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  };

  buttons.forEach((btn) => btn.addEventListener('click', onClick, { signal: ac.signal }));
  window.addEventListener('scroll', onScroll, { passive: true, signal: ac.signal });
  update();

  return () => {
    ac.abort();
    if (raf) cancelAnimationFrame(raf);
    buttons.forEach((btn) => {
      btn.removeAttribute('data-top-bound');
      btn.classList.remove('is-visible');
    });
  };
}

/* ── 10. Theme (light / dark) ───────────────────────────────── */

const THEME_KEY = 'carib:theme';

function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function syncThemeUI() {
  const dark = currentTheme() === 'dark';
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(dark));
    btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#071418' : '#F6F1E8');
}

function setTheme(theme, { persist = true } = {}) {
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* ignore */
    }
  }
  syncThemeUI();
}

function initTheme(root) {
  if (root !== document) return;

  let stored = null;
  try {
    stored = localStorage.getItem(THEME_KEY);
  } catch {
    /* ignore */
  }

  if (!document.documentElement.dataset.theme) {
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(stored ?? (systemDark ? 'dark' : 'light'), { persist: false });
  } else {
    document.documentElement.style.colorScheme =
      document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  const ac = new AbortController();
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener(
      'click',
      () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark'),
      { signal: ac.signal }
    );
  });

  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const onSystem = (event) => {
    let hasStored = false;
    try {
      hasStored = Boolean(localStorage.getItem(THEME_KEY));
    } catch {
      /* ignore */
    }
    if (!hasStored) setTheme(event.matches ? 'dark' : 'light', { persist: false });
  };
  system.addEventListener('change', onSystem, { signal: ac.signal });

  syncThemeUI();

  return () => {
    ac.abort();
    system.removeEventListener('change', onSystem);
  };
}

/* ── lifecycle ───────────────────────────────────────────────── */

const ELEMENT_FEATURES = [initMagnetic, initSpotlight, initTilt, initReveal];
const GLOBAL_FEATURES = [
  initStickyNav,
  initDropdowns,
  initCursor,
  initSmoothScroll,
  initBackToTop,
  initTheme,
];

function runFeature(fn, root) {
  const cleanup = fn(root);
  if (typeof cleanup === 'function') cleanups.push(cleanup);
}

function teardown() {
  while (cleanups.length) {
    const cleanup = cleanups.pop();
    try {
      cleanup();
    } catch {
      /* one bad cleanup must not stop the rest */
    }
  }
  revealObserver?.disconnect();
  revealObserver = null;
  globalsBound = false;
}

/**
 * Bind every `data-*` opt-in inside `root`. Safe to call more than once.
 * @param {ParentNode} [root]
 */
export function initMotion(root = document) {
  if (!isBrowser()) return api;
  if (root === document) {
    if (initialized) return api;
    initialized = true;
  }

  document.documentElement.classList.add('has-js');
  applySettings();

  ELEMENT_FEATURES.forEach((fn) => runFeature(fn, root));

  if (root === document && !globalsBound) {
    globalsBound = true;
    GLOBAL_FEATURES.forEach((fn) => runFeature(fn, root));
  }

  return api;
}

/** Unbind everything. Useful before a client-side route change or in tests. */
export function destroyMotion() {
  if (!isBrowser()) return;
  teardown();
  initialized = false;
}

/**
 * Re-scan the DOM and rebind effects that are now allowed.
 * Call after injecting markup, or after changing `prefers-reduced-motion`.
 */
export function refreshMotion() {
  if (!isBrowser()) return api;
  /* A full rebind is the only way to pick up newly injected dropdowns,
     back-to-top buttons and themes without duplicating document listeners. */
  destroyMotion();
  initMotion(document);
  if (!settings.enabled) revealAll(document);
  return api;
}

/** Rebind when the OS reduced-motion preference flips mid-session. */
function onReducedChange() {
  teardown();
  initialized = false;
  initMotion(document);
}

export const motion = {
  init: initMotion,
  destroy: destroyMotion,
  refresh: refreshMotion,
  configure: configureMotion,
  replayReveals,
  setCursorEnabled,
  get settings() {
    return getMotionSettings();
  },
};

const api = motion;

/* ── auto-boot (browser only) ───────────────────────────────── */
if (isBrowser()) {
  const boot = () => {
    initMotion(document);
    reducedMQL.addEventListener('change', onReducedChange);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
  window.CaribMotion = motion;
}
