# The Sunken Valley & Moon Level 4 (Stage 3 / Area 4)

**Status:** idea · **Updated:** 2026-12-08 · [GDD](../../GDD.md)

Area 4 expands LowTide southward from **Open Shallows** into **The Sunken Valley** — a submerged rural countryside of terraced rice paddies, half-drowned cedar farmhouses, stone canals, an overgrown schoolyard, and mossy floodwalls. Rather than teleporting players or using artificial barriers, the southern current naturally gates progression through wide sea-stack gaps and elevated **Watchtower Bells** that require **Moon Level 3's Lunar Glide** and **Springy Bamboo Arches**. Across **9 compact fixed-camera zones** (5 descending levels), players trigger drastic **Deep Tide Shifts** (`-1.2 m`), uncover **5 everyday artifacts** paired with spectral memory apparitions, unlock a mid-valley **Teleportation Pavilion** (Level 3), and reach the **Valley Shrine** (Level 5) to claim **Moon Level 4**.

Related technical guide for implementing Area 4's procedural 3D assets: [3D Modeling & Prefab Style Guide](../../3D_MODELING_STYLE_GUIDE.md).

---

## 1. World Position, Natural Gating & Topology

```text
openShallows ("Open Shallows" — snagged bamboo satchel + visible southern current)
  │  ⇄  (Southward sea edge — no invisible wall; terrain naturally requires Lunar Glide)
1. southern_current       ("Southern Current" — wide sea-stack & broken embankment gaps for Lunar Glide)
  │  ⇄
2. valley_bell_islet      ("Bell Islet" — Watchtower Bell 0, unlocked immediately; Bamboo Arch + Glide to deck)
  │  ▼  [Ring Bell 0 -> Deep Tide (-1.2 m) exposes submerged paddy causeway]
  │
  ├─ Level 1 (Shared Lantern Lock -> Watchtower Bell 1)
  │   3. sunken_paddies       ("Flooded Paddies" — stepped dikes, Bamboo Arches, Artifact 1, Lanterns, Wisps)
  │   4. sunken_village_edge  ("Village Edge" — rural bus stop, leaning poles, Lanterns, Watchtower Bell 1)
  │        ▼  [Light all Level 1 lanterns -> Ring Bell 1 -> Deep Tide exposes hamlet lanes]
  │
  ├─ Level 2 (Shared Lantern Lock -> Watchtower Bell 2)
  │   5. sunken_hamlet        ("Rooftop Hamlet" — cedar farmhouses, rooftop-to-rooftop Glide, Artifact 2, Lanterns)
  │   6. sunken_canal         ("Old Canal" — stone culverts, broken arch bridge, Lanterns, Watchtower Bell 2)
  │        ▼  [Light all Level 2 lanterns -> Ring Bell 2 -> Deep Tide exposes schoolyard road]
  │
  ├─ Level 3 (Mid-Valley Waypoint + Lantern Lock -> Watchtower Bell 3)
  │   7. sunken_schoolyard    ("Old Schoolyard & Orchard" — Teleportation Pavilion, Artifact 3, Lanterns, Bell 3)
  │        ▼  [Light Level 3 lanterns -> Ring Bell 3 -> Deep Tide exposes floodwalls]
  │
  ├─ Level 4 (Shared Lantern Lock -> Watchtower Bell 4)
  │   8. sunken_sluice        ("Valley Sluice" — timber mill, stone floodgates, Artifact 4, Lanterns, Wisps)
  │   9. sunken_cedar_ridge   ("Cedar Ridge" — mossy steps, roadside markers, Lanterns, Watchtower Bell 4)
  │        ▼  [Light all Level 4 lanterns -> Ring Bell 4 -> Deep Tide exposes valley basin floor]
  │
  └─ Level 5 (Finale & Moon Level 4 Ascension)
     (Integrated finale in 9b / dedicated 10th zone `sunken_valley_heart` — "Heart of the Valley":
      final Lanterns, Watchtower Bell 5, Artifact 5 Pocket Console, and the Valley Shrine)
```

*(Note: `southern_current` + `valley_bell_islet` + 7 valley zones across Levels 1–5 = **9 zones** if `valley_bell_islet` doubles as the high crest of `sunken_paddies`, or **10 zones** if `valley_bell_islet` is standalone. Final zone count locks during Phase 2 blockout while keeping every zone strictly inside `|x| ≤ 11.5`, `|z| ≤ 11.5`.)*

