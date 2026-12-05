import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

const POINT_LIGHT_SCALE = 2.6;
const DROPLET_COUNT = 16;

export interface TidepoolMirrorOptions {
    readonly useOwnLight?: boolean;
}

function paintVerticalGradient(
    raw: THREE.BufferGeometry,
    bottomHex: number,
    topHex: number,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();

    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
    }

    const span = Math.max(0.001, maxY - minY);
    const cBot = new THREE.Color(bottomHex);
    const cTop = new THREE.Color(topHex);
    const cTmp = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) - minY) / span;
        cTmp.copy(cBot).lerp(cTop, t);
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }

    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

function toNonIndexedOwned(raw: THREE.BufferGeometry): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    return g;
}

export class TidepoolMirror {
    public readonly group = new THREE.Group();

    private readonly waterMat: THREE.MeshStandardMaterial;
    private readonly idleRingMesh: THREE.Mesh;
    private readonly idleRingMat: THREE.MeshBasicMaterial;
    private readonly burstRingMesh: THREE.Mesh;
    private readonly burstRingMat: THREE.MeshBasicMaterial;
    private readonly droplets: THREE.InstancedMesh;
    private readonly light: THREE.PointLight | null;

    private readonly dropAngles: Float32Array;
    private readonly dropSpeeds: Float32Array;
    private readonly dropHeights: Float32Array;
    private readonly dummy = new THREE.Object3D();

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private burstTimer = -1;
    private readonly burstDuration = 1.15;

