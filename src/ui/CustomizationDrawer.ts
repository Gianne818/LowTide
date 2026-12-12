import {
    INSTRUMENT_IDS,
    INSTRUMENTS,
    SHRINE_APPEARANCE_IDS,
    isCloakId,
    type CloakId,
    type HairId,
    type InstrumentId,
} from '../assets/palettes/cosmetics';
import {
    getAvailableHairStyles,
    getHairStyleDefinition,
    isHairId,
} from '../entities/wanderer/hair/HairStyle';
import { INSTRUMENT_ICONS, PROP_ICONS, UTILITY_ICONS } from './lowtideIcons';

export interface CustomizationDrawerCallbacks {
    readonly onClose?: () => void;
    readonly onSelectCloak: (cloak: CloakId) => void;
    readonly onSelectHair: (hair: HairId) => void;
    readonly onTogglePlayInstrument: (id: InstrumentId) => void;
    readonly onChangeInstrumentScale: (scale: number) => void;
    readonly onPlaceScryProp?: () => void;
    readonly onPickupScryProp?: () => void;
    readonly onOpenScryProp?: () => void;
    readonly onOpenPaperBoatCompose?: () => void;
    readonly onOpenPocketConsole?: () => void;
}

export interface PropDrawerState {
    readonly ownsScryCrystal: boolean;
    readonly placedZoneLabel: string | null;
    readonly isInCurrentZone: boolean;
    readonly paperBoatCount?: number;
    readonly placedPaperBoatsInZone?: number;
    readonly ownsPocketConsole?: boolean;
}

