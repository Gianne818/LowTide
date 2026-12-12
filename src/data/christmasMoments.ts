import {
    CHRISTMAS_TREE_ITEM_ID,
    type CloakId,
    type HairId,
} from '../assets/palettes/cosmetics';
import type {
    TreeLightsStyle,
    TreeOrnamentId,
    TreeTopperId,
} from '../assets/prefabs/ChristmasTreeProp';
import type { DiurnalPhase } from '../assets/palettes/timePalettes';
import { FULL_DAY_CYCLE_SECONDS } from '../environment/ResourceSystem';
import type { ZoneId } from '../zones/ZoneTypes';

export type ChristmasSpectacleKind =
    | 'starOverShore'
    | 'hearthGlowPine'
    | 'yuletideWreaths'
    | 'forestSnowfall'
    | 'winterStarAurora'
    | 'silentNightBells';

export interface ChristmasMomentReward {
    readonly kind: 'cloak' | 'hair' | 'headAccessory' | 'prop';
    readonly id: CloakId | HairId | string;
    readonly label: string;
}

export interface ChristmasTreeUnlockBundle {
    readonly ornaments: readonly TreeOrnamentId[];
    readonly lights: readonly TreeLightsStyle[];
    readonly toppers: readonly TreeTopperId[];
}

export interface ChristmasMomentSpec {
    readonly id: string;
    readonly season: 'christmas';
    readonly zoneId: ZoneId;
    readonly zoneDisplayName: string;
    readonly phase: DiurnalPhase;
    /** Which cycle slot (cycleIndex % 3) hosts this moment. */
    readonly cycleSlot: 0 | 1 | 2;
    /** Exact second offset within the 960s diurnal cycle when the cutscene begins. */
    readonly startOffsetSec: number;
    readonly title: string;
    readonly leadInOutside: string;
    readonly leadInInside: string;
    readonly journalHint: string;
    readonly journalEntry: string;
    readonly anchor: { readonly x: number; readonly z: number };
    /** Verified scenic dry vantage point where the Wanderer is placed to view the cutscene. */
    readonly viewerSpot: { readonly x: number; readonly z: number; readonly facing: number };
    readonly spectacleKind: ChristmasSpectacleKind;
    readonly durationSec: number;
    readonly reward: ChristmasMomentReward;
    readonly treeUnlocks: ChristmasTreeUnlockBundle;
}

export const CHRISTMAS_MOMENT_LEAD_IN_SEC = 30;

