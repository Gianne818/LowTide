import { TIME_CONFIGS, type TimeMode } from '../assets/palettes/timePalettes';
import { formatCountdown, type ResourceKind } from '../assets/palettes/cosmetics';
import type { LanternProgress } from '../zones/ZoneTypes';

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

const FULLSCREEN_ICONS = {
    enter: '<svg class="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>',
    exit: '<svg class="w-[17px] h-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>',
};

export interface HudCallbacks {
    readonly onCycleTime: () => void;
    readonly onToggleAudio: () => void;
    readonly onToggleFullscreen: () => void;
    readonly onToggleCustomize: () => void;
    readonly onToggleSettings: () => void;
    readonly onToggleJournal: () => void;
    readonly onTriggerAction: () => void;
    readonly onToggleSprint: () => boolean;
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
    private readonly elSprintBtn = document.getElementById('btn-sprint');
    private readonly elFriendsChatBtn = document.getElementById('btn-friends-chat');
    private readonly elToast = document.getElementById('moment-toast');
    private readonly elToastText = document.getElementById('toast-text');
    private readonly elZoneFade = document.getElementById('zone-fade');
    private readonly elLanternTracker = document.getElementById('lantern-tracker');
    private readonly elLanternsLabel = document.getElementById('lanterns-label');
    private readonly elLanternsDots = document.getElementById('lanterns-dots');
    private readonly elFogClearTracker = document.getElementById('fog-clear-tracker');
    private readonly elFogClearLabel = document.getElementById('fog-clear-label');
    private readonly elHeader = document.querySelector('header');
    private readonly elNav = document.querySelector('nav');
    private readonly elFullscreenBtn = document.getElementById('btn-fullscreen');
    private readonly elFullscreenIcon = document.getElementById('fullscreen-icon');
    private readonly elMobileStick = document.getElementById('mobile-stick');
    private readonly elMobileStickRing = document.getElementById('mobile-stick-ring');
    private readonly elLoading = document.getElementById('loading-screen');
    private readonly elSunmoteCount = document.getElementById('sunmote-count');
    private readonly elStarlightCount = document.getElementById('starlight-count');

    private toastTimeout: number | null = null;
    private resourcePulseTimer: number | null = null;
    private lastFogClearLabel = '';
    private hasMoved = false;
    private mobileAutoHideEnabled = false;
    private mobileHudTimer: number | null = null;
    private isDrawerOpen: () => boolean = () => false;

    constructor(callbacks: HudCallbacks) {
        document.getElementById('btn-time')?.addEventListener('click', callbacks.onCycleTime);
        document.getElementById('btn-audio')?.addEventListener('click', callbacks.onToggleAudio);
        this.elFullscreenBtn?.addEventListener('click', callbacks.onToggleFullscreen);
        document.getElementById('btn-customize')?.addEventListener('click', callbacks.onToggleCustomize);
        document.getElementById('btn-settings')?.addEventListener('click', callbacks.onToggleSettings);
        document.getElementById('btn-journal')?.addEventListener('click', callbacks.onToggleJournal);
        this.elPrompt?.addEventListener('click', callbacks.onTriggerAction);
        this.elSprintBtn?.addEventListener('click', () => {
            this.syncSprint(callbacks.onToggleSprint());
        });

        const bumpHud = (): void => this.revealMobileHud();
        this.elHeader?.addEventListener('click', bumpHud);
        this.elNav?.addEventListener('click', bumpHud);

        const docAny = document as Document & { webkitFullscreenEnabled?: boolean };
        const canFullscreen = Boolean(document.fullscreenEnabled || docAny.webkitFullscreenEnabled);
        if (this.elFullscreenBtn && canFullscreen) {
            this.elFullscreenBtn.classList.remove('hidden');
            this.elFullscreenBtn.classList.add('flex');
            this.syncFullscreen(false);
        }
    }

