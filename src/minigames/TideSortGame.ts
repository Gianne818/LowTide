import type { AudioEngine } from '../environment/AudioEngine';

export type TideSortState = 'playing' | 'level_clear';

export interface TideSortStats {
    readonly level: number;
    readonly moves: number;
    readonly score: number;
    readonly canUndo: boolean;
    readonly solvedVials: number;
    readonly totalColors: number;
}

export interface TideSortCallbacks {
    readonly onStats: (stats: TideSortStats) => void;
    readonly onStateChange: (state: TideSortState) => void;
    readonly onScoreUpdated: (score: number, level: number, moves: number) => void;
    readonly onLevelChange?: (currentLevel: number, unlockedLevel: number) => void;
}

const VIAL_CAPACITY = 4;

const TIDE_COLORS = [
    { top: '#8bf5e8', body: '#45cbbd', glow: 'rgba(91,231,213,0.45)' }, // Seafoam
    { top: '#ffe48c', body: '#e5aa2e', glow: 'rgba(245,200,76,0.45)' }, // Sunmote
    { top: '#ffa69e', body: '#dc655b', glow: 'rgba(240,124,112,0.45)' }, // Coral
    { top: '#a6cbff', body: '#5287e0', glow: 'rgba(111,168,255,0.45)' }, // Starlight
    { top: '#d2b8ff', body: '#8e68de', glow: 'rgba(181,150,255,0.45)' }, // Jelly Lilac
    { top: '#f7b483', body: '#cf6d34', glow: 'rgba(227,139,82,0.45)' }, // Terracotta
    { top: '#c4f7c8', body: '#63c474', glow: 'rgba(163,240,181,0.45)' }, // Kelp Mint
    { top: '#ffc2de', body: '#db6c9e', glow: 'rgba(245,158,196,0.45)' }, // Blossom
] as const;

interface VialRect {
    index: number;
    x: number;
    y: number;
    w: number;
    h: number;
}

interface PourAnim {
    fromIdx: number;
    toIdx: number;
    color: number;
    progress: number;
}

interface SortSpark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: string;
    life: number;
    maxLife: number;
}

