import * as THREE from 'three';
import { ChristmasSpectacle } from '../assets/prefabs/ChristmasSpectacles';
import { CosmeticSkyDrop } from '../assets/prefabs/CosmeticSkyDrop';
import type { CinematicDirector, CinematicShotSpec } from '../core/CinematicDirector';
import {
    CHRISTMAS_MOMENT_BY_ID,
    evaluateChristmasSchedule,
    type ChristmasMomentSpec,
} from '../data/christmasMoments';
import type { ZoneId } from '../zones/ZoneTypes';

export interface RareMomentCallbacks {
    readonly isRewardOwned: (rewardId: string) => boolean;
    readonly onLeadIn: (moment: ChristmasMomentSpec, isInTargetZone: boolean) => void;
    readonly onMomentStarted: (moment: ChristmasMomentSpec) => void;
    readonly onMomentRecorded: (moment: ChristmasMomentSpec) => void;
    readonly onSkyDropSpawned: (moment: ChristmasMomentSpec, x: number, z: number) => void;
    readonly onRewardCollected: (moment: ChristmasMomentSpec) => void;
    readonly onCinematicStart: () => void;
    readonly onCinematicCameraDetach: () => void;
    readonly onCinematicEnd: () => void;
}

interface ActiveSpectacleState {
    readonly moment: ChristmasMomentSpec;
    readonly rig: ChristmasSpectacle;
    elapsed: number;
    readonly totalDuration: number;
}

interface ActiveDropState {
    readonly moment: ChristmasMomentSpec;
    readonly drop: CosmeticSkyDrop;
    collected: boolean;
}

/**
 * Orchestrates synced Christmas Rare Moments across all islands:
 * - 30-second lead-in banner via deterministic UTC-synced diurnal schedule
 * - 18–19s 4-shot cinematic montage (no skip button; Jump detaches camera only)
 * - Procedural Christmas spectacle + reusable white glittering CosmeticSkyDrop (first time only)
 */
export class RareMomentSystem {
    private readonly scene: THREE.Scene;
    private readonly cinematic: CinematicDirector;
    private readonly callbacks: RareMomentCallbacks;

    private readonly announcedKeys = new Set<string>();
    private readonly triggeredKeys = new Set<string>();

    private activeSpectacle: ActiveSpectacleState | null = null;
    private activeDrop: ActiveDropState | null = null;

    constructor(
        scene: THREE.Scene,
        cinematic: CinematicDirector,
        callbacks: RareMomentCallbacks,
    ) {
        this.scene = scene;
        this.cinematic = cinematic;
        this.callbacks = callbacks;
    }

    public onZoneUnload(): void {
        this.clearSpectacle();
        this.clearDrop();
    }

    public hasLandedDropNear(x: number, z: number, maxDist = 2.0): ChristmasMomentSpec | null {
        const d = this.activeDrop;
        if (!d || d.collected || !d.drop.landed) return null;
        const dist = Math.hypot(x - d.drop.x, z - d.drop.z);
        return dist <= maxDist ? d.moment : null;
    }

    public collectActiveDrop(): boolean {
        const d = this.activeDrop;
        if (!d || d.collected || !d.drop.landed) return false;
        d.collected = true;
        d.drop.triggerCollect();
        this.callbacks.onRewardCollected(d.moment);
        return true;
    }

    /** Dev helper to preview any Christmas Rare Moment immediately in the current zone. */
    public triggerNowById(
        momentId: string,
        wandererPos: THREE.Vector3,
        sampleGroundY: (x: number, z: number) => number,
    ): boolean {
        const moment = CHRISTMAS_MOMENT_BY_ID.get(momentId);
        if (!moment) return false;
        this.launchMoment(moment, wandererPos, sampleGroundY);
        return true;
    }

