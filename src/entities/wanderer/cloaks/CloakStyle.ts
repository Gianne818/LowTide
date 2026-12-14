import * as THREE from 'three';
import {
    buildValleyWeaveCloakExtras,
    buildValleyWeaveCloakTexture,
} from './valleyWeaveCloak';
import {
    buildWinterHearthCloakExtras,
    buildWinterHearthCloakTexture,
} from './winterHearthCloak';

export interface CloakExtrasBuildResult {
    readonly group: THREE.Group;
    dispose(): void;
}

export interface CustomCloakStyleDefinition {
    readonly id: string;
    readonly buildTexture?: () => THREE.CanvasTexture;
    readonly buildExtras?: (options?: { readonly compactHood?: boolean }) => CloakExtrasBuildResult;
}

const CUSTOM_CLOAK_REGISTRY: Readonly<Record<string, CustomCloakStyleDefinition>> = {
    valleyWeave: {
        id: 'valleyWeave',
        buildTexture: buildValleyWeaveCloakTexture,
        buildExtras: buildValleyWeaveCloakExtras,
    },
    winterHearth: {
        id: 'winterHearth',
        buildTexture: buildWinterHearthCloakTexture,
        buildExtras: buildWinterHearthCloakExtras,
    },
};

export function getCustomCloakStyle(cloakId: string): CustomCloakStyleDefinition | null {
    return CUSTOM_CLOAK_REGISTRY[cloakId] ?? null;
}
