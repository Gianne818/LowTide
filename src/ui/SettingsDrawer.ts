import { isCloakId, type CloakId, type HairId } from '../assets/palettes/cosmetics';
import {
    getAvailableHairStyles,
    getHairStyleDefinition,
    isHairId,
} from '../entities/wanderer/hair/HairStyle';
import type { SoundscapeMix } from '../environment/AudioEngine';

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type FpsCap = 30 | 45 | 60;

export interface SettingsDrawerCallbacks {
    readonly onToggleFollow: () => boolean;
    readonly onSetZoom: (zoom: number) => number;
    readonly onResetView: () => void;
    readonly onSelectQuality: (quality: GraphicsQuality) => void;
    readonly onSelectFps: (fps: FpsCap) => void;
    readonly onSelectCloak: (cloak: CloakId) => void;
    readonly onSelectHair: (hair: HairId) => void;
    readonly onToggleHat: () => boolean;
    readonly onChangeMix: (channel: keyof SoundscapeMix, value: number) => void;
    readonly onResetProgress: () => void;
    readonly onClose: () => void;
}

export class SettingsDrawer {
    private readonly elDrawer = document.getElementById('settings-drawer');
    private readonly elToggleFollow = document.getElementById('toggle-follow');
    private readonly elSliderZoom = document.getElementById('slider-zoom') as HTMLInputElement | null;
    private readonly elZoomVal = document.getElementById('zoom-val');
    private readonly elToggleHat = document.getElementById('toggle-hat');
    private readonly elHairOptions = document.getElementById('hair-options');
    private readonly elHairActiveLabel = document.getElementById('hair-active-label');
    private readonly hairBtns: HTMLButtonElement[] = [];
    private readonly swatchBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#cloak-swatches .swatch-btn'),
    );
    private readonly qualityBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#quality-options button[data-quality]'),
    );
    private readonly fpsBtns = Array.from(
        document.querySelectorAll<HTMLButtonElement>('#fps-options button[data-fps]'),
    );

    constructor(callbacks: SettingsDrawerCallbacks) {
        document.getElementById('btn-close-settings')?.addEventListener('click', callbacks.onClose);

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
                if (q === 'low' || q === 'medium' || q === 'high') {
                    callbacks.onSelectQuality(q);
                    this.syncQuality(q);
                }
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

        for (const btn of this.swatchBtns) {
            btn.addEventListener('click', () => {
                const key = btn.dataset.cloak;
                if (isCloakId(key)) {
                    callbacks.onSelectCloak(key);
                    this.syncCloak(key);
                }
            });
        }

        if (this.elHairOptions) {
            for (const meta of getAvailableHairStyles()) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'hair-btn';
                btn.dataset.hair = meta.id;
                btn.textContent = meta.label;
                btn.title = meta.description;
                btn.addEventListener('click', () => {
                    if (isHairId(btn.dataset.hair)) {
                        callbacks.onSelectHair(btn.dataset.hair);
                        this.syncHair(btn.dataset.hair);
                    }
                });
                this.elHairOptions.appendChild(btn);
                this.hairBtns.push(btn);
            }
        }

        this.elToggleHat?.addEventListener('click', () => {
            const wearing = callbacks.onToggleHat();
            this.syncHat(wearing);
        });

        this.bindMixSlider('waves', 'mix-waves', 'mix-waves-v', callbacks.onChangeMix);
        this.bindMixSlider('breeze', 'mix-breeze', 'mix-breeze-v', callbacks.onChangeMix);
        this.bindMixSlider('chimes', 'mix-chimes', 'mix-chimes-v', callbacks.onChangeMix);
        this.bindMixSlider('nature', 'mix-nature', 'mix-nature-v', callbacks.onChangeMix);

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

    public isOpen(): boolean {
        return this.elDrawer?.classList.contains('panel-visible') ?? false;
    }

    public setOpen(open: boolean): void {
        if (!this.elDrawer) return;
        this.elDrawer.classList.toggle('panel-visible', open);
        this.elDrawer.classList.toggle('panel-hidden', !open);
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

    public syncCloak(cloak: CloakId): void {
        for (const b of this.swatchBtns) {
            b.classList.toggle('selected', b.dataset.cloak === cloak);
        }
    }

    public syncHair(hair: HairId): void {
        const resolved = getHairStyleDefinition(hair);
        for (const b of this.hairBtns) {
            b.classList.toggle('selected', b.dataset.hair === resolved.id);
        }
        if (this.elHairActiveLabel) {
            this.elHairActiveLabel.textContent = resolved.label;
        }
    }

    public syncHat(wearHat: boolean): void {
        this.elToggleHat?.classList.toggle('active', wearHat);
        this.elToggleHat?.setAttribute('aria-checked', String(wearHat));
    }

    public syncMix(mix: SoundscapeMix): void {
        (Object.keys(mix) as (keyof SoundscapeMix)[]).forEach((k) => {
            const slider = document.getElementById(`mix-${k}`) as HTMLInputElement | null;
            const lbl = document.getElementById(`mix-${k}-v`);
            if (slider) slider.value = String(mix[k]);
            if (lbl) lbl.textContent = `${Math.round(mix[k] * 100)}%`;
        });
    }

    public syncQuality(quality: GraphicsQuality): void {
        for (const b of this.qualityBtns) {
            b.classList.toggle('selected', b.dataset.quality === quality);
        }
    }

    public syncFps(fps: FpsCap): void {
        for (const b of this.fpsBtns) {
            b.classList.toggle('selected', Number(b.dataset.fps) === fps);
        }
    }

    public syncGraphics(quality: GraphicsQuality, fps: FpsCap): void {
        this.syncQuality(quality);
        this.syncFps(fps);
    }
}