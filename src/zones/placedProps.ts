import * as THREE from 'three';
import type { TimeConfig } from '../assets/palettes/timePalettes';
import { createMossyBoulders, createSkipPebbleCluster } from '../assets/prefabs/Boulders';
import { CoastalPine, type CoastalPineVariant } from '../assets/prefabs/CoastalPine';
import { CoconutTree, type CoconutTreeVariant } from '../assets/prefabs/CoconutTree';
import { buildCrystalSpire, type CrystalSpireVariant } from '../assets/prefabs/CrystalSpire';
import { buildDesertDecor, type DesertDecorVariant } from '../assets/prefabs/DesertDecor';
import { buildDesertFlora, type DesertFloraVariant } from '../assets/prefabs/DesertFlora';
import { buildDesertPlatform, type DesertPlatformBuild, type DesertPlatformVariant } from '../assets/prefabs/DesertPlatform';
import { ForestShrine, type ForestShrineVariant } from '../assets/prefabs/ForestShrine';
import { GlassKalimba } from '../assets/prefabs/GlassKalimba';
import { GrassField, type FlowerSample, type GrassSample } from '../assets/prefabs/GrassField';
import { MirageBridge } from '../assets/prefabs/MirageBridge';
import { MirrorGate } from '../assets/prefabs/MirrorGate';
import { MirrorLantern } from '../assets/prefabs/MirrorLantern';
import { MistField, type MistSample } from '../assets/prefabs/MistField';
import { PaperBoat, type PaperBoatVariant } from '../assets/prefabs/PaperBoat';
import { PrismPad } from '../assets/prefabs/PrismPad';
import { buildSaltFlora, type SaltFloraVariant } from '../assets/prefabs/SaltFlora';
import { SaltShrine, type SaltShrineVariant } from '../assets/prefabs/SaltShrine';
import { ScryingCrystal } from '../assets/prefabs/ScryingCrystal';
import { TidepoolMirror } from '../assets/prefabs/TidepoolMirror';
import { ZenithAltar } from '../assets/prefabs/ZenithAltar';
import { INSTRUMENTS, type InstrumentId } from '../assets/palettes/cosmetics';
import {
    getSharedMapleMats,
    JapaneseMaple,
    updateMapleWind,
    type JapaneseMapleVariant,
} from '../assets/prefabs/JapaneseMaple';
import {
    getSharedCedarMats,
    LayeredCedar,
    updateCedarWind,
    type LayeredCedarVariant,
} from '../assets/prefabs/LayeredCedar';
import { mergeGeometryParts, type MergePartSpec } from '../assets/prefabs/mergeParts';
import {
    getSharedOakAssets,
    StorybookOak,
    updateOakWind,
    type StorybookOakVariant,
} from '../assets/prefabs/StorybookOak';
import { createSteppingStoneCluster, isPointOnSteppingStone, type SteppingStoneSpec, type SteppingStoneType } from '../assets/prefabs/SteppingStone';
import { StoneLantern } from '../assets/prefabs/StoneLantern';
import { buildSunStarUkulele } from '../assets/prefabs/SunStarUkulele';
import { PAVILION_RADIUS, TeaPavilion } from '../assets/prefabs/TeaPavilion';
import {
    createPlaceholderFlatIsland,
    type PlaceholderFlatIslandVariant,
} from '../assets/prefabs/PlaceholderFlatIsland';
import {
    createPlaceholderIsland,
    type PlaceholderIslandVariant,
} from '../assets/prefabs/PlaceholderMountainIsland';
import {
    createPlaceholderSaltFlatIsland,
    type PlaceholderSaltFlatIslandVariant,
} from '../assets/prefabs/PlaceholderSaltFlatIsland';
import {
    createPlaceholderDesertIsland,
    type PlaceholderDesertIslandVariant,
} from '../assets/prefabs/PlaceholderDesertIsland';
import {
    PlaceholderValleyIsland,
    type ValleyIslandVariant,
} from '../assets/prefabs/PlaceholderValleyIsland';
import { BambooSpringArch } from '../assets/prefabs/BambooSpringArch';
import { SunkenFarmhouse, type SunkenFarmhouseVariant } from '../assets/prefabs/SunkenFarmhouse';
import {
    DriftingSatchel,
    RuralBusStop,
    StoneCulvert,
    TimberSluice,
    UtilityPole,
    ValleyArtifact,
    type ValleyArtifactVariant,
} from '../assets/prefabs/ValleyDecor';
import { ValleyFlora, type ValleyFloraVariant } from '../assets/prefabs/ValleyFlora';
import { ValleyLantern } from '../assets/prefabs/ValleyLantern';
import { ValleyBasin } from '../assets/prefabs/ValleyBasin';
import { ValleyShrine } from '../assets/prefabs/ValleyShrine';
import { WatchtowerBell } from '../assets/prefabs/WatchtowerBell';
import { WeepingWillowGrove } from '../assets/prefabs/WeepingWillow';
import { createPierGeometryMath, WoodenPier, type PierMath } from '../assets/prefabs/WoodenPier';
import { BellJellyfish, type JumpPadTrigger } from '../entities/wildlife/BellJellyfish';
import { Crane } from '../entities/wildlife/Crane';
import { CurrentMinnows, type CurrentSample } from '../entities/wildlife/CurrentMinnows';
import { KoiSchool } from '../entities/wildlife/KoiSchool';
import { HIGH_TIDE_Y } from '../environment/TideSystem';
import type { Interactable } from '../entities/InteractableManager';
import type { WalkableCollider } from '../entities/Wanderer';
import type {
    PlacedMomentSpec,
    PlacedMinnowStreamSpec,
    PlacedResourceSpot,
    PlacedWispSpot,
    SpawnPoint,
    TransitionGridData,
    WarmLightSource,
    WaterBoulder,
    ZoneBuildContext,
    ZoneId,
    ZoneLanternPoint,
    ZoneTerrainHooks,
} from './ZoneTypes';

export type PrefabKind =
    | 'bench'
    | 'lantern'
    | 'boulder'
    | 'pebbles'
    | 'starfish'
    | 'clamshell'
    | 'seashell'
    | 'steppingStone'
    | 'willow'
    | 'coastalPine'
    | 'coconutTree'
    | 'storybookOak'
    | 'layeredCedar'
    | 'japaneseMaple'
    | 'grass'
    | 'flowerPatch'
    | 'reeds'
    | 'lilyPad'
    | 'mooringPost'
    | 'placeholderIsland'
    | 'placeholderFlatIsland'
    | 'placeholderSaltFlatIsland'
    | 'placeholderDesertIsland'
    | 'torii'
    | 'shrine'
    | 'saltShrine'
    | 'pavilion'
    | 'pier'
    | 'crane'
    | 'koi'
    | 'jellyfish'
    | 'minnows'
    | 'resourceSpot'
    | 'ukulele'
    | 'wispSpot'
    | 'mirrorLantern'
    | 'tidepoolMirror'
    | 'mirageBridge'
    | 'crystalSpire'
    | 'zenithAltar'
    | 'glassKalimba'
    | 'scryingCrystal'
    | 'mirrorGate'
    | 'saltFlora'
    | 'prismPad'
    | 'desertPlatform'
    | 'desertDecor'
    | 'desertFlora'
    | 'paperBoat'
    | 'watchtowerBell'
    | 'bambooSpringArch'
    | 'sunkenFarmhouse'
    | 'valleyLantern'
    | 'valleyBasin'
    | 'valleyShrine'
    | 'valleyDecor'
    | 'valleyArtifact'
    | 'valleyFlora'
    | 'placeholderValleyIsland';

export type PrefabGroup =
    | 'General & Shared'
    | 'Terrace Meadow & Shallows'
    | 'Coral Isle'
    | 'Glass Flats & Desert'
    | 'Sunken Valley';

export const PREFAB_GROUP_ORDER: readonly PrefabGroup[] = [
    'General & Shared',
    'Terrace Meadow & Shallows',
    'Coral Isle',
    'Glass Flats & Desert',
    'Sunken Valley',
];

export interface PrefabDef {
    readonly label: string;
    readonly group: PrefabGroup;
    readonly variants?: readonly string[];
    readonly hidden?: boolean;
}

export const PREFAB_CATALOG: Record<PrefabKind, PrefabDef> = {
    // General & Shared
    bench: { label: 'Bench', group: 'General & Shared', variants: ['Wood', 'Stone'] },
    boulder: { label: 'Boulder', group: 'General & Shared', variants: ['Medium', 'Small', 'Large Sea', 'Tall Perch'] },
    clamshell: { label: 'Clam Shell', group: 'General & Shared', variants: ['Ivory', 'Sand', 'Lavender'] },
    flowerPatch: { label: 'Flowers', group: 'General & Shared', variants: ['Meadow', 'Warm', 'Cool'] },
    grass: { label: 'Grass', group: 'General & Shared' },
    lantern: { label: 'Lantern', group: 'General & Shared', variants: ['Lit', 'Unlit'] },
    lilyPad: { label: 'Lily Pad', group: 'General & Shared', variants: ['Blossom', 'Plain'] },
    mooringPost: { label: 'Mooring Post', group: 'General & Shared', variants: ['Single', 'Pair'] },
    paperBoat: { label: 'Paper Boat', group: 'General & Shared', variants: ['Parchment', 'Starlight', 'Blush'] },
    pavilion: { label: 'Pavilion', group: 'General & Shared' },
    pebbles: { label: 'Pebbles', group: 'General & Shared' },
    pier: { label: 'Pier', group: 'General & Shared' },
    reeds: { label: 'Reeds', group: 'General & Shared', variants: ['Cluster', 'Tall'] },
    resourceSpot: { label: 'Resource Spot', group: 'General & Shared', variants: ['Sunmote', 'Starlight'] },
    seashell: { label: 'Seashell', group: 'General & Shared', variants: ['Spiral', 'Scallop', 'Cluster'] },
    starfish: { label: 'Starfish', group: 'General & Shared', variants: ['Coral', 'Ochre', 'Blush'] },
    steppingStone: {
        label: 'Step Stone',
        group: 'General & Shared',
        variants: ['broadSlab', 'riverPebble', 'weatheredLobe', 'coastalFlag'],
    },
    torii: { label: 'Torii Gate', group: 'General & Shared', variants: ['Vermilion', 'Weathered'] },
    wispSpot: { label: 'Wisp Spawner', group: 'General & Shared', variants: ['Soul', 'Ember'] },

    // Terrace Meadow & Shallows
    crane: { label: 'Crane', group: 'Terrace Meadow & Shallows' },
    placeholderFlatIsland: { label: 'Flat Island', group: 'Terrace Meadow & Shallows', variants: ['Small', 'Medium', 'Large'] },
    jellyfish: { label: 'Jellyfish', group: 'Terrace Meadow & Shallows', variants: ['Teal', 'Lavender', 'Coral'] },
    koi: { label: 'Koi', group: 'Terrace Meadow & Shallows', variants: ['Mixed (4)', 'Orange (1)', 'White (1)', 'Gold (1)', 'Red (1)'] },
    minnows: { label: 'Minnows', group: 'Terrace Meadow & Shallows', hidden: true },
    placeholderIsland: { label: 'Mountain Island', group: 'Terrace Meadow & Shallows', variants: ['Small', 'Medium', 'Large'] },
    ukulele: { label: 'Ukulele', group: 'Terrace Meadow & Shallows', variants: ['Sun-Star'] },
    willow: { label: 'Willow', group: 'Terrace Meadow & Shallows', variants: ['Medium', 'Full', 'Sapling'] },

    // Coral Isle
    coastalPine: { label: 'Coastal Pine', group: 'Coral Isle', variants: ['Windswept', 'Tall', 'Bonsai'] },
    coconutTree: { label: 'Coconut Tree', group: 'Coral Isle', variants: ['Leaning', 'Tall', 'Young'] },
    shrine: { label: 'Forest Shrine', group: 'Coral Isle', variants: ['Timber', 'Mossy Stone', 'Vermilion'] },
    japaneseMaple: { label: 'Japanese Maple', group: 'Coral Isle', variants: ['Autumn', 'Coral', 'Golden'] },
    layeredCedar: { label: 'Layered Cedar', group: 'Coral Isle', variants: ['Tall', 'Medium', 'Young'] },
    storybookOak: { label: 'Storybook Oak', group: 'Coral Isle', variants: ['Grand', 'Medium', 'Sapling'] },

    // Glass Flats & Desert
    crystalSpire: { label: 'Crystal Spire', group: 'Glass Flats & Desert', variants: ['Cluster', 'Arch'] },
    desertDecor: {
        label: 'Desert Decor',
        group: 'Glass Flats & Desert',
        variants: ['StoneCairn', 'SandstoneArch', 'SunDialPillar', 'ClayVessels'],
    },
    desertFlora: {
        label: 'Desert Flora',
        group: 'Glass Flats & Desert',
        variants: ['Saguaro', 'PricklyPear', 'Agave', 'DryScrub'],
    },
    placeholderDesertIsland: { label: 'Desert Mountain Island', group: 'Glass Flats & Desert', variants: ['Small', 'Medium', 'Large'] },
    desertPlatform: {
        label: 'Desert Platform',
        group: 'Glass Flats & Desert',
        variants: ['CliffLedge', 'StepTerrace', 'TimberDeck', 'CornerBalcony', 'CantileverSpan'],
    },
    glassKalimba: { label: 'Glass Kalimba', group: 'Glass Flats & Desert' },
    mirageBridge: {
        label: 'Mirage Bridge',
        group: 'Glass Flats & Desert',
        variants: ['High Tide', 'Low Tide', 'High Tide (12m)', 'Low Tide (12m)'],
    },
    mirrorGate: { label: 'Mirror Gate', group: 'Glass Flats & Desert' },
    mirrorLantern: { label: 'Mirror Lantern', group: 'Glass Flats & Desert', variants: ['Unlit', 'Lit'] },
    prismPad: { label: 'Prism Pad', group: 'Glass Flats & Desert' },
    saltFlora: { label: 'Salt Flora', group: 'Glass Flats & Desert', variants: ['CrystalReeds', 'SaltTuft', 'SeaGlass'] },
    saltShrine: { label: 'Salt Shrine', group: 'Glass Flats & Desert', variants: ['Alabaster', 'Starlight'] },
    placeholderSaltFlatIsland: { label: 'Salt-Flat Island', group: 'Glass Flats & Desert', variants: ['Small', 'Medium', 'Large'] },
    scryingCrystal: { label: 'Scrying Crystal', group: 'Glass Flats & Desert' },
    tidepoolMirror: { label: 'Tidepool Mirror', group: 'Glass Flats & Desert' },
    zenithAltar: { label: 'Zenith Altar', group: 'Glass Flats & Desert' },

    // Sunken Valley
    bambooSpringArch: { label: 'Bamboo Spring Arch', group: 'Sunken Valley' },
    valleyBasin: { label: 'Spring Basin', group: 'Sunken Valley' },
    sunkenFarmhouse: { label: 'Sunken Farmhouse', group: 'Sunken Valley', variants: ['cottage', 'longhouse'] },
    valleyArtifact: {
        label: 'Valley Artifact',
        group: 'Sunken Valley',
        variants: ['riceBowl', 'rainCharm', 'chalkSlate', 'pocketWatch', 'pocketConsole'],
    },
    valleyDecor: {
        label: 'Valley Decor',
        group: 'Sunken Valley',
        variants: ['DriftingSatchel', 'RuralBusStop', 'UtilityPole', 'StoneCulvert', 'TimberSluice'],
    },
    valleyFlora: {
        label: 'Valley Flora',
        group: 'Sunken Valley',
        variants: ['PaddyReeds', 'CedarTree', 'BambooCluster', 'OrchardBlossom'],
    },
    placeholderValleyIsland: {
        label: 'Valley Island',
        group: 'Sunken Valley',
        variants: ['ridge', 'terraced', 'watchtowerRidge'],
    },
    valleyLantern: { label: 'Valley Lantern', group: 'Sunken Valley', variants: ['Unlit', 'Lit'] },
    valleyShrine: { label: 'Valley Shrine', group: 'Sunken Valley' },
    watchtowerBell: { label: 'Watchtower Bell', group: 'Sunken Valley' },
};

export interface PlacedPropSpec {
    readonly type: PrefabKind;
    readonly variant?: string;
    readonly x: number;
    readonly y?: number;
    readonly z: number;
    readonly rotation?: readonly number[];
    readonly rotationY?: number;
    readonly scale?: number;
    readonly message?: string;
    readonly specialOnly?: boolean;
    readonly visibleMinMoon?: number;
    readonly visibleMaxMoon?: number;
    readonly visibleAfterQuest?: string;
}

function isVisibilityConditionMet(
    cond: {
        readonly visibleMinMoon?: number;
        readonly visibleMaxMoon?: number;
        readonly visibleAfterQuest?: string;
    },
    ctx?: ZoneBuildContext,
): boolean {
    if (ctx?.isEditorActive?.()) return true;
    const { visibleMinMoon, visibleMaxMoon, visibleAfterQuest } = cond;
    if (visibleMinMoon === undefined && visibleMaxMoon === undefined && !visibleAfterQuest) {
        return true;
    }
    const lv = ctx?.getMoonLevel?.() ?? 1;
    if (visibleMinMoon !== undefined && lv < visibleMinMoon) return false;
    if (visibleMaxMoon !== undefined && lv > visibleMaxMoon) return false;
    if (visibleAfterQuest && !ctx?.isQuestCompleted?.(visibleAfterQuest)) return false;
    return true;
}

export interface PropTransformOverride {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly rotation?: readonly number[];
    readonly rotationY?: number;
    readonly scale?: number;
    readonly message?: string;
    readonly specialOnly?: boolean;
}

export const TERRAIN_GRID_N = 65;

export interface PlacedZoneFile {
    readonly props: readonly PlacedPropSpec[];
    readonly overrides?: Readonly<Record<string, PropTransformOverride>>;
    readonly terrainDelta?: readonly number[];
    readonly surfacePaint?: readonly number[];
    readonly saltPaint?: readonly number[];
    readonly valleyPaint?: readonly number[];
    readonly paddyPaint?: readonly number[];
    readonly grassMask?: readonly number[];
    readonly fogMask?: readonly number[];
    readonly fogThickness?: number;
    readonly transitions?: TransitionGridData;
    readonly blockedCells?: readonly number[];
    readonly resourceCells?: readonly number[];
    readonly spawnPoint?: SpawnPoint;
    readonly entrySpawns?: Readonly<Record<string, SpawnPoint>>;
    readonly moments?: readonly PlacedMomentSpec[];
    readonly minnowStreams?: readonly PlacedMinnowStreamSpec[];
}

export function sampleTerrainDelta(
    grid: ArrayLike<number> | null | undefined,
    worldSize: number,
    x: number,
    z: number,
): number {
    const n = TERRAIN_GRID_N;
    if (!grid || grid.length !== n * n) return 0;
    const gx = Math.max(0, Math.min(n - 1, ((x / worldSize) + 0.5) * (n - 1)));
    const gz = Math.max(0, Math.min(n - 1, ((z / worldSize) + 0.5) * (n - 1)));
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const x1 = Math.min(n - 1, x0 + 1);
    const z1 = Math.min(n - 1, z0 + 1);
    const tx = gx - x0;
    const tz = gz - z0;
    const h00 = grid[z0 * n + x0] ?? 0;
    const h10 = grid[z0 * n + x1] ?? 0;
    const h01 = grid[z1 * n + x0] ?? 0;
    const h11 = grid[z1 * n + x1] ?? 0;
    const a = h00 + (h10 - h00) * tx;
    const b = h01 + (h11 - h01) * tx;
    return a + (b - a) * tz;
}

function exportFloatGrid(grid: Float32Array, scale = 1000): number[] | undefined {
    let hasAny = false;
    const out = new Array<number>(grid.length);
    for (let i = 0; i < grid.length; i++) {
        const v = Math.round(grid[i]! * scale) / scale;
        if (Math.abs(v) > 0.002) hasAny = true;
        out[i] = v;
    }
    return hasAny ? out : undefined;
}

