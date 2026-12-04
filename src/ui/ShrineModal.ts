import {
    formatCountdown,
    SHRINE_CATALOG,
    WOODS_FOG_CLEAR_BLESSING_ID,
    type ShrineCategory,
    type UnlockableItemSpec,
} from '../assets/palettes/cosmetics';

export interface ShrineModalCallbacks {
    readonly onPurchase: (item: UnlockableItemSpec) => boolean;
    readonly onClose: () => void;
    readonly onAscendMoon?: () => void;
}

export interface MoonShrineState {
    readonly moonLevel: 1 | 2;
    readonly offeredWisps: number;
    readonly requiredWisps: number;
    readonly isNight: boolean;
}

const EMPTY_COPY: Record<ShrineCategory, { title: string; detail: string }> = {
    appearance: {
        title: 'Cloaks, Hair & Keepsakes',
        detail: 'New seasonal dyes, hairstyles, and hats will be offered here soon. Current starter keepsakes stay free in Settings.',
    },
    instruments: {
        title: 'Coastal Instruments',
        detail: 'Melodic chimes and flutes unlockable with Sunmotes and Starlight will appear at this altar.',
    },
    blessings: {
        title: 'Shrine Blessings',
        detail: 'Temporary blessings for the island will appear at this altar.',
    },
};

