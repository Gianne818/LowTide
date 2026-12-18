import type { AudioEngine } from '../environment/AudioEngine';
import { CLOAK_IDS, CLOAK_PALETTES, isCloakId } from '../assets/palettes/cosmetics';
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

interface AmbientMote {
    x: number;
    y: number;
    r: number;
    speed: number;
    phase: number;
    alpha: number;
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

function drawRoundedRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
): void {
    const r = Math.min(radius, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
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

    private readonly motes: AmbientMote[] = [];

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

        for (let i = 0; i < 22; i++) {
            this.motes.push({
                x: Math.random(),
                y: Math.random(),
                r: 1.2 + Math.random() * 2.2,
                speed: 0.012 + Math.random() * 0.022,
                phase: Math.random() * Math.PI * 2,
                alpha: 0.14 + Math.random() * 0.24,
            });
        }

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
        // Drift ambient coastal motes
        for (const mote of this.motes) {
            mote.y -= mote.speed * dt;
            if (mote.y < -0.05) {
                mote.y = 1.05;
                mote.x = Math.random();
            }
        }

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

        this.drawBackground(ctx);

        const m = this.getBoardMetrics();
        this.drawBoardShadowAndStand(ctx, m);
        this.drawHoverColumnAndPreview(ctx, m);
        this.drawBoardInteriorAndPearls(ctx, m);
        this.drawSeaGlassWoodFrame(ctx, m);
        this.drawWinningShimmer(ctx, m);

        ctx.restore();
    }

    private drawBackground(ctx: CanvasRenderingContext2D): void {
        const grad = ctx.createLinearGradient(0, 0, 0, this.height);
        grad.addColorStop(0, '#0c1b2a');
        grad.addColorStop(0.52, '#132a3c');
        grad.addColorStop(1, '#183747');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, this.width, this.height);

        // Soft moonlit glow behind board center
        const glow = ctx.createRadialGradient(
            this.width * 0.5,
            this.height * 0.54,
            12,
            this.width * 0.5,
            this.height * 0.54,
            Math.max(this.width, this.height) * 0.55,
        );
        glow.addColorStop(0, 'rgba(124, 247, 228, 0.11)');
        glow.addColorStop(0.55, 'rgba(92, 168, 196, 0.05)');
        glow.addColorStop(1, 'rgba(12, 27, 42, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, this.width, this.height);

        // Ambient floating tide motes
        for (const mote of this.motes) {
            const x =
                mote.x * this.width + Math.sin(this.elapsedSec * 0.9 + mote.phase) * 10;
            const y = mote.y * this.height;
            const pulse = 0.65 + 0.35 * Math.sin(this.elapsedSec * 1.7 + mote.phase);
            ctx.beginPath();
            ctx.arc(x, y, mote.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(218, 246, 242, ${(mote.alpha * pulse).toFixed(3)})`;
            ctx.fill();
        }
    }

    private drawBoardShadowAndStand(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        const framePad = Math.max(8, Math.round(m.cellSize * 0.18));
        const fx = m.boardX - framePad;
        const fy = m.boardY - framePad;
        const fw = m.boardW + framePad * 2;
        const fh = m.boardH + framePad * 2;

        // Ground shadow
        ctx.save();
        ctx.fillStyle = 'rgba(4, 12, 20, 0.45)';
        ctx.beginPath();
        ctx.ellipse(
            this.width * 0.5,
            fy + fh + Math.max(8, framePad * 0.8),
            fw * 0.52,
            Math.max(8, framePad * 0.7),
            0,
            0,
            Math.PI * 2,
        );
        ctx.fill();

        // Driftwood base feet
        const footW = Math.max(18, m.cellSize * 0.48);
        const footH = Math.max(10, m.cellSize * 0.24);
        const footY = fy + fh - 3;
        const footGrad = ctx.createLinearGradient(0, footY, 0, footY + footH);
        footGrad.addColorStop(0, '#6e4e35');
        footGrad.addColorStop(1, '#3f2b1c');
        ctx.fillStyle = footGrad;

        drawRoundedRectPath(ctx, fx - footW * 0.25, footY, footW, footH, 5);
        ctx.fill();
        drawRoundedRectPath(ctx, fx + fw - footW * 0.75, footY, footW, footH, 5);
        ctx.fill();
        ctx.restore();
    }

    private drawHoverColumnAndPreview(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        if (this.phase !== 'playing' || this.currentTurn !== this.selfPlayer) return;

        const col = Math.max(0, Math.min(COLS - 1, this.hoverCol));
        const canDrop = this.findDropRow(col) >= 0;
        const colX = m.boardX + col * m.cellSize;
        const cx = colX + m.cellSize * 0.5;
        const selfHex = this.getPlayerHex(this.selfPlayer);

        // Subtle column guide shimmer behind the sea-glass slots
        if (canDrop) {
            ctx.save();
            const beamGrad = ctx.createLinearGradient(0, m.boardY, 0, m.boardY + m.boardH);
            beamGrad.addColorStop(0, hexWithAlpha(selfHex, this.pointerInside ? 0.16 : 0.08));
            beamGrad.addColorStop(1, hexWithAlpha(selfHex, 0.02));
            ctx.fillStyle = beamGrad;
            ctx.fillRect(colX + 2, m.boardY, m.cellSize - 4, m.boardH);
            ctx.restore();
        }

        // Floating preview pearl above the hovered column
        const bob = Math.sin(this.elapsedSec * 4.2) * Math.max(2, m.cellSize * 0.055);
        const pearlRadius = m.cellSize * 0.38;
        ctx.save();
        ctx.globalAlpha = canDrop ? 0.96 : 0.32;
        this.drawPearl(ctx, cx, m.previewY + bob, pearlRadius, selfHex, true);

        // Tiny downward indicator chevron
        if (canDrop) {
            const triY = m.previewY + pearlRadius + bob + 5;
            ctx.fillStyle = hexWithAlpha(selfHex, 0.75);
            ctx.beginPath();
            ctx.moveTo(cx - 4.5, triY - 2);
            ctx.lineTo(cx + 4.5, triY - 2);
            ctx.lineTo(cx, triY + 3.5);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    private drawBoardInteriorAndPearls(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        const radius = m.cellSize * 0.39;

        // Dark tidepool backing behind the slots
        ctx.save();
        drawRoundedRectPath(ctx, m.boardX - 2, m.boardY - 2, m.boardW + 4, m.boardH + 4, 12);
        ctx.fillStyle = '#0a1824';
        ctx.fill();

        // Clip falling pearl to board vertical channel (allowing entry from top edge)
        ctx.beginPath();
        ctx.rect(m.boardX - 4, m.boardY - m.cellSize * 0.45, m.boardW + 8, m.boardH + m.cellSize * 0.45 + 4);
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
                this.drawPearl(ctx, cx, cy, radius, this.getPlayerHex(cell), isLast);
            }
        }

        // Draw active falling pearl
        if (this.fallingPearl && !this.fallingPearl.landed) {
            const fp = this.fallingPearl;
            const cx = m.boardX + (fp.col + 0.5) * m.cellSize;
            const cy = m.boardY + (fp.y + 0.5) * m.cellSize;
            this.drawPearl(ctx, cx, cy, radius, this.getPlayerHex(fp.player), true);
        }

        ctx.restore();
    }

    private drawSeaGlassWoodFrame(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        const framePad = Math.max(8, Math.round(m.cellSize * 0.18));
        const fx = m.boardX - framePad;
        const fy = m.boardY - framePad;
        const fw = m.boardW + framePad * 2;
        const fh = m.boardH + framePad * 2;
        const holeRadius = m.cellSize * 0.395;

        // Sea-glass perforated front panel (even-odd cutouts for the 7×6 slots)
        ctx.save();
        ctx.beginPath();
        const r = Math.min(14, fw * 0.05);
        ctx.moveTo(m.boardX + r, m.boardY);
        ctx.arcTo(m.boardX + m.boardW, m.boardY, m.boardX + m.boardW, m.boardY + m.boardH, r);
        ctx.arcTo(m.boardX + m.boardW, m.boardY + m.boardH, m.boardX, m.boardY + m.boardH, r);
        ctx.arcTo(m.boardX, m.boardY + m.boardH, m.boardX, m.boardY, r);
        ctx.arcTo(m.boardX, m.boardY, m.boardX + m.boardW, m.boardY, r);
        ctx.closePath();

        for (let row = 0; row < ROWS; row++) {
            for (let col = 0; col < COLS; col++) {
                const cx = m.boardX + (col + 0.5) * m.cellSize;
                const cy = m.boardY + (row + 0.5) * m.cellSize;
                ctx.moveTo(cx + holeRadius, cy);
                ctx.arc(cx, cy, holeRadius, 0, Math.PI * 2, true);
            }
        }

        const glassGrad = ctx.createLinearGradient(m.boardX, m.boardY, m.boardX, m.boardY + m.boardH);
        glassGrad.addColorStop(0, 'rgba(44, 118, 128, 0.92)');
        glassGrad.addColorStop(0.5, 'rgba(30, 92, 106, 0.94)');
        glassGrad.addColorStop(1, 'rgba(20, 68, 84, 0.96)');
        ctx.fillStyle = glassGrad;
        ctx.fill('evenodd');

        // Subtle frosted bevel rings around each slot
        for (let row = 0; row < ROWS; row++) {
            for (let col = 0; col < COLS; col++) {
                const cx = m.boardX + (col + 0.5) * m.cellSize;
                const cy = m.boardY + (row + 0.5) * m.cellSize;
                ctx.beginPath();
                ctx.arc(cx, cy, holeRadius + 0.7, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(176, 238, 234, 0.24)';
                ctx.lineWidth = 1.4;
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(cx, cy, holeRadius - 0.5, Math.PI * 0.15, Math.PI * 0.85);
                ctx.strokeStyle = 'rgba(6, 22, 32, 0.42)';
                ctx.lineWidth = 1.6;
                ctx.stroke();
            }
        }

        // Outer driftwood timber border
        drawRoundedRectPath(ctx, fx, fy, fw, fh, 16);
        const woodGrad = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
        woodGrad.addColorStop(0, '#966d48');
        woodGrad.addColorStop(0.45, '#785437');
        woodGrad.addColorStop(1, '#583b25');
        ctx.strokeStyle = woodGrad;
        ctx.lineWidth = Math.max(7, framePad * 1.15);
        ctx.stroke();

        // Warm highlight inner trim on driftwood frame
        drawRoundedRectPath(ctx, fx + 2, fy + 2, fw - 4, fh - 4, 14);
        ctx.strokeStyle = 'rgba(246, 222, 186, 0.28)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Brass corner rivets
        const rivetOffset = Math.max(5, framePad * 0.52);
        const corners: ReadonlyArray<readonly [number, number]> = [
            [fx + rivetOffset, fy + rivetOffset],
            [fx + fw - rivetOffset, fy + rivetOffset],
            [fx + rivetOffset, fy + fh - rivetOffset],
            [fx + fw - rivetOffset, fy + fh - rivetOffset],
        ];
        for (const [rx, ry] of corners) {
            ctx.beginPath();
            ctx.arc(rx, ry, Math.max(2.3, framePad * 0.2), 0, Math.PI * 2);
            ctx.fillStyle = '#e5c17b';
            ctx.fill();
            ctx.strokeStyle = 'rgba(56, 36, 18, 0.65)';
            ctx.lineWidth = 1;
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
    ): void {
        ctx.save();

        // Subtle aura glow
        if (emphasized) {
            ctx.shadowColor = hexWithAlpha(hex, 0.55);
            ctx.shadowBlur = Math.max(8, radius * 0.45);
        }

        // Main lustrous pearl body
        const bodyGrad = ctx.createRadialGradient(
            cx - radius * 0.3,
            cy - radius * 0.32,
            radius * 0.1,
            cx,
            cy,
            radius,
        );
        bodyGrad.addColorStop(0, mixHex(hex, [255, 252, 245], 0.72));
        bodyGrad.addColorStop(0.38, hex);
        bodyGrad.addColorStop(0.82, mixHex(hex, [14, 24, 34], 0.34));
        bodyGrad.addColorStop(1, mixHex(hex, [8, 16, 24], 0.56));

        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        ctx.shadowBlur = 0;

        // Soft inner iridescent rim
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.92, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 252, 242, 0.24)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Specular pearl glint
        ctx.beginPath();
        ctx.ellipse(
            cx - radius * 0.3,
            cy - radius * 0.32,
            radius * 0.27,
            radius * 0.16,
            -Math.PI / 4,
            0,
            Math.PI * 2,
        );
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.fill();

        ctx.restore();
    }

    private drawWinningShimmer(ctx: CanvasRenderingContext2D, m: BoardMetrics): void {
        if (this.winningCells.length < 4) return;
        // Wait until the winning pearl has landed before lighting up the shimmer ring
        if (this.fallingPearl && !this.fallingPearl.landed) return;

        const first = this.winningCells[0];
        const last = this.winningCells[this.winningCells.length - 1];
        const x1 = m.boardX + (first.col + 0.5) * m.cellSize;
        const y1 = m.boardY + (first.row + 0.5) * m.cellSize;
        const x2 = m.boardX + (last.col + 0.5) * m.cellSize;
        const y2 = m.boardY + (last.row + 0.5) * m.cellSize;

        const pulse = 0.72 + 0.28 * Math.sin(this.elapsedSec * 5.2);

        ctx.save();
        ctx.lineCap = 'round';

        // Connecting golden shimmer beam
        ctx.shadowColor = 'rgba(247, 212, 108, 0.9)';
        ctx.shadowBlur = 16;
        ctx.strokeStyle = `rgba(255, 232, 148, ${(0.55 + 0.35 * pulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(4, m.cellSize * 0.12);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Shimmering golden rings around each winning pearl
        const ringR = m.cellSize * 0.43;
        for (let i = 0; i < this.winningCells.length; i++) {
            const cell = this.winningCells[i];
            const cx = m.boardX + (cell.col + 0.5) * m.cellSize;
            const cy = m.boardY + (cell.row + 0.5) * m.cellSize;

            ctx.beginPath();
            ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 224, 120, ${(0.72 + 0.28 * pulse).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.6, m.cellSize * 0.065);
            ctx.stroke();

            // Orbiting golden sparkle dot
            const angle = this.elapsedSec * 3.2 + i * 1.4;
            const sx = cx + Math.cos(angle) * ringR;
            const sy = cy + Math.sin(angle) * ringR;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(2.2, m.cellSize * 0.055), 0, Math.PI * 2);
            ctx.fillStyle = '#fff9df';
            ctx.fill();
        }

        ctx.restore();
    }
}
