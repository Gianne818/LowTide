# World traversal and zones

**Status:** implemented · **Updated:** 2026-12-02 · [GDD](../../GDD.md)

The Wanderer explores interconnected coastal zones on foot, across piers, stepping stones, climbable boulders, and jellyfish jump-pads, with camera bounds and zoom adapting automatically to zone size and viewport aspect ratio. Serves Pillars 1 and 2.

## Rules
1. Player moves continuously toward clicked/tapped terrain, via WASD/Arrows, or via the lower-left floating touch joystick (`#mobile-stick`).
2. `TideSystem` interpolates sea height smoothly (`dt * 1.25`) between `LOW_TIDE_Y` (`0.0`) and `HIGH_TIDE_Y` (`0.36`). Stepping stones stay above water up to `STEPPING_STONE_MAX_TIDE_Y` (`0.16`).
3. Entering terrain transition cells or pier boundary triggers calls `requestZoneTransition`, fading through `#zone-fade` to load the target zone and preserve or override spawn coordinates.
4. `Open Shallows` minnow currents gently push the Wanderer along spline water currents; glowing Bell Jellyfish launch parabolic jump arcs onto elevated sea boulders.
5. `followCamera` defaults on only in portrait viewports (`aspect < 0.85`); landscape and desktop default to a steady fixed diorama camera until toggled in Settings.

## Numbers

| Name | Value | Unit | Where |
|---|---|---|---|
| Walk speed (`Wanderer.speed`) | `3.15` | m/s | `src/entities/Wanderer.ts` |
| High / Low tide height | `0.36` / `0.0` | m | `src/environment/TideSystem.ts` |
| Stepping stone max dry tide | `0.16` | m | `src/environment/TideSystem.ts` |
| Max camera zoom | `2.2` | x | `src/main.ts` |
| Dynamic min zoom floor | `0.85`–`1.8` | x | `computeMinZoom()` in `src/main.ts` |
| Standard zone world span | `44` | m | `WORLD_SIZE` |

## Edge cases
- Water depth below threshold blocks walking unless `waterWalkUnlocked` is active or stepping stone / pier / boulder surface supports the Wanderer.
- Sitting on benches or pavilion mats blends from `OrthographicCamera` to `PerspectiveCamera` (`48°` FOV) and unlocks single-finger / drag camera orbit; any movement stands up first.

## History
- 2026-12-02: Documented from live traversal, tide, custom zone, and viewport zoom code.
