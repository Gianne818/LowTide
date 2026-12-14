import * as THREE from 'three';
import { getSharedOakLeafTexture, getSharedWillowTextures } from '../textures/foliageTextures';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export type StorybookOakVariant = 'Grand' | 'Medium' | 'Sapling';

export interface StorybookOakOptions {
    readonly variant?: StorybookOakVariant;
    readonly seed?: number;
    readonly lowQuality?: boolean;
}

interface SharedOakAssets {
    readonly barkMat: THREE.Material;
    readonly coreMat: THREE.Material;
    readonly leafMat: THREE.Material;
    readonly cardGeo: THREE.BufferGeometry;
    readonly coreGeo: THREE.BufferGeometry;
}

const oakWindUniform = { uTime: { value: 0 } };
const oakSeasonalAmount = { value: 0 };
const oakSeasonalColor = { value: new THREE.Color(0xf2f5f7) };

export function setOakSeasonalTint(amount: number, hex?: number): void {
    oakSeasonalAmount.value = amount;
    if (hex !== undefined) oakSeasonalColor.value.setHex(hex);
}
let sharedOakAssetsStd: SharedOakAssets | null = null;
let sharedOakAssetsLow: SharedOakAssets | null = null;
let sharedOakGeos: { cardGeo: THREE.BufferGeometry; coreGeo: THREE.BufferGeometry } | null = null;

export function updateOakWind(elapsedTime: number): void {
    oakWindUniform.uTime.value = elapsedTime;
}

function getSharedOakGeos() {
    if (sharedOakGeos) return sharedOakGeos;
    const cardGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
    const coreGeo = new THREE.SphereGeometry(1, 10, 8);
    const corePos = coreGeo.attributes.position as THREE.BufferAttribute;
    const coreCols = new Float32Array(corePos.count * 3);
    const cCoreBot = new THREE.Color(0x2c5c3a);
    const cCoreMid = new THREE.Color(0x528f4b);
    const cCoreTop = new THREE.Color(0x8ec464);
    const cTmp = new THREE.Color();
    for (let i = 0; i < corePos.count; i++) {
        const t = Math.max(0, Math.min(1, (corePos.getY(i) + 0.85) / 1.7));
        if (t < 0.5) cTmp.copy(cCoreBot).lerp(cCoreMid, t / 0.5);
        else cTmp.copy(cCoreMid).lerp(cCoreTop, (t - 0.5) / 0.5);
        cTmp.convertSRGBToLinear();
        coreCols[i * 3] = cTmp.r;
        coreCols[i * 3 + 1] = cTmp.g;
        coreCols[i * 3 + 2] = cTmp.b;
    }
    coreGeo.setAttribute('color', new THREE.BufferAttribute(coreCols, 3));
    sharedOakGeos = { cardGeo, coreGeo };
    return sharedOakGeos;
}

