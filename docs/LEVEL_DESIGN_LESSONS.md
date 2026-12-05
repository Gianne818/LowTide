# LowTide — Level Design Lessons & Stage 2 Evaluation Baseline

**Updated:** 2026-12-04 · [GDD](GDD.md) · [Glass Flats Design](features/glass-flats/design.md)

This document captures the level-design principles, mistakes encountered, and remaining quality gaps learned while building Stage 2 (`coral_isle_threshold` through `glass_flats_zenith`). It also serves as the **evaluation rubric** for comparing subsequent map revisions.

---

## 1. Hard Technical & Comfort Constraints

### 1.1 Motion Sickness & Fixed-Camera Footprint (`Follow Camera = OFF`)
* **Why it matters:** LowTide disables `followCamera` by default on landscape desktop viewports (`isPortraitViewport()` in [src/main.ts](file:///Users/gianne/Development/Web%20Development/LowTide/src/main.ts)) specifically so players prone to 3D motion sickness experience zero involuntary camera panning.
* **Camera math in `src/main.ts`:**
  * Desktop `frustumSize = 15.6` (`18.0` on square viewports, `22.0` on portrait).
  * Pitch & yaw: `CAM_DIST = 34`, `CAM_HEIGHT = 25.5` (`camPitchSin ≈ 0.6`), `BASE_CAM_YAW = 0.24`.
  * `computeMinZoom(44)` clamps minimum zoom at `0.85` (`~0.85x–1.0x` typical play).
  * At `0.9x` zoom, vertical visible span is `15.6 / (0.9 * 0.6) ≈ 28.9 m` (`±14.4 m`), which narrows to **`|x| ≤ 11.5`, `|z| ≤ 11.5`** after HUD margins, camera yaw rotation, and oblique perspective foreshortening.
* **Rule:**
  * Every interactive element, landmass, bridge, spawn point, and zone transition must stay inside **`|x| ≤ 11.5`, `|z| ≤ 11.5`**.
  * Never rely on shifting fixed-camera anchors mid-zone unless explicitly designed around static discrete views (moving the camera introduces motion-sickness risk).
  * When content needs more room (long crossings, branching paths, Shrine + Altar), **split across multiple compact zones** instead of expanding one zone past `±12 m`.
  * Only decorative distant backdrop silhouettes (`placeholderFlatIsland`, `placeholderIsland`) belong far outside (`> 45 m`).

### 1.2 Pre-Inspection Before Linking Zones (`blockedCells` & Prop Seals)
* **Mistake made:** Initial Stage 2 linking painted `coral_isle_threshold` at `z = -20.6..-22.0` in [coral_isle_inner_woods.json](file:///Users/gianne/Development/Web%20Development/LowTide/src/zones/custom/coral_isle_inner_woods.json) without checking its `blockedCells` mask — leaving the transition completely sealed behind the existing northern tree/wall ring (`z = -9.6..-12.4`) and outside the fixed camera view.
* **Rule:** Before adding a transition to an existing zone, inspect its 2D `blockedCells`, `terrainDelta`, and prop coordinates together:
  1. Locate a visual gap inside the fixed-camera bowl (`|x|, |z| ≤ 11.5`).
  2. Clear `blockedCells` cleanly along the mouth, adjust any blocking prop, and provide visual breadcrumbs (`surfacePaint` path, `steppingStone`s, lanterns, or an archway).

### 1.3 Mandatory Gate Enforcement (Torii Funnel Pattern)
* **Mistake made:** Initially placing `Weathered` Torii in open terrain allowed players to walk around the pillars on foot or wade beside it.
* **Reference pattern ([coral_isle_beach.json](file:///Users/gianne/Development/Web%20Development/LowTide/src/zones/custom/coral_isle_beach.json)):** Place solid `blockedCells` + boulders/foliage flanking both sides of the Torii gate across the entire dry/wadable width, leaving **only the center arch passable**, so players are naturally guided to trigger the blessing siphon and tide shift.

---

## 2. World Continuity, Sea Crossings & Organic Shapes

### 2.1 Spatial Continuity Between Zones (No Abrupt Edge Cutoffs)
* **Mistake made:** Placing transition triggers along exposed rectangular cliff/sandbar edges surrounded by void ocean makes zone transitions feel sudden and disconnected.
* **Rule — every exit must visually show *where* and *how* it connects:**
  * **Land-to-land connections** (e.g., `coral_isle_woods`, `glass_flats_beach → glass_flats_shoal`, basin spokes): terrain must continue visibly past `±18 m` off-screen as a framed path, bend, or archway/portal landmark — never drop abruptly into ocean right past the trigger strip.
  * **Sea crossings:** Crossing from a departing beach (`coral_isle_threshold`) onto a far island cannot jump straight into abstract puzzles. Like Stage 1 (`coral_isle_beach → openShallows → terraceMeadow`), it needs believable world beats:
    1. **Threshold Beach (`coral_isle_threshold`):** Normal coastal woods-to-beach island with Torii funnel + distant silhouette (`placeholderFlatIsland`) visible across the northern water.
    2. **Open Sea Crossing (`glass_flats_shallows`):** Deep water (`shallows` theme), sea-boulder perches, aquatic wildlife (`jellyfish`, `minnows`), a small mid-crossing `tidepoolMirror` reef to recharge `Lunar Tidewalk` (`60 s`), and fore/aft horizon island silhouettes.
    3. **Arrival Beach (`glass_flats_beach`):** Sandy crescent landfall transitioning inland through a framed salt-crystal arch onto `glass_flats_shoal`.

### 2.2 Natural Organic Islands Over Rectangular Primitives
* **Mistake made:** Axis-aligned box shapes (`box_w`) create rigid rectangular slabs and artificial straight canals.
* **Rule:** Islands should read as sculpted natural terrain — curved bays, crescent beaches, asymmetric peninsulas/capes, undulating elevation (`terrainDelta` hills, sunken tidal hollows inside shores), and varied edge scatter rather than uniform-height boxes.

---

## 3. Known Gaps Still Present in AI-Generated Stage 2 Zones

Compared against hand-authored Stage 1 zones (`coral_isle_beach.json`, `coral_isle_woods.json`, `coral_isle_inner_woods.json`, `coral_isle_innermost_woods.json`), the current procedurally generated Stage 2 maps still fall short in several areas that manual map edits are expected to improve:

| Area | What Is Still Weak Currently | Target Standard (Stage 1 Benchmark) |
|---|---|---|
| **Hub Symmetry** | `glass_flats_basin` still uses a symmetric 4-way cross (`N/S/E/W` orthogonal spokes); `west_wing` / `east_wing` feel mirrored. | Asymmetric, organic islands with varied angles, curved shorelines, and distinct silhouettes per area. |
| **Transition Framing & Portals** | Procedural `corridor_band` exits extend off-screen cleanly in collision, but look like straight uniform corridors flanked by rectangular `blockedCells` strips. | Curved forest bends/rocky cuts or distinct portal/archway landmarks leading smoothly out of frame (`coral_isle_woods` NW/SE exits). |
| **Terrain Relief & Micro-Contours** | Most Stage 2 islands sit at uniform flat slab heights (`~0.65–0.76 m`), lacking coastal berms, gentle ridges, and shallow interior tidal dips. | Multi-tiered height variation (`terrainDelta` sculpting ridges, recessed pools, gentle sandy slopes into surf — e.g. `coral_isle_beach` tide pockets). |
| **Landmark Sightlines & Dressing** | Props (`saltFlora`, `crystalSpire`, boulders) are lightly scattered around centers rather than clustered into natural compositions framing vistas and paths. | Intentional foreground/midground framing, mixed-scale boulder/tree clusters concealing `blockedCells` walls, and clear visual paths without UI hints. |
| **Inner Woods Exit Integration** | `coral_isle_inner_woods` N exit is functional and cleared of blocks, yet still awaits hand-tuned foliage/rock blending to feel native to the original glade. | Seamless hand-blended glade opening with natural maple/cedar canopy framing around the stepping stones. |

---

## 4. Map Evaluation Rubric (Used to Grade Next Revision)

When comparing the user's updated map changes against this baseline, every modified zone will be checked on these 6 criteria:

1. **Fixed-Camera Framing (`Follow Camera = OFF`):** Does the whole playable loop (spawn, landmarks, puzzle routes, exits) read comfortably at `0.85x–1.0x` zoom without requiring camera tracking?
2. **Exit Reachability & Gate Integrity:** Are all transitions free of unintended `blockedCells` seals, positioned safely away from accidental spawn re-triggers, and enforced cleanly where needed (e.g., `Weathered` Torii funnel)?
3. **Transition Continuity & Sightlines:** Does every exit visibly connect to its destination (continuing curved land trail/portal/arch for inland exits, or sea horizon silhouette + shore slope for water crossings) rather than terminating awkwardly?
4. **Silhouette & Relief Organic Quality:** Do landmasses avoid boxy/symmetric artifacts, with varied height relief, natural coves, and believable surf slopes?
5. **Progression & Soft-Lock Safety:** Are `12` `mirrorLantern`s, `12` `wispSpot`s, `1` `zenithAltar` Lunar Shard, `mirrorGate`, `glassKalimba`, `scryingCrystal`, and `mirageBridge` ↔ lantern/tide/Wayfinder teleport constraints all intact and completable without permanent soft-locks?
6. **Build & Doc Parity:** Do `entrySpawns`, `TELEPORT_DESTINATIONS`, [design.md](features/glass-flats/design.md), `npm run build`, and `check_docs.py docs` remain aligned with the edited JSONs?

---

## 5. Dec 5 Revision Evaluation (Before vs. After)

The Dec 5 manual map and biome updates substantially addressed the Dec 4 gaps across Ecological Continuity, Sculpted Silhouettes, Horizon Storytelling, and Verticality:

| Criterion | Dec 4 Baseline | Dec 5 Manual Revision | Verdict & Remaining Note |
|---|---|---|---|
| **Ecological Bridging (`glass_flats_beach`)** | Flat coastal sand arrival jumping straight into salt shoals. | Reimagined as **Moonlit Salt Desert** (`dY` ridge up to `+12.45 m`) with `DesertFlora` (`11`), `DesertDecor` (`StoneCairn`), coastal `pier`, and climbable `DesertPlatform` (`TimberDeck`, `StepTerrace`) stepping up to `PrismPad` hops overlooking northern `PlaceholderSaltFlatIsland` silhouettes. | **Strong Pass** — Real-world ocean → coastal desert → salt flat transition now reads immediately. One minor cairn (`-12.7, -0.5`) sits just outside the `±11.5 m` rim as decorative edge framing. |
| **Directional Horizon Storytelling** | `shoal`, `east_wing`, `west_wing`, and `zenith` lacked directional look-back / look-ahead horizon islands. | Added paired biome horizons: `glass_flats_shoal` shows `PlaceholderDesertIsland` (`Large`, `Medium`) looking south and `PlaceholderSaltFlatIsland` looking north; `east_wing`, `west_wing`, and `zenith` each anchor a `PlaceholderSaltFlatIsland` pointing back toward `glass_flats_basin`; `coral_isle_threshold` frames woods behind and `pier` + `PlaceholderFlatIsland` ahead. | **Strong Pass** — `glass_flats_basin` itself still has `0` placeholder horizon islands; adding distant `PlaceholderSaltFlatIsland` silhouettes beyond its spokes would complete the 360° horizon ring. |
| **Asymmetric Island Silhouettes & Relief** | `east_wing`, `west_wing`, `zenith`, and `shoal` had uniform flat `0.7 m` slab heights and mirrored footprints. | Sculpted asymmetric walkable islands (`east_wing` `x=[-22, 10.3]`, `west_wing` `x=[-10.3, 22]`, `zenith` `x=[-8.9, 7.6]`, `z=[-6.2, 6.2]` spokes) and sculpted high relief on `shoal` (`dY` up to `9.2 m`). | **Pass** — Symmetric box artifacts eliminated across outer wings and approach. |
| **Gate & Regional Separation** | `MirrorGate` colliders allowed edge clipping; Moon Shrine offerings mixed Forest vs Salt themes; Zenith had unbridged moat risk. | Aligned `MirrorGate` collider bounds + locked prompt + Zenith `mirageBridge`; split `SaltShrine` from `ForestShrine` with dedicated offerings; added Moon Level 2 gate before Glass Flats quests + `terraceMeadow` safe respawn. | **Pass** — Clean gating and progression safety across all zones. |
| **Mobile Performance & VFX Discipline** | Per-prop `PointLight` instances and dynamic UI glass/draw calls caused mobile stalls. | Parameterized `useOwnLight` across `PrismPad`, `TidepoolMirror`, `ZenithAltar`, `MirageBridge`, `ScryingCrystal`, `SaltShrine`, `TeaPavilion`, `MirrorGate`, and `MistField`; batched Moon wisps and swapped player glow to a lightweight ground-glow pool. | **Pass** — Preserves mobile GPU frame pacing while adding richer biomes. |

### Distilled Future-Agent Rules
Future sessions creating or refining LowTide biomes are now routed through `.agents/skills/lowtide-router/SKILL.md` into:
- `.agents/skills/lowtide-biome-map-design/SKILL.md`
- `.agents/skills/lowtide-asset-ideation/SKILL.md`
- `.agents/skills/lowtide-threejs-perf/SKILL.md` & `.agents/skills/lowtide-world-prefabs/SKILL.md`
