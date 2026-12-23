import { DurableObject } from 'cloudflare:workers';

export interface Env {
    ISLAND_ROOM: DurableObjectNamespace<IslandRoom>;
    SUPABASE_URL?: string;
    SUPABASE_ANON_KEY?: string;
    DEV_ALLOW_GUEST?: string;
    ALLOWED_ORIGINS?: string;
    CF_TURN_TOKEN_ID?: string;
    CF_TURN_API_TOKEN?: string;
}

const MAX_PLAYERS = 6;
const ROOM_ID_RE = /^[a-zA-Z0-9_-]{1,32}$/;
const HEARTBEAT_TIMEOUT_MS = 35_000;
const ALARM_INTERVAL_MS = 20_000;

interface PlayerSession {
    userId: string;
    clientId?: string;
    displayName: string;
    zoneId: string;
    x: number;
    y: number;
    z: number;
    facing: number;
    moving: boolean;
    sprinting: boolean;
    onPier: boolean;
    waterWalk: boolean;
    sitting: boolean;
    praying: boolean;
    playingInstrument: string | null;
    playingConsole: boolean;
    cloakColor: string;
    outfit: string;
    hairStyle: string;
    headAccessory: string | null;
    wearHat: boolean;
    lastSeenAt: number;
}

interface VerifiedUser {
    id: string;
    displayName: string;
}

function isOriginAllowed(request: Request, env: Env): boolean {
    const allowedRaw = env.ALLOWED_ORIGINS?.trim();
    if (!allowedRaw) return true;
    const origin = request.headers.get('Origin');
    if (!origin) return false;
    const allowed = allowedRaw.split(',').map((s) => s.trim()).filter(Boolean);
    return allowed.includes(origin);
}

async function verifySupabaseToken(token: string, env: Env): Promise<VerifiedUser | null> {
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
    const baseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/auth/v1/user`, {
        headers: {
            apikey: env.SUPABASE_ANON_KEY,
            Authorization: `Bearer ${token}`,
        },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
        id?: unknown;
        user_metadata?: { display_name?: unknown };
    };
    if (typeof data.id !== 'string' || !data.id) return null;
    const metaName = data.user_metadata?.display_name;
    const displayName =
        typeof metaName === 'string' && metaName.trim()
            ? metaName.trim().slice(0, 24)
            : 'Wanderer';
    return { id: data.id, displayName };
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/health') {
            return Response.json({ ok: true, maxPlayers: MAX_PLAYERS });
        }

        if (url.pathname === '/turn-credentials') {
            const origin = request.headers.get('Origin') ?? '*';
            const corsHeaders: Record<string, string> = {
                'Access-Control-Allow-Origin': isOriginAllowed(request, env) ? origin : '*',
                'Access-Control-Allow-Methods': 'GET, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type',
                'Cache-Control': 'no-store',
            };
            if (request.method === 'OPTIONS') {
                return new Response(null, { status: 204, headers: corsHeaders });
            }
            if (!env.CF_TURN_TOKEN_ID || !env.CF_TURN_API_TOKEN) {
                return Response.json({ iceServers: [] }, { headers: corsHeaders });
            }
            try {
                const turnRes = await fetch(
                    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.CF_TURN_TOKEN_ID)}/credentials/generate-ice-servers`,
                    {
                        method: 'POST',
                        headers: {
                            Authorization: `Bearer ${env.CF_TURN_API_TOKEN}`,
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ ttl: 3600 }),
                    },
                );
                if (!turnRes.ok) {
                    return Response.json(
                        { iceServers: [], status: turnRes.status },
                        { headers: corsHeaders },
                    );
                }
                const payload = (await turnRes.json()) as { iceServers?: unknown };
                const normalized = Array.isArray(payload.iceServers)
                    ? payload.iceServers
                    : payload.iceServers && typeof payload.iceServers === 'object'
                      ? [payload.iceServers]
                      : [];
                return Response.json({ iceServers: normalized }, { headers: corsHeaders });
            } catch {
                return Response.json({ iceServers: [] }, { headers: corsHeaders });
            }
        }

        const match = /^\/room\/([a-zA-Z0-9_-]{1,32})$/.exec(url.pathname);
        if (!match) {
            return new Response('Not Found', { status: 404 });
        }
        const roomId = match[1]!;
        if (!ROOM_ID_RE.test(roomId)) {
            return new Response('Invalid room id', { status: 400 });
        }

        if (request.headers.get('Upgrade') !== 'websocket') {
            return new Response('Expected Upgrade: websocket', { status: 426 });
        }
        if (!isOriginAllowed(request, env)) {
            return new Response('Origin not allowed', { status: 403 });
        }

        const token = url.searchParams.get('token')?.trim() ?? '';
        let user: VerifiedUser | null = null;

        if (token) {
            user = await verifySupabaseToken(token, env);
        }
        if (!user && env.DEV_ALLOW_GUEST === '1') {
            const guestId = url.searchParams.get('guestId')?.trim() || crypto.randomUUID();
            const guestName = (url.searchParams.get('name')?.trim() || 'Wanderer').slice(0, 24);
            user = { id: `guest_${guestId.slice(0, 32)}`, displayName: guestName };
        }
        if (!user) {
            return new Response('Unauthorized', { status: 401 });
        }

        const id = env.ISLAND_ROOM.idFromName(roomId);
        const stub = env.ISLAND_ROOM.get(id);

        const forwardHeaders = new Headers(request.headers);
        forwardHeaders.set('x-lt-user-id', user.id);
        forwardHeaders.set('x-lt-display-name', user.displayName);
        forwardHeaders.set('x-lt-room-id', roomId);

        return stub.fetch(new Request(request.url, { headers: forwardHeaders }));
    },
};

export interface RoomScryProp {
    ownerUserId: string;
    ownerName: string;
    zoneId: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
}

export interface RoomPaperBoat {
    id: string;
    ownerUserId: string;
    ownerName: string;
    zoneId: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    message: string;
    visibility: 'public' | 'friends';
    variant: 'Parchment' | 'Starlight' | 'Blush';
    createdAt: number;
}

