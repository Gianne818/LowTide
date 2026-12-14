export const CLOAK_IDS = [
    'terracotta',
    'sage',
    'indigo',
    'ochre',
    'saltFrost',
    'valleyWeave',
    'winterHearth',
] as const;

export type CloakId = (typeof CLOAK_IDS)[number];

export const OUTFIT_IDS = [
    'coastalLinen',
    'mossEarth',
    'glacierMist',
    'valleyInk',
    'hearthKnit',
] as const;

export type OutfitId = (typeof OUTFIT_IDS)[number];

export const DEFAULT_OUTFIT_ID: OutfitId = 'coastalLinen';

export const CHRISTMAS_TREE_ITEM_ID = 'christmasTree';

export const SEASONAL_COSMETIC_IDS: ReadonlySet<string> = new Set([
    'winterHearth',
    'hearthKnit',
    'hollyHeadband',
    'frostAntlers',
    'starlightBellClip',
    CHRISTMAS_TREE_ITEM_ID,
]);

export type ResourceKind = 'sunmotes' | 'starlight';

export type ShrineCategory = 'appearance' | 'instruments' | 'blessings';

export const WOODS_FOG_CLEAR_BLESSING_ID = 'clearWoodsFog';
export const WOODS_FOG_CLEAR_DURATION_MS = 15 * 60 * 1000;
export const WOODS_FOG_CLEAR_COST_STARLIGHT = 2;

export const STILL_MIRROR_BLESSING_ID = 'stillMirror';
export const STILL_MIRROR_DURATION_MS = 15 * 60 * 1000;
export const STILL_MIRROR_COST_STARLIGHT = 2;

export const MOON_LV2_WISP_COST = 12;
export const MOON_LV3_WISP_COST = 12;
export const MOON_TIDE_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes
export const MOON_LV3_TIDE_COOLDOWN_MS = 90 * 1000; // 1.5 minutes (-30s on Level 3 Moon)
export const MOON_WATERWALK_DURATION_MS = 60 * 1000; // 1 minute
export const MOON_WATERWALK_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes
export const MOON_LV3_TIDEWALK_COOLDOWN_MS = 90 * 1000; // 1.5 minutes (1:30 on Level 3 Moon)
export const MOON_GLIDE_DURATION_MS = 45 * 1000; // 45 seconds
export const MOON_GLIDE_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes
export const MOON_LV4_WISP_COST = 12;
export const MOON_LV4_TIDE_COOLDOWN_MS = 10 * 1000; // 10 seconds
export const MOON_LV4_TIDEWALK_COOLDOWN_MS = 60 * 1000; // 1 minute
export const MOON_LV4_GLIDE_COOLDOWN_MS = 90 * 1000; // 1.5 minutes (1:30)
export const MOON_LV4_GLIDE_DURATION_MS = 60 * 1000; // 1 minute extended duration
export const MOON_REVIVE_WINDOW_MS = 10 * 1000; // 10 seconds
export const MOON_REVIVE_COST_SUNMOTES = 3;
export const MOON_REVIVE_COST_STARLIGHT = 1;

export const OCARINA_ITEM_ID = 'ocarina';
export const OCARINA_COST_STARLIGHT = 15;

export const BAMBOO_FLUTE_ITEM_ID = 'bambooFlute';
export const BAMBOO_FLUTE_COST_STARLIGHT = 15;

export const SCRYING_CRYSTAL_ITEM_ID = 'scryingCrystal';
export const SCRYING_CRYSTAL_COST_STARLIGHT = 20;

export const PAPER_BOAT_ITEM_ID = 'paperBoat';
export const PAPER_BOAT_COST_STARLIGHT = 1;

export const DOUBLE_BENCH_ITEM_ID = 'doubleBench';
export const DOUBLE_BENCH_COST_STARLIGHT = 30;

export const INSTRUMENT_IDS = ['ukulele', 'ocarina', 'glassKalimba', 'bambooFlute'] as const;

export type InstrumentId = (typeof INSTRUMENT_IDS)[number];

export interface InstrumentSpec {
    readonly id: InstrumentId;
    readonly label: string;
    readonly description: string;
    readonly lockedHint: string;
    readonly minRows: number;
    readonly maxRows: number;
    readonly defaultRows: number;
}

