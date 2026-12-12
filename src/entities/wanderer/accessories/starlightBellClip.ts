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

function buildEightPointStarGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const zero = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);

    const rays: ReadonlyArray<readonly [number, number, number]> = [
        [0, 0.018, 0.052],
        [Math.PI / 2, 0.018, 0.052],
        [Math.PI / 4, 0.013, 0.038],
        [-Math.PI / 4, 0.013, 0.038],
    ];

    for (const [rz, r, h] of rays) {
        const oct = new THREE.OctahedronGeometry(1, 0);
        const g = oct.index ? oct.toNonIndexed() : oct.clone();
        oct.dispose();
        g.scale(r, h, 0.012);
        q.setFromEuler(e.set(0, 0, rz));
        m.compose(zero, q, one);
        g.applyMatrix4(m);
        g.computeVertexNormals();
        parts.push(g);
    }

    let totalVerts = 0;
    for (const p of parts) totalVerts += p.getAttribute('position').count;
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    let offset = 0;

    for (const p of parts) {
        const pos = p.getAttribute('position');
        const norm = p.getAttribute('normal');
        for (let i = 0; i < pos.count; i++) {
            const dst = (offset + i) * 3;
            positions[dst] = pos.getX(i);
            positions[dst + 1] = pos.getY(i);
            positions[dst + 2] = pos.getZ(i);
            normals[dst] = norm.getX(i);
            normals[dst + 1] = norm.getY(i);
            normals[dst + 2] = norm.getZ(i);
        }
        offset += pos.count;
        p.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    return merged;
}

export const headAccessory: HeadAccessoryDefinition = {
    id: 'starlightBellClip',
    label: 'Starlight Bell Clip',
    description:
        'A frosted eight-point starlight hair clip with short cream ribbons and a tiny brushed-brass bell.',
    season: 'christmas',
    order: 30,
    build(): HeadAccessoryBuildResult {
        const group = new THREE.Group();
        group.name = 'StarlightBellClip';

        const ownedGeometries: THREE.BufferGeometry[] = [];
        const ownedMaterials: THREE.Material[] = [];

        // Positioned cleanly along left temple curve clearing outer hair envelope
        const clipRoot = new THREE.Group();
        clipRoot.position.set(0.198, 0.095, 0.095);
        clipRoot.rotation.set(-0.1, 1.08, -0.18);
        group.add(clipRoot);

        // 1. Faceted 8-point Frosted Star
        const starGeo = buildEightPointStarGeometry();
        const starMat = new THREE.MeshStandardMaterial({
            color: 0xeef7ff,
            emissive: 0x9cd8ff,
            emissiveIntensity: 0.55,
            roughness: 0.26,
            metalness: 0.16,
        });
        const starMesh = new THREE.Mesh(starGeo, starMat);
        starMesh.castShadow = true;
        clipRoot.add(starMesh);
        ownedGeometries.push(starGeo);
        ownedMaterials.push(starMat);

        // Soft translucent outer shimmer aura (keeps star crisp under ACESFilmic)
        const auraGeo = new THREE.SphereGeometry(0.056, 10, 8);
        const auraMat = new THREE.MeshBasicMaterial({
            color: 0xbce6f7,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const auraMesh = new THREE.Mesh(auraGeo, auraMat);
        clipRoot.add(auraMesh);
        ownedGeometries.push(auraGeo);
        ownedMaterials.push(auraMat);

        // 2. Two Short Trailing Cream Ribbons
        const ribbonMat = new THREE.MeshStandardMaterial({
            color: 0xf4efe6,
            roughness: 0.82,
            metalness: 0.02,
        });
        ownedMaterials.push(ribbonMat);

        const ribbon1Curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.008, -0.015, -0.006),
            new THREE.Vector3(-0.024, -0.068, -0.01),
            new THREE.Vector3(-0.032, -0.118, -0.004),
        ]);
        const ribbon2Curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.01, -0.015, -0.006),
            new THREE.Vector3(0.02, -0.058, -0.008),
            new THREE.Vector3(0.014, -0.098, -0.002),
        ]);
        const r1Geo = new THREE.TubeGeometry(ribbon1Curve, 8, 0.0065, 5, false);
        const r2Geo = new THREE.TubeGeometry(ribbon2Curve, 8, 0.0055, 5, false);
        clipRoot.add(new THREE.Mesh(r1Geo, ribbonMat));
        clipRoot.add(new THREE.Mesh(r2Geo, ribbonMat));
        ownedGeometries.push(r1Geo, r2Geo);

        // 3. Miniature Brushed-Brass Bell
        const bellMat = new THREE.MeshStandardMaterial({
            color: 0xe6c36f,
            roughness: 0.34,
            metalness: 0.62,
        });
        ownedMaterials.push(bellMat);

        const bellGeo = new THREE.SphereGeometry(0.016, 8, 7);
        const bellMesh = new THREE.Mesh(bellGeo, bellMat);
        bellMesh.position.set(0, -0.038, 0.01);
        bellMesh.castShadow = true;
        clipRoot.add(bellMesh);
        ownedGeometries.push(bellGeo);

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