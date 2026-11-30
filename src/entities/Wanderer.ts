import * as THREE from 'three';
import { type CloakId, type HairId } from '../assets/palettes/cosmetics';
import type { CircleCollider } from '../assets/prefabs/WeepingWillow';
import type { PierMath } from '../assets/prefabs/WoodenPier';
import { STEPPING_STONE_MAX_TIDE_Y } from '../environment/TideSystem';
import type { CurrentSample } from './wildlife/CurrentMinnows';
import type { JumpPadTrigger } from './wildlife/BellJellyfish';
import { WandererEffects } from './wanderer/WandererEffects';
import { WandererRig } from './wanderer/WandererRig';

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

function isInsidePierFootprint(pier: PierMath, x: number, z: number): boolean {
    const loc = pier.getLocal(x, z);
    return (
        loc.u >= -0.15 &&
        loc.u <= pier.config.length + 0.06 &&
        Math.abs(loc.v) <= pier.config.halfWidth + 0.04
    );
}

export class Wanderer {
    public readonly group: THREE.Group;
    public readonly position = new THREE.Vector3();
    public facing = 0.45;
    public readonly speed = 3.15;
    public sitting = false;
    public sitSpot: SitSpot | null = null;
    public onPier = false;
    public waterWalkUnlocked = false;

    private readonly scene: THREE.Scene;
    private readonly rig: WandererRig;
    private readonly effects: WandererEffects;

    private walkPhase = 0;
    private stepTimer = 0;
    private rippleTimer = 0;
    private targetQueue: TargetWaypoint[] = [];

    private currentBoost = 0;
    private currentResistance = 0;
    private jumpArc: JumpArcState | null = null;
    private wasElevated = false;

    private readonly desiredDir = new THREE.Vector3();

    constructor(
        scene: THREE.Scene,
        initialCloak: CloakId = 'terracotta',
        wearHat = true,
        initialHair: HairId = 'twoBlockCurtain',
    ) {
        this.scene = scene;
        this.rig = new WandererRig(initialCloak, wearHat, initialHair);
        this.group = this.rig.root;
        this.effects = new WandererEffects(scene, this.group);
        this.scene.add(this.group);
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
        this.effects.hideWaypoint();
        this.effects.resetTrailMotes();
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
        this.rig.setCloak(cloakId);
    }

    public setWearHat(wearHat: boolean): void {
        this.rig.setWearHat(wearHat);
    }

    public setHairStyle(hairId: HairId): void {
        this.rig.setHairStyle(hairId);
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

    private resolveCollidersAndBounds(
        x: number,
        z: number,
        nav: ZoneNavigationContext,
    ): { x: number; z: number } {
        let nextX = x;
        let nextZ = z;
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
        return {
            x: Math.max(-halfBound, Math.min(halfBound, nextX)),
            z: Math.max(-halfBound, Math.min(halfBound, nextZ)),
        };
    }

    private handleElevationChange(
        dt: number,
        tideY: number,
        nav: ZoneNavigationContext,
        callbacks: WandererCallbacks,
        idleRate: number,
    ): void {
        const targetY = this.computeTargetY(this.position.x, this.position.z, this.onPier, tideY, nav);
        const yRate = targetY < this.position.y - 0.15 ? 7.5 : idleRate;
        this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, dt * yRate));

        if (this.wasElevated && this.position.y <= tideY + 0.12) {
            this.wasElevated = false;
            callbacks.onRipple(this.position.x, this.position.z, 0.95);
            callbacks.onPlop?.(0.88, 0.14);
        }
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

        if (this.waterWalkUnlocked) {
            const destOnPier = Boolean(pier && isInsidePierFootprint(pier, clampedX, clampedZ));
            this.targetQueue = [{ x: clampedX, z: clampedZ }];
            const ringY = this.computeTargetY(clampedX, clampedZ, destOnPier, tideY, nav);
            this.effects.showWaypoint(clampedX, ringY + 0.06, clampedZ);
            return true;
        }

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
        this.effects.showWaypoint(last.x, ringY + 0.06, last.z);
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

            this.rig.updateJumpPose(dt, elapsedTime);
            this.effects.updateWaterHalo(dt, elapsedTime, false, 0);
            this.effects.updateTrailMotes(
                dt,
                true,
                this.position.x,
                this.position.y,
                this.position.z,
                0,
                0,
            );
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
            this.rig.updateSitPose(dt, elapsedTime);
            this.effects.updateWaterHalo(dt, elapsedTime, false, 0);
            this.effects.updateTrailMotes(
                dt,
                false,
                this.position.x,
                this.position.y,
                this.position.z,
                0,
                0,
            );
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

        // 4. Resolve desired movement direction & sample Current Minnows alignment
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

        const driftX = current ? current.tangentX * 0.85 * current.strength : 0;
        const driftZ = current ? current.tangentZ * 0.85 * current.strength : 0;

        this.effects.fadeWaypoint(dt);

        const speedMult = Math.max(
            0.45,
            1.0 + this.currentBoost * 0.75 - this.currentResistance * 0.42,
        );
        const effectiveSpeed = this.speed * speedMult;
        const hasMotion = isMoving || Math.hypot(driftX, driftZ) > 0.05;
        let windIntensity = 0.1 + this.currentBoost * 0.85;

        this.rig.resetStandingNeutral(dt);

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
                this.onPier = Boolean(pier && isInsidePierFootprint(pier, nextX, nextZ));
                const resolved = this.resolveCollidersAndBounds(nextX, nextZ, nav);
                nextX = resolved.x;
                nextZ = resolved.z;
            } else if (this.onPier && pier) {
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

                const resolved = this.resolveCollidersAndBounds(nextX, nextZ, nav);
                nextX = resolved.x;
                nextZ = resolved.z;
            }

            const movedDist = Math.hypot(nextX - this.position.x, nextZ - this.position.z);
            this.position.x = nextX;
            this.position.z = nextZ;
            this.handleElevationChange(dt, tideY, nav, callbacks, 16.0);

            if (Math.hypot(vx, vz) > 0.05) {
                const targetFacing = Math.atan2(vx, vz);
                let diff = targetFacing - this.facing;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                this.facing += diff * Math.min(1, dt * 11);
            }

            if (movedDist > 0.002) {
                windIntensity = 0.45 + this.currentBoost * 0.75;
                const cadence = 9.5 + this.currentBoost * 4.0 - this.currentResistance * 2.5;
                this.walkPhase += dt * cadence;
                this.rig.updateWalkPose(dt, this.walkPhase, this.currentBoost, this.currentResistance);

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
            this.handleElevationChange(dt, tideY, nav, callbacks, 12.0);
            this.rig.updateIdlePose(dt, elapsedTime);
        }

        this.rig.updateBlinkAndScarf(dt, elapsedTime, windIntensity);

        const terrainHere = nav.getTerrainHeight(this.position.x, this.position.z);
        const showWaterHalo =
            this.waterWalkUnlocked &&
            !this.onPier &&
            terrainHere < tideY - 0.08 &&
            this.position.y < tideY + 0.35;
        this.effects.updateWaterHalo(dt, elapsedTime, showWaterHalo, this.currentBoost);

        this.effects.updateTrailMotes(
            dt,
            this.currentBoost > 0.18,
            this.position.x,
            this.position.y,
            this.position.z,
            current ? current.tangentX : Math.sin(this.facing),
            current ? current.tangentZ : Math.cos(this.facing),
        );

        this.group.position.copy(this.position);
        this.group.rotation.y = this.facing;
    }

    public dispose(): void {
        this.scene.remove(this.group);
        this.effects.dispose();
        this.rig.dispose();
    }
}
