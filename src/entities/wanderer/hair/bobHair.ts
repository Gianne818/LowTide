import * as THREE from 'three';
import {
    addAhogeStrands,
    type AhogeSpec,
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

interface HemSample {
    hemPhi: number;
    partGroove: number;
    lobeGroove: number;
}

const BOB_AHOGES: readonly AhogeSpec[] = [
    {
        points: [
            [0.012, 0.186, 0.010],
            [0.020, 0.218, 0.016],
            [0.056, 0.270, 0.030],
            [0.098, 0.280, 0.036],
            [0.128, 0.254, 0.032],
        ],
        width: 0.028,
        thickness: 0.015,
    },
    {
        points: [
            [-0.004, 0.186, 0.004],
            [-0.016, 0.216, 0.008],
            [-0.044, 0.246, -0.002],
            [-0.068, 0.238, -0.010],
        ],
        width: 0.018,
        thickness: 0.010,
    },
];

/**
 * Brow-skimming wispy bangs stepping into an A-line chin-length bob
 * with face-framing side locks and layered back tufts.
 */
function sampleBobHairline(signedT: number, absT: number): HemSample {
    const frontToSide = smoothstep(0.50, 0.88, absT);
    const sideToBack = smoothstep(1.65, 2.45, absT);

    let basePhi = 1.44 * (1 - frontToSide) + 2.06 * frontToSide;
    basePhi = basePhi * (1 - sideToBack) + 2.08 * sideToBack;

    // Distinct wispy bang splits + temple step into longer cheek-framing locks
    const centerWisp = gauss(absT, 0.0, 0.075);
    const bangSplit = gauss(absT, 0.30, 0.08);
    const templeStep = gauss(absT, 0.58, 0.09);
    const cheekTuft = gauss(absT, 1.18, 0.13);
    const backContour = gauss(absT, 2.28, 0.20);
    const backCenterBreak = gauss(absT, 2.86, 0.15);

    // Subtle left/right asymmetry so the bangs and hem do not read like a symmetric shell
    const asymBreak =
        gauss(signedT, -0.15, 0.065) * 0.035 +
        gauss(signedT, 0.44, 0.07) * 0.028 +
        gauss(signedT, -1.75, 0.16) * 0.025;

    const hemPhi =
        basePhi -
        0.065 * centerWisp -
        0.095 * bangSplit -
        0.085 * templeStep -
        0.055 * cheekTuft -
        0.055 * backContour -
        0.040 * backCenterBreak -
        asymBreak;

    const lobeGroove = Math.min(
        1,
        0.85 * bangSplit +
            0.95 * templeStep +
            0.60 * cheekTuft +
            0.55 * backContour +
            0.40 * backCenterBreak,
    );

    return { hemPhi, partGroove: centerWisp * 0.65, lobeGroove };
}

function createSoftBobShellGeometry(): THREE.BufferGeometry {
    const radialSegs = 80;
    const outerRings = 22;
    const totalRings = outerRings + 2; // +1 beveled cut lip, +1 tucked inner wall

    const rowStride = radialSegs + 1;
    const vertCount = (totalRings + 1) * rowStride;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= totalRings; i++) {
        const isLip = i === outerRings + 1;
        const isInner = i === outerRings + 2;
        const u = Math.min(1, i / outerRings);

        for (let j = 0; j <= radialSegs; j++) {
            const theta = (j / radialSegs) * Math.PI * 2;
            const signedT = theta > Math.PI ? theta - Math.PI * 2 : theta;
            const absT = Math.abs(signedT);

            const { hemPhi, partGroove, lobeGroove } = sampleBobHairline(signedT, absT);

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.020;
            if (isInner) phi = Math.max(0.25, hemPhi - 0.08);

            // Cushion the crown height so it matches the wide spirit head instead of an egg dome
            const crownCushion = 1 - 0.035 * (1 - smoothstep(0.0, 0.42, phi));
            const crownDimple = Math.exp(-Math.pow(phi / 0.22, 2)) * 0.004;

            // Soft cheek fullness and layered back volume
            const midBelt = smoothstep(0.16, 0.62, u) * (1 - 0.20 * smoothstep(0.84, 1.0, u));
            const sideFullness =
                smoothstep(0.48, 1.35, absT) * (1 - smoothstep(2.05, 2.85, absT));
            const backLoft = smoothstep(1.55, 2.60, absT) * smoothstep(0.16, 0.72, u);

            let r = 0.220 + 0.015 * sideFullness * midBelt + 0.009 * backLoft - crownDimple;

            // Fade grooves to zero at the crown so top-down view stays smooth
            const partStrength = smoothstep(0.16, 0.65, u);
            const lobeStrength = smoothstep(0.28, 0.84, u);

            r += 0.003 * (1 - lobeGroove) * lobeStrength;
            r -= 0.0065 * partGroove * partStrength;
            r -= 0.0095 * lobeGroove * lobeStrength;

            // A-line bell flare below eye level to prevent inward spherical egg-pinch
            const lowerDrop = smoothstep(1.25, 2.05, phi);
            const sideBell = smoothstep(0.45, 1.15, absT) * 0.020;
            const backBell = smoothstep(1.50, 2.50, absT) * 0.016;
            let hRadius = r + lowerDrop * (sideBell + backBell);

            if (isLip) {
                r -= 0.007;
                hRadius -= 0.008;
            }
            if (isInner) {
                r = 0.178;
                hRadius = 0.178;
            }

            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);
            const x = hRadius * sinPhi * Math.sin(theta);
            const y = r * cosPhi * 0.93 * crownCushion;
            const z = hRadius * sinPhi * Math.cos(theta);

            const idx = i * rowStride + j;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            uvs[idx * 2] = j / radialSegs;
            uvs[idx * 2 + 1] = u;

            const heightGrad = 0.84 + 0.15 * smoothstep(-0.14, 0.19, y);
            const grooveAO =
                0.036 * partGroove * partStrength + 0.038 * lobeGroove * lobeStrength;
            const rimAO = isInner ? 0.12 : isLip ? 0.06 : 0;

            const shade = THREE.MathUtils.clamp(heightGrad - grooveAO - rimAO, 0.72, 1.0);
            colors[idx * 3] = shade;
            colors[idx * 3 + 1] = shade;
            colors[idx * 3 + 2] = shade;
        }
    }

    for (let i = 0; i < totalRings; i++) {
        for (let j = 0; j < radialSegs; j++) {
            const a = i * rowStride + j;
            const b = (i + 1) * rowStride + j;
            const c = (i + 1) * rowStride + (j + 1);
            const d = i * rowStride + (j + 1);
            indices.push(a, b, d, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // Pin apex normals to prevent pole pinch
    const norm = geo.attributes.normal;
    for (let j = 0; j <= radialSegs; j++) {
        norm.setXYZ(j, 0, 1, 0);
    }

    // Average UV wrap-seam normals
    for (let i = 1; i <= totalRings; i++) {
        const i0 = i * rowStride;
        const i1 = i0 + radialSegs;
        const nx = norm.getX(i0) + norm.getX(i1);
        const ny = norm.getY(i0) + norm.getY(i1);
        const nz = norm.getZ(i0) + norm.getZ(i1);
        const len = Math.hypot(nx, ny, nz) || 1;
        norm.setXYZ(i0, nx / len, ny / len, nz / len);
        norm.setXYZ(i1, nx / len, ny / len, nz / len);
    }

    geo.computeBoundingSphere();
    return geo;
}

export function buildSoftBobHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const shellGeo = createSoftBobShellGeometry();
    const shellMesh = new THREE.Mesh(shellGeo, material);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    group.add(shellMesh);

    const ahogeGeos = addAhogeStrands(group, material, BOB_AHOGES);

    return {
        group,
        dispose() {
            shellGeo.dispose();
            for (const g of ahogeGeos) g.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'softBob',
    label: 'Soft Bob',
    description: 'Layered chin-length bell bob with wispy bangs and ahoge',
    order: 3,
    build: buildSoftBobHair,
};