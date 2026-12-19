import type { AudioEngine } from '../environment/AudioEngine';
import {
    drawMinimalBackdrop,
    drawTactileTray,
    studioRoundRect,
} from './studioCraft';

export type TideFloodState = 'playing' | 'won' | 'lost';

export interface TideFloodStats {
    readonly score: number;
    readonly boardNum: number;
    readonly movesUsed: number;
    readonly maxMoves: number;
    readonly activeColor: number;
    readonly progressPct: number;
}

export interface TideFloodCallbacks {
    readonly onStats: (stats: TideFloodStats) => void;
    readonly onStateChange: (state: TideFloodState) => void;
    readonly onScoreUpdated: (score: number, boardNum: number, movesLeft: number) => void;
    readonly onBoardChange?: (currentBoard: number, unlockedBoard: number) => void;
}

export const FLOOD_PALETTE = [
    { name: 'Seafoam', hex: '#47BDB0', light: '#82DDD2' },
    { name: 'Sun Gold', hex: '#F3C04B', light: '#FBE098' },
    { name: 'Coral', hex: '#E87264', light: '#F5ABA2' },
    { name: 'Sky', hex: '#5896E2', light: '#99C0EF' },
    { name: 'Lavender', hex: '#9A7AD8', light: '#C8B4EC' },
    { name: 'Warm Sand', hex: '#E4D5B8', light: '#F4ECDC' },
] as const;

const GRID_SIZE = 12;
const TILE_GAP = 1.5;
const TILE_RADIUS = 3;
const TRAY_PAD = 8;
const TRAY_RADIUS = 14;
const TRAY_LIP_DEPTH = 4;
const TRAY_SHADOW_Y = 8;

