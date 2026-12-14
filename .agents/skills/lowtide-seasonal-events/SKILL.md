---
name: lowtide-seasonal-events
description: LowTide's reusable seasonal & celebration architecture — data-driven overlay presets (Winter Snow, Spring Sakura, Autumn Leaves, Lantern Festival), shadow-receiving seasonal shaders, direct prefab foliage hooks, automatic painted-path clear maps, whole-night sky spectacles, and seasonal rare moments. Use whenever adding, tuning, or extending any season, holiday, or living-world celebration across LowTide zones.
---

# LowTide Seasonal & Celebration Events System

Architecture and visual craft manual for LowTide's living-world seasons and celebrations (`src/systems/SeasonalZoneOverlay.ts`, `src/data/seasonalOverlayPresets.ts`, `src/systems/RareMomentSystem.ts`).

---

## 1. System Architecture (Data-Driven, Zero Per-Zone Hardcoding)

| Layer | File | Role |
|---|---|---|
| **Theme Presets** | `src/data/seasonalOverlayPresets.ts` | Defines `SeasonalOverlayThemeId` (`'winterSnow' \| 'springSakura' \| 'autumnLeaves' \| 'lunarLanterns'`), ground/surface palettes, deposit toggles, particle specs, fairy lights, and per-zone overrides (`snowLineY`, `coverageBias`, `hasShoreAccent`, `skipGroundDeposit`, `nightSkySpectacle`). |
| **Overlay Engine** | `src/systems/SeasonalZoneOverlay.ts` | Shadow-receiving `MeshStandardMaterial` + `onBeforeCompile` engine that dresses any zone for any `SeasonalOverlayThemeId`, batches static overlays into ~8–10 mobile draw calls, bakes automatic painted-path + lantern clear maps, and hosts persistent night-long sky spectacles (e.g., whole-night Aurora Borealis). |
| **Winter Facade** | `src/systems/WinterZoneOverlay.ts` | Thin wrapper initializing `SeasonalZoneOverlay(scene, 'winterSnow')`. |
| **Direct Foliage Hooks** | `GrassField.ts`, `StorybookOak.ts`, `LayeredCedar.ts`, `JapaneseMaple.ts`, `ValleyFlora.ts` | Zero-extra-draw-call `onBeforeCompile` seasonal tints synced with each prefab's wind sway (eliminates facet wireframe cracks and z-fighting). |
| **Rare Moments & Cutscenes** | `src/data/christmasMoments.ts`, `src/systems/RareMomentSystem.ts`, `src/assets/prefabs/ChristmasSpectacles.ts`, `src/assets/prefabs/CosmeticSkyDrop.ts` | Diurnal-synced rare moments (`PHASE_DURATION_SECONDS = 180`), multi-shot cutscenes, cosmetic sky drops, and seasonal date windows (e.g., `isChristmasSeasonActive()` Dec 1 – Jan 5). |

---

## 2. Core Lighting, Shadow & Mobile Performance Rules

1. **Always use lit, shadow-receiving `MeshStandardMaterial` + `onBeforeCompile`** (never unlit `ShaderMaterial` for ground/surface deposits):
   - Surfaces automatically receive real Three.js cast shadows (trees, pavilions, lanterns, Wanderer), real diurnal `DirectionalLight` + `HemisphereLight` temperature (warm sunlit ivory in Morning, peach-gold in Golden Hour, twilight rose in Dusk, moonlit blue-white at Night), real warm lantern `PointLight`s, and `FogExp2`.
   - At Night, gently lift `emissive` (`0.03 + nightFactor * 0.28`, tinted by `hemiSky`) so snow/petals remain softly legible under starlight without washing out cast shadows.
2. **Add 3D Normal-Perturbed Micro-Relief (`#include <normal_fragment_maps>`)**:
   - Perturb terrain deposit normals via finite-difference gradients of a rolling wind-drift heightfield (`ltDriftHeight`) so sunlit crests and shadowed hollows sculpt the ground with zero extra geometry.
