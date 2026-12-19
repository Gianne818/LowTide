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

type CellValue = 0 | 1 | 2; // 0 = empty, 1 = Pearl Ivory (Host), 2 = Deep Obsidian Teal (Guest / Bot)

interface Coord {
    readonly r: number;
    readonly c: number;
}

interface CellAnim {
    readonly kind: 'place' | 'flip';
    readonly fromColor: CellValue;
    readonly toColor: CellValue;
    elapsed: number;
    readonly delay: number;
    readonly duration: number;
}

interface RippleFx {
    readonly r: number;
    readonly c: number;
    readonly color: string;
    elapsed: number;
    readonly duration: number;
}

const BOARD_SIZE = 8;
const TOP_HEADROOM = 56;
const BOT_DELAY_MIN_MS = 510;
const BOT_DELAY_JITTER_MS = 90;

const DIRECTIONS: readonly (readonly [number, number])[] = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1],
];

const KALIMBA_PENTATONIC = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84] as const;

const CORNERS: readonly Coord[] = [
    { r: 0, c: 0 },
    { r: 0, c: 7 },
    { r: 7, c: 0 },
    { r: 7, c: 7 },
];

// Positional weights for the Smart Coastal Bot (corners high, X/C-squares dynamically adjusted).
const BASE_WEIGHTS: readonly (readonly number[])[] = [
    [120, -20,  18,  10,  10,  18, -20, 120],
    [-20, -40,  -4,  -2,  -2,  -4, -40, -20],
    [ 18,  -4,  12,   4,   4,  12,  -4,  18],
    [ 10,  -2,   4,   3,   3,   4,  -2,  10],
    [ 10,  -2,   4,   3,   3,   4,  -2,  10],
    [ 18,  -4,  12,   4,   4,  12,  -4,  18],
    [-20, -40,  -4,  -2,  -2,  -4, -40, -20],
    [120, -20,  18,  10,  10,  18, -20, 120],
];

