import * as THREE from 'three';

export type CoastalPineVariant = 'Windswept' | 'Tall' | 'Bonsai';

export interface CoastalPineOptions {
    readonly variant?: CoastalPineVariant;
    readonly seed?: number;
}

interface PadSpec {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly rx: number;
    readonly ry: number;
    readonly rz: number;
    readonly tiltZ?: number;
    readonly tiltX?: number;
    readonly branchFrom: readonly [number, number, number];
}

interface PadPivot {
    readonly pivot: THREE.Group;
    readonly baseRotZ: number;
    readonly baseRotX: number;
    readonly phase: number;
}

// True 3D spiral-fanned windswept pine crown (full depth in both X and Z)
const PAD_SPECS: readonly PadSpec[] = [
    // Right counter-balance branches (front-right & back-right)
    { x: 1.24, y: 1.84, z: 0.56, rx: 0.62, ry: 0.28, rz: 0.58, tiltZ: -0.05, tiltX: 0.04, branchFrom: [0.54, 1.66, 0.16] },
    { x: 0.96, y: 2.26, z: -0.62, rx: 0.56, ry: 0.26, rz: 0.54, tiltZ: -0.04, tiltX: -0.05, branchFrom: [0.36, 2.1, -0.14] },

    // Low sweeping tier (fanned across Z: front-left, mid-left, back-left)
    { x: -1.36, y: 1.06, z: 0.88, rx: 0.72, ry: 0.3, rz: 0.66, tiltZ: 0.08, tiltX: 0.06, branchFrom: [0.38, 1.08, 0.2] },
    { x: -1.62, y: 1.18, z: -0.08, rx: 0.78, ry: 0.32, rz: 0.68, tiltZ: 0.09, tiltX: 0.0, branchFrom: [0.46, 1.14, 0.04] },
    { x: -1.18, y: 1.28, z: -0.92, rx: 0.68, ry: 0.29, rz: 0.64, tiltZ: 0.07, tiltX: -0.06, branchFrom: [0.32, 1.22, -0.14] },

    // Mid sweeping tier (deep 3D layered volume)
    { x: -1.58, y: 1.72, z: 0.74, rx: 0.8, ry: 0.33, rz: 0.7, tiltZ: 0.09, tiltX: 0.05, branchFrom: [0.22, 1.68, 0.14] },
    { x: -1.74, y: 1.84, z: -0.18, rx: 0.84, ry: 0.34, rz: 0.72, tiltZ: 0.1, tiltX: -0.02, branchFrom: [0.26, 1.78, -0.04] },
    { x: -1.26, y: 1.94, z: -0.98, rx: 0.72, ry: 0.31, rz: 0.66, tiltZ: 0.08, tiltX: -0.06, branchFrom: [0.2, 1.88, -0.18] },
    { x: -0.42, y: 1.7, z: 0.96, rx: 0.62, ry: 0.28, rz: 0.6, tiltZ: 0.05, tiltX: 0.06, branchFrom: [0.28, 1.64, 0.2] },

    // Upper shoulder tier (fanned around upper S-bend)
    { x: -1.34, y: 2.42, z: 0.56, rx: 0.78, ry: 0.33, rz: 0.68, tiltZ: 0.1, tiltX: 0.04, branchFrom: [0.16, 2.34, 0.08] },
    { x: -1.22, y: 2.52, z: -0.58, rx: 0.76, ry: 0.32, rz: 0.68, tiltZ: 0.09, tiltX: -0.04, branchFrom: [0.18, 2.42, -0.12] },
    { x: -0.52, y: 2.74, z: 0.12, rx: 0.78, ry: 0.34, rz: 0.7, tiltZ: 0.07, tiltX: 0.01, branchFrom: [-0.08, 2.66, 0.04] },

    // Crown apex puffs
    { x: 0.08, y: 3.06, z: -0.12, rx: 0.82, ry: 0.36, rz: 0.74, tiltZ: 0.04, tiltX: -0.02, branchFrom: [-0.14, 2.86, 0.0] },
    { x: 0.42, y: 2.78, z: 0.48, rx: 0.6, ry: 0.28, rz: 0.56, tiltZ: -0.02, tiltX: 0.04, branchFrom: [0.14, 2.68, 0.12] },
];

