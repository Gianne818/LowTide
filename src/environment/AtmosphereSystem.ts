import * as THREE from 'three';
import {
    getDiurnalCyclePositionInto,
    resolveTimeConfigInto,
    TIME_CONFIGS,
    type DiurnalPhase,
    type MutableDiurnalCyclePosition,
    type MutableTimeConfig,
    type TimeConfig,
    type TimePaletteOverride,
} from '../assets/palettes/timePalettes';
import type { WaterSystem } from './WaterSystem';

// Modern Three.js (r155+) removed the legacy PI multiplier on directional/hemisphere lights.
// Adjust to 1.0 if using legacy lighting; ~2.8 matches the r128 ACESFilmic prototype 1:1.
const LIGHT_INTENSITY_SCALE = 2.8;
const NIGHT_STORM_TINT = {
    skyBg: 0x1a2230,
    fogColor: 0x1d2736,
    waterDeep: 0x182332,
    waterShallow: 0x29394b,
    dappleColor: 0x384b61,
    foamColor: 0x677c91,
};

function createScratchTimeConfig(): MutableTimeConfig {
    const init = TIME_CONFIGS.morning;
    return {
        ...init,
        sunPos: [init.sunPos[0], init.sunPos[1], init.sunPos[2]],
    };
}

export class AtmosphereSystem {
    public readonly hemiLight: THREE.HemisphereLight;
    public readonly sunLight: THREE.DirectionalLight;
    public readonly fillLight: THREE.DirectionalLight;

    private readonly scene: THREE.Scene;
    private readonly water: WaterSystem;
    private zoneOverride?: TimePaletteOverride;
    private fogClearBlend = 0;
    private baseFogDensity: number = TIME_CONFIGS.morning.fogDensity;
    private cameraFogAdd = 0;

    // Scratch objects to avoid per-frame garbage collection
    private readonly tmpColor = new THREE.Color();
    private readonly tmpColorA = new THREE.Color();
    private readonly tmpColorB = new THREE.Color();
    private readonly tmpSunPos = new THREE.Vector3();
    private readonly tmpCyclePos: MutableDiurnalCyclePosition = {
        from: 'morning',
        to: 'golden',
        blend: 0,
        displayPhase: 'morning',
    };
    private readonly tmpCfgA: MutableTimeConfig = createScratchTimeConfig();
    private readonly tmpCfgB: MutableTimeConfig = createScratchTimeConfig();
    private readonly blendedCfg: MutableTimeConfig = createScratchTimeConfig();

    // Weather state (deterministic global schedule derived from UTC cycleSeconds)
    private raining = false;
    private rainFactor = 0;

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
        this.sunLight.shadow.mapSize.width = 1024;
        this.sunLight.shadow.mapSize.height = 1024;
        this.sunLight.shadow.camera.near = 2;
        this.sunLight.shadow.camera.far = 70;
        const dShadow = 20;
        this.sunLight.shadow.camera.left = -dShadow;
        this.sunLight.shadow.camera.right = dShadow;
        this.sunLight.shadow.camera.top = dShadow;
        this.sunLight.shadow.camera.bottom = -dShadow;
        this.sunLight.shadow.bias = -0.0012;
        this.sunLight.shadow.normalBias = 0.06;
        this.scene.add(this.sunLight);