interface RoomTreeOrnament {
    slotIndex: number;
    ornamentId: string;
    placedByUserId: string;
    placedByName: string;
}

interface RoomChristmasTree {
    ownerUserId: string;
    ownerName: string;
    zoneId: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    topperId: string;
    lightsStyle: 'warm' | 'starlight' | 'festive';
    ornaments: RoomTreeOrnament[];
    updatedAt: number;
}

interface StoredRoomWorldState {
    scryProps?: Record<string, RoomScryProp>;
    paperBoats?: Record<string, RoomPaperBoat>;
    christmasTrees?: Record<string, RoomChristmasTree>;
    doubleBenches?: Record<string, RoomScryProp>;
}

const VALID_TREE_ORNAMENTS = new Set([
    'redBauble',
    'goldStar',
    'frostCone',
    'candyCane',
    'snowLantern',
    'starlightOrb',
    'gingerbread',
    'paperBoat',
]);
const VALID_TREE_LIGHTS = new Set(['warm', 'starlight', 'festive']);
const VALID_TREE_TOPPERS = new Set(['goldStar', 'crescentMoon', 'snowflake', 'miniLantern']);

const MAX_ROOM_PAPER_BOATS = 60;
const PAPER_BOAT_TTL_MS = 24 * 60 * 60 * 1000; // 1 day
const VOICE_INVITE_TTL_MS = 60_000;

export class IslandRoom extends DurableObject<Env> {
    private worldLoaded = false;
    private readonly roomScryProps = new Map<string, RoomScryProp>();
    private readonly roomPaperBoats = new Map<string, RoomPaperBoat>();
    private readonly roomChristmasTrees = new Map<string, RoomChristmasTree>();
    private readonly roomDoubleBenches = new Map<string, RoomScryProp>();
    private readonly voiceRooms = new Map<string, Set<string>>();
    private readonly userVoiceRoom = new Map<string, string>();
    private readonly pendingVoiceInvites = new Map<
        string,
        { fromUserId: string; toUserId: string; createdAt: number }
    >();

    constructor(ctx: DurableObjectState, env: Env) {
        super(ctx, env);
    }

    private async ensureWorldState(): Promise<void> {
        if (this.worldLoaded) return;
        this.worldLoaded = true;
        const stored = await this.ctx.storage.get<StoredRoomWorldState>('worldState');
        if (!stored || typeof stored !== 'object') return;
        if (stored.scryProps && typeof stored.scryProps === 'object') {
            for (const [uid, p] of Object.entries(stored.scryProps)) {
                if (
                    p &&
                    typeof p.ownerUserId === 'string' &&
                    typeof p.zoneId === 'string' &&
                    Number.isFinite(p.x) &&
                    Number.isFinite(p.y) &&
                    Number.isFinite(p.z) &&
                    Number.isFinite(p.yaw)
                ) {
                    this.roomScryProps.set(uid, p);
                }
            }
        }
        let prunedExpiredBoats = false;
        const now = Date.now();
        if (stored.paperBoats && typeof stored.paperBoats === 'object') {
            for (const [bid, b] of Object.entries(stored.paperBoats)) {
                if (
                    b &&
                    typeof b.id === 'string' &&
                    typeof b.ownerUserId === 'string' &&
                    typeof b.zoneId === 'string' &&
                    typeof b.message === 'string' &&
                    Number.isFinite(b.x) &&
                    Number.isFinite(b.y) &&
                    Number.isFinite(b.z) &&
                    Number.isFinite(b.yaw)
                ) {
                    if (!Number.isFinite(b.createdAt) || now - b.createdAt >= PAPER_BOAT_TTL_MS) {
                        prunedExpiredBoats = true;
                        continue;
                    }
                    this.roomPaperBoats.set(bid, { ...b, visibility: 'friends' });
                }
            }
        }
        if (stored.christmasTrees && typeof stored.christmasTrees === 'object') {
            for (const [uid, t] of Object.entries(stored.christmasTrees)) {
                if (
                    t &&
                    typeof t.ownerUserId === 'string' &&
                    typeof t.zoneId === 'string' &&
                    Number.isFinite(t.x) &&
                    Number.isFinite(t.y) &&
                    Number.isFinite(t.z) &&
                    Number.isFinite(t.yaw) &&
                    Array.isArray(t.ornaments)
                ) {
                    this.roomChristmasTrees.set(uid, t);
                }
            }
        }
        if (stored.doubleBenches && typeof stored.doubleBenches === 'object') {
            for (const [uid, b] of Object.entries(stored.doubleBenches)) {
                if (
                    b &&
                    typeof b.ownerUserId === 'string' &&
                    typeof b.zoneId === 'string' &&
                    Number.isFinite(b.x) &&
                    Number.isFinite(b.y) &&
                    Number.isFinite(b.z) &&
                    Number.isFinite(b.yaw)
                ) {
                    this.roomDoubleBenches.set(uid, b);
                }
            }
        }
        if (prunedExpiredBoats) {
            await this.saveWorldState();
        }
    }

    private pruneExpiredPaperBoats(now: number, broadcastRemovals: boolean): boolean {
        let pruned = false;
        for (const [bid, b] of [...this.roomPaperBoats.entries()]) {
            if (!Number.isFinite(b.createdAt) || now - b.createdAt >= PAPER_BOAT_TTL_MS) {
                this.roomPaperBoats.delete(bid);
                pruned = true;
                if (broadcastRemovals) {
                    this.broadcast({ type: 'paper_boat_remove', boatId: bid });
                }
            }
        }
        return pruned;
    }

