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

const MALE_CROWN_STRANDS: readonly AhogeSpec[] = [
    // Bold windswept masculine fringe swept across the brow from left-of-center
    {
        points: [
            [-0.045, 0.145, HEAD_RZ * 0.93],
            [0.015, 0.118, HEAD_RZ * 1.05],
            [0.088, 0.072, HEAD_RZ * 0.98],
            [HEAD_RX * 0.86, 0.018, HEAD_RZ * 0.72],
        ],
        width: 0.062,
        thickness: 0.028,
    },
    {
        points: [
            [-0.015, 0.155, HEAD_RZ * 0.88],
            [0.065, 0.132, HEAD_RZ * 0.98],
            [HEAD_RX * 0.82, 0.072, HEAD_RZ * 0.8],
        ],
        width: 0.052,
        thickness: 0.024,
    },
    // Counter-sweep lock on the left brow for a sharp asymmetric silhouette
    {
        points: [
            [-0.052, 0.142, HEAD_RZ * 0.94],
            [-HEAD_RX * 0.56, 0.098, HEAD_RZ * 0.99],
            [-HEAD_RX * 0.96, 0.032, HEAD_RZ * 0.72],
        ],
        width: 0.05,
        thickness: 0.024,
    },
    // Textured nape tufts flaring crisply at the back collar
    {
        points: [
            [0.055, -0.055, -HEAD_RZ * 0.96],
            [0.088, -0.105, -HEAD_RZ * 1.12],
            [0.105, -0.145, -HEAD_RZ * 1.04],
        ],
        width: 0.046,
        thickness: 0.022,
    },
    {
        points: [
            [-0.055, -0.055, -HEAD_RZ * 0.96],
            [-0.088, -0.105, -HEAD_RZ * 1.12],
            [-0.105, -0.145, -HEAD_RZ * 1.04],
        ],
        width: 0.046,
        thickness: 0.022,
    },
    // Spirited crown cowlicks rising above the circlet
    {
        points: [
            [-0.02, HEAD_RY * 1.05, 0.02],
            [0.018, HEAD_RY * 1.24, -0.015],
            [0.065, HEAD_RY * 1.3, -0.065],
        ],
        width: 0.036,
        thickness: 0.018,
    },
    {
        points: [
            [0.032, HEAD_RY * 1.04, -0.03],
            [0.068, HEAD_RY * 1.18, -0.085],
            [0.095, HEAD_RY * 1.16, -0.135],
        ],
        width: 0.032,
        thickness: 0.016,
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

function buildTexturedMaleCropCap(): THREE.BufferGeometry {
    const rings = 22;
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

            // Clean tapered short-to-mid masculine cut: open brow, crisp sideburns, layered nape
            const frontToSide = smoothstep(0.32, 1.18, absT);
            const sideToBack = smoothstep(1.18, 2.05, absT);
            let hemPhi = 1.16 + 0.56 * frontToSide + 0.58 * sideToBack;

            // Subtle layered tuft scallops along the hem
            const tuft = 0.055 * Math.sin(theta * 9 + 0.6) * smoothstep(0.55, 1.0, v);
            hemPhi += tuft;
            hemPhi -= 0.1 * gauss(signedT, -0.35, 0.22);

            const phi = v * hemPhi;
            const sinP = Math.sin(phi);
            const cosP = Math.cos(phi);

            const volume =
                1.095 +
                0.042 * smoothstep(0.15, 0.72, v) * (1 - 0.35 * smoothstep(0.75, 1.0, v)) +
                0.014 * Math.cos(theta * 7) * smoothstep(0.25, 0.9, v);

            const idx = ir * stride + is;
            positions[idx * 3] = Math.sin(theta) * sinP * HEAD_RX * volume;
            positions[idx * 3 + 1] = cosP * HEAD_RY * volume + 0.012;
            positions[idx * 3 + 2] = Math.cos(theta) * sinP * HEAD_RZ * volume;

            const shade = THREE.MathUtils.lerp(0.99, 0.81, smoothstep(0.16, 1.0, v));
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

function buildCanalCrown(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const capGeo = buildTexturedMaleCropCap();
    geos.push(capGeo);
    const capMesh = new THREE.Mesh(capGeo, material);
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);

    const strandGeos = addAhogeStrands(group, material, MALE_CROWN_STRANDS);
    geos.push(...strandGeos);

    // Masculine braided cedar-reed & hammered brass brow circlet with angular spirit-warden crest
    const cedarBandMat = new THREE.MeshStandardMaterial({
        color: 0x5c4636,
        roughness: 0.7,
        metalness: 0.14,
    });
    const brassMat = new THREE.MeshStandardMaterial({
        color: 0xe6c471,
        roughness: 0.28,
        metalness: 0.78,
    });
    const wispMat = new THREE.MeshStandardMaterial({
        color: 0xdff8ff,
        emissive: 0x72dbe6,
        emissiveIntensity: 1.35,
        roughness: 0.18,
    });
    const wispHaloMat = new THREE.MeshBasicMaterial({
        color: 0x9ef0f6,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    mats.push(cedarBandMat, brassMat, wispMat, wispHaloMat);

    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 0.102, 0.006);
    crownGroup.rotation.x = -0.14;
    group.add(crownGroup);

    const bandGeo = new THREE.TorusGeometry(0.206, 0.014, 8, 28);
    bandGeo.rotateX(Math.PI / 2);
    const trimGeo = new THREE.TorusGeometry(0.209, 0.006, 6, 28);
    trimGeo.rotateX(Math.PI / 2);
    geos.push(bandGeo, trimGeo);

    const band = new THREE.Mesh(bandGeo, cedarBandMat);
    band.scale.set(0.97, 1.0, 1.06);
    band.castShadow = true;
    crownGroup.add(band);

    const upperTrim = new THREE.Mesh(trimGeo, brassMat);
    upperTrim.position.y = 0.009;
    upperTrim.scale.set(0.97, 1.0, 1.06);
    const lowerTrim = new THREE.Mesh(trimGeo, brassMat);
    lowerTrim.position.y = -0.009;
    lowerTrim.scale.set(0.97, 1.0, 1.06);
    crownGroup.add(upperTrim, lowerTrim);

    // Angular twin brass temple horns / crest prongs rising from the front-center
    const prongGeo = new THREE.CylinderGeometry(0.004, 0.011, 0.095, 6);
    geos.push(prongGeo);
    for (const side of [-1, 1] as const) {
        const prong = new THREE.Mesh(prongGeo, brassMat);
        prong.position.set(side * 0.044, 0.048, 0.214);
        prong.rotation.z = side * -0.42;
        prong.rotation.x = -0.12;
        prong.castShadow = true;
        crownGroup.add(prong);
    }

    // Hammered brass brow plate + inset glowing soul-wisp diamond
    const plateGeo = new THREE.OctahedronGeometry(0.028, 0);
    const gemGeo = new THREE.OctahedronGeometry(0.017, 0);
    const haloGeo = new THREE.SphereGeometry(0.036, 10, 8);
    geos.push(plateGeo, gemGeo, haloGeo);

    const plate = new THREE.Mesh(plateGeo, brassMat);
    plate.position.set(0, 0.018, 0.22);
    plate.scale.set(1.15, 1.35, 0.38);
    crownGroup.add(plate);

    const gem = new THREE.Mesh(gemGeo, wispMat);
    gem.position.set(0, 0.022, 0.228);
    gem.scale.set(0.85, 1.25, 0.55);
    crownGroup.add(gem);

    const halo = new THREE.Mesh(haloGeo, wispHaloMat);
    halo.position.copy(gem.position);
    crownGroup.add(halo);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'canalCrown',
    label: 'Canal Crown',
    description: 'Windswept textured crop crowned with a cedar-and-brass warden circlet and wisp crest',
    order: 31,
    build: buildCanalCrown,
};
