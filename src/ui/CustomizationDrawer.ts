import {
    CLOAK_IDS,
    CLOAK_PALETTES,
    DEFAULT_OUTFIT_ID,
    INSTRUMENT_IDS,
    INSTRUMENTS,
    OUTFIT_IDS,
    OUTFIT_PALETTES,
    SEASONAL_COSMETIC_IDS,
    SHRINE_APPEARANCE_IDS,
    SHRINE_CATALOG,
    isCloakId,
    isOutfitId,
    type CloakId,
    type HairId,
    type HeadAccessoryId,
    type InstrumentId,
    type OutfitId,
    type ShrineKind,
} from '../assets/palettes/cosmetics';
import { getChristmasMomentByRewardId } from '../data/christmasMoments';
import {
    getAvailableHeadAccessories,
    getHeadAccessoryDefinition,
} from '../entities/wanderer/accessories/HeadAccessory';
import {
    getAvailableHairStyles,
    getHairStyleDefinition,
    isHairId,
} from '../entities/wanderer/hair/HairStyle';
import {
    ACCESSORY_ICONS,
    INSTRUMENT_ICONS,
    PROP_ICONS,
    UTILITY_ICONS,
} from './lowtideIcons';
import { animatePanelReveal, syncSlidingThumb } from './segMotion';

export interface CustomizationDrawerCallbacks {
    readonly onClose?: () => void;
    readonly onSelectCloak: (cloak: CloakId) => void;
    readonly onSelectOutfit?: (outfit: OutfitId) => void;
    readonly onSelectHair: (hair: HairId) => void;
    readonly onSelectHeadAccessory?: (accessory: HeadAccessoryId) => void;
    readonly onTogglePlayInstrument: (id: InstrumentId) => void;
    readonly onChangeInstrumentScale: (scale: number) => void;
    readonly onPlaceScryProp?: () => void;
    readonly onPickupScryProp?: () => void;
    readonly onOpenScryProp?: () => void;
    readonly onOpenPaperBoatCompose?: () => void;
    readonly onOpenPocketConsole?: () => void;
    readonly onPlaceChristmasTree?: () => void;
    readonly onPickupChristmasTree?: () => void;
    readonly onDecorateChristmasTree?: () => void;
    readonly onPlaceDoubleBench?: () => void;
    readonly onPickupDoubleBench?: () => void;
}

export interface PropDrawerState {
    readonly ownsScryCrystal: boolean;
    readonly placedZoneLabel: string | null;
    readonly isInCurrentZone: boolean;
    readonly paperBoatCount?: number;
    readonly placedPaperBoatsInZone?: number;
    readonly ownsPocketConsole?: boolean;
    readonly ownsChristmasTree?: boolean;
    readonly christmasTreeZoneLabel?: string | null;
    readonly christmasTreeInCurrentZone?: boolean;
    readonly ownsDoubleBench?: boolean;
    readonly doubleBenchZoneLabel?: string | null;
    readonly doubleBenchInCurrentZone?: boolean;
}

type CustomizeTab = 'wardrobe' | 'accessories' | 'props';

const CLOAK_SWATCH_STYLES: Partial<Record<CloakId, string>> = {
    valleyWeave: 'linear-gradient(135deg,#c8aa6d 0%,#c8aa6d 45%,#4c6b5e 45%,#4c6b5e 100%)',
    winterHearth: 'linear-gradient(135deg,#f4efe6 0%,#f4efe6 28%,#b83b3b 28%,#b83b3b 78%,#e6c36f 78%,#e6c36f 100%)',
};

