import {
    CHRISTMAS_TREE_SLOTS,
    type TreeLightsStyle,
    type TreeOrnamentId,
    type TreeTopperId,
} from '../assets/prefabs/ChristmasTreeProp';
import {
    getLightsUnlockHint,
    getOrnamentUnlockHint,
    getTopperUnlockHint,
    getUnlockedTreeLights,
    getUnlockedTreeOrnaments,
    getUnlockedTreeToppers,
} from '../data/christmasMoments';
import type { RoomChristmasTree } from '../net/roomClient';
import { UTILITY_ICONS } from './lowtideIcons';

export interface TreeDecoratorCallbacks {
    readonly onClose: () => void;
    readonly onPlaceOrnament: (ownerUserId: string, slotIndex: number, ornamentId: TreeOrnamentId | null) => void;
    readonly onSelectLights: (ownerUserId: string, style: TreeLightsStyle) => void;
    readonly onSelectTopper: (ownerUserId: string, topperId: TreeTopperId) => void;
    readonly onPackUpTree: (ownerUserId: string) => void;
}

type DecoratorTab = 'ornaments' | 'lights' | 'topper';

const ORNAMENT_META: ReadonlyArray<{ readonly id: TreeOrnamentId; readonly label: string; readonly svg: string }> = [
    {
        id: 'redBauble',
        label: 'Red Bauble',
        svg: `<svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.5 H27 V16 H21 Z" stroke-width="1.35" /><path d="M24 9.5 A2.2 2.2 0 1 1 24 12.5" stroke-width="1.25" /><circle cx="24" cy="27" r="11" stroke-width="1.5" /><path d="M18 22.5 A7 7 0 0 1 24 19" stroke-width="1.1" opacity="0.55" /></g><circle cx="24" cy="27" r="3.4" fill="#d96f49" opacity="0.92" /></svg>`,
    },
    {
        id: 'goldStar',
        label: 'Gold Star',
        svg: `<svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round"><path d="M24 10 L27.2 19.6 L37 22.4 L27.2 25.4 L24 35.5 L20.8 25.4 L11 22.4 L20.8 19.6 Z" stroke-width="1.45" /></g><circle cx="24" cy="22.5" r="2.6" fill="#e9c983" opacity="0.95" /></svg>`,
    },
    {
        id: 'frostCone',
        label: 'Frosted Cone',
        svg: `<svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round"><path d="M24 11 C29.5 14 32 22 29.5 31 C27.8 35.5 25.8 37.5 24 38.5 C22.2 37.5 20.2 35.5 18.5 31 C16 22 18.5 14 24 11 Z" stroke-width="1.45" /><path d="M18.2 20 Q24 23 29.8 20 M18.5 26.5 Q24 29.5 29.5 26.5 M20.5 32.5 Q24 34.5 27.5 32.5" stroke-width="1.1" opacity="0.65" /></g><circle cx="24" cy="14.5" r="1.8" fill="#89b8ff" opacity="0.88" /></svg>`,
    },
    {
        id: 'candyCane',
        label: 'Candy Cane',
        svg: `<svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round"><path d="M28 37 V19 C28 13.5 23.5 11 19.5 11 C15.8 11 13.5 13.6 13.5 17" stroke-width="4.2" opacity="0.22" /><path d="M28 37 V19 C28 13.5 23.5 11 19.5 11 C15.8 11 13.5 13.6 13.5 17" stroke-width="1.6" /></g><path d="M26.2 22 L29.8 24 M26.2 28 L29.8 30 M26.2 34 L29.8 36" stroke="#d96f49" stroke-width="1.6" stroke-linecap="round" /></svg>`,
    },
    {
        id: 'snowLantern',
        label: 'Snow Lantern',
        svg: `<svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round"><path d="M15 19 L24 12 L33 19 Z" stroke-width="1.45" /><rect x="17.5" y="19" width="13" height="14" rx="1.5" stroke-width="1.45" /><path d="M15 33 H33" stroke-width="1.5" /></g><circle cx="24" cy="26" r="2.8" fill="#e9c983" opacity="0.95" /></svg>`,
    },
    {
        id: 'starlightOrb',
        label: 'Starlight Orb',
        svg: `<svg class="lt-glyph-svg lt-glyph-luminous-blue" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="25" r="11" stroke-width="1.45" /><path d="M24 18 L25.8 23.2 L31 25 L25.8 26.8 L24 32 L22.2 26.8 L17 25 L22.2 23.2 Z" stroke-width="1.15" opacity="0.82" /></g><circle cx="24" cy="25" r="2.4" fill="#89b8ff" opacity="0.95" /></svg>`,
    },
    {
        id: 'gingerbread',
        label: 'Gingerbread',
        svg: `<svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="15.5" r="4.8" stroke-width="1.45" /><path d="M14 23.5 H34 M19.5 23.5 L17 36.5 M28.5 23.5 L31 36.5 M20.5 31 H27.5" stroke-width="1.5" /></g><circle cx="24" cy="25.5" r="1.4" fill="#e9c983" /><circle cx="24" cy="29.5" r="1.4" fill="#e9c983" /></svg>`,
    },
    {
        id: 'paperBoat',
        label: 'Paper Boat',
        svg: `<svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-linecap="round" stroke-linejoin="round"><path d="M10 26 L16 33 H32 L38 26 L28 28 L24 15 L20 28 Z" stroke-width="1.45" /><path d="M24 15 V33" stroke-width="1.0" opacity="0.55" /></g><polygon points="24,24 25.8,25.8 24,27.6 22.2,25.8" fill="#e9c983" opacity="0.94" /></svg>`,
    },
];

