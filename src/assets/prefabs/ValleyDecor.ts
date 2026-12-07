import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';
import { applyFogLightClearing } from './MistField';

export type ValleyArtifactVariant =
    | 'riceBowl'
    | 'rainCharm'
    | 'chalkSlate'
    | 'pocketWatch'
    | 'pocketConsole';

function bakeColoredPart(
    raw: THREE.BufferGeometry,
    colorBottom: number,
    colorTop: number,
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
    const cBot = new THREE.Color(colorBottom);
    const cTop = new THREE.Color(colorTop);
    const cTmp = new THREE.Color();
    const span = Math.max(0.001, yMax - yMin);

    for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getY(i) - yMin) / span, 0, 1);
        cTmp.copy(cBot).lerp(cTop, t);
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
): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    return new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        q,
        new THREE.Vector3(1, 1, 1),
    );
}

// ---------------------------------------------------------------------------
// 1. DriftingSatchel (0.55 x 0.45 x 0.35 m, waterlogged woven satchel)
// ---------------------------------------------------------------------------
export class DriftingSatchel {
    public readonly group = new THREE.Group();
    private readonly bodyPivot = new THREE.Group();
    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    public constructor() {
        this.group.name = 'DriftingSatchel';
        const parts: THREE.BufferGeometry[] = [
            // Woven bamboo rucksack body
            bakeColoredPart(
                new THREE.BoxGeometry(0.52, 0.28, 0.34),
                0x594832,
                0x9c8258,
                -0.06,
                0.24,
                makeMatrix(0, 0.1, 0),
            ),
            // Top folded flap
            bakeColoredPart(
                new THREE.BoxGeometry(0.54, 0.08, 0.3),
                0x705a3e,
                0xb39668,
                0.2,
                0.3,
                makeMatrix(0, 0.25, 0.02, 0.14, 0, 0),
            ),
            // Dark leather straps
            bakeColoredPart(
                new THREE.BoxGeometry(0.065, 0.31, 0.37),
                0x3b281c,
                0x593d2b,
                -0.04,
                0.28,
                makeMatrix(-0.14, 0.12, 0),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(0.065, 0.31, 0.37),
                0x3b281c,
                0x593d2b,
                -0.04,
                0.28,
                makeMatrix(0.14, 0.12, 0),
            ),
            // Brass clasp buckles
            bakeColoredPart(
                new THREE.BoxGeometry(0.08, 0.06, 0.05),
                0x786944,
                0xa8925a,
                0.1,
                0.18,
                makeMatrix(-0.14, 0.14, 0.18),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(0.08, 0.06, 0.05),
                0x786944,
                0xa8925a,
                0.1,
                0.18,
                makeMatrix(0.14, 0.14, 0.18),
            ),
        ];

        const geo = mergeGeometryParts(parts);
        for (const p of parts) p.dispose();
        const mat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.06,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.bodyPivot.add(mesh);
        this.group.add(this.bodyPivot);
        this.ownedGeometries.push(geo);
        this.ownedMaterials.push(mat);
    }

    public update(elapsed: number): void {
        this.bodyPivot.position.y = Math.sin(elapsed * 1.9) * 0.045;
        this.bodyPivot.rotation.z = Math.sin(elapsed * 1.3) * 0.08;
        this.bodyPivot.rotation.x = Math.cos(elapsed * 1.1) * 0.06;
    }

