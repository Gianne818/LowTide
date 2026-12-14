import * as THREE from 'three';

export type SteppingStoneType = 'broadSlab' | 'riverPebble' | 'weatheredLobe' | 'coastalFlag';

export interface SteppingStoneSpec {
    readonly x: number;
    readonly z: number;
    readonly rx: number;
    readonly rz: number;
    readonly rot: number;
    readonly tiltX?: number;
    readonly tiltZ?: number;
    readonly topY: number;
    readonly type: SteppingStoneType;
    readonly color: number;
    readonly seed: number;
}

interface HarmonicPreset {
    readonly h2: number;
    readonly p2: number;
    readonly h3: number;
    readonly p3: number;
    readonly h4: number;
    readonly p4: number;
}

const HARMONICS: Record<SteppingStoneType, HarmonicPreset> = {
    broadSlab: { h2: 0.08, p2: 0.25, h3: 0.06, p3: 1.4, h4: -0.05, p4: 0.8 },
    riverPebble: { h2: -0.1, p2: 0.8, h3: 0.07, p3: 2.1, h4: 0.04, p4: 1.2 },
    weatheredLobe: { h2: 0.12, p2: -0.4, h3: -0.08, p3: 0.7, h4: 0.06, p4: 2.5 },
    coastalFlag: { h2: -0.07, p2: 1.2, h3: 0.09, p3: -0.5, h4: -0.06, p4: 0.3 },
};

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

export function createNaturalStoneShape(
    rx: number,
    rz: number,
    type: SteppingStoneType,
    seed: number,
): THREE.Shape {
    const shape = new THREE.Shape();
    const numPoints = 28;
    const pts: THREE.Vector2[] = [];
    const h = HARMONICS[type];

    for (let i = 0; i < numPoints; i++) {
        const theta = (i / numPoints) * Math.PI * 2;
        const rMod =
            1.0 +
            h.h2 * Math.cos(theta * 2.0 + h.p2 + seed * 0.3) +
            h.h3 * Math.sin(theta * 3.0 + h.p3 + seed * 0.5) +
            h.h4 * Math.cos(theta * 4.0 + h.p4 - seed * 0.4) +
            0.03 * Math.sin(theta * 5.0 + seed * 1.7);

        pts.push(new THREE.Vector2(Math.cos(theta) * rx * rMod, Math.sin(theta) * rz * rMod));
    }

    const n = pts.length;
    const mid0 = new THREE.Vector2().addVectors(pts[n - 1]!, pts[0]!).multiplyScalar(0.5);
    shape.moveTo(mid0.x, mid0.y);
    for (let i = 0; i < n; i++) {
        const curr = pts[i]!;
        const next = pts[(i + 1) % n]!;
        const mid = new THREE.Vector2().addVectors(curr, next).multiplyScalar(0.5);
        shape.quadraticCurveTo(curr.x, curr.y, mid.x, mid.y);
    }
    shape.closePath();
    return shape;
}

export function isPointOnSteppingStone(st: SteppingStoneSpec, x: number, z: number): boolean {
    const dx = x - st.x;
    const dz = z - st.z;
    const c = Math.cos(-st.rot);
    const s = Math.sin(-st.rot);
    const lx = (dx * c - dz * s) / (st.rx * 1.1);
    const lz = (dx * s + dz * c) / (st.rz * 1.1);
    return lx * lx + lz * lz <= 1.0;
}

export function getSteppingStoneFoamMask(
    stones: readonly SteppingStoneSpec[],
    wx: number,
    wz: number,
): number {
    let stoneFoam = 0;
    for (let s = 0; s < stones.length; s++) {
        const st = stones[s]!;
        const dx = wx - st.x;
        const dz = wz - st.z;
        const c = Math.cos(-st.rot);
        const sn = Math.sin(-st.rot);
        const lx = (dx * c - dz * sn) / st.rx;
        const lz = (dx * sn + dz * c) / st.rz;
        const dEll = Math.sqrt(lx * lx + lz * lz);
        const rim = 1.0 - smoothstep(0.92, 1.38, dEll);
        if (rim > stoneFoam) stoneFoam = rim;
    }
    return stoneFoam;
}

export interface SteppingStoneCluster {
    readonly group: THREE.Group;
    dispose(): void;
}

export function createSteppingStoneCluster(
    stones: readonly SteppingStoneSpec[],
): SteppingStoneCluster {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const cBase = new THREE.Color(0x828b80);
    const cTop = new THREE.Color();
    const tmpC = new THREE.Color();

    for (const st of stones) {
        const stoneGroup = new THREE.Group();
        stoneGroup.position.set(st.x, 0, st.z);
        stoneGroup.rotation.y = st.rot;

        const stoneShape = createNaturalStoneShape(st.rx, st.rz, st.type, st.seed);
        const geo = new THREE.ExtrudeGeometry(stoneShape, {
            depth: 0.58,
            bevelEnabled: true,
            bevelThickness: 0.052,
            bevelSize: 0.055,
            bevelSegments: 4,
        });
        geo.rotateX(-Math.PI / 2);

        const pos = geo.attributes.position as THREE.BufferAttribute;
        let minY = Infinity;
        let maxY = -Infinity;
        for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }

        const colors: number[] = [];
        cTop.setHex(st.color);
        for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            const t = Math.max(0, Math.min(1, (y - minY) / (maxY - minY)));
            tmpC.copy(cBase).lerp(cTop, Math.pow(t, 0.72));
            tmpC.convertSRGBToLinear();
            colors.push(tmpC.r, tmpC.g, tmpC.b);
        }
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.02,
        });

        const stoneMesh = new THREE.Mesh(geo, stoneMat);
        stoneMesh.position.y = st.topY - maxY;
        stoneMesh.rotation.x = st.tiltX ?? 0;
        stoneMesh.rotation.z = st.tiltZ ?? 0;
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        stoneMesh.userData.winterRock = 'steppingStone';
        stoneGroup.add(stoneMesh);

        group.add(stoneGroup);
        geos.push(geo);
        mats.push(stoneMat);
    }

    return {
        group,
        dispose() {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}