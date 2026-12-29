import type { SoundscapeMix } from '../environment/AudioEngine';

export type DetailTier = 'low' | 'medium' | 'high';
export type GraphicsQuality = DetailTier | 'custom';
export type ResolutionTier = 'low' | 'medium' | 'high' | 'native';
export type ShadowTier = 'off' | 'low' | 'medlow' | 'high';
export type FpsCap = 30 | 45 | 60;
export type UiTextSize = 'compact' | 'standard' | 'large';

const UI_TEXT_SIZE_KEY = 'lowtide_ui_text_size';

function getDefaultUiTextSize(): UiTextSize {
    const isMobile =
        typeof window !== 'undefined' &&
        (window.matchMedia('(max-width: 639px)').matches ||
            window.matchMedia('(pointer: coarse)').matches);
    return isMobile ? 'large' : 'standard';
}

function readStoredUiTextSize(): UiTextSize {
    try {
        const raw = localStorage.getItem(UI_TEXT_SIZE_KEY);
        if (raw === 'compact' || raw === 'standard' || raw === 'large') return raw;
    } catch {
        // ignore storage restrictions
    }
    return getDefaultUiTextSize();
}

export interface GraphicsSettings {
    readonly resolution: ResolutionTier;
    readonly shadows: ShadowTier;
    readonly lights: DetailTier;
    readonly effects: DetailTier;
}

export const GRAPHICS_PRESET_SETTINGS: Record<DetailTier, GraphicsSettings> = {
    low: { resolution: 'low', shadows: 'off', lights: 'low', effects: 'low' },
    medium: { resolution: 'medium', shadows: 'medlow', lights: 'medium', effects: 'medium' },
    high: { resolution: 'high', shadows: 'high', lights: 'high', effects: 'high' },
};

export const MOBILE_DEFAULT_GRAPHICS: GraphicsSettings = {
    resolution: 'low',
    shadows: 'medlow',
    lights: 'medium',
    effects: 'medium',
};

export interface SettingsDrawerCallbacks {
    readonly onToggleFollow: () => boolean;
    readonly onSetZoom: (zoom: number) => number;
    readonly onResetView: () => void;
    readonly onSelectQuality: (quality: GraphicsQuality) => void;
    readonly onChangeGraphicsSetting: <K extends keyof GraphicsSettings>(
        key: K,
        value: GraphicsSettings[K],
    ) => void;
    readonly onSelectFps: (fps: FpsCap) => void;
    readonly onChangeConsoleIdleMinutes?: (minutes: number) => void;
    readonly onChangeMix: (channel: keyof SoundscapeMix, value: number) => void;
    readonly onChangeVoiceSensitivity?: (level: 'low' | 'medium' | 'high') => void;
    readonly onAccountAction: () => void;
    readonly onOfflineWorldAction?: () => void;
    readonly onResetProgress: () => void;
}

export function formatConsoleIdleLabel(minutes: number): string {
    const clamped = Math.max(0, Math.min(5, Math.round(minutes * 2) / 2));
    if (clamped === 0) return 'Now';
    const whole = Math.floor(clamped);
    const hasHalf = clamped - whole >= 0.5;
    if (whole === 0) return '30s';
    return hasHalf ? `${whole}m 30s` : `${whole}m`;
}

