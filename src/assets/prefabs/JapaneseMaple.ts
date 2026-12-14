import * as THREE from 'three';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

const mapleWindUniform = { uTime: { value: 0 } };
const mapleSeasonalAmount = { value: 0 };
const mapleSeasonalColor = { value: new THREE.Color(0xf6f8fa) };

export function setMapleSeasonalTint(amount: number, hex?: number): void {
    mapleSeasonalAmount.value = amount;
    if (hex !== undefined) mapleSeasonalColor.value.setHex(hex);
}

export function updateMapleWind(elapsedTime: number): void {
    mapleWindUniform.uTime.value = elapsedTime;
}

interface MapleMatSet {
    readonly barkMat: THREE.Material;
    readonly leafMat: THREE.Material;
}

let sharedMapleMatsStd: MapleMatSet | null = null;
let sharedMapleMatsLow: MapleMatSet | null = null;

function applyMapleWindShader(mat: THREE.Material): void {
    mat.customProgramCacheKey = () => 'lowtide_maple_wind_v2';
    mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = mapleWindUniform.uTime;
        shader.uniforms.uMapleSnow = mapleSeasonalAmount;
        shader.uniforms.uMapleSnowColor = mapleSeasonalColor;
        shader.vertexShader =
            `uniform float uTime;\nvarying vec3 vMapleWorldPos;\nvarying vec3 vMapleWorldNormal;\n` +
            shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                vec4 mapleWp = modelMatrix * vec4(transformed, 1.0);
                vMapleWorldPos = mapleWp.xyz;
                vMapleWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
                float mapleH = max(0.0, mapleWp.y - 1.4) * 0.02;
                float maplePhase = mapleWp.x * 0.52 + mapleWp.z * 0.41;
                transformed.x += sin(uTime * 1.6 + maplePhase) * mapleH;
                transformed.z += cos(uTime * 1.3 + maplePhase * 1.1) * mapleH * 0.72;`,
            );
        shader.fragmentShader =
            `uniform float uMapleSnow;\nuniform vec3 uMapleSnowColor;\nvarying vec3 vMapleWorldPos;\nvarying vec3 vMapleWorldNormal;\n` +
            shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            if (uMapleSnow > 0.004) {
                // Direct surface snow on upward-facing maple pad tops (zero extruded shell -> zero wireframe cracks!)
                float wave = sin(vMapleWorldPos.x * 2.4 + vMapleWorldPos.z * 1.9) * 0.055 + cos(vMapleWorldPos.x * 4.5 - vMapleWorldPos.z * 3.8) * 0.03;
                float capMask = smoothstep(0.50, 0.72, vMapleWorldNormal.y + wave);
                diffuseColor.rgb = mix(diffuseColor.rgb, uMapleSnowColor, clamp(capMask * uMapleSnow * 0.90, 0.0, 0.90));
            }`,
        );
    };
}

export function getSharedMapleMats(lowQuality = false): MapleMatSet {
    if (lowQuality && sharedMapleMatsLow) return sharedMapleMatsLow;
    if (!lowQuality && sharedMapleMatsStd) return sharedMapleMatsStd;

    const barkMat = lowQuality
        ? new THREE.MeshLambertMaterial({ color: 0x4f4542 })
        : new THREE.MeshStandardMaterial({
              color: 0x4f4542,
              roughness: 0.88,
              metalness: 0.02,
          });
    const leafMat = lowQuality
        ? new THREE.MeshLambertMaterial({ vertexColors: true })
        : new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.8,
              metalness: 0.0,
          });
    applyMapleWindShader(leafMat);

    const set: MapleMatSet = { barkMat, leafMat };
    if (lowQuality) sharedMapleMatsLow = set;
    else sharedMapleMatsStd = set;
    return set;
}

export type JapaneseMapleVariant = 'Autumn' | 'Coral' | 'Golden';

export interface JapaneseMapleOptions {
    readonly variant?: JapaneseMapleVariant;
    readonly seed?: number;
    readonly lowQuality?: boolean;
}

