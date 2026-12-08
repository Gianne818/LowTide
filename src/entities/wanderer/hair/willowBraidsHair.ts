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

function buildWillowBraids(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const hairParts: THREE.BufferGeometry[] = [];

    // 1. Thick sculpted middle-parted crown shell with back center part
    hairParts.push(
        createSculptedHairShell({
            baseScale: 1.092,
            sideFullnessGain: 0.036,
            backLoftGain: 0.028,
            sampleHairline: (_signedT, absT) => {
                const frontToSide = smoothstep(0.25, 1.15, absT);
                const sideToBack = smoothstep(1.2, 2.05, absT);
                let hemPhi = 1.24 + 0.56 * frontToSide + 0.4 * sideToBack;

                const partGroove = gauss(absT, 0.0, 0.15) + 0.7 * gauss(Math.PI - absT, 0.0, 0.18);
                const lobeGroove = Math.min(
                    1,
                    0.7 * gauss(absT, 0.62, 0.14) +
                        0.6 * gauss(absT, 1.38, 0.16) +
                        0.5 * gauss(absT, 2.28, 0.18),
                );
                hemPhi -= 0.15 * gauss(absT, 0.0, 0.15) + 0.04 * lobeGroove;
                return { hemPhi, partGroove, lobeGroove };
            },
        }),
    );

    // 2. Soft middle-parted bangs sweeping gently past the brows
    for (const side of [-1, 1] as const) {
        hairParts.push(
            createBlendedLockGeometry(
                [
                    [side * 0.012, 0.135, HEAD_RZ * 0.95],
                    [side * HEAD_RX * 0.44, 0.1, HEAD_RZ * 1.04],
                    [side * HEAD_RX * 0.86, 0.03, HEAD_RZ * 0.86],
                    [side * HEAD_RX * 1.04, -0.055, HEAD_RZ * 0.54],
                ],
                0.068,
                0.032,
                [0.8, 0.98],
            ),
        );
    }
    hairParts.push(
        createBlendedLockGeometry(
            [
                [0.0, 0.145, HEAD_RZ * 0.94],
                [0.016, 0.095, HEAD_RZ * 1.05],
                [0.008, 0.04, HEAD_RZ * 1.03],
            ],
            0.036,
            0.018,
            [0.82, 0.99],
        ),
    );

    const mergedHairGeo = mergeHairGeometries(hairParts);
    geos.push(mergedHairGeo);
    const hairMesh = new THREE.Mesh(mergedHairGeo, material);
    hairMesh.castShadow = true;
    hairMesh.receiveShadow = true;
    group.add(hairMesh);

    const cordMat = new THREE.MeshStandardMaterial({
        color: 0xc95b42,
        roughness: 0.72,
    });
    const brassMat = new THREE.MeshStandardMaterial({
        color: 0xe6c36f,
        roughness: 0.34,
        metalness: 0.68,
    });
    mats.push(cordMat, brassMat);

    // 3. Sculpted chunky low twin braids draping forward over the shoulders
    const beadGeo = paintGrayscale(new THREE.SphereGeometry(0.044, 12, 10), -0.05, 0.05);
    const tipGeo = paintGrayscale(new THREE.CylinderGeometry(0.022, 0.005, 0.075, 10), -0.04, 0.04);
    const wrapGeo = new THREE.TorusGeometry(0.028, 0.008, 8, 16);
    const ringGeo = new THREE.TorusGeometry(0.025, 0.005, 6, 14);
    geos.push(beadGeo, tipGeo, wrapGeo, ringGeo);

    for (const side of [-1, 1] as const) {
        const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * HEAD_RX * 0.92, -0.065, -HEAD_RZ * 0.62),
            new THREE.Vector3(side * HEAD_RX * 1.15, -0.155, -HEAD_RZ * 0.25),
            new THREE.Vector3(side * HEAD_RX * 1.16, -0.255, HEAD_RZ * 0.14),
            new THREE.Vector3(side * HEAD_RX * 1.05, -0.365, HEAD_RZ * 0.36),
            new THREE.Vector3(side * HEAD_RX * 0.96, -0.455, HEAD_RZ * 0.44),
        ]);

        const segments = 7;
        for (let i = 0; i < segments; i++) {
            const t = i / (segments - 1);
            const pt = curve.getPoint(t);
            const tan = curve.getTangent(t);
            const scale = THREE.MathUtils.lerp(1.06, 0.66, t);
            const weaveOffset = (i % 2 === 0 ? 1 : -1) * 0.008 * side;

            const seg = new THREE.Mesh(beadGeo, material);
            seg.position.set(pt.x + weaveOffset, pt.y, pt.z);
            seg.scale.set(scale * 0.92, scale * 1.18, scale * 0.88);
            seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), tan);
            seg.castShadow = true;
            seg.receiveShadow = true;
            group.add(seg);
        }

        const tiePt = curve.getPoint(0.84);
        const tieTan = curve.getTangent(0.84);
        const tieQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), tieTan);

        const cord = new THREE.Mesh(wrapGeo, cordMat);
        cord.position.copy(tiePt);
        cord.quaternion.copy(tieQuat);
        cord.rotateX(Math.PI / 2);
        group.add(cord);

        const brass = new THREE.Mesh(ringGeo, brassMat);
        brass.position.copy(tiePt).addScaledVector(tieTan, 0.014);
        brass.quaternion.copy(tieQuat);
        brass.rotateX(Math.PI / 2);
        group.add(brass);

        const tipPt = curve.getPoint(1.0);
        const tipTan = curve.getTangent(1.0);
        const tip = new THREE.Mesh(tipGeo, material);
        tip.position.copy(tipPt).addScaledVector(tipTan, 0.025);
        tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), tipTan);
        tip.castShadow = true;
        group.add(tip);
    }

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'willowBraids',
    label: 'Willow Braids',
    description: 'Soft parted bangs with twin low braids bound in terracotta cord and brass',
    order: 27,
    build: buildWillowBraids,
};
