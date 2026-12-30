import {
    DEFAULT_OUTFIT_ID,
    isInstrumentId,
    isOutfitId,
    type CloakId,
    type HairId,
    type HeadAccessoryId,
    type InstrumentId,
    type OutfitId,
} from '../assets/palettes/cosmetics';
import type {
    TreeLightsStyle,
    TreeOrnamentId,
    TreeTopperId,
} from '../assets/prefabs/ChristmasTreeProp';
import { isTideLevel, type TideLevel } from '../environment/TideSystem';

export interface RoomPlayerState {
    userId: string;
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
    playingInstrument: InstrumentId | null;
    playingConsole?: boolean;
    cloakColor: CloakId;
    outfit?: OutfitId;
    hairStyle: HairId;
    headAccessory?: HeadAccessoryId;
    wearHat: boolean;
}

export type SharedBlessingKind = 'woodsFogClear' | 'stillMirror';

export interface RoomScryProp {
    readonly ownerUserId: string;
    readonly ownerName: string;
    readonly zoneId: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yaw: number;
}

export type RoomDoubleBench = RoomScryProp;

export interface RoomPaperBoat {
    readonly id: string;
    readonly ownerUserId: string;
    readonly ownerName: string;
    readonly zoneId: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yaw: number;
    readonly message: string;
    readonly visibility: 'public' | 'friends';
    readonly variant: 'Parchment' | 'Starlight' | 'Blush';
    readonly createdAt: number;
}

export interface RoomTreeOrnament {
    readonly slotIndex: number;
    readonly ornamentId: TreeOrnamentId;
    readonly placedByUserId: string;
    readonly placedByName: string;
}

export interface RoomChristmasTree {
    readonly ownerUserId: string;
    readonly ownerName: string;
    readonly zoneId: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yaw: number;
    readonly topperId: TreeTopperId;
    readonly lightsStyle: TreeLightsStyle;
    readonly ornaments: readonly RoomTreeOrnament[];
    readonly updatedAt: number;
}

export interface RoomWorldState {
    readonly lanterns: Record<string, readonly string[]>;
    readonly woodsFogClearRemainingMs: number;
    readonly stillMirrorRemainingMs: number;
    readonly highTide?: boolean;
}

export interface VoiceRoomMember {
    readonly userId: string;
    readonly displayName: string;
}

export type RoomConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'full' | 'error';

export interface RoomClientCallbacks {
    readonly onStatusChange?: (status: RoomConnectionStatus, roomId: string | null) => void;
    readonly onWelcome?: (
        selfUserId: string,
        players: readonly RoomPlayerState[],
        serverNow?: number,
        world?: RoomWorldState,
        scryProps?: readonly RoomScryProp[],
        paperBoats?: readonly RoomPaperBoat[],
        christmasTrees?: readonly RoomChristmasTree[],
        doubleBenches?: readonly RoomDoubleBench[],
    ) => void;
    readonly onPlayerJoin?: (player: RoomPlayerState) => void;
    readonly onPlayerLeave?: (userId: string) => void;
    readonly onPlayerState?: (patch: Partial<RoomPlayerState> & { readonly userId: string }) => void;
    readonly onPlayerOutfit?: (patch: {
        readonly userId: string;
        readonly displayName: string;
        readonly cloakColor: CloakId;
        readonly outfit: OutfitId;
        readonly hairStyle: HairId;
        readonly headAccessory: HeadAccessoryId;
        readonly wearHat: boolean;
    }) => void;
    readonly onPlayerUkulele?: (
        userId: string,
        zoneId: string,
        midiNote: number,
        instrument?: InstrumentId,
    ) => void;
    readonly onPlayerEmote?: (fromUserId: string, targetUserId: string | null, emoteId: string) => void;
    readonly onFriendChat?: (fromUserId: string, text: string, ts: number) => void;
    readonly onRoomChat?: (fromUserId: string, text: string, ts: number) => void;
    readonly onCoopOffer?: (fromUserId: string, interactionId: string, offerId: string, zoneId: string) => void;
    readonly onCoopCancel?: (fromUserId: string, offerId: string) => void;
    readonly onCoopResponse?: (fromUserId: string, interactionId: string, offerId: string, accepted: boolean) => void;
    readonly onCoopPlay?: (userA: string, userB: string, interactionId: string, zoneId: string) => void;
    readonly onRtcSignal?: (fromUserId: string, signal: unknown) => void;
    readonly onVoiceInvite?: (fromUserId: string, fromName: string, inviteId: string) => void;
    readonly onVoiceCancel?: (fromUserId: string, inviteId: string) => void;
    readonly onVoiceResponse?: (fromUserId: string, inviteId: string, accepted: boolean) => void;
    readonly onVoiceRoomState?: (
        voiceRoomId: string | null,
        members: readonly VoiceRoomMember[],
        endedReason?: string,
    ) => void;
    readonly onMailNotify?: (fromUserId: string, fromName: string) => void;
    readonly onMinigameMsg?: (
        fromUserId: string,
        fromName: string,
        gameId: string,
        payload: Record<string, unknown>,
    ) => void;
    readonly onFriendshipUnlocked?: (fromUserId: string, nodeId: string) => void;
    readonly onWorldState?: (world: RoomWorldState) => void;
    readonly onWorldLantern?: (fromUserId: string, zoneId: string, lanternId: string, lit: boolean) => void;
    readonly onWorldBlessing?: (fromUserId: string, kind: SharedBlessingKind, remainingMs: number) => void;
    readonly onWorldTide?: (fromUserId: string, highTide: boolean, tideLevel: TideLevel) => void;
    readonly onScryPropPlace?: (prop: RoomScryProp) => void;
    readonly onScryPropRemove?: (ownerUserId: string) => void;
    readonly onPaperBoatPlace?: (boat: RoomPaperBoat) => void;
    readonly onPaperBoatRemove?: (boatId: string) => void;
    readonly onChristmasTreePlace?: (tree: RoomChristmasTree) => void;
    readonly onChristmasTreeDecorate?: (tree: RoomChristmasTree, changedSlotIndex: number | null) => void;
    readonly onChristmasTreeRemove?: (ownerUserId: string) => void;
    readonly onDoubleBenchPlace?: (bench: RoomDoubleBench) => void;
    readonly onDoubleBenchRemove?: (ownerUserId: string) => void;
    readonly onSessionConflict?: () => void;
    readonly onSessionReplaced?: () => void;
}

