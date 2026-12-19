---
name: lowtide-game-ui
description: >-
  LowTide's game UI craft manual: two-tier iconography (pill-free cream-gold & starlight HUD
  emblems vs. 90/10 etched 3D-model-accurate drawer tiles), earned luminosity, unblurred live-world
  landing screen, humanized copy, toast & cutscene sync, mobile-first safe-area layout, Tailwind v4
  + Motion invariants, and mandatory 3-viewport live browser visual verification. Use before
  designing, editing, or reviewing any LowTide HUD, landing screen, drawer, modal, toast, or icon.
---

# LowTide Game UI — Craft & Art Direction

LowTide's interface sits lightly over a quiet coastal diorama. Keep surfaces calm, icon-led, and legible at a glance on both desktop and phones.

---

## 1. Two-Tier Visual System

Icons use one of two styles depending on where they appear.

### Tier A — Floating HUD Emblems (Over the 3D World)
Used for top-right navigation (`Audio`, `Fullscreen`, `Moon`, `Journey`, `Customize`, `Settings`), bottom-right controls (`Sprint`, `Chat`, `Jump`), and the `#env-status` time and tide icons:
- **No circular pill backgrounds:** Use `.hud-float-btn` (`background: transparent`, `border: none`, 36–48px tap area) with a soft dark drop-shadow (`drop-shadow(0 2px 6px rgba(6, 14, 18, 0.52))`) so emblems stay readable over bright morning water and dark night skies alike.
- **No text on Sprint or Chat:** Rely on the floating emblem plus `aria-label` and `title`.
- **Familiar silhouettes in a tight two-tone palette:**
  - Controls & celestial time icons: warm cream-gold (`#e9c983` / `#fff3cf`) paired with Starlight blue (`#89b8ff`). Avoid dark muddy interior fills (`#2c4e56`, `#233238`) that make small icons look heavy.
  - Tide wave icon: cool coastal water tones — pale foam crest (`#d8eeff`) over Starlight ocean blue (`#89b8ff`).
  - Keep geometric shapes mathematically symmetrical (construct gears with rotated rects, build concentric circular arcs for sound waves, keep sleeves distinct on the Customize tunic).

### Tier B — Dark Drawer Item Tiles (`.lt-glyph-tile`)
Used inside dark frosted drawers (`Customize` Instruments & Props, `Moon` Lunar Actions, `Shrine` offerings):
- **Derive item SVGs from LowTide's actual 3D prefabs** (`SunStarUkulele.ts`, `CoastalOcarina.ts`, `GlassKalimba.ts`, `HollowBambooFlute.ts`, `ScryingCrystal.ts`, `PaperBoat.ts`, `ValleyDecor.ts`) rather than inventing generic shapes. Construct angled silhouettes upright on a center axis, then wrap in `rotate(...)` so proportions stay symmetrical.
- **90/10 etched coastal grammar:**
  - `90%` etched ivory linework (`#fcf8ee` primary contour at `1.45–1.55` stroke width, secondary inner etching at `0.85–1.1` and `0.35–0.58` opacity).
  - `10%` restrained color accent on one focal detail (`#e9c983`, `#89b8ff`, `#7cf7e4`, or terracotta `#d96f49` where the 3D model uses it).
- **Corner-filigree tile frame:** Dark sea-glass tile with an inset `5px` hairline frame and subtle corner dots. Place the `52×52px` SVG above the **full item name** (`10.5px`, max 2 lines). Drop prose descriptions and separate `Play`/`Place`/`Open`/`Locked` buttons — tapping the tile triggers the action directly.
- **Tile states:**
  - Active/playing (`.is-active`): warm gold border and soft inner glow.
  - Locked (`.is-locked`): `0.52` art opacity + top-right etched lock glyph; tapping whispers the unlock hint in a single muted line below the grid.
  - Quantity (Paper Boat): top-right `×N` tabular pill.
  - Secondary action (placed Scrying Glass): small top-right circular recall (`↩`) button (`stopPropagation`).

### Earned Luminosity
Accents stay **matte by default**. Reserve glow (`drop-shadow` or soft outer halo) for celestial or magical subjects (`Moon`, `Starlight`, `Sunmote`, `Scrying Glass`, `Lunar` rings) and active states (playing instrument, active Sprint, lit lanterns). Physical craft objects (Ukulele, Bamboo Flute, Paper Boat, Wanderer Tunic, Gear) stay grounded and matte when idle.

