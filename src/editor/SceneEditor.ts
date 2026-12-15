import './editor.css';
import * as THREE from 'three';
import {
    CHRISTMAS_TREE_ITEM_ID,
    CLOAK_PALETTES,
    INSTRUMENTS,
    OUTFIT_PALETTES,
    PAPER_BOAT_ITEM_ID,
    SEASONAL_COSMETIC_IDS,
    SHRINE_CATALOG,
    STILL_MIRROR_BLESSING_ID,
    WOODS_FOG_CLEAR_BLESSING_ID,
} from '../assets/palettes/cosmetics';
import {
    DIURNAL_PHASES,
    getDiurnalCyclePosition,
    PHASE_DURATION_SECONDS,
    TIME_CONFIGS,
} from '../assets/palettes/timePalettes';
import { CHRISTMAS_MOMENTS } from '../data/christmasMoments';
import { getAvailableHeadAccessories } from '../entities/wanderer/accessories/HeadAccessory';
import { getAvailableHairStyles } from '../entities/wanderer/hair/HairStyle';
import { HIGH_TIDE_Y } from '../environment/TideSystem';
import type { CustomZoneData } from '../zones/customZone';
import {
    createPlacedProp,
    PREFAB_CATALOG,
    PREFAB_GROUP_ORDER,
    type PlacedPropInstance,
    type PlacedPropSpec,
    type PrefabGroup,
    type PrefabKind,
    type PropTransformOverride,
} from '../zones/placedProps';
import type {
    PlacedMomentSpec,
    PlacedMinnowStreamSpec,
    TerrainTheme,
    ZoneDefinition,
    ZoneId,
    ZoneInstance,
} from '../zones/ZoneTypes';
import {
    EditorHistory,
    type GridCellChange,
    type GridLayer,
    type TrackedPropEntry,
    type TransformSnapshot,
} from './EditorHistory';
import { getQuestTemplates } from '../core/QuestSystem';
import { EditorViewport, type ToolMode } from './EditorViewport';
import { QuestEditorPanel } from './QuestEditorPanel';

export interface SceneEditorDeps {
    readonly scene: THREE.Scene;
    readonly domElement: HTMLElement;
    readonly getCamera: () => THREE.Camera;
    readonly getZone: () => ZoneInstance | null;
    readonly getZones: () => readonly ZoneDefinition[];
    readonly switchZone: (id: ZoneId) => void;
    readonly registerZone: (data: CustomZoneData) => void;
    readonly getSpawnOrigin: () => THREE.Vector3;
    readonly onTerrainPainted?: () => void;
    readonly getWaterWalk?: () => boolean;
    readonly setWaterWalk?: (enabled: boolean) => void;
    readonly getNoClip?: () => boolean;
    readonly setNoClip?: (enabled: boolean) => void;
    readonly getSpeedMultiplier?: () => number;
    readonly setSpeedMultiplier?: (mult: number) => void;
    readonly getResources?: () => { sunmotes: number; starlight: number };
    readonly setResources?: (sunmotes: number, starlight: number) => void;
    readonly resetCooldowns?: () => void;
    readonly getVoicePillPreview?: () => boolean;
    readonly setVoicePillPreview?: (enabled: boolean) => void;
    readonly getHighTide?: () => boolean;
    readonly setHighTide?: (high: boolean) => void;
    readonly getTimeOfDaySeconds?: () => number | null;
    readonly getLiveCycleSeconds?: () => number;
    readonly setTimeOfDaySeconds?: (seconds: number | null) => void;
    readonly getMoonLevel?: () => 1 | 2 | 3 | 4;
    readonly setMoonLevel?: (level: 1 | 2 | 3 | 4) => void;
    readonly isQuestCompleted?: (questId: string) => boolean;
    readonly isSpecialBoatPlayer?: () => boolean;
    readonly replayQuest?: (questId: string) => void;
    readonly onQuestsChanged?: () => void;
    readonly onBeforeSave?: () => void;
    readonly onSaveError?: () => void;
    readonly getUnlockedItems?: () => ReadonlySet<string>;
    readonly setItemUnlocked?: (itemId: string, unlocked: boolean) => void;
    readonly unlockAllItems?: () => void;
    readonly lockAllItems?: () => void;
    readonly onTriggerChristmasMoment?: (momentId: string) => void;
}

type TabId = 'props' | 'terrain' | 'world' | 'moments' | 'quests' | 'dev';

interface DevUnlockGroup {
    readonly title: string;
    readonly items: readonly { readonly id: string; readonly label: string }[];
}

