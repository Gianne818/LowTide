export type MenuTab = 'customize' | 'journey' | 'moments' | 'settings';

export interface WispSubQuestView {
    readonly visible: boolean;
    readonly title: string;
    readonly hint: string;
    readonly current: number;
    readonly total: number;
    readonly canGuide: boolean;
    readonly trackingOnHud?: boolean;
}

export interface JourneyView {
    readonly hasQuest: boolean;
    readonly canGuide: boolean;
    readonly title: string;
    readonly poeticHint: string;
    readonly guidedMilestone: string;
    readonly detail: string;
    readonly progress: { readonly current: number; readonly total: number } | null;
    readonly wispSubQuest?: WispSubQuestView;
    readonly blessings: readonly string[];
}

export interface UnifiedMenuCallbacks {
    readonly onBeforeOpen: () => void;
    readonly onClose: () => void;
    readonly onOpenChange: (open: boolean) => void;
    readonly onSummonGuide: () => void;
    readonly onSummonWispGuide?: () => void;
    readonly onToggleTrackWispQuest?: () => void;
    readonly onTabChange: (tab: MenuTab) => void;
}

interface TabMeta {
    readonly title: string;
    readonly subtitle: string;
}

const TAB_META: Record<MenuTab, TabMeta> = {
    customize: { title: 'Customize', subtitle: 'Keepsakes, wardrobe & instruments' },
    journey: { title: 'Journey', subtitle: 'Your path through the valley' },
    moments: { title: 'Moments', subtitle: 'Quiet moments gathered across the valley' },
    settings: { title: 'Settings', subtitle: 'Diorama view, graphics & ambience' },
};

const TAB_ORDER: readonly MenuTab[] = ['customize', 'journey', 'moments', 'settings'];

export class UnifiedMenu {
    private readonly el = document.getElementById('unified-menu');
    private readonly elTitle = document.getElementById('menu-title');
    private readonly elSubtitle = document.getElementById('menu-subtitle');
    private readonly tabButtons = Array.from(
        document.querySelectorAll<HTMLButtonElement>('[data-menu-tab]'),
    );
    private readonly panels = new Map<MenuTab, HTMLElement | null>(
        TAB_ORDER.map((tab) => [tab, document.getElementById(`menu-panel-${tab}`)]),
    );
    private readonly callbacks: UnifiedMenuCallbacks;

    private currentTab: MenuTab = 'customize';

