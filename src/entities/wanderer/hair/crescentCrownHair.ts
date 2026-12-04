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
    {
        points: [
            [HEAD_RX * 0.94, 0.072, HEAD_RZ * 0.48],
            [HEAD_RX * 1.09, 0.015, HEAD_RZ * 0.56],
            [HEAD_RX * 1.11, -0.055, HEAD_RZ * 0.52],
            [HEAD_RX * 1.02, -0.115, HEAD_RZ * 0.40],
        ],
        width: 0.032,
        thickness: 0.016,
    },
    {
        points: [
            [-HEAD_RX * 0.94, 0.072, HEAD_RZ * 0.48],
            [-HEAD_RX * 1.09, 0.015, HEAD_RZ * 0.56],
            [-HEAD_RX * 1.11, -0.055, HEAD_RZ * 0.52],
            [-HEAD_RX * 1.02, -0.115, HEAD_RZ * 0.40],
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
    // Open forehead arch to display the crescent circlet, sweeping softly behind temples to nape
    const frontToSide = smoothstep(0.35, 1.35, absT);
    const sideToBack = smoothstep(1.55, 2.65, absT);

    let hemPhi = 1.24 + 0.42 * frontToSide + 0.22 * sideToBack;
    const partGroove = gauss(absT, 0.0, 0.18);
    const lobeGroove =
        0.75 * gauss(absT, 0.62, 0.14) +
        0.55 * gauss(absT, 1.38, 0.16) +
        0.4 * gauss(absT, 2.25, 0.2);

    hemPhi -= 0.14 * partGroove;
    hemPhi -= 0.06 * lobeGroove;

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

            let scale = 1.085 + 0.03 * sideFullness * midBelt + 0.025 * backLoft;
            scale -= 0.02 * smoothstep(0.7, 1.0, u);

            const partStrength = smoothstep(0.12, 0.58, u);
            const lobeStrength = smoothstep(0.32, 0.85, u);
            scale -= 0.032 * partGroove * partStrength;
            scale -= 0.02 * lobeGroove * lobeStrength;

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
                0.045 * partGroove * partStrength + 0.03 * lobeGroove * lobeStrength;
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

function createCircletGeometry(): THREE.BufferGeometry {
    // Sweeping band hugging the brow & temples cleanly outside the hair shell
    const pts: THREE.Vector3[] = [];
    const segCount = 28;
    const bandScale = 1.125;

    for (let i = 0; i <= segCount; i++) {
        const t = i / segCount;
        // Sweep from rear-left around the front brow to rear-right
        const theta = THREE.MathUtils.lerp(-Math.PI * 0.78, Math.PI * 0.78, t);
        const absT = Math.abs(theta);
        // Gentle V-dip on center forehead, rising softly over temples
        const phi = 1.18 - 0.1 * smoothstep(0.0, 1.1, absT) + 0.08 * smoothstep(1.2, 2.4, absT);
        const sinPhi = Math.sin(phi);
        const cosPhi = Math.cos(phi);

        pts.push(
            new THREE.Vector3(
                HEAD_RX * bandScale * sinPhi * Math.sin(theta),
                HEAD_RY * bandScale * cosPhi,
                HEAD_RZ * bandScale * sinPhi * Math.cos(theta),
            ),
        );
    }

    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    return new THREE.TubeGeometry(curve, 36, 0.0115, 7, false);
}

function createCrescentCrestGeometry(): THREE.BufferGeometry {
    // Tapered upturned crescent moon built via swept variable-radius arc
    const arcSegs = 22;
    const radSegs = 8;
    const rowStride = radSegs + 1;
    const vertCount = (arcSegs + 1) * rowStride;

    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const radius = 0.072;
    const arcSpan = Math.PI * 1.18;

    for (let i = 0; i <= arcSegs; i++) {
        const u = i / arcSegs;
        // Bottom center at -PI/2, sweeping symmetrically upward to horns
        const ang = -Math.PI * 0.5 + (u - 0.5) * arcSpan;
        const cx = Math.cos(ang) * radius;
        const cy = Math.sin(ang) * radius;

        // Thickest at crescent belly (u = 0.5), tapering sharply to horn tips
        const profile = Math.sin(u * Math.PI);
        const rx = 0.002 + 0.016 * Math.pow(profile, 0.85);
        const rz = 0.002 + 0.009 * Math.pow(profile, 0.85);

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

    // 2. Subtle temple-framing strands via HairStyle's addAhogeStrands
    geos.push(...addAhogeStrands(group, material, TEMPLE_STRAND_SPECS));

    // 3. Sweeping pale-brass/silver lunar circlet & upturned crescent crest
    const circletMat = new THREE.MeshStandardMaterial({
        color: 0xe6d4a8,
        emissive: 0x3b311c,
        emissiveIntensity: 0.22,
        roughness: 0.28,
        metalness: 0.74,
    });
    const starMat = new THREE.MeshStandardMaterial({
        color: 0xe8fbff,
        emissive: 0x7ef2ff,
        emissiveIntensity: 1.15,
        roughness: 0.2,
        metalness: 0.2,
    });
    const starAuraMat = new THREE.MeshBasicMaterial({
        color: 0xa4faff,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    mats.push(circletMat, starMat, starAuraMat);

    const circletGeo = createCircletGeometry();
    geos.push(circletGeo);
    const circletMesh = new THREE.Mesh(circletGeo, circletMat);
    circletMesh.castShadow = true;
    group.add(circletMesh);

    // Temple accent studs seated along the circlet band
    const studGeo = new THREE.OctahedronGeometry(0.018, 0);
    geos.push(studGeo);
    for (const side of [-1, 1] as const) {
        const stud = new THREE.Mesh(studGeo, circletMat);
        stud.position.set(side * 0.165, 0.092, 0.082);
        stud.rotation.z = side * 0.35;
        group.add(stud);
    }

    // Upturned crescent moon crest seated on the front circlet peak
    const crescentGeo = createCrescentCrestGeometry();
    geos.push(crescentGeo);
    const crescentMesh = new THREE.Mesh(crescentGeo, circletMat);
    crescentMesh.position.set(0, 0.144, 0.205);
    crescentMesh.rotation.x = -0.26;
    crescentMesh.castShadow = true;
    group.add(crescentMesh);

    // Tiny floating star-prism nestled inside the crescent horns
    const starGeo = new THREE.OctahedronGeometry(0.022, 0);
    starGeo.scale(0.8, 1.35, 0.8);
    const starMesh = new THREE.Mesh(starGeo, starMat);
    starMesh.position.set(0, 0.152, 0.206);

    const starAuraGeo = new THREE.OctahedronGeometry(0.036, 1);
    const starAuraMesh = new THREE.Mesh(starAuraGeo, starAuraMat);
    starAuraMesh.position.copy(starMesh.position);
    starAuraMesh.visible = true;

    geos.push(starGeo, starAuraGeo);
    group.add(starMesh, starAuraMesh);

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
    label: 'Crescent Crown',
    description: 'Lunar brass circlet and upturned crescent crest cradling a glowing star-prism',
    order: 6,
    build: buildCrescentCrownHair,
};