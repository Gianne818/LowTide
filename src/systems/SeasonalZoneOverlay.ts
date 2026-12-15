import * as THREE from 'three';
import { ChristmasSpectacle } from '../assets/prefabs/ChristmasSpectacles';
import { setGrassSeasonalTint } from '../assets/prefabs/GrassField';
import { setMapleSeasonalTint } from '../assets/prefabs/JapaneseMaple';
import { setCedarSeasonalTint } from '../assets/prefabs/LayeredCedar';
import { setOakSeasonalTint } from '../assets/prefabs/StorybookOak';
import { setValleyFloraSeasonalTint } from '../assets/prefabs/ValleyFlora';
import { mergeGeometryParts, type MergePartSpec } from '../assets/prefabs/mergeParts';
import {
    SEASONAL_OVERLAY_PRESETS,
    type SeasonalOverlayPreset,
    type SeasonalOverlayThemeId,
} from '../data/seasonalOverlayPresets';
import { LANTERN_PLACEMENTS as TERRACE_LANTERNS } from '../zones/terraceMeadow/layout';
import {
    getSandPathFactor,
    WORLD_SIZE as TERRACE_WORLD_SIZE,
} from '../zones/terraceMeadow/terrain';
import type { DynamicLightSink, WarmLightSource, ZoneInstance } from '../zones/ZoneTypes';

const SNOWFLAKE_COUNT = 56;
const SNOWFLAKE_COUNT_LOW = 24;
const FAIRY_LIGHT_COUNT = 40;
const ICICLE_COUNT = 64;
const ICICLE_COUNT_LOW = 28;
const DORMANT_SCALE = 0.0001;

export interface SeasonalLightingSample {
    readonly sunColor: number;
    readonly sunIntensity: number;
    readonly sunPos: readonly [number, number, number];
    readonly hemiSky: number;
    readonly stars: number;
}

const NOISE_GLSL = /* glsl */ `
    float ltHash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
    }

    float ltSmoothNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = ltHash21(i);
        float b = ltHash21(i + vec2(1.0, 0.0));
        float c = ltHash21(i + vec2(0.0, 1.0));
        float d = ltHash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }
`;

/**
 * Creates a shadow-receiving, lit Three.js MeshLambertMaterial with a custom GLSL
 * vertex/fragment hook so matte seasonal deposits receive real DirectionalLight,
 * HemisphereLight, PointLight (warm lanterns!), FogExp2, and cast shadows from trees,
 * pavilions, lanterns, and the Wanderer without paying unnecessary PBR GGX specular cost!
 */
function createLitSeasonalMaterial(options: {
    cacheKey: string;
    uniforms: Record<string, THREE.IUniform>;
    vertexHeader?: string;
    vertexBegin?: string;
    fragmentHeader: string;
    fragmentColor: string;
    fragmentNormal?: string;
    side?: THREE.Side;
    roughness?: number;
}): THREE.MeshLambertMaterial {
    const mat = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        emissive: 0x26384d,
        emissiveIntensity: 0.14,
        transparent: true,
        depthWrite: false,
        side: options.side ?? THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
    });
    mat.customProgramCacheKey = () => options.cacheKey;
    mat.onBeforeCompile = (shader) => {
        for (const [k, u] of Object.entries(options.uniforms)) {
            shader.uniforms[k] = u;
        }
        shader.vertexShader =
            `
            varying vec3 vSeasonWorldPos;
            varying vec3 vSeasonWorldNormal;
            ${options.vertexHeader ?? ''}
            ` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            vec3 ltWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
            ${options.vertexBegin ?? ''}
            vec4 ltWorldPos = modelMatrix * vec4(transformed, 1.0);
            vSeasonWorldPos = ltWorldPos.xyz;
            vSeasonWorldNormal = ltWorldNorm;
            `,
        );
        shader.fragmentShader =
            `
            varying vec3 vSeasonWorldPos;
            varying vec3 vSeasonWorldNormal;
            ${NOISE_GLSL}
            ${options.fragmentHeader}
            ` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
            #include <color_fragment>
            ${options.fragmentColor}
            `,
        );
        if (options.fragmentNormal) {
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <normal_fragment_maps>',
                `
                #include <normal_fragment_maps>
                ${options.fragmentNormal}
                `,
            );
        }
    };
    return mat;
}

/**
 * Builds asymmetric sculpted snow drifts tucked onto the two ends & back edge of a wooden bench
 * (0.42 x 0.08 x 1.18), leaving the warm cedar center seat naturally exposed instead of a plain slab.
 */
function createBenchSnowGeometry(): THREE.BufferGeometry {
    const drifts: ReadonlyArray<{
        readonly x: number;
        readonly z: number;
        readonly rx: number;
        readonly ry: number;
        readonly rz: number;
        readonly rotY: number;
    }> = [
        // Left-end cozy corner drift
        { x: -0.025, z: -0.37, rx: 0.145, ry: 0.052, rz: 0.20, rotY: 0.18 },
        // Right-end slightly larger drift spilling along the back edge
        { x: -0.035, z: 0.33, rx: 0.155, ry: 0.058, rz: 0.24, rotY: -0.22 },
        // Small tucked drift along the back-left lip (center sitting area stays warm cedar wood)
        { x: -0.105, z: -0.05, rx: 0.085, ry: 0.034, rz: 0.15, rotY: 0.08 },
    ];

    const parts: MergePartSpec[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const posV = new THREE.Vector3();
    const scV = new THREE.Vector3(1, 1, 1);

    for (let d = 0; d < drifts.length; d++) {
        const spec = drifts[d]!;
        const g = new THREE.IcosahedronGeometry(1.0, 2);
        const pos = g.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
            let x = pos.getX(i);
            let y = pos.getY(i);
            let z = pos.getZ(i);
            const ang = Math.atan2(z, x);
            const lobe = 1.0 + 0.15 * Math.sin(ang * 3.0 + d * 1.7) + 0.09 * Math.cos(ang * 2.0 - d);
            x *= spec.rx * lobe;
            z *= spec.rz * lobe;
            // Flat base flush with the wooden plank; soft sculpted mound on top
            y = y < 0 ? y * 0.004 : Math.pow(y, 0.78) * spec.ry * (0.9 + 0.16 * Math.sin(z * 14.0 + d));
            pos.setXYZ(i, x, y, z);
        }
        g.computeVertexNormals();
        euler.set(0, spec.rotY, 0);
        q.setFromEuler(euler);
        posV.set(spec.x, 0, spec.z);
        m.compose(posV, q, scV);
        parts.push({ geo: g, matrix: m.clone(), disposeSource: true });
    }

    return mergeGeometryParts(parts);
}

/** Cozy rounded snow-drift bar sitting flush atop a Torii gate cap. */
function createToriiSnowBarGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BoxGeometry(3.36, 0.12, 0.32, 16, 2, 4);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        let y = pos.getY(i);
        const z = pos.getZ(i);
        const xFrac = Math.abs(x) / 1.68;
        const zFrac = Math.abs(z) / 0.16;
        if (y > 0) {
            const dome = Math.sqrt(Math.max(0.05, 1 - zFrac * zFrac * 0.65));
            const endTaper = 1 - 0.35 * xFrac * xFrac;
            const driftWave = 1 + 0.22 * Math.sin(x * 2.1 + 0.6) + 0.12 * Math.cos(x * 4.3);
            y = 0.06 * dome * endTaper * driftWave;
        }
        pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
}

/**
 * Clones a flat-shaded boulder geometry with smooth radial vertex expansion & smooth radial normals
 * baked in so all boulders merge cleanly into 1 draw call with ZERO wireframe facet cracks!
 */
function bakeSmoothBoulderOverlayGeo(src: THREE.BufferGeometry): THREE.BufferGeometry {
    const g = src.index ? src.toNonIndexed() : src.clone();
    const pos = g.attributes.position as THREE.BufferAttribute;
    const norms = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        const len = Math.max(0.0001, v.length());
        const rx = v.x / len;
        const ry = v.y / len;
        const rz = v.z / len;
        pos.setXYZ(i, v.x + rx * 0.018, v.y + ry * 0.018 + 0.012, v.z + rz * 0.018);
        norms[i * 3] = rx;
        norms[i * 3 + 1] = ry;
        norms[i * 3 + 2] = rz;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(norms, 3));
    return g;
}

/** Clones a pier plank geometry with signed uv = (localX, localZ/halfWidth) so all 21 planks batch into 1 draw call! */
function bakePierPlankOverlayGeo(src: THREE.BufferGeometry, halfWidth: number): THREE.BufferGeometry {
    const g = src.index ? src.toNonIndexed() : src.clone();
    const pos = g.attributes.position as THREE.BufferAttribute;
    const uvs = new Float32Array(pos.count * 2);
    const invHalf = 1 / Math.max(0.1, halfWidth);
    for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = pos.getX(i);
        uvs[i * 2 + 1] = pos.getZ(i) * invHalf;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return g;
}

