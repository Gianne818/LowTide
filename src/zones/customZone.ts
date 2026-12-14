import * as THREE from 'three';
import customZoneManifest, { type CustomZoneManifestEntry } from 'virtual:custom-zone-manifest';
import { applyFogClearingToObject } from '../assets/prefabs/MistField';
import { buildTerrainTexture } from '../assets/textures/terrainPainter';
import { createTerrainHooks, mountPlacedProps, type PlacedZoneFile } from './placedProps';
import type { TimePaletteOverride } from '../assets/palettes/timePalettes';
import type { TerrainTheme, ZoneBuildContext, ZoneDefinition, ZoneId, ZoneInstance } from './ZoneTypes';

export const CORAL_WOODS_ZONES: readonly ZoneId[] = [
    'coral_isle_woods',
    'coral_isle_inner_woods',
    'coral_isle_innermost_woods',
];

export const GLASS_FLATS_ZONES: readonly ZoneId[] = [
    'glass_flats_shoal',
    'glass_flats_basin',
    'glass_flats_west_wing',
    'glass_flats_east_wing',
    'glass_flats_zenith',
];

export const SUNKEN_VALLEY_ZONES: readonly ZoneId[] = [
    'valley_bell_islet',
    'sunken_paddies',
    'sunken_village_edge',
    'sunken_hamlet',
    'sunken_canal',
    'sunken_schoolyard',
    'sunken_cedar_ridge',
    'sunken_sluice',
    'sunken_valley_rim',
    'sunken_valley_heart',
];

const WOODS_ATMOSPHERE_OVERRIDES: Partial<Record<ZoneId, TimePaletteOverride>> = {
    coral_isle_inner_woods: { fireflies: 0, fogDensity: 0.011 },
    coral_isle_woods: { fireflies: 0, fogDensity: 0.014 },
    coral_isle_innermost_woods: { fireflies: 0, fogDensity: 0.0175 },
    glass_flats_shoal: { fireflies: 0, fogDensity: 0.008 },
    glass_flats_basin: { fireflies: 0, fogDensity: 0.009 },
    glass_flats_west_wing: { fireflies: 0, fogDensity: 0.0085 },
    glass_flats_east_wing: { fireflies: 0, fogDensity: 0.0085 },
    glass_flats_zenith: { fireflies: 0, fogDensity: 0.007 },
    valley_bell_islet: { fireflies: 0, fogDensity: 0.0085 },
    sunken_paddies: { fireflies: 0, fogDensity: 0.0095 },
    sunken_village_edge: { fireflies: 0, fogDensity: 0.0095 },
    sunken_hamlet: { fireflies: 0, fogDensity: 0.0105 },
    sunken_canal: { fireflies: 0, fogDensity: 0.0105 },
    sunken_schoolyard: { fireflies: 0, fogDensity: 0.009 },
    sunken_sluice: { fireflies: 0, fogDensity: 0.011 },
    sunken_cedar_ridge: { fireflies: 0, fogDensity: 0.011 },
    sunken_valley_rim: { fireflies: 0, fogDensity: 0.01 },
    sunken_valley_heart: { fireflies: 0, fogDensity: 0.0115 },
};

export interface CustomZoneData extends PlacedZoneFile {
    readonly id: string;
    readonly name: string;
    readonly theme: TerrainTheme;
    readonly worldSize?: number;
}

const DEFAULT_WORLD_SIZE = 44;

