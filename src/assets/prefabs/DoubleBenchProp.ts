import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export interface DoubleBenchSeatTransform {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly facing: number;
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
        const t = Math.max(0, Math.min(1, (pos.getY(i) - minY) / span));
        cTmp.copy(cBot).lerp(cTop, t);
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    return g;
}

const SEAT_LOCAL_X: readonly [number, number] = [-0.5, 0.5];
const SEAT_LOCAL_Y = 0.16;
const SEAT_LOCAL_Z = 0.04;

/**
 * Placeable Sunken Valley Cedar Double Bench for two wanderers to sit side by side.
 * Forward faces +Z; origin at ground contact with -0.05m stone plinth burial.
 */
export class DoubleBenchProp {
    public readonly group = new THREE.Group();

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];
    private readonly lanternMat: THREE.MeshStandardMaterial;
    private readonly seatVec = new THREE.Vector3();

    constructor() {
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.04,
        });
        applyFogLightClearing(stoneMat, 0.46);

        const cedarMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.03,
        });
        applyFogLightClearing(cedarMat, 0.48);

        const cushionMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.92,
            metalness: 0.01,
        });
        applyFogLightClearing(cushionMat, 0.5);

        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xd8be86,
            roughness: 0.34,
            metalness: 0.68,
        });
        applyFogLightClearing(brassMat, 0.5);

        this.lanternMat = new THREE.MeshStandardMaterial({
            color: 0xfff1cf,
            emissive: 0xffc978,
            emissiveIntensity: 1.05,
            roughness: 0.28,
            metalness: 0.05,
        });
        applyFogLightClearing(this.lanternMat, 0.72);

        this.mats.push(stoneMat, cedarMat, cushionMat, brassMat, this.lanternMat);

        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const p = new THREE.Vector3();
        const s = new THREE.Vector3(1, 1, 1);

        // 1. Stepped mossy-stone footing plinths (buried -0.05m for sloped terrain)
        const stoneParts: MergePartSpec[] = [];
        for (const sx of [-0.78, 0.78] as const) {
            const foot = paintVerticalGradient(
                new THREE.BoxGeometry(0.28, 0.14, 0.64),
                0x46514b,
                0x748178,
            );
            m.makeTranslation(sx, 0.02, 0);
            stoneParts.push({ geo: foot, matrix: m.clone() });

            const cap = paintVerticalGradient(
                new THREE.BoxGeometry(0.22, 0.07, 0.56),
                0x58665e,
                0x86948a,
            );
            m.makeTranslation(sx, 0.12, 0);
            stoneParts.push({ geo: cap, matrix: m.clone() });
        }
        const stoneGeo = mergeGeometryParts(stoneParts);
        const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        this.group.add(stoneMesh);
        this.geos.push(stoneGeo);

        // 2. Aged valley cedar timber bench frame, 3-plank seat, slatted backrest, armrests
        const woodParts: MergePartSpec[] = [];

        // Front & back legs + cross supports
        for (const sx of [-0.78, 0.78] as const) {
            const frontLeg = paintVerticalGradient(
                new THREE.BoxGeometry(0.1, 0.56, 0.1),
                0x463125,
                0x73523d,
            );
            m.makeTranslation(sx, 0.4, 0.2);
            woodParts.push({ geo: frontLeg, matrix: m.clone() });

            const backLeg = paintVerticalGradient(
                new THREE.BoxGeometry(0.1, 0.84, 0.1),
                0x422e23,
                0x6e4e3a,
            );
            e.set(-0.11, 0, 0);
            q.setFromEuler(e);
            p.set(sx, 0.54, -0.22);
            m.compose(p, q, s);
            woodParts.push({ geo: backLeg, matrix: m.clone() });

            // Side apron connecting front & back legs
            const sideBeam = paintVerticalGradient(
                new THREE.BoxGeometry(0.08, 0.09, 0.48),
                0x4e3729,
                0x6f503c,
            );
            m.makeTranslation(sx, 0.34, 0);
            woodParts.push({ geo: sideBeam, matrix: m.clone() });

            // Sculpted armrest with slight overhang
            const arm = paintVerticalGradient(
                new THREE.BoxGeometry(0.13, 0.065, 0.56),
                0x5e4332,
                0x8c674f,
            );
            m.makeTranslation(sx, 0.67, -0.01);
            woodParts.push({ geo: arm, matrix: m.clone() });
        }

        // Lower horizontal stretcher beam
        const stretcher = paintVerticalGradient(
            new THREE.BoxGeometry(1.56, 0.07, 0.08),
            0x443024,
            0x634634,
        );
        m.makeTranslation(0, 0.22, -0.02);
        woodParts.push({ geo: stretcher, matrix: m.clone() });

        // Three wide chamfered-look cedar seat planks (2.06m wide for 2 wanderers)
        for (const pz of [-0.15, 0.01, 0.17] as const) {
            const plank = paintVerticalGradient(
                new THREE.BoxGeometry(2.04, 0.065, 0.14),
                0x5a3f2f,
                0x8f694f,
            );
            m.makeTranslation(0, 0.415, pz);
            woodParts.push({ geo: plank, matrix: m.clone() });
        }

        // Backrest lower & upper curved-look rails
        const backLowRail = paintVerticalGradient(
            new THREE.BoxGeometry(1.74, 0.075, 0.065),
            0x52392a,
            0x795742,
        );
        e.set(-0.14, 0, 0);
        q.setFromEuler(e);
        p.set(0, 0.6, -0.25);
        m.compose(p, q, s);
        woodParts.push({ geo: backLowRail, matrix: m.clone() });

        const backTopRail = paintVerticalGradient(
            new THREE.BoxGeometry(1.94, 0.11, 0.075),
            0x5d4231,
            0x916b51,
        );
        e.set(-0.14, 0, 0);
        q.setFromEuler(e);
        p.set(0, 0.91, -0.295);
        m.compose(p, q, s);
        woodParts.push({ geo: backTopRail, matrix: m.clone() });

        // Seven vertical backrest slats
        for (let i = -3; i <= 3; i++) {
            const slat = paintVerticalGradient(
                new THREE.BoxGeometry(0.11, 0.34, 0.045),
                0x563d2d,
                0x815e47,
            );
            e.set(-0.14, 0, 0);
            q.setFromEuler(e);
            p.set(i * 0.24, 0.75, -0.27);
            m.compose(p, q, s);
            woodParts.push({ geo: slat, matrix: m.clone() });
        }

        // Center backrest lantern finial post (warm valley garden touch)
        const post = paintVerticalGradient(
            new THREE.BoxGeometry(0.08, 0.28, 0.08),
            0x4f3829,
            0x7d5a43,
        );
        m.makeTranslation(0, 1.06, -0.31);
        woodParts.push({ geo: post, matrix: m.clone() });

        const woodGeo = mergeGeometryParts(woodParts);
        const woodMesh = new THREE.Mesh(woodGeo, cedarMat);
        woodMesh.castShadow = true;
        woodMesh.receiveShadow = true;
        this.group.add(woodMesh);
        this.geos.push(woodGeo);

        // 3. Two cozy woven linen-sage cushions clearly marking both seats
        const cushionParts: MergePartSpec[] = [];
        for (const cx of SEAT_LOCAL_X) {
            const pad = paintVerticalGradient(
                new THREE.BoxGeometry(0.64, 0.055, 0.42),
                0x567360,
                0x8ca88e,
            );
            m.makeTranslation(cx, 0.465, 0.01);
            cushionParts.push({ geo: pad, matrix: m.clone() });

            // Subtle cream trim stripe along front edge of cushion
            const trim = paintVerticalGradient(
                new THREE.BoxGeometry(0.62, 0.025, 0.06),
                0xd8ccb0,
                0xf1e8d4,
            );
            m.makeTranslation(cx, 0.482, 0.19);
            cushionParts.push({ geo: trim, matrix: m.clone() });
        }
        const cushionGeo = mergeGeometryParts(cushionParts);
        const cushionMesh = new THREE.Mesh(cushionGeo, cushionMat);
        cushionMesh.castShadow = true;
        cushionMesh.receiveShadow = true;
        this.group.add(cushionMesh);
        this.geos.push(cushionGeo);

        // 4. Brass corner finials & tiny roof cap over the center lantern charm
        const brassParts: MergePartSpec[] = [];
        for (const sx of [-0.94, 0.94] as const) {
            const finial = new THREE.OctahedronGeometry(0.05, 0);
            m.makeTranslation(sx, 0.94, -0.3);
            brassParts.push({ geo: finial, matrix: m.clone() });
        }
        // Avoid ConeGeometry radiusTop=0 r169 bug
        const lanternCap = new THREE.CylinderGeometry(0.025, 0.13, 0.07, 6);
        m.makeTranslation(0, 1.24, -0.31);
        brassParts.push({ geo: lanternCap, matrix: m.clone() });

        const lanternBase = new THREE.CylinderGeometry(0.08, 0.06, 0.04, 6);
        m.makeTranslation(0, 1.09, -0.31);
        brassParts.push({ geo: lanternBase, matrix: m.clone() });

        const brassGeo = mergeGeometryParts(brassParts);
        const brassMesh = new THREE.Mesh(brassGeo, brassMat);
        brassMesh.castShadow = true;
        this.group.add(brassMesh);
        this.geos.push(brassGeo);

        // 5. Warm glowing lantern prism (emissive only — no dynamic PointLight)
        const prismGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.11, 6);
        const prismMesh = new THREE.Mesh(prismGeo, this.lanternMat);
        prismMesh.position.set(0, 1.16, -0.31);
        this.group.add(prismMesh);
        this.geos.push(prismGeo);
    }

    public getSeatWorldTransform(slot: 0 | 1): DoubleBenchSeatTransform {
        this.group.updateMatrixWorld(true);
        this.seatVec.set(SEAT_LOCAL_X[slot], SEAT_LOCAL_Y, SEAT_LOCAL_Z);
        this.seatVec.applyMatrix4(this.group.matrixWorld);
        return {
            x: this.seatVec.x,
            y: this.seatVec.y,
            z: this.seatVec.z,
            facing: this.group.rotation.y,
        };
    }

    public update(elapsedTime: number): void {
        const pulse = 0.92 + 0.08 * Math.sin(elapsedTime * 2.6);
        this.lanternMat.emissiveIntensity = 1.05 * pulse;
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
