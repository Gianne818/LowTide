export type MultiplayerPhase = 'lobby' | 'inviting' | 'playing' | 'ended';
export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface MultiplayerPeer {
    readonly userId: string;
    readonly displayName: string;
    readonly cloakColor: string;
}

export interface MultiplayerHudSnapshot {
    readonly phase: MultiplayerPhase;
    readonly statusText: string;
    readonly scoreText: string;
    readonly peerName: string | null;
    readonly bannerTitle: string | null;
    readonly bannerSub: string | null;
    readonly canRematch: boolean;
    readonly isBotMatch: boolean;
    readonly actionLabel?: string | null;
    readonly secondaryActionLabel?: string | null;
}

export interface MultiplayerGameCallbacks {
    readonly getSelfUser: () => { userId: string | null; displayName: string; cloakColor: string };
    readonly sendPeerMsg: (toUserId: string, payload: Record<string, unknown>) => void;
    readonly onSnapshot: (snap: MultiplayerHudSnapshot) => void;
    readonly onMatchFinish: (score: number, won: boolean) => void;
}

export interface MultiplayerCanvasGame {
    setActive(next: boolean): void;
    resize(): void;
    startBotMatch(difficulty?: BotDifficulty): void;
    invitePeer(peer: MultiplayerPeer): void;
    acceptInvite(fromUserId: string, fromName: string, sessionId: string, peerCloakColor?: string): void;
    declineInvite(fromUserId: string, sessionId: string): void;
    leaveMatch(notifyPeer?: boolean): void;
    requestRematch(): void;
    handlePeerMsg(fromUserId: string, fromName: string, payload: Record<string, unknown>): void;
    handlePrimaryAction?(): void;
    handleSecondaryAction?(): void;
    dispose(): void;
}
