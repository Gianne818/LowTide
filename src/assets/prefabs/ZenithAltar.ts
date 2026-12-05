import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

const POINT_LIGHT_SCALE = 2.6;
const ORBIT_MOTE_COUNT = 24;

export interface ZenithAltarState {
    readonly unlocked: boolean;
    readonly collected: boolean;
}

export interface ZenithAltarOptions {
    readonly useOwnLight?: boolean;
}

function paintVerticalGradient(
    raw: THREE.BufferGeometry,
    bottomHex: number,
    topHex: number,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();

    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
    }

    const span = Math.max(0.001, maxY - minY);
    const cBot = new THREE.Color(bottomHex);
    const cTop = new THREE.Color(topHex);
    const cTmp = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) - minY) / span;
        cTmp.copy(cBot).lerp(cTop, t);
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }

    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

function toNonIndexedOwned(raw: THREE.BufferGeometry): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    return g;
}

export class ZenithAltar {
    public readonly group = new THREE.Group();

    private readonly shardPivot = new THREE.Group();
    private readonly shardCoreMat: THREE.MeshStandardMaterial;
    private readonly shardAuraMat: THREE.MeshBasicMaterial;
    private readonly outerRing: THREE.Mesh;
    private readonly innerRing: THREE.Mesh;
    private readonly wardMesh: THREE.Mesh;
    private readonly wardMat: THREE.MeshBasicMaterial;
    private readonly motes: THREE.InstancedMesh;
    private readonly light: THREE.PointLight | null;

    private readonly motePhase: Float32Array;
    private readonly moteRadius: Float32Array;
    private readonly moteHeight: Float32Array;
    private readonly dummy = new THREE.Object3D();

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private unlockBlend = 0;
    private shardScale = 1;
    private burstTimer = -1;
    private readonly burstDuration = 1.4;

