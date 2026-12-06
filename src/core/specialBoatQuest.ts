import ifVocalUrl from '../assets/music/If.m4a';
import ifInstrumentalUrl from '../assets/music/If_Instrumental.mp3';
import { getCustomZoneManifest } from '../zones/customZone';
import openShallowsPlacedProps from '../zones/openShallows/placedProps.json';
import terracePlacedProps from '../zones/terraceMeadow/placedProps.json';
import type { ZoneId } from '../zones/ZoneTypes';

export const SPECIAL_BOAT_EMAILS: readonly string[] = [
    'crissamayeconas@gmail.com',
    'test01@gmail.com',
];

export interface SpecialBoatStop {
    readonly key: string;
    readonly zoneId: ZoneId;
    readonly boatId: string;
    readonly zoneLabel: string;
    readonly label: string;
    readonly defaultMessage: string;
}

interface RawPlacedPropLite {
    readonly type?: string;
    readonly specialOnly?: boolean;
    readonly message?: string;
}

const ORDERED_ZONE_FLOW: readonly { readonly zoneId: ZoneId; readonly label: string }[] = [
    { zoneId: 'terraceMeadow', label: 'Terrace Meadow' },
    { zoneId: 'openShallows', label: 'Open Shallows' },
    { zoneId: 'coral_isle_beach', label: 'Coral Isle Beach' },
    { zoneId: 'coral_isle_woods', label: 'Coral Isle Woods' },
    { zoneId: 'coral_isle_threshold', label: 'Coral Isle Threshold' },
    { zoneId: 'glass_flats_shallows', label: 'Outer Glass Shallows' },
    { zoneId: 'glass_flats_beach', label: 'Moonlit Salt Desert' },
    { zoneId: 'glass_flats_basin', label: 'Starlight Mirror Basin' },
    { zoneId: 'glass_flats_zenith', label: 'Zenith Spire' },
];

function extractBuiltinSpecialBoats(raw: unknown): Array<{ id: string; message: string }> {
    const props = Array.isArray(raw)
        ? (raw as RawPlacedPropLite[])
        : ((raw as { props?: RawPlacedPropLite[] })?.props ?? []);
    const out: Array<{ id: string; message: string }> = [];
    for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (p?.type === 'paperBoat' && p.specialOnly) {
            out.push({
                id: `placed_paper_boat_${i + 1}`,
                message: typeof p.message === 'string' ? p.message : '',
            });
        }
    }
    return out;
}

function buildSpecialBoatStops(): SpecialBoatStop[] {
    const customManifest = getCustomZoneManifest();
    const byZone = new Map<
        ZoneId,
        { label: string; boats: readonly { readonly id: string; readonly message: string }[] }
    >();

    byZone.set('terraceMeadow', {
        label: 'Terrace Meadow',
        boats: extractBuiltinSpecialBoats(terracePlacedProps),
    });
    byZone.set('openShallows', {
        label: 'Open Shallows',
        boats: extractBuiltinSpecialBoats(openShallowsPlacedProps),
    });

    for (const zm of customManifest) {
        const boats = zm.specialBoats ?? [];
        if (boats.length > 0) {
            byZone.set(zm.id, { label: zm.name, boats });
        }
    }

    const orderedStops: SpecialBoatStop[] = [];
    const seenZones = new Set<ZoneId>();

    const pushZone = (zoneId: ZoneId, labelOverride?: string): void => {
        if (seenZones.has(zoneId)) return;
        seenZones.add(zoneId);
        const entry = byZone.get(zoneId);
        if (!entry || entry.boats.length === 0) return;
        const zoneLabel = labelOverride ?? entry.label;
        const count = entry.boats.length;
        entry.boats.forEach((b, idx) => {
            orderedStops.push({
                key: `${zoneId}:${b.id}`,
                zoneId,
                boatId: b.id,
                zoneLabel,
                label: count > 1 ? `${zoneLabel} (${idx + 1}/${count})` : zoneLabel,
                defaultMessage: b.message,
            });
        });
    };

    for (const z of ORDERED_ZONE_FLOW) {
        pushZone(z.zoneId, z.label);
    }
    for (const zId of byZone.keys()) {
        pushZone(zId);
    }

    return orderedStops;
}

export const SPECIAL_BOAT_STOPS: readonly SpecialBoatStop[] = buildSpecialBoatStops();

export function makeSpecialBoatKey(zoneId: ZoneId, boatId: string): string {
    return `${zoneId}:${boatId}`;
}

export interface InboxNoteItem {
    readonly id: string;
    readonly title: string;
    readonly message: string;
}

export interface InboxCategoryEntry {
    readonly id: string;
    readonly category: string;
    readonly sender: string;
    readonly subtitle: string;
    readonly replayQuestId?: string;
    readonly receivedAt: number;
    readonly unread: boolean;
    readonly notes: readonly InboxNoteItem[];
}

export function isSpecialBoatEmail(email: string | null | undefined): boolean {
    if (!email) return false;
    const normalized = email.trim().toLowerCase();
    return SPECIAL_BOAT_EMAILS.includes(normalized);
}

/**
 * Persistent music controller for the special Moon Level 3 paper-boat quest.
 * Alternates If.m4a (vocal) and If_Instrumental.mp3 (instrumental) seamlessly
 * across all zone transitions without interruption.
 */
const TRACK_GAP_MS = 3500;

