export type MenuTab = 'settings' | 'moments';

export interface UnifiedMenuCallbacks {
    readonly onBeforeOpen: () => void;
    readonly onClose: () => void;
    readonly onOpenChange: (open: boolean) => void;
    readonly onTabChange: (tab: MenuTab) => void;
}

interface TabMeta {
    readonly title: string;
    readonly subtitle: string;
}

const TAB_META: Record<MenuTab, TabMeta> = {
    settings: { title: 'Settings', subtitle: 'Diorama view, graphics & ambience' },
    moments: { title: 'Moments', subtitle: 'Quiet moments gathered across the valley' },
};

const TAB_ORDER: readonly MenuTab[] = ['settings', 'moments'];

/** Gear-button menu drawer containing Settings (default) and Moments tabs. */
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

    private currentTab: MenuTab = 'settings';

    constructor(callbacks: UnifiedMenuCallbacks) {
        this.callbacks = callbacks;

        document.getElementById('btn-close-menu')?.addEventListener('click', () => {
            this.close();
            this.callbacks.onClose();
        });

        for (const btn of this.tabButtons) {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.menuTab as MenuTab | undefined;
                if (tab && TAB_ORDER.includes(tab)) {
                    this.setTab(tab);
                }
            });
        }

        this.setTab('settings');
    }

    isOpen(): boolean {
        return this.el ? !this.el.classList.contains('panel-hidden') : false;
    }

    getTab(): MenuTab {
        return this.currentTab;
    }

    open(tab?: MenuTab): void {
        if (!this.el) return;
        this.callbacks.onBeforeOpen();
        if (tab) {
            this.setTab(tab);
        }
        this.el.classList.remove('panel-hidden');
        this.el.setAttribute('aria-hidden', 'false');
        this.el.scrollTop = 0;
        this.callbacks.onOpenChange(true);
    }

    close(): void {
        if (!this.el || !this.isOpen()) return;
        this.el.classList.add('panel-hidden');
        this.el.setAttribute('aria-hidden', 'true');
        this.callbacks.onOpenChange(false);
    }

    setTab(tab: MenuTab): void {
        this.currentTab = tab;
        const meta = TAB_META[tab];
        if (this.elTitle) this.elTitle.textContent = meta.title;
        if (this.elSubtitle) this.elSubtitle.textContent = meta.subtitle;

        for (const btn of this.tabButtons) {
            const active = btn.dataset.menuTab === tab;
            btn.classList.toggle('selected', active);
            btn.setAttribute('aria-selected', String(active));
        }

        for (const [id, panel] of this.panels) {
            if (!panel) continue;
            panel.classList.toggle('hidden', id !== tab);
        }

        if (this.el) this.el.scrollTop = 0;
        this.callbacks.onTabChange(tab);
    }
}
