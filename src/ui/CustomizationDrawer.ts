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
    private readonly elPropList = document.getElementById('prop-list');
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

    private renderInstruments(): void {
        if (!this.elInstrumentList) return;
        this.elInstrumentList.innerHTML = '';

        for (const id of INSTRUMENT_IDS) {
            const spec = INSTRUMENTS[id];
            const owned = this.unlocked.has(id);
            const isPlaying = this.activePlaying === id;

            const card = document.createElement('div');
            card.className =
                'rounded-xl p-2.5 border border-white/12 bg-white/6 flex items-center justify-between gap-2.5';

            const info = document.createElement('div');
            info.className = 'min-w-0';
            info.innerHTML = `
                <div class="text-xs font-medium text-[#f8f5ee] flex items-center gap-1.5">
                    <span>${spec.label}</span>
                </div>
                <div class="text-[11px] text-white/55 leading-snug mt-0.5">${
                    owned ? spec.description : spec.lockedHint
                }</div>
            `;
            card.appendChild(info);

            const actionBtn = document.createElement('button');
            actionBtn.type = 'button';
            if (owned) {
                actionBtn.className = isPlaying
                    ? 'hair-btn selected shrink-0'
                    : 'hair-btn shrink-0';
                actionBtn.textContent = isPlaying ? 'Stop' : 'Play';
                actionBtn.addEventListener('click', () => {
                    this.callbacks.onTogglePlayInstrument(id);
                });
            } else {
                actionBtn.className = 'hair-btn opacity-45 cursor-not-allowed shrink-0';
                actionBtn.disabled = true;
                actionBtn.textContent = 'Locked';
            }
            card.appendChild(actionBtn);

            this.elInstrumentList.appendChild(card);
        }
    }

    private renderProps(): void {
        if (!this.elPropList) return;
        this.elPropList.innerHTML = '';

        const { ownsScryCrystal, placedZoneLabel, isInCurrentZone } = this.propState;
        const card = document.createElement('div');
        card.className =
            'rounded-xl p-2.5 border border-white/12 bg-white/6 flex items-center justify-between gap-2.5';

        const info = document.createElement('div');
        info.className = 'min-w-0';
        const subtitle = !ownsScryCrystal
            ? 'Unlock at a Shrine for 20 Starlight'
            : placedZoneLabel
              ? `Placed in ${placedZoneLabel}`
              : 'Set down ahead of you & invite Level 3 friends';
        info.innerHTML = `
            <div class="text-xs font-medium text-[#f8f5ee]">Scrying Glass</div>
            <div class="text-[11px] text-white/55 leading-snug mt-0.5">${subtitle}</div>
        `;
        card.appendChild(info);

        const actions = document.createElement('div');
        actions.className = 'flex items-center gap-1.5 shrink-0';

        if (!ownsScryCrystal) {
            const lockBtn = document.createElement('button');
            lockBtn.type = 'button';
            lockBtn.className = 'hair-btn opacity-45 cursor-not-allowed shrink-0';
            lockBtn.disabled = true;
            lockBtn.textContent = 'Locked';
            actions.appendChild(lockBtn);
        } else if (placedZoneLabel) {
            if (isInCurrentZone) {
                const openBtn = document.createElement('button');
                openBtn.type = 'button';
                openBtn.className = 'hair-btn selected shrink-0';
                openBtn.textContent = 'Open';
                openBtn.addEventListener('click', () => {
                    this.callbacks.onOpenScryProp?.();
                });
                actions.appendChild(openBtn);
            } else {
                const moveBtn = document.createElement('button');
                moveBtn.type = 'button';
                moveBtn.className = 'hair-btn selected shrink-0';
                moveBtn.textContent = 'Move Here';
                moveBtn.addEventListener('click', () => {
                    this.callbacks.onPlaceScryProp?.();
                });
                actions.appendChild(moveBtn);
            }
            const pickupBtn = document.createElement('button');
            pickupBtn.type = 'button';
            pickupBtn.className = 'hair-btn shrink-0';
            pickupBtn.textContent = 'Pick Up';
            pickupBtn.addEventListener('click', () => {
                this.callbacks.onPickupScryProp?.();
            });
            actions.appendChild(pickupBtn);
        } else {
            const placeBtn = document.createElement('button');
            placeBtn.type = 'button';
            placeBtn.className = 'hair-btn selected shrink-0';
            placeBtn.textContent = 'Place';
            placeBtn.addEventListener('click', () => {
                this.callbacks.onPlaceScryProp?.();
            });
            actions.appendChild(placeBtn);
        }

        card.appendChild(actions);
        this.elPropList.appendChild(card);

        // Paper Boat placeable prop card
        const boatCount = this.propState.paperBoatCount ?? 0;
        const boatsHere = this.propState.placedPaperBoatsInZone ?? 0;
        const boatCard = document.createElement('div');
        boatCard.className =
            'rounded-xl p-2.5 border border-white/12 bg-white/6 flex items-center justify-between gap-2.5';
        const boatInfo = document.createElement('div');
        boatInfo.className = 'min-w-0';
        const boatSub =
            boatCount > 0
                ? boatsHere > 0
                    ? `${boatCount} ready · ${boatsHere} afloat in this zone`
                    : `${boatCount} ready · Fold a note & set afloat`
                : 'Purchase at any Shrine for 1 Starlight';
        boatInfo.innerHTML = `
            <div class="text-xs font-medium text-[#f8f5ee] flex items-center gap-1.5">
                <span>Paper Boat</span>
                ${boatCount > 0 ? `<span class="text-[10px] uppercase tracking-[0.12em] text-[#89b8ff]/90 tabular-nums">×${boatCount}</span>` : ''}
            </div>
            <div class="text-[11px] text-white/55 leading-snug mt-0.5">${boatSub}</div>
        `;
        boatCard.appendChild(boatInfo);

        const boatBtn = document.createElement('button');
        boatBtn.type = 'button';
        if (boatCount > 0) {
            boatBtn.className = 'hair-btn selected shrink-0';
            boatBtn.textContent = 'Place';
            boatBtn.addEventListener('click', () => {
                this.callbacks.onOpenPaperBoatCompose?.();
            });
        } else {
            boatBtn.className = 'hair-btn opacity-45 cursor-not-allowed shrink-0';
            boatBtn.disabled = true;
            boatBtn.textContent = '0 Owned';
        }
        boatCard.appendChild(boatBtn);
        this.elPropList.appendChild(boatCard);

        if (this.propState.ownsPocketConsole) {
            const consoleCard = document.createElement('div');
            consoleCard.className =
                'rounded-xl p-2.5 border border-[#7cf7e4]/25 bg-[#7cf7e4]/8 flex items-center justify-between gap-2.5';
            const consoleInfo = document.createElement('div');
            consoleInfo.className = 'min-w-0';
            consoleInfo.innerHTML = `
                <div class="text-xs font-medium text-[#eafffb]">Pocket Console</div>
                <div class="text-[11px] text-white/60 leading-snug mt-0.5">Relic recovered from the Sunken Valley</div>
            `;
            consoleCard.appendChild(consoleInfo);

            const openConsoleBtn = document.createElement('button');
            openConsoleBtn.type = 'button';
            openConsoleBtn.className = 'hair-btn selected shrink-0';
            openConsoleBtn.textContent = 'Open';
            openConsoleBtn.addEventListener('click', () => {
                this.callbacks.onOpenPocketConsole?.();
            });
            consoleCard.appendChild(openConsoleBtn);
            this.elPropList.appendChild(consoleCard);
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
            this.refresh();
            this.elDrawer.scrollTop = 0;
        }
    }
}
