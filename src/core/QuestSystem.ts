import type {
    LanternProgress,
    ZoneId,
    ZoneInstance,
    ZoneLanternPoint,
    ZoneTerrainHooks,
} from '../zones/ZoneTypes';
import { getCustomZoneManifest } from '../zones/customZone';
import { makeSpecialBoatKey, SPECIAL_BOAT_STOPS } from './specialBoatQuest';
import { LANTERN_PLACEMENTS } from '../zones/terraceMeadow/layout';
import { PAVILION_POS, PIER_CONFIG, PIER_MATH } from '../zones/terraceMeadow/terrain';
import rawQuestsData from './quests.json';

export type WispRegion = 'coral' | 'glass' | 'valley';

export interface QuestRequires {
    readonly activeInZones?: readonly ZoneId[];
    readonly excludeInZones?: readonly ZoneId[];
    readonly moonLevelMin?: number;
    readonly moonLevelMax?: number;
    readonly tideState?: 'any' | 'high' | 'low';
    readonly waterWalkUnlocked?: boolean;
    readonly coralIsleReached?: boolean;
    readonly coralTeleportUnlocked?: boolean;
    readonly glassFlatsTeleportUnlocked?: boolean;
    readonly valleyTeleportUnlocked?: boolean;
    readonly lunarShardCollected?: boolean;
    readonly valleyBellReady?: boolean;
    readonly requireAllLanternsLitInZones?: readonly ZoneId[];
    readonly requireAllLanternsExcludeIds?: readonly string[];
    readonly requireZeroLanternsLitInZones?: readonly ZoneId[];
    readonly requireAnyProgressOrInZones?: readonly ZoneId[];
    readonly requireLanternLit?: {
        readonly zoneId: ZoneId;
        readonly lanternId: string;
        readonly lit: boolean;
    };
    readonly requireWispsReady?: WispRegion;
    readonly requireWispsOffered?: WispRegion;
    readonly requireVisitedZones?: readonly ZoneId[];
    readonly requireNotVisitedZones?: readonly ZoneId[];
    readonly requireWatchtowerBellsRung?: readonly ZoneId[];
    readonly requireCompletedQuests?: readonly string[];
}

export interface QuestObjective {
    readonly kind:
        | 'none'
        | 'lanterns'
        | 'wisps'
        | 'lanternId'
        | 'reachZone'
        | 'watchtowerBell'
        | 'eventFlag';
    readonly scopedZones?: readonly ZoneId[];
    readonly excludeLanternIds?: readonly string[];
    readonly lanternId?: string;
    readonly eventKey?: string;
    readonly wispRegion?: WispRegion;
    readonly requiredCount?: number;
}

export interface QuestGuideTarget {
    readonly kind:
        | 'none'
        | 'point'
        | 'nearestUnlitLantern'
        | 'nearestWisp'
        | 'zoneTransition'
        | 'bell'
        | 'pier'
        | 'lanternId';
    readonly zoneId?: ZoneId;
    readonly x?: number;
    readonly y?: number;
    readonly z?: number;
    readonly lanternId?: string;
}

export interface QuestGuideConfig {
    readonly canGuide: boolean;
    readonly costStarlight?: number;
    readonly target: QuestGuideTarget;
}

export interface QuestTemplateSpec {
    readonly id: string;
    readonly title: string;
    readonly poeticHint: string;
    readonly guidedMilestone: string;
    readonly detailLabel?: string;
    readonly outsideScopedHint?: string;
    readonly outsideScopedMilestone?: string;
    readonly autoTrack?: boolean;
    readonly requires?: QuestRequires;
    readonly objective?: QuestObjective;
    readonly guide?: QuestGuideConfig;
}

