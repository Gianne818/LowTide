import type { AudioEngine } from '../environment/AudioEngine';
import { TACTILE_PALETTE, studioRoundRect } from './studioCraft';

export type PierStackState = 'ready' | 'playing' | 'gameover';

export interface PierStackStats {
    readonly score: number;
    readonly height: number;
    readonly streak: number;
    readonly bestStreak: number;
    readonly perfects: number;
}

export interface PierStackCallbacks {
    readonly onStats: (stats: PierStackStats) => void;
    readonly onStateChange: (state: PierStackState) => void;
    readonly onGameOver: (stats: PierStackStats) => void;
}

interface PlacedPlank {
    x: number; // left edge in logical coords (-180..180)
    w: number;
    y: number; // elevation index (0 = base pier)
    hue: number;
    perfect: boolean;
}

interface FallingSlice {
    x: number;
    y: number; // world Y (up is positive)
    w: number;
    vx: number;
    vy: number;
    angle: number;
    angVel: number;
    hue: number;
    life: number;
}

interface GlowRing {
    x: number;
    y: number;
    w: number;
    life: number;
    maxLife: number;
}

type SparkShape = 'rect' | 'diamond' | 'dot';

interface Spark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    angle: number;
    angVel: number;
    shape: SparkShape;
    color: string;
    life: number;
    maxLife: number;
}

interface Cloud {
    nx: number; // normalized base x (0..1)
    ny: number; // normalized base y (0..1)
    scale: number;
    speed: number; // normalized width per second
    variant: 0 | 1 | 2;
}

interface PlankSwatch {
    readonly top: string;
    readonly lip: string;
}

interface SkyPair {
    readonly top: readonly [number, number, number];
    readonly bottom: readonly [number, number, number];
}

const PLANK_H = 26;
const INITIAL_W = 156;
const SWING_LIMIT = 148;
const PERFECT_TOL = 6.5;
const PENTATONIC = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88];

// Joyful matte coastal pastel & birch cycle (base pier starts on warm sand/birch)
const PLANK_PALETTE: readonly PlankSwatch[] = [
    { top: '#E5D7BE', lip: '#C4B395' }, // sand / birch
    { top: '#92D4CC', lip: '#68B2A9' }, // seafoam
    { top: '#A9CFAF', lip: '#7EA985' }, // sage
    { top: '#F2BF94', lip: '#D39869' }, // apricot
    { top: '#EC9D91', lip: '#CB766A' }, // coral
    { top: '#96BFE4', lip: '#6A99C5' }, // sky
    { top: '#BEB2E0', lip: '#9688BD' }, // lavender
];

// Sunlit daytime sky cycle transitioning smoothly as tower climbs
const SKY_CYCLE: readonly SkyPair[] = [
    { top: [226, 241, 246], bottom: [246, 242, 233] }, // Morning sky (#E2F1F6 -> #F6F2E9)
    { top: [251, 232, 218], bottom: [246, 242, 233] }, // Sunlit peach (#FBE8DA -> #F6F2E9)
    { top: [223, 241, 238], bottom: [243, 246, 244] }, // Pale seafoam (#DFF1EE -> #F3F6F4)
    { top: [234, 231, 245], bottom: [246, 242, 244] }, // Soft lavender-daylight (#EAE7F5 -> #F6F2F4)
];

const CONFETTI_COLORS: readonly string[] = [
    TACTILE_PALETTE.accentGold,
    '#FFFFFF',
    '#EC9D91',
    '#92D4CC',
    '#96BFE4',
    '#BEB2E0',
];

const CLOUDS: readonly Cloud[] = [
    { nx: 0.14, ny: 0.16, scale: 1.05, speed: 0.008, variant: 0 },
    { nx: 0.72, ny: 0.12, scale: 0.85, speed: 0.0055, variant: 1 },
    { nx: 0.44, ny: 0.28, scale: 0.7, speed: 0.0045, variant: 2 },
    { nx: 0.88, ny: 0.36, scale: 0.92, speed: 0.0068, variant: 0 },
    { nx: 0.24, ny: 0.46, scale: 0.62, speed: 0.0038, variant: 1 },
];

function lerpChannel(a: number, b: number, t: number): number {
    return Math.round(a + (b - a) * t);
}

