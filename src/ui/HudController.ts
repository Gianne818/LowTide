import { animate, type AnimationPlaybackControls } from 'motion';
import { TIME_CONFIGS, type TimeMode } from '../assets/palettes/timePalettes';
import type { TideLevel } from '../environment/TideSystem';
import { formatCountdown, type ResourceKind } from '../assets/palettes/cosmetics';
import type { LanternProgress } from '../zones/ZoneTypes';

const REDUCED_MOTION = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

export interface ToastOptions {
    readonly priority?: 'normal' | 'high';
    readonly clearOnZoneChange?: boolean;
}

export interface HudCallbacks {
    readonly onToggleAudio: () => void;
    readonly onToggleFullscreen: () => void;
    readonly onToggleMenu: () => void;
    readonly onToggleMoonMenu?: () => void;
    readonly onOpenJourney: () => void;
    readonly onOpenCustomize: () => void;
    readonly onSummonGuide: () => void;
    readonly onDismissMoonGuideHint?: () => void;
    readonly onTriggerAction: () => void;
    readonly onTriggerJump?: () => void;
    readonly onToggleSprint: () => boolean;
}

const ZONE_BANNER_VISIBLE_MS = 2300;
const MAX_VISIBLE_TOASTS = 2;
const TOAST_VISIBLE_MS = 3000;

interface ActiveToastItem {
    readonly text: string;
    readonly clearOnZoneChange: boolean;
    readonly el: HTMLDivElement;
    readonly startedAt: number;
    hideTimer: number | null;
    removeTimer: number | null;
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
    private readonly elMobileJumpBtn = document.getElementById('btn-mobile-jump');
    private readonly elFriendsChatBtn = document.getElementById('btn-friends-chat');
    private readonly elToast = document.getElementById('moment-toast');
    private readonly elZoneFade = document.getElementById('zone-fade');
    private readonly elZoneBanner = document.getElementById('zone-banner');
    private readonly elZoneBannerText = document.getElementById('zone-banner-text');
    private readonly elQuestPill = document.getElementById('quest-pill');
    private readonly elQuestHint = document.getElementById('quest-pill-hint');
    private readonly elQuestLine = document.getElementById('quest-pill-line');
    private readonly elQuestBody = document.getElementById('quest-pill-body');
    private readonly elMoonGuideBtn = document.getElementById('btn-moon-guide');
    private readonly elMoonGuideCoachmark = document.getElementById('moon-guide-coachmark');
    private readonly elMoonGuideCaret = document.getElementById('moon-guide-caret');
    private readonly elMoonGuideHintTitle = document.getElementById('moon-guide-hint-title');
    private readonly elMoonGuideHintBody = document.getElementById('moon-guide-hint-body');
    private readonly elMoonGuideHintTry = document.getElementById('btn-moon-guide-hint-try');
    private readonly elMoonGuideHintDismiss = document.getElementById('btn-moon-guide-hint-dismiss');
    private readonly elQuestStaticMoon = document.getElementById('quest-pill-moon-static');
    private readonly elQuestPopup = document.getElementById('quest-popup');
    private readonly elQuestPopupMoon = document.getElementById('quest-popup-moon');
    private readonly elQuestPopupLineL = document.getElementById('quest-popup-line-l');
    private readonly elQuestPopupText = document.getElementById('quest-popup-text');
    private readonly elQuestPopupLineR = document.getElementById('quest-popup-line-r');
    private readonly elLanternTracker = document.getElementById('lantern-tracker');
    private readonly elLanternsDots = document.getElementById('lanterns-dots');
    private readonly elFogClearTracker = document.getElementById('fog-clear-tracker');
    private readonly elFogClearLabel = document.getElementById('fog-clear-label');
    private readonly elResourceTracker = document.getElementById('resource-tracker');
    private readonly elHeader = document.querySelector('header');
    private readonly elHudBrand = document.getElementById('hud-brand');
    private readonly elHudLeftPersistent = document.getElementById('hud-left-persistent');
    private readonly elNav = document.querySelector('nav');
    private readonly elAutoHideNavItems: Array<HTMLElement | null> = [
        document.getElementById('env-status'),
        document.getElementById('btn-audio'),
        document.getElementById('btn-fullscreen'),
        document.getElementById('btn-journey'),
        document.getElementById('btn-customize'),
        document.getElementById('btn-menu'),
    ];
    private readonly elFullscreenBtn = document.getElementById('btn-fullscreen');
    private readonly elFullscreenIcon = document.getElementById('fullscreen-icon');
    private readonly elMobileStick = document.getElementById('mobile-stick');
    private readonly elMobileStickRing = document.getElementById('mobile-stick-ring');
    private readonly elLoading = document.getElementById('loading-screen');
    private readonly elSunmoteCount = document.getElementById('sunmote-count');
    private readonly elStarlightCount = document.getElementById('starlight-count');
    private readonly elMoonMenuBtn = document.getElementById('btn-moon-menu');
    private readonly elMenuBtn = document.getElementById('btn-menu');
    private readonly elMomentsDot = document.getElementById('hud-moments-dot');
    private readonly elMoonAbilityRings = document.getElementById('moon-ability-rings');
    private readonly elMoonRingTidewalk = document.getElementById('moon-ring-tidewalk');
    private readonly elMoonRingTidewalkArc = document.getElementById('moon-ring-tidewalk-arc') as SVGCircleElement | null;
    private readonly elMoonRingGlide = document.getElementById('moon-ring-glide');
    private readonly elMoonRingGlideArc = document.getElementById('moon-ring-glide-arc') as SVGCircleElement | null;
    private readonly elWaterDrownHud = document.getElementById('water-drown-hud');
    private readonly elWaterDrownMoon = document.getElementById('water-drown-moon');
    private readonly elWaterDrownArc = document.getElementById('water-drown-arc') as SVGCircleElement | null;
    private readonly elWaterDrownSec = document.getElementById('water-drown-sec');
    private readonly elWaterDrownDots = document.getElementById('water-drown-dots');
    private lastWaterDrownSec = -1;
    private waterDrownVisible = false;
    private lastDrownSalt = false;
    private lastDrownUrgent = false;
    private lastDrownDash = -1;
    private lastDrownLitCount = -1;
    private lastAnyRingsActive = false;
    private lastShowWalk = false;
    private lastShowGlide = false;
    private lastWalkDash = -1;
    private lastGlideDash = -1;
    private lastActionPrompt: string | null | undefined = undefined;