export interface QuestContext {
    readonly activeZoneId: ZoneId;
    readonly activeZone: ZoneInstance | null;
    readonly isHighTide: boolean;
    readonly isDeepTide?: boolean;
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
    readonly isWispCollected?: (wispKey: string) => boolean;
    readonly visitedZones?: ReadonlySet<ZoneId>;
    readonly rungWatchtowerBells?: ReadonlySet<ZoneId>;
    readonly unlockedMoments?: ReadonlySet<string>;
    readonly unlockedInstruments?: ReadonlySet<string>;
    readonly completedQuests?: ReadonlySet<string>;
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
    readonly autoTrack?: boolean;
    readonly resolveTarget: (ctx: QuestContext) => QuestTarget | null;
}

export interface QuestDefinition {
    readonly id: string;
    evaluate(ctx: QuestContext): QuestSnapshot | null;
}

const TERRACE_ZONE_ID = 'terraceMeadow';

const TERRACE_LANTERN_LOOKUPS = new Map<string, ZoneLanternPoint>(
    LANTERN_PLACEMENTS.map((l) => [l.id, { id: l.id, x: l.x, z: l.z }]),
);

// Mutable runtime list loaded from quests.json (updated live by SceneEditor in dev)
let runtimeQuestTemplates: QuestTemplateSpec[] = Array.isArray(
    (rawQuestsData as { quests?: unknown }).quests,
)
    ? ((rawQuestsData as { quests: QuestTemplateSpec[] }).quests.map((q) => structuredClone(q)))
    : [];

export function getQuestTemplates(): readonly QuestTemplateSpec[] {
    return runtimeQuestTemplates;
}

export function setQuestTemplates(next: readonly QuestTemplateSpec[]): void {
    runtimeQuestTemplates = next.map((q) => structuredClone(q));
}

export function getZoneLanternIds(zoneId: ZoneId, excludeIds?: readonly string[]): readonly string[] {
    const excluded = excludeIds && excludeIds.length > 0 ? new Set(excludeIds) : null;
    if (zoneId === TERRACE_ZONE_ID) {
        return LANTERN_PLACEMENTS.map((l) => l.id).filter((id) => !excluded?.has(id));
    }
    const entry = getCustomZoneManifest().find((m) => m.id === zoneId);
    if (!entry) return [];
    return excluded ? entry.lanternIds.filter((id) => !excluded.has(id)) : entry.lanternIds;
}

export function getZoneWispIds(zoneId: ZoneId): readonly string[] {
    const entry = getCustomZoneManifest().find((m) => m.id === zoneId);
    return entry?.wispIds ?? [];
}

/** Auto-detects total lanterns and wisps across any arbitrary list of scoped zones. */
export function getScopedZoneStats(
    zoneIds: readonly ZoneId[],
    excludeLanternIds?: readonly string[],
): { readonly lanterns: number; readonly wisps: number } {
    let lanterns = 0;
    let wisps = 0;
    for (const zId of zoneIds) {
        lanterns += getZoneLanternIds(zId, excludeLanternIds).length;
        wisps += getZoneWispIds(zId).length;
    }
    return { lanterns, wisps };
}

function getScopedLanternProgress(
    ctx: QuestContext,
    zoneIds: readonly ZoneId[],
    excludeIds?: readonly string[],
): LanternProgress {
    let lit = 0;
    let total = 0;
    for (const zId of zoneIds) {
        const ids = getZoneLanternIds(zId, excludeIds);
        if (ids.length > 0) {
            total += ids.length;
            for (const lid of ids) {
                if (ctx.isLanternLit(zId, lid)) lit++;
            }
        } else {
            const p = ctx.getZoneLanternProgress(zId);
            lit += p.lit;
            total += p.total;
        }
    }
    return { lit, total };
}

