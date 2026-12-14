export const TIME_MODES = ['morning', 'golden', 'dusk', 'night', 'drizzle'] as const;

export type TimeMode = (typeof TIME_MODES)[number];

export const DIURNAL_PHASES = ['morning', 'golden', 'dusk', 'night'] as const;

export type DiurnalPhase = (typeof DIURNAL_PHASES)[number];

export const PHASE_DURATION_SECONDS = 180;

export type Vec3Tuple = readonly [x: number, y: number, z: number];

export interface TimeConfig {
    readonly label: string;
    readonly skyBg: number;
    readonly fogColor: number;
    readonly fogDensity: number;
    readonly waterDeep: number;
    readonly waterShallow: number;
    readonly dappleColor: number;
    readonly foamColor: number;
    readonly sunColor: number;
    readonly sunIntensity: number;
    readonly sunPos: Vec3Tuple;
    readonly hemiSky: number;
    readonly hemiGround: number;
    readonly hemiIntensity: number;
    readonly lanternBoost: number;
    readonly fireflies: number;
    readonly pollen: number;
    readonly rain: number;
    readonly stars: number;
}

export type TimePaletteOverride = Partial<Omit<TimeConfig, 'label'>>;

export const TIME_CONFIGS = {
    morning: {
        label: 'Morning',
        skyBg: 0x7e9891,
        fogColor: 0x8aa39c,
        fogDensity: 0.0085,
        waterDeep: 0x7c978f,
        waterShallow: 0xa3b8ad,
        dappleColor: 0xadc2b9,
        foamColor: 0xdbe4dd,
        sunColor: 0xfff3d6,
        sunIntensity: 1.08,
        sunPos: [14, 24, 10],
        hemiSky: 0xd2e6e1,
        hemiGround: 0x627057,
        hemiIntensity: 0.62,
        lanternBoost: 0.65,
        fireflies: 0.0,
        pollen: 0.85,
        rain: 0.0,
        stars: 0.0,
    },
    golden: {
        label: 'Golden Hour',
        skyBg: 0xb5917b,
        fogColor: 0xc29b82,
        fogDensity: 0.01,
        waterDeep: 0x947970,
        waterShallow: 0xc4a083,
        dappleColor: 0xdeba96,
        foamColor: 0xe6d2be,
        sunColor: 0xffb363,
        sunIntensity: 1.22,
        sunPos: [-22, 13, 14],
        hemiSky: 0xf0c9a3,
        hemiGround: 0x5c4a3d,
        hemiIntensity: 0.58,
        lanternBoost: 0.95,
        fireflies: 0.2,
        pollen: 1.0,
        rain: 0.0,
        stars: 0.0,
    },
    dusk: {
        label: 'Dusk',
        skyBg: 0x6c6e85,
        fogColor: 0x7a7891,
        fogDensity: 0.0115,
        waterDeep: 0x5c647d,
        waterShallow: 0x8a7d8f,
        dappleColor: 0xaf94a2,
        foamColor: 0xd6c7cf,
        sunColor: 0xf29580,
        sunIntensity: 0.68,
        sunPos: [-24, 9, -8],
        hemiSky: 0xa397ba,
        hemiGround: 0x3b3d4f,
        hemiIntensity: 0.54,
        lanternBoost: 1.65,
        fireflies: 0.9,
        pollen: 0.15,
        rain: 0.0,
        stars: 0.35,
    },
    night: {
        label: 'Night',
        skyBg: 0x263247,
        fogColor: 0x27354a,
        fogDensity: 0.0125,
        waterDeep: 0x223045,
        waterShallow: 0x364a63,
        dappleColor: 0x4b6380,
        foamColor: 0x839db5,
        sunColor: 0xa8c6f0,
        sunIntensity: 0.52,
        sunPos: [16, 20, -14],
        hemiSky: 0x4c6287,
        hemiGround: 0x1b2433,
        hemiIntensity: 0.48,
        lanternBoost: 2.3,
        fireflies: 1.0,
        pollen: 0.0,
        rain: 0.0,
        stars: 1.0,
    },
    drizzle: {
        label: 'Drizzle',
        skyBg: 0x6f8283,
        fogColor: 0x798d8e,
        fogDensity: 0.014,
        waterDeep: 0x62797a,
        waterShallow: 0x819896,
        dappleColor: 0x8da4a2,
        foamColor: 0xc5d2cf,
        sunColor: 0xd4e0e3,
        sunIntensity: 0.64,
        sunPos: [10, 22, 8],
        hemiSky: 0xb4c7c9,
        hemiGround: 0x44544c,
        hemiIntensity: 0.68,
        lanternBoost: 1.15,
        fireflies: 0.0,
        pollen: 0.0,
        rain: 1.0,
        stars: 0.0,
    },
} as const satisfies Record<TimeMode, TimeConfig>;

