import * as THREE from 'three';
import { getSharedWillowTextures } from '../textures/foliageTextures';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

const cedarWindUniform = { uTime: { value: 0 } };
const cedarSeasonalAmount = { value: 0 };
const cedarSeasonalColor = { value: new THREE.Color(0xf4f7fa) };

export function setCedarSeasonalTint(amount: number, hex?: number): void {
    cedarSeasonalAmount.value = amount;
    if (hex !== undefined) cedarSeasonalColor.value.setHex(hex);
}

export function updateCedarWind(elapsedTime: number): void {
    cedarWindUniform.uTime.value = elapsedTime;
}

interface CedarMatSet {
    readonly trunkMat: THREE.Material;
    readonly foliageMat: THREE.Material;
}

let sharedCedarMatsStd: CedarMatSet | null = null;
let sharedCedarMatsLow: CedarMatSet | null = null;

function applyCedarWindShader(mat: THREE.Material): void {
    mat.customProgramCacheKey = () => 'lowtide_cedar_wind_v2';
    mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = cedarWindUniform.uTime;
        shader.uniforms.uCedarSnow = cedarSeasonalAmount;
        shader.uniforms.uCedarSnowColor = cedarSeasonalColor;
        shader.vertexShader =
            `uniform float uTime;\nvarying vec2 vCedarTierUv;\nvarying vec3 vCedarWp;\n` +
            shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                vCedarTierUv = uv;
                vec4 cedarWp = modelMatrix * vec4(transformed, 1.0);
                vCedarWp = cedarWp.xyz;
                float cedarH = max(0.0, cedarWp.y - 1.1) * 0.015;
                float cedarPhase = cedarWp.x * 0.48 + cedarWp.z * 0.37;
                transformed.x += sin(uTime * 1.4 + cedarPhase) * cedarH;
                transformed.z += cos(uTime * 1.1 + cedarPhase * 1.2) * cedarH * 0.7;`,
            );
        shader.fragmentShader =
            `uniform float uCedarSnow;\nuniform vec3 uCedarSnowColor;\nvarying vec2 vCedarTierUv;\nvarying vec3 vCedarWp;\n` +
            shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            if (uCedarSnow > 0.004) {
                // Reference-matched layered pine snow: crisp snow cap on upper ~65% of every tier,
                // lush deep winter pine green exposed along the scalloped lower bough skirt
                float wave = sin(vCedarWp.x * 2.9 + vCedarWp.z * 2.3) * 0.045 + cos(vCedarWp.x * 5.1 - vCedarWp.z * 4.4) * 0.025;
                float snowLine = 0.36 - vCedarTierUv.x * 0.09 + wave;
                float tierSnow = smoothstep(snowLine, snowLine + 0.14, vCedarTierUv.y);
                // Slightly deepen exposed pine needles for crisp winter contrast against white snow
                vec3 deepPine = diffuseColor.rgb * mix(vec3(1.0), vec3(0.68, 0.80, 0.74), uCedarSnow);
                diffuseColor.rgb = mix(deepPine, uCedarSnowColor, clamp(tierSnow * uCedarSnow * 0.96, 0.0, 0.96));
            }`,
        );
    };
}

export function getSharedCedarMats(lowQuality = false): CedarMatSet {
    if (lowQuality && sharedCedarMatsLow) return sharedCedarMatsLow;
    if (!lowQuality && sharedCedarMatsStd) return sharedCedarMatsStd;

    const barkTex = getSharedWillowTextures().bark;
    const trunkMat = lowQuality
        ? new THREE.MeshLambertMaterial({ map: barkTex, color: 0xb89c82 })
        : new THREE.MeshStandardMaterial({
              map: barkTex,
              color: 0xb89c82,
              roughness: 0.9,
              metalness: 0.02,
          });
    const foliageMat = lowQuality
        ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.FrontSide })
        : new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.84,
              metalness: 0.0,
              side: THREE.DoubleSide,
          });
    applyCedarWindShader(foliageMat);

    const set: CedarMatSet = { trunkMat, foliageMat };
    if (lowQuality) sharedCedarMatsLow = set;
    else sharedCedarMatsStd = set;
    return set;
}

export type LayeredCedarVariant = 'Tall' | 'Medium' | 'Young';

export interface LayeredCedarOptions {
    readonly variant?: LayeredCedarVariant;
    readonly seed?: number;
    readonly lowQuality?: boolean;
}

