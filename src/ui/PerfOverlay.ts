import * as THREE from 'three';
import type { GraphicsQuality } from './SettingsDrawer';

/**
 * Lightweight opt-in performance readout (`?perf=1`) updating at 4 Hz
 * without touching layout or glass compositing.
 */
export class PerfOverlay {
    private readonly el: HTMLDivElement;
    private lastFlushMs = 0;
    private frameCount = 0;
    private accumDt = 0;

    constructor() {
        this.el = document.createElement('div');
        this.el.setAttribute('aria-hidden', 'true');
        this.el.style.cssText = [
            'position:fixed',
            'top:max(10px, env(safe-area-inset-top))',
            'left:max(10px, env(safe-area-inset-left))',
            'z-index:70',
            'pointer-events:none',
            'padding:4px 8px',
            'border-radius:8px',
            'background:rgba(10,16,18,0.82)',
            'border:1px solid rgba(255,255,255,0.16)',
            'color:#e9f7f2',
            'font:500 11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace',
            'white-space:pre',
        ].join(';');
        this.el.textContent = 'perf: warming up';
        document.body.appendChild(this.el);
    }

    public update(
        dt: number,
        nowMs: number,
        renderer: THREE.WebGLRenderer,
        scene: THREE.Scene,
        quality: GraphicsQuality,
    ): void {
        this.frameCount++;
        this.accumDt += dt;
        if (nowMs - this.lastFlushMs < 250) return;

        const fps = this.accumDt > 0 ? Math.round(this.frameCount / this.accumDt) : 0;
        this.lastFlushMs = nowMs;
        this.frameCount = 0;
        this.accumDt = 0;

        let visiblePointLights = 0;
        scene.traverse((obj) => {
            if (obj instanceof THREE.PointLight && obj.visible) {
                visiblePointLights++;
            }
        });

        const { calls, triangles } = renderer.info.render;
        const dpr = renderer.getPixelRatio().toFixed(2);
        this.el.textContent =
            `${fps} FPS · ${quality.toUpperCase()} · dpr ${dpr}\n` +
            `calls ${calls} · tris ${(triangles / 1000).toFixed(1)}k · ptLights ${visiblePointLights}`;
    }

    public dispose(): void {
        this.el.remove();
    }
}