function getScopedWispProgress(
    ctx: QuestContext,
    zoneIds: readonly ZoneId[],
    region?: WispRegion,
    requiredOverride?: number,
): { readonly collected: number; readonly offered: number; readonly required: number } {
    const regionData =
        region === 'coral'
            ? ctx.coralWisps
            : region === 'glass'
              ? ctx.glassWisps
              : region === 'valley'
                ? ctx.valleyWisps
                : undefined;

    if (zoneIds.length > 0 && ctx.isWispCollected) {
        let collected = 0;
        let total = 0;
        for (const zId of zoneIds) {
            const ids = getZoneWispIds(zId);
            total += ids.length;
            for (const wid of ids) {
                if (ctx.isWispCollected(wid)) collected++;
            }
        }
        const required = requiredOverride ?? regionData?.required ?? total;
        const offered = regionData?.offered ?? 0;
        return { collected, offered, required };
    }

    if (regionData) {
        return {
            collected: regionData.collected,
            offered: regionData.offered,
            required: requiredOverride ?? regionData.required,
        };
    }

    const total = getScopedZoneStats(zoneIds).wisps;
    return { collected: 0, offered: 0, required: requiredOverride ?? total };
}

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

/** Builds a zone adjacency graph from painted custom-zone transitions + built-in links and finds the next hop via BFS. */
function findNextZoneHop(fromZone: ZoneId, destinationZone: ZoneId): ZoneId | null {
    if (fromZone === destinationZone) return null;

    const adj = new Map<ZoneId, Set<ZoneId>>();
    const addEdge = (a: ZoneId, b: ZoneId): void => {
        if (!adj.has(a)) adj.set(a, new Set());
        adj.get(a)!.add(b);
    };

    // Built-in zone links
    addEdge('terraceMeadow', 'openShallows');
    addEdge('openShallows', 'terraceMeadow');
    addEdge('openShallows', 'coral_isle_beach');
    addEdge('openShallows', 'southern_shallows');

    for (const entry of getCustomZoneManifest()) {
        for (const target of entry.transitionTargets ?? []) {
            addEdge(entry.id, target);
        }
    }

    const visited = new Set<ZoneId>([fromZone]);
    const queue: Array<{ zone: ZoneId; firstHop: ZoneId }> = [];
    for (const neighbor of adj.get(fromZone) ?? []) {
        if (neighbor === destinationZone) return neighbor;
        visited.add(neighbor);
        queue.push({ zone: neighbor, firstHop: neighbor });
    }

    while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const neighbor of adj.get(cur.zone) ?? []) {
            if (neighbor === destinationZone) return cur.firstHop;
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push({ zone: neighbor, firstHop: cur.firstHop });
            }
        }
    }

    return null;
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
    if (point) {
        const groundY = ctx.activeZone?.navigation.getSurfaceHeight(point.x, point.z, false) ?? 0;
        return { x: point.x, y: groundY + 1.3, z: point.z };
    }
    if (ctx.activeZoneId === TERRACE_ZONE_ID && targetZone === 'openShallows') {
        return pierCrossingTarget(ctx);
    }
    if (ctx.activeZoneId === 'openShallows' && targetZone === TERRACE_ZONE_ID) {
        const sp = ctx.activeZone?.spawnPoint;
        const x = sp ? sp.x - PIER_MATH.dirX * 2.5 : -11.5;
        const z = sp ? sp.z - PIER_MATH.dirZ * 2.5 : -8.5;
        return { x, y: 1.5, z };
    }
    return null;
}

function resolveZoneHopTarget(context: QuestContext, destinationZone: ZoneId): QuestTarget | null {
    if (context.activeZoneId === destinationZone) return null;
    const direct = transitionTarget(context, destinationZone);
    if (direct) return direct;
    const hop = findNextZoneHop(context.activeZoneId, destinationZone);
    return hop ? transitionTarget(context, hop) : null;
}

function bellTarget(ctx: QuestContext): QuestTarget | null {
    if (ctx.activeZoneId === TERRACE_ZONE_ID && ctx.activeZone?.bellPoint) {
        const bell = ctx.activeZone.bellPoint;
        return { x: bell.x, y: bell.y + 0.55, z: bell.z };
    }
    return resolveZoneHopTarget(ctx, TERRACE_ZONE_ID);
}