const MAPLE_PALETTES: Record<
    JapaneseMapleVariant,
    { readonly sun: number; readonly mid: number; readonly shadow: number }
> = {
    Autumn: { sun: 0xf4b668, mid: 0xd96846, shadow: 0x8f332c },
    Coral: { sun: 0xf9d8c6, mid: 0xe68b7c, shadow: 0xa64d4c },
    Golden: { sun: 0xfbe58a, mid: 0xe3a845, shadow: 0x9c6228 },
};

function buildSlenderBranch(
    points: readonly THREE.Vector3[],
    rStart: number,
    rEnd: number,
    tubularSegs: number,
    radialSegs: number,
): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3([...points]);
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const stride = radialSegs + 1;
    for (let s = 0; s <= tubularSegs; s++) {
        const t = s / tubularSegs;
        const center = curve.getPointAt(t);
        const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.75));
        for (let r = 0; r <= radialSegs; r++) {
            const idx = s * stride + r;
            const vx = pos.getX(idx) - center.x;
            const vy = pos.getY(idx) - center.y;
            const vz = pos.getZ(idx) - center.z;
            pos.setXYZ(idx, center.x + vx * radius, center.y + vy * radius, center.z + vz * radius);
        }
    }
    geo.computeVertexNormals();
    return geo;
}

function buildMapleLeafCloud(
    rx: number,
    ry: number,
    rz: number,
    palette: { readonly sun: number; readonly mid: number; readonly shadow: number },
    seed: number,
    detail = 2,
): THREE.BufferGeometry {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const cSun = new THREE.Color(palette.sun);
    const cMid = new THREE.Color(palette.mid);
    const cShadow = new THREE.Color(palette.shadow);
    const cTmp = new THREE.Color();
    const sunDir = new THREE.Vector3(0.45, 0.85, 0.35).normalize();
    const nrm = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
        const nx = pos.getX(i);
        const ny = pos.getY(i);
        const nz = pos.getZ(i);
        const ang = Math.atan2(nz, nx);

        // Airy layered fan cloud: ruffled petal-like perimeter, flat sheltered underside
        const ruffle =
            1 +
            0.14 * Math.sin(ang * 5 + seed) +
            0.09 * Math.cos(ang * 8 - seed * 1.3 + ny * 2.5);
        const yMod = ny < 0 ? ny * 0.42 : Math.pow(ny, 0.85);
        pos.setXYZ(i, nx * rx * ruffle, yMod * ry * (0.9 + 0.16 * ruffle), nz * rz * ruffle);

        nrm.set(nx * 0.7, ny * 0.95 + 0.2, nz * 0.7).normalize();
        const sunDot = Math.max(0, Math.min(1, nrm.dot(sunDir) * 0.5 + 0.5));
        const topness = Math.max(0, Math.min(1, (ny + 0.6) / 1.5));
        if (topness < 0.45) cTmp.copy(cShadow).lerp(cMid, topness / 0.45);
        else cTmp.copy(cMid).lerp(cSun, (topness - 0.45) / 0.55);
        cTmp.multiplyScalar(0.88 + 0.2 * sunDot).convertSRGBToLinear();
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
}

export class JapaneseMaple {
    public readonly group = new THREE.Group();
    public readonly barkGeo: THREE.BufferGeometry;
    public readonly foliageGeo: THREE.BufferGeometry;
    private readonly geos: THREE.BufferGeometry[] = [];

