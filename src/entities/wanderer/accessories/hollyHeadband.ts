import * as THREE from 'three';

export interface HeadAccessoryBuildResult {
    readonly group: THREE.Group;
    dispose(): void;
}

export interface HeadAccessoryDefinition {
    readonly id: string;
    readonly label: string;
    readonly description: string;
    readonly season?: string;
    readonly order?: number;
    readonly build: () => HeadAccessoryBuildResult;
}

function createArchCurve(radius: number, zOffset: number): THREE.CatmullRomCurve3 {
    const pts: THREE.Vector3[] = [];
    const steps = 16;
    // Temple-to-temple arch clearing r ~ 0.212 over hair crown
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = -Math.PI * 0.54 + t * Math.PI * 1.08;
        const x = Math.sin(a) * radius;
        const y = Math.cos(a) * (radius * 0.99);
        const z = zOffset - Math.sin(t * Math.PI) * 0.012;
        pts.push(new THREE.Vector3(x, y, z));
    }
    return new THREE.CatmullRomCurve3(pts);
}

export const headAccessory: HeadAccessoryDefinition = {
    id: 'hollyHeadband',
    label: 'Holly Ribbon Headband',
    description:
        'A velvety cranberry headband accented with an asymmetric bow, sculpted holly leaves, and glossy winter berries.',
    season: 'christmas',
    order: 10,
    build(): HeadAccessoryBuildResult {
        const group = new THREE.Group();
        group.name = 'HollyRibbonHeadband';

        const ownedGeometries: THREE.BufferGeometry[] = [];
        const ownedMaterials: THREE.Material[] = [];

        // 1. Velvety Cranberry Headband Arch (r = 0.213, z = +0.015)
        const velvetMat = new THREE.MeshStandardMaterial({
            color: 0xb83b3b,
            roughness: 0.78,
            metalness: 0.03,
        });
        ownedMaterials.push(velvetMat);

        const archGeo = new THREE.TubeGeometry(createArchCurve(0.213, 0.015), 28, 0.016, 8, false);
        const archMesh = new THREE.Mesh(archGeo, velvetMat);
        archMesh.castShadow = true;
        group.add(archMesh);
        ownedGeometries.push(archGeo);

        // 2. Asymmetric Festive Bow + Holly Cluster at (+0.135, +0.185, +0.065)
        const cluster = new THREE.Group();
        cluster.position.set(0.135, 0.185, 0.065);
        cluster.rotation.set(0.22, 0.42, -0.52);
        group.add(cluster);

        // Bow knot & two puffy velvet loops
        const knotGeo = new THREE.SphereGeometry(0.02, 8, 6);
        const knotMesh = new THREE.Mesh(knotGeo, velvetMat);
        cluster.add(knotMesh);
        ownedGeometries.push(knotGeo);

        const loopGeo = new THREE.TorusGeometry(0.034, 0.013, 7, 12);
        for (const side of [-1, 1]) {
            const loop = new THREE.Mesh(loopGeo, velvetMat);
            loop.position.set(side * 0.038, 0.008, 0.005);
            loop.rotation.set(0.15, side * 0.35, side * 0.22);
            loop.scale.set(1.15, 0.85, 0.72);
            loop.castShadow = true;
            cluster.add(loop);
        }
        ownedGeometries.push(loopGeo);

        // Short draped ribbon tails
        const tailGeo = new THREE.BoxGeometry(0.022, 0.068, 0.007);
        for (const side of [-1, 1]) {
            const tail = new THREE.Mesh(tailGeo, velvetMat);
            tail.position.set(side * 0.022, -0.042, 0.006);
            tail.rotation.set(0.12, 0, side * -0.28);
            cluster.add(tail);
        }
        ownedGeometries.push(tailGeo);

        // 3 Sculpted Pine-Green Holly Leaves
        const leafMat = new THREE.MeshStandardMaterial({
            color: 0x2f5a46,
            roughness: 0.64,
            metalness: 0.04,
        });
        ownedMaterials.push(leafMat);

        const leafGeo = new THREE.OctahedronGeometry(0.034, 0);
        const leafConfigs: ReadonlyArray<readonly [number, number, number, number]> = [
            [-0.034, 0.034, -0.008, 0.75],
            [0.032, 0.038, -0.008, -0.68],
            [0.004, 0.048, -0.012, 0.08],
        ];
        for (const [lx, ly, lz, rz] of leafConfigs) {
            const leaf = new THREE.Mesh(leafGeo, leafMat);
            leaf.position.set(lx, ly, lz);
            leaf.rotation.set(-0.18, 0, rz);
            leaf.scale.set(0.68, 1.48, 0.28);
            leaf.castShadow = true;
            cluster.add(leaf);
        }
        ownedGeometries.push(leafGeo);

        // 3 Glossy Red Holly Berries
        const berryMat = new THREE.MeshStandardMaterial({
            color: 0xc93838,
            roughness: 0.26,
            metalness: 0.08,
        });
        ownedMaterials.push(berryMat);

        const berryGeo = new THREE.SphereGeometry(0.0145, 8, 6);
        const berryPositions: ReadonlyArray<readonly [number, number, number]> = [
            [-0.013, 0.016, 0.022],
            [0.013, 0.014, 0.022],
            [0.0, 0.029, 0.02],
        ];
        for (const [bx, by, bz] of berryPositions) {
            const berry = new THREE.Mesh(berryGeo, berryMat);
            berry.position.set(bx, by, bz);
            cluster.add(berry);
        }
        ownedGeometries.push(berryGeo);

        return {
            group,
            dispose(): void {
                for (const g of ownedGeometries) g.dispose();
                for (const m of ownedMaterials) m.dispose();
                ownedGeometries.length = 0;
                ownedMaterials.length = 0;
            },
        };
    },
};