import * as THREE from 'three';

export type TreeOrnamentId =
    | 'redBauble'
    | 'goldStar'
    | 'frostCone'
    | 'candyCane'
    | 'snowLantern'
    | 'starlightOrb'
    | 'gingerbread'
    | 'paperBoat';

export type TreeLightsStyle = 'warm' | 'starlight' | 'festive';
export type TreeTopperId = 'goldStar' | 'crescentMoon' | 'snowflake' | 'miniLantern';

export interface TreeOrnamentSlotSpec {
    readonly index: number;
    readonly tier: 'lower' | 'mid' | 'upper';
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly normalX: number;
    readonly normalZ: number;
}

export interface TreeOrnamentPlacement {
    readonly slotIndex: number;
    readonly ornamentId: TreeOrnamentId;
}

export interface TreeDecorationState {
    readonly topperId: TreeTopperId;
    readonly lightsStyle: TreeLightsStyle;
    readonly ornaments: readonly TreeOrnamentPlacement[];
}

export interface ChristmasTreePropOptions {
    readonly useOwnLight?: boolean;
}

function buildOrnamentSlots(): readonly TreeOrnamentSlotSpec[] {
    const slots: TreeOrnamentSlotSpec[] = [];
    const tiers: ReadonlyArray<{
        tier: 'lower' | 'mid' | 'upper';
        count: number;
        radius: number;
        y: number;
        angleOffset: number;
    }> = [
        { tier: 'lower', count: 7, radius: 0.78, y: 0.92, angleOffset: 0.15 },
        { tier: 'mid', count: 5, radius: 0.56, y: 1.48, angleOffset: 0.52 },
        { tier: 'upper', count: 4, radius: 0.36, y: 1.98, angleOffset: 0.25 },
    ];

    let idx = 0;
    for (const t of tiers) {
        for (let i = 0; i < t.count; i++) {
            const a = t.angleOffset + (i / t.count) * Math.PI * 2;
            const nx = Math.sin(a);
            const nz = Math.cos(a);
            slots.push({
                index: idx,
                tier: t.tier,
                x: Number((nx * t.radius).toFixed(4)),
                y: t.y,
                z: Number((nz * t.radius).toFixed(4)),
                normalX: Number(nx.toFixed(4)),
                normalZ: Number(nz.toFixed(4)),
            });
            idx++;
        }
    }
    return slots;
}

export const CHRISTMAS_TREE_SLOTS: readonly TreeOrnamentSlotSpec[] = buildOrnamentSlots();

const GARLAND_BULB_COUNT = 36;
const SPARKLE_COUNT = 18;
const DORMANT_SCALE = 0.0001;

function mergeColoredParts(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
    let totalVerts = 0;
    for (const part of parts) {
        totalVerts += part.getAttribute('position').count;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    let offset = 0;

    for (const part of parts) {
        const pos = part.getAttribute('position');
        let norm = part.getAttribute('normal');
        if (!norm) {
            part.computeVertexNormals();
            norm = part.getAttribute('normal');
        }
        const col = part.getAttribute('color');

        for (let i = 0; i < pos.count; i++) {
            const dst = (offset + i) * 3;
            positions[dst] = pos.getX(i);
            positions[dst + 1] = pos.getY(i);
            positions[dst + 2] = pos.getZ(i);
            normals[dst] = norm.getX(i);
            normals[dst + 1] = norm.getY(i);
            normals[dst + 2] = norm.getZ(i);
            colors[dst] = col ? col.getX(i) : 1;
            colors[dst + 1] = col ? col.getY(i) : 1;
            colors[dst + 2] = col ? col.getZ(i) : 1;
        }
        offset += pos.count;
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return merged;
}

function buildPineTierPart(
    rTop: number,
    rBottom: number,
    height: number,
    yCenter: number,
    seed: number
): THREE.BufferGeometry {
    // Uses CylinderGeometry with non-zero radiusTop (avoids r169 ConeGeometry pitfall)
    const cyl = new THREE.CylinderGeometry(rTop, rBottom, height, 12, 3);
    const g = cyl.index ? cyl.toNonIndexed() : cyl.clone();
    cyl.dispose();

    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const cDeepSpruce = new THREE.Color(0x264838);
    const cPine = new THREE.Color(0x44755b);
    const cSnow = new THREE.Color(0xeef3f6);
    const cTmp = new THREE.Color();

    const halfH = height * 0.5;
    for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);

        const rad = Math.hypot(x, z);
        const angle = Math.atan2(z, x);
        const yFrac = THREE.MathUtils.clamp((y + halfH) / height, 0, 1);

        // Organic scalloped bough silhouette along lower outer edges
        if (rad > 0.04) {
            const boughWave = Math.sin(angle * 6 + seed) * 0.055 + Math.cos(angle * 3 - seed) * 0.03;
            const flare = 1 + boughWave * (1 - yFrac * 0.65);
            x *= flare;
            z *= flare;
            y += Math.sin(angle * 6 + seed) * 0.035 * (1 - yFrac);
        }

        const worldY = y + yCenter;
        pos.setXYZ(i, x, worldY, z);

        // Blend deep spruce undersides -> sunlit pine -> snow-frosted outer bough tips
        cTmp.copy(cDeepSpruce).lerp(cPine, yFrac * 0.85);
        const radialNorm = THREE.MathUtils.clamp(rad / Math.max(0.05, rBottom), 0, 1);
        const snowWeight =
            THREE.MathUtils.clamp((yFrac - 0.52) * 1.4, 0, 0.72) +
            THREE.MathUtils.clamp((radialNorm - 0.68) * 1.6 * (1 - yFrac * 0.5), 0, 0.62);
        cTmp.lerp(cSnow, THREE.MathUtils.clamp(snowWeight, 0, 0.88));

        col[i * 3] = cTmp.r;
        col[i * 3 + 1] = cTmp.g;
        col[i * 3 + 2] = cTmp.b;
    }

    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
}

function buildCandyCaneTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.fillStyle = '#f4efe6';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#c43b3b';
        for (let i = -64; i < 128; i += 16) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i + 7, 0);
            ctx.lineTo(i + 71, 64);
            ctx.lineTo(i + 64, 64);
            ctx.closePath();
            ctx.fill();
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

function buildStarGeometry(outerR: number, depth: number): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const zero = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);

    for (let i = 0; i < 4; i++) {
        const oct = new THREE.OctahedronGeometry(1, 0);
        const g = oct.index ? oct.toNonIndexed() : oct.clone();
        oct.dispose();
        const isDiag = i >= 2;
        g.scale(outerR * (isDiag ? 0.28 : 0.34), outerR * (isDiag ? 0.78 : 1.0), depth);
        q.setFromEuler(e.set(0, 0, (i * Math.PI) / 4));
        m.compose(zero, q, one);
        g.applyMatrix4(m);
        g.computeVertexNormals();

        const pos = g.getAttribute('position');
        const col = new Float32Array(pos.count * 3);
        col.fill(1);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        parts.push(g);
    }

    const merged = mergeColoredParts(parts);
    for (const p of parts) p.dispose();
    return merged;
}

function buildPaperBoatGeometry(): THREE.BufferGeometry {
    // Low-poly folded origami paper boat
    const hull = new THREE.CylinderGeometry(0.056, 0.036, 0.028, 4);
    const h = hull.index ? hull.toNonIndexed() : hull.clone();
    hull.dispose();
    h.rotateY(Math.PI / 4);
    h.scale(1.5, 1, 0.72);
    const hPos = h.getAttribute('position');
    const hCol = new Float32Array(hPos.count * 3);
    for (let i = 0; i < hPos.count; i++) {
        hCol[i * 3] = 0.94;
        hCol[i * 3 + 1] = 0.91;
        hCol[i * 3 + 2] = 0.85;
    }
    h.setAttribute('color', new THREE.BufferAttribute(hCol, 3));

    const sail = new THREE.CylinderGeometry(0.015, 0.034, 0.055, 4);
    const s = sail.index ? sail.toNonIndexed() : sail.clone();
    sail.dispose();
    s.rotateY(Math.PI / 4);
    s.scale(1.05, 1, 0.45);
    s.translate(0, 0.032, 0);
    const sPos = s.getAttribute('position');
    const sCol = new Float32Array(sPos.count * 3);
    for (let i = 0; i < sPos.count; i++) {
        sCol[i * 3] = 0.98;
        sCol[i * 3 + 1] = 0.96;
        sCol[i * 3 + 2] = 0.92;
    }
    s.setAttribute('color', new THREE.BufferAttribute(sCol, 3));

    const merged = mergeColoredParts([h, s]);
    h.dispose();
    s.dispose();
    return merged;
}

interface SharedOrnamentAssets {
    baubleGeo: THREE.BufferGeometry;
    capGeo: THREE.BufferGeometry;
    starGeo: THREE.BufferGeometry;
    coneGeo: THREE.BufferGeometry;
    candyGeo: THREE.BufferGeometry;
    lanternGeo: THREE.BufferGeometry;
    orbGeo: THREE.BufferGeometry;
    orbAuraGeo: THREE.BufferGeometry;
    cookieGeo: THREE.BufferGeometry;
    icingGeo: THREE.BufferGeometry;
    boatGeo: THREE.BufferGeometry;

