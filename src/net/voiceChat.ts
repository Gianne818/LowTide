export interface VoiceChatCallbacks {
    readonly onSendSignal: (toUserId: string, signal: unknown) => void;
    readonly onPeerStateChange?: (peerUserId: string, connected: boolean) => void;
    readonly onError?: (message: string) => void;
}

const RTC_CONFIG: RTCConfiguration = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
    ],
};

interface VoicePeer {
    readonly pc: RTCPeerConnection;
    readonly audioEl: HTMLAudioElement;
}

export class VoiceChatManager {
    private readonly callbacks: VoiceChatCallbacks;
    private localStream: MediaStream | null = null;
    private muted = false;
    private readonly peers = new Map<string, VoicePeer>();

    constructor(callbacks: VoiceChatCallbacks) {
        this.callbacks = callbacks;
    }

    public isPeerConnected(peerUserId: string): boolean {
        const p = this.peers.get(peerUserId);
        return Boolean(p && p.pc.connectionState !== 'closed' && p.pc.connectionState !== 'failed');
    }

    public isMuted(): boolean {
        return this.muted;
    }

    public setMuted(muted: boolean): boolean {
        this.muted = muted;
        if (this.localStream) {
            for (const track of this.localStream.getAudioTracks()) {
                track.enabled = !muted;
            }
        }
        return this.muted;
    }

    public async startCall(peerUserId: string): Promise<boolean> {
        const stream = await this.ensureMic();
        if (!stream) return false;
        const peer = this.createPeer(peerUserId, stream);
        const offer = await peer.pc.createOffer();
        await peer.pc.setLocalDescription(offer);
        this.callbacks.onSendSignal(peerUserId, { kind: 'offer', sdp: offer });
        return true;
    }

    public endCall(peerUserId: string): void {
        const existing = this.peers.get(peerUserId);
        if (!existing) return;
        existing.pc.close();
        existing.audioEl.srcObject = null;
        existing.audioEl.remove();
        this.peers.delete(peerUserId);
        this.callbacks.onPeerStateChange?.(peerUserId, false);
        if (this.peers.size === 0) {
            this.stopMic();
        }
    }

    public endAll(): void {
        for (const id of Array.from(this.peers.keys())) {
            this.endCall(id);
        }
        this.stopMic();
    }

    public async handleSignal(fromUserId: string, signal: unknown, allowed: boolean): Promise<void> {
        if (!allowed || !signal || typeof signal !== 'object') return;
        const payload = signal as {
            kind?: string;
            sdp?: RTCSessionDescriptionInit;
            candidate?: RTCIceCandidateInit;
        };

        if (payload.kind === 'hangup') {
            this.endCall(fromUserId);
            return;
        }

        if (payload.kind === 'offer' && payload.sdp) {
            const stream = await this.ensureMic();
            if (!stream) return;
            const peer = this.createPeer(fromUserId, stream);
            await peer.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            const answer = await peer.pc.createAnswer();
            await peer.pc.setLocalDescription(answer);
            this.callbacks.onSendSignal(fromUserId, { kind: 'answer', sdp: answer });
            return;
        }

        const peer = this.peers.get(fromUserId);
        if (!peer) return;

        if (payload.kind === 'answer' && payload.sdp) {
            await peer.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        } else if (payload.kind === 'ice' && payload.candidate) {
            try {
                await peer.pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
            } catch {
                // Ignore late ICE candidates
            }
        }
    }

    private async ensureMic(): Promise<MediaStream | null> {
        if (this.localStream) return this.localStream;
        if (!navigator.mediaDevices?.getUserMedia) {
            this.callbacks.onError?.('Microphone is not supported in this browser.');
            return null;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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

    private createPeer(peerUserId: string, stream: MediaStream): VoicePeer {
        const existing = this.peers.get(peerUserId);
        if (existing) {
            existing.pc.close();
            existing.audioEl.remove();
        }

        const pc = new RTCPeerConnection(RTC_CONFIG);
        const audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        audioEl.style.display = 'none';
        document.body.appendChild(audioEl);

        for (const track of stream.getTracks()) {
            pc.addTrack(track, stream);
        }

        pc.ontrack = (ev) => {
            if (ev.streams[0]) {
                audioEl.srcObject = ev.streams[0];
                void audioEl.play().catch(() => {});
            }
        };

        pc.onicecandidate = (ev) => {
            if (ev.candidate) {
                this.callbacks.onSendSignal(peerUserId, { kind: 'ice', candidate: ev.candidate });
            }
        };

        pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'connected') {
                this.callbacks.onPeerStateChange?.(peerUserId, true);
            } else if (
                pc.connectionState === 'failed' ||
                pc.connectionState === 'closed' ||
                pc.connectionState === 'disconnected'
            ) {
                this.callbacks.onPeerStateChange?.(peerUserId, false);
            }
        };

        const peer: VoicePeer = { pc, audioEl };
        this.peers.set(peerUserId, peer);
        this.callbacks.onPeerStateChange?.(peerUserId, true);
        return peer;
    }
}
