import * as THREE from 'three';
import {
    addAhogeStrands,
    createBlendedLockGeometry,
    mergeHairGeometries,
    WANDERER_HEAD_RX as HEAD_RX,
    WANDERER_HEAD_RY as HEAD_RY,
    WANDERER_HEAD_RZ as HEAD_RZ,
    type HairStyleBuildResult,
    type HairStyleDefinition,
} from './HairStyle';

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

/**
 * Clean, handsome swept-back masculine crop shell with crisp chevron nape taper
 * (no spiky back tufts) and soft sculpted directional hair grooves.
 */
function createCleanWardenShell(): THREE.BufferGeometry {
    const radialSegs = 72;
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

            const frontToSide = smoothstep(0.42, 1.2, absT);
            const sideToBack = smoothstep(1.5, 2.55, absT);

            let basePhi = 1.28 * (1 - frontToSide) + 1.66 * frontToSide;
            basePhi = basePhi * (1 - sideToBack) + 1.94 * sideToBack;

            // Gentle handsome V-taper down the center nape
            basePhi += 0.1 * gauss(Math.PI - absT, 0.0, 0.45);

            const partGroove = gauss(signedT, -0.32, 0.16);
            const lobeGroove = Math.min(
                1,
                0.75 * gauss(signedT, 0.46, 0.14) +
                    0.7 * gauss(absT, 1.02, 0.15) +
                    0.6 * gauss(absT, 1.78, 0.18) +
                    0.55 * gauss(absT, 2.48, 0.18),
            );

            const hemPhi = basePhi - 0.16 * partGroove - 0.055 * lobeGroove;

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.022;
            if (isInner) phi = Math.max(0.22, hemPhi - 0.085);

            const midBelt = smoothstep(0.1, 0.56, u) * (1 - 0.34 * smoothstep(0.74, 1.0, u));
            const crownLoft = (1 - smoothstep(0.32, 0.9, u)) * 0.055;
            const sideFullness =
                smoothstep(0.45, 1.25, absT) * (1 - smoothstep(1.9, 2.7, absT));
            const backLoft = smoothstep(1.55, 2.65, absT) * smoothstep(0.16, 0.68, u);

            let scale =
                1.092 +
                crownLoft * 0.68 +
                0.042 * sideFullness * midBelt +
                0.036 * backLoft;
            scale -= 0.032 * smoothstep(0.68, 1.0, u);

            const partStrength = smoothstep(0.12, 0.58, u);
            const lobeStrength = smoothstep(0.28, 0.86, u);
            scale += 0.014 * (1 - lobeGroove) * lobeStrength;
            scale -= 0.038 * partGroove * partStrength;
            scale -= 0.024 * lobeGroove * lobeStrength;

            if (isLip) scale -= 0.034;
            if (isInner) scale = 0.91;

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

            const heightGrad = 0.84 + 0.15 * smoothstep(-0.1, 0.21, y);
            const grooveAO =
                0.048 * partGroove * partStrength + 0.032 * lobeGroove * lobeStrength;
            const rimAO = isInner ? 0.13 : isLip ? 0.065 : 0;
            const shade = THREE.MathUtils.clamp(heightGrad - grooveAO - rimAO, 0.72, 0.99);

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

/**
 * Linear alpha lookup texture for the undercut taper fade (matches curtainHair.ts).
 * uv.y = 0 -> transparent (bottom/front fade-out), uv.y = 1 -> opaque (tucked under hem).
 */
function createNapeFadeAlphaTexture(): THREE.CanvasTexture {
    const w = 64;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const data = img.data;

    for (let y = 0; y < h; y++) {
        // CanvasTexture has flipY = true: y = 0 is uv.y = 1, y = h - 1 is uv.y = 0
        const v = 1 - y / (h - 1);

        for (let x = 0; x < w; x++) {
            const phase = (x / w) * Math.PI * 2;
            const fineGrain =
                (Math.sin(phase * 14) * 0.6 + Math.sin(phase * 27 + 1.3) * 0.4) *
                0.045 *
                smoothstep(0.05, 0.25, v) *
                (1 - smoothstep(0.75, 0.98, v));

            // Keep the bottom 2 rows strictly 0 so bilinear filtering never bleeds
            const alpha = y >= h - 2 ? 0 : THREE.MathUtils.clamp(v + fineGrain, 0, 1);
            const byte = Math.round(alpha * 255);

            const idx = (y * w + x) * 4;
            data[idx] = byte;
            data[idx + 1] = byte;
            data[idx + 2] = byte;
            data[idx + 3] = 255;
        }
    }

    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
}

/**
 * Thin, skin-hugging undercut taper layer under the back and sides that fades
 * cleanly into the head mesh above the scarf (exact curtainHair.ts pattern).
 */
function createNapeFadeGeometry(): THREE.BufferGeometry {
    const radialSegs = 72;
    const rings = 18;
    const rowStride = radialSegs + 1;
    const vertCount = (rings + 1) * rowStride;

    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= rings; i++) {
        const v = i / rings;

        for (let j = 0; j <= radialSegs; j++) {
            const theta = (j / radialSegs) * Math.PI * 2;
            const signedT = theta > Math.PI ? theta - Math.PI * 2 : theta;
            const absT = Math.abs(signedT);

            const frontToSide = smoothstep(0.42, 1.2, absT);
            const sideToBack = smoothstep(1.5, 2.55, absT);
            let hemPhi = 1.28 * (1 - frontToSide) + 1.66 * frontToSide;
            hemPhi = hemPhi * (1 - sideToBack) + 1.94 * sideToBack;
            hemPhi += 0.1 * gauss(Math.PI - absT, 0.0, 0.45);

            const sideMask = smoothstep(1.02, 1.44, absT);
            const backWeight = smoothstep(1.45, 2.55, absT);

            const fadeDrop = 0.46 * (1 - backWeight) + 0.82 * backWeight;
            const phiStart = hemPhi - 0.1;
            const phiEnd = Math.min(Math.PI - 0.18, hemPhi + fadeDrop);
            const phi = phiStart + v * (phiEnd - phiStart);

            const scale = 1.018 - 0.006 * v;
            const sinPhi = Math.sin(phi);
            const cosPhi = Math.cos(phi);

            const idx = i * rowStride + j;
            positions[idx * 3] = HEAD_RX * scale * sinPhi * Math.sin(theta);
            positions[idx * 3 + 1] = HEAD_RY * scale * cosPhi;
            positions[idx * 3 + 2] = HEAD_RZ * scale * sinPhi * Math.cos(theta);

            const vertFade = Math.pow(1 - smoothstep(0.24, 1.0, v), 1.12);
            const alpha = vertFade * sideMask * 0.92;

            uvs[idx * 2] = (j / radialSegs) * 4;
            uvs[idx * 2 + 1] = THREE.MathUtils.clamp(alpha, 0, 1);

            const shade = 0.78 + 0.11 * smoothstep(0.0, 0.5, v);
            colors[idx * 3] = shade;
            colors[idx * 3 + 1] = shade;
            colors[idx * 3 + 2] = shade;
        }
    }

    for (let i = 0; i < rings; i++) {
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
    averageSeamNormals(geo, rings, radialSegs, 0);
    return geo;
}

function buildRibbonTube(
    pts: readonly THREE.Vector3[],
    segCount: number,
    radSegs: number,
    radiusAt: (u: number) => readonly [number, number],
): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3([...pts], false, 'catmullrom', 0.5);
    const rowStride = radSegs + 1;
    const vertCount = (segCount + 1) * rowStride;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const center = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const outward = new THREE.Vector3();
    const binormal = new THREE.Vector3();

    for (let i = 0; i <= segCount; i++) {
        const u = i / segCount;
        curve.getPoint(u, center);
        curve.getTangent(u, tangent).normalize();

        outward.copy(center).normalize();
        outward.addScaledVector(tangent, -outward.dot(tangent)).normalize();
        binormal.crossVectors(tangent, outward).normalize();

        const [rOut, rHeight] = radiusAt(u);
        for (let j = 0; j <= radSegs; j++) {
            const v = (j / radSegs) * Math.PI * 2;
            const c = Math.cos(v);
            const s = Math.sin(v);
            const idx = i * rowStride + j;
            positions[idx * 3] = center.x + outward.x * c * rOut + binormal.x * s * rHeight;
            positions[idx * 3 + 1] = center.y + outward.y * c * rOut + binormal.y * s * rHeight;
            positions[idx * 3 + 2] = center.z + outward.z * c * rOut + binormal.z * s * rHeight;
            uvs[idx * 2] = j / radSegs;
            uvs[idx * 2 + 1] = u;
        }
    }

    for (let i = 0; i < segCount; i++) {
        for (let j = 0; j < radSegs; j++) {
            const a = i * rowStride + j;
            const b = (i + 1) * rowStride + j;
            const c = (i + 1) * rowStride + (j + 1);
            const d = i * rowStride + (j + 1);
            indices.push(a, b, d, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function sampleWardenBandPoint(theta: number, scaleOffset = 0, phiOffset = 0): THREE.Vector3 {
    const absT = Math.abs(theta);
    // Account for tube inner radius so zero white hair ever peeks through the circlet band
    const sideBulge = Math.sin(absT);
    const frontClear = Math.max(0, Math.cos(absT)) * 0.02;
    const bandScale = 1.225 + 0.024 * sideBulge + frontClear + scaleOffset;
    const phi =
        0.84 + 0.14 * smoothstep(0.0, 1.05, absT) + 0.1 * smoothstep(1.2, 2.4, absT) + phiOffset;
    return new THREE.Vector3(
        HEAD_RX * bandScale * Math.sin(phi) * Math.sin(theta),
        HEAD_RY * bandScale * Math.cos(phi),
        HEAD_RZ * bandScale * Math.sin(phi) * Math.cos(theta),
    );
}

function buildCanalCrown(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    // 1. Clean sculpted undercut-taper masculine hair shell + swept brow locks (NO back spikes!)
    const hairParts: THREE.BufferGeometry[] = [createCleanWardenShell()];

    hairParts.push(
        createBlendedLockGeometry(
            [
                [-0.045, 0.148, HEAD_RZ * 0.92],
                [0.022, 0.116, HEAD_RZ * 1.06],
                [0.095, 0.064, HEAD_RZ * 0.99],
                [HEAD_RX * 0.9, 0.008, HEAD_RZ * 0.72],
            ],
            0.076,
            0.036,
            [0.82, 0.98],
        ),
        createBlendedLockGeometry(
            [
                [-0.012, 0.156, HEAD_RZ * 0.88],
                [0.068, 0.13, HEAD_RZ * 0.99],
                [HEAD_RX * 0.86, 0.066, HEAD_RZ * 0.78],
            ],
            0.062,
            0.03,
            [0.83, 0.99],
        ),
        createBlendedLockGeometry(
            [
                [-0.056, 0.144, HEAD_RZ * 0.93],
                [-HEAD_RX * 0.56, 0.096, HEAD_RZ * 1.02],
                [-HEAD_RX * 0.98, 0.022, HEAD_RZ * 0.72],
            ],
            0.062,
            0.03,
            [0.81, 0.98],
        ),
    );

    const mergedHairGeo = mergeHairGeometries(hairParts);
    geos.push(mergedHairGeo);
    const hairMesh = new THREE.Mesh(mergedHairGeo, material);
    hairMesh.castShadow = true;
    hairMesh.receiveShadow = true;
    group.add(hairMesh);

    // 2. Clean undercut nape fade (strictly behind temples & back nape, 2D edge-faded alpha)
    const fadeAlphaTex = createNapeFadeAlphaTexture();
    const fadeMat = material.clone() as THREE.MeshStandardMaterial;
    fadeMat.transparent = true;
    fadeMat.depthWrite = false;
    fadeMat.alphaMap = fadeAlphaTex;
    fadeMat.polygonOffset = true;
    fadeMat.polygonOffsetFactor = -1;
    fadeMat.polygonOffsetUnits = -1;
    fadeMat.needsUpdate = true;
    mats.push(fadeMat);

    const fadeGeo = createNapeFadeGeometry();
    geos.push(fadeGeo);
    const fadeMesh = new THREE.Mesh(fadeGeo, fadeMat);
    fadeMesh.receiveShadow = true;
    group.add(fadeMesh);

    // Subtle single crown cowlick
    const cowlickGeos = addAhogeStrands(group, material, [
        {
            points: [
                [-0.016, HEAD_RY * 1.08, 0.018],
                [0.018, HEAD_RY * 1.24, -0.018],
                [0.056, HEAD_RY * 1.27, -0.062],
            ],
            width: 0.028,
            thickness: 0.014,
        },
    ]);
    geos.push(...cowlickGeos);

    // 3. Regal Sunken Valley Warden Crown (matches Rain-Charm Crown's richness from front AND back)
    const reedBandMat = new THREE.MeshStandardMaterial({
        color: 0xa6834c,
        roughness: 0.62,
        metalness: 0.16,
    });
    const goldBrassMat = new THREE.MeshStandardMaterial({
        color: 0xf0d588,
        emissive: 0x4a3818,
        emissiveIntensity: 0.24,
        roughness: 0.26,
        metalness: 0.78,
    });
    const mossLeafMat = new THREE.MeshStandardMaterial({
        color: 0x528267,
        roughness: 0.62,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
        color: 0x3f685c,
        roughness: 0.78,
        side: THREE.DoubleSide,
    });
    const wispMat = new THREE.MeshStandardMaterial({
        color: 0xe4fdff,
        emissive: 0x76ecf2,
        emissiveIntensity: 1.4,
        roughness: 0.16,
    });
    const wispHaloMat = new THREE.MeshBasicMaterial({
        color: 0x9ef4fa,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });
    mats.push(reedBandMat, goldBrassMat, mossLeafMat, ribbonMat, wispMat, wispHaloMat);

    // Full sculpted braided reed & gold-edged circlet hugging the hair crown snugly all the way around
    const fullBandPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 36; i++) {
        const theta = -Math.PI + (i / 36) * Math.PI * 2;
        fullBandPts.push(sampleWardenBandPoint(theta, 0.0));
    }
    const baseBandGeo = buildRibbonTube(fullBandPts, 42, 8, (u) => {
        const front = Math.sin(u * Math.PI);
        return [0.0085 + 0.004 * front, 0.011 + 0.006 * front];
    });
    geos.push(baseBandGeo);
    const baseBand = new THREE.Mesh(baseBandGeo, reedBandMat);
    baseBand.castShadow = true;
    group.add(baseBand);

    // Elevated sweeping gold Warden Diadem Arch rising proudly above the front crown
    const archPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 26; i++) {
        const t = i / 26;
        const theta = THREE.MathUtils.lerp(-1.05, 1.05, t);
        const rise = Math.pow(Math.sin(t * Math.PI), 1.35);
        archPts.push(sampleWardenBandPoint(theta, 0.015 + 0.05 * rise, -0.32 * rise));
    }
    const archGeo = buildRibbonTube(archPts, 32, 8, (u) => {
        const front = Math.sin(u * Math.PI);
        return [0.0055 + 0.0045 * front, 0.0065 + 0.0075 * front];
    });
    geos.push(archGeo);
    const archMesh = new THREE.Mesh(archGeo, goldBrassMat);
    archMesh.castShadow = true;
    group.add(archMesh);

    // Sweeping twin reed-blade gold wings curving upward on either side of the peak
    for (const side of [-1, 1] as const) {
        const wingPts = [
            sampleWardenBandPoint(side * 0.92, 0.01, -0.02),
            sampleWardenBandPoint(side * 0.58, 0.045, -0.22),
            sampleWardenBandPoint(side * 0.3, 0.08, -0.42),
            sampleWardenBandPoint(side * 0.16, 0.105, -0.54),
        ];
        const wingGeo = buildRibbonTube(wingPts, 18, 6, (u) => {
            const taper = Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.82);
            return [0.004 + 0.0045 * taper, 0.004 + 0.006 * taper];
        });
        geos.push(wingGeo);
        const wing = new THREE.Mesh(wingGeo, goldBrassMat);
        wing.castShadow = true;
        group.add(wing);

        // Tall sculptural reed-antler prong flanking the floating soul-wisp
        const antlerPts = [
            sampleWardenBandPoint(side * 0.24, 0.04, -0.26),
            sampleWardenBandPoint(side * 0.19, 0.1, -0.44),
            sampleWardenBandPoint(side * 0.11, 0.18, -0.58),
        ];
        const antlerGeo = buildRibbonTube(antlerPts, 14, 6, (u) => {
            const s = 1 - u * 0.65;
            return [0.0065 * s, 0.0065 * s];
        });
        geos.push(antlerGeo);
        const antler = new THREE.Mesh(antlerGeo, goldBrassMat);
        antler.castShadow = true;
        group.add(antler);
    }

    // Floating luminous soul-wisp diamond & soft halo seated high at the crown apex
    const peakPt = sampleWardenBandPoint(0, 0.055, -0.32);
    const wispGeo = new THREE.OctahedronGeometry(0.028, 0);
    wispGeo.scale(0.82, 1.48, 0.82);
    const wispHaloGeo = new THREE.SphereGeometry(0.048, 12, 10);
    const gemGeo = new THREE.OctahedronGeometry(0.013, 0);
    gemGeo.scale(0.84, 1.28, 0.68);
    geos.push(wispGeo, wispHaloGeo, gemGeo);

    const wisp = new THREE.Mesh(wispGeo, wispMat);
    wisp.position.set(0, peakPt.y + 0.068, peakPt.z - 0.008);
    group.add(wisp);

    const wispHalo = new THREE.Mesh(wispHaloGeo, wispHaloMat);
    wispHalo.position.copy(wisp.position);
    group.add(wispHalo);

    // Glowing temple & brow accent gems + mossy valley willow-leaf clusters around the circlet
    const browGem = new THREE.Mesh(gemGeo, wispMat);
    browGem.position.copy(sampleWardenBandPoint(0, 0.02, 0.0));
    browGem.scale.setScalar(1.18);
    group.add(browGem);

    const leafGeo = new THREE.SphereGeometry(0.022, 8, 6);
    const rivetGeo = new THREE.SphereGeometry(0.0095, 8, 6);
    geos.push(leafGeo, rivetGeo);

    for (const side of [-1, 1] as const) {
        const templePt = sampleWardenBandPoint(side * 0.92, 0.015, 0);
        const templeGem = new THREE.Mesh(gemGeo, wispMat);
        templeGem.position.copy(templePt);
        templeGem.rotation.z = -side * 0.4;
        group.add(templeGem);

        for (const a of [0.65, 1.45, 2.25]) {
            const pt = sampleWardenBandPoint(side * a, 0.01, -0.02);
            const leaf = new THREE.Mesh(leafGeo, mossLeafMat);
            leaf.position.copy(pt);
            leaf.scale.set(0.45, 0.3, 1.55);
            leaf.rotation.y = side * a + side * 0.45;
            leaf.rotation.x = -0.22;
            group.add(leaf);
        }
    }

    // Ceremonial rear brass clasp & twin curved valley-moss spirit ribbons draping along the back hair
    const rearPt = sampleWardenBandPoint(Math.PI, 0.008, 0.0);
    const rearClasp = new THREE.Mesh(rivetGeo, goldBrassMat);
    rearClasp.position.copy(rearPt);
    rearClasp.scale.set(2.1, 1.4, 1.1);
    group.add(rearClasp);

    const rearGem = new THREE.Mesh(gemGeo, wispMat);
    rearGem.position.set(rearPt.x, rearPt.y, rearPt.z - 0.01);
    rearGem.scale.setScalar(0.85);
    group.add(rearGem);

    const tipBrassGeo = new THREE.BoxGeometry(0.022, 0.016, 0.008);
    geos.push(tipBrassGeo);

    for (const side of [-1, 1] as const) {
        const ribPts = [
            new THREE.Vector3(rearPt.x + side * 0.014, rearPt.y - 0.004, rearPt.z - 0.004),
            new THREE.Vector3(rearPt.x + side * 0.036, rearPt.y - 0.048, rearPt.z - 0.018),
            new THREE.Vector3(rearPt.x + side * 0.056, rearPt.y - 0.095, rearPt.z - 0.012),
            new THREE.Vector3(rearPt.x + side * 0.072, rearPt.y - 0.132, rearPt.z + 0.004),
        ];
        const ribGeo = buildRibbonTube(ribPts, 12, 6, (u) => [
            0.0035,
            0.011 + 0.004 * u,
        ]);
        geos.push(ribGeo);
        const strip = new THREE.Mesh(ribGeo, ribbonMat);
        strip.castShadow = true;
        group.add(strip);

        const endPt = ribPts[ribPts.length - 1]!;
        const tip = new THREE.Mesh(tipBrassGeo, goldBrassMat);
        tip.position.copy(endPt);
        tip.rotation.set(0.18, 0, side * 0.28);
        group.add(tip);
    }

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
            fadeAlphaTex.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'canalCrown',
    label: 'Canal Crown',
    description: 'Clean swept undercut topped with a winged reed-and-gold warden crown and floating wisp',
    order: 31,
    build: buildCanalCrown,
};
