import * as THREE from 'three';
import type { JumpPadTrigger } from '../../entities/wildlife/BellJellyfish';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

const POINT_LIGHT_SCALE = 2.6;

export interface PrismPadOptions {
    readonly triggerRadius?: number;
    readonly launchHeight?: number;
    readonly forwardBoost?: number;
    readonly hoverHeight?: number;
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

export class PrismPad {
    public readonly group = new THREE.Group();

    private readonly dishPivot = new THREE.Group();
    private readonly petalOrbit = new THREE.Group();
    private readonly coreMat: THREE.MeshStandardMaterial;
    private readonly auraMat: THREE.MeshBasicMaterial;
    private readonly pulseRingMesh: THREE.Mesh;
    private readonly pulseRingMat: THREE.MeshBasicMaterial;
    private readonly light: THREE.PointLight | null;

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private readonly triggerRadius: number;
    private readonly launchHeight: number;
    private readonly forwardBoost: number;
    private readonly hoverHeight: number;

    private recoilTimer = -1;
    private readonly recoilDuration = 0.72;
    private cooldownTimer = 0;

    constructor(options: PrismPadOptions = {}) {
        this.triggerRadius = options.triggerRadius ?? 0.85;
        this.launchHeight = options.launchHeight ?? 3.6;
        this.forwardBoost = options.forwardBoost ?? 2.2;
        this.hoverHeight = options.hoverHeight ?? 0.38;

        const baseMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.8,
            metalness: 0.08,
        });
        applyFogLightClearing(baseMat, 0.45);

        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xdcc490,
            roughness: 0.3,
            metalness: 0.7,
        });
        applyFogLightClearing(brassMat, 0.48);

        const petalMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.24,
            metalness: 0.18,
        });
        applyFogLightClearing(petalMat, 0.58);

        this.coreMat = new THREE.MeshStandardMaterial({
            color: 0xbaf8ff,
            emissive: 0x58e0f0,
            emissiveIntensity: 0.9,
            roughness: 0.2,
            metalness: 0.18,
            transparent: true,
            opacity: 0.88,
        });
        applyFogLightClearing(this.coreMat, 0.78);

        this.auraMat = new THREE.MeshBasicMaterial({
            color: 0x9efcf8,
            transparent: true,
            opacity: 0.25,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });

        this.pulseRingMat = new THREE.MeshBasicMaterial({
            color: 0xc8ffff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });

        this.mats.push(
            baseMat,
            brassMat,
            petalMat,
            this.coreMat,
            this.auraMat,
            this.pulseRingMat,
        );

        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const p = new THREE.Vector3();
        const s = new THREE.Vector3(1, 1, 1);

        // --- Grounded shallow salt-stone & brass ring (-0.04m burial) ---
        const baseRingGeo = paintVerticalGradient(
            new THREE.CylinderGeometry(0.56, 0.68, 0.14, 8),
            0x8ba3b8,
            0xe0ecf5,
        );
        const baseMesh = new THREE.Mesh(baseRingGeo, baseMat);
        baseMesh.position.y = 0.03;
        baseMesh.receiveShadow = true;
        this.group.add(baseMesh);
        this.geos.push(baseRingGeo);

        const brassRingGeo = toNonIndexedOwned(new THREE.TorusGeometry(0.52, 0.032, 6, 16));
        brassRingGeo.rotateX(Math.PI / 2);
        const brassRingMesh = new THREE.Mesh(brassRingGeo, brassMat);
        brassRingMesh.position.y = 0.11;
        this.group.add(brassRingMesh);
        this.geos.push(brassRingGeo);

        // --- Floating faceted lotus-prism dish (~1.2m diameter) ---
        this.dishPivot.position.y = this.hoverHeight;

        const dishParts: MergePartSpec[] = [];
        // Lower faceted prism keel (r169-safe non-zero tip)
        const keel = paintVerticalGradient(
            new THREE.CylinderGeometry(0.56, 0.05, 0.24, 6),
            0x7aa4c4,
            0xdff5ff,
        );
        m.makeTranslation(0, -0.1, 0);
        dishParts.push({ geo: keel, matrix: m.clone() });

        // 6 outward lotus-prism rim facets
        for (let i = 0; i < 6; i++) {
            const ang = (i * Math.PI * 2) / 6;
            const facet = paintVerticalGradient(
                new THREE.BoxGeometry(0.46, 0.08, 0.26),
                0xaed8ee,
                0xf4fcff,
            );
            e.set(0.28, -ang + Math.PI / 2, 0);
            q.setFromEuler(e);
            p.set(Math.cos(ang) * 0.44, 0.05, Math.sin(ang) * 0.44);
            m.compose(p, q, s);
            dishParts.push({ geo: facet, matrix: m.clone() });
        }

        const mergedDishGeo = mergeGeometryParts(dishParts);
        const dishMesh = new THREE.Mesh(mergedDishGeo, petalMat);
        dishMesh.castShadow = true;
        dishMesh.receiveShadow = true;
        this.dishPivot.add(dishMesh);
        this.geos.push(mergedDishGeo);

        // Translucent aqua core cushion + outer aura ring
        const coreGeo = new THREE.CylinderGeometry(0.38, 0.44, 0.09, 6);
        const coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
        coreMesh.position.y = 0.05;
        this.dishPivot.add(coreMesh);

        const auraGeo = new THREE.RingGeometry(0.22, 0.56, 18);
        auraGeo.rotateX(-Math.PI / 2);
        const auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
        auraMesh.position.y = 0.11;
        auraMesh.visible = true;
        this.dishPivot.add(auraMesh);

        this.geos.push(coreGeo, auraGeo);

        // 3 orbiting crystal petals
        const singlePetalRaw = new THREE.CylinderGeometry(0.025, 0.09, 0.34, 5);
        singlePetalRaw.scale(1.1, 1.0, 0.42);
        const singlePetalGeo = paintVerticalGradient(singlePetalRaw, 0x8ad6ec, 0xf4fdff);
        this.geos.push(singlePetalGeo);

        for (let i = 0; i < 3; i++) {
            const ang = (i * Math.PI * 2) / 3;
            const petal = new THREE.Mesh(singlePetalGeo, petalMat);
            petal.position.set(Math.cos(ang) * 0.72, 0.14, Math.sin(ang) * 0.72);
            petal.rotation.set(0.35, -ang + Math.PI / 2, 0.42);
            petal.castShadow = true;
            this.petalOrbit.add(petal);
        }
        this.dishPivot.add(this.petalOrbit);
        this.group.add(this.dishPivot);

        // --- Pre-allocated bounce pulse ring (always visible = true, dormant at opacity 0) ---
        const pulseGeo = new THREE.RingGeometry(0.45, 0.65, 24);
        pulseGeo.rotateX(-Math.PI / 2);
        this.pulseRingMesh = new THREE.Mesh(pulseGeo, this.pulseRingMat);
        this.pulseRingMesh.position.y = this.hoverHeight + 0.12;
        this.pulseRingMesh.visible = true;
        this.group.add(this.pulseRingMesh);
        this.geos.push(pulseGeo);

        // --- Permanent PointLight ---
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0x88f4ff, 0.85 * POINT_LIGHT_SCALE, 6.0, 1.8);
            this.light.position.set(0, this.hoverHeight + 0.35, 0);
            this.light.visible = true;
            this.group.add(this.light);
        } else {
            this.light = null;
        }
    }

    public checkTrigger(
        px: number,
        py: number,
        pz: number,
        facing: number,
        tideY: number,
    ): JumpPadTrigger | null {
        if (this.cooldownTimer > 0) return null;

        const scale = this.group.scale.x || 1;
        const dx = px - this.group.position.x;
        const dz = pz - this.group.position.z;
        const r = this.triggerRadius * scale;
        if (dx * dx + dz * dz > r * r) return null;

        const padSurfaceY = Math.max(this.group.position.y, tideY) + this.hoverHeight * scale;
        if (py < padSurfaceY - 0.65 || py > padSurfaceY + 0.95) return null;

        this.triggerBounce();

        return {
            targetX: this.group.position.x + Math.sin(facing) * this.forwardBoost,
            targetZ: this.group.position.z + Math.cos(facing) * this.forwardBoost,
            peakHeight: this.launchHeight,
            duration: 0.92,
        };
    }

    public triggerBounce(): void {
        this.recoilTimer = 0;
        this.cooldownTimer = 0.45;
    }

    public update(dt: number, elapsedTime: number, tideY: number): void {
        if (this.cooldownTimer > 0) {
            this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
        }

        const baseOffset = Math.max(0, tideY - this.group.position.y);
        const bob = Math.sin(elapsedTime * 2.2) * 0.06;

        let squishY = 1;
        let stretchXZ = 1;
        let flash = 0;

        if (this.recoilTimer >= 0) {
            this.recoilTimer += dt;
            const t = this.recoilTimer / this.recoilDuration;
            if (t >= 1) {
                this.recoilTimer = -1;
                this.pulseRingMat.opacity = 0;
            } else {
                // Fast compress -> elastic spring-up overshoot -> settle
                const wave = Math.sin(t * Math.PI * 3.0) * Math.exp(-t * 3.8);
                squishY = 1 - wave * 0.34;
                stretchXZ = 1 + wave * 0.22;
                flash = Math.sin(t * Math.PI);

                const ease = 1 - (1 - t) * (1 - t);
                this.pulseRingMesh.scale.setScalar(1 + ease * 2.1);
                this.pulseRingMesh.position.y = baseOffset + this.hoverHeight + 0.14 + ease * 0.7;
                this.pulseRingMat.opacity = (1 - t) * 0.85;
            }
        }

        this.dishPivot.position.y = baseOffset + this.hoverHeight + bob;
        this.dishPivot.scale.set(stretchXZ, squishY, stretchXZ);
        this.petalOrbit.rotation.y = elapsedTime * (0.9 + flash * 2.4);

        const shimmer = 0.9 + 0.1 * Math.sin(elapsedTime * 3.0);
        this.coreMat.emissiveIntensity = (0.9 + flash * 1.45) * shimmer;
        this.auraMat.opacity = (0.24 + flash * 0.4) * shimmer;

        if (this.light) {
            this.light.intensity = (0.85 + flash * 1.75) * shimmer * POINT_LIGHT_SCALE;
        }
    }

    public dispose(): void {
        for (const geo of this.geos) geo.dispose();
        for (const mat of this.mats) mat.dispose();
    }
}