        this.fillLight = new THREE.DirectionalLight(0xb9d6d8, 0.2 * LIGHT_INTENSITY_SCALE);
        this.fillLight.position.set(-14, 10, -16);
        this.scene.add(this.fillLight);
    }

    public setZoneOverride(override?: TimePaletteOverride): void {
        this.zoneOverride = override;
    }

    public setFogClearBlend(blend: number): void {
        this.fogClearBlend = THREE.MathUtils.clamp(blend, 0, 1);
    }

    public setShadowQuality(enabled: boolean, mapSize: 512 | 1024): void {
        this.sunLight.castShadow = enabled;
        if (!enabled) return;
        const changed =
            this.sunLight.shadow.mapSize.width !== mapSize ||
            this.sunLight.shadow.mapSize.height !== mapSize;
        this.sunLight.shadow.mapSize.width = mapSize;
        this.sunLight.shadow.mapSize.height = mapSize;
        this.sunLight.shadow.bias = mapSize === 512 ? -0.0022 : -0.0012;
        this.sunLight.shadow.normalBias = mapSize === 512 ? 0.09 : 0.06;
        if (changed && this.sunLight.shadow.map) {
            this.sunLight.shadow.map.dispose();
            this.sunLight.shadow.map = null;
        }
    }

    private isScheduledRain(cycleSeconds: number): boolean {
        const slot = Math.floor(cycleSeconds / 90);
        // Deterministic integer hash so all clients share identical shower windows
        let h = (slot ^ 0x9e3779b9) >>> 0;
        h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
        h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
        h = (h ^ (h >>> 16)) >>> 0;
        return h % 100 < 24;
    }

    public syncInstant(cycleSeconds: number): void {
        this.raining = this.isScheduledRain(cycleSeconds);
        this.rainFactor = this.raining ? 1 : 0;
        this.update(10, cycleSeconds);
    }

    public getRainFactor(): number {
        return this.rainFactor;
    }

    public isRaining(): boolean {
        return this.raining;
    }

    public getCurrentPhase(cycleSeconds: number): DiurnalPhase {
        return getDiurnalCyclePositionInto(cycleSeconds, this.tmpCyclePos).displayPhase;
    }

    private lerpHex(hexA: number, hexB: number, t: number): number {
        this.tmpColorA.setHex(hexA);
        this.tmpColorB.setHex(hexB);
        return this.tmpColorA.lerp(this.tmpColorB, t).getHex();
    }

    private computeCycleConfig(cycleSeconds: number): TimeConfig {
        const pos = getDiurnalCyclePositionInto(cycleSeconds, this.tmpCyclePos);
        const a = resolveTimeConfigInto(pos.from, this.tmpCfgA, this.zoneOverride);
        const b = resolveTimeConfigInto(pos.to, this.tmpCfgB, this.zoneOverride);
        const t = pos.blend;
        const out = this.blendedCfg;

        out.label = TIME_CONFIGS[pos.displayPhase].label;
        out.skyBg = this.lerpHex(a.skyBg, b.skyBg, t);
        out.fogColor = this.lerpHex(a.fogColor, b.fogColor, t);
        const overriddenFog = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t);
        if (this.fogClearBlend > 0.001 && this.zoneOverride?.fogDensity !== undefined) {
            const baseFog = THREE.MathUtils.lerp(
                TIME_CONFIGS[pos.from].fogDensity,
                TIME_CONFIGS[pos.to].fogDensity,
                t,
            );
            out.fogDensity = THREE.MathUtils.lerp(overriddenFog, baseFog, this.fogClearBlend);
        } else {
            out.fogDensity = overriddenFog;
        }
        out.waterDeep = this.lerpHex(a.waterDeep, b.waterDeep, t);
        out.waterShallow = this.lerpHex(a.waterShallow, b.waterShallow, t);
        out.dappleColor = this.lerpHex(a.dappleColor, b.dappleColor, t);
        out.foamColor = this.lerpHex(a.foamColor, b.foamColor, t);
        out.sunColor = this.lerpHex(a.sunColor, b.sunColor, t);
        out.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t);
        out.sunPos[0] = THREE.MathUtils.lerp(a.sunPos[0], b.sunPos[0], t);
        out.sunPos[1] = THREE.MathUtils.lerp(a.sunPos[1], b.sunPos[1], t);
        out.sunPos[2] = THREE.MathUtils.lerp(a.sunPos[2], b.sunPos[2], t);
        out.hemiSky = this.lerpHex(a.hemiSky, b.hemiSky, t);
        out.hemiGround = this.lerpHex(a.hemiGround, b.hemiGround, t);
        out.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t);
        out.lanternBoost = THREE.MathUtils.lerp(a.lanternBoost, b.lanternBoost, t);
        out.fireflies = THREE.MathUtils.lerp(a.fireflies, b.fireflies, t);
        out.pollen = THREE.MathUtils.lerp(a.pollen, b.pollen, t);
        out.stars = THREE.MathUtils.lerp(a.stars, b.stars, t);
        out.rain = this.rainFactor;

        if (this.rainFactor > 0.001) {
            const drizzle = TIME_CONFIGS.drizzle;
            const rf = this.rainFactor;
            const nightMix = out.stars;
            const stormSky = this.lerpHex(drizzle.skyBg, NIGHT_STORM_TINT.skyBg, nightMix);
            const stormFog = this.lerpHex(drizzle.fogColor, NIGHT_STORM_TINT.fogColor, nightMix);
            const stormDeep = this.lerpHex(drizzle.waterDeep, NIGHT_STORM_TINT.waterDeep, nightMix);
            const stormShallow = this.lerpHex(drizzle.waterShallow, NIGHT_STORM_TINT.waterShallow, nightMix);
            const stormDapple = this.lerpHex(drizzle.dappleColor, NIGHT_STORM_TINT.dappleColor, nightMix);
            const stormFoam = this.lerpHex(drizzle.foamColor, NIGHT_STORM_TINT.foamColor, nightMix);

            out.skyBg = this.lerpHex(out.skyBg, stormSky, rf * 0.85);
            out.fogColor = this.lerpHex(out.fogColor, stormFog, rf * 0.85);
            out.fogDensity = THREE.MathUtils.lerp(out.fogDensity, Math.max(out.fogDensity, drizzle.fogDensity), rf);
            out.waterDeep = this.lerpHex(out.waterDeep, stormDeep, rf * 0.82);
            out.waterShallow = this.lerpHex(out.waterShallow, stormShallow, rf * 0.82);
            out.dappleColor = this.lerpHex(out.dappleColor, stormDapple, rf * 0.82);
            out.foamColor = this.lerpHex(out.foamColor, stormFoam, rf * 0.78);
            out.sunColor = this.lerpHex(out.sunColor, drizzle.sunColor, rf * 0.6);
            out.sunIntensity = THREE.MathUtils.lerp(out.sunIntensity, out.sunIntensity * 0.56, rf);
            out.hemiSky = this.lerpHex(out.hemiSky, drizzle.hemiSky, rf * (0.65 - nightMix * 0.35));
            out.lanternBoost = Math.max(out.lanternBoost, THREE.MathUtils.lerp(out.lanternBoost, drizzle.lanternBoost, rf));
            out.pollen *= 1 - rf;
            out.fireflies *= 1 - rf * 0.85;
            out.stars *= 1 - rf;
        }

        return out;
    }

    private updateWeather(dt: number, cycleSeconds: number): void {
        this.raining = this.isScheduledRain(cycleSeconds);
        const target = this.raining ? 1 : 0;
        this.rainFactor = THREE.MathUtils.lerp(this.rainFactor, target, Math.min(1, dt * 0.16));
        if (this.rainFactor < 0.002 && !this.raining) this.rainFactor = 0;
    }

    public update(
        dt: number,
        cycleSeconds: number,
        fogDensityMult = 1.0,
        fogDensityAdd = 0.0,
    ): TimeConfig {
        this.updateWeather(dt, cycleSeconds);
        const cfg = this.computeCycleConfig(cycleSeconds);
        const lerpRate = Math.min(1, dt * 2.4);

        // Sky & fog
        if (this.scene.background instanceof THREE.Color) {
            this.tmpColor.setHex(cfg.skyBg);
            this.scene.background.lerp(this.tmpColor, lerpRate);
        }

        if (this.scene.fog instanceof THREE.FogExp2) {
            this.tmpColor.setHex(cfg.fogColor);
            this.scene.fog.color.lerp(this.tmpColor, lerpRate);
            this.baseFogDensity = THREE.MathUtils.lerp(
                this.baseFogDensity,
                cfg.fogDensity * fogDensityMult,
                lerpRate,
            );
            this.cameraFogAdd = fogDensityAdd;
            const totalDensity = this.baseFogDensity + this.cameraFogAdd;
            this.scene.fog.density = totalDensity;
            this.water.uniforms.uFogColor.value.copy(this.scene.fog.color);
            this.water.uniforms.uFogDensity.value = totalDensity;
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
        this.tmpSunPos.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);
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

    public setFogDepthScale(scale: number): void {
        if (this.scene.fog instanceof THREE.FogExp2) {
            const scaled = (this.baseFogDensity + this.cameraFogAdd) * scale;
            this.scene.fog.density = scaled;
            this.water.uniforms.uFogDensity.value = scaled;
        }
    }

    public dispose(): void {
        this.scene.remove(this.hemiLight, this.sunLight, this.fillLight);
        this.sunLight.shadow.map?.dispose();
    }
}