export class SpecialMusicPlayer {
    private vocalAudio: HTMLAudioElement | null = null;
    private instrumentalAudio: HTMLAudioElement | null = null;
    private phase: 'idle' | 'vocal' | 'waiting_instrumental' | 'instrumental' | 'waiting_vocal' =
        'idle';
    private targetVolume = 0.55;
    private enabled = true;
    private fadeRaf = 0;
    private delayTimer = 0;

    public isPlaying(): boolean {
        return this.phase !== 'idle';
    }

    public triggerFromFirstBoat(): void {
        if (this.phase !== 'idle') return;
        this.ensureAudioElements();
        this.playVocalOnce();
    }

    private ensureAudioElements(): void {
        if (!this.vocalAudio) {
            this.vocalAudio = new Audio(ifVocalUrl);
            this.vocalAudio.preload = 'auto';
            this.vocalAudio.loop = false;
            this.vocalAudio.addEventListener('ended', () => {
                if (this.phase !== 'vocal') return;
                this.scheduleNext('waiting_instrumental', () => this.playInstrumentalOnce());
            });
        }
        if (!this.instrumentalAudio) {
            this.instrumentalAudio = new Audio(ifInstrumentalUrl);
            this.instrumentalAudio.preload = 'auto';
            this.instrumentalAudio.loop = false;
            this.instrumentalAudio.addEventListener('ended', () => {
                if (this.phase !== 'instrumental') return;
                this.scheduleNext('waiting_vocal', () => this.playVocalOnce());
            });
        }
    }

    private scheduleNext(
        waitingPhase: 'waiting_instrumental' | 'waiting_vocal',
        startFn: () => void,
    ): void {
        this.phase = waitingPhase;
        if (this.delayTimer) window.clearTimeout(this.delayTimer);
        this.delayTimer = window.setTimeout(() => {
            this.delayTimer = 0;
            if (this.phase !== waitingPhase) return;
            startFn();
        }, TRACK_GAP_MS);
    }

    private playVocalOnce(): void {
        this.ensureAudioElements();
        this.phase = 'vocal';
        if (!this.vocalAudio) return;
        this.vocalAudio.loop = false;
        this.vocalAudio.currentTime = 0;
        this.vocalAudio.volume = 0;
        void this.vocalAudio
            .play()
            .then(() => {
                this.fadeIn(this.vocalAudio!);
            })
            .catch(() => {
                this.phase = 'idle';
            });
    }

    private playInstrumentalOnce(): void {
        this.ensureAudioElements();
        this.phase = 'instrumental';
        if (!this.instrumentalAudio) return;
        this.instrumentalAudio.loop = false;
        this.instrumentalAudio.currentTime = 0;
        this.instrumentalAudio.volume = 0;
        void this.instrumentalAudio
            .play()
            .then(() => {
                this.fadeIn(this.instrumentalAudio!);
            })
            .catch(() => {
                // Keep phase so next user gesture can resume
            });
    }

    private fadeIn(el: HTMLAudioElement): void {
        if (this.fadeRaf) cancelAnimationFrame(this.fadeRaf);
        const start = performance.now();
        const durationMs = 1600;
        const step = (now: number): void => {
            const p = Math.min(1, (now - start) / durationMs);
            const target = this.enabled ? this.targetVolume : 0;
            el.volume = Math.max(0, Math.min(1, target * p));
            if (p < 1) {
                this.fadeRaf = requestAnimationFrame(step);
            } else {
                this.fadeRaf = 0;
            }
        };
        this.fadeRaf = requestAnimationFrame(step);
    }

    public fadeOutAndStop(durationMs = 1500): void {
        if (this.phase === 'idle') return;
        if (this.delayTimer) {
            window.clearTimeout(this.delayTimer);
            this.delayTimer = 0;
        }
        const activeEl =
            this.phase === 'vocal'
                ? this.vocalAudio
                : this.phase === 'instrumental'
                  ? this.instrumentalAudio
                  : null;
        this.phase = 'idle';
        if (!activeEl || activeEl.paused || activeEl.volume <= 0.005) {
            this.stop();
            return;
        }
        if (this.fadeRaf) cancelAnimationFrame(this.fadeRaf);
        const start = performance.now();
        const startVol = activeEl.volume;
        const step = (now: number): void => {
            const p = Math.min(1, (now - start) / durationMs);
            activeEl.volume = Math.max(0, startVol * (1 - p));
            if (p < 1) {
                this.fadeRaf = requestAnimationFrame(step);
            } else {
                this.fadeRaf = 0;
                this.stop();
            }
        };
        this.fadeRaf = requestAnimationFrame(step);
    }

    public syncAudioSettings(enabled: boolean, musicSlider01: number): void {
        this.enabled = enabled;
        const clamped = Math.max(0, Math.min(1, musicSlider01));
        this.targetVolume = clamped <= 0.001 ? 0 : clamped * clamped * 0.72;
        const vol = this.enabled ? this.targetVolume : 0;
        if (this.vocalAudio) this.vocalAudio.volume = vol;
        if (this.instrumentalAudio) this.instrumentalAudio.volume = vol;
    }

    public stop(): void {
        if (this.fadeRaf) {
            cancelAnimationFrame(this.fadeRaf);
            this.fadeRaf = 0;
        }
        if (this.delayTimer) {
            window.clearTimeout(this.delayTimer);
            this.delayTimer = 0;
        }
        this.phase = 'idle';
        if (this.vocalAudio) {
            this.vocalAudio.pause();
            this.vocalAudio.currentTime = 0;
        }
        if (this.instrumentalAudio) {
            this.instrumentalAudio.pause();
            this.instrumentalAudio.currentTime = 0;
        }
    }
}
