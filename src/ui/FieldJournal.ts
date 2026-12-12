import { VALLEY_ARTIFACTS } from '../assets/palettes/cosmetics';
import { CHRISTMAS_MOMENTS } from '../data/christmasMoments';
import type { MomentEntry, ZoneId } from '../zones/ZoneTypes';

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

    constructor(callbacks: FieldJournalCallbacks) {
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

    public render(view: FieldJournalView): void {
        const {
            zoneId,
            moments,
            unlockedIds,
            claimedIds,
            zoneStarlightClaimed,
            otherUnclaimedSunmotes,
            otherUnclaimedStarlight,
        } = view;

        let foundCount = 0;
        for (const m of moments) {
            if (unlockedIds.has(m.id)) foundCount++;
        }

        if (this.elMomentsSummary) {
            this.elMomentsSummary.textContent = `${foundCount} / ${moments.length}`;
        }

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
                    <div class="rounded-xl p-3 border bg-white/8 border-[#e9c983]/35 flex items-center justify-between gap-3">
                        <div class="min-w-0">
                            <div class="text-xs font-medium text-[#f8e7be]">Gathered in other areas</div>
                            <p class="text-[11px] text-white/70 mt-0.5">${counts.join(' · ')} waiting to be collected</p>
                        </div>
                        <button type="button" data-claim-other-rewards="1" class="moment-collect-btn">
                            ${otherUnclaimedStarlight > 0 ? STARLIGHT_ICON : SUNMOTE_ICON}
                            <span>Collect</span>
                        </button>
                    </div>
                `);
            }

            if (moments.length > 0) {
                const allFound = foundCount === moments.length;
                if (allFound && !zoneStarlightClaimed) {
                    parts.push(`
                        <div class="rounded-xl p-3 border bg-[#547eff]/14 border-[#89b8ff]/45 flex items-center justify-between gap-3">
                            <div class="min-w-0">
                                <div class="text-xs font-medium text-[#e6f2ff]">All area moments found</div>
                                <p class="text-[11px] text-[#bfd9ff]/80 mt-0.5">Collect your Starlight reward</p>
                            </div>
                            <button type="button" data-claim-zone-starlight="${escapeHtml(zoneId)}" class="moment-collect-btn is-starlight">
                                ${STARLIGHT_ICON}
                                <span>Collect +1</span>
                            </button>
                        </div>
                    `);
                } else if (zoneStarlightClaimed) {
                    parts.push(`
                        <div class="rounded-xl p-2.5 px-3 border bg-white/5 border-white/10 flex items-center justify-between gap-3">
                            <span class="text-[11px] text-white/60">Area Starlight collected</span>
                            <span class="text-[11px] font-medium text-[#9bc4ff] tabular-nums">+1 Starlight</span>
                        </div>
                    `);
                } else {
                    parts.push(`
                        <div class="rounded-xl p-2.5 px-3 border bg-white/5 border-white/10 flex items-center justify-between gap-3">
                            <span class="text-[11px] text-white/60">Find all ${moments.length} moments in this area for +1 Starlight</span>
                            <span class="text-[11px] font-medium text-[#e9c983] tabular-nums">${foundCount} / ${moments.length}</span>
                        </div>
                    `);
                }
            }

            this.elBanner.innerHTML = parts.join('');
            this.elBanner.classList.toggle('hidden', parts.length === 0);
        }

        if (this.elList) {
            const winterFoundCount = CHRISTMAS_MOMENTS.filter((m) => unlockedIds.has(m.id)).length;
            const winterSectionHtml = `
                <div class="pt-3 mt-2 border-t border-white/10 space-y-2">
                    <div class="flex items-center justify-between px-0.5">
                        <span class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#e9c983]/85">Winter Moments</span>
                        <span class="text-[11px] text-white/55 tabular-nums">${winterFoundCount} / ${CHRISTMAS_MOMENTS.length}</span>
                    </div>
                    ${CHRISTMAS_MOMENTS.map((wm) => {
                        const discovered = unlockedIds.has(wm.id);
                        return `
                    <div class="rounded-xl p-3 border ${discovered ? 'bg-[#e9c983]/10 border-[#e9c983]/35' : 'bg-white/5 border-white/10'}">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-medium ${discovered ? 'text-[#fff3cf]' : 'text-white/65'}">${discovered ? escapeHtml(wm.title) : 'Unrecorded Winter Moment'}</span>
                            <span class="moment-dot ${discovered ? 'found' : ''}"></span>
                        </div>
                        <p class="text-[11px] leading-relaxed mt-1.5 ${discovered ? 'text-white/80 italic' : 'text-white/45'}">
                            ${discovered ? escapeHtml(wm.journalEntry) : escapeHtml(wm.journalHint)}
                        </p>
                        ${discovered ? `<p class="text-[10.5px] text-[#e9c983]/80 mt-1.5">${escapeHtml(wm.reward.label)}</p>` : ''}
                    </div>`;
                    }).join('')}
                </div>
            `;

            if (moments.length === 0) {
                this.elList.innerHTML = `
            <div class="rounded-xl p-3 border bg-white/5 border-white/10">
              <p class="text-[11px] leading-relaxed text-white/60 italic">
                Open water stretches quietly toward the horizon. Return across the pier to revisit Terrace Meadow's moments.
              </p>
            </div>
          ` + winterSectionHtml;
                return;
            }
            this.elList.innerHTML = moments
                .map((m) => {
                    const discovered = unlockedIds.has(m.id);
                    const claimed = claimedIds.has(m.id);
                    if (discovered && !claimed) {
                        return `
            <div class="rounded-xl p-3 border bg-[#e9c983]/12 border-[#e9c983]/50 flex flex-col justify-between gap-2.5">
              <div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-medium text-[#fff3cf]">${escapeHtml(m.title)}</span>
                  <span class="w-2 h-2 rounded-full bg-[#ff5a52] shadow-[0_0_6px_rgba(255,90,82,0.85)] shrink-0"></span>
                </div>
                <p class="text-[11px] leading-relaxed mt-1.5 text-white/80 italic">
                  ${escapeHtml(m.poem)}
                </p>
              </div>
              <div class="flex justify-end">
                <button type="button" data-claim-moment="${escapeHtml(m.id)}" class="moment-collect-btn">
                  ${SUNMOTE_ICON}
                  <span>Collect +1</span>
                </button>
              </div>
            </div>
          `;
                    }
                    return `
            <div class="rounded-xl p-3 border ${discovered ? 'bg-white/10 border-[#e9c983]/35' : 'bg-white/5 border-white/10'}">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-medium ${discovered ? 'text-[#f8e7be]' : 'text-white/65'}">${discovered ? escapeHtml(m.title) : 'Unrecorded Moment'}</span>
                <span class="moment-dot ${discovered ? 'found' : ''}"></span>
              </div>
              <p class="text-[11px] leading-relaxed mt-1.5 ${discovered ? 'text-white/80 italic' : 'text-white/45'}">
                ${discovered ? escapeHtml(m.poem) : escapeHtml(m.hint)}
              </p>
            </div>
          `;
                })
                .join('');

            const foundRelics = view.valleyArtifactsFound;
            if (foundRelics && foundRelics.size > 0) {
                const relicsHtml = VALLEY_ARTIFACTS.filter((a) => foundRelics.has(a.id))
                    .map(
                        (a) => `
            <div class="rounded-xl p-3 border bg-[#7cf7e4]/8 border-[#7cf7e4]/25">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-medium text-[#eafffb]">${escapeHtml(a.title)}</span>
                <span class="text-[10px] uppercase tracking-[0.12em] text-[#7cf7e4]/80 tabular-nums">Level ${a.level}</span>
              </div>
              <p class="text-[11px] leading-relaxed mt-1.5 text-white/75 italic">${escapeHtml(a.vignette)}</p>
            </div>
          `,
                    )
                    .join('');
                if (relicsHtml) {
                    this.elList.innerHTML += `
            <div class="pt-2 mt-2 border-t border-white/10 space-y-2">
              <div class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7cf7e4]/80">Valley Relics (${foundRelics.size} / ${VALLEY_ARTIFACTS.length})</div>
              ${relicsHtml}
            </div>
          `;
                }
            }
            this.elList.innerHTML += winterSectionHtml;
        }
    }
}
