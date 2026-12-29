import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const BUILTIN_ZONES = new Set(['terraceMeadow', 'openShallows']);
const VALID_THEMES = new Set(['sand', 'meadow', 'shallows', 'saltflats', 'valley']);
const ZONE_SLUG_RE = /^[a-zA-Z0-9_-]{1,32}$/;
const VIRTUAL_CUSTOM_ZONE_MANIFEST_ID = 'virtual:custom-zone-manifest';
const RESOLVED_CUSTOM_ZONE_MANIFEST_ID = '\0' + VIRTUAL_CUSTOM_ZONE_MANIFEST_ID;

function customZoneManifestPlugin(): Plugin {
    const customDir = path.resolve(ROOT_DIR, 'src/zones/custom');

    return {
        name: 'lowtide-custom-zone-manifest',
        resolveId(id) {
            if (id === VIRTUAL_CUSTOM_ZONE_MANIFEST_ID) {
                return RESOLVED_CUSTOM_ZONE_MANIFEST_ID;
            }
            return null;
        },
        async load(id) {
            if (id !== RESOLVED_CUSTOM_ZONE_MANIFEST_ID) return null;
            let files: string[] = [];
            try {
                files = (await fs.readdir(customDir))
                    .filter((f) => f.endsWith('.json'))
                    .sort();
            } catch {
                files = [];
            }

            const manifest: Array<{
                id: string;
                name: string;
                lanternIds: string[];
                wispIds: string[];
                defaultLitLanternIds: string[];
                hasPavilion: boolean;
                transitionTargets: string[];
                specialBoats: Array<{ id: string; message: string }>;
            }> = [];

            for (const file of files) {
                const raw = await fs.readFile(path.join(customDir, file), 'utf8');
                const zd = JSON.parse(raw) as {
                    id?: string;
                    name?: string;
                    transitions?: { targets?: unknown };
                    props?: Array<{
                        type?: string;
                        variant?: string;
                        specialOnly?: boolean;
                        message?: string;
                    }>;
                };
                if (typeof zd.id !== 'string' || typeof zd.name !== 'string') continue;
                const props = Array.isArray(zd.props) ? zd.props : [];
                const lanternIds: string[] = [];
                const wispIds: string[] = [];
                const defaultLitLanternIds: string[] = [];
                const specialBoats: Array<{ id: string; message: string }> = [];
                const transitionTargets = Array.isArray(zd.transitions?.targets)
                    ? zd.transitions!.targets.filter((t): t is string => typeof t === 'string')
                    : [];
                let hasPavilion = false;
                for (let i = 0; i < props.length; i++) {
                    const p = props[i];
                    if (!p) continue;
                    if (p.type === 'lantern') {
                        const lid = `placed_lantern_${i + 1}`;
                        lanternIds.push(lid);
                        if (p.variant !== 'Unlit') {
                            defaultLitLanternIds.push(lid);
                        }
                    } else if (p.type === 'mirrorLantern') {
                        const lid = `placed_mirror_lantern_${i + 1}`;
                        lanternIds.push(lid);
                        if (p.variant === 'Lit') {
                            defaultLitLanternIds.push(lid);
                        }
                    } else if (p.type === 'valleyLantern') {
                        const lid = `valley_lantern_${i + 1}`;
                        lanternIds.push(lid);
                        if (p.variant === 'Lit') {
                            defaultLitLanternIds.push(lid);
                        }
                    } else if (p.type === 'wispSpot') {
                        wispIds.push(`${zd.id}:placed_wisp_${i + 1}`);
                    } else if (p.type === 'pavilion') {
                        hasPavilion = true;
                    } else if (p.type === 'paperBoat' && p.specialOnly) {
                        specialBoats.push({
                            id: `placed_paper_boat_${i + 1}`,
                            message: typeof p.message === 'string' ? p.message : '',
                        });
                    }
                }
                manifest.push({
                    id: zd.id,
                    name: zd.name,
                    lanternIds,
                    wispIds,
                    defaultLitLanternIds,
                    hasPavilion,
                    transitionTargets,
                    specialBoats,
                });
            }

            return `export default ${JSON.stringify(manifest)};`;
        },
        configureServer(server) {
            const onFsChange = (filePath: string): void => {
                if (filePath.startsWith(customDir + path.sep) && filePath.endsWith('.json')) {
                    const mod = server.moduleGraph.getModuleById(RESOLVED_CUSTOM_ZONE_MANIFEST_ID);
                    if (mod) {
                        server.moduleGraph.invalidateModule(mod);
                    }
                }
            };
            server.watcher.on('add', onFsChange);
            server.watcher.on('unlink', onFsChange);
            server.watcher.on('change', onFsChange);
        },
        handleHotUpdate({ file, server }) {
            if (file.startsWith(customDir + path.sep) && file.endsWith('.json')) {
                const mod = server.moduleGraph.getModuleById(RESOLVED_CUSTOM_ZONE_MANIFEST_ID);
                if (mod) {
                    server.moduleGraph.invalidateModule(mod);
                    return [mod];
                }
            }
        },
    };
}

