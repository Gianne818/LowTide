# Glass Flats & Moon Level 3 (Stage 2)

**Status:** implemented · **Updated:** 2026-12-04 · [GDD](../../GDD.md)

Stage 2 expands LowTide beyond Coral Isle through a natural **Coral Isle Threshold** funnel beach, across **Outer Glass Shallows**, onto **Glass Flats Arrival Beach**, and into **Glass Flats** — a hub-and-spoke expanse of five compact `saltflats` zones (eight compact Stage 2 zones total) designed with organic coastlines, natural continuing exit corridors, and `±11.5m` fixed-camera framing (`0.9x`–`1.0x` zoom, motion-sickness safe), culminating in **Moon Level 3** ascension and **Lunar Glide**. Serves all three GDD pillars while preserving cozy, non-combat traversal.

Related technical guide for implementing Stage 2's 3D assets: [3D Modeling & Prefab Style Guide](../../3D_MODELING_STYLE_GUIDE.md).

---

## 1. World Position & Entry Gate

```text
coral_isle_inner_woods ("Coral Isle Inner Woods" — open north-center glade gap)
  │  ⇄
coral_isle_threshold ("Coral Isle Threshold" — crescent beach + rocky funnel wall)
  │  [Weathered Torii Gate] -> strips permanent Water-Walk & raises tide
  ▼  (Northern beach into deep sea — requires Moon Lv2 Lunar Tidewalk)
glass_flats_shallows ("Outer Glass Shallows" — deep water + midway TidepoolMirror reef)
  │  ⇄  (Distant island on the northern horizon)
glass_flats_beach ("Glass Flats Arrival Beach" — sandy cove -> framed salt-crystal arch trail)
  │  ⇄
1. glass_flats_shoal      ("Salt Shoal Approach" — 2 Lanterns · 2 Wisps · Pavilion)
  │  ⇄
2. glass_flats_basin      ("Starlight Mirror Basin" — hub · Shrine · ScryingCrystal · Kalimba · 2 Lanterns · 2 Wisps · Pavilion)
  ├── West  ⇄ 3. glass_flats_west_wing  ("Mirror Basin — West Wing" — High-Tide Mirage Wing · 3 Lanterns · 3 Wisps)
  ├── East  ⇄ 4. glass_flats_east_wing  ("Mirror Basin — East Wing" — Low-Tide & Prism Wing · 3 Lanterns · 3 Wisps)
  └── North ⇄ 5. glass_flats_zenith     ("Zenith Spire" — MirrorGate · ZenithAltar + Lunar Shard · 2 Lanterns · 2 Wisps · Pavilion)
```

* **Departure from Coral Isle (Torii + Moon Lv2 Sea Crossing):** `coral_isle_threshold` connects off the north-center glade opening in `coral_isle_inner_woods` as a curved sandy cove (`sand` theme). Solid boulder/foliage `blockedCells` walls seal both flanks along `z ∈ [3.2, 5.2]`, leaving only the central gap beneath a **Weathered Torii Gate** (`variant: 'Weathered'`, stripping permanent Water-Walk and raising high tide). Beyond the shore lies **Outer Glass Shallows** (`glass_flats_shallows`, `shallows` theme) with a midway Tidepool Mirror reef, leading onto **Glass Flats Arrival Beach** (`glass_flats_beach`, `sand` theme) and through its framed crystal arch into `glass_flats_shoal`.
* **Organic Coastlines & Natural Continuing Exits:** All Stage 2 islands use warped harmonic coastlines rather than rectangles, and every land exit extends past `±18m` off-screen flanked by boulders, crystal spires, and `blockedCells` funnels so transitions never end abruptly at empty water.
* **Fixed-Camera Framing Constraint (Motion-Sickness Safety):** Every Stage 2 gameplay prop, landmass, bridge, spawn, and transition cell stays inside `|x| <= 11.5`, `|z| <= 11.5` so the entire zone remains visible with **Follow Camera turned off** at `0.9x`–`1.0x` zoom without camera panning (decorative horizon islands sit at `> 45m`).
* **Terrain Theme (`saltflats`):** `'saltflats'` in `TerrainTheme` (`src/zones/ZoneTypes.ts`), `makeBaseHeight()` (`src/zones/customZone.ts`), and `src/assets/textures/terrainPainter.ts` — pale pearlescent salt-crust terraces, shallow mirror pools, and crisp high-contrast silhouettes for wisps, Sunmotes, and Starlight.

---

## 2. Zone Breakdown

| Zone ID | Display Name | Role | Key Landmarks & Props |
|---|---|---|---|
| `coral_isle_threshold` | Coral Isle Threshold | Funnel beach & departure shore | Crescent beach, funnel boulder walls forcing the central `Weathered` Torii Gate, `Mossy Stone` Shrine, northern surf edge |
| `glass_flats_shallows` | Outer Glass Shallows | Deep-sea crossing | Open ocean (`shallows`), sea boulders, jellyfish, minnows, midway reef with recharge **Tidepool Mirror**, distant island backdrops |
| `glass_flats_beach` | Glass Flats Arrival Beach | Stage 2 arrival shore | Sandy arrival cove, shells & coastal pines, northern trail through **Crystal Spire** arch into Salt Shoal Approach |
| `glass_flats_shoal` | Salt Shoal Approach | Entry & tutorial | Curved salt-flat spits, `2` **Mirror Lanterns**, **Tidepool Mirrors**, `High Tide` **Mirage Bridge**, Pavilion, `2` Wisps, Moments |
| `glass_flats_basin` | Starlight Mirror Basin | Stage 2 hub | `ScryingCrystal`, Timber Shrine, Wayfinder Pavilion, **Glass Kalimba**, `2` **Mirror Lanterns**, `2` Wisps, 4-way framed causeways |
| `glass_flats_west_wing` | Mirror Basin — West Wing | High-Tide wing trial | Arrival **Tidepool Mirror**, `High Tide` **Mirage Bridge**, `3` **Mirror Lanterns**, `3` Wisps, `resourceSpot`s |
| `glass_flats_east_wing` | Mirror Basin — East Wing | Low-Tide & Prism wing | `Low Tide` **Mirage Bridge**, twin **Prism Pads**, `3` **Mirror Lanterns**, `3` Wisps, Crystal Spires |
| `glass_flats_zenith` | Zenith Spire | Capstone trial | **Capstone Mirror Gate** (locked until all `12` Mirror Lanterns are lit), **Mirage Bridge** + **Prism Pad**, **Zenith Altar** holding the **1 Lunar Shard**, `2` **Mirror Lanterns**, `2` Wisps |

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
| **Mirror Lanterns** | Floating `#lantern-tracker` (auto-switches inside Glass Flats) | Shared total across the 5 Glass Flats zones (`12`: `2 + 2 + 3 + 3 + 2`). Lighting all opens the **Capstone Mirror Gate** in Zenith Spire and unlocks Glass Flats waypoints on the **Pavilion Wayfinder Map** |
| **Stage 2 Wisps** | `MoonDrawer` & `ShrineModal` (Stage-aware once `moonLevel >= 2`) | Spirits of the dead (`ForestWispSystem` instances across the 5 Glass Flats zones, `12` total: `2 + 2 + 3 + 3 + 2`). Carried and offered at a Shrine at night |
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
