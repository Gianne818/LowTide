import * as THREE from 'three';

export type CoconutTreeVariant = 'Leaning' | 'Tall' | 'Young';

export interface CoconutTreeOptions {
    readonly variant?: CoconutTreeVariant;
    readonly seed?: number;
}

interface FrondPivot {
    readonly pivot: THREE.Group;
    readonly baseRotX: number;
    readonly baseRotZ: number;
    readonly phase: number;
}

/**
 * Builds a single arched, V-ridged stylized palm frond with crisp side notches
 * matching a sculpted low-poly tropical silhouette.
 */
function buildPalmFrondGeometry(length: number, maxWidth: number, archDrop: number): THREE.BufferGeometry {
    // Profile along length u in [0..1]: [u, halfWidthScale]
    // Sharp triangular notches on alternating edges create the signature stylized frond cuts
    const leftProfile: readonly (readonly [number, number])[] = [
        [0.0, 0.14],
        [0.14, 0.56],
        [0.28, 0.94],
        [0.36, 1.0],
        [0.4, 0.62], // notch 1
        [0.45, 0.98],
        [0.62, 0.88],
        [0.67, 0.54], // notch 2
        [0.72, 0.8],
        [0.86, 0.48],
        [1.0, 0.0],
    ];
    const rightProfile: readonly (readonly [number, number])[] = [
        [0.0, 0.14],
        [0.14, 0.56],
        [0.24, 0.92],
        [0.28, 0.58], // notch 1 (staggered)
        [0.33, 0.98],
        [0.52, 0.94],
        [0.57, 0.58], // notch 2 (staggered)
        [0.62, 0.88],
        [0.78, 0.64],
        [0.9, 0.36],
        [1.0, 0.0],
    ];

    // Unified u stations
    const uSet = new Set<number>();
    for (const [u] of leftProfile) uSet.add(u);
    for (const [u] of rightProfile) uSet.add(u);
    const stations = Array.from(uSet).sort((a, b) => a - b);

    const sampleProfile = (prof: readonly (readonly [number, number])[], u: number): number => {
        for (let i = 0; i < prof.length - 1; i++) {
            const [u0, w0] = prof[i]!;
            const [u1, w1] = prof[i + 1]!;
            if (u >= u0 && u <= u1) {
                const t = u1 > u0 ? (u - u0) / (u1 - u0) : 0;
                return w0 + (w1 - w0) * t;
            }
        }
        return 0;
    };

    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const cBase = new THREE.Color(0x52822d);
    const cMid = new THREE.Color(0x7eb03c);
    const cTip = new THREE.Color(0xa6ca52);
    const cTmp = new THREE.Color();

    // 3 vertices per station: left edge (0), center V-ridge (1), right edge (2)
    for (let i = 0; i < stations.length; i++) {
        const u = stations[i]!;
        const lw = sampleProfile(leftProfile, u) * maxWidth;
        const rw = sampleProfile(rightProfile, u) * maxWidth;

        // Graceful upward rise then parabolic droop along +Z
        const z = u * length;
        const spineY = Math.sin(u * Math.PI * 0.72) * (archDrop * 0.42) - u * u * archDrop;
        const vFold = 0.095 * Math.sin(u * Math.PI); // crisp center ridge crease

        // Left, Center, Right
        positions.push(-lw, spineY - vFold, z);
        positions.push(0, spineY + vFold * 0.35, z);
        positions.push(rw, spineY - vFold, z);

        const pushColor = (edgeBoost: number): void => {
            if (u < 0.45) cTmp.copy(cBase).lerp(cMid, u / 0.45);
            else cTmp.copy(cMid).lerp(cTip, (u - 0.45) / 0.55);
            cTmp.multiplyScalar(edgeBoost).convertSRGBToLinear();
            colors.push(cTmp.r, cTmp.g, cTmp.b);
        };
        pushColor(0.92);
        pushColor(1.06);
        pushColor(0.92);

        if (i < stations.length - 1) {
            const a = i * 3;
            const b = (i + 1) * 3;
            // Left blade half
            indices.push(a, a + 1, b);
            indices.push(a + 1, b + 1, b);
            // Right blade half
            indices.push(a + 1, a + 2, b + 1);
            indices.push(a + 2, b + 2, b + 1);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

export class CoconutTree {
    public readonly group = new THREE.Group();
    private readonly fronds: FrondPivot[] = [];
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(options: CoconutTreeOptions = {}) {
        const variant = options.variant ?? 'Leaning';
        const seed = options.seed ?? 1.0;

        const trunkHeight = variant === 'Tall' ? 4.35 : variant === 'Young' ? 2.65 : 3.55;
        const leanX = variant === 'Tall' ? 0.82 : variant === 'Young' ? 0.36 : 0.62;
        const segCount = variant === 'Tall' ? 10 : variant === 'Young' ? 7 : 8;
        const crownScale = variant === 'Young' ? 0.82 : variant === 'Tall' ? 1.08 : 1.0;

        const trunkMat = new THREE.MeshStandardMaterial({
            color: 0xc58d54,
            roughness: 0.82,
            metalness: 0.02,
        });
        const coconutMat = new THREE.MeshStandardMaterial({
            color: 0xc4945e,
            roughness: 0.78,
            metalness: 0.02,
        });
        const frondMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.72,
            metalness: 0.02,
            side: THREE.DoubleSide,
        });
        this.mats.push(trunkMat, coconutMat, frondMat);

        // 1. Segmented curved palm trunk (overlapping tapered rings matching reference)
        const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, -0.1, 0),
            new THREE.Vector3(-leanX * 0.25, trunkHeight * 0.32, 0.04),
            new THREE.Vector3(-leanX * 0.32, trunkHeight * 0.66, -0.02),
            new THREE.Vector3(leanX * 0.08, trunkHeight, 0.0),
        ]);

        const up = new THREE.Vector3(0, 1, 0);
        const segDir = new THREE.Vector3();
        for (let i = 0; i < segCount; i++) {
            const t0 = i / segCount;
            const t1 = (i + 1) / segCount;
            const p0 = curve.getPointAt(t0);
            const p1 = curve.getPointAt(t1);
            const segLen = p0.distanceTo(p1) * 1.12;

            // Flared bottom lip on each segment gives the crisp stacked-ring palm silhouette
            const rBottom = THREE.MathUtils.lerp(0.21, 0.115, t0) * 1.08;
            const rTop = THREE.MathUtils.lerp(0.18, 0.095, t1);
            const segGeo = new THREE.CylinderGeometry(rTop, rBottom, segLen, 10, 1);
            this.geos.push(segGeo);

            const seg = new THREE.Mesh(segGeo, trunkMat);
            seg.position.copy(p0).lerp(p1, 0.5);
            segDir.subVectors(p1, p0).normalize();
            seg.quaternion.setFromUnitVectors(up, segDir);
            seg.castShadow = true;
            seg.receiveShadow = true;
            this.group.add(seg);
        }

        // 2. Crown hub at top of trunk
        const crownPos = curve.getPointAt(1);
        const crown = new THREE.Group();
        crown.position.copy(crownPos);
        crown.scale.setScalar(crownScale);
        this.group.add(crown);

        // 3. Four warm tan coconuts clustered tightly beneath the fronds
        const cocoGeo = new THREE.SphereGeometry(0.18, 12, 10);
        cocoGeo.scale(1.0, 0.92, 1.0);
        this.geos.push(cocoGeo);
        const cocoOffsets: readonly (readonly [number, number, number])[] = [
            [0.16, -0.15, 0.14],
            [-0.17, -0.14, 0.12],
            [0.02, -0.16, -0.18],
            [0.14, -0.3, -0.02],
        ];
        for (const [cx, cy, cz] of cocoOffsets) {
            const coco = new THREE.Mesh(cocoGeo, coconutMat);
            coco.position.set(cx, cy, cz);
            coco.castShadow = true;
            coco.receiveShadow = true;
            crown.add(coco);
        }

        // 4. Two lush staggered tiers of arching notched palm fronds (full 360° 3D volume)
        const lowerGeo = buildPalmFrondGeometry(1.92, 0.44, 0.92);
        const upperGeo = buildPalmFrondGeometry(1.52, 0.38, 0.62);
        this.geos.push(lowerGeo, upperGeo);

        const lowerCount = 7;
        for (let i = 0; i < lowerCount; i++) {
            const ang = (i / lowerCount) * Math.PI * 2 + seed * 0.4;
            const holder = new THREE.Group();
            holder.rotation.y = ang;
            crown.add(holder);

            const pivot = new THREE.Group();
            const baseRotX = 0.08 + (i % 2) * 0.08;
            const baseRotZ = (i % 2 === 0 ? 1 : -1) * 0.05;
            pivot.rotation.set(baseRotX, 0, baseRotZ);
            holder.add(pivot);

            const mesh = new THREE.Mesh(lowerGeo, frondMat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            pivot.add(mesh);

            this.fronds.push({ pivot, baseRotX, baseRotZ, phase: seed * 1.4 + i * 0.9 });
        }

        const upperCount = 5;
        for (let i = 0; i < upperCount; i++) {
            const ang = ((i + 0.5) / upperCount) * Math.PI * 2 + seed * 0.4;
            const holder = new THREE.Group();
            holder.position.y = 0.08;
            holder.rotation.y = ang;
            crown.add(holder);

            const pivot = new THREE.Group();
            const baseRotX = -0.26 + (i % 2) * 0.07;
            const baseRotZ = (i % 2 === 0 ? -1 : 1) * 0.04;
            pivot.rotation.set(baseRotX, 0, baseRotZ);
            holder.add(pivot);

            const mesh = new THREE.Mesh(upperGeo, frondMat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            pivot.add(mesh);

            this.fronds.push({ pivot, baseRotX, baseRotZ, phase: seed * 2.1 + i * 1.15 });
        }
    }

    public update(elapsedTime: number): void {
        for (let i = 0; i < this.fronds.length; i++) {
            const f = this.fronds[i]!;
            f.pivot.rotation.x = f.baseRotX + Math.sin(elapsedTime * 1.55 + f.phase) * 0.045;
            f.pivot.rotation.z = f.baseRotZ + Math.cos(elapsedTime * 1.2 + f.phase) * 0.025;
        }
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
