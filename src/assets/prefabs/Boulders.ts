import * as THREE from 'three';

export interface BoulderSpec {
    readonly x: number;
    readonly z: number;
    readonly r: number;
    readonly sy: number;
}

export interface PebbleOffset {
    readonly ox: number;
    readonly oz: number;
    readonly rad: number;
}

export const DEFAULT_SKIP_PEBBLES: readonly PebbleOffset[] = [
    { ox: 0, oz: 0, rad: 0.18 },
    { ox: 0.24, oz: 0.12, rad: 0.14 },
    { ox: -0.18, oz: 0.16, rad: 0.13 },
    { ox: 0.08, oz: -0.2, rad: 0.15 },
];

export interface PropCluster {
    readonly group: THREE.Group;
    dispose(): void;
}

export function createMossyBoulders(
    boulders: readonly BoulderSpec[],
    getTerrainHeight: (x: number, z: number) => number,
): PropCluster {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mat = new THREE.MeshStandardMaterial({
        color: 0x899482,
        roughness: 0.92,
        flatShading: true,
    });

    boulders.forEach((b, idx) => {
        const geo = new THREE.DodecahedronGeometry(b.r, 1);
        const pos = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
            const vx = pos.getX(i);
            const vy = pos.getY(i);
            const vz = pos.getZ(i);
            const n = 1.0 + 0.12 * Math.sin(vx * 3.1 + idx) * Math.cos(vz * 2.8 - vy);
            pos.setXYZ(i, vx * n, vy * b.sy * n, vz * n);
        }
        geo.computeVertexNormals();

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(b.x, getTerrainHeight(b.x, b.z) + b.r * b.sy * 0.42, b.z);
        mesh.rotation.y = idx * 1.4;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.winterRock = 'boulder';
        group.add(mesh);
        geos.push(geo);
    });

    return {
        group,
        dispose() {
            for (const g of geos) g.dispose();
            mat.dispose();
        },
    };
}

export function createSkipPebbleCluster(
    centerX: number,
    centerZ: number,
    getTerrainHeight: (x: number, z: number) => number,
    offsets: readonly PebbleOffset[] = DEFAULT_SKIP_PEBBLES,
): PropCluster & { readonly pebbleMaterial: THREE.MeshStandardMaterial } {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const pebbleMaterial = new THREE.MeshStandardMaterial({
        color: 0xb7b3a8,
        roughness: 0.86,
    });

    for (const { ox, oz, rad } of offsets) {
        const px = centerX + ox;
        const pz = centerZ + oz;
        const geo = new THREE.DodecahedronGeometry(rad, 1);
        const peb = new THREE.Mesh(geo, pebbleMaterial);
        peb.scale.set(1.25, 0.42, 1.05);
        peb.position.set(px, getTerrainHeight(px, pz) + 0.04, pz);
        peb.rotation.y = ox * 6;
        peb.castShadow = false;
        peb.receiveShadow = true;
        group.add(peb);
        geos.push(geo);
    }

    return {
        group,
        pebbleMaterial,
        dispose() {
            for (const g of geos) g.dispose();
            pebbleMaterial.dispose();
        },
    };
}