import * as THREE from 'three';

export type WandererCinematicPose = 'blessing';

export type CinematicShotEase = 'smooth' | 'linear' | 'easeOut';

export interface CinematicShotSpec {
    /** Normalized [0..1] start time of this shot. */
    readonly startNorm: number;
    /** Normalized [0..1] end time of this shot. */
    readonly endNorm: number;
    readonly fromPos: THREE.Vector3;
    readonly toPos: THREE.Vector3;
    readonly fromLook: THREE.Vector3;
    readonly toLook: THREE.Vector3;
    readonly fov?: number;
    readonly ease?: CinematicShotEase;
    /** Optional dynamic camera position override (called with local shot progress [0..1]). */
    readonly getDynamicPos?: (shotT: number, out: THREE.Vector3) => void;
    /** Optional dynamic look-at target (e.g. tracking a falling CosmeticSkyDrop). */
    readonly getDynamicLook?: (shotT: number, out: THREE.Vector3) => void;
}

export interface CinematicCameraSpec {
    /** World anchor to orbit/frame. Defaults to the Wanderer's live position. */
    readonly anchor?: THREE.Vector3;
    readonly lookAtOffsetY?: number;
    readonly distance?: number;
    /** Starting horizontal orbit angle (radians) around anchor. */
    readonly startAngle?: number;
    /** Total horizontal orbit sweep (radians) across the sequence. */
    readonly orbitDelta?: number;
    readonly startHeight?: number;
    readonly peakHeight?: number;
    readonly fov?: number;
    readonly blendIn?: number;
    readonly blendOut?: number;
}

export interface CinematicSequenceSpec {
    readonly duration: number;
    /** Normalized [0..1] moment when onPeak fires (default 0.52). */
    readonly peakTime?: number;
    readonly camera?: CinematicCameraSpec;
    /** Optional multi-shot camera montage. Takes precedence over single-orbit `camera` framing. */
    readonly shots?: readonly CinematicShotSpec[];
    readonly playerPose?: WandererCinematicPose;
    readonly hideHud?: boolean;
    readonly skippable?: boolean;
    /** If true, pressing Jump detaches only the camera while the sequence & spectacle finish. */
    readonly jumpDetachesCamera?: boolean;
    readonly onStart?: () => void;
    readonly onUpdate?: (progress: number, dt: number) => void;
    readonly onPeak?: () => void;
    readonly onCameraDetach?: () => void;
    readonly onComplete?: () => void;
}

export interface ActiveCinematicPose {
    readonly pose: WandererCinematicPose;
    readonly progress: number;
    readonly peakTime: number;
}

const CAMERA_DETACH_FADE_SEC = 0.55;

function smoothstep01(t: number): number {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
}

function applyShotEase(t: number, ease: CinematicShotEase = 'smooth'): number {
    const x = Math.max(0, Math.min(1, t));
    if (ease === 'linear') return x;
    if (ease === 'easeOut') return 1 - (1 - x) * (1 - x);
    return x * x * (3 - 2 * x);
}

/**
 * Lightweight declarative sequence runner for short interactive cutscenes
 * (ability blessings, shrine awakenings, spirit encounters, and multi-shot seasonal moments).
 * Blends smoothly from the isometric camera into a 3D perspective framing and back.
 */
export class CinematicDirector {
    private current: CinematicSequenceSpec | null = null;
    private elapsed = 0;
    private peakFired = false;
    private cameraDetached = false;
    private detachStartBlend = 0;
    private detachElapsed = 0;

    private readonly heroPos = new THREE.Vector3();
    private readonly heroLook = new THREE.Vector3();
    private readonly blendedLook = new THREE.Vector3();
    private readonly lastCameraPos = new THREE.Vector3();
    private readonly lastCameraLook = new THREE.Vector3();
    private lastCameraFov = 42;

    public get isPlaying(): boolean {
        return this.current !== null;
    }

    public get isCameraDetached(): boolean {
        return this.cameraDetached;
    }

    public get canJumpDetachCamera(): boolean {
        return Boolean(this.current?.jumpDetachesCamera && !this.cameraDetached);
    }

    /** True while the cutscene owns player input & movement (false once camera is detached). */
    public get isBlockingInput(): boolean {
        return this.current !== null && !this.cameraDetached;
    }

    public get shouldHideHud(): boolean {
        return Boolean(this.current && !this.cameraDetached && this.current.hideHud !== false);
    }

    public get isSkippable(): boolean {
        return Boolean(this.current && this.current.skippable !== false);
    }

    public get progress(): number {
        if (!this.current || this.current.duration <= 0) return 0;
        return Math.max(0, Math.min(1, this.elapsed / this.current.duration));
    }

    public get activePose(): ActiveCinematicPose | null {
        if (!this.current?.playerPose || this.cameraDetached) return null;
        return {
            pose: this.current.playerPose,
            progress: this.progress,
            peakTime: this.current.peakTime ?? 0.52,
        };
    }

    public play(spec: CinematicSequenceSpec): void {
        if (this.current) {
            this.finishActive();
        }
        this.current = spec;
        this.elapsed = 0;
        this.peakFired = false;
        this.cameraDetached = false;
        this.detachStartBlend = 0;
        this.detachElapsed = 0;
        spec.onStart?.();
    }

    /**
     * Releases camera & player control back to normal gameplay while keeping the
     * cutscene timeline, spectacle, and sky-drop running to completion.
     */
    public detachCamera(): boolean {
        if (!this.current || !this.current.jumpDetachesCamera || this.cameraDetached) {
            return false;
        }
        this.detachStartBlend = this.getRawCameraBlend();
        this.detachElapsed = 0;
        this.cameraDetached = true;
        this.current.onCameraDetach?.();
        return true;
    }