const OUTFIT_SWATCH_STYLES: Partial<Record<OutfitId, string>> = {
    glacierMist: 'linear-gradient(135deg,#f0f7ff 0%,#f0f7ff 38%,#b8d4e8 38%,#b8d4e8 74%,#6f8fa8 74%,#6f8fa8 100%)',
    valleyInk: 'linear-gradient(135deg,#1a1c24 0%,#1a1c24 58%,#262936 58%,#262936 78%,#e6c36f 78%,#e6c36f 100%)',
    hearthKnit: 'linear-gradient(135deg,#f3ecde 0%,#f3ecde 42%,#2c5442 42%,#2c5442 78%,#a8343c 78%,#a8343c 100%)',
};

const SHRINE_LABELS: Readonly<Record<ShrineKind, string>> = {
    forest: 'Forest Shrine',
    salt: 'Salt Shrine',
    valley: 'Valley Shrine',
};

function getLockedAppearanceHint(itemId: string): string {
    const seasonal = getChristmasMomentByRewardId(itemId);
    if (seasonal) {
        return `Witness "${seasonal.title}" in ${seasonal.zoneDisplayName}`;
    }
    const shrineEntry = SHRINE_CATALOG.find(
        (item) => item.category === 'appearance' && item.id === itemId,
    );
    if (shrineEntry) {
        const shrineName = SHRINE_LABELS[shrineEntry.shrineKind];
        const costs: string[] = [];
        if (shrineEntry.costSunmotes > 0) costs.push(`${shrineEntry.costSunmotes} Sunmotes`);
        if (shrineEntry.costStarlight > 0) costs.push(`${shrineEntry.costStarlight} Starlight`);
        return costs.length > 0
            ? `Unlock at ${shrineName} (${costs.join(', ')})`
            : `Unlock at ${shrineName}`;
    }
    return 'Unlock at a regional Shrine';
}

export class CustomizationDrawer {
    private readonly elDrawer = document.getElementById('customize-drawer');
    private readonly elCloakOptions = document.getElementById('cloak-options');
    private readonly elCloakActiveLabel = document.getElementById('cloak-active-label');
    private readonly elOutfitOptions = document.getElementById('outfit-options');
    private readonly elOutfitActiveLabel = document.getElementById('outfit-active-label');
    private readonly elWardrobeHint = document.getElementById('wardrobe-locked-hint');
    private readonly elHairOptions = document.getElementById('hair-options');
    private readonly elHairActiveLabel = document.getElementById('hair-active-label');
    private readonly elAccessoryOptions = document.getElementById('accessory-options');
    private readonly elAccessoryActiveLabel = document.getElementById('accessory-active-label');
    private readonly elAccessoryHint = document.getElementById('accessory-locked-hint');
    private readonly elInstrumentList = document.getElementById('instrument-list');
    private readonly elInstrumentHint = document.getElementById('instrument-locked-hint');
    private readonly elPropList = document.getElementById('prop-list');
    private readonly elPropHint = document.getElementById('prop-locked-hint');
    private readonly elInstScaleSlider = document.getElementById('slider-inst-scale') as HTMLInputElement | null;
    private readonly elInstScaleVal = document.getElementById('inst-scale-val');

