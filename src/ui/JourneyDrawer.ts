export interface JourneyQuestCard {
    readonly id: string;
    readonly title: string;
    readonly poeticHint: string;
    readonly guidedMilestone: string;
    readonly detail: string;
    readonly progress: { readonly current: number; readonly total: number } | null;
    readonly canGuide: boolean;
    readonly guideCostStarlight?: number;
    readonly tracked: boolean;
}

export interface JourneyView {
    readonly quests: readonly JourneyQuestCard[];
    readonly blessings: readonly string[];
}

export interface JourneyDrawerCallbacks {
    readonly onClose: () => void;
    readonly onSelectQuest: (questId: string) => void;
    readonly onSummonGuideForQuest: (questId: string) => void;
}

/** Standalone Journey drawer displaying active quests, tracking selection, and gathered blessings. */
export class JourneyDrawer {
    private readonly el = document.getElementById('journey-drawer');
    private readonly elActive = document.getElementById('journey-active');
    private readonly elEmpty = document.getElementById('journey-empty');
    private readonly elBlessings = document.getElementById('journey-blessings');
    private readonly elBlessingsEmpty = document.getElementById('journey-blessings-empty');
    private readonly callbacks: JourneyDrawerCallbacks;

    constructor(callbacks: JourneyDrawerCallbacks) {
        this.callbacks = callbacks;
        document.getElementById('btn-close-journey')?.addEventListener('click', () => {
            this.setOpen(false);
            this.callbacks.onClose();
        });
    }

    isOpen(): boolean {
        return this.el ? !this.el.classList.contains('panel-hidden') : false;
    }

    setOpen(open: boolean): void {
        if (!this.el) return;
        this.el.classList.toggle('panel-hidden', !open);
        this.el.setAttribute('aria-hidden', String(!open));
        if (open) this.el.scrollTop = 0;
    }

    render(view: JourneyView): void {
        const listEl = this.elActive;
        const empty = this.elEmpty;
        const blessings = this.elBlessings;
        const blessingsEmpty = this.elBlessingsEmpty;

        if (listEl) {
            listEl.innerHTML = '';
            const hasQuests = view.quests.length > 0;
            listEl.classList.toggle('hidden', !hasQuests);
            empty?.classList.toggle('hidden', hasQuests);

            for (const q of view.quests) {
                const card = document.createElement('div');
                card.setAttribute('role', 'button');
                card.tabIndex = 0;
                card.setAttribute('aria-pressed', String(q.tracked));
                card.className = `rounded-2xl p-3.5 border transition-all duration-150 cursor-pointer select-none active:scale-[0.985] ${
                    q.tracked
                        ? 'bg-[#e9c983]/10 border-[#e9c983]/45 shadow-[0_6px_20px_rgba(233,201,131,0.08)]'
                        : 'bg-white/5 hover:bg-white/9 border-white/12'
                }`;

                const header = document.createElement('div');
                header.className = 'flex items-center justify-between gap-2';

                const titleWrap = document.createElement('div');
                titleWrap.className = 'flex items-center gap-2 min-w-0';
                const dot = document.createElement('span');
                dot.className = q.tracked
                    ? 'w-1.5 h-1.5 rounded-full bg-[#e9c983] shadow-[0_0_8px_rgba(233,201,131,0.95)] shrink-0'
                    : 'w-1.5 h-1.5 rounded-full bg-white/35 shrink-0';
                const title = document.createElement('h3');
                title.className = 'serif-title text-[15px] tracking-[0.06em] text-[#fbf8f1] truncate';
                title.textContent = q.title;
                titleWrap.append(dot, title);

                const statusPill = document.createElement('span');
                statusPill.className = q.tracked
                    ? 'shrink-0 px-2 py-0.5 rounded-full bg-[#e9c983]/22 border border-[#e9c983]/40 text-[10px] font-medium tracking-wider uppercase text-[#f8e7be]'
                    : 'shrink-0 px-2 py-0.5 rounded-full bg-white/8 border border-white/14 text-[10px] font-medium tracking-wider uppercase text-white/60';
                statusPill.textContent = q.tracked ? 'Active' : 'Follow';
                header.append(titleWrap, statusPill);
                card.appendChild(header);

                const hint = document.createElement('p');
                hint.className = 'text-xs italic text-[#f5dfaa]/85 mt-1.5';
                hint.textContent = q.poeticHint;
                card.appendChild(hint);

                const milestone = document.createElement('p');
                milestone.className = 'text-[11.5px] leading-relaxed text-white/78 mt-1.5';
                milestone.textContent = q.guidedMilestone;
                card.appendChild(milestone);

                if (q.detail) {
                    const detail = document.createElement('p');
                    detail.className = 'text-[11px] text-white/55 mt-1.5';
                    detail.textContent = q.detail;
                    card.appendChild(detail);
                }

                if (q.progress && q.progress.total > 0) {
                    const ratio = Math.max(0, Math.min(1, q.progress.current / q.progress.total));
                    const progWrap = document.createElement('div');
                    progWrap.className = 'mt-3 space-y-1.5';
                    progWrap.innerHTML = `
                        <div class="flex items-center justify-between text-[10px] uppercase tracking-[0.14em]">
                            <span class="text-white/55">Progress</span>
                            <span class="text-[#f5dfaa] tabular-nums font-semibold">${q.progress.current} / ${q.progress.total}</span>
                        </div>
                        <div class="journey-progress">
                            <div style="width:${Math.round(ratio * 100)}%"></div>
                        </div>
                    `;
                    card.appendChild(progWrap);
                }

                if (q.canGuide) {
                    const guideBtn = document.createElement('button');
                    guideBtn.type = 'button';
                    guideBtn.className =
                        'mt-3 w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl px-3 py-2 bg-[#e9c983]/18 hover:bg-[#e9c983]/28 active:scale-[0.98] border border-[#e9c983]/40 text-xs font-semibold tracking-wide text-[#fff3cf] transition cursor-pointer';
                    const costBadge = q.guideCostStarlight
                        ? `<span class="ml-1 px-1.5 py-0.5 rounded-md bg-[#547eff]/25 border border-[#89b8ff]/40 text-[10px] font-medium text-[#d8e9ff]">${q.guideCostStarlight} Starlight</span>`
                        : `<span class="ml-1 px-1.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-[10px] font-medium text-white/70">G</span>`;
                    guideBtn.innerHTML = `
                        <svg class="w-4 h-4 text-[#f8e7be] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                            stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M20.2 14.1A8.4 8.4 0 1 1 9.9 3.8a6.6 6.6 0 0 0 10.3 10.3z" />
                        </svg>
                        <span>Summon Moon Guide</span>
                        ${costBadge}
                    `;
                    guideBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        this.callbacks.onSummonGuideForQuest(q.id);
                    });
                    card.appendChild(guideBtn);
                }

                const selectCard = () => {
                    if (!q.tracked) this.callbacks.onSelectQuest(q.id);
                };
                card.addEventListener('click', selectCard);
                card.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectCard();
                    }
                });

                listEl.appendChild(card);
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
