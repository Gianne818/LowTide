import type { AudioEngine } from '../environment/AudioEngine';
import type { ConsoleGameId } from '../minigames/consoleGames';

const SEEN_KEY = 'lowtide_console_guides_v1';

export type GuideGameId =
    | 'lantern_drop'
    | 'tide_sort'
    | 'tide_flood'
    | 'tide_flip'
    | 'tide_fleet';

const GUIDE_GAME_SET = new Set<ConsoleGameId>([
    'lantern_drop',
    'tide_sort',
    'tide_flood',
    'tide_flip',
    'tide_fleet',
]);

export function hasInteractiveGuide(gameId: ConsoleGameId): gameId is GuideGameId {
    return GUIDE_GAME_SET.has(gameId);
}

interface GuideMeta {
    readonly title: string;
    readonly goal: string;
    readonly tryPrompt: string;
    readonly doneText: string;
}

const GUIDE_META: Record<GuideGameId, GuideMeta> = {
    lantern_drop: {
        title: 'Lantern Drop',
        goal: 'Drop matching orbs together to fuse bigger tiers up to a Moon Lantern. Keep below the top dashed line.',
        tryPrompt: 'Tap the glowing Sunmote to drop and fuse it.',
        doneText: 'Fused into Sea Glass! Chain merges build combos.',
    },
    tide_sort: {
        title: 'Tide Sort',
        goal: 'Pour matching top colors between vials until each vial holds one pure color.',
        tryPrompt: 'Tap Vial 1, then tap Vial 2 to pour Seafoam.',
        doneText: 'Vial sorted! You can pour into empty vials or matching tops.',
    },
    tide_flood: {
        title: 'Tide Flood',
        goal: 'Pick pigments to flood-fill from the marked top-left corner and unify the whole board before moves run out.',
        tryPrompt: 'Tap Coral, then Seafoam to flood this 3×3 board.',
        doneText: 'Board unified! Fewer moves earn bigger bonuses.',
    },
    tide_flip: {
        title: 'Tide Flip',
        goal: 'Sandwich rival shells between yours to flip them. Most shells when the board fills wins.',
        tryPrompt: 'Tap the glowing square to outflank and flip both dark shells.',
        doneText: 'Flipped! Corners cannot be recaptured.',
    },
    tide_fleet: {
        title: 'Tide Fleet',
        goal: 'Shuffle your 4 boats and Set Sail, then tap fog tiles to launch lantern flares and sink rival ships.',
        tryPrompt: 'Tap both glowing fog tiles to hit and sink the hidden Skiff.',
        doneText: 'Skiff sunk! Sink all 4 rival vessels first to win.',
    },
};

export class ConsoleGuideOverlay {
    private readonly root: HTMLElement | null;
    private readonly elTitle: HTMLElement | null;
    private readonly elGoal: HTMLElement | null;
    private readonly elStage: HTMLElement | null;
    private readonly elHint: HTMLElement | null;
    private readonly btnDone: HTMLButtonElement | null;
    private readonly audio: AudioEngine;

    private seen = new Set<string>();
    private activeGameId: GuideGameId | null = null;
    private completed = false;

    private sortSelected: number | null = null;
    private floodGrid: number[] = [];
    private fleetHits = new Set<number>();

    constructor(audio: AudioEngine) {
        this.audio = audio;
        this.root = document.getElementById('console-guide-overlay');
        this.elTitle = document.getElementById('console-guide-title');
        this.elGoal = document.getElementById('console-guide-goal');
        this.elStage = document.getElementById('console-guide-stage');
        this.elHint = document.getElementById('console-guide-hint');
        this.btnDone = document.getElementById('btn-console-guide-done') as HTMLButtonElement | null;

        this.loadSeen();
        this.btnDone?.addEventListener('click', () => this.close());
        document.getElementById('btn-console-guide-close')?.addEventListener('click', () => this.close());
    }

    public isOpen(): boolean {
        return Boolean(this.root && !this.root.classList.contains('hidden'));
    }

    public hasSeen(gameId: GuideGameId): boolean {
        return this.seen.has(gameId);
    }

    public openIfUnseen(gameId: ConsoleGameId): void {
        if (!hasInteractiveGuide(gameId) || this.seen.has(gameId)) return;
        this.open(gameId);
    }

