import * as THREE from 'three';
import { applyFogLightClearing } from '../assets/prefabs/MistField';
import type { TimeConfig } from '../assets/palettes/timePalettes';
import type { DetailTier as GraphicsQuality } from '../ui/SettingsDrawer';

const MOTE_COUNT = 64;
const RAIN_COUNT = 240;

interface MoteMeta {
    bx: number;
    by: number;
    bz: number;
    phase: number;
    speed: number;
}

interface RainDrop {
    x: number;
    y: number;
    z: number;
    speed: number;
}

export class WeatherParticles {
    private readonly scene: THREE.Scene;
    private readonly moteGeo: THREE.BufferGeometry;
    private readonly moteMat: THREE.ShaderMaterial;
    private readonly motePoints: THREE.Points;
    private readonly moteMeta: MoteMeta[] = [];

    private readonly rainGeo: THREE.BufferGeometry;
    private readonly rainMat: THREE.LineBasicMaterial;
    private readonly rainLines: THREE.LineSegments;
    private readonly rainDrops: RainDrop[] = [];

    private readonly tmpColor = new THREE.Color();
    private rainRippleTimer = 0;
    private activeMoteCount = MOTE_COUNT;
    private activeRainCount = RAIN_COUNT;

    constructor(scene: THREE.Scene, getTerrainHeight?: (x: number, z: number) => number) {
        this.scene = scene;

        // Floating pollen & glowing fireflies (screen-space pixel sized for OrthographicCamera)
        this.moteGeo = new THREE.BufferGeometry();
        const motePositions = new Float32Array(MOTE_COUNT * 3);
        const motePhases = new Float32Array(MOTE_COUNT);
        const moteSizes = new Float32Array(MOTE_COUNT);
        for (let i = 0; i < MOTE_COUNT; i++) {
            motePhases[i] = Math.random() * Math.PI * 2;
            moteSizes[i] = 10 + Math.random() * 10;
        }
        this.moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
        this.moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhases, 1));
        this.moteGeo.setAttribute('aSize', new THREE.BufferAttribute(moteSizes, 1));

        this.moteMat = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uOpacity: { value: 0.55 },
                uFireflyMix: { value: 0.0 },
                uColor: { value: new THREE.Color(0xfff3c4) },
                uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
            },
            vertexShader: `
                attribute float aPhase;
                attribute float aSize;
                uniform float uTime;
                uniform float uFireflyMix;
                uniform float uPixelRatio;
                varying float vPulse;
                void main() {
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    gl_Position = projectionMatrix * mvPosition;
                    float twinkle = 0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * 2.4 + aPhase * 3.1));
                    vPulse = mix(0.85, twinkle, uFireflyMix);
                    gl_PointSize = aSize * uPixelRatio * mix(0.65, 1.25, uFireflyMix) * (0.85 + 0.25 * twinkle);
                }
            `,
            fragmentShader: `
                uniform float uOpacity;
                uniform float uFireflyMix;
                uniform vec3 uColor;
                varying float vPulse;
                void main() {
                    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
                    if (d > 1.0) discard;
                    float core = smoothstep(0.55, 0.0, d);
                    float halo = pow(1.0 - d, 2.2);
                    float shape = mix(halo * 0.75, halo * 0.85 + core * 0.65, uFireflyMix);
                    vec3 col = mix(uColor, vec3(1.0, 0.96, 0.78), core * uFireflyMix * 0.65);
                    gl_FragColor = vec4(col, shape * uOpacity * vPulse);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.motePoints = new THREE.Points(this.moteGeo, this.moteMat);
        this.motePoints.renderOrder = 4;
        this.scene.add(this.motePoints);

        // Gentle drizzle rain streaks
        this.rainGeo = new THREE.BufferGeometry();
        const rainPos = new Float32Array(RAIN_COUNT * 6);
        for (let i = 0; i < RAIN_COUNT; i++) {
            this.rainDrops.push({
                x: (Math.random() - 0.5) * 34,
                y: Math.random() * 14,
                z: (Math.random() - 0.5) * 30 + 1,
                speed: 11 + Math.random() * 4,
            });
        }
        this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
        this.rainMat = new THREE.LineBasicMaterial({
            color: 0xeef6f8,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            fog: true,
        });
        applyFogLightClearing(this.rainMat, 0.55, 0.78, 0.72);
        this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
        this.rainLines.renderOrder = 4;
        this.scene.add(this.rainLines);

        this.reseedMotes(getTerrainHeight ?? (() => 0));
    }

    public setQuality(quality: GraphicsQuality): void {
        const ratio = quality === 'low' ? 0.35 : quality === 'medium' ? 0.65 : 1.0;
        this.activeMoteCount = Math.max(1, Math.round(MOTE_COUNT * ratio));
        this.activeRainCount = Math.max(1, Math.round(RAIN_COUNT * ratio));
        this.moteGeo.setDrawRange(0, this.activeMoteCount);
        this.rainGeo.setDrawRange(0, this.activeRainCount * 2);
    }

    public reseedMotes(getTerrainHeight: (x: number, z: number) => number): void {
        this.moteMeta.length = 0;
        const pos = this.moteGeo.attributes.position as THREE.BufferAttribute;

        for (let i = 0; i < MOTE_COUNT; i++) {
            const bx = (Math.random() - 0.5) * 24;
            const bz = (Math.random() - 0.5) * 22 + 1;
            const by = Math.max(0.6, getTerrainHeight(bx, bz) + 0.6 + Math.random() * 2.8);
            pos.setXYZ(i, bx, by, bz);
            this.moteMeta.push({
                bx,
                by,
                bz,
                phase: Math.random() * Math.PI * 2,
                speed: 0.5 + Math.random() * 0.7,
            });
        }
        pos.needsUpdate = true;
    }

    public update(
        dt: number,
        elapsedTime: number,
        cfg: TimeConfig,
        tideY: number,
        onRainSplash?: (x: number, z: number, strength: number) => void,
    ): void {
        // Pollen / fireflies
        const moteTargetOpacity = Math.max(cfg.pollen * 0.42, cfg.fireflies * 0.95);
        this.moteMat.uniforms.uTime.value = elapsedTime;
        this.moteMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
            this.moteMat.uniforms.uOpacity.value as number,
            moteTargetOpacity,
            dt * 2.5,
        );
        this.moteMat.uniforms.uFireflyMix.value = THREE.MathUtils.lerp(
            this.moteMat.uniforms.uFireflyMix.value as number,
            cfg.fireflies,
            dt * 2.0,
        );
        this.tmpColor.setHex(cfg.fireflies > 0.3 ? 0xffdf78 : 0xfbf8e8);
        (this.moteMat.uniforms.uColor.value as THREE.Color).lerp(this.tmpColor, dt * 2.0);
        this.moteMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);

        const mp = this.moteGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < this.activeMoteCount; i++) {
            const m = this.moteMeta[i]!;
            const x = m.bx + Math.sin(elapsedTime * m.speed + m.phase) * 0.55;
            const y = m.by + Math.cos(elapsedTime * m.speed * 0.8 + m.phase) * 0.32;
            const z = m.bz + Math.cos(elapsedTime * m.speed * 0.65 + m.phase) * 0.55;
            mp.setXYZ(i, x, y, z);
        }
        mp.needsUpdate = true;

        // Drizzle rain
        this.rainMat.opacity = THREE.MathUtils.lerp(this.rainMat.opacity, cfg.rain * 0.52, dt * 2.5);
        this.rainLines.visible = this.rainMat.opacity > 0.01;
        if (this.rainLines.visible) {
            const rp = this.rainGeo.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < this.activeRainCount; i++) {
                const d = this.rainDrops[i]!;
                d.y -= d.speed * dt;
                d.x -= 1.2 * dt;
                if (d.y < tideY) {
                    d.y = 11 + Math.random() * 4;
                    d.x = (Math.random() - 0.5) * 34;
                    d.z = (Math.random() - 0.5) * 30 + 1;
                }
                rp.setXYZ(i * 2, d.x, d.y, d.z);
                rp.setXYZ(i * 2 + 1, d.x - 0.1, d.y - 0.72, d.z);
            }
            rp.needsUpdate = true;

            this.rainRippleTimer -= dt;
            if (this.rainRippleTimer <= 0) {
                this.rainRippleTimer = 0.24;
                onRainSplash?.((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 20 + 2, 0.38);
            }
        }
    }

    public dispose(): void {
        this.scene.remove(this.motePoints, this.rainLines);
        this.moteGeo.dispose();
        this.moteMat.dispose();
        this.rainGeo.dispose();
        this.rainMat.dispose();
    }
}