export class TideSortGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: TideSortCallbacks;

    private active = false;
    private disposed = false;
    private rafId = 0;
    private lastMs = 0;
    private elapsed = 0;

    private cssW = 480;
    private cssH = 420;

    private state: TideSortState = 'playing';
    private level = 1;
    private score = 0;
    private moves = 0;
    private totalColors = 4;

    private initialVials: number[][] = [];
    private vials: number[][] = [];
    private history: number[][][] = [];
    private selectedIdx: number | null = null;
    private vialRects: VialRect[] = [];
    private pourAnim: PourAnim | null = null;
    private sparks: SortSpark[] = [];

    private readonly onPointerDownBound = (e: PointerEvent): void => this.handlePointerDown(e);

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: TideSortCallbacks,
        initialLevel = 1,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('TideSortGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        this.resize();
        this.startLevel(Math.max(1, initialLevel), true);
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
        this.computeLayout();
    }

    public startLevel(levelNum: number, resetScore = false): void {
        if (resetScore) this.score = 0;
        this.level = Math.max(1, levelNum);
        this.moves = 0;
        this.selectedIdx = null;
        this.history = [];
        this.pourAnim = null;
        this.sparks = [];
        this.state = 'playing';

        const colorCount =
            this.level === 1
                ? 4
                : this.level <= 3
                  ? 5
                  : this.level <= 6
                    ? 6
                    : this.level <= 9
                      ? 7
                      : 8;
        this.totalColors = colorCount;
        this.vials = this.generateSolvablePuzzle(colorCount);
        this.initialVials = this.cloneVials(this.vials);
        this.computeLayout();
        this.emitStats();
        this.callbacks.onStateChange('playing');
        this.callbacks.onLevelChange?.(this.level, this.level);
    }

    public nextLevel(): void {
        this.startLevel(this.level + 1, false);
    }

    public restartLevel(): void {
        this.vials = this.cloneVials(this.initialVials);
        this.history = [];
        this.moves = 0;
        this.selectedIdx = null;
        this.pourAnim = null;
        this.state = 'playing';
        this.emitStats();
        this.callbacks.onStateChange('playing');
    }

    public undo(): void {
        if (this.state !== 'playing' || this.history.length === 0) return;
        const prev = this.history.pop();
        if (!prev) return;
        this.vials = prev;
        this.moves = Math.max(0, this.moves - 1);
        this.selectedIdx = null;
        this.audio.playWaterPlop(0.85, 0.1);
        this.emitStats();
    }

    public dispose(): void {
        this.disposed = true;
        this.setActive(false);
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    }

    private cloneVials(src: number[][]): number[][] {
        return src.map((v) => [...v]);
    }

    private generateSolvablePuzzle(colorCount: number): number[][] {
        // Pool of 4 units per color, shuffled cleanly into `colorCount` full vials + 2 empty vials.
        // With 2 empty buffer vials, any permutation of 4-unit vials is solvable;
        // we also ensure no vial starts already completely solved.
        for (let attempt = 0; attempt < 40; attempt++) {
            const pool: number[] = [];
            for (let c = 0; c < colorCount; c++) {
                for (let k = 0; k < VIAL_CAPACITY; k++) pool.push(c);
            }
            for (let i = pool.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const tmp = pool[i];
                pool[i] = pool[j];
                pool[j] = tmp;
            }
            const out: number[][] = [];
            let hasPreSolved = false;
            for (let v = 0; v < colorCount; v++) {
                const slice = pool.slice(v * VIAL_CAPACITY, (v + 1) * VIAL_CAPACITY);
                if (slice.every((c) => c === slice[0])) {
                    hasPreSolved = true;
                    break;
                }
                out.push(slice);
            }
            if (!hasPreSolved) {
                out.push([], []);
                return out;
            }
        }
        // Fallback deterministic mix
        const out: number[][] = Array.from({ length: colorCount }, () => []);
        for (let k = 0; k < VIAL_CAPACITY; k++) {
            for (let c = 0; c < colorCount; c++) {
                out[(c + k) % colorCount].push(c);
            }
        }
        out.push([], []);
        return out;
    }

    private isVialSolved(vial: readonly number[]): boolean {
        return vial.length === VIAL_CAPACITY && vial.every((c) => c === vial[0]);
    }

    private canPour(fromIdx: number, toIdx: number): boolean {
        if (fromIdx === toIdx) return false;
        const from = this.vials[fromIdx];
        const to = this.vials[toIdx];
        if (!from || !to || from.length === 0 || to.length >= VIAL_CAPACITY) return false;
        if (to.length === 0) return true;
        return from[from.length - 1] === to[to.length - 1];
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.state !== 'playing') return;
        if ((e.target as HTMLElement | null)?.closest('button')) return;
        this.audio.init();

        const rect = this.canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;

        const hit = this.vialRects.find(
            (r) => px >= r.x - 10 && px <= r.x + r.w + 10 && py >= r.y - 18 && py <= r.y + r.h + 12,
        );
        if (!hit) {
            this.selectedIdx = null;
            return;
        }

        const idx = hit.index;
        if (this.selectedIdx === null) {
            if (this.vials[idx].length > 0 && !this.isVialSolved(this.vials[idx])) {
                this.selectedIdx = idx;
                this.audio.playWaterPlop(1.18, 0.08);
                navigator.vibrate?.(4);
            }
            return;
        }

        if (this.selectedIdx === idx) {
            this.selectedIdx = null;
            return;
        }

        if (this.canPour(this.selectedIdx, idx)) {
            this.executePour(this.selectedIdx, idx);
            this.selectedIdx = null;
        } else if (this.vials[idx].length > 0 && !this.isVialSolved(this.vials[idx])) {
            this.selectedIdx = idx;
            this.audio.playWaterPlop(1.12, 0.07);
        } else {
            this.selectedIdx = null;
        }
    }

    private executePour(fromIdx: number, toIdx: number): void {
        this.history.push(this.cloneVials(this.vials));
        if (this.history.length > 60) this.history.shift();

        const from = this.vials[fromIdx];
        const to = this.vials[toIdx];
        const color = from[from.length - 1];

        let poured = 0;
        while (from.length > 0 && from[from.length - 1] === color && to.length < VIAL_CAPACITY) {
            to.push(from.pop()!);
            poured += 1;
        }
        if (poured === 0) return;

        this.moves += 1;
        this.pourAnim = { fromIdx, toIdx, color, progress: 0 };
        this.audio.playWaterPlop(0.95 + to.length * 0.08, 0.14);
        navigator.vibrate?.(6);

        if (this.isVialSolved(to)) {
            const targetRect = this.vialRects[toIdx];
            if (targetRect) {
                const col = TIDE_COLORS[color % TIDE_COLORS.length].top;
                for (let i = 0; i < 16; i++) {
                    const ang = Math.random() * Math.PI * 2;
                    const spd = 35 + Math.random() * 90;
                    this.sparks.push({
                        x: targetRect.x + targetRect.w * 0.5,
                        y: targetRect.y + 8,
                        vx: Math.cos(ang) * spd,
                        vy: Math.sin(ang) * spd - 40,
                        color: col,
                        life: 0.65,
                        maxLife: 0.65,
                    });
                }
            }
            this.audio.playGlassKalimbaNote(72 + (color % 8) * 2);
        }

        // Check full puzzle solve
        const allDone = this.vials.every((v) => v.length === 0 || this.isVialSolved(v));
        if (allDone) {
            const levelPts = 100 + this.totalColors * 25 + Math.max(0, 40 - this.moves) * 3;
            this.score += levelPts;
            this.state = 'level_clear';
            this.audio.playMilestoneCue();
            navigator.vibrate?.([10, 20, 12]);
            this.callbacks.onScoreUpdated(this.score, this.level, this.moves);
            this.callbacks.onLevelChange?.(this.level + 1, this.level + 1);
            this.callbacks.onStateChange('level_clear');
        }

        this.emitStats();
    }

    private computeLayout(): void {
        const count = this.vials.length;
        if (count === 0) {
            this.vialRects = [];
            return;
        }
        const topPad = 68;
        const botPad = 24;
        const sidePad = 20;
        const availW = Math.max(160, this.cssW - sidePad * 2);
        const availH = Math.max(160, this.cssH - topPad - botPad);

        const rows = count > 6 || this.cssW < 460 ? 2 : 1;
        const row1Count = rows === 1 ? count : Math.ceil(count / 2);
        const row2Count = rows === 1 ? 0 : count - row1Count;
        const maxPerRow = Math.max(row1Count, row2Count);

        const gapX = Math.min(24, Math.max(10, availW * 0.035));
        const gapY = rows === 2 ? Math.min(34, Math.max(18, availH * 0.08)) : 0;

        const maxVialW = (availW - gapX * (maxPerRow - 1)) / maxPerRow;
        const maxVialH = (availH - gapY * (rows - 1)) / rows;

        const vialH = Math.min(168, Math.max(88, Math.min(maxVialH * 0.88, maxVialW * 2.9)));
        const vialW = Math.min(54, Math.max(30, vialH * 0.34));

        const totalGridH = rows * vialH + (rows - 1) * gapY;
        const startY = topPad + (availH - totalGridH) * 0.5;

        const rects: VialRect[] = [];
        for (let r = 0; r < rows; r++) {
            const n = r === 0 ? row1Count : row2Count;
            const offset = r === 0 ? 0 : row1Count;
            const rowW = n * vialW + (n - 1) * gapX;
            const startX = (this.cssW - rowW) * 0.5;
            const y = startY + r * (vialH + gapY);
            for (let c = 0; c < n; c++) {
                rects.push({
                    index: offset + c,
                    x: startX + c * (vialW + gapX),
                    y,
                    w: vialW,
                    h: vialH,
                });
            }
        }
        this.vialRects = rects;
    }

    private emitStats(): void {
        const solvedVials = this.vials.filter((v) => this.isVialSolved(v)).length;
        this.callbacks.onStats({
            level: this.level,
            moves: this.moves,
            score: this.score,
            canUndo: this.history.length > 0 && this.state === 'playing',
            solvedVials,
            totalColors: this.totalColors,
        });
    }

    private readonly tick = (nowMs: number): void => {
        if (!this.active || this.disposed) return;
        const dt = Math.min(0.033, Math.max(0.001, (nowMs - this.lastMs) / 1000));
        this.lastMs = nowMs;
        this.elapsed += dt;

        if (this.pourAnim) {
            this.pourAnim.progress += dt * 4.5;
            if (this.pourAnim.progress >= 1) this.pourAnim = null;
        }
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.life -= dt;
            if (s.life <= 0) {
                this.sparks.splice(i, 1);
                continue;
            }
            s.x += s.vx * dt;
            s.vy += 180 * dt;
            s.y += s.vy * dt;
        }

        this.render();
        this.rafId = requestAnimationFrame(this.tick);
    };

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        // Deep coastal glass backdrop
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#0d1c29');
        bg.addColorStop(0.6, '#132a3a');
        bg.addColorStop(1, '#1a3a4a');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Pour stream arc animation
        if (this.pourAnim) {
            const fromR = this.vialRects[this.pourAnim.fromIdx];
            const toR = this.vialRects[this.pourAnim.toIdx];
            if (fromR && toR) {
                const col = TIDE_COLORS[this.pourAnim.color % TIDE_COLORS.length];
                const alpha = Math.sin(this.pourAnim.progress * Math.PI);
                ctx.save();
                ctx.globalAlpha = Math.max(0, alpha * 0.9);
                ctx.strokeStyle = col.top;
                ctx.lineWidth = 4;
                ctx.lineCap = 'round';
                ctx.beginPath();
                const sx = fromR.x + fromR.w * 0.5;
                const sy = fromR.y - 6;
                const tx = toR.x + toR.w * 0.5;
                const ty = toR.y + 8;
                ctx.moveTo(sx, sy);
                ctx.quadraticCurveTo((sx + tx) * 0.5, Math.min(sy, ty) - 38, tx, ty);
                ctx.stroke();
                ctx.restore();
            }
        }

        // Draw vials
        for (const r of this.vialRects) {
            const vial = this.vials[r.index] ?? [];
            const selected = this.selectedIdx === r.index;
            const solved = this.isVialSolved(vial);
            const lift = selected ? -12 : 0;
            this.drawVial(ctx, r.x, r.y + lift, r.w, r.h, vial, selected, solved);
        }

        // Completion sparks
        for (const s of this.sparks) {
            const alpha = Math.max(0, s.life / s.maxLife);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(s.x, s.y, 2.6 * alpha, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    private drawVial(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        vial: readonly number[],
        selected: boolean,
        solved: boolean,
    ): void {
        const radius = w * 0.45;
        ctx.save();

        // Soft aura when selected or solved
        if (selected || solved) {
            ctx.shadowColor = solved ? 'rgba(245, 224, 150, 0.55)' : 'rgba(124, 247, 228, 0.55)';
            ctx.shadowBlur = 16;
        }

        // Glass body clip
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, [6, 6, radius, radius]);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fill();
        ctx.clip();

        // Liquid layers (bottom to top)
        const padBottom = 3;
        const liquidZoneH = h - 14 - padBottom;
        const unitH = liquidZoneH / VIAL_CAPACITY;
        for (let i = 0; i < vial.length; i++) {
            const col = TIDE_COLORS[vial[i] % TIDE_COLORS.length];
            const ly = y + h - padBottom - (i + 1) * unitH;
            const grad = ctx.createLinearGradient(x, ly, x, ly + unitH);
            grad.addColorStop(0, col.top);
            grad.addColorStop(1, col.body);
            ctx.fillStyle = grad;
            ctx.fillRect(x, ly, w, unitH + 1);

            // Subtle liquid meniscus on top layer
            if (i === vial.length - 1) {
                const wave = Math.sin(this.elapsed * 3 + x * 0.05) * 1.4;
                ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
                ctx.beginPath();
                ctx.ellipse(x + w * 0.5, ly + 1 + wave * 0.4, w * 0.42, 2.5, 0, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Glass specular streak
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(x + 4, y + 6, Math.max(3, w * 0.14), h - 18);
        ctx.restore();

        // Glass rim outline
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, [6, 6, radius, radius]);
        ctx.strokeStyle = selected
            ? 'rgba(124, 247, 228, 0.92)'
            : solved
              ? 'rgba(245, 218, 130, 0.82)'
              : 'rgba(220, 240, 255, 0.34)';
        ctx.lineWidth = selected || solved ? 2.2 : 1.5;
        ctx.stroke();

        // Vial lip at top
        ctx.beginPath();
        ctx.roundRect(x - 3, y - 3, w + 6, 6, 3);
        ctx.fillStyle = 'rgba(220, 242, 255, 0.22)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 242, 255, 0.42)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.restore();
    }
}
