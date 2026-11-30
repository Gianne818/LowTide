import * as THREE from 'three';
import {
    getSteppingStoneFoamMask,
    isPointOnSteppingStone,
    type SteppingStoneSpec,
} from '../../assets/prefabs/SteppingStone';
import { createPierGeometryMath, type PierConfig } from '../../assets/prefabs/WoodenPier';
import { PAVILION_RADIUS } from '../../assets/prefabs/TeaPavilion';

export function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

export function distToSegment(
    px: number,
    pz: number,
    ax: number,
    az: number,
    bx: number,
    bz: number,
): number {
    const vx = bx - ax;
    const vz = bz - az;
    const wx = px - ax;
    const wz = pz - az;
    const lenSq = vx * vx + vz * vz;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
    const dx = px - (ax + t * vx);
    const dz = pz - (az + t * vz);
    return Math.sqrt(dx * dx + dz * dz);
}

export const WORLD_SIZE = 44;
export const PAVILION_POS = { x: -0.9, z: -4.5 } as const;
export const ISLET_POS = { x: -10.4, z: 8.9 } as const;

export const STEPPING_STONES: readonly SteppingStoneSpec[] = [
    {
        x: -4.75,
        z: 5.15,
        rx: 0.49,
        rz: 0.38,
        rot: 0.52,
        tiltX: 0.015,
        tiltZ: -0.02,
        topY: 0.24,
        type: 'broadSlab',
        color: 0xded8cc,
        seed: 1.4,
    },
    {
        x: -6.12,
        z: 6.02,
        rx: 0.44,
        rz: 0.35,
        rot: -0.28,
        tiltX: -0.02,
        tiltZ: 0.018,
        topY: 0.22,
        type: 'riverPebble',
        color: 0xd4cdbf,
        seed: 2.7,
    },
    {
        x: -7.48,
        z: 6.92,
        rx: 0.46,
        rz: 0.37,
        rot: 0.46,
        tiltX: 0.02,
        tiltZ: 0.015,
        topY: 0.23,
        type: 'weatheredLobe',
        color: 0xe0d9cb,
        seed: 4.2,
    },
    {
        x: -8.75,
        z: 7.82,
        rx: 0.45,
        rz: 0.36,
        rot: -0.45,
        tiltX: -0.015,
        tiltZ: -0.02,
        topY: 0.24,
        type: 'coastalFlag',
        color: 0xd8d1c4,
        seed: 5.8,
    },
];

export function getTerrainHeight(x: number, z: number): number {
    // 1. Main Island Base Mass
    const mx = (x - 0.15) / 8.2;
    const mz = (z + 0.55) / 7.2;
    const angM = Math.atan2(mz, mx);
    const lobeM = 1.0 + 0.1 * Math.sin(angM * 2.0 + 0.6) + 0.06 * Math.cos(angM * 3.0 - 0.4);
    const rMain = Math.sqrt(mx * mx + mz * mz) / lobeM;
    const hMain = 2.45 * Math.exp(-rMain * rMain * 1.42) - 0.85;

    // 2. Hilltop Pavilion Terrace Mound
    const px = (x - PAVILION_POS.x) / 3.85;
    const pz = (z - PAVILION_POS.z) / 3.65;
    const hPav = 1.15 * Math.exp(-(px * px + pz * pz) * 1.15);

    // 3. Southwest Sandy Cove Beach
    const swx = (x + 2.55) / 2.75;
    const swz = (z - 3.55) / 2.45;
    const hSW = 0.52 * Math.exp(-(swx * swx + swz * swz) * 1.35);

    // 4. Southeast Pier Beach Apron
    const sex = (x - 4.0) / 3.2;
    const sez = (z - 3.2) / 2.8;
    const hSE = 0.68 * Math.exp(-(sex * sex + sez * sez) * 1.25);

    // 5. Bottom-Left Satellite Mini Island (Willow Islet)
    const ix = (x - ISLET_POS.x) / 3.25;
    const iz = (z - ISLET_POS.z) / 2.9;
    const angI = Math.atan2(iz, ix);
    const lobeI = 1.0 + 0.08 * Math.sin(angI * 3.0 + 0.4);
    const rIso = Math.sqrt(ix * ix + iz * iz) / lobeI;
    const hIslet = 1.88 * Math.exp(-rIso * rIso * 1.65) - 0.72;

    // Modest sandy landing on the mini island facing the stepping stones
    const ibx = (x + 9.05) / 1.85;
    const ibz = (z - 8.05) / 1.65;
    const hIsletBeach = 0.24 * Math.exp(-(ibx * ibx + ibz * ibz) * 1.45);

    // Submerged tidal sandbar beneath the stepping stones
    const dChannel = distToSegment(x, z, -4.1, 4.8, -9.1, 8.1);
    const hShoal = -0.035 - 0.64 * smoothstep(1.15, 3.1, dChannel);

    const mainTotal = hMain + hPav + hSW + hSE;
    let h = Math.max(mainTotal, hIslet + hIsletBeach, hShoal);

    // Soft organic micro-undulation on land
    const ripple = 0.055 * Math.sin(x * 0.65 + 0.4) * Math.cos(z * 0.65 - 0.3);
    h += ripple * smoothstep(-0.3, 0.5, h);

    return Math.max(-1.05, h);
}

