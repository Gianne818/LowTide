import type { AudioEngine } from '../environment/AudioEngine';
import { CLOAK_IDS, CLOAK_PALETTES, isCloakId } from '../assets/palettes/cosmetics';
import {
    TACTILE_PALETTE,
    drawMinimalBackdrop,
    drawTactileTray,
    studioRoundRect,
} from './studioCraft';
import type {
    BotDifficulty,
    MultiplayerCanvasGame,
    MultiplayerGameCallbacks,
    MultiplayerHudSnapshot,
    MultiplayerPeer,
    MultiplayerPhase,
} from './multiplayerTypes';

type PlayerSlot = 1 | 2;

interface Piece {
    readonly owner: PlayerSlot;
    readonly king: boolean;
}

type BoardCell = Piece | null;

interface Coord {
    readonly r: number;
    readonly c: number;
}

interface MoveStep {
    readonly fromR: number;
    readonly fromC: number;
    readonly toR: number;
    readonly toC: number;
    readonly isJump: boolean;
    readonly capR: number;
    readonly capC: number;
}

interface HopAnim {
    readonly piece: Piece;
    readonly fromR: number;
    readonly fromC: number;
    readonly toR: number;
    readonly toC: number;
    readonly isJump: boolean;
    readonly crownedNow: boolean;
    elapsed: number;
    readonly duration: number;
}

interface Ripple {
    readonly r: number;
    readonly c: number;
    readonly color: string;
    elapsed: number;
    readonly duration: number;
}

interface BoardMetrics {
    readonly boardX: number;
    readonly boardY: number;
    readonly boardSize: number;
    readonly cellSize: number;
}

const SIZE = 8;
const TOP_HUD_HEADROOM = 54;
const MOVE_ANIM_SEC = 0.18;
const MAX_QUIET_MOVES = 40;
const FALLBACK_P1_HEX: string = TACTILE_PALETTE.accentTeal;
const FALLBACK_P2_HEX: string = TACTILE_PALETTE.accentGold;

function resolveCloakHex(raw?: string | null): string {
    if (raw && isCloakId(raw)) {
        return CLOAK_PALETTES[raw].swatchHex;
    }
    if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
        return raw.trim().toLowerCase();
    }
    return CLOAK_PALETTES.terracotta.swatchHex;
}

function parseHexRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    if (Number.isNaN(n)) return [63, 180, 166];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colorDistanceSq(hexA: string, hexB: string): number {
    const [r1, g1, b1] = parseHexRgb(hexA);
    const [r2, g2, b2] = parseHexRgb(hexB);
    return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

function pickBotCloakHex(selfHex: string): string {
    const normalizedSelf = selfHex.toLowerCase();
    for (const id of CLOAK_IDS) {
        const candidate = CLOAK_PALETTES[id].swatchHex.toLowerCase();
        if (candidate !== normalizedSelf && colorDistanceSq(candidate, normalizedSelf) > 12000) {
            return candidate;
        }
    }
    return normalizedSelf === FALLBACK_P2_HEX ? FALLBACK_P1_HEX : FALLBACK_P2_HEX;
}

function mixHex(hex: string, target: [number, number, number], amount: number): string {
    const [r, g, b] = parseHexRgb(hex);
    const t = Math.max(0, Math.min(1, amount));
    return `rgb(${Math.round(r + (target[0] - r) * t)}, ${Math.round(g + (target[1] - g) * t)}, ${Math.round(b + (target[2] - b) * t)})`;
}

function generateSessionId(): string {
    return `dc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createInitialBoard(): BoardCell[][] {
    const board: BoardCell[][] = Array.from({ length: SIZE }, () =>
        new Array<BoardCell>(SIZE).fill(null),
    );
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if ((r + c) % 2 === 1) {
                if (r < 3) board[r][c] = { owner: 2, king: false };
                else if (r > 4) board[r][c] = { owner: 1, king: false };
            }
        }
    }
    return board;
}

function cloneBoard(board: BoardCell[][]): BoardCell[][] {
    return board.map((row) => row.map((cell) => (cell ? { owner: cell.owner, king: cell.king } : null)));
}

function inBounds(r: number, c: number): boolean {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function pieceDirs(piece: Piece): readonly (readonly [number, number])[] {
    if (piece.king) {
        return [
            [-1, -1],
            [-1, 1],
            [1, -1],
            [1, 1],
        ];
    }
    const dr = piece.owner === 1 ? -1 : 1;
    return [
        [dr, -1],
        [dr, 1],
    ];
}

function getJumpsForPiece(board: BoardCell[][], r: number, c: number): MoveStep[] {
    const piece = board[r][c];
    if (!piece) return [];
    const jumps: MoveStep[] = [];
    for (const [dr, dc] of pieceDirs(piece)) {
        const mr = r + dr;
        const mc = c + dc;
        const tr = r + dr * 2;
        const tc = c + dc * 2;
        if (!inBounds(tr, tc)) continue;
        const mid = board[mr][mc];
        if (mid && mid.owner !== piece.owner && !board[tr][tc]) {
            jumps.push({ fromR: r, fromC: c, toR: tr, toC: tc, isJump: true, capR: mr, capC: mc });
        }
    }
    return jumps;
}

function getSlidesForPiece(board: BoardCell[][], r: number, c: number): MoveStep[] {
    const piece = board[r][c];
    if (!piece) return [];
    const moves: MoveStep[] = [];
    for (const [dr, dc] of pieceDirs(piece)) {
        const tr = r + dr;
        const tc = c + dc;
        if (inBounds(tr, tc) && !board[tr][tc]) {
            moves.push({ fromR: r, fromC: c, toR: tr, toC: tc, isJump: false, capR: -1, capC: -1 });
        }
    }
    return moves;
}

function getLegalMoves(
    board: BoardCell[][],
    player: PlayerSlot,
    chainPos: Coord | null,
): MoveStep[] {
    if (chainPos) {
        const p = board[chainPos.r][chainPos.c];
        if (!p || p.owner !== player) return [];
        return getJumpsForPiece(board, chainPos.r, chainPos.c);
    }

    const jumps: MoveStep[] = [];
    const slides: MoveStep[] = [];
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const p = board[r][c];
            if (!p || p.owner !== player) continue;
            const pj = getJumpsForPiece(board, r, c);
            if (pj.length > 0) jumps.push(...pj);
            else if (jumps.length === 0) slides.push(...getSlidesForPiece(board, r, c));
        }
    }
    return jumps.length > 0 ? jumps : slides;
}

function applyStepToBoard(
    board: BoardCell[][],
    step: MoveStep,
): { board: BoardCell[][]; crownedNow: boolean; chainPos: Coord | null } {
    const next = cloneBoard(board);
    const moving = next[step.fromR][step.fromC];
    if (!moving) return { board: next, crownedNow: false, chainPos: null };

    next[step.fromR][step.fromC] = null;
    if (step.isJump && inBounds(step.capR, step.capC)) {
        next[step.capR][step.capC] = null;
    }

    const shouldCrown =
        !moving.king &&
        ((moving.owner === 1 && step.toR === 0) || (moving.owner === 2 && step.toR === SIZE - 1));
    next[step.toR][step.toC] = { owner: moving.owner, king: moving.king || shouldCrown };

    let chainPos: Coord | null = null;
    if (step.isJump && !shouldCrown) {
        const more = getJumpsForPiece(next, step.toR, step.toC);
        if (more.length > 0) {
            chainPos = { r: step.toR, c: step.toC };
        }
    }
    return { board: next, crownedNow: shouldCrown, chainPos };
}

function countPieces(board: BoardCell[][]): { p1: number; p1K: number; p2: number; p2K: number } {
    let p1 = 0;
    let p1K = 0;
    let p2 = 0;
    let p2K = 0;
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const p = board[r][c];
            if (!p) continue;
            if (p.owner === 1) {
                p1++;
                if (p.king) p1K++;
            } else {
                p2++;
                if (p.king) p2K++;
            }
        }
    }
    return { p1, p1K, p2, p2K };
}

function evaluateBoard(board: BoardCell[][], perspective: PlayerSlot): number {
    let score = 0;
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const p = board[r][c];
            if (!p) continue;
            let val = p.king ? 175 : 100;
            // Advancement bonus for men
            if (!p.king) {
                const adv = p.owner === 1 ? SIZE - 1 - r : r;
                val += adv * 6;
                // Keep back row anchored slightly
                if ((p.owner === 1 && r === SIZE - 1) || (p.owner === 2 && r === 0)) {
                    val += 14;
                }
            }
            // Center control
            if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 10;
            if (c === 0 || c === SIZE - 1) val += 4;
            score += p.owner === perspective ? val : -val;
        }
    }
    return score;
}

/** Expand all complete turn sequences (handling mandatory multi-jump chains) for minimax. */
function expandTurnSequences(
    board: BoardCell[][],
    player: PlayerSlot,
    chainPos: Coord | null,
    prefix: MoveStep[] = [],
): { steps: MoveStep[]; board: BoardCell[][] }[] {
    const legal = getLegalMoves(board, player, chainPos);
    if (legal.length === 0) return [];
    const out: { steps: MoveStep[]; board: BoardCell[][] }[] = [];
    for (const step of legal) {
        const res = applyStepToBoard(board, step);
        const path = [...prefix, step];
        if (res.chainPos) {
            out.push(...expandTurnSequences(res.board, player, res.chainPos, path));
        } else {
            out.push({ steps: path, board: res.board });
        }
    }
    return out;
}

export class DriftCheckersGame implements MultiplayerCanvasGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: MultiplayerGameCallbacks;

    private active = false;
    private disposed = false;
    private rafId: number | null = null;
    private lastFrameTime = 0;
    private elapsedSec = 0;

    private width = 640;
    private height = 480;
    private dpr = 1;

    private phase: MultiplayerPhase = 'lobby';
    private isBotMatch = false;
    private botDifficulty: BotDifficulty = 'medium';
    private sessionId: string | null = null;
    private peerUserId: string | null = null;
    private peerName: string | null = null;

    private selfPlayer: PlayerSlot = 1;
    private opponentPlayer: PlayerSlot = 2;
    private starterPlayer: PlayerSlot = 1;
    private currentTurn: PlayerSlot = 1;
    private p1Color = FALLBACK_P1_HEX;
    private p2Color = FALLBACK_P2_HEX;
    private noticeText: string | null = null;

    private board: BoardCell[][] = createInitialBoard();
    private selected: Coord | null = null;
    private chainPos: Coord | null = null;
    private hoverCell: Coord | null = null;
    private quietMoves = 0;
    private moveSeq = 0;
    private lastMove: { fromR: number; fromC: number; toR: number; toC: number } | null = null;

    private hopAnim: HopAnim | null = null;
    private ripples: Ripple[] = [];
    private botTimer: number | null = null;

    private winner: PlayerSlot | 'draw' | null = null;
    private winReason: string | null = null;

    private readonly onPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
    private readonly onPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
    private readonly onPointerLeave = () => {
        this.hoverCell = null;
    };

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: MultiplayerGameCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('DriftCheckersGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.canvas.addEventListener('pointerdown', this.onPointerDown);
        this.canvas.addEventListener('pointermove', this.onPointerMove);
        this.canvas.addEventListener('pointerleave', this.onPointerLeave);
        this.resize();
        this.emitSnapshot();
    }

    public setActive(next: boolean): void {
        if (this.disposed) return;
        this.active = next;
        if (next) {
            this.resize();
            this.startLoop();
            if (this.phase === 'playing') {
                this.maybeScheduleBot();
            }
        } else {
            this.stopLoop();
            this.clearBotTimer();
        }
    }

    public resize(): void {
        if (this.disposed) return;
        const parent = this.canvas.parentElement;
        const rect = parent ? parent.getBoundingClientRect() : this.canvas.getBoundingClientRect();
        const w = Math.max(280, Math.floor(rect.width || 640));
        const h = Math.max(300, Math.floor(rect.height || 480));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (this.width !== w || this.height !== h || this.dpr !== dpr) {
            this.width = w;
            this.height = h;
            this.dpr = dpr;
            this.canvas.width = Math.floor(w * dpr);
            this.canvas.height = Math.floor(h * dpr);
            this.canvas.style.width = `${w}px`;
            this.canvas.style.height = `${h}px`;
        }
    }

    public startBotMatch(difficulty: BotDifficulty = 'medium'): void {
        this.clearBotTimer();
        this.botDifficulty = difficulty;
        const self = this.callbacks.getSelfUser();
        this.p1Color = resolveCloakHex(self.cloakColor);
        this.p2Color = pickBotCloakHex(this.p1Color);
        this.isBotMatch = true;
        this.selfPlayer = 1;
        this.opponentPlayer = 2;
        this.starterPlayer = 1;
        this.sessionId = generateSessionId();
        this.peerUserId = null;
        this.peerName =
            difficulty === 'easy' ? 'Chill Bot' : difficulty === 'hard' ? 'Clever Bot' : 'Tide Bot';
        this.beginMatch();
    }

    public invitePeer(peer: MultiplayerPeer): void {
        this.clearBotTimer();
        const self = this.callbacks.getSelfUser();
        this.p1Color = resolveCloakHex(self.cloakColor);
        this.p2Color = resolveCloakHex(peer.cloakColor);
        this.isBotMatch = false;
        this.selfPlayer = 1;
        this.opponentPlayer = 2;
        this.starterPlayer = 1;
        this.sessionId = generateSessionId();
        this.peerUserId = peer.userId;
        this.peerName = peer.displayName;
        this.phase = 'inviting';
        this.noticeText = null;
        this.resetBoard();
        this.callbacks.sendPeerMsg(peer.userId, {
            kind: 'invite',
            sessionId: this.sessionId,
            cloakColor: self.cloakColor,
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
        const self = this.callbacks.getSelfUser();
        this.p2Color = resolveCloakHex(self.cloakColor);
        this.p1Color = resolveCloakHex(peerCloakColor);
        this.isBotMatch = false;
        this.selfPlayer = 2;
        this.opponentPlayer = 1;
        this.starterPlayer = 1;
        this.sessionId = sessionId;
        this.peerUserId = fromUserId;
        this.peerName = fromName;
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_accept',
            sessionId,
            cloakColor: self.cloakColor,
        });
        this.beginMatch();
    }

    public declineInvite(fromUserId: string, sessionId: string): void {
        this.callbacks.sendPeerMsg(fromUserId, { kind: 'invite_decline', sessionId });
        if (this.sessionId === sessionId) this.resetToLobby(null);
    }

    public leaveMatch(notifyPeer = true): void {
        this.clearBotTimer();
        if (notifyPeer && !this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'leave',
                sessionId: this.sessionId,
            });
        }
        this.resetToLobby(null);
    }

    public requestRematch(): void {
        if (this.phase !== 'ended') return;
        this.clearBotTimer();
        this.starterPlayer = this.starterPlayer === 1 ? 2 : 1;
        if (!this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'rematch',
                sessionId: this.sessionId,
            });
        }
        this.beginMatch();
    }

    public handlePeerMsg(
        fromUserId: string,
        fromName: string,
        payload: Record<string, unknown>,
    ): void {
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        const msgSession = typeof payload.sessionId === 'string' ? payload.sessionId : null;

        if (kind === 'invite_accept') {
            if (this.phase === 'inviting' && this.peerUserId === fromUserId && msgSession === this.sessionId) {
                if (typeof payload.cloakColor === 'string') {
                    this.p2Color = resolveCloakHex(payload.cloakColor);
                }
                this.peerName = fromName || this.peerName;
                this.beginMatch();
            }
            return;
        }
        if (kind === 'invite_decline') {
            if (this.phase === 'inviting' && this.peerUserId === fromUserId && (!msgSession || msgSession === this.sessionId)) {
                this.resetToLobby(`${fromName || 'Friend'} declined the invite.`);
            }
            return;
        }
        if (kind === 'leave') {
            if (this.peerUserId === fromUserId && (!msgSession || msgSession === this.sessionId)) {
                this.resetToLobby(`${fromName || 'Friend'} left the match.`);
            }
            return;
        }
        if (kind === 'rematch') {
            if (this.peerUserId === fromUserId && msgSession === this.sessionId && this.phase === 'ended') {
                this.starterPlayer = this.starterPlayer === 1 ? 2 : 1;
                this.beginMatch();
            }
            return;
        }
        if (kind === 'move') {
            if (
                this.phase !== 'playing' ||
                this.isBotMatch ||
                this.peerUserId !== fromUserId ||
                msgSession !== this.sessionId ||
                this.currentTurn !== this.opponentPlayer
            ) {
                return;
            }
            const fromR = typeof payload.fromR === 'number' ? Math.floor(payload.fromR) : -1;
            const fromC = typeof payload.fromC === 'number' ? Math.floor(payload.fromC) : -1;
            const toR = typeof payload.toR === 'number' ? Math.floor(payload.toR) : -1;
            const toC = typeof payload.toC === 'number' ? Math.floor(payload.toC) : -1;
            const legal = getLegalMoves(this.board, this.opponentPlayer, this.chainPos);
            const match = legal.find(
                (m) => m.fromR === fromR && m.fromC === fromC && m.toR === toR && m.toC === toC,
            );
            if (match) {
                this.executeStep(match, false);
            }
        }
    }

    public dispose(): void {
        this.disposed = true;
        this.active = false;
        this.stopLoop();
        this.clearBotTimer();
        this.canvas.removeEventListener('pointerdown', this.onPointerDown);
        this.canvas.removeEventListener('pointermove', this.onPointerMove);
        this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    }

    // --- State transitions ---

    private resetBoard(): void {
        this.board = createInitialBoard();
        this.selected = null;
        this.chainPos = null;
        this.hoverCell = null;
        this.quietMoves = 0;
        this.moveSeq = 0;
        this.lastMove = null;
        this.hopAnim = null;
        this.ripples = [];
        this.winner = null;
        this.winReason = null;
    }

    private beginMatch(): void {
        this.resetBoard();
        this.phase = 'playing';
        this.noticeText = null;
        this.currentTurn = this.starterPlayer;
        this.emitSnapshot();
        this.maybeScheduleBot();
    }

    private resetToLobby(notice: string | null): void {
        this.clearBotTimer();
        this.resetBoard();
        this.phase = 'lobby';
        this.noticeText = notice;
        this.sessionId = null;
        this.peerUserId = null;
        this.peerName = null;
        this.emitSnapshot();
    }

    private executeStep(step: MoveStep, sendOverNet: boolean): void {
        const movingPiece = this.board[step.fromR][step.fromC];
        if (!movingPiece) return;

        if (sendOverNet && !this.isBotMatch && this.peerUserId && this.sessionId) {
            this.moveSeq++;
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'move',
                sessionId: this.sessionId,
                fromR: step.fromR,
                fromC: step.fromC,
                toR: step.toR,
                toC: step.toC,
                seq: this.moveSeq,
            });
        }

        const capColor = movingPiece.owner === 1 ? this.p2Color : this.p1Color;
        const result = applyStepToBoard(this.board, step);
        this.board = result.board;
        this.lastMove = { fromR: step.fromR, fromC: step.fromC, toR: step.toR, toC: step.toC };

        this.hopAnim = {
            piece: { owner: movingPiece.owner, king: movingPiece.king || result.crownedNow },
            fromR: step.fromR,
            fromC: step.fromC,
            toR: step.toR,
            toC: step.toC,
            isJump: step.isJump,
            crownedNow: result.crownedNow,
            elapsed: 0,
            duration: MOVE_ANIM_SEC,
        };

        this.audio.init();
        if (step.isJump) {
            this.quietMoves = 0;
            this.ripples.push({
                r: step.capR,
                c: step.capC,
                color: capColor,
                elapsed: 0,
                duration: 0.42,
            });
            this.audio.playWaterPlop(1.02, 0.24);
        } else {
            this.quietMoves++;
            this.audio.playGlassKalimbaNote(movingPiece.owner === 1 ? 72 : 69);
        }

        if (result.crownedNow) {
            this.audio.playMilestoneCue();
            this.ripples.push({
                r: step.toR,
                c: step.toC,
                color: TACTILE_PALETTE.accentGold,
                elapsed: 0,
                duration: 0.55,
            });
        }

        if (result.chainPos) {
            this.chainPos = result.chainPos;
            this.selected = movingPiece.owner === this.selfPlayer ? result.chainPos : null;
        } else {
            this.chainPos = null;
            this.selected = null;
            this.currentTurn = this.currentTurn === 1 ? 2 : 1;
        }

        this.checkMatchEnd();
        this.emitSnapshot();
        if (this.phase === 'playing') {
            this.maybeScheduleBot();
        }
    }

    private checkMatchEnd(): void {
        const counts = countPieces(this.board);
        if (counts.p1 === 0) {
            this.finishMatch(2, 'All rival discs captured');
            return;
        }
        if (counts.p2 === 0) {
            this.finishMatch(1, 'All rival discs captured');
            return;
        }

        const nextMoves = getLegalMoves(this.board, this.currentTurn, this.chainPos);
        if (nextMoves.length === 0) {
            const victor: PlayerSlot = this.currentTurn === 1 ? 2 : 1;
            this.finishMatch(victor, 'No legal moves left');
            return;
        }

        if (this.quietMoves >= MAX_QUIET_MOVES) {
            const s1 = counts.p1 + counts.p1K * 0.5;
            const s2 = counts.p2 + counts.p2K * 0.5;
            if (s1 > s2) this.finishMatch(1, 'Stalemate — more sea-glass left');
            else if (s2 > s1) this.finishMatch(2, 'Stalemate — more sea-glass left');
            else this.finishMatch('draw', 'Even tide after 40 quiet moves');
        }
    }

    private finishMatch(winner: PlayerSlot | 'draw', reason: string): void {
        this.clearBotTimer();
        this.phase = 'ended';
        this.winner = winner;
        this.winReason = reason;
        const counts = countPieces(this.board);
        const selfLeft = this.selfPlayer === 1 ? counts.p1 : counts.p2;
        const selfKings = this.selfPlayer === 1 ? counts.p1K : counts.p2K;
        const won = winner === this.selfPlayer;
        const score = won
            ? 100 + selfLeft * 25 + selfKings * 15
            : winner === 'draw'
              ? 60 + selfLeft * 10
              : Math.max(15, selfLeft * 12);
        this.callbacks.onMatchFinish(score, won || winner === 'draw');
    }

    // --- Bot AI ---

    private clearBotTimer(): void {
        if (this.botTimer !== null) {
            window.clearTimeout(this.botTimer);
            this.botTimer = null;
        }
    }

    private maybeScheduleBot(): void {
        this.clearBotTimer();
        if (!this.active || this.disposed || !this.isBotMatch || this.phase !== 'playing') return;
        if (this.currentTurn !== this.opponentPlayer) return;

        const delay = this.chainPos ? 380 : 480;
        this.botTimer = window.setTimeout(() => {
            this.botTimer = null;
            if (
                !this.active ||
                this.disposed ||
                this.phase !== 'playing' ||
                this.currentTurn !== this.opponentPlayer
            ) {
                return;
            }
            const step = this.chooseBotStep();
            if (step) {
                this.executeStep(step, false);
            }
        }, delay);
    }

    private chooseBotStep(): MoveStep | null {
        const legal = getLegalMoves(this.board, this.opponentPlayer, this.chainPos);
        if (legal.length === 0) return null;
        if (legal.length === 1) return legal[0];

        if (this.botDifficulty === 'easy') {
            return legal[Math.floor(Math.random() * legal.length)];
        }

        if (this.botDifficulty === 'medium') {
            let bestScore = -Infinity;
            let bestMoves: MoveStep[] = [];
            for (const step of legal) {
                const res = applyStepToBoard(this.board, step);
                let sc = evaluateBoard(res.board, this.opponentPlayer);
                if (step.isJump) sc += 45;
                if (res.crownedNow) sc += 55;
                // Check immediate recapture risk
                if (!res.chainPos) {
                    const oppJumps = getLegalMoves(res.board, this.selfPlayer, null).filter((m) => m.isJump);
                    if (oppJumps.length > 0) sc -= 80;
                } else {
                    sc += 40;
                }
                sc += (Math.random() - 0.5) * 14;
                if (sc > bestScore) {
                    bestScore = sc;
                    bestMoves = [step];
                } else if (Math.abs(sc - bestScore) < 1) {
                    bestMoves.push(step);
                }
            }
            return bestMoves[Math.floor(Math.random() * bestMoves.length)];
        }

        // Hard: 4-ply alpha-beta minimax over full turn sequences
        const turns = expandTurnSequences(this.board, this.opponentPlayer, this.chainPos);
        if (turns.length === 0) return legal[0];
        let bestVal = -Infinity;
        let bestStep = turns[0].steps[0];
        const alpha = -Infinity;
        const beta = Infinity;
        for (const t of turns) {
            const val = this.minimax(t.board, 3, this.selfPlayer, alpha, beta);
            const jitter = (Math.random() - 0.5) * 2;
            if (val + jitter > bestVal) {
                bestVal = val + jitter;
                bestStep = t.steps[0];
            }
        }
        return bestStep;
    }

    private minimax(
        board: BoardCell[][],
        depth: number,
        player: PlayerSlot,
        alpha: number,
        beta: number,
    ): number {
        const counts = countPieces(board);
        if (counts.p1 === 0) return this.opponentPlayer === 2 ? 10000 + depth : -10000 - depth;
        if (counts.p2 === 0) return this.opponentPlayer === 1 ? 10000 + depth : -10000 - depth;

        if (depth <= 0) {
            return evaluateBoard(board, this.opponentPlayer);
        }

        const turns = expandTurnSequences(board, player, null);
        if (turns.length === 0) {
            return player === this.opponentPlayer ? -10000 - depth : 10000 + depth;
        }

        const maximizing = player === this.opponentPlayer;
        const nextPlayer: PlayerSlot = player === 1 ? 2 : 1;

        if (maximizing) {
            let best = -Infinity;
            for (const t of turns) {
                const v = this.minimax(t.board, depth - 1, nextPlayer, alpha, beta);
                if (v > best) best = v;
                if (best > alpha) alpha = best;
                if (beta <= alpha) break;
            }
            return best;
        }

        let best = Infinity;
        for (const t of turns) {
            const v = this.minimax(t.board, depth - 1, nextPlayer, alpha, beta);
            if (v < best) best = v;
            if (best < beta) beta = best;
            if (beta <= alpha) break;
        }
        return best;
    }

    // --- Coordinate & perspective helpers ---

    private getBoardMetrics(): BoardMetrics {
        const padX = this.width < 460 ? 14 : 24;
        const top = TOP_HUD_HEADROOM + 10;
        const bottomPad = 18;
        const availW = this.width - padX * 2;
        const availH = this.height - top - bottomPad;
        const boardSize = Math.max(200, Math.min(availW, availH, 460));
        return {
            boardX: (this.width - boardSize) * 0.5,
            boardY: top + (availH - boardSize) * 0.5,
            boardSize,
            cellSize: boardSize / SIZE,
        };
    }

    private isFlipped(): boolean {
        return this.selfPlayer === 2;
    }

    private boardToScreenCell(r: number, c: number): Coord {
        return this.isFlipped() ? { r: SIZE - 1 - r, c: SIZE - 1 - c } : { r, c };
    }

    private pointerToBoardCell(e: PointerEvent): Coord | null {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (this.width / Math.max(1, rect.width));
        const y = (e.clientY - rect.top) * (this.height / Math.max(1, rect.height));
        const m = this.getBoardMetrics();
        if (x < m.boardX || x >= m.boardX + m.boardSize || y < m.boardY || y >= m.boardY + m.boardSize) {
            return null;
        }
        const sr = Math.floor((y - m.boardY) / m.cellSize);
        const sc = Math.floor((x - m.boardX) / m.cellSize);
        if (!inBounds(sr, sc)) return null;
        return this.isFlipped() ? { r: SIZE - 1 - sr, c: SIZE - 1 - sc } : { r: sr, c: sc };
    }

    private handlePointerMove(e: PointerEvent): void {
        if (!this.active || this.disposed || this.phase !== 'playing') return;
        this.hoverCell = this.pointerToBoardCell(e);
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.disposed || this.phase !== 'playing') return;
        if (this.currentTurn !== this.selfPlayer) return;

        const cell = this.pointerToBoardCell(e);
        if (!cell) {
            if (!this.chainPos) this.selected = null;
            return;
        }

        const legal = getLegalMoves(this.board, this.selfPlayer, this.chainPos);
        if (legal.length === 0) return;

        // If a piece is selected, check if tapping a valid destination square
        if (this.selected) {
            const target = legal.find(
                (m) =>
                    m.fromR === this.selected!.r &&
                    m.fromC === this.selected!.c &&
                    m.toR === cell.r &&
                    m.toC === cell.c,
            );
            if (target) {
                this.executeStep(target, true);
                return;
            }
        }

        // Otherwise select an eligible piece of ours
        if (this.chainPos) {
            this.selected = this.chainPos;
            return;
        }
        const piece = this.board[cell.r][cell.c];
        if (piece && piece.owner === this.selfPlayer) {
            const hasLegal = legal.some((m) => m.fromR === cell.r && m.fromC === cell.c);
            if (hasLegal) {
                this.selected = cell;
                this.audio.init();
                this.audio.playGlassKalimbaNote(74);
            } else {
                // Gentle feedback if another piece has a mandatory jump
                this.audio.init();
                this.audio.playWaterPlop(1.35, 0.08);
            }
        } else {
            this.selected = null;
        }
    }

    // --- Snapshot ---

    private emitSnapshot(): void {
        const counts = countPieces(this.board);
        const selfCount = this.selfPlayer === 1 ? counts.p1 : counts.p2;
        const peerCount = this.selfPlayer === 1 ? counts.p2 : counts.p1;
        const scoreText = `${selfCount} – ${peerCount}`;

        let statusText = 'Drift Checkers';
        let bannerTitle: string | null = null;
        let bannerSub: string | null = null;

        if (this.phase === 'lobby') {
            statusText = 'Ready';
            bannerSub = this.noticeText;
        } else if (this.phase === 'inviting') {
            statusText = `Inviting ${this.peerName ?? 'friend'}…`;
        } else if (this.phase === 'playing') {
            if (this.currentTurn === this.selfPlayer) {
                const legal = getLegalMoves(this.board, this.selfPlayer, this.chainPos);
                const mustJump = legal.some((m) => m.isJump);
                statusText = this.chainPos
                    ? 'Chain jump!'
                    : mustJump
                      ? 'Your turn · Jump!'
                      : 'Your turn';
            } else {
                statusText = `${this.peerName ?? 'Rival'}'s turn`;
            }
        } else if (this.phase === 'ended') {
            statusText = 'Match Over';
            if (this.winner === 'draw') bannerTitle = 'Draw!';
            else if (this.winner === this.selfPlayer) bannerTitle = 'You Won!';
            else bannerTitle = `${this.peerName ?? 'Rival'} Won`;
            bannerSub = this.winReason;
        }

        const snap: MultiplayerHudSnapshot = {
            phase: this.phase,
            statusText,
            scoreText,
            peerName: this.peerName,
            bannerTitle,
            bannerSub,
            canRematch: this.phase === 'ended',
            isBotMatch: this.isBotMatch,
        };
        this.callbacks.onSnapshot(snap);
    }

    // --- Loop & Render ---

    private startLoop(): void {
        if (this.rafId !== null) return;
        this.lastFrameTime = performance.now();
        const tick = (now: number) => {
            if (this.disposed || !this.active) {
                this.rafId = null;
                return;
            }
            const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
            this.lastFrameTime = now;
            this.update(dt);
            this.render();
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }

    private stopLoop(): void {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    private update(dt: number): void {
        this.elapsedSec += dt;
        if (this.hopAnim) {
            this.hopAnim.elapsed += dt;
            if (this.hopAnim.elapsed >= this.hopAnim.duration) {
                this.hopAnim = null;
            }
        }
        for (let i = this.ripples.length - 1; i >= 0; i--) {
            this.ripples[i].elapsed += dt;
            if (this.ripples[i].elapsed >= this.ripples[i].duration) {
                this.ripples.splice(i, 1);
            }
        }
    }

    private render(): void {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        ctx.save();
        ctx.scale(this.dpr, this.dpr);

        // Warm sunlit coastal sand backdrop
        drawMinimalBackdrop(ctx, w, h, 'sand');

        const m = this.getBoardMetrics();
        const framePad = 10;

        // Sculpted tactile stone-linen board frame
        drawTactileTray(
            ctx,
            m.boardX - framePad,
            m.boardY - framePad,
            m.boardSize + framePad * 2,
            m.boardSize + framePad * 2,
            14,
            {
                fill: '#EFE9DC',
                lipColor: '#D6CCBA',
                borderColor: 'rgba(42, 54, 62, 0.08)',
                lipDepth: 3.5,
                shadowOffsetY: 7,
            },
        );

        // Clip inner 8×8 board
        ctx.save();
        studioRoundRect(ctx, m.boardX, m.boardY, m.boardSize, m.boardSize, 8);
        ctx.clip();

        // Compute legal moves for highlighting during self turn
        const selfTurn = this.phase === 'playing' && this.currentTurn === this.selfPlayer;
        const legal = selfTurn ? getLegalMoves(this.board, this.selfPlayer, this.chainPos) : [];
        const hasJump = legal.some((mv) => mv.isJump);
        const selectedMoves =
            selfTurn && this.selected
                ? legal.filter((mv) => mv.fromR === this.selected!.r && mv.fromC === this.selected!.c)
                : [];

        // Alternating warm ivory & soft coastal slate-sage squares
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const sc = this.boardToScreenCell(r, c);
                const x = m.boardX + sc.c * m.cellSize;
                const y = m.boardY + sc.r * m.cellSize;
                const playable = (r + c) % 2 === 1;

                ctx.fillStyle = playable ? '#B5D2CE' : '#FAF7F0';
                ctx.fillRect(x, y, m.cellSize + 0.5, m.cellSize + 0.5);

                // Subtle warm sand-gold last-move tint
                if (
                    this.lastMove &&
                    ((this.lastMove.fromR === r && this.lastMove.fromC === c) ||
                        (this.lastMove.toR === r && this.lastMove.toC === c))
                ) {
                    ctx.fillStyle = 'rgba(232, 179, 57, 0.22)';
                    ctx.fillRect(x, y, m.cellSize, m.cellSize);
                }

                // Soft sunlit hover sheen on playable squares
                if (
                    selfTurn &&
                    playable &&
                    this.hoverCell &&
                    this.hoverCell.r === r &&
                    this.hoverCell.c === c
                ) {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
                    ctx.fillRect(x, y, m.cellSize, m.cellSize);
                }
            }
        }

        // Calm crisp destination hints for selected piece
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsedSec * 4.2);
        for (const mv of selectedMoves) {
            const sc = this.boardToScreenCell(mv.toR, mv.toC);
            const cx = m.boardX + (sc.c + 0.5) * m.cellSize;
            const cy = m.boardY + (sc.r + 0.5) * m.cellSize;
            if (mv.isJump) {
                ctx.fillStyle = `rgba(232, 179, 57, ${0.18 + 0.08 * pulse})`;
                ctx.beginPath();
                ctx.arc(cx, cy, m.cellSize * 0.31, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = `rgba(201, 149, 32, ${0.72 + 0.2 * pulse})`;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(cx, cy, m.cellSize * 0.31, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = '#C99520';
                ctx.beginPath();
                ctx.arc(cx, cy, m.cellSize * 0.1, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.strokeStyle = `rgba(42, 54, 62, ${0.2 + 0.08 * pulse})`;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(cx, cy, m.cellSize * 0.22, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = `rgba(42, 54, 62, ${0.32 + 0.1 * pulse})`;
                ctx.beginPath();
                ctx.arc(cx, cy, m.cellSize * 0.1, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Capture / crown ripples
        for (const rip of this.ripples) {
            const t = Math.min(1, rip.elapsed / rip.duration);
            const sc = this.boardToScreenCell(rip.r, rip.c);
            const cx = m.boardX + (sc.c + 0.5) * m.cellSize;
            const cy = m.boardY + (sc.r + 0.5) * m.cellSize;
            ctx.globalAlpha = (1 - t) * 0.72;
            ctx.strokeStyle = rip.color;
            ctx.lineWidth = 2 * (1 - t) + 0.8;
            ctx.beginPath();
            ctx.arc(cx, cy, m.cellSize * (0.2 + t * 0.52), 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Pieces
        for (let r = 0; r < SIZE; r++) {
            for (let c = 0; c < SIZE; c++) {
                const p = this.board[r][c];
                if (!p) continue;
                // Skip destination piece while its hop animation is playing
                if (this.hopAnim && this.hopAnim.toR === r && this.hopAnim.toC === c) continue;

                const sc = this.boardToScreenCell(r, c);
                const cx = m.boardX + (sc.c + 0.5) * m.cellSize;
                const cy = m.boardY + (sc.r + 0.5) * m.cellSize;
                const isSelected = Boolean(this.selected && this.selected.r === r && this.selected.c === c);
                const isMandatory =
                    selfTurn &&
                    hasJump &&
                    legal.some((mv) => mv.fromR === r && mv.fromC === c);

                this.drawDisc(ctx, cx, cy, m.cellSize * 0.37, p, isSelected, isMandatory, pulse, 0);
            }
        }

        // Active hop animation
        if (this.hopAnim) {
            const t = Math.min(1, this.hopAnim.elapsed / this.hopAnim.duration);
            const ease = 1 - (1 - t) * (1 - t);
            const sFrom = this.boardToScreenCell(this.hopAnim.fromR, this.hopAnim.fromC);
            const sTo = this.boardToScreenCell(this.hopAnim.toR, this.hopAnim.toC);
            const fx = m.boardX + (sFrom.c + 0.5) * m.cellSize;
            const fy = m.boardY + (sFrom.r + 0.5) * m.cellSize;
            const tx = m.boardX + (sTo.c + 0.5) * m.cellSize;
            const ty = m.boardY + (sTo.r + 0.5) * m.cellSize;
            const arcLift = this.hopAnim.isJump
                ? Math.sin(t * Math.PI) * m.cellSize * 0.42
                : Math.sin(t * Math.PI) * m.cellSize * 0.14;
            this.drawDisc(
                ctx,
                fx + (tx - fx) * ease,
                fy + (ty - fy) * ease - arcLift,
                m.cellSize * (0.37 + (arcLift / m.cellSize) * 0.08),
                this.hopAnim.piece,
                false,
                false,
                0,
                arcLift,
            );
        }

        ctx.restore();

        // Crisp hairline inner recessed border around the 8×8 grid
        ctx.strokeStyle = 'rgba(42, 54, 62, 0.10)';
        ctx.lineWidth = 1;
        studioRoundRect(ctx, m.boardX + 0.5, m.boardY + 0.5, m.boardSize - 1, m.boardSize - 1, 8);
        ctx.stroke();

        ctx.restore();
    }

    private drawDisc(
        ctx: CanvasRenderingContext2D,
        cx: number,
        cy: number,
        radius: number,
        piece: Piece,
        isSelected: boolean,
        isMandatory: boolean,
        pulse: number,
        lift = 0,
    ): void {
        const baseHex = piece.owner === 1 ? this.p1Color : this.p2Color;
        const lipDepth = 2.5;
        const topY = cy - 1.2;

        // Mandatory jump calm gold indicator ring
        if (isMandatory && !isSelected) {
            ctx.strokeStyle = `rgba(218, 165, 38, ${0.52 + 0.34 * pulse})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(cx, topY + lipDepth * 0.4, radius + 3.8, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Clean subtle selection ring (white + whisper hairline for contrast on ivory)
        if (isSelected) {
            ctx.strokeStyle = 'rgba(42, 54, 62, 0.22)';
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.arc(cx, topY + lipDepth * 0.4, radius + 3.8, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(cx, topY + lipDepth * 0.4, radius + 3.8, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Soft offset ambient contact shadow on the board surface
        const liftFactor = Math.max(0.45, 1 - lift * 0.012);
        ctx.fillStyle = `rgba(42, 54, 62, ${0.14 * liftFactor})`;
        ctx.beginPath();
        ctx.ellipse(
            cx + 0.6,
            topY + lipDepth + 2.8 + lift * 0.92,
            radius * (0.98 - Math.min(0.14, lift * 0.003)),
            radius * (0.92 - Math.min(0.14, lift * 0.003)),
            0,
            0,
            Math.PI * 2,
        );
        ctx.fill();

        // Physical 2.5px darker bottom depth lip
        ctx.fillStyle = mixHex(baseHex, [42, 54, 62], 0.32);
        ctx.beginPath();
        ctx.arc(cx, topY + lipDepth, radius, 0, Math.PI * 2);
        ctx.fill();

        // Sculpted matte disc face
        const faceGrad = ctx.createLinearGradient(cx, topY - radius, cx, topY + radius);
        faceGrad.addColorStop(0, mixHex(baseHex, [255, 255, 255], 0.16));
        faceGrad.addColorStop(0.55, baseHex);
        faceGrad.addColorStop(1, mixHex(baseHex, [42, 54, 62], 0.08));
        ctx.fillStyle = faceGrad;
        ctx.beginPath();
        ctx.arc(cx, topY, radius, 0, Math.PI * 2);
        ctx.fill();

        // Subtle outer hairline border for crispness on light squares
        ctx.strokeStyle = 'rgba(42, 54, 62, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, topY, radius - 0.5, 0, Math.PI * 2);
        ctx.stroke();

        // Whisper top-edge studio highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, topY, radius - 1.4, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        // Clean subtle concentric inner groove ring
        ctx.strokeStyle = mixHex(baseHex, [42, 54, 62], 0.22);
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, topY - 0.3, radius * 0.68, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, topY + 0.7, radius * 0.68, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();

        // Minimal geometric gold crown inlay for kings
        if (piece.king) {
            const cw = radius * 0.68;
            const ch = radius * 0.44;
            const crownTop = topY - ch * 0.52;
            const crownBot = topY + ch * 0.38;
            const barH = Math.max(2, ch * 0.2);

            const crownGrad = ctx.createLinearGradient(cx, crownTop, cx, crownBot + barH);
            crownGrad.addColorStop(0, '#F6D365');
            crownGrad.addColorStop(1, '#D8A227');

            ctx.fillStyle = crownGrad;
            ctx.strokeStyle = 'rgba(86, 58, 12, 0.42)';
            ctx.lineWidth = 1;
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(cx - cw * 0.5, crownBot);
            ctx.lineTo(cx - cw * 0.5, crownTop + ch * 0.22);
            ctx.lineTo(cx - cw * 0.18, crownTop + ch * 0.58);
            ctx.lineTo(cx, crownTop);
            ctx.lineTo(cx + cw * 0.18, crownTop + ch * 0.58);
            ctx.lineTo(cx + cw * 0.5, crownTop + ch * 0.22);
            ctx.lineTo(cx + cw * 0.5, crownBot);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Clean flat geometric crown base bar
            studioRoundRect(ctx, cx - cw * 0.52, crownBot + 1.2, cw * 1.04, barH, barH * 0.45);
            ctx.fill();
            ctx.stroke();
        }
    }
}
