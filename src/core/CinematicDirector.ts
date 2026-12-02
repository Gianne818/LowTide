import * as THREE from 'three';

export type WandererCinematicPose = 'blessing';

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
    readonly playerPose?: WandererCinematicPose;
    readonly hideHud?: boolean;
    readonly skippable?: boolean;
    readonly onStart?: () => void;
    readonly onPeak?: () => void;
    readonly onComplete?: () => void;
}

export interface ActiveCinematicPose {
    readonly pose: WandererCinematicPose;
    readonly progress: number;
    readonly peakTime: number;
}

function smoothstep01(t: number): number {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
}

/**
 * Lightweight declarative sequence runner for short interactive cutscenes
 * (ability blessings, shrine awakenings, spirit encounters).
 * Blends smoothly from the isometric camera into a 3D perspective framing and back.
 */
export class CinematicDirector {
    private current: CinematicSequenceSpec | null = null;
    private elapsed = 0;
    private peakFired = false;

    private readonly heroPos = new THREE.Vector3();
    private readonly heroLook = new THREE.Vector3();
    private readonly blendedLook = new THREE.Vector3();

    public get isPlaying(): boolean {
        return this.current !== null;
    }

    public get shouldHideHud(): boolean {
        return Boolean(this.current && this.current.hideHud !== false);
    }

    public get isSkippable(): boolean {
        return Boolean(this.current && this.current.skippable !== false);
    }

    public get progress(): number {
        if (!this.current || this.current.duration <= 0) return 0;
        return Math.max(0, Math.min(1, this.elapsed / this.current.duration));
    }

    public get activePose(): ActiveCinematicPose | null {
        if (!this.current?.playerPose) return null;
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
        spec.onStart?.();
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
    }

    public update(dt: number): void {
        const spec = this.current;
        if (!spec) return;

        this.elapsed += dt;
        const duration = Math.max(0.05, spec.duration);
        const norm = Math.min(1, this.elapsed / duration);
        const peakTime = spec.peakTime ?? 0.52;

        if (!this.peakFired && norm >= peakTime) {
            this.peakFired = true;
            spec.onPeak?.();
        }

        if (this.elapsed >= duration) {
            this.finishActive();
        }
    }

    public getCameraBlend(): number {
        const spec = this.current;
        if (!spec) return 0;
        const duration = Math.max(0.05, spec.duration);
        const blendIn = Math.max(0.15, spec.camera?.blendIn ?? 0.95);
        const blendOut = Math.max(0.15, spec.camera?.blendOut ?? 1.05);

        const inT = smoothstep01(this.elapsed / blendIn);
        const outT = smoothstep01((duration - this.elapsed) / blendOut);
        return Math.min(inT, outT);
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

        const cam = spec.camera ?? {};
        const anchor = cam.anchor ?? fallbackAnchor;
        const p = this.progress;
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
        return { fov: cam.fov ?? 42, blend };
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
        const shouldFirePeak = !this.peakFired;
        this.peakFired = true;
        if (shouldFirePeak) spec.onPeak?.();
        spec.onComplete?.();
    }
}
