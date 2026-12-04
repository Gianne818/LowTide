# LowTide — Workspace Rules

Always-on invariants for the LowTide codebase (Vite 6, TypeScript `strict: true`, Three.js, Tailwind CSS v4, Supabase, Cloudflare Workers).

## Runtime Ownership (`D-001`)
- Active client entrypoint is `src/main.ts`.
- `src/core/Engine.ts`, `GameStore.ts`, `EventBus.ts`, `InputManager.ts`, `CameraRig.ts`, and `SaveSystem.ts` are unreferenced legacy files slated for M5 cleanup. Do not wire new features into them; active `src/core/` modules are `CinematicDirector.ts` and `QuestSystem.ts`.

## Dev-Only Editor Isolation
- Keep `src/editor/` (`SceneEditor`, `EditorViewport`, `EditorHistory`, `editor.css`) strictly behind `if (import.meta.env.DEV)` and dynamic `import()`.
- Keep `/__editor/save` and `/__editor/create-zone` routes inside `vite.config.ts` `configureServer` only.
- Never import editor code from runtime modules.

## macOS Case Sensitivity & Vite 6 Globs
- Match exact filename casing on every import (`forceConsistentCasingInFileNames` is enforced by `tsc` even though macOS FS is case-insensitive — e.g. `BellJellyfish.ts`, not `BellJellyFish.ts`).
- Do not use negated patterns like `import.meta.glob(['./*.ts', '!./HairStyle.ts'], { eager: true })`; Vite 6 dev HMR mishandles negated globs. Glob `'./*.ts'` and filter in JS instead.

## Verification Gates
After every code edit:
1. Run `npm run build` (`tsc && vite build`) and confirm exit code `0`.
2. Run the production editor-exclusion check:
   ```bash
   ! grep -rnE "lt-editor|SceneEditor|EditorViewport|TransformControls|OrbitControls|__editor/|lowtide_editor_resume" dist/
   ```
3. When editing `docs/` or adding major features, run:
   ```bash
   python3 ~/.gemini/config/skills/game-docs/scripts/check_docs.py docs
   ```
4. When editing `workers/room/src/index.ts` WebSocket protocol messages, run `npm run typecheck` inside `workers/room` and remind or run `npx wrangler deploy` so the live Cloudflare Worker matches the client.
