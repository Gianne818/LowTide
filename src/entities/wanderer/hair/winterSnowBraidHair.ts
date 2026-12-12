import * as THREE from 'three';

export interface HairStyleBuildResult {
    readonly group: THREE.Group;
    dispose(): void;
}

export interface HairStyleDefinition {
    readonly id: string;
    readonly label: string;
    readonly description: string;
    readonly order?: number;
    readonly build: (material: THREE.Material) => HairStyleBuildResult;
}

// Exact Wanderer head ellipsoid dimensions inside headPivot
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
    startRing = 0
): void {
    const norm = geo.getAttribute('normal');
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

interface HemSample {
    hemPhi: number;
    partGroove: number;
    lobeGroove: number;
}

function sampleWinterBraidHairline(signedT: number): HemSample {
    const absT = Math.abs(signedT);

    // Front stays above brows (phi ~ 1.32) with soft parted framing down cheeks (phi ~ 1.88) and warm nape (1.96)
    const sideMix = smoothstep(0.45, 1.32, absT);
    const backMix = smoothstep(1.45, 2.55, absT);

    let hemPhi = 1.34 * (1 - sideMix) + 1.88 * sideMix;
    hemPhi = hemPhi * (1 - backMix) + 1.98 * backMix;

    // Gentle asymmetric off-center part notch at signedT = -0.22 (leaves brows/eyes clearly open)
    const partNotch = gauss(signedT, -0.22, 0.22);
    hemPhi -= 0.16 * partNotch;

    // Soft framing bang splits near temples
    const templeSplitL = gauss(signedT, 0.56, 0.14);
    const templeSplitR = gauss(signedT, -0.68, 0.14);
    hemPhi -= 0.08 * (templeSplitL + templeSplitR);

    // Subtle nape contour tuck
    const backGroove = gauss(absT, 2.35, 0.24) + 0.6 * gauss(absT, Math.PI, 0.22);
    hemPhi -= 0.045 * backGroove;

    const partGroove = Math.min(1, partNotch * 0.95);
    const lobeGroove = Math.min(1, (templeSplitL + templeSplitR) * 0.65 + backGroove * 0.35);

    return { hemPhi, partGroove, lobeGroove };
}

function createWinterCrownShellGeometry(): THREE.BufferGeometry {
    const radialSegs = 68;
    const outerRings = 20;
    const totalRings = outerRings + 2; // +1 rounded hem lip, +1 tucked inner wall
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

            const { hemPhi, partGroove, lobeGroove } = sampleWinterBraidHairline(signedT);

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.022;
            if (isInner) phi = Math.max(0.24, hemPhi - 0.08);

            // Smooth crown scale (~1.095) so headbands at r ~ 0.208-0.214 sit cleanly with zero clipping
            const midBelt = smoothstep(0.16, 0.58, u) * (1 - 0.35 * smoothstep(0.75, 1.0, u));
            const sideFullness = smoothstep(0.45, 1.35, absT) * (1 - smoothstep(1.95, 2.75, absT));
            const backLoft = smoothstep(1.65, 2.65, absT) * smoothstep(0.2, 0.68, u);

            let s = 1.095 + 0.032 * sideFullness * midBelt + 0.028 * backLoft;
            s -= 0.02 * smoothstep(0.68, 1.0, u);

            // Fade parting/lobe grooves to 0 near top crown so top-down silhouette stays smooth
            const partStrength = smoothstep(0.16, 0.62, u);
            const lobeStrength = smoothstep(0.32, 0.85, u);

            s += 0.014 * (1 - lobeGroove) * lobeStrength;
            s -= 0.044 * partGroove * partStrength;
            s -= 0.028 * lobeGroove * lobeStrength;

            if (isLip) s -= 0.034;
            if (isInner) s = 0.89;

            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);
            const x = HEAD_RX * s * sinPhi * Math.sin(theta);
            const y = HEAD_RY * s * cosPhi;
            const z = HEAD_RZ * s * sinPhi * Math.cos(theta);

            const idx = i * rowStride + j;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            uvs[idx * 2] = j / radialSegs;
            uvs[idx * 2 + 1] = u;

            // Linear grayscale vertex colors (0.78 in grooves/nape -> 0.98 on crown)
            const heightGrad = 0.84 + 0.14 * smoothstep(-0.14, 0.19, y);
            const grooveAO = 0.045 * partGroove * partStrength + 0.03 * lobeGroove * lobeStrength;
            const rimAO = isInner ? 0.08 : isLip ? 0.04 : 0;
            const shade = THREE.MathUtils.clamp(heightGrad - grooveAO - rimAO, 0.78, 0.98);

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

    // Pin apex normals to (0, 1, 0) to eliminate crown pole pinching
    const norm = geo.getAttribute('normal');
    for (let j = 0; j <= radialSegs; j++) {
        norm.setXYZ(j, 0, 1, 0);
    }
    averageSeamNormals(geo, totalRings, radialSegs, 1);

    return geo;
}

