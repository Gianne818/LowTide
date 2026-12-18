import { CLOAK_PALETTES, type CloakId } from '../assets/palettes/cosmetics';
import type { AudioEngine } from '../environment/AudioEngine';
import type {
    BotDifficulty,
    MultiplayerCanvasGame,
    MultiplayerGameCallbacks,
    MultiplayerHudSnapshot,
    MultiplayerPeer,
    MultiplayerPhase,
} from './multiplayerTypes';

const RINK_W = 340;
const RINK_H = 520;
const HUD_TOP_HEADROOM = 56;
const RINK_PAD_X = 12;
const RINK_PAD_BOTTOM = 14;
const RINK_CORNER_R = 26;

const GOAL_W = 128;
const GOAL_LEFT = (RINK_W - GOAL_W) * 0.5;
const GOAL_RIGHT = (RINK_W + GOAL_W) * 0.5;
const GOAL_CREASE_R = 64;

const CENTER_X = RINK_W * 0.5;
const CENTER_Y = RINK_H * 0.5;
const WHIRLPOOL_R = 52;

const PUCK_R = 13;
const STRIKER_R = 26;

const WIN_GOALS = 7;
const SERVE_PAUSE_SEC = 0.85;
const SYNC_INTERVAL_SEC = 0.04; // ~25 Hz

const PUCK_FRICTION = 0.994; // per 60Hz tick
const MAX_PUCK_SPEED = 740;
const MIN_STRIKE_SPEED = 240;
const SELF_FOLLOW_RATE = 26;
const BOT_MAX_SPEED = 325;

interface TrailPoint {
    x: number;
    y: number;
    alpha: number;
}

interface RippleEffect {
    x: number;
    y: number;
    r: number;
    maxR: number;
    alpha: number;
    color: string;
}

interface SparkParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    size: number;
    color: string;
}

function clamp(v: number, min: number, max: number): number {
    return v < min ? min : v > max ? max : v;
}

function safeColor(color: string | undefined | null, fallback: string): string {
    if (!color || typeof color !== 'string') return fallback;
    const trimmed = color.trim();
    if (!trimmed) return fallback;
    const palette = CLOAK_PALETTES[trimmed as CloakId];
    if (palette?.swatchHex) return palette.swatchHex;
    if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed) || /^rgba?\(/.test(trimmed) || /^hsla?\(/.test(trimmed)) {
        return trimmed;
    }
    return fallback;
}