function makeSessionId(): string {
    return `tf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function inBounds(r: number, c: number): boolean {
    return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}

function opponentOf(p: 1 | 2): 1 | 2 {
    return p === 1 ? 2 : 1;
}

function createEmptyBoard(): CellValue[][] {
    const b: CellValue[][] = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
        b.push(new Array<CellValue>(BOARD_SIZE).fill(0));
    }
    return b;
}

function createInitialBoard(): CellValue[][] {
    const b = createEmptyBoard();
    b[3][3] = 1;
    b[4][4] = 1;
    b[3][4] = 2;
    b[4][3] = 2;
    return b;
}

function cloneBoard(src: readonly (readonly CellValue[])[]): CellValue[][] {
    return src.map((row) => row.slice());
}

function getFlipsForMove(
    board: readonly (readonly CellValue[])[],
    r: number,
    c: number,
    player: 1 | 2,
): Coord[] {
    if (!inBounds(r, c) || board[r][c] !== 0) return [];
    const opp = opponentOf(player);
    const totalFlips: Coord[] = [];

    for (const [dr, dc] of DIRECTIONS) {
        let nr = r + dr;
        let nc = c + dc;
        const line: Coord[] = [];

        while (inBounds(nr, nc) && board[nr][nc] === opp) {
            line.push({ r: nr, c: nc });
            nr += dr;
            nc += dc;
        }

        if (line.length > 0 && inBounds(nr, nc) && board[nr][nc] === player) {
            for (const cell of line) {
                totalFlips.push(cell);
            }
        }
    }

    return totalFlips;
}

function getLegalMoves(board: readonly (readonly CellValue[])[], player: 1 | 2): Coord[] {
    const moves: Coord[] = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (board[r][c] === 0 && getFlipsForMove(board, r, c, player).length > 0) {
                moves.push({ r, c });
            }
        }
    }
    return moves;
}

function countDiscs(board: readonly (readonly CellValue[])[]): { ivory: number; obsidian: number; empty: number } {
    let ivory = 0;
    let obsidian = 0;
    let empty = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            const v = board[r][c];
            if (v === 1) ivory++;
            else if (v === 2) obsidian++;
            else empty++;
        }
    }
    return { ivory, obsidian, empty };
}

function dynamicSquareWeight(board: readonly (readonly CellValue[])[], r: number, c: number, player: 1 | 2): number {
    // Adjust X-squares and C-squares when their adjacent corner is already occupied.
    for (const corner of CORNERS) {
        const dr = Math.abs(r - corner.r);
        const dc = Math.abs(c - corner.c);
        if (dr <= 1 && dc <= 1 && (dr !== 0 || dc !== 0)) {
            const cornerVal = board[corner.r][corner.c];
            if (cornerVal === player) {
                return dr === 1 && dc === 1 ? 18 : 22;
            }
            if (cornerVal !== 0) {
                return 4;
            }
            // Corner is still empty: strongly penalize X-squares, moderately penalize C-squares.
            return dr === 1 && dc === 1 ? -48 : -24;
        }
    }
    return BASE_WEIGHTS[r][c];
}

export class TideFlipGame implements MultiplayerCanvasGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: MultiplayerGameCallbacks;

    private active = false;
    private disposed = false;
    private rafId = 0;
    private lastMs = 0;
    private elapsedSec = 0;

    private cssW = 480;
    private cssH = 480;
    private boardX = 0;
    private boardY = TOP_HEADROOM;
    private boardPx = 320;
    private cellPx = 40;
    private framePad = 14;

    private phase: MultiplayerPhase = 'lobby';
    private isBotMatch = false;
    private botDifficulty: BotDifficulty = 'medium';
    private isHost = true;
    private sessionId: string | null = null;
    private peerUserId: string | null = null;
    private peerName: string | null = null;

    private board: CellValue[][] = createInitialBoard();
    private currentTurn: 1 | 2 = 1;
    private legalMoves: Coord[] = [];
    private lastMove: Coord | null = null;
    private hoverCell: Coord | null = null;

    private anims = new Map<string, CellAnim>();
    private ripples: RippleFx[] = [];
    private passNoticeText: string | null = null;
    private passNoticeTimer = 0;

    private bannerTitle: string | null = null;
    private bannerSub: string | null = null;
    private statusOverride: string | null = null;
    private canRematch = false;
    private matchFinishReported = false;

    private botTimerId: number | null = null;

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
        if (!ctx) throw new Error('TideFlipGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
        this.canvas.addEventListener('pointerleave', this.onPointerLeaveBound);

        this.resize();
        this.emitSnapshot();
        this.render();
    }

    public setActive(next: boolean): void {
        if (this.disposed) return;
        this.active = next;
        if (next) {
            this.resize();
            this.lastMs = performance.now();
            if (!this.rafId) {
                this.rafId = requestAnimationFrame(this.tick);
            }
        } else if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    }

    public resize(): void {
        const rect = this.canvas.getBoundingClientRect();
        const w = Math.max(1, Math.floor(rect.width));
        const h = Math.max(1, Math.floor(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.cssW = w;
        this.cssH = h;

        const tw = Math.floor(w * dpr);
        const th = Math.floor(h * dpr);
        if (this.canvas.width !== tw || this.canvas.height !== th) {
            this.canvas.width = tw;
            this.canvas.height = th;
        }
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const sidePad = 18;
        const bottomPad = 20;
        const availW = Math.max(160, w - sidePad * 2);
        const availH = Math.max(160, h - TOP_HEADROOM - bottomPad);
        const outerSize = Math.min(availW, availH, 560);
        this.framePad = Math.max(10, Math.round(outerSize * 0.036));
        this.boardPx = Math.max(120, outerSize - this.framePad * 2);
        this.cellPx = this.boardPx / BOARD_SIZE;

        this.boardX = (w - this.boardPx) * 0.5;
        this.boardY = TOP_HEADROOM + (availH - outerSize) * 0.5 + this.framePad;

        if (!this.active) {
            this.render();
        }
    }

    public startBotMatch(difficulty?: BotDifficulty): void {
        if (difficulty) this.botDifficulty = difficulty;
        this.clearTimers();
        this.isBotMatch = true;
        this.isHost = true;
        this.peerUserId = null;
        this.peerName =
            this.botDifficulty === 'easy'
                ? 'Chill Bot'
                : this.botDifficulty === 'hard'
                  ? 'Clever Bot'
                  : 'Coastal Bot';
        this.sessionId = makeSessionId();
        this.beginMatch();
    }

    public invitePeer(peer: MultiplayerPeer): void {
        this.clearTimers();
        this.isBotMatch = false;
        this.isHost = true;
        this.peerUserId = peer.userId;
        this.peerName = peer.displayName;
        this.sessionId = makeSessionId();
        this.phase = 'inviting';
        this.board = createInitialBoard();
        this.anims.clear();
        this.ripples = [];
        this.lastMove = null;
        this.legalMoves = [];
        this.passNoticeText = null;
        this.passNoticeTimer = 0;
        this.bannerTitle = null;
        this.bannerSub = null;
        this.statusOverride = `Inviting ${peer.displayName}…`;
        this.canRematch = false;
        this.matchFinishReported = false;

        this.callbacks.sendPeerMsg(peer.userId, {
            kind: 'invite',
            sessionId: this.sessionId,
        });

        this.emitSnapshot();
        this.render();
    }

    public acceptInvite(
        fromUserId: string,
        fromName: string,
        sessionId: string,
        _peerCloakColor?: string,
    ): void {
        this.clearTimers();
        this.isBotMatch = false;
        this.isHost = false;
        this.peerUserId = fromUserId;
        this.peerName = fromName;
        this.sessionId = sessionId;

        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_accept',
            sessionId,
        });

        this.beginMatch();
    }

    public declineInvite(fromUserId: string, sessionId: string): void {
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_decline',
            sessionId,
        });
    }

    public leaveMatch(notifyPeer = true): void {
        this.clearTimers();
        if (notifyPeer && !this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'leave',
                sessionId: this.sessionId,
            });
        }

        this.phase = 'lobby';
        this.isBotMatch = false;
        this.isHost = true;
        this.sessionId = null;
        this.peerUserId = null;
        this.peerName = null;
        this.board = createInitialBoard();
        this.currentTurn = 1;
        this.legalMoves = [];
        this.lastMove = null;
        this.hoverCell = null;
        this.anims.clear();
        this.ripples = [];
        this.passNoticeText = null;
        this.passNoticeTimer = 0;
        this.bannerTitle = null;
        this.bannerSub = null;
        this.statusOverride = null;
        this.canRematch = false;
        this.matchFinishReported = false;

        this.emitSnapshot();
        this.render();
    }

    public requestRematch(): void {
        if (this.isBotMatch) {
            this.startBotMatch();
            return;
        }
        if (!this.peerUserId || !this.sessionId) return;

        this.callbacks.sendPeerMsg(this.peerUserId, {
            kind: 'rematch',
            sessionId: this.sessionId,
        });
        this.beginMatch();
    }

    public handlePeerMsg(
        fromUserId: string,
        fromName: string,
        payload: Record<string, unknown>,
    ): void {
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        const msgSession = typeof payload.sessionId === 'string' ? payload.sessionId : '';

        if (!kind || !msgSession) return;
        if (this.isBotMatch) return;
        if (this.peerUserId !== fromUserId || this.sessionId !== msgSession) return;

        if (kind === 'invite_accept') {
            if (this.phase === 'inviting') {
                if (fromName) this.peerName = fromName;
                this.beginMatch();
            }
            return;
        }

        if (kind === 'invite_decline') {
            if (this.phase === 'inviting') {
                this.clearTimers();
                this.phase = 'lobby';
                this.sessionId = null;
                this.peerUserId = null;
                this.peerName = null;
                this.statusOverride = `${fromName || 'Wanderer'} declined the match.`;
                this.bannerTitle = null;
                this.bannerSub = null;
                this.canRematch = false;
                this.emitSnapshot();
                this.render();
            }
            return;
        }

        if (kind === 'leave') {
            this.clearTimers();
            const leaver = fromName || this.peerName || 'Opponent';
            if (this.phase === 'playing') {
                this.phase = 'ended';
                this.legalMoves = [];
                this.bannerTitle = 'Match Ended';
                this.bannerSub = `${leaver} left the board.`;
                this.statusOverride = `${leaver} left the match.`;
                this.canRematch = false;
            } else {
                this.phase = 'lobby';
                this.sessionId = null;
                this.peerUserId = null;
                this.peerName = null;
                this.statusOverride = `${leaver} left.`;
                this.bannerTitle = null;
                this.bannerSub = null;
                this.canRematch = false;
            }
            this.emitSnapshot();
            this.render();
            return;
        }

        if (kind === 'rematch') {
            if (fromName) this.peerName = fromName;
            this.beginMatch();
            return;
        }

        if (kind === 'move') {
            if (this.phase !== 'playing') return;
            const r = typeof payload.r === 'number' ? Math.floor(payload.r) : -1;
            const c = typeof payload.c === 'number' ? Math.floor(payload.c) : -1;
            const peerPiece = this.getPeerPiece();
            if (this.currentTurn !== peerPiece) return;
            if (!inBounds(r, c)) return;
            const flips = getFlipsForMove(this.board, r, c, peerPiece);
            if (flips.length === 0) return;
            this.applyMove(r, c, peerPiece, flips);
        }
    }

    public dispose(): void {
        this.disposed = true;
        this.clearTimers();
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
        this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
        this.canvas.removeEventListener('pointerleave', this.onPointerLeaveBound);
    }

    private getSelfPiece(): 1 | 2 {
        return this.isHost ? 1 : 2;
    }

    private getPeerPiece(): 1 | 2 {
        return this.isHost ? 2 : 1;
    }

    private getOpponentShortName(): string {
        if (this.isBotMatch) return 'Bot';
        return this.peerName || 'Rival';
    }

    private clearTimers(): void {
        if (this.botTimerId !== null) {
            window.clearTimeout(this.botTimerId);
            this.botTimerId = null;
        }
    }

    private beginMatch(): void {
        this.clearTimers();
        this.phase = 'playing';
        this.board = createInitialBoard();
        this.currentTurn = 1; // Host (Pearl Ivory) always moves first
        this.lastMove = null;
        this.hoverCell = null;
        this.anims.clear();
        this.ripples = [];
        this.passNoticeText = null;
        this.passNoticeTimer = 0;
        this.bannerTitle = null;
        this.bannerSub = null;
        this.statusOverride = null;
        this.canRematch = false;
        this.matchFinishReported = false;

        this.legalMoves = getLegalMoves(this.board, this.currentTurn);
        this.emitSnapshot();
        this.render();
    }

    private handlePointerDown(e: PointerEvent): void {
        if (this.phase !== 'playing') return;
        const selfPiece = this.getSelfPiece();
        if (this.currentTurn !== selfPiece) return;

        const cell = this.pointerToCell(e);
        if (!cell) return;

        const flips = getFlipsForMove(this.board, cell.r, cell.c, selfPiece);
        if (flips.length === 0) return;

        if (!this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'move',
                sessionId: this.sessionId,
                r: cell.r,
                c: cell.c,
            });
        }

        this.applyMove(cell.r, cell.c, selfPiece, flips);
    }

    private handlePointerMove(e: PointerEvent): void {
        if (this.phase !== 'playing' || this.currentTurn !== this.getSelfPiece()) {
            this.hoverCell = null;
            return;
        }
        this.hoverCell = this.pointerToCell(e);
    }

    private pointerToCell(e: PointerEvent): Coord | null {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const col = Math.floor((x - this.boardX) / this.cellPx);
        const row = Math.floor((y - this.boardY) / this.cellPx);
        if (!inBounds(row, col)) return null;
        return { r: row, c: col };
    }

    private applyMove(r: number, c: number, player: 1 | 2, flips: readonly Coord[]): void {
        this.board[r][c] = player;
        this.lastMove = { r, c };
        this.statusOverride = null;

        this.anims.set(`${r},${c}`, {
            kind: 'place',
            fromColor: player,
            toColor: player,
            elapsed: 0,
            delay: 0,
            duration: 0.24,
        });

        this.ripples.push({
            r,
            c,
            color: player === 1 ? 'rgba(255, 253, 247, 0.88)' : 'rgba(54, 75, 89, 0.28)',
            elapsed: 0,
            duration: 0.55,
        });

        for (const flip of flips) {
            const prev = this.board[flip.r][flip.c];
            this.board[flip.r][flip.c] = player;
            const dist = Math.hypot(flip.r - r, flip.c - c);
            this.anims.set(`${flip.r},${flip.c}`, {
                kind: 'flip',
                fromColor: prev,
                toColor: player,
                elapsed: 0,
                delay: Math.min(0.28, dist * 0.048),
                duration: 0.34,
            });
        }

        // Audio feedback: coastal water plop + kalimba chime scaled by flip count
        this.audio.playWaterPlop(0.92 + Math.random() * 0.16, 0.15);
        const noteIdx = Math.min(Math.max(0, flips.length - 1), KALIMBA_PENTATONIC.length - 1);
        this.audio.playGlassKalimbaNote(KALIMBA_PENTATONIC[noteIdx]);

        // Advance turn with auto-pass and end-of-game detection
        const nextPlayer = opponentOf(player);
        const nextMoves = getLegalMoves(this.board, nextPlayer);

        if (nextMoves.length > 0) {
            this.currentTurn = nextPlayer;
            this.legalMoves = nextMoves;
            this.passNoticeText = null;
            this.passNoticeTimer = 0;
        } else {
            const samePlayerMoves = getLegalMoves(this.board, player);
            if (samePlayerMoves.length > 0) {
                this.currentTurn = player;
                this.legalMoves = samePlayerMoves;
                const skippedName =
                    nextPlayer === this.getSelfPiece()
                        ? 'You have'
                        : `${this.getOpponentShortName()} has`;
                const nextActor =
                    player === this.getSelfPiece()
                        ? 'Your turn again'
                        : `${this.getOpponentShortName()} goes again`;
                this.passNoticeText = `${skippedName} no legal moves — ${nextActor}`;
                this.passNoticeTimer = 2.6;
                this.statusOverride = this.passNoticeText;
            } else {
                this.finishMatch();
                return;
            }
        }

        this.emitSnapshot();
        this.render();

        if (this.isBotMatch && this.phase === 'playing' && this.currentTurn === this.getPeerPiece()) {
            this.scheduleBotMove();
        }
    }

    private scheduleBotMove(): void {
        this.clearTimers();
        const delay = BOT_DELAY_MIN_MS + Math.floor(Math.random() * BOT_DELAY_JITTER_MS);
        this.botTimerId = window.setTimeout(() => {
            this.botTimerId = null;
            if (this.disposed || this.phase !== 'playing' || !this.isBotMatch) return;
            const botPiece = this.getPeerPiece();
            if (this.currentTurn !== botPiece) return;

            const choice = this.chooseBotMove(botPiece);
            if (!choice) return;
            this.applyMove(choice.r, choice.c, botPiece, choice.flips);
        }, delay);
    }

    private chooseBotMove(botPiece: 1 | 2): { r: number; c: number; flips: Coord[] } | null {
        const moves = getLegalMoves(this.board, botPiece);
        if (moves.length === 0) return null;

        const randomChance =
            this.botDifficulty === 'easy' ? 0.68 : this.botDifficulty === 'medium' ? 0.28 : 0;
        if (randomChance > 0 && Math.random() < randomChance) {
            const pick = moves[Math.floor(Math.random() * moves.length)];
            return { r: pick.r, c: pick.c, flips: getFlipsForMove(this.board, pick.r, pick.c, botPiece) };
        }

        const { empty } = countDiscs(this.board);
        const opp = opponentOf(botPiece);
        const lateGame = empty <= 14;

        let best: { r: number; c: number; flips: Coord[]; score: number } | null = null;

        for (const m of moves) {
            const flips = getFlipsForMove(this.board, m.r, m.c, botPiece);
            const posWeight = dynamicSquareWeight(this.board, m.r, m.c, botPiece);

            // Simulate move for mobility & corner safety check
            const sim = cloneBoard(this.board);
            sim[m.r][m.c] = botPiece;
            for (const f of flips) sim[f.r][f.c] = botPiece;

            const oppMoves = getLegalMoves(sim, opp);
            let givesCorner = false;
            for (const om of oppMoves) {
                if ((om.r === 0 || om.r === 7) && (om.c === 0 || om.c === 7)) {
                    givesCorner = true;
                    break;
                }
            }

            let score = posWeight;
            score += flips.length * (lateGame ? 4.5 : 1.1);
            score -= oppMoves.length * (lateGame ? 1.5 : 4.2);
            if (oppMoves.length === 0) score += 45; // Force pass bonus
            if (givesCorner) score -= 85;
            score += Math.random() * 1.4;

            if (!best || score > best.score) {
                best = { r: m.r, c: m.c, flips, score };
            }
        }

        return best ? { r: best.r, c: best.c, flips: best.flips } : null;
    }

    private finishMatch(): void {
        this.clearTimers();
        this.phase = 'ended';
        this.legalMoves = [];
        this.hoverCell = null;
        this.canRematch = true;

        const counts = countDiscs(this.board);
        const selfPiece = this.getSelfPiece();
        const selfCount = selfPiece === 1 ? counts.ivory : counts.obsidian;
        const oppCount = selfPiece === 1 ? counts.obsidian : counts.ivory;
        const oppName = this.getOpponentShortName();

        const won = selfCount > oppCount;
        const tied = selfCount === oppCount;
        const finalScore = selfCount * 15 + (won ? 200 : 0);

        if (won) {
            this.bannerTitle = 'Tide Victory';
            this.bannerSub = `You ${selfCount} · ${oppName} ${oppCount}`;
            this.statusOverride = `You won ${selfCount}–${oppCount}!`;
            this.audio.playMilestoneCue();
        } else if (tied) {
            this.bannerTitle = 'Even Tide';
            this.bannerSub = `Tied ${selfCount}–${oppCount}`;
            this.statusOverride = `Match tied ${selfCount}–${oppCount}.`;
        } else {
            this.bannerTitle = `${oppName} Wins`;
            this.bannerSub = `You ${selfCount} · ${oppName} ${oppCount}`;
            this.statusOverride = `${oppName} won ${oppCount}–${selfCount}.`;
        }

        this.emitSnapshot();
        this.render();

        if (!this.matchFinishReported) {
            this.matchFinishReported = true;
            this.callbacks.onMatchFinish(finalScore, won);
        }
    }

    private emitSnapshot(): void {
        const counts = countDiscs(this.board);
        const selfPiece = this.getSelfPiece();
        const selfCount = selfPiece === 1 ? counts.ivory : counts.obsidian;
        const oppCount = selfPiece === 1 ? counts.obsidian : counts.ivory;
        const oppName = this.getOpponentShortName();

        let statusText: string;
        if (this.statusOverride) {
            statusText = this.statusOverride;
        } else if (this.phase === 'lobby') {
            statusText = 'Play Coastal Bot or invite a friend nearby.';
        } else if (this.phase === 'inviting') {
            statusText = `Waiting for ${this.peerName || 'friend'} to accept…`;
        } else if (this.phase === 'playing') {
            const myTurn = this.currentTurn === selfPiece;
            const myShell = selfPiece === 1 ? 'Pearl Ivory' : 'Obsidian Teal';
            statusText = myTurn
                ? `Your turn (${myShell})`
                : `${oppName}'s turn…`;
        } else {
            statusText = `Final: You ${selfCount} · ${oppName} ${oppCount}`;
        }

        const scoreText =
            this.phase === 'lobby'
                ? 'Pearl 2 · Obsidian 2'
                : `You ${selfCount} · ${oppName} ${oppCount}`;

        const snap: MultiplayerHudSnapshot = {
            phase: this.phase,
            statusText,
            scoreText,
            peerName: this.peerName,
            bannerTitle: this.bannerTitle,
            bannerSub: this.bannerSub,
            canRematch: this.canRematch,
            isBotMatch: this.isBotMatch,
        };
        this.callbacks.onSnapshot(snap);
    }

    private readonly tick = (now: number): void => {
        if (this.disposed || !this.active) {
            this.rafId = 0;
            return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastMs) * 0.001));
        this.lastMs = now;
        this.elapsedSec += dt;

        this.updateEffects(dt);
        this.render();
        this.rafId = requestAnimationFrame(this.tick);
    };

    private updateEffects(dt: number): void {
        for (const [key, anim] of this.anims) {
            anim.elapsed += dt;
            if (anim.elapsed >= anim.delay + anim.duration) {
                this.anims.delete(key);
            }
        }

        if (this.ripples.length > 0) {
            const nextRipples: RippleFx[] = [];
            for (const rip of this.ripples) {
                rip.elapsed += dt;
                if (rip.elapsed < rip.duration) {
                    nextRipples.push(rip);
                }
            }
            this.ripples = nextRipples;
        }

        if (this.passNoticeTimer > 0) {
            this.passNoticeTimer = Math.max(0, this.passNoticeTimer - dt);
            if (this.passNoticeTimer === 0) {
                this.passNoticeText = null;
            }
        }
    }

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        ctx.clearRect(0, 0, w, h);

        drawMinimalBackdrop(ctx, w, h, 'sand');
        this.drawTactileBoard(ctx);
        this.drawLegalHints(ctx);
        this.drawRipples(ctx);
        this.drawDiscs(ctx);
        this.drawPassPill(ctx);
    }

    private drawTactileBoard(ctx: CanvasRenderingContext2D): void {
        const bx = this.boardX;
        const by = this.boardY;
        const bp = this.boardPx;
        const fp = this.framePad;
        const ox = bx - fp;
        const oy = by - fp;
        const outerSize = bp + fp * 2;
        const outerR = Math.max(14, fp * 1.25);

        // Sculpted warm matte sand tray frame
        drawTactileTray(ctx, ox, oy, outerSize, outerSize, outerR, {
            fill: '#EFE9DC',
            lipColor: '#D6CCBA',
            borderColor: 'rgba(42, 54, 62, 0.08)',
            lipDepth: 4,
            shadowOffsetY: 8,
        });

        // Recessed sunlit coastal sage-aqua 8×8 grid
        const innerR = Math.max(8, outerR - fp * 0.65);
        ctx.save();
        studioRoundRect(ctx, bx, by, bp, bp, innerR);
        ctx.clip();

        // Alternating matte sage-aqua squares
        for (let r = 0; r < BOARD_SIZE; r++) {
            for (let c = 0; c < BOARD_SIZE; c++) {
                const cx = bx + c * this.cellPx;
                const cy = by + r * this.cellPx;
                const isLight = (r + c) % 2 === 0;
                ctx.fillStyle = isLight ? '#D6ECE8' : '#C8E4DF';
                ctx.fillRect(cx, cy, this.cellPx + 0.5, this.cellPx + 0.5);

                // Subtle last-played cell tint
                if (this.lastMove && this.lastMove.r === r && this.lastMove.c === c) {
                    ctx.fillStyle = 'rgba(232, 179, 57, 0.22)';
                    ctx.fillRect(cx, cy, this.cellPx, this.cellPx);
                }
            }
        }

        // Crisp hairline grid dividers
        ctx.strokeStyle = 'rgba(42, 92, 98, 0.12)';
        ctx.lineWidth = 1;
        for (let i = 1; i < BOARD_SIZE; i++) {
            const posX = Math.round(bx + i * this.cellPx) + 0.5;
            const posY = Math.round(by + i * this.cellPx) + 0.5;

            ctx.beginPath();
            ctx.moveTo(posX, by);
            ctx.lineTo(posX, by + bp);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(bx, posY);
            ctx.lineTo(bx + bp, posY);
            ctx.stroke();
        }

        // 4 subtle Othello star-point markers
        const starPoints = [2, 6];
        ctx.fillStyle = 'rgba(42, 92, 98, 0.22)';
        for (const sr of starPoints) {
            for (const sc of starPoints) {
                ctx.beginPath();
                ctx.arc(bx + sc * this.cellPx, by + sr * this.cellPx, 2.2, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Gentle recessed top-edge shadow inside the board well
        ctx.fillStyle = 'rgba(42, 54, 62, 0.06)';
        ctx.fillRect(bx, by, bp, 2);

        ctx.restore();

        // Crisp hairline well border
        ctx.save();
        ctx.strokeStyle = 'rgba(42, 92, 98, 0.14)';
        ctx.lineWidth = 1;
        studioRoundRect(ctx, bx + 0.5, by + 0.5, bp - 1, bp - 1, innerR);
        ctx.stroke();
        ctx.restore();
    }

    private drawLegalHints(ctx: CanvasRenderingContext2D): void {
        if (this.phase !== 'playing') return;
        const selfPiece = this.getSelfPiece();
        if (this.currentTurn !== selfPiece) return;

        const ringRadius = Math.max(4.5, this.cellPx * 0.155);

        for (const m of this.legalMoves) {
            const cx = this.boardX + (m.c + 0.5) * this.cellPx;
            const cy = this.boardY + (m.r + 0.5) * this.cellPx;
            const isHovered = this.hoverCell !== null && this.hoverCell.r === m.r && this.hoverCell.c === m.c;

            ctx.save();
            if (isHovered) {
                ctx.fillStyle = selfPiece === 1
                    ? 'rgba(255, 253, 247, 0.42)'
                    : 'rgba(54, 75, 89, 0.09)';
                ctx.fillRect(
                    this.boardX + m.c * this.cellPx,
                    this.boardY + m.r * this.cellPx,
                    this.cellPx,
                    this.cellPx,
                );

                // Clean translucent matte disc preview
                ctx.globalAlpha = 0.4;
                this.drawShellDisc(ctx, cx, cy, this.cellPx * 0.39, selfPiece, 1, 1, false);
            } else {
                // Subtle tactile ring marker (zero glow)
                ctx.strokeStyle = 'rgba(42, 54, 62, 0.22)';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    private drawRipples(ctx: CanvasRenderingContext2D): void {
        for (const rip of this.ripples) {
            const t = Math.min(1, rip.elapsed / rip.duration);
            const eased = 1 - Math.pow(1 - t, 3);
            const cx = this.boardX + (rip.c + 0.5) * this.cellPx;
            const cy = this.boardY + (rip.r + 0.5) * this.cellPx;
            const radius = this.cellPx * (0.28 + eased * 0.36);

            ctx.save();
            ctx.globalAlpha = (1 - t) * 0.65;
            ctx.strokeStyle = rip.color;
            ctx.lineWidth = Math.max(1.1, 2.2 * (1 - t));
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }

    private drawDiscs(ctx: CanvasRenderingContext2D): void {
        const radius = this.cellPx * 0.4;

        for (let r = 0; r < BOARD_SIZE; r++) {
            for (let c = 0; c < BOARD_SIZE; c++) {
                const cellVal = this.board[r][c];
                if (cellVal === 0) continue;

                const cx = this.boardX + (c + 0.5) * this.cellPx;
                const cy = this.boardY + (r + 0.5) * this.cellPx;
                const anim = this.anims.get(`${r},${c}`);

                let displayColor: 1 | 2 = cellVal;
                let scaleX = 1;
                let scaleY = 1;
                let glint = 0;

                if (anim) {
                    if (anim.elapsed < anim.delay) {
                        displayColor = anim.fromColor === 0 ? cellVal : anim.fromColor;
                    } else {
                        const p = Math.min(1, (anim.elapsed - anim.delay) / anim.duration);
                        if (anim.kind === 'place') {
                            // Crisp elastic settle on placement
                            const overshoot = 1 + Math.sin(p * Math.PI) * 0.1;
                            const easeOut = 1 - Math.pow(1 - p, 3);
                            scaleX = (0.32 + 0.68 * easeOut) * overshoot;
                            scaleY = scaleX;
                        } else {
                            // 3D coin-flip horizontal squeeze with color swap at midpoint
                            const angle = p * Math.PI;
                            scaleX = Math.max(0.05, Math.abs(Math.cos(angle)));
                            scaleY = 1 + Math.sin(angle) * 0.12;
                            displayColor = p < 0.5
                                ? (anim.fromColor === 0 ? cellVal : anim.fromColor)
                                : (anim.toColor === 0 ? cellVal : anim.toColor);
                            glint = Math.sin(angle);
                        }
                    }
                }

                const isLast = this.lastMove !== null && this.lastMove.r === r && this.lastMove.c === c;
                this.drawShellDisc(ctx, cx, cy, radius, displayColor, scaleX, scaleY, isLast, glint);
            }
        }
    }

    private drawShellDisc(
        ctx: CanvasRenderingContext2D,
        cx: number,
        cy: number,
        radius: number,
        color: 1 | 2,
        scaleX: number,
        scaleY: number,
        isLastMove: boolean,
        glint = 0,
    ): void {
        const rimDrop = Math.max(2, radius * 0.11);

        ctx.save();
        ctx.translate(cx, cy - rimDrop * 0.25);
        ctx.scale(scaleX, scaleY);

        // Soft layered offset ambient contact shadow (zero shadowBlur)
        ctx.beginPath();
        ctx.arc(0, rimDrop + radius * 0.11, radius * 1.01, 0, Math.PI * 2);
        ctx.fillStyle = color === 1
            ? 'rgba(42, 54, 62, 0.08)'
            : 'rgba(42, 54, 62, 0.11)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, rimDrop + radius * 0.04, radius, 0, Math.PI * 2);
        ctx.fillStyle = color === 1
            ? 'rgba(42, 54, 62, 0.11)'
            : 'rgba(42, 54, 62, 0.15)';
        ctx.fill();

        // Physical bottom depth rim
        ctx.beginPath();
        ctx.arc(0, rimDrop, radius, 0, Math.PI * 2);
        ctx.fillStyle = color === 1 ? '#DED7C8' : '#23333E';
        ctx.fill();

        // Main tactile matte face
        const faceGrad = ctx.createLinearGradient(0, -radius, 0, radius);
        if (color === 1) {
            faceGrad.addColorStop(0, '#FFFDF7');
            faceGrad.addColorStop(1, '#F3EDE0');
        } else {
            faceGrad.addColorStop(0, '#364B59');
            faceGrad.addColorStop(1, '#2B3D49');
        }

        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fillStyle = faceGrad;
        ctx.fill();

        // Clean concentric subtle inner ring
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
        ctx.strokeStyle = color === 1
            ? 'rgba(42, 54, 62, 0.08)'
            : 'rgba(255, 255, 255, 0.13)';
        ctx.lineWidth = Math.max(1, radius * 0.05);
        ctx.stroke();

        // Crisp subtle top-edge specular arc
        ctx.beginPath();
        ctx.arc(0, 0, radius - 0.8, Math.PI * 1.15, Math.PI * 1.85);
        ctx.strokeStyle = color === 1
            ? 'rgba(255, 255, 255, 0.9)'
            : 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Crisp hairline outer rim
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.strokeStyle = color === 1
            ? 'rgba(42, 54, 62, 0.10)'
            : 'rgba(20, 30, 36, 0.24)';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Mid-flip subtle matte light catch
        if (glint > 0.15) {
            ctx.beginPath();
            ctx.arc(0, 0, radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${glint * 0.22})`;
            ctx.fill();
        }

        // Last-move subtle center pip
        if (isLastMove) {
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(2.5, radius * 0.16), 0, Math.PI * 2);
            ctx.fillStyle = color === 1 ? TACTILE_PALETTE.accentGold : '#8CD4CC';
            ctx.fill();
        }

        ctx.restore();
    }

    private drawPassPill(ctx: CanvasRenderingContext2D): void {
        if (!this.passNoticeText || this.passNoticeTimer <= 0) return;

        const alpha = Math.min(1, this.passNoticeTimer * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '600 12px system-ui, -apple-system, sans-serif';
        const textW = ctx.measureText(this.passNoticeText).width;
        const pillW = textW + 28;
        const pillH = 28;
        const px = (this.cssW - pillW) * 0.5;
        const py = Math.max(TOP_HEADROOM + 4, this.boardY - this.framePad - pillH - 8);

        drawTactilePill(
            ctx,
            px,
            py,
            pillW,
            pillH,
            'rgba(255, 255, 255, 0.9)',
            'rgba(42, 54, 62, 0.09)',
        );

        ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.passNoticeText, this.cssW * 0.5, py + pillH * 0.5 + 0.5);
        ctx.restore();
    }
}