function pierCrossingTarget(ctx: QuestContext): QuestTarget | null {
    if (ctx.activeZoneId !== TERRACE_ZONE_ID) {
        return resolveZoneHopTarget(ctx, TERRACE_ZONE_ID);
    }
    const crossing = PIER_MATH.localToWorld(PIER_CONFIG.length + 1.5, 0);
    return {
        x: crossing.x,
        y: PIER_MATH.getDeckY(PIER_CONFIG.length) + 1.35,
        z: crossing.z,
    };
}

function resolveScopedLanternTarget(
    ctx: QuestContext,
    scopedZones: readonly ZoneId[],
    fallbackZone?: ZoneId,
    excludeLanternIds?: readonly string[],
): QuestTarget | null {
    const excluded = excludeLanternIds && excludeLanternIds.length > 0 ? new Set(excludeLanternIds) : null;

    if (scopedZones.includes(ctx.activeZoneId)) {
        const pointsHere: ZoneLanternPoint[] =
            ctx.activeZoneId === TERRACE_ZONE_ID
                ? LANTERN_PLACEMENTS.map((l) => ({ id: l.id, x: l.x, z: l.z }))
                : [...(ctx.activeZone?.lanternPoints ?? [])];
        const unlitHere = pointsHere.filter(
            (p) => !excluded?.has(p.id) && !ctx.isLanternLit(ctx.activeZoneId, p.id),
        );
        if (unlitHere.length > 0) {
            const nearest = nearestLantern(unlitHere, ctx.playerX, ctx.playerZ);
            return nearest ? pointTarget(ctx, nearest) : null;
        }
    }

    for (const zId of scopedZones) {
        if (zId === ctx.activeZoneId) continue;
        const prog = getScopedLanternProgress(ctx, [zId], excludeLanternIds);
        if (prog.total > 0 && prog.lit < prog.total) {
            const hop = resolveZoneHopTarget(ctx, zId);
            if (hop) return hop;
        }
    }

    if (fallbackZone && ctx.activeZoneId !== fallbackZone) {
        return resolveZoneHopTarget(ctx, fallbackZone);
    }
    return null;
}

function resolveScopedWispTarget(
    ctx: QuestContext,
    scopedZones: readonly ZoneId[],
    fallbackZone?: ZoneId,
): QuestTarget | null {
    if (scopedZones.length === 0) {
        return ctx.resolveNearestWispTarget?.() ?? null;
    }

    if (scopedZones.includes(ctx.activeZoneId) && ctx.activeZone) {
        const spots = ctx.activeZone.wispSpots ?? [];
        let best: { x: number; y: number; z: number; distSq: number } | null = null;
        for (const s of spots) {
            const key = `${ctx.activeZoneId}:${s.id}`;
            if (ctx.isWispCollected?.(key)) continue;
            const dx = s.x - ctx.playerX;
            const dz = s.z - ctx.playerZ;
            const distSq = dx * dx + dz * dz;
            if (!best || distSq < best.distSq) {
                best = { x: s.x, y: s.y, z: s.z, distSq };
            }
        }
        if (best) return { x: best.x, y: best.y, z: best.z };
    }

    if (ctx.isWispCollected) {
        for (const zId of scopedZones) {
            if (zId === ctx.activeZoneId) continue;
            const ids = getZoneWispIds(zId);
            if (ids.some((wid) => !ctx.isWispCollected!(wid))) {
                const hop = resolveZoneHopTarget(ctx, zId);
                if (hop) return hop;
            }
        }
    }

    const fallback = fallbackZone ?? scopedZones[0];
    if (fallback && ctx.activeZoneId !== fallback) {
        return resolveZoneHopTarget(ctx, fallback);
    }
    return ctx.resolveNearestWispTarget?.() ?? null;
}

