import * as THREE from 'three';
import type { DetailTier as GraphicsQuality } from '../../ui/SettingsDrawer';
import type { WarmLightSource } from '../../zones/ZoneTypes';

export interface MistSample {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly density: number;
}

export interface FogClearPoint {
    readonly x: number;
    readonly z: number;
    readonly strength: number;
    readonly cool?: boolean;
}

const MAX_FOG_CLEAR_LIGHTS = 16;

const fogClearUniforms = {
    uClearLights: {
        value: Array.from({ length: MAX_FOG_CLEAR_LIGHTS }, () => new THREE.Vector4()),
    },
    uClearLightCount: { value: 0 },
};

interface FogClearCandidate {
    x: number;
    z: number;
    distSq: number;
    strength: number;
    cool: number;
}

const fogClearCandidates: FogClearCandidate[] = [];

function pushFogClearCandidate(
    index: number,
    x: number,
    z: number,
    distSq: number,
    strength: number,
    cool: number,
): void {
    let slot = fogClearCandidates[index];
    if (!slot) {
        slot = { x, z, distSq, strength, cool };
        fogClearCandidates[index] = slot;
    } else {
        slot.x = x;
        slot.z = z;
        slot.distSq = distSq;
        slot.strength = strength;
        slot.cool = cool;
    }
}

/** Syncs up to 16 nearest active warm lights & glowing collectibles so mist & fog clear gently around them. */
export function updateFogClearLights(
    sources: readonly WarmLightSource[] | undefined,
    focusX: number,
    focusZ: number,
    extraPoints?: readonly FogClearPoint[],
): void {
    const out = fogClearUniforms.uClearLights.value;
    const hasWarm = sources && sources.length > 0;
    const hasExtra = extraPoints && extraPoints.length > 0;
    if (!hasWarm && !hasExtra) {
        fogClearUniforms.uClearLightCount.value = 0;
        return;
    }

    let candidateCount = 0;
    if (hasWarm) {
        for (let i = 0; i < sources.length; i++) {
            const src = sources[i]!;
            const intensity = src.getIntensity();
            if (intensity <= 0.05) continue;
            const x = src.getX();
            const z = src.getZ();
            const dx = x - focusX;
            const dz = z - focusZ;
            pushFogClearCandidate(
                candidateCount++,
                x,
                z,
                dx * dx + dz * dz,
                Math.min(1, intensity / 2.4),
                0,
            );
        }
    }
    if (hasExtra) {
        for (let i = 0; i < extraPoints.length; i++) {
            const pt = extraPoints[i]!;
            if (pt.strength <= 0.02) continue;
            const dx = pt.x - focusX;
            const dz = pt.z - focusZ;
            pushFogClearCandidate(
                candidateCount++,
                pt.x,
                pt.z,
                dx * dx + dz * dz,
                Math.min(1, pt.strength),
                pt.cool ? 1 : 0,
            );
        }
    }

    const count = Math.min(MAX_FOG_CLEAR_LIGHTS, candidateCount);
    for (let i = 0; i < count; i++) {
        let minIdx = i;
        let minDist = fogClearCandidates[i]!.distSq;
        for (let j = i + 1; j < candidateCount; j++) {
            const d = fogClearCandidates[j]!.distSq;
            if (d < minDist) {
                minDist = d;
                minIdx = j;
            }
        }
        if (minIdx !== i) {
            const tmp = fogClearCandidates[i]!;
            fogClearCandidates[i] = fogClearCandidates[minIdx]!;
            fogClearCandidates[minIdx] = tmp;
        }
        const c = fogClearCandidates[i]!;
        out[i]!.set(c.x, c.cool, c.z, c.strength);
    }
    fogClearUniforms.uClearLightCount.value = count;
}

