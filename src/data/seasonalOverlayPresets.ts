export type SeasonalOverlayThemeId =
    | 'winterSnow'
    | 'springSakura'
    | 'autumnLeaves'
    | 'lunarLanterns';

export interface SeasonalZoneOverride {
    readonly skipGroundDeposit?: boolean;
    readonly snowLineY?: number;
    readonly coverageBias?: number;
    readonly hasShoreAccent?: boolean;
    readonly snowfallBaseY?: number;
    readonly warmLightIntensity?: number;
    readonly nightSkySpectacle?: {
        readonly kind: 'winterStarAurora';
        readonly x: number;
        readonly z: number;
    };
}

export interface SeasonalOverlayPreset {
    readonly id: SeasonalOverlayThemeId;
    readonly label: string;
    readonly ground: {
        readonly dayShadowHex: number;
        readonly dayHighlightHex: number;
        readonly nightShadowHex: number;
        readonly nightHighlightHex: number;
        readonly warmBounceHex: number;
        readonly shoreAccentHex: number;
        readonly opacity: number;
        readonly shoreAccentOpacity: number;
        readonly grassTintAmount: number;
        readonly grassTintHex: number;
    };
    readonly surfaces: {
        readonly pavilionEaveRim: boolean;
        readonly pavilionEaveBuildup: boolean;
        readonly pavilionIcicles: boolean;
        readonly plinthRim: boolean;
        readonly gableRoof: boolean;
        readonly pierEdges: boolean;
        readonly benchSeat: boolean;
        readonly rocks: boolean;
        readonly lanternCaps: boolean;
        readonly toriiCap: boolean;
        readonly foliage: boolean;
    };
    readonly solidCap: {
        readonly colorHex: number;
        readonly nightEmissiveHex: number;
        readonly opacity: number;
    };
    readonly particles: {
        readonly colorHex: number;
        readonly opacity: number;
        readonly speedMin: number;
        readonly speedMax: number;
        readonly swayAmp: number;
    };
    readonly fairyLights: {
        readonly enabled: boolean;
        readonly colorAHex: number;
        readonly colorBHex: number;
        readonly warmLightHex: number;
        readonly warmLightIntensity: number;
    };
    readonly zoneOverrides: Readonly<Record<string, SeasonalZoneOverride>>;
}