    public update(
        dt: number,
        elapsedTime: number,
        cycleSeconds: number,
        currentZoneId: ZoneId,
        wandererPos: THREE.Vector3,
        sampleGroundY: (x: number, z: number) => number,
        canTriggerCinematic: boolean,
    ): void {
        // 1. Evaluate deterministic UTC-synced Christmas schedule
        const scheduled = evaluateChristmasSchedule(cycleSeconds);
        if (scheduled) {
            if (scheduled.state === 'leadIn' && !this.announcedKeys.has(scheduled.key)) {
                this.announcedKeys.add(scheduled.key);
                this.callbacks.onLeadIn(scheduled.moment, currentZoneId === scheduled.moment.zoneId);
            } else if (
                scheduled.state === 'active' &&
                scheduled.deltaSec < 6 &&
                currentZoneId === scheduled.moment.zoneId &&
                canTriggerCinematic &&
                !this.triggeredKeys.has(scheduled.key)
            ) {
                this.triggeredKeys.add(scheduled.key);
                this.launchMoment(scheduled.moment, wandererPos, sampleGroundY);
            }
        }

        // 2. Update active Christmas spectacle (fades in smoothly and lingers 4s after cutscene)
        if (this.activeSpectacle) {
            const sp = this.activeSpectacle;
            sp.elapsed += dt;
            const fadeIn = Math.min(1, sp.elapsed / 2.2);
            const fadeOut = Math.min(1, Math.max(0, (sp.totalDuration - sp.elapsed) / 2.8));
            const intensity = Math.min(fadeIn, fadeOut);
            sp.rig.update(dt, elapsedTime, intensity);
            if (sp.elapsed >= sp.totalDuration) {
                this.clearSpectacle();
            }
        }

        // 3. Update active white glittering sky-drop & auto-collect on close walk-in
        if (this.activeDrop) {
            const ad = this.activeDrop;
            ad.drop.update(dt, elapsedTime);
            if (!ad.collected && ad.drop.landed) {
                const dist = Math.hypot(wandererPos.x - ad.drop.x, wandererPos.z - ad.drop.z);
                if (dist <= 1.25) {
                    this.collectActiveDrop();
                }
            }
            if (ad.drop.isDone()) {
                this.clearDrop();
            }
        }
    }

