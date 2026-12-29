import { CONSOLE_GAMES, type ConsoleGameId } from '../minigames/consoleGames';

const SHELL_CACHE = 'lowtide-shell-v1';
const ASSETS_CACHE = 'lowtide-assets-v1';
const SAVED_GAMES_KEY = 'lowtide_offline_games_v1';
const SAVED_WORLD_KEY = 'lowtide_offline_world_v1';

export interface OfflineGameManifestEntry {
    readonly urls: readonly string[];
    readonly bytes: number;
}

export interface OfflineManifest {
    readonly version: string;
    readonly core: readonly string[];
    readonly coreBytes: number;
    readonly zones: readonly string[];
    readonly zonesBytes: number;
    readonly optionalMedia: readonly string[];
    readonly games: Partial<Record<ConsoleGameId, OfflineGameManifestEntry>>;
}

export interface OfflineSnapshot {
    readonly online: boolean;
    readonly swSupported: boolean;
    readonly swReady: boolean;
    readonly manifestLoaded: boolean;
    readonly cachedGameIds: ReadonlySet<ConsoleGameId>;
    readonly downloadingGames: ReadonlySet<ConsoleGameId>;
    readonly downloadingAll: boolean;
    readonly downloadAllProgress: { readonly done: number; readonly total: number } | null;
    readonly worldReady: boolean;
    readonly downloadingWorld: boolean;
    readonly worldProgress: { readonly done: number; readonly total: number } | null;
    readonly zonesBytes: number;
    readonly cachedBytes: number;
    readonly totalGamesBytes: number;
}

type SnapshotListener = (snap: OfflineSnapshot) => void;
type ConnectivityListener = (online: boolean) => void;

const ALL_GAME_IDS: readonly ConsoleGameId[] = CONSOLE_GAMES.map((g) => g.id);
const VALID_GAME_ID_SET = new Set<string>(ALL_GAME_IDS);

export function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return 'Ready';
    if (bytes < 1024) return `${Math.round(bytes)} B`;
    if (bytes < 1024 * 1024) {
        const kb = bytes / 1024;
        return kb < 10 ? `${kb.toFixed(1)} KB` : `${Math.round(kb)} KB`;
    }
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
}

function readStoredGameIds(): Set<ConsoleGameId> {
    try {
        const raw = localStorage.getItem(SAVED_GAMES_KEY);
        if (!raw) return new Set();
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return new Set();
        const out = new Set<ConsoleGameId>();
        for (const id of parsed) {
            if (typeof id === 'string' && VALID_GAME_ID_SET.has(id)) {
                out.add(id as ConsoleGameId);
            }
        }
        return out;
    } catch {
        return new Set();
    }
}

function writeStoredGameIds(ids: ReadonlySet<ConsoleGameId>): void {
    try {
        localStorage.setItem(SAVED_GAMES_KEY, JSON.stringify(Array.from(ids)));
    } catch {
        // ignore storage errors
    }
}

function readStoredWorldFlag(): boolean {
    try {
        return localStorage.getItem(SAVED_WORLD_KEY) === '1';
    } catch {
        return false;
    }
}

function writeStoredWorldFlag(saved: boolean): void {
    try {
        if (saved) localStorage.setItem(SAVED_WORLD_KEY, '1');
        else localStorage.removeItem(SAVED_WORLD_KEY);
    } catch {
        // ignore storage errors
    }
}

function isCacheStorageAvailable(): boolean {
    return typeof window !== 'undefined' && 'caches' in window;
}

class OfflineManager {
    private online = typeof navigator === 'undefined' ? true : navigator.onLine;
    private initialized = false;
    private swReady = false;
    private swRegistration: ServiceWorkerRegistration | null = null;
    private manifest: OfflineManifest | null = null;
    private manifestPromise: Promise<OfflineManifest | null> | null = null;

    private optedInGames = new Set<ConsoleGameId>();
    private cachedGameIds = new Set<ConsoleGameId>();
    private downloadingGames = new Set<ConsoleGameId>();
    private downloadingAll = false;
    private downloadAllProgress: { done: number; total: number } | null = null;

    private optedInWorld = false;
    private worldReady = false;
    private downloadingWorld = false;
    private worldProgress: { done: number; total: number } | null = null;
    private storagePersistRequested = false;

