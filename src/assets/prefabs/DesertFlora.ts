import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export type DesertFloraVariant = 'Saguaro' | 'PricklyPear' | 'Agave' | 'DryScrub';

export interface DesertFloraOptions {
    readonly variant?: DesertFloraVariant;
    readonly seed?: number;
}

export interface DesertFloraBuild {
    readonly group: THREE.Group;
    update?(dt: number, elapsedTime: number): void;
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

export function buildDesertFlora(options: DesertFloraOptions = {}): DesertFloraBuild {
    const variant: DesertFloraVariant = options.variant ?? 'Saguaro';
    const seed = options.seed ?? 1;
    const rand = seededRand(seed);

    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);

    if (variant === 'Saguaro') {
        const cactusParts: MergePartSpec[] = [];
        const budParts: MergePartSpec[] = [];

        const trunkH = 2.0 + rand() * 0.65;
        const trunkR = 0.21;

        // Main chunky trunk (-0.06m burial)
        const trunk = paintVerticalGradient(
            new THREE.CylinderGeometry(trunkR * 0.92, trunkR * 1.05, trunkH, 8),
            0x446252,
            0x86ab8e,
        );
        m.makeTranslation(0, trunkH * 0.5 - 0.06, 0);
        cactusParts.push({ geo: trunk, matrix: m.clone() });

        // Rounded crown dome
        const dome = paintVerticalGradient(
            new THREE.SphereGeometry(trunkR * 0.92, 8, 6),
            0x799f82,
            0x9bc0a2,
        );
        m.makeTranslation(0, trunkH - 0.06, 0);
        cactusParts.push({ geo: dome, matrix: m.clone() });

        // Tiny warm desert cream blossom bud on apex
        const topBud = paintVerticalGradient(
            new THREE.OctahedronGeometry(0.065, 0),
            0xe0a26b,
            0xfff2cc,
        );
        m.makeTranslation(0, trunkH + 0.14, 0);
        budParts.push({ geo: topBud, matrix: m.clone() });

        // 2 asymmetric upturned arms
        const armSpecs = [
            { side: 1, y: trunkH * 0.44, out: 0.46, up: 0.72, yaw: 0.2 },
            { side: -1, y: trunkH * 0.56, out: 0.42, up: 0.58, yaw: -0.35 },
        ];

        for (const arm of armSpecs) {
            const armR = 0.145;
            const elbowX = arm.side * arm.out * Math.cos(arm.yaw);
            const elbowZ = arm.side * arm.out * Math.sin(arm.yaw);

            // Horizontal elbow joint
            const horiz = paintVerticalGradient(
                new THREE.CylinderGeometry(armR, armR * 0.95, arm.out, 7),
                0x547563,
                0x7fa387,
            );
            e.set(0, -arm.yaw, Math.PI / 2);
            q.setFromEuler(e);
            p.set(elbowX * 0.5, arm.y, elbowZ * 0.5);
            m.compose(p, q, s);
            cactusParts.push({ geo: horiz, matrix: m.clone() });

            // Elbow cap sphere
            const joint = paintVerticalGradient(
                new THREE.SphereGeometry(armR, 7, 6),
                0x5a7c69,
                0x82a78a,
            );
            m.makeTranslation(elbowX, arm.y, elbowZ);
            cactusParts.push({ geo: joint, matrix: m.clone() });

            // Vertical forearm
            const vert = paintVerticalGradient(
                new THREE.CylinderGeometry(armR * 0.9, armR, arm.up, 7),
                0x60836e,
                0x93b799,
            );
            m.makeTranslation(elbowX, arm.y + arm.up * 0.5, elbowZ);
            cactusParts.push({ geo: vert, matrix: m.clone() });

            // Rounded forearm tip
            const tip = paintVerticalGradient(
                new THREE.SphereGeometry(armR * 0.9, 7, 6),
                0x85a98c,
                0xa2c7a8,
            );
            m.makeTranslation(elbowX, arm.y + arm.up, elbowZ);
            cactusParts.push({ geo: tip, matrix: m.clone() });
        }

        const cactusGeo = mergeGeometryParts(cactusParts);
        const cactusMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.04,
        });
        applyFogLightClearing(cactusMat, 0.42);
        const cactusMesh = new THREE.Mesh(cactusGeo, cactusMat);
        cactusMesh.castShadow = true;
        cactusMesh.receiveShadow = true;

        const budGeo = mergeGeometryParts(budParts);
        const budMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.6,
            metalness: 0.05,
        });
        applyFogLightClearing(budMat, 0.45);
        const budMesh = new THREE.Mesh(budGeo, budMat);

        group.add(cactusMesh, budMesh);
        geos.push(cactusGeo, budGeo);
        mats.push(cactusMat, budMat);
    } else if (variant === 'PricklyPear') {
        const padParts: MergePartSpec[] = [];
        const fruitParts: MergePartSpec[] = [];

        const padSpecs = [
            { x: 0, y: 0.22, z: 0, rx: 0.08, ry: 0.15, rz: 0.05, sx: 0.28, sy: 0.34, sz: 0.08 },
            { x: -0.26, y: 0.48, z: 0.06, rx: 0.12, ry: 0.55, rz: 0.42, sx: 0.23, sy: 0.28, sz: 0.07 },
            { x: 0.25, y: 0.5, z: -0.04, rx: -0.1, ry: -0.45, rz: -0.38, sx: 0.22, sy: 0.27, sz: 0.07 },
            { x: 0.05, y: 0.62, z: 0.12, rx: 0.22, ry: 0.1, rz: -0.12, sx: 0.2, sy: 0.24, sz: 0.065 },
            { x: -0.36, y: 0.72, z: -0.02, rx: -0.08, ry: 0.8, rz: 0.24, sx: 0.16, sy: 0.2, sz: 0.055 },
        ];

        for (let i = 0; i < padSpecs.length; i++) {
            const sp = padSpecs[i]!;
            const pad = paintVerticalGradient(
                new THREE.IcosahedronGeometry(1, 1),
                0x4a6958,
                0x8cb294,
            );
            e.set(sp.rx, sp.ry + seed * 0.4, sp.rz);
            q.setFromEuler(e);
            p.set(sp.x, sp.y - 0.04, sp.z);
            s.set(sp.sx, sp.sy, sp.sz);
            m.compose(p, q, s);
            padParts.push({ geo: pad, matrix: m.clone() });

            // Coral-amber cactus fruit buds on upper pads
            if (i >= 1 && i <= 3) {
                const fruit = paintVerticalGradient(
                    new THREE.OctahedronGeometry(0.055, 0),
                    0xc95f4a,
                    0xf2a07b,
                );
                m.makeTranslation(sp.x, sp.y + sp.sy * 0.85, sp.z);
                fruitParts.push({ geo: fruit, matrix: m.clone() });
            }
        }

        const padGeo = mergeGeometryParts(padParts);
        const padMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.82,
            metalness: 0.04,
        });
        applyFogLightClearing(padMat, 0.42);
        const padMesh = new THREE.Mesh(padGeo, padMat);
        padMesh.castShadow = true;
        padMesh.receiveShadow = true;

        const fruitGeo = mergeGeometryParts(fruitParts);
        const fruitMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.58,
            metalness: 0.06,
        });
        applyFogLightClearing(fruitMat, 0.48);
        const fruitMesh = new THREE.Mesh(fruitGeo, fruitMat);

        group.add(padMesh, fruitMesh);
        geos.push(padGeo, fruitGeo);
        mats.push(padMat, fruitMat);
    } else if (variant === 'Agave') {
        // Blue-sage succulent rosette bridging desert terracotta and cyan salt-flats
        const bladeParts: MergePartSpec[] = [];
        const rings = [
            { count: 5, len: 0.56, tilt: 0.34, width: 0.11 },
            { count: 7, len: 0.66, tilt: 0.72, width: 0.13 },
            { count: 8, len: 0.58, tilt: 1.08, width: 0.12 },
        ];

        for (let rIdx = 0; rIdx < rings.length; rIdx++) {
            const ring = rings[rIdx]!;
            for (let i = 0; i < ring.count; i++) {
                const ang = (i / ring.count) * Math.PI * 2 + rIdx * 0.45 + rand() * 0.18;
                // Tapered fleshy succulent leaf (r169-safe non-zero top radius)
                const raw = new THREE.CylinderGeometry(0.025, ring.width, ring.len, 5);
                raw.scale(1.15, 1.0, 0.32);
                raw.translate(0, ring.len * 0.5 - 0.04, 0);
                const bladeGeo = paintVerticalGradient(raw, 0x456b6e, 0x9ec9c4);

                e.set(0, ang, -ring.tilt);
                q.setFromEuler(e);
                p.set(Math.cos(ang) * 0.04, 0, Math.sin(ang) * 0.04);
                s.set(1, 1, 1);
                m.compose(p, q, s);
                bladeParts.push({ geo: bladeGeo, matrix: m.clone() });
            }
        }

        const agaveGeo = mergeGeometryParts(bladeParts);
        const agaveMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.72,
            metalness: 0.06,
        });
        applyFogLightClearing(agaveMat, 0.42);
        const agaveMesh = new THREE.Mesh(agaveGeo, agaveMat);
        agaveMesh.castShadow = true;
        agaveMesh.receiveShadow = true;
        group.add(agaveMesh);
        geos.push(agaveGeo);
        mats.push(agaveMat);
    } else {
        // DryScrub: sun-bleached desert sagebrush / twig tuft with gentle wind sway
        const swayPivot = new THREE.Group();
        const twigParts: MergePartSpec[] = [];
        const branchCount = 9 + Math.floor(rand() * 4);

        for (let i = 0; i < branchCount; i++) {
            const ang = (i / branchCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
            const len = 0.34 + rand() * 0.28;
            const tilt = 0.35 + rand() * 0.58;

            const raw = new THREE.CylinderGeometry(0.025, 0.048, len, 5);
            raw.translate(0, len * 0.5 - 0.04, 0);
            const twigGeo = paintVerticalGradient(raw, 0x7c6252, 0xd4b998);

            e.set(0, ang, -tilt);
            q.setFromEuler(e);
            p.set(Math.cos(ang) * 0.04, 0, Math.sin(ang) * 0.04);
            s.set(1, 1, 1);
            m.compose(p, q, s);
            twigParts.push({ geo: twigGeo, matrix: m.clone() });
        }

        const scrubGeo = mergeGeometryParts(twigParts);
        const scrubMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.92,
            metalness: 0.02,
        });
        applyFogLightClearing(scrubMat, 0.42);
        const scrubMesh = new THREE.Mesh(scrubGeo, scrubMat);
        scrubMesh.castShadow = true;
        swayPivot.add(scrubMesh);
        group.add(swayPivot);
        geos.push(scrubGeo);
        mats.push(scrubMat);

        const phase = seed * 1.91;
        return {
            group,
            update(_dt: number, elapsedTime: number): void {
                swayPivot.rotation.z = Math.sin(elapsedTime * 1.8 + phase) * 0.055;
                swayPivot.rotation.x = Math.cos(elapsedTime * 1.3 + phase) * 0.035;
            },
            dispose(): void {
                for (const g of geos) g.dispose();
                for (const mt of mats) mt.dispose();
            },
        };
    }

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const mt of mats) mt.dispose();
        },
    };
}