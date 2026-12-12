import * as THREE from 'three';
import type { CloakId, HairId } from '../assets/palettes/cosmetics';
import { BambooSpringArch } from '../assets/prefabs/BambooSpringArch';
import { createMossyBoulders } from '../assets/prefabs/Boulders';
import { CoastalPine } from '../assets/prefabs/CoastalPine';
import { buildCrystalSpire } from '../assets/prefabs/CrystalSpire';
import { PaperBoat, type PaperBoatVariant } from '../assets/prefabs/PaperBoat';
import { StoneLantern } from '../assets/prefabs/StoneLantern';
import { ValleyFlora, type ValleyFloraVariant } from '../assets/prefabs/ValleyFlora';
import { WandererRig } from '../entities/wanderer/WandererRig';
import type { AudioEngine } from '../environment/AudioEngine';

export const TIDE_RUNNER_GAME_ID = 'tide_runner';

export type TideRunnerState = 'ready' | 'playing' | 'gameover';

export interface TideRunnerTimeOfDay {
    readonly id: 'morning' | 'golden' | 'dusk' | 'night';
    readonly timeLabel: string;
    readonly skyHex: number;
    readonly fogHex: number;
    readonly fogDensity: number;
    readonly sunHex: number;
    readonly sunIntensity: number;
    readonly hemiSkyHex: number;
    readonly hemiGroundHex: number;
    readonly hemiIntensity: number;
    readonly lanternBoost: number;
}

export interface TideRunnerLocation {
    readonly id: 'terrace' | 'valley' | 'glass' | 'reef';
    readonly biomeLabel: string;
    readonly waterHex: number;
    readonly waterEmissiveHex: number;
    readonly plankHex: number;
    readonly railHex: number;
    readonly trimHex: number;
    readonly isletHex: number;
    readonly featuredHint: string;
}

export const TIDE_RUNNER_TIMES: readonly TideRunnerTimeOfDay[] = [
    {
        id: 'morning',
        timeLabel: 'Morning',
        skyHex: 0x9bd6e3,
        fogHex: 0xb2e1ea,
        fogDensity: 0.0115,
        sunHex: 0xfff5d9,
        sunIntensity: 1.75,
        hemiSkyHex: 0xe6f8fc,
        hemiGroundHex: 0x6f8566,
        hemiIntensity: 1.25,
        lanternBoost: 0.45,
    },
    {
        id: 'golden',
        timeLabel: 'Golden Hour',
        skyHex: 0xe9b07f,
        fogHex: 0xf0be92,
        fogDensity: 0.0122,
        sunHex: 0xffbe6b,
        sunIntensity: 1.85,
        hemiSkyHex: 0xffe2be,
        hemiGroundHex: 0x6e523f,
        hemiIntensity: 1.12,
        lanternBoost: 0.95,
    },
    {
        id: 'dusk',
        timeLabel: 'Dusk',
        skyHex: 0x8687b5,
        fogHex: 0x9998c2,
        fogDensity: 0.0128,
        sunHex: 0xffad99,
        sunIntensity: 1.38,
        hemiSkyHex: 0xd1c8eb,
        hemiGroundHex: 0x4b4e69,
        hemiIntensity: 1.05,
        lanternBoost: 1.5,
    },
    {
        id: 'night',
        timeLabel: 'Starlight',
        skyHex: 0x334b73,
        fogHex: 0x3c5782,
        fogDensity: 0.0132,
        sunHex: 0xc4deff,
        sunIntensity: 1.18,
        hemiSkyHex: 0x7da1d4,
        hemiGroundHex: 0x26354d,
        hemiIntensity: 0.96,
        lanternBoost: 2.1,
    },
] as const;

export const TIDE_RUNNER_LOCATIONS: readonly TideRunnerLocation[] = [
    {
        id: 'terrace',
        biomeLabel: 'Terrace Boardwalk',
        waterHex: 0x3fa3b8,
        waterEmissiveHex: 0x164959,
        plankHex: 0xa68560,
        railHex: 0xcfb18b,
        trimHex: 0xfff0b3,
        isletHex: 0x5c9662,
        featuredHint: 'Boulders & Paper Boats',
    },
    {
        id: 'valley',
        biomeLabel: 'Sunken Valley',
        waterHex: 0x568d7e,
        waterEmissiveHex: 0x1e3f38,
        plankHex: 0x946b4b,
        railHex: 0xcfa074,
        trimHex: 0xffd27a,
        isletHex: 0x6f874c,
        featuredHint: 'Bamboo Arches & Boats',
    },
    {
        id: 'glass',
        biomeLabel: 'Glass Flats',
        waterHex: 0x6388b8,
        waterEmissiveHex: 0x25385c,
        plankHex: 0xa6abb8,
        railHex: 0xd0d5e6,
        trimHex: 0xa4d4ff,
        isletHex: 0x7685a3,
        featuredHint: 'Crystal Spires & Arches',
    },
    {
        id: 'reef',
        biomeLabel: 'Moonlit Reef',
        waterHex: 0x2f7d8f,
        waterEmissiveHex: 0x133847,
        plankHex: 0x7b8599,
        railHex: 0xa6b5cf,
        trimHex: 0x7cf7e4,
        isletHex: 0x457d76,
        featuredHint: 'Lanterns & Fast Boats',
    },
] as const;

export interface TideRunnerStats {
    readonly score: number;
    readonly distance: number;
    readonly sunmotes: number;
    readonly starlight: number;
    readonly speedMultiplier: number;
    readonly kmStage: number;
    readonly biomeLabel: string;
    readonly timeLabel: string;
}

export interface TideRunnerMilestone {
    readonly km: number;
    readonly timeLabel: string;
    readonly biomeLabel: string;
    readonly featuredHint: string;
}

export interface TideRunnerCallbacks {
    readonly onStats: (stats: TideRunnerStats) => void;
    readonly onStateChange: (state: TideRunnerState) => void;
    readonly onGameOver: (result: TideRunnerStats) => void;
    readonly onMilestone?: (milestone: TideRunnerMilestone) => void;
    readonly onPickup?: (kind: 'sunmote' | 'starlight', points: number) => void;
}

type ObstacleKind = 'boulder' | 'boat' | 'arch' | 'lantern' | 'crystal';

interface PooledObstacle {
    readonly kind: ObstacleKind;
    readonly root: THREE.Group;
    readonly dispose: () => void;
    readonly update?: (dt: number, elapsed: number, lanternBoost: number) => void;
    active: boolean;
    lane: number; // -1, 0, 1
    z: number;
    extraSpeed: number;
}

interface PooledPickup {
    readonly kind: 'sunmote' | 'starlight';
    readonly root: THREE.Group;
    active: boolean;
    lane: number;
    y: number;
    z: number;
    phase: number;
}

interface SceneryProp {
    readonly root: THREE.Group;
    readonly dispose: () => void;
    readonly update?: (dt: number, elapsed: number, lanternBoost: number) => void;
    side: -1 | 1;
    offsetX: number;
    z: number;
}

interface BurstParticle {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    age: number;
    life: number;
    scale: number;
}

const LANE_X = [-1.78, 0, 1.78] as const;
const TRACK_SEGMENT_LEN = 12;
const TRACK_SEGMENT_COUNT = 8;
const TRACK_TOTAL_LEN = TRACK_SEGMENT_LEN * TRACK_SEGMENT_COUNT;
const SPAWN_Z = -80;
const DESPAWN_Z = 12;
const PARK_POS = new THREE.Vector3(0, -60, 40);

const BASE_SPEED = 12.0;
const JUMP_VELOCITY = 11.8;
const GRAVITY = 33.5;
const FAST_FALL_VELOCITY = -23.0;
const SLIDE_DURATION = 0.56;
const JUMP_BUFFER_SEC = 0.14;
const BURST_POOL_SIZE = 28;

