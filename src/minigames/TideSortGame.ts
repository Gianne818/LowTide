import type { AudioEngine } from '../environment/AudioEngine';
import {
    TACTILE_PALETTE,
    drawMinimalBackdrop,
    drawTactileTray,
    studioRoundRect,
} from './studioCraft';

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
    { top: '#5BC9B9', body: '#3FB8A8', glow: 'rgba(63,184,168,0.3)' }, // Seafoam
    { top: '#F7CE68', body: '#F2BC42', glow: 'rgba(242,188,66,0.3)' }, // Saffron
    { top: '#F28B80', body: '#EC6F63', glow: 'rgba(236,111,99,0.3)' }, // Coral
    { top: '#6AA4EB', body: '#4B8CE0', glow: 'rgba(75,140,224,0.3)' }, // Cerulean
    { top: '#A88CE2', body: '#9372D8', glow: 'rgba(147,114,216,0.3)' }, // Lavender
    { top: '#ED9C6B', body: '#E4824A', glow: 'rgba(228,130,74,0.3)' }, // Terracotta
    { top: '#7AC889', body: '#5EB870', glow: 'rgba(94,184,112,0.3)' }, // Sage
    { top: '#EE91B8', body: '#E676A4', glow: 'rgba(230,118,164,0.3)' }, // Rose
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
    kind: 'dot' | 'diamond';
    size: number;
    rot: number;
}

interface BottleMetrics {
    neckW: number;
    neckX: number;
    neckR: number;
    lipH: number;
    neckBottomY: number;
    shoulderY: number;
    baseR: number;
    liquidTopLimit: number;
    liquidBottomY: number;
    unitH: number;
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
    private corkProgress: number[] = [];
    private corkVel: number[] = [];
    private corkSealedSparked: boolean[] = [];
    private vialLift: number[] = [];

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
        this.resetVisualStates();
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
        this.resetVisualStates();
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
        this.resetCorkStates();
        this.vialLift = this.vials.map(() => 0);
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

    private resetCorkStates(): void {
        this.corkProgress = this.vials.map(() => 0);
        this.corkVel = this.vials.map(() => 0);
        this.corkSealedSparked = this.vials.map(() => false);
    }

    private resetVisualStates(): void {
        this.resetCorkStates();
        this.vialLift = this.vials.map(() => 0);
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
                        color: i % 3 === 0 ? TIDE_COLORS[color % TIDE_COLORS.length].body : col,
                        life: 0.65,
                        maxLife: 0.65,
                        kind: i % 3 === 0 ? 'diamond' : 'dot',
                        size: i % 3 === 0 ? 4.4 : 3.0,
                        rot: Math.random() * Math.PI,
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

        // Smooth lift & cork stopper spring overshoot per vial
        for (let i = 0; i < this.vials.length; i++) {
            const targetLift = this.selectedIdx === i ? -18 : 0;
            const curLift = this.vialLift[i] ?? 0;
            const liftLerp = 1 - Math.exp(-16 * dt);
            this.vialLift[i] = curLift + (targetLift - curLift) * liftLerp;
            if (Math.abs(targetLift - this.vialLift[i]) < 0.08) this.vialLift[i] = targetLift;

            const solved = this.isVialSolved(this.vials[i]);
            if (solved) {
                const pos = this.corkProgress[i] ?? 0;
                const vel = this.corkVel[i] ?? 0;
                const k = 185;
                const damping = 12.5;
                const acc = k * (1 - pos) - damping * vel;
                const nextVel = vel + acc * dt;
                const nextPos = Math.max(0, Math.min(1.22, pos + nextVel * dt));
                this.corkVel[i] = nextVel;
                this.corkProgress[i] = nextPos;

                if (nextPos >= 0.96 && !this.corkSealedSparked[i]) {
                    this.corkSealedSparked[i] = true;
                    const r = this.vialRects[i];
                    if (r) {
                        const sparkCount = 5;
                        const cx = r.x + r.w * 0.5;
                        const cy = r.y + (this.vialLift[i] ?? 0) - 2;
                        const vialColor = this.vials[i][0] ?? 0;
                        const palette = TIDE_COLORS[vialColor % TIDE_COLORS.length];
                        for (let s = 0; s < sparkCount; s++) {
                            const frac = sparkCount > 1 ? s / (sparkCount - 1) : 0.5;
                            const ang = -Math.PI * (0.88 - frac * 0.76) + (Math.random() - 0.5) * 0.2;
                            const spd = 28 + Math.random() * 44;
                            this.sparks.push({
                                x: cx + (Math.random() - 0.5) * r.w * 0.45,
                                y: cy,
                                vx: Math.cos(ang) * spd,
                                vy: Math.sin(ang) * spd - 14,
                                color: s % 2 === 0 ? TACTILE_PALETTE.accentGold : palette.top,
                                life: 0.58,
                                maxLife: 0.58,
                                kind: s % 2 === 0 ? 'diamond' : 'dot',
                                size: s % 2 === 0 ? 4.6 + Math.random() * 1.6 : 3.0 + Math.random() * 1.2,
                                rot: Math.random() * Math.PI * 0.5,
                            });
                        }
                    }
                }
            } else {
                this.corkProgress[i] = 0;
                this.corkVel[i] = 0;
                this.corkSealedSparked[i] = false;
            }
        }

        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.life -= dt;
            if (s.life <= 0) {
                this.sparks.splice(i, 1);
                continue;
            }
            s.x += s.vx * dt;
            s.vy += (s.kind === 'diamond' ? 110 : 180) * dt;
            s.y += s.vy * dt;
            if (s.kind === 'diamond') s.rot += dt * 3.0;
        }

