import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export type SaltFloraVariant = 'CrystalReeds' | 'SaltTuft' | 'SeaGlass';

export interface SaltFloraOptions {
    readonly variant?: SaltFloraVariant;
    readonly seed?: number;
}

export interface SaltFloraBuild {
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

function buildCurvedReedStalk(height: number, radius: number, bend: number): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(bend * 0.25, height * 0.45, 0),
        new THREE.Vector3(bend * 0.72, height * 0.8, 0),
        new THREE.Vector3(bend, height, 0),
    ]);
    const tube = new THREE.TubeGeometry(curve, 6, radius, 5, false);
    // Taper upper rings gently toward tip (leaving non-zero cap radius)
    const pos = tube.getAttribute('position') as THREE.BufferAttribute;
    const center = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = THREE.MathUtils.clamp(y / Math.max(0.001, height), 0, 1);
        curve.getPoint(t, center);
        const taper = THREE.MathUtils.lerp(1.0, 0.32, t);
        pos.setXYZ(
            i,
            center.x + (pos.getX(i) - center.x) * taper,
            y,
            center.z + (pos.getZ(i) - center.z) * taper,
        );
    }
    tube.computeVertexNormals();
    return paintVerticalGradient(tube, 0x8cc2d4, 0xe8fbff);
}