### Framed Coastal Sea-Glass Panels (`src/ui/styles/ui-themes.css`)
Drawers, modals, and cards (`.glass-drawer`, `.menu-sheet`, `.entry-card`, excluding `#pocket-console-modal`) share one icon-matched frame language:
- **Pure lighter frosted sea-glass:** `rgba(26, 48, 56, 0.46)` with `backdrop-filter: blur(24px) saturate(150%)`, `border-radius: 24px`, and a `1.5px` luminous cream-gold outer rim (`rgba(233, 201, 131, 0.46)`). Do not add muddy radial color blobs, background waves, or inner inset box frames.
- **Concentric corner accents:** Four compact `40×40` corner SVGs (`r=16.5` around center `(22.5, 22.5)` matching `24px - 1.5px`) with a faceted `#89b8ff` Starlight diamond on the vertex. Do not add top-center or bottom-center edge ornaments (top competes with the header divider crest; bottom overlaps mid-scroll rows).
- **Header crest divider:** Tapered gold-to-starlight horizon line crowned by the `112×16` curling wave-wings + Sunmote diamonds + `#89b8ff` 4-point Starlight star.
- **Controls & tabs:** Full-pill `9999px` buttons, segmented tracks, and `.seg-group` tablists (`display: flex; align-items: center; gap: 3px;` with `flex: 1 1 0%` on `.seg-opt` so tabs fill evenly). Active pills use translucent gold-to-starlight iridescent sea-glass with a `1.5px` cream-gold rim and `#fff8e7` ink — never opaque flat yellow fills, and no extra status dots on active nav items.
- **Friends Chat (`#friends-chat-popover`):** Generous `max-width: 376px` container, `min-height: 118px` / `max-height: min(34dvh, 232px)` log with distinct `.friend-chat-msg.is-self` and `.is-peer` bubbles, `min-height: 44px` composer, and `font-size: 16px` input on mobile/coarse pointers to prevent iOS Safari auto-zoom.

---

## 2. Landing Screen (`#entry-portal`)

- **Show the live 3D world unblurred:** Use a light radial vignette (`rgba(12, 22, 26, 0.24)` center to `rgba(8, 16, 20, 0.62)` edges) with no full-screen `backdrop-filter: blur(...)`.
- **Title lockup:** Place the Sunmote · Moon · Starlight celestial crest above the `LOWTIDE` serif wordmark (`Cormorant Garamond`), followed by the gold-to-starlight wave rule and `QUIET FLOODED VALLEY`.
- **No SaaS hero clutter:** Omit multi-line marketing paragraphs and feature-pill rows. Keep only the primary gold-rimmed coastal glass button (`Enter the Valley`), secondary button (`Create Account`), and quiet `Explore Solo Offline` link.
- **Landscape safety:** Under `@media (max-height: 460px)`, tighten vertical padding and wordmark size so all controls fit inside `844×390` without scrolling.

---

## 3. UI Copy & Humanizer Rules

Write UI text like a person, not a brochure:
- **Cut filler subtitles and redundant descriptions:** If a label like `Shadows` or `Music` is already clear, skip the helper sentence underneath. Keep helper text only when it tells the player something concrete (`1.00x DPR`, `Saves battery on mobile`, `Clears lanterns, wisps, and items`).
- **Avoid AI writing tells:** No "not X, but Y" contrasts, no forced three-item lists, no inflated adjectives, and no em-dash stacking.
- **Use symbols before words:** Show `[Sunmote] 3` instead of `3 Sunmotes` on compact cost pills and Shrine balances; use styled `.lt-kbd` keycaps in Controls instead of comma-separated text walls.

---

## 4. Mobile-First Layout, Safe Areas & Chrome Hiding

