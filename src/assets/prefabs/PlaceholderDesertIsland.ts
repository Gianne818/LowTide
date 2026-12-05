import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';

export type PlaceholderDesertIslandVariant = 'Small' | 'Medium' | 'Large';

export interface PlaceholderDesertIslandOptions {
    readonly variant?: PlaceholderDesertIslandVariant;
    readonly seed?: number;
}

export interface PlaceholderDesertIslandResult {
    readonly group: THREE.Group;
    dispose(): void;
}

interface DesertIslandPreset {
    readonly radius: number;
    readonly peak: number;
    readonly ridges: number;
}

const PRESETS: Record<PlaceholderDesertIslandVariant, DesertIslandPreset> = {
    Small: { radius: 5.4, peak: 2.8, ridges: 3 },
    Medium: { radius: 8.6, peak: 4.4, ridges: 4 },
    Large: { radius: 13.0, peak: 6.4, ridges: 5 },
};

const RINGS = 14;
const SEGMENTS = 32;
const BASE_DEPTH = 1.45;

// Matches terrainPainter.ts warm desert sand palette (#ddd0ad) and seabed blend
const COLOR_SAND_LIGHT = new THREE.Color(0xe3d6b7);
const COLOR_SAND_BASE = new THREE.Color(0xd7c8a5);
const COLOR_SAND_WET = new THREE.Color(0xbcae8a);
const COLOR_UNDERWATER = new THREE.Color(0x6e8278);

function hash(seed: number): number {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
}

interface PeakSpec {
    readonly cx: number;
    readonly cz: number;
    readonly rx: number;
    readonly rz: number;
    readonly h: number;
    readonly rot: number;
}

function buildPeakSpecs(preset: DesertIslandPreset, seed: number): PeakSpec[] {
    const peaks: PeakSpec[] = [];
    const span = preset.radius * 0.56;
    const baseAngle = seed * 0.7;
    const cosA = Math.cos(baseAngle);
    const sinA = Math.sin(baseAngle);

    // Curved chain of overlapping rolling sand peaks with saddles between them
    for (let i = 0; i < preset.ridges; i++) {
        const u = preset.ridges === 1 ? 0 : (i / (preset.ridges - 1)) * 2 - 1; // -1..1
        const along = u * span;
        const arcBow = (1 - u * u) * preset.radius * 0.16 + (hash(seed + i * 3.7) - 0.5) * preset.radius * 0.14;
        const cx = along * cosA - arcBow * sinA;
        const cz = along * sinA + arcBow * cosA;
        const centerWeight = 1.0 - 0.28 * Math.abs(u);
        const h = preset.peak * centerWeight * (0.82 + 0.34 * hash(seed + i * 5.3));
        const rx = preset.radius * (0.34 + 0.1 * hash(seed + i * 2.9));
        const rz = preset.radius * (0.28 + 0.1 * hash(seed + i * 7.1));
        peaks.push({
            cx,
            cz,
            rx,
            rz,
            h,
            rot: baseAngle + (hash(seed + i * 4.1) - 0.5) * 0.9,
        });
    }
    return peaks;
}

function islandLobe(angle: number, seed: number): number {
    return (
        1.0 +
        0.22 * Math.sin(angle * 2 + seed) +
        0.11 * Math.cos(angle * 3 - seed * 1.3) +
        0.05 * Math.sin(angle * 5 + seed * 0.8)
    );
}

