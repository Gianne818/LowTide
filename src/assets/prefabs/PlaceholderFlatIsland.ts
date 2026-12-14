import * as THREE from 'three';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

function bakeIslandPropPart(
    raw: THREE.BufferGeometry,
    colorHex: number,
    matrix: THREE.Matrix4,
    disposeSource: boolean,
): MergePartSpec {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (disposeSource) raw.dispose();
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const c = new THREE.Color(colorHex);
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return { geo: g, matrix: matrix.clone(), disposeSource: true };
}

export type PlaceholderFlatIslandVariant = 'Small' | 'Medium' | 'Large';

export interface PlaceholderFlatIslandOptions {
    readonly variant?: PlaceholderFlatIslandVariant;
    readonly seed?: number;
}

export interface PlaceholderFlatIslandResult {
    readonly group: THREE.Group;
    dispose(): void;
}

interface FlatIslandPreset {
    readonly radius: number;
    readonly aspect: number;
    readonly elevation: number;
    readonly trees: number;
    readonly shrubs: number;
    readonly rockClusters: number;
    readonly driftwood: number;
}

const PRESETS: Record<PlaceholderFlatIslandVariant, FlatIslandPreset> = {
    Small: { radius: 4.8, aspect: 1.18, elevation: 0.44, trees: 2, shrubs: 2, rockClusters: 2, driftwood: 0 },
    Medium: { radius: 7.6, aspect: 1.24, elevation: 0.68, trees: 4, shrubs: 4, rockClusters: 3, driftwood: 1 },
    Large: { radius: 11.4, aspect: 1.28, elevation: 0.96, trees: 6, shrubs: 7, rockClusters: 5, driftwood: 2 },
};

const RINGS = 9;
const SEGMENTS = 24;
const SHELF_DEPTH = 1.25;

// Matched directly to terrainPainter.ts (Valley Moss / Meadow Grass -> Warm Sand)
// so Flat Islands blend seamlessly against the sculptable terrain edge with no teal outline.
const COLOR_GRASS_TOP = new THREE.Color(0x98b474);   // ~rgb(152, 180, 116)
const COLOR_GRASS_BASE = new THREE.Color(0x8eaa6a);  // ~rgb(142, 170, 106)
const COLOR_WARM_SAND = new THREE.Color(0xd8c9a1);   // ~rgb(216, 201, 161)
const COLOR_SOFT_SAND = new THREE.Color(0xc4b793);   // ~rgb(196, 183, 147)

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

function hash(seed: number): number {
    const s = Math.sin(seed * 143.3 + 277.9) * 43758.5453;
    return s - Math.floor(s);
}

function flatLobe(angle: number, seed: number): number {
    return (
        1.0 +
        0.16 * Math.sin(angle * 2 + seed) +
        0.11 * Math.cos(angle * 3 - seed * 1.4) +
        0.05 * Math.sin(angle * 5 + seed * 2.1)
    );
}

function flatPoint(
    t: number,
    angle: number,
    preset: FlatIslandPreset,
    seed: number,
): { x: number; z: number } {
    const rad = preset.radius * t * flatLobe(angle, seed);
    return {
        x: Math.cos(angle) * rad * preset.aspect,
        z: Math.sin(angle) * rad,
    };
}

function flatProfile(t: number, elevation: number, angle: number, seed: number): number {
    const swell =
        1 +
        0.16 * Math.sin(angle + seed * 1.3) * (1 - t) +
        0.08 * Math.cos(angle * 2 - seed * 0.9) * t * (1 - t);

    if (t < 0.62) {
        const norm = t / 0.62;
        return elevation * (1 - 0.72 * Math.pow(norm, 1.75)) * swell;
    }
    const edgeT = (t - 0.62) / 0.38;
    const landLip = elevation * 0.28 * swell;
    return landLip * (1 - Math.pow(edgeT, 0.9)) - SHELF_DEPTH * Math.pow(edgeT, 2.1);
}

function colorForFlatHeight(y: number, elevation: number, seed: number): THREE.Color {
    const jitter = 0.018 * (hash(seed + y * 23.3) - 0.5);
    const grassCrown = smoothstep(elevation * 0.35, elevation * 0.85, y);
    const grassCol = COLOR_GRASS_BASE.clone().lerp(COLOR_GRASS_TOP, grassCrown);

    // Smoothly transition from grass to warm sand near the shoreline (matching terrainPainter.ts)
    const shoreSand = smoothstep(elevation * 0.42, 0.04, y);
    const col = grassCol.lerp(COLOR_WARM_SAND, shoreSand);

    // Below shoreline stay soft warm sand (no dark greenish/teal outline)
    const lowerSand = smoothstep(0.02, -SHELF_DEPTH * 0.85, y);
    col.lerp(COLOR_SOFT_SAND, lowerSand * 0.65);

    return col.offsetHSL(0, 0, jitter);
}

