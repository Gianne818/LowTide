import * as THREE from 'three';
import type { HairStyleBuildResult, HairStyleDefinition } from './HairStyle';

const HEAD_RX = 0.18236;
const HEAD_RY = 0.1786;
const HEAD_RZ = 0.1974;

function smoothstep(e0: number, e1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
}

function gauss(x: number, center: number, width: number): number {
    const d = (x - center) / width;
    return Math.exp(-(d * d));
}

function averageSeamNormals(
    geo: THREE.BufferGeometry,
    rings: number,
    radialSegs: number,
    startRing = 0,
): void {
    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    const rowStride = radialSegs + 1;
    for (let i = startRing; i <= rings; i++) {
        const i0 = i * rowStride;
        const i1 = i0 + radialSegs;
        const nx = norm.getX(i0) + norm.getX(i1);
        const ny = norm.getY(i0) + norm.getY(i1);
        const nz = norm.getZ(i0) + norm.getZ(i1);
        const len = Math.hypot(nx, ny, nz) || 1;
        norm.setXYZ(i0, nx / len, ny / len, nz / len);
        norm.setXYZ(i1, nx / len, ny / len, nz / len);
    }
}

function mergeIndexedGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
    let totalVerts = 0;
    let totalIndices = 0;
    for (const g of parts) {
        totalVerts += g.getAttribute('position').count;
        totalIndices += g.index ? g.index.count : g.getAttribute('position').count;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices = new Uint32Array(totalIndices);

    let vOffset = 0;
    let iOffset = 0;

    for (const g of parts) {
        const pos = g.getAttribute('position') as THREE.BufferAttribute;
        const norm = g.getAttribute('normal') as THREE.BufferAttribute;
        const col = g.getAttribute('color') as THREE.BufferAttribute;
        const uv = g.getAttribute('uv') as THREE.BufferAttribute;

        positions.set(pos.array as Float32Array, vOffset * 3);
        normals.set(norm.array as Float32Array, vOffset * 3);
        colors.set(col.array as Float32Array, vOffset * 3);
        uvs.set(uv.array as Float32Array, vOffset * 2);

        if (g.index) {
            const idxArr = g.index.array;
            for (let k = 0; k < idxArr.length; k++) {
                indices[iOffset + k] = idxArr[k]! + vOffset;
            }
            iOffset += idxArr.length;
        } else {
            for (let k = 0; k < pos.count; k++) {
                indices[iOffset + k] = vOffset + k;
            }
            iOffset += pos.count;
        }

        vOffset += pos.count;
        g.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    merged.setIndex(new THREE.BufferAttribute(indices, 1));
    return merged;
}

function createBunsShellGeometry(): THREE.BufferGeometry {
    const radialSegs = 68;
    const outerRings = 20;
    const totalRings = outerRings + 2;
    const rowStride = radialSegs + 1;
    const vertCount = (totalRings + 1) * rowStride;

    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= totalRings; i++) {
        const isLip = i === outerRings + 1;
        const isInner = i === outerRings + 2;
        const u = Math.min(1, i / outerRings);

        for (let j = 0; j <= radialSegs; j++) {
            const theta = (j / radialSegs) * Math.PI * 2;
            const signedT = theta > Math.PI ? theta - Math.PI * 2 : theta;
            const absT = Math.abs(signedT);

            // Soft full bangs across brow, dropping down to cozy cheek-length sides & tucked nape
            const cheekDrop = smoothstep(0.62, 1.15, absT);
            const napeLift = smoothstep(1.85, 2.65, absT);

            let hemPhi = 1.47 + 0.56 * cheekDrop - 0.16 * napeLift;
            const bangSplits =
                gauss(absT, 0.22, 0.08) * 0.65 +
                gauss(absT, 0.54, 0.09) * 0.75 +
                gauss(absT, 1.25, 0.14) * 0.45;

            hemPhi -= 0.075 * bangSplits;

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.022;
            if (isInner) phi = Math.max(0.2, hemPhi - 0.075);

            const midBelt = smoothstep(0.14, 0.55, u);
            const sideFullness =
                smoothstep(0.5, 1.35, absT) * (1 - smoothstep(1.9, 2.7, absT));

            let scale = 1.095 + 0.042 * sideFullness * midBelt;
            scale -= 0.012 * smoothstep(0.75, 1.0, u);
            scale -= 0.024 * bangSplits * smoothstep(0.32, 0.85, u);

            if (isLip) scale -= 0.032;
            if (isInner) scale = 0.89;

            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);
            const x = HEAD_RX * scale * sinPhi * Math.sin(theta);
            const y = HEAD_RY * scale * cosPhi;
            const z = HEAD_RZ * scale * sinPhi * Math.cos(theta);

            const idx = i * rowStride + j;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            uvs[idx * 2] = j / radialSegs;
            uvs[idx * 2 + 1] = u;

            const heightGrad = 0.83 + 0.15 * smoothstep(-0.12, 0.19, y);
            const grooveAO = 0.028 * bangSplits * smoothstep(0.32, 0.85, u);
            const rimAO = isInner ? 0.12 : isLip ? 0.06 : 0;
            const shade = THREE.MathUtils.clamp(heightGrad - grooveAO - rimAO, 0.72, 0.98);

            colors[idx * 3] = shade;
            colors[idx * 3 + 1] = shade;
            colors[idx * 3 + 2] = shade;
        }
    }

    for (let i = 0; i < totalRings; i++) {
        for (let j = 0; j < radialSegs; j++) {
            const a = i * rowStride + j;
            const b = (i + 1) * rowStride + j;
            const c = (i + 1) * rowStride + (j + 1);
            const d = i * rowStride + (j + 1);
            indices.push(a, b, d, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
    for (let j = 0; j <= radialSegs; j++) {
        norm.setXYZ(j, 0, 1, 0);
    }
    averageSeamNormals(geo, totalRings, radialSegs, 1);

    return geo;
}

function createSculptedBun(side: -1 | 1): THREE.BufferGeometry {
    const geo = new THREE.SphereGeometry(0.084, 18, 14);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    // Subtle twisted-coil ridges + flattened ovoid volume
    for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);

        const ang = Math.atan2(vy, vz);
        const swirl = 1 + 0.045 * Math.sin(ang * 4 + vx * 24);
        vx *= 0.88 * swirl;
        vy *= 1.04 * swirl;
        vz *= 0.96 * swirl;

        pos.setXYZ(i, vx, vy, vz);
    }

    // Orient bun outward from upper-rear temple and seat base inside the hair shell
    const rot = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(0.18, side * -0.42, side * -0.35),
    );
    geo.applyMatrix4(rot);
    geo.translate(side * 0.186, 0.118, -0.096);
    geo.computeVertexNormals();

    for (let i = 0; i < pos.count; i++) {
        const vy = pos.getY(i);
        const shade = THREE.MathUtils.clamp(0.81 + 0.17 * smoothstep(0.02, 0.21, vy), 0.76, 0.98);
        colors[i * 3] = shade;
        colors[i * 3 + 1] = shade;
        colors[i * 3 + 2] = shade;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
}