    constructor(options: ZenithAltarOptions = {}) {
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.78,
            metalness: 0.08,
        });
        applyFogLightClearing(stoneMat, 0.5);

        const crystalMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.25,
            metalness: 0.2,
        });
        applyFogLightClearing(crystalMat, 0.58);

        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xe0c790,
            roughness: 0.3,
            metalness: 0.72,
        });
        applyFogLightClearing(brassMat, 0.52);

        this.shardCoreMat = new THREE.MeshStandardMaterial({
            color: 0xe8fbff,
            emissive: 0x76e8ff,
            emissiveIntensity: 0.4,
            roughness: 0.2,
            metalness: 0.28,
        });
        applyFogLightClearing(this.shardCoreMat, 0.85);

        this.shardAuraMat = new THREE.MeshBasicMaterial({
            color: 0x9cf7ff,
            transparent: true,
            opacity: 0.2,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.wardMat = new THREE.MeshBasicMaterial({
            color: 0x82b4d8,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });

        const moteMat = new THREE.MeshBasicMaterial({
            color: 0xd0fcff,
            transparent: true,
            opacity: 0.88,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.mats.push(
            stoneMat,
            crystalMat,
            brassMat,
            this.shardCoreMat,
            this.shardAuraMat,
            this.wardMat,
            moteMat,
        );

        // --- Merged 3-tier octagonal sanctuary dais + central altar pedestal ---
        const stoneParts: MergePartSpec[] = [];
        const m = new THREE.Matrix4();

        const addStone = (raw: THREE.BufferGeometry, y: number, bot: number, top: number): void => {
            const g = paintVerticalGradient(raw, bot, top);
            m.makeTranslation(0, y, 0);
            stoneParts.push({ geo: g, matrix: m.clone() });
        };

        // Grounding skirt (-0.05m burial)
        addStone(new THREE.CylinderGeometry(3.15, 3.45, 0.22, 8), 0.06, 0x859cb2, 0xcfdce8);
        addStone(new THREE.CylinderGeometry(2.45, 2.7, 0.2, 8), 0.27, 0x9cb2c6, 0xdfe9f2);
        addStone(new THREE.CylinderGeometry(1.72, 1.9, 0.18, 8), 0.46, 0xb0c5d8, 0xedf4fa);

        // Central shard pedestal
        addStone(new THREE.CylinderGeometry(0.46, 0.62, 0.22, 8), 0.66, 0xa8bdd1, 0xe7f1f9);
        addStone(new THREE.CylinderGeometry(0.26, 0.38, 0.62, 8), 1.06, 0xbad0e2, 0xf2f8fd);
        addStone(new THREE.CylinderGeometry(0.42, 0.28, 0.16, 8), 1.44, 0xc8dceb, 0xf8fcff);

        const mergedStoneGeo = mergeGeometryParts(stoneParts);
        for (const p of stoneParts) p.geo.dispose();
        const stoneMesh = new THREE.Mesh(mergedStoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        this.group.add(stoneMesh);
        this.geos.push(mergedStoneGeo);

        // --- Merged 4 rear/flank salt-crystal obelisk pylons (open toward +Z) ---
        const crystalParts: MergePartSpec[] = [];
        const pylonAngles = [
            Math.PI * 0.72,
            Math.PI * 0.92,
            -Math.PI * 0.92,
            -Math.PI * 0.72,
        ];
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const pos = new THREE.Vector3();
        const scl = new THREE.Vector3(1, 1, 1);

        for (let i = 0; i < pylonAngles.length; i++) {
            const ang = pylonAngles[i]!;
            const isInner = i === 1 || i === 2;
            const h = isInner ? 2.55 : 1.9;
            const r = isInner ? 0.26 : 0.21;
            const dist = 2.05;

            const shaftRaw = new THREE.CylinderGeometry(r * 0.68, r, h * 0.8, 6);
            shaftRaw.translate(0, h * 0.4, 0);
            const shaftGeo = paintVerticalGradient(shaftRaw, 0x7d9eb8, 0xdff4ff);

            const tipRaw = new THREE.CylinderGeometry(0.03, r * 0.68, h * 0.2, 6);
            tipRaw.translate(0, h * 0.9, 0);
            const tipGeo = paintVerticalGradient(tipRaw, 0xdff4ff, 0xf8fdff);

            // Slight inward tilt toward altar center
            const tiltX = -Math.sin(ang) * 0.08;
            const tiltZ = Math.cos(ang) * 0.08;
            e.set(tiltX, ang, tiltZ);
            q.setFromEuler(e);
            pos.set(Math.sin(ang) * dist, 0.34, Math.cos(ang) * dist);
            m.compose(pos, q, scl);

            crystalParts.push({ geo: shaftGeo, matrix: m.clone() });
            crystalParts.push({ geo: tipGeo, matrix: m.clone() });
        }

        const mergedCrystalGeo = mergeGeometryParts(crystalParts);
        for (const p of crystalParts) p.geo.dispose();
        const crystalMesh = new THREE.Mesh(mergedCrystalGeo, crystalMat);
        crystalMesh.castShadow = true;
        crystalMesh.receiveShadow = true;
        this.group.add(crystalMesh);
        this.geos.push(mergedCrystalGeo);

        // --- Merged static brass floor inlays & cradle horns ---
        const brassParts: MergePartSpec[] = [];
        const floorRingA = toNonIndexedOwned(new THREE.TorusGeometry(1.58, 0.035, 6, 32));
        floorRingA.rotateX(Math.PI / 2);
        m.makeTranslation(0, 0.56, 0);
        brassParts.push({ geo: floorRingA, matrix: m.clone() });

        const floorRingB = toNonIndexedOwned(new THREE.TorusGeometry(2.3, 0.035, 6, 32));
        floorRingB.rotateX(Math.PI / 2);
        m.makeTranslation(0, 0.38, 0);
        brassParts.push({ geo: floorRingB, matrix: m.clone() });

        // Crescent cradle collar on pedestal top
        const cradle = toNonIndexedOwned(new THREE.TorusGeometry(0.36, 0.032, 6, 16, Math.PI * 1.25));
        cradle.rotateZ(-Math.PI * 0.625);
        m.makeTranslation(0, 1.72, 0);
        brassParts.push({ geo: cradle, matrix: m.clone() });

        const mergedBrassGeo = mergeGeometryParts(brassParts);
        for (const p of brassParts) p.geo.dispose();
        const brassMesh = new THREE.Mesh(mergedBrassGeo, brassMat);
        brassMesh.castShadow = true;
        this.group.add(brassMesh);
        this.geos.push(mergedBrassGeo);

        // --- Animated brass astrolabe rings around the Lunar Shard ---
        const outerRingGeo = new THREE.TorusGeometry(0.88, 0.026, 6, 28);
        this.outerRing = new THREE.Mesh(outerRingGeo, brassMat);
        this.outerRing.position.y = 2.08;
        this.group.add(this.outerRing);

        const innerRingGeo = new THREE.TorusGeometry(0.64, 0.022, 6, 24);
        this.innerRing = new THREE.Mesh(innerRingGeo, brassMat);
        this.innerRing.position.y = 2.08;
        this.group.add(this.innerRing);

        this.geos.push(outerRingGeo, innerRingGeo);

        // --- Collectible Lunar Shard (core + translucent aura) ---
        this.shardPivot.position.y = 2.08;
        const shardCoreGeo = new THREE.OctahedronGeometry(0.24, 0);
        shardCoreGeo.scale(0.65, 1.65, 0.65);
        const shardCoreMesh = new THREE.Mesh(shardCoreGeo, this.shardCoreMat);
        shardCoreMesh.castShadow = true;

        const shardAuraGeo = new THREE.OctahedronGeometry(0.36, 1);
        shardAuraGeo.scale(0.75, 1.55, 0.75);
        const shardAuraMesh = new THREE.Mesh(shardAuraGeo, this.shardAuraMat);
        shardAuraMesh.visible = true;

        this.shardPivot.add(shardCoreMesh, shardAuraMesh);
        this.group.add(this.shardPivot);
        this.geos.push(shardCoreGeo, shardAuraGeo);

        // --- Locked Ward Veil (open octagonal prism, never toggles .visible) ---
        const wardGeo = new THREE.CylinderGeometry(0.95, 1.05, 1.85, 8, 1, true);
        this.wardMesh = new THREE.Mesh(wardGeo, this.wardMat);
        this.wardMesh.position.y = 1.98;
        this.wardMesh.visible = true;
        this.group.add(this.wardMesh);
        this.geos.push(wardGeo);

        // --- Pre-allocated orbiting star-motes ---
        const moteGeo = new THREE.OctahedronGeometry(0.042, 0);
        this.geos.push(moteGeo);
        this.motes = new THREE.InstancedMesh(moteGeo, moteMat, ORBIT_MOTE_COUNT);
        this.motes.visible = true;
        this.motes.frustumCulled = false;

        this.motePhase = new Float32Array(ORBIT_MOTE_COUNT);
        this.moteRadius = new Float32Array(ORBIT_MOTE_COUNT);
        this.moteHeight = new Float32Array(ORBIT_MOTE_COUNT);

        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        for (let i = 0; i < ORBIT_MOTE_COUNT; i++) {
            this.motePhase[i] = (i / ORBIT_MOTE_COUNT) * Math.PI * 2;
            this.moteRadius[i] = 0.7 + (i % 5) * 0.24;
            this.moteHeight[i] = 1.45 + (i % 4) * 0.34;
            this.motes.setMatrixAt(i, this.dummy.matrix);
        }
        this.motes.instanceMatrix.needsUpdate = true;
        this.group.add(this.motes);

        // --- Permanent PointLight ---
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0x8df0ff, 0.7 * POINT_LIGHT_SCALE, 10.5, 1.7);
            this.light.position.set(0, 2.15, 0);
            this.light.visible = true;
            this.group.add(this.light);
        } else {
            this.light = null;
        }
    }

    public triggerCollectBurst(): void {
        this.burstTimer = 0;
    }

    public update(dt: number, elapsedTime: number, state: ZenithAltarState): void {
        const targetUnlock = state.unlocked ? 1 : 0;
        this.unlockBlend = THREE.MathUtils.lerp(this.unlockBlend, targetUnlock, Math.min(1, dt * 3.5));

        const targetShardScale = state.collected ? 0 : 1;
        this.shardScale = THREE.MathUtils.lerp(this.shardScale, targetShardScale, Math.min(1, dt * 5));
        if (state.collected && this.shardScale < 0.005) this.shardScale = 0;

        const shimmer = 0.92 + 0.08 * Math.sin(elapsedTime * 3.0);

        // Astrolabe rotation accelerates gently once unlocked
        const ringSpeed = THREE.MathUtils.lerp(0.12, 0.55, this.unlockBlend);
        this.outerRing.rotation.set(
            0.35 + Math.sin(elapsedTime * 0.5) * 0.2,
            elapsedTime * ringSpeed,
            0.2,
        );
        this.innerRing.rotation.set(
            -0.45,
            -elapsedTime * ringSpeed * 1.45,
            elapsedTime * ringSpeed * 0.5,
        );

        // Lunar Shard hover & scale
        const hoverAmp = THREE.MathUtils.lerp(0.03, 0.14, this.unlockBlend);
        this.shardPivot.position.y =
            THREE.MathUtils.lerp(1.92, 2.14, this.unlockBlend) +
            Math.sin(elapsedTime * 2.1) * hoverAmp;
        this.shardPivot.rotation.y = elapsedTime * THREE.MathUtils.lerp(0.25, 0.95, this.unlockBlend);
        this.shardPivot.scale.setScalar(this.shardScale);

        this.shardCoreMat.emissiveIntensity =
            THREE.MathUtils.lerp(0.35, 1.55 * shimmer, this.unlockBlend) * this.shardScale;
        this.shardAuraMat.opacity =
            THREE.MathUtils.lerp(0.12, 0.36 * shimmer, this.unlockBlend) * this.shardScale;

        // Ward veil fades away when unlocked or collected
        const wardVisibility = state.collected ? 0 : 1 - this.unlockBlend;
        this.wardMat.opacity = wardVisibility * (0.2 + 0.06 * Math.sin(elapsedTime * 2.4));
        this.wardMesh.rotation.y = elapsedTime * 0.22;

        // Optional collection burst surge
        let burstSurge = 0;
        let burstExpand = 0;
        if (this.burstTimer >= 0) {
            this.burstTimer += dt;
            const t = this.burstTimer / this.burstDuration;
            if (t >= 1) {
                this.burstTimer = -1;
            } else {
                burstSurge = Math.sin(t * Math.PI);
                burstExpand = t * 2.2;
            }
        }

        // Permanent PointLight intensity
        if (this.light) {
            const baseLight = state.collected
                ? 0.55
                : THREE.MathUtils.lerp(0.65, 1.85 * shimmer, this.unlockBlend);
            this.light.intensity = (baseLight + burstSurge * 2.1) * POINT_LIGHT_SCALE;
        }

        // Orbiting star-motes
        const activeMotes = state.collected ? (this.burstTimer >= 0 ? 1 : 0.35) : this.unlockBlend;
        for (let i = 0; i < ORBIT_MOTE_COUNT; i++) {
            if (activeMotes <= 0.01) {
                this.dummy.scale.setScalar(0);
                this.dummy.updateMatrix();
                this.motes.setMatrixAt(i, this.dummy.matrix);
                continue;
            }
            const ang = this.motePhase[i]! + elapsedTime * (0.55 + (i % 3) * 0.15);
            const r = this.moteRadius[i]! + burstExpand;
            const y = this.moteHeight[i]! + Math.sin(elapsedTime * 2.0 + i) * 0.16 + burstExpand * 0.6;
            const s = (0.65 + 0.35 * Math.sin(elapsedTime * 3.5 + i)) * activeMotes;

            this.dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
            this.dummy.rotation.set(elapsedTime * 1.8, ang, i);
            this.dummy.scale.setScalar(s);
            this.dummy.updateMatrix();
            this.motes.setMatrixAt(i, this.dummy.matrix);
        }
        this.motes.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        for (const geo of this.geos) geo.dispose();
        for (const mat of this.mats) mat.dispose();
    }
}