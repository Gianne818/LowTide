import * as THREE from 'three';
import { CLOAK_PALETTES, type CloakId } from '../assets/palettes/cosmetics';
import type { CircleCollider } from '../assets/prefabs/WeepingWillow';
import type { PierMath } from '../assets/prefabs/WoodenPier';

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

export interface ZoneNavigationContext {
    readonly getTerrainHeight: (x: number, z: number) => number;
    readonly getSurfaceHeight: (x: number, z: number, onPier: boolean) => number;
    readonly getSteppingStoneHeight: (x: number, z: number) => number | null;
    readonly isOnSteppingStoneCauseway: (x: number, z: number) => boolean;
    readonly pier?: PierMath;
    readonly colliders: readonly CircleCollider[];
}

export interface WandererCallbacks {
    readonly onFootstep: (inWater: boolean) => void;
    readonly onRipple: (x: number, z: number, strength: number) => void;
    readonly onPlop?: (pitchMult: number, volume: number) => void;
}

export class Wanderer {
    public readonly group = new THREE.Group();
    public readonly position = new THREE.Vector3();
    public facing = 0.45;
    public readonly speed = 3.15;
    public sitting = false;
    public sitSpot: SitSpot | null = null;
    public onPier = false;

    private readonly scene: THREE.Scene;
    private readonly bodyGroup = new THREE.Group();
    private readonly leftLeg: THREE.Mesh;
    private readonly rightLeg: THREE.Mesh;
    private readonly cloakPivot = new THREE.Group();
    private readonly cloakMat: THREE.MeshStandardMaterial;
    private readonly cloakLiningMat: THREE.MeshStandardMaterial;
    private readonly hatGroup = new THREE.Group();
    private readonly waypointRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

    private walkPhase = 0;
    private stepTimer = 0;
    private rippleTimer = 0;
    private targetQueue: TargetWaypoint[] = [];

    private readonly desiredDir = new THREE.Vector3();
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(scene: THREE.Scene, initialCloak: CloakId = 'terracotta', wearHat = true) {
        this.scene = scene;
        this.group.add(this.bodyGroup);

        // Soft contact shadow disc on ground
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
            bootMat,
            tunicMat,
            skinMat,
            hairMat,
            strawMat,
            strawRimMat,
            this.cloakMat,
            this.cloakLiningMat,
        );

        // Legs
        const legGeo = new THREE.CylinderGeometry(0.06, 0.055, 0.34, 8);
        this.leftLeg = new THREE.Mesh(legGeo, bootMat);
        this.leftLeg.position.set(-0.09, 0.17, 0);
        this.leftLeg.castShadow = true;
        this.bodyGroup.add(this.leftLeg);

        this.rightLeg = new THREE.Mesh(legGeo, bootMat);
        this.rightLeg.position.set(0.09, 0.17, 0);
        this.rightLeg.castShadow = true;
        this.bodyGroup.add(this.rightLeg);

        // Inner dark-slate tunic
        const tunicGeo = new THREE.CylinderGeometry(0.17, 0.25, 0.68, 12);
        const tunic = new THREE.Mesh(tunicGeo, tunicMat);
        tunic.position.y = 0.6;
        tunic.castShadow = true;
        tunic.receiveShadow = true;
        this.bodyGroup.add(tunic);

        // Flowing draped Wanderer cloak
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

        // Head & hair cap
        const headGeo = new THREE.SphereGeometry(0.145, 14, 12);
        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 1.07;
        head.castShadow = true;
        this.bodyGroup.add(head);

        const hairGeo = new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
        const hairCap = new THREE.Mesh(hairGeo, hairMat);
        hairCap.position.set(0, 1.09, -0.01);
        this.bodyGroup.add(hairCap);

        // Traditional Woven Conical Straw Hat (Kasa)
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

        // Glowing destination waypoint ring when clicking/tapping to move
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