function checkRequires(ctx: QuestContext, req: QuestRequires | undefined): boolean {
    if (!req) return true;
    if (req.activeInZones && req.activeInZones.length > 0 && !req.activeInZones.includes(ctx.activeZoneId)) {
        return false;
    }
    if (req.excludeInZones && req.excludeInZones.includes(ctx.activeZoneId)) {
        return false;
    }
    if (req.moonLevelMin !== undefined && ctx.moonLevel < req.moonLevelMin) return false;
    if (req.moonLevelMax !== undefined && ctx.moonLevel > req.moonLevelMax) return false;
    if (req.tideState === 'high' && !ctx.isHighTide) return false;
    if (req.tideState === 'low' && ctx.isHighTide) return false;
    if (req.waterWalkUnlocked !== undefined && ctx.waterWalkUnlocked !== req.waterWalkUnlocked) {
        return false;
    }
    if (req.coralIsleReached !== undefined && ctx.coralIsleReached !== req.coralIsleReached) {
        return false;
    }
    if (
        req.coralTeleportUnlocked !== undefined &&
        ctx.coralTeleportUnlocked !== req.coralTeleportUnlocked
    ) {
        return false;
    }
    if (
        req.glassFlatsTeleportUnlocked !== undefined &&
        ctx.glassFlatsTeleportUnlocked !== req.glassFlatsTeleportUnlocked
    ) {
        return false;
    }
    if (
        req.valleyTeleportUnlocked !== undefined &&
        Boolean(ctx.valleyTeleportUnlocked) !== req.valleyTeleportUnlocked
    ) {
        return false;
    }
    if (req.lunarShardCollected !== undefined && ctx.lunarShardCollected !== req.lunarShardCollected) {
        return false;
    }
    if (req.valleyBellReady !== undefined && Boolean(ctx.valleyBellReady) !== req.valleyBellReady) {
        return false;
    }
    if (req.requireAllLanternsLitInZones && req.requireAllLanternsLitInZones.length > 0) {
        const prog = getScopedLanternProgress(
            ctx,
            req.requireAllLanternsLitInZones,
            req.requireAllLanternsExcludeIds,
        );
        if (prog.total <= 0 || prog.lit < prog.total) return false;
    }
    if (req.requireZeroLanternsLitInZones && req.requireZeroLanternsLitInZones.length > 0) {
        const prog = getScopedLanternProgress(ctx, req.requireZeroLanternsLitInZones);
        if (prog.lit > 0) return false;
    }
    if (req.requireLanternLit) {
        const isLit = ctx.isLanternLit(req.requireLanternLit.zoneId, req.requireLanternLit.lanternId);
        if (isLit !== req.requireLanternLit.lit) return false;
    }
    if (req.requireWispsReady) {
        const w =
            req.requireWispsReady === 'coral'
                ? ctx.coralWisps
                : req.requireWispsReady === 'glass'
                  ? ctx.glassWisps
                  : ctx.valleyWisps;
        if (!w || w.collected < w.required) return false;
    }
    if (req.requireWispsOffered) {
        const w =
            req.requireWispsOffered === 'coral'
                ? ctx.coralWisps
                : req.requireWispsOffered === 'glass'
                  ? ctx.glassWisps
                  : ctx.valleyWisps;
        if (!w || w.offered < w.required) return false;
    }
    if (req.requireVisitedZones && req.requireVisitedZones.length > 0) {
        for (const zId of req.requireVisitedZones) {
            if (ctx.activeZoneId !== zId && !ctx.visitedZones?.has(zId)) return false;
        }
    }
    if (req.requireNotVisitedZones && req.requireNotVisitedZones.length > 0) {
        for (const zId of req.requireNotVisitedZones) {
            if (ctx.activeZoneId === zId || ctx.visitedZones?.has(zId)) return false;
        }
    }
    if (req.requireWatchtowerBellsRung && req.requireWatchtowerBellsRung.length > 0) {
        for (const zId of req.requireWatchtowerBellsRung) {
            if (!ctx.rungWatchtowerBells?.has(zId)) return false;
        }
    }
    if (req.requireCompletedQuests && req.requireCompletedQuests.length > 0) {
        for (const qId of req.requireCompletedQuests) {
            if (!isQuestCompletedById(qId, ctx)) return false;
        }
    }
    return true;
}

