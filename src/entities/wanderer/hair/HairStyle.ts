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

export type HairStyleBuilder = (material: THREE.Material) => HairStyleBuildResult;

export interface HairStyleDefinition {
    readonly id: string;
    readonly label: string;
    readonly description: string;
    readonly order?: number;
    readonly build: HairStyleBuilder;
}

export const DEFAULT_HAIR_ID = 'twoBlockCurtain';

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
