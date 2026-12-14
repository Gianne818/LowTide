import * as THREE from 'three';
import type { FootstepSurface } from '../environment/AudioEngine';
import type { ActiveCinematicPose } from '../core/CinematicDirector';
import {
    DEFAULT_OUTFIT_ID,
    type CloakId,
    type HairId,
    type HeadAccessoryId,
    type InstrumentId,
    type OutfitId,
} from '../assets/palettes/cosmetics';
import type { CircleCollider } from '../assets/prefabs/WeepingWillow';
import type { PierMath } from '../assets/prefabs/WoodenPier';
import { STEPPING_STONE_MAX_TIDE_Y } from '../environment/TideSystem';
import type { CurrentSample } from './wildlife/CurrentMinnows';
import type { JumpPadTrigger } from './wildlife/BellJellyfish';
import { WandererEffects } from './wanderer/WandererEffects';
import { FloatingBubble } from './wanderer/SocialVisuals';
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
    readonly bottomY?: number;
}

export interface ZoneNavigationContext {
    readonly worldSize: number;
    readonly getTerrainHeight: (x: number, z: number) => number;
    readonly getSurfaceHeight: (x: number, z: number, onPier: boolean, currentY?: number) => number;
    readonly getSteppingStoneHeight: (x: number, z: number) => number | null;
    readonly isOnSteppingStoneCauseway: (x: number, z: number) => boolean;
    readonly pier?: PierMath;
    readonly extraPiers?: readonly PierMath[];
    readonly colliders: readonly WalkableCollider[];
    readonly isBlocked?: (x: number, z: number) => boolean;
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
    readonly onFootstep: (surface: FootstepSurface) => void;
    readonly onRipple: (x: number, z: number, strength: number) => void;
    readonly onPlop?: (pitchMult: number, volume: number) => void;
}

interface JumpArcState {
    velY: number;
    riseGravity: number;
    fallGravity: number;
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

function getAllPiers(nav: ZoneNavigationContext): PierMath[] {
    const list: PierMath[] = [];
    if (nav.pier) list.push(nav.pier);
    if (nav.extraPiers) list.push(...nav.extraPiers);
    return list;
}

function findPierAt(
    nav: ZoneNavigationContext,
    x: number,
    z: number,
    uMin = -0.15,
    vPad = 0.04,
): PierMath | null {
    for (const pier of getAllPiers(nav)) {
        const loc = pier.getLocal(x, z);
        if (
            loc.u >= uMin &&
            loc.u <= pier.config.length + 0.06 &&
            Math.abs(loc.v) <= pier.config.halfWidth + vPad
        ) {
            return pier;
        }
    }
    return null;
}

export class Wanderer {
    public readonly group: THREE.Group;
    public readonly position = new THREE.Vector3();
    public facing = 0.45;
    public readonly speed = 3.15;
    public sitting = false;
    public sitSpot: SitSpot | null = null;
    public praying = false;
    public playingInstrument: InstrumentId | null = null;
    public onPier = false;
    public waterWalkUnlocked = false;
    public lunarGlideActive = false;
    public lunarGlideTier: 3 | 4 = 3;
    public saltWaterMode = false;
    public sprinting = false;
    public noClip = false;
    public speedMultiplier = 1;

    private readonly scene: THREE.Scene;
    private readonly rig: WandererRig;
    private readonly effects: WandererEffects;
    private readonly bubble: FloatingBubble;

    private walkPhase = 0;
    private stepTimer = 0;
    private rippleTimer = 0;
    private targetQueue: TargetWaypoint[] = [];

    private currentBoost = 0;
    private currentResistance = 0;
    private sprintBlend = 0;
    private jumpArc: JumpArcState | null = null;
    private wasElevated = false;
    private drowning = false;
    private drownElapsed = 0;
    private cinematicPose: ActiveCinematicPose | null = null;
    private instrumentStrum = 0;
    private offeringInteraction: string | null = null;
    private moonAbilityAnim: { kind: 'tide' | 'tidewalk' | 'glide'; elapsed: number; duration: number } | null = null;
    private activeCoopEmote: {
        readonly interactionId: string;
        elapsed: number;
        readonly duration: number;
        readonly partnerX: number;
        readonly partnerZ: number;
        readonly destX: number;
        readonly destZ: number;
        sparkFired: boolean;
        readonly onContact?: () => void;
    } | null = null;

    private readonly desiredDir = new THREE.Vector3();

    constructor(
        scene: THREE.Scene,
        initialCloak: CloakId = 'terracotta',
        wearHat = true,
        initialHair: HairId = 'sweptCrop',
        initialHeadAccessory: HeadAccessoryId = null,
        initialOutfit: OutfitId = DEFAULT_OUTFIT_ID,
    ) {
        this.scene = scene;
        this.rig = new WandererRig(initialCloak, wearHat, initialHair, initialHeadAccessory, initialOutfit);
        this.group = this.rig.root;
        this.effects = new WandererEffects(scene, this.group);
        this.bubble = new FloatingBubble(this.group, 2.26);
        this.scene.add(this.group);
    }

