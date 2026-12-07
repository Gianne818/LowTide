import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';

export type ValleyIslandVariant = 'ridge' | 'terraced' | 'watchtowerRidge';

export interface PlaceholderValleyIslandOptions {
    variant?: ValleyIslandVariant;
    width?: number;
    height?: number;
    seed?: number;
}

function seededRand(seed: number): () => number {
    let s = seed | 0;
    return () => {
        s = (s * 1664525 + 1013904223) | 0;
        return ((s >>> 0) % 10000) / 10000;
    };
}

function bakeStrataPart(
    raw: THREE.BufferGeometry,
    colorBase: number,
    colorMid: number,
    colorCrown: number,
    yMin: number,
    yMax: number,
    matrix?: THREE.Matrix4,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (matrix) g.applyMatrix4(matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();

    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(colorBase);
    const cMid = new THREE.Color(colorMid);
    const cCrown = new THREE.Color(colorCrown);
    const cTmp = new THREE.Color();
    const span = Math.max(0.001, yMax - yMin);

    for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getY(i) - yMin) / span, 0, 1);
        if (t < 0.5) {
            cTmp.copy(cBase).lerp(cMid, t * 2);
        } else {
            cTmp.copy(cMid).lerp(cCrown, (t - 0.5) * 2);
        }
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

function makeMatrix(
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    return new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        q,
        new THREE.Vector3(sx, sy, sz),
    );
}

export class PlaceholderValleyIsland {
    public readonly group = new THREE.Group();
    public readonly variant: ValleyIslandVariant;

    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    public constructor(options: PlaceholderValleyIslandOptions = {}) {
        this.variant = options.variant ?? 'terraced';
        const rand = seededRand(options.seed ?? 707);
        const width = THREE.MathUtils.clamp(
            options.width ?? 22 + rand() * 12,
            18,
            34,
        );
        const height = THREE.MathUtils.clamp(
            options.height ?? 7 + rand() * 7,
            6,
            14,
        );
        this.group.name = `PlaceholderValleyIsland_${this.variant}`;

        const parts: THREE.BufferGeometry[] = [];
        const baseHex = 0x4a554c;
        const midHex = 0x5b685c;
        const crownHex = 0x6c7a6b;

        // Stepped terraced hillside foundation (-1.5 m skirt below water)
        const tiers = this.variant === 'terraced' ? 4 : 3;
        for (let i = 0; i < tiers; i++) {
            const t = i / tiers;
            const tierH = (height * 0.52) / tiers + 0.8;
            const rBottom = width * 0.5 * (1 - t * 0.24);
            const rTop = rBottom * 0.86;
            const yCenter = -1.5 + t * (height * 0.44) + tierH * 0.5;
            parts.push(
                bakeStrataPart(
                    new THREE.CylinderGeometry(rTop, rBottom, tierH, 8),
                    baseHex,
                    midHex,
                    crownHex,
                    -1.5,
                    height,
                    makeMatrix(
                        (rand() - 0.5) * width * 0.08,
                        yCenter,
                        (rand() - 0.5) * width * 0.06,
                        0,
                        i * 0.35,
                        0,
                        1,
                        1,
                        0.58,
                    ),
                ),
            );
        }

        // Main hillside ridge peaks (non-zero radiusTop per r169 rule)
        const peakCount = this.variant === 'ridge' ? 3 : 2;
        for (let p = 0; p < peakCount; p++) {
            const offsetFrac = peakCount === 2 ? (p === 0 ? -0.18 : 0.2) : (p - 1) * 0.26;
            const peakH = height * (p === 0 ? 0.96 : 0.72 + rand() * 0.18);
            const rBase = width * (0.28 + rand() * 0.08);
            parts.push(
                bakeStrataPart(
                    new THREE.CylinderGeometry(rBase * 0.14, rBase, peakH, 7),
                    baseHex,
                    midHex,
                    crownHex,
                    -1.0,
                    height,
                    makeMatrix(
                        offsetFrac * width,
                        peakH * 0.45,
                        (rand() - 0.5) * 2.2,
                        0,
                        rand() * Math.PI,
                        0,
                        1,
                        1,
                        0.65,
                    ),
                ),
            );
        }

        // Optional distant ridge-line Watchtower silhouette for directional look-ahead
        if (this.variant === 'watchtowerRidge') {
            const towerY = height * 0.88;
            const towerX = -0.18 * width;
            parts.push(
                bakeStrataPart(
                    new THREE.BoxGeometry(0.95, 2.2, 0.95),
                    0x4d594e,
                    0x586659,
                    0x637062,
                    towerY,
                    towerY + 2.2,
                    makeMatrix(towerX, towerY + 1.0, 0),
                ),
                bakeStrataPart(
                    new THREE.CylinderGeometry(0.12, 1.05, 0.85, 4),
                    0x434f45,
                    0x536054,
                    0x637062,
                    towerY + 2.0,
                    towerY + 2.9,
                    makeMatrix(towerX, towerY + 2.42, 0, 0, Math.PI / 4, 0),
                ),
            );
        }

        // Single merged draw call
        const geo = mergeGeometryParts(parts);
        for (const p of parts) p.dispose();
        const mat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.92,
            metalness: 0.02,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.ownedGeometries.push(geo);
        this.ownedMaterials.push(mat);
    }

    public dispose(): void {
        for (const g of this.ownedGeometries) g.dispose();
        for (const m of this.ownedMaterials) m.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}