import * as THREE from 'three';
import { buildWaterHaloTexture } from './wandererAssets';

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

export class WandererEffects {
    private readonly scene: THREE.Scene;
    private readonly waypointRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    private readonly waterHaloMesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
    private readonly waterHaloTex: THREE.CanvasTexture;

    private readonly trailGeo: THREE.BufferGeometry;
    private readonly trailMat: THREE.PointsMaterial;
    private readonly trailPoints: THREE.Points;
    private readonly trailMotes: SlipstreamMote[] = [];
    private nextTrailIdx = 0;
    private trailEmitTimer = 0;

    private readonly baseHaloColor = new THREE.Color(0xffffff);
    private readonly boostHaloColor = new THREE.Color(0x88dcff);
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(scene: THREE.Scene, characterGroup: THREE.Group) {
        this.scene = scene;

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
        characterGroup.add(this.waterHaloMesh);

        // Slipstream sparkle trail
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

        // Destination waypoint ring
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

        this.geos.push(haloGeo, this.trailGeo, ringGeo);
        this.mats.push(haloMat, this.trailMat, ringMat);

        this.scene.add(this.waypointRing, this.trailPoints);
    }

    public showWaypoint(x: number, y: number, z: number): void {
        this.waypointRing.position.set(x, y, z);
        this.waypointRing.material.opacity = 0.72;
    }

    public hideWaypoint(): void {
        this.waypointRing.material.opacity = 0;
    }

    public fadeWaypoint(dt: number): void {
        if (this.waypointRing.material.opacity > 0) {
            this.waypointRing.material.opacity = Math.max(
                0,
                this.waypointRing.material.opacity - dt * 0.9,
            );
        }
    }

    public updateWaterHalo(dt: number, elapsedTime: number, show: boolean, currentBoost: number): void {
        const targetOpacity = show ? 0.68 + currentBoost * 0.28 : 0.0;
        this.waterHaloMesh.material.opacity = THREE.MathUtils.lerp(
            this.waterHaloMesh.material.opacity,
            targetOpacity,
            Math.min(1, dt * (show ? 6.0 : 10.0)),
        );
        this.waterHaloMesh.material.color
            .copy(this.baseHaloColor)
            .lerp(this.boostHaloColor, currentBoost);

        if (this.waterHaloMesh.material.opacity > 0.01) {
            const pulse =
                1.0 +
                currentBoost * 0.32 +
                Math.sin(elapsedTime * (2.6 + currentBoost * 3.0)) * 0.05;
            this.waterHaloMesh.scale.setScalar(pulse);
        }
    }

    public resetTrailMotes(): void {
        const pos = this.trailGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < TRAIL_MOTE_COUNT; i++) {
            this.trailMotes[i]!.age = 99;
            pos.setXYZ(i, 0, -999, 0);
        }
        pos.needsUpdate = true;
        this.trailMat.opacity = 0;
    }

    private emitTrailMote(
        originX: number,
        originY: number,
        originZ: number,
        flowX: number,
        flowZ: number,
    ): void {
        const m = this.trailMotes[this.nextTrailIdx]!;
        this.nextTrailIdx = (this.nextTrailIdx + 1) % TRAIL_MOTE_COUNT;
        const spread = 0.28;
        m.x = originX + (Math.random() - 0.5) * spread;
        m.y = originY + 0.08 + Math.random() * 0.22;
        m.z = originZ + (Math.random() - 0.5) * spread;
        m.vx = -flowX * 0.45 + (Math.random() - 0.5) * 0.25;
        m.vy = 0.35 + Math.random() * 0.35;
        m.vz = -flowZ * 0.45 + (Math.random() - 0.5) * 0.25;
        m.age = 0;
        m.maxAge = 0.55 + Math.random() * 0.35;
    }

    public updateTrailMotes(
        dt: number,
        active: boolean,
        originX: number,
        originY: number,
        originZ: number,
        flowX: number,
        flowZ: number,
    ): void {
        if (active) {
            this.trailEmitTimer -= dt;
            if (this.trailEmitTimer <= 0) {
                this.trailEmitTimer = 0.045;
                this.emitTrailMote(originX, originY, originZ, flowX, flowZ);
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

    public dispose(): void {
        this.scene.remove(this.waypointRing, this.trailPoints);
        this.waterHaloTex.dispose();
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
