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

function mergeIndexedGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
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

function createPulledBackShellGeometry(): THREE.BufferGeometry {
    const radialSegs = 68;
    const outerRings = 18;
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

            // Asymmetric side-swept forehead with clean pulled-back sides and tucked nape
            const sideWeight = smoothstep(0.45, 1.38, absT);
            const backWeight = smoothstep(1.55, 2.55, absT);
            const sweepSwoop = gauss(signedT, 0.38, 0.42) * 0.14;
            const sidePart = gauss(signedT, -0.34, 0.15);
            const wispNotch =
                gauss(absT, 0.78, 0.12) * 0.55 + gauss(absT, 1.48, 0.16) * 0.35;

            let hemPhi = 1.34 + sweepSwoop + 0.34 * sideWeight + 0.22 * backWeight;
            hemPhi -= 0.16 * sidePart;
            hemPhi -= 0.08 * wispNotch;

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.02;
            if (isInner) phi = Math.max(0.2, hemPhi - 0.075);

            // Snug pulled-back fit so ponytail silhouette dominates
            const backGather = gauss(absT, Math.PI, 0.65) * smoothstep(0.25, 0.75, u);
            let scale = 1.078 + 0.018 * backGather;
            scale -= 0.014 * smoothstep(0.72, 1.0, u);
            scale -= 0.03 * sidePart * smoothstep(0.14, 0.6, u);
            scale -= 0.016 * wispNotch * smoothstep(0.32, 0.85, u);

            if (isLip) scale -= 0.03;
            if (isInner) scale = 0.89;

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

            const heightGrad = 0.83 + 0.15 * smoothstep(-0.12, 0.19, y);
            const grooveAO = 0.036 * sidePart * smoothstep(0.14, 0.6, u);
            const rimAO = isInner ? 0.12 : isLip ? 0.06 : 0;
            const shade = THREE.MathUtils.clamp(heightGrad - grooveAO - rimAO, 0.72, 0.98);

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

function createPonytailRibbon(
    points: readonly [number, number, number][],
    maxWidth: number,
    maxThickness: number,
    shadeRange: [number, number] = [0.78, 0.98],
): THREE.BufferGeometry {
    const lengthSegs = 16;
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
    const indices: number[] = [];

    const p = new THREE.Vector3();
    const T = new THREE.Vector3();
    const out = new THREE.Vector3(0, 0.35, -0.94).normalize();
    const B = new THREE.Vector3();
    const N = new THREE.Vector3();
    const fallback = new THREE.Vector3(1, 0, 0);

    for (let i = 0; i <= lengthSegs; i++) {
        const t = i / lengthSegs;
        curve.getPoint(t, p);
        curve.getTangent(t, T).normalize();

        B.crossVectors(out, T);
        if (B.lengthSq() < 1e-5) B.crossVectors(fallback, T);
        B.normalize();
        N.crossVectors(T, B).normalize();

        let widthScale = 0.002;
        let thickScale = 0.002;
        if (t > 0 && t < 1) {
            // Pinched at hair-tie knot, billowing gracefully through mid-tail, tapering to a point
            const knotSwell = 0.36 + 0.64 * smoothstep(0.05, 0.34, t);
            const tip =
                t < 0.45
                    ? 1
                    : Math.pow(Math.cos(((t - 0.45) / 0.55) * (Math.PI * 0.5)), 1.08);
            widthScale = Math.max(0.002, knotSwell * tip);
            thickScale = Math.max(0.002, knotSwell * tip);
        }

        const rx = maxWidth * 0.5 * widthScale;
        const ryOut = maxThickness * 0.62 * thickScale;
        const ryIn = maxThickness * 0.38 * thickScale;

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

            const crest = 0.5 + 0.5 * s;
            const archBright = smoothstep(-0.22, 0.16, vy);
            const shade =
                shadeRange[0] +
                (shadeRange[1] - shadeRange[0]) * (0.35 * crest + 0.65 * archBright);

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

    return geo;
}

export function buildHighPonytailHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const customMats: THREE.Material[] = [];

    // 1. Snug pulled-back shell
    const shellGeo = createPulledBackShellGeometry();
    geos.push(shellGeo);
    const shellMesh = new THREE.Mesh(shellGeo, material);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    group.add(shellMesh);

    // 2. Merged sweeping 5-ribbon high ponytail anchored at [0, 0.095, -0.192]
    const tailGeos: THREE.BufferGeometry[] = [
        // Central main cascade
        createPonytailRibbon(
            [
                [0.0, 0.088, -0.168],
                [0.0, 0.132, -0.258],
                [0.012, 0.02, -0.328],
                [0.02, -0.145, -0.342],
                [0.008, -0.26, -0.32],
            ],
            0.125,
            0.082,
        ),
        // Left upper billow
        createPonytailRibbon(
            [
                [-0.012, 0.088, -0.172],
                [-0.046, 0.122, -0.248],
                [-0.068, 0.015, -0.31],
                [-0.056, -0.12, -0.312],
                [-0.038, -0.21, -0.295],
            ],
            0.092,
            0.058,
            [0.8, 0.98],
        ),
        // Right upper billow
        createPonytailRibbon(
            [
                [0.012, 0.088, -0.172],
                [0.048, 0.118, -0.246],
                [0.072, 0.012, -0.305],
                [0.064, -0.118, -0.315],
                [0.048, -0.205, -0.298],
            ],
            0.092,
            0.058,
            [0.8, 0.98],
        ),
        // Left lower under-wisp
        createPonytailRibbon(
            [
                [-0.01, 0.075, -0.176],
                [-0.036, 0.045, -0.252],
                [-0.048, -0.085, -0.282],
                [-0.028, -0.185, -0.268],
            ],
            0.074,
            0.046,
            [0.74, 0.9],
        ),
        // Right lower under-wisp
        createPonytailRibbon(
            [
                [0.01, 0.075, -0.176],
                [0.038, 0.042, -0.25],
                [0.052, -0.088, -0.284],
                [0.036, -0.182, -0.272],
            ],
            0.074,
            0.046,
            [0.74, 0.9],
        ),
    ];

    const tailGeo = mergeIndexedGeometries(tailGeos);
    geos.push(tailGeo);
    const tailMesh = new THREE.Mesh(tailGeo, material);
    tailMesh.castShadow = true;
    tailMesh.receiveShadow = true;
    group.add(tailMesh);

    // 3. Coastal ribbon tie ring at ponytail knot
    const tieGeo = new THREE.TorusGeometry(0.042, 0.012, 8, 18);
    const tieAxis = new THREE.Vector3(0, 0.42, -0.91).normalize();
    const tieQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tieAxis);
    tieGeo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(tieQuat));
    tieGeo.translate(0, 0.098, -0.198);
    geos.push(tieGeo);

    const tieMat = new THREE.MeshStandardMaterial({
        color: 0x7cb8bd,
        roughness: 0.48,
        metalness: 0.14,
    });
    customMats.push(tieMat);
    const tieMesh = new THREE.Mesh(tieGeo, tieMat);
    tieMesh.castShadow = true;
    group.add(tieMesh);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of customMats) m.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'highPonytail',
    label: 'Breeze Ponytail',
    description: 'Side-swept bangs gathered into a sweeping high ponytail',
    order: 55,
    build: buildHighPonytailHair,
};