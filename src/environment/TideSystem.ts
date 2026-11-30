import * as THREE from 'three';

export const LOW_TIDE_Y = 0.0;
export const HIGH_TIDE_Y = 0.36;
export const STEPPING_STONE_MAX_TIDE_Y = 0.16;

export class TideSystem {
    public currentY = HIGH_TIDE_Y;
    public targetY = HIGH_TIDE_Y;
    private isHigh = true;

    public get highTide(): boolean {
        return this.isHigh;
    }

    public setHighTide(high: boolean): void {
        this.isHigh = high;
        this.targetY = high ? HIGH_TIDE_Y : LOW_TIDE_Y;
    }

    public toggle(): boolean {
        this.setHighTide(!this.isHigh);
        return this.isHigh;
    }

    public setCustomTarget(y: number): void {
        this.targetY = y;
    }

    public update(dt: number): number {
        this.currentY = THREE.MathUtils.lerp(this.currentY, this.targetY, Math.min(1, dt * 1.25));
        return this.currentY;
    }
}