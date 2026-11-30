import * as THREE from 'three';
import type { TimeConfig } from '../assets/palettes/timePalettes';

const MOTE_COUNT = 56;
const RAIN_COUNT = 240;

interface MoteMeta {
    bx: number;
    by: number;
    bz: number;
    phase: number;
    speed: number;
}

interface RainDrop {
    x: number;
    y: number;
    z: number;
    speed: number;
}

export class WeatherParticles {
    private readonly scene: THREE.Scene;
    private readonly moteGeo: THREE.BufferGeometry;
    private readonly moteMat: THREE.PointsMaterial;
    private readonly motePoints: THREE.Points;
    private readonly moteMeta: MoteMeta[] = [];

    private readonly rainGeo: THREE.BufferGeometry;
    private readonly rainMat: THREE.LineBasicMaterial;
    private readonly rainLines: THREE.LineSegments;
    private readonly rainDrops: RainDrop[] = [];

    private readonly tmpColor = new THREE.Color();
    private rainRippleTimer = 0;

    constructor(scene: THREE.Scene, getTerrainHeight?: (x: number, z: number) => number) {
        this.scene = scene;

        // Floating pollen & fireflies
        this.moteGeo = new THREE.BufferGeometry();
        const motePositions = new Float32Array(MOTE_COUNT * 3);
        this.moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));

        this.moteMat = new THREE.PointsMaterial({
            color: 0xfff3c4,
            size: 0.16,
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
        });
        this.motePoints = new THREE.Points(this.moteGeo, this.moteMat);
        this.scene.add(this.motePoints);

        // Gentle drizzle rain streaks
        this.rainGeo = new THREE.BufferGeometry();
        const rainPos = new Float32Array(RAIN_COUNT * 6);
        for (let i = 0; i < RAIN_COUNT; i++) {
            this.rainDrops.push({
                x: (Math.random() - 0.5) * 34,
                y: Math.random() * 14,
                z: (Math.random() - 0.5) * 30 + 1,
                speed: 11 + Math.random() * 4,
            });
        }
        this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
        this.rainMat = new THREE.LineBasicMaterial({
            color: 0xd9e8eb,
            transparent: true,
            opacity: 0.0,
        });
        this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
        this.scene.add(this.rainLines);

        this.reseedMotes(getTerrainHeight ?? (() => 0));
    }

    public reseedMotes(getTerrainHeight: (x: number, z: number) => number): void {
        this.moteMeta.length = 0;
        const pos = this.moteGeo.attributes.position as THREE.BufferAttribute;

        for (let i = 0; i < MOTE_COUNT; i++) {
            const bx = (Math.random() - 0.5) * 24;
            const bz = (Math.random() - 0.5) * 22 + 1;
            const by = Math.max(0.6, getTerrainHeight(bx, bz) + 0.6 + Math.random() * 2.8);
            pos.setXYZ(i, bx, by, bz);
            this.moteMeta.push({
                bx,
                by,
                bz,
                phase: Math.random() * Math.PI * 2,
                speed: 0.5 + Math.random() * 0.7,
            });
        }
        pos.needsUpdate = true;
    }

    public update(
        dt: number,
        elapsedTime: number,
        cfg: TimeConfig,
        tideY: number,
        onRainSplash?: (x: number, z: number, strength: number) => void,
    ): void {
        // Pollen / fireflies
        const moteTargetOpacity = Math.max(cfg.pollen * 0.45, cfg.fireflies * 0.85);
        this.moteMat.opacity = THREE.MathUtils.lerp(this.moteMat.opacity, moteTargetOpacity, dt * 2.5);
        this.tmpColor.setHex(cfg.fireflies > 0.3 ? 0xffe484 : 0xfbf8e8);
        this.moteMat.color.lerp(this.tmpColor, dt * 2.0);

        const mp = this.moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < MOTE_COUNT; i++) {
            const m = this.moteMeta[i]!;
            const x = m.bx + Math.sin(elapsedTime * m.speed + m.phase) * 0.55;
            const y = m.by + Math.cos(elapsedTime * m.speed * 0.8 + m.phase) * 0.32;
            const z = m.bz + Math.cos(elapsedTime * m.speed * 0.65 + m.phase) * 0.55;
            mp.setXYZ(i, x, y, z);
        }
        mp.needsUpdate = true;

        // Drizzle rain
        this.rainMat.opacity = THREE.MathUtils.lerp(this.rainMat.opacity, cfg.rain * 0.36, dt * 2.5);
        if (this.rainMat.opacity > 0.01) {
            const rp = this.rainGeo.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < RAIN_COUNT; i++) {
                const d = this.rainDrops[i]!;
                d.y -= d.speed * dt;
                d.x -= 1.2 * dt;
                if (d.y < tideY) {
                    d.y = 11 + Math.random() * 4;
                    d.x = (Math.random() - 0.5) * 34;
                    d.z = (Math.random() - 0.5) * 30 + 1;
                }
                rp.setXYZ(i * 2, d.x, d.y, d.z);
                rp.setXYZ(i * 2 + 1, d.x - 0.08, d.y - 0.55, d.z);
            }
            rp.needsUpdate = true;

            this.rainRippleTimer -= dt;
            if (this.rainRippleTimer <= 0) {
                this.rainRippleTimer = 0.24;
                onRainSplash?.((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 20 + 2, 0.38);
            }
        }
    }

    public dispose(): void {
        this.scene.remove(this.motePoints, this.rainLines);
        this.moteGeo.dispose();
        this.moteMat.dispose();
        this.rainGeo.dispose();
        this.rainMat.dispose();
    }
}