# The Sunken Valley — Procedural 3D Asset Specification Brief

**Updated:** 2026-12-08 · [Design Doc](design.md) · [Implementation Plan](implementation-plan.md) · [3D Style Guide](../../3D_MODELING_STYLE_GUIDE.md)

This brief is written as a self-contained handoff specification for an AI or engineer generating LowTide's Area 4 (**The Sunken Valley**) procedural Three.js prefabs (`src/assets/prefabs/` and `src/entities/`).

---

## 1. Mandatory Engine & Style Contract (Read Before Coding)

Every prefab below **must** follow these exact LowTide rules:
1. **100% Procedural Three.js `^0.169.0`, TypeScript `strict: true`:** Zero external `.glb`, `.png`, or texture files. Match exact filename casing on all imports (macOS case-sensitivity enforced by `tsc`).
2. **Scale & Origin:** `1 unit = 1 m` (Wanderer is `~1.35 m` tall). Local origin `(0, 0, 0)` at ground contact with `-0.03` to `-0.05 m` burial on stone/timber bases so sloped terrain never shows floating edges. Forward faces **`+Z`**.
3. **Orthographic Diorama Readability:** Viewed primarily at `~18°` pitch (`OrthographicCamera`). Use chunky, stepped, high-silhouette shapes (6–8 sided stone shafts, thick cedar beams, crisp overhanging eaves) rather than thin micro-detail.
4. **Draw-Call Budget (`mergeGeometryParts`):** Collapse static parts sharing a material using `mergeGeometryParts()` from `src/assets/prefabs/mergeParts.ts` (`1–3` draw calls per prop). Convert indexed geometry via `raw.index ? raw.toNonIndexed() : raw.clone()` and paint vertical/strata vertex-color gradients (`vertexColors: true`) instead of flat monochrome meshes.
5. **Three.js `r169` Pitfalls:**
   * **Never pass `radiusTop = 0` to `ConeGeometry`** (skips half the ring triangles) — always use `radiusTop >= 0.025` or `CylinderGeometry(0.025, rBottom, h, segs)`.
   * **No `PointsMaterial`** under `OrthographicCamera` — use `THREE.InstancedMesh` for all particles/wisps/motes.
6. **Zero Runtime Shader Recompiles (Mobile WebGL):**
   * **Never toggle `.visible` on any `PointLight` or deferred VFX mesh** after construction. Keep them permanently `visible = true` and dormant via `intensity = 0`, `opacity = 0`, or zero-scale instance matrices.
   * **Always accept `{ useOwnLight?: boolean }`** on lit props so batched/mobile zones can omit per-prop `PointLight`s.
   * **Never mutate `material.needsUpdate = true`**, `transparent`, `blending`, `depthWrite`, or `vertexColors` inside `update()` / interaction callbacks.
   * **Pre-allocate** all VFX geometries, `InstancedMesh` buffers, and `Float32Array`s in the constructor.
7. **Lighting, Fog & Tone Mapping:**
   * Use `MeshStandardMaterial` (`roughness: 0.72–0.94` for stone/wood/foliage; `0.25–0.45` with `metalness: 0.35–0.75` for weathered bronze/brass).
   * Call `applyFogLightClearing(mat, strength)` (`src/assets/prefabs/MistField.ts`) on glowing/foreground materials.
   * Under `ACESFilmicToneMapping`, pair glowing opaque cores with a separate translucent outer aura so cores don't bleach flat white.
8. **Walkable / Launchable Interfaces:**
   * Climbable roofs and belfry decks must expose `getClimbSurfaceHeight(worldX: number, worldZ: number): number | null` (transformed cleanly into local rotated space, matching `DesertPlatform.ts`).
   * Launch pads must expose a `JumpPadTrigger`-compatible footprint (matching `PrismPad.ts`).
9. **Complete `dispose()`:** Dispose every owned `BufferGeometry`, `Material`, and `DataTexture` created by the prefab.
10. **Naming Rule:** All class names, variant names, and UI labels must be **English only** (no Japanese loanwords).

---

## 2. Shared Biome Color Palette (`valley` Theme)

| Material Role | Hex Range | Roughness / Metalness | Notes |
|---|---|---|---|
| Weathered Cedar Timber | `#6b5341` -> `#473629` | `0.86` / `0.02` | Darker damp grain near base, sun-bleached upper beams |
| Aged Roof Shingle / Tile | `#464d54` -> `#2f353b` | `0.82` / `0.06` | Cool slate-blue grey with mossy eaves (`#4e684c`) |
| Mossy Valley Stone | `#6f776e` -> `#4b5748` | `0.90` / `0.03` | Damp olive-moss base fading to warm grey crown |
| Live Spring Bamboo | `#6ea35a` -> `#48753c` | `0.68` / `0.04` | Vibrant segmented stalks with pale nodes (`#9bc47e`) |
| Weathered Bronze Bell | `#5d7263` -> `#8b7b56` | `0.38` / `0.68` | Verdigris patina accents with warm bronze rim |
| Warm Lantern Core | `#ffe08a` (emissive `#ffaa3b`) | `0.28` / `0.10` | Warm amber-gold contrasting the cool flooded valley |
| Spectral Memory Spirit | `#b6fff6` (emissive `#3ce6cc`) | `0.25` / `0.05` | Exact match to `KitsuneShrineMaiden.ts` |

