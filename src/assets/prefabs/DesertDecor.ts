import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export type DesertDecorVariant =
    | 'StoneCairn'
    | 'SandstoneArch'
    | 'SunDialPillar'
    | 'ClayVessels';

export interface DesertDecorOptions {
    readonly variant?: DesertDecorVariant;
    readonly seed?: number;
}

export interface DesertDecorBuild {
    readonly group: THREE.Group;
    dispose(): void;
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

function toNonIndexedOwned(raw: THREE.BufferGeometry): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    return g;
}

export function buildDesertDecor(options: DesertDecorOptions = {}): DesertDecorBuild {
    const variant: DesertDecorVariant = options.variant ?? 'StoneCairn';
    const seed = options.seed ?? 1;

    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);

    if (variant === 'StoneCairn') {
        // Balanced trail-marker stack of sandstone slabs topped with a pale salt-crystal pebble
        const stoneParts: MergePartSpec[] = [];
        const layers = [
            { r: 0.42, h: 0.22, y: 0.06, dx: 0, dz: 0, tilt: 0.03 },
            { r: 0.34, h: 0.2, y: 0.25, dx: 0.03, dz: -0.02, tilt: -0.04 },
            { r: 0.27, h: 0.18, y: 0.43, dx: -0.02, dz: 0.02, tilt: 0.05 },
            { r: 0.2, h: 0.15, y: 0.59, dx: 0.01, dz: -0.01, tilt: -0.03 },
            { r: 0.14, h: 0.12, y: 0.72, dx: 0, dz: 0.01, tilt: 0.02 },
        ];

        for (let i = 0; i < layers.length; i++) {
            const L = layers[i]!;
            const raw = new THREE.CylinderGeometry(L.r * 0.88, L.r, L.h, 7);
            const geo = paintVerticalGradient(raw, 0x805a4c, 0xddb698);
            e.set(L.tilt, seed * 0.7 + i * 0.9, -L.tilt * 0.6);
            q.setFromEuler(e);
            p.set(L.dx, L.y, L.dz);
            m.compose(p, q, s);
            stoneParts.push({ geo, matrix: m.clone() });
        }

        const stoneGeo = mergeGeometryParts(stoneParts);
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.04,
        });
        applyFogLightClearing(stoneMat, 0.42);
        const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        group.add(stoneMesh);
        geos.push(stoneGeo);
        mats.push(stoneMat);

        // Foreshadowing pale salt-crystal capstone pointing toward Glass Flats
        const capRaw = new THREE.OctahedronGeometry(0.11, 0);
        capRaw.scale(0.85, 1.35, 0.85);
        const capGeo = paintVerticalGradient(capRaw, 0x8cc8dc, 0xf2fbff);
        const capMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            emissive: 0x3b8ea8,
            emissiveIntensity: 0.35,
            roughness: 0.24,
            metalness: 0.18,
        });
        applyFogLightClearing(capMat, 0.55);
        const capMesh = new THREE.Mesh(capGeo, capMat);
        capMesh.position.set(0, 0.9, 0);
        capMesh.castShadow = true;
        group.add(capMesh);
        geos.push(capGeo);
        mats.push(capMat);
    } else if (variant === 'SandstoneArch') {
        // Natural weathered sandstone ridge arch (~3.4m clear span along X, ~3.2m tall, faces +Z)
        const parts: MergePartSpec[] = [];

        for (const side of [-1, 1] as const) {
            // Deeply buried footing for dune slopes (-0.4m)
            const foot = paintVerticalGradient(
                new THREE.CylinderGeometry(0.74, 1.02, 0.9, 7),
                0x6e4c40,
                0xae7f67,
            );
            m.makeTranslation(side * 2.1, 0.05, 0);
            parts.push({ geo: foot, matrix: m.clone() });

            // Lower curved pillar
            const leg = paintVerticalGradient(
                new THREE.CylinderGeometry(0.54, 0.74, 1.85, 7),
                0x855e4e,
                0xcfa487,
            );
            e.set(0, side * 0.2, side * 0.18);
            q.setFromEuler(e);
            p.set(side * 1.92, 1.25, 0);
            m.compose(p, q, s);
            parts.push({ geo: leg, matrix: m.clone() });

            // Upper haunch curving inward
            const shoulder = paintVerticalGradient(
                new THREE.CylinderGeometry(0.42, 0.56, 1.45, 7),
                0xa47760,
                0xe0b99c,
            );
            e.set(0, side * 0.4, side * 0.68);
            q.setFromEuler(e);
            p.set(side * 1.22, 2.52, 0);
            m.compose(p, q, s);
            parts.push({ geo: shoulder, matrix: m.clone() });
        }

        // Eroded flat-topped bridge keystone (~3.15m tall)
        const bridge = paintVerticalGradient(
            new THREE.BoxGeometry(1.95, 0.56, 0.96),
            0xb4866d,
            0xe8c7ab,
        );
        m.makeTranslation(0, 2.92, 0);
        parts.push({ geo: bridge, matrix: m.clone() });

        const archGeo = mergeGeometryParts(parts);
        const archMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.04,
        });
        applyFogLightClearing(archMat, 0.42);
        const archMesh = new THREE.Mesh(archGeo, archMat);
        archMesh.castShadow = true;
        archMesh.receiveShadow = true;
        group.add(archMesh);
        geos.push(archGeo);
        mats.push(archMat);
    } else if (variant === 'SunDialPillar') {
        // Eroded desert waymarker obelisk (~2.2m tall) crowned with a brass sun-ring
        const stoneParts: MergePartSpec[] = [];

        const plinth = paintVerticalGradient(
            new THREE.CylinderGeometry(0.38, 0.54, 0.44, 6),
            0x714f43,
            0xb4866c,
        );
        m.makeTranslation(0, 0.06, 0);
        stoneParts.push({ geo: plinth, matrix: m.clone() });

        const shaft = paintVerticalGradient(
            new THREE.CylinderGeometry(0.18, 0.3, 1.38, 6),
            0x956b58,
            0xe0b99b,
        );
        m.makeTranslation(0, 0.95, 0);
        stoneParts.push({ geo: shaft, matrix: m.clone() });

        const cap = paintVerticalGradient(
            new THREE.CylinderGeometry(0.28, 0.2, 0.18, 6),
            0xb88b71,
            0xebd0b5,
        );
        m.makeTranslation(0, 1.72, 0);
        stoneParts.push({ geo: cap, matrix: m.clone() });

        const stoneGeo = mergeGeometryParts(stoneParts);
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.86,
            metalness: 0.05,
        });
        applyFogLightClearing(stoneMat, 0.44);
        const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        group.add(stoneMesh);
        geos.push(stoneGeo);
        mats.push(stoneMat);

        // Tarnished brass sun-ring & gnomon needle
        const brassParts: MergePartSpec[] = [];
        const ring = toNonIndexedOwned(new THREE.TorusGeometry(0.26, 0.032, 6, 18));
        m.makeTranslation(0, 2.08, 0);
        brassParts.push({ geo: ring, matrix: m.clone() });

        const gnomon = toNonIndexedOwned(new THREE.CylinderGeometry(0.025, 0.032, 0.42, 6));
        e.set(0.35, 0, 0);
        q.setFromEuler(e);
        p.set(0, 2.08, 0);
        m.compose(p, q, s);
        brassParts.push({ geo: gnomon, matrix: m.clone() });

        const brassGeo = mergeGeometryParts(brassParts);
        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xd9bc82,
            roughness: 0.34,
            metalness: 0.68,
        });
        applyFogLightClearing(brassMat, 0.48);
        const brassMesh = new THREE.Mesh(brassGeo, brassMat);
        brassMesh.castShadow = true;
        group.add(brassMesh);
        geos.push(brassGeo);
        mats.push(brassMat);
    } else {
        // ClayVessels: cozy cluster of 3 sun-baked terracotta amphorae for resting platforms/camps
        const clayParts: MergePartSpec[] = [];
        const bandParts: MergePartSpec[] = [];

        const vessels = [
            { x: 0, z: 0, scale: 1.0, tiltX: 0.04, tiltZ: -0.05 },
            { x: 0.36, z: 0.18, scale: 0.74, tiltX: -0.08, tiltZ: 0.14 },
            { x: -0.32, z: 0.22, scale: 0.62, tiltX: 1.25, tiltZ: 0.32 }, // half-buried tipped jar
        ];

        for (let i = 0; i < vessels.length; i++) {
            const v = vessels[i]!;
            const isTipped = i === 2;
            const yBase = isTipped ? 0.13 : -0.03;

            e.set(v.tiltX, seed + i * 1.4, v.tiltZ);
            q.setFromEuler(e);
            p.set(v.x, yBase, v.z);
            s.setScalar(v.scale);
            m.compose(p, q, s);

            // Amphora belly + neck + lip merged into single local transform
            const belly = paintVerticalGradient(
                new THREE.CylinderGeometry(0.14, 0.12, 0.38, 8),
                0x8f4c3b,
                0xd28567,
            );
            belly.scale(1.35, 1.0, 1.35);
            belly.translate(0, 0.22, 0);
            clayParts.push({ geo: belly, matrix: m.clone() });

            const neck = paintVerticalGradient(
                new THREE.CylinderGeometry(0.11, 0.15, 0.18, 8),
                0xc07358,
                0xdf9c7e,
            );
            neck.translate(0, 0.47, 0);
            clayParts.push({ geo: neck, matrix: m.clone() });

            const lip = paintVerticalGradient(
                new THREE.CylinderGeometry(0.15, 0.11, 0.06, 8),
                0xd0866a,
                0xe8b296,
            );
            lip.translate(0, 0.58, 0);
            clayParts.push({ geo: lip, matrix: m.clone() });

            // Decorative glazed turquoise stripe around jar shoulder
            const band = toNonIndexedOwned(new THREE.CylinderGeometry(0.185, 0.195, 0.065, 8));
            band.translate(0, 0.33, 0);
            bandParts.push({ geo: band, matrix: m.clone() });
        }

        const clayGeo = mergeGeometryParts(clayParts);
        const clayMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.04,
        });
        applyFogLightClearing(clayMat, 0.42);
        const clayMesh = new THREE.Mesh(clayGeo, clayMat);
        clayMesh.castShadow = true;
        clayMesh.receiveShadow = true;

        const bandGeo = mergeGeometryParts(bandParts);
        const bandMat = new THREE.MeshStandardMaterial({
            color: 0x6ea8a6,
            roughness: 0.42,
            metalness: 0.12,
        });
        applyFogLightClearing(bandMat, 0.48);
        const bandMesh = new THREE.Mesh(bandGeo, bandMat);

        group.add(clayMesh, bandMesh);
        geos.push(clayGeo, bandGeo);
        mats.push(clayMat, bandMat);
    }

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const mt of mats) mt.dispose();
        },
    };
}