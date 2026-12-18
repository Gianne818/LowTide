export type ConsoleGameId = 'tide_runner' | 'lantern_drop' | 'sand_sketch';

export type ConsoleGameIconKey = 'wave' | 'lantern' | 'pencil';

export interface ConsoleGameDefinition {
    readonly id: ConsoleGameId;
    readonly cartridgeNo: string;
    readonly iconKey: ConsoleGameIconKey;
    readonly title: string;
    readonly subtitle: string;
    readonly description: string;
    readonly accentHex: string;
    readonly badge: string;
    readonly controlsHint: string;
    readonly multiplayer?: boolean;
}

export interface LocalMinigameRecord {
    bestScore: number;
    bestDistance: number;
    bestSunmotes: number;
    recentScore: number;
    recentDistance: number;
    recentSunmotes: number;
    recentPlayedAt: string | null;
}

export const CONSOLE_GAMES: readonly ConsoleGameDefinition[] = [
    {
        id: 'tide_runner',
        cartridgeNo: '01',
        iconKey: 'wave',
        title: 'Tide Runner',
        subtitle: '3-lane coastal boardwalk sprint',
        description:
            'Race across shifting day-and-night biomes every kilometer, leaping boulders & paper boats and sliding under bamboo arches.',
        accentHex: '#7cf7e4',
        badge: 'Endless Runner',
        controlsHint: 'Swipe or ← → lanes · ↑ / Space jump · ↓ slide',
    },
    {
        id: 'lantern_drop',
        cartridgeNo: '02',
        iconKey: 'lantern',
        title: 'Lantern Drop',
        subtitle: 'Coastal tide-jar merge puzzle',
        description:
            'Drop shells, jellyfish, pearls, and paper boats into a glass tide-jar. Merge matching tiers until you fuse a glowing Moon Lantern.',
        accentHex: '#f5c84c',
        badge: 'Merge Puzzle',
        controlsHint: 'Drag or ← → aim · Release / Space drop',
    },
    {
        id: 'sand_sketch',
        cartridgeNo: '03',
        iconKey: 'pencil',
        title: 'Sand Sketch',
        subtitle: '2-player draw & guess in the sand',
        description:
            'Invite a friend in your room to draw quick-pick prompts in damp coastal sand while the other guesses before the tide rolls in.',
        accentHex: '#89b8ff',
        badge: '2P · Friends',
        controlsHint: 'Draw on sand · Type guesses · Quick-pick prompts',
        multiplayer: true,
    },
] as const;

export function createEmptyMinigameRecord(): LocalMinigameRecord {
    return {
        bestScore: 0,
        bestDistance: 0,
        bestSunmotes: 0,
        recentScore: 0,
        recentDistance: 0,
        recentSunmotes: 0,
        recentPlayedAt: null,
    };
}