---

## 3. Detailed Asset Specifications

### Asset 1: `WatchtowerBell.ts` (Signature Interactive Landmark)
* **Role:** Non-pavilion rural fire-watch / flood-warning belfry that triggers the drastic **Deep Tide Shift** (`-1.2 m`). Players must launch via a `BambooSpringArch` and **Lunar Glide** onto its upper deck to ring the bell.
* **Dimensions:** Footprint `1.8 × 1.8 m`; upper walkable deck at `y = 2.85 m` (`1.6 × 1.6 m` timber floor with low `0.38 m` slatted railing on 3 sides, open on `+Z` entry side); total roof peak height `y = 4.9 m`.
* **Geometry Composition (merged into 3 materials: Cedar Timber, Slate Shingle Roof, Weathered Bronze):**
  * **Base Plinth:** Stepped mossy stone foundation (`y = -0.05` to `0.35 m`) anchoring 4 slightly inward-tapering cedar corner posts (`0.13 m` square) braced by diagonal X-crossbeams.
  * **Climbable Deck:** Planked cedar platform at `y = 2.85 m` with beveled edge beams and partial wooden ladder rungs up one side (visual storytelling; deck is reached via Lunar Glide).
  * **Pitched Gable Roof:** Chunky overhanging eaves (`2.3 × 2.3 m`) with ridge cap beam (`y = 4.9 m`), subtle moss gradient along the lower eave trim.
  * **Hanging Bronze Bell (`bellPivot`):** Suspended at `y = 3.85 m` from the ridge crossbeam (`CylinderGeometry` flare + dome cap + striker clapper). Swings smoothly around X-axis when rung.
  * **Lock-State Indicator:** Small lantern-stone crest / bronze ring on the `+Z` beam that stays dim while locked and glows warm amber (`emissiveIntensity`) once all level lanterns are lit.
* **VFX & Lights (Pre-allocated, `visible = true` always):**
  * Optional permanent `PointLight` (`useOwnLight?: boolean`, warm bronze-amber `0xffc978`, `intensity = 0` when locked/dormant).
  * Expanding pale-teal shockwave ring mesh (`RingGeometry` / flattened torus at `y = 2.9 m`, `opacity = 0` when dormant) that sweeps outward when rung to signal Deep Tide Shift.
* **Required API:**
  * `getClimbSurfaceHeight(worldX, worldZ)` returning deck height (`2.85 m`) inside deck bounds.
  * `triggerRing()` (starts bell swing decay + shockwave ring pulse).
  * `update(dt, elapsed, isUnlocked)` + `dispose()`.

---

### Asset 2: `BambooSpringArch.ts` (Lunar Glide Jump-Boost Prefab)
* **Role:** Curved, springy green-bamboo footbridge/launch plank braced over mossy stone culverts. Catapults the Wanderer forward (`+Z`) and upward into a graceful arc; hugely amplified when **Lunar Glide** is active.
* **Dimensions:** Width `1.25 m`, length `2.4 m` along `Z`, arch apex at `y = 0.72 m`.
* **Geometry Composition (2 materials: Mossy Stone Culvert, Segmented Live Bamboo):**
  * **Stone Abutments:** Two low mossy stone culvert blocks at `z = -1.1 m` and `z = +1.1 m` (`-0.05` to `0.30 m`) with subtle bevels.
  * **Sprung Bamboo Deck (`plankGroup`):** 5 parallel arched bamboo poles (`TubeGeometry` or segmented curved cylinders) lashed together by 3 transverse rattan/hemp binding bands (`#c2a573`), with a subtle pale-gold painted arrow/chevron motif or wind-ribbon streamers at the `+Z` launch lip so direction is unmistakable in orthographic view.
* **Animation & VFX (Pre-allocated):**
  * `triggerLaunch()`: Compresses `plankGroup.scale.y` down (`0.78`) then springs back with damped sinusoidal bounce (`~0.55 s`).
  * Pre-allocated `InstancedMesh` (`12` tiny bamboo-leaf / pale-gold wind motes) bursting upward along `+Z` on launch (dormant via zero-scale matrices).
* **Required API:**
  * `JumpPadTrigger`-compatible launch zone (`radius` / oriented box) + `launchForwardDir` (`+Z` rotated by `yaw`) + `triggerLaunch()` + `update(dt, elapsed)` + `dispose()`.

