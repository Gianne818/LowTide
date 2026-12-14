import * as THREE from 'three';
import type { ChristmasSpectacleKind } from '../../data/christmasMoments';

const SNOW_COUNT = 64;
const LIGHT_ORBIT_COUNT = 32;

export interface ChristmasSpectacleOptions {
    readonly kind: ChristmasSpectacleKind;
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

const AURORA_VERTEX_SHADER = /* glsl */ `
    varying vec2 vUv;
    varying float vCurvePhase;
    uniform float uTime;
    uniform float uSeed;

    void main() {
        vUv = uv;
        vec3 pos = position;
        float wave1 = sin(pos.x * 0.09 + uTime * 0.95 + uSeed) * 3.4;
        float wave2 = cos(pos.x * 0.18 - uTime * 0.65 + uSeed * 1.7) * 1.6;
        float heightFactor = 0.28 + 0.72 * uv.y;
        pos.z += (wave1 + wave2) * heightFactor;
        pos.y += sin(pos.x * 0.07 + uTime * 0.75 + uSeed) * 1.15 * uv.y;
        vCurvePhase = pos.x * 0.11 + uSeed;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
`;

const AURORA_FRAGMENT_SHADER = /* glsl */ `
    varying vec2 vUv;
    varying float vCurvePhase;
    uniform float uTime;
    uniform float uOpacity;
    uniform float uSeed;
    uniform float uHueShift;

    void main() {
        // Undulating lower curtain edge (real auroral arcs have a crisp, rippling lower fold)
        float lowerWave = 0.14 + 0.045 * sin(vUv.x * 6.5 + uTime * 1.1 + uSeed);
        float botFade = smoothstep(lowerWave - 0.11, lowerWave + 0.10, vUv.y);
        float topFade = 1.0 - smoothstep(0.24, 1.0, vUv.y);
        float vMask = botFade * topFade;

        // Soft horizontal edge fade so huge sky curtains dissolve smoothly into the night
        float hMask = smoothstep(0.0, 0.2, vUv.x) * (1.0 - smoothstep(0.8, 1.0, vUv.x));

        // Animated drifting vertical rays & sweeping silk-like curtain brightness waves
        float foldShift = sin(vUv.x * 6.2 - uTime * 0.85 + uSeed) * 2.2
                        + cos(vUv.x * 3.1 + uTime * 0.55 - uSeed * 1.3) * 1.1;
        float ray1 = 0.5 + 0.5 * sin(vUv.x * 24.0 + uTime * 1.45 + uSeed * 3.1 + foldShift);
        float ray2 = 0.5 + 0.5 * sin(vUv.x * 48.0 - uTime * 1.9 + uSeed * 5.7 + foldShift * 0.6);
        float sweep = 0.5 + 0.5 * sin(vUv.x * 5.4 - uTime * 1.45 + uSeed * 2.1 + vUv.y * 1.5);
        float ray3 = 0.5 + 0.5 * sin(vCurvePhase * 3.8 + uTime * 1.9 - vUv.y * 2.2);
        float curtainRays = mix(0.22, 1.0, pow(ray1, 1.55) * 0.50 + ray2 * 0.24 + sweep * 0.18 + ray3 * 0.08);

        // Rich, vibrant multi-color polar aurora palette (alive & colorful without flat rainbow bands):
        // Luminous polar emerald (#1ee88c), electric turquoise (#24c8f2),
        // rich aurora violet (#8a4af2), and luminous rose-magenta (#e854a8) traveling organically!
        vec3 colEmerald = vec3(0.118, 0.902, 0.549);
        vec3 colCyan    = vec3(0.141, 0.784, 0.949);
        vec3 colViolet  = vec3(0.541, 0.290, 0.949);
        vec3 colRose    = vec3(0.910, 0.329, 0.659);
        vec3 colGold    = vec3(0.960, 0.780, 0.440);

        float horizWave1 = 0.5 + 0.5 * sin(vUv.x * 4.6 + uSeed * 2.1 + uTime * 0.65 + uHueShift);
        float horizWave2 = 0.5 + 0.5 * cos(vUv.x * 7.2 - uTime * 0.52 + uSeed * 1.4 + uHueShift * 0.8);

        vec3 lowerCol = mix(colEmerald, colCyan, horizWave1 * 0.65);
        vec3 midCol   = mix(colCyan, colViolet, smoothstep(0.15, 0.85, horizWave1));
        vec3 upperCol = mix(colViolet, mix(colRose, colGold, horizWave2 * 0.38), 0.76);

        float midBlend   = smoothstep(0.24, 0.58, vUv.y + (horizWave1 - 0.5) * 0.16);
        float upperBlend = smoothstep(0.52, 0.92, vUv.y + (horizWave2 - 0.5) * 0.14);

        vec3 col = mix(lowerCol, midCol, midBlend);
        col = mix(col, upperCol, upperBlend);

        // Luminous rippling lower curtain fold
        float lowerRim = exp(-pow((vUv.y - (lowerWave + 0.06)) / 0.085, 2.0)) * (0.16 + 0.10 * sweep);
        col += lowerCol * lowerRim;

        float baseAlpha = mix(0.44, 0.56, sweep);
        float alpha = vMask * hMask * curtainRays * uOpacity * baseAlpha;
        if (alpha <= 0.002) discard;
        gl_FragColor = vec4(col, alpha);
    }
`;

const AURORA_REFLECTION_VERTEX_SHADER = /* glsl */ `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const AURORA_REFLECTION_FRAGMENT_SHADER = /* glsl */ `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uOpacity;

    void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float radialFade = 1.0 - smoothstep(0.32, 0.96, length(centered));

        // Lively water-ripple distortion across the reflected aurora curtains
        float ripple = sin(vUv.y * 62.0 + uTime * 2.4) * 0.024
                     + cos(vUv.x * 36.0 - uTime * 1.85) * 0.015;
        float rx = vUv.x + ripple;
        float ry = vUv.y + ripple * 0.65;

        float band1 = 0.5 + 0.5 * sin(rx * 12.0 + sin(ry * 5.2 + uTime * 1.2) * 1.9 + uTime * 1.45);
        float band2 = 0.5 + 0.5 * cos(rx * 19.0 - ry * 7.8 - uTime * 1.75);
        float sweep = 0.5 + 0.5 * sin(rx * 5.5 - uTime * 1.45 + ry * 1.8);
        float shimmer = pow(band1 * 0.58 + band2 * 0.26 + sweep * 0.16, 1.3);

        // Mirror the same vibrant emerald -> cyan -> violet -> rose-magenta dancing palette
        vec3 colEmerald = vec3(0.118, 0.902, 0.549);
        vec3 colCyan    = vec3(0.141, 0.784, 0.949);
        vec3 colViolet  = vec3(0.541, 0.290, 0.949);
        vec3 colRose    = vec3(0.910, 0.329, 0.659);

