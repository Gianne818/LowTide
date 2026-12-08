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
    // Softly parted front sweeps framing the brow below the reed wreath
    {
        points: [
            [0.014, 0.132, HEAD_RZ * 0.96],
            [HEAD_RX * 0.48, 0.098, HEAD_RZ * 1.01],
            [HEAD_RX * 0.94, 0.026, HEAD_RZ * 0.8],
            [HEAD_RX * 1.08, -0.068, HEAD_RZ * 0.45],
        ],
        width: 0.05,
        thickness: 0.024,
    },
    {
        points: [
            [-0.014, 0.132, HEAD_RZ * 0.96],
            [-HEAD_RX * 0.48, 0.098, HEAD_RZ * 1.01],
            [-HEAD_RX * 0.94, 0.026, HEAD_RZ * 0.8],
            [-HEAD_RX * 1.08, -0.068, HEAD_RZ * 0.45],
        ],
        width: 0.05,
        thickness: 0.024,
    },
    // Long flowing face-framing curls past the cheeks
    {
        points: [
            [HEAD_RX * 0.96, 0.032, HEAD_RZ * 0.46],
            [HEAD_RX * 1.12, -0.068, HEAD_RZ * 0.54],
            [HEAD_RX * 1.05, -0.185, HEAD_RZ * 0.42],
            [HEAD_RX * 1.12, -0.285, HEAD_RZ * 0.28],
        ],
        width: 0.038,
        thickness: 0.019,
    },
    {
        points: [
            [-HEAD_RX * 0.96, 0.032, HEAD_RZ * 0.46],
            [-HEAD_RX * 1.12, -0.068, HEAD_RZ * 0.54],
            [-HEAD_RX * 1.05, -0.185, HEAD_RZ * 0.42],
            [-HEAD_RX * 1.12, -0.285, HEAD_RZ * 0.28],
        ],
        width: 0.038,
        thickness: 0.019,
    },
];

function smoothstep(e0: number, e1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
}

function buildFlowingCrownHair(): THREE.BufferGeometry {
    const rings = 26;
    const segs = 38;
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
            const isBack = smoothstep(0.95, 1.75, absT);

            let x = 0;
            let y = 0;
            let z = 0;

            if (v <= 0.62) {
                const dv = v / 0.62;
                const hemPhi = 1.18 + 0.52 * smoothstep(0.32, 1.15, absT) + 0.34 * isBack;
                const phi = dv * hemPhi;
                const sinP = Math.sin(phi);
                const cosP = Math.cos(phi);
                const shell = 1.09 + 0.028 * smoothstep(0.2, 1.0, dv);
                x = Math.sin(theta) * sinP * HEAD_RX * shell;
                y = cosP * HEAD_RY * shell + 0.01;
                z = Math.cos(theta) * sinP * HEAD_RZ * shell;
            } else {
                const sv = (v - 0.62) / 0.38;
                const basePhi = 1.18 + 0.52 * smoothstep(0.32, 1.15, absT) + 0.34 * isBack;
                const sinP = Math.sin(basePhi);
                const cosP = Math.cos(basePhi);
                const baseX = Math.sin(theta) * sinP * HEAD_RX * 1.118;
                const baseY = cosP * HEAD_RY * 1.118 + 0.01;
                const baseZ = Math.cos(theta) * sinP * HEAD_RZ * 1.118;

                const drop = 0.015 + 0.34 * isBack;
                const wave = Math.sin(sv * Math.PI * 1.6 + theta * 4) * 0.014 * isBack;
                x = baseX * (1 + sv * 0.09 * isBack);
                y = baseY - sv * drop;
                z = baseZ - sv * 0.08 * isBack + wave;
            }

            const idx = ir * stride + is;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            const shade = THREE.MathUtils.lerp(0.99, 0.82, smoothstep(0.18, 1.0, v));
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

function buildRainCharmCrown(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const capGeo = buildFlowingCrownHair();
    geos.push(capGeo);
    const capMesh = new THREE.Mesh(capGeo, material);
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);

    const strandGeos = addAhogeStrands(group, material, STRAND_SPECS);
    geos.push(...strandGeos);

    // Braided reed & mossy twig circlet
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
    wreath.position.set(0, 0.105, 0.005);
    wreath.rotation.x = -0.18;
    group.add(wreath);

    const ringGeo = new THREE.TorusGeometry(0.205, 0.015, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    const twistGeo = new THREE.TorusGeometry(0.207, 0.009, 6, 28);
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

    // Sculpted reed leaves tucked along the sides
    const leafGeo = new THREE.SphereGeometry(0.022, 8, 6);
    geos.push(leafGeo);
    const leafAngles = [-1.2, -0.7, 0.7, 1.2, 2.3, -2.3];
    for (const a of leafAngles) {
        const leaf = new THREE.Mesh(leafGeo, mossLeafMat);
        leaf.position.set(Math.sin(a) * 0.205, 0.012, Math.cos(a) * 0.215);
        leaf.scale.set(0.55, 0.35, 1.45);
        leaf.rotation.y = a + 0.4;
        leaf.rotation.x = -0.25;
        wreath.add(leaf);
    }

    // Two sculpted orchard blossoms flanking the front arch
    const petalGeo = new THREE.SphereGeometry(0.016, 7, 6);
    const coreGeo = new THREE.SphereGeometry(0.009, 7, 6);
    geos.push(petalGeo, coreGeo);

    for (const side of [-1, 1] as const) {
        const flower = new THREE.Group();
        flower.position.set(side * 0.125, 0.018, 0.182);
        flower.rotation.set(-0.2, side * 0.55, 0);
        wreath.add(flower);

        for (let p = 0; p < 5; p++) {
            const pa = (p / 5) * Math.PI * 2;
            const petal = new THREE.Mesh(petalGeo, blossomMat);
            petal.position.set(Math.cos(pa) * 0.016, Math.sin(pa) * 0.016, 0);
            petal.scale.set(1.0, 1.0, 0.42);
            flower.add(petal);
        }
        const core = new THREE.Mesh(coreGeo, brassMat);
        core.position.z = 0.005;
        flower.add(core);
    }

    // Upturned brass rain-charm arch cradling a glowing soul-wisp teardrop above the brow
    const archGeo = new THREE.TorusGeometry(0.068, 0.0075, 8, 20, Math.PI * 1.15);
    geos.push(archGeo);
    const arch = new THREE.Mesh(archGeo, brassMat);
    arch.position.set(0, 0.072, 0.212);
    arch.rotation.z = Math.PI - Math.PI * 0.075;
    wreath.add(arch);

    const wispGeo = new THREE.OctahedronGeometry(0.024, 1);
    const wispHaloGeo = new THREE.SphereGeometry(0.044, 10, 8);
    geos.push(wispGeo, wispHaloGeo);

    const wisp = new THREE.Mesh(wispGeo, wispMat);
    wisp.position.set(0, 0.095, 0.215);
    wisp.scale.set(0.85, 1.28, 0.85);
    wreath.add(wisp);

    const wispHalo = new THREE.Mesh(wispHaloGeo, wispHaloMat);
    wispHalo.position.copy(wisp.position);
    wreath.add(wispHalo);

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
    description: 'Flowing valley locks crowned with a reed wreath, blossoms, and glowing soul-wisp charm',
    order: 30,
    build: buildRainCharmCrown,
};
