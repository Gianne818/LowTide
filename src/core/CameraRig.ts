import * as THREE from 'three';
import { GameStore } from './GameStore';

export class CameraRig {
    readonly camera: THREE.OrthographicCamera;
    readonly fixedTarget = new THREE.Vector3(-1.35, 0.55, 1.55);
    readonly currentTarget = new THREE.Vector3(-1.35, 0.55, 1.55);

    readonly baseYaw = 0.24;
    private readonly camDist = 34;
    private readonly camHeight = 25.5;
    private frustumSize: number;

    constructor(private store: GameStore) {
        this.frustumSize = this.computeFrustumSize();
        const aspect = window.innerWidth / Math.max(1, window.innerHeight);
        this.camera = new THREE.OrthographicCamera(
            (-this.frustumSize * aspect) / 2,
            (this.frustumSize * aspect) / 2,
            this.frustumSize / 2,
            -this.frustumSize / 2,
            0.5,
            140
        );
        this.applyTransform();
    }

    setFixedTarget(x: number, y: number, z: number): void {
        this.fixedTarget.set(x, y, z);
        this.currentTarget.set(x, y, z);
        this.applyTransform();
    }

    get currentYaw(): number {
        return this.baseYaw + this.store.orbitYawOffset;
    }

    resize(width: number, height: number): void {
        const aspect = width / Math.max(1, height);
        this.frustumSize = this.computeFrustumSize();
        this.camera.left = (-this.frustumSize * aspect) / 2;
        this.camera.right = (this.frustumSize * aspect) / 2;
        this.camera.top = this.frustumSize / 2;
        this.camera.bottom = -this.frustumSize / 2;
        this.camera.updateProjectionMatrix();
    }

    update(dt: number, playerPos: THREE.Vector3, isSitting: boolean): void {
        const desiredTarget = this.store.followCamera
            ? new THREE.Vector3(playerPos.x, playerPos.y + 0.45, playerPos.z)
            : this.fixedTarget;

        this.currentTarget.lerp(desiredTarget, Math.min(1, dt * 4.0));
        this.store.orbitYawOffset = THREE.MathUtils.lerp(
            this.store.orbitYawOffset,
            this.store.targetOrbitYaw,
            Math.min(1, dt * 6.0)
        );

        const sitZoomFactor = isSitting ? 0.9 : 1.0;
        this.store.cameraZoom = THREE.MathUtils.lerp(
            this.store.cameraZoom,
            this.store.targetZoom * sitZoomFactor,
            Math.min(1, dt * 5.0)
        );

        this.camera.zoom = this.store.cameraZoom;
        this.camera.updateProjectionMatrix();
        this.applyTransform();
    }

    private computeFrustumSize(): number {
        const aspect = window.innerWidth / Math.max(1, window.innerHeight);
        if (aspect < 0.85) return 22.0;
        if (aspect < 1.25) return 18.0;
        return 15.6;
    }

    private applyTransform(): void {
        const yaw = this.currentYaw;
        this.camera.position.set(
            this.currentTarget.x + Math.sin(yaw) * this.camDist,
            this.currentTarget.y + this.camHeight,
            this.currentTarget.z + Math.cos(yaw) * this.camDist
        );
        this.camera.lookAt(this.currentTarget);
    }
}