export const SEASONAL_OVERLAY_PRESETS: Readonly<Record<SeasonalOverlayThemeId, SeasonalOverlayPreset>> = {
    winterSnow: {
        id: 'winterSnow',
        label: 'Winter Solstice Snow',
        ground: {
            // Neutral bright snow albedo; live timeCfg (sunColor, hemiSky, stars) drives Morning/Golden/Dusk/Night temperature
            dayShadowHex: 0xd6dce2,
            dayHighlightHex: 0xfaf8f5,
            nightShadowHex: 0x6f849a,
            nightHighlightHex: 0xb6cadc,
            warmBounceHex: 0xe8c494,
            shoreAccentHex: 0x9ab2c6,
            opacity: 0.88,
            shoreAccentOpacity: 0.30,
            grassTintAmount: 0.72,
            grassTintHex: 0xebeef2,
        },
        surfaces: {
            pavilionEaveRim: true,
            pavilionEaveBuildup: false,
            pavilionIcicles: true,
            plinthRim: true,
            gableRoof: true,
            pierEdges: true,
            benchSeat: true,
            rocks: true,
            lanternCaps: true,
            toriiCap: true,
            foliage: true,
        },
        solidCap: {
            colorHex: 0xdce8f4,
            nightEmissiveHex: 0x5c748c,
            opacity: 0.94,
        },
        particles: {
            colorHex: 0xe4effa,
            opacity: 0.76,
            speedMin: 0.42,
            speedMax: 0.84,
            swayAmp: 0.55,
        },
        fairyLights: {
            enabled: true,
            colorAHex: 0xffe49e,
            colorBHex: 0xffc96b,
            warmLightHex: 0xffdfa2,
            warmLightIntensity: 1.35,
        },
        zoneOverrides: {
            terraceMeadow: {
                snowLineY: 0.24,
                coverageBias: 0.22,
                hasShoreAccent: true,
            },
            openShallows: {
                skipGroundDeposit: true,
                warmLightIntensity: 0.55,
            },
            glass_flats_basin: {
                skipGroundDeposit: true,
                nightSkySpectacle: { kind: 'winterStarAurora', x: 0.0, z: -2.5 },
            },
            sunken_schoolyard: {
                snowLineY: -2.34,
                coverageBias: 0.16,
                hasShoreAccent: true,
                snowfallBaseY: -2.4,
            },
            coral_isle_woods: {
                snowLineY: 0.24,
                coverageBias: 0.14,
                hasShoreAccent: true,
            },
        },
    },

    // Reusable presets for future seasonal events / celebrations
    springSakura: {
        id: 'springSakura',
        label: 'Spring Blossom Drift',
        ground: {
            dayShadowHex: 0xd9a8b8,
            dayHighlightHex: 0xfbe2ea,
            nightShadowHex: 0x8e6b7c,
            nightHighlightHex: 0xcfaab9,
            warmBounceHex: 0xf7cfa8,
            shoreAccentHex: 0xeebfd0,
            opacity: 0.56,
            shoreAccentOpacity: 0.26,
            grassTintAmount: 0.22,
            grassTintHex: 0xf6dce6,
        },
        surfaces: {
            pavilionEaveRim: true,
            pavilionEaveBuildup: false,
            pavilionIcicles: false,
            plinthRim: true,
            gableRoof: true,
            pierEdges: true,
            benchSeat: true,
            rocks: true,
            lanternCaps: false,
            toriiCap: false,
            foliage: false,
        },
        solidCap: {
            colorHex: 0xf8dce6,
            nightEmissiveHex: 0x7a5264,
            opacity: 0.82,
        },
        particles: {
            colorHex: 0xffd2e2,
            opacity: 0.82,
            speedMin: 0.28,
            speedMax: 0.56,
            swayAmp: 0.92,
        },
        fairyLights: {
            enabled: true,
            colorAHex: 0xffe0eb,
            colorBHex: 0xffd29e,
            warmLightHex: 0xffd8c4,
            warmLightIntensity: 1.1,
        },
        zoneOverrides: {
            openShallows: { skipGroundDeposit: true, warmLightIntensity: 0.45 },
            glass_flats_basin: { skipGroundDeposit: true },
        },
    },

    autumnLeaves: {
        id: 'autumnLeaves',
        label: 'Autumn Maple Fall',
        ground: {
            dayShadowHex: 0x9c4d2e,
            dayHighlightHex: 0xe38a42,
            nightShadowHex: 0x623124,
            nightHighlightHex: 0xa65c36,
            warmBounceHex: 0xffba68,
            shoreAccentHex: 0xc26e3a,
            opacity: 0.62,
            shoreAccentOpacity: 0.22,
            grassTintAmount: 0.34,
            grassTintHex: 0xd98a4a,
        },
        surfaces: {
            pavilionEaveRim: true,
            pavilionEaveBuildup: false,
            pavilionIcicles: false,
            plinthRim: true,
            gableRoof: true,
            pierEdges: true,
            benchSeat: true,
            rocks: true,
            lanternCaps: false,
            toriiCap: false,
            foliage: false,
        },
        solidCap: {
            colorHex: 0xdc7f3c,
            nightEmissiveHex: 0x5c2e1c,
            opacity: 0.86,
        },
        particles: {
            colorHex: 0xffa452,
            opacity: 0.84,
            speedMin: 0.35,
            speedMax: 0.68,
            swayAmp: 0.85,
        },
        fairyLights: {
            enabled: true,
            colorAHex: 0xffc870,
            colorBHex: 0xff944d,
            warmLightHex: 0xffb86c,
            warmLightIntensity: 1.25,
        },
        zoneOverrides: {
            openShallows: { skipGroundDeposit: true, warmLightIntensity: 0.45 },
            glass_flats_basin: { skipGroundDeposit: true },
        },
    },

    lunarLanterns: {
        id: 'lunarLanterns',
        label: 'Lantern Festival',
        ground: {
            dayShadowHex: 0xd9b882,
            dayHighlightHex: 0xfff0cc,
            nightShadowHex: 0x806a4c,
            nightHighlightHex: 0xc9ab7c,
            warmBounceHex: 0xffd27a,
            shoreAccentHex: 0xffd894,
            opacity: 0.0,
            shoreAccentOpacity: 0.0,
            grassTintAmount: 0.0,
            grassTintHex: 0xffe4aa,
        },
        surfaces: {
            pavilionEaveRim: false,
            pavilionEaveBuildup: false,
            pavilionIcicles: false,
            plinthRim: false,
            gableRoof: false,
            pierEdges: false,
            benchSeat: false,
            rocks: false,
            lanternCaps: false,
            toriiCap: false,
            foliage: false,
        },
        solidCap: {
            colorHex: 0xffe8b5,
            nightEmissiveHex: 0x8a6430,
            opacity: 0.0,
        },
        particles: {
            colorHex: 0xffd67d,
            opacity: 0.88,
            speedMin: -0.35,
            speedMax: -0.18,
            swayAmp: 0.65,
        },
        fairyLights: {
            enabled: true,
            colorAHex: 0xffd875,
            colorBHex: 0xff7c4d,
            warmLightHex: 0xffc870,
            warmLightIntensity: 1.65,
        },
        zoneOverrides: {},
    },
};
