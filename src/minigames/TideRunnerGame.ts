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

export interface TideRunnerStats {
    readonly score: number;
    readonly distance: number;
    readonly sunmotes: number;
    readonly starlight: number;
    readonly speedMultiplier: number;
}

export interface TideRunnerCallbacks {
    readonly onStats: (stats: TideRunnerStats) => void;
    readonly onStateChange: (state: TideRunnerState) => void;
    readonly onGameOver: (result: TideRunnerStats) => void;
}

type ObstacleKind = 'boulder' | 'boat' | 'arch' | 'lantern' | 'crystal';

interface PooledObstacle {
    readonly kind: ObstacleKind;
    readonly root: THREE.Group;
    readonly dispose: () => void;
    readonly update?: (dt: number, elapsed: number) => void;
    active: boolean;
    lane: number; // -1, 0, 1
    z: number;
    extraSpeed: number; // e.g. drifting paper boat moves toward player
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
    readonly update?: (dt: number, elapsed: number) => void;
    side: -1 | 1;
    offsetX: number;
    z: number;
}

const LANE_X = [-1.75, 0, 1.75] as const;
const TRACK_SEGMENT_LEN = 12;
const TRACK_SEGMENT_COUNT = 8;
const TRACK_TOTAL_LEN = TRACK_SEGMENT_LEN * TRACK_SEGMENT_COUNT;
const SPAWN_Z = -76;
const DESPAWN_Z = 12;
const PARK_POS = new THREE.Vector3(0, -60, 40);

const BASE_SPEED = 11.5;
const MAX_SPEED = 24.5;
const JUMP_VELOCITY = 11.6;
const GRAVITY = 33.0;
const FAST_FALL_VELOCITY = -22.0;
const SLIDE_DURATION = 0.56;
const JUMP_BUFFER_SEC = 0.14;