export function createTerrainHooks(
    root: THREE.Group,
    mesh: THREE.Mesh,
    worldSize: number,
    baseHeight: (x: number, z: number) => number,
    defaultSpawn: SpawnPoint,
    data: PlacedZoneJson,
    repaint?: () => void,
    terrainOptions?: {
        readonly lowQuality?: boolean;
        readonly effectsTier?: 'low' | 'medium' | 'high';
        readonly useSimpleMaterials?: boolean;
    },
): ZoneTerrainHooks & {
    getHeight(x: number, z: number): number;
    sampleSurfacePaint(x: number, z: number): number;
    sampleSaltPaint(x: number, z: number): number;
    sampleValleyPaint(x: number, z: number): number;
    samplePaddyPaint(x: number, z: number): number;
    isBlocked(x: number, z: number): boolean;
    sampleMinnowStreams(x: number, z: number): CurrentSample | null;
    update(
        elapsedTime: number,
        playerPos: THREE.Vector3,
        ctx: ZoneBuildContext,
        dt?: number,
        tideY?: number,
    ): void;
    dispose(): void;
} {
    const file = 'props' in data ? data : undefined;
    const total = TERRAIN_GRID_N * TERRAIN_GRID_N;
    const delta = new Float32Array(total);
    const surfacePaint = new Float32Array(total);
    const saltPaint = new Float32Array(total);
    const valleyPaint = new Float32Array(total);
    const paddyPaint = new Float32Array(total);
    const grassMask = new Float32Array(total);
    const fogMask = new Float32Array(total);
    const initialFogThickness =
        typeof file?.fogThickness === 'number' && Number.isFinite(file.fogThickness)
            ? Math.max(0, Math.min(1, file.fogThickness))
            : 0;
    const transitionCells = new Uint8Array(total);
    const transitionTargets: ZoneId[] = file?.transitions ? [...file.transitions.targets] : [];
    const blockedCells = new Uint8Array(total);
    const resourceCells = new Uint8Array(total);
    const entrySpawns: Record<string, SpawnPoint> = {};
    if (file?.entrySpawns) {
        for (const [k, sp] of Object.entries(file.entrySpawns)) {
            entrySpawns[k] = { ...sp };
        }
    }
    const moments: PlacedMomentSpec[] = file?.moments ? file.moments.map((m) => ({ ...m })) : [];
    const minnowStreams: PlacedMinnowStreamSpec[] = file?.minnowStreams
        ? file.minnowStreams.map((s) => ({
              id: s.id,
              waypoints: s.waypoints.map((pt) => [pt[0] ?? 0, pt[1] ?? 0] as const),
              streamWidth: s.streamWidth,
              speed: s.speed,
              ...(s.visibleMinMoon !== undefined ? { visibleMinMoon: s.visibleMinMoon } : {}),
              ...(s.visibleMaxMoon !== undefined ? { visibleMaxMoon: s.visibleMaxMoon } : {}),
              ...(s.visibleAfterQuest ? { visibleAfterQuest: s.visibleAfterQuest } : {}),
          }))
        : [];
    const activeMinnowStreams: Array<{ spec: PlacedMinnowStreamSpec; ctrl: CurrentMinnows }> = [];
    const syncMinnowStreams = (): void => {
        for (const { ctrl } of activeMinnowStreams) {
            root.remove(ctrl.group);
            ctrl.dispose();
        }
        activeMinnowStreams.length = 0;
        for (const s of minnowStreams) {
            if (s.waypoints.length < 2) continue;
            const pairs: readonly (readonly [number, number])[] = s.waypoints.map(
                (pt) => [pt[0] ?? 0, pt[1] ?? 0] as const,
            );
            let len = 0;
            for (let i = 1; i < pairs.length; i++) {
                len += Math.hypot(
                    pairs[i]![0] - pairs[i - 1]![0],
                    pairs[i]![1] - pairs[i - 1]![1],
                );
            }
            const count = Math.max(12, Math.min(38, Math.round(len * 1.4)));
            const rawSpeed = s.speed ?? 0.045;
            const normalizedSpeed = (rawSpeed * 55) / Math.max(10, len);
            const ctrl = new CurrentMinnows({
                waypoints: pairs,
                count,
                streamWidth: s.streamWidth ?? 1.85,
                speed: normalizedSpeed,
                closed: false,
            });
            ctrl.group.name = `minnowStream:${s.id}`;
            ctrl.group.userData.minnowStreamId = s.id;
            root.add(ctrl.group);
            activeMinnowStreams.push({ spec: s, ctrl });
        }
    };
    const sampleMinnowStreams = (x: number, z: number): CurrentSample | null => {
        for (const { ctrl } of activeMinnowStreams) {
            if (!ctrl.group.visible) continue;
            const sample = ctrl.sampleCurrent(x, z);
            if (sample) return sample;
        }
        return null;
    };

    if (file?.terrainDelta?.length === total) delta.set(file.terrainDelta);
    if (file?.surfacePaint?.length === total) surfacePaint.set(file.surfacePaint);
    if (file?.saltPaint?.length === total) saltPaint.set(file.saltPaint);
    if (file?.valleyPaint?.length === total) valleyPaint.set(file.valleyPaint);
    if (file?.paddyPaint?.length === total) paddyPaint.set(file.paddyPaint);
    if (file?.grassMask?.length === total) grassMask.set(file.grassMask);
    if (file?.fogMask?.length === total) fogMask.set(file.fogMask);
    if (file?.transitions?.cells.length === total) transitionCells.set(file.transitions.cells);
    if (file?.blockedCells?.length === total) blockedCells.set(file.blockedCells);
    if (file?.resourceCells?.length === total) resourceCells.set(file.resourceCells);

    const getHeight = (x: number, z: number): number =>
        baseHeight(x, z) + sampleTerrainDelta(delta, worldSize, x, z);

    const sampleSurfacePaint = (x: number, z: number): number =>
        sampleTerrainDelta(surfacePaint, worldSize, x, z);

    const sampleSaltPaint = (x: number, z: number): number =>
        sampleTerrainDelta(saltPaint, worldSize, x, z);

    const sampleValleyPaint = (x: number, z: number): number =>
        sampleTerrainDelta(valleyPaint, worldSize, x, z);

    const samplePaddyPaint = (x: number, z: number): number =>
        sampleTerrainDelta(paddyPaint, worldSize, x, z);

    const syncVertices = (): void => {
        const geo = mesh.geometry;
        const pos = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
            pos.setY(i, getHeight(pos.getX(i), pos.getZ(i)));
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
    };

    const effectsTier = terrainOptions?.effectsTier ?? (terrainOptions?.lowQuality ? 'low' : 'high');
    const lowQuality = effectsTier === 'low';
    const useSimpleMaterials = terrainOptions?.useSimpleMaterials ?? true;
    let paintedGrass: GrassField | null = null;
    const syncGrass = (): void => {
        if (paintedGrass) {
            root.remove(paintedGrass.group);
            paintedGrass.dispose();
            paintedGrass = null;
        }
        const samples: { x: number; y: number; z: number }[] = [];
        const n = TERRAIN_GRID_N;
        const step = worldSize / (n - 1);
        const densityScale = effectsTier === 'low' ? 2.4 : effectsTier === 'medium' ? 3.6 : 5;
        for (let iz = 0; iz < n; iz++) {
            const baseZ = (iz / (n - 1) - 0.5) * worldSize;
            for (let ix = 0; ix < n; ix++) {
                const density = grassMask[iz * n + ix]!;
                if (density < 0.15) continue;
                const count = Math.max(1, Math.round(density * densityScale));
                for (let k = 0; k < count; k++) {
                    const h1 = Math.sin(ix * 12.9898 + iz * 78.233 + k * 37.719) * 43758.5453;
                    const h2 = Math.sin(ix * 39.346 + iz * 11.135 + k * 83.155) * 24634.6345;
                    const ox = (h1 - Math.floor(h1) - 0.5) * step;
                    const oz = (h2 - Math.floor(h2) - 0.5) * step;
                    const wx = (ix / (n - 1) - 0.5) * worldSize + ox;
                    const wz = baseZ + oz;
                    samples.push({ x: wx, y: getHeight(wx, wz) - 0.03, z: wz });
                }
            }
        }
        if (samples.length === 0) return;
        const flowerDivisor = effectsTier === 'low' ? 22 : effectsTier === 'medium' ? 20 : 18;
        const flowerCap = effectsTier === 'low' ? 45 : effectsTier === 'medium' ? 65 : 80;
        paintedGrass = new GrassField({
            samples,
            flowerCount: Math.min(flowerCap, Math.floor(samples.length / flowerDivisor)),
            lowQuality: useSimpleMaterials,
        });
        root.add(paintedGrass.group);
    };

    let paintedFog: MistField | null = null;
    let fogClearProgress = 0;
    const syncFog = (): void => {
        if (paintedFog) {
            root.remove(paintedFog.group);
            paintedFog.dispose();
            paintedFog = null;
        }
        const samples: MistSample[] = [];
        const n = TERRAIN_GRID_N;
        const stride = lowQuality ? 4 : 3;
        for (let iz = 0; iz < n; iz += stride) {
            const wz = (iz / (n - 1) - 0.5) * worldSize;
            for (let ix = 0; ix < n; ix += stride) {
                const density = fogMask[iz * n + ix]!;
                if (density < 0.08) continue;
                const wx = (ix / (n - 1) - 0.5) * worldSize;
                samples.push({ x: wx, y: getHeight(wx, wz), z: wz, density });
            }
        }
        if (samples.length === 0) return;
        paintedFog = new MistField(samples, hooks.fogThickness);
        paintedFog.setClearProgress(fogClearProgress);
        root.add(paintedFog.group);
    };

    let activeZoneTarget: ZoneId | null = null;
    let exitArmed = false;
    const sampleGridIndex = (x: number, z: number): number => {
        const n = TERRAIN_GRID_N;
        const ix = Math.round(((x / worldSize) + 0.5) * (n - 1));
        const iz = Math.round(((z / worldSize) + 0.5) * (n - 1));
        if (ix < 0 || ix >= n || iz < 0 || iz >= n) return -1;
        return iz * n + ix;
    };

    const sampleTransition = (x: number, z: number): ZoneId | null => {
        const idx = sampleGridIndex(x, z);
        if (idx < 0) return null;
        const cell = transitionCells[idx]!;
        return cell > 0 ? (transitionTargets[cell - 1] ?? null) : null;
    };

    const isBlocked = (x: number, z: number): boolean => {
        const idx = sampleGridIndex(x, z);
        return idx >= 0 && blockedCells[idx]! > 0;
    };

    const exportByteGrid = (grid: Uint8Array): number[] | undefined => {
        let hasAny = false;
        const out = new Array<number>(total);
        for (let i = 0; i < total; i++) {
            const v = grid[i]!;
            if (v > 0) hasAny = true;
            out[i] = v;
        }
        return hasAny ? out : undefined;
    };

    const exportTransitions = (): TransitionGridData | undefined => {
        const used = new Map<number, number>();
        const compactTargets: ZoneId[] = [];
        const outCells = new Array<number>(total).fill(0);
        for (let i = 0; i < total; i++) {
            const raw = transitionCells[i]!;
            if (raw === 0) continue;
            const target = transitionTargets[raw - 1];
            if (!target) continue;
            let mapped = used.get(raw);
            if (mapped === undefined) {
                compactTargets.push(target);
                mapped = compactTargets.length;
                used.set(raw, mapped);
            }
            outCells[i] = mapped;
        }
        return compactTargets.length > 0 ? { targets: compactTargets, cells: outCells } : undefined;
    };

    const hooks = {
        mesh,
        delta,
        surfacePaint,
        saltPaint,
        valleyPaint,
        paddyPaint,
        grassMask,
        fogMask,
        fogThickness: initialFogThickness,
        transitionCells,
        transitionTargets,
        blockedCells,
        resourceCells,
        spawnPoint: file?.spawnPoint ? { ...file.spawnPoint } : { ...defaultSpawn },
        entrySpawns,
        moments,
        minnowStreams,
        getHeight,
        sampleSurfacePaint,
        sampleSaltPaint,
        sampleValleyPaint,
        samplePaddyPaint,
        isBlocked,
        sampleMinnowStreams,
        syncVertices,
        repaint,
        syncGrass,
        syncFog,
        syncMinnowStreams,
        setFogThickness(thickness: number): void {
            const clamped = Math.max(0, Math.min(1, thickness));
            hooks.fogThickness = clamped;
            paintedFog?.setThickness(clamped);
        },
        setFogClearProgress(clear01: number): void {
            const clamped = Math.max(0, Math.min(1, clear01));
            fogClearProgress = clamped;
            paintedFog?.setClearProgress(clamped);
        },
        exportDelta: () => exportFloatGrid(delta),
        exportSurfacePaint: () => exportFloatGrid(surfacePaint, 100),
        exportSaltPaint: () => exportFloatGrid(saltPaint, 100),
        exportValleyPaint: () => exportFloatGrid(valleyPaint, 100),
        exportPaddyPaint: () => exportFloatGrid(paddyPaint, 100),
        exportGrassMask: () => exportFloatGrid(grassMask, 100),
        exportFogMask: () => exportFloatGrid(fogMask, 100),
        exportFogThickness: () =>
            hooks.fogThickness > 0.001 ? Math.round(hooks.fogThickness * 100) / 100 : undefined,
        exportTransitions,
        exportBlocked: () => exportByteGrid(blockedCells),
        exportResources: () => exportByteGrid(resourceCells),
        exportEntrySpawns: () => (Object.keys(entrySpawns).length > 0 ? entrySpawns : undefined),
        exportMoments: () => (moments.length > 0 ? moments : undefined),
        exportMinnowStreams: () => (minnowStreams.length > 0 ? minnowStreams : undefined),
        update(
            elapsedTime: number,
            playerPos: THREE.Vector3,
            ctx: ZoneBuildContext,
            dt = 0.016,
            tideY = 0,
        ): void {
            paintedGrass?.update(elapsedTime, playerPos);
            if (paintedFog) {
                const fogColor = ctx.scene.fog instanceof THREE.FogExp2 ? ctx.scene.fog.color : undefined;
                paintedFog.update(elapsedTime, playerPos, fogColor);
            }
            for (const { spec, ctrl } of activeMinnowStreams) {
                const vis = isVisibilityConditionMet(spec, ctx);
                if (ctrl.group.visible !== vis) ctrl.group.visible = vis;
                if (vis) ctrl.update(dt, elapsedTime, tideY, playerPos);
            }
            for (const m of moments) {
                if (Math.hypot(playerPos.x - m.x, playerPos.z - m.z) <= m.radius) {
                    ctx.unlockMoment(m.id);
                }
            }
            const dest = sampleTransition(playerPos.x, playerPos.z);
            if (!dest) {
                exitArmed = true;
                activeZoneTarget = null;
            } else if (exitArmed && dest !== activeZoneTarget) {
                const triggered = ctx.requestZoneTransition(dest);
                if (triggered !== false) {
                    activeZoneTarget = dest;
                }
            }
        },
        dispose(): void {
            paintedGrass?.dispose();
            paintedGrass = null;
            paintedFog?.dispose();
            paintedFog = null;
            for (const { ctrl } of activeMinnowStreams) {
                root.remove(ctrl.group);
                ctrl.dispose();
            }
            activeMinnowStreams.length = 0;
        },
    };
    syncGrass();
    syncFog();
    syncMinnowStreams();
    return hooks;
}

export type PlacedZoneJson = readonly PlacedPropSpec[] | PlacedZoneFile;

export interface MountPlacedPropsOptions {
    readonly lanternZoneId?: ZoneId;
    readonly onLanternToggled?: (lanternId: string, isNowLit: boolean) => void;
    readonly hasAnyLanternNear?: (x: number, z: number, radius: number) => boolean;
    readonly isLanternLitNear?: (x: number, z: number, radius: number) => boolean;
}

export interface PlacedPropInstance {
    readonly kind: PrefabKind;
    readonly variant?: string;
    readonly object: THREE.Object3D;
    readonly yOffset: number;
    readonly lanternId?: string;
    readonly isLanternLit?: () => boolean;
    readonly warmLight?: WarmLightSource;
    readonly pavilionAnchor?: {
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly yaw: number;
        readonly radius: number;
    };

    readonly batchedTree?: {
        readonly kind: 'cedar' | 'maple' | 'oak';
        readonly barkGeo: THREE.BufferGeometry;
        readonly crownGeo: THREE.BufferGeometry;
        readonly oakLeaves?: THREE.InstancedMesh;
        readonly oakScale?: number;
    };
    readonly resourceSpot?: PlacedResourceSpot;
    readonly wispSpot?: PlacedWispSpot;
    readonly boulder?: WaterBoulder;
    readonly pierMath?: PierMath;
    readonly colliders?: readonly WalkableCollider[];
    readonly interactables?: readonly Interactable[];
    readonly steppingStone?: SteppingStoneSpec;
    readonly getClimbSurfaceHeight?: (x: number, z: number, playerY?: number) => number | null;
    readonly checkJumpPad?: (
        x: number,
        y: number,
        z: number,
        facing: number,
        tideY: number,
    ) => JumpPadTrigger | null;
    readonly sampleCurrent?: (x: number, z: number) => CurrentSample | null;
    readonly isRaycastable?: boolean;
    readonly update?: (
        dt: number,
        elapsedTime: number,
        tideY: number,
        timeCfg: TimeConfig,
        playerPos: THREE.Vector3,
    ) => void;
    readonly dispose: () => void;
}

const BOULDER_PRESETS: Record<string, { r: number; sy: number }> = {
    Medium: { r: 0.92, sy: 0.78 },
    Small: { r: 0.74, sy: 0.7 },
    'Large Sea': { r: 1.55, sy: 0.84 },
    'Tall Perch': { r: 1.95, sy: 0.92 },
};

const WILLOW_PRESETS: Record<string, { scale: number; fullness: number }> = {
    Medium: { scale: 0.82, fullness: 0.82 },
    Full: { scale: 0.95, fullness: 0.94 },
    Sapling: { scale: 0.7, fullness: 0.74 },
};

const KOI_PRESETS: Record<string, { count: number; colors?: readonly number[] }> = {
    'Mixed (4)': { count: 4 },
    'Orange (1)': { count: 1, colors: [0xe86e3c] },
    'White (1)': { count: 1, colors: [0xf2ede4] },
    'Gold (1)': { count: 1, colors: [0xeb983b] },
    'Red (1)': { count: 1, colors: [0xde5638] },
};

const JELLY_PRESETS: Record<
    string,
    { color: number; emissive: number; jumpDistance: number; peakHeight: number }
> = {
    Teal: { color: 0xd8f4f5, emissive: 0x6ec9d6, jumpDistance: 3.0, peakHeight: 2.35 },
    Lavender: { color: 0xe6e0f8, emissive: 0x9b8ee0, jumpDistance: 2.8, peakHeight: 2.05 },
    Coral: { color: 0xf7e3dc, emissive: 0xe09682, jumpDistance: 2.9, peakHeight: 2.2 },
};

const PAVILION_COL_ANGLES = [0.35, 1.38, 2.42, 3.46, 4.5, 5.54] as const;

function localToWorldXZ(
    cx: number,
    cz: number,
    yaw: number,
    s: number,
    lx: number,
    lz: number,
): { x: number; z: number } {
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    return {
        x: cx + (lx * c + lz * sn) * s,
        z: cz + (-lx * sn + lz * c) * s,
    };
}

function worldToLocalXZ(
    cx: number,
    cz: number,
    yaw: number,
    s: number,
    wx: number,
    wz: number,
): { x: number; z: number } {
    const inv = s > 0.001 ? 1 / s : 1;
    const dx = (wx - cx) * inv;
    const dz = (wz - cz) * inv;
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    return {
        x: dx * c - dz * sn,
        z: dx * sn + dz * c,
    };
}

const FLOWER_PALETTES: Record<string, readonly number[]> = {
    Meadow: [0xf7f2e4, 0xf2c6cc, 0xc7d9ee, 0xf4e095],
    Warm: [0xf4e095, 0xf2a785, 0xf7d6c1, 0xe87b64],
    Cool: [0xc7d9ee, 0xd8e8f5, 0xd4c8f0, 0xf7f2e4],
};