3. **Aggressive Mobile Draw-Call Batching**:
   - Merge all static seasonal caps (benches, lantern hats, torii bars) into **1** mesh, all 21 wooden pier planks into **1** mesh (bake **signed** `localZ / halfWidth` in `uv.y` and take `abs(vPlankUv.y)` in the fragment shader — never bake `abs()` at vertices!), all smooth boulders into **1**, stepping stones into **1** (`renderOrder = 0` so visible through shallow High Tide water), and gable/farmhouse roofs into **1** each.
   - Respect `setLowQuality(boolean)` (wired into `applyGraphicsQuality` in `src/main.ts`): halve ambient particles (`24` vs `56`), halve icicles (`28` vs `64`), and zero the extra `warmLight` `PointLight`.
   - **Zone-reload safety**: Guard `syncForZone()` by `ZoneInstance` object identity (`this.activeZoneRef === zone`), never by `zone.id` alone — toggling Graphics Quality reloads the same `zone.id` and disposes old geometries!

---

## 3. Surface & Prefab Craft Rules (Lessons Learned)

### Ground, Paths & Waterlines
- **Universal Automatic Path Clearing (`createZoneClearMapTexture`)**: Samples `getSandPathFactor` on `terraceMeadow` and bilinearly samples `zone.terrain.surfacePaint > 0` on **every custom zone** + `zone.lanternPoints`, then runs a 2D circular morphological erosion (`erodeR = 2` on Terrace Meadow, `1` on custom zones) so snowbanks frame cozy narrow footpaths without per-zone hardcoding.
- **Crisp Powdery Edges + Smooth Interiors**: Keep fine multi-scale breakup noise (`n3`, `n4`, `grain`) strictly on snow-to-sand edges and rim speckles (`smoothstep(0.36, 0.48, snowField)`), while shading the interior with smooth low-frequency drift undulation.
- **Elevation-Relative Shore Accent**: Always compute `shoreBand` relative to `uSnowLineY` (`uSnowLineY - 0.18` to `uSnowLineY + 0.22`) so translucent shore-ice / floating petals work at **both** sea level (`0.0 m`) and Sunken Valley Deep Tide (`-2.6 m`).
- **Skip Ground Deposits** on pure water & reflective mirror salt flats (`openShallows`, `glass_flats_basin`).

### Architecture & Props
- **Octagonal Pavilions (`TeaPavilion.ts`)**: Keep the rich dark teal center cone clear; drape seasonal deposits around the **outer octagonal eaves** directly on `roofMesh.geometry` (`FrontSide` only) with subtle vertex rim lift along `+normal` (never mount a separate misaligned outer ring!), plus hanging icicles (`CylinderGeometry(0.026, 0.005, ...)`) and a subtle outer `upperPlinth` rim.
- **Small Shrines vs. Large Buildings**: Tag small shrines (`ForestShrine`, `SaltShrine`, `ValleyShrine`) with `winterRoof = 'gable'` (cohesive full roof coat) and large buildings (`SunkenFarmhouse`) with `winterRoof = 'farmhouse'` (drifted ~60% patchy coat + frost speckles so dark roof tiles show through).
- **Wooden Bridges & Benches**: Tag both pier planks AND `approachStep` with `winterPierPlank`. Never place a plain rectangular slab on benches — use asymmetric sculpted corner/back-lip drifts (`createBenchSnowGeometry()`) leaving the center cedar seat exposed.
- **Flat-Shaded Boulders**: Never extrude along split face normals (creates wireframe facet cracks). Bake smooth radial extrusion & radial normals (`bakeSmoothBoulderOverlayGeo`).