export class SettingsDrawer {
    private readonly elToggleFollow = document.getElementById('toggle-follow');
    private readonly elSliderZoom = document.getElementById('slider-zoom') as HTMLInputElement | null;
    private readonly elZoomVal = document.getElementById('zoom-val');
    private readonly elSliderConsoleIdle = document.getElementById(
        'slider-console-idle',
    ) as HTMLInputElement | null;
    private readonly elConsoleIdleVal = document.getElementById('console-idle-val');
    private readonly elResNote = document.getElementById('graphics-res-note');
    private readonly elAccountLabel = document.getElementById('settings-account-label');
    private readonly btnAccountAction = document.getElementById(
        'btn-account-action',
    ) as HTMLButtonElement | null;
    private readonly elOfflineLabel = document.getElementById('settings-offline-label');
    private readonly btnOfflineWorldAction = document.getElementById(
        'btn-offline-world-action',
    ) as HTMLButtonElement | null;
    private readonly qualityBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#quality-options button[data-quality]'),
    );
    private readonly resBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#gfx-res-options button[data-res]'),
    );
    private readonly shadowBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#gfx-shadow-options button[data-shadow]'),
    );
    private readonly lightBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#gfx-light-options button[data-lights]'),
    );
    private readonly effectBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#gfx-effect-options button[data-effects]'),
    );
    private readonly fpsBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#fps-options button[data-fps]'),
    );
    private readonly voiceSensBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#voice-sens-options button[data-voice-sens]'),
    );
    private readonly uiTextSizeBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#ui-text-size-options button[data-ui-text-size]'),
    );

    constructor(callbacks: SettingsDrawerCallbacks) {
        this.elToggleFollow?.addEventListener('click', () => {
            const active = callbacks.onToggleFollow();
            this.syncFollow(active);
        });

        this.elSliderZoom?.addEventListener('input', (e) => {
            const next = callbacks.onSetZoom(parseFloat((e.target as HTMLInputElement).value));
            this.syncZoom(next);
        });

        document.getElementById('btn-zoom-in')?.addEventListener('click', () => {
            const cur = parseFloat(this.elSliderZoom?.value ?? '1');
            this.syncZoom(callbacks.onSetZoom(cur + 0.15));
        });

        document.getElementById('btn-zoom-out')?.addEventListener('click', () => {
            const cur = parseFloat(this.elSliderZoom?.value ?? '1');
            this.syncZoom(callbacks.onSetZoom(cur - 0.15));
        });

        document.getElementById('btn-reset-view')?.addEventListener('click', () => {
            callbacks.onResetView();
            this.syncFollow(false);
            this.syncZoom(1.0);
        });

        for (const btn of this.qualityBtns) {
            btn.addEventListener('click', () => {
                const q = btn.dataset.quality as GraphicsQuality | undefined;
                if (q === 'low' || q === 'medium' || q === 'high' || q === 'custom') {
                    callbacks.onSelectQuality(q);
                }
            });
        }

        for (const btn of this.resBtns) {
            btn.addEventListener('click', () => {
                const v = btn.dataset.res as ResolutionTier | undefined;
                if (v) callbacks.onChangeGraphicsSetting('resolution', v);
            });
        }

        for (const btn of this.shadowBtns) {
            btn.addEventListener('click', () => {
                const v = btn.dataset.shadow as ShadowTier | undefined;
                if (v) callbacks.onChangeGraphicsSetting('shadows', v);
            });
        }

        for (const btn of this.lightBtns) {
            btn.addEventListener('click', () => {
                const v = btn.dataset.lights as DetailTier | undefined;
                if (v) callbacks.onChangeGraphicsSetting('lights', v);
            });
        }

        for (const btn of this.effectBtns) {
            btn.addEventListener('click', () => {
                const v = btn.dataset.effects as DetailTier | undefined;
                if (v) callbacks.onChangeGraphicsSetting('effects', v);
            });
        }

        for (const btn of this.fpsBtns) {
            btn.addEventListener('click', () => {
                const fps = Number(btn.dataset.fps);
                if (fps === 30 || fps === 45 || fps === 60) {
                    callbacks.onSelectFps(fps);
                    this.syncFps(fps);
                }
            });
        }

        this.elSliderConsoleIdle?.addEventListener('input', (e) => {
            const raw = parseFloat((e.target as HTMLInputElement).value);
            const mins = Number.isFinite(raw)
                ? Math.max(0, Math.min(5, Math.round(raw * 2) / 2))
                : 1;
            this.syncConsoleIdleMinutes(mins);
            callbacks.onChangeConsoleIdleMinutes?.(mins);
        });

        this.bindMixSlider('music', 'mix-music', 'mix-music-v', callbacks.onChangeMix);
        this.bindMixSlider('waves', 'mix-waves', 'mix-waves-v', callbacks.onChangeMix);
        this.bindMixSlider('breeze', 'mix-breeze', 'mix-breeze-v', callbacks.onChangeMix);
        this.bindMixSlider('chimes', 'mix-chimes', 'mix-chimes-v', callbacks.onChangeMix);
        this.bindMixSlider('nature', 'mix-nature', 'mix-nature-v', callbacks.onChangeMix);
        this.bindMixSlider('sfx', 'mix-sfx', 'mix-sfx-v', callbacks.onChangeMix);
        this.bindMixSlider('scryVideo', 'mix-scry-video', 'mix-scry-video-v', callbacks.onChangeMix);
        this.bindMixSlider('scryDuck', 'mix-scry-duck', 'mix-scry-duck-v', callbacks.onChangeMix);
        this.bindMixSlider('voiceChat', 'mix-voice-chat', 'mix-voice-chat-v', callbacks.onChangeMix);

        for (const btn of this.voiceSensBtns) {
            btn.addEventListener('click', () => {
                const level = btn.dataset.voiceSens as 'low' | 'medium' | 'high' | undefined;
                if (level === 'low' || level === 'medium' || level === 'high') {
                    callbacks.onChangeVoiceSensitivity?.(level);
                    this.syncVoiceSensitivity(level);
                }
            });
        }

        const initialTextSize = readStoredUiTextSize();
        this.applyUiTextSize(initialTextSize, false);
        for (const btn of this.uiTextSizeBtns) {
            btn.addEventListener('click', () => {
                const size = btn.dataset.uiTextSize as UiTextSize | undefined;
                if (size === 'compact' || size === 'standard' || size === 'large') {
                    this.applyUiTextSize(size, true);
                }
            });
        }

        this.btnAccountAction?.addEventListener('click', () => {
            callbacks.onAccountAction();
        });

        this.btnOfflineWorldAction?.addEventListener('click', () => {
            callbacks.onOfflineWorldAction?.();
        });

        document.getElementById('btn-reset-progress')?.addEventListener('click', () => {
            callbacks.onResetProgress();
        });
    }

    private bindMixSlider(
        key: keyof SoundscapeMix,
        sliderId: string,
        labelId: string,
        onChange: (channel: keyof SoundscapeMix, value: number) => void,
    ): void {
        const slider = document.getElementById(sliderId) as HTMLInputElement | null;
        const lbl = document.getElementById(labelId);
        slider?.addEventListener('input', (e) => {
            const val = parseFloat((e.target as HTMLInputElement).value);
            onChange(key, val);
            if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
        });
    }

    public syncFollow(follow: boolean): void {
        this.elToggleFollow?.classList.toggle('active', follow);
        this.elToggleFollow?.setAttribute('aria-checked', String(follow));
    }

    public syncZoom(zoom: number): void {
        if (this.elSliderZoom) this.elSliderZoom.value = zoom.toFixed(2);
        if (this.elZoomVal) this.elZoomVal.textContent = `${zoom.toFixed(1)}x`;
    }

    public syncZoomBounds(min: number, max: number): void {
        if (!this.elSliderZoom) return;
        this.elSliderZoom.min = min.toFixed(2);
        this.elSliderZoom.max = max.toFixed(2);
    }

    public syncMix(mix: SoundscapeMix): void {
        const idMap: Record<keyof SoundscapeMix, string> = {
            music: 'mix-music',
            waves: 'mix-waves',
            breeze: 'mix-breeze',
            chimes: 'mix-chimes',
            nature: 'mix-nature',
            sfx: 'mix-sfx',
            scryVideo: 'mix-scry-video',
            scryDuck: 'mix-scry-duck',
            voiceChat: 'mix-voice-chat',
        };
        (Object.keys(mix) as (keyof SoundscapeMix)[]).forEach((k) => {
            const baseId = idMap[k];
            const slider = document.getElementById(baseId) as HTMLInputElement | null;
            const lbl = document.getElementById(`${baseId}-v`);
            if (slider) slider.value = String(mix[k]);
            if (lbl) lbl.textContent = `${Math.round(mix[k] * 100)}%`;
        });
    }

    public syncVoiceSensitivity(level: 'low' | 'medium' | 'high'): void {
        for (const b of this.voiceSensBtns) {
            const active = b.dataset.voiceSens === level;
            b.classList.toggle('selected', active);
            b.setAttribute('aria-pressed', String(active));
        }
    }

    public syncQuality(quality: GraphicsQuality): void {
        for (const b of this.qualityBtns) {
            const active = b.dataset.quality === quality;
            b.classList.toggle('selected', active);
            b.setAttribute('aria-pressed', String(active));
        }
    }

    public syncFps(fps: FpsCap): void {
        for (const b of this.fpsBtns) {
            const active = Number(b.dataset.fps) === fps;
            b.classList.toggle('selected', active);
            b.setAttribute('aria-pressed', String(active));
        }
    }

    public syncConsoleIdleMinutes(minutes: number): void {
        const clamped = Math.max(0, Math.min(5, Math.round(minutes * 2) / 2));
        if (this.elSliderConsoleIdle) this.elSliderConsoleIdle.value = String(clamped);
        if (this.elConsoleIdleVal) this.elConsoleIdleVal.textContent = formatConsoleIdleLabel(clamped);
    }

    public syncGraphics(
        quality: GraphicsQuality,
        fps: FpsCap,
        settings: GraphicsSettings,
        effectiveDpr?: number,
    ): void {
        this.syncQuality(quality);
        this.syncFps(fps);
        for (const b of this.resBtns) {
            const active = b.dataset.res === settings.resolution;
            b.classList.toggle('selected', active);
            b.setAttribute('aria-pressed', String(active));
        }
        for (const b of this.shadowBtns) {
            const active = b.dataset.shadow === settings.shadows;
            b.classList.toggle('selected', active);
            b.setAttribute('aria-pressed', String(active));
        }
        for (const b of this.lightBtns) {
            const active = b.dataset.lights === settings.lights;
            b.classList.toggle('selected', active);
            b.setAttribute('aria-pressed', String(active));
        }
        for (const b of this.effectBtns) {
            const active = b.dataset.effects === settings.effects;
            b.classList.toggle('selected', active);
            b.setAttribute('aria-pressed', String(active));
        }
        if (this.elResNote && effectiveDpr !== undefined) {
            this.elResNote.textContent = `${effectiveDpr.toFixed(2)}x DPR`;
        }
    }

    public applyUiTextSize(size: UiTextSize, persist = true): void {
        document.documentElement.dataset.uiTextSize = size;
        for (const b of this.uiTextSizeBtns) {
            const active = b.dataset.uiTextSize === size;
            b.classList.toggle('selected', active);
            b.setAttribute('aria-pressed', String(active));
        }
        if (persist) {
            try {
                localStorage.setItem(UI_TEXT_SIZE_KEY, size);
            } catch {
                // ignore storage restrictions
            }
        }
    }

    public syncAccount(displayName: string | null, friendCode?: string | null): void {
        if (this.elAccountLabel) {
            this.elAccountLabel.textContent = displayName
                ? friendCode
                    ? `${displayName} · #${friendCode}`
                    : displayName
                : 'Solo Offline';
        }
        if (this.btnAccountAction) {
            this.btnAccountAction.textContent = displayName ? 'Sign Out' : 'Sign In';
        }
    }

    public syncOfflineWorld(label: string, buttonText: string, disabled: boolean): void {
        if (this.elOfflineLabel) {
            this.elOfflineLabel.textContent = label;
        }
        if (this.btnOfflineWorldAction) {
            this.btnOfflineWorldAction.textContent = buttonText;
            this.btnOfflineWorldAction.disabled = disabled;
        }
    }
}