# The Sunken Valley — Phased Implementation Plan

**Updated:** 2026-12-08 · [Design Doc](design.md) · [3D Asset Brief](3d-asset-brief.md) · [GDD](../../GDD.md)

This plan breaks **Area 4: The Sunken Valley** into 7 verifiable phases, respecting every LowTide workspace invariant (`D-001` runtime ownership in `src/main.ts`, dev-only editor isolation, macOS case-sensitive imports, non-negated Vite 6 globs, mobile WebGL shader stability, procedural Web Audio, and Cloudflare Worker sync).

---

## Phase 1: 3-State Deep Tide & Multiplayer Sync
**Goal:** Extend LowTide's binary tide into a 3-state live tide (`'high'` / `'low'` / `'deep'`) synced cleanly across friends in `IslandRoom`.

### Files to Modify
* `src/environment/TideSystem.ts`:
  * Export `DEEP_TIDE_Y = -1.2` and `export type TideLevel = 'high' | 'low' | 'deep'`.
  * Add `tideLevel: TideLevel` getter and `setTideLevel(level: TideLevel)` (keeping `highTide` / `setHighTide(bool)` backward-compatible for existing zones).
  * Ensure smooth interpolation (`dt * 1.25` or slightly slower majestic drain rate when entering/exiting `'deep'`).
* `workers/room/src/index.ts` & `src/net/roomClient.ts`:
  * Extend `world_tide` message schema with optional `tideLevel?: 'high' | 'low' | 'deep'` while preserving `highTide: boolean`.
  * Strictly relay `world_tide` only to `toUserIds` who have `friend_chat` unlocked (no passive backfill on join, preserving newbie tutorial isolation).
* `src/main.ts`:
  * Wire `applyTideLevel(level, { broadcastToFriends })` so Watchtower Bells set `'deep'` and broadcast to synced friends, while Moon Lv2/Lv3 Tide Shift only cycles `'high' <-> 'low'`.
  * Update `Wanderer` water/drown height checks so submerged floors down to `-1.2 m` become walkable at `'deep'` tide and safely recover to `terraceMeadow` if a player drowns without Moon protection or declines Moon revival.
  * Extend `MoonGuideWisp.triggerAbilityEffect` with a pre-allocated deep-tide shockwave ring (kept `visible = true`, dormant via `opacity = 0` / scale `0`).

### Verification Gate
* `cd workers/room && npm run typecheck && npx wrangler deploy` (verify `https://lowtide-rooms.gianne818.workers.dev/health`).
* `npm run build` + `dist/` editor-exclusion grep check.

---

## Phase 2: Valley Terrain Theme & Procedural Audio
**Goal:** Establish the visual ground palette for the flooded rural countryside and add all Area 4 Web Audio cues with zero external audio files.

### Files to Modify
* `src/zones/ZoneTypes.ts`, `src/zones/customZone.ts`, `src/assets/textures/terrainPainter.ts`:
  * Add `'valley'` to `TerrainTheme`.
  * Author `'valley'` base height & terrain paint palette: damp dark-earth paddy floors (`#4a5243`), mossy slate dikes (`#667065`), warm sun-washed earthen trails (`#9b8c72`), shallow olive-teal surf (`#3b6968`), and deeper flooded stone shelves down to `-1.5 m`.
  * Register `SUNKEN_VALLEY_ZONES` constant array in `src/zones/customZone.ts` (matching `CORAL_WOODS_ZONES` and `GLASS_FLATS_ZONES`).