function mergeHairParts(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
    let totalVerts = 0;
    for (const part of parts) {
        totalVerts += part.getAttribute('position').count;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    let offset = 0;

    for (const part of parts) {
        const pos = part.getAttribute('position');
        let norm = part.getAttribute('normal');
        if (!norm) {
            part.computeVertexNormals();
            norm = part.getAttribute('normal');
        }
        const col = part.getAttribute('color');
        const uv = part.getAttribute('uv');

        for (let i = 0; i < pos.count; i++) {
            const dst3 = (offset + i) * 3;
            const dst2 = (offset + i) * 2;
            positions[dst3] = pos.getX(i);
            positions[dst3 + 1] = pos.getY(i);
            positions[dst3 + 2] = pos.getZ(i);
            normals[dst3] = norm.getX(i);
            normals[dst3 + 1] = norm.getY(i);
            normals[dst3 + 2] = norm.getZ(i);
            colors[dst3] = col ? col.getX(i) : 0.9;
            colors[dst3 + 1] = col ? col.getY(i) : 0.9;
            colors[dst3 + 2] = col ? col.getZ(i) : 0.9;
            uvs[dst2] = uv ? uv.getX(i) : 0;
            uvs[dst2 + 1] = uv ? uv.getY(i) : 0;
        }
        offset += pos.count;
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    return merged;
}

function paintGrayscaleHairPart(
    raw: THREE.BufferGeometry,
    shadeLow: number,
    shadeHigh: number,
    yMin: number,
    yMax: number,
    matrix?: THREE.Matrix4
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (matrix) g.applyMatrix4(matrix);
    g.computeVertexNormals();

    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const span = Math.max(0.001, yMax - yMin);

    for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getY(i) - yMin) / span, 0, 1);
        const shade = THREE.MathUtils.clamp(shadeLow + (shadeHigh - shadeLow) * t, 0.78, 0.98);
        col[i * 3] = shade;
        col[i * 3 + 1] = shade;
        col[i * 3 + 2] = shade;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!g.getAttribute('uv')) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    }
    return g;
}

function createBraidAndFramingGeometry(): {
    geometry: THREE.BufferGeometry;
    tiePoint: THREE.Vector3;
    tieTangent: THREE.Vector3;
} {
    const parts: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);

    // Side-swept winter braid anchored cleanly inside the back-left shell and draping over +X shoulder
    const braidCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.06, -0.02, -0.155),
        new THREE.Vector3(0.155, -0.095, -0.115),
        new THREE.Vector3(0.198, -0.195, -0.035),
        new THREE.Vector3(0.192, -0.295, 0.048),
        new THREE.Vector3(0.172, -0.375, 0.095),
    ]);

    const plaitCount = 11;
    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    const sideOffset = new THREE.Vector3();
    const scaleVec = new THREE.Vector3();
    const twistQ = new THREE.Quaternion();

    for (let i = 0; i < plaitCount; i++) {
        const t = 0.06 + (i / (plaitCount - 1)) * 0.78;
        braidCurve.getPoint(t, pt);
        braidCurve.getTangent(t, tan).normalize();

        right.crossVectors(tan, up);
        if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
        else right.normalize();

        const sideSign = i % 2 === 0 ? 1 : -1;
        const taper = 1 - t * 0.34;
        const rx = 0.046 * taper;
        const ry = 0.056 * taper;
        const rz = 0.036 * taper;

        sideOffset.copy(pt).addScaledVector(right, sideSign * 0.015 * taper);
        q.setFromUnitVectors(up, tan);
        twistQ.setFromAxisAngle(tan, sideSign * 0.55);
        q.premultiply(twistQ);

        scaleVec.set(rx, ry, rz);
        m.compose(sideOffset, q, scaleVec);

        const shadeLow = i % 2 === 0 ? 0.8 : 0.78;
        const shadeHigh = i % 2 === 0 ? 0.94 : 0.9;
        parts.push(
            paintGrayscaleHairPart(
                new THREE.SphereGeometry(1, 9, 7),
                shadeLow,
                shadeHigh,
                -0.42,
                0.0,
                m
            )
        );
    }

    // Soft flared hair tassel tip below the ribbon tie
    const tiePoint = braidCurve.getPoint(0.86);
    const tieTangent = braidCurve.getTangent(0.86).normalize();
    const tipPos = braidCurve.getPoint(0.96);
    q.setFromUnitVectors(up, tieTangent);
    m.compose(tipPos, q, new THREE.Vector3(1, 1, 1));
    parts.push(
        paintGrayscaleHairPart(
            new THREE.CylinderGeometry(0.022, 0.044, 0.095, 8),
            0.8,
            0.93,
            -0.45,
            -0.28,
            m
        )
    );

    // Subtle right-side cheek framing lock (rooted safely inside shell)
    const cheekCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.145, 0.06, 0.04),
        new THREE.Vector3(-0.186, -0.02, 0.092),
        new THREE.Vector3(-0.172, -0.115, 0.112),
        new THREE.Vector3(-0.142, -0.175, 0.105),
    ]);
    parts.push(
        paintGrayscaleHairPart(
            new THREE.TubeGeometry(cheekCurve, 10, 0.026, 7, false),
            0.81,
            0.94,
            -0.2,
            0.08
        )
    );

    const geometry = mergeHairParts(parts);
    for (const p of parts) p.dispose();

    return { geometry, tiePoint, tieTangent };
}