    private readonly activeToasts: ActiveToastItem[] = [];
    private readonly pendingToasts: Array<{ readonly text: string; readonly clearOnZoneChange: boolean }> = [];
    private lanternHideTimeout: number | null = null;
    private lanternCleanupTimeout: number | null = null;
    private zoneBannerTimeout: number | null = null;
    private zoneBannerExitTimeout: number | null = null;
    private zoneBannerSeq = 0;
    private questPopupTimeout: number | null = null;
    private questSequenceId = 0;
    private questPopupActive = false;
    private pendingSideQuest: { readonly poeticHint: string; readonly canGuide: boolean } | null = null;
    private questPopupAnims: AnimationPlaybackControls[] = [];
    private questPillAnims: AnimationPlaybackControls[] = [];
    private moonGuideHintAnim: AnimationPlaybackControls | null = null;
    private moonGuideHintStep: 'guide' | 'pavilion' = 'guide';
    private resourcePulseTimer: number | null = null;
    private lastFogClearLabel = '';
    private hasMoved = false;
    private mobileAutoHideEnabled = false;
    private mobileHudHidden = false;
    private moonLevel: 1 | 2 | 3 | 4 = 1;
    private mobileHudTimer: number | null = null;
    private isDrawerOpen: () => boolean = () => false;

