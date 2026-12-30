import './ui/styles/main.css';
import './ui/styles/ui-themes.css';
import * as THREE from 'three';
import { type DiurnalPhase } from './assets/palettes/timePalettes';
import {
    CHRISTMAS_TREE_ITEM_ID,
    DEFAULT_HAIR_ID,
    DEFAULT_HEAD_ACCESSORY_ID,
    DEFAULT_OUTFIT_ID,
    INSTRUMENT_IDS,
    INSTRUMENTS,
    MOON_GLIDE_COOLDOWN_MS,
    MOON_GLIDE_DURATION_MS,
    MOON_LV2_WISP_COST,
    MOON_LV3_TIDE_COOLDOWN_MS,
    MOON_LV3_TIDEWALK_COOLDOWN_MS,
    MOON_LV3_WISP_COST,
    MOON_LV4_GLIDE_COOLDOWN_MS,
    MOON_LV4_GLIDE_DURATION_MS,
    MOON_LV4_TIDE_COOLDOWN_MS,
    MOON_LV4_TIDEWALK_COOLDOWN_MS,
    MOON_LV4_WISP_COST,
    MOON_REVIVE_COST_STARLIGHT,
    MOON_REVIVE_COST_SUNMOTES,
    MOON_REVIVE_WINDOW_MS,
    MOON_TIDE_COOLDOWN_MS,
    MOON_WATERWALK_COOLDOWN_MS,
    MOON_WATERWALK_DURATION_MS,
    DOUBLE_BENCH_ITEM_ID,
    PAPER_BOAT_ITEM_ID,
    SCRYING_CRYSTAL_ITEM_ID,
    SEASONAL_COSMETIC_IDS,
    SHRINE_APPEARANCE_IDS,
    SHRINE_CATALOG,
    STILL_MIRROR_BLESSING_ID,
    STILL_MIRROR_DURATION_MS,
    VALLEY_ARTIFACTS,
    WOODS_FOG_CLEAR_BLESSING_ID,
    WOODS_FOG_CLEAR_DURATION_MS,
    isCloakId,
    isInstrumentId,
    isOutfitId,
    type CloakId,
    type HairId,
    type HeadAccessoryId,
    type InstrumentId,
    type OutfitId,
} from './assets/palettes/cosmetics';
import { isHeadAccessoryId } from './entities/wanderer/accessories/HeadAccessory';
import { isHairId } from './entities/wanderer/hair/HairStyle';
import {
    applyFogClearingToObject,
    MistField,
    updateFogClearLights,
    type FogClearPoint,
} from './assets/prefabs/MistField';
import {
    ChristmasTreeProp,
    type TreeLightsStyle,
    type TreeOrnamentId,
    type TreeTopperId,
} from './assets/prefabs/ChristmasTreeProp';
import { DoubleBenchProp } from './assets/prefabs/DoubleBenchProp';
import { PaperBoat, type PaperBoatVariant } from './assets/prefabs/PaperBoat';
import { ScryingCrystal } from './assets/prefabs/ScryingCrystal';
import {
    PropPlacementController,
    type PlaceablePropKind,
    type PropPlacementPose,
} from './ui/PropPlacementController';
import { ValleyMemoryApparition } from './assets/prefabs/ValleyMemoryApparition';
import {
    isSpecialBoatEmail,
    makeSpecialBoatKey,
    SPECIAL_BOAT_STOPS,
    SpecialMusicPlayer,
    type InboxCategoryEntry,
} from './core/specialBoatQuest';
import { AtmosphereSystem } from './environment/AtmosphereSystem';
import {
    AudioEngine,
    DEFAULT_SOUNDSCAPE_MIX,
    type FootstepSurface,
    type SoundscapeMix,
} from './environment/AudioEngine';
import { FULL_DAY_CYCLE_SECONDS, ResourceSystem } from './environment/ResourceSystem';
import { ForestWispSystem } from './environment/ForestWispSystem';
import { RareMomentSystem } from './systems/RareMomentSystem';
import { WinterZoneOverlay } from './systems/WinterZoneOverlay';
import {
    CHRISTMAS_MOMENT_BY_ID,
    getChristmasMomentsForZone,
    isChristmasSeasonActive,
} from './data/christmasMoments';
import { isTideLevel, TideSystem, type TideLevel } from './environment/TideSystem';
import { SkySystem } from './environment/SkySystem';
import { WaterSystem } from './environment/WaterSystem';
import { WeatherParticles } from './environment/WeatherParticles';
import { InteractableManager } from './entities/InteractableManager';
import { CinematicDirector } from './core/CinematicDirector';
import { findWaterSkipTarget, ProjectileSystem } from './entities/Projectiles';
import { RemoteWandererManager } from './entities/RemoteWanderers';
import { SparkBurstManager } from './entities/wanderer/SocialVisuals';
import { Wanderer, type ZoneNavigationContext } from './entities/Wanderer';
import { ZoneManager } from './zones/ZoneManager';
import type { ZoneId, ZoneInstance } from './zones/ZoneTypes';
import { terraceMeadowZone } from './zones/terraceMeadow';
import { openShallowsZone } from './zones/openShallows';
import {
    buildCustomZoneDefinition,
    CORAL_WOODS_ZONES,
    getCustomZoneLoaders,
    getCustomZoneManifest,
    GLASS_FLATS_ZONES,
    SUNKEN_VALLEY_ZONES,
} from './zones/customZone';
import { LANTERN_PLACEMENTS } from './zones/terraceMeadow/layout';
import terracePlacedProps from './zones/terraceMeadow/placedProps.json';
import type { PlacedPropSpec } from './zones/placedProps';
import { HudController } from './ui/HudController';
import { CustomizationDrawer } from './ui/CustomizationDrawer';
import type { InstrumentOverlay } from './ui/InstrumentOverlay';
import {
    GRAPHICS_PRESET_SETTINGS,
    MOBILE_DEFAULT_GRAPHICS,
    SettingsDrawer,
    type DetailTier,
    type FpsCap,
    type GraphicsQuality,
    type GraphicsSettings,
    type ResolutionTier,
    type ShadowTier,
} from './ui/SettingsDrawer';
import type { FieldJournal, FieldJournalView } from './ui/FieldJournal';
import { InboxPanel } from './ui/InboxPanel';
import { UnifiedMenu } from './ui/UnifiedMenu';
import { JourneyDrawer } from './ui/JourneyDrawer';
import type { PocketConsoleModal } from './ui/PocketConsoleModal';
import type { TreeDecoratorModal } from './ui/TreeDecoratorModal';
import {
    CONSOLE_GAMES,
    createEmptyMinigameRecord,
    type ConsoleGameId,
    type LocalMinigameRecord,
} from './minigames/consoleGames';
import {
    QuestSystem,
    findTransitionCentroid,
    getQuestTemplates,
    isQuestCompletedById,
    type QuestContext,
    type QuestSnapshot,
} from './core/QuestSystem';
import { MoonGuideWisp } from './entities/MoonGuideWisp';
import { KitsuneShrineMaiden } from './entities/KitsuneShrineMaiden';
import { CurrentMinnows } from './entities/wildlife/CurrentMinnows';
import { PerfOverlay } from './ui/PerfOverlay';
import { ShrineModal } from './ui/ShrineModal';
import { MoonDrawer } from './ui/MoonDrawer';
import { EntryPortal } from './ui/EntryPortal';
import { FriendshipModal } from './ui/FriendshipModal';
import { FriendsDrawer } from './ui/FriendsDrawer';
import { CoopBanner, FriendsChatOverlay } from './ui/FriendsChatOverlay';
import { TouchJoystick } from './ui/TouchJoystick';
import { FRIENDSHIP_NODES_BY_ID, type FriendshipNodeSpec } from './assets/palettes/friendships';
import {
    deletePlayerMail,
    ensureFreshSession,
    fetchFriendsList,
    fetchFriendshipUnlocks,
    fetchOrCreateProfile,
    fetchPlayerMail,
    fetchPlayerSave,
    getCurrentSession,
    markPlayerMailRead,
    sendPlayerMail,
    signOutAccount,
    unlockFriendshipNode,
    upsertPlayerSave,
    type PlayerMailRecord,
    type PlayerProfile,
} from './net/supabaseClient';
import {
    clearCachedAccount,
    clearCachedLeaderboards,
    clearPendingScores,
    flushOfflineScores,
    isOfflineSaveDirty,
    loadCachedAccount,
    saveCachedAccount,
    setOfflineSaveDirty,
    type CachedOfflineAccount,
} from './net/offlineLeaderboardQueue';
import { formatBytes, offlineManager } from './net/offlineManager';
import {
    isRoomConfigured,
    RoomClient,
    type RoomChristmasTree,
    type RoomDoubleBench,
    type RoomPaperBoat,
    type RoomScryProp,
} from './net/roomClient';
import type { VoiceChatManager, VoiceSensitivity, VoiceSignal } from './net/voiceChat';
import type { ScreenShareManager, ScreenSignal } from './net/screenShare';
import type { YouTubeSignal, YouTubeWatchManager } from './net/youtubeWatch';

declare const __LOWTIDE_BUILD_ID__: string;

const isVoiceSignal = (signal: unknown): signal is VoiceSignal => {
    if (!signal || typeof signal !== 'object') return false;
    const rec = signal as Record<string, unknown>;
    if (rec.channel !== undefined && rec.channel !== 'voice') return false;
    return (
        rec.kind === 'offer' ||
        rec.kind === 'answer' ||
        rec.kind === 'ice' ||
        rec.kind === 'hangup'
    );
}

function isScreenSignal(signal: unknown): signal is ScreenSignal {
    if (!signal || typeof signal !== 'object') return false;
    const rec = signal as Record<string, unknown>;
    return (
        rec.channel === 'screen' &&
        (rec.type === 'offer' || rec.type === 'answer' || rec.type === 'ice' || rec.type === 'stop')
    );
}

function isYouTubeSignal(signal: unknown): signal is YouTubeSignal {
    if (!signal || typeof signal !== 'object') return false;
    const rec = signal as Record<string, unknown>;
    return (
        rec.channel === 'youtube' &&
        (rec.type === 'load' || rec.type === 'sync' || rec.type === 'stop')
    );
}

const isScreenCaptureSupported = (): boolean =>
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';

const reducedMotionMq =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
let prefersReducedMotion = reducedMotionMq?.matches ?? false;
reducedMotionMq?.addEventListener?.('change', (e) => {
    prefersReducedMotion = e.matches;
});

let viewportWidth = window.innerWidth;
let viewportHeight = Math.max(1, window.innerHeight);

const isTouchDevice = (): boolean =>
    window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const isDetailTier = (v: unknown): v is DetailTier =>
    v === 'low' || v === 'medium' || v === 'high';
const isGraphicsQuality = (v: unknown): v is GraphicsQuality =>
    isDetailTier(v) || v === 'custom';
const isResolutionTier = (v: unknown): v is ResolutionTier =>
    v === 'low' || v === 'medium' || v === 'high' || v === 'native';
const isShadowTier = (v: unknown): v is ShadowTier =>
    v === 'off' || v === 'low' || v === 'medlow' || v === 'high';
const isFpsCap = (v: unknown): v is FpsCap => v === 30 || v === 45 || v === 60;

const RESOLUTION_DPR: Record<ResolutionTier, number> = {
    low: 1.0,
    medium: 1.35,
    high: 1.75,
    native: 3.0,
};

const SHADOW_CONFIG: Record<
    ShadowTier,
    { readonly shadows: boolean; readonly shadowMapSize: 512 | 1024; readonly shadowType: THREE.ShadowMapType }
> = {
    off: { shadows: false, shadowMapSize: 512, shadowType: THREE.PCFShadowMap },
    low: { shadows: true, shadowMapSize: 512, shadowType: THREE.BasicShadowMap },
    medlow: { shadows: true, shadowMapSize: 512, shadowType: THREE.PCFShadowMap },
    high: { shadows: true, shadowMapSize: 1024, shadowType: THREE.PCFSoftShadowMap },
};

function sanitizeConsoleIdleMinutes(raw: unknown, fallback = 1): number {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
    return Math.max(0, Math.min(5, Math.round(raw * 2) / 2));
}

function sanitizeGraphicsSettings(raw: unknown, fallback: GraphicsSettings): GraphicsSettings {
    if (!raw || typeof raw !== 'object') return { ...fallback };
    const r = raw as Record<string, unknown>;
    return {
        resolution: isResolutionTier(r.resolution) ? r.resolution : fallback.resolution,
        shadows: isShadowTier(r.shadows) ? r.shadows : fallback.shadows,
        lights: isDetailTier(r.lights) ? r.lights : fallback.lights,
        effects: isDetailTier(r.effects) ? r.effects : fallback.effects,
    };
}

// ---------------------------------------------------------------------------
// Local persistence (compatible with v2 multi-zone schema + v1 fallback)
// ---------------------------------------------------------------------------
const SAVE_KEY = 'lowtide_cozy_save_v2';

interface LowtideSave {
    cloakColor: CloakId;
    outfit?: OutfitId;
    wearHat: boolean;
    hairStyle: HairId;
    headAccessory?: HeadAccessoryId;
    waterWalkUnlocked: boolean;
    coralTeleportUnlocked?: boolean;
    glassFlatsTeleportUnlocked?: boolean;
    valleyTeleportUnlocked?: boolean;
    coralIsleReached?: boolean;
    visitedZones?: string[];
    completedQuests?: string[];
    moments: string[];
    claimedMoments?: string[];
    completedMomentZones?: string[];
    pendingStarlightZones?: string[];
    litLanterns: Record<string, string[]>;
    resources?: { sunmotes: number; starlight: number };
    collectedCaches?: Record<string, string[]>;
    collectedSpots?: Record<string, Record<string, number>>;
    unlockedItems?: string[];
    unlockedInstruments?: InstrumentId[];
    woodsFogClearUntilMs?: number;
    stillMirrorUntilMs?: number;
    graphicsQuality?: GraphicsQuality;
    graphicsSettings?: GraphicsSettings;
    fpsCap?: FpsCap;
    consoleIdleMinutes?: number;
    moonLevel?: 1 | 2 | 3 | 4;
    collectedForestWisps?: string[];
    offeredForestWisps?: number;
    glassFlatsOfferedWisps?: number;
    valleyOfferedWisps?: number;
    unlockedValleyBells?: string[];
    valleyArtifactsFound?: string[];
    pocketConsoleUnlocked?: boolean;
    tideRunnerBestScore?: number;
    minigameRecords?: Record<string, LocalMinigameRecord>;
    lunarShardCollected?: boolean;
    moonTideCooldownUntilMs?: number;
    moonWaterWalkUntilMs?: number;
    moonWaterWalkCooldownUntilMs?: number;
    moonGlideUntilMs?: number;
    moonGlideCooldownUntilMs?: number;
    paperBoatCount?: number;
    specialBoatStarted?: boolean;
    specialBoatQuestCompleted?: boolean;
    specialBoatMessages?: Record<string, string>;
    inboxCategories?: InboxCategoryEntry[];
    readSpecialBoatZones?: string[];
    readSpecialBoats?: string[];
    localChristmasTree?: RoomChristmasTree | null;
}

const customZoneManifest = getCustomZoneManifest();
const CORAL_WOODS_LANTERN_IDS: Record<string, string[]> = {};
const GLASS_FLATS_LANTERN_IDS: Record<string, string[]> = {};
const SUNKEN_VALLEY_LANTERN_IDS: Record<string, string[]> = {};
const CORAL_WOODS_WISP_IDS: Record<string, string[]> = {};
const GLASS_FLATS_WISP_IDS: Record<string, string[]> = {};
const SUNKEN_VALLEY_WISP_IDS: Record<string, string[]> = {};
for (const zm of customZoneManifest) {
    if (CORAL_WOODS_ZONES.includes(zm.id)) {
        CORAL_WOODS_LANTERN_IDS[zm.id] = zm.lanternIds.filter((id) =>
            id.startsWith('placed_lantern_'),
        );
        CORAL_WOODS_WISP_IDS[zm.id] = [...zm.wispIds];
    }
    if (GLASS_FLATS_ZONES.includes(zm.id)) {
        GLASS_FLATS_LANTERN_IDS[zm.id] = [...zm.lanternIds];
        GLASS_FLATS_WISP_IDS[zm.id] = [...zm.wispIds];
    }
    if (SUNKEN_VALLEY_ZONES.includes(zm.id)) {
        SUNKEN_VALLEY_LANTERN_IDS[zm.id] = [...zm.lanternIds];
        SUNKEN_VALLEY_WISP_IDS[zm.id] = [...zm.wispIds];
    }
}

const VALLEY_LEVEL_GROUPS: Partial<Record<ZoneId, readonly ZoneId[]>> = {
    valley_bell_islet: ['valley_bell_islet'],
    sunken_paddies: [],
    sunken_village_edge: ['sunken_village_edge'],
    sunken_hamlet: [],
    sunken_canal: ['sunken_canal'],
    sunken_schoolyard: [],
    sunken_cedar_ridge: ['sunken_cedar_ridge'],
    sunken_sluice: [],
    sunken_valley_rim: ['sunken_valley_rim'],
    sunken_valley_heart: ['sunken_valley_heart'],
};

function getDefaultLitLanterns(): Record<string, string[]> {
    const props = Array.isArray(terracePlacedProps)
        ? (terracePlacedProps as readonly PlacedPropSpec[])
        : ((terracePlacedProps as { props?: readonly PlacedPropSpec[] }).props ?? []);
    const placedDefaults = props
        .map((p, i) => (p.type === 'lantern' && p.variant !== 'Unlit' ? `placed_lantern_${i + 1}` : null))
        .filter((id): id is string => id !== null);
    const out: Record<string, string[]> = {
        terraceMeadow: [...LANTERN_PLACEMENTS.filter((l) => l.defaultLit).map((l) => l.id), ...placedDefaults],
    };
    for (const zm of customZoneManifest) {
        if (zm.defaultLitLanternIds.length > 0) {
            out[zm.id] = [...zm.defaultLitLanternIds];
        }
    }
    return out;
}

function loadSave(): LowtideSave {
    const fallback: LowtideSave = {
        cloakColor: 'terracotta',
        outfit: DEFAULT_OUTFIT_ID,
        wearHat: true,
        hairStyle: DEFAULT_HAIR_ID,
        headAccessory: DEFAULT_HEAD_ACCESSORY_ID,
        waterWalkUnlocked: false,
        coralTeleportUnlocked: false,
        glassFlatsTeleportUnlocked: false,
        valleyTeleportUnlocked: false,
        coralIsleReached: false,
        visitedZones: [],
        completedQuests: [],
        moments: [],
        claimedMoments: [],
        completedMomentZones: [],
        pendingStarlightZones: [],
        litLanterns: getDefaultLitLanterns(),
        resources: { sunmotes: 0, starlight: 0 },
        collectedSpots: {},
        unlockedItems: [],
        unlockedInstruments: [],
        woodsFogClearUntilMs: 0,
        stillMirrorUntilMs: 0,
        graphicsQuality: isTouchDevice() ? 'custom' : 'high',
        graphicsSettings: isTouchDevice()
            ? { ...MOBILE_DEFAULT_GRAPHICS }
            : { ...GRAPHICS_PRESET_SETTINGS.high },
        fpsCap: 60,
        consoleIdleMinutes: 1,
        moonLevel: 1,
        collectedForestWisps: [],
        offeredForestWisps: 0,
        glassFlatsOfferedWisps: 0,
        valleyOfferedWisps: 0,
        unlockedValleyBells: [],
        valleyArtifactsFound: [],
        pocketConsoleUnlocked: false,
        tideRunnerBestScore: 0,
        minigameRecords: {},
        lunarShardCollected: false,
        moonTideCooldownUntilMs: 0,
        moonWaterWalkUntilMs: 0,
        moonWaterWalkCooldownUntilMs: 0,
        moonGlideUntilMs: 0,
        moonGlideCooldownUntilMs: 0,
        paperBoatCount: 0,
        specialBoatStarted: false,
        specialBoatQuestCompleted: false,
        specialBoatMessages: {},
        inboxCategories: [],
        readSpecialBoatZones: [],
        readSpecialBoats: [],
        localChristmasTree: null,
    };
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw) as Partial<LowtideSave>;
        const resRaw = parsed.resources;
        const moments = Array.isArray(parsed.moments)
            ? parsed.moments.filter((x): x is string => typeof x === 'string')
            : [];
        const claimedMoments = Array.isArray(parsed.claimedMoments)
            ? parsed.claimedMoments.filter((x): x is string => typeof x === 'string')
            : [...moments];
        const pendingStarlightZones = Array.isArray(parsed.pendingStarlightZones)
            ? parsed.pendingStarlightZones.filter((x): x is string => typeof x === 'string')
            : [];
        const sunmotes =
            resRaw && typeof resRaw.sunmotes === 'number' && Number.isFinite(resRaw.sunmotes)
                ? Math.max(0, Math.floor(resRaw.sunmotes))
                : 0;
        const starlight =
            resRaw && typeof resRaw.starlight === 'number' && Number.isFinite(resRaw.starlight)
                ? Math.max(0, Math.floor(resRaw.starlight))
                : 0;
        const collectedSpots: Record<string, Record<string, number>> = {};
        if (parsed.collectedCaches && typeof parsed.collectedCaches === 'object') {
            for (const [zk, arr] of Object.entries(parsed.collectedCaches)) {
                if (!Array.isArray(arr)) continue;
                collectedSpots[zk] ??= {};
                for (const id of arr) {
                    if (typeof id === 'string') collectedSpots[zk]![id] = 0;
                }
            }
        }
        if (parsed.collectedSpots && typeof parsed.collectedSpots === 'object') {
            for (const [zk, mapObj] of Object.entries(parsed.collectedSpots)) {
                if (!mapObj || typeof mapObj !== 'object' || Array.isArray(mapObj)) continue;
                collectedSpots[zk] ??= {};
                for (const [sid, cyc] of Object.entries(mapObj)) {
                    if (typeof cyc === 'number' && Number.isFinite(cyc)) {
                        collectedSpots[zk]![sid] = cyc;
                    }
                }
            }
        }
        return {
            cloakColor: isCloakId(parsed.cloakColor) ? parsed.cloakColor : fallback.cloakColor,
            outfit: isOutfitId(parsed.outfit) ? parsed.outfit : DEFAULT_OUTFIT_ID,
            wearHat: typeof parsed.wearHat === 'boolean' ? parsed.wearHat : fallback.wearHat,
            hairStyle: isHairId(parsed.hairStyle) ? parsed.hairStyle : fallback.hairStyle,
            headAccessory: isHeadAccessoryId(parsed.headAccessory)
                ? parsed.headAccessory
                : DEFAULT_HEAD_ACCESSORY_ID,
            waterWalkUnlocked:
                typeof parsed.waterWalkUnlocked === 'boolean'
                    ? parsed.waterWalkUnlocked
                    : fallback.waterWalkUnlocked,
            coralTeleportUnlocked:
                typeof parsed.coralTeleportUnlocked === 'boolean'
                    ? parsed.coralTeleportUnlocked
                    : fallback.coralTeleportUnlocked,
            glassFlatsTeleportUnlocked:
                typeof parsed.glassFlatsTeleportUnlocked === 'boolean'
                    ? parsed.glassFlatsTeleportUnlocked
                    : fallback.glassFlatsTeleportUnlocked,
            valleyTeleportUnlocked:
                typeof parsed.valleyTeleportUnlocked === 'boolean'
                    ? parsed.valleyTeleportUnlocked
                    : fallback.valleyTeleportUnlocked,
            coralIsleReached:
                typeof parsed.coralIsleReached === 'boolean'
                    ? parsed.coralIsleReached
                    : fallback.coralIsleReached,
            visitedZones: Array.isArray(parsed.visitedZones)
                ? parsed.visitedZones.filter((x): x is string => typeof x === 'string')
                : [],
            completedQuests: Array.isArray(parsed.completedQuests)
                ? parsed.completedQuests.filter((x): x is string => typeof x === 'string')
                : [],
            moments,
            claimedMoments,
            completedMomentZones: Array.isArray(parsed.completedMomentZones)
                ? parsed.completedMomentZones.filter((x): x is string => typeof x === 'string')
                : [],
            pendingStarlightZones,
            litLanterns:
                parsed.litLanterns && typeof parsed.litLanterns === 'object'
                    ? { ...fallback.litLanterns, ...parsed.litLanterns }
                    : fallback.litLanterns,
            resources: { sunmotes, starlight },
            collectedSpots,
            unlockedItems: Array.isArray(parsed.unlockedItems)
                ? parsed.unlockedItems.filter((x): x is string => typeof x === 'string')
                : [],
            unlockedInstruments: Array.isArray(parsed.unlockedInstruments)
                ? parsed.unlockedInstruments.filter(isInstrumentId)
                : [],
            woodsFogClearUntilMs:
                typeof parsed.woodsFogClearUntilMs === 'number' &&
                    Number.isFinite(parsed.woodsFogClearUntilMs)
                    ? Math.max(0, parsed.woodsFogClearUntilMs)
                    : 0,
            stillMirrorUntilMs:
                typeof parsed.stillMirrorUntilMs === 'number' &&
                    Number.isFinite(parsed.stillMirrorUntilMs)
                    ? Math.max(0, parsed.stillMirrorUntilMs)
                    : 0,
            graphicsQuality: isGraphicsQuality(parsed.graphicsQuality)
                ? parsed.graphicsQuality
                : fallback.graphicsQuality,
            graphicsSettings: (() => {
                if (parsed.graphicsSettings) {
                    return sanitizeGraphicsSettings(parsed.graphicsSettings, fallback.graphicsSettings!);
                }
                const q = isGraphicsQuality(parsed.graphicsQuality) ? parsed.graphicsQuality : fallback.graphicsQuality!;
                return q === 'custom'
                    ? { ...fallback.graphicsSettings! }
                    : { ...GRAPHICS_PRESET_SETTINGS[q] };
            })(),
            fpsCap: isFpsCap(parsed.fpsCap) ? parsed.fpsCap : fallback.fpsCap,
            consoleIdleMinutes: sanitizeConsoleIdleMinutes(
                parsed.consoleIdleMinutes,
                fallback.consoleIdleMinutes ?? 1,
            ),
            moonLevel:
                parsed.moonLevel === 4
                    ? 4
                    : parsed.moonLevel === 3
                        ? 3
                        : parsed.moonLevel === 2
                            ? 2
                            : 1,
            collectedForestWisps: Array.isArray(parsed.collectedForestWisps)
                ? parsed.collectedForestWisps.filter((x): x is string => typeof x === 'string')
                : [],
            offeredForestWisps:
                typeof parsed.offeredForestWisps === 'number' &&
                    Number.isFinite(parsed.offeredForestWisps)
                    ? Math.max(0, Math.floor(parsed.offeredForestWisps))
                    : 0,
            glassFlatsOfferedWisps:
                typeof parsed.glassFlatsOfferedWisps === 'number' &&
                    Number.isFinite(parsed.glassFlatsOfferedWisps)
                    ? Math.max(0, Math.floor(parsed.glassFlatsOfferedWisps))
                    : 0,
            valleyOfferedWisps:
                typeof parsed.valleyOfferedWisps === 'number' &&
                    Number.isFinite(parsed.valleyOfferedWisps)
                    ? Math.max(0, Math.floor(parsed.valleyOfferedWisps))
                    : 0,
            unlockedValleyBells: Array.isArray(parsed.unlockedValleyBells)
                ? parsed.unlockedValleyBells.filter((x): x is string => typeof x === 'string')
                : [],
            valleyArtifactsFound: Array.isArray(parsed.valleyArtifactsFound)
                ? parsed.valleyArtifactsFound.filter((x): x is string => typeof x === 'string')
                : [],
            pocketConsoleUnlocked:
                typeof parsed.pocketConsoleUnlocked === 'boolean'
                    ? parsed.pocketConsoleUnlocked
                    : false,
            tideRunnerBestScore:
                typeof parsed.tideRunnerBestScore === 'number' && Number.isFinite(parsed.tideRunnerBestScore)
                    ? Math.max(0, Math.floor(parsed.tideRunnerBestScore))
                    : 0,
            minigameRecords:
                parsed.minigameRecords &&
                    typeof parsed.minigameRecords === 'object' &&
                    !Array.isArray(parsed.minigameRecords)
                    ? (parsed.minigameRecords as Record<string, LocalMinigameRecord>)
                    : {},
            lunarShardCollected:
                typeof parsed.lunarShardCollected === 'boolean'
                    ? parsed.lunarShardCollected
                    : false,
            moonTideCooldownUntilMs:
                typeof parsed.moonTideCooldownUntilMs === 'number' &&
                    Number.isFinite(parsed.moonTideCooldownUntilMs)
                    ? Math.max(0, parsed.moonTideCooldownUntilMs)
                    : 0,
            moonWaterWalkUntilMs:
                typeof parsed.moonWaterWalkUntilMs === 'number' &&
                    Number.isFinite(parsed.moonWaterWalkUntilMs)
                    ? Math.max(0, parsed.moonWaterWalkUntilMs)
                    : 0,
            moonWaterWalkCooldownUntilMs:
                typeof parsed.moonWaterWalkCooldownUntilMs === 'number' &&
                    Number.isFinite(parsed.moonWaterWalkCooldownUntilMs)
                    ? Math.max(0, parsed.moonWaterWalkCooldownUntilMs)
                    : 0,
            moonGlideUntilMs:
                typeof parsed.moonGlideUntilMs === 'number' &&
                    Number.isFinite(parsed.moonGlideUntilMs)
                    ? Math.max(0, parsed.moonGlideUntilMs)
                    : 0,
            moonGlideCooldownUntilMs:
                typeof parsed.moonGlideCooldownUntilMs === 'number' &&
                    Number.isFinite(parsed.moonGlideCooldownUntilMs)
                    ? Math.max(0, parsed.moonGlideCooldownUntilMs)
                    : 0,
            paperBoatCount:
                typeof parsed.paperBoatCount === 'number' &&
                    Number.isFinite(parsed.paperBoatCount)
                    ? Math.max(0, Math.floor(parsed.paperBoatCount))
                    : 0,
            specialBoatStarted:
                typeof parsed.specialBoatStarted === 'boolean'
                    ? parsed.specialBoatStarted
                    : false,
            specialBoatQuestCompleted:
                typeof parsed.specialBoatQuestCompleted === 'boolean'
                    ? parsed.specialBoatQuestCompleted
                    : false,
            specialBoatMessages:
                parsed.specialBoatMessages &&
                    typeof parsed.specialBoatMessages === 'object' &&
                    !Array.isArray(parsed.specialBoatMessages)
                    ? (parsed.specialBoatMessages as Record<string, string>)
                    : {},
            inboxCategories: Array.isArray(parsed.inboxCategories)
                ? parsed.inboxCategories.filter(
                    (e): e is InboxCategoryEntry =>
                        Boolean(
                            e &&
                            typeof e === 'object' &&
                            typeof e.id === 'string' &&
                            typeof e.category === 'string' &&
                            typeof e.sender === 'string' &&
                            Array.isArray(e.notes),
                        ),
                )
                : [],
            readSpecialBoatZones: Array.isArray(parsed.readSpecialBoatZones)
                ? parsed.readSpecialBoatZones.filter((x): x is string => typeof x === 'string')
                : [],
            readSpecialBoats: Array.isArray(parsed.readSpecialBoats)
                ? parsed.readSpecialBoats.filter((x): x is string => typeof x === 'string')
                : [],
            localChristmasTree:
                parsed.localChristmasTree && typeof parsed.localChristmasTree === 'object'
                    ? parsed.localChristmasTree
                    : null,
        };
    } catch {
        return fallback;
    }
}

function writeSave(data: LowtideSave): void {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
        // Ignore storage quota / privacy-mode blocks
    }
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------
const container = document.getElementById('canvas-container')!;
const scene = new THREE.Scene();
const propPlacement = new PropPlacementController(scene);
const placementFallbackPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const placementHitPoint = new THREE.Vector3();
let placementMouseDragging = false;
let placementTouchDragging = false;

const MOON_LINK_SEGMENTS = 20;
const moonLinkPositions = new Float32Array((MOON_LINK_SEGMENTS + 1) * 3);
const moonLinkGeo = new THREE.BufferGeometry();
moonLinkGeo.setAttribute('position', new THREE.BufferAttribute(moonLinkPositions, 3));
const moonLinkMat = new THREE.LineBasicMaterial({
    color: 0xd8ecff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
});
const moonLinkLine = new THREE.Line(moonLinkGeo, moonLinkMat);
moonLinkLine.frustumCulled = false;
moonLinkLine.renderOrder = 7;
scene.add(moonLinkLine);
let moonLinkedPartnerId: string | null = null;
let sharedMoonWaterWalkUntilMs = 0;
let sharedMoonGlideUntilMs = 0;
let sharedWaterWalkBlessing = false;
let moonLinkFollowingTransition = false;
let moonLinkJustSentZoneAt = 0;

interface MoonLinkSignal {
    readonly channel: 'moon_link';
    readonly kind: 'ability' | 'ability_sync' | 'zone';
    readonly ability?: 'tidewalk' | 'glide' | 'tide';
    readonly remainingMs?: number;
    readonly highTide?: boolean;
    readonly tideLevel?: TideLevel;
    readonly tidewalkRemainMs?: number;
    readonly glideRemainMs?: number;
    readonly waterWalkBlessing?: boolean;
    readonly zoneId?: string;
    readonly x?: number;
    readonly z?: number;
    readonly facing?: number;
}

function isMoonLinkSignal(signal: unknown): signal is MoonLinkSignal {
    return (
        Boolean(signal) &&
        typeof signal === 'object' &&
        (signal as Record<string, unknown>).channel === 'moon_link'
    );
}

const acceptRingGeo = new THREE.RingGeometry(0.28, 0.42, 40);
acceptRingGeo.rotateX(-Math.PI / 2);
const acceptRingMat = new THREE.MeshBasicMaterial({
    color: 0x89b8ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
});
const acceptRingMesh = new THREE.Mesh(acceptRingGeo, acceptRingMat);
acceptRingMesh.frustumCulled = false;
acceptRingMesh.renderOrder = 7;
acceptRingMesh.scale.setScalar(0.001);
scene.add(acceptRingMesh);
const acceptFxState = { age: -1, x: 0, y: 0, z: 0 };

const STAR_TRANSFER_COUNT = 28;
const buildSmallStarCrystalGeo = (): THREE.BufferGeometry => {
    const outerR = 0.072;
    const innerR = 0.022;
    const depth = 0.018;
    const verts: number[] = [];
    const ring: [number, number][] = [];
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? outerR : innerR;
        ring.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
    const pushTri = (
        ax: number,
        ay: number,
        az: number,
        bx: number,
        by: number,
        bz: number,
        cx: number,
        cy: number,
        cz: number,
    ): void => {
        verts.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    };
    for (let i = 0; i < 8; i++) {
        const [x0, y0] = ring[i]!;
        const [x1, y1] = ring[(i + 1) % 8]!;
        pushTri(0, 0, depth, x1, y1, 0, x0, y0, 0);
        pushTri(0, 0, -depth, x0, y0, 0, x1, y1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
};
const starTransferGeo = buildSmallStarCrystalGeo();
const starTransferMat = new THREE.MeshBasicMaterial({
    color: 0x89b8ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
});
const starTransferMesh = new THREE.InstancedMesh(starTransferGeo, starTransferMat, STAR_TRANSFER_COUNT);
starTransferMesh.frustumCulled = false;
starTransferMesh.renderOrder = 8;
const starTransferDummy = new THREE.Object3D();
starTransferDummy.scale.setScalar(0);
starTransferDummy.updateMatrix();
for (let i = 0; i < STAR_TRANSFER_COUNT; i++) {
    starTransferMesh.setMatrixAt(i, starTransferDummy.matrix);
}
starTransferMesh.instanceMatrix.needsUpdate = true;
scene.add(starTransferMesh);
const starTransferSeeds = Array.from({ length: STAR_TRANSFER_COUNT }, (_, i) => {
    const a = (i / STAR_TRANSFER_COUNT) * Math.PI * 2 + (i % 3) * 0.45;
    return {
        delay: (i / STAR_TRANSFER_COUNT) * 0.28,
        spreadX: Math.cos(a) * (0.28 + (i % 4) * 0.09),
        spreadY: ((i % 5) - 2) * 0.14 + 0.18,
        spreadZ: Math.sin(a) * (0.28 + (i % 3) * 0.09),
        arcHeight: 0.45 + (i % 4) * 0.16,
        spin: (i % 2 === 0 ? 1 : -1) * (4.5 + (i % 5) * 0.9),
    };
});
const starTransferFx = {
    age: -1,
    duration: 1.15,
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    arrivedBurstDone: false,
    colorHex: 0x89b8ff,
};

let maxPixelRatio = 1.5;
const touchDevice = isTouchDevice();
const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: touchDevice ? 'low-power' : 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// 2.5D Isometric Orthographic Camera
function computeFrustumSize(): number {
    const aspect = viewportWidth / viewportHeight;
    if (aspect < 0.85) return 22.0;
    if (aspect < 1.25) return 18.0;
    return 15.6;
}

let frustumSize = computeFrustumSize();
const aspect0 = viewportWidth / viewportHeight;
const camera = new THREE.OrthographicCamera(
    (-frustumSize * aspect0) / 2,
    (frustumSize * aspect0) / 2,
    frustumSize / 2,
    -frustumSize / 2,
    0.5,
    140,
);
const perspCamera = new THREE.PerspectiveCamera(48, aspect0, 0.15, 220);
let activeCamera: THREE.Camera = camera;
let sitCamBlend = 0;
let shrineCamBlend = 0;
let shrineCamAnchor: THREE.Vector3 | null = null;
let pavilionCamBlend = 0;
let lastPavilionAnchor: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number } | null = null;
let tideOverviewTimer = 0;
let pendingTideReveal: (() => void) | null = null;
const DEEP_TIDE_CARRY_MAP: Partial<Record<ZoneId, readonly ZoneId[]>> = {
    valley_bell_islet: ['valley_bell_islet', 'sunken_paddies'],
    sunken_village_edge: ['sunken_village_edge', 'sunken_hamlet'],
    sunken_canal: ['sunken_canal', 'sunken_schoolyard'],
    sunken_cedar_ridge: ['sunken_cedar_ridge', 'sunken_sluice'],
    sunken_valley_rim: ['sunken_valley_rim', 'sunken_valley_heart'],
    sunken_valley_heart: ['sunken_valley_heart'],
};
const SUNKEN_LOWER_TO_UPPER: Partial<Record<ZoneId, ZoneId>> = {
    sunken_paddies: 'valley_bell_islet',
    sunken_hamlet: 'sunken_village_edge',
    sunken_schoolyard: 'sunken_canal',
    sunken_sluice: 'sunken_cedar_ridge',
    sunken_valley_heart: 'sunken_valley_rim',
};
let deepTideSource: 'moon' | ZoneId | null = null;
// Tracks Sunken Valley level owners whose tide has been lowered during the current visit to the valley.
// Cleared only when the player exits the entire Sunken Valley region.
const drainedValleyLevels = new Set<ZoneId>();

let pendingTideTarget: TideLevel | null = null;

const BASE_CAM_YAW = 0.24;
const CAM_DIST = 34;
const CAM_HEIGHT = 25.5;
const CAM_ORTHO_DIST = Math.hypot(CAM_DIST, CAM_HEIGHT);
const DOLLY_ORTHO_FOV = 2.0;
const CAM_BLEND_DURATION = 0.55;
const DEFAULT_SIT_PITCH = 0.14;
const camTarget = new THREE.Vector3(-1.35, 0.55, 1.55);
let fixedCamTarget = camTarget.clone();

// Runtime state
const saveData = loadSave();
const visitedZonesSet = new Set<ZoneId>(saveData.visitedZones ?? []);
const completedQuestsSet = new Set<string>(saveData.completedQuests ?? []);
const unlockedMoments = new Set<string>(saveData.moments);
const claimedMoments = new Set<string>(saveData.claimedMoments ?? saveData.moments);
const completedMomentZones = new Set<string>(saveData.completedMomentZones ?? []);
const pendingStarlightZones = new Set<string>(saveData.pendingStarlightZones ?? []);
const litLanternMap = new Map<string, Set<string>>();
for (const [zoneKey, ids] of Object.entries(saveData.litLanterns)) {
    litLanternMap.set(zoneKey, new Set(ids));
}
const collectedSpotMap = new Map<string, Map<string, number>>();
for (const [zoneKey, spots] of Object.entries(saveData.collectedSpots ?? {})) {
    const m = new Map<string, number>();
    for (const [sid, cyc] of Object.entries(spots)) m.set(sid, cyc);
    collectedSpotMap.set(zoneKey, m);
}
const resources = {
    sunmotes: saveData.resources?.sunmotes ?? 0,
    starlight: saveData.resources?.starlight ?? 0,
};
const unlockedItems = new Set<string>(saveData.unlockedItems ?? []);
const isAppearanceLocked = (id: string): boolean =>
    (SHRINE_APPEARANCE_IDS.has(id) || SEASONAL_COSMETIC_IDS.has(id)) && !unlockedItems.has(id);
if (isAppearanceLocked(saveData.hairStyle)) {
    saveData.hairStyle = DEFAULT_HAIR_ID;
}
if (isAppearanceLocked(saveData.cloakColor)) {
    saveData.cloakColor = 'terracotta';
}
if (saveData.outfit && isAppearanceLocked(saveData.outfit)) {
    saveData.outfit = DEFAULT_OUTFIT_ID;
}
if (saveData.headAccessory && isAppearanceLocked(saveData.headAccessory)) {
    saveData.headAccessory = DEFAULT_HEAD_ACCESSORY_ID;
}
const unlockedInstruments = new Set<InstrumentId>(saveData.unlockedInstruments ?? []);
let woodsFogClearUntilMs = saveData.woodsFogClearUntilMs ?? 0;
let woodsFogClearBlend = 0;
let stillMirrorUntilMs = saveData.stillMirrorUntilMs ?? 0;

const collectedForestWisps = new Set<string>(saveData.collectedForestWisps ?? []);
let offeredForestWisps = saveData.offeredForestWisps ?? 0;
let glassFlatsOfferedWisps = saveData.glassFlatsOfferedWisps ?? 0;
let valleyOfferedWisps = saveData.valleyOfferedWisps ?? 0;
const unlockedValleyBells = new Set<string>(saveData.unlockedValleyBells ?? []);
const valleyArtifactsFound = new Set<string>(saveData.valleyArtifactsFound ?? []);
let pocketConsoleUnlocked =
    Boolean(saveData.pocketConsoleUnlocked) ||
    (import.meta.env.DEV && new URLSearchParams(window.location.search).get('console') === '1');
let tideRunnerBestScore = Math.max(0, Math.floor(saveData.tideRunnerBestScore ?? 0));
const minigameRecords: Record<string, LocalMinigameRecord> = {};
function normalizeMinigameRecord(raw: unknown): LocalMinigameRecord {
    const base = createEmptyMinigameRecord();
    if (!raw || typeof raw !== 'object') return base;
    const r = raw as Partial<LocalMinigameRecord>;
    const maxUnlocked =
        typeof r.maxUnlockedLevel === 'number' && Number.isFinite(r.maxUnlockedLevel)
            ? Math.max(1, Math.floor(r.maxUnlockedLevel))
            : 1;
    const curLvl =
        typeof r.currentLevel === 'number' && Number.isFinite(r.currentLevel)
            ? Math.max(1, Math.floor(r.currentLevel))
            : 1;
    return {
        bestScore: typeof r.bestScore === 'number' && Number.isFinite(r.bestScore) ? Math.max(0, Math.floor(r.bestScore)) : 0,
        bestDistance: typeof r.bestDistance === 'number' && Number.isFinite(r.bestDistance) ? Math.max(0, Math.floor(r.bestDistance)) : 0,
        bestSunmotes: typeof r.bestSunmotes === 'number' && Number.isFinite(r.bestSunmotes) ? Math.max(0, Math.floor(r.bestSunmotes)) : 0,
        recentScore: typeof r.recentScore === 'number' && Number.isFinite(r.recentScore) ? Math.max(0, Math.floor(r.recentScore)) : 0,
        recentDistance: typeof r.recentDistance === 'number' && Number.isFinite(r.recentDistance) ? Math.max(0, Math.floor(r.recentDistance)) : 0,
        recentSunmotes: typeof r.recentSunmotes === 'number' && Number.isFinite(r.recentSunmotes) ? Math.max(0, Math.floor(r.recentSunmotes)) : 0,
        recentPlayedAt: typeof r.recentPlayedAt === 'string' ? r.recentPlayedAt : null,
        currentLevel: curLvl,
        maxUnlockedLevel: Math.max(maxUnlocked, curLvl),
    };
}
for (const [gid, rec] of Object.entries(saveData.minigameRecords ?? {})) {
    minigameRecords[gid] = normalizeMinigameRecord(rec);
}
if (tideRunnerBestScore > (minigameRecords.tide_runner?.bestScore ?? 0)) {
    const cur = minigameRecords.tide_runner ?? createEmptyMinigameRecord();
    minigameRecords.tide_runner = { ...cur, bestScore: tideRunnerBestScore };
}
let moonLevel: 1 | 2 | 3 | 4 = saveData.moonLevel ?? 1;
let moonTideCooldownUntilMs = saveData.moonTideCooldownUntilMs ?? 0;
let moonWaterWalkUntilMs = saveData.moonWaterWalkUntilMs ?? 0;
let moonWaterWalkCooldownUntilMs = saveData.moonWaterWalkCooldownUntilMs ?? 0;
let moonGlideUntilMs = saveData.moonGlideUntilMs ?? 0;
let moonGlideCooldownUntilMs = saveData.moonGlideCooldownUntilMs ?? 0;
const MOON_DROWN_ANIM_SECONDS = 1.65;
const WATER_ESCAPE_SECONDS = 8.0;
const SALT_WATER_ESCAPE_SECONDS = 4.0;
const SALT_PARTIAL_ESCAPE_SECONDS = 12.0;
let wasTimedWaterWalkActive = false;
let wasLunarGlideActive = false;
let moonDrownTimer = 0;
let waterEscapeTimer = 0;
let waterEscapeMaxSec = WATER_ESCAPE_SECONDS;
let moonReviveDeadlineMs = 0;
let lastShrinePos: THREE.Vector3 | null = null;
let kitsuneCinematicActive = false;
let kitsuneSfxStage = 0;
const kitsuneAnchor = new THREE.Vector3();
const moonCinematicTarget = new THREE.Vector3();
const combinedFogClearPoints: FogClearPoint[] = [];

function isGlassFlatsWispId(wispId: string): boolean {
    return GLASS_FLATS_ZONES.some((z) => wispId.startsWith(`${z}:`));
}

function isSunkenValleyWispId(wispId: string): boolean {
    return SUNKEN_VALLEY_ZONES.some((z) => wispId.startsWith(`${z}:`));
}

function getStageWispTotals(): { coralCollected: number; glassCollected: number; valleyCollected: number } {
    let coralCollected = 0;
    let glassCollected = 0;
    let valleyCollected = 0;
    for (const id of collectedForestWisps) {
        if (isGlassFlatsWispId(id)) glassCollected++;
        else if (isSunkenValleyWispId(id)) valleyCollected++;
        else coralCollected++;
    }
    return { coralCollected, glassCollected, valleyCollected };
}

function getCarriedForestWisps(): number {
    const { coralCollected, glassCollected, valleyCollected } = getStageWispTotals();
    if (moonLevel >= 3) {
        return Math.max(0, valleyCollected - valleyOfferedWisps);
    }
    if (moonLevel >= 2) {
        return Math.max(0, glassCollected - glassFlatsOfferedWisps);
    }
    return Math.max(0, coralCollected - offeredForestWisps);
}

function getTidewalkRemainingMs(now = Date.now()): number {
    const ownRemain = moonLevel >= 2 ? Math.max(0, moonWaterWalkUntilMs - now) : 0;
    const linkedRemain = moonLinkedPartnerId ? Math.max(0, sharedMoonWaterWalkUntilMs - now) : 0;
    return Math.max(ownRemain, linkedRemain);
}

function getGlideRemainingMs(now = Date.now()): number {
    const ownRemain = moonLevel >= 3 ? Math.max(0, moonGlideUntilMs - now) : 0;
    const linkedRemain = moonLinkedPartnerId ? Math.max(0, sharedMoonGlideUntilMs - now) : 0;
    return Math.max(ownRemain, linkedRemain);
}

function clearSharedMoonLinkAbilities(): void {
    const now = Date.now();
    const hadWalk = hasActiveWaterWalk(now);
    const hadGlide = isLunarGlideActive(now);
    sharedMoonWaterWalkUntilMs = 0;
    sharedMoonGlideUntilMs = 0;
    sharedWaterWalkBlessing = false;
    if (hadWalk && !hasActiveWaterWalk(now)) {
        wasTimedWaterWalkActive = false;
    }
    if (hadGlide && !isLunarGlideActive(now)) {
        wasLunarGlideActive = false;
    }
    syncWaterWalkBlessing(now);
    if (moonDrawer.isOpen()) syncMoonDrawer(now);
}

function isTimedWaterWalkActive(now = Date.now()): boolean {
    return getTidewalkRemainingMs(now) > 0;
}

function isLunarGlideActive(now = Date.now()): boolean {
    return getGlideRemainingMs(now) > 0;
}

function hasActiveWaterWalk(now = Date.now()): boolean {
    return (
        saveData.waterWalkUnlocked ||
        (moonLinkedPartnerId !== null && sharedWaterWalkBlessing) ||
        isTimedWaterWalkActive(now)
    );
}

function isNightNow(): boolean {
    return timeMode === 'night' || atmosphere.getCurrentPhase(cycleElapsed) === 'night';
}

function isDarkNow(): boolean {
    const phase = atmosphere.getCurrentPhase(cycleElapsed);
    return phase !== 'morning' && phase !== 'golden';
}

function canUseNightMechanics(): boolean {
    return isNightNow() || moonLevel >= 3;
}

function syncWaterWalkBlessing(now = Date.now()): void {
    const walkActive = hasActiveWaterWalk(now);
    const glideActive = isLunarGlideActive(now);
    wanderer.setWaterWalk(walkActive);
    wanderer.setLunarGlide(glideActive, moonLevel >= 4 ? 4 : 3);
    const effectiveLevel = Math.max(moonLevel, glideActive ? 3 : walkActive ? 2 : 1) as 1 | 2 | 3 | 4;
    moonGuideWisp.setCompanionActive(walkActive || glideActive, effectiveLevel);
}

function getWoodsFogClearRemainingMs(nowMs = Date.now()): number {
    return Math.max(0, woodsFogClearUntilMs - nowMs);
}

function getStillMirrorRemainingMs(nowMs = Date.now()): number {
    return Math.max(0, stillMirrorUntilMs - nowMs);
}

const isPortraitViewport = (): boolean => viewportWidth / viewportHeight < 0.85;

const MAX_ZOOM = 2.2;
function computeMinZoom(worldSize: number): number {
    const aspect = viewportWidth / viewportHeight;
    const camPitchSin = CAM_HEIGHT / Math.hypot(CAM_DIST, CAM_HEIGHT);
    const safeSpan = Math.max(20, worldSize - 10);
    const minW = (frustumSize * aspect) / safeSpan;
    const minZ = frustumSize / (safeSpan * camPitchSin);
    return Math.min(1.8, Math.max(0.85, Math.ceil(Math.max(minW, minZ) * 20) / 20));
}

let serverClockOffsetMs = 0;
let editorCycleSecondsOverride: number | null = null;
const getSyncedCycleSeconds = (): number => (Date.now() + serverClockOffsetMs) / 1000;
let timeMode: DiurnalPhase = 'morning';
let cycleElapsed = getSyncedCycleSeconds();
let hudRainState = false;
let followCamera = isPortraitViewport();
let cameraZoom = Math.max(1.0, computeMinZoom(44));
let targetZoom = cameraZoom;
let orbitYawOffset = 0.0;
let targetOrbitYaw = 0.0;
let sitOrbitYaw = 0.0;
let targetSitOrbitYaw = 0.0;
let sitOrbitPitch = DEFAULT_SIT_PITCH;
let targetSitOrbitPitch = DEFAULT_SIT_PITCH;
let wasCloseCam = false;
let audioEnabled = true;
const mix: SoundscapeMix = { ...DEFAULT_SOUNDSCAPE_MIX };
let voiceSensitivity: VoiceSensitivity = 'medium';
let graphicsQuality: GraphicsQuality =
    saveData.graphicsQuality ?? (isTouchDevice() ? 'custom' : 'high');
let graphicsSettings: GraphicsSettings = saveData.graphicsSettings
    ? { ...saveData.graphicsSettings }
    : graphicsQuality === 'custom'
        ? { ...MOBILE_DEFAULT_GRAPHICS }
        : { ...GRAPHICS_PRESET_SETTINGS[graphicsQuality] };
let activeQuality: GraphicsQuality = graphicsQuality;
let activeGraphicsSettings: GraphicsSettings = { ...graphicsSettings };
let fpsCap: FpsCap = saveData.fpsCap ?? 60;
let minFrameMs = 1000 / fpsCap;
let consoleIdleMinutes = sanitizeConsoleIdleMinutes(saveData.consoleIdleMinutes, 1);
let consoleAwayActive = false;
let consoleAwayTimerId: number | null = null;

function buildSavePayload(): LowtideSave {
    const litObj: Record<string, string[]> = {};
    litLanternMap.forEach((set, z) => {
        litObj[z] = Array.from(set);
    });
    const spotsObj: Record<string, Record<string, number>> = {};
    collectedSpotMap.forEach((spotMap, z) => {
        const rec: Record<string, number> = {};
        spotMap.forEach((cyc, id) => {
            rec[id] = cyc;
        });
        spotsObj[z] = rec;
    });
    return {
        cloakColor: saveData.cloakColor,
        outfit: saveData.outfit ?? DEFAULT_OUTFIT_ID,
        wearHat: saveData.wearHat,
        hairStyle: saveData.hairStyle,
        headAccessory: saveData.headAccessory ?? DEFAULT_HEAD_ACCESSORY_ID,
        waterWalkUnlocked: saveData.waterWalkUnlocked,
        coralTeleportUnlocked: saveData.coralTeleportUnlocked,
        glassFlatsTeleportUnlocked: saveData.glassFlatsTeleportUnlocked,
        valleyTeleportUnlocked: saveData.valleyTeleportUnlocked,
        coralIsleReached: saveData.coralIsleReached,
        visitedZones: Array.from(visitedZonesSet),
        completedQuests: Array.from(completedQuestsSet),
        moments: Array.from(unlockedMoments),
        claimedMoments: Array.from(claimedMoments),
        completedMomentZones: Array.from(completedMomentZones),
        pendingStarlightZones: Array.from(pendingStarlightZones),
        litLanterns: litObj,
        resources: { ...resources },
        collectedSpots: spotsObj,
        unlockedItems: Array.from(unlockedItems),
        unlockedInstruments: Array.from(unlockedInstruments),
        woodsFogClearUntilMs: getWoodsFogClearRemainingMs() > 0 ? woodsFogClearUntilMs : 0,
        stillMirrorUntilMs: getStillMirrorRemainingMs() > 0 ? stillMirrorUntilMs : 0,
        graphicsQuality,
        graphicsSettings,
        fpsCap,
        consoleIdleMinutes,
        moonLevel,
        collectedForestWisps: Array.from(collectedForestWisps),
        offeredForestWisps,
        glassFlatsOfferedWisps,
        valleyOfferedWisps,
        unlockedValleyBells: Array.from(unlockedValleyBells),
        valleyArtifactsFound: Array.from(valleyArtifactsFound),
        pocketConsoleUnlocked,
        tideRunnerBestScore,
        minigameRecords,
        lunarShardCollected: Boolean(saveData.lunarShardCollected),
        moonTideCooldownUntilMs,
        moonWaterWalkUntilMs,
        moonWaterWalkCooldownUntilMs,
        moonGlideUntilMs,
        moonGlideCooldownUntilMs,
        paperBoatCount,
        specialBoatStarted,
        specialBoatQuestCompleted,
        specialBoatMessages: { ...specialBoatMessages },
        inboxCategories: [...inboxCategories],
        readSpecialBoatZones: [],
        readSpecialBoats: Array.from(readSpecialBoats),
        localChristmasTree: saveData.localChristmasTree ?? null,
    };
}

let activeUserId: string | null = null;
let activeUserEmail: string | null = null;
let activeProfile: PlayerProfile | null = null;
let cachedAccount: CachedOfflineAccount | null = loadCachedAccount();
let wantsAutoReconnect = false;

function mergeUploadedHighScores(
    updatedHighScores: Partial<Record<ConsoleGameId, number>>,
): void {
    let changed = false;
    for (const [gid, highScore] of Object.entries(updatedHighScores)) {
        if (typeof highScore !== 'number' || highScore <= 0) continue;
        const cur = minigameRecords[gid] ?? createEmptyMinigameRecord();
        if (highScore > cur.bestScore) {
            minigameRecords[gid] = { ...cur, bestScore: highScore };
            if (gid === 'tide_runner') {
                tideRunnerBestScore = Math.max(tideRunnerBestScore, highScore);
            }
            changed = true;
        }
    }
    if (changed) {
        writeSave(buildSavePayload());
    }
}

function syncSettingsOfflineUi(): void {
    const snap = offlineManager.getSnapshot();
    if (snap.downloadingWorld && snap.worldProgress) {
        const pct =
            snap.worldProgress.total > 0
                ? Math.round((snap.worldProgress.done / snap.worldProgress.total) * 100)
                : 0;
        settingsDrawer.syncOfflineWorld(`Saving islands… ${pct}%`, 'Saving…', true);
        return;
    }
    if (snap.worldReady) {
        const size = snap.zonesBytes > 0 ? ` · ${formatBytes(snap.zonesBytes)}` : '';
        settingsDrawer.syncOfflineWorld(
            snap.online ? `All islands saved${size}` : `All islands saved${size} (offline)`,
            snap.online ? 'Clear' : 'Saved',
            !snap.online,
        );
        return;
    }
    if (!snap.online) {
        settingsDrawer.syncOfflineWorld('Offline · Unvisited islands unavailable', 'Offline', true);
        return;
    }
    const sizeText = snap.zonesBytes > 0 ? formatBytes(snap.zonesBytes) : '';
    settingsDrawer.syncOfflineWorld(
        sizeText ? `Save all islands (${sizeText})` : 'Save all islands for offline play',
        'Download',
        false,
    );
}
let paperBoatCount = saveData.paperBoatCount ?? 0;
let specialBoatStarted = Boolean(saveData.specialBoatStarted);
let specialBoatQuestCompleted = Boolean(saveData.specialBoatQuestCompleted);
let boatsStillVisibleUntilZoneChange = false;
const specialBoatMessages: Record<string, string> = { ...(saveData.specialBoatMessages ?? {}) };
let inboxCategories: InboxCategoryEntry[] = [...(saveData.inboxCategories ?? [])];

function normalizeReadSpecialBoats(
    perBoatKeys: readonly string[] | undefined,
    legacyZoneIds: readonly string[] | undefined,
): string[] {
    const out = new Set<string>();
    for (const k of perBoatKeys ?? []) {
        if (typeof k === 'string' && k.includes(':')) out.add(k);
    }
    for (const z of legacyZoneIds ?? []) {
        if (typeof z !== 'string') continue;
        if (z.includes(':')) {
            out.add(z);
        } else {
            const firstMatch = SPECIAL_BOAT_STOPS.find((s) => s.zoneId === z);
            if (firstMatch) out.add(firstMatch.key);
        }
    }
    return [...out];
}

const readSpecialBoats = new Set<string>(
    normalizeReadSpecialBoats(saveData.readSpecialBoats, saveData.readSpecialBoatZones),
);
const specialMusic = new SpecialMusicPlayer();

function isSpecialBoatPlayer(): boolean {
    return isSpecialBoatEmail(activeUserEmail) && moonLevel >= 3;
}

function areSpecialBoatsVisible(): boolean {
    if (!isSpecialBoatPlayer()) return false;
    if (boatsStillVisibleUntilZoneChange) return true;
    return specialBoatStarted && !specialBoatQuestCompleted;
}

function syncZoneSpecialBoatVisibility(zone: ZoneInstance | null | undefined): void {
    if (!zone) return;
    const show = areSpecialBoatsVisible() || Boolean(sceneEditor?.isActive);
    zone.root.traverse((obj) => {
        if (obj.userData.specialBoatOnly) {
            obj.visible = show;
        }
    });
}
let cloudSyncTimer: number | null = null;

function scheduleCloudSave(): void {
    if (!activeUserId) {
        if (wantsAutoReconnect && cachedAccount) {
            setOfflineSaveDirty(true);
        }
        return;
    }
    if (!offlineManager.isOnline()) {
        setOfflineSaveDirty(true);
        return;
    }
    if (cloudSyncTimer !== null) window.clearTimeout(cloudSyncTimer);
    const uid = activeUserId;
    cloudSyncTimer = window.setTimeout(() => {
        cloudSyncTimer = null;
        if (!offlineManager.isOnline()) {
            setOfflineSaveDirty(true);
            return;
        }
        const payload = buildSavePayload();
        void upsertPlayerSave(
            uid,
            resources.sunmotes,
            resources.starlight,
            payload as unknown as Record<string, unknown>,
        ).then((res) => {
            setOfflineSaveDirty(Boolean(res.error));
        });
    }, 1200);
}

function persist(): void {
    writeSave(buildSavePayload());
    scheduleCloudSave();
}

// Environment & entity systems
const tide = new TideSystem();
const water = new WaterSystem(scene);
water.update(0, tide.currentY);
const atmosphere = new AtmosphereSystem(scene, water);
atmosphere.syncInstant(cycleElapsed);
const sky = new SkySystem(scene);
timeMode = atmosphere.getCurrentPhase(cycleElapsed);
hudRainState = atmosphere.getRainFactor() >= 0.25;

const MAX_WARM_LIGHTS = 6;
const warmLightPool: THREE.PointLight[] = Array.from(
    { length: MAX_WARM_LIGHTS },
    () => new THREE.PointLight(0xffbb66, 0, 7.5, 1.8),
);
for (const l of warmLightPool) scene.add(l);

function getWarmLightSlots(tier: DetailTier): number {
    if (tier === 'low') return 3;
    if (tier === 'medium') return 5;
    return MAX_WARM_LIGHTS;
}

const weather = new WeatherParticles(scene);
const audio = new AudioEngine();
let systemsReadyForQuality = false;

function applyGraphicsQuality(
    quality: GraphicsQuality,
    saveChoice = true,
    overrideSettings?: GraphicsSettings,
): void {
    const resolvedSettings: GraphicsSettings = overrideSettings
        ? { ...overrideSettings }
        : quality === 'custom'
            ? { ...graphicsSettings }
            : { ...GRAPHICS_PRESET_SETTINGS[quality] };
    if (saveChoice) {
        graphicsQuality = quality;
        graphicsSettings = { ...resolvedSettings };
    }
    activeQuality = quality;
    activeGraphicsSettings = { ...resolvedSettings };

    audio.setQuality(resolvedSettings.effects);
    sky.setQuality(resolvedSettings.effects);
    water.setQuality(resolvedSettings.effects);
    document.body.classList.toggle('lt-low-fx', resolvedSettings.effects === 'low');
    maxPixelRatio = RESOLUTION_DPR[resolvedSettings.resolution];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.setSize(viewportWidth, viewportHeight);

    const activeSlots = getWarmLightSlots(resolvedSettings.lights);
    let lightCountChanged = false;
    for (let i = 0; i < warmLightPool.length; i++) {
        const shouldBeVisible = i < activeSlots;
        if (warmLightPool[i]!.visible !== shouldBeVisible) {
            warmLightPool[i]!.visible = shouldBeVisible;
            lightCountChanged = true;
        }
    }

    MistField.setGlobalQuality(resolvedSettings.effects);
    weather.setQuality(resolvedSettings.effects);
    if (systemsReadyForQuality) {
        moonGuideWisp.setQuality(resolvedSettings.effects);
        winterZoneOverlay.setLowQuality(resolvedSettings.effects === 'low');
    }

    const shadowCfg = SHADOW_CONFIG[resolvedSettings.shadows];
    const shaderFlagsChanged =
        lightCountChanged ||
        renderer.shadowMap.enabled !== shadowCfg.shadows ||
        renderer.shadowMap.type !== shadowCfg.shadowType;
    renderer.shadowMap.enabled = shadowCfg.shadows;
    renderer.shadowMap.type = shadowCfg.shadowType;
    atmosphere.setShadowQuality(shadowCfg.shadows, shadowCfg.shadowMapSize);

    if (shaderFlagsChanged) {
        scene.traverse((obj) => {
            const mat = (obj as THREE.Mesh).material;
            if (!mat) return;
            const mats = Array.isArray(mat) ? mat : [mat];
            for (const m of mats) m.needsUpdate = true;
        });
    }
}

const initWithEditorParam = import.meta.env.DEV
    ? new URLSearchParams(window.location.search).get('editor')
    : null;
const startWithPortal = initWithEditorParam !== '1' && initWithEditorParam !== 'true';
applyGraphicsQuality(startWithPortal ? 'low' : graphicsQuality, false);
if (startWithPortal) minFrameMs = 1000 / 30;
const audioRightVec = new THREE.Vector3(1, 0, 0);
const WAVE_SAMPLE_DIRS = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)] as const;
});
const WAVE_SAMPLE_RINGS = [1.8, 4.0, 6.8, 10.2] as const;
const WAVE_MAX_DIST = 11.5;
let waveSampleCooldown = 0;
const cachedWaveSample = { proximity: 0, x: 0, z: 0, isBoulder: false };

function updateWaveProximitySample(
    dt: number,
    zone: ZoneInstance | null,
    px: number,
    pz: number,
    tideY: number,
): typeof cachedWaveSample | null {
    if (!zone) return null;
    waveSampleCooldown -= dt;
    if (waveSampleCooldown > 0) return cachedWaveSample;
    waveSampleCooldown = 0.16;

    const getH = zone.navigation.getTerrainHeight;
    const d0 = getH(px, pz) - tideY;
    let bestDist = Infinity;
    let bestX = px;
    let bestZ = pz;
    let isBoulder = false;

    if (Math.abs(d0) < 0.08) {
        bestDist = 0;
        // Pick the direction toward deeper water for stereo panning
        let deepest = d0;
        for (const [dx, dz] of WAVE_SAMPLE_DIRS) {
            const sx = px + dx * 2.0;
            const sz = pz + dz * 2.0;
            const hd = getH(sx, sz) - tideY;
            if (hd < deepest) {
                deepest = hd;
                bestX = sx;
                bestZ = sz;
            }
        }
    } else {
        for (const [dx, dz] of WAVE_SAMPLE_DIRS) {
            let prevR = 0;
            let prevD = d0;
            for (const r of WAVE_SAMPLE_RINGS) {
                const sx = px + dx * r;
                const sz = pz + dz * r;
                const curD = getH(sx, sz) - tideY;
                if ((prevD > 0 && curD <= 0) || (prevD <= 0 && curD > 0)) {
                    const frac = Math.abs(prevD) / Math.max(0.0001, Math.abs(prevD - curD));
                    const crossR = prevR + (r - prevR) * frac;
                    if (crossR < bestDist) {
                        bestDist = crossR;
                        bestX = px + dx * crossR;
                        bestZ = pz + dz * crossR;
                        isBoulder = false;
                    }
                    break;
                }
                prevR = r;
                prevD = curD;
            }
        }
    }

    const boulders = zone.waterBoulders;
    if (boulders && boulders.length > 0) {
        for (let i = 0; i < boulders.length; i++) {
            const b = boulders[i]!;
            if (b.groundY >= tideY + 0.14 || b.topY <= tideY - 0.12) continue;
            const edgeDist = Math.max(0, Math.hypot(px - b.x, pz - b.z) - b.r);
            if (edgeDist < bestDist || (edgeDist < bestDist + 0.6 && edgeDist < 1.8)) {
                bestDist = edgeDist;
                bestX = b.x;
                bestZ = b.z;
                isBoulder = true;
            }
        }
    }

    cachedWaveSample.proximity =
        bestDist < WAVE_MAX_DIST ? Math.pow(Math.max(0, 1 - bestDist / WAVE_MAX_DIST), 1.35) : 0;
    cachedWaveSample.x = bestX;
    cachedWaveSample.z = bestZ;
    cachedWaveSample.isBoulder = isBoulder;
    return cachedWaveSample;
}
const projectiles = new ProjectileSystem(scene);
const interactables = new InteractableManager();
const cinematic = new CinematicDirector();
const wanderer = new Wanderer(
    scene,
    saveData.cloakColor,
    saveData.wearHat,
    saveData.hairStyle,
    saveData.headAccessory ?? DEFAULT_HEAD_ACCESSORY_ID,
    saveData.outfit ?? DEFAULT_OUTFIT_ID,
);
applyFogClearingToObject(wanderer.group, 0.42);
wanderer.setWaterWalk(saveData.waterWalkUnlocked);
const remoteWanderers = new RemoteWandererManager(scene);
const sparkBursts = new SparkBurstManager(scene);
const kitsuneMaiden = new KitsuneShrineMaiden(scene);
const valleyMemoryApparition = new ValleyMemoryApparition({ useOwnLight: false });
scene.add(valleyMemoryApparition.group);
const resourceSystem = new ResourceSystem(scene, {
    onCollect: (kind, zoneId, spotId) => {
        resources[kind] += 1;
        if (spotId) {
            let map = collectedSpotMap.get(zoneId);
            if (!map) {
                map = new Map();
                collectedSpotMap.set(zoneId, map);
            }
            map.set(spotId, Math.floor(cycleElapsed / FULL_DAY_CYCLE_SECONDS));
        }
        persist();
        audio.init();
        audio.playResourceChime(kind);
        hud.syncResources(resources.sunmotes, resources.starlight, kind);
        shrineModal.syncBalances(resources.sunmotes, resources.starlight);
    },
});

const forestWispSystem = new ForestWispSystem(scene, (wispId) => {
    if (collectedForestWisps.has(wispId)) return;
    collectedForestWisps.add(wispId);
    persist();
    if (moonDrawer.isOpen()) syncMoonDrawer();
    refreshQuest();
    audio.init();
    audio.playWindChime(0.14, 1);
    hud.showToast(`Forest wisp gathered (${getCarriedForestWisps()} carried)`);
});

const winterZoneOverlay = new WinterZoneOverlay(scene);
winterZoneOverlay.setLowQuality(activeGraphicsSettings.effects === 'low');
const syncWinterZoneOverlay = (zone: ZoneInstance | null, immediate = false): void => {
    if (!zone || !isChristmasSeasonActive()) {
        winterZoneOverlay.syncForZone(null, false);
        return;
    }
    const zoneMoments = getChristmasMomentsForZone(zone.id);
    const active = zoneMoments.some((m) => unlockedMoments.has(m.id));
    winterZoneOverlay.syncForZone(zone, active, 'winterSnow', immediate);
};

const rareMomentSystem = new RareMomentSystem(scene, cinematic, {
    isRewardOwned: (rewardId) => unlockedItems.has(rewardId),
    isMomentCompleted: (moment) =>
        unlockedMoments.has(moment.id) && unlockedItems.has(moment.reward.id),
    onTeleportViewer: (x, z, facing) => {
        const curZone = zoneManager.getCurrent();
        if (!curZone) return;
        wanderer.clearPath();
        wanderer.standUp();
        wanderer.stopPraying();
        wanderer.onPier = false;
        const surfaceY = curZone.navigation.getSurfaceHeight(x, z, false, 0);
        const y = curZone.id === 'openShallows' ? Math.max(surfaceY, tide.currentY + 0.03) : surfaceY;
        wanderer.position.set(x, y, z);
        wanderer.facing = facing;
        wanderer.group.position.copy(wanderer.position);
        wanderer.group.rotation.y = facing;
        pushLocalRoomState(true);
    },
    onLeadIn: (moment, isInTargetZone) => {
        hud.showEventBanner(isInTargetZone ? moment.leadInInside : moment.leadInOutside);
    },
    onMomentStarted: (moment) => {
        audio.init();
        audio.playChristmasMomentChime(moment.anchor.x, moment.anchor.z);
    },
    onMomentRecorded: (moment) => {
        if (!unlockedMoments.has(moment.id)) {
            unlockedMoments.add(moment.id);
            persist();
            syncMomentRewardsUi(zoneManager.getCurrent());
        }
    },
    onSkyDropSpawned: (_moment, x, z) => {
        audio.init();
        audio.playSkyDropChime(false, x, z);
    },
    onRewardCollected: (moment) => {
        unlockedItems.add(moment.reward.id);
        persist();
        audio.init();
        audio.playSkyDropChime(true, wanderer.position.x, wanderer.position.z);
        customizeDrawer.syncUnlockedItems(unlockedItems);
        syncCustomizeProps();
        hud.showToast(`Received ${moment.reward.label}`);
    },
    onCinematicStart: () => {
        closeAllDrawers();
        hud.setCinematicMode(true, { keepJumpVisible: true });
    },
    onCinematicCameraDetach: () => {
        hud.setCinematicMode(false);
    },
    onCinematicEnd: () => {
        hud.setCinematicMode(false);
        syncWinterZoneOverlay(zoneManager.getCurrent());
    },
});

if (import.meta.env.DEV) {
    (window as unknown as { __triggerChristmasMoment?: (id: string) => boolean }).__triggerChristmasMoment = (
        id: string,
    ) => {
        const curZone = zoneManager.getCurrent();
        if (!curZone) return false;
        return rareMomentSystem.triggerNowById(id, wanderer.position, (x, z) =>
            curZone.navigation.getTerrainHeight(x, z),
        );
    };
}

function areSunkenValleyWispsUnlocked(): boolean {
    return moonLevel >= 3 && completedQuestsSet.has('sunken');
}

function syncZoneWisps(zone: ZoneInstance | null): void {
    if (!zone) return;
    const enabled = !SUNKEN_VALLEY_ZONES.includes(zone.id) || areSunkenValleyWispsUnlocked();
    forestWispSystem.loadForZone(zone, collectedForestWisps, enabled);
}

const projectileCallbacks = {
    onRipple: (x: number, z: number, strength: number) => water.spawnRipple(x, z, strength),
    onPlop: (pitchMult: number, vol: number) =>
        audio.playWaterPlop(pitchMult, vol, wanderer.position.x, wanderer.position.z),
};

const wandererCallbacks = {
    onFootstep: (surface: FootstepSurface) => audio.playFootstep(surface),
    onRipple: (x: number, z: number, strength: number) => water.spawnRipple(x, z, strength),
    onPlop: (pitchMult: number, vol: number) =>
        audio.playWaterPlop(pitchMult, vol, wanderer.position.x, wanderer.position.z),
};

// UI Controllers
const elTeleportModal = document.getElementById('teleport-modal');
const elTeleportList = document.getElementById('teleport-list');
const TELEPORT_DESTINATIONS: readonly {
    readonly id: ZoneId;
    readonly label: string;
    readonly subtitle: string;
    readonly spawn: { readonly x: number; readonly z: number; readonly facing: number };
    readonly stage?: 'home' | 'coral' | 'glass' | 'valley';
}[] = [
        {
            id: 'terraceMeadow',
            label: 'Terrace Meadow Pavilion',
            subtitle: 'Home valley tea pavilion',
            spawn: { x: -0.65, z: -3.95, facing: 3.0 },
            stage: 'home',
        },
        {
            id: 'coral_isle_innermost_woods',
            label: 'Innermost Woods Pavilion',
            subtitle: 'Coral Isle summit tea pavilion',
            spawn: { x: 0.25, z: -5.25, facing: 3.0 },
            stage: 'coral',
        },
        {
            id: 'glass_flats_basin',
            label: 'Starlight Mirror Basin',
            subtitle: 'Glass Flats central tea pavilion',
            spawn: { x: -1.8, z: 2.2, facing: 0 },
            stage: 'glass',
        },
        {
            id: 'sunken_schoolyard',
            label: 'Old Schoolyard Pavilion',
            subtitle: 'Sunken Valley midpoint pavilion',
            spawn: { x: -3.2, z: -0.4, facing: 1.57 },
            stage: 'valley',
        },
    ];
const PAVILION_ZONE_IDS = new Set<ZoneId>([
    'terraceMeadow',
    ...customZoneManifest.filter((z) => z.hasPavilion).map((z) => z.id),
]);
const isTeleportOpen = (): boolean => elTeleportModal?.classList.contains('panel-visible') ?? false;
const setTeleportOpen = (open: boolean): void => {
    if (!elTeleportModal) return;
    elTeleportModal.classList.toggle('panel-visible', open);
    elTeleportModal.classList.toggle('panel-hidden', !open);
};
document.getElementById('btn-close-teleport')?.addEventListener('click', () => closeAllDrawers());

const renderTeleportList = (): void => {
    if (!elTeleportList) return;
    const currentId = zoneManager.getCurrent()?.id;
    const registeredIds = new Set(zoneManager.getRegisteredZones().map((z) => z.id));
    elTeleportList.innerHTML = '';
    for (const dest of TELEPORT_DESTINATIONS) {
        if (!registeredIds.has(dest.id) || !PAVILION_ZONE_IDS.has(dest.id)) continue;
        if (dest.stage === 'coral' && !saveData.coralTeleportUnlocked) continue;
        if (dest.stage === 'glass' && !saveData.glassFlatsTeleportUnlocked) continue;
        if (dest.stage === 'valley' && !saveData.valleyTeleportUnlocked) continue;
        const isHere = dest.id === currentId;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = isHere;
        btn.className = `w-full text-left rounded-xl p-3 border transition flex items-center justify-between gap-2 ${isHere
            ? 'bg-white/10 border-[#e9c983]/45 text-white/75 cursor-default'
            : 'bg-white/6 hover:bg-white/15 border-white/12 text-[#f8f5ee] cursor-pointer'
            }`;
        btn.innerHTML = `
            <div>
                <div class="text-xs font-medium">${dest.label}</div>
                <div class="text-[10.5px] text-white/55 mt-0.5">${dest.subtitle}</div>
            </div>
            <span class="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full ${isHere ? 'bg-[#e9c983]/20 text-[#f5dfaa]' : 'bg-white/10 text-white/75'
            }">${isHere ? 'Here' : 'Travel'}</span>
        `;
        if (!isHere) {
            btn.addEventListener('click', () => {
                audio.init();
                audio.playWindChime(0.26, 2);
                closeAllDrawers();
                zoneManager.transitionTo(dest.id, dest.spawn, (faded) => hud.setZoneFade(faded));
            });
        }
        elTeleportList.appendChild(btn);
    }
};

const elScryingModal = document.getElementById('scrying-modal');
const elScryingStatus = document.getElementById('scrying-status');
const elScryingVideo = document.getElementById('scrying-video') as HTMLVideoElement | null;
const elScryingYoutubeWrap = document.getElementById('scrying-youtube-wrap');
const elScryingYoutubeStage = document.getElementById('scrying-youtube-stage');
const elScryingPlaceholder = document.getElementById('scrying-placeholder');
const elScryingYtForm = document.getElementById('scrying-yt-form') as HTMLFormElement | null;
const elScryingYtInput = document.getElementById('scrying-yt-input') as HTMLInputElement | null;
const elScryingFriendsSection = document.getElementById('scrying-friends-section');
const elScryingFriendsList = document.getElementById('scrying-friends-list');
const btnScryingPlaceProp = document.getElementById('btn-scrying-place-prop') as HTMLButtonElement | null;
const btnScryingPickupProp = document.getElementById('btn-scrying-pickup-prop') as HTMLButtonElement | null;
const btnScryingResync = document.getElementById('btn-scrying-resync') as HTMLButtonElement | null;
const btnScryingShare = document.getElementById('btn-scrying-share') as HTMLButtonElement | null;
const btnScryingStop = document.getElementById('btn-scrying-stop') as HTMLButtonElement | null;
const btnScryingFullscreen = document.getElementById('btn-scrying-fullscreen') as HTMLButtonElement | null;
let cachedScryWrapRect: { left: number; top: number; width: number; height: number } | null = null;
let scryWrapRectDirty = true;
const invalidateScryWrapRect = (): void => {
    scryWrapRectDirty = true;
};

const btnScryingExpand = document.getElementById('btn-scrying-expand');
const btnScryFullscreenHud = document.getElementById('btn-scry-fullscreen');
const btnScryBenchExpandHud = document.getElementById('btn-scry-bench-expand');
const elScryBenchExpandLabel = document.getElementById('scry-bench-expand-label');
const btnUpdateReadyHud = document.getElementById('btn-update-ready');
let scryFullscreenBtnVisible = false;
let scryBenchExpandBtnVisible = false;
let scryBenchExpanded = false;
const SCRY_BENCH_EXPAND_DIST = 9.0;

const setScryingFullscreen = (fs: boolean): void => {
    if (!elScryingModal) return;
    elScryingModal.classList.toggle('scrying-fullscreen', fs);
    invalidateScryWrapRect();
    requestAnimationFrame(invalidateScryWrapRect);
};

const isScryingOpen = (): boolean => elScryingModal?.classList.contains('panel-visible') ?? false;
const setScryingOpen = (open: boolean): void => {
    if (!elScryingModal) return;
    if (!open) elScryingModal.classList.remove('scrying-fullscreen');
    elScryingModal.classList.toggle('panel-visible', open);
    elScryingModal.classList.toggle('panel-hidden', !open);
    invalidateScryWrapRect();
};

btnScryingExpand?.addEventListener('click', () => {
    if (!elScryingModal) return;
    setScryingFullscreen(!elScryingModal.classList.contains('scrying-fullscreen'));
});

elScryingModal?.addEventListener('scroll', invalidateScryWrapRect, { passive: true });

const getActiveScryTargetOwnerId = (): string | null => {
    if (screenShare?.isActive()) {
        return getLocalScryOwnerKey();
    }
    const sessions = youtubeWatch?.getAllSessions() ?? [];
    if (sessions.length === 0) return null;
    let bestOwner: string | null = null;
    let bestDist = Infinity;
    for (const s of sessions) {
        const d = _scrySessionDists.get(s.ownerId);
        if (d !== undefined && d < bestDist) {
            bestDist = d;
            bestOwner = s.ownerId;
        }
    }
    return bestOwner ?? sessions[0]!.ownerId;
};

const getSeatedNearbyScryOwnerId = (): string | null => {
    if (!wanderer.sitting || entryPortal.isOpen()) return null;
    const sessions = youtubeWatch?.getAllSessions() ?? [];
    if (sessions.length === 0) return null;
    let bestOwner: string | null = null;
    let bestDist = SCRY_BENCH_EXPAND_DIST;
    for (const s of sessions) {
        const d = _scrySessionDists.get(s.ownerId);
        if (d !== undefined && d <= bestDist) {
            bestDist = d;
            bestOwner = s.ownerId;
        }
    }
    return bestOwner;
};

const syncScryFullscreenHudButton = (): void => {
    if (btnScryFullscreenHud) {
        const hasVideo = getActiveScryTargetOwnerId() !== null && !entryPortal.isOpen();
        if (hasVideo !== scryFullscreenBtnVisible) {
            scryFullscreenBtnVisible = hasVideo;
            btnScryFullscreenHud.classList.toggle('hidden', !hasVideo);
            btnScryFullscreenHud.classList.toggle('inline-flex', hasVideo);
        }
    }
    if (btnScryBenchExpandHud) {
        const seatedOwner = getSeatedNearbyScryOwnerId();
        const showBenchExpand = seatedOwner !== null;
        if (!showBenchExpand && scryBenchExpanded) {
            scryBenchExpanded = false;
            btnScryBenchExpandHud.setAttribute('aria-pressed', 'false');
            if (elScryBenchExpandLabel) elScryBenchExpandLabel.textContent = 'Expand View';
        }
        if (showBenchExpand !== scryBenchExpandBtnVisible) {
            scryBenchExpandBtnVisible = showBenchExpand;
            btnScryBenchExpandHud.classList.toggle('hidden', !showBenchExpand);
            btnScryBenchExpandHud.classList.toggle('inline-flex', showBenchExpand);
        }
    }
};

btnScryBenchExpandHud?.addEventListener('click', () => {
    if (!getSeatedNearbyScryOwnerId()) return;
    scryBenchExpanded = !scryBenchExpanded;
    btnScryBenchExpandHud.setAttribute('aria-pressed', String(scryBenchExpanded));
    if (elScryBenchExpandLabel) {
        elScryBenchExpandLabel.textContent = scryBenchExpanded ? 'Shrink View' : 'Expand View';
    }
});

btnScryFullscreenHud?.addEventListener('click', () => {
    const ownerId = getActiveScryTargetOwnerId();
    if (!ownerId) return;
    openScryingModal(ownerId, true);
});

btnUpdateReadyHud?.addEventListener('click', () => {
    offlineManager.applyPendingUpdateAndReload();
});

if (!import.meta.env.DEV && typeof __LOWTIDE_BUILD_ID__ === 'string' && __LOWTIDE_BUILD_ID__) {
    let lastVersionCheckMs = 0;
    let updateDetected = false;
    const checkBuildUpdate = (): void => {
        if (updateDetected || document.hidden || !offlineManager.isOnline()) return;
        const now = Date.now();
        if (now - lastVersionCheckMs < 15_000) return;
        lastVersionCheckMs = now;
        void fetch(`/version.json?t=${now}`, { cache: 'no-store' })
            .then((r) => (r.ok ? (r.json() as Promise<{ v?: string }>) : null))
            .then((data) => {
                if (data?.v && data.v !== __LOWTIDE_BUILD_ID__) {
                    updateDetected = true;
                    btnUpdateReadyHud?.classList.remove('hidden');
                    btnUpdateReadyHud?.classList.add('inline-flex');
                }
            })
            .catch(() => {});
    };
    window.setTimeout(checkBuildUpdate, 15_000);
    window.setInterval(checkBuildUpdate, 60_000);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkBuildUpdate();
    });
    window.addEventListener('focus', checkBuildUpdate);
}
document.getElementById('btn-close-scrying')?.addEventListener('click', () => {
    const playingYt = Boolean(youtubeWatch?.isActive() && !screenShare?.isActive());
    closeAllDrawers();
    if (playingYt) {
        hud.showToast(
            activeScryVisuals.size > 0
                ? 'Minimized — playing live on Scrying Glass'
                : 'Minimized — place your Scrying Glass to watch in the world',
        );
    }
});

let pocketConsoleModal: PocketConsoleModal | null = null;
let pocketConsoleLoadPromise: Promise<PocketConsoleModal> | null = null;
let pocketConsoleWantOpen = false;
const ensurePocketConsoleModal = (): Promise<PocketConsoleModal> => {
    if (pocketConsoleModal) return Promise.resolve(pocketConsoleModal);
    if (pocketConsoleLoadPromise) return pocketConsoleLoadPromise;
    pocketConsoleLoadPromise = import('./ui/PocketConsoleModal')
        .then(({ PocketConsoleModal: ModalCtor }) => {
            if (!pocketConsoleModal) {
                pocketConsoleModal = new ModalCtor(audio, {
                    onClose: () => closeAllDrawers(),
                    getAppearance: () => ({
                        cloakId: saveData.cloakColor,
                        hairId: saveData.hairStyle,
                    }),
                    getSessionUser: () => ({
                        userId: activeUserId,
                        displayName:
                            activeProfile?.displayName ??
                            (wantsAutoReconnect ? cachedAccount?.displayName : undefined) ??
                            'Wanderer',
                    }),
                    getCachedUserId: () => cachedAccount?.userId ?? null,
                    getGameRecord: (gameId: ConsoleGameId) => {
                        const cur = minigameRecords[gameId];
                        return cur ? { ...cur } : createEmptyMinigameRecord();
                    },
                    onGameRecordUpdated: (gameId: ConsoleGameId, record: LocalMinigameRecord) => {
                        minigameRecords[gameId] = normalizeMinigameRecord(record);
                        if (gameId === 'tide_runner') {
                            tideRunnerBestScore = Math.max(
                                tideRunnerBestScore,
                                minigameRecords[gameId].bestScore,
                            );
                        }
                        persist();
                    },
                    getOnlinePeers: () =>
                        remoteWanderers
                            .getAllPlayerIds()
                            .map((uid) => {
                                const p = remoteWanderers.getPlayer(uid);
                                if (!p) return null;
                                return {
                                    userId: uid,
                                    displayName: p.displayName,
                                    cloakColor: p.cloakColor,
                                };
                            })
                            .filter((p): p is { userId: string; displayName: string; cloakColor: CloakId } => p !== null),
                    sendMinigameMsg: (toUserId, gameId, payload) => {
                        roomClient.sendMinigameMsg(toUserId, gameId, payload);
                    },
                    onSandSketchInviteHandled: () => {
                        incomingSandSketchInvite = null;
                        syncActiveCoopBanner();
                    },
                    onPlayStateChange: () => {
                        syncConsoleAwayTimer();
                    },
                    onRequestSignIn: () => {
                        if (!offlineManager.isOnline()) {
                            hud.showToast('Connect to the internet to sign in');
                            return;
                        }
                        closeAllDrawers();
                        entryPortal.open('auth', 'signin');
                        syncInterfaceChrome();
                    },
                    onToast: (message) => {
                        hud.showToast(message);
                    },
                    onScoresUploaded: (_count, updatedHighScores) => {
                        mergeUploadedHighScores(updatedHighScores);
                        scheduleCloudSave();
                    },
                });
                if (incomingSandSketchInvite) {
                    pocketConsoleModal.setPendingSandSketchInvite(incomingSandSketchInvite);
                }
            }
            return pocketConsoleModal;
        })
        .catch((err) => {
            pocketConsoleLoadPromise = null;
            throw err;
        });
    return pocketConsoleLoadPromise;
};
const clearConsoleAwayTimer = (): void => {
    if (consoleAwayTimerId !== null) {
        window.clearTimeout(consoleAwayTimerId);
        consoleAwayTimerId = null;
    }
};
const setConsoleAwayActive = (active: boolean): void => {
    if (consoleAwayActive === active) return;
    consoleAwayActive = active;
    pushLocalRoomState(true);
    if (active) {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
    } else if (!document.hidden && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
    }
};
const syncConsoleAwayTimer = (): void => {
    clearConsoleAwayTimer();
    const playing = pocketConsoleModal?.isPlayingGame() ?? false;
    if (!playing) {
        setConsoleAwayActive(false);
        return;
    }
    const delayMs = Math.round(consoleIdleMinutes * 60_000);
    if (delayMs <= 0) {
        setConsoleAwayActive(true);
        return;
    }
    consoleAwayTimerId = window.setTimeout(() => {
        consoleAwayTimerId = null;
        if (pocketConsoleModal?.isPlayingGame()) {
            setConsoleAwayActive(true);
        }
    }, delayMs);
};
const isPocketConsoleOpen = (): boolean => pocketConsoleModal?.isOpen() ?? false;
const setPocketConsoleOpen = (open: boolean): void => {
    pocketConsoleWantOpen = open;
    if (!open) {
        pocketConsoleModal?.setOpen(false);
        return;
    }
    if (pocketConsoleModal) {
        pocketConsoleModal.setOpen(true);
        return;
    }
    void ensurePocketConsoleModal()
        .then((modal) => {
            if (!pocketConsoleWantOpen) return;
            modal.setOpen(true);
            syncInterfaceChrome();
            hud.revealMobileHud();
        })
        .catch(() => {
            pocketConsoleWantOpen = false;
        });
};
const openPocketConsoleModal = (): void => {
    closeAllDrawers();
    wanderer.clearPath();
    joystick.reset();
    setPocketConsoleOpen(true);
    syncInterfaceChrome();
    hud.revealMobileHud();
};

const elMoonGuideConfirmModal = document.getElementById('moon-guide-confirm-modal');
const elMoonGuideConfirmDesc = document.getElementById('moon-guide-confirm-desc');
const isMoonGuideConfirmOpen = (): boolean =>
    elMoonGuideConfirmModal?.classList.contains('panel-visible') ?? false;
const setMoonGuideConfirmOpen = (open: boolean): void => {
    if (!elMoonGuideConfirmModal) return;
    elMoonGuideConfirmModal.classList.toggle('panel-visible', open);
    elMoonGuideConfirmModal.classList.toggle('panel-hidden', !open);
};
document
    .getElementById('btn-close-moon-guide-confirm')
    ?.addEventListener('click', () => closeAllDrawers());
document
    .getElementById('btn-moon-guide-cancel')
    ?.addEventListener('click', () => closeAllDrawers());

const elMoonSkillResetModal = document.getElementById('moon-skill-reset-modal');
const elMoonSkillResetSubtitle = document.getElementById('moon-skill-reset-subtitle');
const elMoonSkillResetSunBtn = document.getElementById('btn-moon-skill-reset-sunmotes') as HTMLButtonElement | null;
const elMoonSkillResetStarBtn = document.getElementById('btn-moon-skill-reset-starlight') as HTMLButtonElement | null;
const elMoonSkillResetSunCost = document.getElementById('moon-skill-reset-sunmotes-cost');
const elMoonSkillResetStarCost = document.getElementById('moon-skill-reset-starlight-cost');
let pendingSkillCooldownReset: 'tide' | 'tidewalk' | 'glide' | null = null;
const isMoonSkillResetOpen = (): boolean =>
    elMoonSkillResetModal?.classList.contains('panel-visible') ?? false;
const setMoonSkillResetOpen = (open: boolean): void => {
    if (!elMoonSkillResetModal) return;
    elMoonSkillResetModal.classList.toggle('panel-visible', open);
    elMoonSkillResetModal.classList.toggle('panel-hidden', !open);
    if (!open) pendingSkillCooldownReset = null;
};
document
    .getElementById('btn-close-moon-skill-reset')
    ?.addEventListener('click', () => closeAllDrawers());
document
    .getElementById('btn-moon-skill-reset-cancel')
    ?.addEventListener('click', () => closeAllDrawers());
elMoonSkillResetSunBtn?.addEventListener('click', () => {
    const ability = pendingSkillCooldownReset;
    if (!ability) return;
    resetMoonCooldownWith(ability, 'sunmotes');
    closeAllDrawers();
});
elMoonSkillResetStarBtn?.addEventListener('click', () => {
    const ability = pendingSkillCooldownReset;
    if (!ability) return;
    resetMoonCooldownWith(ability, 'starlight');
    closeAllDrawers();
});

// Paper Boat Compose & Read Modals
const elPaperBoatComposeModal = document.getElementById('paper-boat-compose-modal');
const elPaperBoatComposeSubtitle = document.getElementById('paper-boat-compose-subtitle');
const elPaperBoatComposeForm = document.getElementById('paper-boat-compose-form') as HTMLFormElement | null;
const elPaperBoatComposeInput = document.getElementById('paper-boat-compose-input') as HTMLTextAreaElement | null;
const elPaperBoatCharCount = document.getElementById('paper-boat-char-count');
const paperBoatVariantBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#paper-boat-variant-toggle button[data-boat-variant]'),
);

const elPaperBoatReadModal = document.getElementById('paper-boat-read-modal');
const elPaperBoatReadTitle = document.getElementById('paper-boat-read-title');
const elPaperBoatReadMeta = document.getElementById('paper-boat-read-meta');
const elPaperBoatReadMessage = document.getElementById('paper-boat-read-message');
const btnPickupPaperBoat = document.getElementById('btn-pickup-paper-boat') as HTMLButtonElement | null;

let composeBoatVariant: PaperBoatVariant = 'Parchment';
let activeReadBoatId: string | null = null;
let headphonesHintShown = false;

function showHeadphonesHintOnce(): void {
    if (headphonesHintShown || readSpecialBoats.size > 0) return;
    headphonesHintShown = true;
    hud.showToast('Headphones recommended before beginning this journey');
}

const isPaperBoatComposeOpen = (): boolean =>
    elPaperBoatComposeModal?.classList.contains('panel-visible') ?? false;
const setPaperBoatComposeOpen = (open: boolean): void => {
    if (!elPaperBoatComposeModal) return;
    elPaperBoatComposeModal.classList.toggle('panel-visible', open);
    elPaperBoatComposeModal.classList.toggle('panel-hidden', !open);
};
const isPaperBoatReadOpen = (): boolean =>
    elPaperBoatReadModal?.classList.contains('panel-visible') ?? false;
const setPaperBoatReadOpen = (open: boolean): void => {
    if (!elPaperBoatReadModal) return;
    elPaperBoatReadModal.classList.toggle('panel-visible', open);
    elPaperBoatReadModal.classList.toggle('panel-hidden', !open);
    if (!open) activeReadBoatId = null;
};

document.getElementById('btn-close-paper-boat-compose')?.addEventListener('click', () => closeAllDrawers());
document.getElementById('btn-cancel-paper-boat-compose')?.addEventListener('click', () => closeAllDrawers());
document.getElementById('btn-close-paper-boat-read')?.addEventListener('click', () => closeAllDrawers());
document.getElementById('btn-done-paper-boat-read')?.addEventListener('click', () => closeAllDrawers());

elPaperBoatComposeInput?.addEventListener('input', () => {
    const len = elPaperBoatComposeInput.value.length;
    if (elPaperBoatCharCount) elPaperBoatCharCount.textContent = `${len} / 200`;
});

for (const btn of paperBoatVariantBtns) {
    btn.addEventListener('click', () => {
        const v = btn.dataset.boatVariant;
        composeBoatVariant = v === 'Starlight' || v === 'Blush' ? v : 'Parchment';
        for (const b of paperBoatVariantBtns) {
            b.classList.toggle('selected', b.dataset.boatVariant === composeBoatVariant);
        }
    });
}

const hasBlockingModalOpen = (): boolean =>
    entryPortal.isOpen() ||
    unifiedMenu.isOpen() ||
    customizeDrawer.isOpen() ||
    journeyDrawer.isOpen() ||
    moonDrawer.isOpen() ||
    shrineModal.isOpen() ||
    friendshipModal.isOpen() ||
    friendsDrawer.isOpen() ||
    isTeleportOpen() ||
    isScryingOpen() ||
    isDeviceConflictOpen() ||
    isMoonGuideConfirmOpen() ||
    isMoonSkillResetOpen() ||
    isPaperBoatComposeOpen() ||
    isPaperBoatReadOpen() ||
    isPocketConsoleOpen() ||
    (treeDecoratorModal?.isOpen() ?? false);

const isInstrumentOpen = (): boolean => instrumentOverlay?.isOpen() ?? false;

const hasOpenInterface = (): boolean =>
    hasBlockingModalOpen() ||
    isInstrumentOpen() ||
    propPlacement.isActive ||
    moonDrownTimer > 0 ||
    moonReviveDeadlineMs > 0;

const shouldHideJoystick = (): boolean =>
    entryPortal.isOpen() ||
    isInstrumentOpen() ||
    propPlacement.isActive ||
    moonDrownTimer > 0 ||
    moonReviveDeadlineMs > 0;

const syncInterfaceChrome = (): void => {
    hud.setInterfaceOpen(hasOpenInterface(), shouldHideJoystick());
};

let lastInstrumentTapTime = 0;
let lastInstrumentTapX = 0;
let lastInstrumentTapY = 0;
let instrumentExitTapGuardUntil = 0;
let instrumentOpenSeq = 0;

const closeInstrument = (): void => {
    instrumentOpenSeq++;
    lastInstrumentTapTime = 0;
    instrumentOverlay?.setOpen(false);
    wanderer.setPlayingInstrument(null);
    customizeDrawer.syncInstruments(unlockedInstruments, null);
    syncInterfaceChrome();
};

const openInstrument = (id: InstrumentId): void => {
    closeAllDrawers();
    wanderer.clearPath();
    joystick.reset();
    lastInstrumentTapTime = 0;
    wanderer.setPlayingInstrument(id);
    customizeDrawer.syncInstruments(unlockedInstruments, id);
    const seq = ++instrumentOpenSeq;
    const showOverlay = (overlay: InstrumentOverlay): void => {
        if (seq !== instrumentOpenSeq || wanderer.playingInstrument !== id) return;
        overlay.setScale(savedInstrumentScale, false);
        overlay.setTitle(INSTRUMENTS[id].label);
        overlay.setOpen(true);
        syncInterfaceChrome();
        hud.revealMobileHud();
    };
    if (instrumentOverlay) {
        showOverlay(instrumentOverlay);
    } else {
        void ensureInstrumentOverlay()
            .then(showOverlay)
            .catch(() => { });
    }
};

const closeAllDrawers = () => {
    instrumentOpenSeq++;
    treeDecoratorOpenSeq++;
    lastInstrumentTapTime = 0;
    if (propPlacement.isActive) propPlacement.cancel();
    unifiedMenu.close();
    customizeDrawer.setOpen(false);
    journeyDrawer.setOpen(false);
    moonDrawer.setOpen(false);
    shrineModal.setOpen(false);
    friendshipModal.setOpen(false);
    friendsDrawer.setOpen(false);
    friendsChatOverlay?.setOpen(false);
    setTeleportOpen(false);
    setScryingOpen(false);
    setMoonGuideConfirmOpen(false);
    setMoonSkillResetOpen(false);
    setPaperBoatComposeOpen(false);
    setPaperBoatReadOpen(false);
    setPocketConsoleOpen(false);
    treeDecoratorModal?.close();
    instrumentOverlay?.setOpen(false);
    wanderer.setPlayingInstrument(null);
    customizeDrawer.syncInstruments(unlockedInstruments, null);
    wanderer.stopPraying();
    syncInterfaceChrome();
};

const setZoom = (val: number): number => {
    const minZoom = computeMinZoom(zoneManager.getCurrent()?.worldSize ?? 44);
    targetZoom = Math.max(minZoom, Math.min(MAX_ZOOM, Math.round(val * 20) / 20));
    settingsDrawer.syncZoom(targetZoom);
    return targetZoom;
};

const syncZoomLimits = (worldSize = zoneManager.getCurrent()?.worldSize ?? 44): void => {
    const minZoom = computeMinZoom(worldSize);
    settingsDrawer.syncZoomBounds(minZoom, MAX_ZOOM);
    setZoom(targetZoom);
    cameraZoom = Math.max(minZoom, Math.min(MAX_ZOOM, cameraZoom));
};

const triggerActiveInteraction = () => {
    if (wanderer.sitting) {
        wanderer.standUp();
        return;
    }
    if (wanderer.praying) {
        closeAllDrawers();
        return;
    }
    interactables.triggerActive();
};

const triggerPlayerJump = () => {
    if (sceneEditor?.isActive || entryPortal.isOpen() || isInstrumentOpen()) return;
    if (moonDrownTimer > 0 || moonReviveDeadlineMs > 0) return;
    if (cinematic.isPlaying && !cinematic.isCameraDetached) {
        if (cinematic.canJumpDetachCamera) {
            cinematic.detachCamera();
        }
        return;
    }
    audio.init();
    if (wanderer.sitting) {
        wanderer.standUp();
        return;
    }
    if (wanderer.praying) {
        closeAllDrawers();
        return;
    }
    const curZone = zoneManager.getCurrent();
    if (curZone) {
        wanderer.triggerHop(tide.currentY, curZone.navigation);
    }
};

const toggleFullscreen = (): void => {
    const docAny = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
    };
    const rootAny = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const activeEl = document.fullscreenElement ?? docAny.webkitFullscreenElement;
    if (activeEl) {
        if (document.exitFullscreen) void document.exitFullscreen().catch(() => { });
        else docAny.webkitExitFullscreen?.();
    } else {
        if (document.documentElement.requestFullscreen) {
            void document.documentElement.requestFullscreen().catch(() => { });
        } else {
            rootAny.webkitRequestFullscreen?.();
        }
    }
};

const syncHudWeather = (): void => {
    hud.syncTopHud(timeMode, tide.highTide, audioEnabled, hudRainState, tide.tideLevel);
};

const hud = new HudController({
    onToggleAudio: () => {
        audio.init();
        audioEnabled = !audioEnabled;
        audio.setEnabled(audioEnabled);
        specialMusic.syncAudioSettings(audioEnabled, mix.music);
        syncHudWeather();
    },
    onToggleFullscreen: () => {
        audio.init();
        toggleFullscreen();
    },
    onToggleMenu: () => {
        audio.init();
        if (unifiedMenu.isOpen()) {
            closeAllDrawers();
        } else {
            closeAllDrawers();
            unifiedMenu.open(
                getTotalUnclaimedMomentRewards() > 0
                    ? 'moments'
                    : getUnreadInboxCount() > 0
                        ? 'inbox'
                        : 'settings',
            );
            syncInterfaceChrome();
            hud.revealMobileHud();
        }
    },
    onToggleMoonMenu: () => {
        audio.init();
        if (moonDrawer.isOpen()) {
            closeAllDrawers();
        } else {
            closeAllDrawers();
            syncMoonDrawer();
            moonDrawer.setOpen(true);
            syncInterfaceChrome();
            hud.revealMobileHud();
        }
    },
    onOpenJourney: () => {
        audio.init();
        if (journeyDrawer.isOpen()) {
            closeAllDrawers();
        } else {
            closeAllDrawers();
            refreshJourneyView();
            journeyDrawer.setOpen(true);
            syncInterfaceChrome();
            hud.revealMobileHud();
        }
    },
    onOpenCustomize: () => {
        audio.init();
        if (customizeDrawer.isOpen()) {
            closeAllDrawers();
        } else {
            closeAllDrawers();
            customizeDrawer.setOpen(true);
            syncInterfaceChrome();
            hud.revealMobileHud();
        }
    },
    onSummonGuide: () => {
        audio.init();
        summonMoonGuide();
    },
    onDismissMoonGuideHint: () => {
        dismissMoonGuideHint();
    },
    onTriggerAction: () => {
        audio.init();
        triggerActiveInteraction();
    },
    onTriggerJump: () => {
        triggerPlayerJump();
    },
    onToggleSprint: () => {
        audio.init();
        return wanderer.toggleSprint();
    },
    onTriggerMoonTide: () => triggerMoonSkillOrResetPrompt('tide'),
    onTriggerMoonTidewalk: () => triggerMoonSkillOrResetPrompt('tidewalk'),
    onTriggerMoonGlide: () => triggerMoonSkillOrResetPrompt('glide'),
});

const settingsDrawer = new SettingsDrawer({
    onToggleFollow: () => {
        followCamera = !followCamera;
        return followCamera;
    },
    onSetZoom: setZoom,
    onResetView: () => {
        followCamera = isPortraitViewport();
        targetOrbitYaw = 0;
        targetSitOrbitYaw = 0;
        targetSitOrbitPitch = DEFAULT_SIT_PITCH;
        setZoom(1.0);
        settingsDrawer.syncFollow(followCamera);
    },
    onSelectQuality: (quality) => {
        const prevEffects = graphicsSettings.effects;
        applyGraphicsQuality(quality);
        settingsDrawer.syncGraphics(
            graphicsQuality,
            fpsCap,
            graphicsSettings,
            renderer.getPixelRatio(),
        );
        persist();
        const cur = zoneManager.getCurrent();
        if (cur && prevEffects !== graphicsSettings.effects) {
            void zoneManager.loadZoneAsync(cur.id, {
                x: wanderer.position.x,
                z: wanderer.position.z,
                facing: wanderer.facing,
                onPier: wanderer.onPier,
            });
        }
    },
    onChangeGraphicsSetting: (key, value) => {
        const prevEffects = graphicsSettings.effects;
        const nextSettings: GraphicsSettings = { ...graphicsSettings, [key]: value };
        applyGraphicsQuality('custom', true, nextSettings);
        settingsDrawer.syncGraphics(
            graphicsQuality,
            fpsCap,
            graphicsSettings,
            renderer.getPixelRatio(),
        );
        persist();
        const cur = zoneManager.getCurrent();
        if (cur && prevEffects !== graphicsSettings.effects) {
            void zoneManager.loadZoneAsync(cur.id, {
                x: wanderer.position.x,
                z: wanderer.position.z,
                facing: wanderer.facing,
                onPier: wanderer.onPier,
            });
        }
    },
    onSelectFps: (fps) => {
        fpsCap = fps;
        minFrameMs = 1000 / fpsCap;
        persist();
    },
    onChangeConsoleIdleMinutes: (minutes) => {
        consoleIdleMinutes = sanitizeConsoleIdleMinutes(minutes, 1);
        persist();
        syncConsoleAwayTimer();
    },
    onChangeMix: (channel, val) => {
        audio.init();
        mix[channel] = val;
        audio.setMix({ [channel]: val });
        if (channel === 'music') {
            specialMusic.syncAudioSettings(audioEnabled, val);
        } else if (channel === 'voiceChat') {
            voiceChat?.setOutputVolume(val);
        }
    },
    onChangeVoiceSensitivity: (level) => {
        voiceSensitivity = level;
        voiceChat?.setSensitivity(level);
    },
    onAccountAction: () => {
        audio.init();
        if (activeUserId) {
            const signingOutId = activeUserId;
            void signOutAccount().then(() => {
                activeUserId = null;
                activeUserEmail = null;
                activeProfile = null;
                wantsAutoReconnect = false;
                clearCachedAccount();
                clearCachedLeaderboards(signingOutId);
                cachedAccount = null;
                entryPortal.setCachedAccount(null);
                specialMusic.stop();
                syncZoneSpecialBoatVisibility(zoneManager.getCurrent());
                activeAccessToken = null;
                friendUnlocksMap.clear();
                confirmedFriendIds.clear();
                for (const [id, b] of [...roomPaperBoats.entries()]) {
                    if (b.ownerUserId !== 'local') roomPaperBoats.delete(id);
                }
                syncScenePaperBoatsForZone(zoneManager.getCurrent());
                clearLocalSocialSession();
                screenShare?.resetAll();
                youtubeWatch?.resetAll();
                roomClient.disconnect();
                remoteWanderers.disposeAll();
                settingsDrawer.syncAccount(null);
                entryPortal.setSession(null);
                closeAllDrawers();
                entryPortal.open('landing');
                syncInterfaceChrome();
                hud.showToast('Signed out');
            });
        } else {
            if (!offlineManager.isOnline()) {
                hud.showToast('Connect to the internet to sign in');
                return;
            }
            closeAllDrawers();
            entryPortal.open('auth', 'signin');
            syncInterfaceChrome();
        }
    },
    onOfflineWorldAction: () => {
        audio.init();
        const snap = offlineManager.getSnapshot();
        if (!snap.online) {
            hud.showToast('Connect to the internet to manage offline islands');
            return;
        }
        if (snap.downloadingWorld) return;
        if (snap.worldReady) {
            void offlineManager.clearWorld().then((res) => {
                if (res.ok) hud.showToast('Cleared cached offline islands');
                else if (res.error) hud.showToast(res.error);
            });
        } else {
            void offlineManager.downloadWorld().then((res) => {
                if (res.ok) hud.showToast('All islands saved for offline exploring');
                else if (res.error) hud.showToast(res.error);
            });
        }
    },
    onResetProgress: () => {
        audio.init();
        clearPendingScores(activeUserId ?? cachedAccount?.userId ?? null);
        cinematic.cancel();
        wanderer.setCinematicPose(null);
        hud.setCinematicMode(false);
        saveData.waterWalkUnlocked = false;
        saveData.coralTeleportUnlocked = false;
        saveData.glassFlatsTeleportUnlocked = false;
        saveData.valleyTeleportUnlocked = false;
        saveData.coralIsleReached = false;
        visitedZonesSet.clear();
        completedQuestsSet.clear();
        saveData.lunarShardCollected = false;
        valleyOfferedWisps = 0;
        unlockedValleyBells.clear();
        valleyArtifactsFound.clear();
        pocketConsoleUnlocked = false;
        tideRunnerBestScore = 0;
        for (const k of Object.keys(minigameRecords)) delete minigameRecords[k];
        wanderer.setWaterWalk(false);
        wanderer.setLunarGlide(false);
        unlockedMoments.clear();
        claimedMoments.clear();
        completedMomentZones.clear();
        pendingStarlightZones.clear();
        litLanternMap.clear();
        for (const [zoneKey, ids] of Object.entries(getDefaultLitLanterns())) {
            litLanternMap.set(zoneKey, new Set(ids));
        }
        resources.sunmotes = 0;
        resources.starlight = 0;
        collectedSpotMap.clear();
        unlockedItems.clear();
        unlockedInstruments.clear();
        woodsFogClearUntilMs = 0;
        woodsFogClearBlend = 0;
        stillMirrorUntilMs = 0;
        moonLevel = 1;
        paperBoatCount = 0;
        specialBoatStarted = false;
        specialBoatQuestCompleted = false;
        boatsStillVisibleUntilZoneChange = false;
        for (const k of Object.keys(specialBoatMessages)) delete specialBoatMessages[k];
        inboxCategories = [];
        readSpecialBoats.clear();
        headphonesHintShown = false;
        specialMusic.stop();
        collectedForestWisps.clear();
        offeredForestWisps = 0;
        glassFlatsOfferedWisps = 0;
        moonTideCooldownUntilMs = 0;
        moonWaterWalkUntilMs = 0;
        moonWaterWalkCooldownUntilMs = 0;
        moonGlideUntilMs = 0;
        moonGlideCooldownUntilMs = 0;
        moonDrownTimer = 0;
        waterEscapeTimer = 0;
        wasTimedWaterWalkActive = false;
        wasLunarGlideActive = false;
        wanderer.setDrowning(false);
        closeMoonReviveModal();
        moonGuideWisp.setMoonLevel(1);
        hud.setMoonLevel(1);
        moonGuideWisp.vanish();
        removeOwnScryProp(true);
        shouldShowMoonGuideHint = true;
        localStorage.removeItem(MOON_GUIDE_HINT_KEY);
        if (SHRINE_APPEARANCE_IDS.has(saveData.hairStyle) || SEASONAL_COSMETIC_IDS.has(saveData.hairStyle)) {
            saveData.hairStyle = DEFAULT_HAIR_ID;
            wanderer.setHairStyle(DEFAULT_HAIR_ID);
            customizeDrawer.syncHair(DEFAULT_HAIR_ID);
        }
        if (SHRINE_APPEARANCE_IDS.has(saveData.cloakColor) || SEASONAL_COSMETIC_IDS.has(saveData.cloakColor)) {
            saveData.cloakColor = 'terracotta';
            wanderer.setCloak('terracotta');
            customizeDrawer.syncCloak('terracotta');
        }
        if (saveData.outfit && (SHRINE_APPEARANCE_IDS.has(saveData.outfit) || SEASONAL_COSMETIC_IDS.has(saveData.outfit))) {
            saveData.outfit = DEFAULT_OUTFIT_ID;
            wanderer.setOutfit(DEFAULT_OUTFIT_ID);
            customizeDrawer.syncOutfit(DEFAULT_OUTFIT_ID);
        }
        if (saveData.headAccessory) {
            saveData.headAccessory = DEFAULT_HEAD_ACCESSORY_ID;
            wanderer.setHeadAccessory(DEFAULT_HEAD_ACCESSORY_ID);
            customizeDrawer.syncHeadAccessory(DEFAULT_HEAD_ACCESSORY_ID);
        }
        tide.setHighTide(true);
        tide.currentY = tide.targetY;
        water.update(elapsedTime, tide.currentY);
        persist();
        closeAllDrawers();
        syncHudWeather();
        hud.syncResources(resources.sunmotes, resources.starlight);
        hud.syncFogClear(0);
        shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
        shrineModal.syncFogClearRemaining(0);
        shrineModal.syncStillMirrorRemaining(0);
        syncMoonShrineState();
        syncMomentRewardsUi(zoneManager.getCurrent());
        customizeDrawer.syncUnlockedItems(unlockedItems);
        customizeDrawer.syncInstruments(unlockedInstruments, null);
        syncCustomizeProps();
        zoneManager.loadZone('terraceMeadow');
        hud.showToast('Journey progress reset — High Tide returns');
    },
});

const sendCurrentOutfit = (): void => {
    roomClient.sendOutfit({
        displayName: activeProfile?.displayName,
        cloakColor: saveData.cloakColor,
        outfit: saveData.outfit ?? DEFAULT_OUTFIT_ID,
        hairStyle: saveData.hairStyle,
        headAccessory: saveData.headAccessory ?? DEFAULT_HEAD_ACCESSORY_ID,
        wearHat: saveData.wearHat,
    });
};

const customizeDrawer = new CustomizationDrawer({
    onClose: () => closeAllDrawers(),
    onSelectCloak: (cloak) => {
        if (isAppearanceLocked(cloak)) return;
        saveData.cloakColor = cloak;
        wanderer.setCloak(cloak);
        persist();
        sendCurrentOutfit();
    },
    onSelectOutfit: (outfit) => {
        if (isAppearanceLocked(outfit)) return;
        saveData.outfit = outfit;
        wanderer.setOutfit(outfit);
        persist();
        sendCurrentOutfit();
    },
    onSelectHair: (hair) => {
        if (isAppearanceLocked(hair)) return;
        saveData.hairStyle = hair;
        wanderer.setHairStyle(hair);
        persist();
        sendCurrentOutfit();
    },
    onSelectHeadAccessory: (accessory) => {
        if (accessory && isAppearanceLocked(accessory)) return;
        saveData.headAccessory = accessory ?? null;
        wanderer.setHeadAccessory(saveData.headAccessory);
        persist();
        sendCurrentOutfit();
    },
    onTogglePlayInstrument: (id) => {
        audio.init();
        if (!unlockedInstruments.has(id)) return;
        if (isInstrumentOpen() && wanderer.playingInstrument === id) {
            closeInstrument();
        } else {
            openInstrument(id);
        }
    },
    onChangeInstrumentScale: (scale) => {
        savedInstrumentScale = Math.max(0.72, Math.min(1.45, scale));
        if (instrumentOverlay) {
            instrumentOverlay.setScale(savedInstrumentScale, false);
        } else {
            try {
                localStorage.setItem('lowtide_inst_scale_v1', String(savedInstrumentScale));
            } catch {
                // Ignore storage access blocks
            }
        }
    },
    onPlaceScryProp: () => {
        audio.init();
        startInteractivePropPlacement('scrying');
    },
    onPickupScryProp: () => {
        audio.init();
        removeOwnScryProp(false);
    },
    onOpenScryProp: () => {
        audio.init();
        openScryingModal();
    },
    onOpenPaperBoatCompose: () => {
        audio.init();
        openPaperBoatComposeModal();
    },
    onOpenPocketConsole: () => {
        audio.init();
        openPocketConsoleModal();
    },
    onPlaceChristmasTree: () => {
        audio.init();
        startInteractivePropPlacement('tree');
    },
    onPickupChristmasTree: () => {
        audio.init();
        removeOwnChristmasTree(false);
    },
    onDecorateChristmasTree: () => {
        audio.init();
        const own = getOwnChristmasTree();
        if (own) openTreeDecoratorFor(own);
    },
    onPlaceDoubleBench: () => {
        audio.init();
        startInteractivePropPlacement('bench');
    },
    onPickupDoubleBench: () => {
        audio.init();
        removeOwnDoubleBench(false);
    },
});

let savedInstrumentScale = 1.0;
try {
    const rawScale = parseFloat(localStorage.getItem('lowtide_inst_scale_v1') ?? '');
    if (Number.isFinite(rawScale)) {
        savedInstrumentScale = Math.max(0.72, Math.min(1.45, rawScale));
    }
} catch {
    // Ignore storage access blocks
}

let instrumentOverlay: InstrumentOverlay | null = null;
let instrumentOverlayLoadPromise: Promise<InstrumentOverlay> | null = null;
const ensureInstrumentOverlay = (): Promise<InstrumentOverlay> => {
    if (instrumentOverlay) return Promise.resolve(instrumentOverlay);
    if (instrumentOverlayLoadPromise) return instrumentOverlayLoadPromise;
    instrumentOverlayLoadPromise = import('./ui/InstrumentOverlay')
        .then(({ InstrumentOverlay: OverlayCtor }) => {
            if (!instrumentOverlay) {
                instrumentOverlay = new OverlayCtor({
                    onPlayNote: (midiNote) => {
                        const inst = wanderer.playingInstrument ?? 'ukulele';
                        audio.init();
                        audio.playInstrumentNote(inst, midiNote);
                        wanderer.triggerStrum();
                        roomClient.sendUkulele(midiNote, inst);
                    },
                    onScaleChange: (scale) => {
                        savedInstrumentScale = scale;
                        customizeDrawer.syncInstrumentScale(scale);
                    },
                    onClose: closeInstrument,
                });
            }
            return instrumentOverlay;
        })
        .catch((err) => {
            instrumentOverlayLoadPromise = null;
            throw err;
        });
    return instrumentOverlayLoadPromise;
};

let fieldJournal: FieldJournal | null = null;
let fieldJournalLoadPromise: Promise<FieldJournal> | null = null;
let latestFieldJournalView: FieldJournalView | null = null;
const ensureFieldJournal = (): Promise<FieldJournal> => {
    if (fieldJournal) return Promise.resolve(fieldJournal);
    if (fieldJournalLoadPromise) return fieldJournalLoadPromise;
    fieldJournalLoadPromise = import('./ui/FieldJournal')
        .then(({ FieldJournal: JournalCtor }) => {
            if (!fieldJournal) {
                fieldJournal = new JournalCtor({
                    onClaimMoment: (momentId) => {
                        if (!unlockedMoments.has(momentId) || claimedMoments.has(momentId)) return;
                        claimedMoments.add(momentId);
                        resources.sunmotes += 1;
                        persist();
                        audio.init();
                        audio.playResourceChime('sunmotes');
                        hud.syncResources(resources.sunmotes, resources.starlight, 'sunmotes');
                        shrineModal.syncBalances(resources.sunmotes, resources.starlight);
                        syncMomentRewardsUi();
                    },
                    onClaimZoneStarlight: (zoneId) => {
                        if (!pendingStarlightZones.has(zoneId) || completedMomentZones.has(zoneId)) return;
                        pendingStarlightZones.delete(zoneId);
                        completedMomentZones.add(zoneId);
                        resources.starlight += 1;
                        persist();
                        audio.init();
                        audio.playResourceChime('starlight');
                        hud.syncResources(resources.sunmotes, resources.starlight, 'starlight');
                        shrineModal.syncBalances(resources.sunmotes, resources.starlight);
                        syncMomentRewardsUi();
                    },
                    onClaimOtherRewards: () => {
                        const curZone = zoneManager.getCurrent();
                        const curIds = new Set(curZone?.moments.map((m) => m.id) ?? []);
                        let gainedSunmotes = 0;
                        let gainedStarlight = 0;
                        for (const id of unlockedMoments) {
                            if (!claimedMoments.has(id) && !curIds.has(id)) {
                                claimedMoments.add(id);
                                gainedSunmotes += 1;
                            }
                        }
                        for (const zId of Array.from(pendingStarlightZones)) {
                            if (curZone && zId === curZone.id) continue;
                            pendingStarlightZones.delete(zId);
                            completedMomentZones.add(zId);
                            gainedStarlight += 1;
                        }
                        if (gainedSunmotes === 0 && gainedStarlight === 0) return;
                        resources.sunmotes += gainedSunmotes;
                        resources.starlight += gainedStarlight;
                        persist();
                        audio.init();
                        audio.playResourceChime(gainedStarlight > 0 ? 'starlight' : 'sunmotes');
                        hud.syncResources(
                            resources.sunmotes,
                            resources.starlight,
                            gainedStarlight > 0 ? 'starlight' : 'sunmotes',
                        );
                        shrineModal.syncBalances(resources.sunmotes, resources.starlight);
                        syncMomentRewardsUi(curZone);
                    },
                });
            }
            if (latestFieldJournalView) {
                fieldJournal.render(latestFieldJournalView);
            }
            return fieldJournal;
        })
        .catch((err) => {
            fieldJournalLoadPromise = null;
            throw err;
        });
    return fieldJournalLoadPromise;
};

// ---------------------------------------------------------------------------
// Guidance: quest milestones, journey view & the Guiding Moon Wisp
// ---------------------------------------------------------------------------
const questSystem = new QuestSystem();
const moonGuideWisp = new MoonGuideWisp(scene);
moonGuideWisp.setMoonLevel(moonLevel);
systemsReadyForQuality = true;
applyGraphicsQuality(activeQuality, false, activeGraphicsSettings);
const perfOverlay = new URLSearchParams(window.location.search).get('perf') === '1'
    ? new PerfOverlay()
    : null;
syncWaterWalkBlessing();
wasTimedWaterWalkActive = isTimedWaterWalkActive(Date.now());
wasLunarGlideActive = isLunarGlideActive(Date.now());
let activeQuests: QuestSnapshot[] = [];
let activeQuest: QuestSnapshot | null = null;
let trackedQuestId: string | null = null;
let lastQuestId: string | null = null;
let lastQuestHint: string | null = null;
let questInitialized = false;
let awaitingZoneBanner = false;
let zoneRevealSeq = 0;

const getZoneDisplayName = (zoneId: ZoneId): string => {
    const definition = zoneManager.getRegisteredZones().find((z) => z.id === zoneId);
    return definition?.name ?? zoneId;
};

const INSTRUMENT_ECHO_BY_ZONE: Partial<Record<ZoneId, number>> = {
    coral_isle_woods: 0.78,
    coral_isle_innermost_woods: 0.92,
    glass_flats_shallows: 0.85,
    glass_flats_shoal: 0.9,
    glass_flats_basin: 1.0,
    glass_flats_west_wing: 0.95,
    glass_flats_east_wing: 0.95,
    glass_flats_zenith: 1.0,
};

function getZoneInstrumentEcho(zoneId: ZoneId): number {
    return INSTRUMENT_ECHO_BY_ZONE[zoneId] ?? 0;
}

function getValleyLanternProgress(zoneId: ZoneId): { lit: number; total: number } {
    const manifestEntry = customZoneManifest.find((m) => m.id === zoneId);
    const ids =
        manifestEntry && manifestEntry.lanternIds.length > 0
            ? manifestEntry.lanternIds
            : (SUNKEN_VALLEY_LANTERN_IDS[zoneId] ?? []);
    if (ids.length === 0) return { lit: 0, total: 0 };
    const litSet = litLanternMap.get(zoneId);
    let lit = 0;
    for (const id of ids) {
        if (litSet?.has(id)) lit++;
    }
    return { lit, total: ids.length };
}

let lastSubmergedGateToastAt = 0;

function isValleyBellUnlocked(zoneId: ZoneId): boolean {
    const prog = getValleyLanternProgress(zoneId);
    if (prog.total > 0) return prog.lit >= prog.total;
    return true;
}

function getZoneLanternProgress(zoneId: ZoneId): { lit: number; total: number } {
    const ids = CORAL_WOODS_LANTERN_IDS[zoneId] ?? [];
    const litSet = litLanternMap.get(zoneId);
    let lit = 0;
    for (const id of ids) {
        if (litSet?.has(id)) lit++;
    }
    return { lit, total: ids.length };
}

function buildQuestContext(): QuestContext {
    const currentZone = zoneManager.getCurrent();
    const { coralCollected, glassCollected, valleyCollected } = getStageWispTotals();
    return {
        activeZoneId: currentZone?.id ?? 'terraceMeadow',
        activeZone: currentZone,
        isHighTide: tide.highTide,
        isDeepTide: tide.tideLevel === 'deep',
        waterWalkUnlocked: wanderer.waterWalkUnlocked,
        coralTeleportUnlocked: Boolean(saveData.coralTeleportUnlocked),
        glassFlatsTeleportUnlocked: Boolean(saveData.glassFlatsTeleportUnlocked),
        valleyTeleportUnlocked: Boolean(saveData.valleyTeleportUnlocked),
        coralIsleReached: Boolean(saveData.coralIsleReached),
        woodsFogClearActive: getWoodsFogClearRemainingMs() > 0,
        moonLevel,
        lunarShardCollected: Boolean(saveData.lunarShardCollected),
        valleyBellReady: isValleyBellUnlocked('sunken_valley_heart'),
        playerX: wanderer.position.x,
        playerZ: wanderer.position.z,
        isLanternLit: (zoneId, lanternId) => litLanternMap.get(zoneId)?.has(lanternId) ?? false,
        isWispCollected: (wispKey) => collectedForestWisps.has(wispKey),
        visitedZones: visitedZonesSet,
        rungWatchtowerBells: unlockedValleyBells,
        unlockedMoments,
        unlockedInstruments,
        completedQuests: completedQuestsSet,
        getCoralLanternProgress,
        getGlassLanternProgress,
        getZoneLanternProgress,
        getTransitionPointTo: (targetZone) => {
            if (!currentZone) return null;
            return findTransitionCentroid(currentZone.terrain, currentZone.worldSize, targetZone);
        },
        coralWisps: {
            collected: coralCollected,
            offered: offeredForestWisps,
            required: MOON_LV2_WISP_COST,
        },
        glassWisps: {
            collected: glassCollected,
            offered: glassFlatsOfferedWisps,
            required: MOON_LV3_WISP_COST,
        },
        valleyWisps: {
            collected: valleyCollected,
            offered: valleyOfferedWisps,
            required: MOON_LV4_WISP_COST,
        },
        resolveNearestWispTarget,
        isSpecialBoatPlayer: isSpecialBoatPlayer(),
        specialBoatStarted,
        specialBoatQuestCompleted,
        readSpecialBoats,
    };
}

function refreshJourneyView(): void {
    const blessings: string[] = [];
    if (saveData.waterWalkUnlocked) blessings.push("Tidewalker's Blessing");
    if (saveData.coralTeleportUnlocked) blessings.push('Pavilion Wayfinder Map');
    if (saveData.glassFlatsTeleportUnlocked) blessings.push('Glass Flats Wayfinder');
    if (saveData.valleyTeleportUnlocked) blessings.push('Sunken Valley Wayfinder');
    if (moonLevel >= 3) {
        blessings.push('Lunar Glide');
        blessings.push('Tidewalk Mastery');
        blessings.push('Nocturnal Resonance');
    }

    journeyDrawer.render({
        quests: activeQuests.map((q) => ({
            id: q.id,
            title: q.title,
            poeticHint: q.poeticHint,
            guidedMilestone: q.guidedMilestone,
            detail: q.detail ?? '',
            progress: q.progress ?? null,
            canGuide: q.canGuide,
            guideCostStarlight: q.guideCostStarlight,
            tracked: q.id === activeQuest?.id,
        })),
        blessings,
    });
}

const MOON_GUIDE_HINT_KEY = 'lowtide_moon_guide_hint_seen';
let shouldShowMoonGuideHint = !localStorage.getItem(MOON_GUIDE_HINT_KEY);

const dismissMoonGuideHint = (): void => {
    shouldShowMoonGuideHint = false;
    localStorage.setItem(MOON_GUIDE_HINT_KEY, '1');
    hud.setMoonGuideHintVisible(false);
};

function beginZoneIntroSequence(zoneName: string): void {
    const seq = ++zoneRevealSeq;
    awaitingZoneBanner = true;
    hud.setMoonGuideHintVisible(false);
    hud.showQuest(null);
    hud.showZoneBanner(zoneName, () => {
        if (seq !== zoneRevealSeq || entryPortal.isOpen()) return;
        awaitingZoneBanner = false;
        if (activeQuest) {
            hud.revealQuestWithPopup(
                {
                    poeticHint: activeQuest.poeticHint,
                    canGuide: activeQuest.canGuide,
                },
                () => {
                    if (
                        shouldShowMoonGuideHint &&
                        activeQuest?.canGuide &&
                        !hasOpenInterface() &&
                        !entryPortal.isOpen()
                    ) {
                        hud.setMoonGuideHintVisible(true);
                    }
                },
            );
        }
    });
}

function refreshQuest(): void {
    const prevActiveIds = new Set(activeQuests.map((q) => q.id));
    let ctx = buildQuestContext();
    let nextActive = questSystem.evaluateAll(ctx);

    // Record any previously active quest that has now finished so dependent quests unlock immediately
    let newlyCompleted = false;
    const nextActiveIds = new Set(nextActive.map((q) => q.id));
    for (const prevId of prevActiveIds) {
        if (!nextActiveIds.has(prevId) && !completedQuestsSet.has(prevId)) {
            completedQuestsSet.add(prevId);
            newlyCompleted = true;
        }
    }
    if (newlyCompleted) {
        persist();
        ctx = buildQuestContext();
        nextActive = questSystem.evaluateAll(ctx);
        syncZoneWisps(zoneManager.getCurrent());
    }

    activeQuests = nextActive;

    // Auto-track any newly unlocked quest with autoTrack enabled
    if (questInitialized) {
        const autoTrackCandidate = activeQuests.find(
            (q) => q.autoTrack && !prevActiveIds.has(q.id),
        );
        if (autoTrackCandidate) {
            trackedQuestId = autoTrackCandidate.id;
        }
    }

    const chosen =
        (trackedQuestId ? activeQuests.find((q) => q.id === trackedQuestId) : undefined) ??
        activeQuests[0] ??
        null;
    if (trackedQuestId && chosen?.id !== trackedQuestId) {
        trackedQuestId = null;
    }
    const quest = chosen;
    activeQuest = quest;

    const nextId = quest?.id ?? null;
    const nextHint = quest?.poeticHint ?? null;
    const changed =
        questInitialized && (nextId !== lastQuestId || nextHint !== lastQuestHint);
    lastQuestId = nextId;
    lastQuestHint = nextHint;

    if (!questInitialized) {
        questInitialized = true;
        hud.showQuest(null);
    } else if (awaitingZoneBanner || entryPortal.isOpen()) {
        hud.showQuest(null);
    } else if (changed) {
        if (quest) {
            if (
                quest.id === 'trace_steps_paper_boats_pavilion' ||
                quest.id === 'trace_steps_paper_boats'
            ) {
                showHeadphonesHintOnce();
            }
            hud.revealQuestWithPopup({ poeticHint: quest.poeticHint, canGuide: quest.canGuide });
        } else {
            hud.showQuest(null);
        }
    } else {
        hud.showQuest(quest ? { poeticHint: quest.poeticHint, canGuide: quest.canGuide } : null);
    }

    refreshJourneyView();
}

function executeMoonGuideSummon(target: { readonly x: number; readonly y?: number; readonly z: number }): void {
    const from = new THREE.Vector3(
        wanderer.position.x,
        wanderer.position.y + 1.55,
        wanderer.position.z,
    );
    audio.init();
    audio.playWindChime(0.18, 2);
    moonGuideWisp.summon(from, target);
}

const WISP_GUIDE_STARLIGHT_COST = 1;
let pendingMoonGuideConfirm: {
    readonly cost: number;
    readonly target: { readonly x: number; readonly y?: number; readonly z: number };
    readonly toast: string;
} | null = null;

function openMoonGuideConfirmModal(options: {
    readonly cost: number;
    readonly target: { readonly x: number; readonly y?: number; readonly z: number };
    readonly description: string;
    readonly confirmLabel: string;
    readonly toast: string;
}): void {
    pendingMoonGuideConfirm = {
        cost: options.cost,
        target: options.target,
        toast: options.toast,
    };
    closeAllDrawers();
    if (elMoonGuideConfirmDesc) elMoonGuideConfirmDesc.textContent = options.description;
    const confirmBtn = document.getElementById('btn-moon-guide-confirm');
    if (confirmBtn) confirmBtn.textContent = options.confirmLabel;
    setMoonGuideConfirmOpen(true);
    syncInterfaceChrome();
    hud.revealMobileHud();
}

function resolveNearestWispTarget(): { readonly x: number; readonly y?: number; readonly z: number } | null {
    const currentZone = zoneManager.getCurrent();
    if (!currentZone) return null;

    const spots = currentZone.wispSpots ?? [];
    let bestSpot: { x: number; y: number; z: number; distSq: number } | null = null;
    for (const s of spots) {
        if (collectedForestWisps.has(`${currentZone.id}:${s.id}`)) continue;
        const dx = s.x - wanderer.position.x;
        const dz = s.z - wanderer.position.z;
        const distSq = dx * dx + dz * dz;
        if (!bestSpot || distSq < bestSpot.distSq) {
            bestSpot = { x: s.x, y: s.y, z: s.z, distSq };
        }
    }
    if (bestSpot) return { x: bestSpot.x, y: bestSpot.y, z: bestSpot.z };

    const stageZones =
        moonLevel >= 3
            ? SUNKEN_VALLEY_ZONES
            : moonLevel >= 2
                ? GLASS_FLATS_ZONES
                : CORAL_WOODS_ZONES;
    const wispIdsByZone =
        moonLevel >= 3
            ? SUNKEN_VALLEY_WISP_IDS
            : moonLevel >= 2
                ? GLASS_FLATS_WISP_IDS
                : CORAL_WOODS_WISP_IDS;
    const hubZone =
        moonLevel >= 3
            ? 'sunken_paddies'
            : moonLevel >= 2
                ? 'glass_flats_basin'
                : 'coral_isle_woods';
    const pointAtTransition = (targetId: ZoneId) => {
        const pt = findTransitionCentroid(currentZone.terrain, currentZone.worldSize, targetId);
        if (!pt) return null;
        const gy = currentZone.navigation.getSurfaceHeight(pt.x, pt.z, false);
        return { x: pt.x, y: gy + 1.3, z: pt.z };
    };

    for (const zId of stageZones) {
        if (zId === currentZone.id) continue;
        const ids = wispIdsByZone[zId] ?? [];
        if (ids.some((id) => !collectedForestWisps.has(id))) {
            const direct = pointAtTransition(zId);
            if (direct) return direct;
        }
    }
    if (currentZone.id !== hubZone) {
        const hubPt = pointAtTransition(hubZone);
        if (hubPt) return hubPt;
    }
    if (currentZone.id === 'terraceMeadow') return pointAtTransition('openShallows');
    if (currentZone.id === 'openShallows') return pointAtTransition('coral_isle_beach');
    if (currentZone.id === 'coral_isle_beach') return pointAtTransition('coral_isle_woods');
    return null;
}

document.getElementById('btn-moon-guide-confirm')?.addEventListener('click', () => {
    const pending = pendingMoonGuideConfirm;
    pendingMoonGuideConfirm = null;
    if (!pending) {
        closeAllDrawers();
        return;
    }
    if (resources.starlight < pending.cost) {
        closeAllDrawers();
        hud.showToast(`Need ${pending.cost} Starlight for Moon guidance`);
        return;
    }
    closeAllDrawers();
    if (pending.cost > 0) {
        resources.starlight -= pending.cost;
        persist();
        hud.syncResources(resources.sunmotes, resources.starlight);
        shrineModal.syncBalances(resources.sunmotes, resources.starlight);
        hud.showToast(pending.toast);
    }
    executeMoonGuideSummon(pending.target);
});

function summonMoonGuide(questOverride?: QuestSnapshot): void {
    if (hud.isMoonGuideHintVisible('guide')) {
        hud.setMoonGuideHintVisible(true, 'pavilion');
    } else if (shouldShowMoonGuideHint) {
        dismissMoonGuideHint();
    }
    const quest = questOverride ?? activeQuest;
    if (!quest || !quest.canGuide) return;
    const target = quest.resolveTarget(buildQuestContext());
    if (!target) {
        hud.showToast('Explore further ahead to seek the remaining light');
        return;
    }
    const cost = quest.guideCostStarlight ?? 0;
    if (cost > 0) {
        if (resources.starlight < cost) {
            hud.showToast(`Need ${cost} Starlight to summon Moon guidance`);
            return;
        }
        const isWisp = quest.id.includes('wisps');
        openMoonGuideConfirmModal({
            cost,
            target,
            description: isWisp
                ? `Sacrifice ${cost} Starlight so the Moon directs you to the nearest wandering wisp?`
                : `Sacrifice ${cost} Starlight so the Moon guides you toward the next unlit lantern?`,
            confirmLabel: `Offer ${cost} Starlight`,
            toast: `Offered ${cost} Starlight — follow the Moon`,
        });
        return;
    }
    closeAllDrawers();
    if (
        quest.id === 'trace_steps_paper_boats_pavilion' ||
        quest.id === 'trace_steps_paper_boats'
    ) {
        showHeadphonesHintOnce();
    }
    executeMoonGuideSummon(target);
}

const journeyDrawer = new JourneyDrawer({
    onClose: () => closeAllDrawers(),
    onSelectQuest: (questId) => {
        audio.init();
        trackedQuestId = questId;
        refreshQuest();
        if (
            questId === 'trace_steps_paper_boats_pavilion' ||
            questId === 'trace_steps_paper_boats'
        ) {
            showHeadphonesHintOnce();
        }
    },
    onSummonGuideForQuest: (questId) => {
        audio.init();
        trackedQuestId = questId;
        refreshQuest();
        const chosen = activeQuests.find((q) => q.id === questId) ?? activeQuest ?? undefined;
        summonMoonGuide(chosen);
    },
});

let playerMail: PlayerMailRecord[] = [];

const inboxPanel = new InboxPanel({
    onReplayQuest: (questId) => {
        if (questId === 'trace_steps_paper_boats') {
            audio.init();
            replaySpecialBoatQuest(true);
        }
    },
    onDeleteMail: async (mailId) => {
        const res = await deletePlayerMail(mailId);
        if (res.error) {
            hud.showToast(`Failed to delete letter: ${res.error}`);
            syncInboxUi();
            return;
        }
        playerMail = playerMail.filter((m) => m.id !== mailId);
        syncInboxUi();
        hud.showToast('Letter deleted');
    },
});

async function refreshPlayerMail(): Promise<void> {
    if (!activeUserId) {
        playerMail = [];
        syncInboxUi();
        return;
    }
    const uid = activeUserId;
    const rows = await fetchPlayerMail(uid);
    if (activeUserId !== uid) return;
    playerMail = rows;
    syncInboxUi();
}

function getUnreadInboxCount(): number {
    return (
        inboxCategories.filter((c) => c.unread).length +
        playerMail.filter((m) => !m.isRead).length
    );
}

function syncInboxUi(): void {
    inboxPanel.render(inboxCategories, playerMail);
    const unread = getUnreadInboxCount();
    unifiedMenu.setInboxBadge(unread);
    syncMomentRewardsUi(zoneManager.getCurrent());
}

function markInboxAsRead(): void {
    let changed = false;
    inboxCategories = inboxCategories.map((c) => {
        if (!c.unread) return c;
        changed = true;
        return { ...c, unread: false };
    });
    const unreadMailIds = playerMail.filter((m) => !m.isRead).map((m) => m.id);
    if (unreadMailIds.length > 0) {
        playerMail = playerMail.map((m) => (m.isRead ? m : { ...m, isRead: true }));
        void markPlayerMailRead(unreadMailIds);
    }
    if (changed) {
        persist();
    }
    if (changed || unreadMailIds.length > 0) {
        syncInboxUi();
    }
}

function replaySpecialBoatQuest(closeMenuAfter = false): void {
    if (moonLevel < 3) {
        moonLevel = 3;
        saveData.moonLevel = 3;
        saveData.lunarShardCollected = true;
        moonGuideWisp.setMoonLevel(3);
        hud.setMoonLevel(3);
    }
    specialBoatQuestCompleted = false;
    specialBoatStarted = false;
    boatsStillVisibleUntilZoneChange = false;
    readSpecialBoats.clear();
    headphonesHintShown = false;
    specialMusic.stop();
    trackedQuestId = 'trace_steps_paper_boats_pavilion';
    persist();
    syncMoonShrineState();
    syncZoneSpecialBoatVisibility(zoneManager.getCurrent());
    refreshQuest();
    if (closeMenuAfter) closeAllDrawers();
    hud.showToast(
        isSpecialBoatEmail(activeUserEmail)
            ? 'Replaying Trace Back Your Steps — step onto Terrace Meadow Pavilion'
            : 'Quest reset (sign in as a special quest email to see quest boats)',
    );
}

const unifiedMenu = new UnifiedMenu({
    onBeforeOpen: () => {
        audio.init();
        closeAllDrawers();
    },
    onClose: () => closeAllDrawers(),
    onOpenChange: (open) => {
        syncInterfaceChrome();
        hud.revealMobileHud();
        if (open && unifiedMenu.getTab() === 'moments') {
            void ensureFieldJournal().catch(() => { });
        }
    },
    onTabChange: (tab) => {
        if (tab === 'moments') {
            void ensureFieldJournal().catch(() => { });
        }
    },
    onSectionChange: (section) => {
        if (section === 'moments') {
            void ensureFieldJournal().catch(() => { });
        } else if (section === 'inbox') {
            markInboxAsRead();
            if (activeUserId) {
                void refreshPlayerMail().then(() => {
                    markInboxAsRead();
                });
            }
        }
    },
});

const shrineModal = new ShrineModal({
    onPurchase: (item) => {
        if (resources.sunmotes < item.costSunmotes || resources.starlight < item.costStarlight) {
            return false;
        }
        if (item.id === WOODS_FOG_CLEAR_BLESSING_ID) {
            if (getWoodsFogClearRemainingMs() > 0) return false;
            resources.sunmotes -= item.costSunmotes;
            resources.starlight -= item.costStarlight;
            woodsFogClearUntilMs = Date.now() + WOODS_FOG_CLEAR_DURATION_MS;
            const remainingMs = getWoodsFogClearRemainingMs();
            persist();
            if (isWorldSyncEligible()) {
                const friends = getOnlineFriendIdsWithChat();
                if (friends.length > 0) {
                    roomClient.sendWorldBlessing(friends, 'woodsFogClear', WOODS_FOG_CLEAR_DURATION_MS);
                }
            }
            audio.init();
            audio.playResourceChime('starlight');
            hud.syncResources(resources.sunmotes, resources.starlight);
            hud.syncFogClear(remainingMs);
            shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
            shrineModal.syncFogClearRemaining(remainingMs);
            hud.showToast('Coral Isle woods fog cleared for 15 minutes');
            return true;
        }
        if (item.id === STILL_MIRROR_BLESSING_ID) {
            if (getStillMirrorRemainingMs() > 0) return false;
            resources.sunmotes -= item.costSunmotes;
            resources.starlight -= item.costStarlight;
            stillMirrorUntilMs = Date.now() + STILL_MIRROR_DURATION_MS;
            persist();
            if (isWorldSyncEligible()) {
                const friends = getOnlineFriendIdsWithChat();
                if (friends.length > 0) {
                    roomClient.sendWorldBlessing(friends, 'stillMirror', STILL_MIRROR_DURATION_MS);
                }
            }
            audio.init();
            audio.playResourceChime('starlight');
            hud.syncResources(resources.sunmotes, resources.starlight);
            shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
            shrineModal.syncStillMirrorRemaining(getStillMirrorRemainingMs());
            hud.showToast('Still Mirror blessing active for 15 minutes');
            return true;
        }
        if (item.id === PAPER_BOAT_ITEM_ID) {
            resources.sunmotes -= item.costSunmotes;
            resources.starlight -= item.costStarlight;
            paperBoatCount += 1;
            persist();
            audio.init();
            audio.playResourceChime('starlight');
            hud.syncResources(resources.sunmotes, resources.starlight);
            shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
            syncCustomizeProps();
            hud.showToast(`Obtained a Paper Boat (${paperBoatCount} ready in Customize › Props)`);
            return true;
        }
        if (unlockedItems.has(item.id)) return false;
        resources.sunmotes -= item.costSunmotes;
        resources.starlight -= item.costStarlight;
        unlockedItems.add(item.id);
        if (item.category === 'appearance' && isCloakId(item.id)) {
            saveData.cloakColor = item.id;
            wanderer.setCloak(item.id);
            customizeDrawer.syncCloak(item.id);
            sendCurrentOutfit();
        } else if (item.category === 'appearance' && isOutfitId(item.id)) {
            saveData.outfit = item.id;
            wanderer.setOutfit(item.id);
            customizeDrawer.syncOutfit(item.id);
            sendCurrentOutfit();
        } else if (item.category === 'appearance' && isHairId(item.id)) {
            saveData.hairStyle = item.id;
            wanderer.setHairStyle(item.id);
            customizeDrawer.syncHair(item.id);
            sendCurrentOutfit();
        } else if (item.category === 'instruments' && isInstrumentId(item.id)) {
            unlockedInstruments.add(item.id);
            customizeDrawer.syncInstruments(unlockedInstruments, wanderer.playingInstrument);
        }
        persist();
        audio.init();
        audio.playResourceChime(item.costStarlight > 0 ? 'starlight' : 'sunmotes');
        hud.syncResources(resources.sunmotes, resources.starlight);
        shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
        customizeDrawer.syncUnlockedItems(unlockedItems);
        if (item.id === SCRYING_CRYSTAL_ITEM_ID) {
            syncCustomizeProps();
            syncScryingModal();
            hud.showToast(
                'Obtained Scrying Glass prop! Place it from Customize to watch with friends.',
            );
        } else if (item.id === DOUBLE_BENCH_ITEM_ID) {
            syncCustomizeProps();
            hud.showToast(
                'Obtained Cedar Double Bench! Place it from Customize so two wanderers can sit together.',
            );
        } else {
            hud.showToast(`Unlocked ${item.label}`);
        }
        return true;
    },
    onClose: closeAllDrawers,
    onAscendMoon: () => ascendMoonAtShrine(),
});

const moonDrawer = new MoonDrawer({
    onClose: closeAllDrawers,
    onSummonGuide: summonMoonGuide,
    onTideShift: useMoonTide,
    onTidewalk: activateMoonTidewalk,
    onLunarGlide: activateLunarGlide,
    onResetCooldown: (ability, kind) => resetMoonCooldownWith(ability, kind),
});

function syncMoonDrawer(now = Date.now()): void {
    const tideRemain = Math.max(0, moonTideCooldownUntilMs - now);
    const walkRemain = getTidewalkRemainingMs(now);
    const walkCooldown = Math.max(0, moonWaterWalkCooldownUntilMs - now);
    const glideRemain = getGlideRemainingMs(now);
    const glideCooldown = Math.max(0, moonGlideCooldownUntilMs - now);
    const glideDurationMs = moonLevel >= 4 ? MOON_LV4_GLIDE_DURATION_MS : MOON_GLIDE_DURATION_MS;
    hud.syncMoonAbilityRings(
        walkRemain,
        MOON_WATERWALK_DURATION_MS,
        glideRemain,
        glideDurationMs,
    );
    hud.syncMoonSkillsBar({
        moonLevel,
        tideCooldownMs: tideRemain,
        walkRemainMs: walkRemain,
        walkTotalMs: MOON_WATERWALK_DURATION_MS,
        walkCooldownMs: walkCooldown,
        glideRemainMs: glideRemain,
        glideTotalMs: glideDurationMs,
        glideCooldownMs: glideCooldown,
    });
    const tideLabel = tideRemain > 0 ? `Tide ${formatMoonCooldown(tideRemain)}` : 'Tide Shift';
    const walkLabel =
        walkRemain > 0
            ? `Walking ${formatMoonCooldown(walkRemain)}`
            : walkCooldown > 0
                ? `Tidewalk ${formatMoonCooldown(walkCooldown)}`
                : 'Tidewalk';
    const glideLabel =
        glideRemain > 0
            ? `Gliding ${formatMoonCooldown(glideRemain)}`
            : glideCooldown > 0
                ? `Glide ${formatMoonCooldown(glideCooldown)}`
                : 'Lunar Glide';
    const hasBlessing = saveData.waterWalkUnlocked || (moonLinkedPartnerId !== null && sharedWaterWalkBlessing);
    const waterWalkStatus = hasBlessing
        ? "Tidewalker's Blessing Active"
        : walkRemain > 0
            ? `Lunar Tidewalk (${formatMoonCooldown(walkRemain)})`
            : glideRemain > 0
                ? `Lunar Glide (${formatMoonCooldown(glideRemain)})`
                : moonLevel >= 2
                    ? 'Ready'
                    : 'Dormant';
    const cooldownAbilities: Array<'tide' | 'tidewalk' | 'glide'> = [];
    if (tideRemain > 0) cooldownAbilities.push('tide');
    if (walkRemain <= 0 && walkCooldown > 0) cooldownAbilities.push('tidewalk');
    if (moonLevel >= 3 && glideRemain <= 0 && glideCooldown > 0) cooldownAbilities.push('glide');
    const offeredWispsForLevel =
        moonLevel >= 3
            ? valleyOfferedWisps
            : moonLevel >= 2
                ? glassFlatsOfferedWisps
                : offeredForestWisps;
    const requiredWispsForLevel =
        moonLevel >= 3
            ? MOON_LV4_WISP_COST
            : moonLevel >= 2
                ? MOON_LV3_WISP_COST
                : MOON_LV2_WISP_COST;
    moonDrawer.render({
        moonLevel,
        waterWalkStatus,
        carriedWisps: getCarriedForestWisps(),
        offeredWisps: offeredWispsForLevel,
        requiredWisps: requiredWispsForLevel,
        lunarShardCollected: Boolean(saveData.lunarShardCollected),
        valleyReady: isValleyBellUnlocked('sunken_valley_heart'),
        isNight: isDarkNow(),
        canGuide: Boolean(activeQuest?.canGuide),
        guideCostStarlight: activeQuest?.guideCostStarlight,
        tideLabel,
        tideDisabled: tideRemain > 0,
        walkLabel,
        walkDisabled: walkRemain > 0 || walkCooldown > 0,
        walkActive: walkRemain > 0,
        glideLabel,
        glideDisabled: glideRemain > 0 || glideCooldown > 0,
        glideActive: glideRemain > 0,
        cooldownAbilities,
        canResetSunmotes: resources.sunmotes >= MOON_REVIVE_COST_SUNMOTES,
        canResetStarlight: resources.starlight >= MOON_REVIVE_COST_STARLIGHT,
    });
}

function syncMoonShrineState(): void {
    const offeredWisps =
        moonLevel >= 3
            ? valleyOfferedWisps
            : moonLevel >= 2
                ? glassFlatsOfferedWisps
                : offeredForestWisps;
    const requiredWisps =
        moonLevel >= 3
            ? MOON_LV4_WISP_COST
            : moonLevel >= 2
                ? MOON_LV3_WISP_COST
                : MOON_LV2_WISP_COST;
    shrineModal.syncMoonState({
        moonLevel,
        offeredWisps,
        requiredWisps,
        lunarShardCollected: Boolean(saveData.lunarShardCollected),
        valleyBellReady: isValleyBellUnlocked('sunken_valley_heart'),
        isNight: isDarkNow(),
    });
    if (moonDrawer.isOpen()) syncMoonDrawer();
}

function sendMoonLinkAbility(
    ability: 'tidewalk' | 'glide' | 'tide',
    remainingMs?: number,
    highTide?: boolean,
    tideLevel?: TideLevel,
): void {
    if (!moonLinkedPartnerId) return;
    roomClient.sendRtcSignal(moonLinkedPartnerId, {
        channel: 'moon_link',
        kind: 'ability',
        ability,
        remainingMs,
        highTide,
        tideLevel,
    });
}

function sendMoonLinkAbilitySnapshot(force = false): void {
    if (!moonLinkedPartnerId) return;
    const now = Date.now();
    const tidewalkRemainMs = moonLevel >= 2 ? Math.max(0, moonWaterWalkUntilMs - now) : 0;
    const glideRemainMs = moonLevel >= 3 ? Math.max(0, moonGlideUntilMs - now) : 0;
    const waterWalkBlessing = Boolean(saveData.waterWalkUnlocked);
    if (!force && tidewalkRemainMs <= 0 && glideRemainMs <= 0 && !waterWalkBlessing) return;
    roomClient.sendRtcSignal(moonLinkedPartnerId, {
        channel: 'moon_link',
        kind: 'ability_sync',
        tidewalkRemainMs,
        glideRemainMs,
        waterWalkBlessing,
    });
}

function applySharedWaterWalkBlessing(active: boolean, showNotice: boolean): void {
    if (sharedWaterWalkBlessing === active) return;
    sharedWaterWalkBlessing = active;
    syncWaterWalkBlessing();
    if (active) {
        audio.init();
        audio.playWindChime(0.22, 2, wanderer.position.x, wanderer.position.z);
        wanderer.triggerMoonAbilityPulse('tidewalk');
        if (showNotice) hud.showToast("Moon Link: Tidewalker's Blessing shared!");
    } else if (showNotice && !hasActiveWaterWalk()) {
        hud.showToast("Moon Link: Tidewalker's Blessing faded");
    }
    if (moonDrawer.isOpen()) syncMoonDrawer();
}

function applySharedTidewalk(remainingMs: number, showNotice: boolean): void {
    if (remainingMs <= 0) return;
    const now = Date.now();
    const nextUntil = now + Math.min(MOON_WATERWALK_DURATION_MS, remainingMs);
    if (nextUntil <= sharedMoonWaterWalkUntilMs + 500) return;
    sharedMoonWaterWalkUntilMs = nextUntil;
    wasTimedWaterWalkActive = true;
    audio.init();
    audio.playWindChime(0.22, 2, wanderer.position.x, wanderer.position.z);
    syncWaterWalkBlessing(now);
    wanderer.triggerMoonAbilityPulse('tidewalk');
    moonGuideWisp.triggerAbilityEffect('tidewalk', wanderer.position);
    syncMoonDrawer(now);
    if (showNotice) hud.showToast('Moon Link: Lunar Tidewalk shared!');
}

function applySharedGlide(remainingMs: number, showNotice: boolean): void {
    if (remainingMs <= 0) return;
    const now = Date.now();
    const nextUntil = now + Math.min(MOON_GLIDE_DURATION_MS, remainingMs);
    if (nextUntil <= sharedMoonGlideUntilMs + 500) return;
    sharedMoonGlideUntilMs = nextUntil;
    wasLunarGlideActive = true;
    audio.init();
    audio.playLunarGlideCast(wanderer.position.x, wanderer.position.z);
    syncWaterWalkBlessing(now);
    wanderer.triggerMoonAbilityPulse('glide');
    moonGuideWisp.triggerAbilityEffect('glide', wanderer.position);
    syncMoonDrawer(now);
    if (showNotice) hud.showToast('Moon Link: Lunar Glide shared!');
}

function handleMoonLinkSignal(fromUserId: string, sig: MoonLinkSignal): void {
    if (moonLinkedPartnerId !== fromUserId) return;
    if (sig.kind === 'ability') {
        if (sig.ability === 'tidewalk' && typeof sig.remainingMs === 'number') {
            applySharedTidewalk(sig.remainingMs, true);
        } else if (sig.ability === 'glide' && typeof sig.remainingMs === 'number') {
            applySharedGlide(sig.remainingMs, true);
        } else if (sig.ability === 'tide' && typeof sig.highTide === 'boolean') {
            if (isWorldSyncEligible()) {
                const level: TideLevel = isTideLevel(sig.tideLevel)
                    ? sig.tideLevel
                    : sig.highTide
                        ? 'high'
                        : 'low';
                applySharedTide(
                    level,
                    level === 'deep'
                        ? 'Moon Link: Deep tide drawn together'
                        : level === 'high'
                            ? 'Moon Link: Tide raised together'
                            : 'Moon Link: Tide lowered together',
                );
            }
        }
        return;
    }
    if (sig.kind === 'ability_sync') {
        if (typeof sig.waterWalkBlessing === 'boolean') {
            applySharedWaterWalkBlessing(sig.waterWalkBlessing, true);
        }
        if (typeof sig.tidewalkRemainMs === 'number' && sig.tidewalkRemainMs > 0) {
            applySharedTidewalk(sig.tidewalkRemainMs, true);
        }
        if (typeof sig.glideRemainMs === 'number' && sig.glideRemainMs > 0) {
            applySharedGlide(sig.glideRemainMs, true);
        }
        return;
    }
    if (sig.kind === 'zone' && typeof sig.zoneId === 'string') {
        if (performance.now() - moonLinkJustSentZoneAt < 1800) return;
        if (zoneManager.getCurrent()?.id === sig.zoneId || zoneManager.isTransitioning) return;
        const spawn =
            typeof sig.x === 'number' && typeof sig.z === 'number'
                ? {
                    x: sig.x,
                    z: sig.z,
                    facing: typeof sig.facing === 'number' ? sig.facing : 0,
                }
                : undefined;
        const partnerName = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'Friend';
        moonLinkFollowingTransition = true;
        hud.showToast(`Following ${partnerName}...`);
        zoneManager.transitionTo(sig.zoneId, spawn, (faded) => hud.setZoneFade(faded));
    }
}

function activateMoonTidewalk(): void {
    if (moonLevel < 2) return;
    const now = Date.now();
    if (isTimedWaterWalkActive(now)) return;
    if (moonWaterWalkCooldownUntilMs > now) return;
    const cooldownMs =
        moonLevel >= 4
            ? MOON_LV4_TIDEWALK_COOLDOWN_MS
            : moonLevel >= 3
                ? MOON_LV3_TIDEWALK_COOLDOWN_MS
                : MOON_WATERWALK_COOLDOWN_MS;
    moonWaterWalkUntilMs = now + MOON_WATERWALK_DURATION_MS;
    moonWaterWalkCooldownUntilMs = now + cooldownMs;
    wasTimedWaterWalkActive = true;
    audio.init();
    audio.playWindChime(0.24, 2, wanderer.position.x, wanderer.position.z);
    wanderer.setWaterWalk(true);
    wanderer.triggerMoonAbilityPulse('tidewalk');
    moonGuideWisp.setCompanionActive(true, moonLevel);
    moonGuideWisp.triggerAbilityEffect('tidewalk', wanderer.position);
    persist();
    if (moonDrawer.isOpen()) syncMoonDrawer(now);
    sendMoonLinkAbility('tidewalk', MOON_WATERWALK_DURATION_MS);
    hud.showToast("Lunar Tidewalk — Tidewalker's Blessing active (1m)");
}

function activateLunarGlide(): void {
    if (moonLevel < 3) return;
    const now = Date.now();
    if (isLunarGlideActive(now) || moonGlideCooldownUntilMs > now) return;
    const durationMs = moonLevel >= 4 ? MOON_LV4_GLIDE_DURATION_MS : MOON_GLIDE_DURATION_MS;
    const cooldownMs = moonLevel >= 4 ? MOON_LV4_GLIDE_COOLDOWN_MS : MOON_GLIDE_COOLDOWN_MS;
    moonGlideUntilMs = now + durationMs;
    moonGlideCooldownUntilMs = now + cooldownMs;
    wasLunarGlideActive = true;
    audio.init();
    audio.playLunarGlideCast(wanderer.position.x, wanderer.position.z);
    wanderer.setLunarGlide(true, moonLevel >= 4 ? 4 : 3);
    wanderer.triggerMoonAbilityPulse('glide');
    moonGuideWisp.setCompanionActive(true, moonLevel);
    moonGuideWisp.triggerAbilityEffect('glide', wanderer.position);
    persist();
    if (moonDrawer.isOpen()) syncMoonDrawer(now);
    sendMoonLinkAbility('glide', durationMs);
    hud.showToast(
        moonLevel >= 4
            ? 'Lunar Glide — extended moonlight active (1m)'
            : 'Lunar Glide — low-gravity moonlight active (45s)',
    );
}

function getMoonSkillCooldownRemainingMs(ability: 'tide' | 'tidewalk' | 'glide', now: number): number {
    if (ability === 'tide') return Math.max(0, moonTideCooldownUntilMs - now);
    if (ability === 'tidewalk') {
        if (isTimedWaterWalkActive(now)) return 0;
        return Math.max(0, moonWaterWalkCooldownUntilMs - now);
    }
    if (moonLevel < 3 || isLunarGlideActive(now)) return 0;
    return Math.max(0, moonGlideCooldownUntilMs - now);
}

function syncMoonSkillResetModal(now: number): void {
    if (!pendingSkillCooldownReset || !isMoonSkillResetOpen()) return;
    const remainMs = getMoonSkillCooldownRemainingMs(pendingSkillCooldownReset, now);
    if (remainMs <= 0) {
        closeAllDrawers();
        return;
    }
    const label =
        pendingSkillCooldownReset === 'tide'
            ? 'Tide Shift'
            : pendingSkillCooldownReset === 'tidewalk'
                ? 'Tidewalk'
                : 'Lunar Glide';
    if (elMoonSkillResetSubtitle) {
        elMoonSkillResetSubtitle.textContent = `${label} · ${formatMoonCooldown(remainMs)} left`;
    }
    if (elMoonSkillResetSunCost) elMoonSkillResetSunCost.textContent = String(MOON_REVIVE_COST_SUNMOTES);
    if (elMoonSkillResetStarCost) elMoonSkillResetStarCost.textContent = String(MOON_REVIVE_COST_STARLIGHT);
    if (elMoonSkillResetSunBtn) {
        const can = resources.sunmotes >= MOON_REVIVE_COST_SUNMOTES;
        elMoonSkillResetSunBtn.disabled = !can;
        elMoonSkillResetSunBtn.classList.toggle('opacity-40', !can);
        elMoonSkillResetSunBtn.classList.toggle('cursor-not-allowed', !can);
    }
    if (elMoonSkillResetStarBtn) {
        const can = resources.starlight >= MOON_REVIVE_COST_STARLIGHT;
        elMoonSkillResetStarBtn.disabled = !can;
        elMoonSkillResetStarBtn.classList.toggle('opacity-40', !can);
        elMoonSkillResetStarBtn.classList.toggle('cursor-not-allowed', !can);
    }
}

function openMoonSkillResetModal(ability: 'tide' | 'tidewalk' | 'glide', now: number): void {
    if (getMoonSkillCooldownRemainingMs(ability, now) <= 0) return;
    closeAllDrawers();
    pendingSkillCooldownReset = ability;
    setMoonSkillResetOpen(true);
    syncMoonSkillResetModal(now);
    syncInterfaceChrome();
    hud.revealMobileHud();
}

function triggerMoonSkillOrResetPrompt(ability: 'tide' | 'tidewalk' | 'glide'): void {
    if (moonLevel < 2) return;
    if (ability === 'glide' && moonLevel < 3) return;
    const now = Date.now();
    if (getMoonSkillCooldownRemainingMs(ability, now) > 0) {
        openMoonSkillResetModal(ability, now);
        return;
    }
    if (ability === 'tide') useMoonTide();
    else if (ability === 'tidewalk') activateMoonTidewalk();
    else activateLunarGlide();
}

function resetMoonCooldownWith(
    ability: 'tide' | 'tidewalk' | 'glide',
    kind: 'sunmotes' | 'starlight',
): void {
    if (moonLevel < 2) return;
    const now = Date.now();
    const isOnCooldown =
        ability === 'tide'
            ? moonTideCooldownUntilMs > now
            : ability === 'tidewalk'
                ? !isTimedWaterWalkActive(now) && moonWaterWalkCooldownUntilMs > now
                : moonLevel >= 3 && !isLunarGlideActive(now) && moonGlideCooldownUntilMs > now;
    if (!isOnCooldown) return;
    if (kind === 'sunmotes' && resources.sunmotes < MOON_REVIVE_COST_SUNMOTES) return;
    if (kind === 'starlight' && resources.starlight < MOON_REVIVE_COST_STARLIGHT) return;
    if (kind === 'sunmotes') resources.sunmotes -= MOON_REVIVE_COST_SUNMOTES;
    else resources.starlight -= MOON_REVIVE_COST_STARLIGHT;
    if (ability === 'tide') moonTideCooldownUntilMs = 0;
    else if (ability === 'tidewalk') moonWaterWalkCooldownUntilMs = 0;
    else moonGlideCooldownUntilMs = 0;
    moonGuideWisp.triggerOfferingEffect(kind, wanderer.position);
    persist();
    audio.init();
    audio.playResourceChime(kind);
    audio.playTidepoolMirrorRecharge(wanderer.position.x, wanderer.position.z);
    hud.syncResources(resources.sunmotes, resources.starlight, kind);
    shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
    if (moonDrawer.isOpen()) syncMoonDrawer(now);
    const label = ability === 'tide' ? 'Tide Shift' : ability === 'tidewalk' ? 'Tidewalk' : 'Lunar Glide';
    hud.showToast(`${label} cooldown reset!`);
}

function resetTidewalkCooldown(x?: number, z?: number): void {
    const curZoneId = zoneManager.getCurrent()?.id;
    const isValley = curZoneId ? SUNKEN_VALLEY_ZONES.includes(curZoneId) : false;
    if (moonLevel < 2) {
        hud.showToast(
            isValley
                ? 'Awaken Moon Level 2 to resonate with Spring Basins'
                : 'Awaken Moon Level 2 to resonate with Tidepool Mirrors',
        );
        return;
    }
    const now = Date.now();
    moonTideCooldownUntilMs = 0;
    moonWaterWalkCooldownUntilMs = 0;
    moonGlideCooldownUntilMs = 0;
    audio.init();
    audio.playTidepoolMirrorRecharge(x, z);
    if (x !== undefined && z !== undefined) {
        const curZone = zoneManager.getCurrent();
        const groundY = curZone ? curZone.navigation.getTerrainHeight(x, z) : wanderer.position.y;
        sparkBursts.spawn(x, groundY + 0.85, z, 0x6eead8);
    }
    persist();
    if (moonDrawer.isOpen()) syncMoonDrawer(now);
    hud.showToast(
        isValley
            ? 'Spring Basin — Moon cooldowns recharged!'
            : 'Tidepool Mirror — Moon cooldowns recharged!',
    );
}

function useMoonTide(): void {
    if (moonLevel < 2) return;
    const now = Date.now();
    if (moonTideCooldownUntilMs > now) return;
    audio.init();
    const allowDeep = (moonLevel as number) >= 4;
    const nextLevel = tide.cycle(allowDeep);
    deepTideSource = nextLevel === 'deep' ? 'moon' : null;
    const high = nextLevel === 'high';
    wanderer.triggerMoonAbilityPulse('tide');
    moonGuideWisp.triggerAbilityEffect('tide', wanderer.position, { deep: nextLevel === 'deep' });
    const tideCooldownMs =
        moonLevel >= 4
            ? MOON_LV4_TIDE_COOLDOWN_MS
            : moonLevel >= 3
                ? MOON_LV3_TIDE_COOLDOWN_MS
                : MOON_TIDE_COOLDOWN_MS;
    moonTideCooldownUntilMs = now + tideCooldownMs;
    syncHudWeather();
    refreshQuest();
    if (nextLevel === 'deep') {
        audio.playDeepTideDrain();
    } else {
        audio.playWindChime(0.26, 2);
    }
    persist();
    if (moonDrawer.isOpen()) syncMoonDrawer(now);
    if (isWorldSyncEligible()) {
        const friends = getOnlineFriendIdsWithChat();
        if (friends.length > 0) {
            roomClient.sendWorldTide(friends, high, nextLevel);
        }
    }
    sendMoonLinkAbility('tide', undefined, high, nextLevel);
    hud.showToast(
        nextLevel === 'deep'
            ? 'The Moon draws the deep tide away'
            : high
                ? 'The Moon raises the tide'
                : 'The Moon draws the tide low',
    );
}

function openMoonReviveModal(now: number): void {
    moonReviveDeadlineMs = now + MOON_REVIVE_WINDOW_MS;
    wanderer.clearPath();
    joystick.reset();
    for (const key of Object.keys(keys)) keys[key] = false;
    syncInterfaceChrome();
    const modal = document.getElementById('moon-revive-modal');
    modal?.classList.remove('hidden');
    modal?.classList.add('flex');
    const sunBtn = document.getElementById('moon-revive-sunmotes') as HTMLButtonElement | null;
    const starBtn = document.getElementById('moon-revive-starlight') as HTMLButtonElement | null;
    if (sunBtn) {
        const can = resources.sunmotes >= MOON_REVIVE_COST_SUNMOTES;
        sunBtn.disabled = !can;
        sunBtn.classList.toggle('opacity-40', !can);
        sunBtn.classList.toggle('cursor-not-allowed', !can);
        sunBtn.textContent = `Offer ${MOON_REVIVE_COST_SUNMOTES} Sunmotes`;
    }
    if (starBtn) {
        const can = resources.starlight >= MOON_REVIVE_COST_STARLIGHT;
        starBtn.disabled = !can;
        starBtn.classList.toggle('opacity-40', !can);
        starBtn.classList.toggle('cursor-not-allowed', !can);
        starBtn.textContent = `Offer ${MOON_REVIVE_COST_STARLIGHT} Starlight`;
    }
    updateMoonReviveModal(now);
}

function updateMoonReviveModal(now: number): void {
    if (moonReviveDeadlineMs <= 0) return;
    const remain = Math.max(0, moonReviveDeadlineMs - now);
    const countdown = document.getElementById('moon-revive-countdown');
    const bar = document.getElementById('moon-revive-bar');
    if (countdown) countdown.textContent = `${Math.ceil(remain / 1000)}s`;
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, (remain / MOON_REVIVE_WINDOW_MS) * 100))}%`;
}

function closeMoonReviveModal(): void {
    moonReviveDeadlineMs = 0;
    const modal = document.getElementById('moon-revive-modal');
    modal?.classList.add('hidden');
    modal?.classList.remove('flex');
    syncInterfaceChrome();
}

function reviveMoonWith(kind: 'sunmotes' | 'starlight'): void {
    if (moonReviveDeadlineMs <= 0) return;
    if (kind === 'sunmotes' && resources.sunmotes < MOON_REVIVE_COST_SUNMOTES) return;
    if (kind === 'starlight' && resources.starlight < MOON_REVIVE_COST_STARLIGHT) return;
    if (kind === 'sunmotes') resources.sunmotes -= MOON_REVIVE_COST_SUNMOTES;
    else resources.starlight -= MOON_REVIVE_COST_STARLIGHT;
    const now = Date.now();
    moonDrownTimer = 0;
    waterEscapeTimer = 0;
    wanderer.setDrowning(false);
    closeMoonReviveModal();
    const walkCooldownMs =
        moonLevel >= 4
            ? MOON_LV4_TIDEWALK_COOLDOWN_MS
            : moonLevel >= 3
                ? MOON_LV3_TIDEWALK_COOLDOWN_MS
                : MOON_WATERWALK_COOLDOWN_MS;
    moonWaterWalkUntilMs = now + MOON_WATERWALK_DURATION_MS;
    moonWaterWalkCooldownUntilMs = now + walkCooldownMs;
    wasTimedWaterWalkActive = true;
    wanderer.setWaterWalk(true);
    moonGuideWisp.setCompanionActive(true, moonLevel);
    moonGuideWisp.triggerOfferingEffect(kind, wanderer.position);
    water.spawnRipple(wanderer.position.x, wanderer.position.z, 1.15);
    persist();
    audio.init();
    audio.playResourceChime(kind);
    hud.syncResources(resources.sunmotes, resources.starlight, kind);
    shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
    hud.showToast('The Moon renews your blessing!');
}

function returnPlayerToTerraceMeadow(toast: string): void {
    const cur = zoneManager.getCurrent();
    if (cur && cur.id === 'terraceMeadow') {
        const sp = cur.spawnPoint;
        const onPier = Boolean(sp.onPier);
        const sy = cur.navigation.getSurfaceHeight(sp.x, sp.z, onPier);
        wanderer.spawnAt(sp.x, sp.z, sy, sp.facing, onPier);
    } else {
        zoneManager.transitionTo('terraceMeadow', undefined, (faded) => hud.setZoneFade(faded));
    }
    syncInterfaceChrome();
    hud.showToast(toast, { priority: 'high' });
}

function failMoonRevive(): void {
    moonDrownTimer = 0;
    waterEscapeTimer = 0;
    wanderer.setDrowning(false);
    closeMoonReviveModal();
    moonLevel = 1;
    saveData.waterWalkUnlocked = false;
    moonWaterWalkUntilMs = 0;
    moonWaterWalkCooldownUntilMs = 0;
    moonTideCooldownUntilMs = 0;
    moonGlideUntilMs = 0;
    moonGlideCooldownUntilMs = 0;
    wasTimedWaterWalkActive = false;
    wasLunarGlideActive = false;
    collectedForestWisps.clear();
    offeredForestWisps = 0;
    wanderer.setWaterWalk(false);
    wanderer.setLunarGlide(false);
    moonGuideWisp.setMoonLevel(1);
    moonGuideWisp.vanish();
    persist();
    syncMoonShrineState();
    audio.init();
    audio.playWindChime(0.12, 1);
    returnPlayerToTerraceMeadow('The Moon fades to Level 1... the forest wisps scatter once more');
}

function ascendMoonAtShrine(): void {
    if (moonLevel >= 4) return;
    if (moonLevel < 3 && !isDarkNow()) {
        hud.showToast('The Moon can only be upgraded when it is dark');
        return;
    }
    const targetLevel: 2 | 3 | 4 = moonLevel === 1 ? 2 : moonLevel === 2 ? 3 : 4;
    if (targetLevel === 2 && offeredForestWisps < MOON_LV2_WISP_COST) return;
    if (targetLevel === 3) {
        if (glassFlatsOfferedWisps < MOON_LV3_WISP_COST || !saveData.lunarShardCollected) return;
    }
    if (targetLevel === 4) {
        if (valleyOfferedWisps < MOON_LV4_WISP_COST) return;
    }
    const shrinePos = lastShrinePos;
    if (!shrinePos) return;

    closeAllDrawers();
    audio.init();
    const maidenX = shrinePos.x + 1.15;
    const maidenZ = shrinePos.z + 0.55;
    audio.playKitsuneAppear(maidenX, maidenZ);
    kitsuneMaiden.showAt(
        maidenX,
        shrinePos.y,
        maidenZ,
        Math.atan2(wanderer.position.x - maidenX, wanderer.position.z - maidenZ),
    );
    kitsuneAnchor.set(shrinePos.x, shrinePos.y + 0.15, shrinePos.z);
    kitsuneCinematicActive = true;
    kitsuneSfxStage = 0;

    cinematic.play({
        duration: 7.4,
        peakTime: 0.58,
        playerPose: 'blessing',
        camera: {
            anchor: kitsuneAnchor,
            distance: 4.8,
            startAngle: 0.4,
            orbitDelta: 0.55,
            startHeight: 1.7,
            peakHeight: 2.1,
            fov: 44,
            blendIn: 0.95,
            blendOut: 1.1,
        },
        onStart: () => {
            hud.setCinematicMode(true);
        },
        onPeak: () => {
            moonLevel = targetLevel;
            saveData.moonLevel = targetLevel;
            moonGuideWisp.setMoonLevel(targetLevel);
            hud.setMoonLevel(targetLevel);
            syncMoonShrineState();
            syncZoneSpecialBoatVisibility(zoneManager.getCurrent());
            syncMomentRewardsUi(zoneManager.getCurrent());
            persist();
            const burst = new THREE.Vector3();
            const mp = moonGuideWisp.getWorldPosition(burst) ?? shrinePos;
            audio.playMoonAscensionPeak(mp.x, mp.z);
            sparkBursts.spawn(
                mp.x,
                mp.y,
                mp.z,
                targetLevel === 4 ? 0x3ce6cc : targetLevel === 3 ? 0xb6e8ff : 0x7cf7e4,
            );
            hud.showToast(
                targetLevel === 4
                    ? 'Moon ascended to Level 4 — Deep Tide Shift, rapid Tidewalk & Extended Lunar Glide awakened!'
                    : targetLevel === 3
                        ? 'Moon ascended to Level 3 — Lunar Glide, Tidewalk Mastery & Nocturnal Resonance awakened!'
                        : 'Moon ascended to Level 2 — Lunar Tide & Tidewalk awakened!',
                { priority: 'high' },
            );
        },
        onComplete: () => {
            kitsuneCinematicActive = false;
            kitsuneSfxStage = 0;
            kitsuneMaiden.hide();
            wanderer.setCinematicPose(null);
            hud.setCinematicMode(false);
            moonGuideWisp.setCompanionActive(
                hasActiveWaterWalk() || isLunarGlideActive(),
                moonLevel,
            );
            refreshQuest();
        },
    });
}

function updateMoonCinematicDriver(elapsed: number): void {
    const pose = cinematic.activePose;
    if (cinematic.isPlaying && pose?.pose === 'blessing' && !kitsuneCinematicActive) {
        const p = cinematic.progress;
        const radius = THREE.MathUtils.lerp(1.8, 0.95, p);
        const angle = elapsed * 1.5 + p * Math.PI * 0.9;
        moonCinematicTarget.set(
            wanderer.position.x + Math.cos(angle) * radius,
            wanderer.position.y + 1.55 + Math.sin(p * Math.PI) * 0.55,
            wanderer.position.z + Math.sin(angle) * radius,
        );
        const scale = THREE.MathUtils.lerp(0.68, 0.9, Math.min(1, p * 1.4));
        moonGuideWisp.setCinematicTarget(
            moonCinematicTarget,
            scale,
            1 + Math.sin(p * Math.PI) * 0.8,
        );
        return;
    }
    if (kitsuneCinematicActive && cinematic.isPlaying) {
        const p = cinematic.progress;
        kitsuneMaiden.updateAnimation(elapsed, p);
        const maiden = kitsuneMaiden.group.position;

        if (p >= 0.24 && kitsuneSfxStage < 1) {
            kitsuneSfxStage = 1;
            audio.playKaguraBells(maiden.x, maiden.z);
        }
        if (p >= 0.40 && kitsuneSfxStage < 2) {
            kitsuneSfxStage = 2;
            audio.playKaguraBells(maiden.x, maiden.z);
        }
        if (p >= 0.80 && kitsuneSfxStage < 3) {
            kitsuneSfxStage = 3;
            audio.playKitsuneDissolve(maiden.x, maiden.z);
        }

        const midX = (maiden.x + wanderer.position.x) * 0.5;
        const midZ = (maiden.z + wanderer.position.z) * 0.5;
        const shoulderX = wanderer.position.x + Math.cos(elapsed * 0.95) * 0.95;
        const shoulderZ = wanderer.position.z + Math.sin(elapsed * 0.95) * 0.95;
        const handX = THREE.MathUtils.lerp(maiden.x, wanderer.position.x, 0.32);
        const handZ = THREE.MathUtils.lerp(maiden.z, wanderer.position.z, 0.32);

        if (p < 0.24) {
            const t = THREE.MathUtils.smoothstep(p, 0, 0.24);
            moonCinematicTarget.set(
                THREE.MathUtils.lerp(midX, handX, t),
                THREE.MathUtils.lerp(wanderer.position.y + 2.2, maiden.y + 1.55, t),
                THREE.MathUtils.lerp(midZ, handZ, t),
            );
            moonGuideWisp.setCinematicTarget(
                moonCinematicTarget,
                THREE.MathUtils.lerp(0.65, 0.78, t),
                THREE.MathUtils.lerp(0.9, 1.15, t),
            );
        } else if (p <= 0.58) {
            const t = THREE.MathUtils.smoothstep(p, 0.24, 0.58);
            const spiralR = THREE.MathUtils.lerp(0.28, 0.08, t);
            const spiralA = elapsed * 2.4 + t * Math.PI * 2;
            moonCinematicTarget.set(
                THREE.MathUtils.lerp(handX, midX, t) + Math.cos(spiralA) * spiralR,
                THREE.MathUtils.lerp(maiden.y + 1.55, Math.max(maiden.y, wanderer.position.y) + 2.05, t),
                THREE.MathUtils.lerp(handZ, midZ, t) + Math.sin(spiralA) * spiralR,
            );
            moonGuideWisp.setCinematicTarget(
                moonCinematicTarget,
                THREE.MathUtils.lerp(0.78, 1.12, t),
                THREE.MathUtils.lerp(1.15, 2.05, t),
            );
        } else {
            const t = THREE.MathUtils.smoothstep(p, 0.58, 1.0);
            moonCinematicTarget.set(
                THREE.MathUtils.lerp(midX, shoulderX, t),
                THREE.MathUtils.lerp(
                    Math.max(maiden.y, wanderer.position.y) + 2.05,
                    wanderer.position.y + 1.42,
                    t,
                ),
                THREE.MathUtils.lerp(midZ, shoulderZ, t),
            );
            moonGuideWisp.setCinematicTarget(
                moonCinematicTarget,
                THREE.MathUtils.lerp(1.12, 0.78, t),
                THREE.MathUtils.lerp(2.05, 1.0, t),
            );
        }
        return;
    }
    if (moonGuideWisp.isCinematic()) {
        moonGuideWisp.setCinematicTarget(null);
    }
}

let lastMoonHudKey = '';

function formatMoonCooldown(ms: number): string {
    const total = Math.ceil(ms / 1000);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')}` : `${seconds}s`;
}

function updateMoonFrame(dt: number): void {
    const now = Date.now();
    const timedActive = isTimedWaterWalkActive(now);

    if (wasTimedWaterWalkActive && !timedActive) {
        wasTimedWaterWalkActive = false;
        const keepWalk = hasActiveWaterWalk(now);
        wanderer.setWaterWalk(keepWalk);
        moonGuideWisp.setCompanionActive(keepWalk || isLunarGlideActive(now), moonLevel);
        hud.showToast('Lunar Tidewalk faded');
    }

    const glideActiveNow = isLunarGlideActive(now);
    if (wasLunarGlideActive && !glideActiveNow) {
        wasLunarGlideActive = false;
        wanderer.setLunarGlide(false);
        moonGuideWisp.setCompanionActive(hasActiveWaterWalk(now), moonLevel);
        hud.showToast('Lunar Glide faded');
    }

    const activeZone = zoneManager.getCurrent();
    const isSaltFlats = activeZone?.theme === 'saltflats';
    wanderer.saltWaterMode = isSaltFlats;
    const walkActiveNow = hasActiveWaterWalk(now);
    const hasFullWaterProtection = isSaltFlats
        ? walkActiveNow && glideActiveNow
        : walkActiveNow;
    const isSaltPartialState = isSaltFlats && walkActiveNow !== glideActiveNow;
    const targetEscapeMax = isSaltPartialState
        ? SALT_PARTIAL_ESCAPE_SECONDS
        : isSaltFlats
            ? SALT_WATER_ESCAPE_SECONDS
            : WATER_ESCAPE_SECONDS;

    const surfaceH = activeZone
        ? activeZone.navigation.getSurfaceHeight(
            wanderer.position.x,
            wanderer.position.z,
            wanderer.onPier,
            wanderer.position.y,
        )
        : 0;
    const canCheckWater =
        !hasFullWaterProtection &&
        !sceneEditor?.isActive &&
        !cinematic.isPlaying &&
        moonDrownTimer <= 0 &&
        moonReviveDeadlineMs <= 0 &&
        Boolean(activeZone) &&
        !wanderer.onPier &&
        !wanderer.noClip;
    const overWaterSurface = canCheckWater && surfaceH < tide.currentY - 0.02;
    const inWaterHazard =
        overWaterSurface &&
        (isSaltPartialState || waterEscapeTimer > 0 || wanderer.position.y < tide.currentY - 0.02);

    if (inWaterHazard) {
        if (waterEscapeTimer <= 0) {
            waterEscapeMaxSec = targetEscapeMax;
            waterEscapeTimer = targetEscapeMax;
        } else {
            // If a second buff expires and drops the player from 12s salt-slow into 4s salt water, clamp remaining time
            if (targetEscapeMax < waterEscapeMaxSec) {
                waterEscapeMaxSec = targetEscapeMax;
                waterEscapeTimer = Math.min(waterEscapeTimer, targetEscapeMax);
            }
            waterEscapeTimer = Math.max(0, waterEscapeTimer - dt);
            if (waterEscapeTimer <= 0) {
                moonDrownTimer = MOON_DROWN_ANIM_SECONDS;
                wanderer.setDrowning(true);
                joystick.reset();
                for (const key of Object.keys(keys)) keys[key] = false;
                syncInterfaceChrome();
                water.spawnRipple(wanderer.position.x, wanderer.position.z, 1.4);
                audio.init();
                audio.playWaterPlop(0.75, 0.22, wanderer.position.x, wanderer.position.z);
            }
        }
    } else if (waterEscapeTimer > 0) {
        waterEscapeTimer = 0;
    }

    hud.syncWaterDrownTimer(waterEscapeTimer, waterEscapeMaxSec, isSaltFlats);

    if (moonDrownTimer > 0) {
        moonDrownTimer = Math.max(0, moonDrownTimer - dt);
        if (moonDrownTimer <= 0 && moonReviveDeadlineMs <= 0) {
            if (moonLevel >= 2) {
                openMoonReviveModal(now);
            } else {
                wanderer.setDrowning(false);
                returnPlayerToTerraceMeadow('The tide carried you back to Terrace Meadow');
            }
        }
    }

    if (moonReviveDeadlineMs > 0) {
        if (now >= moonReviveDeadlineMs) {
            failMoonRevive();
        } else {
            updateMoonReviveModal(now);
        }
    }

    const tideRemain = Math.max(0, moonTideCooldownUntilMs - now);
    const walkRemain = getTidewalkRemainingMs(now);
    const walkCooldown = Math.max(0, moonWaterWalkCooldownUntilMs - now);
    const glideRemain = getGlideRemainingMs(now);
    const glideCooldown = Math.max(0, moonGlideCooldownUntilMs - now);
    const activeGlideDur = moonLevel >= 4 ? MOON_LV4_GLIDE_DURATION_MS : MOON_GLIDE_DURATION_MS;
    hud.syncMoonAbilityRings(
        walkRemain,
        MOON_WATERWALK_DURATION_MS,
        glideRemain,
        activeGlideDur,
    );
    hud.syncMoonSkillsBar({
        moonLevel,
        tideCooldownMs: tideRemain,
        walkRemainMs: walkRemain,
        walkTotalMs: MOON_WATERWALK_DURATION_MS,
        walkCooldownMs: walkCooldown,
        glideRemainMs: glideRemain,
        glideTotalMs: activeGlideDur,
        glideCooldownMs: glideCooldown,
    });
    const tideLabel = tideRemain > 0 ? `Tide ${formatMoonCooldown(tideRemain)}` : 'Tide Shift';
    const walkLabel =
        walkRemain > 0
            ? `Walking ${formatMoonCooldown(walkRemain)}`
            : walkCooldown > 0
                ? `Tidewalk ${formatMoonCooldown(walkCooldown)}`
                : 'Tidewalk';
    const glideLabel =
        glideRemain > 0
            ? `Gliding ${formatMoonCooldown(glideRemain)}`
            : glideCooldown > 0
                ? `Glide ${formatMoonCooldown(glideCooldown)}`
                : 'Lunar Glide';
    const key = `${moonLevel}|${tideLabel}|${walkLabel}|${walkRemain > 0}|${glideLabel}|${glideRemain > 0}`;
    if (key !== lastMoonHudKey) {
        lastMoonHudKey = key;
        if (moonDrawer.isOpen()) syncMoonDrawer(now);
    }
    if (isMoonSkillResetOpen()) syncMoonSkillResetModal(now);
}

document.getElementById('moon-revive-sunmotes')?.addEventListener('click', () => {
    reviveMoonWith('sunmotes');
});
document.getElementById('moon-revive-starlight')?.addEventListener('click', () => {
    reviveMoonWith('starlight');
});
document.getElementById('moon-revive-decline')?.addEventListener('click', () => {
    failMoonRevive();
});

function hydrateFromCloudSave(raw: Record<string, unknown>, cloudSunmotes: number, cloudStarlight: number): void {
    if (isCloakId(raw.cloakColor) && (!SHRINE_APPEARANCE_IDS.has(raw.cloakColor) || unlockedItems.has(raw.cloakColor))) {
        saveData.cloakColor = raw.cloakColor;
        wanderer.setCloak(raw.cloakColor);
        customizeDrawer.syncCloak(raw.cloakColor);
    }
    if (typeof raw.wearHat === 'boolean') {
        saveData.wearHat = raw.wearHat;
        wanderer.setWearHat(raw.wearHat);
    }
    if (typeof raw.waterWalkUnlocked === 'boolean') {
        saveData.waterWalkUnlocked = raw.waterWalkUnlocked;
        wanderer.setWaterWalk(raw.waterWalkUnlocked);
    }
    if (typeof raw.coralTeleportUnlocked === 'boolean') {
        saveData.coralTeleportUnlocked = raw.coralTeleportUnlocked;
    }
    if (typeof raw.glassFlatsTeleportUnlocked === 'boolean') {
        saveData.glassFlatsTeleportUnlocked = raw.glassFlatsTeleportUnlocked;
    }
    if (typeof raw.coralIsleReached === 'boolean') {
        saveData.coralIsleReached = raw.coralIsleReached;
    }
    if (Array.isArray(raw.visitedZones)) {
        visitedZonesSet.clear();
        for (const z of raw.visitedZones) {
            if (typeof z === 'string') visitedZonesSet.add(z);
        }
    }
    if (Array.isArray(raw.completedQuests)) {
        completedQuestsSet.clear();
        for (const qId of raw.completedQuests) {
            if (typeof qId === 'string') completedQuestsSet.add(qId);
        }
    }
    if (Array.isArray(raw.moments)) {
        unlockedMoments.clear();
        for (const m of raw.moments) {
            if (typeof m === 'string') unlockedMoments.add(m);
        }
    }
    claimedMoments.clear();
    if (Array.isArray(raw.claimedMoments)) {
        for (const m of raw.claimedMoments) {
            if (typeof m === 'string') claimedMoments.add(m);
        }
    } else {
        for (const m of unlockedMoments) claimedMoments.add(m);
    }
    if (Array.isArray(raw.completedMomentZones)) {
        completedMomentZones.clear();
        for (const z of raw.completedMomentZones) {
            if (typeof z === 'string') completedMomentZones.add(z);
        }
    }
    pendingStarlightZones.clear();
    if (Array.isArray(raw.pendingStarlightZones)) {
        for (const z of raw.pendingStarlightZones) {
            if (typeof z === 'string' && !completedMomentZones.has(z)) {
                pendingStarlightZones.add(z);
            }
        }
    }
    if (Array.isArray(raw.unlockedItems)) {
        unlockedItems.clear();
        for (const id of raw.unlockedItems) {
            if (typeof id === 'string') unlockedItems.add(id);
        }
        customizeDrawer.syncUnlockedItems(unlockedItems);
        syncCustomizeProps();
    }
    if (Array.isArray(raw.unlockedInstruments)) {
        unlockedInstruments.clear();
        for (const id of raw.unlockedInstruments) {
            if (isInstrumentId(id)) unlockedInstruments.add(id);
        }
        for (const id of unlockedItems) {
            if (isInstrumentId(id)) unlockedInstruments.add(id);
        }
        customizeDrawer.syncInstruments(unlockedInstruments, wanderer.playingInstrument);
    }
    if (isCloakId(raw.cloakColor) && !isAppearanceLocked(raw.cloakColor)) {
        saveData.cloakColor = raw.cloakColor;
        wanderer.setCloak(raw.cloakColor);
        customizeDrawer.syncCloak(raw.cloakColor);
    }
    if (isOutfitId(raw.outfit) && !isAppearanceLocked(raw.outfit)) {
        saveData.outfit = raw.outfit;
        wanderer.setOutfit(raw.outfit);
        customizeDrawer.syncOutfit(raw.outfit);
    }
    if (isHairId(raw.hairStyle) && !isAppearanceLocked(raw.hairStyle)) {
        saveData.hairStyle = raw.hairStyle;
        wanderer.setHairStyle(raw.hairStyle);
        customizeDrawer.syncHair(raw.hairStyle);
    }
    if (raw.headAccessory === null) {
        saveData.headAccessory = null;
        wanderer.setHeadAccessory(null);
        customizeDrawer.syncHeadAccessory(null);
    } else if (isHeadAccessoryId(raw.headAccessory) && !isAppearanceLocked(raw.headAccessory)) {
        saveData.headAccessory = raw.headAccessory;
        wanderer.setHeadAccessory(raw.headAccessory);
        customizeDrawer.syncHeadAccessory(raw.headAccessory);
    }
    if (raw.litLanterns && typeof raw.litLanterns === 'object' && !Array.isArray(raw.litLanterns)) {
        for (const [zk, ids] of Object.entries(raw.litLanterns as Record<string, unknown>)) {
            if (Array.isArray(ids)) {
                litLanternMap.set(zk, new Set(ids.filter((x): x is string => typeof x === 'string')));
            }
        }
    }
    if (typeof raw.woodsFogClearUntilMs === 'number' && Number.isFinite(raw.woodsFogClearUntilMs)) {
        woodsFogClearUntilMs = Math.max(0, raw.woodsFogClearUntilMs);
    }
    if (typeof raw.stillMirrorUntilMs === 'number' && Number.isFinite(raw.stillMirrorUntilMs)) {
        stillMirrorUntilMs = Math.max(0, raw.stillMirrorUntilMs);
    }
    if (raw.moonLevel === 1 || raw.moonLevel === 2 || raw.moonLevel === 3) {
        moonLevel = raw.moonLevel;
        saveData.moonLevel = moonLevel;
        moonGuideWisp.setMoonLevel(moonLevel);
        hud.setMoonLevel(moonLevel);
    }
    if (Array.isArray(raw.collectedForestWisps)) {
        collectedForestWisps.clear();
        for (const id of raw.collectedForestWisps) {
            if (typeof id === 'string') collectedForestWisps.add(id);
        }
    }
    if (typeof raw.offeredForestWisps === 'number' && Number.isFinite(raw.offeredForestWisps)) {
        offeredForestWisps = Math.max(0, Math.floor(raw.offeredForestWisps));
    }
    if (
        typeof raw.glassFlatsOfferedWisps === 'number' &&
        Number.isFinite(raw.glassFlatsOfferedWisps)
    ) {
        glassFlatsOfferedWisps = Math.max(0, Math.floor(raw.glassFlatsOfferedWisps));
    }
    if (typeof raw.lunarShardCollected === 'boolean') {
        saveData.lunarShardCollected = raw.lunarShardCollected;
    }
    if (typeof raw.moonTideCooldownUntilMs === 'number' && Number.isFinite(raw.moonTideCooldownUntilMs)) {
        moonTideCooldownUntilMs = Math.max(0, raw.moonTideCooldownUntilMs);
    }
    if (typeof raw.moonWaterWalkUntilMs === 'number' && Number.isFinite(raw.moonWaterWalkUntilMs)) {
        moonWaterWalkUntilMs = Math.max(0, raw.moonWaterWalkUntilMs);
    }
    if (
        typeof raw.moonWaterWalkCooldownUntilMs === 'number' &&
        Number.isFinite(raw.moonWaterWalkCooldownUntilMs)
    ) {
        moonWaterWalkCooldownUntilMs = Math.max(0, raw.moonWaterWalkCooldownUntilMs);
    }
    if (typeof raw.moonGlideUntilMs === 'number' && Number.isFinite(raw.moonGlideUntilMs)) {
        moonGlideUntilMs = Math.max(0, raw.moonGlideUntilMs);
    }
    if (
        typeof raw.moonGlideCooldownUntilMs === 'number' &&
        Number.isFinite(raw.moonGlideCooldownUntilMs)
    ) {
        moonGlideCooldownUntilMs = Math.max(0, raw.moonGlideCooldownUntilMs);
    }
    if (typeof raw.paperBoatCount === 'number' && Number.isFinite(raw.paperBoatCount)) {
        paperBoatCount = Math.max(0, Math.floor(raw.paperBoatCount));
    }
    if (typeof raw.pocketConsoleUnlocked === 'boolean') {
        pocketConsoleUnlocked = pocketConsoleUnlocked || raw.pocketConsoleUnlocked;
    }
    if (typeof raw.tideRunnerBestScore === 'number' && Number.isFinite(raw.tideRunnerBestScore)) {
        tideRunnerBestScore = Math.max(tideRunnerBestScore, Math.floor(raw.tideRunnerBestScore));
    }
    if (raw.minigameRecords && typeof raw.minigameRecords === 'object' && !Array.isArray(raw.minigameRecords)) {
        for (const [gid, r] of Object.entries(raw.minigameRecords as Record<string, unknown>)) {
            const incoming = normalizeMinigameRecord(r);
            const cur = minigameRecords[gid] ?? createEmptyMinigameRecord();
            const incomingTime = incoming.recentPlayedAt ? Date.parse(incoming.recentPlayedAt) : 0;
            const curTime = cur.recentPlayedAt ? Date.parse(cur.recentPlayedAt) : 0;
            const useIncomingRecent = incomingTime >= curTime;
            minigameRecords[gid] = {
                bestScore: Math.max(cur.bestScore, incoming.bestScore),
                bestDistance: incoming.bestScore >= cur.bestScore ? Math.max(cur.bestDistance, incoming.bestDistance) : cur.bestDistance,
                bestSunmotes: incoming.bestScore >= cur.bestScore ? Math.max(cur.bestSunmotes, incoming.bestSunmotes) : cur.bestSunmotes,
                recentScore: useIncomingRecent ? incoming.recentScore : cur.recentScore,
                recentDistance: useIncomingRecent ? incoming.recentDistance : cur.recentDistance,
                recentSunmotes: useIncomingRecent ? incoming.recentSunmotes : cur.recentSunmotes,
                recentPlayedAt: useIncomingRecent ? incoming.recentPlayedAt : cur.recentPlayedAt,
                currentLevel: useIncomingRecent
                    ? (incoming.currentLevel ?? cur.currentLevel ?? 1)
                    : (cur.currentLevel ?? incoming.currentLevel ?? 1),
                maxUnlockedLevel: Math.max(
                    cur.maxUnlockedLevel ?? 1,
                    incoming.maxUnlockedLevel ?? 1,
                ),
            };
        }
    }
    if (tideRunnerBestScore > (minigameRecords.tide_runner?.bestScore ?? 0)) {
        const cur = minigameRecords.tide_runner ?? createEmptyMinigameRecord();
        minigameRecords.tide_runner = { ...cur, bestScore: tideRunnerBestScore };
    }
    if (typeof raw.specialBoatStarted === 'boolean') {
        specialBoatStarted = raw.specialBoatStarted;
    }
    if (typeof raw.specialBoatQuestCompleted === 'boolean') {
        specialBoatQuestCompleted = raw.specialBoatQuestCompleted;
    }
    if (
        raw.specialBoatMessages &&
        typeof raw.specialBoatMessages === 'object' &&
        !Array.isArray(raw.specialBoatMessages)
    ) {
        for (const [k, v] of Object.entries(raw.specialBoatMessages as Record<string, unknown>)) {
            if (typeof v === 'string') specialBoatMessages[k] = v;
        }
    }
    if (Array.isArray(raw.inboxCategories)) {
        inboxCategories = (raw.inboxCategories as unknown[]).filter(
            (e): e is InboxCategoryEntry =>
                Boolean(
                    e &&
                    typeof e === 'object' &&
                    typeof (e as InboxCategoryEntry).id === 'string' &&
                    typeof (e as InboxCategoryEntry).category === 'string' &&
                    typeof (e as InboxCategoryEntry).sender === 'string' &&
                    Array.isArray((e as InboxCategoryEntry).notes),
                ),
        );
    }
    if (Array.isArray(raw.readSpecialBoats) || Array.isArray(raw.readSpecialBoatZones)) {
        readSpecialBoats.clear();
        const normalized = normalizeReadSpecialBoats(
            Array.isArray(raw.readSpecialBoats)
                ? raw.readSpecialBoats.filter((x): x is string => typeof x === 'string')
                : undefined,
            Array.isArray(raw.readSpecialBoatZones)
                ? raw.readSpecialBoatZones.filter((x): x is string => typeof x === 'string')
                : undefined,
        );
        for (const k of normalized) readSpecialBoats.add(k);
    }
    resources.sunmotes = Math.max(0, Math.floor(cloudSunmotes));
    resources.starlight = Math.max(0, Math.floor(cloudStarlight));
    wasTimedWaterWalkActive = isTimedWaterWalkActive();
    wasLunarGlideActive = isLunarGlideActive();
    syncWaterWalkBlessing();

    const fogRem = getWoodsFogClearRemainingMs();
    hud.syncResources(resources.sunmotes, resources.starlight);
    hud.syncFogClear(fogRem);
    shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
    syncCustomizeProps();
    syncInboxUi();
    shrineModal.syncFogClearRemaining(fogRem);
    shrineModal.syncStillMirrorRemaining(getStillMirrorRemainingMs());
    syncMoonShrineState();
    const curZone = zoneManager.getCurrent();
    if (curZone) {
        syncZonePendingStarlight(curZone);
        syncMomentRewardsUi(curZone);
        refreshQuest();
    } else {
        syncMomentRewardsUi(null);
    }
    writeSave(buildSavePayload());
}

let activeRoomId =
    new URLSearchParams(window.location.search).get('room')?.trim() || 'valley';
let activeAccessToken: string | null = null;
const friendUnlocksMap = new Map<string, Set<string>>();
const confirmedFriendIds = new Set<string>();
const isFriendWith = (userId: string): boolean =>
    confirmedFriendIds.has(userId) || (friendUnlocksMap.get(userId)?.size ?? 0) > 0;

interface OutgoingCoopOffer {
    readonly offerId: string;
    readonly targetUserId: string;
    readonly interactionId: string;
    readonly expiresAt: number;
}

interface IncomingCoopOffer {
    readonly offerId: string;
    readonly fromUserId: string;
    readonly interactionId: string;
    readonly zoneId: string;
    readonly expiresAt: number;
}

const COOP_OFFER_TTL_MS = 45_000;
const VOICE_INVITE_TTL_MS = 60_000;
let outgoingCoopOffer: OutgoingCoopOffer | null = null;
let incomingCoopOffer: IncomingCoopOffer | null = null;

interface OutgoingVoiceInvite {
    readonly inviteId: string;
    readonly targetUserId: string;
    readonly targetName: string;
    readonly expiresAt: number;
}

interface IncomingVoiceInvite {
    readonly inviteId: string;
    readonly fromUserId: string;
    readonly fromName: string;
    readonly expiresAt: number;
}

let outgoingVoiceInvite: OutgoingVoiceInvite | null = null;
let incomingVoiceInvite: IncomingVoiceInvite | null = null;
const pendingOfferMeta = new Map<
    string,
    { readonly targetUserId: string; readonly interactionId: string; readonly expiresAt: number }
>();

const recordPendingOffer = (offerId: string, targetUserId: string, interactionId: string, expiresAt: number): void => {
    const now = Date.now();
    for (const [id, entry] of pendingOfferMeta.entries()) {
        if (now >= entry.expiresAt) pendingOfferMeta.delete(id);
    }
    pendingOfferMeta.set(offerId, { targetUserId, interactionId, expiresAt });
};

const getFriendIdsWithChat = (): string[] => {
    const out: string[] = [];
    for (const [uid, set] of friendUnlocksMap.entries()) {
        if (set.has('friend_chat')) out.push(uid);
    }
    return out;
};

const getOnlineFriendIdsWithChat = (): string[] => {
    const out: string[] = [];
    for (const uid of remoteWanderers.getAllPlayerIds()) {
        if (friendUnlocksMap.get(uid)?.has('friend_chat')) out.push(uid);
    }
    return out;
};

const hasScryFriendship = (userId: string): boolean =>
    Boolean(friendUnlocksMap.get(userId)?.has('friend_scry'));

const getOnlineFriendIdsWithScry = (): string[] => {
    const out: string[] = [];
    for (const uid of remoteWanderers.getAllPlayerIds()) {
        if (hasScryFriendship(uid)) out.push(uid);
    }
    return out;
};

const sendCoopOfferToPlayer = (targetUserId: string, interactionId: string, label: string): boolean => {
    const targetPlayer = remoteWanderers.getPlayer(targetUserId);
    const curZoneId = zoneManager.getCurrent()?.id ?? 'terraceMeadow';
    if (!targetPlayer || targetPlayer.zoneId !== curZoneId) {
        hud.showToast('Meet in the same area to share this interaction');
        return false;
    }
    const dist = Math.hypot(
        targetPlayer.currentPos.x - wanderer.position.x,
        targetPlayer.currentPos.z - wanderer.position.z,
    );
    if (dist > 7.5) {
        hud.showToast(`Walk closer to ${targetPlayer.displayName} to offer ${label}`);
        return false;
    }
    clearOutgoingOffer(true);
    clearIncomingOffer();
    const offerId =
        typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const expiresAt = Date.now() + COOP_OFFER_TTL_MS;
    outgoingCoopOffer = {
        offerId,
        targetUserId,
        interactionId,
        expiresAt,
    };
    recordPendingOffer(offerId, targetUserId, interactionId, expiresAt);
    const dx = targetPlayer.currentPos.x - wanderer.position.x;
    const dz = targetPlayer.currentPos.z - wanderer.position.z;
    if (dx * dx + dz * dz > 0.001) {
        wanderer.facing = Math.atan2(dx, dz);
    }
    wanderer.clearPath();
    wanderer.standUp();
    wanderer.stopPraying();
    wanderer.setOfferingInteraction(interactionId, label);
    closeAllDrawers();
    coopBanner.showWaiting(targetPlayer.displayName, label);
    roomClient.sendCoopOffer(targetUserId, interactionId, offerId);
    audio.init();
    audio.playLanternTone(true);
    hud.showToast(`Offered ${label} to ${targetPlayer.displayName}`);
    return true;
};

const syncFriendsChatAvailability = (): void => {
    const hasAny = Boolean(activeUserId) && getFriendIdsWithChat().length > 0;
    const onlineCount = getOnlineFriendIdsWithChat().length;
    friendsChatOverlay.setAvailable(hasAny, onlineCount);
};

const spawnCoopContactSpark = (
    posA: { readonly x: number; readonly y: number; readonly z: number },
    posB: { readonly x: number; readonly y: number; readonly z: number },
    interactionId: string,
): void => {
    const heightOffset = interactionId === 'emote_high_five' ? 1.25 : 0.92;
    sparkBursts.spawn(
        (posA.x + posB.x) * 0.5,
        (posA.y + posB.y) * 0.5 + heightOffset,
        (posA.z + posB.z) * 0.5,
    );
    audio.init();
    audio.playResourceChime(interactionId === 'emote_high_five' ? 'starlight' : 'sunmotes');
};

const isWorldSyncEligible = (): boolean => Boolean(activeUserId && saveData.waterWalkUnlocked);

const ensureFriendWithNode = async (userId: string, nodeId: string): Promise<boolean> => {
    if (!activeUserId) return false;
    let has = friendUnlocksMap.get(userId)?.has(nodeId) ?? false;
    if (!has) {
        const nodes = await fetchFriendshipUnlocks(activeUserId, userId);
        if (nodes.length > 0 || !friendUnlocksMap.has(userId)) {
            friendUnlocksMap.set(userId, new Set(nodes));
        }
        syncFriendsChatAvailability();
        has = nodes.includes(nodeId);
    }
    return has;
};

const syncFriendshipModalVoiceUi = (): void => {
    const targetId = friendshipModal.getTargetUserId();
    if (!friendshipModal.isOpen() || !targetId) return;
    friendshipModal.syncVoiceState(
        targetId,
        voiceChat?.isMember(targetId) ?? false,
        voiceChat?.isMuted() ?? false,
        voiceChat?.isInVoiceRoom() ?? false,
        outgoingVoiceInvite?.targetUserId === targetId,
        incomingVoiceInvite?.fromUserId === targetId,
    );
};

let incomingSandSketchInvite: {
    readonly gameId: ConsoleGameId;
    readonly fromUserId: string;
    readonly fromName: string;
    readonly sessionId: string;
    readonly cloakColor?: string;
} | null = null;

const syncActiveCoopBanner = (): void => {
    if (incomingCoopOffer) {
        const sender = remoteWanderers.getPlayer(incomingCoopOffer.fromUserId);
        const label = incomingCoopOffer.interactionId.startsWith('unlock:')
            ? (FRIENDSHIP_NODES_BY_ID[incomingCoopOffer.interactionId.slice(7)]?.label ?? 'Friendship')
            : incomingCoopOffer.interactionId === 'moon_link'
                ? 'Moon Link'
                : incomingCoopOffer.interactionId === 'scry_invite'
                    ? 'Scrying Watch-Along'
                    : (FRIENDSHIP_NODES_BY_ID[incomingCoopOffer.interactionId]?.label ??
                        incomingCoopOffer.interactionId);
        coopBanner.showIncoming(sender?.displayName ?? 'Friend', label);
        return;
    }
    if (incomingVoiceInvite) {
        coopBanner.showIncoming(incomingVoiceInvite.fromName, 'Voice Chat');
        return;
    }
    if (incomingSandSketchInvite) {
        const gameLabel =
            CONSOLE_GAMES.find((g) => g.id === incomingSandSketchInvite?.gameId)?.title ?? 'Pocket Console';
        coopBanner.showIncoming(incomingSandSketchInvite.fromName, gameLabel);
        return;
    }
    if (outgoingCoopOffer) {
        const target = remoteWanderers.getPlayer(outgoingCoopOffer.targetUserId);
        const label = outgoingCoopOffer.interactionId.startsWith('unlock:')
            ? (FRIENDSHIP_NODES_BY_ID[outgoingCoopOffer.interactionId.slice(7)]?.label ?? 'Friendship')
            : outgoingCoopOffer.interactionId === 'moon_link'
                ? 'Moon Link'
                : outgoingCoopOffer.interactionId === 'scry_invite'
                    ? 'Scrying Watch-Along'
                    : (FRIENDSHIP_NODES_BY_ID[outgoingCoopOffer.interactionId]?.label ??
                        outgoingCoopOffer.interactionId);
        coopBanner.showWaiting(target?.displayName ?? 'Friend', label);
        return;
    }
    if (outgoingVoiceInvite) {
        coopBanner.showWaiting(outgoingVoiceInvite.targetName, 'Voice Chat');
        return;
    }
    coopBanner.hide();
};

const clearOutgoingVoiceInvite = (notifyRemote: boolean, releaseMic = true): void => {
    const prev = outgoingVoiceInvite;
    if (prev && notifyRemote) {
        roomClient.sendVoiceCancel(prev.targetUserId, prev.inviteId);
    }
    outgoingVoiceInvite = null;
    if (releaseMic) {
        voiceChat?.releaseUnusedMic();
    }
    syncActiveCoopBanner();
    syncFriendshipModalVoiceUi();
};

const clearIncomingVoiceInvite = (): void => {
    incomingVoiceInvite = null;
    syncActiveCoopBanner();
    syncFriendshipModalVoiceUi();
};

const elVoicePill = document.getElementById('voice-room-pill');
const elVoicePillDot = document.getElementById('voice-pill-dot');
const elVoicePillMicIcon = document.getElementById('voice-pill-mic-icon');
const elVoicePillCount = document.getElementById('voice-pill-count');
const elVoicePillMembers = document.getElementById('voice-pill-members');
const btnVoicePillToggle = document.getElementById('btn-voice-pill-toggle') as HTMLButtonElement | null;
const btnVoicePillMute = document.getElementById('btn-voice-pill-mute') as HTMLButtonElement | null;
const elVoicePillMuteIcon = document.getElementById('voice-pill-mute-icon');
const btnVoicePillLeave = document.getElementById('btn-voice-pill-leave') as HTMLButtonElement | null;
let voicePillCollapsed: boolean | null = null;
let voiceRequestInFlight = false;
let devVoicePillPreview = false;
let devVoicePillMuted = false;

const MIC_ICON_PATHS_ON =
    '<rect x="9" y="2.5" width="6" height="11" rx="3" /><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0" /><path d="M12 17v4M9 21h6" />';
const MIC_ICON_PATHS_MUTED =
    '<path d="M15 9.3V5.5a3 3 0 0 0-5.6-1.5" /><path d="M9 9.5v1a3 3 0 0 0 5.1 2.1" /><path d="M5.5 10.5a6.5 6.5 0 0 0 10.8 4.9" /><path d="M12 17v4M9 21h6" /><path d="M3 3l18 18" />';

const isVoicePillCollapsed = (): boolean => {
    if (voicePillCollapsed !== null) return voicePillCollapsed;
    return (
        document.documentElement.classList.contains('touch-ui') ||
        window.matchMedia('(max-width: 639px), (pointer: coarse)').matches
    );
};

elVoicePill?.addEventListener('pointerdown', (e) => e.stopPropagation());
elVoicePill?.addEventListener('click', (e) => e.stopPropagation());

const syncVoicePill = (): void => {
    if (!elVoicePill || !elVoicePillMembers || !btnVoicePillMute) return;
    const isPreview = import.meta.env.DEV && devVoicePillPreview;
    const inLiveRoom = Boolean(voiceChat?.isInVoiceRoom());
    const active = (inLiveRoom || isPreview) && !entryPortal.isOpen();
    elVoicePill.classList.toggle('hidden', !active);
    elVoicePill.classList.toggle('flex', active);
    if (!active || (!voiceChat && !isPreview)) {
        if (!inLiveRoom && !isPreview) voicePillCollapsed = null;
        return;
    }

    const members = inLiveRoom && voiceChat
        ? voiceChat.getMembers()
        : [
              { userId: activeUserId ?? 'preview-self', displayName: 'You', speaking: false, connectionState: 'connected' as const },
              { userId: 'preview-friend-1', displayName: 'Nori', speaking: true, connectionState: 'connected' as const },
              { userId: 'preview-friend-2', displayName: 'Sora', speaking: false, connectionState: 'connecting' as const },
          ];
    const connState = inLiveRoom && voiceChat ? voiceChat.getConnectionSummary() : 'connected';
    const collapsed = isVoicePillCollapsed();
    const muted = inLiveRoom && voiceChat ? voiceChat.isMuted() : devVoicePillMuted;
    const anySpeaking = members.some((m) => m.speaking);

    elVoicePill.classList.toggle('is-collapsed', collapsed);
    elVoicePill.classList.toggle('is-muted', muted);
    elVoicePill.classList.toggle('is-speaking', anySpeaking);
    if (btnVoicePillToggle) {
        btnVoicePillToggle.setAttribute('aria-expanded', String(!collapsed));
        btnVoicePillToggle.setAttribute('aria-label', collapsed ? 'Expand voice chat' : 'Collapse voice chat');
        btnVoicePillToggle.title = collapsed ? 'Expand voice chat' : 'Collapse voice chat';
    }
    if (elVoicePillCount) {
        elVoicePillCount.textContent = String(members.length);
    }
    if (elVoicePillDot) {
        elVoicePillDot.className =
            connState === 'connected'
                ? 'w-1.5 h-1.5 rounded-full bg-emerald-300 shadow-[0_0_6px_#6ee7b7] shrink-0'
                : connState === 'failed'
                    ? 'w-1.5 h-1.5 rounded-full bg-rose-400 shadow-[0_0_6px_#fb7185] shrink-0'
                    : 'w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_#fcd34d] animate-pulse shrink-0';
    }
    const micPaths = muted ? MIC_ICON_PATHS_MUTED : MIC_ICON_PATHS_ON;
    if (elVoicePillMicIcon) elVoicePillMicIcon.innerHTML = micPaths;
    if (elVoicePillMuteIcon) elVoicePillMuteIcon.innerHTML = micPaths;

    elVoicePillMembers.innerHTML = '';
    const selfId = activeUserId ?? 'preview-self';
    for (const m of members) {
        const chip = document.createElement('span');
        chip.className = `inline-flex items-center px-1.5 py-0.5 rounded-full text-[10.5px] font-medium whitespace-nowrap max-w-[78px] sm:max-w-[110px] truncate border transition-colors ${m.speaking
            ? 'bg-emerald-400/20 text-[#fcfaf5] border-emerald-300/60 shadow-[0_0_8px_rgba(110,231,183,0.45)]'
            : m.connectionState === 'failed'
                ? 'bg-rose-500/15 text-rose-200 border-rose-300/35'
                : 'bg-white/8 text-white/80 border-white/12'
            }`;
        chip.textContent =
            m.userId === selfId
                ? 'You'
                : m.connectionState === 'connecting'
                    ? `${m.displayName}…`
                    : m.connectionState === 'failed'
                        ? `${m.displayName}!`
                        : m.displayName;
        elVoicePillMembers.appendChild(chip);
    }

    btnVoicePillMute.classList.toggle('selected', muted);
    btnVoicePillMute.setAttribute('aria-label', muted ? 'Unmute microphone' : 'Mute microphone');
    btnVoicePillMute.title = muted ? 'Unmute' : 'Mute';
};

btnVoicePillToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    voicePillCollapsed = !isVoicePillCollapsed();
    btnVoicePillToggle.blur();
    syncVoicePill();
});

btnVoicePillMute?.addEventListener('click', (e) => {
    e.stopPropagation();
    if ((!voiceChat || !voiceChat.isInVoiceRoom()) && import.meta.env.DEV && devVoicePillPreview) {
        devVoicePillMuted = !devVoicePillMuted;
        syncVoicePill();
        return;
    }
    if (!voiceChat) return;
    void voiceChat.setMuted(!voiceChat.isMuted()).then(() => {
        syncVoicePill();
        syncFriendshipModalVoiceUi();
    });
});

btnVoicePillLeave?.addEventListener('click', (e) => {
    e.stopPropagation();
    voicePillCollapsed = null;
    if (import.meta.env.DEV && devVoicePillPreview && !voiceChat?.isInVoiceRoom()) {
        devVoicePillPreview = false;
        syncVoicePill();
        hud.showToast('Left voice room');
        return;
    }
    roomClient.sendVoiceLeave();
    voiceChat?.leaveRoom();
    syncVoicePill();
    hud.showToast('Left voice room');
});

const clearLocalSocialSession = (): void => {
    clearOutgoingOffer(false);
    clearIncomingOffer();
    clearOutgoingVoiceInvite(false);
    clearIncomingVoiceInvite();
    friendsChatOverlay.clear();
    friendshipModal.clearAllChats();
    friendsDrawer.closeMailComposer();
    wanderer.clearChatBubble();
    syncFriendsChatAvailability();
    voiceChat?.leaveRoom();
    syncVoicePill();
    playerMail = [];
    syncInboxUi();
};

const clearOutgoingOffer = (notifyRemote: boolean): void => {
    if (outgoingCoopOffer && notifyRemote) {
        roomClient.sendCoopCancel(outgoingCoopOffer.targetUserId, outgoingCoopOffer.offerId);
    }
    outgoingCoopOffer = null;
    wanderer.setOfferingInteraction(null);
    syncActiveCoopBanner();
};

const clearIncomingOffer = (): void => {
    if (incomingCoopOffer) {
        remoteWanderers.setOffering(incomingCoopOffer.fromUserId, null);
    }
    incomingCoopOffer = null;
    syncActiveCoopBanner();
};

const triggerStarlightTransfer = (
    fromPos: { readonly x: number; readonly y: number; readonly z: number },
    toPos: { readonly x: number; readonly y: number; readonly z: number },
    colorHex = 0x89b8ff,
): void => {
    starTransferFx.from.set(fromPos.x, fromPos.y + 1.28, fromPos.z);
    starTransferFx.to.set(toPos.x, toPos.y + 0.98, toPos.z);
    starTransferFx.colorHex = colorHex;
    starTransferFx.age = 0;
    starTransferFx.arrivedBurstDone = false;
    starTransferMat.color.setHex(colorHex);
    starTransferMat.opacity = 0.95;

    sparkBursts.spawn(starTransferFx.from.x, starTransferFx.from.y, starTransferFx.from.z, colorHex);
    audio.init();
    audio.playWindChime(0.22, 2);
};

const triggerAcceptanceCelebration = (partnerUserId: string, colorHex = 0x89b8ff): void => {
    const partner = remoteWanderers.getPlayer(partnerUserId);
    const selfPos = wanderer.position;
    sparkBursts.spawn(selfPos.x, selfPos.y + 1.05, selfPos.z, colorHex);

    let cx = selfPos.x;
    let cy = selfPos.y + 0.08;
    let cz = selfPos.z;
    if (partner && partner.zoneId === (zoneManager.getCurrent()?.id ?? 'terraceMeadow')) {
        const pB = partner.currentPos;
        sparkBursts.spawn(pB.x, pB.y + 1.05, pB.z, colorHex);
        cx = (selfPos.x + pB.x) * 0.5;
        cy = (selfPos.y + pB.y) * 0.5 + 0.08;
        cz = (selfPos.z + pB.z) * 0.5;
        sparkBursts.spawn(cx, cy + 1.05, cz, 0xffffff);
    }

    acceptRingMat.color.setHex(colorHex);
    acceptFxState.age = 0;
    acceptFxState.x = cx;
    acceptFxState.y = cy;
    acceptFxState.z = cz;
    acceptRingMesh.position.set(cx, cy, cz);
    acceptRingMesh.scale.setScalar(0.5);
    acceptRingMat.opacity = 0;

    if (wanderer.position.y < tide.currentY + 0.35) {
        water.spawnRipple(cx, cz, 1.35);
    }
    audio.init();
    audio.playMilestoneCue();
};

const playCoopInteractionPair = (partnerUserId: string, interactionId: string, isAccepter: boolean): void => {
    const partner = remoteWanderers.getPlayer(partnerUserId);
    if (!partner) return;
    if (interactionId === 'moon_link') {
        moonLinkedPartnerId = partnerUserId;
        const fromPos = isAccepter ? partner.currentPos : wanderer.position;
        const toPos = isAccepter ? wanderer.position : partner.currentPos;
        triggerStarlightTransfer(fromPos, toPos, 0xc4e2ff);
        if (friendshipModal.isOpen()) friendshipModal.refresh();
        sendMoonLinkAbilitySnapshot();
        hud.showToast(`Moon Linked with ${partner.displayName}!`);
        return;
    }
    if (interactionId === 'scry_invite') {
        if (isAccepter && hasScryFriendship(partnerUserId)) {
            audio.init();
            audio.playWindChime(0.24, 2);
            closeAllDrawers();
            syncScryingModal();
            setScryingOpen(true);
            syncInterfaceChrome();
            hud.revealMobileHud();
        }
        return;
    }
    const localTarget = {
        x: partner.currentPos.x,
        y: partner.currentPos.y,
        z: partner.currentPos.z,
    };
    const selfSnapshot = {
        x: wanderer.position.x,
        y: wanderer.position.y,
        z: wanderer.position.z,
    };
    const isHug = interactionId === 'emote_hug';
    remoteWanderers.triggerCoopEmote(
        partnerUserId,
        interactionId,
        selfSnapshot.x,
        selfSnapshot.z,
    );
    wanderer.startCoopEmote(
        interactionId,
        localTarget.x,
        localTarget.z,
        isAccepter ? (isHug ? 0.62 : 0.92) : null,
        () => {
            spawnCoopContactSpark(wanderer.position, partner.currentPos, interactionId);
        },
    );
    const label = FRIENDSHIP_NODES_BY_ID[interactionId]?.label ?? interactionId;
    hud.showToast(`${label} with ${partner.displayName}!`);
};

const friendsChatOverlay = new FriendsChatOverlay({
    onSendMessage: (text) => {
        if (!activeUserId) return;
        const recipients = getOnlineFriendIdsWithChat();
        const myName = activeProfile?.displayName ?? 'You';
        friendsChatOverlay.appendMessage({ fromSelf: true, senderName: myName, text });
        wanderer.showChatBubble(text);
        if (recipients.length === 0) {
            hud.showToast('No friends are in this room right now');
            return;
        }
        roomClient.sendRoomChat(recipients, text);
    },
});

const commitFriendshipUnlock = async (
    targetUserId: string,
    node: FriendshipNodeSpec,
): Promise<boolean> => {
    if (!activeUserId) {
        hud.showToast('Sign in to unlock friendships');
        return false;
    }
    const payload = buildSavePayload();
    const saveRes = await upsertPlayerSave(
        activeUserId,
        resources.sunmotes,
        resources.starlight,
        payload as unknown as Record<string, unknown>,
    );
    if (saveRes.error) {
        hud.showToast(`Cloud save failed: ${saveRes.error}`);
        return false;
    }
    const res = await unlockFriendshipNode(targetUserId, node.id);
    if (res.error) {
        hud.showToast(res.error);
        return false;
    }
    if (typeof res.sunmotes === 'number') resources.sunmotes = res.sunmotes;
    if (typeof res.starlight === 'number') resources.starlight = res.starlight;
    const unlocked = res.unlockedNodes ?? [];
    friendUnlocksMap.set(targetUserId, new Set(unlocked));
    if (unlocked.length > 0) confirmedFriendIds.add(targetUserId);
    syncFriendsChatAvailability();
    syncScenePaperBoatsForZone(zoneManager.getCurrent());

    writeSave(buildSavePayload());
    hud.syncResources(resources.sunmotes, resources.starlight);
    shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
    friendshipModal.syncBalances(resources.sunmotes, resources.starlight);
    friendshipModal.syncUnlocksFor(targetUserId, unlocked);
    roomClient.sendFriendshipUnlocked(targetUserId, node.id);
    const partner = remoteWanderers.getPlayer(targetUserId);
    const color = node.costStarlight > 0 ? 0x89b8ff : 0xffe484;
    if (partner && partner.zoneId === (zoneManager.getCurrent()?.id ?? 'terraceMeadow')) {
        triggerStarlightTransfer(wanderer.position, partner.currentPos, color);
    } else {
        triggerAcceptanceCelebration(targetUserId, color);
    }
    audio.playResourceChime('starlight');
    hud.showToast(`Unlocked ${node.label}`);
    return true;
};

const coopBanner = new CoopBanner({
    onAccept: async () => {
        const offer = incomingCoopOffer;
        if (offer) {
            const sender = remoteWanderers.getPlayer(offer.fromUserId);
            const curZoneId = zoneManager.getCurrent()?.id ?? 'terraceMeadow';
            if (!sender || sender.zoneId !== curZoneId) {
                hud.showToast('Move to the same area first');
                return;
            }
            const dist = Math.hypot(
                sender.currentPos.x - wanderer.position.x,
                sender.currentPos.z - wanderer.position.z,
            );
            if (offer.interactionId !== 'scry_invite' && dist > 10.0) {
                const label = offer.interactionId.startsWith('unlock:')
                    ? (FRIENDSHIP_NODES_BY_ID[offer.interactionId.slice(7)]?.label ?? 'Friendship')
                    : (FRIENDSHIP_NODES_BY_ID[offer.interactionId]?.label ?? offer.interactionId);
                hud.showToast(`Walk closer to ${sender.displayName} to ${label}`);
                return;
            }
            clearIncomingOffer();
            roomClient.sendCoopResponse(offer.fromUserId, offer.interactionId, offer.offerId, true);
            if (!offer.interactionId.startsWith('unlock:')) {
                playCoopInteractionPair(offer.fromUserId, offer.interactionId, true);
            }
            return;
        }

        const voiceInv = incomingVoiceInvite;
        if (voiceInv) {
            const vc = await ensureVoiceChat();
            const micReady = await vc.prepareMic();
            if (!micReady) {
                clearIncomingVoiceInvite();
                roomClient.sendVoiceResponse(voiceInv.fromUserId, voiceInv.inviteId, false);
                return;
            }
            clearIncomingVoiceInvite();
            roomClient.sendVoiceResponse(voiceInv.fromUserId, voiceInv.inviteId, true);
            hud.showToast('Joining voice room…');
            return;
        }

        const sketchInv = incomingSandSketchInvite;
        if (sketchInv) {
            incomingSandSketchInvite = null;
            syncActiveCoopBanner();
            closeAllDrawers();
            wanderer.clearPath();
            joystick.reset();
            const modal = await ensurePocketConsoleModal();
            modal.acceptMultiplayerInvite(
                sketchInv.gameId,
                sketchInv.fromUserId,
                sketchInv.fromName,
                sketchInv.sessionId,
                sketchInv.cloakColor,
            );
            syncInterfaceChrome();
            hud.revealMobileHud();
        }
    },
    onDeclineOrCancel: () => {
        if (incomingCoopOffer) {
            const offer = incomingCoopOffer;
            clearIncomingOffer();
            roomClient.sendCoopResponse(offer.fromUserId, offer.interactionId, offer.offerId, false);
            return;
        }
        if (incomingVoiceInvite) {
            const voiceInv = incomingVoiceInvite;
            clearIncomingVoiceInvite();
            roomClient.sendVoiceResponse(voiceInv.fromUserId, voiceInv.inviteId, false);
            return;
        }
        if (incomingSandSketchInvite) {
            const sketchInv = incomingSandSketchInvite;
            incomingSandSketchInvite = null;
            syncActiveCoopBanner();
            pocketConsoleModal?.setPendingSandSketchInvite(null);
            roomClient.sendMinigameMsg(sketchInv.fromUserId, sketchInv.gameId, {
                kind: 'invite_decline',
                sessionId: sketchInv.sessionId,
            });
            return;
        }
        if (outgoingCoopOffer) {
            clearOutgoingOffer(true);
            if (friendshipModal.isOpen()) friendshipModal.syncBalances(resources.sunmotes, resources.starlight);
            return;
        }
        if (outgoingVoiceInvite) {
            clearOutgoingVoiceInvite(true);
        }
    },
});

const getVoiceTurnEndpointUrl = (): string | null => {
    const rawWs = (import.meta.env.VITE_ROOM_WS_URL ?? '').trim();
    if (!rawWs) return null;
    try {
        const httpUrl = rawWs.replace(/^wss:\/\//i, 'https://').replace(/^ws:\/\//i, 'http://');
        const u = new URL(httpUrl);
        return `${u.origin}/turn-credentials`;
    } catch {
        return null;
    }
};

let voiceChat: VoiceChatManager | null = null;
let voiceChatLoadPromise: Promise<VoiceChatManager> | null = null;
const ensureVoiceChat = (): Promise<VoiceChatManager> => {
    if (voiceChat) return Promise.resolve(voiceChat);
    if (voiceChatLoadPromise) return voiceChatLoadPromise;
    voiceChatLoadPromise = import('./net/voiceChat')
        .then(({ VoiceChatManager: VoiceCtor }) => {
            if (!voiceChat) {
                voiceChat = new VoiceCtor({
                    onSendSignal: (toUserId, signal) => roomClient.sendRtcSignal(toUserId, signal),
                    onRoomStateChange: () => {
                        syncVoicePill();
                        syncFriendshipModalVoiceUi();
                    },
                    onError: (msg) => hud.showToast(msg),
                    getTurnEndpointUrl: getVoiceTurnEndpointUrl,
                });
                voiceChat.setOutputVolume(mix.voiceChat);
                voiceChat.setSensitivity(voiceSensitivity);
            }
            return voiceChat;
        })
        .catch((err) => {
            voiceChatLoadPromise = null;
            throw err;
        });
    return voiceChatLoadPromise;
};

let screenShare: ScreenShareManager | null = null;
let screenShareLoadPromise: Promise<ScreenShareManager> | null = null;
const ensureScreenShare = (): Promise<ScreenShareManager> => {
    if (screenShare) return Promise.resolve(screenShare);
    if (screenShareLoadPromise) return screenShareLoadPromise;
    screenShareLoadPromise = import('./net/screenShare')
        .then(({ ScreenShareManager: ScreenCtor }) => {
            if (!screenShare) {
                screenShare = new ScreenCtor((toUserId, signal) =>
                    roomClient.sendRtcSignal(toUserId, signal),
                );
                screenShare.onStateChange = syncScryingModal;
            }
            return screenShare;
        })
        .catch((err) => {
            screenShareLoadPromise = null;
            throw err;
        });
    return screenShareLoadPromise;
};

let youtubeWatch: YouTubeWatchManager | null = null;
let youtubeWatchLoadPromise: Promise<YouTubeWatchManager> | null = null;
const ensureYouTubeWatch = (): Promise<YouTubeWatchManager> => {
    if (youtubeWatch) return Promise.resolve(youtubeWatch);
    if (youtubeWatchLoadPromise) return youtubeWatchLoadPromise;
    youtubeWatchLoadPromise = import('./net/youtubeWatch')
        .then(({ YouTubeWatchManager: YtCtor }) => {
            if (!youtubeWatch) {
                youtubeWatch = new YtCtor(
                    elScryingYoutubeStage ?? elScryingYoutubeWrap,
                    (toUserId, signal) => roomClient.sendRtcSignal(toUserId, signal),
                    () => remoteWanderers.getAllPlayerIds(),
                );
                youtubeWatch.onError = (msg) => hud.showToast(msg);
                youtubeWatch.onStateChange = syncScryingModal;
            }
            return youtubeWatch;
        })
        .catch((err) => {
            youtubeWatchLoadPromise = null;
            throw err;
        });
    return youtubeWatchLoadPromise;
};

const roomScryProps = new Map<string, RoomScryProp>();
interface ActiveScryPropVisual {
    readonly key: string;
    readonly interactId: string;
    readonly crystal: ScryingCrystal;
    lastTex: THREE.Texture | null;
}
const activeScryVisuals = new Map<string, ActiveScryPropVisual>();

const getLocalScryOwnerKey = (): string => activeUserId ?? 'local';
const getOwnScryProp = (): RoomScryProp | null =>
    roomScryProps.get(getLocalScryOwnerKey()) ?? roomScryProps.get('local') ?? null;
let activeScryingTargetOwnerId: string | null = null;

function resolveScryingStateForOwner(
    ownerKey: string,
): { readonly texture: THREE.Texture | null; readonly active: boolean } {
    const localKey = getLocalScryOwnerKey();
    const isOwn = ownerKey === localKey || ownerKey === 'local';
    if (screenShare) {
        if (isOwn && screenShare.isLocalSharing() && screenShare.isActive()) {
            return { texture: screenShare.getTexture(), active: true };
        }
        const screenPresenterId = screenShare.getRemotePresenterId();
        if (
            !isOwn &&
            screenPresenterId === ownerKey &&
            hasScryFriendship(ownerKey) &&
            screenShare.isActive()
        ) {
            return { texture: screenShare.getTexture(), active: true };
        }
    }
    if (youtubeWatch) {
        const ytSession =
            youtubeWatch.getSession(ownerKey) ??
            (isOwn && youtubeWatch.getLocalOwnerId()
                ? youtubeWatch.getSession(youtubeWatch.getLocalOwnerId()!)
                : null);
        if (ytSession) {
            return { texture: ytSession.texture, active: true };
        }
    }
    return { texture: null, active: false };
}

function resolveScryingState(): { readonly texture: THREE.Texture | null; readonly active: boolean } {
    const own = resolveScryingStateForOwner(getLocalScryOwnerKey());
    if (own.active) return own;
    const firstYt = youtubeWatch?.getAllSessions()[0];
    if (firstYt) return { texture: firstYt.texture, active: true };
    const screenPresenterId = screenShare?.getRemotePresenterId() ?? null;
    if (screenPresenterId && hasScryFriendship(screenPresenterId) && screenShare?.isActive()) {
        return { texture: screenShare.getTexture(), active: true };
    }
    return { texture: null, active: false };
}

const SCRY_STAGE_W = 512;
const SCRY_STAGE_H = 288;
const _scryCornerTL = new THREE.Vector3();
const _scryCornerTR = new THREE.Vector3();
const _scryCornerBL = new THREE.Vector3();
const _scryCornerBR = new THREE.Vector3();
const _scryWorldNormal = new THREE.Vector3();
const _scryWorldCenter = new THREE.Vector3();
const _scryToCam = new THREE.Vector3();
const _scryNormalMat = new THREE.Matrix3();

function solveHomographyMatrix3d(
    srcW: number,
    srcH: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
): string | null {
    // Map (0,0)->(x0,y0), (srcW,0)->(x1,y1), (0,srcH)->(x2,y2), (srcW,srcH)->(x3,y3)
    const A: number[][] = [
        [0, 0, 1, 0, 0, 0, 0, 0, x0],
        [0, 0, 0, 0, 0, 1, 0, 0, y0],
        [srcW, 0, 1, 0, 0, 0, -srcW * x1, 0, x1],
        [0, 0, 0, srcW, 0, 1, -srcW * y1, 0, y1],
        [0, srcH, 1, 0, 0, 0, 0, -srcH * x2, x2],
        [0, 0, 0, 0, srcH, 1, 0, -srcH * y2, y2],
        [srcW, srcH, 1, 0, 0, 0, -srcW * x3, -srcH * x3, x3],
        [0, 0, 0, srcW, srcH, 1, -srcW * y3, -srcH * y3, y3],
    ];
    for (let col = 0; col < 8; col++) {
        let pivot = col;
        for (let row = col + 1; row < 8; row++) {
            if (Math.abs(A[row]![col]!) > Math.abs(A[pivot]![col]!)) pivot = row;
        }
        if (Math.abs(A[pivot]![col]!) < 1e-9) return null;
        if (pivot !== col) {
            const tmp = A[col]!;
            A[col] = A[pivot]!;
            A[pivot] = tmp;
        }
        const div = A[col]![col]!;
        for (let j = col; j <= 8; j++) A[col]![j]! /= div;
        for (let row = 0; row < 8; row++) {
            if (row === col) continue;
            const factor = A[row]![col]!;
            if (factor === 0) continue;
            for (let j = col; j <= 8; j++) A[row]![j]! -= factor * A[col]![j]!;
        }
    }
    const h0 = A[0]![8]!;
    const h1 = A[1]![8]!;
    const h2 = A[2]![8]!;
    const h3 = A[3]![8]!;
    const h4 = A[4]![8]!;
    const h5 = A[5]![8]!;
    const h6 = A[6]![8]!;
    const h7 = A[7]![8]!;
    return `matrix3d(${h0},${h3},0,${h6},${h1},${h4},0,${h7},0,0,1,0,${h2},${h5},0,1)`;
}

interface ScryStageStyleCache {
    visible: boolean;
    left: string;
    top: string;
    width: string;
    height: string;
    transform: string;
    clipPath: string;
    zIndex: string;
    pointerEvents: string;
    opacity: string;
    borderRadius: string;
}
const scryStageStyleCache = new WeakMap<HTMLDivElement, ScryStageStyleCache>();

function applyScryStageStyle(
    stageEl: HTMLDivElement,
    width: string,
    height: string,
    transform: string,
    zIndex: string,
    pointerEvents: string,
    opacity: string,
    borderRadius: string,
    left = '0px',
    top = '0px',
    clipPath = 'none',
): void {
    let cache = scryStageStyleCache.get(stageEl);
    if (!cache) {
        cache = {
            visible: false,
            left: '',
            top: '',
            width: '',
            height: '',
            transform: '',
            clipPath: '',
            zIndex: '',
            pointerEvents: '',
            opacity: '',
            borderRadius: '',
        };
        scryStageStyleCache.set(stageEl, cache);
    }
    if (!cache.visible) {
        cache.visible = true;
        stageEl.classList.remove('hidden');
    }
    if (cache.left !== left) {
        cache.left = left;
        stageEl.style.left = left;
    }
    if (cache.top !== top) {
        cache.top = top;
        stageEl.style.top = top;
    }
    if (cache.width !== width) {
        cache.width = width;
        stageEl.style.width = width;
    }
    if (cache.height !== height) {
        cache.height = height;
        stageEl.style.height = height;
    }
    if (cache.transform !== transform) {
        cache.transform = transform;
        stageEl.style.transform = transform;
    }
    if (cache.clipPath !== clipPath) {
        cache.clipPath = clipPath;
        stageEl.style.clipPath = clipPath;
    }
    if (cache.zIndex !== zIndex) {
        cache.zIndex = zIndex;
        stageEl.style.zIndex = zIndex;
    }
    if (cache.pointerEvents !== pointerEvents) {
        cache.pointerEvents = pointerEvents;
        stageEl.style.pointerEvents = pointerEvents;
    }
    if (cache.opacity !== opacity) {
        cache.opacity = opacity;
        stageEl.style.opacity = opacity;
    }
    if (cache.borderRadius !== borderRadius) {
        cache.borderRadius = borderRadius;
        stageEl.style.borderRadius = borderRadius;
    }
}

const SCRY_STAGE_W_PX = `${SCRY_STAGE_W}px`;
const SCRY_STAGE_H_PX = `${SCRY_STAGE_H}px`;
const SCRY_OFFSCREEN_TRANSFORM = 'translate3d(-9999px, -9999px, 0)';

function parkScryStageOffscreen(stageEl: HTMLDivElement): void {
    applyScryStageStyle(
        stageEl,
        SCRY_STAGE_W_PX,
        SCRY_STAGE_H_PX,
        SCRY_OFFSCREEN_TRANSFORM,
        '8',
        'none',
        '0',
        '4px',
    );
}

const SCRY_AUDIO_FULL_DIST = 3.5;
const SCRY_AUDIO_MAX_DIST = 22.0;

const _occScreenCenter = new THREE.Vector3();
const _occRayDir = new THREE.Vector3();
const _occToPlayer = new THREE.Vector3();
const _occPlayerPos = new THREE.Vector3();
const _occNormal = new THREE.Vector3();
const _occNormalMat = new THREE.Matrix3();
let localScryOcclusionAlpha = 1.0;
const remoteScryOcclusionAlphas = new Map<string, number>();

function applyObjectOcclusionAlpha(root: THREE.Object3D, alpha: number): void {
    if (alpha <= 0.02) {
        root.visible = false;
        return;
    }
    root.visible = true;
    const isOpaque = alpha >= 0.99;
    root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
            if (!mat || !('opacity' in mat)) continue;
            const m = mat as THREE.Material & { opacity: number; transparent: boolean };
            let base = m.userData.__ltOccBase as
                | { readonly opacity: number; readonly transparent: boolean }
                | undefined;
            if (!base) {
                base = { opacity: m.opacity, transparent: m.transparent };
                m.userData.__ltOccBase = base;
            }
            if (isOpaque) {
                m.opacity = base.opacity;
                m.transparent = base.transparent;
            } else {
                m.transparent = true;
                m.opacity = base.opacity * alpha;
            }
        }
    });
}

function computeScryOcclusionTargetAlpha(
    camPos: THREE.Vector3,
    targetPos: THREE.Vector3,
): number {
    if (!wanderer.sitting || activeScryVisuals.size === 0) return 1.0;
    let minAlpha = 1.0;

    for (const vis of activeScryVisuals.values()) {
        if (!resolveScryingStateForOwner(vis.key).active) continue;
        const grp = vis.crystal.group;
        grp.updateMatrixWorld(true);
        _occScreenCenter.set(0, 1.28, 0.022).applyMatrix4(grp.matrixWorld);
        _occRayDir.copy(_occScreenCenter).sub(camPos);
        const distToScreen = _occRayDir.length();
        if (distToScreen < 0.4 || distToScreen > 16.0) continue;
        _occRayDir.divideScalar(distToScreen);

        // Only fade when looking at the front face of the Scrying Glass screen
        _occNormalMat.getNormalMatrix(grp.matrixWorld);
        _occNormal.set(0, 0, 1).applyMatrix3(_occNormalMat).normalize();
        if (_occNormal.dot(_occRayDir) > -0.1) continue;

        _occToPlayer.copy(targetPos).sub(camPos);
        const proj = _occToPlayer.dot(_occRayDir);
        // Player must lie between the camera and the screen
        if (proj <= 0.15 || proj >= distToScreen - 0.12) continue;

        const perpSq = Math.max(0, _occToPlayer.lengthSq() - proj * proj);
        const perpDist = Math.sqrt(perpSq);
        // <= 0.42m from line of sight (straight head-on) -> 0.0 (100% transparent); >= 1.20m -> 1.0
        const t = THREE.MathUtils.clamp((perpDist - 0.42) / (1.2 - 0.42), 0, 1);
        const smooth = t * t * (3 - 2 * t);
        if (smooth < minAlpha) minAlpha = smooth;
    }
    return minAlpha;
}

const _occSeenIds = new Set<string>();
const _scrySessionVisuals = new Map<string, ActiveScryPropVisual | undefined>();
const _scrySessionDists = new Map<string, number>();

function updateSeatedScryOcclusion(cam: THREE.Camera, dt: number): void {
    const canOcclude = wanderer.sitting && activeScryVisuals.size > 0;
    if (!canOcclude && localScryOcclusionAlpha >= 0.999 && remoteScryOcclusionAlphas.size === 0) {
        return;
    }

    const lerpFactor = Math.min(1, dt * 11);

    // 1. Local seated wanderer
    let targetLocal = 1.0;
    if (canOcclude) {
        _occPlayerPos.set(wanderer.position.x, wanderer.position.y + 0.72, wanderer.position.z);
        targetLocal = computeScryOcclusionTargetAlpha(cam.position, _occPlayerPos);
    }
    const nextLocal = THREE.MathUtils.lerp(localScryOcclusionAlpha, targetLocal, lerpFactor);
    const snappedLocal = nextLocal < 0.015 ? 0 : nextLocal > 0.992 ? 1 : nextLocal;
    if (Math.abs(snappedLocal - localScryOcclusionAlpha) > 0.002) {
        localScryOcclusionAlpha = snappedLocal;
        applyObjectOcclusionAlpha(wanderer.group, localScryOcclusionAlpha);
    }

    // 2. Remote players in the same zone who may also block the video while you sit
    if (!canOcclude && remoteScryOcclusionAlphas.size === 0) return;

    const curZoneId = zoneManager.getCurrent()?.id;
    _occSeenIds.clear();
    if (remoteWanderers.getPlayerCount() > 0) {
        for (const entry of remoteWanderers.values()) {
            if (entry.zoneId !== curZoneId) continue;
            const uid = entry.userId;
            if (!canOcclude && !remoteScryOcclusionAlphas.has(uid)) continue;
            _occSeenIds.add(uid);
            let targetRemote = 1.0;
            if (canOcclude) {
                _occPlayerPos.set(entry.currentPos.x, entry.currentPos.y + 0.72, entry.currentPos.z);
                targetRemote = computeScryOcclusionTargetAlpha(cam.position, _occPlayerPos);
            }
            const prev = remoteScryOcclusionAlphas.get(uid) ?? 1.0;
            const next = THREE.MathUtils.lerp(prev, targetRemote, lerpFactor);
            const snapped = next < 0.015 ? 0 : next > 0.992 ? 1 : next;
            if (Math.abs(snapped - prev) > 0.002) {
                if (snapped >= 0.999 && !canOcclude) {
                    remoteScryOcclusionAlphas.delete(uid);
                } else {
                    remoteScryOcclusionAlphas.set(uid, snapped);
                }
                applyObjectOcclusionAlpha(entry.rig.root, snapped);
            } else if (snapped >= 0.999 && !canOcclude) {
                remoteScryOcclusionAlphas.delete(uid);
            }
        }
    }
    if (remoteScryOcclusionAlphas.size > 0) {
        for (const uid of remoteScryOcclusionAlphas.keys()) {
            if (!_occSeenIds.has(uid)) remoteScryOcclusionAlphas.delete(uid);
        }
    }
}

let scryDuckGain = 1;

function updateScryingYoutubeOverlay(cam: THREE.Camera, dt = 0.016): void {
    syncScryFullscreenHudButton();
    if (!youtubeWatch) return;
    const sessions = youtubeWatch.getAllSessions();
    if (sessions.length === 0) return;

    const someoneSpeaking = voiceChat?.hasActiveSpeaker() ?? false;
    const targetDuck = someoneSpeaking ? Math.max(0, 1 - mix.scryDuck) : 1;
    const duckSpeed = targetDuck < scryDuckGain ? 9 : 2.2;
    scryDuckGain = THREE.MathUtils.lerp(scryDuckGain, targetDuck, Math.min(1, dt * duckSpeed));
    if (targetDuck <= 0.005 && scryDuckGain < 0.02) scryDuckGain = 0;
    else if (targetDuck >= 0.995 && scryDuckGain > 0.985) scryDuckGain = 1;

    const modalOpen = isScryingOpen();
    const localKey = getLocalScryOwnerKey();
    const modalOwnerId = activeScryingTargetOwnerId ?? localKey;
    const screenActive = screenShare?.isActive() ?? false;

    // Precompute distances to every active session's placed crystal in this zone for spatial audio
    _scrySessionVisuals.clear();
    _scrySessionDists.clear();
    let minAudibleDist = Infinity;

    for (const session of sessions) {
        const isOwn = session.isLocal || session.ownerId === localKey || session.ownerId === 'local';
        const vis =
            activeScryVisuals.get(session.ownerId) ??
            (isOwn ? activeScryVisuals.get(localKey) ?? activeScryVisuals.get('local') : undefined);
        _scrySessionVisuals.set(session.ownerId, vis);
        if (vis) {
            const d = Math.hypot(
                wanderer.position.x - vis.crystal.group.position.x,
                wanderer.position.z - vis.crystal.group.position.z,
            );
            _scrySessionDists.set(session.ownerId, d);
            if (d < minAudibleDist) minAudibleDist = d;
        }
    }

    let modalRect: { left: number; top: number; width: number; height: number } | null = null;
    let modalClipTop = 0;
    let modalClipBottom = 0;
    let modalScrolledOut = false;
    if (modalOpen && elScryingYoutubeWrap) {
        if (scryWrapRectDirty || !cachedScryWrapRect || cachedScryWrapRect.width <= 4) {
            const r = elScryingYoutubeWrap.getBoundingClientRect();
            cachedScryWrapRect = {
                left: r.left,
                top: r.top,
                width: r.width,
                height: r.height,
            };
            if (r.width > 4 && r.height > 4) {
                scryWrapRectDirty = false;
            }
        }
        modalRect = cachedScryWrapRect;
        if (modalRect && elScryingModal) {
            const mRect = elScryingModal.getBoundingClientRect();
            const vBottom = modalRect.top + modalRect.height;
            if (vBottom <= mRect.top + 2 || modalRect.top >= mRect.bottom - 2) {
                modalScrolledOut = true;
            } else {
                modalClipTop = Math.max(0, Math.round(mRect.top - modalRect.top));
                modalClipBottom = Math.max(0, Math.round(vBottom - mRect.bottom));
            }
        }
    }
    const vw = viewportWidth;
    const vh = viewportHeight;
    const blockingModal = hasBlockingModalOpen();

    for (const session of sessions) {
        const stageEl = session.stageEl;

        const isOwn = session.isLocal || session.ownerId === localKey || session.ownerId === 'local';
        const isModalTarget =
            modalOpen &&
            !screenActive &&
            (session.ownerId === modalOwnerId ||
                (isOwn && (modalOwnerId === localKey || modalOwnerId === 'local')));

        // 1. Proximity + focus-based volume mixing
        let volume01 = 0;
        if (modalOpen) {
            volume01 = isModalTarget ? 1.0 : 0.0;
        } else {
            const dist = _scrySessionDists.get(session.ownerId);
            if (dist !== undefined) {
                if (dist <= SCRY_AUDIO_FULL_DIST) {
                    volume01 = 1.0;
                } else if (dist < SCRY_AUDIO_MAX_DIST) {
                    const t = (dist - SCRY_AUDIO_FULL_DIST) / (SCRY_AUDIO_MAX_DIST - SCRY_AUDIO_FULL_DIST);
                    volume01 = Math.pow(1 - t, 1.6);
                } else {
                    volume01 = 0.0;
                }
                // Gently prioritize whichever Scrying Glass the player is standing closest to
                if (volume01 > 0 && Number.isFinite(minAudibleDist) && dist > minAudibleDist + 0.35) {
                    const dominance = Math.max(0.16, Math.min(1, (minAudibleDist + 1.5) / (dist + 1.5)));
                    volume01 *= dominance;
                }
            } else if (isOwn && !getOwnScryProp()) {
                // Local video playing before placing a crystal anywhere stays audible
                volume01 = 0.9;
            } else {
                volume01 = 0.0;
            }
        }
        youtubeWatch.setSessionVolume(session.ownerId, volume01 * mix.scryVideo * scryDuckGain);

        // 2. Position stage: docked in modal, expanded seated viewport, or projected onto 3D Scrying Glass
        if (isModalTarget && modalRect && modalRect.width > 4 && modalRect.height > 4) {
            if (modalScrolledOut) {
                parkScryStageOffscreen(stageEl);
                continue;
            }
            const clip =
                modalClipTop > 0 || modalClipBottom > 0
                    ? `inset(${modalClipTop}px 0px ${modalClipBottom}px 0px round 11px)`
                    : 'none';
            applyScryStageStyle(
                stageEl,
                `${Math.round(modalRect.width)}px`,
                `${Math.round(modalRect.height)}px`,
                'none',
                '41',
                'auto',
                '1',
                '11px',
                `${Math.round(modalRect.left)}px`,
                `${Math.round(modalRect.top)}px`,
                clip,
            );
            continue;
        }

        const seatedExpandOwner = scryBenchExpanded && !blockingModal ? getSeatedNearbyScryOwnerId() : null;
        if (seatedExpandOwner !== null && session.ownerId === seatedExpandOwner) {
            const maxW = vw * 0.72;
            const maxH = vh * 0.72;
            const w = Math.round(Math.min(maxW, (maxH * 16) / 9));
            const h = Math.round((w * 9) / 16);
            const left = Math.round((vw - w) * 0.5);
            const top = Math.round((vh - h) * 0.5);
            applyScryStageStyle(
                stageEl,
                `${w}px`,
                `${h}px`,
                'none',
                '25',
                'auto',
                '1',
                '14px',
                `${left}px`,
                `${top}px`,
                'none',
            );
            continue;
        }

        const vis = _scrySessionVisuals.get(session.ownerId);
        if (!blockingModal && vis) {
            const grp = vis.crystal.group;
            grp.updateMatrixWorld(true);
            _scryWorldCenter.set(0, 1.28, 0.022).applyMatrix4(grp.matrixWorld);
            _scryNormalMat.getNormalMatrix(grp.matrixWorld);
            _scryWorldNormal.set(0, 0, 1).applyMatrix3(_scryNormalMat).normalize();
            _scryToCam.copy(cam.position).sub(_scryWorldCenter).normalize();

            if (_scryWorldNormal.dot(_scryToCam) > 0.05) {
                _scryCornerTL.set(-1.08, 1.89, 0.022).applyMatrix4(grp.matrixWorld).project(cam);
                _scryCornerTR.set(1.08, 1.89, 0.022).applyMatrix4(grp.matrixWorld).project(cam);
                _scryCornerBL.set(-1.08, 0.67, 0.022).applyMatrix4(grp.matrixWorld).project(cam);
                _scryCornerBR.set(1.08, 0.67, 0.022).applyMatrix4(grp.matrixWorld).project(cam);

                const allInFront =
                    _scryCornerTL.z <= 1 &&
                    _scryCornerTR.z <= 1 &&
                    _scryCornerBL.z <= 1 &&
                    _scryCornerBR.z <= 1;
                if (allInFront) {
                    const x0 = (_scryCornerTL.x * 0.5 + 0.5) * vw;
                    const y0 = (-_scryCornerTL.y * 0.5 + 0.5) * vh;
                    const x1 = (_scryCornerTR.x * 0.5 + 0.5) * vw;
                    const y1 = (-_scryCornerTR.y * 0.5 + 0.5) * vh;
                    const x2 = (_scryCornerBL.x * 0.5 + 0.5) * vw;
                    const y2 = (-_scryCornerBL.y * 0.5 + 0.5) * vh;
                    const x3 = (_scryCornerBR.x * 0.5 + 0.5) * vw;
                    const y3 = (-_scryCornerBR.y * 0.5 + 0.5) * vh;

                    const minX = Math.min(x0, x1, x2, x3);
                    const maxX = Math.max(x0, x1, x2, x3);
                    const minY = Math.min(y0, y1, y2, y3);
                    const maxY = Math.max(y0, y1, y2, y3);
                    const onScreen = maxX > 0 && minX < vw && maxY > 0 && minY < vh;
                    const spanW = Math.hypot(x1 - x0, y1 - y0);

                    if (onScreen && spanW >= 18) {
                        const mat3d = solveHomographyMatrix3d(
                            SCRY_STAGE_W,
                            SCRY_STAGE_H,
                            x0,
                            y0,
                            x1,
                            y1,
                            x2,
                            y2,
                            x3,
                            y3,
                        );
                        if (mat3d) {
                            applyScryStageStyle(
                                stageEl,
                                SCRY_STAGE_W_PX,
                                SCRY_STAGE_H_PX,
                                mat3d,
                                '8',
                                'none',
                                '1',
                                '4px',
                            );
                            continue;
                        }
                    }
                }
            }
        }

        parkScryStageOffscreen(stageEl);
    }
}

function syncCustomizeProps(): void {
    const ownProp = getOwnScryProp();
    const ownTree = getOwnChristmasTree();
    const ownBench = getOwnDoubleBench();
    const curZoneId = zoneManager.getCurrent()?.id ?? null;
    let placedPaperBoatsInZone = 0;
    if (curZoneId) {
        const localKey = getLocalScryOwnerKey();
        for (const b of roomPaperBoats.values()) {
            if (b.zoneId === curZoneId && (b.ownerUserId === localKey || b.ownerUserId === 'local')) {
                placedPaperBoatsInZone++;
            }
        }
    }
    customizeDrawer.syncProps({
        ownsScryCrystal: unlockedItems.has(SCRYING_CRYSTAL_ITEM_ID),
        placedZoneLabel: ownProp ? getZoneDisplayName(ownProp.zoneId) : null,
        isInCurrentZone: Boolean(ownProp && curZoneId && ownProp.zoneId === curZoneId),
        paperBoatCount,
        placedPaperBoatsInZone,
        ownsPocketConsole: pocketConsoleUnlocked,
        ownsChristmasTree: unlockedItems.has(CHRISTMAS_TREE_ITEM_ID),
        christmasTreeZoneLabel: ownTree ? getZoneDisplayName(ownTree.zoneId) : null,
        christmasTreeInCurrentZone: Boolean(ownTree && curZoneId && ownTree.zoneId === curZoneId),
        ownsDoubleBench: unlockedItems.has(DOUBLE_BENCH_ITEM_ID),
        doubleBenchZoneLabel: ownBench ? getZoneDisplayName(ownBench.zoneId) : null,
        doubleBenchInCurrentZone: Boolean(ownBench && curZoneId && ownBench.zoneId === curZoneId),
    });
}

// Player-placed Cedar Double Benches (two wanderers can sit side by side)
const roomDoubleBenches = new Map<string, RoomDoubleBench>();
interface ActiveDoubleBenchVisual {
    readonly key: string;
    readonly interactId: string;
    readonly bench: DoubleBenchProp;
    readonly data: RoomDoubleBench;
}
const activeDoubleBenchVisuals = new Map<string, ActiveDoubleBenchVisual>();

const getOwnDoubleBench = (): RoomDoubleBench | null => {
    const localKey = getLocalScryOwnerKey();
    return roomDoubleBenches.get(localKey) ?? roomDoubleBenches.get('local') ?? null;
};

function unmountDoubleBenchVisual(key: string): void {
    const vis = activeDoubleBenchVisuals.get(key);
    if (!vis) return;
    interactables.remove(vis.interactId);
    scene.remove(vis.bench.group);
    vis.bench.dispose();
    activeDoubleBenchVisuals.delete(key);
}

function clearActiveDoubleBenchVisuals(): void {
    for (const key of [...activeDoubleBenchVisuals.keys()]) {
        unmountDoubleBenchVisual(key);
    }
}

function findDoubleBenchOccupant(
    seat: { readonly x: number; readonly z: number },
    zoneId: string,
): string | null {
    for (const uid of remoteWanderers.getAllPlayerIds()) {
        const p = remoteWanderers.getPlayer(uid);
        if (!p || p.zoneId !== zoneId) continue;
        const d = Math.hypot(p.currentPos.x - seat.x, p.currentPos.z - seat.z);
        if (d < 0.58) return p.displayName || 'a friend';
    }
    return null;
}

function syncSceneDoubleBenchesForZone(zone: ZoneInstance | null | undefined): void {
    clearActiveDoubleBenchVisuals();
    if (!zone) return;
    const localKey = getLocalScryOwnerKey();
    for (const [key, data] of roomDoubleBenches.entries()) {
        if (data.zoneId !== zone.id) continue;
        const bench = new DoubleBenchProp();
        bench.group.position.set(data.x, data.y, data.z);
        bench.group.rotation.y = data.yaw;
        applyFogClearingToObject(bench.group, 0.48);
        scene.add(bench.group);

        const interactId = `placed_double_bench_${key}`;
        const isOwn = key === localKey || key === 'local';
        interactables.add({
            id: interactId,
            x: data.x,
            z: data.z,
            radius: 2.3,
            cooldown: 0.5,
            getLabel: () => {
                if (wanderer.sitting) return 'Stand up';
                const seat0 = bench.getSeatWorldTransform(0);
                const seat1 = bench.getSeatWorldTransform(1);
                const occ0 = findDoubleBenchOccupant(seat0, zone.id);
                const occ1 = findDoubleBenchOccupant(seat1, zone.id);
                if (occ0 && occ1) return 'Bench Full';
                if (occ0 || occ1) return `Sit beside ${occ0 ?? occ1}`;
                return isOwn ? 'Sit on Double Bench' : `Sit on ${data.ownerName}'s Bench`;
            },
            action: () => {
                if (wanderer.sitting) {
                    wanderer.standUp();
                    return;
                }
                const seat0 = bench.getSeatWorldTransform(0);
                const seat1 = bench.getSeatWorldTransform(1);
                const occ0 = findDoubleBenchOccupant(seat0, zone.id);
                const occ1 = findDoubleBenchOccupant(seat1, zone.id);
                if (occ0 && occ1) {
                    hud.showToast('Both seats on this bench are currently taken');
                    return;
                }
                let chosen = seat0;
                if (occ0 && !occ1) {
                    chosen = seat1;
                } else if (!occ0 && occ1) {
                    chosen = seat0;
                } else {
                    const d0 = Math.hypot(wanderer.position.x - seat0.x, wanderer.position.z - seat0.z);
                    const d1 = Math.hypot(wanderer.position.x - seat1.x, wanderer.position.z - seat1.z);
                    chosen = d1 < d0 ? seat1 : seat0;
                }
                wanderer.toggleSit({
                    x: chosen.x,
                    y: chosen.y,
                    z: chosen.z,
                    facing: chosen.facing,
                    onPier: false,
                });
            },
        });

        activeDoubleBenchVisuals.set(key, {
            key,
            interactId,
            bench,
            data,
        });
    }
}

function placeOwnDoubleBench(override?: PropPlacementPose): boolean {
    if (!unlockedItems.has(DOUBLE_BENCH_ITEM_ID)) {
        hud.showToast('Unlock Cedar Double Bench at the Sunken Valley Shrine (30 Starlight)');
        return false;
    }
    const zone = zoneManager.getCurrent();
    if (!zone) return false;
    const distAhead = 2.05;
    let px = override ? override.x : wanderer.position.x + Math.sin(wanderer.facing) * distAhead;
    let pz = override ? override.z : wanderer.position.z + Math.cos(wanderer.facing) * distAhead;
    const limit = zone.worldSize * 0.46;
    px = Math.max(-limit, Math.min(limit, px));
    pz = Math.max(-limit, Math.min(limit, pz));
    const groundY = zone.navigation.getSurfaceHeight(px, pz, false, wanderer.position.y);
    const py = override ? override.y : Math.max(groundY, tide.currentY + 0.02);
    const yaw = override ? override.yaw : wanderer.facing + Math.PI;
    const localKey = getLocalScryOwnerKey();
    const benchData: RoomDoubleBench = {
        ownerUserId: localKey,
        ownerName: activeProfile?.displayName ?? 'You',
        zoneId: zone.id,
        x: px,
        y: py,
        z: pz,
        yaw,
    };
    roomDoubleBenches.delete('local');
    roomDoubleBenches.set(localKey, benchData);
    roomClient.sendDoubleBenchPlace({
        zoneId: benchData.zoneId,
        x: benchData.x,
        y: benchData.y,
        z: benchData.z,
        yaw: benchData.yaw,
    });
    closeAllDrawers();
    syncSceneDoubleBenchesForZone(zone);
    syncCustomizeProps();
    audio.init();
    audio.playWindChime(0.22, 2, px, pz);
    hud.showToast('Placed Cedar Double Bench — two wanderers can sit together');
    return true;
}

function removeOwnDoubleBench(silent = false): void {
    const localKey = getLocalScryOwnerKey();
    const existed = roomDoubleBenches.delete(localKey) || roomDoubleBenches.delete('local');
    if (!existed) return;
    roomClient.sendDoubleBenchRemove();
    syncSceneDoubleBenchesForZone(zoneManager.getCurrent());
    syncCustomizeProps();
    if (!silent) {
        audio.init();
        audio.playWindChime(0.16, 1);
        hud.showToast('Picked up your Cedar Double Bench');
    }
}

// Player-placed Decoratable Christmas Trees (everyone sees; owner & Friends can decorate)
const roomChristmasTrees = new Map<string, RoomChristmasTree>();
if (saveData.localChristmasTree && typeof saveData.localChristmasTree.zoneId === 'string') {
    roomChristmasTrees.set(saveData.localChristmasTree.ownerUserId || 'local', saveData.localChristmasTree);
}
const activeChristmasTreeVisuals = new Map<
    string,
    {
        readonly ownerUserId: string;
        readonly interactId: string;
        readonly prop: ChristmasTreeProp;
        data: RoomChristmasTree;
    }
>();

const getOwnChristmasTree = (): RoomChristmasTree | null => {
    const localKey = getLocalScryOwnerKey();
    return roomChristmasTrees.get(localKey) ?? roomChristmasTrees.get('local') ?? null;
};

const canDecorateChristmasTree = (tree: RoomChristmasTree): boolean => {
    const localKey = getLocalScryOwnerKey();
    if (tree.ownerUserId === localKey || tree.ownerUserId === 'local') return true;
    return friendUnlocksMap.has(tree.ownerUserId);
};

let treeDecoratorModal: TreeDecoratorModal | null = null;
let treeDecoratorLoadPromise: Promise<TreeDecoratorModal> | null = null;
let treeDecoratorOpenSeq = 0;
const ensureTreeDecoratorModal = (): Promise<TreeDecoratorModal> => {
    if (treeDecoratorModal) return Promise.resolve(treeDecoratorModal);
    if (treeDecoratorLoadPromise) return treeDecoratorLoadPromise;
    treeDecoratorLoadPromise = import('./ui/TreeDecoratorModal')
        .then(({ TreeDecoratorModal: ModalCtor }) => {
            if (!treeDecoratorModal) {
                treeDecoratorModal = new ModalCtor({
                    onClose: () => {
                        syncInterfaceChrome();
                    },
                    onPlaceOrnament: (ownerUserId, slotIndex, ornamentId) => {
                        applyTreeDecoration(ownerUserId, { slotIndex, ornamentId });
                    },
                    onSelectLights: (ownerUserId, lightsStyle) => {
                        applyTreeDecoration(ownerUserId, { lightsStyle });
                    },
                    onSelectTopper: (ownerUserId, topperId) => {
                        applyTreeDecoration(ownerUserId, { topperId });
                    },
                    onPackUpTree: () => {
                        removeOwnChristmasTree(false);
                    },
                });
            }
            return treeDecoratorModal;
        })
        .catch((err) => {
            treeDecoratorLoadPromise = null;
            throw err;
        });
    return treeDecoratorLoadPromise;
};

function openTreeDecoratorFor(tree: RoomChristmasTree): void {
    if (!canDecorateChristmasTree(tree)) {
        hud.showToast(`Only ${tree.ownerName} and their friends can decorate this tree`);
        return;
    }
    closeAllDrawers();
    wanderer.clearPath();
    joystick.reset();
    const localKey = getLocalScryOwnerKey();
    const isOwner = tree.ownerUserId === localKey || tree.ownerUserId === 'local';
    const seq = ++treeDecoratorOpenSeq;
    const showModal = (modal: TreeDecoratorModal): void => {
        if (seq !== treeDecoratorOpenSeq) return;
        const latest = roomChristmasTrees.get(tree.ownerUserId) ?? tree;
        modal.open(latest, isOwner, unlockedMoments);
        syncInterfaceChrome();
    };
    if (treeDecoratorModal) {
        showModal(treeDecoratorModal);
    } else {
        void ensureTreeDecoratorModal()
            .then(showModal)
            .catch(() => { });
    }
}

function unmountChristmasTreeVisual(ownerUserId: string): void {
    const existing = activeChristmasTreeVisuals.get(ownerUserId);
    if (!existing) return;
    scene.remove(existing.prop.group);
    existing.prop.dispose();
    interactables.remove(existing.interactId);
    activeChristmasTreeVisuals.delete(ownerUserId);
}

function syncSceneChristmasTreesForZone(zone: ZoneInstance | null): void {
    const zoneId = zone?.id ?? null;
    for (const [ownerId, vis] of activeChristmasTreeVisuals.entries()) {
        const latest = roomChristmasTrees.get(ownerId);
        if (!latest || latest.zoneId !== zoneId) {
            unmountChristmasTreeVisual(ownerId);
        } else {
            vis.data = latest;
            vis.prop.group.position.set(latest.x, latest.y, latest.z);
            vis.prop.group.rotation.y = latest.yaw;
            vis.prop.setDecorationState({
                topperId: latest.topperId,
                lightsStyle: latest.lightsStyle,
                ornaments: latest.ornaments.map((o) => ({
                    slotIndex: o.slotIndex,
                    ornamentId: o.ornamentId,
                })),
            });
        }
    }
    if (!zone) return;
    for (const [ownerId, tree] of roomChristmasTrees.entries()) {
        if (tree.zoneId !== zone.id || activeChristmasTreeVisuals.has(ownerId)) continue;
        const prop = new ChristmasTreeProp(
            {
                topperId: tree.topperId,
                lightsStyle: tree.lightsStyle,
                ornaments: tree.ornaments.map((o) => ({
                    slotIndex: o.slotIndex,
                    ornamentId: o.ornamentId,
                })),
            },
            { useOwnLight: false },
        );
        prop.group.position.set(tree.x, tree.y, tree.z);
        prop.group.rotation.y = tree.yaw;
        applyFogClearingToObject(prop.group, 0.42);
        scene.add(prop.group);
        const interactId = `xmas_tree_${ownerId}`;
        interactables.add({
            id: interactId,
            x: tree.x,
            z: tree.z,
            radius: 2.35,
            isAvailable: () => {
                const latest = roomChristmasTrees.get(ownerId);
                return Boolean(latest && canDecorateChristmasTree(latest));
            },
            getLabel: () => 'Decorate Tree',
            action: () => {
                const latest = roomChristmasTrees.get(ownerId);
                if (latest) openTreeDecoratorFor(latest);
            },
        });
        activeChristmasTreeVisuals.set(ownerId, {
            ownerUserId: ownerId,
            interactId,
            prop,
            data: tree,
        });
    }
}

function placeOwnChristmasTree(override?: PropPlacementPose): void {
    if (!unlockedItems.has(CHRISTMAS_TREE_ITEM_ID)) return;
    const zone = zoneManager.getCurrent();
    if (!zone) return;
    const distAhead = 2.2;
    let px = override ? override.x : wanderer.position.x + Math.sin(wanderer.facing) * distAhead;
    let pz = override ? override.z : wanderer.position.z + Math.cos(wanderer.facing) * distAhead;
    const limit = zone.worldSize * 0.46;
    px = Math.max(-limit, Math.min(limit, px));
    pz = Math.max(-limit, Math.min(limit, pz));
    const py = override ? override.y : zone.navigation.getSurfaceHeight(px, pz, false, wanderer.position.y);
    const yaw = override ? override.yaw : wanderer.facing + Math.PI;
    const localKey = getLocalScryOwnerKey();
    const prev = getOwnChristmasTree();
    if (prev && prev.ownerUserId !== localKey) {
        roomChristmasTrees.delete(prev.ownerUserId);
        unmountChristmasTreeVisual(prev.ownerUserId);
    }
    const nextTree: RoomChristmasTree = {
        ownerUserId: localKey,
        ownerName: activeProfile?.displayName ?? 'You',
        zoneId: zone.id,
        x: px,
        y: py,
        z: pz,
        yaw,
        topperId: prev?.topperId ?? 'goldStar',
        lightsStyle: prev?.lightsStyle ?? 'warm',
        ornaments: prev?.ornaments ?? [],
        updatedAt: Date.now(),
    };
    roomChristmasTrees.set(localKey, nextTree);
    saveData.localChristmasTree = nextTree;
    persist();
    roomClient.sendChristmasTreePlace({
        zoneId: nextTree.zoneId,
        x: nextTree.x,
        y: nextTree.y,
        z: nextTree.z,
        yaw: nextTree.yaw,
        topperId: nextTree.topperId,
        lightsStyle: nextTree.lightsStyle,
        ornaments: nextTree.ornaments,
    });
    closeAllDrawers();
    syncSceneChristmasTreesForZone(zone);
    syncCustomizeProps();
    sparkBursts.spawn(px, py + 1.4, pz, 0xffe4a8);
    audio.playOrnamentClink(px, pz);
    hud.showToast('Christmas Tree placed — friends can decorate it with you');
}

function removeOwnChristmasTree(silent: boolean): void {
    const own = getOwnChristmasTree();
    if (!own) return;
    roomChristmasTrees.delete(own.ownerUserId);
    unmountChristmasTreeVisual(own.ownerUserId);
    saveData.localChristmasTree = null;
    persist();
    roomClient.sendChristmasTreeRemove();
    if (treeDecoratorModal?.getActiveOwnerId() === own.ownerUserId) {
        treeDecoratorModal.close();
    }
    syncCustomizeProps();
    if (!silent) {
        audio.playWindChime(0.16, 1);
        hud.showToast('Packed up your Christmas Tree');
    }
}

function applyTreeDecoration(
    ownerUserId: string,
    patch: {
        readonly slotIndex?: number;
        readonly ornamentId?: TreeOrnamentId | null;
        readonly topperId?: TreeTopperId;
        readonly lightsStyle?: TreeLightsStyle;
    },
): void {
    const existing = roomChristmasTrees.get(ownerUserId);
    if (!existing || !canDecorateChristmasTree(existing)) return;
    const localKey = getLocalScryOwnerKey();
    const localName = activeProfile?.displayName ?? 'You';

    let nextOrnaments = [...existing.ornaments];
    if (typeof patch.slotIndex === 'number') {
        nextOrnaments = nextOrnaments.filter((o) => o.slotIndex !== patch.slotIndex);
        if (patch.ornamentId) {
            nextOrnaments.push({
                slotIndex: patch.slotIndex,
                ornamentId: patch.ornamentId,
                placedByUserId: localKey,
                placedByName: localName,
            });
        }
    }
    const updated: RoomChristmasTree = {
        ...existing,
        topperId: patch.topperId ?? existing.topperId,
        lightsStyle: patch.lightsStyle ?? existing.lightsStyle,
        ornaments: nextOrnaments,
        updatedAt: Date.now(),
    };
    roomChristmasTrees.set(ownerUserId, updated);
    if (ownerUserId === localKey || ownerUserId === 'local') {
        saveData.localChristmasTree = updated;
        persist();
    }
    roomClient.sendChristmasTreeDecorate({
        ownerUserId,
        ...patch,
    });
    syncSceneChristmasTreesForZone(zoneManager.getCurrent());
    const vis = activeChristmasTreeVisuals.get(ownerUserId);
    if (vis && typeof patch.slotIndex === 'number') {
        vis.prop.triggerSlotSparkle(patch.slotIndex);
    }
    audio.init();
    audio.playOrnamentClink(updated.x, updated.z);
    treeDecoratorModal?.syncTree(updated, unlockedMoments);
}

// Player-placed Paper Boats (room-synced, friends-only, 24-hour expiration)
const PAPER_BOAT_TTL_MS = 24 * 60 * 60 * 1000;
const roomPaperBoats = new Map<string, RoomPaperBoat>();
let lastPaperBoatExpiryCheckAt = 0;
const activePaperBoatVisuals = new Map<
    string,
    {
        readonly id: string;
        readonly interactId: string;
        readonly boat: PaperBoat;
        readonly data: RoomPaperBoat;
    }
>();

function isPaperBoatExpired(boat: RoomPaperBoat, nowMs = Date.now() + serverClockOffsetMs): boolean {
    return !Number.isFinite(boat.createdAt) || nowMs - boat.createdAt >= PAPER_BOAT_TTL_MS;
}

function pruneExpiredRoomPaperBoats(nowMs = Date.now() + serverClockOffsetMs): boolean {
    let removed = false;
    for (const [id, boat] of [...roomPaperBoats.entries()]) {
        if (isPaperBoatExpired(boat, nowMs)) {
            roomPaperBoats.delete(id);
            removed = true;
        }
    }
    return removed;
}

function canSeeRoomPaperBoat(boat: RoomPaperBoat, nowMs = Date.now() + serverClockOffsetMs): boolean {
    if (isPaperBoatExpired(boat, nowMs)) return false;
    const localKey = getLocalScryOwnerKey();
    if (boat.ownerUserId === localKey || boat.ownerUserId === 'local') return true;
    return isFriendWith(boat.ownerUserId);
}

function unmountPaperBoatVisual(id: string): void {
    const vis = activePaperBoatVisuals.get(id);
    if (!vis) return;
    interactables.remove(vis.interactId);
    scene.remove(vis.boat.group);
    vis.boat.dispose();
    activePaperBoatVisuals.delete(id);
}

function clearActivePaperBoatVisuals(): void {
    for (const id of [...activePaperBoatVisuals.keys()]) {
        unmountPaperBoatVisual(id);
    }
}

function openPaperBoatReadModal(opts: {
    readonly title: string;
    readonly meta: string;
    readonly message: string;
    readonly ownBoatId?: string | null;
}): void {
    audio.init();
    audio.playWindChime(0.22, 2);
    closeAllDrawers();
    if (elPaperBoatReadTitle) elPaperBoatReadTitle.textContent = opts.title;
    if (elPaperBoatReadMeta) elPaperBoatReadMeta.textContent = opts.meta;
    if (elPaperBoatReadMessage) {
        elPaperBoatReadMessage.textContent =
            opts.message.trim() || 'A quiet paper boat drifting gently on the tide.';
    }
    activeReadBoatId = opts.ownBoatId ?? null;
    btnPickupPaperBoat?.classList.toggle('hidden', !activeReadBoatId);
    setPaperBoatReadOpen(true);
    syncInterfaceChrome();
    hud.revealMobileHud();
    document.getElementById('btn-done-paper-boat-read')?.focus();
}

function openSpecialBoatAndStartMusic(boat: {
    readonly id: string;
    readonly message: string;
    readonly specialOnly: boolean;
    readonly x: number;
    readonly z: number;
}): void {
    const zone = zoneManager.getCurrent();
    const zoneId = zone?.id ?? 'terraceMeadow';

    // Set music to 100% and start persistent special music on first boat interaction
    if (!specialMusic.isPlaying() || readSpecialBoats.size === 0) {
        audioEnabled = true;
        audio.init();
        audio.setEnabled(true);
        mix.music = 1.0;
        audio.setMix({ music: 1.0 });
        settingsDrawer.syncMix(mix);
        syncHudWeather();
        specialMusic.syncAudioSettings(true, 1.0);
        specialMusic.triggerFromFirstBoat();
    }

    const boatKey = makeSpecialBoatKey(zoneId, boat.id);
    const stop =
        SPECIAL_BOAT_STOPS.find((s) => s.key === boatKey) ??
        SPECIAL_BOAT_STOPS.find((s) => s.zoneId === zoneId);
    const resolvedMessage = (boat.message || stop?.defaultMessage || '').trim();
    if (resolvedMessage) {
        specialBoatMessages[boatKey] = resolvedMessage;
    }

    const wasRead = readSpecialBoats.has(boatKey);
    if (!wasRead) {
        readSpecialBoats.add(boatKey);
        sparkBursts.spawn(boat.x, tide.currentY + 0.35, boat.z, 0xffe4a8);
    }
    const total = SPECIAL_BOAT_STOPS.length;
    const readCount = SPECIAL_BOAT_STOPS.filter((s) => readSpecialBoats.has(s.key)).length;
    const justCompleted = !wasRead && total > 0 && readCount >= total;

    if (justCompleted) {
        specialBoatQuestCompleted = true;
        specialBoatStarted = false;
        boatsStillVisibleUntilZoneChange = true;
        const archiveEntry: InboxCategoryEntry = {
            id: 'gianne818_trace_steps',
            category: 'Trace Back Your Steps',
            sender: 'Gianne818',
            subtitle: 'Paper boat memories gathered across the tides',
            replayQuestId: 'trace_steps_paper_boats',
            receivedAt: Date.now(),
            unread: true,
            notes: SPECIAL_BOAT_STOPS.map((s) => ({
                id: s.key,
                title: s.label,
                message: specialBoatMessages[s.key] || s.defaultMessage,
            })),
        };
        inboxCategories = [
            archiveEntry,
            ...inboxCategories.filter((c) => c.id !== archiveEntry.id),
        ];
        syncInboxUi();
    }

    if (!wasRead) {
        persist();
        refreshQuest();
    }

    const zoneLabel = stop?.label ?? getZoneDisplayName(zoneId);
    openPaperBoatReadModal({
        title: 'A Drifting Memory',
        meta: `${zoneLabel} · ${readCount} / ${total}`,
        message: resolvedMessage,
    });
    if (justCompleted) {
        hud.showToast(
            'All notes saved to Settings › Inbox under Gianne818',
            { priority: 'high' },
        );
    }
}

function handleZonePaperBoatInteract(boat: {
    readonly id: string;
    readonly message: string;
    readonly specialOnly: boolean;
    readonly x: number;
    readonly z: number;
}): void {
    const zone = zoneManager.getCurrent();
    const zoneId = zone?.id ?? 'terraceMeadow';

    if (boat.specialOnly && areSpecialBoatsVisible()) {
        openSpecialBoatAndStartMusic(boat);
        return;
    }

    openPaperBoatReadModal({
        title: 'Paper Boat',
        meta: getZoneDisplayName(zoneId),
        message: boat.message,
    });
}

function syncScenePaperBoatsForZone(
    zone: ZoneInstance | null | undefined,
    animateBoatId?: string,
): void {
    clearActivePaperBoatVisuals();
    const nowMs = Date.now() + serverClockOffsetMs;
    pruneExpiredRoomPaperBoats(nowMs);
    if (!zone) return;
    const localKey = getLocalScryOwnerKey();
    for (const boatData of roomPaperBoats.values()) {
        if (boatData.zoneId !== zone.id) continue;
        if (!canSeeRoomPaperBoat(boatData, nowMs)) continue;
        const boat = new PaperBoat({ variant: boatData.variant, special: false });
        boat.group.position.set(boatData.x, boatData.y, boatData.z);
        boat.group.rotation.y = boatData.yaw;
        boat.group.userData.baseY = boatData.y;
        applyFogClearingToObject(boat.group, 0.55);
        if (animateBoatId && boatData.id === animateBoatId) {
            boat.playPlaceAnimation();
        }
        scene.add(boat.group);

        const interactId = `placed_user_boat_${boatData.id}`;
        const isOwn = boatData.ownerUserId === localKey || boatData.ownerUserId === 'local';
        interactables.add({
            id: interactId,
            x: boatData.x,
            z: boatData.z,
            radius: 2.65,
            getLabel: () =>
                isOwn ? 'Read Your Paper Boat' : `Read ${boatData.ownerName}'s Paper Boat`,
            action: () => {
                const remainingMs = Math.max(
                    0,
                    PAPER_BOAT_TTL_MS - (Date.now() + serverClockOffsetMs - boatData.createdAt),
                );
                const remainingHrs = Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000)));
                openPaperBoatReadModal({
                    title: isOwn ? 'Your Paper Boat' : `${boatData.ownerName}'s Paper Boat`,
                    meta: `Friends Only · ${getZoneDisplayName(boatData.zoneId)} · ${remainingHrs}h left`,
                    message: boatData.message,
                    ownBoatId: isOwn ? boatData.id : null,
                });
            },
        });
        activePaperBoatVisuals.set(boatData.id, {
            id: boatData.id,
            interactId,
            boat,
            data: boatData,
        });
    }
}

function openPaperBoatComposeModal(): void {
    if (paperBoatCount <= 0) {
        hud.showToast('Purchase a Paper Boat at any Shrine for 1 Starlight first');
        return;
    }
    closeAllDrawers();
    if (elPaperBoatComposeSubtitle) {
        elPaperBoatComposeSubtitle.textContent = `${paperBoatCount} ready · Up to 200 characters`;
    }
    if (elPaperBoatComposeInput) {
        elPaperBoatComposeInput.value = '';
    }
    if (elPaperBoatCharCount) elPaperBoatCharCount.textContent = '0 / 200';
    setPaperBoatComposeOpen(true);
    syncInterfaceChrome();
    hud.revealMobileHud();
    elPaperBoatComposeInput?.focus();
}

function placePaperBoatWithMessage(
    rawMessage: string,
    variant: PaperBoatVariant,
    override?: PropPlacementPose,
): boolean {
    if (paperBoatCount <= 0) {
        hud.showToast('No Paper Boats left — purchase more at a Shrine for 1 Starlight');
        return false;
    }
    const zone = zoneManager.getCurrent();
    if (!zone) return false;
    const message = rawMessage.trim().slice(0, 200);
    if (!message) {
        hud.showToast('Write a short message before setting the boat afloat');
        elPaperBoatComposeInput?.focus();
        return false;
    }

    const distAhead = 1.85;
    let px = override ? override.x : wanderer.position.x + Math.sin(wanderer.facing) * distAhead;
    let pz = override ? override.z : wanderer.position.z + Math.cos(wanderer.facing) * distAhead;
    const limit = zone.worldSize * 0.48;
    px = Math.max(-limit, Math.min(limit, px));
    pz = Math.max(-limit, Math.min(limit, pz));
    const groundY = zone.navigation.getSurfaceHeight(px, pz, false, wanderer.position.y);
    const py = override ? override.y : Math.max(groundY, tide.currentY - 0.02);
    const yaw = override ? override.yaw : wanderer.facing;

    const boatId = `boat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const localKey = getLocalScryOwnerKey();
    const boatData: RoomPaperBoat = {
        id: boatId,
        ownerUserId: localKey,
        ownerName: activeProfile?.displayName ?? 'You',
        zoneId: zone.id,
        x: px,
        y: py,
        z: pz,
        yaw,
        message,
        visibility: 'friends',
        variant,
        createdAt: Date.now() + serverClockOffsetMs,
    };

    paperBoatCount = Math.max(0, paperBoatCount - 1);
    roomPaperBoats.set(boatId, boatData);
    persist();
    roomClient.sendPaperBoatPlace({
        id: boatData.id,
        zoneId: boatData.zoneId,
        x: boatData.x,
        y: boatData.y,
        z: boatData.z,
        yaw: boatData.yaw,
        message: boatData.message,
        visibility: boatData.visibility,
        variant: boatData.variant,
    });

    closeAllDrawers();
    syncScenePaperBoatsForZone(zone, boatId);
    syncCustomizeProps();
    shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);

    // Tactile placement feedback: water ripple + sparkle burst + water plop + chime
    water.spawnRipple(px, pz, 1.35);
    sparkBursts.spawn(px, py + 0.25, pz, variant === 'Starlight' ? 0x89b8ff : variant === 'Blush' ? 0xffc6c6 : 0xffe4a8);
    audio.init();
    audio.playWaterPlop(1.08, 0.45, px, pz);
    audio.playWindChime(0.24, 2, px, pz);
    hud.showToast('Paper boat set afloat (Friends Only · 24h)');
    return true;
}

elPaperBoatComposeForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = (elPaperBoatComposeInput?.value ?? '').trim().slice(0, 200);
    if (!msg) {
        hud.showToast('Write a short message before setting the boat afloat');
        elPaperBoatComposeInput?.focus();
        return;
    }
    startInteractivePropPlacement('boat', { message: msg, variant: composeBoatVariant });
});

btnPickupPaperBoat?.addEventListener('click', () => {
    if (!activeReadBoatId) return;
    const id = activeReadBoatId;
    if (roomPaperBoats.delete(id)) {
        roomClient.sendPaperBoatRemove(id);
        syncScenePaperBoatsForZone(zoneManager.getCurrent());
        syncCustomizeProps();
        audio.playWindChime(0.16, 1);
        hud.showToast('Picked up your paper boat');
    }
    closeAllDrawers();
});

function unmountScryVisual(key: string): void {
    const vis = activeScryVisuals.get(key);
    if (!vis) return;
    interactables.remove(vis.interactId);
    scene.remove(vis.crystal.group);
    vis.crystal.dispose();
    activeScryVisuals.delete(key);
}

function clearActiveScryVisuals(): void {
    for (const key of [...activeScryVisuals.keys()]) {
        unmountScryVisual(key);
    }
}

function syncSceneScryPropsForZone(zone: ZoneInstance | null | undefined): void {
    clearActiveScryVisuals();
    if (!zone) return;
    const localKey = getLocalScryOwnerKey();
    for (const [key, prop] of roomScryProps.entries()) {
        if (prop.zoneId !== zone.id) continue;
        const crystal = new ScryingCrystal({ useOwnLight: false });
        crystal.group.position.set(prop.x, prop.y, prop.z);
        crystal.group.rotation.y = prop.yaw;
        crystal.group.scale.setScalar(0.72);
        applyFogClearingToObject(crystal.group, 0.55);
        scene.add(crystal.group);

        const interactId = `placed_user_scry_${key}`;
        const isOwn = key === localKey || key === 'local';
        interactables.add({
            id: interactId,
            x: prop.x,
            z: prop.z,
            radius: 3.0,
            getLabel: () =>
                isOwn ? 'Gaze into Scrying Glass' : `Gaze into ${prop.ownerName}'s Scrying Glass`,
            action: () => {
                openScryingModal(key);
            },
        });
        activeScryVisuals.set(key, {
            key,
            interactId,
            crystal,
            lastTex: null,
        });
    }
}

function openScryingModal(targetOwnerId?: string, startFullscreen = false): void {
    activeScryingTargetOwnerId = targetOwnerId ?? getLocalScryOwnerKey();
    audio.init();
    audio.playWindChime(0.24, 2);
    closeAllDrawers();
    setScryingFullscreen(startFullscreen);
    syncScryingModal();
    setScryingOpen(true);
    syncInterfaceChrome();
    hud.revealMobileHud();
}

function movePlacementToPointer(clientX: number, clientY: number): void {
    if (!propPlacement.isActive) return;
    const zone = zoneManager.getCurrent();
    if (!zone) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, activeCamera);

    const hits = raycaster.intersectObjects([...zone.raycastTargets, water.mesh], true);
    if (hits.length > 0) {
        propPlacement.moveToWorldXZ(hits[0]!.point.x, hits[0]!.point.z);
        return;
    }
    placementFallbackPlane.constant = -wanderer.position.y;
    if (raycaster.ray.intersectPlane(placementFallbackPlane, placementHitPoint)) {
        propPlacement.moveToWorldXZ(placementHitPoint.x, placementHitPoint.z);
    }
}

const MAX_PROP_PLACE_RADIUS = 11.5;

function startInteractivePropPlacement(
    kind: PlaceablePropKind,
    boatOpts?: { readonly message: string; readonly variant: PaperBoatVariant },
): void {
    const zone = zoneManager.getCurrent();
    if (!zone) return;
    if (kind === 'scrying' && !unlockedItems.has(SCRYING_CRYSTAL_ITEM_ID)) {
        hud.showToast('Purchase the Scrying Crystal at a Shrine (20 Starlight) first');
        return;
    }
    if (kind === 'bench' && !unlockedItems.has(DOUBLE_BENCH_ITEM_ID)) {
        hud.showToast('Unlock Cedar Double Bench at the Sunken Valley Shrine (30 Starlight)');
        return;
    }
    if (kind === 'tree' && !unlockedItems.has(CHRISTMAS_TREE_ITEM_ID)) return;
    if (kind === 'boat' && paperBoatCount <= 0) {
        hud.showToast('No Paper Boats left — purchase more at a Shrine for 1 Starlight');
        return;
    }

    closeAllDrawers();
    wanderer.clearPath();
    joystick.reset();

    const distAhead = kind === 'boat' ? 1.85 : 2.15;
    const initX = wanderer.position.x + Math.sin(wanderer.facing) * distAhead;
    const initZ = wanderer.position.z + Math.cos(wanderer.facing) * distAhead;
    const initYaw = kind === 'boat' ? wanderer.facing : wanderer.facing + Math.PI;
    const label =
        kind === 'scrying'
            ? 'Scrying Glass'
            : kind === 'bench'
              ? 'Cedar Double Bench'
              : kind === 'tree'
                ? 'Christmas Tree'
                : 'Paper Boat';

    const prevTree = kind === 'tree' ? getOwnChristmasTree() : undefined;
    const treeState = prevTree
        ? {
              topperId: prevTree.topperId,
              lightsStyle: prevTree.lightsStyle,
              ornaments: prevTree.ornaments.map((o) => ({
                  slotIndex: o.slotIndex,
                  ornamentId: o.ornamentId,
              })),
          }
        : undefined;

    const evaluatePose = (rawX: number, rawZ: number) => {
        const curZone = zoneManager.getCurrent() ?? zone;
        let px = rawX;
        let pz = rawZ;
        const dx = px - wanderer.position.x;
        const dz = pz - wanderer.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > MAX_PROP_PLACE_RADIUS) {
            const s = MAX_PROP_PLACE_RADIUS / dist;
            px = wanderer.position.x + dx * s;
            pz = wanderer.position.z + dz * s;
        }
        const limit = curZone.worldSize * (kind === 'scrying' || kind === 'boat' ? 0.48 : 0.46);
        px = Math.max(-limit, Math.min(limit, px));
        pz = Math.max(-limit, Math.min(limit, pz));

        const groundY = curZone.navigation.getSurfaceHeight(px, pz, false, wanderer.position.y);
        if (kind === 'scrying') {
            const valid = groundY >= tide.currentY - 0.25;
            return {
                x: px,
                y: Math.max(groundY, tide.currentY - 0.25) - 0.03,
                z: pz,
                valid,
                invalidHint: valid ? undefined : 'Move onto dry ground or pier',
            };
        }
        if (kind === 'tree') {
            const valid = groundY >= tide.currentY - 0.15;
            return {
                x: px,
                y: Math.max(groundY, tide.currentY - 0.15),
                z: pz,
                valid,
                invalidHint: valid ? undefined : 'Move onto dry ground',
            };
        }
        if (kind === 'bench') {
            return {
                x: px,
                y: Math.max(groundY, tide.currentY + 0.02),
                z: pz,
                valid: true,
            };
        }
        return {
            x: px,
            y: Math.max(groundY, tide.currentY - 0.02),
            z: pz,
            valid: true,
        };
    };

    const startEval = evaluatePose(initX, initZ);
    propPlacement.start({
        kind,
        label,
        initialPose: { x: startEval.x, y: startEval.y, z: startEval.z, yaw: initYaw },
        boatVariant: boatOpts?.variant,
        treeState,
        evaluatePose: (x, z) => evaluatePose(x, z),
        onConfirm: (pose) => {
            if (kind === 'scrying') placeOwnScryProp(pose);
            else if (kind === 'bench') placeOwnDoubleBench(pose);
            else if (kind === 'tree') placeOwnChristmasTree(pose);
            else if (boatOpts) placePaperBoatWithMessage(boatOpts.message, boatOpts.variant, pose);
            syncInterfaceChrome();
        },
        onCancel: () => {
            syncInterfaceChrome();
        },
    });
    syncInterfaceChrome();
}

function placeOwnScryProp(override?: PropPlacementPose): boolean {
    if (!unlockedItems.has(SCRYING_CRYSTAL_ITEM_ID)) {
        hud.showToast('Purchase the Scrying Crystal at a Shrine (20 Starlight) first');
        return false;
    }
    const zone = zoneManager.getCurrent();
    if (!zone) return false;
    const distAhead = 2.0;
    let px = override ? override.x : wanderer.position.x + Math.sin(wanderer.facing) * distAhead;
    let pz = override ? override.z : wanderer.position.z + Math.cos(wanderer.facing) * distAhead;
    const limit = zone.worldSize * 0.48;
    px = Math.max(-limit, Math.min(limit, px));
    pz = Math.max(-limit, Math.min(limit, pz));
    let py = override ? override.y + 0.03 : zone.navigation.getSurfaceHeight(px, pz, false, wanderer.position.y);
    if (!override && py < tide.currentY - 0.25) {
        px = wanderer.position.x;
        pz = wanderer.position.z;
        py = Math.max(
            wanderer.position.y,
            zone.navigation.getSurfaceHeight(px, pz, wanderer.onPier, wanderer.position.y),
        );
    }
    const yaw = override ? override.yaw : wanderer.facing + Math.PI;
    const localKey = getLocalScryOwnerKey();
    roomScryProps.delete('local');
    const prop: RoomScryProp = {
        ownerUserId: localKey,
        ownerName: activeProfile?.displayName ?? 'You',
        zoneId: zone.id,
        x: px,
        y: py - 0.03,
        z: pz,
        yaw,
    };
    roomScryProps.set(localKey, prop);
    syncSceneScryPropsForZone(zone);
    syncCustomizeProps();
    syncScryingModal();
    if (activeUserId) {
        roomClient.sendScryPropPlace({
            zoneId: prop.zoneId,
            x: prop.x,
            y: prop.y,
            z: prop.z,
            yaw: prop.yaw,
        });
    }
    closeAllDrawers();
    audio.init();
    audio.playWindChime(0.26, 2, prop.x, prop.z);
    triggerStarlightTransfer(
        wanderer.position,
        new THREE.Vector3(prop.x, prop.y + 0.85, prop.z),
        0x9beeff,
    );
    hud.showToast('Scrying Glass placed — gaze into it to watch & invite friends!');
    return true;
}

function removeOwnScryProp(silent = false): void {
    const localKey = getLocalScryOwnerKey();
    const hadProp = roomScryProps.delete(localKey) || roomScryProps.delete('local');
    if (!hadProp) return;
    syncSceneScryPropsForZone(zoneManager.getCurrent());
    syncCustomizeProps();
    syncScryingModal();
    if (activeUserId) {
        roomClient.sendScryPropRemove();
    }
    if (!silent) {
        audio.init();
        audio.playResourceChime('sunmotes');
        hud.showToast('Scrying Glass picked up');
    }
}

function sendScryInviteToFriend(targetUserId: string): boolean {
    if (!hasScryFriendship(targetUserId)) return false;
    if (!unlockedItems.has(SCRYING_CRYSTAL_ITEM_ID)) {
        hud.showToast('Purchase the Scrying Crystal at a Shrine (20 Starlight) first');
        return false;
    }
    if (!getOwnScryProp()) {
        hud.showToast('Place your Scrying Glass prop first, then invite friends');
        return false;
    }
    const targetPlayer = remoteWanderers.getPlayer(targetUserId);
    if (!targetPlayer) {
        hud.showToast('Friend is not online in this room');
        return false;
    }
    if (screenShare?.isLocalSharing()) {
        void screenShare.connectLatePeer(targetUserId);
    } else if (youtubeWatch?.isLocalHosting()) {
        youtubeWatch.connectLatePeer(targetUserId);
    }
    const offerId =
        typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    recordPendingOffer(offerId, targetUserId, 'scry_invite', Date.now() + COOP_OFFER_TTL_MS);
    roomClient.sendCoopOffer(targetUserId, 'scry_invite', offerId);
    audio.init();
    audio.playLanternTone(true);
    hud.showToast(`Invited ${targetPlayer.displayName} to watch your Scrying Glass`);
    return true;
}

const syncScryingModal = (): void => {
    const ownsCrystal = unlockedItems.has(SCRYING_CRYSTAL_ITEM_ID);
    const ownProp = getOwnScryProp();
    const localKey = getLocalScryOwnerKey();
    const targetOwnerId = activeScryingTargetOwnerId ?? localKey;
    const isTargetOwn = targetOwnerId === localKey || targetOwnerId === 'local';

    const rawStream = screenShare?.getActiveStream() ?? null;
    const localSharing = screenShare?.isLocalSharing() ?? false;
    const presenterId = screenShare?.getRemotePresenterId() ?? null;
    const canViewRemoteScreen =
        !isTargetOwn && presenterId === targetOwnerId && hasScryFriendship(targetOwnerId);
    const activeStream =
        isTargetOwn && localSharing ? rawStream : canViewRemoteScreen ? rawStream : null;

    const targetYtSession = youtubeWatch
        ? youtubeWatch.getSession(targetOwnerId) ??
        (isTargetOwn && youtubeWatch.getLocalOwnerId()
            ? youtubeWatch.getSession(youtubeWatch.getLocalOwnerId()!)
            : null)
        : null;
    const localYoutube = Boolean(targetYtSession?.isLocal);
    const activeYoutube = !activeStream && Boolean(targetYtSession);

    const targetOwnerName = isTargetOwn
        ? null
        : (roomScryProps.get(targetOwnerId)?.ownerName ??
            remoteWanderers.getPlayer(targetOwnerId)?.displayName ??
            'A wanderer');
    const hasAnyMedia = Boolean(activeStream) || activeYoutube;

    if (elScryingStatus) {
        if (isTargetOwn && localSharing) {
            elScryingStatus.textContent = 'You are sharing your screen';
        } else if (isTargetOwn && localYoutube) {
            elScryingStatus.textContent = 'You are playing a YouTube video';
        } else if (activeStream && targetOwnerName) {
            elScryingStatus.textContent = `${targetOwnerName} is sharing their screen`;
        } else if (activeYoutube && targetOwnerName) {
            elScryingStatus.textContent = `${targetOwnerName} is playing a YouTube video`;
        } else if (!isTargetOwn && targetOwnerName) {
            elScryingStatus.textContent = `No reflection currently active on ${targetOwnerName}'s Scrying Glass`;
        } else if (!ownsCrystal) {
            elScryingStatus.textContent =
                'Purchase the Scrying Crystal at a Shrine (20 Starlight) to project';
        } else {
            elScryingStatus.textContent = 'No reflection currently active';
        }
    }
    if (elScryingVideo) {
        if (activeStream) {
            if (elScryingVideo.srcObject !== activeStream) {
                elScryingVideo.srcObject = activeStream;
                void elScryingVideo.play().catch(() => { });
            }
            elScryingVideo.classList.remove('hidden');
        } else {
            elScryingVideo.pause();
            elScryingVideo.srcObject = null;
            elScryingVideo.classList.add('hidden');
        }
    }
    elScryingYoutubeWrap?.classList.toggle('hidden', !activeYoutube);
    invalidateScryWrapRect();
    elScryingPlaceholder?.classList.toggle('hidden', hasAnyMedia);
    elScryingYtForm?.classList.toggle('hidden', !isTargetOwn || !ownsCrystal || localSharing);
    btnScryingResync?.classList.toggle('hidden', !activeYoutube || localYoutube);
    btnScryingFullscreen?.classList.toggle('hidden', !hasAnyMedia);
    if (btnScryingStop) {
        const canStop = isTargetOwn && (localSharing || localYoutube);
        btnScryingStop.classList.toggle('hidden', !canStop);
        btnScryingStop.textContent = localYoutube ? 'Stop Video' : 'Stop Sharing';
    }
    if (btnScryingShare) {
        const supported = isScreenCaptureSupported();
        btnScryingShare.classList.toggle('hidden', !isTargetOwn || localSharing || !supported || !ownsCrystal);
    }
    if (btnScryingPlaceProp) {
        btnScryingPlaceProp.classList.toggle('hidden', !isTargetOwn || !ownsCrystal);
        btnScryingPlaceProp.textContent = ownProp ? 'Move Here' : 'Place Here';
    }
    if (btnScryingPickupProp) {
        btnScryingPickupProp.classList.toggle('hidden', !isTargetOwn || !ownProp);
    }
    if (elScryingFriendsSection && elScryingFriendsList) {
        elScryingFriendsSection.classList.toggle('hidden', !isTargetOwn || !ownsCrystal);
        elScryingFriendsList.innerHTML = '';
        if (ownsCrystal) {
            if (!ownProp) {
                const hint = document.createElement('p');
                hint.className = 'text-xs text-white/55';
                hint.textContent = 'Click "Place Here" below to set down your Scrying Glass, then invite friends.';
                elScryingFriendsList.appendChild(hint);
            } else {
                const scryFriends = getOnlineFriendIdsWithScry();
                if (scryFriends.length === 0) {
                    const empty = document.createElement('p');
                    empty.className = 'text-xs text-white/55';
                    empty.textContent =
                        'No Level 3 friends online in this island yet. Reach Level 3 friendship to invite them.';
                    elScryingFriendsList.appendChild(empty);
                } else {
                    for (const uid of scryFriends) {
                        const player = remoteWanderers.getPlayer(uid);
                        if (!player) continue;
                        const row = document.createElement('div');
                        row.className =
                            'flex items-center justify-between gap-2 rounded-xl px-3 py-2 bg-white/6 border border-white/10';
                        const nameEl = document.createElement('span');
                        nameEl.className = 'text-xs font-medium text-[#f5f2eb] truncate';
                        nameEl.textContent = player.displayName;
                        const invBtn = document.createElement('button');
                        invBtn.type = 'button';
                        invBtn.className = 'friend-btn is-primary cursor-pointer shrink-0';
                        invBtn.textContent = 'Invite';
                        invBtn.addEventListener('click', () => {
                            if (sendScryInviteToFriend(uid)) {
                                invBtn.textContent = 'Invited';
                            }
                        });
                        row.append(nameEl, invBtn);
                        elScryingFriendsList.appendChild(row);
                    }
                }
            }
        }
    }
};
btnScryingPlaceProp?.addEventListener('click', () => {
    audio.init();
    if (placeOwnScryProp()) {
        openScryingModal();
    }
});
btnScryingPickupProp?.addEventListener('click', () => {
    audio.init();
    removeOwnScryProp(false);
    closeAllDrawers();
});
elScryingYtForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    audio.init();
    if (!unlockedItems.has(SCRYING_CRYSTAL_ITEM_ID)) {
        hud.showToast('Purchase the Scrying Crystal at a Shrine (20 Starlight) to project');
        return;
    }
    const rawLink = elScryingYtInput?.value ?? '';
    const scryPeers = getOnlineFriendIdsWithScry();
    const allRoomPeers = remoteWanderers.getAllPlayerIds();
    if (screenShare?.isLocalSharing()) {
        screenShare.stopSharing(scryPeers);
    }
    screenShare?.stopRemoteViewer();
    const localOwnerKey = getLocalScryOwnerKey();
    activeScryingTargetOwnerId = localOwnerKey;
    void ensureYouTubeWatch()
        .then((yt) => yt.startHosting(localOwnerKey, rawLink, allRoomPeers))
        .then((started) => {
            if (started) {
                hud.showToast(
                    allRoomPeers.length > 0
                        ? 'YouTube watch-along synced for everyone in the room'
                        : 'YouTube watch-along started — minimize to play on Scrying Glass',
                );
            }
            syncScryingModal();
        })
        .catch(() => { });
});
btnScryingResync?.addEventListener('click', () => {
    audio.init();
    const targetOwnerId = activeScryingTargetOwnerId ?? getLocalScryOwnerKey();
    youtubeWatch?.resyncToHost(targetOwnerId);
    hud.showToast('Synced playback with host');
});
btnScryingShare?.addEventListener('click', () => {
    audio.init();
    if (!unlockedItems.has(SCRYING_CRYSTAL_ITEM_ID)) {
        hud.showToast('Purchase the Scrying Crystal at a Shrine (20 Starlight) to project');
        return;
    }
    if (!isScreenCaptureSupported()) {
        hud.showToast('Screen sharing requires a desktop browser — paste a YouTube link instead');
        return;
    }
    const scryPeers = getOnlineFriendIdsWithScry();
    void ensureScreenShare()
        .then((ss) => ss.startSharing(scryPeers))
        .then((started) => {
            if (started) {
                if (youtubeWatch?.isLocalHosting()) {
                    youtubeWatch.stopWatching(remoteWanderers.getAllPlayerIds());
                } else {
                    youtubeWatch?.stopRemoteViewer();
                }
                hud.showToast(
                    scryPeers.length > 0
                        ? 'Crystal projection started for Level 3 friends'
                        : 'Crystal projection started (visible to Level 3 friends)',
                );
            }
            syncScryingModal();
        })
        .catch(() => { });
});
btnScryingStop?.addEventListener('click', () => {
    audio.init();
    const scryPeers = getOnlineFriendIdsWithScry();
    const stoppedYt = youtubeWatch?.isLocalHosting() ?? false;
    if (screenShare?.isLocalSharing()) {
        screenShare.stopSharing(scryPeers);
    }
    if (stoppedYt) {
        youtubeWatch?.stopWatching(remoteWanderers.getAllPlayerIds());
    }
    syncScryingModal();
    hud.showToast(stoppedYt ? 'YouTube watch-along ended' : 'Crystal projection ended');
});
btnScryingFullscreen?.addEventListener('click', () => {
    const targetOwnerId = activeScryingTargetOwnerId ?? getLocalScryOwnerKey();
    const targetStage = youtubeWatch?.getStageEl(targetOwnerId) ?? null;
    if (targetStage && !screenShare?.isLocalSharing() && !screenShare?.getRemotePresenterId()) {
        void targetStage.requestFullscreen?.().catch(() => { });
        return;
    }
    void elScryingVideo?.requestFullscreen?.().catch(() => { });
});

const friendshipModal = new FriendshipModal({
    onUnlockNode: async (targetUserId, node) => {
        if (!activeUserId) {
            hud.showToast('Sign in to unlock friendships');
            return false;
        }
        if (resources.sunmotes < node.costSunmotes || resources.starlight < node.costStarlight) {
            hud.showToast('Not enough light to offer');
            return false;
        }
        const targetPlayer = remoteWanderers.getPlayer(targetUserId);
        const curZoneId = zoneManager.getCurrent()?.id ?? 'terraceMeadow';
        if (!targetPlayer || targetPlayer.zoneId !== curZoneId) {
            hud.showToast('Meet in the same area to offer this unlock');
            return false;
        }
        const dist = Math.hypot(
            targetPlayer.currentPos.x - wanderer.position.x,
            targetPlayer.currentPos.z - wanderer.position.z,
        );
        if (dist > 7.5) {
            hud.showToast(`Walk closer to ${targetPlayer.displayName} to offer ${node.label}`);
            return false;
        }
        clearOutgoingOffer(true);
        clearIncomingOffer();
        const offerId =
            typeof crypto.randomUUID === 'function'
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const interactionId = `unlock:${node.id}`;
        const expiresAt = Date.now() + COOP_OFFER_TTL_MS;
        outgoingCoopOffer = {
            offerId,
            targetUserId,
            interactionId,
            expiresAt,
        };
        recordPendingOffer(offerId, targetUserId, interactionId, expiresAt);
        const dx = targetPlayer.currentPos.x - wanderer.position.x;
        const dz = targetPlayer.currentPos.z - wanderer.position.z;
        if (dx * dx + dz * dz > 0.001) {
            wanderer.facing = Math.atan2(dx, dz);
        }
        wanderer.clearPath();
        wanderer.standUp();
        wanderer.stopPraying();
        wanderer.setOfferingInteraction(interactionId, node.label);
        closeAllDrawers();
        coopBanner.showWaiting(targetPlayer.displayName, node.label);
        roomClient.sendCoopOffer(targetUserId, interactionId, offerId);
        audio.init();
        audio.playLanternTone(true);
        hud.showToast(`Offering ${node.label} to ${targetPlayer.displayName}`);
        return false;
    },
    onSendEmote: (targetUserId, emoteId) => {
        const label = FRIENDSHIP_NODES_BY_ID[emoteId]?.label ?? emoteId;
        sendCoopOfferToPlayer(targetUserId, emoteId, label);
    },
    onCancelEmote: () => {
        clearOutgoingOffer(true);
    },
    isOfferingEmote: (targetUserId, emoteId) =>
        outgoingCoopOffer?.targetUserId === targetUserId &&
        outgoingCoopOffer?.interactionId === emoteId,
    onOfferMoonLink: (targetUserId) => {
        if (!hasScryFriendship(targetUserId)) return;
        sendCoopOfferToPlayer(targetUserId, 'moon_link', 'Moon Link');
    },
    onUnlinkMoon: (targetUserId) => {
        if (moonLinkedPartnerId === targetUserId) {
            moonLinkedPartnerId = null;
            clearSharedMoonLinkAbilities();
            roomClient.sendCoopCancel(targetUserId, 'moon_unlink');
            hud.showToast('Moon Link released');
        }
    },
    isMoonLinkedWith: (targetUserId) => moonLinkedPartnerId === targetUserId,
    ownsScryingCrystal: () => unlockedItems.has(SCRYING_CRYSTAL_ITEM_ID),
    onInviteScry: (targetUserId) => {
        if (!sendScryInviteToFriend(targetUserId)) return;
    },
    onSendChat: (targetUserId, text) => {
        if (!activeUserId || !friendUnlocksMap.get(targetUserId)?.has('friend_chat')) {
            hud.showToast('Unlock Level 1 friendship to chat');
            return;
        }
        roomClient.sendChat(targetUserId, text);
        wanderer.showChatBubble(text);
        friendshipModal.appendChat(targetUserId, {
            fromSelf: true,
            senderName: activeProfile?.displayName ?? 'You',
            text,
        });
    },
    onToggleVoice: async (targetUserId) => {
        if (voiceChat?.isMember(targetUserId)) {
            roomClient.sendVoiceLeave();
            voiceChat.leaveRoom();
            syncVoicePill();
            syncFriendshipModalVoiceUi();
            hud.showToast('Left voice room');
            return;
        }
        // If this friend already invited us, clicking the modal button accepts their invite directly
        if (incomingVoiceInvite?.fromUserId === targetUserId) {
            const voiceInv = incomingVoiceInvite;
            const vc = await ensureVoiceChat();
            const micReady = await vc.prepareMic();
            if (!micReady) {
                clearIncomingVoiceInvite();
                roomClient.sendVoiceResponse(voiceInv.fromUserId, voiceInv.inviteId, false);
                return;
            }
            clearIncomingVoiceInvite();
            roomClient.sendVoiceResponse(voiceInv.fromUserId, voiceInv.inviteId, true);
            hud.showToast('Joining voice room…');
            return;
        }
        if (outgoingVoiceInvite?.targetUserId === targetUserId) {
            clearOutgoingVoiceInvite(true);
            hud.showToast('Voice invite cancelled');
            return;
        }
        if (!activeUserId || !friendUnlocksMap.get(targetUserId)?.has('friend_voice')) {
            hud.showToast('Unlock Level 2 Voice Chat first');
            return;
        }
        const targetPlayer = remoteWanderers.getPlayer(targetUserId);
        if (!targetPlayer) {
            hud.showToast('Friend is not online in this room');
            return;
        }
        if (voiceRequestInFlight) return;
        voiceRequestInFlight = true;
        audio.init();
        audio.playLanternTone(true);
        const voiceBtn = document.getElementById('btn-friend-voice') as HTMLButtonElement | null;
        if (voiceBtn) {
            voiceBtn.disabled = true;
            voiceBtn.textContent = 'Starting…';
        }
        try {
            const vc = await ensureVoiceChat();
            const micOk = await vc.prepareMic();
            if (!micOk) return;

            clearOutgoingOffer(true);
            clearOutgoingVoiceInvite(true, false);
            const inviteId =
                typeof crypto.randomUUID === 'function'
                    ? crypto.randomUUID()
                    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            outgoingVoiceInvite = {
                inviteId,
                targetUserId,
                targetName: targetPlayer.displayName,
                expiresAt: Date.now() + VOICE_INVITE_TTL_MS,
            };
            syncActiveCoopBanner();
            roomClient.sendVoiceInvite(targetUserId, inviteId);
            hud.showToast(`Sent voice chat request to ${targetPlayer.displayName}`);
        } finally {
            voiceRequestInFlight = false;
            if (voiceBtn) voiceBtn.disabled = false;
            syncFriendshipModalVoiceUi();
        }
    },
    onToggleMute: async () => {
        if (!voiceChat) return false;
        const muted = await voiceChat.setMuted(!voiceChat.isMuted());
        syncVoicePill();
        return muted;
    },
    onClose: closeAllDrawers,
});

const openFriendshipFor = (targetUserId: string, fallbackName?: string): void => {
    closeAllDrawers();
    const displayName =
        remoteWanderers.getPlayer(targetUserId)?.displayName ?? fallbackName ?? 'Wanderer';
    const cached = Array.from(friendUnlocksMap.get(targetUserId) ?? []);
    if (friendUnlocksMap.get(targetUserId)?.has('friend_voice')) {
        void ensureVoiceChat();
    }
    friendshipModal.openForPlayer(
        targetUserId,
        displayName,
        cached,
        resources.sunmotes,
        resources.starlight,
        voiceChat?.isMember(targetUserId) ?? false,
        voiceChat?.isMuted() ?? false,
        voiceChat?.isInVoiceRoom() ?? false,
        outgoingVoiceInvite?.targetUserId === targetUserId,
        incomingVoiceInvite?.fromUserId === targetUserId,
    );
    syncInterfaceChrome();
    hud.revealMobileHud();

    if (activeUserId) {
        void fetchFriendshipUnlocks(activeUserId, targetUserId).then((nodes) => {
            friendUnlocksMap.set(targetUserId, new Set(nodes));
            syncFriendsChatAvailability();
            friendshipModal.syncUnlocksFor(targetUserId, nodes);
        });
    }
};

const friendsDrawer = new FriendsDrawer({
    onSelectFriend: (friend) => {
        friendUnlocksMap.set(friend.userId, new Set(friend.unlockedNodes));
        openFriendshipFor(friend.userId, friend.displayName);
    },
    onSendMail: async (friend, subject, body) => {
        if (!activeUserId) {
            hud.showToast('Sign in to send mail');
            return false;
        }
        const res = await sendPlayerMail(friend.userId, subject, body);
        if (res.error) {
            hud.showToast(`Could not send letter: ${res.error}`);
            return false;
        }
        if (remoteWanderers.getPlayer(friend.userId)) {
            roomClient.sendMailNotify(friend.userId);
        }
        audio.init();
        audio.playResourceChime('starlight');
        hud.showToast(`Letter sent to ${friend.displayName}'s Inbox`);
        return true;
    },
    onCopyInvite: () => {
        const u = new URL(window.location.href);
        u.searchParams.set('room', activeRoomId);
        void navigator.clipboard?.writeText(u.toString());
        hud.showToast(`Copied invite link for room "${activeRoomId}"`);
    },
    onJoinRoom: (roomId) => {
        const clean = roomId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'valley';
        activeRoomId = clean;
        const u = new URL(window.location.href);
        u.searchParams.set('room', clean);
        window.history.replaceState({}, '', u.toString());
        if (activeAccessToken && isRoomConfigured()) {
            clearOutgoingVoiceInvite(false);
            clearIncomingVoiceInvite();
            voiceChat?.leaveRoom();
            syncVoicePill();
            screenShare?.resetAll();
            youtubeWatch?.resetAll();
            remoteWanderers.disposeAll();
            roomClient.connect(clean, activeAccessToken);
            hud.showToast(`Joined island room "${clean}"`);
        }
        closeAllDrawers();
    },
    onClose: closeAllDrawers,
});

const btnBenchFriends = document.getElementById('btn-bench-friends') as HTMLButtonElement | null;
let benchFriendsVisible = false;
const openFriendsList = async (): Promise<void> => {
    closeAllDrawers();
    const onlineIds = new Set(remoteWanderers.getAllPlayerIds());
    friendsDrawer.render(activeRoomId, [], onlineIds, Boolean(activeUserId));
    friendsDrawer.setOpen(true);
    syncInterfaceChrome();
    hud.revealMobileHud();
    if (activeUserId) {
        const list = await fetchFriendsList(activeUserId);
        for (const f of list) {
            confirmedFriendIds.add(f.userId);
            friendUnlocksMap.set(f.userId, new Set(f.unlockedNodes));
        }
        syncFriendsChatAvailability();
        syncScenePaperBoatsForZone(zoneManager.getCurrent());
        if (friendsDrawer.isOpen()) {
            friendsDrawer.render(activeRoomId, list, onlineIds, true);
        }
    }
};
btnBenchFriends?.addEventListener('click', () => {
    audio.init();
    void openFriendsList();
});

const localRoomStateScratch: {
    zoneId: string;
    x: number;
    y: number;
    z: number;
    facing: number;
    moving: boolean;
    sprinting: boolean;
    onPier: boolean;
    waterWalk: boolean;
    sitting: boolean;
    praying: boolean;
    playingInstrument: InstrumentId | null;
    playingConsole: boolean;
} = {
    zoneId: 'terraceMeadow',
    x: 0,
    y: 0,
    z: 0,
    facing: 0,
    moving: false,
    sprinting: false,
    onPier: false,
    waterWalk: false,
    sitting: false,
    praying: false,
    playingInstrument: null,
    playingConsole: false,
};

const pushLocalRoomState = (force = false, moving = false): void => {
    if (!roomClient.isConnected()) return;
    localRoomStateScratch.zoneId = zoneManager.getCurrent()?.id ?? 'terraceMeadow';
    localRoomStateScratch.x = wanderer.position.x;
    localRoomStateScratch.y = wanderer.position.y;
    localRoomStateScratch.z = wanderer.position.z;
    localRoomStateScratch.facing = wanderer.facing;
    localRoomStateScratch.moving = moving;
    localRoomStateScratch.sprinting = wanderer.sprinting;
    localRoomStateScratch.onPier = wanderer.onPier;
    localRoomStateScratch.waterWalk = wanderer.waterWalkUnlocked;
    localRoomStateScratch.sitting = wanderer.sitting;
    localRoomStateScratch.praying = wanderer.praying;
    localRoomStateScratch.playingInstrument = wanderer.playingInstrument;
    localRoomStateScratch.playingConsole = consoleAwayActive;
    roomClient.sendState(localRoomStateScratch, force);
};

function checkSharedLanternMilestones(): void {
    const coralProg = getCoralLanternProgress();
    const glassProg = getGlassLanternProgress();
    if (
        (coralProg.total > 0 && coralProg.lit >= coralProg.total && !saveData.coralTeleportUnlocked) ||
        (glassProg.total > 0 && glassProg.lit >= glassProg.total && !saveData.glassFlatsTeleportUnlocked)
    ) {
        refreshQuest();
    }
}

function applySharedTide(level: TideLevel, toastText?: string): boolean {
    const changed = tide.tideLevel !== level || (pendingTideTarget !== null && pendingTideTarget !== level);
    pendingTideTarget = null;
    pendingTideReveal = null;
    if (!changed) return false;
    tide.setTideLevel(level);
    syncHudWeather();
    refreshQuest();
    if (toastText) {
        audio.init();
        audio.playWindChime(0.22, 2);
        wanderer.triggerMoonAbilityPulse('tide');
        hud.showToast(toastText);
    }
    return true;
}

const elDeviceConflictModal = document.getElementById('device-conflict-modal');
const btnDeviceSwitch = document.getElementById('btn-device-switch');
const btnDeviceCancel = document.getElementById('btn-device-cancel');

const isDeviceConflictOpen = (): boolean =>
    elDeviceConflictModal?.classList.contains('panel-visible') ?? false;
const setDeviceConflictOpen = (open: boolean): void => {
    if (!elDeviceConflictModal) return;
    elDeviceConflictModal.classList.toggle('panel-visible', open);
    elDeviceConflictModal.classList.toggle('panel-hidden', !open);
    syncInterfaceChrome();
};

const signOutThisDeviceOnly = (toastMessage?: string): void => {
    setDeviceConflictOpen(false);
    void signOutAccount('local').finally(() => {
        activeUserId = null;
        activeUserEmail = null;
        activeProfile = null;
        specialMusic.stop();
        syncZoneSpecialBoatVisibility(zoneManager.getCurrent());
        activeAccessToken = null;
        friendUnlocksMap.clear();
        confirmedFriendIds.clear();
        for (const [id, b] of [...roomPaperBoats.entries()]) {
            if (b.ownerUserId !== 'local') roomPaperBoats.delete(id);
        }
        syncScenePaperBoatsForZone(zoneManager.getCurrent());
        clearLocalSocialSession();
        screenShare?.resetAll();
        youtubeWatch?.resetAll();
        roomClient.disconnect();
        remoteWanderers.disposeAll();
        settingsDrawer.syncAccount(null);
        entryPortal.setSession(null);
        closeAllDrawers();
        entryPortal.open('landing');
        if (toastMessage) hud.showToast(toastMessage);
    });
};

btnDeviceSwitch?.addEventListener('click', () => {
    setDeviceConflictOpen(false);
    if (!activeAccessToken || !isRoomConfigured()) return;
    void signOutAccount('others').catch(() => {});
    roomClient.connect(activeRoomId, activeAccessToken, { force: true });
    hud.showToast('Switched to this device');
});

btnDeviceCancel?.addEventListener('click', () => {
    signOutThisDeviceOnly('Sign-in canceled — other device kept active');
});

const roomClient = new RoomClient({
    onSessionConflict: () => {
        setDeviceConflictOpen(true);
    },
    onSessionReplaced: () => {
        if (!activeUserId) return;
        signOutThisDeviceOnly('Signed out — your account was opened on another device');
    },
    onStatusChange: (status) => {
        if (status === 'full') {
            hud.showToast('This island is full (max 6 wanderers)');
        } else if (status === 'disconnected') {
            clearOutgoingVoiceInvite(false);
            clearIncomingVoiceInvite();
            voiceChat?.leaveRoom();
            syncVoicePill();
        }
    },
    onWelcome: (_selfId, players, serverNow, _world, scryProps, paperBoats, christmasTrees, doubleBenches) => {
        if (typeof serverNow === 'number' && Number.isFinite(serverNow)) {
            serverClockOffsetMs = serverNow - Date.now();
            cycleElapsed = getSyncedCycleSeconds();
            atmosphere.syncInstant(cycleElapsed);
            timeMode = atmosphere.getCurrentPhase(cycleElapsed);
            hudRainState = atmosphere.getRainFactor() >= 0.25;
            syncHudWeather();
        }
        remoteWanderers.setActiveZone(zoneManager.getCurrent()?.id ?? 'terraceMeadow');
        remoteWanderers.syncRoster(players);
        const ownExisting = getOwnScryProp();
        roomScryProps.clear();
        if (scryProps) {
            for (const p of scryProps) {
                roomScryProps.set(p.ownerUserId, p);
            }
        }
        if (ownExisting && activeUserId) {
            const migrated: RoomScryProp = {
                ...ownExisting,
                ownerUserId: activeUserId,
                ownerName: activeProfile?.displayName ?? ownExisting.ownerName,
            };
            roomScryProps.set(activeUserId, migrated);
            roomClient.sendScryPropPlace({
                zoneId: migrated.zoneId,
                x: migrated.x,
                y: migrated.y,
                z: migrated.z,
                yaw: migrated.yaw,
            });
        }
        syncSceneScryPropsForZone(zoneManager.getCurrent());
        const ownBenchExisting = getOwnDoubleBench();
        roomDoubleBenches.clear();
        if (doubleBenches) {
            for (const b of doubleBenches) {
                roomDoubleBenches.set(b.ownerUserId, b);
            }
        }
        if (ownBenchExisting && activeUserId) {
            const migratedBench: RoomDoubleBench = {
                ...ownBenchExisting,
                ownerUserId: activeUserId,
                ownerName: activeProfile?.displayName ?? ownBenchExisting.ownerName,
            };
            roomDoubleBenches.set(activeUserId, migratedBench);
            roomClient.sendDoubleBenchPlace({
                zoneId: migratedBench.zoneId,
                x: migratedBench.x,
                y: migratedBench.y,
                z: migratedBench.z,
                yaw: migratedBench.yaw,
            });
        }
        syncSceneDoubleBenchesForZone(zoneManager.getCurrent());
        const ownTreeExisting = getOwnChristmasTree();
        roomChristmasTrees.clear();
        if (christmasTrees) {
            for (const t of christmasTrees) {
                roomChristmasTrees.set(t.ownerUserId, t);
            }
        }
        if (ownTreeExisting && activeUserId) {
            const migratedTree: RoomChristmasTree = {
                ...ownTreeExisting,
                ownerUserId: activeUserId,
                ownerName: activeProfile?.displayName ?? ownTreeExisting.ownerName,
            };
            roomChristmasTrees.set(activeUserId, migratedTree);
            roomClient.sendChristmasTreePlace({
                zoneId: migratedTree.zoneId,
                x: migratedTree.x,
                y: migratedTree.y,
                z: migratedTree.z,
                yaw: migratedTree.yaw,
                topperId: migratedTree.topperId,
                lightsStyle: migratedTree.lightsStyle,
                ornaments: migratedTree.ornaments,
            });
        }
        syncSceneChristmasTreesForZone(zoneManager.getCurrent());
        if (paperBoats) {
            const nowMs = Date.now() + serverClockOffsetMs;
            for (const b of paperBoats) {
                if (!isPaperBoatExpired(b, nowMs)) {
                    roomPaperBoats.set(b.id, b);
                }
            }
        }
        syncScenePaperBoatsForZone(zoneManager.getCurrent());
        syncCustomizeProps();
        sendCurrentOutfit();
        pushLocalRoomState(true);
        syncFriendsChatAvailability();
    },
    onWorldLantern: (fromUserId, zoneId, lanternId, lit) => {
        if (!isWorldSyncEligible()) return;
        if (zoneManager.getCurrent()?.id !== zoneId) return;
        void (async () => {
            if (!(await ensureFriendWithNode(fromUserId, 'friend_chat'))) return;
            if (!isWorldSyncEligible()) return;
            if (zoneManager.getCurrent()?.id !== zoneId) return;
            let set = litLanternMap.get(zoneId);
            if (!set) {
                set = new Set();
                litLanternMap.set(zoneId, set);
            }
            const had = set.has(lanternId);
            if (lit) set.add(lanternId);
            else set.delete(lanternId);
            if (had !== lit) {
                persist();
                checkSharedLanternMilestones();
                hud.flashLanternProgress(zoneManager.getCurrent()?.getLanternProgress?.() ?? null);
                refreshQuest();
                const sender = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'A friend';
                hud.showToast(`${sender} ${lit ? 'lit' : 'dimmed'} a lantern`);
            }
        })();
    },
    onWorldBlessing: (fromUserId, kind, remainingMs) => {
        if (!isWorldSyncEligible()) return;
        void (async () => {
            if (!(await ensureFriendWithNode(fromUserId, 'friend_chat'))) return;
            if (!isWorldSyncEligible()) return;
            const now = Date.now();
            const nextUntil = now + Math.max(0, remainingMs);
            const sender = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'A friend';
            if (kind === 'woodsFogClear' && nextUntil > woodsFogClearUntilMs + 1000) {
                woodsFogClearUntilMs = nextUntil;
                const rem = getWoodsFogClearRemainingMs(now);
                persist();
                hud.syncFogClear(rem);
                shrineModal.syncFogClearRemaining(rem);
                refreshJourneyView();
                hud.showToast(`${sender} cleared the Coral Isle woods fog`);
            } else if (kind === 'stillMirror' && nextUntil > stillMirrorUntilMs + 1000) {
                stillMirrorUntilMs = nextUntil;
                persist();
                shrineModal.syncStillMirrorRemaining(getStillMirrorRemainingMs(now));
                refreshJourneyView();
                hud.showToast(`${sender} invoked the Still Mirror blessing`);
            }
        })();
    },
    onWorldTide: (fromUserId, highTide, tideLevel) => {
        if (!isWorldSyncEligible()) return;
        void (async () => {
            if (!(await ensureFriendWithNode(fromUserId, 'friend_chat'))) return;
            if (!isWorldSyncEligible()) return;
            const sender = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'A friend';
            const level: TideLevel = isTideLevel(tideLevel)
                ? tideLevel
                : highTide
                    ? 'high'
                    : 'low';
            applySharedTide(
                level,
                level === 'deep'
                    ? `${sender} drew the deep tide away`
                    : `${sender} ${level === 'high' ? 'raised' : 'lowered'} the tide`,
            );
        })();
    },
    onScryPropPlace: (prop) => {
        roomScryProps.set(prop.ownerUserId, prop);
        syncSceneScryPropsForZone(zoneManager.getCurrent());
        if (isScryingOpen()) syncScryingModal();
    },
    onScryPropRemove: (ownerUserId) => {
        if (roomScryProps.delete(ownerUserId)) {
            syncSceneScryPropsForZone(zoneManager.getCurrent());
            if (isScryingOpen()) syncScryingModal();
        }
    },
    onDoubleBenchPlace: (bench) => {
        roomDoubleBenches.set(bench.ownerUserId, bench);
        syncSceneDoubleBenchesForZone(zoneManager.getCurrent());
        syncCustomizeProps();
    },
    onDoubleBenchRemove: (ownerUserId) => {
        if (roomDoubleBenches.delete(ownerUserId)) {
            syncSceneDoubleBenchesForZone(zoneManager.getCurrent());
            syncCustomizeProps();
        }
    },
    onPaperBoatPlace: (boat) => {
        if (!isPaperBoatExpired(boat)) {
            roomPaperBoats.set(boat.id, boat);
            syncScenePaperBoatsForZone(zoneManager.getCurrent(), boat.id);
            syncCustomizeProps();
        }
    },
    onPaperBoatRemove: (boatId) => {
        if (roomPaperBoats.delete(boatId)) {
            syncScenePaperBoatsForZone(zoneManager.getCurrent());
            syncCustomizeProps();
        }
    },
    onChristmasTreePlace: (tree) => {
        roomChristmasTrees.set(tree.ownerUserId, tree);
        syncSceneChristmasTreesForZone(zoneManager.getCurrent());
        syncCustomizeProps();
    },
    onChristmasTreeDecorate: (tree, changedSlotIndex) => {
        roomChristmasTrees.set(tree.ownerUserId, tree);
        syncSceneChristmasTreesForZone(zoneManager.getCurrent());
        const vis = activeChristmasTreeVisuals.get(tree.ownerUserId);
        if (vis && changedSlotIndex !== null) {
            vis.prop.triggerSlotSparkle(changedSlotIndex);
            audio.playOrnamentClink(tree.x, tree.z);
        }
        treeDecoratorModal?.syncTree(tree, unlockedMoments);
    },
    onChristmasTreeRemove: (ownerUserId) => {
        if (roomChristmasTrees.delete(ownerUserId)) {
            unmountChristmasTreeVisual(ownerUserId);
            if (treeDecoratorModal?.getActiveOwnerId() === ownerUserId) {
                treeDecoratorModal.close();
            }
            syncCustomizeProps();
        }
    },
    onPlayerJoin: (player) => {
        remoteWanderers.upsertPlayer(player);
        syncFriendsChatAvailability();
        if (hasScryFriendship(player.userId) && screenShare) {
            void screenShare.connectLatePeer(player.userId);
        }
        youtubeWatch?.connectLatePeer(player.userId);
        hud.showToast(`${player.displayName} arrived on the island`);
    },
    onPlayerLeave: (userId) => {
        const name = remoteWanderers.getPlayer(userId)?.displayName;
        if (outgoingCoopOffer?.targetUserId === userId) {
            clearOutgoingOffer(false);
        }
        if (incomingCoopOffer?.fromUserId === userId) {
            clearIncomingOffer();
        }
        if (outgoingVoiceInvite?.targetUserId === userId) {
            clearOutgoingVoiceInvite(false);
        }
        if (incomingVoiceInvite?.fromUserId === userId) {
            clearIncomingVoiceInvite();
        }
        if (moonLinkedPartnerId === userId) {
            moonLinkedPartnerId = null;
            clearSharedMoonLinkAbilities();
            if (name) hud.showToast(`Moon Link with ${name} ended`);
        }
        if (roomScryProps.delete(userId)) {
            syncSceneScryPropsForZone(zoneManager.getCurrent());
        }
        if (roomDoubleBenches.delete(userId)) {
            syncSceneDoubleBenchesForZone(zoneManager.getCurrent());
        }
        screenShare?.handlePeerLeave(userId);
        youtubeWatch?.handlePeerLeave(userId);
        remoteWanderers.removePlayer(userId);
        syncFriendsChatAvailability();
        if (name) hud.showToast(`${name} left the island`);
    },
    onPlayerState: (patch) => {
        remoteWanderers.applyStatePatch(patch);
    },
    onPlayerOutfit: (patch) => {
        remoteWanderers.applyOutfitPatch(patch);
    },
    onPlayerUkulele: (userId, _zoneId, midiNote, instrument) => {
        const pos = remoteWanderers.triggerUkulele(userId);
        if (pos) audio.playInstrumentNote(instrument ?? 'ukulele', midiNote, pos.x, pos.z);
    },
    onPlayerEmote: (fromUserId, _targetUserId, emoteId) => {
        const sender = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'Friend';
        const label = FRIENDSHIP_NODES_BY_ID[emoteId]?.label ?? emoteId;
        audio.init();
        audio.playResourceChime('sunmotes');
        hud.showToast(`${sender} shared a ${label}!`);
    },
    onFriendChat: (fromUserId, text) => {
        void (async () => {
            if (!(await ensureFriendWithNode(fromUserId, 'friend_chat'))) return;
            const sender = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'Friend';
            remoteWanderers.showChatBubble(fromUserId, text);
            friendshipModal.appendChat(fromUserId, { fromSelf: false, senderName: sender, text });
            if (!friendshipModal.isOpen() || friendshipModal.getTargetUserId() !== fromUserId) {
                hud.showToast(`${sender}: ${text}`);
            }
        })();
    },
    onRoomChat: (fromUserId, text) => {
        void (async () => {
            let allowed = friendUnlocksMap.get(fromUserId)?.has('friend_chat') ?? false;
            if (!allowed && activeUserId) {
                const nodes = await fetchFriendshipUnlocks(activeUserId, fromUserId);
                friendUnlocksMap.set(fromUserId, new Set(nodes));
                syncFriendsChatAvailability();
                allowed = nodes.includes('friend_chat');
            }
            if (!allowed) return;
            const sender = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'Friend';
            remoteWanderers.showChatBubble(fromUserId, text);
            friendsChatOverlay.appendMessage({ fromSelf: false, senderName: sender, text });
            if (!friendsChatOverlay.isOpen()) {
                hud.showToast(`${sender}: ${text}`);
            }
        })();
    },
    onCoopOffer: (fromUserId, interactionId, offerId, zoneId) => {
        void (async () => {
            const isUnlock = interactionId.startsWith('unlock:');
            if (!isUnlock) {
                const requiredNode =
                    interactionId === 'moon_link' || interactionId === 'scry_invite'
                        ? 'friend_scry'
                        : interactionId;
                let allowed = friendUnlocksMap.get(fromUserId)?.has(requiredNode) ?? false;
                if (!allowed && activeUserId) {
                    const nodes = await fetchFriendshipUnlocks(activeUserId, fromUserId);
                    friendUnlocksMap.set(fromUserId, new Set(nodes));
                    syncFriendsChatAvailability();
                    allowed = nodes.includes(requiredNode);
                }
                if (!allowed) return;
            }
            const senderName = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'Friend';
            const label = isUnlock
                ? (FRIENDSHIP_NODES_BY_ID[interactionId.slice(7)]?.label ?? 'Friendship')
                : interactionId === 'moon_link'
                    ? 'Moon Link'
                    : interactionId === 'scry_invite'
                        ? 'Scrying Watch-Along'
                        : (FRIENDSHIP_NODES_BY_ID[interactionId]?.label ?? interactionId);
            clearIncomingOffer();
            incomingCoopOffer = {
                offerId,
                fromUserId,
                interactionId,
                zoneId,
                expiresAt: Date.now() + COOP_OFFER_TTL_MS,
            };
            remoteWanderers.setOffering(fromUserId, interactionId, label);
            syncActiveCoopBanner();
            audio.init();
            audio.playLanternTone(true);
            hud.showToast(`${senderName} offers ${label}`);
        })();
    },
    onCoopCancel: (fromUserId, offerId) => {
        if (offerId === 'moon_unlink' && moonLinkedPartnerId === fromUserId) {
            moonLinkedPartnerId = null;
            clearSharedMoonLinkAbilities();
            const senderName = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'Friend';
            if (friendshipModal.isOpen()) friendshipModal.refresh();
            hud.showToast(`${senderName} released the Moon Link`);
            return;
        }
        if (incomingCoopOffer?.fromUserId === fromUserId && incomingCoopOffer.offerId === offerId) {
            clearIncomingOffer();
        }
    },
    onCoopResponse: (fromUserId, interactionId, offerId, accepted) => {
        const isCurrentOutgoing = outgoingCoopOffer?.offerId === offerId;
        const pending = pendingOfferMeta.get(offerId);
        const matchesPending =
            Boolean(pending) &&
            pending!.targetUserId === fromUserId &&
            Date.now() < pending!.expiresAt;
        if (!isCurrentOutgoing && !matchesPending) return;
        pendingOfferMeta.delete(offerId);
        const senderName = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'Friend';
        if (isCurrentOutgoing) clearOutgoingOffer(false);
        if (accepted) {
            if (interactionId.startsWith('unlock:')) {
                const node = FRIENDSHIP_NODES_BY_ID[interactionId.slice(7)];
                if (node) void commitFriendshipUnlock(fromUserId, node);
            } else {
                playCoopInteractionPair(fromUserId, interactionId, false);
            }
        } else {
            hud.showToast(`${senderName} declined`);
        }
    },
    onCoopPlay: (userA, userB, interactionId, zoneId) => {
        if (userA === activeUserId || userB === activeUserId) return;
        const curZoneId = zoneManager.getCurrent()?.id ?? 'terraceMeadow';
        if (zoneId !== curZoneId) return;
        const pA = remoteWanderers.getPlayer(userA);
        const pB = remoteWanderers.getPlayer(userB);
        if (!pA || !pB) return;
        remoteWanderers.triggerCoopEmote(userA, interactionId, pB.currentPos.x, pB.currentPos.z);
        remoteWanderers.triggerCoopEmote(userB, interactionId, pA.currentPos.x, pA.currentPos.z);
        window.setTimeout(() => {
            spawnCoopContactSpark(pA.currentPos, pB.currentPos, interactionId);
        }, 580);
    },
    onRtcSignal: (fromUserId, signal) => {
        if (isMoonLinkSignal(signal)) {
            handleMoonLinkSignal(fromUserId, signal);
            return;
        }
        if (isYouTubeSignal(signal)) {
            void (async () => {
                if (signal.type === 'load' || signal.type === 'sync') {
                    screenShare?.stopRemoteViewer();
                }
                const yt = await ensureYouTubeWatch();
                await yt.handleSignal(fromUserId, signal);
            })().catch(() => { });
            return;
        }
        if (isScreenSignal(signal)) {
            void (async () => {
                let allowed = hasScryFriendship(fromUserId);
                if (!allowed && activeUserId) {
                    const nodes = await fetchFriendshipUnlocks(activeUserId, fromUserId);
                    friendUnlocksMap.set(fromUserId, new Set(nodes));
                    syncFriendsChatAvailability();
                    allowed = nodes.includes('friend_scry');
                }
                if (!allowed) return;
                if (signal.type === 'offer') youtubeWatch?.stopRemoteViewer(fromUserId);
                const ss = await ensureScreenShare();
                await ss.handleSignal(fromUserId, signal);
            })().catch(() => { });
            return;
        }
        if (isVoiceSignal(signal)) {
            if (!voiceChat) return;
            const allowed = voiceChat.isMember(fromUserId);
            void voiceChat.handleSignal(fromUserId, signal, allowed);
        }
    },
    onVoiceInvite: (fromUserId, fromName, inviteId) => {
        void (async () => {
            let allowed = await ensureFriendWithNode(fromUserId, 'friend_voice');
            if (!allowed) {
                // Retry once in case Level 2 Voice Chat was just unlocked moments ago
                await new Promise((r) => window.setTimeout(r, 600));
                allowed = await ensureFriendWithNode(fromUserId, 'friend_voice');
            }
            if (!allowed) return;
            const senderName =
                remoteWanderers.getPlayer(fromUserId)?.displayName || fromName || 'Friend';

            // Mutual invite: both players requested voice chat with each other — auto-join cleanly!
            if (outgoingVoiceInvite?.targetUserId === fromUserId) {
                clearOutgoingVoiceInvite(false, false);
                roomClient.sendVoiceResponse(fromUserId, inviteId, true);
                hud.showToast(`Joining voice chat with ${senderName}…`);
                return;
            }

            incomingVoiceInvite = {
                inviteId,
                fromUserId,
                fromName: senderName,
                expiresAt: Date.now() + VOICE_INVITE_TTL_MS,
            };
            syncActiveCoopBanner();
            syncFriendshipModalVoiceUi();
            void ensureVoiceChat();
            audio.init();
            audio.playLanternTone(true);
            hud.showToast(`${senderName} invited you to Voice Chat`);
        })();
    },
    onVoiceCancel: (fromUserId, inviteId) => {
        if (incomingVoiceInvite?.fromUserId === fromUserId && incomingVoiceInvite.inviteId === inviteId) {
            clearIncomingVoiceInvite();
        }
    },
    onVoiceResponse: (fromUserId, inviteId, accepted) => {
        if (outgoingVoiceInvite?.targetUserId === fromUserId && outgoingVoiceInvite.inviteId === inviteId) {
            const targetName = outgoingVoiceInvite.targetName;
            clearOutgoingVoiceInvite(false, !accepted);
            if (!accepted) {
                hud.showToast(`${targetName} declined voice chat`);
            }
        }
    },
    onVoiceRoomState: (voiceRoomId, members, endedReason) => {
        if (outgoingVoiceInvite && members.some((m) => m.userId === outgoingVoiceInvite?.targetUserId)) {
            clearOutgoingVoiceInvite(false, false);
        }
        const selfId = roomClient.getSelfUserId() ?? activeUserId ?? '';
        if (voiceRoomId || members.length > 0 || voiceChat) {
            void ensureVoiceChat()
                .then((vc) => vc.syncRoomMembers(selfId, voiceRoomId, members))
                .then(() => {
                    syncVoicePill();
                    syncFriendshipModalVoiceUi();
                })
                .catch(() => { });
        }
        if (!voiceRoomId && endedReason === 'peer_left') {
            hud.showToast('Voice room ended');
        }
    },
    onMailNotify: (fromUserId, fromName) => {
        void refreshPlayerMail();
        const sender = remoteWanderers.getPlayer(fromUserId)?.displayName || fromName || 'A friend';
        audio.init();
        audio.playResourceChime('starlight');
        hud.showToast(`${sender} left a letter in your Inbox`);
    },
    onFriendshipUnlocked: (fromUserId, nodeId) => {
        const sender = remoteWanderers.getPlayer(fromUserId)?.displayName ?? 'Wanderer';
        const label = FRIENDSHIP_NODES_BY_ID[nodeId]?.label ?? nodeId;
        if (activeUserId) {
            void fetchFriendshipUnlocks(activeUserId, fromUserId).then((nodes) => {
                friendUnlocksMap.set(fromUserId, new Set(nodes));
                if (nodes.length > 0) confirmedFriendIds.add(fromUserId);
                syncFriendsChatAvailability();
                syncScenePaperBoatsForZone(zoneManager.getCurrent());
                friendshipModal.syncUnlocksFor(fromUserId, nodes);
            });
        }
        const isStarNode = (FRIENDSHIP_NODES_BY_ID[nodeId]?.costStarlight ?? 0) > 0;
        const color = isStarNode ? 0x89b8ff : 0xffe484;
        const senderPlayer = remoteWanderers.getPlayer(fromUserId);
        if (senderPlayer && senderPlayer.zoneId === (zoneManager.getCurrent()?.id ?? 'terraceMeadow')) {
            triggerStarlightTransfer(senderPlayer.currentPos, wanderer.position, color);
        } else {
            triggerAcceptanceCelebration(fromUserId, color);
        }
        audio.playResourceChime('starlight');
        hud.showToast(`${sender} unlocked ${label} with you!`);
    },
    onMinigameMsg: (fromUserId, fromName, gameId, payload) => {
        const sender = remoteWanderers.getPlayer(fromUserId)?.displayName || fromName || 'Friend';
        const gameDef = CONSOLE_GAMES.find((g) => g.id === gameId);
        if (gameDef?.multiplayer && payload.kind === 'invite' && typeof payload.sessionId === 'string') {
            incomingSandSketchInvite = {
                gameId: gameDef.id,
                fromUserId,
                fromName: sender,
                sessionId: payload.sessionId,
                cloakColor:
                    typeof payload.cloakColor === 'string'
                        ? payload.cloakColor
                        : remoteWanderers.getPlayer(fromUserId)?.cloakColor,
            };
            pocketConsoleModal?.setPendingSandSketchInvite(incomingSandSketchInvite);
            syncActiveCoopBanner();
            audio.init();
            audio.playLanternTone(true);
            hud.showToast(`${sender} invited you to ${gameDef.title}`);
            return;
        }
        if (
            payload.kind === 'leave' &&
            incomingSandSketchInvite &&
            incomingSandSketchInvite.fromUserId === fromUserId &&
            incomingSandSketchInvite.gameId === gameId &&
            (!payload.sessionId || payload.sessionId === incomingSandSketchInvite.sessionId)
        ) {
            incomingSandSketchInvite = null;
            pocketConsoleModal?.setPendingSandSketchInvite(null);
            syncActiveCoopBanner();
        }
        pocketConsoleModal?.handleMinigameMsg(fromUserId, sender, gameId, payload);
    },
});

const entryPortal = new EntryPortal({
    onEnterWithSession: async (session) => {
        clearLocalSocialSession();
        friendUnlocksMap.clear();
        confirmedFriendIds.clear();
        const metaName =
            typeof session.user.user_metadata?.display_name === 'string' &&
                session.user.user_metadata.display_name.trim()
                ? session.user.user_metadata.display_name.trim().slice(0, 24)
                : 'Wanderer';

        if (!offlineManager.isOnline()) {
            activeUserId = null;
            activeUserEmail = null;
            activeAccessToken = null;
            activeProfile = null;
            wantsAutoReconnect = true;
            saveCachedAccount({
                userId: session.user.id,
                displayName: cachedAccount?.userId === session.user.id ? cachedAccount.displayName : metaName,
                friendCode: cachedAccount?.userId === session.user.id ? cachedAccount.friendCode : null,
                email: session.user.email ?? null,
            });
            cachedAccount = loadCachedAccount();
            const offlineName = cachedAccount?.displayName ?? metaName;
            entryPortal.setCachedAccount(offlineName);
            settingsDrawer.syncAccount(`${offlineName} · Offline`);
            syncZoneSpecialBoatVisibility(zoneManager.getCurrent());
            refreshQuest();
            syncInterfaceChrome();
            syncVoicePill();
            hud.revealMobileHud();
            hud.showToast(`Entered offline as ${offlineName}`);
            return;
        }

        wantsAutoReconnect = false;
        activeUserId = session.user.id;
        activeUserEmail = session.user.email ?? null;
        activeAccessToken = session.access_token;

        const withTimeout = <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
            Promise.race([
                p,
                new Promise<T>((resolve) => window.setTimeout(() => resolve(fallback), ms)),
            ]);

        let uploadedScoreCount = 0;
        try {
            activeProfile = await withTimeout(fetchOrCreateProfile(session.user), 5000, null);
            const dirtyOffline = isOfflineSaveDirty();
            const cloudSave = await withTimeout<Awaited<ReturnType<typeof fetchPlayerSave>> | 'timeout'>(
                fetchPlayerSave(session.user.id),
                5000,
                'timeout',
            );
            if (cloudSave !== 'timeout') {
                if (cloudSave && Object.keys(cloudSave.saveData).length > 0 && !dirtyOffline) {
                    hydrateFromCloudSave(cloudSave.saveData, cloudSave.sunmotes, cloudSave.starlight);
                    if (moonLevel > 1 || unlockedItems.size > 0 || litLanternMap.size > 0) {
                        dismissMoonGuideHint();
                    }
                } else if (cloudSave === null && !dirtyOffline) {
                    const hasLocalProgress =
                        moonLevel > 1 ||
                        unlockedItems.size > 0 ||
                        resources.sunmotes > 0 ||
                        resources.starlight > 0 ||
                        Object.keys(minigameRecords).length > 0;
                    if (!hasLocalProgress) {
                        shouldShowMoonGuideHint = true;
                        localStorage.removeItem(MOON_GUIDE_HINT_KEY);
                    }
                    const payload = buildSavePayload();
                    const saveRes = await withTimeout(
                        upsertPlayerSave(
                            session.user.id,
                            resources.sunmotes,
                            resources.starlight,
                            payload as unknown as Record<string, unknown>,
                        ),
                        5000,
                        { error: 'Timeout' },
                    );
                    if (!saveRes.error) setOfflineSaveDirty(false);
                }
            }

            const flushRes = await flushOfflineScores(session.user.id);
            uploadedScoreCount = flushRes.uploaded;
            if (uploadedScoreCount > 0) {
                mergeUploadedHighScores(flushRes.updatedHighScores);
            }

            if (dirtyOffline || uploadedScoreCount > 0) {
                const payload = buildSavePayload();
                const pushRes = await withTimeout(
                    upsertPlayerSave(
                        session.user.id,
                        resources.sunmotes,
                        resources.starlight,
                        payload as unknown as Record<string, unknown>,
                    ),
                    5000,
                    { error: 'Timeout' },
                );
                if (!pushRes.error) setOfflineSaveDirty(false);
            }
        } catch (err) {
            console.warn('Cloud sync skipped on entry:', err);
        }

        const name = activeProfile?.displayName ?? metaName;
        saveCachedAccount({
            userId: session.user.id,
            displayName: name,
            friendCode: activeProfile?.friendCode ?? null,
            email: session.user.email ?? null,
        });
        cachedAccount = loadCachedAccount();
        entryPortal.setCachedAccount(name);
        entryPortal.setSession(session, name);
        settingsDrawer.syncAccount(name, activeProfile?.friendCode ?? null);
        if (isRoomConfigured() && session.access_token && offlineManager.isOnline()) {
            roomClient.connect(activeRoomId, session.access_token);
        }
        void withTimeout(fetchFriendsList(session.user.id), 5000, []).then((list) => {
            if (activeUserId !== session.user.id) return;
            for (const f of list) {
                confirmedFriendIds.add(f.userId);
                friendUnlocksMap.set(f.userId, new Set(f.unlockedNodes));
            }
            syncFriendsChatAvailability();
            syncScenePaperBoatsForZone(zoneManager.getCurrent());
        });
        void refreshPlayerMail();
        pocketConsoleModal?.notifySyncStateChanged();
        syncZoneSpecialBoatVisibility(zoneManager.getCurrent());
        refreshQuest();
        syncInterfaceChrome();
        syncVoicePill();
        hud.revealMobileHud();
        if (uploadedScoreCount > 0) {
            const word = uploadedScoreCount === 1 ? 'score' : 'scores';
            hud.showToast(`Welcome back, ${name} · Uploaded ${uploadedScoreCount} offline ${word}`);
        } else {
            hud.showToast(`Welcome back, ${name}`);
        }
    },
    onEnterOffline: (useCachedAccount = false) => {
        activeUserId = null;
        activeProfile = null;
        activeAccessToken = null;
        wantsAutoReconnect = Boolean(useCachedAccount && cachedAccount);
        friendUnlocksMap.clear();
        confirmedFriendIds.clear();
        clearLocalSocialSession();
        screenShare?.resetAll();
        youtubeWatch?.resetAll();
        roomClient.disconnect();
        remoteWanderers.disposeAll();
        for (const key of [...roomScryProps.keys()]) {
            if (key !== 'local' && key !== getLocalScryOwnerKey()) {
                roomScryProps.delete(key);
            }
        }
        for (const key of [...roomDoubleBenches.keys()]) {
            if (key !== 'local' && key !== getLocalScryOwnerKey()) {
                roomDoubleBenches.delete(key);
            }
        }
        for (const [id, b] of [...roomPaperBoats.entries()]) {
            if (b.ownerUserId !== 'local' && b.ownerUserId !== getLocalScryOwnerKey()) {
                roomPaperBoats.delete(id);
            }
        }
        activeUserEmail = null;
        specialMusic.stop();
        syncZoneSpecialBoatVisibility(zoneManager.getCurrent());
        syncSceneScryPropsForZone(zoneManager.getCurrent());
        syncSceneDoubleBenchesForZone(zoneManager.getCurrent());
        syncSceneChristmasTreesForZone(zoneManager.getCurrent());
        syncScenePaperBoatsForZone(zoneManager.getCurrent());
        syncCustomizeProps();
        settingsDrawer.syncAccount(
            wantsAutoReconnect && cachedAccount ? `${cachedAccount.displayName} · Offline` : null,
        );
        pocketConsoleModal?.notifySyncStateChanged();
        syncInterfaceChrome();
        hud.revealMobileHud();
    },
    onVisibilityChange: (open) => {
        syncInterfaceChrome();
        syncVoicePill();
        if (open) {
            applyGraphicsQuality('low', false);
            minFrameMs = 1000 / 30;
        } else {
            applyGraphicsQuality(graphicsQuality, false);
            settingsDrawer.syncGraphics(
                graphicsQuality,
                fpsCap,
                graphicsSettings,
                renderer.getPixelRatio(),
            );
            minFrameMs = 1000 / fpsCap;
            const cur = zoneManager.getCurrent();
            if (cur) beginZoneIntroSequence(getZoneDisplayName(cur.id));
        }
    },
});

const editorParam = import.meta.env.DEV
    ? new URLSearchParams(window.location.search).get('editor')
    : null;
let isEditorMode = editorParam === '1' || editorParam === 'true';

// Zone Manager
const sampleWaterObstacleHeight = (
    nav: ZoneNavigationContext,
    x: number,
    z: number,
    tideY: number,
): number => {
    let h = nav.getSurfaceHeight(x, z, false);
    for (const c of nav.colliders) {
        if (Math.hypot(x - c.x, z - c.z) <= c.r + 0.15) {
            if (c.bottomY === undefined || c.bottomY <= tideY + 0.3) {
                h = Math.max(h, c.topY ?? tideY + 1.0);
            }
        }
    }
    const piers = nav.extraPiers
        ? nav.pier
            ? [nav.pier, ...nav.extraPiers]
            : nav.extraPiers
        : nav.pier
            ? [nav.pier]
            : [];
    for (const p of piers) {
        const loc = p.getLocal(x, z);
        if (
            loc.u >= 0 &&
            loc.u <= p.config.length &&
            Math.abs(loc.v) <= p.config.halfWidth + 0.2
        ) {
            h = Math.max(h, p.getDeckY(loc.u));
        }
    }
    return h;
};

function getGlassLanternProgress(): { lit: number; total: number } {
    let lit = 0;
    let total = 0;
    for (const zId of GLASS_FLATS_ZONES) {
        const ids = GLASS_FLATS_LANTERN_IDS[zId] ?? [];
        const litSet = litLanternMap.get(zId);
        total += ids.length;
        for (const id of ids) {
            if (litSet?.has(id)) lit++;
        }
    }
    return { lit, total };
}

function getCoralLanternProgress(): { lit: number; total: number } {
    let lit = 0;
    let total = 0;
    for (const zId of CORAL_WOODS_ZONES) {
        const ids = CORAL_WOODS_LANTERN_IDS[zId] ?? [];
        const litSet = litLanternMap.get(zId);
        total += ids.length;
        for (const id of ids) {
            if (litSet?.has(id)) lit++;
        }
    }
    return { lit, total };
}

function getAllValleyLanternProgress(): { lit: number; total: number } {
    let lit = 0;
    let total = 0;
    for (const zId of SUNKEN_VALLEY_ZONES) {
        const ids = SUNKEN_VALLEY_LANTERN_IDS[zId] ?? [];
        const litSet = litLanternMap.get(zId);
        total += ids.length;
        for (const id of ids) {
            if (litSet?.has(id)) lit++;
        }
    }
    return { lit, total };
}

function getTotalUnclaimedMomentRewards(): number {
    let unclaimedMoments = 0;
    for (const id of unlockedMoments) {
        if (!claimedMoments.has(id)) unclaimedMoments++;
    }
    return unclaimedMoments + pendingStarlightZones.size;
}

function syncZonePendingStarlight(zone: ZoneInstance): boolean {
    if (
        zone.moments.length === 0 ||
        completedMomentZones.has(zone.id) ||
        pendingStarlightZones.has(zone.id)
    ) {
        return false;
    }
    if (!zone.moments.every((m) => unlockedMoments.has(m.id))) return false;
    pendingStarlightZones.add(zone.id);
    return true;
}

function syncMomentRewardsUi(zone: ZoneInstance | null = zoneManager.getCurrent()): void {
    let totalUnclaimedSunmotes = 0;
    for (const id of unlockedMoments) {
        if (!claimedMoments.has(id)) totalUnclaimedSunmotes++;
    }
    const totalUnclaimed = totalUnclaimedSunmotes + pendingStarlightZones.size;
    const unreadInbox = getUnreadInboxCount();
    hud.setMomentsBadge(totalUnclaimed + unreadInbox);
    unifiedMenu.setMomentsBadge(totalUnclaimed);
    unifiedMenu.setInboxBadge(unreadInbox);
    if (!zone) return;

    let currentUnclaimedSunmotes = 0;
    for (const m of zone.moments) {
        if (unlockedMoments.has(m.id) && !claimedMoments.has(m.id)) {
            currentUnclaimedSunmotes++;
        }
    }
    const currentZoneStarlightPending = pendingStarlightZones.has(zone.id) ? 1 : 0;
    latestFieldJournalView = {
        zoneId: zone.id,
        moments: zone.moments,
        unlockedIds: unlockedMoments,
        claimedIds: claimedMoments,
        zoneStarlightClaimed: completedMomentZones.has(zone.id),
        otherUnclaimedSunmotes: Math.max(0, totalUnclaimedSunmotes - currentUnclaimedSunmotes),
        otherUnclaimedStarlight: Math.max(0, pendingStarlightZones.size - currentZoneStarlightPending),
        valleyArtifactsFound,
    };
    if (fieldJournal) {
        fieldJournal.render(latestFieldJournalView);
    } else if (unifiedMenu.isOpen() && unifiedMenu.getTab() === 'moments') {
        void ensureFieldJournal().catch(() => { });
    }
}

const zoneManager: ZoneManager = new ZoneManager({
    water,
    atmosphere,
    weather,
    interactables,
    projectiles,
    wanderer,
    buildContext: {
        scene,
        isLanternLit: (zoneId: ZoneId, lanternId: string) =>
            litLanternMap.get(zoneId)?.has(lanternId) ?? false,
        toggleLantern: (zoneId: ZoneId, lanternId: string) => {
            let set = litLanternMap.get(zoneId);
            if (!set) {
                set = new Set();
                litLanternMap.set(zoneId, set);
            }
            const nextLit = !set.has(lanternId);
            if (nextLit) set.add(lanternId);
            else set.delete(lanternId);
            persist();
            if (isWorldSyncEligible()) {
                const friends = getOnlineFriendIdsWithChat();
                if (friends.length > 0) {
                    roomClient.sendWorldLantern(friends, zoneId, lanternId, nextLit);
                }
            }
            hud.flashLanternProgress(zoneManager.getCurrent()?.getLanternProgress?.() ?? null);
            refreshQuest();
            return nextLit;
        },
        areAllLanternsLit: (zoneId: ZoneId, lanternIds: readonly string[]) => {
            const set = litLanternMap.get(zoneId);
            return Boolean(set && lanternIds.every((id) => set.has(id)));
        },
        isHighTide: () => tide.highTide,
        getTideLevel: () => tide.tideLevel,
        getPlayerY: () => wanderer.position.y,
        toggleTide: (onCameraReady?: () => void) => {
            const currentEffective: TideLevel = pendingTideTarget ?? tide.tideLevel;
            const nextLevel: TideLevel = currentEffective === 'high' ? 'low' : 'high';
            const nextHigh = nextLevel === 'high';
            pendingTideTarget = nextLevel;
            tideOverviewTimer = 3.8;
            pendingTideReveal = () => {
                tide.setTideLevel(nextLevel);
                deepTideSource = null;
                syncHudWeather();
                refreshQuest();
                if (isWorldSyncEligible()) {
                    const friends = getOnlineFriendIdsWithChat();
                    if (friends.length > 0) {
                        roomClient.sendWorldTide(friends, nextHigh, nextLevel);
                    }
                }
                sendMoonLinkAbility('tide', undefined, nextHigh, nextLevel);
                onCameraReady?.();
            };
            return nextHigh;
        },
        setDeepTide: (onCameraReady?: () => void) => {
            pendingTideTarget = 'deep';
            tideOverviewTimer = 3.8;
            pendingTideReveal = () => {
                tide.setTideLevel('deep');
                deepTideSource = zoneManager.getCurrent()?.id ?? null;
                if (deepTideSource) {
                    const owner = SUNKEN_LOWER_TO_UPPER[deepTideSource] ?? deepTideSource;
                    if (SUNKEN_VALLEY_ZONES.includes(owner)) drainedValleyLevels.add(owner);
                }
                audio.init();
                audio.playDeepTideDrain();
                syncHudWeather();
                refreshQuest();
                if (isWorldSyncEligible()) {
                    const friends = getOnlineFriendIdsWithChat();
                    if (friends.length > 0) {
                        roomClient.sendWorldTide(friends, false, 'deep');
                    }
                }
                sendMoonLinkAbility('tide', undefined, false, 'deep');
                onCameraReady?.();
            };
            return 'deep';
        },
        toggleDeepTide: (
            zoneId: ZoneId,
            onCameraReady?: () => void,
            bellOrigin?: { readonly x: number; readonly y: number; readonly z: number },
        ) => {
            const currentEffective: TideLevel = pendingTideTarget ?? tide.tideLevel;
            const nextLevel: TideLevel = currentEffective === 'deep' ? 'high' : 'deep';
            const nextHigh = nextLevel === 'high';

            const applyTideChange = (): void => {
                tide.setTideLevel(nextLevel);
                deepTideSource = nextLevel === 'deep' ? zoneId : null;
                const levelOwner = SUNKEN_LOWER_TO_UPPER[zoneId] ?? zoneId;
                if (SUNKEN_VALLEY_ZONES.includes(levelOwner)) {
                    if (nextLevel === 'deep') drainedValleyLevels.add(levelOwner);
                    else drainedValleyLevels.delete(levelOwner);
                }
                audio.init();
                if (nextLevel === 'deep') audio.playDeepTideDrain();
                else audio.playWindChime(0.24, 2);
                syncHudWeather();
                refreshQuest();
                if (isWorldSyncEligible()) {
                    const friends = getOnlineFriendIdsWithChat();
                    if (friends.length > 0) {
                        roomClient.sendWorldTide(friends, nextHigh, nextLevel);
                    }
                }
                sendMoonLinkAbility('tide', undefined, nextHigh, nextLevel);
                onCameraReady?.();
            };

            if (nextLevel === 'deep') {
                pendingTideTarget = null;
                pendingTideReveal = null;
                tideOverviewTimer = 0;
                closeAllDrawers();
                moonGuideWisp.cancel();
                hud.setCinematicMode(true);
                const anchorX = bellOrigin ? bellOrigin.x * 0.45 : 0;
                const anchorZ = bellOrigin ? bellOrigin.z * 0.45 + 1.8 : 1.8;
                cinematic.play({
                    duration: 5.4,
                    peakTime: 0.45,
                    hideHud: true,
                    skippable: true,
                    camera: {
                        anchor: new THREE.Vector3(anchorX, -0.45, anchorZ),
                        lookAtOffsetY: -1.45,
                        distance: 14.2,
                        startAngle: 0.35,
                        orbitDelta: 0.58,
                        startHeight: 5.4,
                        peakHeight: 2.9,
                        fov: 46,
                        blendIn: 0.85,
                        blendOut: 1.15,
                    },
                    onStart: () => {
                        applyTideChange();
                    },
                    onComplete: () => {
                        hud.setCinematicMode(false);
                    },
                });
                return nextLevel;
            }

            pendingTideTarget = nextLevel;
            tideOverviewTimer = 2.6;
            pendingTideReveal = applyTideChange;
            return nextLevel;
        },
        hasWaterWalk: () => hasActiveWaterWalk(),
        unlockWaterWalk: () => {
            if (saveData.waterWalkUnlocked) return;
            saveData.waterWalkUnlocked = true;
            syncWaterWalkBlessing();
            persist();
            sendMoonLinkAbilitySnapshot(true);
            audio.playMilestoneCue();
            hud.showToast('Blessing Awakened — You can now walk across water');
            refreshQuest();
        },
        revokeWaterWalk: (silent = false) => {
            if (!saveData.waterWalkUnlocked && !isTimedWaterWalkActive()) return;
            saveData.waterWalkUnlocked = false;
            moonWaterWalkUntilMs = 0;
            wasTimedWaterWalkActive = false;
            syncWaterWalkBlessing();
            persist();
            sendMoonLinkAbilitySnapshot(true);
            audio.playToriiAbsorb();
            if (!silent) {
                hud.showToast("The dark torii absorbs your Tidewalker's Blessing", {
                    priority: 'high',
                    clearOnZoneChange: true,
                });
            }
            refreshQuest();
        },
        showToast: (message: string, options) => hud.showToast(message, options),
        playCinematic: (spec) => {
            closeAllDrawers();
            moonGuideWisp.cancel();
            tideOverviewTimer = 0;
            pendingTideReveal = null;
            pendingTideTarget = null;
            cinematic.play({
                ...spec,
                onStart: () => {
                    if (spec.hideHud !== false) hud.setCinematicMode(true);
                    spec.onStart?.();
                },
                onComplete: () => {
                    wanderer.setCinematicPose(null);
                    hud.setCinematicMode(false);
                    spec.onComplete?.();
                },
            });
        },
        requestZoneTransition: (targetZone, spawnOverride) => {
            const targetOwner = SUNKEN_LOWER_TO_UPPER[targetZone];
            const currentId = zoneManager.getCurrent()?.id;
            // Only gate descending from a level's own upper Watchtower zone into its submerged lower zone.
            // Backtracking to a previous level (or any level already drained on this valley visit) is always allowed.
            if (
                !spawnOverride &&
                targetOwner &&
                currentId === targetOwner &&
                tide.tideLevel !== 'deep' &&
                !drainedValleyLevels.has(targetOwner)
            ) {
                const nowMs = performance.now();
                if (nowMs - lastSubmergedGateToastAt > 3000) {
                    lastSubmergedGateToastAt = nowMs;
                    hud.showToast('The valley below is still submerged — ring the Watchtower Bell first.');
                }
                return false;
            }
            zoneManager.transitionTo(targetZone, spawnOverride, (faded) => hud.setZoneFade(faded));
            return true;
        },
        unlockMoment: (momentId: string) => {
            if (unlockedMoments.has(momentId)) return false;
            unlockedMoments.add(momentId);
            const currentZone = zoneManager.getCurrent();
            const zoneReady = currentZone ? syncZonePendingStarlight(currentZone) : false;
            persist();
            audio.init();
            if (zoneReady) {
                audio.playMilestoneCue();
            } else {
                audio.playWindChime(0.2, 2);
            }
            syncMomentRewardsUi(currentZone);
            hud.revealMobileHud();
            return true;
        },
        toggleSit: (spot) => wanderer.toggleSit(spot),
        isPlayerSitting: () => wanderer.sitting,
        batchStaticFoliage: () => !isEditorMode,
        isLowQuality: () => graphicsSettings.effects === 'low',
        getEffectsQuality: () => activeGraphicsSettings.effects,
        useSimpleFoliageMaterials: () => true,
        spawnRipple: (x, z, strength = 1.0) => water.spawnRipple(x, z, strength),
        canSkipStoneAt: (ox, oz) => {
            const currentZone = zoneManager.getCurrent();
            if (!currentZone) return false;
            return (
                findWaterSkipTarget({
                    originX: ox,
                    originZ: oz,
                    tideY: tide.currentY,
                    getHeight: (x, z) =>
                        sampleWaterObstacleHeight(currentZone.navigation, x, z, tide.currentY),
                }) !== null
            );
        },
        launchSkippedStone: (ox, oz) => {
            const currentZone = zoneManager.getCurrent();
            return projectiles.launchSkippedStone(
                ox,
                oz,
                tide.currentY,
                projectileCallbacks,
                currentZone
                    ? (x, z) =>
                        sampleWaterObstacleHeight(currentZone.navigation, x, z, tide.currentY)
                    : undefined,
            );
        },
        playLanternTone: (lit, x, z) => audio.playLanternTone(lit, x, z),
        playWindChime: (vol, count, x, z) => audio.playWindChime(vol, count, x, z),
        playWaterPlop: (pitch, vol, x, z) => audio.playWaterPlop(pitch, vol, x, z),
        playDistantBird: (vol, x, z) => audio.playDistantBird(vol, x, z),
        playJellyfishBounce: (x, z) => audio.playJellyfishBounce(x, z),
        playShrinePrayer: (x, z) => audio.playShrinePrayer(x, z),
        playWatchtowerBell: (x, z) => audio.playWatchtowerBell(x, z),
        playBambooSpring: (x, z) => audio.playBambooSpring(x, z),
        playDeepTideDrain: () => audio.playDeepTideDrain(),
        playMemoryApparition: (x, z) => audio.playMemoryApparition(x, z),
        openShrineModal: (shrinePos, shrineKind = 'forest') => {
            closeAllDrawers();
            shrineModal.setShrineKind(shrineKind);
            if (shrinePos) {
                wanderer.startPraying(shrinePos.x, shrinePos.z);
                shrineCamAnchor ??= new THREE.Vector3();
                shrineCamAnchor.set(shrinePos.x, shrinePos.y, shrinePos.z);
                lastShrinePos = new THREE.Vector3(shrinePos.x, shrinePos.y, shrinePos.z);
                const { coralCollected, glassCollected, valleyCollected } = getStageWispTotals();
                const carriedCoral = Math.max(0, coralCollected - offeredForestWisps);
                const carriedGlass = Math.max(0, glassCollected - glassFlatsOfferedWisps);
                const carriedValley = Math.max(0, valleyCollected - valleyOfferedWisps);
                const carriedTotal =
                    moonLevel >= 3 ? carriedValley : moonLevel >= 2 ? carriedGlass : carriedCoral;
                if (carriedCoral > 0 || carriedGlass > 0 || carriedValley > 0) {
                    forestWispSystem.launchShrineOffering(
                        wanderer.position,
                        new THREE.Vector3(shrinePos.x, shrinePos.y, shrinePos.z),
                        Math.max(1, carriedCoral + carriedGlass + carriedValley),
                    );
                    offeredForestWisps = coralCollected;
                    glassFlatsOfferedWisps = glassCollected;
                    valleyOfferedWisps = valleyCollected;
                    persist();
                    refreshQuest();
                    audio.playShrinePrayer(shrinePos.x, shrinePos.z);
                    if (moonLevel >= 3) {
                        hud.showToast(
                            `Offered soul wisps to the shrine (${valleyOfferedWisps} / ${MOON_LV4_WISP_COST})`,
                        );
                    } else if (moonLevel >= 2) {
                        hud.showToast(
                            `Offered wisps to the shrine (${glassFlatsOfferedWisps} / ${MOON_LV3_WISP_COST})`,
                        );
                    } else if (carriedTotal > 0 || offeredForestWisps > 0) {
                        hud.showToast(
                            `Offered wisps to the shrine (${offeredForestWisps} / ${MOON_LV2_WISP_COST})`,
                        );
                    }
                }
            }
            shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
            shrineModal.syncFogClearRemaining(getWoodsFogClearRemainingMs());
            shrineModal.syncStillMirrorRemaining(getStillMirrorRemainingMs());
            syncMoonShrineState();
            syncMomentRewardsUi(zoneManager.getCurrent());
            shrineModal.setOpen(true);
            syncInterfaceChrome();
            hud.revealMobileHud();
        },
        hasCoralTeleport: () => Boolean(saveData.coralTeleportUnlocked),
        hasGlassTeleport: () => Boolean(saveData.glassFlatsTeleportUnlocked),
        hasValleyTeleport: () => Boolean(saveData.valleyTeleportUnlocked),
        unlockCoralTeleport: () => {
            if (saveData.coralTeleportUnlocked) return;
            saveData.coralTeleportUnlocked = true;
            persist();
            audio.playMilestoneCue();
            hud.showToast('Coral Isle Pavilion Wayfinder awakened!');
            refreshQuest();
        },
        unlockGlassTeleport: () => {
            if (saveData.glassFlatsTeleportUnlocked) return;
            saveData.glassFlatsTeleportUnlocked = true;
            persist();
            audio.playMilestoneCue();
            hud.showToast('Glass Flats Pavilion Wayfinder awakened!', { priority: 'high' });
            refreshQuest();
        },
        unlockValleyTeleport: () => {
            if (saveData.valleyTeleportUnlocked) return;
            saveData.valleyTeleportUnlocked = true;
            persist();
            audio.playMilestoneCue();
            hud.showToast('Old Schoolyard Pavilion Wayfinder awakened!', { priority: 'high' });
            refreshQuest();
        },
        getValleyLanternProgress,
        getAllValleyLanternProgress,
        onValleyLanternToggled: (zoneId, _lanternId, isNowLit) => {
            if (!SUNKEN_VALLEY_ZONES.includes(zoneId)) return;
            const prog = getAllValleyLanternProgress();
            if (
                isNowLit &&
                prog.total > 0 &&
                prog.lit >= prog.total &&
                !saveData.valleyTeleportUnlocked
            ) {
                audio.playMilestoneCue();
                hud.showToast(
                    'All Sunken Valley lanterns lit — inspect the Old Schoolyard Pavilion Wayfinder to unlock travel!',
                    { priority: 'high' },
                );
            }
            refreshQuest();
        },
        isValleyBellUnlocked,
        onValleyBellRung: (zoneId) => {
            if (!isValleyBellUnlocked(zoneId)) {
                const prog = getValleyLanternProgress(zoneId);
                hud.showToast(
                    `Light every lantern in this zone (${prog.lit}/${prog.total}) to ring the Watchtower Bell`,
                );
                return false;
            }
            if (!unlockedValleyBells.has(zoneId)) {
                unlockedValleyBells.add(zoneId);
                persist();
                refreshQuest();
                syncMoonShrineState();
            }
            return true;
        },
        onValleyArtifactInspected: (variant, x, y, z, yaw) => {
            const facePlayerYaw = Math.atan2(wanderer.position.x - x, wanderer.position.z - z);
            // Step the Wanderer back and slightly off-axis so they watch clearly without blocking the camera
            const curZone = zoneManager.getCurrent();
            wanderer.clearPath();
            const standAngle = facePlayerYaw + 0.72;
            const standDist = 2.55;
            const standX = THREE.MathUtils.clamp(x + Math.sin(standAngle) * standDist, -10.8, 10.8);
            const standZ = THREE.MathUtils.clamp(z + Math.cos(standAngle) * standDist, -10.8, 10.8);
            const standY = curZone ? curZone.navigation.getTerrainHeight(standX, standZ) : y;
            if (standY >= tide.currentY - 0.12) {
                wanderer.position.set(standX, standY, standZ);
                wanderer.group.position.copy(wanderer.position);
                wanderer.facing = Math.atan2(x - standX, z - standZ);
                wanderer.group.rotation.y = wanderer.facing;
            }
            valleyMemoryApparition.playAt(variant, x, y, z, facePlayerYaw - 0.18);
            const firstFind = !valleyArtifactsFound.has(variant);
            if (firstFind) {
                valleyArtifactsFound.add(variant);
                if (variant === 'pocketConsole') {
                    pocketConsoleUnlocked = true;
                    syncCustomizeProps();
                }
                persist();
                syncMomentRewardsUi(zoneManager.getCurrent());
            }
            const spec = VALLEY_ARTIFACTS.find((a) => a.id === variant);
            const msg = spec
                ? variant === 'pocketConsole' && firstFind
                    ? `${spec.title} recovered — Pocket Console added to Customize › Props`
                    : `${spec.title} — ${spec.vignette}`
                : `Memory stirred — ${variant}`;
            closeAllDrawers();
            const memoryAnchor = new THREE.Vector3(x, y, z);
            const framing =
                variant === 'rainCharm'
                    ? { lookY: 0.92, dist: 2.65 }
                    : variant === 'pocketWatch'
                        ? { lookY: 0.88, dist: 2.55 }
                        : variant === 'pocketConsole'
                            ? { lookY: 0.62, dist: 2.45 }
                            : variant === 'riceBowl'
                                ? { lookY: 0.64, dist: 2.25 }
                                : { lookY: 0.58, dist: 2.2 };
            const cutsceneDurationSec = 5.8;
            cinematic.play({
                duration: cutsceneDurationSec,
                peakTime: 0.32,
                camera: {
                    anchor: memoryAnchor,
                    lookAtOffsetY: framing.lookY,
                    distance: framing.dist,
                    startAngle: facePlayerYaw - 0.38,
                    orbitDelta: 0.54,
                    startHeight: framing.lookY + 0.34,
                    peakHeight: framing.lookY + 0.48,
                    fov: 34,
                    blendIn: 0.72,
                    blendOut: 0.9,
                },
                onStart: () => {
                    hud.setCinematicMode(true);
                    hud.showToast(msg, {
                        priority: 'high',
                        durationMs: Math.round(cutsceneDurationSec * 1000),
                        cinematic: true,
                    });
                },
                onPeak: () => {
                    sparkBursts.spawn(x, y + 0.75, z, 0x7cf7e4);
                },
                onComplete: () => {
                    hud.setCinematicMode(false);
                },
            });
            void yaw;
        },
        openTeleportMap: () => {
            closeAllDrawers();
            renderTeleportList();
            setTeleportOpen(true);
            syncInterfaceChrome();
            hud.revealMobileHud();
        },
        getCoralLanternProgress,
        onCoralLanternToggled: (zoneId, _lanternId, isNowLit) => {
            if (!CORAL_WOODS_ZONES.includes(zoneId)) return;
            const prog = getCoralLanternProgress();
            if (isNowLit && prog.total > 0 && prog.lit >= prog.total && !saveData.coralTeleportUnlocked) {
                audio.playMilestoneCue();
                hud.showToast(
                    'All Coral Isle lanterns lit — inspect the Innermost Woods Pavilion Wayfinder to unlock travel!',
                );
            }
            refreshQuest();
        },
        resetTidewalkCooldown,
        getGlassLanternProgress,
        onGlassLanternToggled: (zoneId, _lanternId, isNowLit) => {
            if (!GLASS_FLATS_ZONES.includes(zoneId)) return;
            const prog = getGlassLanternProgress();
            if (
                isNowLit &&
                prog.total > 0 &&
                prog.lit >= prog.total &&
                !saveData.glassFlatsTeleportUnlocked
            ) {
                audio.playMilestoneCue();
                hud.showToast(
                    'All Glass Flats Mirror Lanterns lit — inspect the Mirror Basin Pavilion Wayfinder to unlock travel!',
                    { priority: 'high' },
                );
            }
            refreshQuest();
        },
        hasLunarShard: () => Boolean(saveData.lunarShardCollected),
        collectLunarShard: () => {
            if (saveData.lunarShardCollected) return;
            saveData.lunarShardCollected = true;
            persist();
            audio.init();
            audio.playMoonAscensionPeak(wanderer.position.x, wanderer.position.z);
            sparkBursts.spawn(wanderer.position.x, wanderer.position.y + 1.1, wanderer.position.z, 0xb6e8ff);
            hud.showToast('Claimed the Lunar Shard — offer wisps at a Shrine to awaken Moon Level 3!', {
                priority: 'high',
            });
            syncMoonShrineState();
            syncMomentRewardsUi(zoneManager.getCurrent());
            refreshQuest();
        },
        isStillMirrorActive: () => getStillMirrorRemainingMs() > 0,
        hasNocturnalResonance: () => moonLevel >= 3,
        onScryingCrystalInteract: () => {
            openScryingModal();
        },
        getScryingState: resolveScryingState,
        hasInstrument: (id) => unlockedInstruments.has(id),
        collectInstrument: (id) => {
            if (unlockedInstruments.has(id)) return;
            unlockedInstruments.add(id);
            persist();
            audio.init();
            audio.playMilestoneCue();
            customizeDrawer.syncInstruments(unlockedInstruments, wanderer.playingInstrument);
            hud.showToast(`Found ${INSTRUMENTS[id].label} — open Menu › Customize to play`);
        },
        isEditorActive: () => Boolean(sceneEditor?.isActive),
        getMoonLevel: () => moonLevel,
        isQuestCompleted: (questId) => isQuestCompletedById(questId, buildQuestContext()),
        getMoonWorldPosition: (out) => moonGuideWisp.getWorldPosition(out),
        isSpecialBoatPlayer: () => areSpecialBoatsVisible(),
        onPaperBoatInteract: (boat) => handleZonePaperBoatInteract(boat),
    },
    onZoneLoadFailed: () => {
        hud.showToast(
            offlineManager.isOnline()
                ? 'Could not load that island. Please try again.'
                : 'Island isn’t saved offline yet — download Offline World in Settings while online.',
        );
    },
    onZoneLoaded: (zone) => {
        boatsStillVisibleUntilZoneChange = false;
        if (specialBoatQuestCompleted && specialMusic.isPlaying()) {
            specialMusic.fadeOutAndStop(1500);
        }
        const wasMoonFollowing = moonLinkFollowingTransition;
        moonLinkFollowingTransition = false;
        cinematic.cancel();
        wanderer.setCinematicPose(null);
        wanderer.stopPraying();
        updateFogClearLights(undefined, 0, 0);
        pavilionCamBlend = 0;
        lastPavilionAnchor = null;
        tideOverviewTimer = 0;
        pendingTideReveal = null;
        pendingTideTarget = null;
        const inValley = SUNKEN_VALLEY_ZONES.includes(zone.id);
        if (!inValley) {
            drainedValleyLevels.clear();
        }
        const lowerOwner = SUNKEN_LOWER_TO_UPPER[zone.id];
        const levelOwner = lowerOwner ?? zone.id;
        if (lowerOwner) {
            drainedValleyLevels.add(lowerOwner);
        }
        if (inValley && (lowerOwner || drainedValleyLevels.has(levelOwner))) {
            if (tide.tideLevel !== 'deep') {
                tide.setTideLevel('deep');
                tide.currentY = tide.targetY;
            }
            water.uniforms.uTideY.value = tide.currentY;
            water.mesh.position.y = tide.currentY;
            const groundY = zone.navigation.getSurfaceHeight(
                wanderer.position.x,
                wanderer.position.z,
                wanderer.onPier,
            );
            const hasExplicitSpawnY =
                typeof zone.spawnPoint.y === 'number' ||
                Object.values(zone.terrain?.entrySpawns ?? {}).some(
                    (sp) =>
                        typeof sp.y === 'number' &&
                        Math.hypot(sp.x - wanderer.position.x, sp.z - wanderer.position.z) < 0.25,
                );
            if (!hasExplicitSpawnY) {
                const snappedY =
                    wanderer.waterWalkUnlocked && !wanderer.onPier
                        ? Math.max(groundY, tide.currentY + 0.03)
                        : groundY;
                wanderer.spawnAt(
                    wanderer.position.x,
                    wanderer.position.z,
                    snappedY,
                    wanderer.facing,
                    wanderer.onPier,
                );
            }
            deepTideSource = levelOwner;
            syncHudWeather();
        } else if (tide.tideLevel === 'deep' && deepTideSource !== 'moon') {
            const allowed = deepTideSource ? DEEP_TIDE_CARRY_MAP[deepTideSource] : undefined;
            if (!allowed || !allowed.includes(zone.id)) {
                tide.setTideLevel('high');
                tide.currentY = tide.targetY;
                deepTideSource = null;
                syncHudWeather();
            }
        }
        hud.setCinematicMode(false);
        hud.onZoneChanged();
        moonGuideWisp.cancel();
        moonDrownTimer = 0;
        waterEscapeTimer = 0;
        wanderer.saltWaterMode = zone.theme === 'saltflats';
        hud.syncWaterDrownTimer(0, WATER_ESCAPE_SECONDS, false);
        wanderer.setDrowning(false);
        closeMoonReviveModal();
        kitsuneCinematicActive = false;
        kitsuneSfxStage = 0;
        kitsuneMaiden.hide();
        moonGuideWisp.setMoonLevel(moonLevel);
        syncWaterWalkBlessing();
        syncInterfaceChrome();
        const zoneDisplayName = getZoneDisplayName(zone.id);
        hud.setZoneName(zoneDisplayName);
        audio.setInstrumentEcho(getZoneInstrumentEcho(zone.id));
        if (!entryPortal.isOpen()) awaitingZoneBanner = true;
        if (CORAL_WOODS_ZONES.includes(zone.id) && !saveData.coralIsleReached) {
            saveData.coralIsleReached = true;
            persist();
        }
        if (!visitedZonesSet.has(zone.id)) {
            visitedZonesSet.add(zone.id);
            persist();
        }
        fixedCamTarget = zone.fixedCameraTarget.clone();
        camTarget.copy(fixedCamTarget);
        if (moonLinkedPartnerId && !wasMoonFollowing) {
            moonLinkJustSentZoneAt = performance.now();
            roomClient.sendRtcSignal(moonLinkedPartnerId, {
                channel: 'moon_link',
                kind: 'zone',
                zoneId: zone.id,
                x: wanderer.position.x,
                z: wanderer.position.z,
                facing: wanderer.facing,
            });
        }
        syncZoomLimits(zone.worldSize);
        if (syncZonePendingStarlight(zone)) {
            persist();
        }
        syncMomentRewardsUi(zone);
        refreshQuest();
        if (!entryPortal.isOpen()) {
            beginZoneIntroSequence(zoneDisplayName);
        }
        const zoneCleared =
            CORAL_WOODS_ZONES.includes(zone.id) && getWoodsFogClearRemainingMs() > 0;
        woodsFogClearBlend = zoneCleared ? 1 : 0;
        zone.terrain?.setFogClearProgress?.(woodsFogClearBlend);
        atmosphere.setFogClearBlend(woodsFogClearBlend);
        remoteWanderers.setActiveZone(zone.id);
        pushLocalRoomState(true);
        resourceSystem.loadForZone(
            zone,
            collectedSpotMap.get(zone.id),
            Math.floor(cycleElapsed / FULL_DAY_CYCLE_SECONDS),
            atmosphere.isRaining(),
        );
        syncZoneWisps(zone);
        rareMomentSystem.onZoneUnload();
        syncWinterZoneOverlay(zone, true);
        syncSceneScryPropsForZone(zone);
        syncSceneDoubleBenchesForZone(zone);
        syncSceneChristmasTreesForZone(zone);
        syncScenePaperBoatsForZone(zone);
        syncZoneSpecialBoatVisibility(zone);
        syncCustomizeProps();
        sceneEditor?.clearOnZoneChange();
    },
});

let sceneEditor: import('./editor/SceneEditor').SceneEditor | null = null;
const EDITOR_RESUME_KEY = 'lowtide_editor_resume_v1';
interface EditorResumeState {
    zoneId: ZoneId;
    x: number;
    z: number;
    facing: number;
    onPier: boolean;
    open: boolean;
}

let pendingResume: EditorResumeState | null = null;
let toggleEditorFn: (() => void) | null = null;

if (import.meta.env.DEV) {
    let editorPromise: Promise<import('./editor/SceneEditor').SceneEditor> | null = null;
    const toggleEditor = (): void => {
        if (!isEditorMode) {
            isEditorMode = true;
            const cur = zoneManager.getCurrent();
            if (cur) zoneManager.loadZone(cur.id);
        }
        editorPromise ??= import('./editor/SceneEditor').then(
            ({ SceneEditor }) =>
            (sceneEditor = new SceneEditor({
                scene,
                domElement: renderer.domElement,
                getCamera: () => activeCamera,
                getZone: () => zoneManager.getCurrent(),
                getZones: () => zoneManager.getRegisteredZones(),
                switchZone: (id) => {
                    void zoneManager.loadZoneAsync(id);
                },
                registerZone: (data) => {
                    zoneManager.register(buildCustomZoneDefinition(data));
                    zoneManager.loadZone(data.id);
                },
                getSpawnOrigin: () => camTarget,
                onTerrainPainted: () => {
                    const z = zoneManager.getCurrent();
                    if (!z) return;
                    water.rebuildHeightMap({
                        worldSize: z.worldSize,
                        getTerrainHeight: z.navigation.getTerrainHeight,
                        getFoamMask: (x, zPos) => z.getFoamMask(x, zPos),
                    });
                },
                getWaterWalk: () => wanderer.waterWalkUnlocked,
                setWaterWalk: (enabled) => {
                    wanderer.setWaterWalk(enabled);
                    saveData.waterWalkUnlocked = enabled;
                    persist();
                },
                getNoClip: () => wanderer.noClip,
                setNoClip: (enabled) => {
                    wanderer.noClip = enabled;
                },
                getSpeedMultiplier: () => wanderer.speedMultiplier,
                setSpeedMultiplier: (mult) => {
                    wanderer.speedMultiplier = mult;
                },
                getResources: () => ({
                    sunmotes: resources.sunmotes,
                    starlight: resources.starlight,
                }),
                setResources: (sunmotes, starlight) => {
                    resources.sunmotes = Math.max(0, Math.floor(sunmotes));
                    resources.starlight = Math.max(0, Math.floor(starlight));
                    hud.syncResources(resources.sunmotes, resources.starlight);
                    persist();
                },
                resetCooldowns: () => {
                    moonTideCooldownUntilMs = 0;
                    moonWaterWalkCooldownUntilMs = 0;
                    persist();
                    if (moonDrawer.isOpen()) syncMoonDrawer(Date.now());
                },
                getVoicePillPreview: () => devVoicePillPreview,
                setVoicePillPreview: (enabled) => {
                    devVoicePillPreview = enabled;
                    voicePillCollapsed = null;
                    syncVoicePill();
                },
                getHighTide: () => tide.highTide,
                setHighTide: (high) => {
                    tide.setHighTide(high);
                    syncHudWeather();
                },
                getTimeOfDaySeconds: () => editorCycleSecondsOverride,
                getLiveCycleSeconds: () => getSyncedCycleSeconds(),
                setTimeOfDaySeconds: (seconds) => {
                    editorCycleSecondsOverride = seconds;
                    cycleElapsed =
                        seconds !== null ? seconds : getSyncedCycleSeconds();
                    timeMode = atmosphere.getCurrentPhase(cycleElapsed);
                    syncHudWeather();
                    syncMoonShrineState();
                    syncMomentRewardsUi(zoneManager.getCurrent());
                },
                getUnlockedItems: () => new Set([...unlockedItems, ...unlockedInstruments]),
                setItemUnlocked: (itemId, unlocked) => {
                    if (unlocked) {
                        unlockedItems.add(itemId);
                        if (isInstrumentId(itemId)) unlockedInstruments.add(itemId);
                    } else {
                        unlockedItems.delete(itemId);
                        if (isInstrumentId(itemId)) unlockedInstruments.delete(itemId);
                        if (saveData.cloakColor === itemId && isAppearanceLocked(itemId)) {
                            saveData.cloakColor = 'terracotta';
                            wanderer.setCloak('terracotta');
                            customizeDrawer.syncCloak('terracotta');
                        }
                        if (saveData.outfit === itemId && isAppearanceLocked(itemId)) {
                            saveData.outfit = DEFAULT_OUTFIT_ID;
                            wanderer.setOutfit(DEFAULT_OUTFIT_ID);
                            customizeDrawer.syncOutfit(DEFAULT_OUTFIT_ID);
                        }
                        if (saveData.hairStyle === itemId && isAppearanceLocked(itemId)) {
                            saveData.hairStyle = DEFAULT_HAIR_ID;
                            wanderer.setHairStyle(DEFAULT_HAIR_ID);
                            customizeDrawer.syncHair(DEFAULT_HAIR_ID);
                        }
                        if (saveData.headAccessory === itemId && isAppearanceLocked(itemId)) {
                            saveData.headAccessory = DEFAULT_HEAD_ACCESSORY_ID;
                            wanderer.setHeadAccessory(DEFAULT_HEAD_ACCESSORY_ID);
                            customizeDrawer.syncHeadAccessory(DEFAULT_HEAD_ACCESSORY_ID);
                        }
                    }
                    persist();
                    customizeDrawer.syncUnlockedItems(unlockedItems);
                    customizeDrawer.syncInstruments(unlockedInstruments, wanderer.playingInstrument);
                    syncCustomizeProps();
                    shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
                    sendCurrentOutfit();
                },
                unlockAllItems: () => {
                    for (const item of SHRINE_CATALOG) {
                        if (
                            item.id === WOODS_FOG_CLEAR_BLESSING_ID ||
                            item.id === STILL_MIRROR_BLESSING_ID ||
                            item.id === PAPER_BOAT_ITEM_ID
                        ) {
                            continue;
                        }
                        unlockedItems.add(item.id);
                    }
                    for (const id of SEASONAL_COSMETIC_IDS) unlockedItems.add(id);
                    for (const instId of INSTRUMENT_IDS) {
                        unlockedItems.add(instId);
                        unlockedInstruments.add(instId);
                    }
                    unlockedItems.add(CHRISTMAS_TREE_ITEM_ID);
                    persist();
                    customizeDrawer.syncUnlockedItems(unlockedItems);
                    customizeDrawer.syncInstruments(unlockedInstruments, wanderer.playingInstrument);
                    syncCustomizeProps();
                    shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
                    hud.showToast('Unlocked all items');
                },
                lockAllItems: () => {
                    unlockedItems.clear();
                    unlockedInstruments.clear();
                    if (isAppearanceLocked(saveData.cloakColor)) {
                        saveData.cloakColor = 'terracotta';
                        wanderer.setCloak('terracotta');
                        customizeDrawer.syncCloak('terracotta');
                    }
                    if (saveData.outfit && isAppearanceLocked(saveData.outfit)) {
                        saveData.outfit = DEFAULT_OUTFIT_ID;
                        wanderer.setOutfit(DEFAULT_OUTFIT_ID);
                        customizeDrawer.syncOutfit(DEFAULT_OUTFIT_ID);
                    }
                    if (isAppearanceLocked(saveData.hairStyle)) {
                        saveData.hairStyle = DEFAULT_HAIR_ID;
                        wanderer.setHairStyle(DEFAULT_HAIR_ID);
                        customizeDrawer.syncHair(DEFAULT_HAIR_ID);
                    }
                    if (saveData.headAccessory && isAppearanceLocked(saveData.headAccessory)) {
                        saveData.headAccessory = DEFAULT_HEAD_ACCESSORY_ID;
                        wanderer.setHeadAccessory(DEFAULT_HEAD_ACCESSORY_ID);
                        customizeDrawer.syncHeadAccessory(DEFAULT_HEAD_ACCESSORY_ID);
                    }
                    persist();
                    customizeDrawer.syncUnlockedItems(unlockedItems);
                    customizeDrawer.syncInstruments(unlockedInstruments, wanderer.playingInstrument);
                    syncCustomizeProps();
                    shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
                    sendCurrentOutfit();
                    hud.showToast('Locked all unlockable items');
                },
                onTriggerChristmasMoment: (momentId) => {
                    const moment = CHRISTMAS_MOMENT_BY_ID.get(momentId);
                    if (!moment) return;
                    void (async () => {
                        if (sceneEditor?.isActive) sceneEditor.setActive(false);
                        closeAllDrawers();
                        editorCycleSecondsOverride = moment.startOffsetSec;
                        cycleElapsed = moment.startOffsetSec;
                        atmosphere.syncInstant(cycleElapsed);
                        timeMode = atmosphere.getCurrentPhase(cycleElapsed);
                        if (moment.zoneId === 'sunken_schoolyard') {
                            tide.setTideLevel('deep');
                            tide.currentY = tide.targetY;
                            water.update(elapsedTime, tide.currentY);
                        }
                        syncHudWeather();
                        const currentZone = zoneManager.getCurrent();
                        const targetZone =
                            currentZone?.id === moment.zoneId
                                ? currentZone
                                : await zoneManager.loadZoneAsync(moment.zoneId);
                        rareMomentSystem.triggerNowById(moment.id, wanderer.position, (x, z) =>
                            targetZone.navigation.getTerrainHeight(x, z),
                        );
                    })();
                },
                getMoonLevel: () => moonLevel,
                isQuestCompleted: (questId) => isQuestCompletedById(questId, buildQuestContext()),
                setMoonLevel: (level) => {
                    moonLevel = level;
                    saveData.moonLevel = level;
                    if (level >= 3) {
                        saveData.lunarShardCollected = true;
                    }
                    moonGuideWisp.setMoonLevel(level);
                    hud.setMoonLevel(level);
                    syncMoonShrineState();
                    syncZoneSpecialBoatVisibility(zoneManager.getCurrent());
                    syncMomentRewardsUi(zoneManager.getCurrent());
                    persist();
                    refreshQuest();
                    hud.showToast(`Moon Level set to ${level}`);
                },
                isSpecialBoatPlayer: () => areSpecialBoatsVisible(),
                replayQuest: (questId) => {
                    if (questId === 'trace_steps_paper_boats') {
                        replaySpecialBoatQuest(false);
                    } else if (questId === 'terrace_main_lanterns') {
                        moonLevel = 1;
                        saveData.moonLevel = 1;
                        saveData.waterWalkUnlocked = false;
                        saveData.coralIsleReached = false;
                        visitedZonesSet.clear();
                        completedQuestsSet.clear();
                        saveData.coralTeleportUnlocked = false;
                        wanderer.setWaterWalk(false);
                        litLanternMap.set(
                            'terraceMeadow',
                            new Set(getDefaultLitLanterns().terraceMeadow ?? []),
                        );
                        moonGuideWisp.setMoonLevel(1);
                        hud.setMoonLevel(1);
                        trackedQuestId = 'terrace_main_lanterns';
                        persist();
                        syncMoonShrineState();
                        zoneManager.loadZone('terraceMeadow');
                        refreshQuest();
                        hud.showToast('Replaying Terrace Meadow Lanterns');
                    } else if (questId === 'coral_woods_wisps') {
                        moonLevel = 1;
                        saveData.moonLevel = 1;
                        saveData.waterWalkUnlocked = true;
                        saveData.coralIsleReached = true;
                        wanderer.setWaterWalk(true);
                        offeredForestWisps = 0;
                        for (const z of CORAL_WOODS_ZONES) {
                            for (const wId of CORAL_WOODS_WISP_IDS[z] ?? []) {
                                collectedForestWisps.delete(wId);
                            }
                        }
                        moonGuideWisp.setMoonLevel(1);
                        hud.setMoonLevel(1);
                        trackedQuestId = 'coral_woods_wisps';
                        persist();
                        syncMoonShrineState();
                        zoneManager.loadZone('coral_isle_woods');
                        refreshQuest();
                        hud.showToast('Replaying Coral Isle Woods (Moon Lv 2)');
                    } else if (questId === 'glass_flats_approach') {
                        moonLevel = 2;
                        saveData.moonLevel = 2;
                        saveData.waterWalkUnlocked = true;
                        saveData.coralIsleReached = true;
                        saveData.glassFlatsTeleportUnlocked = false;
                        saveData.lunarShardCollected = false;
                        wanderer.setWaterWalk(true);
                        glassFlatsOfferedWisps = 0;
                        for (const z of GLASS_FLATS_ZONES) {
                            litLanternMap.delete(z);
                            for (const wId of GLASS_FLATS_WISP_IDS[z] ?? []) {
                                collectedForestWisps.delete(wId);
                            }
                        }
                        moonGuideWisp.setMoonLevel(2);
                        hud.setMoonLevel(2);
                        trackedQuestId = 'glass_flats_approach';
                        persist();
                        syncMoonShrineState();
                        zoneManager.loadZone('coral_isle_threshold');
                        refreshQuest();
                        hud.showToast('Replaying Glass Flats & Shard (Moon Lv 3)');
                    } else {
                        const spec = getQuestTemplates().find((q) => q.id === questId);
                        if (spec) {
                            const req = spec.requires;
                            const targetLv = (req?.moonLevelMin ?? req?.moonLevelMax ?? moonLevel) as
                                | 1
                                | 2
                                | 3
                                | 4;
                            moonLevel = Math.max(1, Math.min(4, targetLv)) as 1 | 2 | 3 | 4;
                            saveData.moonLevel = moonLevel;
                            if (req?.waterWalkUnlocked !== undefined) {
                                saveData.waterWalkUnlocked = req.waterWalkUnlocked;
                                wanderer.setWaterWalk(req.waterWalkUnlocked);
                            }
                            if (req?.coralIsleReached !== undefined) {
                                saveData.coralIsleReached = req.coralIsleReached;
                            }
                            if (req?.coralTeleportUnlocked !== undefined) {
                                saveData.coralTeleportUnlocked = req.coralTeleportUnlocked;
                            }
                            if (req?.glassFlatsTeleportUnlocked !== undefined) {
                                saveData.glassFlatsTeleportUnlocked = req.glassFlatsTeleportUnlocked;
                            }
                            if (req?.valleyTeleportUnlocked !== undefined) {
                                saveData.valleyTeleportUnlocked = req.valleyTeleportUnlocked;
                            }
                            if (req?.lunarShardCollected !== undefined) {
                                saveData.lunarShardCollected = req.lunarShardCollected;
                            }
                            if (spec.objective?.kind === 'reachZone') {
                                for (const z of spec.objective.scopedZones ?? []) {
                                    visitedZonesSet.delete(z);
                                }
                            }
                            if (spec.objective?.kind === 'watchtowerBell') {
                                for (const z of spec.objective.scopedZones ?? []) {
                                    unlockedValleyBells.delete(z);
                                }
                            }
                            for (const z of req?.requireWatchtowerBellsRung ?? []) {
                                unlockedValleyBells.add(z);
                            }
                            for (const z of req?.requireVisitedZones ?? []) {
                                visitedZonesSet.add(z);
                            }
                            for (const z of req?.requireNotVisitedZones ?? []) {
                                visitedZonesSet.delete(z);
                            }
                            completedQuestsSet.delete(spec.id);
                            for (const qId of req?.requireCompletedQuests ?? []) {
                                completedQuestsSet.add(qId);
                            }
                            moonGuideWisp.setMoonLevel(moonLevel);
                            hud.setMoonLevel(moonLevel);
                            trackedQuestId = spec.id;
                            persist();
                            syncMoonShrineState();
                            const destZone =
                                req?.activeInZones?.[0] ??
                                spec.objective?.scopedZones?.[0] ??
                                spec.guide?.target.zoneId;
                            if (destZone && zoneManager.getCurrent()?.id !== destZone) {
                                zoneManager.loadZone(destZone);
                            }
                            refreshQuest();
                            hud.showToast(`Replaying ${spec.title}`);
                        }
                    }
                },
                onQuestsChanged: () => refreshQuest(),
                onBeforeSave: () => {
                    const z = zoneManager.getCurrent();
                    if (!z) return;
                    sessionStorage.setItem(
                        EDITOR_RESUME_KEY,
                        JSON.stringify({
                            zoneId: z.id,
                            x: wanderer.position.x,
                            z: wanderer.position.z,
                            facing: wanderer.facing,
                            onPier: wanderer.onPier,
                            open: Boolean(sceneEditor?.isActive),
                        } satisfies EditorResumeState),
                    );
                },
                onSaveError: () => sessionStorage.removeItem(EDITOR_RESUME_KEY),
            })),
        );
        void editorPromise.then((ed) => ed.toggle());
    };
    toggleEditorFn = toggleEditor;

    window.addEventListener('keydown', (e) => {
        if (e.key === 'F2') {
            e.preventDefault();
            toggleEditor();
        }
    });

    if (editorParam === '1' || editorParam === 'true') {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.textContent = 'Scene Editor';
        const topNav = document.querySelector('nav');
        toggleBtn.className = topNav
            ? 'glass-pill pointer-events-auto rounded-full px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-[13px] font-medium text-[#f8f6f0] cursor-pointer'
            : 'fixed top-4 right-4 z-30 glass-pill pointer-events-auto rounded-full px-3.5 py-2 text-xs font-medium text-[#f8f6f0] cursor-pointer';
        toggleBtn.addEventListener('click', toggleEditor);
        (topNav ? topNav.prepend(toggleBtn) : document.body.appendChild(toggleBtn));
    }

    try {
        const rawResume = sessionStorage.getItem(EDITOR_RESUME_KEY);
        if (rawResume) {
            sessionStorage.removeItem(EDITOR_RESUME_KEY);
            pendingResume = JSON.parse(rawResume) as EditorResumeState;
        }
    } catch {
        // Ignore malformed resume state
    }
}

zoneManager.register(terraceMeadowZone);
zoneManager.register(openShallowsZone);
for (const customZone of getCustomZoneLoaders()) {
    zoneManager.registerLazy(customZone.id, customZone.name, customZone.load);
}

const registeredIds = new Set(zoneManager.getRegisteredZones().map((z) => z.id));
if (pendingResume && registeredIds.has(pendingResume.zoneId)) {
    const resume = pendingResume;
    if (resume.open) isEditorMode = true;
    void zoneManager
        .loadZoneAsync(resume.zoneId, {
            x: resume.x,
            z: resume.z,
            facing: resume.facing,
            onPier: resume.onPier,
        })
        .then(() => {
            if (resume.open) toggleEditorFn?.();
        });
} else {
    zoneManager.loadZone('terraceMeadow');
}

const joystick = new TouchJoystick({
    onMoveStart: () => {
        audio.init();
        wanderer.clearPath();
        if (wanderer.sitting) wanderer.standUp();
        if (wanderer.praying) closeAllDrawers();
        hud.markPlayerMoved();
    },
});

if (isTouchDevice()) {
    document.body.classList.add('touch-ui');
    hud.setMoveHintText('Drag thumbstick or tap to wander • Pinch to zoom');
}

const syncFsIcon = (): void => {
    const docAny = document as Document & { webkitFullscreenElement?: Element | null };
    hud.syncFullscreen(Boolean(document.fullscreenElement ?? docAny.webkitFullscreenElement));
};
document.addEventListener('fullscreenchange', syncFsIcon);
document.addEventListener('webkitfullscreenchange', syncFsIcon);

// Sync initial UI
syncHudWeather();
hud.syncResources(resources.sunmotes, resources.starlight);
hud.setMoonLevel(moonLevel);
syncMomentRewardsUi(zoneManager.getCurrent());
const initFogClearRemainingMs = getWoodsFogClearRemainingMs();
hud.syncFogClear(initFogClearRemainingMs);
shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems, paperBoatCount);
shrineModal.syncFogClearRemaining(initFogClearRemainingMs);
syncMoonShrineState();
settingsDrawer.syncFollow(followCamera);
syncZoomLimits();
customizeDrawer.syncCloak(saveData.cloakColor);
customizeDrawer.syncOutfit(saveData.outfit ?? DEFAULT_OUTFIT_ID);
customizeDrawer.syncHair(saveData.hairStyle);
customizeDrawer.syncHeadAccessory(saveData.headAccessory ?? DEFAULT_HEAD_ACCESSORY_ID);
customizeDrawer.syncUnlockedItems(unlockedItems);
customizeDrawer.syncInstruments(unlockedInstruments, null);
customizeDrawer.syncInstrumentScale(savedInstrumentScale);
syncCustomizeProps();
syncInboxUi();
settingsDrawer.syncMix(mix);
settingsDrawer.syncGraphics(graphicsQuality, fpsCap, graphicsSettings, renderer.getPixelRatio());
settingsDrawer.syncConsoleIdleMinutes(consoleIdleMinutes);
settingsDrawer.syncAccount(null);
offlineManager.init();
syncSettingsOfflineUi();
offlineManager.subscribe(() => {
    syncSettingsOfflineUi();
});

const handleCameBackOnline = async (): Promise<void> => {
    let uploadedCount = 0;
    const withTimeout = <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
        Promise.race([
            p,
            new Promise<T>((resolve) => window.setTimeout(() => resolve(fallback), ms)),
        ]);

    if (!activeUserId && wantsAutoReconnect) {
        try {
            const session = await ensureFreshSession();
            if (session && offlineManager.isOnline()) {
                wantsAutoReconnect = false;
                activeUserId = session.user.id;
                activeUserEmail = session.user.email ?? null;
                activeAccessToken = session.access_token;
                const prof = await withTimeout(fetchOrCreateProfile(session.user), 5000, null);
                if (prof) activeProfile = prof;
                const name = activeProfile?.displayName ?? cachedAccount?.displayName ?? 'Wanderer';
                saveCachedAccount({
                    userId: session.user.id,
                    displayName: name,
                    friendCode: activeProfile?.friendCode ?? null,
                    email: session.user.email ?? null,
                });
                cachedAccount = loadCachedAccount();
                entryPortal.setCachedAccount(name);
                entryPortal.setSession(session, name);
                settingsDrawer.syncAccount(name, activeProfile?.friendCode ?? null);
                if (isRoomConfigured() && session.access_token && !roomClient.isConnected()) {
                    roomClient.connect(activeRoomId, session.access_token);
                }
                void withTimeout(fetchFriendsList(session.user.id), 5000, []).then((list) => {
                    if (activeUserId !== session.user.id) return;
                    for (const f of list) {
                        confirmedFriendIds.add(f.userId);
                        friendUnlocksMap.set(f.userId, new Set(f.unlockedNodes));
                    }
                    syncFriendsChatAvailability();
                    syncScenePaperBoatsForZone(zoneManager.getCurrent());
                });
                void refreshPlayerMail();
                syncZoneSpecialBoatVisibility(zoneManager.getCurrent());
            }
        } catch {
            // keep offline state gracefully if session refresh fails
        }
    } else if (activeUserId) {
        try {
            const session = await ensureFreshSession();
            if (session && activeUserId === session.user.id) {
                activeAccessToken = session.access_token;
                if (isRoomConfigured() && session.access_token && !roomClient.isConnected()) {
                    roomClient.connect(activeRoomId, session.access_token);
                }
            }
        } catch {
            // continue to score/save flush
        }
    }

    if (activeUserId && offlineManager.isOnline()) {
        const uid = activeUserId;
        const flushRes = await flushOfflineScores(uid);
        uploadedCount = flushRes.uploaded;
        if (uploadedCount > 0) {
            mergeUploadedHighScores(flushRes.updatedHighScores);
        }
        if (isOfflineSaveDirty() || uploadedCount > 0) {
            const payload = buildSavePayload();
            const res = await upsertPlayerSave(
                uid,
                resources.sunmotes,
                resources.starlight,
                payload as unknown as Record<string, unknown>,
            );
            if (!res.error) setOfflineSaveDirty(false);
        }
        if (uploadedCount > 0) {
            const word = uploadedCount === 1 ? 'score' : 'scores';
            hud.showToast(`Back online · Uploaded ${uploadedCount} offline ${word} to leaderboards`);
        }
    }

    pocketConsoleModal?.notifySyncStateChanged();
};

offlineManager.onConnectivityChange((online) => {
    entryPortal.setOfflineState(!online);
    syncSettingsOfflineUi();
    pocketConsoleModal?.notifySyncStateChanged();
    if (online) {
        void handleCameBackOnline();
    }
});

if (!isEditorMode) {
    entryPortal.setOfflineState(!offlineManager.isOnline());
    entryPortal.setCachedAccount(cachedAccount?.displayName ?? null);
    entryPortal.open('landing');
    syncInterfaceChrome();
    if (offlineManager.isOnline()) {
        void getCurrentSession().then(async (session) => {
            if (!session || !offlineManager.isOnline()) return;
            const prof = await fetchOrCreateProfile(session.user);
            const name =
                prof?.displayName ??
                (typeof session.user.user_metadata?.display_name === 'string'
                    ? session.user.user_metadata.display_name
                    : 'Wanderer');
            saveCachedAccount({
                userId: session.user.id,
                displayName: name,
                friendCode: prof?.friendCode ?? null,
                email: session.user.email ?? null,
            });
            cachedAccount = loadCachedAccount();
            entryPortal.setCachedAccount(name);
            entryPortal.setSession(session, name);
        });
    }
}

// ---------------------------------------------------------------------------
// Input handling (WASD/Arrows, Space/E, click/tap to wander, right-drag orbit)
// ---------------------------------------------------------------------------
const keys: Record<string, boolean> = {};
window.addEventListener('keydown', (e) => {
    if (sceneEditor?.isActive) return;
    if (entryPortal.handleKeyDown(e)) return;
    if (entryPortal.isOpen()) return;
    if (pocketConsoleModal?.handleKeyDown(e)) return;
    if (
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
    ) {
        if (e.key.toLowerCase() === 'escape') {
            (document.activeElement as HTMLElement).blur();
            if (hasBlockingModalOpen()) closeAllDrawers();
            else friendsChatOverlay.setOpen(false);
        }
        return;
    }
    if (instrumentOverlay?.handleKeyDown(e)) {
        audio.init();
        return;
    }
    const k = e.key.toLowerCase();
    if (moonDrownTimer > 0 || moonReviveDeadlineMs > 0) return;
    if (propPlacement.isActive) {
        if (k === 'q' || k === 'arrowleft') {
            e.preventDefault();
            propPlacement.rotateBy(Math.PI / 8);
            return;
        }
        if (k === 'e' || k === 'arrowright') {
            e.preventDefault();
            propPlacement.rotateBy(-Math.PI / 8);
            return;
        }
        if (k === 'enter' || k === 'f') {
            e.preventDefault();
            propPlacement.confirm();
            return;
        }
        if (k === 'escape') {
            e.preventDefault();
            propPlacement.cancel();
            return;
        }
    }
    if (cinematic.isBlockingInput) {
        if (e.code === 'Space' && cinematic.canJumpDetachCamera) {
            e.preventDefault();
            cinematic.detachCamera();
        } else if ((e.code === 'Space' || k === 'escape') && cinematic.isSkippable) {
            e.preventDefault();
            cinematic.skip();
        }
        return;
    }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        if (isInstrumentOpen()) return;
        audio.init();
        keys[k] = true;
        wanderer.clearPath();
        if (wanderer.sitting) wanderer.standUp();
        if (wanderer.praying) closeAllDrawers();
        hud.markPlayerMoved();
    } else if (k === 'f') {
        if (isInstrumentOpen()) return;
        e.preventDefault();
        audio.init();
        triggerActiveInteraction();
    } else if (e.code === 'Space') {
        if (isInstrumentOpen()) return;
        e.preventDefault();
        triggerPlayerJump();
    } else if (e.key === 'Enter' && friendsChatOverlay.isAvailable() && !hasOpenInterface()) {
        e.preventDefault();
        friendsChatOverlay.focusInput();
    } else if (k === 'm' && !isInstrumentOpen()) {
        e.preventDefault();
        audio.init();
        if (moonDrawer.isOpen()) {
            closeAllDrawers();
        } else {
            closeAllDrawers();
            syncMoonDrawer();
            moonDrawer.setOpen(true);
            syncInterfaceChrome();
            hud.revealMobileHud();
        }
    } else if (k === 'g' && !isInstrumentOpen()) {
        if (!activeQuest?.canGuide) return;
        if (hasBlockingModalOpen() && !unifiedMenu.isOpen()) return;
        e.preventDefault();
        if (unifiedMenu.isOpen()) closeAllDrawers();
        audio.init();
        summonMoonGuide();
    } else if (
        (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') &&
        !isInstrumentOpen() &&
        !hasBlockingModalOpen()
    ) {
        if (e.code === 'Digit1' && moonLevel >= 2) {
            e.preventDefault();
            audio.init();
            triggerMoonSkillOrResetPrompt('tide');
        } else if (e.code === 'Digit2' && moonLevel >= 2) {
            e.preventDefault();
            audio.init();
            triggerMoonSkillOrResetPrompt('tidewalk');
        } else if (e.code === 'Digit3' && moonLevel >= 3) {
            e.preventDefault();
            audio.init();
            triggerMoonSkillOrResetPrompt('glide');
        }
    } else if (k === 'escape' && (hasBlockingModalOpen() || friendsChatOverlay.isOpen())) {
        if (hasBlockingModalOpen()) closeAllDrawers();
        else friendsChatOverlay.setOpen(false);
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
    instrumentOverlay?.handleKeyUp(e);
});

const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let dragMode: 'none' | 'iso' | 'sit' = 'none';
let dragStartX = 0;
let dragStartY = 0;
let dragStartYaw = 0;
let dragStartPitch = DEFAULT_SIT_PITCH;
let dragMoved = false;
let suppressNextClick = false;

let longPressTimer: number | null = null;
let longPressConsumed = false;

const clearLongPress = (): void => {
    if (longPressTimer !== null) {
        window.clearTimeout(longPressTimer);
        longPressTimer = null;
    }
};

function hitRemotePlayerAt(clientX: number, clientY: number): string | null {
    const roots = remoteWanderers.getInteractableRoots();
    if (roots.length === 0) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, activeCamera);
    const hits = raycaster.intersectObjects(roots, true);
    if (hits.length === 0) return null;
    let obj: THREE.Object3D | null = hits[0]!.object;
    while (obj) {
        if (typeof obj.userData.remoteUserId === 'string') {
            return obj.userData.remoteUserId;
        }
        obj = obj.parent;
    }
    return null;
}

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('mousedown', (e) => {
    if (sceneEditor?.isActive || cinematic.isBlockingInput) return;
    audio.init();
    longPressConsumed = false;
    clearLongPress();
    if (propPlacement.isActive && e.button === 0) {
        placementMouseDragging = true;
        movePlacementToPointer(e.clientX, e.clientY);
        return;
    }
    if (e.button === 0 && !hasOpenInterface() && !entryPortal.isOpen()) {
        const remoteId = hitRemotePlayerAt(e.clientX, e.clientY);
        if (remoteId) {
            longPressTimer = window.setTimeout(() => {
                longPressTimer = null;
                longPressConsumed = true;
                openFriendshipFor(remoteId);
            }, 420);
        }
    }
    const closeCamActive = wanderer.sitting || wanderer.playingInstrument !== null;
    if (e.button === 2 || (closeCamActive && e.button === 0)) {
        dragMode = closeCamActive ? 'sit' : 'iso';
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        dragStartYaw = dragMode === 'sit' ? targetSitOrbitYaw : targetOrbitYaw;
        dragStartPitch = targetSitOrbitPitch;
        dragMoved = false;
    }
});

window.addEventListener('mousemove', (e) => {
    if (placementMouseDragging && propPlacement.isActive) {
        movePlacementToPointer(e.clientX, e.clientY);
        return;
    }
    if (longPressTimer !== null && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 10) {
        clearLongPress();
    }
    if (dragMode === 'none') return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!dragMoved && Math.hypot(dx, dy) > 10) {
        dragMoved = true;
    }
    if (dragMode === 'sit') {
        targetSitOrbitYaw = dragStartYaw - dx * 0.0065;
        targetSitOrbitPitch = Math.max(-0.22, Math.min(0.62, dragStartPitch + dy * 0.0045));
    } else {
        targetOrbitYaw = Math.max(-0.55, Math.min(0.55, dragStartYaw - dx * 0.004));
    }
});

window.addEventListener('mouseup', (e) => {
    clearLongPress();
    if (placementMouseDragging && e.button === 0) {
        placementMouseDragging = false;
        suppressNextClick = true;
        return;
    }
    if (longPressConsumed && e.button === 0) {
        longPressConsumed = false;
        suppressNextClick = true;
    }
    if (dragMode === 'sit' && dragMoved && e.button === 0) {
        suppressNextClick = true;
    }
    dragMode = 'none';
});

renderer.domElement.addEventListener(
    'wheel',
    (e) => {
        if (sceneEditor?.isActive || cinematic.isBlockingInput) return;
        e.preventDefault();
        setZoom(targetZoom + (e.deltaY > 0 ? -0.1 : 0.1));
    },
    { passive: false },
);

function handleGroundTap(clientX: number, clientY: number): void {
    if (
        sceneEditor?.isActive ||
        zoneManager.isTransitioning ||
        entryPortal.isOpen() ||
        moonDrownTimer > 0 ||
        moonReviveDeadlineMs > 0
    ) {
        return;
    }
    if (cinematic.isBlockingInput) {
        if (cinematic.isSkippable) {
            cinematic.skip();
        }
        return;
    }
    audio.init();
    const now = performance.now();
    if (isInstrumentOpen() || wanderer.playingInstrument !== null) {
        const withinTime = now - lastInstrumentTapTime <= 500;
        const withinDist =
            Math.hypot(clientX - lastInstrumentTapX, clientY - lastInstrumentTapY) <= 120;
        if (withinTime && withinDist) {
            closeInstrument();
            instrumentExitTapGuardUntil = now + 450;
        } else {
            lastInstrumentTapTime = now;
            lastInstrumentTapX = clientX;
            lastInstrumentTapY = clientY;
        }
        return;
    }
    if (now < instrumentExitTapGuardUntil) return;
    const zone = zoneManager.getCurrent();
    if (!zone) return;
    if (isPocketConsoleOpen()) {
        pocketConsoleModal?.requestClose();
        return;
    }
    if (wanderer.praying || hasBlockingModalOpen()) {
        closeAllDrawers();
        return;
    }

    const remoteId = hitRemotePlayerAt(clientX, clientY);
    if (remoteId) {
        openFriendshipFor(remoteId);
        return;
    }

    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, activeCamera);

    const targets = wanderer.waterWalkUnlocked
        ? [...zone.raycastTargets, water.mesh]
        : [...zone.raycastTargets];
    const hits = raycaster.intersectObjects(targets, true);
    if (!hits.length) return;

    const moved = wanderer.guideToPoint(hits[0]!.point, tide.currentY, zone.navigation, wandererCallbacks);
    if (moved) hud.markPlayerMoved();
}

renderer.domElement.addEventListener('click', (e) => {
    if (e.button !== 0) return;
    if (performance.now() - lastTouchTapTime < 500) return;
    if (suppressNextClick) {
        suppressNextClick = false;
        return;
    }
    handleGroundTap(e.clientX, e.clientY);
});

let touchStartPos: { x: number; y: number } | null = null;
let touchStartYaw = 0;
let touchStartPitch = DEFAULT_SIT_PITCH;
let touchMoved = false;
let pinchStartDist = 0;
let pinchStartZoom = 1.0;
let wasPinching = false;
let lastTouchTapTime = 0;

function touchPairDist(touches: TouchList): number {
    const a = touches[0]!;
    const b = touches[1]!;
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

renderer.domElement.addEventListener(
    'touchstart',
    (e) => {
        if (sceneEditor?.isActive) return;
        audio.init();
        if (e.targetTouches.length === 2) {
            pinchStartDist = touchPairDist(e.targetTouches);
            pinchStartZoom = targetZoom;
            wasPinching = true;
            touchStartPos = null;
            return;
        }
        if (e.targetTouches.length === 1 && !wasPinching) {
            const t = e.targetTouches[0]!;
            if (propPlacement.isActive) {
                placementTouchDragging = true;
                movePlacementToPointer(t.clientX, t.clientY);
                return;
            }
            touchStartPos = { x: t.clientX, y: t.clientY };
            touchStartYaw = targetSitOrbitYaw;
            touchStartPitch = targetSitOrbitPitch;
            touchMoved = false;
            longPressConsumed = false;
            clearLongPress();
            if (!hasOpenInterface() && !entryPortal.isOpen()) {
                const remoteId = hitRemotePlayerAt(t.clientX, t.clientY);
                if (remoteId) {
                    longPressTimer = window.setTimeout(() => {
                        longPressTimer = null;
                        longPressConsumed = true;
                        openFriendshipFor(remoteId);
                    }, 420);
                }
            }
        }
    },
    { passive: true },
);

renderer.domElement.addEventListener(
    'touchmove',
    (e) => {
        if (sceneEditor?.isActive) return;
        if (e.targetTouches.length === 2) {
            placementTouchDragging = false;
            clearLongPress();
            e.preventDefault();
            const curDist = touchPairDist(e.targetTouches);
            if (pinchStartDist > 10) {
                setZoom(pinchStartZoom * (curDist / pinchStartDist));
            }
            return;
        }
        if (placementTouchDragging && propPlacement.isActive && e.targetTouches.length === 1) {
            e.preventDefault();
            const t = e.targetTouches[0]!;
            movePlacementToPointer(t.clientX, t.clientY);
            return;
        }
        if (touchStartPos && e.targetTouches.length === 1 && longPressTimer !== null) {
            const tp = e.targetTouches[0]!;
            if (Math.hypot(tp.clientX - touchStartPos.x, tp.clientY - touchStartPos.y) > 12) {
                clearLongPress();
            }
        }
        const closeCamActive = wanderer.sitting || wanderer.playingInstrument !== null;
        if (!touchStartPos || e.targetTouches.length !== 1 || !closeCamActive) return;
        const t = e.targetTouches[0]!;
        const dx = t.clientX - touchStartPos.x;
        const dy = t.clientY - touchStartPos.y;
        if (!touchMoved && Math.hypot(dx, dy) > 10) {
            touchMoved = true;
        }
        if (touchMoved) {
            targetSitOrbitYaw = touchStartYaw - dx * 0.0065;
            targetSitOrbitPitch = Math.max(-0.22, Math.min(0.62, touchStartPitch + dy * 0.0045));
        }
    },
    { passive: false },
);

renderer.domElement.addEventListener(
    'touchend',
    (e) => {
        clearLongPress();
        if (e.targetTouches.length === 0) {
            if (placementTouchDragging) {
                placementTouchDragging = false;
                touchStartPos = null;
                touchMoved = false;
                return;
            }
            if (longPressConsumed) {
                longPressConsumed = false;
                touchStartPos = null;
                touchMoved = false;
                return;
            }
            if (wasPinching) {
                wasPinching = false;
                touchStartPos = null;
                touchMoved = false;
                return;
            }
            if (touchStartPos && !touchMoved && e.changedTouches.length === 1) {
                const t = e.changedTouches[0]!;
                if (Math.hypot(t.clientX - touchStartPos.x, t.clientY - touchStartPos.y) < 18) {
                    lastTouchTapTime = performance.now();
                    hud.revealMobileHud();
                    handleGroundTap(t.clientX, t.clientY);
                }
            }
            touchStartPos = null;
            touchMoved = false;
        }
    },
    { passive: true },
);

renderer.domElement.addEventListener(
    'touchcancel',
    () => {
        clearLongPress();
        placementTouchDragging = false;
        longPressConsumed = false;
        touchStartPos = null;
        touchMoved = false;
        wasPinching = false;
        pinchStartDist = 0;
    },
    { passive: true },
);

// Responsive resize
window.addEventListener('resize', () => {
    viewportWidth = window.innerWidth;
    viewportHeight = Math.max(1, window.innerHeight);
    invalidateScryWrapRect();
    const aspect = viewportWidth / viewportHeight;
    frustumSize = computeFrustumSize();
    camera.left = (-frustumSize * aspect) / 2;
    camera.right = (frustumSize * aspect) / 2;
    camera.top = frustumSize / 2;
    camera.bottom = -frustumSize / 2;
    camera.updateProjectionMatrix();
    lastCameraZoom = camera.zoom;
    perspCamera.aspect = aspect;
    perspCamera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.setSize(viewportWidth, viewportHeight);
    syncZoomLimits();
    syncVoicePill();
});

// ---------------------------------------------------------------------------
// Main Animation Loop
// ---------------------------------------------------------------------------
const manualDir = new THREE.Vector3();
const camForward = new THREE.Vector3();
const camRight = new THREE.Vector3();
const followTarget = new THREE.Vector3();
const isoDir = new THREE.Vector3();
const isoPerspPos = new THREE.Vector3();
const sitCamPos = new THREE.Vector3();
const sitCamLookAt = new THREE.Vector3();
const baseCamLookAt = new THREE.Vector3();
const blendedLookAt = new THREE.Vector3();
const dollyDirA = new THREE.Vector3();
const dollyDirB = new THREE.Vector3();
const dollyOutDir = new THREE.Vector3();

function moveBlendToward(current: number, target: number, step: number): number {
    if (current < target) return Math.min(target, current + step);
    if (current > target) return Math.max(target, current - step);
    return current;
}

function blendDollyPose(
    posA: THREE.Vector3,
    lookA: THREE.Vector3,
    fovA: number,
    posB: THREE.Vector3,
    lookB: THREE.Vector3,
    fovB: number,
    t: number,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
): { fov: number; dist: number } {
    dollyDirA.subVectors(posA, lookA);
    const distA = Math.max(0.001, dollyDirA.length());
    dollyDirA.divideScalar(distA);

    dollyDirB.subVectors(posB, lookB);
    const distB = Math.max(0.001, dollyDirB.length());
    dollyDirB.divideScalar(distB);

    const halfHA = distA * Math.tan(THREE.MathUtils.degToRad(fovA * 0.5));
    const halfHB = distB * Math.tan(THREE.MathUtils.degToRad(fovB * 0.5));

    const yawA = Math.atan2(dollyDirA.x, dollyDirA.z);
    const yawB = Math.atan2(dollyDirB.x, dollyDirB.z);
    const dYaw = ((yawB - yawA + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const yaw = yawA + dYaw * t;

    const pitchA = Math.atan2(dollyDirA.y, Math.hypot(dollyDirA.x, dollyDirA.z));
    const pitchB = Math.atan2(dollyDirB.y, Math.hypot(dollyDirB.x, dollyDirB.z));
    const pitch = THREE.MathUtils.lerp(pitchA, pitchB, t);
    const cosP = Math.cos(pitch);
    dollyOutDir.set(Math.sin(yaw) * cosP, Math.sin(pitch), Math.cos(yaw) * cosP);

    const fov = THREE.MathUtils.lerp(fovA, fovB, t);
    const halfH = THREE.MathUtils.lerp(halfHA, halfHB, t);
    const dist = halfH / Math.tan(THREE.MathUtils.degToRad(fov * 0.5));

    outLook.lerpVectors(lookA, lookB, t);
    outPos.copy(outLook).addScaledVector(dollyOutDir, dist);
    return { fov, dist };
}

let elapsedTime = 0;
let lastTime = performance.now();
let rafId = 0;
let initialRenderDone = false;

const poolSlotX = new Float64Array(MAX_WARM_LIGHTS);
const poolSlotY = new Float64Array(MAX_WARM_LIGHTS);
const poolSlotZ = new Float64Array(MAX_WARM_LIGHTS);
const poolSlotColor = new Uint32Array(MAX_WARM_LIGHTS);
const poolSlotDist = new Float64Array(MAX_WARM_LIGHTS);
const poolSlotIntensity = new Float64Array(MAX_WARM_LIGHTS);
const poolSlotScore = new Float64Array(MAX_WARM_LIGHTS);
const poolFrustum = new THREE.Frustum();
const poolProjScreenMat = new THREE.Matrix4();
const poolSphere = new THREE.Sphere();
const poolNdc = new THREE.Vector3();
const poolSlotAssigned = new Uint8Array(MAX_WARM_LIGHTS);
const poolCandMatched = new Uint8Array(MAX_WARM_LIGHTS);
const poolLightLastX = new Float64Array(MAX_WARM_LIGHTS);
const poolLightLastZ = new Float64Array(MAX_WARM_LIGHTS);
let poolActiveCamera: THREE.Camera | null = null;
let poolActiveSlots = 3;
let poolCandCount = 0;
let poolPx = 0;
let poolPz = 0;
let poolFog = 0;

const considerDynamicLight: import('./zones/ZoneTypes').DynamicLightSink = (
    x,
    y,
    z,
    color,
    distance,
    intensity,
    fogBoost = false,
    priorityBias = 0,
) => {
    if (intensity <= 0.01) return;
    const effectiveDist = fogBoost ? distance * (1 + poolFog * 0.35) : distance;
    poolSphere.center.set(x, y, z);
    poolSphere.radius = effectiveDist + 4.5;
    if (!poolFrustum.intersectsSphere(poolSphere)) return;

    // Smooth off-screen buffer fade across normal, seated, and instrument cameras:
    // keep 100% brightness across the entire screen + margin, then smoothly ease to 0.
    let edgeFade = 1.0;
    if (poolActiveCamera !== null) {
        poolNdc.set(x, y, z).project(poolActiveCamera);
        if (poolNdc.z > 1.0) {
            // Light is behind perspective camera plane (e.g. sitting/instrument) while its sphere still touches view
            const camDx = x - poolActiveCamera.position.x;
            const camDz = z - poolActiveCamera.position.z;
            const camDist = Math.hypot(camDx, camDz);
            const maxBehind = effectiveDist + 2.5;
            if (camDist >= maxBehind) return;
            const t = (maxBehind - camDist) / maxBehind;
            edgeFade = t * t * (3 - 2 * t);
        } else {
            const edgeDist = Math.max(Math.abs(poolNdc.x) - 1.0, Math.abs(poolNdc.y) - 1.0, 0);
            if (edgeDist >= 0.72) return;
            if (edgeDist > 0.22) {
                const t = (0.72 - edgeDist) / (0.72 - 0.22);
                edgeFade = t * t * (3 - 2 * t);
            }
        }
    }
    const fadedIntensity = (fogBoost ? intensity * (1 + poolFog * 0.45) : intensity) * edgeFade;
    if (fadedIntensity <= 0.01) return;

    const dx = x - poolPx;
    const dz = z - poolPz;
    const offscreenPenalty = edgeFade < 0.99 ? (1 - edgeFade) * 40 : 0;
    const score = dx * dx + dz * dz - priorityBias + offscreenPenalty;
    for (let slot = 0; slot < poolActiveSlots; slot++) {
        if (score < poolSlotScore[slot]!) {
            for (let shift = poolActiveSlots - 1; shift > slot; shift--) {
                poolSlotScore[shift] = poolSlotScore[shift - 1]!;
                poolSlotX[shift] = poolSlotX[shift - 1]!;
                poolSlotY[shift] = poolSlotY[shift - 1]!;
                poolSlotZ[shift] = poolSlotZ[shift - 1]!;
                poolSlotColor[shift] = poolSlotColor[shift - 1]!;
                poolSlotDist[shift] = poolSlotDist[shift - 1]!;
                poolSlotIntensity[shift] = poolSlotIntensity[shift - 1]!;
            }
            poolSlotScore[slot] = score;
            poolSlotX[slot] = x;
            poolSlotY[slot] = y;
            poolSlotZ[slot] = z;
            poolSlotColor[slot] = color;
            poolSlotDist[slot] = effectiveDist;
            poolSlotIntensity[slot] = fadedIntensity;
            if (poolCandCount < poolActiveSlots) poolCandCount++;
            break;
        }
    }
};

function updateWarmLightPool(
    sources: readonly import('./zones/ZoneTypes').WarmLightSource[] | undefined,
    viewCamera: THREE.Camera,
    focusX: number,
    focusZ: number,
    fogThickness = 0,
    dt = 0.016,
): void {
    viewCamera.updateMatrixWorld();
    poolProjScreenMat.multiplyMatrices(viewCamera.projectionMatrix, viewCamera.matrixWorldInverse);
    poolFrustum.setFromProjectionMatrix(poolProjScreenMat);
    poolActiveCamera = viewCamera;

    poolActiveSlots = getWarmLightSlots(activeGraphicsSettings.lights);
    poolCandCount = 0;
    poolPx = focusX;
    poolPz = focusZ;
    poolFog = fogThickness;
    poolSlotScore.fill(Infinity, 0, poolActiveSlots);
    poolSlotIntensity.fill(0, 0, poolActiveSlots);

    // 1. Visible world lanterns & shrines (top priority — never stolen by minor pickups)
    if (sources && sources.length > 0) {
        for (let i = 0; i < sources.length; i++) {
            const s = sources[i]!;
            const intensity = s.getIntensity();
            if (intensity <= 0.01) continue;
            considerDynamicLight(s.getX(), s.getY(), s.getZ(), s.color, s.distance, intensity, true, 30);
        }
    }

    // 2. Hero companions & placed Christmas trees (Starlights & Forest Wisps use always-on ground glows)
    moonGuideWisp.emitDynamicLights(considerDynamicLight);
    kitsuneMaiden.emitDynamicLights(considerDynamicLight);
    valleyMemoryApparition.emitDynamicLights(considerDynamicLight);
    rareMomentSystem.emitDynamicLights(considerDynamicLight);
    if (activeChristmasTreeVisuals.size > 0) {
        for (const vis of activeChristmasTreeVisuals.values()) {
            const intensity = vis.prop.getLightIntensity();
            if (intensity <= 0.01) continue;
            considerDynamicLight(
                vis.data.x,
                vis.data.y + 1.55,
                vis.data.z,
                vis.prop.getLightColorHex(),
                6.5,
                intensity,
                true,
                16,
            );
        }
    }
    // Seasonal pavilion ambient light stays lowest priority so visible lanterns always come first
    winterZoneOverlay.emitDynamicLights(considerDynamicLight);

    // Sticky slot assignment + smooth intensity ramp so lights never snap on/off across steps
    const ramp = Math.min(1, dt * 7.5);
    poolSlotAssigned.fill(0);
    poolCandMatched.fill(0);

    // Pass 1: Keep active slots bound to the same nearby light source
    for (let c = 0; c < poolCandCount; c++) {
        const cx = poolSlotX[c]!;
        const cz = poolSlotZ[c]!;
        let bestSlot = -1;
        let bestDistSq = 2.25;
        for (let slot = 0; slot < poolActiveSlots; slot++) {
            if (poolSlotAssigned[slot]) continue;
            if (warmLightPool[slot]!.intensity <= 0.01) continue;
            const ddx = poolLightLastX[slot]! - cx;
            const ddz = poolLightLastZ[slot]! - cz;
            const dSq = ddx * ddx + ddz * ddz;
            if (dSq < bestDistSq) {
                bestDistSq = dSq;
                bestSlot = slot;
            }
        }
        if (bestSlot >= 0) {
            const light = warmLightPool[bestSlot]!;
            poolSlotAssigned[bestSlot] = 1;
            poolCandMatched[c] = 1;
            poolLightLastX[bestSlot] = cx;
            poolLightLastZ[bestSlot] = cz;
            light.position.set(cx, poolSlotY[c]!, cz);
            light.color.setHex(poolSlotColor[c]!);
            light.distance = poolSlotDist[c]!;
            light.intensity = THREE.MathUtils.lerp(light.intensity, poolSlotIntensity[c]!, ramp);
        }
    }

    // Pass 2: Assign newly visible lights to dark/freed slots and smoothly fade them in
    for (let c = 0; c < poolCandCount; c++) {
        if (poolCandMatched[c]) continue;
        let freeSlot = -1;
        let lowestInt = Infinity;
        for (let slot = 0; slot < poolActiveSlots; slot++) {
            if (poolSlotAssigned[slot]) continue;
            const curInt = warmLightPool[slot]!.intensity;
            if (curInt <= 0.02) {
                freeSlot = slot;
                break;
            }
            if (curInt < lowestInt) {
                lowestInt = curInt;
                freeSlot = slot;
            }
        }
        if (freeSlot >= 0) {
            const light = warmLightPool[freeSlot]!;
            poolSlotAssigned[freeSlot] = 1;
            poolLightLastX[freeSlot] = poolSlotX[c]!;
            poolLightLastZ[freeSlot] = poolSlotZ[c]!;
            light.position.set(poolSlotX[c]!, poolSlotY[c]!, poolSlotZ[c]!);
            light.color.setHex(poolSlotColor[c]!);
            light.distance = poolSlotDist[c]!;
            // Start smoothly from 0 if taking over a previously dark or evicted slot
            light.intensity = THREE.MathUtils.lerp(0, poolSlotIntensity[c]!, ramp);
        }
    }

    // Pass 3: Smoothly fade out any unassigned slots instead of snapping to 0
    for (let slot = 0; slot < warmLightPool.length; slot++) {
        const light = warmLightPool[slot]!;
        if (slot >= poolActiveSlots) {
            light.intensity = 0;
        } else if (!poolSlotAssigned[slot] && light.intensity > 0) {
            light.intensity = THREE.MathUtils.lerp(light.intensity, 0, ramp);
            if (light.intensity <= 0.015) light.intensity = 0;
        }
    }
}

const spawnWaterRipple = (x: number, z: number, s?: number): void => {
    water.spawnRipple(x, z, s);
};
let activeFrameZone: ZoneInstance | null = null;
let activeFrameTideY = 0;
const sampleCurrentTerrainHeight = (x: number, z: number): number =>
    activeFrameZone ? activeFrameZone.navigation.getTerrainHeight(x, z) : 0;
const sampleCurrentWaterObstacle = (x: number, z: number): number =>
    activeFrameZone
        ? sampleWaterObstacleHeight(activeFrameZone.navigation, x, z, activeFrameTideY)
        : -10;
const audioListenerScratch: {
    x: number;
    z: number;
    rightX: number;
    rightZ: number;
    nearestLitLantern: { readonly x: number; readonly z: number; readonly distSq: number } | null;
    nearestWave: typeof cachedWaveSample | null;
} = {
    x: 0,
    z: 0,
    rightX: 1,
    rightZ: 0,
    nearestLitLantern: null,
    nearestWave: null,
};
let lastCameraZoom = camera.zoom;

function animate(now: number): void {
    if (document.hidden || consoleAwayActive) {
        rafId = 0;
        return;
    }
    rafId = requestAnimationFrame(animate);
    const frameMs = now - lastTime;
    // Slight tolerance (-1.5ms) avoids skipping steady vsync ticks due to rAF jitter
    if (frameMs < minFrameMs - 1.5) return;

    const dt = Math.min(0.05, frameMs / 1000);
    lastTime = now;
    elapsedTime += dt;
    const liveCycleSeconds = getSyncedCycleSeconds();
    cycleElapsed =
        editorCycleSecondsOverride !== null ? editorCycleSecondsOverride : liveCycleSeconds;

    const zone = zoneManager.getCurrent();
    const tideY = tide.update(dt);
    activeFrameZone = zone;
    activeFrameTideY = tideY;
    water.update(elapsedTime, tideY);
    moonGuideWisp.update(dt, elapsedTime, wanderer.position);
    if (activeScryVisuals.size > 0) {
        for (const vis of activeScryVisuals.values()) {
            const scrySt = resolveScryingStateForOwner(vis.key);
            const tex = scrySt.texture ?? null;
            if (vis.lastTex !== tex) {
                vis.lastTex = tex;
                vis.crystal.setScreenTexture(tex);
            }
            vis.crystal.update(dt, elapsedTime, scrySt.active);
        }
    }
    if (roomPaperBoats.size > 0) {
        const nowReal = Date.now();
        if (nowReal - lastPaperBoatExpiryCheckAt >= 30_000) {
            lastPaperBoatExpiryCheckAt = nowReal;
            if (pruneExpiredRoomPaperBoats(nowReal + serverClockOffsetMs)) {
                syncScenePaperBoatsForZone(zoneManager.getCurrent());
            }
        }
    }
    if (activeDoubleBenchVisuals.size > 0) {
        for (const vis of activeDoubleBenchVisuals.values()) {
            vis.bench.update(elapsedTime);
        }
    }
    if (activePaperBoatVisuals.size > 0) {
        for (const vis of activePaperBoatVisuals.values()) {
            vis.boat.update(dt, elapsedTime, tideY);
        }
    }
    const fogClearRemainingMs = getWoodsFogClearRemainingMs();
    if (woodsFogClearUntilMs > 0 && fogClearRemainingMs === 0) {
        woodsFogClearUntilMs = 0;
        persist();
        hud.showToast('The mist returns to Coral Isle woods');
    }
    hud.syncFogClear(fogClearRemainingMs);
    shrineModal.syncFogClearRemaining(fogClearRemainingMs);

    const stillMirrorRemainingMs = getStillMirrorRemainingMs();
    if (stillMirrorUntilMs > 0 && stillMirrorRemainingMs === 0) {
        stillMirrorUntilMs = 0;
        persist();
        hud.showToast('The Still Mirror blessing fades');
    }
    shrineModal.syncStillMirrorRemaining(stillMirrorRemainingMs);

    const isCoralWoodsCleared = Boolean(
        zone && CORAL_WOODS_ZONES.includes(zone.id) && fogClearRemainingMs > 0,
    );
    const clearTarget = isCoralWoodsCleared ? 1 : 0;
    if (woodsFogClearBlend !== clearTarget) {
        const step = dt * 0.75;
        woodsFogClearBlend =
            woodsFogClearBlend < clearTarget
                ? Math.min(1, woodsFogClearBlend + step)
                : Math.max(0, woodsFogClearBlend - step);
    }
    zone?.terrain?.setFogClearProgress?.(woodsFogClearBlend);
    atmosphere.setFogClearBlend(woodsFogClearBlend);

    const zoneFogThickness = zone?.terrain?.fogThickness ?? 0;
    const effectiveFogThickness = zoneFogThickness * (1 - woodsFogClearBlend);
    const perspFogBlend = Math.max(sitCamBlend, pavilionCamBlend, shrineCamBlend);
    const perspFogCurve = Math.pow(perspFogBlend, 2.2);
    const fogMult = THREE.MathUtils.lerp(1.0 + zoneFogThickness * 1.15, 0.75, woodsFogClearBlend);
    const horizonBoost =
        sitCamBlend > 0.01
            ? THREE.MathUtils.lerp(1.0, 1.25, THREE.MathUtils.clamp(1 - Math.abs(sitOrbitPitch) / 0.45, 0, 1))
            : 1.0;
    const fogAdd = perspFogCurve * effectiveFogThickness * 0.14 * horizonBoost;
    const timeCfg = atmosphere.update(dt, cycleElapsed, fogMult, fogAdd);
    const nextPhase = atmosphere.getCurrentPhase(cycleElapsed);
    const nextRainHud = atmosphere.getRainFactor() >= 0.25;
    if (nextPhase !== timeMode || nextRainHud !== hudRainState) {
        timeMode = nextPhase;
        hudRainState = nextRainHud;
        syncHudWeather();
        syncMoonShrineState();
        syncMomentRewardsUi(zoneManager.getCurrent());
    }
    weather.update(dt, elapsedTime, timeCfg, tideY, spawnWaterRipple);

    if (zone && !zoneManager.isTransitioning) {
        cinematic.update(dt);
        wanderer.setCinematicPose(cinematic.activePose);
        updateMoonCinematicDriver(elapsedTime);

        // Camera-aligned WASD / Arrow movement vector
        const yaw = BASE_CAM_YAW + orbitYawOffset;
        camForward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        camRight.set(Math.cos(yaw), 0, -Math.sin(yaw));
        manualDir.set(0, 0, 0);
        if (
            !cinematic.isBlockingInput &&
            !isInstrumentOpen() &&
            !entryPortal.isOpen() &&
            moonDrownTimer <= 0 &&
            moonReviveDeadlineMs <= 0
        ) {
            if (keys['w']) manualDir.add(camForward);
            if (keys['s']) manualDir.sub(camForward);
            if (keys['d']) manualDir.add(camRight);
            if (keys['a']) manualDir.sub(camRight);
            if (keys['arrowup']) manualDir.add(camForward);
            if (keys['arrowdown']) manualDir.sub(camForward);
            if (keys['arrowright']) manualDir.add(camRight);
            if (keys['arrowleft']) manualDir.sub(camRight);
            if (joystick.isActive) {
                manualDir.addScaledVector(camRight, joystick.vector.x);
                manualDir.addScaledVector(camForward, -joystick.vector.y);
            }
        }

        wanderer.update(dt, elapsedTime, manualDir, tideY, zone.navigation, wandererCallbacks);

        let moonLinkDragged = false;
        let showMoonLinkLine = false;
        if (moonLinkedPartnerId) {
            const partner = remoteWanderers.getPlayer(moonLinkedPartnerId);
            if (partner && partner.zoneId === zone.id) {
                const pA = wanderer.position;
                const pB = partner.currentPos;
                const dx = pB.x - pA.x;
                const dz = pB.z - pA.z;
                const dist = Math.hypot(dx, dz);

                const localTryingToMove =
                    manualDir.lengthSq() > 0.01 ||
                    wanderer.hasActivePath ||
                    wanderer.sitting ||
                    moonDrownTimer > 0 ||
                    moonReviveDeadlineMs > 0 ||
                    wanderer.praying ||
                    Boolean(sceneEditor?.isActive);
                if (!localTryingToMove && (partner.moving || dist > 1.55)) {
                    const inv = dist > 1e-4 ? 1 / dist : 0;
                    const trailDist = 1.15;
                    const goalX = pB.x - dx * inv * trailDist;
                    const goalZ = pB.z - dz * inv * trailDist;
                    const gx = goalX - pA.x;
                    const gz = goalZ - pA.z;
                    const gDist = Math.hypot(gx, gz);
                    if (gDist > 0.04) {
                        const pullSpeed = Math.max(4.6, gDist * 3.4);
                        const step = Math.min(gDist, pullSpeed * dt);
                        pA.x += (gx / gDist) * step;
                        pA.z += (gz / gDist) * step;
                        let surfY = zone.navigation.getSurfaceHeight(pA.x, pA.z, wanderer.onPier, pA.y);
                        if (wanderer.waterWalkUnlocked && !wanderer.onPier) {
                            surfY = Math.max(surfY, tideY + 0.03);
                        }
                        pA.y = THREE.MathUtils.lerp(pA.y, surfY, Math.min(1, dt * 14));
                        if (dist > 0.05) {
                            wanderer.facing = Math.atan2(dx, dz);
                        }
                        moonLinkDragged = true;
                    }
                }

                const startY = pA.y + 0.95;
                const endY = pB.y + 0.95;
                const sagBoost = 0.25 + Math.min(0.85, dist * 0.14);
                const posAttr = moonLinkGeo.getAttribute('position') as THREE.BufferAttribute;
                for (let i = 0; i <= MOON_LINK_SEGMENTS; i++) {
                    const t = i / MOON_LINK_SEGMENTS;
                    const px = THREE.MathUtils.lerp(pA.x, pB.x, t);
                    const pz = THREE.MathUtils.lerp(pA.z, pB.z, t);
                    const py = THREE.MathUtils.lerp(startY, endY, t) + Math.sin(t * Math.PI) * sagBoost;
                    moonLinkPositions[i * 3] = px;
                    moonLinkPositions[i * 3 + 1] = py;
                    moonLinkPositions[i * 3 + 2] = pz;
                }
                posAttr.needsUpdate = true;
                moonLinkMat.opacity = 0.65 + 0.2 * Math.sin(elapsedTime * 3.2);
                showMoonLinkLine = true;
            }
        }
        if (!showMoonLinkLine && moonLinkMat.opacity > 0) {
            moonLinkMat.opacity = 0;
        }

        const localMoving = manualDir.lengthSq() > 0.001 || wanderer.hasActivePath || moonLinkDragged;
        if (outgoingCoopOffer) {
            const partner = remoteWanderers.getPlayer(outgoingCoopOffer.targetUserId);
            const partnerDist = partner
                ? Math.hypot(
                    partner.currentPos.x - wanderer.position.x,
                    partner.currentPos.z - wanderer.position.z,
                )
                : 999;
            const walkedAway =
                (manualDir.lengthSq() > 0.25 && partnerDist > 3.5) ||
                wanderer.hasActivePath ||
                partnerDist > 10.5;
            if (walkedAway || Date.now() >= outgoingCoopOffer.expiresAt) {
                clearOutgoingOffer(true);
            }
        }
        if (incomingCoopOffer && Date.now() >= incomingCoopOffer.expiresAt) {
            clearIncomingOffer();
        }
        if (outgoingVoiceInvite && Date.now() >= outgoingVoiceInvite.expiresAt) {
            clearOutgoingVoiceInvite(true);
        }
        if (incomingVoiceInvite && Date.now() >= incomingVoiceInvite.expiresAt) {
            clearIncomingVoiceInvite();
        }
        pushLocalRoomState(false, localMoving);
        remoteWanderers.update(dt, elapsedTime);
        sparkBursts.update(dt);
        valleyMemoryApparition.update(dt, elapsedTime);
        if (starTransferFx.age >= 0) {
            starTransferFx.age += dt;
            const totalT = starTransferFx.age / starTransferFx.duration;
            if (totalT >= 0.72 && !starTransferFx.arrivedBurstDone) {
                starTransferFx.arrivedBurstDone = true;
                const to = starTransferFx.to;
                sparkBursts.spawn(to.x, to.y, to.z, starTransferFx.colorHex);
                sparkBursts.spawn(to.x, to.y + 0.15, to.z, 0xffffff);
                acceptRingMat.color.setHex(starTransferFx.colorHex);
                acceptFxState.age = 0;
                acceptFxState.x = to.x;
                acceptFxState.y = Math.max(0.05, to.y - 0.88);
                acceptFxState.z = to.z;
                acceptRingMesh.position.set(acceptFxState.x, acceptFxState.y, acceptFxState.z);
                acceptRingMesh.scale.setScalar(0.45);
                if (wanderer.position.y < tide.currentY + 0.35) {
                    water.spawnRipple(to.x, to.z, 1.25);
                }
                audio.init();
                audio.playMilestoneCue();
            }
            if (totalT >= 1) {
                starTransferFx.age = -1;
                starTransferMat.opacity = 0;
                starTransferDummy.scale.setScalar(0);
                starTransferDummy.updateMatrix();
                for (let i = 0; i < STAR_TRANSFER_COUNT; i++) {
                    starTransferMesh.setMatrixAt(i, starTransferDummy.matrix);
                }
                starTransferMesh.instanceMatrix.needsUpdate = true;
            } else {
                const fx = starTransferFx.from.x;
                const fy = starTransferFx.from.y;
                const fz = starTransferFx.from.z;
                const tx = starTransferFx.to.x;
                const ty = starTransferFx.to.y;
                const tz = starTransferFx.to.z;
                starTransferMat.opacity = 0.92;
                for (let i = 0; i < STAR_TRANSFER_COUNT; i++) {
                    const seed = starTransferSeeds[i]!;
                    const u = THREE.MathUtils.clamp((totalT - seed.delay) / (1 - seed.delay), 0, 1);
                    if (u <= 0 || u >= 1) {
                        starTransferDummy.scale.setScalar(0);
                        starTransferDummy.updateMatrix();
                        starTransferMesh.setMatrixAt(i, starTransferDummy.matrix);
                        continue;
                    }
                    const ease = u * u * (3 - 2 * u);
                    const dissolve = Math.sin(u * Math.PI);
                    const px = THREE.MathUtils.lerp(fx, tx, ease) + seed.spreadX * dissolve;
                    const pz = THREE.MathUtils.lerp(fz, tz, ease) + seed.spreadZ * dissolve;
                    const py =
                        THREE.MathUtils.lerp(fy, ty, ease) +
                        (seed.spreadY + seed.arcHeight) * Math.sin(u * Math.PI);
                    const s = Math.sin(u * Math.PI) * 1.15;
                    starTransferDummy.position.set(px, py, pz);
                    starTransferDummy.rotation.set(u * seed.spin * 0.4, elapsedTime * seed.spin, u * 2.2);
                    starTransferDummy.scale.setScalar(Math.max(0.001, s));
                    starTransferDummy.updateMatrix();
                    starTransferMesh.setMatrixAt(i, starTransferDummy.matrix);
                }
                starTransferMesh.instanceMatrix.needsUpdate = true;
            }
        }
        if (acceptFxState.age >= 0) {
            acceptFxState.age += dt;
            const duration = 0.95;
            const t = acceptFxState.age / duration;
            if (t >= 1) {
                acceptFxState.age = -1;
                acceptRingMat.opacity = 0;
                acceptRingMesh.scale.setScalar(0.001);
            } else {
                const ease = 1 - Math.pow(1 - t, 2.4);
                acceptRingMesh.position.set(
                    acceptFxState.x,
                    acceptFxState.y + ease * 0.85,
                    acceptFxState.z,
                );
                acceptRingMesh.scale.setScalar(0.65 + ease * 3.1);
                acceptRingMat.opacity = Math.sin(t * Math.PI) * 0.78;
            }
        }
        resourceSystem.update(
            dt,
            elapsedTime,
            wanderer.position,
            timeCfg,
            !cinematic.isBlockingInput && !wanderer.sitting,
            Math.floor(liveCycleSeconds / FULL_DAY_CYCLE_SECONDS),
            collectedSpotMap.get(zone.id),
        );
        forestWispSystem.update(
            dt,
            elapsedTime,
            wanderer.position,
            !cinematic.isBlockingInput && !wanderer.sitting,
        );
        rareMomentSystem.update(
            dt,
            elapsedTime,
            liveCycleSeconds,
            zone.id,
            wanderer.position,
            sampleCurrentTerrainHeight,
            !cinematic.isPlaying &&
            !sceneEditor?.isActive &&
            !pocketConsoleWantOpen &&
            !hasOpenInterface(),
            tideY,
        );
        winterZoneOverlay.update(
            dt,
            elapsedTime,
            timeCfg,
            zone.warmLights,
            tideY,
            cinematic.isPlaying,
        );
        for (const vis of activeChristmasTreeVisuals.values()) {
            vis.prop.update(dt, elapsedTime);
        }
        zone.update(dt, elapsedTime, tideY, timeCfg, wanderer.position);
        const resClear = resourceSystem.getFogClearPoints();
        const wispClear = forestWispSystem.getFogClearPoints();
        let fogClearPoints: readonly FogClearPoint[] = resClear;
        if (wispClear.length > 0) {
            combinedFogClearPoints.length = 0;
            for (let i = 0; i < resClear.length; i++) combinedFogClearPoints.push(resClear[i]!);
            for (let i = 0; i < wispClear.length; i++) combinedFogClearPoints.push(wispClear[i]!);
            fogClearPoints = combinedFogClearPoints;
        }
        updateFogClearLights(
            zone.warmLights,
            wanderer.position.x,
            wanderer.position.z,
            fogClearPoints,
        );
        projectiles.update(dt, tideY, projectileCallbacks, sampleCurrentWaterObstacle);

        if (cinematic.isBlockingInput || isInstrumentOpen()) {
            hud.setActionPrompt(null);
        } else if (wanderer.sitting) {
            hud.setActionPrompt('Stand up');
        } else if (wanderer.praying) {
            hud.setActionPrompt('Finish praying');
        } else {
            const active = interactables.update(wanderer.position.x, wanderer.position.z, wanderer.onPier);
            hud.setActionPrompt(active ? active.getLabel() : null);
        }

        const showBenchFriends =
            wanderer.sitting &&
            !cinematic.isBlockingInput &&
            !hasOpenInterface() &&
            Boolean(zone.getPavilionAnchor?.(wanderer.position.x, wanderer.position.z));
        if (showBenchFriends !== benchFriendsVisible && btnBenchFriends) {
            benchFriendsVisible = showBenchFriends;
            btnBenchFriends.classList.toggle('hidden', !showBenchFriends);
            btnBenchFriends.classList.toggle('flex', showBenchFriends);
        }
    }

    // Camera smoothing & 3D behind-the-back sitting transition (yields to OrbitControls in dev editor)
    if (!sceneEditor?.isActive) {
        if (followCamera) {
            const aspect = viewportWidth / viewportHeight;
            const worldHalf = (zone?.worldSize ?? 44) * 0.5;
            const safeHalf = Math.max(8, worldHalf - 4.0);
            const camPitchSin = CAM_HEIGHT / Math.hypot(CAM_DIST, CAM_HEIGHT);
            const zZoom = Math.max(computeMinZoom(zone?.worldSize ?? 44), cameraZoom);
            const halfVisX = (frustumSize * aspect) / (2 * zZoom);
            const halfVisZ = frustumSize / (2 * zZoom * camPitchSin);
            const maxPanX = Math.max(0, safeHalf - halfVisX);
            const maxPanZ = Math.max(0, safeHalf - halfVisZ);

            followTarget.set(
                THREE.MathUtils.clamp(wanderer.position.x, -maxPanX, maxPanX),
                wanderer.position.y + 0.45,
                THREE.MathUtils.clamp(wanderer.position.z, -maxPanZ, maxPanZ),
            );
        }
        if (tideOverviewTimer > 0) {
            tideOverviewTimer = Math.max(0, tideOverviewTimer - dt);
        }
        const desiredCam = followCamera && tideOverviewTimer <= 0 ? followTarget : fixedCamTarget;
        const desiredZoom =
            tideOverviewTimer > 0 ? computeMinZoom(zone?.worldSize ?? 44) : targetZoom;

        camTarget.lerp(desiredCam, Math.min(1, dt * 4.0));
        const portalDrift =
            entryPortal.isOpen() && !prefersReducedMotion
                ? Math.sin(elapsedTime * 0.14) * 0.12
                : 0;
        orbitYawOffset = THREE.MathUtils.lerp(
            orbitYawOffset,
            entryPortal.isOpen() ? portalDrift : targetOrbitYaw,
            Math.min(1, dt * 4.5),
        );
        if (Math.abs(cameraZoom - desiredZoom) > 1e-5) {
            cameraZoom = THREE.MathUtils.lerp(cameraZoom, desiredZoom, Math.min(1, dt * 5.0));
            if (Math.abs(cameraZoom - desiredZoom) <= 1e-5) cameraZoom = desiredZoom;
        }
        if (Math.abs(cameraZoom - lastCameraZoom) > 1e-5) {
            camera.zoom = cameraZoom;
            lastCameraZoom = cameraZoom;
            camera.updateProjectionMatrix();
        }

        const yaw = BASE_CAM_YAW + orbitYawOffset;
        camera.position.set(
            camTarget.x + Math.sin(yaw) * CAM_DIST,
            camTarget.y + CAM_HEIGHT,
            camTarget.z + Math.cos(yaw) * CAM_DIST,
        );
        camera.lookAt(camTarget);

        const closeCamActive = wanderer.sitting || wanderer.playingInstrument !== null;
        if (closeCamActive && !wasCloseCam) {
            sitOrbitYaw = 0;
            targetSitOrbitYaw = 0;
            sitOrbitPitch = DEFAULT_SIT_PITCH;
            targetSitOrbitPitch = DEFAULT_SIT_PITCH;
        }
        wasCloseCam = closeCamActive;

        const blendStep = dt / CAM_BLEND_DURATION;
        sitCamBlend = moveBlendToward(sitCamBlend, closeCamActive ? 1.0 : 0.0, blendStep);

        sitOrbitYaw = THREE.MathUtils.lerp(sitOrbitYaw, targetSitOrbitYaw, Math.min(1, dt * 8.0));
        sitOrbitPitch = THREE.MathUtils.lerp(sitOrbitPitch, targetSitOrbitPitch, Math.min(1, dt * 8.0));

        const shrineTargetBlend = wanderer.praying && shrineCamAnchor ? 1.0 : 0.0;
        shrineCamBlend = moveBlendToward(shrineCamBlend, shrineTargetBlend, blendStep);

        const activePavilion =
            !wanderer.praying && !cinematic.isPlaying && tideOverviewTimer <= 0
                ? (zone?.getPavilionAnchor?.(wanderer.position.x, wanderer.position.z) ?? null)
                : null;
        if (activePavilion) {
            lastPavilionAnchor = activePavilion;
            if (
                zone?.id === 'terraceMeadow' &&
                !specialBoatStarted &&
                !specialBoatQuestCompleted &&
                isSpecialBoatPlayer()
            ) {
                specialBoatStarted = true;
                persist();
                syncZoneSpecialBoatVisibility(zone);
                audio.playWindChime(0.28, 3, activePavilion.x, activePavilion.z);
                sparkBursts.spawn(
                    wanderer.position.x,
                    wanderer.position.y + 1.1,
                    wanderer.position.z,
                    0xffe4a8,
                );
                hud.showToast(
                    'Drifting paper boats have appeared across the waters — follow the Moon Guide to trace back your steps',
                    { priority: 'high' },
                );
                refreshQuest();
            }
        }
        pavilionCamBlend = moveBlendToward(pavilionCamBlend, activePavilion ? 1.0 : 0.0, blendStep);

        if (
            pendingTideReveal &&
            sitCamBlend <= 0 &&
            shrineCamBlend <= 0 &&
            (pavilionCamBlend <= 0.25 || tideOverviewTimer < 3.2)
        ) {
            const reveal = pendingTideReveal;
            pendingTideReveal = null;
            pendingTideTarget = null;
            reveal();
        }

        let activePerspDist = CAM_ORTHO_DIST;
        if (cinematic.isPlaying || sitCamBlend > 0 || shrineCamBlend > 0 || pavilionCamBlend > 0) {
            const halfH = frustumSize / (2 * Math.max(0.5, cameraZoom));
            isoDir.set(Math.sin(yaw) * CAM_DIST, CAM_HEIGHT, Math.cos(yaw) * CAM_DIST).normalize();
            const orthoDist = halfH / Math.tan(THREE.MathUtils.degToRad(DOLLY_ORTHO_FOV * 0.5));
            isoPerspPos.copy(camTarget).addScaledVector(isoDir, orthoDist);
            baseCamLookAt.copy(camTarget);
            let baseFov = DOLLY_ORTHO_FOV;
            let baseDist = orthoDist;

            if (pavilionCamBlend > 0 && lastPavilionAnchor) {
                const ps = pavilionCamBlend * pavilionCamBlend * (3 - 2 * pavilionCamBlend);
                const pavYaw = lastPavilionAnchor.yaw + 0.18 + orbitYawOffset;
                const dist = 3.55;
                sitCamPos.set(
                    lastPavilionAnchor.x + Math.sin(pavYaw) * dist,
                    lastPavilionAnchor.y + 1.52,
                    lastPavilionAnchor.z + Math.cos(pavYaw) * dist,
                );
                sitCamLookAt.set(
                    lastPavilionAnchor.x,
                    lastPavilionAnchor.y + 0.88,
                    lastPavilionAnchor.z,
                );
                const res = blendDollyPose(
                    isoPerspPos,
                    camTarget,
                    DOLLY_ORTHO_FOV,
                    sitCamPos,
                    sitCamLookAt,
                    50,
                    ps,
                    blendedLookAt,
                    baseCamLookAt,
                );
                isoPerspPos.copy(blendedLookAt);
                baseFov = res.fov;
                baseDist = res.dist;
            }

            const setPersp = (fov: number, dist: number, lookAt: THREE.Vector3): void => {
                perspCamera.fov = fov;
                perspCamera.near = Math.max(0.15, dist - 90);
                perspCamera.far = dist + 150;
                perspCamera.updateProjectionMatrix();
                perspCamera.lookAt(lookAt);
                activeCamera = perspCamera;
                activePerspDist = dist;
            };

            if (cinematic.isPlaying) {
                const cinPose = cinematic.getHeroCameraPose(
                    wanderer.position,
                    sitCamPos,
                    sitCamLookAt,
                );
                if (cinPose) {
                    const res = blendDollyPose(
                        isoPerspPos,
                        baseCamLookAt,
                        baseFov,
                        sitCamPos,
                        sitCamLookAt,
                        cinPose.fov,
                        cinPose.blend,
                        perspCamera.position,
                        blendedLookAt,
                    );
                    setPersp(res.fov, res.dist, blendedLookAt);
                } else if (pavilionCamBlend > 0 && lastPavilionAnchor) {
                    perspCamera.position.copy(isoPerspPos);
                    setPersp(baseFov, baseDist, baseCamLookAt);
                } else {
                    activeCamera = camera;
                }
            } else {

                if (shrineCamBlend > 0 && shrineCamAnchor) {
                    const s = shrineCamBlend * shrineCamBlend * (3 - 2 * shrineCamBlend);
                    const camYaw = wanderer.facing + Math.PI - 0.62;
                    const dist = 3.8;
                    sitCamPos.set(
                        wanderer.position.x + Math.sin(camYaw) * dist,
                        wanderer.position.y + 1.48,
                        wanderer.position.z + Math.cos(camYaw) * dist,
                    );
                    sitCamLookAt.set(
                        THREE.MathUtils.lerp(wanderer.position.x, shrineCamAnchor.x, 0.36),
                        wanderer.position.y + 0.94,
                        THREE.MathUtils.lerp(wanderer.position.z, shrineCamAnchor.z, 0.36),
                    );
                    const res = blendDollyPose(
                        isoPerspPos,
                        baseCamLookAt,
                        baseFov,
                        sitCamPos,
                        sitCamLookAt,
                        42,
                        s,
                        perspCamera.position,
                        blendedLookAt,
                    );
                    setPersp(res.fov, res.dist, blendedLookAt);
                } else if (sitCamBlend > 0) {
                    const s = sitCamBlend * sitCamBlend * (3 - 2 * sitCamBlend);
                    const isPlayingInst = wanderer.playingInstrument !== null;
                    const yawOffset = isPlayingInst ? (wanderer.sitting ? -0.45 : Math.PI - 0.55) : 0;
                    const sitYaw = wanderer.facing + yawOffset + sitOrbitYaw;
                    const cosP = Math.cos(sitOrbitPitch);
                    const sinP = Math.sin(sitOrbitPitch);
                    const fwdX = Math.sin(sitYaw);
                    const fwdZ = Math.cos(sitYaw);
                    const sitDist = 2.95 / Math.max(0.65, cameraZoom * 0.9);
                    const pivotY = wanderer.position.y + 0.95;

                    sitCamPos.set(
                        wanderer.position.x - fwdX * cosP * sitDist,
                        pivotY + sinP * sitDist + 0.16,
                        wanderer.position.z - fwdZ * cosP * sitDist,
                    );
                    if (isPlayingInst) {
                        sitCamLookAt.set(
                            wanderer.position.x,
                            pivotY - (wanderer.sitting ? 0.28 : 0.22) - sinP * 0.25,
                            wanderer.position.z,
                        );
                    } else {
                        sitCamLookAt.set(
                            wanderer.position.x + fwdX * cosP * 2.8,
                            pivotY - sinP * 1.15 + 0.15,
                            wanderer.position.z + fwdZ * cosP * 2.8,
                        );
                    }

                    const res = blendDollyPose(
                        isoPerspPos,
                        baseCamLookAt,
                        baseFov,
                        sitCamPos,
                        sitCamLookAt,
                        48,
                        s,
                        perspCamera.position,
                        blendedLookAt,
                    );
                    setPersp(res.fov, res.dist, blendedLookAt);
                } else if (pavilionCamBlend > 0 && lastPavilionAnchor) {
                    perspCamera.position.copy(isoPerspPos);
                    setPersp(baseFov, baseDist, baseCamLookAt);
                } else {
                    activeCamera = camera;
                }
            }
        } else {
            activeCamera = camera;
        }
        const fogDepthScale =
            activeCamera === perspCamera
                ? Math.min(1, CAM_ORTHO_DIST / Math.max(CAM_ORTHO_DIST, activePerspDist))
                : 1;
        atmosphere.setFogDepthScale(fogDepthScale);
    } else {
        atmosphere.setFogDepthScale(1);
    }

    sceneEditor?.syncCamera(activeCamera);
    if (zoneManager.isTransitioning && propPlacement.isActive) {
        propPlacement.cancel();
    }
    propPlacement.update(dt, performance.now() * 0.001);
    updateMoonFrame(dt);
    audioRightVec.set(1, 0, 0).applyQuaternion(activeCamera.quaternion);
    const nearestWave = updateWaveProximitySample(
        dt,
        zone,
        wanderer.position.x,
        wanderer.position.z,
        tideY,
    );
    audioListenerScratch.x = wanderer.position.x;
    audioListenerScratch.z = wanderer.position.z;
    audioListenerScratch.rightX = audioRightVec.x;
    audioListenerScratch.rightZ = audioRightVec.z;
    audioListenerScratch.nearestLitLantern =
        zone?.getNearestLitLantern?.(wanderer.position.x, wanderer.position.z) ?? null;
    audioListenerScratch.nearestWave = nearestWave;
    audio.update(dt, timeMode, tide.highTide, atmosphere.getRainFactor(), audioListenerScratch);
    if (zone && !isEditorMode) {
        updateWarmLightPool(
            zone.warmLights,
            activeCamera,
            camTarget.x,
            camTarget.z,
            effectiveFogThickness,
            dt,
        );
    }
    const curZoneId = zone?.id;
    const isSaltFlatsZone = Boolean(
        curZoneId && (GLASS_FLATS_ZONES.includes(curZoneId) || zone?.theme === 'saltflats'),
    );
    const isDesertNightSkyZone =
        curZoneId === 'glass_flats_beach' || curZoneId === 'glass_flats_shallows';
    const rainFactorNow = atmosphere.getRainFactor();
    const targetNightSkyBoost = isSaltFlatsZone || isDesertNightSkyZone ? 1.0 : 0.0;
    const clearNightWater = THREE.MathUtils.clamp(timeCfg.stars * (1 - rainFactorNow * 0.82), 0, 1);
    const nightWaterReflect = isSaltFlatsZone
        ? clearNightWater
        : isDesertNightSkyZone
            ? 0
            : clearNightWater * 0.16;
    water.setNightReflection(nightWaterReflect);

    const fogColorNow =
        scene.fog instanceof THREE.FogExp2
            ? scene.fog.color
            : scene.background instanceof THREE.Color
                ? scene.background
                : atmosphere.hemiLight.color;
    sky.update(
        activeCamera,
        dt,
        elapsedTime,
        timeCfg,
        fogColorNow,
        atmosphere.sunLight.position,
        rainFactorNow,
        targetNightSkyBoost,
    );
    updateSeatedScryOcclusion(activeCamera, dt);
    renderer.render(scene, activeCamera);
    updateScryingYoutubeOverlay(activeCamera, dt);
    perfOverlay?.update(dt, now, renderer, scene, activeQuality);

    if (!initialRenderDone) {
        initialRenderDone = true;
        requestAnimationFrame(() => {
            hud.dismissLoadingScreen();
            if (isTouchDevice()) {
                hud.enableMobileAutoHide(hasOpenInterface);
            }
        });
    }
}

window.addEventListener('pagehide', () => {
    voiceChat?.leaveRoom();
    roomClient.disconnect();
});

window.addEventListener('beforeunload', () => {
    voiceChat?.leaveRoom();
    roomClient.disconnect();
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
    } else if (!rafId && !consoleAwayActive) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
    }
});

if (!document.hidden) {
    rafId = requestAnimationFrame(animate);
}

// Auto-hide .cozy-scroll scrollbars when idle; reveal briefly only while scrolling.
const cozyScrollTimers = new WeakMap<HTMLElement, number>();
document.addEventListener(
    'scroll',
    (ev) => {
        const el = ev.target;
        if (!(el instanceof HTMLElement) || !el.classList.contains('cozy-scroll')) return;
        el.classList.add('is-scrolling');
        const prev = cozyScrollTimers.get(el);
        if (prev !== undefined) window.clearTimeout(prev);
        cozyScrollTimers.set(
            el,
            window.setTimeout(() => {
                el.classList.remove('is-scrolling');
                cozyScrollTimers.delete(el);
            }, 850),
        );
    },
    { capture: true, passive: true },
);