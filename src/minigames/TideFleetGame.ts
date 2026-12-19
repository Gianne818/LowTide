import type { AudioEngine } from '../environment/AudioEngine';
import type {
    BotDifficulty,
    MultiplayerCanvasGame,
    MultiplayerGameCallbacks,
    MultiplayerHudSnapshot,
    MultiplayerPeer,
    MultiplayerPhase,
} from './multiplayerTypes';
import {
    TACTILE_PALETTE,
    drawMinimalBackdrop,
    drawTactilePill,
    drawTactileTray,
    studioRoundRect,
} from './studioCraft';

const GRID_SIZE = 7;
const TOTAL_SHIP_CELLS = 11; // 4 + 3 + 2 + 2
const BOT_TURN_DELAY_MS = 550;

interface VesselSpec {
    readonly id: string;
    readonly name: string;
    readonly length: number;
    readonly hullColor: string;
    readonly trimColor: string;
    readonly sailColor: string;
}

const FLEET_SPECS: readonly VesselSpec[] = [
    {
        id: 'galleon',
        name: 'Galleon',
        length: 4,
        hullColor: '#C28E5C',
        trimColor: '#EDE3D2',
        sailColor: '#FFFFFF',
    },
    {
        id: 'junk',
        name: 'Junk Boat',
        length: 3,
        hullColor: '#D4A263',
        trimColor: '#C48F22',
        sailColor: '#F2BC42',
    },
    {
        id: 'skiff',
        name: 'Skiff',
        length: 2,
        hullColor: '#4FAEA6',
        trimColor: '#EDE3D2',
        sailColor: '#F7F3EA',
    },
    {
        id: 'paper',
        name: 'Paper Boat',
        length: 2,
        hullColor: '#FFFFFF',
        trimColor: '#DDD4C4',
        sailColor: '#F1EBE0',
    },
] as const;

type CellMark = 'unknown' | 'miss' | 'hit';
type MatchSubPhase = 'setup' | 'battle';

interface PlacedShip {
    readonly specIndex: number;
    readonly r: number;
    readonly c: number;
    readonly horizontal: boolean;
    readonly cells: readonly [number, number][];
    hits: number;
    sunk: boolean;
}

interface SunkOutline {
    readonly cells: readonly [number, number][];
    readonly minR: number;
    readonly maxR: number;
    readonly minC: number;
    readonly maxC: number;
    readonly specIndex: number;
    readonly horizontal: boolean;
    age: number;
}

interface FogLiftAnim {
    readonly board: 'enemy';
    readonly r: number;
    readonly c: number;
    age: number;
    readonly maxAge: number;
}

interface WaterRipple {
    readonly board: 'enemy' | 'self';
    readonly r: number;
    readonly c: number;
    age: number;
    readonly maxAge: number;
}

interface EmberParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    color: string;
    age: number;
    maxAge: number;
}

interface FloatingCallout {
    x: number;
    y: number;
    text: string;
    color: string;
    age: number;
    maxAge: number;
}

interface BoardRect {
    x: number;
    y: number;
    size: number;
    cell: number;
}

interface LayoutMetrics {
    readonly portrait: boolean;
    readonly enemyBoard: BoardRect;
    readonly selfBoard: BoardRect;
}

