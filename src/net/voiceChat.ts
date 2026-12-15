export interface VoiceSignal {
    readonly channel: 'voice';
    readonly kind: 'offer' | 'answer' | 'ice' | 'hangup';
    readonly sdp?: RTCSessionDescriptionInit;
    readonly candidate?: RTCIceCandidateInit;
}

export interface VoiceRoomMemberInfo {
    readonly userId: string;
    readonly displayName: string;
    readonly speaking: boolean;
    readonly connectionState: 'self' | 'connecting' | 'connected' | 'failed';
}

export interface VoiceChatCallbacks {
    readonly onSendSignal: (toUserId: string, signal: VoiceSignal) => void;
    readonly onRoomStateChange?: () => void;
    readonly onError?: (message: string) => void;
    readonly getTurnEndpointUrl?: () => string | null;
}

export function isVoiceSignal(signal: unknown): signal is VoiceSignal {
    if (!signal || typeof signal !== 'object') return false;
    const rec = signal as Record<string, unknown>;
    if (rec.channel !== undefined && rec.channel !== 'voice') return false;
    return (
        rec.kind === 'offer' ||
        rec.kind === 'answer' ||
        rec.kind === 'ice' ||
        rec.kind === 'hangup'
    );
}

function buildBaseIceServers(): RTCIceServer[] {
    const iceServers: RTCIceServer[] = [
        { urls: 'stun:stun.cloudflare.com:3478' },
        { urls: 'stun:stun.l.google.com:19302' },
    ];
    const turnUrlsRaw = (import.meta.env.VITE_TURN_URLS ?? '').trim();
    if (turnUrlsRaw) {
        const urls = turnUrlsRaw
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean);
        if (urls.length > 0) {
            const username = (import.meta.env.VITE_TURN_USERNAME ?? '').trim();
            const credential = (import.meta.env.VITE_TURN_CREDENTIAL ?? '').trim();
            iceServers.push({
                urls,
                ...(username ? { username } : {}),
                ...(credential ? { credential } : {}),
            });
        }
    }
    return iceServers;
}

function normalizeRemoteIceServers(raw: readonly RTCIceServer[]): {
    iceServers: RTCIceServer[];
    hasTurn: boolean;
} {
    const turnEntries: RTCIceServer[] = [];
    for (const entry of raw) {
        if (!entry || !entry.urls) continue;
        const urlList = (Array.isArray(entry.urls) ? entry.urls : [entry.urls])
            .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
            .map((u) => u.trim());
        const turnUrls = urlList.filter((u) => /^turns?:/i.test(u));
        if (turnUrls.length === 0) continue;

        // Drop port 80 TCP and UDP 443 which frequently stall/timeout in Firefox/Gecko & strict firewalls
        const preferred = turnUrls.filter(
            (u) => !/:80(\?|$)/i.test(u) && !/^turn:[^?]*:443\?transport=udp/i.test(u),
        );
        turnEntries.push({
            ...entry,
            urls: preferred.length > 0 ? preferred : turnUrls,
        });
    }

    if (turnEntries.length === 0) {
        const base = buildBaseIceServers();
        const hasEnvTurn = base.some((s) => {
            const list = Array.isArray(s.urls) ? s.urls : [s.urls];
            return list.some((u) => /^turns?:/i.test(u));
        });
        return { iceServers: base, hasTurn: hasEnvTurn };
    }

    // Compact, Firefox-friendly list: 1 STUN + cleaned TURN entry
    return {
        iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }, ...turnEntries],
        hasTurn: true,
    };
}

export type VoiceSensitivity = 'low' | 'medium' | 'high';

const VOICE_SENSITIVITY_RMS: Record<VoiceSensitivity, number> = {
    low: 0.024,
    medium: 0.012,
    high: 0.007,
};
const SPEAKING_HOLD_MS = 700;
const MAX_EARLY_ICE = 48;
const EARLY_SIGNAL_TTL_MS = 10_000;
const TURN_CACHE_TTL_MS = 10 * 60 * 1000;

