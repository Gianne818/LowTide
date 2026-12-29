import type { ConsoleGameIconKey } from '../minigames/consoleGames';

/**
 * Optically balanced 24x24 SVG icons for Pocket Console & Tide Runner.
 * Every icon uses `w-full h-full block` inside an explicitly sized wrapper
 * or inherits its container's font-size cleanly without overflow.
 */

const BASE = 'fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"';

export const CONSOLE_ICONS = {
    // Optically shifted +1px right so the triangle sits dead-center visually
    play: `<svg class="console-svg" viewBox="0 0 24 24"><polygon points="8.5 5 19.5 12 8.5 19 8.5 5" fill="currentColor"/></svg>`,
    replay: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`,
    trophy: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M5 21h14"/><path d="M10 14.5V17c0 .8-.5 1.5-1.2 1.8L7.5 21"/><path d="M14 14.5V17c0 .8.5 1.5 1.2 1.8L16.5 21"/><path d="M18 3H6v6a6 6 0 0 0 12 0V3Z"/></svg>`,
    clock: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 1.8"/></svg>`,
    grid: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/></svg>`,
    expand: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/></svg>`,
    compress: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/></svg>`,
    close: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
    back: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="m15 18-6-6 6-6"/></svg>`,
    refresh: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`,
    spark: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M12 3l2.3 5.7L20 11l-5.7 2.3L12 19l-2.3-5.7L4 11l5.7-2.3L12 3z"/></svg>`,
    route: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M4 19 10 5"/><path d="M20 19 14 5"/><path d="M12 8v2"/><path d="M12 14v2"/></svg>`,
    bolt: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M13 2 4 14h7l-1 8 10-12h-7l0-8z"/></svg>`,
    wave: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M2 12c2-2.2 4-2.2 6 0s4 2.2 6 0 4-2.2 6 0"/><path d="M2 17c2-2.2 4-2.2 6 0s4 2.2 6 0 4-2.2 6 0"/><path d="M2 7c2-2.2 4-2.2 6 0s4 2.2 6 0 4-2.2 6 0"/></svg>`,
    sun: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2"/><path d="M12 19.5v2"/><path d="m5.3 5.3 1.4 1.4"/><path d="m17.3 17.3 1.4 1.4"/><path d="M2.5 12h2"/><path d="M19.5 12h2"/><path d="m5.3 18.7 1.4-1.4"/><path d="m17.3 6.7 1.4-1.4"/></svg>`,
    sunset: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M12 10V3"/><path d="m5.3 10.9 1.4 1.4"/><path d="M2.5 18h2"/><path d="M19.5 18h2"/><path d="m18.7 10.9-1.4 1.4"/><path d="M21.5 21.5H2.5"/><path d="M16 18a4 4 0 0 0-8 0"/></svg>`,
    moon: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
    cartridge: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 7h8"/><rect x="8" y="11" width="8" height="6" rx="1.2"/></svg>`,
    lantern: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M9 3h6"/><path d="M10 3v2.5"/><path d="M14 3v2.5"/><rect x="6.5" y="5.5" width="11" height="13" rx="4.5"/><path d="M9.5 18.5h5"/><path d="M12 18.5V21"/><path d="M12 9.5v5"/></svg>`,
    pencil: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m14.5 5.5 4 4"/></svg>`,
    undo: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>`,
    trash: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`,
    users: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    send: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`,
    layers: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z"/><path d="m3.5 12 8.5 4.5L20.5 12"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/></svg>`,
    flask: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M9 3h6"/><path d="M10 3v5.5L5.2 17a2.5 2.5 0 0 0 2.2 3.7h9.2a2.5 2.5 0 0 0 2.2-3.7L14 8.5V3"/><path d="M7.5 14h9"/></svg>`,
    droplet: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M12 2.8 6.2 10.6a7 7 0 1 0 11.6 0L12 2.8Z"/><path d="M9.5 15.2a2.8 2.8 0 0 0 2.5 1.8"/></svg>`,
    puck: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.5"/><path d="M12 18v2.5"/></svg>`,
    flip: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><circle cx="9.5" cy="12" r="5.5"/><path d="M14.5 6.8a5.5 5.5 0 0 1 0 10.4" fill="currentColor" stroke="none"/><circle cx="14.5" cy="12" r="5.5"/></svg>`,
    four: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="8.5" cy="14.5" r="1.4"/></svg>`,
    ship: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M3 15.5 5.5 19h13l2.5-3.5H3Z"/><path d="M12 4.5v11"/><path d="M12 5.5 18 12.5h-6"/><path d="M12 7.5 7 12.5h5"/></svg>`,
    slide: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.6"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.6" fill="currentColor" fill-opacity="0.2"/><rect x="3.5" y="13" width="17" height="7.5" rx="1.6"/><path d="M9.5 16.75h5"/><path d="m12.75 14.75 2 2-2 2"/></svg>`,
    paddle: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><rect x="3.5" y="4.5" width="7.5" height="3.2" rx="1"/><rect x="13" y="4.5" width="7.5" height="3.2" rx="1"/><circle cx="14" cy="13.2" r="2.1" fill="currentColor" stroke="none"/><rect x="6" y="18.2" width="12" height="2.6" rx="1.3"/></svg>`,
    blocks: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><rect x="4" y="4" width="6" height="6" rx="1.2"/><rect x="10" y="4" width="6" height="6" rx="1.2"/><rect x="4" y="10" width="6" height="6" rx="1.2"/><rect x="14" y="14" width="6" height="6" rx="1.2"/><rect x="14" y="8" width="6" height="6" rx="1.2" opacity="0.55"/></svg>`,
    rune: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><rect x="5" y="3.5" width="14" height="13" rx="2.5"/><path d="M9 12.5 12 6.5l3 6"/><path d="M10.1 10.6h3.8"/><path d="M3.5 19.8c2-1.4 4-1.4 5.7 0s3.7 1.4 5.6 0 3.7-1.4 5.7 0"/></svg>`,
    dots: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M6 6h12v12H6z" opacity="0.5"/><path d="M6 6h12M6 6v12"/><circle cx="6" cy="6" r="2" fill="currentColor" stroke="none"/><circle cx="18" cy="6" r="2" fill="currentColor" stroke="none"/><circle cx="6" cy="18" r="2" fill="currentColor" stroke="none"/><circle cx="18" cy="18" r="2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6"/></svg>`,
    checkers: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><rect x="3.5" y="3.5" width="8.5" height="8.5" fill="currentColor" fill-opacity="0.22" stroke="none"/><rect x="12" y="12" width="8.5" height="8.5" fill="currentColor" fill-opacity="0.22" stroke="none"/><circle cx="16.25" cy="7.75" r="2.6"/><path d="M14.9 7.8h2.7"/><circle cx="7.75" cy="16.25" r="2.6" fill="currentColor" stroke="none"/></svg>`,
    help: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 0 1 5 1c0 1.7-2.5 2.2-2.5 3.5"/><circle cx="12" cy="17.2" r=".7" fill="currentColor" stroke="none"/></svg>`,
    download: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 19h14"/></svg>`,
    check: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`,
    upload: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 19h14"/></svg>`,
    wifiOff: `<svg class="console-svg" viewBox="0 0 24 24" ${BASE}><path d="m2 2 20 20"/><path d="M8.5 16.4a5 5 0 0 1 7 0"/><path d="M5 12.8a10 10 0 0 1 5.2-2.5"/><path d="M16.5 11.4a10 10 0 0 1 2.5 1.4"/><path d="M1.4 9.3a15 15 0 0 1 4.2-2.8"/><path d="M10.7 5.1a15 15 0 0 1 11.9 4.2"/><circle cx="12" cy="20" r="0.8" fill="currentColor" stroke="none"/></svg>`,
} as const;