    private readonly tabBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('[data-customize-tab]'),
    );
    private readonly tabPanels = Array.from(
        document.querySelectorAll<HTMLElement>('[data-customize-panel]'),
    );

    private readonly cloakBtns: HTMLButtonElement[] = [];
    private readonly outfitBtns: HTMLButtonElement[] = [];
    private readonly hairBtns: HTMLButtonElement[] = [];
    private readonly callbacks: CustomizationDrawerCallbacks;

    private unlocked = new Set<InstrumentId>();
    private unlockedItems = new Set<string>();
    private activePlaying: InstrumentId | null = null;
    private activeCloak: CloakId = 'terracotta';
    private activeOutfit: OutfitId = DEFAULT_OUTFIT_ID;
    private activeAccessory: HeadAccessoryId = null;
    private activeTab: CustomizeTab = 'wardrobe';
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

        for (const tabBtn of this.tabBtns) {
            tabBtn.addEventListener('click', () => {
                const tab = tabBtn.dataset.customizeTab as CustomizeTab | undefined;
                if (tab) this.setTab(tab);
            });
        }

        // Unified Cloaks grid (dye cloaks + special 3D cloaks)
        if (this.elCloakOptions) {
            for (const cloakId of CLOAK_IDS) {
                const pal = CLOAK_PALETTES[cloakId];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'hair-btn flex items-center gap-2';
                btn.dataset.cloak = cloakId;
                const swatchBg = CLOAK_SWATCH_STYLES[cloakId] ?? pal.swatchHex;
                btn.innerHTML = `
                    <span class="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25" style="background:${swatchBg}" aria-hidden="true"></span>
                    <span class="truncate">${pal.label}</span>
                `;
                btn.title = pal.label;
                btn.addEventListener('click', () => {
                    if (!isCloakId(btn.dataset.cloak)) return;
                    if (this.isItemLocked(cloakId)) {
                        this.showSectionHint(
                            this.elWardrobeHint,
                            `${pal.label} — ${getLockedAppearanceHint(cloakId)}`,
                        );
                        return;
                    }
                    this.showSectionHint(this.elWardrobeHint, null);
                    callbacks.onSelectCloak(cloakId);
                    this.syncCloak(cloakId);
                });
                this.elCloakOptions.appendChild(btn);
                this.cloakBtns.push(btn);
            }
        }

        // Inner Outfit grid (starter tunics + seasonal outfits like Hearth Knit)
        if (this.elOutfitOptions) {
            for (const outfitId of OUTFIT_IDS) {
                const pal = OUTFIT_PALETTES[outfitId];
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'hair-btn flex items-center gap-2';
                btn.dataset.outfit = outfitId;
                const swatchBg = OUTFIT_SWATCH_STYLES[outfitId] ?? pal.swatchHex;
                btn.innerHTML = `
                    <span class="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25" style="background:${swatchBg}" aria-hidden="true"></span>
                    <span class="truncate">${pal.label}</span>
                `;
                btn.title = pal.label;
                btn.addEventListener('click', () => {
                    if (!isOutfitId(btn.dataset.outfit)) return;
                    if (this.isItemLocked(outfitId)) {
                        this.showSectionHint(
                            this.elWardrobeHint,
                            `${pal.label} — ${getLockedAppearanceHint(outfitId)}`,
                        );
                        return;
                    }
                    this.showSectionHint(this.elWardrobeHint, null);
                    callbacks.onSelectOutfit?.(outfitId);
                    this.syncOutfit(outfitId);
                });
                this.elOutfitOptions.appendChild(btn);
                this.outfitBtns.push(btn);
            }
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
                    if (!isHairId(btn.dataset.hair)) return;
                    if (this.isItemLocked(meta.id)) {
                        this.showSectionHint(
                            this.elWardrobeHint,
                            `${meta.label} — ${getLockedAppearanceHint(meta.id)}`,
                        );
                        return;
                    }
                    this.showSectionHint(this.elWardrobeHint, null);
                    callbacks.onSelectHair(btn.dataset.hair);
                    this.syncHair(btn.dataset.hair);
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

        this.renderAccessories();
        this.renderInstruments();
    }

    private setTab(tab: CustomizeTab, shouldAnimate = true): void {
        const changed = this.activeTab !== tab;
        this.activeTab = tab;
        let activeBtn: HTMLButtonElement | null = null;
        for (const btn of this.tabBtns) {
            const selected = btn.dataset.customizeTab === tab;
            btn.classList.toggle('selected', selected);
            btn.setAttribute('aria-selected', String(selected));
            if (selected) activeBtn = btn;
        }
        const track = activeBtn?.parentElement ?? this.tabBtns[0]?.parentElement;
        if (activeBtn && track) {
            syncSlidingThumb(track, activeBtn, shouldAnimate && changed);
        }
        for (const panel of this.tabPanels) {
            const visible = panel.dataset.customizePanel === tab;
            panel.classList.toggle('hidden', !visible);
            if (visible && shouldAnimate && changed) {
                animatePanelReveal(panel);
            }
        }
    }

    private isItemLocked(id: string): boolean {
        return (SHRINE_APPEARANCE_IDS.has(id) || SEASONAL_COSMETIC_IDS.has(id)) && !this.unlockedItems.has(id);
    }

    public refresh(): void {
        this.renderAccessories();
        this.renderInstruments();
        this.renderProps();
    }

    public syncCloak(cloak: CloakId): void {
        this.activeCloak = cloak;
        for (const b of this.cloakBtns) {
            b.classList.toggle('selected', b.dataset.cloak === cloak);
        }
        if (this.elCloakActiveLabel) {
            this.elCloakActiveLabel.textContent = CLOAK_PALETTES[cloak]?.label ?? cloak;
        }
    }

    public syncOutfit(outfit: OutfitId): void {
        this.activeOutfit = outfit;
        for (const b of this.outfitBtns) {
            b.classList.toggle('selected', b.dataset.outfit === outfit);
        }
        if (this.elOutfitActiveLabel) {
            this.elOutfitActiveLabel.textContent = OUTFIT_PALETTES[outfit]?.label ?? outfit;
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

    public syncHeadAccessory(accessory: HeadAccessoryId): void {
        this.activeAccessory = accessory ?? null;
        if (this.elAccessoryActiveLabel) {
            this.elAccessoryActiveLabel.textContent = this.activeAccessory
                ? (getHeadAccessoryDefinition(this.activeAccessory)?.label ?? this.activeAccessory)
                : 'None';
        }
        this.renderAccessories();
    }

    public syncUnlockedItems(unlocked: ReadonlySet<string>): void {
        this.unlockedItems = new Set(unlocked);
        for (const b of this.cloakBtns) {
            const id = b.dataset.cloak ?? '';
            const locked = this.isItemLocked(id);
            b.classList.toggle('opacity-45', locked);
            b.title = locked
                ? `${CLOAK_PALETTES[id as CloakId]?.label ?? id} · ${getLockedAppearanceHint(id)}`
                : (CLOAK_PALETTES[id as CloakId]?.label ?? id);
        }
        for (const b of this.outfitBtns) {
            const id = b.dataset.outfit ?? '';
            const locked = this.isItemLocked(id);
            b.classList.toggle('opacity-45', locked);
            b.title = locked
                ? `${OUTFIT_PALETTES[id as OutfitId]?.label ?? id} · ${getLockedAppearanceHint(id)}`
                : (OUTFIT_PALETTES[id as OutfitId]?.label ?? id);
        }
        for (const b of this.hairBtns) {
            const id = b.dataset.hair ?? '';
            const locked = this.isItemLocked(id);
            b.classList.toggle('opacity-45', locked);
            const base = b.dataset.baseDescription ?? '';
            b.title = locked ? `${base} · ${getLockedAppearanceHint(id)}` : base;
        }
        this.syncCloak(this.activeCloak);
        this.syncOutfit(this.activeOutfit);
        this.renderAccessories();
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

    private renderAccessories(): void {
        if (!this.elAccessoryOptions) return;
        this.elAccessoryOptions.innerHTML = '';

        // 1. "None" tile
        const noneTile = document.createElement('button');
        noneTile.type = 'button';
        const isNone = this.activeAccessory === null;
        noneTile.className = `lt-glyph-tile${isNone ? ' is-active' : ''}`;
        noneTile.setAttribute('aria-pressed', String(isNone));
        noneTile.title = 'No Head Accessory';
        noneTile.innerHTML = `
            <span class="lt-tile-frame" aria-hidden="true"></span>
            <span class="lt-tile-art">${ACCESSORY_ICONS.none}</span>
            <span class="lt-tile-label">None</span>
        `;
        noneTile.addEventListener('click', () => {
            this.showSectionHint(this.elAccessoryHint, null);
            this.callbacks.onSelectHeadAccessory?.(null);
            this.syncHeadAccessory(null);
        });
        this.elAccessoryOptions.appendChild(noneTile);

        // 2. Discovered Head Accessory tiles
        for (const def of getAvailableHeadAccessories()) {
            const locked = this.isItemLocked(def.id);
            const active = !locked && this.activeAccessory === def.id;
            const hint = getLockedAppearanceHint(def.id);

            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = `lt-glyph-tile${active ? ' is-active' : ''}${locked ? ' is-locked' : ''}`;
            tile.setAttribute('aria-pressed', String(active));
            tile.title = locked ? `${def.label} · ${hint}` : def.label;

            const badge = locked
                ? `<span class="lt-tile-corner is-lock" aria-hidden="true">${UTILITY_ICONS.lock}</span>`
                : '';
            const iconSvg = ACCESSORY_ICONS[def.id] ?? ACCESSORY_ICONS.none;

            tile.innerHTML = `
                <span class="lt-tile-frame" aria-hidden="true"></span>
                ${badge}
                <span class="lt-tile-art">${iconSvg}</span>
                <span class="lt-tile-label">${def.label}</span>
            `;

            tile.addEventListener('click', () => {
                if (locked) {
                    this.showSectionHint(this.elAccessoryHint, `${def.label} — ${hint}`);
                    return;
                }
                this.showSectionHint(this.elAccessoryHint, null);
                this.callbacks.onSelectHeadAccessory?.(def.id);
                this.syncHeadAccessory(def.id);
            });
            this.elAccessoryOptions.appendChild(tile);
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

        // 2b. Cedar Double Bench tile (placeable 2-seat valley prop)
        const ownsBench = Boolean(this.propState.ownsDoubleBench);
        const benchZoneLabel = this.propState.doubleBenchZoneLabel ?? null;
        const benchInZone = Boolean(this.propState.doubleBenchInCurrentZone);
        const benchWrap = document.createElement('div');
        benchWrap.className = 'relative';

        const benchTile = document.createElement('button');
        benchTile.type = 'button';
        const benchActive = Boolean(ownsBench && benchZoneLabel);
        benchTile.className = `lt-glyph-tile w-full${benchActive ? ' is-active is-starlight' : ''}${!ownsBench ? ' is-locked' : ''}`;
        const benchLockedHint = 'Unlock at Sunken Valley Shrine for 30 Starlight';
        const benchHint = !ownsBench
            ? benchLockedHint
            : benchZoneLabel
              ? benchInZone
                  ? `Placed in ${benchZoneLabel} · Tap to move here`
                  : `Placed in ${benchZoneLabel} · Tap to move here`
              : 'Tap to place a two-seat bench ahead of you';
        benchTile.title = `Double Bench · ${benchHint}`;
        benchTile.setAttribute('aria-label', `Double Bench — ${benchHint}`);

        const benchCorner = !ownsBench
            ? `<span class="lt-tile-corner is-lock" aria-hidden="true">${UTILITY_ICONS.lock}</span>`
            : '';

        benchTile.innerHTML = `
            <span class="lt-tile-frame" aria-hidden="true"></span>
            ${benchCorner}
            <span class="lt-tile-art">${PROP_ICONS.doubleBench}</span>
            <span class="lt-tile-label">Double Bench</span>
        `;

        benchTile.addEventListener('click', () => {
            if (!ownsBench) {
                this.showSectionHint(this.elPropHint, `Cedar Double Bench — ${benchLockedHint}`);
                return;
            }
            this.showSectionHint(this.elPropHint, null);
            this.callbacks.onPlaceDoubleBench?.();
        });
        benchWrap.appendChild(benchTile);

        if (ownsBench && benchZoneLabel) {
            const recallBtn = document.createElement('button');
            recallBtn.type = 'button';
            recallBtn.className = 'lt-tile-recall-btn';
            recallBtn.title = 'Pick up Double Bench';
            recallBtn.setAttribute('aria-label', 'Pick up Double Bench');
            recallBtn.innerHTML = UTILITY_ICONS.recall;
            recallBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.showSectionHint(this.elPropHint, null);
                this.callbacks.onPickupDoubleBench?.();
            });
            benchWrap.appendChild(recallBtn);
        }
        this.elPropList.appendChild(benchWrap);

        // 3. Christmas Tree tile (placeable co-op prop)
        const ownsTree = Boolean(this.propState.ownsChristmasTree);
        const treeZoneLabel = this.propState.christmasTreeZoneLabel ?? null;
        const treeInZone = Boolean(this.propState.christmasTreeInCurrentZone);
        const treeWrap = document.createElement('div');
        treeWrap.className = 'relative';

        const treeTile = document.createElement('button');
        treeTile.type = 'button';
        const treeActive = Boolean(ownsTree && treeZoneLabel);
        treeTile.className = `lt-glyph-tile w-full${treeActive ? ' is-active' : ''}${!ownsTree ? ' is-locked' : ''}`;
        const treeLockedHint = 'Witness "The Star Over the Shore" in Terrace Meadow';
        const treeHint = !ownsTree
            ? treeLockedHint
            : treeZoneLabel
              ? treeInZone
                  ? `Placed in ${treeZoneLabel} · Tap to decorate`
                  : `Placed in ${treeZoneLabel} · Tap to move here`
              : 'Tap to place & decorate with friends';
        treeTile.title = `Christmas Tree · ${treeHint}`;
        treeTile.setAttribute('aria-label', `Christmas Tree — ${treeHint}`);

        const treeCorner = !ownsTree
            ? `<span class="lt-tile-corner is-lock" aria-hidden="true">${UTILITY_ICONS.lock}</span>`
            : '';

        treeTile.innerHTML = `
            <span class="lt-tile-frame" aria-hidden="true"></span>
            ${treeCorner}
            <span class="lt-tile-art">${PROP_ICONS.christmasTree}</span>
            <span class="lt-tile-label">Christmas Tree</span>
        `;

        treeTile.addEventListener('click', () => {
            if (!ownsTree) {
                this.showSectionHint(this.elPropHint, `Christmas Tree — ${treeLockedHint}`);
                return;
            }
            this.showSectionHint(this.elPropHint, null);
            if (treeZoneLabel && treeInZone) {
                this.callbacks.onDecorateChristmasTree?.();
            } else {
                this.callbacks.onPlaceChristmasTree?.();
            }
        });
        treeWrap.appendChild(treeTile);

        if (ownsTree && treeZoneLabel) {
            const recallBtn = document.createElement('button');
            recallBtn.type = 'button';
            recallBtn.className = 'lt-tile-recall-btn';
            recallBtn.title = 'Pack up Christmas Tree';
            recallBtn.setAttribute('aria-label', 'Pack up Christmas Tree');
            recallBtn.innerHTML = UTILITY_ICONS.recall;
            recallBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.showSectionHint(this.elPropHint, null);
                this.callbacks.onPickupChristmasTree?.();
            });
            treeWrap.appendChild(recallBtn);
        }
        this.elPropList.appendChild(treeWrap);

        // 4. Pocket Console tile (shown when owned)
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
            this.showSectionHint(this.elWardrobeHint, null);
            this.showSectionHint(this.elAccessoryHint, null);
            this.showSectionHint(this.elInstrumentHint, null);
            this.showSectionHint(this.elPropHint, null);
            this.setTab(this.activeTab, false);
            this.refresh();
            this.elDrawer.scrollTop = 0;
            requestAnimationFrame(() => {
                const activeBtn = this.tabBtns.find((b) => b.dataset.customizeTab === this.activeTab);
                syncSlidingThumb(activeBtn?.parentElement, activeBtn, false);
            });
        }
    }
}
