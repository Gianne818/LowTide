import { SHRINE_CATALOG, type ShrineCategory } from '../assets/palettes/cosmetics';

export interface ShrineModalCallbacks {
    readonly onClose: () => void;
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
};

export class ShrineModal {
    private readonly elModal = document.getElementById('shrine-modal');
    private readonly elSunmotes = document.getElementById('shrine-sunmotes');
    private readonly elStarlight = document.getElementById('shrine-starlight');
    private readonly elList = document.getElementById('shrine-list');
    private readonly tabBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#shrine-tabs button[data-shrine-tab]'),
    );
    private activeTab: ShrineCategory = 'appearance';

    constructor(callbacks: ShrineModalCallbacks) {
        document.getElementById('btn-close-shrine')?.addEventListener('click', callbacks.onClose);

        for (const btn of this.tabBtns) {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.shrineTab as ShrineCategory | undefined;
                if (tab === 'appearance' || tab === 'instruments') {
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

    public syncBalances(sunmotes: number, starlight: number): void {
        if (this.elSunmotes) this.elSunmotes.textContent = String(sunmotes);
        if (this.elStarlight) this.elStarlight.textContent = String(starlight);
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
            return;
        }
        this.elList.innerHTML = items
            .map(
                (item) => `
                <div class="rounded-xl p-3 border border-white/10 bg-white/5 flex items-center justify-between gap-2">
                    <div>
                        <div class="text-xs font-medium text-[#f8f5ee]">${item.label}</div>
                        <div class="text-[11px] text-white/60">${item.description}</div>
                    </div>
                    <div class="text-[11px] text-[#e9c983] tabular-nums shrink-0">${item.costSunmotes} / ${item.costStarlight}</div>
                </div>
            `,
            )
            .join('');
    }
}
