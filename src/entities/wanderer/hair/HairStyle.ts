import * as THREE from 'three';

export interface HairStyleBuildResult {
    readonly group: THREE.Group;
    dispose(): void;
}

export interface AhogeSpec {
    readonly points: readonly (readonly [number, number, number])[];
    readonly width: number;
    readonly thickness: number;
}

function smoothstep01(e0: number, e1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
}

/**
 * Sweeps a tapered, ribbon-like 3D ahoge strand along a Catmull-Rom curve
 * with parallel-transport framing and linear grayscale vertex colors.
 */
export function createAhogeGeometry(spec: AhogeSpec): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3(
        spec.points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    );

    const lengthSegs = 16;
    const radialSegs = 10;
    const ringCount = lengthSegs; // rings 0..lengthSegs-1; final point is closed tip apex
    const stride = radialSegs + 1;
    const vertCount = ringCount * stride + 1;

    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const center = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const uVec = new THREE.Vector3();
    const vVec = new THREE.Vector3();

    const tangent0 = curve.getTangent(0).normalize();
    const ref = Math.abs(tangent0.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    uVec.crossVectors(tangent0, ref).normalize();
    vVec.crossVectors(tangent0, uVec).normalize();

    for (let it = 0; it < ringCount; it++) {
        const t = it / lengthSegs;
        curve.getPoint(t, center);
        curve.getTangent(t, tangent).normalize();

        if (it > 0) {
            uVec.addScaledVector(tangent, -uVec.dot(tangent)).normalize();
            vVec.crossVectors(tangent, uVec).normalize();
        }

        const taper = 1 - Math.pow(t, 1.45);
        const swell = 1 + 0.22 * Math.sin(t * Math.PI);
        const scale = Math.max(0.08, taper * swell * 0.78);
        const rx = spec.width * 0.5 * scale;
        const ry = spec.thickness * 0.5 * scale;
        const shade = THREE.MathUtils.lerp(0.84, 0.99, smoothstep01(0, 0.55, t));

        for (let ir = 0; ir <= radialSegs; ir++) {
            const theta = (ir / radialSegs) * Math.PI * 2;
            const c = Math.cos(theta);
            const s = Math.sin(theta);

            const idx = it * stride + ir;
            positions[idx * 3] = center.x + uVec.x * c * rx + vVec.x * s * ry;
            positions[idx * 3 + 1] = center.y + uVec.y * c * rx + vVec.y * s * ry;
            positions[idx * 3 + 2] = center.z + uVec.z * c * rx + vVec.z * s * ry;

            colors[idx * 3] = shade;
            colors[idx * 3 + 1] = shade;
            colors[idx * 3 + 2] = shade;

            uvs[idx * 2] = ir / radialSegs;
            uvs[idx * 2 + 1] = t;
        }
    }

    const tipIdx = ringCount * stride;
    curve.getPoint(1, center);
    positions[tipIdx * 3] = center.x;
    positions[tipIdx * 3 + 1] = center.y;
    positions[tipIdx * 3 + 2] = center.z;
    colors[tipIdx * 3] = 0.99;
    colors[tipIdx * 3 + 1] = 0.99;
    colors[tipIdx * 3 + 2] = 0.99;
    uvs[tipIdx * 2] = 0.5;
    uvs[tipIdx * 2 + 1] = 1;

    for (let it = 0; it < ringCount - 1; it++) {
        for (let ir = 0; ir < radialSegs; ir++) {
            const a = it * stride + ir;
            const b = it * stride + ir + 1;
            const c = (it + 1) * stride + ir;
            const d = (it + 1) * stride + ir + 1;
            indices.push(a, b, c, b, d, c);
        }
    }

    const lastRow = (ringCount - 1) * stride;
    for (let ir = 0; ir < radialSegs; ir++) {
        indices.push(lastRow + ir, lastRow + ir + 1, tipIdx);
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

export function addAhogeStrands(
    group: THREE.Group,
    material: THREE.Material,
    specs: readonly AhogeSpec[],
): THREE.BufferGeometry[] {
    const geos: THREE.BufferGeometry[] = [];
    for (const spec of specs) {
        const geo = createAhogeGeometry(spec);
        const mesh = new THREE.Mesh(geo, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        geos.push(geo);
    }
    return geos;
}

export const WANDERER_HEAD_RX = 0.18236;
export const WANDERER_HEAD_RY = 0.1786;
export const WANDERER_HEAD_RZ = 0.1974;

export interface HairShellSample {
    readonly hemPhi: number;
    readonly partGroove: number;
    readonly lobeGroove: number;
}

export interface HairShellOptions {
    readonly radialSegs?: number;
    readonly outerRings?: number;
    readonly baseScale?: number;
    readonly sideFullnessGain?: number;
    readonly backLoftGain?: number;
    readonly sampleHairline: (signedT: number, absT: number) => HairShellSample;
}

function averageGridSeamNormals(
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

/**
 * Builds a properly front-wound, thick sculpted hair shell with beveled cut lip,
 * tucked inner wall, lobe/part groove AO, and seamless crown/back normals.
 */
export function createSculptedHairShell(options: HairShellOptions): THREE.BufferGeometry {
    const radialSegs = options.radialSegs ?? 72;
    const outerRings = options.outerRings ?? 20;
    const totalRings = outerRings + 2; // +1 beveled cut lip, +1 tucked inner wall
    const baseScale = options.baseScale ?? 1.095;
    const sideFullnessGain = options.sideFullnessGain ?? 0.036;
    const backLoftGain = options.backLoftGain ?? 0.032;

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

            const { hemPhi, partGroove, lobeGroove } = options.sampleHairline(signedT, absT);

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.022;
            if (isInner) phi = Math.max(0.22, hemPhi - 0.075);

            const midBelt = smoothstep01(0.12, 0.56, u) * (1 - 0.28 * smoothstep01(0.76, 1.0, u));
            const sideFullness =
                smoothstep01(0.45, 1.35, absT) * (1 - smoothstep01(2.0, 2.75, absT));
            const backLoft = smoothstep01(1.5, 2.6, absT) * smoothstep01(0.16, 0.65, u);

            let scale = baseScale + sideFullnessGain * sideFullness * midBelt + backLoftGain * backLoft;
            scale -= 0.016 * smoothstep01(0.72, 1.0, u);

            const partStrength = smoothstep01(0.1, 0.58, u);
            const lobeStrength = smoothstep01(0.26, 0.85, u);
            scale += 0.014 * (1 - lobeGroove) * lobeStrength;
            scale -= 0.044 * partGroove * partStrength;
            scale -= 0.032 * lobeGroove * lobeStrength;

            if (isLip) scale -= 0.032;
            if (isInner) scale = 0.89;

            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);
            const x = WANDERER_HEAD_RX * scale * sinPhi * Math.sin(theta);
            const y = WANDERER_HEAD_RY * scale * cosPhi;
            const z = WANDERER_HEAD_RZ * scale * sinPhi * Math.cos(theta);

            const idx = i * rowStride + j;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            uvs[idx * 2] = j / radialSegs;
            uvs[idx * 2 + 1] = u;

            const heightGrad = 0.82 + 0.16 * smoothstep01(-0.12, 0.19, y);
            const grooveAO =
                0.042 * partGroove * partStrength + 0.032 * lobeGroove * lobeStrength;
            const rimAO = isInner ? 0.12 : isLip ? 0.06 : 0;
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
    averageGridSeamNormals(geo, totalRings, radialSegs, 1);

    return geo;
}

/**
 * Sweeps a plump, tapered 3D hair lock along a Catmull-Rom curve with root normals
 * blended into the skull shell so locks emerge organically with zero harsh seams.
 */
export function createBlendedLockGeometry(
    points: readonly (readonly [number, number, number])[],
    maxWidth: number,
    maxThickness: number,
    shadeRange: readonly [number, number] = [0.78, 0.97],
    bluntTip = false,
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
            const rootW = smoothstep01(0.0, 0.2, t);
            const rootT = smoothstep01(0.08, 0.36, t);
            const tip = bluntTip
                ? t < 0.86
                    ? 1
                    : Math.pow(Math.cos(((t - 0.86) / 0.14) * (Math.PI * 0.5)), 0.75)
                : t < 0.44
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

            const idx = i * rowStride + j;
            positions[idx * 3] = p.x + B.x * wOffset + N.x * nOffset;
            positions[idx * 3 + 1] = p.y + B.y * wOffset + N.y * nOffset;
            positions[idx * 3 + 2] = p.z + B.z * wOffset + N.z * nOffset;

            uvs[idx * 2] = j / radialSegs;
            uvs[idx * 2 + 1] = t;
            tPerVertex[idx] = t;

            const crest = 0.5 + 0.5 * s;
            const height = smoothstep01(-0.22, 0.18, positions[idx * 3 + 1]!);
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
    averageGridSeamNormals(geo, lengthSegs, radialSegs, 0);

    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    for (let idx = 0; idx < vertCount; idx++) {
        const t = tPerVertex[idx]!;
        const blend = 1 - smoothstep01(0.14, 0.44, t);
        if (blend <= 0) continue;

        const vx = positions[idx * 3]!;
        const vy = positions[idx * 3 + 1]!;
        const vz = positions[idx * 3 + 2]!;
        const len = Math.hypot(vx, vy, vz) || 1;
        const rx = vx / len;
        const ry = vy / len;
        const rz = vz / len;

        const nx = THREE.MathUtils.lerp(norm.getX(idx), rx, blend * 0.72);
        const ny = THREE.MathUtils.lerp(norm.getY(idx), ry, blend * 0.72);
        const nz = THREE.MathUtils.lerp(norm.getZ(idx), rz, blend * 0.72);
        const nLen = Math.hypot(nx, ny, nz) || 1;
        norm.setXYZ(idx, nx / nLen, ny / nLen, nz / nLen);
    }

    return geo;
}

export function mergeHairGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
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

export type HairStyleBuilder = (material: THREE.Material) => HairStyleBuildResult;

export interface HairStyleDefinition {
    readonly id: string;
    readonly label: string;
    readonly description: string;
    readonly order?: number;
    readonly build: HairStyleBuilder;
}

export const DEFAULT_HAIR_ID = 'sweptCrop';

const NONE_HAIR_STYLE: HairStyleDefinition = {
    id: 'none',
    label: 'None',
    description: 'Bare spirit crown',
    order: 999,
    build: () => ({
        group: new THREE.Group(),
        dispose() {},
    }),
};

// Automatically discover every *.ts file in this folder exporting `hairStyle`
// (avoiding negated globs like `!./HairStyle.ts` because Vite 6's glob HMR
// matcher breaks on `!` patterns when new files are added; Vite excludes self).
const hairModules = import.meta.glob<{ hairStyle?: HairStyleDefinition }>('./*.ts', {
    eager: true,
});

const registry = new Map<string, HairStyleDefinition>();
for (const mod of Object.values(hairModules)) {
    const def = mod?.hairStyle;
    if (def) {
        registry.set(def.id, def);
    }
}
if (!registry.has(NONE_HAIR_STYLE.id)) {
    registry.set(NONE_HAIR_STYLE.id, NONE_HAIR_STYLE);
}

const orderedStyles: readonly HairStyleDefinition[] = Array.from(registry.values()).sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100) || a.label.localeCompare(b.label),
);

export function getAvailableHairStyles(): readonly HairStyleDefinition[] {
    return orderedStyles;
}

export function isHairId(value: unknown): value is string {
    return typeof value === 'string' && registry.has(value);
}

export function getHairStyleDefinition(id: string): HairStyleDefinition {
    return registry.get(id) ?? registry.get(DEFAULT_HAIR_ID) ?? NONE_HAIR_STYLE;
}

export function buildHairStyle(id: string, material: THREE.Material): HairStyleBuildResult {
    return getHairStyleDefinition(id).build(material);
}
