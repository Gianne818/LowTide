import { VALLEY_ARTIFACTS } from '../assets/palettes/cosmetics';
import { CHRISTMAS_MOMENTS } from '../data/christmasMoments';
import type { MomentEntry, ZoneId } from '../zones/ZoneTypes';
import { animatePanelReveal, syncSlidingThumb } from './segMotion';

export interface FieldJournalCallbacks {
    readonly onClaimMoment: (momentId: string) => void;
    readonly onClaimZoneStarlight: (zoneId: ZoneId) => void;
    readonly onClaimOtherRewards: () => void;
}

export interface FieldJournalView {
    readonly zoneId: ZoneId;
    readonly moments: readonly MomentEntry[];
    readonly unlockedIds: ReadonlySet<string>;
    readonly claimedIds: ReadonlySet<string>;
    readonly zoneStarlightClaimed: boolean;
    readonly otherUnclaimedSunmotes: number;
    readonly otherUnclaimedStarlight: number;
    readonly valleyArtifactsFound?: ReadonlySet<string>;
}

type MomentsTab = 'area' | 'winter' | 'relics';

const SUNMOTE_ICON =
    '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 19,12 12,21 5,12" fill="#ffe14d"/><polygon points="12,3 19,12 12,12" fill="#fff6a8"/><circle cx="12" cy="12" r="2.2" fill="#fffbe0"/></svg>';

