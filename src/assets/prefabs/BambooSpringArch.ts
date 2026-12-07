import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';
import { applyFogLightClearing } from './MistField';

export interface BambooSpringArchOptions {
    yaw?: number;
    launchSpeed?: number;
    launchUpward?: number;
}

export interface JumpPadTrigger {
    x: number;
    y: number;
    z: number;
    radius: number;
    halfWidth: number;
    halfLength: number;
    yaw: number;
    forwardDir: THREE.Vector3;
    launchSpeed: number;
    launchUpward: number;
    onTrigger: () => void;
}

const MOTE_COUNT = 12;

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

export class BambooSpringArch {
    public readonly group = new THREE.Group();
    public readonly launchForwardDir = new THREE.Vector3(0, 0, 1);
    public readonly triggerRadius = 1.15;

    private readonly plankGroup = new THREE.Group();
    private readonly ribbonPivotLeft = new THREE.Group();
    private readonly ribbonPivotRight = new THREE.Group();
    private readonly moteMesh: THREE.InstancedMesh;
    private readonly moteVelocities = new Float32Array(MOTE_COUNT * 3);
    private readonly motePositions = new Float32Array(MOTE_COUNT * 3);
    private readonly moteAges = new Float32Array(MOTE_COUNT);
    private readonly moteLifetimes = new Float32Array(MOTE_COUNT);
    private readonly dummy = new THREE.Object3D();

    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    private readonly launchSpeed: number;
    private readonly launchUpward: number;
    private bounceTime = -1;

