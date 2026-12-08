import * as THREE from 'three';
import {
    addAhogeStrands,
    type AhogeSpec,
    type HairStyleBuildResult,
    type HairStyleDefinition,
} from './HairStyle';

const HEAD_RX = 0.18236;
const HEAD_RY = 0.1786;
const HEAD_RZ = 0.1974;

const TEMPLE_STRAND_SPECS: readonly AhogeSpec[] = [
    // Softly parted front brow sweeps curving from center part around the temples
    {
        points: [
            [0.018, 0.132, HEAD_RZ * 0.96],
            [HEAD_RX * 0.48, 0.105, HEAD_RZ * 0.99],
            [HEAD_RX * 0.92, 0.042, HEAD_RZ * 0.78],
            [HEAD_RX * 1.04, -0.01, HEAD_RZ * 0.42],
        ],
        width: 0.048,
        thickness: 0.024,
    },
    {
        points: [
            [-0.018, 0.132, HEAD_RZ * 0.96],
            [-HEAD_RX * 0.48, 0.105, HEAD_RZ * 0.99],
            [-HEAD_RX * 0.92, 0.042, HEAD_RZ * 0.78],
            [-HEAD_RX * 1.04, -0.01, HEAD_RZ * 0.42],
        ],
        width: 0.048,
        thickness: 0.024,
    },
    // Long curved face-framing strands draping past the cheeks & jaw with a gentle S-curve
    {
        points: [
            [HEAD_RX * 0.94, 0.042, HEAD_RZ * 0.46],
            [HEAD_RX * 1.09, -0.04, HEAD_RZ * 0.56],
            [HEAD_RX * 1.04, -0.145, HEAD_RZ * 0.48],
            [HEAD_RX * 1.12, -0.235, HEAD_RZ * 0.36],
        ],
        width: 0.036,
        thickness: 0.018,
    },
    {
        points: [
            [-HEAD_RX * 0.94, 0.042, HEAD_RZ * 0.46],
            [-HEAD_RX * 1.09, -0.04, HEAD_RZ * 0.56],
            [-HEAD_RX * 1.04, -0.145, HEAD_RZ * 0.48],
            [-HEAD_RX * 1.12, -0.235, HEAD_RZ * 0.36],
        ],
        width: 0.036,
        thickness: 0.018,
    },
    // Simple graceful ahoge sprout on the upper crown
    {
        points: [
            [0.004, HEAD_RY * 1.05, -0.02],
            [0.024, HEAD_RY * 1.24, -0.055],
            [0.046, HEAD_RY * 1.32, -0.105],
            [0.032, HEAD_RY * 1.23, -0.145],
        ],
        width: 0.032,
        thickness: 0.016,
    },
];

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

function sampleCrownHairline(signedT: number): {
    hemPhi: number;
    partGroove: number;
    lobeGroove: number;
} {
    const absT = Math.abs(signedT);
    // Open forehead arch to frame the face & forehead gem, sweeping low around sides & back to cover the nape
    const frontToSide = smoothstep(0.32, 1.15, absT);
    const sideToBack = smoothstep(1.15, 2.05, absT);

    let hemPhi = 1.24 + 0.58 * frontToSide + 0.6 * sideToBack;
    const partGroove = gauss(absT, 0.0, 0.16) + 0.55 * gauss(Math.PI - absT, 0.0, 0.18);
    const lobeGroove =
        0.75 * gauss(absT, 0.62, 0.14) +
        0.65 * gauss(absT, 1.32, 0.16) +
        0.55 * gauss(absT, 2.05, 0.18) +
        0.5 * gauss(absT, 2.65, 0.16);

    hemPhi -= 0.14 * gauss(absT, 0.0, 0.18);
    hemPhi -= 0.04 * lobeGroove;

    return { hemPhi, partGroove, lobeGroove };
}