interface VoicePeer {
    readonly pc: RTCPeerConnection;
    readonly audioEl: HTMLAudioElement;
    audioSender: RTCRtpSender | null;
    readonly pendingIce: RTCIceCandidateInit[];
    remoteDescSet: boolean;
    iceRestarted: boolean;
    state: 'connecting' | 'connected' | 'failed';
    source: MediaStreamAudioSourceNode | null;
    analyser: AnalyserNode | null;
    gainNode: GainNode | null;
}

interface EarlyOfferEntry {
    readonly sdp: RTCSessionDescriptionInit;
    readonly receivedAt: number;
}

export class VoiceChatManager {
    private readonly callbacks: VoiceChatCallbacks;
    private localStream: MediaStream | null = null;
    private audioCtx: AudioContext | null = null;
    private localSource: MediaStreamAudioSourceNode | null = null;
    private localAnalyser: AnalyserNode | null = null;
    private muted = false;
    private outputVolume = 1;
    private sensitivity: VoiceSensitivity = 'medium';
    private voiceRoomId: string | null = null;
    private selfUserId: string | null = null;
    private readonly roomMembers = new Map<string, string>();
    private readonly peers = new Map<string, VoicePeer>();
    private readonly earlyIce = new Map<string, RTCIceCandidateInit[]>();
    private readonly earlyOffers = new Map<string, EarlyOfferEntry>();
    private readonly speakingIds = new Set<string>();
    private readonly lastSpokeAt = new Map<string, number>();
    private meterTimer: number | null = null;
    private meterBuf: Uint8Array<ArrayBuffer> | null = null;
    private cachedRtcConfig: RTCConfiguration = { iceServers: buildBaseIceServers() };
    private hasTurnServers = Boolean((import.meta.env.VITE_TURN_URLS ?? '').trim());
    private turnFetchedAt = 0;
    private turnFetchInFlight: Promise<void> | null = null;
    private playbackUnlockBound = false;
    private natWarningShown = false;

    constructor(callbacks: VoiceChatCallbacks) {
        this.callbacks = callbacks;
    }

    public setOutputVolume(volume01: number): void {
        this.outputVolume = Math.max(0, Math.min(1, volume01));
        const now = this.audioCtx?.currentTime ?? 0;
        for (const peer of this.peers.values()) {
            if (peer.gainNode && this.audioCtx) {
                peer.gainNode.gain.setTargetAtTime(this.outputVolume, now, 0.02);
            } else {
                peer.audioEl.volume = this.outputVolume;
                peer.audioEl.muted = this.outputVolume <= 0.001;
            }
        }
    }

    public setSensitivity(level: VoiceSensitivity): void {
        this.sensitivity = level;
    }

    public hasActiveSpeaker(): boolean {
        return this.speakingIds.size > 0;
    }

    public isInVoiceRoom(): boolean {
        return Boolean(this.voiceRoomId && this.roomMembers.size > 0);
    }

    public getVoiceRoomId(): string | null {
        return this.voiceRoomId;
    }

    public isMember(userId: string): boolean {
        return this.roomMembers.has(userId);
    }

    public isMuted(): boolean {
        return this.muted;
    }

    public getMembers(): VoiceRoomMemberInfo[] {
        const out: VoiceRoomMemberInfo[] = [];
        for (const [userId, displayName] of this.roomMembers.entries()) {
            const isSelf = userId === this.selfUserId;
            const peer = this.peers.get(userId);
            out.push({
                userId,
                displayName,
                speaking: this.speakingIds.has(userId),
                connectionState: isSelf ? 'self' : (peer?.state ?? 'connecting'),
            });
        }
        return out;
    }

