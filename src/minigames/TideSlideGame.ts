import type { AudioEngine } from '../environment/AudioEngine';
import type { SoloCanvasGame, SoloGameCallbacks, SoloGameState } from './soloTypes';
import {
    TACTILE_PALETTE,
    drawMinimalBackdrop,
    drawTactilePill,
    drawTactileTray,
    studioRoundRect,
} from './studioCraft';

type Direction = 'left' | 'right' | 'up' | 'down';

interface TileStyle {
    readonly bg: string;
    readonly bgDeep: string;
    readonly lip: string;
    readonly fg: string;
}

const TILE_STYLES: Readonly<Record<number, TileStyle>> = {
    2: { bg: '#FFFFFF', bgDeep: '#F6F3EC', lip: '#DFD8CB', fg: '#2A363E' },
    4: { bg: '#F4ECDA', bgDeep: '#EAE0C9', lip: '#CFC2A8', fg: '#2A363E' },
    8: { bg: '#BEE5DA', bgDeep: '#9AD4C5', lip: '#72B2A2', fg: '#1D3E37' },
    16: { bg: '#8FD4D1', bgDeep: '#62BBB7', lip: '#449693', fg: '#123636' },
    32: { bg: '#F2A092', bgDeep: '#E27A6A', lip: '#BC5A4C', fg: '#FFFFFF' },
    64: { bg: '#E6835C', bgDeep: '#D1623B', lip: '#A94626', fg: '#FFFFFF' },
    128: { bg: '#F7D272', bgDeep: '#EBB944', lip: '#C49424', fg: '#3A2A0A' },
    256: { bg: '#F5BA4F', bgDeep: '#E49B26', lip: '#BA7A14', fg: '#FFFFFF' },
    512: { bg: '#72A5E3', bgDeep: '#4B82CA', lip: '#35629E', fg: '#FFFFFF' },
    1024: { bg: '#7884CC', bgDeep: '#5662AE', lip: '#3C468A', fg: '#FFFFFF' },
    2048: { bg: '#FFF6D8', bgDeep: '#F5D26E', lip: '#C99B2C', fg: '#3D2A05' },
};