export class TideRunnerGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly audio: AudioEngine;
    private readonly callbacks: TideRunnerCallbacks;

    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene: THREE.Scene;
    private readonly camera: THREE.PerspectiveCamera;
    private readonly rig: WandererRig;

    private readonly trackSegments: THREE.Group[] = [];
    private readonly sceneryProps: SceneryProp[] = [];
    private readonly obstacles: PooledObstacle[] = [];
    private readonly pickups: PooledPickup[] = [];
    private readonly waterMesh: THREE.Mesh;

    private readonly ownedGeos: THREE.BufferGeometry[] = [];
    private readonly ownedMats: THREE.Material[] = [];

    private state: TideRunnerState = 'ready';
    private runningLoop = false;
    private rafId = 0;
    private lastFrameTime = 0;
    private elapsed = 0;

    // Player movement state
    private targetLane = 0; // -1, 0, 1
    private playerX = 0;
    private playerY = 0;
    private playerVy = 0;
    private runPhase = 0;
    private slideTimer = 0;
    private jumpBufferTimer = 0;
    private fastFallQueuedSlide = false;
    private laneTilt = 0;
    private crashShake = 0;
    private stepSoundTimer = 0;

    // Run scoring & wave spawning
    private speed = BASE_SPEED;
    private distance = 0;
    private sunmotes = 0;
    private starlight = 0;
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

        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.08;
        this.renderer.shadowMap.enabled = false;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x132732);
        this.scene.fog = new THREE.FogExp2(0x132732, 0.0175);

        this.camera = new THREE.PerspectiveCamera(56, 16 / 10, 0.2, 120);
        this.camera.position.set(0, 3.65, 6.2);
        this.camera.lookAt(0, 1.3, -10);

        // Warm coastal twilight lighting (zero dynamic PointLights for mobile GPU stability)
        const hemi = new THREE.HemisphereLight(0xa8e4e0, 0x263442, 1.15);
        this.scene.add(hemi);

        const sun = new THREE.DirectionalLight(0xffe1b5, 1.45);
        sun.position.set(10, 18, 8);
        this.scene.add(sun);

        const rim = new THREE.DirectionalLight(0x6bd4ff, 0.45);
        rim.position.set(-10, 8, -14);
        this.scene.add(rim);

        // Shimmering coastal water beneath the boardwalk
        const waterGeo = new THREE.PlaneGeometry(140, 150);
        const waterMat = new THREE.MeshStandardMaterial({
            color: 0x1a5b6b,
            roughness: 0.28,
            metalness: 0.18,
            emissive: 0x0b2a36,
            emissiveIntensity: 0.35,
        });
        this.ownedGeos.push(waterGeo);
        this.ownedMats.push(waterMat);
        this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
        this.waterMesh.rotation.x = -Math.PI / 2;
        this.waterMesh.position.set(0, -0.58, -42);
        this.scene.add(this.waterMesh);

        // Build scrolling 3-lane wooden pier causeway
        this.buildTrackSegments();

        // Build side scenery using existing LowTide prefabs
        this.buildSceneryPool();

        // Build obstacle & collectible pools using existing LowTide prefabs
        this.buildObstaclePool();
        this.buildPickupPool();

        // Build the player's actual WandererRig
        this.rig = new WandererRig(initialCloak, false, initialHair);
        this.rig.root.rotation.y = Math.PI; // face down -Z track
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
            this.audio.playWaterPlop(1.18, 0.1);
        }
    }

    public moveRight(): void {
        if (this.state !== 'playing') return;
        if (this.targetLane < 1) {
            this.targetLane += 1;
            this.laneTilt = -0.28;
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
            // Subway Surfers fast-fall slam into immediate roll/slide
            this.playerVy = Math.min(this.playerVy, FAST_FALL_VELOCITY);
            this.fastFallQueuedSlide = true;
            this.audio.playWaterPlop(0.75, 0.12);
        } else {
            this.slideTimer = SLIDE_DURATION;
            this.audio.playWaterPlop(0.82, 0.1);
        }
    }

    private executeJump(): void {
        this.playerVy = JUMP_VELOCITY;
        this.playerY = 0.05;
        this.slideTimer = 0;
        this.jumpBufferTimer = 0;
        this.fastFallQueuedSlide = false;
        this.audio.playBambooSpring();
    }

    private computeStats(): TideRunnerStats {
        const distScore = Math.floor(this.distance * 2.2);
        const score = distScore + this.sunmotes * 10 + this.starlight * 50;
        return {
            score,
            distance: Math.floor(this.distance),
            sunmotes: this.sunmotes,
            starlight: this.starlight,
            speedMultiplier: Math.round((this.speed / BASE_SPEED) * 10) / 10,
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
        this.crashShake = 0;
        this.speed = BASE_SPEED;
        this.distance = 0;
        this.sunmotes = 0;
        this.starlight = 0;
        this.nextWaveDist = 14;
        this.stepSoundTimer = 0;

        for (const obs of this.obstacles) {
            obs.active = false;
            obs.root.position.copy(PARK_POS);
        }
        for (const p of this.pickups) {
            p.active = false;
            p.root.position.copy(PARK_POS);
        }

        this.rig.root.position.set(0, 0, 0);
        this.rig.root.rotation.set(0, Math.PI, 0);
        this.rig.root.scale.set(1, 1, 1);
        // Restore neutral standing pose cleanly after a Game Over sit pose
        this.rig.updateIdlePose(1, this.elapsed);

        if (nextState === 'playing') {
            // Seed a gentle opening line of sunmotes so the track feels alive immediately
            this.spawnPickupLine(0, -18, 4, 2.2, 0.65, 'sunmote');
            this.spawnWave(-36);
            this.spawnWave(-54);
            this.spawnWave(-72);
        }

        this.callbacks.onStateChange(nextState);
        this.callbacks.onStats(this.computeStats());
    }

    private buildTrackSegments(): void {
        const plankMat = new THREE.MeshStandardMaterial({
            color: 0x7e664f,
            roughness: 0.88,
            metalness: 0.02,
        });
        const railMat = new THREE.MeshStandardMaterial({
            color: 0xb19675,
            roughness: 0.78,
        });
        const postMat = new THREE.MeshStandardMaterial({
            color: 0x5c4838,
            roughness: 0.9,
        });
        const trimMat = new THREE.MeshBasicMaterial({
            color: 0x7cf7e4,
            transparent: true,
            opacity: 0.22,
        });
        this.ownedMats.push(plankMat, railMat, postMat, trimMat);

        const deckGeo = new THREE.BoxGeometry(5.9, 0.24, TRACK_SEGMENT_LEN - 0.14);
        const dividerGeo = new THREE.BoxGeometry(0.08, 0.04, TRACK_SEGMENT_LEN);
        const curbGeo = new THREE.BoxGeometry(0.22, 0.22, TRACK_SEGMENT_LEN);
        const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.05, 6);
        const glowStripGeo = new THREE.BoxGeometry(0.05, 0.03, TRACK_SEGMENT_LEN);
        this.ownedGeos.push(deckGeo, dividerGeo, curbGeo, postGeo, glowStripGeo);

        for (let i = 0; i < TRACK_SEGMENT_COUNT; i++) {
            const seg = new THREE.Group();
            seg.position.set(0, 0, 6 - i * TRACK_SEGMENT_LEN);

            const deck = new THREE.Mesh(deckGeo, plankMat);
            deck.position.y = -0.14;
            seg.add(deck);

            // Subtle lane divider seams between left/center and center/right
            for (const dx of [-0.88, 0.88]) {
                const div = new THREE.Mesh(dividerGeo, railMat);
                div.position.set(dx, -0.005, 0);
                seg.add(div);
            }

            // Outer pier curbs + subtle teal tide-glow edges + pilings
            for (const side of [-1, 1] as const) {
                const curb = new THREE.Mesh(curbGeo, postMat);
                curb.position.set(side * 2.95, 0.02, 0);
                seg.add(curb);

                const strip = new THREE.Mesh(glowStripGeo, trimMat);
                strip.position.set(side * 2.82, 0.14, 0);
                seg.add(strip);

                for (const pz of [-4, 2]) {
                    const post = new THREE.Mesh(postGeo, postMat);
                    post.position.set(side * 3.02, -0.1, pz);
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
        const isletGeo = new THREE.CylinderGeometry(1.75, 2.35, 0.65, 7);
        const isletMat = new THREE.MeshStandardMaterial({
            color: 0x3b5848,
            roughness: 0.92,
            flatShading: true,
        });
        this.ownedGeos.push(isletGeo);
        this.ownedMats.push(isletMat);

        for (let i = 0; i < 14; i++) {
            const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
            const z = 4 - i * 6.8;
            const offsetX = 5.4 + (i % 3) * 1.4;
            const wrapper = new THREE.Group();

            const islet = new THREE.Mesh(isletGeo, isletMat);
            islet.position.y = -0.58;
            wrapper.add(islet);

            let disposeFn = () => {};
            let updateFn: ((dt: number, elapsed: number) => void) | undefined;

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
                lantern.group.scale.setScalar(1.05);
                wrapper.add(lantern.group);
                disposeFn = () => lantern.dispose();
                updateFn = (dt, el) => lantern.update(dt, el, true, 1.0);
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
        // 1. Low Hurdle: Mossy Boulders (jump over)
        for (let i = 0; i < 8; i++) {
            const cluster = createMossyBoulders(
                [
                    { x: 0, z: 0, r: 0.54, sy: 0.76 },
                    { x: -0.44, z: 0.1, r: 0.36, sy: 0.68 },
                    { x: 0.44, z: -0.06, r: 0.34, sy: 0.72 },
                ],
                () => 0,
            );
            cluster.group.position.copy(PARK_POS);
            this.scene.add(cluster.group);
            this.obstacles.push({
                kind: 'boulder',
                root: cluster.group,
                dispose: () => cluster.dispose(),
                active: false,
                lane: 0,
                z: 40,
                extraSpeed: 0,
            });
        }

        // 2. Moving Low Hurdle: Drifting Paper Boat (jump over or dodge)
        const boatVariants: PaperBoatVariant[] = ['Parchment', 'Starlight', 'Blush'];
        for (let i = 0; i < 5; i++) {
            const boat = new PaperBoat({
                variant: boatVariants[i % boatVariants.length],
                special: i === 0,
            });
            boat.group.scale.setScalar(1.38);
            boat.group.position.copy(PARK_POS);
            this.scene.add(boat.group);
            this.obstacles.push({
                kind: 'boat',
                root: boat.group,
                dispose: () => boat.dispose(),
                update: (dt, el) => boat.update(dt, el),
                active: false,
                lane: 0,
                z: 40,
                extraSpeed: 4.5,
            });
        }

        // 3. Overhead Slide Barrier: BambooSpringArch + high bamboo beam (slide/duck under!)
        const beamGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.56, 8);
        beamGeo.rotateZ(Math.PI / 2);
        const beamMat = new THREE.MeshStandardMaterial({
            color: 0xd9a85b,
            roughness: 0.65,
            emissive: 0x6b4512,
            emissiveIntensity: 0.35,
        });
        const postGeo = new THREE.CylinderGeometry(0.065, 0.08, 2.2, 6);
        const postMat = new THREE.MeshStandardMaterial({
            color: 0x5c7c48,
            roughness: 0.78,
        });
        this.ownedGeos.push(beamGeo, postGeo);
        this.ownedMats.push(beamMat, postMat);

        for (let i = 0; i < 6; i++) {
            const root = new THREE.Group();
            const arch = new BambooSpringArch({ yaw: 0 });
            arch.group.scale.set(0.68, 0.72, 0.68);
            arch.group.position.set(0, 1.05, 0);
            root.add(arch.group);

            // Clear warm crossbar at head height (y = 1.12m) with open space underneath for sliding
            const beam = new THREE.Mesh(beamGeo, beamMat);
            beam.position.set(0, 1.16, 0);
            root.add(beam);

            for (const sx of [-0.74, 0.74]) {
                const p = new THREE.Mesh(postGeo, postMat);
                p.position.set(sx, 1.1, 0);
                root.add(p);
            }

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

        // 4. Tall Blocker: Lit Stone Lantern Pillar (switch lanes)
        for (let i = 0; i < 6; i++) {
            const lantern = new StoneLantern({
                id: `runner-obs-lantern-${i}`,
                name: 'Stone Lantern',
                x: 0,
                z: 0,
                groundY: 0,
                initialLit: true,
                useOwnLight: false,
            });
            lantern.group.scale.set(1.35, 1.55, 1.35);
            lantern.group.position.copy(PARK_POS);
            this.scene.add(lantern.group);
            this.obstacles.push({
                kind: 'lantern',
                root: lantern.group,
                dispose: () => lantern.dispose(),
                update: (dt, el) => lantern.update(dt, el, true, 1.0),
                active: false,
                lane: 0,
                z: 40,
                extraSpeed: 0,
            });
        }

        // 5. Tall Blocker: Crystal Spire (switch lanes)
        for (let i = 0; i < 6; i++) {
            const spire = buildCrystalSpire({ variant: 'Cluster', seed: i * 19 + 5 });
            spire.group.scale.set(0.62, 0.76, 0.62);
            spire.group.position.copy(PARK_POS);
            this.scene.add(spire.group);
            this.obstacles.push({
                kind: 'crystal',
                root: spire.group,
                dispose: () => spire.dispose(),
                active: false,
                lane: 0,
                z: 40,
                extraSpeed: 0,
            });
        }
    }

    private buildPickupPool(): void {
        // Tone-mapping-safe Sunmote & Starlight pickups (opaque saturated core + translucent additive aura)
        const sunCoreGeo = new THREE.OctahedronGeometry(0.24, 1);
        const sunCoreMat = new THREE.MeshBasicMaterial({ color: 0xffd84a });
        const sunAuraGeo = new THREE.SphereGeometry(0.4, 10, 8);
        const sunAuraMat = new THREE.MeshBasicMaterial({
            color: 0xffb82e,
            transparent: true,
            opacity: 0.32,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        const starCoreGeo = new THREE.OctahedronGeometry(0.3, 0);
        const starCoreMat = new THREE.MeshBasicMaterial({ color: 0x79c6ff });
        const starAuraGeo = new THREE.SphereGeometry(0.48, 10, 8);
        const starAuraMat = new THREE.MeshBasicMaterial({
            color: 0x547eff,
            transparent: true,
            opacity: 0.4,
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

    private placeObstacle(kind: ObstacleKind, lane: number, z: number): boolean {
        const obs = this.acquireObstacle(kind);
        if (!obs) return false;
        obs.active = true;
        obs.lane = lane;
        obs.z = z;
        obs.root.position.set(LANE_X[lane + 1], 0, z);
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
            const p = this.acquirePickup(kind);
            if (!p) break;
            const frac = count > 1 ? i / (count - 1) : 0.5;
            const arcY = arcPeak > 0 ? Math.sin(frac * Math.PI) * arcPeak : 0;
            p.active = true;
            p.lane = lane;
            p.y = y + arcY;
            p.z = startZ - i * spacing;
            p.root.position.set(LANE_X[lane + 1], p.y, p.z);
        }
    }

    private spawnWave(z: number): void {
        const lanes = [-1, 0, 1];
        // Shuffle lanes
        for (let i = lanes.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = lanes[i];
            lanes[i] = lanes[j];
            lanes[j] = tmp;
        }

        const roll = Math.random();
        if (roll < 0.24) {
            // Pattern A: Two tall blockers + one safe lane with a trail of Sunmotes
            const tallA: ObstacleKind = Math.random() < 0.5 ? 'lantern' : 'crystal';
            const tallB: ObstacleKind = Math.random() < 0.5 ? 'crystal' : 'lantern';
            this.placeObstacle(tallA, lanes[0], z);
            this.placeObstacle(tallB, lanes[1], z);
            this.spawnPickupLine(lanes[2], z + 2.5, 4, 2.0, 0.65, 'sunmote');
        } else if (roll < 0.48) {
            // Pattern B: Low boulder with a jump arc of Sunmotes + one tall blocker
            this.placeObstacle('boulder', lanes[0], z);
            this.spawnPickupLine(lanes[0], z + 3.2, 5, 1.6, 0.72, 'sunmote', 1.35);
            this.placeObstacle(Math.random() < 0.5 ? 'lantern' : 'crystal', lanes[1], z);
        } else if (roll < 0.72) {
            // Pattern C: Overhead bamboo arch (slide under for Starlight or Sunmotes!) + tall blocker
            this.placeObstacle('arch', lanes[0], z);
            if (Math.random() < 0.42) {
                this.spawnPickupLine(lanes[0], z, 1, 1, 0.52, 'starlight');
            } else {
                this.spawnPickupLine(lanes[0], z + 1.8, 3, 1.8, 0.5, 'sunmote');
            }
            this.placeObstacle('crystal', lanes[1], z);
        } else if (roll < 0.88) {
            // Pattern D: Drifting Paper Boat + side boulder
            this.placeObstacle('boat', lanes[0], z - 8);
            this.placeObstacle('boulder', lanes[1], z);
            this.spawnPickupLine(lanes[2], z + 2, 3, 2.0, 0.68, 'sunmote');
        } else {
            // Pattern E: Triple mixed challenge (1 tall + 1 boulder + 1 arch — two skill routes!)
            this.placeObstacle('lantern', lanes[0], z);
            this.placeObstacle('boulder', lanes[1], z);
            this.placeObstacle('arch', lanes[2], z);
            this.spawnPickupLine(lanes[2], z, 1, 1, 0.52, 'starlight');
        }
    }

    private triggerCrash(): void {
        this.state = 'gameover';
        this.crashShake = 0.42;
        this.audio.playWatchtowerBell();
        const result = this.computeStats();
        this.callbacks.onStats(result);
        this.callbacks.onStateChange('gameover');
        this.callbacks.onGameOver(result);
    }

    private readonly tick = (now: number): void => {
        if (!this.runningLoop || this.disposed) return;
        this.rafId = requestAnimationFrame(this.tick);

        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
        this.lastFrameTime = now;
        this.elapsed += dt;

        this.update(dt);
        this.renderer.render(this.scene, this.camera);
    };

    private update(dt: number): void {
        if (this.state === 'playing') {
            this.updatePlaying(dt);
        } else if (this.state === 'ready') {
            // Cozy idle jog on the pier waiting to start
            this.rig.updateIdlePose(dt, this.elapsed);
            this.rig.updateBlinkAndScarf(dt, this.elapsed, 0.55);
            this.camera.position.set(
                Math.sin(this.elapsed * 0.45) * 0.35,
                3.35 + Math.sin(this.elapsed * 0.7) * 0.08,
                5.9,
            );
            this.camera.lookAt(0, 1.25, -8);
        } else {
            // Game over gentle settle + camera shake decay
            this.rig.updateSitPose(dt, this.elapsed);
            this.rig.updateBlinkAndScarf(dt, this.elapsed, 0.35);
            if (this.crashShake > 0) {
                this.crashShake = Math.max(0, this.crashShake - dt * 1.4);
            }
            const shakeX = (Math.random() - 0.5) * this.crashShake * 0.55;
            const shakeY = (Math.random() - 0.5) * this.crashShake * 0.45;
            this.camera.position.set(this.playerX * 0.42 + shakeX, 3.6 + shakeY, 6.4);
            this.camera.lookAt(this.playerX * 0.32, 1.15, -6);
        }

        // Animate active scenery & props
        for (const sc of this.sceneryProps) {
            sc.update?.(dt, this.elapsed);
        }
    }

    private updatePlaying(dt: number): void {
        // Smooth speed ramp with distance
        this.speed = Math.min(MAX_SPEED, BASE_SPEED + this.distance * 0.016);
        const stepDist = this.speed * dt;
        this.distance += stepDist;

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
                } else if (this.jumpBufferTimer > 0) {
                    this.executeJump();
                } else {
                    this.audio.playFootstep('wood');
                }
            }
        }

        // Slide timer
        if (this.slideTimer > 0) {
            this.slideTimer = Math.max(0, this.slideTimer - dt);
        }
        const isSliding = this.slideTimer > 0 && this.playerY <= 0.06;

        // Update WandererRig position, scale, tilt & pose
        this.rig.root.position.set(this.playerX, this.playerY, 0);
        this.rig.root.rotation.set(
            isSliding ? 0.32 : 0,
            Math.PI,
            THREE.MathUtils.clamp(this.laneTilt, -0.32, 0.32),
        );
        const targetSy = isSliding ? 0.56 : 1.0;
        const targetSxz = isSliding ? 1.08 : 1.0;
        this.rig.root.scale.set(
            THREE.MathUtils.lerp(this.rig.root.scale.x, targetSxz, Math.min(1, dt * 18)),
            THREE.MathUtils.lerp(this.rig.root.scale.y, targetSy, Math.min(1, dt * 18)),
            THREE.MathUtils.lerp(this.rig.root.scale.z, targetSxz, Math.min(1, dt * 18)),
        );

        if (this.playerY > 0.08) {
            this.rig.updateJumpPose(dt, this.elapsed);
        } else {
            const speedFrac = THREE.MathUtils.clamp(
                (this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED),
                0,
                1,
            );
            const strideBoost = 0.42 + speedFrac * 0.48;
            this.runPhase += dt * (10.5 + speedFrac * 4.5);
            this.rig.updateWalkPose(dt, this.runPhase, strideBoost, 0);
            this.rig.updateBlinkAndScarf(dt, this.elapsed, 0.7 + speedFrac * 0.55);
            this.stepSoundTimer -= dt;
            if (this.stepSoundTimer <= 0 && !isSliding) {
                this.stepSoundTimer = Math.max(0.19, 3.1 / this.speed);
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

        // Spawn new waves as distance advances
        if (this.distance >= this.nextWaveDist) {
            this.spawnWave(SPAWN_Z);
            const spacing = THREE.MathUtils.lerp(13.5, 19.5, (this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED));
            this.nextWaveDist = this.distance + spacing + Math.random() * 3.5;
        }

        // Update obstacles & check collisions
        for (const obs of this.obstacles) {
            if (!obs.active) continue;
            obs.z += (this.speed + obs.extraSpeed) * dt;
            obs.root.position.z = obs.z;
            obs.update?.(dt, this.elapsed);

            if (obs.z > DESPAWN_Z) {
                obs.active = false;
                obs.root.position.copy(PARK_POS);
                continue;
            }

            // Collision check near player Z = 0
            const zHalf = obs.kind === 'boat' ? 0.85 : obs.kind === 'boulder' ? 0.58 : 0.52;
            if (Math.abs(obs.z) < zHalf) {
                const laneX = LANE_X[obs.lane + 1];
                if (Math.abs(this.playerX - laneX) < 0.68) {
                    if (obs.kind === 'boulder' || obs.kind === 'boat') {
                        // Cleared if jumping high enough
                        if (this.playerY < 0.72) {
                            this.triggerCrash();
                            return;
                        }
                    } else if (obs.kind === 'arch') {
                        // Cleared only if sliding under the beam
                        if (!isSliding) {
                            this.triggerCrash();
                            return;
                        }
                    } else {
                        // Tall blocker (lantern / crystal)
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
            if (Math.abs(p.z) < 0.88 && dx * dx + dy * dy < 0.95) {
                p.active = false;
                p.root.position.copy(PARK_POS);
                if (p.kind === 'starlight') {
                    this.starlight += 1;
                    this.audio.playResourceChime('starlight');
                } else {
                    this.sunmotes += 1;
                    this.audio.playResourceChime('sunmotes');
                }
            }
        }

        // Dynamic chase camera with portrait-mobile FOV compensation & subtle speed FOV punch
        const speedFrac = (this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED);
        const portraitBoost = this.camera.aspect < 1.15
            ? THREE.MathUtils.clamp((1.15 - this.camera.aspect) * 24, 0, 14)
            : 0;
        const targetFov = 56 + portraitBoost + speedFrac * 6.0;
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
            this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 4));
            this.camera.updateProjectionMatrix();
        }
        const camZ = this.camera.aspect < 1.0 ? 7.1 : 6.25;
        this.camera.position.set(
            THREE.MathUtils.lerp(this.camera.position.x, this.playerX * 0.44, Math.min(1, dt * 8)),
            THREE.MathUtils.lerp(this.camera.position.y, 3.6 + this.playerY * 0.28, Math.min(1, dt * 8)),
            camZ,
        );
        this.camera.lookAt(this.playerX * 0.3, 1.35 + this.playerY * 0.22, -10);

        // Throttle HUD DOM updates to ~15 Hz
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
