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

function paintTipGradient(
    raw: THREE.BufferGeometry,
    baseHex: number,
    tipHex: number,
    yMin: number,
    yMax: number
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    g.computeVertexNormals();

    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(baseHex);
    const cTip = new THREE.Color(tipHex);
    const cTmp = new THREE.Color();
    const span = Math.max(0.001, yMax - yMin);

    for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getY(i) - yMin) / span, 0, 1);
        const frost = Math.pow(t, 2.2);
        cTmp.copy(cBase).lerp(cTip, frost * 0.72);
        col[i * 3] = cTmp.r;
        col[i * 3 + 1] = cTmp.g;
        col[i * 3 + 2] = cTmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
}

function buildAntlerSide(
    side: -1 | 1,
    antlerMat: THREE.Material,
    bellMat: THREE.Material,
    ownedGeometries: THREE.BufferGeometry[]
): THREE.Group {
    const antlerGroup = new THREE.Group();

    // Main curved antler beam rising from (+-0.115, +0.19, +0.01) up to y ~ +0.36
    const mainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.115, 0.188, 0.01),
        new THREE.Vector3(side * 0.148, 0.248, 0.008),
        new THREE.Vector3(side * 0.182, 0.312, -0.004),
        new THREE.Vector3(side * 0.168, 0.362, 0.006),
    ]);
    const mainGeo = paintTipGradient(
        new THREE.TubeGeometry(mainCurve, 14, 0.0145, 7, false),
        0x7d583e,
        0xe8f4fa,
        0.22,
        0.365
    );
    const mainMesh = new THREE.Mesh(mainGeo, antlerMat);
    mainMesh.castShadow = true;
    antlerGroup.add(mainMesh);
    ownedGeometries.push(mainGeo);

    // Lower forward-inward tine
    const tine1Curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.146, 0.244, 0.01),
        new THREE.Vector3(side * 0.125, 0.276, 0.042),
        new THREE.Vector3(side * 0.112, 0.305, 0.052),
    ]);
    const tine1Geo = paintTipGradient(
        new THREE.TubeGeometry(tine1Curve, 9, 0.0105, 6, false),
        0x7d583e,
        0xe8f4fa,
        0.25,
        0.31
    );
    const tine1Mesh = new THREE.Mesh(tine1Geo, antlerMat);
    tine1Mesh.castShadow = true;
    antlerGroup.add(tine1Mesh);
    ownedGeometries.push(tine1Geo);

    // Upper outward-sweeping tine
    const tine2Curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.174, 0.296, 0.0),
        new THREE.Vector3(side * 0.215, 0.324, 0.006),
        new THREE.Vector3(side * 0.228, 0.354, 0.012),
    ]);
    const tine2Geo = paintTipGradient(
        new THREE.TubeGeometry(tine2Curve, 9, 0.01, 6, false),
        0x7d583e,
        0xe8f4fa,
        0.3,
        0.358
    );
    const tine2Mesh = new THREE.Mesh(tine2Geo, antlerMat);
    tine2Mesh.castShadow = true;
    antlerGroup.add(tine2Mesh);
    ownedGeometries.push(tine2Geo);

    // Soft rounded frosted tips (eliminates open tube ends)
    const tipPositions: ReadonlyArray<readonly [number, number, number, number]> = [
        [side * 0.168, 0.362, 0.006, 0.0145],
        [side * 0.112, 0.305, 0.052, 0.0105],
        [side * 0.228, 0.354, 0.012, 0.01],
    ];
    for (const [tx, ty, tz, tr] of tipPositions) {
        const capGeo = paintTipGradient(
            new THREE.SphereGeometry(tr, 7, 6),
            0xcfe6f5,
            0xf0f7fc,
            -tr,
            tr
        );
        const cap = new THREE.Mesh(capGeo, antlerMat);
        cap.position.set(tx, ty, tz);
        antlerGroup.add(cap);
        ownedGeometries.push(capGeo);
    }

    // Tiny hanging gold bell from lower tine
    const bellGeo = new THREE.SphereGeometry(0.013, 8, 6);
    const bell = new THREE.Mesh(bellGeo, bellMat);
    bell.position.set(side * 0.132, 0.256, 0.036);
    antlerGroup.add(bell);
    ownedGeometries.push(bellGeo);

    return antlerGroup;
}

export const headAccessory: HeadAccessoryDefinition = {
    id: 'frostAntlers',
    label: 'Frost-Antler Headband',
    description:
        'A cozy cream-felt headband topped with frost-dusted cedar reindeer antlers and miniature brass bells.',
    season: 'christmas',
    order: 20,
    build(): HeadAccessoryBuildResult {
        const group = new THREE.Group();
        group.name = 'FrostAntlerHeadband';

        const ownedGeometries: THREE.BufferGeometry[] = [];
        const ownedMaterials: THREE.Material[] = [];

        // 1. Thin Cream-Felt Headband Arch (r = 0.211)
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 16; i++) {
            const t = i / 16;
            const a = -Math.PI * 0.52 + t * Math.PI * 1.04;
            pts.push(new THREE.Vector3(Math.sin(a) * 0.211, Math.cos(a) * 0.209, 0.01));
        }
        const bandGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 26, 0.012, 7, false);
        const bandMat = new THREE.MeshStandardMaterial({
            color: 0xeae2d3,
            roughness: 0.9,
            metalness: 0.0,
        });
        const bandMesh = new THREE.Mesh(bandGeo, bandMat);
        bandMesh.castShadow = true;
        group.add(bandMesh);
        ownedGeometries.push(bandGeo);
        ownedMaterials.push(bandMat);

        // 2. Symmetrical Frost-Dusted Antlers + Miniature Bells
        const antlerMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.78,
            metalness: 0.03,
        });
        const bellMat = new THREE.MeshStandardMaterial({
            color: 0xe6c36f,
            roughness: 0.34,
            metalness: 0.62,
        });
        ownedMaterials.push(antlerMat, bellMat);

        group.add(buildAntlerSide(-1, antlerMat, bellMat, ownedGeometries));
        group.add(buildAntlerSide(1, antlerMat, bellMat, ownedGeometries));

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