async function readJsonBody(req: AsyncIterable<Buffer | string>): Promise<Record<string, unknown>> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

function sceneEditorSavePlugin(): Plugin {
    return {
        name: 'lowtide-scene-editor-save',
        configureServer(server) {
            server.middlewares.use('/__editor/create-zone', async (req, res) => {
                if (req.method !== 'POST') {
                    res.statusCode = 405;
                    res.end('Method Not Allowed');
                    return;
                }
                try {
                    const body = await readJsonBody(req);
                    const id = body.id;
                    const name = body.name;
                    const theme = body.theme;
                    if (
                        typeof id !== 'string' ||
                        !ZONE_SLUG_RE.test(id) ||
                        BUILTIN_ZONES.has(id) ||
                        typeof name !== 'string' ||
                        !name.trim() ||
                        typeof theme !== 'string' ||
                        !VALID_THEMES.has(theme)
                    ) {
                        res.statusCode = 400;
                        res.end('Invalid zone payload');
                        return;
                    }
                    const dir = path.resolve(ROOT_DIR, 'src/zones/custom');
                    await fs.mkdir(dir, { recursive: true });
                    const target = path.resolve(dir, `${id}.json`);
                    try {
                        await fs.access(target);
                        res.statusCode = 409;
                        res.end('Zone already exists');
                        return;
                    } catch {
                        // File does not exist yet
                    }
                    const data = { id, name: name.trim(), theme, worldSize: 44, props: [] };
                    await fs.writeFile(target, JSON.stringify(data, null, 2) + '\n', 'utf8');
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify(data));
                } catch {
                    res.statusCode = 400;
                    res.end('Invalid JSON');
                }
            });

            server.middlewares.use('/__editor/save', async (req, res) => {
                if (req.method !== 'POST') {
                    res.statusCode = 405;
                    res.end('Method Not Allowed');
                    return;
                }
                try {
                    const payload = await readJsonBody(req);
                    const isNumArray = (v: unknown): boolean =>
                        v === undefined || (Array.isArray(v) && v.every((x) => typeof x === 'number' && Number.isFinite(x)));
                    const validOverrides =
                        payload.overrides === undefined ||
                        (typeof payload.overrides === 'object' &&
                            payload.overrides !== null &&
                            !Array.isArray(payload.overrides));
                    const validTransitions =
                        payload.transitions === undefined ||
                        (typeof payload.transitions === 'object' &&
                            payload.transitions !== null &&
                            Array.isArray((payload.transitions as Record<string, unknown>).targets) &&
                            isNumArray((payload.transitions as Record<string, unknown>).cells));
                    const isSpawnObj = (s: unknown): boolean =>
                        typeof s === 'object' &&
                        s !== null &&
                        typeof (s as Record<string, unknown>).x === 'number' &&
                        typeof (s as Record<string, unknown>).z === 'number';
                    const validSpawn = payload.spawnPoint === undefined || isSpawnObj(payload.spawnPoint);
                    const validEntrySpawns =
                        payload.entrySpawns === undefined ||
                        (typeof payload.entrySpawns === 'object' &&
                            payload.entrySpawns !== null &&
                            !Array.isArray(payload.entrySpawns) &&
                            Object.values(payload.entrySpawns as Record<string, unknown>).every(isSpawnObj));
                    const isMomentObj = (m: unknown): boolean =>
                        typeof m === 'object' &&
                        m !== null &&
                        typeof (m as Record<string, unknown>).id === 'string' &&
                        typeof (m as Record<string, unknown>).title === 'string' &&
                        typeof (m as Record<string, unknown>).x === 'number' &&
                        typeof (m as Record<string, unknown>).z === 'number' &&
                        typeof (m as Record<string, unknown>).radius === 'number';
                    const validMoments =
                        payload.moments === undefined ||
                        (Array.isArray(payload.moments) && payload.moments.every(isMomentObj));
                    const isMinnowStreamObj = (s: unknown): boolean =>
                        typeof s === 'object' &&
                        s !== null &&
                        typeof (s as Record<string, unknown>).id === 'string' &&
                        Array.isArray((s as Record<string, unknown>).waypoints) &&
                        ((s as Record<string, unknown>).waypoints as unknown[]).every(
                            (pt) =>
                                Array.isArray(pt) &&
                                pt.length === 2 &&
                                typeof pt[0] === 'number' &&
                                Number.isFinite(pt[0]) &&
                                typeof pt[1] === 'number' &&
                                Number.isFinite(pt[1]),
                        );
                    const validMinnowStreams =
                        payload.minnowStreams === undefined ||
                        (Array.isArray(payload.minnowStreams) && payload.minnowStreams.every(isMinnowStreamObj));
                    if (
                        typeof payload.zoneId !== 'string' ||
                        !ZONE_SLUG_RE.test(payload.zoneId) ||
                        !Array.isArray(payload.props) ||
                        !validOverrides ||
                        !isNumArray(payload.terrainDelta) ||
                        !isNumArray(payload.surfacePaint) ||
                        !isNumArray(payload.saltPaint) ||
                        !isNumArray(payload.valleyPaint) ||
                        !isNumArray(payload.paddyPaint) ||
                        !isNumArray(payload.grassMask) ||
                        !isNumArray(payload.fogMask) ||
                        (payload.fogThickness !== undefined &&
                            (typeof payload.fogThickness !== 'number' || !Number.isFinite(payload.fogThickness))) ||
                        !isNumArray(payload.blockedCells) ||
                        !isNumArray(payload.resourceCells) ||
                        !validTransitions ||
                        !validSpawn ||
                        !validEntrySpawns ||
                        !validMoments ||
                        !validMinnowStreams
                    ) {
                        res.statusCode = 400;
                        res.end('Invalid payload');
                        return;
                    }

                    const extras: Record<string, unknown> = {};
                    if (payload.overrides && Object.keys(payload.overrides as object).length > 0) {
                        extras.overrides = payload.overrides;
                    }
                    if (Array.isArray(payload.terrainDelta) && payload.terrainDelta.length > 0) {
                        extras.terrainDelta = payload.terrainDelta;
                    }
                    if (Array.isArray(payload.surfacePaint) && payload.surfacePaint.length > 0) {
                        extras.surfacePaint = payload.surfacePaint;
                    }
                    if (Array.isArray(payload.saltPaint) && payload.saltPaint.length > 0) {
                        extras.saltPaint = payload.saltPaint;
                    }
                    if (Array.isArray(payload.valleyPaint) && payload.valleyPaint.length > 0) {
                        extras.valleyPaint = payload.valleyPaint;
                    }
                    if (Array.isArray(payload.paddyPaint) && payload.paddyPaint.length > 0) {
                        extras.paddyPaint = payload.paddyPaint;
                    }
                    if (Array.isArray(payload.grassMask) && payload.grassMask.length > 0) {
                        extras.grassMask = payload.grassMask;
                    }
                    if (Array.isArray(payload.fogMask) && payload.fogMask.length > 0) {
                        extras.fogMask = payload.fogMask;
                    }
                    if (typeof payload.fogThickness === 'number' && payload.fogThickness > 0) {
                        extras.fogThickness = payload.fogThickness;
                    }
                    if (Array.isArray(payload.blockedCells) && payload.blockedCells.length > 0) {
                        extras.blockedCells = payload.blockedCells;
                    }
                    if (Array.isArray(payload.resourceCells) && payload.resourceCells.length > 0) {
                        extras.resourceCells = payload.resourceCells;
                    }
                    if (payload.transitions) extras.transitions = payload.transitions;
                    if (payload.spawnPoint) extras.spawnPoint = payload.spawnPoint;
                    if (payload.entrySpawns && Object.keys(payload.entrySpawns as object).length > 0) {
                        extras.entrySpawns = payload.entrySpawns;
                    }
                    if (Array.isArray(payload.moments) && payload.moments.length > 0) {
                        extras.moments = payload.moments;
                    }
                    if (Array.isArray(payload.minnowStreams) && payload.minnowStreams.length > 0) {
                        extras.minnowStreams = payload.minnowStreams;
                    }

                    if (BUILTIN_ZONES.has(payload.zoneId)) {
                        const target = path.resolve(ROOT_DIR, 'src/zones', payload.zoneId, 'placedProps.json');
                        const out =
                            Object.keys(extras).length > 0 ? { props: payload.props, ...extras } : payload.props;
                        await fs.writeFile(target, JSON.stringify(out, null, 2) + '\n', 'utf8');
                    } else {
                        const target = path.resolve(ROOT_DIR, 'src/zones/custom', `${payload.zoneId}.json`);
                        const existing = JSON.parse(await fs.readFile(target, 'utf8')) as Record<string, unknown>;
                        const out = {
                            id: existing.id,
                            name: existing.name,
                            theme: existing.theme,
                            worldSize: existing.worldSize ?? 44,
                            props: payload.props,
                            ...extras,
                        };
                        await fs.writeFile(target, JSON.stringify(out, null, 2) + '\n', 'utf8');
                    }

                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/json');
                    res.end('{"ok":true}');
                } catch {
                    res.statusCode = 400;
                    res.end('Invalid JSON or unknown zone');
                }
            });

            server.middlewares.use('/__editor/save-quests', async (req, res) => {
                if (req.method !== 'POST') {
                    res.statusCode = 405;
                    res.end('Method Not Allowed');
                    return;
                }
                try {
                    const body = await readJsonBody(req);
                    if (!Array.isArray(body.quests)) {
                        res.statusCode = 400;
                        res.end('Invalid quests payload');
                        return;
                    }
                    const target = path.resolve(ROOT_DIR, 'src/core/quests.json');
                    await fs.writeFile(
                        target,
                        JSON.stringify({ quests: body.quests }, null, 2) + '\n',
                        'utf8',
                    );
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/json');
                    res.end('{"ok":true}');
                } catch {
                    res.statusCode = 400;
                    res.end('Invalid quests JSON');
                }
            });
        },
    };
}

