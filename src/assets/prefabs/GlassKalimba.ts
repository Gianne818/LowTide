import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

const POINT_LIGHT_SCALE = 2.6;
const SPARKLE_COUNT = 12;

export interface GlassKalimbaOptions {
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

export class GlassKalimba {
    public readonly group = new THREE.Group();

    private readonly instrumentPivot = new THREE.Group();
    private readonly glassMat: THREE.MeshStandardMaterial;
    private readonly auraMat: THREE.MeshBasicMaterial;
    private readonly sparkles: THREE.InstancedMesh;
    private readonly light: THREE.PointLight | null;
    private readonly dummy = new THREE.Object3D();

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private presence = 1;

    constructor(options: GlassKalimbaOptions = {}) {
        const plinthMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.8,
            metalness: 0.06,
        });
        applyFogLightClearing(plinthMat, 0.45);

        this.glassMat = new THREE.MeshStandardMaterial({
            color: 0xd4f6ff,
            emissive: 0x6ce4f0,
            emissiveIntensity: 0.55,
            roughness: 0.18,
            metalness: 0.16,
            transparent: true,
            opacity: 0.86,
        });
        applyFogLightClearing(this.glassMat, 0.75);

        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xe6cf98,
            emissive: 0x5c471e,
            emissiveIntensity: 0.25,
            roughness: 0.28,
            metalness: 0.72,
        });
        applyFogLightClearing(brassMat, 0.6);

        this.auraMat = new THREE.MeshBasicMaterial({
            color: 0x9efcf4,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        const sparkleMat = new THREE.MeshBasicMaterial({
            color: 0xfff2c6,
            transparent: true,
            opacity: 0.88,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.mats.push(plinthMat, this.glassMat, brassMat, this.auraMat, sparkleMat);

        // --- Low salt-crystal cushion plinth (-0.04m burial) ---
        const plinthParts: MergePartSpec[] = [];
        const m = new THREE.Matrix4();

        const baseDisc = paintVerticalGradient(
            new THREE.CylinderGeometry(0.42, 0.54, 0.18, 8),
            0x91a7bc,
            0xe4eef6,
        );
        m.makeTranslation(0, 0.05, 0);
        plinthParts.push({ geo: baseDisc, matrix: m.clone() });

        const innerStep = paintVerticalGradient(
            new THREE.CylinderGeometry(0.28, 0.36, 0.12, 8),
            0xb2c7da,
            0xf4f9fd,
        );
        m.makeTranslation(0, 0.18, 0);
        plinthParts.push({ geo: innerStep, matrix: m.clone() });

        const mergedPlinthGeo = mergeGeometryParts(plinthParts);
        for (const p of plinthParts) p.geo.dispose();
        const plinthMesh = new THREE.Mesh(mergedPlinthGeo, plinthMat);
        plinthMesh.castShadow = true;
        plinthMesh.receiveShadow = true;
        this.group.add(plinthMesh);
        this.geos.push(mergedPlinthGeo);

        // --- Floating Glass Kalimba body (tilted toward +Z for clear ortho silhouette) ---
        this.instrumentPivot.position.set(0, 0.96, 0);

        const glassParts: MergePartSpec[] = [];
        // Rounded octagonal soundboard
        const body = toNonIndexedOwned(new THREE.CylinderGeometry(0.32, 0.34, 0.09, 8));
        body.rotateX(Math.PI / 2);
        body.scale(0.92, 1.15, 1.0);
        m.identity();
        glassParts.push({ geo: body, matrix: m.clone() });

        const mergedGlassGeo = mergeGeometryParts(glassParts);
        for (const p of glassParts) p.geo.dispose();
        const glassMesh = new THREE.Mesh(mergedGlassGeo, this.glassMat);
        glassMesh.castShadow = true;
        this.instrumentPivot.add(glassMesh);
        this.geos.push(mergedGlassGeo);

        // --- Merged brass sound-hole bezel, bridge bar, and 7 V-fanned tines ---
        const brassParts: MergePartSpec[] = [];

        // Sound-hole ring
        const bezel = toNonIndexedOwned(new THREE.TorusGeometry(0.095, 0.016, 6, 16));
        m.makeTranslation(0, -0.07, 0.052);
        brassParts.push({ geo: bezel, matrix: m.clone() });

        // Top bridge bar
        const bridge = toNonIndexedOwned(new THREE.BoxGeometry(0.42, 0.035, 0.036));
        m.makeTranslation(0, 0.21, 0.058);
        brassParts.push({ geo: bridge, matrix: m.clone() });

        // 7 staggered tines (longest in center, shorter outward)
        const tineCount = 7;
        for (let i = 0; i < tineCount; i++) {
            const offset = i - 3; // -3..+3
            const tineLen = 0.28 - Math.abs(offset) * 0.034;
            const tine = toNonIndexedOwned(new THREE.BoxGeometry(0.032, tineLen, 0.014));
            m.makeTranslation(offset * 0.054, 0.21 - tineLen * 0.5, 0.072);
            brassParts.push({ geo: tine, matrix: m.clone() });
        }

        const mergedBrassGeo = mergeGeometryParts(brassParts);
        for (const p of brassParts) p.geo.dispose();
        const brassMesh = new THREE.Mesh(mergedBrassGeo, brassMat);
        brassMesh.castShadow = true;
        this.instrumentPivot.add(brassMesh);
        this.geos.push(mergedBrassGeo);

        // Outer translucent aura shell
        const auraGeo = new THREE.SphereGeometry(0.44, 14, 12);
        const auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
        auraMesh.visible = true;
        this.instrumentPivot.add(auraMesh);
        this.geos.push(auraGeo);

        this.group.add(this.instrumentPivot);

        // --- Pre-allocated chime sparkles ---
        const sparkleGeo = new THREE.OctahedronGeometry(0.03, 0);
        this.geos.push(sparkleGeo);
        this.sparkles = new THREE.InstancedMesh(sparkleGeo, sparkleMat, SPARKLE_COUNT);
        this.sparkles.visible = true;
        this.sparkles.frustumCulled = false;

        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        for (let i = 0; i < SPARKLE_COUNT; i++) {
            this.sparkles.setMatrixAt(i, this.dummy.matrix);
        }
        this.sparkles.instanceMatrix.needsUpdate = true;
        this.group.add(this.sparkles);

        // --- Permanent PointLight ---
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0xa4f8ff, 1.05 * POINT_LIGHT_SCALE, 5.5, 1.8);
            this.light.position.set(0, 1.0, 0);
            this.light.visible = true;
            this.group.add(this.light);
        } else {
            this.light = null;
        }
    }

    public update(dt: number, elapsedTime: number, collected: boolean): void {
        const target = collected ? 0 : 1;
        this.presence = THREE.MathUtils.lerp(this.presence, target, Math.min(1, dt * 6));
        if (collected && this.presence < 0.005) this.presence = 0;

        const shimmer = 0.9 + 0.1 * Math.sin(elapsedTime * 3.2);

        this.instrumentPivot.position.y = 0.96 + Math.sin(elapsedTime * 2.2) * 0.09;
        this.instrumentPivot.rotation.set(
            -0.28,
            elapsedTime * 0.75,
            Math.sin(elapsedTime * 1.4) * 0.08,
        );
        this.instrumentPivot.scale.setScalar(this.presence);

        this.glassMat.emissiveIntensity = 0.55 * shimmer * this.presence;
        this.auraMat.opacity = 0.24 * shimmer * this.presence;

        if (this.light) {
            this.light.intensity = this.presence > 0 ? 1.05 * shimmer * POINT_LIGHT_SCALE * this.presence : 0;
        }

        for (let i = 0; i < SPARKLE_COUNT; i++) {
            if (this.presence <= 0.01) {
                this.dummy.scale.setScalar(0);
                this.dummy.updateMatrix();
                this.sparkles.setMatrixAt(i, this.dummy.matrix);
                continue;
            }
            const ang = (i / SPARKLE_COUNT) * Math.PI * 2 + elapsedTime * 0.9;
            const cycle = (elapsedTime * 0.5 + i * 0.19) % 1;
            const r = 0.34 + Math.sin(cycle * Math.PI) * 0.22;
            const y = 0.62 + cycle * 0.82;
            const s = Math.sin(cycle * Math.PI) * this.presence;

            this.dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
            this.dummy.rotation.set(elapsedTime * 2, ang, i);
            this.dummy.scale.setScalar(s);
            this.dummy.updateMatrix();
            this.sparkles.setMatrixAt(i, this.dummy.matrix);
        }
        this.sparkles.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        for (const geo of this.geos) geo.dispose();
        for (const mat of this.mats) mat.dispose();
    }


}

