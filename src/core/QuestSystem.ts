import type {
    LanternProgress,
    ZoneId,
    ZoneInstance,
    ZoneLanternPoint,
    ZoneTerrainHooks,
} from '../zones/ZoneTypes';
import { CORAL_WOODS_ZONES, GLASS_FLATS_ZONES, SUNKEN_VALLEY_ZONES } from '../zones/customZone';
import { makeSpecialBoatKey, SPECIAL_BOAT_STOPS } from './specialBoatQuest';
import { LANTERN_PLACEMENTS } from '../zones/terraceMeadow/layout';
import { PAVILION_POS, PIER_CONFIG, PIER_MATH } from '../zones/terraceMeadow/terrain';

export interface QuestContext {
    readonly activeZoneId: ZoneId;
    readonly activeZone: ZoneInstance | null;
    readonly isHighTide: boolean;
    readonly waterWalkUnlocked: boolean;
    readonly coralTeleportUnlocked: boolean;
    readonly glassFlatsTeleportUnlocked: boolean;
    readonly valleyTeleportUnlocked?: boolean;
    readonly coralIsleReached: boolean;
    readonly woodsFogClearActive: boolean;
    readonly moonLevel: 1 | 2 | 3 | 4;
    readonly lunarShardCollected: boolean;
    readonly valleyBellReady?: boolean;
    readonly playerX: number;
    readonly playerZ: number;
    readonly isLanternLit: (zoneId: ZoneId, lanternId: string) => boolean;
    readonly getCoralLanternProgress: () => LanternProgress;
    readonly getGlassLanternProgress: () => LanternProgress;
    readonly getZoneLanternProgress: (zoneId: ZoneId) => LanternProgress;
    readonly getTransitionPointTo: (targetZone: ZoneId) => { readonly x: number; readonly z: number } | null;
    readonly coralWisps?: { readonly collected: number; readonly offered: number; readonly required: number };
    readonly glassWisps?: { readonly collected: number; readonly offered: number; readonly required: number };
    readonly valleyWisps?: { readonly collected: number; readonly offered: number; readonly required: number };
    readonly resolveNearestWispTarget?: () => QuestTarget | null;
    readonly isSpecialBoatPlayer?: boolean;
    readonly specialBoatStarted?: boolean;
    readonly specialBoatQuestCompleted?: boolean;
    readonly readSpecialBoats?: ReadonlySet<string>;
}

export interface QuestTarget {
    readonly x: number;
    readonly y?: number;
    readonly z: number;
}

export interface QuestSnapshot {
    readonly id: string;
    readonly title: string;
    readonly poeticHint: string;
    readonly guidedMilestone: string;
    readonly detail?: string;
    readonly progress?: { readonly current: number; readonly total: number };
    readonly canGuide: boolean;
    readonly guideCostStarlight?: number;
    readonly resolveTarget: (ctx: QuestContext) => QuestTarget | null;
}

export interface QuestDefinition {
    readonly id: string;
    evaluate(ctx: QuestContext): QuestSnapshot | null;
}

const TERRACE_ZONE_ID = 'terraceMeadow';
const CORAL_BEACH_ZONE_ID = 'coral_isle_beach';
const CORAL_WOODS_HUB_ZONE_ID = 'coral_isle_woods';
const CORAL_WOODS_PAVILION_ZONE_ID = 'coral_isle_innermost_woods';
const CORAL_PAVILION_POS = { x: 0, z: -5.81 } as const;
const FOREST_SHRINE_POS = { x: 0.4, z: -7.5 } as const;
const GLASS_BASIN_ZONE_ID = 'glass_flats_basin';
const GLASS_PAVILION_POS = { x: 0.89, z: -0.31 } as const;
const ISLET_LANTERN_ID = 'islet';

const TERRACE_MAIN_LANTERNS = LANTERN_PLACEMENTS.filter((l) => l.id !== ISLET_LANTERN_ID);
const TERRACE_ISLET_LANTERN = LANTERN_PLACEMENTS.find((l) => l.id === ISLET_LANTERN_ID);

const TERRACE_LANTERN_LOOKUPS = new Map<string, ZoneLanternPoint>(
    LANTERN_PLACEMENTS.map((l) => [l.id, { id: l.id, x: l.x, z: l.z }]),
);