    public getConnectionSummary(): 'connecting' | 'connected' | 'failed' {
        let anyConnecting = false;
        let anyConnected = false;
        for (const peer of this.peers.values()) {
            if (peer.state === 'connected') anyConnected = true;
            else if (peer.state === 'connecting') anyConnecting = true;
        }
        if (anyConnected) return 'connected';
        if (anyConnecting || this.peers.size === 0) return 'connecting';
        return 'failed';
    }

    public async setMuted(muted: boolean): Promise<boolean> {
        if (muted) {
            this.muted = true;
            if (this.selfUserId) {
                this.speakingIds.delete(this.selfUserId);
            }
            for (const peer of this.peers.values()) {
                if (peer.audioSender) {
                    try {
                        await peer.audioSender.replaceTrack(null);
                    } catch {
                        // Ignore sender replacement errors on closing peers
                    }
                }
            }
            this.disconnectLocalAnalyser();
            this.stopMic();
            this.callbacks.onRoomStateChange?.();
            return true;
        }

        this.muted = false;
        const stream = await this.ensureMic();
        const audioTrack = stream?.getAudioTracks()[0] ?? null;
        if (!stream || !audioTrack) {
            this.muted = true;
            this.callbacks.onRoomStateChange?.();
            return true;
        }
        audioTrack.enabled = true;
        this.attachLocalAnalyser(stream);
        for (const peer of this.peers.values()) {
            if (peer.audioSender) {
                try {
                    await peer.audioSender.replaceTrack(audioTrack);
                } catch {
                    // Ignore sender replacement errors on closing peers
                }
            }
        }
        this.callbacks.onRoomStateChange?.();
        return false;
    }

    /**
     * Releases any pre-warmed microphone stream if the user is not currently
     * in an active voice room (e.g., invite cancelled, declined, or expired).
     */
    public releaseUnusedMic(): void {
        if (this.isInVoiceRoom()) return;
        this.disconnectLocalAnalyser();
        this.stopMic();
    }

    /**
     * Must be invoked inside a user gesture (click on Invite / Accept) so
     * browser mic permission and Web Audio / <audio> playback unlock cleanly.
     */
    public async prepareMic(): Promise<boolean> {
        this.unlockAudioContext();
        void this.refreshIceConfig();
        const stream = await this.ensureMic();
        return Boolean(stream);
    }

    private async refreshIceConfig(force = false): Promise<void> {
        const endpoint = this.callbacks.getTurnEndpointUrl?.();
        if (!endpoint) return;
        const now = Date.now();
        if (!force && now - this.turnFetchedAt < TURN_CACHE_TTL_MS) return;
        if (this.turnFetchInFlight) {
            await this.turnFetchInFlight;
            return;
        }
        this.turnFetchInFlight = (async () => {
            try {
                const res = await fetch(endpoint, { method: 'GET' });
                if (!res.ok) return;
                const data = (await res.json()) as { iceServers?: unknown };
                const extra = Array.isArray(data.iceServers)
                    ? (data.iceServers as RTCIceServer[])
                    : [];
                if (extra.length > 0) {
                    const normalized = normalizeRemoteIceServers(extra);
                    this.cachedRtcConfig = { iceServers: normalized.iceServers };
                    this.hasTurnServers = normalized.hasTurn;
                    this.turnFetchedAt = Date.now();
                }
            } catch {
                // Keep base STUN/env TURN servers on error
            } finally {
                this.turnFetchInFlight = null;
            }
        })();
        await this.turnFetchInFlight;
    }