const PATH_SEGMENTS: readonly (readonly [number, number, number, number, number])[] = [
    [-0.5, -1.8, 0.9, -0.3, 1.35],
    [0.9, -0.3, 1.75, 1.45, 1.5],
    [1.75, 1.45, -0.4, 2.5, 1.55],
    [-0.4, 2.5, -2.35, 3.75, 1.6],
    [-2.35, 3.75, -3.85, 4.8, 1.45],
    [-8.35, 7.55, -9.3, 8.2, 1.15],
    [1.75, 1.45, 3.35, 2.65, 1.5],
    [3.35, 2.65, 4.55, 4.05, 1.55],
];

export function getSandPathFactor(x: number, z: number): number {
    let best = 0;
    for (let i = 0; i < PATH_SEGMENTS.length; i++) {
        const [ax, az, bx, bz, rad] = PATH_SEGMENTS[i]!;
        const d = distToSegment(x, z, ax, az, bx, bz);
        const f = 1.0 - smoothstep(rad * 0.38, rad, d);
        if (f > best) best = f;
    }
    return best;
}

export function getPavilionShadowMask(x: number, z: number): number {
    return 1.0 - smoothstep(1.8, 4.6, Math.hypot(x - PAVILION_POS.x, z - PAVILION_POS.z));
}

export function getSandbarMask(x: number, z: number, height: number): number {
    const dSandbar = distToSegment(x, z, -4.1, 4.8, -9.1, 8.1);
    return (1.0 - smoothstep(1.15, 3.1, dSandbar)) * smoothstep(-0.46, -0.01, height);
}

export const PIER_CONFIG: PierConfig = {
    startX: 4.55,
    startZ: 4.05,
    angle: 0.68,
    length: 6.1,
    halfWidth: 0.8,
    startY: Math.max(getTerrainHeight(4.55, 4.05) + 0.16, 0.48),
    endY: 0.5,
    archHeight: 0.34,
};

export const PIER_MATH = createPierGeometryMath(PIER_CONFIG);

export const PAVILION_BASE_Y = getTerrainHeight(PAVILION_POS.x, PAVILION_POS.z) + 0.24;

export function getSteppingStoneHeight(x: number, z: number): number | null {
    for (let i = 0; i < STEPPING_STONES.length; i++) {
        const st = STEPPING_STONES[i]!;
        if (isPointOnSteppingStone(st, x, z)) {
            return st.topY;
        }
    }
    return null;
}

export function isOnSteppingStoneCauseway(x: number, z: number): boolean {
    return distToSegment(x, z, -4.1, 4.8, -9.1, 8.1) < 1.55;
}

export function getPavilionFloorY(x: number, z: number): number | null {
    const d = Math.hypot(x - PAVILION_POS.x, z - PAVILION_POS.z);
    if (d < PAVILION_RADIUS) return PAVILION_BASE_Y;
    if (d < PAVILION_RADIUS + 0.45) {
        const t = smoothstep(PAVILION_RADIUS + 0.45, PAVILION_RADIUS, d);
        return THREE.MathUtils.lerp(getTerrainHeight(x, z), PAVILION_BASE_Y, t);
    }
    return null;
}

export function getSurfaceHeight(x: number, z: number, onPier: boolean): number {
    if (onPier) {
        const loc = PIER_MATH.getLocal(x, z);
        if (loc.u >= -0.45 && loc.u <= PIER_CONFIG.length + 0.15) {
            if (loc.u < 0) {
                const rampT = smoothstep(-0.45, 0.0, loc.u);
                return THREE.MathUtils.lerp(getTerrainHeight(x, z), PIER_MATH.getDeckY(0) + 0.05, rampT);
            }
            return PIER_MATH.getDeckY(loc.u) + 0.05;
        }
    }
    let h = getTerrainHeight(x, z);
    const stH = getSteppingStoneHeight(x, z);
    if (stH !== null) h = Math.max(h, stH);
    const pavH = getPavilionFloorY(x, z);
    if (pavH !== null) h = Math.max(h, pavH);
    return h;
}

export function getFoamMask(x: number, z: number): number {
    return getSteppingStoneFoamMask(STEPPING_STONES, x, z);
}