function makeBaseHeight(theme: TerrainTheme): (x: number, z: number) => number {
    if (theme === 'shallows') return () => -1.2;
    if (theme === 'saltflats') {
        return (x: number, z: number): number => {
            const r = Math.hypot(x / 9.5, z / 9.5);
            const undulation = 0.025 * Math.sin(x * 0.45) * Math.cos(z * 0.45);
            return Math.max(-1.05, 0.95 * Math.exp(-r * r * 1.45) - 0.48 + undulation);
        };
    }
    if (theme === 'valley') {
        return (x: number, z: number): number => {
            const r = Math.hypot(x / 10.5, z / 10.0);
            const undulation = 0.04 * Math.sin(x * 0.5) * Math.cos(z * 0.48);
            return Math.max(-3.4, 2.2 * Math.exp(-r * r * 1.15) - 2.6 + undulation);
        };
    }
    const peak = theme === 'sand' ? 1.15 : 1.45;
    const base = theme === 'sand' ? -0.58 : -0.68;
    return (x: number, z: number): number => {
        const r = Math.hypot(x / 8.5, z / 8.0);
        const undulation = 0.05 * Math.sin(x * 0.55) * Math.cos(z * 0.55);
        return Math.max(-1.1, peak * Math.exp(-r * r * 1.35) + base + undulation);
    };
}