    public dispose(): void {
        for (const g of this.ownedGeometries) g.dispose();
        for (const m of this.ownedMaterials) m.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}

// ---------------------------------------------------------------------------
// 2. RuralBusStop (1.6 x 1.0 x 2.2 m, shelter bench + timetable sign post)
// ---------------------------------------------------------------------------
export class RuralBusStop {
    public readonly group = new THREE.Group();
    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    public constructor() {
        this.group.name = 'RuralBusStop';

        // Draw Call 1: Leaning cedar shelter bench + roof
        const woodParts: THREE.BufferGeometry[] = [
            // Back shelter posts (-0.04 burial)
            bakeColoredPart(
                new THREE.BoxGeometry(0.1, 2.08, 0.1),
                0x473629,
                0x6b5341,
                -0.04,
                2.04,
                makeMatrix(-0.62, 1.0, -0.34, 0, 0, -0.04),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(0.1, 2.08, 0.1),
                0x473629,
                0x6b5341,
                -0.04,
                2.04,
                makeMatrix(0.46, 1.0, -0.34, 0, 0, -0.04),
            ),
            // Planked back windbreak
            bakeColoredPart(
                new THREE.BoxGeometry(1.16, 1.24, 0.06),
                0x4e3c2e,
                0x68503e,
                0.5,
                1.74,
                makeMatrix(-0.08, 1.12, -0.38, 0, 0, -0.04),
            ),
            // Bench legs & seat plank
            bakeColoredPart(
                new THREE.BoxGeometry(0.09, 0.52, 0.36),
                0x473629,
                0x5d4736,
                -0.04,
                0.48,
                makeMatrix(-0.54, 0.22, -0.06),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(0.09, 0.52, 0.36),
                0x473629,
                0x5d4736,
                -0.04,
                0.48,
                makeMatrix(0.38, 0.22, -0.06),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(1.18, 0.07, 0.4),
                0x594434,
                0x705845,
                0.45,
                0.52,
                makeMatrix(-0.08, 0.485, -0.06),
            ),
            // Sloped corrugated/shingle rain roof
            bakeColoredPart(
                new THREE.BoxGeometry(1.42, 0.1, 0.96),
                0x4e684c,
                0x363d44,
                1.88,
                2.16,
                makeMatrix(-0.08, 2.04, -0.04, 0.24, 0, -0.04),
            ),
        ];

        const woodGeo = mergeGeometryParts(woodParts);
        for (const p of woodParts) p.dispose();
        const woodMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.86,
            metalness: 0.04,
        });
        const woodMesh = new THREE.Mesh(woodGeo, woodMat);
        woodMesh.castShadow = true;
        woodMesh.receiveShadow = true;
        this.group.add(woodMesh);
        this.ownedGeometries.push(woodGeo);
        this.ownedMaterials.push(woodMat);

        // Draw Call 2: Round rusted-enamel timetable post beside the bench
        const postParts: THREE.BufferGeometry[] = [
            bakeColoredPart(
                new THREE.CylinderGeometry(0.14, 0.18, 0.2, 6),
                0x4b5748,
                0x667063,
                -0.04,
                0.16,
                makeMatrix(0.76, 0.06, 0.12),
            ),
            bakeColoredPart(
                new THREE.CylinderGeometry(0.032, 0.038, 2.15, 8),
                0x574238,
                0x785f52,
                0.04,
                2.19,
                makeMatrix(0.76, 1.115, 0.12, 0, 0, 0.05),
            ),
            // Round timetable disc
            bakeColoredPart(
                new THREE.CylinderGeometry(0.24, 0.24, 0.04, 12),
                0x99583e,
                0xd9ccb2,
                1.78,
                2.22,
                makeMatrix(0.81, 2.0, 0.12, Math.PI / 2, 0, 0.05),
            ),
        ];

        const postGeo = mergeGeometryParts(postParts);
        for (const p of postParts) p.dispose();
        const postMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.52,
            metalness: 0.42,
        });
        const postMesh = new THREE.Mesh(postGeo, postMat);
        postMesh.castShadow = true;
        this.group.add(postMesh);
        this.ownedGeometries.push(postGeo);
        this.ownedMaterials.push(postMat);
    }

    public dispose(): void {
        for (const g of this.ownedGeometries) g.dispose();
        for (const m of this.ownedMaterials) m.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}