    public constructor(options: BambooSpringArchOptions = {}) {
        this.group.name = 'BambooSpringArch';
        const yaw = options.yaw ?? 0;
        this.launchSpeed = options.launchSpeed ?? 11.5;
        this.launchUpward = options.launchUpward ?? 7.8;

        this.group.rotation.y = yaw;
        this.launchForwardDir.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();

        // 1. Mossy Stone Culvert Abutments + Launch Guide Posts (Merged Draw Call 1)
        const stoneParts: THREE.BufferGeometry[] = [];
        for (const zPos of [-1.1, 1.1]) {
            // Main lower culvert block (-0.05 to 0.24 m)
            stoneParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(1.42, 0.3, 0.42),
                    0x465444,
                    0x6a7568,
                    -0.05,
                    0.25,
                    makeMatrix(0, 0.1, zPos),
                ),
                // Beveled upper coping ledge (0.22 to 0.32 m)
                bakeColoredPart(
                    new THREE.BoxGeometry(1.32, 0.1, 0.32),
                    0x5c6959,
                    0x798276,
                    0.22,
                    0.32,
                    makeMatrix(0, 0.27, zPos),
                ),
            );
            // Corner timber/stone bridge bollards framing the arch
            for (const xSide of [-0.66, 0.66]) {
                const postH = zPos > 0 ? 0.68 : 0.46;
                stoneParts.push(
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.065, 0.08, postH, 6),
                        0x4a382b,
                        0x735946,
                        0.2,
                        0.2 + postH,
                        makeMatrix(xSide, 0.2 + postH * 0.5, zPos),
                    ),
                );
            }
        }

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

        // 2. Sprung Bamboo Arch Deck (Merged Draw Call 2 inside plankGroup)
        const bambooParts: THREE.BufferGeometry[] = [];
        const poleXs = [-0.5, -0.25, 0, 0.25, 0.5];

        for (const px of poleXs) {
            const curve = new THREE.QuadraticBezierCurve3(
                new THREE.Vector3(px, 0.22, -1.1),
                new THREE.Vector3(px, 1.22, 0),
                new THREE.Vector3(px, 0.22, 1.1),
            );
            bambooParts.push(
                bakeColoredPart(
                    new THREE.TubeGeometry(curve, 14, 0.068, 7, false),
                    0x48753c,
                    0x6ea35a,
                    0.2,
                    0.74,
                ),
            );

            // Pale segmented bamboo nodes along each arched stalk
            for (const t of [0.16, 0.34, 0.5, 0.66, 0.84]) {
                const pt = curve.getPoint(t);
                const tangent = curve.getTangent(t);
                const pitch = -Math.asin(THREE.MathUtils.clamp(tangent.y, -1, 1));
                bambooParts.push(
                    bakeColoredPart(
                        new THREE.CylinderGeometry(0.078, 0.078, 0.036, 7),
                        0x87b36b,
                        0x9bc47e,
                        pt.y - 0.04,
                        pt.y + 0.04,
                        makeMatrix(pt.x, pt.y, pt.z, Math.PI / 2 + pitch, 0, 0),
                    ),
                );
            }
        }

        // 3 transverse rattan/hemp binding bands
        const bandSpec: ReadonlyArray<readonly [number, number, number]> = [
            [-0.72, 0.5, -0.34],
            [0, 0.72, 0],
            [0.72, 0.5, 0.34],
        ];
        for (const [bz, by, pitch] of bandSpec) {
            bambooParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(1.24, 0.145, 0.095),
                    0xa6895a,
                    0xc2a573,
                    by - 0.08,
                    by + 0.08,
                    makeMatrix(0, by, bz, pitch, 0, 0),
                ),
            );
        }

        // Pale-gold directional chevron motif at +Z launch lip
        const chevronSpecs: ReadonlyArray<readonly [number, number, number]> = [
            [0.44, 0.64, 0.3],
            [0.78, 0.46, 0.45],
        ];
        for (const [cz, cy, slopePitch] of chevronSpecs) {
            bambooParts.push(
                bakeColoredPart(
                    new THREE.BoxGeometry(0.32, 0.025, 0.075),
                    0xd9bc68,
                    0xf2dc8d,
                    cy,
                    cy + 0.06,
                    makeMatrix(-0.11, cy + 0.05, cz, slopePitch, -0.58, 0),
                ),
                bakeColoredPart(
                    new THREE.BoxGeometry(0.32, 0.025, 0.075),
                    0xd9bc68,
                    0xf2dc8d,
                    cy,
                    cy + 0.06,
                    makeMatrix(0.11, cy + 0.05, cz, slopePitch, 0.58, 0),
                ),
            );
        }

        const bambooGeo = mergeGeometryParts(bambooParts);
        for (const p of bambooParts) p.dispose();
        const bambooMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.68,
            metalness: 0.04,
        });
        const bambooMesh = new THREE.Mesh(bambooGeo, bambooMat);
        bambooMesh.castShadow = true;
        bambooMesh.receiveShadow = true;
        this.plankGroup.add(bambooMesh);
        this.group.add(this.plankGroup);
        this.ownedGeometries.push(bambooGeo);
        this.ownedMaterials.push(bambooMat);

        // Wind-ribbon streamers at the +Z launch lip
        const ribbonGeo = new THREE.BoxGeometry(0.055, 0.015, 0.36);
        ribbonGeo.translate(0, 0, 0.18);
        const ribbonMat = new THREE.MeshStandardMaterial({
            color: 0xf4df92,
            emissive: 0xc9a342,
            emissiveIntensity: 0.3,
            roughness: 0.55,
            metalness: 0.02,
        });
        applyFogLightClearing(ribbonMat, 0.45);
        this.ownedGeometries.push(ribbonGeo);
        this.ownedMaterials.push(ribbonMat);

        this.ribbonPivotLeft.position.set(-0.56, 0.31, 0.96);
        this.ribbonPivotLeft.add(new THREE.Mesh(ribbonGeo, ribbonMat));
        this.plankGroup.add(this.ribbonPivotLeft);

        this.ribbonPivotRight.position.set(0.56, 0.31, 0.96);
        this.ribbonPivotRight.add(new THREE.Mesh(ribbonGeo, ribbonMat));
        this.plankGroup.add(this.ribbonPivotRight);

        // 3. Pre-allocated InstancedMesh for 12 bamboo-leaf / wind motes
        const moteGeo = new THREE.OctahedronGeometry(0.055, 0);
        moteGeo.scale(0.55, 0.28, 1.45);
        const moteMat = new THREE.MeshBasicMaterial({
            color: 0xeaf5a6,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
        });
        applyFogLightClearing(moteMat, 0.55);
        this.moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
        this.moteMesh.frustumCulled = false;

        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        for (let i = 0; i < MOTE_COUNT; i++) {
            this.moteAges[i] = 99;
            this.moteLifetimes[i] = 0.7;
            this.moteMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.moteMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.moteMesh);
        this.ownedGeometries.push(moteGeo);
        this.ownedMaterials.push(moteMat);
    }

    public getJumpPadTrigger(): JumpPadTrigger {
        const yaw = this.group.rotation.y;
        this.launchForwardDir.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
        return {
            x: this.group.position.x,
            y: this.group.position.y + 0.72,
            z: this.group.position.z,
            radius: this.triggerRadius,
            halfWidth: 0.65,
            halfLength: 1.15,
            yaw,
            forwardDir: this.launchForwardDir.clone(),
            launchSpeed: this.launchSpeed,
            launchUpward: this.launchUpward,
            onTrigger: () => this.triggerLaunch(),
        };
    }

    public isWithinLaunchZone(worldX: number, worldZ: number): boolean {
        const dx = worldX - this.group.position.x;
        const dz = worldZ - this.group.position.z;
        const yaw = this.group.rotation.y;
        const cos = Math.cos(-yaw);
        const sin = Math.sin(-yaw);
        const localX = dx * cos - dz * sin;
        const localZ = dx * sin + dz * cos;
        return Math.abs(localX) <= 0.68 && Math.abs(localZ) <= 1.15;
    }

    public triggerLaunch(): void {
        this.bounceTime = 0;
        this.plankGroup.scale.y = 0.78;

        for (let i = 0; i < MOTE_COUNT; i++) {
            const spread = (i / (MOTE_COUNT - 1) - 0.5) * 1.1;
            const lane = ((i * 37) % 10) * 0.1;
            this.motePositions[i * 3] = spread;
            this.motePositions[i * 3 + 1] = 0.45 + lane * 0.28;
            this.motePositions[i * 3 + 2] = -0.3 + lane * 1.05;

            this.moteVelocities[i * 3] = spread * 0.9;
            this.moteVelocities[i * 3 + 1] = 2.6 + (i % 4) * 0.55;
            this.moteVelocities[i * 3 + 2] = 2.4 + (i % 3) * 0.75;

            this.moteAges[i] = 0;
            this.moteLifetimes[i] = 0.55 + (i % 4) * 0.14;
        }
    }

    public update(dt: number, elapsed: number): void {
        // Sync launch direction if group yaw was adjusted after construction
        const yaw = this.group.rotation.y;
        this.launchForwardDir.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();

        // Gentle wind-ribbon flutter
        this.ribbonPivotLeft.rotation.x = 0.22 + Math.sin(elapsed * 5.2) * 0.24;
        this.ribbonPivotLeft.rotation.y = Math.cos(elapsed * 3.8) * 0.16;
        this.ribbonPivotRight.rotation.x =
            0.22 + Math.sin(elapsed * 5.2 + 1.3) * 0.24;
        this.ribbonPivotRight.rotation.y = Math.cos(elapsed * 3.8 + 1.1) * 0.16;

        // Damped spring bounce (~0.55 s)
        if (this.bounceTime >= 0) {
            this.bounceTime += dt;
            const duration = 0.55;
            if (this.bounceTime >= duration) {
                this.bounceTime = -1;
                this.plankGroup.scale.y = 1;
            } else {
                const decay = Math.exp(-this.bounceTime * 6.5);
                const osc = Math.cos(this.bounceTime * 21.0);
                this.plankGroup.scale.y = 1 - 0.22 * decay * osc;
            }
        }

        // Update burst wind motes
        let anyDirty = false;
        for (let i = 0; i < MOTE_COUNT; i++) {
            const life = this.moteLifetimes[i] ?? 0.7;
            const age = this.moteAges[i] ?? 99;
            if (age <= life) {
                const nextAge = age + dt;
                this.moteAges[i] = nextAge;
                anyDirty = true;

                if (nextAge >= life) {
                    this.dummy.scale.set(0, 0, 0);
                    this.dummy.updateMatrix();
                    this.moteMesh.setMatrixAt(i, this.dummy.matrix);
                } else {
                    const idx = i * 3;
                    this.moteVelocities[idx + 1] =
                        (this.moteVelocities[idx + 1] ?? 0) - 3.6 * dt;
                    this.motePositions[idx] =
                        (this.motePositions[idx] ?? 0) + (this.moteVelocities[idx] ?? 0) * dt;
                    this.motePositions[idx + 1] =
                        (this.motePositions[idx + 1] ?? 0) +
                        (this.moteVelocities[idx + 1] ?? 0) * dt;
                    this.motePositions[idx + 2] =
                        (this.motePositions[idx + 2] ?? 0) +
                        (this.moteVelocities[idx + 2] ?? 0) * dt;

                    const t = nextAge / life;
                    const s = Math.sin(t * Math.PI) * 1.15;
                    this.dummy.position.set(
                        this.motePositions[idx] ?? 0,
                        this.motePositions[idx + 1] ?? 0,
                        this.motePositions[idx + 2] ?? 0,
                    );
                    this.dummy.rotation.set(
                        nextAge * 5 + i,
                        nextAge * 3.2,
                        nextAge * 4.5,
                    );
                    this.dummy.scale.setScalar(Math.max(0.0001, s));
                    this.dummy.updateMatrix();
                    this.moteMesh.setMatrixAt(i, this.dummy.matrix);
                }
            }
        }
        if (anyDirty) {
            this.moteMesh.instanceMatrix.needsUpdate = true;
        }
    }

    public dispose(): void {
        for (const geo of this.ownedGeometries) geo.dispose();
        for (const mat of this.ownedMaterials) mat.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}