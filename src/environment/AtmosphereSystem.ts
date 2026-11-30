import * as THREE from 'three';
import {
    resolveTimeConfig,
    TIME_CONFIGS,
    type TimeConfig,
    type TimeMode,
    type TimePaletteOverride,
} from '../assets/palettes/timePalettes';
import type { WaterSystem } from './WaterSystem';

// Modern Three.js (r155+) removed the legacy PI multiplier on directional/hemisphere lights.
// Adjust to 1.0 if using legacy lighting; ~2.8 matches the r128 ACESFilmic prototype 1:1.
const LIGHT_INTENSITY_SCALE = 2.8;

export class AtmosphereSystem {
    public readonly hemiLight: THREE.HemisphereLight;
    public readonly sunLight: THREE.DirectionalLight;
    public readonly fillLight: THREE.DirectionalLight;

    private readonly scene: THREE.Scene;
    private readonly water: WaterSystem;
    private zoneOverride?: TimePaletteOverride;

    // Scratch objects to avoid per-frame garbage collection
    private readonly tmpColor = new THREE.Color();
    private readonly tmpSunPos = new THREE.Vector3();

    constructor(scene: THREE.Scene, water: WaterSystem) {
        this.scene = scene;
        this.water = water;

        const init = TIME_CONFIGS.morning;
        this.scene.background = new THREE.Color(init.skyBg);
        this.scene.fog = new THREE.FogExp2(init.fogColor, init.fogDensity);

        this.hemiLight = new THREE.HemisphereLight(
            init.hemiSky,
            init.hemiGround,
            init.hemiIntensity * LIGHT_INTENSITY_SCALE,
        );
        this.scene.add(this.hemiLight);

        this.sunLight = new THREE.DirectionalLight(
            init.sunColor,
            init.sunIntensity * LIGHT_INTENSITY_SCALE,
        );
        this.sunLight.position.set(...init.sunPos);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.width = 2048;
        this.sunLight.shadow.mapSize.height = 2048;
        this.sunLight.shadow.camera.near = 2;
        this.sunLight.shadow.camera.far = 70;
        const dShadow = 20;
        this.sunLight.shadow.camera.left = -dShadow;
        this.sunLight.shadow.camera.right = dShadow;
        this.sunLight.shadow.camera.top = dShadow;
        this.sunLight.shadow.camera.bottom = -dShadow;
        this.sunLight.shadow.bias = -0.00055;
        this.sunLight.shadow.normalBias = 0.03;
        this.scene.add(this.sunLight);

        this.fillLight = new THREE.DirectionalLight(0xb9d6d8, 0.2 * LIGHT_INTENSITY_SCALE);
        this.fillLight.position.set(-14, 10, -16);
        this.scene.add(this.fillLight);
    }

    public setZoneOverride(override?: TimePaletteOverride): void {
        this.zoneOverride = override;
    }

    public getCurrentConfig(mode: TimeMode): TimeConfig {
        return resolveTimeConfig(mode, this.zoneOverride);
    }

    public update(dt: number, mode: TimeMode): TimeConfig {
        const cfg = this.getCurrentConfig(mode);
        const lerpRate = Math.min(1, dt * 1.8);

        // Sky & fog
        if (this.scene.background instanceof THREE.Color) {
            this.tmpColor.setHex(cfg.skyBg);
            this.scene.background.lerp(this.tmpColor, lerpRate);
        }

        if (this.scene.fog instanceof THREE.FogExp2) {
            this.tmpColor.setHex(cfg.fogColor);
            this.scene.fog.color.lerp(this.tmpColor, lerpRate);
            this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, cfg.fogDensity, lerpRate);
            this.water.uniforms.uFogColor.value.copy(this.scene.fog.color);
            this.water.uniforms.uFogDensity.value = this.scene.fog.density;
        }

        // Water shader palette
        this.tmpColor.setHex(cfg.waterDeep);
        this.water.uniforms.uDeepColor.value.lerp(this.tmpColor, lerpRate);

        this.tmpColor.setHex(cfg.waterShallow);
        this.water.uniforms.uShallowColor.value.lerp(this.tmpColor, lerpRate);

        this.tmpColor.setHex(cfg.dappleColor);
        this.water.uniforms.uDappleColor.value.lerp(this.tmpColor, lerpRate);

        this.tmpColor.setHex(cfg.foamColor);
        this.water.uniforms.uFoamColor.value.lerp(this.tmpColor, lerpRate);

        // Sun & hemisphere lights
        this.tmpColor.setHex(cfg.sunColor);
        this.sunLight.color.lerp(this.tmpColor, lerpRate);
        this.sunLight.intensity = THREE.MathUtils.lerp(
            this.sunLight.intensity,
            cfg.sunIntensity * LIGHT_INTENSITY_SCALE,
            lerpRate,
        );
        this.tmpSunPos.set(...cfg.sunPos);
        this.sunLight.position.lerp(this.tmpSunPos, lerpRate);

        this.tmpColor.setHex(cfg.hemiSky);
        this.hemiLight.color.lerp(this.tmpColor, lerpRate);
        this.tmpColor.setHex(cfg.hemiGround);
        this.hemiLight.groundColor.lerp(this.tmpColor, lerpRate);
        this.hemiLight.intensity = THREE.MathUtils.lerp(
            this.hemiLight.intensity,
            cfg.hemiIntensity * LIGHT_INTENSITY_SCALE,
            lerpRate,
        );

        return cfg;
    }

    public dispose(): void {
        this.scene.remove(this.hemiLight, this.sunLight, this.fillLight);
        this.sunLight.shadow.map?.dispose();
    }
}