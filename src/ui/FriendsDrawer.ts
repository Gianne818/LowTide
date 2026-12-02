import { getFriendshipLevel } from '../assets/palettes/friendships';
import type { FriendSummary } from '../net/supabaseClient';

export interface FriendsDrawerCallbacks {
    readonly onSelectFriend: (friend: FriendSummary) => void;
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
    private readonly callbacks: FriendsDrawerCallbacks;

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
    }

    public isOpen(): boolean {
        return this.elModal?.classList.contains('panel-visible') ?? false;
    }

    public setOpen(open: boolean): void {
        if (!this.elModal) return;
        this.elModal.classList.toggle('panel-visible', open);
        this.elModal.classList.toggle('panel-hidden', !open);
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
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className =
                'w-full text-left rounded-xl p-3 border border-white/10 bg-white/5 hover:bg-white/12 transition cursor-pointer flex items-center justify-between gap-2';

            const left = document.createElement('div');
            left.className = 'min-w-0';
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
            left.append(title, sub);

            const right = document.createElement('span');
            right.className = 'text-[11px] text-[#e9c983] shrink-0';
            right.textContent = 'Open';

            btn.append(left, right);
            btn.addEventListener('click', () => this.callbacks.onSelectFriend(f));
            this.elList.appendChild(btn);
        }
    }
}