const RAW_WS_URL = (import.meta.env.VITE_ROOM_WS_URL ?? '').trim().replace(/\/+$/, '');
const STATE_SEND_INTERVAL_MS = 95;

export function isRoomConfigured(): boolean {
    return RAW_WS_URL.length > 0;
}

export class RoomClient {
    private readonly callbacks: RoomClientCallbacks;
    private ws: WebSocket | null = null;
    private status: RoomConnectionStatus = 'disconnected';
    private roomId: string | null = null;
    private accessToken: string | null = null;
    private selfUserId: string | null = null;
    private reconnectTimer: number | null = null;
    private heartbeatTimer: number | null = null;
    private onlineReconnectBound: (() => void) | null = null;
    private reconnectAttempt = 0;
    private manualClose = false;
    private sessionBlocked = false;
    private forceConnect = false;
    private readonly clientId: string =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    private lastStateSentAt = 0;
    private hasSentState = false;
    private lastSentZoneId = '';
    private lastSentX = 0;
    private lastSentY = 0;
    private lastSentZ = 0;
    private lastSentFacing = 0;
    private lastSentMoving = false;
    private lastSentSprinting = false;
    private lastSentOnPier = false;
    private lastSentWaterWalk = false;
    private lastSentSitting = false;
    private lastSentPraying = false;
    private lastSentInstrument: InstrumentId | null = null;
    private lastSentPlayingConsole = false;

    constructor(callbacks: RoomClientCallbacks) {
        this.callbacks = callbacks;
    }

    public getStatus(): RoomConnectionStatus {
        return this.status;
    }

    public isConnected(): boolean {
        return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
    }

    public getRoomId(): string | null {
        return this.roomId;
    }

    public getSelfUserId(): string | null {
        return this.selfUserId;
    }

    public connect(roomId: string, accessToken: string, options?: { force?: boolean }): void {
        if (!RAW_WS_URL || !accessToken) return;
        const cleanRoom = roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'valley';
        if (!options?.force && this.ws && this.roomId === cleanRoom && this.accessToken === accessToken) return;

        this.disconnect();
        this.manualClose = false;
        this.sessionBlocked = false;
        this.forceConnect = Boolean(options?.force);
        this.roomId = cleanRoom;
        this.accessToken = accessToken;
        this.reconnectAttempt = 0;
        this.openSocket();
    }