function buildFlatLandGeometry(preset: FlatIslandPreset, seed: number): THREE.BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const pushVertex = (x: number, y: number, z: number): number => {
        const idx = positions.length / 3;
        positions.push(x, y, z);
        const c = colorForFlatHeight(y, preset.elevation, seed + x * 0.6 + z * 0.6);
        colors.push(c.r, c.g, c.b);
        return idx;
    };

    const centerY = flatProfile(0, preset.elevation, 0, seed);
    const center = pushVertex(0, centerY, 0);
    const ringStart: number[] = [center];

    for (let r = 1; r <= RINGS; r++) {
        const t = r / RINGS;
        ringStart.push(positions.length / 3);
        for (let s = 0; s < SEGMENTS; s++) {
            const angle = (s / SEGMENTS) * Math.PI * 2;
            const { x, z } = flatPoint(t, angle, preset, seed);
            const y = flatProfile(t, preset.elevation, angle, seed);
            pushVertex(x, y, z);
        }
    }

    const firstRing = ringStart[1]!;
    for (let s = 0; s < SEGMENTS; s++) {
        const a = firstRing + s;
        const b = firstRing + ((s + 1) % SEGMENTS);
        indices.push(center, b, a);
    }

    for (let r = 1; r < RINGS; r++) {
        const inner = ringStart[r]!;
        const outer = ringStart[r + 1]!;
        for (let s = 0; s < SEGMENTS; s++) {
            const sNext = (s + 1) % SEGMENTS;
            const a = inner + s;
            const b = inner + sNext;
            const c = outer + sNext;
            const d = outer + s;
            indices.push(a, b, c, a, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

export function createPlaceholderFlatIsland(
    options: PlaceholderFlatIslandOptions = {},
): PlaceholderFlatIslandResult {
    const preset = PRESETS[options.variant ?? 'Medium'] ?? PRESETS.Medium;
    const seed = options.seed ?? hash(5) * Math.PI * 2;

    const group = new THREE.Group();
    group.name = 'placeholderFlatIsland';

    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const landGeo = buildFlatLandGeometry(preset, seed);
    const landMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
        flatShading: false,
    });
    const land = new THREE.Mesh(landGeo, landMat);
    land.castShadow = false;
    land.receiveShadow = true;
    group.add(land);
    geos.push(landGeo);
    mats.push(landMat);

    // Batch all flat-shaded horizon props (trees, canopies, shrubs, rocks, driftwood) into 1 draw call
    const propParts: MergePartSpec[] = [];
    const canopyGeo = new THREE.IcosahedronGeometry(1, 0);
    const shrubGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);

    const treeObj = new THREE.Object3D();
    const partObj = new THREE.Object3D();
    const combinedMat4 = new THREE.Matrix4();

    // Generic low-poly broadleaf trees
    for (let i = 0; i < preset.trees; i++) {
        const angle = (i / Math.max(1, preset.trees)) * Math.PI * 2 + seed * 0.85 + 0.45;
        const t = 0.18 + 0.28 * hash(seed + i * 3.7);
        const { x, z } = flatPoint(t, angle, preset, seed);
        const baseY = flatProfile(t, preset.elevation, angle, seed);

        const trunkH = 0.85 + 0.45 * hash(seed + i * 2.1);
        const leanX = (hash(seed + i * 4.1) - 0.5) * 0.14;
        const leanZ = (hash(seed + i * 7.3) - 0.5) * 0.14;

        treeObj.position.set(x, baseY - 0.04, z);
        treeObj.rotation.set(leanX, hash(seed + i * 5.9) * Math.PI * 2, leanZ);
        treeObj.scale.set(1, 1, 1);
        treeObj.updateMatrix();

        const trunkGeo = new THREE.CylinderGeometry(trunkH * 0.07, trunkH * 0.11, trunkH, 5);
        partObj.position.set(0, trunkH * 0.5, 0);
        partObj.rotation.set(0, 0, 0);
        partObj.scale.set(1, 1, 1);
        partObj.updateMatrix();
        combinedMat4.multiplyMatrices(treeObj.matrix, partObj.matrix);
        propParts.push(bakeIslandPropPart(trunkGeo, 0x6b5641, combinedMat4, true));

        const mainR = 0.42 + 0.2 * hash(seed + i * 6.3);
        partObj.position.set(0, trunkH + mainR * 0.55, 0);
        partObj.scale.set(mainR * 1.08, mainR * 0.86, mainR * 1.02);
        partObj.rotation.set(hash(seed + i) * 0.5, hash(seed + i * 2.7) * Math.PI, 0);
        partObj.updateMatrix();
        combinedMat4.multiplyMatrices(treeObj.matrix, partObj.matrix);
        propParts.push(bakeIslandPropPart(canopyGeo, 0x67854d, combinedMat4, false));

        const puffCount = 3;
        for (let p = 0; p < puffCount; p++) {
            const pAngle = (p / puffCount) * Math.PI * 2 + hash(seed + i * 3.1 + p) * 0.8;
            const pR = mainR * (0.58 + 0.16 * hash(seed + i * 4.9 + p));
            partObj.position.set(
                Math.cos(pAngle) * mainR * 0.58,
                trunkH + mainR * (p === 0 ? 0.92 : 0.42),
                Math.sin(pAngle) * mainR * 0.58,
            );
            partObj.scale.set(pR * 1.05, pR * 0.82, pR);
            partObj.rotation.set(hash(seed + p * 2.3), hash(seed + p * 7.1), 0);
            partObj.updateMatrix();
            combinedMat4.multiplyMatrices(treeObj.matrix, partObj.matrix);
            propParts.push(bakeIslandPropPart(canopyGeo, p === 0 ? 0x7b9b5c : 0x67854d, combinedMat4, false));
        }
    }

    // Coastal meadow shrubs
    for (let i = 0; i < preset.shrubs; i++) {
        const angle = hash(seed + i * 9.3) * Math.PI * 2;
        const t = 0.16 + 0.34 * hash(seed + i * 4.7);
        const { x, z } = flatPoint(t, angle, preset, seed);
        const baseY = flatProfile(t, preset.elevation, angle, seed);

        const clusterSize = 1 + (hash(seed + i * 2.3) > 0.45 ? 1 : 0);
        for (let k = 0; k < clusterSize; k++) {
            const offA = hash(seed + i * 5.1 + k * 3.7) * Math.PI * 2;
            const offR = k === 0 ? 0 : 0.22;
            const sx = 0.8 + 0.55 * hash(seed + i * 1.9 + k);
            const sy = 0.55 + 0.35 * hash(seed + i * 6.1 + k);
            const sz = 0.8 + 0.55 * hash(seed + i * 8.3 + k);

            partObj.position.set(x + Math.cos(offA) * offR, baseY + sy * 0.12, z + Math.sin(offA) * offR);
            partObj.rotation.set(0, hash(seed + i * 3.3 + k) * Math.PI, 0);
            partObj.scale.set(sx, sy, sz);
            partObj.updateMatrix();
            propParts.push(bakeIslandPropPart(shrubGeo, 0x759254, partObj.matrix, false));
        }
    }

    // Clustered flat shoreline rocks
    for (let i = 0; i < preset.rockClusters; i++) {
        const angle = hash(seed + i * 5.7) * Math.PI * 2;
        const t = 0.56 + 0.26 * hash(seed + i * 3.1);
        const { x, z } = flatPoint(t, angle, preset, seed);
        const baseY = flatProfile(t, preset.elevation, angle, seed);

        const mainSize = 0.32 + 0.28 * hash(seed + i * 4.4);
        partObj.position.set(x, baseY + mainSize * 0.14, z);
        partObj.rotation.set(
            hash(seed + i * 1.7) * 0.35,
            hash(seed + i * 8.2) * Math.PI,
            hash(seed + i * 2.9) * 0.35,
        );
        partObj.scale.set(mainSize * 1.45, mainSize * 0.44, mainSize * 1.25);
        partObj.updateMatrix();
        propParts.push(bakeIslandPropPart(rockGeo, 0x86887f, partObj.matrix, false));

        const subAngle = angle + 0.9 + hash(seed + i * 7.1) * 1.4;
        const subDist = mainSize * 1.35;
        const subSize = mainSize * (0.45 + 0.25 * hash(seed + i * 6.5));
        partObj.position.set(
            x + Math.cos(subAngle) * subDist,
            baseY + subSize * 0.1,
            z + Math.sin(subAngle) * subDist,
        );
        partObj.rotation.set(
            hash(seed + i * 3.9) * 0.4,
            hash(seed + i * 2.1) * Math.PI,
            hash(seed + i * 5.3) * 0.4,
        );
        partObj.scale.set(subSize * 1.3, subSize * 0.5, subSize * 1.1);
        partObj.updateMatrix();
        propParts.push(bakeIslandPropPart(rockGeo, 0x86887f, partObj.matrix, false));
    }

    // Weathered driftwood along the upper beach
    partObj.rotation.order = 'YXZ';
    for (let i = 0; i < preset.driftwood; i++) {
        const angle = hash(seed + i * 12.7 + 1.5) * Math.PI * 2;
        const t = 0.54 + 0.1 * hash(seed + i * 4.9);
        const { x, z } = flatPoint(t, angle, preset, seed);
        const baseY = flatProfile(t, preset.elevation, angle, seed);

        const len = 0.75 + 0.45 * hash(seed + i * 8.9);
        const logGeo = new THREE.CylinderGeometry(0.055, 0.085, len, 5);
        partObj.position.set(x, baseY + 0.04, z);
        partObj.rotation.set(Math.PI * 0.5 + (hash(seed + i * 2.2) - 0.5) * 0.12, angle + Math.PI * 0.5, 0);
        partObj.scale.set(1, 1, 1);
        partObj.updateMatrix();
        propParts.push(bakeIslandPropPart(logGeo, 0xa29580, partObj.matrix, true));
    }

    canopyGeo.dispose();
    shrubGeo.dispose();
    rockGeo.dispose();

    if (propParts.length > 0) {
        const propsGeo = mergeGeometryParts(propParts);
        const propsMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.91,
            flatShading: true,
        });
        const propsMesh = new THREE.Mesh(propsGeo, propsMat);
        propsMesh.castShadow = false;
        propsMesh.receiveShadow = true;
        group.add(propsMesh);
        geos.push(propsGeo);
        mats.push(propsMat);
    }

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}