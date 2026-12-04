# Glass Flats & Moon Level 3 — Phased Implementation Plan

**Updated:** 2026-12-04 · [Design](design.md) · [GDD](../../GDD.md)

Ordered for minimal diffs and independently testable milestones. All 11 standalone 3D prop/hair files are already built; this plan wires them into the runtime, adds Stage 2 mechanics/UI, adds `ScryingCrystal` screen sharing, and authors the 4 new zones.

Every phase ends with:
```bash
npm run build
! grep -rnE "lt-editor|SceneEditor|EditorViewport|TransformControls|OrbitControls|__editor/|lowtide_editor_resume" dist/
```

---

## Phase 1 — Terrain Theme & Prefab Registration (Editor-Ready World)
**Goal:** Make `'saltflats'` and all 10 new world prefabs placeable in `SceneEditor` and renderable in zones with zero gameplay regressions.

1. **`src/zones/ZoneTypes.ts`:**
   * Add `'saltflats'` to `TerrainTheme`.
   * Add Stage 2 callbacks on `ZoneBuildContext` (`resetTidewalkCooldown`, `getGlassLanternProgress`, `onGlassLanternToggled`, `hasLunarShard`, `collectLunarShard`, `isStillMirrorActive`, `onScryingCrystalInteract`).
2. **`src/zones/customZone.ts` & `src/assets/textures/terrainPainter.ts`:**
   * Export `GLASS_FLATS_ZONES = ['glass_flats_shoal', 'glass_flats_basin', 'glass_flats_zenith']`.
   * Support `'saltflats'` in `makeBaseHeight()`, terrain palette painting (pale pearlescent salt-crust + reflective shallow pools), and crisp low-fog atmosphere overrides.
3. **`src/zones/placedProps.ts`:**
   * Add `mirrorLantern`, `tidepoolMirror`, `mirageBridge`, `crystalSpire`, `zenithAltar`, `glassKalimba`, `scryingCrystal`, `mirrorGate`, `saltFlora`, `prismPad` to `PrefabKind` and `PREFAB_CATALOG`.
   * Wire `createPlacedProp` cases:
     * `MirageBridge`: walkable `getClimbSurfaceHeight` gated by tide + lantern condition (and faint tracer when `isStillMirrorActive?.()`).
     * `PrismPad`: register in `jumpPads` (`checkTrigger` -> `JumpPadTrigger`).
     * `TidepoolMirror`, `MirrorLantern`, `ZenithAltar`, `GlassKalimba`, `ScryingCrystal`: colliders, `Interactable`s, per-frame `updaters`, `applyFogClearingToObject`, and `dispose()`.

**Exit check:** Build passes; all 10 prefabs spawn and animate cleanly in `?editor=1` without console WebGL warnings.

---

## Phase 2 — Stage 2 Cosmetics, Audio & Held Glass Kalimba
**Goal:** Equip and play `GlassKalimba`, wear `Crescent Crown` and `Salt-Frost Cloak`, and buy Stage 2 Shrine offerings.

1. **`src/assets/palettes/cosmetics.ts`:**
   * Add `'saltFrost'` to `CLOAK_IDS` / `CLOAK_PALETTES`.
   * Add `'glassKalimba'` to `INSTRUMENT_IDS` / `INSTRUMENTS`.
   * Add `crescentCrown`, `saltFrost`, and `STILL_MIRROR_BLESSING_ID` (`15 min`, Starlight) to `SHRINE_CATALOG`.
   * Add constants: `MOON_LV3_WISP_COST = 12`, `MOON_GLIDE_DURATION_MS = 45_000`, `MOON_GLIDE_COOLDOWN_MS = 120_000`, `MOON_LV3_TIDEWALK_COOLDOWN_MS = 150_000`.
2. **`src/entities/wanderer/WandererRig.ts`:**
   * Mount `buildHeldGlassKalimba()` on `torsoGroup` alongside `heldUkulele` / `heldOcarina` and add its two-handed cradle pose in `updateInstrumentPose()`.
3. **`src/environment/AudioEngine.ts`:**
   * Add crystalline tine synth voice for `'glassKalimba'` plus `Lunar Glide` and `Tidepool Mirror` SFX.

**Exit check:** Build passes; equipping `crescentCrown`, `saltFrost`, and playing `glassKalimba` works on desktop and mobile.

---

## Phase 3 — Moon Level 3, Lunar Glide Physics & VFX
**Goal:** Complete the Moon Lv2 → Lv3 progression loop, low-gravity `Lunar Glide`, `Tidewalk Mastery`, and `Nocturnal Resonance`.

1. **`src/entities/MoonGuideWisp.ts`:**
   * Widen `MoonAbilityKind` to `'tide' | 'tidewalk' | 'glide'` and `moonLevel` to `1 | 2 | 3`.
   * Add Lv3 outer celestial halo (always `visible = true`, scale `0.0001` below Lv3) and `'glide'` pre-allocated upward crescent burst + `16` feather-motes.
2. **`src/entities/wanderer/WandererEffects.ts`:**
   * Add `setLunarGlideActive(active, dt, elapsedTime)` with pre-allocated under-foot moon-ring and star-motes.
