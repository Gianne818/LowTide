import './ui/styles/main.css';
import * as THREE from 'three';
import { getNextTimeMode, type TimeMode } from './assets/palettes/timePalettes';
import { DEFAULT_HAIR_ID, isCloakId, type CloakId, type HairId } from './assets/palettes/cosmetics';
import { isHairId } from './entities/wanderer/hair/HairStyle';
import { AtmosphereSystem } from './environment/AtmosphereSystem';
import { AudioEngine, DEFAULT_SOUNDSCAPE_MIX, type SoundscapeMix } from './environment/AudioEngine';
import { TideSystem } from './environment/TideSystem';
import { WaterSystem } from './environment/WaterSystem';
import { WeatherParticles } from './environment/WeatherParticles';
import { InteractableManager } from './entities/InteractableManager';
import { ProjectileSystem } from './entities/Projectiles';
import { Wanderer } from './entities/Wanderer';
import { ZoneManager } from './zones/ZoneManager';
import type { ZoneId } from './zones/ZoneTypes';
import { terraceMeadowZone } from './zones/terraceMeadow';
import { openShallowsZone } from './zones/openShallows';
import { buildCustomZoneDefinition, loadCustomZoneDefinitions } from './zones/customZone';
import { LANTERN_PLACEMENTS } from './zones/terraceMeadow/layout';
import { HudController } from './ui/HudController';
import { SettingsDrawer } from './ui/SettingsDrawer';
import { FieldJournal } from './ui/FieldJournal';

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
    litLanterns: Record<string, string[]>;
}

function getDefaultLitLanterns(): Record<string, string[]> {
    return {
        terraceMeadow: LANTERN_PLACEMENTS.filter((l) => l.defaultLit).map((l) => l.id),
    };
}