    public open(gameId: ConsoleGameId): void {
        if (!hasInteractiveGuide(gameId) || !this.root) return;
        this.activeGameId = gameId;
        this.completed = false;
        this.sortSelected = null;
        // 0=Gold, 1=Coral, 2=Seafoam
        this.floodGrid = [0, 1, 1, 0, 1, 2, 2, 2, 2];
        this.fleetHits.clear();
        this.markSeen(gameId);

        const meta = GUIDE_META[gameId];
        if (this.elTitle) this.elTitle.textContent = meta.title;
        if (this.elGoal) this.elGoal.textContent = meta.goal;
        if (this.elHint) {
            this.elHint.textContent = meta.tryPrompt;
            this.elHint.className = 'text-[12px] text-[#7cf7e4] leading-snug mb-4 min-h-[32px]';
        }
        if (this.btnDone) this.btnDone.textContent = 'Skip';

        this.renderStage();
        this.root.classList.remove('hidden');
    }

    public close(): void {
        this.root?.classList.add('hidden');
        this.activeGameId = null;
    }

    private completeDemo(): void {
        if (this.completed || !this.activeGameId) return;
        this.completed = true;
        const meta = GUIDE_META[this.activeGameId];
        if (this.elHint) {
            this.elHint.textContent = meta.doneText;
            this.elHint.className = 'text-[12px] text-[#f5c84c] font-medium leading-snug mb-4 min-h-[32px]';
        }
        if (this.btnDone) this.btnDone.textContent = 'Got it — Play';
        this.audio.playMilestoneCue();
        navigator.vibrate?.(8);
    }

