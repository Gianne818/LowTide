/* LowTide Production Service Worker — offline shell, cached assets & fonts */
const SHELL_CACHE = 'lowtide-shell-v1';
const ASSETS_CACHE = 'lowtide-assets-v1';
const FONTS_CACHE = 'lowtide-fonts-v1';
const VALID_CACHES = new Set([SHELL_CACHE, ASSETS_CACHE, FONTS_CACHE]);

const FALLBACK_SHELL = [
    '/',
    '/index.html',
    '/manifest.webmanifest',
    '/favicon.ico',
    '/favicon.svg',
    '/favicon-32.png',
    '/icon-192.png',
    '/icon-512.png',
    '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        (async () => {
            const shellCache = await caches.open(SHELL_CACHE);
            const assetsCache = await caches.open(ASSETS_CACHE);
            let coreUrls = FALLBACK_SHELL;

            try {
                const res = await fetch('/offline-manifest.json', { cache: 'no-store' });
                if (res.ok && res.status === 200) {
                    await shellCache.put('/offline-manifest.json', res.clone());
                    const manifest = await res.json();
                    if (manifest && Array.isArray(manifest.core) && manifest.core.length > 0) {
                        coreUrls = manifest.core;
                    }
                }
            } catch {
                // Keep fallback shell list if manifest fetch fails during install
            }

            await Promise.allSettled(
                coreUrls.map(async (rawUrl) => {
                    if (typeof rawUrl !== 'string' || !rawUrl.startsWith('/')) return;
                    if (rawUrl === '/offline-manifest.json') return;
                    const targetCache = rawUrl.startsWith('/assets/') ? assetsCache : shellCache;
                    const existing = await targetCache.match(rawUrl, { ignoreVary: true, ignoreSearch: true });
                    if (existing && rawUrl.startsWith('/assets/')) return;
                    const res = await fetch(rawUrl, rawUrl.startsWith('/assets/') ? undefined : { cache: 'reload' });
                    if (res.ok && res.status === 200) {
                        await targetCache.put(rawUrl, res);
                    }
                }),
            );

            await self.skipWaiting();
        })(),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            const keys = await caches.keys();
            await Promise.all(
                keys.map((k) => {
                    if (!VALID_CACHES.has(k)) {
                        return caches.delete(k);
                    }
                    return Promise.resolve(false);
                }),
            );

            try {
                const shellCache = await caches.open(SHELL_CACHE);
                const manifestRes = await shellCache.match('/offline-manifest.json', { ignoreVary: true, ignoreSearch: true });
                if (manifestRes) {
                    const manifest = await manifestRes.json();
                    const keep = new Set();
                    const addAll = (arr) => {
                        if (!Array.isArray(arr)) return;
                        for (const u of arr) {
                            if (typeof u === 'string' && u.startsWith('/assets/')) keep.add(u);
                        }
                    };
                    addAll(manifest.core);
                    addAll(manifest.zones);
                    addAll(manifest.optionalMedia);
                    if (manifest.games && typeof manifest.games === 'object') {
                        for (const g of Object.values(manifest.games)) {
                            if (g && Array.isArray(g.urls)) addAll(g.urls);
                        }
                    }
                    if (keep.size > 0) {
                        const assetsCache = await caches.open(ASSETS_CACHE);
                        const cachedReqs = await assetsCache.keys();
                        await Promise.all(
                            cachedReqs.map((req) => {
                                const pathname = new URL(req.url).pathname;
                                if (pathname.startsWith('/assets/') && !keep.has(pathname)) {
                                    return assetsCache.delete(req);
                                }
                                return Promise.resolve(false);
                            }),
                        );
                    }
                }
            } catch {
                // Skip pruning if cached manifest is unreadable
            }

            await self.clients.claim();
        })(),
    );
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    if (req.headers.has('range')) return;

    const url = new URL(req.url);

    // Cross-origin: only cache Google Fonts (never intercept Supabase, Workers, YouTube, etc.)
    if (url.origin !== self.location.origin) {
        if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
            event.respondWith(
                (async () => {
                    const cache = await caches.open(FONTS_CACHE);
                    const cached = await cache.match(req, { ignoreVary: true });
                    const networkPromise = fetch(req)
                        .then((res) => {
                            if (res && (res.ok || res.type === 'opaque')) {
                                void cache.put(req, res.clone());
                            }
                            return res;
                        })
                        .catch(() => cached);
                    return cached || networkPromise;
                })(),
            );
        }
        return;
    }

    // Same-origin network-only endpoints
    if (url.pathname === '/version.json' || url.pathname.startsWith('/__') || url.pathname === '/sw.js') {
        return;
    }

    // App navigations: Network-first with cached index.html fallback
    if (req.mode === 'navigate') {
        event.respondWith(
            (async () => {
                const shellCache = await caches.open(SHELL_CACHE);
                try {
                    const res = await fetch(req);
                    if (res.ok && res.status === 200) {
                        await shellCache.put('/index.html', res.clone());
                        if (url.pathname === '/') {
                            await shellCache.put('/', res.clone());
                        }
                    }
                    return res;
                } catch {
                    return (
                        (await shellCache.match('/index.html', { ignoreVary: true, ignoreSearch: true })) ||
                        (await shellCache.match('/', { ignoreVary: true, ignoreSearch: true })) ||
                        new Response('Offline — open LowTide online once to finish saving the shell.', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
                        })
                    );
                }
            })(),
        );
        return;
    }

    // Offline manifest: Network-first with cached fallback
    if (url.pathname === '/offline-manifest.json') {
        event.respondWith(
            (async () => {
                const shellCache = await caches.open(SHELL_CACHE);
                try {
                    const res = await fetch(req, { cache: 'no-store' });
                    if (res.ok && res.status === 200) {
                        await shellCache.put('/offline-manifest.json', res.clone());
                    }
                    return res;
                } catch {
                    return (
                        (await shellCache.match('/offline-manifest.json', { ignoreVary: true, ignoreSearch: true })) ||
                        Response.error()
                    );
                }
            })(),
        );
        return;
    }

    // Hashed Vite assets: Cache-first (match by pathname ignoring Vary/search so crossorigin tags always hit)
    if (url.pathname.startsWith('/assets/')) {
        event.respondWith(
            (async () => {
                const assetsCache = await caches.open(ASSETS_CACHE);
                const cached = await assetsCache.match(url.pathname, { ignoreVary: true, ignoreSearch: true });
                if (cached) return cached;
                try {
                    const res = await fetch(req);
                    if (res.ok && res.status === 200) {
                        await assetsCache.put(url.pathname, res.clone());
                    }
                    return res;
                } catch {
                    return Response.error();
                }
            })(),
        );
        return;
    }

    // Other same-origin static files (icons, manifest): Stale-While-Revalidate
    event.respondWith(
        (async () => {
            const shellCache = await caches.open(SHELL_CACHE);
            const cached = await shellCache.match(url.pathname, { ignoreVary: true, ignoreSearch: true });
            const networkPromise = fetch(req)
                .then((res) => {
                    if (res.ok && res.status === 200) {
                        void shellCache.put(url.pathname, res.clone());
                    }
                    return res;
                })
                .catch(() => cached);
            return cached || networkPromise;
        })(),
    );
});
