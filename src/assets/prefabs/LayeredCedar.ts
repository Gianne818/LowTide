import * as THREE from 'three';
import { getSharedWillowTextures } from '../textures/foliageTextures';

export type LayeredCedarVariant = 'Tall' | 'Medium' | 'Young';

export interface LayeredCedarOptions {
    readonly variant?: LayeredCedarVariant;
    readonly seed?: number;
}

interface TierPivot {
    readonly pivot: THREE.Group;
    readonly phase: number;
    readonly amp: number;
}

/**
 * Builds a clean indexed ruffled cedar/cypress foliage skirt (open-bottom bell cone)
 * with zero cap tearing, smooth welded normals, and sunlit-top to deep-pine underside shading.
 */
function buildCedarTierGeometry(
    bottomRadius: number,
    height: number,
    lobes: number,
    tierFrac: number,
    seed: number,
): THREE.BufferGeometry {
    const uSegs = 28;
    const vSegs = 6;
    const positions: number[] = [];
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
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

export class LayeredCedar {
    public readonly group = new THREE.Group();
    private readonly tiers: TierPivot[] = [];
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(options: LayeredCedarOptions = {}) {
        const variant = options.variant ?? 'Tall';
        const seed = options.seed ?? 1.0;

        const tierCount = variant === 'Tall' ? 5 : variant === 'Young' ? 3 : 4;
        const totalHeight = variant === 'Tall' ? 5.2 : variant === 'Young' ? 3.05 : 4.15;
        const baseRadius = variant === 'Tall' ? 1.48 : variant === 'Young' ? 1.02 : 1.28;

        const barkTex = getSharedWillowTextures().bark;
        const trunkMat = new THREE.MeshStandardMaterial({
            map: barkTex,
            color: 0xb89c82,
            roughness: 0.9,
            metalness: 0.02,
        });
        const foliageMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.0,
            side: THREE.DoubleSide,
        });
        this.mats.push(trunkMat, foliageMat);

        // 1. Straight slender cedar trunk with flared ground roots
        const trunkH = totalHeight * 0.74;
        const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, trunkH, 9);
        trunkGeo.translate(0, trunkH * 0.5 - 0.1, 0);
        this.geos.push(trunkGeo);
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        this.group.add(trunk);

        const rootGeo = new THREE.ConeGeometry(0.11, 0.42, 6);
        rootGeo.rotateZ(Math.PI * 0.38);
        this.geos.push(rootGeo);
        for (let r = 0; r < 4; r++) {
            const ang = (r / 4) * Math.PI * 2 + seed * 0.8;
            const root = new THREE.Mesh(rootGeo, trunkMat);
            root.position.set(Math.cos(ang) * 0.22, 0.05, Math.sin(ang) * 0.22);
            root.rotation.y = -ang;
            root.castShadow = true;
            this.group.add(root);
        }

        // 2. Stacked scalloped conical foliage skirts
        const startY = totalHeight * 0.22;
        const spanY = totalHeight - startY;
        for (let i = 0; i < tierCount; i++) {
            const frac = i / Math.max(1, tierCount - 1);
            const y = startY + frac * spanY * 0.78;
            const r = THREE.MathUtils.lerp(baseRadius, baseRadius * 0.36, Math.pow(frac, 0.85));
            const h = THREE.MathUtils.lerp(spanY * 0.42, spanY * 0.32, frac);
            const lobes = 7 - Math.floor(frac * 2);

            const pivot = new THREE.Group();
            pivot.position.set(0, y, 0);
            pivot.rotation.y = seed + i * 1.15;
            this.group.add(pivot);

            const tierGeo = buildCedarTierGeometry(r, h, lobes, frac, seed + i * 2.3);
            this.geos.push(tierGeo);
            const tierMesh = new THREE.Mesh(tierGeo, foliageMat);
            tierMesh.castShadow = true;
            tierMesh.receiveShadow = true;
            pivot.add(tierMesh);

            this.tiers.push({
                pivot,
                phase: seed * 1.3 + i * 0.7,
                amp: 0.014 + frac * 0.026,
            });
        }
    }

    public update(elapsedTime: number): void {
        for (let i = 0; i < this.tiers.length; i++) {
            const t = this.tiers[i]!;
            t.pivot.rotation.z = Math.sin(elapsedTime * 1.4 + t.phase) * t.amp;
            t.pivot.rotation.x = Math.cos(elapsedTime * 1.1 + t.phase) * t.amp * 0.7;
        }
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
