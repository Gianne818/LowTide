import { getFriendshipLevel } from '../assets/palettes/friendships';
import type { FriendSummary } from '../net/supabaseClient';

export interface FriendsDrawerCallbacks {
    readonly onSelectFriend: (friend: FriendSummary) => void;
    readonly onSendMail: (friend: FriendSummary, subject: string, body: string) => Promise<boolean>;
    readonly onCopyInvite: () => void;
    readonly onJoinRoom: (roomId: string) => void;
    readonly onClose: () => void;
}

export class FriendsDrawer {
    private readonly elModal = document.getElementById('friends-modal');
    private readonly elRoomLabel = document.getElementById('friends-room-label');
    private readonly elList = document.getElementById('friends-list');
    private readonly elRoomForm = document.getElementById('friends-join-room-form') as HTMLFormElement | null;
    private readonly elRoomInput = document.getElementById('friends-room-input') as HTMLInputElement | null;
    private readonly elMailComposer = document.getElementById('friends-mail-composer');
    private readonly elMailRecipient = document.getElementById('friends-mail-recipient');
    private readonly elMailSubject = document.getElementById('friends-mail-subject') as HTMLInputElement | null;
    private readonly elMailBody = document.getElementById('friends-mail-body') as HTMLTextAreaElement | null;
    private readonly btnMailCancel = document.getElementById('btn-friends-mail-cancel') as HTMLButtonElement | null;
    private readonly btnMailSend = document.getElementById('btn-friends-mail-send') as HTMLButtonElement | null;
    private readonly callbacks: FriendsDrawerCallbacks;
    private mailTarget: FriendSummary | null = null;
    private sendingMail = false;

    constructor(callbacks: FriendsDrawerCallbacks) {
        this.callbacks = callbacks;
        document.getElementById('btn-close-friends')?.addEventListener('click', callbacks.onClose);
        document.getElementById('btn-copy-room-link')?.addEventListener('click', callbacks.onCopyInvite);
        this.elRoomForm?.addEventListener('submit', (e) => {
            e.preventDefault();
            const raw = this.elRoomInput?.value.trim() ?? '';
            if (!raw) return;
            callbacks.onJoinRoom(raw);
            if (this.elRoomInput) this.elRoomInput.value = '';
        });

        this.btnMailCancel?.addEventListener('click', () => {
            this.closeMailComposer();
        });

        this.btnMailSend?.addEventListener('click', () => {
            void this.submitMail();
        });
    }

    public isOpen(): boolean {
        return this.elModal?.classList.contains('panel-visible') ?? false;
    }

    public setOpen(open: boolean): void {
        if (!this.elModal) return;
        this.elModal.classList.toggle('panel-visible', open);
        this.elModal.classList.toggle('panel-hidden', !open);
        if (!open) this.closeMailComposer();
    }

    public closeMailComposer(): void {
        this.mailTarget = null;
        this.sendingMail = false;
        this.elMailComposer?.classList.add('hidden');
        if (this.elMailSubject) this.elMailSubject.value = '';
        if (this.elMailBody) this.elMailBody.value = '';
        if (this.btnMailSend) {
            this.btnMailSend.disabled = false;
            this.btnMailSend.textContent = 'Send Letter';
        }
    }

    private openMailComposer(friend: FriendSummary): void {
        this.mailTarget = friend;
        if (this.elMailRecipient) {
            this.elMailRecipient.textContent = `Letter to ${friend.displayName}`;
        }
        if (this.elMailSubject) this.elMailSubject.value = '';
        if (this.elMailBody) this.elMailBody.value = '';
        this.elMailComposer?.classList.remove('hidden');
        this.elMailSubject?.focus();
    }

    private async submitMail(): Promise<void> {
        if (!this.mailTarget || this.sendingMail) return;
        const subject = this.elMailSubject?.value.trim() ?? '';
        const body = this.elMailBody?.value.trim() ?? '';
        if (!subject || !body) return;
        this.sendingMail = true;
        if (this.btnMailSend) {
            this.btnMailSend.disabled = true;
            this.btnMailSend.textContent = 'Sending…';
        }
        try {
            const ok = await this.callbacks.onSendMail(this.mailTarget, subject, body);
            if (ok) {
                this.closeMailComposer();
            }
        } finally {
            this.sendingMail = false;
            if (this.btnMailSend) {
                this.btnMailSend.disabled = false;
                this.btnMailSend.textContent = 'Send Letter';
            }
        }
    }

    public render(
        roomId: string,
        friends: readonly FriendSummary[],
        onlineUserIds: ReadonlySet<string>,
        signedIn: boolean,
    ): void {
        if (this.elRoomLabel) {
            this.elRoomLabel.textContent = `Island Room: ${roomId}`;
        }
        if (!this.elList) return;
        this.elList.innerHTML = '';

        if (!signedIn) {
            this.closeMailComposer();
            this.elList.innerHTML =
                '<div class="rounded-xl p-3 border border-white/10 bg-white/5 text-xs text-white/60 text-center">Sign in to view your friends list.</div>';
            return;
        }
        if (friends.length === 0) {
            this.elList.innerHTML =
                '<div class="rounded-xl p-3 border border-white/10 bg-white/5 text-xs text-white/60 text-center">No friends yet. Tap or long-press another Wanderer to unlock Level 1.</div>';
            return;
        }

        for (const f of friends) {
            const online = onlineUserIds.has(f.userId);
            const lvl = getFriendshipLevel(new Set(f.unlockedNodes));
            const row = document.createElement('div');
            row.className =
                'w-full rounded-xl p-3 border border-white/10 bg-white/5 hover:bg-white/10 transition flex items-center justify-between gap-2';

            const infoBtn = document.createElement('button');
            infoBtn.type = 'button';
            infoBtn.className = 'min-w-0 flex-1 text-left cursor-pointer';

            const title = document.createElement('div');
            title.className = 'text-xs font-medium text-[#f8f5ee] flex items-center gap-1.5 truncate';
            const dot = document.createElement('span');
            dot.className = `w-2 h-2 rounded-full shrink-0 ${online ? 'bg-emerald-300 shadow-[0_0_6px_#6ee7b7]' : 'bg-white/25'}`;
            const nameSpan = document.createElement('span');
            nameSpan.className = 'truncate';
            nameSpan.textContent = f.displayName;
            title.append(dot, nameSpan);

            const sub = document.createElement('div');
            sub.className = 'text-[11px] text-white/55 mt-0.5';
            sub.textContent = `Level ${lvl}${f.friendCode ? ` · #${f.friendCode}` : ''}${online ? ' · Here' : ''}`;
            infoBtn.append(title, sub);
            infoBtn.addEventListener('click', () => this.callbacks.onSelectFriend(f));

            const actions = document.createElement('div');
            actions.className = 'flex items-center gap-1.5 shrink-0';

            const mailBtn = document.createElement('button');
            mailBtn.type = 'button';
            mailBtn.className = 'hair-btn cursor-pointer';
            mailBtn.textContent = 'Mail';
            mailBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openMailComposer(f);
            });

            const openBtn = document.createElement('button');
            openBtn.type = 'button';
            openBtn.className = 'text-[11px] text-[#e9c983] px-1.5 py-1 cursor-pointer';
            openBtn.textContent = 'Open';
            openBtn.addEventListener('click', () => this.callbacks.onSelectFriend(f));

            actions.append(mailBtn, openBtn);
            row.append(infoBtn, actions);
            this.elList.appendChild(row);
        }
    }
}
