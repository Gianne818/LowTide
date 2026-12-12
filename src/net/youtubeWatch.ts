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
    setVolume(volume: number): void;
    mute(): void;
    unMute(): void;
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

export interface YouTubeSessionView {
    readonly ownerId: string;
    readonly isLocal: boolean;
    readonly videoId: string;
    readonly stageEl: HTMLDivElement;
    readonly texture: THREE.CanvasTexture | null;
}

interface InternalYouTubeSession {
    readonly ownerId: string;
    readonly isLocal: boolean;
    readonly stageEl: HTMLDivElement;
    player: YTPlayer | null;
    playerReady: boolean;
    videoId: string;
    desiredPlaying: boolean;
    desiredTimeSec: number;
    lastSyncAtMs: number;
    seq: number;
    lastRemoteSeq: number;
    suppressSyncUntilMs: number;
    loadGeneration: number;
    targetVolume: number;
    lastAppliedVolume: number;
    canvas: HTMLCanvasElement | null;
    texture: THREE.CanvasTexture | null;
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
 * Coordinates per-owner synchronized YouTube watch-along sessions over the room signal relay.
 * Each Scrying Glass owner has their own persistent iframe stage + CanvasTexture fallback so
 * multiple crystals can play simultaneously with proximity-based audio volume.
 */
export class YouTubeWatchManager {
    private readonly stageHostEl: HTMLElement | null;
    private readonly sendSignal: (toUserId: string, signal: YouTubeSignal) => void;
    private readonly getPeerIds: () => string[];

    private readonly sessions = new Map<string, InternalYouTubeSession>();
    private localOwnerId: string | null = null;
    private hostTimer: number | null = null;

    onStateChange?: () => void;
    onError?: (message: string) => void;

    constructor(
        stageHostEl: HTMLElement | null,
        sendSignal: (toUserId: string, signal: YouTubeSignal) => void,
        getPeerIds: () => string[],
    ) {
        this.stageHostEl = stageHostEl;
        this.sendSignal = sendSignal;
        this.getPeerIds = getPeerIds;
    }

    isActive(ownerId?: string): boolean {
        if (ownerId !== undefined) {
            return this.sessions.has(ownerId);
        }
        return this.sessions.size > 0;
    }

    isLocalHosting(): boolean {
        return this.localOwnerId !== null && this.sessions.has(this.localOwnerId);
    }

    getLocalOwnerId(): string | null {
        return this.isLocalHosting() ? this.localOwnerId : null;
    }

    getSession(ownerId: string): YouTubeSessionView | null {
        const s = this.sessions.get(ownerId);
        if (!s) return null;
        return {
            ownerId: s.ownerId,
            isLocal: s.isLocal,
            videoId: s.videoId,
            stageEl: s.stageEl,
            texture: s.texture,
        };
    }

    getAllSessions(): YouTubeSessionView[] {
        const out: YouTubeSessionView[] = [];
        for (const s of this.sessions.values()) {
            out.push({
                ownerId: s.ownerId,
                isLocal: s.isLocal,
                videoId: s.videoId,
                stageEl: s.stageEl,
                texture: s.texture,
            });
        }
        return out;
    }

    getTexture(ownerId: string): THREE.CanvasTexture | null {
        return this.sessions.get(ownerId)?.texture ?? null;
    }

    getStageEl(ownerId: string): HTMLDivElement | null {
        return this.sessions.get(ownerId)?.stageEl ?? null;
    }

    setSessionVolume(ownerId: string, volume01: number): void {
        const session = this.sessions.get(ownerId);
        if (!session) return;
        const clamped = Math.max(0, Math.min(1, volume01));
        const pct = Math.round(clamped * 100);
        session.targetVolume = pct;
        if (!session.player || !session.playerReady) return;
        const diff = Math.abs(pct - session.lastAppliedVolume);
        const atBoundary = (pct === 0 || pct === 100) && pct !== session.lastAppliedVolume;
        if (diff < 2 && !atBoundary) return;
        session.lastAppliedVolume = pct;
        try {
            if (pct <= 0) {
                session.player.setVolume(0);
                session.player.mute();
            } else {
                session.player.unMute();
                session.player.setVolume(pct);
            }
        } catch {
            // Ignore transient player API errors during teardown
        }
    }

