# Glass Flats & Moon Level 3 (Stage 2)

**Status:** implemented · **Updated:** 2026-12-04 · [GDD](../../GDD.md)

Stage 2 expands LowTide beyond Coral Isle into **Glass Flats**, a three-zone expanse of pearlescent salt-flats, reflective tidepools, and mirage causeways accessible only with **Moon Level 2**, culminating in **Moon Level 3** ascension and **Lunar Glide**. Serves all three GDD pillars while preserving cozy, non-combat traversal.

Related technical guide for implementing Stage 2's 3D assets: [3D Modeling & Prefab Style Guide](../../3D_MODELING_STYLE_GUIDE.md).

---

## 1. World Position & Entry Gate

```text
coral_isle_inner_woods ("Coral Isle Inner Woods")
  │  ⇄
Coral Isle Threshold Area (new departure zone after Inner Woods)
  │  [Weathered Torii Gate] -> strips permanent Water-Walk & raises tide
  │  (Open deep-water channel — requires Moon Lv2 Lunar Tidewalk to cross)
  ▼
1. glass_flats_shoal      ("Salt Shoal Approach")
  │  ⇄
2. glass_flats_basin      ("Starlight Mirror Basin" — hub + Shrine)
  │  ⇄  (Capstone Mirror Gate — opens when all Glass Flats Mirror Lanterns are lit)
3. glass_flats_zenith     ("Lunar Observatory / Zenith Spire" — Lunar Shard altar)
```

* **Departure from Coral Isle (Torii + Moon Lv2 Gate):** The threshold zone (`coral_isle_threshold`, authored as custom JSON) connects directly off `coral_isle_inner_woods`. Inside this area, players pass through a **Weathered Torii Gate** (`variant: 'Weathered'`, reusing the `placedProps.ts` siphon sequence) to strip any active Water-Walk blessing, requiring **Moon Level 2 (`Lunar Tidewalk`)** to walk across the water channel into `glass_flats_shoal` (the first zone of Glass Flats).
* **Terrain Theme (`saltflats`):** `'saltflats'` in `TerrainTheme` (`src/zones/ZoneTypes.ts`), `makeBaseHeight()` (`src/zones/customZone.ts`), and `src/assets/textures/terrainPainter.ts` — pale pearlescent salt-crust terraces, shallow mirror pools, and crisp high-contrast silhouettes for wisps, Sunmotes, and Starlight.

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

### 3.3 New Signature Prefabs (`src/assets/prefabs/` — Built)
1. `MirrorLantern.ts` — Stage 2 lantern variant (faceted salt-crystal housing + lunar core glow, permanent `PointLight`).
2. `TidepoolMirror.ts` — Salt-crystal basin pedestal with reflective surface & shimmer ring; resets Tidewalk/Glide cooldowns on touch/interact.
3. `MirageBridge.ts` — Translucent starlight/glass walkway with walkable `getClimbSurfaceHeight` only when its tide + lantern condition is satisfied.
4. `CrystalSpire.ts` — Clustered salt-crystal spires and natural arches framing cliff drop-offs for **Lunar Glide**.
5. `ZenithAltar.ts` — Peak sanctuary dais holding the collectible **1 Lunar Shard** (gated behind lighting all Glass Flats Mirror Lanterns).
6. `MirrorGate.ts` — Capstone archway with dissolving seal veil for `glass_flats_zenith`.
7. `SaltFlora.ts` — `CrystalReeds`, `SaltTuft`, and `SeaGlass` ground dressing for `saltflats`.
8. `PrismPad.ts` — Stage 2 crystalline bounce pad (`JumpPadTrigger`-compatible).
9. `GlassKalimba.ts` — World pickup pedestal + `buildHeldGlassKalimba()` for `WandererRig.ts`.
10. `ScryingCrystal.ts` — Framed `16:9` screen-sharing monolith with dual-layer `VideoTexture` overlay.
11. `src/entities/wanderer/hair/crescentCrownHair.ts` — Shrine headpiece matching `WandererRig`'s head ellipsoid.

### 3.4 Multiplayer Screen-Sharing (`ScryingCrystal`)
* **Transport:** `ScreenShareManager` (`src/net/screenShare.ts`) reuses the existing WebRTC `rtc_signal` relay in `src/net/roomClient.ts` and `workers/room/src/index.ts` (tagged with `channel: 'screen'` so it never collides with `VoiceChatManager` in `src/net/voiceChat.ts`).
* **Behavior:** One presenter per crystal shares via `navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 24, max: 30 } }, audio: false })`; viewers in the same room receive a shared `THREE.VideoTexture` bound to `ScryingCrystal.setScreenTexture(...)` plus a modal preview with optional fullscreen expansion. (iOS Safari viewers can watch even where screen-capture broadcast is unavailable.)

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

## 7. Phased Implementation Plan

Detailed phase-by-phase breakdown, file list, and verification gates live in [implementation-plan.md](implementation-plan.md).
