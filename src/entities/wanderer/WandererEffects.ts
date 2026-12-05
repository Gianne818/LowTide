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
const BLESSING_MOTE_COUNT = 24;
const GLIDE_MOTE_COUNT = 14;

export class WandererEffects {
    private readonly scene: THREE.Scene;
    private readonly waypointRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    private readonly waterHaloMesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
    private readonly waterHaloTex: THREE.CanvasTexture;
    private readonly blessingRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    private readonly blessingGeo: THREE.BufferGeometry;
    private readonly blessingMat: THREE.PointsMaterial;
    private readonly blessingPoints: THREE.Points;
    private readonly blessingMoteAngles: Float32Array;
    private readonly blessingMotePhases: Float32Array;
    private readonly blessingGold = new THREE.Color(0xffe29c);
    private readonly blessingTeal = new THREE.Color(0x8ef2ea);

    private readonly trailGeo: THREE.BufferGeometry;
    private readonly trailMat: THREE.PointsMaterial;
    private readonly trailPoints: THREE.Points;
    private readonly trailMotes: SlipstreamMote[] = [];
    private nextTrailIdx = 0;
    private trailEmitTimer = 0;

    private readonly baseHaloColor = new THREE.Color(0xffffff);
    private readonly boostHaloColor = new THREE.Color(0x88dcff);
    private readonly glideRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
    private readonly glideMotes: THREE.InstancedMesh;
    private readonly glideMoteMat: THREE.MeshBasicMaterial;
    private readonly glideDummy = new THREE.Object3D();
    private glideBlend = 0;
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
            forceSinglePass: true,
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
            forceSinglePass: true,
            depthWrite: false,
        });
        this.waypointRing = new THREE.Mesh(ringGeo, ringMat);
        this.waypointRing.rotation.x = -Math.PI / 2;
        this.waypointRing.renderOrder = 3;

        // Blessing burst ring & rising light motes
        const blessRingGeo = new THREE.RingGeometry(0.45, 0.62, 40);
        const blessRingMat = new THREE.MeshBasicMaterial({
            color: 0xffe29c,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
            forceSinglePass: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.blessingRing = new THREE.Mesh(blessRingGeo, blessRingMat);
        this.blessingRing.rotation.x = -Math.PI / 2;
        this.blessingRing.renderOrder = 4;

        this.blessingGeo = new THREE.BufferGeometry();
        const blessPos = new Float32Array(BLESSING_MOTE_COUNT * 3);
        this.blessingMoteAngles = new Float32Array(BLESSING_MOTE_COUNT);
        this.blessingMotePhases = new Float32Array(BLESSING_MOTE_COUNT);
        for (let i = 0; i < BLESSING_MOTE_COUNT; i++) {
            blessPos[i * 3 + 1] = -999;
            this.blessingMoteAngles[i] = (i / BLESSING_MOTE_COUNT) * Math.PI * 2;
            this.blessingMotePhases[i] = (i * 0.37) % 1;
        }
        this.blessingGeo.setAttribute('position', new THREE.BufferAttribute(blessPos, 3));
        this.blessingMat = new THREE.PointsMaterial({
            color: 0xbefaf0,
            size: 0.22,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.blessingPoints = new THREE.Points(this.blessingGeo, this.blessingMat);
        this.blessingPoints.frustumCulled = false;
        this.blessingPoints.renderOrder = 5;

        this.geos.push(haloGeo, this.trailGeo, ringGeo, blessRingGeo, this.blessingGeo);
        this.mats.push(haloMat, this.trailMat, ringMat, blessRingMat, this.blessingMat);

        this.scene.add(this.waypointRing, this.trailPoints, this.blessingRing, this.blessingPoints);

        // Lunar Glide under-foot ring & pre-allocated InstancedMesh star-motes
        const glideRingGeo = new THREE.RingGeometry(0.34, 0.42, 36);
        glideRingGeo.rotateX(-Math.PI / 2);
        const glideRingMat = new THREE.MeshBasicMaterial({
            color: 0x9cecff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.glideRing = new THREE.Mesh(glideRingGeo, glideRingMat);
        this.glideRing.position.y = 0.045;
        this.glideRing.visible = true;
        this.glideRing.renderOrder = 3;
        characterGroup.add(this.glideRing);

        const glideMoteGeo = new THREE.OctahedronGeometry(0.036, 0);
        this.glideMoteMat = new THREE.MeshBasicMaterial({
            color: 0xcff6ff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.glideMotes = new THREE.InstancedMesh(glideMoteGeo, this.glideMoteMat, GLIDE_MOTE_COUNT);
        this.glideMotes.visible = true;
        this.glideMotes.frustumCulled = false;
        this.glideDummy.scale.setScalar(0);
        this.glideDummy.updateMatrix();
        for (let i = 0; i < GLIDE_MOTE_COUNT; i++) {
            this.glideMotes.setMatrixAt(i, this.glideDummy.matrix);
        }
        this.glideMotes.instanceMatrix.needsUpdate = true;
        scene.add(this.glideMotes);
        this.geos.push(glideRingGeo, glideMoteGeo);
        this.mats.push(glideRingMat, this.glideMoteMat);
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

    public updateBlessingAura(
        dt: number,
        elapsedTime: number,
        active: boolean,
        progress: number,
        peakTime: number,
        originX: number,
        originY: number,
        originZ: number,
    ): void {
        const ringMat = this.blessingRing.material;
        if (active) {
            const p = Math.max(0, Math.min(1, progress));
            const lift = Math.sin(p * Math.PI);
            const postPeak = Math.max(0, (p - peakTime) / Math.max(0.05, 1 - peakTime));
            const ringScale = 0.75 + lift * 0.65 + postPeak * 2.5;
            const ringAlpha = p < peakTime ? lift * 0.55 : Math.max(0, (1 - postPeak) * 0.85);

            this.blessingRing.position.set(originX, originY + 0.06, originZ);
            this.blessingRing.scale.setScalar(ringScale);
            ringMat.color.copy(this.blessingGold).lerp(this.blessingTeal, Math.min(1, postPeak * 1.4));
            ringMat.opacity = ringAlpha;

            const pos = this.blessingGeo.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < BLESSING_MOTE_COUNT; i++) {
                const cycle = (this.blessingMotePhases[i]! + elapsedTime * 0.55) % 1;
                const ang = this.blessingMoteAngles[i]! + elapsedTime * 1.35 + cycle * 2.1;
                const rad = 0.42 + Math.sin(cycle * Math.PI) * 0.45 + postPeak * 0.55;
                pos.setXYZ(
                    i,
                    originX + Math.cos(ang) * rad,
                    originY + 0.12 + cycle * 1.85,
                    originZ + Math.sin(ang) * rad,
                );
            }
            pos.needsUpdate = true;
            this.blessingMat.color.copy(this.blessingTeal).lerp(this.blessingGold, 0.35 + lift * 0.35);
            this.blessingMat.opacity = THREE.MathUtils.lerp(
                this.blessingMat.opacity,
                Math.min(0.92, lift * 1.05),
                Math.min(1, dt * 8),
            );
        } else {
            ringMat.opacity = THREE.MathUtils.lerp(ringMat.opacity, 0, Math.min(1, dt * 7));
            this.blessingMat.opacity = THREE.MathUtils.lerp(this.blessingMat.opacity, 0, Math.min(1, dt * 6));
        }
    }

    public setLunarGlideActive(
        active: boolean,
        dt: number,
        elapsedTime: number,
        originX: number,
        originY: number,
        originZ: number,
    ): void {
        const target = active ? 1 : 0;
        this.glideBlend = THREE.MathUtils.lerp(this.glideBlend, target, Math.min(1, dt * 6));
        if (!active && this.glideBlend < 0.005) this.glideBlend = 0;

        const shimmer = 0.88 + 0.12 * Math.sin(elapsedTime * 3.6);
        this.glideRing.material.opacity = this.glideBlend * 0.48 * shimmer;
        this.glideRing.scale.setScalar(
            this.glideBlend > 0.01 ? (0.94 + Math.sin(elapsedTime * 2.8) * 0.06) * this.glideBlend : 0.001,
        );
        this.glideRing.rotation.set(0, elapsedTime * 0.85, 0);
        this.glideMoteMat.opacity = this.glideBlend * 0.85;

        for (let i = 0; i < GLIDE_MOTE_COUNT; i++) {
            if (this.glideBlend <= 0.01) {
                this.glideDummy.scale.setScalar(0);
                this.glideDummy.updateMatrix();
                this.glideMotes.setMatrixAt(i, this.glideDummy.matrix);
                continue;
            }
            const cycle = (elapsedTime * 0.65 + i / GLIDE_MOTE_COUNT) % 1;
            const ang = (i / GLIDE_MOTE_COUNT) * Math.PI * 2 + elapsedTime * 1.4;
            const r = 0.38 + Math.sin(cycle * Math.PI) * 0.22;
            const y = originY + 0.06 + cycle * 0.68;
            this.glideDummy.position.set(originX + Math.cos(ang) * r, y, originZ + Math.sin(ang) * r);
            this.glideDummy.rotation.set(elapsedTime * 1.8, ang, i);
            this.glideDummy.scale.setScalar(Math.sin(cycle * Math.PI) * this.glideBlend);
            this.glideDummy.updateMatrix();
            this.glideMotes.setMatrixAt(i, this.glideDummy.matrix);
        }
        this.glideMotes.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        this.scene.remove(
            this.waypointRing,
            this.trailPoints,
            this.blessingRing,
            this.blessingPoints,
            this.glideMotes,
        );
        this.waterHaloTex.dispose();
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
