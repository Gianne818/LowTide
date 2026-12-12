import * as THREE from 'three';

export interface HeadAccessoryBuildResult {
    readonly group: THREE.Group;
    dispose(): void;
}

export interface HeadAccessoryDefinition {
    readonly id: string;
    readonly label: string;
    readonly description: string;
    readonly season?: string;
    readonly order?: number;
    readonly build: () => HeadAccessoryBuildResult;
}

export type HeadAccessoryId = string | null;

// Automatically discover every *.ts file in this folder exporting `headAccessory`
// (avoiding negated globs like `!./HeadAccessory.ts` because Vite 6's glob HMR
// matcher breaks on `!` patterns when new files are added; Vite excludes self).
const accessoryModules = import.meta.glob<{ headAccessory?: HeadAccessoryDefinition }>('./*.ts', {
    eager: true,
});

const registry = new Map<string, HeadAccessoryDefinition>();
for (const mod of Object.values(accessoryModules)) {
    const def = mod?.headAccessory;
    if (def) {
        registry.set(def.id, def);
    }
}

const orderedAccessories: readonly HeadAccessoryDefinition[] = Array.from(registry.values()).sort(
    (a, b) => (a.order ?? 100) - (b.order ?? 100) || a.label.localeCompare(b.label),
);

export function getAvailableHeadAccessories(): readonly HeadAccessoryDefinition[] {
    return orderedAccessories;
}

export function isHeadAccessoryId(value: unknown): value is string {
    return typeof value === 'string' && registry.has(value);
}

export function getHeadAccessoryDefinition(id: string): HeadAccessoryDefinition | null {
    return registry.get(id) ?? null;
}

export function buildHeadAccessory(id: string): HeadAccessoryBuildResult | null {
    const def = registry.get(id);
    return def ? def.build() : null;
}
