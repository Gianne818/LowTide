import * as THREE from 'three';

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

export interface TerrainPaintOptions {
    readonly worldSize: number;
    readonly resolution?: number;
    readonly getTerrainHeight: (x: number, z: number) => number;
    readonly getPathFactor: (x: number, z: number) => number;
    readonly getShadowMask?: (x: number, z: number) => number;
    readonly getSandbarMask?: (x: number, z: number, height: number) => number;
    readonly getSurfacePaint?: (x: number, z: number) => number;
}

export function buildTerrainTexture(options: TerrainPaintOptions): THREE.CanvasTexture {
    const size = options.resolution ?? 512;
    const { worldSize, getTerrainHeight, getPathFactor, getShadowMask, getSandbarMask, getSurfacePaint } = options;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let py = 0; py < size; py++) {
        const wz = (py / (size - 1) - 0.5) * worldSize;
        for (let px = 0; px < size; px++) {
            const wx = (px / (size - 1) - 0.5) * worldSize;
            const h = getTerrainHeight(wx, wz);
            const pathF = getPathFactor(wx, wz);

            const grain = Math.sin(wx * 3.7 + wz * 2.9) * Math.cos(wx * 2.1 - wz * 4.3) * 0.5 + 0.5;
            const patch = Math.sin(wx * 0.45) * Math.cos(wz * 0.42) * 0.5 + 0.5;

            // Sunlit painterly sage-olive meadow grass
            let r = 132 + patch * 22 + grain * 10;
            let g = 165 + patch * 18 + grain * 10;
            let b = 98 + patch * 10 + grain * 6;

            // Deeper mossy tone under canopy / landmark zones
            const shadowMask = getShadowMask ? getShadowMask(wx, wz) : 0;
            r -= shadowMask * 16;
            g -= shadowMask * 12;
            b -= shadowMask * 6;

            // Warm sandy beach & winding sandy path color (#ddd0ad)
            const sandR = 222 - grain * 9;
            const sandG = 207 - grain * 9;
            const sandB = 168 - grain * 9;

            const sandbarMask = getSandbarMask ? getSandbarMask(wx, wz, h) : 0;
            const shoreBlend = smoothstep(0.42, 0.06, h);
            const autoSand = Math.max(shoreBlend, sandbarMask * 0.96, pathF * smoothstep(-0.08, 0.38, h));
            const paint = getSurfacePaint ? getSurfacePaint(wx, wz) : 0;
            const totalSand =
                paint > 0
                    ? Math.max(autoSand, Math.min(1, paint))
                    : paint < 0
                      ? autoSand * Math.max(0, 1 + paint)
                      : autoSand;

            r = THREE.MathUtils.lerp(r, sandR, totalSand);
            g = THREE.MathUtils.lerp(g, sandG, totalSand);
            b = THREE.MathUtils.lerp(b, sandB, totalSand);

            // Underwater seabed darkening (protects warm shallow sandbars)
            const wetSand = smoothstep(-0.08, -0.48, h);
            const wetDarken = wetSand * (1.0 - sandbarMask * 0.88);

            r = THREE.MathUtils.lerp(r, 126, wetDarken * 0.72);
            g = THREE.MathUtils.lerp(g, 146, wetDarken * 0.66);
            b = THREE.MathUtils.lerp(b, 134, wetDarken * 0.56);

            const idx = (py * size + px) * 4;
            data[idx] = Math.max(0, Math.min(255, Math.round(r)));
            data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
            data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
            data[idx + 3] = 255;
        }
    }

    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}