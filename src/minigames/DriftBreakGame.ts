import type { AudioEngine } from '../environment/AudioEngine';
import type { SoloCanvasGame, SoloGameCallbacks, SoloGameState } from './soloTypes';
import {
    TACTILE_PALETTE,
    drawMinimalBackdrop,
    drawTactileTray,
    studioRoundRect,
} from './studioCraft';

type PowerUpKind = 'wide' | 'multi' | 'pierce';

interface Brick {
    x: number;
    y: number;
    w: number;
    h: number;
    hp: number;
    maxHp: number;
    color: string;
    lipColor: string;
    powerUp: PowerUpKind | null;
}

interface Ball {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    stuck: boolean;
    trail: { x: number; y: number }[];
}

interface PowerUpDrop {
    x: number;
    y: number;
    vy: number;
    kind: PowerUpKind;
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
    shape: 'circle' | 'diamond';
    rot: number;
    vRot: number;
}

interface Mote {
    x: number;
    y: number;
    r: number;
    speed: number;
    phase: number;
    teal: boolean;
}

const LOGICAL_W = 480;
const LOGICAL_H = 380;
const PADDLE_Y = LOGICAL_H - 34;
const PADDLE_BASE_W = 92;
const PADDLE_H = 12;
const BALL_R = 7.5;
const TOP_MARGIN = 58;

const SEA_COLORS = [
    { main: '#68C9BC', lip: '#4BA69A' }, // Seafoam
    { main: '#6DA5E6', lip: '#4E82C2' }, // Sky
    { main: '#9E8CE0', lip: '#7B69BE' }, // Lavender
    { main: '#EE9F6E', lip: '#CA7E4E' }, // Apricot
] as const;

const CORAL_COLOR = { main: '#EA7668', lip: '#C5574B' };
const GOLD_COLOR = { main: '#F4C44E', lip: '#CF9F2D' };

