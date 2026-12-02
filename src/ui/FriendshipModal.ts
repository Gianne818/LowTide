import {
    canUnlockFriendshipNode,
    FRIENDSHIP_NODES_BY_ID,
    FRIENDSHIP_TREE,
    getFriendshipLevel,
    type FriendshipNodeSpec,
} from '../assets/palettes/friendships';

export interface FriendChatEntry {
    readonly fromSelf: boolean;
    readonly senderName: string;
    readonly text: string;
}

export interface FriendshipModalCallbacks {
    readonly onUnlockNode: (targetUserId: string, node: FriendshipNodeSpec) => Promise<boolean>;
    readonly onSendEmote: (targetUserId: string, emoteId: string) => void;
    readonly onCancelEmote?: (targetUserId: string, emoteId: string) => void;
    readonly isOfferingEmote?: (targetUserId: string, emoteId: string) => boolean;
    readonly onSendChat: (targetUserId: string, text: string) => void;
    readonly onToggleVoice: (targetUserId: string) => Promise<void> | void;
    readonly onToggleMute: () => boolean;
    readonly onClose: () => void;
}

export class FriendshipModal {
    private readonly elModal = document.getElementById('friendship-modal');
    private readonly elName = document.getElementById('friend-modal-name');
    private readonly elLevel = document.getElementById('friend-modal-level');
    private readonly elSunmotes = document.getElementById('friend-sunmotes');
    private readonly elStarlight = document.getElementById('friend-starlight');
    private readonly elTreeList = document.getElementById('friendship-tree-list');
    private readonly elActions = document.getElementById('friendship-actions');
    private readonly elEmoteRow = document.getElementById('friendship-emote-row');
    private readonly elVoiceRow = document.getElementById('friendship-voice-row');
    private readonly btnVoice = document.getElementById('btn-friend-voice') as HTMLButtonElement | null;
    private readonly btnMute = document.getElementById('btn-friend-mute') as HTMLButtonElement | null;
    private readonly elChatBox = document.getElementById('friendship-chat-box');
    private readonly elChatLog = document.getElementById('friendship-chat-log');
    private readonly elChatForm = document.getElementById('friendship-chat-form') as HTMLFormElement | null;
    private readonly elChatInput = document.getElementById('friendship-chat-input') as HTMLInputElement | null;

    private readonly callbacks: FriendshipModalCallbacks;
    private targetUserId: string | null = null;
    private targetDisplayName = 'Wanderer';
    private sunmotes = 0;
    private starlight = 0;
    private unlockedNodes = new Set<string>();
    private voiceConnected = false;
    private muted = false;
    private busyNodeId: string | null = null;
    private readonly chatHistory = new Map<string, FriendChatEntry[]>();