/** Hooks a standard/lambert/basic material so scene depth fog clears around lit lanterns & collectibles. */
export function applyFogLightClearing(
    mat: THREE.Material,
    reliefScale = 0.42,
    fadeAlphaScale = 0.0,
    fogScale = 1.0,
): void {
    if (
        mat.userData.__ltFogClearApplied ||
        mat instanceof THREE.ShaderMaterial ||
        (mat as { fog?: boolean }).fog === false
    ) {
        return;
    }
    mat.userData.__ltFogClearApplied = true;
    const prevKey = mat.customProgramCacheKey?.bind(mat);
    const prevCompile = mat.onBeforeCompile?.bind(mat);
    mat.customProgramCacheKey = () =>
        `${prevKey ? prevKey() : ''}|lowtide_fog_clear_${reliefScale.toFixed(2)}_${fadeAlphaScale.toFixed(2)}_${fogScale.toFixed(2)}`;
    mat.onBeforeCompile = (shader, renderer) => {
        prevCompile?.(shader, renderer);
        shader.uniforms.uClearLights = fogClearUniforms.uClearLights;
        shader.uniforms.uClearLightCount = fogClearUniforms.uClearLightCount;
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <fog_pars_vertex>',
                `#include <fog_pars_vertex>
                #ifdef USE_FOG
                    varying vec3 vFogWorldPos;
                #endif`,
            )
            .replace(
                '#include <fog_vertex>',
                `#include <fog_vertex>
                #ifdef USE_FOG
                    vec4 ltFogWp = vec4( transformed, 1.0 );
                    #ifdef USE_BATCHING
                        ltFogWp = batchingMatrix * ltFogWp;
                    #endif
                    #ifdef USE_INSTANCING
                        ltFogWp = instanceMatrix * ltFogWp;
                    #endif
                    ltFogWp = modelMatrix * ltFogWp;
                    vFogWorldPos = ltFogWp.xyz;
                #endif`,
            );
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <fog_pars_fragment>',
                `#include <fog_pars_fragment>
                #ifdef USE_FOG
                    uniform vec4 uClearLights[${MAX_FOG_CLEAR_LIGHTS}];
                    uniform int uClearLightCount;
                    varying vec3 vFogWorldPos;
                #endif`,
            )
            .replace(
                '#include <fog_fragment>',
                `#ifdef USE_FOG
                    #ifdef FOG_EXP2
                        float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
                    #else
                        float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
                    #endif
                    float ltRelief = 0.0;
                    float ltCool = 0.0;
                    if (uClearLightCount > 0 && fogFactor > 0.002) {
                        for (int i = 0; i < ${MAX_FOG_CLEAR_LIGHTS}; i++) {
                            if (i >= uClearLightCount) break;
                            float ltD = length(vFogWorldPos.xz - uClearLights[i].xz);
                            float ltW = uClearLights[i].w;
                            float ltOuter = mix(2.2, 3.1, clamp(ltW, 0.0, 1.0));
                            float ltZone = (1.0 - smoothstep(0.45, ltOuter, ltD)) * ltW;
                            if (ltZone > ltRelief) {
                                ltRelief = ltZone;
                                ltCool = uClearLights[i].y;
                            }
                        }
                    }
                    fogFactor *= ${fogScale.toFixed(2)} * (1.0 - ltRelief * ${reliefScale.toFixed(2)});
                    vec3 ltTint = mix(vec3(1.0, 0.85, 0.56), vec3(0.55, 0.78, 1.0), ltCool);
                    vec3 ltFogCol = mix(fogColor, ltTint, ltRelief * 0.14);
                    gl_FragColor.rgb = mix( gl_FragColor.rgb, ltFogCol, fogFactor );
                    ${fadeAlphaScale > 0 ? `gl_FragColor.a *= (1.0 - fogFactor * ${fadeAlphaScale.toFixed(2)});` : ''}
                #endif`,
            );
    };
    mat.needsUpdate = true;
}

/** Traverses an Object3D subtree and applies lantern fog clearing to all standard/lambert materials. */
export function applyFogClearingToObject(root: THREE.Object3D, reliefScale = 0.42): void {
    root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (Array.isArray(obj.material)) {
            for (const m of obj.material) {
                if (m) applyFogLightClearing(m, reliefScale);
            }
        } else if (obj.material) {
            applyFogLightClearing(obj.material, reliefScale);
        }
    });
}

const sharedPlaneGeo = new THREE.PlaneGeometry(1, 1, 1, 1);

const activeMistInstances = new Set<MistField>();
let currentMistQuality: GraphicsQuality = 'high';

export class MistField {
    public readonly group = new THREE.Group();
    private readonly inst: THREE.InstancedMesh;
    private readonly mat: THREE.ShaderMaterial;
    private readonly maxCount: number;