---

### Asset 3: `SunkenFarmhouse.ts` (Rooftop-to-Rooftop Glide Architecture)
* **Role:** Half-submerged rural countryside cedar farmhouse whose sturdy pitched roof sits above high tide (`y = +0.36 m`), forming elevated rooftop stepping platforms for **Lunar Glide** traversal while its flooded porch/walls reveal lower details at **Deep Tide (`-1.2 m`)**.
* **Variants:** `'cottage'` (`4.2 × 3.2 m` footprint, roof ridge `y = 2.6 m`, flat/low-slope climbable eaves `y = 1.65–2.25 m`) and `'longhouse'` (`5.8 × 3.0 m` footprint, stepped twin-tier roof for chained glides).
* **Geometry Composition (3 materials: Cedar Timber & Plaster Walls, Slate Roof Shingles, Warm Shuttered Windows):**
  * Deep foundation skirt extending down to `y = -1.45 m` so the lower timber posts, stone plinth, and flooded porch look completely grounded even when Deep Tide drains the water to `-1.2 m`!
  * Thick overhanging shingle eaves with upturned corner trim, ridge beam, weathered sliding-door lattice panels, and subtle algae/waterline darkening around `y = 0.0–0.4 m` via vertex colors.
* **Required API:**
  * `getClimbSurfaceHeight(worldX, worldZ)` sampling the walkable roof planes (clamped cleanly so the Wanderer can land and walk across the roof and glide off the ridge).
  * `dispose()`.

---

### Asset 4: `ValleyLantern.ts` (Rural Stone Roadside Lantern)
* **Role:** Level lantern lit by the Wanderer to unlock each level's Watchtower Bell.
* **Dimensions:** `0.55 × 0.55 m` footprint, `1.45 m` tall.
* **Geometry Composition (2 materials: Mossy Valley Stone, Warm Amber Core):**
  * Chunky square-chamfered mossy pedestal (`y = -0.05` to `0.25 m`), slightly tapered octagonal shaft, carved rectangular firebox housing with 4 open corner pillars framing an inner glowing amber crystal/flame core (`OctahedronGeometry`), topped by a wide curved 4-sided stone cap (`CylinderGeometry(0.03, 0.42, 0.26, 4)` — no `radiusTop = 0`).
* **Lights & Fog:** Permanent `PointLight` (`{ useOwnLight?: boolean }`, `visible = true`, `intensity = 0` when unlit), `applyFogLightClearing(mat, 0.6)`.
* **Required API:** Matches `StoneLantern` / `MirrorLantern` (`update(dt, elapsed, isLit)`, `dispose()`).

---

### Asset 5: `ValleyShrine.ts` (Level 5 Regional Shrine)
* **Role:** Regional shrine (`shrineKind: 'valley'`) in Level 5 (`sunken_valley_heart`) where players offer soul-wisps to ascend to **Moon Level 4** and browse Valley Shrine offerings.
* **Dimensions:** `2.8 × 2.4 m` stone terrace dais, `3.6 m` tall, facing **`+Z`**.
* **Geometry Composition (3 materials: Mossy Valley Stone, Weathered Cedar, Moonlit Jade-Gold Accents):**
  * Two-stepped mossy stone platform (`y = -0.05` to `0.42 m`) with a recessed offering basin in front (`+Z`) holding gently glowing water.
  * Swept timber gable sanctuary framed by two gnarled miniature cedar posts, a braided rope-and-stone crescent emblem above the alcove, and a central moon-carved monolith that resonates when `moonLevel === 4`.
* **Lights & VFX:** Permanent `PointLight` (`useOwnLight?: boolean`, `visible = true`), pre-allocated `InstancedMesh` (`16` gently rising soul-wisp embers around the basin), `applyFogLightClearing`.
* **Required API:** Matches `ForestShrine` / `SaltShrine` (`update(dt, elapsed, isNight)`, `dispose()`).

---

