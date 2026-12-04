# Glass Flats & Moon Level 3 (Stage 2)

**Status:** designed · **Updated:** 2026-12-04 · [GDD](../../GDD.md)

Stage 2 expands LowTide beyond Coral Isle into **Glass Flats**, a three-zone expanse of pearlescent salt-flats, reflective tidepools, and mirage causeways accessible only with **Moon Level 2**, culminating in **Moon Level 3** ascension and **Lunar Glide**. Serves all three GDD pillars while preserving cozy, non-combat traversal.

Related technical guide for implementing Stage 2's 3D assets: [3D Modeling & Prefab Style Guide](../../3D_MODELING_STYLE_GUIDE.md).

---

## 1. World Position & Entry Gate

```text
Coral Isle Beach / Innermost Woods
  │  (Deep-water sea-causeway — requires Moon Lv2 Lunar Tidewalk)
  ▼
1. glass_flats_shoal      ("Salt Shoal Approach")
  │  ⇄
2. glass_flats_basin      ("Starlight Mirror Basin" — hub + Shrine)
  │  ⇄  (Capstone Mirror Gate — opens when all Glass Flats Mirror Lanterns are lit)
3. glass_flats_zenith     ("Lunar Observatory / Zenith Spire" — Lunar Shard altar)
```

* **Departure from Coral Isle:** A broken sea-causeway / deep channel off `coral_isle_beach` (or `coral_isle_innermost_woods`) bridges to `glass_flats_shoal`. Crossing it requires **Moon Level 2 (`Lunar Tidewalk`)**, giving Coral Isle's 12-wisp Kitsune ascension an immediate progression payoff.
* **Terrain Theme (`saltflats`):** Add `'saltflats'` to `TerrainTheme` in `src/zones/ZoneTypes.ts` and `makeBaseHeight()` / `terrainPainter.ts` in `src/zones/customZone.ts` — pale pearlescent salt-crust terraces, shallow mirror pools, and crisp high-contrast silhouettes for wisps, Sunmotes, and Starlight.

---

## 2. Zone Breakdown

| Zone ID | Display Name | Role | Key Landmarks & Props |
|---|---|---|---|
| `glass_flats_shoal` | Salt Shoal Approach | Entry & tutorial | Arrival landing, first **Mirror Lanterns**, **Tidepool Mirror Brazier** tutorial, introductory **Mirage Bridge**, Field Journal Moments |
| `glass_flats_basin` | Starlight Mirror Basin | Stage 2 hub | Mirror/Forest Shrine, diverging mirage islets, **Tidepool Mirrors**, **Wisps**, Sunmote & Starlight `resourceSpot`s, world-pickup **Glass Kalimba**, Field Journal Moments |
| `glass_flats_zenith` | Lunar Observatory / Zenith Spire | Capstone trial | **Capstone Mirror Gate** (locked until all Glass Flats Mirror Lanterns are lit), multi-step Mirage-Tide + Tidepool Mirror crossing, final **Wisps**, peak **Zenith Altar** holding the **1 Lunar Shard** |

---

## 3. Evolving Environmental Mechanics

### 3.1 Mirage & Tidal Reflection Paths (`MirageBridge`)
* **Rule:** At high tide, the salt-flats turn into a vast reflective mirror; hidden starlight/glass causeways (`MirageBridge`) remain translucent and non-walkable until **both** their required tide state (`High` or `Low` via `Lunar Tide Shift`) and nearby **Mirror Lanterns** are aligned.
* **Stakes without combat:** Misstepping off a fading mirage bridge or letting `Lunar Tidewalk` expire over deep water triggers the existing Moon Drown/Revive safety loop (`MOON_REVIVE_WINDOW_MS`, `3` Sunmotes or `1` Starlight).

### 3.2 Tidewalk Recharge (`TidepoolMirror` Brazier)
* Because `MOON_WATERWALK_DURATION_MS` is `60 s` against a `5 min` cooldown (`MOON_WATERWALK_COOLDOWN_MS`), long multi-islet crossings would stall if players had to wait out the full cooldown.
* **Rule:** Ancient **Tidepool Mirror Braziers** (salt-crystal Moon pedestals) sit on key islets across all three Glass Flats zones. Touching or interacting with one immediately **resets `moonWaterWalkCooldownUntilMs` to `0`** and **restores full `Lunar Tidewalk` duration** (and once Moon Lv3 is unlocked, resets `Lunar Glide` cooldown as well).