### Trees & Grass (Direct `onBeforeCompile` Hooks — Zero Cracks, Zero Extra Draw Calls)
- **Grass (`GrassField.ts` → `setGrassSeasonalTint`)**: Shorten & sink blades into snowdrifts (~45% buried in deep drifts) and coat the **wide visible lower/middle body** of blades (not just the 1-pixel tip!).
- **Layered Pines/Cedars (`LayeredCedar.ts` → `setCedarSeasonalTint`)**: Cones have constant `normal.y`, so normal thresholding fails. Encode per-tier vertical progress (`hFrac`) + scalloped lobe wave (`lobeWave`) in `uv` during geometry build so the **upper ~65% of every tier** wears crisp snow while the **lower ~35% scalloped bough skirt** stays deep pine green.
- **Storybook Oaks (`StorybookOak.ts` → `setOakSeasonalTint`)**: Never float cap discs above oaks. Frost upper sunlit `leafMat` cards AND matching `coreMat` upper canopy directly via canopy luminance so the inner sphere never peeks through as a bright green ball.
- **Faceted Maples & Sakura (`JapaneseMaple.ts`, `ValleyFlora.ts`)**: Never extrude duplicate shells on non-indexed faceted foliage (causes wireframe cracks). Coat upward-facing top faces (`vWorldNormal.y > 0.50`) directly in `onBeforeCompile`.
- **Weeping Willows & Coastal Pines**: Softly feathered upward-facing caps (`minNormalY: 0.42..0.82`) so green strands peek gently through the lower shoulders.

### Night-Long Sky Spectacles
- Zones can declare `nightSkySpectacle: { kind, x, z }` in `seasonalOverlayPresets.ts` (e.g., `glass_flats_basin` mounts a persistent `'winterStarAurora'` `ChristmasSpectacle` driven by `timeCfg.stars` so the Aurora Borealis + mirror water reflection last the **entire Night** and duck automatically during cutscene replays).

---

## 4. Prefab `userData` Tagging Contract
| `userData` key | Value | Target |
|---|---|---|
| `winterRoof` | `'pavilion' \| 'gable' \| 'farmhouse'` | `TeaPavilion`, Shrines, `SunkenFarmhouse` |
| `winterPlinth` | `true` | `TeaPavilion` `upperPlinth` |
| `winterPierPlank` | `{ halfWidth: number }` | `WoodenPier` planks & `approachStep` |
| `winterBenchSeat` | `{ width, length }` | `WoodenPier` bench & outdoor placed `bench` props |
| `winterRock` | `'boulder' \| 'steppingStone'` | `Boulders`, `SteppingStone` |
| `winterLanternCap` | `{ y, r, h, sides, rotY? }` | `StoneLantern`, `MirrorLantern`, `ValleyLantern` |
| `winterToriiCap` | `true` | Torii gate top `cap` |
| `winterFoliage` | `true` | Weeping Willows, Coastal Pines |

*(Note: `GrassField`, `StorybookOak`, `LayeredCedar`, `JapaneseMaple`, and `ValleyFlora` use direct exported `set*SeasonalTint(amount, hex)` hooks instead of `userData` clones.)*

---

## 5. Recipe: Adding a New Season or Celebration
1. **Add or tune a preset** in `src/data/seasonalOverlayPresets.ts` (palette, surface toggles, particle speed/color, fairy lights, per-zone overrides, optional `nightSkySpectacle`).
2. **Add seasonal date gate & moments** (e.g., `src/data/springMoments.ts`, mirroring `christmasMoments.ts` with `PHASE_DURATION_SECONDS = 180` offsets and bespoke 4-shot cutscenes in `RareMomentSystem.ts`).
3. **Switch the active theme** in `src/main.ts` by calling `winterZoneOverlay.syncForZone(zone, active, activeSeasonThemeId)` (triggered in `onCinematicEnd` so the world transforms right after the player witnesses the moment).
4. **Verify**: Run `npm run build` and the production editor-exclusion check, and test toggling Low ↔ High graphics quality in-game to confirm clean zone-reload rebinding.
