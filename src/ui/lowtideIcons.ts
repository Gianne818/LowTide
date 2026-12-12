import type { InstrumentId } from '../assets/palettes/cosmetics';
import type { TimeMode } from '../assets/palettes/timePalettes';

export type PropIconId = 'scryCrystal' | 'paperBoat' | 'pocketConsole' | 'christmasTree' | 'doubleBench';

/**
 * LowTide bespoke etched coastal iconography — directly derived from the actual 3D prefabs:
 * - SunStarUkulele.ts, CoastalOcarina.ts, GlassKalimba.ts, HollowBambooFlute.ts
 * - ScryingCrystal.ts, PaperBoat.ts, ValleyDecor.ts (pocketConsole)
 *
 * Visual Grammar: 90% etched ivory linework (#fcf8ee) + 10% restrained color accents.
 * Matte by default; glow/luminosity reserved strictly for celestial/magical/active subjects.
 */

export const INSTRUMENT_ICONS: Record<InstrumentId, string> = {
    // From SunStarUkulele.ts: symmetrical figure-8 driftwood body, golden rosette & bridge,
    // Starlight 4-point star inlays on soundhole & headstock, 4 pegs & 4 strings (rotated -42 deg)
    ukulele: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g transform="translate(24 24) rotate(-42) translate(-24 -24)" stroke-linecap="round" stroke-linejoin="round">
                <!-- Symmetrical figure-8 body (upper bout r=5.4, lower bout r=7.2) -->
                <path d="M21.4 22.8 C18.1 23.2 16.8 25.8 18.2 28.2 C19.0 29.6 18.6 30.8 17.4 32.1 C15.2 34.4 15.6 38.6 18.6 40.4 C20.4 41.5 22.2 41.8 24 41.8 C25.8 41.8 27.6 41.5 29.4 40.4 C32.4 38.6 32.8 34.4 30.6 32.1 C29.4 30.8 29.0 29.6 29.8 28.2 C31.2 25.8 29.9 23.2 26.6 22.8 Z"
                    stroke="#fcf8ee" stroke-width="1.45" opacity="0.95" />
                <!-- Inner body bevel contour -->
                <path d="M19.3 38.5 C21.8 39.8 26.2 39.8 28.7 38.5" stroke="#fcf8ee" stroke-width="0.85" opacity="0.38" />
                <!-- Straight neck & fretboard -->
                <path d="M22.2 22.8 V10.6 H25.8 V22.8" stroke="#fcf8ee" stroke-width="1.35" opacity="0.92" />
                <!-- Fret marks -->
                <path d="M22.4 14.2 H25.6 M22.4 17.2 H25.6 M22.4 20.2 H25.6" stroke="#fcf8ee" stroke-width="0.75" opacity="0.4" />
                <!-- Rectangular headstock -->
                <rect x="21.1" y="4.2" width="5.8" height="6.4" rx="1.1" stroke="#fcf8ee" stroke-width="1.35" opacity="0.94" />
                <!-- 4 side tuning pegs (2 left, 2 right) -->
                <path d="M21.1 6.0 H19.2 M21.1 8.8 H19.2 M26.9 6.0 H28.8 M26.9 8.8 H28.8" stroke="#e9c983" stroke-width="1.15" opacity="0.85" />
                <!-- 4 nylon strings -->
                <path d="M23.1 10.6 V36.2 M24.9 10.6 V36.2" stroke="#fcf8ee" stroke-width="0.7" opacity="0.35" />
                <!-- Sunmote golden ring rosette around soundhole -->
                <circle cx="24" cy="29.4" r="3.2" stroke="#e9c983" stroke-width="1.25" opacity="0.92" />
                <!-- Golden bridge -->
                <path d="M20.6 36.2 H27.4" stroke="#e9c983" stroke-width="1.45" opacity="0.92" />
                <!-- Starlight 4-point star inlays (soundhole & headstock) -->
                <path d="M24 27.1 L24.55 28.85 L26.3 29.4 L24.55 29.95 L24 31.7 L23.45 29.95 L21.7 29.4 L23.45 28.85 Z" fill="#89b8ff" opacity="0.95" />
                <path d="M24 5.7 L24.4 7.0 L25.7 7.4 L24.4 7.8 L24 9.1 L23.6 7.8 L22.3 7.4 L23.6 7.0 Z" fill="#89b8ff" opacity="0.9" />
            </g>
        </svg>`,

    // From CoastalOcarina.ts: horizontal glazed teardrop chamber + tapered cone tail,
    // angled mouthpiece, terracotta collar band, golden 4-point Starlight crest, 6 finger holes
    ocarina: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g transform="translate(24 24) rotate(-14) translate(-24 -24)" stroke-linecap="round" stroke-linejoin="round">
                <!-- Mouthpiece jutting upward-left -->
                <path d="M16.2 19.2 L14.6 13.8 L19.4 13.2 L20.8 18.0" stroke="#fcf8ee" stroke-width="1.45" opacity="0.94" />
                <!-- Horizontal teardrop chamber tapering smoothly to right cone tail -->
                <path d="M16.4 18.8 C10.4 19.6 7.2 23.2 7.6 27.4 C8.0 31.8 12.2 34.4 18.4 33.8 C25.2 33.2 33.2 29.8 39.8 25.8 C40.8 25.2 40.8 23.8 39.7 23.2 C34.2 20.4 27.2 18.0 20.6 18.0"
                    stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <!-- Ceramic highlight etching -->
                <path d="M10.8 28.2 C11.8 30.5 14.8 31.8 18.4 31.4" stroke="#fcf8ee" stroke-width="0.9" opacity="0.4" />
                <!-- Terracotta collar band wrapping waist -->
                <path d="M27.6 19.2 C29.2 22.8 29.2 27.4 27.4 31.2" stroke="#d96f49" stroke-width="1.65" opacity="0.92" />
                <path d="M25.8 18.8 C27.2 22.6 27.2 27.6 25.6 31.6" stroke="#fcf8ee" stroke-width="0.8" opacity="0.34" />
                <!-- 6 finger holes -->
                <circle cx="13.2" cy="24.2" r="1.25" stroke="#fcf8ee" stroke-width="1.1" opacity="0.85" />
                <circle cx="17.2" cy="23.2" r="1.35" stroke="#fcf8ee" stroke-width="1.1" opacity="0.88" />
                <circle cx="21.4" cy="23.4" r="1.25" stroke="#fcf8ee" stroke-width="1.1" opacity="0.85" />
                <circle cx="32.2" cy="24.4" r="1.05" stroke="#fcf8ee" stroke-width="1.05" opacity="0.78" />
                <circle cx="19.6" cy="27.8" r="1.15" stroke="#fcf8ee" stroke-width="1.05" opacity="0.82" />
                <circle cx="23.6" cy="27.2" r="1.15" stroke="#fcf8ee" stroke-width="1.05" opacity="0.82" />
                <!-- Golden 4-point Starlight crest -->
                <path d="M15.4 26.8 L16.0 28.5 L17.7 29.1 L16.0 29.7 L15.4 31.4 L14.8 29.7 L13.1 29.1 L14.8 28.5 Z" fill="#e9c983" opacity="0.95" />
            </g>
        </svg>`,

    // From GlassKalimba.ts: rounded octagonal ice-glass soundboard, brass top bridge bar,
    // 7 V-fanned staggered tines (longest in center), circular brass sound-hole bezel
    glassKalimba: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <!-- Octagonal ice-glass soundboard (taller than wide, matching scale 0.92 x 1.15) -->
                <polygon points="18.2,8.5 29.8,8.5 36.2,15.6 36.2,32.4 29.8,39.5 18.2,39.5 11.8,32.4 11.8,15.6"
                    stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <!-- Inner glass facet bevel -->
                <polygon points="19.2,11.2 28.8,11.2 33.8,16.8 33.8,31.2 28.8,36.8 19.2,36.8 14.2,31.2 14.2,16.8"
                    stroke="#fcf8ee" stroke-width="0.85" opacity="0.34" />
                <!-- Horizontal brass bridge bar -->
                <path d="M15.4 15.8 H32.6" stroke="#e9c983" stroke-width="1.65" opacity="0.92" />
                <!-- 7 staggered V-fanned tines (longest in center) -->
                <path d="M16.8 15.8 V21.4 M19.2 15.8 V23.4 M21.6 15.8 V25.2 M24 15.8 V26.8 M26.4 15.8 V25.2 M28.8 15.8 V23.4 M31.2 15.8 V21.4"
                    stroke="#fcf8ee" stroke-width="1.2" opacity="0.88" />
                <!-- Circular brass sound-hole bezel -->
                <circle cx="24" cy="31.6" r="3.4" stroke="#e9c983" stroke-width="1.35" opacity="0.9" />
                <!-- Subtle ice-glass starlight glint -->
                <circle cx="24" cy="31.6" r="1.1" fill="#89b8ff" opacity="0.92" />
                <path d="M31.8 12.2 L32.8 13.2" stroke="#89b8ff" stroke-width="1.1" opacity="0.7" />
            </g>
        </svg>`,

    // From HollowBambooFlute.ts: straight segmented bamboo shaft, 3 growth nodes,
    // brass end-ferrules, 1 embouchure + 6 finger holes, dangling seafoam rain-charm bead & tassel
    bambooFlute: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <!-- Rotated bamboo shaft (constructed symmetrically horizontal, rotated -36 deg) -->
                <g transform="translate(23 22) rotate(-36) translate(-23 -22)">
                    <!-- Main bamboo tube -->
                    <rect x="4.5" y="19.6" width="37" height="4.8" rx="1.6" stroke="#fcf8ee" stroke-width="1.45" opacity="0.95" />
                    <!-- Brass end-ferrules at both tips -->
                    <path d="M7.2 19.6 V24.4 M38.8 19.6 V24.4" stroke="#e9c983" stroke-width="1.4" opacity="0.92" />
                    <!-- 3 raised bamboo growth nodes -->
                    <path d="M13.5 19.0 V25.0 M22.5 19.0 V25.0 M32.0 19.0 V25.0" stroke="#fcf8ee" stroke-width="1.25" opacity="0.62" />
                    <!-- Embouchure + 6 finger holes -->
                    <circle cx="10.4" cy="22" r="1.05" fill="#fcf8ee" opacity="0.9" />
                    <circle cx="17.2" cy="22" r="0.8" fill="#fcf8ee" opacity="0.82" />
                    <circle cx="20.0" cy="22" r="0.8" fill="#fcf8ee" opacity="0.82" />
                    <circle cx="25.0" cy="22" r="0.8" fill="#fcf8ee" opacity="0.82" />
                    <circle cx="27.8" cy="22" r="0.8" fill="#fcf8ee" opacity="0.82" />
                    <circle cx="30.2" cy="22" r="0.8" fill="#fcf8ee" opacity="0.82" />
                    <circle cx="35.0" cy="22" r="0.8" fill="#fcf8ee" opacity="0.82" />
                </g>
                <!-- Dangling rain-charm cord, seafoam octahedron bead & flared tassel off lower-left tail -->
                <path d="M11.8 31.8 C12.4 34.4 13.8 35.6 15.6 36.2" stroke="#fcf8ee" stroke-width="1.15" opacity="0.72" />
                <polygon points="16.8,34.4 18.6,36.6 16.8,38.8 15.0,36.6" fill="#7cf7e4" opacity="0.95" />
                <path d="M17.4 38.6 L20.6 41.0 M16.8 39.0 L18.8 42.2 M16.2 38.9 L16.6 42.4" stroke="#e9c983" stroke-width="1.1" opacity="0.88" />
            </g>
        </svg>`,
};