    redMat: THREE.MeshStandardMaterial;
    brassMat: THREE.MeshStandardMaterial;
    pineConeMat: THREE.MeshStandardMaterial;
    candyMat: THREE.MeshStandardMaterial;
    candyTex: THREE.CanvasTexture;
    lanternMat: THREE.MeshStandardMaterial;
    orbMat: THREE.MeshStandardMaterial;
    orbAuraMat: THREE.MeshBasicMaterial;
    cookieMat: THREE.MeshStandardMaterial;
    icingMat: THREE.MeshStandardMaterial;
    paperMat: THREE.MeshStandardMaterial;
}

export class ChristmasTreeProp {
    public readonly group: THREE.Group;

    private readonly ornamentAnchorGroups: THREE.Group[] = [];
    private readonly topperPivot = new THREE.Group();
    private readonly topperGroups: Record<TreeTopperId, THREE.Group>;
    private readonly garlandMesh: THREE.InstancedMesh;
    private readonly sparkleMesh: THREE.InstancedMesh;
    private readonly treeLight: THREE.PointLight | null;
    private readonly ornamentAssets: SharedOrnamentAssets;

    private readonly bulbPositions = new Float32Array(GARLAND_BULB_COUNT * 3);
    private readonly sparklePositions = new Float32Array(SPARKLE_COUNT * 3);
    private readonly sparkleVelocities = new Float32Array(SPARKLE_COUNT * 3);
    private readonly sparkleAges = new Float32Array(SPARKLE_COUNT);
    private readonly sparkleLifetimes = new Float32Array(SPARKLE_COUNT);

