import * as THREE from 'three';
import { TIME_CONFIGS } from '../assets/palettes/timePalettes';
import { CameraRig } from './CameraRig';

export class Engine {
    readonly scene: THREE.Scene;
    readonly renderer: THREE.WebGLRenderer;
    elapsedTime = 0;

    private lastTime = performance.now();
    private rafId = 0;

    constructor(container: HTMLElement, private cameraRig: CameraRig) {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(TIME_CONFIGS.morning.skyBg);
        this.scene.fog = new THREE.FogExp2(TIME_CONFIGS.morning.fogColor, TIME_CONFIGS.morning.fogDensity);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 0.92;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        container.appendChild(this.renderer.domElement);

        window.addEventListener('resize', () => {
            const w = window.innerWidth;
            const h = Math.max(1, window.innerHeight);
            this.cameraRig.resize(w, h);
            this.renderer.setSize(w, h);
        });
    }

    start(onTick: (dt: number, elapsed: number) => void): void {
        this.lastTime = performance.now();
        const loop = (now: number) => {
            this.rafId = requestAnimationFrame(loop);
            const dt = Math.min(0.05, (now - this.lastTime) / 1000);
            this.lastTime = now;
            this.elapsedTime += dt;
            onTick(dt, this.elapsedTime);
            this.renderer.render(this.scene, this.cameraRig.camera);
        };
        this.rafId = requestAnimationFrame(loop);
    }

    stop(): void {
        cancelAnimationFrame(this.rafId);
    }
}