    public async syncRoomMembers(
        selfUserId: string,
        voiceRoomId: string | null,
        members: readonly { userId: string; displayName: string }[],
    ): Promise<void> {
        if (!voiceRoomId || members.length === 0) {
            this.leaveRoom();
            return;
        }

        this.selfUserId = selfUserId;
        this.voiceRoomId = voiceRoomId;
        this.natWarningShown = false;
        this.roomMembers.clear();
        for (const m of members) {
            this.roomMembers.set(m.userId, m.displayName || 'Friend');
        }

        // Remove peers that are no longer in the room
        for (const peerId of Array.from(this.peers.keys())) {
            if (!this.roomMembers.has(peerId)) {
                this.closePeer(peerId);
            }
        }

        await this.refreshIceConfig();

        let stream: MediaStream | null = null;
        if (!this.muted) {
            stream = await this.ensureMic();
            if (!stream) {
                this.callbacks.onRoomStateChange?.();
                return;
            }
            this.attachLocalAnalyser(stream);
        } else {
            this.disconnectLocalAnalyser();
            this.stopMic();
        }
        this.startMeterLoop();

        const now = Date.now();
        for (const m of members) {
            if (m.userId === selfUserId) continue;

            // If an offer arrived right before voice_room_state, accept it now instead of dropping it
            const bufferedOffer = this.earlyOffers.get(m.userId);
            if (bufferedOffer && now - bufferedOffer.receivedAt < EARLY_SIGNAL_TTL_MS) {
                this.earlyOffers.delete(m.userId);
                await this.handleSignal(
                    m.userId,
                    { channel: 'voice', kind: 'offer', sdp: bufferedOffer.sdp },
                    true,
                );
                continue;
            }

            if (this.peers.has(m.userId)) continue;

            const peer = this.createPeer(m.userId, stream);
            // Deterministic offerer tie-break prevents simultaneous offer glare in mesh joins
            if (selfUserId < m.userId) {
                try {
                    const offer = await peer.pc.createOffer();
                    await peer.pc.setLocalDescription(offer);
                    console.info('[VoiceChat] sending offer to', m.userId.slice(0, 8), {
                        iceServers: this.cachedRtcConfig.iceServers?.length ?? 0,
                    });
                    this.callbacks.onSendSignal(m.userId, {
                        channel: 'voice',
                        kind: 'offer',
                        sdp: { type: offer.type, sdp: offer.sdp },
                    });
                } catch (err) {
                    console.warn('[VoiceChat] createOffer failed:', err);
                    this.closePeer(m.userId);
                }
            } else {
                console.info('[VoiceChat] waiting for offer from', m.userId.slice(0, 8), {
                    iceServers: this.cachedRtcConfig.iceServers?.length ?? 0,
                });
            }
        }

        this.callbacks.onRoomStateChange?.();
    }

    public leaveRoom(): void {
        const hadRoom =
            this.voiceRoomId !== null ||
            this.peers.size > 0 ||
            this.roomMembers.size > 0 ||
            this.localStream !== null;
        for (const id of Array.from(this.peers.keys())) {
            this.closePeer(id);
        }
        this.roomMembers.clear();
        this.earlyIce.clear();
        this.earlyOffers.clear();
        this.speakingIds.clear();
        this.voiceRoomId = null;
        this.muted = false;
        this.natWarningShown = false;
        this.stopMeterLoop();
        this.stopMic();
        if (this.audioCtx && this.audioCtx.state === 'running') {
            void this.audioCtx.suspend().catch(() => {});
        }
        if (hadRoom) {
            this.callbacks.onRoomStateChange?.();
        }
    }

