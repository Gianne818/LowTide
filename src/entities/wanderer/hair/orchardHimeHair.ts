import * as THREE from 'three';
import {
    createBlendedLockGeometry,
    createSculptedHairShell,
    mergeHairGeometries,
    WANDERER_HEAD_RX as HEAD_RX,
    WANDERER_HEAD_RZ as HEAD_RZ,
    type HairStyleBuildResult,
    type HairStyleDefinition,
} from './HairStyle';

function smoothstep(e0: number, e1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
}

function gauss(x: number, center: number, width: number): number {
    const d = (x - center) / width;
    return Math.exp(-(d * d));
}

/**
 * Builds a continuous, thick, silky straight Hime back veil that merges seamlessly
 * into the crown shell and sweeps outward cleanly OVER the cloak collar & reed mantle
 * with zero clipping and a crisp straight horizontal hime cut.
 */
function createSilkyHimeVeilGeometry(): THREE.BufferGeometry {
    const uSegs = 36;
    const vSegs = 22;
    const stride = uSegs + 1;
    const faceVerts = (vSegs + 1) * stride;
    const totalVerts = faceVerts * 2; // outer face + inner face

    const positions = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices: number[] = [];

    // Cloak-clearing spine curve (y, radialBackDist) matching Crescent Crown clearance
    const spineY = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.105, 0.196),
        new THREE.Vector3(0, 0.015, 0.236),
        new THREE.Vector3(0, -0.105, 0.296),
        new THREE.Vector3(0, -0.225, 0.352),
        new THREE.Vector3(0, -0.345, 0.392),
    ]);

    const halfSpanBase = 1.06;
    const sp = new THREE.Vector3();

    for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        spineY.getPoint(v, sp);
        const yBase = sp.y;
        const rBack = sp.z;

        // Veil widens gently from crown to shoulders for a lush straight hime drape
        const halfSpan = halfSpanBase + 0.14 * smoothstep(0.15, 0.95, v);
        // Thickness tapers neatly to zero at top root & side edges, staying plump along the hem
        const topPinch = smoothstep(0.0, 0.18, v);
        const hemBevel = 1 - 0.52 * smoothstep(0.92, 1.0, v);

        for (let iu = 0; iu <= uSegs; iu++) {
            const u = iu / uSegs;
            const ang = (u - 0.5) * 2 * halfSpan; // -halfSpan .. +halfSpan
            const sinA = Math.sin(ang);
            const cosA = Math.cos(ang);

            // Soft edge contour so left/right borders curve cleanly without sharp corners
            const edgeWeight = Math.pow(Math.sin(u * Math.PI), 0.32);
            const sideLift = (1 - edgeWeight) * 0.045 * smoothstep(0.25, 1.0, v);

            // Delicate vertical silky strand fluting (subtle sheen, never separated tubes)
            const flute =
                (0.0042 * Math.sin(u * Math.PI * 16) + 0.0022 * Math.cos(u * Math.PI * 9)) *
                smoothstep(0.14, 0.85, v) *
                edgeWeight;

            // Horizontal elliptical arch around the back of the head & shoulders
            const rx = rBack * (0.86 + 0.08 * v);
            const rz = rBack;

            const ox = sinA * (rx + flute);
            const oy = yBase + sideLift;
            const oz = -cosA * (rz + flute);

            // Real solid hair-veil thickness pushing the inner face forward (+Z / inward)
            const thick = 0.028 * topPinch * hemBevel * (0.35 + 0.65 * edgeWeight);
            const ix = ox - sinA * thick * 0.65;
            const iy = oy + 0.004 * (1 - hemBevel);
            const iz = oz + cosA * thick;

            const outerIdx = iv * stride + iu;
            const innerIdx = faceVerts + outerIdx;

            positions[outerIdx * 3] = ox;
            positions[outerIdx * 3 + 1] = oy;
            positions[outerIdx * 3 + 2] = oz;

            positions[innerIdx * 3] = ix;
            positions[innerIdx * 3 + 1] = iy;
            positions[innerIdx * 3 + 2] = iz;

            uvs[outerIdx * 2] = u;
            uvs[outerIdx * 2 + 1] = v;
            uvs[innerIdx * 2] = u;
            uvs[innerIdx * 2 + 1] = v;

            // Silky anime-style top-to-bottom gradient + subtle halo highlight band + strand AO
            const haloSheen = 0.045 * gauss(v, 0.32, 0.14) * edgeWeight;
            const strandAO = 0.025 * (0.5 - 0.5 * Math.sin(u * Math.PI * 16)) * smoothstep(0.15, 0.9, v);
            const outerShade = THREE.MathUtils.clamp(
                THREE.MathUtils.lerp(0.95, 0.79, smoothstep(0.05, 1.0, v)) + haloSheen - strandAO,
                0.72,
                0.99,
            );
            colors[outerIdx * 3] = outerShade;
            colors[outerIdx * 3 + 1] = outerShade;
            colors[outerIdx * 3 + 2] = outerShade;

            const innerShade = THREE.MathUtils.clamp(outerShade - 0.12, 0.64, 0.88);
            colors[innerIdx * 3] = innerShade;
            colors[innerIdx * 3 + 1] = innerShade;
            colors[innerIdx * 3 + 2] = innerShade;
        }
    }

    // Outer face: outward normal toward -Z -> (a, d, b, d, c, b)
    for (let iv = 0; iv < vSegs; iv++) {
        for (let iu = 0; iu < uSegs; iu++) {
            const a = iv * stride + iu;
            const b = (iv + 1) * stride + iu;
            const c = (iv + 1) * stride + (iu + 1);
            const d = iv * stride + (iu + 1);
            indices.push(a, d, b, d, c, b);

            // Inner face: reversed winding facing +Z
            const ia = faceVerts + a;
            const ib = faceVerts + b;
            const ic = faceVerts + c;
            const id = faceVerts + d;
            indices.push(ia, ib, id, ib, ic, id);
        }
    }

    // Close the crisp straight hime bottom hem (iv = vSegs)
    const botRow = vSegs * stride;
    for (let iu = 0; iu < uSegs; iu++) {
        const o0 = botRow + iu;
        const o1 = botRow + iu + 1;
        const i0 = faceVerts + o0;
        const i1 = faceVerts + o1;
        indices.push(o0, o1, i0, o1, i1, i0);
    }

    // Close left (iu = 0) and right (iu = uSegs) edges cleanly
    for (let iv = 0; iv < vSegs; iv++) {
        const lo0 = iv * stride;
        const lo1 = (iv + 1) * stride;
        const li0 = faceVerts + lo0;
        const li1 = faceVerts + lo1;
        indices.push(lo0, lo1, li0, lo1, li1, li0);

        const ro0 = iv * stride + uSegs;
        const ro1 = (iv + 1) * stride + uSegs;
        const ri0 = faceVerts + ro0;
        const ri1 = faceVerts + ro1;
        indices.push(ro0, ri0, ro1, ri0, ri1, ro1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function buildOrchardHime(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const hairParts: THREE.BufferGeometry[] = [];

    // 1. Thick sculpted crown shell with crisp straight-across brow bangs
    hairParts.push(
        createSculptedHairShell({
            baseScale: 1.095,
            sideFullnessGain: 0.03,
            backLoftGain: 0.036,
            sampleHairline: (_signedT, absT) => {
                const frontToSide = smoothstep(0.55, 0.92, absT);
                const sideToBack = smoothstep(1.35, 2.05, absT);
                let hemPhi = 1.44 + 0.42 * frontToSide + 0.14 * sideToBack;

                const bangNotch =
                    0.5 * gauss(absT, 0.22, 0.065) +
                    0.7 * gauss(absT, 0.56, 0.075);
                const lobeGroove = Math.min(
                    1,
                    bangNotch +
                        0.45 * gauss(absT, 1.2, 0.14) +
                        0.38 * gauss(absT, 2.15, 0.2),
                );
                hemPhi -= 0.045 * bangNotch;
                return { hemPhi, partGroove: 0, lobeGroove };
            },
        }),
    );

    // 2. Silky continuous straight Hime back veil draping cleanly OVER the cloak
    hairParts.push(createSilkyHimeVeilGeometry());

    // 3. Crisp blunt-cut cheek-framing hime sidelocks
    for (const side of [-1, 1] as const) {
        hairParts.push(
            createBlendedLockGeometry(
                [
                    [side * HEAD_RX * 0.94, 0.062, HEAD_RZ * 0.48],
                    [side * HEAD_RX * 1.11, -0.02, HEAD_RZ * 0.52],
                    [side * HEAD_RX * 1.09, -0.12, HEAD_RZ * 0.46],
                    [side * HEAD_RX * 1.01, -0.205, HEAD_RZ * 0.36],
                ],
                0.084,
                0.042,
                [0.8, 0.97],
                true,
            ),
            createBlendedLockGeometry(
                [
                    [side * HEAD_RX * 0.84, 0.085, HEAD_RZ * 0.7],
                    [side * HEAD_RX * 1.01, -0.01, HEAD_RZ * 0.68],
                    [side * HEAD_RX * 0.99, -0.11, HEAD_RZ * 0.6],
                    [side * HEAD_RX * 0.92, -0.175, HEAD_RZ * 0.48],
                ],
                0.048,
                0.026,
                [0.82, 0.98],
                true,
            ),
        );
    }

    const mergedHairGeo = mergeHairGeometries(hairParts);
    geos.push(mergedHairGeo);
    const hairMesh = new THREE.Mesh(mergedHairGeo, material);
    hairMesh.castShadow = true;
    hairMesh.receiveShadow = true;
    group.add(hairMesh);

    // 4. Orchard blossom hair clip (front-right temple) + traditional vermilion silk ribbon bow on the back
    const petalMat = new THREE.MeshStandardMaterial({
        color: 0xf6c9d2,
        emissive: 0x6e3b48,
        emissiveIntensity: 0.16,
        roughness: 0.55,
    });
    const centerMat = new THREE.MeshStandardMaterial({
        color: 0xf4cf6b,
        emissive: 0xd99b2a,
        emissiveIntensity: 0.35,
        roughness: 0.38,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
        color: 0xc24f3c,
        roughness: 0.68,
        side: THREE.DoubleSide,
    });
    mats.push(petalMat, centerMat, ribbonMat);

    const petalGeo = new THREE.SphereGeometry(0.017, 8, 6);
    const centerGeo = new THREE.SphereGeometry(0.009, 8, 6);
    geos.push(petalGeo, centerGeo);

    const buildBlossom = (parent: THREE.Object3D, scale = 1): void => {
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            const p = new THREE.Mesh(petalGeo, petalMat);
            p.position.set(Math.cos(a) * 0.017 * scale, Math.sin(a) * 0.017 * scale, 0);
            p.scale.set(scale, scale, 0.42 * scale);
            parent.add(p);
        }
        const core = new THREE.Mesh(centerGeo, centerMat);
        core.position.z = 0.006 * scale;
        core.scale.setScalar(scale);
        parent.add(core);
    };

    const frontBlossom = new THREE.Group();
    frontBlossom.position.set(HEAD_RX * 1.05, 0.068, HEAD_RZ * 0.56);
    frontBlossom.rotation.set(0.15, 0.92, -0.2);
    buildBlossom(frontBlossom, 1.0);
    group.add(frontBlossom);

    // Elegant half-back vermilion ribbon bow & blossom accent resting cleanly atop the silky hime veil
    const backBow = new THREE.Group();
    backBow.position.set(0, -0.02, -0.258);
    backBow.rotation.x = 0.24;
    group.add(backBow);

    const loopGeo = new THREE.TorusGeometry(0.032, 0.011, 8, 16);
    const tailGeo = new THREE.BoxGeometry(0.024, 0.145, 0.006);
    geos.push(loopGeo, tailGeo);

    for (const side of [-1, 1] as const) {
        const loop = new THREE.Mesh(loopGeo, ribbonMat);
        loop.position.set(side * 0.036, 0.004, 0);
        loop.scale.set(1.25, 0.72, 0.58);
        loop.rotation.z = side * -0.18;
        loop.castShadow = true;
        backBow.add(loop);

        const tail = new THREE.Mesh(tailGeo, ribbonMat);
        tail.position.set(side * 0.026, -0.075, -0.008);
        tail.rotation.set(0.12, 0, side * 0.18);
        backBow.add(tail);
    }

    const backBlossom = new THREE.Group();
    backBlossom.position.set(0, 0.004, -0.014);
    backBlossom.rotation.y = Math.PI;
    buildBlossom(backBlossom, 0.92);
    backBow.add(backBlossom);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'orchardHime',
    label: 'Orchard Hime',
    description: 'Blunt brow bangs, sculpted cheek sidelocks, and a silky straight back veil with ribbon bow',
    order: 28,
    build: buildOrchardHime,
};
