import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export type PlaceholderSaltFlatIslandVariant = 'Small' | 'Medium' | 'Large';

export interface PlaceholderSaltFlatIslandOptions {
    readonly variant?: PlaceholderSaltFlatIslandVariant;
    readonly seed?: number;
}

export interface PlaceholderSaltFlatIslandResult {
    readonly group: THREE.Group;
    dispose(): void;
}

interface SaltFlatIslandPreset {
    readonly radius: number;
    readonly aspect: number;
    readonly elevation: number;
    readonly spireClusters: number;
    readonly rockClusters: number;
    readonly seaGlassClusters: number;
}

const PRESETS: Record<PlaceholderSaltFlatIslandVariant, SaltFlatIslandPreset> = {
    Small: { radius: 5.2, aspect: 1.22, elevation: 0.34, spireClusters: 2, rockClusters: 3, seaGlassClusters: 3 },
    Medium: { radius: 8.2, aspect: 1.28, elevation: 0.52, spireClusters: 4, rockClusters: 5, seaGlassClusters: 5 },
    Large: { radius: 12.2, aspect: 1.32, elevation: 0.74, spireClusters: 6, rockClusters: 7, seaGlassClusters: 8 },
};

const RINGS = 9;
const SEGMENTS = 24;
const SHELF_DEPTH = 1.2;

const COLOR_SALT_CROWN = new THREE.Color(0xf2f7fc);
const COLOR_SALT_CRUST = new THREE.Color(0xe1edf7);
const COLOR_SALT_RIM = new THREE.Color(0xc8deed);
const COLOR_MIRROR_SHALLOW = new THREE.Color(0xb2d0e0);
const COLOR_WET_SALT = new THREE.Color(0x95b8cb);
const COLOR_SHELF = new THREE.Color(0x6b92a8);
const COLOR_DEEP = new THREE.Color(0x466b80);

function hash(seed: number): number {
    const s = Math.sin(seed * 143.3 + 277.9) * 43758.5453;
    return s - Math.floor(s);
}

function saltLobe(angle: number, seed: number): number {
    return (
        1.0 +
        0.18 * Math.sin(angle * 2 + seed) +
        0.11 * Math.cos(angle * 3 - seed * 1.3) +
        0.06 * Math.sin(angle * 5 + seed * 2.1)
    );
}

function saltPoint(
    t: number,
    angle: number,
    preset: SaltFlatIslandPreset,
    seed: number,
): { x: number; z: number } {
    const rad = preset.radius * t * saltLobe(angle, seed);
    return {
        x: Math.cos(angle) * rad * preset.aspect,
        z: Math.sin(angle) * rad,
    };
}

function saltProfile(t: number, elevation: number, angle: number, seed: number): number {
    const swell =
        1 +
        0.12 * Math.sin(angle + seed * 1.1) * (1 - t) +
        0.06 * Math.cos(angle * 2 - seed * 0.8) * t * (1 - t);

    // Broad low-relief crystalline salt terrace plateau sloping into submerged mirror flats
    if (t < 0.66) {
        const norm = t / 0.66;
        return elevation * (1 - 0.68 * Math.pow(norm, 2.2)) * swell;
    }
    const edgeT = (t - 0.66) / 0.34;
    const landLip = elevation * 0.32 * swell;
    return landLip * (1 - Math.pow(edgeT, 0.88)) - SHELF_DEPTH * Math.pow(edgeT, 2.0);
}

