import './ui/styles/main.css';
import * as THREE from 'three';
import {
    DIURNAL_PHASES,
    getNextDiurnalPhase,
    PHASE_DURATION_SECONDS,
    type DiurnalPhase,
} from './assets/palettes/timePalettes';
import {
    DEFAULT_HAIR_ID,
    SHRINE_APPEARANCE_IDS,
    isCloakId,
    isInstrumentId,
    type CloakId,
    type HairId,
    type InstrumentId,
} from './assets/palettes/cosmetics';
import { isHairId } from './entities/wanderer/hair/HairStyle';
import { AtmosphereSystem } from './environment/AtmosphereSystem';
import {
    AudioEngine,
    DEFAULT_SOUNDSCAPE_MIX,
    type FootstepSurface,
    type SoundscapeMix,
} from './environment/AudioEngine';
import { FULL_DAY_CYCLE_SECONDS, ResourceSystem } from './environment/ResourceSystem';
import { TideSystem } from './environment/TideSystem';
import { WaterSystem } from './environment/WaterSystem';
import { WeatherParticles } from './environment/WeatherParticles';
import { InteractableManager } from './entities/InteractableManager';
import { CinematicDirector } from './core/CinematicDirector';
import { findWaterSkipTarget, ProjectileSystem } from './entities/Projectiles';
import { Wanderer, type ZoneNavigationContext } from './entities/Wanderer';
import { ZoneManager } from './zones/ZoneManager';
import type { ZoneId, ZoneInstance } from './zones/ZoneTypes';
import { terraceMeadowZone } from './zones/terraceMeadow';
import { openShallowsZone } from './zones/openShallows';
import { buildCustomZoneDefinition, loadCustomZoneDefinitions } from './zones/customZone';
import { LANTERN_PLACEMENTS } from './zones/terraceMeadow/layout';
import terracePlacedProps from './zones/terraceMeadow/placedProps.json';
import type { PlacedPropSpec } from './zones/placedProps';
import { HudController } from './ui/HudController';
import { CustomizationDrawer } from './ui/CustomizationDrawer';
import { InstrumentOverlay } from './ui/InstrumentOverlay';
import { SettingsDrawer, type FpsCap, type GraphicsQuality } from './ui/SettingsDrawer';
import { FieldJournal } from './ui/FieldJournal';
import { ShrineModal } from './ui/ShrineModal';
import { TouchJoystick } from './ui/TouchJoystick';

const isTouchDevice = (): boolean =>
    window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

const isGraphicsQuality = (v: unknown): v is GraphicsQuality =>
    v === 'low' || v === 'medium' || v === 'high';
const isFpsCap = (v: unknown): v is FpsCap => v === 30 || v === 45 || v === 60;

interface GraphicsPresetConfig {
    readonly maxDpr: number;
    readonly shadows: boolean;
    readonly shadowMapSize: 512 | 1024;
    readonly shadowType: THREE.ShadowMapType;
}

const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPresetConfig> = {
    low: { maxDpr: 1.0, shadows: false, shadowMapSize: 512, shadowType: THREE.PCFShadowMap },
    medium: { maxDpr: 1.15, shadows: true, shadowMapSize: 512, shadowType: THREE.PCFShadowMap },
    high: { maxDpr: 1.5, shadows: true, shadowMapSize: 1024, shadowType: THREE.PCFSoftShadowMap },
};

// ---------------------------------------------------------------------------
// Local persistence (compatible with v2 multi-zone schema + v1 fallback)
// ---------------------------------------------------------------------------
const SAVE_KEY = 'lowtide_cozy_save_v2';

interface LowtideSave {
    cloakColor: CloakId;
    wearHat: boolean;
    hairStyle: HairId;
    waterWalkUnlocked: boolean;
    moments: string[];
    completedMomentZones?: string[];
    litLanterns: Record<string, string[]>;
    resources?: { sunmotes: number; starlight: number };
    collectedCaches?: Record<string, string[]>;
    collectedSpots?: Record<string, Record<string, number>>;
    unlockedItems?: string[];
    unlockedInstruments?: InstrumentId[];
    graphicsQuality?: GraphicsQuality;
    fpsCap?: FpsCap;
}

function getDefaultLitLanterns(): Record<string, string[]> {
    const props = Array.isArray(terracePlacedProps)
        ? (terracePlacedProps as readonly PlacedPropSpec[])
        : ((terracePlacedProps as { props?: readonly PlacedPropSpec[] }).props ?? []);
    const placedDefaults = props
        .map((p, i) => (p.type === 'lantern' && p.variant !== 'Unlit' ? `placed_lantern_${i + 1}` : null))
        .filter((id): id is string => id !== null);
    return {
        terraceMeadow: [...LANTERN_PLACEMENTS.filter((l) => l.defaultLit).map((l) => l.id), ...placedDefaults],
    };
}