    async startHosting(
        ownerId: string,
        rawInput: string,
        peerIds: Iterable<string>,
    ): Promise<boolean> {
        const parsed = parseYouTubeInput(rawInput);
        if (!parsed) {
            this.onError?.('Paste a valid YouTube link or 11-character video ID');
            return false;
        }

        // If local ownerId changed (e.g. signed in), migrate/clean previous local session
        if (this.localOwnerId && this.localOwnerId !== ownerId) {
            this.destroySession(this.localOwnerId);
        }

        let session = this.sessions.get(ownerId);
        const isNewSession = !session || !session.isLocal;
        if (session && !session.isLocal) {
            this.destroySession(ownerId);
            session = undefined;
        }
        if (!session) {
            session = this.createSession(ownerId, true, parsed.videoId);
            this.sessions.set(ownerId, session);
        } else {
            session.videoId = parsed.videoId;
        }

        this.localOwnerId = ownerId;
        session.desiredPlaying = true;
        session.desiredTimeSec = parsed.startSec;
        session.lastSyncAtMs = Date.now();
        session.seq += 1;

        this.updateCrystalThumbnail(session, parsed.videoId);
        this.startHostInterval();
        this.onStateChange?.();

        const loaded = await this.mountOrLoadVideo(session, parsed.videoId, parsed.startSec, true);
        if (!loaded) {
            if (isNewSession) {
                this.destroySession(ownerId);
                if (this.localOwnerId === ownerId) this.localOwnerId = null;
                this.stopHostInterval();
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
            seq: session.seq,
        };
        for (const peerId of peerIds) {
            this.sendSignal(peerId, signal);
        }
        return true;
    }

    stopWatching(peerIds?: Iterable<string>): void {
        const ownerId = this.localOwnerId;
        if (!ownerId || !this.sessions.has(ownerId)) return;

        if (peerIds) {
            for (const peerId of peerIds) {
                this.sendSignal(peerId, { channel: 'youtube', type: 'stop' });
            }
        }
        this.stopHostInterval();
        this.destroySession(ownerId);
        this.localOwnerId = null;
        this.onStateChange?.();
    }

    stopRemoteViewer(ownerId?: string): void {
        if (ownerId) {
            const s = this.sessions.get(ownerId);
            if (!s || s.isLocal) return;
            this.destroySession(ownerId);
            this.onStateChange?.();
            return;
        }
        let changed = false;
        for (const [id, s] of [...this.sessions.entries()]) {
            if (!s.isLocal) {
                this.destroySession(id);
                changed = true;
            }
        }
        if (changed) this.onStateChange?.();
    }

    connectLatePeer(peerId: string): void {
        if (!this.localOwnerId) return;
        const session = this.sessions.get(this.localOwnerId);
        if (!session || !session.isLocal) return;
        session.seq += 1;
        this.sendSignal(peerId, {
            channel: 'youtube',
            type: 'load',
            videoId: session.videoId,
            playing: session.desiredPlaying,
            timeSec: this.getEstimatedCurrentTime(session),
            seq: session.seq,
        });
    }

    handlePeerLeave(peerId: string): void {
        const s = this.sessions.get(peerId);
        if (s && !s.isLocal) {
            this.destroySession(peerId);
            this.onStateChange?.();
        }
    }

    async handleSignal(fromUserId: string, signal: YouTubeSignal): Promise<void> {
        if (signal.type === 'stop') {
            const existing = this.sessions.get(fromUserId);
            if (existing && !existing.isLocal) {
                this.destroySession(fromUserId);
                this.onStateChange?.();
            }
            return;
        }

        if (!signal.videoId || !YT_ID_RE.test(signal.videoId)) return;
        if (fromUserId === this.localOwnerId) return;

        const incomingSeq = typeof signal.seq === 'number' ? signal.seq : 0;
        let session = this.sessions.get(fromUserId);
        const isNewVideo = !session || session.videoId !== signal.videoId;

        if (!isNewVideo && session && signal.type === 'sync' && incomingSeq <= session.lastRemoteSeq) {
            return;
        }

        if (!session) {
            session = this.createSession(fromUserId, false, signal.videoId);
            this.sessions.set(fromUserId, session);
        }

        session.lastRemoteSeq = incomingSeq;
        session.desiredPlaying = signal.playing ?? true;
        session.desiredTimeSec = Math.max(0, signal.timeSec ?? 0);
        session.lastSyncAtMs = Date.now();

        if (isNewVideo) {
            session.videoId = signal.videoId;
            this.updateCrystalThumbnail(session, signal.videoId);
            this.onStateChange?.();
            await this.mountOrLoadVideo(
                session,
                signal.videoId,
                session.desiredTimeSec,
                session.desiredPlaying,
            );
            return;
        }

        this.applyRemotePlaybackState(session, session.desiredPlaying, session.desiredTimeSec);
    }

    resyncToHost(ownerId: string): void {
        const session = this.sessions.get(ownerId);
        if (!session || session.isLocal) return;
        this.applyRemotePlaybackState(
            session,
            session.desiredPlaying,
            this.getEstimatedCurrentTime(session),
        );
    }

    resetAll(): void {
        this.stopHostInterval();
        for (const id of [...this.sessions.keys()]) {
            this.destroySession(id);
        }
        this.localOwnerId = null;
        this.onStateChange?.();
    }

    dispose(): void {
        this.resetAll();
    }

    private createSession(
        ownerId: string,
        isLocal: boolean,
        videoId: string,
    ): InternalYouTubeSession {
        const stageEl = document.createElement('div');
        stageEl.className = 'fixed top-0 left-0 overflow-hidden bg-black hidden';
        stageEl.style.transformOrigin = '0 0';
        stageEl.style.willChange = 'transform';
        stageEl.dataset.scryOwner = ownerId;
        this.stageHostEl?.appendChild(stageEl);

        return {
            ownerId,
            isLocal,
            stageEl,
            player: null,
            playerReady: false,
            videoId,
            desiredPlaying: true,
            desiredTimeSec: 0,
            lastSyncAtMs: Date.now(),
            seq: 0,
            lastRemoteSeq: -1,
            suppressSyncUntilMs: 0,
            loadGeneration: 0,
            targetVolume: 100,
            lastAppliedVolume: -1,
            canvas: null,
            texture: null,
        };
    }

    private destroySession(ownerId: string): void {
        const session = this.sessions.get(ownerId);
        if (!session) return;
        session.loadGeneration += 1;
        session.playerReady = false;
        if (session.player) {
            try {
                session.player.destroy();
            } catch {
                // Ignore player teardown errors
            }
            session.player = null;
        }
        session.stageEl.remove();
        session.texture?.dispose();
        session.texture = null;
        session.canvas = null;
        this.sessions.delete(ownerId);
    }

    private getEstimatedCurrentTime(session: InternalYouTubeSession): number {
        if (session.isLocal && session.player && session.playerReady) {
            try {
                return Math.max(0, session.player.getCurrentTime());
            } catch {
                // Fall back to tracked timestamp.
            }
        }
        const elapsed = session.desiredPlaying ? (Date.now() - session.lastSyncAtMs) / 1000 : 0;
        return Math.max(0, session.desiredTimeSec + elapsed);
    }

    private async mountOrLoadVideo(
        session: InternalYouTubeSession,
        videoId: string,
        startSec: number,
        autoplay: boolean,
    ): Promise<boolean> {
        if (!this.stageHostEl) return false;
        const generation = ++session.loadGeneration;

        let YT: YTNamespace;
        try {
            YT = await loadYouTubeIframeApi();
        } catch {
            this.onError?.('Unable to load YouTube player');
            return false;
        }

        if (
            generation !== session.loadGeneration ||
            this.sessions.get(session.ownerId) !== session ||
            session.videoId !== videoId
        ) {
            return false;
        }

        if (session.player && session.playerReady) {
            session.suppressSyncUntilMs = Date.now() + 900;
            session.player.loadVideoById({ videoId, startSeconds: Math.floor(startSec) });
            if (!autoplay) {
                session.player.pauseVideo();
            }
            return true;
        }

        if (session.player) {
            try {
                session.player.destroy();
            } catch {
                // Ignore
            }
            session.player = null;
        }
        session.playerReady = false;
        session.stageEl.replaceChildren();

        const target = document.createElement('div');
        target.className = 'w-full h-full';
        session.stageEl.appendChild(target);

        session.player = new YT.Player(target, {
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
                    if (
                        generation !== session.loadGeneration ||
                        this.sessions.get(session.ownerId) !== session ||
                        session.videoId !== videoId
                    ) {
                        return;
                    }
                    session.playerReady = true;
                    session.lastAppliedVolume = -1;
                    this.setSessionVolume(session.ownerId, session.targetVolume / 100);
                    session.suppressSyncUntilMs = Date.now() + 900;
                    const targetTime = this.getEstimatedCurrentTime(session);
                    if (targetTime > 1) {
                        event.target.seekTo(targetTime, true);
                    }
                    if (session.desiredPlaying) {
                        event.target.playVideo();
                    } else {
                        event.target.pauseVideo();
                    }
                },
                onStateChange: (event) => {
                    if (!session.isLocal || !session.playerReady) return;
                    if (Date.now() < session.suppressSyncUntilMs) return;
                    const state = event.data;
                    // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
                    if (state === 1 || state === 2 || state === 0) {
                        session.desiredPlaying = state === 1;
                        session.desiredTimeSec = Math.max(0, event.target.getCurrentTime());
                        session.lastSyncAtMs = Date.now();
                        this.broadcastSync(session);
                    }
                },
                onError: () => {
                    this.onError?.('This YouTube video cannot be embedded');
                },
            },
        });
        return true;
    }

