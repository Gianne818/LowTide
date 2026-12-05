import * as THREE from 'three';
import {
    addAhogeStrands,
    type AhogeSpec,
    type HairStyleBuildResult,
    type HairStyleDefinition,
} from './HairStyle';

const CURTAIN_AHOGES: readonly AhogeSpec[] = [
    {
        points: [
            [-0.006, 0.200, 0.022],
            [-0.010, 0.232, 0.028],
            [0.018, 0.284, 0.018],
            [0.064, 0.296, -0.006],
            [0.098, 0.272, -0.024],
        ],
        width: 0.026,
        thickness: 0.014,
    },
    {
        points: [
            [-0.018, 0.198, 0.018],
            [-0.032, 0.228, 0.024],
            [-0.062, 0.256, 0.020],
            [-0.084, 0.244, 0.010],
        ],
        width: 0.017,
        thickness: 0.010,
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

interface HemSample {
    hemPhi: number;
    partGroove: number;
    lobeGroove: number;
}

function sampleHairline(absT: number): HemSample {
    const frontToSide = smoothstep(0.65, 1.35, absT);
    const sideToBack = smoothstep(1.75, 2.55, absT);

    let basePhi = 1.54 * (1 - frontToSide) + 1.69 * frontToSide;
    basePhi = basePhi * (1 - sideToBack) + 1.86 * sideToBack;

    const centerPart = gauss(absT, 0.0, 0.14);
    const bangSplit = gauss(absT, 0.44, 0.10);
    const templeSplit = gauss(absT, 0.88, 0.11);
    const behindEar = gauss(absT, 1.52, 0.14);
    const backSplitOuter = gauss(absT, 2.18, 0.17);
    const backSplitInner = gauss(absT, 2.74, 0.16);

    const hemPhi =
        basePhi -
        0.28 * centerPart -
        0.14 * bangSplit -
        0.13 * templeSplit -
        0.09 * behindEar -
        0.065 * backSplitOuter -
        0.05 * backSplitInner;

    const lobeGroove = Math.min(
        1,
        0.95 * bangSplit +
        0.85 * templeSplit +
        0.65 * behindEar +
        0.55 * backSplitOuter +
        0.45 * backSplitInner
    );

    return { hemPhi, partGroove: centerPart, lobeGroove };
}

function createSculptedHairShellGeometry(): THREE.BufferGeometry {
    const radialSegs = 72;
    const outerRings = 20;
    const totalRings = outerRings + 2;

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

            const { hemPhi, partGroove, lobeGroove } = sampleHairline(absT);

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.022;
            if (isInner) phi = Math.max(0.2, hemPhi - 0.075);

            const midBelt = smoothstep(0.12, 0.55, u) * (1 - 0.35 * smoothstep(0.75, 1.0, u));
            const sideFullness =
                smoothstep(0.45, 1.35, absT) * (1 - smoothstep(1.95, 2.75, absT));
            const backLoft = smoothstep(1.65, 2.65, absT) * smoothstep(0.15, 0.65, u);

            let r = 0.219 + 0.007 * sideFullness * midBelt + 0.005 * backLoft;
            r -= 0.005 * smoothstep(0.68, 1.0, u);

            const partStrength = smoothstep(0.10, 0.58, u);
            const lobeStrength = smoothstep(0.30, 0.85, u);

            r += 0.0035 * (1 - lobeGroove) * lobeStrength;
            r -= 0.011 * partGroove * partStrength;
            r -= 0.0075 * lobeGroove * lobeStrength;

            if (isLip) r -= 0.007;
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

            const heightGrad = 0.84 + 0.15 * smoothstep(-0.12, 0.20, y);
            const grooveAO =
                0.045 * partGroove * partStrength + 0.032 * lobeGroove * lobeStrength;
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

    const norm = geo.attributes.normal;
    for (let j = 0; j <= radialSegs; j++) {
        norm.setXYZ(j, 0, 1, 0);
    }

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

/**
 * Linear alpha lookup texture for the undercut taper fade.
 * uv.y = 0 -> transparent (bottom/front fade-out), uv.y = 1 -> opaque (tucked under hem).
 */
function createFadeAlphaTexture(): THREE.CanvasTexture {
    const w = 64;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const data = img.data;

    for (let y = 0; y < h; y++) {
        // CanvasTexture has flipY = true: y = 0 is uv.y = 1, y = h - 1 is uv.y = 0
        const v = 1 - y / (h - 1);

        for (let x = 0; x < w; x++) {
            const phase = (x / w) * Math.PI * 2;
            const fineGrain =
                (Math.sin(phase * 14) * 0.6 + Math.sin(phase * 27 + 1.3) * 0.4) *
                0.045 *
                smoothstep(0.05, 0.25, v) *
                (1 - smoothstep(0.75, 0.98, v));

            // Keep the bottom 2 rows strictly 0 so bilinear filtering never bleeds
            const alpha = y >= h - 2 ? 0 : THREE.MathUtils.clamp(v + fineGrain, 0, 1);
            const byte = Math.round(alpha * 255);

            const idx = (y * w + x) * 4;
            data[idx] = byte;
            data[idx + 1] = byte;
            data[idx + 2] = byte;
            data[idx + 3] = 255;
        }
    }

    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
}

/**
 * Thin, skin-hugging buzz/taper layer under the back and sides that fades
 * cleanly into the head mesh above the scarf.
 */
function createTaperFadeGeometry(): THREE.BufferGeometry {
    const radialSegs = 72;
    const rings = 18;
    const rowStride = radialSegs + 1;
    const vertCount = (rings + 1) * rowStride;

    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= rings; i++) {
        const v = i / rings;

        for (let j = 0; j <= radialSegs; j++) {
            const theta = (j / radialSegs) * Math.PI * 2;
            const signedT = theta > Math.PI ? theta - Math.PI * 2 : theta;
            const absT = Math.abs(signedT);

            const { hemPhi } = sampleHairline(absT);

            const sideMask = smoothstep(0.95, 1.38, absT);
            const backWeight = smoothstep(1.45, 2.55, absT);

            const fadeDrop = 0.50 * (1 - backWeight) + 0.88 * backWeight;
            const phiStart = hemPhi - 0.10;
            const phiEnd = Math.min(Math.PI - 0.18, hemPhi + fadeDrop);
            const phi = phiStart + v * (phiEnd - phiStart);

            const r = 0.2035 - 0.0012 * v;

            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);
            const x = r * sinPhi * Math.sin(theta);
            const y = r * cosPhi;
            const z = r * sinPhi * Math.cos(theta);

            const idx = i * rowStride + j;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            const vertFade = Math.pow(1 - smoothstep(0.24, 1.0, v), 1.12);
            const alpha = vertFade * sideMask * 0.92;

            uvs[idx * 2] = (j / radialSegs) * 4;
            uvs[idx * 2 + 1] = THREE.MathUtils.clamp(alpha, 0, 1);

            const shade = 0.78 + 0.11 * smoothstep(0.0, 0.50, v);
            colors[idx * 3] = shade;
            colors[idx * 3 + 1] = shade;
            colors[idx * 3 + 2] = shade;
        }
    }

    for (let i = 0; i < rings; i++) {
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

    const norm = geo.attributes.normal;
    for (let i = 0; i <= rings; i++) {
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

export function buildLowPartedCurtainHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();

    const shellGeo = createSculptedHairShellGeometry();
    const shellMesh = new THREE.Mesh(shellGeo, material);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    group.add(shellMesh);

    const fadeAlphaTex = createFadeAlphaTexture();
    const fadeMaterial = material.clone() as THREE.MeshStandardMaterial;
    fadeMaterial.transparent = true;
    fadeMaterial.depthWrite = false;
    fadeMaterial.alphaMap = fadeAlphaTex;
    fadeMaterial.polygonOffset = true;
    fadeMaterial.polygonOffsetFactor = -1;
    fadeMaterial.polygonOffsetUnits = -1;
    fadeMaterial.needsUpdate = true;

    const fadeGeo = createTaperFadeGeometry();
    const fadeMesh = new THREE.Mesh(fadeGeo, fadeMaterial);
    fadeMesh.castShadow = false;
    fadeMesh.receiveShadow = true;
    group.add(fadeMesh);

    const ahogeGeos = addAhogeStrands(group, material, CURTAIN_AHOGES);

    return {
        group,
        dispose() {
            shellGeo.dispose();
            fadeGeo.dispose();
            fadeMaterial.dispose();
            fadeAlphaTex.dispose();
            for (const g of ahogeGeos) g.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'lowPartedCurtain',
    label: 'Parted Curtain',
    description: 'Low-falling parted hair with clean tapered fade and ahoge',
    order: 7,
    build: buildLowPartedCurtainHair,
};