function buildTaperedBranchGeometry(
    points: readonly THREE.Vector3[],
    startRadius: number,
    endRadius: number,
    tubularSegs: number,
    radialSegs: number,
    fluteAmp: number,
    twistTurns: number,
    seed: number,
): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3([...points]);
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cDark = new THREE.Color(0x52473e);
    const cRidge = new THREE.Color(0x9b8d7e);
    const cTmp = new THREE.Color();

    const ringStride = radialSegs + 1;
    for (let s = 0; s <= tubularSegs; s++) {
        const t = s / tubularSegs;
        const center = curve.getPointAt(t);
        const radius = THREE.MathUtils.lerp(startRadius, endRadius, Math.pow(t, 0.78));
        for (let r = 0; r <= radialSegs; r++) {
            const idx = s * ringStride + r;
            const vx = pos.getX(idx) - center.x;
            const vy = pos.getY(idx) - center.y;
            const vz = pos.getZ(idx) - center.z;
            const ang = (r / radialSegs) * Math.PI * 2;
            const wave = Math.sin(ang * 5 + t * twistTurns + seed);
            const scale = radius * (1 + fluteAmp * wave);
            pos.setXYZ(idx, center.x + vx * scale, center.y + vy * scale, center.z + vz * scale);

            const ridgeMix = Math.max(0, Math.min(1, 0.44 + wave * 0.4 + t * 0.12));
            cTmp.copy(cDark).lerp(cRidge, ridgeMix).convertSRGBToLinear();
            colors[idx * 3] = cTmp.r;
            colors[idx * 3 + 1] = cTmp.g;
            colors[idx * 3 + 2] = cTmp.b;
        }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
}

function buildPinePuffGeometry(rx: number, ry: number, rz: number, seed: number): THREE.BufferGeometry {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    // Painterly LowTide coastal jade-pine palette (harmonizes with WeepingWillow & GrassField)
    const cSun = new THREE.Color(0xc5e6b4);
    const cMid = new THREE.Color(0x78ad82);
    const cShadow = new THREE.Color(0x45705c);
    const cTmp = new THREE.Color();
    const sunDir = new THREE.Vector3(0.45, 0.82, 0.36).normalize();
    const nrm = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
        const nx = pos.getX(i);
        const ny = pos.getY(i);
        const nz = pos.getZ(i);
        const ang = Math.atan2(nz, nx);

        const tuft =
            1 +
            0.12 * Math.sin(ang * 5 + seed) +
            0.08 * Math.cos(ang * 7 - seed * 1.4 + ny * 2.8);
        const windStretch = nx < 0 ? 1.1 : 0.94;
        const yShape = ny < 0 ? ny * 0.48 : Math.pow(ny, 0.84);

        pos.setXYZ(
            i,
            nx * rx * tuft * windStretch,
            yShape * ry * (0.9 + 0.18 * tuft),
            nz * rz * tuft,
        );

        nrm.set(nx * 0.75, ny * 0.95 + 0.18, nz * 0.75).normalize();
        const sunDot = Math.max(0, Math.min(1, nrm.dot(sunDir) * 0.5 + 0.5));
        const topness = Math.max(0, Math.min(1, (ny + 0.65) / 1.55));
        if (topness < 0.46) {
            cTmp.copy(cShadow).lerp(cMid, topness / 0.46);
        } else {
            cTmp.copy(cMid).lerp(cSun, (topness - 0.46) / 0.54);
        }
        cTmp.multiplyScalar(0.88 + 0.2 * sunDot).convertSRGBToLinear();
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
}