const STARLIGHT_ICON =
    '<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5L15.1 8.9L22.5 12L15.1 15.1L12 22.5L8.9 15.1L1.5 12L8.9 8.9Z" fill="#547eff"/><path d="M12 1.5L15.1 8.9L22.5 12L12 12Z" fill="#89b8ff"/><circle cx="12" cy="12" r="2" fill="#e6f2ff"/></svg>';

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export class FieldJournal {
    private readonly elBanner = document.getElementById('moments-rewards-banner');
    private readonly elList = document.getElementById('journal-list');
    private readonly elMomentsSummary = document.getElementById('moments-summary');
    private readonly elWinterCount = document.getElementById('moments-winter-count');
    private readonly elRelicsCount = document.getElementById('moments-relics-count');
    private readonly tabBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#moments-tabs button[data-moments-tab]'),
    );
    private activeTab: MomentsTab = 'area';
    private lastView: FieldJournalView | null = null;

    constructor(callbacks: FieldJournalCallbacks) {
        for (const btn of this.tabBtns) {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.momentsTab as MomentsTab | undefined;
                if (tab === 'area' || tab === 'winter' || tab === 'relics') {
                    const prevTab = this.activeTab;
                    this.activeTab = tab;
                    this.syncTabs(tab !== prevTab);
                    if (this.lastView) this.render(this.lastView);
                    if (tab !== prevTab) animatePanelReveal(this.elList);
                }
            });
        }

        this.elBanner?.addEventListener('click', (e) => {
            const target = e.target as HTMLElement | null;
            const zoneBtn = target?.closest<HTMLButtonElement>('[data-claim-zone-starlight]');
            if (zoneBtn?.dataset.claimZoneStarlight) {
                callbacks.onClaimZoneStarlight(zoneBtn.dataset.claimZoneStarlight as ZoneId);
                return;
            }
            if (target?.closest('[data-claim-other-rewards]')) {
                callbacks.onClaimOtherRewards();
            }
        });

        this.elList?.addEventListener('click', (e) => {
            const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(
                '[data-claim-moment]',
            );
            const id = btn?.dataset.claimMoment;
            if (id) callbacks.onClaimMoment(id);
        });
    }

    private syncTabs(animateThumb = false): void {
        let activeBtn: HTMLButtonElement | null = null;
        for (const btn of this.tabBtns) {
            const active = btn.dataset.momentsTab === this.activeTab;
            btn.classList.toggle('selected', active);
            btn.setAttribute('aria-selected', String(active));
            if (active) activeBtn = btn;
        }
        const track = activeBtn?.parentElement ?? this.tabBtns[0]?.parentElement;
        if (track && activeBtn) {
            syncSlidingThumb(track, activeBtn, animateThumb);
        }
    }

    public render(view: FieldJournalView): void {
        this.lastView = view;
        const {
            zoneId,
            moments,
            unlockedIds,
            claimedIds,
            zoneStarlightClaimed,
            otherUnclaimedSunmotes,
            otherUnclaimedStarlight,
            valleyArtifactsFound,
        } = view;

        let foundCount = 0;
        for (const m of moments) {
            if (unlockedIds.has(m.id)) foundCount++;
        }
        const winterFoundCount = CHRISTMAS_MOMENTS.filter((m) => unlockedIds.has(m.id)).length;
        const relicsFoundCount = valleyArtifactsFound
            ? VALLEY_ARTIFACTS.filter((a) => valleyArtifactsFound.has(a.id)).length
            : 0;

        if (this.elMomentsSummary) {
            this.elMomentsSummary.textContent = `${foundCount}/${moments.length}`;
        }
        if (this.elWinterCount) {
            this.elWinterCount.textContent = `${winterFoundCount}/${CHRISTMAS_MOMENTS.length}`;
        }
        if (this.elRelicsCount) {
            this.elRelicsCount.textContent = `${relicsFoundCount}/${VALLEY_ARTIFACTS.length}`;
        }

        this.syncTabs();

        if (this.elBanner) {
            const parts: string[] = [];

            if (otherUnclaimedSunmotes > 0 || otherUnclaimedStarlight > 0) {
                const counts: string[] = [];
                if (otherUnclaimedSunmotes > 0) {
                    counts.push(
                        `${otherUnclaimedSunmotes} Sunmote${otherUnclaimedSunmotes === 1 ? '' : 's'}`,
                    );
                }
                if (otherUnclaimedStarlight > 0) {
                    counts.push(`${otherUnclaimedStarlight} Starlight`);
                }
                parts.push(`
                    <div class="lt-moment-banner is-gold">
                        <div class="min-w-0">
                            <div class="lt-moment-title text-[#fff3cf]">Gathered in other areas</div>
                            <p class="lt-moment-copy mt-0.5">${counts.join(' · ')} waiting to be collected</p>
                        </div>
                        <button type="button" data-claim-other-rewards="1" class="moment-collect-btn shrink-0">
                            ${otherUnclaimedStarlight > 0 ? STARLIGHT_ICON : SUNMOTE_ICON}
                            <span>Collect</span>
                        </button>
                    </div>
                `);
            }

            if (this.activeTab === 'area' && moments.length > 0) {
                const allFound = foundCount === moments.length;
                if (allFound && !zoneStarlightClaimed) {
                    parts.push(`
                        <div class="lt-moment-banner is-starlight">
                            <div class="min-w-0">
                                <div class="lt-moment-title text-[#e6f2ff]">All area moments found</div>
                                <p class="lt-moment-copy text-[#bfd9ff]/85 mt-0.5">Collect your Starlight reward</p>
                            </div>
                            <button type="button" data-claim-zone-starlight="${escapeHtml(zoneId)}" class="moment-collect-btn is-starlight shrink-0">
                                ${STARLIGHT_ICON}
                                <span>Collect +1</span>
                            </button>
                        </div>
                    `);
                } else if (zoneStarlightClaimed) {
                    parts.push(`
                        <div class="lt-moment-banner">
                            <span class="lt-moment-copy">Area Starlight collected</span>
                            <span class="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#9bc4ff] tabular-nums shrink-0">${STARLIGHT_ICON}+1</span>
                        </div>
                    `);
                } else {
                    parts.push(`
                        <div class="lt-moment-banner">
                            <span class="lt-moment-copy">Find all ${moments.length} area moments for +1 Starlight</span>
                            <span class="text-[11.5px] font-medium text-[#e9c983] tabular-nums shrink-0">${foundCount} / ${moments.length}</span>
                        </div>
                    `);
                }
            }

            this.elBanner.innerHTML = parts.join('');
            this.elBanner.classList.toggle('hidden', parts.length === 0);
        }

        if (!this.elList) return;

        if (this.activeTab === 'winter') {
            this.elList.innerHTML = CHRISTMAS_MOMENTS.map((wm) => {
                const discovered = unlockedIds.has(wm.id);
                return `
                    <div class="lt-moment-card ${discovered ? 'is-found' : ''}">
                        <div class="flex items-center justify-between gap-2">
                            <span class="lt-moment-title ${discovered ? 'text-[#fff3cf]' : 'text-white/65'}">${discovered ? escapeHtml(wm.title) : 'Unrecorded Winter Moment'}</span>
                            <span class="moment-dot ${discovered ? 'found' : ''} shrink-0"></span>
                        </div>
                        <p class="lt-moment-copy mt-1.5 ${discovered ? 'italic text-white/82' : 'text-white/48'}">
                            ${discovered ? escapeHtml(wm.journalEntry) : escapeHtml(wm.journalHint)}
                        </p>
                        ${discovered ? `<span class="lt-moment-reward mt-2.5">${escapeHtml(wm.reward.label)}</span>` : ''}
                    </div>`;
            }).join('');
            return;
        }

        if (this.activeTab === 'relics') {
            const foundRelics = valleyArtifactsFound
                ? VALLEY_ARTIFACTS.filter((a) => valleyArtifactsFound.has(a.id))
                : [];
            if (foundRelics.length === 0) {
                this.elList.innerHTML = `
                    <div class="lt-moment-card sm:col-span-2 text-center py-6">
                        <p class="lt-moment-copy italic text-white/60">No valley relics uncovered yet. Explore the Sunken Valley to find forgotten keepsakes.</p>
                    </div>`;
                return;
            }
            this.elList.innerHTML = foundRelics
                .map(
                    (a) => `
                    <div class="lt-moment-card is-relic">
                        <div class="flex items-center justify-between gap-2">
                            <span class="lt-moment-title text-[#eafffb]">${escapeHtml(a.title)}</span>
                            <span class="lt-moment-pill is-relic tabular-nums">Lv ${a.level}</span>
                        </div>
                        <p class="lt-moment-copy italic text-white/78 mt-1.5">${escapeHtml(a.vignette)}</p>
                    </div>`,
                )
                .join('');
            return;
        }

        // Default tab: Area Moments
        if (moments.length === 0) {
            this.elList.innerHTML = `
                <div class="lt-moment-card sm:col-span-2 text-center py-6">
                    <p class="lt-moment-copy italic text-white/65">
                        Open water stretches quietly toward the horizon. Return across the pier to revisit Terrace Meadow's moments.
                    </p>
                </div>`;
            return;
        }

        this.elList.innerHTML = moments
            .map((m) => {
                const discovered = unlockedIds.has(m.id);
                const claimed = claimedIds.has(m.id);
                if (discovered && !claimed) {
                    return `
                        <div class="lt-moment-card is-claimable">
                            <div>
                                <div class="flex items-center justify-between gap-2">
                                    <span class="lt-moment-title text-[#fff3cf]">${escapeHtml(m.title)}</span>
                                    <span class="w-2 h-2 rounded-full bg-[#ff5a52] shadow-[0_0_6px_rgba(255,90,82,0.85)] shrink-0"></span>
                                </div>
                                <p class="lt-moment-copy italic text-white/82 mt-1.5">${escapeHtml(m.poem)}</p>
                            </div>
                            <div class="flex justify-end mt-2.5">
                                <button type="button" data-claim-moment="${escapeHtml(m.id)}" class="moment-collect-btn">
                                    ${SUNMOTE_ICON}
                                    <span>Collect +1</span>
                                </button>
                            </div>
                        </div>`;
                }
                return `
                    <div class="lt-moment-card ${discovered ? 'is-found' : ''}">
                        <div class="flex items-center justify-between gap-2">
                            <span class="lt-moment-title ${discovered ? 'text-[#f8e7be]' : 'text-white/65'}">${discovered ? escapeHtml(m.title) : 'Unrecorded Moment'}</span>
                            <span class="moment-dot ${discovered ? 'found' : ''} shrink-0"></span>
                        </div>
                        <p class="lt-moment-copy mt-1.5 ${discovered ? 'italic text-white/82' : 'text-white/48'}">
                            ${discovered ? escapeHtml(m.poem) : escapeHtml(m.hint)}
                        </p>
                    </div>`;
            })
            .join('');
    }
}
