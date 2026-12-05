import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

const POINT_LIGHT_SCALE = 2.6;
const MOTE_COUNT = 12;

export interface ScryingCrystalOptions {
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

export class ScryingCrystal {
    public readonly group = new THREE.Group();

    private readonly mirrorMat: THREE.MeshStandardMaterial;
    private readonly screenMat: THREE.MeshBasicMaterial;
    private readonly auraMat: THREE.MeshBasicMaterial;
    private readonly placeholderTex: THREE.DataTexture;
    private readonly light: THREE.PointLight | null;
    private readonly motes: THREE.InstancedMesh;
    private readonly moteAngles: Float32Array;
    private readonly moteSpeeds: Float32Array;
    private readonly dummy = new THREE.Object3D();

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private hasLiveTexture = false;
    private activeBlend = 0;

    constructor(options: ScryingCrystalOptions = {}) {
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.8,
            metalness: 0.08,
        });
        applyFogLightClearing(stoneMat, 0.5);

        const crystalMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.26,
            metalness: 0.2,
        });
        applyFogLightClearing(crystalMat, 0.58);

        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xdcc38e,
            roughness: 0.32,
            metalness: 0.7,
        });
        applyFogLightClearing(brassMat, 0.5);

        this.mirrorMat = new THREE.MeshStandardMaterial({
            color: 0xaadbe8,
            emissive: 0x3ba8c4,
            emissiveIntensity: 0.35,
            roughness: 0.14,
            metalness: 0.65,
        });
        applyFogLightClearing(this.mirrorMat, 0.72);

        // 1x1 placeholder texture keeps USE_MAP shader define permanent from boot
        const px = new Uint8Array([0, 0, 0, 255]);
        this.placeholderTex = new THREE.DataTexture(px, 1, 1, THREE.RGBAFormat);
        this.placeholderTex.colorSpace = THREE.SRGBColorSpace;
        this.placeholderTex.needsUpdate = true;

        this.screenMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            map: this.placeholderTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        });

        this.auraMat = new THREE.MeshBasicMaterial({
            color: 0x8af4ff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });

        const moteMat = new THREE.MeshBasicMaterial({
            color: 0xc2fbff,
            transparent: true,
            opacity: 0.88,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.mats.push(
            stoneMat,
            crystalMat,
            brassMat,
            this.mirrorMat,
            this.screenMat,
            this.auraMat,
            moteMat,
        );

        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const p = new THREE.Vector3();
        const s = new THREE.Vector3(1, 1, 1);

        // --- Merged stepped salt-stone plinth & rear screen backing housing ---
        const stoneParts: MergePartSpec[] = [];

        // Lower & upper beveled plinth (-0.05m burial)
        const baseLower = paintVerticalGradient(
            new THREE.BoxGeometry(2.58, 0.22, 0.74),
            0x89a0b5,
            0xd4e2ee,
        );
        m.makeTranslation(0, 0.06, 0);
        stoneParts.push({ geo: baseLower, matrix: m.clone() });

        const baseUpper = paintVerticalGradient(
            new THREE.BoxGeometry(2.36, 0.26, 0.54),
            0x9eb4c8,
            0xe7f1f8,
        );
        m.makeTranslation(0, 0.29, 0);
        stoneParts.push({ geo: baseUpper, matrix: m.clone() });

        // Recessed backing slab behind 16:9 screen (center y = 1.28)
        const backSlab = paintVerticalGradient(
            new THREE.BoxGeometry(2.3, 1.38, 0.16),
            0x95acc1,
            0xe3eef7,
        );
        m.makeTranslation(0, 1.28, -0.09);
        stoneParts.push({ geo: backSlab, matrix: m.clone() });

        // Top & bottom beveled frame sills
        const botSill = paintVerticalGradient(
            new THREE.BoxGeometry(2.32, 0.12, 0.28),
            0xa8bdd0,
            0xedf5fc,
        );
        m.makeTranslation(0, 0.61, 0);
        stoneParts.push({ geo: botSill, matrix: m.clone() });

        const topLint = paintVerticalGradient(
            new THREE.BoxGeometry(2.44, 0.16, 0.3),
            0xb2c7da,
            0xf5faff,
        );
        m.makeTranslation(0, 1.98, 0);
        stoneParts.push({ geo: topLint, matrix: m.clone() });

        const mergedStoneGeo = mergeGeometryParts(stoneParts);
        const stoneMesh = new THREE.Mesh(mergedStoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        this.group.add(stoneMesh);
        this.geos.push(mergedStoneGeo);

        // --- Merged flanking faceted salt-crystal pillars ---
        const crystalParts: MergePartSpec[] = [];
        for (const side of [-1, 1] as const) {
            const xMain = side * 1.22;

            // Main vertical hexagonal pillar
            const pillarShaft = paintVerticalGradient(
                new THREE.CylinderGeometry(0.14, 0.2, 1.56, 6),
                0x7e9eb8,
                0xdff4ff,
            );
            m.makeTranslation(xMain, 1.18, 0.02);
            crystalParts.push({ geo: pillarShaft, matrix: m.clone() });

            // Faceted spire crown (r169-safe non-zero top radius)
            const pillarTip = paintVerticalGradient(
                new THREE.CylinderGeometry(0.03, 0.14, 0.34, 6),
                0xdff4ff,
                0xf8fdff,
            );
            m.makeTranslation(xMain, 2.13, 0.02);
            crystalParts.push({ geo: pillarTip, matrix: m.clone() });

            // Outer angled crystal buttress
            const flankShaft = paintVerticalGradient(
                new THREE.CylinderGeometry(0.03, 0.13, 0.92, 6),
                0x86a8c4,
                0xe6f8ff,
            );
            e.set(0.05, side * 0.4, -side * 0.18);
            q.setFromEuler(e);
            p.set(side * 1.38, 0.72, 0.06);
            m.compose(p, q, s);
            crystalParts.push({ geo: flankShaft, matrix: m.clone() });
        }

        const mergedCrystalGeo = mergeGeometryParts(crystalParts);
        const crystalMesh = new THREE.Mesh(mergedCrystalGeo, crystalMat);
        crystalMesh.castShadow = true;
        crystalMesh.receiveShadow = true;
        this.group.add(crystalMesh);
        this.geos.push(mergedCrystalGeo);

        // --- Merged brass plinth collar, screen bezel & lunar crescent finial ---
        const brassParts: MergePartSpec[] = [];

        const plinthTrim = toNonIndexedOwned(new THREE.BoxGeometry(2.42, 0.05, 0.58));
        m.makeTranslation(0, 0.43, 0);
        brassParts.push({ geo: plinthTrim, matrix: m.clone() });

        // Screen bezel bars
        const topBezel = toNonIndexedOwned(new THREE.BoxGeometry(2.22, 0.04, 0.05));
        m.makeTranslation(0, 1.91, 0.02);
        brassParts.push({ geo: topBezel, matrix: m.clone() });

        const botBezel = toNonIndexedOwned(new THREE.BoxGeometry(2.22, 0.04, 0.05));
        m.makeTranslation(0, 0.65, 0.02);
        brassParts.push({ geo: botBezel, matrix: m.clone() });

        for (const side of [-1, 1] as const) {
            const sideBezel = toNonIndexedOwned(new THREE.BoxGeometry(0.04, 1.26, 0.05));
            m.makeTranslation(side * 1.09, 1.28, 0.02);
            brassParts.push({ geo: sideBezel, matrix: m.clone() });
        }

        // Top lunar crescent finial + stem + tiny center star
        const finialStem = toNonIndexedOwned(new THREE.CylinderGeometry(0.03, 0.05, 0.14, 6));
        m.makeTranslation(0, 2.12, 0);
        brassParts.push({ geo: finialStem, matrix: m.clone() });

        const crescent = toNonIndexedOwned(new THREE.TorusGeometry(0.2, 0.032, 6, 18, Math.PI * 1.28));
        crescent.rotateZ(-Math.PI * 0.64);
        m.makeTranslation(0, 2.32, 0);
        brassParts.push({ geo: crescent, matrix: m.clone() });

        const finialStar = toNonIndexedOwned(new THREE.OctahedronGeometry(0.055, 0));
        m.makeTranslation(0, 2.35, 0);
        brassParts.push({ geo: finialStar, matrix: m.clone() });

        const mergedBrassGeo = mergeGeometryParts(brassParts);
        const brassMesh = new THREE.Mesh(mergedBrassGeo, brassMat);
        brassMesh.castShadow = true;
        this.group.add(brassMesh);
        this.geos.push(mergedBrassGeo);

        // --- Dual-Layer 16:9 Screen Surface (always visible = true) ---
        const mirrorGeo = new THREE.PlaneGeometry(2.16, 1.22);
        const mirrorMesh = new THREE.Mesh(mirrorGeo, this.mirrorMat);
        mirrorMesh.position.set(0, 1.28, 0.01);
        mirrorMesh.visible = true;
        this.group.add(mirrorMesh);

        const screenGeo = new THREE.PlaneGeometry(2.16, 1.22);
        const screenMesh = new THREE.Mesh(screenGeo, this.screenMat);
        screenMesh.position.set(0, 1.28, 0.016);
        screenMesh.visible = true;
        this.group.add(screenMesh);

        // Subtle frame halo aura behind screen edge
        const auraGeo = new THREE.PlaneGeometry(2.44, 1.48);
        const auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
        auraMesh.position.set(0, 1.28, 0.004);
        auraMesh.visible = true;
        this.group.add(auraMesh);

        this.geos.push(mirrorGeo, screenGeo, auraGeo);

        // --- Permanent PointLight ---
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0x88f2ff, 0, 8.5, 1.8);
            this.light.position.set(0, 1.32, 0.65);
            this.light.visible = true;
            this.group.add(this.light);
        } else {
            this.light = null;
        }

        // --- Pre-allocated drifting shimmer motes (12) ---
        const moteGeo = new THREE.OctahedronGeometry(0.036, 0);
        this.geos.push(moteGeo);
        this.motes = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
        this.motes.visible = true;
        this.motes.frustumCulled = false;

        this.moteAngles = new Float32Array(MOTE_COUNT);
        this.moteSpeeds = new Float32Array(MOTE_COUNT);

        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        for (let i = 0; i < MOTE_COUNT; i++) {
            this.moteAngles[i] = (i / MOTE_COUNT) * Math.PI * 2;
            this.moteSpeeds[i] = 0.28 + (i % 4) * 0.08;
            this.motes.setMatrixAt(i, this.dummy.matrix);
        }
        this.motes.instanceMatrix.needsUpdate = true;
        this.group.add(this.motes);
    }

    public setScreenTexture(tex: THREE.Texture | null): void {
        this.hasLiveTexture = tex !== null;
        // Swapping between Texture and 1x1 DataTexture preserves USE_MAP without shader recompile
        this.screenMat.map = tex ?? this.placeholderTex;
    }

    public update(dt: number, elapsedTime: number, active: boolean): void {
        const targetActive = active ? 1 : 0;
        this.activeBlend = THREE.MathUtils.lerp(this.activeBlend, targetActive, Math.min(1, dt * 5));
        if (!active && this.activeBlend < 0.005) this.activeBlend = 0;

        const shimmer = 0.92 + 0.08 * Math.sin(elapsedTime * 2.8);

        this.mirrorMat.emissiveIntensity = THREE.MathUtils.lerp(0.32, 0.85, this.activeBlend) * shimmer;

        const targetScreenOpacity = active && this.hasLiveTexture ? 1 : 0;
        this.screenMat.opacity = THREE.MathUtils.lerp(
            this.screenMat.opacity,
            targetScreenOpacity,
            Math.min(1, dt * 6),
        );
        if (!active && this.screenMat.opacity < 0.005) this.screenMat.opacity = 0;

        this.auraMat.opacity = this.activeBlend * 0.22 * shimmer;

        if (this.light) {
            this.light.intensity =
                this.activeBlend > 0 ? 1.35 * shimmer * POINT_LIGHT_SCALE * this.activeBlend : 0;
        }

        // Orbiting shimmer motes around the monolith perimeter
        for (let i = 0; i < MOTE_COUNT; i++) {
            if (this.activeBlend <= 0.01) {
                this.dummy.scale.setScalar(0);
                this.dummy.updateMatrix();
                this.motes.setMatrixAt(i, this.dummy.matrix);
                continue;
            }
            const ang = this.moteAngles[i]! + elapsedTime * this.moteSpeeds[i]!;
            const rx = 1.34 + 0.12 * Math.sin(elapsedTime * 1.4 + i);
            const ry = 0.78 + 0.1 * Math.cos(elapsedTime * 1.7 + i);
            const zOff = 0.16 + 0.12 * Math.sin(ang * 2 + elapsedTime);
            const pulse = (0.65 + 0.35 * Math.sin(elapsedTime * 3.4 + i)) * this.activeBlend;

            this.dummy.position.set(Math.cos(ang) * rx, 1.3 + Math.sin(ang) * ry, zOff);
            this.dummy.rotation.set(elapsedTime * 1.8, ang, i);
            this.dummy.scale.setScalar(pulse);
            this.dummy.updateMatrix();
            this.motes.setMatrixAt(i, this.dummy.matrix);
        }
        this.motes.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        this.screenMat.map = null;
        this.placeholderTex.dispose();
        for (const geo of this.geos) geo.dispose();
        for (const mat of this.mats) mat.dispose();
    }
}

export function buildScryingCrystal(options?: ScryingCrystalOptions): ScryingCrystal {
    return new ScryingCrystal(options);
}