        this.geos.push(
            shadowGeo,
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
    }

    public spawnAt(x: number, z: number, surfaceY: number, facing = 0.45): void {
        this.sitting = false;
        this.sitSpot = null;
        this.onPier = false;
        this.targetQueue = [];
        this.facing = facing;
        this.position.set(x, surfaceY, z);
        this.group.position.copy(this.position);
        this.group.rotation.y = this.facing;
        this.waypointRing.material.opacity = 0;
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

    public guideToPoint(
        pt: THREE.Vector3,
        tideY: number,
        nav: ZoneNavigationContext,
        callbacks: WandererCallbacks,
    ): boolean {
        const pier = nav.pier;
        const hitLoc = pier ? pier.getLocal(pt.x, pt.z) : null;
        const clickedPier = Boolean(
            pier &&
            hitLoc &&
            hitLoc.u >= 0.0 &&
            hitLoc.u <= pier.config.length &&
            Math.abs(hitLoc.v) <= pier.config.halfWidth + 0.18,
        );

        if (this.sitting) {
            this.standUp();
        }

        const pierGate = pier ? pier.localToWorld(-0.42, 0) : null;
        const queue: TargetWaypoint[] = [];

        if (clickedPier && pier && hitLoc && pierGate) {
            const clampedU = Math.max(0.15, Math.min(pier.config.length - 0.62, hitLoc.u));
            const clampedV = Math.max(
                -pier.config.halfWidth + 0.22,
                Math.min(pier.config.halfWidth - 0.22, hitLoc.v),
            );
            const dest = pier.localToWorld(clampedU, clampedV);
            if (!this.onPier) {
                queue.push({ x: pierGate.x, z: pierGate.z, enterPier: true });
            }
            queue.push({ x: dest.x, z: dest.z });
        } else {
            const h = nav.getTerrainHeight(pt.x, pt.z);
            const onStones =
                nav.isOnSteppingStoneCauseway(pt.x, pt.z) ||
                nav.getSteppingStoneHeight(pt.x, pt.z) !== null;
            if (h < tideY - 0.3 && !onStones) {
                callbacks.onRipple(pt.x, pt.z, 0.7);
                callbacks.onPlop?.(1.1, 0.08);
                return false;
            }
            if (this.onPier && pierGate) {
                queue.push({ x: pierGate.x, z: pierGate.z });
            }
            queue.push({ x: pt.x, z: pt.z });
        }

        this.targetQueue = queue;
        const last = queue[queue.length - 1]!;
        this.waypointRing.position.set(
            last.x,
            nav.getSurfaceHeight(last.x, last.z, clickedPier) + 0.06,
            last.z,
        );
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
        if (this.sitting) {
            this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, -0.22, dt * 8);
            this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, -1.15, dt * 8);
            this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -1.15, dt * 8);
            this.cloakPivot.rotation.x = THREE.MathUtils.lerp(this.cloakPivot.rotation.x, 0.08, dt * 6);
            this.group.position.lerp(this.position, dt * 8);
            this.group.rotation.y = this.facing;
            return;
        }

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

        if (this.waypointRing.material.opacity > 0) {
            this.waypointRing.material.opacity = Math.max(
                0,
                this.waypointRing.material.opacity - dt * 0.9,
            );
        }

        if (isMoving) {
            this.desiredDir.normalize();
            const stepDist = this.speed * dt;
            let nextX = this.position.x + this.desiredDir.x * stepDist;
            let nextZ = this.position.z + this.desiredDir.z * stepDist;

            const pier = nav.pier;

            if (this.onPier && pier) {
                const nextLoc = pier.getLocal(nextX, nextZ);
                const clampedV = Math.max(
                    -pier.config.halfWidth + 0.2,
                    Math.min(pier.config.halfWidth - 0.2, nextLoc.v),
                );
                const clampedU = Math.min(pier.config.length - 0.56, nextLoc.u);
                if (clampedU < -0.18) {
                    this.onPier = false;
                    const out = pier.localToWorld(clampedU, clampedV);
                    nextX = out.x;
                    nextZ = out.z;
                } else {
                    const clampedWorld = pier.localToWorld(clampedU, clampedV);
                    nextX = clampedWorld.x;
                    nextZ = clampedWorld.z;
                }
            } else {
                if (pier) {
                    const curLoc = pier.getLocal(this.position.x, this.position.z);
                    const nextLoc = pier.getLocal(nextX, nextZ);
                    const nearEntrance =
                        nextLoc.u >= 0.02 &&
                        nextLoc.u <= 0.65 &&
                        Math.abs(nextLoc.v) <= pier.config.halfWidth - 0.16;
                    const cameFromBeach = curLoc.u <= 0.15 && Math.abs(curLoc.v) <= pier.config.halfWidth;

                    if (nearEntrance && cameFromBeach) {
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

                // Keep Wanderer out of deep ocean while allowing smooth crossing along stepping stones
                if (!this.onPier) {
                    const hNext = nav.getTerrainHeight(nextX, nextZ);
                    const stoneH = nav.getSteppingStoneHeight(nextX, nextZ);
                    const onCauseway = nav.isOnSteppingStoneCauseway(nextX, nextZ);
                    const waterDepth = tideY - Math.max(hNext, stoneH !== null ? stoneH : -99);
                    if (waterDepth > 0.28 && !onCauseway) {
                        nextX = this.position.x;
                        nextZ = this.position.z;
                        this.targetQueue = [];
                    }
                }

                // Soft circular obstacle push-out (tree trunks, boulders, etc.)
                for (let i = 0; i < nav.colliders.length; i++) {
                    const tc = nav.colliders[i]!;
                    const dx = nextX - tc.x;
                    const dz = nextZ - tc.z;
                    const d = Math.hypot(dx, dz);
                    if (d < tc.r && d > 0.001) {
                        nextX = tc.x + (dx / d) * tc.r;
                        nextZ = tc.z + (dz / d) * tc.r;
                    }
                }
            }

            const movedDist = Math.hypot(nextX - this.position.x, nextZ - this.position.z);
            this.position.x = nextX;
            this.position.z = nextZ;

            const targetY = nav.getSurfaceHeight(this.position.x, this.position.z, this.onPier);
            this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, dt * 16));

            // Smooth character facing
            const targetFacing = Math.atan2(this.desiredDir.x, this.desiredDir.z);
            let diff = targetFacing - this.facing;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            this.facing += diff * Math.min(1, dt * 11);

            // Walking gait animation & wading ripples
            if (movedDist > 0.002) {
                this.walkPhase += dt * 9.5;
                this.leftLeg.rotation.x = Math.sin(this.walkPhase) * 0.55;
                this.rightLeg.rotation.x = -Math.sin(this.walkPhase) * 0.55;
                this.bodyGroup.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.055;
                this.cloakPivot.rotation.x = 0.14 + Math.sin(this.walkPhase * 2) * 0.04;

                const wading = !this.onPier && this.position.y < tideY + 0.02;
                this.stepTimer -= dt;
                if (this.stepTimer <= 0) {
                    this.stepTimer = 0.34;
                    callbacks.onFootstep(wading);
                }
                if (wading) {
                    this.rippleTimer -= dt;
                    if (this.rippleTimer <= 0) {
                        this.rippleTimer = 0.28;
                        callbacks.onRipple(this.position.x, this.position.z, 0.72);
                    }
                }
            }
        } else {
            // Gentle idle breathing
            const targetY = nav.getSurfaceHeight(this.position.x, this.position.z, this.onPier);
            this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, dt * 12));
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

        this.group.position.copy(this.position);
        this.group.rotation.y = this.facing;
    }

    public dispose(): void {
        this.scene.remove(this.group, this.waypointRing);
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}