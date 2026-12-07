import * as THREE from 'three';

export const DEEP_TIDE_Y = -2.6;
export const LOW_TIDE_Y = 0.0;
export const HIGH_TIDE_Y = 0.36;
export const STEPPING_STONE_MAX_TIDE_Y = 0.16;

export type TideLevel = 'high' | 'low' | 'deep';

export function isTideLevel(value: unknown): value is TideLevel {
    return value === 'high' || value === 'low' || value === 'deep';
}

export function tideLevelToY(level: TideLevel): number {
    if (level === 'high') return HIGH_TIDE_Y;
    if (level === 'deep') return DEEP_TIDE_Y;
    return LOW_TIDE_Y;
}

export class TideSystem {
    public currentY = HIGH_TIDE_Y;
    public targetY = HIGH_TIDE_Y;
    private level: TideLevel = 'high';

    public get highTide(): boolean {
        return this.level === 'high';
    }

    public get deepTide(): boolean {
        return this.level === 'deep';
    }

    public get tideLevel(): TideLevel {
        return this.level;
    }

    public setTideLevel(level: TideLevel): void {
        this.level = level;
        this.targetY = tideLevelToY(level);
    }

    public setHighTide(high: boolean): void {
        this.setTideLevel(high ? 'high' : 'low');
    }

    public toggle(): boolean {
        this.setHighTide(!this.highTide);
        return this.highTide;
    }

    public cycle(allowDeep: boolean): TideLevel {
        if (allowDeep) {
            const next: TideLevel =
                this.level === 'high' ? 'low' : this.level === 'low' ? 'deep' : 'high';
            this.setTideLevel(next);
            return next;
        }
        const next: TideLevel = this.level === 'high' ? 'low' : 'high';
        this.setTideLevel(next);
        return next;
    }

    public setCustomTarget(y: number): void {
        this.targetY = y;
    }

    public update(dt: number): number {
        this.currentY = THREE.MathUtils.lerp(this.currentY, this.targetY, Math.min(1, dt * 1.25));
        return this.currentY;
    }
}