        this.render();
        this.rafId = requestAnimationFrame(this.tick);
    };

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        // Pure sunlit matte alabaster backdrop
        drawMinimalBackdrop(ctx, w, h, 'alabaster');

        // Minimalist pale-birch floating shelves + grounded bottle contact shadows
        this.drawApothecaryShelves(ctx, w);

        // Pour stream arc animation (behind bottle rims so it pours cleanly into lip)
        if (this.pourAnim) {
            this.drawPourStream(ctx, this.pourAnim);
        }

        // Draw sculpted minimalist glass vials
        for (const r of this.vialRects) {
            const vial = this.vials[r.index] ?? [];
            const selected = this.selectedIdx === r.index;
            const lift = this.vialLift[r.index] ?? (selected ? -18 : 0);
            const corkP = this.corkProgress[r.index] ?? 0;
            this.drawVial(ctx, r.x, r.y + lift, r.w, r.h, vial, selected, r.index, corkP);
        }

        // Clean geometric confetti circles & diamonds
        ctx.save();
        for (const s of this.sparks) {
            const alpha = Math.max(0, s.life / s.maxLife);
            ctx.globalAlpha = alpha;
            if (s.kind === 'diamond') {
                this.drawDiamondConfetti(ctx, s.x, s.y, s.size * (0.45 + 0.55 * alpha), s.color, s.rot);
            } else {
                ctx.fillStyle = s.color;
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    private drawApothecaryShelves(ctx: CanvasRenderingContext2D, canvasW: number): void {
        if (this.vialRects.length === 0) return;

        // Group vials into shelf rows by Y position
        const rows: VialRect[][] = [];
        for (const r of this.vialRects) {
            let group = rows.find((g) => Math.abs(g[0].y - r.y) <= 2);
            if (!group) {
                group = [];
                rows.push(group);
            }
            group.push(r);
        }

        for (const row of rows) {
            let minX = Infinity;
            let maxX = -Infinity;
            let bottomY = -Infinity;
            let totalW = 0;
            for (const r of row) {
                if (r.x < minX) minX = r.x;
                if (r.x + r.w > maxX) maxX = r.x + r.w;
                if (r.y + r.h > bottomY) bottomY = r.y + r.h;
                totalW += r.w;
            }
            const avgW = totalW / row.length;
            const overhang = Math.max(18, avgW * 0.52);
            const sx = Math.max(10, minX - overhang);
            const ex = Math.min(canvasW - 10, maxX + overhang);
            const sw = ex - sx;
            const plankH = 11;
            const sy = bottomY - 2;

            ctx.save();

            // Clean sculpted rounded matte pale-birch shelf (zero woodgrain, zero brackets)
            drawTactileTray(ctx, sx, sy, sw, plankH, 5.5, {
                fill: '#E8DFCE',
                lipColor: '#CFC0A6',
                borderColor: 'rgba(42, 54, 62, 0.08)',
                lipDepth: 3.5,
                shadowOffsetY: 6,
            });

            // Soft oval contact shadow grounded directly under every bottle (shrinks & softens as it lifts)
            for (const r of row) {
                const lift = this.vialLift[r.index] ?? (this.selectedIdx === r.index ? -18 : 0);
                const liftFrac = Math.max(0, Math.min(1, -lift / 18));
                const cx = r.x + r.w * 0.5;
                const cy = sy + 2.8;
                const baseRx = r.w * (0.43 - liftFrac * 0.12);
                const baseRy = 3.1 - liftFrac * 0.9;

                ctx.fillStyle = `rgba(42, 54, 62, ${0.09 - liftFrac * 0.045})`;
                ctx.beginPath();
                ctx.ellipse(cx, cy, baseRx * 1.15, baseRy * 1.25, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = `rgba(42, 54, 62, ${0.14 - liftFrac * 0.08})`;
                ctx.beginPath();
                ctx.ellipse(cx, cy - 0.2, baseRx * 0.8, baseRy * 0.72, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();
        }
    }

    private drawPourStream(ctx: CanvasRenderingContext2D, anim: PourAnim): void {
        const fromR = this.vialRects[anim.fromIdx];
        const toR = this.vialRects[anim.toIdx];
        if (!fromR || !toR) return;

        const col = TIDE_COLORS[anim.color % TIDE_COLORS.length];
        const p = Math.max(0, Math.min(1, anim.progress));
        const alpha = Math.sin(p * Math.PI);
        if (alpha <= 0.02) return;

        const sx = fromR.x + fromR.w * 0.5;
        const sy = fromR.y + (this.vialLift[anim.fromIdx] ?? 0) - 4;
        const tx = toR.x + toR.w * 0.5;
        const ty = toR.y + (this.vialLift[anim.toIdx] ?? 0) + 6;
        const cpx = (sx + tx) * 0.5;
        const cpy = Math.min(sy, ty) - 42;

        const headT = Math.min(1, p * 1.35);
        const tailT = Math.max(0, (p - 0.3) * 1.42);
        if (headT <= tailT) return;

        const steps = 18;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const traceArc = (): void => {
            ctx.beginPath();
            for (let i = 0; i <= steps; i++) {
                const u = i / steps;
                const t = tailT + (headT - tailT) * u;
                const inv = 1 - t;
                const bx = inv * inv * sx + 2 * inv * t * cpx + t * t * tx;
                const by = inv * inv * sy + 2 * inv * t * cpy + t * t * ty;
                if (i === 0) ctx.moveTo(bx, by);
                else ctx.lineTo(bx, by);
            }
        };

        // Smooth rounded pigment stream
        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = col.body;
        ctx.lineWidth = 4.6 * (0.45 + 0.55 * alpha);
        traceArc();
        ctx.stroke();

        // Clean lighter inner pigment highlight thread
        ctx.globalAlpha = alpha * 0.72;
        ctx.strokeStyle = col.top;
        ctx.lineWidth = 1.9 * (0.45 + 0.55 * alpha);
        traceArc();
        ctx.stroke();

        // Tiny clean droplet dots at receiving lip
        if (p > 0.25 && p < 0.92) {
            const splash = Math.sin(((p - 0.25) / 0.67) * Math.PI);
            for (let d = 0; d < 4; d++) {
                const side = d % 2 === 0 ? -1 : 1;
                const spread = (d < 2 ? 1 : 1.75) * (6 + splash * 7);
                const rise = (d < 2 ? 10 : 6) * splash - splash * splash * 8;
                const dx = tx + side * spread * (0.45 + 0.55 * (1 - Math.abs(p - 0.55)));
                const dy = ty - rise;
                ctx.globalAlpha = splash * 0.88;
                ctx.fillStyle = d % 2 === 0 ? col.top : col.body;
                ctx.beginPath();
                ctx.arc(dx, dy, d < 2 ? 2.2 : 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.restore();
    }

    private drawDiamondConfetti(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        r: number,
        color: string,
        rot: number,
    ): void {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.68, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.68, 0);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.restore();
    }

    private getBottleMetrics(x: number, y: number, w: number, h: number): BottleMetrics {
        const neckW = w * 0.62;
        const neckX = x + (w - neckW) * 0.5;
        const neckR = neckX + neckW;
        const lipH = Math.max(4.5, Math.min(6, h * 0.042));
        const neckBottomY = y + Math.max(10, h * 0.115);
        const shoulderY = y + Math.max(19, h * 0.205);
        const baseR = Math.min(w * 0.4, (h - (shoulderY - y)) * 0.28);
        const padBottom = 3;
        const liquidTopLimit = shoulderY - (shoulderY - neckBottomY) * 0.26;
        const liquidBottomY = y + h - padBottom;
        const unitH = (liquidBottomY - liquidTopLimit) / VIAL_CAPACITY;
        return {
            neckW,
            neckX,
            neckR,
            lipH,
            neckBottomY,
            shoulderY,
            baseR,
            liquidTopLimit,
            liquidBottomY,
            unitH,
        };
    }

    private traceBottlePath(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        m: BottleMetrics,
    ): void {
        const shSpan = m.shoulderY - m.neckBottomY;
        ctx.beginPath();
        ctx.moveTo(m.neckX, y);
        ctx.lineTo(m.neckR, y);
        ctx.lineTo(m.neckR, m.neckBottomY);
        ctx.bezierCurveTo(
            m.neckR,
            m.neckBottomY + shSpan * 0.55,
            x + w,
            m.neckBottomY + shSpan * 0.45,
            x + w,
            m.shoulderY,
        );
        ctx.lineTo(x + w, y + h - m.baseR);
        ctx.quadraticCurveTo(x + w, y + h, x + w - m.baseR, y + h);
        ctx.lineTo(x + m.baseR, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - m.baseR);
        ctx.lineTo(x, m.shoulderY);
        ctx.bezierCurveTo(
            x,
            m.neckBottomY + shSpan * 0.45,
            m.neckX,
            m.neckBottomY + shSpan * 0.55,
            m.neckX,
            m.neckBottomY,
        );
        ctx.closePath();
    }

    private drawCorkStopper(
        ctx: CanvasRenderingContext2D,
        cx: number,
        lipTopY: number,
        m: BottleMetrics,
        progress: number,
    ): void {
        if (progress <= 0.01) return;
        const corkH = Math.max(12, Math.min(18, (m.neckBottomY - lipTopY) * 1.15 + 5));
        const topW = m.neckW * 1.02;
        const botW = m.neckW * 0.8;

        // Pop cleanly down from above the lip into the neck, honoring spring overshoot
        const startY = lipTopY - corkH - 12;
        const restY = lipTopY - corkH * 0.44;
        const topY = startY + (restY - startY) * progress;
        const botY = topY + corkH;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, progress * 3.2));

        // Smooth sculpted geometric cork body (zero speckle dots)
        const traceCork = (): void => {
            ctx.beginPath();
            ctx.moveTo(cx - topW * 0.5, topY + 2.4);
            ctx.quadraticCurveTo(cx, topY - 2.2, cx + topW * 0.5, topY + 2.4);
            ctx.lineTo(cx + botW * 0.5, botY - 1);
            ctx.quadraticCurveTo(cx, botY + 1.8, cx - botW * 0.5, botY - 1);
            ctx.closePath();
        };
        traceCork();

        ctx.fillStyle = '#D6B284';
        ctx.fill();

        // Subtle lower shade & smooth rounded cap highlight clipped to cork
        ctx.save();
        ctx.clip();

        ctx.fillStyle = '#BE9462';
        ctx.fillRect(cx - topW * 0.6, topY + corkH * 0.52, topW * 1.2, corkH * 0.6);

        ctx.fillStyle = '#E5C9A1';
        ctx.beginPath();
        ctx.ellipse(cx, topY + 2.2, topW * 0.48, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Clean hairline contour
        traceCork();
        ctx.strokeStyle = 'rgba(130, 94, 52, 0.34)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.restore();
    }

    private drawVial(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        vial: readonly number[],
        selected: boolean,
        vialIndex: number,
        corkProgress: number,
    ): void {
        const m = this.getBottleMetrics(x, y, w, h);
        const cx = x + w * 0.5;

        ctx.save();

        // Crisp minimalist gold downward chevron above selected lip (ZERO shadowBlur)
        if (selected) {
            const bob = Math.sin(this.elapsed * 5.2) * 2.2;
            const indY = y - 13 + bob;
            ctx.save();
            ctx.strokeStyle = TACTILE_PALETTE.accentGold;
            ctx.lineWidth = 2.1;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(cx - 5.2, indY - 3.6);
            ctx.lineTo(cx, indY + 1.8);
            ctx.lineTo(cx + 5.2, indY - 3.6);
            ctx.stroke();
            ctx.restore();
        }

        // Ultra-clean pale frosted glass interior + clipped matte pigment layers
        ctx.save();
        this.traceBottlePath(ctx, x, y, w, h, m);

        ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.fill();
        ctx.clip();

        // Smooth matte coastal pigment layers (bottom to top)
        for (let i = 0; i < vial.length; i++) {
            const col = TIDE_COLORS[vial[i] % TIDE_COLORS.length];
            const ly = m.liquidBottomY - (i + 1) * m.unitH;
            const lh = i === 0 ? m.unitH + 4 : m.unitH + 1;

            ctx.fillStyle = col.body;
            ctx.fillRect(x - 1, ly, w + 2, lh);

            // Hairline clean white layer separator between stacked pigments
            if (i > 0) {
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x, ly + m.unitH);
                ctx.lineTo(x + w, ly + m.unitH);
                ctx.stroke();
            }

            // Crisp slightly lighter elliptical top meniscus
            if (i === vial.length - 1) {
                const wave = Math.sin(this.elapsed * 2.8 + x * 0.05) * 0.9;
                const my = ly + 0.8 + wave * 0.35;
                let widthAtY = w;
                if (ly < m.shoulderY) {
                    const t = Math.max(0, Math.min(1, (ly - m.neckBottomY) / Math.max(1, m.shoulderY - m.neckBottomY)));
                    widthAtY = m.neckW + (w - m.neckW) * t;
                }
                const rx = widthAtY * 0.46;

                ctx.fillStyle = col.top;
                ctx.beginPath();
                ctx.ellipse(cx, my, rx, 2.5, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
                ctx.lineWidth = 0.9;
                ctx.beginPath();
                ctx.ellipse(cx, my, rx * 0.82, 1.5, 0, Math.PI * 0.1, Math.PI * 0.9);
                ctx.stroke();
            }
        }

        // 1–2 tiny clean geometric white bubbles inside filled liquid
        if (vial.length > 0) {
            const topY = m.liquidBottomY - vial.length * m.unitH + 4;
            const spanH = Math.max(10, m.liquidBottomY - topY - 4);
            const bubbleCount = vial.length >= 2 ? 2 : 1;
            for (let b = 0; b < bubbleCount; b++) {
                const phase = (this.elapsed * (0.28 + b * 0.11) + vialIndex * 0.37 + b * 0.52) % 1;
                const by = m.liquidBottomY - 4 - phase * spanH;
                const bx = cx + Math.sin(this.elapsed * 2.0 + b * 2.4 + vialIndex) * (w * 0.13) + (b === 0 ? -w * 0.12 : w * 0.15);
                const br = b === 0 ? 1.9 : 1.3;
                ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
                ctx.beginPath();
                ctx.arc(bx, by, br, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Crisp flat vertical white specular highlight strip on the left side
        const specW = Math.max(2.6, w * 0.095);
        const specX = x + Math.max(4, w * 0.12);
        const specTop = m.shoulderY + 3;
        const specH = Math.max(8, h - (specTop - y) - m.baseR - 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
        studioRoundRect(ctx, specX, specTop, specW, specH, specW * 0.5);
        ctx.fill();

        // Clean thin subtle rim line on the right side
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + w - 4, m.shoulderY + 6);
        ctx.lineTo(x + w - 4, y + h - m.baseR - 4);
        ctx.stroke();

        ctx.restore();

        // Cork stopper drawn seated into the bottle neck (behind front glass lip rim)
        if (corkProgress > 0.01) {
            this.drawCorkStopper(ctx, cx, y - m.lipH * 0.35, m, corkProgress);
        }

        // Crisp cool-slate outer glass contour (gold when selected, ZERO shadowBlur)
        this.traceBottlePath(ctx, x, y, w, h, m);
        ctx.strokeStyle = selected ? TACTILE_PALETTE.accentGold : '#8DA4AA';
        ctx.lineWidth = selected ? 1.9 : 1.4;
        ctx.stroke();

        // Smooth flat-rounded glass lip rim at top of neck
        const lipW = m.neckW + 8;
        const lipX = cx - lipW * 0.5;
        const lipY = y - m.lipH * 0.55;
        studioRoundRect(ctx, lipX, lipY, lipW, m.lipH, m.lipH * 0.5);
        ctx.fillStyle = selected ? '#FBF3DC' : 'rgba(255, 255, 255, 0.78)';
        ctx.fill();

        studioRoundRect(ctx, lipX, lipY, lipW, m.lipH, m.lipH * 0.5);
        ctx.strokeStyle = selected ? TACTILE_PALETTE.accentGold : '#8DA4AA';
        ctx.lineWidth = selected ? 1.6 : 1.3;
        ctx.stroke();

        ctx.restore();
    }
}