const scratchEuler = new THREE.Euler();

function bakePlacedPropPart(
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

let sharedStarfishMat: THREE.MeshStandardMaterial | null = null;
const sharedStarfishGeos = new Map<string, THREE.BufferGeometry>();

function getSharedStarfishAssets(variantKey: string, bodyHex: number): {
    geo: THREE.BufferGeometry;
    mat: THREE.MeshStandardMaterial;
} {
    if (!sharedStarfishMat) {
        sharedStarfishMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.78,
            flatShading: true,
        });
    }
    let geo = sharedStarfishGeos.get(variantKey);
    if (!geo) {
        const parts: MergePartSpec[] = [];
        const tmpObj = new THREE.Object3D();

        const centerGeo = new THREE.SphereGeometry(0.085, 8, 6);
        centerGeo.scale(1, 0.42, 1);
        tmpObj.position.set(0, 0.028, 0);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        parts.push(bakePlacedPropPart(centerGeo, bodyHex, tmpObj.matrix, true));

        const armGeo = new THREE.CylinderGeometry(0.004, 0.056, 0.25, 5);
        armGeo.rotateX(Math.PI / 2);
        armGeo.scale(1, 0.42, 1);
        const dotGeo = new THREE.SphereGeometry(0.014, 5, 4);

        for (let i = 0; i < 5; i++) {
            const ang = (i / 5) * Math.PI * 2;
            tmpObj.position.set(Math.sin(ang) * 0.145, 0.025, Math.cos(ang) * 0.145);
            tmpObj.rotation.set(0, ang, 0);
            tmpObj.scale.set(1, 1, 1);
            tmpObj.updateMatrix();
            parts.push(bakePlacedPropPart(armGeo, bodyHex, tmpObj.matrix, false));

            tmpObj.position.set(Math.sin(ang) * 0.095, 0.052, Math.cos(ang) * 0.095);
            tmpObj.rotation.set(0, 0, 0);
            tmpObj.updateMatrix();
            parts.push(bakePlacedPropPart(dotGeo, 0xf7efe4, tmpObj.matrix, false));
        }
        armGeo.dispose();
        dotGeo.dispose();

        geo = mergeGeometryParts(parts);
        sharedStarfishGeos.set(variantKey, geo);
    }
    return { geo, mat: sharedStarfishMat };
}

let sharedSeashellMat: THREE.MeshStandardMaterial | null = null;
const sharedSeashellGeos = new Map<string, THREE.BufferGeometry>();

function getSharedSeashellAssets(style: string): {
    geo: THREE.BufferGeometry;
    mat: THREE.MeshStandardMaterial;
} {
    if (!sharedSeashellMat) {
        sharedSeashellMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.72,
            flatShading: true,
        });
    }
    let geo = sharedSeashellGeos.get(style);
    if (!geo) {
        const parts: MergePartSpec[] = [];
        const parentObj = new THREE.Object3D();
        const childObj = new THREE.Object3D();
        const combined = new THREE.Matrix4();

        const addSpiral = (ox: number, oz: number, rotY: number, sc: number): void => {
            parentObj.position.set(ox, 0.045 * sc, oz);
            parentObj.rotation.set(0, rotY, 0);
            parentObj.scale.setScalar(sc);
            parentObj.updateMatrix();

            const coneGeo = new THREE.CylinderGeometry(0.004, 0.085, 0.28, 7);
            coneGeo.rotateZ(-Math.PI / 2);
            parts.push(bakePlacedPropPart(coneGeo, 0xf3e7d8, parentObj.matrix, true));

            const bulbGeo = new THREE.SphereGeometry(0.082, 7, 6);
            bulbGeo.scale(1.15, 0.85, 0.9);
            childObj.position.set(-0.07, 0, 0);
            childObj.rotation.set(0, 0, 0);
            childObj.scale.set(1, 1, 1);
            childObj.updateMatrix();
            combined.multiplyMatrices(parentObj.matrix, childObj.matrix);
            parts.push(bakePlacedPropPart(bulbGeo, 0xe6bfb2, combined, true));
        };

        const addScallop = (ox: number, oz: number, rotY: number, sc: number): void => {
            const fanGeo = new THREE.CylinderGeometry(0.15, 0.04, 0.035, 7, 1, false, -0.9, 1.8);
            fanGeo.scale(1, 1, 1.1);
            parentObj.position.set(ox, 0.022 * sc, oz);
            parentObj.rotation.set(0, rotY, 0);
            parentObj.scale.setScalar(sc);
            parentObj.updateMatrix();
            parts.push(bakePlacedPropPart(fanGeo, 0xe6bfb2, parentObj.matrix, true));
        };

        if (style === 'Scallop') {
            addScallop(0, 0, 0, 1.15);
        } else if (style === 'Cluster') {
            addSpiral(-0.14, 0.06, 0.5, 0.85);
            addScallop(0.12, -0.04, 2.2, 0.9);
            addSpiral(0.04, 0.16, -1.1, 0.65);
        } else {
            addSpiral(0, 0, 0, 1.1);
        }

        geo = mergeGeometryParts(parts);
        sharedSeashellGeos.set(style, geo);
    }
    return { geo, mat: sharedSeashellMat };
}

let sharedReedMat: THREE.MeshStandardMaterial | null = null;
function getSharedReedMaterial(): THREE.MeshStandardMaterial {
    if (!sharedReedMat) {
        sharedReedMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
        });
    }
    return sharedReedMat;
}

let sharedLilyPadMat: THREE.MeshStandardMaterial | null = null;
let sharedLilyPetalMat: THREE.MeshStandardMaterial | null = null;
let sharedLilyPadGeo: THREE.BufferGeometry | null = null;
let sharedLilyBlossomGeo: THREE.BufferGeometry | null = null;

function getSharedLilyPadAssets(): {
    padGeo: THREE.BufferGeometry;
    padMat: THREE.MeshStandardMaterial;
    blossomGeo: THREE.BufferGeometry;
    petalMat: THREE.MeshStandardMaterial;
} {
    if (!sharedLilyPadMat) {
        sharedLilyPadMat = new THREE.MeshStandardMaterial({ color: 0x5c8a56, roughness: 0.72 });
    }
    if (!sharedLilyPetalMat) {
        sharedLilyPetalMat = new THREE.MeshStandardMaterial({
            color: 0xf7d6dc,
            emissive: 0xe8a5b5,
            emissiveIntensity: 0.18,
            roughness: 0.6,
        });
    }
    if (!sharedLilyPadGeo) {
        sharedLilyPadGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.025, 16, 1, false, 0.25, Math.PI * 1.85);
    }
    if (!sharedLilyBlossomGeo) {
        const petalGeo = new THREE.CylinderGeometry(0.004, 0.065, 0.14, 5);
        const parts: MergePartSpec[] = [];
        const tmpObj = new THREE.Object3D();
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            tmpObj.position.set(Math.cos(a) * 0.06, 0.06, Math.sin(a) * 0.06);
            tmpObj.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
            tmpObj.scale.set(1, 1, 1);
            tmpObj.updateMatrix();
            parts.push({ geo: petalGeo, matrix: tmpObj.matrix.clone(), disposeSource: false });
        }
        sharedLilyBlossomGeo = mergeGeometryParts(parts);
        petalGeo.dispose();
    }
    return {
        padGeo: sharedLilyPadGeo,
        padMat: sharedLilyPadMat,
        blossomGeo: sharedLilyBlossomGeo,
        petalMat: sharedLilyPetalMat,
    };
}

