---
name: lowtide-biome-map-design
description: >-
  LowTide world-building, real-world biome transitions, organic island sculpting, horizon framing,
  fixed-camera spatial layout, and regional progression rules learned from Stage 1 and Stage 2 map
  revisions. Use before authoring, editing, or evaluating any zone JSON or cross-zone progression.
---

# LowTide Biome & Map Design

Maps must feel like real, contiguous coastal places rather than isolated game tiles. Apply every rule below when designing, sculpting, linking, or auditing zones (`src/zones/custom/*.json`). See `docs/LEVEL_DESIGN_LESSONS.md` for concrete zone-by-zone evaluations.

## 1. Real-World Ecological Logic & Continuity

Never teleport players across unrelated ecosystems without environmental bridging.

- **Real-world progression chain (Stage 1 -> Stage 2 blueprint):**
  1. **Coastal Forest -> Threshold Beach (`coral_isle_threshold`)**: Woodland canopies thin into warm coastal sand, anchored by a forced Weathered Torii tide gate and a seaward `pier` pointing toward open water.
  2. **Open Sea Crossing (`glass_flats_shallows`)**: Deep water crossing broken into swim/walkable perches (`boulder`), wildlife (`jellyfish`, `minnows`), and a mid-sea `tidepoolMirror` recharge reef with horizon islands fore and aft.
  3. **Desert Bridge Biome (`glass_flats_beach` — Moonlit Salt Desert)**: Salt flats exist in desert basins in the real world — arrive via coastal dunes rising into sandstone ridges (`dY` relief up to `~12 m`), desert flora (`Saguaro`, `PricklyPear`, `Agave`, `DryScrub`), cairns, and tiered ledges looking out over sparkling salt flats on the northern horizon.
  4. **Salt Shoal & Mirror Basin (`glass_flats_shoal` -> `glass_flats_basin` / `wings` / `zenith`)**: Gradual transition from warm desert dunes into crystalline mirror flats (`saltflats` theme).

- **Separate Regional Identities & Economies:**
  - Do not reuse another region's shrine or blessings inside a distinct biome. Use `ForestShrine` in lush coastal woods and `SaltShrine` in desert/salt flats with biome-appropriate offerings and progression gates (e.g., unlocking Glass Flats exploration after Moon Level 2).

## 2. Organic Island Shapes (Anti-Slop Rule)

Never dump axis-aligned boxes, symmetrical crosses, or flat uniform pancakes and call a map complete.

- **Reject flat `0.7 m` rectangles:** Coastlines must have curved bays, wind-carved sandbars, asymmetric wings/peninsulas, tidal hollows (`terrainDelta` dips), and multi-tiered elevation ridges rather than mirroring N/S/E/W corridors.
- **Avoid sterile blank voids:** Every coastal drop-off should slope into shallow surf, sea pebbles, or rocky shelves (`terrainPainter.ts`) rather than slicing straight from dry ground to deep water.
- **Welcomed Verticality:** Layered traversal — sandstone ridges, `SteppingStone` steps, and climbable `DesertPlatform` (`StepTerrace`, `TimberDeck`, `CliffLedge`) paired with `PrismPad` launch arcs — is strongly encouraged wherever it fits a terrain's geology without forcing unfair camera angles.

## 3. Directional Horizon Storytelling (`Placeholder*Island`)

Every outer boundary across water or mist must communicate **where you came from** and **where you are going**.

- **Look-ahead & look-back anchors:** Place distant placeholder silhouettes (`> 25–75 m` outside play bounds) matching the neighboring biome's palette:
  - Looking back from `glass_flats_shoal` -> `placeholderDesertIsland` silhouettes south (`z ≈ +30`).
  - Looking ahead from `glass_flats_beach` / `glass_flats_shoal` -> `placeholderSaltFlatIsland` silhouettes north (`z ≈ -26..-34`).
  - Looking back from outer spokes (`east_wing`, `west_wing`, `zenith`) -> `placeholderSaltFlatIsland` back toward `glass_flats_basin`.
  - Coastal woods exits -> flanking `placeholderFlatIsland` / forest extensions so exits never terminate into empty ocean.

## 4. Hard Spatial & Gate Constraints

1. **Fixed-Camera Envelope (`Follow Camera = OFF`):** Desktop keeps `followCamera` off for motion-sickness comfort (`frustumSize = 15.6`, `camPitchSin ≈ 0.6`, `BASE_CAM_YAW = 0.24`). Keep **all** playable ground, spawns, puzzles, collectibles, and exits inside **`|x| ≤ 11.5`, `|z| ≤ 11.5`**. If a sequence needs more room, split it across compact connected zones.
2. **Pre-Inspect Before Linking Exits:** Always inspect `blockedCells`, `terrainDelta`, and prop coordinates together before painting `transitions`:
   - Clear `blockedCells` along the exit mouth and frame with curved bends, piers, stepping stones, or arches.
   - Offset `entrySpawns` safely inward from return transition cells to prevent instant bounce-back loops.
3. **Mandatory Gate Funnels:** For gating props (`Weathered` Torii, `MirrorGate`), seal flanking terrain across the entire walkable width (`blockedCells` + boulders/cliffs) so players cannot walk or wade around the gate, and keep collider footprints synced with visual pillars and bridges.
4. **Death & Soft-Lock Safety:** In all biomes (especially salt water), players with no Moon protection or declining Moon revival must safely recover to `terraceMeadow` rather than soft-locking underwater.

## 5. Evaluation Checklist Before Shipping Maps

- [ ] Does every playable zone sit comfortably inside `|x| ≤ 11.5`, `|z| ≤ 11.5` at `0.85x–1.0x` zoom?
- [ ] Do shorelines, ridges, and wings look asymmetric and geologically natural (no boxy `box_w` slabs)?
- [ ] Do neighboring exits/horizons show biome-appropriate `Placeholder*Island` anchors fore and aft?
- [ ] Are regional themes, shrines (`ForestShrine` vs `SaltShrine`), and transitions ecologically coherent?
- [ ] Are all lantern/wisp counts, quests, `entrySpawns`, `TELEPORT_DESTINATIONS`, and `docs/features/*` synced and verified with `npm run build`?
