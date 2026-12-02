# Day-night cycle and weather

**Status:** implemented · **Updated:** 2026-12-02 · [GDD](../../GDD.md)

The valley drifts smoothly through a 16-minute diurnal cycle while independent random rain showers roll through sky, water, particles, and audio at any hour. Serves Pillars 1 and 3.

## Rules
1. Time advances continuously through `DIURNAL_PHASES` (`morning` -> `golden` -> `dusk` -> `night`). Each phase spans `240 s` (4 minutes).
2. During the first `55%` (`132 s`) of a phase, lighting holds its core mood; over the last `45%` (`108 s`), smoothstep interpolation blends sky, fog, ocean palette, sun color/position/intensity, hemisphere fill, `lanternBoost`, fireflies, pollen, and star factor into the next phase.
3. Clicking `#btn-time` in the HUD skips `cycleElapsed` to the start of the next diurnal phase and lerps visuals smoothly (`dt * 2.4`).
4. Independently of time-of-day, `AtmosphereSystem` checks for rain after an initial `50–100 s` clear delay: clear periods re-roll every `35–70 s` with a `28%` chance of rain; showers last `45–90 s` followed by a `65–140 s` dry cooldown.
5. `rainFactor` (`0..1`) dims sunlight, deepens mist, cools sky/water hues (using a dark storm palette at night), activates `WeatherParticles` rain streaks + surface splash ripples, reduces pollen/fireflies, fades rain audio in `AudioEngine`, and displays `Rain` in the HUD.

## Numbers

| Name | Value | Unit | Where |
|---|---|---|---|
| Phase duration (`PHASE_DURATION_SECONDS`) | `240` (`16` min cycle) | s | `src/assets/palettes/timePalettes.ts` |
| Phase transition window | final `45%` (`108`) | s | `getDiurnalCyclePosition()` |
| Rain roll probability | `28` | % per `35–70 s` dry window | `src/environment/AtmosphereSystem.ts` |
| Rain shower duration / dry cooldown | `45–90` / `65–140` | s | `src/environment/AtmosphereSystem.ts` |
| Rain line count | `240` | streaks | `src/environment/WeatherParticles.ts` |

## History
- 2026-12-02: Implemented 4-min/phase cycle and independent random rain; split `drizzle` out of manual diurnal phase rotation (D-006).
