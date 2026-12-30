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
    readonly onZoneLoadFailed?: (id: ZoneId) => void;
}

export class ZoneManager {
    private readonly registry = new Map<ZoneId, ZoneDefinition>();
    private readonly lazyRegistry = new Map<
        ZoneId,
        { readonly name: string; readonly loader: () => Promise<ZoneDefinition> }
    >();
    private readonly pendingLoads = new Map<ZoneId, Promise<ZoneDefinition>>();
    private readonly deps: ZoneManagerDeps;
    private activeZone: ZoneInstance | null = null;
    private transitioning = false;
    private disposed = false;
    private transitionTimers: number[] = [];

    constructor(deps: ZoneManagerDeps) {
        this.deps = deps;
    }

    public get isTransitioning(): boolean {
        return this.transitioning;
    }

    public register(definition: ZoneDefinition): void {
        this.registry.set(definition.id, definition);
        this.lazyRegistry.delete(definition.id);
        this.pendingLoads.delete(definition.id);
    }

    public registerLazy(id: ZoneId, name: string, loader: () => Promise<ZoneDefinition>): void {
        if (this.registry.has(id)) return;
        this.lazyRegistry.set(id, { name, loader });
    }

    public getCurrent(): ZoneInstance | null {
        return this.activeZone;
    }

    public getZoneName(id: ZoneId): string | undefined {
        return this.registry.get(id)?.name ?? this.lazyRegistry.get(id)?.name;
    }

    public getRegisteredZones(): ZoneDefinition[] {
        const out: ZoneDefinition[] = Array.from(this.registry.values());
        for (const [id, entry] of this.lazyRegistry) {
            if (this.registry.has(id)) continue;
            out.push({
                id,
                name: entry.name,
                moments: [],
                build: () => {
                    throw new Error(`Zone "${id}" is lazy and must be loaded with loadZoneAsync().`);
                },
            });
        }
        return out;
    }

    private async ensureLoaded(id: ZoneId): Promise<ZoneDefinition> {
        const existing = this.registry.get(id);
        if (existing) return existing;

        const inFlight = this.pendingLoads.get(id);
        if (inFlight) return inFlight;

        const lazy = this.lazyRegistry.get(id);
        if (!lazy) {
            throw new Error(`Zone "${id}" is not registered.`);
        }

        const promise = lazy
            .loader()
            .then((def) => {
                this.registry.set(id, def);
                this.lazyRegistry.delete(id);
                this.pendingLoads.delete(id);
                return def;
            })
            .catch((err) => {
                this.pendingLoads.delete(id);
                throw err;
            });
        this.pendingLoads.set(id, promise);
        return promise;
    }

    public async loadZoneAsync(id: ZoneId, spawnOverride?: SpawnPoint): Promise<ZoneInstance> {
        await this.ensureLoaded(id);
        return this.loadZone(id, spawnOverride);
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
        let spawnY =
            typeof spawn.y === 'number'
                ? spawn.y
                : instance.navigation.getSurfaceHeight(spawn.x, spawn.z, onPier);
        if (typeof spawn.y !== 'number' && this.deps.wanderer.waterWalkUnlocked && !onPier) {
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

        const fadeDelay = new Promise<void>((resolve) => {
            const swapTimer = window.setTimeout(resolve, 520);
            this.transitionTimers.push(swapTimer);
        });

        void Promise.all([fadeDelay, this.ensureLoaded(id)])
            .then(() => {
                if (this.disposed) return;
                this.loadZone(id, spawnOverride);
                const revealTimer = window.setTimeout(() => {
                    onFade?.(false);
                    this.transitioning = false;
                }, 90);
                this.transitionTimers.push(revealTimer);
            })
            .catch((err) => {
                console.error(`Failed to transition to zone "${id}":`, err);
                if (!this.disposed) {
                    this.deps.onZoneLoadFailed?.(id);
                    onFade?.(false);
                    this.transitioning = false;
                }
            });
    }

    public dispose(): void {
        this.disposed = true;
        for (const t of this.transitionTimers) window.clearTimeout(t);
        this.transitionTimers = [];
        if (!this.activeZone) return;
        this.deps.buildContext.scene.remove(this.activeZone.root);
        this.activeZone.dispose();
        this.activeZone = null;
    }
}