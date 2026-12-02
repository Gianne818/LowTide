import * as THREE from 'three';
import type { HairStyleBuildResult, HairStyleDefinition } from './HairStyle';

// Matches WandererRig head ellipsoid: SphereGeometry(0.188) scaled (1.05, 0.95, 0.97) then rotated Y by -PI/2 (swaps X and Z)
const HEAD_RX = 0.18236;
const HEAD_RY = 0.1786;
const HEAD_RZ = 0.1974;

interface ArrowRing {
    readonly alpha: number;
    readonly halfBeta: number;
    readonly raise: number;
}

function buildArrowRings(): ArrowRing[] {
    const rings: ArrowRing[] = [];
    const shaftSteps = 22;
    const shaftStart = -2.02;
    const shaftEnd = 0.80;

    for (let i = 0; i <= shaftSteps; i++) {
        const t = i / shaftSteps;
        const alpha = shaftStart + t * (shaftEnd - shaftStart);
        const endTaper = i === 0 ? 0.85 : 1.0;
        const raise = i === 0 ? -0.001 : 0.005;
        rings.push({ alpha, halfBeta: 0.135 * endTaper, raise });
    }

    // Crisp outward flare for the arrowhead wings
    rings.push({ alpha: 0.804, halfBeta: 0.355, raise: 0.005 });

    const tipSteps = 8;
    const tipStart = 0.815;
    const tipEnd = 1.21;
    for (let i = 0; i <= tipSteps; i++) {
        const t = i / tipSteps;
        const alpha = tipStart + t * (tipEnd - tipStart);
        const halfBeta = THREE.MathUtils.lerp(0.355, 0.008, t);
        const raise = i === tipSteps ? -0.001 : 0.005;
        rings.push({ alpha, halfBeta, raise });
    }

    return rings;
}

function createSkyArrowGeometry(): THREE.BufferGeometry {
    const rings = buildArrowRings();
    const sideFracs = [-1.0, -0.88, -0.45, 0.0, 0.45, 0.88, 1.0] as const;
    const sideOffsets = [-0.001, 0.0, 0.0005, 0.0007, 0.0005, 0.0, -0.001] as const;

    const cols = sideFracs.length;
    const vertCount = rings.length * cols;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const shaftCol = new THREE.Color(0x56cff2).convertSRGBToLinear();
    const tipCol = new THREE.Color(0x94ecff).convertSRGBToLinear();
    const tmpCol = new THREE.Color();

    for (let ir = 0; ir < rings.length; ir++) {
        const { alpha, halfBeta, raise } = rings[ir];
        const v = ir / (rings.length - 1);
        const glowT = THREE.MathUtils.clamp((alpha - 0.55) / 0.66, 0, 1);
        tmpCol.copy(shaftCol).lerp(tipCol, glowT);

        const cosA = Math.cos(alpha);
        const sinA = Math.sin(alpha);

        for (let ic = 0; ic < cols; ic++) {
            const beta = sideFracs[ic] * halfBeta;
            const cosB = Math.cos(beta);
            const sinB = Math.sin(beta);

            const offset = raise <= 0 ? raise : raise + sideOffsets[ic];
            const scale = 1 + offset / 0.184;

            const x = HEAD_RX * sinB * scale;
            const y = HEAD_RY * cosA * cosB * scale;
            const z = HEAD_RZ * sinA * cosB * scale;

            const idx = ir * cols + ic;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            colors[idx * 3] = tmpCol.r;
            colors[idx * 3 + 1] = tmpCol.g;
            colors[idx * 3 + 2] = tmpCol.b;

            uvs[idx * 2] = ic / (cols - 1);
            uvs[idx * 2 + 1] = v;
        }
    }

    for (let ir = 0; ir < rings.length - 1; ir++) {
        for (let ic = 0; ic < cols - 1; ic++) {
            const a = ir * cols + ic;
            const b = ir * cols + ic + 1;
            const c = (ir + 1) * cols + ic;
            const d = (ir + 1) * cols + ic + 1;
            indices.push(a, c, b, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
}

export function buildSkyArrowHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const arrowMat = material.clone() as THREE.MeshStandardMaterial;
    arrowMat.emissive.setHex(0x288bb8);
    arrowMat.emissiveIntensity = 0.45;
    arrowMat.roughness = 0.55;
    arrowMat.polygonOffset = true;
    arrowMat.polygonOffsetFactor = -1;
    arrowMat.polygonOffsetUnits = -1;
    arrowMat.needsUpdate = true;

    const arrowGeo = createSkyArrowGeometry();
    const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
    arrowMesh.castShadow = false;
    arrowMesh.receiveShadow = true;
    group.add(arrowMesh);

    return {
        group,
        dispose() {
            arrowGeo.dispose();
            arrowMat.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'skyArrow',
    label: 'Sky Arrow',
    description: 'Luminous wind-seeker arrow mark across the crown and brow',
    order: 4,
    build: buildSkyArrowHair,
};
