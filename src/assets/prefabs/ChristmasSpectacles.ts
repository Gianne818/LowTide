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
        float wave1 = sin(pos.x * 0.14 + uTime * 0.42 + uSeed) * 1.45;
        float wave2 = cos(pos.x * 0.27 - uTime * 0.28 + uSeed * 1.7) * 0.72;
        // Billow more gracefully toward the upper curtain tips
        float heightFactor = 0.35 + 0.65 * uv.y;
        pos.z += (wave1 + wave2) * heightFactor;
        pos.y += sin(pos.x * 0.11 + uTime * 0.22 + uSeed) * 0.45 * uv.y;
        vCurvePhase = pos.x * 0.18 + uSeed;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
`;

const AURORA_FRAGMENT_SHADER = /* glsl */ `
    varying vec2 vUv;
    varying float vCurvePhase;
    uniform float uTime;
    uniform float uOpacity;
    uniform float uSeed;

    void main() {
        // Soft vertical feathering: crisp glowing lower edge, long dreamy upper fade
        float botFade = smoothstep(0.0, 0.22, vUv.y);
        float topFade = 1.0 - smoothstep(0.28, 1.0, vUv.y);
        float vMask = botFade * topFade;

        // Soft horizontal edge fade so ribbons dissolve organically into the night sky
        float hMask = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));

        // Multi-octave shimmering vertical curtain rays
        float ray1 = 0.5 + 0.5 * sin(vUv.x * 26.0 + uTime * 0.85 + uSeed * 3.1 + sin(vUv.x * 7.0 - uTime * 0.35) * 1.6);
        float ray2 = 0.5 + 0.5 * sin(vUv.x * 54.0 - uTime * 1.15 + uSeed * 5.7);
        float ray3 = 0.5 + 0.5 * sin(vCurvePhase * 4.5 + uTime * 0.6 + vUv.y * 2.2);
        float curtainRays = mix(0.45, 1.0, pow(ray1, 1.4) * 0.65 + ray2 * 0.25 + ray3 * 0.15);

        // Polar color gradient: luminous emerald-teal base -> starlight cyan -> violet/warm-gold upper tips
        vec3 colEmerald = vec3(0.26, 0.96, 0.72);
        vec3 colCyan    = vec3(0.42, 0.84, 1.00);
        vec3 colViolet  = vec3(0.74, 0.62, 1.00);
        vec3 colGold    = vec3(1.00, 0.88, 0.62);

        vec3 col = mix(colEmerald, colCyan, smoothstep(0.08, 0.52, vUv.y));
        vec3 upperTint = mix(colViolet, colGold, 0.5 + 0.5 * sin(uSeed + vUv.x * 4.0 + uTime * 0.3));
        col = mix(col, upperTint, smoothstep(0.45, 0.92, vUv.y));

        // Brighter glowing bottom horizon ribbon edge
        float lowerRim = exp(-pow((vUv.y - 0.18) / 0.11, 2.0)) * 0.55;
        col += colEmerald * lowerRim;

        float alpha = vMask * hMask * curtainRays * uOpacity * 0.78;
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

    // 1. Lush 14-cluster sculpted evergreen pine wreath + woven cedar base
    const foliageParts: THREE.BufferGeometry[] = [];
    m.compose(p.set(0, 0.05, 0), q.setFromEuler(e.set(Math.PI / 2, 0, 0)), s.set(1, 1, 1));
    foliageParts.push(bakeColoredPart(new THREE.TorusGeometry(0.42, 0.055, 7, 20), 0x4b3626, m));

    const sprigCount = 14;
    for (let i = 0; i < sprigCount; i++) {
        const a = (i / sprigCount) * Math.PI * 2;
        const r = 0.42 + (i % 2 === 0 ? 0.018 : -0.016);
        const cx = Math.cos(a) * r;
        const cz = Math.sin(a) * r;
        const cy = 0.08 + (i % 2 === 0 ? 0.018 : 0.0);
        // Sculpted pine bough tuft (CylinderGeometry with non-zero top radius per r169 rule)
        q.setFromEuler(e.set(0.38, -a + 0.45, Math.PI / 2 - 0.25));
        m.compose(p.set(cx, cy, cz), q, s.set(1.0, 1.0, 0.82));
        foliageParts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.025, 0.135, 0.28, 7),
                i % 2 === 0 ? 0x204735 : 0x2c5c44,
                m,
                0xdce9ed, // gentle frost-dusted bough crown
            ),
        );
        // Secondary inner overlapping sprig for rich organic volume
        q.setFromEuler(e.set(-0.22, -a - 0.55, Math.PI / 2 + 0.18));
        m.compose(p.set(cx * 0.9, cy + 0.025, cz * 0.9), q, s.set(0.82, 0.82, 0.78));
        foliageParts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.02, 0.105, 0.22, 6),
                0x2e6148,
                m,
                0x6c9c7d,
            ),
        );
    }

    // Wooden floating saucer dish at center
    m.compose(p.set(0, 0.035, 0), q.identity(), s.set(1, 1, 1));
    foliageParts.push(bakeColoredPart(new THREE.CylinderGeometry(0.24, 0.2, 0.06, 12), 0x6b4b34, m));

    const foliageGeo = mergeColoredGeos(foliageParts);
    for (const g of foliageParts) g.dispose();

    // 2. Cranberry velvet bow, holly berry clusters & golden ornaments
    const decorParts: THREE.BufferGeometry[] = [];
    // Festive bow at front (+Z)
    m.compose(p.set(0, 0.155, 0.44), q.identity(), s.set(1, 0.85, 0.85));
    decorParts.push(bakeColoredPart(new THREE.SphereGeometry(0.055, 8, 6), 0xb83636, m));
    for (const side of [-1, 1]) {
        q.setFromEuler(e.set(0.25, side * 0.35, side * 0.28));
        m.compose(p.set(side * 0.095, 0.17, 0.43), q, s.set(1.25, 0.78, 0.62));
        decorParts.push(bakeColoredPart(new THREE.TorusGeometry(0.072, 0.026, 7, 12), 0xc43c3c, m));

        q.setFromEuler(e.set(0.55, side * 0.18, side * -0.22));
        m.compose(p.set(side * 0.048, 0.095, 0.51), q, s.set(1, 1, 1));
        decorParts.push(bakeColoredPart(new THREE.BoxGeometry(0.045, 0.15, 0.016), 0xa82e30, m));
    }
    // 4 clusters of glossy holly berries + 4 warm gold beads around the ring
    for (let i = 0; i < 4; i++) {
        const ba = ((i + 0.5) / 4) * Math.PI * 2;
        const bx = Math.cos(ba) * 0.43;
        const bz = Math.sin(ba) * 0.43;
        for (let k = 0; k < 3; k++) {
            const ox = (k - 1) * 0.036;
            const oz = (k === 1 ? 0.032 : -0.018);
            m.compose(p.set(bx + ox, 0.165, bz + oz), q.identity(), s.set(1, 1, 1));
            decorParts.push(bakeColoredPart(new THREE.SphereGeometry(0.028, 7, 6), 0xd13838, m));
        }
        const ga = (i / 4) * Math.PI * 2 + 0.42;
        m.compose(p.set(Math.cos(ga) * 0.41, 0.16, Math.sin(ga) * 0.41), q.identity(), s.set(1, 1, 1));
        decorParts.push(bakeColoredPart(new THREE.SphereGeometry(0.038, 8, 6), 0xe8c468, m));
    }

    const decorGeo = mergeColoredGeos(decorParts);
    for (const g of decorParts) g.dispose();

    // 3. Sculpted cream pillar candle + melted wax drips + dark wick
    const candleParts: THREE.BufferGeometry[] = [];
    m.compose(p.set(0, 0.21, 0), q.identity(), s.set(1, 1, 1));
    candleParts.push(bakeColoredPart(new THREE.CylinderGeometry(0.088, 0.098, 0.3, 12), 0xf4eee2, m, 0xfffaf0));
    // Melted wax drip collar
    m.compose(p.set(0, 0.345, 0), q.setFromEuler(e.set(Math.PI / 2, 0, 0)), s.set(1, 1, 0.6));
    candleParts.push(bakeColoredPart(new THREE.TorusGeometry(0.084, 0.022, 6, 12), 0xf9f4e8, m));
    // Wax drip teardrops down side
    for (let d = 0; d < 3; d++) {
        const da = d * 2.1 + 0.4;
        m.compose(p.set(Math.cos(da) * 0.088, 0.27 - d * 0.02, Math.sin(da) * 0.088), q.identity(), s.set(0.7, 1.4, 0.7));
        candleParts.push(bakeColoredPart(new THREE.SphereGeometry(0.022, 6, 5), 0xf7f1e3, m));
    }
    // Dark wick
    m.compose(p.set(0, 0.385, 0), q.identity(), s.set(1, 1, 1));
    candleParts.push(bakeColoredPart(new THREE.CylinderGeometry(0.008, 0.01, 0.045, 5), 0x2b221e, m));

    const candleGeo = mergeColoredGeos(candleParts);
    for (const g of candleParts) g.dispose();

    return { foliageGeo, decorGeo, candleGeo };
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
    private readonly wreathGroups: THREE.Group[] = [];
    private readonly wreathFlameMeshes: THREE.Mesh[] = [];
    private readonly bellRings: THREE.Mesh[] = [];
    private readonly mainLight: THREE.PointLight;

    private readonly scratchObj = new THREE.Object3D();
    private readonly zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

    private opacity = 0;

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
            // 4 Towering High-Sky GLSL Aurora Borealis Curtains (y = 13.5..17.5m, sweeping 28..38m wide!)
            const ribbonConfigs: ReadonlyArray<{
                readonly width: number;
                readonly height: number;
                readonly x: number;
                readonly y: number;
                readonly z: number;
                readonly rotY: number;
                readonly seed: number;
            }> = [
                { width: 34, height: 8.2, x: -2.0, y: 13.8, z: -11.5, rotY: 0.14, seed: 0.6 },
                { width: 38, height: 9.4, x: 2.5, y: 15.6, z: -15.5, rotY: -0.18, seed: 2.4 },
                { width: 30, height: 7.4, x: -4.5, y: 17.2, z: -19.0, rotY: 0.26, seed: 4.1 },
                { width: 26, height: 6.8, x: 5.5, y: 14.5, z: -9.8, rotY: -0.32, seed: 5.7 },
            ];
            for (const rc of ribbonConfigs) {
                const ribbonGeo = new THREE.PlaneGeometry(rc.width, rc.height, 44, 8);
                // Curve the curtain into a broad sky-hugging arc
                const pos = ribbonGeo.getAttribute('position');
                for (let v = 0; v < pos.count; v++) {
                    const x = pos.getX(v);
                    const normX = x / (rc.width * 0.5);
                    const arcZ = normX * normX * 4.8;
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
                    },
                    transparent: true,
                    blending: THREE.AdditiveBlending,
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
                outerFlame.position.y = 0.46;
                outerFlame.scale.set(0.68, 1.55, 0.68);
                this.wreathFlameMeshes.push(outerFlame);

                const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
                innerFlame.position.y = 0.445;
                innerFlame.scale.set(0.65, 1.35, 0.65);

                const glow = new THREE.Mesh(glowGeo, glowMat);
                glow.position.y = 0.46;

                wg.add(foliage, decor, candle, outerFlame, innerFlame, glow);
                wg.scale.setScalar(1.18);
                this.group.add(wg);
                this.wreathGroups.push(wg);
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

    /**
     * @param dt Frame delta in seconds
     * @param elapsedTime Global elapsed time in seconds
     * @param intensity Envelope [0..1] controlling smooth fade-in and fade-out
     */
    public update(dt: number, elapsedTime: number, intensity: number): void {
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

        // Spiral fairy-lights / rising motes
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
            this.scratchObj.position.set(Math.cos(ang) * radius, y, Math.sin(ang) * radius);
            this.scratchObj.rotation.set(0, elapsedTime + i, 0);
            this.scratchObj.scale.setScalar(Math.max(0.0001, twinkle * vis));
            this.scratchObj.updateMatrix();
            this.accentMesh.setMatrixAt(i, this.scratchObj.matrix);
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
        }

        if (this.wreathGroups.length > 0) {
            for (let i = 0; i < this.wreathGroups.length; i++) {
                const wg = this.wreathGroups[i]!;
                const ang = (i / this.wreathGroups.length) * Math.PI * 2 + elapsedTime * 0.2;
                const r = 2.6 + Math.sin(elapsedTime * 0.45 + i * 1.2) * 0.38;
                wg.position.set(
                    Math.cos(ang) * r,
                    0.04 + Math.sin(elapsedTime * 1.9 + i * 1.3) * 0.035,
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

        if (this.bellRings.length > 0) {
            for (let i = 0; i < this.bellRings.length; i++) {
                const ring = this.bellRings[i]!;
                const cycle = (elapsedTime * 0.35 + i / this.bellRings.length) % 1;
                ring.scale.setScalar(0.8 + cycle * 3.8);
                ring.position.y = 0.25 + cycle * 2.4;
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
