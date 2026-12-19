import type { AudioEngine } from '../environment/AudioEngine';
import { CLOAK_IDS, CLOAK_PALETTES, isCloakId } from '../assets/palettes/cosmetics';
import {
    drawMinimalBackdrop,
    drawTactileTray,
    studioRoundRect,
} from './studioCraft';
import type {
    BotDifficulty,
    MultiplayerCanvasGame,
    MultiplayerGameCallbacks,
    MultiplayerPeer,
    MultiplayerPhase,
} from './multiplayerTypes';

type PlayerSlot = 1 | 2;
type EdgeDir = 'h' | 'v';

interface EdgeMove {
    readonly dir: EdgeDir;
    readonly r: number;
    readonly c: number;
}

const POSTS = 5; // 5x5 posts -> 4x4 boxes
const BOXES = POSTS - 1;
const BOT_DELAY_MS = 420;

function resolveCloakHex(raw?: string | null): string {
    if (raw && isCloakId(raw)) return CLOAK_PALETTES[raw].swatchHex;
    if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) return raw.trim().toLowerCase();
    return CLOAK_PALETTES.terracotta.swatchHex;
}

function pickBotColor(selfHex: string): string {
    for (const id of CLOAK_IDS) {
        const hex = CLOAK_PALETTES[id].swatchHex.toLowerCase();
        if (hex !== selfHex.toLowerCase()) return hex;
    }
    return '#f5c84c';
}

