import { TIME_CONFIGS, type TimeMode } from '../assets/palettes/timePalettes';

const TIME_ICONS: Record<TimeMode, string> = {
    morning:
        '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    golden:
        '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 10V3M4.93 10.93l1.41 1.41M2 18h2M20 18h2M19.07 10.93l-1.41 1.41M22 22H2M8 18a4 4 0 0 1 8 0"/></svg>',
    dusk:
        '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="9" x2="12" y2="2"/><line x1="2" y1="18" x2="22" y2="18"/></svg>',
    night:
        '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    drizzle:
        '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/><line x1="8" y1="19" x2="8" y2="21"/><line x1="12" y1="17" x2="12" y2="19"/><line x1="16" y1="19" x2="16" y2="21"/></svg>',
};

const AUDIO_ICONS = {
    on: '<svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    off: '<svg class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
};

export interface HudCallbacks {
    readonly onCycleTime: () => void;
    readonly onToggleAudio: () => void;
    readonly onToggleSettings: () => void;
    readonly onToggleJournal: () => void;
    readonly onTriggerAction: () => void;
}

export class HudController {
    private readonly elSubtitle = document.getElementById('hud-subtitle');
    private readonly elTimeLabel = document.getElementById('time-label');
    private readonly elTimeIcon = document.getElementById('time-icon');
    private readonly elTideLabel = document.getElementById('tide-label');
    private readonly elAudioIcon = document.getElementById('audio-icon');
    private readonly elPrompt = document.getElementById('action-prompt');
    private readonly elPromptText = document.getElementById('prompt-text');
    private readonly elMoveHint = document.getElementById('move-hint');
    private readonly elToast = document.getElementById('moment-toast');
    private readonly elToastText = document.getElementById('toast-text');
    private readonly elZoneFade = document.getElementById('zone-fade');

    private toastTimeout: number | null = null;
    private hasMoved = false;

    constructor(callbacks: HudCallbacks) {
        document.getElementById('btn-time')?.addEventListener('click', callbacks.onCycleTime);
        document.getElementById('btn-audio')?.addEventListener('click', callbacks.onToggleAudio);
        document.getElementById('btn-settings')?.addEventListener('click', callbacks.onToggleSettings);
        document.getElementById('btn-journal')?.addEventListener('click', callbacks.onToggleJournal);
        this.elPrompt?.addEventListener('click', callbacks.onTriggerAction);
    }

    public syncTopHud(mode: TimeMode, highTide: boolean, audioEnabled: boolean): void {
        const cfg = TIME_CONFIGS[mode];
        if (this.elTimeLabel) this.elTimeLabel.textContent = cfg.label;
        if (this.elTimeIcon) this.elTimeIcon.innerHTML = TIME_ICONS[mode];
        if (this.elTideLabel) this.elTideLabel.textContent = highTide ? 'High Tide' : 'Low Tide';
        if (this.elSubtitle) {
            this.elSubtitle.innerHTML = `${cfg.label.toUpperCase()} &bull; ${highTide ? 'HIGH TIDE' : 'LOW TIDE'}`;
        }
        if (this.elAudioIcon) {
            this.elAudioIcon.innerHTML = audioEnabled ? AUDIO_ICONS.on : AUDIO_ICONS.off;
        }
    }

    public setActionPrompt(label: string | null): void {
        if (!this.elPrompt || !this.elPromptText) return;
        if (label) {
            this.elPromptText.textContent = label;
            this.elPrompt.classList.remove('prompt-hidden');
            this.elPrompt.classList.add('prompt-visible');
        } else {
            this.elPrompt.classList.remove('prompt-visible');
            this.elPrompt.classList.add('prompt-hidden');
        }
    }

    public markPlayerMoved(): void {
        if (this.hasMoved) return;
        this.hasMoved = true;
        if (this.elMoveHint) this.elMoveHint.style.opacity = '0';
    }

    public showToast(text: string): void {
        if (!this.elToast || !this.elToastText) return;
        this.elToastText.textContent = text;
        this.elToast.classList.remove('toast-hidden');
        this.elToast.classList.add('toast-visible');

        if (this.toastTimeout !== null) window.clearTimeout(this.toastTimeout);
        this.toastTimeout = window.setTimeout(() => {
            this.elToast?.classList.remove('toast-visible');
            this.elToast?.classList.add('toast-hidden');
        }, 3200);
    }

    public setZoneFade(faded: boolean): void {
        this.elZoneFade?.classList.toggle('active', faded);
    }
}