function buildDevUnlockGroups(): readonly DevUnlockGroup[] {
    const seen = new Set<string>();
    const addUnique = (
        target: { readonly id: string; readonly label: string }[],
        id: string,
        label: string,
    ): void => {
        if (seen.has(id)) return;
        seen.add(id);
        target.push({ id, label });
    };

    const shrineAppearanceIds = new Set(
        SHRINE_CATALOG.filter((item) => item.category === 'appearance').map((item) => item.id),
    );
    const isLockableAppearance = (id: string): boolean =>
        shrineAppearanceIds.has(id) || SEASONAL_COSMETIC_IDS.has(id);

    const shrineLabelById = new Map<string, string>();
    for (const item of SHRINE_CATALOG) {
        if (!shrineLabelById.has(item.id)) shrineLabelById.set(item.id, item.label);
    }

    const cloaks: { readonly id: string; readonly label: string }[] = [];
    for (const pal of Object.values(CLOAK_PALETTES)) {
        if (isLockableAppearance(pal.id)) {
            addUnique(cloaks, pal.id, shrineLabelById.get(pal.id) ?? pal.label);
        }
    }

    const outfits: { readonly id: string; readonly label: string }[] = [];
    for (const pal of Object.values(OUTFIT_PALETTES)) {
        if (isLockableAppearance(pal.id)) {
            addUnique(outfits, pal.id, shrineLabelById.get(pal.id) ?? pal.label);
        }
    }

    const hairs: { readonly id: string; readonly label: string }[] = [];
    for (const style of getAvailableHairStyles()) {
        if (isLockableAppearance(style.id)) {
            addUnique(hairs, style.id, shrineLabelById.get(style.id) ?? style.label);
        }
    }

    const headAccessories: { readonly id: string; readonly label: string }[] = [];
    for (const acc of getAvailableHeadAccessories()) {
        if (isLockableAppearance(acc.id)) {
            addUnique(headAccessories, acc.id, acc.label);
        }
    }

    const instrumentsAndProps: { readonly id: string; readonly label: string }[] = [];
    for (const inst of Object.values(INSTRUMENTS)) {
        addUnique(instrumentsAndProps, inst.id, inst.label);
    }
    const consumableBlessingIds = new Set<string>([
        WOODS_FOG_CLEAR_BLESSING_ID,
        STILL_MIRROR_BLESSING_ID,
        PAPER_BOAT_ITEM_ID,
    ]);
    for (const item of SHRINE_CATALOG) {
        if (item.category === 'appearance' || consumableBlessingIds.has(item.id)) continue;
        addUnique(instrumentsAndProps, item.id, item.label);
    }
    addUnique(instrumentsAndProps, CHRISTMAS_TREE_ITEM_ID, 'Placeable Christmas Tree');

    for (const id of SEASONAL_COSMETIC_IDS) {
        addUnique(instrumentsAndProps, id, shrineLabelById.get(id) ?? id);
    }

    return [
        { title: 'Cloaks', items: cloaks },
        { title: 'Inner Outfits', items: outfits },
        { title: 'Hairs', items: hairs },
        { title: 'Head Accessories', items: headAccessories },
        { title: 'Instruments & Props', items: instrumentsAndProps },
    ].filter((g) => g.items.length > 0);
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

function parseMoonVisValue(v: string): { min?: number; max?: number } {
    if (v.startsWith('min:')) return { min: Number(v.slice(4)) };
    if (v.startsWith('eq:')) {
        const n = Number(v.slice(3));
        return { min: n, max: n };
    }
    return {};
}

function formatMoonVisValue(min?: number, max?: number): string {
    if (min !== undefined && max !== undefined && min === max) return `eq:${min}`;
    if (min !== undefined && max === undefined) return `min:${min}`;
    return '';
}
const tmpYawEuler = new THREE.Euler(0, 0, 0, 'YXZ');

function getObjectYaw(obj: THREE.Object3D): number {
    return r2(tmpYawEuler.setFromQuaternion(obj.quaternion, 'YXZ').y);
}

function serializeRotation(obj: THREE.Object3D): readonly [number, number, number] | undefined {
    const rx = r3(obj.rotation.x);
    const ry = r3(obj.rotation.y);
    const rz = r3(obj.rotation.z);
    return Math.abs(rx) > 0.002 || Math.abs(ry) > 0.002 || Math.abs(rz) > 0.002
        ? [rx, ry, rz]
        : undefined;
}

const ICON_CLOSE =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
const ICON_UNDO =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
const ICON_REDO =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>';

export function serializePlacedProp(
    entry: Pick<TrackedPropEntry, 'kind' | 'variant' | 'object'>,
): PlacedPropSpec {
    const p = entry.object.position;
    const rotation = serializeRotation(entry.object);
    const scale = r2(entry.object.scale.x);
    const boatMsg =
        typeof entry.object.userData.boatMessage === 'string'
            ? entry.object.userData.boatMessage.trim()
            : '';
    const specialOnly = Boolean(entry.object.userData.specialBoatOnly);
    const visibleMinMoon =
        typeof entry.object.userData.visibleMinMoon === 'number'
            ? entry.object.userData.visibleMinMoon
            : undefined;
    const visibleMaxMoon =
        typeof entry.object.userData.visibleMaxMoon === 'number'
            ? entry.object.userData.visibleMaxMoon
            : undefined;
    const visibleAfterQuest =
        typeof entry.object.userData.visibleAfterQuest === 'string' &&
        entry.object.userData.visibleAfterQuest.trim()
            ? entry.object.userData.visibleAfterQuest.trim()
            : undefined;
    return {
        type: entry.kind as PrefabKind,
        ...(entry.variant ? { variant: entry.variant } : {}),
        x: r2(p.x),
        y: r2(p.y),
        z: r2(p.z),
        ...(rotation ? { rotation } : {}),
        ...(Math.abs(scale - 1) > 0.005 ? { scale } : {}),
        ...(boatMsg ? { message: boatMsg } : {}),
        ...(specialOnly ? { specialOnly: true } : {}),
        ...(visibleMinMoon !== undefined ? { visibleMinMoon } : {}),
        ...(visibleMaxMoon !== undefined ? { visibleMaxMoon } : {}),
        ...(visibleAfterQuest ? { visibleAfterQuest } : {}),
    };
}

export function serializeOverride(object: THREE.Object3D): PropTransformOverride {
    const p = object.position;
    const rotation = serializeRotation(object);
    const scale = r2(object.scale.x);
    return {
        x: r2(p.x),
        y: r2(p.y),
        z: r2(p.z),
        ...(rotation ? { rotation } : {}),
        ...(Math.abs(scale - 1) > 0.005 ? { scale } : {}),
    };
}

export class SceneEditor {
    private readonly deps: SceneEditorDeps;
    private readonly viewport: EditorViewport;
    private readonly history = new EditorHistory();
    private readonly tracked = new Map<THREE.Object3D, TrackedPropEntry>();

    private readonly panel: HTMLElement;
    private readonly dirtyDot: HTMLSpanElement;
    private readonly tabButtons = new Map<TabId, HTMLButtonElement>();
    private readonly tabPanes = new Map<TabId, HTMLDivElement>();
    private readonly toolButtons = new Map<ToolMode, HTMLButtonElement>();

    private readonly kindSelect: HTMLSelectElement;
    private readonly variantSelect: HTMLSelectElement;
    private readonly snapInput: HTMLInputElement;
    private readonly propReadout: HTMLPreElement;
    private readonly propDeleteBtn: HTMLButtonElement;
    private readonly boatMsgCard: HTMLDivElement;
    private readonly boatMsgInput: HTMLTextAreaElement;
    private readonly boatSpecialInput: HTMLInputElement;
    private readonly propVisCard: HTMLDivElement;
    private readonly propVisMoonSelect: HTMLSelectElement;
    private readonly propVisQuestSelect: HTMLSelectElement;
    private readonly propVisStatus: HTMLDivElement;
    private readonly moonLevelButtons = new Map<1 | 2 | 3 | 4, HTMLButtonElement>();

    private readonly terrainEraseInput: HTMLInputElement;
    private readonly fogThicknessInput: HTMLInputElement;
    private readonly fogThicknessVal: HTMLSpanElement;
    private readonly worldEraseInput: HTMLInputElement;
    private readonly waterWalkInput: HTMLInputElement;
    private readonly noClipInput: HTMLInputElement;
    private readonly speedInput: HTMLInputElement;
    private readonly speedVal: HTMLSpanElement;
    private readonly sunmoteInput: HTMLInputElement;
    private readonly starlightInput: HTMLInputElement;
    private readonly highTideInput: HTMLInputElement;
    private readonly timeSliderInput: HTMLInputElement;
    private readonly timeSliderVal: HTMLSpanElement;
    private readonly timePresetButtons = new Map<'live' | number, HTMLButtonElement>();
    private readonly zoneSelect: HTMLSelectElement;
    private readonly newZoneCard: HTMLDivElement;
    private readonly exitZoneSelect: HTMLSelectElement;
    private readonly resourceKindSelect: HTMLSelectElement;
    private readonly spawnToggleBtn: HTMLButtonElement;
    private readonly spawnFromCard: HTMLDivElement;
    private readonly spawnFromSelect: HTMLSelectElement;
    private readonly spawnReadout: HTMLPreElement;

    private readonly momentList: HTMLDivElement;
    private readonly momentForm: HTMLDivElement;
    private readonly questEditor: QuestEditorPanel;
    private readonly questReplaySelect: HTMLSelectElement;
    private readonly momentTitleInput: HTMLInputElement;
    private readonly momentPoemInput: HTMLTextAreaElement;
    private readonly momentHintInput: HTMLInputElement;
    private readonly momentRadiusInput: HTMLInputElement;
    private readonly momentRadiusVal: HTMLSpanElement;
    private readonly devItemCheckboxes = new Map<string, HTMLInputElement>();
    private readonly devUnlockCountEl: HTMLSpanElement;

    private readonly undoBtn: HTMLButtonElement;
    private readonly redoBtn: HTMLButtonElement;
    private readonly saveBtn: HTMLButtonElement;

    private active = false;
    private activeTab: TabId = 'props';
    private tool: ToolMode = 'select';
    private showSpawns = false;
    private brushRadius = 2.6;
    private readonly brushRadiusBindings: { input: HTMLInputElement; val: HTMLSpanElement }[] = [];
    private brushStrength = 0.25;
    private minnowStreamWidth = 1.85;
    private minnowStreamSpeed = 0.045;
    private activeMinnowPoints: [number, number][] | null = null;
    private minnowBeforeSnapshot: PlacedMinnowStreamSpec[] | null = null;
    private selected: THREE.Object3D | null = null;
    private spawnCounter = 1000;
    private dragStart: TransformSnapshot | null = null;
    private downPos: { x: number; y: number } | null = null;
    private painting = false;
    private flattenTargetY = 0;
    private strokeBefore: Map<number, number> | null = null;
    private strokeExtraBuffers: { readonly buffer: Float32Array; readonly before: Map<number, number> }[] = [];
    private strokeLayer: GridLayer | null = null;

    constructor(deps: SceneEditorDeps) {
        this.deps = deps;
        this.viewport = new EditorViewport(deps.scene, deps.domElement, deps.getCamera);

        this.viewport.controls.addEventListener('dragging-changed', (e) => {
            if (this.active) this.viewport.orbit.enabled = !(e as { value: boolean }).value;
        });
        this.viewport.controls.addEventListener('objectChange', this.onObjectChange);
        this.viewport.controls.addEventListener('mouseDown', this.onDragStart);
        this.viewport.controls.addEventListener('mouseUp', this.onDragEnd);

        this.panel = document.createElement('aside');
        this.panel.className = 'lt-editor';
        this.panel.setAttribute('aria-label', 'Scene Editor');

        // Header
        const header = this.el('div', 'lt-editor-header');
        const title = this.el('div', 'lt-editor-title');
        this.dirtyDot = this.el('span', 'lt-dirty-dot');
        title.append(document.createTextNode('Scene Editor'), this.dirtyDot);
        const closeBtn = this.btn('', 'lt-btn lt-btn-icon', () => this.setActive(false));
        closeBtn.innerHTML = ICON_CLOSE;
        closeBtn.setAttribute('aria-label', 'Close Scene Editor');
        header.append(title, closeBtn);
        this.panel.appendChild(header);

        // Segmented Tabs
        const tabs = this.el('div', 'lt-tabs');
        tabs.setAttribute('role', 'tablist');
        for (const [id, label] of [
            ['props', 'Props'],
            ['terrain', 'Terrain'],
            ['world', 'World'],
            ['moments', 'Moments'],
            ['quests', 'Quests'],
            ['dev', 'Testing'],
        ] as const) {
            const b = this.btn(label, 'lt-tab', () => this.setTab(id));
            b.setAttribute('role', 'tab');
            this.tabButtons.set(id, b);
            tabs.appendChild(b);
        }
        this.panel.appendChild(tabs);

        const body = this.el('div', 'lt-editor-body');

        // ---- Tab 1: Props ----
        const propsPane = this.el('div', 'lt-pane');
        const spawnSec = this.section('Place Asset');
        const spawnRow = this.el('div', 'lt-row');
        this.kindSelect = this.selectEl();
        const groupedPrefabs = new Map<PrefabGroup, Array<[PrefabKind, string]>>();
        for (const group of PREFAB_GROUP_ORDER) groupedPrefabs.set(group, []);
        for (const [kind, def] of Object.entries(PREFAB_CATALOG) as Array<
            [PrefabKind, (typeof PREFAB_CATALOG)[PrefabKind]]
        >) {
            if (def.hidden) continue;
            groupedPrefabs.get(def.group)?.push([kind, def.label]);
        }
        for (const group of PREFAB_GROUP_ORDER) {
            const entries = groupedPrefabs.get(group);
            if (!entries || entries.length === 0) continue;
            entries.sort((a, b) => a[1].localeCompare(b[1]));
            const optgroup = document.createElement('optgroup');
            optgroup.label = group;
            for (const [kind, label] of entries) {
                optgroup.appendChild(new Option(label, kind));
            }
            this.kindSelect.appendChild(optgroup);
        }
        this.kindSelect.addEventListener('change', () => this.syncVariantOptions());
        spawnRow.append(
            this.kindSelect,
            this.btn('+ Spawn', 'lt-btn lt-btn-primary', () =>
                this.spawnPrefab(this.kindSelect.value as PrefabKind, this.variantSelect.value || undefined),
            ),
        );
        this.variantSelect = this.selectEl();
        spawnSec.append(spawnRow, this.variantSelect);

        const xformSec = this.section('Transform');
        const modeGrid = this.el('div', 'lt-grid-3');
        modeGrid.append(
            this.btn('Move (G)', 'lt-btn', () => this.viewport.controls.setMode('translate')),
            this.btn('Rot (R)', 'lt-btn', () => this.viewport.controls.setMode('rotate')),
            this.btn('Scale (S)', 'lt-btn', () => this.viewport.controls.setMode('scale')),
        );
        const snapCheck = this.checkbox('Snap Y to terrain', true);
        this.snapInput = snapCheck.input;
        xformSec.append(modeGrid, snapCheck.label);

        const selCard = this.el('div', 'lt-card');
        this.propReadout = this.el('pre', 'lt-readout');
        this.propDeleteBtn = this.btn('Delete Selected', 'lt-btn lt-btn-danger', () => this.deleteSelected());
        this.propDeleteBtn.style.display = 'none';

        this.boatMsgCard = this.el('div', 'lt-card');
        this.boatMsgCard.style.display = 'none';
        this.boatMsgInput = this.el('textarea', 'lt-textarea');
        this.boatMsgInput.placeholder = 'Paper boat message...';
        this.boatMsgInput.maxLength = 400;
        this.boatMsgInput.rows = 3;
        this.boatMsgInput.addEventListener('input', () => {
            if (!this.selected) return;
            this.selected.userData.boatMessage = this.boatMsgInput.value;
            const entry = this.tracked.get(this.selected);
            if (entry) entry.dirty = true;
            this.setDirty(true);
        });
        const specialCheck = this.checkbox('Special quest emails only', false);
        this.boatSpecialInput = specialCheck.input;
        this.boatSpecialInput.addEventListener('change', () => {
            if (!this.selected) return;
            this.selected.userData.specialBoatOnly = this.boatSpecialInput.checked;
            const entry = this.tracked.get(this.selected);
            if (entry) entry.dirty = true;
            this.setDirty(true);
        });
        this.boatMsgCard.append(
            this.textEl('span', 'lt-label', 'Paper Boat Note'),
            this.boatMsgInput,
            specialCheck.label,
        );

        this.propVisCard = this.el('div', 'lt-card');
        this.propVisMoonSelect = this.makeMoonVisSelect();
        this.propVisQuestSelect = this.selectEl();
        this.propVisMoonSelect.disabled = true;
        this.propVisQuestSelect.disabled = true;
        const applyPropVis = (): void => {
            if (!this.selected) return;
            const { min, max } = parseMoonVisValue(this.propVisMoonSelect.value);
            const afterQuest = this.propVisQuestSelect.value || undefined;
            const streamId = this.selected.userData.minnowStreamId as string | undefined;
            if (streamId) {
                const terrain = this.deps.getZone()?.terrain;
                const idx = terrain?.minnowStreams.findIndex((s) => s.id === streamId) ?? -1;
                if (terrain && idx >= 0) {
                    const cur = terrain.minnowStreams[idx]!;
                    terrain.minnowStreams[idx] = {
                        id: cur.id,
                        waypoints: cur.waypoints,
                        streamWidth: cur.streamWidth,
                        speed: cur.speed,
                        ...(min !== undefined ? { visibleMinMoon: min } : {}),
                        ...(max !== undefined ? { visibleMaxMoon: max } : {}),
                        ...(afterQuest ? { visibleAfterQuest: afterQuest } : {}),
                    };
                    terrain.syncMinnowStreams();
                    const rebuilt = this.deps
                        .getZone()
                        ?.root.children.find((c) => c.userData.minnowStreamId === streamId);
                    if (rebuilt) this.select(rebuilt);
                    this.setDirty(true);
                    this.updatePropVisStatus();
                }
                return;
            }
            if (min !== undefined) this.selected.userData.visibleMinMoon = min;
            else delete this.selected.userData.visibleMinMoon;
            if (max !== undefined) this.selected.userData.visibleMaxMoon = max;
            else delete this.selected.userData.visibleMaxMoon;
            if (afterQuest) {
                this.selected.userData.visibleAfterQuest = afterQuest;
            } else {
                delete this.selected.userData.visibleAfterQuest;
            }
            const entry = this.tracked.get(this.selected);
            if (entry) entry.dirty = true;
            this.setDirty(true);
            this.updatePropVisStatus();
        };
        this.propVisMoonSelect.addEventListener('change', applyPropVis);
        this.propVisQuestSelect.addEventListener('change', applyPropVis);
        const visMoonRow = this.el('div', 'lt-row');
        visMoonRow.append(this.textEl('span', 'lt-hint', 'Moon Lv:'), this.propVisMoonSelect);
        const visQuestRow = this.el('div', 'lt-row');
        visQuestRow.append(this.textEl('span', 'lt-hint', 'After Quest:'), this.propVisQuestSelect);
        this.propVisStatus = this.textEl('div', 'lt-hint', 'Select a placed prop or current');
        this.propVisCard.append(
            this.textEl('span', 'lt-label', 'Visibility Condition'),
            visMoonRow,
            visQuestRow,
            this.propVisStatus,
        );

        selCard.append(this.propReadout, this.boatMsgCard, this.propVisCard, this.propDeleteBtn);

        propsPane.append(spawnSec, xformSec, selCard);
        this.tabPanes.set('props', propsPane);

        // ---- Tab 2: Terrain ----
        const terrainPane = this.el('div', 'lt-pane');
        const sculptSec = this.section('Sculpt Height');
        const sculptGrid = this.el('div', 'lt-grid-3');
        for (const [mode, label] of [
            ['raise', 'Raise'],
            ['lower', 'Lower'],
            ['flatten', 'Flatten'],
        ] as const) {
            const b = this.btn(label, 'lt-btn', () => this.setTool(mode));
            this.toolButtons.set(mode, b);
            sculptGrid.appendChild(b);
        }
        sculptSec.appendChild(sculptGrid);

        const paintSec = this.section('Surface & Foliage');
        const texGrid = this.el('div', 'lt-grid-2');
        for (const [mode, label] of [
            ['grassTex', 'Grass'],
            ['sandTex', 'Sand'],
            ['saltTex', 'Salt Flat'],
            ['saltSandTex', 'Salt Sand'],
            ['valleyMossTex', 'Valley Moss'],
            ['valleyClayTex', 'Warm Clay'],
            ['paddyStoneTex', 'River-Stone'],
            ['lakebedTealTex', 'Lakebed Teal'],
        ] as const) {
            const b = this.btn(label, 'lt-btn', () => this.setTool(mode));
            this.toolButtons.set(mode, b);
            texGrid.appendChild(b);
        }
        const paintGrid = this.el('div', 'lt-grid-2');
        paintGrid.style.marginTop = '6px';
        for (const [mode, label] of [
            ['grass3d', '3D Grass'],
            ['fog', 'Fog'],
        ] as const) {
            const b = this.btn(label, 'lt-btn', () => this.setTool(mode));
            this.toolButtons.set(mode, b);
            paintGrid.appendChild(b);
        }
        const tErase = this.checkbox('Erase Brush (Texture / 3D Grass / Fog)', false);
        this.terrainEraseInput = tErase.input;
        this.terrainEraseInput.addEventListener('change', () => {
            if (
                this.terrainEraseInput.checked &&
                this.tool !== 'grassTex' &&
                this.tool !== 'sandTex' &&
                this.tool !== 'saltTex' &&
                this.tool !== 'saltSandTex' &&
                this.tool !== 'valleyMossTex' &&
                this.tool !== 'valleyClayTex' &&
                this.tool !== 'paddyStoneTex' &&
                this.tool !== 'lakebedTealTex' &&
                this.tool !== 'grass3d' &&
                this.tool !== 'fog'
            ) {
                this.setTool('saltTex');
            }
        });
        paintSec.append(texGrid, paintGrid, tErase.label);

        const fogRow = this.el('div', 'lt-slider-row');
        const fogTop = this.el('div', 'lt-slider-top');
        this.fogThicknessVal = this.textEl('span', '', '0%');
        fogTop.append(this.textEl('span', '', 'Fog Thickness'), this.fogThicknessVal);
        this.fogThicknessInput = document.createElement('input');
        this.fogThicknessInput.type = 'range';
        this.fogThicknessInput.min = '0';
        this.fogThicknessInput.max = '1';
        this.fogThicknessInput.step = '0.05';
        this.fogThicknessInput.value = '0';
        this.fogThicknessInput.className = 'lt-range';
        this.fogThicknessInput.addEventListener('input', () => {
            const v = Number(this.fogThicknessInput.value);
            this.fogThicknessVal.textContent = `${Math.round(v * 100)}%`;
            const terrain = this.deps.getZone()?.terrain;
            if (terrain) {
                terrain.setFogThickness(v);
                this.setDirty(true);
            }
        });
        fogRow.append(fogTop, this.fogThicknessInput);
        const clearFogBtn = this.btn('Clear All Fog', 'lt-btn', () => this.clearZoneFog());
        clearFogBtn.style.marginTop = '6px';
        paintSec.append(fogRow, clearFogBtn);

        const brushCard = this.el('div', 'lt-card');
        brushCard.append(
            this.brushSizeSlider(),
            this.slider('Power', 0.05, 0.8, 0.05, this.brushStrength, (v) => (this.brushStrength = v)),
            this.textEl('div', 'lt-hint', 'L-drag paint • R-drag pan • Mid orbit • Esc select'),
        );
        terrainPane.append(sculptSec, paintSec, brushCard);
        this.tabPanes.set('terrain', terrainPane);

        // ---- Tab 3: World ----
        const worldPane = this.el('div', 'lt-pane');
        const zoneSec = this.section('Active Zone');
        const zoneRow = this.el('div', 'lt-row');
        this.zoneSelect = this.selectEl();
        this.zoneSelect.addEventListener('change', () => {
            const id = this.zoneSelect.value;
            if (id && id !== this.deps.getZone()?.id) this.deps.switchZone(id);
        });
        zoneRow.append(
            this.zoneSelect,
            this.btn('+ New', 'lt-btn', () => {
                this.newZoneCard.style.display = this.newZoneCard.style.display === 'none' ? 'flex' : 'none';
            }),
        );
        this.newZoneCard = this.el('div', 'lt-card');
        this.newZoneCard.style.display = 'none';
        const nameInput = this.el('input', 'lt-input');
        nameInput.placeholder = 'Zone name (e.g. Sunlit Cove)';
        const themeSel = this.selectEl();
        themeSel.add(new Option('Sand Land', 'sand'));
        themeSel.add(new Option('Meadow Land', 'meadow'));
        themeSel.add(new Option('Sea Shallows', 'shallows'));
        themeSel.add(new Option('Glass Salt-Flats', 'saltflats'));
        themeSel.add(new Option('Sunken Valley', 'valley'));
        const createRow = this.el('div', 'lt-row');
        createRow.append(
            themeSel,
            this.btn('Create', 'lt-btn lt-btn-primary', () => {
                void this.createZone(nameInput.value, themeSel.value as TerrainTheme, nameInput);
            }),
        );
        this.newZoneCard.append(nameInput, createRow);
        zoneSec.append(zoneRow, this.newZoneCard);

        const regionSec = this.section('Boundaries & Brushes');
        const regionGrid = this.el('div', 'lt-grid-2');
        for (const [mode, label] of [
            ['exit', 'Exit Brush'],
            ['block', 'Wall Brush'],
            ['resource', 'Resource Brush'],
            ['minnowStream', 'Minnow Current'],
        ] as const) {
            const b = this.btn(label, 'lt-btn', () => this.setTool(mode));
            this.toolButtons.set(mode, b);
            regionGrid.appendChild(b);
        }
        const exitRow = this.el('div', 'lt-row');
        this.exitZoneSelect = this.selectEl();
        exitRow.append(this.textEl('span', 'lt-hint', 'Exit to:'), this.exitZoneSelect);
        const resRow = this.el('div', 'lt-row');
        this.resourceKindSelect = this.selectEl();
        this.resourceKindSelect.add(new Option('Sunmotes', '1'));
        this.resourceKindSelect.add(new Option('Starlight', '2'));
        this.resourceKindSelect.add(new Option('Both', '3'));
        resRow.append(this.textEl('span', 'lt-hint', 'Resource:'), this.resourceKindSelect);
        const wErase = this.checkbox('Erase Brush', false);
        this.worldEraseInput = wErase.input;
        const minnowWidthSlider = this.slider(
            'Stream Width',
            0.8,
            4.0,
            0.2,
            this.minnowStreamWidth,
            (v) => (this.minnowStreamWidth = v),
        );
        const minnowSpeedSlider = this.slider(
            'Stream Speed',
            0.015,
            0.12,
            0.005,
            this.minnowStreamSpeed,
            (v) => (this.minnowStreamSpeed = v),
        );
        regionSec.append(
            regionGrid,
            exitRow,
            resRow,
            minnowWidthSlider,
            minnowSpeedSlider,
            wErase.label,
            this.brushSizeSlider(),
        );

        const spSec = this.section('Spawn Points');
        const spBtnRow = this.el('div', 'lt-grid-2');
        this.spawnToggleBtn = this.btn('Spawn Brush', 'lt-btn', () => {
            this.showSpawns = !this.showSpawns;
            if (this.showSpawns) this.setTool('select');
            else this.syncOverlayVisibility();
        });
        spBtnRow.append(
            this.spawnToggleBtn,
            this.btn('+ Entry Spawn', 'lt-btn', () => this.addEntrySpawn()),
        );
        spSec.append(spBtnRow);
        this.spawnFromCard = this.el('div', 'lt-card');
        this.spawnFromCard.style.display = 'none';
        const spFromRow = this.el('div', 'lt-row');
        this.spawnFromSelect = this.selectEl();
        this.spawnFromSelect.addEventListener('change', () => this.reassignSelectedSpawn());
        spFromRow.append(this.textEl('span', 'lt-hint', 'Arriving from:'), this.spawnFromSelect);
        this.spawnReadout = this.el('pre', 'lt-readout');
        const delSpawnBtn = this.btn('Delete Spawn', 'lt-btn lt-btn-danger', () => this.deleteSelected());
        this.spawnFromCard.append(spFromRow, this.spawnReadout, delSpawnBtn);
        spSec.append(this.spawnFromCard);

        const previewSec = this.section('Preview State');
        const walkRow = this.checkbox('Walk on Water', Boolean(this.deps.getWaterWalk?.()));
        this.waterWalkInput = walkRow.input;
        this.waterWalkInput.addEventListener('change', () => {
            this.deps.setWaterWalk?.(this.waterWalkInput.checked);
        });
        const noClipRow = this.checkbox('Walk Through Walls', Boolean(this.deps.getNoClip?.()));
        this.noClipInput = noClipRow.input;
        this.noClipInput.addEventListener('change', () => {
            this.deps.setNoClip?.(this.noClipInput.checked);
        });
        const tideRow = this.checkbox('High Tide (off = Low Tide)', this.deps.getHighTide?.() ?? true);
        this.highTideInput = tideRow.input;
        this.highTideInput.addEventListener('change', () => {
            this.deps.setHighTide?.(this.highTideInput.checked);
        });

        const initSpeed = this.deps.getSpeedMultiplier?.() ?? 1;
        const speedRow = this.slider('Speed', 1, 4, 0.5, initSpeed, (v) => {
            this.speedVal.textContent = `${v.toFixed(1)}x`;
            this.deps.setSpeedMultiplier?.(v);
        });
        this.speedInput = speedRow.querySelector('input')!;
        this.speedVal = speedRow.querySelector<HTMLSpanElement>('.lt-slider-val')!;
        this.speedVal.textContent = `${initSpeed.toFixed(1)}x`;

        const resCard = this.el('div', 'lt-card');
        resCard.append(this.textEl('span', 'lt-label', 'Resources'));
        const initRes = this.deps.getResources?.() ?? { sunmotes: 0, starlight: 0 };
        const makeResRow = (label: string, initial: number): { row: HTMLDivElement; input: HTMLInputElement } => {
            const row = this.el('div', 'lt-row');
            const name = this.textEl('span', 'lt-slider-name', label);
            name.style.width = '58px';
            const input = this.el('input', 'lt-input');
            input.type = 'number';
            input.min = '0';
            input.step = '1';
            input.value = String(initial);
            input.style.flex = '1';
            const apply = (): void => {
                const s = Math.max(0, Math.floor(Number(this.sunmoteInput.value) || 0));
                const st = Math.max(0, Math.floor(Number(this.starlightInput.value) || 0));
                this.deps.setResources?.(s, st);
            };
            input.addEventListener('change', apply);
            const plusBtn = this.btn('+10', 'lt-btn', () => {
                input.value = String(Math.max(0, Math.floor(Number(input.value) || 0)) + 10);
                apply();
            });
            row.append(name, input, plusBtn);
            return { row, input };
        };
        const sunRow = makeResRow('Sunmotes', initRes.sunmotes);
        this.sunmoteInput = sunRow.input;
        const starRow = makeResRow('Starlight', initRes.starlight);
        this.starlightInput = starRow.input;
        resCard.append(sunRow.row, starRow.row);

        const moonCard = this.el('div', 'lt-card');
        moonCard.append(this.textEl('span', 'lt-label', 'Moon Level'));
        const moonGrid = this.el('div', 'lt-grid-3');
        for (const lv of [1, 2, 3, 4] as const) {
            const b = this.btn(`Lv ${lv}`, 'lt-btn', () => {
                this.deps.setMoonLevel?.(lv);
                this.syncMoonLevelUi();
            });
            this.moonLevelButtons.set(lv, b);
            moonGrid.appendChild(b);
        }
        moonCard.append(moonGrid);

        const questReplayCard = this.el('div', 'lt-card');
        questReplayCard.append(this.textEl('span', 'lt-label', 'Replay Quest'));
        const questReplayRow = this.el('div', 'lt-row');
        this.questReplaySelect = this.selectEl();
        this.syncReplayQuestOptions();
        questReplayRow.append(
            this.questReplaySelect,
            this.btn('Replay', 'lt-btn lt-btn-primary', () => {
                this.deps.replayQuest?.(this.questReplaySelect.value);
                this.syncMoonLevelUi();
            }),
        );
        questReplayCard.append(questReplayRow);

        const resetCooldownBtn = this.btn('Reset Moon Cooldowns', 'lt-btn', () => {
            this.deps.resetCooldowns?.();
        });

        const cycleTotal = PHASE_DURATION_SECONDS * DIURNAL_PHASES.length;
        const timeCard = this.el('div', 'lt-card');
        const timeHeader = this.el('div', 'lt-row');
        timeHeader.style.justifyContent = 'space-between';
        this.timeSliderVal = this.textEl('span', 'lt-hint', 'Live');
        timeHeader.append(this.textEl('span', 'lt-label', 'Time of Day'), this.timeSliderVal);

        this.timeSliderInput = document.createElement('input');
        this.timeSliderInput.type = 'range';
        this.timeSliderInput.min = '0';
        this.timeSliderInput.max = String(cycleTotal);
        this.timeSliderInput.step = '2';
        this.timeSliderInput.value = '0';
        this.timeSliderInput.className = 'lt-range';
        this.timeSliderInput.addEventListener('input', () => {
            const sec = Number(this.timeSliderInput.value);
            this.deps.setTimeOfDaySeconds?.(sec);
            this.syncTimeOfDayUi();
        });
        const timeSliderRow = this.el('div', 'lt-slider-row');
        timeSliderRow.append(this.timeSliderInput);

        const timePresets = this.el('div', 'lt-time-grid');
        const liveBtn = this.btn('Live', 'lt-btn', () => {
            this.deps.setTimeOfDaySeconds?.(null);
            this.syncTimeOfDayUi();
        });
        this.timePresetButtons.set('live', liveBtn);
        timePresets.append(liveBtn);
        DIURNAL_PHASES.forEach((phase, idx) => {
            const startSec = idx * PHASE_DURATION_SECONDS;
            const shortLabel =
                phase === 'morning'
                    ? 'Morn'
                    : phase === 'golden'
                      ? 'Gold'
                      : phase === 'dusk'
                        ? 'Dusk'
                        : 'Night';
            const b = this.btn(shortLabel, 'lt-btn', () => {
                this.deps.setTimeOfDaySeconds?.(startSec);
                this.syncTimeOfDayUi();
            });
            b.title = `Jump to ${TIME_CONFIGS[phase].label}`;
            this.timePresetButtons.set(startSec, b);
            timePresets.append(b);
        });
        timeCard.append(timeHeader, timeSliderRow, timePresets);
        const previewVoiceRow = this.checkbox('Preview Voice Chat Pill', Boolean(this.deps.getVoicePillPreview?.()));
        previewVoiceRow.input.addEventListener('change', () => {
            this.deps.setVoicePillPreview?.(previewVoiceRow.input.checked);
        });
        previewSec.append(walkRow.label, noClipRow.label, tideRow.label, speedRow, resCard, moonCard, questReplayCard, resetCooldownBtn, previewVoiceRow.label, timeCard);

        worldPane.append(zoneSec, previewSec, regionSec, spSec);
        this.tabPanes.set('world', worldPane);

        // ---- Tab 4: Moments ----
        const momentsPane = this.el('div', 'lt-pane');
        const mHeader = this.el('div', 'lt-row');
        mHeader.style.justifyContent = 'space-between';
        mHeader.append(
            this.textEl('span', 'lt-label', 'Zone Moments'),
            this.btn('+ Add Moment', 'lt-btn lt-btn-primary', () => this.addMoment()),
        );
        this.momentList = this.el('div', 'lt-section');

        this.momentForm = this.el('div', 'lt-card');
        this.momentForm.style.display = 'none';
        this.momentTitleInput = this.el('input', 'lt-input');
        this.momentTitleInput.placeholder = 'Title';
        this.momentPoemInput = this.el('textarea', 'lt-textarea');
        this.momentPoemInput.placeholder = 'Journal poem...';
        this.momentHintInput = this.el('input', 'lt-input');
        this.momentHintInput.placeholder = 'Discovery hint';
        const mRadRow = this.el('label', 'lt-slider-row');
        this.momentRadiusInput = document.createElement('input');
        this.momentRadiusInput.type = 'range';
        this.momentRadiusInput.min = '0.8';
        this.momentRadiusInput.max = '6';
        this.momentRadiusInput.step = '0.2';
        this.momentRadiusVal = this.el('span', 'lt-slider-val');
        mRadRow.append(this.textEl('span', 'lt-slider-name', 'Radius'), this.momentRadiusInput, this.momentRadiusVal);
        const applyMomentEdit = (): void => this.updateSelectedMoment();
        this.momentTitleInput.addEventListener('input', applyMomentEdit);
        this.momentPoemInput.addEventListener('input', applyMomentEdit);
        this.momentHintInput.addEventListener('input', applyMomentEdit);
        this.momentRadiusInput.addEventListener('input', applyMomentEdit);

        this.momentForm.append(
            this.momentTitleInput,
            this.momentPoemInput,
            this.momentHintInput,
            mRadRow,
            this.btn('Delete Moment', 'lt-btn lt-btn-danger', () => this.deleteSelected()),
        );
        momentsPane.append(mHeader, this.momentList, this.momentForm);
        this.tabPanes.set('moments', momentsPane);

        // ---- Tab 5: Quests ----
        this.questEditor = new QuestEditorPanel({
            getZones: () => this.deps.getZones(),
            getActiveZoneId: () => this.deps.getZone()?.id ?? null,
            isPickingTarget: () => this.tool === 'questTarget',
            setPickingTarget: (picking) => this.setTool(picking ? 'questTarget' : 'select'),
            syncMarker: (pos) =>
                this.viewport.syncQuestMarker(pos, this.active && this.activeTab === 'quests'),
            onBeforeSave: () => this.deps.onBeforeSave?.(),
            onQuestsChanged: () => {
                this.setDirty(true);
                this.syncReplayQuestOptions();
                this.deps.onQuestsChanged?.();
            },
        });
        this.tabPanes.set('quests', this.questEditor.root);

        // ---- Tab 6: Dev Testing ----
        const devPane = this.el('div', 'lt-pane');

        const unlockSec = this.el('div', 'lt-section');
        const unlockHeader = this.el('div', 'lt-row');
        unlockHeader.style.justifyContent = 'space-between';
        this.devUnlockCountEl = this.textEl('span', 'lt-hint', '0/0');
        unlockHeader.append(this.textEl('span', 'lt-label', 'Item Unlocks'), this.devUnlockCountEl);

        const unlockActionRow = this.el('div', 'lt-grid-2');
        unlockActionRow.append(
            this.btn('Unlock All', 'lt-btn lt-btn-primary', () => {
                this.deps.unlockAllItems?.();
                this.syncDevItemCheckboxes();
            }),
            this.btn('Lock All', 'lt-btn lt-btn-danger', () => {
                this.deps.lockAllItems?.();
                this.syncDevItemCheckboxes();
            }),
        );

        const unlockCard = this.el('div', 'lt-card lt-dev-unlock-card');
        for (const group of buildDevUnlockGroups()) {
            const groupWrap = this.el('div', 'lt-dev-group');
            groupWrap.appendChild(this.textEl('div', 'lt-dev-group-title', group.title));
            const list = this.el('div', 'lt-dev-check-list');
            for (const item of group.items) {
                const row = this.checkbox(item.label, false);
                row.label.classList.add('lt-dev-check');
                row.input.addEventListener('change', () => {
                    this.deps.setItemUnlocked?.(item.id, row.input.checked);
                    this.syncDevItemCheckboxes();
                });
                this.devItemCheckboxes.set(item.id, row.input);
                list.appendChild(row.label);
            }
            groupWrap.appendChild(list);
            unlockCard.appendChild(groupWrap);
        }
        unlockSec.append(unlockHeader, unlockActionRow, unlockCard);

        const xmasSec = this.section('Christmas Cutscenes');
        const xmasList = this.el('div', 'lt-dev-moment-list');
        for (const moment of CHRISTMAS_MOMENTS) {
            const btn = this.btn('', 'lt-moment-item lt-dev-moment-btn', () => {
                this.deps.onTriggerChristmasMoment?.(moment.id);
            });
            const metaText = `${moment.zoneDisplayName} · ${moment.phase}`;
            btn.title = `${moment.title} — ${metaText}`;
            btn.append(
                this.textEl('span', 'lt-dev-moment-title', moment.title),
                this.textEl('span', 'lt-dev-moment-meta', metaText),
            );
            xmasList.appendChild(btn);
        }
        xmasSec.appendChild(xmasList);

        devPane.append(unlockSec, xmasSec);
        this.tabPanes.set('dev', devPane);

        body.append(propsPane, terrainPane, worldPane, momentsPane, this.questEditor.root, devPane);
        this.panel.appendChild(body);

        // Sticky Footer
        const footer = this.el('div', 'lt-editor-footer');
        this.undoBtn = this.btn('', 'lt-btn lt-btn-icon', () => this.undo());
        this.undoBtn.innerHTML = ICON_UNDO;
        this.undoBtn.setAttribute('aria-label', 'Undo');
        this.redoBtn = this.btn('', 'lt-btn lt-btn-icon', () => this.redo());
        this.redoBtn.innerHTML = ICON_REDO;
        this.redoBtn.setAttribute('aria-label', 'Redo');
        this.saveBtn = this.btn('Save', 'lt-btn lt-btn-primary', () => void this.saveToDisk());
        footer.append(this.undoBtn, this.redoBtn, this.saveBtn);
        this.panel.appendChild(footer);

        document.body.appendChild(this.panel);
        deps.domElement.addEventListener('pointerdown', this.onPointerDown);
        deps.domElement.addEventListener('pointermove', this.onPointerMove);
        window.addEventListener('pointerup', this.onPointerUp);
        window.addEventListener('keydown', this.onKeyDown);

        this.syncZoneDropdowns();
        this.syncVariantOptions();
        this.setTab('props');
        this.syncHistoryButtons();
        this.hydrateZoneProps();
    }

    public get isActive(): boolean {
        return this.active;
    }

    public get isDragging(): boolean {
        return this.active && (this.viewport.controls.dragging || this.painting);
    }

    public setActive(next: boolean): void {
        if (this.active === next) return;
        this.active = next;
        this.panel.classList.toggle('is-open', next);
        if (!next) {
            this.showSpawns = false;
            this.painting = false;
            this.select(null);
        }
        this.syncOverlayVisibility();
        if (next) {
            this.viewport.orbit.object = this.deps.getCamera();
            this.viewport.orbit.target.copy(this.deps.getSpawnOrigin());
            this.viewport.orbit.update();
            this.refreshAll();
        }
    }

    public toggle(): void {
        this.setActive(!this.active);
    }

    public syncCamera(camera: THREE.Camera): void {
        if (!this.active) return;
        this.viewport.syncCamera(camera);
    }

    public clearOnZoneChange(): void {
        this.painting = false;
        this.strokeBefore = null;
        this.strokeLayer = null;
        this.select(null);
        this.history.clear();
        this.dragStart = null;
        for (const entry of this.tracked.values()) {
            if (entry.saveable && !entry.object.userData.fromZone) entry.dispose?.();
        }
        this.tracked.clear();
        this.setDirty(false);
        this.refreshAll();
    }

    private refreshAll(): void {
        const zone = this.deps.getZone();
        this.waterWalkInput.checked = Boolean(this.deps.getWaterWalk?.());
        this.noClipInput.checked = Boolean(this.deps.getNoClip?.());
        const speed = this.deps.getSpeedMultiplier?.() ?? 1;
        this.speedInput.value = String(speed);
        this.speedVal.textContent = `${speed.toFixed(1)}x`;
        const res = this.deps.getResources?.();
        if (res) {
            this.sunmoteInput.value = String(res.sunmotes);
            this.starlightInput.value = String(res.starlight);
        }
        this.highTideInput.checked = this.deps.getHighTide?.() ?? true;
        this.syncMoonLevelUi();
        this.syncTimeOfDayUi();
        this.syncDevItemCheckboxes();
        this.hydrateZoneProps();
        this.syncZoneDropdowns();
        this.viewport.syncSpawnMarkers(zone, this.active && this.showSpawns);
        this.viewport.syncMomentMarkers(zone, this.active && this.activeTab === 'moments');
        this.syncOverlayVisibility();
        this.renderMomentList();
        this.syncHistoryButtons();
    }

    private syncOverlayVisibility(): void {
        const zone = this.deps.getZone();
        const showSpawns = this.active && this.showSpawns && this.tool === 'select';
        const showMoments = this.active && this.activeTab === 'moments' && this.tool === 'select';
        this.viewport.setVisible(
            this.active,
            this.tool === 'select',
            this.selected !== null,
            this.tool,
            showSpawns,
            showMoments,
        );
        this.viewport.syncGridOverlay(zone, this.active, this.tool);
        this.viewport.syncMinnowOverlay(
            zone,
            this.active && this.tool === 'minnowStream',
            this.activeMinnowPoints ?? undefined,
        );
        if (this.active && this.activeTab === 'quests') {
            this.questEditor.syncSelectedMarker();
        } else {
            this.viewport.syncQuestMarker(null, false);
        }
        this.spawnToggleBtn.classList.toggle('active', showSpawns);
        if (zone) {
            const isSpecialPlayer = Boolean(this.deps.isSpecialBoatPlayer?.());
            zone.root.traverse((obj) => {
                if (obj.userData.editorOnlyVisual) obj.visible = this.active;
                if (obj.userData.specialBoatOnly) obj.visible = this.active || isSpecialPlayer;
            });
        }
    }

    private syncMoonLevelUi(): void {
        const cur = this.deps.getMoonLevel?.() ?? 1;
        for (const [lv, btn] of this.moonLevelButtons) {
            btn.classList.toggle('active', lv === cur);
        }
        this.updatePropVisStatus();
    }

    private updatePropVisStatus(): void {
        if (this.propVisMoonSelect.disabled) {
            this.propVisStatus.textContent = 'Select a placed prop or painted current';
            this.propVisStatus.style.color = '';
            return;
        }
        const { min, max } = parseMoonVisValue(this.propVisMoonSelect.value);
        const afterQuest = this.propVisQuestSelect.value || undefined;
        const lv = this.deps.getMoonLevel?.() ?? 1;
        const reasons: string[] = [];
        if (min !== undefined && lv < min) reasons.push(`needs Moon Lv ≥ ${min} (now ${lv})`);
        if (max !== undefined && lv > max) reasons.push(`needs Moon Lv ≤ ${max} (now ${lv})`);
        if (afterQuest && this.deps.isQuestCompleted && !this.deps.isQuestCompleted(afterQuest)) {
            const qLabel =
                this.propVisQuestSelect.selectedOptions[0]?.textContent || afterQuest;
            reasons.push(`"${qLabel}" not completed`);
        }
        if (reasons.length === 0) {
            this.propVisStatus.textContent = `Visible in-game right now (Moon Lv ${lv})`;
            this.propVisStatus.style.color = '#8ce6b0';
        } else {
            this.propVisStatus.textContent = `Hidden in-game: ${reasons.join(' · ')}`;
            this.propVisStatus.style.color = '#f0b875';
        }
    }

    private makeMoonVisSelect(): HTMLSelectElement {
        const sel = this.selectEl();
        sel.add(new Option('Always Visible', ''));
        sel.add(new Option('Moon Lv ≥ 2', 'min:2'));
        sel.add(new Option('Moon Lv ≥ 3', 'min:3'));
        sel.add(new Option('Moon Lv ≥ 4', 'min:4'));
        sel.add(new Option('Only Moon Lv 1', 'eq:1'));
        sel.add(new Option('Only Moon Lv 2', 'eq:2'));
        sel.add(new Option('Only Moon Lv 3', 'eq:3'));
        sel.add(new Option('Only Moon Lv 4', 'eq:4'));
        return sel;
    }

    private syncReplayQuestOptions(): void {
        const quests = getQuestTemplates();
        const prev = this.questReplaySelect.value;
        this.questReplaySelect.replaceChildren();
        this.questReplaySelect.add(
            new Option('Trace Back Your Steps (Paper Boats)', 'trace_steps_paper_boats'),
        );
        for (const q of quests) {
            this.questReplaySelect.add(new Option(q.title || q.id, q.id));
        }
        if (prev && Array.from(this.questReplaySelect.options).some((o) => o.value === prev)) {
            this.questReplaySelect.value = prev;
        }

        const cur = this.propVisQuestSelect.value;
        this.propVisQuestSelect.replaceChildren();
        this.propVisQuestSelect.add(new Option('Always (Any Quest)', ''));
        for (const q of quests) {
            this.propVisQuestSelect.add(new Option(q.title || q.id, q.id));
        }
        if (cur && Array.from(this.propVisQuestSelect.options).some((o) => o.value === cur)) {
            this.propVisQuestSelect.value = cur;
        }
    }

    private setDirty(dirty: boolean): void {
        this.dirtyDot.classList.toggle('visible', dirty);
    }

    private setTab(tab: TabId): void {
        this.activeTab = tab;
        for (const [id, b] of this.tabButtons) {
            b.classList.toggle('active', id === tab);
            b.setAttribute('aria-selected', String(id === tab));
        }
        for (const [id, p] of this.tabPanes) {
            p.classList.toggle('active', id === tab);
        }
        if (tab !== 'world') this.showSpawns = false;
        if (tab === 'props' || tab === 'moments' || tab === 'quests' || tab === 'dev') {
            this.setTool('select');
            if (tab === 'quests') this.questEditor.refresh();
            if (tab === 'dev') this.syncDevItemCheckboxes();
        } else {
            this.syncOverlayVisibility();
        }
    }

    private syncDevItemCheckboxes(): void {
        const unlocked = this.deps.getUnlockedItems?.();
        let unlockedCount = 0;
        for (const [id, input] of this.devItemCheckboxes) {
            const isUnlocked = unlocked ? unlocked.has(id) : false;
            input.checked = isUnlocked;
            if (isUnlocked) unlockedCount++;
        }
        this.devUnlockCountEl.textContent = `${unlockedCount}/${this.devItemCheckboxes.size}`;
    }

    private setTool(mode: ToolMode): void {
        this.tool = mode;
        const isBrush = mode !== 'select';
        if (isBrush) {
            this.showSpawns = false;
            this.select(null);
        }
        this.viewport.controls.enabled = this.active && !isBrush;
        this.viewport.brushRing.visible = false;
        this.viewport.setMouseButtons(isBrush);
        for (const [m, b] of this.toolButtons) {
            b.classList.toggle('active', m === mode);
        }
        this.syncOverlayVisibility();
        this.updateReadout();
    }

    private hydrateZoneProps(): void {
        const zone = this.deps.getZone();
        if (!zone) return;
        zone.root.traverse((obj) => {
            if (this.tracked.has(obj)) return;
            const inst = obj.userData.placedProp as PlacedPropInstance | undefined;
            if (inst) {
                obj.userData.fromZone = true;
                this.tracked.set(obj, {
                    kind: inst.kind,
                    variant: inst.variant,
                    object: obj,
                    saveable: true,
                    dirty: false,
                    yOffset: inst.yOffset,
                });
            } else if (obj.userData.savedOverride && obj.name) {
                const groundY = zone.navigation.getTerrainHeight(obj.position.x, obj.position.z);
                this.tracked.set(obj, {
                    kind: obj.name,
                    object: obj,
                    saveable: false,
                    dirty: true,
                    yOffset: obj.position.y - groundY,
                });
            }
        });
    }

    private syncZoneDropdowns(): void {
        const zones = this.deps.getZones();
        const curId = this.deps.getZone()?.id ?? '';
        const classifyZoneArea = (id: string): string => {
            if (id === 'terraceMeadow' || id === 'openShallows') return 'Terrace Meadow & Shallows';
            if (id.startsWith('coral_isle')) return 'Coral Isle';
            if (id.startsWith('glass_flats')) return 'Glass Flats';
            if (
                id === 'southern_shallows' ||
                id === 'valley_bell_islet' ||
                id.startsWith('sunken_')
            ) {
                return 'Sunken Valley';
            }
            return 'Other Zones';
        };
        const areaOrder = [
            'Terrace Meadow & Shallows',
            'Coral Isle',
            'Glass Flats',
            'Sunken Valley',
            'Other Zones',
        ] as const;

        const editorZoneMarker: Record<string, string> = {
            valley_bell_islet: '[Upper]',
            sunken_paddies: '[Lower]',
            sunken_village_edge: '[Upper]',
            sunken_hamlet: '[Lower]',
            sunken_canal: '[Upper]',
            sunken_schoolyard: '[Lower]',
            sunken_cedar_ridge: '[Upper]',
            sunken_sluice: '[Lower]',
            sunken_valley_rim: '[Upper]',
            sunken_valley_heart: '[Lower]',
        };

        const populateGroupedZones = (
            select: HTMLSelectElement,
            list: readonly { readonly id: string; readonly name: string }[],
        ): void => {
            select.innerHTML = '';
            const buckets = new Map<string, Array<{ readonly id: string; readonly name: string; readonly label: string }>>();
            for (const area of areaOrder) buckets.set(area, []);
            for (const z of list) {
                const marker = editorZoneMarker[z.id];
                const label = marker ? `${z.name} ${marker}` : z.name;
                buckets.get(classifyZoneArea(z.id))?.push({ ...z, label });
            }
            for (const area of areaOrder) {
                const items = buckets.get(area);
                if (!items || items.length === 0) continue;
                items.sort((a, b) => a.label.localeCompare(b.label));
                const og = document.createElement('optgroup');
                og.label = area;
                for (const z of items) {
                    og.appendChild(new Option(z.label, z.id));
                }
                select.appendChild(og);
            }
        };

        const otherZones = zones.filter((z) => z.id !== curId);
        populateGroupedZones(this.zoneSelect, zones);
        populateGroupedZones(this.exitZoneSelect, otherZones);
        populateGroupedZones(this.spawnFromSelect, otherZones);
        this.zoneSelect.value = curId;
        this.syncFogThicknessUi(this.deps.getZone()?.terrain?.fogThickness ?? 0);
    }

    private syncTimeOfDayUi(): void {
        const total = PHASE_DURATION_SECONDS * DIURNAL_PHASES.length;
        const override = this.deps.getTimeOfDaySeconds?.() ?? null;
        const effective =
            override !== null ? override : (this.deps.getLiveCycleSeconds?.() ?? 0);
        const wrapped = ((effective % total) + total) % total;
        const pos = getDiurnalCyclePosition(wrapped);
        const phaseLabel = TIME_CONFIGS[pos.displayPhase].label;
        this.timeSliderInput.value = String(Math.round(wrapped));
        this.timeSliderVal.textContent =
            override === null ? `Live · ${phaseLabel}` : `${phaseLabel} (${Math.round(wrapped)}s)`;
        for (const [key, btn] of this.timePresetButtons) {
            const active =
                key === 'live'
                    ? override === null
                    : override !== null &&
                      Math.floor(wrapped / PHASE_DURATION_SECONDS) * PHASE_DURATION_SECONDS === key;
            btn.classList.toggle('active', active);
        }
    }

    private syncFogThicknessUi(v: number): void {
        this.fogThicknessInput.value = v.toFixed(2);
        this.fogThicknessVal.textContent = `${Math.round(v * 100)}%`;
    }

    private clearZoneFog(): void {
        const zone = this.deps.getZone();
        const terrain = zone?.terrain;
        if (!zone || !terrain) return;
        const hadThickness = terrain.fogThickness > 0;
        const changes: GridCellChange[] = [];
        for (let i = 0; i < terrain.fogMask.length; i++) {
            const before = terrain.fogMask[i]!;
            if (before > 0) {
                changes.push({ idx: i, before, after: 0 });
                terrain.fogMask[i] = 0;
            }
        }
        if (changes.length > 0) {
            this.history.push({ type: 'grid', layer: 'fogMask', buffer: terrain.fogMask, changes });
            this.syncHistoryButtons();
        }
        terrain.setFogThickness(0);
        this.syncFogThicknessUi(0);
        terrain.syncFog();
        this.viewport.syncGridOverlay(zone, this.active, this.tool);
        if (changes.length > 0 || hadThickness) {
            this.setDirty(true);
        }
    }

    private syncVariantOptions(): void {
        const variants = PREFAB_CATALOG[this.kindSelect.value as PrefabKind]?.variants;
        this.variantSelect.innerHTML = '';
        if (!variants?.length) {
            this.variantSelect.style.display = 'none';
            return;
        }
        for (const v of variants) this.variantSelect.add(new Option(v, v));
        this.variantSelect.style.display = 'block';
    }

    private async createZone(rawName: string, theme: TerrainTheme, input: HTMLInputElement): Promise<void> {
        const name = rawName.trim();
        if (!name) return;
        const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32);
        if (!id) return;
        const res = await fetch('/__editor/create-zone', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, name, theme }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as CustomZoneData;
        input.value = '';
        this.newZoneCard.style.display = 'none';
        this.deps.registerZone(data);
        this.syncZoneDropdowns();
    }

    private spawnPrefab(kind: PrefabKind, variant?: string): void {
        const zone = this.deps.getZone();
        if (!zone) return;
        this.setTool('select');
        const origin = this.viewport.orbit.target;
        const inst = createPlacedProp(
            { type: kind, variant, x: r2(origin.x), z: r2(origin.z) },
            zone.navigation.getTerrainHeight,
            ++this.spawnCounter,
        );
        const entry: TrackedPropEntry = {
            kind: inst.kind,
            variant: inst.variant,
            object: inst.object,
            saveable: true,
            dirty: true,
            yOffset: inst.yOffset,
            dispose: inst.dispose,
        };
        zone.root.add(inst.object);
        inst.object.traverse((c) => {
            if (c.userData.editorOnlyVisual) c.visible = this.active;
        });
        this.tracked.set(inst.object, entry);
        this.history.push({ type: 'spawn', entry, parent: zone.root });
        this.setDirty(true);
        this.syncHistoryButtons();
        this.select(inst.object);
    }

    private addEntrySpawn(): void {
        const zone = this.deps.getZone();
        if (!zone?.terrain) return;
        this.showSpawns = true;
        this.setTool('select');
        const others = this.deps.getZones().filter((z) => z.id !== zone.id);
        const free = others.find((z) => !zone.terrain!.entrySpawns[z.id]) ?? others[0];
        if (!free) return;
        zone.terrain.entrySpawns[free.id] = {
            x: r2(this.viewport.orbit.target.x),
            z: r2(this.viewport.orbit.target.z),
            facing: 0,
        };
        this.viewport.syncSpawnMarkers(zone, this.active && this.showSpawns);
        this.syncOverlayVisibility();
        this.setDirty(true);
        this.select(this.viewport.spawnMarkers.get(free.id) ?? null);
    }

    private reassignSelectedSpawn(): void {
        const zone = this.deps.getZone();
        const terrain = zone?.terrain;
        if (!zone || !terrain || !this.selected) return;
        const oldKey = this.selected.userData.spawnKey as string | undefined;
        const newKey = this.spawnFromSelect.value;
        if (!oldKey || !newKey || oldKey === newKey) return;
        const sp = terrain.entrySpawns[oldKey];
        if (!sp) return;
        delete terrain.entrySpawns[oldKey];
        terrain.entrySpawns[newKey] = sp;
        this.viewport.syncSpawnMarkers(zone, this.active && this.showSpawns);
        this.setDirty(true);
        this.select(this.viewport.spawnMarkers.get(newKey) ?? null);
    }

    private addMoment(): void {
        const zone = this.deps.getZone();
        if (!zone?.terrain) return;
        this.setTool('select');
        const id = `${zone.id}_moment_${Date.now().toString(36).slice(-4)}`;
        const spec: PlacedMomentSpec = {
            id,
            zoneId: zone.id,
            title: 'New Moment',
            poem: 'Quiet tides linger along this shore.',
            hint: 'Explore near this spot.',
            x: r2(this.viewport.orbit.target.x),
            z: r2(this.viewport.orbit.target.z),
            radius: 2.0,
        };
        zone.terrain.moments.push(spec);
        this.viewport.syncMomentMarkers(zone, this.active);
        this.renderMomentList();
        this.setDirty(true);
        this.select(this.viewport.momentMarkers.get(id) ?? null);
    }

    private renderMomentList(): void {
        const zone = this.deps.getZone();
        this.momentList.innerHTML = '';
        const list = zone?.terrain?.moments ?? [];
        if (list.length === 0) {
            this.momentList.appendChild(
                this.textEl('div', 'lt-hint', 'No custom moments yet. Click + Add Moment to drop a gold trigger.'),
            );
            return;
        }
        const selectedId = this.selected?.userData.momentId as string | undefined;
        for (const m of list) {
            const item = this.btn('', `lt-moment-item${m.id === selectedId ? ' active' : ''}`, () => {
                this.setTool('select');
                this.select(this.viewport.momentMarkers.get(m.id) ?? null);
            });
            item.append(
                this.textEl('span', '', m.title || m.id),
                this.textEl('span', 'lt-hint', `${m.radius}m`),
            );
            this.momentList.appendChild(item);
        }
    }

    private updateSelectedMoment(): void {
        const zone = this.deps.getZone();
        const id = this.selected?.userData.momentId as string | undefined;
        if (!zone?.terrain || !id) return;
        const spec = zone.terrain.moments.find((m) => m.id === id);
        if (!spec) return;
        const nextRadius = Number(this.momentRadiusInput.value);
        const radiusChanged = Math.abs(spec.radius - nextRadius) > 0.01;
        Object.assign(spec, {
            title: this.momentTitleInput.value,
            poem: this.momentPoemInput.value,
            hint: this.momentHintInput.value,
            radius: nextRadius,
        });
        this.momentRadiusVal.textContent = `${nextRadius.toFixed(1)}m`;
        this.setDirty(true);
        if (radiusChanged) {
            this.viewport.syncMomentMarkers(zone, this.active);
            this.select(this.viewport.momentMarkers.get(id) ?? null);
        } else {
            this.renderMomentList();
        }
    }

    private getActiveLayer(): GridLayer {
        if (this.tool === 'grassTex' || this.tool === 'sandTex') return 'surfacePaint';
        if (this.tool === 'saltTex' || this.tool === 'saltSandTex') return 'saltPaint';
        if (this.tool === 'valleyMossTex' || this.tool === 'valleyClayTex') return 'valleyPaint';
        if (this.tool === 'paddyStoneTex' || this.tool === 'lakebedTealTex') return 'paddyPaint';
        if (this.tool === 'grass3d') return 'grassMask';
        if (this.tool === 'fog') return 'fogMask';
        if (this.tool === 'exit') return 'transition';
        if (this.tool === 'block') return 'blocked';
        if (this.tool === 'resource') return 'resource';
        return 'delta';
    }

    private getLayerBuffer(layer: GridLayer): Float32Array | Uint8Array | null {
        const terrain = this.deps.getZone()?.terrain;
        if (!terrain) return null;
        if (layer === 'surfacePaint') return terrain.surfacePaint;
        if (layer === 'saltPaint') return terrain.saltPaint;
        if (layer === 'valleyPaint') return terrain.valleyPaint;
        if (layer === 'paddyPaint') return terrain.paddyPaint;
        if (layer === 'grassMask') return terrain.grassMask;
        if (layer === 'fogMask') return terrain.fogMask;
        if (layer === 'transition') return terrain.transitionCells;
        if (layer === 'blocked') return terrain.blockedCells;
        if (layer === 'resource') return terrain.resourceCells;
        return terrain.delta;
    }

    private commitLayerVisuals(layer: GridLayer): void {
        const zone = this.deps.getZone();
        const terrain = zone?.terrain;
        if (!zone || !terrain) return;
        if (layer === 'delta') {
            terrain.syncVertices();
            terrain.repaint?.();
            terrain.syncGrass();
            terrain.syncFog();
            this.viewport.syncSpawnMarkers(zone, this.active && this.showSpawns);
            this.viewport.syncMomentMarkers(zone, this.active && this.activeTab === 'moments');
            this.viewport.syncGridOverlay(zone, this.active, this.tool);
            this.deps.onTerrainPainted?.();
        } else if (
            layer === 'surfacePaint' ||
            layer === 'saltPaint' ||
            layer === 'valleyPaint' ||
            layer === 'paddyPaint'
        ) {
            terrain.repaint?.();
        } else if (layer === 'grassMask') {
            terrain.syncGrass();
        } else if (layer === 'fogMask') {
            terrain.syncFog();
            this.viewport.syncGridOverlay(zone, this.active, this.tool);
        } else {
            this.viewport.syncGridOverlay(zone, this.active, this.tool);
        }
    }

    private applyBrushAt(
        zone: ZoneInstance,
        layer: GridLayer,
        buffer: Float32Array | Uint8Array,
        point: THREE.Vector3,
    ): void {
        const erase =
            this.tool === 'grassTex' ||
            this.tool === 'sandTex' ||
            this.tool === 'saltTex' ||
            this.tool === 'saltSandTex' ||
            this.tool === 'valleyMossTex' ||
            this.tool === 'valleyClayTex' ||
            this.tool === 'paddyStoneTex' ||
            this.tool === 'lakebedTealTex' ||
            this.tool === 'grass3d' ||
            this.tool === 'fog'
                ? this.terrainEraseInput.checked
                : this.worldEraseInput.checked;
        this.viewport.applyBrush({
            zone,
            tool: this.tool,
            layer,
            buffer,
            point,
            radius: this.brushRadius,
            strength: this.brushStrength,
            erase,
            flattenTargetY: this.flattenTargetY,
            exitTargetId: this.exitZoneSelect.value,
            resourcePaintValue: Number(this.resourceKindSelect.value) || 1,
            strokeBefore: this.strokeBefore,
            extraBuffers: this.strokeExtraBuffers,
        });
        if (this.tool === 'grass3d' && erase) {
            this.erasePlacedGrassNear(point);
        }
    }

    private erasePlacedGrassNear(point: THREE.Vector3): void {
        let removedAny = false;
        for (const [obj, entry] of Array.from(this.tracked.entries())) {
            if (!entry.saveable || (entry.kind !== 'grass' && entry.kind !== 'flowerPatch')) continue;
            if (!obj.parent) continue;
            if (Math.hypot(obj.position.x - point.x, obj.position.z - point.z) <= this.brushRadius) {
                if (this.selected === obj) this.select(null);
                const parent = obj.parent;
                parent.remove(obj);
                this.tracked.delete(obj);
                this.history.push({ type: 'delete', entry, parent });
                removedAny = true;
            }
        }
        if (removedAny) {
            this.setDirty(true);
            this.syncHistoryButtons();
        }
    }

    private eraseMinnowStreamsNear(zone: ZoneInstance, point: THREE.Vector3): void {
        const terrain = zone.terrain;
        if (!terrain) return;
        const r = Math.max(0.8, this.brushRadius);
        const beforeLen = terrain.minnowStreams.length;
        for (let i = terrain.minnowStreams.length - 1; i >= 0; i--) {
            const s = terrain.minnowStreams[i]!;
            const hit = s.waypoints.some(([wx, wz]) => Math.hypot(wx - point.x, wz - point.z) <= r);
            if (hit) terrain.minnowStreams.splice(i, 1);
        }
        if (terrain.minnowStreams.length !== beforeLen) {
            terrain.syncMinnowStreams();
            this.viewport.syncMinnowOverlay(zone, true);
        }
    }

    private onPointerDown = (e: PointerEvent): void => {
        if (!this.active || e.button !== 0) {
            this.downPos = null;
            return;
        }
        const zone = this.deps.getZone();
        if (!zone) return;
        if (this.tool !== 'select') {
            const hit = this.viewport.raycastTerrain(zone, this.tool, e.clientX, e.clientY);
            if (!hit) return;
            if (this.tool === 'questTarget') {
                this.questEditor.onViewportTargetPicked(zone.id, hit.x, hit.y, hit.z);
                return;
            }
            if (this.tool === 'minnowStream') {
                if (!zone.terrain) return;
                this.painting = true;
                this.minnowBeforeSnapshot = zone.terrain.minnowStreams.map((s) => ({
                    ...s,
                    waypoints: s.waypoints.map(([wx, wz]) => [wx, wz] as const),
                }));
                if (this.worldEraseInput.checked) {
                    this.eraseMinnowStreamsNear(zone, hit);
                } else {
                    this.activeMinnowPoints = [[hit.x, hit.z]];
                    this.viewport.syncMinnowOverlay(zone, true, this.activeMinnowPoints);
                }
                return;
            }
            const layer = this.getActiveLayer();
            const buffer = this.getLayerBuffer(layer);
            if (!buffer) return;
            this.painting = true;
            this.flattenTargetY = hit.y;
            this.strokeBefore = new Map();
            const surfaceLayers: readonly (readonly [GridLayer, Float32Array | undefined])[] = [
                ['surfacePaint', zone.terrain?.surfacePaint],
                ['saltPaint', zone.terrain?.saltPaint],
                ['valleyPaint', zone.terrain?.valleyPaint],
                ['paddyPaint', zone.terrain?.paddyPaint],
            ];
            const isSurfaceLayer = surfaceLayers.some(([l]) => l === layer);
            this.strokeExtraBuffers = isSurfaceLayer
                ? surfaceLayers
                      .filter(([l, buf]) => l !== layer && buf !== undefined)
                      .map(([, buf]) => ({ buffer: buf!, before: new Map<number, number>() }))
                : [];
            this.strokeLayer = layer;
            this.applyBrushAt(zone, layer, buffer, hit);
            return;
        }
        if (this.viewport.controls.dragging || this.viewport.controls.axis !== null) {
            this.downPos = null;
            return;
        }
        this.downPos = { x: e.clientX, y: e.clientY };
    };

    private onPointerMove = (e: PointerEvent): void => {
        if (!this.active || this.tool === 'select') return;
        const zone = this.deps.getZone();
        const hit = this.viewport.raycastTerrain(zone, this.tool, e.clientX, e.clientY);
        if (hit && zone) {
            const ringY =
                this.tool === 'exit' ||
                this.tool === 'block' ||
                this.tool === 'resource' ||
                this.tool === 'minnowStream'
                    ? Math.max(hit.y, HIGH_TIDE_Y) + 0.08
                    : hit.y + 0.05;
            this.viewport.brushRing.position.set(hit.x, ringY, hit.z);
            this.viewport.brushRing.scale.setScalar(
                this.tool === 'minnowStream' && !this.worldEraseInput.checked
                    ? this.minnowStreamWidth * 0.5
                    : this.brushRadius,
            );
            this.viewport.brushRing.visible = true;
            if (this.painting) {
                if (this.tool === 'minnowStream') {
                    if (this.worldEraseInput.checked) {
                        this.eraseMinnowStreamsNear(zone, hit);
                    } else if (this.activeMinnowPoints) {
                        const last = this.activeMinnowPoints[this.activeMinnowPoints.length - 1]!;
                        if (Math.hypot(hit.x - last[0], hit.z - last[1]) >= 2.0) {
                            this.activeMinnowPoints.push([hit.x, hit.z]);
                            this.viewport.syncMinnowOverlay(zone, true, this.activeMinnowPoints);
                        }
                    }
                } else if (this.strokeLayer) {
                    const buffer = this.getLayerBuffer(this.strokeLayer);
                    if (buffer) {
                        this.applyBrushAt(zone, this.strokeLayer, buffer, hit);
                    }
                }
            }
        } else {
            this.viewport.brushRing.visible = false;
        }
    };

    private onPointerUp = (e: PointerEvent): void => {
        if (!this.active || e.button !== 0) return;
        if (this.painting) {
            this.painting = false;
            if (this.tool === 'minnowStream') {
                const zone = this.deps.getZone();
                const terrain = zone?.terrain;
                if (zone && terrain) {
                    if (this.activeMinnowPoints && this.activeMinnowPoints.length >= 2) {
                        let len = 0;
                        for (let i = 1; i < this.activeMinnowPoints.length; i++) {
                            len += Math.hypot(
                                this.activeMinnowPoints[i]![0] - this.activeMinnowPoints[i - 1]![0],
                                this.activeMinnowPoints[i]![1] - this.activeMinnowPoints[i - 1]![1],
                            );
                        }
                        if (len >= 1.2) {
                            const rounded = this.activeMinnowPoints.map(
                                ([wx, wz]) =>
                                    [Math.round(wx * 100) / 100, Math.round(wz * 100) / 100] as const,
                            );
                            terrain.minnowStreams.push({
                                id: `stream_${Date.now().toString(36)}`,
                                waypoints: rounded,
                                streamWidth: Math.round(this.minnowStreamWidth * 100) / 100,
                                speed: Math.round(this.minnowStreamSpeed * 1000) / 1000,
                            });
                            terrain.syncMinnowStreams();
                        }
                    }
                    if (
                        this.minnowBeforeSnapshot &&
                        JSON.stringify(this.minnowBeforeSnapshot) !==
                            JSON.stringify(terrain.minnowStreams)
                    ) {
                        this.history.push({
                            type: 'minnowStreams',
                            before: this.minnowBeforeSnapshot,
                            after: terrain.minnowStreams.map((s) => ({
                                ...s,
                                waypoints: s.waypoints.map(([wx, wz]) => [wx, wz] as const),
                            })),
                        });
                        this.setDirty(true);
                        this.syncHistoryButtons();
                    }
                    this.viewport.syncMinnowOverlay(zone, true);
                }
                this.activeMinnowPoints = null;
                this.minnowBeforeSnapshot = null;
                return;
            }
            const layer = this.strokeLayer;
            const buffer = layer ? this.getLayerBuffer(layer) : null;
            const hasExtra = this.strokeExtraBuffers.some((eb) => eb.before.size > 0);
            if (layer && buffer && this.strokeBefore && (this.strokeBefore.size > 0 || hasExtra)) {
                const changes: GridCellChange[] = [];
                for (const [idx, before] of this.strokeBefore) {
                    const after = buffer[idx]!;
                    if (Math.abs(after - before) > 1e-5) changes.push({ idx, before, after });
                }
                const extraBuffers: { readonly buffer: Float32Array; readonly changes: GridCellChange[] }[] = [];
                for (const eb of this.strokeExtraBuffers) {
                    const ebChanges: GridCellChange[] = [];
                    for (const [idx, before] of eb.before) {
                        const after = eb.buffer[idx]!;
                        if (Math.abs(after - before) > 1e-5) ebChanges.push({ idx, before, after });
                    }
                    if (ebChanges.length > 0) extraBuffers.push({ buffer: eb.buffer, changes: ebChanges });
                }
                if (changes.length > 0 || extraBuffers.length > 0) {
                    this.history.push({
                        type: 'grid',
                        layer,
                        buffer,
                        changes,
                        extraBuffers: extraBuffers.length > 0 ? extraBuffers : undefined,
                    });
                    this.setDirty(true);
                    this.syncHistoryButtons();
                }
                if (layer === 'fogMask' && this.terrainEraseInput.checked) {
                    const terrain = this.deps.getZone()?.terrain;
                    if (terrain && !terrain.fogMask.some((v) => v >= 0.08)) {
                        terrain.fogMask.fill(0);
                        if (terrain.fogThickness > 0) {
                            terrain.setFogThickness(0);
                            this.syncFogThicknessUi(0);
                        }
                    }
                }
                this.commitLayerVisuals(layer);
            }
            this.strokeBefore = null;
            this.strokeExtraBuffers = [];
            this.strokeLayer = null;
            return;
        }

        if (!this.downPos) return;
        const moved = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
        this.downPos = null;
        if (moved > 5 || this.viewport.controls.dragging) return;

        const zone = this.deps.getZone();
        if (!zone) return;
        const picked = this.viewport.pickMarkerOrProp(zone, e.clientX, e.clientY, (o) => this.tracked.has(o));
        if (!picked) {
            this.select(null);
            return;
        }
        if (
            picked.userData.spawnKey === undefined &&
            picked.userData.momentId === undefined &&
            !this.tracked.has(picked)
        ) {
            const groundY = zone.navigation.getTerrainHeight(picked.position.x, picked.position.z);
            this.tracked.set(picked, {
                kind: picked.name || 'prop',
                object: picked,
                saveable: false,
                dirty: false,
                yOffset: picked.position.y - groundY,
            });
        }
        this.select(picked);
    };

    private select(obj: THREE.Object3D | null): void {
        this.selected = obj;
        this.spawnFromCard.style.display = 'none';
        this.momentForm.style.display = 'none';
        this.propDeleteBtn.style.display = 'none';
        this.boatMsgCard.style.display = 'none';
        this.propVisMoonSelect.disabled = true;
        this.propVisQuestSelect.disabled = true;
        this.propVisMoonSelect.value = '';
        this.propVisQuestSelect.value = '';

        if (!obj) {
            this.viewport.controls.detach();
            this.viewport.helper.visible = false;
            this.renderMomentList();
            this.updateReadout();
            return;
        }

        this.viewport.controls.attach(obj);
        this.viewport.helper.visible = this.tool === 'select';

        const spawnKey = obj.userData.spawnKey as string | undefined;
        const momentId = obj.userData.momentId as string | undefined;
        const streamId = obj.userData.minnowStreamId as string | undefined;
        if (spawnKey !== undefined) {
            if (this.activeTab !== 'world') this.setTab('world');
            this.spawnFromCard.style.display = 'flex';
            this.spawnFromSelect.disabled = !spawnKey;
            if (spawnKey) this.spawnFromSelect.value = spawnKey;
        } else if (momentId !== undefined) {
            if (this.activeTab !== 'moments') this.setTab('moments');
            const spec = this.deps.getZone()?.terrain?.moments.find((m) => m.id === momentId);
            if (spec) {
                this.momentForm.style.display = 'flex';
                this.momentTitleInput.value = spec.title;
                this.momentPoemInput.value = spec.poem;
                this.momentHintInput.value = spec.hint;
                this.momentRadiusInput.value = String(spec.radius);
                this.momentRadiusVal.textContent = `${spec.radius.toFixed(1)}m`;
            }
        } else if (streamId !== undefined) {
            if (this.activeTab !== 'props') this.setTab('props');
            const stream = this.deps.getZone()?.terrain?.minnowStreams.find((s) => s.id === streamId);
            this.propDeleteBtn.style.display = stream ? 'inline-flex' : 'none';
            if (stream) {
                this.propVisMoonSelect.disabled = false;
                this.propVisQuestSelect.disabled = false;
                this.propVisMoonSelect.value = formatMoonVisValue(
                    stream.visibleMinMoon,
                    stream.visibleMaxMoon,
                );
                this.propVisQuestSelect.value = stream.visibleAfterQuest ?? '';
            }
        } else {
            if (this.activeTab !== 'props') this.setTab('props');
            const entry = this.tracked.get(obj);
            this.propDeleteBtn.style.display = entry?.saveable ? 'inline-flex' : 'none';
            if (entry?.kind === 'paperBoat') {
                this.boatMsgCard.style.display = 'flex';
                this.boatMsgInput.value = String(obj.userData.boatMessage ?? '');
                this.boatSpecialInput.checked = Boolean(obj.userData.specialBoatOnly);
            }
            if (entry?.saveable) {
                this.propVisMoonSelect.disabled = false;
                this.propVisQuestSelect.disabled = false;
                this.propVisMoonSelect.value = formatMoonVisValue(
                    typeof obj.userData.visibleMinMoon === 'number'
                        ? obj.userData.visibleMinMoon
                        : undefined,
                    typeof obj.userData.visibleMaxMoon === 'number'
                        ? obj.userData.visibleMaxMoon
                        : undefined,
                );
                this.propVisQuestSelect.value =
                    typeof obj.userData.visibleAfterQuest === 'string'
                        ? obj.userData.visibleAfterQuest
                        : '';
            }
        }
        this.renderMomentList();
        this.updateReadout();
        this.updatePropVisStatus();
    }

    private onObjectChange = (): void => {
        if (!this.selected) return;
        const zone = this.deps.getZone();
        const spawnKey = this.selected.userData.spawnKey as string | undefined;
        const momentId = this.selected.userData.momentId as string | undefined;

        if (spawnKey !== undefined && zone?.terrain) {
            const p = this.selected.position;
            const sp = { x: r2(p.x), y: r2(p.y), z: r2(p.z), facing: getObjectYaw(this.selected) };
            if (spawnKey) zone.terrain.entrySpawns[spawnKey] = sp;
            else zone.terrain.spawnPoint = sp;
            this.setDirty(true);
            this.updateReadout();
            return;
        }

        if (momentId !== undefined && zone?.terrain) {
            const p = this.selected.position;
            const groundY = zone.navigation.getSurfaceHeight(p.x, p.z, false);
            p.y = zone.theme === 'shallows' ? Math.max(groundY, HIGH_TIDE_Y) : groundY;
            const spec = zone.terrain.moments.find((m) => m.id === momentId);
            if (spec) {
                spec.x = r2(p.x);
                spec.z = r2(p.z);
                this.setDirty(true);
            }
            return;
        }

        const entry = this.tracked.get(this.selected);
        if (entry) entry.dirty = true;
        if (zone && this.viewport.controls.getMode() === 'translate') {
            const groundY = zone.navigation.getTerrainHeight(this.selected.position.x, this.selected.position.z);
            if (this.viewport.controls.axis?.includes('Y')) {
                if (entry) entry.yOffset = this.selected.position.y - groundY;
            } else if (
                this.snapInput.checked &&
                entry?.kind !== 'placeholderIsland' &&
                entry?.kind !== 'placeholderFlatIsland'
            ) {
                // Distant islands float on the water, not on terrain, so sliding
                // them in X/Z must not drag them down to the seabed height.
                this.selected.position.y = groundY + (entry?.yOffset ?? 0);
            }
        }
        this.setDirty(true);
        this.updateReadout();
    };

    private snapshot(obj: THREE.Object3D): TransformSnapshot {
        return {
            pos: obj.position.clone(),
            rot: obj.rotation.clone(),
            scale: obj.scale.clone(),
            yOffset: this.tracked.get(obj)?.yOffset ?? 0,
            spawnKey: obj.userData.spawnKey as string | undefined,
            momentId: obj.userData.momentId as string | undefined,
        };
    }

    private applySnapshot(obj: THREE.Object3D, snap: TransformSnapshot): void {
        obj.position.copy(snap.pos);
        obj.rotation.copy(snap.rot);
        obj.scale.copy(snap.scale);
        const entry = this.tracked.get(obj);
        if (entry) entry.yOffset = snap.yOffset;
        const terrain = this.deps.getZone()?.terrain;
        if (!terrain) return;
        if (snap.spawnKey !== undefined) {
            const sp = {
                x: r2(obj.position.x),
                y: r2(obj.position.y),
                z: r2(obj.position.z),
                facing: getObjectYaw(obj),
            };
            if (snap.spawnKey) terrain.entrySpawns[snap.spawnKey] = sp;
            else terrain.spawnPoint = sp;
        } else if (snap.momentId !== undefined) {
            const spec = terrain.moments.find((m) => m.id === snap.momentId);
            if (spec) {
                spec.x = r2(obj.position.x);
                spec.z = r2(obj.position.z);
            }
        }
    }

    private onDragStart = (): void => {
        this.dragStart = this.selected ? this.snapshot(this.selected) : null;
    };

    private onDragEnd = (): void => {
        if (!this.selected || !this.dragStart) return;
        const after = this.snapshot(this.selected);
        const before = this.dragStart;
        this.dragStart = null;
        if (before.pos.equals(after.pos) && before.rot.equals(after.rot) && before.scale.equals(after.scale)) {
            return;
        }
        this.history.push({ type: 'transform', object: this.selected, before, after });
        this.syncHistoryButtons();
    };

    public undo(): void {
        const action = this.history.popUndo();
        if (!action) return;
        if (action.type === 'grid') {
            for (const c of action.changes) action.buffer[c.idx] = c.before;
            if (action.extraBuffers) {
                for (const eb of action.extraBuffers) {
                    for (const c of eb.changes) eb.buffer[c.idx] = c.before;
                }
            }
            this.commitLayerVisuals(action.layer);
        } else if (action.type === 'minnowStreams') {
            const zone = this.deps.getZone();
            if (zone?.terrain) {
                zone.terrain.minnowStreams.length = 0;
                zone.terrain.minnowStreams.push(
                    ...action.before.map((s) => ({
                        ...s,
                        waypoints: s.waypoints.map(([wx, wz]) => [wx, wz] as const),
                    })),
                );
                zone.terrain.syncMinnowStreams();
                this.viewport.syncMinnowOverlay(zone, this.active && this.tool === 'minnowStream');
            }
        } else if (action.type === 'transform') {
            this.applySnapshot(action.object, action.before);
            this.select(action.object);
        } else if (action.type === 'spawn') {
            if (this.selected === action.entry.object) this.select(null);
            action.parent.remove(action.entry.object);
            this.tracked.delete(action.entry.object);
        } else {
            action.parent.add(action.entry.object);
            this.tracked.set(action.entry.object, action.entry);
            this.select(action.entry.object);
        }
        this.setDirty(true);
        this.syncHistoryButtons();
    }

    public redo(): void {
        const action = this.history.popRedo();
        if (!action) return;
        if (action.type === 'grid') {
            for (const c of action.changes) action.buffer[c.idx] = c.after;
            if (action.extraBuffers) {
                for (const eb of action.extraBuffers) {
                    for (const c of eb.changes) eb.buffer[c.idx] = c.after;
                }
            }
            this.commitLayerVisuals(action.layer);
        } else if (action.type === 'minnowStreams') {
            const zone = this.deps.getZone();
            if (zone?.terrain) {
                zone.terrain.minnowStreams.length = 0;
                zone.terrain.minnowStreams.push(
                    ...action.after.map((s) => ({
                        ...s,
                        waypoints: s.waypoints.map(([wx, wz]) => [wx, wz] as const),
                    })),
                );
                zone.terrain.syncMinnowStreams();
                this.viewport.syncMinnowOverlay(zone, this.active && this.tool === 'minnowStream');
            }
        } else if (action.type === 'transform') {
            this.applySnapshot(action.object, action.after);
            this.select(action.object);
        } else if (action.type === 'spawn') {
            action.parent.add(action.entry.object);
            this.tracked.set(action.entry.object, action.entry);
            this.select(action.entry.object);
        } else {
            if (this.selected === action.entry.object) this.select(null);
            action.parent.remove(action.entry.object);
            this.tracked.delete(action.entry.object);
        }
        this.setDirty(true);
        this.syncHistoryButtons();
    }

    private syncHistoryButtons(): void {
        this.undoBtn.disabled = !this.history.canUndo;
        this.redoBtn.disabled = !this.history.canRedo;
    }

    private updateReadout(): void {
        if (!this.selected) {
            this.propReadout.textContent = 'Click any prop to inspect.\nL-drag orbit • R-drag pan • Scroll zoom';
            return;
        }
        const p = this.selected.position;
        const spawnKey = this.selected.userData.spawnKey as string | undefined;
        if (spawnKey !== undefined) {
            const title = spawnKey ? `Entry from ${spawnKey}` : 'Default Zone Spawn';
            this.spawnReadout.textContent = `${title}\nx: ${r2(p.x)}  y: ${r2(p.y)}  z: ${r2(p.z)}  yaw: ${getObjectYaw(this.selected)}`;
            return;
        }
        const entry = this.tracked.get(this.selected);
        const label = entry?.variant ? `${entry.kind} (${entry.variant})` : (entry?.kind ?? 'prop');
        this.propReadout.textContent =
            `${label}\n` +
            `x: ${r2(p.x)}  y: ${r2(p.y)}  z: ${r2(p.z)}\n` +
            `yaw: ${getObjectYaw(this.selected)}  scale: ${r2(this.selected.scale.x)}`;
    }

    private deleteSelected(): void {
        if (!this.selected) return;
        const zone = this.deps.getZone();
        const terrain = zone?.terrain;
        const spawnKey = this.selected.userData.spawnKey as string | undefined;
        if (spawnKey !== undefined) {
            if (!spawnKey || !terrain) return;
            delete terrain.entrySpawns[spawnKey];
            this.select(null);
            this.viewport.syncSpawnMarkers(zone, this.active);
            this.setDirty(true);
            return;
        }
        const momentId = this.selected.userData.momentId as string | undefined;
        if (momentId !== undefined && terrain) {
            const idx = terrain.moments.findIndex((m) => m.id === momentId);
            if (idx >= 0) terrain.moments.splice(idx, 1);
            this.select(null);
            this.viewport.syncMomentMarkers(zone, this.active);
            this.renderMomentList();
            this.setDirty(true);
            return;
        }
        const streamId = this.selected.userData.minnowStreamId as string | undefined;
        if (streamId !== undefined && terrain) {
            const idx = terrain.minnowStreams.findIndex((s) => s.id === streamId);
            if (idx >= 0) {
                const before = terrain.minnowStreams.map((s) => ({
                    ...s,
                    waypoints: s.waypoints.map((pt) => [pt[0] ?? 0, pt[1] ?? 0] as const),
                }));
                terrain.minnowStreams.splice(idx, 1);
                terrain.syncMinnowStreams();
                this.history.push({
                    type: 'minnowStreams',
                    before,
                    after: terrain.minnowStreams.map((s) => ({
                        ...s,
                        waypoints: s.waypoints.map((pt) => [pt[0] ?? 0, pt[1] ?? 0] as const),
                    })),
                });
            }
            this.select(null);
            this.setDirty(true);
            this.syncHistoryButtons();
            return;
        }
        const entry = this.tracked.get(this.selected);
        if (!entry?.saveable || !entry.object.parent) return;
        const parent = entry.object.parent;
        this.select(null);
        parent.remove(entry.object);
        this.tracked.delete(entry.object);
        this.history.push({ type: 'delete', entry, parent });
        this.setDirty(true);
        this.syncHistoryButtons();
    }

    private async saveToDisk(): Promise<void> {
        const zone = this.deps.getZone();
        if (!zone) return;
        const props: PlacedPropSpec[] = [];
        const overrides: Record<string, PropTransformOverride> = {};
        for (const e of this.tracked.values()) {
            if (!e.object.parent) continue;
            if (e.saveable) props.push(serializePlacedProp(e));
            else if (e.dirty && e.object.name) overrides[e.object.name] = serializeOverride(e.object);
        }
        const terrain = zone.terrain;
        this.deps.onBeforeSave?.();
        let questsOk = true;
        if (this.questEditor.isDirty || this.activeTab === 'quests') {
            questsOk = await this.questEditor.save();
        }
        const res = await fetch('/__editor/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                zoneId: zone.id,
                props,
                overrides,
                terrainDelta: terrain?.exportDelta(),
                surfacePaint: terrain?.exportSurfacePaint(),
                saltPaint: terrain?.exportSaltPaint(),
                valleyPaint: terrain?.exportValleyPaint(),
                paddyPaint: terrain?.exportPaddyPaint(),
                grassMask: terrain?.exportGrassMask(),
                fogMask: terrain?.exportFogMask(),
                fogThickness: terrain?.exportFogThickness(),
                transitions: terrain?.exportTransitions(),
                blockedCells: terrain?.exportBlocked(),
                resourceCells: terrain?.exportResources(),
                spawnPoint: terrain?.spawnPoint,
                entrySpawns: terrain?.exportEntrySpawns(),
                moments: terrain?.exportMoments(),
                minnowStreams: terrain?.exportMinnowStreams(),
            }),
        });
        if (res.ok && questsOk) this.setDirty(false);
        else this.deps.onSaveError?.();
        this.saveBtn.textContent = res.ok && questsOk ? 'Saved!' : 'Error';
        window.setTimeout(() => {
            this.saveBtn.textContent = 'Save';
        }, 1300);
    }

    private onKeyDown = (e: KeyboardEvent): void => {
        if (!this.active) return;
        if (
            e.target instanceof HTMLInputElement ||
            e.target instanceof HTMLSelectElement ||
            e.target instanceof HTMLTextAreaElement
        ) {
            return;
        }
        const k = e.key.toLowerCase();
        if ((e.metaKey || e.ctrlKey) && k === 's') {
            e.preventDefault();
            void this.saveToDisk();
            return;
        }
        if ((e.metaKey || e.ctrlKey) && k === 'z') {
            e.preventDefault();
            if (e.shiftKey) this.redo();
            else this.undo();
            return;
        }
        if ((e.metaKey || e.ctrlKey) && k === 'y') {
            e.preventDefault();
            this.redo();
            return;
        }
        if (k === 'g') this.viewport.controls.setMode('translate');
        else if (k === 'r') this.viewport.controls.setMode('rotate');
        else if (k === 's') this.viewport.controls.setMode('scale');
        else if (k === '[' && this.tool !== 'select') this.setBrushRadius(this.brushRadius - 0.4);
        else if (k === ']' && this.tool !== 'select') this.setBrushRadius(this.brushRadius + 0.4);
        else if (k === 'escape') {
            if (this.tool !== 'select') this.setTool('select');
            else this.select(null);
        } else if (k === 'delete' || k === 'backspace') this.deleteSelected();
    };

    // Tiny DOM helpers
    private el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
        const node = document.createElement(tag);
        if (className) node.className = className;
        return node;
    }

    private textEl<K extends keyof HTMLElementTagNameMap>(
        tag: K,
        className: string,
        text: string,
    ): HTMLElementTagNameMap[K] {
        const node = this.el(tag, className);
        node.textContent = text;
        return node;
    }

    private section(label: string): HTMLDivElement {
        const sec = this.el('div', 'lt-section');
        sec.appendChild(this.textEl('div', 'lt-label', label));
        return sec;
    }

    private btn(label: string, className: string, onClick: () => void): HTMLButtonElement {
        const b = this.el('button', className);
        b.type = 'button';
        if (label) b.textContent = label;
        b.addEventListener('click', onClick);
        return b;
    }

    private selectEl(): HTMLSelectElement {
        return this.el('select', 'lt-select');
    }

    private checkbox(label: string, checked: boolean): { label: HTMLLabelElement; input: HTMLInputElement } {
        const wrap = this.el('label', 'lt-check');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = checked;
        wrap.append(input, document.createTextNode(label));
        return { label: wrap, input };
    }

    private setBrushRadius(next: number): void {
        const clamped = Math.round(Math.max(0.4, Math.min(8, next)) * 10) / 10;
        this.brushRadius = clamped;
        this.viewport.brushRing.scale.setScalar(clamped);
        for (const { input, val } of this.brushRadiusBindings) {
            input.value = String(clamped);
            val.textContent = clamped.toFixed(1);
        }
    }

    private brushSizeSlider(): HTMLLabelElement {
        const row = this.slider('Size', 0.4, 8, 0.2, this.brushRadius, (v) => this.setBrushRadius(v));
        const input = row.querySelector('input');
        const val = row.querySelector<HTMLSpanElement>('.lt-slider-val');
        if (input && val) this.brushRadiusBindings.push({ input, val });
        return row;
    }

    private slider(
        label: string,
        min: number,
        max: number,
        step: number,
        value: number,
        onChange: (v: number) => void,
    ): HTMLLabelElement {
        const row = this.el('label', 'lt-slider-row');
        const val = this.textEl('span', 'lt-slider-val', value.toFixed(1));
        const input = document.createElement('input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.value = String(value);
        input.addEventListener('input', () => {
            const v = Number(input.value);
            val.textContent = v.toFixed(1);
            onChange(v);
        });
        row.append(this.textEl('span', 'lt-slider-name', label), input, val);
        return row;
    }
}