        float horizShift = 0.5 + 0.5 * sin(rx * 5.2 + uTime * 0.7);
        vec3 col = mix(colEmerald, colCyan, smoothstep(0.20, 0.55, ry + (horizShift - 0.5) * 0.16));
        col = mix(col, mix(colViolet, colRose, horizShift * 0.75), smoothstep(0.48, 0.92, ry) * 0.88);

        // Subtle reflected winter star glint near center-north
        float starDist = length(vec2((rx - 0.5) * 1.6, (ry - 0.62) * 2.2));
        float starGlint = exp(-starDist * starDist * 28.0) * (0.45 + 0.2 * sin(uTime * 3.0));
        col += vec3(0.85, 0.94, 1.0) * starGlint * 0.42;

        float alpha = radialFade * (shimmer * 0.34 + starGlint * 0.20) * uOpacity;
        if (alpha <= 0.002) discard;
        gl_FragColor = vec4(col, alpha);
    }
`;

function mergeColoredGeos(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
    let totalVerts = 0;
    for (const p of parts) totalVerts += p.getAttribute('position').count;
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const p of parts) {
        const pos = p.getAttribute('position');
        let norm = p.getAttribute('normal');
        if (!norm) {
            p.computeVertexNormals();
            norm = p.getAttribute('normal');
        }
        const col = p.getAttribute('color');
        for (let i = 0; i < pos.count; i++) {
            const d = (offset + i) * 3;
            positions[d] = pos.getX(i);
            positions[d + 1] = pos.getY(i);
            positions[d + 2] = pos.getZ(i);
            normals[d] = norm.getX(i);
            normals[d + 1] = norm.getY(i);
            normals[d + 2] = norm.getZ(i);
            colors[d] = col ? col.getX(i) : 1;
            colors[d + 1] = col ? col.getY(i) : 1;
            colors[d + 2] = col ? col.getZ(i) : 1;
        }
        offset += pos.count;
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return merged;
}

function bakeColoredPart(
    raw: THREE.BufferGeometry,
    colorHex: number,
    matrix: THREE.Matrix4,
    topTintHex?: number,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    g.applyMatrix4(matrix);
    g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(colorHex);
    const cTop = topTintHex !== undefined ? new THREE.Color(topTintHex) : cBase;
    const cTmp = new THREE.Color();
    let minY = Infinity;
    let maxY = -Infinity;
    if (topTintHex !== undefined) {
        for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
    }
    const span = Math.max(0.001, maxY - minY);
    for (let i = 0; i < pos.count; i++) {
        if (topTintHex !== undefined) {
            const t = Math.max(0, Math.min(1, (pos.getY(i) - minY) / span));
            cTmp.copy(cBase).lerp(cTop, t * 0.65);
        } else {
            cTmp.copy(cBase);
        }
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

function buildDetailedYuletideWreathGeometries(): {
    foliageGeo: THREE.BufferGeometry;
    decorGeo: THREE.BufferGeometry;
    candleGeo: THREE.BufferGeometry;
} {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();

    // 1. Lush braided evergreen wreath ring + flush sculpted pine-leaf tufts + carved cedar dish
    const foliageParts: THREE.BufferGeometry[] = [];

    // Cohesive braided evergreen torus ring with organic vertex perturbation & pine-spruce vertex colors
    const rawRing = new THREE.TorusGeometry(0.42, 0.115, 10, 24);
    rawRing.rotateX(Math.PI / 2);
    const ringGeo = rawRing.toNonIndexed();
    rawRing.dispose();
    const rPos = ringGeo.getAttribute('position');
    const rColors = new Float32Array(rPos.count * 3);
    const cDeepSpruce = new THREE.Color(0x183c2b);
    const cRichPine = new THREE.Color(0x285c40);
    const cFrostTip = new THREE.Color(0xd7e8ed);
    const cTmp = new THREE.Color();

    for (let i = 0; i < rPos.count; i++) {
        let vx = rPos.getX(i);
        let vy = rPos.getY(i);
        let vz = rPos.getZ(i);
        const angle = Math.atan2(vz, vx);
        const radial = Math.hypot(vx, vz);
        const tubeAngle = Math.atan2(vy, radial - 0.42);
        // Gentle braided spiral undulation so the ring reads as woven pine boughs
        const braid =
            Math.sin(angle * 8.0 + tubeAngle * 2.0) * 0.015 +
            Math.cos(angle * 12.0 - tubeAngle * 3.0) * 0.01;
        const radialDirX = radial > 0.0001 ? vx / radial : 1;
        const radialDirZ = radial > 0.0001 ? vz / radial : 0;
        vx += radialDirX * braid;
        vz += radialDirZ * braid;
        vy = vy * 0.82 + braid * 0.65 + 0.095;
        rPos.setXYZ(i, vx, vy, vz);

        const heightFrac = THREE.MathUtils.clamp((vy - 0.01) / 0.185, 0, 1);
        const braidTint = 0.5 + 0.5 * Math.sin(angle * 8.0 + tubeAngle * 2.0);
        cTmp.copy(cDeepSpruce).lerp(cRichPine, 0.35 + heightFrac * 0.45 + braidTint * 0.2);
        if (heightFrac > 0.72) {
            cTmp.lerp(cFrostTip, (heightFrac - 0.72) / 0.28 * 0.38);
        }
        rColors[i * 3] = cTmp.r;
        rColors[i * 3 + 1] = cTmp.g;
        rColors[i * 3 + 2] = cTmp.b;
    }
    ringGeo.computeVertexNormals();
    ringGeo.setAttribute('color', new THREE.BufferAttribute(rColors, 3));
    foliageParts.push(ringGeo);

    // Small sculpted pine-leaf tufts hugged flush along the braided ring
    const tuftCount = 16;
    for (let i = 0; i < tuftCount; i++) {
        const a = (i / tuftCount) * Math.PI * 2;
        const r = 0.42 + (i % 2 === 0 ? 0.032 : -0.028);
        const cx = Math.cos(a) * r;
        const cz = Math.sin(a) * r;
        const cy = 0.155 + (i % 2 === 0 ? 0.01 : 0.0);
        // Tangent-aligned low-profile pine tuft (non-zero top radius per r169 rule)
        q.setFromEuler(e.set(0.14, -a + 0.22, Math.PI / 2 - 0.12));
        m.compose(p.set(cx, cy, cz), q, s.set(0.88, 0.92, 0.52));
        foliageParts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.022, 0.068, 0.145, 6),
                i % 2 === 0 ? 0x1e4a35 : 0x2b6246,
                m,
                0xdce9ed,
            ),
        );
    }

    // Clean floating carved-cedar dish (y = 0.04..0.10)
    m.compose(p.set(0, 0.07, 0), q.identity(), s.set(1, 1, 1));
    foliageParts.push(bakeColoredPart(new THREE.CylinderGeometry(0.22, 0.18, 0.06, 14), 0x6f4c33, m, 0x8a6142));
    // Subtle carved cedar rim lip
    m.compose(p.set(0, 0.098, 0), q.setFromEuler(e.set(Math.PI / 2, 0, 0)), s.set(1, 1, 0.72));
    foliageParts.push(bakeColoredPart(new THREE.TorusGeometry(0.206, 0.016, 6, 16), 0x5c3d28, m));

    const foliageGeo = mergeColoredGeos(foliageParts);
    for (const g of foliageParts) g.dispose();

    // 2. Neat crimson bow on front rim, glossy red berry clusters & golden accents
    const decorParts: THREE.BufferGeometry[] = [];
    // Neat crimson bow at front (+Z)
    m.compose(p.set(0, 0.195, 0.43), q.identity(), s.set(1, 0.85, 0.85));
    decorParts.push(bakeColoredPart(new THREE.SphereGeometry(0.048, 8, 6), 0xb83032, m));
    for (const side of [-1, 1]) {
        q.setFromEuler(e.set(0.22, side * 0.34, side * 0.25));
        m.compose(p.set(side * 0.088, 0.208, 0.425), q, s.set(1.2, 0.74, 0.58));
        decorParts.push(bakeColoredPart(new THREE.TorusGeometry(0.066, 0.024, 7, 12), 0xc83638, m));

        q.setFromEuler(e.set(0.48, side * 0.16, side * -0.2));
        m.compose(p.set(side * 0.044, 0.135, 0.495), q, s.set(1, 1, 1));
        decorParts.push(bakeColoredPart(new THREE.BoxGeometry(0.04, 0.135, 0.014), 0xa6282b, m));
    }
    // 4 clusters of glossy red berries + 4 warm gold accents nestled along the ring crown
    for (let i = 0; i < 4; i++) {
        const ba = ((i + 0.5) / 4) * Math.PI * 2;
        const bx = Math.cos(ba) * 0.42;
        const bz = Math.sin(ba) * 0.42;
        for (let k = 0; k < 3; k++) {
            const ox = (k - 1) * 0.032;
            const oz = k === 1 ? 0.028 : -0.016;
            m.compose(p.set(bx + ox, 0.198, bz + oz), q.identity(), s.set(1, 1, 1));
            decorParts.push(bakeColoredPart(new THREE.SphereGeometry(0.026, 7, 6), 0xd43536, m));
        }
        const ga = (i / 4) * Math.PI * 2 + 0.42;
        m.compose(p.set(Math.cos(ga) * 0.41, 0.194, Math.sin(ga) * 0.41), q.identity(), s.set(1, 1, 1));
        decorParts.push(bakeColoredPart(new THREE.SphereGeometry(0.034, 8, 6), 0xebc76a, m));
    }

    const decorGeo = mergeColoredGeos(decorParts);
    for (const g of decorParts) g.dispose();

    // 3. Warm cream pillar candle (y = 0.10..0.38) + melted wax collar + dark wick
    const candleParts: THREE.BufferGeometry[] = [];
    m.compose(p.set(0, 0.24, 0), q.identity(), s.set(1, 1, 1));
    candleParts.push(bakeColoredPart(new THREE.CylinderGeometry(0.086, 0.094, 0.28, 12), 0xf5efe2, m, 0xfffaf0));
    // Melted wax drip collar
    m.compose(p.set(0, 0.372, 0), q.setFromEuler(e.set(Math.PI / 2, 0, 0)), s.set(1, 1, 0.58));
    candleParts.push(bakeColoredPart(new THREE.TorusGeometry(0.082, 0.018, 6, 12), 0xf9f4e8, m));
    // Subtle wax teardrops down side
    for (let d = 0; d < 3; d++) {
        const da = d * 2.1 + 0.4;
        m.compose(
            p.set(Math.cos(da) * 0.086, 0.30 - d * 0.022, Math.sin(da) * 0.086),
            q.identity(),
            s.set(0.65, 1.35, 0.65),
        );
        candleParts.push(bakeColoredPart(new THREE.SphereGeometry(0.02, 6, 5), 0xf7f1e3, m));
    }
    // Dark wick
    m.compose(p.set(0, 0.398, 0), q.identity(), s.set(1, 1, 1));
    candleParts.push(bakeColoredPart(new THREE.CylinderGeometry(0.008, 0.01, 0.038, 5), 0x2b221e, m));

    const candleGeo = mergeColoredGeos(candleParts);
    for (const g of candleParts) g.dispose();

    return { foliageGeo, decorGeo, candleGeo };
}

interface ChoirSpiritRig {
    readonly root: THREE.Group;
    readonly bodyGroup: THREE.Group;
    readonly armsPivot: THREE.Group;
    readonly candleGroup: THREE.Group;
    readonly flameMesh: THREE.Mesh;
    readonly sealRing: THREE.Mesh;
    readonly candleBaseY: number;
}

/**
 * Procedural 3D spectacle rig for the 6 synced Christmas Rare Moments.
 * Obeys all LowTide mobile GPU rules:
 * - Zero PointsMaterial (uses InstancedMesh octahedrons/spheres).
 * - Zero ConeGeometry(0, ...) (uses CylinderGeometry(0.02+, ...)).
 * - Permanent PointLight (visible = true always, intensity ramps smoothly).
 * - Zero runtime allocations inside update().
 * - Full dispose() contract.
 */
export class ChristmasSpectacle {
    public readonly group = new THREE.Group();
    public readonly kind: ChristmasSpectacleKind;

    private readonly ownedGeos: THREE.BufferGeometry[] = [];
    private readonly ownedMats: THREE.Material[] = [];

    private readonly snowMesh: THREE.InstancedMesh;
    private readonly snowMat: THREE.MeshBasicMaterial;
    private readonly snowBaseX = new Float32Array(SNOW_COUNT);
    private readonly snowBaseY = new Float32Array(SNOW_COUNT);
    private readonly snowBaseZ = new Float32Array(SNOW_COUNT);
    private readonly snowSpeed = new Float32Array(SNOW_COUNT);
    private readonly snowPhase = new Float32Array(SNOW_COUNT);

    private readonly accentMesh: THREE.InstancedMesh;
    private readonly accentMat: THREE.MeshBasicMaterial;
    private readonly accentPhase = new Float32Array(LIGHT_ORBIT_COUNT);

    private readonly heroGroup = new THREE.Group();
    private readonly heroMaterials: THREE.Material[] = [];
    private readonly auroraMaterials: THREE.ShaderMaterial[] = [];
    private auroraReflectionMesh: THREE.Mesh | null = null;
    private readonly wreathGroups: THREE.Group[] = [];
    private readonly wreathFlameMeshes: THREE.Mesh[] = [];
    private readonly choirSpirits: ChoirSpiritRig[] = [];
    private spiritBodyMat: THREE.MeshStandardMaterial | null = null;
    private spiritPorcelainMat: THREE.MeshStandardMaterial | null = null;
    private spiritHakamaMat: THREE.MeshStandardMaterial | null = null;
    private spiritTrimMat: THREE.MeshStandardMaterial | null = null;
    private spiritCandleMat: THREE.MeshStandardMaterial | null = null;
    private spiritFlameMat: THREE.MeshBasicMaterial | null = null;
    private spiritHaloMat: THREE.MeshBasicMaterial | null = null;
    private spiritSealMat: THREE.MeshBasicMaterial | null = null;
    private readonly bellRings: THREE.Mesh[] = [];
    private readonly mainLight: THREE.PointLight;

    private readonly scratchObj = new THREE.Object3D();
    private readonly scratchMat = new THREE.Matrix4();
    private readonly zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

    private opacity = 0;
    private dormantCleared = false;

    constructor(options: ChristmasSpectacleOptions) {
        this.kind = options.kind;
        this.group.name = `ChristmasSpectacle_${options.kind}`;
        this.group.position.set(options.x, options.y, options.z);

        // 1. Snow / Shimmer Particle Field (InstancedMesh, zero PointsMaterial)
        const snowGeo = new THREE.OctahedronGeometry(0.052, 0);
        const snowTint =
            options.kind === 'hearthGlowPine'
                ? 0xffeec2
                : options.kind === 'winterStarAurora'
                  ? 0xd6f6ff
                  : 0xf7fbff;
        this.snowMat = new THREE.MeshBasicMaterial({
            color: snowTint,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.snowMesh = new THREE.InstancedMesh(snowGeo, this.snowMat, SNOW_COUNT);
        this.snowMesh.frustumCulled = false;

        const snowSpread = options.kind === 'winterStarAurora' ? 0.11 : 0.072;
        for (let i = 0; i < SNOW_COUNT; i++) {
            const a = (i * 2.39996) % (Math.PI * 2);
            const r = 0.9 + ((i * 19) % 100) * snowSpread;
            this.snowBaseX[i] = Math.cos(a) * r;
            this.snowBaseY[i] = 0.4 + ((i * 37) % 100) * 0.085;
            this.snowBaseZ[i] = Math.sin(a) * r;
            this.snowSpeed[i] = 0.42 + (i % 5) * 0.14;
            this.snowPhase[i] = i * 0.71;
            this.snowMesh.setMatrixAt(i, this.zeroMat);
        }
        this.snowMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.snowMesh);
        this.ownedGeos.push(snowGeo);
        this.ownedMats.push(this.snowMat);

        // 2. Orbiting Fairy-Lights / Mote Spiral (InstancedMesh)
        const accentGeo = new THREE.SphereGeometry(0.056, 7, 6);
        const accentColor =
            options.kind === 'winterStarAurora'
                ? 0x8ef7df
                : options.kind === 'forestSnowfall'
                  ? 0xdff5ff
                  : 0xffdf9a;
        this.accentMat = new THREE.MeshBasicMaterial({
            color: accentColor,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.accentMesh = new THREE.InstancedMesh(accentGeo, this.accentMat, LIGHT_ORBIT_COUNT);
        this.accentMesh.frustumCulled = false;
        for (let i = 0; i < LIGHT_ORBIT_COUNT; i++) {
            this.accentPhase[i] = (i / LIGHT_ORBIT_COUNT) * Math.PI * 2;
            this.accentMesh.setMatrixAt(i, this.zeroMat);
        }
        this.accentMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.accentMesh);
        this.ownedGeos.push(accentGeo);
        this.ownedMats.push(this.accentMat);

        // 3. Kind-Specific Hero Centerpiece
        this.group.add(this.heroGroup);
        this.buildHeroForKind(options.kind);

        // 4. Permanent PointLight (visible = true always; intensity ramps with spectacle)
        const lightHex =
            options.kind === 'winterStarAurora'
                ? 0x6ef2d6
                : options.kind === 'forestSnowfall'
                  ? 0xcce8ff
                  : 0xffdfa2;
        this.mainLight = new THREE.PointLight(lightHex, 0, 16, 1.5);
        this.mainLight.position.set(0, options.kind === 'winterStarAurora' ? 5.5 : 3.2, 0);
        this.group.add(this.mainLight);

        // Keep visuals visible = true at construction (with opacity = 0 and zero-scale instance matrices)
        // so renderer.compile() during zone load pre-warms all aurora & spectacle shaders with zero
        // first-wake stutter. The first dormant update() call hides non-light visuals for zero daytime cost.
        this.dormantCleared = false;
    }

    private buildHeroForKind(kind: ChristmasSpectacleKind): void {
        if (kind === 'starOverShore' || kind === 'winterStarAurora') {
            // Luminous 8-point Winter Star positioned high in the sky
            const starCoreMat = new THREE.MeshBasicMaterial({
                color: 0xfff9ea,
                transparent: true,
                opacity: 0,
                depthWrite: false,
            });
            const starHaloMat = new THREE.MeshBasicMaterial({
                color: kind === 'winterStarAurora' ? 0x9ceeff : 0xffe49e,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            this.ownedMats.push(starCoreMat, starHaloMat);
            this.heroMaterials.push(starCoreMat, starHaloMat);

            const spikeGeo = new THREE.OctahedronGeometry(0.36, 0);
            this.ownedGeos.push(spikeGeo);

            const vSpike = new THREE.Mesh(spikeGeo, starCoreMat);
            vSpike.scale.set(0.3, 2.75, 0.3);
            const hSpike = new THREE.Mesh(spikeGeo, starCoreMat);
            hSpike.scale.set(2.15, 0.3, 0.3);
            const d1 = new THREE.Mesh(spikeGeo, starCoreMat);
            d1.scale.set(0.24, 1.55, 0.24);
            d1.rotation.z = Math.PI / 4;
            const d2 = new THREE.Mesh(spikeGeo, starCoreMat);
            d2.scale.set(0.24, 1.55, 0.24);
            d2.rotation.z = -Math.PI / 4;

            const haloGeo = new THREE.SphereGeometry(1.35, 16, 12);
            this.ownedGeos.push(haloGeo);
            const halo = new THREE.Mesh(haloGeo, starHaloMat);

            this.heroGroup.add(vSpike, hSpike, d1, d2, halo);
            // High in the sky so the camera tilts dramatically upward!
            this.heroGroup.position.set(0, kind === 'winterStarAurora' ? 14.4 : 8.2, kind === 'winterStarAurora' ? -13.0 : 0);
        }

        if (kind === 'winterStarAurora') {
            // 5 Vast Sky-Spanning GLSL Aurora Borealis Curtains (58..84m wide, 15..22m tall, NormalBlending so colors stay rich & never blow out!)
            const ribbonConfigs: ReadonlyArray<{
                readonly width: number;
                readonly height: number;
                readonly x: number;
                readonly y: number;
                readonly z: number;
                readonly rotY: number;
                readonly seed: number;
                readonly hueShift: number;
            }> = [
                { width: 68, height: 17.5, x: -3.0, y: 15.5, z: -15.0, rotY: 0.12, seed: 0.6, hueShift: 0.0 },
                { width: 82, height: 21.0, x: 4.0, y: 18.5, z: -21.5, rotY: -0.16, seed: 2.3, hueShift: 1.4 },
                { width: 74, height: 19.0, x: -7.5, y: 21.0, z: -27.5, rotY: 0.24, seed: 4.1, hueShift: 2.8 },
                { width: 60, height: 15.5, x: 9.0, y: 16.5, z: -12.5, rotY: -0.34, seed: 5.8, hueShift: 4.1 },
                { width: 64, height: 16.5, x: -11.0, y: 17.8, z: -17.0, rotY: 0.38, seed: 7.2, hueShift: 5.3 },
            ];
            for (const rc of ribbonConfigs) {
                const ribbonGeo = new THREE.PlaneGeometry(rc.width, rc.height, 56, 10);
                // Curve each vast curtain into a sweeping dome-hugging northern arc
                const pos = ribbonGeo.getAttribute('position');
                for (let v = 0; v < pos.count; v++) {
                    const x = pos.getX(v);
                    const normX = x / (rc.width * 0.5);
                    const arcZ = normX * normX * 11.5;
                    pos.setZ(v, arcZ);
                }
                ribbonGeo.computeVertexNormals();

                const mat = new THREE.ShaderMaterial({
                    vertexShader: AURORA_VERTEX_SHADER,
                    fragmentShader: AURORA_FRAGMENT_SHADER,
                    uniforms: {
                        uTime: { value: 0 },
                        uOpacity: { value: 0 },
                        uSeed: { value: rc.seed },
                        uHueShift: { value: rc.hueShift },
                    },
                    transparent: true,
                    blending: THREE.NormalBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                });
                const mesh = new THREE.Mesh(ribbonGeo, mat);
                mesh.position.set(rc.x, rc.y, rc.z);
                mesh.rotation.y = rc.rotY;
                mesh.frustumCulled = false;
                this.group.add(mesh);
                this.ownedGeos.push(ribbonGeo);
                this.ownedMats.push(mat);
                this.auroraMaterials.push(mat);
            }

            // Shimmering Water / Salt-Mirror Aurora Reflection Plane (rippled multi-color reflection on the water!)
            const reflGeo = new THREE.PlaneGeometry(46, 46, 1, 1);
            reflGeo.rotateX(-Math.PI / 2);
            const reflMat = new THREE.ShaderMaterial({
                vertexShader: AURORA_REFLECTION_VERTEX_SHADER,
                fragmentShader: AURORA_REFLECTION_FRAGMENT_SHADER,
                uniforms: {
                    uTime: { value: 0 },
                    uOpacity: { value: 0 },
                },
                transparent: true,
                blending: THREE.NormalBlending,
                depthWrite: false,
            });
            const reflMesh = new THREE.Mesh(reflGeo, reflMat);
            reflMesh.position.set(0, 0.05, 2.0);
            reflMesh.renderOrder = 1;
            reflMesh.frustumCulled = false;
            this.group.add(reflMesh);
            this.auroraReflectionMesh = reflMesh;
            this.ownedGeos.push(reflGeo);
            this.ownedMats.push(reflMat);
            this.auroraMaterials.push(reflMat);
        }

        if (kind === 'yuletideWreaths') {
            // 5 Lush Sculpted Evergreen Yuletide Wreaths with cranberry bows, berries, gold beads & flickering pillar candles
            const { foliageGeo, decorGeo, candleGeo } = buildDetailedYuletideWreathGeometries();
            const outerFlameGeo = new THREE.OctahedronGeometry(0.068, 1);
            const innerFlameGeo = new THREE.OctahedronGeometry(0.036, 0);
            const glowGeo = new THREE.SphereGeometry(0.32, 12, 10);
            this.ownedGeos.push(foliageGeo, decorGeo, candleGeo, outerFlameGeo, innerFlameGeo, glowGeo);

            const foliageMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.86,
                metalness: 0.02,
                transparent: true,
                opacity: 0,
            });
            const decorMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.42,
                metalness: 0.24,
                transparent: true,
                opacity: 0,
            });
            const candleMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.62,
                emissive: 0xffe0a0,
                emissiveIntensity: 0.22,
                transparent: true,
                opacity: 0,
            });
            const outerFlameMat = new THREE.MeshBasicMaterial({
                color: 0xffb84a,
                transparent: true,
                opacity: 0,
            });
            const innerFlameMat = new THREE.MeshBasicMaterial({
                color: 0xfff8dc,
                transparent: true,
                opacity: 0,
            });
            const glowMat = new THREE.MeshBasicMaterial({
                color: 0xffcf70,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            this.ownedMats.push(foliageMat, decorMat, candleMat, outerFlameMat, innerFlameMat, glowMat);
            this.heroMaterials.push(foliageMat, decorMat, candleMat, outerFlameMat, innerFlameMat, glowMat);

            for (let i = 0; i < 5; i++) {
                const wg = new THREE.Group();
                const foliage = new THREE.Mesh(foliageGeo, foliageMat);
                foliage.castShadow = true;
                const decor = new THREE.Mesh(decorGeo, decorMat);
                const candle = new THREE.Mesh(candleGeo, candleMat);

                const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
                outerFlame.position.y = 0.465;
                outerFlame.scale.set(0.68, 1.55, 0.68);
                this.wreathFlameMeshes.push(outerFlame);

                const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
                innerFlame.position.y = 0.45;
                innerFlame.scale.set(0.65, 1.35, 0.65);

                const glow = new THREE.Mesh(glowGeo, glowMat);
                glow.position.y = 0.465;

                wg.add(foliage, decor, candle, outerFlame, innerFlame, glow);
                wg.scale.setScalar(1.18);
                this.group.add(wg);
                this.wreathGroups.push(wg);
            }
        }

        if (kind === 'silentNightBells') {
            // Sunken Schoolyard Spectral Choir: quiet semicircle of 5 translucent seafoam-cyan villager spirits
            const robeProfile = [
                new THREE.Vector2(0.24, 0.0),
                new THREE.Vector2(0.21, 0.22),
                new THREE.Vector2(0.165, 0.48),
                new THREE.Vector2(0.13, 0.7),
                new THREE.Vector2(0.11, 0.85),
            ];
            const robeGeo = new THREE.LatheGeometry(robeProfile, 12);
            const headGeo = new THREE.SphereGeometry(0.145, 12, 10);
            const shawlGeo = new THREE.TorusGeometry(0.145, 0.044, 7, 14);
            shawlGeo.rotateX(Math.PI / 2);
            const armGeo = new THREE.CylinderGeometry(0.032, 0.044, 0.34, 7);
            const candleWaxGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.16, 8);
            const candleFlameGeo = new THREE.OctahedronGeometry(0.034, 1);
            const candleHaloGeo = new THREE.SphereGeometry(0.145, 10, 8);
            const sealGeo = new THREE.RingGeometry(0.27, 0.35, 24);
            sealGeo.rotateX(-Math.PI / 2);
            this.ownedGeos.push(
                robeGeo,
                headGeo,
                shawlGeo,
                armGeo,
                candleWaxGeo,
                candleFlameGeo,
                candleHaloGeo,
                sealGeo,
            );

            this.spiritBodyMat = new THREE.MeshStandardMaterial({
                color: 0xb6fff6,
                emissive: 0x3ce6cc,
                emissiveIntensity: 0.75,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                roughness: 0.35,
            });
            const porcelainMat = new THREE.MeshStandardMaterial({
                color: 0xe6fffc,
                emissive: 0x7ef2e2,
                emissiveIntensity: 0.58,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                roughness: 0.3,
            });
            const hakamaMat = new THREE.MeshStandardMaterial({
                color: 0x7ae6d6,
                emissive: 0x24bda6,
                emissiveIntensity: 0.62,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                roughness: 0.42,
                side: THREE.DoubleSide,
            });
            const trimMat = new THREE.MeshStandardMaterial({
                color: 0xe0fffa,
                emissive: 0x8efae8,
                emissiveIntensity: 0.92,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                roughness: 0.25,
            });
            this.spiritCandleMat = new THREE.MeshStandardMaterial({
                color: 0xfff2d2,
                emissive: 0xffd28a,
                emissiveIntensity: 0.35,
                transparent: true,
                opacity: 0,
                roughness: 0.52,
            });
            this.spiritFlameMat = new THREE.MeshBasicMaterial({
                color: 0xffc65c,
                transparent: true,
                opacity: 0,
            });
            this.spiritHaloMat = new THREE.MeshBasicMaterial({
                color: 0xffcf70,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            this.spiritSealMat = new THREE.MeshBasicMaterial({
                color: 0x6ef7e4,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            this.spiritPorcelainMat = porcelainMat;
            this.spiritHakamaMat = hakamaMat;
            this.spiritTrimMat = trimMat;
            this.ownedMats.push(
                this.spiritBodyMat,
                porcelainMat,
                hakamaMat,
                trimMat,
                this.spiritCandleMat,
                this.spiritFlameMat,
                this.spiritHaloMat,
                this.spiritSealMat,
            );

            // 5 Sunken Valley villager spirits (matching ValleyMemoryApparition's exact silhouette language)
            const spiritSpecs: ReadonlyArray<{
                readonly hair: 'long' | 'bob' | 'short' | 'hat';
                readonly scale: number;
            }> = [
                { hair: 'hat', scale: 1.02 },
                { hair: 'long', scale: 0.96 },
                { hair: 'bob', scale: 0.78 }, // child villager spirit
                { hair: 'short', scale: 1.0 },
                { hair: 'bob', scale: 0.94 },
            ];

            const choirCount = spiritSpecs.length;
            const choirRadius = 2.6;
            const obiGeo = new THREE.CylinderGeometry(0.158, 0.168, 0.12, 14);
            const neckGeo = new THREE.CylinderGeometry(0.044, 0.056, 0.1, 10);
            const kasaGeo = new THREE.CylinderGeometry(0.03, 0.33, 0.13, 14);
            const handGeo = new THREE.SphereGeometry(0.036, 8, 6);
            this.ownedGeos.push(obiGeo, neckGeo, kasaGeo, handGeo);

            for (let i = 0; i < choirCount; i++) {
                const sp = spiritSpecs[i]!;
                const sc = sp.scale;
                const frac = i / (choirCount - 1) - 0.5;
                const theta = frac * Math.PI * 0.82;
                const sx = Math.sin(theta) * choirRadius;
                const sz = -Math.cos(theta) * choirRadius;

                const root = new THREE.Group();
                root.position.set(sx, 0, sz);
                root.rotation.y = Math.atan2(-sx, 0.45 - sz);

                const sealRing = new THREE.Mesh(sealGeo, this.spiritSealMat);
                sealRing.position.y = 0.03;
                root.add(sealRing);

                const bodyGroup = new THREE.Group();
                bodyGroup.position.y = 0.14;
                bodyGroup.scale.setScalar(sc);
                root.add(bodyGroup);

                // Layered kimono robe + wide hakama sash (matching ValleyMemoryApparition)
                const robe = new THREE.Mesh(robeGeo, this.spiritBodyMat);
                const obi = new THREE.Mesh(obiGeo, trimMat);
                obi.position.y = 0.56;
                const shawl = new THREE.Mesh(shawlGeo, hakamaMat);
                shawl.position.y = 0.84;
                shawl.scale.set(1.16, 0.68, 1.04);

                // Serene luminous porcelain oval head + neck
                const neck = new THREE.Mesh(neckGeo, this.spiritBodyMat);
                neck.position.y = 0.92;
                const head = new THREE.Mesh(headGeo, porcelainMat);
                head.position.y = 1.04;
                head.scale.set(0.94, 1.04, 0.96);
                bodyGroup.add(robe, obi, shawl, neck, head);

                // Valley villager hairstyle or rural woven kasa hat
                if (sp.hair === 'hat') {
                    const hat = new THREE.Mesh(kasaGeo, hakamaMat);
                    hat.position.y = 1.19;
                    bodyGroup.add(hat);
                } else {
                    const bottomY = sp.hair === 'long' ? -0.44 : sp.hair === 'bob' ? -0.22 : -0.08;
                    const bottomR = sp.hair === 'long' ? 0.2 : sp.hair === 'bob' ? 0.185 : 0.158;
                    const hairPts = [
                        new THREE.Vector2(bottomR, bottomY),
                        new THREE.Vector2(0.18, bottomY * 0.45),
                        new THREE.Vector2(0.16, 0.04),
                        new THREE.Vector2(0.145, 0.11),
                        new THREE.Vector2(0.025, 0.16),
                    ];
                    const hairGeo = new THREE.LatheGeometry(hairPts, 16, Math.PI * 0.2, Math.PI * 1.6);
                    this.ownedGeos.push(hairGeo);
                    const hairMesh = new THREE.Mesh(hairGeo, hakamaMat);
                    hairMesh.position.set(0, 1.055, -0.015);
                    hairMesh.rotation.y = Math.PI;
                    bodyGroup.add(hairMesh);
                }

                // Wide draped kimono sleeves + porcelain hands cradling a warm candle
                const armsPivot = new THREE.Group();
                armsPivot.position.set(0, 0.78, 0.04);
                for (const side of [-1, 1]) {
                    const arm = new THREE.Mesh(armGeo, this.spiritBodyMat);
                    arm.position.set(side * 0.14, -0.04, 0.15);
                    arm.rotation.set(Math.PI / 2 - 0.28, 0, side * 0.24);
                    arm.scale.set(1.35, 1.0, 1.45);
                    const hand = new THREE.Mesh(handGeo, porcelainMat);
                    hand.position.set(side * 0.085, -0.055, 0.3);
                    armsPivot.add(arm, hand);
                }

                const candleBaseY = 0.74;
                const candleGroup = new THREE.Group();
                candleGroup.position.set(0, candleBaseY, 0.34);

                const wax = new THREE.Mesh(candleWaxGeo, this.spiritCandleMat);
                wax.position.y = 0.08;

                const flameMesh = new THREE.Mesh(candleFlameGeo, this.spiritFlameMat);
                flameMesh.position.y = 0.205;
                flameMesh.scale.set(0.65, 1.65, 0.65);

                const halo = new THREE.Mesh(candleHaloGeo, this.spiritHaloMat);
                halo.position.y = 0.205;

                candleGroup.add(wax, flameMesh, halo);
                bodyGroup.add(armsPivot, candleGroup);

                this.group.add(root);
                this.choirSpirits.push({
                    root,
                    bodyGroup,
                    armsPivot,
                    candleGroup,
                    flameMesh,
                    sealRing,
                    candleBaseY,
                });
            }
        }

        if (kind === 'silentNightBells' || kind === 'forestSnowfall' || kind === 'hearthGlowPine') {
            // Expanding luminous winter chime/halo rings
            const ringGeo = new THREE.RingGeometry(0.85, 1.05, 36);
            ringGeo.rotateX(-Math.PI / 2);
            this.ownedGeos.push(ringGeo);

            const ringColor =
                kind === 'forestSnowfall'
                    ? 0xc4eaff
                    : kind === 'hearthGlowPine'
                      ? 0xffd98a
                      : 0xffe8ad;
            for (let i = 0; i < 3; i++) {
                const mat = new THREE.MeshBasicMaterial({
                    color: ringColor,
                    transparent: true,
                    opacity: 0,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                });
                const mesh = new THREE.Mesh(ringGeo, mat);
                mesh.position.y = 0.14 + i * 0.45;
                this.group.add(mesh);
                this.bellRings.push(mesh);
                this.ownedMats.push(mat);
                this.heroMaterials.push(mat);
            }
        }
    }

    private setVisualsVisible(visible: boolean): void {
        for (const child of this.group.children) {
            // Never toggle PointLight.visible (preserves Three.js shader program cache)
            if (child !== this.mainLight) {
                child.visible = visible;
            }
        }
    }

    /**
     * @param dt Frame delta in seconds
     * @param elapsedTime Global elapsed time in seconds
     * @param intensity Envelope [0..1] controlling smooth fade-in and fade-out
     * @param tideY Live water surface height in world units (e.g. 0.0 at Low Tide, +0.36 at High Tide)
     * @param cutsceneProgress Normalized cutscene progress [0..1] for choreographed peaks
     */
    public update(
        dt: number,
        elapsedTime: number,
        intensity: number,
        tideY = 0,
        cutsceneProgress = 0,
    ): void {
        // Fast dormant early-exit: when faded out & idle (e.g. persistent night aurora during daytime),
        // hide non-light visuals once and skip all 96+ instance matrix writes, GPU uploads & draw calls.
        if (intensity <= 0.001 && this.opacity <= 0.002) {
            if (this.dormantCleared) return;
            this.opacity = 0;
            this.snowMat.opacity = 0;
            this.accentMat.opacity = 0;
            this.mainLight.intensity = 0;
            for (let i = 0; i < SNOW_COUNT; i++) this.snowMesh.setMatrixAt(i, this.zeroMat);
            this.snowMesh.instanceMatrix.needsUpdate = true;
            for (let i = 0; i < LIGHT_ORBIT_COUNT; i++) this.accentMesh.setMatrixAt(i, this.zeroMat);
            this.accentMesh.instanceMatrix.needsUpdate = true;
            for (const mat of this.auroraMaterials) mat.uniforms.uOpacity!.value = 0;
            this.setVisualsVisible(false);
            this.dormantCleared = true;
            return;
        }
        if (this.dormantCleared) {
            this.setVisualsVisible(true);
            this.dormantCleared = false;
        }

        this.opacity = THREE.MathUtils.lerp(this.opacity, intensity, Math.min(1, dt * 3.5));
        const vis = this.opacity;

        this.snowMat.opacity = vis * 0.88;
        this.accentMat.opacity = vis * 0.85;
        this.mainLight.intensity = vis * 3.4;

        // Snowfall drift
        for (let i = 0; i < SNOW_COUNT; i++) {
            if (vis <= 0.005) {
                this.snowMesh.setMatrixAt(i, this.zeroMat);
                continue;
            }
            const phase = this.snowPhase[i]!;
            const speed = this.snowSpeed[i]!;
            const rawY = (this.snowBaseY[i]! - elapsedTime * speed) % 8.4;
            const y = rawY < 0 ? rawY + 8.4 : rawY;
            const swayX = Math.sin(elapsedTime * 0.9 + phase) * 0.5;
            const swayZ = Math.cos(elapsedTime * 0.8 + phase) * 0.5;
            const s = (0.65 + 0.35 * Math.sin(elapsedTime * 3.2 + phase)) * vis;
            this.scratchObj.position.set(this.snowBaseX[i]! + swayX, y + 0.15, this.snowBaseZ[i]! + swayZ);
            this.scratchObj.rotation.set(elapsedTime * 1.4 + phase, elapsedTime * 1.1, phase);
            this.scratchObj.scale.setScalar(Math.max(0.0001, s));
            this.scratchObj.updateMatrix();
            this.snowMesh.setMatrixAt(i, this.scratchObj.matrix);
        }
        this.snowMesh.instanceMatrix.needsUpdate = true;

        // Spiral fairy-lights / rising motes (uniform spheres: direct scale + translate skips quaternion compose)
        for (let i = 0; i < LIGHT_ORBIT_COUNT; i++) {
            if (vis <= 0.005) {
                this.accentMesh.setMatrixAt(i, this.zeroMat);
                continue;
            }
            const frac = i / LIGHT_ORBIT_COUNT;
            const ang = this.accentPhase[i]! + elapsedTime * 0.65 + frac * Math.PI * 2;
            const radius =
                this.kind === 'hearthGlowPine'
                    ? 1.0 + (1 - frac) * 2.2
                    : 1.6 + Math.sin(frac * Math.PI) * 2.8;
            const y = 0.55 + frac * 4.8 + Math.sin(elapsedTime * 1.8 + i) * 0.25;
            const twinkle = 0.55 + 0.45 * Math.sin(elapsedTime * 5.2 + i * 1.3);
            const s = Math.max(0.0001, twinkle * vis);
            this.scratchMat.makeScale(s, s, s);
            this.scratchMat.setPosition(Math.cos(ang) * radius, y, Math.sin(ang) * radius);
            this.accentMesh.setMatrixAt(i, this.scratchMat);
        }
        this.accentMesh.instanceMatrix.needsUpdate = true;

        // Centerpiece animations
        if (this.kind === 'starOverShore' || this.kind === 'winterStarAurora') {
            this.heroGroup.rotation.y = elapsedTime * 0.45;
            const baseStarY = this.kind === 'winterStarAurora' ? 14.4 : 8.2;
            this.heroGroup.position.y = baseStarY + Math.sin(elapsedTime * 1.1) * 0.35;
            const pulse = 0.92 + 0.08 * Math.sin(elapsedTime * 3.0);
            this.heroGroup.scale.setScalar(Math.max(0.001, pulse * (0.4 + 0.6 * vis)));
            for (let i = 0; i < this.heroMaterials.length; i++) {
                const m = this.heroMaterials[i] as THREE.MeshBasicMaterial;
                m.opacity = i === 1 ? vis * 0.38 : vis * 0.96;
            }
        }

        if (this.auroraMaterials.length > 0) {
            for (const mat of this.auroraMaterials) {
                mat.uniforms.uTime!.value = elapsedTime;
                mat.uniforms.uOpacity!.value = vis;
            }
            if (this.auroraReflectionMesh !== null) {
                this.auroraReflectionMesh.position.y = tideY + 0.05 - this.group.position.y;
            }
        }

        if (this.wreathGroups.length > 0) {
            this.group.position.y = tideY;
            for (let i = 0; i < this.wreathGroups.length; i++) {
                const wg = this.wreathGroups[i]!;
                const ang = (i / this.wreathGroups.length) * Math.PI * 2 + elapsedTime * 0.2;
                const r = 2.6 + Math.sin(elapsedTime * 0.45 + i * 1.2) * 0.38;
                wg.position.set(
                    Math.cos(ang) * r,
                    0.045 + Math.sin(elapsedTime * 1.9 + i * 1.3) * 0.025,
                    Math.sin(ang) * r,
                );
                wg.rotation.y = -ang + Math.sin(elapsedTime * 0.6 + i) * 0.15;
                wg.rotation.x = Math.sin(elapsedTime * 1.7 + i) * 0.055;
                wg.rotation.z = Math.cos(elapsedTime * 1.5 + i * 1.4) * 0.055;
            }
            for (let i = 0; i < this.wreathFlameMeshes.length; i++) {
                const f = this.wreathFlameMeshes[i]!;
                const flicker = 0.92 + 0.14 * Math.sin(elapsedTime * 9.5 + i * 2.3);
                f.scale.set(0.68, 1.55 * flicker, 0.68);
            }
            for (let i = 0; i < this.heroMaterials.length; i++) {
                const m = this.heroMaterials[i] as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
                m.opacity = i === 5 ? vis * 0.36 : vis * 0.98;
            }
        }

        if (this.choirSpirits.length > 0) {
            const rawLift = THREE.MathUtils.clamp((cutsceneProgress - 0.42) / 0.4, 0, 1);
            const liftT = rawLift * rawLift * (3 - 2 * rawLift);

            for (let i = 0; i < this.choirSpirits.length; i++) {
                const sp = this.choirSpirits[i]!;
                sp.bodyGroup.position.y = 0.14 + Math.sin(elapsedTime * 1.45 + i * 1.25) * 0.065;
                sp.bodyGroup.rotation.z = Math.sin(elapsedTime * 0.95 + i * 1.4) * 0.038;
                sp.armsPivot.rotation.x = -liftT * 0.82;
                sp.candleGroup.position.y =
                    sp.candleBaseY + liftT * 0.42 + Math.sin(elapsedTime * 2.2 + i * 1.1) * 0.025;
                const flicker = 0.92 + 0.14 * Math.sin(elapsedTime * 8.6 + i * 2.1);
                sp.flameMesh.scale.set(0.65, 1.65 * flicker, 0.65);
                sp.sealRing.rotation.y = elapsedTime * (i % 2 === 0 ? 0.55 : -0.55) + i;
            }

            if (this.spiritBodyMat !== null) this.spiritBodyMat.opacity = vis * 0.62;
            if (this.spiritPorcelainMat !== null) this.spiritPorcelainMat.opacity = vis * 0.78;
            if (this.spiritHakamaMat !== null) this.spiritHakamaMat.opacity = vis * 0.68;
            if (this.spiritTrimMat !== null) this.spiritTrimMat.opacity = vis * 0.82;
            if (this.spiritCandleMat !== null) this.spiritCandleMat.opacity = vis * 0.96;
            if (this.spiritFlameMat !== null) this.spiritFlameMat.opacity = vis * 0.98;
            if (this.spiritHaloMat !== null) this.spiritHaloMat.opacity = vis * (0.34 + liftT * 0.18);
            if (this.spiritSealMat !== null) this.spiritSealMat.opacity = vis * (0.32 + liftT * 0.14);
        }

        if (this.bellRings.length > 0) {
            const baseRingY = this.kind === 'silentNightBells' ? 0.95 : 0.25;
            for (let i = 0; i < this.bellRings.length; i++) {
                const ring = this.bellRings[i]!;
                const cycle = (elapsedTime * 0.35 + i / this.bellRings.length) % 1;
                ring.scale.setScalar(0.8 + cycle * 3.8);
                ring.position.y = baseRingY + cycle * 2.4;
                const mat = ring.material as THREE.MeshBasicMaterial;
                mat.opacity = vis * (1 - cycle) * 0.42;
            }
        }
    }

    public dispose(): void {
        for (const g of this.ownedGeos) g.dispose();
        for (const m of this.ownedMats) m.dispose();
        this.ownedGeos.length = 0;
        this.ownedMats.length = 0;
    }
}