    private readonly scratchObj = new THREE.Object3D();
    private readonly scratchMat = new THREE.Matrix4();
    private readonly scratchColor = new THREE.Color();
    private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    private sparkleActive = false;

    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];
    private readonly ownedTextures: THREE.CanvasTexture[] = [];

    private currentLightsStyle: TreeLightsStyle = 'warm';
    private currentTopperId: TreeTopperId = 'goldStar';
    private currentLightIntensity = 1.8;
    private currentLightColorHex = 0xffdfb0;

    public constructor(
        initialState?: Partial<TreeDecorationState>,
        options?: ChristmasTreePropOptions,
    ) {
        this.group = new THREE.Group();
        this.group.name = 'ChristmasTreeProp';

        // 1. Base Stand, Cranberry-Cream Tree Skirt & Sturdy Trunk (-0.04 m burial)
        this.buildBaseAndTrunk();

        // 2. Four Snow-Dusted Pine Tiers (1 merged draw call)
        const tiers: ReadonlyArray<readonly [number, number, number, number, number]> = [
            [0.24, 0.92, 0.88, 0.96, 0.4],
            [0.18, 0.72, 0.78, 1.48, 1.7],
            [0.12, 0.52, 0.66, 1.96, 3.1],
            [0.03, 0.34, 0.54, 2.38, 4.6],
        ];
        const pineParts: THREE.BufferGeometry[] = [];
        for (const [rt, rb, h, yc, seed] of tiers) {
            pineParts.push(buildPineTierPart(rt, rb, h, yc, seed));
        }
        const pineGeo = mergeColoredParts(pineParts);
        for (const p of pineParts) p.dispose();
        const pineMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.86,
            metalness: 0.02,
        });
        const pineMesh = new THREE.Mesh(pineGeo, pineMat);
        pineMesh.castShadow = true;
        pineMesh.receiveShadow = true;
        this.group.add(pineMesh);
        this.ownedGeometries.push(pineGeo);
        this.ownedMaterials.push(pineMat);

        // 3. Shared Modular Ornament Geometry & Material Cache
        this.ornamentAssets = this.createOrnamentAssets();

        // 4. 16 Fixed Ornament Slot Anchor Groups
        for (const slot of CHRISTMAS_TREE_SLOTS) {
            const anchor = new THREE.Group();
            anchor.position.set(slot.x, slot.y, slot.z);
            anchor.rotation.y = Math.atan2(slot.normalX, slot.normalZ);
            this.group.add(anchor);
            this.ornamentAnchorGroups.push(anchor);
        }

        // 5. Spiral String Lights Garland (36 bulbs in 1 InstancedMesh)
        const bulbGeo = new THREE.SphereGeometry(0.026, 6, 5);
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        this.garlandMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, GARLAND_BULB_COUNT);
        this.garlandMesh.frustumCulled = false;

        for (let i = 0; i < GARLAND_BULB_COUNT; i++) {
            const t = i / (GARLAND_BULB_COUNT - 1);
            const y = 0.62 + t * 1.88;
            const r = THREE.MathUtils.lerp(0.86, 0.16, t);
            const angle = t * Math.PI * 2 * 4.2;
            const bx = Math.sin(angle) * r;
            const bz = Math.cos(angle) * r;

            this.bulbPositions[i * 3] = bx;
            this.bulbPositions[i * 3 + 1] = y;
            this.bulbPositions[i * 3 + 2] = bz;

            this.scratchObj.position.set(bx, y, bz);
            this.scratchObj.rotation.set(0, 0, 0);
            this.scratchObj.scale.setScalar(1);
            this.scratchObj.updateMatrix();
            this.garlandMesh.setMatrixAt(i, this.scratchObj.matrix);
        }
        this.garlandMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.garlandMesh);
        this.ownedGeometries.push(bulbGeo);
        this.ownedMaterials.push(bulbMat);

        // 6. Pre-built Swappable Toppers at y = 2.68 (dormant toppers scaled to 0.0001; zero .visible toggles)
        this.topperPivot.position.set(0, 2.68, 0);
        this.group.add(this.topperPivot);
        this.topperGroups = {
            goldStar: this.buildTopperGoldStar(),
            crescentMoon: this.buildTopperCrescentMoon(),
            snowflake: this.buildTopperSnowflake(),
            miniLantern: this.buildTopperMiniLantern(),
        };
        for (const id of Object.keys(this.topperGroups) as TreeTopperId[]) {
            const tg = this.topperGroups[id];
            tg.scale.setScalar(DORMANT_SCALE);
            this.topperPivot.add(tg);
        }

        // 7. Co-op Sparkle Burst InstancedMesh (18 particles, dormant via zero-scale matrices)
        const sparkleGeo = new THREE.OctahedronGeometry(0.036, 0);
        const sparkleMat = new THREE.MeshBasicMaterial({
            color: 0xffe9a3,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.sparkleMesh = new THREE.InstancedMesh(sparkleGeo, sparkleMat, SPARKLE_COUNT);
        this.sparkleMesh.frustumCulled = false;
        for (let i = 0; i < SPARKLE_COUNT; i++) {
            this.sparkleAges[i] = 99;
            this.sparkleLifetimes[i] = 0.7;
            this.sparkleMesh.setMatrixAt(i, this.zeroMatrix);
        }
        this.sparkleMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.sparkleMesh);
        this.ownedGeometries.push(sparkleGeo);
        this.ownedMaterials.push(sparkleMat);

        // 8. Optional PointLight (always visible = true when created; omitted when pooled via warmLightPool)
        if (options?.useOwnLight !== false) {
            this.treeLight = new THREE.PointLight(0xffdfb0, 1.8, 6.5, 1.8);
            this.treeLight.position.set(0, 1.55, 0);
            this.group.add(this.treeLight);
        } else {
            this.treeLight = null;
        }

        // Apply initial decoration state
        this.setDecorationState({
            topperId: initialState?.topperId ?? 'goldStar',
            lightsStyle: initialState?.lightsStyle ?? 'warm',
            ornaments: initialState?.ornaments ?? [],
        });
    }

    private buildBaseAndTrunk(): void {
        // Cranberry-and-cream draped tree skirt & wooden stand base (y = -0.04..0.28)
        const skirtGeo = new THREE.CylinderGeometry(0.32, 0.52, 0.16, 14);
        const s = skirtGeo.index ? skirtGeo.toNonIndexed() : skirtGeo.clone();
        skirtGeo.dispose();
        s.translate(0, 0.04, 0);
        const sPos = s.getAttribute('position');
        const sCol = new Float32Array(sPos.count * 3);
        const cRed = new THREE.Color(0xb83b3b);
        const cCream = new THREE.Color(0xf4efe6);
        const cTmp = new THREE.Color();
        for (let i = 0; i < sPos.count; i++) {
            const rad = Math.hypot(sPos.getX(i), sPos.getZ(i));
            cTmp.copy(rad > 0.43 ? cCream : cRed);
            sCol[i * 3] = cTmp.r;
            sCol[i * 3 + 1] = cTmp.g;
            sCol[i * 3 + 2] = cTmp.b;
        }
        s.setAttribute('color', new THREE.BufferAttribute(sCol, 3));

        // Cedar wooden planter ring (y = 0.04..0.28)
        const planterGeo = new THREE.CylinderGeometry(0.31, 0.27, 0.26, 10);
        const p = planterGeo.index ? planterGeo.toNonIndexed() : planterGeo.clone();
        planterGeo.dispose();
        p.translate(0, 0.15, 0);
        const pPos = p.getAttribute('position');
        const pCol = new Float32Array(pPos.count * 3);
        const cWood = new THREE.Color(0x6b4c37);
        for (let i = 0; i < pPos.count; i++) {
            pCol[i * 3] = cWood.r;
            pCol[i * 3 + 1] = cWood.g;
            pCol[i * 3 + 2] = cWood.b;
        }
        p.setAttribute('color', new THREE.BufferAttribute(pCol, 3));

        // Sturdy tapered trunk (-0.04 to 0.71 m)
        const trunkGeo = new THREE.CylinderGeometry(0.08, 0.14, 0.75, 8);
        const t = trunkGeo.index ? trunkGeo.toNonIndexed() : trunkGeo.clone();
        trunkGeo.dispose();
        t.translate(0, 0.335, 0);
        const tPos = t.getAttribute('position');
        const tCol = new Float32Array(tPos.count * 3);
        const cBark = new THREE.Color(0x543b2a);
        for (let i = 0; i < tPos.count; i++) {
            tCol[i * 3] = cBark.r;
            tCol[i * 3 + 1] = cBark.g;
            tCol[i * 3 + 2] = cBark.b;
        }
        t.setAttribute('color', new THREE.BufferAttribute(tCol, 3));

        const baseGeo = mergeColoredParts([s, p, t]);
        s.dispose();
        p.dispose();
        t.dispose();

        const baseMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.02,
        });
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.castShadow = true;
        baseMesh.receiveShadow = true;
        this.group.add(baseMesh);
        this.ownedGeometries.push(baseGeo);
        this.ownedMaterials.push(baseMat);
    }

    private createOrnamentAssets(): SharedOrnamentAssets {
        const baubleGeo = new THREE.SphereGeometry(0.056, 10, 8);
        const capGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.02, 7);
        const starGeo = buildStarGeometry(0.068, 0.016);
        const coneGeo = new THREE.CylinderGeometry(0.02, 0.044, 0.092, 7);

        const caneCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, -0.055, 0),
            new THREE.Vector3(0, 0.025, 0),
            new THREE.Vector3(0.016, 0.055, 0),
            new THREE.Vector3(0.042, 0.042, 0),
            new THREE.Vector3(0.046, 0.018, 0),
        ]);
        const candyGeo = new THREE.TubeGeometry(caneCurve, 12, 0.013, 6, false);

        const lanternGeo = new THREE.CylinderGeometry(0.038, 0.042, 0.088, 6);
        const orbGeo = new THREE.OctahedronGeometry(0.048, 1);
        const orbAuraGeo = new THREE.SphereGeometry(0.072, 8, 6);
        const cookieGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.016, 10);
        cookieGeo.rotateX(Math.PI / 2);
        const icingGeo = new THREE.SphereGeometry(0.012, 6, 5);
        const boatGeo = buildPaperBoatGeometry();

        const candyTex = buildCandyCaneTexture();
        this.ownedTextures.push(candyTex);

        const redMat = new THREE.MeshStandardMaterial({
            color: 0xc23a3a,
            roughness: 0.24,
            metalness: 0.18,
        });
        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xe6c36f,
            roughness: 0.34,
            metalness: 0.62,
        });
        const pineConeMat = new THREE.MeshStandardMaterial({
            color: 0x7c5840,
            roughness: 0.85,
            metalness: 0.02,
        });
        const candyMat = new THREE.MeshStandardMaterial({
            map: candyTex,
            roughness: 0.36,
            metalness: 0.05,
        });
        const lanternMat = new THREE.MeshStandardMaterial({
            color: 0xffe4a8,
            emissive: 0xffb854,
            emissiveIntensity: 0.95,
            roughness: 0.32,
            metalness: 0.1,
        });
        const orbMat = new THREE.MeshStandardMaterial({
            color: 0xd9f6ff,
            emissive: 0x7ce2f5,
            emissiveIntensity: 0.9,
            roughness: 0.24,
            metalness: 0.12,
        });
        const orbAuraMat = new THREE.MeshBasicMaterial({
            color: 0x9ce9fa,
            transparent: true,
            opacity: 0.26,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const cookieMat = new THREE.MeshStandardMaterial({
            color: 0x9c663c,
            roughness: 0.88,
            metalness: 0.02,
        });
        const icingMat = new THREE.MeshStandardMaterial({
            color: 0xf4efe6,
            roughness: 0.65,
            metalness: 0.02,
        });
        const paperMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.82,
            metalness: 0.02,
        });

        this.ownedGeometries.push(
            baubleGeo,
            capGeo,
            starGeo,
            coneGeo,
            candyGeo,
            lanternGeo,
            orbGeo,
            orbAuraGeo,
            cookieGeo,
            icingGeo,
            boatGeo
        );
        this.ownedMaterials.push(
            redMat,
            brassMat,
            pineConeMat,
            candyMat,
            lanternMat,
            orbMat,
            orbAuraMat,
            cookieMat,
            icingMat,
            paperMat
        );

        return {
            baubleGeo,
            capGeo,
            starGeo,
            coneGeo,
            candyGeo,
            lanternGeo,
            orbGeo,
            orbAuraGeo,
            cookieGeo,
            icingGeo,
            boatGeo,
            redMat,
            brassMat,
            pineConeMat,
            candyMat,
            candyTex,
            lanternMat,
            orbMat,
            orbAuraMat,
            cookieMat,
            icingMat,
            paperMat,
        };
    }

    private buildOrnamentNode(ornamentId: TreeOrnamentId): THREE.Group {
        const node = new THREE.Group();
        const a = this.ornamentAssets;

        switch (ornamentId) {
            case 'redBauble': {
                const ball = new THREE.Mesh(a.baubleGeo, a.redMat);
                const cap = new THREE.Mesh(a.capGeo, a.brassMat);
                cap.position.y = 0.056;
                node.add(ball, cap);
                break;
            }
            case 'goldStar': {
                node.add(new THREE.Mesh(a.starGeo, a.brassMat));
                break;
            }
            case 'frostCone': {
                const cone = new THREE.Mesh(a.coneGeo, a.pineConeMat);
                const frostCap = new THREE.Mesh(a.capGeo, a.icingMat);
                frostCap.position.y = 0.044;
                node.add(cone, frostCap);
                break;
            }
            case 'candyCane': {
                node.add(new THREE.Mesh(a.candyGeo, a.candyMat));
                break;
            }
            case 'snowLantern': {
                const body = new THREE.Mesh(a.lanternGeo, a.lanternMat);
                const top = new THREE.Mesh(a.capGeo, a.brassMat);
                top.position.y = 0.052;
                const bot = new THREE.Mesh(a.capGeo, a.brassMat);
                bot.position.y = -0.048;
                node.add(body, top, bot);
                break;
            }
            case 'starlightOrb': {
                node.add(new THREE.Mesh(a.orbGeo, a.orbMat), new THREE.Mesh(a.orbAuraGeo, a.orbAuraMat));
                break;
            }
            case 'gingerbread': {
                const cookie = new THREE.Mesh(a.cookieGeo, a.cookieMat);
                const dot1 = new THREE.Mesh(a.icingGeo, a.icingMat);
                dot1.position.set(0, 0.01, 0.01);
                const dot2 = new THREE.Mesh(a.icingGeo, a.icingMat);
                dot2.position.set(0, -0.016, 0.01);
                node.add(cookie, dot1, dot2);
                break;
            }
            case 'paperBoat': {
                node.add(new THREE.Mesh(a.boatGeo, a.paperMat));
                break;
            }
        }
        return node;
    }

    private buildTopperGoldStar(): THREE.Group {
        const g = new THREE.Group();
        const geo = buildStarGeometry(0.185, 0.036);
        const mat = new THREE.MeshStandardMaterial({
            color: 0xf0cf78,
            emissive: 0xe6ad3e,
            emissiveIntensity: 0.95,
            roughness: 0.3,
            metalness: 0.62,
        });
        const auraGeo = new THREE.SphereGeometry(0.24, 12, 8);
        const auraMat = new THREE.MeshBasicMaterial({
            color: 0xffe49e,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        g.add(new THREE.Mesh(geo, mat), new THREE.Mesh(auraGeo, auraMat));
        this.ownedGeometries.push(geo, auraGeo);
        this.ownedMaterials.push(mat, auraMat);
        return g;
    }

    private buildTopperCrescentMoon(): THREE.Group {
        const g = new THREE.Group();
        const geo = new THREE.TorusGeometry(0.14, 0.036, 8, 18, Math.PI * 1.38);
        geo.rotateZ(Math.PI * 0.22);
        const mat = new THREE.MeshStandardMaterial({
            color: 0xfff5d6,
            emissive: 0xffd578,
            emissiveIntensity: 1.0,
            roughness: 0.26,
            metalness: 0.22,
        });
        const auraGeo = new THREE.SphereGeometry(0.23, 12, 8);
        const auraMat = new THREE.MeshBasicMaterial({
            color: 0xffe8b2,
            transparent: true,
            opacity: 0.25,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        g.add(new THREE.Mesh(geo, mat), new THREE.Mesh(auraGeo, auraMat));
        this.ownedGeometries.push(geo, auraGeo);
        this.ownedMaterials.push(mat, auraMat);
        return g;
    }

    private buildTopperSnowflake(): THREE.Group {
        const g = new THREE.Group();
        const parts: THREE.BufferGeometry[] = [];
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const zero = new THREE.Vector3();
        const one = new THREE.Vector3(1, 1, 1);

        for (let i = 0; i < 3; i++) {
            const bar = new THREE.BoxGeometry(0.032, 0.34, 0.022);
            const raw = bar.index ? bar.toNonIndexed() : bar.clone();
            bar.dispose();
            q.setFromEuler(e.set(0, 0, (i * Math.PI) / 3));
            m.compose(zero, q, one);
            raw.applyMatrix4(m);
            const p = raw.getAttribute('position');
            const c = new Float32Array(p.count * 3);
            c.fill(1);
            raw.setAttribute('color', new THREE.BufferAttribute(c, 3));
            parts.push(raw);
        }

        const geo = mergeColoredParts(parts);
        for (const p of parts) p.dispose();
        const mat = new THREE.MeshStandardMaterial({
            color: 0xdcf5ff,
            emissive: 0x7ce2f5,
            emissiveIntensity: 0.88,
            roughness: 0.24,
            metalness: 0.14,
        });
        const auraGeo = new THREE.SphereGeometry(0.22, 12, 8);
        const auraMat = new THREE.MeshBasicMaterial({
            color: 0xbce6f7,
            transparent: true,
            opacity: 0.25,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        g.add(new THREE.Mesh(geo, mat), new THREE.Mesh(auraGeo, auraMat));
        this.ownedGeometries.push(geo, auraGeo);
        this.ownedMaterials.push(mat, auraMat);
        return g;
    }

    private buildTopperMiniLantern(): THREE.Group {
        const g = new THREE.Group();
        const stoneMat = new THREE.MeshStandardMaterial({
            color: 0x6f776e,
            roughness: 0.88,
            metalness: 0.04,
        });
        const coreMat = new THREE.MeshStandardMaterial({
            color: 0xffe08a,
            emissive: 0xffaa3b,
            emissiveIntensity: 1.05,
            roughness: 0.28,
            metalness: 0.1,
        });
        const capGeo = new THREE.CylinderGeometry(0.024, 0.135, 0.09, 4);
        capGeo.rotateY(Math.PI / 4);
        const baseGeo = new THREE.BoxGeometry(0.14, 0.045, 0.14);
        const coreGeo = new THREE.OctahedronGeometry(0.056, 0);

        const cap = new THREE.Mesh(capGeo, stoneMat);
        cap.position.y = 0.095;
        const base = new THREE.Mesh(baseGeo, stoneMat);
        base.position.y = -0.068;
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.position.y = 0.012;

        g.add(cap, base, core);
        this.ownedGeometries.push(capGeo, baseGeo, coreGeo);
        this.ownedMaterials.push(stoneMat, coreMat);
        return g;
    }

    private applyLightsPalette(style: TreeLightsStyle): void {
        this.currentLightsStyle = style;
        const warmPalette = [0xffe4a8, 0xffd27d, 0xfff3d4];
        const starlightPalette = [0xbce6f7, 0x7ce2f5, 0xf2fbff];
        const festivePalette = [0xc94a44, 0xe6c36f, 0x5ca376, 0x9ce2f5];

        const palette =
            style === 'warm' ? warmPalette : style === 'starlight' ? starlightPalette : festivePalette;

        for (let i = 0; i < GARLAND_BULB_COUNT; i++) {
            const hex = palette[i % palette.length] ?? 0xffe4a8;
            this.scratchColor.setHex(hex);
            this.garlandMesh.setColorAt(i, this.scratchColor);
        }
        if (this.garlandMesh.instanceColor) {
            this.garlandMesh.instanceColor.needsUpdate = true;
        }

        const lightTint =
            style === 'starlight' ? 0xbce8fa : style === 'festive' ? 0xffd7a8 : 0xffdfb0;
        this.currentLightColorHex = lightTint;
        if (this.treeLight) {
            this.treeLight.color.setHex(lightTint);
        }
    }

    public getLightIntensity(): number {
        return this.currentLightIntensity;
    }

    public getLightColorHex(): number {
        return this.currentLightColorHex;
    }

    public setDecorationState(state: TreeDecorationState): void {
        // 1. Swappable Topper (scale toggle only — zero .visible toggles)
        this.currentTopperId = state.topperId;
        for (const id of Object.keys(this.topperGroups) as TreeTopperId[]) {
            this.topperGroups[id].scale.setScalar(id === state.topperId ? 1 : DORMANT_SCALE);
        }

        // 2. Garland Lights Style
        this.applyLightsPalette(state.lightsStyle);

        // 3. Clear & Repopulate Occupied Ornament Slots (reusing shared cached geometries/materials)
        for (const anchor of this.ornamentAnchorGroups) {
            while (anchor.children.length > 0) {
                const child = anchor.children[0];
                if (child) anchor.remove(child);
            }
        }
        for (const placement of state.ornaments) {
            const anchor = this.ornamentAnchorGroups[placement.slotIndex];
            if (!anchor) continue;
            anchor.add(this.buildOrnamentNode(placement.ornamentId));
        }
    }

    public triggerSlotSparkle(slotIndex: number): void {
        const slot = CHRISTMAS_TREE_SLOTS[slotIndex];
        const cx = slot ? slot.x : 0;
        const cy = slot ? slot.y : 1.5;
        const cz = slot ? slot.z : 0.45;

        for (let i = 0; i < SPARKLE_COUNT; i++) {
            const a = (i / SPARKLE_COUNT) * Math.PI * 2;
            const elev = ((i % 5) - 2) * 0.25;
            const speed = 0.55 + (i % 4) * 0.22;

            this.sparklePositions[i * 3] = cx;
            this.sparklePositions[i * 3 + 1] = cy;
            this.sparklePositions[i * 3 + 2] = cz;

            this.sparkleVelocities[i * 3] = Math.cos(a) * speed;
            this.sparkleVelocities[i * 3 + 1] = 0.75 + elev + (i % 3) * 0.25;
            this.sparkleVelocities[i * 3 + 2] = Math.sin(a) * speed;

            this.sparkleAges[i] = 0;
            this.sparkleLifetimes[i] = 0.52 + (i % 4) * 0.12;
        }
        this.sparkleActive = true;
    }

    public update(dt: number, elapsedTime: number): void {
        // 1. Topper gentle hover & rotation
        const activeTopper = this.topperGroups[this.currentTopperId];
        activeTopper.position.y = Math.sin(elapsedTime * 2.0) * 0.028;
        activeTopper.rotation.y = elapsedTime * 0.65;

        // 2. Subtle garland bulb scale twinkle + PointLight breathing
        const lightPulse = 0.92 + 0.08 * Math.sin(elapsedTime * 2.4);
        this.currentLightIntensity = (this.currentLightsStyle === 'festive' ? 1.9 : 1.8) * lightPulse;
        if (this.treeLight) {
            this.treeLight.intensity = this.currentLightIntensity;
        }

        for (let i = 0; i < GARLAND_BULB_COUNT; i++) {
            const idx = i * 3;
            const twinkle = 0.82 + 0.26 * Math.sin(elapsedTime * 3.6 + i * 0.9);
            this.scratchMat.makeScale(twinkle, twinkle, twinkle);
            this.scratchMat.setPosition(
                this.bulbPositions[idx] ?? 0,
                this.bulbPositions[idx + 1] ?? 1,
                this.bulbPositions[idx + 2] ?? 0,
            );
            this.garlandMesh.setMatrixAt(i, this.scratchMat);
        }
        this.garlandMesh.instanceMatrix.needsUpdate = true;

        // 3. Co-op ornament placement sparkle burst (skip scan completely when idle)
        if (!this.sparkleActive) return;
        let sparkleDirty = false;
        for (let i = 0; i < SPARKLE_COUNT; i++) {
            const age = this.sparkleAges[i] ?? 99;
            const life = this.sparkleLifetimes[i] ?? 0.6;
            if (age <= life) {
                const nextAge = age + dt;
                this.sparkleAges[i] = nextAge;
                sparkleDirty = true;

                if (nextAge >= life) {
                    this.sparkleMesh.setMatrixAt(i, this.zeroMatrix);
                } else {
                    const idx = i * 3;
                    this.sparkleVelocities[idx + 1] = (this.sparkleVelocities[idx + 1] ?? 0) - 1.6 * dt;
                    this.sparklePositions[idx] =
                        (this.sparklePositions[idx] ?? 0) + (this.sparkleVelocities[idx] ?? 0) * dt;
                    this.sparklePositions[idx + 1] =
                        (this.sparklePositions[idx + 1] ?? 0) + (this.sparkleVelocities[idx + 1] ?? 0) * dt;
                    this.sparklePositions[idx + 2] =
                        (this.sparklePositions[idx + 2] ?? 0) + (this.sparkleVelocities[idx + 2] ?? 0) * dt;

                    const t = nextAge / life;
                    const s = Math.max(0.0001, Math.sin(t * Math.PI) * 1.15);
                    this.scratchObj.position.set(
                        this.sparklePositions[idx] ?? 0,
                        this.sparklePositions[idx + 1] ?? 0,
                        this.sparklePositions[idx + 2] ?? 0
                    );
                    this.scratchObj.rotation.set(elapsedTime * 5 + i, elapsedTime * 4, 0);
                    this.scratchObj.scale.setScalar(s);
                    this.scratchObj.updateMatrix();
                    this.sparkleMesh.setMatrixAt(i, this.scratchObj.matrix);
                }
            }
        }
        if (sparkleDirty) {
            this.sparkleMesh.instanceMatrix.needsUpdate = true;
        } else {
            this.sparkleActive = false;
        }
    }

    public dispose(): void {
        for (const g of this.ownedGeometries) g.dispose();
        for (const m of this.ownedMaterials) m.dispose();
        for (const t of this.ownedTextures) t.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
        this.ownedTextures.length = 0;
    }
}