    private async saveWorldState(): Promise<void> {
        const scryProps: Record<string, RoomScryProp> = {};
        for (const [uid, p] of this.roomScryProps.entries()) {
            scryProps[uid] = p;
        }
        const paperBoats: Record<string, RoomPaperBoat> = {};
        for (const [bid, b] of this.roomPaperBoats.entries()) {
            paperBoats[bid] = b;
        }
        const christmasTrees: Record<string, RoomChristmasTree> = {};
        for (const [uid, t] of this.roomChristmasTrees.entries()) {
            christmasTrees[uid] = t;
        }
        const doubleBenches: Record<string, RoomScryProp> = {};
        for (const [uid, b] of this.roomDoubleBenches.entries()) {
            doubleBenches[uid] = b;
        }
        await this.ctx.storage.put('worldState', {
            scryProps,
            paperBoats,
            christmasTrees,
            doubleBenches,
        });
    }

    private getSessionByUserId(userId: string): PlayerSession | null {
        for (const ws of this.ctx.getWebSockets()) {
            const att = this.readAttachment(ws);
            if (att?.userId === userId) return att;
        }
        return null;
    }

    private pruneExpiredVoiceInvites(now: number): void {
        for (const [inviteId, entry] of this.pendingVoiceInvites.entries()) {
            if (now - entry.createdAt > VOICE_INVITE_TTL_MS) {
                this.pendingVoiceInvites.delete(inviteId);
            }
        }
    }

    private broadcastVoiceRoomState(voiceRoomId: string): void {
        const memberIds = this.voiceRooms.get(voiceRoomId);
        if (!memberIds || memberIds.size === 0) return;
        const members: Array<{ userId: string; displayName: string }> = [];
        for (const uid of memberIds) {
            const s = this.getSessionByUserId(uid);
            if (s) {
                members.push({ userId: s.userId, displayName: s.displayName });
            }
        }
        this.sendToUsers(memberIds, {
            type: 'voice_room_state',
            voiceRoomId,
            members,
        });
    }

    private removeUserFromVoiceRoom(userId: string): void {
        const voiceRoomId = this.userVoiceRoom.get(userId);
        if (!voiceRoomId) return;
        this.userVoiceRoom.delete(userId);
        const memberIds = this.voiceRooms.get(voiceRoomId);
        if (!memberIds) return;
        memberIds.delete(userId);

        if (memberIds.size <= 1) {
            for (const lastId of memberIds) {
                this.userVoiceRoom.delete(lastId);
                this.sendToUser(lastId, {
                    type: 'voice_room_state',
                    voiceRoomId: null,
                    members: [],
                    endedReason: 'peer_left',
                });
            }
            this.voiceRooms.delete(voiceRoomId);
            return;
        }
        this.broadcastVoiceRoomState(voiceRoomId);
    }

    async fetch(request: Request): Promise<Response> {
        const reqUrl = new URL(request.url);
        const clientId = (reqUrl.searchParams.get('cid') ?? '').slice(0, 64);
        const forceReplace = reqUrl.searchParams.get('force') === '1';
        const userId = request.headers.get('x-lt-user-id');
        const displayName = request.headers.get('x-lt-display-name') ?? 'Wanderer';
        const roomId = request.headers.get('x-lt-room-id') ?? 'default';
        if (!userId) {
            return new Response('Missing verified user', { status: 401 });
        }

        const activeSockets = this.ctx.getWebSockets();
        let existingForUser: WebSocket | null = null;
        let existingClientId = '';
        let distinctOthers = 0;

        for (const ws of activeSockets) {
            const att = this.readAttachment(ws);
            if (att?.userId === userId) {
                existingForUser = ws;
                existingClientId = att.clientId ?? '';
            } else if (att) {
                distinctOthers++;
            }
        }

        if (!existingForUser && distinctOthers >= MAX_PLAYERS) {
            return new Response('Room is full (max 6 players)', { status: 409 });
        }

        const isSameTabReconnect = Boolean(clientId && existingClientId && clientId === existingClientId);
        if (existingForUser && !forceReplace && !isSameTabReconnect) {
            const conflictPair = new WebSocketPair();
            const [conflictClient, conflictServer] = Object.values(conflictPair) as [WebSocket, WebSocket];
            conflictServer.accept();
            try {
                conflictServer.send(JSON.stringify({ type: 'session_conflict' }));
                conflictServer.close(4009, 'Already signed in on another device');
            } catch {
                // Ignore closed socket
            }
            return new Response(null, { status: 101, webSocket: conflictClient });
        }

        if (existingForUser) {
            this.removeUserFromVoiceRoom(userId);
            try {
                existingForUser.send(JSON.stringify({ type: 'session_replaced' }));
                existingForUser.close(4000, 'Replaced by new connection');
            } catch {
                // Ignore closed socket
            }
            this.broadcast({ type: 'player_leave', userId }, existingForUser);
        }

        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair) as [WebSocket, WebSocket];

        const session: PlayerSession = {
            userId,
            clientId: clientId || undefined,
            displayName,
            zoneId: 'terraceMeadow',
            x: 0,
            y: 0.4,
            z: 0,
            facing: 0,
            moving: false,
            sprinting: false,
            onPier: false,
            waterWalk: false,
            sitting: false,
            praying: false,
            playingInstrument: null,
            playingConsole: false,
            cloakColor: 'terracotta',
            outfit: 'coastalLinen',
            hairStyle: 'twoBlockCurtain',
            headAccessory: null,
            wearHat: true,
            lastSeenAt: Date.now(),
        };

        this.ctx.acceptWebSocket(server);
        server.serializeAttachment(session);
        await this.ensureAlarm();
        await this.ensureWorldState();

        const players: PlayerSession[] = [];
        const activeUserIds = new Set<string>([session.userId]);
        for (const ws of this.ctx.getWebSockets()) {
            if (ws === server) continue;
            const att = this.readAttachment(ws);
            if (att) {
                players.push(att);
                activeUserIds.add(att.userId);
            }
        }
        let prunedProps = false;
        for (const ownerId of this.roomScryProps.keys()) {
            if (!activeUserIds.has(ownerId)) {
                this.roomScryProps.delete(ownerId);
                prunedProps = true;
            }
        }
        for (const ownerId of this.roomDoubleBenches.keys()) {
            if (!activeUserIds.has(ownerId)) {
                this.roomDoubleBenches.delete(ownerId);
                prunedProps = true;
            }
        }
        const now = Date.now();
        const prunedBoats = this.pruneExpiredPaperBoats(now, false);
        if (prunedProps || prunedBoats) {
            await this.saveWorldState();
        }

