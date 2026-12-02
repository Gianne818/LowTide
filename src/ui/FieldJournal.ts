import type { MomentEntry } from '../zones/ZoneTypes';

export interface FieldJournalCallbacks {
    readonly onClose: () => void;
}

export class FieldJournal {
    private readonly elModal = document.getElementById('journal-modal');
    private readonly elList = document.getElementById('journal-list');
    private readonly elMomentsLabel = document.getElementById('moments-label');
    private readonly elDotsWrap = document.getElementById('moments-dots');

    constructor(callbacks: FieldJournalCallbacks) {
        document.getElementById('btn-close-journal')?.addEventListener('click', callbacks.onClose);
    }

    public isOpen(): boolean {
        return this.elModal?.classList.contains('panel-visible') ?? false;
    }

    public setOpen(open: boolean): void {
        if (!this.elModal) return;
        this.elModal.classList.toggle('panel-visible', open);
        this.elModal.classList.toggle('panel-hidden', !open);
    }

    public render(moments: readonly MomentEntry[], unlockedIds: ReadonlySet<string>): void {
        let foundCount = 0;
        for (const m of moments) {
            if (unlockedIds.has(m.id)) foundCount++;
        }

        if (this.elMomentsLabel) {
            this.elMomentsLabel.textContent = `Moments ${foundCount}/${moments.length}`;
        }

        if (this.elDotsWrap) {
            this.elDotsWrap.innerHTML = moments
                .map(
                    (m, idx) =>
                        `<span class="moment-dot ${unlockedIds.has(m.id) ? 'found' : ''}" data-dot="${idx}"></span>`,
                )
                .join('');
        }

        if (this.elList) {
            if (moments.length === 0) {
                this.elList.innerHTML = `
            <div class="rounded-xl p-3 border bg-white/5 border-white/10">
              <p class="text-[11px] leading-relaxed text-white/60 italic">
                Open water stretches quietly toward the horizon. Return across the pier to revisit Terrace Meadow's moments.
              </p>
            </div>
          `;
                return;
            }
            this.elList.innerHTML = moments
                .map((m) => {
                    const discovered = unlockedIds.has(m.id);
                    return `
            <div class="rounded-xl p-3 border ${discovered ? 'bg-white/10 border-[#e9c983]/35' : 'bg-white/5 border-white/10'}">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-medium ${discovered ? 'text-[#f8e7be]' : 'text-white/65'}">${discovered ? m.title : 'Unrecorded Moment'}</span>
                <span class="moment-dot ${discovered ? 'found' : ''}"></span>
              </div>
              <p class="text-[11px] leading-relaxed mt-1.5 ${discovered ? 'text-white/80 italic' : 'text-white/45'}">
                ${discovered ? m.poem : m.hint}
              </p>
            </div>
          `;
                })
                .join('');
        }
    }
}