    private applyRemotePlaybackState(
        session: InternalYouTubeSession,
        playing: boolean,
        targetSec: number,
    ): void {
        if (!session.player || !session.playerReady) return;
        session.suppressSyncUntilMs = Date.now() + 900;
        try {
            const current = session.player.getCurrentTime();
            if (Math.abs(current - targetSec) > DRIFT_RESYNC_SEC) {
                session.player.seekTo(targetSec, true);
            }
            const state = session.player.getPlayerState();
            if (playing && state !== 1 && state !== 3) {
                session.player.playVideo();
            } else if (!playing && state === 1) {
                session.player.pauseVideo();
            }
        } catch {
            // Ignore transient player API errors during teardown.
        }
    }

    private startHostInterval(): void {
        this.stopHostInterval();
        this.hostTimer = window.setInterval(() => {
            if (!this.localOwnerId) return;
            const session = this.sessions.get(this.localOwnerId);
            if (!session || !session.isLocal || !session.player || !session.playerReady) return;
            try {
                const state = session.player.getPlayerState();
                const isPlaying = state === 1;
                session.desiredPlaying = isPlaying;
                session.desiredTimeSec = Math.max(0, session.player.getCurrentTime());
                session.lastSyncAtMs = Date.now();
                if (isPlaying) {
                    this.broadcastSync(session);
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

    private broadcastSync(session: InternalYouTubeSession): void {
        if (!session.isLocal) return;
        session.seq += 1;
        const signal: YouTubeSignal = {
            channel: 'youtube',
            type: 'sync',
            videoId: session.videoId,
            playing: session.desiredPlaying,
            timeSec: session.desiredTimeSec,
            seq: session.seq,
        };
        for (const peerId of this.getPeerIds()) {
            this.sendSignal(peerId, signal);
        }
    }

    private updateCrystalThumbnail(session: InternalYouTubeSession, videoId: string): void {
        if (!session.canvas) {
            session.canvas = document.createElement('canvas');
            session.canvas.width = 512;
            session.canvas.height = 288;
        }
        if (!session.texture) {
            const tex = new THREE.CanvasTexture(session.canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = false;
            session.texture = tex;
        }

        const ctx = session.canvas.getContext('2d');
        if (!ctx) return;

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
        session.texture.needsUpdate = true;

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            if (session.videoId !== videoId || !session.canvas || !session.texture) return;
            const c = session.canvas.getContext('2d');
            if (!c) return;
            const targetAspect = 16 / 9;
            const srcWidth = img.naturalWidth || 480;
            const srcHeight = img.naturalHeight || 360;
            const cropHeight = Math.min(srcHeight, srcWidth / targetAspect);
            const cropY = Math.max(0, (srcHeight - cropHeight) / 2);
            c.drawImage(img, 0, cropY, srcWidth, cropHeight, 0, 0, 512, 288);
            session.texture.needsUpdate = true;
        };
        img.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    }
}