    constructor(options: JapaneseMapleOptions = {}) {
        const variant = options.variant ?? 'Autumn';
        const seed = options.seed ?? 1.0;
        const lowQuality = Boolean(options.lowQuality);
        const leafDetail = lowQuality ? 1 : 2;
        const palette = MAPLE_PALETTES[variant] ?? MAPLE_PALETTES.Autumn;
        const { barkMat, leafMat } = getSharedMapleMats(lowQuality);

        // 1-2. Merge static trunk and five limbs into one bark mesh, and all canopy clouds into one crown mesh
        const leanX = Math.sin(seed * 2.1) * 0.22;
        const leanZ = Math.cos(seed * 1.7) * 0.2;
        const trunkPts = [
            new THREE.Vector3(0, -0.12, 0),
            new THREE.Vector3(leanX * 0.45, 0.72, leanZ * 0.45),
            new THREE.Vector3(leanX, 1.48, leanZ),
        ];
        const barkParts: MergePartSpec[] = [{ geo: buildSlenderBranch(trunkPts, 0.2, 0.11, 10, 8) }];
        const foliageParts: MergePartSpec[] = [];
        const unitScale = new THREE.Vector3(1, 1, 1);

        const limbSpecs: readonly (readonly [number, number, number, number, number])[] = [
            // [angleOffset, reach, tipY, rx, ry]
            [0.0, 1.38, 2.05, 0.92, 0.34],
            [1.35, 1.24, 2.38, 0.86, 0.32],
            [2.65, 1.32, 2.16, 0.9, 0.33],
            [3.9, 1.18, 2.52, 0.84, 0.32],
            [5.15, 1.1, 2.68, 0.82, 0.32],
        ];

        limbSpecs.forEach(([angOff, reach, tipY, rx, ry], i) => {
            const ang = angOff + seed * 0.6;
            const tipX = leanX + Math.cos(ang) * reach;
            const tipZ = leanZ + Math.sin(ang) * reach;
            const limbPts = [
                new THREE.Vector3(leanX * 0.9, 1.36 + (i % 2) * 0.12, leanZ * 0.9),
                new THREE.Vector3(
                    leanX + Math.cos(ang) * reach * 0.55,
                    1.82 + (i % 3) * 0.14,
                    leanZ + Math.sin(ang) * reach * 0.55,
                ),
                new THREE.Vector3(tipX, tipY, tipZ),
            ];
            barkParts.push({ geo: buildSlenderBranch(limbPts, 0.088, 0.028, 8, 6) });

            const baseRotX = Math.sin(ang) * 0.06;
            const baseRotZ = -Math.cos(ang) * 0.06;
            const limbMat = new THREE.Matrix4().compose(
                new THREE.Vector3(tipX, tipY + 0.08, tipZ),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(baseRotX, ang, baseRotZ)),
                unitScale,
            );
            const subMat = new THREE.Matrix4().multiplyMatrices(
                limbMat,
                new THREE.Matrix4().makeTranslation(rx * 0.42, 0.14, 0.12),
            );

            foliageParts.push(
                { geo: buildMapleLeafCloud(rx, ry, rx * 0.86, palette, seed + i * 2.3, leafDetail), matrix: limbMat },
                {
                    geo: buildMapleLeafCloud(
                        rx * 0.66,
                        ry * 0.72,
                        rx * 0.62,
                        palette,
                        seed + i * 3.7 + 1.1,
                        leafDetail,
                    ),
                    matrix: subMat,
                },
            );
        });

        const mergedBark = mergeGeometryParts(barkParts);
        this.barkGeo = mergedBark;
        this.geos.push(mergedBark);
        const barkMesh = new THREE.Mesh(mergedBark, barkMat);
        barkMesh.castShadow = true;
        barkMesh.receiveShadow = true;
        this.group.add(barkMesh);

        // 3. Soft crown crest merged with limb clouds into one foliage draw call
        foliageParts.push({
            geo: buildMapleLeafCloud(1.06, 0.42, 0.98, palette, seed + 12.5, leafDetail),
            matrix: new THREE.Matrix4().makeTranslation(leanX, 2.86, leanZ),
        });
        const mergedFoliage = mergeGeometryParts(foliageParts);
        this.foliageGeo = mergedFoliage;
        this.geos.push(mergedFoliage);
        const foliageMesh = new THREE.Mesh(mergedFoliage, leafMat);
        foliageMesh.userData.winterFoliage = 'crownCap';
        foliageMesh.castShadow = true;
        foliageMesh.receiveShadow = true;
        this.group.add(foliageMesh);
    }

    public update(elapsedTime: number): void {
        mapleWindUniform.uTime.value = elapsedTime;
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
    }
}
