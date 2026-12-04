export interface MoonDrawerCallbacks {
    readonly onClose: () => void;
    readonly onSummonGuide: () => void;
    readonly onTideShift: () => void;
    readonly onTidewalk: () => void;
}

export interface MoonDrawerView {
    readonly moonLevel: 1 | 2;
    readonly waterWalkStatus: string;
    readonly carriedWisps: number;
    readonly offeredWisps: number;
    readonly requiredWisps: number;
    readonly isNight: boolean;
    readonly canGuide: boolean;
    readonly tideLabel: string;
    readonly tideDisabled: boolean;
    readonly walkLabel: string;
    readonly walkDisabled: boolean;
    readonly walkActive: boolean;
}

export class MoonDrawer {
    private readonly elModal = document.getElementById('moon-modal');
    private readonly elSubtitle = document.getElementById('moon-menu-subtitle');
    private readonly elBlessing = document.getElementById('moon-menu-blessing');
    private readonly elCarried = document.getElementById('moon-menu-carried');
    private readonly elOffered = document.getElementById('moon-menu-offered');
    private readonly elProgress = document.getElementById('moon-menu-progress');
    private readonly elHint = document.getElementById('moon-menu-hint');
    private readonly elGuideBtn = document.getElementById('moon-menu-guide') as HTMLButtonElement | null;
    private readonly elTideBtn = document.getElementById('moon-menu-tide') as HTMLButtonElement | null;
    private readonly elWalkBtn = document.getElementById('moon-menu-waterwalk') as HTMLButtonElement | null;
    private readonly elAbilityNote = document.getElementById('moon-menu-ability-note');

    constructor(callbacks: MoonDrawerCallbacks) {
        document.getElementById('btn-close-moon')?.addEventListener('click', callbacks.onClose);
        this.elGuideBtn?.addEventListener('click', () => {
            callbacks.onSummonGuide();
            callbacks.onClose();
        });
        this.elTideBtn?.addEventListener('click', callbacks.onTideShift);
        this.elWalkBtn?.addEventListener('click', callbacks.onTidewalk);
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
                view.moonLevel >= 2 ? 'Level 2 · Ascended Moon' : 'Level 1 · Coastal Companion';
        }
        if (this.elBlessing) {
            this.elBlessing.textContent = view.waterWalkStatus;
        }
        if (this.elCarried) {
            this.elCarried.textContent = String(view.carriedWisps);
        }
        if (this.elOffered) {
            this.elOffered.textContent = `${view.offeredWisps} / ${view.requiredWisps}`;
        }
        if (this.elProgress) {
            const pct = Math.max(
                0,
                Math.min(100, Math.round((view.offeredWisps / Math.max(1, view.requiredWisps)) * 100)),
            );
            this.elProgress.style.width = `${pct}%`;
        }
        if (this.elHint) {
            if (view.moonLevel >= 2) {
                this.elHint.textContent =
                    'The Moon is ascended. Keep light close if Lunar Tidewalk expires over deep water.';
            } else if (view.offeredWisps >= view.requiredWisps) {
                this.elHint.textContent = view.isNight
                    ? 'Ready — pray at a Forest Shrine now to ascend the Moon to Level 2.'
                    : 'All wisps offered — return to a Forest Shrine at night to ascend the Moon.';
            } else if (view.carriedWisps > 0) {
                this.elHint.textContent = view.isNight
                    ? 'Pray at a Forest Shrine now to offer your carried wisps.'
                    : 'Pray at a Forest Shrine at night to offer your carried wisps.';
            } else {
                this.elHint.textContent =
                    'Gather forest wisps in Coral Woods and offer them at a Forest Shrine at night.';
            }
        }

        if (this.elGuideBtn) {
            this.elGuideBtn.disabled = !view.canGuide;
            this.elGuideBtn.classList.toggle('opacity-45', !view.canGuide);
            this.elGuideBtn.classList.toggle('cursor-not-allowed', !view.canGuide);
            this.elGuideBtn.classList.toggle('cursor-pointer', view.canGuide);
            this.elGuideBtn.textContent = view.canGuide
                ? 'Summon Moon Guide (G)'
                : 'No Guide Objective Here';
        }

        const lv2 = view.moonLevel >= 2;
        if (this.elTideBtn) {
            const disabled = !lv2 || view.tideDisabled;
            this.elTideBtn.disabled = disabled;
            this.elTideBtn.textContent = view.tideLabel;
            this.elTideBtn.classList.toggle('opacity-45', disabled);
            this.elTideBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elTideBtn.classList.toggle('cursor-pointer', !disabled);
            this.elTideBtn.classList.toggle('selected', lv2 && !disabled);
        }
        if (this.elWalkBtn) {
            const disabled = !lv2 || view.walkDisabled;
            this.elWalkBtn.disabled = disabled;
            this.elWalkBtn.textContent = view.walkLabel;
            this.elWalkBtn.classList.toggle('opacity-45', disabled);
            this.elWalkBtn.classList.toggle('cursor-not-allowed', disabled);
            this.elWalkBtn.classList.toggle('cursor-pointer', !disabled);
            this.elWalkBtn.classList.toggle('selected', lv2 && (view.walkActive || !disabled));
        }
        if (this.elAbilityNote) {
            this.elAbilityNote.textContent = lv2
                ? 'Lunar Tide Shift has a 2m cooldown. Lunar Tidewalk lasts 1m with a 5m cooldown.'
                : 'Ascend the Moon to Level 2 at a Forest Shrine at night to awaken Lunar Tide Shift and Tidewalk.';
        }
    }
}
