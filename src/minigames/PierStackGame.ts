import type { AudioEngine } from '../environment/AudioEngine';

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

const PLANK_H = 26;
const INITIAL_W = 156;
const SWING_LIMIT = 148;
const PERFECT_TOL = 6.5;
const PENTATONIC = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88];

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
    private movingHue = 28;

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
            { x: -INITIAL_W * 0.5, w: INITIAL_W, y: 0, hue: 28, perfect: false },
            { x: -INITIAL_W * 0.5, w: INITIAL_W, y: 1, hue: 34, perfect: false },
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
            { x: -INITIAL_W * 0.5, w: INITIAL_W, y: 0, hue: 28, perfect: false },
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
        this.movingHue = (28 + this.planks.length * 11) % 360;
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
            this.spawnSparks(placedX + placedW * 0.5, worldY, 14, '#fff2c2');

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
        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 40 + Math.random() * 110;
            this.sparks.push({
                x: x + (Math.random() - 0.5) * 60,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd + 45,
                r: 2 + Math.random() * 2.2,
                color,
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
        }
    }

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        // Sky transitions smoothly from warm coastal dusk -> starlight twilight as tower climbs
        const climb01 = Math.min(1, this.height / 35);
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, climb01 > 0.5 ? '#0a1426' : '#122238');
        sky.addColorStop(0.55, climb01 > 0.5 ? '#162b46' : '#263d54');
        sky.addColorStop(1, climb01 > 0.5 ? '#20405a' : '#4a5763');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Subtle crescent moon & stars
        ctx.fillStyle = 'rgba(255, 245, 215, 0.16)';
        ctx.beginPath();
        ctx.arc(w * 0.78, h * 0.22, Math.min(w, h) * 0.08, 0, Math.PI * 2);
        ctx.fill();

        for (let i = 0; i < 18; i++) {
            const sx = ((i * 97 + 23) % 100) * 0.01 * w;
            const sy = ((i * 53 + 11) % 62) * 0.01 * h;
            const tw = 0.25 + 0.25 * Math.sin(this.elapsed * 2 + i);
            ctx.fillStyle = `rgba(255, 248, 224, ${tw.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, 1.3, 0, Math.PI * 2);
            ctx.fill();
        }

        const scale = Math.min(w / 360, h / 420);
        const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * 8 : 0;
        const baseScreenY = h * 0.78 + this.cameraY * scale;
        const centerX = w * 0.5 + shakeX;

        // Coastal water line near base
        const waterY = baseScreenY + PLANK_H * scale * 0.5;
        if (waterY < h + 40) {
            const waterGrad = ctx.createLinearGradient(0, waterY, 0, h);
            waterGrad.addColorStop(0, 'rgba(62, 134, 152, 0.55)');
            waterGrad.addColorStop(1, 'rgba(15, 38, 52, 0.92)');
            ctx.fillStyle = waterGrad;
            ctx.fillRect(0, waterY, w, h - waterY + 40);

            // Wooden pier pilings under base plank
            ctx.fillStyle = 'rgba(66, 46, 32, 0.85)';
            const pileW = 10 * scale;
            ctx.fillRect(centerX - 58 * scale, waterY - 8 * scale, pileW, h - waterY + 50);
            ctx.fillRect(centerX + 48 * scale, waterY - 8 * scale, pileW, h - waterY + 50);
        }

        const worldToScreenY = (wy: number): number => baseScreenY - wy * scale;

        // Draw stacked planks
        for (const p of this.planks) {
            const sy = worldToScreenY(p.y * PLANK_H);
            if (sy > h + 40 || sy < -60) continue;
            this.drawPlank(ctx, centerX + p.x * scale, sy, p.w * scale, PLANK_H * scale, p.hue, p.perfect);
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
            );
        }

        // Draw tumbling cut slices
        for (const s of this.slices) {
            const sy = worldToScreenY(s.y);
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, s.life));
            ctx.translate(centerX + (s.x + s.w * 0.5) * scale, sy);
            ctx.rotate(s.angle);
            this.drawPlank(ctx, -s.w * 0.5 * scale, 0, s.w * scale, PLANK_H * scale, s.hue, false);
            ctx.restore();
        }

        // Expanding golden glow rings on perfect drops
        for (const r of this.rings) {
            const t = 1 - r.life / r.maxLife;
            const sy = worldToScreenY(r.y);
            const pad = t * 22 * scale;
            ctx.save();
            ctx.globalAlpha = (1 - t) * 0.85;
            ctx.strokeStyle = '#fff3c4';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(
                centerX + r.x * scale - pad,
                sy - PLANK_H * 0.5 * scale - pad * 0.35,
                r.w * scale + pad * 2,
                PLANK_H * scale + pad * 0.7,
            );
            ctx.restore();
        }

        // Sparks
        for (const p of this.sparks) {
            const alpha = Math.max(0, p.life / p.maxLife);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(centerX + p.x * scale, worldToScreenY(p.y), p.r * scale, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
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
    ): void {
        const topY = cy - h * 0.5;
        const r = Math.min(5, h * 0.25);

        // Warm coastal palette blending wood amber -> coral -> seafoam -> starlight
        const sat = 46;
        const topLight = active ? 72 : 66;
        const bodyLight = active ? 54 : 48;

        const grad = ctx.createLinearGradient(x, topY, x, topY + h);
        grad.addColorStop(0, `hsl(${hue}, ${sat}%, ${topLight}%)`);
        grad.addColorStop(0.28, `hsl(${hue}, ${sat}%, ${bodyLight}%)`);
        grad.addColorStop(1, `hsl(${hue}, ${sat - 6}%, ${bodyLight - 14}%)`);

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, topY, Math.max(2, w), h, r);
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp top specular edge
        ctx.fillStyle = perfect ? 'rgba(255, 248, 210, 0.52)' : 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(x + 2, topY + 1, Math.max(0, w - 4), Math.max(2, h * 0.16));

        ctx.strokeStyle = perfect ? 'rgba(255, 240, 180, 0.65)' : 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
    }
}