function createHairTieRing(side: -1 | 1): THREE.BufferGeometry {
    const geo = new THREE.TorusGeometry(0.056, 0.011, 8, 18);
    // Align torus axis toward the bun outward vector
    const axis = new THREE.Vector3(side * 0.78, 0.48, -0.39).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(quat));
    geo.translate(side * 0.156, 0.098, -0.082);

    // Populate vertex colors so mergeIndexedGeometries stays uniform
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    colors.fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
}

export function buildTwinBunsHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const customMats: THREE.Material[] = [];

    // 1. Primary bob-bangs shell
    const shellGeo = createBunsShellGeometry();
    geos.push(shellGeo);
    const shellMesh = new THREE.Mesh(shellGeo, material);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    group.add(shellMesh);

    // 2. Merged symmetrical sculpted twin buns
    const bunsGeo = mergeIndexedGeometries([createSculptedBun(-1), createSculptedBun(1)]);
    geos.push(bunsGeo);
    const bunsMesh = new THREE.Mesh(bunsGeo, material);
    bunsMesh.castShadow = true;
    bunsMesh.receiveShadow = true;
    group.add(bunsMesh);

    // 3. Merged satin-brass hair bands
    const tiesGeo = mergeIndexedGeometries([createHairTieRing(-1), createHairTieRing(1)]);
    geos.push(tiesGeo);
    const tieMat = new THREE.MeshStandardMaterial({
        color: 0xe2c78e,
        roughness: 0.36,
        metalness: 0.58,
    });
    customMats.push(tieMat);
    const tiesMesh = new THREE.Mesh(tiesGeo, tieMat);
    tiesMesh.castShadow = true;
    tiesMesh.receiveShadow = true;
    group.add(tiesMesh);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of customMats) m.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'twinBuns',
    label: 'Twin Buns',
    description: 'Soft brow bangs topped with tidy twin buns and brass bands',
    order: 50,
    build: buildTwinBunsHair,
};