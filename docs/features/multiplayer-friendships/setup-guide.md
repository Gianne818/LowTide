# Backend Setup Guide (Supabase + Cloudflare)

Step-by-step instructions to provision the free **Supabase** database/auth backend and deploy the **Cloudflare Workers + Durable Objects** 6-player WebSocket room server.

---

## Part 1: Set Up Supabase (Database & Auth)

1. **Create a Supabase project** (free tier):
   - Go to [supabase.com](https://supabase.com) and create a new project.
2. **Run the database migration**:
   - Open **SQL Editor** in your Supabase dashboard.
   - Paste the entire contents of [`supabase/migrations/001_init_multiplayer_friendships.sql`](../../../supabase/migrations/001_init_multiplayer_friendships.sql) and click **Run**.
   - This creates `profiles`, `player_saves`, `friendship_catalog`, `friendships`, `friendship_unlocks`, Row Level Security policies, and the `unlock_friendship_node` RPC function.
3. **Enable Anonymous or Email Sign-In**:
   - Go to **Authentication → Providers** (or **Sign In / Providers**):
     - Enable **Email** (and optionally **Anonymous Sign-Ins** under Auth settings if you want players to hop in immediately without creating a password, then link an email later).
4. **Copy your Supabase credentials**:
   - Go to **Project Settings → API** (or **Data API**):
     - **Project URL** (looks like `https://abcdefghijkl.supabase.co`)
     - **Anon / Publishable key** (`eyJ...` or `sb_publishable_...`)

---

## Part 2: Set Up Cloudflare Workers + Durable Objects (Free Tier)

> **Why Cloudflare?** Cloudflare's Free plan includes SQLite-backed Durable Objects with WebSocket Hibernation (`100,000` requests/day, incoming WebSocket messages metered at `20:1`, outgoing broadcasts free). Each 6-player island room gets its own Durable Object.

### 1. Create a free Cloudflare account
- Sign up at [dash.cloudflare.com](https://dash.cloudflare.com).
- Note: When you first use Workers / Durable Objects, Cloudflare may ask you to choose a `*.workers.dev` subdomain in **Workers & Pages** — pick any name (e.g. `lowtide-rooms`).
- Make sure your account is on the **Workers Free** plan (no credit card is required for Workers + SQLite-backed Durable Objects; `workers/room/wrangler.toml` is already configured with `new_sqlite_classes = ["IslandRoom"]` for the free tier).

### 2. Install Wrangler & dependencies locally
From your terminal in the repo root:

```bash
cd workers/room
npm install
```

### 3. Log in to Cloudflare from the terminal

```bash
npx wrangler login
```

This opens your browser — click **Allow** to authorize Wrangler.

### 4. Set your Supabase secrets on the Cloudflare Worker
Still inside `workers/room/`, add your Supabase URL and anon key as encrypted Worker secrets (replace with your values from Part 1):

```bash
npx wrangler secret put SUPABASE_URL
# Paste: https://YOUR_PROJECT_REF.supabase.co

npx wrangler secret put SUPABASE_ANON_KEY
# Paste: YOUR_SUPABASE_ANON_KEY
```

*(Optional later, once you deploy your frontend to a real domain)*: in `workers/room/wrangler.toml`, set `ALLOWED_ORIGINS = "https://your-site.com"` to block WebSocket connections from unknown origins.

### 5. Deploy the room Worker

```bash
npx wrangler deploy
```

Wrangler will output your live Worker URL, for example:
```text
https://lowtide-rooms.YOUR_SUBDOMAIN.workers.dev
```

Verify it's live by opening `https://lowtide-rooms.YOUR_SUBDOMAIN.workers.dev/health` in your browser — you should see:
```json
{"ok":true,"maxPlayers":6}
```

### 6. Local Worker testing (optional)
If you want to run the Worker locally while developing:
- Create `workers/room/.dev.vars` (ignored by git if kept out of commits — or pass flags):
  ```ini
  SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
  SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
  DEV_ALLOW_GUEST=1
  ```
- Run `npm run dev` inside `workers/room/` (connects at `ws://localhost:8787/room/test-room?guestId=p1&name=Test`).

---

## Part 3: Configure the Frontend `.env.local`

1. In the **repo root** (`/Users/gianne/Development/Web Development/LowTide`), copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in `.env.local`:
   ```ini
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   VITE_ROOM_WS_URL=wss://lowtide-rooms.YOUR_SUBDOMAIN.workers.dev
   ```
   *(Notice `wss://` instead of `https://` for `VITE_ROOM_WS_URL`.)*
