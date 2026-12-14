import * as THREE from 'three';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

function bakeMountainPropPart(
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

export type PlaceholderIslandVariant = 'Small' | 'Medium' | 'Large';

export interface PlaceholderIslandOptions {
    readonly variant?: PlaceholderIslandVariant;
    readonly seed?: number;
}

export interface PlaceholderIslandResult {
    readonly group: THREE.Group;
    dispose(): void;
}

interface IslandPreset {
    readonly radius: number;
    readonly peak: number;
    readonly trees: number;
    readonly rocks: number;
}

const PRESETS: Record<PlaceholderIslandVariant, IslandPreset> = {
    Small: { radius: 4.2, peak: 1.8, trees: 2, rocks: 3 },
    Medium: { radius: 6.8, peak: 2.8, trees: 4, rocks: 5 },
    Large: { radius: 10.2, peak: 4.2, trees: 6, rocks: 7 },
};

const RINGS = 8;
const SEGMENTS = 20;
const BASE_DEPTH = 1.6;

const COLOR_PEAK_GRASS = new THREE.Color(0xa2b888);
const COLOR_MID_GRASS = new THREE.Color(0x7e9464);
const COLOR_CLIFF = new THREE.Color(0x857f72);
const COLOR_SHORE = new THREE.Color(0x9ca985);
const COLOR_SAND = new THREE.Color(0xd2c3a5);
const COLOR_UNDERWATER = new THREE.Color(0x405a54);

function hash(seed: number): number {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
}

function mountainLobe(angle: number, seed: number): number {
    return (
        1.0 +
        0.22 * Math.sin(angle * 2 + seed) +
        0.12 * Math.sin(angle * 4 - seed * 1.5) +
        0.06 * Math.cos(angle * 6 + seed * 0.8)
    );
}

function mountainProfile(t: number, peak: number, angle: number, seed: number): number {
    const ridgeNoise = 1 + 0.18 * Math.sin(angle * 3 + seed * 2.1) * (1 - t);
    const elevation = peak * Math.pow(Math.max(0, 1 - t), 1.35) * ridgeNoise;
    const underwaterDrop = BASE_DEPTH * Math.pow(t, 2.8);
    return elevation - underwaterDrop;
}

function colorForHeight(y: number, peak: number, seed: number): THREE.Color {
    const jitter = 0.035 * (hash(seed + y * 19.1) - 0.5);
    if (y > peak * 0.55) {
        return COLOR_PEAK_GRASS.clone().offsetHSL(0, 0, jitter);
    }
    if (y > peak * 0.22) {
        return COLOR_MID_GRASS.clone().lerp(COLOR_CLIFF, 0.25).offsetHSL(0, 0, jitter);
    }
    if (y > 0.12) {
        return COLOR_SHORE.clone().offsetHSL(0, 0, jitter);
    }
    if (y > -0.15) {
        return COLOR_SAND.clone().offsetHSL(0, 0, jitter);
    }
    const t = Math.max(0, Math.min(1, (y + BASE_DEPTH) / BASE_DEPTH));
    return COLOR_UNDERWATER.clone().lerp(COLOR_SAND, t * 0.3);
}

function buildLandGeometry(preset: IslandPreset, seed: number): THREE.BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const pushVertex = (x: number, y: number, z: number): number => {
        const idx = positions.length / 3;
        positions.push(x, y, z);
        const c = colorForHeight(y, preset.peak, seed + x * 0.5 + z * 0.7);
        colors.push(c.r, c.g, c.b);
        return idx;
    };

    const peakY = mountainProfile(0, preset.peak, 0, seed);
    const center = pushVertex(0, peakY, 0);
    const ringStart: number[] = [center];

    for (let r = 1; r <= RINGS; r++) {
        const t = r / RINGS;
        ringStart.push(positions.length / 3);
        for (let s = 0; s < SEGMENTS; s++) {
            const angle = (s / SEGMENTS) * Math.PI * 2;
            const rad = preset.radius * t * mountainLobe(angle, seed);
            const x = Math.cos(angle) * rad;
            const z = Math.sin(angle) * rad;
            const y = mountainProfile(t, preset.peak, angle, seed);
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

export function createPlaceholderIsland(options: PlaceholderIslandOptions = {}): PlaceholderIslandResult {
    const preset = PRESETS[options.variant ?? 'Medium'] ?? PRESETS.Medium;
    const seed = options.seed ?? hash(2) * Math.PI * 2;

    const group = new THREE.Group();
    group.name = 'placeholderMountainIsland';

    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const landGeo = buildLandGeometry(preset, seed);
    const landMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0,
        flatShading: true,
    });
    const land = new THREE.Mesh(landGeo, landMat);
    land.castShadow = false;
    land.receiveShadow = true;
    group.add(land);
    geos.push(landGeo);
    mats.push(landMat);

    // Batch all horizon island trees and shoreline boulders into 1 flat-shaded vertex-colored mesh
    const propParts: MergePartSpec[] = [];
    const partObj = new THREE.Object3D();

    const treeHeight = Math.max(0.9, preset.peak * 0.7);
    for (let i = 0; i < preset.trees; i++) {
        const angle = (i / Math.max(1, preset.trees)) * Math.PI * 2 + seed * 0.8 + 0.3;
        const t = 0.22 + 0.26 * ((i * 0.41 + hash(seed + i * 2.7)) % 1);
        const rad = preset.radius * t * mountainLobe(angle, seed);
        const x = Math.cos(angle) * rad;
        const z = Math.sin(angle) * rad;
        const baseY = mountainProfile(t, preset.peak, angle, seed);

        const h = treeHeight * (0.8 + 0.25 * hash(seed + i * 1.3));
        const leanX = (hash(seed + i * 4.1) - 0.5) * 0.12;
        const leanZ = (hash(seed + i * 7.3) - 0.5) * 0.12;

        const trunkGeo = new THREE.CylinderGeometry(h * 0.045, h * 0.08, h * 0.45, 5);
        partObj.position.set(x, baseY + h * 0.22, z);
        partObj.rotation.set(leanX, hash(seed + i) * Math.PI, leanZ);
        partObj.scale.set(1, 1, 1);
        partObj.updateMatrix();
        propParts.push(bakeMountainPropPart(trunkGeo, 0x5a4837, partObj.matrix, true));

        // Lower foliage cone
        const f1H = h * 0.55;
        const f1Geo = new THREE.ConeGeometry(h * 0.34, f1H, 6);
        partObj.position.set(x + leanX * h * 0.4, baseY + h * 0.38, z + leanZ * h * 0.4);
        partObj.rotation.set(0, hash(seed + i * 5.1) * Math.PI, 0);
        partObj.scale.set(1, 1, 1);
        partObj.updateMatrix();
        propParts.push(bakeMountainPropPart(f1Geo, 0x5f754b, partObj.matrix, true));

        // Upper foliage cone
        const f2H = h * 0.48;
        const f2Geo = new THREE.ConeGeometry(h * 0.26, f2H, 6);
        partObj.position.set(x + leanX * h * 0.65, baseY + h * 0.62, z + leanZ * h * 0.65);
        partObj.rotation.set(0, hash(seed + i * 9.3) * Math.PI, 0);
        partObj.scale.set(1, 1, 1);
        partObj.updateMatrix();
        propParts.push(bakeMountainPropPart(f2Geo, 0x728c5a, partObj.matrix, true));
    }

    for (let i = 0; i < preset.rocks; i++) {
        const angle = hash(seed + i * 6.7) * Math.PI * 2;
        const t = 0.5 + 0.32 * hash(seed + i * 3.3);
        const rad = preset.radius * t * mountainLobe(angle, seed);
        const x = Math.cos(angle) * rad;
        const z = Math.sin(angle) * rad;
        const baseY = mountainProfile(t, preset.peak, angle, seed);
        const size = 0.3 + 0.28 * hash(seed + i * 8.1);

        const rockGeo = new THREE.DodecahedronGeometry(size, 0);
        partObj.position.set(x, baseY + size * 0.32, z);
        partObj.rotation.set(
            hash(seed + i * 1.5) * 0.8,
            hash(seed + i * 4.9) * Math.PI,
            hash(seed + i * 2.3) * 0.8,
        );
        partObj.scale.set(1.25, 0.75, 1.1);
        partObj.updateMatrix();
        propParts.push(bakeMountainPropPart(rockGeo, 0x7d8078, partObj.matrix, true));
    }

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