export function buildSaltFlora(options: SaltFloraOptions = {}): SaltFloraBuild {
    const variant: SaltFloraVariant = options.variant ?? 'CrystalReeds';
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

    if (variant === 'CrystalReeds') {
        // Tiny grounded salt-crust mound (-0.04m burial)
        const moundRaw = new THREE.CylinderGeometry(0.18, 0.28, 0.12, 7);
        const moundGeo = paintVerticalGradient(moundRaw, 0x9ab0c2, 0xebf3f9);
        const moundMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.04,
        });
        applyFogLightClearing(moundMat, 0.42);
        const moundMesh = new THREE.Mesh(moundGeo, moundMat);
        moundMesh.position.y = 0.02;
        moundMesh.receiveShadow = true;
        group.add(moundMesh);
        geos.push(moundGeo);
        mats.push(moundMat);

        // 7-11 slender curved translucent stalks in a swaying pivot
        const swayPivot = new THREE.Group();
        const stalkCount = 7 + Math.floor(rand() * 5);
        const stalkParts: MergePartSpec[] = [];

        for (let i = 0; i < stalkCount; i++) {
            const ang = (i / stalkCount) * Math.PI * 2 + (rand() - 0.5) * 0.4;
            const dist = 0.03 + rand() * 0.13;
            const h = 0.58 + rand() * 0.48;
            const r = 0.017 + rand() * 0.008;
            const bend = 0.08 + rand() * 0.14;

            const stalkGeo = buildCurvedReedStalk(h, r, bend);
            e.set((rand() - 0.5) * 0.12, ang, (rand() - 0.5) * 0.12);
            q.setFromEuler(e);
            p.set(Math.cos(ang) * dist, 0.03, Math.sin(ang) * dist);
            m.compose(p, q, s);
            stalkParts.push({ geo: stalkGeo, matrix: m.clone() });
        }

        const mergedStalksGeo = mergeGeometryParts(stalkParts);
        const stalkMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.28,
            metalness: 0.12,
            transparent: true,
            opacity: 0.86,
        });
        applyFogLightClearing(stalkMat, 0.42);

        const stalkMesh = new THREE.Mesh(mergedStalksGeo, stalkMat);
        stalkMesh.castShadow = false;
        swayPivot.add(stalkMesh);
        group.add(swayPivot);
        geos.push(mergedStalksGeo);
        mats.push(stalkMat);

        const phase = seed * 1.73;
        return {
            group,
            update(_dt: number, elapsedTime: number): void {
                swayPivot.rotation.z = Math.sin(elapsedTime * 1.45 + phase) * 0.045;
                swayPivot.rotation.x = Math.cos(elapsedTime * 1.15 + phase) * 0.03;
            },
            dispose(): void {
                for (const g of geos) g.dispose();
                for (const mt of mats) mt.dispose();
            },
        };
    }

    if (variant === 'SaltTuft') {
        // Low rosette of crisp silvery-white/ice-blue crystalline blades (~0.35m tall)
        const bladeParts: MergePartSpec[] = [];
        const bladeCount = 10 + Math.floor(rand() * 5);

        for (let i = 0; i < bladeCount; i++) {
            const ring = i < 4 ? 0 : 1;
            const ang = (i / bladeCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
            const h = ring === 0 ? 0.28 + rand() * 0.09 : 0.2 + rand() * 0.1;
            const tilt = ring === 0 ? 0.22 + rand() * 0.18 : 0.55 + rand() * 0.28;

            // Flattened hexagonal blade (r169-safe non-zero top radius)
            const bladeRaw = new THREE.CylinderGeometry(0.025, 0.055, h, 5);
            bladeRaw.scale(1.25, 1.0, 0.35);
            bladeRaw.translate(0, h * 0.5 - 0.03, 0);
            const bladeGeo = paintVerticalGradient(bladeRaw, 0x9bbbd4, 0xf2f9ff);

            e.set(0, ang, -tilt);
            q.setFromEuler(e);
            p.set(Math.cos(ang) * (ring * 0.05), 0, Math.sin(ang) * (ring * 0.05));
            m.compose(p, q, s);
            bladeParts.push({ geo: bladeGeo, matrix: m.clone() });
        }

        const mergedGeo = mergeGeometryParts(bladeParts);
        const tuftMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.42,
            metalness: 0.14,
        });
        applyFogLightClearing(tuftMat, 0.42);

        const tuftMesh = new THREE.Mesh(mergedGeo, tuftMat);
        tuftMesh.castShadow = false;
        tuftMesh.receiveShadow = true;
        group.add(tuftMesh);
        geos.push(mergedGeo);
        mats.push(tuftMat);

        const phase = seed * 2.19;
        return {
            group,
            update(_dt: number, elapsedTime: number): void {
                tuftMesh.rotation.z = Math.sin(elapsedTime * 1.6 + phase) * 0.028;
            },
            dispose(): void {
                for (const g of geos) g.dispose();
                for (const mt of mats) mt.dispose();
            },
        };
    }

    // SeaGlass: cluster of 4-6 tumbled low-poly rounded sea-glass pebbles
    const pebblePalette: readonly [number, number][] = [
        [0x72c8c8, 0xcff7f5], // pastel aqua
        [0xa29cd4, 0xe8e2ff], // soft lavender
        [0xb8cad8, 0xf6fbff], // frost pearl
        [0x7ec2d8, 0xd8f4ff], // seafoam ice
    ];

    const pebbleParts: MergePartSpec[] = [];
    const pebbleCount = 4 + Math.floor(rand() * 3);

    for (let i = 0; i < pebbleCount; i++) {
        const pair = pebblePalette[i % pebblePalette.length]!;
        const r = i === 0 ? 0.11 + rand() * 0.04 : 0.065 + rand() * 0.045;
        const raw = new THREE.IcosahedronGeometry(r, 1);
        const pebbleGeo = paintVerticalGradient(raw, pair[0], pair[1]);

        const ang = (i / pebbleCount) * Math.PI * 2 + rand() * 0.6;
        const dist = i === 0 ? 0 : 0.11 + rand() * 0.14;
        const sx = 0.9 + rand() * 0.45;
        const sy = 0.36 + rand() * 0.2;
        const sz = 0.85 + rand() * 0.4;

        e.set((rand() - 0.5) * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
        q.setFromEuler(e);
        p.set(Math.cos(ang) * dist, r * sy * 0.55 - 0.02, Math.sin(ang) * dist);
        s.set(sx, sy, sz);
        m.compose(p, q, s);
        pebbleParts.push({ geo: pebbleGeo, matrix: m.clone() });
    }

    const mergedGlassGeo = mergeGeometryParts(pebbleParts);
    const glassMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.22,
        metalness: 0.12,
    });
    applyFogLightClearing(glassMat, 0.42);

    const glassMesh = new THREE.Mesh(mergedGlassGeo, glassMat);
    glassMesh.castShadow = false;
    glassMesh.receiveShadow = true;
    group.add(glassMesh);
    geos.push(mergedGlassGeo);
    mats.push(glassMat);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const mt of mats) mt.dispose();
        },
    };
}