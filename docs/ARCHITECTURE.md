# LowTide — Architecture

**Updated:** 2026-12-08 · [GDD](GDD.md)

## 1. Stack

| | |
|---|---|
| Engine | Three.js `^0.169.0` (`WebGLRenderer`, `ACESFilmicToneMapping`) |
| Language | TypeScript `^5.6.0` (strict compile via `tsc && vite build`) |
| Build & Dev | Vite `^6.0.0` + Tailwind CSS `^4.0.0` + custom dev-only Vite middleware (`vite.config.ts`) |
| Target runtime | Modern desktop browsers and iOS/Android mobile browsers (plus standalone iOS/Android PWA via `public/manifest.webmanifest`) |
| Audio | Procedural Web Audio API synthesizer (`src/environment/AudioEngine.ts`) — zero external audio files |

## 2. Structure
```
Boot (index.html #loading-screen)
  └─> src/main.ts initializes renderer, systems, HUD, Wanderer, ZoneManager
        └─> ZoneManager.loadZone('terraceMeadow')
              └─> First WebGL frame rendered ─> dismissLoadingScreen()
                    └─> Main rAF loop (capped by minFrameMs = 1000 / fpsCap):
                          TideSystem ─> WaterSystem ─> AtmosphereSystem ─> WeatherParticles
                          ─> Wanderer / Zone / Projectiles / Interactables / Camera / Audio
```
[src/main.ts](file:///Users/gianne/Development/Web%20Development/LowTide/src/main.ts) owns runtime state (`cycleElapsed`, `tide`, `followCamera`, `graphicsQuality`, `fpsCap`, `litLanternMap`, `unlockedMoments`), the WebGL loop, camera blending, input handlers, and `localStorage` persistence.

## 3. Zone & Progression Topology
Zones transition seamlessly via grid triggers (`TransitionGridData`) painted in terrain or pier triggers:
```
terraceMeadow ⇄ openShallows ⇄ coral_isle_beach ⇄ coral_isle_woods ⇄ coral_isle_inner_woods ⇄ coral_isle_threshold
                 │                                       │   ▲                     │                     │
                 │                                       ▼   │                     ▼                     ▼
                 │                               terraceMeadow ◄──── coral_isle_innermost_woods    glass_flats_shallows
                 │                                                                                       │
                 ▼                                                                                       ▼
         southern_current                                                                          glass_flats_beach
                 │                                                                                       │
                 ▼                                                                                       ▼
         valley_bell_islet                                                                         glass_flats_shoal
                 │                                                                                       │
                 ▼                                                                                       ▼
          sunken_paddies ⇄ sunken_village_edge ⇄ sunken_hamlet ⇄ sunken_canal     glass_flats_west_wing ◄► glass_flats_basin ◄► glass_flats_east_wing
                                                                       │                                 │
                                                                       ▼                                 ▼
                                                              sunken_schoolyard                    glass_flats_zenith
                                                                       │
                                                                       ▼
                                                                sunken_sluice ⇄ sunken_cedar_ridge ⇄ sunken_valley_heart
```
- **Scripted zones:** `terraceMeadow` ([index.ts](file:///Users/gianne/Development/Web%20Development/LowTide/src/zones/terraceMeadow/index.ts)) and `openShallows` ([index.ts](file:///Users/gianne/Development/Web%20Development/LowTide/src/zones/openShallows/index.ts)).
- **Custom JSON zones (`loadCustomZoneDefinitions()`):** Loaded eagerly via `import.meta.glob('./custom/*.json')` in [customZone.ts](file:///Users/gianne/Development/Web%20Development/LowTide/src/zones/customZone.ts) and hydrated with prefabs via [placedProps.ts](file:///Users/gianne/Development/Web%20Development/LowTide/src/zones/placedProps.ts).
- **Unused legacy code warning:** `src/core/Engine.ts`, `GameStore.ts`, `EventBus.ts`, `InputManager.ts`, `CameraRig.ts`, and `SaveSystem.ts` are unreferenced by `src/main.ts` (scheduled for M5 cleanup).

## 4. Module map

| Module / folder | Responsibility |
|---|---|
| `src/main.ts` | Entry point, renderer setup, graphics presets, FPS cap loop, camera/orbit/sit rig, input, save v2 |
| `src/zones/` | `ZoneManager` (fade transitions), `ZoneTypes`, built-in zones, `customZone.ts` (`22` custom JSONs), `placedProps.ts` prefab registry (`58` prop types) |
| `src/net/` | `supabaseClient.ts` (auth, saves, friendships), `roomClient.ts` (WebSocket sync incl. 3-state `world_tide`), `voiceChat.ts`, `screenShare.ts` |
| `src/assets/prefabs/` | Procedural 3D meshes, foliage batching (`mergeParts.ts`), `ValleyMemoryApparition.ts` |
| `src/assets/palettes/` | `timePalettes.ts` (4 diurnal phases + drizzle palette + cycle math) and `cosmetics.ts` (`Moon Lv1–Lv4`, `VALLEY_ARTIFACTS`) |
| `src/assets/shaders/` | Custom GLSL ocean surface (`water.vert.glsl`, `water.frag.glsl`) |
| `src/environment/` | `AtmosphereSystem` (sky/fog/lights/sun/random rain), `WaterSystem`, `TideSystem` (`high`/`low`/`deep`), `WeatherParticles`, `ResourceSystem`, `AudioEngine` |
| `src/entities/` | `Wanderer` (+ `WandererRig`, `WandererEffects`, modular `hair/`), `InteractableManager`, `Projectiles`, `wildlife/` |
| `src/core/CinematicDirector.ts` | Scripted non-blocking camera orbit + Wanderer pose timeline (`blessing`, callbacks) |
| `src/ui/` | `HudController` (loading dismissal, mobile auto-hide, resource counters, prompts/toasts), `SettingsDrawer`, `FieldJournal`, `ShrineModal`, `TouchJoystick` |
| `src/editor/` | Dev-only `SceneEditor`, `EditorViewport`, `EditorHistory` (dynamically imported only when `import.meta.env.DEV`) |

## 5. Cross-cutting conventions
- **Persistence:** `localStorage` key `lowtide_cozy_save_v2` stores `cloakColor`, `wearHat`, `hairStyle`, `waterWalkUnlocked`, `moments[]`, `litLanterns` (`Record<zoneId, lanternId[]>`), `resources` (`{ sunmotes, starlight }`), `collectedCaches`, `unlockedItems[]`, `graphicsQuality`, and `fpsCap`.
- **Rendering & UI layering:** Full-viewport canvas with DOM glass HUD above (`z-20`), Settings/Journal drawers (`z-30`), zone transition curtain (`z-40`), initial `#loading-screen` (`z-60`). Safe-area insets (`env(safe-area-inset-*)`) wrap HUD edges for notched mobile screens.
- **Dev vs Production isolation:** `SceneEditor` is gated by `import.meta.env.DEV` and dynamically imported. Dev middleware in `vite.config.ts` (`/__editor/create-zone`, `/__editor/save`) only runs under Vite dev server and is excluded from `dist/`.
- **Performance optimizations:**
  - Foliage geometries (`CoastalPine`, `JapaneseMaple`, `LayeredCedar`, `StorybookOak`, `GrassField`) batch/merge draws and skip heavy alpha-tested leaf shadows where appropriate.
  - Water shader uses a pre-generated `128x128` tiled `DataTexture` (`uNoiseTex`) and skips the 10-ripple loop when `uHasRipples == 0`.
  - Stone lanterns keep `PointLight.visible = true` and zero `intensity` when unlit to prevent Three.js synchronous shader recompiles.
  - `.touch-ui` disables CSS `backdrop-filter` blur over the live WebGL canvas.

## 6. Performance presets

| Preset | Max DPR | Shadows | Shadow Map Size | Shadow Type | Mobile Default | Desktop Default |
|---|---|---|---|---|---|---|
| `low` | `1.0` | Off | `512` (unused) | `PCFShadowMap` | — | — |
| `medium` | `1.15` | On | `512 x 512` | `PCFShadowMap` | Yes (`60` FPS cap) | — |
| `high` | `1.5` | On | `1024 x 1024` | `PCFSoftShadowMap` | — | Yes (`60` FPS cap) |

## 7. Build and verification
- **Dev server:** `npm run dev` (Scene Editor available via `?editor=1` or top-right `Scene Editor` button).
- **Production build:** `npm run build` (`tsc && vite build` -> outputs `dist/`).
- **Editor leak check after build:** `! grep -rnE "lt-editor|SceneEditor|EditorViewport|TransformControls|OrbitControls|__editor/|lowtide_editor_resume" dist/`