### 3.3 New Signature Prefabs (`src/assets/prefabs/`)
1. `MirrorLantern.ts` — Stage 2 lantern variant (faceted salt-crystal housing + cool lunar/warm core glow, pooled/permanent `PointLight`).
2. `TidepoolMirror.ts` — Salt-crystal basin pedestal with reflective surface & shimmer ring; resets Tidewalk/Glide cooldowns on touch/interact.
3. `MirageBridge.ts` — Translucent starlight/glass walkway with walkable `getClimbSurfaceHeight` only when its tide + lantern condition is satisfied.
4. `CrystalSpire.ts` — Clustered salt-crystal spires and natural arches framing cliff drop-offs for **Lunar Glide**.
5. `ZenithAltar.ts` — Peak sanctuary dais holding the collectible **1 Lunar Shard** (gated behind lighting all Glass Flats Mirror Lanterns).

*(Additional decorative props like salt-flora, reeds, or crystal clusters can be added following the [3D Modeling & Prefab Style Guide](../../3D_MODELING_STYLE_GUIDE.md).)*

---

## 4. Counters, Collectibles & Economy

| Counter / Resource | Where Tracked | Stage 2 Behavior & Rule |
|---|---|---|
| **Sunmotes & Starlight** | Top-right HUD (`#sunmote-count`, `#starlight-count`) | Unchanged on top-right HUD; continue spawning strictly from `resourceCells` and `resourceSpot`s in Glass Flats |
| **Mirror Lanterns** | Floating `#lantern-tracker` (auto-switches inside Glass Flats) | Shared total across the 3 Glass Flats zones (e.g. `12`: `3 + 5 + 4` or `4 + 4 + 4`). Lighting all opens the **Capstone Mirror Gate** in Zenith Spire and unlocks Glass Flats waypoints on the **Pavilion Wayfinder Map** |
| **Stage 2 Wisps** | `MoonDrawer` & `ShrineModal` (Stage-aware once `moonLevel >= 2`) | Spirits of the dead (`ForestWispSystem` instances across the 3 Glass Flats zones, e.g. `12` total). Carried and offered at a Shrine at night |
| **Lunar Shard (`0 / 1`)** | `MoonDrawer` & `ShrineModal` Moon card (`0 / 1` slot) | Single unique relic on the **Zenith Altar**, reachable only after lighting all Glass Flats Mirror Lanterns and clearing the Zenith Spire mirage-tide trial |
| **Field Journal Moments** | `FieldJournal` | `3–4` Moments per Glass Flats zone (`+1` Sunmote each, `+1` Starlight per completed zone) |

---

## 5. Moon Level 3 Ascension & Abilities

### 5.1 Ascension Ceremony
* **Requirements:**
  1. `moonLevel === 2`
  2. All Glass Flats **Wisps** offered at a Shrine (`glassFlatsOfferedWisps >= MOON_LV3_WISP_COST`)
  3. **1 Lunar Shard** claimed from the Zenith Spire peak (`lunarShardCollected === true`)
  4. **Nighttime** (or `isNightNow()`) when praying at a Forest/Mirror Shrine
* **Cinematic:** `KitsuneShrineMaiden` materializes beside the Shrine for the Level 3 Ascension sequence (reusing `CinematicDirector`), upgrading `moonLevel` to `3` and persisting in `localStorage` (`lowtide_cozy_save_v2`).

### 5.2 Moon Level 3 Rewards
1. **Active Ability — `Lunar Glide` (`MoonAbilityKind = 'tide' | 'tidewalk' | 'glide'`):**
   * **Activation:** Timed Moon blessing from `MoonDrawer` (or hotkey), `45 s` duration / `2 min` cooldown (also resettable by `TidepoolMirror` braziers).
   * **Movement Physics (`Wanderer.ts`):** Envelops the Wanderer in low-gravity moonlight (`fallGravity` and `riseGravity` scaled down in `JumpArcState`), granting slow buoyant float-glide off elevated salt-cliffs and Bell Jellyfish / crystal pads, boosted surface & air skim speed with luminous star-ripples, and a gentle moon-hop trigger (`Space` / mobile hop control while Glide is active).
2. **Passive 1 — `Tidewalk Mastery`:** Permanently reduces `Lunar Tidewalk` base cooldown (e.g. from `5 min` to `2 min 30 s`).
3. **Passive 2 — `Nocturnal Resonance` (Moonlight Veil):** Allows night-gated world interactions, nocturnal mirage bridges, and Shrine Moon offerings to activate at any time of day **except** Starlight resource spawns (natural Starlight still spawns only during the diurnal `night` phase to preserve the Starlight economy).