function createEllipsoidHairShell(): THREE.BufferGeometry {
    const radialSegs = 64;
    const outerRings = 18;
    const totalRings = outerRings + 2; // +1 rounded lip, +1 tucked inner ring
    const rowStride = radialSegs + 1;
    const vertCount = (totalRings + 1) * rowStride;

    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];
    const tmpColor = new THREE.Color();

    for (let i = 0; i <= totalRings; i++) {
        const isLip = i === outerRings + 1;
        const isInner = i === outerRings + 2;
        const u = Math.min(1, i / outerRings);

        for (let j = 0; j <= radialSegs; j++) {
            const theta = (j / radialSegs) * Math.PI * 2;
            const signedT = theta > Math.PI ? theta - Math.PI * 2 : theta;
            const absT = Math.abs(signedT);

            const { hemPhi, partGroove, lobeGroove } = sampleCrownHairline(signedT);

            let phi = 0.003 + u * (hemPhi - 0.003);
            if (isLip) phi = hemPhi + 0.02;
            if (isInner) phi = Math.max(0.22, hemPhi - 0.075);

            const midBelt = smoothstep(0.14, 0.55, u) * (1 - 0.35 * smoothstep(0.75, 1.0, u));
            const sideFullness =
                smoothstep(0.55, 1.4, absT) * (1 - smoothstep(2.0, 2.8, absT));
            const backLoft = smoothstep(1.6, 2.65, absT) * smoothstep(0.18, 0.65, u);

            let scale = 1.072 + 0.024 * sideFullness * midBelt + 0.02 * backLoft;
            scale -= 0.018 * smoothstep(0.7, 1.0, u);

            const partStrength = smoothstep(0.14, 0.58, u);
            const lobeStrength = smoothstep(0.32, 0.85, u);
            scale -= 0.03 * partGroove * partStrength;
            scale -= 0.018 * lobeGroove * lobeStrength;

            if (isLip) scale -= 0.03;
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

            const heightGrad = 0.84 + 0.15 * smoothstep(-0.12, 0.19, y);
            const grooveAO =
                0.042 * partGroove * partStrength + 0.028 * lobeGroove * lobeStrength;
            const rimAO = isInner ? 0.12 : isLip ? 0.06 : 0;
            const shade = THREE.MathUtils.clamp(heightGrad - grooveAO - rimAO, 0.72, 1.0);

            tmpColor.setRGB(shade, shade, shade).convertSRGBToLinear();
            colors[idx * 3] = tmpColor.r;
            colors[idx * 3 + 1] = tmpColor.g;
            colors[idx * 3 + 2] = tmpColor.b;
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

        // Radial outward normal from head center keeps the ribbon lying flat against the skull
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

function sampleCircletPoint(theta: number, bandScale = 1.145, phiOffset = 0): THREE.Vector3 {
    const absT = Math.abs(theta);
    // Seated higher on the front crown (like a regal tiara), sweeping down behind the temples
    const phi =
        0.92 + 0.14 * smoothstep(0.0, 1.05, absT) + 0.12 * smoothstep(1.15, 2.35, absT) + phiOffset;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    return new THREE.Vector3(
        HEAD_RX * bandScale * sinPhi * Math.sin(theta),
        HEAD_RY * bandScale * cosPhi,
        HEAD_RZ * bandScale * sinPhi * Math.cos(theta),
    );
}

function createForeheadChainGeometry(): THREE.BufferGeometry {
    // Delicate gold forehead drop-chain curving from temples to the center brow diamond
    const pts: THREE.Vector3[] = [];
    const segs = 20;
    for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const theta = THREE.MathUtils.lerp(-0.62, 0.62, t);
        const centerDip = Math.pow(Math.sin(t * Math.PI), 1.3);
        const phi = 1.18 + 0.09 * centerDip;
        const scale = 1.045 + 0.025 * centerDip;
        pts.push(
            new THREE.Vector3(
                HEAD_RX * scale * Math.sin(phi) * Math.sin(theta),
                HEAD_RY * scale * Math.cos(phi),
                HEAD_RZ * scale * Math.sin(phi) * Math.cos(theta),
            ),
        );
    }
    return buildRibbonTube(pts, 24, 6, () => [0.0032, 0.0032]);
}

function createCircletGeometry(): THREE.BufferGeometry {
    // Tapered sculpted tiara base band stopping cleanly behind the temples (never poking through back hair)
    const pts: THREE.Vector3[] = [];
    const segCount = 26;
    for (let i = 0; i <= segCount; i++) {
        const t = i / segCount;
        const theta = THREE.MathUtils.lerp(-Math.PI * 0.56, Math.PI * 0.56, t);
        pts.push(sampleCircletPoint(theta, 1.155));
    }
    return buildRibbonTube(pts, 36, 8, (u) => {
        // Thickest & tallest across the front crown (u = 0.5), tapering neatly into the temple braids
        const front = Math.sin(u * Math.PI);
        return [0.0045 + 0.0055 * front, 0.0065 + 0.0095 * Math.pow(front, 1.2)];
    });
}

function createTiaraArchGeometry(): THREE.BufferGeometry {
    // Elevated upper tiara filigree arch rising from temples up to the front crest peak
    const pts: THREE.Vector3[] = [];
    const segCount = 28;
    for (let i = 0; i <= segCount; i++) {
        const t = i / segCount;
        const theta = THREE.MathUtils.lerp(-0.96, 0.96, t);
        const centerBell = Math.pow(Math.sin(t * Math.PI), 1.45);
        const p = sampleCircletPoint(theta, 1.16 + 0.045 * centerBell, -0.27 * centerBell);
        pts.push(p);
    }
    return buildRibbonTube(pts, 36, 8, (u) => {
        const front = Math.sin(u * Math.PI);
        return [0.0042 + 0.004 * front, 0.0048 + 0.0065 * front];
    });
}

function createTiaraWingGeometry(side: -1 | 1): THREE.BufferGeometry {
    // Swept lunar filigree spire rising from side of brow band toward the crescent peak
    const p0 = sampleCircletPoint(side * 0.62, 1.155, 0);
    const p1 = sampleCircletPoint(side * 0.42, 1.185, -0.18);
    const p2 = sampleCircletPoint(side * 0.27, 1.21, -0.34);
    return buildRibbonTube([p0, p1, p2], 14, 7, (u) => {
        const taper = 1 - u * 0.72;
        return [0.005 * taper, 0.007 * taper];
    });
}

function createCrescentCrestGeometry(): THREE.BufferGeometry {
    // Tapered upturned crescent moon built via swept variable-radius arc
    const arcSegs = 24;
    const radSegs = 10;
    const rowStride = radSegs + 1;
    const vertCount = (arcSegs + 1) * rowStride;

    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const radius = 0.068;
    const arcSpan = Math.PI * 1.24;

    for (let i = 0; i <= arcSegs; i++) {
        const u = i / arcSegs;
        // Bottom center at -PI/2, sweeping symmetrically upward to sharp horns
        const ang = -Math.PI * 0.5 + (u - 0.5) * arcSpan;
        const cx = Math.cos(ang) * radius;
        const cy = Math.sin(ang) * radius;

        // Thickest at crescent belly (u = 0.5), tapering sharply to horn tips
        const profile = Math.sin(u * Math.PI);
        const rx = 0.0018 + 0.015 * Math.pow(profile, 0.8);
        const rz = 0.0018 + 0.0085 * Math.pow(profile, 0.8);

        const nx = Math.cos(ang);
        const ny = Math.sin(ang);

        for (let j = 0; j <= radSegs; j++) {
            const v = (j / radSegs) * Math.PI * 2;
            const c = Math.cos(v);
            const s = Math.sin(v);

            const idx = i * rowStride + j;
            positions[idx * 3] = cx + nx * c * rx;
            positions[idx * 3 + 1] = cy + ny * c * rx;
            positions[idx * 3 + 2] = s * rz;

            uvs[idx * 2] = j / radSegs;
            uvs[idx * 2 + 1] = u;
        }
    }

    for (let i = 0; i < arcSegs; i++) {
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

function mergeHairParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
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

/**
 * Sweeps a continuous, seamless 3-strand mathematical figure-8 braid
 * (`x = A*sin(theta)`, `z = B*sin(2*theta)`, phased 120° apart) along a 3D spine curve.
 * Produces an authentic woven hair plait with zero disconnected spheres or gaps.
 */
function createThreeStrandBraid(
    spineCurve: THREE.CatmullRomCurve3,
    options: {
        readonly lenSegs: number;
        readonly radSegs: number;
        readonly turns: number;
        readonly startAmpX: number;
        readonly endAmpX: number;
        readonly startAmpZ: number;
        readonly endAmpZ: number;
        readonly startRadius: number;
        readonly endRadius: number;
        readonly outwardFromOrigin?: boolean;
    },
): THREE.BufferGeometry[] {
    const {
        lenSegs,
        radSegs,
        turns,
        startAmpX,
        endAmpX,
        startAmpZ,
        endAmpZ,
        startRadius,
        endRadius,
        outwardFromOrigin = false,
    } = options;
    const parts: THREE.BufferGeometry[] = [];
    const center = new THREE.Vector3();
    const T = new THREE.Vector3();
    const N = new THREE.Vector3();
    const B = new THREE.Vector3();
    const strandPts: THREE.Vector3[] = [];
    const strandOver: number[] = [];
    const tmp = new THREE.Color();

    for (let sIdx = 0; sIdx < 3; sIdx++) {
        const phase = (sIdx * Math.PI * 2) / 3;
        strandPts.length = 0;
        strandOver.length = 0;

        for (let i = 0; i <= lenSegs; i++) {
            const t = i / lenSegs;
            spineCurve.getPoint(t, center);
            spineCurve.getTangent(t, T).normalize();

            if (outwardFromOrigin) {
                // Outward normal away from skull center with consistent winding (sn = sb x st)
                N.copy(center).normalize();
                B.crossVectors(T, N).normalize();
                N.crossVectors(B, T).normalize();
            } else {
                // Outward back normal (-Z) for hanging back braid (sn = sb x st)
                B.set(1, 0, 0);
                B.addScaledVector(T, -B.dot(T)).normalize();
                N.crossVectors(B, T).normalize();
            }

            const theta = t * turns * Math.PI * 2 + phase;
            const ampX = THREE.MathUtils.lerp(startAmpX, endAmpX, Math.pow(t, 0.85));
            const ampZ = THREE.MathUtils.lerp(startAmpZ, endAmpZ, Math.pow(t, 0.85));
            const ox = Math.sin(theta) * ampX;
            const oz = Math.sin(theta * 2) * ampZ;

            strandPts.push(
                new THREE.Vector3(
                    center.x + B.x * ox + N.x * oz,
                    center.y + B.y * ox + N.y * oz,
                    center.z + B.z * ox + N.z * oz,
                ),
            );
            // Positive sin(2*theta) = weaving on the outer face (brighter), negative = tucked under (darker AO)
            strandOver.push(Math.sin(theta * 2));
        }

        const strandCurve = new THREE.CatmullRomCurve3(strandPts);
        const stride = radSegs + 1;
        const vertCount = (lenSegs + 1) * stride;
        const positions = new Float32Array(vertCount * 3);
        const colors = new Float32Array(vertCount * 3);
        const uvs = new Float32Array(vertCount * 2);
        const indices: number[] = [];

        const p = new THREE.Vector3();
        const st = new THREE.Vector3();
        const sn = new THREE.Vector3();
        const sb = new THREE.Vector3();

        for (let i = 0; i <= lenSegs; i++) {
            const t = i / lenSegs;
            strandCurve.getPoint(t, p);
            strandCurve.getTangent(t, st).normalize();

            if (outwardFromOrigin) {
                // Consistent right-handed tube frame (st x sn = +sb -> always outward-facing normals)
                sn.copy(p).normalize();
                sb.crossVectors(st, sn).normalize();
                sn.crossVectors(sb, st).normalize();
            } else {
                sb.set(1, 0, 0);
                sb.addScaledVector(st, -sb.dot(st)).normalize();
                sn.crossVectors(sb, st).normalize();
            }

            // Taper neatly at both endpoints so start & cuff join cleanly
            const endTaper =
                smoothstep(0.0, 0.08, t) * (1 - 0.25 * smoothstep(0.92, 1.0, t));
            const rBase =
                THREE.MathUtils.lerp(startRadius, endRadius, Math.pow(t, 0.85)) *
                (0.55 + 0.45 * endTaper);
            const rWide = rBase * 1.18;
            const rThick = rBase * 0.84;
            const overVal = strandOver[i] ?? 0;

            for (let j = 0; j <= radSegs; j++) {
                const a = (j / radSegs) * Math.PI * 2;
                const ca = Math.cos(a);
                const sa = Math.sin(a);
                const idx = i * stride + j;

                positions[idx * 3] = p.x + sb.x * ca * rWide + sn.x * sa * rThick;
                positions[idx * 3 + 1] = p.y + sb.y * ca * rWide + sn.y * sa * rThick;
                positions[idx * 3 + 2] = p.z + sb.z * ca * rWide + sn.z * sa * rThick;
                uvs[idx * 2] = j / radSegs;
                uvs[idx * 2 + 1] = t;

                // Strong woven AO: tucked segments & inward faces darken, outer crests highlight
                const faceOut = 0.5 + 0.5 * sa;
                const weaveHighlight = 0.5 + 0.5 * overVal;
                const shade = THREE.MathUtils.clamp(
                    0.71 + 0.16 * weaveHighlight + 0.12 * faceOut,
                    0.68,
                    0.99,
                );
                tmp.setRGB(shade, shade, shade).convertSRGBToLinear();
                colors[idx * 3] = tmp.r;
                colors[idx * 3 + 1] = tmp.g;
                colors[idx * 3 + 2] = tmp.b;
            }
        }

        for (let i = 0; i < lenSegs; i++) {
            for (let j = 0; j < radSegs; j++) {
                const a = i * stride + j;
                const b = (i + 1) * stride + j;
                const c = (i + 1) * stride + (j + 1);
                const d = i * stride + (j + 1);
                indices.push(a, b, d, b, c, d);
            }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        parts.push(geo);
    }

    return parts;
}

function createBraidedTipWisp(
    points: readonly (readonly [number, number, number])[],
    width: number,
    thickness: number,
): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const lenSegs = 12;
    const radSegs = 8;
    const stride = radSegs + 1;
    const vertCount = (lenSegs + 1) * stride;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const p = new THREE.Vector3();
    const T = new THREE.Vector3();
    const N = new THREE.Vector3();
    const B = new THREE.Vector3();
    const ref = new THREE.Vector3(0, 0, -1);
    const tmp = new THREE.Color();

    for (let i = 0; i <= lenSegs; i++) {
        const t = i / lenSegs;
        curve.getPoint(t, p);
        curve.getTangent(t, T).normalize();
        B.crossVectors(T, ref);
        if (B.lengthSq() < 1e-5) B.set(1, 0, 0);
        else B.normalize();
        N.crossVectors(B, T).normalize();

        const swell = Math.sin(t * Math.PI);
        const taper = (1 - Math.pow(t, 1.35)) * (0.45 + 0.72 * swell);
        const rx = Math.max(0.002, width * taper);
        const ry = Math.max(0.002, thickness * taper);
        const shade = THREE.MathUtils.lerp(0.84, 0.97, smoothstep(0.1, 0.75, t));

        for (let j = 0; j <= radSegs; j++) {
            const theta = (j / radSegs) * Math.PI * 2;
            const c = Math.cos(theta);
            const s = Math.sin(theta);
            const idx = i * stride + j;
            positions[idx * 3] = p.x + B.x * c * rx + N.x * s * ry;
            positions[idx * 3 + 1] = p.y + B.y * c * rx + N.y * s * ry;
            positions[idx * 3 + 2] = p.z + B.z * c * rx + N.z * s * ry;
            uvs[idx * 2] = j / radSegs;
            uvs[idx * 2 + 1] = t;
            tmp.setRGB(shade, shade, shade).convertSRGBToLinear();
            colors[idx * 3] = tmp.r;
            colors[idx * 3 + 1] = tmp.g;
            colors[idx * 3 + 2] = tmp.b;
        }
    }

    for (let i = 0; i < lenSegs; i++) {
        for (let j = 0; j < radSegs; j++) {
            const a = i * stride + j;
            const b = (i + 1) * stride + j;
            const c = (i + 1) * stride + (j + 1);
            const d = i * stride + (j + 1);
            indices.push(a, b, d, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function buildBraidedBackGeometry(): {
    hairGeo: THREE.BufferGeometry;
    tiePos: THREE.Vector3;
    tieQuat: THREE.Quaternion;
    junctionPos: THREE.Vector3;
} {
    const parts: THREE.BufferGeometry[] = [];

    // 1. Twin continuous 3-strand halo braids wrapping snugly from behind the temples to the center-back V
    for (const side of [-1, 1] as const) {
        const haloPts: THREE.Vector3[] = [];
        const ctrlCount = 7;
        for (let c = 0; c <= ctrlCount; c++) {
            const u = c / ctrlCount;
            // Start further forward toward the temples/face, sweeping cleanly back into the center-back V
            const theta = side * THREE.MathUtils.lerp(Math.PI * 0.34, Math.PI * 0.97, u);
            const phi = THREE.MathUtils.lerp(1.15, 1.66, Math.pow(u, 0.92));
            const sR = 1.095 + 0.025 * smoothstep(0.65, 1.0, u);
            haloPts.push(
                new THREE.Vector3(
                    HEAD_RX * sR * Math.sin(phi) * Math.sin(theta),
                    HEAD_RY * sR * Math.cos(phi),
                    HEAD_RZ * sR * Math.sin(phi) * Math.cos(theta),
                ),
            );
        }
        const haloCurve = new THREE.CatmullRomCurve3(haloPts);
        parts.push(
            ...createThreeStrandBraid(haloCurve, {
                lenSegs: 28,
                radSegs: 6,
                turns: 1.85,
                startAmpX: 0.014,
                endAmpX: 0.024,
                startAmpZ: 0.007,
                endAmpZ: 0.011,
                startRadius: 0.015,
                endRadius: 0.023,
                outwardFromOrigin: true,
            }),
        );
    }

    // 2. Main continuous 3-strand central back braid draping naturally down the back
    const braidCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, -0.02, -0.215),
        new THREE.Vector3(0.0, -0.105, -0.275),
        new THREE.Vector3(0.0, -0.205, -0.325),
        new THREE.Vector3(0.0, -0.3, -0.355),
        new THREE.Vector3(0.0, -0.37, -0.368),
    ]);
    const junctionPos = braidCurve.getPoint(0);

    parts.push(
        ...createThreeStrandBraid(braidCurve, {
            lenSegs: 34,
            radSegs: 7,
            turns: 1.45,
            startAmpX: 0.044,
            endAmpX: 0.024,
            startAmpZ: 0.02,
            endAmpZ: 0.011,
            startRadius: 0.04,
            endRadius: 0.024,
            outwardFromOrigin: false,
        }),
    );

    // 3. Sculpted teardrop brush tip below the gold braid cuff
    const tiePos = braidCurve.getPoint(1);
    const tieTan = braidCurve.getTangent(1).normalize();
    const tieQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), tieTan);

    parts.push(
        createBraidedTipWisp(
            [
                [tiePos.x, tiePos.y + 0.008, tiePos.z],
                [tiePos.x, tiePos.y - 0.048, tiePos.z - 0.012],
                [tiePos.x, tiePos.y - 0.11, tiePos.z - 0.018],
            ],
            0.038,
            0.028,
        ),
        createBraidedTipWisp(
            [
                [tiePos.x - 0.008, tiePos.y + 0.005, tiePos.z],
                [tiePos.x - 0.026, tiePos.y - 0.042, tiePos.z - 0.01],
                [tiePos.x - 0.016, tiePos.y - 0.094, tiePos.z - 0.014],
            ],
            0.024,
            0.019,
        ),
        createBraidedTipWisp(
            [
                [tiePos.x + 0.008, tiePos.y + 0.005, tiePos.z],
                [tiePos.x + 0.026, tiePos.y - 0.042, tiePos.z - 0.01],
                [tiePos.x + 0.016, tiePos.y - 0.094, tiePos.z - 0.014],
            ],
            0.024,
            0.019,
        ),
    );

    return {
        hairGeo: mergeHairParts(parts),
        tiePos,
        tieQuat,
        junctionPos,
    };
}

export function buildCrescentCrownHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    // 1. Snug sculpted open-hem hair base (uses shared character hair material with linear vertexColors)
    const shellGeo = createEllipsoidHairShell();
    geos.push(shellGeo);
    const shellMesh = new THREE.Mesh(shellGeo, material);
    shellMesh.castShadow = true;
    shellMesh.receiveShadow = true;
    group.add(shellMesh);

    // 2. Front/cheek framing strands + woven braided back hair
    geos.push(...addAhogeStrands(group, material, TEMPLE_STRAND_SPECS));

    const { hairGeo: braidGeo, tiePos, tieQuat } = buildBraidedBackGeometry();
    geos.push(braidGeo);
    const braidMesh = new THREE.Mesh(braidGeo, material);
    braidMesh.castShadow = true;
    braidMesh.receiveShadow = true;
    group.add(braidMesh);

    // 3. Sweeping pale-brass/silver lunar tiara, upper arch, filigree wings & crescent crest
    const circletMat = new THREE.MeshStandardMaterial({
        color: 0xf0dfb4,
        emissive: 0x45381f,
        emissiveIntensity: 0.25,
        roughness: 0.26,
        metalness: 0.78,
    });
    const starMat = new THREE.MeshStandardMaterial({
        color: 0xeaffff,
        emissive: 0x86f5ff,
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.22,
    });
    const starAuraMat = new THREE.MeshBasicMaterial({
        color: 0xa4faff,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    mats.push(circletMat, starMat, starAuraMat);

    const circletGeo = createCircletGeometry();
    const archGeo = createTiaraArchGeometry();
    const leftWingGeo = createTiaraWingGeometry(-1);
    const rightWingGeo = createTiaraWingGeometry(1);
    const foreheadChainGeo = createForeheadChainGeometry();
    geos.push(circletGeo, archGeo, leftWingGeo, rightWingGeo, foreheadChainGeo);

    for (const partGeo of [circletGeo, archGeo, leftWingGeo, rightWingGeo, foreheadChainGeo]) {
        const m = new THREE.Mesh(partGeo, circletMat);
        m.castShadow = true;
        group.add(m);
    }

    // Glowing starlight diamond gems along the forehead drop-chain, temples, and tiara wings
    const gemGeo = new THREE.OctahedronGeometry(0.014, 0);
    gemGeo.scale(0.85, 1.32, 0.72);
    geos.push(gemGeo);

    // Center forehead diamond drop pendant
    const foreheadPhi = 1.27;
    const foreheadGem = new THREE.Mesh(gemGeo, starMat);
    foreheadGem.position.set(
        0,
        HEAD_RY * 1.075 * Math.cos(foreheadPhi),
        HEAD_RZ * 1.075 * Math.sin(foreheadPhi),
    );
    foreheadGem.scale.setScalar(1.3);
    group.add(foreheadGem);

    for (const side of [-1, 1] as const) {
        const templePt = sampleCircletPoint(side * 0.88, 1.155, 0);
        const templeGem = new THREE.Mesh(gemGeo, starMat);
        templeGem.position.copy(templePt);
        templeGem.rotation.z = -side * 0.45;
        group.add(templeGem);

        const wingTipPt = sampleCircletPoint(side * 0.27, 1.205, -0.32);
        const tipGem = new THREE.Mesh(gemGeo, starMat);
        tipGem.position.copy(wingTipPt);
        tipGem.scale.setScalar(0.82);
        group.add(tipGem);
    }

    // Tall upturned crescent moon crest seated atop the upper tiara peak (visible from front & back)
    const peakPt = sampleCircletPoint(0, 1.195, -0.25);
    const crescentGeo = createCrescentCrestGeometry();
    geos.push(crescentGeo);
    const crescentMesh = new THREE.Mesh(crescentGeo, circletMat);
    crescentMesh.position.set(0, peakPt.y + 0.068, peakPt.z - 0.012);
    crescentMesh.rotation.x = -0.14;
    crescentMesh.castShadow = true;
    group.add(crescentMesh);

    // Tall glowing cyan diamond crystal nestled inside the crescent horns
    const starGeo = new THREE.OctahedronGeometry(0.028, 0);
    starGeo.scale(0.74, 1.52, 0.72);
    const starMesh = new THREE.Mesh(starGeo, starMat);
    starMesh.position.set(0, peakPt.y + 0.088, peakPt.z - 0.01);

    const starAuraGeo = new THREE.OctahedronGeometry(0.044, 1);
    const starAuraMesh = new THREE.Mesh(starAuraGeo, starAuraMat);
    starAuraMesh.position.copy(starMesh.position);
    starAuraMesh.visible = true;

    geos.push(starGeo, starAuraGeo);
    group.add(starMesh, starAuraMesh);

    // Matching gold/brass double-band braid cuff at the bottom of the back braid
    const claspGeo = new THREE.CylinderGeometry(0.03, 0.028, 0.032, 12, 1, true);
    geos.push(claspGeo);
    const claspMesh = new THREE.Mesh(claspGeo, circletMat);
    claspMesh.position.copy(tiePos);
    claspMesh.quaternion.copy(tieQuat);
    claspMesh.castShadow = true;
    group.add(claspMesh);

    const claspRingGeo = new THREE.TorusGeometry(0.031, 0.006, 6, 16);
    claspRingGeo.rotateX(Math.PI / 2);
    geos.push(claspRingGeo);
    for (const dy of [-0.012, 0.012] as const) {
        const ring = new THREE.Mesh(claspRingGeo, circletMat);
        ring.position.set(tiePos.x, tiePos.y + dy, tiePos.z);
        ring.quaternion.copy(tieQuat);
        group.add(ring);
    }

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const mt of mats) mt.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'crescentCrown',
    label: 'Crescent Crown (F)',
    description: 'Lunar brass tiara and crescent crest with a woven back braid',
    order: 6,
    build: buildCrescentCrownHair,
};