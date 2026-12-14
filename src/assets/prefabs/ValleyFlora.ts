import * as THREE from 'three';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';
import { applyFogLightClearing } from './MistField';

const valleyFloraSeasonalAmount = { value: 0 };
const valleyFloraSeasonalColor = { value: new THREE.Color(0xf6f8fa) };

export function setValleyFloraSeasonalTint(amount: number, hex?: number): void {
    valleyFloraSeasonalAmount.value = amount;
    if (hex !== undefined) valleyFloraSeasonalColor.value.setHex(hex);
}

function applyValleyFloraSnowShader(mat: THREE.MeshStandardMaterial): void {
    mat.customProgramCacheKey = () => 'lowtide_valley_flora_snow_v1';
    mat.onBeforeCompile = (shader) => {
        shader.uniforms.uFloraSnow = valleyFloraSeasonalAmount;
        shader.uniforms.uFloraSnowColor = valleyFloraSeasonalColor;
        shader.vertexShader =
            `varying vec3 vFloraWorldPos;\nvarying vec3 vFloraWorldNormal;\n` +
            shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                vec4 floraWp = modelMatrix * vec4(transformed, 1.0);
                vFloraWorldPos = floraWp.xyz;
                vFloraWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
            );
        shader.fragmentShader =
            `uniform float uFloraSnow;\nuniform vec3 uFloraSnowColor;\nvarying vec3 vFloraWorldPos;\nvarying vec3 vFloraWorldNormal;\n` +
            shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            if (uFloraSnow > 0.004) {
                // Direct surface snow on upward-facing sakura & cypress canopy tops (zero wireframe cracks!)
                float wave = sin(vFloraWorldPos.x * 2.3 + vFloraWorldPos.z * 2.1) * 0.055 + cos(vFloraWorldPos.x * 4.4 - vFloraWorldPos.z * 3.7) * 0.03;
                float capMask = smoothstep(0.50, 0.72, vFloraWorldNormal.y + wave);
                diffuseColor.rgb = mix(diffuseColor.rgb, uFloraSnowColor, clamp(capMask * uFloraSnow * 0.90, 0.0, 0.90));
            }`,
        );
    };
}

export type ValleyFloraVariant = 'PaddyReeds' | 'CedarTree' | 'BambooCluster' | 'OrchardBlossom';

export interface ValleyFloraOptions {
    readonly variant?: ValleyFloraVariant;
    readonly seed?: number;
}

function paintVerticalGradient(
    raw: THREE.BufferGeometry,
    bottomHex: number,
    topHex: number,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    const pos = g.attributes.position as THREE.BufferAttribute;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
    }
    const span = Math.max(0.001, maxY - minY);
    const cBot = new THREE.Color(bottomHex);
    const cTop = new THREE.Color(topHex);
    const tmp = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
        const t = Math.max(0, Math.min(1, (pos.getY(i) - minY) / span));
        tmp.copy(cBot).lerp(cTop, t);
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    return g;
}

function seeded(seed: number): () => number {
    let s = (Math.floor(seed * 9973) || 137) >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0xffffffff;
    };
}

function buildSakuraBranch(
    points: readonly THREE.Vector3[],
    rStart: number,
    rEnd: number,
    tubularSegs: number,
    radialSegs: number,
    bottomHex: number,
    topHex: number,
    seed: number,
): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3([...points]);
    const raw = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
    const pos = raw.attributes.position as THREE.BufferAttribute;
    const stride = radialSegs + 1;
    const cBot = new THREE.Color(bottomHex);
    const cTop = new THREE.Color(topHex);
    const cBand = new THREE.Color(0x7c5d57);
    const tmp = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);

    for (let s = 0; s <= tubularSegs; s++) {
        const t = s / tubularSegs;
        const center = curve.getPointAt(t);
        const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.72));
        for (let r = 0; r <= radialSegs; r++) {
            const idx = s * stride + r;
            const ang = (r / radialSegs) * Math.PI * 2;
            const bump = 1 + 0.065 * Math.sin(t * 11 + ang * 3 + seed);
            const vx = pos.getX(idx) - center.x;
            const vy = pos.getY(idx) - center.y;
            const vz = pos.getZ(idx) - center.z;
            const px = center.x + vx * radius * bump;
            const py = center.y + vy * radius * bump;
            const pz = center.z + vz * radius * bump;
            pos.setXYZ(idx, px, py, pz);

            // Cherry bark gradient with subtle horizontal lenticel warmth
            tmp.copy(cBot).lerp(cTop, t);
            const lenticel = Math.max(0, Math.sin(py * 22 + seed * 3.1) - 0.72) * 0.35;
            if (lenticel > 0) tmp.lerp(cBand, lenticel);
            colors[idx * 3] = tmp.r;
            colors[idx * 3 + 1] = tmp.g;
            colors[idx * 3 + 2] = tmp.b;
        }
    }

    raw.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    raw.computeVertexNormals();
    const nonIndexed = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    return nonIndexed;
}

function buildSakuraBlossomCloud(
    rx: number,
    ry: number,
    rz: number,
    seed: number,
    tintShift: number,
): THREE.BufferGeometry {
    const raw = new THREE.IcosahedronGeometry(1, 2);
    const geo = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const cShadow = new THREE.Color(0xa65a73);
    const cMid = new THREE.Color(0xef9fb6);
    const cSun = new THREE.Color(0xfff0f5);
    const cTint = tintShift >= 0 ? new THREE.Color(0xfff6f9) : new THREE.Color(0xd97392);
    const cTmp = new THREE.Color();
    const sunDir = new THREE.Vector3(0.45, 0.85, 0.35).normalize();
    const nrm = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
        const nx = pos.getX(i);
        const ny = pos.getY(i);
        const nz = pos.getZ(i);
        const ang = Math.atan2(nz, nx);
        const horiz = Math.hypot(nx, nz);

        // Multi-frequency scalloped petal-cluster silhouette with soft drooping sakura rim
        const ruffle =
            1 +
            0.14 * Math.sin(ang * 5 + seed) +
            0.09 * Math.cos(ang * 8 - seed * 1.3 + ny * 2.5) +
            0.05 * Math.sin(ang * 13 + ny * 3.8 + seed * 0.7);
        const yShape = ny < 0 ? ny * 0.46 : Math.pow(ny, 0.84);
        const rimDroop = Math.max(0, horiz - 0.62) * 0.14;

        pos.setXYZ(
            i,
            nx * rx * ruffle,
            yShape * ry * (0.9 + 0.16 * ruffle) - rimDroop * ry,
            nz * rz * ruffle,
        );

        nrm.set(nx * 0.72, ny * 0.95 + 0.22, nz * 0.72).normalize();
        const sunDot = Math.max(0, Math.min(1, nrm.dot(sunDir) * 0.5 + 0.5));
        const topness = Math.max(0, Math.min(1, (ny + 0.62) / 1.52));
        if (topness < 0.44) {
            cTmp.copy(cShadow).lerp(cMid, topness / 0.44);
        } else {
            cTmp.copy(cMid).lerp(cSun, (topness - 0.44) / 0.56);
        }
        if (Math.abs(tintShift) > 0.001) {
            cTmp.lerp(cTint, Math.abs(tintShift));
        }
        cTmp.multiplyScalar(0.88 + 0.18 * sunDot);
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
}

function buildSakuraPetalGeo(): THREE.BufferGeometry {
    // Gently cupped diamond petal (2 triangles) that catches sunlight while tumbling
    const geo = new THREE.BufferGeometry();
    const verts = new Float32Array([
        0, 0, -0.055,
        0.042, 0.008, 0.005,
        0, -0.004, 0.055,

        0, 0, -0.055,
        0, -0.004, 0.055,
        -0.042, 0.008, 0.005,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
}

const SAKURA_PETAL_COUNT = 14;
const SAKURA_PETAL_DUMMY = new THREE.Object3D();

export class ValleyFlora {
    public readonly group = new THREE.Group();
    public readonly variant: ValleyFloraVariant;
    private readonly swayPivot = new THREE.Group();
    private readonly phase: number;
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];
    private petalMesh: THREE.InstancedMesh | null = null;
    private petalParams: Float32Array | null = null;

    constructor(options: ValleyFloraOptions = {}) {
        this.variant = options.variant ?? 'PaddyReeds';
        const rng = seeded(options.seed ?? 42);
        this.phase = rng() * Math.PI * 2;
        this.group.add(this.swayPivot);

        if (this.variant === 'PaddyReeds') {
            const parts: THREE.BufferGeometry[] = [];
            const count = 16;
            for (let i = 0; i < count; i++) {
                const ang = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.45;
                const dist = 0.04 + rng() * 0.34;
                const h = 0.55 + rng() * 0.55;
                const g = new THREE.CylinderGeometry(0.01, 0.026, h, 4);
                g.translate(0, h * 0.5 - 0.04, 0);
                g.rotateZ((rng() - 0.5) * 0.36);
                g.rotateX((rng() - 0.5) * 0.36);
                g.translate(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
                parts.push(paintVerticalGradient(g, 0x354a32, 0x8fb062));
            }
            const merged = mergeGeometryParts(parts);
            const mat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.86,
                metalness: 0.02,
            });
            applyFogLightClearing(mat, 0.42);
            const mesh = new THREE.Mesh(merged, mat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            this.swayPivot.add(mesh);
            this.geos.push(merged);
            this.mats.push(mat);
            return;
        }

        if (this.variant === 'CedarTree') {
            // Gnarled cedar trunk with flared root buttress
            const trunkH = 4.1 + rng() * 0.8;
            const trunkParts: THREE.BufferGeometry[] = [];
            const mainTrunk = new THREE.CylinderGeometry(0.09, 0.22, trunkH, 7);
            mainTrunk.translate(0, trunkH * 0.5 - 0.06, 0);
            trunkParts.push(paintVerticalGradient(mainTrunk, 0x36271c, 0x654c3b));
            for (let r = 0; r < 4; r++) {
                const ra = (r / 4) * Math.PI * 2 + rng() * 0.4;
                const root = new THREE.CylinderGeometry(0.04, 0.11, 0.52, 5);
                root.rotateZ(0.55);
                root.rotateY(ra);
                root.translate(Math.cos(ra) * 0.15, 0.16, Math.sin(ra) * 0.15);
                trunkParts.push(paintVerticalGradient(root, 0x2f2319, 0x523e30));
            }
            const trunkGeo = mergeGeometryParts(trunkParts);
            const trunkMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.9,
                metalness: 0.02,
            });
            applyFogLightClearing(trunkMat, 0.4);
            const trunk = new THREE.Mesh(trunkGeo, trunkMat);
            trunk.castShadow = true;
            trunk.receiveShadow = true;
            this.group.add(trunk);
            this.geos.push(trunkGeo);
            this.mats.push(trunkMat);

            // Asymmetric layered cedar foliage boughs (organic flattened clusters, not traffic cones)
            const canopyParts: THREE.BufferGeometry[] = [];
            const tiers = 5;
            for (let i = 0; i < tiers; i++) {
                const t = i / (tiers - 1);
                const tierY = 1.45 + i * 0.68;
                const tierSpread = THREE.MathUtils.lerp(0.88, 0.22, t);
                const boughs = i === tiers - 1 ? 3 : 5;
                for (let b = 0; b < boughs; b++) {
                    const ang = (b / boughs) * Math.PI * 2 + i * 0.72 + (rng() - 0.5) * 0.28;
                    const rad = THREE.MathUtils.lerp(0.62, 0.28, t) * (0.88 + rng() * 0.24);
                    const puff = new THREE.DodecahedronGeometry(rad, 1);
                    puff.scale(1.25, 0.44, 1.05);
                    puff.rotateY(ang);
                    puff.rotateZ(-0.14);
                    puff.translate(
                        Math.cos(ang) * tierSpread,
                        tierY + (rng() - 0.5) * 0.14,
                        Math.sin(ang) * tierSpread,
                    );
                    canopyParts.push(paintVerticalGradient(puff, 0x203a2d, 0x4f7854));
                }
            }
            // Soft crown tip
            const crown = new THREE.DodecahedronGeometry(0.32, 1);
            crown.scale(0.85, 1.15, 0.85);
            crown.translate(0, 1.45 + tiers * 0.65, 0);
            canopyParts.push(paintVerticalGradient(crown, 0x2c4e3b, 0x5d8760));

            const canopyGeo = mergeGeometryParts(canopyParts);
            const canopyMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.88,
                metalness: 0.02,
            });
            applyValleyFloraSnowShader(canopyMat);
            applyFogLightClearing(canopyMat, 0.42);
            const canopy = new THREE.Mesh(canopyGeo, canopyMat);
            canopy.castShadow = true;
            canopy.receiveShadow = true;
            this.swayPivot.add(canopy);
            this.geos.push(canopyGeo);
            this.mats.push(canopyMat);
            return;
        }

        if (this.variant === 'BambooCluster') {
            const stalkParts: THREE.BufferGeometry[] = [];
            const leafParts: THREE.BufferGeometry[] = [];
            const stalks = 7;
            for (let i = 0; i < stalks; i++) {
                const ang = (i / stalks) * Math.PI * 2 + rng() * 0.35;
                const dist = 0.08 + rng() * 0.36;
                const h = 3.1 + rng() * 1.5;
                const leanX = (rng() - 0.5) * 0.14;
                const leanZ = (rng() - 0.5) * 0.14;
                const baseX = Math.cos(ang) * dist;
                const baseZ = Math.sin(ang) * dist;

                // Segmented bamboo culm with visible pale node rings
                const segCount = 5;
                const segH = h / segCount;
                for (let s = 0; s < segCount; s++) {
                    const t0 = s / segCount;
                    const rBot = THREE.MathUtils.lerp(0.052, 0.026, t0);
                    const rTop = THREE.MathUtils.lerp(0.052, 0.026, (s + 1) / segCount);
                    const cy = s * segH + segH * 0.5 - 0.04;
                    const seg = new THREE.CylinderGeometry(rTop, rBot, segH * 0.96, 6);
                    seg.translate(0, cy, 0);
                    seg.rotateX(leanX);
                    seg.rotateZ(leanZ);
                    seg.translate(baseX, 0, baseZ);
                    stalkParts.push(paintVerticalGradient(seg, 0x3f6b35, 0x7cb05e));

                    if (s > 0) {
                        const ring = new THREE.TorusGeometry(rBot * 1.12, 0.011, 4, 7);
                        ring.rotateX(Math.PI / 2);
                        ring.translate(0, s * segH - 0.04, 0);
                        ring.rotateX(leanX);
                        ring.rotateZ(leanZ);
                        ring.translate(baseX, 0, baseZ);
                        stalkParts.push(paintVerticalGradient(ring, 0x9cc478, 0xb5d694));
                    }
                }

                // Delicate angled leaf fans along the upper third (flat tapered leaf sprays, not blobs)
                const tipX = baseX - Math.sin(leanZ) * h * 0.82;
                const tipZ = baseZ + Math.sin(leanX) * h * 0.82;
                for (let f = 0; f < 4; f++) {
                    const fy = h * (0.62 + f * 0.11);
                    const fAng = ang + f * 1.45 + (rng() - 0.5) * 0.4;
                    for (const bladeOff of [-0.32, 0, 0.32]) {
                        const blade = new THREE.BoxGeometry(0.075, 0.012, 0.44);
                        blade.translate(0, 0, 0.22);
                        blade.rotateX(0.32 + rng() * 0.18);
                        blade.rotateY(fAng + bladeOff);
                        blade.translate(tipX, fy, tipZ);
                        leafParts.push(paintVerticalGradient(blade, 0x3b6935, 0x86bc64));
                    }
                }
            }
            const stalkGeo = mergeGeometryParts(stalkParts);
            const leafGeo = mergeGeometryParts(leafParts);
            const stalkMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.72,
                metalness: 0.04,
            });
            const leafMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.84,
                metalness: 0.02,
            });
            applyValleyFloraSnowShader(leafMat);
            applyFogLightClearing(stalkMat, 0.42);
            applyFogLightClearing(leafMat, 0.42);
            const stalkMesh = new THREE.Mesh(stalkGeo, stalkMat);
            const leafMesh = new THREE.Mesh(leafGeo, leafMat);
            stalkMesh.castShadow = true;
            leafMesh.castShadow = true;
            this.swayPivot.add(stalkMesh, leafMesh);
            this.geos.push(stalkGeo, leafGeo);
            this.mats.push(stalkMat, leafMat);
            return;
        }

        // OrchardBlossom — Sculptural Japanese Sakura Tree (Level 3 Old Schoolyard & Orchard)
        const seedVal = options.seed ?? 42;
        const leanX = (rng() - 0.5) * 0.34;
        const leanZ = (rng() - 0.5) * 0.34;
        const forkY = 1.46;

        // 1. Gnarled mahogany-bark sakura trunk, flared roots, sweeping primary boughs & twigs (1 draw call)
        const trunkParts: MergePartSpec[] = [];
        const trunkPts = [
            new THREE.Vector3(0, -0.14, 0),
            new THREE.Vector3(leanX * 0.35, 0.52, leanZ * 0.35),
            new THREE.Vector3(leanX * 0.85, 1.08, leanZ * 0.72),
            new THREE.Vector3(leanX, forkY + 0.14, leanZ),
        ];
        trunkParts.push({
            geo: buildSakuraBranch(trunkPts, 0.24, 0.125, 12, 8, 0x352524, 0x563d39, seedVal),
        });

        // Flared surface roots gripping sloped ground
        for (let r = 0; r < 5; r++) {
            const ra = (r / 5) * Math.PI * 2 + seedVal * 0.45 + (rng() - 0.5) * 0.28;
            const reach = 0.44 + rng() * 0.18;
            const rootPts = [
                new THREE.Vector3(Math.cos(ra) * 0.11, 0.26, Math.sin(ra) * 0.11),
                new THREE.Vector3(Math.cos(ra) * (reach * 0.58), 0.05, Math.sin(ra) * (reach * 0.58)),
                new THREE.Vector3(Math.cos(ra) * reach, -0.16, Math.sin(ra) * reach),
            ];
            trunkParts.push({
                geo: buildSakuraBranch(rootPts, 0.082, 0.028, 6, 5, 0x2e201f, 0x4c3633, seedVal + r * 1.7),
            });
        }

        // Pivot canopy sway from the crown fork so foliage sways gently without detaching from boughs
        const pivotX = leanX * 0.9;
        const pivotY = forkY;
        const pivotZ = leanZ * 0.9;
        this.swayPivot.position.set(pivotX, pivotY, pivotZ);

        const crownParts: MergePartSpec[] = [];
        const unitScale = new THREE.Vector3(1, 1, 1);

        // Five sweeping asymmetric sakura boughs + secondary twigs + layered blossom clouds
        const boughSpecs: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
            // [angleOffset, reach, tipY, rx, ry, tintShift]
            [0.0, 1.38, 2.26, 0.96, 0.44, 0.04],
            [1.26, 1.24, 2.52, 0.9, 0.42, -0.05],
            [2.54, 1.34, 2.18, 0.94, 0.43, 0.06],
            [3.82, 1.18, 2.6, 0.86, 0.41, -0.04],
            [5.06, 1.28, 2.38, 0.88, 0.42, 0.02],
        ];

        boughSpecs.forEach(([angOff, reach, tipY, rx, ry, tintShift], i) => {
            const ang = angOff + seedVal * 0.55 + (rng() - 0.5) * 0.24;
            const bReach = reach * (0.9 + rng() * 0.2);
            const bTipY = tipY + (rng() - 0.5) * 0.16;
            const midR = bReach * 0.56;
            const startY = forkY - 0.08 + (i % 2) * 0.12;
            const midX = leanX + Math.cos(ang) * midR;
            const midZ = leanZ + Math.sin(ang) * midR;
            const midY = startY + (bTipY - startY) * 0.62 + 0.12;
            const tipX = leanX + Math.cos(ang) * bReach;
            const tipZ = leanZ + Math.sin(ang) * bReach;

            // Primary curved bough
            const boughPts = [
                new THREE.Vector3(leanX * 0.92, startY, leanZ * 0.92),
                new THREE.Vector3(midX, midY, midZ),
                new THREE.Vector3(tipX, bTipY - 0.08, tipZ),
            ];
            trunkParts.push({
                geo: buildSakuraBranch(boughPts, 0.092, 0.032, 8, 6, 0x473330, 0x674b46, seedVal + i * 2.1),
            });

            // Secondary outward twig supporting a cascading satellite blossom cluster
            const twigAng = ang + (i % 2 === 0 ? 0.46 : -0.46);
            const twigX = midX + Math.cos(twigAng) * (bReach * 0.52);
            const twigZ = midZ + Math.sin(twigAng) * (bReach * 0.52);
            const twigY = bTipY - 0.18 + (i % 3) * 0.09;
            const twigPts = [
                new THREE.Vector3(midX, midY, midZ),
                new THREE.Vector3((midX + twigX) * 0.5, midY + 0.14, (midZ + twigZ) * 0.5),
                new THREE.Vector3(twigX, twigY, twigZ),
            ];
            trunkParts.push({
                geo: buildSakuraBranch(twigPts, 0.048, 0.018, 6, 5, 0x523b38, 0x6f534d, seedVal + i * 3.3),
            });

            // Primary bough sakura cloud (relative to swayPivot)
            const rotX = Math.sin(ang) * 0.08;
            const rotZ = -Math.cos(ang) * 0.08;
            const mainMat = new THREE.Matrix4().compose(
                new THREE.Vector3(tipX - pivotX, bTipY + 0.08 - pivotY, tipZ - pivotZ),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, ang, rotZ)),
                unitScale,
            );
            crownParts.push({
                geo: buildSakuraBlossomCloud(rx, ry, rx * 0.88, seedVal + i * 2.7, tintShift),
                matrix: mainMat,
            });

            // Cascading satellite puff along the secondary twig
            const satMat = new THREE.Matrix4().compose(
                new THREE.Vector3(twigX - pivotX, twigY + 0.06 - pivotY, twigZ - pivotZ),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX * 0.7, twigAng, rotZ * 0.7)),
                unitScale,
            );
            crownParts.push({
                geo: buildSakuraBlossomCloud(
                    rx * 0.68,
                    ry * 0.74,
                    rx * 0.64,
                    seedVal + i * 4.1 + 1.3,
                    -tintShift * 1.1,
                ),
                matrix: satMat,
            });

            // Soft rose-pink blossom-cluster accent tucked along outer canopy rim
            const budAng = ang + (rng() - 0.5) * 0.5;
            const budMat = new THREE.Matrix4().compose(
                new THREE.Vector3(
                    tipX + Math.cos(budAng) * rx * 0.48 - pivotX,
                    bTipY - 0.08 - pivotY,
                    tipZ + Math.sin(budAng) * rx * 0.48 - pivotZ,
                ),
                new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, budAng, -0.08)),
                unitScale,
            );
            crownParts.push({
                geo: buildSakuraBlossomCloud(0.32, 0.22, 0.3, seedVal + i * 5.9, -0.14),
                matrix: budMat,
            });
        });

        // Two sunlit upper crown puffs forming a soft domed sakura crest
        crownParts.push(
            {
                geo: buildSakuraBlossomCloud(1.06, 0.52, 0.98, seedVal + 14.2, 0.08),
                matrix: new THREE.Matrix4().makeTranslation(leanX - pivotX, 2.86 - pivotY, leanZ - pivotZ),
            },
            {
                geo: buildSakuraBlossomCloud(0.72, 0.38, 0.68, seedVal + 21.7, 0.12),
                matrix: new THREE.Matrix4().makeTranslation(
                    leanX + 0.28 - pivotX,
                    3.08 - pivotY,
                    leanZ - 0.22 - pivotZ,
                ),
            },
        );

        const trunkGeo = mergeGeometryParts(trunkParts);
        const trunkMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
            metalness: 0.02,
        });
        applyFogLightClearing(trunkMat, 0.4);
        const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
        trunkMesh.castShadow = true;
        trunkMesh.receiveShadow = true;
        this.group.add(trunkMesh);
        this.geos.push(trunkGeo);
        this.mats.push(trunkMat);

        const crownGeo = mergeGeometryParts(crownParts);
        const crownMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.82,
            metalness: 0.01,
        });
        applyValleyFloraSnowShader(crownMat);
        applyFogLightClearing(crownMat, 0.46);
        const crownMesh = new THREE.Mesh(crownGeo, crownMat);
        crownMesh.castShadow = true;
        crownMesh.receiveShadow = true;
        this.swayPivot.add(crownMesh);
        this.geos.push(crownGeo);
        this.mats.push(crownMat);

        // 2. Gently drifting sakura petals (pre-allocated InstancedMesh, always visible = true)
        const petalGeo = buildSakuraPetalGeo();
        const petalMat = new THREE.MeshStandardMaterial({
            color: 0xffd2e0,
            roughness: 0.72,
            metalness: 0.0,
            side: THREE.DoubleSide,
        });
        applyFogLightClearing(petalMat, 0.52);
        const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, SAKURA_PETAL_COUNT);
        petalMesh.visible = true;
        petalMesh.frustumCulled = false;

        // Per-petal params: [baseAngle, radius, fallSpeed, phaseOffset, tumbleSpeed, scale]
        const petalParams = new Float32Array(SAKURA_PETAL_COUNT * 6);
        for (let i = 0; i < SAKURA_PETAL_COUNT; i++) {
            const off = i * 6;
            petalParams[off] = (i / SAKURA_PETAL_COUNT) * Math.PI * 2 + rng() * 0.6;
            petalParams[off + 1] = 0.55 + rng() * 1.25;
            petalParams[off + 2] = 0.14 + rng() * 0.09;
            petalParams[off + 3] = rng();
            petalParams[off + 4] = 1.6 + rng() * 1.8;
            petalParams[off + 5] = 0.85 + rng() * 0.55;
        }
        this.petalMesh = petalMesh;
        this.petalParams = petalParams;
        this.group.add(petalMesh);
        this.geos.push(petalGeo);
        this.mats.push(petalMat);
        this.updateSakuraPetals(0);
    }

    private updateSakuraPetals(elapsedTime: number): void {
        if (!this.petalMesh || !this.petalParams) return;
        const params = this.petalParams;
        const d = SAKURA_PETAL_DUMMY;
        for (let i = 0; i < SAKURA_PETAL_COUNT; i++) {
            const off = i * 6;
            const baseAng = params[off]!;
            const radius = params[off + 1]!;
            const speed = params[off + 2]!;
            const phase = params[off + 3]!;
            const tumble = params[off + 4]!;
            const baseScale = params[off + 5]!;

            const progress = (elapsedTime * speed + phase) % 1;
            const y = THREE.MathUtils.lerp(2.65, 0.12, progress);
            const swirl = baseAng + elapsedTime * 0.35 + Math.sin(elapsedTime * 1.1 + phase * 6.28) * 0.45;
            const r = radius + Math.sin(progress * Math.PI) * 0.38;
            const px = Math.cos(swirl) * r + progress * 0.45;
            const pz = Math.sin(swirl) * r + Math.sin(elapsedTime * 0.8 + i) * 0.14;

            // Smooth fade-in at canopy release and fade-out near ground via scale
            const fade = Math.min(1, progress * 6.5) * Math.min(1, (1 - progress) * 5.0);
            const sc = baseScale * fade;
            d.position.set(px, y, pz);
            d.rotation.set(
                elapsedTime * tumble + i,
                swirl + elapsedTime * 0.9,
                Math.sin(elapsedTime * tumble * 0.8 + i) * 1.2,
            );
            d.scale.setScalar(sc);
            d.updateMatrix();
            this.petalMesh.setMatrixAt(i, d.matrix);
        }
        this.petalMesh.instanceMatrix.needsUpdate = true;
    }

    public update(elapsedTime: number): void {
        const amp = this.variant === 'PaddyReeds' ? 0.045 : this.variant === 'BambooCluster' ? 0.028 : 0.013;
        this.swayPivot.rotation.z = Math.sin(elapsedTime * 1.35 + this.phase) * amp;
        this.swayPivot.rotation.x = Math.cos(elapsedTime * 1.05 + this.phase * 0.7) * (amp * 0.55);
        if (this.petalMesh) {
            this.updateSakuraPetals(elapsedTime);
        }
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
