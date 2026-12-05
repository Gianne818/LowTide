---
name: lowtide-asset-ideation
description: >-
  How to ideate and craft cohesive procedural Three.js props, biome flora, horizon silhouettes,
  climbable structures, placeable player props, and drop-in wanderer hairstyles in LowTide. Pair with
  lowtide-threejs-perf, lowtide-world-prefabs, and docs/3D_MODELING_STYLE_GUIDE.md.
---

# LowTide Asset Ideation & Craft

All 3D content in LowTide is procedurally authored in Three.js (`^0.169.0`, zero external `.glb`/texture files) and rendered primarily from an orthographic miniature-diorama camera. New assets succeed when they grow naturally out of a biome's geology/culture and stay disciplined on mobile GPUs.

## 1. Biome Asset Triad (Ideation Framework)

When introducing a new region (like Stage 2's desert-to-salt-flats shift), design four coordinated layers before opening the Scene Editor:

1. **Biome Flora & Ground Scatter:** Shapes that signal climate at thumbnail scale.
   - Example: Desert coast (`DesertFlora.ts`: `Saguaro`, `PricklyPear`, `Agave`, `DryScrub`) bridges warm coastal pines into crystal `SaltFlora.ts`.
2. **Cultural & Geological Props / Verticality:** Storytelling props + optional traversal geometry.
   - Storytelling decor (`DesertDecor.ts`: `StoneCairn`, `SandstoneArch`, `SunDialPillar`, `ClayVessels`).
   - Climbable platforms (`DesertPlatform.ts`: `CliffLedge`, `StepTerrace`, `TimberDeck`, `CornerBalcony`, `CantileverSpan`) exposing `getClimbSurfaceHeight(worldX, worldZ)` + crisp strata gradient colors.
3. **Regional Interactive Landmarks & Player Props:**
   - Distinct shrines (`SaltShrine` vs `ForestShrine`), regional instruments (`GlassKalimba`, `CoastalOcarina`, `SunStarUkulele`), and **placeable social props** (`ScryingCrystal` placed in front of the player via `Customize -> Props` and synced over `IslandRoom`).
4. **Matching Distant Horizon Islands:**
   - Dedicated low-cost horizon silhouettes (`PlaceholderDesertIsland.ts`, `PlaceholderSaltFlatIsland.ts`, `PlaceholderFlatIsland.ts`, `PlaceholderMountainIsland.ts`) matching the exact hex palette of `terrainPainter.ts`.

## 2. Procedural Modeling Discipline

- **Scale & Grounding:** Wanderer is `~1.35 m` (`1 unit = 1 m`). Small scatter: `0.15–0.4 m`; interactive shrines/props: `1.2–2.2 m`; trees/arches: `2.8–6.0 m`. Origin at `(0, 0, 0)` ground contact with `-0.03` to `-0.05 m` burial so slopes never show floating bases. Forward faces **`+Z`**.
- **Chunky Diorama Silhouettes:** Crisp stepped bases, beveled plinths, 6–8 sided stone/crystal shafts, layered timber planks, and strong rim hierarchy read far better at `~18°` orthographic pitch than tiny geometric micro-detail.
- **Vertex Color Gradients (`vertexColors: true`):** Always convert indexed geometry (`raw.index ? raw.toNonIndexed() : raw.clone()`) and paint vertical or strata gradients (`paintVerticalGradient` / `paintStrataGradient`) rather than flat monochrome meshes.
- **Fog Clearing Integration:** Call `applyFogLightClearing(mat, strength)` on glowing/foreground materials so props integrate cleanly with mist clearing.
- **Three.js `r169` Geometry Rules:**
  - Never pass `radiusTop = 0` to `ConeGeometry`; use a tiny non-zero `radiusTop` (`0.02–0.03`) or `CylinderGeometry(0.025, rBottom, h, segs)`.
  - Collapse static parts sharing a material via `mergeGeometryParts()` (`src/assets/prefabs/mergeParts.ts`) so each prop stays around `1–3` draw calls.

## 3. Runtime-Placed & Interactive Prop Rules

- **Conditional Point Lights (`useOwnLight`):** Never mount a new `PointLight` mid-gameplay (adding/removing scene `PointLight`s mutates `NUM_POINT_LIGHTS` and stalls mobile WebGL with a full shader recompile). Support `{ useOwnLight?: boolean }` — keep `useOwnLight: false` for batched zones and runtime player-placed props (like placed `ScryingCrystal`), relying instead on emissive materials, `InstancedMesh` motes, and `auraMat`.
- **Walkable Surfaces:** Prefabs supporting climbing/standing (`DesertPlatform`, `Boulder`, `WoodenPier`, `MirageBridge`) must implement `getClimbSurfaceHeight(x, z)` cleanly in local/rotated space via `placedProps.ts`.
- **Full `dispose()`:** Dispose every owned `BufferGeometry`, `Material`, and `DataTexture` created inside the prefab.

## 4. Drop-In Hairstyles (`src/entities/wanderer/hair/`)

1. Export `hairStyle: HairStyleDefinition` from `<name>Hair.ts` (auto-registered by `HairStyle.ts` — keep `import.meta.glob('./*.ts')` non-negated).
2. Account for `WandererRig` rotating the head mesh `-Math.PI / 2` around `Y` after `(1.05, 0.95, 0.97)` scaling (`X` and `Z` swap!).
3. Paint linear grayscale vertex `color` attributes so `hairMat` tints evenly, reuse `createAhogeGeometry` / `addAhogeStrands`, and add unlockable styles to `SHRINE_CATALOG` (`src/assets/palettes/cosmetics.ts`) with explicit shrine kind (`'forest'` or `'salt'`).
