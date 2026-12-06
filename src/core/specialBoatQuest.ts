import ifVocalUrl from '../assets/music/If.m4a';
import ifInstrumentalUrl from '../assets/music/If_Instrumental.mp3';
import type { ZoneId } from '../zones/ZoneTypes';

export const SPECIAL_BOAT_EMAILS: readonly string[] = [
    'crissamayeconas@gmail.com',
    'test01@gmail.com',
];

export interface SpecialBoatZoneStop {
    readonly zoneId: ZoneId;
    readonly label: string;
    readonly defaultMessage: string;
}

export const SPECIAL_BOAT_ZONES: readonly SpecialBoatZoneStop[] = [
    {
        zoneId: 'terraceMeadow',
        label: 'Terrace Meadow',
        defaultMessage: 'Where the first lantern woke by the shore — every step since then began right here.',
    },
    {
        zoneId: 'openShallows',
        label: 'Open Shallows',
        defaultMessage: 'Across the quiet tide where we first trusted the water to carry us forward.',
    },
    {
        zoneId: 'coral_isle_beach',
        label: 'Coral Isle Beach',
        defaultMessage: 'Warm sand, drifting shells, and the hush of a new island waiting ahead.',
    },
    {
        zoneId: 'coral_isle_woods',
        label: 'Coral Isle Woods',
        defaultMessage: 'Beneath the lanterns and cedar shade, even the mist felt gentle with you.',
    },
    {
        zoneId: 'coral_isle_threshold',
        label: 'Coral Isle Threshold',
        defaultMessage: 'Standing at the edge of the forest, looking out toward the silver horizon.',
    },
    {
        zoneId: 'glass_flats_shallows',
        label: 'Outer Glass Shallows',
        defaultMessage: 'Sky and sea folding into one mirror beneath our feet.',
    },
    {
        zoneId: 'glass_flats_beach',
        label: 'Moonlit Salt Desert',
        defaultMessage: 'Quiet dunes under moonlight — proof of how far we wandered together.',
    },
    {
        zoneId: 'glass_flats_zenith',
        label: 'Zenith Spire',
        defaultMessage: 'At the highest spire, where the lunar shard caught the last of the stars.',
    },
    {
        zoneId: 'glass_flats_basin',
        label: 'Starlight Mirror Basin',
        defaultMessage: 'All our steps reflected in still water — thank you for walking every tide with me.',
    },
];

export const SPECIAL_BOAT_ZONE_IDS: ReadonlySet<ZoneId> = new Set(
    SPECIAL_BOAT_ZONES.map((z) => z.zoneId),
);

export function isSpecialBoatEmail(email: string | null | undefined): boolean {
    if (!email) return false;
    const normalized = email.trim().toLowerCase();
    return SPECIAL_BOAT_EMAILS.includes(normalized);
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
