import {
    formatCountdown,
    DOUBLE_BENCH_ITEM_ID,
    PAPER_BOAT_ITEM_ID,
    SHRINE_CATALOG,
    STILL_MIRROR_BLESSING_ID,
    WOODS_FOG_CLEAR_BLESSING_ID,
    type InstrumentId,
    type ShrineCategory,
    type ShrineKind,
    type UnlockableItemSpec,
} from '../assets/palettes/cosmetics';
import { CURRENCY_MINI_ICONS, INSTRUMENT_ICONS, PROP_ICONS } from './lowtideIcons';

export interface ShrineModalCallbacks {
    readonly onPurchase: (item: UnlockableItemSpec) => boolean;
    readonly onClose: () => void;
    readonly onAscendMoon?: () => void;
}

export interface MoonShrineState {
    readonly moonLevel: 1 | 2 | 3 | 4;
    readonly offeredWisps: number;
    readonly requiredWisps: number;
    readonly lunarShardCollected: boolean;
    readonly isNight: boolean;
    readonly valleyBellReady?: boolean;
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
    private readonly elTitle = document.getElementById('shrine-modal-title');
    private readonly elSubtitle = document.getElementById('shrine-modal-subtitle');
    private readonly elSunmotes = document.getElementById('shrine-sunmotes');
    private readonly elStarlight = document.getElementById('shrine-starlight');
    private readonly elList = document.getElementById('shrine-list');
    private readonly tabBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#shrine-tabs button[data-shrine-tab]'),
    );
    private readonly callbacks: ShrineModalCallbacks;
    private shrineKind: ShrineKind = 'forest';
    private activeTab: ShrineCategory = 'appearance';
    private sunmotes = 0;
    private starlight = 0;
    private unlockedItems: ReadonlySet<string> = new Set();
    private paperBoatCount = 0;
    private woodsFogClearRemainingMs = 0;
    private stillMirrorRemainingMs = 0;
    private lastBlessingCountdownKey = '';
    private moonState: MoonShrineState = {
        moonLevel: 1,
        offeredWisps: 0,
        requiredWisps: 12,
        lunarShardCollected: false,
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

    public setShrineKind(kind: ShrineKind): void {
        this.shrineKind = kind;
        if (this.elTitle) {
            this.elTitle.textContent =
                kind === 'salt'
                    ? 'Salt Shrine'
                    : kind === 'valley'
                      ? 'Valley Shrine'
                      : 'Forest Shrine';
        }
        if (this.elSubtitle) {
            this.elSubtitle.textContent =
                kind === 'salt'
                    ? 'Offer crystalline light from the salt flats'
                    : kind === 'valley'
                      ? 'Offer wandering souls at the heart of the sunken valley'
                      : 'Offer light gathered along the shore';
        }
        this.render();
    }

    public syncBalances(
        sunmotes: number,
        starlight: number,
        unlockedItems?: ReadonlySet<string>,
        paperBoatCount?: number,
    ): void {
        this.sunmotes = sunmotes;
        this.starlight = starlight;
        if (unlockedItems) this.unlockedItems = unlockedItems;
        if (typeof paperBoatCount === 'number') this.paperBoatCount = Math.max(0, paperBoatCount);
        if (this.elSunmotes) this.elSunmotes.textContent = String(sunmotes);
        if (this.elStarlight) this.elStarlight.textContent = String(starlight);
        if (this.isOpen()) this.render();
    }

    public syncFogClearRemaining(remainingMs: number): void {
        this.woodsFogClearRemainingMs = Math.max(0, remainingMs);
        this.refreshBlessingCountdowns();
    }

    public syncStillMirrorRemaining(remainingMs: number): void {
        this.stillMirrorRemainingMs = Math.max(0, remainingMs);
        this.refreshBlessingCountdowns();
    }

    private refreshBlessingCountdowns(): void {
        const fogLabel =
            this.woodsFogClearRemainingMs > 0
                ? formatCountdown(this.woodsFogClearRemainingMs)
                : '';
        const mirrorLabel =
            this.stillMirrorRemainingMs > 0 ? formatCountdown(this.stillMirrorRemainingMs) : '';
        const key = `${fogLabel}|${mirrorLabel}`;
        if (key === this.lastBlessingCountdownKey) return;
        this.lastBlessingCountdownKey = key;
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
        const {
            moonLevel,
            offeredWisps,
            requiredWisps,
            lunarShardCollected,
            isNight,
        } = this.moonState;
        const card = document.createElement('div');
        card.className = 'rounded-xl p-3 border border-[#7cf7e4]/25 bg-[#7cf7e4]/8 space-y-2';

        const info = document.createElement('div');
        info.className = 'min-w-0';
        const levelLabel =
            moonLevel >= 4
                ? 'Level 4'
                : moonLevel === 3
                  ? 'Level 3'
                  : moonLevel === 2
                    ? 'Level 2'
                    : 'Level 1';
        const pct =
            moonLevel >= 4
                ? 1
                : Math.max(0, Math.min(1, offeredWisps / Math.max(1, requiredWisps)));
        const progressText =
            moonLevel >= 4 ? 'Deep Tide Sovereign' : `Moon Progress · ${offeredWisps} / ${requiredWisps}`;
        const shardRow =
            moonLevel === 2
                ? `<div class="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.14em] text-[#b6e8ff]/90 pt-1 tabular-nums"><span>Zenith Lunar Shard</span><span>${lunarShardCollected ? '1 / 1' : '0 / 1'}</span></div>`
                : '';
        info.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <div class="text-xs font-medium text-[#eafffb]">The Moon · ${levelLabel}</div>
                <div class="text-[10px] uppercase tracking-[0.14em] text-[#7cf7e4]/85 tabular-nums">${progressText}</div>
            </div>
            <div class="mt-1.5 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                <div class="h-full rounded-full bg-[#7cf7e4]/80" style="width:${Math.round(pct * 100)}%"></div>
            </div>
            ${shardRow}
        `;
        card.appendChild(info);

        if (moonLevel >= 4) {
            const done = document.createElement('div');
            done.className = 'text-[11px] leading-snug text-[#b6e8ff]/90';
            done.textContent = 'Deep Tide Shift, rapid Tidewalk & Extended Lunar Glide awakened.';
            card.appendChild(done);
            return card;
        }

        if (moonLevel === 3 && this.shrineKind !== 'valley') {
            const note = document.createElement('div');
            note.className = 'text-[11px] leading-snug text-[#b6e8ff]/85';
            note.textContent = 'Seek the Valley Shrine at the Heart of the Valley to awaken Moon Level 4.';
            card.appendChild(note);
            return card;
        }

        const ruleNote = document.createElement('div');
        ruleNote.className = 'text-[11px] leading-snug text-[#b6e8ff]/80';
        ruleNote.textContent =
            moonLevel === 3
                ? 'Offer 12 valley soul wisps at the Valley Shrine to awaken Level 4.'
                : 'Can only be upgraded when it is dark (dusk or night).';
        card.appendChild(ruleNote);

        const btn = document.createElement('button');
        btn.type = 'button';
        const readyWisps = offeredWisps >= requiredWisps;
        const readyShard = moonLevel === 1 || moonLevel === 3 || lunarShardCollected;
        const darkOk = moonLevel >= 3 || isNight;
        if (!readyWisps) {
            btn.className = 'hair-btn opacity-45 cursor-not-allowed w-full text-[11px]';
            btn.disabled = true;
            btn.textContent = 'Offer wisps at a Shrine';
        } else if (!readyShard) {
            btn.className = 'hair-btn opacity-45 cursor-not-allowed w-full text-[11px]';
            btn.disabled = true;
            btn.textContent = 'Claim Zenith Lunar Shard';
        } else if (!darkOk) {
            btn.className = 'hair-btn opacity-45 cursor-not-allowed w-full text-[11px]';
            btn.disabled = true;
            btn.textContent = 'Can only upgrade when it is dark';
        } else {
            btn.className = 'hair-btn selected w-full text-[11px]';
            btn.textContent =
                moonLevel === 3
                    ? 'Ascend Moon (Level 4)'
                    : moonLevel === 2
                      ? 'Ascend Moon (Level 3)'
                      : 'Ascend Moon (Level 2)';
            btn.addEventListener('click', () => this.callbacks.onAscendMoon?.());
        }
        card.appendChild(btn);
        return card;
    }

    private render(): void {
        if (!this.elList) return;
        const items = SHRINE_CATALOG.filter(
            (i) => i.category === this.activeTab && i.shrineKind === this.shrineKind,
        );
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
            const isStillMirror = item.id === STILL_MIRROR_BLESSING_ID;
            const isPaperBoat = item.id === PAPER_BOAT_ITEM_ID;
            const blessingRemainingMs = isFogBlessing
                ? this.woodsFogClearRemainingMs
                : isStillMirror
                  ? this.stillMirrorRemainingMs
                  : 0;
            const blessingActive = blessingRemainingMs > 0;
            const owned =
                !isFogBlessing && !isStillMirror && !isPaperBoat && this.unlockedItems.has(item.id);
            const canAfford =
                this.sunmotes >= item.costSunmotes && this.starlight >= item.costStarlight;
            const costHtmlParts: string[] = [];
            if (item.costSunmotes > 0) {
                costHtmlParts.push(
                    `<span class="inline-flex items-center gap-1 tabular-nums">${CURRENCY_MINI_ICONS.sunmote}<span>${item.costSunmotes}</span></span>`,
                );
            }
            if (item.costStarlight > 0) {
                costHtmlParts.push(
                    `<span class="inline-flex items-center gap-1 tabular-nums">${CURRENCY_MINI_ICONS.starlight}<span>${item.costStarlight}</span></span>`,
                );
            }
            const costHtml = costHtmlParts.join('<span class="opacity-40 mx-0.5">·</span>');

            const card = document.createElement('div');
            card.className =
                'rounded-xl p-3 border border-white/10 bg-white/5 flex items-center justify-between gap-2.5';

            const leftWrap = document.createElement('div');
            leftWrap.className = 'flex items-center gap-2.5 min-w-0';

            const iconHtml =
                item.id in INSTRUMENT_ICONS
                    ? INSTRUMENT_ICONS[item.id as InstrumentId]
                    : item.id === PAPER_BOAT_ITEM_ID
                      ? PROP_ICONS.paperBoat
                      : item.id === 'scryingCrystal'
                        ? PROP_ICONS.scryCrystal
                        : item.id === DOUBLE_BENCH_ITEM_ID
                          ? PROP_ICONS.doubleBench
                          : null;
            if (iconHtml) {
                const thumb = document.createElement('span');
                thumb.className =
                    'w-10 h-10 shrink-0 rounded-lg border border-white/10 bg-white/5 flex items-center justify-center p-1';
                thumb.innerHTML = iconHtml;
                leftWrap.appendChild(thumb);
            }

            const info = document.createElement('div');
            info.className = 'min-w-0';
            const ownedBadge = isPaperBoat
                ? `<span class="ml-1.5 text-[10px] uppercase tracking-[0.12em] text-[#89b8ff]/90 tabular-nums">&times;${this.paperBoatCount}</span>`
                : '';
            info.innerHTML = `
                <div class="text-xs font-medium text-[#f8f5ee]">${item.label}${ownedBadge}</div>
                <div class="text-[11px] text-white/60 leading-snug mt-0.5">${item.description}</div>
            `;
            leftWrap.appendChild(info);
            card.appendChild(leftWrap);

            const btn = document.createElement('button');
            btn.type = 'button';
            if (owned) {
                btn.className = 'hair-btn opacity-55 cursor-default shrink-0';
                btn.disabled = true;
                btn.textContent = 'Owned';
            } else if (blessingActive) {
                btn.className = 'hair-btn opacity-75 cursor-default shrink-0 tabular-nums';
                btn.disabled = true;
                btn.textContent = formatCountdown(blessingRemainingMs);
            } else if (canAfford) {
                btn.className = 'hair-btn selected shrink-0 inline-flex items-center gap-1';
                btn.innerHTML = costHtml;
                btn.addEventListener('click', () => {
                    if (this.callbacks.onPurchase(item)) {
                        this.render();
                    }
                });
            } else {
                btn.className = 'hair-btn opacity-45 cursor-not-allowed shrink-0 inline-flex items-center gap-1';
                btn.disabled = true;
                btn.innerHTML = costHtml;
            }
            card.appendChild(btn);

            this.elList.appendChild(card);
        }

        if (this.activeTab === 'blessings') {
            this.elList.appendChild(this.buildMoonCard());
        }
    }
}
