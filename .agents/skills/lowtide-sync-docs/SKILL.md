---
name: lowtide-sync-docs
description: >-
  Maintains LowTide's docs/GDD.md, docs/ARCHITECTURE.md, and docs/features/* in sync with src/ and validates them with check_docs.py.
  Use after landing major features, changing zone/prefab counts, or when checking documentation drift.
---

# LowTide Documentation Sync

## Source of Truth Files
- `docs/GDD.md`: Feature status table, milestone progress (M1–M5), and architectural Decision Log (`D-001`..`D-008+`).
- `docs/ARCHITECTURE.md`: Subsystem file map, verification commands (including the `dist/` editor-exclusion grep), and runtime invariants.
- `docs/features/<slug>/design.md`: Focused feature design notes (`day-night-weather`, `lantern-water-walk`, `world-traversal`, `multiplayer-friendships`).

## Sync Procedure
1. Audit real counts and statuses against `src/`, `workers/room/`, and `supabase/` before editing docs (do not copy stale numbers from older notes — e.g. count keys in `PREFAB_CATALOG` in `src/zones/placedProps.ts`).
2. Update status columns (`idea` -> `in progress` -> `implemented`) and append a dated `D-00X` row in `docs/GDD.md` whenever a major architectural choice changes.
3. Run the validator and confirm `0 errors`:
   ```bash
   python3 ~/.gemini/config/skills/game-docs/scripts/check_docs.py docs
   ```
   (Informational warnings about missing `implementation.md` / `testing.md` are expected while LowTide keeps `design.md` notes only.)