    private readonly listeners = new Set<SnapshotListener>();
    private readonly connectivityListeners = new Set<ConnectivityListener>();

    private readonly handleOnline = (): void => {
        if (this.online) return;
        this.online = true;
        this.emitConnectivity(true);
        this.emit();
    };

    private readonly handleOffline = (): void => {
        if (!this.online) return;
        this.online = false;
        this.emitConnectivity(false);
        this.emit();
    };

    public init(): void {
        if (this.initialized) return;
        this.initialized = true;

        if (typeof window !== 'undefined') {
            this.online = navigator.onLine;
            window.addEventListener('online', this.handleOnline);
            window.addEventListener('offline', this.handleOffline);
        }

        this.optedInGames = readStoredGameIds();
        this.optedInWorld = readStoredWorldFlag();

        if (import.meta.env.DEV) {
            this.cachedGameIds = new Set(this.optedInGames);
            this.worldReady = this.optedInWorld;
            this.emit();
            return;
        }

        void this.bootProduction();
    }

    private async bootProduction(): Promise<void> {
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
            try {
                const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
                this.swRegistration = reg;
                this.swReady = true;
            } catch {
                // SW unavailable or blocked; continue gracefully
            }
        }

        await this.ensureManifest();
        await this.verifyCachedState();
        this.emit();

