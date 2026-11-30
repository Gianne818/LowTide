import * as THREE from 'three';
import { CLOAK_PALETTES, type CloakId } from '../assets/palettes/cosmetics';
import type { CircleCollider } from '../assets/prefabs/WeepingWillow';
import type { PierMath } from '../assets/prefabs/WoodenPier';
import { STEPPING_STONE_MAX_TIDE_Y } from '../environment/TideSystem';
import type { CurrentSample } from './wildlife/CurrentMinnows';
import type { JumpPadTrigger } from './wildlife/BellJellyfish';

export interface SitSpot {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly facing: number;
    readonly onPier?: boolean;
}

export interface TargetWaypoint {
    readonly x: number;
    readonly z: number;
    readonly enterPier?: boolean;
}

export interface WalkableCollider extends CircleCollider {
    readonly topY?: number;
}

export interface ZoneNavigationContext {
    readonly worldSize: number;
    readonly getTerrainHeight: (x: number, z: number) => number;
    readonly getSurfaceHeight: (x: number, z: number, onPier: boolean) => number;
    readonly getSteppingStoneHeight: (x: number, z: number) => number | null;
    readonly isOnSteppingStoneCauseway: (x: number, z: number) => boolean;
    readonly pier?: PierMath;
    readonly colliders: readonly WalkableCollider[];
    readonly sampleCurrent?: (x: number, z: number) => CurrentSample | null;
    readonly checkJumpPad?: (
        x: number,
        y: number,
        z: number,
        facing: number,
        tideY: number,
    ) => JumpPadTrigger | null;
}

export interface WandererCallbacks {
    readonly onFootstep: (inWater: boolean) => void;
    readonly onRipple: (x: number, z: number, strength: number) => void;
    readonly onPlop?: (pitchMult: number, volume: number) => void;
}

interface JumpArcState {
    startX: number;
    startY: number;
    startZ: number;
    targetX: number;
    targetY: number;
    targetZ: number;
    peakHeight: number;
    duration: number;
    elapsed: number;
}

interface SlipstreamMote {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    age: number;
    maxAge: number;
}

const TRAIL_MOTE_COUNT = 32;

function isInsidePierFootprint(pier: PierMath, x: number, z: number): boolean {
    const loc = pier.getLocal(x, z);
    return (
        loc.u >= -0.15 &&
        loc.u <= pier.config.length + 0.06 &&
        Math.abs(loc.v) <= pier.config.halfWidth + 0.04
    );
}

function buildWaterHaloTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const half = size / 2;

    ctx.clearRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(half, half, half * 0.2, half, half, half);
    grad.addColorStop(0.0, 'rgba(244, 236, 206, 0.0)');
    grad.addColorStop(0.46, 'rgba(232, 244, 236, 0.14)');
    grad.addColorStop(0.64, 'rgba(250, 241, 204, 0.85)');
    grad.addColorStop(0.74, 'rgba(222, 244, 238, 0.48)');
    grad.addColorStop(0.92, 'rgba(216, 238, 234, 0.08)');
    grad.addColorStop(1.0, 'rgba(216, 238, 234, 0.0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export class Wanderer {
    public readonly group = new THREE.Group();
    public readonly position = new THREE.Vector3();
    public facing = 0.45;
    public readonly speed = 3.15;
    public sitting = false;
    public sitSpot: SitSpot | null = null;
    public onPier = false;
    public waterWalkUnlocked = false;

    private readonly scene: THREE.Scene;
    private readonly bodyGroup = new THREE.Group();
    private readonly leftLeg: THREE.Mesh;
    private readonly rightLeg: THREE.Mesh;
    private readonly cloakPivot = new THREE.Group();
    private readonly cloakMat: THREE.MeshStandardMaterial;
    private readonly cloakLiningMat: THREE.MeshStandardMaterial;
    private readonly hatGroup = new THREE.Group();
    private readonly waypointRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    private readonly waterHaloMesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
    private readonly waterHaloTex: THREE.CanvasTexture;

    private readonly trailGeo: THREE.BufferGeometry;
    private readonly trailMat: THREE.PointsMaterial;
    private readonly trailPoints: THREE.Points;
    private readonly trailMotes: SlipstreamMote[] = [];
    private nextTrailIdx = 0;
    private trailEmitTimer = 0;

    private walkPhase = 0;
    private stepTimer = 0;
    private rippleTimer = 0;
    private targetQueue: TargetWaypoint[] = [];

    private currentBoost = 0;
    private currentResistance = 0;
    private jumpArc: JumpArcState | null = null;
    private wasElevated = false;

    private readonly desiredDir = new THREE.Vector3();
    private readonly baseHaloColor = new THREE.Color(0xffffff);
    private readonly boostHaloColor = new THREE.Color(0x88dcff);
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(scene: THREE.Scene, initialCloak: CloakId = 'terracotta', wearHat = true) {
        this.scene = scene;
        this.group.add(this.bodyGroup);

        const shadowGeo = new THREE.CircleGeometry(0.36, 18);
        const shadowMat = new THREE.MeshBasicMaterial({
            color: 0x1a2622,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
        });
        const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
        shadowDisc.rotation.x = -Math.PI / 2;
        shadowDisc.position.y = 0.03;
        this.group.add(shadowDisc);

        this.waterHaloTex = buildWaterHaloTexture();
        const haloGeo = new THREE.CircleGeometry(0.64, 32);
        const haloMat = new THREE.MeshBasicMaterial({
            map: this.waterHaloTex,
            color: 0xffffff,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.waterHaloMesh = new THREE.Mesh(haloGeo, haloMat);
        this.waterHaloMesh.rotation.x = -Math.PI / 2;
        this.waterHaloMesh.position.y = 0.035;
        this.waterHaloMesh.renderOrder = 3;
        this.group.add(this.waterHaloMesh);

        this.trailGeo = new THREE.BufferGeometry();
        const trailPos = new Float32Array(TRAIL_MOTE_COUNT * 3);
        for (let i = 0; i < TRAIL_MOTE_COUNT; i++) {
            trailPos[i * 3 + 1] = -999;
            this.trailMotes.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, age: 99, maxAge: 0.7 });
        }
        this.trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
        this.trailMat = new THREE.PointsMaterial({
            color: 0xbefaf0,
            size: 0.19,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
        });
        this.trailPoints = new THREE.Points(this.trailGeo, this.trailMat);
        this.trailPoints.frustumCulled = false;
        this.trailPoints.renderOrder = 4;

        const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.9 });
        const tunicMat = new THREE.MeshStandardMaterial({ color: 0x384659, roughness: 0.88 });
        const skinMat = new THREE.MeshStandardMaterial({ color: 0xedd3b8, roughness: 0.78 });
        const hairMat = new THREE.MeshStandardMaterial({ color: 0x2c2624, roughness: 0.85 });
        const strawMat = new THREE.MeshStandardMaterial({
            color: 0xdec89c,
            roughness: 0.86,
            side: THREE.DoubleSide,
        });
        const strawRimMat = new THREE.MeshStandardMaterial({ color: 0xc2aa7c, roughness: 0.9 });

        const pal = CLOAK_PALETTES[initialCloak];
        this.cloakMat = new THREE.MeshStandardMaterial({
            color: pal.main,
            roughness: 0.82,
            side: THREE.DoubleSide,
        });
        this.cloakLiningMat = new THREE.MeshStandardMaterial({
            color: pal.lining,
            roughness: 0.88,
            side: THREE.DoubleSide,
        });

        this.mats.push(
            shadowMat,
            haloMat,
            this.trailMat,
            bootMat,
            tunicMat,
            skinMat,
            hairMat,
            strawMat,
            strawRimMat,
            this.cloakMat,
            this.cloakLiningMat,
        );

        const legGeo = new THREE.CylinderGeometry(0.06, 0.055, 0.34, 8);
        this.leftLeg = new THREE.Mesh(legGeo, bootMat);
        this.leftLeg.position.set(-0.09, 0.17, 0);
        this.leftLeg.castShadow = true;
        this.bodyGroup.add(this.leftLeg);

        this.rightLeg = new THREE.Mesh(legGeo, bootMat);
        this.rightLeg.position.set(0.09, 0.17, 0);
        this.rightLeg.castShadow = true;
        this.bodyGroup.add(this.rightLeg);

        const tunicGeo = new THREE.CylinderGeometry(0.17, 0.25, 0.68, 12);
        const tunic = new THREE.Mesh(tunicGeo, tunicMat);
        tunic.position.y = 0.6;
        tunic.castShadow = true;
        tunic.receiveShadow = true;
        this.bodyGroup.add(tunic);

        this.cloakPivot.position.set(0, 0.96, 0);
        this.bodyGroup.add(this.cloakPivot);

        const cloakGeo = new THREE.CylinderGeometry(
            0.17,
            0.38,
            0.78,
            16,
            1,
            true,
            -Math.PI * 0.72,
            Math.PI * 1.44,
        );
        const cloakMesh = new THREE.Mesh(cloakGeo, this.cloakMat);
        cloakMesh.position.y = -0.39;
        cloakMesh.rotation.y = Math.PI;
        cloakMesh.castShadow = true;
        cloakMesh.receiveShadow = true;
        this.cloakPivot.add(cloakMesh);

        const cloakLiningGeo = new THREE.CylinderGeometry(
            0.162,
            0.365,
            0.76,
            16,
            1,
            true,
            -Math.PI * 0.7,
            Math.PI * 1.4,
        );
        const cloakLiningMesh = new THREE.Mesh(cloakLiningGeo, this.cloakLiningMat);
        cloakLiningMesh.position.y = -0.39;
        cloakLiningMesh.rotation.y = Math.PI;
        this.cloakPivot.add(cloakLiningMesh);

        const collarGeo = new THREE.TorusGeometry(0.165, 0.045, 8, 16);
        const collar = new THREE.Mesh(collarGeo, this.cloakLiningMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.01;
        this.cloakPivot.add(collar);

        const headGeo = new THREE.SphereGeometry(0.145, 14, 12);
        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 1.07;
        head.castShadow = true;
        this.bodyGroup.add(head);

        const hairGeo = new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
        const hairCap = new THREE.Mesh(hairGeo, hairMat);
        hairCap.position.set(0, 1.09, -0.01);
        this.bodyGroup.add(hairCap);

        this.hatGroup.position.set(0, 1.16, 0);
        this.bodyGroup.add(this.hatGroup);

        const hatConeGeo = new THREE.ConeGeometry(0.54, 0.29, 20, 1, true);
        const hatCone = new THREE.Mesh(hatConeGeo, strawMat);
        hatCone.position.y = 0.13;
        hatCone.castShadow = true;
        hatCone.receiveShadow = true;
        this.hatGroup.add(hatCone);

        const hatCrownGeo = new THREE.SphereGeometry(0.14, 12, 8);
        const hatCrown = new THREE.Mesh(hatCrownGeo, strawRimMat);
        hatCrown.scale.set(1, 0.55, 1);
        hatCrown.position.y = 0.25;
        this.hatGroup.add(hatCrown);

        const hatBrimGeo = new THREE.TorusGeometry(0.535, 0.016, 6, 24);
        const hatBrimRing = new THREE.Mesh(hatBrimGeo, strawRimMat);
        hatBrimRing.rotation.x = Math.PI / 2;
        hatBrimRing.position.y = -0.01;
        this.hatGroup.add(hatBrimRing);

        this.hatGroup.visible = wearHat;

        const ringGeo = new THREE.RingGeometry(0.18, 0.26, 24);
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xf7f1df,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        this.waypointRing = new THREE.Mesh(ringGeo, ringMat);
        this.waypointRing.rotation.x = -Math.PI / 2;
        this.waypointRing.renderOrder = 3;

        this.geos.push(
            shadowGeo,
            haloGeo,
            this.trailGeo,
            legGeo,
            tunicGeo,
            cloakGeo,
            cloakLiningGeo,
            collarGeo,
            headGeo,
            hairGeo,
            hatConeGeo,
            hatCrownGeo,
            hatBrimGeo,
            ringGeo,
        );
        this.mats.push(ringMat);

        this.scene.add(this.group);
        this.scene.add(this.waypointRing);
        this.scene.add(this.trailPoints);
    }

    public setWaterWalk(unlocked: boolean): void {
        this.waterWalkUnlocked = unlocked;
    }

    public spawnAt(x: number, z: number, surfaceY: number, facing = 0.45, onPier = false): void {
        this.sitting = false;
        this.sitSpot = null;
        this.onPier = onPier;
        this.jumpArc = null;
        this.currentBoost = 0;
        this.currentResistance = 0;
        this.wasElevated = false;
        this.targetQueue = [];
        this.facing = facing;
        this.position.set(x, surfaceY, z);
        this.group.position.copy(this.position);
        this.group.rotation.y = this.facing;
        this.waypointRing.material.opacity = 0;
        this.resetTrailMotes();
    }

    public launchArc(trigger: JumpPadTrigger, tideY: number, nav: ZoneNavigationContext): void {
        this.sitting = false;
        this.sitSpot = null;
        this.onPier = false;
        this.targetQueue = [];

        const halfBound = nav.worldSize / 2 - 2.0;
        let targetX = Math.max(-halfBound, Math.min(halfBound, trigger.targetX));
        let targetZ = Math.max(-halfBound, Math.min(halfBound, trigger.targetZ));
        let targetY = this.computeTargetY(targetX, targetZ, false, tideY, nav);

        for (let i = 0; i < nav.colliders.length; i++) {
            const tc = nav.colliders[i]!;
            if (tc.topY !== undefined && targetY >= tc.topY - 0.35) continue;
            const dx = targetX - tc.x;
            const dz = targetZ - tc.z;
            const d = Math.hypot(dx, dz);
            if (d < tc.r) {
                const pushDirX = d > 0.001 ? dx / d : Math.sin(this.facing);
                const pushDirZ = d > 0.001 ? dz / d : Math.cos(this.facing);
                targetX = Math.max(-halfBound, Math.min(halfBound, tc.x + pushDirX * tc.r));
                targetZ = Math.max(-halfBound, Math.min(halfBound, tc.z + pushDirZ * tc.r));
                targetY = this.computeTargetY(targetX, targetZ, false, tideY, nav);
            }
        }

        this.jumpArc = {
            startX: this.position.x,
            startY: this.position.y,
            startZ: this.position.z,
            targetX,
            targetY,
            targetZ,
            peakHeight: trigger.peakHeight,
            duration: trigger.duration,
            elapsed: 0,
        };
        const dx = targetX - this.position.x;
        const dz = targetZ - this.position.z;
        if (Math.hypot(dx, dz) > 0.05) {
            this.facing = Math.atan2(dx, dz);
        }
    }

    public setCloak(cloakId: CloakId): void {
        const pal = CLOAK_PALETTES[cloakId];
        this.cloakMat.color.setHex(pal.main);
        this.cloakLiningMat.color.setHex(pal.lining);
    }

    public setWearHat(wearHat: boolean): void {
        this.hatGroup.visible = wearHat;
    }

    public clearPath(): void {
        this.targetQueue = [];
    }

    public standUp(): void {
        this.sitting = false;
        this.sitSpot = null;
    }

    public toggleSit(spot: SitSpot): void {
        if (this.sitting) {
            this.standUp();
            return;
        }
        this.sitting = true;
        this.sitSpot = spot;
        this.targetQueue = [];
        this.position.set(spot.x, spot.y, spot.z);
        this.facing = spot.facing;
        this.onPier = Boolean(spot.onPier);
    }

    private resetTrailMotes(): void {
        const pos = this.trailGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < TRAIL_MOTE_COUNT; i++) {
            this.trailMotes[i]!.age = 99;
            pos.setXYZ(i, 0, -999, 0);
        }
        pos.needsUpdate = true;
        this.trailMat.opacity = 0;
    }

    private emitTrailMote(flowX: number, flowZ: number): void {
        const m = this.trailMotes[this.nextTrailIdx]!;
        this.nextTrailIdx = (this.nextTrailIdx + 1) % TRAIL_MOTE_COUNT;
        const spread = 0.28;
        m.x = this.position.x + (Math.random() - 0.5) * spread;
        m.y = this.position.y + 0.08 + Math.random() * 0.22;
        m.z = this.position.z + (Math.random() - 0.5) * spread;
        m.vx = -flowX * 0.45 + (Math.random() - 0.5) * 0.25;
        m.vy = 0.35 + Math.random() * 0.35;
        m.vz = -flowZ * 0.45 + (Math.random() - 0.5) * 0.25;
        m.age = 0;
        m.maxAge = 0.55 + Math.random() * 0.35;
    }

    private updateTrailMotes(dt: number, active: boolean, flowX: number, flowZ: number): void {
        if (active) {
            this.trailEmitTimer -= dt;
            if (this.trailEmitTimer <= 0) {
                this.trailEmitTimer = 0.045;
                this.emitTrailMote(flowX, flowZ);
            }
        }

        let anyAlive = false;
        const pos = this.trailGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < TRAIL_MOTE_COUNT; i++) {
            const m = this.trailMotes[i]!;
            if (m.age < m.maxAge) {
                m.age += dt;
                m.x += m.vx * dt;
                m.y += m.vy * dt;
                m.z += m.vz * dt;
                pos.setXYZ(i, m.x, m.y, m.z);
                anyAlive = true;
            } else {
                pos.setXYZ(i, 0, -999, 0);
            }
        }
        pos.needsUpdate = true;
        this.trailMat.opacity = THREE.MathUtils.lerp(
            this.trailMat.opacity,
            anyAlive ? 0.82 : 0.0,
            Math.min(1, dt * 8),
        );
    }

    private computeTargetY(
        x: number,
        z: number,
        onPier: boolean,
        tideY: number,
        nav: ZoneNavigationContext,
    ): number {
        const surfaceY = nav.getSurfaceHeight(x, z, onPier);
        if (this.waterWalkUnlocked && !onPier) {
            return Math.max(surfaceY, tideY + 0.03);
        }
        return surfaceY;
    }

    public guideToPoint(
        pt: THREE.Vector3,
        tideY: number,
        nav: ZoneNavigationContext,
        callbacks: WandererCallbacks,
    ): boolean {
        if (this.jumpArc) return false;

        const halfBound = nav.worldSize / 2 - 2.0;
        const clampedX = Math.max(-halfBound, Math.min(halfBound, pt.x));
        const clampedZ = Math.max(-halfBound, Math.min(halfBound, pt.z));

        if (this.sitting) {
            this.standUp();
        }

        const pier = nav.pier;

        // With water-walking unlocked, walk directly to any point (pier or water) with zero detours
        if (this.waterWalkUnlocked) {
            const destOnPier = Boolean(pier && isInsidePierFootprint(pier, clampedX, clampedZ));
            this.targetQueue = [{ x: clampedX, z: clampedZ }];
            const ringY = this.computeTargetY(clampedX, clampedZ, destOnPier, tideY, nav);
            this.waypointRing.position.set(clampedX, ringY + 0.06, clampedZ);
            this.waypointRing.material.opacity = 0.72;
            return true;
        }

        // Standard land/pier navigation (before water-walking is unlocked)
        const hitLoc = pier ? pier.getLocal(clampedX, clampedZ) : null;
        const clickedPier = Boolean(
            pier &&
            hitLoc &&
            hitLoc.u >= 0.0 &&
            hitLoc.u <= pier.config.length &&
            Math.abs(hitLoc.v) <= pier.config.halfWidth + 0.18,
        );

        const pierBeachGate = pier ? pier.localToWorld(-0.42, 0) : null;
        const queue: TargetWaypoint[] = [];

        if (clickedPier && pier && hitLoc && pierBeachGate) {
            const clampedU = Math.max(0.15, Math.min(pier.config.length - 0.62, hitLoc.u));
            const clampedV = Math.max(
                -pier.config.halfWidth + 0.22,
                Math.min(pier.config.halfWidth - 0.22, hitLoc.v),
            );
            const dest = pier.localToWorld(clampedU, clampedV);
            if (!this.onPier) {
                queue.push({ x: pierBeachGate.x, z: pierBeachGate.z, enterPier: true });
            }
            queue.push({ x: dest.x, z: dest.z });
        } else {
            const h = nav.getTerrainHeight(clampedX, clampedZ);
            const stonesPassable = tideY <= STEPPING_STONE_MAX_TIDE_Y;
            const onStones =
                stonesPassable &&
                (nav.isOnSteppingStoneCauseway(clampedX, clampedZ) ||
                    nav.getSteppingStoneHeight(clampedX, clampedZ) !== null);

            if (h < tideY - 0.3 && !onStones) {
                callbacks.onRipple(clampedX, clampedZ, 0.7);
                callbacks.onPlop?.(1.1, 0.08);
                return false;
            }

            if (this.onPier && pierBeachGate) {
                queue.push({ x: pierBeachGate.x, z: pierBeachGate.z });
            }
            queue.push({ x: clampedX, z: clampedZ });
        }

        this.targetQueue = queue;
        const last = queue[queue.length - 1]!;
        const ringY = this.computeTargetY(last.x, last.z, clickedPier, tideY, nav);
        this.waypointRing.position.set(last.x, ringY + 0.06, last.z);
        this.waypointRing.material.opacity = 0.72;
        return true;
    }

    public update(
        dt: number,
        elapsedTime: number,
        manualMoveDir: THREE.Vector3,
        tideY: number,
        nav: ZoneNavigationContext,
        callbacks: WandererCallbacks,
    ): void {
        // 1. Floaty parabolic jump arc (Bell Jellyfish bounce)
        if (this.jumpArc) {
            const arc = this.jumpArc;
            arc.elapsed += dt;
            const t = Math.min(1, arc.elapsed / arc.duration);
            const smoothT = t * t * (3 - 2 * t);

            this.position.x = THREE.MathUtils.lerp(arc.startX, arc.targetX, smoothT);
            this.position.z = THREE.MathUtils.lerp(arc.startZ, arc.targetZ, smoothT);
            this.position.y =
                THREE.MathUtils.lerp(arc.startY, arc.targetY, t) + Math.sin(t * Math.PI) * arc.peakHeight;

            this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, -0.45, dt * 10);
            this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0.25, dt * 10);
            this.cloakPivot.rotation.x = THREE.MathUtils.lerp(this.cloakPivot.rotation.x, 0.46, dt * 8);
            this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, 0.04, dt * 8);
            this.waterHaloMesh.material.opacity = THREE.MathUtils.lerp(
                this.waterHaloMesh.material.opacity,
                0,
                dt * 10,
            );

            this.updateTrailMotes(dt, true, 0, 0);
            this.group.position.copy(this.position);
            this.group.rotation.y = this.facing;

            if (t >= 1) {
                this.position.set(arc.targetX, arc.targetY, arc.targetZ);
                this.jumpArc = null;
                this.wasElevated = arc.targetY > tideY + 0.5;
                if (!this.wasElevated && nav.getTerrainHeight(arc.targetX, arc.targetZ) < tideY - 0.05) {
                    callbacks.onRipple(arc.targetX, arc.targetZ, 0.95);
                    callbacks.onPlop?.(0.95, 0.14);
                } else {
                    callbacks.onFootstep(false);
                }
            }
            return;
        }

        // 2. Sitting state
        if (this.sitting) {
            this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, -0.22, dt * 8);
            this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, -1.15, dt * 8);
            this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -1.15, dt * 8);
            this.cloakPivot.rotation.x = THREE.MathUtils.lerp(this.cloakPivot.rotation.x, 0.08, dt * 6);
            this.waterHaloMesh.material.opacity = THREE.MathUtils.lerp(
                this.waterHaloMesh.material.opacity,
                0,
                dt * 6,
            );
            this.updateTrailMotes(dt, false, 0, 0);
            this.group.position.lerp(this.position, dt * 8);
            this.group.rotation.y = this.facing;
            return;
        }

        // 3. Check Bell Jellyfish jump pads before moving
        if (nav.checkJumpPad) {
            const pad = nav.checkJumpPad(
                this.position.x,
                this.position.y,
                this.position.z,
                this.facing,
                tideY,
            );
            if (pad) {
                this.launchArc(pad, tideY, nav);
                return;
            }
        }

        // 4. Resolve desired movement direction first, then sample Current Minnows alignment
        this.desiredDir.copy(manualMoveDir);
        let isMoving = this.desiredDir.lengthSq() > 0.001;

        if (isMoving) {
            this.targetQueue = [];
        } else if (this.targetQueue.length > 0) {
            const target = this.targetQueue[0]!;
            const dx = target.x - this.position.x;
            const dz = target.z - this.position.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.24) {
                this.targetQueue.shift();
            } else {
                this.desiredDir.set(dx / dist, 0, dz / dist);
                isMoving = true;
            }
        }
        if (isMoving) {
            this.desiredDir.normalize();
        }

        const atWaterLevel = !this.onPier && this.position.y < tideY + 0.45;
        const current =
            atWaterLevel && nav.sampleCurrent
                ? nav.sampleCurrent(this.position.x, this.position.z)
                : null;

        let alignment = 0;
        if (current && isMoving) {
            alignment = this.desiredDir.x * current.tangentX + this.desiredDir.z * current.tangentZ;
        }
        const withCurrent = Math.max(0, alignment);
        const againstCurrent = Math.max(0, -alignment);

        const boostTarget = current
            ? isMoving
                ? current.strength * withCurrent
                : current.strength * 0.35
            : 0;
        const resistanceTarget = current ? current.strength * againstCurrent : 0;

        this.currentBoost = THREE.MathUtils.lerp(
            this.currentBoost,
            boostTarget,
            Math.min(1, dt * (current ? 6.0 : 2.5)),
        );
        this.currentResistance = THREE.MathUtils.lerp(
            this.currentResistance,
            resistanceTarget,
            Math.min(1, dt * (current ? 6.0 : 4.0)),
        );

        let driftX = 0;
        let driftZ = 0;
        if (current) {
            driftX = current.tangentX * 0.85 * current.strength;
            driftZ = current.tangentZ * 0.85 * current.strength;
        }

        if (this.waypointRing.material.opacity > 0) {
            this.waypointRing.material.opacity = Math.max(
                0,
                this.waypointRing.material.opacity - dt * 0.9,
            );
        }

        const speedMult = Math.max(0.45, 1.0 + this.currentBoost * 0.75 - this.currentResistance * 0.42);
        const effectiveSpeed = this.speed * speedMult;
        const hasMotion = isMoving || Math.hypot(driftX, driftZ) > 0.05;

        if (hasMotion) {
            let vx = driftX;
            let vz = driftZ;
            if (isMoving) {
                vx += this.desiredDir.x * effectiveSpeed;
                vz += this.desiredDir.z * effectiveSpeed;
            }

            let nextX = this.position.x + vx * dt;
            let nextZ = this.position.z + vz * dt;

            const pier = nav.pier;

            if (this.waterWalkUnlocked) {
                // Free movement across pier & water: step onto or off the pier seamlessly from any side/end
                this.onPier = Boolean(pier && isInsidePierFootprint(pier, nextX, nextZ));

                // Soft circular obstacle push-out (skips colliders when standing atop climbable boulders)
                for (let i = 0; i < nav.colliders.length; i++) {
                    const tc = nav.colliders[i]!;
                    if (tc.topY !== undefined && this.position.y >= tc.topY - 0.35) continue;
                    const dx = nextX - tc.x;
                    const dz = nextZ - tc.z;
                    const d = Math.hypot(dx, dz);
                    if (d < tc.r && d > 0.001) {
                        nextX = tc.x + (dx / d) * tc.r;
                        nextZ = tc.z + (dz / d) * tc.r;
                    }
                }

                const halfBound = nav.worldSize / 2 - 2.0;
                nextX = Math.max(-halfBound, Math.min(halfBound, nextX));
                nextZ = Math.max(-halfBound, Math.min(halfBound, nextZ));
            } else if (this.onPier && pier) {
                // Pre-water-walk: stay safely on pier deck; only exit back onto beach via u < -0.18
                const nextLoc = pier.getLocal(nextX, nextZ);
                const clampedV = Math.max(
                    -pier.config.halfWidth + 0.2,
                    Math.min(pier.config.halfWidth - 0.2, nextLoc.v),
                );
                const clampedU = Math.min(pier.config.length - 0.56, nextLoc.u);
                if (clampedU < -0.18) {
                    this.onPier = false;
                    const outShore = pier.localToWorld(clampedU, clampedV);
                    nextX = outShore.x;
                    nextZ = outShore.z;
                } else {
                    const clampedWorld = pier.localToWorld(clampedU, clampedV);
                    nextX = clampedWorld.x;
                    nextZ = clampedWorld.z;
                }
            } else {
                // Pre-water-walk land & shoreline movement
                if (pier) {
                    const curLoc = pier.getLocal(this.position.x, this.position.z);
                    const nextLoc = pier.getLocal(nextX, nextZ);
                    const nearBeachEntrance =
                        nextLoc.u >= 0.02 &&
                        nextLoc.u <= 0.65 &&
                        Math.abs(nextLoc.v) <= pier.config.halfWidth - 0.16 &&
                        curLoc.u <= 0.15 &&
                        Math.abs(curLoc.v) <= pier.config.halfWidth;

                    if (nearBeachEntrance) {
                        this.onPier = true;
                    } else {
                        const insidePierSide =
                            nextLoc.u > 0.25 &&
                            nextLoc.u < pier.config.length + 0.35 &&
                            Math.abs(nextLoc.v) < pier.config.halfWidth + 0.32;
                        if (insidePierSide) {
                            nextX = this.position.x;
                            nextZ = this.position.z;
                            this.targetQueue = [];
                        }
                    }
                }

                if (!this.onPier) {
                    const hNext = nav.getTerrainHeight(nextX, nextZ);
                    const stonesPassable = tideY <= STEPPING_STONE_MAX_TIDE_Y;
                    const stoneH = stonesPassable ? nav.getSteppingStoneHeight(nextX, nextZ) : null;
                    const onCauseway = stonesPassable && nav.isOnSteppingStoneCauseway(nextX, nextZ);
                    const waterDepth = tideY - Math.max(hNext, stoneH !== null ? stoneH : -99);
                    if (waterDepth > 0.28 && !onCauseway) {
                        nextX = this.position.x;
                        nextZ = this.position.z;
                        this.targetQueue = [];
                    }
                }

                for (let i = 0; i < nav.colliders.length; i++) {
                    const tc = nav.colliders[i]!;
                    if (tc.topY !== undefined && this.position.y >= tc.topY - 0.35) continue;
                    const dx = nextX - tc.x;
                    const dz = nextZ - tc.z;
                    const d = Math.hypot(dx, dz);
                    if (d < tc.r && d > 0.001) {
                        nextX = tc.x + (dx / d) * tc.r;
                        nextZ = tc.z + (dz / d) * tc.r;
                    }
                }

                const halfBound = nav.worldSize / 2 - 2.0;
                nextX = Math.max(-halfBound, Math.min(halfBound, nextX));
                nextZ = Math.max(-halfBound, Math.min(halfBound, nextZ));
            }

            const movedDist = Math.hypot(nextX - this.position.x, nextZ - this.position.z);
            this.position.x = nextX;
            this.position.z = nextZ;

            const targetY = this.computeTargetY(this.position.x, this.position.z, this.onPier, tideY, nav);
            const yRate = targetY < this.position.y - 0.15 ? 7.5 : 16.0;
            this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, dt * yRate));

            if (this.wasElevated && this.position.y <= tideY + 0.12) {
                this.wasElevated = false;
                callbacks.onRipple(this.position.x, this.position.z, 0.95);
                callbacks.onPlop?.(0.88, 0.14);
            }

            if (Math.hypot(vx, vz) > 0.05) {
                const targetFacing = Math.atan2(vx, vz);
                let diff = targetFacing - this.facing;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                this.facing += diff * Math.min(1, dt * 11);
            }

            if (movedDist > 0.002) {
                const cadence = 9.5 + this.currentBoost * 4.0 - this.currentResistance * 2.5;
                this.walkPhase += dt * cadence;
                this.leftLeg.rotation.x = Math.sin(this.walkPhase) * 0.55;
                this.rightLeg.rotation.x = -Math.sin(this.walkPhase) * 0.55;
                this.bodyGroup.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.055;
                this.cloakPivot.rotation.x =
                    0.14 + this.currentBoost * 0.28 + Math.sin(this.walkPhase * 2) * 0.04;

                const terrainH = nav.getTerrainHeight(this.position.x, this.position.z);
                const onDeepWater =
                    this.waterWalkUnlocked &&
                    !this.onPier &&
                    terrainH < tideY - 0.08 &&
                    this.position.y < tideY + 0.35;
                const wading = !this.onPier && (this.position.y < tideY + 0.02 || onDeepWater);

                this.stepTimer -= dt;
                if (this.stepTimer <= 0) {
                    this.stepTimer = this.currentBoost > 0.2 ? 0.24 : 0.34;
                    callbacks.onFootstep(wading);
                }
                if (wading) {
                    this.rippleTimer -= dt;
                    if (this.rippleTimer <= 0) {
                        this.rippleTimer = this.currentBoost > 0.2 ? 0.14 : 0.28;
                        callbacks.onRipple(
                            this.position.x,
                            this.position.z,
                            this.currentBoost > 0.2 ? 0.92 : onDeepWater ? 0.62 : 0.72,
                        );
                    }
                }
            }
        } else {
            const targetY = this.computeTargetY(this.position.x, this.position.z, this.onPier, tideY, nav);
            const yRate = targetY < this.position.y - 0.15 ? 7.5 : 12.0;
            this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, dt * yRate));

            if (this.wasElevated && this.position.y <= tideY + 0.12) {
                this.wasElevated = false;
                callbacks.onRipple(this.position.x, this.position.z, 0.95);
                callbacks.onPlop?.(0.88, 0.14);
            }

            this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, dt * 10);
            this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, dt * 10);
            this.bodyGroup.position.y = THREE.MathUtils.lerp(
                this.bodyGroup.position.y,
                Math.sin(elapsedTime * 2.0) * 0.014,
                dt * 8,
            );
            this.cloakPivot.rotation.x = THREE.MathUtils.lerp(
                this.cloakPivot.rotation.x,
                0.04 + Math.sin(elapsedTime * 1.6) * 0.02,
                dt * 6,
            );
        }

        const terrainHere = nav.getTerrainHeight(this.position.x, this.position.z);
        const showWaterHalo =
            this.waterWalkUnlocked &&
            !this.onPier &&
            terrainHere < tideY - 0.08 &&
            this.position.y < tideY + 0.35;
        const targetHaloOpacity = showWaterHalo ? 0.68 + this.currentBoost * 0.28 : 0.0;

        this.waterHaloMesh.material.opacity = THREE.MathUtils.lerp(
            this.waterHaloMesh.material.opacity,
            targetHaloOpacity,
            Math.min(1, dt * 6.0),
        );
        this.waterHaloMesh.material.color
            .copy(this.baseHaloColor)
            .lerp(this.boostHaloColor, this.currentBoost);

        if (this.waterHaloMesh.material.opacity > 0.01) {
            const pulse =
                1.0 +
                this.currentBoost * 0.32 +
                Math.sin(elapsedTime * (2.6 + this.currentBoost * 3.0)) * 0.05;
            this.waterHaloMesh.scale.setScalar(pulse);
        }

        this.updateTrailMotes(
            dt,
            this.currentBoost > 0.18,
            current ? current.tangentX : Math.sin(this.facing),
            current ? current.tangentZ : Math.cos(this.facing),
        );

        this.group.position.copy(this.position);
        this.group.rotation.y = this.facing;
    }

    public dispose(): void {
        this.scene.remove(this.group, this.waypointRing, this.trailPoints);
        this.waterHaloTex.dispose();
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}