const LIGHTS_META: ReadonlyArray<{ readonly id: TreeLightsStyle; readonly label: string; readonly accent: string }> = [
    { id: 'warm', label: 'Warm Candle', accent: '#e9c983' },
    { id: 'starlight', label: 'Starlight', accent: '#89b8ff' },
    { id: 'festive', label: 'Festive', accent: '#d96f49' },
];

const TOPPER_META: ReadonlyArray<{ readonly id: TreeTopperId; readonly label: string; readonly svg: string }> = [
    {
        id: 'goldStar',
        label: 'Gold Star',
        svg: `<svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M24 9 L27.6 19.6 L38.5 23 L27.6 26.4 L24 37.5 L20.4 26.4 L9.5 23 L20.4 19.6 Z" stroke="#fcf8ee" stroke-width="1.45" stroke-linejoin="round" /><circle cx="24" cy="23" r="2.6" fill="#e9c983" /></svg>`,
    },
    {
        id: 'crescentMoon',
        label: 'Crescent Moon',
        svg: `<svg class="lt-glyph-svg lt-glyph-luminous-blue" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M29 12 A12 12 0 1 0 36 31 A9.5 9.5 0 1 1 29 12 Z" stroke="#fcf8ee" stroke-width="1.5" stroke-linejoin="round" /><circle cx="31" cy="18" r="1.8" fill="#89b8ff" /></svg>`,
    },
    {
        id: 'snowflake',
        label: 'Snowflake',
        svg: `<svg class="lt-glyph-svg lt-glyph-luminous-blue" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-width="1.4" stroke-linecap="round"><path d="M24 10 V38 M12 17 L36 31 M36 17 L12 31" /></g><circle cx="24" cy="24" r="2.6" fill="#89b8ff" /></svg>`,
    },
    {
        id: 'miniLantern',
        label: 'Mini Lantern',
        svg: `<svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true"><g stroke="#fcf8ee" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M15 19 L24 12 L33 19 Z" /><rect x="17.5" y="19" width="13" height="14" rx="1.5" /><path d="M15 33 H33" /></g><circle cx="24" cy="26" r="2.8" fill="#e9c983" /></svg>`,
    },
];

