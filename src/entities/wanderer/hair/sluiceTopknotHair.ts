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
    // Tousled off-center bangs sweeping across the brow
    {
        points: [
            [-0.032, 0.145, HEAD_RZ * 0.94],
            [0.048, 0.108, HEAD_RZ * 1.04],
            [HEAD_RX * 0.72, 0.045, HEAD_RZ * 0.9],
            [HEAD_RX * 1.02, -0.025, HEAD_RZ * 0.56],
        ],
        width: 0.056,
        thickness: 0.026,
    },
    {
        points: [
            [-0.045, 0.138, HEAD_RZ * 0.95],
            [-HEAD_RX * 0.52, 0.095, HEAD_RZ * 1.01],
            [-HEAD_RX * 0.96, 0.024, HEAD_RZ * 0.72],
        ],
        width: 0.048,
        thickness: 0.024,
    },
    // Loose messy tail spilling from the topknot
    {
        points: [
            [0.0, HEAD_RY * 1.38, -0.068],
            [0.022, HEAD_RY * 1.48, -0.145],
            [0.035, HEAD_RY * 1.28, -0.225],
            [0.015, HEAD_RY * 0.96, -0.255],
        ],
        width: 0.068,
        thickness: 0.032,
    },
    {
        points: [
            [-0.012, HEAD_RY * 1.36, -0.072],
            [-0.048, HEAD_RY * 1.44, -0.135],
            [-0.068, HEAD_RY * 1.24, -0.205],
        ],
        width: 0.048,
        thickness: 0.024,
    },
    // Jaunty stray ahoge
    {
        points: [
            [0.016, HEAD_RY * 1.12, 0.035],
            [0.048, HEAD_RY * 1.34, 0.012],
            [0.072, HEAD_RY * 1.36, -0.035],
        ],
        width: 0.026,
        thickness: 0.014,
    },
];

function smoothstep(e0: number, e1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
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

function buildHalfUpBaseCap(): THREE.BufferGeometry {
    const rings = 24;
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

            const isBack = smoothstep(1.05, 1.85, absT);
            let x = 0;
            let y = 0;
            let z = 0;

            if (v <= 0.65) {
                const dv = v / 0.65;
                const hemPhi = 1.18 + 0.54 * smoothstep(0.35, 1.25, absT) + 0.36 * isBack;
                const phi = dv * hemPhi;
                const sinP = Math.sin(phi);
                const cosP = Math.cos(phi);
                const shell = 1.09 + 0.032 * smoothstep(0.2, 1.0, dv);
                x = Math.sin(theta) * sinP * HEAD_RX * shell;
                y = cosP * HEAD_RY * shell + 0.01;
                z = Math.cos(theta) * sinP * HEAD_RZ * shell;
            } else {
                // Loose shoulder-length layered back waves
                const sv = (v - 0.65) / 0.35;
                const basePhi = 1.18 + 0.54 * smoothstep(0.35, 1.25, absT) + 0.36 * isBack;
                const sinP = Math.sin(basePhi);
                const cosP = Math.cos(basePhi);
                const baseX = Math.sin(theta) * sinP * HEAD_RX * 1.12;
                const baseY = cosP * HEAD_RY * 1.12 + 0.01;
                const baseZ = Math.cos(theta) * sinP * HEAD_RZ * 1.12;

                const drop = 0.02 + 0.21 * isBack;
                const wave = Math.sin(sv * Math.PI * 1.4 + theta * 3) * 0.012 * isBack;
                x = baseX * (1 + sv * 0.08 * isBack);
                y = baseY - sv * drop;
                z = baseZ - sv * 0.055 * isBack + wave;
            }

            const idx = ir * stride + is;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            const shade = THREE.MathUtils.lerp(0.98, 0.81, smoothstep(0.18, 1.0, v));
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

function buildSluiceTopknot(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const capGeo = buildHalfUpBaseCap();
    geos.push(capGeo);
    const capMesh = new THREE.Mesh(capGeo, material);
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);

    const strandGeos = addAhogeStrands(group, material, STRAND_SPECS);
    geos.push(...strandGeos);

    // Chunky half-up topknot perched at upper-rear crown
    const knotGeo = paintGrayscale(new THREE.SphereGeometry(0.088, 14, 12), -0.09, 0.09);
    geos.push(knotGeo);
    const knot = new THREE.Mesh(knotGeo, material);
    knot.scale.set(1.05, 0.94, 1.15);
    knot.position.set(0, HEAD_RY * 1.32, -0.075);
    knot.castShadow = true;
    knot.receiveShadow = true;
    group.add(knot);

    // Faded indigo-slate cloth band wrapping the topknot base + trailing ribbon tails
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
    band.position.set(0, HEAD_RY * 1.16, -0.068);
    band.rotation.x = Math.PI / 2 - 0.32;
    group.add(band);

    const claspGeo = new THREE.SphereGeometry(0.015, 8, 8);
    geos.push(claspGeo);
    const clasp = new THREE.Mesh(claspGeo, brassMat);
    clasp.position.set(0, HEAD_RY * 1.12, -0.135);
    group.add(clasp);

    // Two fluttering cloth tie tails
    const tailGeo = new THREE.BoxGeometry(0.022, 0.11, 0.008);
    geos.push(tailGeo);
    const tailL = new THREE.Mesh(tailGeo, clothMat);
    tailL.position.set(-0.025, HEAD_RY * 0.92, -0.165);
    tailL.rotation.set(0.28, 0, -0.22);
    const tailR = new THREE.Mesh(tailGeo, clothMat);
    tailR.position.set(0.024, HEAD_RY * 0.95, -0.162);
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
