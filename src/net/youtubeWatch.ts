import * as THREE from 'three';

const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const DRIFT_RESYNC_SEC = 2.5;
const HOST_SYNC_INTERVAL_MS = 3000;

interface YTPlayer {
    playVideo(): void;
    pauseVideo(): void;
    stopVideo(): void;
    seekTo(seconds: number, allowSeekAhead: boolean): void;
    getCurrentTime(): number;
    getPlayerState(): number;
    loadVideoById(options: { videoId: string; startSeconds?: number }): void;
    destroy(): void;
}

interface YTPlayerOptions {
    width?: string | number;
    height?: string | number;
    videoId: string;
    playerVars?: Record<string, string | number>;
    events?: {
        onReady?: (event: { target: YTPlayer }) => void;
        onStateChange?: (event: { target: YTPlayer; data: number }) => void;
        onError?: (event: { data: number }) => void;
    };
}

interface YTNamespace {
    Player: new (elementId: string | HTMLElement, options: YTPlayerOptions) => YTPlayer;
    PlayerState?: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
    };
}

declare global {
    interface Window {
        YT?: YTNamespace;
        onYouTubeIframeAPIReady?: () => void;
    }
}

export interface YouTubeSignal {
    readonly channel: 'youtube';
    readonly type: 'load' | 'sync' | 'stop';
    readonly videoId?: string;
    readonly playing?: boolean;
    readonly timeSec?: number;
    readonly seq?: number;
}

export function isYouTubeSignal(signal: unknown): signal is YouTubeSignal {
    if (!signal || typeof signal !== 'object') return false;
    const rec = signal as Record<string, unknown>;
    return (
        rec.channel === 'youtube' &&
        (rec.type === 'load' || rec.type === 'sync' || rec.type === 'stop')
    );
}

/**
 * Parse a YouTube URL (watch, youtu.be, shorts, live, embed) or 11-character ID.
 */
export function parseYouTubeInput(raw: string): { videoId: string; startSec: number } | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;

    if (YT_ID_RE.test(trimmed)) {
        return { videoId: trimmed, startSec: 0 };
    }

    let url: URL;
    try {
        url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    } catch {
        return null;
    }

    const host = url.hostname.toLowerCase().replace(/^www\.|^m\./, '');
    let candidate: string | null = null;

    if (host === 'youtu.be') {
        candidate = url.pathname.split('/').filter(Boolean)[0] ?? null;
    } else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
        if (url.pathname === '/watch') {
            candidate = url.searchParams.get('v');
        } else {
            const parts = url.pathname.split('/').filter(Boolean);
            if (parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'v') {
                candidate = parts[1] ?? null;
            }
        }
    }

    if (!candidate || !YT_ID_RE.test(candidate)) return null;

    const rawTime = url.searchParams.get('t') ?? url.searchParams.get('start') ?? '';
    return {
        videoId: candidate,
        startSec: parseTimeOffset(rawTime),
    };
}

function parseTimeOffset(raw: string): number {
    if (!raw) return 0;
    if (/^\d+$/.test(raw)) return Math.max(0, Number(raw));
    const match = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
    if (!match) return 0;
    const h = Number(match[1] ?? 0);
    const m = Number(match[2] ?? 0);
    const s = Number(match[3] ?? 0);
    return Math.max(0, h * 3600 + m * 60 + s);
}

let apiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
    if (window.YT?.Player) {
        return Promise.resolve(window.YT);
    }
    if (apiPromise) return apiPromise;

    apiPromise = new Promise<YTNamespace>((resolve, reject) => {
        const prevReady = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            prevReady?.();
            if (window.YT?.Player) {
                resolve(window.YT);
            } else {
                apiPromise = null;
                reject(new Error('YouTube IFrame API failed to initialize'));
            }
        };

        const existing = document.querySelector<HTMLScriptElement>('script[data-yt-iframe-api="1"]');
        if (!existing) {
            const script = document.createElement('script');
            script.src = 'https://www.youtube.com/iframe_api';
            script.async = true;
            script.dataset.ytIframeApi = '1';
            script.onerror = () => {
                apiPromise = null;
                reject(new Error('Failed to load YouTube player script'));
            };
            document.head.appendChild(script);
        }
    });

    return apiPromise;
}