export interface HeldGlassKalimbaBuild {
    readonly group: THREE.Group;
    dispose(): void;
}

export function buildHeldGlassKalimba(): HeldGlassKalimbaBuild {
    const group = new THREE.Group();
    const m = new THREE.Matrix4();

    const glassMat = new THREE.MeshStandardMaterial({
        color: 0xd4f6ff,
        emissive: 0x5ad8e8,
        emissiveIntensity: 0.32,
        roughness: 0.18,
        metalness: 0.18,
        transparent: true,
        opacity: 0.88,
    });
    applyFogLightClearing(glassMat, 0.55);

    const brassMat = new THREE.MeshStandardMaterial({
        color: 0xe6cf98,
        roughness: 0.28,
        metalness: 0.72,
    });
    applyFogLightClearing(brassMat, 0.45);

    // Octagonal ice-glass soundboard (~0.34m H x ~0.26m W x ~0.045m D, centered at origin, facing +Z)
    const bodyRaw = new THREE.CylinderGeometry(0.145, 0.155, 0.042, 8);
    bodyRaw.rotateX(Math.PI / 2);
    bodyRaw.scale(0.86, 1.12, 1.0);
    const bodyGeo = bodyRaw.index ? bodyRaw.toNonIndexed() : bodyRaw.clone();
    bodyRaw.dispose();

    const bodyMesh = new THREE.Mesh(bodyGeo, glassMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);

    // Merged brass sound-hole bezel, bridge bar, and 7 V-fanned tines
    const brassParts: MergePartSpec[] = [];

    const toOwned = (raw: THREE.BufferGeometry): THREE.BufferGeometry => {
        const g = raw.index ? raw.toNonIndexed() : raw.clone();
        raw.dispose();
        return g;
    };

    const bezel = toOwned(new THREE.TorusGeometry(0.046, 0.008, 6, 16));
    m.makeTranslation(0, -0.042, 0.024);
    brassParts.push({ geo: bezel, matrix: m.clone() });

    const bridge = toOwned(new THREE.BoxGeometry(0.195, 0.018, 0.018));
    m.makeTranslation(0, 0.105, 0.026);
    brassParts.push({ geo: bridge, matrix: m.clone() });

    const tineCount = 7;
    for (let i = 0; i < tineCount; i++) {
        const offset = i - 3; // -3..+3
        const tineLen = 0.135 - Math.abs(offset) * 0.016;
        const tine = toOwned(new THREE.BoxGeometry(0.015, tineLen, 0.007));
        m.makeTranslation(offset * 0.025, 0.105 - tineLen * 0.5, 0.034);
        brassParts.push({ geo: tine, matrix: m.clone() });
    }

    const brassGeo = mergeGeometryParts(brassParts);
    const brassMesh = new THREE.Mesh(brassGeo, brassMat);
    brassMesh.castShadow = true;
    group.add(brassMesh);

    return {
        group,
        dispose(): void {
            bodyGeo.dispose();
            brassGeo.dispose();
            glassMat.dispose();
            brassMat.dispose();
        },
    };
}