const DEFAULT_HIGH_STYLE: TileStyle = {
    bg: '#C6B3E6',
    bgDeep: '#9A7FD0',
    lip: '#7259A6',
    fg: '#FFFFFF',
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

function drawTileMotif(
    ctx: CanvasRenderingContext2D,
    value: number,
    x: number,
    y: number,
    tileSize: number,
    color: string,
): void {
    const r = Math.max(2.2, tileSize * 0.052);
    const gx = x + Math.max(7, tileSize * 0.16);
    const gy = y + Math.max(7, tileSize * 0.16);

    ctx.save();
    ctx.globalAlpha = value >= 128 ? 0.3 : 0.22;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, tileSize * 0.018);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (value <= 4) {
        // Minimal dot
        ctx.beginPath();
        ctx.arc(gx, gy, r * 0.56, 0, Math.PI * 2);
        ctx.fill();
    } else if (value <= 16) {
        // Minimal wave
        ctx.beginPath();
        ctx.moveTo(gx - r * 1.1, gy + r * 0.12);
        ctx.quadraticCurveTo(gx - r * 0.45, gy - r * 0.62, gx, gy);
        ctx.quadraticCurveTo(gx + r * 0.45, gy + r * 0.62, gx + r * 1.1, gy - r * 0.12);
        ctx.stroke();
    } else if (value <= 64) {
        // Minimal arc
        ctx.beginPath();
        ctx.arc(gx, gy + r * 0.45, r * 0.98, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
    } else if (value <= 256) {
        // Minimal 4-point star
        const outer = r * 1.1;
        const inner = r * 0.34;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4 - Math.PI * 0.5;
            const rad = i % 2 === 0 ? outer : inner;
            const px = gx + Math.cos(ang) * rad;
            const py = gy + Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
    } else if (value <= 1024) {
        // Minimal diamond
        ctx.beginPath();
        ctx.moveTo(gx, gy - r * 1.05);
        ctx.lineTo(gx + r * 0.78, gy);
        ctx.lineTo(gx, gy + r * 1.05);
        ctx.lineTo(gx - r * 0.78, gy);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(gx, gy, r * 0.25, 0, Math.PI * 2);
        ctx.fill();
    } else {
        // Minimal crescent
        ctx.beginPath();
        ctx.arc(gx, gy, r * 0.94, Math.PI * 0.25, Math.PI * 1.65);
        ctx.quadraticCurveTo(gx - r * 0.1, gy + r * 0.08, gx + r * 0.66, gy + r * 0.66);
        ctx.closePath();
        ctx.fill();
    }

    ctx.restore();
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
        const palette =
            value >= 128
                ? [TACTILE_PALETTE.accentGold, '#F7D272', style.bg, '#FFFFFF']
                : [style.bgDeep, TACTILE_PALETTE.accentTeal, '#FFFFFF', TACTILE_PALETTE.accentGold];
        for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
            const spd = 45 + Math.random() * (value >= 128 ? 115 : 70);
            this.sparks.push({
                x: cx,
                y: cy,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 2 + Math.random() * 2.5,
                color: palette[i % palette.length]!,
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

        // Pure sunlit matte alabaster backdrop
        drawMinimalBackdrop(ctx, w, h, 'alabaster');

        // Sculpted warm stone 4×4 board tray
        drawTactileTray(ctx, this.boardX, this.boardY, this.boardSize, this.boardSize, 16, {
            fill: '#E5DFD2',
            lipColor: '#D2C9B8',
            lipDepth: 4,
            shadowOffsetY: 8,
        });

        // Clean recessed matte tile sockets
        const socketR = 11;
        for (let r = 0; r < GRID; r++) {
            for (let c = 0; c < GRID; c++) {
                const x = this.boardX + this.gap + c * (this.cellSize + this.gap);
                const y = this.boardY + this.gap + r * (this.cellSize + this.gap);

                ctx.save();
                studioRoundRect(ctx, x, y, this.cellSize, this.cellSize, socketR);
                ctx.fillStyle = '#D8D1C2';
                ctx.fill();
                ctx.clip();

                // Subtle inner top edge recess
                ctx.strokeStyle = 'rgba(42, 54, 62, 0.08)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(x + socketR * 0.5, y + 0.75);
                ctx.lineTo(x + this.cellSize - socketR * 0.5, y + 0.75);
                ctx.stroke();

                // Crisp 1px lower highlight edge
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(x + socketR * 0.5, y + this.cellSize - 0.5);
                ctx.lineTo(x + this.cellSize - socketR * 0.5, y + this.cellSize - 0.5);
                ctx.stroke();
                ctx.restore();
            }
        }

        // Smooth tactile ceramic tiles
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
            const rad = Math.max(7, 11 * scale);
            const lipDepth = Math.max(2, Math.min(3.5, 3 * scale));
            const faceH = s - lipDepth;

            ctx.save();

            // Soft clean contact shadow (zero shadowBlur)
            studioRoundRect(ctx, x, y + 2.5 * scale, s, s, rad);
            ctx.fillStyle = 'rgba(42, 54, 62, 0.12)';
            ctx.fill();

            // Solid bottom depth lip peeking underneath
            studioRoundRect(ctx, x, y, s, s, rad);
            ctx.fillStyle = style.lip;
            ctx.fill();

            // Smooth matte face rounded rect
            const grad = ctx.createLinearGradient(x, y, x, y + faceH);
            grad.addColorStop(0, style.bg);
            grad.addColorStop(1, style.bgDeep);
            studioRoundRect(ctx, x, y, s, faceH, rad);
            ctx.fillStyle = grad;
            ctx.fill();

            // Clipped crisp top-edge highlight & subtle 2048 sunlit sheen
            ctx.save();
            studioRoundRect(ctx, x, y, s, faceH, rad);
            ctx.clip();

            if (t.value >= 2048) {
                const phase = (elapsed * 0.38) % 2.4;
                if (phase < 1.1) {
                    const sweepX = x - s * 0.6 + phase * s * 2.1;
                    const glint = ctx.createLinearGradient(sweepX - 16, y, sweepX + 16, y + faceH);
                    glint.addColorStop(0, 'rgba(255, 255, 255, 0)');
                    glint.addColorStop(0.5, 'rgba(255, 255, 255, 0.35)');
                    glint.addColorStop(1, 'rgba(255, 255, 255, 0)');
                    ctx.fillStyle = glint;
                    ctx.fillRect(x, y, s, faceH);
                }
            }

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + rad, y + 0.75);
            ctx.lineTo(x + s - rad, y + 0.75);
            ctx.stroke();
            ctx.restore();

            // Fine gold rim for 128+ / double rim for 2048
            if (t.value >= 2048) {
                studioRoundRect(ctx, x + 0.75, y + 0.75, s - 1.5, faceH - 1.5, Math.max(4, rad - 0.5));
                ctx.strokeStyle = TACTILE_PALETTE.accentGold;
                ctx.lineWidth = 1.6;
                ctx.stroke();
                if (s > 36) {
                    studioRoundRect(ctx, x + 3.5, y + 3.5, s - 7, faceH - 7, Math.max(3, rad - 2.6));
                    ctx.strokeStyle = 'rgba(201, 155, 44, 0.65)';
                    ctx.lineWidth = 0.9;
                    ctx.stroke();
                }
            } else if (t.value >= 128) {
                studioRoundRect(ctx, x + 0.75, y + 0.75, s - 1.5, faceH - 1.5, Math.max(4, rad - 0.5));
                ctx.strokeStyle = TACTILE_PALETTE.accentGold;
                ctx.lineWidth = 1.3;
                ctx.stroke();
            } else {
                studioRoundRect(ctx, x + 0.5, y + 0.5, s - 1, faceH - 1, Math.max(4, rad - 0.25));
                ctx.strokeStyle = 'rgba(42, 54, 62, 0.08)';
                ctx.lineWidth = 0.8;
                ctx.stroke();
            }

            // Minimalist geometric corner emblem
            if (s >= 34) {
                drawTileMotif(ctx, t.value, x, y, s, style.fg);
            }

            // Razor-sharp centered bold numerals
            const text = String(t.value);
            const fontScale = text.length >= 4 ? 0.29 : text.length === 3 ? 0.35 : 0.42;
            ctx.font = `700 ${Math.round(s * fontScale)}px 'Plus Jakarta Sans', system-ui, sans-serif`;
            ctx.fillStyle = style.fg;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, cx, y + faceH * 0.5 + 0.5);
            ctx.restore();
        }

        // Crisp flat geometric confetti circles & diamonds
        for (let i = 0; i < this.sparks.length; i++) {
            const sp = this.sparks[i]!;
            const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
            const sz = sp.r * (0.45 + alpha * 0.65);
            ctx.save();
            ctx.globalAlpha = alpha * 0.92;
            ctx.fillStyle = sp.color;
            ctx.translate(sp.x, sp.y);
            if (i % 3 === 0) {
                ctx.rotate(sp.life * 7 + i);
                ctx.beginPath();
                ctx.moveTo(0, -sz * 1.15);
                ctx.lineTo(sz * 0.8, 0);
                ctx.lineTo(0, sz * 1.15);
                ctx.lineTo(-sz * 0.8, 0);
                ctx.closePath();
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.arc(0, 0, sz * 0.85, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        // Clean frosted-white milestone pill with crisp gold rim
        if (this.bannerText && this.bannerTimer > 0) {
            const a = Math.min(1, this.bannerTimer * 1.6);
            const bw = 184;
            const bh = 30;
            const bx = w * 0.5 - bw * 0.5;
            const by = Math.max(8, this.boardY - 46);

            ctx.save();
            ctx.globalAlpha = a;

            drawTactilePill(ctx, bx, by, bw, bh, 'rgba(255, 255, 255, 0.94)', TACTILE_PALETTE.accentGold);

            ctx.fillStyle = TACTILE_PALETTE.accentGold;
            ctx.beginPath();
            ctx.arc(bx + 13, by + bh * 0.5, 2, 0, Math.PI * 2);
            ctx.arc(bx + bw - 13, by + bh * 0.5, 2, 0, Math.PI * 2);
            ctx.fill();

            ctx.font = `700 12.5px 'Plus Jakarta Sans', system-ui, sans-serif`;
            ctx.fillStyle = '#2A363E';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(this.bannerText, w * 0.5, by + bh * 0.5 + 0.5);
            ctx.restore();
        }
    }
}