function loadSave(): LowtideSave {
    const fallback: LowtideSave = {
        cloakColor: 'terracotta',
        wearHat: true,
        hairStyle: DEFAULT_HAIR_ID,
        waterWalkUnlocked: false,
        moments: [],
        completedMomentZones: [],
        litLanterns: getDefaultLitLanterns(),
        resources: { sunmotes: 0, starlight: 0 },
        collectedSpots: {},
        unlockedItems: [],
        unlockedInstruments: [],
        graphicsQuality: isTouchDevice() ? 'medium' : 'high',
        fpsCap: 60,
    };
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw) as Partial<LowtideSave>;
        const resRaw = parsed.resources;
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
            wearHat: typeof parsed.wearHat === 'boolean' ? parsed.wearHat : fallback.wearHat,
            hairStyle: isHairId(parsed.hairStyle) ? parsed.hairStyle : fallback.hairStyle,
            waterWalkUnlocked:
                typeof parsed.waterWalkUnlocked === 'boolean'
                    ? parsed.waterWalkUnlocked
                    : fallback.waterWalkUnlocked,
            moments: Array.isArray(parsed.moments) ? parsed.moments.filter((x) => typeof x === 'string') : [],
            completedMomentZones: Array.isArray(parsed.completedMomentZones)
                ? parsed.completedMomentZones.filter((x): x is string => typeof x === 'string')
                : [],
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
            graphicsQuality: isGraphicsQuality(parsed.graphicsQuality)
                ? parsed.graphicsQuality
                : fallback.graphicsQuality,
            fpsCap: isFpsCap(parsed.fpsCap) ? parsed.fpsCap : fallback.fpsCap,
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

let maxPixelRatio = 1.5;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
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
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 0.85) return 22.0;
    if (aspect < 1.25) return 18.0;
    return 15.6;
}

let frustumSize = computeFrustumSize();
const aspect0 = window.innerWidth / Math.max(1, window.innerHeight);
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

const BASE_CAM_YAW = 0.24;
const CAM_DIST = 34;
const CAM_HEIGHT = 25.5;
const ISO_MATCH_FOV = 18;
const DEFAULT_SIT_PITCH = 0.14;
const camTarget = new THREE.Vector3(-1.35, 0.55, 1.55);
let fixedCamTarget = camTarget.clone();

// Runtime state
const saveData = loadSave();
const unlockedMoments = new Set<string>(saveData.moments);
const completedMomentZones = new Set<string>(saveData.completedMomentZones ?? []);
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
if (SHRINE_APPEARANCE_IDS.has(saveData.hairStyle) && !unlockedItems.has(saveData.hairStyle)) {
    saveData.hairStyle = DEFAULT_HAIR_ID;
}
const unlockedInstruments = new Set<InstrumentId>(saveData.unlockedInstruments ?? []);

const isPortraitViewport = (): boolean =>
    window.innerWidth / Math.max(1, window.innerHeight) < 0.85;

const MAX_ZOOM = 2.2;
function computeMinZoom(worldSize: number): number {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const camPitchSin = CAM_HEIGHT / Math.hypot(CAM_DIST, CAM_HEIGHT);
    const safeSpan = Math.max(20, worldSize - 10);
    const minW = (frustumSize * aspect) / safeSpan;
    const minZ = frustumSize / (safeSpan * camPitchSin);
    return Math.min(1.8, Math.max(0.85, Math.ceil(Math.max(minW, minZ) * 20) / 20));
}

let timeMode: DiurnalPhase = 'morning';
let cycleElapsed = 0;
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
let graphicsQuality: GraphicsQuality = saveData.graphicsQuality ?? (isTouchDevice() ? 'medium' : 'high');
let fpsCap: FpsCap = saveData.fpsCap ?? 60;
let minFrameMs = 1000 / fpsCap;

function persist(): void {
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
    writeSave({
        cloakColor: saveData.cloakColor,
        wearHat: saveData.wearHat,
        hairStyle: saveData.hairStyle,
        waterWalkUnlocked: saveData.waterWalkUnlocked,
        moments: Array.from(unlockedMoments),
        completedMomentZones: Array.from(completedMomentZones),
        litLanterns: litObj,
        resources: { ...resources },
        collectedSpots: spotsObj,
        unlockedItems: Array.from(unlockedItems),
        unlockedInstruments: Array.from(unlockedInstruments),
        graphicsQuality,
        fpsCap,
    });
}

