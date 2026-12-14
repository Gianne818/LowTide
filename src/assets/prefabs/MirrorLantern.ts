import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';
import { getLanternGlowTexture } from './StoneLantern';

const POINT_LIGHT_SCALE = 2.6;
const MOTE_COUNT = 10;

export interface MirrorLanternOptions {
    readonly id: string;
    readonly x: number;
    readonly z: number;
    readonly groundY: number;
    readonly initialLit?: boolean;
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

export class MirrorLantern {
    public readonly id: string;
    public readonly group = new THREE.Group();

    private readonly coreMat: THREE.MeshStandardMaterial;
    private readonly auraMat: THREE.MeshBasicMaterial;
    private readonly groundGlowMat: THREE.MeshBasicMaterial;
    private readonly coreMesh: THREE.Mesh;
    private readonly auraMesh: THREE.Mesh;
    private readonly light: THREE.PointLight | null;
    private readonly motes: THREE.InstancedMesh;
    private readonly motePhase: Float32Array;
    private readonly moteRadius: Float32Array;
    private readonly moteSpeed: Float32Array;
    private readonly dummy = new THREE.Object3D();

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];
    private readonly phase: number;
    private litFactor: number;
    private currentIntensity: number;

    constructor(options: MirrorLanternOptions) {
        this.id = options.id;
        this.phase = (options.x * 1.37 + options.z * 2.11) % (Math.PI * 2);
        this.litFactor = options.initialLit ? 1 : 0;

        this.group.position.set(options.x, options.groundY - 0.05, options.z);

        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.8,
            metalness: 0.06,
        });
        applyFogLightClearing(stoneMat, 0.52);

        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xd4bc8a,
            roughness: 0.34,
            metalness: 0.68,
        });
        applyFogLightClearing(brassMat, 0.45);

        this.coreMat = new THREE.MeshStandardMaterial({
            color: 0xdafbf6,
            emissive: 0x66e6da,
            emissiveIntensity: options.initialLit ? 1.35 : 0.0,
            roughness: 0.26,
            metalness: 0.14,
        });
        applyFogLightClearing(this.coreMat, 0.8);

        this.auraMat = new THREE.MeshBasicMaterial({
            color: 0x8df8ec,
            transparent: true,
            opacity: options.initialLit ? 0.28 : 0.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        const moteMat = new THREE.MeshBasicMaterial({
            color: 0xb6fff7,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.mats.push(stoneMat, brassMat, this.coreMat, this.auraMat, moteMat);

        // --- Merged salt-stone housing ---
        const stoneParts: MergePartSpec[] = [];
        const m = new THREE.Matrix4();

        const addStone = (raw: THREE.BufferGeometry, y: number, bot: number, top: number, rotY = 0): void => {
            const g = paintVerticalGradient(raw, bot, top);
            m.makeRotationY(rotY);
            m.setPosition(0, y, 0);
            stoneParts.push({ geo: g, matrix: m.clone() });
        };

        // Stepped plinth (buried slightly via group y - 0.05)
        addStone(new THREE.CylinderGeometry(0.28, 0.36, 0.16, 6), 0.08, 0x9cb1c4, 0xd8e4ee);
        addStone(new THREE.CylinderGeometry(0.21, 0.27, 0.14, 6), 0.22, 0xb2c5d6, 0xe4eef6);
        // Faceted shaft
        addStone(new THREE.CylinderGeometry(0.11, 0.15, 0.56, 6), 0.55, 0xc0d2e2, 0xeef5fb);
        // Lantern tray
        addStone(new THREE.CylinderGeometry(0.25, 0.15, 0.1, 6), 0.86, 0xb7cadb, 0xedf4fa);
        // Upturned tiered cap (non-zero top radius for r169)
        addStone(new THREE.CylinderGeometry(0.14, 0.38, 0.15, 6), 1.33, 0xb6c9da, 0xf2f8fd);
        addStone(new THREE.CylinderGeometry(0.03, 0.17, 0.18, 6), 1.48, 0xd0e1ee, 0xf8fcff);

        // 3 slim corner struts framing the crystal chamber
        for (let i = 0; i < 3; i++) {
            const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
            const strut = paintVerticalGradient(
                new THREE.CylinderGeometry(0.022, 0.026, 0.36, 5),
                0xb4c7d8,
                0xeaf3fa,
            );
            m.makeTranslation(Math.cos(angle) * 0.19, 1.08, Math.sin(angle) * 0.19);
            stoneParts.push({ geo: strut, matrix: m.clone() });
        }

        const mergedStoneGeo = mergeGeometryParts(stoneParts);
        for (const p of stoneParts) p.geo.dispose();
        const stoneMesh = new THREE.Mesh(mergedStoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        stoneMesh.userData.winterLanternCap = { y: 1.4, r: 0.38, h: 0.24, sides: 6, rotY: 0 };
        this.group.add(stoneMesh);
        this.geos.push(mergedStoneGeo);

        // --- Merged brass collars & finial ---
        const brassParts: MergePartSpec[] = [];
        const addBrass = (raw: THREE.BufferGeometry, y: number): void => {
            const g = toNonIndexedOwned(raw);
            m.makeTranslation(0, y, 0);
            brassParts.push({ geo: g, matrix: m.clone() });
        };

        addBrass(new THREE.CylinderGeometry(0.16, 0.17, 0.04, 6), 0.31);
        addBrass(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 6), 0.91);
        addBrass(new THREE.CylinderGeometry(0.22, 0.25, 0.03, 6), 1.25);
        addBrass(new THREE.OctahedronGeometry(0.045, 0), 1.59);

        const mergedBrassGeo = mergeGeometryParts(brassParts);
        for (const p of brassParts) p.geo.dispose();
        const brassMesh = new THREE.Mesh(mergedBrassGeo, brassMat);
        brassMesh.castShadow = true;
        this.group.add(brassMesh);
        this.geos.push(mergedBrassGeo);

        // --- Glowing lunar crystal core + outer aura ---
        const coreGeo = new THREE.OctahedronGeometry(0.14, 0);
        coreGeo.scale(0.85, 1.25, 0.85);
        this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
        this.coreMesh.position.y = 1.09;
        this.group.add(this.coreMesh);

        const auraGeo = new THREE.OctahedronGeometry(0.21, 1);
        auraGeo.scale(0.92, 1.15, 0.92);
        this.auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
        this.auraMesh.position.y = 1.09;
        this.auraMesh.visible = true;
        this.group.add(this.auraMesh);

        const groundGlowGeo = new THREE.PlaneGeometry(3.6, 3.6);
        groundGlowGeo.rotateX(-Math.PI / 2);
        this.groundGlowMat = new THREE.MeshBasicMaterial({
            map: getLanternGlowTexture(),
            color: 0x7ef6e8,
            transparent: true,
            opacity: options.initialLit ? 0.24 : 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const groundGlow = new THREE.Mesh(groundGlowGeo, this.groundGlowMat);
        groundGlow.position.y = 0.09;
        groundGlow.renderOrder = 2;
        this.group.add(groundGlow);
        this.mats.push(this.groundGlowMat);

        this.geos.push(coreGeo, auraGeo, groundGlowGeo);

        // --- Permanent PointLight (visible always true) ---
        const initIntensity = options.initialLit ? 1.4 * POINT_LIGHT_SCALE : 0;
        this.currentIntensity = initIntensity;
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0x88f5e8, initIntensity, 7.8, 1.8);
            this.light.position.set(0, 1.12, 0);
            this.light.visible = true;
            this.group.add(this.light);
        } else {
            this.light = null;
        }

        // --- Pre-allocated dormant rising shimmer motes ---
        const moteGeo = new THREE.OctahedronGeometry(0.032, 0);
        this.geos.push(moteGeo);
        this.motes = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
        this.motes.visible = true;
        this.motes.frustumCulled = false;

        this.motePhase = new Float32Array(MOTE_COUNT);
        this.moteRadius = new Float32Array(MOTE_COUNT);
        this.moteSpeed = new Float32Array(MOTE_COUNT);

        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        for (let i = 0; i < MOTE_COUNT; i++) {
            this.motePhase[i] = (i / MOTE_COUNT) * Math.PI * 2 + this.phase;
            this.moteRadius[i] = 0.22 + (i % 3) * 0.08;
            this.moteSpeed[i] = 0.45 + (i % 4) * 0.14;
            this.motes.setMatrixAt(i, this.dummy.matrix);
        }
        this.motes.instanceMatrix.needsUpdate = true;
        this.group.add(this.motes);
    }

    public getLightIntensity(): number {
        return this.currentIntensity;
    }

    public update(dt: number, elapsedTime: number, isLit: boolean): void {
        const target = isLit ? 1 : 0;
        this.litFactor = THREE.MathUtils.lerp(this.litFactor, target, Math.min(1, dt * 6));
        if (!isLit && this.litFactor < 0.005) this.litFactor = 0;

        const shimmer = 0.92 + 0.08 * Math.sin(elapsedTime * 3.6 + this.phase);

        this.coreMat.emissiveIntensity = 1.35 * shimmer * this.litFactor;
        this.auraMat.opacity = 0.28 * shimmer * this.litFactor;
        this.groundGlowMat.opacity = 0.24 * shimmer * this.litFactor;

        this.coreMesh.rotation.y = elapsedTime * 0.65 + this.phase;
        this.auraMesh.rotation.y = -elapsedTime * 0.35 + this.phase;
        const auraScale = 0.94 + 0.08 * Math.sin(elapsedTime * 2.8 + this.phase);
        this.auraMesh.scale.setScalar(auraScale);

        this.currentIntensity =
            this.litFactor > 0 ? 1.4 * shimmer * POINT_LIGHT_SCALE * this.litFactor : 0;
        if (this.light) {
            this.light.intensity = this.currentIntensity;
        }

        // Animate motes (scale 0 when unlit)
        for (let i = 0; i < MOTE_COUNT; i++) {
            if (this.litFactor <= 0.01) {
                this.dummy.scale.setScalar(0);
                this.dummy.updateMatrix();
                this.motes.setMatrixAt(i, this.dummy.matrix);
                continue;
            }
            const p = this.motePhase[i]!;
            const r = this.moteRadius[i]!;
            const spd = this.moteSpeed[i]!;
            const cycle = (elapsedTime * spd + p * 0.3) % 1;
            const angle = p + elapsedTime * 0.9;
            const envelope = Math.sin(cycle * Math.PI) * this.litFactor;

            this.dummy.position.set(
                Math.cos(angle) * (r + cycle * 0.14),
                0.95 + cycle * 0.85,
                Math.sin(angle) * (r + cycle * 0.14),
            );
            this.dummy.rotation.set(elapsedTime * 2 + i, angle, 0);
            this.dummy.scale.setScalar(envelope);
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