export class CoastalPine {
    public readonly group = new THREE.Group();
    private readonly pads: PadPivot[] = [];
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(options: CoastalPineOptions = {}) {
        const variant = options.variant ?? 'Windswept';
        const seed = options.seed ?? 1.0;

        const barkMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
            metalness: 0.02,
        });
        const foliageMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.0,
        });
        this.mats.push(barkMat, foliageMat);

        const tree = new THREE.Group();
        if (variant === 'Tall') tree.scale.set(1.06, 1.24, 1.06);
        else if (variant === 'Bonsai') tree.scale.set(0.72, 0.66, 0.72);
        this.group.add(tree);

        // 1. 3D S-curved gnarled driftwood trunk curving in both X and Z
        const trunkPts = [
            new THREE.Vector3(0.0, -0.16, 0.0),
            new THREE.Vector3(0.58, 0.46, 0.24),
            new THREE.Vector3(0.74, 1.16, 0.06),
            new THREE.Vector3(0.22, 1.82, -0.18),
            new THREE.Vector3(0.36, 2.38, -0.06),
            new THREE.Vector3(-0.14, 2.86, 0.04),
        ];
        const trunkGeo = buildTaperedBranchGeometry(trunkPts, 0.28, 0.07, 22, 10, 0.15, 9.5, seed);
        this.geos.push(trunkGeo);
        const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
        trunkMesh.castShadow = true;
        trunkMesh.receiveShadow = true;
        tree.add(trunkMesh);

        // 2. Five flared gripping roots in full 360°
        for (let r = 0; r < 5; r++) {
            const ang = (r / 5) * Math.PI * 2 + 0.35 + seed * 0.4;
            const rootPts = [
                new THREE.Vector3(Math.cos(ang) * 0.16 + 0.12, 0.32, Math.sin(ang) * 0.16),
                new THREE.Vector3(Math.cos(ang) * 0.46 + 0.05, 0.08, Math.sin(ang) * 0.46),
                new THREE.Vector3(Math.cos(ang) * 0.78, -0.18, Math.sin(ang) * 0.76),
            ];
            const rootGeo = buildTaperedBranchGeometry(rootPts, 0.095, 0.03, 7, 6, 0.12, 3.0, seed + r);
            this.geos.push(rootGeo);
            const rootMesh = new THREE.Mesh(rootGeo, barkMat);
            rootMesh.castShadow = true;
            rootMesh.receiveShadow = true;
            tree.add(rootMesh);
        }

        // 3. Sweeping 3D boughs + layered multi-puff pine cloud clusters
        PAD_SPECS.forEach((pad, i) => {
            const [bx, by, bz] = pad.branchFrom;
            const midX = (bx + pad.x) * 0.5;
            const midY = (by + pad.y) * 0.5 - 0.1;
            const midZ = (bz + pad.z) * 0.5;
            const boughPts = [
                new THREE.Vector3(bx, by, bz),
                new THREE.Vector3(midX, midY, midZ),
                new THREE.Vector3(pad.x, pad.y - pad.ry * 0.32, pad.z),
            ];
            const dist = Math.hypot(pad.x - bx, pad.y - by, pad.z - bz);
            const rStart = Math.min(0.11, 0.044 + dist * 0.032);
            const boughGeo = buildTaperedBranchGeometry(
                boughPts,
                rStart,
                0.025,
                9,
                6,
                0.1,
                4.0,
                seed + i * 1.3,
            );
            this.geos.push(boughGeo);
            const boughMesh = new THREE.Mesh(boughGeo, barkMat);
            boughMesh.castShadow = true;
            boughMesh.receiveShadow = true;
            tree.add(boughMesh);

            const pivot = new THREE.Group();
            pivot.position.set(pad.x, pad.y, pad.z);
            const baseRotZ = pad.tiltZ ?? 0;
            const baseRotX = pad.tiltX ?? 0;
            pivot.rotation.set(baseRotX, 0, baseRotZ);
            tree.add(pivot);

            // Main plush cushion + two overlapping sub-puffs for rich 3D silhouette from all angles
            const puffs: readonly (readonly [number, number, number, number])[] = [
                [0, 0, 0, 1.0],
                [-pad.rx * 0.42, -pad.ry * 0.14, pad.rz * 0.24, 0.68],
                [pad.rx * 0.34, pad.ry * 0.1, -pad.rz * 0.26, 0.64],
            ];
            puffs.forEach(([ox, oy, oz, sc], pIdx) => {
                const puffGeo = buildPinePuffGeometry(
                    pad.rx * sc,
                    pad.ry * sc,
                    pad.rz * sc,
                    seed + i * 2.3 + pIdx * 1.7,
                );
                this.geos.push(puffGeo);
                const puffMesh = new THREE.Mesh(puffGeo, foliageMat);
                puffMesh.position.set(ox, oy, oz);
                puffMesh.castShadow = true;
                puffMesh.receiveShadow = true;
                pivot.add(puffMesh);
            });

            this.pads.push({ pivot, baseRotZ, baseRotX, phase: seed * 1.5 + i * 0.72 });
        });
    }

    public update(elapsedTime: number): void {
        for (let i = 0; i < this.pads.length; i++) {
            const p = this.pads[i]!;
            p.pivot.rotation.z = p.baseRotZ + Math.sin(elapsedTime * 1.65 + p.phase) * 0.032;
            p.pivot.rotation.x = p.baseRotX + Math.cos(elapsedTime * 1.25 + p.phase) * 0.022;
        }
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