export class DriftBreakGame implements SoloCanvasGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: SoloGameCallbacks;

    private active = false;
    private disposed = false;
    private rafId = 0;
    private lastMs = 0;
    private elapsed = 0;

    private cssW = 480;
    private cssH = 380;
    private scale = 1;
    private offsetX = 0;
    private offsetY = 0;

    private state: SoloGameState = 'ready';
    private score = 0;
    private wave = 1;
    private lives = 3;
    private bricksBroken = 0;
    private combo = 0;

    private paddleX = LOGICAL_W * 0.5;
    private paddleW = PADDLE_BASE_W;
    private wideTimer = 0;
    private pierceTimer = 0;
    private shakeTime = 0;

    private bricks: Brick[] = [];
    private balls: Ball[] = [];
    private drops: PowerUpDrop[] = [];
    private sparks: Spark[] = [];
    private motes: Mote[] = [];

    private keyLeft = false;
    private keyRight = false;
    private pointerActive = false;

    private readonly onPointerDownBound = (e: PointerEvent): void => {
        if (!this.active || this.state !== 'playing') return;
        if ((e.target as HTMLElement | null)?.closest('button')) return;
        e.preventDefault();
        this.audio.init();
        this.pointerActive = true;
        this.movePaddleToClientX(e.clientX);
        this.launchStuckBalls();
    };

    private readonly onPointerMoveBound = (e: PointerEvent): void => {
        if (!this.active || this.state !== 'playing') return;
        if (!this.pointerActive && e.pointerType === 'touch') return;
        this.movePaddleToClientX(e.clientX);
    };

    private readonly onPointerUpBound = (): void => {
        this.pointerActive = false;
    };

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: SoloGameCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('DriftBreakGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        for (let i = 0; i < 20; i++) {
            this.motes.push({
                x: Math.random() * LOGICAL_W,
                y: Math.random() * LOGICAL_H,
                r: 1.8 + Math.random() * 2.4,
                speed: 8 + Math.random() * 14,
                phase: Math.random() * Math.PI * 2,
                teal: i % 2 === 1,
            });
        }

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        window.addEventListener('pointermove', this.onPointerMoveBound);
        window.addEventListener('pointerup', this.onPointerUpBound);
        window.addEventListener('pointercancel', this.onPointerUpBound);

        this.resize();
        this.buildWave(1);
        this.resetBallOnPaddle();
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
            this.keyLeft = false;
            this.keyRight = false;
            this.pointerActive = false;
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

        this.scale = Math.min(w / LOGICAL_W, h / LOGICAL_H);
        this.offsetX = (w - LOGICAL_W * this.scale) * 0.5;
        this.offsetY = (h - LOGICAL_H * this.scale) * 0.5;
    }

    public startRun(): void {
        this.score = 0;
        this.wave = 1;
        this.lives = 3;
        this.bricksBroken = 0;
        this.combo = 0;
        this.wideTimer = 0;
        this.pierceTimer = 0;
        this.paddleW = PADDLE_BASE_W;
        this.paddleX = LOGICAL_W * 0.5;
        this.drops = [];
        this.sparks = [];
        this.state = 'playing';
        this.buildWave(1);
        this.resetBallOnPaddle();
        this.emitSnapshot();
    }

    public handleKeyDown(code: string): boolean {
        if (this.state !== 'playing') {
            if (code === 'Space' || code === 'Enter') {
                this.audio.init();
                this.startRun();
                return true;
            }
            return false;
        }
        if (code === 'ArrowLeft' || code === 'KeyA') {
            this.keyLeft = true;
            return true;
        }
        if (code === 'ArrowRight' || code === 'KeyD') {
            this.keyRight = true;
            return true;
        }
        if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
            this.audio.init();
            this.launchStuckBalls();
            return true;
        }
        return false;
    }

    public handleKeyUp(code: string): void {
        if (code === 'ArrowLeft' || code === 'KeyA') this.keyLeft = false;
        if (code === 'ArrowRight' || code === 'KeyD') this.keyRight = false;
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

    private movePaddleToClientX(clientX: number): void {
        const rect = this.canvas.getBoundingClientRect();
        const lx = (clientX - rect.left - this.offsetX) / Math.max(0.01, this.scale);
        const halfW = this.paddleW * 0.5;
        this.paddleX = Math.max(halfW + 8, Math.min(LOGICAL_W - halfW - 8, lx));
    }

    private resetBallOnPaddle(): void {
        this.balls = [
            {
                x: this.paddleX,
                y: PADDLE_Y - BALL_R - 2,
                vx: 0,
                vy: 0,
                r: BALL_R,
                stuck: true,
                trail: [],
            },
        ];
    }

    private launchStuckBalls(): void {
        const baseSpeed = Math.min(340, 235 + (this.wave - 1) * 14);
        for (const b of this.balls) {
            if (!b.stuck) continue;
            b.stuck = false;
            const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.42;
            b.vx = Math.cos(angle) * baseSpeed;
            b.vy = Math.sin(angle) * baseSpeed;
            this.audio.playWaterPlop(1.18, 0.14);
        }
    }

    private buildWave(waveNum: number): void {
        this.bricks = [];
        const cols = 8;
        const rows = 5;
        const gap = 6;
        const padX = 24;
        const bw = (LOGICAL_W - padX * 2 - gap * (cols - 1)) / cols;
        const bh = 20;
        const pattern = (waveNum - 1) % 6;

        const powerPool: PowerUpKind[] = ['wide', 'multi', 'pierce'];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                let hp = 1;
                if (pattern === 0) {
                    hp = r === 0 ? 2 : 1;
                } else if (pattern === 1) {
                    if (Math.abs(c - 3.5) + r > 5) continue;
                    hp = r <= 1 ? 2 : 1;
                } else if (pattern === 2) {
                    if ((r + c) % 2 === 1 && r > 0 && r < 4) continue;
                    hp = r === 0 || r === 4 ? 2 : 1;
                } else if (pattern === 3) {
                    if (r === 2 && (c === 3 || c === 4)) continue;
                    hp = (c === 0 || c === cols - 1 || r === 0) ? 2 : 1;
                } else if (pattern === 4) {
                    if ((c === 1 || c === 6) && r >= 2) continue;
                    hp = r % 2 === 0 ? 2 : 1;
                } else {
                    hp = (r <= 1 || c === 3 || c === 4) ? 2 : 1;
                }

                const isGold = Math.random() < 0.14;
                const powerUp = isGold ? powerPool[Math.floor(Math.random() * powerPool.length)]! : null;
                const palette = isGold
                    ? GOLD_COLOR
                    : hp >= 2
                      ? CORAL_COLOR
                      : SEA_COLORS[(r + waveNum) % SEA_COLORS.length]!;
                this.bricks.push({
                    x: padX + c * (bw + gap),
                    y: TOP_MARGIN + r * (bh + gap),
                    w: bw,
                    h: bh,
                    hp: isGold ? 1 : hp,
                    maxHp: isGold ? 1 : hp,
                    color: palette.main,
                    lipColor: palette.lip,
                    powerUp,
                });
            }
        }
    }

    private emitSnapshot(): void {
        this.callbacks.onSnapshot({
            state: this.state,
            score: this.score,
            primaryStatLabel: 'Wave',
            primaryStatValue: `W${this.wave}`,
            secondaryStatLabel: 'Lives',
            secondaryStatValue: '●'.repeat(Math.max(0, this.lives)) || '—',
            actionLabel: null,
            overMetricALabel: 'Wave',
            overMetricAValue: `W${this.wave}`,
            overMetricBLabel: 'Bricks',
            overMetricBValue: String(this.bricksBroken),
        });
    }

    private spawnSparks(x: number, y: number, color: string, count = 8): void {
        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 40 + Math.random() * 110;
            this.sparks.push({
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 2.0 + Math.random() * 2.4,
                color,
                life: 0,
                maxLife: 0.3 + Math.random() * 0.25,
                shape: i % 2 === 0 ? 'circle' : 'diamond',
                rot: Math.random() * Math.PI,
                vRot: (Math.random() - 0.5) * 6,
            });
        }
    }

    private applyPowerUp(kind: PowerUpKind): void {
        this.audio.playResourceChime('sunmotes');
        navigator.vibrate?.(10);
        this.score += 75;
        if (kind === 'wide') {
            this.wideTimer = 12;
            this.paddleW = PADDLE_BASE_W * 1.45;
        } else if (kind === 'pierce') {
            this.pierceTimer = 7;
        } else if (kind === 'multi') {
            const baseSpeed = Math.min(340, 235 + (this.wave - 1) * 14);
            const src = this.balls[0];
            if (src && this.balls.length < 3) {
                const toAdd = Math.min(2, 3 - this.balls.length);
                for (let i = 0; i < toAdd; i++) {
                    const spread = (i === 0 ? -0.45 : 0.45);
                    const ang = Math.atan2(src.vy || -1, src.vx || 0.2) + spread;
                    this.balls.push({
                        x: src.x,
                        y: src.y,
                        vx: Math.cos(ang) * baseSpeed,
                        vy: -Math.abs(Math.sin(ang) * baseSpeed) - 40,
                        r: BALL_R,
                        stuck: false,
                        trail: [],
                    });
                }
            }
        }
        this.emitSnapshot();
    }

    private readonly tick = (nowMs: number): void => {
        if (!this.active || this.disposed) {
            this.rafId = 0;
            return;
        }
        const dt = Math.min(0.04, Math.max(0.001, (nowMs - this.lastMs) * 0.001));
        this.lastMs = nowMs;
        this.elapsed += dt;

        this.update(dt);
        this.render();
        this.rafId = requestAnimationFrame(this.tick);
    };

    private update(dt: number): void {
        for (const m of this.motes) {
            m.y -= m.speed * dt;
            if (m.y < -10) {
                m.y = LOGICAL_H + 10;
                m.x = Math.random() * LOGICAL_W;
            }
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
            s.vy += 120 * dt;
            s.rot += s.vRot * dt;
        }
        if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

        if (this.state !== 'playing') return;

        if (this.wideTimer > 0) {
            this.wideTimer = Math.max(0, this.wideTimer - dt);
            if (this.wideTimer === 0) this.paddleW = PADDLE_BASE_W;
        }
        if (this.pierceTimer > 0) {
            this.pierceTimer = Math.max(0, this.pierceTimer - dt);
        }

        const keySpeed = 340;
        const halfW = this.paddleW * 0.5;
        if (this.keyLeft) this.paddleX -= keySpeed * dt;
        if (this.keyRight) this.paddleX += keySpeed * dt;
        this.paddleX = Math.max(halfW + 8, Math.min(LOGICAL_W - halfW - 8, this.paddleX));

        // Update falling power-ups
        for (let i = this.drops.length - 1; i >= 0; i--) {
            const d = this.drops[i]!;
            d.y += d.vy * dt;
            if (d.y >= PADDLE_Y - 10 && d.y <= PADDLE_Y + PADDLE_H + 8 && Math.abs(d.x - this.paddleX) <= halfW + 10) {
                this.spawnSparks(d.x, d.y, '#F4C44E', 10);
                this.applyPowerUp(d.kind);
                this.drops.splice(i, 1);
                continue;
            }
            if (d.y > LOGICAL_H + 20) {
                this.drops.splice(i, 1);
            }
        }

        const piercing = this.pierceTimer > 0;
        for (let bi = this.balls.length - 1; bi >= 0; bi--) {
            const b = this.balls[bi]!;
            if (b.stuck) {
                b.x = this.paddleX;
                b.y = PADDLE_Y - b.r - 2;
                continue;
            }

            b.trail.push({ x: b.x, y: b.y });
            if (b.trail.length > 7) b.trail.shift();

            b.x += b.vx * dt;
            b.y += b.vy * dt;

            // Walls
            if (b.x - b.r < 6) {
                b.x = 6 + b.r;
                b.vx = Math.abs(b.vx);
                this.audio.playWaterPlop(0.95, 0.06);
            } else if (b.x + b.r > LOGICAL_W - 6) {
                b.x = LOGICAL_W - 6 - b.r;
                b.vx = -Math.abs(b.vx);
                this.audio.playWaterPlop(0.95, 0.06);
            }
            if (b.y - b.r < 6) {
                b.y = 6 + b.r;
                b.vy = Math.abs(b.vy);
                this.audio.playWaterPlop(1.02, 0.06);
            }

            // Paddle bounce
            if (
                b.vy > 0 &&
                b.y + b.r >= PADDLE_Y &&
                b.y - b.r <= PADDLE_Y + PADDLE_H &&
                b.x >= this.paddleX - halfW - b.r &&
                b.x <= this.paddleX + halfW + b.r
            ) {
                const norm = Math.max(-1, Math.min(1, (b.x - this.paddleX) / halfW));
                const speed = Math.hypot(b.vx, b.vy);
                const bounceAngle = -Math.PI * 0.5 + norm * 1.08;
                b.vx = Math.cos(bounceAngle) * speed;
                b.vy = Math.sin(bounceAngle) * speed;
                b.y = PADDLE_Y - b.r - 1;
                this.combo = 0;
                this.audio.playWaterPlop(1.12, 0.12);
                this.spawnSparks(b.x, PADDLE_Y, '#68C9BC', 5);
            }

            // Brick collisions
            for (let i = this.bricks.length - 1; i >= 0; i--) {
                const br = this.bricks[i]!;
                const nearX = Math.max(br.x, Math.min(b.x, br.x + br.w));
                const nearY = Math.max(br.y, Math.min(b.y, br.y + br.h));
                const dx = b.x - nearX;
                const dy = b.y - nearY;
                if (dx * dx + dy * dy > b.r * b.r) continue;

                if (!piercing) {
                    if (Math.abs(dx) > Math.abs(dy)) b.vx = -b.vx;
                    else b.vy = -b.vy;
                }

                br.hp -= 1;
                this.combo += 1;
                this.audio.playGlassKalimbaNote(Math.min(88, 60 + this.combo * 2));
                if (br.hp <= 0) {
                    this.bricksBroken += 1;
                    this.score += 20 + Math.min(40, this.combo * 4);
                    this.spawnSparks(br.x + br.w * 0.5, br.y + br.h * 0.5, br.color, 9);
                    if (br.powerUp) {
                        this.drops.push({
                            x: br.x + br.w * 0.5,
                            y: br.y + br.h * 0.5,
                            vy: 112,
                            kind: br.powerUp,
                        });
                    }
                    this.bricks.splice(i, 1);
                    this.shakeTime = 0.08;
                    this.emitSnapshot();
                } else {
                    this.score += 10;
                    this.spawnSparks(nearX, nearY, '#F2A499', 5);
                    this.emitSnapshot();
                }
                if (!piercing) break;
            }

            if (b.y - b.r > LOGICAL_H + 14) {
                this.balls.splice(bi, 1);
            }
        }

        // Check lost life
        if (this.balls.length === 0) {
            this.lives -= 1;
            this.combo = 0;
            this.drops = [];
            this.audio.playWaterPlop(0.62, 0.22);
            if (this.lives <= 0) {
                this.state = 'gameover';
                this.emitSnapshot();
                this.callbacks.onGameOver({
                    score: this.score,
                    metricA: this.wave,
                    metricB: this.bricksBroken,
                    overMetricALabel: 'Wave',
                    overMetricAValue: `W${this.wave}`,
                    overMetricBLabel: 'Bricks',
                    overMetricBValue: String(this.bricksBroken),
                });
                return;
            }
            this.resetBallOnPaddle();
            this.emitSnapshot();
        }

        // Wave cleared!
        if (this.bricks.length === 0) {
            this.wave += 1;
            this.lives = Math.min(3, this.lives + 1);
            this.score += 150 + this.wave * 35;
            this.drops = [];
            this.audio.playMilestoneCue();
            this.buildWave(this.wave);
            this.resetBallOnPaddle();
            this.emitSnapshot();
        }
    }

    private render(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        drawMinimalBackdrop(ctx, w, h, 'sky');

        ctx.save();
        const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * 4 : 0;
        const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * 4 : 0;
        ctx.translate(this.offsetX + shakeX, this.offsetY + shakeY);
        ctx.scale(this.scale, this.scale);

        // Sculpted frosted-white/sky arena tray
        drawTactileTray(ctx, 4, 4, LOGICAL_W - 8, LOGICAL_H - 8, 16, {
            fill: '#F7FAF9',
            lipColor: '#DCE5E6',
            borderColor: 'rgba(42, 54, 62, 0.08)',
            lipDepth: 3,
            shadowOffsetY: 6,
        });

        // Clip interior playfield cleanly inside the arena tray
        ctx.save();
        studioRoundRect(ctx, 4, 4, LOGICAL_W - 8, LOGICAL_H - 8, 16);
        ctx.clip();

        // Soft pastel floating ambient dots
        for (const m of this.motes) {
            const pulse = 0.72 + Math.sin(this.elapsed * 2 + m.phase) * 0.28;
            const alpha = (m.teal ? 0.22 : 0.5) * pulse;
            ctx.fillStyle = m.teal
                ? `rgba(110,185,180,${alpha.toFixed(3)})`
                : `rgba(255,255,255,${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Subtle recessed paddle rail track
        ctx.fillStyle = 'rgba(95, 113, 122, 0.09)';
        studioRoundRect(ctx, 18, PADDLE_Y + PADDLE_H * 0.5 - 2, LOGICAL_W - 36, 4, 2);
        ctx.fill();

        // Matte coastal pastel bricks
        for (const br of this.bricks) {
            const r = 5.5;

            // Whisper ambient contact shadow under each brick
            ctx.fillStyle = 'rgba(42, 54, 62, 0.08)';
            studioRoundRect(ctx, br.x, br.y + 2, br.w, br.h, r);
            ctx.fill();

            // Crisp 2.5px darker bottom depth lip
            ctx.fillStyle = br.lipColor;
            studioRoundRect(ctx, br.x, br.y, br.w, br.h, r);
            ctx.fill();

            // Smooth matte brick face
            ctx.fillStyle = br.color;
            studioRoundRect(ctx, br.x, br.y, br.w, br.h - 2.5, r);
            ctx.fill();

            // Subtle 1px top highlight
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(br.x + r, br.y + 1);
            ctx.lineTo(br.x + br.w - r, br.y + 1);
            ctx.stroke();

            // Multi-HP pips or hairline crack when damaged
            if (br.hp >= 2) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
                ctx.beginPath();
                ctx.arc(br.x + 7, br.y + 6, 1.5, 0, Math.PI * 2);
                ctx.arc(br.x + br.w - 7, br.y + 6, 1.5, 0, Math.PI * 2);
                ctx.fill();
            } else if (br.maxHp >= 2) {
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(br.x + br.w * 0.36 + 0.8, br.y + 2.5);
                ctx.lineTo(br.x + br.w * 0.49 + 0.8, br.y + (br.h - 2.5) * 0.52);
                ctx.lineTo(br.x + br.w * 0.61 + 0.8, br.y + br.h - 4.5);
                ctx.stroke();

                ctx.strokeStyle = 'rgba(42, 54, 62, 0.34)';
                ctx.lineWidth = 1.15;
                ctx.beginPath();
                ctx.moveTo(br.x + br.w * 0.36, br.y + 2.5);
                ctx.lineTo(br.x + br.w * 0.49, br.y + (br.h - 2.5) * 0.52);
                ctx.lineTo(br.x + br.w * 0.61, br.y + br.h - 4.5);
                ctx.stroke();
            }

            if (br.powerUp) {
                ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
                ctx.font = `700 10.5px 'Plus Jakarta Sans', system-ui, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(
                    br.powerUp === 'wide' ? '↔' : br.powerUp === 'multi' ? '×3' : '★',
                    br.x + br.w * 0.5,
                    br.y + (br.h - 2.5) * 0.5 + 0.5,
                );
            }
        }

        // Falling power-up drops (solid matte coastal capsules)
        for (const d of this.drops) {
            const topColor =
                d.kind === 'wide' ? '#52C2B3' : d.kind === 'multi' ? '#E8B339' : '#5B97E2';
            const lipColor =
                d.kind === 'wide' ? '#3A9B8E' : d.kind === 'multi' ? '#C79224' : '#3E76BD';
            const dx = d.x - 14;
            const dy = d.y - 9;

            // Whisper ambient drop shadow
            ctx.fillStyle = 'rgba(42, 54, 62, 0.12)';
            studioRoundRect(ctx, dx, dy + 2.5, 28, 18, 9);
            ctx.fill();

            // Capsule bottom lip
            ctx.fillStyle = lipColor;
            studioRoundRect(ctx, dx, dy, 28, 18, 9);
            ctx.fill();

            // Capsule matte face
            ctx.fillStyle = topColor;
            studioRoundRect(ctx, dx, dy, 28, 15.5, 8);
            ctx.fill();

            // Subtle top highlight
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(dx + 8, dy + 1);
            ctx.lineTo(dx + 20, dy + 1);
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.font = `700 10.5px 'Plus Jakarta Sans', system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
                d.kind === 'wide' ? '↔' : d.kind === 'multi' ? '×3' : '★',
                d.x,
                dy + 8.5,
            );
        }

        // Matte birch/gold paddle capsule
        const px = this.paddleX - this.paddleW * 0.5;
        const paddleTop = this.wideTimer > 0 ? '#52C2B3' : '#E8B339';
        const paddleLip = this.wideTimer > 0 ? '#3A9B8E' : '#C79224';

        // Soft ambient shadow
        ctx.fillStyle = 'rgba(42, 54, 62, 0.13)';
        studioRoundRect(ctx, px, PADDLE_Y + 3, this.paddleW, PADDLE_H, 6);
        ctx.fill();

        // Bottom depth lip
        ctx.fillStyle = paddleLip;
        studioRoundRect(ctx, px, PADDLE_Y, this.paddleW, PADDLE_H, 6);
        ctx.fill();

        // Matte top face
        ctx.fillStyle = paddleTop;
        studioRoundRect(ctx, px, PADDLE_Y, this.paddleW, PADDLE_H - 2.5, 5.5);
        ctx.fill();

        // Crisp 1px top highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + 6, PADDLE_Y + 1);
        ctx.lineTo(px + this.paddleW - 6, PADDLE_Y + 1);
        ctx.stroke();

        // Balls & gentle fading trails
        const piercing = this.pierceTimer > 0;
        for (const b of this.balls) {
            for (let i = 0; i < b.trail.length; i++) {
                const pt = b.trail[i]!;
                const t = (i + 1) / b.trail.length;
                ctx.fillStyle = piercing
                    ? `rgba(78,143,224,${(t * 0.24).toFixed(3)})`
                    : `rgba(232,106,88,${(t * 0.22).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, b.r * (0.38 + t * 0.48), 0, Math.PI * 2);
                ctx.fill();
            }

            // Soft ambient shadow
            ctx.fillStyle = 'rgba(42, 54, 62, 0.16)';
            ctx.beginPath();
            ctx.arc(b.x, b.y + 2.5, b.r, 0, Math.PI * 2);
            ctx.fill();

            // Subtle crisp ring when piercing
            if (piercing) {
                ctx.strokeStyle = 'rgba(78, 143, 224, 0.32)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(b.x, b.y, b.r + 2.5, 0, Math.PI * 2);
                ctx.stroke();
            }

            // Matte pearl ball core
            ctx.fillStyle = piercing ? '#4E8FE0' : '#E86A58';
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();

            // Sunlit top-left highlight
            ctx.fillStyle = '#FFF6DC';
            ctx.beginPath();
            ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, b.r * 0.32, 0, Math.PI * 2);
            ctx.fill();
        }

        // Launch hint while stuck
        if (this.state === 'playing' && this.balls.some((b) => b.stuck)) {
            ctx.font = `600 11.5px 'Plus Jakarta Sans', system-ui, sans-serif`;
            ctx.fillStyle = TACTILE_PALETTE.inkSecondary;
            ctx.textAlign = 'center';
            ctx.fillText('Tap or Space to launch', LOGICAL_W * 0.5, PADDLE_Y - 26);
        }

        // Flat matte pastel confetti sparks (circles & diamonds)
        for (const sp of this.sparks) {
            const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
            const size = sp.r * (0.45 + alpha * 0.65);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = sp.color;
            if (sp.shape === 'diamond') {
                ctx.translate(sp.x, sp.y);
                ctx.rotate(sp.rot);
                ctx.beginPath();
                ctx.moveTo(0, -size * 1.15);
                ctx.lineTo(size * 0.85, 0);
                ctx.lineTo(0, size * 1.15);
                ctx.lineTo(-size * 0.85, 0);
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, size, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        ctx.restore(); // end playfield clip
        ctx.restore();
    }
}