export class ShrineModal {
    private readonly elModal = document.getElementById('shrine-modal');
    private readonly elSunmotes = document.getElementById('shrine-sunmotes');
    private readonly elStarlight = document.getElementById('shrine-starlight');
    private readonly elList = document.getElementById('shrine-list');
    private readonly tabBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#shrine-tabs button[data-shrine-tab]'),
    );
    private readonly callbacks: ShrineModalCallbacks;
    private activeTab: ShrineCategory = 'appearance';
    private sunmotes = 0;
    private starlight = 0;
    private unlockedItems: ReadonlySet<string> = new Set();
    private woodsFogClearRemainingMs = 0;
    private lastFogClearLabel = '';
    private moonState: MoonShrineState = {
        moonLevel: 1,
        offeredWisps: 0,
        requiredWisps: 12,
        isNight: false,
    };

    constructor(callbacks: ShrineModalCallbacks) {
        this.callbacks = callbacks;
        document.getElementById('btn-close-shrine')?.addEventListener('click', callbacks.onClose);

        for (const btn of this.tabBtns) {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.shrineTab as ShrineCategory | undefined;
                if (tab === 'appearance' || tab === 'instruments' || tab === 'blessings') {
                    this.activeTab = tab;
                    for (const b of this.tabBtns) {
                        b.classList.toggle('selected', b.dataset.shrineTab === tab);
                    }
                    this.render();
                }
            });
        }

        this.render();
    }

    public isOpen(): boolean {
        return this.elModal?.classList.contains('panel-visible') ?? false;
    }

    public setOpen(open: boolean): void {
        if (!this.elModal) return;
        this.elModal.classList.toggle('panel-visible', open);
        this.elModal.classList.toggle('panel-hidden', !open);
        if (open) this.render();
    }

    public syncBalances(
        sunmotes: number,
        starlight: number,
        unlockedItems?: ReadonlySet<string>,
    ): void {
        this.sunmotes = sunmotes;
        this.starlight = starlight;
        if (unlockedItems) this.unlockedItems = unlockedItems;
        if (this.elSunmotes) this.elSunmotes.textContent = String(sunmotes);
        if (this.elStarlight) this.elStarlight.textContent = String(starlight);
        if (this.isOpen()) this.render();
    }

    public syncFogClearRemaining(remainingMs: number): void {
        this.woodsFogClearRemainingMs = Math.max(0, remainingMs);
        const label =
            this.woodsFogClearRemainingMs > 0
                ? `Active · ${formatCountdown(this.woodsFogClearRemainingMs)}`
                : '';
        if (label === this.lastFogClearLabel) return;
        this.lastFogClearLabel = label;
        if (this.isOpen() && this.activeTab === 'blessings') {
            this.render();
        }
    }

    public syncMoonState(state: MoonShrineState): void {
        this.moonState = state;
        if (this.isOpen() && this.activeTab === 'blessings') {
            this.render();
        }
    }

    private buildMoonCard(): HTMLElement {
        const { moonLevel, offeredWisps, requiredWisps, isNight } = this.moonState;
        const card = document.createElement('div');
        card.className = 'rounded-xl p-3 border border-[#7cf7e4]/25 bg-[#7cf7e4]/8 space-y-2';

        const info = document.createElement('div');
        info.className = 'min-w-0';
        const levelLabel = moonLevel >= 2 ? 'Level 2' : 'Level 1';
        const pct = Math.max(0, Math.min(1, offeredWisps / Math.max(1, requiredWisps)));
        info.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <div class="text-xs font-medium text-[#eafffb]">The Moon · ${levelLabel}</div>
                <div class="text-[10px] uppercase tracking-[0.14em] text-[#7cf7e4]/85 tabular-nums">Moon Progress · ${offeredWisps} / ${requiredWisps}</div>
            </div>
            <div class="mt-1.5 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                <div class="h-full rounded-full bg-[#7cf7e4]/80" style="width:${Math.round(pct * 100)}%"></div>
            </div>
        `;
        card.appendChild(info);

        if (moonLevel >= 2) {
            const done = document.createElement('div');
            done.className = 'text-[11px] leading-snug text-[#9efcf0]/85';
            done.textContent = 'Lunar Tide Shift & Lunar Tidewalk awakened.';
            card.appendChild(done);
            return card;
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        if (offeredWisps < requiredWisps) {
            btn.className = 'hair-btn opacity-45 cursor-not-allowed w-full text-[11px]';
            btn.disabled = true;
            btn.textContent = 'Offer moon light at night';
        } else if (!isNight) {
            btn.className = 'hair-btn opacity-55 cursor-not-allowed w-full text-[11px]';
            btn.disabled = true;
            btn.textContent = 'Return at night to ascend the Moon';
        } else {
            btn.className = 'hair-btn selected w-full text-[11px]';
            btn.textContent = 'Ascend Moon (Level 2)';
            btn.addEventListener('click', () => this.callbacks.onAscendMoon?.());
        }
        card.appendChild(btn);
        return card;
    }

    private render(): void {
        if (!this.elList) return;
        const items = SHRINE_CATALOG.filter((i) => i.category === this.activeTab);
        if (items.length === 0) {
            const empty = EMPTY_COPY[this.activeTab];
            this.elList.innerHTML = `
                <div class="rounded-xl p-3.5 border border-white/10 bg-white/5 text-center space-y-1.5">
                    <div class="text-xs font-medium text-[#f8f5ee]">${empty.title}</div>
                    <div class="text-[11px] leading-relaxed text-white/60">${empty.detail}</div>
                    <div class="text-[10px] uppercase tracking-[0.16em] text-[#e9c983]/85 pt-1">Offerings Coming Soon</div>
                </div>
            `;
            if (this.activeTab === 'blessings') this.elList.appendChild(this.buildMoonCard());
            return;
        }
        this.elList.innerHTML = '';
        for (const item of items) {
            const isFogBlessing = item.id === WOODS_FOG_CLEAR_BLESSING_ID;
            const blessingActive = isFogBlessing && this.woodsFogClearRemainingMs > 0;
            const owned = !isFogBlessing && this.unlockedItems.has(item.id);
            const canAfford =
                this.sunmotes >= item.costSunmotes && this.starlight >= item.costStarlight;
            const costParts: string[] = [];
            if (item.costSunmotes > 0) costParts.push(`${item.costSunmotes} Sunmotes`);
            if (item.costStarlight > 0) costParts.push(`${item.costStarlight} Starlight`);

            const card = document.createElement('div');
            card.className =
                'rounded-xl p-3 border border-white/10 bg-white/5 flex items-center justify-between gap-2.5';

            const info = document.createElement('div');
            info.className = 'min-w-0';
            info.innerHTML = `
                <div class="text-xs font-medium text-[#f8f5ee]">${item.label}</div>
                <div class="text-[11px] text-white/60 leading-snug mt-0.5">${item.description}</div>
            `;
            card.appendChild(info);

            const btn = document.createElement('button');
            btn.type = 'button';
            if (owned) {
                btn.className = 'hair-btn opacity-55 cursor-default shrink-0';
                btn.disabled = true;
                btn.textContent = 'Owned';
            } else if (blessingActive) {
                btn.className = 'hair-btn opacity-75 cursor-default shrink-0 tabular-nums';
                btn.disabled = true;
                btn.textContent = `Active · ${formatCountdown(this.woodsFogClearRemainingMs)}`;
            } else if (canAfford) {
                btn.className = 'hair-btn selected shrink-0';
                btn.textContent = costParts.join(' · ');
                btn.addEventListener('click', () => {
                    if (this.callbacks.onPurchase(item)) {
                        this.render();
                    }
                });
            } else {
                btn.className = 'hair-btn opacity-45 cursor-not-allowed shrink-0';
                btn.disabled = true;
                btn.textContent = costParts.join(' · ');
            }
            card.appendChild(btn);

            this.elList.appendChild(card);
        }

        if (this.activeTab === 'blessings') {
            this.elList.appendChild(this.buildMoonCard());
        }
    }
}
