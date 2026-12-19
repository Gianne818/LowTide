import type { AudioEngine } from '../environment/AudioEngine';
import type { SoloCanvasGame, SoloGameCallbacks, SoloGameState } from './soloTypes';

type Direction = 'left' | 'right' | 'up' | 'down';

interface TileStyle {
    readonly bg: string;
    readonly bgDeep: string;
    readonly fg: string;
    readonly glow?: string;
}

const TILE_STYLES: Readonly<Record<number, TileStyle>> = {
    2: { bg: '#e8e0cf', bgDeep: '#d6cbb5', fg: '#2b2a26' },
    4: { bg: '#d7e8e3', bgDeep: '#bdd6ce', fg: '#1e3531' },
    8: { bg: '#7ce3d2', bgDeep: '#48b8a8', fg: '#0d2e2a' },
    16: { bg: '#6db2f2', bgDeep: '#4283cc', fg: '#f8fcff' },
    32: { bg: '#8a92e8', bgDeep: '#5e65bf', fg: '#f7f8ff' },
    64: { bg: '#e88b7d', bgDeep: '#c76052', fg: '#fff9f5' },
    128: { bg: '#f2c866', bgDeep: '#d49d35', fg: '#2e2107', glow: 'rgba(242,200,102,0.45)' },
    256: { bg: '#f5b04c', bgDeep: '#d68222', fg: '#fffdf7', glow: 'rgba(245,176,76,0.55)' },
    512: { bg: '#f5926e', bgDeep: '#d15a3b', fg: '#fffdf8', glow: 'rgba(245,146,110,0.6)' },
    1024: { bg: '#89b8ff', bgDeep: '#4f7be0', fg: '#ffffff', glow: 'rgba(137,184,255,0.68)' },
    2048: { bg: '#fff3c4', bgDeep: '#f5c84c', fg: '#332200', glow: 'rgba(255,220,105,0.82)' },
};

const DEFAULT_HIGH_STYLE: TileStyle = {
    bg: '#f2d8ff',
    bgDeep: '#9d6de8',
    fg: '#ffffff',
    glow: 'rgba(210,165,255,0.78)',
};

interface TileEntity {
    id: number;
    value: number;
    row: number;
    col: number;
    fromRow: number;
    fromCol: number;
    animT: number;
    isNew: boolean;
    merged: boolean;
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

interface UndoSnapshot {
    readonly cells: number[];
    readonly score: number;
    readonly merges: number;
    readonly highest: number;
}

const GRID = 4;
const MOVE_ANIM_SEC = 0.13;
const SWIPE_DEADZONE = 26;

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

export class TideSlideGame implements SoloCanvasGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: SoloGameCallbacks;

    private active = false;
    private disposed = false;
    private rafId = 0;
    private lastMs = 0;

    private cssW = 480;
    private cssH = 420;
    private boardX = 0;
    private boardY = 0;
    private boardSize = 300;
    private cellSize = 68;
    private gap = 8;

    private state: SoloGameState = 'ready';
    private cells: number[] = new Array<number>(GRID * GRID).fill(0);
    private entities: TileEntity[] = [];
    private nextTileId = 1;
    private sparks: Spark[] = [];

    private score = 0;
    private merges = 0;
    private highest = 2;
    private reached2048 = false;
    private bannerText: string | null = null;
    private bannerTimer = 0;
    private undoSnap: UndoSnapshot | null = null;
    private gameOverPending = false;
    private gameOverDelay = 0;

    private pointerDown = false;
    private pointerStartX = 0;
    private pointerStartY = 0;
    private pointerConsumed = false;

    private readonly onPointerDownBound = (e: PointerEvent): void => {
        if (!this.active || this.state !== 'playing') return;
        if ((e.target as HTMLElement | null)?.closest('button')) return;
        this.pointerDown = true;
        this.pointerConsumed = false;
        this.pointerStartX = e.clientX;
        this.pointerStartY = e.clientY;
    };

