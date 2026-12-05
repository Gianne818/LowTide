---
name: lowtide-world-prefabs
description: >-
  Procedures for adding LowTide 3D prefabs, islands, hairstyles, zone props, interactables, resources, and quests.
  Use when creating or modifying prefabs, hairstyles, placedProps.ts, custom zone JSONs, QuestSystem, or MoonGuideWisp.
---

# LowTide World, Prefabs, Hair & Quests

## Adding a Placed Prop or Island (`src/zones/placedProps.ts`)
Read `lowtide-biome-map-design` and `lowtide-asset-ideation` alongside this skill when designing new biome content.
1. Build the procedural asset in `src/assets/prefabs/<Name>.ts` with `mergeGeometryParts()`, vertex color gradients, `{ useOwnLight?: boolean }` where applicable, and a clean `dispose()` covering all geometries/materials.
2. Add the key to `PrefabKind` and `PREFAB_CATALOG` (with optional `variants`) in `src/zones/placedProps.ts`; `SceneEditor` reads `PREFAB_CATALOG` automatically.
3. Wire its `case` inside `createPlacedProp`:
   - Set `isRaycastable = true` and `colliders` / `getClimbSurfaceHeight` for walkable boulders, piers, `DesertPlatform` structures, and placeholder islands (`PlaceholderFlatIsland.ts`, `PlaceholderMountainIsland.ts`, `PlaceholderDesertIsland.ts`, `PlaceholderSaltFlatIsland.ts`).
   - Add `Interactable` with optional `cooldown` (seconds) and `isAvailable()` so collected or cooling-down items hide prompts cleanly (`InteractableManager.ts`).
   - Mark editor-only helpers (`resourceSpot`, `wispSpot`) with `g.userData.editorOnlyVisual = true`.
   - Hide collected instrument props outside editor mode via `ctx.hasInstrument?.(id) && !ctx.isEditorActive?.()`.
   - For animated VFX or prop-local lights (`torii` `absorbLight`, `siphonOrbs`, `departRing`), pre-allocate all geometries/typed arrays at build time and keep lights and VFX meshes `visible = true` from mount (dormant via `intensity = 0`, `opacity = 0`, or zero-scale matrices); never toggle `.visible` or set `material.needsUpdate = true` inside `update()`/`action()` (see `lowtide-threejs-perf`).
4. Wire `applyFogClearingToObject` if the prop should soften fog around lit lanterns/collectibles.

## Zone Grids & Core World Rules
- Terrain grids use `TERRAIN_GRID_N = 65` (`terrainDelta`, `surfacePaint`, `grassMask`, `fogMask`, `transitions`, `blockedCells`, `resourceCells`).
- **Strict resource spawning**: Sunmotes (dry weather only) and Night Starlight spawn exclusively from painted `resourceCells` and permanent `resourceSpot` props (respawning once per full day-night cycle).
- **Coral Isle lanterns**: Total across `coral_isle_woods`, `coral_isle_inner_woods`, and `coral_isle_innermost_woods` is `12` (`4` per zone), grouped into a max `4`-dot HUD indicator (`3` lanterns per dot).
- **Weathered (Dark) Torii & Safe Respawn**: Walking under a `Weathered` torii revokes water-walking if active, raises the tide if currently low (`!ctx.isHighTide()`), plays the siphon absorption animation, and fires a top-priority toast. Players drowning without Moon protection or declining Moon revival return safely to `terraceMeadow` across all zones.
- **Regional Shrines**: Keep `ForestShrine` and `SaltShrine` (`shrineKind: 'forest' | 'salt'`) separate with dedicated offerings/blessings (`SHRINE_CATALOG`).
- **Moments & skipping stones**: Each zone moment grants `+1` Sunmote; completing all moments in a zone grants `+1` Starlight. Stone skipping aims strictly toward open water.

## Drop-In Hairstyles (`src/entities/wanderer/hair/`)
1. Create `src/entities/wanderer/hair/<name>Hair.ts` exporting `hairStyle: HairStyleDefinition` (auto-discovered by `HairStyle.ts`).
2. Match `WandererRig`'s head transform: the head sphere is rotated `-Math.PI / 2` around `Y` after scaling `(1.05, 0.95, 0.97)`, which swaps `X` and `Z` radii — account for this on head-hugging meshes (`arrowHair.ts`) to prevent clipping.
3. Supply linear grayscale vertex `color` attributes so `hairMat` shades cleanly, and reuse `createAhogeGeometry` / `addAhogeStrands` from `HairStyle.ts`.
4. To sell a hairstyle at Forest Shrines, register it in `SHRINE_CATALOG` (`src/assets/palettes/cosmetics.ts`) under `'appearance'`.

## Quests & Moon Guide Pacing (`src/core/QuestSystem.ts`, `src/entities/MoonGuideWisp.ts`)
- Restrict explicit `MoonGuideWisp` pathing (`canGuide: true`) to Terrace Meadow onboarding and the crossing to Coral Isle; keep Coral Isle exploration puzzle-driven without spoon-feeding lantern locations.
- Skip Terrace Meadow lantern quests automatically once `waterWalkUnlocked` is earned.
- Preserve the zone-entry choreography: `#zone-banner` -> fades -> `#quest-popup` -> fades -> side quest indicator (no other non-priority popups while `#quest-popup` animates; dark torii alerts override everything and clear on zone change).
- **Moon abilities (`MoonGuideWisp.triggerAbilityEffect`)**: All Moon ability VFX must originate from `MoonGuideWisp` (`getWorldPosition` fallback above player) using pre-allocated scene-space meshes/pools kept dormant via zero opacity/scale (e.g. expanding bell-style wave for `tide`, cascading particle shower onto the player for `tidewalk`); extend `MoonAbilityKind` and `triggerAbilityEffect` when adding new Moon abilities instead of spawning ad-hoc meshes in `main.ts`.

## Verification
- Run `npm run build` and the `dist/` editor-exclusion grep check.
