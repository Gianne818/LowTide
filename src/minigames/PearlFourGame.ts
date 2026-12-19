import type { AudioEngine } from '../environment/AudioEngine';
import { CLOAK_IDS, CLOAK_PALETTES, isCloakId } from '../assets/palettes/cosmetics';
import {
    TACTILE_PALETTE,
    drawMinimalBackdrop,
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

const COLS = 7;
const ROWS = 6;
const TOP_HUD_HEADROOM = 56;
const BOT_THINK_DELAY_MS = 480;
const FALLBACK_P1_HEX = '#7cf7e4';
const FALLBACK_P2_HEX = '#f5c84c';

type CellState = 0 | 1 | 2;
type PlayerSlot = 1 | 2;

interface GridCoord {
    readonly row: number;
    readonly col: number;
}

interface FallingPearl {
    readonly col: number;
    readonly targetRow: number;
    readonly player: PlayerSlot;
    y: number; // in board row-units (-0.85 above row 0 down to targetRow)
    vy: number; // row-units per second
    bounces: number;
    landed: boolean;
}

interface BoardMetrics {
    readonly cellSize: number;
    readonly boardX: number;
    readonly boardY: number;
    readonly boardW: number;
    readonly boardH: number;
    readonly previewY: number;
}

function resolveCloakHex(raw?: string | null): string {
    if (raw && isCloakId(raw)) {
        return CLOAK_PALETTES[raw].swatchHex;
    }
    if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
        return raw.trim().toLowerCase();
    }
    return CLOAK_PALETTES.terracotta.swatchHex;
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

function parseHexRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    if (Number.isNaN(n)) return [124, 247, 228];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colorDistanceSq(hexA: string, hexB: string): number {
    const [r1, g1, b1] = parseHexRgb(hexA);
    const [r2, g2, b2] = parseHexRgb(hexB);
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return dr * dr + dg * dg + db * db;
}

function mixHex(hex: string, target: [number, number, number], amount: number): string {
    const [r, g, b] = parseHexRgb(hex);
    const t = Math.max(0, Math.min(1, amount));
    const mr = Math.round(r + (target[0] - r) * t);
    const mg = Math.round(g + (target[1] - g) * t);
    const mb = Math.round(b + (target[2] - b) * t);
    return `rgb(${mr}, ${mg}, ${mb})`;
}

function hexWithAlpha(hex: string, alpha: number): string {
    const [r, g, b] = parseHexRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function createEmptyBoard(): CellState[][] {
    const grid: CellState[][] = [];
    for (let r = 0; r < ROWS; r++) {
        grid.push(new Array<CellState>(COLS).fill(0));
    }
    return grid;
}

function generateSessionId(): string {
    return `pf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export class PearlFourGame implements MultiplayerCanvasGame {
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

    private p1ColorHex: string = FALLBACK_P1_HEX;
    private p2ColorHex: string = FALLBACK_P2_HEX;
    private rawSelfCloak: string = CLOAK_PALETTES.terracotta.swatchHex;
    private rawPeerCloak: string = CLOAK_PALETTES.saltFrost.swatchHex;

    private board: CellState[][] = createEmptyBoard();
    private moveCount = 0;
    private winner: PlayerSlot | 'draw' | null = null;
    private winningCells: GridCoord[] = [];
    private matchFinishReported = false;
    private lastDroppedCell: GridCoord | null = null;

    private selfWins = 0;
    private peerWins = 0;
    private noticeText: string | null = null;

    private hoverCol: number = Math.floor(COLS / 2);
    private pointerInside = false;
    private fallingPearl: FallingPearl | null = null;
    private botTimerId: number | null = null;

    private readonly onPointerMoveBound: (e: PointerEvent) => void;
    private readonly onPointerDownBound: (e: PointerEvent) => void;
    private readonly onPointerLeaveBound: () => void;
    private readonly onKeyDownBound: (e: KeyboardEvent) => void;

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: MultiplayerGameCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('PearlFourGame: failed to acquire 2D canvas context');
        }
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.onPointerMoveBound = (e: PointerEvent) => this.handlePointerMove(e);
        this.onPointerDownBound = (e: PointerEvent) => this.handlePointerDown(e);
        this.onPointerLeaveBound = () => {
            this.pointerInside = false;
        };
        this.onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);

        this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        this.canvas.addEventListener('pointerleave', this.onPointerLeaveBound);
        window.addEventListener('keydown', this.onKeyDownBound);

        this.syncCloakColors();
        this.resize();
        this.emitSnapshot();
    }

    public setActive(next: boolean): void {
        if (this.disposed) return;
        if (this.active === next) return;
        this.active = next;
        if (next) {
            this.resize();
            this.lastFrameTime = performance.now();
            this.loop(this.lastFrameTime);
            this.emitSnapshot();
        } else if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    public resize(): void {
        if (this.disposed) return;
        const rect = this.canvas.getBoundingClientRect();
        const cssW = Math.max(1, Math.floor(rect.width || this.canvas.clientWidth || 640));
        const cssH = Math.max(1, Math.floor(rect.height || this.canvas.clientHeight || 480));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        this.width = cssW;
        this.height = cssH;
        this.dpr = dpr;

        const targetW = Math.floor(cssW * dpr);
        const targetH = Math.floor(cssH * dpr);
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }
        this.render();
    }

    public startBotMatch(difficulty?: BotDifficulty): void {
        if (difficulty) this.botDifficulty = difficulty;
        this.clearBotTimer();
        const self = this.callbacks.getSelfUser();
        this.rawSelfCloak = resolveCloakHex(self.cloakColor);
        this.rawPeerCloak = pickBotCloakHex(this.rawSelfCloak);

        this.isBotMatch = true;
        this.selfPlayer = 1;
        this.opponentPlayer = 2;
        this.starterPlayer = 1;
        this.sessionId = generateSessionId();
        this.peerUserId = null;
        this.peerName =
            this.botDifficulty === 'easy'
                ? 'Chill Bot'
                : this.botDifficulty === 'hard'
                  ? 'Clever Bot'
                  : 'Tide Bot';
        this.selfWins = 0;
        this.peerWins = 0;
        this.noticeText = null;

        this.syncCloakColors();
        this.beginRound(this.starterPlayer);
    }

    public invitePeer(peer: MultiplayerPeer): void {
        this.clearBotTimer();
        const self = this.callbacks.getSelfUser();
        this.rawSelfCloak = resolveCloakHex(self.cloakColor);
        this.rawPeerCloak = resolveCloakHex(peer.cloakColor);

        this.isBotMatch = false;
        this.selfPlayer = 1;
        this.opponentPlayer = 2;
        this.starterPlayer = 1;
        this.sessionId = generateSessionId();
        this.peerUserId = peer.userId;
        this.peerName = peer.displayName;
        this.selfWins = 0;
        this.peerWins = 0;
        this.noticeText = null;
        this.phase = 'inviting';
        this.resetBoardState();
        this.syncCloakColors();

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
        this.rawSelfCloak = resolveCloakHex(self.cloakColor);
        this.rawPeerCloak = resolveCloakHex(peerCloakColor);

        this.isBotMatch = false;
        this.selfPlayer = 2;
        this.opponentPlayer = 1;
        this.starterPlayer = 1; // Host moves first
        this.sessionId = sessionId;
        this.peerUserId = fromUserId;
        this.peerName = fromName;
        this.selfWins = 0;
        this.peerWins = 0;
        this.noticeText = null;

        this.syncCloakColors();
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_accept',
            sessionId,
            cloakColor: self.cloakColor,
        });
        this.beginRound(this.starterPlayer);
    }

    public declineInvite(fromUserId: string, sessionId: string): void {
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_decline',
            sessionId,
        });
        if (this.sessionId === sessionId) {
            this.resetToLobby(null);
        }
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
        this.beginRound(this.starterPlayer);
    }

    public handlePeerMsg(
        fromUserId: string,
        fromName: string,
        payload: Record<string, unknown>,
    ): void {
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        const msgSession = typeof payload.sessionId === 'string' ? payload.sessionId : null;

        if (kind === 'invite_accept') {
            if (
                this.phase === 'inviting' &&
                this.peerUserId === fromUserId &&
                msgSession === this.sessionId
            ) {
                if (typeof payload.cloakColor === 'string') {
                    this.rawPeerCloak = resolveCloakHex(payload.cloakColor);
                }
                this.peerName = fromName || this.peerName;
                this.syncCloakColors();
                this.beginRound(this.starterPlayer);
            }
            return;
        }

        if (kind === 'invite_decline') {
            if (
                this.phase === 'inviting' &&
                this.peerUserId === fromUserId &&
                (!msgSession || msgSession === this.sessionId)
            ) {
                this.resetToLobby(`${fromName || 'Friend'} declined the invite.`);
            }
            return;
        }

        if (kind === 'leave') {
            if (
                this.peerUserId === fromUserId &&
                (!msgSession || msgSession === this.sessionId)
            ) {
                this.resetToLobby(`${fromName || 'Friend'} left the match.`);
            }
            return;
        }

        if (kind === 'rematch') {
            if (
                this.peerUserId === fromUserId &&
                msgSession === this.sessionId &&
                this.phase === 'ended'
            ) {
                this.starterPlayer = this.starterPlayer === 1 ? 2 : 1;
                this.beginRound(this.starterPlayer);
            }
            return;
        }

        if (kind === 'drop') {
            if (
                this.phase !== 'playing' ||
                this.isBotMatch ||
                this.peerUserId !== fromUserId ||
                msgSession !== this.sessionId
            ) {
                return;
            }
            const col = typeof payload.col === 'number' ? Math.floor(payload.col) : -1;
            if (col < 0 || col >= COLS) return;
            if (this.currentTurn !== this.opponentPlayer) return;
            this.executeDrop(col, this.opponentPlayer);
        }
    }

    public dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.active = false;
        this.clearBotTimer();
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
        this.canvas.removeEventListener('pointerleave', this.onPointerLeaveBound);
        window.removeEventListener('keydown', this.onKeyDownBound);
    }

    // -------------------------------------------------------------------------
    // Match & Turn Logic
    // -------------------------------------------------------------------------

    private syncCloakColors(): void {
        const self = this.callbacks.getSelfUser();
        this.rawSelfCloak = resolveCloakHex(self.cloakColor);

        const p1Raw = this.selfPlayer === 1 ? this.rawSelfCloak : this.rawPeerCloak;
        const p2Raw = this.selfPlayer === 2 ? this.rawSelfCloak : this.rawPeerCloak;

        if (p1Raw.toLowerCase() === p2Raw.toLowerCase()) {
            this.p1ColorHex = FALLBACK_P1_HEX;
            this.p2ColorHex = FALLBACK_P2_HEX;
        } else {
            this.p1ColorHex = p1Raw;
            this.p2ColorHex = p2Raw;
        }
    }

    private getPlayerHex(player: PlayerSlot): string {
        return player === 1 ? this.p1ColorHex : this.p2ColorHex;
    }

    private resetBoardState(): void {
        this.board = createEmptyBoard();
        this.moveCount = 0;
        this.winner = null;
        this.winningCells = [];
        this.matchFinishReported = false;
        this.fallingPearl = null;
        this.lastDroppedCell = null;
    }

    private beginRound(firstPlayer: PlayerSlot): void {
        this.clearBotTimer();
        this.resetBoardState();
        this.phase = 'playing';
        this.currentTurn = firstPlayer;
        this.noticeText = null;
        this.emitSnapshot();

        if (this.isBotMatch && this.currentTurn === this.opponentPlayer) {
            this.scheduleBotMove();
        }
    }

    private resetToLobby(notice: string | null): void {
        this.clearBotTimer();
        this.phase = 'lobby';
        this.isBotMatch = false;
        this.sessionId = null;
        this.peerUserId = null;
        this.peerName = null;
        this.selfWins = 0;
        this.peerWins = 0;
        this.noticeText = notice;
        this.resetBoardState();
        this.syncCloakColors();
        this.emitSnapshot();
    }

    private findDropRow(col: number): number {
        if (col < 0 || col >= COLS) return -1;
        for (let r = ROWS - 1; r >= 0; r--) {
            if (this.board[r][col] === 0) return r;
        }
        return -1;
    }

    private attemptLocalDrop(col: number): void {
        if (this.phase !== 'playing') return;
        if (this.currentTurn !== this.selfPlayer) return;
        if (this.findDropRow(col) < 0) return;

        if (!this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'drop',
                sessionId: this.sessionId,
                col,
            });
        }
        this.executeDrop(col, this.selfPlayer);
    }

    private executeDrop(col: number, player: PlayerSlot): void {
        const targetRow = this.findDropRow(col);
        if (targetRow < 0) return;

        // Finish any previous drop animation cleanly so board visuals stay in sync
        if (this.fallingPearl && !this.fallingPearl.landed) {
            this.fallingPearl.y = this.fallingPearl.targetRow;
            this.fallingPearl.landed = true;
            this.fallingPearl = null;
        }

        this.board[targetRow][col] = player;
        this.moveCount += 1;
        this.lastDroppedCell = { row: targetRow, col };

        this.fallingPearl = {
            col,
            targetRow,
            player,
            y: -0.9,
            vy: 2.2,
            bounces: 0,
            landed: false,
        };

        this.audio.playWaterPlop(0.92 + col * 0.035, 0.14);

        const winLine = this.findWinningLine(targetRow, col, player);
        if (winLine.length >= 4) {
            this.winner = player;
            this.winningCells = winLine;
            this.phase = 'ended';
            if (player === this.selfPlayer) {
                this.selfWins += 1;
            } else {
                this.peerWins += 1;
            }
            this.audio.playMilestoneCue();
            this.reportMatchFinish();
            this.emitSnapshot();
            return;
        }

        if (this.moveCount >= COLS * ROWS) {
            this.winner = 'draw';
            this.winningCells = [];
            this.phase = 'ended';
            this.reportMatchFinish();
            this.emitSnapshot();
            return;
        }

        this.currentTurn = player === 1 ? 2 : 1;
        this.emitSnapshot();

        if (this.isBotMatch && this.currentTurn === this.opponentPlayer) {
            this.scheduleBotMove();
        }
    }

    private reportMatchFinish(): void {
        if (this.matchFinishReported) return;
        this.matchFinishReported = true;
        const won = this.winner === this.selfPlayer;
        const isDraw = this.winner === 'draw';
        const score = won ? 350 : isDraw ? 100 : 50;
        this.callbacks.onMatchFinish(score, won);
    }

    private findWinningLine(row: number, col: number, player: PlayerSlot): GridCoord[] {
        const directions: ReadonlyArray<readonly [number, number]> = [
            [0, 1],  // horizontal
            [1, 0],  // vertical
            [1, 1],  // diagonal down-right
            [1, -1], // diagonal down-left
        ];

        for (const [dr, dc] of directions) {
            const line: GridCoord[] = [{ row, col }];

            let r = row + dr;
            let c = col + dc;
            while (r >= 0 && r < ROWS && c >= 0 && c < COLS && this.board[r][c] === player) {
                line.push({ row: r, col: c });
                r += dr;
                c += dc;
            }

            r = row - dr;
            c = col - dc;
            while (r >= 0 && r < ROWS && c >= 0 && c < COLS && this.board[r][c] === player) {
                line.unshift({ row: r, col: c });
                r -= dr;
                c -= dc;
            }

            if (line.length >= 4) {
                return line;
            }
        }
        return [];
    }

    // -------------------------------------------------------------------------
    // Tactical Coastal Bot
    // -------------------------------------------------------------------------

    private clearBotTimer(): void {
        if (this.botTimerId !== null) {
            window.clearTimeout(this.botTimerId);
            this.botTimerId = null;
        }
    }

    private scheduleBotMove(): void {
        this.clearBotTimer();
        this.botTimerId = window.setTimeout(() => {
            this.botTimerId = null;
            if (
                this.disposed ||
                this.phase !== 'playing' ||
                !this.isBotMatch ||
                this.currentTurn !== this.opponentPlayer
            ) {
                return;
            }
            const col = this.chooseBotColumn();
            if (col >= 0) {
                this.executeDrop(col, this.opponentPlayer);
            }
        }, BOT_THINK_DELAY_MS);
    }

    private chooseBotColumn(): number {
        const bot = this.opponentPlayer;
        const human = this.selfPlayer;
        const centerOrder = [3, 2, 4, 1, 5, 0, 6];
        const validCols = centerOrder.filter((c) => this.findDropRow(c) >= 0);
        if (validCols.length === 0) return -1;

        if (this.botDifficulty !== 'easy' || Math.random() < 0.6) {
            for (const col of validCols) {
                if (this.wouldWin(col, bot)) return col;
            }
        }

        const blockChance =
            this.botDifficulty === 'hard' ? 1 : this.botDifficulty === 'medium' ? 0.72 : 0.35;
        if (Math.random() < blockChance) {
            for (const col of validCols) {
                if (this.wouldWin(col, human)) return col;
            }
        }

        const randomChance =
            this.botDifficulty === 'easy' ? 0.65 : this.botDifficulty === 'medium' ? 0.25 : 0;
        if (randomChance > 0 && Math.random() < randomChance) {
            return validCols[Math.floor(Math.random() * validCols.length)];
        }

        // 3. Score remaining columns with tactical heuristics
        let bestCol = validCols[0];
        let bestScore = -Infinity;

        for (const col of validCols) {
            const row = this.findDropRow(col);
            this.board[row][col] = bot;

            let score = (3 - Math.abs(col - 3)) * 6; // Center preference

            // Penalize heavily if dropping here hands the human an immediate win right above
            if (row > 0 && this.wouldWinAt(row - 1, col, human)) {
                score -= 120;
            }

            // Evaluate 4-cell windows across the board
            score += this.evaluateBoardFor(bot, human);

            // Slight natural jitter among equal-strength moves
            score += Math.random() * 1.5;

            this.board[row][col] = 0;

            if (score > bestScore) {
                bestScore = score;
                bestCol = col;
            }
        }

        return bestCol;
    }

    private wouldWin(col: number, player: PlayerSlot): boolean {
        const row = this.findDropRow(col);
        if (row < 0) return false;
        return this.wouldWinAt(row, col, player);
    }

    private wouldWinAt(row: number, col: number, player: PlayerSlot): boolean {
        const prev = this.board[row][col];
        this.board[row][col] = player;
        const win = this.findWinningLine(row, col, player).length >= 4;
        this.board[row][col] = prev;
        return win;
    }

    private evaluateBoardFor(bot: PlayerSlot, human: PlayerSlot): number {
        let total = 0;

        const scoreWindow = (c0: CellState, c1: CellState, c2: CellState, c3: CellState): number => {
            let botCount = 0;
            let humanCount = 0;
            let emptyCount = 0;
            const cells = [c0, c1, c2, c3];
            for (const cell of cells) {
                if (cell === bot) botCount++;
                else if (cell === human) humanCount++;
                else emptyCount++;
            }
            if (botCount === 4) return 100;
            if (botCount === 3 && emptyCount === 1) return 14;
            if (botCount === 2 && emptyCount === 2) return 4;
            if (humanCount === 3 && emptyCount === 1) return -16;
            if (humanCount === 2 && emptyCount === 2) return -3;
            return 0;
        };

        // Horizontal windows
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c <= COLS - 4; c++) {
                total += scoreWindow(
                    this.board[r][c],
                    this.board[r][c + 1],
                    this.board[r][c + 2],
                    this.board[r][c + 3],
                );
            }
        }
        // Vertical windows
        for (let c = 0; c < COLS; c++) {
            for (let r = 0; r <= ROWS - 4; r++) {
                total += scoreWindow(
                    this.board[r][c],
                    this.board[r + 1][c],
                    this.board[r + 2][c],
                    this.board[r + 3][c],
                );
            }
        }
        // Diagonal down-right
        for (let r = 0; r <= ROWS - 4; r++) {
            for (let c = 0; c <= COLS - 4; c++) {
                total += scoreWindow(
                    this.board[r][c],
                    this.board[r + 1][c + 1],
                    this.board[r + 2][c + 2],
                    this.board[r + 3][c + 3],
                );
            }
        }
        // Diagonal down-left
        for (let r = 0; r <= ROWS - 4; r++) {
            for (let c = 3; c < COLS; c++) {
                total += scoreWindow(
                    this.board[r][c],
                    this.board[r + 1][c - 1],
                    this.board[r + 2][c - 2],
                    this.board[r + 3][c - 3],
                );
            }
        }

        return total;
    }

    // -------------------------------------------------------------------------
    // HUD Snapshot
    // -------------------------------------------------------------------------

    private emitSnapshot(): void {
        const oppLabel = this.peerName || (this.isBotMatch ? 'Tide Bot' : 'Friend');
        let statusText = 'Link 4 pearls in a row to win';
        let bannerTitle: string | null = null;
        let bannerSub: string | null = null;

        if (this.phase === 'lobby') {
            statusText = this.noticeText ?? 'Challenge a friend or Tide Bot';
        } else if (this.phase === 'inviting') {
            statusText = `Inviting ${oppLabel}…`;
        } else if (this.phase === 'playing') {
            statusText =
                this.currentTurn === this.selfPlayer
                    ? 'Your turn — tap a column'
                    : `${oppLabel}'s turn…`;
        } else if (this.phase === 'ended') {
            if (this.winner === this.selfPlayer) {
                statusText = 'Four pearls linked!';
                bannerTitle = 'Pearl Four Victory!';
                bannerSub = `You outplayed ${oppLabel} · +350 pts`;
            } else if (this.winner === 'draw') {
                statusText = 'Board full — Tide Draw';
                bannerTitle = 'Tide Draw';
                bannerSub = 'Every sea-glass slot filled · +100 pts';
            } else {
                statusText = `${oppLabel} linked four`;
                bannerTitle = `${oppLabel} Wins`;
                bannerSub = 'Rematch swaps who drops first · +50 pts';
            }
        }

        const scoreText =
            this.phase === 'lobby'
                ? '7×6 Board'
                : `You ${this.selfWins} · ${this.peerWins} ${oppLabel}`;

        const snap: MultiplayerHudSnapshot = {
            phase: this.phase,
            statusText,
            scoreText,
            peerName: this.peerName,
            bannerTitle,
            bannerSub,
            canRematch: this.phase === 'ended' && (this.isBotMatch || this.peerUserId !== null),
            isBotMatch: this.isBotMatch,
        };
        this.callbacks.onSnapshot(snap);
    }

    // -------------------------------------------------------------------------
    // Input Handling
    // -------------------------------------------------------------------------

    private getBoardMetrics(): BoardMetrics {
        const padX = Math.max(16, this.width * 0.05);
        const padBottom = Math.max(20, this.height * 0.055);
        const availW = Math.max(140, this.width - padX * 2);
        const availH = Math.max(140, this.height - TOP_HUD_HEADROOM - padBottom);

        // Reserve ~1.15 cell heights above board for floating preview pearl + rim
        const cellByW = availW / (COLS + 0.55);
        const cellByH = availH / (ROWS + 1.45);
        const cellSize = Math.max(20, Math.floor(Math.min(cellByW, cellByH)));

        const boardW = cellSize * COLS;
        const boardH = cellSize * ROWS;
        const boardX = Math.round((this.width - boardW) * 0.5);
        const previewSpace = Math.round(cellSize * 1.05);
        const totalBlockH = previewSpace + boardH;
        const topStart = TOP_HUD_HEADROOM + Math.max(4, Math.round((availH - totalBlockH) * 0.5));
        const boardY = topStart + previewSpace;
        const previewY = boardY - cellSize * 0.56;

        return { cellSize, boardX, boardY, boardW, boardH, previewY };
    }

    private columnFromClientX(clientX: number): number | null {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0) return null;
        const x = clientX - rect.left;
        const m = this.getBoardMetrics();
        const col = Math.floor((x - m.boardX) / m.cellSize);
        if (col < 0 || col >= COLS) return null;
        return col;
    }

    private handlePointerMove(e: PointerEvent): void {
        if (!this.active) return;
        const col = this.columnFromClientX(e.clientX);
        if (col !== null) {
            this.hoverCol = col;
            this.pointerInside = true;
        } else {
            this.pointerInside = false;
        }
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.phase !== 'playing') return;
        if (this.currentTurn !== this.selfPlayer) return;
        const col = this.columnFromClientX(e.clientX);
        if (col === null) return;
        this.hoverCol = col;
        this.pointerInside = true;
        this.attemptLocalDrop(col);
    }

    private handleKeyDown(e: KeyboardEvent): void {
        if (!this.active || this.phase !== 'playing') return;
        if (this.currentTurn !== this.selfPlayer) return;

        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
            e.preventDefault();
            this.hoverCol = (this.hoverCol + COLS - 1) % COLS;
            this.pointerInside = true;
            return;
        }
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
            e.preventDefault();
            this.hoverCol = (this.hoverCol + 1) % COLS;
            this.pointerInside = true;
            return;
        }
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
            e.preventDefault();
            this.attemptLocalDrop(this.hoverCol);
            return;
        }
        if (e.key >= '1' && e.key <= '7') {
            const col = parseInt(e.key, 10) - 1;
            this.hoverCol = col;
            this.attemptLocalDrop(col);
        }
    }

    // -------------------------------------------------------------------------
    // Animation Loop & Rendering
    // -------------------------------------------------------------------------

    private loop(now: number): void {
        if (!this.active || this.disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
        this.lastFrameTime = now;
        this.elapsedSec += dt;

        this.update(dt);
        this.render();

        this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }

    private update(dt: number): void {
        // Smooth gravity-drop bounce animation
        if (this.fallingPearl && !this.fallingPearl.landed) {
            const fp = this.fallingPearl;
            const gravity = 34; // row-units / s^2
            fp.vy += gravity * dt;
            fp.y += fp.vy * dt;

            if (fp.y >= fp.targetRow) {
                fp.y = fp.targetRow;
                if (fp.bounces === 0) {
                    this.audio.playGlassKalimbaNote(76);
                }
                if (fp.bounces < 2 && Math.abs(fp.vy) > 2.4) {
                    fp.vy = -fp.vy * 0.32;
                    fp.bounces += 1;
                } else {
                    fp.vy = 0;
                    fp.landed = true;
                    this.fallingPearl = null;
                }
            }
        }
    }

    private render(): void {
        const ctx = this.ctx;
        ctx.save();
        ctx.scale(this.dpr, this.dpr);

        drawMinimalBackdrop(ctx, this.width, this.height, 'alabaster');

        const m = this.getBoardMetrics();
        this.drawBoardShadowAndStand(ctx, m);
        this.drawBoardBacking(ctx, m);
        this.drawHoverColumnGuide(ctx, m);
        this.drawPearls(ctx, m);
        this.drawCeruleanRackFrame(ctx, m);
        this.drawPreviewPearl(ctx, m);
        this.drawWinningHighlight(ctx, m);

        ctx.restore();
    }

    private drawBoardShadowAndStand(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        const framePad = Math.max(8, Math.round(m.cellSize * 0.18));
        const fx = m.boardX - framePad;
        const fy = m.boardY - framePad;
        const fw = m.boardW + framePad * 2;
        const fh = m.boardH + framePad * 2;
        const outerR = Math.min(18, Math.max(12, Math.round(framePad * 1.45)));
        const lipDepth = Math.max(5, Math.round(m.cellSize * 0.12));

        const footW = Math.max(22, Math.round(m.cellSize * 0.62));
        const footH = Math.max(10, Math.round(m.cellSize * 0.24));
        const footLip = Math.max(3, Math.round(footH * 0.3));
        const footY = fy + fh + lipDepth - Math.round(footH * 0.38);
        const leftFootX = fx - Math.round(footW * 0.22);
        const rightFootX = fx + fw - Math.round(footW * 0.78);
        const footR = Math.max(4, Math.round(footH * 0.42));

        ctx.save();

        // Soft layered ambient floor contact shadow (zero shadowBlur)
        const shadowCy = footY + footH + footLip + 2;
        ctx.fillStyle = 'rgba(42, 54, 62, 0.045)';
        ctx.beginPath();
        ctx.ellipse(
            this.width * 0.5,
            shadowCy + 2,
            fw * 0.58,
            Math.max(10, framePad * 0.85),
            0,
            0,
            Math.PI * 2,
        );
        ctx.fill();

        ctx.fillStyle = 'rgba(42, 54, 62, 0.08)';
        ctx.beginPath();
        ctx.ellipse(
            this.width * 0.5,
            shadowCy,
            fw * 0.52,
            Math.max(6, framePad * 0.5),
            0,
            0,
            Math.PI * 2,
        );
        ctx.fill();

        // Matte pale-birch pedestal feet (#E8DFCE top face / #CFC0A6 depth lip)
        const drawFoot = (x: number): void => {
            ctx.fillStyle = 'rgba(42, 54, 62, 0.075)';
            studioRoundRect(ctx, x - 2, footY + footLip + 3, footW + 4, footH, footR + 1);
            ctx.fill();

            ctx.fillStyle = '#CFC0A6';
            studioRoundRect(ctx, x, footY + footLip, footW, footH, footR);
            ctx.fill();

            ctx.fillStyle = '#E8DFCE';
            studioRoundRect(ctx, x, footY, footW, footH, footR);
            ctx.fill();

            ctx.strokeStyle = 'rgba(42, 54, 62, 0.09)';
            ctx.lineWidth = 1;
            studioRoundRect(ctx, x + 0.5, footY + 0.5, footW - 1, footH - 1, footR);
            ctx.stroke();

            ctx.save();
            studioRoundRect(ctx, x, footY, footW, footH, footR);
            ctx.clip();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + footR * 0.7, footY + 1);
            ctx.lineTo(x + footW - footR * 0.7, footY + 1);
            ctx.stroke();
            ctx.restore();
        };

        drawFoot(leftFootX);
        drawFoot(rightFootX);

        // Soft rack backing ambient drop shadow
        ctx.fillStyle = 'rgba(42, 54, 62, 0.06)';
        studioRoundRect(ctx, fx - 3, fy + lipDepth + 5, fw + 6, fh, outerR + 2);
        ctx.fill();

        // Physical bottom depth lip for the coastal cerulean-teal frame (#447E8C)
        ctx.fillStyle = '#447E8C';
        studioRoundRect(ctx, fx, fy + lipDepth, fw, fh, outerR);
        ctx.fill();

        ctx.restore();
    }

    private drawBoardBacking(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        const innerR = Math.min(12, Math.max(8, Math.round(m.cellSize * 0.2)));
        ctx.save();
        studioRoundRect(ctx, m.boardX - 1, m.boardY - 1, m.boardW + 2, m.boardH + 2, innerR);
        ctx.fillStyle = '#E4DFD4';
        ctx.fill();
        ctx.restore();
    }

    private drawHoverColumnGuide(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        if (this.phase !== 'playing' || this.currentTurn !== this.selfPlayer) return;

        const col = Math.max(0, Math.min(COLS - 1, this.hoverCol));
        const dropRow = this.findDropRow(col);
        if (dropRow < 0) return;

        const colX = m.boardX + col * m.cellSize;
        const selfHex = this.getPlayerHex(this.selfPlayer);

        ctx.save();
        // Subtle sunlit tint down the active column visible inside the circular cutouts
        ctx.fillStyle = hexWithAlpha(selfHex, this.pointerInside ? 0.14 : 0.07);
        ctx.fillRect(colX + 2, m.boardY, m.cellSize - 4, m.boardH);

        // Quiet dashed/solid target ring inside the landing slot on the warm-stone backing
        const cx = colX + m.cellSize * 0.5;
        const cy = m.boardY + (dropRow + 0.5) * m.cellSize;
        const targetR = m.cellSize * 0.34;
        ctx.beginPath();
        ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
        ctx.strokeStyle = hexWithAlpha(selfHex, this.pointerInside ? 0.58 : 0.34);
        ctx.lineWidth = Math.max(1.5, m.cellSize * 0.042);
        ctx.setLineDash([Math.max(4, m.cellSize * 0.11), Math.max(3, m.cellSize * 0.08)]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
    }

    private drawPearls(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        const radius = m.cellSize * 0.385;

        ctx.save();
        // Clip falling pearl to board vertical channel (allowing smooth entry from top edge)
        ctx.beginPath();
        ctx.rect(
            m.boardX - 2,
            m.boardY - m.cellSize * 0.42,
            m.boardW + 4,
            m.boardH + m.cellSize * 0.42 + 2,
        );
        ctx.clip();

        // Draw settled pearls (skip the cell currently occupied by the falling pearl animation)
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const cell = this.board[r][c];
                if (cell === 0) continue;
                if (
                    this.fallingPearl &&
                    !this.fallingPearl.landed &&
                    this.fallingPearl.col === c &&
                    this.fallingPearl.targetRow === r
                ) {
                    continue;
                }
                const cx = m.boardX + (c + 0.5) * m.cellSize;
                const cy = m.boardY + (r + 0.5) * m.cellSize;
                const isLast =
                    this.lastDroppedCell !== null &&
                    this.lastDroppedCell.row === r &&
                    this.lastDroppedCell.col === c &&
                    this.winningCells.length === 0;
                this.drawPearl(ctx, cx, cy, radius, this.getPlayerHex(cell), isLast, true);
            }
        }

        // Draw active falling pearl
        if (this.fallingPearl && !this.fallingPearl.landed) {
            const fp = this.fallingPearl;
            const cx = m.boardX + (fp.col + 0.5) * m.cellSize;
            const cy = m.boardY + (fp.y + 0.5) * m.cellSize;
            this.drawPearl(ctx, cx, cy, radius, this.getPlayerHex(fp.player), false, true);
        }

        ctx.restore();
    }

    private drawCeruleanRackFrame(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        const framePad = Math.max(8, Math.round(m.cellSize * 0.18));
        const fx = m.boardX - framePad;
        const fy = m.boardY - framePad;
        const fw = m.boardW + framePad * 2;
        const fh = m.boardH + framePad * 2;
        const outerR = Math.min(18, Math.max(12, Math.round(framePad * 1.45)));
        const holeRadius = m.cellSize * 0.39;

        ctx.save();

        // Sculpted matte coastal cerulean-teal front plate with even-odd circular cutouts
        ctx.beginPath();
        ctx.moveTo(fx + outerR, fy);
        ctx.arcTo(fx + fw, fy, fx + fw, fy + fh, outerR);
        ctx.arcTo(fx + fw, fy + fh, fx, fy + fh, outerR);
        ctx.arcTo(fx, fy + fh, fx, fy, outerR);
        ctx.arcTo(fx, fy, fx + fw, fy, outerR);
        ctx.closePath();

        for (let row = 0; row < ROWS; row++) {
            for (let col = 0; col < COLS; col++) {
                const cx = m.boardX + (col + 0.5) * m.cellSize;
                const cy = m.boardY + (row + 0.5) * m.cellSize;
                ctx.moveTo(cx + holeRadius, cy);
                ctx.arc(cx, cy, holeRadius, 0, Math.PI * 2, true);
            }
        }

        ctx.fillStyle = '#5B9AA8';
        ctx.fill('evenodd');

        // Clean recessed edge shading & bottom-lip daylight bevel around each cutout
        for (let row = 0; row < ROWS; row++) {
            for (let col = 0; col < COLS; col++) {
                const cx = m.boardX + (col + 0.5) * m.cellSize;
                const cy = m.boardY + (row + 0.5) * m.cellSize;

                // Subtle recessed inner wall (top edge darker teal simulating thickness)
                ctx.beginPath();
                ctx.arc(cx, cy, holeRadius, Math.PI * 1.08, Math.PI * 1.92);
                ctx.strokeStyle = 'rgba(42, 74, 84, 0.30)';
                ctx.lineWidth = Math.max(2, m.cellSize * 0.048);
                ctx.stroke();

                // Soft daylight catchlight along bottom rim of the circular aperture
                ctx.beginPath();
                ctx.arc(cx, cy, holeRadius + 0.6, Math.PI * 0.14, Math.PI * 0.86);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
                ctx.lineWidth = 1.2;
                ctx.stroke();

                // Crisp hairline ring defining the clean cutout contour
                ctx.beginPath();
                ctx.arc(cx, cy, holeRadius, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(42, 74, 84, 0.16)';
                ctx.lineWidth = 1;
                ctx.stroke();
            }
        }

        // Crisp subtle outer contour hairline
        studioRoundRect(ctx, fx + 0.5, fy + 0.5, fw - 1, fh - 1, outerR);
        ctx.strokeStyle = 'rgba(42, 74, 84, 0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Crisp 1px top-edge daylight highlight on the cerulean frame
        ctx.save();
        studioRoundRect(ctx, fx, fy, fw, fh, outerR);
        ctx.clip();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.60)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(fx + outerR * 0.65, fy + 1);
        ctx.lineTo(fx + fw - outerR * 0.65, fy + 1);
        ctx.stroke();
        ctx.restore();

        ctx.restore();
    }

    private drawPreviewPearl(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        if (this.phase !== 'playing' || this.currentTurn !== this.selfPlayer) return;

        const col = Math.max(0, Math.min(COLS - 1, this.hoverCol));
        const canDrop = this.findDropRow(col) >= 0;
        const cx = m.boardX + (col + 0.5) * m.cellSize;
        const selfHex = this.getPlayerHex(this.selfPlayer);

        const bob = Math.sin(this.elapsedSec * 3.8) * Math.max(1.8, m.cellSize * 0.048);
        const pearlRadius = m.cellSize * 0.365;
        const py = m.previewY + bob;

        ctx.save();
        ctx.globalAlpha = canDrop ? 1 : 0.32;

        // Soft grounded shadow ellipse hovering beneath the preview pearl (zero shadowBlur)
        if (canDrop) {
            ctx.fillStyle = 'rgba(42, 54, 62, 0.08)';
            ctx.beginPath();
            ctx.ellipse(
                cx,
                m.previewY + pearlRadius + Math.max(3, m.cellSize * 0.08),
                pearlRadius * (0.64 - bob * 0.015),
                Math.max(2, pearlRadius * 0.14),
                0,
                0,
                Math.PI * 2,
            );
            ctx.fill();
        }

        this.drawPearl(ctx, cx, py, pearlRadius, selfHex, true, false);

        // Crisp minimal downward chevron indicator
        if (canDrop) {
            const triY = py + pearlRadius + Math.max(4, m.cellSize * 0.09);
            const halfW = Math.max(4, m.cellSize * 0.095);
            const triH = Math.max(3.5, m.cellSize * 0.075);
            ctx.strokeStyle = 'rgba(42, 54, 62, 0.42)';
            ctx.lineWidth = Math.max(1.5, m.cellSize * 0.036);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(cx - halfW, triY - triH * 0.5);
            ctx.lineTo(cx, triY + triH * 0.5);
            ctx.lineTo(cx + halfW, triY - triH * 0.5);
            ctx.stroke();
        }

        ctx.restore();
    }

    private drawPearl(
        ctx: CanvasRenderingContext2D,
        cx: number,
        cy: number,
        radius: number,
        hex: string,
        emphasized: boolean,
        inSlot: boolean,
    ): void {
        ctx.save();

        // Soft grounded contact shadow inside recessed slot (zero shadowBlur)
        if (inSlot) {
            ctx.fillStyle = 'rgba(42, 54, 62, 0.14)';
            ctx.beginPath();
            ctx.arc(cx + radius * 0.04, cy + radius * 0.1, radius * 0.96, 0, Math.PI * 2);
            ctx.fill();
        }

        // Smooth matte tactile body shaded by soft top-left daylight
        const bodyGrad = ctx.createRadialGradient(
            cx - radius * 0.28,
            cy - radius * 0.3,
            radius * 0.1,
            cx,
            cy,
            radius,
        );
        bodyGrad.addColorStop(0, mixHex(hex, [255, 255, 255], 0.38));
        bodyGrad.addColorStop(0.55, hex);
        bodyGrad.addColorStop(1, mixHex(hex, [42, 54, 62], 0.18));

        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        // Soft matte daylight oval highlight top-left
        ctx.beginPath();
        ctx.ellipse(
            cx - radius * 0.3,
            cy - radius * 0.32,
            radius * 0.26,
            radius * 0.14,
            -Math.PI / 4,
            0,
            Math.PI * 2,
        );
        ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.fill();

        // Crisp subtle rim for sharp figure-ground separation across all cloak tints
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 0.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(42, 54, 62, 0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Crisp delicate highlight ring for the most recently dropped or previewed pearl
        if (emphasized) {
            ctx.beginPath();
            ctx.arc(cx, cy, radius * (inSlot ? 0.8 : 0.94), 0, Math.PI * 2);
            ctx.strokeStyle = inSlot ? 'rgba(255, 255, 255, 0.82)' : 'rgba(255, 255, 255, 0.65)';
            ctx.lineWidth = Math.max(1.5, radius * 0.09);
            ctx.stroke();
        }

        ctx.restore();
    }

    private drawWinningHighlight(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        if (this.winningCells.length < 4) return;
        // Wait until the winning pearl has landed before showing the winning line & rings
        if (this.fallingPearl && !this.fallingPearl.landed) return;

        const first = this.winningCells[0];
        const last = this.winningCells[this.winningCells.length - 1];
        const x1 = m.boardX + (first.col + 0.5) * m.cellSize;
        const y1 = m.boardY + (first.row + 0.5) * m.cellSize;
        const x2 = m.boardX + (last.col + 0.5) * m.cellSize;
        const y2 = m.boardY + (last.row + 0.5) * m.cellSize;

        const pulse = 0.5 + 0.5 * Math.sin(this.elapsedSec * 4.6);

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Clean smooth connecting line: soft white casing + crisp gold core (zero shadowBlur)
        const baseLineW = Math.max(4, m.cellSize * 0.11);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = baseLineW + 4;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = TACTILE_PALETTE.accentGold;
        ctx.lineWidth = baseLineW;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Crisp pulsing white/gold ring highlights around each winning pearl
        const ringBaseR = m.cellSize * 0.405;
        const outerPulseR = ringBaseR + (2 + pulse * 3);
        for (const cell of this.winningCells) {
            const cx = m.boardX + (cell.col + 0.5) * m.cellSize;
            const cy = m.boardY + (cell.row + 0.5) * m.cellSize;

            // Gentle expanding matte gold pulse ring (no blur)
            ctx.beginPath();
            ctx.arc(cx, cy, outerPulseR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(232, 179, 57, ${(0.22 + (1 - pulse) * 0.36).toFixed(3)})`;
            ctx.lineWidth = Math.max(2, m.cellSize * 0.045);
            ctx.stroke();

            // Crisp solid white inner halo
            ctx.beginPath();
            ctx.arc(cx, cy, ringBaseR, 0, Math.PI * 2);
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = Math.max(3.6, m.cellSize * 0.095);
            ctx.stroke();

            // Crisp gold primary ring
            ctx.beginPath();
            ctx.arc(cx, cy, ringBaseR, 0, Math.PI * 2);
            ctx.strokeStyle = TACTILE_PALETTE.accentGold;
            ctx.lineWidth = Math.max(2, m.cellSize * 0.048);
            ctx.stroke();
        }

        ctx.restore();
    }
}