        if (this.online && this.manifest) {
            await this.refreshOptedInAssets();
        }
    }

    private async refreshOptedInAssets(): Promise<void> {
        if (!this.manifest || !this.online) return;

        const missingGames = Array.from(this.optedInGames).filter((id) => !this.cachedGameIds.has(id));
        if (missingGames.length > 0) {
            await this.runWithConcurrency(missingGames, 2, async (id) => {
                await this.downloadGame(id, true);
            });
        }

        if (this.optedInWorld && !this.worldReady) {
            await this.downloadWorld(true);
        }
    }

    public async ensureManifest(): Promise<OfflineManifest | null> {
        if (import.meta.env.DEV) return null;
        if (this.manifest) return this.manifest;
        if (this.manifestPromise) return this.manifestPromise;

        this.manifestPromise = (async (): Promise<OfflineManifest | null> => {
            if (this.online) {
                try {
                    const res = await fetch('/offline-manifest.json', { cache: 'no-store' });
                    if (res.ok) {
                        const data = (await res.json()) as OfflineManifest;
                        if (isCacheStorageAvailable()) {
                            try {
                                const shellCache = await caches.open(SHELL_CACHE);
                                await shellCache.put('/offline-manifest.json', new Response(JSON.stringify(data), {
                                    headers: { 'Content-Type': 'application/json' },
                                }));
                            } catch {
                                // ignore cache write failures
                            }
                        }
                        this.manifest = data;
                        return data;
                    }
                } catch {
                    // fall through to cached manifest
                }
            }

            if (isCacheStorageAvailable()) {
                try {
                    const cached = await caches.match('/offline-manifest.json');
                    if (cached) {
                        const data = (await cached.json()) as OfflineManifest;
                        this.manifest = data;
                        return data;
                    }
                } catch {
                    // ignore
                }
            }

            return null;
        })();

        const result = await this.manifestPromise;
        if (!result) this.manifestPromise = null;
        return result;
    }

    private requestPersistentStorage(): void {
        if (this.storagePersistRequested) return;
        this.storagePersistRequested = true;
        try {
            if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
                void navigator.storage.persist().catch(() => {});
            }
        } catch {
            // ignore
        }
    }

    private async buildCachedUrlSet(): Promise<Set<string>> {
        const set = new Set<string>();
        if (!isCacheStorageAvailable()) return set;
        try {
            const assetsCache = await caches.open(ASSETS_CACHE);
            const shellCache = await caches.open(SHELL_CACHE);
            const [assetKeys, shellKeys] = await Promise.all([assetsCache.keys(), shellCache.keys()]);
            for (const req of assetKeys) set.add(new URL(req.url).pathname);
            for (const req of shellKeys) set.add(new URL(req.url).pathname);
        } catch {
            // ignore
        }
        return set;
    }

    public async verifyCachedState(): Promise<void> {
        if (import.meta.env.DEV) {
            this.cachedGameIds = new Set(this.optedInGames);
            this.worldReady = this.optedInWorld;
            this.emit();
            return;
        }
        if (!this.manifest || !isCacheStorageAvailable()) {
            this.emit();
            return;
        }

        const cachedUrls = await this.buildCachedUrlSet();
        const nextCachedGames = new Set<ConsoleGameId>();
        for (const id of ALL_GAME_IDS) {
            const entry = this.manifest.games[id];
            if (!entry || entry.urls.length === 0) continue;
            if (entry.urls.every((u) => cachedUrls.has(u))) {
                nextCachedGames.add(id);
            }
        }
        this.cachedGameIds = nextCachedGames;

        const zoneUrls = this.manifest.zones;
        this.worldReady = zoneUrls.length > 0 && zoneUrls.every((u) => cachedUrls.has(u));
        this.emit();
    }

    private async cacheUrlList(
        urls: readonly string[],
        onStep?: (done: number, total: number) => void,
        concurrency = 3,
    ): Promise<boolean> {
        if (!isCacheStorageAvailable()) return false;
        const uniqueUrls = Array.from(new Set(urls.filter((u) => u.startsWith('/'))));
        if (uniqueUrls.length === 0) {
            onStep?.(0, 0);
            return true;
        }

        const [shellCache, assetsCache] = await Promise.all([
            caches.open(SHELL_CACHE),
            caches.open(ASSETS_CACHE),
        ]);

        let done = 0;
        let allOk = true;
        const total = uniqueUrls.length;
        onStep?.(done, total);

        await this.runWithConcurrency(uniqueUrls, concurrency, async (url) => {
            const targetCache = url.startsWith('/assets/') ? assetsCache : shellCache;
            try {
                const existing = await targetCache.match(url, { ignoreVary: true, ignoreSearch: true });
                if (!existing) {
                    const res = await fetch(url);
                    if (!res.ok || res.status !== 200) {
                        allOk = false;
                    } else {
                        await targetCache.put(url, res);
                    }
                }
            } catch {
                allOk = false;
            } finally {
                done += 1;
                onStep?.(done, total);
            }
        });

        return allOk;
    }

    private async runWithConcurrency<T>(
        items: readonly T[],
        concurrency: number,
        worker: (item: T) => Promise<void>,
    ): Promise<void> {
        let idx = 0;
        const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
            while (idx < items.length) {
                const current = items[idx++];
                await worker(current);
            }
        });
        await Promise.all(runners);
    }

    public async downloadGame(gameId: ConsoleGameId, silent = false): Promise<{ ok: boolean; error?: string }> {
        if (!this.online) {
            return { ok: false, error: 'Connect to the internet to download games.' };
        }
        if (this.downloadingGames.has(gameId)) {
            return { ok: true };
        }

        this.requestPersistentStorage();
        this.downloadingGames.add(gameId);
        this.emit();

        try {
            if (import.meta.env.DEV) {
                await new Promise<void>((resolve) => window.setTimeout(resolve, 180));
                this.optedInGames.add(gameId);
                this.cachedGameIds.add(gameId);
                writeStoredGameIds(this.optedInGames);
                return { ok: true };
            }

            const manifest = await this.ensureManifest();
            if (!manifest) {
                return { ok: false, error: 'Offline manifest unavailable.' };
            }
            const entry = manifest.games[gameId];
            if (!entry || entry.urls.length === 0) {
                return { ok: false, error: 'Game package not found.' };
            }

            const neededUrls = [...manifest.core, ...entry.urls];
            const ok = await this.cacheUrlList(neededUrls, undefined, 3);
            if (!ok) {
                await this.verifyCachedState();
                return { ok: false, error: silent ? undefined : 'Download incomplete. Check your connection.' };
            }

            this.optedInGames.add(gameId);
            this.cachedGameIds.add(gameId);
            writeStoredGameIds(this.optedInGames);
            return { ok: true };
        } finally {
            this.downloadingGames.delete(gameId);
            this.emit();
        }
    }

    public async downloadAllGames(): Promise<{ ok: boolean; downloaded: number; failed: number }> {
        if (!this.online || this.downloadingAll) {
            return { ok: false, downloaded: 0, failed: 0 };
        }

        const remaining = ALL_GAME_IDS.filter((id) => !this.cachedGameIds.has(id));
        if (remaining.length === 0) {
            return { ok: true, downloaded: 0, failed: 0 };
        }

        this.requestPersistentStorage();
        this.downloadingAll = true;
        let done = 0;
        let downloaded = 0;
        let failed = 0;
        this.downloadAllProgress = { done: 0, total: remaining.length };
        this.emit();

        try {
            await this.runWithConcurrency(remaining, 3, async (id) => {
                const res = await this.downloadGame(id, true);
                if (res.ok) downloaded += 1;
                else failed += 1;
                done += 1;
                this.downloadAllProgress = { done, total: remaining.length };
                this.emit();
            });
            return { ok: failed === 0, downloaded, failed };
        } finally {
            this.downloadingAll = false;
            this.downloadAllProgress = null;
            this.emit();
        }
    }

    public async removeGame(gameId: ConsoleGameId): Promise<{ ok: boolean; error?: string }> {
        if (!this.online) {
            return { ok: false, error: 'Reconnect before removing offline games.' };
        }

        this.optedInGames.delete(gameId);
        this.cachedGameIds.delete(gameId);
        writeStoredGameIds(this.optedInGames);

        if (!import.meta.env.DEV && this.manifest && isCacheStorageAvailable()) {
            const target = this.manifest.games[gameId];
            if (target) {
                const keep = new Set<string>(this.manifest.core);
                if (this.worldReady) {
                    for (const z of this.manifest.zones) keep.add(z);
                }
                for (const otherId of this.cachedGameIds) {
                    const entry = this.manifest.games[otherId];
                    if (entry) {
                        for (const u of entry.urls) keep.add(u);
                    }
                }
                try {
                    const assetsCache = await caches.open(ASSETS_CACHE);
                    await Promise.all(
                        target.urls
                            .filter((u) => u.startsWith('/assets/') && !keep.has(u))
                            .map((u) => assetsCache.delete(u)),
                    );
                } catch {
                    // ignore delete errors
                }
            }
        }

        this.emit();
        return { ok: true };
    }

    public async removeAllGames(): Promise<{ ok: boolean; error?: string }> {
        if (!this.online) {
            return { ok: false, error: 'Reconnect before removing offline games.' };
        }

        const removedIds = Array.from(this.cachedGameIds);
        this.optedInGames.clear();
        this.cachedGameIds.clear();
        writeStoredGameIds(this.optedInGames);

        if (!import.meta.env.DEV && this.manifest && isCacheStorageAvailable()) {
            const keep = new Set<string>(this.manifest.core);
            if (this.worldReady) {
                for (const z of this.manifest.zones) keep.add(z);
            }
            const toDelete = new Set<string>();
            for (const id of removedIds) {
                const entry = this.manifest.games[id];
                if (!entry) continue;
                for (const u of entry.urls) {
                    if (u.startsWith('/assets/') && !keep.has(u)) {
                        toDelete.add(u);
                    }
                }
            }
            try {
                const assetsCache = await caches.open(ASSETS_CACHE);
                await Promise.all(Array.from(toDelete).map((u) => assetsCache.delete(u)));
            } catch {
                // ignore
            }
        }

        this.emit();
        return { ok: true };
    }

    public async downloadWorld(silent = false): Promise<{ ok: boolean; error?: string }> {
        if (!this.online) {
            return { ok: false, error: 'Connect to the internet to download islands.' };
        }
        if (this.downloadingWorld) {
            return { ok: true };
        }

        this.requestPersistentStorage();
        this.downloadingWorld = true;
        this.worldProgress = { done: 0, total: 1 };
        this.emit();

        try {
            if (import.meta.env.DEV) {
                this.worldProgress = { done: 1, total: 2 };
                this.emit();
                await new Promise<void>((resolve) => window.setTimeout(resolve, 220));
                this.optedInWorld = true;
                this.worldReady = true;
                writeStoredWorldFlag(true);
                return { ok: true };
            }

            const manifest = await this.ensureManifest();
            if (!manifest) {
                return { ok: false, error: 'Offline manifest unavailable.' };
            }

            const urls = [...manifest.core, ...manifest.zones];
            const ok = await this.cacheUrlList(
                urls,
                (done, total) => {
                    this.worldProgress = { done, total };
                    this.emit();
                },
                4,
            );
            if (!ok) {
                await this.verifyCachedState();
                return { ok: false, error: silent ? undefined : 'Island download incomplete.' };
            }

            this.optedInWorld = true;
            this.worldReady = true;
            writeStoredWorldFlag(true);
            return { ok: true };
        } finally {
            this.downloadingWorld = false;
            this.worldProgress = null;
            this.emit();
        }
    }

    public async clearWorld(): Promise<{ ok: boolean; error?: string }> {
        if (!this.online) {
            return { ok: false, error: 'Reconnect before clearing offline islands.' };
        }

        this.optedInWorld = false;
        this.worldReady = false;
        writeStoredWorldFlag(false);

        if (!import.meta.env.DEV && this.manifest && isCacheStorageAvailable()) {
            const keep = new Set<string>(this.manifest.core);
            for (const id of this.cachedGameIds) {
                const entry = this.manifest.games[id];
                if (entry) {
                    for (const u of entry.urls) keep.add(u);
                }
            }
            try {
                const assetsCache = await caches.open(ASSETS_CACHE);
                await Promise.all(
                    this.manifest.zones
                        .filter((u) => u.startsWith('/assets/') && !keep.has(u))
                        .map((u) => assetsCache.delete(u)),
                );
            } catch {
                // ignore
            }
        }

        this.emit();
        return { ok: true };
    }

    public applyPendingUpdateAndReload(): void {
        const waiting = this.swRegistration?.waiting;
        if (waiting) {
            waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        window.location.reload();
    }

    public isOnline(): boolean {
        return this.online;
    }

    public isGameCached(gameId: ConsoleGameId): boolean {
        return this.cachedGameIds.has(gameId);
    }

    public isGameDownloading(gameId: ConsoleGameId): boolean {
        return this.downloadingGames.has(gameId);
    }

    public getGameBytes(gameId: ConsoleGameId): number {
        return this.manifest?.games[gameId]?.bytes ?? 0;
    }

    public getTotalGamesBytes(): number {
        if (!this.manifest) return 0;
        const unique = new Set<string>();
        const core = new Set<string>(this.manifest.core);
        let total = 0;
        for (const id of ALL_GAME_IDS) {
            const entry = this.manifest.games[id];
            if (!entry) continue;
            for (const u of entry.urls) {
                if (!core.has(u)) unique.add(u);
            }
        }
        // Approximate unique sum without double-counting shared chunks across games
        // by summing per-game only when manifest bytes exist
        for (const id of ALL_GAME_IDS) {
            total += this.manifest.games[id]?.bytes ?? 0;
        }
        // When no game bytes available, return 0 cleanly
        return unique.size > 0 ? total : 0;
    }

    public getCachedGamesBytes(): number {
        if (!this.manifest) return 0;
        let total = 0;
        for (const id of this.cachedGameIds) {
            total += this.manifest.games[id]?.bytes ?? 0;
        }
        return total;
    }

    public getSnapshot(): OfflineSnapshot {
        return {
            online: this.online,
            swSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
            swReady: this.swReady,
            manifestLoaded: Boolean(this.manifest),
            cachedGameIds: new Set(this.cachedGameIds),
            downloadingGames: new Set(this.downloadingGames),
            downloadingAll: this.downloadingAll,
            downloadAllProgress: this.downloadAllProgress ? { ...this.downloadAllProgress } : null,
            worldReady: this.worldReady,
            downloadingWorld: this.downloadingWorld,
            worldProgress: this.worldProgress ? { ...this.worldProgress } : null,
            zonesBytes: this.manifest?.zonesBytes ?? 0,
            cachedBytes: this.getCachedGamesBytes(),
            totalGamesBytes: this.getTotalGamesBytes(),
        };
    }

    public subscribe(listener: SnapshotListener): () => void {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }

    public onConnectivityChange(listener: ConnectivityListener): () => void {
        this.connectivityListeners.add(listener);
        return () => {
            this.connectivityListeners.delete(listener);
        };
    }

    private emit(): void {
        const snap = this.getSnapshot();
        for (const listener of this.listeners) {
            try {
                listener(snap);
            } catch {
                // keep notifying other listeners
            }
        }
    }

    private emitConnectivity(online: boolean): void {
        for (const listener of this.connectivityListeners) {
            try {
                listener(online);
            } catch {
                // keep notifying other listeners
            }
        }
    }
}

export const offlineManager = new OfflineManager();
