import * as THREE from 'three';
import {
    addAhogeStrands,
    createBlendedLockGeometry,
    createSculptedHairShell,
    mergeHairGeometries,
    WANDERER_HEAD_RX as HEAD_RX,
    WANDERER_HEAD_RY as HEAD_RY,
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

function paintGrayscale(geo: THREE.BufferGeometry, minY: number, maxY: number): THREE.BufferGeometry {
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const span = Math.max(0.001, maxY - minY);
    for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getY(i) - minY) / span, 0, 1);
        const shade = THREE.MathUtils.lerp(0.8, 0.99, t);
        colors[i * 3] = shade;
        colors[i * 3 + 1] = shade;
        colors[i * 3 + 2] = shade;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
}

function buildLanternPinBun(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const hairParts: THREE.BufferGeometry[] = [];

    // 1. Sleek thick sculpted crown shell with center part & gentle lobe grooves
    hairParts.push(
        createSculptedHairShell({
            baseScale: 1.088,
            sideFullnessGain: 0.03,
            backLoftGain: 0.026,
            sampleHairline: (_signedT, absT) => {
                const frontToSide = smoothstep(0.28, 1.15, absT);
                const sideToBack = smoothstep(1.2, 2.05, absT);
                let hemPhi = 1.24 + 0.54 * frontToSide + 0.44 * sideToBack;

                const partGroove = gauss(absT, 0.0, 0.15);
                const lobeGroove = Math.min(
                    1,
                    0.65 * gauss(absT, 0.65, 0.14) +
                        0.55 * gauss(absT, 1.45, 0.16) +
                        0.5 * gauss(absT, 2.35, 0.18),
                );
                hemPhi -= 0.15 * partGroove + 0.035 * lobeGroove;
                return { hemPhi, partGroove, lobeGroove };
            },
        }),
    );

    // 2. Soft parted curtain bangs & cheek-tucked wisps
    for (const side of [-1, 1] as const) {
        hairParts.push(
            createBlendedLockGeometry(
                [
                    [side * 0.015, 0.132, HEAD_RZ * 0.95],
                    [side * HEAD_RX * 0.48, 0.095, HEAD_RZ * 1.03],
                    [side * HEAD_RX * 0.9, 0.02, HEAD_RZ * 0.82],
                    [side * HEAD_RX * 1.04, -0.065, HEAD_RZ * 0.48],
                ],
                0.066,
                0.032,
                [0.8, 0.98],
            ),
            createBlendedLockGeometry(
                [
                    [side * HEAD_RX * 0.94, 0.015, HEAD_RZ * 0.44],
                    [side * HEAD_RX * 1.06, -0.075, HEAD_RZ * 0.42],
                    [side * HEAD_RX * 0.98, -0.155, HEAD_RZ * 0.28],
                ],
                0.042,
                0.022,
                [0.79, 0.97],
            ),
        );
    }

    const mergedHairGeo = mergeHairGeometries(hairParts);
    geos.push(mergedHairGeo);
    const hairMesh = new THREE.Mesh(mergedHairGeo, material);
    hairMesh.castShadow = true;
    hairMesh.receiveShadow = true;
    group.add(hairMesh);

    const ahogeGeos = addAhogeStrands(group, material, [
        {
            points: [
                [0.0, HEAD_RY * 1.04, -0.015],
                [0.018, HEAD_RY * 1.2, -0.048],
                [0.036, HEAD_RY * 1.24, -0.092],
            ],
            width: 0.026,
            thickness: 0.014,
        },
    ]);
    geos.push(...ahogeGeos);

    // 3. Chunky low nape chignon bun & sculpted twist ring
    const bunGeo = paintGrayscale(new THREE.SphereGeometry(0.108, 16, 14), -0.11, 0.11);
    geos.push(bunGeo);
    const bun = new THREE.Mesh(bunGeo, material);
    bun.scale.set(1.16, 0.88, 0.96);
    bun.position.set(0, -0.068, -HEAD_RZ * 1.12);
    bun.castShadow = true;
    bun.receiveShadow = true;
    group.add(bun);

    const wrapGeo = paintGrayscale(new THREE.TorusGeometry(0.088, 0.026, 10, 20), -0.1, 0.1);
    geos.push(wrapGeo);
    const wrap = new THREE.Mesh(wrapGeo, material);
    wrap.position.set(0, -0.064, -HEAD_RZ * 1.03);
    wrap.scale.set(1.06, 0.86, 1);
    wrap.castShadow = true;
    group.add(wrap);

    // 4. Lacquered cedar & brass hairpin piercing the bun with glowing lantern bead
    const cedarMat = new THREE.MeshStandardMaterial({
        color: 0x6b3a2a,
        roughness: 0.42,
        metalness: 0.12,
    });
    const brassMat = new THREE.MeshStandardMaterial({
        color: 0xe6c36f,
        roughness: 0.3,
        metalness: 0.72,
    });
    const lanternGlowMat = new THREE.MeshStandardMaterial({
        color: 0xffdf99,
        emissive: 0xffa838,
        emissiveIntensity: 1.05,
        roughness: 0.25,
    });
    const cordMat = new THREE.MeshStandardMaterial({
        color: 0xc24f3c,
        roughness: 0.78,
    });
    mats.push(cedarMat, brassMat, lanternGlowMat, cordMat);

    const pinGroup = new THREE.Group();
    pinGroup.position.set(0, -0.062, -HEAD_RZ * 1.16);
    pinGroup.rotation.z = 0.28;
    group.add(pinGroup);

    const shaftGeo = new THREE.CylinderGeometry(0.0065, 0.0045, 0.34, 8);
    shaftGeo.rotateZ(Math.PI / 2);
    geos.push(shaftGeo);
    const shaft = new THREE.Mesh(shaftGeo, cedarMat);
    shaft.castShadow = true;
    pinGroup.add(shaft);

    const capRingGeo = new THREE.CylinderGeometry(0.011, 0.009, 0.024, 10);
    capRingGeo.rotateZ(Math.PI / 2);
    geos.push(capRingGeo);
    const capRing = new THREE.Mesh(capRingGeo, brassMat);
    capRing.position.set(0.145, 0, 0);
    pinGroup.add(capRing);

    const beadGeo = new THREE.OctahedronGeometry(0.022, 1);
    geos.push(beadGeo);
    const bead = new THREE.Mesh(beadGeo, lanternGlowMat);
    bead.position.set(0.172, 0, 0);
    bead.scale.set(1.0, 1.18, 1.0);
    pinGroup.add(bead);

    const beadCapGeo = new THREE.CylinderGeometry(0.013, 0.016, 0.009, 8);
    geos.push(beadCapGeo);
    const beadTop = new THREE.Mesh(beadCapGeo, brassMat);
    beadTop.position.set(0.172, 0.024, 0);
    const beadBot = new THREE.Mesh(beadCapGeo, brassMat);
    beadBot.position.set(0.172, -0.024, 0);
    pinGroup.add(beadTop, beadBot);

    const tasselGeo = new THREE.CylinderGeometry(0.004, 0.011, 0.055, 8);
    geos.push(tasselGeo);
    const tassel = new THREE.Mesh(tasselGeo, cordMat);
    tassel.position.set(0.172, -0.056, 0);
    tassel.rotation.z = -0.28;
    pinGroup.add(tassel);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'lanternPinBun',
    label: 'Lantern Pin Bun',
    description: 'Low nape chignon pierced with a cedar hairpin and glowing amber lantern bead',
    order: 26,
    build: buildLanternPinBun,
};