function loadSave(): LowtideSave {
    const fallback: LowtideSave = {
        cloakColor: 'terracotta',
        wearHat: true,
        hairStyle: DEFAULT_HAIR_ID,
        waterWalkUnlocked: false,
        moments: [],
        litLanterns: getDefaultLitLanterns(),
    };
    try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw) as Partial<LowtideSave>;
        return {
            cloakColor: isCloakId(parsed.cloakColor) ? parsed.cloakColor : fallback.cloakColor,
            wearHat: typeof parsed.wearHat === 'boolean' ? parsed.wearHat : fallback.wearHat,
            hairStyle: isHairId(parsed.hairStyle) ? parsed.hairStyle : fallback.hairStyle,
            waterWalkUnlocked:
                typeof parsed.waterWalkUnlocked === 'boolean'
                    ? parsed.waterWalkUnlocked
                    : fallback.waterWalkUnlocked,
            moments: Array.isArray(parsed.moments) ? parsed.moments.filter((x) => typeof x === 'string') : [],
            litLanterns:
                parsed.litLanterns && typeof parsed.litLanterns === 'object'
                    ? parsed.litLanterns
                    : fallback.litLanterns,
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

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
const litLanternMap = new Map<string, Set<string>>();
for (const [zoneKey, ids] of Object.entries(saveData.litLanterns)) {
    litLanternMap.set(zoneKey, new Set(ids));
}

let timeMode: TimeMode = 'morning';
let followCamera = false;
let cameraZoom = 1.0;
let targetZoom = 1.0;
let orbitYawOffset = 0.0;
let targetOrbitYaw = 0.0;
let sitOrbitYaw = 0.0;
let targetSitOrbitYaw = 0.0;
let sitOrbitPitch = DEFAULT_SIT_PITCH;
let targetSitOrbitPitch = DEFAULT_SIT_PITCH;
let wasSitting = false;
let audioEnabled = true;
const mix: SoundscapeMix = { ...DEFAULT_SOUNDSCAPE_MIX };

function persist(): void {
    const litObj: Record<string, string[]> = {};
    litLanternMap.forEach((set, z) => {
        litObj[z] = Array.from(set);
    });
    writeSave({
        cloakColor: saveData.cloakColor,
        wearHat: saveData.wearHat,
        hairStyle: saveData.hairStyle,
        waterWalkUnlocked: saveData.waterWalkUnlocked,
        moments: Array.from(unlockedMoments),
        litLanterns: litObj,
    });
}

// Environment & entity systems
const tide = new TideSystem();
const water = new WaterSystem(scene);
water.update(0, tide.currentY);
const atmosphere = new AtmosphereSystem(scene, water);
const weather = new WeatherParticles(scene);
const audio = new AudioEngine();
const projectiles = new ProjectileSystem(scene);
const interactables = new InteractableManager();
const wanderer = new Wanderer(scene, saveData.cloakColor, saveData.wearHat, saveData.hairStyle);
wanderer.setWaterWalk(saveData.waterWalkUnlocked);

const projectileCallbacks = {
    onRipple: (x: number, z: number, strength: number) => water.spawnRipple(x, z, strength),
    onPlop: (pitchMult: number, vol: number) => audio.playWaterPlop(pitchMult, vol),
};

const wandererCallbacks = {
    onFootstep: (inWater: boolean) => audio.playFootstep(inWater),
    onRipple: (x: number, z: number, strength: number) => water.spawnRipple(x, z, strength),
    onPlop: (pitchMult: number, vol: number) => audio.playWaterPlop(pitchMult, vol),
};

// UI Controllers
const closeAllDrawers = () => {
    settingsDrawer.setOpen(false);
    fieldJournal.setOpen(false);
};

const setZoom = (val: number): number => {
    targetZoom = Math.max(0.8, Math.min(2.2, Math.round(val * 20) / 20));
    settingsDrawer.syncZoom(targetZoom);
    return targetZoom;
};

const triggerActiveInteraction = () => {
    if (wanderer.sitting) {
        wanderer.standUp();
        return;
    }
    interactables.triggerActive();
};

const hud = new HudController({
    onCycleTime: () => {
        audio.init();
        timeMode = getNextTimeMode(timeMode);
        hud.syncTopHud(timeMode, tide.highTide, audioEnabled);
    },
    onToggleAudio: () => {
        audio.init();
        audioEnabled = !audioEnabled;
        audio.setEnabled(audioEnabled);
        hud.syncTopHud(timeMode, tide.highTide, audioEnabled);
    },
    onToggleSettings: () => {
        audio.init();
        const open = !settingsDrawer.isOpen();
        closeAllDrawers();
        settingsDrawer.setOpen(open);
    },
    onToggleJournal: () => {
        audio.init();
        const open = !fieldJournal.isOpen();
        closeAllDrawers();
        fieldJournal.setOpen(open);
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
        followCamera = false;
        targetOrbitYaw = 0;
        targetSitOrbitYaw = 0;
        targetSitOrbitPitch = DEFAULT_SIT_PITCH;
        setZoom(1.0);
    },
    onSelectCloak: (cloak) => {
        saveData.cloakColor = cloak;
        wanderer.setCloak(cloak);
        persist();
    },
    onSelectHair: (hair) => {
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
    onChangeMix: (channel, val) => {
        audio.init();
        mix[channel] = val;
        audio.setMix({ [channel]: val });
    },
    onResetProgress: () => {
        audio.init();
        saveData.waterWalkUnlocked = false;
        wanderer.setWaterWalk(false);
        unlockedMoments.clear();
        litLanternMap.clear();
        for (const [zoneKey, ids] of Object.entries(getDefaultLitLanterns())) {
            litLanternMap.set(zoneKey, new Set(ids));
        }
        tide.setHighTide(true);
        tide.currentY = tide.targetY;
        water.update(elapsedTime, tide.currentY);
        persist();
        closeAllDrawers();
        hud.syncTopHud(timeMode, tide.highTide, audioEnabled);
        zoneManager.loadZone('terraceMeadow');
        hud.showToast('Journey progress reset — High Tide returns');
    },
    onClose: closeAllDrawers,
});

const fieldJournal = new FieldJournal({
    onApplyPreset: (preset, nextMix) => {
        audio.init();
        Object.assign(mix, nextMix);
        audio.setMix(mix);
        settingsDrawer.syncMix(mix);
        if (preset === 'rain') {
            timeMode = 'drizzle';
            hud.syncTopHud(timeMode, tide.highTide, audioEnabled);
        }
    },
    onClose: closeAllDrawers,
});

// Zone Manager
const zoneManager = new ZoneManager({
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
            return nextLit;
        },
        areAllLanternsLit: (zoneId: ZoneId, lanternIds: readonly string[]) => {
            const set = litLanternMap.get(zoneId);
            return Boolean(set && lanternIds.every((id) => set.has(id)));
        },
        isHighTide: () => tide.highTide,
        toggleTide: () => {
            const nowHigh = tide.toggle();
            hud.syncTopHud(timeMode, nowHigh, audioEnabled);
            return nowHigh;
        },
        hasWaterWalk: () => wanderer.waterWalkUnlocked,
        unlockWaterWalk: () => {
            if (wanderer.waterWalkUnlocked) return;
            wanderer.setWaterWalk(true);
            saveData.waterWalkUnlocked = true;
            persist();
            audio.playMomentChime();
            hud.showToast('Blessing Awakened — You can now walk across water');
        },
        showToast: (message: string) => hud.showToast(message),
        requestZoneTransition: (targetZone, spawnOverride) => {
            zoneManager.transitionTo(targetZone, spawnOverride, (faded) => hud.setZoneFade(faded));
        },
        unlockMoment: (momentId: string) => {
            if (unlockedMoments.has(momentId)) return;
            unlockedMoments.add(momentId);
            persist();
            const currentZone = zoneManager.getCurrent();
            if (currentZone) {
                fieldJournal.render(currentZone.moments, unlockedMoments);
                const found = currentZone.moments.find((m) => m.id === momentId);
                audio.playMomentChime();
                if (found) hud.showToast(`Moment Recorded: ${found.title}`);
            }
        },
        toggleSit: (spot) => wanderer.toggleSit(spot),
        isPlayerSitting: () => wanderer.sitting,
        spawnRipple: (x, z, strength = 1.0) => water.spawnRipple(x, z, strength),
        launchSkippedStone: (ox, oz) =>
            projectiles.launchSkippedStone(ox, oz, tide.currentY, projectileCallbacks),
        playLanternTone: (lit) => audio.playLanternTone(lit),
        playWindChime: (vol, count) => audio.playWindChime(vol, count),
        playWaterPlop: (pitch, vol) => audio.playWaterPlop(pitch, vol),
        playDistantBird: (vol) => audio.playDistantBird(vol),
    },
    onZoneLoaded: (zone) => {
        fixedCamTarget = zone.fixedCameraTarget.clone();
        camTarget.copy(fixedCamTarget);
        fieldJournal.render(zone.moments, unlockedMoments);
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

    const editorParam = new URLSearchParams(window.location.search).get('editor');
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

// Sync initial UI
hud.syncTopHud(timeMode, tide.highTide, audioEnabled);
settingsDrawer.syncFollow(followCamera);
settingsDrawer.syncZoom(targetZoom);
settingsDrawer.syncCloak(saveData.cloakColor);
settingsDrawer.syncHair(saveData.hairStyle);
settingsDrawer.syncHat(saveData.wearHat);
settingsDrawer.syncMix(mix);

// ---------------------------------------------------------------------------
// Input handling (WASD/Arrows, Space/E, click/tap to wander, right-drag orbit)
// ---------------------------------------------------------------------------
const keys: Record<string, boolean> = {};
window.addEventListener('keydown', (e) => {
    if (sceneEditor?.isActive) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        audio.init();
        keys[k] = true;
        wanderer.clearPath();
        if (wanderer.sitting) wanderer.standUp();
        hud.markPlayerMoved();
    } else if (e.code === 'Space' || k === 'e') {
        e.preventDefault();
        audio.init();
        triggerActiveInteraction();
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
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
    if (sceneEditor?.isActive) return;
    audio.init();
    if (e.button === 2 || (wanderer.sitting && e.button === 0)) {
        dragMode = wanderer.sitting ? 'sit' : 'iso';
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
        if (sceneEditor?.isActive) return;
        e.preventDefault();
        setZoom(targetZoom + (e.deltaY > 0 ? -0.1 : 0.1));
    },
    { passive: false },
);

function handleGroundTap(clientX: number, clientY: number): void {
    if (sceneEditor?.isActive || zoneManager.isTransitioning) return;
    const zone = zoneManager.getCurrent();
    if (!zone) return;
    audio.init();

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

renderer.domElement.addEventListener(
    'touchstart',
    (e) => {
        audio.init();
        if (e.touches.length === 1) {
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
        if (!touchStartPos || e.touches.length !== 1 || !wanderer.sitting) return;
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
    { passive: true },
);

renderer.domElement.addEventListener(
    'touchend',
    (e) => {
        if (touchStartPos && !touchMoved && e.changedTouches.length === 1) {
            const t = e.changedTouches[0]!;
            if (Math.hypot(t.clientX - touchStartPos.x, t.clientY - touchStartPos.y) < 18) {
                handleGroundTap(t.clientX, t.clientY);
            }
        }
        touchStartPos = null;
        touchMoved = false;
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
    renderer.setSize(w, h);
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

function animate(now: number): void {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsedTime += dt;

    const tideY = tide.update(dt);
    water.update(elapsedTime, tideY);
    const timeCfg = atmosphere.update(dt, timeMode);
    weather.update(dt, elapsedTime, timeCfg, tideY, (x, z, s) => water.spawnRipple(x, z, s));

    const zone = zoneManager.getCurrent();
    if (zone && !zoneManager.isTransitioning) {
        // Camera-aligned WASD / Arrow movement vector
        const yaw = BASE_CAM_YAW + orbitYawOffset;
        camForward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        camRight.set(Math.cos(yaw), 0, -Math.sin(yaw));
        manualDir.set(0, 0, 0);
        if (keys['w'] || keys['arrowup']) manualDir.add(camForward);
        if (keys['s'] || keys['arrowdown']) manualDir.sub(camForward);
        if (keys['d'] || keys['arrowright']) manualDir.add(camRight);
        if (keys['a'] || keys['arrowleft']) manualDir.sub(camRight);

        wanderer.update(dt, elapsedTime, manualDir, tideY, zone.navigation, wandererCallbacks);
        zone.update(dt, elapsedTime, tideY, timeCfg, wanderer.position);
        projectiles.update(dt, tideY, projectileCallbacks);

        if (wanderer.sitting) {
            hud.setActionPrompt('Stand up');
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
            const camPitchSin = CAM_HEIGHT / Math.hypot(CAM_DIST, CAM_HEIGHT);
            const zZoom = Math.max(0.75, cameraZoom);
            const halfVisX = ((frustumSize * aspect) / (2 * zZoom)) * 1.15;
            const halfVisZ = (frustumSize / (2 * zZoom * camPitchSin)) * 1.15;
            const maxPanX = Math.max(0, worldHalf - halfVisX - 1.5);
            const maxPanZ = Math.max(0, worldHalf - halfVisZ - 1.5);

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

        if (wanderer.sitting && !wasSitting) {
            sitOrbitYaw = 0;
            targetSitOrbitYaw = 0;
            sitOrbitPitch = DEFAULT_SIT_PITCH;
            targetSitOrbitPitch = DEFAULT_SIT_PITCH;
        }
        wasSitting = wanderer.sitting;

        const sitTargetBlend = wanderer.sitting ? 1.0 : 0.0;
        sitCamBlend = THREE.MathUtils.lerp(sitCamBlend, sitTargetBlend, Math.min(1, dt * 3.8));
        if (!wanderer.sitting && sitCamBlend < 0.004) sitCamBlend = 0;
        if (wanderer.sitting && sitCamBlend > 0.996) sitCamBlend = 1;

        sitOrbitYaw = THREE.MathUtils.lerp(sitOrbitYaw, targetSitOrbitYaw, Math.min(1, dt * 8.0));
        sitOrbitPitch = THREE.MathUtils.lerp(sitOrbitPitch, targetSitOrbitPitch, Math.min(1, dt * 8.0));

        if (sitCamBlend > 0.002) {
            const s = sitCamBlend * sitCamBlend * (3 - 2 * sitCamBlend);
            const halfH = frustumSize / (2 * Math.max(0.5, cameraZoom));
            const isoPerspDist = halfH / Math.tan(THREE.MathUtils.degToRad(ISO_MATCH_FOV * 0.5));
            isoDir.set(Math.sin(yaw) * CAM_DIST, CAM_HEIGHT, Math.cos(yaw) * CAM_DIST).normalize();
            isoPerspPos.copy(camTarget).addScaledVector(isoDir, isoPerspDist);

            const sitYaw = wanderer.facing + sitOrbitYaw;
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
            sitCamLookAt.set(
                wanderer.position.x + fwdX * cosP * 2.8,
                pivotY - sinP * 1.15 + 0.15,
                wanderer.position.z + fwdZ * cosP * 2.8,
            );

            perspCamera.fov = THREE.MathUtils.lerp(ISO_MATCH_FOV, 48, s);
            perspCamera.updateProjectionMatrix();
            perspCamera.position.lerpVectors(isoPerspPos, sitCamPos, s);
            blendedLookAt.lerpVectors(camTarget, sitCamLookAt, s);
            perspCamera.lookAt(blendedLookAt);
            activeCamera = perspCamera;
        } else {
            activeCamera = camera;
        }
    }

    sceneEditor?.syncCamera(activeCamera);
    audio.update(dt, timeMode, tide.highTide);
    renderer.render(scene, activeCamera);
}

requestAnimationFrame(animate);