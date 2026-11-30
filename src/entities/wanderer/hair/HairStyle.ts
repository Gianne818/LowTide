import * as THREE from 'three';

export interface HairStyleBuildResult {
    readonly group: THREE.Group;
    dispose(): void;
}

export type HairStyleBuilder = (material: THREE.Material) => HairStyleBuildResult;

export interface HairStyleDefinition {
    readonly id: string;
    readonly label: string;
    readonly description: string;
    readonly order?: number;
    readonly build: HairStyleBuilder;
}

export const DEFAULT_HAIR_ID = 'twoBlockCurtain';

const NONE_HAIR_STYLE: HairStyleDefinition = {
    id: 'none',
    label: 'None',
    description: 'Bare spirit crown',
    order: 999,
    build: () => ({
        group: new THREE.Group(),
        dispose() {},
    }),
};

// Automatically discover every *.ts file in this folder exporting `hairStyle`
// (avoiding negated globs like `!./HairStyle.ts` because Vite 6's glob HMR
// matcher breaks on `!` patterns when new files are added; Vite excludes self).
const hairModules = import.meta.glob<{ hairStyle?: HairStyleDefinition }>('./*.ts', {
    eager: true,
});

const registry = new Map<string, HairStyleDefinition>();
for (const mod of Object.values(hairModules)) {
    const def = mod?.hairStyle;
    if (def) {
        registry.set(def.id, def);
    }
}
if (!registry.has(NONE_HAIR_STYLE.id)) {
    registry.set(NONE_HAIR_STYLE.id, NONE_HAIR_STYLE);
}

const orderedStyles: readonly HairStyleDefinition[] = Array.from(registry.values()).sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100) || a.label.localeCompare(b.label),
);

export function getAvailableHairStyles(): readonly HairStyleDefinition[] {
    return orderedStyles;
}

export function isHairId(value: unknown): value is string {
    return typeof value === 'string' && registry.has(value);
}

export function getHairStyleDefinition(id: string): HairStyleDefinition {
    return registry.get(id) ?? registry.get(DEFAULT_HAIR_ID) ?? NONE_HAIR_STYLE;
}

export function buildHairStyle(id: string, material: THREE.Material): HairStyleBuildResult {
    return getHairStyleDefinition(id).build(material);
}