function rgbString(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    t: number,
): string {
    return `rgb(${lerpChannel(a[0], b[0], t)}, ${lerpChannel(a[1], b[1], t)}, ${lerpChannel(a[2], b[2], t)})`;
}

function getPlankSwatch(colorKey: number): PlankSwatch {
    const idx = ((Math.round(colorKey) % PLANK_PALETTE.length) + PLANK_PALETTE.length) % PLANK_PALETTE.length;
    return PLANK_PALETTE[idx];
}

export class PierStackGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: PierStackCallbacks;

    private active = false;
    private disposed = false;
    private rafId = 0;
    private lastMs = 0;
    private elapsed = 0;

    private cssW = 480;
    private cssH = 420;

    private state: PierStackState = 'ready';
    private planks: PlacedPlank[] = [];
    private slices: FallingSlice[] = [];
    private rings: GlowRing[] = [];
    private sparks: Spark[] = [];

    private movingX = 0;
    private movingW = INITIAL_W;
    private movingDir = 1;
    private movingSpeed = 88;
    private movingHue = 1;

    private cameraY = 0;
    private targetCameraY = 0;
    private shakeTime = 0;

    private score = 0;
    private height = 0;
    private streak = 0;
    private bestStreak = 0;
    private perfects = 0;

    private readonly onPointerDownBound = (e: PointerEvent): void => {
        if (!this.active || this.state !== 'playing') return;
        if ((e.target as HTMLElement | null)?.closest('button')) return;
        e.preventDefault();
        this.audio.init();
        this.dropPlank();
    };

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: PierStackCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('PierStackGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        this.resize();
        this.resetToReady();
    }

    public getState(): PierStackState {
        return this.state;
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
    }

    public resetToReady(): void {
        this.planks = [
            { x: -INITIAL_W * 0.5, w: INITIAL_W, y: 0, hue: 0, perfect: false },
            { x: -INITIAL_W * 0.5, w: INITIAL_W, y: 1, hue: 1, perfect: false },
        ];
        this.slices = [];
        this.rings = [];
        this.sparks = [];
        this.score = 0;
        this.height = 0;
        this.streak = 0;
        this.bestStreak = 0;
        this.perfects = 0;
        this.cameraY = 0;
        this.targetCameraY = 0;
        this.state = 'ready';
        this.emitStats();
        this.callbacks.onStateChange('ready');
    }

    public startRun(): void {
        this.planks = [
            { x: -INITIAL_W * 0.5, w: INITIAL_W, y: 0, hue: 0, perfect: false },
        ];
        this.slices = [];
        this.rings = [];
        this.sparks = [];
        this.score = 0;
        this.height = 0;
        this.streak = 0;
        this.bestStreak = 0;
        this.perfects = 0;
        this.cameraY = 0;
        this.targetCameraY = 0;
        this.shakeTime = 0;
        this.spawnNextPlank();
        this.state = 'playing';
        this.emitStats();
        this.callbacks.onStateChange('playing');
    }

    public handleKeyDown(code: string): boolean {
        if (code === 'Space' || code === 'Enter' || code === 'ArrowDown') {
            if (this.state === 'playing') {
                this.audio.init();
                this.dropPlank();
            } else {
                this.audio.init();
                this.startRun();
            }
            return true;
        }
        return false;
    }

    public dispose(): void {
        this.disposed = true;
        this.setActive(false);
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    }

    private spawnNextPlank(): void {
        const top = this.planks[this.planks.length - 1];
        this.movingW = top.w;
        this.movingDir = this.planks.length % 2 === 1 ? 1 : -1;
        this.movingX = this.movingDir > 0 ? -SWING_LIMIT : SWING_LIMIT - this.movingW;
        this.movingSpeed = Math.min(205, 88 + this.height * 2.4);
        this.movingHue = this.planks.length % PLANK_PALETTE.length;
        this.targetCameraY = Math.max(0, (this.planks.length - 4) * PLANK_H);
    }

    private dropPlank(): void {
        if (this.state !== 'playing') return;
        const top = this.planks[this.planks.length - 1];
        const nextY = top.y + 1;
        const delta = this.movingX - top.x;

        // Perfect snap!
        if (Math.abs(delta) <= PERFECT_TOL) {
            this.streak += 1;
            this.perfects += 1;
            if (this.streak > this.bestStreak) this.bestStreak = this.streak;

            // Bonus widen on 5+ streak
            let placedW = top.w;
            let placedX = top.x;
            if (this.streak >= 5 && placedW < INITIAL_W) {
                const grow = Math.min(8, INITIAL_W - placedW);
                placedW += grow;
                placedX -= grow * 0.5;
            }

            this.planks.push({
                x: placedX,
                w: placedW,
                y: nextY,
                hue: this.movingHue,
                perfect: true,
            });
            this.height += 1;
            this.score += 10 + this.streak * 5;

            const worldY = nextY * PLANK_H;
            this.rings.push({ x: placedX, y: worldY, w: placedW, life: 0.55, maxLife: 0.55 });
            this.spawnSparks(placedX + placedW * 0.5, worldY, 14, TACTILE_PALETTE.accentGold);

            const note = PENTATONIC[Math.min(PENTATONIC.length - 1, this.streak - 1)];
            this.audio.playGlassKalimbaNote(note);
            navigator.vibrate?.(8);

            this.spawnNextPlank();
            this.emitStats();
            return;
        }

        // Compute overlap
        const overlapLeft = Math.max(this.movingX, top.x);
        const overlapRight = Math.min(this.movingX + this.movingW, top.x + top.w);
        const overlapW = overlapRight - overlapLeft;

        if (overlapW <= 3) {
            // Missed completely -> tumble whole plank & game over
            this.slices.push({
                x: this.movingX,
                y: nextY * PLANK_H,
                w: this.movingW,
                vx: this.movingDir * 45,
                vy: 30,
                angle: 0,
                angVel: this.movingDir * 2.4,
                hue: this.movingHue,
                life: 1.6,
            });
            this.shakeTime = 0.24;
            this.audio.playWaterPlop(0.65, 0.2);
            navigator.vibrate?.([14, 24, 14]);
            this.state = 'gameover';
            this.callbacks.onStateChange('gameover');
            this.callbacks.onGameOver(this.snapshot());
            return;
        }

        // Partial slice
        this.streak = 0;
        const isLeftOverhang = this.movingX < top.x;
        const cutX = isLeftOverhang ? this.movingX : overlapRight;
        const cutW = this.movingW - overlapW;

        this.slices.push({
            x: cutX,
            y: nextY * PLANK_H,
            w: cutW,
            vx: isLeftOverhang ? -65 : 65,
            vy: 40,
            angle: 0,
            angVel: isLeftOverhang ? -2.8 : 2.8,
            hue: this.movingHue,
            life: 1.4,
        });

        this.planks.push({
            x: overlapLeft,
            w: overlapW,
            y: nextY,
            hue: this.movingHue,
            perfect: false,
        });
        this.height += 1;
        this.score += 10;

        this.audio.playWaterPlop(0.95 + Math.min(0.4, this.height * 0.015), 0.14);
        navigator.vibrate?.(5);

        this.spawnNextPlank();
        this.emitStats();
    }

    private spawnSparks(x: number, y: number, count: number, color: string): void {
        const shapes: readonly SparkShape[] = ['rect', 'diamond', 'dot'];
        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 40 + Math.random() * 110;
            const shape = shapes[i % shapes.length];
            const sparkColor = i % 3 === 0 ? color : CONFETTI_COLORS[i % CONFETTI_COLORS.length];
            this.sparks.push({
                x: x + (Math.random() - 0.5) * 60,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd + 45,
                r: 2.4 + Math.random() * 2.2,
                angle: Math.random() * Math.PI * 2,
                angVel: (Math.random() - 0.5) * 9,
                shape,
                color: sparkColor,
                life: 0.45 + Math.random() * 0.3,
                maxLife: 0.75,
            });
        }
    }

    private snapshot(): PierStackStats {
        return {
            score: this.score,
            height: this.height,
            streak: this.streak,
            bestStreak: this.bestStreak,
            perfects: this.perfects,
        };
    }

    private emitStats(): void {
        this.callbacks.onStats(this.snapshot());
    }

    private readonly tick = (nowMs: number): void => {
        if (!this.active || this.disposed) return;
        const dt = Math.min(0.033, Math.max(0.001, (nowMs - this.lastMs) / 1000));
        this.lastMs = nowMs;
        this.update(dt);
        this.render();
        this.rafId = requestAnimationFrame(this.tick);
    };

    private update(dt: number): void {
        this.elapsed += dt;
        this.cameraY += (this.targetCameraY - this.cameraY) * Math.min(1, dt * 6.5);
        if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

        if (this.state === 'playing') {
            this.movingX += this.movingDir * this.movingSpeed * dt;
            if (this.movingDir > 0 && this.movingX + this.movingW >= SWING_LIMIT) {
                this.movingX = SWING_LIMIT - this.movingW;
                this.movingDir = -1;
            } else if (this.movingDir < 0 && this.movingX <= -SWING_LIMIT) {
                this.movingX = -SWING_LIMIT;
                this.movingDir = 1;
            }
        }

        for (let i = this.slices.length - 1; i >= 0; i--) {
            const s = this.slices[i];
            s.life -= dt;
            if (s.life <= 0) {
                this.slices.splice(i, 1);
                continue;
            }
            s.x += s.vx * dt;
            s.vy -= 520 * dt;
            s.y += s.vy * dt;
            s.angle += s.angVel * dt;
        }

        for (let i = this.rings.length - 1; i >= 0; i--) {
            const r = this.rings[i];
            r.life -= dt;
            if (r.life <= 0) this.rings.splice(i, 1);
        }

        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const p = this.sparks[i];
            p.life -= dt;
            if (p.life <= 0) {
                this.sparks.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.vy -= 220 * dt;
            p.y += p.vy * dt;
            p.angle += p.angVel * dt;
        }
    }

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        // Smooth airy sunlit daytime pastel sky cycle as height increases
        const cyclePos = (this.height / 10) % SKY_CYCLE.length;
        const idxA = Math.floor(cyclePos);
        const idxB = (idxA + 1) % SKY_CYCLE.length;
        const blend = cyclePos - idxA;
        const skyA = SKY_CYCLE[idxA];
        const skyB = SKY_CYCLE[idxB];

        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, rgbString(skyA.top, skyB.top, blend));
        sky.addColorStop(1, rgbString(skyA.bottom, skyB.bottom, blend));
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Soft sunlit disc (flat cream-white)
        ctx.fillStyle = 'rgba(255, 252, 240, 0.55)';
        ctx.beginPath();
        ctx.arc(w * 0.8, h * 0.19, Math.min(w, h) * 0.085, 0, Math.PI * 2);
        ctx.fill();

        const scale = Math.min(w / 360, h / 420);

        // Drifting flat-vector white coastal clouds with subtle vertical parallax
        for (const c of CLOUDS) {
            const rawX = (c.nx + this.elapsed * c.speed) % 1.32;
            const cx = (rawX - 0.16) * w;
            const cy = c.ny * h + (this.cameraY * scale * 0.08) % (h * 0.45);
            this.drawCloud(ctx, cx, cy, c.scale * Math.max(0.75, scale), c.variant);
        }

        const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * 8 : 0;
        const baseScreenY = h * 0.78 + this.cameraY * scale;
        const centerX = w * 0.5 + shakeX;

        // Calm pastel aqua coastal sea & warm matte birch pier pilings
        const deckBottomY = baseScreenY + PLANK_H * scale * 0.5;
        const waterY = deckBottomY + 22 * scale;
        if (deckBottomY < h + 40) {
            // Warm matte birch piling supports visibly holding the pier above the sea
            const pileW = 11 * scale;
            const pileTop = deckBottomY - 2 * scale;
            const pileH = Math.max(0, h - pileTop + 50);
            const leftPileX = centerX - 58 * scale;
            const rightPileX = centerX + 47 * scale;

            this.drawPiling(ctx, leftPileX, pileTop, pileW, pileH);
            this.drawPiling(ctx, rightPileX, pileTop, pileW, pileH);

            if (waterY < h + 40) {
                // Soft pastel aqua sea strip
                ctx.fillStyle = '#9EDAD5';
                ctx.fillRect(0, waterY, w, h - waterY + 40);

                // Subtle calm tide bands
                ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
                ctx.fillRect(0, waterY + 12 * scale, w, 4 * scale);
                ctx.fillRect(0, waterY + 26 * scale, w, 2.5 * scale);

                // Crisp 2px white shoreline foam line with gentle ripple
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 2;
                ctx.beginPath();
                for (let sx = 0; sx <= w; sx += 12) {
                    const wave = Math.sin(sx * 0.032 + this.elapsed * 1.4) * 1.2;
                    if (sx === 0) ctx.moveTo(sx, waterY + wave);
                    else ctx.lineTo(sx, waterY + wave);
                }
                ctx.stroke();

                // Delicate white foam ticks where pilings meet the waterline
                ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
                studioRoundRect(ctx, leftPileX - 5 * scale, waterY - 1.5, pileW + 10 * scale, 3, 1.5);
                ctx.fill();
                studioRoundRect(ctx, rightPileX - 5 * scale, waterY - 1.5, pileW + 10 * scale, 3, 1.5);
                ctx.fill();
            }
        }

        const worldToScreenY = (wy: number): number => baseScreenY - wy * scale;

        // Draw stacked planks
        for (const p of this.planks) {
            const sy = worldToScreenY(p.y * PLANK_H);
            if (sy > h + 40 || sy < -60) continue;
            this.drawPlank(
                ctx,
                centerX + p.x * scale,
                sy,
                p.w * scale,
                PLANK_H * scale,
                p.hue,
                p.perfect,
                false,
                p.y > 0,
            );
        }

        // Draw active moving plank
        if (this.state === 'playing') {
            const nextY = this.planks.length * PLANK_H;
            const sy = worldToScreenY(nextY);
            this.drawPlank(
                ctx,
                centerX + this.movingX * scale,
                sy,
                this.movingW * scale,
                PLANK_H * scale,
                this.movingHue,
                false,
                true,
                false,
            );
        }

        // Draw tumbling cut slices
        for (const s of this.slices) {
            const sy = worldToScreenY(s.y);
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, s.life));
            ctx.translate(centerX + (s.x + s.w * 0.5) * scale, sy);
            ctx.rotate(s.angle);
            this.drawPlank(
                ctx,
                -s.w * 0.5 * scale,
                0,
                s.w * scale,
                PLANK_H * scale,
                s.hue,
                false,
                false,
                false,
            );
            ctx.restore();
        }

        // Crisp expanding gold/white hairline rings on perfect drops
        for (const r of this.rings) {
            const t = 1 - r.life / r.maxLife;
            const ease = 1 - (1 - t) * (1 - t);
            const sy = worldToScreenY(r.y);
            const padX = ease * 20 * scale;
            const padY = ease * 8 * scale;
            const rx = centerX + r.x * scale - padX;
            const ry = sy - PLANK_H * 0.5 * scale - padY;
            const rw = r.w * scale + padX * 2;
            const rh = PLANK_H * scale + padY * 2;
            const rad = Math.min(8, PLANK_H * scale * 0.25 + ease * 3);

            ctx.save();
            ctx.globalAlpha = (1 - t) * 0.9;
            ctx.strokeStyle = TACTILE_PALETTE.accentGold;
            ctx.lineWidth = 1.5;
            studioRoundRect(ctx, rx, ry, rw, rh, rad);
            ctx.stroke();

            ctx.globalAlpha = (1 - t) * 0.85;
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1;
            studioRoundRect(ctx, rx + 2.5, ry + 1.5, Math.max(2, rw - 5), Math.max(2, rh - 3), Math.max(1, rad - 1));
            ctx.stroke();
            ctx.restore();
        }

        // Clean flat geometric confetti sparks
        for (const p of this.sparks) {
            const alpha = Math.max(0, p.life / p.maxLife);
            const sx = centerX + p.x * scale;
            const sy = worldToScreenY(p.y);
            const size = p.r * scale;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.translate(sx, sy);
            ctx.rotate(p.angle);
            if (p.shape === 'rect') {
                ctx.fillRect(-size, -size * 0.55, size * 2, size * 1.1);
            } else if (p.shape === 'diamond') {
                ctx.beginPath();
                ctx.moveTo(0, -size * 1.15);
                ctx.lineTo(size * 0.8, 0);
                ctx.lineTo(0, size * 1.15);
                ctx.lineTo(-size * 0.8, 0);
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.arc(0, 0, size * 0.75, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
        ctx.globalAlpha = 1;
    }

    private drawCloud(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        s: number,
        variant: 0 | 1 | 2,
    ): void {
        ctx.save();
        ctx.translate(x, y);
        const w = (variant === 0 ? 74 : variant === 1 ? 58 : 48) * s;
        const h = (variant === 0 ? 18 : variant === 1 ? 15 : 13) * s;

        // Subtle flat-vector cloud body
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        studioRoundRect(ctx, -w * 0.5, -h * 0.5, w, h, h * 0.5);
        ctx.fill();

        ctx.beginPath();
        if (variant === 0) {
            ctx.arc(-w * 0.16, -h * 0.45, 13 * s, 0, Math.PI * 2);
            ctx.arc(w * 0.12, -h * 0.62, 16 * s, 0, Math.PI * 2);
        } else if (variant === 1) {
            ctx.arc(-w * 0.08, -h * 0.52, 13 * s, 0, Math.PI * 2);
            ctx.arc(w * 0.18, -h * 0.32, 9 * s, 0, Math.PI * 2);
        } else {
            ctx.arc(0, -h * 0.5, 11 * s, 0, Math.PI * 2);
        }
        ctx.fill();

        // Whisper-light underside tint for soft daylight volume
        ctx.fillStyle = 'rgba(218, 232, 238, 0.28)';
        studioRoundRect(ctx, -w * 0.46, h * 0.2, w * 0.92, 3 * s, 1.5 * s);
        ctx.fill();
        ctx.restore();
    }

    private drawPiling(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
    ): void {
        ctx.save();
        ctx.fillStyle = '#CEBFA6';
        ctx.fillRect(x, y, w, h);

        // Soft shaded right edge for cylindrical matte birch feel
        ctx.fillStyle = '#BCAC92';
        ctx.fillRect(x + w * 0.62, y, w * 0.38, h);

        // Crisp hairline contact shadow right under base plank
        ctx.fillStyle = 'rgba(42, 54, 62, 0.12)';
        ctx.fillRect(x, y, w, 4);
        ctx.restore();
    }

    private drawPlank(
        ctx: CanvasRenderingContext2D,
        x: number,
        cy: number,
        w: number,
        h: number,
        hue: number,
        perfect: boolean,
        active = false,
        castContactShadow = false,
    ): void {
        const clampedW = Math.max(2, w);
        const topY = cy - h * 0.5;
        const r = Math.min(5, h * 0.24);
        const lipH = Math.min(3, h * 0.22);
        const swatch = getPlankSwatch(hue);

        ctx.save();

        // Soft flat contact shadow onto the plank below
        if (castContactShadow) {
            ctx.fillStyle = 'rgba(42, 54, 62, 0.10)';
            studioRoundRect(ctx, x + 1, topY + h, Math.max(1, clampedW - 2), 3, 1.5);
            ctx.fill();
        } else if (active) {
            // Subtle flat hover shadow directly underneath moving plank
            ctx.fillStyle = 'rgba(42, 54, 62, 0.07)';
            studioRoundRect(ctx, x + 2, topY + h + 3, Math.max(1, clampedW - 4), 3, 1.5);
            ctx.fill();
        }

        // Physical 3px shaded underside depth lip
        ctx.fillStyle = swatch.lip;
        studioRoundRect(ctx, x, topY, clampedW, h, r);
        ctx.fill();

        // Sculpted matte top face
        ctx.fillStyle = swatch.top;
        studioRoundRect(ctx, x, topY, clampedW, Math.max(2, h - lipH), r);
        ctx.fill();

        // Clean hairline top highlight (replaces glossy white bar)
        ctx.save();
        studioRoundRect(ctx, x, topY, clampedW, Math.max(2, h - lipH), r);
        ctx.clip();
        ctx.strokeStyle = perfect ? 'rgba(255, 250, 224, 0.88)' : 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + r * 0.7, topY + 0.75);
        ctx.lineTo(x + clampedW - r * 0.7, topY + 0.75);
        ctx.stroke();
        ctx.restore();

        // Crisp subtle hairline border (delicate gold edge on perfect snaps)
        ctx.strokeStyle = perfect ? 'rgba(232, 179, 57, 0.78)' : 'rgba(42, 54, 62, 0.10)';
        ctx.lineWidth = 1;
        studioRoundRect(ctx, x + 0.5, topY + 0.5, Math.max(1, clampedW - 1), Math.max(1, h - 1), r);
        ctx.stroke();

        ctx.restore();
    }
}
