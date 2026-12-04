---
name: lowtide-scene-editor
description: >-
  Dev-only Scene Editor architecture, terrain/fog/resource brushes, prop selection, and JSON persistence for LowTide.
  Use when modifying SceneEditor.ts, EditorViewport.ts, EditorHistory.ts, vite.config.ts editor endpoints, or editing custom zone JSONs.
---

# LowTide Scene Editor (Dev-Only)

## Architecture & Isolation
- Activated only in dev via `?editor=1` / `?editor=true` or pressing `F2` (`src/main.ts`).
- `SceneEditor.ts`, `EditorViewport.ts`, `EditorHistory.ts`, and `editor.css` are dynamically imported inside `if (import.meta.env.DEV)`.
- `vite.config.ts` mounts `/__editor/save` and `/__editor/create-zone` exclusively inside `configureServer`.
- Before saving a zone, `SceneEditor` stores resume coordinates in `sessionStorage` (`lowtide_editor_resume_v1`) so HMR reload returns to the same zone/spot.

## Brush & Highlight Conventions
- All map brush overlays (`transitions`, `blockedCells`, `resourceCells`, `fogMask`, spawn markers) stay **hidden** unless their specific brush/tool is selected.
- `fogMask` controls painted mist patches (`MistField.ts`), while `fogThickness` controls zone-wide distance haze (`FogExp2`). Erasing painted `fogMask` does not zero `fogThickness`; expose and clear both when removing fog from a zone like `coral_isle_beach.json`.
- Editor-only prop meshes (`resourceSpot`, `wispSpot`) use `userData.editorOnlyVisual = true` and are toggled visible only while `SceneEditor.isActive`.

## Editing Zone JSONs Safely
- Custom zones live in `src/zones/custom/*.json` and are auto-loaded via `customZone.ts`.
- When programmatically adding props or painting `grassMask` / `surfacePaint` in a zone JSON, preserve existing `props`, `terrainDelta`, `entrySpawns`, `transitions`, and manual editor overrides untouched.

## Verification
- Run `npm run build` and verify zero editor symbols leak into production:
  ```bash
  ! grep -rnE "lt-editor|SceneEditor|EditorViewport|TransformControls|OrbitControls|__editor/|lowtide_editor_resume" dist/
  ```
