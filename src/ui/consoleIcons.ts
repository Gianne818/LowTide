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
} as const;

export function getTimeIconSvg(timeLabel: string): string {
    const low = timeLabel.toLowerCase();
    if (low.includes('morning')) return CONSOLE_ICONS.sun;
    if (low.includes('golden') || low.includes('dusk')) return CONSOLE_ICONS.sunset;
    return CONSOLE_ICONS.moon;
}