/**
 * Coordinates a synchronized YouTube watch-along session over the room WebRTC signal relay
 * and maintains a CanvasTexture preview for ScryingCrystal props in the 3D world.
 */
export class YouTubeWatchManager {
    private readonly mountEl: HTMLElement | null;
    private readonly sendSignal: (toUserId: string, signal: YouTubeSignal) => void;
    private readonly getPeerIds: () => string[];

    private player: YTPlayer | null = null;
    private playerReady = false;
    private localHosting = false;
    private remotePresenterId: string | null = null;
    private videoId: string | null = null;
    private desiredPlaying = true;
    private desiredTimeSec = 0;
    private lastSyncAtMs = 0;
    private seq = 0;
    private lastRemoteSeq = -1;
    private suppressSyncUntilMs = 0;
    private hostTimer: number | null = null;
    private loadGeneration = 0;

    private canvas: HTMLCanvasElement | null = null;
    private texture: THREE.CanvasTexture | null = null;

    onStateChange?: () => void;
    onError?: (message: string) => void;

    constructor(
        mountEl: HTMLElement | null,
        sendSignal: (toUserId: string, signal: YouTubeSignal) => void,
        getPeerIds: () => string[],
    ) {
        this.mountEl = mountEl;
        this.sendSignal = sendSignal;
        this.getPeerIds = getPeerIds;
    }

    isActive(): boolean {
        return this.videoId !== null;
    }

    isLocalHosting(): boolean {
        return this.localHosting && this.videoId !== null;
    }

    getRemotePresenterId(): string | null {
        return this.remotePresenterId;
    }

    getVideoId(): string | null {
        return this.videoId;
    }

    getTexture(): THREE.CanvasTexture | null {
        return this.isActive() ? this.texture : null;
    }

    async startHosting(rawInput: string, peerIds: Iterable<string>): Promise<boolean> {
        const parsed = parseYouTubeInput(rawInput);
        if (!parsed) {
            this.onError?.('Paste a valid YouTube link or 11-character video ID');
            return false;
        }

        const isNewSession = !this.localHosting;
        this.remotePresenterId = null;
        this.localHosting = true;
        this.videoId = parsed.videoId;
        this.desiredPlaying = true;
        this.desiredTimeSec = parsed.startSec;
        this.lastSyncAtMs = Date.now();
        this.seq += 1;

        this.updateCrystalThumbnail(parsed.videoId);
        this.startHostInterval();
        this.onStateChange?.();

        const loaded = await this.mountOrLoadVideo(parsed.videoId, parsed.startSec, true);
        if (!loaded) {
            if (isNewSession) {
                this.clearSessionState();
                this.onStateChange?.();
            }
            return false;
        }

        const signal: YouTubeSignal = {
            channel: 'youtube',
            type: 'load',
            videoId: parsed.videoId,
            playing: true,
            timeSec: parsed.startSec,
            seq: this.seq,
        };
        for (const peerId of peerIds) {
            this.sendSignal(peerId, signal);
        }
        return true;
    }

    stopWatching(peerIds?: Iterable<string>): void {
        const wasHosting = this.localHosting;
        if (!this.isActive() && !wasHosting) return;

        if (wasHosting && peerIds) {
            for (const peerId of peerIds) {
                this.sendSignal(peerId, { channel: 'youtube', type: 'stop' });
            }
        }
        this.clearSessionState();
        this.onStateChange?.();
    }

    stopRemoteViewer(): void {
        if (this.localHosting || !this.remotePresenterId) return;
        this.clearSessionState();
        this.onStateChange?.();
    }

    connectLatePeer(peerId: string): void {
        if (!this.localHosting || !this.videoId) return;
        this.seq += 1;
        this.sendSignal(peerId, {
            channel: 'youtube',
            type: 'load',
            videoId: this.videoId,
            playing: this.desiredPlaying,
            timeSec: this.getEstimatedCurrentTime(),
            seq: this.seq,
        });
    }

    handlePeerLeave(peerId: string): void {
        if (!this.localHosting && this.remotePresenterId === peerId) {
            this.clearSessionState();
            this.onStateChange?.();
        }
    }

