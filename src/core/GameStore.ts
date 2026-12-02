import { TIME_MODES, type TimeMode } from '../assets/palettes/timePalettes';
import type { CloakId } from '../assets/palettes/cosmetics';
import type { MomentEntry } from '../zones/ZoneTypes';
import { EventBus } from './EventBus';
import { loadSaveData, writeSaveData } from './SaveSystem';

export interface SoundMix {
    waves: number;
    breeze: number;
    chimes: number;
    nature: number;
    sfx: number;
}

export class GameStore {
    timeIndex = 0;
    highTide = false;
    tideY = 0.0;
    targetTideY = 0.0;

    followCamera = false;
    cameraZoom = 1.0;
    targetZoom = 1.0;
    orbitYawOffset = 0.0;
    targetOrbitYaw = 0.0;

    cloakColor: CloakId;
    wearHat: boolean;

    audioEnabled = true;
    mix: SoundMix = { waves: 0.7, breeze: 0.55, chimes: 0.6, nature: 0.65, sfx: 0.75 };

    litLanterns: Record<string, boolean>;
    moments: Record<string, boolean>;
    activeMoments: MomentEntry[] = [];
    hasMoved = false;

    constructor(private bus: EventBus) {
        const saved = loadSaveData();
        this.cloakColor = saved.keepsakes.cloakColor;
        this.wearHat = saved.keepsakes.wearHat;
        this.litLanterns = saved.litLanterns;
        this.moments = saved.moments;
    }

    get currentTimeMode(): TimeMode {
        return TIME_MODES[this.timeIndex];
    }

    cycleTime(): void {
        this.timeIndex = (this.timeIndex + 1) % TIME_MODES.length;
        this.bus.emit('time:changed', this.currentTimeMode);
        this.bus.emit('state:changed');
    }

    setTimeMode(mode: TimeMode): void {
        const idx = TIME_MODES.indexOf(mode);
        if (idx !== -1) {
            this.timeIndex = idx;
            this.bus.emit('time:changed', mode);
            this.bus.emit('state:changed');
        }
    }

    toggleTide(): void {
        this.highTide = !this.highTide;
        this.targetTideY = this.highTide ? 0.36 : 0.0;
        this.bus.emit('tide:changed', this.highTide);
        this.bus.emit('state:changed');
    }

    toggleAudio(): void {
        this.audioEnabled = !this.audioEnabled;
        this.bus.emit('state:changed');
    }

    setZoom(val: number): void {
        this.targetZoom = Math.max(0.8, Math.min(2.2, Math.round(val * 20) / 20));
        this.bus.emit('state:changed');
    }

    setCloak(cloak: CloakId): void {
        this.cloakColor = cloak;
        this.persist();
        this.bus.emit('cosmetics:changed', { cloakColor: this.cloakColor, wearHat: this.wearHat });
        this.bus.emit('state:changed');
    }

    toggleHat(): void {
        this.wearHat = !this.wearHat;
        this.persist();
        this.bus.emit('cosmetics:changed', { cloakColor: this.cloakColor, wearHat: this.wearHat });
        this.bus.emit('state:changed');
    }

    isLanternLit(key: string): boolean {
        return Boolean(this.litLanterns[key]);
    }

    toggleLantern(key: string): boolean {
        const next = !this.litLanterns[key];
        this.litLanterns[key] = next;
        this.persist();
        return next;
    }

    unlockMoment(id: string): boolean {
        if (this.moments[id]) return false;
        this.moments[id] = true;
        this.persist();
        const def = this.activeMoments.find((m) => m.id === id);
        this.bus.emit('moment:unlocked', { id, title: def?.title ?? id });
        this.bus.emit('state:changed');
        return true;
    }

    markMoved(): void {
        if (!this.hasMoved) {
            this.hasMoved = true;
            this.bus.emit('player:moved');
        }
    }

    persist(): void {
        writeSaveData({
            version: 2,
            keepsakes: {
                cloakColor: this.cloakColor,
                wearHat: this.wearHat
            },
            litLanterns: this.litLanterns,
            moments: this.moments
        });
    }
}