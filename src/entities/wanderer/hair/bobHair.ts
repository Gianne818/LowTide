import * as THREE from 'three';
import type { HairStyleBuildResult, HairStyleDefinition } from './HairStyle';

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

/**
 * Straight-across soft bangs transitioning smoothly into a chin-length rounded bob.
 * absT: 0 = front center, PI/2 = sides, PI = back.
 */
function sampleBobHairline(absT: number): HemSample {
    const frontToSide = smoothstep(0.54, 0.94, absT);
    const sideToBack = smoothstep(1.65, 2.45, absT);

    let basePhi = 1.48 * (1 - frontToSide) + 2.06 * frontToSide;
    basePhi = basePhi * (1 - sideToBack) + 2.10 * sideToBack;

    // Gentle wispy bang breaks without creating a high forehead arch
    const centerWisp = gauss(absT, 0.0, 0.09);
    const bangSplit = gauss(absT, 0.34, 0.085);
    const cheekStep = gauss(absT, 0.62, 0.10);
    const backContour = gauss(absT, 2.25, 0.22);

    const hemPhi =
        basePhi -
        0.055 * centerWisp -
        0.070 * bangSplit -
        0.045 * cheekStep -
        0.025 * backContour;

    const lobeGroove = Math.min(
        1,
        0.75 * bangSplit + 0.85 * cheekStep + 0.25 * backContour
    );

    return { hemPhi, partGroove: centerWisp * 0.55, lobeGroove };
}

function createSoftBobShellGeometry(): THREE.BufferGeometry {
    const radialSegs = 80;
    const outerRings = 22;
    const totalRings = outerRings + 2; // +1 rounded hem lip, +1 tucked inner wall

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

            const { hemPhi, partGroove, lobeGroove } = sampleBobHairline(absT);

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.024;
            if (isInner) phi = Math.max(0.25, hemPhi - 0.08);

            // Soft cheek fullness and rounded back volume
            const midBelt = smoothstep(0.18, 0.65, u) * (1 - 0.35 * smoothstep(0.80, 1.0, u));
            const sideFullness =
                smoothstep(0.55, 1.40, absT) * (1 - smoothstep(2.05, 2.85, absT));
            const backLoft = smoothstep(1.65, 2.65, absT) * smoothstep(0.18, 0.72, u);

            let r = 0.222 + 0.012 * sideFullness * midBelt + 0.007 * backLoft;
            r -= 0.003 * smoothstep(0.75, 1.0, u);

            // Fade grooves to zero at the crown so top-down view stays smooth
            const partStrength = smoothstep(0.18, 0.65, u);
            const lobeStrength = smoothstep(0.36, 0.88, u);

            r += 0.0025 * (1 - lobeGroove) * lobeStrength;
            r -= 0.006 * partGroove * partStrength;
            r -= 0.006 * lobeGroove * lobeStrength;

            if (isLip) r -= 0.008;
            if (isInner) r = 0.178;

            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);
            const x = r * sinPhi * Math.sin(theta);
            const y = r * cosPhi;
            const z = r * sinPhi * Math.cos(theta);

            const idx = i * rowStride + j;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            uvs[idx * 2] = j / radialSegs;
            uvs[idx * 2 + 1] = u;

            const heightGrad = 0.84 + 0.15 * smoothstep(-0.14, 0.20, y);
            const grooveAO =
                0.032 * partGroove * partStrength + 0.026 * lobeGroove * lobeStrength;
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

    return geo;
}

export function buildSoftBobHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const shellGeo = createSoftBobShellGeometry();
    const shellMesh = new THREE.Mesh(shellGeo, material);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    group.add(shellMesh);

    return {
        group,
        dispose() {
            shellGeo.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'softBob',
    label: 'Soft Bob',
    description: 'Simple chin-length rounded bob with soft bangs',
    order: 3,
    build: buildSoftBobHair,
};