export class TideRunnerGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly audio: AudioEngine;
    private readonly callbacks: TideRunnerCallbacks;

    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene: THREE.Scene;
    private readonly fog: THREE.FogExp2;
    private readonly camera: THREE.PerspectiveCamera;
    private readonly rig: WandererRig;

    private readonly hemiLight: THREE.HemisphereLight;
    private readonly sunLight: THREE.DirectionalLight;
    private readonly waterMat: THREE.MeshStandardMaterial;
    private readonly plankMat: THREE.MeshStandardMaterial;
    private readonly railMat: THREE.MeshStandardMaterial;
    private readonly trimMat: THREE.MeshBasicMaterial;
    private readonly isletMat: THREE.MeshStandardMaterial;

    private readonly trackSegments: THREE.Group[] = [];
    private readonly sceneryProps: SceneryProp[] = [];
    private readonly obstacles: PooledObstacle[] = [];
    private readonly pickups: PooledPickup[] = [];
    private readonly waterMesh: THREE.Mesh;

    // Pooled particle bursts (game-feel)
    private readonly burstMesh: THREE.InstancedMesh;
    private readonly burstParticles: BurstParticle[] = [];
    private readonly burstDummy = new THREE.Object3D();
    private readonly burstColorTmp = new THREE.Color();
    private burstCursor = 0;

    // Scratch colors for smooth biome blending
    private readonly skyColor = new THREE.Color(TIDE_RUNNER_TIMES[0].skyHex);
    private readonly tmpColor = new THREE.Color();

    private readonly ownedGeos: THREE.BufferGeometry[] = [];
    private readonly ownedMats: THREE.Material[] = [];

    private state: TideRunnerState = 'ready';
    private runningLoop = false;
    private rafId = 0;
    private lastFrameTime = 0;
    private elapsed = 0;

    // Player movement state
    private targetLane = 0;
    private playerX = 0;
    private playerY = 0;
    private playerVy = 0;
    private runPhase = 0;
    private slideTimer = 0;
    private jumpBufferTimer = 0;
    private fastFallQueuedSlide = false;
    private laneTilt = 0;
    private stepSoundTimer = 0;

    // Game-feel juice state (trauma shake, hit-stop, squash & stretch)
    private trauma = 0;
    private shakeClock = 0;
    private hitStopRemaining = 0;
    private hitStopScale = 1.0;
    private squashX = 1;
    private squashY = 1;
    private squashZ = 1;
    private reduceMotion = false;

    // Run scoring, random time/location stage & wave spawning
    private speed = BASE_SPEED;
    private distance = 0;
    private sunmotes = 0;
    private starlight = 0;
    private currentKmStage = 0;
    private currentTimeIndex = 0;
    private currentLocationIndex = 0;
    private currentLanternBoost = TIDE_RUNNER_TIMES[0].lanternBoost;
    private nextWaveDist = 14;
    private lastHudBroadcast = 0;
    private disposed = false;

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: TideRunnerCallbacks,
        initialCloak: CloakId = 'terracotta',
        initialHair: HairId = 'sweptCrop',
    ) {
        this.canvas = canvas;
        this.audio = audio;
        this.callbacks = callbacks;
        this.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.12;
        this.renderer.shadowMap.enabled = false;

        const initTime = TIDE_RUNNER_TIMES[0];
        const initLoc = TIDE_RUNNER_LOCATIONS[0];
        this.scene = new THREE.Scene();
        this.scene.background = this.skyColor;
        this.fog = new THREE.FogExp2(initTime.fogHex, initTime.fogDensity);
        this.scene.fog = this.fog;

        this.camera = new THREE.PerspectiveCamera(56, 16 / 10, 0.2, 130);
        this.camera.position.set(0, 3.65, 6.2);
        this.camera.lookAt(0, 1.3, -10);

        // Bright sunlit coastal lighting (zero PointLight toggles for mobile GPU stability)
        this.hemiLight = new THREE.HemisphereLight(
            initTime.hemiSkyHex,
            initTime.hemiGroundHex,
            initTime.hemiIntensity,
        );
        this.scene.add(this.hemiLight);

        this.sunLight = new THREE.DirectionalLight(initTime.sunHex, initTime.sunIntensity);
        this.sunLight.position.set(12, 22, 10);
        this.scene.add(this.sunLight);

        const rim = new THREE.DirectionalLight(0xc2ebff, 0.42);
        rim.position.set(-10, 9, -14);
        this.scene.add(rim);

        // Shared biome-reactive materials
        this.waterMat = new THREE.MeshStandardMaterial({
            color: initLoc.waterHex,
            roughness: 0.26,
            metalness: 0.14,
            emissive: initLoc.waterEmissiveHex,
            emissiveIntensity: 0.28,
        });
        this.plankMat = new THREE.MeshStandardMaterial({
            color: initLoc.plankHex,
            roughness: 0.84,
            metalness: 0.02,
        });
        this.railMat = new THREE.MeshStandardMaterial({
            color: initLoc.railHex,
            roughness: 0.72,
        });
        this.trimMat = new THREE.MeshBasicMaterial({
            color: initLoc.trimHex,
            transparent: true,
            opacity: 0.45,
        });
        this.isletMat = new THREE.MeshStandardMaterial({
            color: initLoc.isletHex,
            roughness: 0.9,
            flatShading: true,
        });
        this.ownedMats.push(this.waterMat, this.plankMat, this.railMat, this.trimMat, this.isletMat);

        // Sunlit coastal water beneath the boardwalk
        const waterGeo = new THREE.PlaneGeometry(150, 160);
        this.ownedGeos.push(waterGeo);
        this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
        this.waterMesh.rotation.x = -Math.PI / 2;
        this.waterMesh.position.set(0, -0.58, -44);
        this.scene.add(this.waterMesh);

        // Pooled sparkle burst InstancedMesh (pre-allocated, zero runtime allocs)
        const burstGeo = new THREE.OctahedronGeometry(0.11, 0);
        const burstMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.92,
        });
        this.ownedGeos.push(burstGeo);
        this.ownedMats.push(burstMat);
        this.burstMesh = new THREE.InstancedMesh(burstGeo, burstMat, BURST_POOL_SIZE);
        this.burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.burstMesh.frustumCulled = false;
        this.burstDummy.position.copy(PARK_POS);
        this.burstDummy.scale.setScalar(0);
        this.burstDummy.updateMatrix();
        for (let i = 0; i < BURST_POOL_SIZE; i++) {
            this.burstParticles.push({
                x: 0,
                y: -60,
                z: 40,
                vx: 0,
                vy: 0,
                vz: 0,
                age: 1,
                life: 1,
                scale: 0,
            });
            this.burstMesh.setMatrixAt(i, this.burstDummy.matrix);
            this.burstMesh.setColorAt(i, this.burstColorTmp.setHex(0xffd84a));
        }
        this.burstMesh.instanceMatrix.needsUpdate = true;
        if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;
        this.scene.add(this.burstMesh);

        this.buildTrackSegments();
        this.buildSceneryPool();
        this.buildObstaclePool();
        this.buildPickupPool();

        // Player's actual WandererRig
        this.rig = new WandererRig(initialCloak, false, initialHair);
        this.rig.root.rotation.y = Math.PI;
        this.rig.root.position.set(0, 0, 0);
        this.scene.add(this.rig.root);

        this.resize();
        this.resetRunState('ready');
    }

    public setAppearance(cloakId: CloakId, hairId: HairId): void {
        this.rig.setCloak(cloakId);
        this.rig.setHairStyle(hairId);
    }

    public getState(): TideRunnerState {
        return this.state;
    }

    public getStats(): TideRunnerStats {
        return this.computeStats();
    }

    public resize(): void {
        if (this.disposed) return;
        const parent = this.canvas.parentElement;
        const w = Math.max(240, Math.floor(parent?.clientWidth || this.canvas.clientWidth || 480));
        const h = Math.max(180, Math.floor(parent?.clientHeight || this.canvas.clientHeight || 300));
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        const portraitBoost = this.camera.aspect < 1.15
            ? THREE.MathUtils.clamp((1.15 - this.camera.aspect) * 24, 0, 14)
            : 0;
        this.camera.fov = 56 + portraitBoost;
        this.camera.updateProjectionMatrix();
        if (!this.runningLoop) {
            this.renderer.render(this.scene, this.camera);
        }
    }

    public setActive(active: boolean): void {
        if (this.disposed) return;
        if (active) {
            this.resize();
            if (!this.runningLoop) {
                this.runningLoop = true;
                this.lastFrameTime = performance.now();
                this.rafId = requestAnimationFrame(this.tick);
            }
        } else {
            this.runningLoop = false;
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = 0;
            }
        }
    }

    public startRun(): void {
        if (this.disposed) return;
        this.resetRunState('playing');
        this.audio.playWindChime(0.18, 2);
        this.setActive(true);
    }

    public moveLeft(): void {
        if (this.state !== 'playing') return;
        if (this.targetLane > -1) {
            this.targetLane -= 1;
            this.laneTilt = 0.28;
            this.setSquash(1.1, 0.94, 1.0);
            this.audio.playWaterPlop(1.18, 0.1);
        }
    }

    public moveRight(): void {
        if (this.state !== 'playing') return;
        if (this.targetLane < 1) {
            this.targetLane += 1;
            this.laneTilt = -0.28;
            this.setSquash(1.1, 0.94, 1.0);
            this.audio.playWaterPlop(1.02, 0.1);
        }
    }

    public jump(): void {
        if (this.state !== 'playing') {
            this.startRun();
            return;
        }
        if (this.playerY <= 0.04) {
            this.executeJump();
        } else {
            this.jumpBufferTimer = JUMP_BUFFER_SEC;
        }
    }

    public slide(): void {
        if (this.state !== 'playing') return;
        if (this.playerY > 0.08) {
            this.playerVy = Math.min(this.playerVy, FAST_FALL_VELOCITY);
            this.fastFallQueuedSlide = true;
            this.audio.playWaterPlop(0.75, 0.12);
        } else {
            this.slideTimer = SLIDE_DURATION;
            this.setSquash(1.16, 0.82, 1.12);
            this.audio.playWaterPlop(0.82, 0.1);
        }
    }

    private executeJump(): void {
        this.playerVy = JUMP_VELOCITY;
        this.playerY = 0.05;
        this.slideTimer = 0;
        this.jumpBufferTimer = 0;
        this.fastFallQueuedSlide = false;
        this.setSquash(0.86, 1.2, 0.86);
        this.spawnBurst(this.playerX, 0.15, 0, 5, 0xfff0b3);
        this.audio.playBambooSpring();
    }

    private setSquash(x: number, y: number, z: number): void {
        if (this.reduceMotion) return;
        this.squashX = x;
        this.squashY = y;
        this.squashZ = z;
    }

    private addTrauma(amount: number): void {
        if (this.reduceMotion) return;
        this.trauma = Math.min(1, this.trauma + amount);
    }

    private triggerHitStop(durationSec: number, slowScale = 0.08): void {
        if (this.reduceMotion) return;
        this.hitStopRemaining = Math.max(this.hitStopRemaining, durationSec);
        this.hitStopScale = slowScale;
    }

    private spawnBurst(x: number, y: number, z: number, count: number, colorHex: number): void {
        this.burstColorTmp.setHex(colorHex);
        for (let i = 0; i < count; i++) {
            const p = this.burstParticles[this.burstCursor];
            const idx = this.burstCursor;
            this.burstCursor = (this.burstCursor + 1) % BURST_POOL_SIZE;

            const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
            const speed = 2.0 + Math.random() * 2.8;
            p.x = x;
            p.y = y;
            p.z = z;
            p.vx = Math.cos(angle) * speed;
            p.vy = 1.6 + Math.random() * 2.8;
            p.vz = Math.sin(angle) * speed + 1.2;
            p.age = 0;
            p.life = 0.34 + Math.random() * 0.22;
            p.scale = 0.85 + Math.random() * 0.55;
            this.burstMesh.setColorAt(idx, this.burstColorTmp);
        }
        if (this.burstMesh.instanceColor) {
            this.burstMesh.instanceColor.needsUpdate = true;
        }
    }

    private getCurrentTime(): TideRunnerTimeOfDay {
        return TIDE_RUNNER_TIMES[this.currentTimeIndex % TIDE_RUNNER_TIMES.length];
    }

    private getCurrentLocation(): TideRunnerLocation {
        return TIDE_RUNNER_LOCATIONS[this.currentLocationIndex % TIDE_RUNNER_LOCATIONS.length];
    }

    private pickRandomEnvironment(avoidCurrent: boolean): void {
        const pickDifferent = (len: number, prev: number): number => {
            if (!avoidCurrent || len <= 1) return Math.floor(Math.random() * len);
            let next = Math.floor(Math.random() * (len - 1));
            if (next >= prev) next += 1;
            return next;
        };
        this.currentTimeIndex = pickDifferent(TIDE_RUNNER_TIMES.length, this.currentTimeIndex);
        this.currentLocationIndex = pickDifferent(TIDE_RUNNER_LOCATIONS.length, this.currentLocationIndex);
    }

    private applyEnvironmentImmediate(time: TideRunnerTimeOfDay, loc: TideRunnerLocation): void {
        this.skyColor.setHex(time.skyHex);
        this.fog.color.setHex(time.fogHex);
        this.fog.density = time.fogDensity;
        this.waterMat.color.setHex(loc.waterHex);
        this.waterMat.emissive.setHex(loc.waterEmissiveHex);
        this.plankMat.color.setHex(loc.plankHex);
        this.railMat.color.setHex(loc.railHex);
        this.trimMat.color.setHex(loc.trimHex);
        this.isletMat.color.setHex(loc.isletHex);
        this.sunLight.color.setHex(time.sunHex);
        this.sunLight.intensity = time.sunIntensity;
        this.hemiLight.color.setHex(time.hemiSkyHex);
        this.hemiLight.groundColor.setHex(time.hemiGroundHex);
        this.hemiLight.intensity = time.hemiIntensity;
        this.currentLanternBoost = time.lanternBoost;
    }

    private blendTowardEnvironment(time: TideRunnerTimeOfDay, loc: TideRunnerLocation, dt: number): void {
        const t = Math.min(1, dt * 1.15);
        this.skyColor.lerp(this.tmpColor.setHex(time.skyHex), t);
        this.fog.color.lerp(this.tmpColor.setHex(time.fogHex), t);
        this.fog.density = THREE.MathUtils.lerp(this.fog.density, time.fogDensity, t);
        this.waterMat.color.lerp(this.tmpColor.setHex(loc.waterHex), t);
        this.waterMat.emissive.lerp(this.tmpColor.setHex(loc.waterEmissiveHex), t);
        this.plankMat.color.lerp(this.tmpColor.setHex(loc.plankHex), t);
        this.railMat.color.lerp(this.tmpColor.setHex(loc.railHex), t);
        this.trimMat.color.lerp(this.tmpColor.setHex(loc.trimHex), t);
        this.isletMat.color.lerp(this.tmpColor.setHex(loc.isletHex), t);
        this.sunLight.color.lerp(this.tmpColor.setHex(time.sunHex), t);
        this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, time.sunIntensity, t);
        this.hemiLight.color.lerp(this.tmpColor.setHex(time.hemiSkyHex), t);
        this.hemiLight.groundColor.lerp(this.tmpColor.setHex(time.hemiGroundHex), t);
        this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, time.hemiIntensity, t);
        this.currentLanternBoost = THREE.MathUtils.lerp(this.currentLanternBoost, time.lanternBoost, t);
    }

    private computeStats(): TideRunnerStats {
        const distScore = Math.floor(this.distance * 2.2);
        const score = distScore + this.sunmotes * 10 + this.starlight * 50;
        const time = this.getCurrentTime();
        const loc = this.getCurrentLocation();
        return {
            score,
            distance: Math.floor(this.distance),
            sunmotes: this.sunmotes,
            starlight: this.starlight,
            speedMultiplier: Math.round((this.speed / BASE_SPEED) * 10) / 10,
            kmStage: this.currentKmStage,
            biomeLabel: loc.biomeLabel,
            timeLabel: time.timeLabel,
        };
    }

    private resetRunState(nextState: TideRunnerState): void {
        this.state = nextState;
        this.targetLane = 0;
        this.playerX = 0;
        this.playerY = 0;
        this.playerVy = 0;
        this.slideTimer = 0;
        this.jumpBufferTimer = 0;
        this.fastFallQueuedSlide = false;
        this.laneTilt = 0;
        this.trauma = 0;
        this.hitStopRemaining = 0;
        this.hitStopScale = 1.0;
        this.squashX = 1;
        this.squashY = 1;
        this.squashZ = 1;
        this.speed = BASE_SPEED;
        this.distance = 0;
        this.sunmotes = 0;
        this.starlight = 0;
        this.currentKmStage = 0;
        this.nextWaveDist = 14;
        this.stepSoundTimer = 0;

        this.pickRandomEnvironment(false);
        this.applyEnvironmentImmediate(this.getCurrentTime(), this.getCurrentLocation());

        for (const obs of this.obstacles) {
            obs.active = false;
            obs.root.position.copy(PARK_POS);
        }
        for (const p of this.pickups) {
            p.active = false;
            p.root.position.copy(PARK_POS);
        }
        for (let i = 0; i < BURST_POOL_SIZE; i++) {
            this.burstParticles[i].age = this.burstParticles[i].life;
        }

        this.rig.root.position.set(0, 0, 0);
        this.rig.root.rotation.set(0, Math.PI, 0);
        this.rig.root.scale.set(1, 1, 1);
        this.rig.updateIdlePose(1, this.elapsed);

        if (nextState === 'playing') {
            this.spawnPickupLine(0, -18, 4, 2.2, 0.65, 'sunmote');
            this.spawnWave(-36);
            this.spawnWave(-54);
            this.spawnWave(-72);
        }

        this.callbacks.onStateChange(nextState);
        this.callbacks.onStats(this.computeStats());
    }

    private buildTrackSegments(): void {
        const postMat = new THREE.MeshStandardMaterial({
            color: 0x6b5440,
            roughness: 0.88,
        });
        this.ownedMats.push(postMat);

        const deckGeo = new THREE.BoxGeometry(6.0, 0.24, TRACK_SEGMENT_LEN - 0.14);
        const dividerGeo = new THREE.BoxGeometry(0.1, 0.045, TRACK_SEGMENT_LEN);
        const curbGeo = new THREE.BoxGeometry(0.24, 0.24, TRACK_SEGMENT_LEN);
        const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.05, 6);
        const glowStripGeo = new THREE.BoxGeometry(0.06, 0.035, TRACK_SEGMENT_LEN);
        this.ownedGeos.push(deckGeo, dividerGeo, curbGeo, postGeo, glowStripGeo);

        for (let i = 0; i < TRACK_SEGMENT_COUNT; i++) {
            const seg = new THREE.Group();
            seg.position.set(0, 0, 6 - i * TRACK_SEGMENT_LEN);

            const deck = new THREE.Mesh(deckGeo, this.plankMat);
            deck.position.y = -0.14;
            seg.add(deck);

            for (const dx of [-0.89, 0.89]) {
                const div = new THREE.Mesh(dividerGeo, this.railMat);
                div.position.set(dx, -0.004, 0);
                seg.add(div);
            }

            for (const side of [-1, 1] as const) {
                const curb = new THREE.Mesh(curbGeo, postMat);
                curb.position.set(side * 3.0, 0.02, 0);
                seg.add(curb);

                const strip = new THREE.Mesh(glowStripGeo, this.trimMat);
                strip.position.set(side * 2.86, 0.145, 0);
                seg.add(strip);

                for (const pz of [-4, 2]) {
                    const post = new THREE.Mesh(postGeo, postMat);
                    post.position.set(side * 3.08, -0.1, pz);
                    seg.add(post);
                }
            }

            this.scene.add(seg);
            this.trackSegments.push(seg);
        }
    }

    private buildSceneryPool(): void {
        const floraVariants: ValleyFloraVariant[] = [
            'BambooCluster',
            'OrchardBlossom',
            'PaddyReeds',
            'CedarTree',
        ];
        const isletGeo = new THREE.CylinderGeometry(1.8, 2.4, 0.65, 7);
        this.ownedGeos.push(isletGeo);

        for (let i = 0; i < 14; i++) {
            const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
            const z = 4 - i * 6.8;
            const offsetX = 5.5 + (i % 3) * 1.45;
            const wrapper = new THREE.Group();

            const islet = new THREE.Mesh(isletGeo, this.isletMat);
            islet.position.y = -0.58;
            wrapper.add(islet);

            let disposeFn = () => {};
            let updateFn: ((dt: number, elapsed: number, lanternBoost: number) => void) | undefined;

            if (i % 4 === 0) {
                const pine = new CoastalPine({
                    variant: i % 8 === 0 ? 'Bonsai' : 'Windswept',
                    seed: i + 3,
                });
                pine.group.scale.setScalar(0.82);
                pine.group.position.y = -0.3;
                wrapper.add(pine.group);
                disposeFn = () => pine.dispose();
                updateFn = (_dt, el) => pine.update(el);
            } else if (i % 4 === 2) {
                const lantern = new StoneLantern({
                    id: `runner-side-lantern-${i}`,
                    name: 'Pier Lantern',
                    x: 0,
                    z: 0,
                    groundY: -0.22,
                    initialLit: true,
                    useOwnLight: false,
                });
                lantern.group.scale.setScalar(1.08);
                wrapper.add(lantern.group);
                disposeFn = () => lantern.dispose();
                updateFn = (dt, el, lb) => lantern.update(dt, el, true, lb);
            } else {
                const variant = floraVariants[i % floraVariants.length];
                const flora = new ValleyFlora({ variant, seed: i * 7 + 11 });
                flora.group.scale.setScalar(variant === 'PaddyReeds' ? 1.4 : 0.92);
                flora.group.position.y = -0.3;
                wrapper.add(flora.group);
                disposeFn = () => flora.dispose();
                updateFn = (_dt, el) => flora.update(el);
            }

            wrapper.position.set(side * offsetX, 0, z);
            this.scene.add(wrapper);
            this.sceneryProps.push({
                root: wrapper,
                dispose: disposeFn,
                update: updateFn,
                side,
                offsetX,
                z,
            });
        }
    }

    private buildObstaclePool(): void {
        // Shared readability floor cues (shape + contrast, never color alone!)
        const jumpStripGeo = new THREE.PlaneGeometry(1.38, 0.34);
        jumpStripGeo.rotateX(-Math.PI / 2);
        const jumpStripMat = new THREE.MeshBasicMaterial({
            color: 0xffd84a,
            transparent: true,
            opacity: 0.72,
            depthWrite: false,
        });

        const slideStripGeo = new THREE.PlaneGeometry(1.42, 0.9);
        slideStripGeo.rotateX(-Math.PI / 2);
        const slideStripMat = new THREE.MeshBasicMaterial({
            color: 0x62f5e6,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
        });

        const blockPadGeo = new THREE.RingGeometry(0.46, 0.74, 16);
        blockPadGeo.rotateX(-Math.PI / 2);
        const blockPadMat = new THREE.MeshBasicMaterial({
            color: 0xff6b6b,
            transparent: true,
            opacity: 0.65,
            depthWrite: false,
        });

        const wakeGeo = new THREE.PlaneGeometry(1.18, 1.55);
        wakeGeo.rotateX(-Math.PI / 2);
        const wakeMat = new THREE.MeshBasicMaterial({
            color: 0xdff8ff,
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
        });

        this.ownedGeos.push(jumpStripGeo, slideStripGeo, blockPadGeo, wakeGeo);
        this.ownedMats.push(jumpStripMat, slideStripMat, blockPadMat, wakeMat);

        // 1. Low Hurdle: Mossy Boulders (JUMP OVER)
        for (let i = 0; i < 10; i++) {
            const root = new THREE.Group();
            const cluster = createMossyBoulders(
                [
                    { x: 0, z: 0, r: 0.54, sy: 0.74 },
                    { x: -0.44, z: 0.1, r: 0.37, sy: 0.66 },
                    { x: 0.44, z: -0.06, r: 0.35, sy: 0.7 },
                ],
                () => 0,
            );
            root.add(cluster.group);

            const jumpStrip = new THREE.Mesh(jumpStripGeo, jumpStripMat);
            jumpStrip.position.set(0, 0.03, 0.72);
            root.add(jumpStrip);

            root.position.copy(PARK_POS);
            this.scene.add(root);
            this.obstacles.push({
                kind: 'boulder',
                root,
                dispose: () => cluster.dispose(),
                active: false,
                lane: 0,
                z: 40,
                extraSpeed: 0,
            });
        }

        // 2. Moving Low Hurdle: Drifting Paper Boat (JUMP OVER or DODGE)
        const boatVariants: PaperBoatVariant[] = ['Parchment', 'Starlight', 'Blush'];
        for (let i = 0; i < 6; i++) {
            const root = new THREE.Group();
            const boat = new PaperBoat({
                variant: boatVariants[i % boatVariants.length],
                special: i === 0,
            });
            boat.group.scale.setScalar(1.42);
            root.add(boat.group);

            const wake = new THREE.Mesh(wakeGeo, wakeMat);
            wake.position.set(0, 0.025, 0.2);
            root.add(wake);

            const jumpStrip = new THREE.Mesh(jumpStripGeo, jumpStripMat);
            jumpStrip.position.set(0, 0.032, 0.96);
            root.add(jumpStrip);

            root.position.copy(PARK_POS);
            this.scene.add(root);
            this.obstacles.push({
                kind: 'boat',
                root,
                dispose: () => boat.dispose(),
                update: (dt, el) => boat.update(dt, el),
                active: false,
                lane: 0,
                z: 40,
                extraSpeed: 2.2,
            });
        }

        // 3. Overhead Slide Barrier: BambooSpringArch + high-contrast crossbar + hanging pennants (SLIDE UNDER)
        const beamGeo = new THREE.CylinderGeometry(0.13, 0.13, 1.62, 8);
        beamGeo.rotateZ(Math.PI / 2);
        const beamMat = new THREE.MeshStandardMaterial({
            color: 0xf0be60,
            roughness: 0.55,
            emissive: 0x7d4c10,
            emissiveIntensity: 0.42,
        });
        const pennantGeo = new THREE.PlaneGeometry(0.24, 0.34);
        const pennantMat = new THREE.MeshBasicMaterial({
            color: 0xff7b63,
            side: THREE.DoubleSide,
        });
        const postGeo = new THREE.CylinderGeometry(0.075, 0.09, 2.35, 6);
        const postMat = new THREE.MeshStandardMaterial({
            color: 0x5f8548,
            roughness: 0.72,
        });
        this.ownedGeos.push(beamGeo, pennantGeo, postGeo);
        this.ownedMats.push(beamMat, pennantMat, postMat);

        for (let i = 0; i < 6; i++) {
            const root = new THREE.Group();
            const arch = new BambooSpringArch({ yaw: 0 });
            arch.group.scale.set(0.68, 0.72, 0.68);
            arch.group.position.set(0, 1.12, 0);
            root.add(arch.group);

            const beam = new THREE.Mesh(beamGeo, beamMat);
            beam.position.set(0, 1.22, 0);
            root.add(beam);

            // Hanging warning pennants make the head-height clearance unmistakable
            for (const px of [-0.46, 0, 0.46]) {
                const pennant = new THREE.Mesh(pennantGeo, pennantMat);
                pennant.position.set(px, 1.0, 0.08);
                root.add(pennant);
            }

            for (const sx of [-0.76, 0.76]) {
                const p = new THREE.Mesh(postGeo, postMat);
                p.position.set(sx, 1.15, 0);
                root.add(p);
            }

            const slideStrip = new THREE.Mesh(slideStripGeo, slideStripMat);
            slideStrip.position.set(0, 0.03, 0.25);
            root.add(slideStrip);

            root.position.copy(PARK_POS);
            this.scene.add(root);
            this.obstacles.push({
                kind: 'arch',
                root,
                dispose: () => arch.dispose(),
                update: (dt, el) => arch.update(dt, el),
                active: false,
                lane: 0,
                z: 40,
                extraSpeed: 0,
            });
        }

        // 4. Tall Blocker: Lit Stone Lantern Pillar (SWITCH LANES)
        for (let i = 0; i < 6; i++) {
            const root = new THREE.Group();
            const lantern = new StoneLantern({
                id: `runner-obs-lantern-${i}`,
                name: 'Stone Lantern',
                x: 0,
                z: 0,
                groundY: 0,
                initialLit: true,
                useOwnLight: false,
            });
            lantern.group.scale.set(1.42, 1.65, 1.42);
            root.add(lantern.group);

            const pad = new THREE.Mesh(blockPadGeo, blockPadMat);
            pad.position.set(0, 0.03, 0);
            root.add(pad);

            root.position.copy(PARK_POS);
            this.scene.add(root);
            this.obstacles.push({
                kind: 'lantern',
                root,
                dispose: () => lantern.dispose(),
                update: (dt, el, lb) => lantern.update(dt, el, true, Math.max(0.95, lb)),
                active: false,
                lane: 0,
                z: 40,
                extraSpeed: 0,
            });
        }

        // 5. Tall Blocker: Crystal Spire (SWITCH LANES)
        for (let i = 0; i < 6; i++) {
            const root = new THREE.Group();
            const spire = buildCrystalSpire({ variant: 'Cluster', seed: i * 19 + 5 });
            spire.group.scale.set(0.66, 0.82, 0.66);
            root.add(spire.group);

            const pad = new THREE.Mesh(blockPadGeo, blockPadMat);
            pad.position.set(0, 0.03, 0);
            root.add(pad);

            root.position.copy(PARK_POS);
            this.scene.add(root);
            this.obstacles.push({
                kind: 'crystal',
                root,
                dispose: () => spire.dispose(),
                active: false,
                lane: 0,
                z: 40,
                extraSpeed: 0,
            });
        }
    }

    private buildPickupPool(): void {
        const sunCoreGeo = new THREE.OctahedronGeometry(0.24, 1);
        const sunCoreMat = new THREE.MeshBasicMaterial({ color: 0xffd84a });
        const sunAuraGeo = new THREE.SphereGeometry(0.4, 10, 8);
        const sunAuraMat = new THREE.MeshBasicMaterial({
            color: 0xffb82e,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        const starCoreGeo = new THREE.OctahedronGeometry(0.32, 0);
        const starCoreMat = new THREE.MeshBasicMaterial({ color: 0x79c6ff });
        const starAuraGeo = new THREE.SphereGeometry(0.5, 10, 8);
        const starAuraMat = new THREE.MeshBasicMaterial({
            color: 0x547eff,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.ownedGeos.push(sunCoreGeo, sunAuraGeo, starCoreGeo, starAuraGeo);
        this.ownedMats.push(sunCoreMat, sunAuraMat, starCoreMat, starAuraMat);

        for (let i = 0; i < 36; i++) {
            const root = new THREE.Group();
            root.add(new THREE.Mesh(sunCoreGeo, sunCoreMat));
            root.add(new THREE.Mesh(sunAuraGeo, sunAuraMat));
            root.position.copy(PARK_POS);
            this.scene.add(root);
            this.pickups.push({
                kind: 'sunmote',
                root,
                active: false,
                lane: 0,
                y: 0.65,
                z: 40,
                phase: i * 0.65,
            });
        }

        for (let i = 0; i < 6; i++) {
            const root = new THREE.Group();
            root.add(new THREE.Mesh(starCoreGeo, starCoreMat));
            root.add(new THREE.Mesh(starAuraGeo, starAuraMat));
            root.position.copy(PARK_POS);
            this.scene.add(root);
            this.pickups.push({
                kind: 'starlight',
                root,
                active: false,
                lane: 0,
                y: 0.85,
                z: 40,
                phase: i * 1.1,
            });
        }
    }

    private acquireObstacle(kind: ObstacleKind): PooledObstacle | null {
        for (const o of this.obstacles) {
            if (!o.active && o.kind === kind) return o;
        }
        return null;
    }

    private acquirePickup(kind: 'sunmote' | 'starlight'): PooledPickup | null {
        for (const p of this.pickups) {
            if (!p.active && p.kind === kind) return p;
        }
        return null;
    }

    private isPickupPositionClear(lane: number, y: number, z: number): boolean {
        for (const obs of this.obstacles) {
            if (!obs.active || obs.lane !== lane) continue;
            const dz = Math.abs(obs.z - z);
            if (obs.kind === 'boat') {
                // Moving paper boats overtake static pickups in their lane — keep boat lanes coin-free
                if (obs.z <= z + 5.0 && obs.z >= z - 24.0) return false;
            } else if (obs.kind === 'lantern' || obs.kind === 'crystal') {
                if (dz < 3.6) return false;
            } else if (obs.kind === 'boulder') {
                // Only allow high jump-arc pickups above boulders, never ground-level inside them
                if (dz < 2.2 && y < 1.25) return false;
            } else if (obs.kind === 'arch') {
                // Only allow low slide-under pickups beneath arches
                if (dz < 2.4 && y > 0.72) return false;
            }
        }
        return true;
    }

    private getObstacleTotalSpeed(kind: ObstacleKind): number {
        if (kind === 'boat') {
            return this.speed + 2.2 + Math.min(1.6, (this.distance / 1000) * 0.25);
        }
        return this.speed;
    }

    private isLaneSafeForObstacle(kind: ObstacleKind, lane: number, z: number): boolean {
        const newSpeed = this.getObstacleTotalSpeed(kind);
        const newArrivalSec = Math.abs(z) / Math.max(1, newSpeed);

        for (const obs of this.obstacles) {
            if (!obs.active || obs.lane !== lane || obs.z > 2) continue;
            const obsSpeed = this.getObstacleTotalSpeed(obs.kind);
            const obsArrivalSec = Math.abs(obs.z) / Math.max(1, obsSpeed);
            const dtArrival = Math.abs(newArrivalSec - obsArrivalSec);

            // Prevent moving boats from overtaking or ambushing behind any static obstacle (especially arches!)
            if (kind === 'boat') {
                if (obs.z > z && newArrivalSec <= obsArrivalSec + 1.05) return false;
                if (dtArrival < 1.05) return false;
            } else if (obs.kind === 'boat') {
                if (dtArrival < 1.0) return false;
            } else if (obs.kind === 'arch' || kind === 'arch') {
                // Always leave clean sightline & recovery room before/after a slide arch in the same lane
                if (dtArrival < 0.85) return false;
            } else if (dtArrival < 0.6) {
                return false;
            }
        }
        return true;
    }

    /**
     * Places a moving boat if the lane ahead is clear enough not to overtake;
     * otherwise falls back to a stationary boulder jump hurdle so jump obstacles never disappear.
     */
    private placeJumpObstacle(lane: number, z: number, preferBoat: boolean): boolean {
        if (preferBoat) {
            if (this.placeObstacle('boat', lane, z - 2)) return true;
        }
        return this.placeObstacle('boulder', lane, z);
    }

    private placeObstacle(kind: ObstacleKind, lane: number, z: number): boolean {
        if (!this.isLaneSafeForObstacle(kind, lane, z)) return false;
        const obs = this.acquireObstacle(kind);
        if (!obs) return false;
        obs.active = true;
        obs.lane = lane;
        obs.z = z;
        obs.root.position.set(LANE_X[lane + 1], 0, z);

        // Clear any existing pickups in this lane that would collide with or be overtaken by this obstacle
        for (const p of this.pickups) {
            if (!p.active || p.lane !== lane) continue;
            const dz = Math.abs(p.z - z);
            const blocked =
                (kind === 'boat' && p.z >= z - 4.0 && p.z <= z + 26.0) ||
                ((kind === 'lantern' || kind === 'crystal') && dz < 3.6) ||
                (kind === 'boulder' && dz < 2.2 && p.y < 1.25) ||
                (kind === 'arch' && dz < 2.4 && p.y > 0.72);
            if (blocked) {
                p.active = false;
                p.root.position.copy(PARK_POS);
            }
        }
        return true;
    }

    private spawnPickupLine(
        lane: number,
        startZ: number,
        count: number,
        spacing: number,
        y: number,
        kind: 'sunmote' | 'starlight' = 'sunmote',
        arcPeak = 0,
    ): void {
        for (let i = 0; i < count; i++) {
            const frac = count > 1 ? i / (count - 1) : 0.5;
            const arcY = arcPeak > 0 ? Math.sin(frac * Math.PI) * arcPeak : 0;
            const py = y + arcY;
            const pz = startZ - i * spacing;
            if (!this.isPickupPositionClear(lane, py, pz)) continue;

            const p = this.acquirePickup(kind);
            if (!p) break;
            p.active = true;
            p.lane = lane;
            p.y = py;
            p.z = pz;
            p.root.position.set(LANE_X[lane + 1], p.y, p.z);
        }
    }

    private spawnWave(z: number): void {
        const lanes = [-1, 0, 1];
        for (let i = lanes.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = lanes[i];
            lanes[i] = lanes[j];
            lanes[j] = tmp;
        }

        const locId = this.getCurrentLocation().id;
        const roll = Math.random();

        // Every location mixes Jump (boulder/boat), Slide (arch), & Dodge (lantern/crystal) obstacles,
        // while keeping each location's signature obstacle prominent.
        if (locId === 'terrace') {
            if (roll < 0.38) {
                // Signature: Mossy Boulder jump-arc + Stone Lantern
                this.placeObstacle('boulder', lanes[0], z);
                this.spawnPickupLine(lanes[0], z + 3.2, 5, 1.6, 0.82, 'sunmote', 1.38);
                this.placeObstacle('lantern', lanes[1], z);
            } else if (roll < 0.72) {
                // Signature: Drifting Paper Boat (or fallback boulder) + side boulder + safe coin lane
                this.placeJumpObstacle(lanes[0], z, true);
                this.placeObstacle('boulder', lanes[1], z);
                this.spawnPickupLine(lanes[2], z + 2.2, 4, 1.9, 0.68, 'sunmote');
            } else {
                // Bamboo arch + boulder + lantern
                this.placeObstacle('arch', lanes[0], z);
                this.spawnPickupLine(lanes[0], z + 1.6, 3, 1.6, 0.5, 'sunmote');
                this.placeObstacle('boulder', lanes[1], z);
                this.placeObstacle('lantern', lanes[2], z);
            }
        } else if (locId === 'valley') {
            if (roll < 0.42) {
                // Signature: Sunken Valley Bamboo Slide Arch + Boulder jump + Lantern
                this.placeObstacle('arch', lanes[0], z);
                this.spawnPickupLine(lanes[0], z, 1, 1, 0.5, Math.random() < 0.45 ? 'starlight' : 'sunmote');
                this.placeObstacle('lantern', lanes[1], z);
                this.placeObstacle('boulder', lanes[2], z);
                this.spawnPickupLine(lanes[2], z + 3.0, 5, 1.55, 0.82, 'sunmote', 1.35);
            } else if (roll < 0.74) {
                // Signature: Paper Boat + Boulder + clean safe coin lane
                this.placeJumpObstacle(lanes[0], z, true);
                this.placeObstacle('boulder', lanes[1], z);
                this.spawnPickupLine(lanes[2], z + 2.2, 4, 1.9, 0.68, 'sunmote');
            } else {
                this.placeObstacle('arch', lanes[0], z);
                this.placeObstacle('arch', lanes[1], z);
                this.placeObstacle('boulder', lanes[2], z);
                this.spawnPickupLine(lanes[0], z + 1.6, 3, 1.6, 0.5, 'sunmote');
            }
        } else if (locId === 'glass') {
            if (roll < 0.36) {
                // Signature: Crystal Spires + Boulder jump option
                this.placeObstacle('crystal', lanes[0], z);
                this.placeObstacle('boulder', lanes[1], z);
                this.spawnPickupLine(lanes[1], z + 3.0, 5, 1.55, 0.82, 'sunmote', 1.35);
                this.spawnPickupLine(lanes[2], z + 2.2, 4, 1.85, 0.68, 'sunmote');
                if (Math.random() < 0.35) {
                    this.spawnPickupLine(lanes[2], z - 4.8, 1, 1, 0.85, 'starlight');
                }
            } else if (roll < 0.7) {
                // Crystal + Arch + Boulder skill choice
                this.placeObstacle('crystal', lanes[0], z);
                this.placeObstacle('arch', lanes[1], z);
                this.placeObstacle('boulder', lanes[2], z);
                this.spawnPickupLine(lanes[1], z, 1, 1, 0.5, 'starlight');
            } else {
                this.placeObstacle('crystal', lanes[0], z);
                this.placeJumpObstacle(lanes[1], z, true);
                this.spawnPickupLine(lanes[2], z + 2.2, 4, 1.9, 0.68, 'sunmote');
            }
        } else {
            // Moonlit Reef: Lit Lanterns, Crystal Spires, Boulders & Paper Boats
            if (roll < 0.36) {
                this.placeObstacle('lantern', lanes[0], z);
                this.placeJumpObstacle(lanes[1], z, true);
                this.spawnPickupLine(lanes[2], z + 2.2, 4, 1.9, 0.68, 'sunmote');
            } else if (roll < 0.7) {
                this.placeObstacle('lantern', lanes[0], z);
                this.placeObstacle('boulder', lanes[1], z);
                this.spawnPickupLine(lanes[1], z + 3.0, 5, 1.55, 0.82, 'sunmote', 1.35);
                this.spawnPickupLine(lanes[2], z + 2.2, 4, 1.85, 0.68, 'sunmote');
                this.spawnPickupLine(lanes[2], z - 4.8, 1, 1, 0.85, 'starlight');
            } else {
                this.placeObstacle('crystal', lanes[0], z);
                this.placeObstacle('arch', lanes[1], z);
                this.placeJumpObstacle(lanes[2], z, Math.random() < 0.5);
                this.spawnPickupLine(lanes[1], z, 1, 1, 0.5, 'starlight');
            }
        }
    }

    private triggerCrash(): void {
        this.state = 'gameover';
        this.addTrauma(0.88);
        this.triggerHitStop(0.095, 0.06);
        this.spawnBurst(this.playerX, this.playerY + 0.9, 0, 14, 0xff7b63);
        this.audio.playWatchtowerBell();
        const result = this.computeStats();
        this.callbacks.onStats(result);
        this.callbacks.onStateChange('gameover');
        this.callbacks.onGameOver(result);
    }

    private readonly tick = (now: number): void => {
        if (!this.runningLoop || this.disposed) return;
        this.rafId = requestAnimationFrame(this.tick);

        const realDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
        this.lastFrameTime = now;

        // Real-time hit-stop decay (game-feel: shake & timers never freeze off-center)
        let simDt = realDt;
        if (this.hitStopRemaining > 0) {
            this.hitStopRemaining = Math.max(0, this.hitStopRemaining - realDt);
            simDt = realDt * this.hitStopScale;
            if (this.hitStopRemaining === 0) {
                this.hitStopScale = 1.0;
            }
        }

        // Real-time trauma decay
        if (this.trauma > 0) {
            this.trauma = Math.max(0, this.trauma - 1.35 * realDt);
            this.shakeClock += realDt * 32;
        }

        this.elapsed += simDt;
        this.update(simDt, realDt);
        this.renderer.render(this.scene, this.camera);
    };

    private update(dt: number, realDt: number): void {
        if (this.state === 'playing') {
            this.updatePlaying(dt);
        } else if (this.state === 'ready') {
            this.rig.updateIdlePose(dt, this.elapsed);
            this.rig.updateBlinkAndScarf(dt, this.elapsed, 0.55);
            this.camera.position.set(
                Math.sin(this.elapsed * 0.45) * 0.35,
                3.35 + Math.sin(this.elapsed * 0.7) * 0.08,
                5.9,
            );
            this.camera.rotation.z = 0;
            this.camera.lookAt(0, 1.25, -8);
        } else {
            this.rig.updateSitPose(dt, this.elapsed);
            this.rig.updateBlinkAndScarf(dt, this.elapsed, 0.35);
            const shake = this.trauma * this.trauma;
            const shakeX = shake * 0.42 * Math.sin(this.shakeClock * 1.7);
            const shakeY = shake * 0.32 * Math.sin(this.shakeClock * 2.3);
            this.camera.position.set(this.playerX * 0.42 + shakeX, 3.6 + shakeY, 6.4);
            this.camera.lookAt(this.playerX * 0.32, 1.15, -6);
            this.camera.rotation.z = shake * 0.045 * Math.sin(this.shakeClock * 1.1);
        }

        // Update pooled burst particles
        this.updateBurstParticles(realDt);

        // Animate active scenery
        for (const sc of this.sceneryProps) {
            sc.update?.(dt, this.elapsed, this.currentLanternBoost);
        }
    }

    private updateBurstParticles(dt: number): void {
        let dirty = false;
        for (let i = 0; i < BURST_POOL_SIZE; i++) {
            const p = this.burstParticles[i];
            if (p.age >= p.life) continue;
            dirty = true;
            p.age += dt;
            if (p.age >= p.life) {
                this.burstDummy.position.copy(PARK_POS);
                this.burstDummy.scale.setScalar(0);
                this.burstDummy.updateMatrix();
                this.burstMesh.setMatrixAt(i, this.burstDummy.matrix);
                continue;
            }
            p.vy -= 9.8 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
            const frac = 1 - p.age / p.life;
            this.burstDummy.position.set(p.x, p.y, p.z);
            this.burstDummy.rotation.set(p.age * 8, p.age * 6, 0);
            this.burstDummy.scale.setScalar(p.scale * frac);
            this.burstDummy.updateMatrix();
            this.burstMesh.setMatrixAt(i, this.burstDummy.matrix);
        }
        if (dirty) {
            this.burstMesh.instanceMatrix.needsUpdate = true;
        }
    }

    private updatePlaying(dt: number): void {
        // Uncapped continuous speed progression: brisk early, keeps climbing past multi-km!
        const km = this.distance / 1000;
        this.speed = BASE_SPEED + 7.2 * Math.sqrt(km) + km * 1.8;
        const stepDist = this.speed * dt;
        this.distance += stepDist;

        // Per-kilometer random Time of Day + Location shift
        const nextStage = Math.floor(this.distance / 1000);
        if (nextStage > this.currentKmStage) {
            this.currentKmStage = nextStage;
            this.pickRandomEnvironment(true);
            const time = this.getCurrentTime();
            const loc = this.getCurrentLocation();
            this.addTrauma(0.24);
            this.spawnBurst(this.playerX, this.playerY + 1.1, 0, 12, loc.trimHex);
            this.audio.playMilestoneCue();
            this.callbacks.onMilestone?.({
                km: nextStage,
                timeLabel: time.timeLabel,
                biomeLabel: loc.biomeLabel,
                featuredHint: loc.featuredHint,
            });
        }
        this.blendTowardEnvironment(this.getCurrentTime(), this.getCurrentLocation(), dt);

        // Horizontal lane spring
        const goalX = LANE_X[this.targetLane + 1];
        const prevX = this.playerX;
        this.playerX = THREE.MathUtils.lerp(this.playerX, goalX, Math.min(1, dt * 16));
        const lateralVel = (this.playerX - prevX) / Math.max(dt, 0.001);
        this.laneTilt = THREE.MathUtils.lerp(this.laneTilt, -lateralVel * 0.025, Math.min(1, dt * 14));

        // Jump buffer & vertical physics
        if (this.jumpBufferTimer > 0) {
            this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
        }
        if (this.playerY > 0 || this.playerVy > 0) {
            this.playerVy -= GRAVITY * dt;
            this.playerY += this.playerVy * dt;
            if (this.playerY <= 0) {
                this.playerY = 0;
                this.playerVy = 0;
                if (this.fastFallQueuedSlide) {
                    this.fastFallQueuedSlide = false;
                    this.slideTimer = SLIDE_DURATION;
                    this.addTrauma(0.18);
                    this.setSquash(1.22, 0.72, 1.18);
                    this.spawnBurst(this.playerX, 0.12, 0, 6, 0x62f5e6);
                    this.audio.playFootstep('wood');
                } else if (this.jumpBufferTimer > 0) {
                    this.executeJump();
                } else {
                    this.setSquash(1.16, 0.8, 1.14);
                    this.audio.playFootstep('wood');
                }
            }
        }

        // Slide timer
        if (this.slideTimer > 0) {
            this.slideTimer = Math.max(0, this.slideTimer - dt);
        }
        const isSliding = this.slideTimer > 0 && this.playerY <= 0.06;

        // Recover squash & stretch back to exact (1, 1, 1) rest
        const sqRate = Math.min(1, dt * 14);
        this.squashX = THREE.MathUtils.lerp(this.squashX, 1, sqRate);
        this.squashY = THREE.MathUtils.lerp(this.squashY, 1, sqRate);
        this.squashZ = THREE.MathUtils.lerp(this.squashZ, 1, sqRate);
        if (Math.abs(this.squashX - 1) < 0.003) this.squashX = 1;
        if (Math.abs(this.squashY - 1) < 0.003) this.squashY = 1;
        if (Math.abs(this.squashZ - 1) < 0.003) this.squashZ = 1;

        // Update WandererRig transform & animation
        this.rig.root.position.set(this.playerX, this.playerY, 0);
        this.rig.root.rotation.set(
            isSliding ? 0.32 : 0,
            Math.PI,
            THREE.MathUtils.clamp(this.laneTilt, -0.32, 0.32),
        );
        const slideSy = isSliding ? 0.56 : 1.0;
        const slideSxz = isSliding ? 1.08 : 1.0;
        this.rig.root.scale.set(
            THREE.MathUtils.lerp(this.rig.root.scale.x, slideSxz * this.squashX, Math.min(1, dt * 20)),
            THREE.MathUtils.lerp(this.rig.root.scale.y, slideSy * this.squashY, Math.min(1, dt * 20)),
            THREE.MathUtils.lerp(this.rig.root.scale.z, slideSxz * this.squashZ, Math.min(1, dt * 20)),
        );

        if (this.playerY > 0.08) {
            this.rig.updateJumpPose(dt, this.elapsed);
        } else {
            const speedNorm = THREE.MathUtils.clamp((this.speed - BASE_SPEED) / 18, 0, 1);
            const strideBoost = 0.45 + speedNorm * 0.48;
            this.runPhase += dt * (10.5 + speedNorm * 6.0);
            this.rig.updateWalkPose(dt, this.runPhase, strideBoost, 0);
            this.rig.updateBlinkAndScarf(dt, this.elapsed, 0.72 + speedNorm * 0.6);
            this.stepSoundTimer -= dt;
            if (this.stepSoundTimer <= 0 && !isSliding) {
                this.stepSoundTimer = Math.max(0.16, 3.1 / this.speed);
                this.audio.playFootstep('wood');
            }
        }

        // Scroll track segments
        for (const seg of this.trackSegments) {
            seg.position.z += stepDist;
            if (seg.position.z > 14) {
                seg.position.z -= TRACK_TOTAL_LEN;
            }
        }

        // Scroll side scenery
        for (const sc of this.sceneryProps) {
            sc.z += stepDist;
            if (sc.z > 12) {
                sc.z -= 14 * 6.8;
            }
            sc.root.position.set(sc.side * sc.offsetX, 0, sc.z);
        }

        // Spawn waves proportionally to current speed so reaction time stays crisp even at 30+ m/s
        if (this.distance >= this.nextWaveDist) {
            this.spawnWave(SPAWN_Z);
            const reactionSec = Math.max(0.68, 1.15 - Math.min(0.38, km * 0.07));
            const spacing = Math.max(13.5, this.speed * reactionSec);
            this.nextWaveDist = this.distance + spacing + Math.random() * 3.0;
        }

        // Update obstacles & check collisions
        for (const obs of this.obstacles) {
            if (!obs.active) continue;
            const obsSpeed = this.getObstacleTotalSpeed(obs.kind);
            obs.z += obsSpeed * dt;
            obs.root.position.z = obs.z;
            obs.update?.(dt, this.elapsed, this.currentLanternBoost);

            if (obs.z > DESPAWN_Z) {
                obs.active = false;
                obs.root.position.copy(PARK_POS);
                continue;
            }

            const zHalf = obs.kind === 'boat' ? 0.85 : obs.kind === 'boulder' ? 0.58 : 0.52;
            if (Math.abs(obs.z) < zHalf) {
                const laneX = LANE_X[obs.lane + 1];
                if (Math.abs(this.playerX - laneX) < 0.68) {
                    if (obs.kind === 'boulder' || obs.kind === 'boat') {
                        if (this.playerY < 0.72) {
                            this.triggerCrash();
                            return;
                        }
                    } else if (obs.kind === 'arch') {
                        if (!isSliding) {
                            this.triggerCrash();
                            return;
                        }
                    } else {
                        this.triggerCrash();
                        return;
                    }
                }
            }
        }

        // Update pickups & collect
        for (const p of this.pickups) {
            if (!p.active) continue;
            p.z += stepDist;
            const bob = Math.sin(this.elapsed * 4.5 + p.phase) * 0.08;
            p.root.position.set(LANE_X[p.lane + 1], p.y + bob, p.z);
            p.root.rotation.y = this.elapsed * 2.6 + p.phase;

            if (p.z > DESPAWN_Z) {
                p.active = false;
                p.root.position.copy(PARK_POS);
                continue;
            }

            const dx = this.playerX - LANE_X[p.lane + 1];
            const playerCenterY = this.playerY + (isSliding ? 0.45 : 0.82);
            const dy = playerCenterY - p.y;
            if (Math.abs(p.z) < 0.9 && dx * dx + dy * dy < 0.98) {
                p.active = false;
                p.root.position.copy(PARK_POS);
                if (p.kind === 'starlight') {
                    this.starlight += 1;
                    this.addTrauma(0.28);
                    this.triggerHitStop(0.03, 0.25);
                    this.spawnBurst(LANE_X[p.lane + 1], p.y, 0, 10, 0x79c6ff);
                    this.audio.playResourceChime('starlight');
                    this.callbacks.onPickup?.('starlight', 50);
                } else {
                    this.sunmotes += 1;
                    this.spawnBurst(LANE_X[p.lane + 1], p.y, 0, 5, 0xffd84a);
                    this.audio.playResourceChime('sunmotes');
                    this.callbacks.onPickup?.('sunmote', 10);
                }
                this.callbacks.onStats(this.computeStats());
            }
        }

        // Dynamic chase camera with portrait-mobile FOV compensation, speed FOV punch, & trauma shake offset
        const speedNorm = THREE.MathUtils.clamp((this.speed - BASE_SPEED) / 22, 0, 1);
        const portraitBoost = this.camera.aspect < 1.15
            ? THREE.MathUtils.clamp((1.15 - this.camera.aspect) * 24, 0, 14)
            : 0;
        const targetFov = 56 + portraitBoost + speedNorm * 9.0;
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
            this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 4));
            this.camera.updateProjectionMatrix();
        }
        const camZ = this.camera.aspect < 1.0 ? 7.1 : 6.25;
        const shake = this.trauma * this.trauma;
        const shakeX = shake * 0.36 * Math.sin(this.shakeClock * 1.7);
        const shakeY = shake * 0.28 * Math.sin(this.shakeClock * 2.3);
        this.camera.position.set(
            THREE.MathUtils.lerp(this.camera.position.x, this.playerX * 0.44, Math.min(1, dt * 8)) + shakeX,
            THREE.MathUtils.lerp(this.camera.position.y, 3.6 + this.playerY * 0.28, Math.min(1, dt * 8)) + shakeY,
            camZ,
        );
        this.camera.lookAt(this.playerX * 0.3, 1.35 + this.playerY * 0.22, -10);
        this.camera.rotation.z = shake * 0.038 * Math.sin(this.shakeClock * 1.1);

        // Throttle distance HUD broadcasts to ~15 Hz
        if (this.elapsed - this.lastHudBroadcast > 0.065) {
            this.lastHudBroadcast = this.elapsed;
            this.callbacks.onStats(this.computeStats());
        }
    }

    public dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.setActive(false);

        this.rig.dispose();
        for (const sc of this.sceneryProps) sc.dispose();
        for (const obs of this.obstacles) obs.dispose();
        for (const g of this.ownedGeos) g.dispose();
        for (const m of this.ownedMats) m.dispose();
        this.renderer.dispose();
    }
}
