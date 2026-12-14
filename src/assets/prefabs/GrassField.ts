import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';

export interface GrassSample {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

export interface FlowerSample {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly color: number;
}

export interface GrassFieldOptions {
    readonly samples: readonly GrassSample[];
    readonly flowerCount?: number;
    readonly grassPalette?: readonly number[];
    readonly flowerColors?: readonly number[];
    readonly flowerSamples?: readonly FlowerSample[];
    readonly lowQuality?: boolean;
}

interface SharedGrassAssets {
    readonly bladeGeo: THREE.BufferGeometry;
    readonly grassMat: THREE.Material;
    readonly flowerGeo: THREE.BufferGeometry;
    readonly flowerMat: THREE.Material;
    readonly uTime: { value: number };
    readonly uPlayerPos: { value: THREE.Vector3 };
}

const grassWindTime = { value: 0 };
const grassPlayerPos = { value: new THREE.Vector3(0, 0, 0) };
const grassWinterSnow = { value: 0 };
const grassSeasonalColor = { value: new THREE.Color(0xdce8f4) };

export function setGrassSeasonalTint(amount: number, hex?: number): void {
    grassWinterSnow.value = amount;
    if (hex !== undefined) grassSeasonalColor.value.setHex(hex);
}

export function setGrassWinterSnow(amount: number): void {
    setGrassSeasonalTint(amount, 0xdce8f4);
}
let sharedGrassGeos: { bladeGeo: THREE.BufferGeometry; flowerGeo: THREE.BufferGeometry } | null = null;
let sharedGrassAssetsStd: SharedGrassAssets | null = null;
let sharedGrassAssetsLow: SharedGrassAssets | null = null;

function getSharedGrassAssets(lowQuality = false): SharedGrassAssets {
    if (lowQuality && sharedGrassAssetsLow) return sharedGrassAssetsLow;
    if (!lowQuality && sharedGrassAssetsStd) return sharedGrassAssetsStd;

    if (!sharedGrassGeos) {
        const bladeGeo = new THREE.BufferGeometry();
        const bVerts = new Float32Array([-0.042, 0.0, 0.0, 0.042, 0.0, 0.0, 0.0, 0.38, 0.0]);
        bladeGeo.setAttribute('position', new THREE.BufferAttribute(bVerts, 3));
        bladeGeo.computeVertexNormals();
        const flowerGeo = new THREE.OctahedronGeometry(0.055, 0);
        sharedGrassGeos = { bladeGeo, flowerGeo };
    }

    const { bladeGeo, flowerGeo } = sharedGrassGeos;
    const grassMat = lowQuality
        ? new THREE.MeshLambertMaterial({ color: 0x89b15c, side: THREE.DoubleSide })
        : new THREE.MeshStandardMaterial({
              color: 0x89b15c,
              roughness: 0.86,
              side: THREE.DoubleSide,
          });
    grassMat.customProgramCacheKey = () => 'lowtide_grass_v5';
    grassMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = grassWindTime;
        shader.uniforms.uPlayerPos = grassPlayerPos;
        shader.uniforms.uWinterSnow = grassWinterSnow;
        shader.uniforms.uSeasonalColor = grassSeasonalColor;
        shader.vertexShader =
            `
        uniform float uTime;
        uniform vec3 uPlayerPos;
        uniform float uWinterSnow;
        varying float vWinterFrost;
        varying float vSnowDrift;
      ` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
        #include <begin_vertex>
        vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float tipFactor = clamp(position.y / 0.38, 0.0, 1.0);
        float driftPatch = 0.5 + 0.5 * sin(instWorld.x * 0.32 + 1.1) * cos(instWorld.z * 0.28 - 0.7);
        float finePatch = 0.5 + 0.5 * sin(instWorld.x * 0.95 - instWorld.z * 0.78);
        float snowDepth = smoothstep(0.10, 0.65, driftPatch * 0.58 + finePatch * 0.42);
        vSnowDrift = snowDepth;
        // Noticeably bury grass tufts (~45% shorter in deep drifts) so they nestle snugly into the snow
        float buryFactor = clamp(uWinterSnow * (0.48 + 0.52 * snowDepth), 0.0, 1.0);
        transformed.y = transformed.y * mix(1.0, 0.54, buryFactor) - 0.036 * buryFactor;
        // Coat the wide visible body of blades (not just the 1px tip!) with heavy winter snow/frost
        vWinterFrost = clamp((0.35 + 0.65 * snowDepth) * (0.48 + 0.52 * smoothstep(0.0, 0.55, tipFactor)), 0.0, 1.0);
        float sway = sin(uTime * 1.7 + instWorld.x * 0.65 + instWorld.z * 0.55) * 0.10 * mix(1.0, 0.45, buryFactor);
        transformed.x += sway * tipFactor * tipFactor;

        // Gently part grass outward around the Wanderer's footsteps
        vec2 toGrass = instWorld.xz - uPlayerPos.xz;
        float pDist = length(toGrass);
        if (pDist < 0.95 && pDist > 0.001) {
          float push = (1.0 - pDist / 0.95) * 0.26 * tipFactor;
          vec2 dir = toGrass / pDist;
          transformed.x += dir.x * push;
          transformed.z += dir.y * push;
          transformed.y -= push * 0.35;
        }
        `,
        );
        shader.fragmentShader =
            `
        uniform float uWinterSnow;
        uniform vec3 uSeasonalColor;
        varying float vWinterFrost;
        varying float vSnowDrift;
      ` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
        #include <color_fragment>
        // Multi-tone winter tufts: muted pale winter sage at base -> bright snow-coated upper body
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.58, 0.12));
        vec3 winterSage = mix(diffuseColor.rgb, vec3(lum * 1.15) * vec3(0.84, 0.96, 0.94), clamp(uWinterSnow * 0.68, 0.0, 0.68));
        float snowCoat = clamp(vWinterFrost * uWinterSnow * (0.85 + 0.35 * vSnowDrift), 0.0, 0.94);
        diffuseColor.rgb = mix(winterSage, uSeasonalColor, snowCoat);
        `,
        );
    };

    const flowerMat = lowQuality
        ? new THREE.MeshLambertMaterial()
        : new THREE.MeshStandardMaterial({ roughness: 0.75 });
    applyFogLightClearing(grassMat, 0.42);
    applyFogLightClearing(flowerMat, 0.42);

    const assets: SharedGrassAssets = {
        bladeGeo,
        grassMat,
        flowerGeo,
        flowerMat,
        uTime: grassWindTime,
        uPlayerPos: grassPlayerPos,
    };
    if (lowQuality) sharedGrassAssetsLow = assets;
    else sharedGrassAssetsStd = assets;
    return assets;
}