export const INSTRUMENTS: Record<InstrumentId, InstrumentSpec> = {
    ukulele: {
        id: 'ukulele',
        label: 'Sun-Star Ukulele',
        description: 'Driftwood ukulele inlaid with a Sunmote ring & Starlight crest',
        lockedHint: 'Find floating in Coral Isle to unlock',
        minRows: 2,
        maxRows: 6,
        defaultRows: 3,
    },
    ocarina: {
        id: 'ocarina',
        label: 'Coastal Ocarina',
        description: 'Glazed turquoise ceramic ocarina humming with sea breeze',
        lockedHint: 'Obtain at Forest Shrine for 15 Starlight',
        minRows: 2,
        maxRows: 6,
        defaultRows: 3,
    },
    glassKalimba: {
        id: 'glassKalimba',
        label: 'Glass Kalimba',
        description: 'Faceted ice-glass thumb piano with seven resonant brass tines',
        lockedHint: 'Find floating in Starlight Mirror Basin to unlock',
        minRows: 2,
        maxRows: 6,
        defaultRows: 3,
    },
    bambooFlute: {
        id: 'bambooFlute',
        label: 'Hollow Bamboo Flute',
        description: 'Segmented valley bamboo transverse flute bound with twine and a wisp tassel',
        lockedHint: 'Obtain at Valley Shrine for 15 Starlight',
        minRows: 2,
        maxRows: 6,
        defaultRows: 3,
    },
};

export function isInstrumentId(value: unknown): value is InstrumentId {
    return typeof value === 'string' && (INSTRUMENT_IDS as readonly string[]).includes(value);
}

export type ShrineKind = 'forest' | 'salt' | 'valley';

export interface ValleyArtifactSpec {
    readonly id: 'riceBowl' | 'rainCharm' | 'chalkSlate' | 'pocketWatch' | 'pocketConsole';
    readonly level: 1 | 2 | 3 | 4 | 5;
    readonly title: string;
    readonly vignette: string;
}

export const VALLEY_ARTIFACTS: readonly ValleyArtifactSpec[] = [
    {
        id: 'riceBowl',
        level: 1,
        title: 'Cracked Clay Rice Bowl',
        vignette: 'A farmer resting along the paddy dikes at dusk, warming hands around a simple cup of tea.',
    },
    {
        id: 'rainCharm',
        level: 2,
        title: 'Hand-Painted Rain Charm',
        vignette: 'Suspended beneath cedar eaves as children watched silver clouds drift above the canal.',
    },
    {
        id: 'chalkSlate',
        level: 3,
        title: 'Weathered Chalk Slate',
        vignette: 'Quiet afternoon doodles left beside blossoming orchard benches after the last bell rang.',
    },
    {
        id: 'pocketWatch',
        level: 4,
        title: 'Stopped Brass Pocket Watch',
        vignette: 'The sluice keeper checking the evening hour while the timber waterwheel turned slowly.',
    },
    {
        id: 'pocketConsole',
        level: 5,
        title: 'Pocket Game Console',
        vignette: 'Two friends huddled beneath a cedar roof trading high scores by amber lantern light.',
    },
];

export interface UnlockableItemSpec {
    readonly id: string;
    readonly category: ShrineCategory;
    readonly shrineKind: ShrineKind;
    readonly label: string;
    readonly description: string;
    readonly costSunmotes: number;
    readonly costStarlight: number;
}