export class CustomizationDrawer {
    private readonly elDrawer = document.getElementById('customize-drawer');
    private readonly elHairOptions = document.getElementById('hair-options');
    private readonly elHairActiveLabel = document.getElementById('hair-active-label');
    private readonly elInstrumentList = document.getElementById('instrument-list');
    private readonly elInstrumentHint = document.getElementById('instrument-locked-hint');
    private readonly elPropList = document.getElementById('prop-list');
    private readonly elPropHint = document.getElementById('prop-locked-hint');
    private readonly elInstScaleSlider = document.getElementById('slider-inst-scale') as HTMLInputElement | null;
    private readonly elInstScaleVal = document.getElementById('inst-scale-val');
    private readonly hairBtns: HTMLButtonElement[] = [];
    private readonly swatchBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#cloak-swatches .swatch-btn'),
    );
    private readonly callbacks: CustomizationDrawerCallbacks;

    private unlocked = new Set<InstrumentId>();
    private activePlaying: InstrumentId | null = null;
    private propState: PropDrawerState = {
        ownsScryCrystal: false,
        placedZoneLabel: null,
        isInCurrentZone: false,
    };

    constructor(callbacks: CustomizationDrawerCallbacks) {
        this.callbacks = callbacks;

        document.getElementById('btn-close-customize')?.addEventListener('click', () => {
            this.setOpen(false);
            this.callbacks.onClose?.();
        });

        for (const btn of this.swatchBtns) {
            btn.dataset.baseTitle = btn.title;
            btn.addEventListener('click', () => {
                const key = btn.dataset.cloak;
                if (isCloakId(key) && !btn.disabled) {
                    callbacks.onSelectCloak(key);
                    this.syncCloak(key);
                }
            });
        }

        if (this.elHairOptions) {
            for (const meta of getAvailableHairStyles()) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'hair-btn';
                btn.dataset.hair = meta.id;
                btn.dataset.baseDescription = meta.description;
                btn.textContent = meta.label;
                btn.title = meta.description;
                btn.addEventListener('click', () => {
                    if (isHairId(btn.dataset.hair)) {
                        callbacks.onSelectHair(btn.dataset.hair);
                        this.syncHair(btn.dataset.hair);
                    }
                });
                this.elHairOptions.appendChild(btn);
                this.hairBtns.push(btn);
            }
        }
        this.syncUnlockedItems(new Set());

        this.elInstScaleSlider?.addEventListener('input', (e) => {
            const next = parseFloat((e.target as HTMLInputElement).value);
            callbacks.onChangeInstrumentScale(next);
            this.syncInstrumentScale(next);
        });

        this.renderInstruments();
    }

    public refresh(): void {
        this.renderInstruments();
    }

    public syncCloak(cloak: CloakId): void {
        for (const b of this.swatchBtns) {
            b.classList.toggle('selected', b.dataset.cloak === cloak);
        }
    }

    public syncHair(hair: HairId): void {
        const resolved = getHairStyleDefinition(hair);
        for (const b of this.hairBtns) {
            b.classList.toggle('selected', b.dataset.hair === resolved.id);
        }
        if (this.elHairActiveLabel) {
            this.elHairActiveLabel.textContent = resolved.label;
        }
    }

    public syncUnlockedItems(unlocked: ReadonlySet<string>): void {
        for (const b of this.swatchBtns) {
            const id = b.dataset.cloak ?? '';
            const locked = SHRINE_APPEARANCE_IDS.has(id) && !unlocked.has(id);
            b.disabled = locked;
            b.classList.toggle('opacity-35', locked);
            b.classList.toggle('cursor-not-allowed', locked);
            const base = b.dataset.baseTitle ?? b.title;
            b.title = locked ? `${base} (Unlock at Shrine)` : base;
        }
        for (const b of this.hairBtns) {
            const id = b.dataset.hair ?? '';
            const locked = SHRINE_APPEARANCE_IDS.has(id) && !unlocked.has(id);
            b.disabled = locked;
            b.classList.toggle('opacity-45', locked);
            b.classList.toggle('cursor-not-allowed', locked);
            const base = b.dataset.baseDescription ?? '';
            b.title = locked ? `${base} (Unlock at Shrine)` : base;
        }
    }

    public syncInstruments(unlocked: ReadonlySet<InstrumentId>, playing: InstrumentId | null): void {
        this.unlocked = new Set(unlocked);
        this.activePlaying = playing;
        this.renderInstruments();
    }

    public syncProps(state: PropDrawerState): void {
        this.propState = state;
        this.renderProps();
    }

    public syncInstrumentScale(scale: number): void {
        if (this.elInstScaleSlider) this.elInstScaleSlider.value = scale.toFixed(2);
        if (this.elInstScaleVal) this.elInstScaleVal.textContent = `${scale.toFixed(2)}x`;
    }

    private showSectionHint(el: HTMLElement | null, message: string | null): void {
        if (!el) return;
        if (message) {
            el.textContent = message;
            el.classList.remove('hidden');
        } else {
            el.textContent = '';
            el.classList.add('hidden');
        }
    }

    private renderInstruments(): void {
        if (!this.elInstrumentList) return;
        this.elInstrumentList.innerHTML = '';

        for (const id of INSTRUMENT_IDS) {
            const spec = INSTRUMENTS[id];
            const owned = this.unlocked.has(id);
            const isPlaying = this.activePlaying === id;

            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = `lt-glyph-tile${isPlaying ? ' is-active' : ''}${!owned ? ' is-locked' : ''}`;
            tile.setAttribute('aria-pressed', String(isPlaying));
            tile.setAttribute(
                'aria-label',
                owned
                    ? `${spec.label}${isPlaying ? ' (Playing — tap to stop)' : ' — tap to play'}`
                    : `${spec.label} (Locked — ${spec.lockedHint})`,
            );
            tile.title = owned ? spec.label : `${spec.label} · ${spec.lockedHint}`;

            const badgeHtml = !owned
                ? `<span class="lt-tile-corner is-lock" aria-hidden="true">${UTILITY_ICONS.lock}</span>`
                : isPlaying
                  ? `<span class="lt-tile-corner is-playing" aria-hidden="true">${UTILITY_ICONS.playingWave}</span>`
                  : '';

            tile.innerHTML = `
                <span class="lt-tile-frame" aria-hidden="true"></span>
                ${badgeHtml}
                <span class="lt-tile-art">${INSTRUMENT_ICONS[id]}</span>
                <span class="lt-tile-label">${spec.label}</span>
            `;

            tile.addEventListener('click', () => {
                if (owned) {
                    this.showSectionHint(this.elInstrumentHint, null);
                    this.callbacks.onTogglePlayInstrument(id);
                } else {
                    this.showSectionHint(this.elInstrumentHint, `${spec.label} — ${spec.lockedHint}`);
                }
            });

            this.elInstrumentList.appendChild(tile);
        }
    }

    private renderProps(): void {
        if (!this.elPropList) return;
        this.elPropList.innerHTML = '';

        const { ownsScryCrystal, placedZoneLabel, isInCurrentZone } = this.propState;

        // 1. Scrying Glass tile
        const scryWrap = document.createElement('div');
        scryWrap.className = 'relative';

        const scryTile = document.createElement('button');
        scryTile.type = 'button';
        const scryActive = Boolean(ownsScryCrystal && placedZoneLabel);
        scryTile.className = `lt-glyph-tile w-full${scryActive ? ' is-active is-starlight' : ''}${!ownsScryCrystal ? ' is-locked' : ''}`;
        const scryHint = !ownsScryCrystal
            ? 'Unlock at a Shrine for 20 Starlight'
            : placedZoneLabel
              ? isInCurrentZone
                  ? `Placed in ${placedZoneLabel} · Tap to open`
                  : `Placed in ${placedZoneLabel} · Tap to move here`
              : 'Tap to place ahead of you';
        scryTile.title = `Scrying Glass · ${scryHint}`;
        scryTile.setAttribute('aria-label', `Scrying Glass — ${scryHint}`);

        const scryCorner = !ownsScryCrystal
            ? `<span class="lt-tile-corner is-lock" aria-hidden="true">${UTILITY_ICONS.lock}</span>`
            : '';

        scryTile.innerHTML = `
            <span class="lt-tile-frame" aria-hidden="true"></span>
            ${scryCorner}
            <span class="lt-tile-art">${PROP_ICONS.scryCrystal}</span>
            <span class="lt-tile-label">Scrying Glass</span>
        `;

        scryTile.addEventListener('click', () => {
            if (!ownsScryCrystal) {
                this.showSectionHint(this.elPropHint, 'Scrying Glass — Unlock at a Shrine for 20 Starlight');
                return;
            }
            this.showSectionHint(this.elPropHint, null);
            if (placedZoneLabel && isInCurrentZone) {
                this.callbacks.onOpenScryProp?.();
            } else {
                this.callbacks.onPlaceScryProp?.();
            }
        });
        scryWrap.appendChild(scryTile);

        if (ownsScryCrystal && placedZoneLabel) {
            const recallBtn = document.createElement('button');
            recallBtn.type = 'button';
            recallBtn.className = 'lt-tile-recall-btn';
            recallBtn.title = 'Pick up Scrying Glass';
            recallBtn.setAttribute('aria-label', 'Pick up Scrying Glass');
            recallBtn.innerHTML = UTILITY_ICONS.recall;
            recallBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.showSectionHint(this.elPropHint, null);
                this.callbacks.onPickupScryProp?.();
            });
            scryWrap.appendChild(recallBtn);
        }
        this.elPropList.appendChild(scryWrap);

        // 2. Paper Boat tile
        const boatCount = this.propState.paperBoatCount ?? 0;
        const boatOwned = boatCount > 0;
        const boatTile = document.createElement('button');
        boatTile.type = 'button';
        boatTile.className = `lt-glyph-tile${!boatOwned ? ' is-locked' : ''}`;
        const boatHint = boatOwned
            ? `${boatCount} ready · Tap to fold & float`
            : 'Purchase at any Shrine for 1 Starlight';
        boatTile.title = `Paper Boat · ${boatHint}`;
        boatTile.setAttribute('aria-label', `Paper Boat — ${boatHint}`);

        const boatBadge = boatOwned
            ? `<span class="lt-tile-qty" aria-hidden="true">&times;${boatCount}</span>`
            : `<span class="lt-tile-corner is-lock" aria-hidden="true">${UTILITY_ICONS.lock}</span>`;

        boatTile.innerHTML = `
            <span class="lt-tile-frame" aria-hidden="true"></span>
            ${boatBadge}
            <span class="lt-tile-art">${PROP_ICONS.paperBoat}</span>
            <span class="lt-tile-label">Paper Boat</span>
        `;

        boatTile.addEventListener('click', () => {
            if (!boatOwned) {
                this.showSectionHint(this.elPropHint, 'Paper Boat — Purchase at any Shrine for 1 Starlight');
                return;
            }
            this.showSectionHint(this.elPropHint, null);
            this.callbacks.onOpenPaperBoatCompose?.();
        });
        this.elPropList.appendChild(boatTile);

        // 3. Pocket Console tile (shown when owned)
        if (this.propState.ownsPocketConsole) {
            const consoleTile = document.createElement('button');
            consoleTile.type = 'button';
            consoleTile.className = 'lt-glyph-tile is-seafoam';
            consoleTile.title = 'Pocket Console · Tide Runner';
            consoleTile.setAttribute('aria-label', 'Pocket Console — Open Tide Runner');
            consoleTile.innerHTML = `
                <span class="lt-tile-frame" aria-hidden="true"></span>
                <span class="lt-tile-art">${PROP_ICONS.pocketConsole}</span>
                <span class="lt-tile-label">Pocket Console</span>
            `;
            consoleTile.addEventListener('click', () => {
                this.showSectionHint(this.elPropHint, null);
                this.callbacks.onOpenPocketConsole?.();
            });
            this.elPropList.appendChild(consoleTile);
        }
    }

    isOpen(): boolean {
        return this.elDrawer ? !this.elDrawer.classList.contains('panel-hidden') : false;
    }

    setOpen(open: boolean): void {
        if (!this.elDrawer) return;
        this.elDrawer.classList.toggle('panel-hidden', !open);
        this.elDrawer.setAttribute('aria-hidden', String(!open));
        if (open) {
            this.showSectionHint(this.elInstrumentHint, null);
            this.showSectionHint(this.elPropHint, null);
            this.refresh();
            this.elDrawer.scrollTop = 0;
        }
    }
}
