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
    readonly onToggleHat: () => boolean;
    readonly onTogglePlayInstrument: (id: InstrumentId) => void;
    readonly onChangeInstrumentScale: (scale: number) => void;
}

export class CustomizationDrawer {
    private readonly elDrawer = document.getElementById('customize-drawer');
    private readonly elToggleHat = document.getElementById('toggle-hat');
    private readonly elHairOptions = document.getElementById('hair-options');
    private readonly elHairActiveLabel = document.getElementById('hair-active-label');
    private readonly elInstrumentList = document.getElementById('instrument-list');
    private readonly elInstScaleSlider = document.getElementById('slider-inst-scale') as HTMLInputElement | null;
    private readonly elInstScaleVal = document.getElementById('inst-scale-val');
    private readonly hairBtns: HTMLButtonElement[] = [];
    private readonly swatchBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#cloak-swatches .swatch-btn'),
    );
    private readonly callbacks: CustomizationDrawerCallbacks;

    private unlocked = new Set<InstrumentId>();
    private activePlaying: InstrumentId | null = null;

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

        this.elToggleHat?.addEventListener('click', () => {
            const wearing = callbacks.onToggleHat();
            this.syncHat(wearing);
        });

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

    public syncHat(wearHat: boolean): void {
        this.elToggleHat?.classList.toggle('active', wearHat);
        this.elToggleHat?.setAttribute('aria-checked', String(wearHat));
    }

    public syncInstruments(unlocked: ReadonlySet<InstrumentId>, playing: InstrumentId | null): void {
        this.unlocked = new Set(unlocked);
        this.activePlaying = playing;
        this.renderInstruments();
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