3. **`src/entities/Wanderer.ts`:**
   * Add `setLunarGlide(active)` scaling `riseGravity` / `fallGravity` down in `JumpArcState`, boosting air/surface skim speed, and allowing a gentle moon-hop trigger while Glide is active.
4. **`src/main.ts`:**
   * Extend `SaveData` (`moonLevel: 1 | 2 | 3`, `glassFlatsTeleportUnlocked`, `glassFlatsOfferedWisps`, `lunarShardCollected`, `moonGlideUntilMs`, `moonGlideCooldownUntilMs`, `stillMirrorUntilMs`).
   * Wire `TidepoolMirror` reset (clears Tidewalk & Glide cooldowns, restores active Tidewalk duration), `ZenithAltar` Lunar Shard pickup (gated on all 12 Glass Flats Mirror Lanterns), `KitsuneShrineMaiden` Lv3 Ascension cinematic, `Tidewalk Mastery` cooldown reduction, and `Nocturnal Resonance` (night-gated mechanics active anytime, **excluding** `ResourceSystem` Starlight spawns).

**Exit check:** Build passes; Moon Lv3 ascension, `Lunar Glide`, `TidepoolMirror` reset, and `Nocturnal Resonance` persist across reload.

---

## Phase 4 — Stage-Aware UI & Quests
**Goal:** Surface Stage 2 counters cleanly without cluttering the mobile HUD.

1. **`index.html`, `src/ui/MoonDrawer.ts`, & `src/ui/ShrineModal.ts`:**
   * Once `moonLevel >= 2`, show Stage 2 progress (`Glass Flats Wisps: X / 12` + `Lunar Shard: 0 / 1` slot) and add the `Lunar Glide` button in `MoonDrawer`.
   * Update Shrine Moon card to trigger Lv3 Ascension when wisps + shard + night (or `Nocturnal Resonance`) are met.
2. **`src/ui/HudController.ts`:**
   * Auto-switch `#lantern-tracker` to Glass Flats Mirror Lanterns when inside `GLASS_FLATS_ZONES` (keep top-right Sunmotes/Starlight HUD untouched).
3. **`src/core/QuestSystem.ts`:**
   * Add Stage 2 quest chain: Coral Isle threshold Torii crossing (`Lunar Tidewalk`) → Glass Flats Mirror Lanterns → Zenith Spire Lunar Shard → Moon Lv3 Ascension.

**Exit check:** Build passes; HUD and drawers render cleanly on desktop and narrow mobile viewports.

---

## Phase 5 — Screen-Sharing Transport (`ScryingCrystal`)
**Goal:** Let one player in a multiplayer room share their screen onto a `ScryingCrystal` and let up to 5 peers watch in 3D or an expanded modal.

1. **`src/net/screenShare.ts` (new):**
   * Capture via `navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })` (handle unsupported browsers like iOS Safari as viewer-only).
   * Reuse `RoomClient.sendRtcSignal` with `{ channel: 'screen', kind: 'offer' | 'answer' | 'ice' | 'stop', ... }` so `VoiceChatManager` ignores screen signals and `ScreenShareManager` ignores voice signals.
   * Bind incoming/local `<video>` stream to a `THREE.VideoTexture` passed to `ScryingCrystal.setScreenTexture(tex)` (and clean up tracks/textures on stop or zone leave).
2. **`src/main.ts` & `index.html`:**
   * Wire `onScryingCrystalInteract` to open a compact modal (`Share Screen` / `Stop Sharing` / `Expand Fullscreen`).
   * No Cloudflare Worker protocol change needed if reusing `rtc_signal` payload (if adding a dedicated `screen_state` broadcast in `workers/room/src/index.ts`, run `npm run typecheck` inside `workers/room` and deploy via `npx wrangler deploy`).

**Exit check:** Build passes; two browser tabs in the same room can broadcast and watch live video on `ScryingCrystal`.

---

## Phase 6 — Zone Authoring & Final Docs Sync
**Goal:** Sculpt and populate the 4 new custom JSON zones in `SceneEditor`, then verify everything end-to-end.

1. **`src/zones/custom/coral_isle_threshold.json`** (connected off `coral_isle_inner_woods`): place `Weathered` Torii gate along the approach to strip permanent Water-Walk and paint the deep-water `Lunar Tidewalk` transition to `glass_flats_shoal`.
2. **`src/zones/custom/glass_flats_shoal.json`**: entry landing, first Mirror Lanterns, `TidepoolMirror` tutorial, introductory `MirageBridge`, `SaltFlora`, Moments.
3. **`src/zones/custom/glass_flats_basin.json`**: main hub with Forest/Mirror Shrine, `ScryingCrystal`, diverging mirage islets, `TidepoolMirror`s, Wisps, `resourceSpot`s, `GlassKalimba`, Moments.
4. **`src/zones/custom/glass_flats_zenith.json`**: `MirrorGate` (unlocks at 12/12 Mirror Lanterns), final mirage-tide + `PrismPad` crossing, Wisps, peak `ZenithAltar` holding the `1` Lunar Shard.
5. **Docs sync:** Update `docs/features/glass-flats/design.md` status (`in progress` → `implemented`) and `docs/GDD.md`, then run `python3 ~/.gemini/config/skills/game-docs/scripts/check_docs.py docs`.