    public async handleSignal(fromUserId: string, signal: unknown, allowed: boolean): Promise<void> {
        if (!isVoiceSignal(signal)) return;

        // Buffer early offer/ICE signals that race slightly ahead of voice_room_state
        if (!allowed) {
            if (signal.kind === 'offer' && signal.sdp) {
                this.earlyOffers.set(fromUserId, { sdp: signal.sdp, receivedAt: Date.now() });
            } else if (signal.kind === 'ice' && signal.candidate) {
                const q = this.earlyIce.get(fromUserId) ?? [];
                if (q.length < MAX_EARLY_ICE) {
                    q.push(signal.candidate);
                    this.earlyIce.set(fromUserId, q);
                }
            }
            return;
        }

        if (signal.kind === 'hangup') {
            this.closePeer(fromUserId);
            this.callbacks.onRoomStateChange?.();
            return;
        }

        if (signal.kind === 'ice' && signal.candidate) {
            const peer = this.peers.get(fromUserId);
            if (!peer || !peer.remoteDescSet) {
                const q = this.earlyIce.get(fromUserId) ?? [];
                if (q.length < MAX_EARLY_ICE) {
                    q.push(signal.candidate);
                    this.earlyIce.set(fromUserId, q);
                }
                return;
            }
            try {
                const candStr = signal.candidate.candidate ?? '';
                const candType = /\btyp (\w+)/.exec(candStr)?.[1] ?? 'unknown';
                const isMdns = candStr.includes('.local');
                console.info(
                    '[VoiceChat] recv ICE from',
                    fromUserId.slice(0, 8),
                    candType,
                    isMdns ? '(mDNS)' : '',
                );
                await peer.pc.addIceCandidate(signal.candidate);
            } catch (err) {
                console.warn('[VoiceChat] addIceCandidate failed:', err);
            }
            return;
        }

        if (signal.kind === 'offer' && signal.sdp) {
            console.info('[VoiceChat] recv offer from', fromUserId.slice(0, 8));
            await this.refreshIceConfig();
            let stream: MediaStream | null = null;
            if (!this.muted) {
                stream = await this.ensureMic();
                if (!stream) return;
                this.attachLocalAnalyser(stream);
            }
            let peer = this.peers.get(fromUserId);
            if (peer) {
                // If glare occurs despite tie-break, impolite peer (smaller ID) keeps its local offer
                if (
                    this.selfUserId &&
                    this.selfUserId < fromUserId &&
                    peer.pc.signalingState === 'have-local-offer'
                ) {
                    return;
                }
                if (
                    peer.pc.signalingState !== 'stable' ||
                    peer.pc.iceConnectionState === 'failed' ||
                    peer.pc.connectionState === 'failed'
                ) {
                    this.closePeer(fromUserId);
                    peer = undefined;
                }
            }
            if (!peer) {
                peer = this.createPeer(fromUserId, stream);
            }
            try {
                await peer.pc.setRemoteDescription(signal.sdp);
                peer.remoteDescSet = true;
                await this.drainIceCandidates(fromUserId, peer);
                const answer = await peer.pc.createAnswer();
                await peer.pc.setLocalDescription(answer);
                console.info('[VoiceChat] sending answer to', fromUserId.slice(0, 8));
                this.callbacks.onSendSignal(fromUserId, {
                    channel: 'voice',
                    kind: 'answer',
                    sdp: { type: answer.type, sdp: answer.sdp },
                });
            } catch (err) {
                console.warn('[VoiceChat] handle offer failed:', err);
                this.closePeer(fromUserId);
            }
            return;
        }

        if (signal.kind === 'answer' && signal.sdp) {
            const peer = this.peers.get(fromUserId);
            if (!peer || peer.pc.signalingState !== 'have-local-offer') return;
            try {
                console.info('[VoiceChat] recv answer from', fromUserId.slice(0, 8));
                await peer.pc.setRemoteDescription(signal.sdp);
                peer.remoteDescSet = true;
                await this.drainIceCandidates(fromUserId, peer);
            } catch (err) {
                console.warn('[VoiceChat] handle answer failed:', err);
                this.closePeer(fromUserId);
            }
        }
    }

    private async drainIceCandidates(peerUserId: string, peer: VoicePeer): Promise<void> {
        const early = this.earlyIce.get(peerUserId);
        if (early) {
            this.earlyIce.delete(peerUserId);
            for (const c of early) {
                try {
                    await peer.pc.addIceCandidate(c);
                } catch (err) {
                    console.warn('[VoiceChat] drain early ICE failed:', err);
                }
            }
        }
        while (peer.pendingIce.length > 0) {
            const c = peer.pendingIce.shift()!;
            try {
                await peer.pc.addIceCandidate(c);
            } catch (err) {
                console.warn('[VoiceChat] drain pending ICE failed:', err);
            }
        }
    }