    async handleSignal(fromUserId: string, signal: YouTubeSignal): Promise<void> {
        if (signal.type === 'stop') {
            if (!this.localHosting && this.remotePresenterId === fromUserId) {
                this.clearSessionState();
                this.onStateChange?.();
            }
            return;
        }

        if (!signal.videoId || !YT_ID_RE.test(signal.videoId)) return;

        if (this.localHosting) {
            // Host session stays authoritative until the host explicitly stops it.
            return;
        }

        const incomingSeq = typeof signal.seq === 'number' ? signal.seq : 0;
        const isNewPresenterOrVideo =
            this.remotePresenterId !== fromUserId || this.videoId !== signal.videoId;

        if (!isNewPresenterOrVideo && signal.type === 'sync' && incomingSeq <= this.lastRemoteSeq) {
            return;
        }

        this.lastRemoteSeq = incomingSeq;
        this.remotePresenterId = fromUserId;
        this.desiredPlaying = signal.playing ?? true;
        this.desiredTimeSec = Math.max(0, signal.timeSec ?? 0);
        this.lastSyncAtMs = Date.now();

        if (isNewPresenterOrVideo) {
            this.videoId = signal.videoId;
            this.updateCrystalThumbnail(signal.videoId);
            this.onStateChange?.();
            await this.mountOrLoadVideo(signal.videoId, this.desiredTimeSec, this.desiredPlaying);
            return;
        }

        this.applyRemotePlaybackState(this.desiredPlaying, this.desiredTimeSec);
    }

    resyncToHost(): void {
        if (this.localHosting || !this.videoId) return;
        this.applyRemotePlaybackState(this.desiredPlaying, this.getEstimatedCurrentTime());
    }

    resetAll(): void {
        this.clearSessionState();
        this.onStateChange?.();
    }

    dispose(): void {
        this.clearSessionState();
        this.texture?.dispose();
        this.texture = null;
        this.canvas = null;
    }

    private getEstimatedCurrentTime(): number {
        if (this.localHosting && this.player && this.playerReady) {
            try {
                return Math.max(0, this.player.getCurrentTime());
            } catch {
                // Fall back to tracked timestamp.
            }
        }
        const elapsed = this.desiredPlaying ? (Date.now() - this.lastSyncAtMs) / 1000 : 0;
        return Math.max(0, this.desiredTimeSec + elapsed);
    }

    private async mountOrLoadVideo(
        videoId: string,
        startSec: number,
        autoplay: boolean,
    ): Promise<boolean> {
        if (!this.mountEl) return false;
        const generation = ++this.loadGeneration;

        let YT: YTNamespace;
        try {
            YT = await loadYouTubeIframeApi();
        } catch {
            this.onError?.('Unable to load YouTube player');
            return false;
        }

        if (generation !== this.loadGeneration || this.videoId !== videoId) {
            return false;
        }

        if (this.player && this.playerReady) {
            this.suppressSyncUntilMs = Date.now() + 900;
            this.player.loadVideoById({ videoId, startSeconds: Math.floor(startSec) });
            if (!autoplay) {
                this.player.pauseVideo();
            }
            return true;
        }

        this.destroyPlayer();
        const target = document.createElement('div');
        target.className = 'w-full h-full';
        this.mountEl.appendChild(target);

        this.player = new YT.Player(target, {
            width: '100%',
            height: '100%',
            videoId,
            playerVars: {
                autoplay: autoplay ? 1 : 0,
                playsinline: 1,
                rel: 0,
                modestbranding: 1,
                start: Math.floor(startSec),
                origin: window.location.origin,
            },
            events: {
                onReady: (event) => {
                    if (generation !== this.loadGeneration || this.videoId !== videoId) return;
                    this.playerReady = true;
                    this.suppressSyncUntilMs = Date.now() + 900;
                    const targetTime = this.getEstimatedCurrentTime();
                    if (targetTime > 1) {
                        event.target.seekTo(targetTime, true);
                    }
                    if (this.desiredPlaying) {
                        event.target.playVideo();
                    } else {
                        event.target.pauseVideo();
                    }
                },
                onStateChange: (event) => {
                    if (!this.localHosting || !this.playerReady) return;
                    if (Date.now() < this.suppressSyncUntilMs) return;
                    const state = event.data;
                    // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
                    if (state === 1 || state === 2 || state === 0) {
                        this.desiredPlaying = state === 1;
                        this.desiredTimeSec = Math.max(0, event.target.getCurrentTime());
                        this.lastSyncAtMs = Date.now();
                        this.broadcastSync();
                    }
                },
                onError: () => {
                    this.onError?.('This YouTube video cannot be embedded');
                },
            },
        });
        return true;
    }