export const PROP_ICONS: Record<PropIconId, string> = {
    // From ScryingCrystal.ts: stepped salt-stone plinth, wide 16:9 mirror screen,
    // flanking faceted hexagonal crystal spires + outer buttresses, brass lunar crescent finial
    scryCrystal: `
        <svg class="lt-glyph-svg lt-glyph-luminous-blue" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <!-- Stepped salt-stone plinth base -->
                <path d="M7.5 39.5 H40.5 M9.8 39.5 V36.6 H38.2 V39.5 M11.8 36.6 V33.8 H36.2 V36.6"
                    stroke="#fcf8ee" stroke-width="1.4" opacity="0.9" />
                <!-- Wide 16:9 mirror housing & inner screen bezel -->
                <rect x="13.2" y="16.2" width="21.6" height="14.6" rx="1.2" stroke="#fcf8ee" stroke-width="1.45" opacity="0.94" />
                <rect x="15.4" y="18.4" width="17.2" height="10.2" rx="0.8" stroke="#89b8ff" stroke-width="1.05" opacity="0.78" />
                <!-- Subtle mirror glint lines -->
                <path d="M18.2 26.2 L23.4 20.8 M24.2 26.4 L27.6 22.8" stroke="#89b8ff" stroke-width="0.95" opacity="0.55" />
                <!-- Left flanking hexagonal crystal spire + outer buttress -->
                <path d="M10.4 33.8 L10.0 16.4 L11.8 11.4 L13.4 16.4 L13.2 33.8" stroke="#fcf8ee" stroke-width="1.35" opacity="0.92" />
                <path d="M10.2 33.8 L6.8 25.4 L8.6 22.6 L10.3 27.6" stroke="#fcf8ee" stroke-width="1.15" opacity="0.68" />
                <!-- Right flanking hexagonal crystal spire + outer buttress -->
                <path d="M34.8 33.8 L34.6 16.4 L36.2 11.4 L38.0 16.4 L37.6 33.8" stroke="#fcf8ee" stroke-width="1.35" opacity="0.92" />
                <path d="M37.8 33.8 L41.2 25.4 L39.4 22.6 L37.7 27.6" stroke="#fcf8ee" stroke-width="1.15" opacity="0.68" />
                <!-- Brass lunar crescent finial crowning the top lintel -->
                <path d="M24 16.2 V13.6" stroke="#e9c983" stroke-width="1.25" opacity="0.9" />
                <path d="M20.6 9.8 A3.8 3.8 0 1 0 27.4 9.8 A3.0 3.0 0 1 1 20.6 9.8 Z" fill="#e9c983" opacity="0.92" />
            </g>
        </svg>`,

    // From PaperBoat.ts: pointed-prow origami hull, central triangular sail peak,
    // folded warm-gold wax-seal diamond at sail base, concentric etched ripples
    paperBoat: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round">
                <!-- Origami hull & central triangular sail peak -->
                <path d="M8.5 25.2 L15.4 33.0 H32.6 L39.5 25.2 L28.6 27.6 L24 13.8 L19.4 27.6 L8.5 25.2 Z"
                    stroke-width="1.5" opacity="0.95" />
                <!-- Crisp origami fold creases -->
                <path d="M24 13.8 V33.0" stroke-width="1.0" opacity="0.55" />
                <path d="M19.4 27.6 L24 32.8 L28.6 27.6" stroke-width="0.95" opacity="0.48" />
                <path d="M8.5 25.2 L24 32.8 L39.5 25.2" stroke-width="0.85" opacity="0.34" />
                <!-- Etched concentric water ripples -->
                <path d="M9.5 36.2 C13.2 34.4 16.8 34.4 20.4 36.2 C24.0 38.0 27.6 38.0 31.2 36.2 C33.8 34.9 36.4 34.6 38.8 35.4"
                    stroke-width="1.15" opacity="0.65" />
                <path d="M15.8 39.4 C18.6 38.2 21.4 38.2 24.0 39.4 C26.6 40.6 29.4 40.6 32.2 39.4"
                    stroke-width="0.9" opacity="0.38" />
            </g>
            <!-- Matte warm-gold folded note wax seal tucked at sail base -->
            <polygon points="24,23.2 25.8,25.0 24,26.8 22.2,25.0" fill="#e9c983" opacity="0.94" />
        </svg>`,

    // From ValleyDecor.ts (pocketConsole): horizontal retro handheld (0.38 x 0.24),
    // cross D-pad on left, glowing teal center LCD screen, two diagonal rose-coral A/B buttons on right
    pocketConsole: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <!-- Horizontal handheld shell -->
                <rect x="6.5" y="13.5" width="35" height="21" rx="4.8" stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <!-- Center recessed teal LCD screen -->
                <rect x="17.2" y="17.4" width="13.6" height="11.2" rx="1.6" stroke="#7cf7e4" stroke-width="1.2" opacity="0.88" />
                <!-- Tiny tide-runner wave inside screen -->
                <path d="M19.0 24.6 C20.4 23.4 21.8 23.4 23.2 24.6 C24.6 25.8 26.0 25.8 27.4 24.6 L29.0 23.6"
                    stroke="#7cf7e4" stroke-width="1.0" opacity="0.65" />
                <!-- Cross D-pad on left -->
                <path d="M11.8 20.6 V26.6 M8.8 23.6 H14.8" stroke="#fcf8ee" stroke-width="1.65" opacity="0.9" />
                <!-- Two diagonal round action buttons on right -->
                <circle cx="34.2" cy="25.2" r="1.45" fill="#e87b89" opacity="0.9" />
                <circle cx="37.4" cy="22.0" r="1.45" fill="#e87b89" opacity="0.9" />
                <!-- Subtle start/select ticks -->
                <path d="M21.4 31.2 H23.0 M25.0 31.2 H26.6" stroke="#fcf8ee" stroke-width="1.05" opacity="0.48" />
            </g>
        </svg>`,

    // From ChristmasTreeProp.ts: 4 snow-dusted pine tiers, draped tree skirt base, warm gold star topper
    christmasTree: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round">
                <path d="M24 11.8 L18.2 19.2 H29.8 Z" stroke-width="1.4" opacity="0.95" />
                <path d="M19.8 19.2 L14.8 26.2 H33.2 L28.2 19.2" stroke-width="1.45" opacity="0.95" />
                <path d="M16.4 26.2 L11.8 33.4 H36.2 L31.6 26.2" stroke-width="1.45" opacity="0.95" />
                <path d="M22.2 33.4 V37.2 M25.8 33.4 V37.2" stroke-width="1.35" opacity="0.85" />
                <path d="M16.5 39.2 Q24 36.2 31.5 39.2" stroke-width="1.4" opacity="0.82" />
                <path d="M18.6 22.8 Q24 25.0 29.4 22.8 M15.2 29.8 Q24 32.6 32.8 29.8" stroke-width="0.95" opacity="0.48" />
            </g>
            <path d="M24 5.8 L25.3 8.8 L28.2 10.0 L25.3 11.2 L24 14.0 L22.7 11.2 L19.8 10.0 L22.7 8.8 Z" fill="#e9c983" opacity="0.96" />
        </svg>`,

    // From DoubleBenchProp.ts: wide cedar two-seat bench with slatted backrest, two cushions, center lantern finial
    doubleBench: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9.5 19.5 H38.5 M11 26.5 H37" stroke-width="1.45" opacity="0.95" />
                <path d="M13 19.5 V26.5 M18.5 19.5 V26.5 M24 19.5 V26.5 M29.5 19.5 V26.5 M35 19.5 V26.5" stroke-width="1.1" opacity="0.62" />
                <rect x="7.5" y="26.5" width="33" height="4.2" rx="1.2" stroke-width="1.5" opacity="0.96" />
                <rect x="11.2" y="24.2" width="10.4" height="2.4" rx="1.0" stroke-width="1.1" opacity="0.72" />
                <rect x="26.4" y="24.2" width="10.4" height="2.4" rx="1.0" stroke-width="1.1" opacity="0.72" />
                <path d="M12.5 30.8 V38.5 M35.5 30.8 V38.5 M10 38.5 H15.5 M32.5 38.5 H38 M12.5 34.5 H35.5" stroke-width="1.35" opacity="0.86" />
                <path d="M24 19.5 V15.2 M21.2 12.2 L24 10.4 L26.8 12.2" stroke-width="1.25" opacity="0.82" />
            </g>
            <rect x="22.6" y="12.4" width="2.8" height="3.2" rx="0.8" fill="#e9c983" opacity="0.96" />
        </svg>`,
};