function colorForSaltHeight(y: number, elevation: number, seed: number): THREE.Color {
    const jitter = 0.02 * (hash(seed + y * 19.7) - 0.5);
    if (y > elevation * 0.7) {
        return COLOR_SALT_CROWN.clone().offsetHSL(0, 0, jitter);
    }
    if (y > elevation * 0.42) {
        return COLOR_SALT_CRUST.clone().offsetHSL(0, 0, jitter);
    }
    if (y > elevation * 0.16) {
        return COLOR_SALT_RIM.clone().offsetHSL(0, 0, jitter);
    }
    if (y > 0.02) {
        return COLOR_MIRROR_SHALLOW.clone().offsetHSL(0, 0, jitter);
    }
    if (y > -0.18) {
        return COLOR_WET_SALT.clone().offsetHSL(0, 0, jitter);
    }
    const depthT = Math.max(0, Math.min(1, (y + SHELF_DEPTH) / SHELF_DEPTH));
    return COLOR_DEEP.clone().lerp(COLOR_SHELF, depthT);
}

function buildSaltLandGeometry(preset: SaltFlatIslandPreset, seed: number): THREE.BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const pushVertex = (x: number, y: number, z: number): number => {
        const idx = positions.length / 3;
        positions.push(x, y, z);
        const c = colorForSaltHeight(y, preset.elevation, seed + x * 0.55 + z * 0.55);
        colors.push(c.r, c.g, c.b);
        return idx;
    };

    const centerY = saltProfile(0, preset.elevation, 0, seed);
    const center = pushVertex(0, centerY, 0);
    const ringStart: number[] = [center];

    for (let r = 1; r <= RINGS; r++) {
        const t = r / RINGS;
        ringStart.push(positions.length / 3);
        for (let s = 0; s < SEGMENTS; s++) {
            const angle = (s / SEGMENTS) * Math.PI * 2;
            const { x, z } = saltPoint(t, angle, preset, seed);
            const y = saltProfile(t, preset.elevation, angle, seed);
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

export function createPlaceholderSaltFlatIsland(
    options: PlaceholderSaltFlatIslandOptions = {},
): PlaceholderSaltFlatIslandResult {
    const preset = PRESETS[options.variant ?? 'Medium'] ?? PRESETS.Medium;
    const seed = options.seed ?? hash(11) * Math.PI * 2;

    const group = new THREE.Group();
    group.name = 'placeholderSaltFlatIsland';

    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const landGeo = buildSaltLandGeometry(preset, seed);
    const landMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.08,
        flatShading: true,
    });
    applyFogLightClearing(landMat, 0.45);
    const land = new THREE.Mesh(landGeo, landMat);
    land.castShadow = true;
    land.receiveShadow = true;
    group.add(land);
    geos.push(landGeo);
    mats.push(landMat);

    const crystalParts: MergePartSpec[] = [];
    const slabParts: MergePartSpec[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);

    // Hexagonal salt-crystal spires clustered across the higher salt crust
    for (let i = 0; i < preset.spireClusters; i++) {
        const angle = (i / Math.max(1, preset.spireClusters)) * Math.PI * 2 + seed * 0.7;
        const t = 0.14 + 0.34 * hash(seed + i * 3.1);
        const { x, z } = saltPoint(t, angle, preset, seed);
        const baseY = saltProfile(t, preset.elevation, angle, seed);

        const shardCount = 2 + (hash(seed + i * 4.3) > 0.4 ? 1 : 0);
        for (let k = 0; k < shardCount; k++) {
            const subA = k === 0 ? 0 : (k / shardCount) * Math.PI * 2 + hash(seed + i + k);
            const subD = k === 0 ? 0 : 0.24 + 0.18 * hash(seed + i * 2.1 + k);
            const h = (k === 0 ? 1.15 : 0.62) + 0.55 * hash(seed + i * 5.7 + k);
            const r = (k === 0 ? 0.22 : 0.14) + 0.08 * hash(seed + i * 6.9 + k);

            const shaftH = h * 0.76;
            const tipH = h * 0.24;
            const tiltX = (hash(seed + i * 7.1 + k) - 0.5) * 0.28;
            const tiltZ = (hash(seed + i * 8.3 + k) - 0.5) * 0.28;
            e.set(tiltX, hash(seed + i * 2.9 + k) * Math.PI, tiltZ);
            q.setFromEuler(e);
            p.set(x + Math.cos(subA) * subD, baseY - 0.06, z + Math.sin(subA) * subD);
            m.compose(p, q, s);

            const shaft = new THREE.CylinderGeometry(r * 0.74, r, shaftH, 6).toNonIndexed();
            shaft.translate(0, shaftH * 0.5, 0);
            crystalParts.push({ geo: shaft, matrix: m.clone() });

            // r169-safe non-zero tip radius
            const tip = new THREE.CylinderGeometry(0.03, r * 0.74, tipH, 6).toNonIndexed();
            tip.translate(0, shaftH + tipH * 0.5, 0);
            crystalParts.push({ geo: tip, matrix: m.clone() });
        }
    }

    // Sea-glass shards along the outer rim
    for (let i = 0; i < preset.seaGlassClusters; i++) {
        const angle = hash(seed + i * 9.1) * Math.PI * 2;
        const t = 0.36 + 0.24 * hash(seed + i * 4.5);
        const { x, z } = saltPoint(t, angle, preset, seed);
        const baseY = saltProfile(t, preset.elevation, angle, seed);

        const sz = 0.14 + 0.12 * hash(seed + i * 3.7);
        e.set(hash(seed + i) * 0.4, hash(seed + i * 2.3) * Math.PI, hash(seed + i * 6.1) * 0.4);
        q.setFromEuler(e);
        p.set(x, baseY + sz * 0.35, z);
        s.set(0.85, 1.45, 0.85);
        m.compose(p, q, s);

        const glass = new THREE.OctahedronGeometry(sz, 0).toNonIndexed();
        crystalParts.push({ geo: glass, matrix: m.clone() });
    }
    s.set(1, 1, 1);

    // Pale layered salt-limestone shelf rocks around shoreline
    for (let i = 0; i < preset.rockClusters; i++) {
        const angle = hash(seed + i * 6.3) * Math.PI * 2;
        const t = 0.54 + 0.24 * hash(seed + i * 2.7);
        const { x, z } = saltPoint(t, angle, preset, seed);
        const baseY = saltProfile(t, preset.elevation, angle, seed);

        const mainSize = 0.3 + 0.26 * hash(seed + i * 4.8);
        e.set(hash(seed + i * 1.3) * 0.2, hash(seed + i * 7.7) * Math.PI, hash(seed + i * 3.4) * 0.2);
        q.setFromEuler(e);
        p.set(x, baseY + mainSize * 0.12, z);
        s.set(mainSize * 1.5, mainSize * 0.38, mainSize * 1.3);
        m.compose(p, q, s);

        const slab = new THREE.DodecahedronGeometry(1, 0).toNonIndexed();
        slabParts.push({ geo: slab, matrix: m.clone() });
    }

    if (crystalParts.length > 0) {
        const crystalGeo = mergeGeometryParts(crystalParts);
        const crystalMat = new THREE.MeshStandardMaterial({
            color: 0xdaf2ff,
            emissive: 0x3b8ea8,
            emissiveIntensity: 0.22,
            roughness: 0.22,
            metalness: 0.16,
            flatShading: true,
        });
        applyFogLightClearing(crystalMat, 0.55);
        const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
        crystalMesh.castShadow = true;
        crystalMesh.receiveShadow = true;
        group.add(crystalMesh);
        geos.push(crystalGeo);
        mats.push(crystalMat);
    }

    if (slabParts.length > 0) {
        const slabGeo = mergeGeometryParts(slabParts);
        const slabMat = new THREE.MeshStandardMaterial({
            color: 0xb7c9d8,
            roughness: 0.88,
            metalness: 0.04,
            flatShading: true,
        });
        applyFogLightClearing(slabMat, 0.44);
        const slabMesh = new THREE.Mesh(slabGeo, slabMat);
        slabMesh.castShadow = true;
        slabMesh.receiveShadow = true;
        group.add(slabMesh);
        geos.push(slabGeo);
        mats.push(slabMat);
    }

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const mt of mats) mt.dispose();
        },
    };
}