---

## 6. Stage 2 Shrine Offerings & Instrument

Extend `INSTRUMENTS` and `SHRINE_CATALOG` in `src/assets/palettes/cosmetics.ts`:

* **World-Found Instrument:** **Glass Kalimba** (`glassKalimba`, found floating on a mirage islet in `glass_flats_basin`) — crystalline tine synthesis preset in `AudioEngine.ts`.
* **Shrine Appearance (`category: 'appearance'`):**
  * **Crescent Crown / Starlight Halo** (hairstyle/headpiece in `src/entities/wanderer/hair/`, bought with Sunmotes/Starlight)
  * **Salt-Frost Cloak** (new `CloakId` dye unlocked at the Shrine)
* **Shrine Blessing (`category: 'blessings'`):**
  * **Still Mirror** (`15 min` duration, costs Starlight): Calms water ripples/rain glare across Glass Flats and renders faint starlight guide-tracers along unlit/unaligned `MirageBridge` paths.

---

## 7. Implementation Roadmap (for Executing Agent)

1. **Core State & Save Schema (`src/main.ts`, `src/assets/palettes/cosmetics.ts`):**
   * Widen `moonLevel` to `1 | 2 | 3`; add `glassFlatsTeleportUnlocked`, `glassFlatsOfferedWisps`, `lunarShardCollected`, `moonGlideUntilMs`, `moonGlideCooldownUntilMs`, `stillMirrorUntilMs`.
   * Add `MOON_LV3_WISP_COST`, `MOON_GLIDE_DURATION_MS`, `MOON_GLIDE_COOLDOWN_MS`, `MOON_LV3_TIDEWALK_COOLDOWN_MS`, `STILL_MIRROR_BLESSING_ID`, and Stage 2 catalog specs.
2. **Terrain & Prefabs (`src/zones/ZoneTypes.ts`, `src/zones/customZone.ts`, `src/assets/prefabs/*`, `src/zones/placedProps.ts`):**
   * Add `'saltflats'` theme to `TerrainTheme`, `makeBaseHeight()`, and `terrainPainter.ts`.
   * Build `MirrorLantern`, `TidepoolMirror`, `MirageBridge`, `CrystalSpire`, `ZenithAltar` (plus `GlassKalimba`) and register them in `PREFAB_CATALOG` + `createPlacedProp`.
3. **Movement & Moon VFX (`src/entities/Wanderer.ts`, `src/entities/MoonGuideWisp.ts`, `src/environment/AudioEngine.ts`):**
   * Add low-gravity `Lunar Glide` state & gentle moon-hop to `Wanderer.ts`.
   * Extend `MoonAbilityKind` with `'glide'` in `MoonGuideWisp.ts` using pre-allocated dormant VFX pools.
   * Add Glass Kalimba synth voice & Lunar Glide / Tidepool Mirror SFX in `AudioEngine.ts`.
4. **UI & Quests (`src/ui/MoonDrawer.ts`, `src/ui/ShrineModal.ts`, `src/ui/HudController.ts`, `src/core/QuestSystem.ts`):**
   * Make `MoonDrawer` & `ShrineModal` stage-aware (`Lv1 -> Lv2` vs `Lv2 -> Lv3` showing Glass Flats Wisps + `0 / 1` Lunar Shard) and add the `Lunar Glide` button.
   * Switch `#lantern-tracker` to Glass Flats Mirror Lanterns inside Glass Flats zones and add Stage 2 quest definitions in `QuestSystem.ts`.
5. **Zone Authoring (`src/zones/custom/glass_flats_*.json` + Coral Isle link):**
   * Sculpt and populate `glass_flats_shoal`, `glass_flats_basin`, and `glass_flats_zenith` in `SceneEditor`, and paint the Tidewalk crossing transition from Coral Isle.
6. **Verification Gates:**
   * `npm run build` (`tsc && vite build`, exit code `0`).
   * Production editor-exclusion check (`! grep -rnE "lt-editor|SceneEditor|EditorViewport|TransformControls|OrbitControls|__editor/|lowtide_editor_resume" dist/`).
   * `python3 ~/.gemini/config/skills/game-docs/scripts/check_docs.py docs` (and update statuses to `in progress` / `implemented` as code lands).