/**
 * LowTide Tier B — 90/10 Etched Coastal Cartridge Emblems (48×48).
 * Matches `src/ui/lowtideIcons.ts` visual grammar:
 * - 90% crisp etched ivory linework (`#fcf8ee`, primary 1.45–1.55, inner etching 0.85–1.0 at 0.36–0.48 opacity)
 * - 10% restrained focal accent (`#e9c983`, `#89b8ff`, `#7cf7e4`, or `#d96f49`)
 * - Matte by default, symmetrical silhouettes, zero raster images.
 */
export const CONSOLE_CARTRIDGE_EMBLEMS: Record<ConsoleGameIconKey, string> = {
    // 01 Tide Runner: receding boardwalk pier with lantern posts & curling seafoam crest
    wave: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <path d="M11 33 L20.5 11 H27.5 L37 33" stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <path d="M14.5 26 H33.5 M17.5 19 H30.5 M19.4 14.5 H28.6" stroke="#fcf8ee" stroke-width="0.9" opacity="0.42" />
                <path d="M16.5 21 V16 M31.5 21 V16" stroke="#fcf8ee" stroke-width="1.15" opacity="0.82" />
                <circle cx="16.5" cy="14.6" r="1.45" fill="#e9c983" opacity="0.95" />
                <circle cx="31.5" cy="14.6" r="1.45" fill="#e9c983" opacity="0.95" />
                <path d="M7 35 C12 31.5, 16.5 31.5, 20.5 35 C24.5 38.5, 29 38.5, 33 35 C35.5 33, 38.5 33, 41 35" stroke="#7cf7e4" stroke-width="1.55" opacity="0.95" />
                <path d="M10 39.5 C15 37, 20 37, 24 39.5 C28 42, 33 42, 38 39.5" stroke="#fcf8ee" stroke-width="0.95" opacity="0.45" />
            </g>
        </svg>`,

    // 02 Lantern Drop: glass tide-jar holding stacked charms & gold crescent moon lantern
    lantern: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <rect x="17" y="7.5" width="14" height="3.2" rx="1.4" stroke="#fcf8ee" stroke-width="1.4" opacity="0.94" />
                <path d="M18.5 10.7 V13.5 C14.4 15.2 12.6 18.4 12.6 22.8 V34.8 C12.6 38.2 15.2 40.5 18.6 40.5 H29.4 C32.8 40.5 35.4 38.2 35.4 34.8 V22.8 C35.4 18.4 33.6 15.2 29.5 13.5 V10.7"
                    stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <path d="M15.8 21.5 V34" stroke="#fcf8ee" stroke-width="0.9" opacity="0.36" />
                <circle cx="19.2" cy="35.2" r="2.8" stroke="#fcf8ee" stroke-width="1.15" opacity="0.82" />
                <circle cx="28.8" cy="34.8" r="3.2" stroke="#fcf8ee" stroke-width="1.15" opacity="0.82" />
                <circle cx="23.5" cy="30.6" r="2.2" stroke="#fcf8ee" stroke-width="1.05" opacity="0.72" />
                <path d="M25.6 18.4 A5.4 5.4 0 1 0 29.6 26.8 A4.2 4.2 0 1 1 25.6 18.4 Z" fill="#e9c983" opacity="0.95" />
                <circle cx="27.2" cy="21.4" r="1.0" fill="#fff8e0" opacity="0.95" />
            </g>
        </svg>`,

    // 03 Sand Sketch: angled driftwood stylus nib tracing a looping coastal wave ribbon
    pencil: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <g transform="translate(24 22) rotate(36) translate(-24 -22)">
                    <rect x="21" y="7" width="6" height="21" rx="1.6" stroke="#fcf8ee" stroke-width="1.45" opacity="0.95" />
                    <path d="M21 11.5 H27" stroke="#fcf8ee" stroke-width="0.95" opacity="0.45" />
                    <path d="M21 28 L24 35.5 L27 28" stroke="#fcf8ee" stroke-width="1.45" opacity="0.95" />
                    <line x1="24" y1="13.5" x2="24" y2="25.5" stroke="#fcf8ee" stroke-width="0.8" opacity="0.34" />
                </g>
                <path d="M9 36 C13 31, 18.5 31, 21.5 35 C24.5 39, 30.5 39.5, 35.5 35.5" stroke="#89b8ff" stroke-width="1.5" opacity="0.95" />
                <path d="M35.5 29 L36.1 30.6 L37.7 31.2 L36.1 31.8 L35.5 33.4 L34.9 31.8 L33.3 31.2 L34.9 30.6 Z" fill="#89b8ff" opacity="0.9" />
            </g>
        </svg>`,

    // 04 Pier Stack: cantilevered isometric driftwood planks rising toward a gold top plank
    layers: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <polygon points="24,10 38,16.5 24,23 10,16.5" stroke="#e9c983" stroke-width="1.55" fill="#e9c983" fill-opacity="0.22" />
                <path d="M10 16.5 V19.8 L24 26.3 L38 19.8 V16.5" stroke="#e9c983" stroke-width="1.3" opacity="0.9" />
                <path d="M12.5 24.5 L24 30 L35.5 24.5" stroke="#fcf8ee" stroke-width="1.45" opacity="0.92" />
                <path d="M12.5 24.5 V27.6 L24 33.1 L35.5 27.6 V24.5" stroke="#fcf8ee" stroke-width="1.15" opacity="0.62" />
                <path d="M10.5 31.8 L24 38.2 L37.5 31.8" stroke="#fcf8ee" stroke-width="1.45" opacity="0.9" />
                <path d="M10.5 31.8 V34.8 L24 41.2 L37.5 34.8 V31.8" stroke="#fcf8ee" stroke-width="1.0" opacity="0.45" />
            </g>
        </svg>`,

    // 05 Tide Sort: twin slim corked apothecary vials, one gently pouring a seafoam arc
    flask: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <!-- Left standing vial -->
                <path d="M12 19 H19 V21.5 C20.4 22.8 20.6 24.2 20.6 25.8 V35.8 C20.6 38.1 18.4 39.8 15.5 39.8 C12.6 39.8 10.4 38.1 10.4 35.8 V25.8 C10.4 24.2 10.6 22.8 12 21.5 Z"
                    stroke="#fcf8ee" stroke-width="1.45" opacity="0.95" />
                <line x1="10.8" y1="30.5" x2="20.2" y2="30.5" stroke="#7cf7e4" stroke-width="1.35" opacity="0.92" />
                <line x1="10.8" y1="34.8" x2="20.2" y2="34.8" stroke="#fcf8ee" stroke-width="0.85" opacity="0.42" />
                <rect x="13" y="16" width="5" height="3" rx="0.9" stroke="#fcf8ee" stroke-width="1.15" opacity="0.72" />
                <!-- Right tilted pouring vial -->
                <g transform="translate(32 18) rotate(-40) translate(-32 -18)">
                    <path d="M29 10 H35 V12.5 C36.4 13.8 36.6 15.2 36.6 16.8 V26.8 C36.6 29.1 34.4 30.8 32 30.8 C29.6 30.8 27.4 29.1 27.4 26.8 V16.8 C27.4 15.2 27.6 13.8 29 12.5 Z"
                        stroke="#fcf8ee" stroke-width="1.45" opacity="0.95" />
                    <line x1="27.8" y1="21.5" x2="36.2" y2="21.5" stroke="#fcf8ee" stroke-width="0.85" opacity="0.42" />
                </g>
                <!-- Clean pouring seafoam arc into standing vial -->
                <path d="M26 14.5 C20 14.2, 16 18.2, 15.6 28.5" stroke="#7cf7e4" stroke-width="1.5" opacity="0.95" />
                <circle cx="15.6" cy="31.5" r="1.2" fill="#7cf7e4" opacity="0.95" />
            </g>
        </svg>`,

    // 06 Tide Flood: diamond coastal mosaic grid with central coral-gold droplet
    droplet: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <polygon points="24,8 40,24 24,40 8,24" stroke="#fcf8ee" stroke-width="1.45" opacity="0.92" />
                <path d="M16 16 L32 32 M32 16 L16 32" stroke="#fcf8ee" stroke-width="0.95" opacity="0.4" />
                <path d="M12 20 L28 36 M20 12 L36 28" stroke="#fcf8ee" stroke-width="0.8" opacity="0.28" />
                <path d="M24 16.5 L18.2 24.4 A6.2 6.2 0 1 0 29.8 24.4 Z" fill="#d96f49" fill-opacity="0.28" stroke="#e9c983" stroke-width="1.5" />
                <circle cx="24" cy="26.8" r="1.6" fill="#e9c983" opacity="0.95" />
            </g>
        </svg>`,

    // 07 Shell Smash: symmetrical tidepool rink with twin strikers and starlight pearl puck
    puck: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <rect x="8.5" y="12.5" width="31" height="23" rx="11.5" stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <line x1="24" y1="12.8" x2="24" y2="35.2" stroke="#fcf8ee" stroke-width="0.9" opacity="0.4" />
                <circle cx="24" cy="24" r="5" stroke="#fcf8ee" stroke-width="0.9" opacity="0.38" />
                <circle cx="15.2" cy="24" r="3" stroke="#fcf8ee" stroke-width="1.35" opacity="0.92" />
                <circle cx="32.8" cy="24" r="3" stroke="#fcf8ee" stroke-width="1.35" opacity="0.92" />
                <circle cx="24" cy="24" r="2.35" fill="#7cf7e4" opacity="0.95" />
            </g>
        </svg>`,

    // 08 Tide Flip: overlapping scalloped coastal shells with subtle gold flip arc
    flip: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <circle cx="19" cy="25" r="9.5" stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <path d="M19 34.5 L14.5 18.5 M19 34.5 L19 16 M19 34.5 L23.5 18.5" stroke="#fcf8ee" stroke-width="0.85" opacity="0.38" />
                <circle cx="29" cy="23" r="9.5" stroke="#e9c983" stroke-width="1.5" fill="#e9c983" fill-opacity="0.2" />
                <path d="M29 32.5 L25 16.5 M29 32.5 L29 14 M29 32.5 L33 16.5" stroke="#e9c983" stroke-width="0.85" opacity="0.52" />
                <path d="M17.5 11.2 C21.5 8.2, 26.5 8.2, 30.2 11" stroke="#fcf8ee" stroke-width="1.1" opacity="0.72" />
                <path d="M28.2 8.8 L30.6 11.2 L27.6 12.2" stroke="#fcf8ee" stroke-width="1.1" opacity="0.72" />
            </g>
        </svg>`,

    // 09 Pearl Four: framed coastal rack with 4 diagonally aligned gold pearls
    four: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <rect x="9" y="11" width="30" height="26" rx="4.5" stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <path d="M16.5 11 V37 M24 11 V37 M31.5 11 V37" stroke="#fcf8ee" stroke-width="0.8" opacity="0.26" />
                <circle cx="13.5" cy="28" r="2.2" stroke="#fcf8ee" stroke-width="1.1" opacity="0.62" />
                <circle cx="13.5" cy="33" r="2.2" stroke="#fcf8ee" stroke-width="1.1" opacity="0.62" />
                <circle cx="20.2" cy="33" r="2.2" stroke="#fcf8ee" stroke-width="1.1" opacity="0.62" />
                <circle cx="27.8" cy="33" r="2.2" stroke="#fcf8ee" stroke-width="1.1" opacity="0.62" />
                <!-- 4-in-a-row diagonal gold pearls -->
                <circle cx="13.5" cy="18.2" r="2.55" fill="#e9c983" opacity="0.95" />
                <circle cx="20.2" cy="23" r="2.55" fill="#e9c983" opacity="0.95" />
                <circle cx="27.8" cy="27.8" r="2.55" fill="#e9c983" opacity="0.95" />
                <circle cx="34.5" cy="32.6" r="2.55" fill="#e9c983" opacity="0.95" />
                <line x1="12.5" y1="17.5" x2="35.5" y2="33.3" stroke="#e9c983" stroke-width="1.05" opacity="0.55" />
            </g>
        </svg>`,

    // 10 Tide Fleet: coastal sailing vessel above compass rose & starlight north point
    ship: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <path d="M10 30 H38 L34.2 36.2 H13.8 Z" stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <line x1="24" y1="12.5" x2="24" y2="30" stroke="#fcf8ee" stroke-width="1.45" opacity="0.92" />
                <path d="M24 14.2 L35 26.8 H24 Z" stroke="#fcf8ee" stroke-width="1.4" opacity="0.94" />
                <path d="M24 17.5 L15 26.8 H24 Z" stroke="#fcf8ee" stroke-width="1.25" opacity="0.72" />
                <path d="M24 7.5 L25.0 10.0 L27.5 11.0 L25.0 12.0 L24 14.5 L23.0 12.0 L20.5 11.0 L23.0 10.0 Z" fill="#89b8ff" opacity="0.95" />
                <path d="M9 40 C13.5 38, 17.5 38, 22 40 C26.5 42, 31 42, 39 39.2" stroke="#89b8ff" stroke-width="1.15" opacity="0.65" />
            </g>
        </svg>`,

    // 11 Tide Slide: crisp 2×2 glazed tiles with gold-rimmed hero tile & slide chevron
    slide: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <rect x="9.5" y="9.5" width="12.5" height="12.5" rx="3" stroke="#fcf8ee" stroke-width="1.45" opacity="0.88" />
                <rect x="26" y="9.5" width="12.5" height="12.5" rx="3" stroke="#e9c983" stroke-width="1.55" fill="#e9c983" fill-opacity="0.22" />
                <rect x="9.5" y="26" width="29" height="12.5" rx="3" stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <path d="M18.5 32.25 H29.5" stroke="#e9c983" stroke-width="1.5" opacity="0.95" />
                <path d="M26.2 29 L29.6 32.25 L26.2 35.5" stroke="#e9c983" stroke-width="1.5" opacity="0.95" />
                <circle cx="32.25" cy="15.75" r="2.1" fill="#e9c983" opacity="0.92" />
            </g>
        </svg>`,

    // 12 Drift Break: curved driftwood skiff paddle rebounding gold sunmote pearl toward bricks
    paddle: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <rect x="9" y="10.5" width="12.5" height="5.5" rx="1.6" stroke="#fcf8ee" stroke-width="1.35" opacity="0.92" />
                <rect x="26.5" y="10.5" width="12.5" height="5.5" rx="1.6" stroke="#fcf8ee" stroke-width="1.35" opacity="0.92" />
                <rect x="17.8" y="18.2" width="12.4" height="5.2" rx="1.6" stroke="#fcf8ee" stroke-width="1.15" opacity="0.56" />
                <circle cx="29" cy="29" r="3" fill="#e9c983" opacity="0.95" />
                <path d="M20 34.5 L26.8 30.8" stroke="#fcf8ee" stroke-width="0.9" stroke-dasharray="2.2 2.4" opacity="0.48" />
                <path d="M12.5 37.2 Q24 41.2 35.5 37.2" stroke="#fcf8ee" stroke-width="2.1" opacity="0.95" />
            </g>
        </svg>`,

    // 13 Drift Fit: interlocking geometric polyomino blocks with terracotta accent tile
    blocks: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <rect x="10" y="10" width="9.5" height="9.5" rx="2" stroke="#fcf8ee" stroke-width="1.45" opacity="0.94" />
                <rect x="19.5" y="10" width="9.5" height="9.5" rx="2" stroke="#fcf8ee" stroke-width="1.45" opacity="0.94" />
                <rect x="10" y="19.5" width="9.5" height="9.5" rx="2" stroke="#fcf8ee" stroke-width="1.45" opacity="0.94" />
                <rect x="28.5" y="19.5" width="9.5" height="9.5" rx="2" stroke="#fcf8ee" stroke-width="1.2" opacity="0.52" />
                <rect x="28.5" y="29" width="9.5" height="9.5" rx="2" stroke="#d96f49" stroke-width="1.55" fill="#d96f49" fill-opacity="0.28" />
                <rect x="19" y="29" width="9.5" height="9.5" rx="2" stroke="#fcf8ee" stroke-width="1.45" opacity="0.9" />
            </g>
        </svg>`,

    // 14 Rune Guess: coastal lantern tower above gentle waves with starlight rune crest
    rune: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <rect x="13" y="8.5" width="22" height="24.5" rx="4" stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <path d="M19.5 26.5 L24 14.5 L28.5 26.5" stroke="#89b8ff" stroke-width="1.65" opacity="0.95" />
                <line x1="21.1" y1="22.8" x2="26.9" y2="22.8" stroke="#89b8ff" stroke-width="1.45" opacity="0.92" />
                <circle cx="24" cy="11.6" r="1.15" fill="#e9c983" opacity="0.92" />
                <path d="M8 38.5 C12.5 35.8, 16.5 35.8, 20.5 38.5 C24.5 41.2, 28.5 41.2, 32.5 38.5 C35 36.8, 37.5 36.8, 40 38.5" stroke="#fcf8ee" stroke-width="1.35" opacity="0.82" />
            </g>
        </svg>`,

    // 15 Drift Dots: four pier posts enclosing a lit gold lantern diamond
    dots: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <rect x="12.5" y="12.5" width="23" height="23" rx="1.5" stroke="#fcf8ee" stroke-width="1.3" opacity="0.6" />
                <path d="M12.5 12.5 H35.5 M12.5 12.5 V35.5" stroke="#fcf8ee" stroke-width="1.65" opacity="0.96" />
                <path d="M24 18 L30 24 L24 30 L18 24 Z" fill="#e9c983" fill-opacity="0.28" stroke="#e9c983" stroke-width="1.5" />
                <circle cx="24" cy="24" r="1.65" fill="#fff3cf" opacity="0.96" />
                <circle cx="12.5" cy="12.5" r="2.7" fill="#fcf8ee" />
                <circle cx="35.5" cy="12.5" r="2.7" fill="#fcf8ee" />
                <circle cx="12.5" cy="35.5" r="2.7" fill="#fcf8ee" />
                <circle cx="35.5" cy="35.5" r="2.7" stroke="#fcf8ee" stroke-width="1.3" opacity="0.72" />
            </g>
        </svg>`,

    // 16 Drift Checkers: diagonal 2×2 etched board with crowned king sea-glass disc
    checkers: `
        <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <g stroke-linecap="round" stroke-linejoin="round">
                <rect x="9.5" y="9.5" width="29" height="29" rx="4.5" stroke="#fcf8ee" stroke-width="1.5" opacity="0.95" />
                <rect x="9.5" y="9.5" width="14.5" height="14.5" fill="#fcf8ee" fill-opacity="0.14" stroke="none" />
                <rect x="24" y="24" width="14.5" height="14.5" fill="#fcf8ee" fill-opacity="0.14" stroke="none" />
                <line x1="24" y1="9.5" x2="24" y2="38.5" stroke="#fcf8ee" stroke-width="0.9" opacity="0.34" />
                <line x1="9.5" y1="24" x2="38.5" y2="24" stroke="#fcf8ee" stroke-width="0.9" opacity="0.34" />
                <circle cx="31.2" cy="16.8" r="5" stroke="#fcf8ee" stroke-width="1.45" opacity="0.94" />
                <path d="M28.6 17.6 L29.4 15.2 L31.2 16.6 L33 15.2 L33.8 17.6 Z" fill="#e9c983" opacity="0.95" />
                <circle cx="16.8" cy="31.2" r="5" fill="#7cf7e4" fill-opacity="0.28" stroke="#7cf7e4" stroke-width="1.45" />
            </g>
        </svg>`,
};

export function getTimeIconSvg(timeLabel: string): string {
    const low = timeLabel.toLowerCase();
    if (low.includes('morning')) return CONSOLE_ICONS.sun;
    if (low.includes('golden') || low.includes('dusk')) return CONSOLE_ICONS.sunset;
    return CONSOLE_ICONS.moon;
}
