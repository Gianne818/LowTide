import {
    getQuestTemplates,
    getScopedZoneStats,
    setQuestTemplates,
    type QuestGuideTarget,
    type QuestObjective,
    type QuestRequires,
    type QuestTemplateSpec,
    type WispRegion,
} from '../core/QuestSystem';
import type { ZoneId } from '../zones/ZoneTypes';

export interface QuestEditorHost {
    readonly getZones: () => readonly { readonly id: ZoneId; readonly name: string }[];
    readonly getActiveZoneId: () => ZoneId | null;
    readonly isPickingTarget: () => boolean;
    readonly setPickingTarget: (picking: boolean) => void;
    readonly syncMarker: (pos: { readonly x: number; readonly y?: number; readonly z: number } | null) => void;
    readonly onBeforeSave?: () => void;
    readonly onQuestsChanged?: () => void;
}

type MutableQuest = {
    id: string;
    title: string;
    poeticHint: string;
    guidedMilestone: string;
    detailLabel?: string;
    outsideScopedHint?: string;
    outsideScopedMilestone?: string;
    autoTrack?: boolean;
    requires: {
        activeInZones?: string[];
        excludeInZones?: string[];
        moonLevelMin?: number;
        moonLevelMax?: number;
        tideState?: 'any' | 'high' | 'low';
        waterWalkUnlocked?: boolean;
        coralIsleReached?: boolean;
        coralTeleportUnlocked?: boolean;
        glassFlatsTeleportUnlocked?: boolean;
        valleyTeleportUnlocked?: boolean;
        lunarShardCollected?: boolean;
        valleyBellReady?: boolean;
        requireAllLanternsLitInZones?: string[];
        requireAllLanternsExcludeIds?: string[];
        requireZeroLanternsLitInZones?: string[];
        requireAnyProgressOrInZones?: string[];
        requireLanternLit?: { zoneId: string; lanternId: string; lit: boolean };
        requireWispsReady?: WispRegion;
        requireWispsOffered?: WispRegion;
        requireVisitedZones?: string[];
        requireNotVisitedZones?: string[];
        requireWatchtowerBellsRung?: string[];
        requireCompletedQuests?: string[];
    };
    objective: {
        kind: QuestObjective['kind'];
        scopedZones?: string[];
        excludeLanternIds?: string[];
        lanternId?: string;
        eventKey?: string;
        wispRegion?: WispRegion;
        requiredCount?: number;
    };
    guide: {
        canGuide: boolean;
        costStarlight?: number;
        target: {
            kind: QuestGuideTarget['kind'];
            zoneId?: string;
            x?: number;
            y?: number;
            z?: number;
            lanternId?: string;
        };
    };
};

function toMutable(q: QuestTemplateSpec): MutableQuest {
    return {
        id: q.id,
        title: q.title,
        poeticHint: q.poeticHint,
        guidedMilestone: q.guidedMilestone,
        detailLabel: q.detailLabel,
        outsideScopedHint: q.outsideScopedHint,
        outsideScopedMilestone: q.outsideScopedMilestone,
        autoTrack: Boolean(q.autoTrack),
        requires: { ...(q.requires ?? {}) } as MutableQuest['requires'],
        objective: {
            kind: q.objective?.kind ?? 'none',
            scopedZones: q.objective?.scopedZones ? [...q.objective.scopedZones] : [],
            excludeLanternIds: q.objective?.excludeLanternIds ? [...q.objective.excludeLanternIds] : undefined,
            lanternId: q.objective?.lanternId,
            eventKey: q.objective?.eventKey,
            wispRegion: q.objective?.wispRegion,
            requiredCount: q.objective?.requiredCount,
        },
        guide: {
            canGuide: Boolean(q.guide?.canGuide),
            costStarlight: q.guide?.costStarlight ?? 0,
            target: {
                kind: q.guide?.target.kind ?? 'none',
                zoneId: q.guide?.target.zoneId,
                x: q.guide?.target.x,
                y: q.guide?.target.y,
                z: q.guide?.target.z,
                lanternId: q.guide?.target.lanternId,
            },
        },
    };
}