const BUILD_ID = String(Date.now());

function buildVersionPlugin(): Plugin {
    return {
        name: 'lowtide-build-version',
        apply: 'build',
        generateBundle() {
            this.emitFile({
                type: 'asset',
                fileName: 'version.json',
                source: JSON.stringify({ v: BUILD_ID }) + '\n',
            });
        },
    };
}

const CONSOLE_GAME_MODULE_FILES: Record<string, string> = {
    tide_runner: 'src/minigames/TideRunnerGame.ts',
    lantern_drop: 'src/minigames/LanternDropGame.ts',
    sand_sketch: 'src/minigames/SandSketchGame.ts',
    pier_stack: 'src/minigames/PierStackGame.ts',
    tide_sort: 'src/minigames/TideSortGame.ts',
    tide_flood: 'src/minigames/TideFloodGame.ts',
    shell_smash: 'src/minigames/ShellSmashGame.ts',
    tide_flip: 'src/minigames/TideFlipGame.ts',
    pearl_four: 'src/minigames/PearlFourGame.ts',
    tide_fleet: 'src/minigames/TideFleetGame.ts',
    tide_slide: 'src/minigames/TideSlideGame.ts',
    drift_break: 'src/minigames/DriftBreakGame.ts',
    drift_fit: 'src/minigames/DriftFitGame.ts',
    rune_guess: 'src/minigames/RuneGuessGame.ts',
    drift_dots: 'src/minigames/DriftDotsGame.ts',
    drift_checkers: 'src/minigames/DriftCheckersGame.ts',
};

