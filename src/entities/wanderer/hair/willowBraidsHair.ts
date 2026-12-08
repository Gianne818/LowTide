import * as THREE from 'three';
import {
    addAhogeStrands,
    type AhogeSpec,
    type HairStyleBuildResult,
    type HairStyleDefinition,
} from './HairStyle';

const HEAD_RX = 0.18236;
const HEAD_RY = 0.1786;
const HEAD_RZ = 0.1974;

const BANG_STRANDS: readonly AhogeSpec[] = [
    // Soft middle-parted bangs sweeping gently past the brows
    {
        points: [
            [0.01, 0.135, HEAD_RZ * 0.96],
            [HEAD_RX * 0.42, 0.105, HEAD_RZ * 1.02],
            [HEAD_RX * 0.84, 0.036, HEAD_RZ * 0.86],
            [HEAD_RX * 1.01, -0.045, HEAD_RZ * 0.56],
        ],
        width: 0.052,
        thickness: 0.024,
    },
    {
        points: [
            [-0.01, 0.135, HEAD_RZ * 0.96],
            [-HEAD_RX * 0.42, 0.105, HEAD_RZ * 1.02],
            [-HEAD_RX * 0.84, 0.036, HEAD_RZ * 0.86],
            [-HEAD_RX * 1.01, -0.045, HEAD_RZ * 0.56],
        ],
        width: 0.052,
        thickness: 0.024,
    },
    // Soft small center wisp
    {
        points: [
            [0.0, 0.145, HEAD_RZ * 0.95],
            [0.016, 0.095, HEAD_RZ * 1.04],
            [0.008, 0.045, HEAD_RZ * 1.02],
        ],
        width: 0.024,
        thickness: 0.013,
    },
];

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

function buildPartedCrownCap(): THREE.BufferGeometry {
    const rings = 20;
    const segs = 36;
    const stride = segs + 1;
    const vertCount = (rings + 1) * stride;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let ir = 0; ir <= rings; ir++) {
        const v = ir / rings;
        for (let is = 0; is <= segs; is++) {
            const u = is / segs;
            const theta = u * Math.PI * 2;
            const signedT = Math.atan2(Math.sin(theta), Math.cos(theta));
            const absT = Math.abs(signedT);

            const frontToSide = smoothstep(0.25, 1.15, absT);
            const sideToBack = smoothstep(1.15, 2.05, absT);
            let hemPhi = 1.22 + 0.56 * frontToSide + 0.54 * sideToBack;
            const partGroove = gauss(absT, 0.0, 0.14) + 0.65 * gauss(Math.PI - absT, 0.0, 0.16);
            hemPhi -= 0.15 * gauss(absT, 0.0, 0.15);

            const phi = v * hemPhi;
            const sinP = Math.sin(phi);
            const cosP = Math.cos(phi);
            const shell = 1.08 + 0.028 * smoothstep(0.2, 0.9, v) - 0.025 * partGroove * smoothstep(0.1, 0.85, v);

            const idx = ir * stride + is;
            positions[idx * 3] = Math.sin(theta) * sinP * HEAD_RX * shell;
            positions[idx * 3 + 1] = cosP * HEAD_RY * shell + 0.008;
            positions[idx * 3 + 2] = Math.cos(theta) * sinP * HEAD_RZ * shell;

            const shade = THREE.MathUtils.lerp(0.98, 0.83, smoothstep(0.15, 1.0, v)) - 0.045 * partGroove;
            colors[idx * 3] = shade;
            colors[idx * 3 + 1] = shade;
            colors[idx * 3 + 2] = shade;

            uvs[idx * 2] = u;
            uvs[idx * 2 + 1] = v;
        }
    }

    for (let ir = 0; ir < rings; ir++) {
        for (let is = 0; is < segs; is++) {
            const a = ir * stride + is;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function buildWillowBraids(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const capGeo = buildPartedCrownCap();
    geos.push(capGeo);
    const capMesh = new THREE.Mesh(capGeo, material);
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);

    const strandGeos = addAhogeStrands(group, material, BANG_STRANDS);
    geos.push(...strandGeos);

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

    // Sculpted chunky low twin braids draping forward over the shoulders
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
            // Alternating slight crisscross offset evokes woven plaiting
            const weaveOffset = (i % 2 === 0 ? 1 : -1) * 0.008 * side;

            const seg = new THREE.Mesh(beadGeo, material);
            seg.position.set(pt.x + weaveOffset, pt.y, pt.z);
            seg.scale.set(scale * 0.92, scale * 1.18, scale * 0.88);
            seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), tan);
            seg.castShadow = true;
            seg.receiveShadow = true;
            group.add(seg);
        }

        // Terracotta cord tie & brass collar near the braid tail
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

        // Tapered hair tassel tip below the cord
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
