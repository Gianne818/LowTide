import * as THREE from 'three';

const RTC_CONFIG: RTCConfiguration = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
    ],
};

export interface ScreenSignal {
    readonly channel: 'screen';
    readonly type: 'offer' | 'answer' | 'ice' | 'stop';
    readonly sdp?: RTCSessionDescriptionInit;
    readonly candidate?: RTCIceCandidateInit;
}

export function isScreenSignal(signal: unknown): signal is ScreenSignal {
    if (!signal || typeof signal !== 'object') return false;
    const rec = signal as Record<string, unknown>;
    return (
        rec.channel === 'screen' &&
        (rec.type === 'offer' || rec.type === 'answer' || rec.type === 'ice' || rec.type === 'stop')
    );
}

/**
 * Coordinates one shared screen-cast stream over the existing room WebRTC relay
 * and exposes a single reusable VideoTexture for all ScryingCrystal props in a zone.
 */
export class ScreenShareManager {
    private localStream: MediaStream | null = null;
    private remoteStream: MediaStream | null = null;
    private remotePresenterId: string | null = null;
    private readonly peers = new Map<string, RTCPeerConnection>();
    private readonly video: HTMLVideoElement;
    private texture: THREE.VideoTexture | null = null;
    private readonly sendSignal: (toUserId: string, signal: ScreenSignal) => void;
    onStateChange?: () => void;

    constructor(sendSignal: (toUserId: string, signal: ScreenSignal) => void) {
        this.sendSignal = sendSignal;
        this.video = document.createElement('video');
        this.video.muted = true;
        this.video.playsInline = true;
        this.video.autoplay = true;
    }

    isCaptureSupported(): boolean {
        return typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
    }

    isLocalSharing(): boolean {
        return this.localStream !== null;
    }

    isActive(): boolean {
        return this.localStream !== null || this.remoteStream !== null;
    }

    getRemotePresenterId(): string | null {
        return this.remotePresenterId;
    }

    getActiveStream(): MediaStream | null {
        return this.localStream ?? this.remoteStream;
    }

    getTexture(): THREE.VideoTexture | null {
        return this.isActive() ? this.texture : null;
    }

    async startSharing(peerIds: Iterable<string>): Promise<boolean> {
        if (!this.isCaptureSupported()) return false;
        if (this.localStream) return true;

        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: { frameRate: { ideal: 24, max: 30 } },
                audio: false,
            });
            // Stop any active viewer session before publishing locally.
            this.clearRemoteViewer();
            this.localStream = stream;

            const [track] = stream.getVideoTracks();
            if (track) {
                track.onended = () => {
                    this.stopSharing(peerIds);
                };
            }

            this.attachVideoStream(stream);
            for (const peerId of peerIds) {
                await this.sendOfferToPeer(peerId);
            }
            this.onStateChange?.();
            return true;
        } catch {
            return false;
        }
    }

    stopSharing(peerIds?: Iterable<string>): void {
        if (!this.localStream) return;
        const targets = new Set<string>(this.peers.keys());
        if (peerIds) {
            for (const id of peerIds) targets.add(id);
        }
        for (const peerId of targets) {
            this.sendSignal(peerId, { channel: 'screen', type: 'stop' });
        }
        for (const track of this.localStream.getTracks()) {
            track.onended = null;
            track.stop();
        }
        this.localStream = null;
        this.closeAllPeers();
        this.detachVideoStream();
        this.onStateChange?.();
    }

    async connectLatePeer(peerId: string): Promise<void> {
        if (!this.localStream) return;
        await this.sendOfferToPeer(peerId);
    }

    handlePeerLeave(peerId: string): void {
        const pc = this.peers.get(peerId);
        if (pc) {
            pc.close();
            this.peers.delete(peerId);
        }
        if (this.remotePresenterId === peerId) {
            this.clearRemoteViewer();
            this.onStateChange?.();
        }
    }

    async handleSignal(fromUserId: string, signal: ScreenSignal): Promise<void> {
        if (signal.type === 'stop') {
            this.handlePeerLeave(fromUserId);
            return;
        }

        if (signal.type === 'offer' && signal.sdp) {
            // If another peer starts casting, replace the previous viewer connection cleanly.
            if (this.remotePresenterId && this.remotePresenterId !== fromUserId) {
                this.clearRemoteViewer();
            }
            const pc = this.ensurePeerConnection(fromUserId, false);
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            this.sendSignal(fromUserId, {
                channel: 'screen',
                type: 'answer',
                sdp: answer,
            });
            return;
        }

        const pc = this.peers.get(fromUserId);
        if (!pc) return;

        if (signal.type === 'answer' && signal.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        } else if (signal.type === 'ice' && signal.candidate) {
            try {
                await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } catch {
                // Ignore stale candidates if peer state transitioned.
            }
        }
    }

    resetAll(): void {
        this.stopSharing();
        this.clearRemoteViewer();
        this.closeAllPeers();
        this.onStateChange?.();
    }

    stopRemoteViewer(): void {
        if (!this.remotePresenterId && !this.remoteStream) return;
        this.clearRemoteViewer();
        this.onStateChange?.();
    }

    dispose(): void {
        this.resetAll();
        this.texture?.dispose();
        this.texture = null;
    }

    private ensurePeerConnection(peerId: string, asSender: boolean): RTCPeerConnection {
        const existing = this.peers.get(peerId);
        if (existing) {
            existing.close();
        }

        const pc = new RTCPeerConnection(RTC_CONFIG);
        this.peers.set(peerId, pc);

        pc.onicecandidate = (event) => {
            if (event.candidate) {
                this.sendSignal(peerId, {
                    channel: 'screen',
                    type: 'ice',
                    candidate: event.candidate.toJSON(),
                });
            }
        };

        pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
                this.handlePeerLeave(peerId);
            }
        };

        if (asSender && this.localStream) {
            for (const track of this.localStream.getTracks()) {
                pc.addTrack(track, this.localStream);
            }
        } else {
            pc.ontrack = (event) => {
                const stream = event.streams[0] ?? new MediaStream([event.track]);
                if (this.localStream) return;
                this.remotePresenterId = peerId;
                this.remoteStream = stream;
                this.attachVideoStream(stream);
                this.onStateChange?.();
            };
        }

        return pc;
    }

    private async sendOfferToPeer(peerId: string): Promise<void> {
        if (!this.localStream) return;
        const pc = this.ensurePeerConnection(peerId, true);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.sendSignal(peerId, {
            channel: 'screen',
            type: 'offer',
            sdp: offer,
        });
    }

    private attachVideoStream(stream: MediaStream): void {
        if (this.video.srcObject !== stream) {
            this.video.srcObject = stream;
        }
        void this.video.play().catch(() => {
            // Autoplay with muted=true succeeds cleanly; ignore transient AbortError on stream swap.
        });
        if (!this.texture) {
            const tex = new THREE.VideoTexture(this.video);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = false;
            this.texture = tex;
        }
    }

    private detachVideoStream(): void {
        if (!this.localStream && !this.remoteStream) {
            this.video.pause();
            this.video.srcObject = null;
        }
    }

    private clearRemoteViewer(): void {
        if (this.remotePresenterId) {
            const pc = this.peers.get(this.remotePresenterId);
            if (pc) {
                pc.close();
                this.peers.delete(this.remotePresenterId);
            }
        }
        this.remotePresenterId = null;
        this.remoteStream = null;
        this.detachVideoStream();
    }

    private closeAllPeers(): void {
        for (const pc of this.peers.values()) {
            pc.close();
        }
        this.peers.clear();
    }
}