export const CHRISTMAS_MOMENTS: readonly ChristmasMomentSpec[] = [
    {
        id: 'xmas_hearth_glow_pine',
        season: 'christmas',
        zoneId: 'terraceMeadow',
        zoneDisplayName: 'Terrace Meadow',
        phase: 'golden',
        cycleSlot: 0,
        startOffsetSec: 240, // Golden Hour start
        title: 'Hearth-Glow Pine',
        leadInOutside: 'A winter moment gathers in Terrace Meadow',
        leadInInside: 'A winter moment is about to begin',
        journalHint: 'Visit Terrace Meadow as Golden Hour warms the pines.',
        journalEntry:
            'Amber fairy-lights spiraled up the meadow pines while golden snow-motes drifted silently past the tea pavilion.',
        anchor: { x: -0.9, z: -4.5 },
        viewerSpot: { x: 0.6, z: -0.6, facing: Math.atan2(-1.5, -3.9) },
        spectacleKind: 'hearthGlowPine',
        durationSec: 18,
        reward: {
            kind: 'cloak',
            id: 'winterHearth',
            label: 'Winter Hearth Cloak',
        },
        treeUnlocks: {
            ornaments: ['candyCane', 'gingerbread'],
            lights: [],
            toppers: [],
        },
    },
    {
        id: 'xmas_star_over_shore',
        season: 'christmas',
        zoneId: 'terraceMeadow',
        zoneDisplayName: 'Terrace Meadow',
        phase: 'night',
        cycleSlot: 0,
        startOffsetSec: 720, // Night start
        title: 'The Star Over the Shore',
        leadInOutside: 'A winter moment gathers in Terrace Meadow',
        leadInInside: 'A winter moment is about to begin',
        journalHint: 'Watch the Terrace Meadow pier when Night settles over the bay.',
        journalEntry:
            'A bright winter star rose above the pier, casting soft snowfall across the water and leaving a small evergreen keepsake behind.',
        anchor: { x: 2.8, z: 4.8 },
        viewerSpot: { x: 1.1, z: 2.2, facing: Math.atan2(1.7, 2.6) },
        spectacleKind: 'starOverShore',
        durationSec: 18,
        reward: {
            kind: 'prop',
            id: CHRISTMAS_TREE_ITEM_ID,
            label: 'Placeable Christmas Tree',
        },
        treeUnlocks: {
            ornaments: ['redBauble', 'goldStar'],
            lights: ['warm'],
            toppers: ['goldStar'],
        },
    },
    {
        id: 'xmas_forest_snowfall',
        season: 'christmas',
        zoneId: 'coral_isle_woods',
        zoneDisplayName: 'Coral Isle Woods',
        phase: 'dusk',
        cycleSlot: 1,
        startOffsetSec: 480, // Dusk start
        title: 'First Forest Snowfall',
        leadInOutside: 'A winter moment gathers in Coral Isle Woods',
        leadInInside: 'A winter moment is about to begin',
        journalHint: 'Linger in Coral Isle Woods as Dusk settles beneath the canopy.',
        journalEntry:
            'Silent, luminous snowflakes drifted through the coastal pines and gathered in a quiet halo around the forest shrine.',
        anchor: { x: 0.0, z: -3.2 },
        viewerSpot: { x: 0.0, z: 0.2, facing: Math.PI },
        spectacleKind: 'forestSnowfall',
        durationSec: 18,
        reward: {
            kind: 'headAccessory',
            id: 'hollyHeadband',
            label: 'Holly Ribbon Headband',
        },
        treeUnlocks: {
            ornaments: ['frostCone'],
            lights: [],
            toppers: ['snowflake'],
        },
    },
    {
        id: 'xmas_yuletide_wreaths',
        season: 'christmas',
        zoneId: 'openShallows',
        zoneDisplayName: 'Open Shallows',
        phase: 'night',
        cycleSlot: 1,
        startOffsetSec: 720, // Night start
        title: 'Drifting Yuletide Wreaths',
        leadInOutside: 'A winter moment gathers in Open Shallows',
        leadInInside: 'A winter moment is about to begin',
        journalHint: 'Cross into Open Shallows as Night falls across the reef.',
        journalEntry:
            'Evergreen wreaths cradling warm candle flames floated in a slow ring across the starlit tide.',
        anchor: { x: -2.2, z: -2.0 },
        viewerSpot: { x: -8.6, z: -6.8, facing: Math.atan2(6.4, 4.8) },
        spectacleKind: 'yuletideWreaths',
        durationSec: 18,
        reward: {
            kind: 'hair',
            id: 'winterSnowBraid',
            label: 'Winter Snow-Braid Hair',
        },
        treeUnlocks: {
            ornaments: ['paperBoat'],
            lights: [],
            toppers: ['miniLantern'],
        },
    },
    {
        id: 'xmas_silent_night_bells',
        season: 'christmas',
        zoneId: 'sunken_schoolyard',
        zoneDisplayName: 'Old Schoolyard',
        phase: 'dusk',
        cycleSlot: 2,
        startOffsetSec: 480, // Dusk start
        title: 'Silent Night Bells',
        leadInOutside: 'A winter moment gathers in Old Schoolyard',
        leadInInside: 'A winter moment is about to begin',
        journalHint: 'Listen in the Sunken Valley’s Old Schoolyard as Dusk arrives.',
        journalEntry:
            'Soft snow-motes drifted over the cedar eaves while warm, distant winter bells echoed through the quiet orchard.',
        anchor: { x: 0.2, z: -1.5 },
        viewerSpot: { x: 0.2, z: 3.4, facing: Math.PI },
        spectacleKind: 'silentNightBells',
        durationSec: 18,
        reward: {
            kind: 'headAccessory',
            id: 'starlightBellClip',
            label: 'Starlight Bell Clip',
        },
        treeUnlocks: {
            ornaments: ['snowLantern'],
            lights: ['festive'],
            toppers: [],
        },
    },
    {
        id: 'xmas_winter_star_aurora',
        season: 'christmas',
        zoneId: 'glass_flats_basin',
        zoneDisplayName: 'Glass Flats Basin',
        phase: 'night',
        cycleSlot: 2,
        startOffsetSec: 720, // Night start
        title: 'Winter Star Aurora',
        leadInOutside: 'A winter moment gathers in Glass Flats Basin',
        leadInInside: 'A winter moment is about to begin',
        journalHint: 'Stand upon Glass Flats Basin when Night illuminates the salt mirror.',
        journalEntry:
            'Ribbons of frosted cyan and warm gold unfolded above the salt flats, mirroring a single winter star beneath our feet.',
        anchor: { x: 0.0, z: -2.5 },
        viewerSpot: { x: 0.0, z: 5.6, facing: Math.PI },
        spectacleKind: 'winterStarAurora',
        durationSec: 19,
        reward: {
            kind: 'headAccessory',
            id: 'frostAntlers',
            label: 'Frost-Antler Headband',
        },
        treeUnlocks: {
            ornaments: ['starlightOrb'],
            lights: ['starlight'],
            toppers: ['crescentMoon'],
        },
    },
];

