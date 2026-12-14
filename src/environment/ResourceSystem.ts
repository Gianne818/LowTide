import * as THREE from 'three';
import { applyFogLightClearing, type FogClearPoint } from '../assets/prefabs/MistField';
import type { ResourceKind } from '../assets/palettes/cosmetics';
import {
    DIURNAL_PHASES,
    PHASE_DURATION_SECONDS,
    type TimeConfig,
} from '../assets/palettes/timePalettes';
import { TERRAIN_GRID_N } from '../zones/placedProps';
import type { DynamicLightSink, PlacedResourceSpot, ZoneInstance } from '../zones/ZoneTypes';

export const FULL_DAY_CYCLE_SECONDS = PHASE_DURATION_SECONDS * DIURNAL_PHASES.length;

const MAX_SUNMOTES = 24;
const MAX_STARLIGHT = 12;
const SPARKLES_PER_STAR = 3;
const AMBIENT_SUNMOTE_CAP = 4;
const NIGHT_STARLIGHT_CAP = 3;
const SUNMOTE_LIGHT_POOL = 3;
const MAGNET_RADIUS = 1.4;
const ABSORB_DURATION = 0.38;

interface ResourceLightState {
    x: number;
    y: number;
    z: number;
    color: number;
    intensity: number;
}

interface MutableFogClearPoint {
    x: number;
    z: number;
    strength: number;
    cool: boolean;
}

interface NearestResourceSlot {
    node: ResourceNode | null;
    distSq: number;
}

interface ResourceNode {
    readonly kind: ResourceKind;
    readonly spotId?: string;
    x: number;
    y: number;
    z: number;
    phase: number;
    descendT: number;
    absorbing: boolean;
    absorbT: number;
    startX: number;
    startY: number;
    startZ: number;
}