// ---------------------------------------------------------------------------
// 3. UtilityPole (0.45 x 0.45 x 4.4 m, tilted pole + 2 crossarms + cable stub)
// ---------------------------------------------------------------------------
export class UtilityPole {
    public readonly group = new THREE.Group();
    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    public constructor() {
        this.group.name = 'UtilityPole';

        const parts: THREE.BufferGeometry[] = [];
        const tiltZ = 0.055;

        // Main weathered timber pole (-0.04 to 4.4 m)
        parts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.095, 0.145, 4.46, 8),
                0x3f3024,
                0x6b5341,
                -0.04,
                4.42,
                makeMatrix(0, 2.19, 0, 0, 0, tiltZ),
            ),
        );

        // 2 horizontal crossarms with diagonal braces & ceramic insulators
        for (const [armY, armW] of [
            [3.52, 1.05],
            [4.02, 1.24],
        ] as const) {
            const armX = -Math.sin(tiltZ) * armY;
            parts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(armW, 0.085, 0.09),
                    0x4c3a2d,
                    0x664f3d,
                    armY - 0.05,
                    armY + 0.05,
                    makeMatrix(armX, armY, 0.08, 0, 0, tiltZ),
                ),
            );
            // Diagonal wooden crossarm struts
            for (const dir of [-1, 1]) {
                parts.push(
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.045, 0.44, 0.045),
                        0x453428,
                        0x5e4939,
                        armY - 0.35,
                        armY,
                        makeMatrix(armX + dir * (armW * 0.2), armY - 0.18, 0.08, 0, 0, tiltZ - dir * 0.65),
                    ),
                );
            }
            // Ceramic insulators
            for (const ix of [-armW * 0.4, armW * 0.4]) {
                parts.push(
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.032, 0.042, 0.1, 6),
                        0xc8d2ca,
                        0xf0f6f2,
                        armY + 0.03,
                        armY + 0.14,
                        makeMatrix(armX + ix, armY + 0.085, 0.08, 0, 0, tiltZ),
                    ),
                );
            }
        }

        // Snapped slack cable stub dangling from upper crossarm
        const cableCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.72, 4.08, 0.08),
            new THREE.Vector3(-0.96, 3.35, 0.18),
            new THREE.Vector3(-0.84, 2.55, 0.1),
            new THREE.Vector3(-0.9, 1.92, 0.14),
        ]);
        parts.push(
            bakeColoredPart(
                new THREE.TubeGeometry(cableCurve, 12, 0.025, 5, false),
                0x262b2e,
                0x3c4347,
                1.9,
                4.1,
            ),
        );

        const geo = mergeGeometryParts(parts);
        for (const p of parts) p.dispose();
        const mat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.04,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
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

// ---------------------------------------------------------------------------
// 4. StoneCulvert (2.2 x 1.6 x 1.1 m, deep skirt down to y = -1.35 m)
// ---------------------------------------------------------------------------
export class StoneCulvert {
    public readonly group = new THREE.Group();
    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    public constructor() {
        this.group.name = 'StoneCulvert';

        const parts: THREE.BufferGeometry[] = [];
        // Left & right deep abutment walls (-1.35 to 0.72 m)
        for (const sx of [-0.76, 0.76]) {
            parts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.68, 2.08, 1.56),
                    0x3c483b,
                    0x6a7368,
                    -1.35,
                    0.73,
                    makeMatrix(sx, -0.31, 0),
                ),
            );
        }

        // Stepped stone arch lintel bridging the drain channel
        parts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(2.2, 0.34, 1.62),
                0x526150,
                0x6f776e,
                0.68,
                1.02,
                makeMatrix(0, 0.85, 0),
            ),
            // Front & rear coping curbs (up to y = 1.1 m)
            bakeColoredPart(
                new THREE.BoxGeometry(2.26, 0.14, 0.22),
                0x4e684c,
                0x727a71,
                0.98,
                1.12,
                makeMatrix(0, 1.05, 0.72),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(2.26, 0.14, 0.22),
                0x4e684c,
                0x727a71,
                0.98,
                1.12,
                makeMatrix(0, 1.05, -0.72),
            ),
        );

        // Arch haunch blocks softening the culvert tunnel opening
        for (const sx of [-0.36, 0.36]) {
            parts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.24, 0.24, 1.56),
                    0x485546,
                    0x5e695c,
                    0.45,
                    0.72,
                    makeMatrix(sx, 0.6, 0, 0, 0, sx < 0 ? -0.45 : 0.45),
                ),
            );
        }

        const geo = mergeGeometryParts(parts);
        for (const p of parts) p.dispose();
        const mat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
            metalness: 0.03,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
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