function isEventKeySatisfied(eventKey: string | undefined, ctx: QuestContext): boolean {
    if (!eventKey) return false;
    const key = eventKey.trim();
    if (!key) return false;
    switch (key) {
        case 'deepTide':
            return Boolean(ctx.isDeepTide);
        case 'lowTide':
            return !ctx.isHighTide;
        case 'waterWalkUnlocked':
            return ctx.waterWalkUnlocked;
        case 'coralIsleReached':
            return ctx.coralIsleReached;
        case 'coralTeleportUnlocked':
            return ctx.coralTeleportUnlocked;
        case 'glassFlatsTeleportUnlocked':
            return ctx.glassFlatsTeleportUnlocked;
        case 'valleyTeleportUnlocked':
            return Boolean(ctx.valleyTeleportUnlocked);
        case 'lunarShardCollected':
            return ctx.lunarShardCollected;
        case 'moonLevel:2':
            return ctx.moonLevel >= 2;
        case 'moonLevel:3':
            return ctx.moonLevel >= 3;
        case 'moonLevel:4':
            return ctx.moonLevel >= 4;
        default:
            if (key.startsWith('moment:')) {
                return Boolean(ctx.unlockedMoments?.has(key.slice('moment:'.length)));
            }
            if (key.startsWith('instrument:')) {
                return Boolean(ctx.unlockedInstruments?.has(key.slice('instrument:'.length)));
            }
            if (key.startsWith('bell:')) {
                return Boolean(ctx.rungWatchtowerBells?.has(key.slice('bell:'.length)));
            }
            return false;
    }
}

export function isQuestObjectiveCompleted(spec: QuestTemplateSpec, ctx: QuestContext): boolean {
    const obj = spec.objective;
    if (!obj || obj.kind === 'none') return false;
    const scopedZones = obj.scopedZones ?? [];
    if (obj.kind === 'reachZone') {
        return (
            scopedZones.length > 0 &&
            scopedZones.some((zId) => ctx.activeZoneId === zId || Boolean(ctx.visitedZones?.has(zId)))
        );
    }
    if (obj.kind === 'watchtowerBell') {
        if (scopedZones.length === 0) return false;
        const rung = scopedZones.filter((zId) => ctx.rungWatchtowerBells?.has(zId)).length;
        const target = obj.requiredCount ?? scopedZones.length;
        return target > 0 && rung >= target;
    }
    if (obj.kind === 'eventFlag') {
        return isEventKeySatisfied(obj.eventKey, ctx);
    }
    if (obj.kind === 'lanterns') {
        const prog = getScopedLanternProgress(ctx, scopedZones, obj.excludeLanternIds);
        const targetTotal = obj.requiredCount ?? prog.total;
        return targetTotal > 0 && prog.lit >= targetTotal;
    }
    if (obj.kind === 'lanternId') {
        const zId = scopedZones[0] ?? TERRACE_ZONE_ID;
        return Boolean(obj.lanternId && ctx.isLanternLit(zId, obj.lanternId));
    }
    if (obj.kind === 'wisps') {
        const wp = getScopedWispProgress(ctx, scopedZones, obj.wispRegion, obj.requiredCount);
        return wp.required > 0 && (wp.offered >= wp.required || wp.collected >= wp.required);
    }
    return false;
}