function createStarCrystalGeometry(outerR = 0.21, innerR = 0.056, depth = 0.048): THREE.BufferGeometry {
    const verts: number[] = [];
    const ring: [number, number][] = [];
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? outerR : innerR;
        ring.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
    const pushTri = (
        ax: number,
        ay: number,
        az: number,
        bx: number,
        by: number,
        bz: number,
        cx: number,
        cy: number,
        cz: number,
    ): void => {
        verts.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    };
    for (let i = 0; i < 8; i++) {
        const [x0, y0] = ring[i]!;
        const [x1, y1] = ring[(i + 1) % 8]!;
        pushTri(0, 0, depth, x1, y1, 0, x0, y0, 0);
        pushTri(0, 0, -depth, x0, y0, 0, x1, y1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
}

export interface ResourceSystemCallbacks {
    readonly onCollect: (kind: ResourceKind, zoneId: string, spotId?: string) => void;
}

export class ResourceSystem {
    private readonly scene: THREE.Scene;
    private readonly callbacks: ResourceSystemCallbacks;
    private readonly sunmoteGeo: THREE.OctahedronGeometry;
    private readonly sunmoteMat: THREE.MeshBasicMaterial;
    private readonly sunmoteMesh: THREE.InstancedMesh;
    private readonly sunmoteAuraGeo: THREE.SphereGeometry;
    private readonly sunmoteAuraMat: THREE.MeshBasicMaterial;
    private readonly sunmoteAuraMesh: THREE.InstancedMesh;
    private readonly starlightGeo: THREE.BufferGeometry;
    private readonly starlightMat: THREE.MeshBasicMaterial;
    private readonly starlightMesh: THREE.InstancedMesh;
    private readonly starlightAuraGeo: THREE.BufferGeometry;
    private readonly starlightAuraMat: THREE.MeshBasicMaterial;
    private readonly starlightAuraMesh: THREE.InstancedMesh;
    private readonly starlightSparkleGeo: THREE.OctahedronGeometry;
    private readonly starlightSparkleMat: THREE.MeshBasicMaterial;
    private readonly starlightSparkleMesh: THREE.InstancedMesh;
    private readonly groundGlowGeo: THREE.PlaneGeometry;
    private readonly groundGlowTex: THREE.CanvasTexture;
    private readonly groundGlowMat: THREE.MeshBasicMaterial;
    private readonly groundGlowMesh: THREE.InstancedMesh;
    private readonly sunmoteGlowColor = new THREE.Color(0xffd466);
    private readonly starlightGlowColor = new THREE.Color(0x6eb8ff);
    private readonly lightStates: ResourceLightState[] = Array.from({ length: SUNMOTE_LIGHT_POOL }, () => ({
        x: 0,
        y: 0,
        z: 0,
        color: 0xffcf40,
        intensity: 0,
    }));
    private readonly dummy = new THREE.Object3D();

    private readonly nodes: ResourceNode[] = [];
    private readonly fogClearPoints: MutableFogClearPoint[] = [];
    private readonly fogClearPool: MutableFogClearPoint[] = [];
    private readonly nearestSlots: NearestResourceSlot[] = Array.from({ length: SUNMOTE_LIGHT_POOL }, () => ({
        node: null,
        distSq: Infinity,
    }));
    private dormantCleared = true;
    private activeZone: ZoneInstance | null = null;
    private collectedCycles: ReadonlyMap<string, number> | undefined;
    private lastCycleIndex = 0;
    private sunmoteSpawnTimer = 28;
    private starlightSpawnTimer = 10;

    constructor(scene: THREE.Scene, callbacks: ResourceSystemCallbacks) {
        this.scene = scene;
        this.callbacks = callbacks;

        this.sunmoteGeo = new THREE.OctahedronGeometry(0.11, 1);
        this.sunmoteMat = new THREE.MeshBasicMaterial({
            color: 0xffd83b,
        });
        applyFogLightClearing(this.sunmoteMat, 0.78);
        this.sunmoteMesh = new THREE.InstancedMesh(this.sunmoteGeo, this.sunmoteMat, MAX_SUNMOTES);
        this.sunmoteMesh.frustumCulled = false;
        this.sunmoteMesh.renderOrder = 5;

        this.sunmoteAuraGeo = new THREE.SphereGeometry(0.24, 10, 8);
        this.sunmoteAuraMat = new THREE.MeshBasicMaterial({
            color: 0xffc629,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        applyFogLightClearing(this.sunmoteAuraMat, 0.78);
        this.sunmoteAuraMesh = new THREE.InstancedMesh(
            this.sunmoteAuraGeo,
            this.sunmoteAuraMat,
            MAX_SUNMOTES,
        );
        this.sunmoteAuraMesh.frustumCulled = false;
        this.sunmoteAuraMesh.renderOrder = 4;

        this.starlightGeo = createStarCrystalGeometry();
        this.starlightMat = new THREE.MeshBasicMaterial({
            color: 0x72b6ff,
        });
        applyFogLightClearing(this.starlightMat, 0.78);
        this.starlightMesh = new THREE.InstancedMesh(
            this.starlightGeo,
            this.starlightMat,
            MAX_STARLIGHT,
        );
        this.starlightMesh.frustumCulled = false;
        this.starlightMesh.renderOrder = 5;

        this.starlightAuraGeo = createStarCrystalGeometry(0.35, 0.092, 0.095);
        this.starlightAuraMat = new THREE.MeshBasicMaterial({
            color: 0x4574ff,
            transparent: true,
            opacity: 0.43,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        applyFogLightClearing(this.starlightAuraMat, 0.78);
        this.starlightAuraMesh = new THREE.InstancedMesh(
            this.starlightAuraGeo,
            this.starlightAuraMat,
            MAX_STARLIGHT,
        );
        this.starlightAuraMesh.frustumCulled = false;
        this.starlightAuraMesh.renderOrder = 4;

        this.starlightSparkleGeo = new THREE.OctahedronGeometry(0.036, 0);
        this.starlightSparkleMat = new THREE.MeshBasicMaterial({
            color: 0xb8d4ff,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        applyFogLightClearing(this.starlightSparkleMat, 0.78);
        this.starlightSparkleMesh = new THREE.InstancedMesh(
            this.starlightSparkleGeo,
            this.starlightSparkleMat,
            MAX_STARLIGHT * SPARKLES_PER_STAR,
        );
        this.starlightSparkleMesh.frustumCulled = false;
        this.starlightSparkleMesh.renderOrder = 5;

        // Always-on radial ground-glow puddle beneath every spawned Sunmote & Starlight (1 draw call, 0 PointLight slots)
        const glowCanvas = document.createElement('canvas');
        glowCanvas.width = 64;
        glowCanvas.height = 64;
        const gCtx = glowCanvas.getContext('2d')!;
        const gGrad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
        gGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
        gGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.42)');
        gGrad.addColorStop(0.72, 'rgba(255, 255, 255, 0.10)');
        gGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        gCtx.fillStyle = gGrad;
        gCtx.fillRect(0, 0, 64, 64);
        this.groundGlowTex = new THREE.CanvasTexture(glowCanvas);
        this.groundGlowTex.colorSpace = THREE.SRGBColorSpace;
        this.groundGlowGeo = new THREE.PlaneGeometry(2.6, 2.6);
        this.groundGlowGeo.rotateX(-Math.PI / 2);
        this.groundGlowMat = new THREE.MeshBasicMaterial({
            map: this.groundGlowTex,
            color: 0xffffff,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        applyFogLightClearing(this.groundGlowMat, 0.78);
        this.groundGlowMesh = new THREE.InstancedMesh(
            this.groundGlowGeo,
            this.groundGlowMat,
            MAX_SUNMOTES + MAX_STARLIGHT,
        );
        this.groundGlowMesh.frustumCulled = false;
        this.groundGlowMesh.renderOrder = 2;

        this.clearMeshInstances(this.sunmoteMesh, MAX_SUNMOTES);
        this.clearMeshInstances(this.sunmoteAuraMesh, MAX_SUNMOTES);
        this.clearMeshInstances(this.starlightMesh, MAX_STARLIGHT);
        this.clearMeshInstances(this.starlightAuraMesh, MAX_STARLIGHT);
        this.clearMeshInstances(this.starlightSparkleMesh, MAX_STARLIGHT * SPARKLES_PER_STAR);
        this.clearMeshInstances(this.groundGlowMesh, MAX_SUNMOTES + MAX_STARLIGHT);
        this.scene.add(
            this.sunmoteMesh,
            this.sunmoteAuraMesh,
            this.starlightMesh,
            this.starlightAuraMesh,
            this.starlightSparkleMesh,
            this.groundGlowMesh,
        );
    }

    public loadForZone(
        zone: ZoneInstance,
        collectedCycles?: ReadonlyMap<string, number>,
        cycleIndex = 0,
        isRaining = false,
    ): void {
        this.activeZone = zone;
        this.collectedCycles = collectedCycles;
        this.lastCycleIndex = cycleIndex;
        this.nodes.length = 0;
        this.fogClearPoints.length = 0;
        this.dormantCleared = false;
        for (const l of this.lightStates) l.intensity = 0;
        this.sunmoteSpawnTimer = 35 + Math.random() * 25;
        this.starlightSpawnTimer = 24 + Math.random() * 20;

        this.spawnPermanentSpots(zone, cycleIndex, isRaining);

        if (!isRaining) {
            const ambient = this.sampleZoneSpots(zone, 'sunmotes', 2, Math.random, 3.0);
            for (const pt of ambient) {
                this.nodes.push({
                    kind: 'sunmotes',
                    x: pt.x,
                    y: pt.y,
                    z: pt.z,
                    phase: Math.random() * Math.PI * 2,
                    descendT: 1,
                    absorbing: false,
                    absorbT: 0,
                    startX: pt.x,
                    startY: pt.y,
                    startZ: pt.z,
                });
            }
        }
    }

    public update(
        dt: number,
        elapsedTime: number,
        playerPos: THREE.Vector3,
        timeCfg: TimeConfig,
        canCollect: boolean,
        cycleIndex: number,
        collectedCycles?: ReadonlyMap<string, number>,
    ): void {
        const zone = this.activeZone;
        if (!zone) return;
        this.collectedCycles = collectedCycles ?? this.collectedCycles;

        const raining = timeCfg.rain >= 0.25;
        if (cycleIndex !== this.lastCycleIndex) {
            this.lastCycleIndex = cycleIndex;
            this.spawnPermanentSpots(zone, cycleIndex, raining);
        } else if (!raining) {
            // Spawn any dry permanent spots unlocked earlier while it was raining
            this.spawnPermanentSpots(zone, cycleIndex, false);
        }

        this.updateSpawners(dt, zone, timeCfg);

        for (let i = this.nodes.length - 1; i >= 0; i--) {
            const node = this.nodes[i]!;
            if (node.descendT < 1) {
                node.descendT = Math.min(1, node.descendT + dt / 1.15);
            }
            if (!node.absorbing && canCollect) {
                const dist = Math.hypot(playerPos.x - node.x, playerPos.z - node.z);
                if (dist <= MAGNET_RADIUS) {
                    node.absorbing = true;
                    node.absorbT = 0;
                    node.startX = node.x;
                    node.startY = node.y;
                    node.startZ = node.z;
                }
            }

            if (node.absorbing) {
                node.absorbT += dt / ABSORB_DURATION;
                if (node.absorbT >= 1) {
                    this.nodes.splice(i, 1);
                    this.callbacks.onCollect(node.kind, zone.id, node.spotId);
                    continue;
                }
                const ease = node.absorbT * node.absorbT;
                node.x = THREE.MathUtils.lerp(node.startX, playerPos.x, ease);
                node.y =
                    THREE.MathUtils.lerp(node.startY, playerPos.y + 0.95, ease) +
                    Math.sin(node.absorbT * Math.PI) * 0.35;
                node.z = THREE.MathUtils.lerp(node.startZ, playerPos.z, ease);
            }
        }

        this.syncInstances(elapsedTime);
        this.syncGlowLights(elapsedTime, playerPos, timeCfg.lanternBoost);
        this.fogClearPoints.length = 0;
        let fcIdx = 0;
        for (let i = 0; i < this.nodes.length; i++) {
            const n = this.nodes[i]!;
            const fade = n.absorbing ? Math.max(0, 1 - n.absorbT) : 1;
            const baseStrength = (n.kind === 'starlight' ? 0.72 : 0.65) * fade * Math.min(1, n.descendT);
            if (baseStrength <= 0.02) continue;
            let slot = this.fogClearPool[fcIdx];
            if (!slot) {
                slot = { x: n.x, z: n.z, strength: baseStrength, cool: n.kind === 'starlight' };
                this.fogClearPool[fcIdx] = slot;
            } else {
                slot.x = n.x;
                slot.z = n.z;
                slot.strength = baseStrength;
                slot.cool = n.kind === 'starlight';
            }
            this.fogClearPoints.push(slot);
            fcIdx++;
        }
    }

    public getFogClearPoints(): readonly FogClearPoint[] {
        return this.fogClearPoints;
    }

    public emitDynamicLights(sink: DynamicLightSink): void {
        for (let i = 0; i < this.lightStates.length; i++) {
            const l = this.lightStates[i]!;
            if (l.intensity > 0.01) {
                sink(l.x, l.y, l.z, l.color, 5.2, l.intensity, false, 0);
            }
        }
    }

    private spawnPermanentSpots(zone: ZoneInstance, cycleIndex: number, isRaining: boolean): void {
        const spots: readonly PlacedResourceSpot[] = zone.resourceSpots ?? [];
        for (const spot of spots) {
            if (spot.kind === 'sunmotes' && isRaining) continue;
            if (this.collectedCycles?.get(spot.id) === cycleIndex) continue;
            if (this.nodes.some((n) => n.spotId === spot.id)) continue;
            this.nodes.push({
                kind: spot.kind,
                spotId: spot.id,
                x: spot.x,
                y: spot.y,
                z: spot.z,
                phase: Math.random() * Math.PI * 2,
                descendT: 1,
                absorbing: false,
                absorbT: 0,
                startX: spot.x,
                startY: spot.y,
                startZ: spot.z,
            });
        }
    }

    public dispose(): void {
        this.scene.remove(
            this.sunmoteMesh,
            this.sunmoteAuraMesh,
            this.starlightMesh,
            this.starlightAuraMesh,
            this.starlightSparkleMesh,
        );
        this.sunmoteGeo.dispose();
        this.sunmoteMat.dispose();
        this.sunmoteAuraGeo.dispose();
        this.sunmoteAuraMat.dispose();
        this.starlightGeo.dispose();
        this.starlightMat.dispose();
        this.starlightAuraGeo.dispose();
        this.starlightAuraMat.dispose();
        this.starlightSparkleGeo.dispose();
        this.starlightSparkleMat.dispose();
    }

    private updateSpawners(dt: number, zone: ZoneInstance, timeCfg: TimeConfig): void {
        let ambientSunmotes = 0;
        let activeStarlight = 0;
        for (const n of this.nodes) {
            if (n.kind === 'sunmotes' && !n.spotId) ambientSunmotes++;
            if (n.kind === 'starlight' && !n.spotId) activeStarlight++;
        }

        // Pause Sunmote respawns while raining
        if (timeCfg.rain < 0.25 && timeCfg.stars < 0.65 && ambientSunmotes < AMBIENT_SUNMOTE_CAP) {
            this.sunmoteSpawnTimer -= dt;
            if (this.sunmoteSpawnTimer <= 0) {
                this.sunmoteSpawnTimer = 45 + Math.random() * 25;
                const spot = this.sampleZoneSpots(zone, 'sunmotes', 1, Math.random, 2.5)[0];
                if (spot) {
                    this.nodes.push({
                        kind: 'sunmotes',
                        x: spot.x,
                        y: spot.y,
                        z: spot.z,
                        phase: Math.random() * Math.PI * 2,
                        descendT: 1,
                        absorbing: false,
                        absorbT: 0,
                        startX: spot.x,
                        startY: spot.y,
                        startZ: spot.z,
                    });
                }
            }
        }

        if (timeCfg.stars >= 0.45) {
            if (activeStarlight < NIGHT_STARLIGHT_CAP) {
                this.starlightSpawnTimer -= dt;
                if (this.starlightSpawnTimer <= 0) {
                    this.starlightSpawnTimer = 32 + Math.random() * 28;
                    const spot = this.sampleZoneSpots(zone, 'starlight', 1, Math.random, 3.0, true)[0];
                    if (spot) {
                        this.nodes.push({
                            kind: 'starlight',
                            x: spot.x,
                            y: spot.y + 0.14,
                            z: spot.z,
                            phase: Math.random() * Math.PI * 2,
                            descendT: 0,
                            absorbing: false,
                            absorbT: 0,
                            startX: spot.x,
                            startY: spot.y + 0.14,
                            startZ: spot.z,
                        });
                    }
                }
            }
        } else if (timeCfg.stars < 0.15 && activeStarlight > 0) {
            for (let i = this.nodes.length - 1; i >= 0; i--) {
                const n = this.nodes[i]!;
                if (n.kind === 'starlight' && !n.spotId && !n.absorbing) {
                    this.nodes.splice(i, 1);
                }
            }
        }
    }

    private collectBrushedPoints(
        zone: ZoneInstance,
        kind: ResourceKind,
    ): Array<{ x: number; z: number }> {
        const cells = zone.terrain?.resourceCells;
        if (!cells) return [];
        const n = TERRAIN_GRID_N;
        const pts: Array<{ x: number; z: number }> = [];
        for (let iz = 0; iz < n; iz++) {
            const z = (iz / (n - 1) - 0.5) * zone.worldSize;
            for (let ix = 0; ix < n; ix++) {
                const v = cells[iz * n + ix]!;
                if (v === 0) continue;
                const match = kind === 'sunmotes' ? v === 1 || v === 3 : v === 2 || v === 3;
                if (!match) continue;
                const x = (ix / (n - 1) - 0.5) * zone.worldSize;
                pts.push({ x, z });
            }
        }
        return pts;
    }

    private sampleZoneSpots(
        zone: ZoneInstance,
        kind: ResourceKind,
        count: number,
        rand: () => number,
        minSpacing: number,
        allowShallows = false,
    ): Array<{ x: number; y: number; z: number }> {
        const brushed = this.collectBrushedPoints(zone, kind);
        if (brushed.length === 0) return [];

        const out: Array<{ x: number; y: number; z: number }> = [];
        const nav = zone.navigation;
        const minH = allowShallows ? -0.15 : 0.36;
        const cellStep = zone.worldSize / (TERRAIN_GRID_N - 1);

        for (let attempt = 0; attempt < count * 55 && out.length < count; attempt++) {
            const cell = brushed[Math.floor(rand() * brushed.length)]!;
            const x = cell.x + (rand() - 0.5) * cellStep;
            const z = cell.z + (rand() - 0.5) * cellStep;
            if (nav.isBlocked?.(x, z)) continue;
            const h = nav.getTerrainHeight(x, z);
            if (h < minH) continue;

            let blocked = false;
            for (const c of nav.colliders) {
                if (Math.hypot(x - c.x, z - c.z) < c.r + 0.45) {
                    blocked = true;
                    break;
                }
            }
            if (blocked) continue;

            for (const p of out) {
                if (Math.hypot(x - p.x, z - p.z) < minSpacing) {
                    blocked = true;
                    break;
                }
            }
            if (blocked) continue;

            for (const existing of this.nodes) {
                if (Math.hypot(x - existing.x, z - existing.z) < minSpacing * 0.8) {
                    blocked = true;
                    break;
                }
            }
            if (blocked) continue;

            out.push({ x, y: Math.max(0.45, h + 0.58), z });
        }
        return out;
    }

    private syncInstances(elapsedTime: number): void {
        if (this.nodes.length === 0) {
            if (this.dormantCleared) return;
            this.clearMeshInstances(this.sunmoteMesh, MAX_SUNMOTES);
            this.clearMeshInstances(this.sunmoteAuraMesh, MAX_SUNMOTES);
            this.clearMeshInstances(this.starlightMesh, MAX_STARLIGHT);
            this.clearMeshInstances(this.starlightAuraMesh, MAX_STARLIGHT);
            this.clearMeshInstances(this.starlightSparkleMesh, MAX_STARLIGHT * SPARKLES_PER_STAR);
            this.clearMeshInstances(this.groundGlowMesh, MAX_SUNMOTES + MAX_STARLIGHT);
            this.dormantCleared = true;
            return;
        }
        this.dormantCleared = false;

        let sIdx = 0;
        let stIdx = 0;
        let spIdx = 0;
        let ggIdx = 0;
        const maxGroundGlows = MAX_SUNMOTES + MAX_STARLIGHT;

        for (const n of this.nodes) {
            const descendEase = n.descendT < 1 ? 1 - Math.pow(1 - n.descendT, 3) : 1;
            const descendDropY = (1 - descendEase) * 3.0;
            const bob = n.absorbing ? 0 : Math.sin(elapsedTime * 2.5 + n.phase) * 0.11;
            const py = n.y + bob + descendDropY;
            const pulse = n.absorbing
                ? Math.max(0.05, 1 - n.absorbT * 0.85)
                : 0.92 + 0.14 * Math.sin(elapsedTime * 3.4 + n.phase);

            if (n.kind === 'sunmotes' && sIdx < MAX_SUNMOTES) {
                this.dummy.position.set(n.x, py, n.z);
                this.dummy.rotation.set(
                    elapsedTime * 0.7 + n.phase,
                    elapsedTime * 1.4 + n.phase,
                    0,
                );
                this.dummy.scale.setScalar(pulse);
                this.dummy.updateMatrix();
                this.sunmoteMesh.setMatrixAt(sIdx, this.dummy.matrix);
                this.dummy.scale.setScalar(pulse * (1.05 + 0.18 * Math.sin(elapsedTime * 4.1 + n.phase)));
                this.dummy.updateMatrix();
                this.sunmoteAuraMesh.setMatrixAt(sIdx, this.dummy.matrix);
                sIdx++;
                if (ggIdx < maxGroundGlows) {
                    const groundY = this.activeZone ? this.activeZone.navigation.getTerrainHeight(n.x, n.z) : n.y - 0.55;
                    const gScale = pulse * descendEase * (0.95 + 0.12 * Math.sin(elapsedTime * 3.1 + n.phase));
                    this.dummy.position.set(n.x, groundY + 0.08, n.z);
                    this.dummy.rotation.set(0, 0, 0);
                    this.dummy.scale.setScalar(Math.max(0.001, gScale));
                    this.dummy.updateMatrix();
                    this.groundGlowMesh.setMatrixAt(ggIdx, this.dummy.matrix);
                    this.groundGlowMesh.setColorAt(ggIdx, this.sunmoteGlowColor);
                    ggIdx++;
                }
            } else if (n.kind === 'starlight' && stIdx < MAX_STARLIGHT) {
                this.dummy.position.set(n.x, py, n.z);
                this.dummy.rotation.set(
                    Math.sin(elapsedTime * 1.1 + n.phase) * 0.22,
                    elapsedTime * 1.2 + n.phase,
                    Math.cos(elapsedTime * 0.9 + n.phase) * 0.18,
                );
                this.dummy.scale.setScalar(pulse);
                this.dummy.updateMatrix();
                this.starlightMesh.setMatrixAt(stIdx, this.dummy.matrix);

                this.dummy.scale.setScalar(pulse * (1.0 + 0.2 * Math.sin(elapsedTime * 3.6 + n.phase + 1.0)));
                this.dummy.updateMatrix();
                this.starlightAuraMesh.setMatrixAt(stIdx, this.dummy.matrix);
                stIdx++;
                if (ggIdx < maxGroundGlows) {
                    const groundY = this.activeZone ? this.activeZone.navigation.getTerrainHeight(n.x, n.z) : n.y - 0.55;
                    const gScale = pulse * descendEase * (1.12 + 0.14 * Math.sin(elapsedTime * 3.4 + n.phase));
                    this.dummy.position.set(n.x, groundY + 0.08, n.z);
                    this.dummy.rotation.set(0, 0, 0);
                    this.dummy.scale.setScalar(Math.max(0.001, gScale));
                    this.dummy.updateMatrix();
                    this.groundGlowMesh.setMatrixAt(ggIdx, this.dummy.matrix);
                    this.groundGlowMesh.setColorAt(ggIdx, this.starlightGlowColor);
                    ggIdx++;
                }

                for (let k = 0; k < SPARKLES_PER_STAR && spIdx < MAX_STARLIGHT * SPARKLES_PER_STAR; k++) {
                    const orbitA = elapsedTime * (1.8 + k * 0.35) + n.phase + (k * Math.PI * 2) / SPARKLES_PER_STAR;
                    const orbitR = (0.31 + k * 0.05) * (n.absorbing ? 1 - n.absorbT * 0.8 : 1);
                    const tilt = (k - 1) * 0.55;
                    const ox = Math.cos(orbitA) * orbitR;
                    const oz = Math.sin(orbitA) * orbitR;
                    const oy = Math.sin(orbitA + tilt) * orbitR * 0.45;
                    const tw = (0.65 + 0.55 * Math.sin(elapsedTime * 5.2 + k * 2.1 + n.phase)) * pulse;
                    this.dummy.position.set(n.x + ox, py + oy, n.z + oz);
                    this.dummy.rotation.set(orbitA, orbitA * 1.3, 0);
                    this.dummy.scale.setScalar(Math.max(0.05, tw));
                    this.dummy.updateMatrix();
                    this.starlightSparkleMesh.setMatrixAt(spIdx++, this.dummy.matrix);
                }
            }
        }

        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        while (sIdx < MAX_SUNMOTES) {
            this.sunmoteMesh.setMatrixAt(sIdx, this.dummy.matrix);
            this.sunmoteAuraMesh.setMatrixAt(sIdx, this.dummy.matrix);
            sIdx++;
        }
        while (stIdx < MAX_STARLIGHT) {
            this.starlightMesh.setMatrixAt(stIdx, this.dummy.matrix);
            this.starlightAuraMesh.setMatrixAt(stIdx, this.dummy.matrix);
            stIdx++;
        }
        while (spIdx < MAX_STARLIGHT * SPARKLES_PER_STAR) {
            this.starlightSparkleMesh.setMatrixAt(spIdx++, this.dummy.matrix);
        }
        while (ggIdx < maxGroundGlows) {
            this.groundGlowMesh.setMatrixAt(ggIdx++, this.dummy.matrix);
        }

        this.sunmoteMesh.instanceMatrix.needsUpdate = true;
        this.sunmoteAuraMesh.instanceMatrix.needsUpdate = true;
        this.starlightMesh.instanceMatrix.needsUpdate = true;
        this.starlightAuraMesh.instanceMatrix.needsUpdate = true;
        this.starlightSparkleMesh.instanceMatrix.needsUpdate = true;
        this.groundGlowMesh.instanceMatrix.needsUpdate = true;
        if (this.groundGlowMesh.instanceColor) {
            this.groundGlowMesh.instanceColor.needsUpdate = true;
        }
    }

    private syncGlowLights(
        elapsedTime: number,
        playerPos: THREE.Vector3,
        lanternBoost: number,
    ): void {
        const pool = this.lightStates.length;
        const nearest = this.nearestSlots;
        for (let i = 0; i < pool; i++) {
            nearest[i]!.node = null;
            nearest[i]!.distSq = Infinity;
        }

        for (let i = 0; i < this.nodes.length; i++) {
            const n = this.nodes[i]!;
            if (n.absorbing) continue;
            const dx = n.x - playerPos.x;
            const dz = n.z - playerPos.z;
            const distSq = dx * dx + dz * dz;
            if (distSq >= nearest[pool - 1]!.distSq) continue;
            let pos = pool - 1;
            while (pos > 0 && distSq < nearest[pos - 1]!.distSq) {
                nearest[pos]!.node = nearest[pos - 1]!.node;
                nearest[pos]!.distSq = nearest[pos - 1]!.distSq;
                pos--;
            }
            nearest[pos]!.node = n;
            nearest[pos]!.distSq = distSq;
        }

        for (let i = 0; i < pool; i++) {
            const state = this.lightStates[i]!;
            const n = nearest[i]!.node;
            nearest[i]!.node = null;
            if (!n) {
                state.intensity = 0;
                continue;
            }
            const bob = Math.sin(elapsedTime * 2.5 + n.phase) * 0.11;
            const descendDropY = n.descendT < 1 ? (1 - (1 - Math.pow(1 - n.descendT, 3))) * 3.0 : 0;
            const flicker = 0.9 + 0.1 * Math.sin(elapsedTime * 4.4 + n.phase);
            state.x = n.x;
            state.y = n.y + bob + descendDropY;
            state.z = n.z;
            if (n.kind === 'starlight') {
                state.color = 0x557fff;
                state.intensity = (4.5 + lanternBoost * 2.2) * flicker;
            } else {
                state.color = 0xffcf40;
                state.intensity = (3.6 + lanternBoost * 2.1) * flicker;
            }
        }
    }

    private clearMeshInstances(mesh: THREE.InstancedMesh, count: number): void {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        for (let i = 0; i < count; i++) {
            mesh.setMatrixAt(i, this.dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
    }
}
