import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';
import { applyFogLightClearing } from './MistField';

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

export class ValleyFlora {
    public readonly group = new THREE.Group();
    public readonly variant: ValleyFloraVariant;
    private readonly swayPivot = new THREE.Group();
    private readonly phase: number;
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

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

        // OrchardBlossom (Level 3 Old Schoolyard & Orchard)
        const trunkParts: THREE.BufferGeometry[] = [];
        const baseTrunk = new THREE.CylinderGeometry(0.14, 0.24, 1.55, 7);
        baseTrunk.translate(0, 0.73, 0);
        trunkParts.push(paintVerticalGradient(baseTrunk, 0x45352b, 0x6b5344));
        for (let b = 0; b < 3; b++) {
            const ang = (b / 3) * Math.PI * 2 + 0.3;
            const br = new THREE.CylinderGeometry(0.06, 0.11, 1.15, 6);
            br.translate(0, 0.55, 0);
            br.rotateZ(0.45);
            br.rotateY(ang);
            br.translate(0, 1.32, 0);
            trunkParts.push(paintVerticalGradient(br, 0x523f32, 0x705848));
        }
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

        const crownParts: THREE.BufferGeometry[] = [];
        const offsets: ReadonlyArray<readonly [number, number, number, number]> = [
            [0, 2.55, 0, 0.92],
            [0.68, 2.25, 0.35, 0.74],
            [-0.65, 2.3, 0.28, 0.72],
            [0.12, 2.2, -0.68, 0.76],
            [-0.32, 2.68, -0.25, 0.62],
        ];
        for (const [ox, oy, oz, r] of offsets) {
            const puff = new THREE.DodecahedronGeometry(r, 1);
            puff.scale(1.12, 0.74, 1.08);
            puff.translate(ox, oy, oz);
            crownParts.push(paintVerticalGradient(puff, 0xd9a7b0, 0xfff0f2));
        }
        const crownGeo = mergeGeometryParts(crownParts);
        const crownMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.02,
        });
        applyFogLightClearing(crownMat, 0.45);
        const crownMesh = new THREE.Mesh(crownGeo, crownMat);
        crownMesh.castShadow = true;
        crownMesh.receiveShadow = true;
        this.swayPivot.add(crownMesh);
        this.geos.push(crownGeo);
        this.mats.push(crownMat);
    }

    public update(elapsedTime: number): void {
        const amp = this.variant === 'PaddyReeds' ? 0.045 : this.variant === 'BambooCluster' ? 0.028 : 0.014;
        this.swayPivot.rotation.z = Math.sin(elapsedTime * 1.35 + this.phase) * amp;
        this.swayPivot.rotation.x = Math.cos(elapsedTime * 1.05 + this.phase * 0.7) * (amp * 0.55);
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
