export type ConsoleGameId =
    | 'tide_runner'
    | 'lantern_drop'
    | 'sand_sketch'
    | 'pier_stack'
    | 'tide_sort'
    | 'tide_flood'
    | 'shell_smash'
    | 'tide_flip'
    | 'pearl_four'
    | 'tide_fleet'
    | 'tide_slide'
    | 'drift_break'
    | 'drift_fit'
    | 'rune_guess'
    | 'drift_dots'
    | 'drift_checkers';

export type ConsoleGameIconKey =
    | 'wave'
    | 'lantern'
    | 'pencil'
    | 'layers'
    | 'flask'
    | 'droplet'
    | 'puck'
    | 'flip'
    | 'four'
    | 'ship'
    | 'slide'
    | 'paddle'
    | 'blocks'
    | 'rune'
    | 'dots'
    | 'checkers';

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
    currentLevel?: number;
    maxUnlockedLevel?: number;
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
    {
        id: 'pier_stack',
        cartridgeNo: '04',
        iconKey: 'layers',
        title: 'Pier Stack',
        subtitle: 'One-tap coastal tower builder',
        description:
            'Drop drifting driftwood planks into the twilight sky. Overhang slices away; perfect drops chime, boost streaks, and widen your pier.',
        accentHex: '#e8a87c',
        badge: 'Timing Arcade',
        controlsHint: 'Tap / Click / Space to drop plank',
    },
    {
        id: 'tide_sort',
        cartridgeNo: '05',
        iconKey: 'flask',
        title: 'Tide Sort',
        subtitle: 'Bioluminescent tide-vial color sort',
        description:
            'Pour glowing sea-glass liquids between tide vials until every vial holds one pure color. Relaxing infinite levels with undo.',
        accentHex: '#7ce3d2',
        badge: 'Color Puzzle',
        controlsHint: 'Tap a vial to pick up · Tap another to pour',
    },
    {
        id: 'tide_flood',
        cartridgeNo: '06',
        iconKey: 'droplet',
        title: 'Tide Flood',
        subtitle: 'Coastal mosaic color-flood puzzle',
        description:
            'Tap coastal pigments to flood-fill from the top-left corner and unify the entire mosaic before running out of moves.',
        accentHex: '#f5a9b8',
        badge: 'Color Strategy',
        controlsHint: 'Tap pigment swatches (or keys 1–6) to flood',
    },
    {
        id: 'shell_smash',
        cartridgeNo: '07',
        iconKey: 'puck',
        title: 'Shell Smash',
        subtitle: '1v1 tidepool air hockey duel',
        description:
            'Real-time paddle duel on a glowing tidepool rink. Bank the pearl puck off the rails — first to 7 goals wins.',
        accentHex: '#7cf7e4',
        badge: '2P · Real-Time',
        controlsHint: 'Drag paddle on your half to strike the puck',
        multiplayer: true,
    },
    {
        id: 'tide_flip',
        cartridgeNo: '08',
        iconKey: 'flip',
        title: 'Tide Flip',
        subtitle: 'Coastal Othello / Reversi',
        description:
            'Outflank and flip light & dark shells across an 8×8 driftwood board. Most shells when the board fills wins.',
        accentHex: '#f5c84c',
        badge: '2P · Strategy',
        controlsHint: 'Tap a highlighted square to place & flip shells',
        multiplayer: true,
    },
    {
        id: 'pearl_four',
        cartridgeNo: '09',
        iconKey: 'four',
        title: 'Pearl Four',
        subtitle: 'Cloak-tinted Connect Four',
        description:
            'Drop glowing pearls tinted in your LowTide cloak color. First wanderer to link 4 in a row wins.',
        accentHex: '#f7a69c',
        badge: '2P · Classic',
        controlsHint: 'Tap any column to drop your pearl',
        multiplayer: true,
    },
    {
        id: 'tide_fleet',
        cartridgeNo: '10',
        iconKey: 'ship',
        title: 'Tide Fleet',
        subtitle: 'Fog-of-war coastal Battleship',
        description:
            'Hide your coastal boats in the mist and launch lantern flares to sink your rival’s fleet first.',
        accentHex: '#89b8ff',
        badge: '2P · Tactics',
        controlsHint: 'Arrange fleet · Tap enemy fog grid to fire flares',
        multiplayer: true,
    },
    {
        id: 'tide_slide',
        cartridgeNo: '11',
        iconKey: 'slide',
        title: 'Tide Slide',
        subtitle: 'Coastal 2048 tile merge',
        description:
            'Slide glowing coastal tiles together across wet slate to merge matching tiers up to 2048 and beyond.',
        accentHex: '#7ce3d2',
        badge: 'Tile Merge',
        controlsHint: 'Swipe or Arrow / WASD keys · Z undo',
    },
    {
        id: 'drift_break',
        cartridgeNo: '12',
        iconKey: 'paddle',
        title: 'Drift Break',
        subtitle: 'Moonlit tidepool brick breaker',
        description:
            'Bounce a glowing Sunmote pearl off your driftwood skiff to shatter sea-glass brick formations and catch tide power-ups.',
        accentHex: '#f5c84c',
        badge: 'Brick Arcade',
        controlsHint: 'Drag or ← → paddle · Tap / Space launch',
    },
    {
        id: 'drift_fit',
        cartridgeNo: '13',
        iconKey: 'blocks',
        title: 'Drift Fit',
        subtitle: '8×8 coastal block-fit puzzle',
        description:
            'Place driftwood shapes onto an 8×8 slate board to clear full rows and columns in shimmering tidal combos.',
        accentHex: '#e8a87c',
        badge: 'Block Puzzle',
        controlsHint: 'Drag or tap pieces from tray onto the board',
    },
    {
        id: 'rune_guess',
        cartridgeNo: '14',
        iconKey: 'rune',
        title: 'Rune Guess',
        subtitle: '2-player word & tide hangman',
        description:
            'One wanderer sets a secret word and hint while the other guesses letters before the moonlit tide washes over the lantern tower.',
        accentHex: '#89b8ff',
        badge: '2P · Word Guess',
        controlsHint: 'Pick or type a word · Guess letters before high tide',
        multiplayer: true,
    },
    {
        id: 'drift_dots',
        cartridgeNo: '15',
        iconKey: 'dots',
        title: 'Drift Dots',
        subtitle: 'Coastal Dots & Boxes',
        description:
            'Link driftwood pier posts to close lantern boxes and earn extra turns. Most lit boxes wins the bay.',
        accentHex: '#f5a9b8',
        badge: '2P · Territory',
        controlsHint: 'Tap an edge between two posts to connect',
        multiplayer: true,
    },
    {
        id: 'drift_checkers',
        cartridgeNo: '16',
        iconKey: 'checkers',
        title: 'Drift Checkers',
        subtitle: 'Classic 8×8 coastal checkers',
        description:
            'Slide and leap cloak-tinted sea-glass discs across an 8×8 driftwood board. Chain jumps and reach the far shore to crown kings.',
        accentHex: '#7cf7e4',
        badge: '2P · Checkers',
        controlsHint: 'Tap a piece, then a glowing square to move or jump',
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
        currentLevel: 1,
        maxUnlockedLevel: 1,
    };
}
