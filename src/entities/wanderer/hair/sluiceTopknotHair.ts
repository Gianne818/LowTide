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

function buildSluiceTopknot(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const hairParts: THREE.BufferGeometry[] = [];

    // 1. Thick sculpted half-up base shell with lobe grooves
    hairParts.push(
        createSculptedHairShell({
            baseScale: 1.095,
            sideFullnessGain: 0.036,
            backLoftGain: 0.034,
            sampleHairline: (signedT, absT) => {
                const frontToSide = smoothstep(0.35, 1.25, absT);
                const sideToBack = smoothstep(1.3, 2.2, absT);
                let hemPhi = 1.34 + 0.44 * frontToSide + 0.24 * sideToBack;

                const partGroove = gauss(signedT, -0.22, 0.16);
                const lobeGroove = Math.min(
                    1,
                    0.75 * gauss(absT, 0.56, 0.13) +
                        0.65 * gauss(absT, 1.25, 0.15) +
                        0.55 * gauss(absT, 2.05, 0.16) +
                        0.5 * gauss(absT, 2.75, 0.15),
                );
                hemPhi -= 0.18 * partGroove + 0.06 * lobeGroove;
                return { hemPhi, partGroove, lobeGroove };
            },
        }),
    );

    // 2. Tousled off-center brow bangs
    hairParts.push(
        createBlendedLockGeometry(
            [
                [-0.035, 0.145, HEAD_RZ * 0.92],
                [0.048, 0.105, HEAD_RZ * 1.05],
                [HEAD_RX * 0.72, 0.04, HEAD_RZ * 0.92],
                [HEAD_RX * 1.02, -0.045, HEAD_RZ * 0.56],
            ],
            0.072,
            0.034,
            [0.8, 0.98],
        ),
        createBlendedLockGeometry(
            [
                [-0.048, 0.138, HEAD_RZ * 0.94],
                [-HEAD_RX * 0.52, 0.09, HEAD_RZ * 1.02],
                [-HEAD_RX * 0.98, 0.01, HEAD_RZ * 0.72],
            ],
            0.064,
            0.032,
            [0.8, 0.98],
        ),
    );

    // 3. Relaxed feathered shoulder-grazing back waves (sculpted 3D locks, no flap!)
    const napeAngles = [-0.9, -0.48, 0, 0.48, 0.9];
    for (let k = 0; k < napeAngles.length; k++) {
        const a = napeAngles[k]!;
        const sinA = Math.sin(a);
        const cosA = Math.cos(a);
        const centerFactor = 1 - Math.abs(a) / 1.1;
        hairParts.push(
            createBlendedLockGeometry(
                [
                    [sinA * HEAD_RX * 0.94, -0.01, -cosA * HEAD_RZ * 0.94],
                    [sinA * HEAD_RX * 1.12, -0.1, -cosA * HEAD_RZ * 1.12],
                    [sinA * HEAD_RX * 1.18, -0.21 - centerFactor * 0.04, -cosA * HEAD_RZ * 1.2],
                ],
                0.088 + centerFactor * 0.016,
                0.044,
                [0.78, 0.96],
            ),
        );
    }

    // 4. Loose messy tails spilling from the half-up topknot
    hairParts.push(
        createBlendedLockGeometry(
            [
                [0.0, HEAD_RY * 1.32, -0.068],
                [0.022, HEAD_RY * 1.46, -0.148],
                [0.036, HEAD_RY * 1.24, -0.23],
                [0.014, HEAD_RY * 0.88, -0.26],
            ],
            0.084,
            0.042,
            [0.8, 0.98],
        ),
        createBlendedLockGeometry(
            [
                [-0.016, HEAD_RY * 1.3, -0.072],
                [-0.052, HEAD_RY * 1.4, -0.14],
                [-0.072, HEAD_RY * 1.18, -0.21],
            ],
            0.062,
            0.032,
            [0.79, 0.97],
        ),
    );

    const mergedHairGeo = mergeHairGeometries(hairParts);
    geos.push(mergedHairGeo);
    const hairMesh = new THREE.Mesh(mergedHairGeo, material);
    hairMesh.castShadow = true;
    hairMesh.receiveShadow = true;
    group.add(hairMesh);

    const ahogeGeos = addAhogeStrands(group, material, [
        {
            points: [
                [0.016, HEAD_RY * 1.12, 0.035],
                [0.048, HEAD_RY * 1.34, 0.012],
                [0.072, HEAD_RY * 1.36, -0.035],
            ],
            width: 0.026,
            thickness: 0.014,
        },
    ]);
    geos.push(...ahogeGeos);

    // 5. Chunky half-up topknot perched at upper-rear crown
    const knotGeo = paintGrayscale(new THREE.SphereGeometry(0.088, 14, 12), -0.09, 0.09);
    geos.push(knotGeo);
    const knot = new THREE.Mesh(knotGeo, material);
    knot.scale.set(1.05, 0.94, 1.15);
    knot.position.set(0, HEAD_RY * 1.3, -0.075);
    knot.castShadow = true;
    knot.receiveShadow = true;
    group.add(knot);

    // 6. Mossy valley cloth band & trailing ribbon tails
    const clothMat = new THREE.MeshStandardMaterial({
        color: 0x4c6b5e,
        roughness: 0.82,
    });
    const brassMat = new THREE.MeshStandardMaterial({
        color: 0xe2be6b,
        roughness: 0.34,
        metalness: 0.65,
    });
    mats.push(clothMat, brassMat);

    const bandGeo = new THREE.TorusGeometry(0.068, 0.018, 8, 18);
    geos.push(bandGeo);
    const band = new THREE.Mesh(bandGeo, clothMat);
    band.position.set(0, HEAD_RY * 1.14, -0.068);
    band.rotation.x = Math.PI / 2 - 0.32;
    group.add(band);

    const claspGeo = new THREE.SphereGeometry(0.015, 8, 8);
    geos.push(claspGeo);
    const clasp = new THREE.Mesh(claspGeo, brassMat);
    clasp.position.set(0, HEAD_RY * 1.1, -0.135);
    group.add(clasp);

    const tailGeo = new THREE.BoxGeometry(0.022, 0.11, 0.008);
    geos.push(tailGeo);
    const tailL = new THREE.Mesh(tailGeo, clothMat);
    tailL.position.set(-0.025, HEAD_RY * 0.9, -0.165);
    tailL.rotation.set(0.28, 0, -0.22);
    const tailR = new THREE.Mesh(tailGeo, clothMat);
    tailR.position.set(0.024, HEAD_RY * 0.93, -0.162);
    tailR.rotation.set(0.24, 0, 0.25);
    group.add(tailL, tailR);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'sluiceTopknot',
    label: 'Sluice Topknot',
    description: 'Relaxed shoulder waves with a half-up topknot tied in mossy valley cloth',
    order: 29,
    build: buildSluiceTopknot,
};