function sampleSandMountainY(
    t: number,
    x: number,
    z: number,
    peaks: readonly PeakSpec[],
    preset: DesertIslandPreset,
    seed: number,
): number {
    let crestSum = 0;
    for (let i = 0; i < peaks.length; i++) {
        const pk = peaks[i]!;
        const dx = x - pk.cx;
        const dz = z - pk.cz;
        const c = Math.cos(pk.rot);
        const s = Math.sin(pk.rot);
        const lx = (dx * c + dz * s) / pk.rx;
        const lz = (-dx * s + dz * c) / pk.rz;
        const d2 = lx * lx + lz * lz;
        crestSum = Math.max(crestSum, pk.h * Math.exp(-d2 * 1.15)) + pk.h * 0.18 * Math.exp(-d2 * 0.85);
    }

    // Gentle low sandy apron tapering cleanly beneath the waterline at the outer edge
    const apron = preset.peak * 0.16 * (1 - t * t);
    const undulation = 0.08 * Math.sin(x * 0.65 + seed) * Math.cos(z * 0.62 - seed) * (1 - t);
    const fadeEdge = Math.max(0, 1 - Math.pow(t, 2.4));
    const underwaterDrop = BASE_DEPTH * Math.pow(t, 3.0);
    return (crestSum + apron + undulation) * fadeEdge - underwaterDrop;
}

function colorForSandMountain(y: number, peak: number, wx: number, wz: number): THREE.Color {
    const grain = Math.sin(wx * 3.4 + wz * 2.7) * Math.cos(wx * 1.9 - wz * 3.9) * 0.5 + 0.5;
    const jitter = (grain - 0.5) * 0.024;
    if (y > peak * 0.45) {
        return COLOR_SAND_LIGHT.clone().offsetHSL(0, 0, jitter);
    }
    if (y > 0.08) {
        const t = Math.max(0, Math.min(1, y / Math.max(0.05, peak * 0.45)));
        return COLOR_SAND_BASE.clone().lerp(COLOR_SAND_LIGHT, t * 0.65).offsetHSL(0, 0, jitter);
    }
    if (y > -0.18) {
        return COLOR_SAND_WET.clone().offsetHSL(0, 0, jitter);
    }
    const depthT = Math.max(0, Math.min(1, (y + BASE_DEPTH) / BASE_DEPTH));
    return COLOR_UNDERWATER.clone().lerp(COLOR_SAND_WET, depthT * 0.4);
}

function buildSandMountainGeometry(preset: DesertIslandPreset, seed: number): THREE.BufferGeometry {
    const peaks = buildPeakSpecs(preset, seed);
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const pushVertex = (x: number, y: number, z: number): number => {
        const idx = positions.length / 3;
        positions.push(x, y, z);
        const c = colorForSandMountain(y, preset.peak, x, z);
        colors.push(c.r, c.g, c.b);
        return idx;
    };

    const centerY = sampleSandMountainY(0, 0, 0, peaks, preset, seed);
    const center = pushVertex(0, centerY, 0);
    const ringStart: number[] = [center];

    for (let r = 1; r <= RINGS; r++) {
        const t = r / RINGS;
        ringStart.push(positions.length / 3);
        for (let s = 0; s < SEGMENTS; s++) {
            const angle = (s / SEGMENTS) * Math.PI * 2;
            const rad = preset.radius * t * islandLobe(angle, seed);
            const x = Math.cos(angle) * rad * 1.24;
            const z = Math.sin(angle) * rad * 0.88;
            const y = sampleSandMountainY(t, x, z, peaks, preset, seed);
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

export function createPlaceholderDesertIsland(
    options: PlaceholderDesertIslandOptions = {},
): PlaceholderDesertIslandResult {
    const preset = PRESETS[options.variant ?? 'Medium'] ?? PRESETS.Medium;
    const seed = options.seed ?? hash(7) * Math.PI * 2;

    const group = new THREE.Group();
    group.name = 'placeholderDesertIsland';

    const landGeo = buildSandMountainGeometry(preset, seed);
    const landMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
        flatShading: false,
    });
    applyFogLightClearing(landMat, 0.44);

    const land = new THREE.Mesh(landGeo, landMat);
    land.castShadow = true;
    land.receiveShadow = true;
    group.add(land);

    return {
        group,
        dispose(): void {
            landGeo.dispose();
            landMat.dispose();
        },
    };
}