    public showChatBubble(text: string): void {
        this.bubble.showMessage(text);
    }

    public clearChatBubble(): void {
        this.bubble.clear();
    }

    public setOfferingInteraction(interactionId: string | null, label?: string): void {
        this.offeringInteraction = interactionId;
        this.rig.setHeldStarlight(Boolean(interactionId?.startsWith('unlock:')));
        this.bubble.setOfferBadge(interactionId ? `${label ?? interactionId}?` : null);
    }

    public triggerMoonAbilityPulse(kind: 'tide' | 'tidewalk' | 'glide'): void {
        this.moonAbilityAnim = { kind, elapsed: 0, duration: 1.05 };
    }

    public setLunarGlide(active: boolean, tier?: 3 | 4): void {
        this.lunarGlideActive = active;
        if (tier !== undefined) this.lunarGlideTier = tier;
    }

    public triggerMoonHop(tideY: number, nav: ZoneNavigationContext): boolean {
        if (!this.lunarGlideActive) return false;
        return this.triggerHop(tideY, nav);
    }

    public triggerHop(tideY: number, nav: ZoneNavigationContext): boolean {
        if (
            this.jumpArc ||
            this.sitting ||
            this.praying ||
            this.drowning ||
            this.playingInstrument ||
            this.cinematicPose
        ) {
            return false;
        }
        const groundY = this.computeTargetY(this.position.x, this.position.z, this.onPier, tideY, nav);
        if (this.position.y > groundY + 0.18) return false;
        const rawSurfaceY = nav.getSurfaceHeight(this.position.x, this.position.z, this.onPier, this.position.y);
        const overWater = !this.onPier && !this.noClip && rawSurfaceY < tideY - 0.02;
        if (overWater && !this.canEnterWater()) {
            return false;
        }
        this.onPier = false;
        this.targetQueue = [];
        this.jumpArc = this.lunarGlideActive
            ? this.lunarGlideTier >= 4
                ? { velY: 4.65, riseGravity: 11.0, fallGravity: 14.0, elapsed: 0 }
                : { velY: 4.1, riseGravity: 11.5, fallGravity: 15.0, elapsed: 0 }
            : { velY: 3.9, riseGravity: 16.5, fallGravity: 22.0, elapsed: 0 };
        return true;
    }

    public startCoopEmote(
        interactionId: string,
        partnerX: number,
        partnerZ: number,
        moveCloseDist: number | null,
        onContact?: () => void,
    ): void {
        this.clearPath();
        this.sitting = false;
        this.sitSpot = null;
        this.praying = false;
        this.setPlayingInstrument(null);
        this.setOfferingInteraction(null);

        const dx = partnerX - this.position.x;
        const dz = partnerZ - this.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.001) {
            this.facing = Math.atan2(dx, dz);
        }

        let destX = this.position.x;
        let destZ = this.position.z;
        if (moveCloseDist !== null && dist > 0.01 && dist < 8) {
            const nx = (this.position.x - partnerX) / dist;
            const nz = (this.position.z - partnerZ) / dist;
            destX = partnerX + nx * moveCloseDist;
            destZ = partnerZ + nz * moveCloseDist;
        }

        this.activeCoopEmote = {
            interactionId,
            elapsed: 0,
            duration: 1.35,
            partnerX,
            partnerZ,
            destX,
            destZ,
            sparkFired: false,
            onContact,
        };
    }

    public setWaterWalk(unlocked: boolean): void {
        this.waterWalkUnlocked = unlocked;
    }

    public setDrowning(active: boolean): void {
        if (this.drowning === active) return;
        this.drowning = active;
        this.drownElapsed = 0;
        if (active) {
            this.clearPath();
            this.sitting = false;
            this.sitSpot = null;
            this.praying = false;
            this.jumpArc = null;
        }
    }

    public toggleSprint(): boolean {
        this.sprinting = !this.sprinting;
        return this.sprinting;
    }

    public setCinematicPose(pose: ActiveCinematicPose | null): void {
        if (pose && !this.cinematicPose) {
            this.clearPath();
            this.sitting = false;
            this.sitSpot = null;
            this.praying = false;
        }
        this.cinematicPose = pose;
    }

