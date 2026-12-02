# Carib212 Motion

A small, dependency-free UI motion kit for the Carib212 site. Ten interactions, one ES module,
one stylesheet, no build step.

Open [`index.html`](index.html) through the site's static server (`npm test` starts it, or use
any HTTP server) to see every effect with live controls and documentation.

```
motion/
  motion.css    library — tokens + effect primitives
  motion.js     library — ES module, auto-boots
  demo.css      this demo page's design system (not needed in production)
  index.html    interactive showcase + docs
  README.md     this file
```

## Quick start

```html
<link rel="stylesheet" href="motion/motion.css">
<script type="module" src="motion/motion.js"></script>
```

```html
<button data-magnetic="0.3">Reserve</button>
<section data-spotlight>…</section>
<article data-tilt="9" data-tilt-scale="1.03">…</article>
<div data-reveal="up" style="--reveal-delay:120ms">…</div>
<nav data-sticky-nav="24">…</nav>
<button data-back-to-top aria-label="Back to top">…</button>
```

Serve over HTTP — ES modules are blocked on `file://`.

## Effects and attributes

| # | Effect | Opt-in | Options |
|---|--------|--------|---------|
| 01 | Magnetic button | `data-magnetic` | value = strength (`0.16`–`0.62`), `data-magnetic-max="22"` (px) |
| 02 | Cursor spotlight | `data-spotlight` | `data-spotlight-size="340"` (px radius), CSS `--spot-color` |
| 03 | 3D tilt | `data-tilt` | value = max degrees, `data-tilt-scale="1.025"` |
| 04 | Scroll reveal | `data-reveal` | value = `up \| fade \| left \| right \| scale`, CSS `--reveal-delay` |
| 05 | Sticky nav | `data-sticky-nav` | value = scroll threshold in px (default `24`) |
| 06 | Hover feedback | CSS classes | `.cm-lift`, `.cm-zoom`, `.cm-sweep`, plus your own `:hover`/`:focus-visible` |
| 07 | Animated dropdown | `data-dropdown` | `data-dropdown-hover="false"` to disable hover-open |
| 08 | Custom cursor | `data-cursor-toggle` | one or more buttons; preference persists in `localStorage` |
| 09 | Smooth scrolling | automatic | any same-page `a[href^="#"]`; nav height measured at click time |
| 10 | Back to top | `data-back-to-top` | value = show-after px (default `560`) |

Sticky navigation, smooth scrolling and back-to-top are automatic once the module loads.
The rest are strictly opt-in.

### Dropdown markup

```html
<div class="dropdown" data-dropdown>
  <button data-dropdown-trigger aria-expanded="false" aria-controls="menu-1">Plan a stay</button>
  <ul id="menu-1" data-dropdown-panel role="menu" aria-hidden="true">
    <li role="none"><a role="menuitem" href="#rooms">Rooms &amp; rates</a></li>
    <li role="none"><a role="menuitem" href="#booking">Check availability</a></li>
  </ul>
</div>
```

The library sets `inert` on closed panels, supports hover + click + arrow keys + Escape, closes
on outside pointer-down, and returns focus to the trigger.

### Theme

```html
<button data-theme-toggle aria-pressed="false" aria-label="Switch to dark theme">…</button>
```

The library applies `data-theme="light|dark"` to `<html>`, stores the choice in
`localStorage('carib:theme')`, follows the system preference when no choice is stored, and
updates `meta[name="theme-color"]`. Set the theme before first paint with a small inline script
if you want to avoid a flash — see the head of `index.html`.

## Runtime API

```js
import { motion, configureMotion } from './motion/motion.js';

configureMotion({
  duration: 1.2,      // CSS duration multiplier, 0.25–3
  intensity: 0.8,     // magnetic/tilt displacement, 0–2
  easing: 'spring',   // out | inout | spring | linear
  enabled: true,      // false behaves like prefers-reduced-motion
});

motion.replayReveals();      // re-run entrance animations
motion.refresh();            // rebind after injecting markup
motion.destroy();            // remove every listener (client-side route swap)
motion.setCursorEnabled(true);
motion.settings;             // read-only snapshot
```