function cleanQuestForSave(q: MutableQuest): QuestTemplateSpec {
    const req: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(q.requires)) {
        if (v === undefined || v === 'any') continue;
        if (Array.isArray(v) && v.length === 0) continue;
        req[k] = v;
    }

    const obj: Record<string, unknown> = { kind: q.objective.kind };
    if (q.objective.scopedZones && q.objective.scopedZones.length > 0) {
        obj.scopedZones = [...q.objective.scopedZones];
    }
    if (q.objective.excludeLanternIds && q.objective.excludeLanternIds.length > 0) {
        obj.excludeLanternIds = [...q.objective.excludeLanternIds];
    }
    if (q.objective.lanternId?.trim()) obj.lanternId = q.objective.lanternId.trim();
    if (q.objective.eventKey?.trim()) obj.eventKey = q.objective.eventKey.trim();
    if (q.objective.wispRegion) obj.wispRegion = q.objective.wispRegion;
    if (typeof q.objective.requiredCount === 'number' && q.objective.requiredCount > 0) {
        obj.requiredCount = q.objective.requiredCount;
    }

    const target: Record<string, unknown> = { kind: q.guide.target.kind };
    if (q.guide.target.zoneId) target.zoneId = q.guide.target.zoneId;
    if (q.guide.target.kind === 'point') {
        target.x = Math.round((q.guide.target.x ?? 0) * 100) / 100;
        target.y = Math.round((q.guide.target.y ?? 1.2) * 100) / 100;
        target.z = Math.round((q.guide.target.z ?? 0) * 100) / 100;
    }
    if (q.guide.target.kind === 'lanternId' && q.guide.target.lanternId?.trim()) {
        target.lanternId = q.guide.target.lanternId.trim();
    }

    return {
        id: q.id.trim() || `quest_${Date.now().toString(36)}`,
        title: q.title.trim() || 'Untitled Quest',
        poeticHint: q.poeticHint.trim() || 'Explore the waters',
        guidedMilestone: q.guidedMilestone.trim() || '',
        ...(q.detailLabel?.trim() ? { detailLabel: q.detailLabel.trim() } : {}),
        ...(q.outsideScopedHint?.trim() ? { outsideScopedHint: q.outsideScopedHint.trim() } : {}),
        ...(q.outsideScopedMilestone?.trim()
            ? { outsideScopedMilestone: q.outsideScopedMilestone.trim() }
            : {}),
        ...(q.autoTrack ? { autoTrack: true } : {}),
        ...(Object.keys(req).length > 0 ? { requires: req as QuestRequires } : {}),
        objective: obj as unknown as QuestObjective,
        guide: {
            canGuide: q.guide.canGuide,
            costStarlight: Math.max(0, Math.round(q.guide.costStarlight ?? 0)),
            target: target as unknown as QuestGuideTarget,
        },
    };
}

