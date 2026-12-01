import * as THREE from 'three';

export type JapaneseMapleVariant = 'Autumn' | 'Coral' | 'Golden';

export interface JapaneseMapleOptions {
    readonly variant?: JapaneseMapleVariant;
    readonly seed?: number;
}

interface MapleCanopyPivot {
    readonly pivot: THREE.Group;
    readonly baseRotX: number;
    readonly baseRotZ: number;
    readonly phase: number;
}

const MAPLE_PALETTES: Record<
    JapaneseMapleVariant,
    { readonly sun: number; readonly mid: number; readonly shadow: number }
> = {
    Autumn: { sun: 0xf4b668, mid: 0xd96846, shadow: 0x8f332c },
    Coral: { sun: 0xf9d8c6, mid: 0xe68b7c, shadow: 0xa64d4c },
    Golden: { sun: 0xfbe58a, mid: 0xe3a845, shadow: 0x9c6228 },
};

function buildSlenderBranch(
    points: readonly THREE.Vector3[],
    rStart: number,
    rEnd: number,
    tubularSegs: number,
    radialSegs: number,
): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3([...points]);
    const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const stride = radialSegs + 1;
    for (let s = 0; s <= tubularSegs; s++) {
        const t = s / tubularSegs;
        const center = curve.getPointAt(t);
        const radius = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.75));
        for (let r = 0; r <= radialSegs; r++) {
            const idx = s * stride + r;
            const vx = pos.getX(idx) - center.x;
            const vy = pos.getY(idx) - center.y;
            const vz = pos.getZ(idx) - center.z;
            pos.setXYZ(idx, center.x + vx * radius, center.y + vy * radius, center.z + vz * radius);
        }
    }
    geo.computeVertexNormals();
    return geo;
}

function buildMapleLeafCloud(
    rx: number,
    ry: number,
    rz: number,
    palette: { readonly sun: number; readonly mid: number; readonly shadow: number },
    seed: number,
): THREE.BufferGeometry {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const cSun = new THREE.Color(palette.sun);
    const cMid = new THREE.Color(palette.mid);
    const cShadow = new THREE.Color(palette.shadow);
    const cTmp = new THREE.Color();
    const sunDir = new THREE.Vector3(0.45, 0.85, 0.35).normalize();
    const nrm = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
        const nx = pos.getX(i);
        const ny = pos.getY(i);
        const nz = pos.getZ(i);
        const ang = Math.atan2(nz, nx);

        // Airy layered fan cloud: ruffled petal-like perimeter, flat sheltered underside
        const ruffle =
            1 +
            0.14 * Math.sin(ang * 5 + seed) +
            0.09 * Math.cos(ang * 8 - seed * 1.3 + ny * 2.5);
        const yMod = ny < 0 ? ny * 0.42 : Math.pow(ny, 0.85);
        pos.setXYZ(i, nx * rx * ruffle, yMod * ry * (0.9 + 0.16 * ruffle), nz * rz * ruffle);

        nrm.set(nx * 0.7, ny * 0.95 + 0.2, nz * 0.7).normalize();
        const sunDot = Math.max(0, Math.min(1, nrm.dot(sunDir) * 0.5 + 0.5));
        const topness = Math.max(0, Math.min(1, (ny + 0.6) / 1.5));
        if (topness < 0.45) cTmp.copy(cShadow).lerp(cMid, topness / 0.45);
        else cTmp.copy(cMid).lerp(cSun, (topness - 0.45) / 0.55);
        cTmp.multiplyScalar(0.88 + 0.2 * sunDot).convertSRGBToLinear();
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
}

