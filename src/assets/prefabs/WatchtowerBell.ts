import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';
import { applyFogLightClearing } from './MistField';

export interface WatchtowerBellOptions {
    useOwnLight?: boolean;
}

const DECK_HEIGHT = 2.85;
const DECK_HALF_EXTENT = 0.82;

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

export class WatchtowerBell {
    public readonly group = new THREE.Group();
    public readonly deckHeight = DECK_HEIGHT;

    private readonly bellPivot = new THREE.Group();
    private readonly shockwaveMesh: THREE.Mesh;
    private readonly shockwaveMat: THREE.MeshBasicMaterial;
    private readonly crestCoreMat: THREE.MeshStandardMaterial;
    private readonly crestAuraMat: THREE.MeshBasicMaterial;
    private readonly light: THREE.PointLight | null = null;

    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    private swingTime = -1;
    private swingAmplitude = 0;
    private shockwaveTime = -1;
    private unlockGlow = 0;

    public constructor(options: WatchtowerBellOptions = {}) {
        const useOwnLight = options.useOwnLight ?? true;
        this.group.name = 'WatchtowerBell';

        // 1. Cedar Timber & Stepped Mossy Stone Plinth (Merged Draw Call 1)
        const timberParts: THREE.BufferGeometry[] = [];

        // Stepped stone foundation plinth (-0.05 to 0.35 m)
        timberParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(1.9, 0.24, 1.9),
                0x4b5748,
                0x667063,
                -0.05,
                0.19,
                makeMatrix(0, 0.07, 0),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(1.72, 0.18, 1.72),
                0x546151,
                0x6f776e,
                0.17,
                0.35,
                makeMatrix(0, 0.26, 0),
            ),
        );

        // 4 slightly inward-tapering cedar corner posts (base -> deck)
        const postOffsets: ReadonlyArray<readonly [number, number]> = [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
        ];
        for (const [sx, sz] of postOffsets) {
            const leanX = -sz * 0.045;
            const leanZ = sx * 0.045;
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.13, 2.65, 0.13),
                    0x473629,
                    0x6b5341,
                    0.25,
                    2.9,
                    makeMatrix(sx * 0.72, 1.56, sz * 0.72, leanX, 0, leanZ),
                ),
            );
            // Upper roof support posts from deck to eave beam
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.11, 1.38, 0.11),
                    0x584333,
                    0x6b5341,
                    2.85,
                    4.23,
                    makeMatrix(sx * 0.66, 3.54, sz * 0.66),
                ),
            );
        }

        // Diagonal X-crossbeams on all 4 lower faces
        const braceLength = 2.05;
        for (const side of [-1, 1]) {
            // Front/back X-braces
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(braceLength, 0.08, 0.07),
                    0x4c3a2d,
                    0x644d3c,
                    0.55,
                    2.45,
                    makeMatrix(0, 1.5, side * 0.7, 0, 0, 0.76),
                ),
                bakeColoredPart(
                    new THREE.BoxGeometry(braceLength, 0.08, 0.07),
                    0x4c3a2d,
                    0x644d3c,
                    0.55,
                    2.45,
                    makeMatrix(0, 1.5, side * 0.7, 0, 0, -0.76),
                ),
            );
            // Left/right X-braces
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.07, 0.08, braceLength),
                    0x4c3a2d,
                    0x644d3c,
                    0.55,
                    2.45,
                    makeMatrix(side * 0.7, 1.5, 0, 0.76, 0, 0),
                ),
                bakeColoredPart(
                    new THREE.BoxGeometry(0.07, 0.08, braceLength),
                    0x4c3a2d,
                    0x644d3c,
                    0.55,
                    2.45,
                    makeMatrix(side * 0.7, 1.5, 0, -0.76, 0, 0),
                ),
            );
        }

        // Wooden ladder on +Z entry side, aligned directly with the +Z railing opening
        for (const lx of [-0.18, 0.18]) {
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.055, 2.55, 0.055),
                    0x473629,
                    0x68503e,
                    0.2,
                    2.75,
                    makeMatrix(lx, 1.48, 0.82, -0.08, 0, 0),
                ),
            );
        }
        for (let i = 0; i < 6; i++) {
            const ry = 0.55 + i * 0.36;
            const rz = 0.89 - i * 0.028;
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.38, 0.045, 0.045),
                    0x523f30,
                    0x6b5341,
                    ry - 0.03,
                    ry + 0.03,
                    makeMatrix(0, ry, rz),
                ),
            );
        }

        // Walkable planked deck at y = 2.85 m (1.6 x 1.6 m) + beveled edge beams
        timberParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(1.64, 0.12, 1.64),
                0x523f31,
                0x6b5341,
                2.73,
                2.85,
                makeMatrix(0, 2.79, 0),
            ),
        );
        for (let p = -2; p <= 2; p++) {
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(1.56, 0.04, 0.27),
                    0x5b4636,
                    0x735946,
                    2.81,
                    2.85,
                    makeMatrix(0, 2.83, p * 0.305),
                ),
            );
        }
        // Under-deck joists
        for (const jz of [-0.74, 0.74]) {
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(1.74, 0.14, 0.12),
                    0x473629,
                    0x5e4939,
                    2.62,
                    2.76,
                    makeMatrix(0, 2.69, jz),
                ),
            );
        }

        // Low 0.38 m slatted railing on 3 sides (-Z, -X, +X; open on +Z entry)
        // Back rail (-Z)
        timberParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(1.58, 0.06, 0.07),
                0x5b4636,
                0x6f5744,
                3.18,
                3.24,
                makeMatrix(0, 3.21, -0.76),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(1.58, 0.05, 0.06),
                0x523f31,
                0x67503e,
                2.98,
                3.03,
                makeMatrix(0, 3.01, -0.76),
            ),
        );
        // Side rails (-X and +X)
        for (const sx of [-1, 1]) {
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.07, 0.06, 1.56),
                    0x5b4636,
                    0x6f5744,
                    3.18,
                    3.24,
                    makeMatrix(sx * 0.76, 3.21, 0),
                ),
                bakeColoredPart(
                    new THREE.BoxGeometry(0.06, 0.05, 1.56),
                    0x523f31,
                    0x67503e,
                    2.98,
                    3.03,
                    makeMatrix(sx * 0.76, 3.01, 0),
                ),
            );
        }
        // Vertical railing balusters
        for (const bx of [-0.38, 0, 0.38]) {
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.05, 0.36, 0.05),
                    0x4f3d2f,
                    0x68503e,
                    2.85,
                    3.21,
                    makeMatrix(bx, 3.03, -0.76),
                ),
            );
        }
        for (const sx of [-1, 1]) {
            for (const bz of [-0.38, 0, 0.38]) {
                timberParts.push(
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.05, 0.36, 0.05),
                        0x4f3d2f,
                        0x68503e,
                        2.85,
                        3.21,
                        makeMatrix(sx * 0.76, 3.03, bz),
                    ),
                );
            }
        }

        // Upper belfry tie beams & ridge hanger beam (y = 4.22 m)
        for (const sz of [-0.66, 0.66]) {
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(1.52, 0.11, 0.11),
                    0x544032,
                    0x6b5341,
                    4.14,
                    4.26,
                    makeMatrix(0, 4.2, sz),
                ),
            );
        }
        for (const sx of [-0.66, 0.66]) {
            timberParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.11, 0.11, 1.52),
                    0x544032,
                    0x6b5341,
                    4.14,
                    4.26,
                    makeMatrix(sx, 4.2, 0),
                ),
            );
        }
        timberParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(1.48, 0.13, 0.13),
                0x4d3b2d,
                0x664f3d,
                4.18,
                4.31,
                makeMatrix(0, 4.25, 0),
            ),
        );

        const timberGeo = mergeGeometryParts(timberParts);
        for (const p of timberParts) p.dispose();
        const timberMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.87,
            metalness: 0.02,
        });
        const timberMesh = new THREE.Mesh(timberGeo, timberMat);
        timberMesh.castShadow = true;
        timberMesh.receiveShadow = true;
        this.group.add(timberMesh);
        this.ownedGeometries.push(timberGeo);
        this.ownedMaterials.push(timberMat);

        // 2. Pitched Gable Slate Shingle Roof (Merged Draw Call 2)
        const roofParts: THREE.BufferGeometry[] = [];
        const slopeAngle = 0.56; // ~32 deg gable pitch
        const slopeWidth = 1.38;
        // Left and right gable roof slopes (2.3 x 2.3 m overhang, peak at 4.9 m)
        roofParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(slopeWidth, 0.12, 2.32),
                0x4e684c,
                0x363d44,
                4.08,
                4.86,
                makeMatrix(-0.58, 4.46, 0, 0, 0, slopeAngle),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(slopeWidth, 0.12, 2.32),
                0x4e684c,
                0x363d44,
                4.08,
                4.86,
                makeMatrix(0.58, 4.46, 0, 0, 0, -slopeAngle),
            ),
        );
        // Stepped shingle course ribs for orthographic silhouette readability
        for (let c = 0; c < 3; c++) {
            const dist = 0.28 + c * 0.38;
            const ry = 4.74 - c * 0.24;
            roofParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.14, 0.06, 2.36),
                    0x4e684c,
                    0x464d54,
                    4.15,
                    4.82,
                    makeMatrix(-dist, ry, 0, 0, 0, slopeAngle),
                ),
                bakeColoredPart(
                    new THREE.BoxGeometry(0.14, 0.06, 2.36),
                    0x4e684c,
                    0x464d54,
                    4.15,
                    4.82,
                    makeMatrix(dist, ry, 0, 0, 0, -slopeAngle),
                ),
            );
        }
        // Heavy ridge cap beam peaking at y = 4.9 m
        roofParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(0.24, 0.18, 2.48),
                0x2f353b,
                0x464d54,
                4.74,
                4.92,
                makeMatrix(0, 4.83, 0),
            ),
        );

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
        this.group.add(roofMesh);
        this.ownedGeometries.push(roofGeo);
        this.ownedMaterials.push(roofMat);

        // 3. Weathered Hanging Bronze Bell (Draw Call 3, inside bellPivot at y = 4.22 m)
        this.bellPivot.position.set(0, 4.22, 0);
        const bellParts: THREE.BufferGeometry[] = [];
        // Hanging stem from crossbeam down to bell crown
        bellParts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.035, 0.045, 0.24, 8),
                0x5d7263,
                0x726a52,
                -0.24,
                0.0,
                makeMatrix(0, -0.12, 0),
            ),
            // Upper crown dome
            bakeColoredPart(
                new THREE.CylinderGeometry(0.11, 0.21, 0.16, 10),
                0x5d7263,
                0x6e806f,
                -0.38,
                -0.22,
                makeMatrix(0, -0.3, 0),
            ),
            // Main bell barrel (centered around world y = 3.85 m -> local y = -0.37)
            bakeColoredPart(
                new THREE.CylinderGeometry(0.21, 0.31, 0.38, 10),
                0x8b7b56,
                0x5d7263,
                -0.76,
                -0.38,
                makeMatrix(0, -0.57, 0),
            ),
            // Flared bronze sound bow rim
            bakeColoredPart(
                new THREE.CylinderGeometry(0.31, 0.37, 0.12, 10),
                0x99875e,
                0x687966,
                -0.88,
                -0.76,
                makeMatrix(0, -0.82, 0),
            ),
            // Striker clapper rod & ball
            bakeColoredPart(
                new THREE.CylinderGeometry(0.025, 0.025, 0.56, 6),
                0x4c594f,
                0x6f6853,
                -0.96,
                -0.4,
                makeMatrix(0, -0.68, 0),
            ),
            bakeColoredPart(
                new THREE.SphereGeometry(0.075, 8, 6),
                0x8b7b56,
                0x5d7263,
                -1.02,
                -0.88,
                makeMatrix(0, -0.95, 0),
            ),
        );
        const bellGeo = mergeGeometryParts(bellParts);
        for (const p of bellParts) p.dispose();
        const bellMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.38,
            metalness: 0.68,
        });
        const bellMesh = new THREE.Mesh(bellGeo, bellMat);
        bellMesh.castShadow = true;
        this.bellPivot.add(bellMesh);
        this.group.add(this.bellPivot);
        this.ownedGeometries.push(bellGeo);
        this.ownedMaterials.push(bellMat);

        // 4. Lock-State Indicator Crest on +Z front beam (core + translucent aura)
        const crestRingGeo = new THREE.TorusGeometry(0.14, 0.028, 6, 12);
        const crestRingMesh = new THREE.Mesh(crestRingGeo, bellMat);
        crestRingMesh.position.set(0, 2.69, 0.82);
        this.group.add(crestRingMesh);
        this.ownedGeometries.push(crestRingGeo);

        const crestCoreGeo = new THREE.OctahedronGeometry(0.085, 0);
        this.crestCoreMat = new THREE.MeshStandardMaterial({
            color: 0xffe08a,
            emissive: 0xffaa3b,
            emissiveIntensity: 0.08,
            roughness: 0.28,
            metalness: 0.1,
        });
        applyFogLightClearing(this.crestCoreMat, 0.65);
        const crestCoreMesh = new THREE.Mesh(crestCoreGeo, this.crestCoreMat);
        crestCoreMesh.position.set(0, 2.69, 0.84);
        this.group.add(crestCoreMesh);
        this.ownedGeometries.push(crestCoreGeo);
        this.ownedMaterials.push(this.crestCoreMat);

        const crestAuraGeo = new THREE.SphereGeometry(0.19, 10, 8);
        this.crestAuraMat = new THREE.MeshBasicMaterial({
            color: 0xffc978,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        applyFogLightClearing(this.crestAuraMat, 0.6);
        const crestAuraMesh = new THREE.Mesh(crestAuraGeo, this.crestAuraMat);
        crestAuraMesh.position.set(0, 2.69, 0.84);
        this.group.add(crestAuraMesh);
        this.ownedGeometries.push(crestAuraGeo);
        this.ownedMaterials.push(this.crestAuraMat);

        // 5. Expanding Pale-Teal Shockwave Ring (permanently visible = true, dormant via opacity = 0)
        const shockwaveGeo = new THREE.RingGeometry(0.55, 0.92, 24);
        shockwaveGeo.rotateX(-Math.PI / 2);
        this.shockwaveMat = new THREE.MeshBasicMaterial({
            color: 0x8ef5e8,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        applyFogLightClearing(this.shockwaveMat, 0.75);
        this.shockwaveMesh = new THREE.Mesh(shockwaveGeo, this.shockwaveMat);
        this.shockwaveMesh.position.set(0, 2.9, 0);
        this.shockwaveMesh.scale.setScalar(0.0001);
        this.group.add(this.shockwaveMesh);
        this.ownedGeometries.push(shockwaveGeo);
        this.ownedMaterials.push(this.shockwaveMat);

        // 6. Optional Permanent PointLight (always visible = true, dormant at intensity = 0)
        if (useOwnLight) {
            this.light = new THREE.PointLight(0xffc978, 0, 7.5, 1.8);
            this.light.position.set(0, 3.4, 0.45);
            this.group.add(this.light);
        }
    }

    public getClimbSurfaceHeight(worldX: number, worldZ: number): number | null {
        const dx = worldX - this.group.position.x;
        const dz = worldZ - this.group.position.z;
        const yaw = this.group.rotation.y;
        const cos = Math.cos(-yaw);
        const sin = Math.sin(-yaw);
        const localX = dx * cos - dz * sin;
        const localZ = dx * sin + dz * cos;

        if (
            Math.abs(localX) <= DECK_HALF_EXTENT &&
            Math.abs(localZ) <= DECK_HALF_EXTENT
        ) {
            return this.group.position.y + DECK_HEIGHT;
        }
        return null;
    }

    public triggerRing(): void {
        this.swingTime = 0;
        this.swingAmplitude = 0.52;
        this.shockwaveTime = 0;
    }

    public update(dt: number, elapsed: number, isUnlocked: boolean): void {
        // Smooth lock-state glow ramp
        const targetGlow = isUnlocked ? 1 : 0;
        this.unlockGlow += (targetGlow - this.unlockGlow) * Math.min(1, dt * 4.5);

        const pulse = 0.88 + 0.12 * Math.sin(elapsed * 2.8);
        let ringBoost = 0;

        // Bell swing decay
        if (this.swingTime >= 0) {
            this.swingTime += dt;
            const decay = Math.exp(-this.swingTime * 1.15);
            this.bellPivot.rotation.x =
                Math.sin(this.swingTime * 6.8) * this.swingAmplitude * decay;
            ringBoost = decay * 1.4;
            if (decay < 0.008) {
                this.swingTime = -1;
                this.bellPivot.rotation.x = 0;
            }
        } else {
            // Subtle ambient valley breeze sway
            this.bellPivot.rotation.x = Math.sin(elapsed * 1.1) * 0.018;
        }

        // Expanding shockwave ring pulse
        if (this.shockwaveTime >= 0) {
            this.shockwaveTime += dt;
            const duration = 1.65;
            const t = this.shockwaveTime / duration;
            if (t >= 1) {
                this.shockwaveTime = -1;
                this.shockwaveMat.opacity = 0;
                this.shockwaveMesh.scale.setScalar(0.0001);
            } else {
                const eased = 1 - (1 - t) * (1 - t);
                const radiusScale = 0.8 + eased * 11.5;
                this.shockwaveMesh.scale.set(radiusScale, 1, radiusScale);
                this.shockwaveMat.opacity = (1 - t) * (1 - t) * 0.72;
            }
        }

        // Crest indicator & light intensity
        this.crestCoreMat.emissiveIntensity =
            0.06 + this.unlockGlow * (1.15 * pulse + ringBoost);
        this.crestAuraMat.opacity = this.unlockGlow * (0.34 * pulse + ringBoost * 0.2);

        if (this.light) {
            this.light.intensity =
                this.unlockGlow * (1.85 * pulse) + ringBoost * 2.4;
        }
    }

    public dispose(): void {
        for (const geo of this.ownedGeometries) geo.dispose();
        for (const mat of this.ownedMaterials) mat.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}