// Environment & entity systems
const tide = new TideSystem();
const water = new WaterSystem(scene);
water.update(0, tide.currentY);
const atmosphere = new AtmosphereSystem(scene, water);

function applyGraphicsQuality(quality: GraphicsQuality): void {
    graphicsQuality = quality;
    const preset = GRAPHICS_PRESETS[quality];
    maxPixelRatio = preset.maxDpr;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.setSize(window.innerWidth, window.innerHeight);

    const shaderFlagsChanged =
        renderer.shadowMap.enabled !== preset.shadows ||
        renderer.shadowMap.type !== preset.shadowType;
    renderer.shadowMap.enabled = preset.shadows;
    renderer.shadowMap.type = preset.shadowType;
    atmosphere.setShadowQuality(preset.shadows, preset.shadowMapSize);

    if (shaderFlagsChanged) {
        scene.traverse((obj) => {
            const mat = (obj as THREE.Mesh).material;
            if (!mat) return;
            const mats = Array.isArray(mat) ? mat : [mat];
            for (const m of mats) m.needsUpdate = true;
        });
    }
}

applyGraphicsQuality(graphicsQuality);
const weather = new WeatherParticles(scene);
const audio = new AudioEngine();
const audioRightVec = new THREE.Vector3(1, 0, 0);
const projectiles = new ProjectileSystem(scene);
const interactables = new InteractableManager();
const cinematic = new CinematicDirector();
const wanderer = new Wanderer(scene, saveData.cloakColor, saveData.wearHat, saveData.hairStyle);
wanderer.setWaterWalk(saveData.waterWalkUnlocked);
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
const hasBlockingModalOpen = (): boolean =>
    settingsDrawer.isOpen() ||
    customizeDrawer.isOpen() ||
    fieldJournal.isOpen() ||
    shrineModal.isOpen();

const hasOpenInterface = (): boolean => hasBlockingModalOpen() || instrumentOverlay.isOpen();

const syncInterfaceChrome = (): void => {
    hud.setInterfaceOpen(hasOpenInterface(), hasOpenInterface());
};

let lastInstrumentTapTime = 0;
let lastInstrumentTapX = 0;
let lastInstrumentTapY = 0;

const closeInstrument = (): void => {
    lastInstrumentTapTime = 0;
    instrumentOverlay.setOpen(false);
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
    instrumentOverlay.setOpen(true);
    customizeDrawer.syncInstruments(unlockedInstruments, id);
    syncInterfaceChrome();
    hud.revealMobileHud();
};

const closeAllDrawers = () => {
    lastInstrumentTapTime = 0;
    settingsDrawer.setOpen(false);
    customizeDrawer.setOpen(false);
    fieldJournal.setOpen(false);
    shrineModal.setOpen(false);
    instrumentOverlay.setOpen(false);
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
        if (document.exitFullscreen) void document.exitFullscreen().catch(() => {});
        else docAny.webkitExitFullscreen?.();
    } else {
        if (document.documentElement.requestFullscreen) {
            void document.documentElement.requestFullscreen().catch(() => {});
        } else {
            rootAny.webkitRequestFullscreen?.();
        }
    }
};

const syncHudWeather = (): void => {
    hud.syncTopHud(timeMode, tide.highTide, audioEnabled, hudRainState);
};