export class GrassField {
    public readonly group = new THREE.Group();

    private readonly assets: SharedGrassAssets;
    private readonly grassInst: THREE.InstancedMesh;
    private readonly flowerInst: THREE.InstancedMesh | null = null;

    constructor(options: GrassFieldOptions) {
        this.assets = getSharedGrassAssets(Boolean(options.lowQuality));
        const {
            samples,
            flowerCount = 135,
            grassPalette = [0x6f9849, 0x82ab55, 0x97bb62, 0x769f50],
            flowerColors = [0xf7f2e4, 0xf2c6cc, 0xc7d9ee, 0xf4e095],
            flowerSamples,
        } = options;

        const dummy = new THREE.Object3D();
        const tmpColor = new THREE.Color();

        this.grassInst = new THREE.InstancedMesh(
            this.assets.bladeGeo,
            this.assets.grassMat,
            samples.length,
        );
        for (let i = 0; i < samples.length; i++) {
            const s = samples[i]!;
            dummy.position.set(s.x, s.y, s.z);
            dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
            const sc = 0.72 + Math.random() * 0.75;
            dummy.scale.set(sc, sc * (0.85 + Math.random() * 0.45), sc);
            dummy.updateMatrix();
            this.grassInst.setMatrixAt(i, dummy.matrix);
            tmpColor.setHex(grassPalette[i % grassPalette.length]!);
            this.grassInst.setColorAt(i, tmpColor);
        }
        this.grassInst.instanceMatrix.needsUpdate = true;
        if (this.grassInst.instanceColor) this.grassInst.instanceColor.needsUpdate = true;
        this.group.add(this.grassInst);

        if (flowerSamples && flowerSamples.length > 0) {
            this.flowerInst = new THREE.InstancedMesh(
                this.assets.flowerGeo,
                this.assets.flowerMat,
                flowerSamples.length,
            );
            for (let i = 0; i < flowerSamples.length; i++) {
                const f = flowerSamples[i]!;
                dummy.position.set(f.x, f.y, f.z);
                dummy.rotation.set(0, 0, 0);
                dummy.scale.set(1.0, 0.7, 1.0);
                dummy.updateMatrix();
                this.flowerInst.setMatrixAt(i, dummy.matrix);
                tmpColor.setHex(f.color);
                this.flowerInst.setColorAt(i, tmpColor);
            }
            this.flowerInst.instanceMatrix.needsUpdate = true;
            if (this.flowerInst.instanceColor) this.flowerInst.instanceColor.needsUpdate = true;
            this.group.add(this.flowerInst);
        } else if (samples.length > 0 && flowerCount > 0) {
            this.flowerInst = new THREE.InstancedMesh(
                this.assets.flowerGeo,
                this.assets.flowerMat,
                flowerCount,
            );
            for (let i = 0; i < flowerCount; i++) {
                const s = samples[Math.floor((i * 17) % samples.length)]!;
                dummy.position.set(s.x, s.y + 0.3 + Math.random() * 0.12, s.z);
                dummy.rotation.set(0, 0, 0);
                dummy.scale.set(1.0, 0.7, 1.0);
                dummy.updateMatrix();
                this.flowerInst.setMatrixAt(i, dummy.matrix);
                tmpColor.setHex(flowerColors[i % flowerColors.length]!);
                this.flowerInst.setColorAt(i, tmpColor);
            }
            this.flowerInst.instanceMatrix.needsUpdate = true;
            if (this.flowerInst.instanceColor) this.flowerInst.instanceColor.needsUpdate = true;
            this.group.add(this.flowerInst);
        }
    }

    public update(elapsedTime: number, playerPos: THREE.Vector3): void {
        this.assets.uTime.value = elapsedTime;
        this.assets.uPlayerPos.value.copy(playerPos);
    }

    public dispose(): void {
        this.grassInst.dispose();
        this.flowerInst?.dispose();
    }
}