/** Bilinearly samples a zone's painted sand/dirt path grid (paint > 0 = painted path). */
function samplePaintedPathGrid(paint: Float32Array, worldSize: number, x: number, z: number): number {
    const gridN = Math.round(Math.sqrt(paint.length));
    if (gridN < 2 || gridN * gridN !== paint.length) return 0;
    const gx = Math.max(0, Math.min(gridN - 1, (x / worldSize + 0.5) * (gridN - 1)));
    const gz = Math.max(0, Math.min(gridN - 1, (z / worldSize + 0.5) * (gridN - 1)));
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const x1 = Math.min(gridN - 1, x0 + 1);
    const z1 = Math.min(gridN - 1, z0 + 1);
    const fx = gx - x0;
    const fz = gz - z0;
    const v00 = paint[z0 * gridN + x0] ?? 0;
    const v10 = paint[z0 * gridN + x1] ?? 0;
    const v01 = paint[z1 * gridN + x0] ?? 0;
    const v11 = paint[z1 * gridN + x1] ?? 0;
    const top = v00 + (v10 - v00) * fx;
    const bot = v01 + (v11 - v01) * fx;
    return Math.max(0, top + (bot - top) * fz);
}

/**
 * Universally bakes a lightweight 64x64 eroded path & warm lantern melt mask for ANY LowTide zone
 * (4x faster CPU bake & 4x smaller GPU texture than 128x128 with identical linear-filtered quality!):
 * - Terrace Meadow uses its procedural `getSandPathFactor` + `TERRACE_LANTERNS`
 * - Custom zones (Coral Isle Woods, Sunken Schoolyard, etc.) automatically sample their
 *   real painted dirt/sand paths (`zone.terrain.surfacePaint > 0`) + `zone.lanternPoints`!
 */