    constructor(callbacks: HudCallbacks) {
        document.getElementById('btn-audio')?.addEventListener('click', callbacks.onToggleAudio);
        this.elFullscreenBtn?.addEventListener('click', callbacks.onToggleFullscreen);
        document.getElementById('btn-menu')?.addEventListener('click', callbacks.onToggleMenu);
        this.elMoonMenuBtn?.addEventListener('click', () => callbacks.onToggleMoonMenu?.());
        document.getElementById('btn-journey')?.addEventListener('click', callbacks.onOpenJourney);
        document.getElementById('btn-customize')?.addEventListener('click', callbacks.onOpenCustomize);
        document.getElementById('quest-pill-body')?.addEventListener('click', callbacks.onOpenJourney);
        document.getElementById('btn-moon-guide')?.addEventListener('click', callbacks.onSummonGuide);
        const closeGuideHint = (): void => {
            this.setMoonGuideHintVisible(false);
            callbacks.onDismissMoonGuideHint?.();
        };
        document.getElementById('btn-moon-guide-hint-close')?.addEventListener('click', closeGuideHint);
        this.elMoonGuideHintDismiss?.addEventListener('click', () => {
            if (this.moonGuideHintStep === 'guide') {
                this.setMoonGuideHintVisible(true, 'pavilion');
            } else {
                closeGuideHint();
            }
        });
        this.elMoonGuideHintTry?.addEventListener('click', () => {
            this.setMoonGuideHintVisible(true, 'pavilion');
            callbacks.onSummonGuide();
        });
        this.elPrompt?.addEventListener('click', callbacks.onTriggerAction);
        this.elSprintBtn?.addEventListener('click', () => {
            this.syncSprint(callbacks.onToggleSprint());
        });
        this.elMobileJumpBtn?.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                navigator.vibrate?.(6);
            }
            callbacks.onTriggerJump?.();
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
        tideLevel?: TideLevel,
    ): void {
        const cfg = TIME_CONFIGS[mode];
        const resolvedLevel: TideLevel = tideLevel ?? (highTide ? 'high' : 'low');
        if (this.elTimeLabel) this.elTimeLabel.textContent = isRaining ? `${cfg.label} · Rain` : cfg.label;
        if (this.elTimeIcon) this.elTimeIcon.innerHTML = isRaining ? TIME_ICONS.drizzle : TIME_ICONS[mode];
        if (this.elTideLabel) {
            this.elTideLabel.textContent =
                resolvedLevel === 'deep'
                    ? 'Deep Tide'
                    : resolvedLevel === 'high'
                      ? 'High Tide'
                      : 'Low Tide';
        }
        if (this.elAudioIcon) {
            this.elAudioIcon.innerHTML = audioEnabled ? AUDIO_ICONS.on : AUDIO_ICONS.off;
        }
    }

    public setZoneName(name: string): void {
        if (this.elSubtitle) this.elSubtitle.textContent = name.toUpperCase();
    }

    public cancelZoneBanner(): void {
        this.zoneBannerSeq++;
        if (this.zoneBannerTimeout !== null) {
            window.clearTimeout(this.zoneBannerTimeout);
            this.zoneBannerTimeout = null;
        }
        if (this.zoneBannerExitTimeout !== null) {
            window.clearTimeout(this.zoneBannerExitTimeout);
            this.zoneBannerExitTimeout = null;
        }
        this.elZoneBanner?.classList.remove('zone-banner-visible');
    }

    public showZoneBanner(name: string, onComplete?: () => void): void {
        if (!this.elZoneBanner) {
            onComplete?.();
            return;
        }
        const seq = ++this.zoneBannerSeq;
        if (this.zoneBannerTimeout !== null) {
            window.clearTimeout(this.zoneBannerTimeout);
            this.zoneBannerTimeout = null;
        }
        if (this.zoneBannerExitTimeout !== null) {
            window.clearTimeout(this.zoneBannerExitTimeout);
            this.zoneBannerExitTimeout = null;
        }
        if (this.elZoneBannerText) this.elZoneBannerText.textContent = name;
        this.revealMobileHud();
        this.elZoneBanner.classList.remove('zone-banner-visible');
        void this.elZoneBanner.offsetWidth;
        this.elZoneBanner.classList.add('zone-banner-visible');
        this.zoneBannerTimeout = window.setTimeout(() => {
            if (seq !== this.zoneBannerSeq) return;
            this.elZoneBanner?.classList.remove('zone-banner-visible');
            if (!onComplete) return;
            const exitWaitMs = REDUCED_MOTION() ? 20 : 560;
            this.zoneBannerExitTimeout = window.setTimeout(() => {
                if (seq !== this.zoneBannerSeq) return;
                onComplete();
            }, exitWaitMs);
        }, ZONE_BANNER_VISIBLE_MS);
    }

    private clearQuestAnimations(): void {
        if (this.questPopupTimeout !== null) {
            window.clearTimeout(this.questPopupTimeout);
            this.questPopupTimeout = null;
        }
        for (const anim of this.questPopupAnims) anim.stop();
        this.questPopupAnims = [];
        for (const anim of this.questPillAnims) anim.stop();
        this.questPillAnims = [];

        if (this.elQuestPopup) {
            this.elQuestPopup.style.filter = 'none';
        }
        if (this.elQuestPopupText) {
            this.elQuestPopupText.style.filter = 'none';
            this.elQuestPopupText.style.transform = 'none';
        }
        if (this.elQuestPopupMoon) {
            this.elQuestPopupMoon.style.filter = 'none';
            this.elQuestPopupMoon.style.transform = 'none';
        }
    }

    private setSideQuestVisible(
        quest: { readonly poeticHint: string; readonly canGuide: boolean } | null,
    ): void {
        if (!this.elQuestPill) return;
        const show = quest !== null;
        this.elQuestPill.classList.toggle('hidden', !show);
        this.elQuestPill.classList.toggle('flex', show);
        if (!quest) return;

        if (this.elQuestHint) this.elQuestHint.textContent = quest.poeticHint;
        this.elMoonGuideBtn?.classList.toggle('hidden', !quest.canGuide);
        this.elMoonGuideBtn?.classList.toggle('flex', quest.canGuide);
        this.elQuestStaticMoon?.classList.toggle('hidden', quest.canGuide);
    }

    private animateSideQuestIn(quest: { readonly poeticHint: string; readonly canGuide: boolean }): void {
        this.setSideQuestVisible(quest);
        if (!this.elQuestPill) return;

        for (const anim of this.questPillAnims) anim.stop();
        this.questPillAnims = [];

        const moonEl = quest.canGuide ? this.elMoonGuideBtn : this.elQuestStaticMoon;
        if (REDUCED_MOTION()) {
            if (moonEl) {
                moonEl.style.opacity = '1';
                moonEl.style.transform = 'none';
            }
            if (this.elQuestLine) {
                this.elQuestLine.style.opacity = '0.85';
                this.elQuestLine.style.transform = 'none';
            }
            if (this.elQuestBody) {
                this.elQuestBody.style.opacity = '1';
                this.elQuestBody.style.transform = 'none';
            }
            return;
        }

        if (moonEl) moonEl.style.opacity = '0';
        if (this.elQuestLine) this.elQuestLine.style.opacity = '0';
        if (this.elQuestBody) this.elQuestBody.style.opacity = '0';

        if (moonEl) {
            this.questPillAnims.push(
                animate(
                    moonEl,
                    { opacity: [0, 1], scale: [0.9, 1] },
                    { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                ),
            );
        }

        if (this.elQuestLine) {
            this.questPillAnims.push(
                animate(
                    this.elQuestLine,
                    { opacity: [0, 0.85], scaleX: [0.08, 1] },
                    { duration: 0.42, delay: 0.06, ease: [0.22, 1, 0.36, 1] },
                ),
            );
        }

        if (this.elQuestBody) {
            this.questPillAnims.push(
                animate(
                    this.elQuestBody,
                    { opacity: [0, 1], y: [4, 0] },
                    { duration: 0.42, delay: 0.1, ease: [0.22, 1, 0.36, 1] },
                ),
            );
        }
    }

    public showQuest(
        quest: { readonly poeticHint: string; readonly canGuide: boolean } | null,
    ): void {
        if (quest !== null && this.pendingSideQuest !== null) {
            this.pendingSideQuest = quest;
            return;
        }
        const wasPopupActive = this.questPopupActive;
        this.questSequenceId++;
        this.questPopupActive = false;
        this.pendingSideQuest = null;
        this.clearQuestAnimations();
        if (this.elQuestPopup) {
            this.elQuestPopup.style.opacity = '0';
            this.elQuestPopup.setAttribute('aria-hidden', 'true');
        }
        this.setSideQuestVisible(quest);
        if (wasPopupActive && this.pendingToasts.length > 0) {
            this.flushPendingToasts();
        }
    }

    public isMoonGuideHintVisible(step?: 'guide' | 'pavilion'): boolean {
        if (!this.elMoonGuideCoachmark || this.elMoonGuideCoachmark.classList.contains('hidden')) {
            return false;
        }
        return step ? this.moonGuideHintStep === step : true;
    }

    public setMoonGuideHintVisible(visible: boolean, step: 'guide' | 'pavilion' = 'guide'): void {
        const el = this.elMoonGuideCoachmark;
        if (!el) return;
        this.moonGuideHintAnim?.stop();
        this.moonGuideHintAnim = null;
        if (!visible) {
            this.elMoonGuideBtn?.classList.remove('moon-guide-beacon');
            el.classList.add('hidden');
            el.setAttribute('aria-hidden', 'true');
            el.style.opacity = '';
            el.style.transform = '';
            return;
        }
        this.moonGuideHintStep = step;
        const isGuide = step === 'guide';
        this.elMoonGuideBtn?.classList.toggle('moon-guide-beacon', isGuide);
        this.elMoonGuideCaret?.classList.toggle('hidden', !isGuide);
        if (this.elMoonGuideHintTitle) {
            this.elMoonGuideHintTitle.textContent = isGuide ? 'Moon Guide' : 'The Pavilion';
        }
        if (this.elMoonGuideHintBody) {
            this.elMoonGuideHintBody.innerHTML = isGuide
                ? 'Press <kbd class="px-1.5 py-0.5 mx-0.5 rounded-md bg-white/14 border border-white/22 text-[11px] font-semibold text-[#fbf8f1]">G</kbd> or tap the moon icon above to let the Moon light your path.'
                : 'The Pavilion is your coastal hub — ring its wind bell to shift the tides, teleport across realms, and gather with friends.';
        }
        this.elMoonGuideHintTry?.classList.toggle('hidden', !isGuide);
        if (this.elMoonGuideHintDismiss) {
            this.elMoonGuideHintDismiss.textContent = isGuide ? 'Next' : 'Got it';
            this.elMoonGuideHintDismiss.className = isGuide
                ? 'min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/18 active:scale-[0.97] border border-white/12 text-[11.5px] font-medium text-[#f6f3eb]/85 transition cursor-pointer'
                : 'w-full min-h-[36px] px-3 rounded-xl bg-[#e9c983]/22 hover:bg-[#e9c983]/32 active:scale-[0.97] border border-[#e9c983]/45 text-[11.5px] font-semibold text-[#fff3cf] transition cursor-pointer';
        }
        el.classList.remove('hidden');
        el.setAttribute('aria-hidden', 'false');
        if (REDUCED_MOTION()) {
            el.style.opacity = '1';
            el.style.transform = 'none';
            return;
        }
        this.moonGuideHintAnim = animate(
            el,
            { opacity: [0, 1], y: [-6, 0], scale: [0.96, 1] },
            { type: 'spring', bounce: 0, duration: 0.36 },
        );
    }

    public revealQuestWithPopup(
        quest: { readonly poeticHint: string; readonly canGuide: boolean },
        onSettled?: () => void,
    ): void {
        const seq = ++this.questSequenceId;
        this.questPopupActive = true;
        this.pendingSideQuest = quest;
        this.clearQuestAnimations();
        this.hideLanternProgress();
        this.hideActiveNormalToastForQuest();
        // Wait for the center popup to finish before showing the side quest indicator
        this.setSideQuestVisible(null);

        const finishPopup = (): void => {
            if (seq !== this.questSequenceId) return;
            this.questPopupActive = false;
            if (this.elQuestPopup) {
                this.elQuestPopup.style.opacity = '0';
                this.elQuestPopup.style.filter = 'none';
                this.elQuestPopup.setAttribute('aria-hidden', 'true');
            }
            const target = this.pendingSideQuest ?? quest;
            this.pendingSideQuest = null;
            this.animateSideQuestIn(target);
            onSettled?.();
            if (this.pendingToasts.length > 0) {
                this.flushPendingToasts();
            }
        };

        if (!this.elQuestPopup || !this.elQuestPopupText) {
            finishPopup();
            return;
        }

        this.elQuestPopupText.textContent = quest.poeticHint;
        this.elQuestPopup.setAttribute('aria-hidden', 'false');

        if (REDUCED_MOTION()) {
            this.elQuestPopup.style.opacity = '1';
            if (this.elQuestPopupMoon) {
                this.elQuestPopupMoon.style.opacity = '1';
                this.elQuestPopupMoon.style.transform = 'none';
                this.elQuestPopupMoon.style.filter = 'none';
            }
            if (this.elQuestPopupLineL) {
                this.elQuestPopupLineL.style.opacity = '0.85';
                this.elQuestPopupLineL.style.transform = 'none';
            }
            if (this.elQuestPopupLineR) {
                this.elQuestPopupLineR.style.opacity = '0.85';
                this.elQuestPopupLineR.style.transform = 'none';
            }
            this.elQuestPopupText.style.opacity = '1';
            this.elQuestPopupText.style.transform = 'none';
            this.elQuestPopupText.style.filter = 'none';

            this.questPopupTimeout = window.setTimeout(finishPopup, 2200);
            return;
        }

        this.elQuestPopup.style.opacity = '1';
        this.elQuestPopup.style.filter = 'none';
        if (this.elQuestPopupMoon) this.elQuestPopupMoon.style.opacity = '0';
        if (this.elQuestPopupLineL) this.elQuestPopupLineL.style.opacity = '0';
        if (this.elQuestPopupLineR) this.elQuestPopupLineR.style.opacity = '0';
        this.elQuestPopupText.style.opacity = '0';

        if (this.elQuestPopupMoon) {
            this.questPopupAnims.push(
                animate(
                    this.elQuestPopupMoon,
                    { opacity: [0, 1], scale: [0.9, 1] },
                    { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
                ),
            );
        }

        this.questPopupAnims.push(
            animate(
                this.elQuestPopupText,
                { opacity: [0, 1], y: [5, 0] },
                { duration: 0.46, delay: 0.06, ease: [0.22, 1, 0.36, 1] },
            ),
        );

        if (this.elQuestPopupLineL) {
            this.questPopupAnims.push(
                animate(
                    this.elQuestPopupLineL,
                    { opacity: [0, 0.85], scaleX: [0.08, 1] },
                    { duration: 0.46, delay: 0.1, ease: [0.22, 1, 0.36, 1] },
                ),
            );
        }

        if (this.elQuestPopupLineR) {
            this.questPopupAnims.push(
                animate(
                    this.elQuestPopupLineR,
                    { opacity: [0, 0.85], scaleX: [0.08, 1] },
                    { duration: 0.46, delay: 0.1, ease: [0.22, 1, 0.36, 1] },
                ),
            );
        }

        this.questPopupTimeout = window.setTimeout(() => {
            if (seq !== this.questSequenceId || !this.elQuestPopup) return;
            const exitAnim = animate(
                this.elQuestPopup,
                { opacity: [1, 0] },
                { duration: 0.34, ease: [0.4, 0, 1, 1] },
            );
            this.questPopupAnims.push(exitAnim);
            if (this.elQuestPopupText) {
                this.questPopupAnims.push(
                    animate(
                        this.elQuestPopupText,
                        { y: [0, -6] },
                        { duration: 0.34, ease: [0.4, 0, 1, 1] },
                    ),
                );
            }
            let finished = false;
            const completeExit = (): void => {
                if (finished) return;
                finished = true;
                finishPopup();
            };
            void exitAnim.finished.then(completeExit);
            this.questPopupTimeout = window.setTimeout(completeExit, 380);
        }, 2200);
    }


    public setActionPrompt(label: string | null): void {
        if (!this.elPrompt || !this.elPromptText) return;
        if (label === this.lastActionPrompt) return;
        this.lastActionPrompt = label;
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

    private hideActiveNormalToastForQuest(): void {
        const now = performance.now();
        for (let i = this.activeToasts.length - 1; i >= 0; i--) {
            const toast = this.activeToasts[i]!;
            if (toast.clearOnZoneChange) continue;
            if (now - toast.startedAt < 900) {
                this.enqueuePendingToast(toast.text, toast.clearOnZoneChange);
            }
            this.dismissToast(toast, true);
        }
    }

    private cancelQuestPopupForOverride(): void {
        if (!this.questPopupActive) return;
        this.questSequenceId++;
        this.questPopupActive = false;
        this.clearQuestAnimations();
        if (this.elQuestPopup) {
            this.elQuestPopup.style.opacity = '0';
            this.elQuestPopup.style.filter = 'none';
            this.elQuestPopup.setAttribute('aria-hidden', 'true');
        }
        const pending = this.pendingSideQuest;
        this.pendingSideQuest = null;
        if (pending) {
            this.setSideQuestVisible(pending);
        }
    }

    public showToast(text: string, options?: ToastOptions): void {
        if (!this.elToast) return;
        const clearOnZoneChange = Boolean(options?.clearOnZoneChange);

        if (options?.priority === 'high') {
            this.cancelQuestPopupForOverride();
            this.cancelZoneBanner();
            this.hideLanternProgress();
            this.pendingToasts.length = 0;
            this.dismissAllToasts(true);
            this.pushToast(text, clearOnZoneChange);
            return;
        }

        if (this.questPopupActive) {
            this.enqueuePendingToast(text, clearOnZoneChange);
            return;
        }

        this.pushToast(text, clearOnZoneChange);
    }

    public onZoneChanged(): void {
        for (let i = this.pendingToasts.length - 1; i >= 0; i--) {
            if (this.pendingToasts[i]!.clearOnZoneChange) {
                this.pendingToasts.splice(i, 1);
            }
        }
        for (let i = this.activeToasts.length - 1; i >= 0; i--) {
            const toast = this.activeToasts[i]!;
            if (toast.clearOnZoneChange) {
                this.dismissToast(toast, false);
            }
        }
    }

    private enqueuePendingToast(text: string, clearOnZoneChange: boolean): void {
        while (this.pendingToasts.length >= MAX_VISIBLE_TOASTS) {
            this.pendingToasts.shift();
        }
        this.pendingToasts.push({ text, clearOnZoneChange });
    }

    private flushPendingToasts(): void {
        if (this.questPopupActive || this.pendingToasts.length === 0) return;
        const items = this.pendingToasts.splice(0, this.pendingToasts.length);
        for (const item of items) {
            this.pushToast(item.text, item.clearOnZoneChange);
        }
    }

    private dismissAllToasts(immediate: boolean): void {
        while (this.activeToasts.length > 0) {
            this.dismissToast(this.activeToasts[0]!, immediate);
        }
    }

    private pushToast(text: string, clearOnZoneChange: boolean): void {
        if (!this.elToast) return;
        while (this.activeToasts.length >= MAX_VISIBLE_TOASTS) {
            this.dismissToast(this.activeToasts[0]!, true);
        }

        const el = document.createElement('div');
        el.className =
            'toast-item glass-pill rounded-full px-5 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm text-[#fcf8ee] toast-hidden';
        const dot = document.createElement('span');
        dot.className = 'w-2 h-2 shrink-0 rounded-full bg-[#e9c983] shadow-[0_0_8px_#e9c983]';
        const label = document.createElement('span');
        label.className = 'tracking-wide font-medium';
        label.textContent = text;
        el.append(dot, label);
        this.elToast.prepend(el);

        const toast: ActiveToastItem = {
            text,
            clearOnZoneChange,
            el,
            startedAt: performance.now(),
            hideTimer: null,
            removeTimer: null,
        };
        this.activeToasts.push(toast);

        void el.offsetWidth;
        el.classList.remove('toast-hidden');
        el.classList.add('toast-visible');

        toast.hideTimer = window.setTimeout(() => {
            this.dismissToast(toast, false);
        }, TOAST_VISIBLE_MS);
    }

    private dismissToast(toast: ActiveToastItem, immediate: boolean): void {
        if (toast.hideTimer !== null) {
            window.clearTimeout(toast.hideTimer);
            toast.hideTimer = null;
        }
        if (toast.removeTimer !== null) {
            window.clearTimeout(toast.removeTimer);
            toast.removeTimer = null;
        }
        const idx = this.activeToasts.indexOf(toast);
        if (idx !== -1) this.activeToasts.splice(idx, 1);

        if (immediate) {
            toast.el.remove();
            return;
        }

        toast.el.classList.remove('toast-visible');
        toast.el.classList.add('toast-hidden');
        const exitMs = REDUCED_MOTION() ? 20 : 320;
        toast.removeTimer = window.setTimeout(() => {
            toast.el.remove();
        }, exitMs);
    }

    public hideLanternProgress(): void {
        if (this.lanternHideTimeout !== null) {
            window.clearTimeout(this.lanternHideTimeout);
            this.lanternHideTimeout = null;
        }
        if (this.lanternCleanupTimeout !== null) {
            window.clearTimeout(this.lanternCleanupTimeout);
            this.lanternCleanupTimeout = null;
        }
        this.elLanternTracker?.classList.remove('lantern-flash-visible');
        this.elLanternTracker?.classList.add('hidden');
        this.elLanternTracker?.classList.remove('flex');
    }

    public flashLanternProgress(progress: LanternProgress | null): void {
        if (this.questPopupActive) return;
        if (!this.elLanternTracker || !progress || progress.total <= 0) return;

        if (this.lanternHideTimeout !== null) window.clearTimeout(this.lanternHideTimeout);
        if (this.lanternCleanupTimeout !== null) window.clearTimeout(this.lanternCleanupTimeout);

        this.elLanternTracker.classList.remove('hidden');
        this.elLanternTracker.classList.add('flex');

        if (this.elLanternsDots) {
            const dotCount = Math.min(4, progress.total);
            const perDot = progress.total / dotCount;
            this.elLanternsDots.innerHTML = Array.from({ length: dotCount }, (_, i) => {
                const fill = Math.max(0, Math.min(1, (progress.lit - i * perDot) / perDot));
                if (fill >= 1) return '<span class="moment-dot found"></span>';
                if (fill <= 0) return '<span class="moment-dot"></span>';
                const rx = (Math.abs(1 - 2 * fill) * 4).toFixed(2);
                const sweep = fill < 0.5 ? 0 : 1;
                return `<svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true" style="display:block;filter:drop-shadow(0 0 3px rgba(233,201,131,0.55))"><circle cx="5" cy="5" r="4" fill="rgba(255,255,255,0.28)"/><path d="M5 1A4 4 0 0 1 5 9A${rx} 4 0 0 ${sweep} 5 1Z" fill="var(--warm-gold)"/></svg>`;
            }).join('');
        }

        void this.elLanternTracker.offsetWidth;
        this.elLanternTracker.classList.add('lantern-flash-visible');

        this.lanternHideTimeout = window.setTimeout(() => {
            this.elLanternTracker?.classList.remove('lantern-flash-visible');
            this.lanternCleanupTimeout = window.setTimeout(() => {
                this.elLanternTracker?.classList.add('hidden');
                this.elLanternTracker?.classList.remove('flex');
            }, 420);
        }, 3400);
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
        this.elResourceTracker?.classList.toggle('hud-cinematic-hidden', active);
        this.elZoneBanner?.classList.toggle('hud-cinematic-hidden', active);
        this.elQuestPopup?.classList.toggle('hud-cinematic-hidden', active);
        this.elMoveHint?.classList.toggle('hud-cinematic-hidden', active);
        this.elMobileStick?.classList.toggle('hud-cinematic-hidden', active);
        this.elSprintBtn?.classList.toggle('hud-cinematic-hidden', active);
        this.elMobileJumpBtn?.classList.toggle('hud-cinematic-hidden', active);
        this.elFriendsChatBtn?.classList.toggle('hud-cinematic-hidden', active);
        this.elMoonAbilityRings?.classList.toggle('hud-cinematic-hidden', active);
        this.elWaterDrownHud?.classList.toggle('hud-cinematic-hidden', active);
        if (active) this.setActionPrompt(null);
    }

    public setInterfaceOpen(open: boolean, hideJoystick = true): void {
        this.elHeader?.classList.toggle('hud-interface-hidden', open);
        this.elNav?.classList.toggle('hud-interface-hidden', open);
        this.elResourceTracker?.classList.toggle('hud-interface-hidden', open);
        this.elZoneBanner?.classList.toggle('hud-interface-hidden', open);
        this.elQuestPopup?.classList.toggle('hud-interface-hidden', open);
        this.elMoveHint?.classList.toggle('hud-interface-hidden', open);
        this.elMobileStick?.classList.toggle('hud-interface-hidden', open && hideJoystick);
        this.elSprintBtn?.classList.toggle('hud-interface-hidden', open);
        this.elMobileJumpBtn?.classList.toggle('hud-interface-hidden', open);
        this.elFriendsChatBtn?.classList.toggle('hud-interface-hidden', open);
        this.elMoonAbilityRings?.classList.toggle('hud-interface-hidden', open);
        this.elWaterDrownHud?.classList.toggle('hud-interface-hidden', open);
        if (open) this.setActionPrompt(null);
    }

    public syncMoonAbilityRings(
        tidewalkRemainMs: number,
        tidewalkTotalMs: number,
        glideRemainMs: number,
        glideTotalMs: number,
    ): void {
        const CIRC = 2 * Math.PI * 19; // ~119.38
        const showWalk = tidewalkRemainMs > 0 && tidewalkTotalMs > 0;
        const showGlide = glideRemainMs > 0 && glideTotalMs > 0;
        const anyActive = showWalk || showGlide;

        if (anyActive !== this.lastAnyRingsActive) {
            this.lastAnyRingsActive = anyActive;
            if (this.elMoonAbilityRings) {
                this.elMoonAbilityRings.classList.toggle('hidden', !anyActive);
                this.elMoonAbilityRings.classList.toggle('flex', anyActive);
            }
        }
        if (showWalk !== this.lastShowWalk) {
            this.lastShowWalk = showWalk;
            if (this.elMoonRingTidewalk) {
                this.elMoonRingTidewalk.classList.toggle('hidden', !showWalk);
                this.elMoonRingTidewalk.classList.toggle('flex', showWalk);
            }
            if (!showWalk) this.lastWalkDash = -1;
        }
        if (showWalk && this.elMoonRingTidewalkArc) {
            const frac = Math.max(0, Math.min(1, tidewalkRemainMs / tidewalkTotalMs));
            const dash = Math.round(CIRC * (1 - frac) * 2) / 2;
            if (dash !== this.lastWalkDash) {
                this.lastWalkDash = dash;
                this.elMoonRingTidewalkArc.style.strokeDashoffset = dash.toFixed(1);
            }
        }
        if (showGlide !== this.lastShowGlide) {
            this.lastShowGlide = showGlide;
            if (this.elMoonRingGlide) {
                this.elMoonRingGlide.classList.toggle('hidden', !showGlide);
                this.elMoonRingGlide.classList.toggle('flex', showGlide);
            }
            if (!showGlide) this.lastGlideDash = -1;
        }
        if (showGlide && this.elMoonRingGlideArc) {
            const frac = Math.max(0, Math.min(1, glideRemainMs / glideTotalMs));
            const dash = Math.round(CIRC * (1 - frac) * 2) / 2;
            if (dash !== this.lastGlideDash) {
                this.lastGlideDash = dash;
                this.elMoonRingGlideArc.style.strokeDashoffset = dash.toFixed(1);
            }
        }
    }

    public syncWaterDrownTimer(
        remainingSec: number,
        maxSec: number,
        isSalt = false,
    ): void {
        if (!this.elWaterDrownHud) return;
        const active = remainingSec > 0 && maxSec > 0;
        if (active !== this.waterDrownVisible) {
            this.waterDrownVisible = active;
            if (active) {
                this.elWaterDrownHud.classList.remove('hidden');
                this.elWaterDrownHud.classList.add('flex');
                if (REDUCED_MOTION()) {
                    animate(this.elWaterDrownHud, { opacity: [0, 1] }, { duration: 0.18 });
                } else {
                    animate(
                        this.elWaterDrownHud,
                        { opacity: [0, 1], scale: [0.92, 1], y: [-6, 0] },
                        { type: 'spring', bounce: 0, duration: 0.34 },
                    );
                }
            } else {
                this.elWaterDrownHud.classList.add('hidden');
                this.elWaterDrownHud.classList.remove('flex');
                this.lastWaterDrownSec = -1;
                this.lastDrownDash = -1;
                this.lastDrownLitCount = -1;
                return;
            }
        }
        if (!active) return;

        const sec = Math.max(1, Math.ceil(remainingSec));
        const frac = Math.max(0, Math.min(1, remainingSec / maxSec));
        const urgent = sec <= 2;

        if (isSalt !== this.lastDrownSalt) {
            this.lastDrownSalt = isSalt;
            this.elWaterDrownHud.classList.toggle('is-salt', isSalt);
        }
        if (urgent !== this.lastDrownUrgent) {
            this.lastDrownUrgent = urgent;
            this.elWaterDrownHud.classList.toggle('is-urgent', urgent);
        }

        if (this.elWaterDrownArc) {
            const ARC_CIRC = 2 * Math.PI * 12; // ~75.40
            const dash = Math.round(ARC_CIRC * (1 - frac) * 2) / 2;
            if (dash !== this.lastDrownDash) {
                this.lastDrownDash = dash;
                this.elWaterDrownArc.style.strokeDashoffset = dash.toFixed(1);
            }
        }

        if (sec !== this.lastWaterDrownSec) {
            this.lastWaterDrownSec = sec;
            if (this.elWaterDrownSec) this.elWaterDrownSec.textContent = String(sec);
            if (this.elWaterDrownMoon && !REDUCED_MOTION()) {
                this.elWaterDrownMoon.classList.remove('water-drown-tick');
                void this.elWaterDrownMoon.offsetWidth;
                this.elWaterDrownMoon.classList.add('water-drown-tick');
            }
        }

        if (this.elWaterDrownDots) {
            const dots = this.elWaterDrownDots.children;
            let litCount = 0;
            for (let i = 0; i < dots.length; i++) {
                if (frac > i / dots.length) litCount++;
            }
            if (litCount !== this.lastDrownLitCount) {
                this.lastDrownLitCount = litCount;
                for (let i = 0; i < dots.length; i++) {
                    dots[i]!.classList.toggle('is-lit', i < litCount);
                }
            }
        }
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

    public setMoonLevel(level: 1 | 2 | 3 | 4): void {
        this.moonLevel = level;
        this.elMoonMenuBtn?.classList.toggle('hud-mobile-hidden', this.mobileHudHidden && level < 2);
        this.syncMobileDock();
    }

    public setMomentsBadge(unclaimedCount: number): void {
        this.elMomentsDot?.classList.toggle('hidden', unclaimedCount <= 0);
        if (this.elMenuBtn) {
            this.elMenuBtn.setAttribute(
                'aria-label',
                unclaimedCount > 0
                    ? `Open Settings and Moments (${unclaimedCount} reward${unclaimedCount === 1 ? '' : 's'} ready)`
                    : 'Open Settings',
            );
        }
    }

    public enableMobileAutoHide(isDrawerOpen: () => boolean): void {
        if (!this.mobileAutoHideEnabled) {
            window.addEventListener('resize', () => {
                if (this.mobileHudHidden) this.syncMobileDock();
            }, { passive: true });
        }
        this.mobileAutoHideEnabled = true;
        this.isDrawerOpen = isDrawerOpen;
        this.revealMobileHud();
    }

    private syncMobileDock(): void {
        const dockLeft = this.mobileAutoHideEnabled && this.mobileHudHidden;
        if (this.elHudLeftPersistent) {
            const shiftY = dockLeft ? this.elHudLeftPersistent.offsetTop : 0;
            this.elHudLeftPersistent.style.translate = shiftY > 0 ? `0 ${-shiftY}px` : '0 0';
        }
        if (this.elMoonMenuBtn && this.elNav) {
            const dockMoon = dockLeft && this.moonLevel >= 2;
            const shiftX = dockMoon
                ? Math.max(
                      0,
                      this.elNav.clientWidth -
                          (this.elMoonMenuBtn.offsetLeft + this.elMoonMenuBtn.offsetWidth),
                  )
                : 0;
            this.elMoonMenuBtn.style.translate = shiftX > 0 ? `${shiftX}px 0` : '0 0';
        }
    }

    private setMobileHudHidden(hidden: boolean): void {
        this.mobileHudHidden = hidden;
        this.elHudBrand?.classList.toggle('hud-mobile-hidden', hidden);
        for (const el of this.elAutoHideNavItems) {
            el?.classList.toggle('hud-mobile-hidden', hidden);
        }
        this.elMoonMenuBtn?.classList.toggle('hud-mobile-hidden', hidden && this.moonLevel < 2);
        this.elMobileStickRing?.classList.toggle('hud-mobile-hidden', hidden);
        this.syncMobileDock();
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