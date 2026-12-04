import * as THREE from 'three';
import { applyFogLightClearing, type FogClearPoint } from '../assets/prefabs/MistField';
import { CORAL_WOODS_ZONES } from '../zones/customZone';
import type { ZoneId, ZoneInstance } from '../zones/ZoneTypes';

export interface ForestWispDef {
    readonly id: string;
    readonly x: number;
    readonly z: number;
}

// 4 wisps per Coral Woods zone = 12 total (matches MOON_LV2_WISP_COST)
// Adjust X/Z coordinates if any spot overlaps a tree trunk in the custom zone JSONs.
export const FOREST_WISP_LAYOUT: Partial<Record<ZoneId, readonly ForestWispDef[]>> = {
    coral_isle_woods: [
        { id: 'coral_isle_woods:wisp_1', x: -6.2, z: 3.4 },
        { id: 'coral_isle_woods:wisp_2', x: 5.8, z: 2.1 },
        { id: 'coral_isle_woods:wisp_3', x: -4.1, z: -5.6 },
        { id: 'coral_isle_woods:wisp_4', x: 7.4, z: -4.8 },
    ],
    coral_isle_inner_woods: [
        { id: 'coral_isle_inner_woods:wisp_1', x: -7.0, z: 4.5 },
        { id: 'coral_isle_inner_woods:wisp_2', x: 4.9, z: 5.2 },
        { id: 'coral_isle_inner_woods:wisp_3', x: -5.4, z: -4.2 },
        { id: 'coral_isle_inner_woods:wisp_4', x: 6.3, z: -6.0 },
    ],
    coral_isle_innermost_woods: [
        { id: 'coral_isle_innermost_woods:wisp_1', x: -6.5, z: 2.8 },
        { id: 'coral_isle_innermost_woods:wisp_2', x: 6.1, z: 3.6 },
        { id: 'coral_isle_innermost_woods:wisp_3', x: -4.8, z: -7.1 },
        { id: 'coral_isle_innermost_woods:wisp_4', x: 5.5, z: -7.4 },
    ],
};

interface ActiveWisp {
    readonly id: string;
    x: number;
    y: number;
    z: number;
    baseX: number;
    baseY: number;
    baseZ: number;
    phase: number;
    absorbing: boolean;
    absorbT: number;
    startX: number;
    startY: number;
    startZ: number;
}

interface OfferingFlightWisp {
    startX: number;
    startY: number;
    startZ: number;
    endX: number;
    endY: number;
    endZ: number;
    delay: number;
    elapsed: number;
    duration: number;
    arc: number;
}

const MAX_WISPS = 16;
const MAGNET_RADIUS = 1.45;
const ABSORB_DURATION = 0.42;

export class ForestWispSystem {
    private readonly scene: THREE.Scene;
    private readonly onCollect: (wispId: string) => void;

    private readonly coreGeo: THREE.SphereGeometry;
    private readonly coreMat: THREE.MeshBasicMaterial;
    private readonly coreMesh: THREE.InstancedMesh;
    private readonly auraGeo: THREE.SphereGeometry;
    private readonly auraMat: THREE.MeshBasicMaterial;
    private readonly auraMesh: THREE.InstancedMesh;
    private readonly dummy = new THREE.Object3D();

    private readonly wisps: ActiveWisp[] = [];
    private readonly flights: OfferingFlightWisp[] = [];
    private readonly fogClearPoints: FogClearPoint[] = [];