* `src/environment/AudioEngine.ts`:
  * Route all new sounds through the existing `sfx` / `chimes` / `ambience` buses and shared `DynamicsCompressorNode` with pre-baked buffers / polyphony caps (no per-hit `decodeAudioData`):
    * `playWatchtowerBell(x, z)`: Deep hollow-bronze warning bell fundamental + inharmonic metallic overtones (distinct from Tea Pavilion's brighter bell).
    * `playBambooSpring(x, z)`: Woody flexible hollow-bamboo *thwock-twang* + soft upward wind rush on launch.
    * `playDeepTideDrain()`: Low-pass filtered rushing water recession swell paired with the Deep Tide overview camera.
    * `playMemoryApparition(x, z)`: Ethereal glassy chime shimmer echoing `playKitsuneAppear` for the 5 spectral relic memories.

### Verification Gate
* `npm run build` + test audio cues on mobile/desktop without clipping or voice-allocation stutters.

---

## Phase 3: Procedural 3D Prefabs & Spectral Memory Apparitions
**Goal:** Build and register all Area 4 procedural Three.js prefabs (detailed specs in [3D Asset Brief](3d-asset-brief.md)) following every mobile GPU rule.

### New Prefab Files (`src/assets/prefabs/`)
1. `WatchtowerBell.ts` — Tall cedar fire-watch belfry with climbable upper deck (`getClimbSurfaceHeight`), hanging bronze bell, lock-state lantern rune/glow, and permanent dormant `PointLight` (`{ useOwnLight?: boolean }`).
2. `BambooSpringArch.ts` — Curved green-bamboo launch arch over mossy stone culverts (`JumpPadTrigger` with forward+up impulse that amplifies horizontal glide carry while Lunar Glide is active).
3. `SunkenFarmhouse.ts` — Half-submerged cedar farmhouse with climbable pitched shingle rooftop (`getClimbSurfaceHeight`) for rooftop-to-rooftop Lunar Glide.
4. `ValleyLantern.ts` — Mossy rural roadside stone lantern (`{ useOwnLight?: boolean }`, `applyFogLightClearing`).
5. `ValleyShrine.ts` — Level 5 hillside stone-and-cedar regional shrine (`shrineKind: 'valley'`, permanent dormant `PointLight`).
6. `ValleyDecor.ts` — Multi-variant rural storytelling props (`DriftingSatchel`, `RuralBusStop`, `UtilityPole`, `StoneCulvert`, `TimberSluice`, `SchoolBench`, `ValleyArtifact` with 5 variants: `riceBowl`, `rainCharm`, `chalkSlate`, `pocketWatch`, `pocketConsole`).
7. `ValleyFlora.ts` — Batched rural foliage (`PaddyReeds`, `CedarTree`, `BambooCluster`, `OrchardBlossom`).
8. `PlaceholderValleyIsland.ts` — Distant low-cost terraced rural hillside horizon silhouettes (`> 30–75 m` outside play bounds) matching `terrainPainter.ts`'s `'valley'` palette.
9. `src/entities/ValleyMemoryApparition.ts` — Reusable spectral memory vignette player matching `KitsuneShrineMaiden.ts` (`color: 0xb6fff6`, `emissive: 0x3ce6cc`, rotating ground spirit seal, orbiting `InstancedMesh` wisps, pre-allocated and kept `visible = true` at scale `0.0001` when dormant).

### Wiring (`src/zones/placedProps.ts`)
* Add every new `PrefabKind` and `PREFAB_CATALOG` entry (auto-exposed to dev `SceneEditor`).
* Wire `colliders`, `getClimbSurfaceHeight`, `JumpPadTrigger` (for `BambooSpringArch`), `Interactable`s (Watchtower Bells, Valley Artifacts, Drifting Satchel, Valley Shrine), and `applyFogClearingToObject(group, 0.42)`.
* Ensure zero `.visible` toggles on lights or deferred VFX meshes inside `update()` / `action()`.

### Verification Gate
* `npm run build` + verify every prefab renders cleanly in `?editor=1` across `Low` / `Medium` / `High` quality presets with zero WebGL warnings and clean `dispose()`.

---

## Phase 4: Open Shallows Hook & 9-Zone Map Authoring
**Goal:** Author organic, non-boxy custom zone JSONs in `src/zones/custom/` strictly within the fixed-camera envelope (`|x| ≤ 11.5`, `|z| ≤ 11.5`) with fore/aft horizon silhouettes.

### Zone Authoring Sequence
1. **`openShallows` Hook (`src/zones/openShallows/index.ts` & `placedProps.json`):**
   * Place the waterlogged `DriftingSatchel` snagged on a southern rock + subtle current stream particles/minnows leading south.
   * Paint southern exit transition into `southern_current` (no artificial invisible wall) + place distant `PlaceholderValleyIsland` silhouettes on the southern horizon.
2. **`southern_current.json` (Sea Crossing — Natural Lunar Glide Gate):**
   * Organic sea-stacks and broken stone embankments spaced `~5.5–7.0 m` apart with height drops that require Moon Lv3's **Lunar Glide** extended jump + slow fall to cross safely.
   * Include a midway `TidepoolMirror` or safe rock perch so players don't get stuck waiting on cooldowns.
3. **`valley_bell_islet.json` (Bell Islet):**
   * Small steep hillside island with a `BambooSpringArch` launching onto **Watchtower Bell 0** (unlocked immediately).
   * Ringing Bell 0 drops water to `-1.2 m` (`'deep'`), exposing the mossy stone causeway south into Level 1.
4. **Level 1 (`sunken_paddies.json` + `sunken_village_edge.json`):**
   * Stepped curved rice-paddy terraces, Bamboo Spring Arches, leaning utility poles, rural bus stop, **Artifact 1 (Cracked Clay Rice Bowl)** on an elevated dike nook, shared Level 1 lanterns, soul-wisps, and **Watchtower Bell 1** in `sunken_village_edge`.
5. **Level 2 (`sunken_hamlet.json` + `sunken_canal.json`):**
   * Half-submerged `SunkenFarmhouse` cluster built for rooftop-to-rooftop Lunar Glide arcs, stone canal culverts, broken arch bridge, **Artifact 2 (Cloth Rain Charm)** on a high eave, shared Level 2 lanterns, soul-wisps, and **Watchtower Bell 2** in `sunken_canal`.
6. **Level 3 (`sunken_schoolyard.json`):**
   * Courtyard steps, orchard blossom trees, **Artifact 3 (School Chalk Slate)**, Level 3 lanterns, **Watchtower Bell 3**, and the unlockable **Valley Teleportation Pavilion** (`TELEPORT_DESTINATIONS` entry).
7. **Level 4 (`sunken_sluice.json` + `sunken_cedar_ridge.json`):**
   * Timber irrigation sluice, mossy floodwalls, tall Bamboo Arch chained glides, **Artifact 4 (Stopped Brass Pocket Watch)**, shared Level 4 lanterns, soul-wisps, and **Watchtower Bell 4** in `sunken_cedar_ridge`.
8. **Level 5 (`sunken_valley_heart.json`):**
   * Deepest sunken village square: final Level 5 lanterns, **Watchtower Bell 5**, **Artifact 5 (Pocket Game Console)** tucked in a glide-reachable cedar loft, and the **Valley Shrine** (`shrineKind: 'valley'`).

### Map Audit Checklist (`lowtide-biome-map-design`)
* Every walkable ledge, spawn, lantern, artifact, and exit inside `|x| ≤ 11.5`, `|z| ≤ 11.5` at `0.85x–1.0x` zoom.
* Organic curved shorelines & terraced relief (zero boxy slabs).
* Offset `entrySpawns` inward from return transition cells (no bounce-back loops).
* `PlaceholderValleyIsland` horizon anchors fore and aft of every zone.
* `resourceCells` / `resourceSpot`s painted for Sunmotes & Starlight.

---

## Phase 5: Progression, Quests, Lantern Groups & Moon Level 4
**Goal:** Wire save persistence, per-level lantern tracking, Watchtower Bell unlocks, Level 3 Pavilion teleportation, Valley Shrine offerings, and Moon Level 4 upgrades.

### Files to Modify
* `src/assets/palettes/cosmetics.ts`:
  * Add Moon Level 4 constants:
    * `MOON_LV4_WISP_COST = 12` (same soul-wisps collected across Sunken Valley)
    * `MOON_LV4_TIDE_COOLDOWN_MS = 10 * 1000` (`10 s`)
    * `MOON_LV4_TIDEWALK_COOLDOWN_MS = 60 * 1000` (`1:00`)
    * `MOON_LV4_GLIDE_COOLDOWN_MS = 90 * 1000` (`1:30`)
    * `MOON_LV4_GLIDE_DURATION_MS = 60 * 1000` (`1:00`)
  * Extend `SHRINE_CATALOG` with `shrineKind: 'valley'` offerings (optional valley cosmetics/blessing).
* `src/main.ts` & Save Schema (`lowtide_cozy_save_v2` + Supabase `player_saves` JSONB):
  * Widen `moonLevel` type from `1 | 2 | 3` to `1 | 2 | 3 | 4` across `main.ts`, `QuestSystem.ts`, `HudController.ts`, `MoonDrawer.ts`, `ShrineModal.ts`.
  * Persist `unlockedValleyBells: string[]`, `valleyArtifactsFound: string[]`, `valleyTeleportUnlocked: boolean`, `valleyOfferedWisps: number`, `pocketConsoleUnlocked: boolean`.
  * Track per-level lantern progress (Level 1 = `sunken_paddies` + `sunken_village_edge`, Level 2 = `sunken_hamlet` + `sunken_canal`, Level 3 = `sunken_schoolyard`, Level 4 = `sunken_sluice` + `sunken_cedar_ridge`, Level 5 = `sunken_valley_heart`) and display active level progress in `#lantern-tracker`.
  * Update Moon cooldown/duration resolution in `main.ts` for `moonLevel >= 4`.
  * Add `sunken_schoolyard` to `TELEPORT_DESTINATIONS` (unlocked on reaching Level 3 Pavilion).
* `src/core/QuestSystem.ts`:
  * Add Sunken Valley quest stages (`Drifting Satchel` -> `Southern Current & Bell Islet` -> `Levels 1–5 Watchtower Bells` -> `Valley Shrine Moon Level 4 Ascension`), keeping exploration puzzle-driven (`canGuide: false` inside the valley, preserving `#zone-banner` -> `#quest-popup` choreography).

---

## Phase 6: Field Journal Relics & Pocket Console UI
**Goal:** Add the 5 Valley Artifacts to the Field Journal and surface the unlocked **Pocket Console** inside Customizations.

### Files to Modify
* `src/ui/UnifiedMenu.ts`, `src/ui/HudController.ts`, `src/ui/MoonDrawer.ts`, `src/ui/ShrineModal.ts`, `src/ui/styles/main.css`:
  * **Field Journal:** Display the 5 discovered Sunken Valley artifacts with their human vignette text.
  * **Customizations -> Pocket Console:** When `pocketConsoleUnlocked === true`, render a **Pocket Console** item card in the Customizations tab. Clicking it opens a clean frosted-glass retro console modal (`hud.setInterfaceOpen(true)`, `Esc`/backdrop dismissible, Tailwind v4 `.hidden`-safe without unlayered `display: flex`, `'Plus Jakarta Sans'` + `'Cormorant Garamond'`) displaying `"No games yet"` / empty cartridge slot placeholder.
  * **MoonDrawer & ShrineModal:** Support `moonLevel === 4` display (Deep Tide Shift toggle/cycle indicator, `10s` / `1:00` / `1:30` cooldown badges, and Valley Shrine soul-wisp offering progress).

---

## Phase 7: Mobile GPU Profiling, Docs Sync & Release Gates
**Goal:** Verify performance, editor isolation, multiplayer sync, and documentation accuracy.

### Final Verification Checklist
1. `npm run build` (`tsc && vite build`, exit code `0`).
2. Production editor exclusion check:
   ```bash
   ! grep -rnE "lt-editor|SceneEditor|EditorViewport|TransformControls|OrbitControls|__editor/|lowtide_editor_resume" dist/
   ```
3. Worker typecheck & deploy:
   ```bash
   cd workers/room && npm run typecheck && npx wrangler deploy
   ```
4. Docs sync & validation:
   * Update `docs/GDD.md` (`idea` -> `implemented`), `docs/ARCHITECTURE.md` (new prefabs, `ValleyMemoryApparition.ts`, `TideLevel`), and `docs/features/sunken-valley/design.md`.
   * Run `python3 ~/.gemini/config/skills/game-docs/scripts/check_docs.py docs` (`0 errors`).
5. Playtest on `Low` / `Medium` / `High` presets (desktop + mobile viewport): confirm zero shader recompile hitches on bell rings, Bamboo Arch launches, or spectral memory apparitions, and verify friend-synced Deep Tide in multiplayer.
