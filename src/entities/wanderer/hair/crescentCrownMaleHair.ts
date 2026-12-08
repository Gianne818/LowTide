import * as THREE from 'three';
import type { HairStyleBuildResult, HairStyleDefinition } from './HairStyle';

const HEAD_RX = 0.18236;
const HEAD_RY = 0.1786;
const HEAD_RZ = 0.1974;

function smoothstep(e0: number, e1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
}

function gauss(x: number, center: number, width: number): number {
    const d = (x - center) / width;
    return Math.exp(-(d * d));
}

function averageSeamNormals(
    geo: THREE.BufferGeometry,
    rings: number,
    radialSegs: number,
    startRing = 0,
): void {
    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    const rowStride = radialSegs + 1;
    for (let i = startRing; i <= rings; i++) {
        const i0 = i * rowStride;
        const i1 = i0 + radialSegs;
        const nx = norm.getX(i0) + norm.getX(i1);
        const ny = norm.getY(i0) + norm.getY(i1);
        const nz = norm.getZ(i0) + norm.getZ(i1);
        const len = Math.hypot(nx, ny, nz) || 1;
        norm.setXYZ(i0, nx / len, ny / len, nz / len);
        norm.setXYZ(i1, nx / len, ny / len, nz / len);
    }
}

function mergeHairParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
    let totalVerts = 0;
    let totalIndices = 0;
    for (const g of parts) {
        totalVerts += g.getAttribute('position').count;
        totalIndices += g.index ? g.index.count : g.getAttribute('position').count;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices = new Uint32Array(totalIndices);

    let vOffset = 0;
    let iOffset = 0;

    for (const g of parts) {
        const pos = g.getAttribute('position') as THREE.BufferAttribute;
        const norm = g.getAttribute('normal') as THREE.BufferAttribute;
        const col = g.getAttribute('color') as THREE.BufferAttribute;
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;

        positions.set(pos.array as Float32Array, vOffset * 3);
        normals.set(norm.array as Float32Array, vOffset * 3);
        colors.set(col.array as Float32Array, vOffset * 3);
        uvs.set(uv.array as Float32Array, vOffset * 2);

        if (g.index) {
            const idxArr = g.index.array;
            for (let k = 0; k < idxArr.length; k++) {
                indices[iOffset + k] = idxArr[k]! + vOffset;
            }
            iOffset += idxArr.length;
        } else {
            for (let k = 0; k < pos.count; k++) {
                indices[iOffset + k] = vOffset + k;
            }
            iOffset += pos.count;
        }

        vOffset += pos.count;
        g.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    merged.setIndex(new THREE.BufferAttribute(indices, 1));
    return merged;
}

interface UndercutSample {
    hemPhi: number;
    partGroove: number;
    lobeGroove: number;
}

/**
 * High, clean undercut hairline matching Sky's swept-back pompadour-undercut silhouette:
 * - Open forehead with an off-center swept part
 * - High crisp undercut line above the ears/temples
 * - Clean swept chevron taper across the mid-back above the fade
 */
function sampleUndercutHairline(signedT: number): UndercutSample {
    const absT = Math.abs(signedT);

    const frontToSide = smoothstep(0.42, 1.18, absT);
    const sideToBack = smoothstep(1.55, 2.55, absT);

    // Natural hairline: framed brow (~1.30), mid-side undercut (~1.58), full back (~1.78) above the fade
    let basePhi = 1.3 * (1 - frontToSide) + 1.58 * frontToSide;
    basePhi = basePhi * (1 - sideToBack) + 1.78 * sideToBack;

    // Slight chevron peak dipping nicely at center-back
    const backV = gauss(Math.PI - absT, 0.0, 0.42);
    basePhi += 0.08 * backV;

    // Asymmetric swept part slightly left of center + clean sculpted volume creases
    const partGroove = gauss(signedT, -0.22, 0.16);
    const frontRightWave = gauss(signedT, 0.56, 0.13);
    const templeLeftNotch = gauss(signedT, -0.88, 0.14);
    const templeRightNotch = gauss(signedT, 1.05, 0.14);
    const backSweepOuter = gauss(absT, 2.08, 0.18);
    const backSweepInner = gauss(absT, 2.66, 0.16);

    const hemPhi =
        basePhi -
        0.16 * partGroove -
        0.075 * frontRightWave -
        0.08 * templeLeftNotch -
        0.075 * templeRightNotch -
        0.065 * backSweepOuter -
        0.045 * backSweepInner;

    const lobeGroove = Math.min(
        1,
        0.85 * frontRightWave +
            0.8 * templeLeftNotch +
            0.75 * templeRightNotch +
            0.7 * backSweepOuter +
            0.55 * backSweepInner,
    );

    return { hemPhi, partGroove, lobeGroove };
}

/**
 * Plush, sculpted swept-back top cap with generous crown loft and crisp undercut rim.
 */
function createUndercutTopShellGeometry(): THREE.BufferGeometry {
    const radialSegs = 72;
    const outerRings = 20;
    const totalRings = outerRings + 2; // +1 rounded undercut lip, +1 tucked inner ring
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

            const { hemPhi, partGroove, lobeGroove } = sampleUndercutHairline(signedT);

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.024;
            if (isInner) phi = Math.max(0.22, hemPhi - 0.09);

            // Plush swept-back crown volume: fuller across the top/temples, cleanly undercut at the rim
            const midBelt = smoothstep(0.1, 0.56, u) * (1 - 0.34 * smoothstep(0.74, 1.0, u));
            const crownLoft = (1 - smoothstep(0.35, 0.92, u)) * 0.065;
            const frontPomp = gauss(signedT, 0.16, 0.85) * smoothstep(0.14, 0.65, u);
            const sideWing =
                smoothstep(0.45, 1.25, absT) * (1 - smoothstep(1.85, 2.65, absT));
            const backLoft = smoothstep(1.6, 2.7, absT) * smoothstep(0.16, 0.68, u);

            let scale =
                1.095 +
                crownLoft * 0.72 +
                0.048 * frontPomp * midBelt +
                0.046 * sideWing * midBelt +
                0.038 * backLoft;
            scale -= 0.032 * smoothstep(0.7, 1.0, u);

            const partStrength = smoothstep(0.12, 0.58, u);
            const lobeStrength = smoothstep(0.26, 0.86, u);
            scale += 0.016 * (1 - lobeGroove) * lobeStrength;
            scale -= 0.038 * partGroove * partStrength;
            scale -= 0.026 * lobeGroove * lobeStrength;

            if (isLip) scale -= 0.038;
            if (isInner) scale = 0.92;

            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);
            const x = HEAD_RX * scale * sinPhi * Math.sin(theta);
            const y = HEAD_RY * scale * cosPhi;
            const z = HEAD_RZ * scale * sinPhi * Math.cos(theta);

            const idx = i * rowStride + j;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            uvs[idx * 2] = j / radialSegs;
            uvs[idx * 2 + 1] = u;

            const heightGrad = 0.84 + 0.15 * smoothstep(-0.08, 0.21, y);
            const grooveAO =
                0.052 * partGroove * partStrength + 0.036 * lobeGroove * lobeStrength;
            const rimAO = isInner ? 0.13 : isLip ? 0.065 : 0;
            const shade = THREE.MathUtils.clamp(heightGrad - grooveAO - rimAO, 0.72, 0.99);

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

    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    for (let j = 0; j <= radialSegs; j++) {
        norm.setXYZ(j, 0, 1, 0);
    }
    averageSeamNormals(geo, totalRings, radialSegs, 1);

    return geo;
}