function generateSessionId(): string {
    return `dd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export class DriftDotsGame implements MultiplayerCanvasGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: MultiplayerGameCallbacks;

    private active = false;
    private disposed = false;
    private rafId: number | null = null;
    private lastFrameMs = 0;
    private elapsed = 0;

    private width = 640;
    private height = 460;
    private gridX = 0;
    private gridY = 0;
    private cellSize = 68;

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
    private p1Color = '#7cf7e4';
    private p2Color = '#f5c84c';
    private noticeText: string | null = null;
    private matchFinishReported = false;

    // hEdges[r][c]: r in 0..POSTS-1, c in 0..BOXES-1
    private hEdges: number[][] = [];
    // vEdges[r][c]: r in 0..BOXES-1, c in 0..POSTS-1
    private vEdges: number[][] = [];
    // boxes[r][c]: 0, 1, or 2
    private boxes: number[][] = [];

    private hoverEdge: EdgeMove | null = null;
    private lastEdge: EdgeMove | null = null;
    private botTimerId: number | null = null;

    private readonly onPointerMoveBound = (e: PointerEvent): void => this.handlePointerMove(e);
    private readonly onPointerDownBound = (e: PointerEvent): void => this.handlePointerDown(e);

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: MultiplayerGameCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('DriftDotsGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.resetBoard();
        this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        this.resize();
        this.emitSnapshot();
    }

    public setActive(next: boolean): void {
        if (this.disposed) return;
        this.active = next;
        if (next) {
            this.resize();
            this.lastFrameMs = performance.now();
            if (this.rafId === null) this.rafId = requestAnimationFrame(this.loop);
            this.emitSnapshot();
        } else if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    public resize(): void {
        const rect = this.canvas.getBoundingClientRect();
        const cssW = Math.max(1, Math.floor(rect.width || 640));
        const cssH = Math.max(1, Math.floor(rect.height || 460));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = cssW;
        this.height = cssH;
        const tw = Math.floor(cssW * dpr);
        const th = Math.floor(cssH * dpr);
        if (this.canvas.width !== tw || this.canvas.height !== th) {
            this.canvas.width = tw;
            this.canvas.height = th;
        }
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const topPad = 68;
        const botPad = 32;
        const sidePad = 36;
        const boardPx = Math.max(160, Math.min(cssW - sidePad * 2, cssH - topPad - botPad, 340));
        this.cellSize = boardPx / BOXES;
        this.gridX = (cssW - boardPx) * 0.5;
        this.gridY = topPad + (cssH - topPad - botPad - boardPx) * 0.5;
    }

    public startBotMatch(difficulty: BotDifficulty = 'medium'): void {
        this.clearBotTimer();
        this.botDifficulty = difficulty;
        const self = this.callbacks.getSelfUser();
        this.p1Color = resolveCloakHex(self.cloakColor);
        this.p2Color = pickBotColor(this.p1Color);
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
        if (kind === 'edge') {
            if (
                this.phase !== 'playing' ||
                this.isBotMatch ||
                this.peerUserId !== fromUserId ||
                msgSession !== this.sessionId ||
                this.currentTurn !== this.opponentPlayer
            ) {
                return;
            }
            const dir = payload.dir === 'h' || payload.dir === 'v' ? payload.dir : null;
            const r = typeof payload.r === 'number' ? Math.floor(payload.r) : -1;
            const c = typeof payload.c === 'number' ? Math.floor(payload.c) : -1;
            if (!dir) return;
            this.applyEdge({ dir, r, c }, this.opponentPlayer);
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
    }

    private clearBotTimer(): void {
        if (this.botTimerId !== null) {
            window.clearTimeout(this.botTimerId);
            this.botTimerId = null;
        }
    }

    private resetBoard(): void {
        this.hEdges = Array.from({ length: POSTS }, () => new Array<number>(BOXES).fill(0));
        this.vEdges = Array.from({ length: BOXES }, () => new Array<number>(POSTS).fill(0));
        this.boxes = Array.from({ length: BOXES }, () => new Array<number>(BOXES).fill(0));
        this.lastEdge = null;
        this.hoverEdge = null;
    }

    private resetToLobby(note: string | null): void {
        this.clearBotTimer();
        this.phase = 'lobby';
        this.isBotMatch = false;
        this.peerUserId = null;
        this.peerName = null;
        this.sessionId = null;
        this.noticeText = note;
        this.resetBoard();
        this.emitSnapshot();
    }

    private beginMatch(): void {
        this.resetBoard();
        this.currentTurn = this.starterPlayer;
        this.phase = 'playing';
        this.matchFinishReported = false;
        this.emitSnapshot();
        this.maybeScheduleBot();
    }

    private getScoreCounts(): { self: number; peer: number; total: number } {
        let self = 0;
        let peer = 0;
        for (let r = 0; r < BOXES; r++) {
            for (let c = 0; c < BOXES; c++) {
                if (this.boxes[r]![c] === this.selfPlayer) self += 1;
                else if (this.boxes[r]![c] === this.opponentPlayer) peer += 1;
            }
        }
        return { self, peer, total: self + peer };
    }

    private isEdgeFree(m: EdgeMove): boolean {
        if (m.dir === 'h') {
            return m.r >= 0 && m.r < POSTS && m.c >= 0 && m.c < BOXES && this.hEdges[m.r]![m.c] === 0;
        }
        return m.r >= 0 && m.r < BOXES && m.c >= 0 && m.c < POSTS && this.vEdges[m.r]![m.c] === 0;
    }

    private boxEdgeCount(r: number, c: number, h: number[][], v: number[][]): number {
        return (
            (h[r]![c] ? 1 : 0) +
            (h[r + 1]![c] ? 1 : 0) +
            (v[r]![c] ? 1 : 0) +
            (v[r]![c + 1] ? 1 : 0)
        );
    }

    private applyEdge(m: EdgeMove, player: PlayerSlot): boolean {
        if (!this.isEdgeFree(m)) return false;
        if (m.dir === 'h') this.hEdges[m.r]![m.c] = player;
        else this.vEdges[m.r]![m.c] = player;
        this.lastEdge = m;

        let claimed = 0;
        for (let r = 0; r < BOXES; r++) {
            for (let c = 0; c < BOXES; c++) {
                if (this.boxes[r]![c] === 0 && this.boxEdgeCount(r, c, this.hEdges, this.vEdges) === 4) {
                    this.boxes[r]![c] = player;
                    claimed += 1;
                }
            }
        }

        if (claimed > 0) {
            this.audio.playGlassKalimbaNote(player === this.selfPlayer ? 76 + claimed * 3 : 62);
            navigator.vibrate?.(8);
        } else {
            this.audio.playWaterPlop(1.08, 0.09);
            this.currentTurn = this.currentTurn === 1 ? 2 : 1;
        }

        const counts = this.getScoreCounts();
        if (counts.total >= BOXES * BOXES) {
            this.phase = 'ended';
            this.clearBotTimer();
            this.audio.playMilestoneCue();
            if (!this.matchFinishReported) {
                this.matchFinishReported = true;
                const won = counts.self > counts.peer;
                this.callbacks.onMatchFinish(counts.self * 100 + (won ? 200 : 0), won);
            }
            this.emitSnapshot();
            return true;
        }

        this.emitSnapshot();
        this.maybeScheduleBot();
        return true;
    }

    private listFreeEdges(h: number[][], v: number[][]): EdgeMove[] {
        const out: EdgeMove[] = [];
        for (let r = 0; r < POSTS; r++) {
            for (let c = 0; c < BOXES; c++) {
                if (h[r]![c] === 0) out.push({ dir: 'h', r, c });
            }
        }
        for (let r = 0; r < BOXES; r++) {
            for (let c = 0; c < POSTS; c++) {
                if (v[r]![c] === 0) out.push({ dir: 'v', r, c });
            }
        }
        return out;
    }

    private countBoxesCompletedBy(m: EdgeMove, h: number[][], v: number[][]): number {
        const adj: [number, number][] =
            m.dir === 'h'
                ? [[m.r - 1, m.c], [m.r, m.c]]
                : [[m.r, m.c - 1], [m.r, m.c]];
        let n = 0;
        for (const [r, c] of adj) {
            if (r < 0 || r >= BOXES || c < 0 || c >= BOXES) continue;
            if (this.boxEdgeCount(r, c, h, v) === 3) n += 1;
        }
        return n;
    }

    private createsThirdSide(m: EdgeMove, h: number[][], v: number[][]): boolean {
        const adj: [number, number][] =
            m.dir === 'h'
                ? [[m.r - 1, m.c], [m.r, m.c]]
                : [[m.r, m.c - 1], [m.r, m.c]];
        for (const [r, c] of adj) {
            if (r < 0 || r >= BOXES || c < 0 || c >= BOXES) continue;
            if (this.boxEdgeCount(r, c, h, v) === 2) return true;
        }
        return false;
    }

    private pickBotMove(): EdgeMove | null {
        const moves = this.listFreeEdges(this.hEdges, this.vEdges);
        if (moves.length === 0) return null;

        // 1. Always take an immediate box if available
        const captures = moves.filter((m) => this.countBoxesCompletedBy(m, this.hEdges, this.vEdges) > 0);
        if (captures.length > 0) {
            captures.sort(
                (a, b) =>
                    this.countBoxesCompletedBy(b, this.hEdges, this.vEdges) -
                    this.countBoxesCompletedBy(a, this.hEdges, this.vEdges),
            );
            return captures[0]!;
        }

        if (this.botDifficulty === 'easy') {
            return moves[Math.floor(Math.random() * moves.length)]!;
        }

        // 2. Prefer safe moves that don't give the opponent a 3-sided box
        const safe = moves.filter((m) => !this.createsThirdSide(m, this.hEdges, this.vEdges));
        if (safe.length > 0) {
            return safe[Math.floor(Math.random() * safe.length)]!;
        }

        if (this.botDifficulty === 'medium') {
            return moves[Math.floor(Math.random() * moves.length)]!;
        }

        // 3. Hard: simulate sacrifice chain size and yield the shortest chain
        let bestMove = moves[0]!;
        let bestChain = Infinity;
        for (const m of moves) {
            const hCopy = this.hEdges.map((row) => [...row]);
            const vCopy = this.vEdges.map((row) => [...row]);
            if (m.dir === 'h') hCopy[m.r]![m.c] = 2;
            else vCopy[m.r]![m.c] = 2;
            let chain = 0;
            let found = true;
            while (found) {
                found = false;
                for (const next of this.listFreeEdges(hCopy, vCopy)) {
                    const gained = this.countBoxesCompletedBy(next, hCopy, vCopy);
                    if (gained > 0) {
                        if (next.dir === 'h') hCopy[next.r]![next.c] = 1;
                        else vCopy[next.r]![next.c] = 1;
                        chain += gained;
                        found = true;
                        break;
                    }
                }
            }
            if (chain < bestChain) {
                bestChain = chain;
                bestMove = m;
            }
        }
        return bestMove;
    }

    private maybeScheduleBot(): void {
        if (!this.isBotMatch || this.phase !== 'playing' || this.currentTurn !== this.opponentPlayer) {
            return;
        }
        this.clearBotTimer();
        this.botTimerId = window.setTimeout(() => {
            this.botTimerId = null;
            if (this.disposed || this.phase !== 'playing' || this.currentTurn !== this.opponentPlayer) {
                return;
            }
            const move = this.pickBotMove();
            if (move) this.applyEdge(move, this.opponentPlayer);
        }, BOT_DELAY_MS);
    }

    private findNearestEdge(clientX: number, clientY: number): EdgeMove | null {
        const rect = this.canvas.getBoundingClientRect();
        const lx = clientX - rect.left;
        const ly = clientY - rect.top;
        const hitDist = this.cellSize * 0.34;
        let best: EdgeMove | null = null;
        let bestD = hitDist;

        for (let r = 0; r < POSTS; r++) {
            for (let c = 0; c < BOXES; c++) {
                if (this.hEdges[r]![c] !== 0) continue;
                const ex = this.gridX + (c + 0.5) * this.cellSize;
                const ey = this.gridY + r * this.cellSize;
                const d = Math.hypot(lx - ex, ly - ey);
                if (d < bestD) {
                    bestD = d;
                    best = { dir: 'h', r, c };
                }
            }
        }
        for (let r = 0; r < BOXES; r++) {
            for (let c = 0; c < POSTS; c++) {
                if (this.vEdges[r]![c] !== 0) continue;
                const ex = this.gridX + c * this.cellSize;
                const ey = this.gridY + (r + 0.5) * this.cellSize;
                const d = Math.hypot(lx - ex, ly - ey);
                if (d < bestD) {
                    bestD = d;
                    best = { dir: 'v', r, c };
                }
            }
        }
        return best;
    }

    private handlePointerMove(e: PointerEvent): void {
        if (!this.active || this.phase !== 'playing' || this.currentTurn !== this.selfPlayer) {
            this.hoverEdge = null;
            return;
        }
        this.hoverEdge = this.findNearestEdge(e.clientX, e.clientY);
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.phase !== 'playing' || this.currentTurn !== this.selfPlayer) return;
        if ((e.target as HTMLElement | null)?.closest('button')) return;
        const edge = this.findNearestEdge(e.clientX, e.clientY);
        if (!edge) return;
        e.preventDefault();
        this.audio.init();
        if (this.applyEdge(edge, this.selfPlayer) && !this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'edge',
                sessionId: this.sessionId,
                dir: edge.dir,
                r: edge.r,
                c: edge.c,
            });
        }
    }

    private emitSnapshot(): void {
        const counts = this.getScoreCounts();
        let statusText = 'Drift Dots';
        if (this.phase === 'inviting') statusText = `Inviting ${this.peerName ?? 'friend'}…`;
        else if (this.phase === 'playing') {
            statusText =
                this.currentTurn === this.selfPlayer
                    ? 'Your turn'
                    : `${this.peerName ?? 'Rival'}'s turn`;
        } else if (this.phase === 'ended') {
            statusText =
                counts.self > counts.peer
                    ? 'You Won'
                    : counts.self < counts.peer
                      ? `${this.peerName ?? 'Rival'} Won`
                      : 'Draw';
        }

        this.callbacks.onSnapshot({
            phase: this.phase,
            statusText,
            scoreText: this.phase === 'playing' || this.phase === 'ended' ? `${counts.self}–${counts.peer}` : '',
            peerName: this.peerName,
            bannerTitle:
                this.phase === 'inviting'
                    ? 'Invite Sent'
                    : counts.self > counts.peer
                      ? 'Bay Claimed!'
                      : counts.self < counts.peer
                        ? `${this.peerName ?? 'Rival'} Wins`
                        : 'Even Tide',
            bannerSub:
                this.phase === 'inviting'
                    ? `Waiting for ${this.peerName ?? 'friend'} to join…`
                    : this.phase === 'ended'
                      ? `Final boxes: ${counts.self} to ${counts.peer}`
                      : this.noticeText,
            canRematch: this.phase === 'ended',
            isBotMatch: this.isBotMatch,
        });
    }

    private readonly loop = (nowMs: number): void => {
        if (!this.active || this.disposed) {
            this.rafId = null;
            return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) * 0.001));
        this.lastFrameMs = nowMs;
        this.elapsed += dt;
        this.render();
        this.rafId = requestAnimationFrame(this.loop);
    };

    private render(): void {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;

        // 1. Sunlit alabaster minimalist backdrop
        drawMinimalBackdrop(ctx, w, h, 'alabaster');

        // 2. Sculpted warm-white board card
        const boardPx = this.cellSize * BOXES;
        const pad = 24;
        drawTactileTray(
            ctx,
            this.gridX - pad,
            this.gridY - pad,
            boardPx + pad * 2,
            boardPx + pad * 2,
            22,
            {
                fill: '#FAF8F3',
                lipColor: '#DDD6C8',
                borderColor: 'rgba(42, 54, 62, 0.08)',
                lipDepth: 3,
                shadowOffsetY: 7,
            },
        );

        // 3. Claimed boxes: soft sunlit pastel fill + crisp centered lantern diamond
        for (let r = 0; r < BOXES; r++) {
            for (let c = 0; c < BOXES; c++) {
                const owner = this.boxes[r]![c]!;
                if (owner === 0) continue;
                const color = owner === 1 ? this.p1Color : this.p2Color;
                const bx = this.gridX + c * this.cellSize + 7;
                const by = this.gridY + r * this.cellSize + 7;
                const bs = this.cellSize - 14;
                const cx = bx + bs * 0.5;
                const cy = by + bs * 0.5;
                const rad = Math.max(6.5, bs * 0.22);

                ctx.save();
                ctx.globalAlpha = 0.2;
                ctx.fillStyle = color;
                studioRoundRect(ctx, bx, by, bs, bs, 10);
                ctx.fill();

                ctx.globalAlpha = 0.26;
                ctx.strokeStyle = color;
                ctx.lineWidth = 1.2;
                studioRoundRect(ctx, bx + 0.5, by + 0.5, bs - 1, bs - 1, 10);
                ctx.stroke();

                // Whisper-light grounded contact offset beneath emblem
                ctx.globalAlpha = 0.12;
                ctx.fillStyle = '#2A363E';
                ctx.beginPath();
                ctx.moveTo(cx, cy - rad + 1.4);
                ctx.lineTo(cx + rad * 0.84, cy + 1.4);
                ctx.lineTo(cx, cy + rad + 1.4);
                ctx.lineTo(cx - rad * 0.84, cy + 1.4);
                ctx.closePath();
                ctx.fill();

                // Crisp matte geometric diamond/lantern emblem
                ctx.globalAlpha = 0.94;
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.moveTo(cx, cy - rad);
                ctx.lineTo(cx + rad * 0.84, cy);
                ctx.lineTo(cx, cy + rad);
                ctx.lineTo(cx - rad * 0.84, cy);
                ctx.closePath();
                ctx.fill();

                // Soft sunlit top-facet highlight
                ctx.globalAlpha = 0.28;
                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.moveTo(cx, cy - rad);
                ctx.lineTo(cx + rad * 0.84, cy);
                ctx.lineTo(cx, cy - rad * 0.08);
                ctx.lineTo(cx - rad * 0.84, cy);
                ctx.closePath();
                ctx.fill();

                // Clean inner lantern core diamond
                const inner = rad * 0.36;
                ctx.globalAlpha = 0.9;
                ctx.fillStyle = '#FAF8F3';
                ctx.beginPath();
                ctx.moveTo(cx, cy - inner);
                ctx.lineTo(cx + inner * 0.84, cy);
                ctx.lineTo(cx, cy + inner);
                ctx.lineTo(cx - inner * 0.84, cy);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }
        }

        // 4. Subtle dotted/hairline guide lines
        ctx.save();
        ctx.strokeStyle = 'rgba(42, 54, 62, 0.11)';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.setLineDash([2, 6]);
        for (let r = 0; r < POSTS; r++) {
            for (let c = 0; c < BOXES; c++) {
                if (this.hEdges[r]![c] !== 0) continue;
                const x1 = this.gridX + c * this.cellSize;
                const y1 = this.gridY + r * this.cellSize;
                ctx.beginPath();
                ctx.moveTo(x1 + 9, y1);
                ctx.lineTo(x1 + this.cellSize - 9, y1);
                ctx.stroke();
            }
        }
        for (let r = 0; r < BOXES; r++) {
            for (let c = 0; c < POSTS; c++) {
                if (this.vEdges[r]![c] !== 0) continue;
                const x1 = this.gridX + c * this.cellSize;
                const y1 = this.gridY + r * this.cellSize;
                ctx.beginPath();
                ctx.moveTo(x1, y1 + 9);
                ctx.lineTo(x1, y1 + this.cellSize - 9);
                ctx.stroke();
            }
        }
        ctx.restore();

        // 5. Hover edge preview
        if (this.hoverEdge && this.phase === 'playing' && this.currentTurn === this.selfPlayer) {
            const selfColor = this.selfPlayer === 1 ? this.p1Color : this.p2Color;
            ctx.save();
            ctx.strokeStyle = selfColor;
            ctx.globalAlpha = 0.44 + Math.sin(this.elapsed * 5.5) * 0.14;
            ctx.lineWidth = 5.4;
            ctx.lineCap = 'round';
            ctx.setLineDash([7, 7]);
            ctx.beginPath();
            if (this.hoverEdge.dir === 'h') {
                const x1 = this.gridX + this.hoverEdge.c * this.cellSize;
                const y1 = this.gridY + this.hoverEdge.r * this.cellSize;
                ctx.moveTo(x1, y1);
                ctx.lineTo(x1 + this.cellSize, y1);
            } else {
                const x1 = this.gridX + this.hoverEdge.c * this.cellSize;
                const y1 = this.gridY + this.hoverEdge.r * this.cellSize;
                ctx.moveTo(x1, y1);
                ctx.lineTo(x1, y1 + this.cellSize);
            }
            ctx.stroke();
            ctx.restore();
        }

        // 6. Claimed edges: crisp matte rounded cloak-colored bars
        const drawClaimed = (m: EdgeMove, owner: number): void => {
            const isLast =
                this.lastEdge &&
                this.lastEdge.dir === m.dir &&
                this.lastEdge.r === m.r &&
                this.lastEdge.c === m.c;
            const color = owner === 1 ? this.p1Color : this.p2Color;
            const pulse = isLast ? Math.sin(this.elapsed * 4.5) * 0.5 + 0.5 : 0;
            const x1 = this.gridX + m.c * this.cellSize;
            const y1 = this.gridY + m.r * this.cellSize;
            const x2 = m.dir === 'h' ? x1 + this.cellSize : x1;
            const y2 = m.dir === 'v' ? y1 + this.cellSize : y1;

            ctx.save();
            ctx.lineCap = 'round';

            // Grounded hairline contact shadow
            ctx.strokeStyle = 'rgba(42, 54, 62, 0.08)';
            ctx.lineWidth = isLast ? 7.2 + pulse * 1.1 : 5.6;
            ctx.beginPath();
            ctx.moveTo(x1, y1 + 1.4);
            ctx.lineTo(x2, y2 + 1.4);
            ctx.stroke();

            // Gentle matte pulse ring on the last placed edge
            if (isLast) {
                ctx.globalAlpha = 0.18 + pulse * 0.12;
                ctx.strokeStyle = color;
                ctx.lineWidth = 10.5 + pulse * 2.8;
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }

            // Main crisp matte edge
            ctx.strokeStyle = color;
            ctx.lineWidth = isLast ? 6.8 + pulse * 0.7 : 5.4;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.restore();
        };

        for (let r = 0; r < POSTS; r++) {
            for (let c = 0; c < BOXES; c++) {
                const o = this.hEdges[r]![c]!;
                if (o > 0) drawClaimed({ dir: 'h', r, c }, o);
            }
        }
        for (let r = 0; r < BOXES; r++) {
            for (let c = 0; c < POSTS; c++) {
                const o = this.vEdges[r]![c]!;
                if (o > 0) drawClaimed({ dir: 'v', r, c }, o);
            }
        }

        // 7. Crisp matte slate pier post dots with tiny white inner center glint
        for (let r = 0; r < POSTS; r++) {
            for (let c = 0; c < POSTS; c++) {
                const px = this.gridX + c * this.cellSize;
                const py = this.gridY + r * this.cellSize;

                ctx.fillStyle = 'rgba(42, 54, 62, 0.14)';
                ctx.beginPath();
                ctx.arc(px, py + 1.2, 5.5, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#465A64';
                ctx.beginPath();
                ctx.arc(px, py, 5.4, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.arc(px, py, 1.65, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
}