export class ShellSmashGame implements MultiplayerCanvasGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: MultiplayerGameCallbacks;

    private active = false;
    private disposed = false;
    private rafId: number | null = null;
    private lastFrameTime = 0;
    private elapsedSec = 0;

    // Canvas & rink viewport mapping (in CSS pixels)
    private viewW = 360;
    private viewH = 600;
    private rinkScale = 1;
    private rinkOffsetX = 10;
    private rinkOffsetY = HUD_TOP_HEADROOM;

    // Match & multiplayer state
    private phase: MultiplayerPhase = 'lobby';
    private isBotMatch = false;
    private botDifficulty: BotDifficulty = 'medium';
    private isHost = false;
    private sessionId: string | null = null;
    private peerUserId: string | null = null;
    private peerName: string | null = null;
    private peerCloakColor = '#f7a69c';
    private bannerTitle: string | null = null;
    private bannerSub: string | null = null;
    private statusOverride: string | null = null;
    private matchFinishedEmitted = false;

    // Scores (always from local player's perspective: self = bottom, peer = top)
    private selfGoals = 0;
    private peerGoals = 0;

    // Rink physics entities (in local view coordinates: self is ALWAYS bottom, peer/bot is ALWAYS top)
    private puckX = CENTER_X;
    private puckY = CENTER_Y;
    private puckVx = 0;
    private puckVy = 0;

    private selfX = CENTER_X;
    private selfY = RINK_H - 86;
    private selfVx = 0;
    private selfVy = 0;
    private selfTargetX = CENTER_X;
    private selfTargetY = RINK_H - 86;

    private peerX = CENTER_X;
    private peerY = 86;
    private peerVx = 0;
    private peerVy = 0;
    private peerTargetX = CENTER_X;
    private peerTargetY = 86;

    // Guest smoothing targets (in local mirrored coordinates)
    private guestNetPuckX = CENTER_X;
    private guestNetPuckY = CENTER_Y;
    private guestNetPuckVx = 0;
    private guestNetPuckVy = 0;
    private guestHasState = false;

    // Serve, whirlpool & network cadence
    private serveTimer = 0;
    private serveTowardSelf = true;
    private whirlpoolCooldown = 0;
    private syncAccum = 0;
    private pendingHitCue = false;

    // Bot AI personality jitter
    private botAimOffset = 0;
    private botAimTimer = 0;

    // Input state
    private activePointerId: number | null = null;

    // Visual effects
    private trail: TrailPoint[] = [];
    private ripples: RippleEffect[] = [];
    private sparks: SparkParticle[] = [];
    private goalFlashAlpha = 0;
    private goalFlashColor = '#7cf7e4';
    private goalFlashLabel = '';

    // Bound event handlers
    private readonly onPointerDownBound: (e: PointerEvent) => void;
    private readonly onPointerMoveBound: (e: PointerEvent) => void;
    private readonly onPointerUpBound: (e: PointerEvent) => void;
    private readonly tickBound: (now: number) => void;

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: MultiplayerGameCallbacks
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('ShellSmashGame: failed to acquire 2D canvas context');
        }
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.canvas.style.touchAction = 'none';

        this.onPointerDownBound = (e) => this.handlePointerDown(e);
        this.onPointerMoveBound = (e) => this.handlePointerMove(e);
        this.onPointerUpBound = (e) => this.handlePointerUp(e);
        this.tickBound = (now) => this.tick(now);

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
        this.canvas.addEventListener('pointerup', this.onPointerUpBound);
        this.canvas.addEventListener('pointercancel', this.onPointerUpBound);

        this.resize();
        this.emitSnapshot();
    }

    public setActive(next: boolean): void {
        if (this.disposed) return;
        this.active = next;
        if (next) {
            this.resize();
            this.lastFrameTime = performance.now();
            if (this.rafId === null) {
                this.rafId = requestAnimationFrame(this.tickBound);
            }
            this.emitSnapshot();
        } else {
            this.activePointerId = null;
            if (this.rafId !== null) {
                cancelAnimationFrame(this.rafId);
                this.rafId = null;
            }
        }
    }

    public resize(): void {
        if (this.disposed) return;
        const rect = this.canvas.getBoundingClientRect();
        const cssW = Math.max(240, Math.floor(rect.width || this.canvas.clientWidth || 360));
        const cssH = Math.max(320, Math.floor(rect.height || this.canvas.clientHeight || 560));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        this.viewW = cssW;
        this.viewH = cssH;

        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const availW = Math.max(120, cssW - RINK_PAD_X * 2);
        const availH = Math.max(160, cssH - HUD_TOP_HEADROOM - RINK_PAD_BOTTOM);
        this.rinkScale = Math.min(availW / RINK_W, availH / RINK_H);

        const drawnW = RINK_W * this.rinkScale;
        const drawnH = RINK_H * this.rinkScale;
        this.rinkOffsetX = (cssW - drawnW) * 0.5;
        this.rinkOffsetY = HUD_TOP_HEADROOM + (availH - drawnH) * 0.5;

        this.render();
    }

    public startBotMatch(difficulty?: BotDifficulty): void {
        if (this.disposed) return;
        if (difficulty) this.botDifficulty = difficulty;
        this.leaveMatch(false);
        this.isBotMatch = true;
        this.isHost = true;
        this.peerUserId = null;
        this.peerName =
            this.botDifficulty === 'easy'
                ? 'Chill Bot'
                : this.botDifficulty === 'hard'
                  ? 'Clever Bot'
                  : 'Coastal Bot';
        this.peerCloakColor = '#f7a69c';
        this.sessionId = null;
        this.statusOverride = null;
        this.beginFreshMatch();
    }

    public invitePeer(peer: MultiplayerPeer): void {
        if (this.disposed) return;
        this.leaveMatch(false);
        this.isBotMatch = false;
        this.isHost = true;
        this.peerUserId = peer.userId;
        this.peerName = peer.displayName;
        this.peerCloakColor = safeColor(peer.cloakColor, '#f7a69c');
        this.sessionId = `sh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        this.phase = 'inviting';
        this.bannerTitle = `Inviting ${peer.displayName}`;
        this.bannerSub = 'Waiting for them to step up to the tidepool…';
        this.statusOverride = null;

        const selfUser = this.callbacks.getSelfUser();
        this.callbacks.sendPeerMsg(peer.userId, {
            kind: 'invite',
            sessionId: this.sessionId,
            cloakColor: safeColor(selfUser.cloakColor, '#7cf7e4'),
        });
        this.emitSnapshot();
    }

    public acceptInvite(
        fromUserId: string,
        fromName: string,
        sessionId: string,
        peerCloakColor?: string
    ): void {
        if (this.disposed) return;
        this.leaveMatch(false);
        this.isBotMatch = false;
        this.isHost = false;
        this.peerUserId = fromUserId;
        this.peerName = fromName;
        this.peerCloakColor = safeColor(peerCloakColor, '#f7a69c');
        this.sessionId = sessionId;
        this.statusOverride = null;

        const selfUser = this.callbacks.getSelfUser();
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_accept',
            sessionId,
            cloakColor: safeColor(selfUser.cloakColor, '#7cf7e4'),
        });

        this.beginFreshMatch();
    }

    public declineInvite(fromUserId: string, sessionId: string): void {
        if (this.disposed) return;
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_decline',
            sessionId,
        });
    }

    public leaveMatch(notifyPeer = true): void {
        if (this.disposed) return;
        if (notifyPeer && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'leave',
                sessionId: this.sessionId,
            });
        }
        this.phase = 'lobby';
        this.isBotMatch = false;
        this.isHost = false;
        this.peerUserId = null;
        this.peerName = null;
        this.sessionId = null;
        this.bannerTitle = null;
        this.bannerSub = null;
        this.statusOverride = null;
        this.selfGoals = 0;
        this.peerGoals = 0;
        this.matchFinishedEmitted = false;
        this.guestHasState = false;
        this.activePointerId = null;
        this.resetPositions(true);
        this.trail = [];
        this.ripples = [];
        this.sparks = [];
        this.goalFlashAlpha = 0;
        this.emitSnapshot();
    }

    public requestRematch(): void {
        if (this.disposed) return;
        if (this.isBotMatch) {
            this.startBotMatch();
            return;
        }
        if (!this.peerUserId || !this.sessionId) {
            this.startBotMatch();
            return;
        }
        this.callbacks.sendPeerMsg(this.peerUserId, {
            kind: 'rematch',
            sessionId: this.sessionId,
        });
        this.beginFreshMatch();
        if (this.isHost) {
            this.broadcastHostState();
        }
    }

    public handlePeerMsg(
        fromUserId: string,
        fromName: string,
        payload: Record<string, unknown>
    ): void {
        if (this.disposed) return;
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        const sid = typeof payload.sessionId === 'string' ? payload.sessionId : '';

        if (kind === 'invite_accept') {
            if (this.phase !== 'inviting' || !this.sessionId || sid !== this.sessionId) return;
            if (this.peerUserId && fromUserId !== this.peerUserId) return;
            this.peerName = fromName || this.peerName;
            if (typeof payload.cloakColor === 'string') {
                this.peerCloakColor = safeColor(payload.cloakColor, this.peerCloakColor);
            }
            this.beginFreshMatch();
            this.broadcastHostState();
            return;
        }

        if (kind === 'invite_decline') {
            if (this.phase !== 'inviting' || !this.sessionId || sid !== this.sessionId) return;
            this.peerUserId = null;
            this.peerName = null;
            this.sessionId = null;
            this.isHost = false;
            this.phase = 'lobby';
            this.bannerTitle = null;
            this.bannerSub = null;
            this.statusOverride = `${fromName} declined the invite`;
            this.emitSnapshot();
            return;
        }

        // All remaining messages require an active matching session
        if (!this.sessionId || sid !== this.sessionId || fromUserId !== this.peerUserId) {
            return;
        }

        if (kind === 'leave') {
            const leftName = this.peerName ?? fromName;
            this.peerUserId = null;
            this.peerName = null;
            this.sessionId = null;
            this.isHost = false;
            this.phase = 'lobby';
            this.bannerTitle = null;
            this.bannerSub = null;
            this.statusOverride = `${leftName} left the rink`;
            this.resetPositions(true);
            this.emitSnapshot();
            return;
        }

        if (kind === 'rematch') {
            if (this.phase === 'ended' || (this.phase === 'playing' && (this.selfGoals > 0 || this.peerGoals > 0))) {
                this.beginFreshMatch();
                if (this.isHost) {
                    this.broadcastHostState();
                }
            }
            return;
        }

        if (kind === 'paddle' && this.isHost && this.phase === 'playing') {
            const nx = typeof payload.x === 'number' && Number.isFinite(payload.x) ? payload.x : null;
            const ny = typeof payload.y === 'number' && Number.isFinite(payload.y) ? payload.y : null;
            if (nx === null || ny === null) return;
            // Guest plays on their bottom half (ny in [0.5..1]); mirror Y onto host's top half
            const mappedX = clamp(nx * RINK_W, STRIKER_R, RINK_W - STRIKER_R);
            const mappedY = clamp((1 - ny) * RINK_H, STRIKER_R, CENTER_Y - STRIKER_R);
            this.peerTargetX = mappedX;
            this.peerTargetY = mappedY;
            return;
        }

        if (kind === 'state' && !this.isHost && (this.phase === 'playing' || this.phase === 'ended')) {
            this.applyHostStateOnGuest(payload);
        }
    }

    public dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.active = false;
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
        this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
        this.canvas.removeEventListener('pointerup', this.onPointerUpBound);
        this.canvas.removeEventListener('pointercancel', this.onPointerUpBound);
    }

    // -------------------------------------------------------------------------
    // Match Lifecycle
    // -------------------------------------------------------------------------

    private beginFreshMatch(): void {
        this.phase = 'playing';
        this.selfGoals = 0;
        this.peerGoals = 0;
        this.bannerTitle = null;
        this.bannerSub = null;
        this.statusOverride = null;
        this.matchFinishedEmitted = false;
        this.guestHasState = false;
        this.syncAccum = 0;
        this.pendingHitCue = false;
        this.trail = [];
        this.ripples = [];
        this.sparks = [];
        this.goalFlashAlpha = 0;
        this.resetPositions(true);
        this.serveTimer = 0.65;
        this.emitSnapshot();
    }

    private resetPositions(towardSelf: boolean): void {
        this.selfX = CENTER_X;
        this.selfY = RINK_H - 86;
        this.selfVx = 0;
        this.selfVy = 0;
        this.selfTargetX = this.selfX;
        this.selfTargetY = this.selfY;

        this.peerX = CENTER_X;
        this.peerY = 86;
        this.peerVx = 0;
        this.peerVy = 0;
        this.peerTargetX = this.peerX;
        this.peerTargetY = this.peerY;

        this.serveTowardSelf = towardSelf;
        this.puckX = CENTER_X;
        this.puckY = towardSelf ? CENTER_Y + 34 : CENTER_Y - 34;
        this.puckVx = 0;
        this.puckVy = 0;
        this.guestNetPuckX = this.puckX;
        this.guestNetPuckY = this.puckY;
        this.guestNetPuckVx = 0;
        this.guestNetPuckVy = 0;
        this.whirlpoolCooldown = 0;
    }

    private finishMatch(won: boolean): void {
        if (this.matchFinishedEmitted) return;
        this.matchFinishedEmitted = true;
        this.phase = 'ended';
        this.bannerTitle = won ? 'Victory!' : 'Tide Turned';
        this.bannerSub = won
            ? `You won ${this.selfGoals}–${this.peerGoals} against ${this.peerName ?? 'Opponent'}`
            : `${this.peerName ?? 'Opponent'} took the match ${this.peerGoals}–${this.selfGoals}`;

        if (won) {
            this.audio.playMilestoneCue();
            this.spawnBurst(CENTER_X, CENTER_Y, '#7cf7e4', 24);
        } else {
            this.audio.playGlassKalimbaNote(60);
        }

        const score = this.selfGoals * 100 + (won ? 200 : 0);
        this.emitSnapshot();
        this.callbacks.onMatchFinish(score, won);
    }

    private emitSnapshot(): void {
        let statusText: string;
        if (this.statusOverride) {
            statusText = this.statusOverride;
        } else if (this.phase === 'lobby') {
            statusText = 'First to 7 goals · Challenge a friend or Coastal Bot';
        } else if (this.phase === 'inviting') {
            statusText = `Inviting ${this.peerName ?? 'wanderer'}…`;
        } else if (this.phase === 'playing') {
            statusText = `First to ${WIN_GOALS} · Drag to strike`;
        } else {
            statusText = this.selfGoals > this.peerGoals ? 'Match complete · You won!' : 'Match complete';
        }

        const snapshot: MultiplayerHudSnapshot = {
            phase: this.phase,
            statusText,
            scoreText: `${this.selfGoals} – ${this.peerGoals}`,
            peerName: this.peerName,
            bannerTitle: this.bannerTitle,
            bannerSub: this.bannerSub,
            canRematch: this.phase === 'ended',
            isBotMatch: this.isBotMatch,
        };
        this.callbacks.onSnapshot(snapshot);
    }

    // -------------------------------------------------------------------------
    // Networking (Host Broadcast & Guest Sync)
    // -------------------------------------------------------------------------

    private broadcastHostState(): void {
        if (!this.peerUserId || !this.sessionId) return;
        const payload: Record<string, unknown> = {
            kind: 'state',
            sessionId: this.sessionId,
            px: Math.round(this.puckX * 10) / 10,
            py: Math.round(this.puckY * 10) / 10,
            pvx: Math.round(this.puckVx * 10) / 10,
            pvy: Math.round(this.puckVy * 10) / 10,
            hx: Math.round(this.selfX * 10) / 10,
            hy: Math.round(this.selfY * 10) / 10,
            hs: this.selfGoals,
            gs: this.peerGoals,
            serve: Math.round(this.serveTimer * 100) / 100,
            ended: this.phase === 'ended',
        };
        if (this.pendingHitCue) {
            payload.hit = true;
            this.pendingHitCue = false;
        }
        this.callbacks.sendPeerMsg(this.peerUserId, payload);
    }

    private sendGuestPaddle(): void {
        if (!this.peerUserId || !this.sessionId) return;
        const nx = clamp(this.selfX / RINK_W, 0, 1);
        const ny = clamp(this.selfY / RINK_H, 0, 1);
        this.callbacks.sendPeerMsg(this.peerUserId, {
            kind: 'paddle',
            sessionId: this.sessionId,
            x: Math.round(nx * 1000) / 1000,
            y: Math.round(ny * 1000) / 1000,
        });
    }

    private applyHostStateOnGuest(payload: Record<string, unknown>): void {
        const px = typeof payload.px === 'number' ? payload.px : this.puckX;
        const py = typeof payload.py === 'number' ? payload.py : RINK_H - this.puckY;
        const pvx = typeof payload.pvx === 'number' ? payload.pvx : 0;
        const pvy = typeof payload.pvy === 'number' ? payload.pvy : 0;
        const hx = typeof payload.hx === 'number' ? payload.hx : CENTER_X;
        const hy = typeof payload.hy === 'number' ? payload.hy : RINK_H - 86;
        const hs = typeof payload.hs === 'number' ? Math.max(0, Math.floor(payload.hs)) : this.peerGoals;
        const gs = typeof payload.gs === 'number' ? Math.max(0, Math.floor(payload.gs)) : this.selfGoals;
        const serve = typeof payload.serve === 'number' ? Math.max(0, payload.serve) : 0;
        const ended = payload.ended === true;
        const hit = payload.hit === true;

        // Mirror Y so guest always plays on the bottom half
        this.guestNetPuckX = px;
        this.guestNetPuckY = RINK_H - py;
        this.guestNetPuckVx = pvx;
        this.guestNetPuckVy = -pvy;

        this.peerTargetX = clamp(hx, STRIKER_R, RINK_W - STRIKER_R);
        this.peerTargetY = clamp(RINK_H - hy, STRIKER_R, CENTER_Y - STRIKER_R);
        this.serveTimer = serve;

        if (!this.guestHasState) {
            this.guestHasState = true;
            this.puckX = this.guestNetPuckX;
            this.puckY = this.guestNetPuckY;
            this.puckVx = this.guestNetPuckVx;
            this.puckVy = this.guestNetPuckVy;
            this.peerX = this.peerTargetX;
            this.peerY = this.peerTargetY;
        }

        if (hit) {
            const speed = Math.hypot(this.guestNetPuckVx, this.guestNetPuckVy);
            const pitch = clamp(1.0 + speed / 1200, 0.95, 1.55);
            this.audio.playWaterPlop(pitch, 0.14);
            this.spawnRipple(this.puckX, this.puckY, 34, '#7cf7e4');
        }

        // Detect score change from guest perspective (guest score = gs, host score = hs)
        const prevSelf = this.selfGoals;
        const prevPeer = this.peerGoals;
        if (gs !== prevSelf || hs !== prevPeer) {
            this.selfGoals = gs;
            this.peerGoals = hs;
            const selfScored = gs > prevSelf;
            this.triggerGoalVisualAndAudio(selfScored);
            this.trail = [];
            this.emitSnapshot();
        }

        if ((ended || this.selfGoals >= WIN_GOALS || this.peerGoals >= WIN_GOALS) && !this.matchFinishedEmitted) {
            this.finishMatch(this.selfGoals >= this.peerGoals);
        }
    }

    // -------------------------------------------------------------------------
    // Input Handling
    // -------------------------------------------------------------------------

    private screenToRink(clientX: number, clientY: number): { x: number; y: number } {
        const rect = this.canvas.getBoundingClientRect();
        const localX = clientX - rect.left;
        const localY = clientY - rect.top;
        return {
            x: (localX - this.rinkOffsetX) / this.rinkScale,
            y: (localY - this.rinkOffsetY) / this.rinkScale,
        };
    }

    private setSelfTargetFromPointer(e: PointerEvent): void {
        const pt = this.screenToRink(e.clientX, e.clientY);
        this.selfTargetX = clamp(pt.x, STRIKER_R, RINK_W - STRIKER_R);
        this.selfTargetY = clamp(pt.y, CENTER_Y + STRIKER_R, RINK_H - STRIKER_R);
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.phase !== 'playing') return;
        e.preventDefault();
        this.activePointerId = e.pointerId;
        try {
            this.canvas.setPointerCapture(e.pointerId);
        } catch {
            // Pointer capture may fail on synthetic events
        }
        this.setSelfTargetFromPointer(e);
    }

    private handlePointerMove(e: PointerEvent): void {
        if (!this.active || this.phase !== 'playing') return;
        if (this.activePointerId !== e.pointerId) return;
        e.preventDefault();
        this.setSelfTargetFromPointer(e);
    }

    private handlePointerUp(e: PointerEvent): void {
        if (this.activePointerId !== e.pointerId) return;
        this.activePointerId = null;
        try {
            if (this.canvas.hasPointerCapture(e.pointerId)) {
                this.canvas.releasePointerCapture(e.pointerId);
            }
        } catch {
            // Ignore
        }
    }

    // -------------------------------------------------------------------------
    // Main Loop & Simulation
    // -------------------------------------------------------------------------

    private tick(now: number): void {
        if (!this.active || this.disposed) {
            this.rafId = null;
            return;
        }
        const rawDt = (now - this.lastFrameTime) / 1000;
        this.lastFrameTime = now;
        const dt = clamp(rawDt, 0.001, 0.05);
        this.elapsedSec += dt;

        this.updateEffects(dt);

        if (this.phase === 'playing') {
            if (this.isHost || this.isBotMatch) {
                this.updateAuthoritative(dt);
                if (!this.isBotMatch) {
                    this.syncAccum += dt;
                    if (this.syncAccum >= SYNC_INTERVAL_SEC) {
                        this.syncAccum = 0;
                        this.broadcastHostState();
                    }
                }
            } else {
                this.updateGuest(dt);
                this.syncAccum += dt;
                if (this.syncAccum >= SYNC_INTERVAL_SEC) {
                    this.syncAccum = 0;
                    this.sendGuestPaddle();
                }
            }
        } else if (this.phase === 'lobby' || this.phase === 'inviting') {
            // Gentle ambient float for the pearl puck on the rink
            this.puckX = CENTER_X + Math.cos(this.elapsedSec * 1.1) * 14;
            this.puckY = CENTER_Y + Math.sin(this.elapsedSec * 1.4) * 10;
        }

        this.render();
        this.rafId = requestAnimationFrame(this.tickBound);
    }

    private updateSelfStriker(dt: number): void {
        const prevX = this.selfX;
        const prevY = this.selfY;
        const blend = 1 - Math.exp(-SELF_FOLLOW_RATE * dt);
        this.selfX = clamp(this.selfX + (this.selfTargetX - this.selfX) * blend, STRIKER_R, RINK_W - STRIKER_R);
        this.selfY = clamp(
            this.selfY + (this.selfTargetY - this.selfY) * blend,
            CENTER_Y + STRIKER_R,
            RINK_H - STRIKER_R
        );
        this.selfVx = (this.selfX - prevX) / dt;
        this.selfVy = (this.selfY - prevY) / dt;
    }

    private updateBotStriker(dt: number): void {
        const botSpeed =
            this.botDifficulty === 'easy'
                ? 172
                : this.botDifficulty === 'hard'
                  ? BOT_MAX_SPEED
                  : 245;
        const jitterSpan =
            this.botDifficulty === 'easy'
                ? 64
                : this.botDifficulty === 'hard'
                  ? 18
                  : 36;
        this.botAimTimer -= dt;
        if (this.botAimTimer <= 0) {
            this.botAimTimer = (this.botDifficulty === 'easy' ? 0.85 : 0.55) + Math.random() * 0.55;
            this.botAimOffset = (Math.random() - 0.5) * jitterSpan;
        }

        let desiredX = CENTER_X + this.botAimOffset * 0.6;
        let desiredY = 76;

        if (this.serveTimer > 0) {
            desiredX = CENTER_X;
            desiredY = 82;
        } else if (this.puckY < CENTER_Y + 24) {
            // Puck is in or entering the bot's half — anticipate & strike
            const leadTime = this.puckVy < -40 ? clamp((this.puckY - this.peerY) / Math.abs(this.puckVy), 0, 0.22) : 0.08;
            let predictedX = this.puckX + this.puckVx * leadTime;
            if (predictedX < PUCK_R) predictedX = PUCK_R + (PUCK_R - predictedX);
            if (predictedX > RINK_W - PUCK_R) predictedX = RINK_W - PUCK_R - (predictedX - (RINK_W - PUCK_R));

            if (this.puckY < this.peerY - 6) {
                // Puck slipped behind bot — swing around to avoid own-goal
                desiredX = predictedX < CENTER_X ? predictedX + STRIKER_R * 1.3 : predictedX - STRIKER_R * 1.3;
                desiredY = Math.max(STRIKER_R + 4, this.puckY - 12);
            } else {
                desiredX = predictedX + this.botAimOffset * 0.35;
                desiredY = clamp(this.puckY - 10, STRIKER_R + 6, CENTER_Y - STRIKER_R - 4);
            }
        } else if (this.puckVy < -80) {
            // Puck heading up from bottom half — position defensively along trajectory
            const tToTop = clamp((this.puckY - 110) / Math.abs(this.puckVy), 0, 0.5);
            const interceptX = clamp(this.puckX + this.puckVx * tToTop, GOAL_LEFT + 12, GOAL_RIGHT - 12);
            desiredX = interceptX + this.botAimOffset * 0.45;
            desiredY = 88;
        } else {
            // Puck is slow in bottom half — patrol near crease
            desiredX = clamp(CENTER_X + (this.puckX - CENTER_X) * 0.45, GOAL_LEFT + 10, GOAL_RIGHT - 10);
            desiredY = 74;
        }

        desiredX = clamp(desiredX, STRIKER_R, RINK_W - STRIKER_R);
        desiredY = clamp(desiredY, STRIKER_R, CENTER_Y - STRIKER_R);

        const prevX = this.peerX;
        const prevY = this.peerY;
        const dx = desiredX - this.peerX;
        const dy = desiredY - this.peerY;
        const dist = Math.hypot(dx, dy);
        const maxStep = botSpeed * dt;
        if (dist > 0.5) {
            const step = Math.min(dist, maxStep);
            this.peerX = clamp(this.peerX + (dx / dist) * step, STRIKER_R, RINK_W - STRIKER_R);
            this.peerY = clamp(this.peerY + (dy / dist) * step, STRIKER_R, CENTER_Y - STRIKER_R);
        }
        this.peerVx = (this.peerX - prevX) / dt;
        this.peerVy = (this.peerY - prevY) / dt;
    }

    private updateRemotePeerStriker(dt: number): void {
        const prevX = this.peerX;
        const prevY = this.peerY;
        const blend = 1 - Math.exp(-22 * dt);
        this.peerX = clamp(this.peerX + (this.peerTargetX - this.peerX) * blend, STRIKER_R, RINK_W - STRIKER_R);
        this.peerY = clamp(this.peerY + (this.peerTargetY - this.peerY) * blend, STRIKER_R, CENTER_Y - STRIKER_R);
        this.peerVx = (this.peerX - prevX) / dt;
        this.peerVy = (this.peerY - prevY) / dt;
    }

    private updateAuthoritative(dt: number): void {
        const subSteps = 3;
        const subDt = dt / subSteps;

        if (this.whirlpoolCooldown > 0) {
            this.whirlpoolCooldown = Math.max(0, this.whirlpoolCooldown - dt);
        }

        for (let s = 0; s < subSteps; s++) {
            this.updateSelfStriker(subDt);
            if (this.isBotMatch) {
                this.updateBotStriker(subDt);
            } else {
                this.updateRemotePeerStriker(subDt);
            }

            if (this.serveTimer > 0) {
                this.serveTimer = Math.max(0, this.serveTimer - subDt);
                if (this.serveTimer === 0) {
                    // Gentle launch nudge on serve so the puck is immediately live
                    this.puckVx = (Math.random() - 0.5) * 60;
                    this.puckVy = this.serveTowardSelf ? 65 : -65;
                }
                continue;
            }

            // Integrate puck
            this.puckX += this.puckVx * subDt;
            this.puckY += this.puckVy * subDt;

            // Gentle table glide friction
            const drag = Math.pow(PUCK_FRICTION, subDt * 60);
            this.puckVx *= drag;
            this.puckVy *= drag;

            // Center whirlpool swirl boost
            const wDx = this.puckX - CENTER_X;
            const wDy = this.puckY - CENTER_Y;
            const wDist = Math.hypot(wDx, wDy);
            if (wDist < WHIRLPOOL_R - 4) {
                const speed = Math.hypot(this.puckVx, this.puckVy);
                if (speed > 45 && this.whirlpoolCooldown <= 0) {
                    // Slight tangential swirl + 8% speed boost capped at MAX_PUCK_SPEED
                    const boost = Math.min(MAX_PUCK_SPEED, speed * 1.09);
                    const angle = Math.atan2(this.puckVy, this.puckVx) + 0.08;
                    this.puckVx = Math.cos(angle) * boost;
                    this.puckVy = Math.sin(angle) * boost;
                    this.whirlpoolCooldown = 0.55;
                    this.spawnRipple(this.puckX, this.puckY, 32, '#7cf7e4');
                }
            }

            // Wall bounces (left / right)
            if (this.puckX < PUCK_R) {
                this.puckX = PUCK_R;
                this.puckVx = Math.abs(this.puckVx) * 0.94;
                this.onWallBounce(PUCK_R, this.puckY);
            } else if (this.puckX > RINK_W - PUCK_R) {
                this.puckX = RINK_W - PUCK_R;
                this.puckVx = -Math.abs(this.puckVx) * 0.94;
                this.onWallBounce(RINK_W - PUCK_R, this.puckY);
            }

            // Top & bottom rails (excluding goal openings)
            const inGoalMouth = this.puckX > GOAL_LEFT + PUCK_R * 0.35 && this.puckX < GOAL_RIGHT - PUCK_R * 0.35;
            if (!inGoalMouth) {
                if (this.puckY < PUCK_R) {
                    this.puckY = PUCK_R;
                    this.puckVy = Math.abs(this.puckVy) * 0.94;
                    this.onWallBounce(this.puckX, PUCK_R);
                } else if (this.puckY > RINK_H - PUCK_R) {
                    this.puckY = RINK_H - PUCK_R;
                    this.puckVy = -Math.abs(this.puckVy) * 0.94;
                    this.onWallBounce(this.puckX, RINK_H - PUCK_R);
                }
            } else {
                // Goal post corner collisions for crisp deflections
                this.resolveGoalPost(GOAL_LEFT, 0);
                this.resolveGoalPost(GOAL_RIGHT, 0);
                this.resolveGoalPost(GOAL_LEFT, RINK_H);
                this.resolveGoalPost(GOAL_RIGHT, RINK_H);
            }

            // Striker collisions
            this.resolveStrikerCollision(this.selfX, this.selfY, this.selfVx, this.selfVy, true);
            this.resolveStrikerCollision(this.peerX, this.peerY, this.peerVx, this.peerVy, false);

            // Clamp max puck speed
            const speed = Math.hypot(this.puckVx, this.puckVy);
            if (speed > MAX_PUCK_SPEED) {
                const sFactor = MAX_PUCK_SPEED / speed;
                this.puckVx *= sFactor;
                this.puckVy *= sFactor;
            }

            // Goal check
            if (this.puckY < -PUCK_R * 0.9) {
                this.onGoalScored(true);
                break;
            }
            if (this.puckY > RINK_H + PUCK_R * 0.9) {
                this.onGoalScored(false);
                break;
            }
        }

        // Record pearl trail
        this.pushTrailPoint();
    }

    private updateGuest(dt: number): void {
        this.updateSelfStriker(dt);
        this.updateRemotePeerStriker(dt);

        if (this.serveTimer > 0) {
            this.serveTimer = Math.max(0, this.serveTimer - dt);
        }

        if (this.guestHasState) {
            // Extrapolate slightly + blend toward authoritative host snapshot
            this.guestNetPuckX += this.guestNetPuckVx * dt;
            this.guestNetPuckY += this.guestNetPuckVy * dt;
            const blend = 1 - Math.exp(-20 * dt);
            this.puckX += (this.guestNetPuckX - this.puckX) * blend;
            this.puckY += (this.guestNetPuckY - this.puckY) * blend;
            this.puckVx = this.guestNetPuckVx;
            this.puckVy = this.guestNetPuckVy;
        }

        this.pushTrailPoint();
    }

    private resolveGoalPost(postX: number, postY: number): void {
        const dx = this.puckX - postX;
        const dy = this.puckY - postY;
        const dist = Math.hypot(dx, dy);
        const minDist = PUCK_R + 4;
        if (dist > 0.001 && dist < minDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            this.puckX = postX + nx * minDist;
            this.puckY = postY + ny * minDist;
            const dot = this.puckVx * nx + this.puckVy * ny;
            if (dot < 0) {
                this.puckVx -= 1.9 * dot * nx;
                this.puckVy -= 1.9 * dot * ny;
                this.onWallBounce(postX, postY);
            }
        }
    }

    private resolveStrikerCollision(
        sx: number,
        sy: number,
        svx: number,
        svy: number,
        isSelf: boolean
    ): void {
        const dx = this.puckX - sx;
        const dy = this.puckY - sy;
        const dist = Math.hypot(dx, dy);
        const minDist = PUCK_R + STRIKER_R;

        if (dist < minDist) {
            const nx = dist > 0.001 ? dx / dist : 0;
            const ny = dist > 0.001 ? dy / dist : isSelf ? -1 : 1;

            // Push puck outside striker cleanly
            this.puckX = sx + nx * (minDist + 0.5);
            this.puckY = sy + ny * (minDist + 0.5);

            // Relative velocity along contact normal
            const rvx = this.puckVx - svx;
            const rvy = this.puckVy - svy;
            const relNormal = rvx * nx + rvy * ny;

            if (relNormal < 0) {
                const restitution = 0.92;
                const impulse = -(1 + restitution) * relNormal;
                this.puckVx += impulse * nx + svx * 0.25;
                this.puckVy += impulse * ny + svy * 0.25;
            } else {
                // Ensure puck still pops forward if striker scoops it
                this.puckVx += svx * 0.55;
                this.puckVy += svy * 0.55;
            }

            // Guarantee crisp minimum rebound speed so strikes feel snappy
            const postSpeed = Math.hypot(this.puckVx, this.puckVy);
            const strikerSpeed = Math.hypot(svx, svy);
            const minOut = Math.min(MAX_PUCK_SPEED, Math.max(MIN_STRIKE_SPEED, strikerSpeed * 0.72));
            if (postSpeed < minOut) {
                const outNx = postSpeed > 1 ? this.puckVx / postSpeed : nx;
                const outNy = postSpeed > 1 ? this.puckVy / postSpeed : ny;
                this.puckVx = outNx * minOut;
                this.puckVy = outNy * minOut;
            }

            // Keep puck inside rink bounds after separation
            this.puckX = clamp(this.puckX, PUCK_R, RINK_W - PUCK_R);

            const hitX = sx + nx * STRIKER_R;
            const hitY = sy + ny * STRIKER_R;
            const hitSpeed = Math.hypot(this.puckVx, this.puckVy);
            const pitch = clamp(1.12 + hitSpeed / 1350, 1.05, 1.6);
            this.audio.playWaterPlop(pitch, clamp(0.11 + hitSpeed / 4000, 0.11, 0.22));
            this.pendingHitCue = true;

            const color = isSelf
                ? safeColor(this.callbacks.getSelfUser().cloakColor, '#7cf7e4')
                : this.peerCloakColor;
            this.spawnRipple(hitX, hitY, 38, color);
            this.spawnBurst(hitX, hitY, color, 6);
        }
    }

    private onWallBounce(x: number, y: number): void {
        const speed = Math.hypot(this.puckVx, this.puckVy);
        if (speed < 35) return;
        const pitch = clamp(0.88 + speed / 1600, 0.88, 1.32);
        this.audio.playWaterPlop(pitch, clamp(0.08 + speed / 5500, 0.08, 0.16));
        this.pendingHitCue = true;
        this.spawnRipple(x, y, 24, '#7cf7e4');
    }

    private onGoalScored(selfScored: boolean): void {
        if (selfScored) {
            this.selfGoals += 1;
        } else {
            this.peerGoals += 1;
        }

        this.triggerGoalVisualAndAudio(selfScored);
        this.trail = [];

        const matchOver = this.selfGoals >= WIN_GOALS || this.peerGoals >= WIN_GOALS;
        if (matchOver) {
            this.puckVx = 0;
            this.puckVy = 0;
            this.puckX = CENTER_X;
            this.puckY = CENTER_Y;
            this.phase = 'ended';
            if (!this.isBotMatch && this.isHost) {
                this.broadcastHostState();
            }
            this.finishMatch(this.selfGoals >= WIN_GOALS);
            return;
        }

        // Serve toward the conceding player
        this.resetPositions(!selfScored);
        this.serveTimer = SERVE_PAUSE_SEC;
        this.emitSnapshot();
        if (!this.isBotMatch && this.isHost) {
            this.broadcastHostState();
        }
    }

    private triggerGoalVisualAndAudio(selfScored: boolean): void {
        const goalY = selfScored ? 12 : RINK_H - 12;
        const color = selfScored ? '#7cf7e4' : '#f7a69c';
        this.goalFlashAlpha = 0.85;
        this.goalFlashColor = color;
        this.goalFlashLabel = selfScored ? 'GOAL!' : `${this.peerName ?? 'RIVAL'} SCORES`;

        this.spawnRipple(CENTER_X, goalY, 96, color);
        this.spawnBurst(CENTER_X, goalY, color, 18);

        if (selfScored) {
            this.audio.playGlassKalimbaNote(76);
        } else {
            this.audio.playGlassKalimbaNote(64);
        }
    }

    // -------------------------------------------------------------------------
    // Visual Effects
    // -------------------------------------------------------------------------

    private pushTrailPoint(): void {
        const speed = Math.hypot(this.puckVx, this.puckVy);
        if (speed > 60 && this.serveTimer <= 0) {
            this.trail.push({ x: this.puckX, y: this.puckY, alpha: 0.72 });
            if (this.trail.length > 16) {
                this.trail.shift();
            }
        }
    }

    private spawnRipple(x: number, y: number, maxR: number, color: string): void {
        this.ripples.push({ x, y, r: 8, maxR, alpha: 0.75, color });
        if (this.ripples.length > 18) {
            this.ripples.shift();
        }
    }

    private spawnBurst(x: number, y: number, color: string, count: number): void {
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
            const speed = 70 + Math.random() * 170;
            const life = 0.35 + Math.random() * 0.35;
            this.sparks.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life,
                maxLife: life,
                size: 2 + Math.random() * 2.5,
                color,
            });
        }
        if (this.sparks.length > 60) {
            this.sparks.splice(0, this.sparks.length - 60);
        }
    }

    private updateEffects(dt: number): void {
        for (let i = this.trail.length - 1; i >= 0; i--) {
            this.trail[i].alpha -= dt * 3.8;
            if (this.trail[i].alpha <= 0) {
                this.trail.splice(i, 1);
            }
        }
        for (let i = this.ripples.length - 1; i >= 0; i--) {
            const rp = this.ripples[i];
            rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 8.5);
            rp.alpha -= dt * 2.2;
            if (rp.alpha <= 0) {
                this.ripples.splice(i, 1);
            }
        }
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const sp = this.sparks[i];
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.vx *= 0.94;
            sp.vy *= 0.94;
            sp.life -= dt;
            if (sp.life <= 0) {
                this.sparks.splice(i, 1);
            }
        }
        if (this.goalFlashAlpha > 0) {
            this.goalFlashAlpha = Math.max(0, this.goalFlashAlpha - dt * 1.15);
        }
    }

    // -------------------------------------------------------------------------
    // Rendering
    // -------------------------------------------------------------------------

    private render(): void {
        const ctx = this.ctx;
        const w = this.viewW;
        const h = this.viewH;

        // Deep coastal twilight backdrop
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, '#071422');
        bgGrad.addColorStop(0.5, '#0b1e30');
        bgGrad.addColorStop(1, '#06111c');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.translate(this.rinkOffsetX, this.rinkOffsetY);
        ctx.scale(this.rinkScale, this.rinkScale);

        this.drawRinkSurface(ctx);
        this.drawWhirlpool(ctx);
        this.drawScoreWatermarks(ctx);
        this.drawGoalCreases(ctx);
        this.drawRipplesAndSparks(ctx);
        this.drawPuckTrail(ctx);
        this.drawPuck(ctx);

        const selfColor = safeColor(this.callbacks.getSelfUser().cloakColor, '#7cf7e4');
        this.drawShellStriker(ctx, this.peerX, this.peerY, this.peerCloakColor, true);
        this.drawShellStriker(ctx, this.selfX, this.selfY, selfColor, false);

        this.drawRinkRails(ctx);
        this.drawGoalFlash(ctx);

        ctx.restore();
    }

    private traceRoundedRect(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        r: number
    ): void {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    private drawRinkSurface(ctx: CanvasRenderingContext2D): void {
        ctx.save();
        this.traceRoundedRect(ctx, 0, 0, RINK_W, RINK_H, RINK_CORNER_R);
        ctx.clip();

        // Deep sea-glass table gradient
        const tableGrad = ctx.createRadialGradient(
            CENTER_X,
            CENTER_Y,
            20,
            CENTER_X,
            CENTER_Y,
            RINK_H * 0.68
        );
        tableGrad.addColorStop(0, '#133a4c');
        tableGrad.addColorStop(0.55, '#0c2738');
        tableGrad.addColorStop(1, '#071926');
        ctx.fillStyle = tableGrad;
        ctx.fillRect(0, 0, RINK_W, RINK_H);

        // Subtle caustic sea-glass shimmer bands
        ctx.strokeStyle = 'rgba(124, 247, 228, 0.045)';
        ctx.lineWidth = 1.5;
        for (let i = 1; i < 6; i++) {
            const y = (RINK_H / 6) * i;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.bezierCurveTo(
                RINK_W * 0.33,
                y + Math.sin(this.elapsedSec * 0.9 + i) * 7,
                RINK_W * 0.66,
                y - Math.cos(this.elapsedSec * 0.8 + i) * 7,
                RINK_W,
                y
            );
            ctx.stroke();
        }

        // Center dividing line
        ctx.strokeStyle = 'rgba(124, 247, 228, 0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(10, CENTER_Y);
        ctx.lineTo(RINK_W - 10, CENTER_Y);
        ctx.stroke();

        // Subtle recessed goal pockets
        ctx.fillStyle = 'rgba(247, 166, 156, 0.14)';
        ctx.fillRect(GOAL_LEFT, 0, GOAL_W, 8);
        ctx.fillStyle = 'rgba(124, 247, 228, 0.14)';
        ctx.fillRect(GOAL_LEFT, RINK_H - 8, GOAL_W, 8);

        ctx.restore();
    }

    private drawWhirlpool(ctx: CanvasRenderingContext2D): void {
        ctx.save();
        ctx.translate(CENTER_X, CENTER_Y);

        // Outer glowing center ring
        const ringGlow = ctx.createRadialGradient(0, 0, WHIRLPOOL_R * 0.3, 0, 0, WHIRLPOOL_R + 10);
        ringGlow.addColorStop(0, 'rgba(124, 247, 228, 0.14)');
        ringGlow.addColorStop(0.75, 'rgba(124, 247, 228, 0.06)');
        ringGlow.addColorStop(1, 'rgba(124, 247, 228, 0)');
        ctx.fillStyle = ringGlow;
        ctx.beginPath();
        ctx.arc(0, 0, WHIRLPOOL_R + 10, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(124, 247, 228, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, WHIRLPOOL_R, 0, Math.PI * 2);
        ctx.stroke();

        // Gentle rotating whirlpool arcs
        ctx.rotate(this.elapsedSec * 0.85);
        for (let arm = 0; arm < 3; arm++) {
            const baseAngle = (Math.PI * 2 * arm) / 3;
            ctx.beginPath();
            for (let t = 0; t <= 18; t++) {
                const frac = t / 18;
                const r = 8 + frac * (WHIRLPOOL_R - 14);
                const a = baseAngle + frac * 1.85;
                const px = Math.cos(a) * r;
                const py = Math.sin(a) * r;
                if (t === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = 'rgba(124, 247, 228, 0.24)';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.stroke();
        }

        // Center pearl dot
        ctx.fillStyle = 'rgba(218, 255, 249, 0.55)';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    private drawScoreWatermarks(ctx: CanvasRenderingContext2D): void {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 44px system-ui, -apple-system, sans-serif';

        // Top half: opponent score
        ctx.fillStyle = 'rgba(247, 166, 156, 0.14)';
        ctx.fillText(String(this.peerGoals), CENTER_X, CENTER_Y - 104);

        // Bottom half: self score
        ctx.fillStyle = 'rgba(124, 247, 228, 0.15)';
        ctx.fillText(String(this.selfGoals), CENTER_X, CENTER_Y + 108);
        ctx.restore();
    }

    private drawGoalCreases(ctx: CanvasRenderingContext2D): void {
        ctx.save();
        ctx.lineWidth = 2;

        // Top crease (opponent's goal)
        ctx.strokeStyle = 'rgba(247, 166, 156, 0.36)';
        ctx.beginPath();
        ctx.arc(CENTER_X, 0, GOAL_CREASE_R, 0, Math.PI);
        ctx.stroke();

        // Bottom crease (self goal)
        ctx.strokeStyle = 'rgba(124, 247, 228, 0.38)';
        ctx.beginPath();
        ctx.arc(CENTER_X, RINK_H, GOAL_CREASE_R, Math.PI, Math.PI * 2);
        ctx.stroke();

        ctx.restore();
    }

    private drawRinkRails(ctx: CanvasRenderingContext2D): void {
        ctx.save();
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#6fe6d6';
        ctx.shadowColor = 'rgba(124, 247, 228, 0.55)';
        ctx.shadowBlur = 12;

        // Left half of top rail -> left side -> left half of bottom rail
        ctx.beginPath();
        ctx.moveTo(GOAL_LEFT, 0);
        ctx.lineTo(RINK_CORNER_R, 0);
        ctx.quadraticCurveTo(0, 0, 0, RINK_CORNER_R);
        ctx.lineTo(0, RINK_H - RINK_CORNER_R);
        ctx.quadraticCurveTo(0, RINK_H, RINK_CORNER_R, RINK_H);
        ctx.lineTo(GOAL_LEFT, RINK_H);
        ctx.stroke();

        // Right half of top rail -> right side -> right half of bottom rail
        ctx.beginPath();
        ctx.moveTo(GOAL_RIGHT, 0);
        ctx.lineTo(RINK_W - RINK_CORNER_R, 0);
        ctx.quadraticCurveTo(RINK_W, 0, RINK_W, RINK_CORNER_R);
        ctx.lineTo(RINK_W, RINK_H - RINK_CORNER_R);
        ctx.quadraticCurveTo(RINK_W, RINK_H, RINK_W - RINK_CORNER_R, RINK_H);
        ctx.lineTo(GOAL_RIGHT, RINK_H);
        ctx.stroke();

        // Glowing goal post caps
        const posts: Array<[number, number, string]> = [
            [GOAL_LEFT, 0, '#f7a69c'],
            [GOAL_RIGHT, 0, '#f7a69c'],
            [GOAL_LEFT, RINK_H, '#7cf7e4'],
            [GOAL_RIGHT, RINK_H, '#7cf7e4'],
        ];
        for (const [px, py, col] of posts) {
            ctx.fillStyle = col;
            ctx.shadowColor = col;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(px, py, 5, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    private drawRipplesAndSparks(ctx: CanvasRenderingContext2D): void {
        ctx.save();
        for (const rp of this.ripples) {
            ctx.globalAlpha = clamp(rp.alpha, 0, 1);
            ctx.strokeStyle = rp.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
            ctx.stroke();
        }
        for (const sp of this.sparks) {
            ctx.globalAlpha = clamp(sp.life / sp.maxLife, 0, 1);
            ctx.fillStyle = sp.color;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    private drawPuckTrail(ctx: CanvasRenderingContext2D): void {
        if (this.trail.length === 0) return;
        ctx.save();
        for (let i = 0; i < this.trail.length; i++) {
            const pt = this.trail[i];
            const frac = (i + 1) / this.trail.length;
            ctx.globalAlpha = clamp(pt.alpha * frac * 0.55, 0, 0.55);
            ctx.fillStyle = '#bffdf4';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, PUCK_R * (0.35 + frac * 0.55), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    private drawPuck(ctx: CanvasRenderingContext2D): void {
        ctx.save();
        ctx.translate(this.puckX, this.puckY);

        // Soft pearl halo
        ctx.shadowColor = 'rgba(214, 255, 250, 0.75)';
        ctx.shadowBlur = 14;

        const grad = ctx.createRadialGradient(-4, -4, 2, 0, 0, PUCK_R);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.55, '#dffcf7');
        grad.addColorStop(1, '#7ce3d2');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, PUCK_R, 0, Math.PI * 2);
        ctx.fill();

        // Crisp specular highlight
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(-3.5, -3.5, 3.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    private drawShellStriker(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        accentColor: string,
        isTop: boolean
    ): void {
        ctx.save();
        ctx.translate(x, y);

        // Outer sea-glass glow
        ctx.shadowColor = accentColor;
        ctx.shadowBlur = 14;

        // Outer rim
        ctx.fillStyle = '#0d2233';
        ctx.beginPath();
        ctx.arc(0, 0, STRIKER_R, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // Inner tinted shell dome
        ctx.shadowBlur = 0;
        const domeGrad = ctx.createRadialGradient(-6, -6, 3, 0, 0, STRIKER_R - 3);
        domeGrad.addColorStop(0, '#f5fffd');
        domeGrad.addColorStop(0.45, accentColor);
        domeGrad.addColorStop(1, '#102b3c');
        ctx.fillStyle = domeGrad;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, STRIKER_R - 4, 0, Math.PI * 2);
        ctx.fill();

        // Shell fan ridges radiating from handle
        ctx.globalAlpha = 0.42;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        const dir = isTop ? 1 : -1;
        for (let i = -2; i <= 2; i++) {
            const angle = Math.PI * 0.5 * dir + i * 0.34;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(angle) * (STRIKER_R - 5), Math.sin(angle) * (STRIKER_R - 5));
            ctx.stroke();
        }

        // Center pearl grip knob
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fefbf2';
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
    }

    private drawGoalFlash(ctx: CanvasRenderingContext2D): void {
        if (this.goalFlashAlpha <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = clamp(this.goalFlashAlpha, 0, 1);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 24px system-ui, -apple-system, sans-serif';
        ctx.shadowColor = this.goalFlashColor;
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(this.goalFlashLabel, CENTER_X, CENTER_Y - 2);
        ctx.restore();
    }
}
