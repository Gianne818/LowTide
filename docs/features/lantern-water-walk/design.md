# Lanterns and water-walk blessing

**Status:** implemented · **Updated:** 2026-12-02 · [GDD](../../GDD.md)

Lighting every stone lantern in a zone awakens the Tea Pavilion wind bell's Water-Walk blessing via a scripted 3D cinematic, while walking through a weathered black Torii gate cleanly reclaims the ability with a particle siphon sequence. Serves Pillar 2.

## Rules
1. Interacting with any `StoneLantern` toggles its lit state in `litLanternMap` (`lowtide_cozy_save_v2`) and plays a chime; unlit lanterns keep `PointLight.visible = true` with `intensity = 0` so lighting never triggers a Three.js shader recompile stall.
2. In `terraceMeadow`, when every registered lantern (`LANTERN_PLACEMENTS` + JSON placed lanterns) is lit and `!hasWaterWalk()`, ringing the Tea Pavilion wind bell plays a `4.2 s` blessing cinematic (`blessing` pose + orbiting `PerspectiveCamera`) and grants `waterWalkUnlocked = true` at `peakTime = 0.52`.
3. Passing through a `Weathered` Torii gate (`placedProps.ts`) while `waterWalkUnlocked === true` strips the ability, spawns `28` additive siphon orbs curving from the Wanderer to the Torii crossbeams (`PARTICLE_TRAVEL = 0.82 s`), triggers the gate's cyan glow and `PointLight` at `GLOW_START = 0.78 s`, and dims cleanly over `ABSORB_DURATION = 2.15 s`.
4. Passing through a weathered Torii while `!hasWaterWalk()` or passing a `Vermilion` Torii does not trigger absorption or glow.
5. In dev Scene Editor, manual Water-Walk and High/Low Tide toggles let level designers test either state immediately.

## Numbers

| Name | Value | Unit | Where |
|---|---|---|---|
| Blessing cinematic duration / peak | `4.2` / `0.52` | s / normalized | `src/zones/terraceMeadow/index.ts` |
| Siphon orb count | `28` | orbs (`InstancedMesh`) | `src/zones/placedProps.ts` |
| Orb travel / Torii glow start / total | `0.82` / `0.78` / `2.15` | s | `src/zones/placedProps.ts` |
| Lantern `PointLight` range | `7.5` | m | `src/assets/prefabs/StoneLantern.ts` |

## Open questions
- `[ASSUMPTION]` Unified lantern counter for `coral_isle_woods`, `coral_isle_inner_woods`, and `coral_isle_innermost_woods` will share `ZoneBuildContext` aggregation in M4 (see D-003).

## History
- 2026-12-02: Documented Terrace Meadow lantern gating, `CinematicDirector` blessing, and Weathered Torii absorption VFX.
