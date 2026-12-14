import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';
import { applyFogLightClearing } from './MistField';

export type SunkenFarmhouseVariant = 'cottage' | 'longhouse';

export interface SunkenFarmhouseOptions {
    variant?: SunkenFarmhouseVariant;
}

function bakeWaterlinePart(
    raw: THREE.BufferGeometry,
    colorBottom: number,
    colorTop: number,
    yMin: number,
    yMax: number,
    matrix?: THREE.Matrix4,
    applyWaterlineDarkening = false,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (matrix) g.applyMatrix4(matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();

    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const cBot = new THREE.Color(colorBottom);
    const cTop = new THREE.Color(colorTop);
    const cAlgae = new THREE.Color(0x324536);
    const cTmp = new THREE.Color();
    const span = Math.max(0.001, yMax - yMin);

    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = THREE.MathUtils.clamp((y - yMin) / span, 0, 1);
        cTmp.copy(cBot).lerp(cTop, t);

        // Subtle algae/waterline darkening around y = 0.0 to 0.4 m and below
        if (applyWaterlineDarkening && y <= 0.48) {
            const band =
                y < 0.0
                    ? 0.42
                    : THREE.MathUtils.clamp(1 - Math.abs(y - 0.18) / 0.3, 0, 1) * 0.48;
            cTmp.lerp(cAlgae, band);
        }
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

export class SunkenFarmhouse {
    public readonly group = new THREE.Group();
    public readonly variant: SunkenFarmhouseVariant;

    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    public constructor(options: SunkenFarmhouseOptions = {}) {
        this.variant = options.variant ?? 'cottage';
        this.group.name = `SunkenFarmhouse_${this.variant}`;

        const wallParts: THREE.BufferGeometry[] = [];
        const roofParts: THREE.BufferGeometry[] = [];
        const windowParts: THREE.BufferGeometry[] = [];

        if (this.variant === 'cottage') {
            this.buildCottage(wallParts, roofParts, windowParts);
        } else {
            this.buildLonghouse(wallParts, roofParts, windowParts);
        }

        // 1. Cedar Timber, Plaster Walls & Deep Submerged Plinth (Draw Call 1)
        const wallGeo = mergeGeometryParts(wallParts);
        for (const p of wallParts) p.dispose();
        const wallMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.87,
            metalness: 0.02,
        });
        const wallMesh = new THREE.Mesh(wallGeo, wallMat);
        wallMesh.castShadow = true;
        wallMesh.receiveShadow = true;
        this.group.add(wallMesh);
        this.ownedGeometries.push(wallGeo);
        this.ownedMaterials.push(wallMat);

        // 2. Slate Roof Shingles (Draw Call 2)
        const roofGeo = mergeGeometryParts(roofParts);
        for (const p of roofParts) p.dispose();
        const roofMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.82,
            metalness: 0.06,
        });
        const roofMesh = new THREE.Mesh(roofGeo, roofMat);
        roofMesh.castShadow = true;
        roofMesh.receiveShadow = true;
        roofMesh.userData.winterRoof = 'farmhouse';
        this.group.add(roofMesh);
        this.ownedGeometries.push(roofGeo);
        this.ownedMaterials.push(roofMat);

        // 3. Warm Shuttered Windows (Draw Call 3)
        const windowGeo = mergeGeometryParts(windowParts);
        for (const p of windowParts) p.dispose();
        const windowMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            emissive: 0xd9923b,
            emissiveIntensity: 0.52,
            roughness: 0.42,
            metalness: 0.05,
        });
        applyFogLightClearing(windowMat, 0.35);
        const windowMesh = new THREE.Mesh(windowGeo, windowMat);
        this.group.add(windowMesh);
        this.ownedGeometries.push(windowGeo);
        this.ownedMaterials.push(windowMat);
    }

    private buildCottage(
        wallParts: THREE.BufferGeometry[],
        roofParts: THREE.BufferGeometry[],
        windowParts: THREE.BufferGeometry[],
    ): void {
        // Deep mossy stone plinth extending to y = -1.45 m for Deep Tide (-1.2 m)
        wallParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(4.1, 1.55, 3.05),
                0x3b473b,
                0x667063,
                -1.45,
                0.1,
                makeMatrix(0, -0.675, 0),
                true,
            ),
        );

        // Flooded front porch deck (+Z) & submerged cedar foundation stilts
        wallParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(4.2, 0.14, 0.9),
                0x473629,
                0x5e4939,
                -0.08,
                0.06,
                makeMatrix(0, -0.01, 1.52),
                true,
            ),
        );
        for (const px of [-1.85, -0.62, 0.62, 1.85]) {
            wallParts.push(
                bakeWaterlinePart(
                    new THREE.BoxGeometry(0.16, 1.48, 0.16),
                    0x37291f,
                    0x5b4636,
                    -1.45,
                    0.03,
                    makeMatrix(px, -0.71, 1.84),
                    true,
                ),
            );
        }

        // Main plaster-and-cedar cabin core (3.8 x 2.6 m, y = 0.08 to 1.82 m)
        wallParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(3.8, 1.76, 2.55),
                0x8a8272,
                0xbab09d,
                0.06,
                1.82,
                makeMatrix(0, 0.94, -0.15),
                true,
            ),
        );

        // Exterior weathered cedar timber corner & bay posts
        for (const px of [-1.92, -0.64, 0.64, 1.92]) {
            for (const pz of [-1.44, 1.14]) {
                wallParts.push(
                    bakeWaterlinePart(
                        new THREE.BoxGeometry(0.16, 1.82, 0.16),
                        0x473629,
                        0x6b5341,
                        0.04,
                        1.86,
                        makeMatrix(px, 0.95, pz),
                        true,
                    ),
                );
            }
        }
        // Porch roof support posts
        for (const px of [-1.85, 1.85]) {
            wallParts.push(
                bakeWaterlinePart(
                    new THREE.BoxGeometry(0.13, 1.66, 0.13),
                    0x473629,
                    0x6b5341,
                    0.02,
                    1.68,
                    makeMatrix(px, 0.85, 1.82),
                    true,
                ),
            );
        }
        // Horizontal timber belt rails & sliding door lattice mullions
        for (const ry of [0.32, 1.66]) {
            wallParts.push(
                bakeWaterlinePart(
                    new THREE.BoxGeometry(4.02, 0.12, 2.72),
                    0x4c3a2d,
                    0x6b5341,
                    ry - 0.06,
                    ry + 0.06,
                    makeMatrix(0, ry, -0.15),
                    true,
                ),
            );
        }
        // Sliding door vertical lattice slats on +Z facade
        for (let sx = -1.15; sx <= 1.15; sx += 0.23) {
            wallParts.push(
                bakeWaterlinePart(
                    new THREE.BoxGeometry(0.045, 1.24, 0.05),
                    0x4f3d2f,
                    0x69513f,
                    0.35,
                    1.6,
                    makeMatrix(sx, 0.98, 1.16),
                    true,
                ),
            );
        }

        // Warm shuttered windows on +Z, -X, +X
        windowParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(2.35, 1.18, 0.06),
                0xb38246,
                0xe0ba74,
                0.38,
                1.56,
                makeMatrix(0, 0.97, 1.13),
            ),
            bakeWaterlinePart(
                new THREE.BoxGeometry(0.06, 0.72, 1.12),
                0xb38246,
                0xe0ba74,
                0.65,
                1.37,
                makeMatrix(1.91, 1.02, -0.15),
            ),
            bakeWaterlinePart(
                new THREE.BoxGeometry(0.06, 0.72, 1.12),
                0xb38246,
                0xe0ba74,
                0.65,
                1.37,
                makeMatrix(-1.91, 1.02, -0.15),
            ),
        );

        // Pitched climbable shingle roof (ridge y = 2.6 m, low-slope walkable eaves 1.65-2.25 m)
        const pitch = 0.36; // gentle climbable slope (~20.6 deg)
        const slopeDepth = 2.18;
        // Front (+Z) and rear (-Z) roof planes
        roofParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(4.7, 0.16, slopeDepth),
                0x4e684c,
                0x363d44,
                1.65,
                2.56,
                makeMatrix(0, 2.08, 0.98, pitch, 0, 0),
            ),
            bakeWaterlinePart(
                new THREE.BoxGeometry(4.7, 0.16, slopeDepth),
                0x4e684c,
                0x363d44,
                1.65,
                2.56,
                makeMatrix(0, 2.08, -1.04, -pitch, 0, 0),
            ),
        );
        // Upturned corner eave trims & heavy ridge beam (y = 2.6 m)
        for (const sx of [-2.36, 2.36]) {
            roofParts.push(
                bakeWaterlinePart(
                    new THREE.BoxGeometry(0.18, 0.14, 0.42),
                    0x4e684c,
                    0x464d54,
                    1.68,
                    1.92,
                    makeMatrix(sx, 1.8, 1.98, -0.22, 0, 0),
                ),
                bakeWaterlinePart(
                    new THREE.BoxGeometry(0.18, 0.14, 0.42),
                    0x4e684c,
                    0x464d54,
                    1.68,
                    1.92,
                    makeMatrix(sx, 1.8, -2.04, 0.22, 0, 0),
                ),
            );
        }
        roofParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(4.86, 0.22, 0.28),
                0x2f353b,
                0x464d54,
                2.4,
                2.62,
                makeMatrix(0, 2.51, -0.03),
            ),
        );
    }

    private buildLonghouse(
        wallParts: THREE.BufferGeometry[],
        roofParts: THREE.BufferGeometry[],
        windowParts: THREE.BufferGeometry[],
    ): void {
        // Deep foundation skirt extending down to y = -1.45 m (5.8 x 3.0 m)
        wallParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(5.75, 1.55, 2.95),
                0x3b473b,
                0x667063,
                -1.45,
                0.1,
                makeMatrix(0, -0.675, 0),
                true,
            ),
        );

        // Flooded side veranda along +Z
        wallParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(5.8, 0.14, 0.72),
                0x473629,
                0x5e4939,
                -0.08,
                0.06,
                makeMatrix(0, -0.01, 1.48),
                true,
            ),
        );
        for (const px of [-2.7, -1.35, 0, 1.35, 2.7]) {
            wallParts.push(
                bakeWaterlinePart(
                    new THREE.BoxGeometry(0.15, 1.48, 0.15),
                    0x37291f,
                    0x5b4636,
                    -1.45,
                    0.03,
                    makeMatrix(px, -0.71, 1.74),
                    true,
                ),
            );
        }

        // Upper-tier wing (left, x = -2.8 to +0.55, taller walls up to y = 2.08 m)
        wallParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(3.35, 2.02, 2.48),
                0x8a8272,
                0xbab09d,
                0.06,
                2.08,
                makeMatrix(-1.12, 1.07, -0.08),
                true,
            ),
        );
        // Lower-tier wing (right, x = +0.55 to +2.8, walls up to y = 1.46 m)
        wallParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(2.3, 1.42, 2.38),
                0x857d6e,
                0xb0a694,
                0.06,
                1.48,
                makeMatrix(1.68, 0.77, -0.08),
                true,
            ),
        );

        // Timber bay framing posts
        const postXs = [-2.82, -1.7, -0.56, 0.56, 1.7, 2.82];
        for (const px of postXs) {
            const h = px <= 0.6 ? 2.1 : 1.5;
            for (const pz of [-1.34, 1.18]) {
                wallParts.push(
                    bakeWaterlinePart(
                        new THREE.BoxGeometry(0.15, h, 0.15),
                        0x473629,
                        0x6b5341,
                        0.04,
                        0.04 + h,
                        makeMatrix(px, 0.04 + h * 0.5, pz),
                        true,
                    ),
                );
            }
        }

        // Shuttered windows along +Z facade
        windowParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(2.1, 1.05, 0.06),
                0xb38246,
                0xe0ba74,
                0.48,
                1.53,
                makeMatrix(-1.12, 1.0, 1.17),
            ),
            bakeWaterlinePart(
                new THREE.BoxGeometry(1.45, 0.85, 0.06),
                0xb38246,
                0xe0ba74,
                0.4,
                1.25,
                makeMatrix(1.68, 0.82, 1.12),
            ),
        );

        // Twin-tier stepped roofs for chained Lunar Glides
        const pitch = 0.34;
        // Upper tier roof (x = -3.15 to +0.85, eaves ~2.05 m, ridge ~2.75 m)
        roofParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(4.0, 0.16, 2.02),
                0x4e684c,
                0x363d44,
                1.98,
                2.74,
                makeMatrix(-1.15, 2.35, 0.88, pitch, 0, 0),
            ),
            bakeWaterlinePart(
                new THREE.BoxGeometry(4.0, 0.16, 2.02),
                0x4e684c,
                0x363d44,
                1.98,
                2.74,
                makeMatrix(-1.15, 2.35, -1.04, -pitch, 0, 0),
            ),
            bakeWaterlinePart(
                new THREE.BoxGeometry(4.14, 0.2, 0.26),
                0x2f353b,
                0x464d54,
                2.6,
                2.82,
                makeMatrix(-1.15, 2.71, -0.08),
            ),
        );

        // Lower tier roof (x = +0.55 to +3.15, eaves ~1.42 m, ridge ~2.05 m)
        roofParts.push(
            bakeWaterlinePart(
                new THREE.BoxGeometry(2.65, 0.15, 1.92),
                0x4e684c,
                0x363d44,
                1.38,
                2.06,
                makeMatrix(1.85, 1.7, 0.84, pitch, 0, 0),
            ),
            bakeWaterlinePart(
                new THREE.BoxGeometry(2.65, 0.15, 1.92),
                0x4e684c,
                0x363d44,
                1.38,
                2.06,
                makeMatrix(1.85, 1.7, -1.0, -pitch, 0, 0),
            ),
            bakeWaterlinePart(
                new THREE.BoxGeometry(2.74, 0.18, 0.24),
                0x2f353b,
                0x464d54,
                1.92,
                2.12,
                makeMatrix(1.85, 2.02, -0.08),
            ),
        );
    }

    public getClimbSurfaceHeight(worldX: number, worldZ: number): number | null {
        const dx = worldX - this.group.position.x;
        const dz = worldZ - this.group.position.z;
        const yaw = this.group.rotation.y;
        const cos = Math.cos(-yaw);
        const sin = Math.sin(-yaw);
        const localX = dx * cos - dz * sin;
        const localZ = dx * sin + dz * cos;

        if (this.variant === 'cottage') {
            if (Math.abs(localX) > 2.35 || localZ < -2.06 || localZ > 2.0) {
                return null;
            }
            const distFromRidge = Math.abs(localZ + 0.03);
            const slopeH = 2.52 - distFromRidge * Math.tan(0.36);
            const clamped = THREE.MathUtils.clamp(slopeH, 1.65, 2.56);
            return this.group.position.y + clamped;
        }

        // Longhouse stepped twin-tier roof sampling
        const distFromRidge = Math.abs(localZ + 0.08);
        if (localX >= -3.15 && localX <= 0.85 && distFromRidge <= 1.88) {
            const slopeH = 2.74 - distFromRidge * Math.tan(0.34);
            const clamped = THREE.MathUtils.clamp(slopeH, 2.02, 2.78);
            return this.group.position.y + clamped;
        }
        if (localX > 0.85 && localX <= 3.18 && distFromRidge <= 1.8) {
            const slopeH = 2.06 - distFromRidge * Math.tan(0.34);
            const clamped = THREE.MathUtils.clamp(slopeH, 1.4, 2.1);
            return this.group.position.y + clamped;
        }
        return null;
    }

    public dispose(): void {
        for (const geo of this.ownedGeometries) geo.dispose();
        for (const mat of this.ownedMaterials) mat.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}