export function isQuestCompletedById(questId: string, ctx: QuestContext): boolean {
    if (ctx.completedQuests?.has(questId)) return true;
    const spec = runtimeQuestTemplates.find((q) => q.id === questId);
    if (!spec) return false;
    if (isQuestObjectiveCompleted(spec, ctx)) return true;

    // For flag/milestone quests (objective.kind === 'none'), also detect completion when the
    // player has already progressed past the quest's own ceiling/unearned flag requirements.
    if (!spec.objective || spec.objective.kind === 'none') {
        const req = spec.requires;
        if (req) {
            if (req.moonLevelMax !== undefined && ctx.moonLevel > req.moonLevelMax) return true;
            if (req.waterWalkUnlocked === false && ctx.waterWalkUnlocked) return true;
            if (req.coralIsleReached === false && ctx.coralIsleReached) return true;
            if (req.coralTeleportUnlocked === false && ctx.coralTeleportUnlocked) return true;
            if (req.glassFlatsTeleportUnlocked === false && ctx.glassFlatsTeleportUnlocked) return true;
            if (req.valleyTeleportUnlocked === false && Boolean(ctx.valleyTeleportUnlocked)) return true;
            if (req.lunarShardCollected === false && ctx.lunarShardCollected) return true;
        }
    }
    return false;
}