/**
 * Alpha lookup texture for the clean Sky-style undercut taper fade.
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
        const v = 1 - y / (h - 1);
        for (let x = 0; x < w; x++) {
            const phase = (x / w) * Math.PI * 2;
            const fineGrain =
                (Math.sin(phase * 14) * 0.6 + Math.sin(phase * 27 + 1.3) * 0.4) *
                0.04 *
                smoothstep(0.05, 0.25, v) *
                (1 - smoothstep(0.75, 0.98, v));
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
 * Skull-hugging undercut taper fade beneath the swept top cap around the sides and back.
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

            const { hemPhi } = sampleUndercutHairline(signedT);

            // Fade wraps cleanly from just behind the temples all the way across the nape
            const sideMask = smoothstep(0.88, 1.3, absT);
            const backWeight = smoothstep(1.42, 2.45, absT);

            const fadeDrop = 0.48 * (1 - backWeight) + 0.82 * backWeight;
            const phiStart = hemPhi - 0.12;
            const phiEnd = Math.min(Math.PI - 0.18, hemPhi + fadeDrop);
            const phi = phiStart + v * (phiEnd - phiStart);

            const scale = 1.022 - 0.012 * v;
            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);
            const x = HEAD_RX * scale * sinPhi * Math.sin(theta);
            const y = HEAD_RY * scale * cosPhi;
            const z = HEAD_RZ * scale * sinPhi * Math.cos(theta);

            const idx = i * rowStride + j;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            const vertFade = Math.pow(1 - smoothstep(0.22, 1.0, v), 1.18);
            const alpha = vertFade * sideMask * 0.94;

            uvs[idx * 2] = (j / radialSegs) * 4;
            uvs[idx * 2 + 1] = THREE.MathUtils.clamp(alpha, 0, 1);

            const shade = 0.78 + 0.12 * (1 - smoothstep(0.0, 0.55, v));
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
    averageSeamNormals(geo, rings, radialSegs, 0);

    return geo;
}

/**
 * Smooth, clean sculpted lock with root normal blending so front bangs exit seamlessly.
 */
