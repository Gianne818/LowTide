import * as THREE from 'three';

const SKIP_SPEED = 4.4;
const HOP_INTERVAL = 0.3;
const WATER_DEPTH_THRESHOLD = 0.025;
const ANGLE_SAMPLES = 72;
const RAY_STEP = 0.35;
const MAX_RAY_DIST = 7.0;
const MAX_FIRST_WATER_DIST = 3.8;
const MIN_WATER_SPAN = 1.4;

export interface WaterSkipQuery {
    readonly originX: number;
    readonly originZ: number;
    readonly tideY: number;
    readonly getHeight: (x: number, z: number) => number;
}

export interface WaterSkipTarget {
    readonly angle: number;
    readonly firstWaterDist: number;
    readonly startHeight: number;
}

interface AngleCandidate {
    readonly index: number;
    readonly angle: number;
    readonly firstWaterDist: number;
    readonly score: number;
}

/**
 * Finds an open-water throw angle from a pebble spot so skipped stones
 * always travel into water rather than across land or obstacles.
 */
export function findWaterSkipTarget(query: WaterSkipQuery): WaterSkipTarget | null {
    const { originX, originZ, tideY, getHeight } = query;
    const validByIndex = new Array<AngleCandidate | null>(ANGLE_SAMPLES).fill(null);

    for (let i = 0; i < ANGLE_SAMPLES; i++) {
        const angle = (i / ANGLE_SAMPLES) * Math.PI * 2;
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);

        let firstWaterDist = Infinity;
        let waterSpan = 0;
        let depthSum = 0;
        let sampleCount = 0;

        for (let d = RAY_STEP; d <= MAX_RAY_DIST; d += RAY_STEP) {
            const h = getHeight(originX + dx * d, originZ + dz * d);
            const depth = tideY - h;
            if (depth > WATER_DEPTH_THRESHOLD) {
                if (firstWaterDist === Infinity) firstWaterDist = d;
                waterSpan += RAY_STEP;
                depthSum += depth;
                sampleCount++;
            } else if (firstWaterDist !== Infinity) {
                break;
            }
        }

        if (firstWaterDist > MAX_FIRST_WATER_DIST || waterSpan < MIN_WATER_SPAN || sampleCount === 0) {
            continue;
        }

        const avgDepth = depthSum / sampleCount;
        const score =
            Math.min(waterSpan, 5.2) * 2.0 +
            Math.min(avgDepth, 1.0) * 2.5 -
            firstWaterDist * 2.6;
        validByIndex[i] = { index: i, angle, firstWaterDist, score };
    }

    let best: AngleCandidate | null = null;
    let bestSmooth = -Infinity;

    for (let i = 0; i < ANGLE_SAMPLES; i++) {
        const cand = validByIndex[i];
        if (!cand) continue;

        let clearance = 0;
        for (let off = -3; off <= 3; off++) {
            if (off === 0) continue;
            const nIdx = (i + off + ANGLE_SAMPLES) % ANGLE_SAMPLES;
            if (validByIndex[nIdx]) {
                clearance += Math.abs(off) === 1 ? 1.15 : 0.6;
            }
        }
        const smoothScore = cand.score + clearance;
        if (smoothScore > bestSmooth) {
            bestSmooth = smoothScore;
            best = cand;
        }
    }

    if (!best) return null;

    // Pick randomly among valid water neighbors near the best direction for natural variation
    const spread: AngleCandidate[] = [];
    for (let off = -3; off <= 3; off++) {
        const nIdx = (best.index + off + ANGLE_SAMPLES) % ANGLE_SAMPLES;
        const cand = validByIndex[nIdx];
        if (cand && cand.firstWaterDist <= best.firstWaterDist + 0.8) {
            spread.push(cand);
        }
    }
    const chosen = spread[Math.floor(Math.random() * spread.length)] ?? best;

    return {
        angle: chosen.angle,
        firstWaterDist: chosen.firstWaterDist,
        startHeight: getHeight(originX, originZ),
    };
}

interface ActiveSkippedStone {
    readonly mesh: THREE.Mesh;
    x: number;
    z: number;
    vx: number;
    vz: number;
    readonly startY: number;
    age: number;
    bounces: number;
    lastBounceAge: number;
    nextBounce: number;
}

export interface ProjectileCallbacks {
    readonly onRipple: (x: number, z: number, strength: number) => void;
    readonly onPlop: (pitchMult: number, volume: number) => void;
}

