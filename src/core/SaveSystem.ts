import { CLOAK_PALETTES, type CloakId } from '../assets/palettes/cosmetics';

const STORAGE_KEY = 'lowtide_save_v2';
const LEGACY_KEY = 'lowtide_cozy_save_v1';

export interface SaveData {
    version: 2;
    keepsakes: {
        cloakColor: CloakId;
        wearHat: boolean;
    };
    litLanterns: Record<string, boolean>;
    moments: Record<string, boolean>;
}

const DEFAULT_SAVE: SaveData = {
    version: 2,
    keepsakes: {
        cloakColor: 'terracotta',
        wearHat: true
    },
    litLanterns: {
        'terrace:0': true,
        'terrace:1': false,
        'terrace:2': false,
        'terrace:3': false
    },
    moments: {
        lantern: false,
        pavilion: false,
        islet: false,
        water: false
    }
};

export function loadSaveData(): SaveData {
    const result: SaveData = {
        version: 2,
        keepsakes: { ...DEFAULT_SAVE.keepsakes },
        litLanterns: { ...DEFAULT_SAVE.litLanterns },
        moments: { ...DEFAULT_SAVE.moments }
    };

    try {
        const rawV2 = localStorage.getItem(STORAGE_KEY);
        if (rawV2) {
            const parsed = JSON.parse(rawV2);
            if (parsed.keepsakes?.cloakColor && CLOAK_PALETTES[parsed.keepsakes.cloakColor as CloakId]) {
                result.keepsakes.cloakColor = parsed.keepsakes.cloakColor;
            }
            if (typeof parsed.keepsakes?.wearHat === 'boolean') {
                result.keepsakes.wearHat = parsed.keepsakes.wearHat;
            }
            if (parsed.litLanterns && typeof parsed.litLanterns === 'object') {
                Object.assign(result.litLanterns, parsed.litLanterns);
            }
            if (parsed.moments && typeof parsed.moments === 'object') {
                Object.assign(result.moments, parsed.moments);
            }
            return result;
        }

        // Seamless migration from prototype v1 saves
        const rawV1 = localStorage.getItem(LEGACY_KEY);
        if (rawV1) {
            const saved = JSON.parse(rawV1);
            if (Array.isArray(saved.litLanterns)) {
                saved.litLanterns.forEach((v: boolean, idx: number) => {
                    result.litLanterns[`terrace:${idx}`] = Boolean(v);
                });
            }
            if (saved.moments && typeof saved.moments === 'object') {
                Object.assign(result.moments, saved.moments);
            }
            if (saved.cloakColor && CLOAK_PALETTES[saved.cloakColor as CloakId]) {
                result.keepsakes.cloakColor = saved.cloakColor;
            }
            if (typeof saved.wearHat === 'boolean') {
                result.keepsakes.wearHat = saved.wearHat;
            }
        }
    } catch {
        // Ignore restricted storage environments
    }

    return result;
}

export function writeSaveData(data: SaveData): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
        // Ignore storage quota/privacy errors
    }
}