import * as THREE from 'three';

import type { TerrainTheme } from '../../zones/ZoneTypes';

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

export interface TerrainPaintOptions {
    readonly worldSize: number;
    readonly resolution?: number;
    readonly theme?: TerrainTheme;
    readonly getTerrainHeight: (x: number, z: number) => number;
    readonly getPathFactor: (x: number, z: number) => number;
    readonly getShadowMask?: (x: number, z: number) => number;
    readonly getSandbarMask?: (x: number, z: number, height: number) => number;
    readonly getSurfacePaint?: (x: number, z: number) => number;
    readonly getSaltPaint?: (x: number, z: number) => number;
}

function applySeabedDarken(
    r: number,
    g: number,
    b: number,
    isSaltPalette: boolean,
    sandbarMask: number,
    wetDarken: number,
): [number, number, number] {
    const wetBlend = wetDarken * (1.0 - sandbarMask * 0.88);
    return [
        THREE.MathUtils.lerp(r, isSaltPalette ? 120 : 126, wetBlend * 0.72),
        THREE.MathUtils.lerp(g, isSaltPalette ? 153 : 146, wetBlend * 0.66),
        THREE.MathUtils.lerp(b, isSaltPalette ? 176 : 134, wetBlend * 0.56),
    ];
}

export function buildTerrainTexture(options: TerrainPaintOptions): THREE.CanvasTexture {
    const size = options.resolution ?? 512;
    const {
        worldSize,
        theme,
        getTerrainHeight,
        getPathFactor,
        getShadowMask,
        getSandbarMask,
        getSurfacePaint,
        getSaltPaint,
    } = options;
    const isSaltFlats = theme === 'saltflats';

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
            const shadowMask = getShadowMask ? getShadowMask(wx, wz) : 0;
            const sandbarMask = getSandbarMask ? getSandbarMask(wx, wz, h) : 0;
            const shoreBlend = smoothstep(0.42, 0.06, h);
            const autoSand = Math.max(shoreBlend, sandbarMask * 0.96, pathF * smoothstep(-0.08, 0.38, h));
            const paint = getSurfacePaint ? getSurfacePaint(wx, wz) : 0;
            const wetDarken = smoothstep(-0.08, -0.48, h);

            // Warm sandy beach & winding desert sand (#ddd0ad)
            const warmSandR = 222 - grain * 9;
            const warmSandG = 207 - grain * 9;
            const warmSandB = 168 - grain * 9;

            // Pale crystalline salt-crust & mirror-pool salt sand
            const saltCrustR = 228 + patch * 12 + grain * 6 - shadowMask * 10;
            const saltCrustG = 236 + patch * 10 + grain * 5 - shadowMask * 8;
            const saltCrustB = 245 + patch * 7 + grain * 3 - shadowMask * 4;
            const saltSandR = 186 - grain * 7;
            const saltSandG = 214 - grain * 6;
            const saltSandB = 228 - grain * 5;

            let r: number;
            let g: number;
            let b: number;

            if (isSaltFlats) {
                const baseShore = paint < 0 ? autoSand * Math.max(0, 1 + paint) : autoSand;
                r = THREE.MathUtils.lerp(saltCrustR, saltSandR, baseShore);
                g = THREE.MathUtils.lerp(saltCrustG, saltSandG, baseShore);
                b = THREE.MathUtils.lerp(saltCrustB, saltSandB, baseShore);

                // Explicit Sand brush (paint > 0) paints real warm sand even on saltflats zones
                if (paint > 0) {
                    const warmAmt = Math.min(1, paint);
                    r = THREE.MathUtils.lerp(r, warmSandR, warmAmt);
                    g = THREE.MathUtils.lerp(g, warmSandG, warmAmt);
                    b = THREE.MathUtils.lerp(b, warmSandB, warmAmt);
                }

                [r, g, b] = applySeabedDarken(r, g, b, paint <= 0.25, sandbarMask, wetDarken);
            } else {
                const grassR = 132 + patch * 22 + grain * 10 - shadowMask * 16;
                const grassG = 165 + patch * 18 + grain * 10 - shadowMask * 12;
                const grassB = 98 + patch * 10 + grain * 6 - shadowMask * 6;

                const totalSand =
                    paint > 0
                        ? Math.max(autoSand, Math.min(1, paint))
                        : paint < 0
                          ? autoSand * Math.max(0, 1 + paint)
                          : autoSand;

                r = THREE.MathUtils.lerp(grassR, warmSandR, totalSand);
                g = THREE.MathUtils.lerp(grassG, warmSandG, totalSand);
                b = THREE.MathUtils.lerp(grassB, warmSandB, totalSand);
                [r, g, b] = applySeabedDarken(r, g, b, false, sandbarMask, wetDarken);
            }

            // Explicit Salt Flat (> 0) / Salt Sand (< 0) brush layer on any theme
            const sp = getSaltPaint ? Math.max(-1, Math.min(1, getSaltPaint(wx, wz))) : 0;
            if (sp > 0.002) {
                const [sr, sg, sb] = applySeabedDarken(
                    saltCrustR,
                    saltCrustG,
                    saltCrustB,
                    true,
                    sandbarMask,
                    wetDarken,
                );
                r = THREE.MathUtils.lerp(r, sr, sp);
                g = THREE.MathUtils.lerp(g, sg, sp);
                b = THREE.MathUtils.lerp(b, sb, sp);
            } else if (sp < -0.002) {
                const [ssr, ssg, ssb] = applySeabedDarken(
                    saltSandR,
                    saltSandG,
                    saltSandB,
                    true,
                    sandbarMask,
                    wetDarken,
                );
                const saltSandAmt = -sp;
                r = THREE.MathUtils.lerp(r, ssr, saltSandAmt);
                g = THREE.MathUtils.lerp(g, ssg, saltSandAmt);
                b = THREE.MathUtils.lerp(b, ssb, saltSandAmt);
            }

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
