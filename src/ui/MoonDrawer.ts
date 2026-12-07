import type { MoonAbilityKind } from '../entities/MoonGuideWisp';

const ABILITY_LABELS: Record<MoonAbilityKind, string> = {
    tide: 'Tide Shift',
    tidewalk: 'Tidewalk',
    glide: 'Lunar Glide',
};

export interface MoonDrawerCallbacks {
    readonly onClose: () => void;
    readonly onSummonGuide: () => void;
    readonly onTideShift: () => void;
    readonly onTidewalk: () => void;
    readonly onLunarGlide: () => void;
    readonly onResetCooldown: (ability: MoonAbilityKind, kind: 'sunmotes' | 'starlight') => void;
}

export interface MoonDrawerView {
    readonly moonLevel: 1 | 2 | 3 | 4;
    readonly waterWalkStatus: string;
    readonly carriedWisps: number;
    readonly offeredWisps: number;
    readonly requiredWisps: number;
    readonly lunarShardCollected: boolean;
    readonly valleyReady?: boolean;
    readonly isNight: boolean;
    readonly canGuide: boolean;
    readonly guideCostStarlight?: number;
    readonly tideLabel: string;
    readonly tideDisabled: boolean;
    readonly walkLabel: string;
    readonly walkDisabled: boolean;
    readonly walkActive: boolean;
    readonly glideLabel: string;
    readonly glideDisabled: boolean;
    readonly glideActive: boolean;
    readonly cooldownAbilities: readonly MoonAbilityKind[];
    readonly canResetSunmotes: boolean;
    readonly canResetStarlight: boolean;
}

export class MoonDrawer {
    private readonly elModal = document.getElementById('moon-modal');
    private readonly elSubtitle = document.getElementById('moon-menu-subtitle');
    private readonly elBlessing = document.getElementById('moon-menu-blessing');
    private readonly elCarried = document.getElementById('moon-menu-carried');
    private readonly elShardRow = document.getElementById('moon-menu-shard-row');
    private readonly elShard = document.getElementById('moon-menu-shard');
    private readonly elOffered = document.getElementById('moon-menu-offered');
    private readonly elProgress = document.getElementById('moon-menu-progress');
    private readonly elHint = document.getElementById('moon-menu-hint');
    private readonly elGuideBtn = document.getElementById('moon-menu-guide') as HTMLButtonElement | null;
    private readonly elTideBtn = document.getElementById('moon-menu-tide') as HTMLButtonElement | null;
    private readonly elTideLabel = document.getElementById('moon-menu-tide-label');
    private readonly elWalkBtn = document.getElementById('moon-menu-waterwalk') as HTMLButtonElement | null;
    private readonly elWalkLabel = document.getElementById('moon-menu-waterwalk-label');
    private readonly elGlideBtn = document.getElementById('moon-menu-glide') as HTMLButtonElement | null;
    private readonly elGlideLabel = document.getElementById('moon-menu-glide-label');
    private readonly elRechargeWrap = document.getElementById('moon-menu-recharge');
    private readonly elRechargeTitle = document.getElementById('moon-menu-recharge-title');
    private readonly elRechargeTargets = document.getElementById('moon-menu-recharge-targets');
    private readonly elResetSunmotesBtn = document.getElementById(
        'moon-menu-reset-sunmotes',
    ) as HTMLButtonElement | null;
    private readonly elResetStarlightBtn = document.getElementById(
        'moon-menu-reset-starlight',
    ) as HTMLButtonElement | null;
    private selectedResetAbility: MoonAbilityKind | null = null;
    private lastRechargeKey = '';