export const CHRISTMAS_MOMENT_BY_ID: ReadonlyMap<string, ChristmasMomentSpec> = new Map(
    CHRISTMAS_MOMENTS.map((m) => [m.id, m]),
);

export function getChristmasMomentByRewardId(itemId: string): ChristmasMomentSpec | null {
    for (const m of CHRISTMAS_MOMENTS) {
        if (m.reward.id === itemId) return m;
    }
    return null;
}

export function getUnlockedTreeOrnaments(discoveredMoments: ReadonlySet<string>): Set<TreeOrnamentId> {
    const out = new Set<TreeOrnamentId>(['redBauble', 'goldStar']);
    for (const m of CHRISTMAS_MOMENTS) {
        if (discoveredMoments.has(m.id)) {
            for (const o of m.treeUnlocks.ornaments) out.add(o);
        }
    }
    return out;
}

export function getUnlockedTreeLights(discoveredMoments: ReadonlySet<string>): Set<TreeLightsStyle> {
    const out = new Set<TreeLightsStyle>(['warm']);
    for (const m of CHRISTMAS_MOMENTS) {
        if (discoveredMoments.has(m.id)) {
            for (const l of m.treeUnlocks.lights) out.add(l);
        }
    }
    return out;
}

export function getUnlockedTreeToppers(discoveredMoments: ReadonlySet<string>): Set<TreeTopperId> {
    const out = new Set<TreeTopperId>(['goldStar']);
    for (const m of CHRISTMAS_MOMENTS) {
        if (discoveredMoments.has(m.id)) {
            for (const t of m.treeUnlocks.toppers) out.add(t);
        }
    }
    return out;
}

export function getOrnamentUnlockHint(ornamentId: TreeOrnamentId): string {
    for (const m of CHRISTMAS_MOMENTS) {
        if (m.treeUnlocks.ornaments.includes(ornamentId)) {
            return `Witness "${m.title}" in ${m.zoneDisplayName}`;
        }
    }
    return 'Unlocked with the Christmas Tree';
}

export function getLightsUnlockHint(style: TreeLightsStyle): string {
    for (const m of CHRISTMAS_MOMENTS) {
        if (m.treeUnlocks.lights.includes(style)) {
            return `Witness "${m.title}" in ${m.zoneDisplayName}`;
        }
    }
    return 'Unlocked with the Christmas Tree';
}

export function getTopperUnlockHint(topperId: TreeTopperId): string {
    for (const m of CHRISTMAS_MOMENTS) {
        if (m.treeUnlocks.toppers.includes(topperId)) {
            return `Witness "${m.title}" in ${m.zoneDisplayName}`;
        }
    }
    return 'Unlocked with the Christmas Tree';
}

export interface ScheduledChristmasEvent {
    readonly key: string;
    readonly moment: ChristmasMomentSpec;
    readonly state: 'leadIn' | 'active';
    /** Seconds elapsed since event start (negative during 30s lead-in). */
    readonly deltaSec: number;
}

/**
 * Evaluates the deterministic UTC-synced diurnal cycle to determine if a Christmas
 * Rare Moment is currently in its 30-second lead-in window or actively playing.
 */
export function evaluateChristmasSchedule(cycleSeconds: number): ScheduledChristmasEvent | null {
    const cycleIndex = Math.floor(cycleSeconds / FULL_DAY_CYCLE_SECONDS);
    const inCycle = cycleSeconds - cycleIndex * FULL_DAY_CYCLE_SECONDS;
    const slot = (((cycleIndex % 3) + 3) % 3) as 0 | 1 | 2;

    for (const m of CHRISTMAS_MOMENTS) {
        if (m.cycleSlot !== slot) continue;
        const delta = inCycle - m.startOffsetSec;
        if (delta >= -CHRISTMAS_MOMENT_LEAD_IN_SEC && delta < 0) {
            return {
                key: `${cycleIndex}:${m.id}`,
                moment: m,
                state: 'leadIn',
                deltaSec: delta,
            };
        }
        // Allow triggering within the first 5 seconds of the event window (or while active)
        if (delta >= 0 && delta < m.durationSec) {
            return {
                key: `${cycleIndex}:${m.id}`,
                moment: m,
                state: 'active',
                deltaSec: delta,
            };
        }
    }
    return null;
}
