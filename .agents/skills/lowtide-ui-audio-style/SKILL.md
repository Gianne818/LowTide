---
name: lowtide-ui-audio-style
description: >-
  LowTide UI aesthetic, typography, Tailwind v4 + Motion animation rules, menus, instruments, mobile joystick, and Web Audio synthesis.
  Use when editing index.html, main.css, HudController, UnifiedMenu, EntryPortal, InstrumentOverlay, TouchJoystick, or AudioEngine.
---

# LowTide UI, Motion, Instruments & Web Audio

## Typography & Coastal Glass Aesthetic
- **Fonts**: `'Plus Jakarta Sans'` for all UI/body/editor/nameplate text (`index.html`, `src/ui/styles/main.css`, `InstrumentOverlay.ts`, `RemoteWanderers.ts`, `SocialVisuals.ts`) and `'Cormorant Garamond'` for `.serif-title` wordmark, modal headings, and `.env-readout`.
- **Entry Portal**: Keep the logo clean typographic `LOWTIDE` (no orange/black button combinations); frosted dark glass with warm gold (`#ffd83b`) and Starlight blue-indigo (`#547eff` / `#72b6ff`) accents.
- **HUD Chrome Hiding**: Whenever any interface opens (`UnifiedMenu`, `ShrineModal`, `FriendshipModal`, `FriendsDrawer`, `InstrumentOverlay`), hide top `<header>` and `<nav>` via `hud.setInterfaceOpen()` (`.hud-interface-hidden`) and let drawers reclaim `top-4 sm:top-6` (notch-safe on mobile).
- **Dismissal Rules**: Clicking/tapping outside blocking modals or pressing `Esc` closes them without moving the Wanderer. During `InstrumentOverlay`, disable single-tap-to-move (`Wanderer.guideToPoint` returns `false`) and exit via double-tap outside, `Close`, or `Esc`.

## Tailwind CSS v4 & `motion` Pitfalls
- **Unlayered `display` vs `.hidden`**: Never put unlayered `display: flex` on overlays in `main.css` — in Tailwind v4 it overrides `@layer utilities` `.hidden { display: none; }`, trapping invisible overlays over the canvas. Wrap component display rules or toggle explicit visibility classes.
- **`motion` (`animate`) rules**:
  - Always pass explicit `[from, to]` keyframes (do not reset `style.opacity = '0'` manually before `animate(..., { opacity: 1 })`, as Motion caches MotionValues).
  - Await `anim.then(...)`, never `anim.finished` (undefined on `GroupAnimationWithThen`).
  - Never animate `filter: blur(...)` with `type: 'spring'` or leave inline `filter` after exit — it smears serif text.
- **Centered pill `:active`**: On horizontally centered elements (`#action-prompt`), preserve `translate(-50%, 0)` in `:active` (`transform: translate(-50%, 0) scale(0.97)`) so taps do not jump sideways.
- **Non-selectable tiles**: Keep `user-select: none` on instrument pad labels (`Do` key letters) so rapid tapping/copy-selection never glitches input.

## Instruments (`InstrumentOverlay.ts`) & Mobile Joystick (`TouchJoystick.ts`)
- **Sky-style & 12-Tone modes**: `Scale` (`5` cols × `2–6` rows, `10–30` notes) and `12-Tone` (`1–3` Piano-Hybrid octaves with `5` raised dark-indigo `♯/♭` prism keys over `7` diatonic Sky shapes). Display **only** the selected key signature's `Do` letter; keep `Re–Ti` and accidentals text-free.
- **Input & Resize**: Trigger audio, visual pulse, and `navigator.vibrate?.(5)` on `pointerdown`; support multi-touch & drag-strum via `document.elementFromPoint`; match keyboard shortcuts by `e.code` (`Shift` = `+1` octave, `[` / `]` shifts active `2`-octave window in `3`-octave `12-Tone`); resize dynamically via corner grip (`--inst-scale`, persisted in `localStorage`) and synced slider.
- **Mobile Joystick**: Lower-left quadrant (`#mobile-stick`, `min(48vw, 360px)` × `min(46vh, 360px)`) anchors the `112px` ring dynamically at `touchstart` and rotates `#mobile-stick-arrow` along the swipe vector.

## Procedural Web Audio (`src/environment/AudioEngine.ts`)
- Zero external audio files; route `ambience`, `chimes`, `sfx`, and `instrument` buses through a shared master `DynamicsCompressorNode` safety limiter.
- Drive ambience dynamically from world state (no manual ambient preset selector in Moments/Journal).
- For mobile stability during rapid ukulele (`playUkuleleNote`) and ocarina (`playOcarinaNote`) spam: pre-bake harmonic buffers, cap voice polyphony with oldest-voice stealing, and avoid heavy per-note node graphs or expensive convolution on every pluck.
- Reserve SFX for tactile physical events (jellyfish `bwop`, lantern ember crackle, chimes); avoid noisy clicks on every minor UI popup.

## Verification
- Run `npm run build` and verify `prefers-reduced-motion` / `prefers-reduced-transparency` styles remain intact.