* **Discovery Hook (`openShallows`):** A waterlogged woven bamboo satchel/rucksack snagged on a southern boulder beside a subtle animated current trail streaming from the south boundary. Inspecting it starts the Sunken Valley quest arc without blocking earlier players from swimming down to explore.
* **Natural Lunar Glide Gating:** `southern_current` spaces its sea-stacks and broken stone embankments just beyond normal jump/walk reach, so players without Moon Lv3 can see the distant Watchtower Bell silhouette and naturally realize they need Lunar Glide's extended jump range and slow-gravity fall.
* **Fixed-Camera & Ecological Rules:** Every playable landmass, rooftop, Bamboo Arch landing, lantern, artifact, and exit stays strictly inside `|x| ≤ 11.5`, `|z| ≤ 11.5`. Coastlines use organic harmonic curves, terraced slopes, and `PlaceholderValleyIsland` horizon silhouettes fore and aft (no Japanese loanwords in any zone, prop, or UI label).
* **Terrain Theme (`valley`):** New `'valley'` theme in `TerrainTheme`, `makeBaseHeight()`, and `terrainPainter.ts` — muted mossy slate, damp earthen paddy mud, sun-washed cedar/straw accents, and deep teal-emerald sunken water below `0.0 m`.

---

## 2. Deep Tide Shift & Multiplayer Sync

### 2.1 Three-State Live Tide (`TideSystem.ts`)
* Extend `TideSystem` from binary (`high` / `low`) to a 3-state model:
  * **`'high'` (`+0.36 m`):** Default flooded state; submerged causeways, lower paddy floors, and canal underpasses lie underwater.
  * **`'low'` (`0.0 m`):** Standard low tide toggled by Terrace/Coral/Glass pavilions and Moon Lv2–Lv3 Tide Shift.
  * **`'deep'` (`-1.2 m`):** Drastic **Deep Tide** triggered initially only by **Watchtower Bells** in The Sunken Valley, exposing submerged valley floors, culverts, lower lanterns, and exits to the next level.
* **Room-Shared Temporary Deep Tide (D-009):**
  * Ringing an unlocked Watchtower Bell shifts the live tide to `'deep'` for the player and synced friends in the same `IslandRoom` (`world_tide` extended with `tideLevel?: 'high' | 'low' | 'deep'`, keeping `highTide: boolean` for backward compatibility).
  * Deep Tide is temporary/live (reverts to `'high'` if someone toggles normal tide or leaves/reloads).
  * Completing a level's lantern set **permanently unlocks** that level's Watchtower Bell in the player's save (`unlockedValleyBells: string[]`), removing its lantern requirement for future rings.
  * Moon Lv2/Lv3 Tide Shift only cycles `'high' <-> 'low'` and cannot reach `'deep'`. Once **Moon Lv4** is claimed, Moon Tide Shift cycles all three states (`'high' -> 'low' -> 'deep'`) anywhere without needing a bell.

---

## 3. Signature Mechanics & Procedural Prefabs

1. **Watchtower Bell (`WatchtowerBell.ts`):** Tall, weathered cedar fire-watch / flood-warning belfry with a pitched shingle roof, slatted lookout frame, and hanging bronze warning bell (distinct from Tea Pavilions). Its upper bell platform is elevated (`~2.8–3.2 m`) so players must launch via a **Springy Bamboo Arch** and **Lunar Glide** onto the deck.
2. **Springy Bamboo Arch (`BambooSpringArch.ts`):** Curved green-bamboo launch plank braced over mossy stone culverts (`JumpPadTrigger`-compatible). Catapults the Wanderer forward and upward along a readable arc; when **Lunar Glide** is active, the reduced gravity dramatically extends horizontal carry onto rooftops, dikes, and Watchtower Bell decks.
3. **Flooded Rural Architecture & Landmarks:**
   * **Sunken Farmhouse (`SunkenFarmhouse.ts`):** Half-submerged cedar countryside home with sloped tiled/shingled eaves exposing climbable rooftops (`getClimbSurfaceHeight`) for rooftop-to-rooftop Lunar Glide routes.
   * **Valley Lantern (`ValleyLantern.ts`):** Mossy rural stone roadside lantern with warm amber-gold core (permanent dormant `PointLight`, `{ useOwnLight?: boolean }`, `applyFogLightClearing`).
   * **Valley Shrine (`ValleyShrine.ts`):** Moss-draped hillside stone-and-cedar regional shrine in Level 5 (`shrineKind: 'valley'`) for Moon Lv4 ascension and Sunmote/Starlight offerings using the same soul-wisps.
   * **Level 3 Teleportation Pavilion:** Standard Tea Pavilion placed in `sunken_schoolyard`, unlocked once Level 3 is reached so players can fast-travel directly to the valley midpoint via the Wayfinder Map.
   * **Rural Dressing (`ValleyDecor.ts` & `ValleyFlora.ts`):** Weathered rural bus stop, leaning wooden utility poles, stone drainage culverts, wooden irrigation sluice/waterwheel, rice-paddy reeds, cedar/bamboo groves, and `PlaceholderValleyIsland.ts` distant terraced hills.

