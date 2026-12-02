import type { WaterSystem } from '../environment/WaterSystem';
import type { AtmosphereSystem } from '../environment/AtmosphereSystem';
import type { WeatherParticles } from '../environment/WeatherParticles';
import type { InteractableManager } from '../entities/InteractableManager';
import type { ProjectileSystem } from '../entities/Projectiles';
import type { Wanderer } from '../entities/Wanderer';
import type { SpawnPoint, ZoneBuildContext, ZoneDefinition, ZoneId, ZoneInstance } from './ZoneTypes';

export interface ZoneManagerDeps {
    readonly buildContext: ZoneBuildContext;
    readonly water: WaterSystem;
    readonly atmosphere: AtmosphereSystem;
    readonly weather: WeatherParticles;
    readonly interactables: InteractableManager;
    readonly projectiles: ProjectileSystem;
    readonly wanderer: Wanderer;
    readonly onZoneLoaded?: (zone: ZoneInstance) => void;
}

export class ZoneManager {
    private readonly registry = new Map<ZoneId, ZoneDefinition>();
    private readonly deps: ZoneManagerDeps;
    private activeZone: ZoneInstance | null = null;
    private transitioning = false;
    private transitionTimers: number[] = [];

    constructor(deps: ZoneManagerDeps) {
        this.deps = deps;
    }

    public get isTransitioning(): boolean {
        return this.transitioning;
    }

    public register(definition: ZoneDefinition): void {
        this.registry.set(definition.id, definition);
    }

    public getCurrent(): ZoneInstance | null {
        return this.activeZone;
    }

    public getRegisteredZones(): ZoneDefinition[] {
        return Array.from(this.registry.values());
    }

    public loadZone(id: ZoneId, spawnOverride?: SpawnPoint): ZoneInstance {
        const def = this.registry.get(id);
        if (!def) {
            throw new Error(`Zone "${id}" is not registered.`);
        }

        const prevZoneId = this.activeZone?.id;

        // Dispose previous zone cleanly to prevent GPU memory leaks
        if (this.activeZone) {
            this.deps.buildContext.scene.remove(this.activeZone.root);
            this.activeZone.dispose();
            this.deps.interactables.clear();
            this.deps.projectiles.clear();
            this.activeZone = null;
        }

        const instance = def.build(this.deps.buildContext);
        this.activeZone = instance;
        this.deps.buildContext.scene.add(instance.root);

        // Sync global environment systems to the new zone
        this.deps.atmosphere.setZoneOverride(instance.atmosphereOverride);
        this.deps.water.rebuildHeightMap({
            worldSize: instance.worldSize,
            getTerrainHeight: instance.navigation.getTerrainHeight,
            getFoamMask: (x, z) => instance.getFoamMask(x, z),
        });
        this.deps.weather.reseedMotes(instance.navigation.getTerrainHeight);
        this.deps.interactables.setInteractables([...instance.interactables]);

        const spawn =
            spawnOverride ??
            (prevZoneId && prevZoneId !== id ? instance.terrain?.entrySpawns[prevZoneId] : undefined) ??
            instance.spawnPoint;
        const onPier = Boolean(spawn.onPier);
        let spawnY = instance.navigation.getSurfaceHeight(spawn.x, spawn.z, onPier);
        if (this.deps.wanderer.waterWalkUnlocked && !onPier) {
            spawnY = Math.max(spawnY, this.deps.water.uniforms.uTideY.value + 0.03);
        }
        this.deps.wanderer.spawnAt(spawn.x, spawn.z, spawnY, spawn.facing, onPier);

        this.deps.onZoneLoaded?.(instance);
        return instance;
    }

    public transitionTo(
        id: ZoneId,
        spawnOverride?: SpawnPoint,
        onFade?: (faded: boolean) => void,
    ): void {
        if (this.transitioning) return;
        this.transitioning = true;
        this.deps.wanderer.clearPath();
        onFade?.(true);

        const swapTimer = window.setTimeout(() => {
            this.loadZone(id, spawnOverride);
            const revealTimer = window.setTimeout(() => {
                onFade?.(false);
                this.transitioning = false;
            }, 90);
            this.transitionTimers.push(revealTimer);
        }, 520);
        this.transitionTimers.push(swapTimer);
    }

    public dispose(): void {
        for (const t of this.transitionTimers) window.clearTimeout(t);
        this.transitionTimers = [];
        if (!this.activeZone) return;
        this.deps.buildContext.scene.remove(this.activeZone.root);
        this.activeZone.dispose();
        this.activeZone = null;
    }
}