    public syncTopHud(
        mode: TimeMode,
        highTide: boolean,
        audioEnabled: boolean,
        isRaining = false,
    ): void {
        const cfg = TIME_CONFIGS[mode];
        if (this.elTimeLabel) this.elTimeLabel.textContent = isRaining ? `${cfg.label} · Rain` : cfg.label;
        if (this.elTimeIcon) this.elTimeIcon.innerHTML = isRaining ? TIME_ICONS.drizzle : TIME_ICONS[mode];
        if (this.elTideLabel) this.elTideLabel.textContent = highTide ? 'High Tide' : 'Low Tide';
        if (this.elSubtitle) {
            const rainPart = isRaining ? ' &bull; RAIN' : '';
            this.elSubtitle.innerHTML = `${cfg.label.toUpperCase()}${rainPart} &bull; ${highTide ? 'HIGH TIDE' : 'LOW TIDE'}`;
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

    public syncLanternProgress(progress: LanternProgress | null): void {
        if (!this.elLanternTracker) return;
        if (!progress || progress.total <= 0) {
            this.elLanternTracker.classList.add('hidden');
            this.elLanternTracker.classList.remove('flex');
            return;
        }
        this.elLanternTracker.classList.remove('hidden');
        this.elLanternTracker.classList.add('flex');
        if (this.elLanternsLabel) {
            this.elLanternsLabel.textContent = `Lanterns ${progress.lit}/${progress.total}`;
        }
        if (this.elLanternsDots) {
            const dotCount = Math.min(4, progress.total);
            const perDot = progress.total / dotCount;
            this.elLanternsDots.innerHTML = Array.from({ length: dotCount }, (_, i) => {
                const fill = Math.max(0, Math.min(1, (progress.lit - i * perDot) / perDot));
                if (fill >= 1) return '<span class="moment-dot found"></span>';
                if (fill <= 0) return '<span class="moment-dot"></span>';
                const deg = Math.round(fill * 360);
                return `<span class="moment-dot" style="background:conic-gradient(var(--warm-gold) 0deg ${deg}deg,rgba(255,255,255,0.28) ${deg}deg);box-shadow:0 0 6px rgba(233,201,131,0.45)"></span>`;
            }).join('');
        }
    }

    public syncFogClear(remainingMs: number): void {
        if (!this.elFogClearTracker) return;
        const active = remainingMs > 0;
        const label = active ? `Clear Woods ${formatCountdown(remainingMs)}` : '';
        if (label === this.lastFogClearLabel) return;
        this.lastFogClearLabel = label;
        if (!active) {
            this.elFogClearTracker.classList.add('hidden');
            this.elFogClearTracker.classList.remove('flex');
            return;
        }
        this.elFogClearTracker.classList.remove('hidden');
        this.elFogClearTracker.classList.add('flex');
        if (this.elFogClearLabel) {
            this.elFogClearLabel.textContent = label;
        }
    }

    public syncResources(sunmotes: number, starlight: number, pulseKind?: ResourceKind): void {
        if (this.elSunmoteCount) this.elSunmoteCount.textContent = String(sunmotes);
        if (this.elStarlightCount) this.elStarlightCount.textContent = String(starlight);
        if (!pulseKind) return;

        const target = pulseKind === 'starlight' ? this.elStarlightCount : this.elSunmoteCount;
        this.elSunmoteCount?.classList.remove('resource-bump');
        this.elStarlightCount?.classList.remove('resource-bump');
        target?.classList.add('resource-bump');
        if (this.resourcePulseTimer !== null) window.clearTimeout(this.resourcePulseTimer);
        this.resourcePulseTimer = window.setTimeout(() => {
            this.elSunmoteCount?.classList.remove('resource-bump');
            this.elStarlightCount?.classList.remove('resource-bump');
        }, 220);
    }

    public setMoveHintText(text: string): void {
        if (this.elMoveHint) this.elMoveHint.textContent = text;
    }

    public syncFullscreen(isFullscreen: boolean): void {
        if (this.elFullscreenIcon) {
            this.elFullscreenIcon.innerHTML = isFullscreen
                ? FULLSCREEN_ICONS.exit
                : FULLSCREEN_ICONS.enter;
        }
    }

    public syncSprint(active: boolean): void {
        if (!this.elSprintBtn) return;
        this.elSprintBtn.classList.toggle('is-sprinting', active);
        this.elSprintBtn.setAttribute('aria-pressed', String(active));
    }

    public setCinematicMode(active: boolean): void {
        this.elHeader?.classList.toggle('hud-cinematic-hidden', active);
        this.elNav?.classList.toggle('hud-cinematic-hidden', active);
        this.elMoveHint?.classList.toggle('hud-cinematic-hidden', active);
        this.elMobileStick?.classList.toggle('hud-cinematic-hidden', active);
        this.elSprintBtn?.classList.toggle('hud-cinematic-hidden', active);
        this.elFriendsChatBtn?.classList.toggle('hud-cinematic-hidden', active);
        if (active) this.setActionPrompt(null);
    }

    public setInterfaceOpen(open: boolean, hideJoystick = true): void {
        this.elHeader?.classList.toggle('hud-interface-hidden', open);
        this.elNav?.classList.toggle('hud-interface-hidden', open);
        this.elMoveHint?.classList.toggle('hud-interface-hidden', open);
        this.elMobileStick?.classList.toggle('hud-interface-hidden', open && hideJoystick);
        this.elSprintBtn?.classList.toggle('hud-interface-hidden', open);
        this.elFriendsChatBtn?.classList.toggle('hud-interface-hidden', open);
        if (open) this.setActionPrompt(null);
    }

    public setZoneFade(faded: boolean): void {
        this.elZoneFade?.classList.toggle('active', faded);
    }

    public dismissLoadingScreen(): void {
        if (!this.elLoading || this.elLoading.classList.contains('is-done')) return;
        this.elLoading.classList.add('is-done');
        window.setTimeout(() => {
            if (this.elLoading) this.elLoading.style.display = 'none';
        }, 700);
    }

    public enableMobileAutoHide(isDrawerOpen: () => boolean): void {
        this.mobileAutoHideEnabled = true;
        this.isDrawerOpen = isDrawerOpen;
        this.revealMobileHud();
    }

    private setMobileHudHidden(hidden: boolean): void {
        this.elHeader?.classList.toggle('hud-mobile-hidden', hidden);
        this.elNav?.classList.toggle('hud-mobile-hidden', hidden);
        this.elMobileStickRing?.classList.toggle('hud-mobile-hidden', hidden);
    }

    public revealMobileHud(durationMs = 4000): void {
        if (!this.mobileAutoHideEnabled) return;
        this.setMobileHudHidden(false);
        if (this.mobileHudTimer !== null) window.clearTimeout(this.mobileHudTimer);
        this.mobileHudTimer = window.setTimeout(() => {
            if (this.isDrawerOpen()) {
                this.revealMobileHud(durationMs);
                return;
            }
            this.setMobileHudHidden(true);
        }, durationMs);
    }
}