    private launchMoment(
        moment: ChristmasMomentSpec,
        wandererPos: THREE.Vector3,
        sampleGroundY: (x: number, z: number) => number,
    ): void {
        this.clearSpectacle();

        const ax = moment.anchor.x;
        const az = moment.anchor.z;
        const ay = Math.max(0, sampleGroundY(ax, az));

        const rig = new ChristmasSpectacle({
            kind: moment.spectacleKind,
            x: ax,
            y: ay,
            z: az,
        });
        this.scene.add(rig.group);
        this.activeSpectacle = {
            moment,
            rig,
            elapsed: 0,
            totalDuration: moment.durationSec + 5.5,
        };

        // Pick a clear drop landing spot ~2.0m toward the anchor from the Wanderer
        const dx = ax - wandererPos.x;
        const dz = az - wandererPos.z;
        const dLen = Math.hypot(dx, dz);
        const dropX =
            dLen > 0.25 ? wandererPos.x + (dx / dLen) * Math.min(2.1, dLen * 0.5) : wandererPos.x + 1.6;
        const dropZ =
            dLen > 0.25 ? wandererPos.z + (dz / dLen) * Math.min(2.1, dLen * 0.5) : wandererPos.z + 1.1;
        const dropGroundY = Math.max(0.05, sampleGroundY(dropX, dropZ));

        const shouldSpawnDrop = !this.callbacks.isRewardOwned(moment.reward.id);
        let dropSpawned = false;

        const wx = wandererPos.x;
        const wy = wandererPos.y;
        const wz = wandererPos.z;

        const shots: CinematicShotSpec[] = [
            // Shot 1 (0.00–0.24): Slow establishing pan across the island toward the anchor
            {
                startNorm: 0.0,
                endNorm: 0.24,
                fromPos: new THREE.Vector3(ax - 7.8, ay + 4.4, az + 8.6),
                toPos: new THREE.Vector3(ax - 4.2, ay + 3.6, az + 7.2),
                fromLook: new THREE.Vector3(ax, ay + 1.4, az),
                toLook: new THREE.Vector3(ax, ay + 2.2, az),
                fov: 44,
                ease: 'smooth',
            },
            // Shot 2 (0.24–0.46): Intimate close-up on the Wanderer looking up in wonder
            {
                startNorm: 0.24,
                endNorm: 0.46,
                fromPos: new THREE.Vector3(wx + 2.1, wy + 1.18, wz + 2.35),
                toPos: new THREE.Vector3(wx + 1.45, wy + 1.48, wz + 2.55),
                fromLook: new THREE.Vector3(wx, wy + 1.05, wz),
                toLook: new THREE.Vector3(wx, wy + 1.38, wz),
                fov: 36,
                ease: 'smooth',
            },
            // Shot 3 (0.46–0.74): Sweeping pan & upward tilt across the Christmas spectacle
            {
                startNorm: 0.46,
                endNorm: 0.74,
                fromPos: new THREE.Vector3(ax + 6.4, ay + 2.2, az + 5.8),
                toPos: new THREE.Vector3(ax - 5.2, ay + 3.9, az + 6.2),
                fromLook: new THREE.Vector3(ax, ay + 2.6, az),
                toLook: new THREE.Vector3(ax, ay + 3.6, az),
                fov: 46,
                ease: 'smooth',
            },
            // Shot 4 (0.74–1.00): Track the white glittering sky-drop landing (or twilight pull-back if owned)
            {
                startNorm: 0.74,
                endNorm: 1.0,
                fromPos: new THREE.Vector3(dropX + 3.8, dropGroundY + 3.4, dropZ + 4.8),
                toPos: new THREE.Vector3(dropX + 2.8, dropGroundY + 2.1, dropZ + 4.2),
                fromLook: new THREE.Vector3(dropX, dropGroundY + 4.6, dropZ),
                toLook: new THREE.Vector3(dropX, dropGroundY + 0.65, dropZ),
                fov: 42,
                ease: 'easeOut',
                getDynamicLook: shouldSpawnDrop
                    ? (shotT, out) => {
                          const trackY = THREE.MathUtils.lerp(
                              dropGroundY + 5.4,
                              dropGroundY + 0.65,
                              shotT,
                          );
                          out.set(dropX, trackY, dropZ);
                      }
                    : undefined,
            },
        ];

        this.callbacks.onMomentStarted(moment);
        this.callbacks.onMomentRecorded(moment);

        this.cinematic.play({
            duration: moment.durationSec,
            peakTime: 0.74,
            shots,
            camera: {
                blendIn: 1.1,
                blendOut: 1.25,
                fov: 44,
            },
            playerPose: 'blessing',
            hideHud: true,
            skippable: false,
            jumpDetachesCamera: true,
            onStart: () => {
                this.callbacks.onCinematicStart();
            },
            onPeak: () => {
                if (shouldSpawnDrop && !dropSpawned) {
                    dropSpawned = true;
                    this.spawnSkyDrop(moment, dropX, dropGroundY, dropZ);
                }
            },
            onCameraDetach: () => {
                this.callbacks.onCinematicCameraDetach();
            },
            onComplete: () => {
                this.callbacks.onCinematicEnd();
            },
        });
    }

    private spawnSkyDrop(moment: ChristmasMomentSpec, x: number, groundY: number, z: number): void {
        this.clearDrop();
        const drop = new CosmeticSkyDrop({
            x,
            groundY,
            z,
            startHeight: 9.0,
            hoverHeight: 0.58,
            descentDuration: 2.7,
        });
        this.scene.add(drop.group);
        this.activeDrop = {
            moment,
            drop,
            collected: false,
        };
        this.callbacks.onSkyDropSpawned(moment, x, z);
    }

    private clearSpectacle(): void {
        if (!this.activeSpectacle) return;
        this.scene.remove(this.activeSpectacle.rig.group);
        this.activeSpectacle.rig.dispose();
        this.activeSpectacle = null;
    }

    private clearDrop(): void {
        if (!this.activeDrop) return;
        this.scene.remove(this.activeDrop.drop.group);
        this.activeDrop.drop.dispose();
        this.activeDrop = null;
    }

    public dispose(): void {
        this.onZoneUnload();
    }
}
