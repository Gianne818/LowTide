import type { AudioEngine } from '../environment/AudioEngine';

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
    { name: 'Seafoam', hex: '#58d9c8', light: '#8ef2e4' },
    { name: 'Sunmote', hex: '#f2c14e', light: '#ffe18c' },
    { name: 'Coral', hex: '#e66e63', light: '#ff9d94' },
    { name: 'Starlight', hex: '#639cf5', light: '#9bc4ff' },
    { name: 'Lilac', hex: '#a682eb', light: '#ccb2ff' },
    { name: 'Sand', hex: '#dfd0b4', light: '#f5ead6' },
] as const;

const GRID_SIZE = 12;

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

        const pad = 16;
        this.boardPx = Math.max(140, Math.min(w - pad * 2, h - pad * 2));
        this.boardX = (w - this.boardPx) * 0.5;
        this.boardY = (h - this.boardPx) * 0.5;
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
        const cellSize = this.boardPx / GRID_SIZE;
        const c = Math.floor(px / cellSize);
        const r = Math.floor(py / cellSize);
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

        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#0f1c28');
        bg.addColorStop(1, '#182e3e');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Outer glass mosaic frame
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(this.boardX - 5, this.boardY - 5, this.boardPx + 10, this.boardPx + 10, 14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Clip inside rounded mosaic
        ctx.beginPath();
        ctx.roundRect(this.boardX, this.boardY, this.boardPx, this.boardPx, 10);
        ctx.clip();

        const cell = this.boardPx / GRID_SIZE;
        for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
                const idx = r * GRID_SIZE + c;
                const col = FLOOD_PALETTE[this.grid[idx] % FLOOD_PALETTE.length];
                const tx = this.boardX + c * cell;
                const ty = this.boardY + r * cell;
                ctx.fillStyle = col.hex;
                ctx.fillRect(tx, ty, cell + 0.6, cell + 0.6);

                // Subtle top-left gloss on each mosaic tile
                ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
                ctx.fillRect(tx + 1, ty + 1, cell - 2, Math.max(2, cell * 0.16));

                // Capture flash ripple
                const flash = this.flashTimers[idx];
                if (flash > 0) {
                    ctx.fillStyle = `rgba(255, 255, 255, ${(flash * 1.1).toFixed(3)})`;
                    ctx.fillRect(tx, ty, cell, cell);
                }
            }
        }

        // Origin marker dot at top-left tile so player always sees flood start
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.beginPath();
        ctx.arc(this.boardX + cell * 0.5, this.boardY + cell * 0.5, Math.max(3, cell * 0.16), 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}
