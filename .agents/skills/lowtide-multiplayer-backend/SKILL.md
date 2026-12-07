---
name: lowtide-multiplayer-backend
description: >-
  Supabase auth/saves, atomic friendship tree RPCs, async friend mail, and Cloudflare Workers Durable Object multiplayer rooms for LowTide.
  Use when modifying src/net/*, workers/room/*, supabase/migrations/*, multiplayer sync, chat, emotes, voice chat, or deploying backend changes.
---

# LowTide Multiplayer, Supabase & Cloudflare Rooms

## Environment & Supabase Security (`src/net/supabaseClient.ts`)
- Vite only exposes `VITE_*` variables to browser code (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ROOM_WS_URL`, optional `VITE_TURN_URLS`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`).
- Use Supabase's **Publishable key** (`sb_publishable_...`) for `VITE_SUPABASE_ANON_KEY` and Worker `SUPABASE_ANON_KEY`. Never expose `sb_secret_...` in client `.env` variables.
- Always return structured `{ error: string | null }` from save/RPC/mail helpers (`upsertPlayerSave`, `sendPlayerMail`, `deletePlayerMail`, etc.) instead of swallowing errors silently.
- Ensure explicit `GRANT` permissions for `authenticated` alongside RLS policies in SQL migrations (`supabase/migrations/001_init_multiplayer_friendships.sql`, `003_player_mail.sql`) so `player_saves` and `player_mail` queries never fail with `42501 permission denied`.

## Atomic Friendship Tree & Async Friend Mail (`src/assets/palettes/friendships.ts`)
- Schema enforces canonical pair order (`check (user_a < user_b)`), `on_auth_user_created` auto-creates `profiles` + `player_saves`, and `unlock_friendship_node` runs as `SECURITY DEFINER` locking `player_saves FOR UPDATE` to validate parent prerequisites and deduct Sunmotes/Starlight atomically.
- UX entrypoints: tap or long-press a remote Wanderer to open `FriendshipModal` (keep `Offer` / `Cancel` inline on tree rows without duplicate footer emote bars); sit on a Tea Pavilion bench to reveal `FriendsDrawer`.
- Level 1 (`friend_chat`, `3` Starlight) unlocks friends-only `#btn-friends-chat` + speech bubbles (both `room_chat` and `friend_chat` strictly verify `friend_chat` unlock), plus **Leave Mail** in `FriendsDrawer` (`player_mail` table delivered to recipient's `InboxPanel` with unread badge & `mail_notify` live toast if online).
- Level 2 (`friend_voice`, `5` Starlight) unlocks invite-based group voice chat (`VoiceChatManager`).
- On sign-out or offline entry, `clearLocalSocialSession()` wipes local chat overlays, `FriendshipModal` DM logs, local speech bubbles, voice rooms, and fetched mail.

## Invite-Based Group Voice Rooms (`src/net/voiceChat.ts`, `workers/room/src/index.ts`)
- `FriendshipModal` sends `voice_invite` (gated on Level 2 `friend_voice` with the inviter) -> recipient sees `CoopBanner` (**Accept** / **Decline**) -> accepting adds them to the inviter's ephemeral Durable Object voice room (`voice_room_state`, up to 6 players, mesh WebRTC).
- Call `voiceChat.prepareMic()` inside the Invite/Accept click gesture so browser mic permissions and `AudioContext` / `<audio>` playback unlock reliably; `VoiceChatManager` uses deterministic `selfUserId < peerUserId` offerer tie-breaks and buffers early ICE candidates until `setRemoteDescription` completes.
- `#voice-room-pill` on the HUD displays active voice room members (with speaking indicator), Mute/Unmute, and Leave.

## Cloudflare Durable Object Rooms & Newbie-Safe World Sync (`workers/room/src/index.ts`, `src/net/roomClient.ts`)
- `IslandRoom` caps rooms at `6` concurrent players, verifies Supabase JWTs via `/auth/v1/user`, throttles movement updates (~10 Hz moving, 0 idle), and relays outfits, instruments, emotes, `room_chat`, `coop_offer`, voice room invites/state, and WebRTC signaling.
- **No passive world backfill & tutorial isolation**: `IslandRoom` does NOT persist or backfill `roomLanterns`, blessings, or tide on join (`world_sync` is ignored). Players who have not unlocked Water Walk (`!saveData.waterWalkUnlocked` — Terrace Meadow tutorial) neither send nor receive world state sync. Once unlocked, live `world_lantern` (same-zone lighting and dimming), `world_blessing`, and `world_tide` sync strictly to `toUserIds` who have unlocked `friend_chat`.
- **Global synchronous time**: `welcome` broadcasts `serverNow: Date.now()` so clients compute `serverClockOffsetMs` (`getSyncedCycleSeconds()`). Do not add client-side time/weather override buttons.
- **Ghost prevention**: Disconnect on `window` `pagehide` and `beforeunload`, paired with room heartbeat eviction for stale sockets (and automatic voice-room cleanup on disconnect).
- **Mandatory Worker deploy**: Whenever adding or changing WebSocket message types in `workers/room/src/index.ts`, run:
  ```bash
  cd workers/room && npm run typecheck && npx wrangler deploy
  ```
  Verify health at `https://lowtide-rooms.gianne818.workers.dev/health` (single slash — `//health` returns 404).