    public spawnAt(x: number, z: number, surfaceY: number, facing = 0.45, onPier = false): void {
        this.sitting = false;
        this.sitSpot = null;
        this.praying = false;
        this.drowning = false;
        this.drownElapsed = 0;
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

    public launchArc(trigger: JumpPadTrigger, _tideY: number, _nav: ZoneNavigationContext): void {
        this.sitting = false;
        this.sitSpot = null;
        this.onPier = false;
        this.targetQueue = [];

        const tApex = Math.max(0.25, trigger.duration * 0.5);
        const riseGravity = (2 * trigger.peakHeight) / (tApex * tApex);
        this.jumpArc = {
            velY: (2 * trigger.peakHeight) / tApex,
            riseGravity,
            fallGravity: riseGravity * 1.35,
            elapsed: 0,
        };
    }

    public setCloak(cloakId: CloakId): void {
        this.rig.setCloak(cloakId);
    }

    public setOutfit(outfitId: OutfitId): void {
        this.rig.setOutfit(outfitId);
    }

    public setWearHat(wearHat: boolean): void {
        this.rig.setWearHat(wearHat);
    }

    public setHairStyle(hairId: HairId): void {
        this.rig.setHairStyle(hairId);
    }

    public setHeadAccessory(accessoryId: HeadAccessoryId): void {
        this.rig.setHeadAccessory(accessoryId);
    }

    public get hasActivePath(): boolean {
        return this.targetQueue.length > 0;
    }

    public clearPath(): void {
        this.targetQueue = [];
    }

    public standUp(): void {
        this.sitting = false;
        this.sitSpot = null;
    }

    public startPraying(shrineX: number, shrineZ: number): void {
        this.clearPath();
        this.sitting = false;
        this.sitSpot = null;
        this.praying = true;
        const dx = shrineX - this.position.x;
        const dz = shrineZ - this.position.z;
        if (dx * dx + dz * dz > 0.001) {
            this.facing = Math.atan2(dx, dz);
        }
    }

    public stopPraying(): void {
        this.praying = false;
    }

    public setPlayingInstrument(id: InstrumentId | null): void {
        this.playingInstrument = id;
        this.rig.setHeldInstrument(id);
        if (!id) this.instrumentStrum = 0;
    }

    public triggerStrum(): void {
        if (this.playingInstrument) {
            this.instrumentStrum = 1.0;
        }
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

    private canEnterWater(): boolean {
        if (this.saltWaterMode) {
            return this.waterWalkUnlocked && this.lunarGlideActive;
        }
        return this.waterWalkUnlocked;
    }

    private canStayAfloatOnWater(): boolean {
        if (this.saltWaterMode) {
            return this.waterWalkUnlocked || this.lunarGlideActive;
        }
        return this.waterWalkUnlocked;
    }

    private isSaltPartialOverWater(currWaterDepth: number): boolean {
        return (
            this.saltWaterMode &&
            !this.onPier &&
            !this.noClip &&
            currWaterDepth > 0.02 &&
            this.waterWalkUnlocked !== this.lunarGlideActive
        );
    }

    private computeTargetY(
        x: number,
        z: number,
        onPier: boolean,
        tideY: number,
        nav: ZoneNavigationContext,
        refY = this.position.y,
    ): number {
        const surfaceY = nav.getSurfaceHeight(x, z, onPier, refY);
        if (this.canStayAfloatOnWater() && !onPier) {
            return Math.max(surfaceY, tideY + 0.03);
        }
        return surfaceY;
    }

    private sampleSlopeAhead(
        fromX: number,
        fromZ: number,
        toX: number,
        toZ: number,
        nav: ZoneNavigationContext,
    ): { slope: number; hCurr: number; hNext: number; hProbe: number; dist: number; onElevatedProp: boolean } {
        const dist = Math.hypot(toX - fromX, toZ - fromZ);
        const hCurr = nav.getTerrainHeight(fromX, fromZ);
        const hNext = nav.getTerrainHeight(toX, toZ);
        if (dist < 1e-4) {
            return { slope: 0, hCurr, hNext, hProbe: hNext, dist: 0, onElevatedProp: false };
        }
        const surfaceNext = nav.getSurfaceHeight(toX, toZ, this.onPier, this.position.y);
        const onElevatedProp = surfaceNext > hNext + 0.12;
        const probeDist = Math.max(0.45, dist);
        const inv = 1 / dist;
        const probeX = fromX + (toX - fromX) * inv * probeDist;
        const probeZ = fromZ + (toZ - fromZ) * inv * probeDist;
        const hProbe = nav.getTerrainHeight(probeX, probeZ);
        const slope = Math.max((hProbe - hCurr) / probeDist, (hNext - hCurr) / Math.max(0.08, dist));
        return { slope, hCurr, hNext, hProbe, dist, onElevatedProp };
    }

    private isStepBlockedBySlope(
        fromX: number,
        fromZ: number,
        toX: number,
        toZ: number,
        nav: ZoneNavigationContext,
    ): boolean {
        if (this.noClip || this.onPier) return false;
        const { slope, hCurr, hNext, hProbe, dist, onElevatedProp } = this.sampleSlopeAhead(
            fromX,
            fromZ,
            toX,
            toZ,
            nav,
        );
        if (dist < 1e-4 || onElevatedProp) return false;
        const isCoastLip = hCurr <= 0.45 && hProbe <= 1.15 && hNext <= 1.15;
        if (isCoastLip) return slope > 1.65;
        return slope > 0.50 || hNext - hCurr > Math.max(0.11, dist * 0.50);
    }

    private resolveGroundSlope(
        fromX: number,
        fromZ: number,
        nextX: number,
        nextZ: number,
        nav: ZoneNavigationContext,
    ): { x: number; z: number } {
        if (!this.isStepBlockedBySlope(fromX, fromZ, nextX, nextZ, nav)) {
            return { x: nextX, z: nextZ };
        }
        if (!this.isStepBlockedBySlope(fromX, fromZ, nextX, fromZ, nav)) {
            return { x: nextX, z: fromZ };
        }
        if (!this.isStepBlockedBySlope(fromX, fromZ, fromX, nextZ, nav)) {
            return { x: fromX, z: nextZ };
        }
        this.targetQueue = [];
        return { x: fromX, z: fromZ };
    }

    private isAirCellBlockedByCliff(x: number, z: number, nav: ZoneNavigationContext): boolean {
        if (this.noClip) return false;
        const terrainY = nav.getTerrainHeight(x, z);
        const surfaceY = nav.getSurfaceHeight(x, z, false, this.position.y);
        if (surfaceY > terrainY + 0.12) return false;
        return terrainY > this.position.y + 0.30;
    }

    private resolveCollidersAndBounds(
        x: number,
        z: number,
        nav: ZoneNavigationContext,
    ): { x: number; z: number } {
        let nextX = x;
        let nextZ = z;
        const halfBound = nav.worldSize / 2 - 2.0;
        if (this.noClip) {
            return {
                x: Math.max(-halfBound, Math.min(halfBound, nextX)),
                z: Math.max(-halfBound, Math.min(halfBound, nextZ)),
            };
        }
        for (let i = 0; i < nav.colliders.length; i++) {
            const tc = nav.colliders[i]!;
            if (tc.topY !== undefined && this.position.y >= tc.topY - 0.08) continue;
            if (tc.bottomY !== undefined && this.position.y + 0.9 <= tc.bottomY) continue;
            const dx = nextX - tc.x;
            const dz = nextZ - tc.z;
            const d = Math.hypot(dx, dz);
            if (d < tc.r && d > 0.001) {
                nextX = tc.x + (dx / d) * tc.r;
                nextZ = tc.z + (dz / d) * tc.r;
            }
        }

        const bx = Math.max(-halfBound, Math.min(halfBound, nextX));
        const bz = Math.max(-halfBound, Math.min(halfBound, nextZ));
        if (nav.isBlocked?.(bx, bz)) {
            if (!nav.isBlocked(bx, this.position.z)) return { x: bx, z: this.position.z };
            if (!nav.isBlocked(this.position.x, bz)) return { x: this.position.x, z: bz };
            this.targetQueue = [];
            return { x: this.position.x, z: this.position.z };
        }
        return { x: bx, z: bz };
    }

    private handleElevationChange(
        dt: number,
        tideY: number,
        nav: ZoneNavigationContext,
        callbacks: WandererCallbacks,
        idleRate: number,
    ): void {
        const targetY = this.computeTargetY(this.position.x, this.position.z, this.onPier, tideY, nav);
        if (targetY < this.position.y - 0.22) {
            this.onPier = false;
            this.jumpArc = {
                velY: 0,
                riseGravity: 17.5,
                fallGravity: 23.5,
                elapsed: 0.2,
            };
            return;
        }
        this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, dt * idleRate));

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
        if (this.jumpArc || this.playingInstrument || this.drowning) return false;

        const halfBound = nav.worldSize / 2 - 2.0;
        const clampedX = Math.max(-halfBound, Math.min(halfBound, pt.x));
        const clampedZ = Math.max(-halfBound, Math.min(halfBound, pt.z));
        if (nav.isBlocked?.(clampedX, clampedZ)) return false;

        if (this.sitting) {
            this.standUp();
        }

        const clickedPierObj = findPierAt(nav, clampedX, clampedZ, 0.0, 0.18);
        const pier = clickedPierObj ?? findPierAt(nav, this.position.x, this.position.z, -0.35, 0.25) ?? nav.pier;

        if (this.canEnterWater()) {
            const destOnPier = findPierAt(nav, clampedX, clampedZ) !== null;
            this.targetQueue = [{ x: clampedX, z: clampedZ }];
            const ringY = this.computeTargetY(clampedX, clampedZ, destOnPier, tideY, nav);
            this.effects.showWaypoint(clampedX, ringY + 0.06, clampedZ);
            return true;
        }

        const hitLoc = pier ? pier.getLocal(clampedX, clampedZ) : null;
        const clickedPier = Boolean(clickedPierObj);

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
            const destSurface = nav.getSurfaceHeight(clampedX, clampedZ, false, this.position.y);
            const stonesPassable = tideY <= STEPPING_STONE_MAX_TIDE_Y;
            const onStones =
                stonesPassable &&
                (nav.isOnSteppingStoneCauseway(clampedX, clampedZ) ||
                    nav.getSteppingStoneHeight(clampedX, clampedZ) !== null);

            if (Math.max(h, destSurface) < tideY - 0.02 && !onStones) {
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
        this.bubble.update(dt, elapsedTime);

        // 0. Active cinematic pose (locks normal walk/sit animation while sequence runs)
        if (this.cinematicPose) {
            const { pose, progress, peakTime } = this.cinematicPose;
            if (pose === 'blessing') {
                this.rig.updateBlessingPose(dt, elapsedTime, progress);
                this.effects.updateBlessingAura(
                    dt,
                    elapsedTime,
                    true,
                    progress,
                    peakTime,
                    this.position.x,
                    this.position.y,
                    this.position.z,
                );
                this.effects.updateWaterHalo(dt, elapsedTime, progress >= peakTime, 0.45);
            }
            this.group.position.copy(this.position);
            this.group.rotation.y = this.facing;
            return;
        }

        // 0b. Active cooperative friendship emote (fistbump / high five)
        if (this.activeCoopEmote) {
            const em = this.activeCoopEmote;
            em.elapsed += dt;
            const progress = Math.min(1, em.elapsed / em.duration);
            const moveBlend = Math.min(1, dt * 11);
            this.position.x = THREE.MathUtils.lerp(this.position.x, em.destX, moveBlend);
            this.position.z = THREE.MathUtils.lerp(this.position.z, em.destZ, moveBlend);
            this.position.y = this.computeTargetY(
                this.position.x,
                this.position.z,
                this.onPier,
                tideY,
                nav,
            );
            const dx = em.partnerX - this.position.x;
            const dz = em.partnerZ - this.position.z;
            if (dx * dx + dz * dz > 0.001) {
                const desiredYaw = Math.atan2(dx, dz);
                let diff = desiredYaw - this.facing;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                this.facing += diff * Math.min(1, dt * 14);
            }
            this.rig.updateCoopEmotePose(dt, elapsedTime, em.interactionId, progress);
            if (!em.sparkFired && progress >= 0.44) {
                em.sparkFired = true;
                em.onContact?.();
            }
            this.effects.updateWaterHalo(dt, elapsedTime, false, 0);
            this.group.position.copy(this.position);
            this.group.rotation.y = this.facing;
            if (em.elapsed >= em.duration) {
                this.activeCoopEmote = null;
            }
            return;
        }

        // 1. Vertical jump physics (Bell Jellyfish bounce: zero default X/Z shove, optional WASD air steering)
        if (this.jumpArc) {
            const jump = this.jumpArc;
            jump.elapsed += dt;

            if (manualMoveDir.lengthSq() > 0.001) {
                this.desiredDir.copy(manualMoveDir).normalize();
                const airGlideMult = this.lunarGlideActive
                    ? this.lunarGlideTier >= 4
                        ? 1.42
                        : 1.22
                    : 1.0;
                const resolved = this.resolveCollidersAndBounds(
                    this.position.x + this.desiredDir.x * this.speed * this.speedMultiplier * airGlideMult * dt,
                    this.position.z + this.desiredDir.z * this.speed * this.speedMultiplier * airGlideMult * dt,
                    nav,
                );
                if (!this.isAirCellBlockedByCliff(resolved.x, resolved.z, nav)) {
                    this.position.x = resolved.x;
                    this.position.z = resolved.z;
                } else if (!this.isAirCellBlockedByCliff(resolved.x, this.position.z, nav)) {
                    this.position.x = resolved.x;
                } else if (!this.isAirCellBlockedByCliff(this.position.x, resolved.z, nav)) {
                    this.position.z = resolved.z;
                }

                const targetFacing = Math.atan2(this.desiredDir.x, this.desiredDir.z);
                let facingDiff = targetFacing - this.facing;
                while (facingDiff > Math.PI) facingDiff -= Math.PI * 2;
                while (facingDiff < -Math.PI) facingDiff += Math.PI * 2;
                this.facing += facingDiff * Math.min(1, dt * 11);
            }

            const prevY = this.position.y;
            const rawGravity = jump.velY >= 0 ? jump.riseGravity : jump.fallGravity;
            const gravity = this.lunarGlideActive
                ? rawGravity * (jump.velY >= 0 ? 0.65 : 0.38)
                : rawGravity;
            const maxFall = this.lunarGlideActive
                ? this.lunarGlideTier >= 4
                    ? -2.6
                    : -3.2
                : -11.0;
            jump.velY = Math.max(maxFall, jump.velY - gravity * dt);
            this.position.y += jump.velY * dt;

            if (jump.velY <= 0.4 && jump.elapsed >= 0.2 && nav.checkJumpPad) {
                const pad = nav.checkJumpPad(
                    this.position.x,
                    this.position.y,
                    this.position.z,
                    this.facing,
                    tideY,
                );
                if (pad) {
                    this.launchArc(pad, tideY, nav);
                    this.group.position.copy(this.position);
                    this.group.rotation.y = this.facing;
                    return;
                }
            }

            if (jump.velY < 0) {
                const landOnPier = findPierAt(nav, this.position.x, this.position.z) !== null;
                const landY = this.computeTargetY(
                    this.position.x,
                    this.position.z,
                    landOnPier,
                    tideY,
                    nav,
                    Math.max(this.position.y, prevY),
                );
                if (this.position.y <= landY) {
                    this.position.y = landY;
                    this.onPier = landOnPier;
                    this.jumpArc = null;
                    this.wasElevated = landY > tideY + 0.5;
                    if (
                        !this.wasElevated &&
                        !landOnPier &&
                        nav.getTerrainHeight(this.position.x, this.position.z) < tideY - 0.05
                    ) {
                        callbacks.onRipple(this.position.x, this.position.z, 0.95);
                        callbacks.onPlop?.(0.95, 0.14);
                    } else if (!(this.lunarGlideActive && this.lunarGlideTier >= 4)) {
                        callbacks.onFootstep(landOnPier ? 'wood' : this.wasElevated ? 'stone' : 'grass');
                    }
                    this.group.position.copy(this.position);
                    this.group.rotation.y = this.facing;
                    return;
                }
            }

            if (this.lunarGlideActive && this.lunarGlideTier >= 4) {
                this.rig.updateGlideJumpPose(
                    dt,
                    elapsedTime,
                    jump.velY,
                    manualMoveDir.lengthSq() > 0.001,
                );
            } else {
                this.rig.updateJumpPose(dt, elapsedTime);
            }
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
            this.effects.setLunarGlideActive(
                this.lunarGlideActive,
                dt,
                elapsedTime,
                this.position.x,
                this.position.y,
                this.position.z,
            );
            this.group.position.copy(this.position);
            this.group.rotation.y = this.facing;
            return;
        }

        // 2. Sitting state
        if (this.instrumentStrum > 0) {
            this.instrumentStrum = Math.max(0, this.instrumentStrum - dt * 5.0);
        }

        if (this.sitting) {
            this.rig.updateSitPose(dt, elapsedTime);
            if (this.playingInstrument) {
                this.rig.updateInstrumentPose(dt, elapsedTime, this.instrumentStrum, true);
            }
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

        // 2b. Praying at Forest Shrine state
        if (this.praying) {
            this.rig.updatePrayPose(dt, elapsedTime);
            this.handleElevationChange(dt, tideY, nav, callbacks, 12.0);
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

        // 2c. Drowning / treading in deep water when Lunar Tidewalk expires
        if (this.drowning) {
            const prevElapsed = this.drownElapsed;
            this.drownElapsed += dt;
            const sinkProgress = Math.min(1, this.drownElapsed / 1.5);
            this.rig.updateDrownPose(dt, elapsedTime, sinkProgress);
            this.position.y = THREE.MathUtils.lerp(this.position.y, tideY + 0.03, Math.min(1, dt * 10));
            if (Math.floor(prevElapsed * 2.4) !== Math.floor(this.drownElapsed * 2.4)) {
                callbacks.onRipple(this.position.x, this.position.z, 0.85);
            }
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
            this.group.position.lerp(this.position, Math.min(1, dt * 10));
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

        const currSurfaceForWater = nav.getSurfaceHeight(
            this.position.x,
            this.position.z,
            this.onPier,
            this.position.y,
        );
        const currWaterDepth =
            tideY - Math.max(nav.getTerrainHeight(this.position.x, this.position.z), currSurfaceForWater);
        const saltPartialSlow = this.isSaltPartialOverWater(currWaterDepth);
        const inWaterSlow =
            !this.canStayAfloatOnWater() && !this.onPier && !this.noClip && currWaterDepth > 0.02;
        const waterSlowed = inWaterSlow || saltPartialSlow;

        this.sprintBlend = THREE.MathUtils.lerp(
            this.sprintBlend,
            this.sprinting && isMoving && !waterSlowed ? 1 : 0,
            Math.min(1, dt * 8.0),
        );

        const driftX = current ? current.tangentX * 0.85 * current.strength : 0;
        const driftZ = current ? current.tangentZ * 0.85 * current.strength : 0;

        this.effects.fadeWaypoint(dt);

        const speedMult = Math.max(
            0.45,
            1.0 + this.currentBoost * 0.75 + this.sprintBlend * 0.62 - this.currentResistance * 0.42,
        );
        const waterDrag = saltPartialSlow ? 0.10 : inWaterSlow ? 0.26 : 1.0;
        let uphillSlow = 1.0;
        if (isMoving && !this.onPier && !this.noClip) {
            const ahead = this.sampleSlopeAhead(
                this.position.x,
                this.position.z,
                this.position.x + this.desiredDir.x * 0.55,
                this.position.z + this.desiredDir.z * 0.55,
                nav,
            );
            if (!ahead.onElevatedProp && ahead.hCurr > 0.35 && ahead.slope > 0.18) {
                uphillSlow = 1 - Math.min(0.48, (ahead.slope - 0.18) * 1.15);
            }
        }
        const glideSpeedMult =
            this.lunarGlideActive && !saltPartialSlow
                ? this.lunarGlideTier >= 4
                    ? 1.42
                    : 1.22
                : 1.0;
        const effectiveSpeed =
            this.speed *
            speedMult *
            this.speedMultiplier *
            uphillSlow *
            waterDrag *
            glideSpeedMult;
        const isLv4Floating = this.lunarGlideActive && this.lunarGlideTier >= 4;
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
            const activePier =
                findPierAt(nav, this.position.x, this.position.z, -0.35, 0.25) ?? nav.pier;

            if (this.canEnterWater()) {
                this.onPier = findPierAt(nav, nextX, nextZ) !== null;
                const resolved = this.resolveCollidersAndBounds(nextX, nextZ, nav);
                const slopeSafe = this.resolveGroundSlope(this.position.x, this.position.z, resolved.x, resolved.z, nav);
                nextX = slopeSafe.x;
                nextZ = slopeSafe.z;
            } else if (this.onPier && activePier) {
                const nextLoc = activePier.getLocal(nextX, nextZ);
                const clampedV = Math.max(
                    -activePier.config.halfWidth + 0.2,
                    Math.min(activePier.config.halfWidth - 0.2, nextLoc.v),
                );
                const clampedU = Math.min(activePier.config.length - 0.56, nextLoc.u);
                if (clampedU < -0.18) {
                    this.onPier = false;
                    const outShore = activePier.localToWorld(clampedU, clampedV);
                    nextX = outShore.x;
                    nextZ = outShore.z;
                } else {
                    const clampedWorld = activePier.localToWorld(clampedU, clampedV);
                    nextX = clampedWorld.x;
                    nextZ = clampedWorld.z;
                }
            } else {
                for (const p of getAllPiers(nav)) {
                    const curLoc = p.getLocal(this.position.x, this.position.z);
                    const nextLoc = p.getLocal(nextX, nextZ);
                    const nearBeachEntrance =
                        nextLoc.u >= 0.02 &&
                        nextLoc.u <= 0.65 &&
                        Math.abs(nextLoc.v) <= p.config.halfWidth - 0.16 &&
                        curLoc.u <= 0.15 &&
                        Math.abs(curLoc.v) <= p.config.halfWidth;

                    if (nearBeachEntrance) {
                        this.onPier = true;
                        break;
                    }
                    const insidePierSide =
                        nextLoc.u > 0.25 &&
                        nextLoc.u < p.config.length + 0.35 &&
                        Math.abs(nextLoc.v) < p.config.halfWidth + 0.32;
                    if (insidePierSide) {
                        nextX = this.position.x;
                        nextZ = this.position.z;
                        this.targetQueue = [];
                        break;
                    }
                }

                const resolved = this.resolveCollidersAndBounds(nextX, nextZ, nav);
                const slopeSafe = this.resolveGroundSlope(this.position.x, this.position.z, resolved.x, resolved.z, nav);
                nextX = slopeSafe.x;
                nextZ = slopeSafe.z;

                if (!this.onPier && !this.noClip && currWaterDepth <= 0.02) {
                    const stonesPassable = tideY <= STEPPING_STONE_MAX_TIDE_Y;
                    const sampleWaterDepth = (tx: number, tz: number): number => {
                        const stoneH = stonesPassable ? nav.getSteppingStoneHeight(tx, tz) : null;
                        const onCauseway = stonesPassable && nav.isOnSteppingStoneCauseway(tx, tz);
                        if (onCauseway) return -1;
                        const hT = nav.getTerrainHeight(tx, tz);
                        const surfT = nav.getSurfaceHeight(tx, tz, false, this.position.y);
                        return tideY - Math.max(hT, surfT, stoneH !== null ? stoneH : -99);
                    };
                    const isWaterBlocked = (tx: number, tz: number): boolean => {
                        if (sampleWaterDepth(tx, tz) > -0.02) return true;
                        const sdx = tx - this.position.x;
                        const sdz = tz - this.position.z;
                        const sdist = Math.hypot(sdx, sdz);
                        if (sdist > 1e-4) {
                            const probeX = tx + (sdx / sdist) * 0.16;
                            const probeZ = tz + (sdz / sdist) * 0.16;
                            if (sampleWaterDepth(probeX, probeZ) > 0.01) return true;
                        }
                        return false;
                    };
                    if (isWaterBlocked(nextX, nextZ)) {
                        if (!isWaterBlocked(nextX, this.position.z)) {
                            nextZ = this.position.z;
                        } else if (!isWaterBlocked(this.position.x, nextZ)) {
                            nextX = this.position.x;
                        } else {
                            nextX = this.position.x;
                            nextZ = this.position.z;
                            this.targetQueue = [];
                        }
                    }
                }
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
                const strideBoost = Math.max(this.currentBoost, this.sprintBlend * 0.75);
                const fastMove = this.currentBoost > 0.2 || this.sprintBlend > 0.4;
                windIntensity = isLv4Floating
                    ? 0.65 + this.currentBoost * 0.75 + this.sprintBlend * 0.6
                    : 0.45 + this.currentBoost * 0.75 + this.sprintBlend * 0.5;
                if (isLv4Floating) {
                    this.rig.updateFloatMovePose(dt, elapsedTime, Math.max(0.35, this.sprintBlend, this.currentBoost));
                } else {
                    const cadence =
                        (9.5 + (this.currentBoost + this.sprintBlend * 0.8) * 4.0 - this.currentResistance * 2.5) *
                        (saltPartialSlow ? 0.45 : inWaterSlow ? 0.65 : 1.0);
                    this.walkPhase += dt * cadence;
                    this.rig.updateWalkPose(dt, this.walkPhase, strideBoost, this.currentResistance);
                }
                if (this.playingInstrument) {
                    this.rig.updateInstrumentPose(dt, elapsedTime, this.instrumentStrum, true);
                }

                const terrainH = nav.getTerrainHeight(this.position.x, this.position.z);
                const onDeepWater =
                    this.waterWalkUnlocked &&
                    !this.onPier &&
                    terrainH < tideY - 0.08 &&
                    this.position.y < tideY + 0.35;
                const wading = !this.onPier && (this.position.y < tideY + 0.02 || onDeepWater);

                if (!isLv4Floating) {
                    this.stepTimer -= dt;
                    if (this.stepTimer <= 0) {
                        this.stepTimer = fastMove ? 0.23 : 0.34;
                        let surface: FootstepSurface;
                        if (wading) {
                            surface = 'water';
                        } else if (this.onPier) {
                            surface = 'wood';
                        } else if (
                            nav.isOnSteppingStoneCauseway(this.position.x, this.position.z) ||
                            nav.getSteppingStoneHeight(this.position.x, this.position.z) !== null ||
                            this.position.y > terrainH + 0.18
                        ) {
                            surface = 'stone';
                        } else if (terrainH < tideY + 0.36) {
                            surface = 'sand';
                        } else {
                            surface = 'grass';
                        }
                        callbacks.onFootstep(surface);
                    }
                }
                if (wading) {
                    this.rippleTimer -= dt;
                    if (this.rippleTimer <= 0) {
                        this.rippleTimer = fastMove ? 0.14 : 0.28;
                        callbacks.onRipple(
                            this.position.x,
                            this.position.z,
                            fastMove ? 0.92 : onDeepWater ? 0.62 : 0.72,
                        );
                    }
                }
            }
        } else {
            this.handleElevationChange(dt, tideY, nav, callbacks, 12.0);
            if (this.offeringInteraction) {
                this.rig.updateEmoteOfferPose(dt, elapsedTime, this.offeringInteraction);
            } else if (this.playingInstrument) {
                this.rig.updateInstrumentPose(dt, elapsedTime, this.instrumentStrum, false);
            } else if (isLv4Floating) {
                windIntensity = Math.max(windIntensity, 0.32);
                this.rig.updateFloatIdlePose(dt, elapsedTime);
            } else {
                this.rig.updateIdlePose(dt, elapsedTime);
            }
        }

        if (this.moonAbilityAnim) {
            this.moonAbilityAnim.elapsed += dt;
            const p = Math.min(1, this.moonAbilityAnim.elapsed / this.moonAbilityAnim.duration);
            this.rig.updateMoonAbilityPose(dt, p, this.moonAbilityAnim.kind);
            if (this.moonAbilityAnim.elapsed >= this.moonAbilityAnim.duration) {
                this.moonAbilityAnim = null;
            }
        }

        this.rig.updateBlinkAndScarf(dt, elapsedTime, windIntensity);

        const terrainHere = nav.getTerrainHeight(this.position.x, this.position.z);
        const showWaterHalo =
            this.waterWalkUnlocked &&
            !this.onPier &&
            terrainHere < tideY - 0.08 &&
            this.position.y < tideY + 0.35;
        this.effects.updateBlessingAura(
            dt,
            elapsedTime,
            false,
            0,
            0.52,
            this.position.x,
            this.position.y,
            this.position.z,
        );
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
        this.effects.setLunarGlideActive(
            this.lunarGlideActive && !this.sitting && !this.praying && !this.drowning,
            dt,
            elapsedTime,
            this.position.x,
            this.position.y,
            this.position.z,
        );

        this.group.position.copy(this.position);
        this.group.rotation.y = this.facing;
    }

    public dispose(): void {
        this.scene.remove(this.group);
        this.bubble.dispose();
        this.effects.dispose();
        this.rig.dispose();
    }
}
