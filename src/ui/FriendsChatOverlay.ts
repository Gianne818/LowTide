export interface FriendsChatMessage {
    readonly fromSelf: boolean;
    readonly senderName: string;
    readonly text: string;
}

export interface FriendsChatOverlayCallbacks {
    readonly onSendMessage: (text: string) => void;
    readonly onOpenChange?: (open: boolean) => void;
}

export class FriendsChatOverlay {
    private readonly btnToggle = document.getElementById('btn-friends-chat') as HTMLButtonElement | null;
    private readonly elUnread = document.getElementById('friends-chat-unread');
    private readonly elPopover = document.getElementById('friends-chat-popover');
    private readonly elSubtitle = document.getElementById('friends-chat-subtitle');
    private readonly elLog = document.getElementById('friends-chat-log');
    private readonly elForm = document.getElementById('friends-chat-form') as HTMLFormElement | null;
    private readonly elInput = document.getElementById('friends-chat-input') as HTMLInputElement | null;
    private readonly callbacks: FriendsChatOverlayCallbacks;
    private readonly messages: FriendsChatMessage[] = [];
    private available = false;

    constructor(callbacks: FriendsChatOverlayCallbacks) {
        this.callbacks = callbacks;
        this.btnToggle?.addEventListener('click', () => {
            this.setOpen(!this.isOpen());
            if (this.isOpen()) this.elInput?.focus();
        });
        document.getElementById('btn-close-friends-chat')?.addEventListener('click', () => {
            this.setOpen(false);
        });
        this.elForm?.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!this.elInput) return;
            const text = this.elInput.value.trim();
            if (!text) return;
            this.elInput.value = '';
            this.callbacks.onSendMessage(text);
        });
        this.renderLog();
    }

    public setAvailable(available: boolean, onlineFriendCount = 0): void {
        this.available = available;
        if (this.btnToggle) {
            this.btnToggle.classList.toggle('hidden', !available);
            this.btnToggle.classList.toggle('flex', available);
        }
        if (this.elSubtitle) {
            this.elSubtitle.textContent =
                onlineFriendCount > 0
                    ? `${onlineFriendCount} friend${onlineFriendCount === 1 ? '' : 's'} can see your chat`
                    : 'Only your friends in the room can see this';
        }
        if (!available && this.isOpen()) {
            this.setOpen(false);
        }
    }

    public isAvailable(): boolean {
        return this.available;
    }

    public isOpen(): boolean {
        return this.elPopover?.classList.contains('panel-visible') ?? false;
    }

    public setOpen(open: boolean): void {
        if (!this.elPopover) return;
        if (open && !this.available) return;
        this.elPopover.classList.toggle('panel-visible', open);
        this.elPopover.classList.toggle('panel-hidden', !open);
        this.btnToggle?.setAttribute('aria-expanded', String(open));
        if (open) {
            this.elUnread?.classList.add('hidden');
            this.renderLog();
        }
        this.callbacks.onOpenChange?.(open);
    }

    public focusInput(): void {
        if (!this.available) return;
        if (!this.isOpen()) this.setOpen(true);
        this.elInput?.focus();
    }

    public appendMessage(entry: FriendsChatMessage): void {
        this.messages.push(entry);
        if (this.messages.length > 50) this.messages.shift();
        if (!entry.fromSelf && !this.isOpen()) {
            this.elUnread?.classList.remove('hidden');
        }
        this.renderLog();
    }

    public clear(): void {
        this.messages.length = 0;
        this.elUnread?.classList.add('hidden');
        this.renderLog();
    }

    private renderLog(): void {
        if (!this.elLog) return;
        if (this.messages.length === 0) {
            this.elLog.innerHTML =
                '<div class="text-white/45 italic text-center py-2">Say hello to friends nearby</div>';
            return;
        }
        this.elLog.innerHTML = '';
        for (const msg of this.messages) {
            const line = document.createElement('div');
            line.className = msg.fromSelf ? 'text-right text-[#f8e7be]' : 'text-left text-[#f6f4ef]';
            const who = document.createElement('span');
            who.className = 'text-white/55 mr-1';
            who.textContent = `${msg.senderName}:`;
            const body = document.createElement('span');
            body.textContent = msg.text;
            line.append(who, body);
            this.elLog.appendChild(line);
        }
        this.elLog.scrollTop = this.elLog.scrollHeight;
    }
}

export interface CoopBannerCallbacks {
    readonly onAccept: () => void;
    readonly onDeclineOrCancel: () => void;
}

export class CoopBanner {
    private readonly elRoot = document.getElementById('coop-banner');
    private readonly elText = document.getElementById('coop-banner-text');
    private readonly btnAccept = document.getElementById('btn-coop-accept') as HTMLButtonElement | null;
    private readonly btnDecline = document.getElementById('btn-coop-decline') as HTMLButtonElement | null;

    constructor(callbacks: CoopBannerCallbacks) {
        this.elRoot?.addEventListener('pointerdown', (e) => e.stopPropagation());
        this.elRoot?.addEventListener('click', (e) => e.stopPropagation());
        this.btnAccept?.addEventListener('pointerdown', (e) => e.stopPropagation());
        this.btnAccept?.addEventListener('click', (e) => {
            e.stopPropagation();
            callbacks.onAccept();
        });
        this.btnDecline?.addEventListener('pointerdown', (e) => e.stopPropagation());
        this.btnDecline?.addEventListener('click', (e) => {
            e.stopPropagation();
            callbacks.onDeclineOrCancel();
        });
    }

    public showIncoming(senderName: string, actionLabel: string): void {
        if (!this.elRoot || !this.elText || !this.btnAccept || !this.btnDecline) return;
        this.elText.textContent = `${senderName} offers ${actionLabel}`;
        this.btnAccept.classList.remove('hidden');
        this.btnDecline.textContent = 'Decline';
        this.elRoot.classList.remove('hidden');
        this.elRoot.classList.add('flex');
    }

    public showWaiting(targetName: string, actionLabel: string): void {
        if (!this.elRoot || !this.elText || !this.btnAccept || !this.btnDecline) return;
        this.elText.textContent = `Offering ${actionLabel} to ${targetName}…`;
        this.btnAccept.classList.add('hidden');
        this.btnDecline.textContent = 'Cancel';
        this.elRoot.classList.remove('hidden');
        this.elRoot.classList.add('flex');
    }

    public hide(): void {
        if (!this.elRoot) return;
        this.elRoot.classList.add('hidden');
        this.elRoot.classList.remove('flex');
    }
}
