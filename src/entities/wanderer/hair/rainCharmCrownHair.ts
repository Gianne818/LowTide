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
 * Continuous, lush, wavy back hair cascade that sweeps smoothly outward OVER
 * the cloak collar and Reed-Weave mantle (zero clipping while sitting or walking),
 * tapering softly into a romantic scalloped V-hem with gentle S-wave ripples.
 */
function createFlowingWavyCascadeGeometry(): THREE.BufferGeometry {
    const uSegs = 40;
    const vSegs = 24;
    const stride = uSegs + 1;
    const faceVerts = (vSegs + 1) * stride;
    const totalVerts = faceVerts * 2;

    const positions = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices: number[] = [];

    // Generous cloak-clearing spine curve draping smoothly over the reed mantle & cloak
    const spine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.085, 0.198),
        new THREE.Vector3(0, -0.015, 0.252),
        new THREE.Vector3(0, -0.125, 0.318),
        new THREE.Vector3(0, -0.245, 0.372),
        new THREE.Vector3(0, -0.355, 0.405),
    ]);

    const sp = new THREE.Vector3();

    for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        spine.getPoint(v, sp);
        const yBase = sp.y;
        const rBack = sp.z;

        // Sweeps slightly wider across mid-back, then tapers gently into a romantic scalloped V-silhouette
        const widthProfile =
            1.04 + 0.12 * Math.sin(v * Math.PI * 0.75) - 0.26 * smoothstep(0.55, 1.0, v);
        const topPinch = smoothstep(0.0, 0.2, v);
        const tipPinch = 1 - 0.72 * smoothstep(0.84, 1.0, v);

        for (let iu = 0; iu <= uSegs; iu++) {
            const u = iu / uSegs;
            const centered = (u - 0.5) * 2; // -1 .. +1
            const absC = Math.abs(centered);
            const ang = centered * widthProfile;
            const sinA = Math.sin(ang);
            const cosA = Math.cos(ang);

            const edgeWeight = Math.pow(Math.sin(u * Math.PI), 0.38);

            // Soft V-hem silhouette + graceful wavy scallops along the bottom
            const vHemLift = Math.pow(absC, 1.55) * 0.105 * smoothstep(0.28, 1.0, v);
            const scallopWave =
                0.014 * Math.cos(centered * Math.PI * 3.5) * smoothstep(0.45, 1.0, v) * edgeWeight;

            // Gentle S-wave billow down the length of the hair
            const sWaveZ =
                0.015 * Math.sin(v * Math.PI * 2.1 + absC * 1.4) * smoothstep(0.16, 0.95, v) * edgeWeight;
            const sWaveX =
                0.008 * Math.sin(v * Math.PI * 2.0) * smoothstep(0.2, 0.95, v) * edgeWeight;
            const strandRipple =
                0.0065 * Math.sin(u * Math.PI * 12 + v * 1.6) * smoothstep(0.15, 0.88, v) * edgeWeight;

            const rx = rBack * 0.85;
            const rz = rBack + sWaveZ + strandRipple;

            const ox = sinA * (rx + strandRipple * 0.6) + sWaveX;
            const oy = yBase + vHemLift + scallopWave;
            const oz = -cosA * rz;

            // Solid double-walled thickness with soft beveled hem
            const thick = 0.03 * topPinch * tipPinch * (0.28 + 0.72 * edgeWeight);
            const ix = ox - sinA * thick * 0.6;
            const iy = oy + 0.006 * (1 - tipPinch);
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

            const sheen = 0.05 * gauss(v, 0.34, 0.16) * edgeWeight;
            const rippleAO =
                0.032 * (0.5 - 0.5 * Math.sin(u * Math.PI * 12 + v * 1.6)) * smoothstep(0.18, 0.9, v);
            const outerShade = THREE.MathUtils.clamp(
                THREE.MathUtils.lerp(0.95, 0.79, smoothstep(0.06, 1.0, v)) + sheen - rippleAO,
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

            const ia = faceVerts + a;
            const ib = faceVerts + b;
            const ic = faceVerts + c;
            const id = faceVerts + d;
            indices.push(ia, ib, id, ib, ic, id);
        }
    }

    // Close bottom wavy hem
    const botRow = vSegs * stride;
    for (let iu = 0; iu < uSegs; iu++) {
        const o0 = botRow + iu;
        const o1 = botRow + iu + 1;
        const i0 = faceVerts + o0;
        const i1 = faceVerts + o1;
        indices.push(o0, o1, i0, o1, i1, i0);
    }

    // Close left/right edges cleanly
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