export class ProjectileSystem {
    private readonly scene: THREE.Scene;
    private readonly stoneGeo: THREE.CylinderGeometry;
    private readonly stoneMat: THREE.MeshStandardMaterial;
    private readonly stones: ActiveSkippedStone[] = [];

    constructor(scene: THREE.Scene) {
        this.scene = scene;
        this.stoneGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8);
        this.stoneMat = new THREE.MeshStandardMaterial({ color: 0xb7b3a8, roughness: 0.86 });
    }

    public launchSkippedStone(
        originX: number,
        originZ: number,
        tideY: number,
        callbacks: ProjectileCallbacks,
        getHeight?: (x: number, z: number) => number,
    ): boolean {
        let dirAng = 1.95 + (Math.random() - 0.5) * 0.45;
        let startOffset = 0.22;
        let firstBounce = 0.28;
        let startY = tideY + 0.45;

        if (getHeight) {
            const target = findWaterSkipTarget({ originX, originZ, tideY, getHeight });
            if (!target) return false;
            dirAng = target.angle;
            startOffset = Math.min(0.28, target.firstWaterDist * 0.4);
            firstBounce = Math.max(
                0.28,
                Math.min(0.85, (target.firstWaterDist - startOffset) / SKIP_SPEED),
            );
            startY = Math.max(tideY + 0.45, target.startHeight + 0.55);
        }

        const mesh = new THREE.Mesh(this.stoneGeo, this.stoneMat);
        const startX = originX + Math.cos(dirAng) * startOffset;
        const startZ = originZ + Math.sin(dirAng) * startOffset;
        mesh.position.set(startX, startY, startZ);
        this.scene.add(mesh);

        this.stones.push({
            mesh,
            x: startX,
            z: startZ,
            vx: Math.cos(dirAng) * SKIP_SPEED,
            vz: Math.sin(dirAng) * SKIP_SPEED,
            startY,
            age: 0,
            bounces: 0,
            lastBounceAge: 0,
            nextBounce: firstBounce,
        });

        callbacks.onPlop(1.25, 0.14);
        return true;
    }

    public update(
        dt: number,
        tideY: number,
        callbacks: ProjectileCallbacks,
        getHeight?: (x: number, z: number) => number,
    ): void {
        for (let i = this.stones.length - 1; i >= 0; i--) {
            const s = this.stones[i]!;
            s.age += dt;
            s.x += s.vx * dt;
            s.z += s.vz * dt;
            const drag = Math.pow(0.992, dt * 60);
            s.vx *= drag;
            s.vz *= drag;

            let y: number;
            if (s.bounces === 0) {
                const arcT = Math.min(1, s.age / Math.max(0.05, s.nextBounce));
                y = THREE.MathUtils.lerp(s.startY, tideY + 0.04, arcT) + Math.sin(arcT * Math.PI) * 0.2;
                if (getHeight) {
                    y = Math.max(y, getHeight(s.x, s.z) + 0.05);
                }
            } else {
                const hopT = (s.age - s.lastBounceAge) / HOP_INTERVAL;
                const hopPhase = Math.max(0, Math.sin(hopT * Math.PI));
                y = tideY + 0.04 + hopPhase * (0.34 / (1 + s.bounces * 0.65));
            }

            s.mesh.position.set(s.x, y, s.z);
            s.mesh.rotation.y += dt * 12;

            let hitLand = false;
            if (s.age >= s.nextBounce) {
                const overWater = !getHeight || getHeight(s.x, s.z) < tideY - 0.015;
                if (overWater) {
                    s.bounces++;
                    s.lastBounceAge = s.age;
                    s.nextBounce = s.age + HOP_INTERVAL;
                    callbacks.onRipple(s.x, s.z, 0.95 / s.bounces);
                    callbacks.onPlop(1.1 + s.bounces * 0.16, 0.1 / s.bounces);
                } else {
                    hitLand = true;
                }
            }

            if (hitLand || s.bounces >= 4 || s.age > 2.0) {
                this.scene.remove(s.mesh);
                this.stones.splice(i, 1);
            }
        }
    }

    public clear(): void {
        for (const s of this.stones) {
            this.scene.remove(s.mesh);
        }
        this.stones.length = 0;
    }

    public dispose(): void {
        this.clear();
        this.stoneGeo.dispose();
        this.stoneMat.dispose();
    }
}