import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export type CrystalSpireVariant = 'Cluster' | 'Arch';

export interface CrystalSpireOptions {
    readonly variant?: CrystalSpireVariant;
    readonly seed?: number;
}

export interface CrystalSpireBuild {
    readonly group: THREE.Group;
    dispose(): void;
}

function seededRand(seed: number): () => number {
    let s = (seed * 9301 + 49297) % 233280;
    if (s <= 0) s += 233280;
    return (): number => {
        s = (s * 9301 + 49297) % 233280;
        return s / 233280;
    };
}

function paintVerticalGradient(
    raw: THREE.BufferGeometry,
    bottomHex: number,
    topHex: number,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();

    const pos = g.getAttribute('position') as THREE.BufferAttribute;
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
    const cTmp = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) - minY) / span;
        cTmp.copy(cBot).lerp(cTop, t);
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }

    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

function pushCrystalShard(
    parts: MergePartSpec[],
    x: number,
    y: number,
    z: number,
    height: number,
    radius: number,
    rx: number,
    ry: number,
    rz: number,
): void {
    const shaftH = height * 0.78;
    const tipH = height * 0.22;
    const midR = radius * 0.74;

    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    const p = new THREE.Vector3(x, y, z);
    const s = new THREE.Vector3(1, 1, 1);
    const m = new THREE.Matrix4().compose(p, q, s);

    // Hexagonal shaft
    const shaftRaw = new THREE.CylinderGeometry(midR, radius, shaftH, 6);
    shaftRaw.translate(0, shaftH * 0.5 - 0.06, 0);
    const shaftGeo = paintVerticalGradient(shaftRaw, 0x7e9eb8, 0xd8f0ff);
    parts.push({ geo: shaftGeo, matrix: m.clone() });

    // Faceted chisel tip (non-zero top radius for r169)
    const tipRaw = new THREE.CylinderGeometry(0.03, midR, tipH, 6);
    tipRaw.translate(0, shaftH + tipH * 0.5 - 0.06, 0);
    const tipGeo = paintVerticalGradient(tipRaw, 0xd8f0ff, 0xf6fcff);
    parts.push({ geo: tipGeo, matrix: m.clone() });
}

export function buildCrystalSpire(options: CrystalSpireOptions = {}): CrystalSpireBuild {
    const variant: CrystalSpireVariant = options.variant ?? 'Cluster';
    const rand = seededRand(options.seed ?? 1);
    const group = new THREE.Group();

    const crystalParts: MergePartSpec[] = [];
    const baseParts: MergePartSpec[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);

    if (variant === 'Cluster') {
        // Stepped salt-crust rock plinth (-0.05m burial)
        const plinthA = paintVerticalGradient(
            new THREE.CylinderGeometry(0.95, 1.25, 0.34, 7),
            0x8ca2b6,
            0xdfe9f2,
        );
        m.makeTranslation(0, 0.12, 0);
        baseParts.push({ geo: plinthA, matrix: m.clone() });

        for (let i = 0; i < 4; i++) {
            const ang = (i * Math.PI) / 2 + rand() * 0.5;
            const rock = paintVerticalGradient(
                new THREE.DodecahedronGeometry(0.32 + rand() * 0.16, 0),
                0x93a9bc,
                0xe6eff6,
            );
            e.set(rand() * 0.4, ang, rand() * 0.4);
            q.setFromEuler(e);
            p.set(Math.cos(ang) * 0.78, 0.12, Math.sin(ang) * 0.78);
            s.set(1.15, 0.62, 1.0);
            m.compose(p, q, s);
            baseParts.push({ geo: rock, matrix: m.clone() });
        }

        // Main towering crystal cluster
        const specs = [
            { x: 0.0, z: 0.0, h: 3.6, r: 0.44, rx: 0.06, rz: -0.08 },
            { x: 0.48, z: 0.24, h: 2.55, r: 0.33, rx: 0.18, rz: -0.26 },
            { x: -0.44, z: -0.22, h: 2.25, r: 0.3, rx: -0.16, rz: 0.24 },
            { x: -0.26, z: 0.48, h: 1.75, r: 0.26, rx: 0.26, rz: 0.15 },
            { x: 0.32, z: -0.46, h: 1.5, r: 0.24, rx: -0.24, rz: -0.18 },
            { x: 0.68, z: -0.14, h: 1.15, r: 0.2, rx: 0.08, rz: -0.38 },
        ];

        for (const sp of specs) {
            pushCrystalShard(
                crystalParts,
                sp.x,
                0.15,
                sp.z,
                sp.h * (0.9 + rand() * 0.2),
                sp.r,
                sp.rx + (rand() - 0.5) * 0.08,
                rand() * Math.PI * 2,
                sp.rz + (rand() - 0.5) * 0.08,
            );
        }
    } else {
        // Natural Crystal Arch framing cliff drop-offs (clear span ~4.4m along X, faces +Z)
        for (const side of [-1, 1] as const) {
            const bx = side * 2.35;

            // Grounded salt-crust pier boulders
            const mound = paintVerticalGradient(
                new THREE.CylinderGeometry(0.95, 1.32, 0.42, 7),
                0x889eb2,
                0xe0ebf3,
            );
            m.makeTranslation(bx, 0.16, 0);
            baseParts.push({ geo: mound, matrix: m.clone() });

            // Primary curved buttress rib (3 stacked angled segments forming the arch)
            pushCrystalShard(crystalParts, bx, 0.12, 0, 2.75, 0.56, 0.04, side * 0.3, side * 0.24);
            pushCrystalShard(
                crystalParts,
                side * 1.75,
                2.25,
                0,
                2.35,
                0.44,
                -0.03,
                side * 0.6,
                side * 0.72,
            );
            // Outer flanking crystal shards
            pushCrystalShard(
                crystalParts,
                side * 2.85,
                0.1,
                0.28,
                1.85,
                0.34,
                0.12,
                rand() * Math.PI,
                -side * 0.22,
            );
            pushCrystalShard(
                crystalParts,
                side * 2.55,
                0.1,
                -0.42,
                1.45,
                0.28,
                -0.16,
                rand() * Math.PI,
                -side * 0.15,
            );
        }

        // Keystone crown shards bridging top of the arch (~4.2m high)
        pushCrystalShard(crystalParts, -0.52, 4.15, 0, 1.55, 0.36, 0.03, 0.4, -1.28);
        pushCrystalShard(crystalParts, 0.52, 4.15, 0, 1.55, 0.36, -0.03, 1.1, 1.28);
        // Upward crown crest
        pushCrystalShard(crystalParts, 0, 4.25, 0, 1.05, 0.26, 0.05, 0.2, 0.04);
    }

    const crystalGeo = mergeGeometryParts(crystalParts);
    for (const part of crystalParts) part.geo.dispose();

    const baseGeo = mergeGeometryParts(baseParts);
    for (const part of baseParts) part.geo.dispose();

    const crystalMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.26,
        metalness: 0.18,
    });
    applyFogLightClearing(crystalMat, 0.45);

    const baseMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.04,
    });
    applyFogLightClearing(baseMat, 0.42);

    const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
    crystalMesh.castShadow = true;
    crystalMesh.receiveShadow = true;

    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;

    group.add(baseMesh, crystalMesh);

    return {
        group,
        dispose(): void {
            crystalGeo.dispose();
            baseGeo.dispose();
            crystalMat.dispose();
            baseMat.dispose();
        },
    };
}