const CORE_LAZY_UI_FILES = [
    'src/ui/PocketConsoleModal.ts',
    'src/ui/InstrumentOverlay.ts',
    'src/ui/FieldJournal.ts',
    'src/ui/TreeDecoratorModal.ts',
];

const STATIC_CORE_SHELL_URLS = [
    '/',
    '/index.html',
    '/manifest.webmanifest',
    '/offline-manifest.json',
    '/favicon.ico',
    '/favicon.svg',
    '/favicon-32.png',
    '/icon-192.png',
    '/icon-512.png',
    '/apple-touch-icon.png',
];

function normPath(p: string): string {
    return p.replace(/\\/g, '/');
}

function bundleItemBytes(item: unknown): number {
    if (!item || typeof item !== 'object') return 0;
    const rec = item as { type?: string; code?: string; source?: string | Uint8Array };
    if (rec.type === 'chunk' && typeof rec.code === 'string') {
        return Buffer.byteLength(rec.code, 'utf8');
    }
    if (rec.type === 'asset') {
        if (typeof rec.source === 'string') return Buffer.byteLength(rec.source, 'utf8');
        if (rec.source instanceof Uint8Array) return rec.source.byteLength;
    }
    return 0;
}

function offlineManifestPlugin(): Plugin {
    return {
        name: 'lowtide-offline-manifest',
        apply: 'build',
        generateBundle(_options, bundle) {
            const optionalMediaSet = new Set<string>();
            const isOptionalMedia = (fileName: string): boolean => /\.(mp3|m4a)$/i.test(fileName);
            const isExcluded = (fileName: string): boolean => /editor/i.test(fileName);

            const collectChunkDeps = (startFileName: string, out = new Set<string>(), visited = new Set<string>()): Set<string> => {
                if (visited.has(startFileName) || isExcluded(startFileName)) return out;
                visited.add(startFileName);
                const item = bundle[startFileName];
                if (!item) return out;
                if (isOptionalMedia(startFileName)) {
                    optionalMediaSet.add('/' + startFileName);
                    return out;
                }
                out.add('/' + startFileName);
                if (item.type === 'chunk') {
                    for (const imp of item.imports) {
                        collectChunkDeps(imp, out, visited);
                    }
                    const meta = (item as { viteMetadata?: { importedCss?: Set<string>; importedAssets?: Set<string> } }).viteMetadata;
                    if (meta?.importedCss) {
                        for (const css of meta.importedCss) {
                            if (!isExcluded(css)) out.add('/' + css);
                        }
                    }
                    if (meta?.importedAssets) {
                        for (const asset of meta.importedAssets) {
                            if (isExcluded(asset)) continue;
                            if (isOptionalMedia(asset)) {
                                optionalMediaSet.add('/' + asset);
                            } else {
                                out.add('/' + asset);
                            }
                        }
                    }
                }
                return out;
            };

            const bytesByUrl = new Map<string, number>();
            for (const [fileName, item] of Object.entries(bundle)) {
                if (isExcluded(fileName)) continue;
                const url = '/' + fileName;
                bytesByUrl.set(url, bundleItemBytes(item));
                if (isOptionalMedia(fileName)) {
                    optionalMediaSet.add(url);
                }
            }

            const chunks = Object.values(bundle).filter((item): item is Extract<typeof item, { type: 'chunk' }> => item.type === 'chunk');

            const findChunkByModuleSuffix = (suffix: string) => {
                const target = normPath(suffix);
                return (
                    chunks.find((c) => c.facadeModuleId && normPath(c.facadeModuleId).endsWith(target)) ??
                    chunks.find((c) => c.moduleIds.some((id) => normPath(id).endsWith(target))) ??
                    null
                );
            };

            const coreSet = new Set<string>(STATIC_CORE_SHELL_URLS);
            for (const c of chunks) {
                if (c.isEntry) {
                    collectChunkDeps(c.fileName, coreSet);
                }
            }
            for (const relPath of CORE_LAZY_UI_FILES) {
                const chunk = findChunkByModuleSuffix(relPath);
                if (chunk) {
                    collectChunkDeps(chunk.fileName, coreSet);
                }
            }

            const core = Array.from(coreSet).sort();
            let coreBytes = 0;
            for (const u of coreSet) {
                coreBytes += bytesByUrl.get(u) ?? 0;
            }

            const zoneSet = new Set<string>();
            for (const c of chunks) {
                const matchesCustomZone =
                    (c.facadeModuleId && /\/src\/zones\/custom\/.+\.json$/i.test(normPath(c.facadeModuleId))) ||
                    c.moduleIds.some((id) => /\/src\/zones\/custom\/.+\.json$/i.test(normPath(id)));
                if (matchesCustomZone) {
                    collectChunkDeps(c.fileName, zoneSet);
                }
            }
            const zones = Array.from(zoneSet).filter((u) => !coreSet.has(u)).sort();
            let zonesBytes = 0;
            for (const u of zones) {
                zonesBytes += bytesByUrl.get(u) ?? 0;
            }

            const games: Record<string, { urls: string[]; bytes: number }> = {};
            for (const [gameId, relPath] of Object.entries(CONSOLE_GAME_MODULE_FILES)) {
                const chunk = findChunkByModuleSuffix(relPath);
                if (!chunk) {
                    this.warn(`[offline-manifest] Could not locate bundle chunk for "${gameId}" (${relPath})`);
                    games[gameId] = { urls: [], bytes: 0 };
                    continue;
                }
                const deps = collectChunkDeps(chunk.fileName);
                const urls = Array.from(deps).sort();
                let bytes = 0;
                for (const u of urls) {
                    if (!coreSet.has(u)) {
                        bytes += bytesByUrl.get(u) ?? 0;
                    }
                }
                games[gameId] = { urls, bytes };
            }

            const manifest = {
                version: BUILD_ID,
                core,
                coreBytes,
                zones,
                zonesBytes,
                optionalMedia: Array.from(optionalMediaSet).sort(),
                games,
            };

            this.emitFile({
                type: 'asset',
                fileName: 'offline-manifest.json',
                source: JSON.stringify(manifest, null, 2) + '\n',
            });
        },
    };
}

export default defineConfig({
    define: {
        __LOWTIDE_BUILD_ID__: JSON.stringify(BUILD_ID),
    },
    plugins: [
        tailwindcss(),
        customZoneManifestPlugin(),
        sceneEditorSavePlugin(),
        buildVersionPlugin(),
        offlineManifestPlugin(),
    ],
    build: {
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules/three/')) return 'vendor-three';
                    if (id.includes('node_modules/@supabase/')) return 'vendor-supabase';
                    if (
                        id.includes('node_modules/motion/') ||
                        id.includes('node_modules/framer-motion/')
                    ) {
                        return 'vendor-motion';
                    }
                    return undefined;
                },
            },
        },
    },
});