    constructor(options: TidepoolMirrorOptions = {}) {
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.78,
            metalness: 0.08,
        });
        applyFogLightClearing(stoneMat, 0.5);

        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xdcc492,
            roughness: 0.3,
            metalness: 0.7,
        });
        applyFogLightClearing(brassMat, 0.45);

        this.waterMat = new THREE.MeshStandardMaterial({
            color: 0x9ce8f2,
            emissive: 0x54d4e6,
            emissiveIntensity: 0.65,
            roughness: 0.14,
            metalness: 0.68,
        });
        applyFogLightClearing(this.waterMat, 0.75);

        this.idleRingMat = new THREE.MeshBasicMaterial({
            color: 0x9bfaf4,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });

        this.burstRingMat = new THREE.MeshBasicMaterial({
            color: 0xd6fffb,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });

        const dropletMat = new THREE.MeshBasicMaterial({
            color: 0xc2fff8,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.mats.push(
            stoneMat,
            brassMat,
            this.waterMat,
            this.idleRingMat,
            this.burstRingMat,
            dropletMat,
        );

        // --- Merged octagonal salt-stone basin pedestal ---
        const stoneParts: MergePartSpec[] = [];
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const pos = new THREE.Vector3();
        const scl = new THREE.Vector3(1, 1, 1);

        const addStone = (
            raw: THREE.BufferGeometry,
            y: number,
            bot: number,
            top: number,
            rx = 0,
            ry = 0,
            rz = 0,
            x = 0,
            z = 0,
        ): void => {
            const g = paintVerticalGradient(raw, bot, top);
            e.set(rx, ry, rz);
            q.setFromEuler(e);
            pos.set(x, y, z);
            m.compose(pos, q, scl);
            stoneParts.push({ geo: g, matrix: m.clone() });
        };

        // Grounding skirt (-0.05m burial)
        addStone(new THREE.CylinderGeometry(0.56, 0.68, 0.18, 8), 0.04, 0x8da4ba, 0xcad9e6);
        addStone(new THREE.CylinderGeometry(0.42, 0.52, 0.16, 8), 0.19, 0xa2b8cc, 0xdbe8f2);
        // Pedestal column
        addStone(new THREE.CylinderGeometry(0.24, 0.34, 0.5, 8), 0.5, 0xb2c7da, 0xe8f2fa);
        // Flared bowl underside
        addStone(new THREE.CylinderGeometry(0.68, 0.28, 0.24, 8), 0.85, 0xbed2e3, 0xf2f8fd);
        // Raised basin rim wall (8 chunky faceted segments around perimeter)
        for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI * 2) / 8 + Math.PI / 8;
            const r = 0.62;
            addStone(
                new THREE.BoxGeometry(0.48, 0.14, 0.11),
                1.02,
                0xd2e2ef,
                0xf8fcff,
                0,
                -angle + Math.PI / 2,
                0,
                Math.cos(angle) * r,
                Math.sin(angle) * r,
            );
        }
        // 4 cardinal crystal buttress fins
        for (let i = 0; i < 4; i++) {
            const angle = (i * Math.PI) / 2;
            const fin = paintVerticalGradient(
                new THREE.CylinderGeometry(0.03, 0.11, 0.62, 6),
                0x86a8c6,
                0xe6f8ff,
            );
            e.set(Math.sin(angle) * 0.22, angle, -Math.cos(angle) * 0.22);
            q.setFromEuler(e);
            pos.set(Math.cos(angle) * 0.48, 0.44, Math.sin(angle) * 0.48);
            m.compose(pos, q, scl);
            stoneParts.push({ geo: fin, matrix: m.clone() });
        }

        const mergedStoneGeo = mergeGeometryParts(stoneParts);
        for (const p of stoneParts) p.geo.dispose();
        const stoneMesh = new THREE.Mesh(mergedStoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        this.group.add(stoneMesh);
        this.geos.push(mergedStoneGeo);

        // --- Merged brass lunar bezel & base ring ---
        const brassParts: MergePartSpec[] = [];
        const rimTorus = toNonIndexedOwned(new THREE.TorusGeometry(0.62, 0.028, 6, 8));
        rimTorus.rotateX(Math.PI / 2);
        rimTorus.rotateY(Math.PI / 8);
        m.makeTranslation(0, 1.09, 0);
        brassParts.push({ geo: rimTorus, matrix: m.clone() });

        const collar = toNonIndexedOwned(new THREE.CylinderGeometry(0.32, 0.36, 0.05, 8));
        m.makeTranslation(0, 0.29, 0);
        brassParts.push({ geo: collar, matrix: m.clone() });

        const mergedBrassGeo = mergeGeometryParts(brassParts);
        for (const p of brassParts) p.geo.dispose();
        const brassMesh = new THREE.Mesh(mergedBrassGeo, brassMat);
        brassMesh.castShadow = true;
        this.group.add(brassMesh);
        this.geos.push(mergedBrassGeo);

        // --- Reflective tidepool mirror surface ---
        const waterGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.04, 16);
        const waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
        waterMesh.position.y = 1.01;
        waterMesh.receiveShadow = true;
        this.group.add(waterMesh);
        this.geos.push(waterGeo);

        // --- Idle breathing shimmer ring (always visible = true) ---
        const idleRingGeo = new THREE.RingGeometry(0.28, 0.48, 24);
        idleRingGeo.rotateX(-Math.PI / 2);
        this.idleRingMesh = new THREE.Mesh(idleRingGeo, this.idleRingMat);
        this.idleRingMesh.position.y = 1.05;
        this.idleRingMesh.visible = true;
        this.group.add(this.idleRingMesh);

        // --- Recharge pulse ring (always visible = true, dormant at opacity 0) ---
        const burstRingGeo = new THREE.RingGeometry(0.48, 0.66, 28);
        burstRingGeo.rotateX(-Math.PI / 2);
        this.burstRingMesh = new THREE.Mesh(burstRingGeo, this.burstRingMat);
        this.burstRingMesh.position.y = 1.08;
        this.burstRingMesh.visible = true;
        this.group.add(this.burstRingMesh);

        this.geos.push(idleRingGeo, burstRingGeo);

        // --- Pre-allocated droplet burst InstancedMesh ---
        const dropGeo = new THREE.OctahedronGeometry(0.045, 0);
        this.geos.push(dropGeo);
        this.droplets = new THREE.InstancedMesh(dropGeo, dropletMat, DROPLET_COUNT);
        this.droplets.visible = true;
        this.droplets.frustumCulled = false;

        this.dropAngles = new Float32Array(DROPLET_COUNT);
        this.dropSpeeds = new Float32Array(DROPLET_COUNT);
        this.dropHeights = new Float32Array(DROPLET_COUNT);

        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        for (let i = 0; i < DROPLET_COUNT; i++) {
            this.dropAngles[i] = (i / DROPLET_COUNT) * Math.PI * 2;
            this.dropSpeeds[i] = 0.65 + (i % 4) * 0.18;
            this.dropHeights[i] = 0.75 + (i % 3) * 0.35;
            this.droplets.setMatrixAt(i, this.dummy.matrix);
        }
        this.droplets.instanceMatrix.needsUpdate = true;
        this.group.add(this.droplets);

        // --- Permanent PointLight ---
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0x88f4ff, 0.85 * POINT_LIGHT_SCALE, 6.2, 1.8);
            this.light.position.set(0, 1.28, 0);
            this.light.visible = true;
            this.group.add(this.light);
        } else {
            this.light = null;
        }
    }

    public triggerRecharge(): void {
        this.burstTimer = 0;
    }

    public update(dt: number, elapsedTime: number): void {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 2.2);
        this.idleRingMesh.scale.setScalar(0.88 + pulse * 0.22);
        this.idleRingMesh.rotation.y = elapsedTime * 0.35;
        this.idleRingMat.opacity = 0.22 + pulse * 0.26;

        let surge = 0;
        if (this.burstTimer >= 0) {
            this.burstTimer += dt;
            const t = this.burstTimer / this.burstDuration;
            if (t >= 1) {
                this.burstTimer = -1;
                this.burstRingMat.opacity = 0;
                this.dummy.scale.setScalar(0);
                this.dummy.updateMatrix();
                for (let i = 0; i < DROPLET_COUNT; i++) {
                    this.droplets.setMatrixAt(i, this.dummy.matrix);
                }
                this.droplets.instanceMatrix.needsUpdate = true;
            } else {
                const easeOut = 1 - (1 - t) * (1 - t);
                surge = Math.sin(t * Math.PI);

                this.burstRingMesh.scale.setScalar(1 + easeOut * 2.4);
                this.burstRingMesh.position.y = 1.08 + easeOut * 0.45;
                this.burstRingMat.opacity = (1 - t) * 0.85;

                for (let i = 0; i < DROPLET_COUNT; i++) {
                    const ang = this.dropAngles[i]! + t * 2.2;
                    const spd = this.dropSpeeds[i]!;
                    const maxH = this.dropHeights[i]!;
                    const r = 0.22 + easeOut * spd * 0.95;
                    const y = 1.05 + Math.sin(t * Math.PI) * maxH;
                    const s = Math.sin(t * Math.PI) * 1.15;

                    this.dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
                    this.dummy.rotation.set(t * 5 + i, ang, t * 3);
                    this.dummy.scale.setScalar(s);
                    this.dummy.updateMatrix();
                    this.droplets.setMatrixAt(i, this.dummy.matrix);
                }
                this.droplets.instanceMatrix.needsUpdate = true;
            }
        }

        this.waterMat.emissiveIntensity = 0.62 + pulse * 0.22 + surge * 1.15;
        if (this.light) {
            this.light.intensity = (0.85 + pulse * 0.2 + surge * 1.65) * POINT_LIGHT_SCALE;
        }
    }

    public dispose(): void {
        for (const geo of this.geos) geo.dispose();
        for (const mat of this.mats) mat.dispose();
    }
}

export function buildTidepoolMirror(options?: TidepoolMirrorOptions): TidepoolMirror {
    return new TidepoolMirror(options);
}