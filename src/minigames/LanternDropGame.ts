import type { AudioEngine } from '../environment/AudioEngine';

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
    { name: 'Dewdrop', radius: 15, points: 2, fill: '#b7f5ef', rim: '#6ad9ce', glow: 'rgba(124,247,228,0.45)', midi: 64 },
    { name: 'Sunmote', radius: 21, points: 6, fill: '#ffe285', rim: '#e6a932', glow: 'rgba(245,200,76,0.5)', midi: 67 },
    { name: 'Sea Glass', radius: 27, points: 12, fill: '#7ce3d2', rim: '#37a999', glow: 'rgba(124,227,210,0.45)', midi: 69 },
    { name: 'Star Shell', radius: 34, points: 22, fill: '#f7a69c', rim: '#d96960', glow: 'rgba(247,166,156,0.45)', midi: 71 },
    { name: 'Spiral Conch', radius: 41, points: 36, fill: '#e89566', rim: '#b85c34', glow: 'rgba(232,149,102,0.45)', midi: 74 },
    { name: 'Bell Jelly', radius: 49, points: 56, fill: '#9bc4ff', rim: '#5889db', glow: 'rgba(137,184,255,0.5)', midi: 76 },
    { name: 'Paper Boat', radius: 58, points: 84, fill: '#f4ecd8', rim: '#c4b18e', glow: 'rgba(244,236,216,0.45)', midi: 79 },
    { name: 'Tide Orb', radius: 68, points: 120, fill: '#4c82a8', rim: '#244d6e', glow: 'rgba(116,184,235,0.52)', midi: 81 },
    { name: 'Starlight Lantern', radius: 79, points: 170, fill: '#f6c065', rim: '#c47427', glow: 'rgba(246,192,101,0.62)', midi: 83 },
    { name: 'Moon Lantern', radius: 91, points: 300, fill: '#fff4cf', rim: '#e8c26b', glow: 'rgba(255,244,207,0.82)', midi: 88 },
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

        for (let i = 0; i < 24; i++) {
            this.bgMotes.push({
                x: Math.random(),
                y: Math.random(),
                r: 0.9 + Math.random() * 1.8,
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

        // Compute centered jar layout leaving headroom for the top console HUD pill
        const padTop = 58;
        const padBottom = 16;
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
            this.spawnBurst(mx, my, '#fff4cf', 28, 220);
            this.spawnBurst(mx, my, '#7cf7e4', 16, 160);
            this.floats.push({
                x: mx,
                y: my - 12,
                text: `LUNAR BURST +${pts}`,
                color: '#fff4cf',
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
            color: nextTier >= 8 ? '#fff4cf' : '#f5f5f7',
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

        // 1. Coastal twilight backdrop
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, '#0b1824');
        bgGrad.addColorStop(0.55, '#122737');
        bgGrad.addColorStop(1, '#183747');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Soft moon glow behind jar
        const moonGlow = ctx.createRadialGradient(w * 0.5, h * 0.28, 10, w * 0.5, h * 0.28, Math.max(w, h) * 0.55);
        moonGlow.addColorStop(0, 'rgba(137, 184, 255, 0.14)');
        moonGlow.addColorStop(0.5, 'rgba(124, 247, 228, 0.05)');
        moonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = moonGlow;
        ctx.fillRect(0, 0, w, h);

        // Ambient drifting motes
        for (const m of this.bgMotes) {
            const alpha = 0.2 + 0.22 * Math.sin(this.elapsed * 1.8 + m.phase);
            ctx.fillStyle = `rgba(245, 232, 196, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Optional side evolution legend when desktop/landscape viewport has extra horizontal space
        const sideMargin = this.boardOriginX;
        if (sideMargin >= 112) {
            this.renderEvolutionRail(ctx, this.boardOriginX + BOARD_W * this.boardScale + 22, this.boardOriginY + 12, BOARD_H * this.boardScale - 24);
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

        // Glass tide-jar interior
        this.renderTideJar(ctx);

        // Danger overflow line
        const dangerRatio = Math.min(1, this.overflowTimer / OVERFLOW_GRACE_SEC);
        const dangerPulse = dangerRatio > 0 ? 0.55 + 0.45 * Math.sin(this.elapsed * 14) : 0.25;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = dangerRatio > 0 ? 2 : 1.25;
        ctx.strokeStyle =
            dangerRatio > 0
                ? `rgba(255, 138, 122, ${(0.45 + 0.55 * dangerPulse).toFixed(3)})`
                : 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.moveTo(8, DANGER_Y);
        ctx.lineTo(BOARD_W - 8, DANGER_Y);
        ctx.stroke();
        ctx.setLineDash([]);
        if (dangerRatio > 0) {
            // Subtle progress bar along the danger line
            ctx.fillStyle = 'rgba(255, 138, 122, 0.78)';
            ctx.fillRect(8, DANGER_Y - 1.5, (BOARD_W - 16) * dangerRatio, 3);
        }
        ctx.restore();

        // Aim guide & held orb
        if (this.state === 'playing' && this.dropCooldown <= 0.14) {
            const spec = LANTERN_TIERS[this.currentTier];
            const guideGrad = ctx.createLinearGradient(0, DROP_Y + spec.radius, 0, BOARD_H);
            guideGrad.addColorStop(0, 'rgba(255, 245, 220, 0.36)');
            guideGrad.addColorStop(1, 'rgba(255, 245, 220, 0.02)');
            ctx.strokeStyle = guideGrad;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 5]);
            ctx.beginPath();
            ctx.moveTo(this.aimX, DROP_Y + spec.radius);
            ctx.lineTo(this.aimX, BOARD_H - 4);
            ctx.stroke();
            ctx.setLineDash([]);

            this.renderOrb(ctx, this.currentTier, this.aimX, DROP_Y, spec.radius, 0, 1);
        }

        // Settled & falling orbs
        for (const o of this.orbs) {
            this.renderOrb(ctx, o.tier, o.x, o.y, o.r, o.angle, o.popScale);
        }

        // Merge burst particles
        for (const p of this.particles) {
            const alpha = Math.max(0, p.life / p.maxLife);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Floating score popups
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const f of this.floats) {
            const alpha = Math.min(1, (f.life / f.maxLife) * 1.4);
            ctx.globalAlpha = alpha;
            ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
            ctx.fillStyle = 'rgba(8, 16, 24, 0.55)';
            ctx.fillText(f.text, f.x + 1, f.y + 1.5);
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, f.x, f.y);
        }
        ctx.globalAlpha = 1;

        // Foreground glass specular rim
        ctx.strokeStyle = 'rgba(220, 242, 255, 0.28)';
        ctx.lineWidth = 2.2;
        this.roundRectPath(ctx, 0, 0, BOARD_W, BOARD_H, 20);
        ctx.stroke();

        ctx.restore();
    }

    private renderTideJar(ctx: CanvasRenderingContext2D): void {
        ctx.save();
        this.roundRectPath(ctx, 0, 0, BOARD_W, BOARD_H, 20);
        ctx.clip();

        // Frosted sea-glass interior fill
        const jarGrad = ctx.createLinearGradient(0, 0, 0, BOARD_H);
        jarGrad.addColorStop(0, 'rgba(16, 36, 52, 0.58)');
        jarGrad.addColorStop(0.65, 'rgba(13, 34, 48, 0.72)');
        jarGrad.addColorStop(1, 'rgba(22, 58, 74, 0.86)');
        ctx.fillStyle = jarGrad;
        ctx.fillRect(0, 0, BOARD_W, BOARD_H);

        // Subtle animated coastal tide shimmer at the bottom of the jar
        ctx.fillStyle = 'rgba(124, 247, 228, 0.055)';
        ctx.beginPath();
        ctx.moveTo(0, BOARD_H);
        for (let x = 0; x <= BOARD_W; x += 24) {
            const wy = BOARD_H - 34 + Math.sin(x * 0.03 + this.elapsed * 1.6) * 5;
            ctx.lineTo(x, wy);
        }
        ctx.lineTo(BOARD_W, BOARD_H);
        ctx.closePath();
        ctx.fill();

        // Vertical glass reflection highlight on left edge
        const hlGrad = ctx.createLinearGradient(6, 0, 24, 0);
        hlGrad.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
        hlGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = hlGrad;
        ctx.fillRect(6, 16, 18, BOARD_H - 32);

        ctx.restore();
    }

    private renderEvolutionRail(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        totalH: number,
    ): void {
        const count = LANTERN_TIERS.length;
        const step = totalH / count;
        ctx.save();
        ctx.font = '500 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < count; i++) {
            const spec = LANTERN_TIERS[i];
            const cy = y + step * (i + 0.5);
            const r = Math.min(11, 5 + i * 0.65);
            const unlocked = i <= this.maxTier;
            ctx.globalAlpha = unlocked ? 0.95 : 0.42;
            this.renderOrb(ctx, i, x + 12, cy, r, 0, 1);
            ctx.fillStyle = unlocked ? '#f5f5f7' : 'rgba(245,245,247,0.55)';
            ctx.fillText(spec.name, x + 28, cy);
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

        // Soft outer halo for luminous tiers (Sunmote, Starlight, Moon Lantern)
        if (tier === 1 || tier >= 8) {
            const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.38);
            halo.addColorStop(0, spec.glow);
            halo.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.rotate(angle);

        // Base glossy sphere gradient
        const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.1, 0, 0, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.28, spec.fill);
        grad.addColorStop(1, spec.rim);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // Crisp rim stroke
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.lineWidth = Math.max(1, r * 0.045);
        ctx.stroke();

        // Tier-specific coastal emblem inside the orb
        this.renderOrbDetail(ctx, tier, r);

        // Top-left glass specular dot
        ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    private renderOrbDetail(ctx: CanvasRenderingContext2D, tier: number, r: number): void {
        ctx.save();
        switch (tier) {
            case 0: // Dewdrop — inner pearl dot
                ctx.fillStyle = 'rgba(255,255,255,0.55)';
                ctx.beginPath();
                ctx.arc(r * 0.18, r * 0.2, r * 0.16, 0, Math.PI * 2);
                ctx.fill();
                break;

            case 1: // Sunmote — 4-point star
                ctx.fillStyle = '#fff9df';
                this.drawStar4(ctx, 0, 0, r * 0.58, r * 0.18);
                ctx.fill();
                break;

            case 2: // Sea Glass — faceted sea-glass diamond
                ctx.strokeStyle = 'rgba(255,255,255,0.52)';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(0, -r * 0.48);
                ctx.lineTo(r * 0.42, 0);
                ctx.lineTo(0, r * 0.48);
                ctx.lineTo(-r * 0.42, 0);
                ctx.closePath();
                ctx.stroke();
                break;

            case 3: // Star Shell — scalloped shell fan ribs
                ctx.strokeStyle = 'rgba(255,245,240,0.6)';
                ctx.lineWidth = 1.4;
                for (let i = -2; i <= 2; i++) {
                    const a = -Math.PI * 0.5 + i * 0.34;
                    ctx.beginPath();
                    ctx.moveTo(0, r * 0.36);
                    ctx.lineTo(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68);
                    ctx.stroke();
                }
                break;

            case 4: // Spiral Conch — spiral whorl
                ctx.strokeStyle = 'rgba(255,244,230,0.68)';
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                for (let t = 0; t < Math.PI * 3.2; t += 0.25) {
                    const sr = (t / (Math.PI * 3.2)) * r * 0.62;
                    const px = Math.cos(t) * sr;
                    const py = Math.sin(t) * sr;
                    if (t === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.stroke();
                break;

            case 5: // Bell Jelly — dome + 3 tiny tentacles
                ctx.fillStyle = 'rgba(240,248,255,0.58)';
                ctx.beginPath();
                ctx.arc(0, -r * 0.08, r * 0.44, Math.PI, 0);
                ctx.closePath();
                ctx.fill();
                ctx.strokeStyle = 'rgba(240,248,255,0.62)';
                ctx.lineWidth = 1.6;
                for (const ox of [-0.22, 0, 0.22]) {
                    ctx.beginPath();
                    ctx.moveTo(r * ox, -r * 0.06);
                    ctx.quadraticCurveTo(r * (ox + 0.08), r * 0.22, r * (ox - 0.05), r * 0.48);
                    ctx.stroke();
                }
                break;

            case 6: // Paper Boat — origami hull & sail
                ctx.fillStyle = 'rgba(130, 102, 68, 0.24)';
                ctx.strokeStyle = 'rgba(92, 72, 48, 0.62)';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(-r * 0.55, r * 0.08);
                ctx.lineTo(r * 0.55, r * 0.08);
                ctx.lineTo(r * 0.34, r * 0.36);
                ctx.lineTo(-r * 0.34, r * 0.36);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(-r * 0.28, r * 0.08);
                ctx.lineTo(0, -r * 0.45);
                ctx.lineTo(r * 0.28, r * 0.08);
                ctx.closePath();
                ctx.fillStyle = 'rgba(255, 253, 245, 0.8)';
                ctx.fill();
                ctx.stroke();
                break;

            case 7: // Tide Orb — crescent + double wave
                ctx.strokeStyle = 'rgba(218, 244, 255, 0.72)';
                ctx.lineWidth = 2;
                for (const wy of [-0.08, 0.22]) {
                    ctx.beginPath();
                    ctx.moveTo(-r * 0.52, r * wy);
                    ctx.quadraticCurveTo(-r * 0.2, r * (wy - 0.18), 0, r * wy);
                    ctx.quadraticCurveTo(r * 0.2, r * (wy + 0.18), r * 0.52, r * wy);
                    ctx.stroke();
                }
                ctx.fillStyle = 'rgba(255, 244, 207, 0.85)';
                this.drawStar4(ctx, 0, -r * 0.36, r * 0.18, r * 0.06);
                ctx.fill();
                break;

            case 8: // Starlight Lantern — wooden rim caps + shoji ribs
                ctx.fillStyle = 'rgba(84, 48, 22, 0.78)';
                ctx.fillRect(-r * 0.34, -r * 0.72, r * 0.68, r * 0.14);
                ctx.fillRect(-r * 0.34, r * 0.58, r * 0.68, r * 0.14);
                ctx.strokeStyle = 'rgba(130, 72, 24, 0.38)';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.ellipse(0, 0, r * 0.42, r * 0.62, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(0, -r * 0.58);
                ctx.lineTo(0, r * 0.58);
                ctx.stroke();
                ctx.fillStyle = 'rgba(255, 252, 232, 0.88)';
                this.drawStar4(ctx, 0, 0, r * 0.3, r * 0.09);
                ctx.fill();
                break;

            case 9: // Moon Lantern — radiant crescent & celestial ring
                ctx.strokeStyle = 'rgba(184, 138, 48, 0.48)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
                ctx.stroke();
                ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
                ctx.beginPath();
                ctx.arc(-r * 0.04, 0, r * 0.36, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = LANTERN_TIERS[9].fill;
                ctx.beginPath();
                ctx.arc(r * 0.12, -r * 0.06, r * 0.28, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
                this.drawStar4(ctx, r * 0.3, -r * 0.26, r * 0.16, r * 0.05);
                ctx.fill();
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

    private roundRectPath(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        r: number,
    ): void {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }
}