function evaluateTemplateQuest(spec: QuestTemplateSpec, ctx: QuestContext): QuestSnapshot | null {
    if (!checkRequires(ctx, spec.requires)) return null;

    const obj = spec.objective ?? { kind: 'none' };
    const scopedZones = obj.scopedZones ?? [];
    let progress: { readonly current: number; readonly total: number } | undefined;
    let detail: string | undefined;

    if (obj.kind === 'lanterns') {
        const prog = getScopedLanternProgress(ctx, scopedZones, obj.excludeLanternIds);
        const targetTotal = obj.requiredCount ?? prog.total;
        if (targetTotal <= 0 || prog.lit >= targetTotal) return null;
        if (
            spec.requires?.requireAnyProgressOrInZones &&
            spec.requires.requireAnyProgressOrInZones.length > 0 &&
            prog.lit === 0 &&
            !spec.requires.requireAnyProgressOrInZones.includes(ctx.activeZoneId)
        ) {
            return null;
        }
        progress = { current: prog.lit, total: targetTotal };
        detail = `${spec.detailLabel ?? 'Lanterns'}: ${prog.lit} / ${targetTotal}`;
    } else if (obj.kind === 'lanternId') {
        const zId = scopedZones[0] ?? TERRACE_ZONE_ID;
        const lid = obj.lanternId ?? '';
        if (!lid || ctx.isLanternLit(zId, lid)) return null;
        progress = { current: 0, total: 1 };
        detail = `${spec.detailLabel ?? 'Lantern'}: unlit`;
    } else if (obj.kind === 'reachZone') {
        if (scopedZones.length > 0) {
            const reached = scopedZones.some(
                (zId) => ctx.activeZoneId === zId || Boolean(ctx.visitedZones?.has(zId)),
            );
            if (reached) return null;
        }
    } else if (obj.kind === 'watchtowerBell') {
        if (scopedZones.length > 0) {
            const rung = scopedZones.filter((zId) => ctx.rungWatchtowerBells?.has(zId)).length;
            const target = obj.requiredCount ?? scopedZones.length;
            if (target > 0 && rung >= target) return null;
            if (target > 1) {
                progress = { current: rung, total: target };
                detail = `${spec.detailLabel ?? 'Watchtower Bells'}: ${rung} / ${target}`;
            }
        }
    } else if (obj.kind === 'eventFlag') {
        if (ctx.completedQuests?.has(spec.id) || isEventKeySatisfied(obj.eventKey, ctx)) return null;
    } else if (obj.kind === 'wisps') {
        const wp = getScopedWispProgress(ctx, scopedZones, obj.wispRegion, obj.requiredCount);
        if (wp.required <= 0 || wp.offered >= wp.required || wp.collected >= wp.required) {
            return null;
        }
        const cur = Math.min(wp.collected, wp.required);
        progress = { current: cur, total: wp.required };
        detail = `${spec.detailLabel ?? 'Wisps'}: ${cur} / ${wp.required}`;
    }

    const inScoped = scopedZones.length === 0 || scopedZones.includes(ctx.activeZoneId);
    const poeticHint = !inScoped && spec.outsideScopedHint ? spec.outsideScopedHint : spec.poeticHint;
    const guidedMilestone =
        !inScoped && spec.outsideScopedMilestone ? spec.outsideScopedMilestone : spec.guidedMilestone;

    const guide = spec.guide;
    const canGuide = Boolean(guide?.canGuide);
    const guideCostStarlight =
        guide?.costStarlight && guide.costStarlight > 0 ? guide.costStarlight : undefined;

    const resolveTarget = (context: QuestContext): QuestTarget | null => {
        if (!guide || !guide.canGuide) return null;
        const t = guide.target;
        switch (t.kind) {
            case 'none':
                return null;
            case 'bell':
                return bellTarget(context);
            case 'pier':
                return pierCrossingTarget(context);
            case 'zoneTransition':
                return t.zoneId ? resolveZoneHopTarget(context, t.zoneId) : null;
            case 'point': {
                const destZone = t.zoneId ?? context.activeZoneId;
                if (context.activeZoneId !== destZone) {
                    return resolveZoneHopTarget(context, destZone);
                }
                const px = t.x ?? 0;
                const pz = t.z ?? 0;
                const py =
                    typeof t.y === 'number'
                        ? t.y
                        : (context.activeZone?.navigation.getSurfaceHeight(px, pz, false) ?? 0) + 1.2;
                return { x: px, y: py, z: pz };
            }
            case 'lanternId': {
                const destZone = t.zoneId ?? TERRACE_ZONE_ID;
                if (context.activeZoneId !== destZone) {
                    return resolveZoneHopTarget(context, destZone);
                }
                const lid = t.lanternId ?? obj.lanternId ?? '';
                const pt = lanternPointFor(context, lid);
                return pt ? pointTarget(context, pt) : null;
            }
            case 'nearestUnlitLantern':
                return resolveScopedLanternTarget(
                    context,
                    scopedZones.length > 0 ? scopedZones : t.zoneId ? [t.zoneId] : [],
                    t.zoneId,
                    obj.excludeLanternIds,
                );
            case 'nearestWisp':
                return resolveScopedWispTarget(context, scopedZones, t.zoneId);
        }
    };

    return {
        id: spec.id,
        title: spec.title,
        poeticHint,
        guidedMilestone,
        detail,
        progress,
        canGuide,
        guideCostStarlight,
        autoTrack: spec.autoTrack,
        resolveTarget,
    };
}

// Special player-specific paper boat quest kept alongside declarative quests
const SPECIAL_QUEST_DEFINITIONS: readonly QuestDefinition[] = [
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
    private readonly customDefinitions: readonly QuestDefinition[] | null;

    constructor(definitions?: readonly QuestDefinition[]) {
        this.customDefinitions = definitions ?? null;
    }

    public evaluateAll(ctx: QuestContext): QuestSnapshot[] {
        const active: QuestSnapshot[] = [];
        if (this.customDefinitions) {
            for (const definition of this.customDefinitions) {
                const snapshot = definition.evaluate(ctx);
                if (snapshot) active.push(snapshot);
            }
            return active;
        }
        for (const spec of runtimeQuestTemplates) {
            const snapshot = evaluateTemplateQuest(spec, ctx);
            if (snapshot) active.push(snapshot);
        }
        for (const special of SPECIAL_QUEST_DEFINITIONS) {
            const snapshot = special.evaluate(ctx);
            if (snapshot) active.push(snapshot);
        }
        return active;
    }

    public evaluate(ctx: QuestContext): QuestSnapshot | null {
        return this.evaluateAll(ctx)[0] ?? null;
    }
}