export function findTransitionCentroid(
    terrain: ZoneTerrainHooks | undefined,
    worldSize: number,
    targetZone: ZoneId,
): { readonly x: number; readonly z: number } | null {
    if (!terrain) return null;
    const n = Math.round(Math.sqrt(terrain.transitionCells.length));
    if (n < 2) return null;

    let sumX = 0;
    let sumZ = 0;
    let count = 0;
    for (let iz = 0; iz < n; iz++) {
        for (let ix = 0; ix < n; ix++) {
            const cell = terrain.transitionCells[iz * n + ix]!;
            if (cell === 0) continue;
            if (terrain.transitionTargets[cell - 1] !== targetZone) continue;
            sumX += (ix / (n - 1) - 0.5) * worldSize;
            sumZ += (iz / (n - 1) - 0.5) * worldSize;
            count++;
        }
    }
    if (count === 0) return null;
    return { x: sumX / count, z: sumZ / count };
}

function nearestLantern(
    points: readonly ZoneLanternPoint[],
    x: number,
    z: number,
): ZoneLanternPoint | null {
    let best: ZoneLanternPoint | null = null;
    let bestDistSq = Infinity;
    for (const point of points) {
        const dx = point.x - x;
        const dz = point.z - z;
        const distSq = dx * dx + dz * dz;
        if (distSq < bestDistSq) {
            best = point;
            bestDistSq = distSq;
        }
    }
    return best;
}

function lanternPointFor(ctx: QuestContext, lanternId: string): ZoneLanternPoint | null {
    const activePoint = ctx.activeZone?.lanternPoints?.find((p) => p.id === lanternId);
    return activePoint ?? TERRACE_LANTERN_LOOKUPS.get(lanternId) ?? null;
}

function pointTarget(ctx: QuestContext, point: ZoneLanternPoint, hover = 1.15): QuestTarget | null {
    if (ctx.activeZoneId !== TERRACE_ZONE_ID && !ctx.activeZone?.lanternPoints?.includes(point)) {
        return null;
    }
    const groundY = ctx.activeZone?.navigation.getSurfaceHeight(point.x, point.z, false) ?? 0;
    return { x: point.x, y: groundY + hover, z: point.z };
}

function transitionTarget(ctx: QuestContext, targetZone: ZoneId): QuestTarget | null {
    const point = ctx.getTransitionPointTo(targetZone);
    if (!point) return null;
    const groundY = ctx.activeZone?.navigation.getSurfaceHeight(point.x, point.z, false) ?? 0;
    return { x: point.x, y: groundY + 1.3, z: point.z };
}

function bellTarget(ctx: QuestContext): QuestTarget | null {
    if (ctx.activeZoneId === TERRACE_ZONE_ID && ctx.activeZone?.bellPoint) {
        const bell = ctx.activeZone.bellPoint;
        return { x: bell.x, y: bell.y + 0.55, z: bell.z };
    }
    return transitionTarget(ctx, TERRACE_ZONE_ID);
}

function pierCrossingTarget(ctx: QuestContext): QuestTarget | null {
    if (ctx.activeZoneId !== TERRACE_ZONE_ID) {
        return transitionTarget(ctx, TERRACE_ZONE_ID);
    }
    const crossing = PIER_MATH.localToWorld(PIER_CONFIG.length + 1.5, 0);
    return {
        x: crossing.x,
        y: PIER_MATH.getDeckY(PIER_CONFIG.length) + 1.35,
        z: crossing.z,
    };
}

function terraceLanternLit(ctx: QuestContext, lanternId: string): boolean {
    return ctx.isLanternLit(TERRACE_ZONE_ID, lanternId);
}

function terraceMainProgress(ctx: QuestContext): LanternProgress {
    let lit = 0;
    for (const lantern of TERRACE_MAIN_LANTERNS) {
        if (terraceLanternLit(ctx, lantern.id)) lit++;
    }
    return { lit, total: TERRACE_MAIN_LANTERNS.length };
}

function allTerraceLanternsLit(ctx: QuestContext): boolean {
    return LANTERN_PLACEMENTS.every((lantern) => terraceLanternLit(ctx, lantern.id));
}