function makeSimpleProp(build: (g: THREE.Group, geos: THREE.BufferGeometry[], mats: THREE.Material[]) => void) {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    build(group, geos, mats);
    return {
        group,
        dispose() {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}

export function createPlacedProp(
    spec: PlacedPropSpec,
    getTerrainHeight: (x: number, z: number) => number,
    idSeed: number,
    ctx?: ZoneBuildContext,
    options?: MountPlacedPropsOptions,
): PlacedPropInstance {
    const { type, variant, x, z } = spec;
    const groundY = getTerrainHeight(x, z);
    const surfaceY = Math.max(groundY, HIGH_TIDE_Y);

    let object: THREE.Object3D;
    let defaultY = groundY;
    let update: PlacedPropInstance['update'];
    let dispose: () => void;

    let benchMeta = false;
    let lanternCtrl: { id: string; isLit: () => boolean; toggle: () => boolean } | undefined;
    let warmLight: WarmLightSource | undefined;
    let pavilionAnchor: PlacedPropInstance['pavilionAnchor'];
    let batchedTree: PlacedPropInstance['batchedTree'];
    let boulderMeta: { r: number; sy: number } | undefined;
    let pebblesMeta = false;
    let steppingMeta: SteppingStoneType | undefined;
    let willowMeta: { scale: number } | undefined;
    let pineMeta: { scale: number } | undefined;
    let palmMeta: { height: number } | undefined;
    let treeTrunkMeta: { r: number; topY: number } | undefined;
    let mooringPairMeta: boolean | undefined;
    let toriiMeta = false;
    let shrineCtrl: ForestShrine | SaltShrine | undefined;
    let pavilionCtrl: TeaPavilion | undefined;
    let craneCtrl: Crane | undefined;
    let koiCtrl: KoiSchool | undefined;
    let jellyCtrl: BellJellyfish | undefined;
    let minnowCtrl: CurrentMinnows | undefined;
    let resourceSpotMeta: { id: string; kind: 'sunmotes' | 'starlight' } | undefined;
    let instrumentMeta: InstrumentId | undefined;
    let wispSpotMeta: { id: string; variant: 'Soul' | 'Ember' } | undefined;
    let tidepoolCtrl: TidepoolMirror | undefined;
    let mirageCtrl: MirageBridge | undefined;
    let crystalArchMeta: boolean | undefined;
    let crystalClusterMeta: boolean | undefined;
    let zenithCtrl: ZenithAltar | undefined;
    let scryingCtrl: { id: string; crystal: ScryingCrystal } | undefined;
    let mirrorGateCtrl: MirrorGate | undefined;
    let prismCtrl: PrismPad | undefined;
    let desertPlatformCtrl: { ctrl: DesertPlatformBuild; variant: DesertPlatformVariant } | undefined;
    let desertDecorVariant: DesertDecorVariant | undefined;
    let desertFloraVariant: DesertFloraVariant | undefined;
    let paperBoatCtrl: { id: string; boat: PaperBoat } | undefined;
    let watchtowerCtrl: WatchtowerBell | undefined;
    let bambooArchCtrl: BambooSpringArch | undefined;
    let farmhouseCtrl: SunkenFarmhouse | undefined;
    let valleyLanternCtrl: { id: string; lantern: ValleyLantern } | undefined;
    let valleyBasinCtrl: ValleyBasin | undefined;
    let valleyShrineCtrl: ValleyShrine | undefined;
    let valleyArtifactCtrl: { id: string; variant: ValleyArtifactVariant; artifact: ValleyArtifact } | undefined;
    let valleyDecorVariant: 'DriftingSatchel' | 'RuralBusStop' | 'UtilityPole' | 'StoneCulvert' | 'TimberSluice' | undefined;
    let valleyFloraVariant: ValleyFloraVariant | undefined;

    switch (type) {
        case 'bench': {
            const isStone = variant === 'Stone';
            benchMeta = true;
            const built = makeSimpleProp((g, geos, mats) => {
                const topMat = new THREE.MeshStandardMaterial({
                    color: isStone ? 0xbcb7aa : 0x9e7d5f,
                    roughness: isStone ? 0.92 : 0.84,
                });
                const legMat = new THREE.MeshStandardMaterial({
                    color: isStone ? 0x9c988c : 0x6c533f,
                    roughness: 0.9,
                });
                mats.push(topMat, legMat);
                const topGeo = new THREE.BoxGeometry(0.42, 0.08, 1.18);
                const top = new THREE.Mesh(topGeo, topMat);
                top.position.y = 0.34;
                top.castShadow = true;
                top.receiveShadow = true;
                top.userData.winterBenchSeat = { width: 0.42, length: 1.18 };
                g.add(top);
                const legGeo = new THREE.BoxGeometry(0.32, 0.34, 0.09);
                for (const lz of [-0.42, 0.42]) {
                    const leg = new THREE.Mesh(legGeo, legMat);
                    leg.position.set(0, 0.17, lz);
                    leg.castShadow = true;
                    leg.receiveShadow = true;
                    g.add(leg);
                }
                geos.push(topGeo, legGeo);
            });
            object = built.group;
            dispose = built.dispose;
            break;
        }
        case 'lantern': {
            const lanternId = `placed_lantern_${idSeed}`;
            const lanternZoneId = options?.lanternZoneId;
            let lit = lanternZoneId && ctx
                ? ctx.isLanternLit(lanternZoneId, lanternId)
                : variant !== 'Unlit';
            const useOwnLight = !ctx?.batchStaticFoliage?.();
            const lantern = new StoneLantern({
                id: lanternId,
                name: `Lantern ${idSeed}`,
                x,
                z,
                groundY,
                initialLit: lit,
                useOwnLight,
            });
            lanternCtrl = {
                id: lanternId,
                isLit: () => (lanternZoneId && ctx ? ctx.isLanternLit(lanternZoneId, lanternId) : lit),
                toggle: () => {
                    if (lanternZoneId && ctx) {
                        lit = ctx.toggleLantern(lanternZoneId, lanternId);
                        return lit;
                    }
                    lit = !lit;
                    return lit;
                },
            };
            object = lantern.group;
            defaultY = groundY - 0.05;
            warmLight = {
                getX: () => object.position.x,
                getY: () => object.position.y + 1.05,
                getZ: () => object.position.z,
                color: 0xffbb66,
                distance: 7.5,
                getIntensity: () => lantern.getLightIntensity(),
            };
            update = (dt, t, _tide, cfg) =>
                lantern.update(dt, t, lanternCtrl!.isLit(), cfg.lanternBoost);
            dispose = () => lantern.dispose();
            break;
        }
        case 'boulder': {
            const preset = (variant && BOULDER_PRESETS[variant]) || BOULDER_PRESETS.Medium!;
            boulderMeta = preset;
            const cluster = createMossyBoulders([{ x: 0, z: 0, ...preset }], () => 0);
            object = cluster.group;
            dispose = () => cluster.dispose();
            break;
        }
        case 'pebbles': {
            pebblesMeta = true;
            const pebbles = createSkipPebbleCluster(0, 0, () => 0);
            object = pebbles.group;
            dispose = () => pebbles.dispose();
            break;
        }
        case 'starfish': {
            const colorMap: Record<string, number> = {
                Coral: 0xe07a5f,
                Ochre: 0xdfa458,
                Blush: 0xe6a4a4,
            };
            const key = variant ?? 'Coral';
            const { geo, mat } = getSharedStarfishAssets(key, colorMap[key] ?? 0xe07a5f);
            const g = new THREE.Group();
            const mesh = new THREE.Mesh(geo, mat);
            mesh.receiveShadow = true;
            g.add(mesh);
            object = g;
            // Shared cached geometry & material are kept alive across all starfish instances
            dispose = () => {};
            break;
        }
        case 'clamshell': {
            const shellColors: Record<string, number> = {
                Ivory: 0xefe6da,
                Pearl: 0xefe6da,
                Sand: 0xdccbb2,
                Lavender: 0xded6ec,
            };
            const topPivot = new THREE.Group();
            const built = makeSimpleProp((g, geos, mats) => {
                const shellMat = new THREE.MeshStandardMaterial({
                    color: shellColors[variant ?? 'Ivory'] ?? 0xefe6da,
                    roughness: 0.68,
                    flatShading: true,
                    side: THREE.DoubleSide,
                });
                mats.push(shellMat);

                const halfGeo = new THREE.SphereGeometry(0.18, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.5);
                halfGeo.scale(1.12, 0.38, 0.96);
                const pos = halfGeo.attributes.position as THREE.BufferAttribute;
                for (let i = 0; i < pos.count; i++) {
                    const vx = pos.getX(i);
                    const vy = pos.getY(i);
                    const vz = pos.getZ(i);
                    const ang = Math.atan2(vz, vx);
                    const rib = 1 + 0.06 * Math.sin(ang * 9);
                    pos.setXYZ(i, vx * rib, vy, vz * rib);
                }
                halfGeo.computeVertexNormals();
                geos.push(halfGeo);

                const bottom = new THREE.Mesh(halfGeo, shellMat);
                bottom.rotation.x = Math.PI;
                bottom.position.set(0, 0.065, 0);
                bottom.receiveShadow = true;
                g.add(bottom);

                topPivot.position.set(0, 0.065, -0.15);
                const top = new THREE.Mesh(halfGeo, shellMat);
                top.position.set(0, 0, 0.15);
                top.receiveShadow = true;
                topPivot.add(top);
                topPivot.rotation.x = -0.48;
                g.add(topPivot);
            });
            object = built.group;
            let openAmt = 0.48;
            update = (dt, t, _tide, _cfg, playerPos) => {
                const dist = Math.hypot(object.position.x - playerPos.x, object.position.z - playerPos.z);
                const target = dist < 1.15 * object.scale.x ? 0.06 : 0.48 + Math.sin(t * 1.4 + idSeed) * 0.04;
                openAmt = THREE.MathUtils.lerp(openAmt, target, Math.min(1, dt * 6));
                topPivot.rotation.x = -openAmt;
            };
            dispose = built.dispose;
            break;
        }
        case 'seashell': {
            const style = variant ?? 'Spiral';
            const { geo, mat } = getSharedSeashellAssets(style);
            const g = new THREE.Group();
            const mesh = new THREE.Mesh(geo, mat);
            mesh.receiveShadow = true;
            g.add(mesh);
            object = g;
            // Shared cached geometry & material are kept alive across all seashell instances
            dispose = () => {};
            break;
        }
        case 'steppingStone': {
            const stoneType = (variant as SteppingStoneType) || 'broadSlab';
            steppingMeta = stoneType;
            const stone = createSteppingStoneCluster([
                {
                    x: 0,
                    z: 0,
                    rx: 0.62,
                    rz: 0.48,
                    rot: 0.2,
                    topY: 0.12,
                    type: stoneType,
                    color: 0xb4afa2,
                    seed: idSeed * 1.3,
                },
            ]);
            object = stone.group;
            defaultY = surfaceY - 0.12;
            dispose = () => stone.dispose();
            break;
        }
        case 'willow': {
            const preset = (variant && WILLOW_PRESETS[variant]) || WILLOW_PRESETS.Medium!;
            willowMeta = { scale: preset.scale };
            const grove = new WeepingWillowGrove();
            grove.addWillow({ x: 0, z: 0, seed: idSeed * 1.7, ...preset }, () => 0);
            object = grove.group;
            update = (_dt, t) => grove.update(t);
            dispose = () => grove.dispose();
            break;
        }
        case 'coastalPine': {
            const pineVariant = (variant as CoastalPineVariant) || 'Windswept';
            const scaleMult = pineVariant === 'Tall' ? 1.12 : pineVariant === 'Bonsai' ? 0.72 : 1.0;
            pineMeta = { scale: scaleMult };
            const pine = new CoastalPine({ variant: pineVariant, seed: idSeed * 1.7 });
            object = pine.group;
            update = (_dt, t) => pine.update(t);
            dispose = () => pine.dispose();
            break;
        }
        case 'coconutTree': {
            const palmVariant = (variant as CoconutTreeVariant) || 'Leaning';
            palmMeta = { height: palmVariant === 'Tall' ? 4.4 : palmVariant === 'Young' ? 2.7 : 3.6 };
            const palm = new CoconutTree({ variant: palmVariant, seed: idSeed * 1.7 });
            object = palm.group;
            update = (_dt, t) => palm.update(t);
            dispose = () => palm.dispose();
            break;
        }
        case 'storybookOak': {
            const oakVariant = (variant as StorybookOakVariant) || 'Medium';
            const scaleMult = oakVariant === 'Grand' ? 1.18 : oakVariant === 'Sapling' ? 0.7 : 0.95;
            treeTrunkMeta = { r: 0.62 * scaleMult, topY: 3.9 * scaleMult };
            const oak = new StorybookOak({
                variant: oakVariant,
                seed: idSeed * 1.7,
                lowQuality: Boolean(ctx?.isLowQuality?.()),
            });
            object = oak.group;
            batchedTree = {
                kind: 'oak',
                barkGeo: oak.barkGeo,
                crownGeo: oak.coreGeo,
                oakLeaves: oak.instancedLeaves,
                oakScale: oak.treeScale,
            };
            update = (_dt, t) => oak.update(t);
            dispose = () => oak.dispose();
            break;
        }
        case 'layeredCedar': {
            const cedarVariant = (variant as LayeredCedarVariant) || 'Tall';
            const height = cedarVariant === 'Tall' ? 5.2 : cedarVariant === 'Young' ? 3.1 : 4.2;
            treeTrunkMeta = { r: 0.42, topY: height };
            const cedar = new LayeredCedar({
                variant: cedarVariant,
                seed: idSeed * 1.7,
                lowQuality: Boolean(ctx?.isLowQuality?.()),
            });
            object = cedar.group;
            batchedTree = { kind: 'cedar', barkGeo: cedar.trunkGeo, crownGeo: cedar.crownGeo };
            update = (_dt, t) => cedar.update(t);
            dispose = () => cedar.dispose();
            break;
        }
        case 'japaneseMaple': {
            const mapleVariant = (variant as JapaneseMapleVariant) || 'Autumn';
            treeTrunkMeta = { r: 0.4, topY: 3.2 };
            const maple = new JapaneseMaple({
                variant: mapleVariant,
                seed: idSeed * 1.7,
                lowQuality: Boolean(ctx?.isLowQuality?.()),
            });
            object = maple.group;
            batchedTree = { kind: 'maple', barkGeo: maple.barkGeo, crownGeo: maple.foliageGeo };
            update = (_dt, t) => maple.update(t);
            dispose = () => maple.dispose();
            break;
        }
        case 'grass':
        case 'flowerPatch': {
            const isFlower = type === 'flowerPatch';
            const lowQ = Boolean(ctx?.isLowQuality?.());
            const bCount = isFlower ? (lowQ ? 18 : 42) : (lowQ ? 16 : 36);
            const fCount = isFlower ? (lowQ ? 10 : 24) : (lowQ ? 2 : 4);
            const samples = Array.from({ length: bCount }, (_, i) => {
                const a = i * 2.39996;
                const rad = Math.sqrt(i / bCount) * 1.4;
                return { x: Math.cos(a) * rad, y: 0, z: Math.sin(a) * rad };
            });
            const grass = new GrassField({
                samples,
                flowerCount: fCount,
                flowerColors: isFlower ? FLOWER_PALETTES[variant ?? 'Meadow'] : undefined,
                lowQuality: lowQ,
            });
            object = grass.group;
            update = (_dt, t, _tide, _cfg, playerPos) => grass.update(t, playerPos);
            dispose = () => grass.dispose();
            break;
        }
        case 'reeds': {
            const tall = variant === 'Tall';
            const parts: MergePartSpec[] = [];
            const pivotObj = new THREE.Object3D();
            const childObj = new THREE.Object3D();
            const combined = new THREE.Matrix4();
            const count = tall ? 9 : 7;

            for (let i = 0; i < count; i++) {
                const ang = (i / count) * Math.PI * 2 + idSeed;
                const rad = 0.08 + (i % 3) * 0.11;
                const h = (tall ? 1.15 : 0.78) + (i % 3) * 0.16;
                const baseX = Math.sin(ang) * 0.1;
                const baseZ = Math.cos(ang) * 0.1;

                pivotObj.position.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
                pivotObj.rotation.set(baseX, 0, baseZ);
                pivotObj.scale.set(1, 1, 1);
                pivotObj.updateMatrix();

                const sGeo = new THREE.CylinderGeometry(0.012, 0.022, h, 5);
                childObj.position.set(0, h * 0.5, 0);
                childObj.rotation.set(0, 0, 0);
                childObj.scale.set(1, 1, 1);
                childObj.updateMatrix();
                combined.multiplyMatrices(pivotObj.matrix, childObj.matrix);
                parts.push(bakePlacedPropPart(sGeo, 0x6b8550, combined, true));

                if (i % 2 === 0) {
                    const cGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.18, 6);
                    childObj.position.set(0, h * 0.88, 0);
                    childObj.updateMatrix();
                    combined.multiplyMatrices(pivotObj.matrix, childObj.matrix);
                    parts.push(bakePlacedPropPart(cGeo, 0x6b4c35, combined, true));
                }
            }

            const reedGeo = mergeGeometryParts(parts);
            const g = new THREE.Group();
            const reedMesh = new THREE.Mesh(reedGeo, getSharedReedMaterial());
            g.add(reedMesh);
            object = g;
            const swayPhase = idSeed * 1.7;
            let bendX = 0;
            let bendZ = 0;
            update = (dt, t, _tide, _cfg, playerPos) => {
                const dx = object.position.x - playerPos.x;
                const dz = object.position.z - playerPos.z;
                const dist = Math.hypot(dx, dz);
                let targetX = 0;
                let targetZ = 0;
                if (dist > 0.001 && dist < 1.3) {
                    const push = (1 - dist / 1.3) * 0.55;
                    targetX = (dz / dist) * push;
                    targetZ = -(dx / dist) * push;
                }
                const lerp = Math.min(1, dt * 7);
                bendX = THREE.MathUtils.lerp(bendX, targetX, lerp);
                bendZ = THREE.MathUtils.lerp(bendZ, targetZ, lerp);
                const sway = Math.sin(t * 1.65 + swayPhase) * 0.068;
                reedMesh.rotation.x = sway + bendX;
                reedMesh.rotation.z = sway * 0.6 + bendZ;
            };
            dispose = () => reedGeo.dispose();
            break;
        }
        case 'lilyPad': {
            const hasBlossom = variant !== 'Plain';
            const { padGeo, padMat, blossomGeo, petalMat } = getSharedLilyPadAssets();
            const g = new THREE.Group();
            const pad = new THREE.Mesh(padGeo, padMat);
            pad.receiveShadow = true;
            g.add(pad);
            if (hasBlossom) {
                g.add(new THREE.Mesh(blossomGeo, petalMat));
            }
            object = g;
            defaultY = surfaceY + 0.02;
            let dip = 0;
            let rippleCooldown = 0;
            update = (dt, t, tideY, _cfg, playerPos) => {
                if (rippleCooldown > 0) rippleCooldown = Math.max(0, rippleCooldown - dt);
                const dist = Math.hypot(object.position.x - playerPos.x, object.position.z - playerPos.z);
                if (dist < 0.85 * object.scale.x && rippleCooldown <= 0) {
                    dip = 0.065;
                    rippleCooldown = 1.6;
                    ctx?.spawnRipple(object.position.x, object.position.z, 0.7);
                    ctx?.playWaterPlop(1.25, 0.08);
                }
                dip = THREE.MathUtils.lerp(dip, 0, Math.min(1, dt * 5));
                object.position.y = tideY + 0.02 + Math.sin(t * 1.6 + idSeed) * 0.008 - dip;
                object.rotation.x = Math.sin(t * 1.1 + idSeed) * 0.04;
                object.rotation.z = Math.cos(t * 0.9 + idSeed) * 0.04;
            };
            // Shared cached geometries & materials are kept alive across all lily pad instances
            dispose = () => {};
            break;
        }
        case 'mooringPost': {
            const isPair = variant === 'Pair';
            mooringPairMeta = isPair;
            const built = makeSimpleProp((g, geos, mats) => {
                const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f5843, roughness: 0.9 });
                const ropeMat = new THREE.MeshStandardMaterial({ color: 0xc2b28f, roughness: 0.95 });
                mats.push(woodMat, ropeMat);
                const offsets = isPair ? [-0.36, 0.36] : [0];
                const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.35, 8);
                const ropeGeo = new THREE.TorusGeometry(0.125, 0.024, 6, 14);
                geos.push(postGeo, ropeGeo);
                for (const ox of offsets) {
                    const post = new THREE.Mesh(postGeo, woodMat);
                    post.position.set(ox, 0.48, 0);
                    post.castShadow = true;
                    post.receiveShadow = true;
                    g.add(post);
                    for (const ry of [0.82, 0.88]) {
                        const rope = new THREE.Mesh(ropeGeo, ropeMat);
                        rope.rotation.x = Math.PI / 2;
                        rope.position.set(ox, ry, 0);
                        g.add(rope);
                    }
                }
            });
            object = built.group;
            dispose = built.dispose;
            break;
        }
        case 'placeholderIsland': {
            const islandVariant = (variant as PlaceholderIslandVariant) || 'Medium';
            const island = createPlaceholderIsland({
                variant: islandVariant,
                seed: idSeed * 1.7,
            });
            object = island.group;
            // The prefab's local origin is the waterline, so it stays readable when
            // placed out past the zone's sculptable terrain grid.
            defaultY = HIGH_TIDE_Y;
            dispose = () => island.dispose();
            break;
        }
        case 'placeholderFlatIsland': {
            const islandVariant = (variant as PlaceholderFlatIslandVariant) || 'Medium';
            const island = createPlaceholderFlatIsland({
                variant: islandVariant,
                seed: idSeed * 1.7,
            });
            object = island.group;
            defaultY = HIGH_TIDE_Y;
            dispose = () => island.dispose();
            break;
        }
        case 'placeholderSaltFlatIsland': {
            const islandVariant = (variant as PlaceholderSaltFlatIslandVariant) || 'Medium';
            const island = createPlaceholderSaltFlatIsland({
                variant: islandVariant,
                seed: idSeed * 1.7,
            });
            object = island.group;
            defaultY = HIGH_TIDE_Y;
            dispose = () => island.dispose();
            break;
        }
        case 'placeholderDesertIsland': {
            const islandVariant = (variant as PlaceholderDesertIslandVariant) || 'Medium';
            const island = createPlaceholderDesertIsland({
                variant: islandVariant,
                seed: idSeed * 1.7,
            });
            object = island.group;
            defaultY = HIGH_TIDE_Y;
            dispose = () => island.dispose();
            break;
        }
        case 'torii': {
            toriiMeta = true;
            const weathered = variant === 'Weathered';
            let mainMatRef!: THREE.MeshStandardMaterial;
            let capMatRef!: THREE.MeshStandardMaterial;
            let absorbLightIntensity = 0;
            let siphonOrbs: THREE.InstancedMesh | null = null;
            let siphonMat: THREE.MeshBasicMaterial | null = null;
            let departRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null = null;
            const SIPHON_COUNT = 28;
            const PARTICLE_TRAVEL = 0.82;
            const GLOW_START = 0.78;
            const ABSORB_DURATION = 2.15;
            const siphonStarts = new Float32Array(SIPHON_COUNT * 3);
            const siphonEnds = new Float32Array(SIPHON_COUNT * 3);
            const siphonDelays = new Float32Array(SIPHON_COUNT);
            const siphonArc = new Float32Array(SIPHON_COUNT);
            const siphonSizes = new Float32Array(SIPHON_COUNT);

            const built = makeSimpleProp((g, geos, mats) => {
                mainMatRef = new THREE.MeshStandardMaterial({
                    color: weathered ? 0x7c624c : 0xb84a39,
                    emissive: weathered ? 0xdff6ff : 0x000000,
                    emissiveIntensity: 0,
                    roughness: 0.82,
                });
                capMatRef = new THREE.MeshStandardMaterial({
                    color: 0x3b4248,
                    emissive: weathered ? 0xeefaff : 0x000000,
                    emissiveIntensity: 0,
                    roughness: 0.86,
                });
                mats.push(mainMatRef, capMatRef);
                const pillarGeo = new THREE.CylinderGeometry(0.12, 0.15, 2.8, 8);
                const topBeamGeo = new THREE.BoxGeometry(3.2, 0.18, 0.24);
                const capGeo = new THREE.BoxGeometry(3.45, 0.1, 0.3);
                const subBeamGeo = new THREE.BoxGeometry(2.55, 0.13, 0.14);
                geos.push(pillarGeo, topBeamGeo, capGeo, subBeamGeo);
                for (const px of [-1.05, 1.05]) {
                    const p = new THREE.Mesh(pillarGeo, mainMatRef);
                    p.position.set(px, 1.4, 0);
                    p.castShadow = true;
                    p.receiveShadow = true;
                    g.add(p);
                }
                const topBeam = new THREE.Mesh(topBeamGeo, mainMatRef);
                topBeam.position.y = 2.75;
                topBeam.castShadow = true;
                g.add(topBeam);
                const cap = new THREE.Mesh(capGeo, capMatRef);
                cap.position.y = 2.88;
                cap.castShadow = true;
                cap.userData.winterToriiCap = true;
                g.add(cap);
                const subBeam = new THREE.Mesh(subBeamGeo, mainMatRef);
                subBeam.position.y = 2.25;
                subBeam.castShadow = true;
                g.add(subBeam);

                if (weathered) {
                    const orbGeo = new THREE.SphereGeometry(0.085, 8, 8);
                    siphonMat = new THREE.MeshBasicMaterial({
                        color: 0xf4fdff,
                        transparent: true,
                        opacity: 0,
                        depthWrite: false,
                        blending: THREE.AdditiveBlending,
                    });
                    siphonOrbs = new THREE.InstancedMesh(orbGeo, siphonMat, SIPHON_COUNT);
                    siphonOrbs.frustumCulled = false;
                    siphonOrbs.renderOrder = 5;
                    const hideMat = new THREE.Matrix4().makeScale(0, 0, 0);
                    for (let i = 0; i < SIPHON_COUNT; i++) {
                        siphonOrbs.setMatrixAt(i, hideMat);
                        siphonDelays[i] = (i / SIPHON_COUNT) * 0.28;
                        siphonArc[i] = (i % 2 === 0 ? 1 : -1) * (0.38 + (i % 5) * 0.14);
                        siphonSizes[i] = 0.65 + (i % 4) * 0.22;
                    }
                    siphonOrbs.instanceMatrix.needsUpdate = true;
                    g.add(siphonOrbs);

                    const ringGeo = new THREE.RingGeometry(0.38, 0.56, 36);
                    const ringMat = new THREE.MeshBasicMaterial({
                        color: 0xe8fbff,
                        transparent: true,
                        opacity: 0,
                        side: THREE.DoubleSide,
                        forceSinglePass: true,
                        depthWrite: false,
                        blending: THREE.AdditiveBlending,
                    });
                    departRing = new THREE.Mesh(ringGeo, ringMat);
                    departRing.rotation.x = -Math.PI / 2;
                    departRing.renderOrder = 4;
                    g.add(departRing);

                    geos.push(orbGeo, ringGeo);
                    mats.push(siphonMat, ringMat);
                }
            });
            object = built.group;
            if (weathered) {
                warmLight = {
                    getX: () => object.position.x,
                    getY: () => object.position.y + 2.15,
                    getZ: () => object.position.z,
                    color: 0xeefaff,
                    distance: 7.5,
                    getIntensity: () => absorbLightIntensity,
                };
            }
            let wasUnder = false;
            let chimeCooldown = 0;
            let absorbTimer = -1;
            const invWorld = new THREE.Matrix4();
            const localPlayer = new THREE.Vector3();
            const siphonSourceLocal = new THREE.Vector3();
            const moonWorld = new THREE.Vector3();
            const orbDummy = new THREE.Object3D();

            update = (dt, _t, _tide, _cfg, playerPos) => {
                if (chimeCooldown > 0) chimeCooldown = Math.max(0, chimeCooldown - dt);
                const under =
                    Math.hypot(object.position.x - playerPos.x, object.position.z - playerPos.z) <
                    1.15 * object.scale.x;
                if (under && !wasUnder) {
                    const drainedWalk = weathered && Boolean(ctx?.hasWaterWalk());
                    const raisedTide = weathered && Boolean(ctx && !ctx.isHighTide());
                    if ((drainedWalk || raisedTide) && ctx) {
                        const hasMoon = Boolean(ctx.getMoonWorldPosition?.(moonWorld));
                        if (drainedWalk) ctx.revokeWaterWalk(raisedTide);
                        if (raisedTide) {
                            ctx.toggleTide();
                            ctx.showToast(
                                drainedWalk
                                    ? 'The dark torii absorbs your blessing and summons high tide'
                                    : 'The dark torii summons the high tide',
                                { priority: 'high', clearOnZoneChange: true },
                            );
                        }
                        ctx.playWindChime(0.28, 3);
                        chimeCooldown = 3.0;
                        absorbTimer = 0;
                        object.updateMatrixWorld();
                        invWorld.copy(object.matrixWorld).invert();
                        localPlayer.copy(hasMoon ? moonWorld : playerPos).applyMatrix4(invWorld);
                        siphonSourceLocal.copy(localPlayer);
                        for (let i = 0; i < SIPHON_COUNT; i++) {
                            const ang = (i / SIPHON_COUNT) * Math.PI * 2;
                            const rad = 0.24 + (i % 4) * 0.11;
                            siphonStarts[i * 3] = localPlayer.x + Math.cos(ang) * rad;
                            siphonStarts[i * 3 + 1] = localPlayer.y + 0.18 + (i % 6) * 0.16;
                            siphonStarts[i * 3 + 2] = localPlayer.z + Math.sin(ang) * rad;
                            siphonEnds[i * 3] = (i / (SIPHON_COUNT - 1) - 0.5) * 2.15;
                            siphonEnds[i * 3 + 1] = 2.15 + (i % 3) * 0.28;
                            siphonEnds[i * 3 + 2] = 0;
                        }
                    } else if (chimeCooldown <= 0) {
                        chimeCooldown = 3.0;
                        ctx?.playWindChime(0.18, 2);
                    }
                }
                wasUnder = under;

                if (weathered) {
                    if (absorbTimer >= 0) {
                        absorbTimer += dt;
                        // Stay dark while particles fly from player; glow right when they reach the gate
                        let boost = 0;
                        if (absorbTimer >= GLOW_START) {
                            const receive = Math.min(
                                1,
                                (absorbTimer - GLOW_START) / (ABSORB_DURATION - GLOW_START),
                            );
                            const riseT = Math.min(1, receive / 0.22);
                            const rise = riseT * riseT * (3 - 2 * riseT);
                            const fade =
                                receive <= 0.22
                                    ? 1
                                    : Math.pow(Math.max(0, 1 - (receive - 0.22) / 0.78), 1.4);
                            boost = rise * fade;
                        }
                        mainMatRef.emissiveIntensity = boost * 1.25;
                        capMatRef.emissiveIntensity = boost * 1.45;
                        absorbLightIntensity = boost * 5.6;

                        if (siphonOrbs && siphonMat) {
                            if (departRing) {
                                const ringT = Math.min(1, absorbTimer / 0.65);
                                departRing.position.set(
                                    siphonSourceLocal.x,
                                    siphonSourceLocal.y + 0.08 + ringT * 0.35,
                                    siphonSourceLocal.z,
                                );
                                departRing.scale.setScalar(1.35 - ringT * 0.95);
                                departRing.material.opacity = Math.sin(ringT * Math.PI) * 0.85;
                            }

                            let anyVisible = false;
                            for (let i = 0; i < SIPHON_COUNT; i++) {
                                const delay = siphonDelays[i]!;
                                if (absorbTimer < delay) {
                                    const ang = (i / SIPHON_COUNT) * Math.PI * 2;
                                    const rad = 0.24 + (i % 4) * 0.11;
                                    siphonStarts[i * 3] = siphonSourceLocal.x + Math.cos(ang) * rad;
                                    siphonStarts[i * 3 + 1] = siphonSourceLocal.y + 0.18 + (i % 6) * 0.16;
                                    siphonStarts[i * 3 + 2] = siphonSourceLocal.z + Math.sin(ang) * rad;
                                    orbDummy.scale.setScalar(0);
                                    orbDummy.updateMatrix();
                                    siphonOrbs.setMatrixAt(i, orbDummy.matrix);
                                    continue;
                                }
                                const p = (absorbTimer - delay) / PARTICLE_TRAVEL;
                                if (p >= 1) {
                                    orbDummy.scale.setScalar(0);
                                    orbDummy.updateMatrix();
                                    siphonOrbs.setMatrixAt(i, orbDummy.matrix);
                                    continue;
                                }
                                anyVisible = true;
                                const e = p * p * (3 - 2 * p);
                                const swirl = Math.sin(p * Math.PI) * siphonArc[i]!;
                                const sx = siphonStarts[i * 3]!;
                                const sy = siphonStarts[i * 3 + 1]!;
                                const sz = siphonStarts[i * 3 + 2]!;
                                const ex = siphonEnds[i * 3]!;
                                const ey = siphonEnds[i * 3 + 1]!;
                                const ez = siphonEnds[i * 3 + 2]!;
                                orbDummy.position.set(
                                    THREE.MathUtils.lerp(sx, ex, e) + Math.cos(p * 6 + i) * swirl * 0.38,
                                    THREE.MathUtils.lerp(sy, ey, e) + Math.sin(p * Math.PI) * 0.42,
                                    THREE.MathUtils.lerp(sz, ez, e) + Math.sin(p * 6 + i) * swirl * 0.38,
                                );
                                const sc = siphonSizes[i]! * Math.sin(p * Math.PI);
                                orbDummy.scale.setScalar(sc);
                                orbDummy.updateMatrix();
                                siphonOrbs.setMatrixAt(i, orbDummy.matrix);
                            }
                            siphonOrbs.instanceMatrix.needsUpdate = true;
                            siphonMat.opacity = anyVisible ? 0.92 : 0;
                        }
                        if (absorbTimer >= ABSORB_DURATION) {
                            absorbTimer = -1;
                            mainMatRef.emissiveIntensity = 0;
                            capMatRef.emissiveIntensity = 0;
                            absorbLightIntensity = 0;
                            if (siphonMat) siphonMat.opacity = 0;
                            if (departRing) departRing.material.opacity = 0;
                        }
                    } else {
                        mainMatRef.emissiveIntensity = 0;
                        capMatRef.emissiveIntensity = 0;
                        absorbLightIntensity = 0;
                    }
                }
            };
            dispose = built.dispose;
            break;
        }
        case 'shrine': {
            const shrineVariant = (variant as ForestShrineVariant) || 'Timber';
            const useOwnLight = !ctx?.batchStaticFoliage?.();
            const shrine = new ForestShrine({ variant: shrineVariant, seed: idSeed * 1.7, useOwnLight });
            shrineCtrl = shrine;
            object = shrine.group;
            warmLight = {
                getX: () => object.position.x,
                getY: () => object.position.y + 0.85,
                getZ: () => object.position.z + 0.32,
                color: 0xffbe66,
                distance: 7.0,
                getIntensity: () => shrine.getLightIntensity(),
            };
            update = (dt, t, _tide, cfg) => shrine.update(dt, t, cfg.lanternBoost);
            dispose = () => shrine.dispose();
            break;
        }
        case 'saltShrine': {
            const saltVariant: SaltShrineVariant = variant === 'Starlight' ? 'Starlight' : 'Alabaster';
            const useOwnLight = !ctx?.batchStaticFoliage?.();
            const shrine = new SaltShrine({ variant: saltVariant, seed: idSeed * 1.7, useOwnLight });
            shrineCtrl = shrine;
            object = shrine.group;
            warmLight = {
                getX: () => object.position.x,
                getY: () => object.position.y + 1.48,
                getZ: () => object.position.z + 0.25,
                color: saltVariant === 'Starlight' ? 0x9ecaff : 0xffe4aa,
                distance: 7.5,
                getIntensity: () => shrine.getLightIntensity(),
            };
            update = (dt, t, _tide, cfg) => shrine.update(dt, t, cfg.lanternBoost);
            dispose = () => shrine.dispose();
            break;
        }
        case 'pavilion': {
            const pavilion = new TeaPavilion({ x: 0, z: 0, baseY: 0 });
            pavilionCtrl = pavilion;
            object = pavilion.group;
            update = (dt, t) => {
                const zId = options?.lanternZoneId;
                const unlocked =
                    zId === 'sunken_schoolyard'
                        ? Boolean(ctx?.hasValleyTeleport?.())
                        : zId === 'glass_flats_basin'
                          ? Boolean(ctx?.hasGlassTeleport?.())
                          : Boolean(ctx?.hasCoralTeleport?.());
                pavilion.update(dt, t, unlocked);
            };
            dispose = () => pavilion.dispose();
            break;
        }
        case 'pier': {
            const pier = new WoodenPier({
                startX: 0,
                startZ: 0,
                angle: 0,
                length: 5.5,
                halfWidth: 0.9,
                startY: 0.1,
                endY: 0.1,
                archHeight: 0.12,
            });
            object = pier.group;
            defaultY = surfaceY;
            dispose = () => pier.dispose();
            break;
        }
        case 'crane': {
            const crane = new Crane({ x, z, groundY: spec.y ?? groundY, rotationY: spec.rotationY ?? 0.75 });
            craneCtrl = crane;
            object = crane.group;
            update = (dt, t) => crane.update(dt, t);
            dispose = () => crane.dispose();
            break;
        }
        case 'koi': {
            const preset = (variant && KOI_PRESETS[variant]) || KOI_PRESETS['Mixed (4)']!;
            const koi = new KoiSchool({ centerX: 0, centerZ: 0, ...preset });
            koiCtrl = koi;
            object = koi.group;
            defaultY = 0;
            update = (dt, t, tideY) => koi.update(dt, t, tideY);
            dispose = () => koi.dispose();
            break;
        }
        case 'jellyfish': {
            const preset = (variant && JELLY_PRESETS[variant]) || JELLY_PRESETS.Teal!;
            const preScale = spec.scale ?? 1;
            const scaleBoost = Math.max(0.75, Math.sqrt(preScale));
            const jelly = new BellJellyfish({
                id: `placed_jelly_${idSeed}`,
                x,
                y: spec.y,
                z,
                radius: 1.05 * preScale,
                jumpDistance: preset.jumpDistance * scaleBoost,
                peakHeight: preset.peakHeight * scaleBoost,
                color: preset.color,
                emissive: preset.emissive,
            });
            jellyCtrl = jelly;
            object = jelly.group;
            defaultY = surfaceY;
            update = (dt, t, tideY) => jelly.update(dt, t, tideY);
            dispose = () => jelly.dispose();
            break;
        }
        case 'minnows': {
            const minnows = new CurrentMinnows({
                waypoints: [
                    [-2.5, -1.5],
                    [2.5, -1.5],
                    [2.5, 1.5],
                    [-2.5, 1.5],
                ],
                count: 24,
                streamWidth: 1.4,
            });
            minnowCtrl = minnows;
            object = minnows.group;
            defaultY = 0;
            const localPlayer = new THREE.Vector3();
            update = (dt, t, tideY, _cfg, playerPos) => {
                const s = spec.scale ?? 1;
                const yaw = scratchEuler.setFromQuaternion(object.quaternion, 'YXZ').y;
                const loc = worldToLocalXZ(x, z, yaw, s, playerPos.x, playerPos.z);
                localPlayer.set(loc.x, playerPos.y, loc.z);
                minnows.update(dt, t, tideY, localPlayer);
            };
            dispose = () => minnows.dispose();
            break;
        }
        case 'resourceSpot': {
            const spotKind = variant === 'Starlight' ? 'starlight' : 'sunmotes';
            resourceSpotMeta = { id: `placed_res_${idSeed}`, kind: spotKind };
            const built = makeSimpleProp((g, geos, mats) => {
                const mat = new THREE.MeshBasicMaterial({
                    color: spotKind === 'starlight' ? 0x5a8eff : 0xffd83b,
                    transparent: true,
                    opacity: 0.92,
                });
                const gemGeo = new THREE.OctahedronGeometry(0.22, 0);
                const ringGeo = new THREE.TorusGeometry(0.36, 0.032, 8, 24);
                ringGeo.rotateX(Math.PI / 2);
                geos.push(gemGeo, ringGeo);
                mats.push(mat);
                const gem = new THREE.Mesh(gemGeo, mat);
                gem.position.y = 0.58;
                const ring = new THREE.Mesh(ringGeo, mat);
                ring.position.y = 0.06;
                g.add(gem, ring);
                g.visible = false;
                g.userData.editorOnlyVisual = true;
            });
            object = built.group;
            dispose = built.dispose;
            break;
        }
        case 'ukulele': {
            instrumentMeta = 'ukulele';
            const uke = buildSunStarUkulele();
            const g = new THREE.Group();
            const spinPivot = new THREE.Group();
            spinPivot.position.y = 0.72;
            uke.group.rotation.set(0.18, 0, -0.32);
            uke.group.scale.setScalar(1.32);
            spinPivot.add(uke.group);
            g.add(spinPivot);

            const ringGeo = new THREE.TorusGeometry(0.42, 0.018, 8, 28);
            ringGeo.rotateX(Math.PI / 2);
            const ringMat = new THREE.MeshBasicMaterial({
                color: 0xffd83b,
                transparent: true,
                opacity: 0.52,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.position.y = 0.08;
            g.add(ring);

            const moteGeo = new THREE.OctahedronGeometry(0.042, 0);
            const sunMoteMat = new THREE.MeshBasicMaterial({ color: 0xffd83b });
            const starMoteMat = new THREE.MeshBasicMaterial({ color: 0x5a8eff });
            const motes: THREE.Mesh[] = [];
            for (let m = 0; m < 4; m++) {
                const mote = new THREE.Mesh(moteGeo, m % 2 === 0 ? sunMoteMat : starMoteMat);
                g.add(mote);
                motes.push(mote);
            }

            object = g;
            update = (_dt, t) => {
                const collected = Boolean(ctx?.hasInstrument?.('ukulele'));
                g.visible = !collected || Boolean(ctx?.isEditorActive?.());
                if (!g.visible) return;
                spinPivot.position.y = 0.72 + Math.sin(t * 2.1 + idSeed) * 0.08;
                spinPivot.rotation.y = t * 0.85 + idSeed;
                ring.scale.setScalar(0.95 + Math.sin(t * 2.8) * 0.08);
                for (let m = 0; m < motes.length; m++) {
                    const a = t * 1.9 + (m * Math.PI) / 2;
                    const r = 0.44;
                    motes[m]!.position.set(
                        Math.cos(a) * r,
                        0.68 + Math.sin(t * 2.6 + m * 1.4) * 0.16,
                        Math.sin(a) * r,
                    );
                    motes[m]!.rotation.y = a * 2;
                }
            };
            dispose = () => {
                uke.dispose();
                ringGeo.dispose();
                ringMat.dispose();
                moteGeo.dispose();
                sunMoteMat.dispose();
                starMoteMat.dispose();
            };
            break;
        }

        case 'wispSpot': {
            const wispVariant: 'Soul' | 'Ember' = variant === 'Ember' ? 'Ember' : 'Soul';
            wispSpotMeta = { id: `placed_wisp_${idSeed}`, variant: wispVariant };
            const built = makeSimpleProp((g, geos, mats) => {
                const mat = new THREE.MeshBasicMaterial({
                    color: wispVariant === 'Ember' ? 0x64ffe4 : 0x3be0c4,
                    transparent: true,
                    opacity: 0.9,
                });
                // Teardrop soul flame marker + ground ring (visible only in Scene Editor)
                const profile = [
                    new THREE.Vector2(0.0, 0.0),
                    new THREE.Vector2(0.11, 0.04),
                    new THREE.Vector2(0.14, 0.14),
                    new THREE.Vector2(0.09, 0.28),
                    new THREE.Vector2(0.03, 0.42),
                    new THREE.Vector2(0.0, 0.5),
                ];
                const flameGeo = new THREE.LatheGeometry(profile, 10);
                const ringGeo = new THREE.TorusGeometry(0.34, 0.028, 8, 24);
                ringGeo.rotateX(Math.PI / 2);
                geos.push(flameGeo, ringGeo);
                mats.push(mat);

                const flame = new THREE.Mesh(flameGeo, mat);
                flame.position.y = 0.48;
                const ring = new THREE.Mesh(ringGeo, mat);
                ring.position.y = 0.06;
                g.add(flame, ring);
                g.visible = false;
                g.userData.editorOnlyVisual = true;
            });
            object = built.group;
            dispose = built.dispose;
            break;
        }
        case 'mirrorLantern': {
            const lanternId = `placed_mirror_lantern_${idSeed}`;
            const lanternZoneId = options?.lanternZoneId;
            let lit = lanternZoneId && ctx
                ? ctx.isLanternLit(lanternZoneId, lanternId)
                : variant === 'Lit';
            const useOwnLight = !ctx?.batchStaticFoliage?.();
            const lantern = new MirrorLantern({
                id: lanternId,
                x,
                z,
                groundY,
                initialLit: lit,
                useOwnLight,
            });
            lanternCtrl = {
                id: lanternId,
                isLit: () => (lanternZoneId && ctx ? ctx.isLanternLit(lanternZoneId, lanternId) : lit),
                toggle: () => {
                    if (lanternZoneId && ctx) {
                        lit = ctx.toggleLantern(lanternZoneId, lanternId);
                        return lit;
                    }
                    lit = !lit;
                    return lit;
                },
            };
            object = lantern.group;
            defaultY = groundY - 0.05;
            warmLight = {
                getX: () => object.position.x,
                getY: () => object.position.y + 1.12,
                getZ: () => object.position.z,
                color: 0x88f5e8,
                distance: 7.8,
                getIntensity: () => lantern.getLightIntensity(),
            };
            update = (dt, t) => lantern.update(dt, t, lanternCtrl!.isLit());
            dispose = () => lantern.dispose();
            break;
        }
        case 'tidepoolMirror': {
            const mirror = new TidepoolMirror({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            tidepoolCtrl = mirror;
            object = mirror.group;
            defaultY = groundY - 0.04;
            update = (dt, t) => mirror.update(dt, t);
            dispose = () => mirror.dispose();
            break;
        }
        case 'mirageBridge': {
            const bridgeLen = variant?.includes('(12m)') ? 12.0 : 8.0;
            const reqTide = variant?.startsWith('Low') ? 'low' : 'high';
            const bridge = new MirageBridge({
                length: bridgeLen,
                requiredTide: reqTide,
            });
            mirageCtrl = bridge;
            object = bridge.group;
            defaultY = surfaceY - 0.02;
            update = (dt, t) => {
                const tideAligned = ctx
                    ? (bridge.requiredTide === 'high') === ctx.isHighTide()
                    : true;
                const hasNear =
                    options?.hasAnyLanternNear?.(object.position.x, object.position.z, 18) ?? false;
                const nearLit =
                    !hasNear ||
                    Boolean(options?.isLanternLitNear?.(object.position.x, object.position.z, 18));
                bridge.update(
                    dt,
                    t,
                    tideAligned && nearLit,
                    Boolean(ctx?.isStillMirrorActive?.()),
                );
            };
            dispose = () => bridge.dispose();
            break;
        }
        case 'crystalSpire': {
            const spireVariant: CrystalSpireVariant = variant === 'Arch' ? 'Arch' : 'Cluster';
            crystalArchMeta = spireVariant === 'Arch';
            crystalClusterMeta = spireVariant === 'Cluster';
            const spire = buildCrystalSpire({ variant: spireVariant, seed: idSeed });
            object = spire.group;
            dispose = () => spire.dispose();
            break;
        }
        case 'zenithAltar': {
            const altar = new ZenithAltar({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            zenithCtrl = altar;
            object = altar.group;
            defaultY = groundY - 0.04;
            update = (dt, t) => {
                const prog = ctx?.getGlassLanternProgress?.();
                const unlocked = Boolean(prog && prog.total > 0 && prog.lit >= prog.total);
                const collected = Boolean(ctx?.hasLunarShard?.());
                altar.update(dt, t, { unlocked, collected });
            };
            dispose = () => altar.dispose();
            break;
        }
        case 'glassKalimba': {
            const instId: InstrumentId = 'glassKalimba';
            instrumentMeta = instId;
            const kalimba = new GlassKalimba({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            object = kalimba.group;
            update = (dt, t) => {
                const collected = Boolean(ctx?.hasInstrument?.(instId));
                object.visible = !collected || Boolean(ctx?.isEditorActive?.());
                kalimba.update(dt, t, collected);
            };
            dispose = () => kalimba.dispose();
            break;
        }
        case 'scryingCrystal': {
            const crystal = new ScryingCrystal({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            let lastTex: THREE.Texture | null = null;
            scryingCtrl = { id: `placed_scrying_${idSeed}`, crystal };
            object = crystal.group;
            defaultY = groundY - 0.04;
            update = (dt, t) => {
                const st = ctx?.getScryingState?.();
                const tex = st?.texture ?? null;
                if (tex !== lastTex) {
                    lastTex = tex;
                    crystal.setScreenTexture(tex);
                }
                crystal.update(dt, t, Boolean(st?.active));
            };
            dispose = () => crystal.dispose();
            break;
        }
        case 'mirrorGate': {
            const gate = new MirrorGate({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            mirrorGateCtrl = gate;
            object = gate.group;
            defaultY = groundY - 0.04;
            dispose = () => gate.dispose();
            break;
        }
        case 'saltFlora': {
            const floraVariant: SaltFloraVariant =
                variant === 'SaltTuft'
                    ? 'SaltTuft'
                    : variant === 'SeaGlass'
                      ? 'SeaGlass'
                      : 'CrystalReeds';
            const flora = buildSaltFlora({ variant: floraVariant, seed: idSeed });
            object = flora.group;
            if (flora.update) {
                const floraUpdate = flora.update;
                update = (dt, t) => floraUpdate(dt, t);
            }
            dispose = () => flora.dispose();
            break;
        }
        case 'prismPad': {
            const pad = new PrismPad({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            prismCtrl = pad;
            object = pad.group;
            defaultY = surfaceY;
            update = (dt, t, tideY) => pad.update(dt, t, tideY);
            dispose = () => pad.dispose();
            break;
        }
        case 'desertPlatform': {
            const pVariant: DesertPlatformVariant =
                variant === 'StepTerrace' ||
                variant === 'TimberDeck' ||
                variant === 'CornerBalcony' ||
                variant === 'CantileverSpan'
                    ? variant
                    : 'CliffLedge';
            const platform = buildDesertPlatform({ variant: pVariant, seed: idSeed });
            desertPlatformCtrl = { ctrl: platform, variant: pVariant };
            object = platform.group;
            dispose = () => platform.dispose();
            break;
        }
        case 'desertDecor': {
            const dVariant: DesertDecorVariant =
                variant === 'SandstoneArch' || variant === 'SunDialPillar' || variant === 'ClayVessels'
                    ? variant
                    : 'StoneCairn';
            const decor = buildDesertDecor({ variant: dVariant, seed: idSeed });
            desertDecorVariant = dVariant;
            object = decor.group;
            dispose = () => decor.dispose();
            break;
        }
        case 'desertFlora': {
            const fVariant: DesertFloraVariant =
                variant === 'PricklyPear' || variant === 'Agave' || variant === 'DryScrub'
                    ? variant
                    : 'Saguaro';
            const flora = buildDesertFlora({ variant: fVariant, seed: idSeed });
            desertFloraVariant = fVariant;
            object = flora.group;
            if (flora.update) {
                const floraUpdate = flora.update;
                update = (dt, t) => floraUpdate(dt, t);
            }
            dispose = () => flora.dispose();
            break;
        }
        case 'paperBoat': {
            const bVariant: PaperBoatVariant =
                variant === 'Starlight' || variant === 'Blush' ? variant : 'Parchment';
            const specialOnly = Boolean(spec.specialOnly);
            const boat = new PaperBoat({ variant: bVariant, special: specialOnly });
            const boatId = `placed_paper_boat_${idSeed}`;
            paperBoatCtrl = { id: boatId, boat };
            object = boat.group;
            defaultY = Math.max(groundY, HIGH_TIDE_Y - 0.02);
            object.userData.boatMessage = spec.message ?? '';
            object.userData.specialBoatOnly = specialOnly;
            object.userData.specialBoatId = boatId;
            object.userData.baseY = spec.y ?? defaultY;
            if (specialOnly && !ctx?.isSpecialBoatPlayer?.() && !ctx?.isEditorActive?.()) {
                object.visible = false;
            }
            update = (dt, t, tideY) => boat.update(dt, t, tideY);
            dispose = () => boat.dispose();
            break;
        }
        case 'watchtowerBell': {
            const bell = new WatchtowerBell({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            watchtowerCtrl = bell;
            object = bell.group;
            update = (dt, t) => {
                const zId = options?.lanternZoneId;
                const unlocked = zId && ctx?.isValleyBellUnlocked ? ctx.isValleyBellUnlocked(zId) : true;
                bell.update(dt, t, unlocked);
            };
            dispose = () => bell.dispose();
            break;
        }
        case 'bambooSpringArch': {
            const arch = new BambooSpringArch();
            bambooArchCtrl = arch;
            object = arch.group;
            update = (dt, t) => arch.update(dt, t);
            dispose = () => arch.dispose();
            break;
        }
        case 'sunkenFarmhouse': {
            const fVariant: SunkenFarmhouseVariant = variant === 'longhouse' ? 'longhouse' : 'cottage';
            const house = new SunkenFarmhouse({ variant: fVariant });
            farmhouseCtrl = house;
            object = house.group;
            dispose = () => house.dispose();
            break;
        }
        case 'valleyLantern': {
            const lanternId = `valley_lantern_${idSeed}`;
            const startLit = variant === 'Lit';
            const lantern = new ValleyLantern({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            valleyLanternCtrl = { id: lanternId, lantern };
            object = lantern.group;
            update = (dt, t) => {
                const zId = options?.lanternZoneId;
                const isLit = ctx && zId ? ctx.isLanternLit(zId, lanternId) : startLit;
                lantern.update(dt, t, isLit);
            };
            dispose = () => lantern.dispose();
            break;
        }
        case 'valleyBasin': {
            const basin = new ValleyBasin({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            valleyBasinCtrl = basin;
            object = basin.group;
            warmLight = {
                getX: () => object.position.x,
                getY: () => object.position.y + 0.92,
                getZ: () => object.position.z,
                color: 0x6eead8,
                distance: 6.2,
                getIntensity: () => basin.getLightIntensity(),
            };
            update = (dt, t) => basin.update(t, dt);
            dispose = () => basin.dispose();
            break;
        }
        case 'valleyShrine': {
            const shrine = new ValleyShrine({
                useOwnLight: !ctx?.batchStaticFoliage?.(),
            });
            valleyShrineCtrl = shrine;
            object = shrine.group;
            update = (dt, t) => shrine.update(dt, t, false);
            dispose = () => shrine.dispose();
            break;
        }
        case 'valleyDecor': {
            if (variant === 'RuralBusStop') {
                valleyDecorVariant = 'RuralBusStop';
                const prop = new RuralBusStop();
                object = prop.group;
                dispose = () => prop.dispose();
            } else if (variant === 'UtilityPole') {
                valleyDecorVariant = 'UtilityPole';
                const prop = new UtilityPole();
                object = prop.group;
                dispose = () => prop.dispose();
            } else if (variant === 'StoneCulvert') {
                valleyDecorVariant = 'StoneCulvert';
                const prop = new StoneCulvert();
                object = prop.group;
                dispose = () => prop.dispose();
            } else if (variant === 'TimberSluice') {
                valleyDecorVariant = 'TimberSluice';
                const prop = new TimberSluice();
                object = prop.group;
                update = (dt) => prop.update(dt, ctx?.getTideLevel?.() === 'deep' ? 1.15 : 0.0);
                dispose = () => prop.dispose();
            } else {
                valleyDecorVariant = 'DriftingSatchel';
                const prop = new DriftingSatchel();
                object = prop.group;
                defaultY = Math.max(groundY, HIGH_TIDE_Y - 0.04);
                const isOpenShallowsSatchel = options?.lanternZoneId === 'openShallows';
                const isSatchelVisible = (): boolean =>
                    !isOpenShallowsSatchel ||
                    Boolean(ctx?.isEditorActive?.()) ||
                    ctx?.getMoonLevel?.() === 3;
                object.visible = isSatchelVisible();
                update = (_dt, t) => {
                    const nextVis = isSatchelVisible();
                    if (object.visible !== nextVis) object.visible = nextVis;
                    if (nextVis) prop.update(t);
                };
                dispose = () => prop.dispose();
            }
            break;
        }
        case 'valleyArtifact': {
            const aVariant: ValleyArtifactVariant =
                variant === 'rainCharm' ||
                variant === 'chalkSlate' ||
                variant === 'pocketWatch' ||
                variant === 'pocketConsole'
                    ? variant
                    : 'riceBowl';
            const art = new ValleyArtifact(aVariant);
            valleyArtifactCtrl = { id: `valley_artifact_${aVariant}`, variant: aVariant, artifact: art };
            object = art.group;
            update = (dt, t) => art.update(dt, t);
            dispose = () => art.dispose();
            break;
        }
        case 'valleyFlora': {
            const vfVariant: ValleyFloraVariant =
                variant === 'CedarTree' || variant === 'BambooCluster' || variant === 'OrchardBlossom'
                    ? variant
                    : 'PaddyReeds';
            valleyFloraVariant = vfVariant;
            const flora = new ValleyFlora({ variant: vfVariant, seed: idSeed });
            object = flora.group;
            update = (_dt, t) => flora.update(t);
            dispose = () => flora.dispose();
            break;
        }
        case 'placeholderValleyIsland': {
            const viVariant: ValleyIslandVariant =
                variant === 'ridge' || variant === 'watchtowerRidge' ? variant : 'terraced';
            const island = new PlaceholderValleyIsland({ variant: viVariant, seed: idSeed });
            object = island.group;
            defaultY = HIGH_TIDE_Y - 0.15;
            dispose = () => island.dispose();
            break;
        }
    }

    const finalY = spec.y ?? defaultY;
    object.position.set(x, finalY, z);
    if (spec.rotation && spec.rotation.length >= 3) {
        object.rotation.set(spec.rotation[0], spec.rotation[1], spec.rotation[2]);
    } else if (spec.rotationY !== undefined) object.rotation.y = spec.rotationY;
    if (spec.scale !== undefined) object.scale.setScalar(spec.scale);

    const s = spec.scale ?? 1;
    const yaw = new THREE.Euler().setFromQuaternion(object.quaternion, 'YXZ').y;
    const colliders: WalkableCollider[] = [];
    const interactables: Interactable[] = [];
    let steppingStone: SteppingStoneSpec | undefined;
    let getClimbSurfaceHeight: PlacedPropInstance['getClimbSurfaceHeight'];
    let checkJumpPad: PlacedPropInstance['checkJumpPad'];
    let sampleCurrent: PlacedPropInstance['sampleCurrent'];
    let isRaycastable = false;

    if (benchMeta) {
        colliders.push({ x, z, r: 0.45 * s, topY: finalY + 0.38 * s });
        if (ctx) {
            interactables.push({
                id: `placed_bench_${idSeed}`,
                x,
                z,
                radius: 1.65,
                cooldown: 0.6,
                getLabel: () => (ctx.isPlayerSitting() ? 'Stand up' : 'Sit on bench'),
                action: () => {
                    ctx.toggleSit({
                        x: object.position.x,
                        y: object.position.y + 0.16 * object.scale.y,
                        z: object.position.z,
                        facing:
                            new THREE.Euler().setFromQuaternion(object.quaternion, 'YXZ').y +
                            Math.PI / 2,
                        onPier: false,
                    });
                },
            });
        }
    }

    if (lanternCtrl) {
        colliders.push({ x, z, r: 0.42 * s, topY: finalY + 1.45 * s });
        if (ctx) {
            const ctrl = lanternCtrl;
            interactables.push({
                id: ctrl.id,
                x,
                z,
                radius: 2.05 * Math.max(0.85, s),
                cooldown: 0.8,
                getLabel: () => (ctrl.isLit() ? 'Dim stone lantern' : 'Light stone lantern'),
                action: () => {
                    const isNowLit = ctrl.toggle();
                    ctx.playLanternTone(isNowLit, object.position.x, object.position.z);
                    options?.onLanternToggled?.(ctrl.id, isNowLit);
                },
            });
        }
    }

    let boulderInfo: WaterBoulder | undefined;
    if (boulderMeta) {
        const meta = boulderMeta;
        const climbR = meta.r * 0.92 * s + 0.25;
        const topY = finalY + meta.r * meta.sy * 1.38 * s;
        const bottomY =
            finalY > groundY + 0.85 ? finalY - meta.r * meta.sy * 0.58 * s : undefined;
        boulderInfo = { x, z, r: climbR, groundY, topY };
        colliders.push({
            x,
            z,
            r: climbR,
            topY,
            bottomY,
        });
        isRaycastable = true;
        getClimbSurfaceHeight = (px, pz, playerY) => {
            if (Math.hypot(px - x, pz - z) > climbR) return null;
            if (playerY !== undefined && playerY < topY - 0.12) return null;
            return topY;
        };
    }

    if (pebblesMeta && ctx) {
        interactables.push({
            id: `placed_pebbles_${idSeed}`,
            x,
            z,
            radius: 1.95,
            cooldown: 2.2,
            isAvailable: () => ctx.canSkipStoneAt?.(x, z) ?? true,
            getLabel: () => 'Skip flat stone',
            action: () => ctx.launchSkippedStone(x, z),
        });
    }

    if (steppingMeta) {
        steppingStone = {
            x,
            z,
            rx: 0.62 * s,
            rz: 0.48 * s,
            rot: yaw + 0.2,
            topY: finalY + 0.12 * s,
            type: steppingMeta,
            color: 0xb4afa2,
            seed: idSeed * 1.3,
        };
    }

    if (willowMeta) {
        colliders.push({ x, z, r: 0.62 * willowMeta.scale * s, topY: finalY + 3.2 * s });
    }

    if (pineMeta) {
        colliders.push({
            x,
            z,
            r: 0.52 * pineMeta.scale * s,
            topY: finalY + 3.1 * pineMeta.scale * s,
        });
    }

    if (palmMeta) {
        colliders.push({
            x,
            z,
            r: 0.36 * s,
            topY: finalY + palmMeta.height * s,
        });
    }

    if (treeTrunkMeta) {
        colliders.push({
            x,
            z,
            r: treeTrunkMeta.r * s,
            topY: finalY + treeTrunkMeta.topY * s,
        });
    }

    if (mooringPairMeta !== undefined) {
        const offsets = mooringPairMeta ? [-0.36, 0.36] : [0];
        for (const ox of offsets) {
            const pos = localToWorldXZ(x, z, yaw, s, ox, 0);
            colliders.push({ x: pos.x, z: pos.z, r: 0.34 * s, topY: finalY + 1.15 * s });
        }
    }

    if (toriiMeta) {
        for (const ox of [-1.05, 1.05]) {
            const pos = localToWorldXZ(x, z, yaw, s, ox, 0);
            colliders.push({ x: pos.x, z: pos.z, r: 0.36 * s, topY: finalY + 2.95 * s });
        }
    }

    if (shrineCtrl) {
        const shrine = shrineCtrl;
        const isSaltShrine = spec.type === 'saltShrine';
        const shrineKind = isSaltShrine ? ('salt' as const) : ('forest' as const);
        colliders.push({ x, z, r: 0.92 * s, topY: finalY + 2.15 * s });
        if (ctx) {
            const front = localToWorldXZ(x, z, yaw, s, 0, 0.85);
            interactables.push({
                id: `placed_shrine_${idSeed}`,
                x: front.x,
                z: front.z,
                radius: 2.0 * Math.max(0.85, s),
                cooldown: 2.0,
                getLabel: () => (isSaltShrine ? 'Pray at Salt Shrine' : 'Pray at Forest Shrine'),
                action: () => {
                    shrine.pray();
                    ctx.playWindChime(0.24, 2, x, z);
                    ctx.playShrinePrayer?.(x, z);
                    if (ctx.openShrineModal) {
                        ctx.openShrineModal({ x, y: finalY, z }, shrineKind);
                    } else {
                        ctx.showToast('A warm stillness settles around the shrine');
                    }
                },
            });
        }
    }

    if (pavilionCtrl) {
        const pav = pavilionCtrl;
        isRaycastable = true;
        for (const ang of PAVILION_COL_ANGLES) {
            const pos = localToWorldXZ(x, z, yaw, s, Math.cos(ang) * 2.02, Math.sin(ang) * 2.02);
            colliders.push({ x: pos.x, z: pos.z, r: 0.28 * s });
        }
        const innerBenchPos = localToWorldXZ(x, z, yaw, s, -0.75, -0.55);
        colliders.push({ x: innerBenchPos.x, z: innerBenchPos.z, r: 0.52 * s });
        const mapPedPos = localToWorldXZ(x, z, yaw, s, 0.88, -0.52);
        colliders.push({ x: mapPedPos.x, z: mapPedPos.z, r: 0.44 * s });
        pavilionAnchor = { x, y: finalY, z, yaw, radius: PAVILION_RADIUS * s };
        getClimbSurfaceHeight = (px, pz) =>
            Math.hypot(px - x, pz - z) <= PAVILION_RADIUS * s ? finalY + 0.03 * s : null;
        if (ctx) {
            const bellPos = localToWorldXZ(x, z, yaw, s, 1.85, 1.65);
            interactables.push({
                id: `placed_pavilion_bell_${idSeed}`,
                x: bellPos.x,
                z: bellPos.z,
                radius: 1.75 * Math.max(0.85, s),
                cooldown: 3.0,
                getLabel: () =>
                    ctx.isHighTide() ? 'Ring wind bell (Lower tide)' : 'Ring wind bell (Raise tide)',
                action: () => {
                    pav.ringBell(4.6, true);
                    ctx.playWindChime(0.32, 3, bellPos.x, bellPos.z);
                    const nowHigh = ctx.toggleTide();
                    ctx.showToast(
                        nowHigh
                            ? 'The tide rises across the shore'
                            : 'The tide recedes, revealing the shore',
                    );
                },
            });
            const sitInteract = localToWorldXZ(x, z, yaw, s, -0.55, -0.25);
            const seatWorld = localToWorldXZ(x, z, yaw, s, -0.72, -0.45);
            interactables.push({
                id: `placed_pavilion_sit_${idSeed}`,
                x: sitInteract.x,
                z: sitInteract.z,
                radius: 1.55 * Math.max(0.85, s),
                cooldown: 0.6,
                getLabel: () => (ctx.isPlayerSitting() ? 'Stand up' : 'Sit in tea pavilion'),
                action: () => {
                    ctx.toggleSit({
                        x: seatWorld.x,
                        y: finalY + 0.16 * s,
                        z: seatWorld.z,
                        facing: yaw + 0.65,
                        onPier: false,
                    });
                },
            });
            const mapInteract = localToWorldXZ(x, z, yaw, s, 0.72, -0.22);
            const isGlassZone = options?.lanternZoneId?.startsWith('glass_flats_') ?? false;
            const isValleyZone = options?.lanternZoneId === 'sunken_schoolyard';
            interactables.push({
                id: `placed_pavilion_map_${idSeed}`,
                x: mapInteract.x,
                z: mapInteract.z,
                radius: 1.55 * Math.max(0.85, s),
                cooldown: 0.6,
                getLabel: () => {
                    if (isValleyZone) {
                        if (ctx.hasValleyTeleport?.()) return 'Open Wayfinder Map';
                        const prog = ctx.getAllValleyLanternProgress?.();
                        if (prog && prog.total > 0 && prog.lit >= prog.total) {
                            return 'Awaken Valley Wayfinder';
                        }
                        return 'Inspect Wayfinder Map';
                    }
                    if (isGlassZone) {
                        if (ctx.hasGlassTeleport?.()) return 'Open Wayfinder Map';
                        const prog = ctx.getGlassLanternProgress?.();
                        if (prog && prog.total > 0 && prog.lit >= prog.total) {
                            return 'Awaken Salt Flats Wayfinder';
                        }
                        return 'Inspect Wayfinder Map';
                    }
                    if (ctx.hasCoralTeleport?.()) return 'Open Wayfinder Map';
                    const prog = ctx.getCoralLanternProgress?.();
                    if (prog && prog.total > 0 && prog.lit >= prog.total) {
                        return 'Awaken Coral Wayfinder';
                    }
                    return 'Inspect Wayfinder Map';
                },
                action: () => {
                    if (isValleyZone) {
                        if (ctx.hasValleyTeleport?.()) {
                            ctx.openTeleportMap?.();
                            return;
                        }
                        const prog = ctx.getAllValleyLanternProgress?.();
                        if (prog && prog.total > 0 && prog.lit >= prog.total) {
                            ctx.unlockValleyTeleport?.();
                            ctx.openTeleportMap?.();
                        } else {
                            const hint = prog ? ` (${prog.lit}/${prog.total})` : '';
                            ctx.showToast(
                                `Light all Sunken Valley lanterns${hint} to awaken this Wayfinder`,
                            );
                        }
                        return;
                    }
                    if (isGlassZone) {
                        if (ctx.hasGlassTeleport?.()) {
                            ctx.openTeleportMap?.();
                            return;
                        }
                        const prog = ctx.getGlassLanternProgress?.();
                        if (prog && prog.total > 0 && prog.lit >= prog.total) {
                            ctx.unlockGlassTeleport?.();
                            ctx.openTeleportMap?.();
                        } else {
                            const hint = prog ? ` (${prog.lit}/${prog.total})` : '';
                            ctx.showToast(
                                `Light all Glass Flats Mirror Lanterns${hint} to awaken this Wayfinder`,
                            );
                        }
                        return;
                    }
                    if (ctx.hasCoralTeleport?.()) {
                        ctx.openTeleportMap?.();
                        return;
                    }
                    const prog = ctx.getCoralLanternProgress?.();
                    if (prog && prog.total > 0 && prog.lit >= prog.total) {
                        ctx.unlockCoralTeleport?.();
                        ctx.openTeleportMap?.();
                    } else {
                        const hint = prog ? ` (${prog.lit}/${prog.total})` : '';
                        ctx.showToast(
                            `Light all Coral Isle lanterns${hint} to awaken this Wayfinder`,
                        );
                    }
                },
            });
        }
    }


    if (craneCtrl && ctx) {
        const crane = craneCtrl;
        interactables.push({
            id: `placed_crane_${idSeed}`,
            x,
            z,
            radius: 2.35,
            cooldown: 3.0,
            getLabel: () => 'Greet white crane',
            action: () => {
                crane.greet(2.6);
                ctx.playDistantBird(0.14);
            },
        });
    }

    if (koiCtrl && ctx) {
        const koi = koiCtrl;
        interactables.push({
            id: `placed_koi_${idSeed}`,
            x,
            z,
            radius: 2.15,
            cooldown: 3.5,
            getLabel: () => 'Feed drifting koi',
            action: () => {
                koi.excite(3.2);
                ctx.spawnRipple(x, z, 0.85);
                ctx.playWaterPlop(1.05, 0.12);
            },
        });
    }

    if (jellyCtrl) {
        const jelly = jellyCtrl;
        isRaycastable = true;
        checkJumpPad = (px, py, pz, facing, tideY) => jelly.tryTrigger(px, py, pz, facing, tideY);
    }

    if (minnowCtrl) {
        const minnows = minnowCtrl;
        const c = Math.cos(yaw);
        const sn = Math.sin(yaw);
        let chimeCooldown = 0;
        const prevUpdate = update;
        update = (dt, t, tideY, cfg, playerPos) => {
            if (chimeCooldown > 0) chimeCooldown = Math.max(0, chimeCooldown - dt);
            prevUpdate?.(dt, t, tideY, cfg, playerPos);
        };
        sampleCurrent = (wx, wz) => {
            const loc = worldToLocalXZ(x, z, yaw, s, wx, wz);
            const sample = minnows.sampleCurrent(loc.x, loc.z);
            if (!sample) return null;
            if (sample.entered && chimeCooldown <= 0) {
                chimeCooldown = 1.4;
                ctx?.playWindChime(0.14, 2);
                ctx?.playWaterPlop(1.35, 0.1);
                ctx?.spawnRipple(wx, wz, 1.0);
            }
            return {
                tangentX: sample.tangentX * c + sample.tangentZ * sn,
                tangentZ: -sample.tangentX * sn + sample.tangentZ * c,
                strength: sample.strength,
                entered: sample.entered,
            };
        };
    }

    let pierMath: PierMath | undefined;
    if (type === 'pier') {
        isRaycastable = true;
        pierMath = createPierGeometryMath({
            startX: x,
            startZ: z,
            angle: -yaw,
            length: 5.5 * s,
            halfWidth: 0.9 * s,
            startY: finalY + 0.1 * s,
            endY: finalY + 0.1 * s,
            archHeight: 0.12 * s,
        });
        if (ctx) {
            const benchU = (5.5 - 0.42) * s;
            const benchPos = pierMath.localToWorld(benchU, 0);
            const seatPos = pierMath.localToWorld((5.5 - 0.52) * s, 0);
            const seatY = pierMath.getDeckY((5.5 - 0.52) * s) + 0.18 * s;
            interactables.push({
                id: `placed_pier_bench_${idSeed}`,
                x: benchPos.x,
                z: benchPos.z,
                radius: 1.65,
                requirePier: true,
                cooldown: 0.6,
                getLabel: () => (ctx.isPlayerSitting() ? 'Stand up' : 'Sit on pier bench'),
                action: () => {
                    ctx.toggleSit({
                        x: seatPos.x,
                        y: seatY,
                        z: seatPos.z,
                        facing: yaw + Math.PI / 2,
                        onPier: true,
                    });
                },
            });
        }
    }


    if (instrumentMeta && ctx) {
        const instId = instrumentMeta;
        const instLabel = INSTRUMENTS[instId]?.label ?? 'Glass Kalimba';
        interactables.push({
            id: `placed_${instId}_${idSeed}`,
            x,
            z,
            radius: 1.85,
            isAvailable: () => !(ctx.hasInstrument?.(instId) ?? false),
            getLabel: () => `Gather ${instLabel}`,
            action: () => {
                ctx.collectInstrument?.(instId);
                object.visible = Boolean(ctx.isEditorActive?.());
            },
        });
    }

    if (tidepoolCtrl) {
        const mirror = tidepoolCtrl;
        colliders.push({ x, z, r: 0.72 * s, topY: finalY + 1.15 * s });
        if (ctx) {
            interactables.push({
                id: `placed_tidepool_mirror_${idSeed}`,
                x,
                z,
                radius: 2.0 * Math.max(0.85, s),
                cooldown: 1.0,
                getLabel: () => 'Touch Tidepool Mirror',
                action: () => {
                    mirror.triggerRecharge();
                    ctx.resetTidewalkCooldown?.(x, z);
                },
            });
        }
    }

    if (mirageCtrl) {
        const bridge = mirageCtrl;
        isRaycastable = true;
        getClimbSurfaceHeight = (px, pz) => bridge.getClimbSurfaceHeight(px, pz);
    }

    if (crystalClusterMeta) {
        colliders.push({ x, z, r: 1.05 * s, topY: finalY + 3.6 * s });
    } else if (crystalArchMeta) {
        for (const side of [-1, 1] as const) {
            const p = localToWorldXZ(x, z, yaw, s, side * 2.35, 0);
            colliders.push({ x: p.x, z: p.z, r: 0.9 * s, topY: finalY + 4.2 * s });
        }
    }

    if (zenithCtrl) {
        const altar = zenithCtrl;
        colliders.push({ x, z, r: 0.72 * s, topY: finalY + 2.2 * s });
        if (ctx) {
            interactables.push({
                id: `placed_zenith_altar_${idSeed}`,
                x,
                z,
                radius: 2.4 * Math.max(0.85, s),
                cooldown: 0.8,
                isAvailable: () => !(ctx.hasLunarShard?.() ?? false),
                getLabel: () => {
                    const prog = ctx.getGlassLanternProgress?.();
                    const unlocked = Boolean(prog && prog.total > 0 && prog.lit >= prog.total);
                    return unlocked ? 'Claim Lunar Shard' : 'Inspect Zenith Altar';
                },
                action: () => {
                    const prog = ctx.getGlassLanternProgress?.();
                    const unlocked = Boolean(prog && prog.total > 0 && prog.lit >= prog.total);
                    if (!unlocked) {
                        const hint = prog ? ` (${prog.lit}/${prog.total})` : '';
                        ctx.showToast(
                            `Light all Glass Flats Mirror Lanterns${hint} to unseal the Zenith Altar`,
                        );
                        return;
                    }
                    altar.triggerCollectBurst();
                    ctx.collectLunarShard?.();
                },
            });
        }
    }

    if (scryingCtrl) {
        const scrying = scryingCtrl;
        colliders.push({ x, z, r: 0.9 * s, topY: finalY + 2.4 * s });
        if (ctx) {
            interactables.push({
                id: scrying.id,
                x,
                z,
                radius: 2.35 * Math.max(0.85, s),
                cooldown: 0.6,
                getLabel: () => 'Gaze into Scrying Crystal',
                action: () => {
                    if (ctx.onScryingCrystalInteract) {
                        ctx.onScryingCrystalInteract(scrying.id);
                    } else {
                        ctx.showToast('Scrying Crystal — room screen sharing coming soon');
                    }
                },
            });
        }
    }

    if (mirrorGateCtrl) {
        const gate = mirrorGateCtrl;
        for (const side of [-1, 1] as const) {
            const p = localToWorldXZ(x, z, yaw, s, side * 2.65, 0);
            colliders.push({ x: p.x, z: p.z, r: 0.78 * s, topY: finalY + 4.2 * s });
        }
        const sealColliders: { r: number }[] = [];
        for (const lx of [-1.05, 0, 1.05] as const) {
            const p = localToWorldXZ(x, z, yaw, s, lx, 0);
            const sealCol = { x: p.x, z: p.z, r: 0.88 * s, topY: finalY + 4.0 * s };
            colliders.push(sealCol);
            sealColliders.push(sealCol);
        }
        if (ctx) {
            interactables.push({
                id: `placed_mirror_gate_${idSeed}`,
                x,
                z,
                radius: 2.6 * Math.max(0.85, s),
                cooldown: 0.8,
                isAvailable: () => {
                    const prog = ctx.getGlassLanternProgress?.();
                    return !Boolean(prog && prog.total > 0 && prog.lit >= prog.total);
                },
                getLabel: () => {
                    const prog = ctx.getGlassLanternProgress?.();
                    const hint = prog ? ` (${prog.lit}/${prog.total} Mirror Lanterns)` : '';
                    return `Mirror Gate${hint}`;
                },
                action: () => {
                    const prog = ctx.getGlassLanternProgress?.();
                    const hint = prog ? ` (${prog.lit}/${prog.total})` : '';
                    ctx.playWindChime(0.18, 2, x, z);
                    ctx.showToast(
                        `Light all Glass Flats Mirror Lanterns${hint} to unseal the Mirror Gate`,
                    );
                },
            });
        }
        update = (dt, t) => {
            const prog = ctx?.getGlassLanternProgress?.();
            const unlocked = Boolean(prog && prog.total > 0 && prog.lit >= prog.total);
            for (const sc of sealColliders) {
                sc.r = unlocked ? 0 : 0.88 * s;
            }
            gate.update(dt, t, unlocked);
        };
    }

    if (prismCtrl) {
        const pad = prismCtrl;
        isRaycastable = true;
        checkJumpPad = (px, py, pz, facing, tideY) => pad.checkTrigger(px, py, pz, facing, tideY);
    }

    if (bambooArchCtrl) {
        const arch = bambooArchCtrl;
        isRaycastable = true;
        let lastLaunchAt = 0;
        const trigR = 1.15 * s;
        const fwdX = Math.sin(yaw);
        const fwdZ = Math.cos(yaw);
        checkJumpPad = (px, py, pz) => {
            const dx = px - x;
            const dz = pz - z;
            if (dx * dx + dz * dz > trigR * trigR) return null;
            if (Math.abs(py - finalY) > 1.35 * s) return null;
            const nowMs = performance.now();
            if (nowMs - lastLaunchAt < 850) return null;
            lastLaunchAt = nowMs;
            arch.triggerLaunch();
            ctx?.playBambooSpring?.(x, z);
            const launchDist = 3.1 * s;
            return {
                targetX: x + fwdX * launchDist,
                targetZ: z + fwdZ * launchDist,
                peakHeight: 2.05 * s,
                duration: 0.88,
            };
        };
    }

    if (watchtowerCtrl) {
        const bell = watchtowerCtrl;
        isRaycastable = true;
        getClimbSurfaceHeight = (px, pz, playerY) => {
            const h = bell.getClimbSurfaceHeight(px, pz);
            if (h === null) return null;
            if (playerY !== undefined && playerY < h - 0.35) return null;
            return h;
        };
        if (ctx) {
            const zId = options?.lanternZoneId;
            const deckMinY = finalY + bell.deckHeight * s - 0.55;
            interactables.push({
                id: `watchtower_bell_${idSeed}`,
                x,
                z,
                radius: 1.85 * s,
                cooldown: 2.0,
                isAvailable: () => (ctx.getPlayerY?.() ?? Infinity) >= deckMinY,
                getLabel: () => {
                    if (ctx.getTideLevel?.() === 'deep') return 'Ring Watchtower Bell (Raise Tide)';
                    const unlocked = zId && ctx.isValleyBellUnlocked ? ctx.isValleyBellUnlocked(zId) : true;
                    return unlocked ? 'Ring Watchtower Bell (Draw Deep Tide)' : 'Inspect Watchtower Bell';
                },
                action: () => {
                    const isDeep = ctx.getTideLevel?.() === 'deep';
                    if (!isDeep && zId && ctx.onValleyBellRung && !ctx.onValleyBellRung(zId)) return;
                    bell.triggerRing();
                    ctx.playWatchtowerBell?.(x, z);
                    const nextLevel = zId && ctx.toggleDeepTide
                        ? ctx.toggleDeepTide(zId, undefined, { x, y: finalY, z })
                        : (ctx.setDeepTide?.() ?? 'deep');
                    ctx.showToast(
                        nextLevel === 'deep'
                            ? 'The Watchtower Bell draws the deep tide away'
                            : 'The Watchtower Bell calls the tide back in',
                        nextLevel === 'deep'
                            ? { priority: 'high', durationMs: 5400, cinematic: true }
                            : { durationMs: 2600 },
                    );
                },
            });
        }
    }

    if (farmhouseCtrl) {
        const house = farmhouseCtrl;
        isRaycastable = true;
        getClimbSurfaceHeight = (px, pz, playerY) => {
            const h = house.getClimbSurfaceHeight(px, pz);
            if (h === null) return null;
            if (playerY !== undefined && playerY < h - 0.3) return null;
            return h;
        };
        const pushHouseWall = (lx: number, lz: number, r: number, topOffset: number): void => {
            const p = localToWorldXZ(x, z, yaw, s, lx, lz);
            colliders.push({ x: p.x, z: p.z, r: r * s, topY: finalY + topOffset * s });
        };
        if (house.variant === 'cottage') {
            for (const lx of [-1.15, 0, 1.15] as const) {
                for (const lz of [-0.55, 0.35] as const) {
                    pushHouseWall(lx, lz, 0.85, 1.58);
                }
            }
            for (const px of [-1.85, 1.85] as const) {
                pushHouseWall(px, 1.82, 0.18, 1.62);
            }
        } else {
            for (const lx of [-2.05, -0.95, 0.1] as const) {
                for (const lz of [-0.52, 0.36] as const) {
                    pushHouseWall(lx, lz, 0.82, 1.94);
                }
            }
            for (const lx of [1.15, 2.2] as const) {
                for (const lz of [-0.5, 0.34] as const) {
                    pushHouseWall(lx, lz, 0.78, 1.32);
                }
            }
        }
    }

    if (valleyLanternCtrl) {
        colliders.push({ x, z, r: 0.42 * s, topY: finalY + 1.45 * s });
        const zId = options?.lanternZoneId;
        if (ctx && zId) {
            const { id: lanternId } = valleyLanternCtrl;
            interactables.push({
                id: lanternId,
                x,
                z,
                radius: 1.95 * Math.max(0.85, s),
                cooldown: 0.6,
                getLabel: () => (ctx.isLanternLit(zId, lanternId) ? 'Dim valley lantern' : 'Light valley lantern'),
                action: () => {
                    const nowLit = ctx.toggleLantern(zId, lanternId);
                    ctx.playLanternTone(nowLit, x, z);
                    options?.onLanternToggled?.(lanternId, nowLit);
                },
            });
        }
    }

    if (valleyBasinCtrl && ctx) {
        const basin = valleyBasinCtrl;
        colliders.push({ x, z, r: 0.72 * s, topY: finalY + 0.9 * s });
        interactables.push({
            id: `valley_basin_${idSeed}`,
            x,
            z,
            radius: 1.9 * s,
            cooldown: 1.2,
            getLabel: () => 'Touch Spring Basin (Recharge Moon)',
            action: () => {
                basin.triggerRecharge();
                ctx.resetTidewalkCooldown?.(x, z);
            },
        });
    }

    if (valleyShrineCtrl && ctx) {
        colliders.push({ x, z, r: 1.35 * s, topY: finalY + 2.8 * s });
        interactables.push({
            id: `valley_shrine_${idSeed}`,
            x,
            z,
            radius: 2.4 * s,
            cooldown: 0.6,
            getLabel: () => 'Pray at Valley Shrine',
            action: () => {
                ctx.openShrineModal?.({ x, y: finalY, z }, 'valley');
            },
        });
    }

    if (valleyArtifactCtrl) {
        colliders.push({ x, z, r: 0.36 * s, topY: finalY + 0.65 * s });
    }
    if (valleyArtifactCtrl && ctx) {
        const { id: artId, variant: artVariant } = valleyArtifactCtrl;
        interactables.push({
            id: artId,
            x,
            z,
            radius: 1.75 * s,
            cooldown: 1.2,
            getLabel: () => 'Inspect Valley Relic',
            action: () => {
                ctx.playMemoryApparition?.(x, z);
                if (ctx.onValleyArtifactInspected) {
                    ctx.onValleyArtifactInspected(artVariant, x, finalY, z, yaw);
                } else {
                    ctx.showToast(`Memory stirred — ${artVariant}`);
                }
            },
        });
    }

    if (valleyDecorVariant) {
        const pushDecorCol = (lx: number, lz: number, r: number, topOffset: number): void => {
            const p = localToWorldXZ(x, z, yaw, s, lx, lz);
            colliders.push({ x: p.x, z: p.z, r: r * s, topY: finalY + topOffset * s });
        };
        if (valleyDecorVariant === 'RuralBusStop') {
            pushDecorCol(-0.32, -0.14, 0.44, 2.1);
            pushDecorCol(0.28, -0.14, 0.44, 2.1);
            pushDecorCol(0.76, 0.12, 0.22, 2.2);
        } else if (valleyDecorVariant === 'UtilityPole') {
            colliders.push({ x, z, r: 0.32 * s, topY: finalY + 4.4 * s });
        } else if (valleyDecorVariant === 'StoneCulvert') {
            for (const lx of [-0.75, 0, 0.75] as const) {
                pushDecorCol(lx, 0, 0.76, 1.12);
            }
        } else if (valleyDecorVariant === 'TimberSluice') {
            for (const lx of [-1.35, -0.45, 0.45, 1.35] as const) {
                pushDecorCol(lx, 0, 0.68, 2.6);
            }
            pushDecorCol(1.82, 0.12, 0.55, 1.7);
        }
    }

    if (valleyFloraVariant) {
        if (valleyFloraVariant === 'CedarTree') {
            colliders.push({ x, z, r: 0.44 * s, topY: finalY + 4.0 * s });
        } else if (valleyFloraVariant === 'BambooCluster') {
            colliders.push({ x, z, r: 0.52 * s, topY: finalY + 3.5 * s });
        } else if (valleyFloraVariant === 'OrchardBlossom') {
            colliders.push({ x, z, r: 0.42 * s, topY: finalY + 2.6 * s });
        }
    }

    if (type === 'placeholderValleyIsland') {
        isRaycastable = true;
    }

    if (desertPlatformCtrl) {
        const { ctrl: platform, variant: pVariant } = desertPlatformCtrl;
        isRaycastable = true;
        getClimbSurfaceHeight = (px, pz, playerY) => {
            const h = platform.getClimbSurfaceHeight(px, pz);
            if (h === null) return null;
            if (playerY !== undefined && playerY < h - 0.22) return null;
            return h;
        };
        const bottomY = finalY - 0.35 * s;
        const pushDeckCollider = (lx: number, lz: number, r: number, topOffset: number): void => {
            const p = localToWorldXZ(x, z, yaw, s, lx, lz);
            colliders.push({
                x: p.x,
                z: p.z,
                r: r * s,
                topY: finalY + topOffset * s,
                bottomY,
            });
        };
        if (pVariant === 'StepTerrace') {
            for (const lx of [-0.95, 0, 0.95] as const) {
                pushDeckCollider(lx, -0.3, 0.76, 1.16);
                pushDeckCollider(lx, 0.15, 0.72, 1.16);
            }
            for (const lx of [-0.78, 0, 0.78] as const) {
                pushDeckCollider(lx, 1.32, 0.68, 0.5);
            }
        } else if (pVariant === 'TimberDeck') {
            for (const lx of [-0.92, 0, 0.92] as const) {
                pushDeckCollider(lx, 0.22, 0.74, 0.76);
                pushDeckCollider(lx, 1.06, 0.74, 0.76);
            }
            for (const side of [-1, 1] as const) {
                pushDeckCollider(side * 1.12, -0.45, 0.52, 0.76);
                pushDeckCollider(side * 1.42, -0.2, 0.2, 1.35);
            }
        } else if (pVariant === 'CornerBalcony') {
            pushDeckCollider(0, 0.26, 1.72, 0.66);
            pushDeckCollider(0, -0.35, 1.32, 0.66);
        } else if (pVariant === 'CantileverSpan') {
            for (const lx of [-1.28, -0.42, 0.42, 1.28] as const) {
                pushDeckCollider(lx, 0.52, 0.76, 0.72);
            }
            for (const side of [-1, 1] as const) {
                pushDeckCollider(side * 1.38, -0.42, 0.72, 0.72);
            }
        } else {
            // CliffLedge
            for (const lx of [-0.85, 0, 0.85] as const) {
                pushDeckCollider(lx, -0.2, 0.74, 0.7);
                pushDeckCollider(lx, 0.92, 0.74, 0.7);
            }
        }
    }

    if (desertDecorVariant) {
        if (desertDecorVariant === 'SandstoneArch') {
            for (const side of [-1, 1] as const) {
                const p = localToWorldXZ(x, z, yaw, s, side * 2.0, 0);
                colliders.push({ x: p.x, z: p.z, r: 0.82 * s, topY: finalY + 3.2 * s });
            }
        } else if (desertDecorVariant === 'SunDialPillar') {
            colliders.push({ x, z, r: 0.56 * s, topY: finalY + 2.3 * s });
        } else if (desertDecorVariant === 'ClayVessels') {
            colliders.push({ x, z, r: 0.58 * s, topY: finalY + 0.7 * s });
        } else {
            colliders.push({ x, z, r: 0.48 * s, topY: finalY + 1.05 * s });
        }
    }

    if (desertFloraVariant) {
        if (desertFloraVariant === 'Saguaro') {
            colliders.push({ x, z, r: 0.36 * s, topY: finalY + 2.6 * s });
        } else if (desertFloraVariant === 'PricklyPear') {
            colliders.push({ x, z, r: 0.45 * s, topY: finalY + 1.1 * s });
        } else if (desertFloraVariant === 'Agave') {
            colliders.push({ x, z, r: 0.48 * s, topY: finalY + 0.9 * s });
        }
    }

    if (paperBoatCtrl && ctx) {
        const boatId = paperBoatCtrl.id;
        interactables.push({
            id: boatId,
            x,
            z,
            radius: 2.65,
            isAvailable: () => {
                const specialOnly = Boolean(object.userData.specialBoatOnly);
                if (!specialOnly) return true;
                return Boolean(ctx.isSpecialBoatPlayer?.());
            },
            getLabel: () => 'Read Paper Boat',
            action: () => {
                ctx.onPaperBoatInteract?.({
                    id: boatId,
                    message: String(object.userData.boatMessage ?? ''),
                    specialOnly: Boolean(object.userData.specialBoatOnly),
                    x: object.position.x,
                    z: object.position.z,
                });
            },
        });
    }

    if (spec.visibleMinMoon !== undefined) object.userData.visibleMinMoon = spec.visibleMinMoon;
    if (spec.visibleMaxMoon !== undefined) object.userData.visibleMaxMoon = spec.visibleMaxMoon;
    if (spec.visibleAfterQuest) object.userData.visibleAfterQuest = spec.visibleAfterQuest;

    const checkVisibilityGate = (): boolean => {
        const minM =
            typeof object.userData.visibleMinMoon === 'number'
                ? object.userData.visibleMinMoon
                : undefined;
        const maxM =
            typeof object.userData.visibleMaxMoon === 'number'
                ? object.userData.visibleMaxMoon
                : undefined;
        const afterQ =
            typeof object.userData.visibleAfterQuest === 'string'
                ? object.userData.visibleAfterQuest
                : undefined;
        if (minM === undefined && maxM === undefined && !afterQ) return true;
        return isVisibilityConditionMet(
            { visibleMinMoon: minM, visibleMaxMoon: maxM, visibleAfterQuest: afterQ },
            ctx,
        );
    };
    const initialVis = checkVisibilityGate();
    if (!initialVis) object.visible = false;
    const prevGateUpdate = update;
    update = (dt, elapsedTime, tideY, timeCfg, playerPos) => {
        const hasGate =
            object.userData.visibleMinMoon !== undefined ||
            object.userData.visibleMaxMoon !== undefined ||
            Boolean(object.userData.visibleAfterQuest);
        if (hasGate) {
            const nextVis = checkVisibilityGate();
            if (object.visible !== nextVis) object.visible = nextVis;
            if (!nextVis) return;
        }
        prevGateUpdate?.(dt, elapsedTime, tideY, timeCfg, playerPos);
    };
    for (let i = 0; i < interactables.length; i++) {
        const inter = interactables[i]!;
        const prevAvail = inter.isAvailable;
        interactables[i] = {
            ...inter,
            isAvailable: () => checkVisibilityGate() && (prevAvail ? prevAvail() : true),
        };
    }

    const instance: PlacedPropInstance = {
        kind: type,
        variant,
        object,
        yOffset: finalY - groundY,
        lanternId: lanternCtrl?.id,
        isLanternLit: lanternCtrl?.isLit,
        warmLight,
        pavilionAnchor,
        batchedTree,
        resourceSpot: resourceSpotMeta
            ? {
                id: resourceSpotMeta.id,
                kind: resourceSpotMeta.kind,
                x,
                y: finalY + 0.58,
                z,
            }
            : undefined,

        wispSpot: wispSpotMeta
            ? {
                id: wispSpotMeta.id,
                variant: wispSpotMeta.variant,
                x,
                y: finalY + 0.65,
                z,
            }
            : undefined,
        boulder: boulderInfo,
        pierMath,
        colliders: colliders.length > 0 ? colliders : undefined,
        interactables: interactables.length > 0 ? interactables : undefined,
        steppingStone,
        getClimbSurfaceHeight,
        checkJumpPad,
        sampleCurrent,
        isRaycastable,
        update,
        dispose,
    };
    object.userData.placedProp = instance;
    return instance;
}

export function mountPlacedProps(
    root: THREE.Group,
    data: PlacedZoneJson,
    getTerrainHeight: (x: number, z: number) => number,
    ctx?: ZoneBuildContext,

    options?: MountPlacedPropsOptions,
) {
    const props: readonly PlacedPropSpec[] = 'props' in data ? data.props : data;
    const overrides = 'props' in data ? data.overrides : undefined;

    if (overrides) {
        for (const [name, ov] of Object.entries(overrides)) {
            const target = root.getObjectByName(name);
            if (!target) continue;
            target.position.set(ov.x, ov.y, ov.z);
            if (ov.rotation && ov.rotation.length >= 3) {
                target.rotation.set(ov.rotation[0], ov.rotation[1], ov.rotation[2]);
            } else if (ov.rotationY !== undefined) target.rotation.y = ov.rotationY;
            if (ov.scale !== undefined) target.scale.setScalar(ov.scale);
            target.userData.savedOverride = true;
        }
    }

    const batchFoliage = Boolean(ctx?.batchStaticFoliage?.());
    const effectsTier = ctx?.getEffectsQuality?.() ?? (ctx?.isLowQuality?.() ? 'low' : 'high');
    const lowQuality = effectsTier === 'low';
    const simpleFoliageMat = true;
    const batchedGrassSamples: GrassSample[] = [];
    const batchedFlowerSamples: FlowerSample[] = [];
    const foliageDummy = new THREE.Object3D();
    const tmpSampleVec = new THREE.Vector3();

    const cedarBarkParts: MergePartSpec[] = [];
    const cedarCrownParts: MergePartSpec[] = [];
    const mapleBarkParts: MergePartSpec[] = [];
    const mapleLeafParts: MergePartSpec[] = [];
    const oakBarkParts: MergePartSpec[] = [];
    const oakCoreParts: MergePartSpec[] = [];
    const oakLeafEntries: { leaves: THREE.InstancedMesh; worldMat: THREE.Matrix4 }[] = [];
    const batchedTreeDisposables: (() => void)[] = [];
    const batchedColliders: WalkableCollider[] = [];

    const items: PlacedPropInstance[] = [];
    const mountedOptions: MountPlacedPropsOptions = {
        ...options,
        hasAnyLanternNear:
            options?.hasAnyLanternNear ??
            ((px, pz, radius) => {
                const rSq = radius * radius;
                for (const item of lanternItems) {
                    const dx = item.object.position.x - px;
                    const dz = item.object.position.z - pz;
                    if (dx * dx + dz * dz <= rSq) return true;
                }
                return false;
            }),
        isLanternLitNear:
            options?.isLanternLitNear ??
            ((px, pz, radius) => {
                const rSq = radius * radius;
                for (const item of lanternItems) {
                    if (!item.isLanternLit?.()) continue;
                    const dx = item.object.position.x - px;
                    const dz = item.object.position.z - pz;
                    if (dx * dx + dz * dz <= rSq) return true;
                }
                return false;
            }),
    };
    for (let i = 0; i < props.length; i++) {
        const spec = props[i]!;
        if (batchFoliage && (spec.type === 'grass' || spec.type === 'flowerPatch')) {
            const isFlower = spec.type === 'flowerPatch';
            const bladeCount = isFlower
                ? effectsTier === 'low'
                    ? 20
                    : effectsTier === 'medium'
                      ? 30
                      : 42
                : effectsTier === 'low'
                  ? 18
                  : effectsTier === 'medium'
                    ? 26
                    : 36;
            const flCount = isFlower
                ? effectsTier === 'low'
                    ? 10
                    : effectsTier === 'medium'
                      ? 16
                      : 24
                : effectsTier === 'low'
                  ? 2
                  : effectsTier === 'medium'
                    ? 3
                    : 4;
            const flColors = isFlower
                ? (FLOWER_PALETTES[spec.variant ?? 'Meadow'] ?? FLOWER_PALETTES.Meadow!)
                : [0xf7f2e4, 0xf2c6cc, 0xc7d9ee, 0xf4e095];

            const baseY = spec.y ?? getTerrainHeight(spec.x, spec.z);
            foliageDummy.position.set(spec.x, baseY, spec.z);
            if (spec.rotation && spec.rotation.length >= 3) {
                foliageDummy.rotation.set(spec.rotation[0], spec.rotation[1], spec.rotation[2]);
            } else {
                foliageDummy.rotation.set(0, spec.rotationY ?? 0, 0);
            }
            foliageDummy.scale.setScalar(spec.scale ?? 1);
            foliageDummy.updateMatrix();

            for (let k = 0; k < bladeCount; k++) {
                const a = k * 2.39996;
                const rad = Math.sqrt(k / bladeCount) * 1.4;
                tmpSampleVec.set(Math.cos(a) * rad, 0, Math.sin(a) * rad).applyMatrix4(foliageDummy.matrix);
                batchedGrassSamples.push({ x: tmpSampleVec.x, y: tmpSampleVec.y, z: tmpSampleVec.z });
            }
            for (let k = 0; k < flCount; k++) {
                const idx = Math.floor((k * 17) % bladeCount);
                const a = idx * 2.39996;
                const rad = Math.sqrt(idx / bladeCount) * 1.4;
                tmpSampleVec
                    .set(Math.cos(a) * rad, 0.3 + Math.random() * 0.12, Math.sin(a) * rad)
                    .applyMatrix4(foliageDummy.matrix);
                batchedFlowerSamples.push({
                    x: tmpSampleVec.x,
                    y: tmpSampleVec.y,
                    z: tmpSampleVec.z,
                    color: flColors[k % flColors.length]!,
                });
            }
            continue;
        }
        const inst = createPlacedProp(spec, getTerrainHeight, i + 1, ctx, mountedOptions);
        if (batchFoliage && inst.batchedTree) {
            if (inst.colliders) batchedColliders.push(...inst.colliders);
            inst.object.updateMatrix();
            const bt = inst.batchedTree;
            if (bt.kind === 'cedar') {
                const m = inst.object.matrix.clone();
                cedarBarkParts.push({ geo: bt.barkGeo, matrix: m, disposeSource: false });
                cedarCrownParts.push({ geo: bt.crownGeo, matrix: m, disposeSource: false });
            } else if (bt.kind === 'maple') {
                const m = inst.object.matrix.clone();
                mapleBarkParts.push({ geo: bt.barkGeo, matrix: m, disposeSource: false });
                mapleLeafParts.push({ geo: bt.crownGeo, matrix: m, disposeSource: false });
            } else if (bt.kind === 'oak') {
                const s = bt.oakScale ?? 1;
                const oakMat = inst.object.matrix.clone().multiply(new THREE.Matrix4().makeScale(s, s, s));
                oakBarkParts.push({ geo: bt.barkGeo, matrix: oakMat, disposeSource: false });
                oakCoreParts.push({ geo: bt.crownGeo, matrix: oakMat, disposeSource: false });
                if (bt.oakLeaves) {
                    oakLeafEntries.push({ leaves: bt.oakLeaves, worldMat: oakMat });
                }
            }
            batchedTreeDisposables.push(inst.dispose);
            continue;
        }
        root.add(inst.object);
        items.push(inst);
    }

    const batchedStaticGeos: THREE.BufferGeometry[] = [];
    let batchedOakLeaves: THREE.InstancedMesh | null = null;

    const addBatchedMesh = (
        parts: MergePartSpec[],
        mat: THREE.Material,
        castShadow = true,
        winterFoliage: boolean | 'crownCap' | 'cedar' = false,
    ): THREE.Mesh | null => {
        if (parts.length === 0) return null;
        const geo = mergeGeometryParts(parts);
        batchedStaticGeos.push(geo);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;
        if (winterFoliage) mesh.userData.winterFoliage = winterFoliage;
        root.add(mesh);
        return mesh;
    };

    if (cedarBarkParts.length > 0) {
        const cedarMats = getSharedCedarMats(simpleFoliageMat);
        addBatchedMesh(cedarBarkParts, cedarMats.trunkMat);
        addBatchedMesh(cedarCrownParts, cedarMats.foliageMat, true, 'cedar');
    }
    if (mapleBarkParts.length > 0) {
        const mapleMats = getSharedMapleMats(simpleFoliageMat);
        addBatchedMesh(mapleBarkParts, mapleMats.barkMat);
        addBatchedMesh(mapleLeafParts, mapleMats.leafMat, true, 'crownCap');
    }
    if (oakBarkParts.length > 0) {
        const oakAssets = getSharedOakAssets(simpleFoliageMat);
        addBatchedMesh(oakBarkParts, oakAssets.barkMat);
        const oakCoreMesh = addBatchedMesh(oakCoreParts, oakAssets.coreMat, true, false);
        if (oakCoreMesh) {
            const p = new THREE.Vector3();
            const q = new THREE.Quaternion();
            const sc = new THREE.Vector3();
            oakCoreMesh.userData.winterOakBatch = oakLeafEntries.map((entry) => {
                entry.worldMat.decompose(p, q, sc);
                return { x: p.x, y: p.y, z: p.z, scale: sc.y };
            });
        }
        const totalLeafCards = oakLeafEntries.reduce((sum, e) => sum + e.leaves.count, 0);
        if (totalLeafCards > 0) {
            batchedOakLeaves = new THREE.InstancedMesh(oakAssets.cardGeo, oakAssets.leafMat, totalLeafCards);
            batchedOakLeaves.castShadow = false;
            batchedOakLeaves.receiveShadow = true;
            const tmpLeafMat = new THREE.Matrix4();
            const tmpLeafCol = new THREE.Color();
            let cursor = 0;
            for (const entry of oakLeafEntries) {
                for (let k = 0; k < entry.leaves.count; k++) {
                    entry.leaves.getMatrixAt(k, tmpLeafMat);
                    tmpLeafMat.premultiply(entry.worldMat);
                    batchedOakLeaves.setMatrixAt(cursor, tmpLeafMat);
                    if (entry.leaves.instanceColor) {
                        entry.leaves.getColorAt(k, tmpLeafCol);
                        batchedOakLeaves.setColorAt(cursor, tmpLeafCol);
                    }
                    cursor++;
                }
            }
            batchedOakLeaves.instanceMatrix.needsUpdate = true;
            if (batchedOakLeaves.instanceColor) batchedOakLeaves.instanceColor.needsUpdate = true;
            root.add(batchedOakLeaves);
        }
    }
    for (const fn of batchedTreeDisposables) fn();

    const hasBatchedCedars = cedarBarkParts.length > 0;
    const hasBatchedMaples = mapleBarkParts.length > 0;
    const hasBatchedOaks = oakBarkParts.length > 0;

    const batchedFoliage =
        batchedGrassSamples.length > 0
            ? new GrassField({
                samples: batchedGrassSamples,
                flowerSamples: batchedFlowerSamples,
                lowQuality: simpleFoliageMat,
            })
            : null;
    if (batchedFoliage) {
        root.add(batchedFoliage.group);
    }
    const lanternIds: string[] = items
        .map((item) => item.lanternId)
        .filter((id): id is string => id !== undefined);
    const lanternItems = items.filter((item) => item.isLanternLit !== undefined);
    const lanternPoints: ZoneLanternPoint[] = items
        .filter((item) => item.lanternId !== undefined)
        .map((item) => ({
            id: item.lanternId!,
            x: item.object.position.x,
            z: item.object.position.z,
        }));
    const warmLights: WarmLightSource[] = items
        .map((item) => item.warmLight)
        .filter((w): w is WarmLightSource => w !== undefined);
    const pavilionAnchors = items
        .map((item) => item.pavilionAnchor)
        .filter((p): p is NonNullable<PlacedPropInstance['pavilionAnchor']> => p !== undefined);
    const resourceSpots: PlacedResourceSpot[] = items
        .map((item) => item.resourceSpot)
        .filter((s): s is PlacedResourceSpot => s !== undefined);
    const wispSpots: PlacedWispSpot[] = items
        .map((item) => item.wispSpot)
        .filter((s): s is PlacedWispSpot => s !== undefined);
    const boulders: WaterBoulder[] = items
        .map((item) => item.boulder)
        .filter((b): b is WaterBoulder => b !== undefined);
    const interactables: Interactable[] = items.flatMap((item) => item.interactables ?? []);
    const colliders: WalkableCollider[] = [
        ...batchedColliders,
        ...items.flatMap((item) => item.colliders ?? []),
    ];
    const piers: PierMath[] = items
        .map((item) => item.pierMath)
        .filter((item): item is PierMath => item !== undefined);
    const steppingStones: SteppingStoneSpec[] = items
        .map((item) => item.steppingStone)
        .filter((item): item is SteppingStoneSpec => item !== undefined);
    const climbables = items.filter((item) => item.getClimbSurfaceHeight !== undefined);
    const jumpPads = items.filter((item) => item.checkJumpPad !== undefined);
    const currents = items.filter((item) => item.sampleCurrent !== undefined);
    const raycastTargets: THREE.Object3D[] = items
        .filter((item) => item.isRaycastable)
        .map((item) => item.object);

    return {
        lanternIds,
        lanternPoints,
        warmLights,
        resourceSpots,
        wispSpots,
        boulders,
        interactables,
        colliders,
        piers,
        raycastTargets,
        getPavilionAnchor(px: number, pz: number) {
            for (const pav of pavilionAnchors) {
                if (Math.hypot(px - pav.x, pz - pav.z) <= pav.radius) {
                    return { x: pav.x, y: pav.y, z: pav.z, yaw: pav.yaw };
                }
            }
            return null;
        },
        getNearestLitLantern(px: number, pz: number) {
            let best: { x: number; z: number; distSq: number } | null = null;
            for (const item of lanternItems) {
                if (!item.isLanternLit!()) continue;
                const lx = item.object.position.x;
                const lz = item.object.position.z;
                const dx = lx - px;
                const dz = lz - pz;
                const distSq = dx * dx + dz * dz;
                if (!best || distSq < best.distSq) {
                    best = { x: lx, z: lz, distSq };
                }
            }
            return best;
        },
        getPierSurfaceHeight(x: number, z: number): number | null {
            for (const p of piers) {
                const loc = p.getLocal(x, z);
                if (
                    loc.u >= -0.45 &&
                    loc.u <= p.config.length + 0.15 &&
                    Math.abs(loc.v) <= p.config.halfWidth + 0.15
                ) {
                    if (loc.u < 0) {
                        const rampT = Math.max(0, Math.min(1, (loc.u + 0.45) / 0.45));
                        return THREE.MathUtils.lerp(getTerrainHeight(x, z), p.getDeckY(0) + 0.05, rampT);
                    }
                    return p.getDeckY(loc.u) + 0.05;
                }
            }
            return null;
        },
        getSteppingStoneHeight(x: number, z: number): number | null {
            for (const st of steppingStones) {
                if (isPointOnSteppingStone(st, x, z)) return st.topY;
            }
            return null;
        },
        isOnSteppingStoneCauseway(x: number, z: number): boolean {
            for (const st of steppingStones) {
                if (Math.hypot(x - st.x, z - st.z) <= Math.max(st.rx, st.rz) + 0.7) return true;
            }
            return false;
        },
        getClimbSurfaceHeight(x: number, z: number, playerY?: number): number | null {
            let best: number | null = null;
            for (const item of climbables) {
                const h = item.getClimbSurfaceHeight!(x, z, playerY);
                if (h !== null && (best === null || h > best)) best = h;
            }
            return best;
        },
        checkJumpPad(
            x: number,
            y: number,
            z: number,
            facing: number,
            tideY: number,
        ): JumpPadTrigger | null {
            for (const item of jumpPads) {
                const trigger = item.checkJumpPad!(x, y, z, facing, tideY);
                if (trigger) {
                    ctx?.spawnRipple(item.object.position.x, item.object.position.z, 1.2);
                    ctx?.playJellyfishBounce?.(item.object.position.x, item.object.position.z);
                    return trigger;
                }
            }
            return null;
        },
        sampleCurrent(x: number, z: number): CurrentSample | null {
            for (const item of currents) {
                const sample = item.sampleCurrent!(x, z);
                if (sample) return sample;
            }
            return null;
        },
        update(
            dt: number,
            elapsedTime: number,
            tideY: number,
            timeCfg: TimeConfig,
            playerPos: THREE.Vector3,
        ): void {
            batchedFoliage?.update(elapsedTime, playerPos);
            if (hasBatchedCedars) updateCedarWind(elapsedTime);
            if (hasBatchedMaples) updateMapleWind(elapsedTime);
            if (hasBatchedOaks) updateOakWind(elapsedTime);
            for (const item of items) {
                item.update?.(dt, elapsedTime, tideY, timeCfg, playerPos);
            }
        },
        dispose(): void {
            batchedFoliage?.dispose();
            batchedOakLeaves?.dispose();
            for (const g of batchedStaticGeos) g.dispose();
            for (const item of items) item.dispose();
        },
    };
}
