import { CURRENCY_MINI_ICONS } from './lowtideIcons';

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

const TRACKED_STAR_SVG = `<svg class="w-4 h-4 shrink-0 drop-shadow-[0_0_6px_rgba(233,201,131,0.55)]" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5L14.6 9.4L21.5 12L14.6 14.6L12 21.5L9.4 14.6L2.5 12L9.4 9.4Z" fill="#e9c983" /><circle cx="12" cy="12" r="2" fill="#fff8e0" /></svg>`;
const UNTRACKED_DIAMOND_SVG = `<svg class="w-3.5 h-3.5 shrink-0 opacity-45" viewBox="0 0 24 24" fill="none" stroke="#fcf8ee" stroke-width="1.6" aria-hidden="true"><polygon points="12,4 20,12 12,20 4,12" /></svg>`;
const GUIDE_MOON_SVG = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.2 14.6A8 8 0 1 1 9.4 4.8a6.3 6.3 0 0 0 9.8 9.8z" fill="#e9c983" /><path d="M17.2 4.6l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="#89b8ff" /></svg>`;
const BLESSING_STAR_SVG = `<svg class="w-3 h-3 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3L14.5 9.5L21 12L14.5 14.5L12 21L9.5 14.5L3 12L9.5 9.5Z" fill="#e9c983" /></svg>`;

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
                card.title = q.tracked ? `${q.title} (Active)` : `Follow ${q.title}`;
                card.className = `lt-quest-card${q.tracked ? ' is-tracked' : ''}`;

                const frame = document.createElement('span');
                frame.className = 'lt-tile-frame';
                frame.setAttribute('aria-hidden', 'true');
                card.appendChild(frame);

                const header = document.createElement('div');
                header.className = 'flex items-center justify-between gap-2';

                const titleWrap = document.createElement('div');
                titleWrap.className = 'flex items-center gap-2 min-w-0';
                titleWrap.innerHTML = q.tracked ? TRACKED_STAR_SVG : UNTRACKED_DIAMOND_SVG;

                const title = document.createElement('h3');
                title.className = 'serif-title text-[15.5px] leading-snug tracking-[0.02em] text-[#fbf8f1]';
                title.textContent = q.title;
                titleWrap.appendChild(title);
                header.appendChild(titleWrap);

                if (q.progress && q.progress.total > 0) {
                    const count = document.createElement('span');
                    count.className = 'text-[11px] font-semibold tabular-nums text-[#e9c983] shrink-0';
                    count.textContent = `${q.progress.current} / ${q.progress.total}`;
                    header.appendChild(count);
                }
                card.appendChild(header);

                const objective = document.createElement('p');
                objective.className = 'text-[12px] leading-snug text-white/78 mt-1.5';
                objective.textContent = q.guidedMilestone || q.poeticHint;
                card.appendChild(objective);

                if (q.detail) {
                    const detail = document.createElement('p');
                    detail.className = 'text-[11px] text-white/50 mt-1';
                    detail.textContent = q.detail;
                    card.appendChild(detail);
                }

                if (q.progress && q.progress.total > 0) {
                    const ratio = Math.max(0, Math.min(1, q.progress.current / q.progress.total));
                    const bar = document.createElement('div');
                    bar.className = 'journey-progress mt-2.5';
                    bar.innerHTML = `<div style="width:${Math.round(ratio * 100)}%"></div>`;
                    card.appendChild(bar);
                }

                if (q.canGuide) {
                    const guideBtn = document.createElement('button');
                    guideBtn.type = 'button';
                    guideBtn.className = 'lt-quest-guide-btn mt-3';
                    const costBadge = q.guideCostStarlight
                        ? `<span class="inline-flex items-center gap-1 text-[11px] font-semibold text-[#bddaff] tabular-nums">${CURRENCY_MINI_ICONS.starlight}<span>${q.guideCostStarlight}</span></span>`
                        : `<kbd class="lt-kbd">G</kbd>`;
                    guideBtn.innerHTML = `
                        <span class="inline-flex items-center gap-1.5">
                            ${GUIDE_MOON_SVG}
                            <span>Guide</span>
                        </span>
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
                    <li class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 bg-white/6 border border-white/10">
                        ${BLESSING_STAR_SVG}
                        <span class="text-[11px] text-[#f4eddd]">${name}</span>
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
