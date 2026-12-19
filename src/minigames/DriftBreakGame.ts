import type { AudioEngine } from '../environment/AudioEngine';
import type { SoloCanvasGame, SoloGameCallbacks, SoloGameState } from './soloTypes';

type PowerUpKind = 'wide' | 'multi' | 'pierce';

interface Brick {
    x: number;
    y: number;
    w: number;
    h: number;
    hp: number;
    maxHp: number;
    color: string;
    colorHi: string;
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
}

interface Mote {
    x: number;
    y: number;
    r: number;
    speed: number;
    phase: number;
}

const LOGICAL_W = 480;
const LOGICAL_H = 380;
const PADDLE_Y = LOGICAL_H - 34;
const PADDLE_BASE_W = 92;
const PADDLE_H = 12;
const BALL_R = 7.5;
const TOP_MARGIN = 58;

const SEA_COLORS = [
    { main: '#58d9c8', hi: '#a3f7ec' },
    { main: '#639cf5', hi: '#a8cbff' },
    { main: '#8a92e8', hi: '#c2c7ff' },
    { main: '#e8a87c', hi: '#ffd4b5' },
] as const;

const CORAL_COLOR = { main: '#e06e62', hi: '#ffa59b' };
const GOLD_COLOR = { main: '#f2c14e', hi: '#fff0ad' };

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
                r: 1.1 + Math.random() * 1.9,
                speed: 8 + Math.random() * 14,
                phase: Math.random() * Math.PI * 2,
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
                    colorHi: palette.hi,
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
                r: 1.8 + Math.random() * 2.4,
                color,
                life: 0,
                maxLife: 0.3 + Math.random() * 0.25,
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
                this.spawnSparks(d.x, d.y, '#ffe18c', 10);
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
                this.spawnSparks(b.x, PADDLE_Y, '#7cf7e4', 5);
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
                    this.spawnSparks(br.x + br.w * 0.5, br.y + br.h * 0.5, br.colorHi, 9);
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
                    this.spawnSparks(nearX, nearY, '#ffd4c9', 5);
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

        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#0b1926');
        bg.addColorStop(0.6, '#10283a');
        bg.addColorStop(1, '#0c1f2c');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * 4 : 0;
        const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * 4 : 0;
        ctx.translate(this.offsetX + shakeX, this.offsetY + shakeY);
        ctx.scale(this.scale, this.scale);

        // Arena border
        roundRect(ctx, 4, 4, LOGICAL_W - 8, LOGICAL_H - 8, 12);
        ctx.strokeStyle = 'rgba(137, 184, 255, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Drifting bioluminescent motes
        for (const m of this.motes) {
            const alpha = 0.14 + Math.sin(this.elapsed * 2 + m.phase) * 0.08;
            ctx.fillStyle = `rgba(124,247,228,${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Bricks
        for (const br of this.bricks) {
            const grad = ctx.createLinearGradient(br.x, br.y, br.x, br.y + br.h);
            grad.addColorStop(0, br.colorHi);
            grad.addColorStop(1, br.color);
            roundRect(ctx, br.x, br.y, br.w, br.h, 5);
            ctx.fillStyle = grad;
            ctx.fill();

            ctx.strokeStyle = 'rgba(255,255,255,0.28)';
            ctx.lineWidth = 1;
            ctx.stroke();

            if (br.hp >= 2) {
                ctx.fillStyle = 'rgba(255,255,255,0.45)';
                ctx.fillRect(br.x + 6, br.y + 3, br.w - 12, 2);
            } else if (br.maxHp >= 2) {
                ctx.strokeStyle = 'rgba(20,10,10,0.48)';
                ctx.lineWidth = 1.3;
                ctx.beginPath();
                ctx.moveTo(br.x + br.w * 0.35, br.y + 3);
                ctx.lineTo(br.x + br.w * 0.48, br.y + br.h * 0.55);
                ctx.lineTo(br.x + br.w * 0.62, br.y + br.h - 3);
                ctx.stroke();
            }
            if (br.powerUp) {
                ctx.fillStyle = 'rgba(60, 42, 0, 0.72)';
                ctx.font = `700 10px 'Plus Jakarta Sans', system-ui, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(br.powerUp === 'wide' ? '↔' : br.powerUp === 'multi' ? '×3' : '★', br.x + br.w * 0.5, br.y + br.h * 0.5 + 0.5);
            }
        }

        // Falling power-ups
        for (const d of this.drops) {
            const color = d.kind === 'wide' ? '#7cf7e4' : d.kind === 'multi' ? '#f5c84c' : '#89b8ff';
            ctx.save();
            ctx.shadowColor = color;
            ctx.shadowBlur = 10;
            roundRect(ctx, d.x - 14, d.y - 9, 28, 18, 9);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#0c1b24';
            ctx.font = `700 10.5px 'Plus Jakarta Sans', system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(d.kind === 'wide' ? '↔' : d.kind === 'multi' ? '×3' : '★', d.x, d.y + 0.5);
            ctx.restore();
        }

        // Driftwood skiff paddle
        const px = this.paddleX - this.paddleW * 0.5;
        ctx.save();
        if (this.wideTimer > 0) {
            ctx.shadowColor = 'rgba(124,247,228,0.6)';
            ctx.shadowBlur = 12;
        }
        const pg = ctx.createLinearGradient(px, PADDLE_Y, px, PADDLE_Y + PADDLE_H);
        pg.addColorStop(0, this.wideTimer > 0 ? '#a8fff2' : '#f2d39b');
        pg.addColorStop(1, this.wideTimer > 0 ? '#3aa899' : '#b87d4b');
        roundRect(ctx, px, PADDLE_Y, this.paddleW, PADDLE_H, 6);
        ctx.fillStyle = pg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        // Balls & trails
        const piercing = this.pierceTimer > 0;
        for (const b of this.balls) {
            for (let i = 0; i < b.trail.length; i++) {
                const pt = b.trail[i]!;
                const t = (i + 1) / b.trail.length;
                ctx.fillStyle = piercing
                    ? `rgba(137,184,255,${(t * 0.35).toFixed(3)})`
                    : `rgba(255,232,158,${(t * 0.3).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, b.r * (0.4 + t * 0.5), 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.save();
            ctx.shadowColor = piercing ? '#89b8ff' : '#f5c84c';
            ctx.shadowBlur = 14;
            ctx.fillStyle = piercing ? '#d9e8ff' : '#fff5cf';
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Launch hint while stuck
        if (this.state === 'playing' && this.balls.some((b) => b.stuck)) {
            ctx.font = `500 11.5px 'Plus Jakarta Sans', system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(252,248,238,0.68)';
            ctx.textAlign = 'center';
            ctx.fillText('Tap or Space to launch', LOGICAL_W * 0.5, PADDLE_Y - 26);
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
        ctx.restore();
    }
}
