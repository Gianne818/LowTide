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

const STRAND_SPECS: readonly AhogeSpec[] = [
    // Soft center-parted curtain fringe framing the brow
    {
        points: [
            [0.012, 0.132, HEAD_RZ * 0.96],
            [HEAD_RX * 0.44, 0.095, HEAD_RZ * 1.01],
            [HEAD_RX * 0.88, 0.024, HEAD_RZ * 0.82],
            [HEAD_RX * 1.02, -0.055, HEAD_RZ * 0.48],
        ],
        width: 0.052,
        thickness: 0.025,
    },
    {
        points: [
            [-0.012, 0.132, HEAD_RZ * 0.96],
            [-HEAD_RX * 0.44, 0.095, HEAD_RZ * 1.01],
            [-HEAD_RX * 0.88, 0.024, HEAD_RZ * 0.82],
            [-HEAD_RX * 1.02, -0.055, HEAD_RZ * 0.48],
        ],
        width: 0.052,
        thickness: 0.025,
    },
    // Delicate wisps tucked behind cheeks
    {
        points: [
            [HEAD_RX * 0.94, 0.018, HEAD_RZ * 0.44],
            [HEAD_RX * 1.05, -0.068, HEAD_RZ * 0.42],
            [HEAD_RX * 0.98, -0.145, HEAD_RZ * 0.28],
        ],
        width: 0.028,
        thickness: 0.015,
    },
    {
        points: [
            [-HEAD_RX * 0.94, 0.018, HEAD_RZ * 0.44],
            [-HEAD_RX * 1.05, -0.068, HEAD_RZ * 0.42],
            [-HEAD_RX * 0.98, -0.145, HEAD_RZ * 0.28],
        ],
        width: 0.028,
        thickness: 0.015,
    },
    // Gentle crown ahoge
    {
        points: [
            [0.0, HEAD_RY * 1.04, -0.015],
            [0.018, HEAD_RY * 1.2, -0.048],
            [0.036, HEAD_RY * 1.24, -0.092],
        ],
        width: 0.026,
        thickness: 0.014,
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

function buildSleekCrownCap(): THREE.BufferGeometry {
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

            const frontToSide = smoothstep(0.28, 1.15, absT);
            const sideToBack = smoothstep(1.15, 2.1, absT);
            let hemPhi = 1.2 + 0.56 * frontToSide + 0.62 * sideToBack;
            const partGroove = gauss(absT, 0.0, 0.14);
            hemPhi -= 0.16 * partGroove;

            const phi = v * hemPhi;
            const sinP = Math.sin(phi);
            const cosP = Math.cos(phi);

            const shell = 1.075 + 0.025 * smoothstep(0.25, 0.9, v) - 0.022 * partGroove * smoothstep(0.15, 0.8, v);
            const x = Math.sin(theta) * sinP * HEAD_RX * shell;
            const y = cosP * HEAD_RY * shell + 0.008;
            const z = Math.cos(theta) * sinP * HEAD_RZ * shell;

            const idx = ir * stride + is;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            const shade = THREE.MathUtils.lerp(0.98, 0.83, smoothstep(0.15, 1.0, v)) - 0.04 * partGroove;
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

function buildLanternPinBun(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const capGeo = buildSleekCrownCap();
    geos.push(capGeo);
    const capMesh = new THREE.Mesh(capGeo, material);
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);

    const strandGeos = addAhogeStrands(group, material, STRAND_SPECS);
    geos.push(...strandGeos);

    // Chunky low nape chignon bun
    const bunGeo = paintGrayscale(new THREE.SphereGeometry(0.108, 16, 14), -0.11, 0.11);
    geos.push(bunGeo);
    const bun = new THREE.Mesh(bunGeo, material);
    bun.scale.set(1.16, 0.88, 0.96);
    bun.position.set(0, -0.068, -HEAD_RZ * 1.12);
    bun.castShadow = true;
    bun.receiveShadow = true;
    group.add(bun);

    // Sculpted twist ring around the chignon base
    const wrapGeo = paintGrayscale(new THREE.TorusGeometry(0.088, 0.026, 10, 20), -0.1, 0.1);
    geos.push(wrapGeo);
    const wrap = new THREE.Mesh(wrapGeo, material);
    wrap.position.set(0, -0.064, -HEAD_RZ * 1.03);
    wrap.scale.set(1.06, 0.86, 1);
    wrap.castShadow = true;
    group.add(wrap);

    // Lacquered cedar & brass hairpin piercing the bun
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

    // Miniature glowing lantern bead at the right pin head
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

    // Tiny vermilion tassel hanging from the lantern bead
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
