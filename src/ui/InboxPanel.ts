import type { InboxCategoryEntry } from '../core/specialBoatQuest';
import type { PlayerMailRecord } from '../net/supabaseClient';

export interface InboxPanelCallbacks {
    readonly onReplayQuest: (questId: string) => void;
    readonly onDeleteMail: (mailId: string) => Promise<void>;
}

function formatMailDate(iso: string): string {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export class InboxPanel {
    private readonly elSummary = document.getElementById('inbox-summary');
    private readonly elEmpty = document.getElementById('inbox-empty');
    private readonly elList = document.getElementById('inbox-list');
    private readonly callbacks: InboxPanelCallbacks;
    private readonly expandedIds = new Set<string>(['gianne818_trace_steps']);

    constructor(callbacks: InboxPanelCallbacks) {
        this.callbacks = callbacks;
    }

    public render(
        entries: readonly InboxCategoryEntry[],
        mail: readonly PlayerMailRecord[] = [],
    ): void {
        if (!this.elList || !this.elEmpty || !this.elSummary) return;

        const totalNotes = entries.reduce((sum, e) => sum + e.notes.length, 0) + mail.length;
        this.elSummary.textContent =
            totalNotes === 0
                ? '0 archived'
                : `${totalNotes} item${totalNotes === 1 ? '' : 's'}`;

        if (entries.length === 0 && mail.length === 0) {
            this.elEmpty.classList.remove('hidden');
            this.elList.innerHTML = '';
            return;
        }

        this.elEmpty.classList.add('hidden');
        this.elList.innerHTML = '';

        for (const m of mail) {
            const card = document.createElement('section');
            card.className =
                'rounded-2xl border border-white/12 bg-white/[0.04] overflow-hidden transition-colors';

            const header = document.createElement('div');
            header.className =
                'p-4 flex flex-wrap items-start justify-between gap-3 border-b border-white/8';

            const metaWrap = document.createElement('div');
            metaWrap.className = 'min-w-0 flex-1';

            const topMeta = document.createElement('div');
            topMeta.className = 'flex flex-wrap items-center gap-2';

            const senderBadge = document.createElement('span');
            senderBadge.className =
                'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium tracking-wide bg-[#e9c983]/15 text-[#f8e7be] border border-[#e9c983]/25';
            senderBadge.textContent = `Letter · ${m.senderName}`;
            topMeta.appendChild(senderBadge);

            const dateStr = formatMailDate(m.createdAt);
            if (dateStr) {
                const dateBadge = document.createElement('span');
                dateBadge.className = 'text-[11px] text-white/50 tabular-nums';
                dateBadge.textContent = dateStr;
                topMeta.appendChild(dateBadge);
            }

            if (!m.isRead) {
                const newPill = document.createElement('span');
                newPill.className =
                    'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.12em] bg-[#ffd83b]/18 text-[#ffe68a] border border-[#ffd83b]/30';
                newPill.textContent = 'New';
                topMeta.appendChild(newPill);
            }

            const title = document.createElement('h3');
            title.className = 'serif-title text-[20px] font-medium text-[#fcfaf5] leading-snug mt-1.5';
            title.textContent = m.subject;

            metaWrap.append(topMeta, title);

            const actions = document.createElement('div');
            actions.className = 'flex items-center gap-2 shrink-0';

            const deleteBtn = document.createElement('button');
            deleteBtn.type = 'button';
            deleteBtn.className = 'menu-action-btn';
            deleteBtn.textContent = 'Delete';
            deleteBtn.addEventListener('click', () => {
                deleteBtn.disabled = true;
                void this.callbacks.onDeleteMail(m.id);
            });
            actions.appendChild(deleteBtn);

            header.append(metaWrap, actions);

            const bodyWrap = document.createElement('div');
            bodyWrap.className = 'p-3.5 sm:p-4 bg-black/15';
            const body = document.createElement('p');
            body.className =
                'text-[13.5px] leading-relaxed text-[#f8f5ee]/90 whitespace-pre-wrap break-words';
            body.textContent = m.body;
            bodyWrap.appendChild(body);

            card.append(header, bodyWrap);
            this.elList.appendChild(card);
        }

        for (const entry of entries) {
            const expanded = this.expandedIds.has(entry.id);

            const card = document.createElement('section');
            card.className =
                'rounded-2xl border border-white/12 bg-white/[0.04] overflow-hidden transition-colors';

            const header = document.createElement('div');
            header.className =
                'p-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/8';

            const metaWrap = document.createElement('div');
            metaWrap.className = 'min-w-0 flex-1';

            const topMeta = document.createElement('div');
            topMeta.className = 'flex flex-wrap items-center gap-2';

            const senderBadge = document.createElement('span');
            senderBadge.className =
                'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium tracking-wide bg-[#89b8ff]/15 text-[#b6d7ff] border border-[#89b8ff]/25';
            senderBadge.textContent = `Player · ${entry.sender}`;

            const countBadge = document.createElement('span');
            countBadge.className = 'text-[11px] text-white/50 tabular-nums';
            countBadge.textContent = `${entry.notes.length} notes`;

            topMeta.append(senderBadge, countBadge);

            if (entry.unread) {
                const newPill = document.createElement('span');
                newPill.className =
                    'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.12em] bg-[#ffd83b]/18 text-[#ffe68a] border border-[#ffd83b]/30';
                newPill.textContent = 'New';
                topMeta.appendChild(newPill);
            }

            const title = document.createElement('h3');
            title.className = 'serif-title text-[20px] font-medium text-[#fcfaf5] leading-snug mt-1.5';
            title.textContent = entry.category;

            const subtitle = document.createElement('p');
            subtitle.className = 'text-[12px] text-white/55 mt-0.5';
            subtitle.textContent = entry.subtitle;

            metaWrap.append(topMeta, title, subtitle);

            const actions = document.createElement('div');
            actions.className = 'flex items-center gap-2 shrink-0';

            if (entry.replayQuestId) {
                const replayBtn = document.createElement('button');
                replayBtn.type = 'button';
                replayBtn.className = 'menu-action-btn is-accent';
                replayBtn.textContent = 'Replay Quest';
                replayBtn.addEventListener('click', () => {
                    this.callbacks.onReplayQuest(entry.replayQuestId!);
                });
                actions.appendChild(replayBtn);
            }

            const toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'menu-action-btn';
            toggleBtn.setAttribute('aria-expanded', String(expanded));
            toggleBtn.textContent = expanded ? 'Hide Notes' : 'Read Notes';
            toggleBtn.addEventListener('click', () => {
                if (this.expandedIds.has(entry.id)) {
                    this.expandedIds.delete(entry.id);
                } else {
                    this.expandedIds.add(entry.id);
                }
                this.render(entries, mail);
            });
            actions.appendChild(toggleBtn);

            header.append(metaWrap, actions);
            card.appendChild(header);

            if (expanded) {
                const list = document.createElement('div');
                list.className = 'p-3 sm:p-4 space-y-2.5 bg-black/15';
                entry.notes.forEach((note, idx) => {
                    const row = document.createElement('article');
                    row.className =
                        'rounded-xl p-3 sm:p-3.5 border border-white/8 bg-[#fff9ec]/[0.05]';

                    const noteHead = document.createElement('div');
                    noteHead.className = 'flex items-center justify-between gap-2 mb-1.5';

                    const noteTitle = document.createElement('div');
                    noteTitle.className = 'text-[12.5px] font-medium text-[#ffe6a8]';
                    noteTitle.textContent = note.title;

                    const num = document.createElement('span');
                    num.className = 'text-[11px] text-white/40 tabular-nums';
                    num.textContent = String(idx + 1).padStart(2, '0');

                    noteHead.append(noteTitle, num);

                    const body = document.createElement('p');
                    body.className =
                        'text-[13.5px] leading-relaxed text-[#f8f5ee]/90 whitespace-pre-wrap break-words';
                    body.textContent = note.message;

                    row.append(noteHead, body);
                    list.appendChild(row);
                });
                card.appendChild(list);
            }

            this.elList.appendChild(card);
        }
    }
}
