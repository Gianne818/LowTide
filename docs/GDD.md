# LowTide — Game Design Document

**Version:** 0.4 · **Updated:** 2026-12-08 · [Features](#feature-index) · [Milestones](#milestones) · [Decisions](#decisions) · [Change log](#change-log) · [Architecture](ARCHITECTURE.md)

## Summary
You play as the Wanderer exploring a flooded coastal valley where tides reshape paths between meadows, shallow reefs, pine groves, and sunken countryside ruins. Long ago, the people of the valley desired the moon; the moon fell into the earth, and its immense gravity pulled the tides permanently high across the basin, submerging the valley and everyone in it — leaving behind their lingering souls as drifting wisps. Lighting stone lanterns awakens ancient blessings to walk on water, while weathered torii gates reclaim that gift. There is no combat or fail state — you move at your own pace, collect Field Journal moments, skim pebbles, sit at quiet viewpoints, and watch the day turn to rain and starlight.

| | |
|---|---|
| Genre and camera | Cozy 2.5D isometric diorama explorer (`OrthographicCamera`), switching to `PerspectiveCamera` when seated or during cinematics |
| Audience | Casual and cozy-game players seeking wordless atmospheric exploration |
| Platforms and input | Desktop web (click/tap, WASD/Arrows, Space/E, right-drag orbit, wheel zoom) and Mobile web / iOS PWA (lower-left floating touch stick, tap, pinch zoom) |
| Session | Open-ended sandbox exploration; 16-minute full day-night cycle |
| Engine | Three.js `^0.169.0` + TypeScript `^5.6.0` + Vite `^6.0.0` + Tailwind CSS `^4.0.0` |
| Scope | Active prototype expanding from 2 scripted starter zones into editor-authored Coral Isle multi-zone progression |
| References | *A Short Hike* / *Journey* / *Monument Valley* (quiet wordless traversal, light-guided landmarks, tranquil water shader) |

## Pillars
1. **Quiet Presence Over Friction.** No combat, timers, or death states; movement, seating, pebble skipping, and ambient audio reward lingering rather than rushing.
2. **Tide and Light Shape the Path.** Raising or lowering the tide (`0.36 m` vs `0.0 m`) exposes stepping stones and shallows, while lit lanterns unlock temporary mastery over water.
3. **Comfort on Every Screen.** Desktop dioramas stay steady while mobile runs with an auto-hiding HUD, floating thumbstick zone, and tunable quality/FPS caps.

## Core loop
```
Explore zone shoreline & paths → Interact (lanterns, bells, wildlife, benches) → Unlock Moments & Water-Walk → Cross open shallows to Coral Isle → Surrender gift at Torii / unlock deeper zones
```
- **Seconds:** Wander on terrain/piers/stepping stones ([World traversal](features/world-traversal/design.md)), spawn water ripples, skip stones, rest at benches or pavilion mats.
- **Minutes:** Light roadside stone lanterns ([Lanterns and water-walk](features/lantern-water-walk/design.md)), ring the Tea Pavilion bell to swap tides or claim Water-Walk, dodge tide changes across reefs, adapt to shifting light and showers ([Day-night cycle and weather](features/day-night-weather/design.md)).
- **Session and between sessions:** Record Field Journal moments, customize Wanderer cloak/hair/hat and soundscape mix, and preserve progress in `localStorage`.

## Feature index

| Feature | Status | Scope | Summary | Docs |
|---|---|---|---|---|
| World traversal & zones | implemented | MVP | Multi-zone exploration across Terrace Meadow, Open Shallows, and Coral Isle with piers, stepping stones, and jump-pad jellyfish | [design](features/world-traversal/design.md) |
| Lanterns & water-walk blessing | implemented | MVP | Zone lantern counter unlocks pavilion bell Water-Walk blessing cinematic; weathered torii gate absorbs it with orb siphon VFX | [design](features/lantern-water-walk/design.md) |
| Day-night cycle & weather | implemented | MVP | 16-minute diurnal cycle (4 min per phase) plus independent random rain showers, mist, particles, and Web Audio ambience | [design](features/day-night-weather/design.md) |
| Tide switching & coastal interactions | implemented | MVP | Pavilion bell shifts high (`0.36 m`) / low (`0.0 m`) tide; crane, koi feeding, boulder perches, minnow currents, and skipping stones | — |
| Wanderer keepsakes & Field Journal | implemented | MVP | 4 cloak dyes, 4 hair styles, woven kasa hat toggle, 4 Terrace Meadow collectible moments, and soundscape mixer presets | — |
| Mobile UX, PWA & loading screen | implemented | MVP | Frame-0 `#loading-screen`, auto-hiding HUD (4 s timeout, tap to reveal), fading lower-left touch zone, standalone PWA manifest | — |
| Graphics presets & GPU optimization | implemented | MVP | Settings Quality (`Low`/`Medium`/`High`) and FPS Cap (`30`/`45`/`60`), batched foliage, noise-tex water shader, mobile blur off | — |
| Sunmotes, Night Starlight & Shrine Offering | implemented | MVP | Warm-yellow glowing Sunmotes (dry weather) + Night Starlight spawned strictly from brushed zones & full-cycle `resourceSpot`s, yellow/cyan SVG HUD, Forest Shrine prayer pose + camera shift & 2-tab (`Appearance`, `Instruments`) UI (`D-008`) | — |
| Online multiplayer & player friendships | idea | M5 | Real-player multiplayer presence and direct player friendship levels / shared emotes with other Wanderers (`D-008`) | — |
| Scene Editor tooling (dev-only) | implemented | tooling | Dynamic-imported editor for terrain sculpting, painting, grass masks, prop placement, water-walk/tide toggles, and JSON export | — |
| Coral Isle inner woods population | in progress | M4 | `coral_isle_inner_woods` and `coral_isle_innermost_woods` have sculpted terrain & transitions but `0` placed props and `0` moments | — |
| Unified multi-zone lantern tracking | idea | M4 | Shared lantern total across Coral Isle Woods / Woods 2 / Woods 3 (explicitly deferred while single-zone tracking stabilized) | — |
| Remaining builtin zones (`sunkenMarket`, `rainwoodGrove`, `glassFlats`, `sanctuary`) | cut | later | Original `BuiltinZoneId` stubs superseded by custom JSON Coral Isle zones via Scene Editor (D-002) | — |
| Glass Flats & Moon Level 3 (Stage 2) | implemented | later | 8-zone Stage 2 expansion (`coral_isle_threshold` Torii funnel beach -> `glass_flats_shallows` sea crossing -> `glass_flats_beach` -> `5` hub-and-spoke `saltflats` zones framed for fixed camera at `0.9x`–`1.0x`), organic coastlines, Mirage Bridges, Tidepool Mirror resets, `12` Mirror Lanterns, `12` Wisps + `1` Lunar Shard, ScryingCrystal screen sharing, Glass Kalimba, and Moon Lv3 (`Lunar Glide`, `Tidewalk Mastery`, `Nocturnal Resonance`) | [design](features/glass-flats/design.md) |
| The Sunken Valley & Moon Level 4 (Stage 3 / Area 4) | implemented | later | 10-zone flooded rural countryside valley south of `openShallows` (`southern_current` -> `valley_bell_islet` -> 5 descending levels across 8 valley zones), naturally terrain-gated for Lunar Glide, featuring **Watchtower Bells** (3-state room-synced Deep Tide Shift), **Springy Bamboo Arches**, 5 everyday artifacts with spectral memory apparitions (Artifact 5 unlocks a Pocket Console slot in Customizations), a Level 3 Teleportation Pavilion, a Level 5 **Valley Shrine** (using soul-wisps), and **Moon Lv4** (Deep Tide Shift anywhere + 10s CD, 1m Tidewalker CD, 1:30m Lunar Glide CD / 1m duration) | [design](features/sunken-valley/design.md) |

## Milestones
*Where we are right now: **M1–M3 are implemented**; the codebase pivoted from TypeScript-only zones to Scene Editor JSON zones (Coral Isle), so **M4** is active now.*

1. **M1, starter coastal loop:** `terraceMeadow` and `openShallows` zones, Wanderer movement, TideSystem, skipping stones, Field Journal, Web Audio · **done.**
2. **M2, progression, cinematics & editor pipeline:** `CinematicDirector`, Terrace Meadow lantern tracking -> Water-Walk blessing, weathered Torii siphon removal, `SceneEditor` with custom JSON zones (`coral_isle_beach`, `coral_isle_woods`) · **done.**
3. **M3, mobile polish, perf & living sky:** loading screen, auto-hiding mobile HUD & fading lower-left touch stick, Graphics Quality + FPS presets, water shader/foliage batching optimizations, 4-minute/phase Day-Night cycle + random rain · **done.**
4. **M4, Coral Isle content, Shrine offerings & unified progression (current):** Populate `coral_isle_inner_woods` and `coral_isle_innermost_woods` props/landmarks, add Phase 2 Shrine cosmetics & instruments, and implement unified multi-zone lantern tracking · **in progress (Phase 1 Resources + Shrine modal landed; terrain shells ready).**
5. **M5, online friendships, cleanup & release:** Add multiplayer presence and Shrine-unlocked **online player friendship levels**, remove legacy `src/core/` starter modules (`Engine`, `GameStore`, `EventBus`), run real-device iOS/Android Safari playtests, finalize PWA icons, ship static build · **planned.**

## Decisions

| ID | Date | Decision | Alternatives considered | Why | Affects |
|---|---|---|---|---|---|
| D-001 | 2026-12-01 | Orchestrate live runtime directly in `src/main.ts` rather than unused `src/core/Engine.ts` + `GameStore` | Migrate everything onto `EventBus` / `GameStore` | Direct wiring eliminated indirection during rapid prototyping; legacy `src/core/` files remain unused | [Architecture](ARCHITECTURE.md) |
| D-002 | 2026-12-01 | Author new zones as JSON files in `src/zones/custom/` via dev `SceneEditor` instead of hardcoding `sunkenMarket` / `rainwoodGrove` / `glassFlats` / `sanctuary` | Hand-code each zone in TypeScript | Faster visual layout iteration and live terrain/prop painting | [world-traversal](features/world-traversal/design.md) |
| D-003 | 2026-12-02 | Track lanterns per-zone first (`terraceMeadow`), defer unified multi-zone tracking until Coral Isle Woods 2 & 3 are populated | Build unified lantern registry up front | Keeps scope lean until inner woods zones have placed lanterns | [lantern-water-walk](features/lantern-water-walk/design.md) |
| D-004 | 2026-12-02 | Weathered Torii gate stays unlit until player walks through with Water-Walk, glowing as siphon orbs reach it | Constant gate glow | Stronger cause-and-effect readability for surrendering the power | [lantern-water-walk](features/lantern-water-walk/design.md) |
| D-005 | 2026-12-02 | Provide Quality (`Low`/`Medium`/`High`) + FPS Cap (`30`/`45`/`60`) defaulting to `Medium` + `60` on mobile, paired with Standard PBR kept intact | Hard 30 FPS mobile lock or global Lambert downgrade | Avoids jerky 30 FPS default while letting hot phones step down; preserves material look | [Architecture](ARCHITECTURE.md) |
| D-006 | 2026-12-02 | Run a continuous 4-min/phase diurnal cycle (`morning` -> `golden` -> `dusk` -> `night`) with independent random rain instead of treating `drizzle` as a time phase | Keep `drizzle` as 5th discrete time mode in manual cycle | Lets rain happen naturally at any hour including night without halting time flow | [day-night-weather](features/day-night-weather/design.md) |
| D-007 | 2026-12-02 | Mobile joystick ring fades out after 4 s with top HUD while lower-left region keeps floating drag origin; re-shows on viewport tap | Persistent visible thumbstick circle | Reduces screen clutter on small mobile viewports without losing blind touch control | [Architecture](ARCHITECTURE.md) |
| D-008 | 2026-12-02 | Use Sunmotes (day/dusk wisps, no rain spawns) + Night Starlight as 2-tier currencies spent at Forest Shrines for cosmetics, instruments & **online player friendships**, keeping starter Keepsakes free | Lock current 4 cloaks/hairstyles behind paywall or make friendships NPC-only | Preserves existing cosmetics while anchoring Shrines as the hub for outfits, instruments, and real-player multiplayer bonds | [Architecture](ARCHITECTURE.md) |
| D-009 | 2026-12-08 | Model Area 4's drastic tide shift as a room-shared temporary 3rd live tide state (`'high'` / `'low'` / `'deep'`) synced via `world_tide` to friends, while saving unlocked Watchtower Bells per-player and gating entry via Lunar Glide terrain gaps rather than invisible walls | Per-zone permanent water overrides or hard quest walls at `openShallows` | Avoids multiplayer tide desyncs between friends at different progression steps and lets earlier players discover the southern current organically before mastering Lunar Glide | [sunken-valley](features/sunken-valley/design.md) |

## Open questions
- **Assumptions to confirm:**
  - `[ASSUMPTION]` Keep the 4-zone Coral Isle naming (`coral_isle_beach`, `coral_isle_woods`, `coral_isle_inner_woods`, `coral_isle_innermost_woods`) as the canonical M4 progression arc rather than reviving `sunkenMarket` / `rainwoodGrove` / `glassFlats` / `sanctuary`.
  - `[ASSUMPTION]` Unified lantern tracking should group `coral_isle_woods`, `coral_isle_inner_woods`, and `coral_isle_innermost_woods` into one shared progression count (what reward unlocks when all Coral Isle woods lanterns are lit: new shrine blessing, tide gate, or sanctuary portal?).
  - `[ASSUMPTION]` Day-night phase (`cycleElapsed`) resets to `Morning` on page reload rather than persisting in `localStorage`.
- **Risks:**
  - Physical iPhone/Android thermal profiling and Safari WebGL shadow verification have not been run on-device after recent changes.
  - Leaving unused legacy `src/core/` modules in `src/` increases onboarding confusion until cleaned up in M5.

## Change log
**0.1 (2026-12-02):** Initial post-pivot GDD and architecture baseline created from the live codebase; logged D-001 through D-007 and mapped M1–M5 status.
**0.2 (2026-12-02):** Phase 1 ResourceSystem (`Sunmotes` + Night `Starlight`), Resource HUD, and Forest Shrine Offering modal landed; D-008 logged & updated for online player friendships.
**0.3 (2026-12-08):** Added canonical flood origin lore (the fallen moon's gravity submerging the valley; wisps as lingering souls), logged D-009, and added Area 4 (**The Sunken Valley & Moon Level 4**) design specification.
**0.4 (2026-12-08):** Implemented **The Sunken Valley & Moon Level 4** across 10 custom zones, 3-state `TideSystem` + `world_tide` sync, procedural prefabs + spectral memory apparitions, and Pocket Console UI.
