import { animate, type AnimationPlaybackControls } from 'motion';

const REDUCED_MOTION = (): boolean =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Matches EntryPortal.ts sign-in ↔ create-account choreography exactly
export const SEG_SPRING_SOFT = { type: 'spring', bounce: 0, duration: 0.38 } as const;
export const SEG_SPRING_SNAPPY = { type: 'spring', bounce: 0, duration: 0.28 } as const;

interface ThumbGeom {
    x: number;
    y: number;
    w: number;
    h: number;
}

const thumbMap = new WeakMap<HTMLElement, HTMLSpanElement>();
const thumbAnimMap = new WeakMap<HTMLElement, AnimationPlaybackControls>();
const thumbGeomMap = new WeakMap<HTMLElement, ThumbGeom>();
const trackWidthMap = new WeakMap<HTMLElement, number>();
const panelAnimMap = new WeakMap<HTMLElement, AnimationPlaybackControls>();
const resizeObserved = new WeakSet<HTMLElement>();
const activeBtnMap = new WeakMap<HTMLElement, HTMLElement>();

function ensureThumb(track: HTMLElement): HTMLSpanElement {
    let thumb = thumbMap.get(track);
    if (!thumb || !thumb.isConnected) {
        thumb = document.createElement('span');
        thumb.className = 'lt-seg-thumb';
        thumb.setAttribute('aria-hidden', 'true');
        track.classList.add('lt-has-thumb');
        track.insertBefore(thumb, track.firstChild);
        thumbMap.set(track, thumb);
    }
    if (!resizeObserved.has(track) && typeof ResizeObserver !== 'undefined') {
        resizeObserved.add(track);
        const ro = new ResizeObserver(() => {
            const btn = activeBtnMap.get(track);
            if (!btn || btn.offsetWidth === 0) return;
            const curTrackW = track.offsetWidth;
            const prevTrackW = trackWidthMap.get(track);
            // Ignore tiny sub-6px shifts (e.g. font/text rounding) so spring animations aren't killed mid-flight
            if (prevTrackW !== undefined && Math.abs(curTrackW - prevTrackW) <= 6) return;
            trackWidthMap.set(track, curTrackW);
            syncSlidingThumb(track, btn, false);
        });
        ro.observe(track);
    }
    return thumb;
}

/**
 * Slides a shared pill thumb smoothly behind `activeBtn` inside `track`
 * using the exact spring curve from EntryPortal (Sign In ↔ Create Account).
 */
export function syncSlidingThumb(
    track: HTMLElement | null | undefined,
    activeBtn: HTMLElement | null | undefined,
    animateThumb = true,
): void {
    if (!track || !activeBtn) return;
    activeBtnMap.set(track, activeBtn);
    const thumb = ensureThumb(track);

    const w = activeBtn.offsetWidth;
    const h = activeBtn.offsetHeight;
    const x = activeBtn.offsetLeft;
    const y = activeBtn.offsetTop;

    // Container currently hidden (display: none) — defer snap until visible frame
    if (w === 0 || h === 0) {
        return;
    }

    trackWidthMap.set(track, track.offsetWidth);
    const prev = thumbGeomMap.get(track);
    thumbGeomMap.set(track, { x, y, w, h });

    thumbAnimMap.get(track)?.stop();
    thumb.style.top = `${y}px`;
    thumb.style.height = `${h}px`;

    if (!animateThumb || !prev || REDUCED_MOTION()) {
        thumb.style.width = `${w}px`;
        thumb.style.transform = `translateX(${x}px)`;
        return;
    }

    // Explicit [from, to] keyframes per Motion + LowTide invariants
    const anim = animate(
        thumb,
        {
            x: [prev.x, x],
            width: [`${prev.w}px`, `${w}px`],
        },
        SEG_SPRING_SNAPPY,
    );
    thumbAnimMap.set(track, anim);
}

/**
 * Soft entrance animation for the incoming tab/filter panel, matching
 * EntryPortal's `showView` reveal (`opacity`, `y`, `scale`).
 */
export function animatePanelReveal(el: HTMLElement | null | undefined): void {
    if (!el) return;
    panelAnimMap.get(el)?.stop();

    if (REDUCED_MOTION()) {
        el.style.transform = 'none';
        panelAnimMap.set(el, animate(el, { opacity: [0, 1] }, { duration: 0.16 }));
        return;
    }

    const anim = animate(
        el,
        { opacity: [0, 1], y: [10, 0], scale: [0.975, 1] },
        SEG_SPRING_SOFT,
    );
    panelAnimMap.set(el, anim);
}
