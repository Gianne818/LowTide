export type ConsoleGameId = 'tide_runner';

export interface ConsoleGameDefinition {
    readonly id: ConsoleGameId;
    readonly cartridgeNo: string;
    readonly title: string;
    readonly subtitle: string;
    readonly description: string;
    readonly accentHex: string;
    readonly badge: string;
    readonly controlsHint: string;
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
        title: 'Tide Runner',
        subtitle: '3-lane coastal boardwalk sprint',
        description:
            'Race across shifting day-and-night biomes every kilometer, leaping boulders & paper boats and sliding under bamboo arches.',
        accentHex: '#7cf7e4',
        badge: 'Endless Runner',
        controlsHint: 'Swipe or ← → lanes · ↑ / Space jump · ↓ slide',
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