export const ACCESSORY_ICONS: Record<string, string> = {
    none: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="24" cy="24" r="12" stroke-width="1.45" opacity="0.72" />
                <path d="M15.6 32.4 L32.4 15.6" stroke-width="1.45" opacity="0.72" />
            </g>
        </svg>`,

    hollyHeadband: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round">
                <path d="M11.5 34.5 C10.8 20.5 16.5 14.5 24 14.5 C31.5 14.5 37.2 20.5 36.5 34.5" stroke-width="1.55" opacity="0.92" />
                <path d="M31.2 16.4 C27.8 13.0 25.0 16.0 29.2 18.2 C26.6 20.2 29.2 22.8 32.2 19.6" stroke-width="1.35" opacity="0.9" />
                <path d="M32.4 16.6 C36.2 13.4 39.2 16.8 34.4 18.8 C37.2 21.0 34.6 23.4 31.8 19.8" stroke-width="1.35" opacity="0.9" />
                <path d="M31.6 14.2 L33.8 10.0 L35.8 13.8 M28.6 14.6 L26.2 10.8 L29.8 12.6" stroke-width="1.15" opacity="0.62" />
            </g>
            <circle cx="31.8" cy="17.8" r="1.8" fill="#d96f49" opacity="0.95" />
            <circle cx="34.2" cy="19.2" r="1.45" fill="#d96f49" opacity="0.9" />
            <circle cx="30.0" cy="19.4" r="1.45" fill="#d96f49" opacity="0.9" />
        </svg>`,

    frostAntlers: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round">
                <path d="M13 38.5 C12.8 27.5 17.4 23.2 24 23.2 C30.6 23.2 35.2 27.5 35 38.5" stroke-width="1.5" opacity="0.9" />
                <path d="M18.2 24.4 C15.2 20.0 13.2 14.8 14.4 9.5" stroke-width="1.5" opacity="0.96" />
                <path d="M15.6 18.8 C17.6 16.8 19.2 15.0 19.8 12.6" stroke-width="1.3" opacity="0.88" />
                <path d="M14.2 14.4 C11.6 13.2 10.2 11.4 9.8 9.2" stroke-width="1.25" opacity="0.85" />
                <path d="M29.8 24.4 C32.8 20.0 34.8 14.8 33.6 9.5" stroke-width="1.5" opacity="0.96" />
                <path d="M32.4 18.8 C30.4 16.8 28.8 15.0 28.2 12.6" stroke-width="1.3" opacity="0.88" />
                <path d="M33.8 14.4 C36.4 13.2 37.8 11.4 38.2 9.2" stroke-width="1.25" opacity="0.85" />
            </g>
            <circle cx="18.2" cy="18.6" r="1.6" fill="#e9c983" opacity="0.95" />
            <circle cx="29.8" cy="18.6" r="1.6" fill="#e9c983" opacity="0.95" />
        </svg>`,

    starlightBellClip: `
        <svg class="lt-glyph-svg lt-glyph-luminous-blue" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round">
                <path d="M24 9.5 L26.2 16.6 L33.5 19.0 L26.2 21.4 L24 28.5 L21.8 21.4 L14.5 19.0 L21.8 16.6 Z" stroke-width="1.45" opacity="0.96" />
                <path d="M18.6 13.6 L21.6 16.6 M29.4 13.6 L26.4 16.6 M18.6 24.4 L21.6 21.4 M29.4 24.4 L26.4 21.4" stroke-width="1.15" opacity="0.65" />
                <path d="M21.8 26.2 C19.8 31.4 18.6 35.6 17.6 39.2 M26.2 26.2 C27.8 30.8 28.4 34.4 27.6 37.8" stroke-width="1.25" opacity="0.72" />
            </g>
            <circle cx="24" cy="19.0" r="1.8" fill="#89b8ff" opacity="0.92" />
            <circle cx="24" cy="31.8" r="2.6" fill="#e9c983" opacity="0.95" />
        </svg>`,
};

export const UTILITY_ICONS = {
    // Delicate etched shrine padlock for locked tiles
    lock: `
        <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3.5" y="7.2" width="9" height="6.3" rx="1.6" />
            <path d="M5.5 7.2V5.3a2.5 2.5 0 0 1 5 0v1.9" />
            <circle cx="8" cy="10.3" r="0.75" fill="currentColor" stroke="none" />
        </svg>`,

    // Compact curved return-to-hand glyph (pick up placed Scrying Glass)
    recall: `
        <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5.2 6.2L2.8 8.6l2.4 2.4" />
            <path d="M3.2 8.6h6.4a3.2 3.2 0 1 1 0 6.4H7.5" />
        </svg>`,

    // Tiny playing sound-wave badge for active instrument tile
    playingWave: `
        <svg class="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="#e9c983" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <path d="M3.5 9.5v-3M6.5 11.5v-7M9.5 10v-4M12.5 11v-6" />
        </svg>`,
} as const;

/**
 * Floating two-tone cream-gold & starlight HUD time-of-day icons (matching Moon & Audio)
 */
export const HUD_TIME_ICONS: Record<TimeMode, string> = {
    morning: `
        <svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="4.6" fill="#e9c983" />
            <path d="M12 7.4a4.6 4.6 0 0 0-4.6 4.6h9.2A4.6 4.6 0 0 0 12 7.4z" fill="#fff3cf" opacity="0.82" />
            <path d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5"
                stroke="#fff3cf" stroke-width="1.8" stroke-linecap="round" opacity="0.92" />
        </svg>`,
    golden: `
        <svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M6.8 16.5a5.2 5.2 0 0 1 10.4 0H6.8z" fill="#e9c983" />
            <path d="M7.6 16.5a4.4 4.4 0 0 1 4.4-4.4v4.4H7.6z" fill="#fff3cf" opacity="0.72" />
            <path d="M12 5.2v2.4M6.2 8.4l1.7 1.7M17.8 8.4l-1.7 1.7" stroke="#fff3cf" stroke-width="1.75" stroke-linecap="round" opacity="0.9" />
            <path d="M3.2 17h17.6" stroke="#fff3cf" stroke-width="1.8" stroke-linecap="round" />
            <path d="M7 20h10" stroke="#89b8ff" stroke-width="1.5" stroke-linecap="round" opacity="0.8" />
        </svg>`,
    dusk: `
        <svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M7.2 16a4.8 4.8 0 0 1 9.6 0H7.2z" fill="#e9c983" opacity="0.92" />
            <path d="M3.2 16.4h17.6" stroke="#89b8ff" stroke-width="1.8" stroke-linecap="round" />
            <path d="M7.2 19.6h9.6" stroke="#89b8ff" stroke-width="1.5" stroke-linecap="round" opacity="0.68" />
            <path d="M17.4 4.8l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z" fill="#89b8ff" />
        </svg>`,
    night: `
        <svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M18.8 14.4A7.6 7.6 0 1 1 9.6 5.2a6.0 6.0 0 0 0 9.2 9.2z" fill="#e9c983" />
            <path d="M11.6 18.2a6.0 6.0 0 0 1-5.4-7.6 7.6 7.6 0 0 0 12.6 3.8 6.1 6.1 0 0 1-7.2 3.8z" fill="#fff3cf" opacity="0.72" />
            <path d="M17.2 4.8l.75 2.05 2.05.75-2.05.75-.75 2.05-.75-2.05-2.05-.75 2.05-.75z" fill="#89b8ff" />
        </svg>`,
    drizzle: `
        <svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M17.8 14.8H7.2a4.2 4.2 0 0 1-.5-8.35A5.6 5.6 0 0 1 17.4 7.8a3.6 3.6 0 0 1 .4 7z" fill="#e6ecf2" />
            <path d="M17.4 7.8A5.6 5.6 0 0 0 6.7 6.45a4.2 4.2 0 0 0-3.7 4.15h17.8a3.6 3.6 0 0 0-3.4-2.8z" fill="#fcf8ee" opacity="0.78" />
            <path d="M8.6 17.2l-.9 2.6M12.6 16.8l-.9 2.8M16.6 17.2l-.9 2.6" stroke="#89b8ff" stroke-width="1.9" stroke-linecap="round" />
        </svg>`,
};

/** Floating airy cream-gold & starlight audio icons (matching Moon / Sunmote / Starlight) */
export const HUD_AUDIO_ICONS = {
    on: `
        <svg class="w-[21px] h-[21px] sm:w-[23px] sm:h-[23px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M3.6 9.5h3.4l4.4-3.6c.5-.4 1.2-.1 1.2.6v11c0 .7-.7 1-1.2.6l-4.4-3.6H3.6c-.6 0-1-.4-1-1v-3c0-.6.4-1 1-1z" fill="#e9c983" />
            <path d="M3.6 9.5h3.4l4.4-3.6c.5-.4 1.2-.1 1.2.6V12H2.6v-1.5c0-.6.4-1 1-1z" fill="#fff3cf" opacity="0.78" />
            <path d="M14.8 9a4.2 4.2 0 0 1 0 6" stroke="#89b8ff" stroke-width="1.95" stroke-linecap="round" />
            <path d="M17.3 6.6a7.6 7.6 0 0 1 0 10.8" stroke="#89b8ff" stroke-width="1.9" stroke-linecap="round" opacity="0.82" />
        </svg>`,
    off: `
        <svg class="w-[21px] h-[21px] sm:w-[23px] sm:h-[23px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M3.6 9.5h3.4l4.4-3.6c.5-.4 1.2-.1 1.2.6v11c0 .7-.7 1-1.2.6l-4.4-3.6H3.6c-.6 0-1-.4-1-1v-3c0-.6.4-1 1-1z" fill="#fcf8ee" opacity="0.62" />
            <path d="M15.8 9.2l4.6 5.6M20.4 9.2l-4.6 5.6" stroke="#89b8ff" stroke-width="1.95" stroke-linecap="round" opacity="0.85" />
        </svg>`,
} as const;

/** Floating airy cream-gold & starlight fullscreen corner brackets */
export const HUD_FULLSCREEN_ICONS = {
    enter: `
        <svg class="w-[20px] h-[20px] sm:w-[22px] sm:h-[22px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M8.5 4.5H5.5a1 1 0 0 0-1 1v3M15.5 4.5h3a1 1 0 0 1 1 1v3M19.5 15.5v3a1 1 0 0 1-1 1h-3M4.5 15.5v3a1 1 0 0 0 1 1h3"
                stroke="#fff3cf" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M12 9.4l.65 1.95L14.6 12l-1.95.65L12 14.6l-.65-1.95L9.4 12l1.95-.65z" fill="#89b8ff" />
        </svg>`,
    exit: `
        <svg class="w-[20px] h-[20px] sm:w-[22px] sm:h-[22px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4.5 8.5h3a1 1 0 0 0 1-1v-3M19.5 8.5h-3a1 1 0 0 1-1-1v-3M15.5 19.5v-3a1 1 0 0 1 1-1h3M8.5 19.5v-3a1 1 0 0 0-1-1h-3"
                stroke="#fff3cf" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M12 9.4l.65 1.95L14.6 12l-1.95.65L12 14.6l-.65-1.95L9.4 12l1.95-.65z" fill="#89b8ff" />
        </svg>`,
} as const;

/** Inline currency micro-glyphs for symbol-first cost buttons & balances */
export const CURRENCY_MINI_ICONS = {
    sunmote: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 19,12 12,21 5,12" fill="#ffe14d" /><polygon points="12,3 19,12 12,12" fill="#fff6a8" /><circle cx="12" cy="12" r="2.2" fill="#fffbe0" /></svg>`,
    starlight: `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8L15 9L22.2 12L15 15L12 22.2L9 15L1.8 12L9 9Z" fill="#547eff" /><path d="M12 1.8L15 9L22.2 12L12 12Z" fill="#89b8ff" /><circle cx="12" cy="12" r="2.1" fill="#e6f2ff" /></svg>`,
} as const;