    constructor(callbacks: FriendshipModalCallbacks) {
        this.callbacks = callbacks;
        document.getElementById('btn-close-friendship')?.addEventListener('click', callbacks.onClose);

        this.btnVoice?.addEventListener('click', () => {
            if (!this.targetUserId) return;
            void callbacks.onToggleVoice(this.targetUserId);
        });

        this.btnMute?.addEventListener('click', () => {
            this.muted = callbacks.onToggleMute();
            this.syncVoiceUi();
        });

        this.elChatForm?.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!this.targetUserId || !this.elChatInput) return;
            const text = this.elChatInput.value.trim();
            if (!text) return;
            this.elChatInput.value = '';
            callbacks.onSendChat(this.targetUserId, text);
        });
    }

    public isOpen(): boolean {
        return this.elModal?.classList.contains('panel-visible') ?? false;
    }

    public getTargetUserId(): string | null {
        return this.targetUserId;
    }

    public openForPlayer(
        userId: string,
        displayName: string,
        unlocked: readonly string[],
        sunmotes: number,
        starlight: number,
        voiceConnected: boolean,
        muted: boolean,
    ): void {
        this.targetUserId = userId;
        this.targetDisplayName = displayName || 'Wanderer';
        this.unlockedNodes = new Set(unlocked);
        this.sunmotes = sunmotes;
        this.starlight = starlight;
        this.voiceConnected = voiceConnected;
        this.muted = muted;
        this.busyNodeId = null;

        this.setOpen(true);
        this.render();
    }

    public setOpen(open: boolean): void {
        if (!this.elModal) return;
        this.elModal.classList.toggle('panel-visible', open);
        this.elModal.classList.toggle('panel-hidden', !open);
        if (!open) this.targetUserId = null;
    }

    public syncBalances(sunmotes: number, starlight: number): void {
        this.sunmotes = sunmotes;
        this.starlight = starlight;
        if (this.elSunmotes) this.elSunmotes.textContent = String(sunmotes);
        if (this.elStarlight) this.elStarlight.textContent = String(starlight);
        if (this.isOpen()) this.renderTree();
    }

    public syncUnlocksFor(userId: string, unlocked: readonly string[]): void {
        if (this.targetUserId !== userId) return;
        this.unlockedNodes = new Set(unlocked);
        if (this.isOpen()) this.render();
    }

    public syncVoiceState(userId: string, connected: boolean, muted: boolean): void {
        if (this.targetUserId !== userId) return;
        this.voiceConnected = connected;
        this.muted = muted;
        this.syncVoiceUi();
    }

    public appendChat(userId: string, entry: FriendChatEntry): void {
        const list = this.chatHistory.get(userId) ?? [];
        list.push(entry);
        if (list.length > 40) list.shift();
        this.chatHistory.set(userId, list);
        if (this.isOpen() && this.targetUserId === userId) {
            this.renderChatLog();
        }
    }

    private render(): void {
        if (this.elName) this.elName.textContent = this.targetDisplayName;
        if (this.elSunmotes) this.elSunmotes.textContent = String(this.sunmotes);
        if (this.elStarlight) this.elStarlight.textContent = String(this.starlight);
        const lvl = getFriendshipLevel(this.unlockedNodes);
        if (this.elLevel) {
            this.elLevel.textContent = lvl > 0 ? `Friendship Level ${lvl}` : 'Not Friends Yet';
        }
        this.renderTree();
        this.renderInteractions();
        this.syncVoiceUi();
        this.renderChatLog();
    }

    private renderTree(): void {
        if (!this.elTreeList || !this.targetUserId) return;
        const targetId = this.targetUserId;
        this.elTreeList.innerHTML = '';

        for (const node of FRIENDSHIP_TREE) {
            const unlocked = this.unlockedNodes.has(node.id);
            const parentMissing = node.parentId !== null && !this.unlockedNodes.has(node.parentId);
            const canUnlock =
                this.busyNodeId === null &&
                canUnlockFriendshipNode(node.id, this.unlockedNodes, this.sunmotes, this.starlight);

            const costParts: string[] = [];
            if (node.costSunmotes > 0) costParts.push(`${node.costSunmotes} Sunmotes`);
            if (node.costStarlight > 0) costParts.push(`${node.costStarlight} Starlight`);

            const row = document.createElement('div');
            row.className = `rounded-xl p-2.5 border flex items-center justify-between gap-2 ${
                node.parentId ? 'ml-3 border-white/10 bg-white/5' : 'border-white/14 bg-white/8'
            }`;

            const info = document.createElement('div');
            info.className = 'min-w-0';
            info.innerHTML = `
                <div class="text-xs font-medium text-[#f8f5ee]">${node.label}</div>
                <div class="text-[11px] text-white/60 leading-snug mt-0.5">${node.description}</div>
            `;
            row.appendChild(info);

            const btn = document.createElement('button');
            btn.type = 'button';
            if (unlocked) {
                if (node.kind === 'interaction') {
                    const offering = this.callbacks.isOfferingEmote?.(targetId, node.id) ?? false;
                    btn.className = `hair-btn shrink-0 cursor-pointer ${offering ? '' : 'selected'}`;
                    btn.textContent = offering ? 'Cancel' : `Offer ${node.label}`;
                    btn.addEventListener('click', () => {
                        if (offering) {
                            this.callbacks.onCancelEmote?.(targetId, node.id);
                        } else {
                            this.callbacks.onSendEmote(targetId, node.id);
                        }
                        if (this.isOpen()) this.render();
                    });
                } else {
                    btn.className = 'hair-btn opacity-65 cursor-default shrink-0';
                    btn.disabled = true;
                    btn.textContent = 'Unlocked';
                }
            } else if (this.busyNodeId === node.id) {
                btn.className = 'hair-btn opacity-60 cursor-wait shrink-0';
                btn.disabled = true;
                btn.textContent = 'Unlocking…';
            } else if (parentMissing) {
                const parentLabel = FRIENDSHIP_NODES_BY_ID[node.parentId!]?.label ?? 'Previous';
                btn.className = 'hair-btn opacity-40 cursor-not-allowed shrink-0';
                btn.disabled = true;
                btn.title = `Requires ${parentLabel}`;
                btn.textContent = 'Locked';
            } else if (canUnlock) {
                btn.className = 'hair-btn selected shrink-0 cursor-pointer';
                btn.textContent = costParts.join(' · ');
                btn.addEventListener('click', () => {
                    this.busyNodeId = node.id;
                    this.renderTree();
                    void this.callbacks.onUnlockNode(targetId, node).finally(() => {
                        this.busyNodeId = null;
                        if (this.isOpen()) this.render();
                    });
                });
            } else {
                btn.className = 'hair-btn opacity-45 cursor-not-allowed shrink-0';
                btn.disabled = true;
                btn.textContent = costParts.join(' · ');
            }

            row.appendChild(btn);
            this.elTreeList.appendChild(row);
        }
    }

    private renderInteractions(): void {
        if (!this.elActions || !this.elEmoteRow || !this.elChatBox || !this.elVoiceRow || !this.targetUserId) {
            return;
        }
        const targetId = this.targetUserId;
        const hasChat = this.unlockedNodes.has('friend_chat');
        const hasVoice = this.unlockedNodes.has('friend_voice');
        const interactions = FRIENDSHIP_TREE.filter(
            (n) => n.kind === 'interaction' && this.unlockedNodes.has(n.id),
        );

        const anyVisible = hasChat || hasVoice || interactions.length > 0;
        this.elActions.classList.toggle('hidden', !anyVisible);

        this.elEmoteRow.innerHTML = '';
        for (const inter of interactions) {
            const offering = this.callbacks.isOfferingEmote?.(targetId, inter.id) ?? false;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `hair-btn cursor-pointer ${offering ? '' : 'selected'}`;
            btn.textContent = offering ? `Cancel ${inter.label}` : `Offer ${inter.label}`;
            btn.addEventListener('click', () => {
                if (offering) {
                    this.callbacks.onCancelEmote?.(targetId, inter.id);
                } else {
                    this.callbacks.onSendEmote(targetId, inter.id);
                }
                if (this.isOpen()) this.render();
            });
            this.elEmoteRow.appendChild(btn);
        }
        this.elEmoteRow.classList.toggle('hidden', interactions.length === 0);

        this.elVoiceRow.classList.toggle('hidden', !hasVoice);
        this.elChatBox.classList.toggle('hidden', !hasChat);
    }

    private syncVoiceUi(): void {
        if (!this.btnVoice || !this.btnMute) return;
        this.btnVoice.classList.toggle('selected', this.voiceConnected);
        this.btnVoice.textContent = this.voiceConnected ? 'Leave Voice Chat' : 'Start Voice Chat';
        this.btnMute.classList.toggle('hidden', !this.voiceConnected);
        this.btnMute.classList.toggle('selected', this.muted);
        this.btnMute.textContent = this.muted ? 'Unmute' : 'Mute';
    }

    private renderChatLog(): void {
        if (!this.elChatLog || !this.targetUserId) return;
        const entries = this.chatHistory.get(this.targetUserId) ?? [];
        if (entries.length === 0) {
            this.elChatLog.innerHTML =
                '<div class="text-white/45 italic text-center py-2">No messages yet</div>';
            return;
        }
        this.elChatLog.innerHTML = '';
        for (const msg of entries) {
            const line = document.createElement('div');
            line.className = msg.fromSelf ? 'text-right text-[#f8e7be]' : 'text-left text-[#f6f4ef]';
            const who = document.createElement('span');
            who.className = 'text-white/55 mr-1';
            who.textContent = `${msg.senderName}:`;
            const body = document.createElement('span');
            body.textContent = msg.text;
            line.append(who, body);
            this.elChatLog.appendChild(line);
        }
        this.elChatLog.scrollTop = this.elChatLog.scrollHeight;
    }
}
