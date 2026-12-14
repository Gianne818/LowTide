---
name: lowtide-router
description: >-
  Routes any LowTide task (biome/map design, 3D asset & hair ideation, mobile Three.js optimization,
  placed props, Scene Editor, UI/audio, multiplayer backend, or docs sync) to the matching project
  skills and enforces workspace invariants. Read this first when starting any non-trivial LowTide task.
---

# LowTide Skill Router

Before editing LowTide, identify every domain the task touches and read the corresponding `.agents/skills/` guide(s). Multiple domains often stack (for example: adding a new biome needs **Biome Map Design** + **Asset Ideation** + **World Prefabs** + **Three.js Perf**).

## Domain Routing Table

| Task Domain | Load First | Pair With |
|---|---|---|
| **Router / Unknown Scope** | `lowtide-router` | Pick rows below |
| **Maps, Biomes, Zone Linking, Elevation, Transitions, Sightlines** | `lowtide-biome-map-design` | `lowtide-world-prefabs`, `lowtide-scene-editor`, `docs/LEVEL_DESIGN_LESSONS.md` |
| **New 3D Props, Flora, Horizon Islands, Climbing Platforms, Hairstyles** | `lowtide-asset-ideation` | `lowtide-world-prefabs`, `lowtide-threejs-perf`, `docs/3D_MODELING_STYLE_GUIDE.md` |
| **Wiring Zone JSONs, Interactables, Resources, Shrines, Quests, Moon VFX** | `lowtide-world-prefabs` | `lowtide-biome-map-design`, `lowtide-threejs-perf` |
| **Seasons, Holidays, Snow/Sakura/Autumn Overlays, Rare Moments & Sky Spectacles** | `lowtide-seasonal-events` | `lowtide-threejs-perf`, `lowtide-world-prefabs` |
| **FPS Drops, Draw Calls, Lights, Shaders, Mobile GPU, Fog/Water** | `lowtide-threejs-perf` | `lowtide-asset-ideation` |
| **Scene Editor (`?editor=1`), Terrain Brushes, Prop Placement Endpoints** | `lowtide-scene-editor` | `lowtide-biome-map-design` |
| **HUD, Symbol-First UI, Mobile Layout, Toasts, Drawers, Motion** | `lowtide-game-ui` | `lowtide-ui-audio-style`, `apple-design`, `game-ui-ux`, `design-motion-principles` |
| **Instruments (`InstrumentOverlay`), Mobile Joystick, Procedural Web Audio** | `lowtide-ui-audio-style` | `lowtide-game-ui` |
| **Supabase Saves, Friendships, Room Worker (`workers/room`), WebRTC, Tide/Prop Sync** | `lowtide-multiplayer-backend` | — |
| **Updating `docs/GDD.md`, `ARCHITECTURE.md`, or `docs/features/*`** | `lowtide-sync-docs` | — |

## Non-Negotiable Repository Invariants

1. **Active entrypoint (`D-001`):** `src/main.ts` owns the runtime loop. Never wire features into unreferenced legacy files (`src/core/Engine.ts`, `GameStore.ts`, `EventBus.ts`, `InputManager.ts`, `CameraRig.ts`, `SaveSystem.ts`).
2. **macOS Case Sensitivity & Vite 6 Globs:** Match exact filename casing on every import. Never use negated globs in `import.meta.glob(...)`; glob `'./*.ts'` and filter in JS.
3. **Editor Isolation:** Keep `src/editor/` behind `if (import.meta.env.DEV)` + dynamic `import()`, never imported from runtime modules.
4. **Mandatory Verification Gates:**
   - `npm run build` (`tsc && vite build`, exit `0`).
   - Production editor exclusion check:
     ```bash
     ! grep -rnE "lt-editor|SceneEditor|EditorViewport|TransformControls|OrbitControls|__editor/|lowtide_editor_resume" dist/
     ```
   - When modifying `docs/`: `python3 ~/.gemini/config/skills/game-docs/scripts/check_docs.py docs`.
   - When modifying `workers/room/src/index.ts`: run `npm run typecheck` in `workers/room` and deploy (`npx wrangler deploy`) if live worker sync is needed.