const EDITOR_ZONE_MARKER: Record<string, string> = {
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

function formatZoneLabel(z: { readonly id: string; readonly name: string }): string {
    const marker = EDITOR_ZONE_MARKER[z.id];
    return marker ? `${z.name} ${marker}` : z.name;
}

export class QuestEditorPanel {
    public readonly root: HTMLDivElement;
    private readonly host: QuestEditorHost;
    private quests: MutableQuest[] = [];
    private selectedIndex = 0;
    private readonly openDetails = new Set<string>();
    private readonly listWrap: HTMLDivElement;
    private readonly formWrap: HTMLDivElement;
    private readonly saveBtn: HTMLButtonElement;
    private dirty = false;

    constructor(host: QuestEditorHost) {
        this.host = host;
        this.root = document.createElement('div');
        this.root.className = 'lt-pane';

        this.quests = getQuestTemplates().map(toMutable);

        const listSec = this.section('Quests (Evaluated Top-to-Bottom)');
        const btnRow = this.el('div', 'lt-row');
        const addBtn = this.btn('+ New Quest', 'lt-btn lt-btn-primary', () => this.addQuest());
        const dupBtn = this.btn('Duplicate', 'lt-btn', () => this.duplicateSelected());
        this.saveBtn = this.btn('Save Quests', 'lt-btn lt-btn-primary', () => void this.save());
        btnRow.append(addBtn, dupBtn, this.saveBtn);

        this.listWrap = this.el('div', 'lt-card');
        this.listWrap.style.maxHeight = '160px';
        this.listWrap.style.overflowY = 'auto';
        this.listWrap.style.gap = '4px';

        listSec.append(btnRow, this.listWrap);

        this.formWrap = this.el('div', 'lt-section');
        this.root.append(listSec, this.formWrap);

        this.render();
    }

    public get isDirty(): boolean {
        return this.dirty;
    }

    public refresh(): void {
        if (!this.dirty) {
            this.quests = getQuestTemplates().map(toMutable);
            this.selectedIndex = Math.max(0, Math.min(this.selectedIndex, this.quests.length - 1));
        }
        this.render();
        this.syncSelectedMarker();
    }

    public onViewportTargetPicked(zoneId: ZoneId, x: number, y: number, z: number): void {
        const q = this.quests[this.selectedIndex];
        if (!q) return;
        q.guide.canGuide = true;
        q.guide.target.kind = 'point';
        q.guide.target.zoneId = zoneId;
        q.guide.target.x = Math.round(x * 100) / 100;
        q.guide.target.y = Math.round((y + 1.2) * 100) / 100;
        q.guide.target.z = Math.round(z * 100) / 100;
        this.host.setPickingTarget(false);
        this.markDirty();
        this.renderForm();
        this.syncSelectedMarker();
    }

    public syncSelectedMarker(): void {
        const q = this.quests[this.selectedIndex];
        const activeZone = this.host.getActiveZoneId();
        if (
            q &&
            q.guide.target.kind === 'point' &&
            q.guide.target.zoneId === activeZone &&
            typeof q.guide.target.x === 'number' &&
            typeof q.guide.target.z === 'number'
        ) {
            this.host.syncMarker({
                x: q.guide.target.x,
                y: q.guide.target.y ?? 1.2,
                z: q.guide.target.z,
            });
        } else {
            this.host.syncMarker(null);
        }
    }

    private markDirty(): void {
        this.dirty = true;
        this.saveBtn.textContent = 'Save Quests*';
        setQuestTemplates(this.quests.map(cleanQuestForSave));
        this.host.onQuestsChanged?.();
    }

    private addQuest(): void {
        const activeZone = this.host.getActiveZoneId() ?? 'terraceMeadow';
        const q: MutableQuest = {
            id: `quest_${Date.now().toString(36)}`,
            title: 'New Quest',
            poeticHint: 'Follow the moonlit tide',
            guidedMilestone: 'Describe what the player should discover.',
            requires: {},
            objective: { kind: 'none', scopedZones: [activeZone] },
            guide: {
                canGuide: false,
                costStarlight: 0,
                target: { kind: 'none', zoneId: activeZone },
            },
        };
        this.quests.push(q);
        this.selectedIndex = this.quests.length - 1;
        this.markDirty();
        this.render();
    }

    private duplicateSelected(): void {
        const cur = this.quests[this.selectedIndex];
        if (!cur) return;
        const copy = structuredClone(cur);
        copy.id = `${cur.id}_copy`;
        copy.title = `${cur.title} (Copy)`;
        this.quests.splice(this.selectedIndex + 1, 0, copy);
        this.selectedIndex++;
        this.markDirty();
        this.render();
    }

    private moveSelected(delta: number): void {
        const next = this.selectedIndex + delta;
        if (next < 0 || next >= this.quests.length) return;
        const [item] = this.quests.splice(this.selectedIndex, 1);
        this.quests.splice(next, 0, item!);
        this.selectedIndex = next;
        this.markDirty();
        this.render();
    }

    private deleteSelected(): void {
        if (!this.quests[this.selectedIndex]) return;
        this.quests.splice(this.selectedIndex, 1);
        this.selectedIndex = Math.max(0, Math.min(this.selectedIndex, this.quests.length - 1));
        this.markDirty();
        this.render();
    }

    public async save(): Promise<boolean> {
        const cleaned = this.quests.map(cleanQuestForSave);
        setQuestTemplates(cleaned);
        this.host.onBeforeSave?.();
        this.saveBtn.textContent = 'Saving...';
        let ok = false;
        try {
            const res = await fetch('/__editor/save-quests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quests: cleaned }),
            });
            if (res.ok) {
                ok = true;
                this.dirty = false;
                this.saveBtn.textContent = 'Saved!';
            } else {
                this.saveBtn.textContent = 'Error';
            }
        } catch {
            this.saveBtn.textContent = 'Error';
        }
        window.setTimeout(() => {
            this.saveBtn.textContent = this.dirty ? 'Save Quests*' : 'Save Quests';
        }, 1200);
        return ok;
    }

    private render(): void {
        this.listWrap.replaceChildren();
        this.quests.forEach((q, idx) => {
            const row = this.el('div', 'lt-row');
            const btn = this.btn(`${idx + 1}. ${q.title || q.id}`, 'lt-btn', () => {
                this.selectedIndex = idx;
                this.host.setPickingTarget(false);
                this.render();
                this.syncSelectedMarker();
            });
            btn.style.flex = '1';
            btn.style.textAlign = 'left';
            btn.style.overflow = 'hidden';
            btn.style.textOverflow = 'ellipsis';
            btn.style.whiteSpace = 'nowrap';
            if (idx === this.selectedIndex) btn.classList.add('active');
            row.appendChild(btn);
            this.listWrap.appendChild(row);
        });
        this.renderForm();
    }

    private renderForm(): void {
        this.formWrap.replaceChildren();
        const q = this.quests[this.selectedIndex];
        if (!q) {
            this.formWrap.appendChild(this.textEl('div', 'lt-hint', 'No quests. Click "+ New Quest".'));
            return;
        }

        const orderRow = this.el('div', 'lt-row');
        orderRow.append(
            this.btn('↑ Up', 'lt-btn', () => this.moveSelected(-1)),
            this.btn('↓ Down', 'lt-btn', () => this.moveSelected(1)),
            this.btn('Delete', 'lt-btn lt-btn-danger', () => this.deleteSelected()),
        );
        this.formWrap.appendChild(orderRow);

        // --- Identity & Copy ---
        const copyCard = this.el('div', 'lt-card');
        copyCard.append(
            this.textField('ID', q.id, (v) => {
                q.id = v;
                this.markDirty();
            }),
            this.textField('Title', q.title, (v) => {
                q.title = v;
                const activeListBtn = this.listWrap.children[this.selectedIndex]?.querySelector('button');
                if (activeListBtn) activeListBtn.textContent = `${this.selectedIndex + 1}. ${v || q.id}`;
                this.markDirty();
            }),
            this.textField('Poetic Hint', q.poeticHint, (v) => {
                q.poeticHint = v;
                this.markDirty();
            }),
            this.textField('Milestone', q.guidedMilestone, (v) => {
                q.guidedMilestone = v;
                this.markDirty();
            }),
            this.textField('Detail Label', q.detailLabel ?? '', (v) => {
                q.detailLabel = v || undefined;
                this.markDirty();
            }),
            this.textField('Outside Scoped Hint', q.outsideScopedHint ?? '', (v) => {
                q.outsideScopedHint = v || undefined;
                this.markDirty();
            }),
            this.textField('Outside Scoped Milestone', q.outsideScopedMilestone ?? '', (v) => {
                q.outsideScopedMilestone = v || undefined;
                this.markDirty();
            }),
        );
        const autoTrackCb = this.checkbox('Auto-Track When Unlocked', Boolean(q.autoTrack));
        autoTrackCb.input.addEventListener('change', () => {
            q.autoTrack = autoTrackCb.input.checked;
            this.markDirty();
        });
        copyCard.appendChild(autoTrackCb.label);
        this.formWrap.append(this.textEl('div', 'lt-section-title', 'Quest Text'), copyCard);

        // --- Objective & Scoped Zones (Auto-Detect) ---
        const objCard = this.el('div', 'lt-card');
        const objKindSel = this.selectEl();
        for (const [val, label] of [
            ['none', 'None (Flag / Milestone only)'],
            ['reachZone', 'Reach Zone(s) (Ends Once Visited)'],
            ['watchtowerBell', 'Ring Watchtower Bell(s) (Scoped Zones)'],
            ['lanterns', 'Light Lanterns (Auto-Detect Scoped Zones)'],
            ['wisps', 'Gather Wisps (Auto-Detect Scoped Zones)'],
            ['lanternId', 'Specific Lantern ID'],
            ['eventFlag', 'Complete on Game Milestone / Event'],
        ] as const) {
            objKindSel.add(new Option(label, val));
        }
        objKindSel.value = q.objective.kind;
        objKindSel.addEventListener('change', () => {
            q.objective.kind = objKindSel.value as QuestObjective['kind'];
            this.markDirty();
            this.renderForm();
        });
        objCard.appendChild(this.labeledRow('Objective', objKindSel));

        const scopedZones = q.objective.scopedZones ?? [];
        const statsBadge = this.textEl('div', 'lt-hint', '');
        statsBadge.style.color = '#e9c983';
        const updateStatsBadge = (zones: readonly string[]): void => {
            const stats = getScopedZoneStats(zones, q.objective.excludeLanternIds);
            statsBadge.textContent = `Auto-detected in ${zones.length} scoped zone(s): ${stats.lanterns} lanterns · ${stats.wisps} wisps`;
        };
        updateStatsBadge(scopedZones);
        objCard.appendChild(statsBadge);

        objCard.appendChild(
            this.zoneMultiPicker('Scoped Zones (Counted & Checked)', scopedZones, (next) => {
                q.objective.scopedZones = next;
                updateStatsBadge(next);
                this.markDirty();
            }),
        );

        if (q.objective.kind === 'wisps') {
            const regSel = this.selectEl();
            regSel.add(new Option('Scoped Zones Only (No Shrine Link)', ''));
            regSel.add(new Option('Coral Isle Shrine Region', 'coral'));
            regSel.add(new Option('Glass Flats Shrine Region', 'glass'));
            regSel.add(new Option('Sunken Valley Shrine Region', 'valley'));
            regSel.value = q.objective.wispRegion ?? '';
            regSel.addEventListener('change', () => {
                q.objective.wispRegion = (regSel.value || undefined) as WispRegion | undefined;
                this.markDirty();
            });
            objCard.appendChild(this.labeledRow('Wisp Region', regSel));
        }

        if (q.objective.kind === 'lanternId') {
            objCard.appendChild(
                this.textField('Lantern ID', q.objective.lanternId ?? '', (v) => {
                    q.objective.lanternId = v || undefined;
                    this.markDirty();
                }),
            );
        }

        if (q.objective.kind === 'eventFlag') {
            const presetSel = this.selectEl();
            const presets: Array<[string, string]> = [
                ['', '-- Pick a Milestone Preset --'],
                ['deepTide', 'Deep Tide Drawn'],
                ['lowTide', 'Low Tide Active'],
                ['waterWalkUnlocked', 'Water Walk Unlocked'],
                ['coralTeleportUnlocked', 'Coral Isle Wayfinder Unlocked'],
                ['glassFlatsTeleportUnlocked', 'Glass Flats Wayfinder Unlocked'],
                ['valleyTeleportUnlocked', 'Sunken Valley Wayfinder Unlocked'],
                ['lunarShardCollected', 'Lunar Shard Collected'],
                ['moonLevel:2', 'Reached Moon Level 2'],
                ['moonLevel:3', 'Reached Moon Level 3'],
                ['moonLevel:4', 'Reached Moon Level 4'],
            ];
            for (const [val, label] of presets) presetSel.add(new Option(label, val));
            presetSel.value = presets.some(([v]) => v === (q.objective.eventKey ?? ''))
                ? (q.objective.eventKey ?? '')
                : '';
            const customInput = this.el('input', 'lt-input');
            customInput.placeholder = 'e.g. deepTide, moment:<id>, instrument:<id>';
            customInput.value = q.objective.eventKey ?? '';
            presetSel.addEventListener('change', () => {
                if (presetSel.value) {
                    q.objective.eventKey = presetSel.value;
                    customInput.value = presetSel.value;
                    this.markDirty();
                }
            });
            customInput.addEventListener('input', () => {
                q.objective.eventKey = customInput.value || undefined;
                this.markDirty();
            });
            objCard.append(
                this.labeledRow('Event Preset', presetSel),
                this.labeledRow('Event Key', customInput),
            );
        }

        if (
            q.objective.kind === 'lanterns' ||
            q.objective.kind === 'wisps' ||
            q.objective.kind === 'watchtowerBell'
        ) {
            objCard.appendChild(
                this.numField(
                    'Required Override (0 = Auto)',
                    q.objective.requiredCount ?? 0,
                    0,
                    99,
                    1,
                    (v) => {
                        q.objective.requiredCount = v > 0 ? Math.round(v) : undefined;
                        this.markDirty();
                    },
                ),
            );
        }
        this.formWrap.append(this.textEl('div', 'lt-section-title', 'Objective & Scoped Zones'), objCard);

        // --- Moon Guide & Cost ---
        const guideCard = this.el('div', 'lt-card');
        const guideToggle = this.checkbox('Enable Moon Guide', q.guide.canGuide);
        guideToggle.input.addEventListener('change', () => {
            q.guide.canGuide = guideToggle.input.checked;
            this.markDirty();
            this.renderForm();
        });
        guideCard.appendChild(guideToggle.label);

        guideCard.appendChild(
            this.numField('Starlight Cost (0 = Free)', q.guide.costStarlight ?? 0, 0, 20, 1, (v) => {
                q.guide.costStarlight = Math.max(0, Math.round(v));
                this.markDirty();
            }),
        );

        const targetKindSel = this.selectEl();
        for (const [val, label] of [
            ['none', 'None'],
            ['point', 'Custom 3D Point (Pick in Viewport)'],
            ['nearestUnlitLantern', 'Nearest Unlit Lantern (Scoped)'],
            ['nearestWisp', 'Nearest Wisp (Scoped)'],
            ['zoneTransition', 'Zone Exit / Auto-Route to Zone'],
            ['bell', 'Terrace Pavilion Bell'],
            ['pier', 'Terrace Pier Crossing'],
            ['lanternId', 'Specific Lantern ID'],
        ] as const) {
            targetKindSel.add(new Option(label, val));
        }
        targetKindSel.value = q.guide.target.kind;
        targetKindSel.addEventListener('change', () => {
            q.guide.target.kind = targetKindSel.value as QuestGuideTarget['kind'];
            if (q.guide.target.kind !== 'point') this.host.setPickingTarget(false);
            this.markDirty();
            this.renderForm();
            this.syncSelectedMarker();
        });
        guideCard.appendChild(this.labeledRow('Guide Target', targetKindSel));

        if (
            q.guide.target.kind === 'point' ||
            q.guide.target.kind === 'zoneTransition' ||
            q.guide.target.kind === 'nearestUnlitLantern' ||
            q.guide.target.kind === 'nearestWisp' ||
            q.guide.target.kind === 'lanternId'
        ) {
            const tzSel = this.selectEl();
            tzSel.add(new Option('(None / Current)', ''));
            const sortedZones = [...this.host.getZones()].sort((a, b) =>
                formatZoneLabel(a).localeCompare(formatZoneLabel(b)),
            );
            for (const z of sortedZones) {
                tzSel.add(new Option(formatZoneLabel(z), z.id));
            }
            tzSel.value = q.guide.target.zoneId ?? '';
            tzSel.addEventListener('change', () => {
                q.guide.target.zoneId = tzSel.value || undefined;
                this.markDirty();
                this.syncSelectedMarker();
            });
            guideCard.appendChild(this.labeledRow('Target Zone', tzSel));
        }

        if (q.guide.target.kind === 'point') {
            const pickBtn = this.btn(
                this.host.isPickingTarget() ? 'Click in 3D Viewport...' : 'Pick Target in 3D',
                this.host.isPickingTarget() ? 'lt-btn lt-btn-primary active' : 'lt-btn lt-btn-primary',
                () => {
                    this.host.setPickingTarget(!this.host.isPickingTarget());
                    this.renderForm();
                },
            );
            guideCard.appendChild(pickBtn);
            guideCard.append(
                this.numField('Target X', q.guide.target.x ?? 0, -60, 60, 0.1, (v) => {
                    q.guide.target.x = v;
                    this.markDirty();
                    this.syncSelectedMarker();
                }),
                this.numField('Target Y', q.guide.target.y ?? 1.2, -10, 30, 0.1, (v) => {
                    q.guide.target.y = v;
                    this.markDirty();
                    this.syncSelectedMarker();
                }),
                this.numField('Target Z', q.guide.target.z ?? 0, -60, 60, 0.1, (v) => {
                    q.guide.target.z = v;
                    this.markDirty();
                    this.syncSelectedMarker();
                }),
            );
        }

        if (q.guide.target.kind === 'lanternId') {
            guideCard.appendChild(
                this.textField('Target Lantern ID', q.guide.target.lanternId ?? '', (v) => {
                    q.guide.target.lanternId = v || undefined;
                    this.markDirty();
                }),
            );
        }
        this.formWrap.append(this.textEl('div', 'lt-section-title', 'Moon Guide & Cost'), guideCard);

        // --- Prerequisites ---
        const reqCard = this.el('div', 'lt-card');
        reqCard.append(
            this.numField('Min Moon Lv (0 = Any)', q.requires.moonLevelMin ?? 0, 0, 4, 1, (v) => {
                q.requires.moonLevelMin = v > 0 ? Math.round(v) : undefined;
                this.markDirty();
            }),
            this.numField('Max Moon Lv (0 = Any)', q.requires.moonLevelMax ?? 0, 0, 4, 1, (v) => {
                q.requires.moonLevelMax = v > 0 ? Math.round(v) : undefined;
                this.markDirty();
            }),
        );

        const tideSel = this.selectEl();
        tideSel.add(new Option('Any Tide', 'any'));
        tideSel.add(new Option('High Tide Only', 'high'));
        tideSel.add(new Option('Low Tide Only', 'low'));
        tideSel.value = q.requires.tideState ?? 'any';
        tideSel.addEventListener('change', () => {
            q.requires.tideState = tideSel.value === 'any' ? undefined : (tideSel.value as 'high' | 'low');
            this.markDirty();
        });
        reqCard.appendChild(this.labeledRow('Tide State', tideSel));

        const triFlags: Array<[keyof MutableQuest['requires'], string]> = [
            ['waterWalkUnlocked', 'Water Walk'],
            ['coralIsleReached', 'Coral Reached'],
            ['coralTeleportUnlocked', 'Coral Teleport'],
            ['glassFlatsTeleportUnlocked', 'Glass Teleport'],
            ['valleyTeleportUnlocked', 'Valley Teleport'],
            ['lunarShardCollected', 'Lunar Shard'],
            ['valleyBellReady', 'Valley Bell Ready'],
        ];
        for (const [key, label] of triFlags) {
            const sel = this.selectEl();
            sel.add(new Option('Any', 'any'));
            sel.add(new Option('Required (True)', 'true'));
            sel.add(new Option('Not Yet (False)', 'false'));
            const cur = q.requires[key];
            sel.value = cur === true ? 'true' : cur === false ? 'false' : 'any';
            sel.addEventListener('change', () => {
                (q.requires as Record<string, unknown>)[key] =
                    sel.value === 'true' ? true : sel.value === 'false' ? false : undefined;
                this.markDirty();
            });
            reqCard.appendChild(this.labeledRow(label, sel));
        }

        reqCard.append(
            this.zoneMultiPicker('Active Only In Zones', q.requires.activeInZones ?? [], (next) => {
                q.requires.activeInZones = next;
                this.markDirty();
            }),
            this.zoneMultiPicker('Hide In Zones', q.requires.excludeInZones ?? [], (next) => {
                q.requires.excludeInZones = next;
                this.markDirty();
            }),
            this.zoneMultiPicker(
                'Require All Lanterns Lit In',
                q.requires.requireAllLanternsLitInZones ?? [],
                (next) => {
                    q.requires.requireAllLanternsLitInZones = next;
                    this.markDirty();
                },
            ),
            this.zoneMultiPicker(
                'Require Zone(s) Reached',
                q.requires.requireVisitedZones ?? [],
                (next) => {
                    q.requires.requireVisitedZones = next;
                    this.markDirty();
                },
            ),
            this.zoneMultiPicker(
                'Require Zone(s) NOT Reached',
                q.requires.requireNotVisitedZones ?? [],
                (next) => {
                    q.requires.requireNotVisitedZones = next;
                    this.markDirty();
                },
            ),
            this.zoneMultiPicker(
                'Require Watchtower Bell(s) Rung',
                q.requires.requireWatchtowerBellsRung ?? [],
                (next) => {
                    q.requires.requireWatchtowerBellsRung = next;
                    this.markDirty();
                },
            ),
            this.questMultiPicker(
                'Require Quests Completed',
                q.id,
                q.requires.requireCompletedQuests ?? [],
                (next) => {
                    q.requires.requireCompletedQuests = next;
                    this.markDirty();
                },
            ),
        );

        this.formWrap.append(this.textEl('div', 'lt-section-title', 'Prerequisites & Unlock Rules'), reqCard);
    }

    private zoneMultiPicker(
        title: string,
        selected: readonly string[],
        onChange: (next: string[]) => void,
    ): HTMLElement {
        const det = document.createElement('details');
        if (this.openDetails.has(title)) det.open = true;
        det.addEventListener('toggle', () => {
            if (det.open) this.openDetails.add(title);
            else this.openDetails.delete(title);
        });
        const sum = document.createElement('summary');
        sum.className = 'lt-hint';
        sum.style.cursor = 'pointer';
        sum.textContent = `${title} (${selected.length})`;
        det.appendChild(sum);

        const wrap = this.el('div', 'lt-grid-2');
        wrap.style.marginTop = '4px';
        wrap.style.gap = '4px';
        const set = new Set(selected);
        const sortedZones = [...this.host.getZones()].sort((a, b) =>
            formatZoneLabel(a).localeCompare(formatZoneLabel(b)),
        );
        for (const z of sortedZones) {
            const cb = this.checkbox(formatZoneLabel(z), set.has(z.id));
            cb.label.style.fontSize = '11px';
            cb.input.addEventListener('change', () => {
                if (cb.input.checked) set.add(z.id);
                else set.delete(z.id);
                sum.textContent = `${title} (${set.size})`;
                onChange([...set]);
            });
            wrap.appendChild(cb.label);
        }
        det.appendChild(wrap);
        return det;
    }

    private questMultiPicker(
        title: string,
        selfId: string,
        selected: readonly string[],
        onChange: (next: string[]) => void,
    ): HTMLElement {
        const det = document.createElement('details');
        if (this.openDetails.has(title)) det.open = true;
        det.addEventListener('toggle', () => {
            if (det.open) this.openDetails.add(title);
            else this.openDetails.delete(title);
        });
        const sum = document.createElement('summary');
        sum.className = 'lt-hint';
        sum.style.cursor = 'pointer';
        sum.textContent = `${title} (${selected.length})`;
        det.appendChild(sum);

        const wrap = this.el('div', 'lt-section');
        wrap.style.marginTop = '4px';
        wrap.style.gap = '3px';
        const set = new Set(selected);
        for (const other of this.quests) {
            if (other.id === selfId) continue;
            const cb = this.checkbox(other.title || other.id, set.has(other.id));
            cb.label.style.fontSize = '11px';
            cb.input.addEventListener('change', () => {
                if (cb.input.checked) set.add(other.id);
                else set.delete(other.id);
                sum.textContent = `${title} (${set.size})`;
                onChange([...set]);
            });
            wrap.appendChild(cb.label);
        }
        det.appendChild(wrap);
        return det;
    }

    private textField(label: string, value: string, onChange: (v: string) => void): HTMLElement {
        const input = this.el('input', 'lt-input');
        input.value = value;
        input.addEventListener('input', () => onChange(input.value));
        return this.labeledRow(label, input);
    }

    private numField(
        label: string,
        value: number,
        min: number,
        max: number,
        step: number,
        onChange: (v: number) => void,
    ): HTMLElement {
        const input = this.el('input', 'lt-input');
        input.type = 'number';
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.value = String(value);
        input.style.width = '84px';
        input.addEventListener('input', () => {
            const n = Number(input.value);
            if (Number.isFinite(n)) onChange(n);
        });
        return this.labeledRow(label, input);
    }

    private labeledRow(label: string, control: HTMLElement): HTMLElement {
        const row = this.el('div', 'lt-row');
        const span = this.textEl('span', 'lt-hint', label);
        span.style.minWidth = '96px';
        control.style.flex = '1';
        row.append(span, control);
        return row;
    }

    private el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        return node;
    }

    private textEl<K extends keyof HTMLElementTagNameMap>(
        tag: K,
        cls: string,
        text: string,
    ): HTMLElementTagNameMap[K] {
        const node = this.el(tag, cls);
        node.textContent = text;
        return node;
    }

    private section(title: string): HTMLDivElement {
        const sec = this.el('div', 'lt-section');
        sec.appendChild(this.textEl('div', 'lt-section-title', title));
        return sec;
    }

    private btn(label: string, cls: string, onClick: () => void): HTMLButtonElement {
        const b = this.el('button', cls);
        b.type = 'button';
        b.textContent = label;
        b.addEventListener('click', onClick);
        return b;
    }

    private selectEl(): HTMLSelectElement {
        return this.el('select', 'lt-select');
    }

    private checkbox(
        labelText: string,
        checked: boolean,
    ): { label: HTMLLabelElement; input: HTMLInputElement } {
        const label = this.el('label', 'lt-check');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = checked;
        label.append(input, document.createTextNode(labelText));
        return { label, input };
    }
}