    constructor(callbacks: MoonDrawerCallbacks) {
        document.getElementById('btn-close-moon')?.addEventListener('click', callbacks.onClose);
        this.elGuideBtn?.addEventListener('click', () => {
            callbacks.onSummonGuide();
            callbacks.onClose();
        });
        this.elTideBtn?.addEventListener('click', callbacks.onTideShift);
        this.elWalkBtn?.addEventListener('click', callbacks.onTidewalk);
        this.elGlideBtn?.addEventListener('click', callbacks.onLunarGlide);
        this.elRechargeTargets?.addEventListener('click', (e) => {
            const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-reset-ability]');
            const ability = btn?.dataset.resetAbility as MoonAbilityKind | undefined;
            if (!ability) return;
            this.selectedResetAbility = ability;
            this.syncRechargeSelection();
        });
        this.elResetSunmotesBtn?.addEventListener('click', () => {
            if (!this.selectedResetAbility) return;
            callbacks.onResetCooldown(this.selectedResetAbility, 'sunmotes');
            callbacks.onClose();
        });
        this.elResetStarlightBtn?.addEventListener('click', () => {
            if (!this.selectedResetAbility) return;
            callbacks.onResetCooldown(this.selectedResetAbility, 'starlight');
            callbacks.onClose();
        });
    }

    private syncRechargeSelection(): void {
        if (this.elRechargeTitle && this.selectedResetAbility) {
            this.elRechargeTitle.textContent = `Reset ${ABILITY_LABELS[this.selectedResetAbility]}`;
        }
        if (!this.elRechargeTargets) return;
        const buttons = this.elRechargeTargets.querySelectorAll<HTMLButtonElement>('[data-reset-ability]');
        for (const b of buttons) {
            const active = b.dataset.resetAbility === this.selectedResetAbility;
            b.classList.toggle('selected', active);
            b.setAttribute('aria-pressed', String(active));
        }
    }

    public isOpen(): boolean {
        return this.elModal?.classList.contains('panel-visible') ?? false;
    }

    public setOpen(open: boolean): void {
        if (!this.elModal) return;
        this.elModal.classList.toggle('panel-visible', open);
        this.elModal.classList.toggle('panel-hidden', !open);
    }

    public render(view: MoonDrawerView): void {
        if (this.elSubtitle) {
            this.elSubtitle.textContent =
                view.moonLevel >= 4
                    ? 'Level 4 · Deep Tide Sovereign'
                    : view.moonLevel >= 3
                      ? 'Level 3 · Lunar Sovereign'
                      : view.moonLevel >= 2
                        ? 'Level 2 · Ascended Moon'
                        : 'Level 1 · Coastal Companion';
        }
        if (this.elBlessing) {
            this.elBlessing.textContent = view.waterWalkStatus;
        }
        if (this.elCarried) {
            this.elCarried.textContent = String(view.carriedWisps);
        }
        if (this.elShardRow) {
            const showShard = view.moonLevel === 2;
            this.elShardRow.classList.toggle('hidden', !showShard);
            this.elShardRow.classList.toggle('flex', showShard);
        }
        if (this.elShard) {
            this.elShard.textContent = view.lunarShardCollected ? '1 / 1' : '0 / 1';
        }
        if (this.elOffered) {
            this.elOffered.textContent =
                view.moonLevel >= 4
                    ? 'Ascended'
                    : `${view.offeredWisps} / ${view.requiredWisps}`;
        }
        if (this.elProgress) {
            const pct =
                view.moonLevel >= 4
                    ? 100
                    : Math.max(
                          0,
                          Math.min(
                              100,
                              Math.round((view.offeredWisps / Math.max(1, view.requiredWisps)) * 100),
                          ),
                      );
            this.elProgress.style.width = `${pct}%`;
        }
        if (this.elHint) {
            if (view.moonLevel >= 4) {
                this.elHint.textContent =
                    'Deep Tide Shift (10s CD), Tidewalk (1m CD) & Extended Lunar Glide (1m / 1:30 CD) are awakened.';
            } else if (view.moonLevel === 3) {
                if (view.offeredWisps >= view.requiredWisps && view.valleyReady) {
                    this.elHint.textContent =
                        'Ready — pray at the Valley Shrine (Level 5) to awaken Moon Level 4.';
                } else if (view.carriedWisps > 0) {
                    this.elHint.textContent =
                        'Offer gathered soul wisps at the Valley Shrine in the Heart of the Valley.';
                } else {
                    this.elHint.textContent =
                        'Explore the Sunken Valley, ring all 5 Watchtower Bells, and gather soul wisps for the Valley Shrine.';
                }
            } else if (view.moonLevel === 2) {
                if (view.offeredWisps >= view.requiredWisps && view.lunarShardCollected) {
                    this.elHint.textContent = view.isNight
                        ? 'Ready — pray at a Shrine now to upgrade the Moon to Level 3.'
                        : 'Ready — the Moon can only be upgraded when it is dark (dusk or night).';
                } else if (view.carriedWisps > 0) {
                    this.elHint.textContent =
                        'Pray at a Shrine now to offer Glass Flats moon light. The Moon can only be upgraded when it is dark.';
                } else {
                    this.elHint.textContent =
                        'Gather Glass Flats wisps and claim the Zenith Lunar Shard. The Moon can only be upgraded when it is dark.';
                }
            } else if (view.offeredWisps >= view.requiredWisps) {
                this.elHint.textContent = view.isNight
                    ? 'Ready — pray at a Forest Shrine now to upgrade the Moon to Level 2.'
                    : 'Ready — the Moon can only be upgraded when it is dark (dusk or night).';
            } else if (view.carriedWisps > 0) {
                this.elHint.textContent =
                    'Pray at a Forest Shrine now to offer your carried moon light. The Moon can only be upgraded when it is dark.';
            } else {
                this.elHint.textContent =
                    'Gather moon light in Coral Woods and offer it at a Forest Shrine. The Moon can only be upgraded when it is dark.';
            }
        }

        if (this.elGuideBtn) {
            this.elGuideBtn.classList.toggle('hidden', !view.canGuide);
            this.elGuideBtn.disabled = !view.canGuide;
            this.elGuideBtn.textContent = view.guideCostStarlight
                ? `Summon Moon Guide (${view.guideCostStarlight} Starlight)`
                : 'Summon Moon Guide (G)';
        }

        const lv2 = view.moonLevel >= 2;
        if (this.elTideBtn) {
            const disabled = !lv2 || view.tideDisabled;
            this.elTideBtn.disabled = disabled;
            if (this.elTideLabel) this.elTideLabel.textContent = view.tideLabel;
            this.elTideBtn.classList.toggle('opacity-45', disabled);
            this.elTideBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elTideBtn.classList.toggle('cursor-pointer', !disabled);
            this.elTideBtn.classList.toggle('selected', lv2 && !disabled);
        }
        if (this.elWalkBtn) {
            const disabled = !lv2 || view.walkDisabled;
            this.elWalkBtn.disabled = disabled;
            if (this.elWalkLabel) this.elWalkLabel.textContent = view.walkLabel;
            this.elWalkBtn.classList.toggle('opacity-45', disabled);
            this.elWalkBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elWalkBtn.classList.toggle('cursor-pointer', !disabled);
            this.elWalkBtn.classList.toggle('selected', lv2 && (view.walkActive || !disabled));
        }

        const lv3 = view.moonLevel >= 3;
        if (this.elGlideBtn) {
            const disabled = !lv3 || view.glideDisabled;
            this.elGlideBtn.disabled = disabled;
            if (this.elGlideLabel) this.elGlideLabel.textContent = view.glideLabel;
            this.elGlideBtn.classList.toggle('opacity-45', disabled);
            this.elGlideBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elGlideBtn.classList.toggle('cursor-pointer', !disabled);
            this.elGlideBtn.classList.toggle('selected', lv3 && (view.glideActive || !disabled));
        }

        const cooldowns = lv2 ? view.cooldownAbilities : [];
        const showRecharge = cooldowns.length > 0;
        this.elRechargeWrap?.classList.toggle('hidden', !showRecharge);
        if (showRecharge) {
            if (!this.selectedResetAbility || !cooldowns.includes(this.selectedResetAbility)) {
                this.selectedResetAbility = cooldowns[0]!;
            }
            const key = cooldowns.join(',');
            if (this.elRechargeTargets) {
                const showPicker = cooldowns.length > 1;
                this.elRechargeTargets.classList.toggle('hidden', !showPicker);
                if (showPicker && key !== this.lastRechargeKey) {
                    this.lastRechargeKey = key;
                    this.elRechargeTargets.innerHTML = cooldowns
                        .map(
                            (ab) =>
                                `<button type="button" class="seg-opt" data-reset-ability="${ab}">${ABILITY_LABELS[ab]}</button>`,
                        )
                        .join('');
                }
            }
            this.syncRechargeSelection();
        } else {
            this.selectedResetAbility = null;
            this.lastRechargeKey = '';
        }
        if (this.elResetSunmotesBtn) {
            const disabled = !view.canResetSunmotes;
            this.elResetSunmotesBtn.disabled = disabled;
            this.elResetSunmotesBtn.classList.toggle('opacity-45', disabled);
            this.elResetSunmotesBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elResetSunmotesBtn.classList.toggle('cursor-pointer', !disabled);
            this.elResetSunmotesBtn.classList.toggle('selected', !disabled);
        }
        if (this.elResetStarlightBtn) {
            const disabled = !view.canResetStarlight;
            this.elResetStarlightBtn.disabled = disabled;
            this.elResetStarlightBtn.classList.toggle('opacity-45', disabled);
            this.elResetStarlightBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elResetStarlightBtn.classList.toggle('cursor-pointer', !disabled);
        }
    }
}