    private renderStage(): void {
        if (!this.elStage || !this.activeGameId) return;
        const gid = this.activeGameId;

        if (gid === 'lantern_drop') {
            this.elStage.innerHTML = this.completed
                ? `
                    <div class="flex flex-col items-center gap-2 py-2">
                        <div class="w-14 h-14 rounded-full bg-gradient-to-br from-[#c6fff7] via-[#7ce3d2] to-[#37a999] ring-2 ring-[#7cf7e4]/70 shadow-[0_0_24px_rgba(124,247,228,0.45)] flex items-center justify-center text-[11px] font-semibold text-[#0b2626] transition-transform scale-110">
                            Sea Glass
                        </div>
                        <div class="flex items-center gap-1.5 text-[10px] text-white/55 mt-1">
                            <span class="w-2.5 h-2.5 rounded-full bg-[#b7f5ef]"></span>
                            <span class="w-3 h-3 rounded-full bg-[#ffe285]"></span>
                            <span class="w-3.5 h-3.5 rounded-full bg-[#7ce3d2] ring-1 ring-white"></span>
                            <span class="w-4 h-4 rounded-full bg-[#f7a69c]"></span>
                            <span class="text-white/40">···</span>
                            <span class="w-5 h-5 rounded-full bg-[#fff4cf] shadow-[0_0_8px_rgba(255,244,207,0.7)]"></span>
                        </div>
                    </div>
                `
                : `
                    <div class="flex flex-col items-center gap-2 py-1">
                        <button type="button" data-guide-drop
                            class="w-11 h-11 rounded-full bg-gradient-to-br from-[#fff9df] via-[#ffe285] to-[#e6a932] ring-2 ring-white/80 shadow-[0_0_18px_rgba(245,200,76,0.55)] cursor-pointer hover:scale-105 active:scale-95 transition animate-bounce"
                            aria-label="Drop Sunmote"></button>
                        <div class="w-px h-4 border-l border-dashed border-white/35"></div>
                        <div class="w-11 h-11 rounded-full bg-gradient-to-br from-[#fff9df] via-[#ffe285] to-[#e6a932] opacity-90 ring-1 ring-white/30"></div>
                    </div>
                `;
            this.elStage.querySelector('[data-guide-drop]')?.addEventListener('click', () => {
                this.audio.init();
                this.audio.playGlassKalimbaNote(69);
                this.completeDemo();
                this.renderStage();
            });
            return;
        }

        if (gid === 'tide_sort') {
            const v1 = this.completed ? ['#f2c14e', '#f2c14e'] : ['#f2c14e', '#f2c14e', '#58d9c8'];
            const v2 = this.completed
                ? ['#58d9c8', '#58d9c8', '#58d9c8', '#58d9c8']
                : ['#58d9c8', '#58d9c8', '#58d9c8'];
            const renderVial = (idx: number, layers: string[], label: string): string => {
                const lifted = this.sortSelected === idx ? '-translate-y-2 ring-2 ring-[#7cf7e4]' : 'ring-1 ring-white/25';
                const slots = [0, 1, 2, 3]
                    .map((s) => {
                        const col = layers[3 - s];
                        return `<div class="w-full h-5 ${col ? '' : 'opacity-0'}" style="background:${col ?? 'transparent'}"></div>`;
                    })
                    .join('');
                return `
                    <button type="button" data-guide-vial="${idx}"
                        class="flex flex-col items-center gap-1.5 cursor-pointer group">
                        <div class="w-11 rounded-b-2xl rounded-t-md overflow-hidden bg-white/[0.06] p-0.5 flex flex-col gap-px transition ${lifted}">
                            ${slots}
                        </div>
                        <span class="text-[10.5px] text-white/60">${label}</span>
                    </button>
                `;
            };
            this.elStage.innerHTML = `
                <div class="flex items-end justify-center gap-6 py-2">
                    ${renderVial(1, v1, 'Vial 1')}
                    ${renderVial(2, v2, 'Vial 2')}
                </div>
            `;
            this.elStage.querySelectorAll<HTMLButtonElement>('[data-guide-vial]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    if (this.completed) return;
                    const idx = Number(btn.dataset.guideVial);
                    this.audio.init();
                    if (idx === 1) {
                        this.sortSelected = 1;
                        this.audio.playWaterPlop(1.15, 0.1);
                        this.renderStage();
                    } else if (idx === 2 && this.sortSelected === 1) {
                        this.sortSelected = null;
                        this.audio.playWaterPlop(1.0, 0.14);
                        this.completeDemo();
                        this.renderStage();
                    }
                });
            });
            return;
        }

        if (gid === 'tide_flood') {
            const colors = ['#f2c14e', '#e66e63', '#58d9c8'];
            const names = ['Gold', 'Coral', 'Seafoam'];
            const cells = this.floodGrid
                .map((c, idx) => `
                    <div class="w-8 h-8 rounded-md flex items-center justify-center transition-colors" style="background:${colors[c]}">
                        ${idx === 0 ? '<span class="w-2 h-2 rounded-full bg-white/90"></span>' : ''}
                    </div>
                `)
                .join('');
            const cur = this.floodGrid[0];
            const swatches = colors
                .map((hex, c) => `
                    <button type="button" data-guide-flood="${c}" aria-label="${names[c]}"
                        class="w-8 h-8 rounded-full cursor-pointer transition-transform ${c === cur ? 'opacity-40 ring-2 ring-white' : 'ring-1 ring-white/30 hover:scale-110'}"
                        style="background:${hex}"></button>
                `)
                .join('');
            this.elStage.innerHTML = `
                <div class="flex flex-col items-center gap-3 py-1">
                    <div class="grid grid-cols-3 gap-1 p-1.5 rounded-xl bg-white/[0.06] border border-white/10">
                        ${cells}
                    </div>
                    <div class="flex items-center gap-2.5">${swatches}</div>
                </div>
            `;
            this.elStage.querySelectorAll<HTMLButtonElement>('[data-guide-flood]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    if (this.completed) return;
                    const nextColor = Number(btn.dataset.guideFlood);
                    const oldColor = this.floodGrid[0];
                    if (nextColor === oldColor) return;
                    this.audio.init();
                    this.audio.playGlassKalimbaNote(67 + nextColor * 3);
                    const q = [0];
                    const seen = new Set<number>([0]);
                    while (q.length > 0) {
                        const i = q.pop()!;
                        this.floodGrid[i] = nextColor;
                        const r = Math.floor(i / 3);
                        const c = i % 3;
                        for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
                            if (nr < 0 || nr > 2 || nc < 0 || nc > 2) continue;
                            const ni = nr * 3 + nc;
                            if (!seen.has(ni) && this.floodGrid[ni] === oldColor) {
                                seen.add(ni);
                                q.push(ni);
                            }
                        }
                    }
                    if (this.floodGrid.every((v) => v === this.floodGrid[0])) {
                        this.completeDemo();
                    }
                    this.renderStage();
                });
            });
            return;
        }

        if (gid === 'tide_flip') {
            const slots = this.completed
                ? ['ivory', 'ivory', 'ivory', 'ivory']
                : ['ivory', 'dark', 'dark', 'target'];
            const cells = slots
                .map((kind) => {
                    if (kind === 'ivory') {
                        return `<div class="w-11 h-11 rounded-lg bg-[#16424c] border border-white/10 flex items-center justify-center"><span class="w-7 h-7 rounded-full bg-gradient-to-br from-[#fffdf6] to-[#dfd3b8] shadow-sm"></span></div>`;
                    }
                    if (kind === 'dark') {
                        return `<div class="w-11 h-11 rounded-lg bg-[#16424c] border border-white/10 flex items-center justify-center"><span class="w-7 h-7 rounded-full bg-gradient-to-br from-[#296370] to-[#0d242c] ring-1 ring-[#7cf7e4]/35"></span></div>`;
                    }
                    return `
                        <button type="button" data-guide-flip aria-label="Place Pearl Ivory"
                            class="w-11 h-11 rounded-lg bg-[#1b535e] border border-[#7cf7e4]/70 flex items-center justify-center cursor-pointer hover:bg-[#236572] transition">
                            <span class="w-3.5 h-3.5 rounded-full bg-[#7cf7e4] animate-pulse"></span>
                        </button>
                    `;
                })
                .join('');
            this.elStage.innerHTML = `<div class="flex items-center justify-center gap-1.5 py-3">${cells}</div>`;
            this.elStage.querySelector('[data-guide-flip]')?.addEventListener('click', () => {
                this.audio.init();
                this.audio.playGlassKalimbaNote(74);
                this.completeDemo();
                this.renderStage();
            });
            return;
        }

        if (gid === 'tide_fleet') {
            const shipCells = new Set([2, 3]);
            const cells = Array.from({ length: 8 }, (_, idx) => {
                const isShip = shipCells.has(idx);
                const hit = this.fleetHits.has(idx);
                if (hit && isShip) {
                    return `<div class="w-10 h-10 rounded-lg bg-[#d96254]/30 border border-[#f7a69c]/70 flex items-center justify-center"><span class="w-3.5 h-3.5 rounded-full bg-[#ff9b7d] shadow-[0_0_10px_#ff9b7d]"></span></div>`;
                }
                if (hit) {
                    return `<div class="w-10 h-10 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center"><span class="w-2.5 h-2.5 rounded-full border border-[#7cf7e4]/60"></span></div>`;
                }
                const pulse = isShip ? 'border-[#89b8ff]/70 bg-[#89b8ff]/15' : 'border-white/12 bg-white/[0.06]';
                return `
                    <button type="button" data-guide-fleet="${idx}" aria-label="Fire flare"
                        class="w-10 h-10 rounded-lg border ${pulse} flex items-center justify-center cursor-pointer hover:bg-white/15 transition">
                        ${isShip ? '<span class="w-2 h-2 rounded-full bg-[#89b8ff] animate-pulse"></span>' : ''}
                    </button>
                `;
            }).join('');
            this.elStage.innerHTML = `<div class="grid grid-cols-4 gap-1.5 py-2">${cells}</div>`;
            this.elStage.querySelectorAll<HTMLButtonElement>('[data-guide-fleet]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    if (this.completed) return;
                    const idx = Number(btn.dataset.guideFleet);
                    this.audio.init();
                    this.fleetHits.add(idx);
                    if (shipCells.has(idx)) {
                        this.audio.playLanternTone(true);
                    } else {
                        this.audio.playWaterPlop(0.9, 0.12);
                    }
                    if (this.fleetHits.has(2) && this.fleetHits.has(3)) {
                        this.completeDemo();
                    }
                    this.renderStage();
                });
            });
        }
    }

    private loadSeen(): void {
        try {
            const raw = localStorage.getItem(SEEN_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                for (const id of parsed) {
                    if (typeof id === 'string') this.seen.add(id);
                }
            }
        } catch {
            // ignore
        }
    }

    private markSeen(gameId: GuideGameId): void {
        if (this.seen.has(gameId)) return;
        this.seen.add(gameId);
        try {
            localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(this.seen)));
        } catch {
            // ignore
        }
    }
}
