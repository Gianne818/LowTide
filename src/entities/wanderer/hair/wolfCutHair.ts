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

const CROWN_AHOGE: readonly AhogeSpec[] = [
    {
        points: [
            [0.01, 0.176, 0.008],
            [0.024, 0.214, 0.018],
            [0.062, 0.246, 0.032],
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

function createWolfShellGeometry(): THREE.BufferGeometry {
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

            const sideWeight = smoothstep(0.5, 1.45, absT);
            const backWeight = smoothstep(1.55, 2.55, absT);

            let hemPhi = 1.5 + 0.24 * sideWeight + 0.18 * backWeight;
            const partGroove = gauss(signedT, 0.06, 0.14);
            const lobeGroove =
                0.85 * gauss(absT, 0.48, 0.11) +
                0.75 * gauss(absT, 0.96, 0.12) +
                0.65 * gauss(absT, 1.56, 0.14) +
                0.55 * gauss(absT, 2.22, 0.16) +
                0.45 * gauss(absT, 2.82, 0.15);

            hemPhi -= 0.24 * partGroove;
            hemPhi -= 0.11 * lobeGroove;

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.022;
            if (isInner) phi = Math.max(0.2, hemPhi - 0.075);

            const midBelt = smoothstep(0.12, 0.55, u) * (1 - 0.3 * smoothstep(0.76, 1.0, u));
            const sideFullness =
                smoothstep(0.45, 1.35, absT) * (1 - smoothstep(2.0, 2.75, absT));
            const backLoft = smoothstep(1.55, 2.65, absT) * smoothstep(0.16, 0.65, u);

            let scale = 1.095 + 0.04 * sideFullness * midBelt + 0.036 * backLoft;
            scale -= 0.018 * smoothstep(0.7, 1.0, u);

            const partStrength = smoothstep(0.1, 0.58, u);
            const lobeStrength = smoothstep(0.28, 0.85, u);
            scale += 0.016 * (1 - lobeGroove) * lobeStrength;
            scale -= 0.048 * partGroove * partStrength;
            scale -= 0.034 * lobeGroove * lobeStrength;

            if (isLip) scale -= 0.032;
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

            const heightGrad = 0.82 + 0.16 * smoothstep(-0.12, 0.19, y);
            const grooveAO =
                0.045 * partGroove * partStrength + 0.032 * lobeGroove * lobeStrength;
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

function createBlendedLockGeometry(
    points: readonly [number, number, number][],
    maxWidth: number,
    maxThickness: number,
    shadeRange: [number, number] = [0.78, 0.96],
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
    const fallback = new THREE.Vector3(0, 0, 1);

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
            const rootT = smoothstep(0.1, 0.4, t);
            const tip =
                t < 0.44
                    ? 1
                    : Math.pow(Math.cos(((t - 0.44) / 0.56) * (Math.PI * 0.5)), 1.05);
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
            const height = smoothstep(-0.16, 0.18, vy);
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

    // Blend root normals toward spherical radial normals to hide shell exit seams
    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    for (let idx = 0; idx < vertCount; idx++) {
        const t = tPerVertex[idx]!;
        const blend = 1 - smoothstep(0.16, 0.46, t);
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

export function buildWolfCutHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];

    // 1. Primary sculpted open-hem shell
    const shellGeo = createWolfShellGeometry();
    geos.push(shellGeo);
    const shellMesh = new THREE.Mesh(shellGeo, material);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    group.add(shellMesh);

    // 2. Merged feathered nape flip-out locks + cheek-framing side wisps
    const lockGeos: THREE.BufferGeometry[] = [];

    // 5 shaggy layered nape locks fanning outward past collar
    const napeSpecs: readonly { x0: number; xTip: number; yTip: number; zTip: number; w: number }[] = [
        { x0: -0.115, xTip: -0.165, yTip: -0.155, zTip: -0.175, w: 0.088 },
        { x0: -0.058, xTip: -0.085, yTip: -0.182, zTip: -0.232, w: 0.096 },
        { x0: 0.0, xTip: 0.01, yTip: -0.195, zTip: -0.248, w: 0.105 },
        { x0: 0.058, xTip: 0.088, yTip: -0.18, zTip: -0.23, w: 0.096 },
        { x0: 0.115, xTip: 0.165, yTip: -0.152, zTip: -0.172, w: 0.088 },
    ];

    for (const n of napeSpecs) {
        lockGeos.push(
            createBlendedLockGeometry(
                [
                    [n.x0 * 0.82, 0.015, -0.145],
                    [n.x0, -0.06, -0.206],
                    [n.xTip * 0.92, n.yTip * 0.72, n.zTip * 0.9],
                    [n.xTip, n.yTip, n.zTip],
                ],
                n.w,
                0.044,
            ),
        );
    }

    // Symmetrical shaggy cheek-framing wisps
    for (const side of [-1, 1] as const) {
        lockGeos.push(
            createBlendedLockGeometry(
                [
                    [side * 0.145, 0.04, 0.055],
                    [side * 0.194, -0.035, 0.102],
                    [side * 0.188, -0.095, 0.118],
                    [side * 0.16, -0.138, 0.112],
                ],
                0.062,
                0.032,
                [0.82, 0.97],
            ),
        );
    }

    const mergedLocksGeo = mergeIndexedGeometries(lockGeos);
    geos.push(mergedLocksGeo);
    const locksMesh = new THREE.Mesh(mergedLocksGeo, material);
    locksMesh.castShadow = true;
    locksMesh.receiveShadow = true;
    group.add(locksMesh);

    // 3. Crown ahoge strand
    const ahogeGeos = addAhogeStrands(group, material, CROWN_AHOGE);
    geos.push(...ahogeGeos);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'wolfCut',
    label: 'Wolf Cut',
    description: 'Shaggy layered bangs with wind-feathered nape locks',
    order: 40,
    build: buildWolfCutHair,
};