    private unlockAudioContext(): void {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        if (!this.audioCtx) {
            try {
                this.audioCtx = new Ctx();
            } catch {
                return;
            }
        }
        if (this.audioCtx.state === 'suspended') {
            void this.audioCtx.resume().catch(() => {});
        }
    }

    private attachLocalAnalyser(stream: MediaStream): void {
        this.unlockAudioContext();
        if (!this.audioCtx || this.localAnalyser) return;
        try {
            this.localSource = this.audioCtx.createMediaStreamSource(stream);
            this.localAnalyser = this.audioCtx.createAnalyser();
            this.localAnalyser.fftSize = 256;
            this.localSource.connect(this.localAnalyser);
        } catch {
            this.localSource = null;
            this.localAnalyser = null;
        }
    }

    private attachRemoteAnalyser(peer: VoicePeer, stream: MediaStream): void {
        this.unlockAudioContext();
        if (!this.audioCtx) return;
        try {
            peer.source?.disconnect();
            peer.analyser?.disconnect();
            peer.gainNode?.disconnect();
            peer.source = this.audioCtx.createMediaStreamSource(stream);
            peer.analyser = this.audioCtx.createAnalyser();
            peer.analyser.fftSize = 256;
            peer.gainNode = this.audioCtx.createGain();
            peer.gainNode.gain.value = this.outputVolume;
            peer.source.connect(peer.analyser);
            peer.source.connect(peer.gainNode);
            peer.gainNode.connect(this.audioCtx.destination);
            // Mute <audio> element once Web Audio GainNode owns output (enables 0..100% volume on iOS Safari)
            peer.audioEl.muted = true;
        } catch {
            peer.source = null;
            peer.analyser = null;
            peer.gainNode = null;
            peer.audioEl.muted = this.outputVolume <= 0.001;
            peer.audioEl.volume = this.outputVolume;
        }
    }

    private startMeterLoop(): void {
        if (this.meterTimer !== null) return;
        this.meterTimer = window.setInterval(() => {
            if (!this.voiceRoomId) return;
            const now = performance.now();
            let changed = false;

            if (this.selfUserId) {
                const rawSpeaking =
                    !this.muted && this.localAnalyser ? this.isAnalyserSpeaking(this.localAnalyser) : false;
                if (rawSpeaking) this.lastSpokeAt.set(this.selfUserId, now);
                const last = this.lastSpokeAt.get(this.selfUserId) ?? -Infinity;
                const speakingNow = !this.muted && (rawSpeaking || now - last < SPEAKING_HOLD_MS);
                const had = this.speakingIds.has(this.selfUserId);
                if (speakingNow !== had) {
                    if (speakingNow) this.speakingIds.add(this.selfUserId);
                    else this.speakingIds.delete(this.selfUserId);
                    changed = true;
                }
            }

            for (const [peerId, peer] of this.peers.entries()) {
                const rawSpeaking = peer.analyser ? this.isAnalyserSpeaking(peer.analyser) : false;
                if (rawSpeaking) this.lastSpokeAt.set(peerId, now);
                const last = this.lastSpokeAt.get(peerId) ?? -Infinity;
                const speakingNow = rawSpeaking || now - last < SPEAKING_HOLD_MS;
                const had = this.speakingIds.has(peerId);
                if (speakingNow !== had) {
                    if (speakingNow) this.speakingIds.add(peerId);
                    else this.speakingIds.delete(peerId);
                    changed = true;
                }
            }

            if (changed) {
                this.callbacks.onRoomStateChange?.();
            }
        }, 80);
    }

