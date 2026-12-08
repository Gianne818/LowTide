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
    readonly getValleyPaint?: (x: number, z: number) => number;
    readonly getPaddyPaint?: (x: number, z: number) => number;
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
        getValleyPaint,
        getPaddyPaint,
    } = options;
    const isSaltFlats = theme === 'saltflats';
    const isValley = theme === 'valley';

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
            } else if (isValley) {
                // Sun-washed countryside moss-grass, warm clay footpaths, and bright river-stone sunken terraces
                const mossR = 136 + patch * 20 + grain * 9 - shadowMask * 14;
                const mossG = 166 + patch * 18 + grain * 9 - shadowMask * 10;
                const mossB = 104 + patch * 12 + grain * 6 - shadowMask * 6;

                const dikeEarthR = 208 - grain * 10;
                const dikeEarthG = 192 - grain * 9;
                const dikeEarthB = 156 - grain * 8;

                const paddyFloorR = 166 + grain * 8 - shadowMask * 7;
                const paddyFloorG = 172 + grain * 8 - shadowMask * 6;
                const paddyFloorB = 150 + grain * 6 - shadowMask * 5;

                const valleyShore = smoothstep(0.55, -0.15, h);
                const deepFloor = smoothstep(-0.35, -1.65, h);
                const trailAmt =
                    paint > 0
                        ? Math.max(valleyShore * 0.52, Math.min(1, paint))
                        : paint < 0
                          ? valleyShore * 0.52 * Math.max(0, 1 + paint)
                          : valleyShore * 0.52;

                r = THREE.MathUtils.lerp(mossR, dikeEarthR, trailAmt);
                g = THREE.MathUtils.lerp(mossG, dikeEarthG, trailAmt);
                b = THREE.MathUtils.lerp(mossB, dikeEarthB, trailAmt);

                // Revealed sunken valley floors stay bright, readable weathered river-stone & pale sunlit silt
                r = THREE.MathUtils.lerp(r, paddyFloorR, deepFloor * 0.72);
                g = THREE.MathUtils.lerp(g, paddyFloorG, deepFloor * 0.72);
                b = THREE.MathUtils.lerp(b, paddyFloorB, deepFloor * 0.72);

                // Deep outer lakebed (< -2.65 m, always underwater even at Deep Tide) tints soft coastal teal
                const lakebedTint = smoothstep(-2.65, -3.35, h);
                r = THREE.MathUtils.lerp(r, 112, lakebedTint * 0.68);
                g = THREE.MathUtils.lerp(g, 150, lakebedTint * 0.62);
                b = THREE.MathUtils.lerp(b, 144, lakebedTint * 0.58);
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

            // Explicit Sunken Valley Moss (< 0) / Warm Clay (> 0) brush layer on any theme
            const vp = getValleyPaint ? Math.max(-1, Math.min(1, getValleyPaint(wx, wz))) : 0;
            if (vp < -0.002) {
                const mossR = 136 + patch * 20 + grain * 9 - shadowMask * 14;
                const mossG = 166 + patch * 18 + grain * 9 - shadowMask * 10;
                const mossB = 104 + patch * 12 + grain * 6 - shadowMask * 6;
                const amt = -vp;
                r = THREE.MathUtils.lerp(r, mossR, amt);
                g = THREE.MathUtils.lerp(g, mossG, amt);
                b = THREE.MathUtils.lerp(b, mossB, amt);
            } else if (vp > 0.002) {
                const dikeEarthR = 208 - grain * 10;
                const dikeEarthG = 192 - grain * 9;
                const dikeEarthB = 156 - grain * 8;
                r = THREE.MathUtils.lerp(r, dikeEarthR, vp);
                g = THREE.MathUtils.lerp(g, dikeEarthG, vp);
                b = THREE.MathUtils.lerp(b, dikeEarthB, vp);
            }

            // Explicit Sunken Valley River-Stone (> 0) / Lakebed Teal (< 0) brush layer on any theme
            const pp = getPaddyPaint ? Math.max(-1, Math.min(1, getPaddyPaint(wx, wz))) : 0;
            if (pp > 0.002) {
                const paddyFloorR = 166 + grain * 8 - shadowMask * 7;
                const paddyFloorG = 172 + grain * 8 - shadowMask * 6;
                const paddyFloorB = 150 + grain * 6 - shadowMask * 5;
                r = THREE.MathUtils.lerp(r, paddyFloorR, pp);
                g = THREE.MathUtils.lerp(g, paddyFloorG, pp);
                b = THREE.MathUtils.lerp(b, paddyFloorB, pp);
            } else if (pp < -0.002) {
                const tealR = 112 + grain * 6 - shadowMask * 6;
                const tealG = 150 + grain * 6 - shadowMask * 5;
                const tealB = 144 + grain * 5 - shadowMask * 4;
                const amt = -pp;
                r = THREE.MathUtils.lerp(r, tealR, amt);
                g = THREE.MathUtils.lerp(g, tealG, amt);
                b = THREE.MathUtils.lerp(b, tealB, amt);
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