Design and verify for three viewports: **Desktop (`1280×720`)**, **Mobile Portrait (`390×844`)**, and **Mobile Landscape (`844×390`)**.
- **Safe-area insets:** Apply `env(safe-area-inset-*)` to `<header>`, `<nav>`, `#moment-toast`, `#action-prompt`, `#move-hint`, `#hud-bottom-right`, `#btn-mobile-jump`, and `.glass-drawer`.
- **Mobile top-bar breathing room:** Hide `#env-status` below `640px` (`hidden sm:flex`) and size mobile nav tap targets to `36px` (`w-9 h-9 gap-1.5`) so `LOWTIDE` on the left never collides with the right-hand controls on `390px` screens.
- **Zero overlapping prompts:** Suppress `#move-hint` whenever `#action-prompt` is visible, and toggle `.hud-interface-hidden` on `#action-prompt` inside `hud.setInterfaceOpen(true)` so it never peeks behind open drawers or modals.
- **Touch targets:** Keep frequent mobile controls (`Sprint`, `Chat`, `Jump`, drawer close buttons) at `44×44px` minimum (`40–42px` inside compact drawers) with at least `8px` spacing.
- **Adjustable UI Text Size (`--lt-text-scale`):** `SettingsDrawer` persists `lowtide_ui_text_size` (`compact` `0.92x`, `standard` `1.00x`, `large` `1.10x`) via `html[data-ui-text-size]`, defaulting to `standard` on PC and `large` on mobile (`max-width: 639px` or `pointer: coarse`). Scale body/control text via `calc(base * var(--lt-text-scale))` without distorting fixed HUD emblems or `100dvh` layout.

---

## 5. Toasts & Cutscene Sync

- **Compact mobile sizing:** `text-[11px] sm:text-xs leading-snug`, `px-3.5 py-1.5 sm:px-4 sm:py-2`, `rounded-2xl sm:rounded-full`, `max-w-[min(calc(100vw-2rem),320px)] sm:max-w-[460px]`, offset below the mobile top bar with `env(safe-area-inset-top)`.
- **No toasts for Moments:** Moment discovery and claiming signal quietly via the wind chime and `#hud-moments-dot` / `#menu-moments-dot`. Never fire `hud.showToast` for Moments.
- **Cutscene-synced toasts:** Pass `{ priority: 'high', durationMs: <cutsceneMs>, cinematic: true }` for Sunken Valley cutscenes (Watchtower Bell `5400ms`, Valley Relic `5800ms`) so toasts last the full cutscene and dismiss automatically when `hud.setCinematicMode(false)` runs (including early skip).

---

## 6. Motion & Stack Invariants

- **Frequency Gate:**
  - High-frequency controls (Sprint, Jump, tile taps, instrument pads): `95–110ms` press feedback (`scale(0.92–0.96)`), no bounce.
  - Occasional overlays (drawers, menus, toasts): `200–320ms` ease-out (`cubic-bezier(0.22, 1, 0.36, 1)`) or critically damped spring (`bounce: 0`).
  - Rare events (Zone Banner, Quest Popup, Shrine Awakening): `400–650ms`.
- **Centered pill press:** Preserve `translate(-50%, 0)` in `#action-prompt:active` so taps stay centered.
- **Tailwind v4 + `motion`:**
  - Never add unlayered `display: flex` on overlays in `main.css` (it overrides Tailwind v4 `.hidden`).
  - Pass explicit `[from, to]` keyframes to `animate(...)` and await `anim.then(...)` (not `anim.finished`).
  - Never animate `filter: blur(...)` with `type: 'spring'`.
  - Honor `prefers-reduced-motion: reduce` and `prefers-reduced-transparency`.
  - Fonts: `'Plus Jakarta Sans'` for UI/body, `'Cormorant Garamond'` for `.serif-title` and `.env-readout`.
  - Pair with `lowtide-ui-audio-style` for `InstrumentOverlay.ts`, `TouchJoystick.ts`, and `AudioEngine.ts`.

---

## 7. Mandatory 3-Viewport Live Visual Verification

Build checks alone do not catch icon proportion bugs or mobile overlaps. After every UI change:
1. Run `npm run build` and the production editor-exclusion grep on `dist/`.
2. Start `npm run dev` and open the app in the browser subagent at **Desktop (`1280×720`)**, **Mobile Portrait (`390×844`)**, and **Mobile Landscape (`844×390`)**.
3. Capture the changed screen(s) and inspect every screenshot with `read_file` for:
   - Corner or prompt overlaps, clipped landscape drawers, or horizontal scroll.
   - Crisp, symmetrical icon silhouettes at actual rendered size (no lopsided paths, no muddy dark blobs).
   - Palette discipline (earned luminosity, no clashing multi-color fills).
   - Readable labels, compact mobile toasts, and 0 console errors.
4. Fix any visual defect immediately and re-verify before finishing.
