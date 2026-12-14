import * as THREE from 'three';
import type { TideLevel } from '../environment/TideSystem';
import type { ToastOptions } from '../ui/HudController';
import type { InstrumentId, ShrineKind, ValleyArtifactSpec } from '../assets/palettes/cosmetics';
import type { CinematicSequenceSpec } from '../core/CinematicDirector';
import type { TimeConfig, TimePaletteOverride } from '../assets/palettes/timePalettes';
import type { Interactable } from '../entities/InteractableManager';
import type { SitSpot, ZoneNavigationContext } from '../entities/Wanderer';

export type BuiltinZoneId =
    | 'terraceMeadow'
    | 'openShallows'
    | 'sunkenMarket'
    | 'rainwoodGrove'
    | 'glassFlats'
    | 'sanctuary';

export type ZoneId = BuiltinZoneId | (string & {});

export type TerrainTheme = 'sand' | 'meadow' | 'shallows' | 'saltflats' | 'valley';

export interface SpawnPoint {
    readonly x: number;
    readonly y?: number;
    readonly z: number;
    readonly facing: number;
    readonly onPier?: boolean;
}

export interface MomentEntry {
    readonly id: string;
    readonly zoneId: ZoneId;
    readonly title: string;
    readonly poem: string;
    readonly hint: string;
}

export interface PlacedMomentSpec extends MomentEntry {
    x: number;
    z: number;
    radius: number;
}

export interface LanternProgress {
    readonly lit: number;
    readonly total: number;
}

export interface ZoneLanternPoint {
    readonly id: string;
    readonly x: number;
    readonly z: number;
}

