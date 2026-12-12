import type { MoonAbilityKind } from '../entities/MoonGuideWisp';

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
    private readonly elGuideLabel = document.getElementById('moon-menu-guide-label');
    private readonly elTideBtn = document.getElementById('moon-menu-tide') as HTMLButtonElement | null;
    private readonly elTideLabel = document.getElementById('moon-menu-tide-label');
    private readonly elWalkBtn = document.getElementById('moon-menu-waterwalk') as HTMLButtonElement | null;
    private readonly elWalkLabel = document.getElementById('moon-menu-waterwalk-label');
    private readonly elGlideBtn = document.getElementById('moon-menu-glide') as HTMLButtonElement | null;
    private readonly elGlideLabel = document.getElementById('moon-menu-glide-label');
    private readonly resetOverlays: Record<MoonAbilityKind, HTMLElement | null> = {
        tide: document.querySelector<HTMLElement>('[data-moon-reset="tide"]'),
        tidewalk: document.querySelector<HTMLElement>('[data-moon-reset="tidewalk"]'),
        glide: document.querySelector<HTMLElement>('[data-moon-reset="glide"]'),
    };
    private readonly resetLabels: Record<MoonAbilityKind, HTMLElement | null> = {
        tide: document.querySelector<HTMLElement>('[data-moon-reset-label="tide"]'),
        tidewalk: document.querySelector<HTMLElement>('[data-moon-reset-label="tidewalk"]'),
        glide: document.querySelector<HTMLElement>('[data-moon-reset-label="glide"]'),
    };
    private readonly resetChips = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#moon-modal [data-reset-ability][data-reset-kind]'),
    );

    constructor(callbacks: MoonDrawerCallbacks) {
        document.getElementById('btn-close-moon')?.addEventListener('click', callbacks.onClose);
        this.elGuideBtn?.addEventListener('click', () => {
            callbacks.onSummonGuide();
            callbacks.onClose();
        });
        this.elTideBtn?.addEventListener('mousedown', (e) => e.preventDefault());
        this.elWalkBtn?.addEventListener('mousedown', (e) => e.preventDefault());
        this.elGlideBtn?.addEventListener('mousedown', (e) => e.preventDefault());
        this.elTideBtn?.addEventListener('click', (e) => {
            (e.currentTarget as HTMLButtonElement).blur();
            callbacks.onTideShift();
        });
        this.elWalkBtn?.addEventListener('click', (e) => {
            (e.currentTarget as HTMLButtonElement).blur();
            callbacks.onTidewalk();
        });
        this.elGlideBtn?.addEventListener('click', (e) => {
            (e.currentTarget as HTMLButtonElement).blur();
            callbacks.onLunarGlide();
        });
        for (const chip of this.resetChips) {
            chip.addEventListener('click', (e) => {
                e.stopPropagation();
                const ability = chip.dataset.resetAbility as MoonAbilityKind | undefined;
                const kind = chip.dataset.resetKind as 'sunmotes' | 'starlight' | undefined;
                if (!ability || !kind || chip.disabled) return;
                callbacks.onResetCooldown(ability, kind);
                callbacks.onClose();
            });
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
                if (view.offeredWisps >= view.requiredWisps) {
                    this.elHint.textContent =
                        'Ready — pray at the Valley Shrine to awaken Moon Level 4.';
                } else if (view.carriedWisps > 0) {
                    this.elHint.textContent =
                        'Offer gathered soul wisps at the Valley Shrine in the Heart of the Valley.';
                } else {
                    this.elHint.textContent =
                        'Explore the Sunken Valley and gather 12 lingering soul wisps for the Valley Shrine.';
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
            this.elGuideBtn.classList.toggle('is-locked', !view.canGuide);
            this.elGuideBtn.disabled = !view.canGuide;
            const guideText = view.guideCostStarlight
                ? `Moon Guide · ${view.guideCostStarlight}★`
                : 'Moon Guide';
            if (this.elGuideLabel) this.elGuideLabel.textContent = guideText;
            this.elGuideBtn.setAttribute(
                'aria-label',
                view.guideCostStarlight
                    ? `Summon Moon Guide (${view.guideCostStarlight} Starlight)`
                    : 'Summon Moon Guide (G)',
            );
        }

        const lv2 = view.moonLevel >= 2;
        if (this.elTideBtn) {
            const disabled = !lv2 || view.tideDisabled;
            this.elTideBtn.disabled = disabled;
            if (this.elTideLabel) this.elTideLabel.textContent = view.tideLabel;
            this.elTideBtn.classList.toggle('is-locked', disabled);
            this.elTideBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elTideBtn.classList.toggle('cursor-pointer', !disabled);
            this.elTideBtn.classList.toggle('is-active', false);
        }
        if (this.elWalkBtn) {
            const disabled = !lv2 || view.walkDisabled;
            this.elWalkBtn.disabled = disabled;
            if (this.elWalkLabel) this.elWalkLabel.textContent = view.walkLabel;
            this.elWalkBtn.classList.toggle('is-locked', disabled);
            this.elWalkBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elWalkBtn.classList.toggle('cursor-pointer', !disabled);
            this.elWalkBtn.classList.toggle('is-active', lv2 && view.walkActive);
        }

        const lv3 = view.moonLevel >= 3;
        if (this.elGlideBtn) {
            const disabled = !lv3 || view.glideDisabled;
            this.elGlideBtn.disabled = disabled;
            if (this.elGlideLabel) this.elGlideLabel.textContent = view.glideLabel;
            this.elGlideBtn.classList.toggle('is-locked', disabled);
            this.elGlideBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elGlideBtn.classList.toggle('cursor-pointer', !disabled);
            this.elGlideBtn.classList.toggle('is-active', lv3 && view.glideActive);
        }

        const cooldownSet = new Set<MoonAbilityKind>(lv2 ? view.cooldownAbilities : []);
        const abilityLabels: Record<MoonAbilityKind, string> = {
            tide: view.tideLabel,
            tidewalk: view.walkLabel,
            glide: view.glideLabel,
        };
        for (const ab of ['tide', 'tidewalk', 'glide'] as const) {
            const overlay = this.resetOverlays[ab];
            const onCd = cooldownSet.has(ab);
            overlay?.classList.toggle('hidden', !onCd);
            const labelEl = this.resetLabels[ab];
            if (labelEl && onCd) {
                labelEl.textContent = abilityLabels[ab];
            }
        }
        for (const chip of this.resetChips) {
            const kind = chip.dataset.resetKind;
            const disabled = kind === 'sunmotes' ? !view.canResetSunmotes : !view.canResetStarlight;
            chip.disabled = disabled;
            chip.classList.toggle('is-disabled', disabled);
        }
    }
}
