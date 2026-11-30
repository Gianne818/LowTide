import * as THREE from 'three';
import type { TimeConfig, TimePaletteOverride } from '../assets/palettes/timePalettes';
import type { Interactable } from '../entities/InteractableManager';
import type { SitSpot, ZoneNavigationContext } from '../entities/Wanderer';

export type ZoneId = 'terraceMeadow' | 'sunkenMarket' | 'rainwoodGrove' | 'glassFlats' | 'sanctuary';

export interface MomentEntry {
    readonly id: string;
    readonly zoneId: ZoneId;
    readonly title: string;
    readonly poem: string;
    readonly hint: string;
}

export interface ZoneBuildContext {
    readonly scene: THREE.Scene;
    isLanternLit(zoneId: ZoneId, lanternId: string): boolean;
    toggleLantern(zoneId: ZoneId, lanternId: string): boolean;
    unlockMoment(momentId: string): void;
    toggleSit(spot: SitSpot): void;
    isPlayerSitting(): boolean;
    spawnRipple(x: number, z: number, strength?: number): void;
    launchSkippedStone(originX: number, originZ: number): void;
    playLanternTone(lit: boolean): void;
    playWindChime(volume?: number, count?: number): void;
    playWaterPlop(pitchMult?: number, volume?: number): void;
    playDistantBird(volume: number): void;
}

export interface ZoneInstance {
    readonly id: ZoneId;
    readonly root: THREE.Group;
    readonly navigation: ZoneNavigationContext;
    readonly raycastTargets: readonly THREE.Object3D[];
    readonly interactables: readonly Interactable[];
    readonly moments: readonly MomentEntry[];
    readonly spawnPoint: { readonly x: number; readonly z: number; readonly facing: number };
    readonly fixedCameraTarget: THREE.Vector3;
    readonly worldSize: number;
    readonly atmosphereOverride?: TimePaletteOverride;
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