const hud = new HudController({
    onCycleTime: () => {
        audio.init();
        const curIdx = DIURNAL_PHASES.indexOf(timeMode);
        timeMode = getNextDiurnalPhase(timeMode);
        const nextIdx = DIURNAL_PHASES.indexOf(timeMode);
        const fullCycles = Math.floor(cycleElapsed / FULL_DAY_CYCLE_SECONDS) + (nextIdx <= curIdx ? 1 : 0);
        cycleElapsed = fullCycles * FULL_DAY_CYCLE_SECONDS + nextIdx * PHASE_DURATION_SECONDS;
        syncHudWeather();
    },
    onToggleAudio: () => {
        audio.init();
        audioEnabled = !audioEnabled;
        audio.setEnabled(audioEnabled);
        syncHudWeather();
    },
    onToggleFullscreen: () => {
        audio.init();
        toggleFullscreen();
    },
    onToggleCustomize: () => {
        audio.init();
        const open = !customizeDrawer.isOpen();
        closeAllDrawers();
        customizeDrawer.setOpen(open);
        syncInterfaceChrome();
    },
    onToggleSettings: () => {
        audio.init();
        const open = !settingsDrawer.isOpen();
        closeAllDrawers();
        settingsDrawer.setOpen(open);
        syncInterfaceChrome();
    },
    onToggleJournal: () => {
        audio.init();
        const open = !fieldJournal.isOpen();
        closeAllDrawers();
        fieldJournal.setOpen(open);
        syncInterfaceChrome();
    },
    onTriggerAction: () => {
        audio.init();
        triggerActiveInteraction();
    },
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
        applyGraphicsQuality(quality);
        persist();
    },
    onSelectFps: (fps) => {
        fpsCap = fps;
        minFrameMs = 1000 / fpsCap;
        persist();
    },
    onChangeMix: (channel, val) => {
        audio.init();
        mix[channel] = val;
        audio.setMix({ [channel]: val });
    },
    onResetProgress: () => {
        audio.init();
        cinematic.cancel();
        wanderer.setCinematicPose(null);
        hud.setCinematicMode(false);
        saveData.waterWalkUnlocked = false;
        wanderer.setWaterWalk(false);
        unlockedMoments.clear();
        completedMomentZones.clear();
        litLanternMap.clear();
        for (const [zoneKey, ids] of Object.entries(getDefaultLitLanterns())) {
            litLanternMap.set(zoneKey, new Set(ids));
        }
        resources.sunmotes = 0;
        resources.starlight = 0;
        collectedSpotMap.clear();
        unlockedItems.clear();
        unlockedInstruments.clear();
        if (SHRINE_APPEARANCE_IDS.has(saveData.hairStyle)) {
            saveData.hairStyle = DEFAULT_HAIR_ID;
            wanderer.setHairStyle(DEFAULT_HAIR_ID);
            customizeDrawer.syncHair(DEFAULT_HAIR_ID);
        }
        tide.setHighTide(true);
        tide.currentY = tide.targetY;
        water.update(elapsedTime, tide.currentY);
        persist();
        closeAllDrawers();
        syncHudWeather();
        hud.syncResources(resources.sunmotes, resources.starlight);
        shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems);
        customizeDrawer.syncUnlockedItems(unlockedItems);
        customizeDrawer.syncInstruments(unlockedInstruments, null);
        zoneManager.loadZone('terraceMeadow');
        hud.showToast('Journey progress reset — High Tide returns');
    },
    onClose: closeAllDrawers,
});

const customizeDrawer = new CustomizationDrawer({
    onSelectCloak: (cloak) => {
        saveData.cloakColor = cloak;
        wanderer.setCloak(cloak);
        persist();
    },
    onSelectHair: (hair) => {
        if (SHRINE_APPEARANCE_IDS.has(hair) && !unlockedItems.has(hair)) return;
        saveData.hairStyle = hair;
        wanderer.setHairStyle(hair);
        persist();
    },
    onToggleHat: () => {
        saveData.wearHat = !saveData.wearHat;
        wanderer.setWearHat(saveData.wearHat);
        persist();
        return saveData.wearHat;
    },
    onTogglePlayInstrument: (id) => {
        audio.init();
        if (!unlockedInstruments.has(id)) return;
        if (instrumentOverlay.isOpen() && wanderer.playingInstrument === id) {
            closeInstrument();
        } else {
            openInstrument(id);
        }
    },
    onChangeInstrumentScale: (scale) => {
        instrumentOverlay.setScale(scale, false);
    },
    onClose: closeAllDrawers,
});

const instrumentOverlay = new InstrumentOverlay({
    onPlayNote: (midiNote) => {
        audio.init();
        audio.playUkuleleNote(midiNote);
        wanderer.triggerStrum();
    },
    onScaleChange: (scale) => {
        customizeDrawer.syncInstrumentScale(scale);
    },
    onClose: closeInstrument,
});

const fieldJournal = new FieldJournal({
    onClose: closeAllDrawers,
});