function createCleanLockGeometry(
    points: readonly (readonly [number, number, number])[],
    maxWidth: number,
    maxThickness: number,
    shadeRange: readonly [number, number] = [0.83, 0.99],
): THREE.BufferGeometry {
    const lengthSegs = 14;
    const radialSegs = 10;
    const rowStride = radialSegs + 1;
    const vertCount = (lengthSegs + 1) * rowStride;

    const curve = new THREE.CatmullRomCurve3(
        points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
        false,
        'catmullrom',
        0.5,
    );

    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const tPerVertex = new Float32Array(vertCount);
    const indices: number[] = [];

    const p = new THREE.Vector3();
    const T = new THREE.Vector3();
    const out = new THREE.Vector3();
    const B = new THREE.Vector3();
    const N = new THREE.Vector3();
    const fallback = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i <= lengthSegs; i++) {
        const t = i / lengthSegs;
        curve.getPoint(t, p);
        curve.getTangent(t, T).normalize();

        out.copy(p);
        if (out.lengthSq() < 1e-5) out.set(0, 1, 0);
        else out.normalize();

        B.crossVectors(out, T);
        if (B.lengthSq() < 1e-5) B.crossVectors(fallback, T);
        B.normalize();
        N.crossVectors(T, B).normalize();

        let widthScale = 0.002;
        let thickScale = 0.002;
        if (t > 0 && t < 1) {
            const rootW = smoothstep(0.0, 0.22, t);
            const rootT = smoothstep(0.1, 0.36, t);
            const tip =
                t < 0.42
                    ? 1
                    : Math.pow(Math.cos(((t - 0.42) / 0.58) * (Math.PI * 0.5)), 1.08);
            widthScale = Math.max(0.002, rootW * tip);
            thickScale = Math.max(0.002, rootT * tip);
        }

        const rx = maxWidth * 0.5 * widthScale;
        const ryOut = maxThickness * 0.65 * thickScale;
        const ryIn = maxThickness * 0.35 * thickScale;

        for (let j = 0; j <= radialSegs; j++) {
            const theta = (j / radialSegs) * Math.PI * 2;
            const c = Math.cos(theta);
            const s = Math.sin(theta);

            const wOffset = c * rx;
            const nOffset = s >= 0 ? s * ryOut : s * ryIn;

            const vx = p.x + B.x * wOffset + N.x * nOffset;
            const vy = p.y + B.y * wOffset + N.y * nOffset;
            const vz = p.z + B.z * wOffset + N.z * nOffset;

            const idx = i * rowStride + j;
            positions[idx * 3] = vx;
            positions[idx * 3 + 1] = vy;
            positions[idx * 3 + 2] = vz;

            uvs[idx * 2] = j / radialSegs;
            uvs[idx * 2 + 1] = t;
            tPerVertex[idx] = t;

            const crest = 0.5 + 0.5 * s;
            const height = smoothstep(-0.08, 0.21, vy);
            const shade =
                shadeRange[0] +
                (shadeRange[1] - shadeRange[0]) * (0.35 * crest + 0.65 * height);

            colors[idx * 3] = shade;
            colors[idx * 3 + 1] = shade;
            colors[idx * 3 + 2] = shade;
        }
    }

    for (let i = 0; i < lengthSegs; i++) {
        for (let j = 0; j < radialSegs; j++) {
            const a = i * rowStride + j;
            const b = (i + 1) * rowStride + j;
            const c = (i + 1) * rowStride + (j + 1);
            const d = i * rowStride + (j + 1);
            indices.push(a, d, b, d, c, b);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    averageSeamNormals(geo, lengthSegs, radialSegs, 0);

    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    for (let idx = 0; idx < vertCount; idx++) {
        const t = tPerVertex[idx]!;
        const blend = 1 - smoothstep(0.16, 0.45, t);
        if (blend <= 0) continue;

        const vx = positions[idx * 3]!;
        const vy = positions[idx * 3 + 1]!;
        const vz = positions[idx * 3 + 2]!;
        const invR = 1 / (Math.hypot(vx, vy, vz) || 1);

        const bx = norm.getX(idx) * (1 - blend) + vx * invR * blend;
        const by = norm.getY(idx) * (1 - blend) + vy * invR * blend;
        const bz = norm.getZ(idx) * (1 - blend) + vz * invR * blend;
        const blen = Math.hypot(bx, by, bz) || 1;
        norm.setXYZ(idx, bx / blen, by / blen, bz / blen);
    }

    return geo;
}

function buildSignatureFrontLocks(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [
        // Signature sleek dangling front lock curving gracefully just off-center past the brow
        createCleanLockGeometry(
            [
                [-0.018, 0.145, HEAD_RZ * 0.88],
                [0.022, 0.118, HEAD_RZ * 1.08],
                [0.046, 0.064, HEAD_RZ * 1.11],
                [0.042, 0.012, HEAD_RZ * 1.04],
            ],
            0.056,
            0.03,
            [0.84, 0.99],
        ),
        // Subtle swept left-temple framing tuft balancing the asymmetric undercut silhouette
        createCleanLockGeometry(
            [
                [-0.072, 0.136, HEAD_RZ * 0.76],
                [-0.124, 0.102, HEAD_RZ * 0.88],
                [-0.158, 0.052, HEAD_RZ * 0.8],
                [-0.172, 0.008, HEAD_RZ * 0.6],
            ],
            0.052,
            0.026,
            [0.82, 0.98],
        ),
    ];

    return mergeHairParts(parts);
}

function buildRibbonTube(
    pts: readonly THREE.Vector3[],
    segCount: number,
    radSegs: number,
    radiusAt: (u: number) => readonly [number, number],
): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3([...pts], false, 'catmullrom', 0.5);
    const rowStride = radSegs + 1;
    const vertCount = (segCount + 1) * rowStride;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const center = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const outward = new THREE.Vector3();
    const binormal = new THREE.Vector3();

    for (let i = 0; i <= segCount; i++) {
        const u = i / segCount;
        curve.getPoint(u, center);
        curve.getTangent(u, tangent).normalize();

        outward.copy(center).normalize();
        outward.addScaledVector(tangent, -outward.dot(tangent)).normalize();
        binormal.crossVectors(tangent, outward).normalize();

        const [rOut, rHeight] = radiusAt(u);
        for (let j = 0; j <= radSegs; j++) {
            const v = (j / radSegs) * Math.PI * 2;
            const c = Math.cos(v);
            const s = Math.sin(v);
            const idx = i * rowStride + j;
            positions[idx * 3] = center.x + outward.x * c * rOut + binormal.x * s * rHeight;
            positions[idx * 3 + 1] = center.y + outward.y * c * rOut + binormal.y * s * rHeight;
            positions[idx * 3 + 2] = center.z + outward.z * c * rOut + binormal.z * s * rHeight;
            uvs[idx * 2] = j / radSegs;
            uvs[idx * 2 + 1] = u;
        }
    }

    for (let i = 0; i < segCount; i++) {
        for (let j = 0; j < radSegs; j++) {
            const a = i * rowStride + j;
            const b = (i + 1) * rowStride + j;
            const c = (i + 1) * rowStride + (j + 1);
            const d = i * rowStride + (j + 1);
            indices.push(a, b, d, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function sampleCircletPoint(theta: number, bandScale = 1.165, phiOffset = 0): THREE.Vector3 {
    const absT = Math.abs(theta);
    // Seated cleanly along the upper brow hairline, sweeping back along the temples
    const phi =
        1.02 + 0.15 * smoothstep(0.0, 1.0, absT) + 0.13 * smoothstep(1.05, 2.0, absT) + phiOffset;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    return new THREE.Vector3(
        HEAD_RX * bandScale * sinPhi * Math.sin(theta),
        HEAD_RY * bandScale * cosPhi,
        HEAD_RZ * bandScale * sinPhi * Math.cos(theta),
    );
}

function createCircletBandGeometry(): THREE.BufferGeometry {
    const pts: THREE.Vector3[] = [];
    const segCount = 26;
    for (let i = 0; i <= segCount; i++) {
        const t = i / segCount;
        const theta = THREE.MathUtils.lerp(-Math.PI * 0.56, Math.PI * 0.56, t);
        pts.push(sampleCircletPoint(theta, 1.175));
    }
    return buildRibbonTube(pts, 34, 8, (u) => {
        const front = Math.sin(u * Math.PI);
        return [0.005 + 0.0055 * front, 0.007 + 0.009 * Math.pow(front, 1.15)];
    });
}

function createCrownArchGeometry(): THREE.BufferGeometry {
    const pts: THREE.Vector3[] = [];
    const segCount = 26;
    for (let i = 0; i <= segCount; i++) {
        const t = i / segCount;
        const theta = THREE.MathUtils.lerp(-0.88, 0.88, t);
        const centerRise = Math.pow(Math.sin(t * Math.PI), 1.4);
        pts.push(sampleCircletPoint(theta, 1.18 + 0.045 * centerRise, -0.26 * centerRise));
    }
    return buildRibbonTube(pts, 32, 8, (u) => {
        const front = Math.sin(u * Math.PI);
        return [0.0044 + 0.004 * front, 0.005 + 0.0062 * front];
    });
}

function createCrescentCrestGeometry(): THREE.BufferGeometry {
    const arcSegs = 24;
    const radSegs = 10;
    const rowStride = radSegs + 1;
    const vertCount = (arcSegs + 1) * rowStride;

    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const radius = 0.068;
    const arcSpan = Math.PI * 1.24;

    for (let i = 0; i <= arcSegs; i++) {
        const u = i / arcSegs;
        const ang = -Math.PI * 0.5 + (u - 0.5) * arcSpan;
        const cx = Math.cos(ang) * radius;
        const cy = Math.sin(ang) * radius;

        const profile = Math.sin(u * Math.PI);
        const rx = 0.0018 + 0.015 * Math.pow(profile, 0.8);
        const rz = 0.0018 + 0.0085 * Math.pow(profile, 0.8);

        const nx = Math.cos(ang);
        const ny = Math.sin(ang);

        for (let j = 0; j <= radSegs; j++) {
            const v = (j / radSegs) * Math.PI * 2;
            const c = Math.cos(v);
            const s = Math.sin(v);

            const idx = i * rowStride + j;
            positions[idx * 3] = cx + nx * c * rx;
            positions[idx * 3 + 1] = cy + ny * c * rx;
            positions[idx * 3 + 2] = s * rz;

            uvs[idx * 2] = j / radSegs;
            uvs[idx * 2 + 1] = u;
        }
    }

    for (let i = 0; i < arcSegs; i++) {
        for (let j = 0; j < radSegs; j++) {
            const a = i * rowStride + j;
            const b = (i + 1) * rowStride + j;
            const c = (i + 1) * rowStride + (j + 1);
            const d = i * rowStride + (j + 1);
            indices.push(a, b, d, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

export function buildCrescentCrownMaleHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    // 1. Clean sculpted swept-back undercut top shell
    const shellGeo = createUndercutTopShellGeometry();
    geos.push(shellGeo);
    const shellMesh = new THREE.Mesh(shellGeo, material);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    group.add(shellMesh);

    // 2. Smooth skull-hugging undercut taper fade beneath the sides & back
    const fadeAlphaTex = createFadeAlphaTexture();
    const fadeMaterial = material.clone() as THREE.MeshStandardMaterial;
    fadeMaterial.transparent = true;
    fadeMaterial.depthWrite = false;
    fadeMaterial.alphaMap = fadeAlphaTex;
    fadeMaterial.polygonOffset = true;
    fadeMaterial.polygonOffsetFactor = -1;
    fadeMaterial.polygonOffsetUnits = -1;
    fadeMaterial.needsUpdate = true;
    mats.push(fadeMaterial);

    const fadeGeo = createTaperFadeGeometry();
    geos.push(fadeGeo);
    const fadeMesh = new THREE.Mesh(fadeGeo, fadeMaterial);
    fadeMesh.castShadow = false;
    fadeMesh.receiveShadow = true;
    group.add(fadeMesh);

    // 3. Signature clean dangling front lock + subtle left temple sweep
    const locksGeo = buildSignatureFrontLocks();
    geos.push(locksGeo);
    const locksMesh = new THREE.Mesh(locksGeo, material);
    locksMesh.castShadow = true;
    locksMesh.receiveShadow = true;
    group.add(locksMesh);

    // 4. Matching lunar brass/gold circlet, brow arch & upturned crescent crest
    const circletMat = new THREE.MeshStandardMaterial({
        color: 0xf0dfb4,
        emissive: 0x45381f,
        emissiveIntensity: 0.25,
        roughness: 0.26,
        metalness: 0.78,
    });
    const starMat = new THREE.MeshStandardMaterial({
        color: 0xeaffff,
        emissive: 0x86f5ff,
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.22,
    });
    const starAuraMat = new THREE.MeshBasicMaterial({
        color: 0xa4faff,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    mats.push(circletMat, starMat, starAuraMat);

    const bandGeo = createCircletBandGeometry();
    const archGeo = createCrownArchGeometry();
    geos.push(bandGeo, archGeo);

    for (const partGeo of [bandGeo, archGeo]) {
        const m = new THREE.Mesh(partGeo, circletMat);
        m.castShadow = true;
        group.add(m);
    }

    // 5. Cyan starlight diamond gems mounted on the center brow & left/right temples
    const gemGeo = new THREE.OctahedronGeometry(0.014, 0);
    gemGeo.scale(0.84, 1.32, 0.72);
    geos.push(gemGeo);

    const browGemPt = sampleCircletPoint(0, 1.19, 0.01);
    const browGem = new THREE.Mesh(gemGeo, starMat);
    browGem.position.copy(browGemPt);
    browGem.scale.setScalar(1.22);
    group.add(browGem);

    for (const side of [-1, 1] as const) {
        const templePt = sampleCircletPoint(side * 0.82, 1.185, 0);
        const templeGem = new THREE.Mesh(gemGeo, starMat);
        templeGem.position.copy(templePt);
        templeGem.rotation.z = -side * 0.42;
        templeGem.scale.setScalar(0.95);
        group.add(templeGem);
    }

    // 6. Upturned gold crescent moon crest seated atop the upper crown arch
    const peakPt = sampleCircletPoint(0, 1.215, -0.25);
    const crescentGeo = createCrescentCrestGeometry();
    geos.push(crescentGeo);
    const crescentMesh = new THREE.Mesh(crescentGeo, circletMat);
    crescentMesh.position.set(0, peakPt.y + 0.068, peakPt.z - 0.014);
    crescentMesh.rotation.x = -0.14;
    crescentMesh.castShadow = true;
    group.add(crescentMesh);

    // 7. Tall glowing cyan diamond crystal cradled inside the crescent horns
    const starGeo = new THREE.OctahedronGeometry(0.028, 0);
    starGeo.scale(0.74, 1.52, 0.72);
    const starMesh = new THREE.Mesh(starGeo, starMat);
    starMesh.position.set(0, peakPt.y + 0.088, peakPt.z - 0.012);

    const starAuraGeo = new THREE.OctahedronGeometry(0.044, 1);
    const starAuraMesh = new THREE.Mesh(starAuraGeo, starAuraMat);
    starAuraMesh.position.copy(starMesh.position);
    starAuraMesh.visible = true;

    geos.push(starGeo, starAuraGeo);
    group.add(starMesh, starAuraMesh);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const mt of mats) mt.dispose();
            fadeAlphaTex.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'crescentCrownMale',
    label: 'Crescent Crown (M)',
    description: 'Swept-back undercut fade with a signature brow lock and lunar crescent crown',
    order: 6.5,
    build: buildCrescentCrownMaleHair,
};