function resolveMultiZoneLanternTarget(
    ctx: QuestContext,
    zones: readonly ZoneId[],
    hubZone: ZoneId,
): QuestTarget | null {
    if (zones.includes(ctx.activeZoneId)) {
        const unlitHere = (ctx.activeZone?.lanternPoints ?? []).filter(
            (p) => !ctx.isLanternLit(ctx.activeZoneId, p.id),
        );
        if (unlitHere.length > 0) {
            const nearest = nearestLantern(unlitHere, ctx.playerX, ctx.playerZ);
            return nearest ? pointTarget(ctx, nearest) : null;
        }
        for (const zId of zones) {
            if (zId === ctx.activeZoneId) continue;
            const prog = ctx.getZoneLanternProgress(zId);
            if (prog.total > 0 && prog.lit < prog.total) {
                const direct = transitionTarget(ctx, zId);
                if (direct) return direct;
            }
        }
        if (ctx.activeZoneId !== hubZone) {
            return transitionTarget(ctx, hubZone);
        }
        return null;
    }
    if (ctx.activeZoneId === TERRACE_ZONE_ID) return transitionTarget(ctx, 'openShallows');
    if (ctx.activeZoneId === 'openShallows') return transitionTarget(ctx, CORAL_BEACH_ZONE_ID);
    if (ctx.activeZoneId === 'glass_flats_beach') return transitionTarget(ctx, 'glass_flats_shoal');
    return transitionTarget(ctx, hubZone);
}

const ZONE_NAV_SPINE: readonly ZoneId[] = [
    'terraceMeadow',
    'openShallows',
    'coral_isle_beach',
    'coral_isle_woods',
    'coral_isle_inner_woods',
    'coral_isle_threshold',
    'glass_flats_shallows',
    'glass_flats_beach',
    'glass_flats_shoal',
    'glass_flats_basin',
    'glass_flats_zenith',
];

function resolveZoneHopTarget(context: QuestContext, destinationZone: ZoneId): QuestTarget | null {
    const direct = transitionTarget(context, destinationZone);
    if (direct) return direct;
    const curIdx = ZONE_NAV_SPINE.indexOf(context.activeZoneId);
    const dstIdx = ZONE_NAV_SPINE.indexOf(destinationZone);
    if (curIdx !== -1 && dstIdx !== -1 && curIdx !== dstIdx) {
        const hop = ZONE_NAV_SPINE[curIdx + (dstIdx > curIdx ? 1 : -1)]!;
        const hopTarget = transitionTarget(context, hop);
        if (hopTarget) return hopTarget;
    }
    if (context.activeZoneId === 'coral_isle_innermost_woods') {
        return transitionTarget(context, 'coral_isle_inner_woods');
    }
    if (
        context.activeZoneId === 'glass_flats_east_wing' ||
        context.activeZoneId === 'glass_flats_west_wing'
    ) {
        return transitionTarget(context, 'glass_flats_basin');
    }
    return null;
}