function buildRainCharmCrown(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const hairParts: THREE.BufferGeometry[] = [];

    // 1. Thick sculpted center-parted hair shell
    hairParts.push(
        createSculptedHairShell({
            baseScale: 1.092,
            sideFullnessGain: 0.034,
            backLoftGain: 0.036,
            sampleHairline: (_signedT, absT) => {
                const frontToSide = smoothstep(0.32, 1.15, absT);
                const sideToBack = smoothstep(1.25, 2.1, absT);
                let hemPhi = 1.24 + 0.56 * frontToSide + 0.16 * sideToBack;

                const partGroove = gauss(absT, 0.0, 0.16);
                const lobeGroove = Math.min(
                    1,
                    0.7 * gauss(absT, 0.62, 0.14) +
                        0.55 * gauss(absT, 1.32, 0.16) +
                        0.42 * gauss(absT, 2.15, 0.2),
                );
                hemPhi -= 0.16 * partGroove + 0.035 * lobeGroove;
                return { hemPhi, partGroove, lobeGroove };
            },
        }),
    );

    // 2. Silky flowing wavy cascade draping cleanly OVER the cloak (zero clipping!)
    hairParts.push(createFlowingWavyCascadeGeometry());

    // 3. Softly parted brow sweeps, flowing cheek locks, and half-up temple twist locks gathering to back clasp
    for (const side of [-1, 1] as const) {
        hairParts.push(
            createBlendedLockGeometry(
                [
                    [side * 0.02, 0.128, HEAD_RZ * 0.94],
                    [side * HEAD_RX * 0.5, 0.098, HEAD_RZ * 1.04],
                    [side * HEAD_RX * 0.94, 0.028, HEAD_RZ * 0.82],
                    [side * HEAD_RX * 1.08, -0.075, HEAD_RZ * 0.48],
                ],
                0.068,
                0.034,
                [0.8, 0.98],
            ),
            createBlendedLockGeometry(
                [
                    [side * HEAD_RX * 0.94, 0.028, HEAD_RZ * 0.48],
                    [side * HEAD_RX * 1.12, -0.07, HEAD_RZ * 0.54],
                    [side * HEAD_RX * 1.05, -0.17, HEAD_RZ * 0.44],
                    [side * HEAD_RX * 1.08, -0.245, HEAD_RZ * 0.34],
                ],
                0.052,
                0.028,
                [0.79, 0.97],
            ),
            // Half-up side-swept hair twist gathering neatly to the back blossom clasp
            createBlendedLockGeometry(
                [
                    [side * HEAD_RX * 1.02, 0.04, 0.02],
                    [side * HEAD_RX * 1.08, 0.018, -HEAD_RZ * 0.62],
                    [side * HEAD_RX * 0.62, -0.008, -HEAD_RZ * 1.18],
                    [side * 0.015, -0.018, -0.258],
                ],
                0.046,
                0.024,
                [0.82, 0.98],
            ),
        );
    }

    const mergedHairGeo = mergeHairGeometries(hairParts);
    geos.push(mergedHairGeo);
    const hairMesh = new THREE.Mesh(mergedHairGeo, material);
    hairMesh.castShadow = true;
    hairMesh.receiveShadow = true;
    group.add(hairMesh);

    // 4. Braided reed & mossy twig circlet with blossoms and glowing soul-wisp charm
    const reedMat = new THREE.MeshStandardMaterial({
        color: 0xb5955a,
        roughness: 0.72,
        metalness: 0.08,
    });
    const mossLeafMat = new THREE.MeshStandardMaterial({
        color: 0x628c6e,
        roughness: 0.68,
    });
    const brassMat = new THREE.MeshStandardMaterial({
        color: 0xebcb7a,
        roughness: 0.3,
        metalness: 0.72,
    });
    const blossomMat = new THREE.MeshStandardMaterial({
        color: 0xf7cdd6,
        emissive: 0x70394a,
        emissiveIntensity: 0.16,
        roughness: 0.52,
    });
    const wispMat = new THREE.MeshStandardMaterial({
        color: 0xdff8ff,
        emissive: 0x7ee0e8,
        emissiveIntensity: 1.35,
        roughness: 0.18,
    });
    const wispHaloMat = new THREE.MeshBasicMaterial({
        color: 0x9ef0f6,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    mats.push(reedMat, mossLeafMat, brassMat, blossomMat, wispMat, wispHaloMat);

    const wreath = new THREE.Group();
    wreath.position.set(0, 0.098, 0.005);
    wreath.rotation.x = -0.18;
    group.add(wreath);

    const ringGeo = new THREE.TorusGeometry(0.208, 0.015, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    const twistGeo = new THREE.TorusGeometry(0.21, 0.0085, 6, 28);
    twistGeo.rotateX(Math.PI / 2);
    geos.push(ringGeo, twistGeo);

    const mainRing = new THREE.Mesh(ringGeo, reedMat);
    mainRing.scale.set(0.96, 1.0, 1.05);
    mainRing.castShadow = true;
    wreath.add(mainRing);

    const brassWire = new THREE.Mesh(twistGeo, brassMat);
    brassWire.position.y = 0.008;
    brassWire.scale.set(0.96, 1.0, 1.05);
    wreath.add(brassWire);

    const leafGeo = new THREE.SphereGeometry(0.022, 8, 6);
    geos.push(leafGeo);
    const leafAngles = [-1.2, -0.7, 0.7, 1.2, 2.3, -2.3];
    for (const a of leafAngles) {
        const leaf = new THREE.Mesh(leafGeo, mossLeafMat);
        leaf.position.set(Math.sin(a) * 0.208, 0.012, Math.cos(a) * 0.218);
        leaf.scale.set(0.55, 0.35, 1.45);
        leaf.rotation.y = a + 0.4;
        leaf.rotation.x = -0.25;
        wreath.add(leaf);
    }

    const petalGeo = new THREE.SphereGeometry(0.016, 7, 6);
    const coreGeo = new THREE.SphereGeometry(0.009, 7, 6);
    geos.push(petalGeo, coreGeo);

    const addBlossom = (parent: THREE.Object3D, scale = 1): void => {
        for (let p = 0; p < 5; p++) {
            const pa = (p / 5) * Math.PI * 2;
            const petal = new THREE.Mesh(petalGeo, blossomMat);
            petal.position.set(Math.cos(pa) * 0.016 * scale, Math.sin(pa) * 0.016 * scale, 0);
            petal.scale.set(scale, scale, 0.42 * scale);
            parent.add(petal);
        }
        const core = new THREE.Mesh(coreGeo, brassMat);
        core.position.z = 0.005 * scale;
        core.scale.setScalar(scale);
        parent.add(core);
    };

    for (const side of [-1, 1] as const) {
        const flower = new THREE.Group();
        flower.position.set(side * 0.125, 0.018, 0.185);
        flower.rotation.set(-0.2, side * 0.55, 0);
        addBlossom(flower, 1.0);
        wreath.add(flower);
    }

    const archGeo = new THREE.TorusGeometry(0.068, 0.0075, 8, 20, Math.PI * 1.15);
    geos.push(archGeo);
    const arch = new THREE.Mesh(archGeo, brassMat);
    arch.position.set(0, 0.072, 0.215);
    arch.rotation.z = Math.PI - Math.PI * 0.075;
    wreath.add(arch);

    const wispGeo = new THREE.OctahedronGeometry(0.024, 1);
    const wispHaloGeo = new THREE.SphereGeometry(0.044, 10, 8);
    geos.push(wispGeo, wispHaloGeo);

    const wisp = new THREE.Mesh(wispGeo, wispMat);
    wisp.position.set(0, 0.095, 0.218);
    wisp.scale.set(0.85, 1.28, 0.85);
    wreath.add(wisp);

    const wispHalo = new THREE.Mesh(wispHaloGeo, wispHaloMat);
    wispHalo.position.copy(wisp.position);
    wreath.add(wispHalo);

    // 5. Delicate back half-up brass & blossom rain-charm clasp where the side twists meet
    const backClasp = new THREE.Group();
    backClasp.position.set(0, -0.015, -0.264);
    backClasp.rotation.x = 0.26;
    group.add(backClasp);

    const barGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.088, 8);
    barGeo.rotateZ(Math.PI / 2);
    const miniBeadGeo = new THREE.OctahedronGeometry(0.013, 0);
    geos.push(barGeo, miniBeadGeo);

    const bar = new THREE.Mesh(barGeo, brassMat);
    backClasp.add(bar);

    const backFlower = new THREE.Group();
    backFlower.position.set(0, 0, -0.012);
    backFlower.rotation.y = Math.PI;
    addBlossom(backFlower, 0.9);
    backClasp.add(backFlower);

    const danglingBead = new THREE.Mesh(miniBeadGeo, wispMat);
    danglingBead.position.set(0, -0.032, -0.012);
    danglingBead.scale.set(0.82, 1.22, 0.82);
    backClasp.add(danglingBead);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'rainCharmCrown',
    label: 'Rain-Charm Crown',
    description: 'Flowing wavy valley hair with a half-up blossom clasp, reed wreath, and glowing wisp charm',
    order: 30,
    build: buildRainCharmCrown,
};