        server.send(
            JSON.stringify({
                type: 'welcome',
                roomId,
                maxPlayers: MAX_PLAYERS,
                serverNow: now,
                self: session,
                players,
                scryProps: [...this.roomScryProps.values()],
                paperBoats: [...this.roomPaperBoats.values()],
                christmasTrees: [...this.roomChristmasTrees.values()],
                doubleBenches: [...this.roomDoubleBenches.values()],
            }),
        );

        this.broadcast({ type: 'player_join', player: session }, server);

        return new Response(null, { status: 101, webSocket: client });
    }

    async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
        if (typeof raw !== 'string') return;
        const session = this.readAttachment(ws);
        if (!session) return;

        let msg: Record<string, unknown>;
        try {
            msg = JSON.parse(raw) as Record<string, unknown>;
        } catch {
            return;
        }

        session.lastSeenAt = Date.now();
        if (msg.type === 'ping') {
            ws.serializeAttachment(session);
            return;
        }

        switch (msg.type) {
            case 'state': {
                if (typeof msg.zoneId === 'string') session.zoneId = msg.zoneId.slice(0, 48);
                if (typeof msg.x === 'number' && Number.isFinite(msg.x)) session.x = msg.x;
                if (typeof msg.y === 'number' && Number.isFinite(msg.y)) session.y = msg.y;
                if (typeof msg.z === 'number' && Number.isFinite(msg.z)) session.z = msg.z;
                if (typeof msg.facing === 'number' && Number.isFinite(msg.facing)) {
                    session.facing = msg.facing;
                }
                if (typeof msg.moving === 'boolean') session.moving = msg.moving;
                if (typeof msg.sprinting === 'boolean') session.sprinting = msg.sprinting;
                if (typeof msg.onPier === 'boolean') session.onPier = msg.onPier;
                if (typeof msg.waterWalk === 'boolean') session.waterWalk = msg.waterWalk;
                if (typeof msg.sitting === 'boolean') session.sitting = msg.sitting;
                if (typeof msg.praying === 'boolean') session.praying = msg.praying;
                if (msg.playingInstrument === null || typeof msg.playingInstrument === 'string') {
                    session.playingInstrument = msg.playingInstrument;
                }
                if (typeof msg.playingConsole === 'boolean') {
                    session.playingConsole = msg.playingConsole;
                }
                ws.serializeAttachment(session);

                this.broadcast(
                    {
                        type: 'player_state',
                        userId: session.userId,
                        zoneId: session.zoneId,
                        x: session.x,
                        y: session.y,
                        z: session.z,
                        facing: session.facing,
                        moving: session.moving,
                        sprinting: session.sprinting,
                        onPier: session.onPier,
                        waterWalk: session.waterWalk,
                        sitting: session.sitting,
                        praying: session.praying,
                        playingInstrument: session.playingInstrument,
                        playingConsole: session.playingConsole,
                    },
                    ws,
                );
                break;
            }

            case 'outfit': {
                if (typeof msg.cloakColor === 'string') session.cloakColor = msg.cloakColor.slice(0, 24);
                if (typeof msg.outfit === 'string') session.outfit = msg.outfit.slice(0, 24);
                if (typeof msg.hairStyle === 'string') session.hairStyle = msg.hairStyle.slice(0, 32);
                if (msg.headAccessory === null) {
                    session.headAccessory = null;
                } else if (typeof msg.headAccessory === 'string') {
                    session.headAccessory = msg.headAccessory.slice(0, 32) || null;
                }
                if (typeof msg.wearHat === 'boolean') session.wearHat = msg.wearHat;
                if (typeof msg.displayName === 'string' && msg.displayName.trim()) {
                    session.displayName = msg.displayName.trim().slice(0, 24);
                }
                ws.serializeAttachment(session);

                this.broadcast(
                    {
                        type: 'player_outfit',
                        userId: session.userId,
                        displayName: session.displayName,
                        cloakColor: session.cloakColor,
                        outfit: session.outfit ?? 'coastalLinen',
                        hairStyle: session.hairStyle,
                        headAccessory: session.headAccessory ?? null,
                        wearHat: session.wearHat,
                    },
                    ws,
                );
                break;
            }

            case 'ukulele': {
                if (typeof msg.midiNote !== 'number' || !Number.isFinite(msg.midiNote)) return;
                this.broadcast(
                    {
                        type: 'player_ukulele',
                        userId: session.userId,
                        zoneId: session.zoneId,
                        midiNote: msg.midiNote,
                        instrument:
                            typeof msg.instrument === 'string'
                                ? msg.instrument.slice(0, 24)
                                : 'ukulele',
                    },
                    ws,
                    session.zoneId,
                );
                break;
            }

            case 'emote': {
                if (typeof msg.emoteId !== 'string') return;
                const payload = {
                    type: 'player_emote',
                    fromUserId: session.userId,
                    targetUserId: typeof msg.targetUserId === 'string' ? msg.targetUserId : null,
                    emoteId: msg.emoteId.slice(0, 32),
                    zoneId: session.zoneId,
                };
                if (payload.targetUserId) {
                    this.sendToUser(payload.targetUserId, payload);
                } else {
                    this.broadcast(payload, ws, session.zoneId);
                }
                break;
            }

            case 'chat': {
                if (typeof msg.toUserId !== 'string' || typeof msg.text !== 'string') return;
                const text = msg.text.trim().slice(0, 240);
                if (!text) return;
                this.sendToUser(msg.toUserId, {
                    type: 'friend_chat',
                    fromUserId: session.userId,
                    text,
                    ts: Date.now(),
                });
                break;
            }

            case 'rtc_signal': {
                if (typeof msg.toUserId !== 'string' || !msg.signal) return;
                this.sendToUser(msg.toUserId, {
                    type: 'rtc_signal',
                    fromUserId: session.userId,
                    signal: msg.signal,
                });
                break;
            }

            case 'friendship_unlocked': {
                if (typeof msg.toUserId !== 'string' || typeof msg.nodeId !== 'string') return;
                this.sendToUser(msg.toUserId, {
                    type: 'friendship_unlocked',
                    fromUserId: session.userId,
                    nodeId: msg.nodeId.slice(0, 32),
                });
                break;
            }

            case 'room_chat': {
                if (typeof msg.text !== 'string' || !Array.isArray(msg.toUserIds)) return;
                const text = msg.text.trim().slice(0, 240);
                if (!text) return;
                const recipientIds = new Set(
                    msg.toUserIds
                        .filter((id): id is string => typeof id === 'string' && id !== session.userId)
                        .slice(0, MAX_PLAYERS),
                );
                if (recipientIds.size === 0) break;
                this.sendToUsers(recipientIds, {
                    type: 'room_chat',
                    fromUserId: session.userId,
                    text,
                    ts: Date.now(),
                });
                break;
            }

            case 'coop_offer': {
                if (
                    typeof msg.toUserId !== 'string' ||
                    typeof msg.interactionId !== 'string' ||
                    typeof msg.offerId !== 'string'
                ) {
                    return;
                }
                this.sendToUser(msg.toUserId, {
                    type: 'coop_offer',
                    fromUserId: session.userId,
                    interactionId: msg.interactionId.slice(0, 32),
                    offerId: msg.offerId.slice(0, 64),
                    zoneId: session.zoneId,
                });
                break;
            }

            case 'coop_cancel': {
                if (typeof msg.toUserId !== 'string' || typeof msg.offerId !== 'string') return;
                this.sendToUser(msg.toUserId, {
                    type: 'coop_cancel',
                    fromUserId: session.userId,
                    offerId: msg.offerId.slice(0, 64),
                });
                break;
            }

            case 'coop_response': {
                if (
                    typeof msg.toUserId !== 'string' ||
                    typeof msg.interactionId !== 'string' ||
                    typeof msg.offerId !== 'string'
                ) {
                    return;
                }
                const accepted = Boolean(msg.accepted);
                const interactionId = msg.interactionId.slice(0, 32);
                this.sendToUser(msg.toUserId, {
                    type: 'coop_response',
                    fromUserId: session.userId,
                    interactionId,
                    offerId: msg.offerId.slice(0, 64),
                    accepted,
                });
                if (accepted) {
                    this.broadcast(
                        {
                            type: 'coop_play',
                            userA: msg.toUserId,
                            userB: session.userId,
                            interactionId,
                            zoneId: session.zoneId,
                        },
                        undefined,
                        session.zoneId,
                    );
                }
                break;
            }

            case 'voice_invite': {
                if (typeof msg.toUserId !== 'string' || typeof msg.inviteId !== 'string') return;
                const toUserId = msg.toUserId;
                const inviteId = msg.inviteId.slice(0, 64);
                if (!toUserId || toUserId === session.userId || !inviteId) return;
                if (!this.getSessionByUserId(toUserId)) return;
                const now = Date.now();
                this.pruneExpiredVoiceInvites(now);
                this.pendingVoiceInvites.set(inviteId, {
                    fromUserId: session.userId,
                    toUserId,
                    createdAt: now,
                });
                this.sendToUser(toUserId, {
                    type: 'voice_invite',
                    fromUserId: session.userId,
                    fromName: session.displayName,
                    inviteId,
                });
                break;
            }

            case 'voice_cancel': {
                if (typeof msg.toUserId !== 'string' || typeof msg.inviteId !== 'string') return;
                const inviteId = msg.inviteId.slice(0, 64);
                this.pendingVoiceInvites.delete(inviteId);
                this.sendToUser(msg.toUserId, {
                    type: 'voice_cancel',
                    fromUserId: session.userId,
                    inviteId,
                });
                break;
            }

            case 'voice_response': {
                if (typeof msg.toUserId !== 'string' || typeof msg.inviteId !== 'string') return;
                const inviterId = msg.toUserId;
                const inviteId = msg.inviteId.slice(0, 64);
                const accepted = Boolean(msg.accepted);
                const pending = this.pendingVoiceInvites.get(inviteId);
                if (
                    pending &&
                    (pending.fromUserId !== inviterId || pending.toUserId !== session.userId)
                ) {
                    return;
                }
                this.pendingVoiceInvites.delete(inviteId);
                this.sendToUser(inviterId, {
                    type: 'voice_response',
                    fromUserId: session.userId,
                    inviteId,
                    accepted,
                });
                if (!accepted) break;
                if (!this.getSessionByUserId(inviterId)) break;

                let voiceRoomId = this.userVoiceRoom.get(inviterId);
                if (!voiceRoomId) {
                    voiceRoomId = `vr_${crypto.randomUUID().slice(0, 8)}`;
                    const set = new Set<string>([inviterId]);
                    this.voiceRooms.set(voiceRoomId, set);
                    this.userVoiceRoom.set(inviterId, voiceRoomId);
                }

                const prevRoom = this.userVoiceRoom.get(session.userId);
                if (prevRoom && prevRoom !== voiceRoomId) {
                    this.removeUserFromVoiceRoom(session.userId);
                }

                const targetRoom = this.voiceRooms.get(voiceRoomId);
                if (targetRoom) {
                    targetRoom.add(session.userId);
                    this.userVoiceRoom.set(session.userId, voiceRoomId);
                    this.broadcastVoiceRoomState(voiceRoomId);
                }
                break;
            }

            case 'voice_leave': {
                this.removeUserFromVoiceRoom(session.userId);
                this.sendToUser(session.userId, {
                    type: 'voice_room_state',
                    voiceRoomId: null,
                    members: [],
                });
                break;
            }

            case 'mail_notify': {
                if (typeof msg.toUserId !== 'string' || msg.toUserId === session.userId) return;
                this.sendToUser(msg.toUserId, {
                    type: 'mail_notify',
                    fromUserId: session.userId,
                    fromName: session.displayName,
                });
                break;
            }

            case 'minigame_msg': {
                if (
                    typeof msg.toUserId !== 'string' ||
                    msg.toUserId === session.userId ||
                    typeof msg.gameId !== 'string' ||
                    !msg.payload ||
                    typeof msg.payload !== 'object'
                ) {
                    return;
                }
                const gameId = msg.gameId.slice(0, 40);
                let payloadSize = 0;
                try {
                    payloadSize = JSON.stringify(msg.payload).length;
                } catch {
                    return;
                }
                if (payloadSize > 7500) return;
                this.sendToUser(msg.toUserId, {
                    type: 'minigame_msg',
                    fromUserId: session.userId,
                    fromName: session.displayName,
                    gameId,
                    payload: msg.payload,
                });
                break;
            }

            case 'world_lantern': {
                if (
                    typeof msg.zoneId !== 'string' ||
                    typeof msg.lanternId !== 'string' ||
                    !Array.isArray(msg.toUserIds)
                ) {
                    return;
                }
                const zoneId = msg.zoneId.slice(0, 48);
                const lanternId = msg.lanternId.slice(0, 64);
                const lit = Boolean(msg.lit);
                const recipientIds = new Set(
                    msg.toUserIds
                        .filter((id): id is string => typeof id === 'string' && id !== session.userId)
                        .slice(0, MAX_PLAYERS),
                );
                if (recipientIds.size === 0) break;
                const payload = JSON.stringify({
                    type: 'world_lantern',
                    fromUserId: session.userId,
                    zoneId,
                    lanternId,
                    lit,
                });
                for (const peerWs of this.ctx.getWebSockets()) {
                    const att = this.readAttachment(peerWs);
                    if (att && recipientIds.has(att.userId) && att.zoneId === zoneId) {
                        try {
                            peerWs.send(payload);
                        } catch {
                            // Ignore dead socket
                        }
                    }
                }
                break;
            }

            case 'world_blessing': {
                if (
                    (msg.kind !== 'woodsFogClear' && msg.kind !== 'stillMirror') ||
                    typeof msg.remainingMs !== 'number' ||
                    !Number.isFinite(msg.remainingMs) ||
                    !Array.isArray(msg.toUserIds)
                ) {
                    return;
                }
                const remainingMs = Math.max(0, Math.min(3_600_000, msg.remainingMs));
                const recipientIds = new Set(
                    msg.toUserIds
                        .filter((id): id is string => typeof id === 'string' && id !== session.userId)
                        .slice(0, MAX_PLAYERS),
                );
                if (recipientIds.size === 0) break;
                this.sendToUsers(recipientIds, {
                    type: 'world_blessing',
                    fromUserId: session.userId,
                    kind: msg.kind,
                    remainingMs,
                });
                break;
            }

            case 'world_sync': {
                // Intentionally ignored: world progress never backfills between players on join.
                break;
            }

            case 'world_tide': {
                if (typeof msg.highTide !== 'boolean' || !Array.isArray(msg.toUserIds)) return;
                const tideLevel =
                    msg.tideLevel === 'high' || msg.tideLevel === 'low' || msg.tideLevel === 'deep'
                        ? msg.tideLevel
                        : msg.highTide
                          ? 'high'
                          : 'low';
                const recipientIds = new Set(
                    msg.toUserIds
                        .filter((id): id is string => typeof id === 'string' && id !== session.userId)
                        .slice(0, MAX_PLAYERS),
                );
                if (recipientIds.size === 0) break;
                this.sendToUsers(recipientIds, {
                    type: 'world_tide',
                    fromUserId: session.userId,
                    highTide: tideLevel === 'high',
                    tideLevel,
                });
                break;
            }

            case 'scry_prop_place': {
                if (
                    typeof msg.zoneId !== 'string' ||
                    typeof msg.x !== 'number' ||
                    typeof msg.y !== 'number' ||
                    typeof msg.z !== 'number' ||
                    typeof msg.yaw !== 'number' ||
                    !Number.isFinite(msg.x) ||
                    !Number.isFinite(msg.y) ||
                    !Number.isFinite(msg.z) ||
                    !Number.isFinite(msg.yaw)
                ) {
                    return;
                }
                await this.ensureWorldState();
                const prop: RoomScryProp = {
                    ownerUserId: session.userId,
                    ownerName: session.displayName,
                    zoneId: msg.zoneId.slice(0, 48),
                    x: Math.max(-256, Math.min(256, msg.x)),
                    y: Math.max(-32, Math.min(64, msg.y)),
                    z: Math.max(-256, Math.min(256, msg.z)),
                    yaw: msg.yaw,
                };
                this.roomScryProps.set(session.userId, prop);
                await this.saveWorldState();
                this.broadcast({ type: 'scry_prop_place', prop }, ws);
                break;
            }

            case 'scry_prop_remove': {
                await this.ensureWorldState();
                if (this.roomScryProps.delete(session.userId)) {
                    await this.saveWorldState();
                    this.broadcast({ type: 'scry_prop_remove', ownerUserId: session.userId }, ws);
                }
                break;
            }

            case 'double_bench_place': {
                if (
                    typeof msg.zoneId !== 'string' ||
                    typeof msg.x !== 'number' ||
                    typeof msg.y !== 'number' ||
                    typeof msg.z !== 'number' ||
                    typeof msg.yaw !== 'number' ||
                    !Number.isFinite(msg.x) ||
                    !Number.isFinite(msg.y) ||
                    !Number.isFinite(msg.z) ||
                    !Number.isFinite(msg.yaw)
                ) {
                    return;
                }
                await this.ensureWorldState();
                const bench: RoomScryProp = {
                    ownerUserId: session.userId,
                    ownerName: session.displayName,
                    zoneId: msg.zoneId.slice(0, 48),
                    x: Math.max(-256, Math.min(256, msg.x)),
                    y: Math.max(-32, Math.min(64, msg.y)),
                    z: Math.max(-256, Math.min(256, msg.z)),
                    yaw: msg.yaw,
                };
                this.roomDoubleBenches.set(session.userId, bench);
                await this.saveWorldState();
                this.broadcast({ type: 'double_bench_place', bench }, ws);
                break;
            }

            case 'double_bench_remove': {
                await this.ensureWorldState();
                if (this.roomDoubleBenches.delete(session.userId)) {
                    await this.saveWorldState();
                    this.broadcast({ type: 'double_bench_remove', ownerUserId: session.userId }, ws);
                }
                break;
            }

            case 'tree_place': {
                if (
                    typeof msg.zoneId !== 'string' ||
                    typeof msg.x !== 'number' ||
                    typeof msg.y !== 'number' ||
                    typeof msg.z !== 'number' ||
                    typeof msg.yaw !== 'number' ||
                    !Number.isFinite(msg.x) ||
                    !Number.isFinite(msg.y) ||
                    !Number.isFinite(msg.z) ||
                    !Number.isFinite(msg.yaw)
                ) {
                    return;
                }
                await this.ensureWorldState();
                const prev = this.roomChristmasTrees.get(session.userId);
                const topperId =
                    typeof msg.topperId === 'string' && VALID_TREE_TOPPERS.has(msg.topperId)
                        ? msg.topperId
                        : (prev?.topperId ?? 'goldStar');
                const lightsStyle: 'warm' | 'starlight' | 'festive' =
                    typeof msg.lightsStyle === 'string' && VALID_TREE_LIGHTS.has(msg.lightsStyle)
                        ? (msg.lightsStyle as 'warm' | 'starlight' | 'festive')
                        : (prev?.lightsStyle ?? 'warm');
                const rawOrns = Array.isArray(msg.ornaments) ? msg.ornaments : (prev?.ornaments ?? []);
                const ornaments: RoomTreeOrnament[] = [];
                for (const item of rawOrns) {
                    if (!item || typeof item !== 'object') continue;
                    const o = item as Partial<RoomTreeOrnament>;
                    if (
                        typeof o.slotIndex === 'number' &&
                        Number.isInteger(o.slotIndex) &&
                        o.slotIndex >= 0 &&
                        o.slotIndex < 16 &&
                        typeof o.ornamentId === 'string' &&
                        VALID_TREE_ORNAMENTS.has(o.ornamentId)
                    ) {
                        ornaments.push({
                            slotIndex: o.slotIndex,
                            ornamentId: o.ornamentId,
                            placedByUserId:
                                typeof o.placedByUserId === 'string' ? o.placedByUserId.slice(0, 64) : session.userId,
                            placedByName:
                                typeof o.placedByName === 'string' ? o.placedByName.slice(0, 24) : session.displayName,
                        });
                    }
                }
                const tree: RoomChristmasTree = {
                    ownerUserId: session.userId,
                    ownerName: session.displayName,
                    zoneId: msg.zoneId.slice(0, 48),
                    x: Math.max(-256, Math.min(256, msg.x)),
                    y: Math.max(-32, Math.min(64, msg.y)),
                    z: Math.max(-256, Math.min(256, msg.z)),
                    yaw: msg.yaw,
                    topperId,
                    lightsStyle,
                    ornaments,
                    updatedAt: Date.now(),
                };
                this.roomChristmasTrees.set(session.userId, tree);
                await this.saveWorldState();
                this.broadcast({ type: 'tree_place', tree }, ws);
                break;
            }

            case 'tree_decorate': {
                if (typeof msg.ownerUserId !== 'string') return;
                await this.ensureWorldState();
                const tree = this.roomChristmasTrees.get(msg.ownerUserId);
                if (!tree) return;

                let changedSlotIndex: number | null = null;
                if (typeof msg.topperId === 'string' && VALID_TREE_TOPPERS.has(msg.topperId)) {
                    tree.topperId = msg.topperId;
                }
                if (typeof msg.lightsStyle === 'string' && VALID_TREE_LIGHTS.has(msg.lightsStyle)) {
                    tree.lightsStyle = msg.lightsStyle as 'warm' | 'starlight' | 'festive';
                }
                if (
                    typeof msg.slotIndex === 'number' &&
                    Number.isInteger(msg.slotIndex) &&
                    msg.slotIndex >= 0 &&
                    msg.slotIndex < 16
                ) {
                    const idx = msg.slotIndex;
                    const filtered = tree.ornaments.filter((o) => o.slotIndex !== idx);
                    if (typeof msg.ornamentId === 'string' && VALID_TREE_ORNAMENTS.has(msg.ornamentId)) {
                        filtered.push({
                            slotIndex: idx,
                            ornamentId: msg.ornamentId,
                            placedByUserId: session.userId,
                            placedByName: session.displayName,
                        });
                    }
                    tree.ornaments = filtered;
                    changedSlotIndex = idx;
                }
                tree.updatedAt = Date.now();
                await this.saveWorldState();
                this.broadcast({ type: 'tree_decorate', tree, changedSlotIndex }, ws);
                break;
            }

            case 'tree_remove': {
                await this.ensureWorldState();
                if (this.roomChristmasTrees.delete(session.userId)) {
                    await this.saveWorldState();
                    this.broadcast({ type: 'tree_remove', ownerUserId: session.userId }, ws);
                }
                break;
            }

            case 'paper_boat_place': {
                if (
                    typeof msg.id !== 'string' ||
                    typeof msg.zoneId !== 'string' ||
                    typeof msg.message !== 'string' ||
                    typeof msg.x !== 'number' ||
                    typeof msg.y !== 'number' ||
                    typeof msg.z !== 'number' ||
                    typeof msg.yaw !== 'number' ||
                    !Number.isFinite(msg.x) ||
                    !Number.isFinite(msg.y) ||
                    !Number.isFinite(msg.z) ||
                    !Number.isFinite(msg.yaw)
                ) {
                    return;
                }
                await this.ensureWorldState();
                const now = Date.now();
                this.pruneExpiredPaperBoats(now, true);
                const boatId = msg.id.slice(0, 64);
                const visibility: 'friends' = 'friends';
                const variant: 'Parchment' | 'Starlight' | 'Blush' =
                    msg.variant === 'Starlight' || msg.variant === 'Blush' ? msg.variant : 'Parchment';
                const boat: RoomPaperBoat = {
                    id: boatId,
                    ownerUserId: session.userId,
                    ownerName: session.displayName,
                    zoneId: msg.zoneId.slice(0, 48),
                    x: Math.max(-256, Math.min(256, msg.x)),
                    y: Math.max(-32, Math.min(64, msg.y)),
                    z: Math.max(-256, Math.min(256, msg.z)),
                    yaw: msg.yaw,
                    message: msg.message.trim().slice(0, 200),
                    visibility,
                    variant,
                    createdAt: now,
                };
                if (this.roomPaperBoats.size >= MAX_ROOM_PAPER_BOATS && !this.roomPaperBoats.has(boatId)) {
                    const oldestKey = this.roomPaperBoats.keys().next().value;
                    if (oldestKey) {
                        this.roomPaperBoats.delete(oldestKey);
                        this.broadcast({ type: 'paper_boat_remove', boatId: oldestKey });
                    }
                }
                this.roomPaperBoats.set(boatId, boat);
                await this.saveWorldState();
                this.broadcast({ type: 'paper_boat_place', boat }, ws);
                break;
            }

            case 'paper_boat_remove': {
                if (typeof msg.boatId !== 'string') return;
                await this.ensureWorldState();
                const existing = this.roomPaperBoats.get(msg.boatId);
                if (existing && existing.ownerUserId === session.userId) {
                    this.roomPaperBoats.delete(msg.boatId);
                    await this.saveWorldState();
                    this.broadcast({ type: 'paper_boat_remove', boatId: msg.boatId }, ws);
                }
                break;
            }
        }
    }

    private async handleSessionDisconnect(ws: WebSocket, session: PlayerSession): Promise<void> {
        this.removeUserFromVoiceRoom(session.userId);
        await this.ensureWorldState();
        let dirty = false;
        if (this.roomScryProps.delete(session.userId)) {
            dirty = true;
            this.broadcast({ type: 'scry_prop_remove', ownerUserId: session.userId }, ws);
        }
        if (this.roomDoubleBenches.delete(session.userId)) {
            dirty = true;
            this.broadcast({ type: 'double_bench_remove', ownerUserId: session.userId }, ws);
        }
        if (dirty) {
            await this.saveWorldState();
        }
        this.broadcast({ type: 'player_leave', userId: session.userId }, ws);
    }

    async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
        const session = this.readAttachment(ws);
        try {
            ws.close(code, reason);
        } catch {
            // Ignore already-closed socket
        }
        if (session) {
            await this.handleSessionDisconnect(ws, session);
        }
    }

    async webSocketError(ws: WebSocket): Promise<void> {
        const session = this.readAttachment(ws);
        if (session) {
            await this.handleSessionDisconnect(ws, session);
        }
    }

    async alarm(): Promise<void> {
        const now = Date.now();
        let remaining = 0;
        for (const ws of this.ctx.getWebSockets()) {
            const att = this.readAttachment(ws);
            if (!att) continue;
            if (now - (att.lastSeenAt ?? 0) > HEARTBEAT_TIMEOUT_MS) {
                try {
                    ws.close(4001, 'Idle timeout');
                } catch {
                    // Ignore dead socket
                }
                await this.handleSessionDisconnect(ws, att);
            } else {
                remaining++;
            }
        }
        await this.ensureWorldState();
        if (this.pruneExpiredPaperBoats(now, true)) {
            await this.saveWorldState();
        }
        if (remaining > 0) {
            await this.ctx.storage.setAlarm(now + ALARM_INTERVAL_MS);
        }
    }

    private async ensureAlarm(): Promise<void> {
        const existing = await this.ctx.storage.getAlarm();
        if (existing === null) {
            await this.ctx.storage.setAlarm(Date.now() + ALARM_INTERVAL_MS);
        }
    }

    private readAttachment(ws: WebSocket): PlayerSession | null {
        try {
            return (ws.deserializeAttachment() as PlayerSession | null) ?? null;
        } catch {
            return null;
        }
    }

    private sendToUser(targetUserId: string, payload: unknown): void {
        const encoded = JSON.stringify(payload);
        for (const ws of this.ctx.getWebSockets()) {
            const att = this.readAttachment(ws);
            if (att?.userId === targetUserId) {
                try {
                    ws.send(encoded);
                } catch {
                    // Ignore dead socket
                }
            }
        }
    }

    private sendToUsers(targetUserIds: ReadonlySet<string>, payload: unknown): void {
        const encoded = JSON.stringify(payload);
        for (const ws of this.ctx.getWebSockets()) {
            const att = this.readAttachment(ws);
            if (att && targetUserIds.has(att.userId)) {
                try {
                    ws.send(encoded);
                } catch {
                    // Ignore dead socket
                }
            }
        }
    }

    private broadcast(payload: unknown, exclude?: WebSocket, onlyZoneId?: string): void {
        const encoded = JSON.stringify(payload);
        const dead: Array<{ ws: WebSocket; userId: string }> = [];
        for (const ws of this.ctx.getWebSockets()) {
            if (ws === exclude) continue;
            const att = this.readAttachment(ws);
            if (onlyZoneId && (!att || att.zoneId !== onlyZoneId)) continue;
            try {
                ws.send(encoded);
            } catch {
                if (att) dead.push({ ws, userId: att.userId });
            }
        }
        for (const d of dead) {
            try {
                d.ws.close(1011, 'Dead socket');
            } catch {
                // Ignore
            }
            this.broadcast({ type: 'player_leave', userId: d.userId }, d.ws);
        }
    }
}