// ---------------------------------------------------------------------------
// 5. TimberSluice (3.2 x 1.6 x 2.6 m, floodgate + rotating paddle wheel)
// ---------------------------------------------------------------------------
export class TimberSluice {
    public readonly group = new THREE.Group();
    private readonly paddlePivot = new THREE.Group();
    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    public constructor() {
        this.group.name = 'TimberSluice';

        // Draw Call 1: Heavy cedar floodgate frame, sluice boards & iron crank
        const frameParts: THREE.BufferGeometry[] = [];

        // Deep stone & cedar wing piers extending to y = -1.35 m
        for (const sx of [-1.42, 1.42]) {
            frameParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.42, 2.35, 1.52),
                    0x3e4b3d,
                    0x6a7368,
                    -1.35,
                    1.0,
                    makeMatrix(sx, -0.175, 0),
                ),
            );
        }

        // Main vertical cedar sluice posts (y = -1.35 to 2.55 m)
        for (const sx of [-1.14, 1.14]) {
            frameParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.22, 3.9, 0.22),
                    0x3c2d22,
                    0x6b5341,
                    -1.35,
                    2.55,
                    makeMatrix(sx, 0.6, 0),
                ),
            );
        }

        // Heavy top crossbeam & walkway deck
        frameParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(3.2, 0.24, 0.34),
                0x523f31,
                0x6f5744,
                2.36,
                2.6,
                makeMatrix(0, 2.48, 0),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(2.6, 0.12, 0.68),
                0x4c3a2d,
                0x664f3d,
                1.08,
                1.2,
                makeMatrix(0, 1.14, -0.34),
            ),
        );

        // Vertical wooden sluice gate boards
        for (let i = -3; i <= 3; i++) {
            frameParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.26, 2.1, 0.1),
                    0x3d2e23,
                    0x5e4939,
                    -1.1,
                    1.0,
                    makeMatrix(i * 0.29, -0.05, 0.04),
                ),
            );
        }

        // Iron winch gearbox & vertical threaded lift rod (no floating ring)
        frameParts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.042, 0.042, 1.55, 8),
                0x3b4240,
                0x5a6360,
                1.0,
                2.55,
                makeMatrix(0, 1.78, 0.06),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(0.32, 0.24, 0.28),
                0x3e4643,
                0x5c6662,
                2.52,
                2.78,
                makeMatrix(0, 2.66, 0.04),
            ),
            // Raised stone waterwheel support pier on the +X side
            bakeColoredPart(
                new THREE.BoxGeometry(0.34, 1.2, 0.42),
                0x414f40,
                0x6c7769,
                -0.06,
                1.14,
                makeMatrix(1.88, 0.54, 0.12),
            ),
        );

        const frameGeo = mergeGeometryParts(frameParts);
        const frameMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.85,
            metalness: 0.12,
        });
        const frameMesh = new THREE.Mesh(frameGeo, frameMat);
        frameMesh.castShadow = true;
        frameMesh.receiveShadow = true;
        this.group.add(frameMesh);
        this.ownedGeometries.push(frameGeo);
        this.ownedMaterials.push(frameMat);

        // Draw Call 2: Raised side-mounted spoked cedar waterwheel (y = 0.92, never buried in mud)
        this.paddlePivot.position.set(1.68, 0.92, 0.12);
        const wheelParts: THREE.BufferGeometry[] = [
            // Horizontal axle connecting sluice pier to wheel hub
            bakeColoredPart(
                new THREE.CylinderGeometry(0.085, 0.085, 0.62, 8),
                0x3f2f23,
                0x5c4737,
                -0.12,
                0.12,
                makeMatrix(0.04, 0, 0, 0, 0, Math.PI / 2),
            ),
            // Twin wooden wheel rims
            bakeColoredPart(
                new THREE.TorusGeometry(0.68, 0.045, 6, 16),
                0x4a382a,
                0x6e5542,
                -0.72,
                0.72,
                makeMatrix(-0.14, 0, 0, 0, Math.PI / 2, 0),
            ),
            bakeColoredPart(
                new THREE.TorusGeometry(0.68, 0.045, 6, 16),
                0x4a382a,
                0x6e5542,
                -0.72,
                0.72,
                makeMatrix(0.14, 0, 0, 0, Math.PI / 2, 0),
            ),
        ];
        // 8 radial spokes + horizontal bucket paddles
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            wheelParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.05, 1.32, 0.05),
                    0x473629,
                    0x634d3d,
                    -0.66,
                    0.66,
                    makeMatrix(0, 0, 0, a, 0, 0),
                ),
                bakeColoredPart(
                    new THREE.BoxGeometry(0.36, 0.05, 0.22),
                    0x3d2e23,
                    0x664f3e,
                    -0.72,
                    0.72,
                    makeMatrix(0, Math.sin(a) * 0.68, Math.cos(a) * 0.68, -a, 0, 0),
                ),
            );
        }
        const wheelGeo = mergeGeometryParts(wheelParts);
        const wheelMesh = new THREE.Mesh(wheelGeo, frameMat);
        wheelMesh.castShadow = true;
        this.paddlePivot.add(wheelMesh);
        this.group.add(this.paddlePivot);
        this.ownedGeometries.push(wheelGeo);
    }

    public update(dt: number, drainSpeed = 0.0): void {
        if (drainSpeed > 0.01) {
            this.paddlePivot.rotation.x += dt * drainSpeed;
        }
    }

    public dispose(): void {
        for (const g of this.ownedGeometries) g.dispose();
        for (const m of this.ownedMaterials) m.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}