function buildFestiveBraidTie(
    tiePoint: THREE.Vector3,
    tieTangent: THREE.Vector3,
    ownedGeometries: THREE.BufferGeometry[],
    ownedMaterials: THREE.Material[]
): THREE.Group {
    const tieGroup = new THREE.Group();
    tieGroup.position.copy(tiePoint);
    tieGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), tieTangent);

    const ribbonMat = new THREE.MeshStandardMaterial({
        color: 0xb83b3b,
        roughness: 0.72,
        metalness: 0.04,
    });
    ownedMaterials.push(ribbonMat);

    // Wrapped ribbon band around braid neck
    const bandGeo = new THREE.TorusGeometry(0.032, 0.011, 6, 12);
    bandGeo.rotateX(Math.PI / 2);
    const bandMesh = new THREE.Mesh(bandGeo, ribbonMat);
    tieGroup.add(bandMesh);
    ownedGeometries.push(bandGeo);

    // Two cozy bow loops + short ribbon tails
    const loopGeo = new THREE.TorusGeometry(0.024, 0.0085, 6, 10);
    for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(loopGeo, ribbonMat);
        loop.position.set(side * 0.026, 0.004, 0.034);
        loop.rotation.set(0.25, side * 0.45, side * 0.25);
        tieGroup.add(loop);
    }
    ownedGeometries.push(loopGeo);

    const tailGeo = new THREE.BoxGeometry(0.014, 0.056, 0.006);
    for (const side of [-1, 1]) {
        const tail = new THREE.Mesh(tailGeo, ribbonMat);
        tail.position.set(side * 0.016, -0.028, 0.034);
        tail.rotation.set(0.2, 0, side * -0.26);
        tieGroup.add(tail);
    }
    ownedGeometries.push(tailGeo);

    // Miniature brushed-gold bell hanging from ribbon knot
    const bellGeo = new THREE.SphereGeometry(0.016, 8, 7);
    const bellMat = new THREE.MeshStandardMaterial({
        color: 0xe6c36f,
        roughness: 0.34,
        metalness: 0.64,
    });
    const bellMesh = new THREE.Mesh(bellGeo, bellMat);
    bellMesh.position.set(0, -0.016, 0.042);
    tieGroup.add(bellMesh);
    ownedGeometries.push(bellGeo);
    ownedMaterials.push(bellMat);

    return tieGroup;
}

export const hairStyle: HairStyleDefinition = {
    id: 'winterSnowBraid',
    label: 'Winter Snow-Braid',
    description:
        'A smooth, softly parted winter cut gathered into a chunky over-the-shoulder braid tied with a cranberry ribbon and tiny gold bell.',
    order: 50,
    build(material: THREE.Material): HairStyleBuildResult {
        const group = new THREE.Group();
        group.name = 'WinterSnowBraidHair';

        const ownedGeometries: THREE.BufferGeometry[] = [];
        const ownedMaterials: THREE.Material[] = [];

        // 1. Primary sculpted open-hem crown shell (uses caller's hair material)
        const crownGeo = createWinterCrownShellGeometry();
        const crownMesh = new THREE.Mesh(crownGeo, material);
        crownMesh.castShadow = true;
        crownMesh.receiveShadow = true;
        group.add(crownMesh);
        ownedGeometries.push(crownGeo);

        // 2. Side-swept winter braid & framing lock (uses caller's hair material)
        const { geometry: braidGeo, tiePoint, tieTangent } = createBraidAndFramingGeometry();
        const braidMesh = new THREE.Mesh(braidGeo, material);
        braidMesh.castShadow = true;
        braidMesh.receiveShadow = true;
        group.add(braidMesh);
        ownedGeometries.push(braidGeo);

        // 3. Festive cranberry ribbon & miniature brass bell (own disposed materials)
        const tieGroup = buildFestiveBraidTie(tiePoint, tieTangent, ownedGeometries, ownedMaterials);
        group.add(tieGroup);

        return {
            group,
            dispose(): void {
                // Dispose only owned geometries & accent materials; never dispose caller's hair material
                for (const g of ownedGeometries) g.dispose();
                for (const m of ownedMaterials) m.dispose();
                ownedGeometries.length = 0;
                ownedMaterials.length = 0;
            },
        };
    },
};