export class TideFloodGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: TideFloodCallbacks;

    private active = false;
    private disposed = false;
    private rafId = 0;
    private lastMs = 0;

    private cssW = 420;
    private cssH = 420;
    private boardX = 0;
    private boardY = 0;
    private boardPx = 300;

    private state: TideFloodState = 'playing';
    private grid: number[] = [];
    private flashTimers: number[] = [];
    private boardNum = 1;
    private score = 0;
    private movesUsed = 0;
    private maxMoves = 22;

    private readonly onPointerDownBound = (e: PointerEvent): void => this.handlePointerDown(e);

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: TideFloodCallbacks,
        initialBoard = 1,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('TideFloodGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        this.resize();
        this.startBoard(Math.max(1, initialBoard), true);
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

        const marginX = 14;
        const marginTop = 12;
        const marginBottom = 20;
        const availW = w - (marginX + TRAY_PAD) * 2;
        const availH = h - marginTop - marginBottom - TRAY_PAD * 2;
        this.boardPx = Math.max(140, Math.min(availW, availH));
        this.boardX = (w - this.boardPx) * 0.5;
        this.boardY = marginTop + TRAY_PAD + (availH - this.boardPx) * 0.5;
    }

    public startNewRun(): void {
        this.startBoard(1, true);
    }

    public startBoard(boardNum: number, resetScore = false): void {
        if (resetScore) this.score = 0;
        this.boardNum = Math.max(1, boardNum);
        this.generateBoard();
        this.callbacks.onBoardChange?.(this.boardNum, this.boardNum);
    }

    public restartCurrentBoard(): void {
        this.generateBoard();
    }

    public nextBoard(): void {
        this.startBoard(this.boardNum + 1, false);
    }

    public pickColor(colorIdx: number): void {
        if (this.state !== 'playing') return;
        if (colorIdx < 0 || colorIdx >= FLOOD_PALETTE.length) return;
        const currentColor = this.grid[0];
        if (colorIdx === currentColor) return;

        const prevRegion = this.collectFloodRegion(currentColor);
        for (const idx of prevRegion) {
            this.grid[idx] = colorIdx;
        }
        const nextRegion = this.collectFloodRegion(colorIdx);
        const gained = nextRegion.size - prevRegion.size;

        // Subtle ripple highlight on newly captured tiles
        for (const idx of nextRegion) {
            if (!prevRegion.has(idx)) {
                const r = Math.floor(idx / GRID_SIZE);
                const c = idx % GRID_SIZE;
                this.flashTimers[idx] = Math.min(0.45, 0.22 + (r + c) * 0.012);
            }
        }

        this.movesUsed += 1;
        this.audio.playGlassKalimbaNote(64 + Math.min(18, gained));
        navigator.vibrate?.(5);

        if (nextRegion.size >= GRID_SIZE * GRID_SIZE) {
            const movesLeft = Math.max(0, this.maxMoves - this.movesUsed);
            const boardPts = 150 + movesLeft * 30 + (this.boardNum - 1) * 25;
            this.score += boardPts;
            this.state = 'won';
            this.audio.playMilestoneCue();
            navigator.vibrate?.([10, 22, 12]);
            this.callbacks.onScoreUpdated(this.score, this.boardNum, movesLeft);
            this.callbacks.onBoardChange?.(this.boardNum + 1, this.boardNum + 1);
            this.callbacks.onStateChange('won');
        } else if (this.movesUsed >= this.maxMoves) {
            this.state = 'lost';
            this.audio.playWaterPlop(0.7, 0.16);
            this.callbacks.onScoreUpdated(this.score, this.boardNum, 0);
            this.callbacks.onStateChange('lost');
        }

        this.emitStats();
    }

    public handleKeyDown(code: string): boolean {
        if (code.startsWith('Digit')) {
            const num = Number(code.slice(5));
            if (num >= 1 && num <= FLOOD_PALETTE.length) {
                this.audio.init();
                this.pickColor(num - 1);
                return true;
            }
        }
        if (code === 'Enter' && this.state !== 'playing') {
            this.audio.init();
            if (this.state === 'won') this.nextBoard();
            else this.startNewRun();
            return true;
        }
        return false;
    }

    public dispose(): void {
        this.disposed = true;
        this.setActive(false);
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    }

    private generateBoard(): void {
        this.grid = new Array(GRID_SIZE * GRID_SIZE);
        this.flashTimers = new Array(GRID_SIZE * GRID_SIZE).fill(0);
        for (let i = 0; i < this.grid.length; i++) {
            this.grid[i] = Math.floor(Math.random() * FLOOD_PALETTE.length);
        }
        this.movesUsed = 0;
        this.maxMoves = Math.max(20, 23 - Math.floor((this.boardNum - 1) / 3));
        this.state = 'playing';
        this.emitStats();
        this.callbacks.onStateChange('playing');
    }

    private collectFloodRegion(targetColor: number): Set<number> {
        const visited = new Set<number>();
        const stack: number[] = [0];
        visited.add(0);
        while (stack.length > 0) {
            const cur = stack.pop()!;
            const r = Math.floor(cur / GRID_SIZE);
            const c = cur % GRID_SIZE;
            const neighbors: number[] = [];
            if (r > 0) neighbors.push((r - 1) * GRID_SIZE + c);
            if (r < GRID_SIZE - 1) neighbors.push((r + 1) * GRID_SIZE + c);
            if (c > 0) neighbors.push(r * GRID_SIZE + (c - 1));
            if (c < GRID_SIZE - 1) neighbors.push(r * GRID_SIZE + (c + 1));
            for (const n of neighbors) {
                if (!visited.has(n) && this.grid[n] === targetColor) {
                    visited.add(n);
                    stack.push(n);
                }
            }
        }
        return visited;
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.state !== 'playing') return;
        const rect = this.canvas.getBoundingClientRect();
        const px = e.clientX - rect.left - this.boardX;
        const py = e.clientY - rect.top - this.boardY;
        if (px < 0 || py < 0 || px >= this.boardPx || py >= this.boardPx) return;
        const tileStep = (this.boardPx + TILE_GAP) / GRID_SIZE;
        const c = Math.min(GRID_SIZE - 1, Math.max(0, Math.floor(px / tileStep)));
        const r = Math.min(GRID_SIZE - 1, Math.max(0, Math.floor(py / tileStep)));
        const idx = r * GRID_SIZE + c;
        if (idx >= 0 && idx < this.grid.length) {
            this.audio.init();
            this.pickColor(this.grid[idx]);
        }
    }

    private emitStats(): void {
        const region = this.collectFloodRegion(this.grid[0]);
        const progressPct = Math.round((region.size / (GRID_SIZE * GRID_SIZE)) * 100);
        this.callbacks.onStats({
            score: this.score,
            boardNum: this.boardNum,
            movesUsed: this.movesUsed,
            maxMoves: this.maxMoves,
            activeColor: this.grid[0],
            progressPct,
        });
    }

    private readonly tick = (nowMs: number): void => {
        if (!this.active || this.disposed) return;
        const dt = Math.min(0.033, Math.max(0.001, (nowMs - this.lastMs) / 1000));
        this.lastMs = nowMs;

        for (let i = 0; i < this.flashTimers.length; i++) {
            if (this.flashTimers[i] > 0) {
                this.flashTimers[i] = Math.max(0, this.flashTimers[i] - dt);
            }
        }

        this.render();
        this.rafId = requestAnimationFrame(this.tick);
    };

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        drawMinimalBackdrop(ctx, w, h, 'alabaster');

        // Sculpted warm stone mosaic tray
        const trayX = this.boardX - TRAY_PAD;
        const trayY = this.boardY - TRAY_PAD;
        const traySize = this.boardPx + TRAY_PAD * 2;
        drawTactileTray(ctx, trayX, trayY, traySize, traySize, TRAY_RADIUS, {
            fill: '#E5DFD2',
            lipColor: '#D2C9B8',
            lipDepth: TRAY_LIP_DEPTH,
            shadowOffsetY: TRAY_SHADOW_Y,
        });

        const tileStep = (this.boardPx + TILE_GAP) / GRID_SIZE;
        const tileSize = Math.max(4, tileStep - TILE_GAP);
        const radius = Math.min(TILE_RADIUS, tileSize * 0.25);

        ctx.save();
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                const idx = r * GRID_SIZE + c;
                const col = FLOOD_PALETTE[this.grid[idx] % FLOOD_PALETTE.length];
                const tx = this.boardX + c * tileStep;
                const ty = this.boardY + r * tileStep;

                // Clean rounded matte pigment tile
                ctx.fillStyle = col.hex;
                studioRoundRect(ctx, tx, ty, tileSize, tileSize, radius);
                ctx.fill();

                // Whisper hairline outline so Warm Sand stays crisp against the stone tray
                ctx.strokeStyle = 'rgba(42, 54, 62, 0.08)';
                ctx.lineWidth = 0.75;
                studioRoundRect(ctx, tx + 0.375, ty + 0.375, tileSize - 0.75, tileSize - 0.75, radius);
                ctx.stroke();

                // Subtle 1px top highlight inside rounded corners
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(tx + radius, ty + 0.85);
                ctx.lineTo(tx + tileSize - radius, ty + 0.85);
                ctx.stroke();

                // Subtle flash on newly flooded tiles
                const flash = this.flashTimers[idx];
                if (flash > 0) {
                    const alpha = Math.min(0.68, flash * 1.15);
                    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
                    studioRoundRect(ctx, tx, ty, tileSize, tileSize, radius);
                    ctx.fill();
                }
            }
        }

        // Crisp white origin marker ring + center dot on (0, 0)
        const ox = this.boardX + tileSize * 0.5;
        const oy = this.boardY + tileSize * 0.5;
        const ringR = Math.max(4, tileSize * 0.25);
        const dotR = Math.max(1.8, tileSize * 0.095);

        ctx.strokeStyle = 'rgba(42, 54, 62, 0.16)';
        ctx.lineWidth = Math.max(1.2, tileSize * 0.065) + 1.4;
        ctx.beginPath();
        ctx.arc(ox, oy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.lineWidth = Math.max(1.4, tileSize * 0.075);
        ctx.beginPath();
        ctx.arc(ox, oy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ox, oy, dotR, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}