    public disconnect(): void {
        this.manualClose = true;
        this.clearOnlineReconnect();
        if (this.reconnectTimer !== null) {
            window.clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        if (this.heartbeatTimer !== null) {
            window.clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
        if (this.ws) {
            try {
                this.ws.close(1000, 'Client disconnect');
            } catch {
                // Ignore close error
            }
            this.ws = null;
        }
        this.selfUserId = null;
        this.hasSentState = false;
        this.lastSentPlayingConsole = false;
        this.setStatus('disconnected');
    }

    public sendState(
        state: Omit<
            RoomPlayerState,
            'userId' | 'displayName' | 'cloakColor' | 'outfit' | 'hairStyle' | 'headAccessory' | 'wearHat'
        >,
        force = false,
    ): void {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

        const playingConsole = Boolean(state.playingConsole);
        const now = performance.now();
        if (!force) {
            const discreteChanged =
                !this.hasSentState ||
                state.zoneId !== this.lastSentZoneId ||
                state.moving !== this.lastSentMoving ||
                state.sprinting !== this.lastSentSprinting ||
                state.onPier !== this.lastSentOnPier ||
                state.waterWalk !== this.lastSentWaterWalk ||
                state.sitting !== this.lastSentSitting ||
                state.praying !== this.lastSentPraying ||
                state.playingInstrument !== this.lastSentInstrument ||
                playingConsole !== this.lastSentPlayingConsole;

            if (!discreteChanged) {
                if (state.moving && now - this.lastStateSentAt < STATE_SEND_INTERVAL_MS) return;
                if (
                    Math.abs(state.x - this.lastSentX) < 0.005 &&
                    Math.abs(state.y - this.lastSentY) < 0.005 &&
                    Math.abs(state.z - this.lastSentZ) < 0.005 &&
                    Math.abs(state.facing - this.lastSentFacing) < 0.005
                ) {
                    return;
                }
            } else if (state.moving && this.hasSentState && now - this.lastStateSentAt < STATE_SEND_INTERVAL_MS) {
                // Only throttle continuous movement jitter; send immediately when zone/sit/pray/instrument/console changes
                if (
                    state.zoneId === this.lastSentZoneId &&
                    state.sitting === this.lastSentSitting &&
                    state.praying === this.lastSentPraying &&
                    state.playingInstrument === this.lastSentInstrument &&
                    playingConsole === this.lastSentPlayingConsole
                ) {
                    return;
                }
            }
        }

        this.hasSentState = true;
        this.lastSentZoneId = state.zoneId;
        this.lastSentX = state.x;
        this.lastSentY = state.y;
        this.lastSentZ = state.z;
        this.lastSentFacing = state.facing;
        this.lastSentMoving = state.moving;
        this.lastSentSprinting = state.sprinting;
        this.lastSentOnPier = state.onPier;
        this.lastSentWaterWalk = state.waterWalk;
        this.lastSentSitting = state.sitting;
        this.lastSentPraying = state.praying;
        this.lastSentInstrument = state.playingInstrument;
        this.lastSentPlayingConsole = playingConsole;
        this.lastStateSentAt = now;
        this.sendRaw({ type: 'state', ...state, playingConsole });
    }

    public sendOutfit(outfit: {
        readonly displayName?: string;
        readonly cloakColor: CloakId;
        readonly outfit?: OutfitId;
        readonly hairStyle: HairId;
        readonly headAccessory?: HeadAccessoryId;
        readonly wearHat: boolean;
    }): void {
        this.sendRaw({ type: 'outfit', ...outfit });
    }

    public sendUkulele(midiNote: number, instrument: InstrumentId = 'ukulele'): void {
        this.sendRaw({ type: 'ukulele', midiNote, instrument });
    }

    public sendEmote(emoteId: string, targetUserId?: string): void {
        this.sendRaw({ type: 'emote', emoteId, targetUserId });
    }

    public sendChat(toUserId: string, text: string): void {
        this.sendRaw({ type: 'chat', toUserId, text });
    }

    public sendRoomChat(toUserIds: readonly string[], text: string): void {
        this.sendRaw({ type: 'room_chat', toUserIds, text });
    }

    public sendCoopOffer(toUserId: string, interactionId: string, offerId: string): void {
        this.sendRaw({ type: 'coop_offer', toUserId, interactionId, offerId });
    }

    public sendCoopCancel(toUserId: string, offerId: string): void {
        this.sendRaw({ type: 'coop_cancel', toUserId, offerId });
    }

    public sendCoopResponse(
        toUserId: string,
        interactionId: string,
        offerId: string,
        accepted: boolean,
    ): void {
        this.sendRaw({ type: 'coop_response', toUserId, interactionId, offerId, accepted });
    }

    public sendRtcSignal(toUserId: string, signal: unknown): void {
        this.sendRaw({ type: 'rtc_signal', toUserId, signal });
    }

    public sendVoiceInvite(toUserId: string, inviteId: string): void {
        this.sendRaw({ type: 'voice_invite', toUserId, inviteId });
    }

    public sendVoiceCancel(toUserId: string, inviteId: string): void {
        this.sendRaw({ type: 'voice_cancel', toUserId, inviteId });
    }

    public sendVoiceResponse(toUserId: string, inviteId: string, accepted: boolean): void {
        this.sendRaw({ type: 'voice_response', toUserId, inviteId, accepted });
    }

    public sendVoiceLeave(): void {
        this.sendRaw({ type: 'voice_leave' });
    }

    public sendMailNotify(toUserId: string): void {
        this.sendRaw({ type: 'mail_notify', toUserId });
    }

    public sendMinigameMsg(
        toUserId: string,
        gameId: string,
        payload: Record<string, unknown>,
    ): void {
        this.sendRaw({ type: 'minigame_msg', toUserId, gameId, payload });
    }

    public sendFriendshipUnlocked(toUserId: string, nodeId: string): void {
        this.sendRaw({ type: 'friendship_unlocked', toUserId, nodeId });
    }

    public sendWorldSync(world: RoomWorldState): void {
        this.sendRaw({ type: 'world_sync', ...world });
    }

    public sendWorldLantern(
        toUserIds: readonly string[],
        zoneId: string,
        lanternId: string,
        lit: boolean,
    ): void {
        this.sendRaw({ type: 'world_lantern', toUserIds, zoneId, lanternId, lit });
    }

    public sendWorldBlessing(
        toUserIds: readonly string[],
        kind: SharedBlessingKind,
        remainingMs: number,
    ): void {
        this.sendRaw({ type: 'world_blessing', toUserIds, kind, remainingMs });
    }

    public sendWorldTide(
        toUserIds: readonly string[],
        highTide: boolean,
        tideLevel?: TideLevel,
    ): void {
        const resolvedLevel: TideLevel = tideLevel ?? (highTide ? 'high' : 'low');
        this.sendRaw({
            type: 'world_tide',
            toUserIds,
            highTide: resolvedLevel === 'high',
            tideLevel: resolvedLevel,
        });
    }

    public sendScryPropPlace(prop: Omit<RoomScryProp, 'ownerUserId' | 'ownerName'>): void {
        this.sendRaw({ type: 'scry_prop_place', ...prop });
    }

    public sendScryPropRemove(): void {
        this.sendRaw({ type: 'scry_prop_remove' });
    }

    public sendDoubleBenchPlace(bench: Omit<RoomDoubleBench, 'ownerUserId' | 'ownerName'>): void {
        this.sendRaw({ type: 'double_bench_place', ...bench });
    }

    public sendDoubleBenchRemove(): void {
        this.sendRaw({ type: 'double_bench_remove' });
    }

    public sendPaperBoatPlace(
        boat: Omit<RoomPaperBoat, 'ownerUserId' | 'ownerName' | 'createdAt'>,
    ): void {
        this.sendRaw({ type: 'paper_boat_place', ...boat });
    }

    public sendPaperBoatRemove(boatId: string): void {
        this.sendRaw({ type: 'paper_boat_remove', boatId });
    }

    public sendChristmasTreePlace(
        tree: Omit<RoomChristmasTree, 'ownerUserId' | 'ownerName' | 'updatedAt'>,
    ): void {
        this.sendRaw({ type: 'tree_place', ...tree });
    }

    public sendChristmasTreeDecorate(patch: {
        readonly ownerUserId: string;
        readonly slotIndex?: number;
        readonly ornamentId?: TreeOrnamentId | null;
        readonly topperId?: TreeTopperId;
        readonly lightsStyle?: TreeLightsStyle;
    }): void {
        this.sendRaw({ type: 'tree_decorate', ...patch });
    }

    public sendChristmasTreeRemove(): void {
        this.sendRaw({ type: 'tree_remove' });
    }

    private setStatus(next: RoomConnectionStatus): void {
        if (this.status === next) return;
        this.status = next;
        this.callbacks.onStatusChange?.(next, this.roomId);
    }

    private clearOnlineReconnect(): void {
        if (this.onlineReconnectBound && typeof window !== 'undefined') {
            window.removeEventListener('online', this.onlineReconnectBound);
        }
        this.onlineReconnectBound = null;
    }

    private waitForOnlineReconnect(): void {
        if (this.onlineReconnectBound || typeof window === 'undefined') return;
        this.onlineReconnectBound = () => {
            this.clearOnlineReconnect();
            if (!this.manualClose && !this.sessionBlocked && this.roomId && this.accessToken) {
                this.reconnectAttempt = 0;
                this.openSocket();
            }
        };
        window.addEventListener('online', this.onlineReconnectBound, { once: true });
    }

    private openSocket(): void {
        if (!this.roomId || !this.accessToken || !RAW_WS_URL) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            this.setStatus('disconnected');
            this.waitForOnlineReconnect();
            return;
        }
        this.clearOnlineReconnect();
        this.setStatus('connecting');
        const forceParam = this.forceConnect ? '&force=1' : '';
        const wsUrl = `${RAW_WS_URL}/room/${encodeURIComponent(this.roomId)}?token=${encodeURIComponent(this.accessToken)}&cid=${encodeURIComponent(this.clientId)}${forceParam}`;
        const ws = new WebSocket(wsUrl);
        this.ws = ws;

        ws.addEventListener('open', () => {
            if (this.ws !== ws) return;
            this.clearOnlineReconnect();
            this.forceConnect = false;
            this.reconnectAttempt = 0;
            this.hasSentState = false;
            if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = window.setInterval(() => {
                if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
                    ws.send('{"type":"ping"}');
                }
            }, 15_000);
        });

        ws.addEventListener('message', (ev) => {
            if (this.ws !== ws || typeof ev.data !== 'string') return;
            this.handleMessage(ev.data);
        });

        ws.addEventListener('close', (ev) => {
            if (this.ws !== ws) return;
            this.ws = null;
            if (this.heartbeatTimer !== null) {
                window.clearInterval(this.heartbeatTimer);
                this.heartbeatTimer = null;
            }
            if (this.manualClose) {
                this.setStatus('disconnected');
                return;
            }
            if (ev.code === 4000) {
                this.setStatus('disconnected');
                if (!this.sessionBlocked) {
                    this.sessionBlocked = true;
                    this.callbacks.onSessionReplaced?.();
                }
                return;
            }
            if (ev.code === 4009) {
                this.setStatus('disconnected');
                if (!this.sessionBlocked) {
                    this.sessionBlocked = true;
                    this.callbacks.onSessionConflict?.();
                }
                return;
            }
            if (ev.code === 1008 || ev.reason.includes('full')) {
                this.setStatus('full');
                return;
            }
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                this.setStatus('disconnected');
                this.waitForOnlineReconnect();
                return;
            }
            this.setStatus('error');
            const delay = Math.min(10000, 1000 * Math.pow(1.6, this.reconnectAttempt++));
            this.reconnectTimer = window.setTimeout(() => {
                this.reconnectTimer = null;
                if (!this.manualClose) this.openSocket();
            }, delay);
        });

