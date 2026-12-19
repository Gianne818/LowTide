import type { AudioEngine } from '../environment/AudioEngine';
import {
    TACTILE_PALETTE,
    drawMinimalBackdrop,
    studioRoundRect,
} from './studioCraft';

export type LanternDropState = 'ready' | 'playing' | 'gameover';

export interface LanternDropStats {
    readonly score: number;
    readonly merges: number;
    readonly maxTier: number;
    readonly nextTier: number;
    readonly combo: number;
    readonly moonLanterns: number;
}

export interface LanternDropCallbacks {
    readonly onStats: (stats: LanternDropStats) => void;
    readonly onStateChange: (state: LanternDropState) => void;
    readonly onGameOver: (stats: LanternDropStats) => void;
    readonly onMerge?: (tier: number, combo: number, isMoonBurst: boolean) => void;
}

interface TierSpec {
    readonly name: string;
    readonly radius: number;
    readonly points: number;
    readonly fill: string;
    readonly rim: string;
    readonly glow: string;
    readonly midi: number;
}

export const LANTERN_TIERS: readonly TierSpec[] = [
    { name: 'Dewdrop', radius: 15, points: 2, fill: '#7FD9D1', rim: '#4EB7AE', glow: 'rgba(127,217,209,0.4)', midi: 64 },
    { name: 'Sunmote', radius: 21, points: 6, fill: '#F8CC5C', rim: '#E2A92C', glow: 'rgba(248,204,92,0.4)', midi: 67 },
    { name: 'Sea Glass', radius: 27, points: 12, fill: '#69CAB7', rim: '#42A794', glow: 'rgba(105,202,183,0.4)', midi: 69 },
    { name: 'Star Shell', radius: 34, points: 22, fill: '#F29182', rim: '#DC6A59', glow: 'rgba(242,145,130,0.4)', midi: 71 },
    { name: 'Spiral Conch', radius: 41, points: 36, fill: '#EE995F', rim: '#D47238', glow: 'rgba(238,153,95,0.4)', midi: 74 },
    { name: 'Bell Jelly', radius: 49, points: 56, fill: '#8AB5F0', rim: '#5C8AD6', glow: 'rgba(138,181,240,0.4)', midi: 76 },
    { name: 'Paper Boat', radius: 58, points: 84, fill: '#FAF7F0', rim: '#D9CEB8', glow: 'rgba(231,223,206,0.4)', midi: 79 },
    { name: 'Tide Orb', radius: 68, points: 120, fill: '#4A8EB8', rim: '#2E6A92', glow: 'rgba(74,142,184,0.4)', midi: 81 },
    { name: 'Starlight Lantern', radius: 79, points: 170, fill: '#F4B547', rim: '#D68C1E', glow: 'rgba(244,181,71,0.4)', midi: 83 },
    { name: 'Moon Lantern', radius: 91, points: 300, fill: '#FFF8E2', rim: '#E2B649', glow: 'rgba(232,192,94,0.45)', midi: 88 },
] as const;

interface OrbBody {
    id: number;
    tier: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    angle: number;
    angVel: number;
    age: number;
    popScale: number;
    merged: boolean;
}

interface BurstParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    color: string;
    life: number;
    maxLife: number;
}

interface ScoreFloat {
    x: number;
    y: number;
    text: string;
    color: string;
    life: number;
    maxLife: number;
}

interface AmbientMote {
    x: number;
    y: number;
    r: number;
    speed: number;
    phase: number;
}

const BOARD_W = 360;
const BOARD_H = 480;
const DANGER_Y = 84;
const DROP_Y = 40;
const GRAVITY = 1040;
const SUB_STEPS = 6;
const RESTITUTION = 0.16;
const OVERFLOW_GRACE_SEC = 2.2;
const DROP_COOLDOWN_SEC = 0.42;
const COMBO_WINDOW_SEC = 1.45;
const SPAWN_MAX_TIER = 4; // Spawn tiers 0..4 (Dewdrop .. Spiral Conch)