    constructor(samples: readonly MistSample[], initialThickness = 0.5) {
        this.maxCount = samples.length;
        this.mat = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uFogColor: { value: new THREE.Color(0xc2d5ce) },
                uPlayerPos: { value: new THREE.Vector3() },
                uThickness: { value: initialThickness },
                uQualityAlphaBoost: { value: 1.0 },
                uClearProgress: { value: 0 },
                uClearLights: fogClearUniforms.uClearLights,
                uClearLightCount: fogClearUniforms.uClearLightCount,
            },
            vertexShader: `
                attribute vec3 aOffset;
                attribute float aSize;
                attribute float aDensity;
                attribute float aPhase;
                uniform vec3 uFogColor;
                uniform vec3 uPlayerPos;
                uniform float uTime;
                uniform float uThickness;
                uniform float uQualityAlphaBoost;
                uniform float uClearProgress;
                uniform vec4 uClearLights[${MAX_FOG_CLEAR_LIGHTS}];
                uniform int uClearLightCount;
                varying vec2 vUv;
                varying float vPhase;
                varying float vAlphaGain;
                varying float vMaxAlpha;
                varying vec3 vMistCol;

                void main() {
                    vUv = uv;
                    vPhase = aPhase;

                    vec3 center = aOffset;
                    center.x += sin(uTime * 0.22 + aPhase) * 0.7;
                    center.z += cos(uTime * 0.18 + aPhase * 1.3) * 0.55;
                    center.y += sin(uTime * 0.35 + aPhase * 0.7) * 0.14;

                    // Camera-facing soft billboard; expands vertically at low/bench camera angles
                    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
                    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
                    float camPitchY = abs(viewMatrix[1][2]);
                    float lowAngle = smoothstep(0.48, 0.18, camPitchY);

                    float width = aSize * mix(1.0, 1.28, lowAngle);
                    float height = aSize * mix(0.72, 1.18, lowAngle);
                    center.y += lowAngle * 0.55;
                    vec3 worldPos = center + camRight * (position.x * width) + camUp * (position.y * height);

                    // Evaluate player/camera/16-light clearing per billboard vertex (~100x fewer ops than per-pixel!)
                    float pDist = length(worldPos.xz - uPlayerPos.xz);
                    float playerClear = mix(0.22, 1.0, smoothstep(1.2, 4.4, pDist));
                    float lanternClear = 1.0;
                    float warmRim = 0.0;
                    float rimCool = 0.0;
                    if (uClearLightCount > 0) {
                        for (int i = 0; i < ${MAX_FOG_CLEAR_LIGHTS}; i++) {
                            if (i >= uClearLightCount) break;
                            float lDist = length(worldPos.xz - uClearLights[i].xz);
                            float lStr = uClearLights[i].w;
                            float lOuter = mix(2.3, 3.2, clamp(lStr, 0.0, 1.0));
                            lanternClear *= mix(1.0, smoothstep(0.55, lOuter, lDist), lStr);
                            float halo = smoothstep(lOuter + 0.2, 0.9, lDist) * smoothstep(0.3, 1.1, lDist) * lStr;
                            if (halo > warmRim) {
                                warmRim = halo;
                                rimCool = uClearLights[i].y;
                            }
                        }
                    }
                    float camDist = length(worldPos - cameraPosition);
                    float camClear = mix(1.0, smoothstep(2.6, 6.0, camDist), lowAngle);

                    float thickScale = mix(0.18, 1.45, clamp(uThickness, 0.0, 1.0));
                    float angleBoost = mix(1.0, 2.25, lowAngle);
                    float clearFade = clamp(1.0 - uClearProgress, 0.0, 1.0);
                    vMaxAlpha = mix(0.48, 0.82, lowAngle) * clearFade;
                    vAlphaGain = aDensity * 0.36 * thickScale * angleBoost * uQualityAlphaBoost * playerClear * mix(0.45, 1.0, lanternClear) * camClear * clearFade;

                    vec3 rimTint = mix(vec3(1.0, 0.86, 0.58), vec3(0.55, 0.78, 1.0), rimCool);
                    vMistCol = mix(uFogColor, rimTint, warmRim * 0.2);

                    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                varying vec2 vUv;
                varying float vPhase;
                varying float vAlphaGain;
                varying float vMaxAlpha;
                varying vec3 vMistCol;

                void main() {
                    if (vAlphaGain < 0.004) discard;
                    vec2 p = (vUv - vec2(0.5)) * 2.0;
                    float r = length(p);
                    if (r >= 1.0) discard;

                    // Soft wispy cloud breakup instead of flat circular discs
                    float n1 = sin(p.x * 3.1 + vPhase + uTime * 0.18) * cos(p.y * 2.7 - vPhase * 0.8);
                    float n2 = sin((p.x + p.y) * 5.2 - vPhase * 1.4 - uTime * 0.14);
                    float wisp = 0.74 + 0.18 * n1 + 0.08 * n2;

                    float radial = pow(smoothstep(1.0, 0.05, r), 1.9) * wisp;
                    float alpha = min(radial * vAlphaGain, vMaxAlpha);
                    if (alpha < 0.004) discard;
                    gl_FragColor = vec4(vMistCol, alpha);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });

        this.inst = new THREE.InstancedMesh(sharedPlaneGeo, this.mat, samples.length);
        this.inst.frustumCulled = false;
        this.inst.renderOrder = 3;

        const offsets = new Float32Array(samples.length * 3);
        const sizes = new Float32Array(samples.length);
        const densities = new Float32Array(samples.length);
        const phases = new Float32Array(samples.length);
        const identity = new THREE.Matrix4();

        for (let i = 0; i < samples.length; i++) {
            const s = samples[i]!;
            const h1 = Math.sin(s.x * 12.9898 + s.z * 78.233 + i * 19.3) * 43758.5453;
            const h2 = Math.sin(s.x * 39.346 + s.z * 11.135 + i * 47.1) * 24634.6345;
            const r1 = h1 - Math.floor(h1);
            const r2 = h2 - Math.floor(h2);

            offsets[i * 3] = s.x + (r1 - 0.5) * 1.2;
            offsets[i * 3 + 1] = s.y + 0.85 + r2 * 1.55;
            offsets[i * 3 + 2] = s.z + (r2 - 0.5) * 1.2;
            sizes[i] = 4.6 + s.density * 2.8 + r1 * 1.6;
            densities[i] = s.density;
            phases[i] = r1 * Math.PI * 2;
            this.inst.setMatrixAt(i, identity);
        }
        this.inst.instanceMatrix.needsUpdate = true;

        const geo = sharedPlaneGeo.clone();
        geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
        geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizes, 1));
        geo.setAttribute('aDensity', new THREE.InstancedBufferAttribute(densities, 1));
        geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
        this.inst.geometry = geo;
        this.group.add(this.inst);
        activeMistInstances.add(this);
        this.setQuality(currentMistQuality);
    }

    public setQuality(quality: GraphicsQuality): void {
        this.inst.count =
            quality === 'low'
                ? Math.ceil(this.maxCount * 0.45)
                : quality === 'medium'
                  ? Math.ceil(this.maxCount * 0.58)
                  : Math.ceil(this.maxCount * 0.85);
        this.mat.uniforms.uQualityAlphaBoost!.value =
            quality === 'low' ? 1.18 : quality === 'medium' ? 1.12 : 1.06;
    }

    public static setGlobalQuality(quality: GraphicsQuality): void {
        currentMistQuality = quality;
        for (const inst of activeMistInstances) {
            inst.setQuality(quality);
        }
    }

    public setThickness(thickness: number): void {
        this.mat.uniforms.uThickness!.value = Math.max(0, Math.min(1, thickness));
    }

    public setClearProgress(clear01: number): void {
        this.mat.uniforms.uClearProgress!.value = Math.max(0, Math.min(1, clear01));
    }

    public update(elapsedTime: number, playerPos: THREE.Vector3, fogColor?: THREE.Color): void {
        if (this.inst.count <= 0) return;
        this.mat.uniforms.uTime!.value = elapsedTime;
        (this.mat.uniforms.uPlayerPos!.value as THREE.Vector3).copy(playerPos);
        if (fogColor) {
            (this.mat.uniforms.uFogColor!.value as THREE.Color).copy(fogColor);
        }
    }

    public dispose(): void {
        activeMistInstances.delete(this);
        this.inst.geometry.dispose();
        this.inst.dispose();
        this.mat.dispose();
    }
}
