import type { AudioEngine } from '../environment/AudioEngine';
import type { ConsoleGameId } from '../minigames/consoleGames';

export type GuideGameId =
    | 'lantern_drop'
    | 'tide_sort'
    | 'tide_flood'
    | 'tide_flip'
    | 'tide_fleet'
    | 'rune_guess'
    | 'drift_dots'
    | 'drift_checkers';

const GUIDE_GAME_SET = new Set<ConsoleGameId>([
    'lantern_drop',
    'tide_sort',
    'tide_flood',
    'tide_flip',
    'tide_fleet',
    'rune_guess',
    'drift_dots',
    'drift_checkers',
]);

export function hasInteractiveGuide(gameId: ConsoleGameId): gameId is GuideGameId {
    return GUIDE_GAME_SET.has(gameId);
}

interface QuickRulesMeta {
    readonly title: string;
    readonly rules: readonly string[];
    readonly controls: string;
}

const GUIDE_META: Record<GuideGameId, QuickRulesMeta> = {
    lantern_drop: {
        title: 'Lantern Drop',
        rules: [
            'Drop matching orbs together to fuse them into larger tiers, up to a Moon Lantern.',
            'Keep stacked orbs below the top dashed line or the jar overflows.',
            'Quick chain merges build combo points.',
        ],
        controls: 'Drag or ← → to aim · Release / Space to drop',
    },
    tide_sort: {
        title: 'Tide Sort',
        rules: [
            'Pour the top color layer into an empty vial or onto the same color with room.',
            'Sort every vial so each holds one pure color to clear the level.',
        ],
        controls: 'Tap a vial to lift · Tap another to pour',
    },
    tide_flood: {
        title: 'Tide Flood',
        rules: [
            'Every turn floods outward from the marked top-left corner into matching neighbors.',
            'Unify the entire board in one color before running out of moves.',
        ],
        controls: 'Tap pigment swatches (or keys 1–6)',
    },
    tide_flip: {
        title: 'Tide Flip',
        rules: [
            'Place a shell to sandwich one or more rival shells between yours and flip them.',
            'Corners can never be flipped back. Most shells when the board fills wins.',
        ],
        controls: 'Tap any highlighted square to place & flip',
    },
    tide_fleet: {
        title: 'Tide Fleet',
        rules: [
            'Arrange or shuffle your 4 coastal vessels, then press Set Sail to start.',
            'Take turns firing lantern flares into the fog grid. Sink all 4 rival ships first.',
        ],
        controls: 'Drag/shuffle ships · Tap enemy grid to fire',
    },
    rune_guess: {
        title: 'Rune Guess',
        rules: [
            'Roles swap across 4 rounds: the Keeper picks a secret word and hint while the Guesser guesses letters.',
            'Each wrong letter raises the tide and dims one of 6 lanterns. Solve before high tide to score.',
            'Keeper scores 120 pts if the tide washes out the lanterns.',
        ],
        controls: 'Tap cards or type a word · Tap or press A–Z to guess',
    },
    drift_dots: {
        title: 'Drift Dots',
        rules: [
            'Draw edges between neighboring pier posts to enclose lantern boxes.',
            'Closing a box scores a point and immediately grants an extra turn.',
            'Most lit boxes when every edge is filled wins.',
        ],
        controls: 'Tap an open edge between two posts',
    },
    drift_checkers: {
        title: 'Drift Checkers',
        rules: [
            'Move diagonally forward. Jumps over rival discs are mandatory and can chain into multi-jumps.',
            'Reach the far shore to crown a King, which moves and jumps in all 4 diagonal directions.',
        ],
        controls: 'Tap a piece, then a glowing square to move or jump',
    },
};

export class ConsoleGuideOverlay {
    private readonly root: HTMLElement | null;
    private readonly elTitle: HTMLElement | null;
    private readonly elRules: HTMLElement | null;
    private readonly elControls: HTMLElement | null;
    private readonly btnDone: HTMLButtonElement | null;

    constructor(_audio: AudioEngine) {
        this.root = document.getElementById('console-guide-overlay');
        this.elTitle = document.getElementById('console-guide-title');
        this.elRules = document.getElementById('console-guide-rules');
        this.elControls = document.getElementById('console-guide-controls');
        this.btnDone = document.getElementById('btn-console-guide-done') as HTMLButtonElement | null;

        this.btnDone?.addEventListener('click', () => this.close());
        document.getElementById('btn-console-guide-close')?.addEventListener('click', () => this.close());
        this.root?.addEventListener('click', (e) => {
            if (e.target === this.root) this.close();
        });
    }

    public isOpen(): boolean {
        return Boolean(this.root && !this.root.classList.contains('hidden'));
    }

    public open(gameId: ConsoleGameId): void {
        if (!hasInteractiveGuide(gameId) || !this.root) return;
        const meta = GUIDE_META[gameId];

        if (this.elTitle) this.elTitle.textContent = meta.title;
        if (this.elRules) {
            this.elRules.innerHTML = '';
            for (const rule of meta.rules) {
                const li = document.createElement('li');
                li.className = 'flex items-start gap-2.5';
                const dot = document.createElement('span');
                dot.className = 'w-1.5 h-1.5 rounded-full bg-[#7cf7e4]/80 mt-[6px] shrink-0';
                const text = document.createElement('span');
                text.textContent = rule;
                li.append(dot, text);
                this.elRules.appendChild(li);
            }
        }
        if (this.elControls) this.elControls.textContent = meta.controls;
        if (this.btnDone) this.btnDone.textContent = 'Got it';

        this.root.classList.remove('hidden');
    }

    public close(): void {
        this.root?.classList.add('hidden');
    }
}