    private readonly onPointerMoveBound = (e: PointerEvent): void => {
        if (!this.active || !this.pointerDown || this.pointerConsumed || this.state !== 'playing') return;
        const dx = e.clientX - this.pointerStartX;
        const dy = e.clientY - this.pointerStartY;
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);
        if (Math.max(absX, absY) < SWIPE_DEADZONE) return;
        this.pointerConsumed = true;
        this.audio.init();
        if (absX > absY) {
            this.slide(dx > 0 ? 'right' : 'left');
        } else {
            this.slide(dy > 0 ? 'down' : 'up');
        }
    };

    private readonly onPointerUpBound = (): void => {
        this.pointerDown = false;
        this.pointerConsumed = false;
    };

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: SoloGameCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('TideSlideGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        window.addEventListener('pointermove', this.onPointerMoveBound);
        window.addEventListener('pointerup', this.onPointerUpBound);
        window.addEventListener('pointercancel', this.onPointerUpBound);

        this.resize();
        this.seedBoardPreview();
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

        const topPad = 56;
        const bottomPad = 18;
        const sidePad = 18;
        const availW = Math.max(160, w - sidePad * 2);
        const availH = Math.max(160, h - topPad - bottomPad);
        this.boardSize = Math.min(availW, availH, 420);
        this.gap = Math.max(6, Math.round(this.boardSize * 0.026));
        this.cellSize = (this.boardSize - this.gap * (GRID + 1)) / GRID;
        this.boardX = (w - this.boardSize) * 0.5;
        this.boardY = topPad + (availH - this.boardSize) * 0.5;
    }

    public startRun(): void {
        this.cells.fill(0);
        this.entities = [];
        this.sparks = [];
        this.score = 0;
        this.merges = 0;
        this.highest = 2;
        this.reached2048 = false;
        this.bannerText = null;
        this.bannerTimer = 0;
        this.undoSnap = null;
        this.gameOverPending = false;
        this.gameOverDelay = 0;
        this.state = 'playing';

        this.spawnRandomTile();
        this.spawnRandomTile();
        this.emitSnapshot();
    }

    public handlePrimaryAction(): void {
        this.undo();
    }

    public undo(): void {
        if (this.state !== 'playing' || !this.undoSnap) return;
        this.cells = [...this.undoSnap.cells];
        this.score = this.undoSnap.score;
        this.merges = this.undoSnap.merges;
        this.highest = this.undoSnap.highest;
        this.undoSnap = null;
        this.gameOverPending = false;
        this.syncEntitiesStatic();
        this.audio.playWaterPlop(0.92, 0.09);
        this.emitSnapshot();
    }

    public handleKeyDown(code: string): boolean {
        if (this.state === 'ready' || this.state === 'gameover') {
            if (code === 'Enter' || code === 'Space') {
                this.audio.init();
                this.startRun();
                return true;
            }
            return false;
        }
        if (code === 'ArrowLeft' || code === 'KeyA') {
            this.audio.init();
            this.slide('left');
            return true;
        }
        if (code === 'ArrowRight' || code === 'KeyD') {
            this.audio.init();
            this.slide('right');
            return true;
        }
        if (code === 'ArrowUp' || code === 'KeyW') {
            this.audio.init();
            this.slide('up');
            return true;
        }
        if (code === 'ArrowDown' || code === 'KeyS') {
            this.audio.init();
            this.slide('down');
            return true;
        }
        if (code === 'KeyZ' || code === 'Backspace') {
            this.audio.init();
            this.undo();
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

    private seedBoardPreview(): void {
        this.cells = [
            2, 4, 8, 0,
            16, 32, 64, 0,
            128, 256, 4, 0,
            2, 8, 16, 0,
        ];
        this.syncEntitiesStatic();
    }

    private syncEntitiesStatic(): void {
        this.entities = [];
        for (let r = 0; r < GRID; r++) {
            for (let c = 0; c < GRID; c++) {
                const v = this.cells[r * GRID + c] ?? 0;
                if (v > 0) {
                    this.entities.push({
                        id: this.nextTileId++,
                        value: v,
                        row: r,
                        col: c,
                        fromRow: r,
                        fromCol: c,
                        animT: 1,
                        isNew: false,
                        merged: false,
                    });
                }
            }
        }
    }

    private spawnRandomTile(): void {
        const empties: number[] = [];
        for (let i = 0; i < this.cells.length; i++) {
            if (this.cells[i] === 0) empties.push(i);
        }
        if (empties.length === 0) return;
        const pick = empties[Math.floor(Math.random() * empties.length)]!;
        const value = Math.random() < 0.9 ? 2 : 4;
        this.cells[pick] = value;
        const row = Math.floor(pick / GRID);
        const col = pick % GRID;
        this.entities.push({
            id: this.nextTileId++,
            value,
            row,
            col,
            fromRow: row,
            fromCol: col,
            animT: 0,
            isNew: true,
            merged: false,
        });
    }

    private slide(dir: Direction): void {
        if (this.state !== 'playing' || this.gameOverPending) return;

        const prevSnap: UndoSnapshot = {
            cells: [...this.cells],
            score: this.score,
            merges: this.merges,
            highest: this.highest,
        };

        const nextCells = new Array<number>(GRID * GRID).fill(0);
        const nextEntities: TileEntity[] = [];
        let moved = false;
        let maxMergeVal = 0;
        let gainedScore = 0;
        let mergeCount = 0;

        const getCoord = (line: number, pos: number): [number, number] => {
            if (dir === 'left') return [line, pos];
            if (dir === 'right') return [line, GRID - 1 - pos];
            if (dir === 'up') return [pos, line];
            return [GRID - 1 - pos, line];
        };

        for (let line = 0; line < GRID; line++) {
            const entries: { val: number; r: number; c: number }[] = [];
            for (let pos = 0; pos < GRID; pos++) {
                const [r, c] = getCoord(line, pos);
                const val = this.cells[r * GRID + c] ?? 0;
                if (val > 0) entries.push({ val, r, c });
            }

            let outPos = 0;
            let i = 0;
            while (i < entries.length) {
                const cur = entries[i]!;
                const next = entries[i + 1];
                const [tr, tc] = getCoord(line, outPos);

                if (next && next.val === cur.val) {
                    const mergedVal = cur.val * 2;
                    nextCells[tr * GRID + tc] = mergedVal;
                    nextEntities.push({
                        id: this.nextTileId++,
                        value: mergedVal,
                        row: tr,
                        col: tc,
                        fromRow: cur.r,
                        fromCol: cur.c,
                        animT: 0,
                        isNew: false,
                        merged: true,
                    });
                    if (mergedVal > maxMergeVal) maxMergeVal = mergedVal;
                    if (mergedVal > this.highest) this.highest = mergedVal;
                    gainedScore += mergedVal;
                    mergeCount += 1;
                    moved = true;
                    this.spawnMergeSparks(tr, tc, mergedVal);
                    i += 2;
                } else {
                    nextCells[tr * GRID + tc] = cur.val;
                    if (tr !== cur.r || tc !== cur.c) moved = true;
                    nextEntities.push({
                        id: this.nextTileId++,
                        value: cur.val,
                        row: tr,
                        col: tc,
                        fromRow: cur.r,
                        fromCol: cur.c,
                        animT: 0,
                        isNew: false,
                        merged: false,
                    });
                    i += 1;
                }
                outPos += 1;
            }
        }

        if (!moved) return;

        this.undoSnap = prevSnap;
        this.cells = nextCells;
        this.entities = nextEntities;
        this.score += gainedScore;
        this.merges += mergeCount;

        if (maxMergeVal > 0) {
            const exp = Math.round(Math.log2(maxMergeVal));
            this.audio.playGlassKalimbaNote(Math.min(88, 56 + exp * 2));
            navigator.vibrate?.(mergeCount >= 2 ? 10 : 5);
            if (maxMergeVal >= 2048 && !this.reached2048) {
                this.reached2048 = true;
                this.bannerText = '2048 Moon Tile!';
                this.bannerTimer = 2.6;
                this.audio.playMilestoneCue();
            } else if (maxMergeVal === 512 || maxMergeVal === 1024) {
                this.bannerText = `${maxMergeVal} Tile!`;
                this.bannerTimer = 1.6;
                this.audio.playMilestoneCue();
            }
        } else {
            this.audio.playWaterPlop(1.05, 0.08);
        }

        this.spawnRandomTile();
        this.emitSnapshot();

        if (!this.hasAnyMove()) {
            this.gameOverPending = true;
            this.gameOverDelay = 0.65;
        }
    }

    private hasAnyMove(): boolean {
        for (let r = 0; r < GRID; r++) {
            for (let c = 0; c < GRID; c++) {
                const v = this.cells[r * GRID + c] ?? 0;
                if (v === 0) return true;
                if (c + 1 < GRID && this.cells[r * GRID + c + 1] === v) return true;
                if (r + 1 < GRID && this.cells[(r + 1) * GRID + c] === v) return true;
            }
        }
        return false;
    }

    private spawnMergeSparks(row: number, col: number, value: number): void {
        const cx = this.boardX + this.gap + col * (this.cellSize + this.gap) + this.cellSize * 0.5;
        const cy = this.boardY + this.gap + row * (this.cellSize + this.gap) + this.cellSize * 0.5;
        const style = TILE_STYLES[value] ?? DEFAULT_HIGH_STYLE;
        const count = value >= 128 ? 14 : 8;
        for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
            const spd = 45 + Math.random() * (value >= 128 ? 115 : 70);
            this.sparks.push({
                x: cx,
                y: cy,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 2 + Math.random() * 2.5,
                color: i % 2 === 0 ? style.bg : '#fff6d8',
                life: 0,
                maxLife: 0.36 + Math.random() * 0.22,
            });
        }
    }

    private emitSnapshot(): void {
        this.callbacks.onSnapshot({
            state: this.state,
            score: this.score,
            primaryStatLabel: 'Tile',
            primaryStatValue: String(this.highest),
            secondaryStatLabel: 'Merges',
            secondaryStatValue: String(this.merges),
            actionLabel: this.state === 'playing' ? 'Undo' : null,
            actionDisabled: !this.undoSnap,
            overMetricALabel: 'Best Tile',
            overMetricAValue: String(this.highest),
            overMetricBLabel: 'Merges',
            overMetricBValue: String(this.merges),
        });
    }

    private readonly tick = (nowMs: number): void => {
        if (!this.active || this.disposed) {
            this.rafId = 0;
            return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastMs) * 0.001));
        this.lastMs = nowMs;

        this.update(dt);
        this.render(nowMs * 0.001);
        this.rafId = requestAnimationFrame(this.tick);
    };

    private update(dt: number): void {
        for (const e of this.entities) {
            if (e.animT < 1) {
                e.animT = Math.min(1, e.animT + dt / MOVE_ANIM_SEC);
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
            s.vx *= 0.92;
            s.vy *= 0.92;
        }
        if (this.bannerTimer > 0) {
            this.bannerTimer = Math.max(0, this.bannerTimer - dt);
            if (this.bannerTimer === 0) this.bannerText = null;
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
                    metricA: this.highest,
                    metricB: this.merges,
                    overMetricALabel: 'Best Tile',
                    overMetricAValue: String(this.highest),
                    overMetricBLabel: 'Merges',
                    overMetricBValue: String(this.merges),
                });
            }
        }
    }

    private render(elapsed: number): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#0f2233');
        bg.addColorStop(0.58, '#173042');
        bg.addColorStop(1, '#10212e');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Soft drifting moonlight glow
        const moonGlow = ctx.createRadialGradient(
            w * 0.5,
            this.boardY + this.boardSize * 0.35,
            10,
            w * 0.5,
            this.boardY + this.boardSize * 0.45,
            this.boardSize * 0.95,
        );
        moonGlow.addColorStop(0, 'rgba(124,247,228,0.08)');
        moonGlow.addColorStop(1, 'rgba(124,247,228,0)');
        ctx.fillStyle = moonGlow;
        ctx.fillRect(0, 0, w, h);

        // Board frame
        roundRect(ctx, this.boardX, this.boardY, this.boardSize, this.boardSize, 18);
        ctx.fillStyle = 'rgba(9, 19, 28, 0.84)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(233, 201, 131, 0.24)';
        ctx.stroke();

        // Empty wet-slate cells
        for (let r = 0; r < GRID; r++) {
            for (let c = 0; c < GRID; c++) {
                const x = this.boardX + this.gap + c * (this.cellSize + this.gap);
                const y = this.boardY + this.gap + r * (this.cellSize + this.gap);
                roundRect(ctx, x, y, this.cellSize, this.cellSize, 12);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
                ctx.fill();
            }
        }

        // Tiles
        for (const t of this.entities) {
            const ease = 1 - Math.pow(1 - t.animT, 3);
            const col = t.fromCol + (t.col - t.fromCol) * ease;
            const row = t.fromRow + (t.row - t.fromRow) * ease;
            const cx = this.boardX + this.gap + col * (this.cellSize + this.gap) + this.cellSize * 0.5;
            const cy = this.boardY + this.gap + row * (this.cellSize + this.gap) + this.cellSize * 0.5;

            let scale = 1;
            if (t.isNew) {
                scale = 0.35 + ease * 0.65;
            } else if (t.merged) {
                scale = 1 + Math.sin(t.animT * Math.PI) * 0.14;
            }

            const style = TILE_STYLES[t.value] ?? DEFAULT_HIGH_STYLE;
            const s = this.cellSize * scale;
            const x = cx - s * 0.5;
            const y = cy - s * 0.5;

            ctx.save();
            if (style.glow) {
                ctx.shadowColor = style.glow;
                ctx.shadowBlur = t.value >= 1024 ? 16 + Math.sin(elapsed * 4) * 4 : 12;
            }
            const grad = ctx.createLinearGradient(x, y, x, y + s);
            grad.addColorStop(0, style.bg);
            grad.addColorStop(1, style.bgDeep);
            roundRect(ctx, x, y, s, s, Math.max(8, 12 * scale));
            ctx.fillStyle = grad;
            ctx.fill();
            ctx.shadowBlur = 0;

            ctx.strokeStyle = 'rgba(255,255,255,0.22)';
            ctx.lineWidth = 1;
            ctx.stroke();

            const text = String(t.value);
            const fontScale = text.length >= 4 ? 0.3 : text.length === 3 ? 0.36 : 0.43;
            ctx.font = `700 ${Math.round(s * fontScale)}px 'Plus Jakarta Sans', system-ui, sans-serif`;
            ctx.fillStyle = style.fg;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, cx, cy + 1);
            ctx.restore();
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

        // Celebration banner
        if (this.bannerText && this.bannerTimer > 0) {
            const a = Math.min(1, this.bannerTimer * 1.6);
            ctx.save();
            ctx.globalAlpha = a;
            roundRect(ctx, w * 0.5 - 88, this.boardY - 40, 176, 30, 15);
            ctx.fillStyle = 'rgba(245, 200, 76, 0.24)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(245, 200, 76, 0.65)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.font = `600 12.5px 'Plus Jakarta Sans', system-ui, sans-serif`;
            ctx.fillStyle = '#fff5cf';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(this.bannerText, w * 0.5, this.boardY - 25);
            ctx.restore();
        }
    }
}