### Asset 6: `ValleyDecor.ts` (Rural Props & 5 Collectible Artifacts)
Multi-variant factory exporting compact storytelling props (all `1–2` draw calls via `mergeGeometryParts`, grounded with `-0.04 m` burial, deep skirts where placed in floodable zones):
1. **`DriftingSatchel`** (`0.55 × 0.45 × 0.35 m`): Waterlogged woven bamboo rucksack/satchel with leather strap and slight bobbing animation (`update(elapsed)`) for the `openShallows` discovery hook.
2. **`RuralBusStop`** (`1.6 × 1.0 × 2.2 m`): Small leaning cedar shelter bench + round rusted-enamel timetable post (`CylinderGeometry` + flat disc) beside the flooded road.
3. **`UtilityPole`** (`0.45 × 0.45 × 4.4 m`): Slightly tilted weathered timber pole with 2 ceramic-insulator crossarms and a snapped slack cable stub (strong vertical countryside landmark).
4. **`StoneCulvert`** (`2.2 × 1.6 × 1.1 m`): Arched mossy stone irrigation drain wall bridging paddy dikes (extends to `y = -1.35 m` for Deep Tide).
5. **`TimberSluice`** (`3.2 × 1.6 × 2.6 m`): Heavy cedar floodgate frame with vertical wooden sluice boards, iron crank wheel, and half-submerged paddle wheel (slowly turns when Deep Tide drains).
6. **`ValleyArtifact` (5 Variants, `~0.45–0.65 m` on a small mossy stone/wood perch + subtle floating golden-teal glint ring):**
   * `riceBowl`: Cracked glazed clay rice bowl resting on a weathered cedar tray with bamboo chopsticks.
   * `rainCharm`: Tiny draped white-cloth weather charm hanging from a bent bamboo stake.
   * `chalkSlate`: Framed wooden school chalk slate leaning against a mossy brick with faint pale-chalk scribbles.
   * `pocketWatch`: Oversized-for-diorama open brass pocket watch (`0.35 m` readable glint) resting on a flat river stone, hands frozen at dusk.
   * `pocketConsole`: Chunky pastel-slate handheld retro game console (`0.38 × 0.24 × 0.08 m`) with recessed glowing teal LCD screen, D-pad cross, and two round buttons — unlocks **Pocket Console** in Customizations.

---

### Asset 7: `ValleyFlora.ts` & `PlaceholderValleyIsland.ts`
* **`ValleyFlora.ts`:**
  * `PaddyReeds` (clump of 10–14 tapered olive-green stalks merged into 1 draw call, gentle vertex/pivot wind sway).
  * `CedarTree` (tall slender countryside cedar, `3.6–5.2 m`, tiered dark-emerald foliage cones using `CylinderGeometry(0.03, ...)` with vertical vertex-color gradient, 2 draw calls).
  * `BambooCluster` (5–7 tall slender segmented green stalks `3.2–4.8 m` with sparse high-canopy leaf tufts).
  * `OrchardBlossom` (gnarled low orchard tree `2.8–3.5 m` with soft warm-ivory/pale-blush blossom clusters for Level 3's Old Schoolyard).
* **`PlaceholderValleyIsland.ts`:**
  * Distant low-poly terraced hillside silhouettes (`width 18–34 m`, `height 6–14 m`, `1` merged draw call per island, `vertexColors: true` fading from damp slate base `#4a554c` to misty cedar ridge `#6c7a6b` matching `terrainPainter.ts`'s `'valley'` palette). Includes optional tiny distant ridge-line Watchtower silhouette on 1 variant for directional look-ahead storytelling.

---

### Asset 8: `src/entities/ValleyMemoryApparition.ts` (Spectral Memory Vignette)
* **Role:** Reusable in-world 3D apparition played whenever the player inspects one of the 5 `ValleyArtifact`s, visually matching `src/entities/KitsuneShrineMaiden.ts`.
* **Material & Visual Spec (exact match to `KitsuneShrineMaiden.ts`):**
  * Primary spirit material: `MeshStandardMaterial({ color: 0xb6fff6, emissive: 0x3ce6cc, emissiveIntensity: 1.15, transparent: true, opacity: 0, roughness: 0.25, metalness: 0.05, depthWrite: false })`.
  * Rotating ground spirit seal: concentric outer & inner rings (`RingGeometry`, `MeshBasicMaterial({ color: 0x8ef5e8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })`).
  * Orbiting spirit wisps: pre-allocated `InstancedMesh` (`12` small `OctahedronGeometry(0.06, 0)` motes, dormant via zero-scale matrices).
  * Permanent dormant `PointLight` (`0x62f2dd`, `visible = true`, `intensity = 0` when inactive).
* **5 Lightweight Silhouette Vignettes (swapped via pre-built child groups scaled `0.0001` when inactive — zero `.visible` toggles!):**
  1. `riceBowl`: Seated spectral farmer silhouette lifting a steaming tea cup.
  2. `rainCharm`: Small child silhouette gazing upward under a spectral umbrella/eave.
  3. `chalkSlate`: Child kneeling beside a glowing chalk drawing on the ground seal.
  4. `pocketWatch`: Mill keeper silhouette checking a held watch and looking toward the horizon.
  5. `pocketConsole`: Two seated friend silhouettes leaning close together over a tiny glowing handheld screen.
* **Lifecycle:** Permanently mounted in `scene` at boot (`visible = true`, `scale.setScalar(0.0001)`, `opacity = 0`) so shaders compile once with zero mid-gameplay hitching. `playAt(variant, x, y, z, yaw)` runs a smooth `~5.5 s` fade-in -> gentle animated pose -> fade-out while the Field Journal vignette displays.
