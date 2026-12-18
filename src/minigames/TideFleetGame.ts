import type { AudioEngine } from '../environment/AudioEngine';
import type {
    BotDifficulty,
    MultiplayerCanvasGame,
    MultiplayerGameCallbacks,
    MultiplayerHudSnapshot,
    MultiplayerPeer,
    MultiplayerPhase,
} from './multiplayerTypes';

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
        hullColor: '#8d5b3e',
        trimColor: '#e2b982',
        sailColor: '#f5ebd3',
    },
    {
        id: 'junk',
        name: 'Junk Boat',
        length: 3,
        hullColor: '#7b4f3a',
        trimColor: '#d99f6b',
        sailColor: '#f2d9b1',
    },
    {
        id: 'skiff',
        name: 'Skiff',
        length: 2,
        hullColor: '#5c7c89',
        trimColor: '#a6d9d5',
        sailColor: '#e6f7f5',
    },
    {
        id: 'paper',
        name: 'Paper Boat',
        length: 2,
        hullColor: '#e9dfc7',
        trimColor: '#b9a684',
        sailColor: '#fff9eb',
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
    age: number;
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

interface FogWisp {
    x: number;
    y: number;
    radius: number;
    speed: number;
    phase: number;
    alpha: number;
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

function buildSunkOutline(cells: readonly [number, number][]): SunkOutline {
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
    private fogWisps: FogWisp[] = [];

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
        this.initFogWisps();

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

        const pt = this.cellCenter(this.layout.enemyBoard, r, c);

        if (hit) {
            this.selfHits += 1;
            this.spawnEmberBurst(pt.x, pt.y, sunkCells ? 22 : 13);
            if (sunkCells && sunkCells.length > 0) {
                this.enemySunkCount += 1;
                this.enemySunkOutlines.push(buildSunkOutline(sunkCells));
                this.audio.playMilestoneCue();
                this.spawnCallout(pt.x, pt.y - 8, 'Vessel Sunk!', '#ffd778');
            } else {
                this.audio.playLanternTone(true);
                this.spawnCallout(pt.x, pt.y - 6, 'Hit!', '#ff9876');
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
                    this.selfSunkOutlines.push(buildSunkOutline(sunkCells));
                    this.audio.playMilestoneCue();
                    this.spawnCallout(
                        pt.x,
                        pt.y - 6,
                        res.vesselName ? `${res.vesselName} Sunk` : 'Ship Sunk',
                        '#ff8577',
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
            const gap = Math.max(18, Math.floor(w * 0.045));
            const topLabel = 34;
            const bottomPad = 24;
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
        const topLabel = 26;
        const midGap = 30;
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

    private initFogWisps(): void {
        this.fogWisps = [];
        for (let i = 0; i < 9; i++) {
            this.fogWisps.push({
                x: Math.random(),
                y: Math.random(),
                radius: 0.14 + Math.random() * 0.16,
                speed: 0.012 + Math.random() * 0.018,
                phase: Math.random() * Math.PI * 2,
                alpha: 0.04 + Math.random() * 0.05,
            });
        }
    }

    private cellCenter(board: BoardRect, r: number, c: number): { x: number; y: number } {
        return {
            x: board.x + (c + 0.5) * board.cell,
            y: board.y + (r + 0.5) * board.cell,
        };
    }

    private spawnEmberBurst(x: number, y: number, count: number): void {
        const colors = ['#ff7a5c', '#ffb65c', '#ffe38c', '#ff594f'];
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

        for (const wisp of this.fogWisps) {
            wisp.x = (wisp.x + wisp.speed * dt) % 1.3;
        }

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

        // Deep coastal twilight ocean backdrop
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#0c1c2e');
        bg.addColorStop(0.55, '#102940');
        bg.addColorStop(1, '#091826');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Subtle animated ocean shimmer lines
        ctx.strokeStyle = 'rgba(124, 247, 228, 0.045)';
        ctx.lineWidth = 1;
        for (let i = 0; i < 8; i++) {
            const y = ((i + 0.5) / 8) * h;
            ctx.beginPath();
            for (let x = 0; x <= w; x += 28) {
                const waveY = y + Math.sin(x * 0.018 + this.elapsed * 0.8 + i) * 3.5;
                if (x === 0) ctx.moveTo(x, waveY);
                else ctx.lineTo(x, waveY);
            }
            ctx.stroke();
        }

        // Draw boards
        this.drawEnemyBoard(ctx, this.layout.enemyBoard);
        this.drawSelfBoard(ctx, this.layout.selfBoard);

        // Water ripples
        this.drawRipples(ctx);

        // Ember particles
        for (const p of this.embers) {
            const t = 1 - p.age / p.maxAge;
            ctx.save();
            ctx.globalAlpha = Math.max(0, t);
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius * (0.4 + 0.6 * t), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Floating callouts
        for (const c of this.callouts) {
            const t = 1 - c.age / c.maxAge;
            ctx.save();
            ctx.globalAlpha = Math.min(1, t * 1.4);
            ctx.font = '600 12px "Inter", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#07131e';
            ctx.fillText(c.text, c.x + 1, c.y + 1);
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
        accent: string,
    ): void {
        ctx.save();
        ctx.font = '600 11px "Inter", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = accent;
        ctx.fillText(title, board.x + 2, board.y - 7);

        ctx.font = '500 10px "Inter", system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(218, 236, 248, 0.68)';
        ctx.fillText(sub, board.x + board.size - 2, board.y - 7);
        ctx.restore();
    }

    private drawGridFrame(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        isActiveTarget: boolean,
        baseTint: string,
    ): void {
        ctx.save();
        // Board backdrop
        ctx.fillStyle = baseTint;
        this.roundRectPath(ctx, board.x - 3, board.y - 3, board.size + 6, board.size + 6, 8);
        ctx.fill();

        // Outer border glow when it's your turn to fire on this board
        ctx.strokeStyle = isActiveTarget
            ? `rgba(255, 206, 120, ${0.55 + 0.25 * Math.sin(this.elapsed * 3.2)})`
            : 'rgba(137, 184, 255, 0.28)';
        ctx.lineWidth = isActiveTarget ? 2 : 1.2;
        this.roundRectPath(ctx, board.x - 3, board.y - 3, board.size + 6, board.size + 6, 8);
        ctx.stroke();

        // Cell grid lines
        ctx.strokeStyle = 'rgba(138, 210, 230, 0.16)';
        ctx.lineWidth = 1;
        for (let i = 1; i < GRID_SIZE; i++) {
            const gx = board.x + i * board.cell;
            const gy = board.y + i * board.cell;
            ctx.beginPath();
            ctx.moveTo(gx, board.y);
            ctx.lineTo(gx, board.y + board.size);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(board.x, gy);
            ctx.lineTo(board.x + board.size, gy);
            ctx.stroke();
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
            'ENEMY FOG WATERS',
            sunkLabel,
            isTargetable ? '#ffd98a' : '#89b8ff',
        );
        this.drawGridFrame(ctx, board, isTargetable, 'rgba(12, 34, 52, 0.86)');

        // Drifting coastal mist inside the enemy fog grid
        ctx.save();
        ctx.beginPath();
        ctx.rect(board.x, board.y, board.size, board.size);
        ctx.clip();

        for (const wisp of this.fogWisps) {
            const wx = board.x + (wisp.x - 0.15) * board.size;
            const wy =
                board.y +
                wisp.y * board.size +
                Math.sin(this.elapsed * 0.7 + wisp.phase) * 6;
            const rad = wisp.radius * board.size;
            const grad = ctx.createRadialGradient(wx, wy, 0, wx, wy, rad);
            grad.addColorStop(0, `rgba(174, 224, 240, ${wisp.alpha})`);
            grad.addColorStop(1, 'rgba(174, 224, 240, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(wx, wy, rad, 0, Math.PI * 2);
            ctx.fill();
        }

        // Draw sunken vessel outlines underneath flame markers
        for (const outline of this.enemySunkOutlines) {
            this.drawSunkOutline(ctx, board, outline, '#ffcf70');
        }

        // Draw shots
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                const mark = this.enemyBoardShots[r][c];
                if (mark === 'miss') {
                    this.drawMissMarker(ctx, board, r, c);
                } else if (mark === 'hit') {
                    this.drawHitFlame(ctx, board, r, c);
                }
            }
        }

        // Highlight latest outgoing flare impact briefly
        if (this.lastEnemyShot && this.lastEnemyShot.age < 1.1) {
            const t = 1 - this.lastEnemyShot.age / 1.1;
            const pt = this.cellCenter(board, this.lastEnemyShot.r, this.lastEnemyShot.c);
            ctx.strokeStyle = `rgba(255, 224, 150, ${t * 0.72})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, board.cell * 0.42, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Pending shot pulse (2P network in-flight)
        if (this.pendingShot) {
            const pt = this.cellCenter(board, this.pendingShot.r, this.pendingShot.c);
            const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 9);
            ctx.strokeStyle = `rgba(255, 220, 140, ${0.4 + 0.5 * pulse})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, board.cell * (0.22 + 0.12 * pulse), 0, Math.PI * 2);
            ctx.stroke();
        }

        // Hover lantern reticle when aiming
        if (isTargetable && this.hoverCell) {
            const { r, c } = this.hoverCell;
            const x = board.x + c * board.cell;
            const y = board.y + r * board.cell;
            ctx.fillStyle = 'rgba(255, 214, 130, 0.16)';
            ctx.fillRect(x + 1, y + 1, board.cell - 2, board.cell - 2);

            const cx = x + board.cell * 0.5;
            const cy = y + board.cell * 0.5;
            const rad = board.cell * 0.28;
            ctx.strokeStyle = 'rgba(255, 224, 145, 0.85)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Veil overlay during setup or lobby
        if (this.phase === 'lobby' || this.phase === 'inviting' || this.subPhase === 'setup') {
            ctx.fillStyle = 'rgba(9, 23, 36, 0.44)';
            ctx.fillRect(board.x, board.y, board.size, board.size);
            ctx.font = '600 11px "Inter", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(220, 240, 255, 0.82)';
            const label =
                this.phase === 'playing'
                    ? this.selfReady
                        ? 'WAITING FOR RIVAL…'
                        : 'SET SAIL TO UNVEIL'
                    : 'FOG OF WAR';
            ctx.fillText(label, board.x + board.size * 0.5, board.y + board.size * 0.5);
        }

        ctx.restore();
    }

    private drawSelfBoard(ctx: CanvasRenderingContext2D, board: BoardRect): void {
        const afloat = Math.max(0, TOTAL_SHIP_CELLS - this.enemyHitsOnSelf);
        this.drawBoardHeader(
            ctx,
            board,
            'YOUR FLEET',
            `${afloat}/${TOTAL_SHIP_CELLS} afloat`,
            this.phase === 'playing' && this.subPhase === 'setup' ? '#7cf7e4' : '#a8d5e5',
        );
        this.drawGridFrame(
            ctx,
            board,
            this.phase === 'playing' && this.subPhase === 'setup' && !this.selfReady,
            'rgba(14, 42, 60, 0.84)',
        );

        ctx.save();
        ctx.beginPath();
        ctx.rect(board.x, board.y, board.size, board.size);
        ctx.clip();

        // Draw player's ships
        for (const ship of this.selfShips) {
            this.drawPlacedVessel(ctx, board, ship);
        }

        // Draw sunken outlines on self fleet
        for (const outline of this.selfSunkOutlines) {
            this.drawSunkOutline(ctx, board, outline, '#ff7d6b');
        }

        // Draw incoming shots on self fleet
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                const mark = this.selfBoardShots[r][c];
                if (mark === 'miss') {
                    this.drawMissMarker(ctx, board, r, c);
                } else if (mark === 'hit') {
                    this.drawHitFlame(ctx, board, r, c);
                }
            }
        }

        // Highlight latest incoming shot briefly
        if (this.lastSelfShot && this.lastSelfShot.age < 1.2) {
            const t = 1 - this.lastSelfShot.age / 1.2;
            const pt = this.cellCenter(board, this.lastSelfShot.r, this.lastSelfShot.c);
            ctx.strokeStyle = `rgba(255, 196, 120, ${t * 0.7})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, board.cell * 0.42, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
    }

    private drawPlacedVessel(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        ship: PlacedShip,
    ): void {
        const spec = FLEET_SPECS[ship.specIndex];
        const pad = Math.max(2.5, board.cell * 0.14);
        const x = board.x + ship.c * board.cell + pad;
        const y = board.y + ship.r * board.cell + pad;
        const w = (ship.horizontal ? spec.length : 1) * board.cell - pad * 2;
        const h = (ship.horizontal ? 1 : spec.length) * board.cell - pad * 2;
        const cx = x + w * 0.5;
        const cy = y + h * 0.5;

        ctx.save();
        // Gentle coastal bob
        const bob = Math.sin(this.elapsed * 2.1 + ship.specIndex * 1.4) * 0.8;
        ctx.translate(0, bob);
        if (ship.sunk) {
            ctx.globalAlpha = 0.55;
        }

        // Soft wake shadow
        ctx.fillStyle = 'rgba(5, 14, 24, 0.45)';
        this.roundRectPath(ctx, x + 1, y + 2, w, h, Math.min(w, h) * 0.42);
        ctx.fill();

        // Hull
        ctx.fillStyle = spec.hullColor;
        ctx.strokeStyle = spec.trimColor;
        ctx.lineWidth = 1.4;
        this.roundRectPath(ctx, x, y, w, h, Math.min(w, h) * 0.44);
        ctx.fill();
        ctx.stroke();

        // Distinct vessel deck / sail detail
        ctx.fillStyle = spec.sailColor;
        if (spec.id === 'paper') {
            // Crisp folded center ridge for Paper Boat
            ctx.strokeStyle = spec.trimColor;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            if (ship.horizontal) {
                ctx.moveTo(x + 4, cy);
                ctx.lineTo(x + w - 4, cy);
            } else {
                ctx.moveTo(cx, y + 4);
                ctx.lineTo(cx, y + h - 4);
            }
            ctx.stroke();
        } else if (spec.id === 'galleon') {
            // Twin masts & lantern deck
            const offsets = [-0.22, 0.2];
            for (const off of offsets) {
                const mx = ship.horizontal ? cx + w * off : cx;
                const my = ship.horizontal ? cy : cy + h * off;
                ctx.beginPath();
                ctx.arc(mx, my, Math.max(2.2, Math.min(w, h) * 0.2), 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (spec.id === 'junk') {
            // Ribbed battened sail bar
            const rw = ship.horizontal ? w * 0.42 : w * 0.58;
            const rh = ship.horizontal ? h * 0.58 : h * 0.42;
            this.roundRectPath(ctx, cx - rw * 0.5, cy - rh * 0.5, rw, rh, 2.5);
            ctx.fill();
        } else {
            // Skiff inner deck dot
            ctx.beginPath();
            ctx.arc(cx, cy, Math.max(2, Math.min(w, h) * 0.18), 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    private drawSunkOutline(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        outline: SunkOutline,
        color: string,
    ): void {
        const pad = Math.max(2, board.cell * 0.1);
        const x = board.x + outline.minC * board.cell + pad;
        const y = board.y + outline.minR * board.cell + pad;
        const w = (outline.maxC - outline.minC + 1) * board.cell - pad * 2;
        const h = (outline.maxR - outline.minR + 1) * board.cell - pad * 2;
        const pulse = 0.72 + 0.28 * Math.sin(this.elapsed * 3.5);

        ctx.save();
        ctx.fillStyle = 'rgba(255, 118, 92, 0.16)';
        ctx.strokeStyle = color;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 2;
        this.roundRectPath(ctx, x, y, w, h, Math.min(w, h) * 0.42);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    private drawMissMarker(
        ctx: CanvasRenderingContext2D,
        board: BoardRect,
        r: number,
        c: number,
    ): void {
        const pt = this.cellCenter(board, r, c);
        const rad = Math.max(2.6, board.cell * 0.15);
        ctx.save();
        ctx.strokeStyle = 'rgba(124, 247, 228, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad * 1.35, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(166, 248, 238, 0.68)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad * 0.55, 0, Math.PI * 2);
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
        const flicker = 0.9 + 0.14 * Math.sin(this.elapsed * 8.5 + r * 2.1 + c * 3.7);
        const rad = Math.max(4, board.cell * 0.25) * flicker;

        ctx.save();
        // Outer warm lantern halo
        const glow = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, rad * 1.9);
        glow.addColorStop(0, 'rgba(255, 228, 138, 0.95)');
        glow.addColorStop(0.45, 'rgba(255, 122, 89, 0.72)');
        glow.addColorStop(1, 'rgba(255, 92, 68, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad * 1.9, 0, Math.PI * 2);
        ctx.fill();

        // Lantern flame core
        ctx.fillStyle = '#ff8b66';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - rad * 1.1);
        ctx.quadraticCurveTo(pt.x + rad * 0.85, pt.y + rad * 0.1, pt.x, pt.y + rad * 0.85);
        ctx.quadraticCurveTo(pt.x - rad * 0.85, pt.y + rad * 0.1, pt.x, pt.y - rad * 1.1);
        ctx.fill();

        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y + rad * 0.12, rad * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    private drawRipples(ctx: CanvasRenderingContext2D): void {
        for (const rip of this.ripples) {
            const board = rip.board === 'enemy' ? this.layout.enemyBoard : this.layout.selfBoard;
            const pt = this.cellCenter(board, rip.r, rip.c);
            const t = rip.age / rip.maxAge;
            const rad = board.cell * (0.15 + t * 0.62);

            ctx.save();
            ctx.strokeStyle = `rgba(124, 247, 228, ${(1 - t) * 0.78})`;
            ctx.lineWidth = 2 * (1 - t * 0.5);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }

    private roundRectPath(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        r: number,
    ): void {
        const rr = Math.min(r, w * 0.5, h * 0.5);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
    }
}
