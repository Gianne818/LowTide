---
name: lowtide-multiplayer-backend
description: >-
  Supabase auth/saves, atomic friendship tree RPCs, and Cloudflare Workers Durable Object multiplayer rooms for LowTide.
  Use when modifying src/net/*, workers/room/*, supabase/migrations/*, multiplayer sync, chat, emotes, voice chat, or deploying backend changes.
---

# LowTide Multiplayer, Supabase & Cloudflare Rooms

## Environment & Supabase Security (`src/net/supabaseClient.ts`)
- Vite only exposes `VITE_*` variables to browser code (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ROOM_WS_URL`).
- Use Supabase's **Publishable key** (`sb_publishable_...`) for `VITE_SUPABASE_ANON_KEY` and Worker `SUPABASE_ANON_KEY`. Never expose `sb_secret_...` in client `.env` variables.
- Always return structured `{ error: string | null }` from save/RPC helpers (`upsertPlayerSave`, etc.) instead of swallowing errors silently.
- Ensure explicit `GRANT` permissions for `authenticated` alongside RLS policies in SQL migrations (`supabase/migrations/001_init_multiplayer_friendships.sql`) so `player_saves` upserts never fail with `42501 permission denied` and desync server currency balances.

## Atomic Friendship Tree (`src/assets/palettes/friendships.ts`)
- Schema enforces canonical pair order (`check (user_a < user_b)`), `on_auth_user_created` auto-creates `profiles` + `player_saves`, and `unlock_friendship_node` runs as `SECURITY DEFINER` locking `player_saves FOR UPDATE` to validate parent prerequisites and deduct Sunmotes/Starlight atomically.
- UX entrypoints: tap or long-press a remote Wanderer to open `FriendshipModal` (keep `Offer` / `Cancel` inline on tree rows without duplicate footer emote bars); sit on a Tea Pavilion bench to reveal `FriendsDrawer`.
- Level 1 (`friend_chat`, `3` Starlight) unlocks friends-only `#btn-friends-chat` + speech bubbles; Level 2 branches unlock `emote_fistbump`, `emote_high_five` (`coop_offer` -> accept -> 3D animation), and WebRTC `friend_voice` (`VoiceChatManager`).

## Cloudflare Durable Object Rooms (`workers/room/src/index.ts`, `src/net/roomClient.ts`)
- `IslandRoom` caps rooms at `6` concurrent players, verifies Supabase JWTs via `/auth/v1/user`, throttles movement updates (~10 Hz moving, 0 idle), and relays outfits, instruments, emotes, `room_chat`, `coop_offer`, and WebRTC signaling.
- **Global synchronous time**: `welcome` broadcasts `serverNow: Date.now()` so clients compute `serverClockOffsetMs` (`getSyncedCycleSeconds()`). Do not add client-side time/weather override buttons.
- **Ghost prevention**: Disconnect on `window` `pagehide` and `beforeunload`, paired with room heartbeat eviction for stale sockets.
- **Mandatory Worker deploy**: Whenever adding or changing WebSocket message types in `workers/room/src/index.ts`, run:
  ```bash
  cd workers/room && npm run typecheck && npx wrangler deploy
  ```
  Verify health at `https://lowtide-rooms.gianne818.workers.dev/health` (single slash — `//health` returns 404).
