import * as THREE from 'three';
import {
    buildHearthKnitOutfitExtras,
    buildHearthKnitOutfitTexture,
} from './hearthKnitOutfit';

export interface OutfitExtrasBuildResult {
    readonly torsoGroup: THREE.Group;
    readonly leftArmGroup?: THREE.Group;
    readonly rightArmGroup?: THREE.Group;
    dispose(): void;
}

export interface CustomOutfitStyleDefinition {
    readonly id: string;
    readonly buildTexture?: () => THREE.CanvasTexture;
    readonly buildExtras?: () => OutfitExtrasBuildResult;
}

const CUSTOM_OUTFIT_REGISTRY: Readonly<Record<string, CustomOutfitStyleDefinition>> = {
    hearthKnit: {
        id: 'hearthKnit',
        buildTexture: buildHearthKnitOutfitTexture,
        buildExtras: buildHearthKnitOutfitExtras,
    },
};

export function getCustomOutfitStyle(outfitId: string): CustomOutfitStyleDefinition | null {
    return CUSTOM_OUTFIT_REGISTRY[outfitId] ?? null;
}
