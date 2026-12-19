import type { AudioEngine } from '../environment/AudioEngine';
import type { SoloCanvasGame, SoloGameCallbacks, SoloGameState } from './soloTypes';

interface ShapeDef {
    readonly cells: readonly (readonly [number, number])[];
    readonly color: string;
    readonly colorHi: string;
}

const SHAPES: readonly ShapeDef[] = [
    { cells: [[0, 0]], color: '#e9c983', colorHi: '#fff0bd' },
    { cells: [[0, 0], [0, 1]], color: '#58d9c8', colorHi: '#a4f7eb' },
    { cells: [[0, 0], [1, 0]], color: '#58d9c8', colorHi: '#a4f7eb' },
    { cells: [[0, 0], [0, 1], [0, 2]], color: '#639cf5', colorHi: '#adcfff' },
    { cells: [[0, 0], [1, 0], [2, 0]], color: '#639cf5', colorHi: '#adcfff' },
    { cells: [[0, 0], [0, 1], [0, 2], [0, 3]], color: '#8a92e8', colorHi: '#c5caff' },
    { cells: [[0, 0], [1, 0], [2, 0], [3, 0]], color: '#8a92e8', colorHi: '#c5caff' },
    { cells: [[0, 0], [0, 1], [1, 0], [1, 1]], color: '#f2c14e', colorHi: '#ffe79e' },
    { cells: [[0, 0], [1, 0], [1, 1]], color: '#e8a87c', colorHi: '#ffd6ba' },
    { cells: [[0, 0], [0, 1], [1, 0]], color: '#e8a87c', colorHi: '#ffd6ba' },
    { cells: [[0, 0], [0, 1], [0, 2], [1, 1]], color: '#f08c9d', colorHi: '#ffc2cc' },
    { cells: [[0, 0], [1, 0], [2, 0], [2, 1]], color: '#e06e62', colorHi: '#ffa89e' },
    { cells: [[0, 0], [0, 1], [1, 1], [1, 2]], color: '#6fd99f', colorHi: '#b5f7d2' },
    {
        cells: [
            [0, 0], [0, 1], [0, 2],
            [1, 0], [1, 1], [1, 2],
        ],
        color: '#a682eb',
        colorHi: '#d4bfff',
    },
    {
        cells: [
            [0, 0], [0, 1], [0, 2],
            [1, 0], [1, 1], [1, 2],
            [2, 0], [2, 1], [2, 2],
        ],
        color: '#f29f66',
        colorHi: '#ffd0ad',
    },
];

interface TraySlot {
    shape: ShapeDef;
    w: number;
    h: number;
    used: boolean;
}

interface ClearFlash {
    kind: 'row' | 'col';
    index: number;
    life: number;
    maxLife: number;
}

interface Spark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    color: string;
    life: number;
    maxLife: number;
}

const BOARD = 8;

function shapeDims(shape: ShapeDef): { w: number; h: number } {
    let maxR = 0;
    let maxC = 0;
    for (const [r, c] of shape.cells) {
        if (r > maxR) maxR = r;
        if (c > maxC) maxC = c;
    }
    return { w: maxC + 1, h: maxR + 1 };
}

function roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
): void {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
}