    private disconnectLocalAnalyser(): void {
        try {
            this.localSource?.disconnect();
            this.localAnalyser?.disconnect();
        } catch {
            // Ignore disconnect errors
        }
        this.localSource = null;
        this.localAnalyser = null;
    }

    private stopMeterLoop(): void {
        if (this.meterTimer !== null) {
            window.clearInterval(this.meterTimer);
            this.meterTimer = null;
        }
        this.disconnectLocalAnalyser();
    }

    private isAnalyserSpeaking(analyser: AnalyserNode): boolean {
        if (!this.meterBuf || this.meterBuf.length !== analyser.fftSize) {
            this.meterBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
        }
        analyser.getByteTimeDomainData(this.meterBuf);
        let sumSq = 0;
        for (let i = 0; i < this.meterBuf.length; i++) {
            const norm = (this.meterBuf[i]! - 128) / 128;
            sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / this.meterBuf.length);
        return rms > VOICE_SENSITIVITY_RMS[this.sensitivity];
    }

    private async ensureMic(): Promise<MediaStream | null> {
        if (this.localStream) {
            const hasLive = this.localStream.getAudioTracks().some((t) => t.readyState === 'live');
            if (hasLive) return this.localStream;
            this.stopMic();
        }
        if (!navigator.mediaDevices?.getUserMedia) {
            this.callbacks.onError?.('Microphone is not supported in this browser.');
            return null;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
            });
            for (const track of stream.getAudioTracks()) {
                track.enabled = !this.muted;
            }
            this.localStream = stream;
            return stream;
        } catch {
            this.callbacks.onError?.('Microphone permission denied.');
            return null;
        }
    }

    private stopMic(): void {
        if (!this.localStream) return;
        for (const track of this.localStream.getTracks()) {
            track.stop();
        }
        this.localStream = null;
    }

    private bindPlaybackResumeGesture(): void {
        if (this.playbackUnlockBound) return;
        this.playbackUnlockBound = true;
        const resume = (): void => {
            this.playbackUnlockBound = false;
            this.unlockAudioContext();
            for (const peer of this.peers.values()) {
                void peer.audioEl.play().catch(() => {});
            }
        };
        window.addEventListener('pointerdown', resume, { once: true });
        window.addEventListener('keydown', resume, { once: true });
    }

    private createPeer(
        peerUserId: string,
        stream: MediaStream | null,
        opts: { relayOnly?: boolean; iceRestarted?: boolean } = {},
    ): VoicePeer {
        this.closePeer(peerUserId);

        const rtcConfig: RTCConfiguration =
            opts.relayOnly && this.hasTurnServers
                ? { ...this.cachedRtcConfig, iceTransportPolicy: 'relay' }
                : this.cachedRtcConfig;
        const pc = new RTCPeerConnection(rtcConfig);
        const audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        audioEl.setAttribute('playsinline', 'true');
        audioEl.volume = this.outputVolume;
        audioEl.style.display = 'none';
        document.body.appendChild(audioEl);

        let audioSender: RTCRtpSender | null = null;
        const audioTrack = stream?.getAudioTracks()[0] ?? null;
        if (stream && audioTrack) {
            audioSender = pc.addTrack(audioTrack, stream);
        } else {
            const transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
            audioSender = transceiver.sender;
        }

        const peer: VoicePeer = {
            pc,
            audioEl,
            audioSender,
            pendingIce: [],
            remoteDescSet: false,
            iceRestarted: Boolean(opts.iceRestarted),
            state: 'connecting',
            source: null,
            analyser: null,
            gainNode: null,
        };

        const tryPlayRemote = (): void => {
            void audioEl.play().catch(() => {
                this.bindPlaybackResumeGesture();
                this.callbacks.onError?.('Tap anywhere to enable voice playback');
            });
        };

        pc.ontrack = (ev) => {
            const remoteStream = ev.streams[0] ?? new MediaStream([ev.track]);
            audioEl.srcObject = remoteStream;
            tryPlayRemote();
            this.attachRemoteAnalyser(peer, remoteStream);
        };

        pc.onicecandidate = (ev) => {
            if (ev.candidate && ev.candidate.candidate) {
                const candType = /\btyp (\w+)/.exec(ev.candidate.candidate)?.[1] ?? 'unknown';
                const isMdns = ev.candidate.candidate.includes('.local');
                console.info(
                    '[VoiceChat] send ICE to',
                    peerUserId.slice(0, 8),
                    candType,
                    isMdns ? '(mDNS)' : '',
                );
                this.callbacks.onSendSignal(peerUserId, {
                    channel: 'voice',
                    kind: 'ice',
                    candidate: ev.candidate.toJSON(),
                });
            }
        };

        pc.onicecandidateerror = (ev) => {
            console.warn('[VoiceChat] ICE candidate error', peerUserId.slice(0, 8), {
                url: ev.url,
                code: ev.errorCode,
                text: ev.errorText,
            });
        };

        const handleConnectionCheck = (): void => {
            const conn = pc.connectionState;
            const ice = pc.iceConnectionState;
            console.info('[VoiceChat] peer state', peerUserId.slice(0, 8), { conn, ice });
            if (conn === 'connected' || ice === 'connected' || ice === 'completed') {
                peer.state = 'connected';
                tryPlayRemote();
                this.callbacks.onRoomStateChange?.();
                return;
            }
            if (conn === 'failed' || ice === 'failed') {
                // Attempt one automatic TURN-relay retry from the offerer with fresh credentials
                if (this.selfUserId && this.selfUserId < peerUserId && !peer.iceRestarted) {
                    peer.iceRestarted = true;
                    peer.state = 'connecting';
                    void (async () => {
                        try {
                            await this.refreshIceConfig(true);
                            const activeStream = this.muted ? null : this.localStream;
                            const relayPeer = this.createPeer(peerUserId, activeStream, {
                                relayOnly: this.hasTurnServers,
                                iceRestarted: true,
                            });
                            const offer = await relayPeer.pc.createOffer({ iceRestart: true });
                            await relayPeer.pc.setLocalDescription(offer);
                            console.info(
                                '[VoiceChat] sending TURN-relay retry offer to',
                                peerUserId.slice(0, 8),
                                { relayOnly: this.hasTurnServers },
                            );
                            this.callbacks.onSendSignal(peerUserId, {
                                channel: 'voice',
                                kind: 'offer',
                                sdp: { type: offer.type, sdp: offer.sdp },
                            });
                        } catch (err) {
                            console.warn('[VoiceChat] TURN-relay retry failed:', err);
                            const current = this.peers.get(peerUserId);
                            if (current) current.state = 'failed';
                            this.callbacks.onRoomStateChange?.();
                        }
                    })();
                    this.callbacks.onRoomStateChange?.();
                    return;
                }
                peer.state = 'failed';
                this.callbacks.onRoomStateChange?.();
                if (!this.natWarningShown) {
                    this.natWarningShown = true;
                    this.callbacks.onError?.(
                        'Voice audio blocked by network firewall/NAT — a TURN relay server is needed.',
                    );
                }
            }
        };

        pc.onconnectionstatechange = handleConnectionCheck;
        pc.oniceconnectionstatechange = handleConnectionCheck;

        this.peers.set(peerUserId, peer);
        return peer;
    }

    private closePeer(peerUserId: string): void {
        const existing = this.peers.get(peerUserId);
        if (!existing) return;
        this.speakingIds.delete(peerUserId);
        this.lastSpokeAt.delete(peerUserId);
        try {
            existing.source?.disconnect();
            existing.analyser?.disconnect();
            existing.gainNode?.disconnect();
        } catch {
            // Ignore
        }
        existing.pc.close();
        existing.audioEl.srcObject = null;
        existing.audioEl.remove();
        this.peers.delete(peerUserId);
    }
}
