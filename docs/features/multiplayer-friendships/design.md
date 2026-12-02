# Multiplayer & Friendship Tree

**Status:** planned (backend scaffolded) · **Updated:** 2026-12-02 · [GDD](../../GDD.md)

Connects up to **6 Wanderers** across different networks/Wi-Fi in shared island rooms while keeping profiles, cloud saves, and an extensible **Friendship Tree** backed by Supabase.

## Architecture Split

| Layer | Provider | Responsibility |
|---|---|---|
| **Auth, Profiles, Cloud Saves, Friendships** | Supabase (Auth + Postgres + RLS + RPC) | Player identity, display names & friend codes, `player_saves` (`sunmotes`, `starlight`, JSON save), `friendship_catalog`, `friendships`, `friendship_unlocks`, and atomic `unlock_friendship_node` unlocks |
| **Realtime Rooms & Signaling** | Cloudflare Workers + SQLite Durable Objects (WebSocket Hibernation) | Enforces `MAX_PLAYERS = 6` per room, verifies Supabase JWT on connect, broadcasts movement/poses/outfits/ukulele/emotes, and relays private friend chat & WebRTC voice signals |
| **Voice Audio** | WebRTC Peer Audio (`RTCPeerConnection`) | Direct peer audio between **Level 2** friends, signaled through the room Durable Object |

## Friendship Tree Progression

Defined in [`src/assets/palettes/friendships.ts`](../../../src/assets/palettes/friendships.ts) and mirrored in `public.friendship_catalog` ([`001_init_multiplayer_friendships.sql`](../../../supabase/migrations/001_init_multiplayer_friendships.sql)):

```text
[Level 1 · Befriend & Chat] (id: friend_chat, cost: 3 Starlight)
   ├── [Fistbump] (id: emote_fistbump, optional, cost: Sunmotes/Starlight)
   ├── [High Five] (id: emote_high_five, optional, cost: Sunmotes/Starlight)
   └── [Level 2 · Voice Chat] (id: friend_voice, cost: 5 Starlight)
```

### Extensibility for Future Interactions
- Every unlockable node is a row in `friendship_catalog` and an entry in `FRIENDSHIP_TREE` with `id`, `parentId`, `kind` (`level` | `interaction`), `costSunmotes`, and `costStarlight`.
- Adding new future interactions (e.g. hug, lantern gift, ukulele duet, piggyback) requires only:
  1. Appending a node to `FRIENDSHIP_TREE` with its prerequisite `parentId` and Sunmote/Starlight cost.
  2. Inserting the matching row into `public.friendship_catalog`.
  3. Triggering/rendering the emote or interaction when `unlockedNodes.has(nodeId)`.
- No schema changes are needed for `friendships`, `friendship_unlocks`, or `unlock_friendship_node`.

## In-Game UX Triggers (Client Plan)

1. **Long-Press Another Wanderer → Friendship Tree UI**
   - Holding/long-pressing (`~450 ms`) on another player's Wanderer mesh opens a **Friendship Tree** drawer/card for that player.
   - Displays their display name, current friendship level, unlocked interactions, and tree nodes with Sunmote/Starlight unlock buttons.
   - Calls Supabase RPC `unlock_friendship_node(target_user_id, node_id)` and notifies the room socket (`friendship_unlocked`) so both players see the unlock immediately.
   - While Level 1 (`friend_chat`) is unlocked, shows quick chat input; while Level 2 (`friend_voice`) is unlocked, allows toggling voice chat.
   - Optional unlocked interactions (Fistbump, High Five, and future ones) appear as interaction buttons when nearby or in the friendship menu.

2. **Sit on Pavilion Bench → Friends List Button**
   - While `wanderer.sitting` at a Tea Pavilion bench, show a **Friends** button in the HUD/action area.
   - Clicking **Friends** opens the Friends List drawer:
     - Lists all Level 1+ friends with display name, current friendship level, unlocked interactions, and online/room status.
     - Lets you inspect a friend's Friendship Tree or join/invite to a shared 6-player room code.

## Security & Integrity Notes
- `IslandRoom` verifies the caller's Supabase JWT via `${SUPABASE_URL}/auth/v1/user` on WebSocket upgrade and stamps `session.userId` server-side on all relayed messages.
- `unlock_friendship_node` runs as `SECURITY DEFINER` in Postgres, verifying `auth.uid()`, prerequisite `parent_id`, and sufficient `sunmotes` / `starlight` under a row lock (`FOR UPDATE`) before deducting currency and inserting the unlock.
- `friendships` and `friendship_unlocks` enforce canonical ordering (`user_a < user_b`) so pairs are always symmetric with no duplicate reversed rows.