const TERRAIN_QUEST_DEFINITIONS: readonly QuestDefinition[] = [
    {
        id: 'terrace_main_lanterns',
        evaluate(ctx) {
            if (ctx.waterWalkUnlocked || ctx.coralIsleReached || ctx.coralTeleportUnlocked) {
                return null;
            }
            const unlit = TERRACE_MAIN_LANTERNS.filter(
                (lantern) => !terraceLanternLit(ctx, lantern.id),
            );
            if (unlit.length === 0) return null;
            const progress = terraceMainProgress(ctx);
            return {
                id: 'terrace_main_lanterns',
                title: 'Wake the Sleeping Lanterns',
                poeticHint: 'Wake the sleeping lanterns',
                guidedMilestone:
                    'Light the stone lanterns along the Terrace Meadow path.',
                detail: `Main-island lanterns: ${progress.lit} / ${progress.total}`,
                progress: { current: progress.lit, total: progress.total },
                canGuide: true,
                resolveTarget(context) {
                    if (context.activeZoneId !== TERRACE_ZONE_ID) {
                        return transitionTarget(context, TERRACE_ZONE_ID);
                    }
                    const mainPoints = unlit
                        .map((lantern) => TERRACE_LANTERN_LOOKUPS.get(lantern.id))
                        .filter((point): point is ZoneLanternPoint => Boolean(point));
                    const nearest = nearestLantern(mainPoints, context.playerX, context.playerZ);
                    return nearest ? pointTarget(context, nearest) : null;
                },
            };
        },
    },
    {
        id: 'terrace_lower_tide',
        evaluate(ctx) {
            if (ctx.waterWalkUnlocked || ctx.coralIsleReached || ctx.coralTeleportUnlocked) {
                return null;
            }
            const main = terraceMainProgress(ctx);
            if (main.lit < main.total) return null;
            if (terraceLanternLit(ctx, ISLET_LANTERN_ID)) return null;
            if (!ctx.isHighTide || ctx.waterWalkUnlocked) return null;
            return {
                id: 'terrace_lower_tide',
                title: 'Call the Tide to Ebb',
                poeticHint: 'Call the tide to ebb',
                guidedMilestone:
                    'Ring the Tea Pavilion wind bell on the hilltop to lower the tide and reveal the stepping stones.',
                canGuide: true,
                resolveTarget: bellTarget,
            };
        },
    },
    {
        id: 'terrace_islet_lantern',
        evaluate(ctx) {
            if (ctx.waterWalkUnlocked || ctx.coralIsleReached || ctx.coralTeleportUnlocked) {
                return null;
            }
            if (terraceLanternLit(ctx, ISLET_LANTERN_ID)) return null;
            if (ctx.isHighTide && !ctx.waterWalkUnlocked) return null;
            return {
                id: 'terrace_islet_lantern',
                title: 'Cross to the Willow Islet',
                poeticHint: 'Cross to the willow islet',
                guidedMilestone:
                    'Cross the stepping stones to the willow islet and light its stone lantern.',
                detail: 'Islet lantern: unlit',
                progress: { current: 0, total: 1 },
                canGuide: true,
                resolveTarget(context) {
                    if (context.activeZoneId !== TERRACE_ZONE_ID) {
                        return transitionTarget(context, TERRACE_ZONE_ID);
                    }
                    const point = lanternPointFor(context, ISLET_LANTERN_ID) ??
                        (TERRACE_ISLET_LANTERN
                            ? { id: ISLET_LANTERN_ID, x: TERRACE_ISLET_LANTERN.x, z: TERRACE_ISLET_LANTERN.z }
                            : null);
                    return point ? pointTarget(context, point) : null;
                },
            };
        },
    },
    {
        id: 'terrace_awaken_bell',
        evaluate(ctx) {
            if (
                ctx.waterWalkUnlocked ||
                ctx.coralTeleportUnlocked ||
                ctx.activeZoneId === CORAL_BEACH_ZONE_ID ||
                CORAL_WOODS_ZONES.includes(ctx.activeZoneId) ||
                !allTerraceLanternsLit(ctx)
            ) {
                return null;
            }
            if (ctx.coralIsleReached && ctx.activeZoneId !== TERRACE_ZONE_ID) return null;
            return {
                id: 'terrace_awaken_bell',
                title: 'Ring the Hilltop Wind Bell',
                poeticHint: 'Ring the hilltop wind bell',
                guidedMilestone:
                    "Return to the Tea Pavilion and ring the wind bell to awaken Tidewalker's Blessing.",
                canGuide: true,
                resolveTarget: bellTarget,
            };
        },
    },
    {
        id: 'cross_to_coral_isle',
        evaluate(ctx) {
            if (ctx.coralTeleportUnlocked || ctx.coralIsleReached) return null;

            if (ctx.activeZoneId === CORAL_BEACH_ZONE_ID) {
                return {
                    id: 'cross_to_coral_isle',
                    title: 'Coral Isle Shore',
                    poeticHint: 'Wander the coral shore',
                    guidedMilestone:
                        'Explore the shoreline and look for a path leading deeper inland.',
                    canGuide: false,
                    resolveTarget: () => null,
                };
            }

            if (!ctx.waterWalkUnlocked) return null;

            if (ctx.activeZoneId === TERRACE_ZONE_ID) {
                return {
                    id: 'cross_to_coral_isle',
                    title: 'Step Beyond the Pier',
                    poeticHint: 'Step beyond the pier',
                    guidedMilestone:
                        'Walk across the water past the wooden pier to reach Open Shallows.',
                    canGuide: true,
                    resolveTarget: pierCrossingTarget,
                };
            }

            if (ctx.activeZoneId === 'openShallows') {
                return {
                    id: 'cross_to_coral_isle',
                    title: 'Follow the Sunlit Shallows',
                    poeticHint: 'Follow the sunlit shallows',
                    guidedMilestone: 'Cross the Open Shallows toward Coral Isle Beach.',
                    canGuide: true,
                    resolveTarget: (context) => transitionTarget(context, CORAL_BEACH_ZONE_ID),
                };
            }

            return null;
        },
    },
    {
        id: 'coral_woods_wisps',
        evaluate(ctx) {
            if (!CORAL_WOODS_ZONES.includes(ctx.activeZoneId)) return null;
            if (ctx.moonLevel >= 2 || !ctx.coralWisps) return null;
            const { collected, offered, required } = ctx.coralWisps;
            if (offered >= required || collected >= required) return null;
            return {
                id: 'coral_woods_wisps',
                title: 'Moonlight in the Woods',
                poeticHint: 'Gather wandering wisps',
                guidedMilestone:
                    'Collect glowing wisps drifting through Coral Isle Woods to empower the Moon.',
                detail: `Coral Isle wisps: ${Math.min(collected, required)} / ${required}`,
                progress: { current: Math.min(collected, required), total: required },
                canGuide: Boolean(ctx.resolveNearestWispTarget),
                guideCostStarlight: 1,
                resolveTarget: () => ctx.resolveNearestWispTarget?.() ?? null,
            };
        },
    },
    {
        id: 'coral_woods_shrine',
        evaluate(ctx) {
            if (!CORAL_WOODS_ZONES.includes(ctx.activeZoneId)) return null;
            if (ctx.moonLevel >= 2 || !ctx.coralWisps) return null;
            const { collected, offered, required } = ctx.coralWisps;
            if (collected < required) return null;
            const offeredAll = offered >= required;
            return {
                id: 'coral_woods_shrine',
                title: 'Awaken the Forest Moon',
                poeticHint: offeredAll ? 'Pray at the Forest Shrine' : 'Offer wisps at the Forest Shrine',
                guidedMilestone: offeredAll
                    ? 'Your wisps are offered. Pray at the Forest Shrine in Coral Isle Woods to awaken Moon Level 2.'
                    : 'You have gathered enough Coral Isle wisps. Go to the Forest Shrine in Coral Isle Woods to awaken Moon Level 2.',
                detail: offeredAll
                    ? 'Wisps offered — Moon Level 2 ready'
                    : `Coral Isle wisps: ${Math.min(collected, required)} / ${required} ready to offer`,
                canGuide: true,
                resolveTarget(context) {
                    if (!CORAL_WOODS_ZONES.includes(context.activeZoneId)) return null;
                    if (context.activeZoneId === CORAL_WOODS_HUB_ZONE_ID) {
                        const groundY =
                            context.activeZone?.navigation.getSurfaceHeight(
                                FOREST_SHRINE_POS.x,
                                FOREST_SHRINE_POS.z,
                                false,
                            ) ?? 0.65;
                        return { x: FOREST_SHRINE_POS.x, y: groundY + 1.15, z: FOREST_SHRINE_POS.z };
                    }
                    return transitionTarget(context, CORAL_WOODS_HUB_ZONE_ID);
                },
            };
        },
    },
    {
        id: 'coral_woods_lanterns',
        evaluate(ctx) {
            if (!CORAL_WOODS_ZONES.includes(ctx.activeZoneId)) return null;
            if (ctx.coralTeleportUnlocked) return null;
            const progress = ctx.getCoralLanternProgress();
            if (progress.total <= 0 || progress.lit >= progress.total) return null;

            return {
                id: 'coral_woods_lanterns',
                title: 'Slumbering Light in the Mist',
                poeticHint: 'Seek slumbering light',
                guidedMilestone:
                    'Unlit lanterns rest along the misted trails of Coral Isle Woods. Explore the groves and kindle what you discover.',
                detail: `Coral Woods lanterns: ${progress.lit} / ${progress.total}`,
                progress: { current: progress.lit, total: progress.total },
                canGuide: true,
                guideCostStarlight: 1,
                resolveTarget: (context) =>
                    CORAL_WOODS_ZONES.includes(context.activeZoneId)
                        ? resolveMultiZoneLanternTarget(context, CORAL_WOODS_ZONES, CORAL_WOODS_HUB_ZONE_ID)
                        : null,
            };
        },
    },
    {
        id: 'coral_woods_wayfinder',
        evaluate(ctx) {
            if (!CORAL_WOODS_ZONES.includes(ctx.activeZoneId)) return null;
            if (ctx.coralTeleportUnlocked) return null;
            const progress = ctx.getCoralLanternProgress();
            if (progress.total <= 0 || progress.lit < progress.total) return null;

            return {
                id: 'coral_woods_wayfinder',
                title: 'Awaken the Forest Wayfinder',
                poeticHint: 'Awaken the pavilion wayfinder',
                guidedMilestone:
                    'All Coral Isle lanterns are lit. Inspect the Wayfinder Map at the Innermost Woods Tea Pavilion to unlock travel.',
                canGuide: true,
                resolveTarget(context) {
                    if (!CORAL_WOODS_ZONES.includes(context.activeZoneId)) return null;
                    if (context.activeZoneId === CORAL_WOODS_PAVILION_ZONE_ID) {
                        const groundY =
                            context.activeZone?.navigation.getSurfaceHeight(
                                CORAL_PAVILION_POS.x,
                                CORAL_PAVILION_POS.z,
                                false,
                            ) ?? 3.17;
                        return { x: CORAL_PAVILION_POS.x, y: groundY + 1.2, z: CORAL_PAVILION_POS.z };
                    }
                    if (context.activeZoneId === CORAL_WOODS_HUB_ZONE_ID) {
                        return transitionTarget(context, CORAL_WOODS_PAVILION_ZONE_ID);
                    }
                    return transitionTarget(context, CORAL_WOODS_HUB_ZONE_ID);
                },
            };
        },
    },
    {
        id: 'glass_flats_approach',
        evaluate(ctx) {
            if (ctx.moonLevel < 2 || ctx.glassFlatsTeleportUnlocked) return null;
            if (ctx.activeZoneId === 'glass_flats_beach' || GLASS_FLATS_ZONES.includes(ctx.activeZoneId)) {
                return null;
            }
            const glassProg = ctx.getGlassLanternProgress();
            if (glassProg.lit > 0 || ctx.lunarShardCollected) return null;

            return {
                id: 'glass_flats_approach',
                title: 'Journey to the Moonlit Salt Desert',
                poeticHint: 'Cross to the Moonlit Salt Desert',
                guidedMilestone:
                    'Pass the weathered torii beyond Coral Isle Inner Woods and cross Outer Glass Shallows with Lunar Tidewalk to reach the Moonlit Salt Desert.',
                canGuide: true,
                resolveTarget(context) {
                    const stepMap: Record<string, ZoneId> = {
                        terraceMeadow: 'openShallows',
                        openShallows: 'coral_isle_beach',
                        coral_isle_beach: 'coral_isle_woods',
                        coral_isle_innermost_woods: 'coral_isle_woods',
                        coral_isle_woods: 'coral_isle_inner_woods',
                        coral_isle_inner_woods: 'coral_isle_threshold',
                        coral_isle_threshold: 'glass_flats_shallows',
                        glass_flats_shallows: 'glass_flats_beach',
                    };
                    const nextZone = stepMap[context.activeZoneId];
                    return nextZone ? transitionTarget(context, nextZone) : null;
                },
            };
        },
    },
    {
        id: 'glass_flats_wisps',
        evaluate(ctx) {
            if (
                ctx.activeZoneId !== 'glass_flats_beach' &&
                !GLASS_FLATS_ZONES.includes(ctx.activeZoneId)
            ) {
                return null;
            }
            if (ctx.moonLevel !== 2 || !ctx.glassWisps) return null;
            const { collected, offered, required } = ctx.glassWisps;
            if (offered >= required) return null;
            const ready = collected >= required;
            return {
                id: 'glass_flats_wisps',
                title: 'Echoes of the Salt Flats',
                poeticHint: ready ? 'Offer Glass Flats wisps at a Shrine' : 'Gather salt-flat wisps',
                guidedMilestone: ready
                    ? 'All Glass Flats wisps are gathered. Offer them at a Shrine alongside the Lunar Shard.'
                    : 'Gather wandering wisps across Glass Flats to awaken Moon Level 3.',
                detail: `Glass Flats wisps: ${Math.min(collected, required)} / ${required}`,
                progress: { current: Math.min(collected, required), total: required },
                canGuide: !ready && Boolean(ctx.resolveNearestWispTarget),
                guideCostStarlight: 1,
                resolveTarget: () => ctx.resolveNearestWispTarget?.() ?? null,
            };
        },
    },
    {
        id: 'glass_flats_lanterns',
        evaluate(ctx) {
            if (ctx.moonLevel < 2 || ctx.glassFlatsTeleportUnlocked) return null;
            const progress = ctx.getGlassLanternProgress();
            if (progress.total <= 0 || progress.lit >= progress.total) return null;
            if (
                progress.lit === 0 &&
                ctx.activeZoneId !== 'glass_flats_beach' &&
                !GLASS_FLATS_ZONES.includes(ctx.activeZoneId)
            ) {
                return null;
            }

            return {
                id: 'glass_flats_lanterns',
                title: 'Mirrors of the Salt Flats',
                poeticHint: 'Kindle the mirror lanterns',
                guidedMilestone:
                    'Light the Mirror Lanterns across Glass Flats and align Lunar Tide Shift to solidify mirage bridges.',
                detail: `Mirror lanterns: ${progress.lit} / ${progress.total}`,
                progress: { current: progress.lit, total: progress.total },
                canGuide: true,
                guideCostStarlight: 1,
                resolveTarget: (context) =>
                    resolveMultiZoneLanternTarget(context, GLASS_FLATS_ZONES, GLASS_BASIN_ZONE_ID),
            };
        },
    },
    {
        id: 'glass_flats_wayfinder',
        evaluate(ctx) {
            if (
                ctx.activeZoneId !== 'glass_flats_beach' &&
                !GLASS_FLATS_ZONES.includes(ctx.activeZoneId)
            ) {
                return null;
            }
            if (ctx.moonLevel < 2 || ctx.glassFlatsTeleportUnlocked) return null;
            const progress = ctx.getGlassLanternProgress();
            if (progress.total <= 0 || progress.lit < progress.total) return null;

            return {
                id: 'glass_flats_wayfinder',
                title: 'Awaken the Salt Flats Wayfinder',
                poeticHint: 'Awaken the basin wayfinder',
                guidedMilestone:
                    'All Glass Flats Mirror Lanterns are lit. Inspect the Wayfinder Map at the Starlight Mirror Basin Tea Pavilion to unlock travel.',
                canGuide: true,
                resolveTarget(context) {
                    if (context.activeZoneId === GLASS_BASIN_ZONE_ID) {
                        const groundY =
                            context.activeZone?.navigation.getSurfaceHeight(
                                GLASS_PAVILION_POS.x,
                                GLASS_PAVILION_POS.z,
                                false,
                            ) ?? 0.96;
                        return { x: GLASS_PAVILION_POS.x, y: groundY + 1.2, z: GLASS_PAVILION_POS.z };
                    }
                    if (context.activeZoneId === 'glass_flats_beach') {
                        return transitionTarget(context, 'glass_flats_shoal');
                    }
                    return transitionTarget(context, GLASS_BASIN_ZONE_ID);
                },
            };
        },
    },
    {
        id: 'glass_flats_lunar_shard',
        evaluate(ctx) {
            if (ctx.moonLevel !== 2 || ctx.lunarShardCollected) return null;
            const glassProg = ctx.getGlassLanternProgress();
            if (glassProg.total > 0 && glassProg.lit < glassProg.total) return null;

            return {
                id: 'glass_flats_lunar_shard',
                title: 'Crown of the Zenith Spire',
                poeticHint: 'Claim the Lunar Shard',
                guidedMilestone:
                    'Enter the unsealed Mirror Gate in Zenith Spire and claim the Lunar Shard at its peak altar.',
                canGuide: false,
                resolveTarget: () => null,
            };
        },
    },
    {
        id: 'moon_level_3_ascension',
        evaluate(ctx) {
            if (ctx.moonLevel !== 2 || !ctx.lunarShardCollected) return null;

            return {
                id: 'moon_level_3_ascension',
                title: 'Lunar Sovereignty',
                poeticHint: 'Ascend the Moon at a Shrine',
                guidedMilestone:
                    'Offer Glass Flats wisps at a Shrine to awaken Moon Level 3 and Lunar Glide.',
                canGuide: false,
                resolveTarget: () => null,
            };
        },
    },
    {
        id: 'sunken_valley_journey',
        evaluate(ctx) {
            if (ctx.moonLevel !== 3) return null;
            const inValley =
                ctx.activeZoneId === 'southern_current' || SUNKEN_VALLEY_ZONES.includes(ctx.activeZoneId);
            const offered = ctx.valleyWisps?.offered ?? 0;
            const required = ctx.valleyWisps?.required ?? 12;
            const ready = offered >= required && Boolean(ctx.valleyBellReady);
            if (ready) {
                return {
                    id: 'moon_level_4_ascension',
                    title: 'Heart of the Valley',
                    poeticHint: 'Pray at the Valley Shrine',
                    guidedMilestone:
                        'Offer the gathered soul wisps and pray at the Level 5 Valley Shrine to awaken Moon Level 4.',
                    canGuide: false,
                    resolveTarget: () => null,
                };
            }
            return {
                id: 'sunken_valley_journey',
                title: 'Currents From the South',
                poeticHint: inValley
                    ? 'Kindle lanterns & ring each Watchtower Bell'
                    : 'Follow the southern current from Open Shallows',
                guidedMilestone: inValley
                    ? 'Use Lunar Glide and Bamboo Spring Arches to reach Watchtower Bells, expose submerged ruins, and gather lingering soul wisps.'
                    : 'Inspect the waterlogged satchel in Open Shallows and cross the southern current with Lunar Glide.',
                canGuide: false,
                resolveTarget: () => null,
            };
        },
    },
    {
        id: 'trace_steps_paper_boats_pavilion',
        evaluate(ctx) {
            if (
                !ctx.isSpecialBoatPlayer ||
                ctx.moonLevel < 3 ||
                ctx.specialBoatStarted ||
                ctx.specialBoatQuestCompleted
            ) {
                return null;
            }
            return {
                id: 'trace_steps_paper_boats_pavilion',
                title: 'Trace Back Your Steps',
                poeticHint:
                    ctx.activeZoneId === TERRACE_ZONE_ID
                        ? 'Step onto the Terrace Meadow Pavilion'
                        : 'Return to Terrace Meadow Pavilion',
                guidedMilestone:
                    'Headphones recommended. Gather at the Terrace Meadow Tea Pavilion to awaken the drifting paper boats.',
                canGuide: true,
                resolveTarget(context) {
                    if (context.activeZoneId === TERRACE_ZONE_ID) {
                        const groundY =
                            context.activeZone?.navigation.getSurfaceHeight(
                                PAVILION_POS.x,
                                PAVILION_POS.z,
                                false,
                            ) ?? 1.72;
                        return { x: PAVILION_POS.x, y: groundY + 1.25, z: PAVILION_POS.z };
                    }
                    return resolveZoneHopTarget(context, TERRACE_ZONE_ID);
                },
            };
        },
    },
    {
        id: 'trace_steps_paper_boats',
        evaluate(ctx) {
            if (
                !ctx.isSpecialBoatPlayer ||
                ctx.moonLevel < 3 ||
                !ctx.specialBoatStarted ||
                ctx.specialBoatQuestCompleted
            ) {
                return null;
            }
            const visited = ctx.readSpecialBoats;
            const total = SPECIAL_BOAT_STOPS.length;
            const count = visited
                ? SPECIAL_BOAT_STOPS.filter((s) => visited.has(s.key)).length
                : 0;
            if (total === 0 || count >= total) return null;

            const remainingHere = SPECIAL_BOAT_STOPS.find(
                (s) => s.zoneId === ctx.activeZoneId && !visited?.has(s.key),
            );
            const nextStop =
                remainingHere ??
                SPECIAL_BOAT_STOPS.find((s) => !visited?.has(s.key)) ??
                SPECIAL_BOAT_STOPS[0]!;

            return {
                id: 'trace_steps_paper_boats',
                title: 'Trace Back Your Steps',
                poeticHint: remainingHere
                    ? count === 0
                        ? 'Put on headphones & find the paper boat on the water'
                        : 'Find the drifting paper boat on the water'
                    : `Seek the paper boat in ${nextStop.zoneLabel}`,
                guidedMilestone:
                    'Headphones recommended before reading your first note. Follow the Moon Guide to trace back your steps across every paper boat.',
                detail: `Paper boats read: ${count} / ${total}`,
                progress: { current: count, total },
                canGuide: true,
                resolveTarget(context) {
                    if (remainingHere && context.activeZone) {
                        let exact: QuestTarget | null = null;
                        let fallback: QuestTarget | null = null;
                        context.activeZone.root.traverse((obj) => {
                            if (!obj.userData.specialBoatOnly) return;
                            const bid =
                                typeof obj.userData.specialBoatId === 'string'
                                    ? obj.userData.specialBoatId
                                    : '';
                            if (bid === remainingHere.boatId) {
                                exact = {
                                    x: obj.position.x,
                                    y: obj.position.y + 0.9,
                                    z: obj.position.z,
                                };
                            } else if (
                                !fallback &&
                                (!bid || !visited?.has(makeSpecialBoatKey(context.activeZoneId, bid)))
                            ) {
                                fallback = {
                                    x: obj.position.x,
                                    y: obj.position.y + 0.9,
                                    z: obj.position.z,
                                };
                            }
                        });
                        if (exact ?? fallback) return exact ?? fallback;
                    }
                    return resolveZoneHopTarget(context, nextStop.zoneId);
                },
            };
        },
    },
];

export class QuestSystem {
    private readonly definitions: readonly QuestDefinition[];

    constructor(definitions: readonly QuestDefinition[] = TERRAIN_QUEST_DEFINITIONS) {
        this.definitions = definitions;
    }

    public evaluateAll(ctx: QuestContext): QuestSnapshot[] {
        const active: QuestSnapshot[] = [];
        for (const definition of this.definitions) {
            const snapshot = definition.evaluate(ctx);
            if (snapshot) active.push(snapshot);
        }
        return active;
    }

    public evaluate(ctx: QuestContext): QuestSnapshot | null {
        return this.evaluateAll(ctx)[0] ?? null;
    }
}