export class JapaneseMaple {
    public readonly group = new THREE.Group();
    private readonly clouds: MapleCanopyPivot[] = [];
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(options: JapaneseMapleOptions = {}) {
        const variant = options.variant ?? 'Autumn';
        const seed = options.seed ?? 1.0;
        const palette = MAPLE_PALETTES[variant] ?? MAPLE_PALETTES.Autumn;

        const barkMat = new THREE.MeshStandardMaterial({
            color: 0x4f4542,
            roughness: 0.88,
            metalness: 0.02,
        });
        const leafMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.8,
            metalness: 0.0,
        });
        this.mats.push(barkMat, leafMat);

        // 1. Graceful bifurcated slender dark trunk
        const leanX = Math.sin(seed * 2.1) * 0.22;
        const leanZ = Math.cos(seed * 1.7) * 0.2;
        const trunkPts = [
            new THREE.Vector3(0, -0.12, 0),
            new THREE.Vector3(leanX * 0.45, 0.72, leanZ * 0.45),
            new THREE.Vector3(leanX, 1.48, leanZ),
        ];
        const trunkGeo = buildSlenderBranch(trunkPts, 0.2, 0.11, 10, 8);
        this.geos.push(trunkGeo);
        const trunk = new THREE.Mesh(trunkGeo, barkMat);
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        this.group.add(trunk);

        // 2. Five graceful sweeping limbs arranged in full 360° layered fan tiers
        const limbSpecs: readonly (readonly [number, number, number, number, number])[] = [
            // [angleOffset, reach, tipY, rx, ry]
            [0.0, 1.38, 2.05, 0.92, 0.34],
            [1.35, 1.24, 2.38, 0.86, 0.32],
            [2.65, 1.32, 2.16, 0.9, 0.33],
            [3.9, 1.18, 2.52, 0.84, 0.32],
            [5.15, 1.1, 2.68, 0.82, 0.32],
        ];

        limbSpecs.forEach(([angOff, reach, tipY, rx, ry], i) => {
            const ang = angOff + seed * 0.6;
            const tipX = leanX + Math.cos(ang) * reach;
            const tipZ = leanZ + Math.sin(ang) * reach;
            const limbPts = [
                new THREE.Vector3(leanX * 0.9, 1.36 + (i % 2) * 0.12, leanZ * 0.9),
                new THREE.Vector3(
                    leanX + Math.cos(ang) * reach * 0.55,
                    1.82 + (i % 3) * 0.14,
                    leanZ + Math.sin(ang) * reach * 0.55,
                ),
                new THREE.Vector3(tipX, tipY, tipZ),
            ];
            const limbGeo = buildSlenderBranch(limbPts, 0.088, 0.028, 8, 6);
            this.geos.push(limbGeo);
            const limb = new THREE.Mesh(limbGeo, barkMat);
            limb.castShadow = true;
            limb.receiveShadow = true;
            this.group.add(limb);

            // Layered twin fan clouds per limb for airy Momiji depth
            const pivot = new THREE.Group();
            pivot.position.set(tipX, tipY + 0.08, tipZ);
            const baseRotX = Math.sin(ang) * 0.06;
            const baseRotZ = -Math.cos(ang) * 0.06;
            pivot.rotation.set(baseRotX, ang, baseRotZ);
            this.group.add(pivot);

            const mainGeo = buildMapleLeafCloud(rx, ry, rx * 0.86, palette, seed + i * 2.3);
            this.geos.push(mainGeo);
            const mainMesh = new THREE.Mesh(mainGeo, leafMat);
            mainMesh.castShadow = true;
            mainMesh.receiveShadow = true;
            pivot.add(mainMesh);

            const subGeo = buildMapleLeafCloud(rx * 0.66, ry * 0.72, rx * 0.62, palette, seed + i * 3.7 + 1.1);
            this.geos.push(subGeo);
            const subMesh = new THREE.Mesh(subGeo, leafMat);
            subMesh.position.set(rx * 0.42, 0.14, 0.12);
            subMesh.castShadow = true;
            subMesh.receiveShadow = true;
            pivot.add(subMesh);

            this.clouds.push({ pivot, baseRotX, baseRotZ, phase: seed * 1.6 + i * 0.95 });
        });

        // 3. Soft crown crest uniting the canopy
        const crownPivot = new THREE.Group();
        crownPivot.position.set(leanX, 2.86, leanZ);
        this.group.add(crownPivot);
        const crownGeo = buildMapleLeafCloud(1.06, 0.42, 0.98, palette, seed + 12.5);
        this.geos.push(crownGeo);
        const crownMesh = new THREE.Mesh(crownGeo, leafMat);
        crownMesh.castShadow = true;
        crownMesh.receiveShadow = true;
        crownPivot.add(crownMesh);
        this.clouds.push({ pivot: crownPivot, baseRotX: 0, baseRotZ: 0, phase: seed + 7.1 });
    }

    public update(elapsedTime: number): void {
        for (let i = 0; i < this.clouds.length; i++) {
            const c = this.clouds[i]!;
            c.pivot.rotation.z = c.baseRotZ + Math.sin(elapsedTime * 1.6 + c.phase) * 0.036;
            c.pivot.rotation.x = c.baseRotX + Math.cos(elapsedTime * 1.3 + c.phase) * 0.025;
        }
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