const shrineModal = new ShrineModal({
    onPurchase: (item) => {
        if (unlockedItems.has(item.id)) return false;
        if (resources.sunmotes < item.costSunmotes || resources.starlight < item.costStarlight) {
            return false;
        }
        resources.sunmotes -= item.costSunmotes;
        resources.starlight -= item.costStarlight;
        unlockedItems.add(item.id);
        if (item.category === 'appearance' && isHairId(item.id)) {
            saveData.hairStyle = item.id;
            wanderer.setHairStyle(item.id);
            customizeDrawer.syncHair(item.id);
        }
        persist();
        audio.init();
        audio.playResourceChime('sunmotes');
        hud.syncResources(resources.sunmotes, resources.starlight);
        shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems);
        customizeDrawer.syncUnlockedItems(unlockedItems);
        hud.showToast(`Unlocked ${item.label}`);
        return true;
    },
    onClose: closeAllDrawers,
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

function tryAwardZoneCompletion(zone: ZoneInstance): boolean {
    if (zone.moments.length === 0 || completedMomentZones.has(zone.id)) return false;
    if (!zone.moments.every((m) => unlockedMoments.has(m.id))) return false;
    completedMomentZones.add(zone.id);
    resources.starlight += 1;
    return true;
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
            hud.syncLanternProgress(zoneManager.getCurrent()?.getLanternProgress?.() ?? null);
            return nextLit;
        },
        areAllLanternsLit: (zoneId: ZoneId, lanternIds: readonly string[]) => {
            const set = litLanternMap.get(zoneId);
            return Boolean(set && lanternIds.every((id) => set.has(id)));
        },
        isHighTide: () => tide.highTide,
        toggleTide: () => {
            const nowHigh = tide.toggle();
            syncHudWeather();
            return nowHigh;
        },
        hasWaterWalk: () => wanderer.waterWalkUnlocked,
        unlockWaterWalk: () => {
            if (wanderer.waterWalkUnlocked) return;
            wanderer.setWaterWalk(true);
            saveData.waterWalkUnlocked = true;
            persist();
            audio.playMilestoneCue();
            hud.showToast('Blessing Awakened — You can now walk across water');
        },
        revokeWaterWalk: () => {
            if (!wanderer.waterWalkUnlocked) return;
            wanderer.setWaterWalk(false);
            saveData.waterWalkUnlocked = false;
            persist();
            audio.playToriiAbsorb();
            hud.showToast('The dark torii absorbs your water-walking blessing');
        },
        showToast: (message: string) => hud.showToast(message),
        playCinematic: (spec) => {
            closeAllDrawers();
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
            zoneManager.transitionTo(targetZone, spawnOverride, (faded) => hud.setZoneFade(faded));
        },
        unlockMoment: (momentId: string) => {
            if (unlockedMoments.has(momentId)) return false;
            unlockedMoments.add(momentId);
            resources.sunmotes += 1;
            const currentZone = zoneManager.getCurrent();
            const zoneCompleted = currentZone ? tryAwardZoneCompletion(currentZone) : false;
            persist();
            audio.init();
            if (zoneCompleted) {
                audio.playMilestoneCue();
            } else {
                audio.playResourceChime('sunmotes');
            }
            hud.syncResources(
                resources.sunmotes,
                resources.starlight,
                zoneCompleted ? 'starlight' : 'sunmotes',
            );
            shrineModal.syncBalances(resources.sunmotes, resources.starlight);
            if (currentZone) {
                fieldJournal.render(currentZone.moments, unlockedMoments);
                const found = currentZone.moments.find((m) => m.id === momentId);
                if (zoneCompleted) {
                    hud.showToast(
                        found
                            ? `Moment Recorded: ${found.title} — Zone Complete! (+1 Sunmote, +1 Starlight)`
                            : 'All zone moments complete! (+1 Sunmote, +1 Starlight)',
                    );
                } else {
                    hud.showToast(
                        found
                            ? `Moment Recorded: ${found.title} (+1 Sunmote)`
                            : 'Moment Recorded (+1 Sunmote)',
                    );
                }
            }
            return true;
        },
        toggleSit: (spot) => wanderer.toggleSit(spot),
        isPlayerSitting: () => wanderer.sitting,
        batchStaticFoliage: () => !isEditorMode,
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
        openShrineModal: (shrinePos) => {
            closeAllDrawers();
            if (shrinePos) {
                wanderer.startPraying(shrinePos.x, shrinePos.z);
                shrineCamAnchor ??= new THREE.Vector3();
                shrineCamAnchor.set(shrinePos.x, shrinePos.y, shrinePos.z);
            }
            shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems);
            shrineModal.setOpen(true);
            syncInterfaceChrome();
            hud.revealMobileHud();
        },
        hasInstrument: (id) => unlockedInstruments.has(id),
        collectInstrument: (id) => {
            if (unlockedInstruments.has(id)) return;
            unlockedInstruments.add(id);
            persist();
            audio.init();
            audio.playMilestoneCue();
            customizeDrawer.syncInstruments(unlockedInstruments, wanderer.playingInstrument);
            hud.showToast('Found Sun-Star Ukulele — open Customize to play');
        },
        isEditorActive: () => Boolean(sceneEditor?.isActive),
    },
    onZoneLoaded: (zone) => {
        cinematic.cancel();
        wanderer.setCinematicPose(null);
        wanderer.stopPraying();
        hud.setCinematicMode(false);
        fixedCamTarget = zone.fixedCameraTarget.clone();
        camTarget.copy(fixedCamTarget);
        syncZoomLimits(zone.worldSize);
        fieldJournal.render(zone.moments, unlockedMoments);
        if (tryAwardZoneCompletion(zone)) {
            persist();
            hud.syncResources(resources.sunmotes, resources.starlight, 'starlight');
            shrineModal.syncBalances(resources.sunmotes, resources.starlight);
            hud.showToast(`All ${zone.moments.length} moments complete! (+1 Starlight)`);
        }
        hud.syncLanternProgress(zone.getLanternProgress?.() ?? null);
        resourceSystem.loadForZone(
            zone,
            collectedSpotMap.get(zone.id),
            Math.floor(cycleElapsed / FULL_DAY_CYCLE_SECONDS),
            atmosphere.isRaining(),
        );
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
                        zoneManager.loadZone(id);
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
                    getHighTide: () => tide.highTide,
                    setHighTide: (high) => {
                        tide.setHighTide(high);
                        syncHudWeather();
                    },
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
            ? 'glass-pill rounded-full px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-[13px] font-medium text-[#f8f6f0] cursor-pointer'
            : 'fixed top-4 right-4 z-30 glass-pill rounded-full px-3.5 py-2 text-xs font-medium text-[#f8f6f0] cursor-pointer';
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
for (const customZone of loadCustomZoneDefinitions()) {
    zoneManager.register(customZone);
}

const registeredIds = new Set(zoneManager.getRegisteredZones().map((z) => z.id));
if (pendingResume && registeredIds.has(pendingResume.zoneId)) {
    zoneManager.loadZone(pendingResume.zoneId, {
        x: pendingResume.x,
        z: pendingResume.z,
        facing: pendingResume.facing,
        onPier: pendingResume.onPier,
    });
    if (pendingResume.open) toggleEditorFn?.();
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
shrineModal.syncBalances(resources.sunmotes, resources.starlight, unlockedItems);
settingsDrawer.syncFollow(followCamera);
syncZoomLimits();
customizeDrawer.syncCloak(saveData.cloakColor);
customizeDrawer.syncHair(saveData.hairStyle);
customizeDrawer.syncUnlockedItems(unlockedItems);
customizeDrawer.syncHat(saveData.wearHat);
customizeDrawer.syncInstruments(unlockedInstruments, null);
customizeDrawer.syncInstrumentScale(instrumentOverlay.getScale());
settingsDrawer.syncMix(mix);
settingsDrawer.syncGraphics(graphicsQuality, fpsCap);

// ---------------------------------------------------------------------------
// Input handling (WASD/Arrows, Space/E, click/tap to wander, right-drag orbit)
// ---------------------------------------------------------------------------
const keys: Record<string, boolean> = {};
window.addEventListener('keydown', (e) => {
    if (sceneEditor?.isActive) return;
    if (instrumentOverlay.handleKeyDown(e)) {
        audio.init();
        return;
    }
    const k = e.key.toLowerCase();
    if (cinematic.isPlaying) {
        if (e.code === 'Space' || k === 'escape') {
            e.preventDefault();
            cinematic.skip();
        }
        return;
    }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        if (instrumentOverlay.isOpen()) return;
        audio.init();
        keys[k] = true;
        wanderer.clearPath();
        if (wanderer.sitting) wanderer.standUp();
        if (wanderer.praying) closeAllDrawers();
        hud.markPlayerMoved();
    } else if (e.code === 'Space' || k === 'e') {
        if (instrumentOverlay.isOpen()) return;
        e.preventDefault();
        audio.init();
        triggerActiveInteraction();
    } else if (k === 'escape' && hasBlockingModalOpen()) {
        closeAllDrawers();
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
    instrumentOverlay.handleKeyUp(e);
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

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('mousedown', (e) => {
    if (sceneEditor?.isActive || cinematic.isPlaying) return;
    audio.init();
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
    if (dragMode === 'none') return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!dragMoved && Math.hypot(dx, dy) > 6) {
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
    if (dragMode === 'sit' && dragMoved && e.button === 0) {
        suppressNextClick = true;
    }
    dragMode = 'none';
});

renderer.domElement.addEventListener(
    'wheel',
    (e) => {
        if (sceneEditor?.isActive || cinematic.isPlaying) return;
        e.preventDefault();
        setZoom(targetZoom + (e.deltaY > 0 ? -0.1 : 0.1));
    },
    { passive: false },
);

function handleGroundTap(clientX: number, clientY: number): void {
    if (sceneEditor?.isActive || zoneManager.isTransitioning) return;
    if (cinematic.isPlaying) {
        cinematic.skip();
        return;
    }
    audio.init();
    if (instrumentOverlay.isOpen()) {
        const now = performance.now();
        const withinTime = now - lastInstrumentTapTime <= 380;
        const withinDist =
            Math.hypot(clientX - lastInstrumentTapX, clientY - lastInstrumentTapY) <= 44;
        if (withinTime && withinDist) {
            closeInstrument();
        } else {
            lastInstrumentTapTime = now;
            lastInstrumentTapX = clientX;
            lastInstrumentTapY = clientY;
        }
        return;
    }
    const zone = zoneManager.getCurrent();
    if (!zone) return;
    if (wanderer.praying || hasBlockingModalOpen()) {
        closeAllDrawers();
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
        if (e.touches.length === 2) {
            pinchStartDist = touchPairDist(e.touches);
            pinchStartZoom = targetZoom;
            wasPinching = true;
            touchStartPos = null;
            return;
        }
        if (e.touches.length === 1 && !wasPinching) {
            touchStartPos = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY };
            touchStartYaw = targetSitOrbitYaw;
            touchStartPitch = targetSitOrbitPitch;
            touchMoved = false;
        }
    },
    { passive: true },
);

renderer.domElement.addEventListener(
    'touchmove',
    (e) => {
        if (sceneEditor?.isActive) return;
        if (e.touches.length === 2) {
            e.preventDefault();
            const curDist = touchPairDist(e.touches);
            if (pinchStartDist > 10) {
                setZoom(pinchStartZoom * (curDist / pinchStartDist));
            }
            return;
        }
        const closeCamActive = wanderer.sitting || wanderer.playingInstrument !== null;
        if (!touchStartPos || e.touches.length !== 1 || !closeCamActive) return;
        const t = e.touches[0]!;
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
        if (e.touches.length === 0) {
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
        touchStartPos = null;
        touchMoved = false;
        wasPinching = false;
        pinchStartDist = 0;
    },
    { passive: true },
);

// Responsive resize
window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    frustumSize = computeFrustumSize();
    camera.left = (-frustumSize * aspect) / 2;
    camera.right = (frustumSize * aspect) / 2;
    camera.top = frustumSize / 2;
    camera.bottom = -frustumSize / 2;
    camera.updateProjectionMatrix();
    perspCamera.aspect = aspect;
    perspCamera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.setSize(w, h);
    syncZoomLimits();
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
const blendedLookAt = new THREE.Vector3();

let elapsedTime = 0;
let lastTime = performance.now();
let rafId = 0;
let initialRenderDone = false;

function animate(now: number): void {
    if (document.hidden) {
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
    cycleElapsed += dt;

    const tideY = tide.update(dt);
    water.update(elapsedTime, tideY);
    const timeCfg = atmosphere.update(dt, cycleElapsed);
    const nextPhase = atmosphere.getCurrentPhase(cycleElapsed);
    const nextRainHud = atmosphere.getRainFactor() >= 0.25;
    if (nextPhase !== timeMode || nextRainHud !== hudRainState) {
        timeMode = nextPhase;
        hudRainState = nextRainHud;
        syncHudWeather();
    }
    weather.update(dt, elapsedTime, timeCfg, tideY, (x, z, s) => water.spawnRipple(x, z, s));

    const zone = zoneManager.getCurrent();
    if (zone && !zoneManager.isTransitioning) {
        cinematic.update(dt);
        wanderer.setCinematicPose(cinematic.activePose);

        // Camera-aligned WASD / Arrow movement vector
        const yaw = BASE_CAM_YAW + orbitYawOffset;
        camForward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        camRight.set(Math.cos(yaw), 0, -Math.sin(yaw));
        manualDir.set(0, 0, 0);
        if (!cinematic.isPlaying && !instrumentOverlay.isOpen()) {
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
        resourceSystem.update(
            dt,
            elapsedTime,
            wanderer.position,
            timeCfg,
            !cinematic.isPlaying && !wanderer.sitting,
            Math.floor(cycleElapsed / FULL_DAY_CYCLE_SECONDS),
            collectedSpotMap.get(zone.id),
        );
        zone.update(dt, elapsedTime, tideY, timeCfg, wanderer.position);
        projectiles.update(dt, tideY, projectileCallbacks, (x, z) =>
            sampleWaterObstacleHeight(zone.navigation, x, z, tideY),
        );

        if (cinematic.isPlaying || instrumentOverlay.isOpen()) {
            hud.setActionPrompt(null);
        } else if (wanderer.sitting) {
            hud.setActionPrompt('Stand up');
        } else if (wanderer.praying) {
            hud.setActionPrompt('Finish praying');
        } else {
            const active = interactables.update(wanderer.position.x, wanderer.position.z, wanderer.onPier);
            hud.setActionPrompt(active ? active.getLabel() : null);
        }
    }

    // Camera smoothing & 3D behind-the-back sitting transition (yields to OrbitControls in dev editor)
    if (!sceneEditor?.isActive) {
        if (followCamera) {
            const aspect = window.innerWidth / Math.max(1, window.innerHeight);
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
        const desiredCam = followCamera ? followTarget : fixedCamTarget;

        camTarget.lerp(desiredCam, Math.min(1, dt * 4.0));
        orbitYawOffset = THREE.MathUtils.lerp(orbitYawOffset, targetOrbitYaw, Math.min(1, dt * 6.0));
        cameraZoom = THREE.MathUtils.lerp(cameraZoom, targetZoom, Math.min(1, dt * 5.0));

        camera.zoom = cameraZoom;
        camera.updateProjectionMatrix();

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

        const sitTargetBlend = closeCamActive ? 1.0 : 0.0;
        sitCamBlend = THREE.MathUtils.lerp(sitCamBlend, sitTargetBlend, Math.min(1, dt * 3.8));
        if (!closeCamActive && sitCamBlend < 0.004) sitCamBlend = 0;
        if (closeCamActive && sitCamBlend > 0.996) sitCamBlend = 1;

        sitOrbitYaw = THREE.MathUtils.lerp(sitOrbitYaw, targetSitOrbitYaw, Math.min(1, dt * 8.0));
        sitOrbitPitch = THREE.MathUtils.lerp(sitOrbitPitch, targetSitOrbitPitch, Math.min(1, dt * 8.0));

        const shrineTargetBlend = wanderer.praying && shrineCamAnchor ? 1.0 : 0.0;
        shrineCamBlend = THREE.MathUtils.lerp(shrineCamBlend, shrineTargetBlend, Math.min(1, dt * 3.8));
        if (!wanderer.praying && shrineCamBlend < 0.004) shrineCamBlend = 0;
        if (wanderer.praying && shrineCamBlend > 0.996) shrineCamBlend = 1;

        if (cinematic.isPlaying || sitCamBlend > 0.002 || shrineCamBlend > 0.002) {
            const halfH = frustumSize / (2 * Math.max(0.5, cameraZoom));
            const isoPerspDist = halfH / Math.tan(THREE.MathUtils.degToRad(ISO_MATCH_FOV * 0.5));
            isoDir.set(Math.sin(yaw) * CAM_DIST, CAM_HEIGHT, Math.cos(yaw) * CAM_DIST).normalize();
            isoPerspPos.copy(camTarget).addScaledVector(isoDir, isoPerspDist);

            if (
                cinematic.isPlaying &&
                cinematic.applyCamera(perspCamera, isoPerspPos, camTarget, ISO_MATCH_FOV, wanderer.position)
            ) {
                activeCamera = perspCamera;
            } else if (shrineCamBlend > 0.002 && shrineCamAnchor) {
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
                perspCamera.fov = THREE.MathUtils.lerp(ISO_MATCH_FOV, 42, s);
                perspCamera.updateProjectionMatrix();
                perspCamera.position.lerpVectors(isoPerspPos, sitCamPos, s);
                blendedLookAt.lerpVectors(camTarget, sitCamLookAt, s);
                perspCamera.lookAt(blendedLookAt);
                activeCamera = perspCamera;
            } else if (sitCamBlend > 0.002) {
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

                perspCamera.fov = THREE.MathUtils.lerp(ISO_MATCH_FOV, 48, s);
                perspCamera.updateProjectionMatrix();
                perspCamera.position.lerpVectors(isoPerspPos, sitCamPos, s);
                blendedLookAt.lerpVectors(camTarget, sitCamLookAt, s);
                perspCamera.lookAt(blendedLookAt);
                activeCamera = perspCamera;
            } else {
                activeCamera = camera;
            }
        } else {
            activeCamera = camera;
        }
    }

    sceneEditor?.syncCamera(activeCamera);
    audioRightVec.set(1, 0, 0).applyQuaternion(activeCamera.quaternion);
    audio.update(dt, timeMode, tide.highTide, atmosphere.getRainFactor(), {
        x: wanderer.position.x,
        z: wanderer.position.z,
        rightX: audioRightVec.x,
        rightZ: audioRightVec.z,
        nearestLitLantern:
            zone?.getNearestLitLantern?.(wanderer.position.x, wanderer.position.z) ?? null,
    });
    renderer.render(scene, activeCamera);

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

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
    } else if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
    }
});

if (!document.hidden) {
    rafId = requestAnimationFrame(animate);
}