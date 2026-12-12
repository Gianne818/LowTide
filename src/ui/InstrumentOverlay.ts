export interface KeySignatureSpec {
    readonly label: string;
    readonly semitones: number;
}

export const KEY_SIGNATURES: readonly KeySignatureSpec[] = [
    { label: 'C', semitones: 0 },
    { label: 'C♯', semitones: 1 },
    { label: 'D', semitones: 2 },
    { label: 'E♭', semitones: 3 },
    { label: 'E', semitones: 4 },
    { label: 'F', semitones: 5 },
    { label: 'F♯', semitones: 6 },
    { label: 'G', semitones: 7 },
    { label: 'A♭', semitones: 8 },
    { label: 'A', semitones: 9 },
    { label: 'B♭', semitones: 10 },
    { label: 'B', semitones: 11 },
] as const;

export const MIN_INSTRUMENT_ROWS = 2;
export const MAX_INSTRUMENT_ROWS = 6;
export const NOTES_PER_ROW = 5;

export const MIN_CHROMATIC_OCTAVES = 1;
export const MAX_CHROMATIC_OCTAVES = 3;
export const MIN_INST_SCALE = 0.72;
export const MAX_INST_SCALE = 1.45;
const INST_SCALE_STORAGE_KEY = 'lowtide_inst_scale_v1';

const MAJOR_SCALE_OFFSETS = [0, 2, 4, 5, 7, 9, 11] as const;
const CHROMATIC_ACCIDENTALS: readonly { semitone: number; gapCol: number }[] = [
    { semitone: 1, gapCol: 1 },
    { semitone: 3, gapCol: 2 },
    { semitone: 6, gapCol: 4 },
    { semitone: 8, gapCol: 5 },
    { semitone: 10, gapCol: 6 },
];

export type InstrumentMode = 'scale' | 'chromatic';
export type NotePadShape = 'do' | 'diamond' | 'circle' | 'accidental';

export interface InstrumentPadSpec {
    readonly index: number;
    readonly octave: number;
    readonly degreeOffset: number;
    readonly scaleDegree: number;
    readonly midi: number;
    readonly shape: NotePadShape;
    readonly isAccidental: boolean;
    readonly gapCol: number;
    readonly label: string;
    readonly shortcut: string;
}

const KEY_ROWS_BY_OFFSET: Record<number, readonly string[]> = {
    [-10]: ['6', '7', '8', '9', '0'],
    [-5]: ['1', '2', '3', '4', '5'],
    0: ['q', 'w', 'e', 'r', 't'],
    5: ['a', 's', 'd', 'f', 'g'],
    10: ['z', 'x', 'c', 'v', 'b'],
    15: ['y', 'u', 'i', 'o', 'p'],
};

