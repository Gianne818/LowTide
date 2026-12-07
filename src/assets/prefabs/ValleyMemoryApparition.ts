import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';
import { applyFogLightClearing } from './MistField';

export type ValleyMemoryVariant =
    | 'riceBowl'
    | 'rainCharm'
    | 'chalkSlate'
    | 'pocketWatch'
    | 'pocketConsole';

export interface ValleyMemoryApparitionOptions {
    useOwnLight?: boolean;
}

const WISP_COUNT = 12;
const DURATION = 5.5;
const FADE_IN = 0.85;
const FADE_OUT = 1.1;
const DORMANT_SCALE = 0.0001;

function prepPart(
    raw: THREE.BufferGeometry,
    matrix?: THREE.Matrix4,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (matrix) g.applyMatrix4(matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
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

export class ValleyMemoryApparition {
    public readonly group = new THREE.Group();

    private readonly spiritMat: THREE.MeshStandardMaterial;
    private readonly sealMat: THREE.MeshBasicMaterial;
    private readonly outerSealMesh: THREE.Mesh;
    private readonly innerSealMesh: THREE.Mesh;
    private readonly wispMesh: THREE.InstancedMesh;
    private readonly light: THREE.PointLight | null = null;
    private readonly dummy = new THREE.Object3D();

    private readonly vignetteGroups: Record<ValleyMemoryVariant, THREE.Group>;
    private readonly animatedPivots: Partial<Record<ValleyMemoryVariant, THREE.Group>> = {};

    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    private activeVariant: ValleyMemoryVariant | null = null;
    private playTime = -1;

    public constructor(options: ValleyMemoryApparitionOptions = {}) {
        const useOwnLight = options.useOwnLight ?? true;
        this.group.name = 'ValleyMemoryApparition';
        // Permanently mounted with visible = true, dormant via scale & opacity = 0
        this.group.scale.setScalar(DORMANT_SCALE);

        // 1. Primary Spectral Spirit Material (exact match to KitsuneShrineMaiden.ts)
        this.spiritMat = new THREE.MeshStandardMaterial({
            color: 0xb6fff6,
            emissive: 0x3ce6cc,
            emissiveIntensity: 1.15,
            transparent: true,
            opacity: 0,
            roughness: 0.25,
            metalness: 0.05,
            depthWrite: false,
        });
        applyFogLightClearing(this.spiritMat, 0.7);
        this.ownedMaterials.push(this.spiritMat);

        // 2. Rotating Concentric Ground Spirit Seal
        this.sealMat = new THREE.MeshBasicMaterial({
            color: 0x8ef5e8,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        applyFogLightClearing(this.sealMat, 0.7);
        this.ownedMaterials.push(this.sealMat);

        const outerRingGeo = new THREE.RingGeometry(0.76, 0.88, 28);
        outerRingGeo.rotateX(-Math.PI / 2);
        this.outerSealMesh = new THREE.Mesh(outerRingGeo, this.sealMat);
        this.outerSealMesh.position.y = 0.03;
        this.group.add(this.outerSealMesh);
        this.ownedGeometries.push(outerRingGeo);

        const innerRingGeo = new THREE.RingGeometry(0.42, 0.5, 20);
        innerRingGeo.rotateX(-Math.PI / 2);
        this.innerSealMesh = new THREE.Mesh(innerRingGeo, this.sealMat);
        this.innerSealMesh.position.y = 0.035;
        this.group.add(this.innerSealMesh);
        this.ownedGeometries.push(innerRingGeo);

        // 3. Orbiting Spirit Wisps (12 pre-allocated InstancedMesh motes)
        const wispGeo = new THREE.OctahedronGeometry(0.06, 0);
        const wispMat = new THREE.MeshBasicMaterial({
            color: 0xb6fff6,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        applyFogLightClearing(wispMat, 0.7);
        this.wispMesh = new THREE.InstancedMesh(wispGeo, wispMat, WISP_COUNT);
        this.wispMesh.frustumCulled = false;

        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        for (let i = 0; i < WISP_COUNT; i++) {
            this.wispMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.wispMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.wispMesh);
        this.ownedGeometries.push(wispGeo);
        this.ownedMaterials.push(wispMat);

        // 4. Pre-built 5 Lightweight Silhouette Vignettes (dormant at scale 0.0001)
        this.vignetteGroups = {
            riceBowl: this.buildRiceBowlVignette(),
            rainCharm: this.buildRainCharmVignette(),
            chalkSlate: this.buildChalkSlateVignette(),
            pocketWatch: this.buildPocketWatchVignette(),
            pocketConsole: this.buildPocketConsoleVignette(),
        };

        for (const key of Object.keys(this.vignetteGroups) as ValleyMemoryVariant[]) {
            const vg = this.vignetteGroups[key];
            vg.scale.setScalar(DORMANT_SCALE);
            this.group.add(vg);
        }

        // 5. Permanent Dormant PointLight (visible = true always)
        if (useOwnLight) {
            this.light = new THREE.PointLight(0x62f2dd, 0, 6.5, 1.8);
            this.light.position.set(0, 1.1, 0);
            this.group.add(this.light);
        }
    }

    private createSpiritMesh(parts: THREE.BufferGeometry[]): THREE.Mesh {
        const geo = mergeGeometryParts(parts);
        for (const p of parts) p.dispose();
        this.ownedGeometries.push(geo);
        return new THREE.Mesh(geo, this.spiritMat);
    }

    // Vignette 1: Seated spectral farmer lifting a steaming tea cup
    private buildRiceBowlVignette(): THREE.Group {
        const g = new THREE.Group();
        const baseParts = [
            // Seated crossed legs / robe base
            prepPart(
                new THREE.CylinderGeometry(0.24, 0.34, 0.34, 8),
                makeMatrix(0, 0.17, 0),
            ),
            // Torso
            prepPart(
                new THREE.CylinderGeometry(0.16, 0.22, 0.5, 8),
                makeMatrix(0, 0.56, -0.02),
            ),
            // Head & broad woven straw hat brim
            prepPart(
                new THREE.SphereGeometry(0.145, 8, 8),
                makeMatrix(0, 0.96, 0),
            ),
            prepPart(
                new THREE.CylinderGeometry(0.05, 0.36, 0.14, 10),
                makeMatrix(0, 1.1, 0),
            ),
        ];
        g.add(this.createSpiritMesh(baseParts));

        // Animated lifting arm + cup pivot
        const armPivot = new THREE.Group();
        armPivot.position.set(0.14, 0.68, 0.06);
        const armParts = [
            prepPart(
                new THREE.CylinderGeometry(0.045, 0.055, 0.34, 6),
                makeMatrix(-0.04, -0.08, 0.14, 1.15, 0, 0.25),
            ),
            // Tea cup
            prepPart(
                new THREE.CylinderGeometry(0.065, 0.048, 0.09, 8),
                makeMatrix(-0.1, 0.0, 0.28),
            ),
        ];
        armPivot.add(this.createSpiritMesh(armParts));
        g.add(armPivot);
        this.animatedPivots.riceBowl = armPivot;
        return g;
    }

    // Vignette 2: Small child gazing upward under a spectral umbrella/eave
    private buildRainCharmVignette(): THREE.Group {
        const g = new THREE.Group();
        const childParts = [
            // Child cloak body
            prepPart(
                new THREE.CylinderGeometry(0.11, 0.22, 0.62, 8),
                makeMatrix(0, 0.31, 0),
            ),
            // Head tilted upward
            prepPart(
                new THREE.SphereGeometry(0.135, 8, 8),
                makeMatrix(0, 0.74, 0.02, -0.35, 0, 0),
            ),
        ];
        g.add(this.createSpiritMesh(childParts));

        // Gently bobbing spectral umbrella
        const umbrellaPivot = new THREE.Group();
        umbrellaPivot.position.set(0.12, 0.56, 0.04);
        const umbrellaParts = [
            prepPart(
                new THREE.CylinderGeometry(0.025, 0.025, 0.78, 6),
                makeMatrix(0, 0.36, 0, 0, 0, 0.1),
            ),
            prepPart(
                new THREE.CylinderGeometry(0.04, 0.48, 0.2, 10),
                makeMatrix(-0.04, 0.72, 0, 0, 0, 0.1),
            ),
        ];
        umbrellaPivot.add(this.createSpiritMesh(umbrellaParts));
        g.add(umbrellaPivot);
        this.animatedPivots.rainCharm = umbrellaPivot;
        return g;
    }

    // Vignette 3: Child kneeling beside a glowing chalk drawing on the ground seal
    private buildChalkSlateVignette(): THREE.Group {
        const g = new THREE.Group();
        const parts = [
            // Kneeling legs
            prepPart(
                new THREE.BoxGeometry(0.26, 0.18, 0.34),
                makeMatrix(-0.12, 0.09, -0.14),
            ),
            // Leaning torso
            prepPart(
                new THREE.CylinderGeometry(0.12, 0.16, 0.42, 8),
                makeMatrix(-0.1, 0.34, -0.06, 0.45, 0, 0),
            ),
            // Head looking down at drawing
            prepPart(
                new THREE.SphereGeometry(0.13, 8, 8),
                makeMatrix(-0.08, 0.58, 0.08),
            ),
            // Glowing chalk star / house outline on ground seal
            prepPart(
                new THREE.TorusGeometry(0.18, 0.022, 5, 10),
                makeMatrix(0.16, 0.05, 0.18, Math.PI / 2, 0, 0),
            ),
        ];
        g.add(this.createSpiritMesh(parts));

        const handPivot = new THREE.Group();
        handPivot.position.set(0.02, 0.36, 0.04);
        handPivot.add(
            this.createSpiritMesh([
                prepPart(
                    new THREE.CylinderGeometry(0.032, 0.042, 0.32, 6),
                    makeMatrix(0.06, -0.14, 0.08, 0.5, 0, -0.35),
                ),
            ]),
        );
        g.add(handPivot);
        this.animatedPivots.chalkSlate = handPivot;
        return g;
    }

    // Vignette 4: Mill keeper standing, checking held watch & looking to horizon
    private buildPocketWatchVignette(): THREE.Group {
        const g = new THREE.Group();
        const bodyParts = [
            // Long coat silhouette
            prepPart(
                new THREE.CylinderGeometry(0.16, 0.27, 0.98, 8),
                makeMatrix(0, 0.49, 0),
            ),
            // Shoulders
            prepPart(
                new THREE.BoxGeometry(0.42, 0.14, 0.2),
                makeMatrix(0, 0.94, 0),
            ),
            // Arm holding pocket watch out front
            prepPart(
                new THREE.CylinderGeometry(0.042, 0.05, 0.36, 6),
                makeMatrix(0.18, 0.84, 0.16, 1.2, 0, -0.15),
            ),
            // Held watch disc
            prepPart(
                new THREE.CylinderGeometry(0.075, 0.075, 0.025, 10),
                makeMatrix(0.16, 0.8, 0.36, 0.35, 0, 0),
            ),
        ];
        g.add(this.createSpiritMesh(bodyParts));

        // Gently turning head looking from watch toward horizon
        const headPivot = new THREE.Group();
        headPivot.position.set(0, 1.12, 0);
        headPivot.add(
            this.createSpiritMesh([
                prepPart(new THREE.SphereGeometry(0.14, 8, 8)),
                prepPart(
                    new THREE.CylinderGeometry(0.14, 0.2, 0.07, 8),
                    makeMatrix(0, 0.1, 0),
                ),
            ]),
        );
        g.add(headPivot);
        this.animatedPivots.pocketWatch = headPivot;
        return g;
    }

    // Vignette 5: Two seated friend silhouettes leaning close over a glowing handheld screen
    private buildPocketConsoleVignette(): THREE.Group {
        const g = new THREE.Group();
        const parts = [
            // Left friend seated
            prepPart(
                new THREE.CylinderGeometry(0.13, 0.21, 0.56, 8),
                makeMatrix(-0.24, 0.28, -0.04, 0.16, 0, -0.18),
            ),
            prepPart(
                new THREE.SphereGeometry(0.125, 8, 8),
                makeMatrix(-0.18, 0.66, 0.04),
            ),
            // Right friend seated leaning inward
            prepPart(
                new THREE.CylinderGeometry(0.13, 0.21, 0.54, 8),
                makeMatrix(0.24, 0.27, -0.04, 0.16, 0, 0.18),
            ),
            prepPart(
                new THREE.SphereGeometry(0.125, 8, 8),
                makeMatrix(0.18, 0.65, 0.04),
            ),
        ];
        g.add(this.createSpiritMesh(parts));

        // Tiny glowing handheld console pulsing gently between them
        const screenPivot = new THREE.Group();
        screenPivot.position.set(0, 0.36, 0.22);
        screenPivot.add(
            this.createSpiritMesh([
                prepPart(
                    new THREE.BoxGeometry(0.18, 0.05, 0.12),
                    makeMatrix(0, 0, 0, 0.45, 0, 0),
                ),
            ]),
        );
        g.add(screenPivot);
        this.animatedPivots.pocketConsole = screenPivot;
        return g;
    }

    public isActive(): boolean {
        return this.activeVariant !== null && this.playTime >= 0;
    }

    public playAt(
        variant: ValleyMemoryVariant,
        x: number,
        y: number,
        z: number,
        yaw = 0,
    ): void {
        // Collapse all pre-built vignettes to dormant scale (zero .visible toggles)
        for (const key of Object.keys(this.vignetteGroups) as ValleyMemoryVariant[]) {
            this.vignetteGroups[key].scale.setScalar(DORMANT_SCALE);
        }

        this.activeVariant = variant;
        this.playTime = 0;

        this.group.position.set(x, y, z);
        this.group.rotation.y = yaw;
        this.group.scale.setScalar(1);
        this.vignetteGroups[variant].scale.setScalar(1);
    }

    public update(dt: number, elapsed: number): void {
        if (this.activeVariant === null || this.playTime < 0) return;

        this.playTime += dt;
        if (this.playTime >= DURATION) {
            this.playTime = -1;
            const finished = this.activeVariant;
            this.activeVariant = null;

            this.vignetteGroups[finished].scale.setScalar(DORMANT_SCALE);
            this.group.scale.setScalar(DORMANT_SCALE);
            this.spiritMat.opacity = 0;
            this.sealMat.opacity = 0;
            if (this.light) this.light.intensity = 0;

            this.dummy.scale.set(0, 0, 0);
            this.dummy.updateMatrix();
            for (let i = 0; i < WISP_COUNT; i++) {
                this.wispMesh.setMatrixAt(i, this.dummy.matrix);
            }
            this.wispMesh.instanceMatrix.needsUpdate = true;
            return;
        }

        // Smooth fade-in -> hold -> fade-out envelope (~5.5 s)
        let env = 1;
        if (this.playTime < FADE_IN) {
            const t = this.playTime / FADE_IN;
            env = t * t * (3 - 2 * t);
        } else if (this.playTime > DURATION - FADE_OUT) {
            const t = (DURATION - this.playTime) / FADE_OUT;
            env = t * t * (3 - 2 * t);
        }

        const shimmer = 0.92 + 0.08 * Math.sin(elapsed * 4.5);
        this.spiritMat.opacity = env * 0.62 * shimmer;
        this.sealMat.opacity = env * 0.55 * shimmer;
        if (this.light) {
            this.light.intensity = env * 1.9 * shimmer;
        }

        // Counter-rotate ground spirit seals
        this.outerSealMesh.rotation.y = elapsed * 0.45;
        this.innerSealMesh.rotation.y = -elapsed * 0.8;

        // Gentle per-vignette pose animation
        const pivot = this.animatedPivots[this.activeVariant];
        if (pivot) {
            switch (this.activeVariant) {
                case 'riceBowl':
                    pivot.rotation.x = -0.18 + Math.sin(this.playTime * 1.6) * 0.16;
                    break;
                case 'rainCharm':
                    pivot.position.y = 0.56 + Math.sin(this.playTime * 2.1) * 0.035;
                    pivot.rotation.z = Math.sin(this.playTime * 1.3) * 0.07;
                    break;
                case 'chalkSlate':
                    pivot.rotation.y = Math.sin(this.playTime * 3.4) * 0.22;
                    break;
                case 'pocketWatch':
                    pivot.rotation.x = -0.12 + Math.sin(this.playTime * 1.1) * 0.18;
                    pivot.rotation.y = Math.sin(this.playTime * 0.85) * 0.28;
                    break;
                case 'pocketConsole':
                    pivot.position.y = 0.36 + Math.sin(this.playTime * 2.8) * 0.02;
                    break;
            }
        }

        // Orbiting spirit wisps
        for (let i = 0; i < WISP_COUNT; i++) {
            const angle = elapsed * 0.95 + (i / WISP_COUNT) * Math.PI * 2;
            const radius = 0.56 + (i % 3) * 0.16;
            const height = 0.22 + ((elapsed * 0.32 + i * 0.19) % 1.15);
            const scale = env * (0.65 + 0.35 * Math.sin(elapsed * 3.2 + i));

            this.dummy.position.set(
                Math.cos(angle) * radius,
                height,
                Math.sin(angle) * radius,
            );
            this.dummy.rotation.set(elapsed * 2 + i, elapsed * 1.5, 0);
            this.dummy.scale.setScalar(Math.max(0.0001, scale));
            this.dummy.updateMatrix();
            this.wispMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.wispMesh.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        for (const g of this.ownedGeometries) g.dispose();
        for (const m of this.ownedMaterials) m.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}