export const SHRINE_CATALOG: readonly UnlockableItemSpec[] = [
    {
        id: 'skyArrow',
        category: 'appearance',
        shrineKind: 'forest',
        label: 'Sky Arrow',
        description: 'Luminous wind-seeker arrow mark across the crown and brow',
        costSunmotes: 15,
        costStarlight: 0,
    },
    {
        id: 'loneAhoge',
        category: 'appearance',
        shrineKind: 'forest',
        label: 'Ahoge',
        description: 'Single spirited crown ahoge sprout on a bare crown',
        costSunmotes: 15,
        costStarlight: 0,
    },
    {
        id: 'lowPartedCurtain',
        category: 'appearance',
        shrineKind: 'forest',
        label: 'Parted Curtain',
        description: 'Low-falling parted hair with clean tapered fade and ahoge',
        costSunmotes: 15,
        costStarlight: 0,
    },
    {
        id: 'twinBuns',
        category: 'appearance',
        shrineKind: 'forest',
        label: 'Twin Buns',
        description: 'Soft brow bangs topped with tidy twin buns and brass bands',
        costSunmotes: 15,
        costStarlight: 0,
    },
    {
        id: 'mossEarth',
        category: 'appearance',
        shrineKind: 'forest',
        label: 'Moss & Cream Outfit',
        description: 'Forest moss-green tunic with warm cream trim and earthy cowl',
        costSunmotes: 15,
        costStarlight: 5,
    },
    {
        id: 'crescentCrown',
        category: 'appearance',
        shrineKind: 'salt',
        label: 'Crescent Crown (F)',
        description: 'Lunar brass tiara and crescent crest cradling a star-prism, with a woven back braid',
        costSunmotes: 20,
        costStarlight: 2,
    },
    {
        id: 'crescentCrownMale',
        category: 'appearance',
        shrineKind: 'salt',
        label: 'Crescent Crown (M)',
        description: 'Swept-back undercut fade with a signature brow lock and lunar crescent crown',
        costSunmotes: 20,
        costStarlight: 2,
    },
    {
        id: 'wolfCut',
        category: 'appearance',
        shrineKind: 'salt',
        label: 'Wolf Cut',
        description: 'Shaggy layered bangs with wind-feathered nape locks',
        costSunmotes: 30,
        costStarlight: 0,
    },
    {
        id: 'highPonytail',
        category: 'appearance',
        shrineKind: 'salt',
        label: 'Breeze Ponytail',
        description: 'Side-swept bangs gathered into a sweeping high ponytail',
        costSunmotes: 30,
        costStarlight: 0,
    },
    {
        id: 'saltFrost',
        category: 'appearance',
        shrineKind: 'salt',
        label: 'Salt-Frost Cloak',
        description: 'Pearlescent ice-blue cloak woven from Glass Flats salt mist',
        costSunmotes: 18,
        costStarlight: 0,
    },
    {
        id: 'glacierMist',
        category: 'appearance',
        shrineKind: 'salt',
        label: 'Glacier Mist Outfit',
        description: 'Frosted pale glacier-blue and pearl tunic woven with Glass Flats mist',
        costSunmotes: 20,
        costStarlight: 10,
    },
    {
        id: 'lanternPinBun',
        category: 'appearance',
        shrineKind: 'valley',
        label: 'Lantern Pin Bun',
        description: 'Low nape chignon pierced with a cedar hairpin and glowing amber lantern bead',
        costSunmotes: 25,
        costStarlight: 0,
    },
    {
        id: 'willowBraids',
        category: 'appearance',
        shrineKind: 'valley',
        label: 'Willow Braids',
        description: 'Soft parted bangs with twin low braids bound in terracotta cord and brass',
        costSunmotes: 30,
        costStarlight: 0,
    },
    {
        id: 'orchardHime',
        category: 'appearance',
        shrineKind: 'valley',
        label: 'Orchard Hime',
        description: 'Blunt brow bangs, sculpted cheek sidelocks, and a long straight veil with a blossom clip',
        costSunmotes: 30,
        costStarlight: 0,
    },
    {
        id: 'sluiceTopknot',
        category: 'appearance',
        shrineKind: 'valley',
        label: 'Sluice Topknot',
        description: 'Relaxed shoulder waves with a half-up topknot tied in mossy valley cloth',
        costSunmotes: 35,
        costStarlight: 0,
    },
    {
        id: 'rainCharmCrown',
        category: 'appearance',
        shrineKind: 'valley',
        label: 'Rain-Charm Crown',
        description: 'Flowing valley locks crowned with a reed wreath, blossoms, and glowing soul-wisp charm',
        costSunmotes: 30,
        costStarlight: 3,
    },
    {
        id: 'canalCrown',
        category: 'appearance',
        shrineKind: 'valley',
        label: 'Canal Crown',
        description: 'Windswept textured crop crowned with a cedar-and-brass warden circlet and wisp crest',
        costSunmotes: 30,
        costStarlight: 3,
    },
    {
        id: 'valleyWeave',
        category: 'appearance',
        shrineKind: 'valley',
        label: 'Reed-Weave Rain Cloak',
        description: 'Layered woven-reed shoulder mantle over a canal-wave tapestry cloak with a glowing lantern charm',
        costSunmotes: 28,
        costStarlight: 2,
    },
    {
        id: 'valleyInk',
        category: 'appearance',
        shrineKind: 'valley',
        label: 'Midnight Ink Outfit',
        description: 'Deep ink-black valley tunic accented with antique gold trim',
        costSunmotes: 25,
        costStarlight: 15,
    },
    {
        id: OCARINA_ITEM_ID,
        category: 'instruments',
        shrineKind: 'forest',
        label: 'Coastal Ocarina',
        description: 'Glazed ceramic vessel flute humming with coastal breeze',
        costSunmotes: 0,
        costStarlight: OCARINA_COST_STARLIGHT,
    },
    {
        id: BAMBOO_FLUTE_ITEM_ID,
        category: 'instruments',
        shrineKind: 'valley',
        label: 'Hollow Bamboo Flute',
        description: 'Woody breathy bamboo transverse flute bound in dark twine with a glowing wisp tassel',
        costSunmotes: 0,
        costStarlight: BAMBOO_FLUTE_COST_STARLIGHT,
    },
    {
        id: WOODS_FOG_CLEAR_BLESSING_ID,
        category: 'blessings',
        shrineKind: 'forest',
        label: 'Clear Woods Fog',
        description: 'Clears fog in Coral Isle Woods, Inner & Innermost Woods for 15 min',
        costSunmotes: 0,
        costStarlight: WOODS_FOG_CLEAR_COST_STARLIGHT,
    },
    {
        id: STILL_MIRROR_BLESSING_ID,
        category: 'blessings',
        shrineKind: 'salt',
        label: 'Still Mirror',
        description: 'Calms Glass Flats glare and reveals starlight tracers on mirage paths for 15 min',
        costSunmotes: 0,
        costStarlight: STILL_MIRROR_COST_STARLIGHT,
    },
    {
        id: SCRYING_CRYSTAL_ITEM_ID,
        category: 'blessings',
        shrineKind: 'salt',
        label: 'Scrying Crystal',
        description: 'Placeable reflection glass — set it down in the world and invite Level 3 friends to watch along',
        costSunmotes: 0,
        costStarlight: SCRYING_CRYSTAL_COST_STARLIGHT,
    },
    {
        id: PAPER_BOAT_ITEM_ID,
        category: 'blessings',
        shrineKind: 'forest',
        label: 'Paper Boat',
        description: 'Fold a note (up to 200 characters) and set it afloat on the water for friends or all wanderers',
        costSunmotes: 0,
        costStarlight: PAPER_BOAT_COST_STARLIGHT,
    },
    {
        id: PAPER_BOAT_ITEM_ID,
        category: 'blessings',
        shrineKind: 'salt',
        label: 'Paper Boat',
        description: 'Fold a note (up to 200 characters) and set it afloat on the water for friends or all wanderers',
        costSunmotes: 0,
        costStarlight: PAPER_BOAT_COST_STARLIGHT,
    },
    {
        id: PAPER_BOAT_ITEM_ID,
        category: 'blessings',
        shrineKind: 'valley',
        label: 'Paper Boat',
        description: 'Fold a note (up to 200 characters) and set it afloat on the water for friends',
        costSunmotes: 0,
        costStarlight: PAPER_BOAT_COST_STARLIGHT,
    },
    {
        id: DOUBLE_BENCH_ITEM_ID,
        category: 'blessings',
        shrineKind: 'valley',
        label: 'Cedar Double Bench',
        description: 'Placeable two-seat valley bench — set it down anywhere so two wanderers can sit together',
        costSunmotes: 0,
        costStarlight: DOUBLE_BENCH_COST_STARLIGHT,
    },
];