    constructor(scene: THREE.Scene, onCollect: (wispId: string) => void) {
        this.scene = scene;
        this.onCollect = onCollect;

        this.coreGeo = new THREE.SphereGeometry(0.068, 10, 8);
        this.coreMat = new THREE.MeshBasicMaterial({ color: 0xa8fff0 });
        applyFogLightClearing(this.coreMat, 0.85);
        this.coreMesh = new THREE.InstancedMesh(this.coreGeo, this.coreMat, MAX_WISPS);
        this.coreMesh.frustumCulled = false;
        this.coreMesh.renderOrder = 6;

        this.auraGeo = new THREE.SphereGeometry(0.175, 10, 8);
        this.auraMat = new THREE.MeshBasicMaterial({
            color: 0x3be0c4,
            transparent: true,
            opacity: 0.44,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        applyFogLightClearing(this.auraMat, 0.85);
        this.auraMesh = new THREE.InstancedMesh(this.auraGeo, this.auraMat, MAX_WISPS);
        this.auraMesh.frustumCulled = false;
        this.auraMesh.renderOrder = 5;

        this.scene.add(this.coreMesh, this.auraMesh);
        this.resetInstances();
    }

    private resetInstances(): void {
        this.dummy.position.set(0, 0, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        for (let i = 0; i < MAX_WISPS; i++) {
            this.coreMesh.setMatrixAt(i, this.dummy.matrix);
            this.auraMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.coreMesh.instanceMatrix.needsUpdate = true;
        this.auraMesh.instanceMatrix.needsUpdate = true;
    }

    public loadForZone(zone: ZoneInstance, collectedIds: ReadonlySet<string>): void {
        this.wisps.length = 0;
        this.flights.length = 0;
        this.resetInstances();
        if (!CORAL_WOODS_ZONES.includes(zone.id)) return;

        const defs = FOREST_WISP_LAYOUT[zone.id] ?? [];
        for (let i = 0; i < defs.length; i++) {
            const d = defs[i]!;
            if (collectedIds.has(d.id)) continue;
            const groundY = zone.navigation.getTerrainHeight(d.x, d.z);
            const y = Math.max(0.4, groundY + 0.65);
            this.wisps.push({
                id: d.id,
                x: d.x,
                y,
                z: d.z,
                baseX: d.x,
                baseY: y,
                baseZ: d.z,
                phase: i * 1.7 + 0.5,
                absorbing: false,
                absorbT: 0,
                startX: d.x,
                startY: y,
                startZ: d.z,
            });
        }
    }

    /** Spawns visual wisps flying from the player into the Forest Shrine flame when praying at night. */
    public launchShrineOffering(
        playerPos: THREE.Vector3,
        shrinePos: THREE.Vector3,
        count: number,
    ): void {
        const clamped = Math.min(8, Math.max(1, count));
        for (let i = 0; i < clamped; i++) {
            this.flights.push({
                startX: playerPos.x + (Math.random() - 0.5) * 0.4,
                startY: playerPos.y + 0.85,
                startZ: playerPos.z + (Math.random() - 0.5) * 0.4,
                endX: shrinePos.x,
                endY: shrinePos.y + 0.72,
                endZ: shrinePos.z + 0.2,
                delay: i * 0.14,
                elapsed: 0,
                duration: 0.95,
                arc: (i % 2 === 0 ? 1 : -1) * (0.35 + Math.random() * 0.35),
            });
        }
    }

    public getFogClearPoints(): readonly FogClearPoint[] {
        return this.fogClearPoints;
    }

    public update(
        dt: number,
        elapsedTime: number,
        playerPos: THREE.Vector3,
        canCollect: boolean,
    ): void {
        let idx = 0;
        this.fogClearPoints.length = 0;

        for (let i = this.wisps.length - 1; i >= 0; i--) {
            const w = this.wisps[i]!;
            if (!w.absorbing && canCollect) {
                if (Math.hypot(playerPos.x - w.x, playerPos.z - w.z) <= MAGNET_RADIUS) {
                    w.absorbing = true;
                    w.absorbT = 0;
                    w.startX = w.x;
                    w.startY = w.y;
                    w.startZ = w.z;
                }
            }
            if (w.absorbing) {
                w.absorbT += dt / ABSORB_DURATION;
                if (w.absorbT >= 1) {
                    this.wisps.splice(i, 1);
                    this.onCollect(w.id);
                    continue;
                }
                const ease = w.absorbT * w.absorbT;
                w.x = THREE.MathUtils.lerp(w.startX, playerPos.x, ease);
                w.y = THREE.MathUtils.lerp(w.startY, playerPos.y + 0.95, ease) + Math.sin(w.absorbT * Math.PI) * 0.3;
                w.z = THREE.MathUtils.lerp(w.startZ, playerPos.z, ease);
            } else {
                w.x = w.baseX + Math.sin(elapsedTime * 1.4 + w.phase) * 0.22;
                w.y = w.baseY + Math.sin(elapsedTime * 2.3 + w.phase) * 0.12;
                w.z = w.baseZ + Math.cos(elapsedTime * 1.2 + w.phase) * 0.22;
            }

            if (idx < MAX_WISPS) {
                const scale = w.absorbing
                    ? Math.max(0.05, 1 - w.absorbT * 0.85)
                    : 0.9 + 0.15 * Math.sin(elapsedTime * 4.2 + w.phase);
                this.dummy.position.set(w.x, w.y, w.z);
                this.dummy.scale.setScalar(scale);
                this.dummy.updateMatrix();
                this.coreMesh.setMatrixAt(idx, this.dummy.matrix);
                this.dummy.scale.setScalar(
                    scale * (1.1 + 0.2 * Math.sin(elapsedTime * 3.8 + w.phase)),
                );
                this.dummy.updateMatrix();
                this.auraMesh.setMatrixAt(idx, this.dummy.matrix);
                idx++;
                this.fogClearPoints.push({ x: w.x, z: w.z, strength: 0.45, cool: true });
            }
        }

        for (let i = this.flights.length - 1; i >= 0; i--) {
            const f = this.flights[i]!;
            f.elapsed += dt;
            if (f.elapsed < f.delay) continue;
            const p = (f.elapsed - f.delay) / f.duration;
            if (p >= 1) {
                this.flights.splice(i, 1);
                continue;
            }
            const e = p * p * (3 - 2 * p);
            const fx = THREE.MathUtils.lerp(f.startX, f.endX, e) + Math.sin(p * Math.PI) * f.arc;
            const fy = THREE.MathUtils.lerp(f.startY, f.endY, e) + Math.sin(p * Math.PI) * 0.55;
            const fz = THREE.MathUtils.lerp(f.startZ, f.endZ, e) + Math.cos(p * Math.PI) * f.arc * 0.35;
            if (idx < MAX_WISPS) {
                const s = Math.sin(p * Math.PI) * 1.15;
                this.dummy.position.set(fx, fy, fz);
                this.dummy.scale.setScalar(Math.max(0.05, s));
                this.dummy.updateMatrix();
                this.coreMesh.setMatrixAt(idx, this.dummy.matrix);
                this.dummy.scale.setScalar(Math.max(0.05, s * 1.3));
                this.dummy.updateMatrix();
                this.auraMesh.setMatrixAt(idx, this.dummy.matrix);
                idx++;
            }
        }

        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        while (idx < MAX_WISPS) {
            this.coreMesh.setMatrixAt(idx, this.dummy.matrix);
            this.auraMesh.setMatrixAt(idx, this.dummy.matrix);
            idx++;
        }
        this.coreMesh.instanceMatrix.needsUpdate = true;
        this.auraMesh.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        this.scene.remove(this.coreMesh, this.auraMesh);
        this.coreGeo.dispose();
        this.coreMat.dispose();
        this.auraGeo.dispose();
        this.auraMat.dispose();
    }
}
