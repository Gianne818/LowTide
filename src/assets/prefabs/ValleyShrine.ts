import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';
import { applyFogLightClearing } from './MistField';

export interface ValleyShrineOptions {
    useOwnLight?: boolean;
    moonLevel?: number;
}

const EMBER_COUNT = 16;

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

export class ValleyShrine {
    public readonly group = new THREE.Group();
    public readonly shrineKind = 'valley' as const;

    private readonly accentMat: THREE.MeshStandardMaterial;
    private readonly basinWaterMat: THREE.MeshStandardMaterial;
    private readonly auraMat: THREE.MeshBasicMaterial;
    private readonly emberMesh: THREE.InstancedMesh;
    private readonly emberPhases = new Float32Array(EMBER_COUNT);
    private readonly emberRadii = new Float32Array(EMBER_COUNT);
    private readonly dummy = new THREE.Object3D();
    private readonly light: THREE.PointLight | null = null;

    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    private moonLevel: number;

    public constructor(options: ValleyShrineOptions = {}) {
        const useOwnLight = options.useOwnLight ?? true;
        this.moonLevel = options.moonLevel ?? 0;
        this.group.name = 'ValleyShrine';

        // 1. Mossy Valley Stone Dais, Basin & Central Monolith (Merged Draw Call 1)
        const stoneParts: THREE.BufferGeometry[] = [];

        // Two-stepped terrace dais (2.8 x 2.4 m, y = -0.05 to 0.42 m)
        stoneParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(2.8, 0.27, 2.4),
                0x4b5748,
                0x667063,
                -0.05,
                0.22,
                makeMatrix(0, 0.085, 0),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(2.36, 0.22, 1.98),
                0x536050,
                0x6f776e,
                0.2,
                0.42,
                makeMatrix(0, 0.31, -0.08),
            ),
        );

        // Recessed offering basin rim in front (+Z)
        for (const [bx, bz, bw, bd] of [
            [0, 0.48, 0.96, 0.14],
            [0, 1.02, 0.96, 0.14],
            [-0.42, 0.75, 0.14, 0.44],
            [0.42, 0.75, 0.14, 0.44],
        ] as const) {
            stoneParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(bw, 0.24, bd),
                    0x4e5c4c,
                    0x6f776e,
                    0.38,
                    0.62,
                    makeMatrix(bx, 0.5, bz),
                ),
            );
        }

        // Central moon-carved monolith pedestal & stele
        stoneParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(1.12, 0.26, 0.72),
                0x505d4e,
                0x6b7469,
                0.4,
                0.66,
                makeMatrix(0, 0.53, -0.42),
            ),
            bakeColoredPart(
                new THREE.CylinderGeometry(0.28, 0.42, 1.62, 6),
                0x546252,
                0x727a71,
                0.64,
                2.26,
                makeMatrix(0, 1.45, -0.45),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(0.18, 0.16, 0.24),
                0x5c695a,
                0x727a71,
                2.2,
                2.36,
                makeMatrix(0, 2.28, -0.45),
            ),
        );

        const stoneGeo = mergeGeometryParts(stoneParts);
        for (const p of stoneParts) p.dispose();
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
            metalness: 0.03,
        });
        const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        this.group.add(stoneMesh);
        this.ownedGeometries.push(stoneGeo);
        this.ownedMaterials.push(stoneMat);

        // 2. Weathered Cedar Sanctuary Frame & Swept Gable Roof (Merged Draw Call 2)
        const cedarParts: THREE.BufferGeometry[] = [];

        // Two gnarled miniature cedar posts flanking the sanctuary
        for (const sx of [-1, 1]) {
            const postCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(sx * 0.92, 0.36, -0.05),
                new THREE.Vector3(sx * 1.0, 1.25, -0.14),
                new THREE.Vector3(sx * 0.88, 2.15, -0.22),
                new THREE.Vector3(sx * 0.92, 2.75, -0.25),
            ]);
            cedarParts.push(
                bakeColoredPart(
                    new THREE.TubeGeometry(postCurve, 12, 0.125, 7, false),
                    0x473629,
                    0x6b5341,
                    0.36,
                    2.75,
                ),
            );
            // Rear brace posts
            cedarParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.14, 2.38, 0.14),
                    0x473629,
                    0x634d3d,
                    0.36,
                    2.74,
                    makeMatrix(sx * 0.86, 1.55, -0.82),
                ),
            );
        }

        // Sanctuary lintel beam & braided rope swag above alcove
        cedarParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(2.25, 0.15, 0.16),
                0x523f31,
                0x6b5341,
                2.58,
                2.74,
                makeMatrix(0, 2.66, -0.24),
            ),
        );
        const ropeCurve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(-0.92, 2.54, -0.12),
            new THREE.Vector3(0, 2.26, -0.06),
            new THREE.Vector3(0.92, 2.54, -0.12),
        );
        cedarParts.push(
            bakeColoredPart(
                new THREE.TubeGeometry(ropeCurve, 14, 0.055, 6, false),
                0x9c8256,
                0xc2a573,
                2.2,
                2.58,
            ),
        );

        // Swept timber gable roof (peaking at y = 3.6 m)
        const gablePitch = 0.46;
        cedarParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(1.56, 0.14, 1.72),
                0x4e684c,
                0x363d44,
                2.68,
                3.56,
                makeMatrix(-0.66, 3.12, -0.48, 0, 0, gablePitch),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(1.56, 0.14, 1.72),
                0x4e684c,
                0x363d44,
                2.68,
                3.56,
                makeMatrix(0.66, 3.12, -0.48, 0, 0, -gablePitch),
            ),
            // Ridge cap beam reaching y = 3.6 m
            bakeColoredPart(
                new THREE.BoxGeometry(0.24, 0.2, 1.92),
                0x2f353b,
                0x464d54,
                3.42,
                3.62,
                makeMatrix(0, 3.51, -0.48),
            ),
        );

        const cedarGeo = mergeGeometryParts(cedarParts);
        for (const p of cedarParts) p.dispose();
        const cedarMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.85,
            metalness: 0.03,
        });
        const cedarMesh = new THREE.Mesh(cedarGeo, cedarMat);
        cedarMesh.userData.winterRoof = 'gable';
        cedarMesh.castShadow = true;
        cedarMesh.receiveShadow = true;
        this.group.add(cedarMesh);
        this.ownedGeometries.push(cedarGeo);
        this.ownedMaterials.push(cedarMat);

        // 3. Moonlit Jade-Gold Accents (Crescent emblem + monolith moon inlay, Draw Call 3)
        const accentParts: THREE.BufferGeometry[] = [];
        // Crescent emblem suspended beneath the alcove lintel
        accentParts.push(
            bakeColoredPart(
                new THREE.TorusGeometry(0.22, 0.042, 6, 14, Math.PI * 1.35),
                0xd9bc68,
                0x8ff2dc,
                2.15,
                2.58,
                makeMatrix(0, 2.38, -0.05, 0, 0, -Math.PI * 0.18),
            ),
            // Carved moon disc inlay on front face of the central monolith
            bakeColoredPart(
                new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12),
                0x8ff2dc,
                0xf0dd98,
                1.42,
                1.82,
                makeMatrix(0, 1.62, -0.1, Math.PI / 2, 0, 0),
            ),
        );

        const accentGeo = mergeGeometryParts(accentParts);
        for (const p of accentParts) p.dispose();
        this.accentMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            emissive: 0x5be8cc,
            emissiveIntensity: 0.55,
            roughness: 0.32,
            metalness: 0.55,
        });
        applyFogLightClearing(this.accentMat, 0.65);
        const accentMesh = new THREE.Mesh(accentGeo, this.accentMat);
        this.group.add(accentMesh);
        this.ownedGeometries.push(accentGeo);
        this.ownedMaterials.push(this.accentMat);

        // Glowing offering basin water plane
        const basinGeo = new THREE.PlaneGeometry(0.74, 0.42);
        basinGeo.rotateX(-Math.PI / 2);
        this.basinWaterMat = new THREE.MeshStandardMaterial({
            color: 0x72d6c8,
            emissive: 0x3ce6cc,
            emissiveIntensity: 0.65,
            roughness: 0.2,
            metalness: 0.1,
        });
        applyFogLightClearing(this.basinWaterMat, 0.6);
        const basinMesh = new THREE.Mesh(basinGeo, this.basinWaterMat);
        basinMesh.position.set(0, 0.56, 0.75);
        this.group.add(basinMesh);
        this.ownedGeometries.push(basinGeo);
        this.ownedMaterials.push(this.basinWaterMat);

        // Translucent outer aura around the monolith moon disc
        const auraGeo = new THREE.SphereGeometry(0.46, 12, 10);
        this.auraMat = new THREE.MeshBasicMaterial({
            color: 0x7ff5df,
            transparent: true,
            opacity: 0.16,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        applyFogLightClearing(this.auraMat, 0.65);
        const auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
        auraMesh.position.set(0, 1.62, -0.12);
        this.group.add(auraMesh);
        this.ownedGeometries.push(auraGeo);
        this.ownedMaterials.push(this.auraMat);

        // 4. Pre-allocated InstancedMesh (16 rising soul-wisp embers around the basin)
        const emberGeo = new THREE.OctahedronGeometry(0.042, 0);
        const emberMat = new THREE.MeshBasicMaterial({
            color: 0xb6fff6,
            transparent: true,
            opacity: 0.82,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        applyFogLightClearing(emberMat, 0.7);
        this.emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, EMBER_COUNT);
        this.emberMesh.frustumCulled = false;
        for (let i = 0; i < EMBER_COUNT; i++) {
            this.emberPhases[i] = i / EMBER_COUNT;
            this.emberRadii[i] = 0.24 + (i % 4) * 0.12;
        }
        this.group.add(this.emberMesh);
        this.ownedGeometries.push(emberGeo);
        this.ownedMaterials.push(emberMat);

        // 5. Permanent PointLight (visible = true always)
        if (useOwnLight) {
            this.light = new THREE.PointLight(0x8ff5df, 1.4, 8.5, 1.7);
            this.light.position.set(0, 1.75, 0.45);
            this.group.add(this.light);
        }
    }

    public setMoonLevel(level: number): void {
        this.moonLevel = level;
    }

    public update(_dt: number, elapsed: number, isNight: boolean): void {
        const isResonant = this.moonLevel >= 4;
        const nightBoost = isNight ? 1.35 : 0.85;
        const resonanceBoost = isResonant ? 1.55 : 1.0;
        const pulse = 0.86 + 0.14 * Math.sin(elapsed * (isResonant ? 3.2 : 1.8));

        this.accentMat.emissiveIntensity = 0.55 * nightBoost * resonanceBoost * pulse;
        this.basinWaterMat.emissiveIntensity = 0.5 * nightBoost * resonanceBoost * pulse;
        this.auraMat.opacity = (isResonant ? 0.34 : 0.14) * nightBoost * pulse;

        if (this.light) {
            this.light.intensity = 1.25 * nightBoost * resonanceBoost * pulse;
        }

        // Animate 16 gently rising soul-wisp embers around the offering basin
        for (let i = 0; i < EMBER_COUNT; i++) {
            const basePhase = this.emberPhases[i] ?? 0;
            const radius = this.emberRadii[i] ?? 0.3;
            const cycle = (elapsed * 0.24 + basePhase) % 1;
            const angle = elapsed * 0.7 + i * 1.15;
            const x = Math.cos(angle) * radius;
            const z = 0.75 + Math.sin(angle) * radius * 0.65;
            const y = 0.58 + cycle * 1.45;
            const scale = Math.sin(cycle * Math.PI) * (isResonant ? 1.25 : 0.85);

            this.dummy.position.set(x, y, z);
            this.dummy.rotation.set(elapsed + i, elapsed * 1.4, 0);
            this.dummy.scale.setScalar(Math.max(0.0001, scale));
            this.dummy.updateMatrix();
            this.emberMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.emberMesh.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        for (const geo of this.ownedGeometries) geo.dispose();
        for (const mat of this.ownedMaterials) mat.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}