`window.CaribMotion` points at the same object after auto-boot.

## Tokens

Override on `:root` (or a subtree) before the module runs:

```css
:root {
  --dur-fast: 160ms;
  --dur: 260ms;
  --dur-slow: 620ms;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --reveal-y: 26px;      /* JS scales this from intensity */
  --reveal-x: 26px;
  --spot-size: 340px;
  --spot-color: color-mix(in srgb, #6fd3c7 26%, transparent);
  --cursor-color: #0b1d2e;
  --scroll-offset: 104px; /* anchor scroll margin */
}
```

`configureMotion()` writes the duration scale, easing and intensity to `<html>` inline styles,
so runtime changes win over stylesheet values by design.

## Accessibility

- `prefers-reduced-motion: reduce` disables transitions, parallax-style movement, the custom
  cursor trail and all entrance offsets. Reveal content is shown immediately.
- Mouse-dependent effects require `(pointer: fine)`; touch devices never bind them.
- Hover feedback is duplicated on `:focus-visible`.
- Closed dropdowns are `inert`, not merely transparent, so they leave the tab order.
- Anchor jumps move focus to the destination for screen readers.
- Back-to-top is removed from the tab order while hidden.
- Every icon button in the demo has an accessible name; decorative SVGs are `aria-hidden`.
- Light and dark palettes use semantic tokens and were checked at 4.5:1 for body text.

## Performance

- Only `transform` and `opacity` animate. No layout-triggering properties.
- Pointer moves are coalesced into one `requestAnimationFrame` per element; spotlight and
  custom cursor use the same pattern.
- Scroll listeners are passive and rAF-throttled.
- `IntersectionObserver` replaces scroll polling for reveals and unobserves each element after
  it enters.
- Listeners are attached with one `AbortController` per feature and released by `destroy()`.
- The custom cursor's rAF loop stops when disabled, hidden or reduced.
- Content stays visible if the module never loads: the hidden reveal state is scoped to
  `html.has-js`, which only the module adds.

## No build step, no SSR

The module guards all DOM access behind `typeof window !== 'undefined'` checks, so it can be
imported by a bundler without executing at import time. Auto-boot only happens in a browser.
For server-rendered HTML, emit the `data-*` attributes as usual; the first client boot binds
them. Nothing in `motion.css` depends on JavaScript except the reveal hidden state, which is
gated on `.has-js`.

## Integrating with the existing site

`cariblivesite/index.html` currently loads `motion@11.18.2` from jsDelivr for its carousel and
reveals. You can adopt this kit incrementally:

1. Add `motion/motion.css` and `motion/motion.js` alongside the existing page.
2. Add `data-sticky-nav` to `#navbar` only after removing the page's own `navbar.scrolled`
   handler, otherwise both will toggle state.
3. Replace `.reveal` / `.reveal-group` markup with `data-reveal` when convenient; the existing
   Motion CDN calls can then be removed, along with the dependency.

The demo page is intentionally self-contained so the two systems can be compared side by side.

## Tests

```bash
npx playwright test tests/motion.spec.js
```

The suite runs against the same static server as the rest of the repo and covers: load without
errors, sticky state, dropdown keyboard/pointer behaviour, reveal, magnetic/tilt CSS variables,
custom cursor opt-in, theme persistence, smooth anchors, back-to-top, reduced motion, and a
touch context that confirms pointer effects stay off.

## Browser support

Evergreen Chrome, Edge, Firefox and Safari. Uses `matchMedia`, `IntersectionObserver`,
`AbortController`, `inert`, pointer events, CSS custom properties and `color-mix()`.
`inert` falls back gracefully to `aria-hidden` + `visibility` where unsupported.