export class LanternDropGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: LanternDropCallbacks;

    private active = false;
    private disposed = false;
    private rafId = 0;
    private lastFrameMs = 0;

    private state: LanternDropState = 'ready';
    private orbs: OrbBody[] = [];
    private particles: BurstParticle[] = [];
    private floats: ScoreFloat[] = [];
    private bgMotes: AmbientMote[] = [];
    private nextOrbId = 1;

    private score = 0;
    private merges = 0;
    private maxTier = 0;
    private moonLanterns = 0;
    private combo = 0;
    private comboTimer = 0;

    private currentTier = 0;
    private nextTier = 1;
    private aimX = BOARD_W * 0.5;
    private dropCooldown = 0;
    private overflowTimer = 0;
    private shakeTime = 0;
    private shakeMag = 0;
    private elapsed = 0;

    // Viewport transform (computed on resize / render)
    private cssW = 360;
    private cssH = 480;
    private boardScale = 1;
    private boardOriginX = 0;
    private boardOriginY = 0;

    // Input state
    private dragging = false;
    private keysHeld = { left: false, right: false };

    private readonly onPointerDownBound = (e: PointerEvent): void => this.handlePointerDown(e);
    private readonly onPointerMoveBound = (e: PointerEvent): void => this.handlePointerMove(e);
    private readonly onPointerUpBound = (e: PointerEvent): void => this.handlePointerUp(e);

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: LanternDropCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('LanternDropGame requires 2D canvas context');
        }
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        for (let i = 0; i < 20; i++) {
            this.bgMotes.push({
                x: Math.random(),
                y: Math.random(),
                r: 1.6 + Math.random() * 2.2,
                speed: 0.008 + Math.random() * 0.015,
                phase: Math.random() * Math.PI * 2,
            });
        }

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        window.addEventListener('pointermove', this.onPointerMoveBound);
        window.addEventListener('pointerup', this.onPointerUpBound);
        window.addEventListener('pointercancel', this.onPointerUpBound);

        this.resize();
        this.resetToReady();
    }

    public getState(): LanternDropState {
        return this.state;
    }

    public setActive(next: boolean): void {
        if (this.disposed) return;
        this.active = next;
        if (next) {
            this.resize();
            this.lastFrameMs = performance.now();
            if (!this.rafId) {
                this.rafId = requestAnimationFrame(this.tick);
            }
        } else {
            this.dragging = false;
            this.keysHeld.left = false;
            this.keysHeld.right = false;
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
        const targetW = Math.floor(w * dpr);
        const targetH = Math.floor(h * dpr);
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Compute centered jar layout leaving headroom for the top console HUD pill and driftwood coaster
        const padTop = 58;
        const padBottom = 24;
        const padSide = 14;
        const availW = Math.max(120, w - padSide * 2);
        const availH = Math.max(160, h - padTop - padBottom);
        this.boardScale = Math.min(availW / BOARD_W, availH / BOARD_H);
        const drawW = BOARD_W * this.boardScale;
        const drawH = BOARD_H * this.boardScale;
        this.boardOriginX = (w - drawW) * 0.5;
        this.boardOriginY = padTop + (availH - drawH) * 0.5;
    }

    public startRun(): void {
        this.orbs = [];
        this.particles = [];
        this.floats = [];
        this.score = 0;
        this.merges = 0;
        this.maxTier = 0;
        this.moonLanterns = 0;
        this.combo = 0;
        this.comboTimer = 0;
        this.dropCooldown = 0.12;
        this.overflowTimer = 0;
        this.shakeTime = 0;
        this.shakeMag = 0;
        this.aimX = BOARD_W * 0.5;
        this.currentTier = this.rollSpawnTier();
        this.nextTier = this.rollSpawnTier();
        this.state = 'playing';
        this.emitStats();
        this.callbacks.onStateChange('playing');
    }

    public resetToReady(): void {
        this.orbs = [];
        this.particles = [];
        this.floats = [];
        this.score = 0;
        this.merges = 0;
        this.maxTier = 0;
        this.moonLanterns = 0;
        this.combo = 0;
        this.comboTimer = 0;
        this.overflowTimer = 0;
        this.aimX = BOARD_W * 0.5;
        this.currentTier = 0;
        this.nextTier = 1;
        this.state = 'ready';
        this.emitStats();
        this.callbacks.onStateChange('ready');
    }

    public handleKeyDown(code: string): boolean {
        if (this.state !== 'playing') {
            if (code === 'Enter' || code === 'Space') {
                this.startRun();
                return true;
            }
            return false;
        }
        if (code === 'ArrowLeft' || code === 'KeyA') {
            this.keysHeld.left = true;
            return true;
        }
        if (code === 'ArrowRight' || code === 'KeyD') {
            this.keysHeld.right = true;
            return true;
        }
        if (code === 'Space' || code === 'ArrowDown' || code === 'KeyS' || code === 'Enter') {
            this.tryDrop();
            return true;
        }
        return false;
    }

    public handleKeyUp(code: string): void {
        if (code === 'ArrowLeft' || code === 'KeyA') this.keysHeld.left = false;
        if (code === 'ArrowRight' || code === 'KeyD') this.keysHeld.right = false;
    }

    public dispose(): void {
        this.disposed = true;
        this.setActive(false);
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
        window.removeEventListener('pointermove', this.onPointerMoveBound);
        window.removeEventListener('pointerup', this.onPointerUpBound);
        window.removeEventListener('pointercancel', this.onPointerUpBound);
    }

    private rollSpawnTier(): number {
        const cap = Math.min(SPAWN_MAX_TIER, Math.max(2, this.maxTier));
        // Weighted toward smaller orbs so the board stays snappy
        const r = Math.random();
        if (cap <= 2) return r < 0.45 ? 0 : r < 0.8 ? 1 : 2;
        if (cap === 3) return r < 0.34 ? 0 : r < 0.64 ? 1 : r < 0.86 ? 2 : 3;
        return r < 0.28 ? 0 : r < 0.54 ? 1 : r < 0.76 ? 2 : r < 0.91 ? 3 : 4;
    }

    private clampAimX(rawX: number, tier: number): number {
        const r = LANTERN_TIERS[tier].radius;
        return Math.max(r + 6, Math.min(BOARD_W - r - 6, rawX));
    }

    private clientToBoardX(clientX: number): number {
        const rect = this.canvas.getBoundingClientRect();
        const localX = clientX - rect.left;
        return (localX - this.boardOriginX) / Math.max(0.001, this.boardScale);
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.state !== 'playing') return;
        if ((e.target as HTMLElement | null)?.closest('button')) return;
        this.audio.init();
        this.dragging = true;
        this.aimX = this.clampAimX(this.clientToBoardX(e.clientX), this.currentTier);
    }

    private handlePointerMove(e: PointerEvent): void {
        if (!this.active || this.state !== 'playing' || !this.dragging) return;
        this.aimX = this.clampAimX(this.clientToBoardX(e.clientX), this.currentTier);
    }

    private handlePointerUp(e: PointerEvent): void {
        if (!this.dragging) return;
        this.dragging = false;
        if (!this.active || this.state !== 'playing') return;
        this.aimX = this.clampAimX(this.clientToBoardX(e.clientX), this.currentTier);
        this.tryDrop();
    }

    private tryDrop(): void {
        if (this.state !== 'playing' || this.dropCooldown > 0) return;
        const spec = LANTERN_TIERS[this.currentTier];
        const x = this.clampAimX(this.aimX, this.currentTier);
        this.orbs.push({
            id: this.nextOrbId++,
            tier: this.currentTier,
            x,
            y: DROP_Y,
            vx: (Math.random() - 0.5) * 10,
            vy: 28,
            r: spec.radius,
            angle: (Math.random() - 0.5) * 0.4,
            angVel: 0,
            age: 0,
            popScale: 1.08,
            merged: false,
        });
        this.dropCooldown = DROP_COOLDOWN_SEC;
        this.currentTier = this.nextTier;
        this.nextTier = this.rollSpawnTier();
        this.aimX = this.clampAimX(this.aimX, this.currentTier);
        this.audio.playWaterPlop(0.95 + this.currentTier * 0.06, 0.14);
        navigator.vibrate?.(5);
        this.emitStats();
    }

    private readonly tick = (nowMs: number): void => {
        if (!this.active || this.disposed) return;
        const dt = Math.min(0.033, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
        this.lastFrameMs = nowMs;
        this.update(dt);
        this.render();
        this.rafId = requestAnimationFrame(this.tick);
    };

    private update(dt: number): void {
        this.elapsed += dt;

        // Ambient stars/motes
        for (const m of this.bgMotes) {
            m.y -= m.speed * dt;
            if (m.y < -0.05) {
                m.y = 1.05;
                m.x = Math.random();
            }
        }

        if (this.shakeTime > 0) {
            this.shakeTime = Math.max(0, this.shakeTime - dt);
        }

        // Particles & floating score text
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 260 * dt;
            p.vx *= 0.96;
        }
        for (let i = this.floats.length - 1; i >= 0; i--) {
            const f = this.floats[i];
            f.life -= dt;
            if (f.life <= 0) {
                this.floats.splice(i, 1);
                continue;
            }
            f.y -= 36 * dt;
        }

        if (this.state !== 'playing') return;

        // Keyboard aim movement
        const moveDir = (this.keysHeld.right ? 1 : 0) - (this.keysHeld.left ? 1 : 0);
        if (moveDir !== 0) {
            this.aimX = this.clampAimX(this.aimX + moveDir * 250 * dt, this.currentTier);
        }

        if (this.dropCooldown > 0) {
            this.dropCooldown = Math.max(0, this.dropCooldown - dt);
        }

        if (this.comboTimer > 0) {
            this.comboTimer -= dt;
            if (this.comboTimer <= 0) {
                this.combo = 0;
            }
        }

        const subDt = dt / SUB_STEPS;
        const pendingMerges: Array<{ a: OrbBody; b: OrbBody }> = [];

        for (let step = 0; step < SUB_STEPS; step++) {
            // Integrate motion
            for (const o of this.orbs) {
                if (o.merged) continue;
                o.vy += GRAVITY * subDt;
                o.vx *= 0.999;
                o.x += o.vx * subDt;
                o.y += o.vy * subDt;
                o.angle += o.angVel * subDt;
                o.angVel *= 0.992;

                // Walls & floor
                if (o.x - o.r < 0) {
                    o.x = o.r;
                    if (o.vx < 0) o.vx = -o.vx * RESTITUTION;
                    o.angVel = o.vy * 0.015;
                } else if (o.x + o.r > BOARD_W) {
                    o.x = BOARD_W - o.r;
                    if (o.vx > 0) o.vx = -o.vx * RESTITUTION;
                    o.angVel = -o.vy * 0.015;
                }
                if (o.y + o.r > BOARD_H) {
                    o.y = BOARD_H - o.r;
                    if (o.vy > 0) o.vy = -o.vy * RESTITUTION;
                    o.vx *= 0.92;
                    o.angVel = o.vx / Math.max(10, o.r);
                }
            }

            // Pairwise circle collisions & merges
            const n = this.orbs.length;
            for (let i = 0; i < n; i++) {
                const a = this.orbs[i];
                if (a.merged) continue;
                for (let j = i + 1; j < n; j++) {
                    const b = this.orbs[j];
                    if (b.merged) continue;

                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const minDist = a.r + b.r;
                    const distSq = dx * dx + dy * dy;
                    if (distSq >= minDist * minDist) continue;

                    if (a.tier === b.tier) {
                        a.merged = true;
                        b.merged = true;
                        pendingMerges.push({ a, b });
                        break;
                    }

                    const dist = Math.sqrt(distSq) || 0.0001;
                    const nx = dx / dist;
                    const ny = dy / dist;
                    const overlap = minDist - dist;

                    const massA = a.r * a.r;
                    const massB = b.r * b.r;
                    const invMassA = 1 / massA;
                    const invMassB = 1 / massB;
                    const invMassSum = invMassA + invMassB;

                    // Positional separation
                    const sep = overlap * 0.82;
                    a.x -= nx * sep * (invMassA / invMassSum);
                    a.y -= ny * sep * (invMassA / invMassSum);
                    b.x += nx * sep * (invMassB / invMassSum);
                    b.y += ny * sep * (invMassB / invMassSum);

                    // Relative velocity along normal
                    const rvx = b.vx - a.vx;
                    const rvy = b.vy - a.vy;
                    const velAlongNormal = rvx * nx + rvy * ny;
                    if (velAlongNormal < 0) {
                        const jImp = (-(1 + RESTITUTION) * velAlongNormal) / invMassSum;
                        a.vx -= jImp * nx * invMassA;
                        a.vy -= jImp * ny * invMassA;
                        b.vx += jImp * nx * invMassB;
                        b.vy += jImp * ny * invMassB;

                        // Gentle tangential friction for natural rolling
                        const tx = -ny;
                        const ty = nx;
                        const velTangent = rvx * tx + rvy * ty;
                        const ft = -velTangent * 0.08 / invMassSum;
                        a.vx -= ft * tx * invMassA;
                        a.vy -= ft * ty * invMassA;
                        b.vx += ft * tx * invMassB;
                        b.vy += ft * ty * invMassB;
                        a.angVel += velTangent * 0.0025;
                        b.angVel -= velTangent * 0.0025;
                    }
                }
            }
        }

        // Age & pop decay
        for (const o of this.orbs) {
            o.age += dt;
            if (o.popScale > 1) {
                o.popScale = Math.max(1, o.popScale - dt * 2.2);
            }
        }

        // Apply merges
        if (pendingMerges.length > 0) {
            this.orbs = this.orbs.filter((o) => !o.merged);
            for (const { a, b } of pendingMerges) {
                this.resolveMerge(a, b);
            }
            this.emitStats();
        }

        // Overflow danger check (only settled orbs older than 0.85s)
        let overflowing = false;
        for (const o of this.orbs) {
            if (o.age > 0.85 && o.y - o.r < DANGER_Y) {
                overflowing = true;
                break;
            }
        }
        if (overflowing) {
            this.overflowTimer += dt;
            if (this.overflowTimer >= OVERFLOW_GRACE_SEC) {
                this.triggerGameOver();
            }
        } else if (this.overflowTimer > 0) {
            this.overflowTimer = Math.max(0, this.overflowTimer - dt * 2.4);
        }
    }

    private resolveMerge(a: OrbBody, b: OrbBody): void {
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const isMoonBurst = a.tier >= LANTERN_TIERS.length - 1;

        this.merges += 1;
        this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
        this.comboTimer = COMBO_WINDOW_SEC;

        const comboMult = 1 + Math.min(4, this.combo - 1) * 0.25;

        if (isMoonBurst) {
            // Double Moon Lantern! Dissolve into radiant Lunar Burst
            const pts = Math.round(600 * comboMult);
            this.score += pts;
            this.moonLanterns += 1;
            this.spawnBurst(mx, my, '#E8B339', 28, 220);
            this.spawnBurst(mx, my, '#7FD9D1', 16, 160);
            this.floats.push({
                x: mx,
                y: my - 12,
                text: `LUNAR BURST +${pts}`,
                color: '#C97B1C',
                life: 1.35,
                maxLife: 1.35,
            });
            this.shakeTime = 0.28;
            this.shakeMag = 6;
            this.audio.playMilestoneCue();
            navigator.vibrate?.([14, 30, 18]);
            this.callbacks.onMerge?.(a.tier, this.combo, true);
            return;
        }

        const nextTier = a.tier + 1;
        const spec = LANTERN_TIERS[nextTier];
        const pts = Math.round(spec.points * comboMult);
        this.score += pts;
        if (nextTier > this.maxTier) this.maxTier = nextTier;
        if (nextTier === LANTERN_TIERS.length - 1) {
            this.moonLanterns += 1;
        }

        const clampedX = Math.max(spec.radius + 2, Math.min(BOARD_W - spec.radius - 2, mx));
        const clampedY = Math.min(BOARD_H - spec.radius, my);

        this.orbs.push({
            id: this.nextOrbId++,
            tier: nextTier,
            x: clampedX,
            y: clampedY,
            vx: (a.vx + b.vx) * 0.35,
            vy: Math.min((a.vy + b.vy) * 0.35, -35),
            r: spec.radius,
            angle: 0,
            angVel: (Math.random() - 0.5) * 1.4,
            age: 0.45,
            popScale: 1.24,
            merged: false,
        });

        this.spawnBurst(clampedX, clampedY, spec.fill, 8 + nextTier * 2, 110 + nextTier * 14);
        const label = this.combo > 1 ? `+${pts} · ${this.combo}×` : `+${pts}`;
        this.floats.push({
            x: clampedX,
            y: clampedY - spec.radius * 0.4,
            text: label,
            color: nextTier >= 8 ? '#CC5243' : nextTier >= 5 ? '#C97B1C' : '#2A363E',
            life: 0.9,
            maxLife: 0.9,
        });

        if (nextTier >= 6) {
            this.shakeTime = 0.14;
            this.shakeMag = 2.2 + (nextTier - 6) * 0.8;
        }

        if (nextTier === LANTERN_TIERS.length - 1) {
            this.audio.playMilestoneCue();
            navigator.vibrate?.([12, 24, 12]);
        } else if (nextTier >= 8) {
            this.audio.playLanternTone(true);
            navigator.vibrate?.(10);
        } else {
            this.audio.playGlassKalimbaNote(spec.midi);
            navigator.vibrate?.(6);
        }
        this.callbacks.onMerge?.(nextTier, this.combo, false);
    }

    private spawnBurst(x: number, y: number, color: string, count: number, speed: number): void {
        for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
            const spd = speed * (0.45 + Math.random() * 0.65);
            this.particles.push({
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 35,
                r: 2 + Math.random() * 2.8,
                color,
                life: 0.45 + Math.random() * 0.35,
                maxLife: 0.8,
            });
        }
    }

    private triggerGameOver(): void {
        this.state = 'gameover';
        this.dragging = false;
        const stats = this.snapshotStats();
        this.callbacks.onStateChange('gameover');
        this.callbacks.onGameOver(stats);
    }

    private snapshotStats(): LanternDropStats {
        return {
            score: this.score,
            merges: this.merges,
            maxTier: this.maxTier,
            nextTier: this.nextTier,
            combo: this.combo,
            moonLanterns: this.moonLanterns,
        };
    }

    private emitStats(): void {
        this.callbacks.onStats(this.snapshotStats());
    }

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        // 1. Clean sunlit pastel sky-mist backdrop
        drawMinimalBackdrop(ctx, w, h, 'sky');

        // Subtle minimalist pastel floating dust dots (soft white / aqua circles, opacity 0.35–0.55)
        for (let i = 0; i < this.bgMotes.length; i++) {
            const m = this.bgMotes[i];
            const alpha = 0.45 + 0.1 * Math.sin(this.elapsed * 1.15 + m.phase);
            ctx.fillStyle =
                i % 3 === 0
                    ? `rgba(148, 214, 212, ${alpha.toFixed(3)})`
                    : `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Optional side evolution legend when desktop/landscape viewport has extra horizontal space
        const sideMargin = this.boardOriginX;
        if (sideMargin >= 112) {
            this.renderEvolutionRail(
                ctx,
                this.boardOriginX + BOARD_W * this.boardScale + 18,
                this.boardOriginY + 8,
                BOARD_H * this.boardScale - 16,
                sideMargin - 28,
            );
        }

        // 2. Transform into jar coordinates (with micro-shake)
        let sx = 0;
        let sy = 0;
        if (this.shakeTime > 0) {
            sx = (Math.random() - 0.5) * this.shakeMag * 2;
            sy = (Math.random() - 0.5) * this.shakeMag * 2;
        }

        ctx.save();
        ctx.translate(this.boardOriginX + sx, this.boardOriginY + sy);
        ctx.scale(this.boardScale, this.boardScale);

        // Hand-blown clear glass tide-jar + driftwood coaster base
        this.renderTideJar(ctx);

        // Danger overflow line — clean dashed coral line; gentle pulse only when overflowing
        const dangerRatio = Math.min(1, this.overflowTimer / OVERFLOW_GRACE_SEC);
        const dangerPulse = dangerRatio > 0 ? 0.5 + 0.5 * Math.sin(this.elapsed * 10) : 0;
        ctx.save();
        ctx.strokeStyle =
            dangerRatio > 0
                ? `rgba(224, 106, 92, ${(0.72 + 0.28 * dangerPulse).toFixed(3)})`
                : '#E06A5C';
        ctx.globalAlpha = dangerRatio > 0 ? 1 : 0.62;
        ctx.lineWidth = dangerRatio > 0 ? 2 : 1.5;
        ctx.lineCap = 'round';
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(12, DANGER_Y);
        ctx.lineTo(BOARD_W - 12, DANGER_Y);
        ctx.stroke();
        ctx.setLineDash([]);

        if (dangerRatio > 0) {
            ctx.globalAlpha = 0.85;
            ctx.fillStyle = '#E06A5C';
            studioRoundRect(ctx, 12, DANGER_Y - 1.5, (BOARD_W - 24) * dangerRatio, 3, 1.5);
            ctx.fill();
        }
        ctx.restore();

        // Aim guide & held orb
        if (this.state === 'playing' && this.dropCooldown <= 0.14) {
            const spec = LANTERN_TIERS[this.currentTier];

            ctx.save();
            // Crisp dotted slate plumb line
            ctx.strokeStyle = 'rgba(42, 54, 62, 0.24)';
            ctx.lineWidth = 1.4;
            ctx.lineCap = 'round';
            ctx.setLineDash([2, 6]);
            ctx.beginPath();
            ctx.moveTo(this.aimX, DROP_Y + spec.radius + 4);
            ctx.lineTo(this.aimX, BOARD_H - 13);
            ctx.stroke();
            ctx.setLineDash([]);

            // Minimal gold/slate drop ring framing the held orb
            ctx.strokeStyle = TACTILE_PALETTE.accentGold;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(this.aimX, DROP_Y, spec.radius + 3.5, 0, Math.PI * 2);
            ctx.stroke();

            // Subtle slate landing ring at base of plumb line
            ctx.strokeStyle = 'rgba(42, 54, 62, 0.28)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.arc(this.aimX, BOARD_H - 9, 3.2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            this.renderOrb(ctx, this.currentTier, this.aimX, DROP_Y, spec.radius, 0, 1);
        }

        // Settled & falling orbs
        for (const o of this.orbs) {
            this.renderOrb(ctx, o.tier, o.x, o.y, o.r, o.angle, o.popScale);
        }

        // Merge burst particles: clean flat matte geometric circles & diamonds
        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            const alpha = Math.max(0, p.life / p.maxLife);
            const pr = p.r * (0.45 + 0.6 * alpha);
            ctx.save();
            ctx.globalAlpha = alpha * 0.92;
            ctx.translate(p.x, p.y);
            ctx.fillStyle = p.color;
            if (i % 3 === 0) {
                ctx.rotate(Math.atan2(p.vy, p.vx));
                ctx.beginPath();
                ctx.moveTo(0, -pr * 1.2);
                ctx.lineTo(pr * 0.85, 0);
                ctx.lineTo(0, pr * 1.2);
                ctx.lineTo(-pr * 0.85, 0);
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.arc(0, 0, pr, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
        ctx.globalAlpha = 1;

        // Floating score popups — crisp dark slate / amber / coral with clean white halo
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        for (const f of this.floats) {
            const alpha = Math.min(1, (f.life / f.maxLife) * 1.4);
            ctx.globalAlpha = alpha;
            ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
            ctx.lineWidth = 3;
            ctx.strokeText(f.text, f.x, f.y);
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, f.x, f.y);
        }
        ctx.globalAlpha = 1;

        // Foreground double-rim clear glass walls & pale birch/brass collar rim
        this.renderTideJarForeground(ctx);

        ctx.restore();
    }

    private renderTideJar(ctx: CanvasRenderingContext2D): void {
        // 1. Clean pale-birch rounded coaster bar underneath
        ctx.save();
        const coasterX = -10;
        const coasterY = BOARD_H - 4;
        const coasterW = BOARD_W + 20;
        const coasterH = 14;
        const coasterR = 7;

        // Soft clean ambient contact shadow (zero shadowBlur)
        ctx.fillStyle = 'rgba(42, 54, 62, 0.10)';
        studioRoundRect(ctx, coasterX - 2, coasterY + 6, coasterW + 4, coasterH + 3, coasterR + 2);
        ctx.fill();

        // Physical 3px bottom lip
        ctx.fillStyle = '#D1C3AA';
        studioRoundRect(ctx, coasterX, coasterY + 3, coasterW, coasterH, coasterR);
        ctx.fill();

        // Pale-birch top surface
        ctx.fillStyle = '#E8DFCE';
        studioRoundRect(ctx, coasterX, coasterY, coasterW, coasterH, coasterR);
        ctx.fill();

        // Subtle crisp top highlight on coaster
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(coasterX + 8, coasterY + 1);
        ctx.lineTo(coasterX + coasterW - 8, coasterY + 1);
        ctx.stroke();
        ctx.restore();

        // 2. Crisp translucent architectural glass interior
        ctx.save();
        studioRoundRect(ctx, 0, 0, BOARD_W, BOARD_H, 22);
        ctx.clip();

        const jarGrad = ctx.createLinearGradient(0, 0, 0, BOARD_H);
        jarGrad.addColorStop(0, 'rgba(223, 240, 242, 0.56)');
        jarGrad.addColorStop(1, 'rgba(202, 231, 234, 0.44)');
        ctx.fillStyle = jarGrad;
        ctx.fillRect(0, 0, BOARD_W, BOARD_H);

        // Calm smooth pastel aqua wave band along the bottom
        ctx.fillStyle = '#B9E2DF';
        ctx.beginPath();
        ctx.moveTo(0, BOARD_H);
        for (let x = 0; x <= BOARD_W; x += 18) {
            const wy = BOARD_H - 34 + Math.sin(x * 0.025 + this.elapsed * 1.25) * 3.8;
            ctx.lineTo(x, wy);
        }
        ctx.lineTo(BOARD_W, BOARD_H);
        ctx.closePath();
        ctx.fill();

        // Gentle 1.5px white foam crest
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = 0; x <= BOARD_W; x += 14) {
            const wy = BOARD_H - 34 + Math.sin(x * 0.025 + this.elapsed * 1.25) * 3.8;
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
        }
        ctx.stroke();

        // Crisp white inner specular highlight strips along left and right glass walls
        ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
        studioRoundRect(ctx, 6, 22, 4, BOARD_H * 0.62, 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        studioRoundRect(ctx, 6, BOARD_H * 0.66, 3.5, BOARD_H * 0.14, 1.75);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
        studioRoundRect(ctx, BOARD_W - 9.5, 28, 3.5, BOARD_H * 0.48, 1.75);
        ctx.fill();

        ctx.restore();
    }

    private renderTideJarForeground(ctx: CanvasRenderingContext2D): void {
        ctx.save();

        // Outer cool coastal slate glass edge (#8BAEB6)
        ctx.strokeStyle = '#8BAEB6';
        ctx.lineWidth = 2.6;
        studioRoundRect(ctx, 0, 0, BOARD_W, BOARD_H, 22);
        ctx.stroke();

        // Crisp white inner specular glass rim
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.4;
        studioRoundRect(ctx, 2.2, 2.2, BOARD_W - 4.4, BOARD_H - 4.4, 20);
        ctx.stroke();

        // Clean slim pale-brass/birch collar bar across the top lip
        const rimX = -6;
        const rimY = -5;
        const rimW = BOARD_W + 12;
        const rimH = 10;
        const rimR = 5;

        // Subtle collar drop shadow
        ctx.fillStyle = 'rgba(42, 54, 62, 0.08)';
        studioRoundRect(ctx, rimX, rimY + 2.5, rimW, rimH, rimR);
        ctx.fill();

        // Lower edge tone (#D6C6A8)
        ctx.fillStyle = '#D6C6A8';
        studioRoundRect(ctx, rimX, rimY, rimW, rimH, rimR);
        ctx.fill();

        // Top face (#E8DFCE)
        ctx.fillStyle = '#E8DFCE';
        studioRoundRect(ctx, rimX, rimY, rimW, rimH - 2, rimR);
        ctx.fill();

        // Crisp border & subtle top highlight
        ctx.strokeStyle = 'rgba(42, 54, 62, 0.14)';
        ctx.lineWidth = 1;
        studioRoundRect(ctx, rimX + 0.5, rimY + 0.5, rimW - 1, rimH - 1, rimR);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rimX + 8, rimY + 1.8);
        ctx.lineTo(rimX + rimW - 8, rimY + 1.8);
        ctx.stroke();

        ctx.restore();
    }

    private renderEvolutionRail(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        totalH: number,
        maxW: number,
    ): void {
        const count = LANTERN_TIERS.length;
        const showLabels = maxW >= 96;
        const rowStep = Math.min(34, Math.max(24, (totalH - 20) / count));
        const railH = rowStep * count + 18;
        // Vertically center the compact card while keeping clear of top-right HUD buttons
        const railY = Math.max(y + 42, y + (totalH - railH) * 0.5);
        const pillW = Math.min(showLabels ? 142 : 44, Math.max(38, maxW));

        ctx.save();
        // Whisper-soft shadow, borderless frosted-white card (no bold outline)
        ctx.fillStyle = 'rgba(42, 54, 62, 0.045)';
        studioRoundRect(ctx, x, railY + 3, pillW, railH, 16);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        studioRoundRect(ctx, x, railY, pillW, railH, 16);
        ctx.fill();

        // Uniform fixed icon column so every label left-aligns straight
        const iconCenterX = showLabels ? x + 22 : x + pillW * 0.5;
        const labelX = x + 40;
        ctx.font = '500 10.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        for (let i = 0; i < count; i++) {
            const spec = LANTERN_TIERS[i];
            const cy = railY + 9 + rowStep * (i + 0.5);
            const r = Math.min(10, 6.2 + i * 0.42);
            const unlocked = i <= this.maxTier;

            ctx.globalAlpha = unlocked ? 1 : 0.74;
            this.renderOrb(ctx, i, iconCenterX, cy, r, 0, 1);

            ctx.globalAlpha = 1;
            if (showLabels) {
                ctx.fillStyle = unlocked ? '#2A363E' : '#5F717A';
                ctx.fillText(spec.name, labelX, cy, pillW - (labelX - x) - 12);
            }
        }
        ctx.restore();
    }

    private renderOrb(
        ctx: CanvasRenderingContext2D,
        tier: number,
        x: number,
        y: number,
        r: number,
        angle: number,
        popScale: number,
    ): void {
        const spec = LANTERN_TIERS[tier] ?? LANTERN_TIERS[0];

        ctx.save();
        ctx.translate(x, y);
        ctx.scale(popScale, popScale);

        // Soft offset ambient contact shadow (zero shadowBlur)
        ctx.fillStyle = 'rgba(42, 54, 62, 0.14)';
        ctx.beginPath();
        ctx.arc(r * 0.08, r * 0.14, r * 0.94, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(angle);

        // Clean matte two-tone smooth sphere shading
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();

        // Richer lower-right base tone
        ctx.fillStyle = spec.rim;
        ctx.fillRect(-r, -r, r * 2, r * 2);

        // Smooth matte bright top-left daylight face
        const faceGrad = ctx.createRadialGradient(
            -r * 0.34,
            -r * 0.36,
            r * 0.08,
            -r * 0.12,
            -r * 0.12,
            r * 1.18,
        );
        faceGrad.addColorStop(0, spec.fill);
        faceGrad.addColorStop(0.72, spec.fill);
        faceGrad.addColorStop(1, spec.rim);
        ctx.fillStyle = faceGrad;
        ctx.beginPath();
        ctx.arc(-r * 0.08, -r * 0.08, r * 1.02, 0, Math.PI * 2);
        ctx.fill();

        // Subtle lower-right crescent tone for crisp sculptural depth
        ctx.fillStyle = spec.rim;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.arc(-r * 0.22, -r * 0.24, r * 0.94, 0, Math.PI * 2, true);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Tiny matte top-left highlight pill (NOT plastic neon gloss)
        ctx.save();
        ctx.translate(-r * 0.36, -r * 0.42);
        ctx.rotate(-0.62);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.24, r * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Symmetrical geometric coastal inlay
        this.renderOrbDetail(ctx, tier, r);
        ctx.restore();

        // Crisp 1px subtle darker rim
        ctx.strokeStyle = spec.rim;
        ctx.lineWidth = Math.max(1, r * 0.04);
        ctx.beginPath();
        ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();
    }

    private renderOrbDetail(ctx: CanvasRenderingContext2D, tier: number, r: number): void {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        switch (tier) {
            case 0: { // Dewdrop — crisp white droplet crescent
                ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
                ctx.beginPath();
                ctx.moveTo(0, -r * 0.48);
                ctx.quadraticCurveTo(r * 0.36, -r * 0.02, r * 0.32, r * 0.16);
                ctx.arc(0, r * 0.16, r * 0.32, 0, Math.PI);
                ctx.quadraticCurveTo(-r * 0.36, -r * 0.02, 0, -r * 0.48);
                ctx.closePath();
                ctx.fill();

                ctx.fillStyle = LANTERN_TIERS[0].fill;
                ctx.beginPath();
                ctx.arc(-r * 0.08, r * 0.12, r * 0.24, 0, Math.PI * 2);
                ctx.fill();
                break;
            }

            case 1: // Sunmote — crisp white 4-point geometric star
                ctx.fillStyle = '#FFFFFF';
                this.drawStar4(ctx, 0, 0, r * 0.54, r * 0.16);
                ctx.fill();
                break;

            case 2: { // Sea Glass — crisp white faceted diamond/octagon
                const ro = r * 0.52;
                const ri = r * 0.34;
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
                ctx.lineWidth = Math.max(1, r * 0.065);
                ctx.beginPath();
                for (let i = 0; i < 8; i++) {
                    const a = (i * Math.PI) / 4 - Math.PI / 8;
                    const px = Math.cos(a) * ro;
                    const py = Math.sin(a) * ro;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.stroke();

                ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
                ctx.beginPath();
                ctx.moveTo(0, -ri);
                ctx.lineTo(ri * 0.85, 0);
                ctx.lineTo(0, ri);
                ctx.lineTo(-ri * 0.85, 0);
                ctx.closePath();
                ctx.fill();
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
                ctx.lineWidth = Math.max(0.85, r * 0.045);
                ctx.stroke();
                break;
            }

            case 3: // Star Shell — crisp cream 5-rib scallop shell fan
                ctx.fillStyle = 'rgba(255, 248, 236, 0.24)';
                ctx.strokeStyle = '#FFF8EC';
                ctx.lineWidth = Math.max(1, r * 0.055);
                ctx.beginPath();
                ctx.moveTo(0, r * 0.42);
                ctx.arc(0, r * 0.14, r * 0.52, Math.PI * 1.12, -Math.PI * 0.12);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                for (let i = -2; i <= 2; i++) {
                    const a = -Math.PI * 0.5 + i * 0.32;
                    ctx.beginPath();
                    ctx.moveTo(0, r * 0.42);
                    ctx.lineTo(Math.cos(a) * r * 0.62, r * 0.14 + Math.sin(a) * r * 0.52);
                    ctx.stroke();
                }
                break;

            case 4: // Spiral Conch — crisp cream geometric spiral arc
                ctx.strokeStyle = '#FFF8EC';
                ctx.lineWidth = Math.max(1.1, r * 0.072);
                ctx.beginPath();
                for (let t = 0; t <= Math.PI * 3.1; t += 0.2) {
                    const sr = (t / (Math.PI * 3.1)) * r * 0.56;
                    const px = Math.cos(t - Math.PI * 0.5) * sr;
                    const py = Math.sin(t - Math.PI * 0.5) * sr;
                    if (t === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.stroke();
                break;

            case 5: // Bell Jelly — crisp white bell dome + 3 smooth curved ribbons
                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.arc(0, -r * 0.04, r * 0.44, Math.PI, 0);
                ctx.closePath();
                ctx.fill();

                ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
                ctx.lineWidth = Math.max(1, r * 0.058);
                for (const ox of [-0.24, 0, 0.24]) {
                    ctx.beginPath();
                    ctx.moveTo(r * ox, -r * 0.02);
                    ctx.bezierCurveTo(
                        r * (ox + 0.1),
                        r * 0.18,
                        r * (ox - 0.1),
                        r * 0.34,
                        r * ox,
                        r * 0.5,
                    );
                    ctx.stroke();
                }
                break;

            case 6: // Paper Boat — sharp architectural origami silhouette in #4A7494 & white
                // Shaded coastal slate hull
                ctx.fillStyle = '#4A7494';
                ctx.beginPath();
                ctx.moveTo(-r * 0.58, r * 0.08);
                ctx.lineTo(r * 0.58, r * 0.08);
                ctx.lineTo(r * 0.36, r * 0.36);
                ctx.lineTo(-r * 0.36, r * 0.36);
                ctx.closePath();
                ctx.fill();

                // Architectural fold facet on hull
                ctx.fillStyle = '#385B77';
                ctx.beginPath();
                ctx.moveTo(0, r * 0.08);
                ctx.lineTo(r * 0.58, r * 0.08);
                ctx.lineTo(r * 0.36, r * 0.36);
                ctx.lineTo(0, r * 0.36);
                ctx.closePath();
                ctx.fill();

                // Crisp left/right origami sails
                ctx.fillStyle = '#FFFFFF';
                ctx.beginPath();
                ctx.moveTo(0, -r * 0.48);
                ctx.lineTo(-r * 0.3, r * 0.08);
                ctx.lineTo(0, r * 0.08);
                ctx.closePath();
                ctx.fill();

                ctx.fillStyle = '#E5EFF5';
                ctx.beginPath();
                ctx.moveTo(0, -r * 0.48);
                ctx.lineTo(r * 0.3, r * 0.08);
                ctx.lineTo(0, r * 0.08);
                ctx.closePath();
                ctx.fill();

                ctx.strokeStyle = '#4A7494';
                ctx.lineWidth = Math.max(0.85, r * 0.036);
                ctx.beginPath();
                ctx.moveTo(0, -r * 0.48);
                ctx.lineTo(-r * 0.3, r * 0.08);
                ctx.lineTo(r * 0.3, r * 0.08);
                ctx.closePath();
                ctx.stroke();
                break;

            case 7: // Tide Orb — crisp concentric white wave curls
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = Math.max(1.1, r * 0.056);
                for (let row = 0; row < 3; row++) {
                    const wy = (-0.28 + row * 0.28) * r;
                    const halfW = (row === 1 ? 0.54 : 0.42) * r;
                    ctx.beginPath();
                    ctx.moveTo(-halfW, wy);
                    ctx.quadraticCurveTo(-halfW * 0.5, wy - r * 0.14, 0, wy);
                    ctx.quadraticCurveTo(halfW * 0.5, wy + r * 0.14, halfW, wy);
                    ctx.stroke();
                }
                // Minimal curl caps
                ctx.beginPath();
                ctx.arc(-r * 0.22, -r * 0.35, r * 0.08, Math.PI * 0.2, Math.PI * 1.4);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(r * 0.22, r * 0.34, r * 0.08, -Math.PI * 0.8, Math.PI * 0.4);
                ctx.stroke();
                break;

            case 8: // Starlight Lantern — minimalist brass cap, slender vertical ribs, cream star cutouts
                ctx.fillStyle = '#B87C22';
                studioRoundRect(ctx, -r * 0.3, -r * 0.68, r * 0.6, r * 0.12, r * 0.04);
                ctx.fill();
                studioRoundRect(ctx, -r * 0.3, r * 0.56, r * 0.6, r * 0.12, r * 0.04);
                ctx.fill();

                ctx.strokeStyle = 'rgba(255, 248, 224, 0.92)';
                ctx.lineWidth = Math.max(0.95, r * 0.038);
                ctx.beginPath();
                ctx.ellipse(0, 0, r * 0.46, r * 0.56, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.beginPath();
                ctx.ellipse(0, 0, r * 0.22, r * 0.56, 0, 0, Math.PI * 2);
                ctx.stroke();

                ctx.fillStyle = '#FFF8E2';
                this.drawStar4(ctx, 0, 0, r * 0.24, r * 0.075);
                ctx.fill();
                this.drawStar4(ctx, -r * 0.34, -r * 0.16, r * 0.1, r * 0.032);
                ctx.fill();
                this.drawStar4(ctx, r * 0.34, r * 0.18, r * 0.1, r * 0.032);
                ctx.fill();
                break;

            case 9: // Moon Lantern — crisp gold-bordered geometric crescent moon & constellation dots
                ctx.strokeStyle = '#E2B649';
                ctx.lineWidth = Math.max(1, r * 0.038);
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
                ctx.stroke();

                // Crescent moon with crisp gold border
                ctx.save();
                ctx.fillStyle = '#FFF4C8';
                ctx.strokeStyle = '#D6A22F';
                ctx.lineWidth = Math.max(1, r * 0.036);
                ctx.beginPath();
                ctx.arc(-r * 0.06, 0, r * 0.4, 0.48, Math.PI * 2 - 0.48);
                ctx.arc(r * 0.12, -r * 0.02, r * 0.32, Math.PI * 1.48, Math.PI * 0.52, true);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();

                // Minimal constellation dots
                ctx.fillStyle = '#E2B649';
                const dots: Array<[number, number, number]> = [
                    [r * 0.28, -r * 0.28, r * 0.055],
                    [r * 0.44, -r * 0.06, r * 0.04],
                    [r * 0.3, r * 0.2, r * 0.048],
                    [-r * 0.44, -r * 0.32, r * 0.036],
                ];
                for (const [dx, dy, dr] of dots) {
                    ctx.beginPath();
                    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
                    ctx.fill();
                }
                break;
        }
        ctx.restore();
    }

    private drawStar4(
        ctx: CanvasRenderingContext2D,
        cx: number,
        cy: number,
        outer: number,
        inner: number,
    ): void {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const rad = i % 2 === 0 ? outer : inner;
            const ang = (i * Math.PI) / 4;
            const px = cx + Math.cos(ang) * rad;
            const py = cy + Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
    }
}