    constructor(callbacks: UnifiedMenuCallbacks) {
        this.callbacks = callbacks;

        document.getElementById('btn-close-menu')?.addEventListener('click', () => {
            this.callbacks.onClose();
        });
        document.getElementById('btn-summon-guide')?.addEventListener('click', () => {
            this.callbacks.onSummonGuide();
        });
        document.getElementById('btn-summon-wisp-guide')?.addEventListener('click', () => {
            this.callbacks.onSummonWispGuide?.();
        });
        document.getElementById('btn-track-wisp-quest')?.addEventListener('click', () => {
            this.callbacks.onToggleTrackWispQuest?.();
        });

        for (const btn of this.tabButtons) {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.menuTab as MenuTab | undefined;
                if (tab) this.setTab(tab);
            });
        }

        this.setTab('customize');
        this.close();
    }

    public isOpen(): boolean {
        return this.el?.classList.contains('panel-visible') ?? false;
    }

    public getTab(): MenuTab {
        return this.currentTab;
    }

    public open(tab: MenuTab = 'customize'): void {
        if (!this.el) return;
        const wasOpen = this.isOpen();
        if (!wasOpen) this.callbacks.onBeforeOpen();

        this.setTab(tab);
        this.el.classList.remove('panel-hidden');
        this.el.classList.add('panel-visible');
        this.el.setAttribute('aria-hidden', 'false');
        if (!wasOpen) this.callbacks.onOpenChange(true);
    }

    public close(): void {
        if (!this.el) return;
        const wasOpen = this.isOpen();
        this.el.classList.remove('panel-visible');
        this.el.classList.add('panel-hidden');
        this.el.setAttribute('aria-hidden', 'true');
        if (wasOpen) this.callbacks.onOpenChange(false);
    }

    public setTab(tab: MenuTab): void {
        this.currentTab = tab;
        const meta = TAB_META[tab];
        if (this.elTitle) this.elTitle.textContent = meta.title;
        if (this.elSubtitle) this.elSubtitle.textContent = meta.subtitle;

        for (const btn of this.tabButtons) {
            const active = btn.dataset.menuTab === tab;
            btn.classList.toggle('selected', active);
            btn.setAttribute('aria-selected', String(active));
        }
        this.panels.forEach((panel, key) => {
            panel?.classList.toggle('hidden', key !== tab);
        });

        this.callbacks.onTabChange(tab);
    }

    public renderJourney(view: JourneyView): void {
        const active = document.getElementById('journey-active');
        const empty = document.getElementById('journey-empty');
        const title = document.getElementById('journey-title');
        const hint = document.getElementById('journey-hint');
        const milestone = document.getElementById('journey-milestone');
        const detail = document.getElementById('journey-detail');
        const progressWrap = document.getElementById('journey-progress-wrap');
        const progressLabel = document.getElementById('journey-progress-label');
        const progressFill = document.getElementById('journey-progress-fill');
        const summonBtn = document.getElementById('btn-summon-guide');
        const blessings = document.getElementById('journey-blessings');
        const blessingsEmpty = document.getElementById('journey-blessings-empty');

        active?.classList.toggle('hidden', !view.hasQuest);
        empty?.classList.toggle('hidden', view.hasQuest);

        if (title) title.textContent = view.title;
        if (hint) hint.textContent = view.poeticHint;
        if (milestone) milestone.textContent = view.guidedMilestone;
        if (detail) detail.textContent = view.detail;
        if (summonBtn) summonBtn.classList.toggle('hidden', !(view.hasQuest && view.canGuide));

        const progress = view.progress;
        const showProgress = Boolean(progress && progress.total > 0);
        progressWrap?.classList.toggle('hidden', !showProgress);
        if (progress && showProgress) {
            const ratio = Math.max(0, Math.min(1, progress.current / progress.total));
            if (progressLabel) progressLabel.textContent = `${progress.current} / ${progress.total}`;
            if (progressFill) progressFill.style.width = `${Math.round(ratio * 100)}%`;
        } else if (progressFill) {
            progressFill.style.width = '0%';
        }

        const wispCard = document.getElementById('journey-wisp-card');
        const wisp = view.wispSubQuest;
        if (wispCard) {
            wispCard.classList.toggle('hidden', !wisp?.visible);
            if (wisp?.visible) {
                const wTitle = document.getElementById('journey-wisp-title');
                const wHint = document.getElementById('journey-wisp-hint');
                const wLabel = document.getElementById('journey-wisp-progress-label');
                const wFill = document.getElementById('journey-wisp-progress-fill');
                const wBtn = document.getElementById('btn-summon-wisp-guide');
                const wTrackBtn = document.getElementById('btn-track-wisp-quest');
                if (wTitle) wTitle.textContent = wisp.title;
                if (wHint) wHint.textContent = wisp.hint;
                if (wLabel) wLabel.textContent = `${wisp.current} / ${wisp.total}`;
                if (wFill) {
                    const ratio = Math.max(0, Math.min(1, wisp.current / Math.max(1, wisp.total)));
                    wFill.style.width = `${Math.round(ratio * 100)}%`;
                }
                wBtn?.classList.toggle('hidden', !wisp.canGuide);
                if (wTrackBtn) {
                    const onHud = Boolean(wisp.trackingOnHud);
                    wTrackBtn.classList.toggle('hidden', !wisp.canGuide);
                    wTrackBtn.textContent = onHud ? 'Tracking Wisps' : 'Track Wisps';
                    wTrackBtn.classList.toggle('bg-[#7cf7e4]/25', onHud);
                    wTrackBtn.classList.toggle('border-[#7cf7e4]/60', onHud);
                    wTrackBtn.classList.toggle('text-[#eafffb]', onHud);
                }
            }
        }

        if (blessings) {
            if (view.blessings.length > 0) {
                blessings.innerHTML = view.blessings
                    .map(
                        (name) => `
                    <li class="flex items-center gap-2 rounded-xl px-3 py-2 bg-white/6 border border-white/10">
                        <span class="w-1.5 h-1.5 rounded-full bg-[#e9c983] shadow-[0_0_7px_rgba(233,201,131,0.85)] shrink-0"></span>
                        <span class="text-xs text-[#f4eddd]">${name}</span>
                    </li>`,
                    )
                    .join('');
                blessings.classList.remove('hidden');
                blessingsEmpty?.classList.add('hidden');
            } else {
                blessings.innerHTML = '';
                blessings.classList.add('hidden');
                blessingsEmpty?.classList.remove('hidden');
            }
        }
    }
}