function createZoneClearMapTexture(zone: ZoneInstance): THREE.DataTexture | null {
    const isTerrace = zone.id === 'terraceMeadow';
    const surfacePaint = zone.terrain?.surfacePaint;
    const lanterns = isTerrace ? TERRACE_LANTERNS : (zone.lanternPoints ?? []);

    if (!isTerrace && (!surfacePaint || surfacePaint.length === 0) && lanterns.length === 0) {
        return null;
    }

    const size = 64;
    const worldSize = zone.worldSize;
    const rawBuf = new Float32Array(size * size);
    const lanternBuf = new Float32Array(size * size);

    for (let iy = 0; iy < size; iy++) {
        const z = ((iy + 0.5) / size - 0.5) * worldSize;
        for (let ix = 0; ix < size; ix++) {
            const x = ((ix + 0.5) / size - 0.5) * worldSize;
            const idx = iy * size + ix;
            let nearestLantern = 99;
            let lanternMelt = 0;
            for (const lp of lanterns) {
                const d = Math.hypot(x - lp.x, z - lp.z);
                if (d < nearestLantern) nearestLantern = d;
                if (d < 1.55) {
                    const m = 1 - d / 1.55;
                    lanternMelt = Math.max(lanternMelt, m * m * 1.08);
                }
            }
            const warmth = Math.max(0.74, 1.0 - Math.max(0, nearestLantern - 2.0) / 7.5);
            const pathSample = isTerrace
                ? Math.max(0, getSandPathFactor(x, z))
                : surfacePaint
                  ? Math.min(1, samplePaintedPathGrid(surfacePaint, worldSize, x, z) * 1.15)
                  : 0;
            rawBuf[idx] = pathSample * warmth;
            lanternBuf[idx] = lanternMelt;
        }
    }

    // Morphological circular erosion at 64x64 (erodeR = 1 texel ≈ 0.45m per side on Terrace, soft blend on custom)
    const erodedBuf = new Float32Array(size * size);
    const erodeR = 1;
    for (let iy = 0; iy < size; iy++) {
        for (let ix = 0; ix < size; ix++) {
            let minVal = 1.0;
            for (let dy = -erodeR; dy <= erodeR; dy++) {
                const ny = iy + dy;
                if (ny < 0 || ny >= size) {
                    minVal = 0;
                    break;
                }
                for (let dx = -erodeR; dx <= erodeR; dx++) {
                    if (dx * dx + dy * dy > erodeR * erodeR + 1) continue;
                    const nx = ix + dx;
                    if (nx < 0 || nx >= size) {
                        minVal = 0;
                        break;
                    }
                    const v = rawBuf[ny * size + nx]!;
                    if (v < minVal) minVal = v;
                }
            }
            const softRaw = Math.pow(rawBuf[iy * size + ix]!, 2.1) * 0.78;
            const erodeWeight = isTerrace ? 0.98 : 0.88;
            erodedBuf[iy * size + ix] = Math.max(minVal * erodeWeight, softRaw, lanternBuf[iy * size + ix]!);
        }
    }

    const data = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
        const idx = i * 4;
        data[idx] = Math.min(255, Math.max(0, Math.round(erodedBuf[i]! * 255)));
        data[idx + 1] = Math.min(255, Math.max(0, Math.round(lanternBuf[i]! * 255)));
        data[idx + 2] = 0;
        data[idx + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
}

function createEmptyClearMapTexture(): THREE.DataTexture {
    const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return tex;
}

function seededRandom(seed: number): () => number {
    let state = seed >>> 0;
    return (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function hashZoneId(zoneId: string): number {
    let h = 2166136261;
    for (let i = 0; i < zoneId.length; i++) {
        h ^= zoneId.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

interface LanternCapSpec {
    readonly y: number;
    readonly r: number;
    readonly h: number;
    readonly sides: number;
    readonly rotY?: number;
}

/**
 * Reusable, preset-driven, shadow-receiving, mobile-optimized Seasonal & Event Zone Overlay Engine.
 * - Uses Three.js `MeshStandardMaterial` + `onBeforeCompile` so all snow/seasonal surfaces
 *   automatically receive real cast shadows (from trees, pavilions, lanterns, wanderer), real
 *   DirectionalLight + HemisphereLight diurnal color temperature, real warm lantern PointLights,
 *   and real scene FogExp2!
 * - Mobile draw-call batching: merges pier planks (21 -> 1), solid snow caps (oak/lantern/bench/torii -> 1),
 *   boulders (N -> 1), stepping stones (N -> 1), and soft foliage domes (N -> 1).
 * - Respects `setLowQuality(boolean)` by halving particles & icicles and skipping the extra PointLight.
 */
export class SeasonalZoneOverlay {
    private readonly scene: THREE.Scene;
    private readonly root = new THREE.Group();

    private readonly ownedGeos: THREE.BufferGeometry[] = [];
    private readonly ownedMats: THREE.Material[] = [];
    private readonly ownedTextures: THREE.Texture[] = [];
    private readonly zoneOwnedGeos: THREE.BufferGeometry[] = [];
    private readonly overlayMeshes: THREE.Mesh[] = [];

    private readonly emptyClearMap: THREE.DataTexture;
    private zoneClearMap: THREE.DataTexture | null = null;

    // Shared reactive uniforms across all lit seasonal materials
    private readonly uOpacity = { value: 0 };
    private readonly uAlbedoHigh = { value: new THREE.Color(0xf6f8fa) };
    private readonly uAlbedoLow = { value: new THREE.Color(0xd2dde8) };
    private readonly uShoreColor = { value: new THREE.Color(0x9ab2c6) };
    private readonly uBaseOpacity = { value: 0.88 };
    private readonly uShoreOpacity = { value: 0.30 };
    private readonly uSnowLineY = { value: 0.24 };
    private readonly uCoverageBias = { value: 0.1 };
    private readonly uWorldSize = { value: TERRACE_WORLD_SIZE };
    private readonly uHasShoreAccent = { value: 1.0 };
    private readonly uNormalRelief = { value: 1.0 };
    private readonly uClearMap: { value: THREE.DataTexture };

    private readonly litMaterials: THREE.MeshLambertMaterial[] = [];
    private readonly terrainMat: THREE.MeshLambertMaterial;
    private readonly softFoliageMat: THREE.MeshLambertMaterial;
    private readonly gableRoofMat: THREE.MeshLambertMaterial;
    private readonly farmhouseRoofMat: THREE.MeshLambertMaterial;
    private readonly pavilionRoofMat: THREE.MeshLambertMaterial;
    private readonly plinthMat: THREE.MeshLambertMaterial;
    private readonly pierMat: THREE.MeshLambertMaterial;
    private readonly boulderMat: THREE.MeshLambertMaterial;
    private readonly steppingStoneMat: THREE.MeshLambertMaterial;
    private readonly solidCapMat: THREE.MeshLambertMaterial;

    private readonly benchSnowGeo: THREE.BufferGeometry;
    private readonly toriiBarGeo: THREE.BufferGeometry;
    private readonly lanternHexGeo: THREE.BufferGeometry;
    private readonly lanternQuadGeo: THREE.BufferGeometry;

    private readonly icicleMesh: THREE.InstancedMesh;
    private readonly icicleMat: THREE.MeshBasicMaterial;

    private readonly fairyLightMesh: THREE.InstancedMesh;
    private readonly fairyLightMat: THREE.MeshBasicMaterial;
    private readonly fairyBaseX = new Float32Array(FAIRY_LIGHT_COUNT);
    private readonly fairyBaseY = new Float32Array(FAIRY_LIGHT_COUNT);
    private readonly fairyBaseZ = new Float32Array(FAIRY_LIGHT_COUNT);
    private readonly fairyPhase = new Float32Array(FAIRY_LIGHT_COUNT);
    private fairyLightCount = 0;

    private readonly particleMesh: THREE.InstancedMesh;
    private readonly particleMat: THREE.MeshBasicMaterial;
    private readonly particleBaseX = new Float32Array(SNOWFLAKE_COUNT);
    private readonly particleBaseY = new Float32Array(SNOWFLAKE_COUNT);
    private readonly particleBaseZ = new Float32Array(SNOWFLAKE_COUNT);
    private readonly particleSpeed = new Float32Array(SNOWFLAKE_COUNT);
    private readonly particlePhase = new Float32Array(SNOWFLAKE_COUNT);

    // Pooled warm light data (emitted into main.ts warmLightPool — zero extra permanent PointLight in scene!)
    private warmLightX = 0;
    private warmLightY = 2.8;
    private warmLightZ = 0;
    private warmLightColorHex = 0xffca7a;
    private warmLightIntensity = 0;
    private nightSpectacle: ChristmasSpectacle | null = null;

    private readonly scratchObj = new THREE.Object3D();
    private readonly scratchMat = new THREE.Matrix4();
    private readonly scratchColor = new THREE.Color();
    private readonly scratchGoldA = new THREE.Color(0xffe49e);
    private readonly scratchGoldB = new THREE.Color(0xffc96b);
    private readonly zeroMatrix = new THREE.Matrix4().makeScale(DORMANT_SCALE, DORMANT_SCALE, DORMANT_SCALE);

    private active = false;
    private activeZoneRef: ZoneInstance | null = null;
    private activeThemeId: SeasonalOverlayThemeId = 'winterSnow';
    private preset: SeasonalOverlayPreset = SEASONAL_OVERLAY_PRESETS.winterSnow;
    private lowQuality = false;
    private skipGroundDeposit = false;
    private fadeBlend = 0;
    private lastAppliedFadeVis = -1;
    private lastAppliedEmissiveHex = -1;
    private lastAppliedEmissiveLift = -1;
    private snowfallSpan = 22;
    private snowfallBaseY = 0;
    private lightIntensityTarget = 0;

    constructor(scene: THREE.Scene, defaultTheme: SeasonalOverlayThemeId = 'winterSnow') {
        this.scene = scene;
        this.activeThemeId = defaultTheme;
        this.preset = SEASONAL_OVERLAY_PRESETS[defaultTheme];
        this.root.name = 'SeasonalZoneOverlay';

        this.emptyClearMap = createEmptyClearMapTexture();
        this.ownedTextures.push(this.emptyClearMap);
        this.uClearMap = { value: this.emptyClearMap };

        // 1. Terrain snow + shore-ice + 3D normal-perturbed snow-drift ripples (early underwater discard!)
        this.terrainMat = createLitSeasonalMaterial({
            cacheKey: 'lt_season_terrain_v3',
            uniforms: {
                uSeasonOpacity: this.uOpacity,
                uAlbedoHigh: this.uAlbedoHigh,
                uAlbedoLow: this.uAlbedoLow,
                uShoreColor: this.uShoreColor,
                uBaseOpacity: this.uBaseOpacity,
                uShoreOpacity: this.uShoreOpacity,
                uSnowLineY: this.uSnowLineY,
                uCoverageBias: this.uCoverageBias,
                uWorldSize: this.uWorldSize,
                uHasShoreAccent: this.uHasShoreAccent,
                uNormalRelief: this.uNormalRelief,
                uClearMap: this.uClearMap,
            },
            fragmentHeader: `
                uniform float uSeasonOpacity;
                uniform vec3 uAlbedoHigh;
                uniform vec3 uAlbedoLow;
                uniform vec3 uShoreColor;
                uniform float uBaseOpacity;
                uniform float uShoreOpacity;
                uniform float uSnowLineY;
                uniform float uCoverageBias;
                uniform float uWorldSize;
                uniform float uHasShoreAccent;
                uniform float uNormalRelief;
                uniform sampler2D uClearMap;
            `,
            fragmentColor: `
                // Early reject underwater seabed pixels (~60% of island terrain!) before running any noise octaves
                float minRelevantY = uHasShoreAccent > 0.5 ? (uSnowLineY - 0.20) : (uSnowLineY - 0.14);
                if (vSeasonWorldPos.y < minRelevantY || uSeasonOpacity <= 0.004) discard;

                vec2 clearUv = vSeasonWorldPos.xz / uWorldSize + 0.5;
                vec2 clearSample = (clearUv.x >= 0.0 && clearUv.x <= 1.0 && clearUv.y >= 0.0 && clearUv.y <= 1.0)
                    ? texture2D(uClearMap, clearUv).rg
                    : vec2(0.0);
                float clearVal = clearSample.r;
                float lanternHeat = clearSample.g;

                float n1 = ltSmoothNoise(vSeasonWorldPos.xz * 0.16 + vec2(3.1, -2.4));
                float n2 = ltSmoothNoise(vSeasonWorldPos.xz * 0.52 + vec2(-5.7, 4.2));
                float n3 = ltSmoothNoise(vSeasonWorldPos.xz * 1.65 + vec2(2.3, -4.7));
                float n4 = ltSmoothNoise(vSeasonWorldPos.xz * 3.8 + vec2(-6.1, 3.3));
                float grain = ltSmoothNoise(vSeasonWorldPos.xz * 8.5 + vec2(1.9, 8.3));
                float drift = n1 * 0.58 + n2 * 0.28 + n3 * 0.14 + uCoverageBias;

                float shoreWave = (n2 - 0.5) * 0.16 + (n3 - 0.5) * 0.09 + (n4 - 0.5) * 0.04;
                float heightMask = smoothstep(uSnowLineY + shoreWave, uSnowLineY + 0.24 + shoreWave, vSeasonWorldPos.y);
                float slopeMask = smoothstep(0.54, 0.86, vSeasonWorldNormal.y);

                float pathEdgeNoise =
                    (n2 - 0.5) * 0.28 +
                    (n3 - 0.5) * 0.24 +
                    (n4 - 0.5) * 0.16 +
                    (grain - 0.5) * 0.08;
                float snowField = (1.0 - clearVal) + pathEdgeNoise;
                float bankMask = smoothstep(0.36, 0.48, snowField);
                float speckleNoise = smoothstep(0.46, 0.80, grain * 0.55 + n4 * 0.45);
                float rimSpeckle = smoothstep(0.22, 0.42, snowField) * (1.0 - bankMask) * speckleNoise * 0.64;

                float sandPatches = smoothstep(0.42, 0.78, n2 * 0.52 + n3 * 0.34 + n4 * 0.14);
                float sandDust = sandPatches * 0.46 * (1.0 - smoothstep(0.18, 0.82, lanternHeat));
                float pathKeep = clamp(max(bankMask + rimSpeckle, sandDust), 0.0, 1.0);

                float patchMask = smoothstep(0.20, 0.48, drift);
                float snowAlpha = heightMask * slopeMask * pathKeep * patchMask * uBaseOpacity;

                float shoreAlpha = 0.0;
                if (uHasShoreAccent > 0.5) {
                    float shoreBand = smoothstep(uSnowLineY - 0.18, uSnowLineY - 0.02, vSeasonWorldPos.y)
                        * (1.0 - smoothstep(uSnowLineY + 0.06, uSnowLineY + 0.22, vSeasonWorldPos.y));
                    float iceNoise = smoothstep(0.36, 0.70, n1 * 0.55 + n2 * 0.45);
                    shoreAlpha = shoreBand * iceNoise * (1.0 - lanternHeat * 0.75) * uShoreOpacity;
                }

                float totalAlpha = max(snowAlpha, shoreAlpha) * uSeasonOpacity;
                if (totalAlpha <= 0.008) discard;

                float driftRoll = n1 * 0.65 + n2 * 0.35;
                vec3 snowCol = mix(uAlbedoLow, uAlbedoHigh, clamp(driftRoll * 0.85 + 0.12, 0.0, 1.0));
                diffuseColor.rgb = mix(uShoreColor, snowCol, smoothstep(0.04, 0.28, snowAlpha));
                diffuseColor.a = totalAlpha;
            `,
            fragmentNormal: `
                // Fast single-octave analytical normal-map ripples (halved noise calls, skipped on mobile Low!)
                if (uNormalRelief > 0.5) {
                    float ltEps = 0.22;
                    vec2 ltP = vSeasonWorldPos.xz * 0.48 + vec2(1.4, -2.1);
                    float ltH0 = ltSmoothNoise(ltP);
                    float ltHx = ltSmoothNoise(ltP + vec2(ltEps * 0.48, 0.0));
                    float ltHz = ltSmoothNoise(ltP + vec2(0.0, ltEps * 0.48));
                    vec3 ltWorldPerturb = vec3((ltH0 - ltHx) * 1.45, 0.0, (ltH0 - ltHz) * 1.45);
                    vec3 ltViewPerturb = (viewMatrix * vec4(ltWorldPerturb, 0.0)).xyz;
                    normal = normalize(normal + ltViewPerturb);
                }
            `,
        });

        // 2. TeaPavilion outer-eave snow rim (exact roof geometry, subtle rim lift, real shadows & lighting!)
        this.pavilionRoofMat = createLitSeasonalMaterial({
            cacheKey: 'lt_season_pavilion_v1',
            uniforms: {
                uSeasonOpacity: this.uOpacity,
                uAlbedoHigh: this.uAlbedoHigh,
                uAlbedoLow: this.uAlbedoLow,
            },
            vertexHeader: `varying vec3 vSeasonLocalPos;`,
            vertexBegin: `
                vSeasonLocalPos = position;
                float ltRimR = length(position.xz) / 3.15;
                float ltRimLift = smoothstep(0.68, 0.96, ltRimR) * 0.042;
                transformed += objectNormal * (0.015 + ltRimLift) + vec3(0.0, 0.008, 0.0);
            `,
            fragmentHeader: `
                varying vec3 vSeasonLocalPos;
                uniform float uSeasonOpacity;
                uniform vec3 uAlbedoHigh;
                uniform vec3 uAlbedoLow;
            `,
            fragmentColor: `
                if (vSeasonWorldNormal.y < 0.25) discard;
                float r = length(vSeasonLocalPos.xz) / 3.15;
                vec2 dir = vSeasonLocalPos.xz / max(0.001, length(vSeasonLocalPos.xz));
                float windBias = dot(dir, normalize(vec2(-0.55, 0.83))) * 0.10;

                float w1 = ltSmoothNoise(vSeasonWorldPos.xz * 1.15 + vec2(3.4, -2.1));
                float w2 = ltSmoothNoise(vSeasonWorldPos.xz * 2.9 + vec2(-4.2, 5.3));
                float fineGrain = ltSmoothNoise(vSeasonWorldPos.xz * 11.5 + vec2(1.3, -6.1));
                float edgeVar = (w1 * 0.62 + w2 * 0.38 - 0.5) * 0.14;

                float innerStart = 0.68 - windBias + edgeVar;
                float eaveSnow = smoothstep(innerStart, innerStart + 0.16, r);
                float frostMist = smoothstep(innerStart - 0.14, innerStart + 0.05, r) * (0.22 + 0.34 * fineGrain) * 0.50;
                float finialFrost = (1.0 - smoothstep(0.05, 0.14, r)) * 0.22;

                float ang = atan(vSeasonLocalPos.z, vSeasonLocalPos.x);
                float ribLine = abs(sin((ang - 0.3927) * 4.0));
                float ribMask = smoothstep(0.02, 0.09, ribLine);

                float snowMask = clamp(max(eaveSnow, max(frostMist, finialFrost)), 0.0, 1.0) * mix(0.62, 1.0, ribMask);
                float alpha = snowMask * uSeasonOpacity * 0.90;
                if (alpha <= 0.01) discard;

                float ridgeShade = smoothstep(innerStart, innerStart + 0.09, r) * (1.0 - smoothstep(innerStart + 0.10, innerStart + 0.22, r));
                diffuseColor.rgb = mix(uAlbedoLow, uAlbedoHigh, 0.62 + fineGrain * 0.22) * (1.0 - ridgeShade * 0.10);
                diffuseColor.a = alpha;
            `,
        });

        // 3. Pavilion circular stone plinth outer rim
        this.plinthMat = createLitSeasonalMaterial({
            cacheKey: 'lt_season_plinth_v1',
            uniforms: {
                uSeasonOpacity: this.uOpacity,
                uAlbedoHigh: this.uAlbedoHigh,
                uAlbedoLow: this.uAlbedoLow,
            },
            vertexHeader: `varying vec3 vSeasonLocalPos;`,
            vertexBegin: `
                vSeasonLocalPos = position;
                transformed.y += 0.01;
            `,
            fragmentHeader: `
                varying vec3 vSeasonLocalPos;
                uniform float uSeasonOpacity;
                uniform vec3 uAlbedoHigh;
                uniform vec3 uAlbedoLow;
            `,
            fragmentColor: `
                if (vSeasonWorldNormal.y < 0.72) discard;
                float r = length(vSeasonLocalPos.xz) / 2.65;
                float n = ltSmoothNoise(vSeasonWorldPos.xz * 1.4 + vec2(2.1, -3.5));
                float rim = smoothstep(0.72 + (n - 0.5) * 0.14, 0.92, r);
                float alpha = rim * uSeasonOpacity * 0.72;
                if (alpha <= 0.01) discard;
                diffuseColor.rgb = mix(uAlbedoLow, uAlbedoHigh, 0.65);
                diffuseColor.a = alpha;
            `,
        });

        // 4. Batched wooden pier edge snow (1 draw call for all 21 planks, signed uv.y -> abs() in frag!)
        this.pierMat = createLitSeasonalMaterial({
            cacheKey: 'lt_season_pier_v1',
            uniforms: {
                uSeasonOpacity: this.uOpacity,
                uAlbedoHigh: this.uAlbedoHigh,
                uAlbedoLow: this.uAlbedoLow,
            },
            vertexHeader: `varying vec2 vPlankUv;`,
            vertexBegin: `
                vPlankUv = uv;
                transformed += objectNormal * 0.012 + vec3(0.0, 0.008, 0.0);
            `,
            fragmentHeader: `
                varying vec2 vPlankUv;
                uniform float uSeasonOpacity;
                uniform vec3 uAlbedoHigh;
                uniform vec3 uAlbedoLow;
            `,
            fragmentColor: `
                if (vSeasonWorldNormal.y < 0.65) discard;
                float sideFrac = abs(vPlankUv.y);
                float localX = vPlankUv.x;
                float n1 = ltSmoothNoise(vSeasonWorldPos.xz * 0.85 + vec2(2.7, -4.1));
                float n2 = ltSmoothNoise(vSeasonWorldPos.xz * 2.6 + vec2(-1.4, 3.2));
                float grain = ltSmoothNoise(vSeasonWorldPos.xz * 7.2);

                float seamBreak = smoothstep(0.02, 0.14, abs(localX) + 0.04);
                float edgeStart = 0.44 + (n1 - 0.5) * 0.36 + (n2 - 0.5) * 0.18;
                float driftMask = smoothstep(edgeStart, edgeStart + 0.16, sideFrac);
                float dustMask = smoothstep(edgeStart - 0.22, edgeStart + 0.04, sideFrac) * smoothstep(0.45, 0.84, grain) * 0.36;

                float mask = clamp(max(driftMask, dustMask), 0.0, 1.0) * mix(0.75, 1.0, seamBreak);
                float alpha = mask * uSeasonOpacity * 0.90;
                if (alpha <= 0.01) discard;
                diffuseColor.rgb = mix(uAlbedoLow, uAlbedoHigh, 0.68 + n2 * 0.22);
                diffuseColor.a = alpha;
            `,
        });

        // 5. Unified lit surface snow helper (shared GLSL program for willows, maples, gables, boulders, stepping stones!)
        const makeUnifiedLitMat = (params: {
            normalOffset: number;
            upOffset: number;
            maxAlpha: number;
            minNormalY: number;
            maxNormalY: number;
            waveScale: number;
            waveAmp: number;
            patchThreshold: number;
        }): THREE.MeshLambertMaterial =>
            createLitSeasonalMaterial({
                cacheKey: 'lt_season_unified_v1',
                uniforms: {
                    uSeasonOpacity: this.uOpacity,
                    uAlbedoHigh: this.uAlbedoHigh,
                    uAlbedoLow: this.uAlbedoLow,
                    uNormalOffset: { value: params.normalOffset },
                    uUpOffset: { value: params.upOffset },
                    uMaxAlpha: { value: params.maxAlpha },
                    uMinNormalY: { value: params.minNormalY },
                    uMaxNormalY: { value: params.maxNormalY },
                    uWaveScale: { value: params.waveScale },
                    uWaveAmp: { value: params.waveAmp },
                    uPatchThreshold: { value: params.patchThreshold },
                },
                vertexHeader: `
                    uniform float uNormalOffset;
                    uniform float uUpOffset;
                `,
                vertexBegin: `
                    transformed += objectNormal * uNormalOffset + vec3(0.0, uUpOffset, 0.0);
                `,
                fragmentHeader: `
                    uniform float uSeasonOpacity;
                    uniform vec3 uAlbedoHigh;
                    uniform vec3 uAlbedoLow;
                    uniform float uMaxAlpha;
                    uniform float uMinNormalY;
                    uniform float uMaxNormalY;
                    uniform float uWaveScale;
                    uniform float uWaveAmp;
                    uniform float uPatchThreshold;
                `,
                fragmentColor: `
                    float wave = (ltSmoothNoise(vSeasonWorldPos.xz * uWaveScale + vec2(vSeasonWorldPos.y * 0.3, -2.9)) - 0.5) * uWaveAmp;
                    float topMask = smoothstep(uMinNormalY, uMaxNormalY, vSeasonWorldNormal.y + wave);
                    if (topMask <= 0.008) discard;

                    float patchMask = 1.0;
                    if (uPatchThreshold > 0.001) {
                        float n1 = ltSmoothNoise(vSeasonWorldPos.xz * 0.52 + vec2(2.3, -1.9));
                        float n2 = ltSmoothNoise(vSeasonWorldPos.xz * 1.15 + vec2(-3.4, 4.1));
                        patchMask = smoothstep(uPatchThreshold, uPatchThreshold + 0.10, n1 * 0.72 + n2 * 0.28);
                    }

                    float alpha = topMask * patchMask * uSeasonOpacity * uMaxAlpha;
                    if (alpha <= 0.008) discard;

                    float softDrift = ltSmoothNoise(vSeasonWorldPos.xz * 0.8 + vec2(1.2, -2.3));
                    diffuseColor.rgb = mix(uAlbedoLow, uAlbedoHigh, 0.55 + softDrift * 0.35);
                    diffuseColor.a = alpha;
                `,
            });

        this.softFoliageMat = makeUnifiedLitMat({
            normalOffset: 0.022,
            upOffset: 0.016,
            maxAlpha: 0.90,
            minNormalY: 0.42,
            maxNormalY: 0.82,
            waveScale: 1.35,
            waveAmp: 0.14,
            patchThreshold: 0.0,
        });

        // ForestShrine gabled roof: clean cohesive snow coat on both roof slopes
        this.gableRoofMat = makeUnifiedLitMat({
            normalOffset: 0.026,
            upOffset: 0.016,
            maxAlpha: 0.94,
            minNormalY: 0.36,
            maxNormalY: 0.50,
            waveScale: 1.1,
            waveAmp: 0.06,
            patchThreshold: 0.0,
        });

        // SunkenFarmhouse schoolhouse roof: organic wind-drifted snow (~60% coverage) with powdery grain
        // so the dark weathered cedar roof tiles peek through instead of a plain flat white block!
        this.farmhouseRoofMat = createLitSeasonalMaterial({
            cacheKey: 'lt_season_farmhouse_v1',
            uniforms: {
                uSeasonOpacity: this.uOpacity,
                uAlbedoHigh: this.uAlbedoHigh,
                uAlbedoLow: this.uAlbedoLow,
            },
            vertexBegin: `
                transformed += objectNormal * 0.022 + vec3(0.0, 0.014, 0.0);
            `,
            fragmentHeader: `
                uniform float uSeasonOpacity;
                uniform vec3 uAlbedoHigh;
                uniform vec3 uAlbedoLow;
            `,
            fragmentColor: `
                float upMask = smoothstep(0.34, 0.52, vSeasonWorldNormal.y);
                if (upMask <= 0.008) discard;

                float n1 = ltSmoothNoise(vSeasonWorldPos.xz * 0.52 + vec2(1.7, -2.3));
                float n2 = ltSmoothNoise(vSeasonWorldPos.xz * 1.45 + vec2(-3.2, 4.1));
                float n3 = ltSmoothNoise(vSeasonWorldPos.xz * 3.6 + vec2(2.1, -5.4));
                float grain = ltSmoothNoise(vSeasonWorldPos.xz * 9.0 + vec2(-1.8, 3.2));

                // Drifted snow patches heavier toward the upper ridge & sheltered slopes, letting dark roof tiles show
                float drift = n1 * 0.56 + n2 * 0.28 + n3 * 0.16;
                float patchMask = smoothstep(0.35, 0.52, drift);
                float frostSpeckle = smoothstep(0.22, 0.42, drift) * (1.0 - patchMask) * smoothstep(0.46, 0.82, grain) * 0.48;
                float snowMask = clamp(patchMask + frostSpeckle, 0.0, 1.0);

                float alpha = upMask * snowMask * uSeasonOpacity * 0.90;
                if (alpha <= 0.01) discard;

                diffuseColor.rgb = mix(uAlbedoLow, uAlbedoHigh, clamp(0.42 + n1 * 0.42 + grain * 0.12, 0.0, 1.0));
                diffuseColor.a = alpha;
            `,
        });

        this.boulderMat = makeUnifiedLitMat({
            normalOffset: 0.0,
            upOffset: 0.0,
            maxAlpha: 0.92,
            minNormalY: 0.46,
            maxNormalY: 0.62,
            waveScale: 2.1,
            waveAmp: 0.10,
            patchThreshold: 0.0,
        });

        this.steppingStoneMat = makeUnifiedLitMat({
            normalOffset: 0.01,
            upOffset: 0.016,
            maxAlpha: 0.92,
            minNormalY: 0.62,
            maxNormalY: 0.78,
            waveScale: 2.1,
            waveAmp: 0.10,
            patchThreshold: 0.0,
        });

        // 6. Batched sculpted 3D caps (bench pillows, lantern hats, torii bars — matte Lambert lighting & shadows!)
        this.solidCapMat = new THREE.MeshLambertMaterial({
            color: 0xf4f7fa,
            emissive: 0x26384d,
            emissiveIntensity: 0.14,
            transparent: true,
            opacity: 0,
            side: THREE.DoubleSide,
        });

        this.litMaterials.push(
            this.terrainMat,
            this.pavilionRoofMat,
            this.plinthMat,
            this.pierMat,
            this.softFoliageMat,
            this.gableRoofMat,
            this.farmhouseRoofMat,
            this.boulderMat,
            this.steppingStoneMat,
            this.solidCapMat,
        );
        this.ownedMats.push(...this.litMaterials);

        // Shared sculpted 3D seasonal geometries (all non-zero top/bottom radii per r169 rule)
        this.benchSnowGeo = createBenchSnowGeometry();
        this.toriiBarGeo = createToriiSnowBarGeometry();
        this.lanternHexGeo = new THREE.CylinderGeometry(0.05, 1.0, 1.0, 6);
        this.lanternQuadGeo = new THREE.CylinderGeometry(0.05, 1.0, 1.0, 4);
        this.ownedGeos.push(
            this.benchSnowGeo,
            this.toriiBarGeo,
            this.lanternHexGeo,
            this.lanternQuadGeo,
        );

        // Translucent hanging icicles
        const icicleGeo = new THREE.CylinderGeometry(0.026, 0.005, 1.0, 5);
        icicleGeo.translate(0, -0.5, 0);
        this.icicleMat = new THREE.MeshBasicMaterial({
            color: 0xcce0f0,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        });
        this.icicleMesh = new THREE.InstancedMesh(icicleGeo, this.icicleMat, ICICLE_COUNT);
        this.icicleMesh.frustumCulled = false;
        this.resetInstancedMesh(this.icicleMesh, ICICLE_COUNT);
        this.root.add(this.icicleMesh);
        this.ownedGeos.push(icicleGeo);
        this.ownedMats.push(this.icicleMat);

        // Warm twinkling fairy-light bulbs
        const fairyGeo = new THREE.SphereGeometry(0.044, 6, 5);
        this.fairyLightMat = new THREE.MeshBasicMaterial({
            color: 0xffe49e,
            transparent: true,
            opacity: 0,
        });
        this.fairyLightMesh = new THREE.InstancedMesh(fairyGeo, this.fairyLightMat, FAIRY_LIGHT_COUNT);
        this.fairyLightMesh.frustumCulled = false;
        for (let i = 0; i < FAIRY_LIGHT_COUNT; i++) {
            this.fairyLightMesh.setColorAt(i, this.scratchGoldA);
            this.fairyLightMesh.setMatrixAt(i, this.zeroMatrix);
        }
        if (this.fairyLightMesh.instanceColor) this.fairyLightMesh.instanceColor.needsUpdate = true;
        this.fairyLightMesh.instanceMatrix.needsUpdate = true;
        this.root.add(this.fairyLightMesh);
        this.ownedGeos.push(fairyGeo);
        this.ownedMats.push(this.fairyLightMat);

        // Ambient seasonal particles (zero PointsMaterial)
        const particleGeo = new THREE.OctahedronGeometry(0.042, 0);
        this.particleMat = new THREE.MeshBasicMaterial({
            color: this.preset.particles.colorHex,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.particleMesh = new THREE.InstancedMesh(particleGeo, this.particleMat, SNOWFLAKE_COUNT);
        this.particleMesh.frustumCulled = false;
        this.resetInstancedMesh(this.particleMesh, SNOWFLAKE_COUNT);
        this.root.add(this.particleMesh);
        this.ownedGeos.push(particleGeo);
        this.ownedMats.push(this.particleMat);

        this.warmLightColorHex = this.preset.fairyLights.warmLightHex;
        this.scene.add(this.root);
    }

    public setLowQuality(low: boolean): void {
        if (this.lowQuality === low) return;
        this.lowQuality = low;
        this.uNormalRelief.value = low ? 0.0 : 1.0;
        if (low) {
            this.warmLightIntensity = 0;
            for (let i = SNOWFLAKE_COUNT_LOW; i < SNOWFLAKE_COUNT; i++) {
                this.particleMesh.setMatrixAt(i, this.zeroMatrix);
            }
            this.particleMesh.instanceMatrix.needsUpdate = true;
        }
    }

    public emitDynamicLights(sink: DynamicLightSink): void {
        this.nightSpectacle?.emitDynamicLights(sink);
        if (this.warmLightIntensity <= 0.01) return;
        sink(
            this.warmLightX,
            this.warmLightY,
            this.warmLightZ,
            this.warmLightColorHex,
            12,
            this.warmLightIntensity,
            false,
            0,
        );
    }

    private applyPresetColors(preset: SeasonalOverlayPreset): void {
        this.uAlbedoHigh.value.setHex(preset.ground.dayHighlightHex);
        this.uAlbedoLow.value.setHex(preset.ground.dayShadowHex);
        this.uShoreColor.value.setHex(preset.ground.shoreAccentHex);
        this.uBaseOpacity.value = preset.ground.opacity;
        this.uShoreOpacity.value = preset.ground.shoreAccentOpacity;
        this.solidCapMat.color.setHex(preset.ground.dayHighlightHex);
        this.particleMat.color.setHex(preset.particles.colorHex);
        this.scratchGoldA.setHex(preset.fairyLights.colorAHex);
        this.scratchGoldB.setHex(preset.fairyLights.colorBHex);
        this.fairyLightMat.color.setHex(preset.fairyLights.colorAHex);
        this.warmLightColorHex = preset.fairyLights.warmLightHex;
    }

    private resetInstancedMesh(mesh: THREE.InstancedMesh, count: number): void {
        for (let i = 0; i < count; i++) {
            mesh.setMatrixAt(i, this.zeroMatrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
    }

    private mountConformingOverlay(
        source: THREE.Mesh,
        material: THREE.Material,
        extraY = 0,
        renderOrder = 2,
        receiveShadow = true,
    ): void {
        const clone = new THREE.Mesh(source.geometry, material);
        source.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
        clone.position.y += extraY;
        clone.renderOrder = renderOrder;
        clone.receiveShadow = receiveShadow;
        this.root.add(clone);
        this.overlayMeshes.push(clone);
    }

    private mountMergedBatch(
        parts: MergePartSpec[],
        material: THREE.Material,
        renderOrder = 2,
        receiveShadow = true,
    ): void {
        if (parts.length === 0) return;
        const merged = mergeGeometryParts(parts);
        this.zoneOwnedGeos.push(merged);
        const mesh = new THREE.Mesh(merged, material);
        mesh.renderOrder = renderOrder;
        mesh.receiveShadow = receiveShadow;
        this.root.add(mesh);
        this.overlayMeshes.push(mesh);
    }

    private populatePavilionIcicles(
        pavilions: ReadonlyArray<{ x: number; y: number; z: number; radius: number }>,
        rand: () => number,
    ): void {
        if (!this.preset.surfaces.pavilionIcicles) {
            this.resetInstancedMesh(this.icicleMesh, ICICLE_COUNT);
            return;
        }
        const cap = this.lowQuality ? ICICLE_COUNT_LOW : ICICLE_COUNT;
        const perPavTarget = this.lowQuality ? 16 : 30;
        let count = 0;
        const rimR = 3.04;
        for (const p of pavilions) {
            const perPav = Math.min(perPavTarget, cap - count);
            for (let i = 0; i < perPav; i++) {
                const ang = (i / perPav) * Math.PI * 2 + (rand() - 0.5) * 0.14;
                const sector = ((ang % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4) - Math.PI / 8;
                const octR = (rimR * Math.cos(Math.PI / 8)) / Math.max(0.85, Math.cos(sector));
                const len = 0.22 + rand() * 0.30;
                const width = 0.8 + rand() * 0.5;
                this.scratchObj.position.set(
                    p.x + Math.cos(ang) * octR,
                    p.y + 2.44,
                    p.z + Math.sin(ang) * octR,
                );
                this.scratchObj.rotation.set(0, rand() * Math.PI * 2, 0);
                this.scratchObj.scale.set(width, len, width);
                this.scratchObj.updateMatrix();
                this.icicleMesh.setMatrixAt(count++, this.scratchObj.matrix);
            }
        }
        for (let i = count; i < ICICLE_COUNT; i++) {
            this.icicleMesh.setMatrixAt(i, this.zeroMatrix);
        }
        this.icicleMesh.instanceMatrix.needsUpdate = true;
    }

    public syncForZone(
        zone: ZoneInstance | null,
        active: boolean,
        themeId: SeasonalOverlayThemeId = this.activeThemeId,
        immediate = false,
    ): void {
        if (!zone || !active) {
            this.clear();
            return;
        }
        if (this.active && this.activeZoneRef === zone && this.activeThemeId === themeId) {
            return;
        }

        this.clear();
        this.active = true;
        this.activeZoneRef = zone;
        this.activeThemeId = themeId;
        this.preset = SEASONAL_OVERLAY_PRESETS[themeId];
        this.applyPresetColors(this.preset);

        const zoneOverride = this.preset.zoneOverrides[zone.id];
        this.fadeBlend = immediate ? 1 : 0;
        this.lightIntensityTarget =
            zoneOverride?.warmLightIntensity ?? this.preset.fairyLights.warmLightIntensity;

        const rand = seededRandom(hashZoneId(zone.id) ^ 0x51a7c3);
        const span = Math.min(24, Math.max(14, zone.worldSize * 0.44));
        this.snowfallSpan = span;
        this.snowfallBaseY = zoneOverride?.snowfallBaseY ?? 0.0;

        zone.root.updateMatrixWorld(true);

        // 1. Ground seasonal deposit (automatically reads painted paths & lanterns on EVERY zone!)
        this.skipGroundDeposit =
            Boolean(zoneOverride?.skipGroundDeposit) || this.preset.ground.opacity <= 0.001;
        if (!this.skipGroundDeposit) {
            const terrainTarget = zone.raycastTargets[0];
            if (terrainTarget instanceof THREE.Mesh && terrainTarget.geometry) {
                this.zoneClearMap = createZoneClearMapTexture(zone);
                this.uSnowLineY.value = zoneOverride?.snowLineY ?? 0.24;
                this.uCoverageBias.value = zoneOverride?.coverageBias ?? 0.06;
                this.uWorldSize.value = zone.worldSize;
                this.uHasShoreAccent.value = zoneOverride?.hasShoreAccent ? 1.0 : 0.0;
                this.uClearMap.value = this.zoneClearMap ?? this.emptyClearMap;
                this.uOpacity.value = 0;
                this.mountConformingOverlay(terrainTarget, this.terrainMat, 0.015, 2, true);
            }
        }

        // 2. Scan & batch zone surfaces
        const pavilionAnchors: Array<{ x: number; y: number; z: number; radius: number }> = [];
        this.scanAndBatchZoneVisuals(zone, pavilionAnchors, rand);

        // 3. Hanging pavilion icicles
        this.populatePavilionIcicles(pavilionAnchors, rand);

        // 3b. Persistent night-long sky spectacle (e.g. whole-night Aurora Borealis in Glass Flats Basin)
        if (zoneOverride?.nightSkySpectacle) {
            const spec = zoneOverride.nightSkySpectacle;
            const sy = zone.navigation.getTerrainHeight(spec.x, spec.z);
            this.nightSpectacle = new ChristmasSpectacle({
                kind: spec.kind,
                x: spec.x,
                y: sy,
                z: spec.z,
            });
            this.root.add(this.nightSpectacle.group);
        }

        // 4. Warm golden fairy-lights
        this.populateFairyLights(zone, pavilionAnchors, rand);

        // 5. Ambient drifting seasonal particles
        const { speedMin, speedMax } = this.preset.particles;
        for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
            this.particleBaseX[i] = (rand() * 2 - 1) * span;
            this.particleBaseY[i] = rand() * 8.5;
            this.particleBaseZ[i] = (rand() * 2 - 1) * span;
            this.particleSpeed[i] = speedMin + rand() * (speedMax - speedMin);
            this.particlePhase[i] = rand() * Math.PI * 2;
        }

        if (pavilionAnchors.length > 0) {
            const p = pavilionAnchors[0]!;
            this.warmLightX = p.x;
            this.warmLightY = p.y + 2.4;
            this.warmLightZ = p.z;
        } else {
            const s = zone.spawnPoint;
            const sy = zone.navigation.getTerrainHeight(s.x, s.z);
            this.warmLightX = s.x;
            this.warmLightY = sy + 2.8;
            this.warmLightZ = s.z;
        }

        // When loading during a zone transition or loading screen, snap all seasonal visuals to full
        // strength immediately so the very first revealed frame is already snowy (no post-load pop-in).
        if (immediate) {
            this.uOpacity.value = 1;
            this.solidCapMat.opacity = this.preset.solidCap.opacity;
            this.icicleMat.opacity = this.preset.surfaces.pavilionIcicles ? 0.68 : 0;
            this.fairyLightMat.opacity = this.preset.fairyLights.enabled ? 0.95 : 0;
            this.particleMat.opacity = this.preset.particles.opacity;
            this.warmLightIntensity = this.lowQuality ? 0 : this.lightIntensityTarget;
            setGrassSeasonalTint(
                this.skipGroundDeposit ? 0 : this.preset.ground.grassTintAmount,
                this.preset.ground.grassTintHex,
            );
            const foliageVis = this.preset.surfaces.foliage ? 1 : 0;
            setOakSeasonalTint(foliageVis, this.preset.ground.dayHighlightHex);
            setCedarSeasonalTint(foliageVis, this.preset.ground.dayHighlightHex);
            setMapleSeasonalTint(foliageVis, this.preset.ground.dayHighlightHex);
            setValleyFloraSeasonalTint(foliageVis, this.preset.ground.dayHighlightHex);
            this.lastAppliedFadeVis = 1;
        }
    }

    private scanAndBatchZoneVisuals(
        zone: ZoneInstance,
        pavilions: Array<{ x: number; y: number; z: number; radius: number }>,
        rand: () => number,
    ): void {
        const pushUniquePavilion = (x: number, y: number, z: number, radius: number): void => {
            for (const item of pavilions) {
                if (Math.hypot(item.x - x, item.z - z) < 2.5) return;
            }
            pavilions.push({ x, y, z, radius });
        };

        if (zone.getPavilionAnchor) {
            const probes: ReadonlyArray<readonly [number, number]> = [
                [0, 0],
                [zone.spawnPoint.x, zone.spawnPoint.z],
                [-4, -4],
                [4, -4],
                [-4, 4],
                [4, 4],
            ];
            for (const [px, pz] of probes) {
                const anchor = zone.getPavilionAnchor(px, pz);
                if (anchor) pushUniquePavilion(anchor.x, anchor.y, anchor.z, 2.2);
            }
        }

        const surf = this.preset.surfaces;
        const terrainTarget = zone.raycastTargets[0];
        const pos = new THREE.Vector3();
        const quat = new THREE.Quaternion();
        const scale = new THREE.Vector3();
        const localOffset = new THREE.Vector3();
        const tmpObj = new THREE.Object3D();

        const solidCapParts: MergePartSpec[] = [];
        const pierParts: MergePartSpec[] = [];
        const boulderParts: MergePartSpec[] = [];
        const steppingStoneParts: MergePartSpec[] = [];
        const softFoliageParts: MergePartSpec[] = [];
        const gableRoofParts: MergePartSpec[] = [];
        const farmhouseRoofParts: MergePartSpec[] = [];

        zone.root.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh) || obj === terrainTarget || !obj.geometry) return;
            const ud = obj.userData;
            if (!ud) return;

            if (ud.winterRoof === 'pavilion') {
                if (surf.pavilionEaveRim) {
                    // Sky-facing pavilion roof doesn't receive overhead cast shadows -> skip PCF sampling!
                    this.mountConformingOverlay(obj, this.pavilionRoofMat, 0, 2, false);
                }
                return;
            }

            if (ud.winterPlinth === true && surf.plinthRim) {
                this.mountConformingOverlay(obj, this.plinthMat, 0.008, 2, true);
                return;
            }

            if (ud.winterRoof === 'gable' && surf.gableRoof) {
                gableRoofParts.push({ geo: obj.geometry, matrix: obj.matrixWorld.clone(), disposeSource: false });
                return;
            }

            if (ud.winterRoof === 'farmhouse' && surf.gableRoof) {
                farmhouseRoofParts.push({ geo: obj.geometry, matrix: obj.matrixWorld.clone(), disposeSource: false });
                return;
            }

            if (ud.winterPierPlank && surf.pierEdges) {
                const hw = (ud.winterPierPlank as { halfWidth?: number }).halfWidth ?? 0.85;
                const baked = bakePierPlankOverlayGeo(obj.geometry, hw);
                pierParts.push({ geo: baked, matrix: obj.matrixWorld.clone(), disposeSource: true });
                return;
            }

            if (ud.winterBenchSeat && surf.benchSeat) {
                const spec = ud.winterBenchSeat as { width?: number; length?: number };
                obj.matrixWorld.decompose(pos, quat, scale);
                localOffset.set(0, 0.042, 0).applyQuaternion(quat).multiply(scale);
                tmpObj.position.copy(pos).add(localOffset);
                tmpObj.quaternion.copy(quat);
                tmpObj.scale.set(
                    ((spec.width ?? 0.42) / 0.42) * scale.x,
                    scale.y,
                    ((spec.length ?? 1.18) / 1.18) * scale.z,
                );
                tmpObj.updateMatrix();
                solidCapParts.push({ geo: this.benchSnowGeo, matrix: tmpObj.matrix.clone(), disposeSource: false });
                return;
            }

            if (ud.winterRock === 'boulder' && surf.rocks) {
                const baked = bakeSmoothBoulderOverlayGeo(obj.geometry);
                boulderParts.push({ geo: baked, matrix: obj.matrixWorld.clone(), disposeSource: true });
                return;
            }

            if (ud.winterRock === 'steppingStone' && surf.rocks) {
                steppingStoneParts.push({ geo: obj.geometry, matrix: obj.matrixWorld.clone(), disposeSource: false });
                return;
            }

            if (ud.winterToriiCap === true && surf.toriiCap) {
                obj.matrixWorld.decompose(pos, quat, scale);
                localOffset.set(0, 0.055, 0).applyQuaternion(quat).multiply(scale);
                tmpObj.position.copy(pos).add(localOffset);
                tmpObj.quaternion.copy(quat);
                tmpObj.scale.copy(scale);
                tmpObj.updateMatrix();
                solidCapParts.push({ geo: this.toriiBarGeo, matrix: tmpObj.matrix.clone(), disposeSource: false });
                return;
            }

            if (ud.winterLanternCap && surf.lanternCaps) {
                const spec = ud.winterLanternCap as LanternCapSpec;
                obj.matrixWorld.decompose(pos, quat, scale);
                localOffset.set(0, spec.y, 0).applyQuaternion(quat).multiply(scale);
                const geo = spec.sides === 4 ? this.lanternQuadGeo : this.lanternHexGeo;
                tmpObj.position.copy(pos).add(localOffset);
                tmpObj.quaternion.copy(quat);
                if (spec.rotY) tmpObj.rotateY(spec.rotY);
                tmpObj.scale.set(spec.r * scale.x, spec.h * scale.y, spec.r * scale.z);
                tmpObj.updateMatrix();
                solidCapParts.push({ geo, matrix: tmpObj.matrix.clone(), disposeSource: false });
                return;
            }

            if (surf.foliage && ud.winterFoliage === true) {
                softFoliageParts.push({ geo: obj.geometry, matrix: obj.matrixWorld.clone(), disposeSource: false });
            }
        });

        // Keep PCF shadow receiving on ground-level receivers; skip on sky-facing roofs & high canopies!
        this.mountMergedBatch(solidCapParts, this.solidCapMat, 2, true);
        this.mountMergedBatch(pierParts, this.pierMat, 2, true);
        this.mountMergedBatch(boulderParts, this.boulderMat, 2, true);
        this.mountMergedBatch(steppingStoneParts, this.steppingStoneMat, 0, true);
        this.mountMergedBatch(softFoliageParts, this.softFoliageMat, 2, false);
        this.mountMergedBatch(gableRoofParts, this.gableRoofMat, 2, false);
        this.mountMergedBatch(farmhouseRoofParts, this.farmhouseRoofMat, 2, false);
    }

    private populateFairyLights(
        zone: ZoneInstance,
        pavilions: ReadonlyArray<{ x: number; y: number; z: number; radius: number }>,
        rand: () => number,
    ): void {
        if (!this.preset.fairyLights.enabled) {
            this.fairyLightCount = 0;
            this.resetInstancedMesh(this.fairyLightMesh, FAIRY_LIGHT_COUNT);
            return;
        }
        let count = 0;

        for (const p of pavilions) {
            const perPav = Math.min(20, FAIRY_LIGHT_COUNT - count);
            for (let i = 0; i < perPav; i++) {
                const frac = i / Math.max(1, perPav);
                const a = frac * Math.PI * 2;
                const swagSag = Math.abs(Math.sin(frac * Math.PI * 6)) * 0.16;
                const r = p.radius * 0.94;
                this.fairyBaseX[count] = p.x + Math.cos(a) * r;
                this.fairyBaseY[count] = p.y + 2.34 - swagSag;
                this.fairyBaseZ[count] = p.z + Math.sin(a) * r;
                this.fairyPhase[count] = rand() * Math.PI * 2;
                this.scratchColor.copy(this.scratchGoldA).lerp(this.scratchGoldB, rand() * 0.5);
                this.fairyLightMesh.setColorAt(count, this.scratchColor);
                count++;
            }
        }

        if (count === 0 && zone.id !== 'openShallows') {
            const s = zone.spawnPoint;
            const sy = zone.navigation.getTerrainHeight(s.x, s.z);
            for (let i = 0; i < 10 && count < FAIRY_LIGHT_COUNT; i++) {
                const a = (i / 10) * Math.PI * 2;
                this.fairyBaseX[count] = s.x + Math.cos(a) * 4.2;
                this.fairyBaseY[count] = sy + 1.65 + Math.sin(a * 3) * 0.25;
                this.fairyBaseZ[count] = s.z + Math.sin(a) * 4.2;
                this.fairyPhase[count] = rand() * Math.PI * 2;
                this.fairyLightMesh.setColorAt(count, this.scratchGoldA);
                count++;
            }
        }

        this.fairyLightCount = count;
        if (this.fairyLightMesh.instanceColor) this.fairyLightMesh.instanceColor.needsUpdate = true;
        for (let i = count; i < FAIRY_LIGHT_COUNT; i++) {
            this.fairyLightMesh.setMatrixAt(i, this.zeroMatrix);
        }
        this.fairyLightMesh.instanceMatrix.needsUpdate = true;
    }

    public update(
        dt: number,
        elapsedTime: number,
        timeCfg?: SeasonalLightingSample,
        _warmLights?: readonly WarmLightSource[],
        tideY = 0,
        suppressSpectacle = false,
    ): void {
        if (!this.active) {
            if (this.warmLightIntensity > 0.005) {
                this.warmLightIntensity = THREE.MathUtils.lerp(this.warmLightIntensity, 0, Math.min(1, dt * 4));
                if (this.warmLightIntensity <= 0.005) this.warmLightIntensity = 0;
            }
            return;
        }

        // Real Three.js lights handle sun/moon/lantern shading & cast shadows!
        // Only update material emissives when sky tint or night lift actually changed.
        if (timeCfg) {
            const nightFactor = THREE.MathUtils.clamp(
                Math.max(timeCfg.stars, 1.0 - (timeCfg.sunIntensity - 0.32) / 0.72),
                0,
                1,
            );
            const emissiveLift = 0.03 + nightFactor * 0.28;
            this.scratchColor.setHex(timeCfg.hemiSky).lerp(this.uAlbedoHigh.value, 0.35);
            const nextHex = this.scratchColor.getHex();
            if (
                nextHex !== this.lastAppliedEmissiveHex ||
                Math.abs(emissiveLift - this.lastAppliedEmissiveLift) > 0.002
            ) {
                this.lastAppliedEmissiveHex = nextHex;
                this.lastAppliedEmissiveLift = emissiveLift;
                for (const mat of this.litMaterials) {
                    mat.emissive.copy(this.scratchColor);
                    mat.emissiveIntensity = emissiveLift;
                }
                this.icicleMat.color.copy(this.scratchColor).lerp(this.uAlbedoHigh.value, 0.55);
            }
        }

        // Smooth 2.2s seasonal fade-in (skip redundant uniform/hook writes once fully settled at 1.0!)
        if (this.fadeBlend < 1) {
            this.fadeBlend = Math.min(1, this.fadeBlend + dt * 0.48);
        }
        const vis = this.fadeBlend * this.fadeBlend * (3 - 2 * this.fadeBlend);

        if (vis !== this.lastAppliedFadeVis) {
            this.lastAppliedFadeVis = vis;
            this.uOpacity.value = vis;
            this.solidCapMat.opacity = vis * this.preset.solidCap.opacity;
            this.icicleMat.opacity = this.preset.surfaces.pavilionIcicles ? vis * 0.68 : 0;
            this.fairyLightMat.opacity = this.preset.fairyLights.enabled ? vis * 0.95 : 0;
            this.particleMat.opacity = vis * this.preset.particles.opacity;
            setGrassSeasonalTint(
                this.skipGroundDeposit ? 0 : vis * this.preset.ground.grassTintAmount,
                this.preset.ground.grassTintHex,
            );
            const foliageVis = this.preset.surfaces.foliage ? vis : 0;
            setOakSeasonalTint(foliageVis, this.preset.ground.dayHighlightHex);
            setCedarSeasonalTint(foliageVis, this.preset.ground.dayHighlightHex);
            setMapleSeasonalTint(foliageVis, this.preset.ground.dayHighlightHex);
            setValleyFloraSeasonalTint(foliageVis, this.preset.ground.dayHighlightHex);
        }

        if (this.lowQuality) {
            this.warmLightIntensity = 0;
        } else {
            const pulse = 0.92 + 0.08 * Math.sin(elapsedTime * 2.1);
            this.warmLightIntensity = THREE.MathUtils.lerp(
                this.warmLightIntensity,
                this.lightIntensityTarget * pulse * vis,
                Math.min(1, dt * 3.5),
            );
        }

        // Update persistent night-long sky spectacle (e.g. whole-night Aurora Borealis & mirror reflection)
        if (this.nightSpectacle) {
            const starMask = timeCfg ? THREE.MathUtils.smoothstep(timeCfg.stars, 0.15, 0.85) : 0;
            const auroraIntensity = suppressSpectacle ? 0 : vis * starMask;
            this.nightSpectacle.update(dt, elapsedTime, auroraIntensity, tideY, 0.5);
        }

        // Twinkling fairy lights (direct matrix scale+translate -> zero Euler/Quaternion overhead; skipped when count === 0!)
        if (this.fairyLightCount > 0) {
            for (let i = 0; i < this.fairyLightCount; i++) {
                const s = Math.max(DORMANT_SCALE, (0.72 + 0.34 * Math.sin(elapsedTime * 3.4 + this.fairyPhase[i]!)) * vis);
                this.scratchMat.makeScale(s, s, s);
                this.scratchMat.setPosition(this.fairyBaseX[i]!, this.fairyBaseY[i]!, this.fairyBaseZ[i]!);
                this.fairyLightMesh.setMatrixAt(i, this.scratchMat);
            }
            this.fairyLightMesh.instanceMatrix.needsUpdate = true;
        }

        // Ambient drifting seasonal particles
        const heightRange = 8.5;
        const swayAmp = this.preset.particles.swayAmp;
        const activeParticleCount = this.lowQuality ? SNOWFLAKE_COUNT_LOW : SNOWFLAKE_COUNT;
        for (let i = 0; i < activeParticleCount; i++) {
            const phase = this.particlePhase[i]!;
            const rawY = (this.particleBaseY[i]! - elapsedTime * this.particleSpeed[i]!) % heightRange;
            const y = (rawY < 0 ? rawY + heightRange : rawY) + this.snowfallBaseY;
            const x = this.particleBaseX[i]! + Math.sin(elapsedTime * 0.75 + phase) * swayAmp;
            const z = this.particleBaseZ[i]! + Math.cos(elapsedTime * 0.65 + phase) * swayAmp;
            const s = (0.68 + 0.32 * Math.sin(elapsedTime * 2.6 + phase)) * vis;
            this.scratchObj.position.set(x, y, z);
            this.scratchObj.rotation.set(elapsedTime * 1.1 + phase, elapsedTime * 0.9, phase);
            this.scratchObj.scale.setScalar(Math.max(DORMANT_SCALE, s));
            this.scratchObj.updateMatrix();
            this.particleMesh.setMatrixAt(i, this.scratchObj.matrix);
        }
        this.particleMesh.instanceMatrix.needsUpdate = true;
    }

    public clear(): void {
        for (const m of this.overlayMeshes) {
            this.root.remove(m);
        }
        this.overlayMeshes.length = 0;
        for (const g of this.zoneOwnedGeos) {
            g.dispose();
        }
        this.zoneOwnedGeos.length = 0;
        if (this.nightSpectacle) {
            this.root.remove(this.nightSpectacle.group);
            this.nightSpectacle.dispose();
            this.nightSpectacle = null;
        }
        if (this.zoneClearMap) {
            this.zoneClearMap.dispose();
            this.zoneClearMap = null;
            this.uClearMap.value = this.emptyClearMap;
        }

        this.uOpacity.value = 0;
        this.solidCapMat.opacity = 0;
        this.icicleMat.opacity = 0;
        this.fairyLightMat.opacity = 0;
        this.particleMat.opacity = 0;
        setGrassSeasonalTint(0);
        setOakSeasonalTint(0);
        setCedarSeasonalTint(0);
        setMapleSeasonalTint(0);
        setValleyFloraSeasonalTint(0);

        this.resetInstancedMesh(this.icicleMesh, ICICLE_COUNT);
        this.resetInstancedMesh(this.fairyLightMesh, FAIRY_LIGHT_COUNT);
        this.resetInstancedMesh(this.particleMesh, SNOWFLAKE_COUNT);
        this.fairyLightCount = 0;
        this.lightIntensityTarget = 0;
        this.warmLightIntensity = 0;
        this.fadeBlend = 0;
        this.lastAppliedFadeVis = -1;
        this.lastAppliedEmissiveHex = -1;
        this.lastAppliedEmissiveLift = -1;
        this.skipGroundDeposit = false;
        this.active = false;
        this.activeZoneRef = null;
    }

    public dispose(): void {
        this.clear();
        this.scene.remove(this.root);
        for (const g of this.ownedGeos) g.dispose();
        for (const m of this.ownedMats) m.dispose();
        for (const t of this.ownedTextures) t.dispose();
        this.ownedGeos.length = 0;
        this.ownedMats.length = 0;
        this.ownedTextures.length = 0;
    }
}