export function buildCustomZoneDefinition(data: CustomZoneData): ZoneDefinition {
    const worldSize = data.worldSize ?? DEFAULT_WORLD_SIZE;
    const baseHeight = makeBaseHeight(data.theme);

    return {
        id: data.id,
        name: data.name,
        moments: [],

        build(ctx: ZoneBuildContext): ZoneInstance {
            const root = new THREE.Group();
            const segs = 64;
            const terrainGeo = new THREE.PlaneGeometry(worldSize, worldSize, segs, segs);
            terrainGeo.rotateX(-Math.PI / 2);

            const terrainMat = new THREE.MeshLambertMaterial({
                color: data.theme === 'shallows' ? 0x5c7570 : 0xffffff,
            });
            const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
            terrainMesh.receiveShadow = true;
            root.add(terrainMesh);

            let terrainTex: THREE.CanvasTexture | null = null;
            const paintTerrain = (): void => {
                if (
                    data.theme === 'shallows' &&
                    !terrain.exportSurfacePaint() &&
                    !terrain.exportSaltPaint() &&
                    !terrain.exportValleyPaint() &&
                    !terrain.exportPaddyPaint()
                ) {
                    terrainTex?.dispose();
                    terrainTex = null;
                    terrainMat.map = null;
                    terrainMat.color.setHex(0x5c7570);
                    terrainMat.needsUpdate = true;
                    return;
                }
                const nextTex = buildTerrainTexture({
                    worldSize,
                    theme: data.theme,
                    getTerrainHeight: terrain.getHeight,
                    getPathFactor: data.theme === 'sand' ? () => 1 : () => 0,
                    getSurfacePaint: terrain.sampleSurfacePaint,
                    getSaltPaint: terrain.sampleSaltPaint,
                    getValleyPaint: terrain.sampleValleyPaint,
                    getPaddyPaint: terrain.samplePaddyPaint,
                });
                terrainTex?.dispose();
                terrainTex = nextTex;
                terrainMat.map = nextTex;
                terrainMat.color.setHex(0xffffff);
                terrainMat.needsUpdate = true;
            };

            const terrain = createTerrainHooks(
                root,
                terrainMesh,
                worldSize,
                baseHeight,
                { x: 0, z: 2.0, facing: 0 },
                data,
                paintTerrain,
                {
                    lowQuality: Boolean(ctx.isLowQuality?.()),
                    effectsTier: ctx.getEffectsQuality?.() ?? (ctx.isLowQuality?.() ? 'low' : 'high'),
                    useSimpleMaterials: true,
                },
            );
            terrain.syncVertices();
            paintTerrain();

            const isCoralWoods = CORAL_WOODS_ZONES.includes(data.id);
            const isGlassFlats = GLASS_FLATS_ZONES.includes(data.id);
            const isSunkenValley = SUNKEN_VALLEY_ZONES.includes(data.id);
            const placedProps = mountPlacedProps(root, data, terrain.getHeight, ctx, {
                lanternZoneId: data.id,
                onLanternToggled: (lanternId, isNowLit) => {
                    ctx.onCoralLanternToggled?.(data.id, lanternId, isNowLit);
                    ctx.onGlassLanternToggled?.(data.id, lanternId, isNowLit);
                    ctx.onValleyLanternToggled?.(data.id, lanternId, isNowLit);
                },
            });
            applyFogClearingToObject(root, 0.42);

            return {
                id: data.id,
                theme: data.theme,
                root,
                worldSize,
                spawnPoint: terrain.spawnPoint,
                fixedCameraTarget: new THREE.Vector3(0, 0.45, 0),
                raycastTargets: [terrainMesh, ...placedProps.raycastTargets],
                interactables: [...placedProps.interactables],
                moments: [...terrain.moments],
                resourceSpots: placedProps.resourceSpots,
                wispSpots: placedProps.wispSpots,
                waterBoulders: placedProps.boulders,
                terrain,
                warmLights: placedProps.warmLights,
                lanternPoints: placedProps.lanternPoints,
                atmosphereOverride: WOODS_ATMOSPHERE_OVERRIDES[data.id],
                getLanternProgress: isGlassFlats
                    ? () => ctx.getGlassLanternProgress?.() ?? { lit: 0, total: 0 }
                    : isCoralWoods
                      ? () => ctx.getCoralLanternProgress?.() ?? { lit: 0, total: 0 }
                      : isSunkenValley
                        ? () => ctx.getValleyLanternProgress?.(data.id) ?? { lit: 0, total: 0 }
                        : undefined,
                getPavilionAnchor: placedProps.getPavilionAnchor,
                getNearestLitLantern: (px, pz) => placedProps.getNearestLitLantern(px, pz),
                navigation: {
                    worldSize,
                    getTerrainHeight: terrain.getHeight,
                    getSurfaceHeight: (x, z, onPier, currentY) => {
                        if (onPier) {
                            const pierY = placedProps.getPierSurfaceHeight(x, z);
                            if (pierY !== null) return pierY;
                        }
                        let h = terrain.getHeight(x, z);
                        const climbY = placedProps.getClimbSurfaceHeight(x, z, currentY);
                        if (climbY !== null) h = Math.max(h, climbY);
                        const stoneY = placedProps.getSteppingStoneHeight(x, z);
                        if (stoneY !== null) h = Math.max(h, stoneY);
                        return h;
                    },
                    getSteppingStoneHeight: (x, z) => placedProps.getSteppingStoneHeight(x, z),
                    isOnSteppingStoneCauseway: (x, z) => placedProps.isOnSteppingStoneCauseway(x, z),
                    extraPiers: placedProps.piers,
                    colliders: placedProps.colliders,
                    isBlocked: terrain.isBlocked,
                    sampleCurrent: (x, z) =>
                        terrain.sampleMinnowStreams(x, z) ?? placedProps.sampleCurrent(x, z),
                    checkJumpPad: (x, y, z, facing, tideY) =>
                        placedProps.checkJumpPad(x, y, z, facing, tideY),
                },
                getFoamMask: () => 0,

                update(dt, elapsedTime, tideY, timeCfg, playerPos) {
                    placedProps.update(dt, elapsedTime, tideY, timeCfg, playerPos);
                    terrain.update(elapsedTime, playerPos, ctx, dt, tideY);
                },

                dispose() {
                    terrainGeo.dispose();
                    terrainMat.dispose();
                    terrainTex?.dispose();
                    placedProps.dispose();
                    terrain.dispose();
                },
            };
        },
    };
}

export type { CustomZoneManifestEntry };

const customZoneModules = import.meta.glob<CustomZoneData>('./custom/*.json', {
    import: 'default',
});

export function getCustomZoneManifest(): readonly CustomZoneManifestEntry[] {
    return customZoneManifest;
}

export function getCustomZoneLoaders(): Array<{
    id: ZoneId;
    name: string;
    load: () => Promise<ZoneDefinition>;
}> {
    const loaders: Array<{ id: ZoneId; name: string; load: () => Promise<ZoneDefinition> }> = [];
    for (const entry of customZoneManifest) {
        const loader = customZoneModules[`./custom/${entry.id}.json`];
        if (!loader) continue;
        loaders.push({
            id: entry.id,
            name: entry.name,
            load: async () => buildCustomZoneDefinition(await loader()),
        });
    }
    return loaders;
}