// ---------------------------------------------------------------------------
// 6. ValleyArtifact (5 Collectible Artifact Variants + Floating Glint Ring)
// ---------------------------------------------------------------------------
export class ValleyArtifact {
    public readonly group = new THREE.Group();
    public readonly variant: ValleyArtifactVariant;

    private readonly glintRing: THREE.Mesh;
    private readonly glintMat: THREE.MeshBasicMaterial;
    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    public constructor(variant: ValleyArtifactVariant) {
        this.variant = variant;
        this.group.name = `ValleyArtifact_${variant}`;

        const parts: THREE.BufferGeometry[] = [];
        const accentParts: THREE.BufferGeometry[] = [];

        // Shared compact mossy stone/timber perch (-0.04 to 0.16 m)
        parts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.26, 0.31, 0.2, 7),
                0x4b5748,
                0x6f776e,
                -0.04,
                0.16,
                makeMatrix(0, 0.06, 0),
            ),
        );

        switch (variant) {
            case 'riceBowl':
                // Weathered cedar tray
                parts.push(
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.46, 0.04, 0.34),
                        0x4c3a2d,
                        0x6b5341,
                        0.16,
                        0.2,
                        makeMatrix(0, 0.18, 0),
                    ),
                    // Cracked glazed clay rice bowl
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.145, 0.075, 0.13, 10),
                        0x75858c,
                        0xdbe3e0,
                        0.2,
                        0.33,
                        makeMatrix(-0.04, 0.265, 0),
                    ),
                    // Bamboo chopsticks resting across rim
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.025, 0.025, 0.34, 5),
                        0x8ab368,
                        0xb8d48c,
                        0.31,
                        0.36,
                        makeMatrix(0.06, 0.34, 0.04, 0, 0.22, Math.PI / 2),
                    ),
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.025, 0.025, 0.34, 5),
                        0x8ab368,
                        0xb8d48c,
                        0.31,
                        0.36,
                        makeMatrix(0.06, 0.34, -0.02, 0, 0.14, Math.PI / 2),
                    ),
                );
                break;

            case 'rainCharm': {
                // Bent bamboo stake
                const stakeCurve = new THREE.QuadraticBezierCurve3(
                    new THREE.Vector3(-0.14, 0.14, 0),
                    new THREE.Vector3(-0.16, 0.56, 0),
                    new THREE.Vector3(0.08, 0.62, 0),
                );
                parts.push(
                    bakeColoredPart(
                        new THREE.TubeGeometry(stakeCurve, 10, 0.026, 6, false),
                        0x48753c,
                        0x7ab064,
                        0.14,
                        0.64,
                    ),
                    // Draped white-cloth weather charm head & skirt
                    bakeColoredPart(
                        new THREE.SphereGeometry(0.085, 8, 8),
                        0xd8e0dc,
                        0xf7faf8,
                        0.36,
                        0.54,
                        makeMatrix(0.06, 0.46, 0),
                    ),
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.045, 0.125, 0.22, 8),
                        0xc8d4cf,
                        0xf2f7f5,
                        0.18,
                        0.4,
                        makeMatrix(0.06, 0.3, 0),
                    ),
                );
                break;
            }

            case 'chalkSlate':
                // Mossy brick prop-back
                parts.push(
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.24, 0.16, 0.14),
                        0x5c473d,
                        0x7d6558,
                        0.16,
                        0.32,
                        makeMatrix(0, 0.24, -0.1),
                    ),
                    // Wooden frame
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.44, 0.34, 0.045),
                        0x543f2f,
                        0x785c45,
                        0.18,
                        0.52,
                        makeMatrix(0, 0.35, 0.03, -0.32, 0.08, 0),
                    ),
                    // Dark slate writing face
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.36, 0.26, 0.052),
                        0x2d343a,
                        0x3f4952,
                        0.2,
                        0.48,
                        makeMatrix(0, 0.35, 0.035, -0.32, 0.08, 0),
                    ),
                );
                // Faint pale-chalk scribbles
                accentParts.push(
                    bakeColoredPart(
                        new THREE.TorusGeometry(0.06, 0.012, 5, 10),
                        0xd8f5ef,
                        0xffffff,
                        0.3,
                        0.44,
                        makeMatrix(-0.05, 0.37, 0.065, -0.32, 0.08, 0),
                    ),
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.14, 0.018, 0.015),
                        0xd8f5ef,
                        0xffffff,
                        0.26,
                        0.32,
                        makeMatrix(0.05, 0.3, 0.085, -0.32, 0.08, 0.25),
                    ),
                );
                break;

            case 'pocketWatch': {
                // Low mossy cedar stump display perch
                parts.push(
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.24, 0.28, 0.16, 9),
                        0x3d2e22,
                        0x654d3b,
                        0.08,
                        0.24,
                        makeMatrix(0, 0.16, 0),
                    ),
                );
                // Tilted open gold-brass pocket watch (readable at orthographic angle)
                const tiltX = 0.48;
                accentParts.push(
                    // Outer gold-brass casing & beveled bezel ring
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.18, 0.175, 0.045, 16),
                        0x9a7a32,
                        0xe3c268,
                        0.2,
                        0.36,
                        makeMatrix(0, 0.29, 0.04, tiltX, 0, 0),
                    ),
                    bakeColoredPart(
                        new THREE.TorusGeometry(0.172, 0.022, 6, 16),
                        0xb5913e,
                        0xf4d882,
                        0.24,
                        0.38,
                        makeMatrix(0, 0.312, 0.052, Math.PI / 2 + tiltX, 0, 0),
                    ),
                    // Top winding crown & fob bow ring
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.028, 0.032, 0.05, 8),
                        0xb08a38,
                        0xf0d278,
                        0.34,
                        0.46,
                        makeMatrix(0, 0.39, -0.14, tiltX + Math.PI / 2, 0, 0),
                    ),
                    bakeColoredPart(
                        new THREE.TorusGeometry(0.048, 0.011, 5, 12),
                        0xba9642,
                        0xf5db88,
                        0.36,
                        0.5,
                        makeMatrix(0, 0.415, -0.185, tiltX, 0, 0),
                    ),
                    // Bright ivory-cream enamel dial face
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.148, 0.148, 0.012, 16),
                        0xf0e9d4,
                        0xfffdf2,
                        0.24,
                        0.36,
                        makeMatrix(0, 0.314, 0.05, tiltX, 0, 0),
                    ),
                    // Hour & minute clock hands frozen at dusk (6:20)
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.018, 0.012, 0.095),
                        0x22262e,
                        0x2c323d,
                        0.28,
                        0.38,
                        makeMatrix(0.022, 0.324, 0.048, tiltX, 0.65, 0),
                    ),
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.014, 0.012, 0.125),
                        0x22262e,
                        0x2c323d,
                        0.28,
                        0.38,
                        makeMatrix(-0.028, 0.326, 0.072, tiltX, -0.95, 0),
                    ),
                    // Open hinged brass lid angled cleanly to the side
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.165, 0.165, 0.02, 16),
                        0x9a7a32,
                        0xe3c268,
                        0.24,
                        0.52,
                        makeMatrix(0.24, 0.35, -0.02, tiltX, 0, -1.18),
                    ),
                    // Draped brass pocket chain loop resting beside the stump
                    bakeColoredPart(
                        new THREE.TorusGeometry(0.095, 0.012, 5, 14),
                        0xa88434,
                        0xe5c46a,
                        0.18,
                        0.26,
                        makeMatrix(-0.14, 0.255, 0.12, Math.PI / 2, 0, 0.4),
                    ),
                );
                break;
            }

            case 'pocketConsole':
                // Chunky pastel-slate handheld retro console (0.38 x 0.24 x 0.08 m)
                parts.push(
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.38, 0.08, 0.24),
                        0x6a7d8a,
                        0x9db4c4,
                        0.18,
                        0.36,
                        makeMatrix(0, 0.27, 0, 0.42, 0, 0),
                    ),
                    // D-pad cross on left
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.085, 0.025, 0.028),
                        0x36404a,
                        0x4b5866,
                        0.25,
                        0.35,
                        makeMatrix(-0.115, 0.3, 0.025, 0.42, 0, 0),
                    ),
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.028, 0.025, 0.085),
                        0x36404a,
                        0x4b5866,
                        0.25,
                        0.35,
                        makeMatrix(-0.115, 0.3, 0.025, 0.42, 0, 0),
                    ),
                    // Two round action buttons on right
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.026, 0.026, 0.024, 8),
                        0xc75c6a,
                        0xe87b89,
                        0.25,
                        0.36,
                        makeMatrix(0.105, 0.29, 0.045, 0.42, 0, 0),
                    ),
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.026, 0.026, 0.024, 8),
                        0xc75c6a,
                        0xe87b89,
                        0.25,
                        0.36,
                        makeMatrix(0.145, 0.315, -0.005, 0.42, 0, 0),
                    ),
                );
                // Recessed glowing teal LCD screen
                accentParts.push(
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.16, 0.02, 0.13),
                        0x48e6ce,
                        0xb6fff6,
                        0.27,
                        0.37,
                        makeMatrix(0, 0.315, -0.01, 0.42, 0, 0),
                    ),
                );
                break;
        }

        // Draw Call 1: Main artifact & perch
        const mainGeo = mergeGeometryParts(parts);
        for (const p of parts) p.dispose();
        const mainMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.78,
            metalness: 0.08,
        });
        const mainMesh = new THREE.Mesh(mainGeo, mainMat);
        mainMesh.castShadow = true;
        mainMesh.receiveShadow = true;
        this.group.add(mainMesh);
        this.ownedGeometries.push(mainGeo);
        this.ownedMaterials.push(mainMat);

        // Optional Draw Call 2: Metallic / glowing artifact details
        if (accentParts.length > 0) {
            const accentGeo = mergeGeometryParts(accentParts);
            for (const p of accentParts) p.dispose();
            const isConsole = variant === 'pocketConsole';
            const isWatch = variant === 'pocketWatch';
            const accentMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                emissive: isConsole ? 0x3ce6cc : isWatch ? 0x8a6b24 : 0x557770,
                emissiveIntensity: isConsole ? 0.95 : isWatch ? 0.22 : 0.18,
                roughness: isWatch ? 0.32 : 0.4,
                metalness: isWatch ? 0.72 : 0.12,
            });
            applyFogLightClearing(accentMat, 0.55);
            this.group.add(new THREE.Mesh(accentGeo, accentMat));
            this.ownedGeometries.push(accentGeo);
            this.ownedMaterials.push(accentMat);
        }

        // Floating golden-teal collectible glint ring (always visible = true)
        const glintGeo = new THREE.RingGeometry(0.28, 0.35, 18);
        glintGeo.rotateX(-Math.PI / 2);
        this.glintMat = new THREE.MeshBasicMaterial({
            color: 0xa6f7dc,
            transparent: true,
            opacity: 0.52,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        applyFogLightClearing(this.glintMat, 0.65);
        this.glintRing = new THREE.Mesh(glintGeo, this.glintMat);
        this.glintRing.position.set(0, 0.36, 0);
        this.group.add(this.glintRing);
        this.ownedGeometries.push(glintGeo);
        this.ownedMaterials.push(this.glintMat);
    }

    public update(_dt: number, elapsed: number, isCollected = false): void {
        if (isCollected) {
            this.glintMat.opacity = 0;
            this.glintRing.scale.setScalar(0.0001);
            return;
        }
        const pulse = 0.85 + 0.18 * Math.sin(elapsed * 2.8);
        this.glintRing.position.y = 0.34 + Math.sin(elapsed * 2.2) * 0.045;
        this.glintRing.rotation.y = elapsed * 0.9;
        this.glintRing.scale.setScalar(pulse);
        this.glintMat.opacity = 0.48 * pulse;
    }

    public dispose(): void {
        for (const g of this.ownedGeometries) g.dispose();
        for (const m of this.ownedMaterials) m.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}