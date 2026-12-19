import * as THREE from 'three';
import { ChristmasSpectacle } from '../assets/prefabs/ChristmasSpectacles';
import { CosmeticSkyDrop } from '../assets/prefabs/CosmeticSkyDrop';
import type { CinematicDirector, CinematicShotSpec } from '../core/CinematicDirector';
import {
    CHRISTMAS_MOMENT_BY_ID,
    evaluateChristmasSchedule,
    isChristmasSeasonActive,
    type ChristmasMomentSpec,
} from '../data/christmasMoments';
import type { DynamicLightSink, ZoneId } from '../zones/ZoneTypes';

export interface RareMomentCallbacks {
    readonly isRewardOwned: (rewardId: string) => boolean;
    readonly isMomentCompleted?: (moment: ChristmasMomentSpec) => boolean;
    readonly onTeleportViewer: (x: number, z: number, facing: number) => void;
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

function buildBespokeShots(
    moment: ChristmasMomentSpec,
    wx: number,
    wy: number,
    wz: number,
    ax: number,
    ay: number,
    az: number,
    dropX: number,
    dropY: number,
    dropZ: number,
    shouldSpawnDrop: boolean,
): CinematicShotSpec[] {
    const trackDrop = (startHeight: number): ((shotT: number, out: THREE.Vector3) => void) | undefined =>
        shouldSpawnDrop
            ? (shotT, out) => {
                  out.set(dropX, THREE.MathUtils.lerp(dropY + startHeight, dropY + 0.65, shotT), dropZ);
              }
            : undefined;

    switch (moment.spectacleKind) {
        case 'winterStarAurora':
            // Glass Flats Basin: Ultra-wide mirror shot -> upward aurora-lit face close-up -> grand high-sky aurora sweep -> tilt down to drop
            return [
                {
                    startNorm: 0.0,
                    endNorm: 0.24,
                    fromPos: new THREE.Vector3(wx + 2.2, wy + 1.05, wz + 5.4),
                    toPos: new THREE.Vector3(wx - 1.6, wy + 1.35, wz + 4.4),
                    fromLook: new THREE.Vector3(ax, ay + 6.5, az - 10.0),
                    toLook: new THREE.Vector3(ax, ay + 12.2, az - 12.0),
                    fov: 54,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.24,
                    endNorm: 0.45,
                    fromPos: new THREE.Vector3(wx - 1.35, wy + 0.92, wz - 1.75),
                    toPos: new THREE.Vector3(wx + 0.95, wy + 1.18, wz - 1.85),
                    fromLook: new THREE.Vector3(wx, wy + 1.1, wz),
                    toLook: new THREE.Vector3(wx, wy + 1.28, wz),
                    fov: 34,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.45,
                    endNorm: 0.75,
                    fromPos: new THREE.Vector3(ax - 7.5, ay + 3.2, az + 6.8),
                    toPos: new THREE.Vector3(ax + 7.5, ay + 4.8, az + 5.2),
                    fromLook: new THREE.Vector3(ax - 3.5, ay + 13.8, az - 13.5),
                    toLook: new THREE.Vector3(ax + 3.5, ay + 15.2, az - 13.5),
                    fov: 52,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.75,
                    endNorm: 1.0,
                    fromPos: new THREE.Vector3(dropX + 3.4, dropY + 2.6, dropZ + 4.6),
                    toPos: new THREE.Vector3(dropX + 2.4, dropY + 1.65, dropZ + 3.6),
                    fromLook: new THREE.Vector3(dropX, dropY + 9.5, dropZ - 4.0),
                    toLook: new THREE.Vector3(dropX, dropY + 0.65, dropZ),
                    fov: 44,
                    ease: 'easeOut',
                    getDynamicLook: trackDrop(7.2),
                },
            ];

        case 'yuletideWreaths':
            // Open Shallows: Skimming ultra-low water glide -> warm candlelit shore close-up -> wide orbital sweep of the 5 wreaths -> shore drop track
            return [
                {
                    startNorm: 0.0,
                    endNorm: 0.24,
                    fromPos: new THREE.Vector3(ax + 4.8, ay + 0.55, az + 4.2),
                    toPos: new THREE.Vector3(ax + 2.2, ay + 0.75, az + 2.6),
                    fromLook: new THREE.Vector3(ax, ay + 0.35, az),
                    toLook: new THREE.Vector3(ax - 0.8, ay + 0.42, az - 0.5),
                    fov: 40,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.24,
                    endNorm: 0.46,
                    fromPos: new THREE.Vector3(wx + 1.9, wy + 1.05, wz + 1.6),
                    toPos: new THREE.Vector3(wx + 2.2, wy + 1.32, wz + 0.6),
                    fromLook: new THREE.Vector3(wx, wy + 1.02, wz),
                    toLook: new THREE.Vector3(wx, wy + 1.2, wz),
                    fov: 35,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.46,
                    endNorm: 0.75,
                    fromPos: new THREE.Vector3(ax - 5.2, ay + 2.8, az + 4.8),
                    toPos: new THREE.Vector3(ax + 5.6, ay + 3.2, az - 3.6),
                    fromLook: new THREE.Vector3(ax, ay + 0.35, az),
                    toLook: new THREE.Vector3(ax, ay + 0.45, az),
                    fov: 44,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.75,
                    endNorm: 1.0,
                    fromPos: new THREE.Vector3(dropX + 3.6, dropY + 2.8, dropZ + 3.8),
                    toPos: new THREE.Vector3(dropX + 2.5, dropY + 1.85, dropZ + 2.9),
                    fromLook: new THREE.Vector3(dropX, dropY + 4.8, dropZ),
                    toLook: new THREE.Vector3(dropX, dropY + 0.65, dropZ),
                    fov: 42,
                    ease: 'easeOut',
                    getDynamicLook: trackDrop(5.4),
                },
            ];

        case 'starOverShore':
            // Terrace Meadow Night: Pier silhouette -> side-profile Wanderer gazing up -> dramatic water-to-sky tilt up to towering Star -> shore drop
            return [
                {
                    startNorm: 0.0,
                    endNorm: 0.24,
                    fromPos: new THREE.Vector3(wx - 4.4, wy + 1.15, wz - 3.6),
                    toPos: new THREE.Vector3(wx - 2.6, wy + 1.45, wz - 1.8),
                    fromLook: new THREE.Vector3(ax, ay + 2.2, az),
                    toLook: new THREE.Vector3(ax, ay + 4.8, az),
                    fov: 46,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.24,
                    endNorm: 0.45,
                    fromPos: new THREE.Vector3(wx - 1.85, wy + 0.98, wz + 1.35),
                    toPos: new THREE.Vector3(wx - 1.4, wy + 1.32, wz + 1.95),
                    fromLook: new THREE.Vector3(wx, wy + 1.08, wz),
                    toLook: new THREE.Vector3(wx + 0.2, wy + 1.45, wz + 0.4),
                    fov: 34,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.45,
                    endNorm: 0.75,
                    fromPos: new THREE.Vector3(ax - 5.4, ay + 1.1, az + 5.8),
                    toPos: new THREE.Vector3(ax + 3.6, ay + 3.4, az + 6.4),
                    fromLook: new THREE.Vector3(ax, ay + 1.2, az),
                    toLook: new THREE.Vector3(ax, ay + 8.4, az),
                    fov: 48,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.75,
                    endNorm: 1.0,
                    fromPos: new THREE.Vector3(dropX - 3.4, dropY + 3.6, dropZ + 4.2),
                    toPos: new THREE.Vector3(dropX - 2.4, dropY + 1.9, dropZ + 3.4),
                    fromLook: new THREE.Vector3(dropX, dropY + 5.8, dropZ),
                    toLook: new THREE.Vector3(dropX, dropY + 0.65, dropZ),
                    fov: 42,
                    ease: 'easeOut',
                    getDynamicLook: trackDrop(6.0),
                },
            ];

        case 'hearthGlowPine':
            // Terrace Meadow Golden: Low warm meadow dolly -> over-the-shoulder Wanderer facing pavilion -> spiraling upward fairy-light crane -> drop
            return [
                {
                    startNorm: 0.0,
                    endNorm: 0.24,
                    fromPos: new THREE.Vector3(wx + 4.6, wy + 0.95, wz + 4.8),
                    toPos: new THREE.Vector3(wx + 2.1, wy + 1.55, wz + 2.4),
                    fromLook: new THREE.Vector3(ax, ay + 1.4, az),
                    toLook: new THREE.Vector3(ax, ay + 2.8, az),
                    fov: 42,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.24,
                    endNorm: 0.46,
                    fromPos: new THREE.Vector3(wx + 1.5, wy + 1.15, wz + 1.85),
                    toPos: new THREE.Vector3(wx + 0.85, wy + 1.38, wz + 1.55),
                    fromLook: new THREE.Vector3(wx - 0.3, wy + 1.15, wz - 0.8),
                    toLook: new THREE.Vector3(ax, ay + 2.4, az),
                    fov: 37,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.46,
                    endNorm: 0.75,
                    fromPos: new THREE.Vector3(ax + 4.8, ay + 1.4, az + 4.4),
                    toPos: new THREE.Vector3(ax - 4.6, ay + 5.6, az + 3.2),
                    fromLook: new THREE.Vector3(ax, ay + 1.8, az),
                    toLook: new THREE.Vector3(ax, ay + 4.2, az),
                    fov: 45,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.75,
                    endNorm: 1.0,
                    fromPos: new THREE.Vector3(dropX + 3.5, dropY + 2.5, dropZ + 3.9),
                    toPos: new THREE.Vector3(dropX + 2.6, dropY + 1.75, dropZ + 3.1),
                    fromLook: new THREE.Vector3(dropX, dropY + 4.6, dropZ),
                    toLook: new THREE.Vector3(dropX, dropY + 0.65, dropZ),
                    fov: 41,
                    ease: 'easeOut',
                    getDynamicLook: trackDrop(5.2),
                },
            ];

        case 'forestSnowfall':
            // Coral Isle Woods Dusk: Low forest-floor glide -> front-3/4 snowy shoulder close-up -> high canopy crane-down onto glowing halo -> drop
            return [
                {
                    startNorm: 0.0,
                    endNorm: 0.24,
                    fromPos: new THREE.Vector3(wx - 4.8, wy + 1.25, wz + 5.2),
                    toPos: new THREE.Vector3(wx - 2.2, wy + 1.65, wz + 3.1),
                    fromLook: new THREE.Vector3(ax, ay + 1.8, az),
                    toLook: new THREE.Vector3(ax, ay + 2.4, az),
                    fov: 44,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.24,
                    endNorm: 0.46,
                    fromPos: new THREE.Vector3(wx + 1.35, wy + 1.15, wz - 1.85),
                    toPos: new THREE.Vector3(wx - 0.85, wy + 1.38, wz - 1.95),
                    fromLook: new THREE.Vector3(wx, wy + 1.08, wz),
                    toLook: new THREE.Vector3(wx, wy + 1.25, wz),
                    fov: 35,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.46,
                    endNorm: 0.75,
                    fromPos: new THREE.Vector3(ax + 2.4, ay + 8.4, az + 4.8),
                    toPos: new THREE.Vector3(ax - 2.8, ay + 4.2, az + 5.6),
                    fromLook: new THREE.Vector3(ax, ay + 1.2, az),
                    toLook: new THREE.Vector3(ax, ay + 1.6, az),
                    fov: 46,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.75,
                    endNorm: 1.0,
                    fromPos: new THREE.Vector3(dropX - 3.2, dropY + 2.6, dropZ + 4.0),
                    toPos: new THREE.Vector3(dropX - 2.3, dropY + 1.75, dropZ + 3.2),
                    fromLook: new THREE.Vector3(dropX, dropY + 4.8, dropZ),
                    toLook: new THREE.Vector3(dropX, dropY + 0.65, dropZ),
                    fov: 42,
                    ease: 'easeOut',
                    getDynamicLook: trackDrop(5.4),
                },
            ];

        case 'silentNightBells':
        default: {
            // Old Schoolyard Dusk: Spectral Choir & Candle Procession
            // Shot 1 (0.00–0.24): Low courtyard approach framing the glowing semicircle of 5 spirits beside the pavilion
            // Shot 2 (0.24–0.45): Warm close-up of the Wanderer pausing in wonder
            // Shot 3 (0.45–0.75): Graceful low-to-high semicircular arc behind & across the 5 spirits raising candles under expanding golden bell rings
            // Shot 4 (0.75–1.00): Smooth return pan tracking the glittering sky-drop landing in the schoolyard
            const arcStartAngle = Math.PI * 1.05;
            const arcEndAngle = Math.PI * 1.95;
            const arcStartRadius = 4.4;
            const arcEndRadius = 5.4;
            return [
                {
                    startNorm: 0.0,
                    endNorm: 0.24,
                    fromPos: new THREE.Vector3(wx + 3.8, wy + 1.05, wz + 3.6),
                    toPos: new THREE.Vector3(wx + 1.5, wy + 1.35, wz + 1.4),
                    fromLook: new THREE.Vector3(ax, ay + 1.15, az),
                    toLook: new THREE.Vector3(ax, ay + 1.65, az),
                    fov: 43,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.24,
                    endNorm: 0.45,
                    fromPos: new THREE.Vector3(wx - 1.45, wy + 1.05, wz - 1.65),
                    toPos: new THREE.Vector3(wx + 1.05, wy + 1.26, wz - 1.8),
                    fromLook: new THREE.Vector3(wx, wy + 1.08, wz),
                    toLook: new THREE.Vector3(wx, wy + 1.28, wz),
                    fov: 35,
                    ease: 'smooth',
                },
                {
                    startNorm: 0.45,
                    endNorm: 0.75,
                    fromPos: new THREE.Vector3(
                        ax + Math.cos(arcStartAngle) * arcStartRadius,
                        ay + 1.45,
                        az + Math.sin(arcStartAngle) * arcStartRadius,
                    ),
                    toPos: new THREE.Vector3(
                        ax + Math.cos(arcEndAngle) * arcEndRadius,
                        ay + 5.1,
                        az + Math.sin(arcEndAngle) * arcEndRadius,
                    ),
                    fromLook: new THREE.Vector3(ax, ay + 1.45, az),
                    toLook: new THREE.Vector3(ax, ay + 3.45, az),
                    fov: 47,
                    ease: 'smooth',
                    getDynamicPos: (shotT, out) => {
                        const angle = THREE.MathUtils.lerp(arcStartAngle, arcEndAngle, shotT);
                        const radius = THREE.MathUtils.lerp(arcStartRadius, arcEndRadius, shotT);
                        const height = THREE.MathUtils.lerp(ay + 1.45, ay + 5.1, shotT);
                        out.set(
                            ax + Math.cos(angle) * radius,
                            height,
                            az + Math.sin(angle) * radius,
                        );
                    },
                },
                {
                    startNorm: 0.75,
                    endNorm: 1.0,
                    fromPos: new THREE.Vector3(dropX + 3.4, dropY + 3.1, dropZ + 4.2),
                    toPos: new THREE.Vector3(dropX + 2.4, dropY + 1.85, dropZ + 3.2),
                    fromLook: new THREE.Vector3(dropX, dropY + 5.0, dropZ),
                    toLook: new THREE.Vector3(dropX, dropY + 0.65, dropZ),
                    fov: 42,
                    ease: 'easeOut',
                    getDynamicLook: trackDrop(5.4),
                },
            ];
        }
    }
}

/**
 * Orchestrates synced Christmas Rare Moments across all islands:
 * - 30-second lead-in banner via deterministic UTC-synced diurnal schedule
 * - Teleports the Wanderer to a verified scenic viewerSpot facing the spectacle
 * - 18–19s bespoke 4-shot cinematic montage (no skip button; Jump detaches camera only)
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
    private lastTideY = 0;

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
        tideY = 0,
    ): void {
        this.lastTideY = tideY;

        if (isChristmasSeasonActive()) {
            const scheduled = evaluateChristmasSchedule(cycleSeconds);
            if (scheduled) {
                const alreadyCompleted =
                    this.callbacks.isMomentCompleted?.(scheduled.moment) ?? false;
                if (
                    !alreadyCompleted &&
                    scheduled.state === 'leadIn' &&
                    canTriggerCinematic &&
                    !this.announcedKeys.has(scheduled.key)
                ) {
                    this.announcedKeys.add(scheduled.key);
                    this.callbacks.onLeadIn(scheduled.moment, currentZoneId === scheduled.moment.zoneId);
                } else if (
                    !alreadyCompleted &&
                    scheduled.state === 'active' &&
                    scheduled.deltaSec < scheduled.moment.durationSec * 0.65 &&
                    currentZoneId === scheduled.moment.zoneId &&
                    canTriggerCinematic &&
                    !this.triggeredKeys.has(scheduled.key)
                ) {
                    this.triggeredKeys.add(scheduled.key);
                    this.launchMoment(scheduled.moment, wandererPos, sampleGroundY);
                }
            }
        }

        if (this.activeSpectacle) {
            const sp = this.activeSpectacle;
            sp.elapsed += dt;
            const fadeIn = Math.min(1, sp.elapsed / 2.2);
            const fadeOut = Math.min(1, Math.max(0, (sp.totalDuration - sp.elapsed) / 2.8));
            const intensity = Math.min(fadeIn, fadeOut);
            const cutsceneProgress = this.cinematic.isPlaying ? this.cinematic.progress : 0.7;
            sp.rig.update(dt, elapsedTime, intensity, tideY, cutsceneProgress);
            if (sp.elapsed >= sp.totalDuration) {
                this.clearSpectacle();
            }
        }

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

        // Teleport the Wanderer to the verified scenic viewing spot facing the spectacle
        this.callbacks.onTeleportViewer(
            moment.viewerSpot.x,
            moment.viewerSpot.z,
            moment.viewerSpot.facing,
        );

        const wx = moment.viewerSpot.x;
        const wz = moment.viewerSpot.z;
        const rawWy = sampleGroundY(wx, wz);
        const wy =
            moment.spectacleKind === 'yuletideWreaths'
                ? Math.max(rawWy, this.lastTideY + 0.03)
                : rawWy;
        // Keep wandererPos synced for immediate frame-0 camera framing
        wandererPos.set(wx, wy, wz);

        const ax = moment.anchor.x;
        const az = moment.anchor.z;
        const ay = moment.spectacleKind === 'yuletideWreaths' ? 0.0 : sampleGroundY(ax, az);
        const shotAnchorY = moment.spectacleKind === 'yuletideWreaths' ? this.lastTideY : ay;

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

        // Place sky-drop 1.6m along facing so it lands cleanly on reachable ground/pier/water-surface
        const dirX = Math.sin(moment.viewerSpot.facing);
        const dirZ = Math.cos(moment.viewerSpot.facing);
        const dropX = wx + dirX * 1.6;
        const dropZ = wz + dirZ * 1.6;
        const rawDropY = sampleGroundY(dropX, dropZ);
        const dropGroundY =
            moment.spectacleKind === 'yuletideWreaths'
                ? Math.max(rawDropY, this.lastTideY + 0.03)
                : rawDropY;

        const shouldSpawnDrop = !this.callbacks.isRewardOwned(moment.reward.id);
        let dropSpawned = false;

        const shots = buildBespokeShots(
            moment,
            wx,
            wy,
            wz,
            ax,
            shotAnchorY,
            az,
            dropX,
            dropGroundY,
            dropZ,
            shouldSpawnDrop,
        );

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

    public emitDynamicLights(sink: DynamicLightSink): void {
        this.activeSpectacle?.rig.emitDynamicLights(sink);
        this.activeDrop?.drop.emitDynamicLights(sink);
    }

    public dispose(): void {
        this.onZoneUnload();
    }
}