    private applyRemotePlaybackState(playing: boolean, targetSec: number): void {
        if (!this.player || !this.playerReady) return;
        this.suppressSyncUntilMs = Date.now() + 900;
        try {
            const current = this.player.getCurrentTime();
            if (Math.abs(current - targetSec) > DRIFT_RESYNC_SEC) {
                this.player.seekTo(targetSec, true);
            }
            const state = this.player.getPlayerState();
            if (playing && state !== 1 && state !== 3) {
                this.player.playVideo();
            } else if (!playing && state === 1) {
                this.player.pauseVideo();
            }
        } catch {
            // Ignore transient player API errors during teardown.
        }
    }

    private startHostInterval(): void {
        this.stopHostInterval();
        this.hostTimer = window.setInterval(() => {
            if (!this.localHosting || !this.player || !this.playerReady || !this.videoId) return;
            try {
                const state = this.player.getPlayerState();
                const isPlaying = state === 1;
                this.desiredPlaying = isPlaying;
                this.desiredTimeSec = Math.max(0, this.player.getCurrentTime());
                this.lastSyncAtMs = Date.now();
                if (isPlaying) {
                    this.broadcastSync();
                }
            } catch {
                // Ignore transient player polling errors.
            }
        }, HOST_SYNC_INTERVAL_MS);
    }

    private stopHostInterval(): void {
        if (this.hostTimer !== null) {
            window.clearInterval(this.hostTimer);
            this.hostTimer = null;
        }
    }

    private broadcastSync(): void {
        if (!this.localHosting || !this.videoId) return;
        this.seq += 1;
        const signal: YouTubeSignal = {
            channel: 'youtube',
            type: 'sync',
            videoId: this.videoId,
            playing: this.desiredPlaying,
            timeSec: this.desiredTimeSec,
            seq: this.seq,
        };
        for (const peerId of this.getPeerIds()) {
            this.sendSignal(peerId, signal);
        }
    }

    private destroyPlayer(): void {
        this.playerReady = false;
        if (this.player) {
            try {
                this.player.destroy();
            } catch {
                // Ignore player teardown errors.
            }
            this.player = null;
        }
        if (this.mountEl) {
            this.mountEl.replaceChildren();
        }
    }

    private clearSessionState(): void {
        this.loadGeneration += 1;
        this.stopHostInterval();
        this.destroyPlayer();
        this.localHosting = false;
        this.remotePresenterId = null;
        this.videoId = null;
        this.desiredPlaying = true;
        this.desiredTimeSec = 0;
        this.lastRemoteSeq = -1;
    }

    private updateCrystalThumbnail(videoId: string): void {
        if (!this.canvas) {
            this.canvas = document.createElement('canvas');
            this.canvas.width = 512;
            this.canvas.height = 288;
        }
        if (!this.texture) {
            const tex = new THREE.CanvasTexture(this.canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = false;
            this.texture = tex;
        }

        const ctx = this.canvas.getContext('2d');
        if (!ctx) return;

        // Draw immediate fallback card while thumbnail loads.
        const grad = ctx.createLinearGradient(0, 0, 512, 288);
        grad.addColorStop(0, '#132238');
        grad.addColorStop(1, '#1e3a5f');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 288);

        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.arc(256, 144, 34, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f4f1e8';
        ctx.beginPath();
        ctx.moveTo(246, 128);
        ctx.lineTo(246, 160);
        ctx.lineTo(274, 144);
        ctx.closePath();
        ctx.fill();
        this.texture.needsUpdate = true;

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            if (this.videoId !== videoId || !this.canvas || !this.texture) return;
            const c = this.canvas.getContext('2d');
            if (!c) return;
            // Crop 4:3 letterbox bars from hqdefault.jpg to fill 16:9 cleanly.
            const targetAspect = 16 / 9;
            const srcWidth = img.naturalWidth || 480;
            const srcHeight = img.naturalHeight || 360;
            const cropHeight = Math.min(srcHeight, srcWidth / targetAspect);
            const cropY = Math.max(0, (srcHeight - cropHeight) / 2);
            c.drawImage(img, 0, cropY, srcWidth, cropHeight, 0, 0, 512, 288);
            this.texture.needsUpdate = true;
        };
        img.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    }
}
