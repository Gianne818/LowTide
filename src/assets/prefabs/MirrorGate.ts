import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

const POINT_LIGHT_SCALE = 2.6;
const WARD_MOTE_COUNT = 16;

export interface MirrorGateOptions {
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

export class MirrorGate {
    public readonly group = new THREE.Group();

    private readonly veilMat: THREE.MeshBasicMaterial;
    private readonly motes: THREE.InstancedMesh;
    private readonly light: THREE.PointLight | null;
    private readonly motePhase: Float32Array;
    private readonly moteRadX: Float32Array;
    private readonly moteRadY: Float32Array;
    private readonly dummy = new THREE.Object3D();

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private wasUnlocked = false;
    private lockBlend = 1; // 1 = locked, 0 = unlocked
    private burstTimer = -1;
    private readonly burstDuration = 1.25;

    private readonly lockedLightColor = new THREE.Color(0x6ec8e8);
    private readonly unlockedLightColor = new THREE.Color(0xa6fff4);

    constructor(options: MirrorGateOptions = {}) {
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.8,
            metalness: 0.08,
        });
        applyFogLightClearing(stoneMat, 0.5);

        const crystalMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.25,
            metalness: 0.2,
        });
        applyFogLightClearing(crystalMat, 0.58);

        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xe0c892,
            roughness: 0.3,
            metalness: 0.72,
        });
        applyFogLightClearing(brassMat, 0.52);

        this.veilMat = new THREE.MeshBasicMaterial({
            color: 0x7ef2ff,
            transparent: true,
            opacity: 0.28,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });

        const moteMat = new THREE.MeshBasicMaterial({
            color: 0xc2fcff,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.mats.push(stoneMat, crystalMat, brassMat, this.veilMat, moteMat);

        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const p = new THREE.Vector3();
        const s = new THREE.Vector3(1, 1, 1);

        // --- Twin stepped salt-stone pylon piers + sweeping arch lintel (~4.4m clear span, ~4.2m tall) ---
        const stoneParts: MergePartSpec[] = [];
        const pierX = 2.65;

        for (const side of [-1, 1] as const) {
            const bx = side * pierX;

            // Grounded stepped plinth (-0.05m burial)
            const baseA = paintVerticalGradient(
                new THREE.CylinderGeometry(0.76, 0.92, 0.3, 8),
                0x869db2,
                0xd2dfe9,
            );
            m.makeTranslation(bx, 0.1, 0);
            stoneParts.push({ geo: baseA, matrix: m.clone() });

            const baseB = paintVerticalGradient(
                new THREE.CylinderGeometry(0.56, 0.68, 0.28, 8),
                0x9ab0c4,
                0xe3edf6,
            );
            m.makeTranslation(bx, 0.39, 0);
            stoneParts.push({ geo: baseB, matrix: m.clone() });

            // Main faceted stone shaft
            const shaft = paintVerticalGradient(
                new THREE.CylinderGeometry(0.36, 0.46, 2.68, 8),
                0xa8bdd0,
                0xedf5fc,
            );
            m.makeTranslation(bx, 1.84, 0);
            stoneParts.push({ geo: shaft, matrix: m.clone() });

            // Stepped capital block
            const cap = paintVerticalGradient(
                new THREE.CylinderGeometry(0.62, 0.4, 0.34, 8),
                0xb8cde0,
                0xf6fbff,
            );
            m.makeTranslation(bx, 3.34, 0);
            stoneParts.push({ geo: cap, matrix: m.clone() });
        }

        // Sweeping segmented lintel arch spanning across piers
        const archSegs = 7;
        for (let i = 0; i < archSegs; i++) {
            const t = (i + 0.5) / archSegs; // 0..1
            const xPos = THREE.MathUtils.lerp(-pierX, pierX, t);
            const curveLift = Math.sin(t * Math.PI) * 0.62;
            const slope = Math.cos(t * Math.PI) * 0.24;

            const block = paintVerticalGradient(
                new THREE.BoxGeometry(0.92, 0.34, 0.66),
                0xb2c8db,
                0xf6fbff,
            );
            e.set(0, 0, slope);
            q.setFromEuler(e);
            p.set(xPos, 3.48 + curveLift, 0);
            m.compose(p, q, s);
            stoneParts.push({ geo: block, matrix: m.clone() });
        }

        const mergedStoneGeo = mergeGeometryParts(stoneParts);
        const stoneMesh = new THREE.Mesh(mergedStoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        this.group.add(stoneMesh);
        this.geos.push(mergedStoneGeo);

        // --- Merged flanking crystal spire buttresses & crown crystals ---
        const crystalParts: MergePartSpec[] = [];
        for (const side of [-1, 1] as const) {
            // Outer crystal clusters hugging each pier
            const outerShaft = paintVerticalGradient(
                new THREE.CylinderGeometry(0.16, 0.28, 1.95, 6),
                0x7e9eb8,
                0xdff4ff,
            );
            const outerTip = paintVerticalGradient(
                new THREE.CylinderGeometry(0.03, 0.16, 0.52, 6),
                0xdff4ff,
                0xf8fdff,
            );
            e.set(0.04, side * 0.35, -side * 0.14);
            q.setFromEuler(e);
            p.set(side * 3.16, 1.05, 0.1);
            m.compose(p, q, s);
            crystalParts.push({ geo: outerShaft, matrix: m.clone() });

            p.set(side * 3.32, 2.26, 0.14);
            m.compose(p, q, s);
            crystalParts.push({ geo: outerTip, matrix: m.clone() });

            // Upper pier spire finials
            const fin = paintVerticalGradient(
                new THREE.CylinderGeometry(0.03, 0.22, 0.96, 6),
                0x9ac0dc,
                0xf4fcff,
            );
            m.makeTranslation(side * pierX, 3.98, 0);
            crystalParts.push({ geo: fin, matrix: m.clone() });
        }

        const mergedCrystalGeo = mergeGeometryParts(crystalParts);
        const crystalMesh = new THREE.Mesh(mergedCrystalGeo, crystalMat);
        crystalMesh.castShadow = true;
        crystalMesh.receiveShadow = true;
        this.group.add(crystalMesh);
        this.geos.push(mergedCrystalGeo);

        // --- Merged brass celestial inlays & zenith crescent crest ---
        const brassParts: MergePartSpec[] = [];

        for (const side of [-1, 1] as const) {
            const collarLow = toNonIndexedOwned(new THREE.CylinderGeometry(0.49, 0.51, 0.08, 8));
            m.makeTranslation(side * pierX, 0.56, 0);
            brassParts.push({ geo: collarLow, matrix: m.clone() });

            const collarHigh = toNonIndexedOwned(new THREE.CylinderGeometry(0.44, 0.42, 0.08, 8));
            m.makeTranslation(side * pierX, 3.16, 0);
            brassParts.push({ geo: collarHigh, matrix: m.clone() });
        }

        // Celestial crescent crown centered above arch apex (~4.2m)
        const crescent = toNonIndexedOwned(
            new THREE.TorusGeometry(0.46, 0.055, 7, 22, Math.PI * 1.24),
        );
        crescent.rotateZ(-Math.PI * 0.62);
        m.makeTranslation(0, 4.38, 0);
        brassParts.push({ geo: crescent, matrix: m.clone() });

        const sunDisc = toNonIndexedOwned(new THREE.TorusGeometry(0.18, 0.03, 6, 16));
        m.makeTranslation(0, 4.44, 0);
        brassParts.push({ geo: sunDisc, matrix: m.clone() });

        const mergedBrassGeo = mergeGeometryParts(brassParts);
        const brassMesh = new THREE.Mesh(mergedBrassGeo, brassMat);
        brassMesh.castShadow = true;
        this.group.add(brassMesh);
        this.geos.push(mergedBrassGeo);

        // --- Seal Veil sheet spanning the 4.4m archway (visible = true forever) ---
        const veilShape = new THREE.Shape();
        veilShape.moveTo(-2.2, 0.02);
        veilShape.lineTo(2.2, 0.02);
        veilShape.lineTo(2.2, 3.35);
        veilShape.quadraticCurveTo(0, 4.1, -2.2, 3.35);
        veilShape.closePath();

        const veilGeo = new THREE.ShapeGeometry(veilShape, 12);
        const veilMesh = new THREE.Mesh(veilGeo, this.veilMat);
        veilMesh.visible = true;
        this.group.add(veilMesh);
        this.geos.push(veilGeo);

        // --- Pre-allocated ward motes (16) ---
        const moteGeo = new THREE.OctahedronGeometry(0.065, 0);
        this.geos.push(moteGeo);
        this.motes = new THREE.InstancedMesh(moteGeo, moteMat, WARD_MOTE_COUNT);
        this.motes.visible = true;
        this.motes.frustumCulled = false;

        this.motePhase = new Float32Array(WARD_MOTE_COUNT);
        this.moteRadX = new Float32Array(WARD_MOTE_COUNT);
        this.moteRadY = new Float32Array(WARD_MOTE_COUNT);

        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        for (let i = 0; i < WARD_MOTE_COUNT; i++) {
            this.motePhase[i] = (i / WARD_MOTE_COUNT) * Math.PI * 2;
            this.moteRadX[i] = 0.8 + (i % 4) * 0.34;
            this.moteRadY[i] = 0.6 + (i % 3) * 0.42;
            this.motes.setMatrixAt(i, this.dummy.matrix);
        }
        this.motes.instanceMatrix.needsUpdate = true;
        this.group.add(this.motes);

        // --- Permanent PointLight ---
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0x6ec8e8, 0.4 * POINT_LIGHT_SCALE, 10.0, 1.7);
            this.light.position.set(0, 2.4, 0.5);
            this.light.visible = true;
            this.group.add(this.light);
        } else {
            this.light = null;
        }
    }

    public update(dt: number, elapsedTime: number, unlocked: boolean): void {
        // Detect rising unlock edge to trigger outward ward burst
        if (unlocked && !this.wasUnlocked) {
            this.burstTimer = 0;
        }
        this.wasUnlocked = unlocked;

        const targetLock = unlocked ? 0 : 1;
        this.lockBlend = THREE.MathUtils.lerp(this.lockBlend, targetLock, Math.min(1, dt * 3.2));
        if (unlocked && this.lockBlend < 0.005) this.lockBlend = 0;

        // Veil fades smoothly from ~0.28 pulse when locked to 0 when unlocked
        const pulse = 0.85 + 0.15 * Math.sin(elapsedTime * 2.4);
        this.veilMat.opacity = this.lockBlend * 0.28 * pulse;

        let burstT = -1;
        let surge = 0;
        if (this.burstTimer >= 0) {
            this.burstTimer += dt;
            burstT = this.burstTimer / this.burstDuration;
            if (burstT >= 1) {
                this.burstTimer = -1;
                burstT = -1;
            } else {
                surge = Math.sin(burstT * Math.PI);
            }
        }

        if (this.light) {
            const unlockFactor = 1 - this.lockBlend;
            this.light.color.copy(this.lockedLightColor).lerp(this.unlockedLightColor, unlockFactor);
            const base = THREE.MathUtils.lerp(0.4, 1.05, unlockFactor);
            this.light.intensity = (base + surge * 2.2) * POINT_LIGHT_SCALE;
        }

        // Animate ward motes: orbit inside archway while locked, burst outward & vanish on unlock
        for (let i = 0; i < WARD_MOTE_COUNT; i++) {
            const ang = this.motePhase[i]! + elapsedTime * (0.55 + (i % 3) * 0.14);

            if (burstT >= 0) {
                const ease = 1 - (1 - burstT) * (1 - burstT);
                const rx = this.moteRadX[i]! + ease * 2.4;
                const ry = this.moteRadY[i]! + ease * 1.8;
                const s = Math.max(0, 1 - burstT) * 1.25;

                this.dummy.position.set(
                    Math.cos(ang) * rx,
                    1.9 + Math.sin(ang) * ry,
                    Math.sin(ang * 2) * (0.35 + ease * 1.4),
                );
                this.dummy.rotation.set(elapsedTime * 3, ang, i);
                this.dummy.scale.setScalar(s);
                this.dummy.updateMatrix();
                this.motes.setMatrixAt(i, this.dummy.matrix);
            } else if (this.lockBlend > 0.01) {
                const rx = this.moteRadX[i]!;
                const ry = this.moteRadY[i]!;
                const s = (0.7 + 0.3 * Math.sin(elapsedTime * 3.2 + i)) * this.lockBlend;

                this.dummy.position.set(
                    Math.cos(ang) * rx,
                    1.9 + Math.sin(ang) * ry,
                    Math.sin(ang * 2) * 0.24,
                );
                this.dummy.rotation.set(elapsedTime * 1.6, ang, i);
                this.dummy.scale.setScalar(s);
                this.dummy.updateMatrix();
                this.motes.setMatrixAt(i, this.dummy.matrix);
            } else {
                this.dummy.scale.setScalar(0);
                this.dummy.updateMatrix();
                this.motes.setMatrixAt(i, this.dummy.matrix);
            }
        }
        this.motes.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        for (const geo of this.geos) geo.dispose();
        for (const mat of this.mats) mat.dispose();
    }
}

export function buildMirrorGate(options?: MirrorGateOptions): MirrorGate {
    return new MirrorGate(options);
}