    public skip(): boolean {
        if (!this.current || this.current.skippable === false) return false;
        this.finishActive();
        return true;
    }

    public cancel(): void {
        this.current = null;
        this.elapsed = 0;
        this.peakFired = false;
        this.cameraDetached = false;
        this.detachStartBlend = 0;
        this.detachElapsed = 0;
    }

    public update(dt: number): void {
        const spec = this.current;
        if (!spec) return;

        this.elapsed += dt;
        if (this.cameraDetached && this.detachElapsed < CAMERA_DETACH_FADE_SEC) {
            this.detachElapsed += dt;
        }

        const duration = Math.max(0.05, spec.duration);
        const norm = Math.min(1, this.elapsed / duration);
        const peakTime = spec.peakTime ?? 0.52;

        spec.onUpdate?.(norm, dt);

        if (!this.peakFired && norm >= peakTime) {
            this.peakFired = true;
            spec.onPeak?.();
        }

        if (this.elapsed >= duration) {
            this.finishActive();
        }
    }

    private getRawCameraBlend(): number {
        const spec = this.current;
        if (!spec) return 0;
        const duration = Math.max(0.05, spec.duration);
        const blendIn = Math.max(0.15, spec.camera?.blendIn ?? 0.95);
        const blendOut = Math.max(0.15, spec.camera?.blendOut ?? 1.05);

        const inT = smoothstep01(this.elapsed / blendIn);
        const outT = smoothstep01((duration - this.elapsed) / blendOut);
        return Math.min(inT, outT);
    }

    public getCameraBlend(): number {
        if (!this.current) return 0;
        if (this.cameraDetached) {
            const fadeT = smoothstep01(this.detachElapsed / CAMERA_DETACH_FADE_SEC);
            return this.detachStartBlend * (1 - fadeT);
        }
        return this.getRawCameraBlend();
    }

    public getHeroCameraPose(
        fallbackAnchor: THREE.Vector3,
        outPos: THREE.Vector3,
        outLook: THREE.Vector3,
    ): { readonly fov: number; readonly blend: number } | null {
        const spec = this.current;
        if (!spec) return null;
        const blend = this.getCameraBlend();
        if (blend <= 0.002) return null;

        if (this.cameraDetached) {
            outPos.copy(this.lastCameraPos);
            outLook.copy(this.lastCameraLook);
            return { fov: this.lastCameraFov, blend };
        }

        const p = this.progress;
        let fov = spec.camera?.fov ?? 42;

        if (spec.shots && spec.shots.length > 0) {
            let activeShot = spec.shots[spec.shots.length - 1]!;
            for (const shot of spec.shots) {
                if (p >= shot.startNorm && p <= shot.endNorm) {
                    activeShot = shot;
                    break;
                }
            }
            const span = Math.max(0.0001, activeShot.endNorm - activeShot.startNorm);
            const rawT = Math.max(0, Math.min(1, (p - activeShot.startNorm) / span));
            const easedT = applyShotEase(rawT, activeShot.ease ?? 'smooth');

            if (activeShot.getDynamicPos) {
                activeShot.getDynamicPos(easedT, outPos);
            } else {
                outPos.lerpVectors(activeShot.fromPos, activeShot.toPos, easedT);
            }

            if (activeShot.getDynamicLook) {
                activeShot.getDynamicLook(easedT, outLook);
            } else {
                outLook.lerpVectors(activeShot.fromLook, activeShot.toLook, easedT);
            }

            fov = activeShot.fov ?? fov;
        } else {
            const cam = spec.camera ?? {};
            const anchor = cam.anchor ?? fallbackAnchor;
            const orbitEase = smoothstep01(p);
            const angle = (cam.startAngle ?? 0.6) + (cam.orbitDelta ?? 0.62) * orbitEase;
            const dist = cam.distance ?? 4.2;
            const lift = Math.sin(p * Math.PI);
            const height = THREE.MathUtils.lerp(cam.startHeight ?? 1.55, cam.peakHeight ?? 1.95, lift);
            const lookY = anchor.y + (cam.lookAtOffsetY ?? 1.05) + lift * 0.18;

            outPos.set(
                anchor.x + Math.sin(angle) * dist,
                anchor.y + height,
                anchor.z + Math.cos(angle) * dist,
            );
            outLook.set(anchor.x, lookY, anchor.z);
        }

        this.lastCameraPos.copy(outPos);
        this.lastCameraLook.copy(outLook);
        this.lastCameraFov = fov;
        return { fov, blend };
    }

    public applyCamera(
        perspCamera: THREE.PerspectiveCamera,
        isoPerspPos: THREE.Vector3,
        isoLookAt: THREE.Vector3,
        isoMatchFov: number,
        fallbackAnchor: THREE.Vector3,
    ): boolean {
        const pose = this.getHeroCameraPose(fallbackAnchor, this.heroPos, this.heroLook);
        if (!pose) return false;

        perspCamera.fov = THREE.MathUtils.lerp(isoMatchFov, pose.fov, pose.blend);
        perspCamera.updateProjectionMatrix();
        perspCamera.position.lerpVectors(isoPerspPos, this.heroPos, pose.blend);
        this.blendedLook.lerpVectors(isoLookAt, this.heroLook, pose.blend);
        perspCamera.lookAt(this.blendedLook);
        return true;
    }

    private finishActive(): void {
        const spec = this.current;
        if (!spec) return;
        this.current = null;
        this.elapsed = 0;
        this.cameraDetached = false;
        this.detachStartBlend = 0;
        this.detachElapsed = 0;
        const shouldFirePeak = !this.peakFired;
        this.peakFired = true;
        if (shouldFirePeak) spec.onPeak?.();
        spec.onComplete?.();
    }
}