export class DriftFitGame implements SoloCanvasGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: SoloGameCallbacks;

    private active = false;
    private disposed = false;
    private rafId = 0;
    private lastMs = 0;

    private cssW = 480;
    private cssH = 440;
    private boardX = 0;
    private boardY = 0;
    private boardPx = 260;
    private cell = 32;
    private trayY = 330;
    private trayH = 88;
    private traySlotW = 120;
    private trayStartX = 40;

    private state: SoloGameState = 'ready';
    private grid: (ShapeDef | null)[] = new Array<ShapeDef | null>(BOARD * BOARD).fill(null);
    private tray: (TraySlot | null)[] = [null, null, null];
    private flashes: ClearFlash[] = [];
    private sparks: Spark[] = [];

    private score = 0;
    private linesCleared = 0;
    private combo = 0;
    private bestCombo = 0;
    private gameOverPending = false;
    private gameOverDelay = 0;

    private selectedIdx: number | null = null;
    private draggingIdx: number | null = null;
    private dragX = 0;
    private dragY = 0;
    private dragPointerType = 'mouse';
    private hoverRow = -1;
    private hoverCol = -1;

    private readonly onPointerDownBound = (e: PointerEvent): void => this.handlePointerDown(e);
    private readonly onPointerMoveBound = (e: PointerEvent): void => this.handlePointerMove(e);
    private readonly onPointerUpBound = (e: PointerEvent): void => this.handlePointerUp(e);

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: SoloGameCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('DriftFitGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        window.addEventListener('pointermove', this.onPointerMoveBound);
        window.addEventListener('pointerup', this.onPointerUpBound);
        window.addEventListener('pointercancel', this.onPointerUpBound);

        this.resize();
        this.seedPreview();
        this.emitSnapshot();
    }

    public getState(): SoloGameState {
        return this.state;
    }

    public setActive(next: boolean): void {
        if (this.disposed) return;
        this.active = next;
        if (next) {
            this.resize();
            this.lastMs = performance.now();
            if (!this.rafId) this.rafId = requestAnimationFrame(this.tick);
            this.emitSnapshot();
        } else {
            this.draggingIdx = null;
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = 0;
            }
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

        const topPad = 56;
        const bottomPad = 14;
        const sidePad = 16;
        this.trayH = Math.max(76, Math.min(104, h * 0.22));
        const availW = Math.max(160, w - sidePad * 2);
        const availH = Math.max(160, h - topPad - bottomPad - this.trayH - 12);
        this.boardPx = Math.min(availW, availH, 360);
        this.cell = this.boardPx / BOARD;
        this.boardX = (w - this.boardPx) * 0.5;
        this.boardY = topPad + Math.max(0, (availH - this.boardPx) * 0.5);
        this.trayY = this.boardY + this.boardPx + 12;
        this.traySlotW = Math.min(126, (Math.max(this.boardPx, 280) + 12) / 3);
        this.trayStartX = (w - this.traySlotW * 3) * 0.5;
    }

    public startRun(): void {
        this.grid.fill(null);
        this.flashes = [];
        this.sparks = [];
        this.score = 0;
        this.linesCleared = 0;
        this.combo = 0;
        this.bestCombo = 0;
        this.selectedIdx = null;
        this.draggingIdx = null;
        this.hoverRow = -1;
        this.hoverCol = -1;
        this.gameOverPending = false;
        this.gameOverDelay = 0;
        this.state = 'playing';
        this.dealFreshTray();
        this.emitSnapshot();
    }

    public handleKeyDown(code: string): boolean {
        if (this.state !== 'playing' && (code === 'Space' || code === 'Enter')) {
            this.audio.init();
            this.startRun();
            return true;
        }
        return false;
    }

    public dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.setActive(false);
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
        window.removeEventListener('pointermove', this.onPointerMoveBound);
        window.removeEventListener('pointerup', this.onPointerUpBound);
        window.removeEventListener('pointercancel', this.onPointerUpBound);
    }

    private seedPreview(): void {
        this.grid.fill(null);
        const demo: [number, number, number][] = [
            [2, 2, 1], [2, 3, 1], [2, 4, 1],
            [3, 2, 7], [3, 3, 7], [4, 2, 7], [4, 3, 7],
            [5, 4, 8], [5, 5, 8], [6, 4, 8],
        ];
        for (const [r, c, si] of demo) {
            this.grid[r * BOARD + c] = SHAPES[si]!;
        }
        this.dealFreshTray();
    }

    private dealFreshTray(): void {
        const next: TraySlot[] = [];
        for (let i = 0; i < 3; i++) {
            const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)]!;
            const { w, h } = shapeDims(shape);
            next.push({ shape, w, h, used: false });
        }
        // Fairness pass: ensure at least 1 piece in fresh tray fits if any smaller piece fits
        if (!next.some((s) => this.canFitAnywhere(s.shape))) {
            const fitting = SHAPES.filter((sh) => this.canFitAnywhere(sh));
            if (fitting.length > 0) {
                const chosen = fitting[Math.floor(Math.random() * fitting.length)]!;
                const { w, h } = shapeDims(chosen);
                next[1] = { shape: chosen, w, h, used: false };
            }
        }
        this.tray = next;
    }

    private canFitAnywhere(shape: ShapeDef): boolean {
        for (let r = 0; r < BOARD; r++) {
            for (let c = 0; c < BOARD; c++) {
                if (this.canPlace(shape, r, c)) return true;
            }
        }
        return false;
    }

    private canPlace(shape: ShapeDef, row: number, col: number): boolean {
        for (const [dr, dc] of shape.cells) {
            const nr = row + dr;
            const nc = col + dc;
            if (nr < 0 || nr >= BOARD || nc < 0 || nc >= BOARD) return false;
            if (this.grid[nr * BOARD + nc] !== null) return false;
        }
        return true;
    }

    private hitTrayIndex(lx: number, ly: number): number | null {
        if (ly < this.trayY - 6 || ly > this.trayY + this.trayH + 6) return null;
        for (let i = 0; i < 3; i++) {
            const slot = this.tray[i];
            if (!slot || slot.used) continue;
            const sx = this.trayStartX + i * this.traySlotW;
            if (lx >= sx && lx <= sx + this.traySlotW) return i;
        }
        return null;
    }

    private computeSnapCell(slot: TraySlot, lx: number, ly: number, isTouch: boolean): [number, number] {
        const lift = isTouch ? this.cell * 1.9 : 0;
        const centerCol = (lx - this.boardX) / this.cell - slot.w * 0.5;
        const centerRow = (ly - lift - this.boardY) / this.cell - slot.h * 0.5;
        return [Math.round(centerRow), Math.round(centerCol)];
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.state !== 'playing' || this.gameOverPending) return;
        if ((e.target as HTMLElement | null)?.closest('button')) return;
        const rect = this.canvas.getBoundingClientRect();
        const lx = e.clientX - rect.left;
        const ly = e.clientY - rect.top;

        const trayHit = this.hitTrayIndex(lx, ly);
        if (trayHit !== null) {
            e.preventDefault();
            this.audio.init();
            this.draggingIdx = trayHit;
            this.selectedIdx = trayHit;
            this.dragPointerType = e.pointerType;
            this.dragX = lx;
            this.dragY = ly;
            const slot = this.tray[trayHit]!;
            const [r, c] = this.computeSnapCell(slot, lx, ly, e.pointerType === 'touch');
            this.hoverRow = r;
            this.hoverCol = c;
            return;
        }

        // Click-to-place fallback when a tray piece is selected
        if (this.selectedIdx !== null) {
            const slot = this.tray[this.selectedIdx];
            if (slot && !slot.used) {
                const [r, c] = this.computeSnapCell(slot, lx, ly, false);
                if (this.canPlace(slot.shape, r, c)) {
                    this.audio.init();
                    this.placePiece(this.selectedIdx, r, c);
                }
            }
        }
    }

    private handlePointerMove(e: PointerEvent): void {
        if (!this.active || this.state !== 'playing') return;
        const rect = this.canvas.getBoundingClientRect();
        const lx = e.clientX - rect.left;
        const ly = e.clientY - rect.top;
        if (this.draggingIdx !== null) {
            const slot = this.tray[this.draggingIdx];
            if (!slot) return;
            this.dragX = lx;
            this.dragY = ly;
            const [r, c] = this.computeSnapCell(slot, lx, ly, this.dragPointerType === 'touch');
            this.hoverRow = r;
            this.hoverCol = c;
        } else if (this.selectedIdx !== null) {
            const slot = this.tray[this.selectedIdx];
            if (slot && !slot.used) {
                const [r, c] = this.computeSnapCell(slot, lx, ly, false);
                this.hoverRow = r;
                this.hoverCol = c;
            }
        }
    }

    private handlePointerUp(e: PointerEvent): void {
        if (this.draggingIdx === null) return;
        const idx = this.draggingIdx;
        const slot = this.tray[idx];
        const rect = this.canvas.getBoundingClientRect();
        const lx = e.clientX - rect.left;
        const ly = e.clientY - rect.top;
        this.draggingIdx = null;
        if (!this.active || !slot || slot.used) return;
        const [r, c] = this.computeSnapCell(slot, lx, ly, this.dragPointerType === 'touch');
        if (this.canPlace(slot.shape, r, c)) {
            this.placePiece(idx, r, c);
        }
    }

    private placePiece(slotIdx: number, row: number, col: number): void {
        const slot = this.tray[slotIdx];
        if (!slot || slot.used) return;
        for (const [dr, dc] of slot.shape.cells) {
            this.grid[(row + dr) * BOARD + (col + dc)] = slot.shape;
        }
        slot.used = true;
        this.selectedIdx = null;
        this.hoverRow = -1;
        this.hoverCol = -1;

        this.score += slot.shape.cells.length * 4;
        this.audio.playWaterPlop(1.1, 0.12);
        navigator.vibrate?.(5);

        // Find completed rows & columns simultaneously
        const fullRows: number[] = [];
        const fullCols: number[] = [];
        for (let r = 0; r < BOARD; r++) {
            let full = true;
            for (let c = 0; c < BOARD; c++) {
                if (this.grid[r * BOARD + c] === null) {
                    full = false;
                    break;
                }
            }
            if (full) fullRows.push(r);
        }
        for (let c = 0; c < BOARD; c++) {
            let full = true;
            for (let r = 0; r < BOARD; r++) {
                if (this.grid[r * BOARD + c] === null) {
                    full = false;
                    break;
                }
            }
            if (full) fullCols.push(c);
        }

        const totalLines = fullRows.length + fullCols.length;
        if (totalLines > 0) {
            this.combo += 1;
            if (this.combo > this.bestCombo) this.bestCombo = this.combo;
            this.linesCleared += totalLines;
            this.score += totalLines * 45 + (totalLines > 1 ? totalLines * 25 : 0) + (this.combo - 1) * 20;

            for (const r of fullRows) {
                this.flashes.push({ kind: 'row', index: r, life: 0, maxLife: 0.34 });
                for (let c = 0; c < BOARD; c++) {
                    const prev = this.grid[r * BOARD + c];
                    if (prev) this.spawnCellSparks(r, c, prev.colorHi);
                    this.grid[r * BOARD + c] = null;
                }
            }
            for (const c of fullCols) {
                this.flashes.push({ kind: 'col', index: c, life: 0, maxLife: 0.34 });
                for (let r = 0; r < BOARD; r++) {
                    const prev = this.grid[r * BOARD + c];
                    if (prev) this.spawnCellSparks(r, c, prev.colorHi);
                    this.grid[r * BOARD + c] = null;
                }
            }
            this.audio.playGlassKalimbaNote(Math.min(88, 64 + totalLines * 4 + this.combo * 2));
            navigator.vibrate?.([8, 18, 8]);
        } else {
            this.combo = 0;
        }

        if (this.tray.every((s) => !s || s.used)) {
            this.dealFreshTray();
        }

        this.emitSnapshot();

        const hasMove = this.tray.some((s) => s && !s.used && this.canFitAnywhere(s.shape));
        if (!hasMove) {
            this.gameOverPending = true;
            this.gameOverDelay = 0.65;
        }
    }

    private spawnCellSparks(r: number, c: number, color: string): void {
        const cx = this.boardX + (c + 0.5) * this.cell;
        const cy = this.boardY + (r + 0.5) * this.cell;
        for (let i = 0; i < 4; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 25 + Math.random() * 65;
            this.sparks.push({
                x: cx,
                y: cy,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 2 + Math.random() * 2,
                color,
                life: 0,
                maxLife: 0.32 + Math.random() * 0.18,
            });
        }
    }

    private emitSnapshot(): void {
        this.callbacks.onSnapshot({
            state: this.state,
            score: this.score,
            primaryStatLabel: 'Lines',
            primaryStatValue: String(this.linesCleared),
            secondaryStatLabel: this.combo >= 2 ? `×${this.combo}` : undefined,
            secondaryStatValue: this.combo >= 2 ? 'Combo' : undefined,
            actionLabel: null,
            overMetricALabel: 'Lines',
            overMetricAValue: String(this.linesCleared),
            overMetricBLabel: 'Best Combo',
            overMetricBValue: String(this.bestCombo),
        });
    }

    private readonly tick = (nowMs: number): void => {
        if (!this.active || this.disposed) {
            this.rafId = 0;
            return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastMs) * 0.001));
        this.lastMs = nowMs;

        for (let i = this.flashes.length - 1; i >= 0; i--) {
            this.flashes[i]!.life += dt;
            if (this.flashes[i]!.life >= this.flashes[i]!.maxLife) this.flashes.splice(i, 1);
        }
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i]!;
            s.life += dt;
            if (s.life >= s.maxLife) {
                this.sparks.splice(i, 1);
                continue;
            }
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.vx *= 0.92;
            s.vy *= 0.92;
        }
        if (this.gameOverPending) {
            this.gameOverDelay -= dt;
            if (this.gameOverDelay <= 0) {
                this.gameOverPending = false;
                this.state = 'gameover';
                this.audio.playWaterPlop(0.68, 0.2);
                this.emitSnapshot();
                this.callbacks.onGameOver({
                    score: this.score,
                    metricA: this.linesCleared,
                    metricB: this.bestCombo,
                    overMetricALabel: 'Lines',
                    overMetricAValue: String(this.linesCleared),
                    overMetricBLabel: 'Best Combo',
                    overMetricBValue: String(this.bestCombo),
                });
            }
        }

        this.render();
        this.rafId = requestAnimationFrame(this.tick);
    };

    private drawBlock(x: number, y: number, size: number, shape: ShapeDef, alpha = 1): void {
        const ctx = this.ctx;
        const pad = Math.max(1.5, size * 0.06);
        const s = size - pad * 2;
        ctx.save();
        ctx.globalAlpha = alpha;
        const grad = ctx.createLinearGradient(x + pad, y + pad, x + pad, y + pad + s);
        grad.addColorStop(0, shape.colorHi);
        grad.addColorStop(1, shape.color);
        roundRect(ctx, x + pad, y + pad, s, s, Math.max(3, s * 0.22));
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
    }

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#0e1f2d');
        bg.addColorStop(0.6, '#152b3b');
        bg.addColorStop(1, '#0d1c27');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Board frame
        roundRect(ctx, this.boardX - 6, this.boardY - 6, this.boardPx + 12, this.boardPx + 12, 14);
        ctx.fillStyle = 'rgba(8, 17, 25, 0.86)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(233, 201, 131, 0.24)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Compute preview clear highlights
        const activeIdx = this.draggingIdx ?? this.selectedIdx;
        const activeSlot = activeIdx !== null ? this.tray[activeIdx] : null;
        const validPreview = Boolean(
            activeSlot &&
                !activeSlot.used &&
                this.hoverRow >= -1 &&
                this.hoverCol >= -1 &&
                this.canPlace(activeSlot.shape, this.hoverRow, this.hoverCol),
        );
        const clearRows = new Set<number>();
        const clearCols = new Set<number>();
        if (validPreview && activeSlot) {
            const occ = new Set<number>();
            for (const [dr, dc] of activeSlot.shape.cells) {
                occ.add((this.hoverRow + dr) * BOARD + (this.hoverCol + dc));
            }
            for (let r = 0; r < BOARD; r++) {
                let full = true;
                for (let c = 0; c < BOARD; c++) {
                    if (this.grid[r * BOARD + c] === null && !occ.has(r * BOARD + c)) {
                        full = false;
                        break;
                    }
                }
                if (full) clearRows.add(r);
            }
            for (let c = 0; c < BOARD; c++) {
                let full = true;
                for (let r = 0; r < BOARD; r++) {
                    if (this.grid[r * BOARD + c] === null && !occ.has(r * BOARD + c)) {
                        full = false;
                        break;
                    }
                }
                if (full) clearCols.add(c);
            }
        }

        // Empty cells + placed blocks
        for (let r = 0; r < BOARD; r++) {
            for (let c = 0; c < BOARD; c++) {
                const x = this.boardX + c * this.cell;
                const y = this.boardY + r * this.cell;
                roundRect(ctx, x + 1.5, y + 1.5, this.cell - 3, this.cell - 3, 5);
                ctx.fillStyle =
                    clearRows.has(r) || clearCols.has(c)
                        ? 'rgba(245, 200, 76, 0.28)'
                        : 'rgba(255, 255, 255, 0.05)';
                ctx.fill();

                const placed = this.grid[r * BOARD + c];
                if (placed) {
                    this.drawBlock(
                        x,
                        y,
                        this.cell,
                        placed,
                        clearRows.has(r) || clearCols.has(c) ? 0.78 : 1,
                    );
                }
            }
        }

        // Ghost preview
        if (validPreview && activeSlot) {
            for (const [dr, dc] of activeSlot.shape.cells) {
                this.drawBlock(
                    this.boardX + (this.hoverCol + dc) * this.cell,
                    this.boardY + (this.hoverRow + dr) * this.cell,
                    this.cell,
                    activeSlot.shape,
                    0.48,
                );
            }
        }

        // Clear line light sweep
        for (const f of this.flashes) {
            const a = Math.max(0, 1 - f.life / f.maxLife);
            ctx.fillStyle = `rgba(255, 240, 185, ${(a * 0.55).toFixed(3)})`;
            if (f.kind === 'row') {
                roundRect(ctx, this.boardX, this.boardY + f.index * this.cell, this.boardPx, this.cell, 6);
            } else {
                roundRect(ctx, this.boardX + f.index * this.cell, this.boardY, this.cell, this.boardPx, 6);
            }
            ctx.fill();
        }

        // Tray dock
        roundRect(ctx, this.trayStartX - 6, this.trayY, this.traySlotW * 3 + 12, this.trayH, 14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.lineWidth = 1;
        ctx.stroke();

        for (let i = 0; i < 3; i++) {
            const slot = this.tray[i];
            if (!slot || slot.used) continue;
            if (this.draggingIdx === i) continue;

            const sx = this.trayStartX + i * this.traySlotW;
            const fitCell = Math.min(22, (this.traySlotW - 22) / slot.w, (this.trayH - 22) / slot.h);
            const ox = sx + (this.traySlotW - slot.w * fitCell) * 0.5;
            const oy = this.trayY + (this.trayH - slot.h * fitCell) * 0.5;
            const fits = this.canFitAnywhere(slot.shape);

            if (this.selectedIdx === i) {
                roundRect(ctx, sx + 4, this.trayY + 4, this.traySlotW - 8, this.trayH - 8, 10);
                ctx.fillStyle = 'rgba(233, 201, 131, 0.14)';
                ctx.fill();
                ctx.strokeStyle = 'rgba(233, 201, 131, 0.45)';
                ctx.stroke();
            }

            for (const [dr, dc] of slot.shape.cells) {
                this.drawBlock(ox + dc * fitCell, oy + dr * fitCell, fitCell, slot.shape, fits ? 1 : 0.34);
            }
        }

        // Dragged floating piece (lifted above thumb on touch)
        if (this.draggingIdx !== null) {
            const slot = this.tray[this.draggingIdx];
            if (slot && !slot.used) {
                const lift = this.dragPointerType === 'touch' ? this.cell * 1.9 : 0;
                const drawCell = this.cell * 0.96;
                const ox = this.dragX - (slot.w * drawCell) * 0.5;
                const oy = this.dragY - lift - (slot.h * drawCell) * 0.5;
                for (const [dr, dc] of slot.shape.cells) {
                    this.drawBlock(ox + dc * drawCell, oy + dr * drawCell, drawCell, slot.shape, 0.92);
                }
            }
        }

        // Sparks
        for (const sp of this.sparks) {
            const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = sp.color;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.r * alpha, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }
}