export interface PlacedResourceSpot {
    readonly id: string;
    readonly kind: 'sunmotes' | 'starlight';
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

export interface WarmLightSource {
    readonly getX: () => number;
    readonly getY: () => number;
    readonly getZ: () => number;
    readonly color: number;
    readonly distance: number;
    readonly getIntensity: () => number;
}

export type DynamicLightSink = (
    x: number,
    y: number,
    z: number,
    color: number,
    distance: number,
    intensity: number,
    fogBoost?: boolean,
    priorityBias?: number,
) => void;

export interface ZoneBuildContext {
    readonly scene: THREE.Scene;
    isLanternLit(zoneId: ZoneId, lanternId: string): boolean;
    toggleLantern(zoneId: ZoneId, lanternId: string): boolean;
    areAllLanternsLit(zoneId: ZoneId, lanternIds: readonly string[]): boolean;
    isHighTide(): boolean;
    getTideLevel?: () => TideLevel;
    getPlayerY?: () => number;
    toggleTide(onCameraReady?: () => void): boolean;
    setDeepTide?: (onCameraReady?: () => void) => TideLevel;
    toggleDeepTide?: (
        zoneId: ZoneId,
        onCameraReady?: () => void,
        bellOrigin?: { readonly x: number; readonly y: number; readonly z: number },
    ) => TideLevel;
    hasWaterWalk(): boolean;
    unlockWaterWalk(): void;
    revokeWaterWalk(silent?: boolean): void;
    showToast(message: string, options?: ToastOptions): void;
    playCinematic(spec: CinematicSequenceSpec): void;
    requestZoneTransition(targetZone: ZoneId, spawnOverride?: SpawnPoint): boolean | void;
    unlockMoment(momentId: string): boolean;
    toggleSit(spot: SitSpot): void;
    isPlayerSitting(): boolean;
    batchStaticFoliage?: () => boolean;
    isLowQuality?: () => boolean;
    getEffectsQuality?: () => 'low' | 'medium' | 'high';
    useSimpleFoliageMaterials?: () => boolean;
    spawnRipple(x: number, z: number, strength?: number): void;
    canSkipStoneAt?: (originX: number, originZ: number) => boolean;
    launchSkippedStone(originX: number, originZ: number): boolean;
    playLanternTone(lit: boolean, x?: number, z?: number): void;
    playWindChime(volume?: number, count?: number, x?: number, z?: number): void;
    playWaterPlop(pitchMult?: number, volume?: number, x?: number, z?: number): void;
    playDistantBird(volume: number, x?: number, z?: number): void;
    playJellyfishBounce?(x?: number, z?: number): void;
    playShrinePrayer?(x?: number, z?: number): void;
    playWatchtowerBell?(x?: number, z?: number): void;
    playBambooSpring?(x?: number, z?: number): void;
    playDeepTideDrain?(): void;
    playMemoryApparition?(x?: number, z?: number): void;
    openShrineModal?: (shrinePos?: { x: number; y: number; z: number }, shrineKind?: ShrineKind) => void;
    hasCoralTeleport?: () => boolean;
    hasGlassTeleport?: () => boolean;
    hasValleyTeleport?: () => boolean;
    unlockCoralTeleport?: () => void;
    unlockGlassTeleport?: () => void;
    unlockValleyTeleport?: () => void;
    isValleyBellUnlocked?: (zoneId: ZoneId) => boolean;
    onValleyBellRung?: (zoneId: ZoneId) => boolean;
    onValleyArtifactInspected?: (
        variant: ValleyArtifactSpec['id'],
        x: number,
        y: number,
        z: number,
        yaw: number,
    ) => void;
    openTeleportMap?: () => void;
    getCoralLanternProgress?: () => LanternProgress;
    onCoralLanternToggled?: (zoneId: ZoneId, lanternId: string, isNowLit: boolean) => void;
    resetTidewalkCooldown?: (x?: number, z?: number) => void;
    getGlassLanternProgress?: () => LanternProgress;
    onGlassLanternToggled?: (zoneId: ZoneId, lanternId: string, isNowLit: boolean) => void;
    getValleyLanternProgress?: (zoneId: ZoneId) => LanternProgress;
    getAllValleyLanternProgress?: () => LanternProgress;
    onValleyLanternToggled?: (zoneId: ZoneId, lanternId: string, isNowLit: boolean) => void;
    hasLunarShard?: () => boolean;
    collectLunarShard?: () => void;
    isStillMirrorActive?: () => boolean;
    hasNocturnalResonance?: () => boolean;
    onScryingCrystalInteract?: (id: string) => void;
    getScryingState?: () => { readonly texture: THREE.Texture | null; readonly active: boolean };
    hasInstrument?: (id: InstrumentId) => boolean;
    collectInstrument?: (id: InstrumentId) => void;
    isEditorActive?: () => boolean;
    getMoonLevel?: () => 1 | 2 | 3 | 4;
    isQuestCompleted?: (questId: string) => boolean;
    getMoonWorldPosition?: (out: THREE.Vector3) => THREE.Vector3 | null;
    isSpecialBoatPlayer?: () => boolean;
    onPaperBoatInteract?: (boat: {
        readonly id: string;
        readonly message: string;
        readonly specialOnly: boolean;
        readonly x: number;
        readonly z: number;
    }) => void;
}

export interface TransitionGridData {
    readonly targets: readonly ZoneId[];
    readonly cells: readonly number[];
}

export interface PlacedMinnowStreamSpec {
    readonly id: string;
    readonly waypoints: readonly (readonly number[])[];
    readonly streamWidth?: number;
    readonly speed?: number;
    readonly visibleMinMoon?: number;
    readonly visibleMaxMoon?: number;
    readonly visibleAfterQuest?: string;
}

export interface ZoneTerrainHooks {
    readonly mesh: THREE.Mesh;
    readonly delta: Float32Array;
    readonly surfacePaint: Float32Array;
    readonly saltPaint: Float32Array;
    readonly valleyPaint: Float32Array;
    readonly paddyPaint: Float32Array;
    readonly grassMask: Float32Array;
    readonly fogMask: Float32Array;
    fogThickness: number;
    readonly transitionCells: Uint8Array;
    readonly transitionTargets: ZoneId[];
    readonly blockedCells: Uint8Array;
    readonly resourceCells: Uint8Array;
    spawnPoint: SpawnPoint;
    readonly entrySpawns: Record<string, SpawnPoint>;
    readonly moments: PlacedMomentSpec[];
    readonly minnowStreams: PlacedMinnowStreamSpec[];
    syncVertices(): void;
    repaint?(): void;
    syncGrass(): void;
    syncFog(): void;
    syncMinnowStreams(): void;
    setFogThickness(thickness: number): void;
    setFogClearProgress?(clear01: number): void;
    exportDelta(): number[] | undefined;
    exportSurfacePaint(): number[] | undefined;
    exportSaltPaint(): number[] | undefined;
    exportValleyPaint(): number[] | undefined;
    exportPaddyPaint(): number[] | undefined;
    exportGrassMask(): number[] | undefined;
    exportFogMask(): number[] | undefined;
    exportFogThickness(): number | undefined;
    exportTransitions(): TransitionGridData | undefined;
    exportBlocked(): number[] | undefined;
    exportResources(): number[] | undefined;
    exportEntrySpawns(): Record<string, SpawnPoint> | undefined;
    exportMoments(): PlacedMomentSpec[] | undefined;
    exportMinnowStreams(): PlacedMinnowStreamSpec[] | undefined;
}

export interface PlacedWispSpot {
    readonly id: string;
    readonly variant: 'Soul' | 'Ember';
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

export interface WaterBoulder {
    readonly x: number;
    readonly z: number;
    readonly r: number;
    readonly groundY: number;
    readonly topY: number;
}

export interface ZoneInstance {
    readonly id: ZoneId;
    readonly theme?: TerrainTheme;
    readonly root: THREE.Group;
    readonly navigation: ZoneNavigationContext;
    readonly raycastTargets: readonly THREE.Object3D[];
    readonly interactables: readonly Interactable[];
    readonly moments: readonly MomentEntry[];
    readonly resourceSpots?: readonly PlacedResourceSpot[];
    readonly wispSpots?: readonly PlacedWispSpot[];
    readonly waterBoulders?: readonly WaterBoulder[];
    readonly spawnPoint: SpawnPoint;
    readonly fixedCameraTarget: THREE.Vector3;
    readonly worldSize: number;
    readonly atmosphereOverride?: TimePaletteOverride;
    readonly terrain?: ZoneTerrainHooks;
    readonly lanternPoints?: readonly ZoneLanternPoint[];
    readonly bellPoint?: { readonly x: number; readonly y: number; readonly z: number };

    getLanternProgress?: () => LanternProgress;
    getPavilionAnchor?: (
        px: number,
        pz: number,
    ) => { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number } | null;
    getNearestLitLantern?: (
        x: number,
        z: number,
    ) => { readonly x: number; readonly z: number; readonly distSq: number } | null;
    readonly warmLights?: readonly WarmLightSource[];
    getFoamMask(x: number, z: number): number;
    update(
        dt: number,
        elapsedTime: number,
        tideY: number,
        timeCfg: TimeConfig,
        playerPos: THREE.Vector3,
    ): void;
    dispose(): void;
}

export interface ZoneDefinition {
    readonly id: ZoneId;
    readonly name: string;
    readonly moments: readonly MomentEntry[];
    build(ctx: ZoneBuildContext): ZoneInstance;
}