export function getSharedOakAssets(lowQuality = false): SharedOakAssets {
    if (lowQuality && sharedOakAssetsLow) return sharedOakAssetsLow;
    if (!lowQuality && sharedOakAssetsStd) return sharedOakAssetsStd;

    const willowTex = getSharedWillowTextures();
    const leafTex = getSharedOakLeafTexture();
    const { cardGeo, coreGeo } = getSharedOakGeos();

    const barkMat = lowQuality
        ? new THREE.MeshLambertMaterial({ map: willowTex.bark, vertexColors: true })
        : new THREE.MeshStandardMaterial({
              map: willowTex.bark,
              vertexColors: true,
              roughness: 0.92,
              metalness: 0.02,
          });

    const coreMat = lowQuality
        ? new THREE.MeshLambertMaterial({ vertexColors: true })
        : new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.9,
              metalness: 0.0,
          });

    coreMat.customProgramCacheKey = () => 'lowtide_oak_core_v3';
    coreMat.onBeforeCompile = (shader) => {
        shader.uniforms.uOakSnow = oakSeasonalAmount;
        shader.uniforms.uOakSnowColor = oakSeasonalColor;
        shader.fragmentShader =
            `uniform float uOakSnow;\nuniform vec3 uOakSnowColor;\n` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            // Match upper inner core to frosted leaf cards & deepen lower core shadow so the inner sphere never pops out!
            float coreLum = dot(diffuseColor.rgb, vec3(0.28, 0.62, 0.10));
            float coreFrost = smoothstep(0.08, 0.26, coreLum) * uOakSnow * 0.90;
            vec3 shadedCore = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.72, 0.68), uOakSnow);
            diffuseColor.rgb = mix(shadedCore, uOakSnowColor * 0.92, clamp(coreFrost, 0.0, 0.92));`,
        );
    };

    const leafMat = lowQuality
        ? new THREE.MeshLambertMaterial({
              map: leafTex,
              color: 0xffffff,
              alphaTest: 0.48,
              side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
              map: leafTex,
              color: 0xffffff,
              alphaTest: 0.48,
              roughness: 0.9,
              metalness: 0.0,
              side: THREE.DoubleSide,
          });

    leafMat.customProgramCacheKey = () => 'lowtide_oak_leaf_v3';
    leafMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = oakWindUniform.uTime;
        shader.uniforms.uOakSnow = oakSeasonalAmount;
        shader.uniforms.uOakSnowColor = oakSeasonalColor;
        shader.vertexShader =
            `uniform float uTime;\nvarying float vOakCardNoise;\n` +
            shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                vec3 instOrigin = vec3(0.0);
                #ifdef USE_INSTANCING
                    instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
                #endif
                float phase = instOrigin.x * 1.3 + instOrigin.z * 1.1 + instOrigin.y * 0.7;
                vOakCardNoise = fract(sin(dot(instOrigin.xz, vec2(12.9898, 78.233)) + instOrigin.y * 3.1) * 43758.5453);
                float edgeFlex = length(position.xy);
                transformed.x += sin(uTime * 1.55 + phase) * 0.04 * edgeFlex;
                transformed.y += cos(uTime * 1.2 + phase * 1.2) * 0.024 * edgeFlex;`,
            );
        shader.fragmentShader =
            `uniform float uOakSnow;\nuniform vec3 uOakSnowColor;\nvarying float vOakCardNoise;\n` +
            shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            // Soft sage-green to snowy-white canopy gradient matching the frosted oak reference
            float leafLum = dot(diffuseColor.rgb, vec3(0.28, 0.62, 0.10));
            float topMask = smoothstep(0.19, 0.46, leafLum + (vOakCardNoise - 0.5) * 0.08);
            vec3 winterMuted = mix(diffuseColor.rgb, vec3(leafLum * 1.08) * vec3(0.84, 0.94, 0.90), clamp(uOakSnow * 0.42, 0.0, 0.42));
            diffuseColor.rgb = mix(winterMuted, uOakSnowColor, clamp(topMask * uOakSnow * 0.90, 0.0, 0.88));`,
        );
    };

    const assets: SharedOakAssets = { barkMat, coreMat, leafMat, cardGeo, coreGeo };
    if (lowQuality) sharedOakAssetsLow = assets;
    else sharedOakAssetsStd = assets;
    return assets;
}

function buildMossyTrunkGeometry(
    points: readonly THREE.Vector3[],
    rStart: number,
    rEnd: number,
    tubularSegs: number,
    radialSegs: number,
    mossHeight: number,
    seed: number,
): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3([...points]);
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    // Mossy root base blending smoothly into textured bark (matches reference image 3)
    const cMoss = new THREE.Color(0x9fb85e);
    const cBark = new THREE.Color(0xdccbb8);
    const cTmp = new THREE.Color();

    const stride = radialSegs + 1;
    for (let s = 0; s <= tubularSegs; s++) {
        const t = s / tubularSegs;
        const center = curve.getPointAt(t);
        const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.7));
        for (let r = 0; r <= radialSegs; r++) {
            const idx = s * stride + r;
            const vx = pos.getX(idx) - center.x;
            const vy = pos.getY(idx) - center.y;
            const vz = pos.getZ(idx) - center.z;
            const ang = (r / radialSegs) * Math.PI * 2;
            const flute = 1 + 0.12 * Math.sin(ang * 6 + t * 3.2 + seed);
            const y = center.y + vy * radius * flute;
            pos.setXYZ(idx, center.x + vx * radius * flute, y, center.z + vz * radius * flute);

            const mossMix = Math.max(0, Math.min(1, (y + 0.12) / Math.max(0.2, mossHeight)));
            cTmp.copy(cMoss).lerp(cBark, Math.pow(mossMix, 0.85)).convertSRGBToLinear();
            colors[idx * 3] = cTmp.r;
            colors[idx * 3 + 1] = cTmp.g;
            colors[idx * 3 + 2] = cTmp.b;
        }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
}

export class StorybookOak {
    public readonly group = new THREE.Group();
    public readonly barkGeo: THREE.BufferGeometry;
    public readonly coreGeo: THREE.BufferGeometry;
    public readonly instancedLeaves: THREE.InstancedMesh;
    public readonly treeScale: number;
    private readonly uniqueGeos: THREE.BufferGeometry[] = [];

    constructor(options: StorybookOakOptions = {}) {
        const variant = options.variant ?? 'Medium';
        const seed = options.seed ?? 1.0;
        const lowQuality = Boolean(options.lowQuality);
        const assets = getSharedOakAssets(lowQuality);

        const scaleMult = variant === 'Grand' ? 1.18 : variant === 'Sapling' ? 0.72 : 0.96;
        this.treeScale = scaleMult;
        const tree = new THREE.Group();
        tree.scale.setScalar(scaleMult);
        this.group.add(tree);

        // 1-3. Merge trunk, six root buttresses, and four forked boughs into one bark mesh
        const leanX = Math.sin(seed * 1.9) * 0.15;
        const leanZ = Math.cos(seed * 1.4) * 0.14;
        const trunkPts = [
            new THREE.Vector3(0, -0.15, 0),
            new THREE.Vector3(leanX * 0.35, 0.88, leanZ * 0.35),
            new THREE.Vector3(leanX, 2.02, leanZ),
        ];
        const barkParts: MergePartSpec[] = [
            { geo: buildMossyTrunkGeometry(trunkPts, 0.42, 0.22, 12, 10, 1.35, seed) },
        ];

        for (let r = 0; r < 6; r++) {
            const ang = (r / 6) * Math.PI * 2 + seed * 0.7;
            const rootPts = [
                new THREE.Vector3(Math.cos(ang) * 0.22, 0.52, Math.sin(ang) * 0.22),
                new THREE.Vector3(Math.cos(ang) * 0.54, 0.14, Math.sin(ang) * 0.54),
                new THREE.Vector3(Math.cos(ang) * 0.92, -0.18, Math.sin(ang) * 0.92),
            ];
            barkParts.push({ geo: buildMossyTrunkGeometry(rootPts, 0.13, 0.036, 6, 6, 0.95, seed + r) });
        }

        interface LobeSpec {
            readonly x: number;
            readonly y: number;
            readonly z: number;
            readonly rx: number;
            readonly ry: number;
            readonly rz: number;
            readonly cards: number;
        }
        const lobes: LobeSpec[] = [];
        for (let b = 0; b < 4; b++) {
            const ang = (b / 4) * Math.PI * 2 + seed * 0.55;
            const reach = 1.15 + (b % 2) * 0.22;
            const tipX = leanX + Math.cos(ang) * reach;
            const tipY = 2.62 + (b % 2) * 0.24;
            const tipZ = leanZ + Math.sin(ang) * reach;

            const boughPts = [
                new THREE.Vector3(leanX * 0.85, 1.75, leanZ * 0.85),
                new THREE.Vector3(leanX + Math.cos(ang) * reach * 0.55, 2.24, leanZ + Math.sin(ang) * reach * 0.55),
                new THREE.Vector3(tipX, tipY, tipZ),
            ];
            barkParts.push({
                geo: buildMossyTrunkGeometry(boughPts, 0.16, 0.06, 7, 7, 0.05, seed + b * 2.1),
            });

            const r = 1.02 + (b % 2) * 0.14;
            lobes.push({ x: tipX, y: tipY + 0.18, z: tipZ, rx: r, ry: r * 0.72, rz: r, cards: 32 });
        }

        const mergedBarkGeo = mergeGeometryParts(barkParts);
        this.barkGeo = mergedBarkGeo;
        this.uniqueGeos.push(mergedBarkGeo);
        const barkMesh = new THREE.Mesh(mergedBarkGeo, assets.barkMat);
        barkMesh.castShadow = true;
        barkMesh.receiveShadow = true;
        tree.add(barkMesh);

        // Central lush crown dome + two shoulder domes
        lobes.push(
            { x: leanX, y: 3.38, z: leanZ, rx: 1.32, ry: 0.96, rz: 1.28, cards: 48 },
            { x: leanX + 0.48, y: 3.08, z: leanZ - 0.36, rx: 0.92, ry: 0.68, rz: 0.9, cards: 22 },
            { x: leanX - 0.46, y: 3.02, z: leanZ + 0.42, rx: 0.9, ry: 0.66, rz: 0.88, cards: 22 },
        );

        // 4. Merge soft shaded inner canopy core domes into one draw call
        const coreParts: MergePartSpec[] = lobes.map((l) => ({
            geo: assets.coreGeo,
            disposeSource: false,
            matrix: new THREE.Matrix4().compose(
                new THREE.Vector3(l.x, l.y - 0.02, l.z),
                new THREE.Quaternion(),
                new THREE.Vector3(l.rx * 0.84, l.ry * 0.82, l.rz * 0.84),
            ),
        }));
        const mergedCoreGeo = mergeGeometryParts(coreParts);
        this.coreGeo = mergedCoreGeo;
        this.uniqueGeos.push(mergedCoreGeo);
        const coreMesh = new THREE.Mesh(mergedCoreGeo, assets.coreMat);
        coreMesh.userData.winterOakCrown = { scale: this.treeScale };
        coreMesh.castShadow = true;
        coreMesh.receiveShadow = true;
        tree.add(coreMesh);

        // 5. Instanced scalloped leaf cards hugging each lobe cleanly (bright top, shadowed bottom)
        const lobeCardCounts = lobes.map((l) =>
            lowQuality ? Math.max(10, Math.round(l.cards * 0.5)) : l.cards,
        );
        const cardSizeBoost = lowQuality ? 1.24 : 1.0;
        const totalCards = lobeCardCounts.reduce((sum, c) => sum + c, 0);
        this.instancedLeaves = new THREE.InstancedMesh(assets.cardGeo, assets.leafMat, totalCards);
        this.instancedLeaves.castShadow = false;
        this.instancedLeaves.receiveShadow = true;

        const dummy = new THREE.Object3D();
        const dir = new THREE.Vector3();
        const target = new THREE.Vector3();
        const sunDir = new THREE.Vector3(0.35, 0.9, 0.25).normalize();
        const cShadow = new THREE.Color(0x2f643c);
        const cMid = new THREE.Color(0x63a64e);
        const cSun = new THREE.Color(0xbce27a);
        const cTmp = new THREE.Color();

        let idx = 0;
        const goldenAngle = Math.PI * (3 - Math.sqrt(5));
        lobes.forEach((l, lIdx) => {
            const count = lobeCardCounts[lIdx]!;
            for (let i = 0; i < count; i++) {
                const frac = (i + 0.5) / count;
                const ny = 1 - frac * 1.56;
                const ringR = Math.sqrt(Math.max(0.01, 1 - ny * ny));
                const theta = i * goldenAngle + seed * 1.9 + lIdx * 2.1;
                const nx = Math.cos(theta) * ringR;
                const nz = Math.sin(theta) * ringR;

                const radialFit = 0.86 + 0.08 * Math.abs(Math.sin(i * 3.1 + seed + lIdx));
                const px = l.x + nx * l.rx * radialFit;
                const py = l.y + ny * l.ry * radialFit;
                const pz = l.z + nz * l.rz * radialFit;

                dummy.position.set(px, py, pz);
                dir.set(nx, ny * 0.85 + 0.35, nz).normalize();
                target.set(px + dir.x, py + dir.y, pz + dir.z);
                dummy.lookAt(target);
                dummy.rotateZ((i * 1.3 + seed) % (Math.PI * 2));

                const cardScale = (0.94 + (i % 3) * 0.08) * (l.rx * 0.82) * cardSizeBoost;
                dummy.scale.set(cardScale, cardScale * 0.94, cardScale);
                dummy.updateMatrix();
                this.instancedLeaves.setMatrixAt(idx, dummy.matrix);

                // Smooth global top-to-bottom canopy gradient: sunlit crown -> shaded underside
                const heightT = Math.max(0, Math.min(1, (py - 2.15) / 2.1));
                const sunT = Math.max(0, Math.min(1, dir.dot(sunDir) * 0.5 + 0.5));
                const shade = Math.max(0, Math.min(1, heightT * 0.72 + sunT * 0.28));
                if (shade < 0.48) cTmp.copy(cShadow).lerp(cMid, shade / 0.48);
                else cTmp.copy(cMid).lerp(cSun, (shade - 0.48) / 0.52);
                this.instancedLeaves.setColorAt(idx, cTmp);
                idx++;
            }
        });
        this.instancedLeaves.instanceMatrix.needsUpdate = true;
        if (this.instancedLeaves.instanceColor) this.instancedLeaves.instanceColor.needsUpdate = true;
        tree.add(this.instancedLeaves);
    }

    public update(elapsedTime: number): void {
        oakWindUniform.uTime.value = elapsedTime;
    }

    public dispose(): void {
        this.instancedLeaves.dispose();
        for (const g of this.uniqueGeos) g.dispose();
    }
}