export const SHRINE_APPEARANCE_IDS: ReadonlySet<string> = new Set(
    SHRINE_CATALOG.filter((item) => item.category === 'appearance').map((item) => item.id),
);

export interface CloakPalette {
    readonly id: CloakId;
    readonly label: string;
    readonly swatchHex: string;
    readonly main: number;
    readonly lining: number;
}

export const CLOAK_PALETTES = {
    terracotta: {
        id: 'terracotta',
        label: 'Terracotta',
        swatchHex: '#d96f49',
        main: 0xd96f49,
        lining: 0xefe3cb,
    },
    sage: {
        id: 'sage',
        label: 'Sage',
        swatchHex: '#6d947c',
        main: 0x699177,
        lining: 0xeae5d3,
    },
    indigo: {
        id: 'indigo',
        label: 'Indigo',
        swatchHex: '#465f82',
        main: 0x445d82,
        lining: 0xe6e0d4,
    },
    ochre: {
        id: 'ochre',
        label: 'Ochre',
        swatchHex: '#cfa04c',
        main: 0xd19f47,
        lining: 0xf4ead2,
    },
    saltFrost: {
        id: 'saltFrost',
        label: 'Salt-Frost',
        swatchHex: '#cfe6f2',
        main: 0xcfe6f2,
        lining: 0x6b8da6,
    },
    valleyWeave: {
        id: 'valleyWeave',
        label: 'Reed-Weave',
        swatchHex: '#4c6b5e',
        main: 0x7b9b8e,
        lining: 0xd9a85b,
    },
    winterHearth: {
        id: 'winterHearth',
        label: 'Winter Hearth',
        swatchHex: '#b83b3b',
        main: 0xffffff,
        lining: 0xf4efe6,
    },
} as const satisfies Record<CloakId, CloakPalette>;