export function isTimeMode(value: unknown): value is TimeMode {
    return typeof value === 'string' && (TIME_MODES as readonly string[]).includes(value);
}

export function getNextTimeMode(current: TimeMode): TimeMode {
    const idx = TIME_MODES.indexOf(current);
    return TIME_MODES[(idx + 1) % TIME_MODES.length]!;
}

export function getNextDiurnalPhase(current: DiurnalPhase): DiurnalPhase {
    const idx = DIURNAL_PHASES.indexOf(current);
    return DIURNAL_PHASES[(idx + 1) % DIURNAL_PHASES.length]!;
}

export interface MutableTimeConfig {
    label: string;
    skyBg: number;
    fogColor: number;
    fogDensity: number;
    waterDeep: number;
    waterShallow: number;
    dappleColor: number;
    foamColor: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    lanternBoost: number;
    fireflies: number;
    pollen: number;
    rain: number;
    stars: number;
}

export interface DiurnalCyclePosition {
    readonly from: DiurnalPhase;
    readonly to: DiurnalPhase;
    readonly blend: number;
    readonly displayPhase: DiurnalPhase;
}

export interface MutableDiurnalCyclePosition {
    from: DiurnalPhase;
    to: DiurnalPhase;
    blend: number;
    displayPhase: DiurnalPhase;
}

export function getDiurnalCyclePositionInto(
    cycleSeconds: number,
    out: MutableDiurnalCyclePosition,
): MutableDiurnalCyclePosition {
    const total = PHASE_DURATION_SECONDS * DIURNAL_PHASES.length;
    const wrapped = ((cycleSeconds % total) + total) % total;
    const idx = Math.floor(wrapped / PHASE_DURATION_SECONDS);
    const localT = (wrapped - idx * PHASE_DURATION_SECONDS) / PHASE_DURATION_SECONDS;
    // Hold core mood for ~2.2 min, then crossfade slowly over the remaining ~1.8 min
    const raw = Math.max(0, Math.min(1, (localT - 0.55) / 0.45));
    const blend = raw * raw * (3 - 2 * raw);
    const from = DIURNAL_PHASES[idx]!;
    const to = DIURNAL_PHASES[(idx + 1) % DIURNAL_PHASES.length]!;
    out.from = from;
    out.to = to;
    out.blend = blend;
    out.displayPhase = blend >= 0.72 ? to : from;
    return out;
}

export function getDiurnalCyclePosition(cycleSeconds: number): DiurnalCyclePosition {
    return getDiurnalCyclePositionInto(cycleSeconds, {
        from: 'morning',
        to: 'golden',
        blend: 0,
        displayPhase: 'morning',
    });
}

export function resolveTimeConfigInto(
    mode: TimeMode,
    out: MutableTimeConfig,
    override?: TimePaletteOverride,
): TimeConfig {
    const base = TIME_CONFIGS[mode];
    if (!override) return base;
    out.label = base.label;
    out.skyBg = override.skyBg ?? base.skyBg;
    out.fogColor = override.fogColor ?? base.fogColor;
    out.fogDensity = override.fogDensity ?? base.fogDensity;
    out.waterDeep = override.waterDeep ?? base.waterDeep;
    out.waterShallow = override.waterShallow ?? base.waterShallow;
    out.dappleColor = override.dappleColor ?? base.dappleColor;
    out.foamColor = override.foamColor ?? base.foamColor;
    out.sunColor = override.sunColor ?? base.sunColor;
    out.sunIntensity = override.sunIntensity ?? base.sunIntensity;
    const sp = override.sunPos ?? base.sunPos;
    out.sunPos[0] = sp[0];
    out.sunPos[1] = sp[1];
    out.sunPos[2] = sp[2];
    out.hemiSky = override.hemiSky ?? base.hemiSky;
    out.hemiGround = override.hemiGround ?? base.hemiGround;
    out.hemiIntensity = override.hemiIntensity ?? base.hemiIntensity;
    out.lanternBoost = override.lanternBoost ?? base.lanternBoost;
    out.fireflies = override.fireflies ?? base.fireflies;
    out.pollen = override.pollen ?? base.pollen;
    out.rain = override.rain ?? base.rain;
    out.stars = override.stars ?? base.stars;
    return out;
}

export function resolveTimeConfig(
    mode: TimeMode,
    override?: TimePaletteOverride,
): TimeConfig {
    const base = TIME_CONFIGS[mode];
    return override ? { ...base, ...override } : base;
}