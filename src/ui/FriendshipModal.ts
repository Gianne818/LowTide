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
    readonly onOfferMoonLink?: (targetUserId: string) => void;
    readonly onUnlinkMoon?: (targetUserId: string) => void;
    readonly isMoonLinkedWith?: (targetUserId: string) => boolean;
    readonly onInviteScry?: (targetUserId: string) => void;
    readonly ownsScryingCrystal?: () => boolean;
    readonly onSendChat: (targetUserId: string, text: string) => void;
    readonly onToggleVoice: (targetUserId: string) => Promise<void> | void;
    readonly onToggleMute: () => Promise<boolean> | boolean;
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
    private inAnyVoiceRoom = false;
    private voiceInvitePending = false;
    private incomingVoicePending = false;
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
            void Promise.resolve(callbacks.onToggleMute()).then((nextMuted) => {
                this.muted = nextMuted;
                this.syncVoiceUi();
            });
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
        inAnyVoiceRoom = false,
        voiceInvitePending = false,
        incomingVoicePending = false,
    ): void {
        this.targetUserId = userId;
        this.targetDisplayName = displayName || 'Wanderer';
        this.unlockedNodes = new Set(unlocked);
        this.sunmotes = sunmotes;
        this.starlight = starlight;
        this.voiceConnected = voiceConnected;
        this.inAnyVoiceRoom = inAnyVoiceRoom;
        this.voiceInvitePending = voiceInvitePending;
        this.incomingVoicePending = incomingVoicePending;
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

    public refresh(): void {
        if (this.isOpen()) this.render();
    }

    public syncVoiceState(
        userId: string,
        connected: boolean,
        muted: boolean,
        inAnyVoiceRoom = connected,
        voiceInvitePending = false,
        incomingVoicePending = false,
    ): void {
        if (this.targetUserId !== userId) return;
        this.voiceConnected = connected;
        this.inAnyVoiceRoom = inAnyVoiceRoom;
        this.voiceInvitePending = voiceInvitePending;
        this.incomingVoicePending = incomingVoicePending;
        this.muted = muted;
        this.syncVoiceUi();
    }

    public clearAllChats(): void {
        this.chatHistory.clear();
        if (this.isOpen() && this.targetUserId) {
            this.renderChatLog();
        }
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

    private makeCostMarkup(node: FriendshipNodeSpec): string {
        const parts: string[] = [];
        if (node.costSunmotes > 0) {
            parts.push(
                `<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 19,12 12,21 5,12" fill="#ffe14d"/></svg><span>${node.costSunmotes}</span>`,
            );
        }
        if (node.costStarlight > 0) {
            parts.push(
                `<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2Z" fill="#72a8ff"/></svg><span>${node.costStarlight}</span>`,
            );
        }
        return parts.join('<span class="opacity-45">·</span>');
    }

    private renderNodeAction(node: FriendshipNodeSpec, targetId: string): HTMLElement {
        const unlocked = this.unlockedNodes.has(node.id);
        const parentMissing = node.parentId !== null && !this.unlockedNodes.has(node.parentId);
        const canUnlock =
            this.busyNodeId === null &&
            canUnlockFriendshipNode(node.id, this.unlockedNodes, this.sunmotes, this.starlight);

        if (unlocked && node.kind === 'level') {
            const chip = document.createElement('span');
            chip.className = 'friend-status-chip is-done';
            chip.innerHTML =
                '<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg><span>Active</span>';
            return chip;
        }

        if (unlocked && node.kind === 'interaction') {
            const offering = this.callbacks.isOfferingEmote?.(targetId, node.id) ?? false;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `friend-btn cursor-pointer ${offering ? 'selected' : 'is-primary'}`;
            btn.textContent = offering ? 'Cancel' : `Offer ${node.label}`;
            btn.addEventListener('click', () => {
                if (offering) {
                    this.callbacks.onCancelEmote?.(targetId, node.id);
                } else {
                    this.callbacks.onSendEmote(targetId, node.id);
                }
                if (this.isOpen()) this.render();
            });
            return btn;
        }

        if (this.busyNodeId === node.id) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'friend-btn';
            btn.disabled = true;
            btn.textContent = 'Offering…';
            return btn;
        }

        if (parentMissing) {
            const parentLabel = FRIENDSHIP_NODES_BY_ID[node.parentId!]?.label ?? 'Previous tier';
            const chip = document.createElement('span');
            chip.className = 'friend-status-chip is-locked';
            chip.title = `Requires ${parentLabel}`;
            chip.innerHTML =
                '<svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
            return chip;
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `friend-btn tabular-nums ${canUnlock ? 'is-primary cursor-pointer' : ''}`;
        btn.innerHTML = this.makeCostMarkup(node);
        if (canUnlock) {
            btn.addEventListener('click', () => {
                this.busyNodeId = node.id;
                this.renderTree();
                void this.callbacks.onUnlockNode(targetId, node).finally(() => {
                    this.busyNodeId = null;
                    if (this.isOpen()) this.render();
                });
            });
        } else {
            btn.disabled = true;
        }
        return btn;
    }

    private renderTree(): void {
        if (!this.elTreeList || !this.targetUserId) return;
        const targetId = this.targetUserId;
        this.elTreeList.innerHTML = '';

        const levelNodes = FRIENDSHIP_TREE.filter((n) => n.kind === 'level');
        const ownsCrystal = this.callbacks.ownsScryingCrystal?.() ?? false;

        for (const levelNode of levelNodes) {
            const levelUnlocked = this.unlockedNodes.has(levelNode.id);
            const parentMissing =
                levelNode.parentId !== null && !this.unlockedNodes.has(levelNode.parentId);

            const card = document.createElement('div');
            card.className = `friend-tier ${parentMissing ? 'is-locked' : ''}`;

            const header = document.createElement('div');
            header.className = 'flex items-center justify-between gap-2.5';

            const info = document.createElement('div');
            info.className = 'min-w-0';
            info.innerHTML = `
                <div class="text-[12.5px] font-semibold tracking-[0.01em] text-[#fcfaf5]">${levelNode.label}</div>
                <div class="text-[11px] text-white/58 leading-snug mt-0.5">${levelNode.description}</div>
            `;
            header.appendChild(info);
            header.appendChild(this.renderNodeAction(levelNode, targetId));
            card.appendChild(header);

            const children = FRIENDSHIP_TREE.filter((n) => n.parentId === levelNode.id && n.kind === 'interaction');
            const hasLevel3Extras = levelNode.id === 'friend_scry' && levelUnlocked;

            if (children.length > 0 || hasLevel3Extras) {
                const branches = document.createElement('div');
                branches.className = 'friend-branches';

                for (const child of children) {
                    const bRow = document.createElement('div');
                    bRow.className = 'friend-branch-row';
                    const bInfo = document.createElement('div');
                    bInfo.className = 'min-w-0';
                    bInfo.innerHTML = `
                        <div class="text-[12px] font-medium text-[#f5f2eb]">${child.label}</div>
                        <div class="text-[10.5px] text-white/50 leading-snug">${child.description}</div>
                    `;
                    bRow.appendChild(bInfo);
                    bRow.appendChild(this.renderNodeAction(child, targetId));
                    branches.appendChild(bRow);
                }

                if (hasLevel3Extras) {
                    const linked = this.callbacks.isMoonLinkedWith?.(targetId) ?? false;
                    const offeringLink =
                        this.callbacks.isOfferingEmote?.(targetId, 'moon_link') ?? false;
                    const linkRow = document.createElement('div');
                    linkRow.className = 'friend-branch-row';
                    linkRow.innerHTML = `
                        <div class="min-w-0">
                            <div class="text-[12px] font-medium text-[#f5f2eb]">Moon Link</div>
                            <div class="text-[10.5px] text-white/50 leading-snug">Walk together — either player leads.</div>
                        </div>
                    `;
                    const linkBtn = document.createElement('button');
                    linkBtn.type = 'button';
                    linkBtn.className = `friend-btn cursor-pointer ${linked || offeringLink ? 'selected' : 'is-primary'}`;
                    linkBtn.textContent = linked
                        ? 'Unlink'
                        : offeringLink
                          ? 'Cancel'
                          : 'Offer Link';
                    linkBtn.addEventListener('click', () => {
                        if (linked) {
                            this.callbacks.onUnlinkMoon?.(targetId);
                        } else if (offeringLink) {
                            this.callbacks.onCancelEmote?.(targetId, 'moon_link');
                        } else {
                            this.callbacks.onOfferMoonLink?.(targetId);
                        }
                        if (this.isOpen()) this.render();
                    });
                    linkRow.appendChild(linkBtn);
                    branches.appendChild(linkRow);

                    const scryRow = document.createElement('div');
                    scryRow.className = 'friend-branch-row';
                    scryRow.innerHTML = `
                        <div class="min-w-0">
                            <div class="text-[12px] font-medium text-[#f5f2eb]">Scrying Watch-Along</div>
                            <div class="text-[10.5px] text-white/50 leading-snug">${
                                ownsCrystal
                                    ? 'Place your Scrying Glass, then invite Level 3 friends.'
                                    : 'Requires Scrying Crystal prop (Shrine · 20 Starlight).'
                            }</div>
                        </div>
                    `;
                    if (ownsCrystal) {
                        const scryBtn = document.createElement('button');
                        scryBtn.type = 'button';
                        scryBtn.className = 'friend-btn is-primary cursor-pointer';
                        scryBtn.textContent = 'Invite';
                        scryBtn.addEventListener('click', () => {
                            this.callbacks.onInviteScry?.(targetId);
                            if (this.isOpen()) this.render();
                        });
                        scryRow.appendChild(scryBtn);
                    } else {
                        const propChip = document.createElement('span');
                        propChip.className = 'friend-status-chip is-locked';
                        propChip.title = 'Purchase the Scrying Crystal at a Shrine (20 Starlight)';
                        propChip.textContent = 'No Prop';
                        scryRow.appendChild(propChip);
                    }
                    branches.appendChild(scryRow);
                }

                card.appendChild(branches);
            }

            this.elTreeList.appendChild(card);
        }
    }

    private renderInteractions(): void {
        if (!this.elActions || !this.elChatBox || !this.elVoiceRow || !this.targetUserId) {
            return;
        }
        const hasChat = this.unlockedNodes.has('friend_chat');
        const hasVoice = this.unlockedNodes.has('friend_voice');

        const anyVisible = hasChat || hasVoice;
        this.elActions.classList.toggle('hidden', !anyVisible);

        this.elVoiceRow.classList.toggle('hidden', !hasVoice);
        this.elChatBox.classList.toggle('hidden', !hasChat);
    }

    private syncVoiceUi(): void {
        if (!this.btnVoice || !this.btnMute) return;
        this.btnVoice.classList.toggle(
            'selected',
            this.voiceConnected || this.voiceInvitePending || this.incomingVoicePending,
        );
        if (this.voiceConnected) {
            this.btnVoice.textContent = 'Leave Voice Room';
        } else if (this.incomingVoicePending) {
            this.btnVoice.textContent = 'Accept Voice Chat';
        } else if (this.voiceInvitePending) {
            this.btnVoice.textContent = 'Cancel Voice Invite';
        } else if (this.inAnyVoiceRoom) {
            this.btnVoice.textContent = 'Invite to Voice Room';
        } else {
            this.btnVoice.textContent = 'Request Voice Chat';
        }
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
