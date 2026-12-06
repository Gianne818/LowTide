export type MenuTab = 'settings' | 'moments' | 'inbox';
export type MenuSection = 'camera' | 'graphics' | 'controls' | 'audio' | 'account' | 'inbox' | 'moments';

export interface UnifiedMenuCallbacks {
    readonly onBeforeOpen: () => void;
    readonly onClose: () => void;
    readonly onOpenChange: (open: boolean) => void;
    readonly onTabChange: (tab: MenuTab) => void;
    readonly onSectionChange?: (section: MenuSection) => void;
}

interface SectionMeta {
    readonly title: string;
    readonly subtitle: string;
}

const SECTION_META: Record<MenuSection, SectionMeta> = {
    camera: { title: 'Camera', subtitle: 'Diorama perspective, follow mode and zoom' },
    graphics: { title: 'Graphics', subtitle: 'Resolution, shadows, lighting and frame pacing' },
    controls: { title: 'Controls', subtitle: 'Keyboard, touch and instrument shortcuts' },
    audio: { title: 'Soundscape', subtitle: 'Balance music, tide, wind, chimes and foley' },
    account: { title: 'Account', subtitle: 'Cloud wanderer profile and journey progress' },
    inbox: { title: 'Inbox', subtitle: 'Keepsake letters & memories saved along the tides' },
    moments: { title: 'Moments', subtitle: 'Quiet moments gathered across the valley' },
};

const SECTION_ORDER: readonly MenuSection[] = [
    'camera',
    'graphics',
    'controls',
    'audio',
    'account',
    'inbox',
    'moments',
];

/** Full-screen macOS/game-style sidebar settings & moments sheet. */
export class UnifiedMenu {
    private readonly el = document.getElementById('unified-menu');
    private readonly elTitle = document.getElementById('menu-title');
    private readonly elSubtitle = document.getElementById('menu-subtitle');
    private readonly elScroll = document.getElementById('menu-content-scroll');
    private readonly elMomentsDot = document.getElementById('menu-moments-dot');
    private readonly elInboxDot = document.getElementById('menu-inbox-dot');
    private readonly navButtons = Array.from(
        document.querySelectorAll<HTMLButtonElement>('[data-menu-section]'),
    );
    private readonly panels = new Map<MenuSection, HTMLElement | null>(
        SECTION_ORDER.map((sec) => [sec, document.getElementById(`menu-section-${sec}`)]),
    );
    private readonly callbacks: UnifiedMenuCallbacks;

    private currentSection: MenuSection = 'camera';
    private lastSettingsSection: Exclude<MenuSection, 'moments'> = 'camera';

    constructor(callbacks: UnifiedMenuCallbacks) {
        this.callbacks = callbacks;

        document.getElementById('btn-close-menu')?.addEventListener('click', () => {
            this.close();
            this.callbacks.onClose();
        });

        for (const btn of this.navButtons) {
            btn.addEventListener('click', () => {
                const sec = btn.dataset.menuSection as MenuSection | undefined;
                if (sec && SECTION_ORDER.includes(sec)) {
                    this.setSection(sec);
                }
            });
        }

        this.setSection('camera');
    }

    public setMomentsBadge(unclaimedCount: number): void {
        this.elMomentsDot?.classList.toggle('hidden', unclaimedCount <= 0);
    }

    public setInboxBadge(unreadCount: number): void {
        this.elInboxDot?.classList.toggle('hidden', unreadCount <= 0);
    }

    isOpen(): boolean {
        return this.el ? !this.el.classList.contains('panel-hidden') : false;
    }

    getTab(): MenuTab {
        if (this.currentSection === 'moments') return 'moments';
        if (this.currentSection === 'inbox') return 'inbox';
        return 'settings';
    }

    open(tab?: MenuTab): void {
        if (!this.el) return;
        this.callbacks.onBeforeOpen();
        if (tab) {
            this.setTab(tab);
        }
        this.el.classList.remove('panel-hidden');
        this.el.setAttribute('aria-hidden', 'false');
        if (this.elScroll) this.elScroll.scrollTop = 0;
        const activeBtn = this.navButtons.find((b) => b.dataset.menuSection === this.currentSection);
        activeBtn?.focus({ preventScroll: true });
        this.callbacks.onOpenChange(true);
    }

    close(): void {
        if (!this.el || !this.isOpen()) return;
        this.el.classList.add('panel-hidden');
        this.el.setAttribute('aria-hidden', 'true');
        this.callbacks.onOpenChange(false);
    }

    setTab(tab: MenuTab): void {
        if (tab === 'moments') this.setSection('moments');
        else if (tab === 'inbox') this.setSection('inbox');
        else this.setSection(this.lastSettingsSection);
    }

    private setSection(section: MenuSection): void {
        this.currentSection = section;
        if (section !== 'moments') {
            this.lastSettingsSection = section;
        }
        const meta = SECTION_META[section];
        if (this.elTitle) this.elTitle.textContent = meta.title;
        if (this.elSubtitle) this.elSubtitle.textContent = meta.subtitle;

        for (const btn of this.navButtons) {
            const active = btn.dataset.menuSection === section;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', String(active));
        }

        for (const [id, panel] of this.panels) {
            if (!panel) continue;
            panel.classList.toggle('hidden', id !== section);
        }

        if (this.elScroll) this.elScroll.scrollTop = 0;
        this.callbacks.onTabChange(this.getTab());
        this.callbacks.onSectionChange?.(section);
    }
}