export interface OutfitPalette {
    readonly id: OutfitId;
    readonly label: string;
    readonly swatchHex: string;
    readonly tunic: number;
    readonly trim: number;
    readonly cowl: number;
    readonly cowlDark: number;
}

export const OUTFIT_PALETTES = {
    coastalLinen: {
        id: 'coastalLinen',
        label: 'Coastal Linen',
        swatchHex: '#e6e1dc',
        tunic: 0xe6e1dc,
        trim: 0xd8c6a8,
        cowl: 0xd1a896,
        cowlDark: 0xb78e7c,
    },
    mossEarth: {
        id: 'mossEarth',
        label: 'Moss & Cream',
        swatchHex: '#637a65',
        tunic: 0x637a65,
        trim: 0xe6dcc8,
        cowl: 0xc9b496,
        cowlDark: 0x9c8264,
    },
    glacierMist: {
        id: 'glacierMist',
        label: 'Glacier Mist',
        swatchHex: '#b8d4e8',
        tunic: 0xd6e6f2,
        trim: 0xf0f7ff,
        cowl: 0x9ab8cf,
        cowlDark: 0x6f8fa8,
    },
    valleyInk: {
        id: 'valleyInk',
        label: 'Midnight Ink',
        swatchHex: '#1a1c24',
        tunic: 0x1a1c24,
        trim: 0xe6c36f,
        cowl: 0x262936,
        cowlDark: 0x12141a,
    },
    hearthKnit: {
        id: 'hearthKnit',
        label: 'Hearth Knit',
        swatchHex: '#2c5442',
        tunic: 0xffffff,
        trim: 0xe6c36f,
        cowl: 0x2a4f3f,
        cowlDark: 0x9c2f36,
    },
} as const satisfies Record<OutfitId, OutfitPalette>;

export function isOutfitId(value: unknown): value is OutfitId {
    return typeof value === 'string' && (OUTFIT_IDS as readonly string[]).includes(value);
}

export type HairId = string;
export type HeadAccessoryId = string | null;

export const DEFAULT_HAIR_ID: HairId = 'sweptCrop';
export const DEFAULT_HEAD_ACCESSORY_ID: HeadAccessoryId = null;

export interface KeepsakeLoadout {
    cloakColor: CloakId;
    outfit: OutfitId;
    wearHat: boolean;
    hairStyle: HairId;
    headAccessory: HeadAccessoryId;
}

export const DEFAULT_KEEPSAKES: Readonly<KeepsakeLoadout> = {
    cloakColor: 'terracotta',
    outfit: DEFAULT_OUTFIT_ID,
    wearHat: true,
    hairStyle: DEFAULT_HAIR_ID,
    headAccessory: DEFAULT_HEAD_ACCESSORY_ID,
};

export function isCloakId(value: unknown): value is CloakId {
    return typeof value === 'string' && (CLOAK_IDS as readonly string[]).includes(value);
}

/** Formats a millisecond countdown into `MM:SS`. */
export function formatCountdown(ms: number): string {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}