function makeSessionId(): string {
    return `tf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyGrid(): CellMark[][] {
    const g: CellMark[][] = [];
    for (let r = 0; r < GRID_SIZE; r++) {
        g.push(new Array<CellMark>(GRID_SIZE).fill('unknown'));
    }
    return g;
}

function createRandomFleet(): PlacedShip[] {
    for (let attempt = 0; attempt < 60; attempt++) {
        const occupied: boolean[][] = [];
        for (let r = 0; r < GRID_SIZE; r++) {
            occupied.push(new Array<boolean>(GRID_SIZE).fill(false));
        }
        const ships: PlacedShip[] = [];
        let ok = true;

        for (let sIdx = 0; sIdx < FLEET_SPECS.length; sIdx++) {
            const spec = FLEET_SPECS[sIdx];
            const candidates: { r: number; c: number; horizontal: boolean }[] = [];

            for (let horizontal = 0; horizontal <= 1; horizontal++) {
                const isH = horizontal === 1;
                const maxR = isH ? GRID_SIZE : GRID_SIZE - spec.length + 1;
                const maxC = isH ? GRID_SIZE - spec.length + 1 : GRID_SIZE;

                for (let r = 0; r < maxR; r++) {
                    for (let c = 0; c < maxC; c++) {
                        let clear = true;
                        for (let k = 0; k < spec.length; k++) {
                            const rr = isH ? r : r + k;
                            const cc = isH ? c + k : c;
                            if (occupied[rr][cc]) {
                                clear = false;
                                break;
                            }
                        }
                        if (clear) {
                            candidates.push({ r, c, horizontal: isH });
                        }
                    }
                }
            }

            if (candidates.length === 0) {
                ok = false;
                break;
            }

            const pick = candidates[Math.floor(Math.random() * candidates.length)];
            const cells: [number, number][] = [];
            for (let k = 0; k < spec.length; k++) {
                const rr = pick.horizontal ? pick.r : pick.r + k;
                const cc = pick.horizontal ? pick.c + k : pick.c;
                occupied[rr][cc] = true;
                cells.push([rr, cc]);
            }

            ships.push({
                specIndex: sIdx,
                r: pick.r,
                c: pick.c,
                horizontal: pick.horizontal,
                cells,
                hits: 0,
                sunk: false,
            });
        }

        if (ok && ships.length === FLEET_SPECS.length) {
            return ships;
        }
    }

    // Deterministic fallback (guaranteed valid on 7x7)
    return FLEET_SPECS.map((spec, idx) => {
        const r = idx;
        const cells: [number, number][] = [];
        for (let k = 0; k < spec.length; k++) {
            cells.push([r, k]);
        }
        return {
            specIndex: idx,
            r,
            c: 0,
            horizontal: true,
            cells,
            hits: 0,
            sunk: false,
        };
    });
}

function buildSunkOutline(
    cells: readonly [number, number][],
    specIndex: number,
): SunkOutline {
    let minR = GRID_SIZE;
    let maxR = 0;
    let minC = GRID_SIZE;
    let maxC = 0;
    for (const [r, c] of cells) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
    }
    return {
        cells,
        minR,
        maxR,
        minC,
        maxC,
        specIndex,
        horizontal: minR === maxR,
        age: 0,
    };
}

export class TideFleetGame implements MultiplayerCanvasGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: MultiplayerGameCallbacks;

    private active = false;
    private disposed = false;
    private rafId = 0;
    private lastFrameMs = 0;
    private elapsed = 0;

    // Viewport state
    private cssW = 560;
    private cssH = 420;
    private dpr = 1;
    private layout: LayoutMetrics;

    // Session & multiplayer state
    private phase: MultiplayerPhase = 'lobby';
    private subPhase: MatchSubPhase = 'setup';
    private isBotMatch = false;
    private botDifficulty: BotDifficulty = 'medium';
    private isHost = true;
    private peer: MultiplayerPeer | null = null;
    private sessionId = '';
    private selfReady = false;
    private peerReady = false;
    private selfRematch = false;
    private peerRematch = false;
    private matchFinished = false;
    private wonMatch = false;
    private canRematch = false;
    private lobbyNote: string | null = null;

    // Turn state
    private isMyTurn = true;
    private pendingShot: { r: number; c: number } | null = null;
    private botTimerId: number | null = null;

    // Fleet & board state
    private selfShips: PlacedShip[] = createRandomFleet();
    private selfBoardShots: CellMark[][] = createEmptyGrid();
    private enemyBoardShots: CellMark[][] = createEmptyGrid();
    private enemySunkOutlines: SunkOutline[] = [];
    private selfSunkOutlines: SunkOutline[] = [];
    private selfHits = 0;
    private enemyHitsOnSelf = 0;
    private selfSunkCount = 0;
    private enemySunkCount = 0;

    // Bot-only secret enemy fleet + Hunt/Target AI state
    private botShips: PlacedShip[] = [];
    private botActiveHits: [number, number][] = [];

    // Visual effects & hover
    private hoverCell: { r: number; c: number } | null = null;
    private lastEnemyShot: { r: number; c: number; age: number } | null = null;
    private lastSelfShot: { r: number; c: number; age: number } | null = null;
    private ripples: WaterRipple[] = [];
    private embers: EmberParticle[] = [];
    private callouts: FloatingCallout[] = [];
    private fogLiftAnims: FogLiftAnim[] = [];

    private readonly onPointerDownBound = (e: PointerEvent): void => this.handlePointerDown(e);
    private readonly onPointerMoveBound = (e: PointerEvent): void => this.handlePointerMove(e);
    private readonly onPointerLeaveBound = (): void => {
        this.hoverCell = null;
    };

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: MultiplayerGameCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('TideFleetGame requires 2D canvas context');
        }
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.layout = this.computeLayout(this.cssW, this.cssH);

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
        this.canvas.addEventListener('pointerleave', this.onPointerLeaveBound);

        this.resize();
        this.emitSnapshot();
    }

    public setActive(next: boolean): void {
        if (this.disposed) return;
        this.active = next;
        if (next) {
            this.resize();
            if (!this.rafId) {
                this.lastFrameMs = performance.now();
                this.rafId = requestAnimationFrame(this.loop);
            }
        } else {
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = 0;
            }
        }
    }

    public resize(): void {
        if (this.disposed) return;
        const rect = this.canvas.getBoundingClientRect();
        const w = Math.max(260, Math.floor(rect.width || this.canvas.clientWidth || 560));
        const h = Math.max(260, Math.floor(rect.height || this.canvas.clientHeight || 420));
        const dpr = Math.min(2, window.devicePixelRatio || 1);

        if (w !== this.cssW || h !== this.cssH || dpr !== this.dpr) {
            this.cssW = w;
            this.cssH = h;
            this.dpr = dpr;
            this.canvas.width = Math.round(w * dpr);
            this.canvas.height = Math.round(h * dpr);
        }
        this.layout = this.computeLayout(this.cssW, this.cssH);
        this.render();
    }

    public startBotMatch(difficulty?: BotDifficulty): void {
        if (difficulty) this.botDifficulty = difficulty;
        this.clearBotTimer();
        this.isBotMatch = true;
        this.isHost = true;
        this.peer = {
            userId: '__bot__',
            displayName:
                this.botDifficulty === 'easy'
                    ? 'Chill Captain'
                    : this.botDifficulty === 'hard'
                      ? 'Clever Captain'
                      : 'Harbor Captain',
            cloakColor: '#89b8ff',
        };
        this.sessionId = makeSessionId();
        this.phase = 'playing';
        this.lobbyNote = null;
        this.resetBoardsForNewMatch();
        this.botShips = createRandomFleet();
        this.peerReady = true; // Bot is ready as soon as player sets sail
        this.emitSnapshot();
    }

    public invitePeer(peer: MultiplayerPeer): void {
        this.clearBotTimer();
        this.isBotMatch = false;
        this.isHost = true;
        this.peer = peer;
        this.sessionId = makeSessionId();
        this.phase = 'inviting';
        this.subPhase = 'setup';
        this.lobbyNote = null;
        this.canRematch = false;
        this.selfRematch = false;
        this.peerRematch = false;
        this.matchFinished = false;

        const selfUser = this.callbacks.getSelfUser();
        this.callbacks.sendPeerMsg(peer.userId, {
            kind: 'invite',
            sessionId: this.sessionId,
            fromName: selfUser.displayName,
            cloakColor: selfUser.cloakColor,
        });
        this.emitSnapshot();
    }

    public acceptInvite(
        fromUserId: string,
        fromName: string,
        sessionId: string,
        peerCloakColor?: string,
    ): void {
        this.clearBotTimer();
        this.isBotMatch = false;
        this.isHost = false;
        this.peer = {
            userId: fromUserId,
            displayName: fromName,
            cloakColor: peerCloakColor || '#89b8ff',
        };
        this.sessionId = sessionId;
        this.phase = 'playing';
        this.lobbyNote = null;
        this.resetBoardsForNewMatch();

        const selfUser = this.callbacks.getSelfUser();
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_accept',
            sessionId,
            fromName: selfUser.displayName,
            cloakColor: selfUser.cloakColor,
        });
        this.emitSnapshot();
    }

    public declineInvite(fromUserId: string, sessionId: string): void {
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_decline',
            sessionId,
        });
    }

    public leaveMatch(notifyPeer = true): void {
        this.clearBotTimer();
        if (notifyPeer && this.peer && !this.isBotMatch && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peer.userId, {
                kind: 'leave',
                sessionId: this.sessionId,
            });
        }
        this.phase = 'lobby';
        this.subPhase = 'setup';
        this.isBotMatch = false;
        this.peer = null;
        this.sessionId = '';
        this.selfReady = false;
        this.peerReady = false;
        this.selfRematch = false;
        this.peerRematch = false;
        this.pendingShot = null;
        this.canRematch = false;
        this.matchFinished = false;
        this.lobbyNote = null;
        this.selfShips = createRandomFleet();
        this.selfBoardShots = createEmptyGrid();
        this.enemyBoardShots = createEmptyGrid();
        this.enemySunkOutlines = [];
        this.selfSunkOutlines = [];
        this.ripples = [];
        this.embers = [];
        this.callouts = [];
        this.fogLiftAnims = [];
        this.emitSnapshot();
    }

    public requestRematch(): void {
        if (this.phase !== 'ended') return;
        if (this.isBotMatch) {
            this.startBotMatch();
            return;
        }
        if (!this.peer || !this.canRematch) return;

        this.selfRematch = true;
        this.callbacks.sendPeerMsg(this.peer.userId, {
            kind: 'rematch',
            sessionId: this.sessionId,
        });

        if (this.peerRematch) {
            this.beginMultiplayerRematch();
        } else {
            this.emitSnapshot();
        }
    }

    public handlePrimaryAction(): void {
        if (this.phase !== 'playing' || this.subPhase !== 'setup' || this.selfReady) {
            return;
        }
        this.selfReady = true;
        this.audio.playLanternTone(true);

        if (this.isBotMatch) {
            this.subPhase = 'battle';
            this.isMyTurn = true;
            this.emitSnapshot();
            return;
        }

        if (this.peer) {
            this.callbacks.sendPeerMsg(this.peer.userId, {
                kind: 'ready',
                sessionId: this.sessionId,
            });
        }

        if (this.peerReady) {
            this.subPhase = 'battle';
            this.isMyTurn = this.isHost;
        }
        this.emitSnapshot();
    }

    public handleSecondaryAction(): void {
        if (this.phase !== 'playing' || this.subPhase !== 'setup' || this.selfReady) {
            return;
        }
        this.selfShips = createRandomFleet();
        this.audio.playWaterPlop(1.15, 0.1);
        this.emitSnapshot();
    }

    public handlePeerMsg(
        fromUserId: string,
        fromName: string,
        payload: Record<string, unknown>,
    ): void {
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        const sid = typeof payload.sessionId === 'string' ? payload.sessionId : '';

        if (!this.peer || this.isBotMatch || this.peer.userId !== fromUserId) {
            return;
        }
        if (sid && this.sessionId && sid !== this.sessionId) {
            return;
        }

        switch (kind) {
            case 'invite_accept': {
                if (this.phase !== 'inviting') return;
                const cloak = typeof payload.cloakColor === 'string' ? payload.cloakColor : this.peer.cloakColor;
                this.peer = {
                    userId: fromUserId,
                    displayName: typeof payload.fromName === 'string' ? payload.fromName : fromName,
                    cloakColor: cloak,
                };
                this.phase = 'playing';
                this.resetBoardsForNewMatch();
                this.emitSnapshot();
                break;
            }
            case 'invite_decline': {
                if (this.phase !== 'inviting') return;
                this.phase = 'lobby';
                this.peer = null;
                this.sessionId = '';
                this.lobbyNote = `${fromName} declined the voyage.`;
                this.emitSnapshot();
                break;
            }
            case 'leave': {
                this.clearBotTimer();
                if (this.phase === 'inviting') {
                    this.phase = 'lobby';
                    this.peer = null;
                    this.sessionId = '';
                    this.lobbyNote = `${fromName} left the harbor.`;
                } else if (this.phase === 'playing' || this.phase === 'ended') {
                    this.phase = 'ended';
                    this.canRematch = false;
                    this.pendingShot = null;
                    this.lobbyNote = `${fromName} sailed away.`;
                }
                this.emitSnapshot();
                break;
            }
            case 'ready': {
                if (this.phase !== 'playing') return;
                this.peerReady = true;
                if (this.selfReady && this.subPhase === 'setup') {
                    this.subPhase = 'battle';
                    this.isMyTurn = this.isHost;
                }
                this.emitSnapshot();
                break;
            }
            case 'fire': {
                if (this.phase !== 'playing' || this.subPhase !== 'battle') return;
                const r = typeof payload.r === 'number' ? Math.floor(payload.r) : -1;
                const c = typeof payload.c === 'number' ? Math.floor(payload.c) : -1;
                if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return;
                this.resolveIncomingShot(r, c);
                break;
            }
            case 'fire_result': {
                if (this.phase !== 'playing' || this.subPhase !== 'battle') return;
                const r = typeof payload.r === 'number' ? Math.floor(payload.r) : -1;
                const c = typeof payload.c === 'number' ? Math.floor(payload.c) : -1;
                if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return;
                const hit = Boolean(payload.hit);
                const allSunk = Boolean(payload.allSunk);
                const sunkCells = this.parseCells(payload.sunkCells);
                this.applyOutgoingShotResult(r, c, hit, sunkCells, allSunk);
                break;
            }
            case 'rematch': {
                if (this.phase !== 'ended') return;
                this.peerRematch = true;
                if (this.selfRematch) {
                    this.beginMultiplayerRematch();
                } else {
                    this.emitSnapshot();
                }
                break;
            }
            default:
                break;
        }
    }

    public dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.active = false;
        this.clearBotTimer();
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
        this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
        this.canvas.removeEventListener('pointerleave', this.onPointerLeaveBound);
    }

    // ─── Match Lifecycle ────────────────────────────────────────────────────

    private resetBoardsForNewMatch(): void {
        this.subPhase = 'setup';
        this.selfReady = false;
        this.peerReady = false;
        this.selfRematch = false;
        this.peerRematch = false;
        this.matchFinished = false;
        this.wonMatch = false;
        this.canRematch = false;
        this.isMyTurn = this.isHost;
        this.pendingShot = null;

        this.selfShips = createRandomFleet();
        this.selfBoardShots = createEmptyGrid();
        this.enemyBoardShots = createEmptyGrid();
        this.enemySunkOutlines = [];
        this.selfSunkOutlines = [];
        this.selfHits = 0;
        this.enemyHitsOnSelf = 0;
        this.selfSunkCount = 0;
        this.enemySunkCount = 0;
        this.botActiveHits = [];
        this.hoverCell = null;
        this.lastEnemyShot = null;
        this.lastSelfShot = null;
        this.ripples = [];
        this.embers = [];
        this.callouts = [];
        this.fogLiftAnims = [];
    }

    private beginMultiplayerRematch(): void {
        this.isHost = !this.isHost; // Alternate who opens on rematch
        this.phase = 'playing';
        this.lobbyNote = null;
        this.resetBoardsForNewMatch();
        this.emitSnapshot();
    }

    private clearBotTimer(): void {
        if (this.botTimerId !== null) {
            window.clearTimeout(this.botTimerId);
            this.botTimerId = null;
        }
    }

    // ─── Input & Firing ─────────────────────────────────────────────────────

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.phase !== 'playing') return;
        const pos = this.eventToCanvas(e);
        if (!pos) return;

        if (this.subPhase !== 'battle') return;
        if (!this.isMyTurn || this.pendingShot !== null) return;

        const cell = this.hitTestBoard(this.layout.enemyBoard, pos.x, pos.y);
        if (!cell) return;
        if (this.enemyBoardShots[cell.r][cell.c] !== 'unknown') return;

        this.fireAtEnemy(cell.r, cell.c);
    }

    private handlePointerMove(e: PointerEvent): void {
        if (!this.active || this.phase !== 'playing' || this.subPhase !== 'battle') {
            this.hoverCell = null;
            return;
        }
        const pos = this.eventToCanvas(e);
        if (!pos) {
            this.hoverCell = null;
            return;
        }
        const cell = this.hitTestBoard(this.layout.enemyBoard, pos.x, pos.y);
        if (cell && this.enemyBoardShots[cell.r][cell.c] === 'unknown') {
            this.hoverCell = cell;
        } else {
            this.hoverCell = null;
        }
    }

    private eventToCanvas(e: PointerEvent): { x: number; y: number } | null {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
    }

    private hitTestBoard(board: BoardRect, x: number, y: number): { r: number; c: number } | null {
        const dx = x - board.x;
        const dy = y - board.y;
        if (dx < 0 || dy < 0 || dx >= board.size || dy >= board.size) return null;
        const c = Math.floor(dx / board.cell);
        const r = Math.floor(dy / board.cell);
        if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return null;
        return { r, c };
    }

    private fireAtEnemy(r: number, c: number): void {
        this.hoverCell = null;
        this.isMyTurn = false;

        if (this.isBotMatch) {
            const res = this.evaluateShotOnFleet(this.botShips, r, c);
            this.applyOutgoingShotResult(r, c, res.hit, res.sunkCells, res.allSunk);
            if (!res.allSunk && this.phase === 'playing') {
                this.scheduleBotTurn();
            }
            return;
        }

        if (!this.peer) return;
        this.pendingShot = { r, c };
        this.callbacks.sendPeerMsg(this.peer.userId, {
            kind: 'fire',
            sessionId: this.sessionId,
            r,
            c,
        });
        this.emitSnapshot();
    }

    private evaluateShotOnFleet(
        fleet: PlacedShip[],
        r: number,
        c: number,
    ): { hit: boolean; sunkCells?: [number, number][]; allSunk: boolean; vesselName?: string } {
        for (const ship of fleet) {
            for (const [sr, sc] of ship.cells) {
                if (sr === r && sc === c) {
                    ship.hits += 1;
                    let sunkCells: [number, number][] | undefined;
                    let vesselName: string | undefined;
                    if (!ship.sunk && ship.hits >= ship.cells.length) {
                        ship.sunk = true;
                        sunkCells = ship.cells.map(([cr, cc]) => [cr, cc]);
                        vesselName = FLEET_SPECS[ship.specIndex].name;
                    }
                    const allSunk = fleet.every((s) => s.sunk);
                    return { hit: true, sunkCells, allSunk, vesselName };
                }
            }
        }
        return { hit: false, allSunk: false };
    }

    private applyOutgoingShotResult(
        r: number,
        c: number,
        hit: boolean,
        sunkCells: [number, number][] | undefined,
        allSunk: boolean,
    ): void {
        this.pendingShot = null;
        if (this.enemyBoardShots[r][c] !== 'unknown') return;

        this.enemyBoardShots[r][c] = hit ? 'hit' : 'miss';
        this.lastEnemyShot = { r, c, age: 0 };
        this.fogLiftAnims.push({ board: 'enemy', r, c, age: 0, maxAge: 0.42 });

        const pt = this.cellCenter(this.layout.enemyBoard, r, c);

        if (hit) {
            this.selfHits += 1;
            this.spawnEmberBurst(pt.x, pt.y, sunkCells ? 22 : 13);
            if (sunkCells && sunkCells.length > 0) {
                this.enemySunkCount += 1;
                const specIdx = this.inferEnemySpecIndex(sunkCells.length);
                this.enemySunkOutlines.push(buildSunkOutline(sunkCells, specIdx));
                this.audio.playMilestoneCue();
                this.spawnCallout(pt.x, pt.y - 8, 'Vessel Sunk!', '#D95748');
            } else {
                this.audio.playLanternTone(true);
                this.spawnCallout(pt.x, pt.y - 6, 'Hit!', '#E65D4F');
            }
        } else {
            this.ripples.push({ board: 'enemy', r, c, age: 0, maxAge: 0.95 });
            this.audio.playWaterPlop(0.9, 0.12);
        }

        if (allSunk) {
            this.finishMatch(true);
        } else {
            this.emitSnapshot();
        }
    }

    private resolveIncomingShot(r: number, c: number): void {
        const alreadyShot = this.selfBoardShots[r][c] !== 'unknown';
        let hit = false;
        let sunkCells: [number, number][] | undefined;
        let allSunk = this.selfShips.every((s) => s.sunk);

        if (alreadyShot) {
            hit = this.selfBoardShots[r][c] === 'hit';
        } else {
            const res = this.evaluateShotOnFleet(this.selfShips, r, c);
            hit = res.hit;
            sunkCells = res.sunkCells;
            allSunk = res.allSunk;
            this.selfBoardShots[r][c] = hit ? 'hit' : 'miss';
            this.lastSelfShot = { r, c, age: 0 };

            const pt = this.cellCenter(this.layout.selfBoard, r, c);
            if (hit) {
                this.enemyHitsOnSelf += 1;
                this.spawnEmberBurst(pt.x, pt.y, sunkCells ? 18 : 10);
                if (sunkCells && sunkCells.length > 0) {
                    this.selfSunkCount += 1;
                    const sunkShip = this.selfShips.find((s) =>
                        s.cells.some(([sr, sc]) => sr === r && sc === c),
                    );
                    const specIdx = sunkShip
                        ? sunkShip.specIndex
                        : this.inferSpecIndexByLength(sunkCells.length);
                    this.selfSunkOutlines.push(buildSunkOutline(sunkCells, specIdx));
                    this.audio.playMilestoneCue();
                    this.spawnCallout(
                        pt.x,
                        pt.y - 6,
                        res.vesselName ? `${res.vesselName} Sunk` : 'Ship Sunk',
                        '#D95748',
                    );
                } else {
                    this.audio.playLanternTone(true);
                }
            } else {
                this.ripples.push({ board: 'self', r, c, age: 0, maxAge: 0.95 });
                this.audio.playWaterPlop(0.9, 0.12);
            }
        }

        if (!this.isBotMatch && this.peer) {
            const payload: Record<string, unknown> = {
                kind: 'fire_result',
                sessionId: this.sessionId,
                r,
                c,
                hit,
                allSunk,
            };
            if (sunkCells && sunkCells.length > 0) {
                payload.sunkCells = sunkCells;
            }
            this.callbacks.sendPeerMsg(this.peer.userId, payload);
        }

        if (allSunk) {
            this.finishMatch(false);
        } else {
            this.isMyTurn = true;
            this.emitSnapshot();
        }
    }

    private finishMatch(won: boolean): void {
        if (this.matchFinished) return;
        this.clearBotTimer();
        this.matchFinished = true;
        this.wonMatch = won;
        this.phase = 'ended';
        this.canRematch = true;
        this.isMyTurn = false;
        this.pendingShot = null;

        const selfRemainingCells = Math.max(0, TOTAL_SHIP_CELLS - this.enemyHitsOnSelf);
        const score = won ? 400 + selfRemainingCells * 25 : this.selfHits * 20;

        this.emitSnapshot();
        this.callbacks.onMatchFinish(score, won);
    }

    // ─── Smart Hunt-and-Target Coastal Captain Bot ──────────────────────────

    private scheduleBotTurn(): void {
        this.clearBotTimer();
        this.botTimerId = window.setTimeout(() => {
            this.botTimerId = null;
            if (this.disposed || this.phase !== 'playing' || this.subPhase !== 'battle') return;
            const target = this.pickBotTarget();
            if (!target) return;

            const [r, c] = target;
            const prevSunkCount = this.selfSunkCount;
            this.resolveIncomingShot(r, c);

            if (this.selfBoardShots[r][c] === 'hit') {
                this.botActiveHits.push([r, c]);
            }
            if (this.selfSunkCount > prevSunkCount) {
                // Prune cells belonging to any sunk self ship from active target queue
                const sunkKeys = new Set<string>();
                for (const ship of this.selfShips) {
                    if (ship.sunk) {
                        for (const [sr, sc] of ship.cells) {
                            sunkKeys.add(`${sr},${sc}`);
                        }
                    }
                }
                this.botActiveHits = this.botActiveHits.filter(
                    ([hr, hc]) => !sunkKeys.has(`${hr},${hc}`),
                );
            }
        }, BOT_TURN_DELAY_MS);
    }

    private pickBotTarget(): [number, number] | null {
        const isUnvisited = (r: number, c: number): boolean =>
            r >= 0 &&
            r < GRID_SIZE &&
            c >= 0 &&
            c < GRID_SIZE &&
            this.selfBoardShots[r][c] === 'unknown';

        const targetChance =
            this.botDifficulty === 'hard' ? 1 : this.botDifficulty === 'medium' ? 0.75 : 0.42;
        if (this.botActiveHits.length > 0 && Math.random() < targetChance) {
            // If 2+ active hits share a row or column, prioritize extending that line
            if (this.botActiveHits.length >= 2) {
                const sameRow = this.botActiveHits.every(([r]) => r === this.botActiveHits[0][0]);
                const sameCol = this.botActiveHits.every(([, c]) => c === this.botActiveHits[0][1]);
                const lineTargets: [number, number][] = [];

                if (sameRow) {
                    const row = this.botActiveHits[0][0];
                    const cols = this.botActiveHits.map(([, c]) => c).sort((a, b) => a - b);
                    if (isUnvisited(row, cols[0] - 1)) lineTargets.push([row, cols[0] - 1]);
                    if (isUnvisited(row, cols[cols.length - 1] + 1)) {
                        lineTargets.push([row, cols[cols.length - 1] + 1]);
                    }
                } else if (sameCol) {
                    const col = this.botActiveHits[0][1];
                    const rows = this.botActiveHits.map(([r]) => r).sort((a, b) => a - b);
                    if (isUnvisited(rows[0] - 1, col)) lineTargets.push([rows[0] - 1, col]);
                    if (isUnvisited(rows[rows.length - 1] + 1, col)) {
                        lineTargets.push([rows[rows.length - 1] + 1, col]);
                    }
                }

                if (lineTargets.length > 0) {
                    return lineTargets[Math.floor(Math.random() * lineTargets.length)];
                }
            }

            // Otherwise pick any unvisited orthogonal neighbor of active hits
            const adj: [number, number][] = [];
            const seen = new Set<string>();
            const dirs: readonly [number, number][] = [
                [-1, 0],
                [1, 0],
                [0, -1],
                [0, 1],
            ];
            for (const [hr, hc] of this.botActiveHits) {
                for (const [dr, dc] of dirs) {
                    const nr = hr + dr;
                    const nc = hc + dc;
                    const key = `${nr},${nc}`;
                    if (!seen.has(key) && isUnvisited(nr, nc)) {
                        seen.add(key);
                        adj.push([nr, nc]);
                    }
                }
            }
            if (adj.length > 0) {
                return adj[Math.floor(Math.random() * adj.length)];
            }
        }

        // Hunt Mode: checkerboard parity pattern first (min ship length = 2)
        const parityCells: [number, number][] = [];
        const fallbackCells: [number, number][] = [];
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                if (this.selfBoardShots[r][c] === 'unknown') {
                    if ((r + c) % 2 === 0) {
                        parityCells.push([r, c]);
                    } else {
                        fallbackCells.push([r, c]);
                    }
                }
            }
        }

        const useParity = this.botDifficulty === 'hard';
        const pool =
            useParity && parityCells.length > 0
                ? parityCells
                : [...parityCells, ...fallbackCells];
        if (pool.length === 0) return null;
        return pool[Math.floor(Math.random() * pool.length)];
    }

    // ─── HUD Snapshot ───────────────────────────────────────────────────────

    private emitSnapshot(): void {
        const peerName = this.peer ? this.peer.displayName : null;
        const selfAfloat = Math.max(0, TOTAL_SHIP_CELLS - this.enemyHitsOnSelf);
        const enemyRemaining = Math.max(0, TOTAL_SHIP_CELLS - this.selfHits);

        let statusText = this.lobbyNote ?? 'Challenge a friend or the Harbor Captain.';
        let scoreText = `Fleet ${selfAfloat}/${TOTAL_SHIP_CELLS}`;
        let bannerTitle: string | null = null;
        let bannerSub: string | null = null;
        let actionLabel: string | null = null;
        let secondaryActionLabel: string | null = null;

        if (this.phase === 'inviting') {
            statusText = `Signaling ${peerName ?? 'wanderer'} across the mist…`;
            scoreText = 'Waiting for reply';
        } else if (this.phase === 'playing') {
            scoreText = `Hits ${this.selfHits}/${TOTAL_SHIP_CELLS} · Yours ${selfAfloat}/${TOTAL_SHIP_CELLS}`;
            if (this.subPhase === 'setup') {
                if (!this.selfReady) {
                    statusText = 'Position your fleet, then Set Sail.';
                    actionLabel = 'Set Sail';
                    secondaryActionLabel = 'Shuffle';
                } else {
                    statusText = `Fleet locked · Waiting for ${peerName ?? 'opponent'}…`;
                }
            } else {
                if (this.pendingShot) {
                    statusText = 'Lantern flare in flight…';
                } else if (this.isMyTurn) {
                    statusText = 'Your turn — tap fog waters to launch a flare.';
                } else {
                    statusText = `${peerName ?? 'Opponent'} is aiming…`;
                }
            }
        } else if (this.phase === 'ended') {
            scoreText = `Enemy left ${enemyRemaining} · Yours afloat ${selfAfloat}`;
            if (this.lobbyNote && !this.canRematch) {
                statusText = this.lobbyNote;
                bannerTitle = 'Voyage Ended';
                bannerSub = this.lobbyNote;
            } else if (this.wonMatch) {
                const finalScore = 400 + selfAfloat * 25;
                statusText = this.selfRematch
                    ? `Rematch requested · Waiting for ${peerName ?? 'opponent'}…`
                    : this.peerRematch
                      ? `${peerName ?? 'Opponent'} wants a rematch!`
                      : `Victory! ${selfAfloat} ship tiles still afloat.`;
                bannerTitle = 'Fleet Sunk — Victory!';
                bannerSub = `Score ${finalScore} · ${this.enemySunkCount}/4 enemy vessels sunk`;
            } else {
                const finalScore = this.selfHits * 20;
                statusText = this.selfRematch
                    ? `Rematch requested · Waiting for ${peerName ?? 'opponent'}…`
                    : this.peerRematch
                      ? `${peerName ?? 'Opponent'} wants a rematch!`
                      : `${peerName ?? 'Opponent'} sank your fleet.`;
                bannerTitle = 'Fleet Lost';
                bannerSub = `Score ${finalScore} · ${this.selfHits}/${TOTAL_SHIP_CELLS} enemy hits`;
            }
        }

        const snap: MultiplayerHudSnapshot = {
            phase: this.phase,
            statusText,
            scoreText,
            peerName,
            bannerTitle,
            bannerSub,
            canRematch: this.canRematch,
            isBotMatch: this.isBotMatch,
            actionLabel,
            secondaryActionLabel,
        };
        this.callbacks.onSnapshot(snap);
    }

    // ─── Layout & Particles ─────────────────────────────────────────────────

    private computeLayout(w: number, h: number): LayoutMetrics {
        const portrait = h > w * 1.04 || w < 440;

        if (!portrait) {
            // Side-by-side: Left = Enemy Fog Waters, Right = Your Fleet Waters
            const padX = Math.max(14, Math.floor(w * 0.035));
            const gap = Math.max(16, Math.floor(w * 0.036));
            const topLabel = 78;
            const bottomPad = 14;
            const maxBoardW = Math.floor((w - padX * 2 - gap) * 0.5);
            const maxBoardH = Math.floor(h - topLabel - bottomPad);
            const rawSize = Math.max(120, Math.min(maxBoardW, maxBoardH));
            const cell = Math.floor(rawSize / GRID_SIZE);
            const size = cell * GRID_SIZE;
            const totalW = size * 2 + gap;
            const startX = Math.floor((w - totalW) * 0.5);
            const startY = Math.floor(topLabel + (maxBoardH - size) * 0.5);

            return {
                portrait: false,
                enemyBoard: { x: startX, y: startY, size, cell },
                selfBoard: { x: startX + size + gap, y: startY, size, cell },
            };
        }

        // Portrait: Top = larger Enemy Fog Waters, Bottom = compact Your Fleet Waters
        const padX = 14;
        const topLabel = 72;
        const midGap = 28;
        const bottomPad = 14;
        const availH = Math.max(200, h - topLabel - midGap - bottomPad);
        const availW = Math.max(140, w - padX * 2);

        const enemyMaxH = Math.floor(availH * 0.6);
        const selfMaxH = Math.floor(availH * 0.4);

        const enemyCell = Math.max(16, Math.floor(Math.min(availW, enemyMaxH) / GRID_SIZE));
        const enemySize = enemyCell * GRID_SIZE;

        const selfCell = Math.max(13, Math.floor(Math.min(availW * 0.78, selfMaxH) / GRID_SIZE));
        const selfSize = selfCell * GRID_SIZE;

        const contentH = enemySize + midGap + selfSize;
        const startY = Math.floor(topLabel + Math.max(0, (availH - contentH) * 0.5));

        return {
            portrait: true,
            enemyBoard: {
                x: Math.floor((w - enemySize) * 0.5),
                y: startY,
                size: enemySize,
                cell: enemyCell,
            },
            selfBoard: {
                x: Math.floor((w - selfSize) * 0.5),
                y: startY + enemySize + midGap,
                size: selfSize,
                cell: selfCell,
            },
        };
    }

    private cellCenter(board: BoardRect, r: number, c: number): { x: number; y: number } {
        return {
            x: board.x + (c + 0.5) * board.cell,
            y: board.y + (r + 0.5) * board.cell,
        };
    }

    private inferSpecIndexByLength(len: number): number {
        if (len >= 4) return 0;
        if (len === 3) return 1;
        return 2;
    }

    private inferEnemySpecIndex(len: number): number {
        if (len >= 4) return 0;
        if (len === 3) return 1;
        return this.enemySunkOutlines.some((o) => o.specIndex === 2) ? 3 : 2;
    }

    private spawnEmberBurst(x: number, y: number, count: number): void {
        const colors = ['#E65D4F', '#F2994A', '#FFE082', '#D95748'];
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
            const speed = 28 + Math.random() * 68;
            this.embers.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 12,
                radius: 1.8 + Math.random() * 2.6,
                color: colors[i % colors.length],
                age: 0,
                maxAge: 0.55 + Math.random() * 0.4,
            });
        }
    }

    private spawnCallout(x: number, y: number, text: string, color: string): void {
        this.callouts.push({
            x,
            y,
            text,
            color,
            age: 0,
            maxAge: 1.1,
        });
    }

    private parseCells(raw: unknown): [number, number][] | undefined {
        if (!Array.isArray(raw)) return undefined;
        const out: [number, number][] = [];
        for (const item of raw) {
            if (
                Array.isArray(item) &&
                item.length >= 2 &&
                typeof item[0] === 'number' &&
                typeof item[1] === 'number'
            ) {
                const r = Math.floor(item[0]);
                const c = Math.floor(item[1]);
                if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
                    out.push([r, c]);
                }
            }
        }
        return out.length > 0 ? out : undefined;
    }

    // ─── Animation Loop & Rendering ─────────────────────────────────────────

    private readonly loop = (now: number): void => {
        if (!this.active || this.disposed) {
            this.rafId = 0;
            return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
        this.lastFrameMs = now;
        this.update(dt);
        this.render();
        this.rafId = requestAnimationFrame(this.loop);
    };

    private update(dt: number): void {
        this.elapsed += dt;

        if (this.lastEnemyShot) {
            this.lastEnemyShot.age += dt;
        }
        if (this.lastSelfShot) {
            this.lastSelfShot.age += dt;
        }

        for (const outline of this.enemySunkOutlines) {
            outline.age += dt;
        }
        for (const outline of this.selfSunkOutlines) {
            outline.age += dt;
        }

        for (let i = this.fogLiftAnims.length - 1; i >= 0; i--) {
            this.fogLiftAnims[i].age += dt;
            if (this.fogLiftAnims[i].age >= this.fogLiftAnims[i].maxAge) {
                this.fogLiftAnims.splice(i, 1);
            }
        }

        for (let i = this.ripples.length - 1; i >= 0; i--) {
            this.ripples[i].age += dt;
            if (this.ripples[i].age >= this.ripples[i].maxAge) {
                this.ripples.splice(i, 1);
            }
        }

        for (let i = this.embers.length - 1; i >= 0; i--) {
            const p = this.embers[i];
            p.age += dt;
            if (p.age >= p.maxAge) {
                this.embers.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= 0.94;
            p.vy = p.vy * 0.94 + 34 * dt;
        }

        for (let i = this.callouts.length - 1; i >= 0; i--) {
            const c = this.callouts[i];
            c.age += dt;
            c.y -= 18 * dt;
            if (c.age >= c.maxAge) {
                this.callouts.splice(i, 1);
            }
        }
    }

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        ctx.save();
        ctx.scale(this.dpr, this.dpr);

        // Airy sunlit matte warm-sand backdrop
        drawMinimalBackdrop(ctx, w, h, 'sand');

        // Draw boards
        this.drawEnemyBoard(ctx, this.layout.enemyBoard);
        this.drawSelfBoard(ctx, this.layout.selfBoard);

        // Water ripples
        this.drawRipples(ctx);

        // Clean matte geometric ember particles
        for (const p of this.embers) {
            const t = 1 - p.age / p.maxAge;
            const r = p.radius * (0.45 + 0.55 * t);
            ctx.save();
            ctx.globalAlpha = Math.max(0, t);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Floating callouts (crisp Plus Jakarta Sans with clean white halo)
        for (const c of this.callouts) {
            const t = 1 - c.age / c.maxAge;
            ctx.save();
            ctx.globalAlpha = Math.min(1, t * 1.4);
            ctx.font = '700 13px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
            ctx.strokeText(c.text, c.x, c.y);
            ctx.fillStyle = c.color;
            ctx.fillText(c.text, c.x, c.y);
            ctx.restore();
        }

        ctx.restore();
    }

    private drawBoardHeader(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        title: string,
        sub: string,
        tone: 'gold' | 'slate',
        compact = false,
    ): void {
        const yBaseline = compact ? board.y - 10 : board.y - 15;
        const fontSize = compact
            ? Math.max(10, Math.min(12, Math.round(board.cell * 0.42)))
            : Math.max(12, Math.min(14, Math.round(board.cell * 0.36)));

        ctx.save();
        ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
        ctx.fillText(title, board.x - 4, yBaseline);

        // Clean white rounded pill badge for count
        const pillFontSize = compact
            ? Math.max(8.5, Math.min(9.5, fontSize - 2))
            : Math.max(9.5, Math.min(11, fontSize - 2));
        ctx.font = `600 ${pillFontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
        const textW = ctx.measureText(sub).width;
        const padX = compact ? 6 : 8;
        const pillW = textW + padX * 2;
        const pillH = Math.max(compact ? 14 : 18, pillFontSize + (compact ? 4 : 6));
        const pillX = board.x + board.size + 4 - pillW;
        const pillY = yBaseline - pillH + (compact ? 2 : 3);

        drawTactilePill(
            ctx,
            pillX,
            pillY,
            pillW,
            pillH,
            'rgba(255, 255, 255, 0.94)',
            tone === 'gold' ? 'rgba(232, 179, 57, 0.55)' : 'rgba(42, 54, 62, 0.10)',
        );

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = tone === 'gold' ? TACTILE_PALETTE.inkPrimary : TACTILE_PALETTE.inkSecondary;
        ctx.fillText(sub, pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);
        ctx.restore();
    }

    private drawGridFrame(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        isActiveTarget: boolean,
    ): void {
        ctx.save();

        // Sculpted matte birch-white tray expanding 8px around the board
        drawTactileTray(
            ctx,
            board.x - 8,
            board.y - 8,
            board.size + 16,
            board.size + 16,
            12,
            {
                fill: '#F1ECE2',
                lipColor: '#D6CCBA',
                borderColor: 'rgba(42, 54, 62, 0.09)',
                lipDepth: 3.5,
                shadowOffsetY: 7,
            },
        );

        // Clip interior to rounded sunlit coastal aqua basin
        ctx.save();
        studioRoundRect(ctx, board.x, board.y, board.size, board.size, 6);
        ctx.clip();

        const waterGrad = ctx.createLinearGradient(
            board.x,
            board.y,
            board.x + board.size * 0.3,
            board.y + board.size,
        );
        waterGrad.addColorStop(0, TACTILE_PALETTE.waterTop);
        waterGrad.addColorStop(1, TACTILE_PALETTE.waterBottom);
        ctx.fillStyle = waterGrad;
        ctx.fillRect(board.x, board.y, board.size, board.size);

        // Ultra-subtle animated minimal wave dashes drifting gently
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = Math.max(1.2, Math.min(2, board.cell * 0.045));
        ctx.lineCap = 'round';
        const dashHalf = Math.max(4, board.cell * 0.14);
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                const h = (r * 19 + c * 37) % 11;
                if (h > 4) continue;
                const phase = h * 1.4 + r * 0.8 + c * 0.6;
                const driftX = Math.sin(this.elapsed * 0.75 + phase) * (board.cell * 0.1);
                const driftY = Math.cos(this.elapsed * 0.55 + phase) * (board.cell * 0.03);
                const cx = board.x + (c + 0.35 + (h % 3) * 0.16) * board.cell + driftX;
                const cy = board.y + (r + 0.38 + ((r + c) % 3) * 0.14) * board.cell + driftY;
                ctx.beginPath();
                ctx.moveTo(cx - dashHalf, cy);
                ctx.lineTo(cx + dashHalf, cy);
                ctx.stroke();
            }
        }

        // Crisp 1px grid hairlines
        ctx.strokeStyle = TACTILE_PALETTE.waterGrid;
        ctx.lineWidth = 1;
        for (let i = 1; i < GRID_SIZE; i++) {
            const gx = Math.round(board.x + i * board.cell) + 0.5;
            const gy = Math.round(board.y + i * board.cell) + 0.5;
            ctx.beginPath();
            ctx.moveTo(gx, board.y);
            ctx.lineTo(gx, board.y + board.size);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(board.x, gy);
            ctx.lineTo(board.x + board.size, gy);
            ctx.stroke();
        }

        // Soft recessed top edge highlight inside the tray cutout
        ctx.strokeStyle = 'rgba(42, 92, 98, 0.12)';
        ctx.lineWidth = 1.5;
        studioRoundRect(ctx, board.x + 0.5, board.y + 0.5, board.size - 1, board.size - 1, 6);
        ctx.stroke();

        ctx.restore();

        // Crisp 2px warm gold inner ring when this board is active
        if (isActiveTarget) {
            const pulse = 0.8 + 0.2 * Math.sin(this.elapsed * 2.8);
            ctx.strokeStyle = `rgba(232, 179, 57, ${pulse})`;
            ctx.lineWidth = 2;
            studioRoundRect(ctx, board.x + 1, board.y + 1, board.size - 2, board.size - 2, 5.5);
            ctx.stroke();
        }

        ctx.restore();
    }

    private drawCoordLabels(ctx: CanvasRenderingContext2D, board: BoardRect): void {
        const fontSize = Math.max(7, Math.min(9.5, Math.floor(board.cell * 0.23)));
        ctx.save();
        ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.fillStyle = '#4F6D75';

        // A–G along top edge of row 0
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (let c = 0; c < GRID_SIZE; c++) {
            const label = String.fromCharCode(65 + c);
            const lx = board.x + (c + 0.5) * board.cell;
            const ly = board.y + 2.5;
            ctx.fillText(label, lx, ly);
        }

        // 1–7 along left edge of col 0
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        for (let r = 0; r < GRID_SIZE; r++) {
            const label = String(r + 1);
            const lx = board.x + 3.5;
            const ly = board.y + (r + 0.5) * board.cell;
            ctx.fillText(label, lx, ly);
        }

        ctx.restore();
    }

    private drawEnemyBoard(ctx: CanvasRenderingContext2D, board: BoardRect): void {
        const isTargetable =
            this.phase === 'playing' &&
            this.subPhase === 'battle' &&
            this.isMyTurn &&
            this.pendingShot === null;

        const sunkLabel = `${this.enemySunkCount}/${FLEET_SPECS.length} sunk`;
        this.drawBoardHeader(
            ctx,
            board,
            'Enemy Waters',
            sunkLabel,
            isTargetable ? 'gold' : 'slate',
            false,
        );
        this.drawGridFrame(ctx, board, isTargetable);

        ctx.save();
        studioRoundRect(ctx, board.x, board.y, board.size, board.size, 6);
        ctx.clip();

        // Draw sunken vessel wrecks underneath chart outlines & hit markers
        for (const outline of this.enemySunkOutlines) {
            this.drawSunkOutline(ctx, board, outline, '#D95748');
        }

        // Minimalist frosted-ivory pillow tiles over unprobed cells
        this.drawEnemyFogPuffs(ctx, board);

        // Coordinate labels tucked neatly on the chart edge
        this.drawCoordLabels(ctx, board);

        // Draw shots on revealed cells
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                const mark = this.enemyBoardShots[r][c];
                if (mark === 'miss') {
                    const freshT =
                        this.lastEnemyShot &&
                        this.lastEnemyShot.r === r &&
                        this.lastEnemyShot.c === c &&
                        this.lastEnemyShot.age < 0.42
                            ? 1 - this.lastEnemyShot.age / 0.42
                            : 0;
                    this.drawMissMarker(ctx, board, r, c, freshT);
                } else if (mark === 'hit') {
                    this.drawHitFlame(ctx, board, r, c);
                }
            }
        }

        // Crisp white geometric cloud-circle puffs parting on shot reveal
        this.drawFogLiftAnims(ctx, board);

        // Highlight latest outgoing impact briefly
        if (this.lastEnemyShot && this.lastEnemyShot.age < 0.9) {
            const t = 1 - this.lastEnemyShot.age / 0.9;
            const pt = this.cellCenter(board, this.lastEnemyShot.r, this.lastEnemyShot.c);
            ctx.strokeStyle = `rgba(232, 179, 57, ${t * 0.85})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, board.cell * 0.42, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Pending shot pulse (2P network in-flight)
        if (this.pendingShot) {
            const pt = this.cellCenter(board, this.pendingShot.r, this.pendingShot.c);
            const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 8.5);
            ctx.strokeStyle = `rgba(42, 54, 62, ${0.35 + 0.35 * pulse})`;
            ctx.lineWidth = 1.8;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, board.cell * (0.22 + 0.1 * pulse), 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Clean minimalist crosshair reticle on hover when aiming
        if (isTargetable && this.hoverCell) {
            this.drawCompassReticle(ctx, board, this.hoverCell.r, this.hoverCell.c);
        }

        // Soft sunlit veil during setup or lobby
        if (this.phase === 'lobby' || this.phase === 'inviting' || this.subPhase === 'setup') {
            ctx.fillStyle = 'rgba(245, 241, 232, 0.56)';
            ctx.fillRect(board.x, board.y, board.size, board.size);
            const fontSize = Math.max(10.5, Math.min(13, Math.floor(board.cell * 0.32)));
            ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const label =
                this.phase === 'playing'
                    ? this.selfReady
                        ? 'Waiting for rival…'
                        : 'Set sail to unveil'
                    : 'Charted Mist';
            const tw = ctx.measureText(label).width;
            const bw = tw + 22;
            const bh = fontSize + 14;
            const bx = board.x + (board.size - bw) * 0.5;
            const by = board.y + (board.size - bh) * 0.5;

            drawTactilePill(
                ctx,
                bx,
                by,
                bw,
                bh,
                'rgba(255, 255, 255, 0.94)',
                'rgba(42, 54, 62, 0.12)',
            );

            ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
            ctx.fillText(label, board.x + board.size * 0.5, board.y + board.size * 0.5 + 0.5);
        }

        ctx.restore();
    }

    private drawEnemyFogPuffs(ctx: CanvasRenderingContext2D, board: BoardRect): void {
        const cell = board.cell;
        const inset = 2;
        const tileW = Math.max(4, cell - inset * 2);
        const tileH = Math.max(4, cell - inset * 2);
        const rad = Math.min(6, tileW * 0.24);
        const bevel = Math.min(2, tileH * 0.16);

        ctx.save();
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                if (this.enemyBoardShots[r][c] !== 'unknown') continue;
                const tx = board.x + c * cell + inset;
                const ty = board.y + r * cell + inset;
                const breathe = 0.04 * Math.sin(this.elapsed * 1.35 + r * 0.72 + c * 1.08);
                const topAlpha = Math.max(0.8, Math.min(0.94, 0.88 + breathe));

                // Subtle 2px bottom bevel edge (#DCE9E8)
                ctx.fillStyle = '#DCE9E8';
                studioRoundRect(ctx, tx, ty, tileW, tileH, rad);
                ctx.fill();

                // Crisp frosted-ivory pillow face
                ctx.fillStyle = `rgba(255, 255, 255, ${topAlpha})`;
                studioRoundRect(ctx, tx, ty, tileW, tileH - bevel, rad);
                ctx.fill();

                // Clean subtle top highlight edge
                if (tileW > 12) {
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(tx + rad * 0.8, ty + 1);
                    ctx.lineTo(tx + tileW - rad * 0.8, ty + 1);
                    ctx.stroke();
                }
            }
        }
        ctx.restore();
    }

    private drawFogLiftAnims(ctx: CanvasRenderingContext2D, board: BoardRect): void {
        if (this.fogLiftAnims.length === 0) return;
        ctx.save();
        for (const anim of this.fogLiftAnims) {
            const t = Math.min(1, anim.age / anim.maxAge);
            const ease = 1 - (1 - t) * (1 - t);
            const shrink = 1 - t * 0.78;
            const alpha = (1 - t) * 0.92;
            const pt = this.cellCenter(board, anim.r, anim.c);
            const cell = board.cell;
            const angles = [-2.35, -0.78, 0.78, 2.35];

            for (let i = 0; i < angles.length; i++) {
                const ang = angles[i] + ((anim.r * 3 + anim.c * 5) % 4) * 0.14;
                const dist = cell * (0.1 + ease * 0.52);
                const wx = pt.x + Math.cos(ang) * dist;
                const wy = pt.y + Math.sin(ang) * dist;
                const rad = Math.max(0.5, cell * 0.24 * shrink);

                // Subtle cool underside circle
                ctx.fillStyle = `rgba(220, 233, 232, ${alpha * 0.75})`;
                ctx.beginPath();
                ctx.arc(wx, wy + 1.5, rad, 0, Math.PI * 2);
                ctx.fill();

                // Crisp white geometric cloud puff
                ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
                ctx.beginPath();
                ctx.arc(wx, wy, rad, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    private drawCompassReticle(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        r: number,
        c: number,
    ): void {
        const x = board.x + c * board.cell;
        const y = board.y + r * board.cell;
        const cx = x + board.cell * 0.5;
        const cy = y + board.cell * 0.5;
        const rad = board.cell * 0.28;

        ctx.save();
        // Crisp warm gold highlight border inside cell
        ctx.strokeStyle = TACTILE_PALETTE.accentGold;
        ctx.lineWidth = 1.8;
        studioRoundRect(ctx, x + 2, y + 2, board.cell - 4, board.cell - 4, Math.min(6, board.cell * 0.2));
        ctx.stroke();

        // Clean minimalist slate ring
        ctx.strokeStyle = TACTILE_PALETTE.inkPrimary;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();

        // 4 clean crosshair ticks
        const inner = rad * 0.58;
        const outer = rad * 1.32;
        ctx.beginPath();
        ctx.moveTo(cx, cy - outer);
        ctx.lineTo(cx, cy - inner);
        ctx.moveTo(cx, cy + inner);
        ctx.lineTo(cx, cy + outer);
        ctx.moveTo(cx - outer, cy);
        ctx.lineTo(cx - inner, cy);
        ctx.moveTo(cx + inner, cy);
        ctx.lineTo(cx + outer, cy);
        ctx.stroke();

        // Warm gold center dot
        ctx.fillStyle = TACTILE_PALETTE.accentGold;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2, board.cell * 0.065), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    private drawSelfBoard(ctx: CanvasRenderingContext2D, board: BoardRect): void {
        const afloat = Math.max(0, TOTAL_SHIP_CELLS - this.enemyHitsOnSelf);
        const isSetupActive =
            this.phase === 'playing' && this.subPhase === 'setup' && !this.selfReady;
        this.drawBoardHeader(
            ctx,
            board,
            'Your Fleet',
            `${afloat}/${TOTAL_SHIP_CELLS} afloat`,
            isSetupActive ? 'gold' : 'slate',
            this.layout.portrait,
        );
        this.drawGridFrame(ctx, board, isSetupActive);

        ctx.save();
        studioRoundRect(ctx, board.x, board.y, board.size, board.size, 6);
        ctx.clip();

        this.drawCoordLabels(ctx, board);

        // Draw player's ships
        for (const ship of this.selfShips) {
            this.drawPlacedVessel(ctx, board, ship);
        }

        // Draw sunken chart outlines on self fleet
        for (const outline of this.selfSunkOutlines) {
            this.drawSunkOutline(ctx, board, outline, '#D95748', false);
        }

        // Draw incoming shots on self fleet
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                const mark = this.selfBoardShots[r][c];
                if (mark === 'miss') {
                    const freshT =
                        this.lastSelfShot &&
                        this.lastSelfShot.r === r &&
                        this.lastSelfShot.c === c &&
                        this.lastSelfShot.age < 0.42
                            ? 1 - this.lastSelfShot.age / 0.42
                            : 0;
                    this.drawMissMarker(ctx, board, r, c, freshT);
                } else if (mark === 'hit') {
                    this.drawHitFlame(ctx, board, r, c);
                }
            }
        }

        // Highlight latest incoming shot briefly
        if (this.lastSelfShot && this.lastSelfShot.age < 1.0) {
            const t = 1 - this.lastSelfShot.age / 1.0;
            const pt = this.cellCenter(board, this.lastSelfShot.r, this.lastSelfShot.c);
            ctx.strokeStyle = `rgba(230, 93, 79, ${t * 0.78})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, board.cell * 0.42, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
    }

    private drawVesselGraphic(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        specIndex: number,
        r: number,
        c: number,
        horizontal: boolean,
        sunk: boolean,
        bobOffset: number,
    ): void {
        const spec = FLEET_SPECS[specIndex] ?? FLEET_SPECS[2];
        const spanLen = spec.length * board.cell;
        const spanBeam = board.cell;
        const cx = board.x + (c + (horizontal ? spec.length : 1) * 0.5) * board.cell;
        const cy = board.y + (r + (horizontal ? 1 : spec.length) * 0.5) * board.cell + bobOffset;

        ctx.save();
        if (sunk) {
            ctx.globalAlpha = 0.72;
        }

        const len = spanLen * 0.88;
        const beam = spanBeam * 0.72;

        // Soft offset ambient underwater shadow (zero shadowBlur)
        ctx.save();
        ctx.translate(cx + 2, cy + 3);
        if (!horizontal) ctx.rotate(Math.PI * 0.5);
        ctx.fillStyle = 'rgba(36, 86, 92, 0.18)';
        ctx.beginPath();
        ctx.ellipse(0, 0, len * 0.48, beam * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Rotate into vessel local space (horizontal bow right = 0, vertical bow down = PI/2)
        ctx.translate(cx, cy);
        if (!horizontal) ctx.rotate(Math.PI * 0.5);

        // Clean tiny rounded white wake arcs trailing behind the stern while afloat
        if (!sunk) {
            const wakePulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.6 + specIndex * 1.1);
            const sternX = -len * 0.5;
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.46 + 0.28 * wakePulse})`;
            ctx.lineWidth = Math.max(1.2, board.cell * 0.048);
            ctx.lineCap = 'round';
            for (let k = 0; k < 2; k++) {
                const offset = board.cell * 0.05 + k * board.cell * 0.12 + wakePulse * 1.8;
                const arcR = beam * (0.28 - k * 0.06);
                ctx.beginPath();
                ctx.arc(
                    sternX - offset + arcR * 0.65,
                    0,
                    arcR,
                    Math.PI * 0.72,
                    Math.PI * 1.28,
                );
                ctx.stroke();
            }
        }

        if (spec.id === 'galleon') {
            this.drawGalleonVector(ctx, len, beam);
        } else if (spec.id === 'junk') {
            this.drawJunkVector(ctx, len, beam);
        } else if (spec.id === 'skiff') {
            this.drawSkiffVector(ctx, len, beam);
        } else {
            this.drawPaperBoatVector(ctx, len, beam);
        }

        ctx.restore();
    }

    private drawGalleonVector(ctx: CanvasRenderingContext2D, len: number, beam: number): void {
        const hl = len * 0.5;
        const hb = beam * 0.5;

        // Neat bowsprit extending forward from bow
        ctx.strokeStyle = '#9E6E42';
        ctx.lineWidth = Math.max(1.8, beam * 0.09);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(hl * 0.72, 0);
        ctx.lineTo(hl * 1.06, 0);
        ctx.stroke();

        // Outer matte cedar-tan hull base (shaded lip)
        ctx.fillStyle = '#9E6E42';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.88, -hb * 0.68);
        ctx.quadraticCurveTo(hl * 0.12, -hb * 1.08, hl * 0.96, 0);
        ctx.quadraticCurveTo(hl * 0.12, hb * 1.08, -hl * 0.88, hb * 0.68);
        ctx.quadraticCurveTo(-hl * 0.98, 0, -hl * 0.88, -hb * 0.68);
        ctx.closePath();
        ctx.fill();

        // Sunlit matte cedar-tan upper hull
        ctx.fillStyle = '#C28E5C';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.86, -hb * 0.66);
        ctx.quadraticCurveTo(hl * 0.1, -hb * 1.02, hl * 0.9, -hb * 0.03);
        ctx.quadraticCurveTo(hl * 0.1, hb * 0.88, -hl * 0.86, hb * 0.54);
        ctx.quadraticCurveTo(-hl * 0.94, -hb * 0.04, -hl * 0.86, -hb * 0.66);
        ctx.closePath();
        ctx.fill();

        // Pale birch recessed deck
        ctx.fillStyle = '#EDE3D2';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.76, -hb * 0.46);
        ctx.quadraticCurveTo(hl * 0.08, -hb * 0.72, hl * 0.68, 0);
        ctx.quadraticCurveTo(hl * 0.08, hb * 0.72, -hl * 0.76, hb * 0.46);
        ctx.quadraticCurveTo(-hl * 0.82, 0, -hl * 0.76, -hb * 0.46);
        ctx.closePath();
        ctx.fill();

        // Quarterdeck plank bar at stern
        ctx.fillStyle = '#D6C6B0';
        studioRoundRect(ctx, -hl * 0.76, -hb * 0.44, len * 0.18, beam * 0.44, 2);
        ctx.fill();

        // Two crisp billowing white geometric square sails
        const sailXs = [-hl * 0.24, hl * 0.22];
        const sailWidths = [len * 0.18, len * 0.16];
        const sailHalfHs = [hb * 0.92, hb * 0.78];

        for (let i = 0; i < 2; i++) {
            const sx = sailXs[i];
            const sw = sailWidths[i];
            const sh = sailHalfHs[i];

            // Soft sail shadow on deck
            ctx.fillStyle = 'rgba(42, 54, 62, 0.14)';
            ctx.beginPath();
            ctx.moveTo(sx - sw * 0.15, -sh * 0.88 + 2);
            ctx.quadraticCurveTo(sx + sw * 0.95, 2, sx - sw * 0.15, sh * 0.88 + 2);
            ctx.quadraticCurveTo(sx + sw * 0.35, 2, sx - sw * 0.15, -sh * 0.88 + 2);
            ctx.closePath();
            ctx.fill();

            // Crisp billowing white geometric sail
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.moveTo(sx - sw * 0.2, -sh);
            ctx.quadraticCurveTo(sx + sw * 0.95, 0, sx - sw * 0.2, sh);
            ctx.quadraticCurveTo(sx + sw * 0.28, 0, sx - sw * 0.2, -sh);
            ctx.closePath();
            ctx.fill();

            // Subtle cool-grey lower shadow curve
            ctx.fillStyle = '#E4EAEB';
            ctx.beginPath();
            ctx.moveTo(sx - sw * 0.02, hb * 0.06);
            ctx.quadraticCurveTo(sx + sw * 0.75, hb * 0.05, sx - sw * 0.2, sh);
            ctx.quadraticCurveTo(sx + sw * 0.18, sh * 0.45, sx - sw * 0.02, hb * 0.06);
            ctx.closePath();
            ctx.fill();

            // Warm brass mast dot
            ctx.fillStyle = '#E8B339';
            ctx.beginPath();
            ctx.arc(sx, 0, Math.max(1.8, beam * 0.095), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    private drawJunkVector(ctx: CanvasRenderingContext2D, len: number, beam: number): void {
        const hl = len * 0.5;
        const hb = beam * 0.5;

        // Honey-oak outer hull shadow lip
        ctx.fillStyle = '#A8773B';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.88, -hb * 0.64);
        ctx.quadraticCurveTo(hl * 0.06, -hb * 1.04, hl * 0.96, 0);
        ctx.quadraticCurveTo(hl * 0.06, hb * 1.04, -hl * 0.88, hb * 0.64);
        ctx.quadraticCurveTo(-hl * 0.96, 0, -hl * 0.88, -hb * 0.64);
        ctx.closePath();
        ctx.fill();

        // Sunlit honey-oak hull
        ctx.fillStyle = '#D4A263';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.86, -hb * 0.62);
        ctx.quadraticCurveTo(hl * 0.04, -hb * 0.96, hl * 0.9, -hb * 0.03);
        ctx.quadraticCurveTo(hl * 0.04, hb * 0.84, -hl * 0.86, hb * 0.52);
        ctx.quadraticCurveTo(-hl * 0.92, -hb * 0.04, -hl * 0.86, -hb * 0.62);
        ctx.closePath();
        ctx.fill();

        // Pale birch inner deck
        ctx.fillStyle = '#F2E7D3';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.72, -hb * 0.42);
        ctx.quadraticCurveTo(hl * 0.04, -hb * 0.68, hl * 0.68, 0);
        ctx.quadraticCurveTo(hl * 0.04, hb * 0.68, -hl * 0.72, hb * 0.42);
        ctx.closePath();
        ctx.fill();

        // Compact stern cabin block
        ctx.fillStyle = '#B88446';
        studioRoundRect(ctx, -hl * 0.72, -hb * 0.34, len * 0.16, beam * 0.34, 2);
        ctx.fill();

        // Soft shadow cast by batten sail
        const sx = hl * 0.06;
        const sailW = len * 0.24;
        const sailH = beam * 0.86;
        ctx.fillStyle = 'rgba(42, 54, 62, 0.13)';
        studioRoundRect(ctx, sx - sailW * 0.45 + 1.5, -sailH * 0.5 + 2, sailW, sailH, 3);
        ctx.fill();

        // Crisp slatted saffron-gold batten sail
        ctx.fillStyle = '#F2BC42';
        studioRoundRect(ctx, sx - sailW * 0.5, -sailH * 0.5, sailW, sailH, 3);
        ctx.fill();

        // Subtle sunlit leading edge strip
        ctx.fillStyle = '#F8CF67';
        studioRoundRect(ctx, sx - sailW * 0.5, -sailH * 0.5, sailW * 0.42, sailH, 2);
        ctx.fill();

        // Clean thin horizontal batten slats (#C48F22)
        ctx.strokeStyle = '#C48F22';
        ctx.lineWidth = Math.max(1, beam * 0.045);
        ctx.lineCap = 'round';
        const slatCount = 4;
        for (let i = 1; i <= slatCount; i++) {
            const sy = -sailH * 0.5 + (sailH * i) / (slatCount + 1);
            ctx.beginPath();
            ctx.moveTo(sx - sailW * 0.44, sy);
            ctx.lineTo(sx + sailW * 0.44, sy);
            ctx.stroke();
        }

        // Neat brass mast dot
        ctx.fillStyle = '#8F6314';
        ctx.beginPath();
        ctx.arc(sx, 0, Math.max(1.6, beam * 0.08), 0, Math.PI * 2);
        ctx.fill();
    }

    private drawSkiffVector(ctx: CanvasRenderingContext2D, len: number, beam: number): void {
        const hl = len * 0.5;
        const hb = beam * 0.5;

        // Crisp sea-teal outer hull (shaded edge)
        ctx.fillStyle = '#388780';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.84, -hb * 0.62);
        ctx.quadraticCurveTo(hl * 0.05, -hb * 1.02, hl * 0.96, 0);
        ctx.quadraticCurveTo(hl * 0.05, hb * 1.02, -hl * 0.84, hb * 0.62);
        ctx.quadraticCurveTo(-hl * 0.98, 0, -hl * 0.84, -hb * 0.62);
        ctx.closePath();
        ctx.fill();

        // Sunlit coastal sea-teal hull
        ctx.fillStyle = '#4FAEA6';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.82, -hb * 0.6);
        ctx.quadraticCurveTo(hl * 0.04, -hb * 0.94, hl * 0.9, -hb * 0.03);
        ctx.quadraticCurveTo(hl * 0.04, hb * 0.84, -hl * 0.82, hb * 0.52);
        ctx.quadraticCurveTo(-hl * 0.92, -hb * 0.04, -hl * 0.82, -hb * 0.6);
        ctx.closePath();
        ctx.fill();

        // Clean white inner trim shell
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.72, -hb * 0.48);
        ctx.quadraticCurveTo(hl * 0.04, -hb * 0.76, hl * 0.74, 0);
        ctx.quadraticCurveTo(hl * 0.04, hb * 0.76, -hl * 0.72, hb * 0.48);
        ctx.quadraticCurveTo(-hl * 0.82, 0, -hl * 0.72, -hb * 0.48);
        ctx.closePath();
        ctx.fill();

        // Calm recessed inner floor
        ctx.fillStyle = '#DCEEEA';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.62, -hb * 0.36);
        ctx.quadraticCurveTo(hl * 0.04, -hb * 0.56, hl * 0.56, 0);
        ctx.quadraticCurveTo(hl * 0.04, hb * 0.56, -hl * 0.62, hb * 0.36);
        ctx.closePath();
        ctx.fill();

        // Pale birch bench thwarts
        ctx.fillStyle = '#EDE3D2';
        studioRoundRect(ctx, -hl * 0.5, -hb * 0.46, len * 0.1, beam * 0.46, 1.5);
        ctx.fill();
        studioRoundRect(ctx, hl * 0.06, -hb * 0.48, len * 0.1, beam * 0.48, 1.5);
        ctx.fill();

        // Neat folded cream sail bar
        const barH = beam * 0.76;
        const barW = Math.max(4, len * 0.13);
        ctx.fillStyle = '#F7F3EA';
        studioRoundRect(ctx, -hl * 0.12 - barW * 0.5, -barH * 0.5, barW, barH, 2.5);
        ctx.fill();

        ctx.strokeStyle = '#D5CCC0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-hl * 0.12, -barH * 0.38);
        ctx.lineTo(-hl * 0.12, barH * 0.38);
        ctx.stroke();

        // Tiny warm wood mast dot
        ctx.fillStyle = '#C28E5C';
        ctx.beginPath();
        ctx.arc(-hl * 0.12, 0, Math.max(1.6, beam * 0.085), 0, Math.PI * 2);
        ctx.fill();
    }

    private drawPaperBoatVector(ctx: CanvasRenderingContext2D, len: number, beam: number): void {
        const hl = len * 0.5;
        const hb = beam * 0.5;

        // Monument-Valley architectural folded origami diamond boat
        // Upper outer hull facet (sunlit pure white)
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.94, 0);
        ctx.lineTo(0, -hb * 0.88);
        ctx.lineTo(hl * 0.98, 0);
        ctx.lineTo(0, -hb * 0.18);
        ctx.closePath();
        ctx.fill();

        // Lower outer hull facet (soft slate-cream shadow)
        ctx.fillStyle = '#DDD4C4';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.94, 0);
        ctx.lineTo(hl * 0.98, 0);
        ctx.lineTo(0, hb * 0.88);
        ctx.closePath();
        ctx.fill();

        // Upper inner cockpit fold (warm cream)
        ctx.fillStyle = '#F1EBE0';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.62, 0);
        ctx.lineTo(0, -hb * 0.52);
        ctx.lineTo(hl * 0.62, 0);
        ctx.lineTo(0, -hb * 0.12);
        ctx.closePath();
        ctx.fill();

        // Lower inner cockpit fold (recessed shadow)
        ctx.fillStyle = '#CFC5B4';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.62, 0);
        ctx.lineTo(0, hb * 0.52);
        ctx.lineTo(hl * 0.62, 0);
        ctx.lineTo(0, hb * 0.12);
        ctx.closePath();
        ctx.fill();

        // Raised center paper peak — sunlit upper triangle
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.34, 0);
        ctx.lineTo(0, -hb * 0.32);
        ctx.lineTo(hl * 0.38, 0);
        ctx.closePath();
        ctx.fill();

        // Raised center paper peak — shaded lower triangle
        ctx.fillStyle = '#E6DEC9';
        ctx.beginPath();
        ctx.moveTo(-hl * 0.34, 0);
        ctx.lineTo(hl * 0.38, 0);
        ctx.lineTo(0, hb * 0.32);
        ctx.closePath();
        ctx.fill();

        // Crisp subtle fold spine crease
        ctx.strokeStyle = 'rgba(42, 54, 62, 0.12)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-hl * 0.94, 0);
        ctx.lineTo(hl * 0.98, 0);
        ctx.stroke();
    }

    private drawPlacedVessel(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        ship: PlacedShip,
    ): void {
        const bob = ship.sunk ? 0 : Math.sin(this.elapsed * 2.1 + ship.specIndex * 1.4) * 0.8;
        this.drawVesselGraphic(
            ctx,
            board,
            ship.specIndex,
            ship.r,
            ship.c,
            ship.horizontal,
            ship.sunk,
            bob,
        );
    }

    private drawSunkOutline(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        outline: SunkOutline,
        color: string,
        drawVessel = true,
    ): void {
        if (drawVessel) {
            this.drawVesselGraphic(
                ctx,
                board,
                outline.specIndex,
                outline.minR,
                outline.minC,
                outline.horizontal,
                true,
                0,
            );
        }

        const pad = Math.max(2, board.cell * 0.08);
        const x = board.x + outline.minC * board.cell + pad;
        const y = board.y + outline.minR * board.cell + pad;
        const w = (outline.maxC - outline.minC + 1) * board.cell - pad * 2;
        const h = (outline.maxR - outline.minR + 1) * board.cell - pad * 2;

        ctx.save();
        ctx.fillStyle = 'rgba(230, 93, 79, 0.12)';
        studioRoundRect(ctx, x, y, w, h, Math.min(w, h) * 0.28);
        ctx.fill();

        // Clean dashed coral hull outline
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        studioRoundRect(ctx, x, y, w, h, Math.min(w, h) * 0.28);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
    }

    private drawMissMarker(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        r: number,
        c: number,
        freshT = 0,
    ): void {
        const pt = this.cellCenter(board, r, c);
        const scale = 1 + freshT * 0.26;
        const rad = Math.max(3, board.cell * 0.17) * scale;

        ctx.save();
        // Crisp white concentric splash ring
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = Math.max(1.6, board.cell * 0.062);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad * 1.24, 0, Math.PI * 2);
        ctx.stroke();

        // Calm slate-teal dot
        ctx.fillStyle = '#4F8C94';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad * 0.56, 0, Math.PI * 2);
        ctx.fill();

        // Tiny clean white top-left glint speck
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(pt.x - rad * 0.16, pt.y - rad * 0.16, Math.max(0.8, rad * 0.16), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    private drawHitFlame(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        r: number,
        c: number,
    ): void {
        const pt = this.cellCenter(board, r, c);
        const pulse = 0.96 + 0.06 * Math.sin(this.elapsed * 5.8 + r * 2.1 + c * 3.7);
        const rad = Math.max(5.5, board.cell * 0.26) * pulse;

        ctx.save();
        // Grounded crisp offset drop shadow
        const petals = 8;
        ctx.fillStyle = 'rgba(42, 54, 62, 0.16)';
        ctx.beginPath();
        for (let i = 0; i < petals * 2; i++) {
            const ang = (i * Math.PI) / petals - Math.PI * 0.5;
            const rr = i % 2 === 0 ? rad * 1.16 : rad * 0.72;
            const px = pt.x + Math.cos(ang) * rr;
            const py = pt.y + 1.5 + Math.sin(ang) * rr;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        // Bold matte coral-vermilion 8-point geometric starburst badge
        ctx.fillStyle = '#E65D4F';
        ctx.beginPath();
        for (let i = 0; i < petals * 2; i++) {
            const ang = (i * Math.PI) / petals - Math.PI * 0.5;
            const rr = i % 2 === 0 ? rad * 1.16 : rad * 0.72;
            const px = pt.x + Math.cos(ang) * rr;
            const py = pt.y + Math.sin(ang) * rr;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        // Bright warm cream-gold core
        ctx.fillStyle = '#FFE082';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad * 0.48, 0, Math.PI * 2);
        ctx.fill();

        // Clean rising dot embers
        for (let i = 0; i < 2; i++) {
            const cycle = (this.elapsed * 0.85 + r * 0.37 + c * 0.51 + i * 0.5) % 1;
            const ex = pt.x + Math.sin(cycle * Math.PI * 2 + i * 2.1) * rad * 0.38;
            const ey = pt.y - rad * (0.48 + cycle * 0.82);
            ctx.globalAlpha = (1 - cycle) * 0.9;
            ctx.fillStyle = i === 0 ? '#FFE082' : '#E65D4F';
            ctx.beginPath();
            ctx.arc(ex, ey, Math.max(1.1, board.cell * 0.044) * (1 - cycle * 0.4), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    private drawRipples(ctx: CanvasRenderingContext2D): void {
        for (const rip of this.ripples) {
            const board = rip.board === 'enemy' ? this.layout.enemyBoard : this.layout.selfBoard;
            const pt = this.cellCenter(board, rip.r, rip.c);
            const t = rip.age / rip.maxAge;
            const rad = board.cell * (0.14 + t * 0.54);

            ctx.save();
            // Crisp expanding white concentric rings
            ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - t) * 0.88})`;
            ctx.lineWidth = Math.max(1, 2.2 * (1 - t * 0.4));
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - t) * 0.54})`;
            ctx.lineWidth = Math.max(0.8, 1.4 * (1 - t * 0.35));
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, rad * 0.66, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }
}