---

## 4. Five Valley Artifacts, Spectral Memories & Pocket Console

One physical rural artifact is tucked into an optional, Lunar-Glide-reachable nook in each of the 5 levels (`5` total). Inspecting an artifact logs it in the **Field Journal** and plays a brief in-world **Spectral Memory Apparition** (`ValleyMemoryApparition.ts`) rendered in the same greenish-blue translucent spirit material (`color: 0xb6fff6`, `emissive: 0x3ce6cc`), rotating ground spirit seal, and orbiting `InstancedMesh` wisps as `KitsuneShrineMaiden.ts` — showing quiet everyday life before the flood without spoiling the fallen-moon origin lore:

| Level | Artifact | Everyday Vignette (No Lore Spoilers) | Special Unlock |
|---|---|---|---|
| **Level 1** | Cracked Clay Rice Bowl | A farmer resting on a paddy dike after a long rain, sharing warm tea | Field Journal entry |
| **Level 2** | Hand-Painted Cloth Rain Charm | Hanging from a farmhouse eave as children watch clouds drift over the canal | Field Journal entry |
| **Level 3** | Weathered School Chalk Slate | Quiet afternoon doodles left on a courtyard bench beside blossoming orchard trees | Field Journal entry |
| **Level 4** | Stopped Brass Pocket Watch | A mill keeper checking the dusk hour beside the turning timber sluice | Field Journal entry |
| **Level 5** | **Pocket Game Console** | Two friends huddled under a cedar roof trading high scores by lantern light | Field Journal entry + unlocks **Pocket Console** in **Customizations** menu |

* **Pocket Console (Customizations Menu):** Once Artifact 5 is found, a **Pocket Console** entry appears inside `UnifiedMenu`'s Customizations tab. Clicking it opens a clean retro-glass console overlay displaying a `"No games yet"` / empty cartridge state, ready for cozy minigames to be plugged in later.

---

## 5. Moon Level 4 Ascension & Ability Tuning

* **Requirements at the Level 5 Valley Shrine:**
  1. `moonLevel === 3`
  2. All Sunken Valley **Wisps** (lingering souls, using the existing `ForestWispSystem` currency) offered at the Valley Shrine (`valleyOfferedWisps >= MOON_LV4_WISP_COST`, e.g. `12`)
  3. Level 5 lanterns lit and final Watchtower Bell rung
* **Moon Level 4 Rewards (`src/assets/palettes/cosmetics.ts` & `src/main.ts`):**
  * **Upgraded Moon Tide Shift:** Unlocks `'deep'` (`-1.2 m`) in the Moon's Tide Shift cycle anywhere + reduces cooldown to **`10 s`** (`MOON_LV4_TIDE_COOLDOWN_MS = 10_000`, down from `1:30`).
  * **Tidewalker Mastery:** Reduces cooldown to **`1:00`** (`MOON_LV4_TIDEWALK_COOLDOWN_MS = 60_000`, down from `1:30`; duration stays `1:00`).
  * **Extended Lunar Glide:** Reduces cooldown to **`1:30`** (`MOON_LV4_GLIDE_COOLDOWN_MS = 90_000`, down from `2:00`) and extends active duration to **`1:00`** (`MOON_LV4_GLIDE_DURATION_MS = 60_000`, up from `45 s`).
  * **Moon Ability VFX:** Extend `MoonGuideWisp.triggerAbilityEffect` with a deeper low-tide wave ring for `'deep'` tide shifts (pre-allocated mesh, zero runtime `.visible` toggles).

---

## 6. Audio, UI & Performance Constraints

* **Procedural Web Audio (`AudioEngine.ts`):** Zero external audio files. Add a resonant hollow-bronze **Watchtower Bell** chime (distinct deeper fundamental + metallic overtones than the Tea Pavilion bell), a woody flexible **Bamboo Spring Arch** *twang-whoosh*, a deep rushing **Drain/Deep Tide** low-pass filtered water swell, and a gentle spectral shimmer for **Valley Memory Apparitions** — all routed through the shared `DynamicsCompressorNode` with pre-baked buffers/polyphony caps.
* **Mobile GPU Discipline:** Keep all `PointLight`s and deferred VFX meshes permanently `visible = true` (`intensity = 0` / `opacity = 0` / zero-scale matrices), pass `{ useOwnLight?: boolean }` on all multi-instance props, merge static parts with `mergeGeometryParts()`, avoid `ConeGeometry(0, ...)` and `PointsMaterial`, and dispose all resources cleanly on zone unload.
* **Multiplayer Worker:** Updating `world_tide` in `workers/room/src/index.ts` requires `cd workers/room && npm run typecheck && npx wrangler deploy` so the live Cloudflare Worker matches the client.