        ws.addEventListener('error', () => {
            if (this.ws !== ws) return;
            this.setStatus('error');
        });
    }

    private handleMessage(raw: string): void {
        let msg: Record<string, unknown>;
        try {
            msg = JSON.parse(raw) as Record<string, unknown>;
        } catch {
            return;
        }

        switch (msg.type) {
            case 'session_conflict': {
                this.sessionBlocked = true;
                this.manualClose = true;
                this.setStatus('disconnected');
                this.callbacks.onSessionConflict?.();
                break;
            }
            case 'session_replaced': {
                this.sessionBlocked = true;
                this.manualClose = true;
                this.setStatus('disconnected');
                this.callbacks.onSessionReplaced?.();
                break;
            }
            case 'welcome': {
                const selfObj = msg.self as { userId?: string } | undefined;
                this.selfUserId = typeof selfObj?.userId === 'string' ? selfObj.userId : null;
                this.setStatus('connected');
                const players = Array.isArray(msg.players) ? (msg.players as RoomPlayerState[]) : [];
                const serverNow = typeof msg.serverNow === 'number' ? msg.serverNow : undefined;
                const world =
                    msg.world && typeof msg.world === 'object'
                        ? (msg.world as RoomWorldState)
                        : undefined;
                const scryProps = Array.isArray(msg.scryProps)
                    ? (msg.scryProps as RoomScryProp[])
                    : undefined;
                const paperBoats = Array.isArray(msg.paperBoats)
                    ? (msg.paperBoats as RoomPaperBoat[])
                    : undefined;
                const christmasTrees = Array.isArray(msg.christmasTrees)
                    ? (msg.christmasTrees as RoomChristmasTree[])
                    : undefined;
                const doubleBenches = Array.isArray(msg.doubleBenches)
                    ? (msg.doubleBenches as RoomDoubleBench[])
                    : undefined;
                if (this.selfUserId) {
                    this.callbacks.onWelcome?.(
                        this.selfUserId,
                        players,
                        serverNow,
                        world,
                        scryProps,
                        paperBoats,
                        christmasTrees,
                        doubleBenches,
                    );
                }
                break;
            }
            case 'player_join': {
                if (msg.player && typeof msg.player === 'object') {
                    this.callbacks.onPlayerJoin?.(msg.player as RoomPlayerState);
                }
                break;
            }
            case 'player_leave': {
                if (typeof msg.userId === 'string') {
                    this.callbacks.onPlayerLeave?.(msg.userId);
                }
                break;
            }
            case 'player_state': {
                if (typeof msg.userId === 'string') {
                    this.callbacks.onPlayerState?.(
                        msg as Partial<RoomPlayerState> & { readonly userId: string },
                    );
                }
                break;
            }
            case 'player_outfit': {
                if (typeof msg.userId === 'string') {
                    this.callbacks.onPlayerOutfit?.({
                        userId: msg.userId,
                        displayName: typeof msg.displayName === 'string' ? msg.displayName : 'Wanderer',
                        cloakColor: msg.cloakColor as CloakId,
                        outfit: isOutfitId(msg.outfit) ? msg.outfit : DEFAULT_OUTFIT_ID,
                        hairStyle: msg.hairStyle as HairId,
                        headAccessory:
                            typeof msg.headAccessory === 'string' && msg.headAccessory
                                ? msg.headAccessory
                                : null,
                        wearHat: Boolean(msg.wearHat),
                    });
                }
                break;
            }
            case 'player_ukulele': {
                if (
                    typeof msg.userId === 'string' &&
                    typeof msg.zoneId === 'string' &&
                    typeof msg.midiNote === 'number'
                ) {
                    const inst = isInstrumentId(msg.instrument) ? msg.instrument : undefined;
                    this.callbacks.onPlayerUkulele?.(msg.userId, msg.zoneId, msg.midiNote, inst);
                }
                break;
            }
            case 'player_emote': {
                if (typeof msg.fromUserId === 'string' && typeof msg.emoteId === 'string') {
                    this.callbacks.onPlayerEmote?.(
                        msg.fromUserId,
                        typeof msg.targetUserId === 'string' ? msg.targetUserId : null,
                        msg.emoteId,
                    );
                }
                break;
            }
            case 'friend_chat': {
                if (typeof msg.fromUserId === 'string' && typeof msg.text === 'string') {
                    this.callbacks.onFriendChat?.(
                        msg.fromUserId,
                        msg.text,
                        typeof msg.ts === 'number' ? msg.ts : Date.now(),
                    );
                }
                break;
            }
            case 'room_chat': {
                if (typeof msg.fromUserId === 'string' && typeof msg.text === 'string') {
                    this.callbacks.onRoomChat?.(
                        msg.fromUserId,
                        msg.text,
                        typeof msg.ts === 'number' ? msg.ts : Date.now(),
                    );
                }
                break;
            }
            case 'coop_offer': {
                if (
                    typeof msg.fromUserId === 'string' &&
                    typeof msg.interactionId === 'string' &&
                    typeof msg.offerId === 'string'
                ) {
                    this.callbacks.onCoopOffer?.(
                        msg.fromUserId,
                        msg.interactionId,
                        msg.offerId,
                        typeof msg.zoneId === 'string' ? msg.zoneId : 'terraceMeadow',
                    );
                }
                break;
            }
            case 'coop_cancel': {
                if (typeof msg.fromUserId === 'string' && typeof msg.offerId === 'string') {
                    this.callbacks.onCoopCancel?.(msg.fromUserId, msg.offerId);
                }
                break;
            }
            case 'coop_response': {
                if (
                    typeof msg.fromUserId === 'string' &&
                    typeof msg.interactionId === 'string' &&
                    typeof msg.offerId === 'string'
                ) {
                    this.callbacks.onCoopResponse?.(
                        msg.fromUserId,
                        msg.interactionId,
                        msg.offerId,
                        Boolean(msg.accepted),
                    );
                }
                break;
            }
            case 'coop_play': {
                if (
                    typeof msg.userA === 'string' &&
                    typeof msg.userB === 'string' &&
                    typeof msg.interactionId === 'string' &&
                    typeof msg.zoneId === 'string'
                ) {
                    this.callbacks.onCoopPlay?.(
                        msg.userA,
                        msg.userB,
                        msg.interactionId,
                        msg.zoneId,
                    );
                }
                break;
            }
            case 'rtc_signal': {
                if (typeof msg.fromUserId === 'string') {
                    this.callbacks.onRtcSignal?.(msg.fromUserId, msg.signal);
                }
                break;
            }
            case 'voice_invite': {
                if (typeof msg.fromUserId === 'string' && typeof msg.inviteId === 'string') {
                    this.callbacks.onVoiceInvite?.(
                        msg.fromUserId,
                        typeof msg.fromName === 'string' ? msg.fromName : 'Friend',
                        msg.inviteId,
                    );
                }
                break;
            }
            case 'voice_cancel': {
                if (typeof msg.fromUserId === 'string' && typeof msg.inviteId === 'string') {
                    this.callbacks.onVoiceCancel?.(msg.fromUserId, msg.inviteId);
                }
                break;
            }
            case 'voice_response': {
                if (typeof msg.fromUserId === 'string' && typeof msg.inviteId === 'string') {
                    this.callbacks.onVoiceResponse?.(
                        msg.fromUserId,
                        msg.inviteId,
                        Boolean(msg.accepted),
                    );
                }
                break;
            }
            case 'voice_room_state': {
                const voiceRoomId = typeof msg.voiceRoomId === 'string' ? msg.voiceRoomId : null;
                const rawMembers = Array.isArray(msg.members) ? msg.members : [];
                const members: VoiceRoomMember[] = [];
                for (const m of rawMembers) {
                    if (m && typeof m === 'object') {
                        const rec = m as Record<string, unknown>;
                        if (typeof rec.userId === 'string') {
                            members.push({
                                userId: rec.userId,
                                displayName:
                                    typeof rec.displayName === 'string' ? rec.displayName : 'Friend',
                            });
                        }
                    }
                }
                const endedReason =
                    typeof msg.endedReason === 'string' ? msg.endedReason : undefined;
                this.callbacks.onVoiceRoomState?.(voiceRoomId, members, endedReason);
                break;
            }
            case 'mail_notify': {
                if (typeof msg.fromUserId === 'string') {
                    this.callbacks.onMailNotify?.(
                        msg.fromUserId,
                        typeof msg.fromName === 'string' ? msg.fromName : 'Friend',
                    );
                }
                break;
            }
            case 'minigame_msg': {
                if (
                    typeof msg.fromUserId === 'string' &&
                    typeof msg.gameId === 'string' &&
                    msg.payload &&
                    typeof msg.payload === 'object'
                ) {
                    this.callbacks.onMinigameMsg?.(
                        msg.fromUserId,
                        typeof msg.fromName === 'string' ? msg.fromName : 'Friend',
                        msg.gameId,
                        msg.payload as Record<string, unknown>,
                    );
                }
                break;
            }
            case 'friendship_unlocked': {
                if (typeof msg.fromUserId === 'string' && typeof msg.nodeId === 'string') {
                    this.callbacks.onFriendshipUnlocked?.(msg.fromUserId, msg.nodeId);
                }
                break;
            }
            case 'world_state': {
                if (msg.world && typeof msg.world === 'object') {
                    this.callbacks.onWorldState?.(msg.world as RoomWorldState);
                }
                break;
            }
            case 'world_lantern': {
                if (
                    typeof msg.fromUserId === 'string' &&
                    typeof msg.zoneId === 'string' &&
                    typeof msg.lanternId === 'string'
                ) {
                    this.callbacks.onWorldLantern?.(
                        msg.fromUserId,
                        msg.zoneId,
                        msg.lanternId,
                        Boolean(msg.lit),
                    );
                }
                break;
            }
            case 'world_blessing': {
                if (
                    typeof msg.fromUserId === 'string' &&
                    (msg.kind === 'woodsFogClear' || msg.kind === 'stillMirror') &&
                    typeof msg.remainingMs === 'number'
                ) {
                    this.callbacks.onWorldBlessing?.(msg.fromUserId, msg.kind, msg.remainingMs);
                }
                break;
            }
            case 'world_tide': {
                if (typeof msg.fromUserId === 'string' && typeof msg.highTide === 'boolean') {
                    const tideLevel: TideLevel = isTideLevel(msg.tideLevel)
                        ? msg.tideLevel
                        : msg.highTide
                          ? 'high'
                          : 'low';
                    this.callbacks.onWorldTide?.(msg.fromUserId, tideLevel === 'high', tideLevel);
                }
                break;
            }
            case 'scry_prop_place': {
                const p = msg.prop as Partial<RoomScryProp> | undefined;
                if (
                    p &&
                    typeof p.ownerUserId === 'string' &&
                    typeof p.zoneId === 'string' &&
                    typeof p.x === 'number' &&
                    typeof p.y === 'number' &&
                    typeof p.z === 'number' &&
                    typeof p.yaw === 'number'
                ) {
                    this.callbacks.onScryPropPlace?.({
                        ownerUserId: p.ownerUserId,
                        ownerName: typeof p.ownerName === 'string' ? p.ownerName : 'Wanderer',
                        zoneId: p.zoneId,
                        x: p.x,
                        y: p.y,
                        z: p.z,
                        yaw: p.yaw,
                    });
                }
                break;
            }
            case 'scry_prop_remove': {
                if (typeof msg.ownerUserId === 'string') {
                    this.callbacks.onScryPropRemove?.(msg.ownerUserId);
                }
                break;
            }
            case 'double_bench_place': {
                const b = msg.bench as Partial<RoomDoubleBench> | undefined;
                if (
                    b &&
                    typeof b.ownerUserId === 'string' &&
                    typeof b.zoneId === 'string' &&
                    typeof b.x === 'number' &&
                    typeof b.y === 'number' &&
                    typeof b.z === 'number' &&
                    typeof b.yaw === 'number'
                ) {
                    this.callbacks.onDoubleBenchPlace?.({
                        ownerUserId: b.ownerUserId,
                        ownerName: typeof b.ownerName === 'string' ? b.ownerName : 'Wanderer',
                        zoneId: b.zoneId,
                        x: b.x,
                        y: b.y,
                        z: b.z,
                        yaw: b.yaw,
                    });
                }
                break;
            }
            case 'double_bench_remove': {
                if (typeof msg.ownerUserId === 'string') {
                    this.callbacks.onDoubleBenchRemove?.(msg.ownerUserId);
                }
                break;
            }
            case 'tree_place': {
                const t = msg.tree as Partial<RoomChristmasTree> | undefined;
                if (
                    t &&
                    typeof t.ownerUserId === 'string' &&
                    typeof t.zoneId === 'string' &&
                    typeof t.x === 'number' &&
                    typeof t.y === 'number' &&
                    typeof t.z === 'number' &&
                    typeof t.yaw === 'number' &&
                    Array.isArray(t.ornaments)
                ) {
                    this.callbacks.onChristmasTreePlace?.(t as RoomChristmasTree);
                }
                break;
            }
            case 'tree_decorate': {
                const t = msg.tree as Partial<RoomChristmasTree> | undefined;
                if (t && typeof t.ownerUserId === 'string' && Array.isArray(t.ornaments)) {
                    const slot = typeof msg.changedSlotIndex === 'number' ? msg.changedSlotIndex : null;
                    this.callbacks.onChristmasTreeDecorate?.(t as RoomChristmasTree, slot);
                }
                break;
            }
            case 'tree_remove': {
                if (typeof msg.ownerUserId === 'string') {
                    this.callbacks.onChristmasTreeRemove?.(msg.ownerUserId);
                }
                break;
            }
            case 'paper_boat_place': {
                const b = msg.boat as Partial<RoomPaperBoat> | undefined;
                if (
                    b &&
                    typeof b.id === 'string' &&
                    typeof b.ownerUserId === 'string' &&
                    typeof b.zoneId === 'string' &&
                    typeof b.message === 'string' &&
                    typeof b.x === 'number' &&
                    typeof b.y === 'number' &&
                    typeof b.z === 'number' &&
                    typeof b.yaw === 'number'
                ) {
                    this.callbacks.onPaperBoatPlace?.({
                        id: b.id,
                        ownerUserId: b.ownerUserId,
                        ownerName: typeof b.ownerName === 'string' ? b.ownerName : 'Wanderer',
                        zoneId: b.zoneId,
                        x: b.x,
                        y: b.y,
                        z: b.z,
                        yaw: b.yaw,
                        message: b.message,
                        visibility: b.visibility === 'friends' ? 'friends' : 'public',
                        variant:
                            b.variant === 'Starlight' || b.variant === 'Blush'
                                ? b.variant
                                : 'Parchment',
                        createdAt: typeof b.createdAt === 'number' ? b.createdAt : Date.now(),
                    });
                }
                break;
            }
            case 'paper_boat_remove': {
                if (typeof msg.boatId === 'string') {
                    this.callbacks.onPaperBoatRemove?.(msg.boatId);
                }
                break;
            }
        }
    }

    private sendRaw(payload: unknown): void {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
        this.ws.send(JSON.stringify(payload));
    }
}