function buildCedarTierGeometry(
    bottomRadius: number,
    height: number,
    lobes: number,
    tierFrac: number,
    seed: number,
): THREE.BufferGeometry {
    const uSegs = 18;
    const vSegs = 4;
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const cTop = new THREE.Color(0xf0f9d4);
    const cMid = new THREE.Color(0xb5db9c);
    const cDeep = new THREE.Color(0x73a87b);
    const cTmp = new THREE.Color();
    const sunDir = new THREE.Vector3(0.42, 0.84, 0.34).normalize();
    const nrm = new THREE.Vector3();

    for (let iv = 0; iv <= vSegs; iv++) {
        // v = 0 at apex, v = 1 at ruffled lower hem
        const v = iv / vSegs;
        const hFrac = 1 - v;
        const baseR = bottomRadius * Math.pow(v, 0.92);
        const bell = 1 + 0.1 * Math.sin(v * Math.PI * 0.85);
        const hemWeight = Math.pow(v, 1.35);

        for (let iu = 0; iu <= uSegs; iu++) {
            const u = (iu / uSegs) * Math.PI * 2;
            const lobeWave = Math.sin(u * lobes + seed);
            const scallop = 1 + 0.14 * lobeWave * hemWeight;
            const r = baseR * bell * scallop;
            const droop = -0.1 * lobeWave * hemWeight;
            const y = hFrac * height + droop;

            const px = Math.cos(u) * r;
            const pz = Math.sin(u) * r;
            positions.push(px, y, pz);
            // Encode scalloped lobe factor (u) & per-tier vertical snowline height (v: 0=lower skirt, 1=tier peak)
            uvs.push(lobeWave * 0.5 + 0.5, hFrac + tierFrac * 0.14);

            nrm.set(Math.cos(u) * 0.72, 0.65, Math.sin(u) * 0.72).normalize();
            const sunDot = Math.max(0, Math.min(1, nrm.dot(sunDir) * 0.5 + 0.5));
            const ridgeLift = 0.96 + 0.06 * lobeWave;
            const tierLift = 0.94 + tierFrac * 0.12;
            if (hFrac < 0.45) cTmp.copy(cDeep).lerp(cMid, hFrac / 0.45);
            else cTmp.copy(cMid).lerp(cTop, (hFrac - 0.45) / 0.55);
            cTmp.multiplyScalar((0.9 + 0.18 * sunDot) * ridgeLift * tierLift).convertSRGBToLinear();
            colors.push(cTmp.r, cTmp.g, cTmp.b);
        }
    }

    const stride = uSegs + 1;
    for (let iv = 0; iv < vSegs; iv++) {
        for (let iu = 0; iu < uSegs; iu++) {
            const a = iv * stride + iu;
            const b = iv * stride + (iu + 1);
            const c = (iv + 1) * stride + iu;
            const d = (iv + 1) * stride + (iu + 1);
            // Outward CCW winding: (b - a) x (c - a) points outward and upward
            indices.push(a, b, c);
            indices.push(b, d, c);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

export class LayeredCedar {
    public readonly group = new THREE.Group();
    public readonly trunkGeo: THREE.BufferGeometry;
    public readonly crownGeo: THREE.BufferGeometry;
    private readonly geos: THREE.BufferGeometry[] = [];

    constructor(options: LayeredCedarOptions = {}) {
        const variant = options.variant ?? 'Tall';
        const seed = options.seed ?? 1.0;

        const tierCount = variant === 'Tall' ? 5 : variant === 'Young' ? 3 : 4;
        const totalHeight = variant === 'Tall' ? 5.2 : variant === 'Young' ? 3.05 : 4.15;
        const baseRadius = variant === 'Tall' ? 1.48 : variant === 'Young' ? 1.02 : 1.28;

        const { trunkMat, foliageMat } = getSharedCedarMats(Boolean(options.lowQuality));

        // 1. Merge straight slender cedar trunk with flared ground roots into one draw call
        const trunkH = totalHeight * 0.74;
        const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, trunkH, 9);
        trunkGeo.translate(0, trunkH * 0.5 - 0.1, 0);
        const barkParts: MergePartSpec[] = [{ geo: trunkGeo }];

        const rootGeo = new THREE.ConeGeometry(0.11, 0.42, 6);
        rootGeo.rotateZ(Math.PI * 0.38);
        for (let r = 0; r < 4; r++) {
            const ang = (r / 4) * Math.PI * 2 + seed * 0.8;
            barkParts.push({
                geo: rootGeo,
                disposeSource: false,
                matrix: new THREE.Matrix4().compose(
                    new THREE.Vector3(Math.cos(ang) * 0.22, 0.05, Math.sin(ang) * 0.22),
                    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ang),
                    new THREE.Vector3(1, 1, 1),
                ),
            });
        }
        const mergedBark = mergeGeometryParts(barkParts);
        rootGeo.dispose();
        this.trunkGeo = mergedBark;
        this.geos.push(mergedBark);
        const trunk = new THREE.Mesh(mergedBark, trunkMat);
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        this.group.add(trunk);

        // 2. Merge stacked scalloped conical foliage skirts into one swaying crown mesh
        const startY = totalHeight * 0.22;
        const spanY = totalHeight - startY;

        const tierParts: MergePartSpec[] = [];
        for (let i = 0; i < tierCount; i++) {
            const frac = i / Math.max(1, tierCount - 1);
            const y = startY + frac * spanY * 0.78;
            const r = THREE.MathUtils.lerp(baseRadius, baseRadius * 0.36, Math.pow(frac, 0.85));
            const h = THREE.MathUtils.lerp(spanY * 0.42, spanY * 0.32, frac);
            const lobes = 7 - Math.floor(frac * 2);

            tierParts.push({
                geo: buildCedarTierGeometry(r, h, lobes, frac, seed + i * 2.3),
                matrix: new THREE.Matrix4().compose(
                    new THREE.Vector3(0, y, 0),
                    new THREE.Quaternion().setFromAxisAngle(
                        new THREE.Vector3(0, 1, 0),
                        seed + i * 1.15,
                    ),
                    new THREE.Vector3(1, 1, 1),
                ),
            });
        }
        const mergedCrown = mergeGeometryParts(tierParts);
        this.crownGeo = mergedCrown;
        this.geos.push(mergedCrown);
        const crownMesh = new THREE.Mesh(mergedCrown, foliageMat);
        crownMesh.userData.winterFoliage = 'cedar';
        crownMesh.castShadow = true;
        crownMesh.receiveShadow = true;
        this.group.add(crownMesh);
    }

    public update(elapsedTime: number): void {
        cedarWindUniform.uTime.value = elapsedTime;
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
    }
}
