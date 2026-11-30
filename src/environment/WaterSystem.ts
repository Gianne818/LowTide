import * as THREE from 'three';
import waterVert from '../assets/shaders/water.vert.glsl?raw';
import waterFrag from '../assets/shaders/water.frag.glsl?raw';
import { TIME_CONFIGS } from '../assets/palettes/timePalettes';

const MAX_RIPPLES = 10;
const HMAP_SIZE = 256;

export interface WaterHeightMapConfig {
    readonly worldSize: number;
    readonly getTerrainHeight: (x: number, z: number) => number;
    readonly getFoamMask?: (x: number, z: number) => number;
}

export interface WaterUniforms {
    [uniform: string]: THREE.IUniform<unknown>;
    uTime: THREE.IUniform<number>;
    uTideY: THREE.IUniform<number>;
    uWorldSize: THREE.IUniform<number>;
    uHeightMap: THREE.IUniform<THREE.DataTexture>;
    uDeepColor: THREE.IUniform<THREE.Color>;
    uShallowColor: THREE.IUniform<THREE.Color>;
    uDappleColor: THREE.IUniform<THREE.Color>;
    uFoamColor: THREE.IUniform<THREE.Color>;
    uFogColor: THREE.IUniform<THREE.Color>;
    uFogDensity: THREE.IUniform<number>;
    uRipples: THREE.IUniform<THREE.Vector4[]>;
}

export class WaterSystem {
    public readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    public readonly uniforms: WaterUniforms;

    private readonly ripples: THREE.Vector4[] = [];
    private nextRippleIdx = 0;
    private elapsedTime = 0;
    private heightMapTex: THREE.DataTexture;

    constructor(scene: THREE.Scene, initialConfig?: WaterHeightMapConfig) {
        for (let i = 0; i < MAX_RIPPLES; i++) {
            this.ripples.push(new THREE.Vector4(0, 0, -99, 0));
        }

        this.heightMapTex = this.createEmptyHeightMap();

        const init = TIME_CONFIGS.morning;
        this.uniforms = {
            uTime: { value: 0 },
            uTideY: { value: 0 },
            uWorldSize: { value: initialConfig?.worldSize ?? 44 },
            uHeightMap: { value: this.heightMapTex },
            uDeepColor: { value: new THREE.Color(init.waterDeep) },
            uShallowColor: { value: new THREE.Color(init.waterShallow) },
            uDappleColor: { value: new THREE.Color(init.dappleColor) },
            uFoamColor: { value: new THREE.Color(init.foamColor) },
            uFogColor: { value: new THREE.Color(init.fogColor) },
            uFogDensity: { value: init.fogDensity },
            uRipples: { value: this.ripples },
        };

        const geo = new THREE.PlaneGeometry(360, 360, 72, 72);
        geo.rotateX(-Math.PI / 2);

        const mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: waterVert,
            fragmentShader: waterFrag,
            transparent: true,
            depthWrite: false,
        });

        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.position.y = 0;
        this.mesh.renderOrder = 2;
        scene.add(this.mesh);

        if (initialConfig) {
            this.rebuildHeightMap(initialConfig);
        }
    }

    private createEmptyHeightMap(): THREE.DataTexture {
        const data = new Uint8Array(HMAP_SIZE * HMAP_SIZE * 4);
        const tex = new THREE.DataTexture(data, HMAP_SIZE, HMAP_SIZE, THREE.RGBAFormat);
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.flipY = false;
        tex.needsUpdate = true;
        return tex;
    }

    public rebuildHeightMap(config: WaterHeightMapConfig): void {
        const { worldSize, getTerrainHeight, getFoamMask } = config;
        const hmapData = new Uint8Array(HMAP_SIZE * HMAP_SIZE * 4);

        for (let py = 0; py < HMAP_SIZE; py++) {
            const wz = (py / (HMAP_SIZE - 1) - 0.5) * worldSize;
            for (let px = 0; px < HMAP_SIZE; px++) {
                const wx = (px / (HMAP_SIZE - 1) - 0.5) * worldSize;
                const h = getTerrainHeight(wx, wz);
                const normH = Math.max(0, Math.min(1, (h + 1.2) / 5.0));
                const foam = getFoamMask ? Math.max(0, Math.min(1, getFoamMask(wx, wz))) : 0;

                const idx = (py * HMAP_SIZE + px) * 4;
                hmapData[idx] = Math.round(normH * 255);
                hmapData[idx + 1] = Math.round(foam * 255);
                hmapData[idx + 2] = 0;
                hmapData[idx + 3] = 255;
            }
        }

        const nextTex = new THREE.DataTexture(hmapData, HMAP_SIZE, HMAP_SIZE, THREE.RGBAFormat);
        nextTex.magFilter = THREE.LinearFilter;
        nextTex.minFilter = THREE.LinearFilter;
        nextTex.flipY = false;
        nextTex.needsUpdate = true;

        this.heightMapTex.dispose();
        this.heightMapTex = nextTex;
        this.uniforms.uHeightMap.value = nextTex;
        this.uniforms.uWorldSize.value = worldSize;
        this.clearRipples();
    }

    public spawnRipple(x: number, z: number, strength = 1.0): void {
        this.ripples[this.nextRippleIdx]!.set(x, z, this.elapsedTime, strength);
        this.nextRippleIdx = (this.nextRippleIdx + 1) % MAX_RIPPLES;
    }

    public clearRipples(): void {
        for (let i = 0; i < MAX_RIPPLES; i++) {
            this.ripples[i]!.set(0, 0, -99, 0);
        }
        this.nextRippleIdx = 0;
    }

    public update(elapsedTime: number, tideY: number): void {
        this.elapsedTime = elapsedTime;
        this.mesh.position.y = tideY;
        this.uniforms.uTideY.value = tideY;
        this.uniforms.uTime.value = elapsedTime;
    }

    public dispose(scene: THREE.Scene): void {
        scene.remove(this.mesh);
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
        this.heightMapTex.dispose();
    }
}