function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export class TreeDecoratorModal {
    private readonly elRoot: HTMLElement;
    private readonly elTitle: HTMLElement;
    private readonly elSubtitle: HTMLElement;
    private readonly elPackBtn: HTMLButtonElement;
    private readonly elBody: HTMLElement;
    private readonly elHint: HTMLElement;
    private readonly tabBtns: HTMLButtonElement[];

    private readonly callbacks: TreeDecoratorCallbacks;
    private activeTree: RoomChristmasTree | null = null;
    private isOwner = false;
    private discoveredMoments: ReadonlySet<string> = new Set();
    private activeTab: DecoratorTab = 'ornaments';
    private selectedOrnament: TreeOrnamentId = 'redBauble';
    private selectedSlotIndex = 0;

    constructor(callbacks: TreeDecoratorCallbacks) {
        this.callbacks = callbacks;

        this.elRoot = document.createElement('aside');
        this.elRoot.id = 'tree-decorator-modal';
        this.elRoot.setAttribute('aria-hidden', 'true');
        this.elRoot.className =
            'fixed bottom-4 sm:top-6 sm:bottom-auto right-4 sm:right-6 z-30 w-[calc(100vw-2rem)] max-w-[380px] max-h-[min(62dvh,calc(100dvh-2rem))] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto cozy-scroll glass-drawer p-4 sm:p-5 panel-hidden';

        this.elRoot.innerHTML = `
            <div class="flex items-start justify-between gap-3 pb-3 mb-3 border-b border-white/8">
                <div class="min-w-0">
                    <h2 id="tree-dec-title" class="serif-title text-[22px] font-medium text-[#fcfaf5] leading-tight">Decorate Tree</h2>
                    <p id="tree-dec-sub" class="text-[11.5px] text-white/60 mt-0.5 truncate"></p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button id="tree-dec-pack" type="button" class="hidden px-2.5 h-9 rounded-lg text-[11px] font-medium bg-white/8 hover:bg-white/14 text-[#f8e7be] border border-white/12 cursor-pointer">Pack Up</button>
                    <button id="tree-dec-close" type="button" aria-label="Close Tree Decorator" class="menu-close-btn cursor-pointer shrink-0">
                        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
                    </button>
                </div>
            </div>
            <div class="seg-group w-full mb-3" role="tablist" aria-label="Tree decoration sections">
                <button type="button" class="seg-opt selected flex-1" data-tree-tab="ornaments" role="tab" aria-selected="true">Ornaments</button>
                <button type="button" class="seg-opt flex-1" data-tree-tab="lights" role="tab" aria-selected="false">Lights</button>
                <button type="button" class="seg-opt flex-1" data-tree-tab="topper" role="tab" aria-selected="false">Topper</button>
            </div>
            <div id="tree-dec-body" class="space-y-3"></div>
            <p id="tree-dec-hint" class="hidden text-[11px] text-[#e9c983]/85 leading-snug px-1 pt-2" role="status"></p>
        `;
        document.body.appendChild(this.elRoot);

        this.elTitle = this.elRoot.querySelector('#tree-dec-title')!;
        this.elSubtitle = this.elRoot.querySelector('#tree-dec-sub')!;
        this.elPackBtn = this.elRoot.querySelector('#tree-dec-pack')!;
        this.elBody = this.elRoot.querySelector('#tree-dec-body')!;
        this.elHint = this.elRoot.querySelector('#tree-dec-hint')!;
        this.tabBtns = Array.from(this.elRoot.querySelectorAll<HTMLButtonElement>('[data-tree-tab]'));

        this.elRoot.querySelector('#tree-dec-close')?.addEventListener('click', () => {
            this.close();
        });
        this.elPackBtn.addEventListener('click', () => {
            if (this.activeTree && this.isOwner) {
                this.callbacks.onPackUpTree(this.activeTree.ownerUserId);
                this.close();
            }
        });
        for (const btn of this.tabBtns) {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.treeTab as DecoratorTab | undefined;
                if (tab) {
                    this.activeTab = tab;
                    this.syncTabButtons();
                    this.setHint(null);
                    this.renderBody();
                }
            });
        }
    }

    public isOpen(): boolean {
        return !this.elRoot.classList.contains('panel-hidden');
    }

    public getActiveOwnerId(): string | null {
        return this.activeTree?.ownerUserId ?? null;
    }

    public open(
        tree: RoomChristmasTree,
        isOwner: boolean,
        discoveredMoments: ReadonlySet<string>,
    ): void {
        this.activeTree = tree;
        this.isOwner = isOwner;
        this.discoveredMoments = discoveredMoments;
        this.selectedSlotIndex = this.findNextOpenSlot(tree);
        this.setHint(null);
        this.syncHeader();
        this.syncTabButtons();
        this.renderBody();
        this.elRoot.classList.remove('panel-hidden');
        this.elRoot.setAttribute('aria-hidden', 'false');
        this.elRoot.scrollTop = 0;
    }

    public syncTree(tree: RoomChristmasTree, discoveredMoments: ReadonlySet<string>): void {
        if (!this.isOpen() || this.activeTree?.ownerUserId !== tree.ownerUserId) return;
        this.activeTree = tree;
        this.discoveredMoments = discoveredMoments;
        this.syncHeader();
        this.renderBody();
    }

    public close(): void {
        if (!this.isOpen()) return;
        this.activeTree = null;
        this.elRoot.classList.add('panel-hidden');
        this.elRoot.setAttribute('aria-hidden', 'true');
        this.callbacks.onClose();
    }

    private setHint(text: string | null): void {
        if (text) {
            this.elHint.textContent = text;
            this.elHint.classList.remove('hidden');
        } else {
            this.elHint.textContent = '';
            this.elHint.classList.add('hidden');
        }
    }

    private findNextOpenSlot(tree: RoomChristmasTree): number {
        const occupied = new Set(tree.ornaments.map((o) => o.slotIndex));
        for (const s of CHRISTMAS_TREE_SLOTS) {
            if (!occupied.has(s.index)) return s.index;
        }
        return 0;
    }

    private syncHeader(): void {
        const tree = this.activeTree;
        if (!tree) return;
        this.elTitle.textContent = 'Decorate Tree';
        this.elSubtitle.textContent = `${tree.ownerName}'s Tree · ${tree.ornaments.length} / ${CHRISTMAS_TREE_SLOTS.length} ornaments`;
        this.elPackBtn.classList.toggle('hidden', !this.isOwner);
    }

    private syncTabButtons(): void {
        for (const btn of this.tabBtns) {
            const sel = btn.dataset.treeTab === this.activeTab;
            btn.classList.toggle('selected', sel);
            btn.setAttribute('aria-selected', String(sel));
        }
    }

    private renderBody(): void {
        const tree = this.activeTree;
        if (!tree) return;
        this.elBody.innerHTML = '';

        if (this.activeTab === 'ornaments') {
            this.renderOrnamentsTab(tree);
        } else if (this.activeTab === 'lights') {
            this.renderLightsTab(tree);
        } else {
            this.renderTopperTab(tree);
        }
    }

    private renderOrnamentsTab(tree: RoomChristmasTree): void {
        const unlocked = getUnlockedTreeOrnaments(this.discoveredMoments);
        const bySlot = new Map(tree.ornaments.map((o) => [o.slotIndex, o]));
        const currentPlaced = bySlot.get(this.selectedSlotIndex);

        // 1. Ornament Palette Grid
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2 gap-2';
        for (const item of ORNAMENT_META) {
            const owned = unlocked.has(item.id);
            const selected = owned && this.selectedOrnament === item.id;
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = `lt-glyph-tile${selected ? ' is-active' : ''}${!owned ? ' is-locked' : ''}`;
            tile.innerHTML = `
                <span class="lt-tile-frame" aria-hidden="true"></span>
                ${!owned ? `<span class="lt-tile-corner is-lock" aria-hidden="true">${UTILITY_ICONS.lock}</span>` : ''}
                <span class="lt-tile-art">${item.svg}</span>
                <span class="lt-tile-label">${item.label}</span>
            `;
            tile.addEventListener('click', () => {
                if (!owned) {
                    this.setHint(`${item.label} — ${getOrnamentUnlockHint(item.id)}`);
                    return;
                }
                this.setHint(null);
                this.selectedOrnament = item.id;
                const nextSlot = this.findNextOpenSlot(tree);
                this.callbacks.onPlaceOrnament(tree.ownerUserId, nextSlot, item.id);
                this.selectedSlotIndex = nextSlot;
            });
            grid.appendChild(tile);
        }
        this.elBody.appendChild(grid);

        // 2. Compact Slot Strip (16 slots) + Attribution
        const slotPanel = document.createElement('div');
        slotPanel.className = 'pt-2.5 border-t border-white/10 space-y-2';
        const slotHeader = document.createElement('div');
        slotHeader.className = 'flex items-center justify-between gap-2 text-[11px]';
        slotHeader.innerHTML = `
            <span class="text-white/70">Slot #${this.selectedSlotIndex + 1}</span>
            <span class="text-[#e9c983]/90 truncate">${
                currentPlaced ? `Placed by ${escapeHtml(currentPlaced.placedByName)}` : 'Empty bough'
            }</span>
        `;
        slotPanel.appendChild(slotHeader);

        const slotGrid = document.createElement('div');
        slotGrid.className = 'grid grid-cols-8 gap-1';
        for (const s of CHRISTMAS_TREE_SLOTS) {
            const occ = bySlot.get(s.index);
            const btn = document.createElement('button');
            btn.type = 'button';
            const isSel = s.index === this.selectedSlotIndex;
            btn.className = `h-7 rounded-md text-[10.5px] tabular-nums border cursor-pointer transition-transform active:scale-95 ${
                isSel
                    ? 'bg-[#e9c983]/25 border-[#e9c983] text-[#fff3cf]'
                    : occ
                      ? 'bg-white/12 border-white/22 text-white/90'
                      : 'bg-white/4 border-white/10 text-white/45'
            }`;
            btn.textContent = String(s.index + 1);
            btn.title = occ ? `Slot ${s.index + 1} · Placed by ${occ.placedByName}` : `Slot ${s.index + 1} · Empty`;
            btn.addEventListener('click', () => {
                this.selectedSlotIndex = s.index;
                this.renderBody();
            });
            slotGrid.appendChild(btn);
        }
        slotPanel.appendChild(slotGrid);

        const actions = document.createElement('div');
        actions.className = 'flex items-center gap-2 pt-0.5';
        const placeBtn = document.createElement('button');
        placeBtn.type = 'button';
        placeBtn.className =
            'flex-1 h-9 rounded-lg text-xs font-medium bg-[#e9c983]/20 hover:bg-[#e9c983]/30 text-[#fff3cf] border border-[#e9c983]/45 cursor-pointer';
        placeBtn.textContent = currentPlaced ? 'Swap Ornament' : 'Hang on Slot';
        placeBtn.addEventListener('click', () => {
            if (!unlocked.has(this.selectedOrnament)) return;
            this.callbacks.onPlaceOrnament(tree.ownerUserId, this.selectedSlotIndex, this.selectedOrnament);
        });
        actions.appendChild(placeBtn);

        if (currentPlaced) {
            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className =
                'px-3 h-9 rounded-lg text-xs text-white/75 bg-white/6 hover:bg-white/12 border border-white/12 cursor-pointer';
            clearBtn.textContent = 'Remove';
            clearBtn.addEventListener('click', () => {
                this.callbacks.onPlaceOrnament(tree.ownerUserId, this.selectedSlotIndex, null);
            });
            actions.appendChild(clearBtn);
        }
        slotPanel.appendChild(actions);
        this.elBody.appendChild(slotPanel);
    }

    private renderLightsTab(tree: RoomChristmasTree): void {
        const unlocked = getUnlockedTreeLights(this.discoveredMoments);
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2 gap-2.5';
        for (const item of LIGHTS_META) {
            const owned = unlocked.has(item.id);
            const active = tree.lightsStyle === item.id;
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = `lt-glyph-tile${active ? ' is-active' : ''}${!owned ? ' is-locked' : ''}`;
            tile.innerHTML = `
                <span class="lt-tile-frame" aria-hidden="true"></span>
                ${!owned ? `<span class="lt-tile-corner is-lock" aria-hidden="true">${UTILITY_ICONS.lock}</span>` : ''}
                <span class="lt-tile-art">
                    <svg class="lt-glyph-svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                        <path d="M8 20 Q24 31 40 20" stroke="#fcf8ee" stroke-width="1.45" stroke-linecap="round" />
                        <circle cx="15" cy="24.5" r="2.6" fill="${item.accent}" />
                        <circle cx="24" cy="26.8" r="2.8" fill="${item.accent}" />
                        <circle cx="33" cy="24.5" r="2.6" fill="${item.accent}" />
                    </svg>
                </span>
                <span class="lt-tile-label">${item.label}</span>
            `;
            tile.addEventListener('click', () => {
                if (!owned) {
                    this.setHint(`${item.label} — ${getLightsUnlockHint(item.id)}`);
                    return;
                }
                this.setHint(null);
                this.callbacks.onSelectLights(tree.ownerUserId, item.id);
            });
            grid.appendChild(tile);
        }
        this.elBody.appendChild(grid);
    }

    private renderTopperTab(tree: RoomChristmasTree): void {
        const unlocked = getUnlockedTreeToppers(this.discoveredMoments);
        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-2 gap-2.5';
        for (const item of TOPPER_META) {
            const owned = unlocked.has(item.id);
            const active = tree.topperId === item.id;
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = `lt-glyph-tile${active ? ' is-active' : ''}${!owned ? ' is-locked' : ''}`;
            tile.innerHTML = `
                <span class="lt-tile-frame" aria-hidden="true"></span>
                ${!owned ? `<span class="lt-tile-corner is-lock" aria-hidden="true">${UTILITY_ICONS.lock}</span>` : ''}
                <span class="lt-tile-art">${item.svg}</span>
                <span class="lt-tile-label">${item.label}</span>
            `;
            tile.addEventListener('click', () => {
                if (!owned) {
                    this.setHint(`${item.label} — ${getTopperUnlockHint(item.id)}`);
                    return;
                }
                this.setHint(null);
                this.callbacks.onSelectTopper(tree.ownerUserId, item.id);
            });
            grid.appendChild(tile);
        }
        this.elBody.appendChild(grid);
    }
}