const CHROMATIC_NAT_SHORTCUTS: readonly (readonly string[])[] = [
    ['q', 'w', 'e', 'r', 't', 'y', 'u'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];
const CHROMATIC_ACC_SHORTCUTS: readonly (readonly string[])[] = [
    ['2', '3', '5', '6', '7'],
    ['s', 'd', 'g', 'h', 'j'],
];

function shortcutFromEvent(e: KeyboardEvent): string {
    if (e.code.startsWith('Key') && e.code.length === 4) {
        return e.code.slice(3).toLowerCase();
    }
    if (e.code.startsWith('Digit') && e.code.length === 6) {
        return e.code.slice(5);
    }
    return e.key.toLowerCase();
}

export function clampRowCount(rows: number): number {
    return Math.max(MIN_INSTRUMENT_ROWS, Math.min(MAX_INSTRUMENT_ROWS, Math.round(rows)));
}

export function clampChromaticOctaves(octaves: number): number {
    return Math.max(MIN_CHROMATIC_OCTAVES, Math.min(MAX_CHROMATIC_OCTAVES, Math.round(octaves)));
}

/**
 * Computes Sky-aligned 5-column major-scale pads across adjustable rows (2..6).
 * Preserves Do4..Do6 (0..14) as center and extends into lower & upper octaves symmetrically.
 */
export function buildInstrumentGridNotes(keyIndex: number, rowCount: number): InstrumentPadSpec[] {
    const safeRows = clampRowCount(rowCount);
    const keyIdx = ((keyIndex % KEY_SIGNATURES.length) + KEY_SIGNATURES.length) % KEY_SIGNATURES.length;
    const key = KEY_SIGNATURES[keyIdx]!;
    const lowerRows = safeRows >= 4 ? Math.floor((safeRows - 2) / 2) : 0;
    const startDeg = -lowerRows * NOTES_PER_ROW;
    const total = safeRows * NOTES_PER_ROW;

    const pads: InstrumentPadSpec[] = [];
    for (let i = 0; i < total; i++) {
        const degOffset = startDeg + i;
        const scaleDegree = ((degOffset % 7) + 7) % 7;
        const octave = Math.floor(degOffset / 7);
        const midi = 60 + key.semitones + octave * 12 + MAJOR_SCALE_OFFSETS[scaleDegree]!;

        let shape: NotePadShape = 'circle';
        if (scaleDegree === 0) shape = 'do';
        else if (scaleDegree === 1 || scaleDegree === 3 || scaleDegree === 5) shape = 'diamond';

        const rowStartOffset = startDeg + Math.floor(i / NOTES_PER_ROW) * NOTES_PER_ROW;
        const shortcut = KEY_ROWS_BY_OFFSET[rowStartOffset]?.[i % NOTES_PER_ROW] ?? '';

        pads.push({
            index: i,
            octave,
            degreeOffset: degOffset,
            scaleDegree,
            midi,
            shape,
            isAccidental: false,
            gapCol: 0,
            label: scaleDegree === 0 ? key.label : '',
            shortcut,
        });
    }
    return pads;
}

/**
 * Computes Piano-Hybrid chromatic octaves (1..3): each octave carries 5 raised sharp/flat
 * keys tucked over the 2+3 gaps above a 7-note diatonic Sky row starting on the key's Do.
 */
export function buildChromaticOctaveNotes(
    keyIndex: number,
    octaveCount: number,
): InstrumentPadSpec[] {
    const octaves = clampChromaticOctaves(octaveCount);
    const keyIdx = ((keyIndex % KEY_SIGNATURES.length) + KEY_SIGNATURES.length) % KEY_SIGNATURES.length;
    const key = KEY_SIGNATURES[keyIdx]!;
    const startOct = octaves >= 3 ? -1 : 0;

    const pads: InstrumentPadSpec[] = [];
    let idx = 0;
    for (let octRow = 0; octRow < octaves; octRow++) {
        const octOffset = startOct + octRow;
        const baseMidi = 60 + key.semitones + octOffset * 12;

        for (let a = 0; a < CHROMATIC_ACCIDENTALS.length; a++) {
            const acc = CHROMATIC_ACCIDENTALS[a]!;
            pads.push({
                index: idx++,
                octave: octRow,
                degreeOffset: octRow * 12 + acc.semitone,
                scaleDegree: -1,
                midi: baseMidi + acc.semitone,
                shape: 'accidental',
                isAccidental: true,
                gapCol: acc.gapCol,
                label: '',
                shortcut: CHROMATIC_ACC_SHORTCUTS[octRow]?.[a] ?? '',
            });
        }

        for (let d = 0; d < 7; d++) {
            let shape: NotePadShape = 'circle';
            if (d === 0) shape = 'do';
            else if (d === 1 || d === 3 || d === 5) shape = 'diamond';

            pads.push({
                index: idx++,
                octave: octRow,
                degreeOffset: octRow * 12 + MAJOR_SCALE_OFFSETS[d]!,
                scaleDegree: d,
                midi: baseMidi + MAJOR_SCALE_OFFSETS[d]!,
                shape,
                isAccidental: false,
                gapCol: 0,
                label: d === 0 ? key.label : '',
                shortcut: CHROMATIC_NAT_SHORTCUTS[octRow]?.[d] ?? '',
            });
        }
    }
    return pads;
}

function buildPadSvg(shape: NotePadShape, label: string): string {
    if (shape === 'accidental') {
        return `
            <svg class="w-3.5 h-3.5 pointer-events-none" viewBox="0 0 24 24" aria-hidden="true">
                <polygon points="12,5 19,12 12,19 5,12" fill="none" stroke="currentColor" stroke-width="1.8" />
                <polygon points="12,8.5 15.5,12 12,15.5 8.5,12" fill="currentColor" opacity="0.55" />
            </svg>
        `;
    }
    if (shape === 'do') {
        return `
            <svg class="inst-glyph" viewBox="0 0 48 48" aria-hidden="true">
                <polygon points="24,4 44,24 24,44 4,24" fill="none" stroke="currentColor" stroke-width="2" />
                <circle cx="24" cy="24" r="14.5" fill="none" stroke="currentColor" stroke-width="1.8" />
                <text x="24" y="24.5" text-anchor="middle" dominant-baseline="central"
                    fill="currentColor" font-size="${label.length > 1 ? '12.5' : '14.5'}" font-weight="600"
                    font-family="'Plus Jakarta Sans', -apple-system, sans-serif">${label}</text>
            </svg>
        `;
    }
    if (shape === 'diamond') {
        return `
            <svg class="inst-glyph" viewBox="0 0 48 48" aria-hidden="true">
                <polygon points="24,6 42,24 24,42 6,24" fill="none" stroke="currentColor" stroke-width="2" />
            </svg>
        `;
    }
    return `
        <svg class="inst-glyph" viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="15.5" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
    `;
}

export interface InstrumentOverlayCallbacks {
    readonly onPlayNote: (midiNote: number) => void;
    readonly onScaleChange?: (scale: number) => void;
    readonly onClose: () => void;
}

export class InstrumentOverlay {
    private readonly elRoot = document.getElementById('instrument-overlay');
    private readonly elTitle = document.getElementById('inst-title');
    private readonly elGrid = document.getElementById('instrument-grid');
    private readonly elResizeHandle = document.getElementById('inst-resize-handle');
    private readonly elKeyLabel = document.getElementById('inst-key-label');
    private readonly elRowsLabel = document.getElementById('inst-rows-label');
    private readonly elRowMinus = document.getElementById('inst-row-minus') as HTMLButtonElement | null;
    private readonly elRowPlus = document.getElementById('inst-row-plus') as HTMLButtonElement | null;
    private readonly modeBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#instrument-overlay button[data-inst-mode]'),
    );
    private readonly callbacks: InstrumentOverlayCallbacks;

    private mode: InstrumentMode = 'scale';
    private keyIndex = 0;
    private rows = 3;
    private octaves = 2;
    private kbOctaveOffset = 0;
    private scale = 1.0;
    private pads: InstrumentPadSpec[] = [];
    private padEls: HTMLButtonElement[] = [];
    private readonly pointerPad = new Map<number, number>();
    private readonly keyPad = new Map<string, number>();
    private readonly padTimers = new Map<number, number>();

    constructor(callbacks: InstrumentOverlayCallbacks) {
        this.callbacks = callbacks;

        document.getElementById('btn-close-instrument')?.addEventListener('click', callbacks.onClose);
        for (const btn of this.modeBtns) {
            btn.addEventListener('click', () => {
                const next = btn.dataset.instMode as InstrumentMode | undefined;
                if (next === 'scale' || next === 'chromatic') this.setMode(next);
            });
        }
        document.getElementById('inst-key-prev')?.addEventListener('click', () => {
            this.keyIndex = (this.keyIndex - 1 + KEY_SIGNATURES.length) % KEY_SIGNATURES.length;
            this.render();
        });
        document.getElementById('inst-key-next')?.addEventListener('click', () => {
            this.keyIndex = (this.keyIndex + 1) % KEY_SIGNATURES.length;
            this.render();
        });
        this.elRowMinus?.addEventListener('click', () => this.adjustStep(-1));
        this.elRowPlus?.addEventListener('click', () => this.adjustStep(1));

        try {
            const saved = parseFloat(localStorage.getItem(INST_SCALE_STORAGE_KEY) ?? '');
            if (Number.isFinite(saved)) this.scale = saved;
        } catch {
            // Ignore storage access blocks
        }
        this.setScale(this.scale, false);
        this.bindResizeHandle();
        this.bindGridPointers();
        this.render();
    }

    public isOpen(): boolean {
        return this.elRoot?.classList.contains('inst-visible') ?? false;
    }

    public setTitle(title: string): void {
        if (this.elTitle) this.elTitle.textContent = title;
        this.elRoot?.setAttribute('aria-label', title);
    }

    public setOpen(open: boolean): void {
        if (!this.elRoot) return;
        this.pointerPad.clear();
        this.keyPad.clear();
        for (const el of this.padEls) el.classList.remove('pressed');
        this.elRoot.classList.toggle('inst-visible', open);
        this.elRoot.classList.toggle('inst-hidden', !open);
    }

    public setMode(nextMode: InstrumentMode): void {
        if (nextMode === this.mode) return;
        this.mode = nextMode;
        this.pointerPad.clear();
        this.keyPad.clear();
        this.render();
    }

    public setRows(nextRows: number): void {
        const clamped = clampRowCount(nextRows);
        if (clamped === this.rows) return;
        this.rows = clamped;
        if (this.mode === 'scale') this.render();
    }

    public getScale(): number {
        return this.scale;
    }

    public setScale(nextScale: number, notify = true): number {
        const clamped = Math.max(MIN_INST_SCALE, Math.min(MAX_INST_SCALE, nextScale));
        this.scale = Math.round(clamped * 100) / 100;
        this.elRoot?.style.setProperty('--inst-scale', this.scale.toFixed(2));
        try {
            localStorage.setItem(INST_SCALE_STORAGE_KEY, this.scale.toFixed(2));
        } catch {
            // Ignore storage blocks
        }
        if (notify) this.callbacks.onScaleChange?.(this.scale);
        return this.scale;
    }

    private bindResizeHandle(): void {
        const handle = this.elResizeHandle;
        if (!handle) return;
        let dragPointer: number | null = null;
        let startX = 0;
        let startY = 0;
        let startScale = this.scale;

        handle.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dragPointer = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            startScale = this.scale;
            handle.setPointerCapture(e.pointerId);
        });

        handle.addEventListener('pointermove', (e) => {
            if (dragPointer !== e.pointerId) return;
            const delta = (e.clientX - startX) * 0.0028 + (startY - e.clientY) * 0.0032;
            this.setScale(startScale + delta);
        });

        const endDrag = (e: PointerEvent): void => {
            if (dragPointer !== e.pointerId) return;
            dragPointer = null;
        };
        handle.addEventListener('pointerup', endDrag);
        handle.addEventListener('pointercancel', endDrag);
        handle.addEventListener('dblclick', () => this.setScale(1.0));
    }

    private adjustStep(delta: number): void {
        if (this.mode === 'chromatic') {
            const next = clampChromaticOctaves(this.octaves + delta);
            if (next === this.octaves) return;
            this.octaves = next;
            this.render();
        } else {
            this.setRows(this.rows + delta);
        }
    }

    public handleKeyDown(e: KeyboardEvent): boolean {
        if (!this.isOpen()) return false;
        const k = e.key.toLowerCase();
        if (k === 'escape') {
            e.preventDefault();
            this.callbacks.onClose();
            return true;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) return false;
        if (this.mode === 'chromatic' && (e.key === '[' || e.key === ']')) {
            e.preventDefault();
            const maxOffset = Math.max(0, this.octaves - 2);
            const next = e.key === ']' ? this.kbOctaveOffset + 1 : this.kbOctaveOffset - 1;
            const clamped = Math.max(0, Math.min(maxOffset, next));
            if (clamped !== this.kbOctaveOffset) {
                this.kbOctaveOffset = clamped;
                this.syncChromaticActiveRange();
            }
            return true;
        }

        const sc = shortcutFromEvent(e);
        const basePad = this.pads.find((p) => p.shortcut === sc);
        if (!basePad) return false;
        e.preventDefault();
        if (e.repeat) return true;

        let targetPad: InstrumentPadSpec | undefined = basePad;
        let midiOverride: number | undefined;
        if (this.mode === 'chromatic') {
            const targetOct = basePad.octave + this.kbOctaveOffset + (e.shiftKey ? 1 : 0);
            const match = this.pads.find(
                (p) =>
                    p.octave === targetOct &&
                    p.scaleDegree === basePad.scaleDegree &&
                    p.isAccidental === basePad.isAccidental &&
                    p.gapCol === basePad.gapCol,
            );
            if (match) {
                targetPad = match;
            } else if (e.shiftKey) {
                targetPad =
                    this.pads.find(
                        (p) =>
                            p.octave === basePad.octave + this.kbOctaveOffset &&
                            p.scaleDegree === basePad.scaleDegree &&
                            p.isAccidental === basePad.isAccidental &&
                            p.gapCol === basePad.gapCol,
                    ) ?? basePad;
                midiOverride = targetPad.midi + 12;
            }
        } else if (e.shiftKey) {
            const up = this.pads.find((p) => p.degreeOffset === basePad.degreeOffset + 7);
            if (up) targetPad = up;
            else midiOverride = basePad.midi + 12;
        }

        this.keyPad.set(e.code, targetPad.index);
        this.triggerPad(targetPad.index, midiOverride);
        return true;
    }

    public handleKeyUp(e: KeyboardEvent): void {
        const idx = this.keyPad.get(e.code);
        if (idx === undefined) return;
        this.keyPad.delete(e.code);
        if (!this.isPadHeld(idx)) {
            this.padEls[idx]?.classList.remove('pressed');
        }
    }

    private bindGridPointers(): void {
        if (!this.elGrid) return;

        const readPadIdx = (clientX: number, clientY: number): number | null => {
            const hit = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('[data-pad-idx]');
            if (!hit) return null;
            const idx = Number(hit.dataset.padIdx);
            return Number.isInteger(idx) ? idx : null;
        };

        this.elRoot?.addEventListener('contextmenu', (e) => e.preventDefault());
        this.elRoot?.addEventListener('selectstart', (e) => e.preventDefault());
        this.elGrid.addEventListener('contextmenu', (e) => e.preventDefault());
        this.elGrid.addEventListener('selectstart', (e) => e.preventDefault());
        this.elGrid.addEventListener('dragstart', (e) => e.preventDefault());
        this.elGrid.addEventListener(
            'touchstart',
            (e) => {
                if (e.target instanceof Element && e.target.closest('[data-pad-idx]')) {
                    e.preventDefault();
                }
            },
            { passive: false },
        );

        this.elGrid.addEventListener('pointerdown', (e) => {
            const idx = readPadIdx(e.clientX, e.clientY);
            if (idx === null) return;
            e.preventDefault();
            this.pointerPad.set(e.pointerId, idx);
            this.triggerPad(idx);
        });

        this.elGrid.addEventListener('pointermove', (e) => {
            if (!this.pointerPad.has(e.pointerId)) return;
            const idx = readPadIdx(e.clientX, e.clientY);
            const prev = this.pointerPad.get(e.pointerId);
            if (idx === null || idx === prev) return;
            this.pointerPad.set(e.pointerId, idx);
            if (prev !== undefined && !this.isPadHeld(prev)) {
                this.padEls[prev]?.classList.remove('pressed');
            }
            this.triggerPad(idx);
        });

        const release = (e: PointerEvent): void => {
            const prev = this.pointerPad.get(e.pointerId);
            this.pointerPad.delete(e.pointerId);
            if (prev !== undefined && !this.isPadHeld(prev)) {
                this.padEls[prev]?.classList.remove('pressed');
            }
        };

        window.addEventListener('pointerup', release);
        window.addEventListener('pointercancel', release);
    }

    private isPadHeld(idx: number): boolean {
        for (const v of this.pointerPad.values()) {
            if (v === idx) return true;
        }
        for (const v of this.keyPad.values()) {
            if (v === idx) return true;
        }
        return false;
    }

    private triggerPad(idx: number, midiOverride?: number): void {
        const pad = this.pads[idx];
        const el = this.padEls[idx];
        if (!pad || !el) return;

        this.callbacks.onPlayNote(midiOverride ?? pad.midi);
        if (typeof navigator.vibrate === 'function') {
            navigator.vibrate(5);
        }

        el.classList.add('pressed', 'pulse');
        const oldTimer = this.padTimers.get(idx);
        if (oldTimer !== undefined) window.clearTimeout(oldTimer);
        this.padTimers.set(
            idx,
            window.setTimeout(() => {
                el.classList.remove('pulse');
                this.padTimers.delete(idx);
            }, 190),
        );
    }

    private syncChromaticActiveRange(): void {
        if (!this.elGrid) return;
        const showGuide = this.octaves > 2;
        for (const el of this.elGrid.querySelectorAll<HTMLElement>('.inst-octave')) {
            const oct = Number(el.dataset.octaveRow);
            el.classList.toggle(
                'inst-kb-active',
                showGuide && oct >= this.kbOctaveOffset && oct < this.kbOctaveOffset + 2,
            );
        }
    }

    private createPadButton(pad: InstrumentPadSpec): HTMLButtonElement {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.draggable = false;
        btn.className = pad.isAccidental ? 'inst-pad-acc' : `inst-pad inst-pad-${pad.shape}`;
        if (pad.isAccidental) {
            btn.style.left = `${(pad.gapCol / 7) * 100}%`;
        }
        btn.dataset.padIdx = String(pad.index);
        btn.setAttribute(
            'aria-label',
            pad.label
                ? `Do (${pad.label})`
                : pad.isAccidental
                    ? 'Sharp or flat note'
                    : `Scale note ${pad.index + 1}`,
        );
        btn.innerHTML = buildPadSvg(pad.shape, pad.label);
        return btn;
    }

    private render(): void {
        if (this.elRoot) this.elRoot.dataset.instMode = this.mode;
        for (const b of this.modeBtns) {
            b.classList.toggle('selected', b.dataset.instMode === this.mode);
        }
        if (this.elKeyLabel) {
            this.elKeyLabel.textContent = KEY_SIGNATURES[this.keyIndex]!.label;
        }

        if (!this.elGrid) return;
        this.elGrid.innerHTML = '';
        this.padEls = [];

        if (this.mode === 'chromatic') {
            this.kbOctaveOffset = Math.min(this.kbOctaveOffset, Math.max(0, this.octaves - 2));
            this.pads = buildChromaticOctaveNotes(this.keyIndex, this.octaves);
            if (this.elRowsLabel) {
                this.elRowsLabel.textContent = `${this.octaves} oct · ${this.pads.length}`;
            }
            if (this.elRowMinus) this.elRowMinus.disabled = this.octaves <= MIN_CHROMATIC_OCTAVES;
            if (this.elRowPlus) this.elRowPlus.disabled = this.octaves >= MAX_CHROMATIC_OCTAVES;

            this.elGrid.className = 'inst-grid inst-chromatic-stack';
            this.elGrid.dataset.octaves = String(this.octaves);

            for (let o = 0; o < this.octaves; o++) {
                const octWrap = document.createElement('div');
                octWrap.className = 'inst-octave';
                octWrap.dataset.octaveRow = String(o);

                const accRow = document.createElement('div');
                accRow.className = 'inst-acc-row';
                const natRow = document.createElement('div');
                natRow.className = 'inst-nat-row';

                for (const pad of this.pads) {
                    if (pad.octave !== o) continue;
                    const btn = this.createPadButton(pad);
                    this.padEls[pad.index] = btn;
                    if (pad.isAccidental) accRow.appendChild(btn);
                    else natRow.appendChild(btn);
                }
                octWrap.append(accRow, natRow);
                this.elGrid.appendChild(octWrap);
            }
            this.syncChromaticActiveRange();
            return;
        }

        this.pads = buildInstrumentGridNotes(this.keyIndex, this.rows);
        if (this.elRowsLabel) {
            this.elRowsLabel.textContent = `${this.rows}×5 · ${this.pads.length}`;
        }
        if (this.elRowMinus) this.elRowMinus.disabled = this.rows <= MIN_INSTRUMENT_ROWS;
        if (this.elRowPlus) this.elRowPlus.disabled = this.rows >= MAX_INSTRUMENT_ROWS;

        this.elGrid.className = 'inst-grid';
        this.elGrid.dataset.rows = String(this.rows);

        for (const pad of this.pads) {
            const btn = this.createPadButton(pad);
            this.elGrid.appendChild(btn);
            this.padEls[pad.index] = btn;
        }
    }
}
